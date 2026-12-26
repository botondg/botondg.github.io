// The little spaceship in the bottom right corner, and the game it opens.
const spaceGame = (() => {
  const SHIP = [
    "......##......",
    ".....####.....",
    "....######....",
    "...###..###...",
    "...##....##...",
    "...########...",
    "..##########..",
    ".############.",
    "##############",
    "##.#.#..#.#.##",
    "#..#.#..#.#..#",
    "....#....#....",
    "....#....#....",
  ];
  const FLAME_ROW = 14;
  const FLAMES = [4, 9];
  const TYPES = {
    co2: { shots: 2, points: 20, art: [
      "###.###....",
      "#...#.#....",
      "#...#.#.###",
      "#...#.#...#",
      "###.###.###",
      "........#..",
      "........###",
    ] },
    kwh: { shots: 3, points: 30, art: [
      "#...#...#.#..",
      "#.#.#...#.#..",
      "##..#.#.#.###",
      "#.#.##.##.#.#",
      "#.#.#...#.#.#",
    ] },
    barrel: { shots: 4, points: 40, art: [
      ".#######.",
      "#########",
      ".#######.",
      ".###.###.",
      ".##...##.",
      ".#.....#.",
      ".#.....#.",
      ".##...##.",
      ".#######.",
      "#########",
      ".#######.",
    ] },
  };
  // Barrels are a little less common than the other two.
  const MIX = ["co2", "co2", "co2", "kwh", "kwh", "kwh", "barrel", "barrel"];
  // Rare gifts: fly into one for an extra life. Shots pass through them.
  const GIFTS = {
    tree: { art: [
      "....#....",
      "...###...",
      "..#####..",
      "...###...",
      "..#####..",
      ".#######.",
      "..#####..",
      ".#######.",
      "#########",
      "....#....",
      "....#....",
    ] },
    sun: { art: [
      ".....#.....",
      ".#.......#.",
      "....###....",
      "...#####...",
      "..#######..",
      "#.#######.#",
      "..#######..",
      "...#####...",
      "....###....",
      ".#.......#.",
      ".....#.....",
    ] },
  };
  const GIFT_CHANCE = 1 / 15; // per wave
  // Formations as [column, row] offsets. Columns are wide enough to fly between.
  const FORMATIONS = [
    [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]],                 // line
    [[0, 0], [1, 1], [2, 2], [3, 1], [4, 0]],                 // V
    [[0, 2], [1, 1], [2, 0], [3, 1], [4, 2]],                 // arrow
    [[0, 0], [1, 1], [2, 2], [3, 3]],                         // stairs down
    [[0, 3], [1, 2], [2, 1], [3, 0]],                         // stairs up
    [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1]],         // block
    [[1, 0], [0, 1], [2, 1], [1, 2]],                         // diamond
    [[0, 0], [2, 0], [4, 0], [1, 1], [3, 1]],                 // zigzag
    [[0, 0], [0, 1], [0, 2], [3, 0], [3, 1], [3, 2]],         // gate
  ];

  const PX = 3;            // ship pixel size
  const OBJECT_PX = 4;     // object pixel size
  const FIELD = 720;       // play field width, same as the project column
  const COLUMN = 105, ROW = 62;
  const SHIP_W = SHIP[0].length * PX, SHIP_H = SHIP.length * PX;
  const SHIP_SPEED = 380, SHOT_SPEED = 620, RELOAD = 0.2;
  const LIVES = 3, MAX_LIVES = 5;

  const cells = (art) => art.flatMap((row, y) => [...row].flatMap((c, x) => (c === "#" ? [[x, y]] : [])));
  for (const type of [...Object.values(TYPES), ...Object.values(GIFTS)]) {
    type.w = type.art[0].length * OBJECT_PX;
    type.h = type.art.length * OBJECT_PX;
    type.cells = cells(type.art);
  }
  const shipCells = cells(SHIP);
  const pick = (list) => list[Math.floor(Math.random() * list.length)];

  /* Page elements */
  const icon = (flame) => {
    const all = flame ? [...shipCells, ...FLAMES.map((x) => [x, FLAME_ROW])] : shipCells;
    return `<svg viewBox="0 0 14 15" shape-rendering="crispEdges" aria-hidden="true"><path fill="currentColor" d="${all.map(([x, y]) => `M${x} ${y}h1v1h-1z`).join("")}"/></svg>`;
  };
  document.body.insertAdjacentHTML("beforeend", `
    <button class="ship" type="button" aria-label="Play a small space game" title="Play">${icon(true)}</button>
    <dialog class="game" aria-label="Space game">
      <canvas tabindex="-1" autofocus></canvas>
      <div class="game-top">
        <span>score <b class="game-score">0</b></span>
        <span>best <b class="game-best">0</b></span>
        <span class="game-lives"></span>
        <button class="game-close" type="button">close</button>
      </div>
      <p class="game-message" role="status"></p>
      <p class="game-help">&larr; &rarr; or A D to move, Space to shoot, Esc to close</p>
    </dialog>`);
  const dialog = document.querySelector(".game");
  const canvas = dialog.querySelector("canvas");
  const ctx = canvas.getContext("2d");
  const find = (name) => dialog.querySelector(".game-" + name);

  let best = 0;
  try { best = Number(localStorage.getItem("space-best")) || 0; } catch { /* storage blocked */ }

  /* Game state */
  const keys = new Set();
  let width = 0, height = 0, frame = 0, last = 0;
  let state;

  function reset() {
    state = {
      x: FIELD / 2, lives: LIVES, score: 0, wave: 0, time: 0, over: false, overAt: 0,
      reload: 0, safe: 0, nextWave: 1.2, shots: [], objects: [], gifts: [], bits: [], pops: [],
    };
    find("message").textContent = "";
    showStatus();
  }

  function showStatus() {
    find("score").textContent = state.score;
    find("best").textContent = best;
    const lives = find("lives");
    lives.innerHTML = icon(false).repeat(state.lives);
    lives.setAttribute("aria-label", `${state.lives} lives`);
  }

  function addWave() {
    const formation = pick(FORMATIONS);
    const columns = Math.max(...formation.map(([c]) => c));
    const rows = Math.max(...formation.map(([, r]) => r));
    const span = columns * COLUMN + TYPES.kwh.w;
    const sway = Math.random() * Math.min(45, (FIELD - span) / 2);
    const left = sway + Math.random() * (FIELD - span - 2 * sway);
    const phase = Math.random() * 6.3;
    const speed = Math.min(75 + state.wave * 7, 230);
    for (const [c, r] of formation) {
      const type = TYPES[pick(MIX)];
      state.objects.push({
        type, hits: 0, flash: 0, speed, sway, phase,
        baseX: left + c * COLUMN + (TYPES.kwh.w - type.w) / 2, x: 0,
        y: (r - rows) * ROW - type.h,
        cells: [...type.cells].sort(() => Math.random() - 0.5),
      });
    }
    if (state.lives < MAX_LIVES && Math.random() < GIFT_CHANCE) addGift(speed, -(rows + 1) * ROW);
    state.wave++;
  }

  function addGift(speed, y) {
    const type = pick(Object.values(GIFTS));
    state.gifts.push({ type, speed, x: Math.random() * (FIELD - type.w), y: y - type.h });
  }

  function burst(x, y, list, size) {
    for (const [cx, cy] of list) {
      state.bits.push({
        x: x + cx * size, y: y + cy * size, size,
        vx: (Math.random() - 0.5) * 260, vy: (Math.random() - 0.5) * 260, life: 0.5 + Math.random() * 0.3,
      });
    }
  }

  const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  const shipTop = () => height - 64 - SHIP_H;
  const box = (o) => ({ x: o.x, y: o.y, w: o.type.w, h: o.type.h });

  function shipBoxes() {
    const x = state.x - SHIP_W / 2, y = shipTop();
    return [
      { x: x + 4 * PX, y, w: 6 * PX, h: SHIP_H },          // nose and body
      { x: x + PX, y: y + 7 * PX, w: 12 * PX, h: 3 * PX }, // wings
    ];
  }

  function step(dt) {
    const s = state;
    s.time += dt;
    for (const bit of s.bits) { bit.x += bit.vx * dt; bit.y += bit.vy * dt; bit.life -= dt; }
    s.bits = s.bits.filter((bit) => bit.life > 0);

    for (const o of s.objects) {
      o.y += o.speed * dt;
      o.x = o.baseX + Math.sin(s.time * 1.2 + o.phase) * o.sway;
      o.flash -= dt;
    }
    s.objects = s.objects.filter((o) => o.y < height);
    for (const gift of s.gifts) gift.y += gift.speed * dt;
    s.gifts = s.gifts.filter((gift) => gift.y < height);
    for (const pop of s.pops) { pop.y -= 40 * dt; pop.life -= dt; }
    s.pops = s.pops.filter((pop) => pop.life > 0);
    if (s.over) return;

    const direction = (keys.has("arrowright") || keys.has("d")) - (keys.has("arrowleft") || keys.has("a"));
    s.x = Math.max(SHIP_W / 2, Math.min(FIELD - SHIP_W / 2, s.x + direction * SHIP_SPEED * dt));

    s.reload -= dt;
    s.safe -= dt;
    if (keys.has(" ") && s.reload <= 0) {
      s.shots.push({ x: s.x - PX / 2, y: shipTop() - 4 * PX, w: PX, h: 4 * PX });
      s.reload = RELOAD;
    }
    for (const shot of s.shots) {
      shot.y -= SHOT_SPEED * dt;
      const o = s.objects.find((object) => object.hits < object.type.shots && overlap(shot, box(object)));
      if (!o) continue;
      shot.y = -99;
      o.hits++;
      o.flash = 0.08;
      if (o.hits >= o.type.shots) {
        burst(o.x, o.y, o.type.cells, OBJECT_PX);
        s.score += o.type.points;
        if (s.score > best) {
          best = s.score;
          try { localStorage.setItem("space-best", best); } catch { /* storage blocked */ }
        }
        showStatus();
      }
    }
    s.shots = s.shots.filter((shot) => shot.y > -20);
    s.objects = s.objects.filter((o) => o.hits < o.type.shots);

    const caught = s.gifts.find((gift) => shipBoxes().some((b) => overlap(b, box(gift))));
    if (caught) {
      s.gifts = s.gifts.filter((gift) => gift !== caught);
      burst(caught.x, caught.y, caught.type.cells, OBJECT_PX);
      if (s.lives < MAX_LIVES) {
        s.lives++;
        s.pops.push({ x: s.x, y: shipTop() - 16, life: 1.2 });
      }
      showStatus();
    }

    if (s.safe <= 0) {
      const crash = s.objects.find((o) => shipBoxes().some((b) => overlap(b, box(o))));
      if (crash) {
        burst(crash.x, crash.y, crash.type.cells, OBJECT_PX);
        burst(s.x - SHIP_W / 2, shipTop(), shipCells, PX);
        s.objects = s.objects.filter((o) => o !== crash);
        s.lives--;
        s.safe = 1.8;
        showStatus();
        if (s.lives === 0) {
          s.over = true;
          s.overAt = s.time;
          s.shots = [];
          for (const o of s.objects) burst(o.x, o.y, o.type.cells, OBJECT_PX);
          s.objects = [];
          s.gifts = [];
          find("message").textContent = `game over, score ${s.score}. press Space to play again`;
        }
      }
    }

    // The next formation comes once the last one is well on its way, or gone.
    s.nextWave -= dt;
    if (!s.over && s.nextWave <= 0 && s.objects.every((o) => o.y > height * 0.3)) {
      addWave();
      s.nextWave = 0.8;
    }
  }

  function draw() {
    const left = Math.round((width - FIELD) / 2);
    const top = shipTop();
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = "#3a3a3a";
    ctx.fillRect(left - 20, 0, 1, height);
    ctx.fillRect(left + FIELD + 20, 0, 1, height);

    const plot = (x, y, list, size) => {
      for (const [cx, cy] of list) ctx.fillRect(left + Math.round(x) + cx * size, Math.round(y) + cy * size, size, size);
    };
    for (const o of state.objects) {
      // Every hit knocks some pixels out.
      ctx.fillStyle = o.flash > 0 ? "#fff" : "#c8c8c8";
      plot(o.x, o.y, o.cells.slice(Math.round(o.cells.length * 0.22 * o.hits)), OBJECT_PX);
    }
    ctx.fillStyle = "#fff";
    // Gifts pulse, so they do not look like a threat.
    for (const gift of state.gifts) {
      ctx.globalAlpha = 0.75 + 0.25 * Math.sin(state.time * 8);
      plot(gift.x, gift.y, gift.type.cells, OBJECT_PX);
    }
    ctx.globalAlpha = 1;
    ctx.font = '500 18px "Doto", sans-serif';
    ctx.textAlign = "center";
    for (const pop of state.pops) ctx.fillText("+1 life", left + pop.x, pop.y);
    for (const shot of state.shots) ctx.fillRect(left + Math.round(shot.x), Math.round(shot.y), shot.w, shot.h);
    if (!state.over && (state.safe <= 0 || state.time % 0.24 < 0.14)) {
      plot(state.x - SHIP_W / 2, top, shipCells, PX);
      if (state.time % 0.2 < 0.12) plot(state.x - SHIP_W / 2, top, FLAMES.map((x) => [x, FLAME_ROW]), PX);
    }
    for (const bit of state.bits) {
      ctx.globalAlpha = Math.min(1, bit.life * 2);
      ctx.fillRect(left + Math.round(bit.x), Math.round(bit.y), bit.size, bit.size);
    }
    ctx.globalAlpha = 1;
  }

  function loop(now) {
    // Long gaps, such as a hidden tab, count as one short step.
    step(Math.min((now - last) / 1000, 0.033));
    last = now;
    draw();
    frame = requestAnimationFrame(loop);
  }

  function resize() {
    const scale = window.devicePixelRatio || 1;
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
  }

  function open() {
    dialog.showModal();
    canvas.focus();
    keys.clear();
    resize();
    reset();
    last = performance.now();
    frame = requestAnimationFrame(loop);
  }

  document.querySelector(".ship").addEventListener("click", open);
  find("close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => cancelAnimationFrame(frame));
  window.addEventListener("resize", () => { if (dialog.open) resize(); });
  window.addEventListener("blur", () => keys.clear());

  const CONTROLS = ["arrowleft", "arrowright", "a", "d", " "];
  document.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (!dialog.open || !CONTROLS.includes(key) || event.ctrlKey || event.metaKey || event.altKey) return;
    if (key === " " && event.target === find("close")) return;
    event.preventDefault();
    // A short wait, so firing at the moment you crash does not skip the score.
    if (key === " " && state.over && !event.repeat && state.time - state.overAt > 0.7) return reset();
    keys.add(key);
  });
  document.addEventListener("keyup", (event) => keys.delete(event.key.toLowerCase()));

  return { step, draw, keys, get state() { return state; } };
})();

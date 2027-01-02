// Videos stop when their slide, project or filter is left.
const pause = (element) => element.querySelectorAll("video").forEach((video) => video.pause());

// Category filter: a project belongs to every category listed in its data-categories attribute.
const projects = [...document.querySelectorAll(".project")];
const filters = document.querySelector(".filters");
const empty = document.querySelector(".empty");

filters.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  const active = button.getAttribute("aria-pressed") !== "true";
  for (const b of filters.children) b.setAttribute("aria-pressed", String(active && b === button));
  filters.classList.toggle("active", active);

  let shown = 0;
  for (const project of projects) {
    const match = !active || project.dataset.categories.split(" ").includes(button.dataset.category);
    project.hidden = !match;
    if (match) shown++;
    else pause(project);
  }
  empty.hidden = shown > 0;
});

// Click an image to expand or collapse its project.
function setOpen(project, open) {
  project.classList.toggle("open", open);
  if (!open) pause(project);
  project.querySelector(".toggle").setAttribute("aria-expanded", String(open));
}
for (const project of projects) {
  project.querySelector(".toggle").addEventListener("click", () => {
    setOpen(project, !project.classList.contains("open"));
  });
}

// Small category icons in the corner of each cover, in the same order as the filters.
for (const project of projects) {
  const bar = document.createElement("span");
  bar.className = "tags";
  for (const { dataset } of filters.children) {
    if (!project.dataset.categories.split(" ").includes(dataset.category)) continue;
    const icon = new Image();
    icon.src = `/assets/icons/${dataset.category}.png`;
    icon.alt = "";
    bar.append(icon);
  }
  project.querySelector(".toggle").append(bar);
}

// Slideshow: the list scrolls sideways by itself; this adds the buttons, arrow keys and counter.
for (const slides of document.querySelectorAll(".slides")) {
  const list = slides.querySelector("ul");
  const total = list.children.length;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const bar = document.createElement("div");
  bar.className = "slides-bar";
  bar.innerHTML = `<span aria-live="polite">1 / ${total}</span>
    <button type="button" aria-label="Previous image">←</button><button type="button" aria-label="Next image">→</button>`;
  slides.append(bar);
  const [counter, previous, next] = bar.children;
  // Clicks move from the image last asked for, so quick clicks still count while it is sliding.
  let index = 0;
  let settled;
  const show = (i) => { index = i; pause(list); counter.textContent = `${i + 1} / ${total}`; };
  const move = (step) => {
    show((index + step + total) % total);
    list.scrollTo({ left: index * list.clientWidth, behavior: calm.matches ? "auto" : "smooth" });
  };
  previous.addEventListener("click", () => move(-1));
  next.addEventListener("click", () => move(1));
  list.addEventListener("keydown", (event) => {
    if (event.target !== list) return; // a video uses the arrow keys itself
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (step) { event.preventDefault(); move(step); }
  });
  list.addEventListener("scroll", () => {
    clearTimeout(settled);
    settled = setTimeout(() => {
      const i = Math.round(list.scrollLeft / list.clientWidth);
      if (i !== index && i < total) show(i);
    }, 150);
  });
}

// A link such as /#mariakyrkan opens that project directly.
const linked = projects.find((project) => "#" + project.id === location.hash);
if (linked) setOpen(linked, true);

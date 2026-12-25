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
  }
  empty.hidden = shown > 0;
});

// Click an image to expand or collapse its project.
function setOpen(project, open) {
  project.classList.toggle("open", open);
  project.querySelector(".toggle").setAttribute("aria-expanded", String(open));
}
for (const project of projects) {
  project.querySelector(".toggle").addEventListener("click", () => {
    setOpen(project, !project.classList.contains("open"));
  });
}

// A link such as /#mariakyrkan opens that project directly.
const linked = projects.find((project) => "#" + project.id === location.hash);
if (linked) setOpen(linked, true);

const form = document.querySelector("form");
const feedback = document.querySelector("#feedback");
let missions;
try {
  missions = JSON.parse(localStorage.getItem("remy-lab-missions") || "[]");
  if (!Array.isArray(missions)) missions = [];
} catch {
  missions = [];
}
function render() {
  const list = document.querySelector("#missions");
  list.replaceChildren();
  missions.forEach((mission, index) => {
    const row = document.createElement("li");
    const label = document.createElement("span");
    label.textContent = `${mission.title} · ${mission.category} · ${mission.done ? "Complete" : "In progress"} `;
    const button = document.createElement("button");
    button.textContent = mission.done ? "Reopen" : "Complete";
    button.addEventListener("click", () => {
      mission.done = !mission.done;
      save();
    });
    const remove = document.createElement("button");
    remove.textContent = "Delete";
    remove.addEventListener("click", () => {
      missions.splice(index, 1);
      save();
    });
    row.append(label, button, remove);
    list.append(row);
  });
}
function save() {
  try {
    localStorage.setItem("remy-lab-missions", JSON.stringify(missions));
    feedback.textContent = "Progress saved.";
  } catch {
    feedback.textContent =
      "Storage unavailable. Progress lasts until this page closes.";
  }
  render();
}
form.elements.title.addEventListener("blur", (event) => {
  feedback.textContent =
    event.target.value.trim().length < 3
      ? "Use at least 3 characters for a clear mission."
      : "That sounds like a good next step.";
});
form.elements.category.addEventListener("change", () => {
  feedback.textContent = `A little progress for your ${form.elements.category.value.toLowerCase()}.`;
});
form.addEventListener("submit", (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  if (data.title.trim().length < 3) {
    feedback.textContent = "Mission title needs at least 3 characters.";
    return;
  }
  missions.push({ ...data, title: data.title.trim(), done: false });
  save();
  form.reset();
});
render();

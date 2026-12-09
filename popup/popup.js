// Keep in sync with DEFAULTS in content.js.
const DEFAULTS = {
  enabled: true,
  drive: true,
  docs: true,
  slides: true,
  sheets: true,
  theme: "dark",
  docPage: "dark",
  pageBorder: true,
  sheetsGrid: true,
  quickToggle: true,
};

const boxes = [...document.querySelectorAll("input[type=checkbox][data-key]")];
const radios = [...document.querySelectorAll("input[type=radio]")];

function render(settings) {
  for (const box of boxes) box.checked = Boolean(settings[box.dataset.key]);
  for (const radio of radios) radio.checked = settings[radio.name] === radio.value;

  document.body.classList.toggle("off", !settings.enabled);
  document.getElementById("status").textContent = settings.enabled ? "On" : "Off";

  // Grey out options whose app(s) are all switched off.
  for (const el of document.querySelectorAll("[data-needs]")) {
    const apps = el.dataset.needs.split(" ");
    el.classList.toggle("disabled", !apps.some((app) => settings[app]));
  }
}

async function set(change) {
  await browser.storage.local.set(change);
  render(await browser.storage.local.get(DEFAULTS));
}

for (const box of boxes) {
  box.addEventListener("change", () => set({ [box.dataset.key]: box.checked }));
}
for (const radio of radios) {
  radio.addEventListener("change", () => set({ [radio.name]: radio.value }));
}

browser.storage.local.get(DEFAULTS).then(render);

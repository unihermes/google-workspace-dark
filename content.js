// Decides which app this tab is, then toggles classes on <html>.
// The styling lives in dark.css and is scoped to these classes; the Sheets
// grid is recolored by page.js, which reads the same classes.

(() => {
  const DEFAULTS = {
    enabled: true,
    drive: true,
    docs: true,
    slides: true,
    sheets: true,
    theme: "dark", // "dark" | "midnight"
    docPage: "dark", // "dark" | "dim" | "paper": Docs page color
    pageBorder: true, // outline Docs pages and slides
    sheetsGrid: true, // darken the Sheets cell grid too
    quickToggle: true, // floating button that pauses dark mode in this tab
  };

  // Contrast of each theme's dark filter: white becomes (1 - c) / 2 gray.
  const THEMES = {
    dark: { ui: 0.82, page: { dark: 0.74, dim: 0.6 } },
    midnight: { ui: 1, page: { dark: 0.9, dim: 0.7 } },
  };

  // Last known settings, cached in the site's localStorage so the very first
  // paint already matches them (storage.local answers asynchronously).
  const CACHE_KEY = "workspace-dark-settings";
  // Pausing with the quick toggle lasts for this tab only.
  const PAUSE_KEY = "workspace-dark-paused";

  function detectApp() {
    const { hostname, pathname } = location;
    if (hostname === "drive.google.com") return "drive";
    if (pathname.startsWith("/document/")) return "docs";
    if (pathname.startsWith("/presentation/")) return "slides";
    if (pathname.startsWith("/spreadsheets/")) return "sheets";
    return null;
  }

  const app = detectApp();
  if (!app) return;

  const root = document.documentElement;
  let current = { ...DEFAULTS, ...readJSON(localStorage, CACHE_KEY) };
  let paused = sessionStorage.getItem(PAUSE_KEY) === "1";

  function readJSON(store, key) {
    try {
      return JSON.parse(store.getItem(key)) || {};
    } catch {
      return {};
    }
  }

  function save(store, key, value) {
    try {
      store.setItem(key, value);
    } catch {
      // Storage blocked or full: only the no-flash first paint is lost.
    }
  }

  function wantedClasses() {
    // Fullscreen elements (Slides "Present", videos) render in the top layer,
    // outside the page's filters, so dark mode pauses while one is open.
    const on = Boolean(current.enabled && current[app] && !paused && !document.fullscreenElement);
    const theme = THEMES[current.theme] ? current.theme : "dark";
    return {
      [`gwd-app-${app}`]: true,
      "gwd-on": on,
      "gwd-midnight": theme === "midnight",
      "gwd-page-dark": app === "docs" && current.docPage !== "paper",
      "gwd-border": Boolean(current.pageBorder),
      "gwd-grid-dark": on && app === "sheets" && Boolean(current.sheetsGrid),
      "gwd-grid-light": app === "sheets" && !current.sheetsGrid,
    };
  }

  function apply() {
    for (const [cls, want] of Object.entries(wantedClasses())) root.classList.toggle(cls, want);

    const theme = THEMES[current.theme] || THEMES.dark;
    const page = theme.page[current.docPage] || theme.page.dark;
    if (root.dataset.gwdContrast !== String(theme.ui)) root.dataset.gwdContrast = theme.ui;
    root.style.setProperty("--gwd-c", theme.ui);
    root.style.setProperty("--gwd-pc", page);
    // What white turns into under the UI filter, for unfiltered backgrounds.
    const gray = Math.round(((1 - theme.ui) / 2) * 255);
    root.style.setProperty("--gwd-bg", `rgb(${gray}, ${gray}, ${gray})`);

    updateButton();
  }

  function load() {
    browser.storage.local.get(DEFAULTS).then((settings) => {
      current = settings;
      save(localStorage, CACHE_KEY, JSON.stringify(settings));
      apply();
    });
  }

  // ---- quick toggle (bottom-left button, like DocsAfterDark's) ------------

  let button = null;

  function updateButton() {
    const show = current.enabled && current[app] && current.quickToggle;
    if (!show) {
      button?.remove();
      return;
    }
    if (!document.body) return; // added on DOMContentLoaded
    if (!button) {
      button = document.createElement("button");
      button.id = "gwd-toggle";
      button.type = "button";
      button.innerHTML =
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18V3z"/>' +
        '<circle cx="12" cy="12" r="8.25" fill="none" stroke-width="1.5"/></svg>';
      button.addEventListener("click", () => {
        paused = !paused;
        save(sessionStorage, PAUSE_KEY, paused ? "1" : "0");
        apply();
      });
    }
    if (!button.isConnected) document.body.append(button);
    button.classList.toggle("gwd-paused", paused);
    const label = paused ? "Turn dark mode back on in this tab" : "Pause dark mode in this tab";
    button.title = label;
    button.setAttribute("aria-label", label);
  }

  // ---- popup hosts ---------------------------------------------------------
  //
  // The dark filter makes an element the containing block of its absolute and
  // fixed descendants. Menus are often absolutely positioned (in page
  // coordinates) inside an empty wrapper appended at the end of <body>, which
  // sits below the app. Filtered, that wrapper becomes the menu's origin: the
  // menu lands a screen too low and the page scrolls away to reach it (Drive's
  // right-click menu). Such wrappers are pinned to the page origin instead.

  const HOST = "data-gwd-host";
  const outOfFlow = new Set(["absolute", "fixed"]);

  function checkHost(el) {
    if (!(el instanceof HTMLElement) || el.id === "gwd-toggle") return;
    const kids = el.children;
    if (!kids.length) return;
    const s = getComputedStyle(el);
    if (s.display === "none" || (s.position !== "static" && !el.hasAttribute(HOST))) return;
    for (const k of kids) {
      const ks = getComputedStyle(k);
      if (ks.display !== "none" && !outOfFlow.has(ks.position)) return el.removeAttribute(HOST);
    }
    el.setAttribute(HOST, "");
  }

  const hostObserver = new MutationObserver((records) => {
    for (const r of records) {
      if (r.target === document.body) {
        for (const n of r.addedNodes) watchChild(n);
      } else {
        checkHost(r.target);
      }
    }
  });

  function watchChild(el) {
    if (!(el instanceof HTMLElement)) return;
    hostObserver.observe(el, { childList: true });
    checkHost(el);
  }

  function watchBody() {
    hostObserver.observe(document.body, { childList: true });
    for (const el of document.body.children) watchChild(el);
  }

  apply();
  load();

  if (document.body) watchBody();
  else document.addEventListener("DOMContentLoaded", watchBody);
  document.addEventListener("DOMContentLoaded", updateButton);
  document.addEventListener("fullscreenchange", apply);

  browser.storage.onChanged.addListener((_changes, area) => {
    if (area === "local") load();
  });

  // If Google's scripts replace <html>'s class attribute, put ours back.
  new MutationObserver(() => {
    const drifted = Object.entries(wantedClasses()).some(([cls, want]) => root.classList.contains(cls) !== want);
    if (drifted) apply();
  }).observe(root, { attributes: true, attributeFilter: ["class"] });

  // Returning to a page from the back/forward cache: settings may have changed.
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) load();
  });
})();

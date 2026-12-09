// Runs in the page's own JavaScript world (manifest "world": "MAIN"), Sheets only.
//
// The Sheets cell grid is one <canvas>, and pictures placed in cells
// (Insert > Image > In cell, or =IMAGE()) are drawn into that same canvas.
// A CSS filter on the canvas would invert those pictures too, so instead the
// dark theme is baked into the drawing itself: every fill and stroke color
// the grid sets is passed through the same math as the UI's CSS filter
// (invert, hue-rotate 180°, contrast), while drawImage() is left alone.
// Cell colors, text and borders turn dark; pictures keep their real colors.
//
// content.js tells this script what to do through attributes on <html>:
//   class gwd-grid-dark          recolor the grid
//   data-gwd-contrast="0.82"     contrast of the active theme

(() => {
  const root = document.documentElement;
  const P = CanvasRenderingContext2D.prototype;

  let active = false;
  let contrast = 0.82;
  let cache = new Map();

  // --- color math: same as `invert(1) hue-rotate(180deg) contrast(c)` -------

  // hue-rotate(180deg) matrix from the Filter Effects spec (cos = -1, sin = 0).
  const H = [
    -0.574, 1.43, 0.144,
    0.426, 0.43, 0.144,
    0.426, 1.43, -0.856,
  ];

  const clamp = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

  function darken(r, g, b) {
    r = 1 - r; g = 1 - g; b = 1 - b;
    const R = clamp(H[0] * r + H[1] * g + H[2] * b);
    const G = clamp(H[3] * r + H[4] * g + H[5] * b);
    const B = clamp(H[6] * r + H[7] * g + H[8] * b);
    const c = (x) => Math.round(clamp((x - 0.5) * contrast + 0.5) * 255);
    return [c(R), c(G), c(B)];
  }

  // The canvas normalizes any CSS color to "#rrggbb" or "rgba(r, g, b, a)".
  function parse(s) {
    if (s[0] === "#") {
      return [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16), 1];
    }
    const m = s.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(",").map(Number);
    return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
  }

  // --- which canvases ------------------------------------------------------

  const isGrid = new WeakMap();
  function gridCanvas(canvas) {
    let v = isGrid.get(canvas);
    if (v === undefined) {
      // Only decide once the canvas is in the page; offscreen helpers are skipped.
      if (!canvas.isConnected) return false;
      v = Boolean(canvas.closest && canvas.closest("#waffle-grid-container"));
      isGrid.set(canvas, v);
    }
    return v;
  }

  // --- hooks -----------------------------------------------------------------

  function hook(prop) {
    const d = Object.getOwnPropertyDescriptor(P, prop);
    Object.defineProperty(P, prop, {
      ...d,
      set(value) {
        if (!active || typeof value !== "string" || !(this.canvas instanceof HTMLCanvasElement) || !gridCanvas(this.canvas)) {
          return d.set.call(this, value);
        }
        let out = cache.get(value);
        if (out === undefined) {
          d.set.call(this, value);
          const rgba = parse(d.get.call(this));
          if (rgba) {
            const [r, g, b] = darken(rgba[0] / 255, rgba[1] / 255, rgba[2] / 255);
            out = `rgba(${r}, ${g}, ${b}, ${rgba[3]})`;
          } else {
            out = value;
          }
          if (cache.size > 5000) cache.clear();
          cache.set(value, out);
        }
        d.set.call(this, out);
      },
    });
  }

  hook("fillStyle");
  hook("strokeStyle");

  // --- settings --------------------------------------------------------------

  function read() {
    const was = [active, contrast];
    active = root.classList.contains("gwd-grid-dark");
    contrast = parseFloat(root.dataset.gwdContrast) || 0.82;
    if (was[0] !== active || was[1] !== contrast) {
      cache = new Map();
      repaint();
    }
  }

  // Already-painted cells keep their old colors until Sheets redraws them,
  // and Sheets only redraws the whole grid when the viewport size changes.
  // So the viewport briefly reports one pixel less, around a resize event.
  let repaintTimer = 0;
  function repaint() {
    clearTimeout(repaintTimer);
    repaintTimer = setTimeout(() => {
      const props = [
        [window, "innerWidth"],
        [document.documentElement, "clientWidth"],
      ];
      const restore = [];
      for (const [obj, prop] of props) {
        const value = obj[prop];
        // innerWidth is an own property of window ([Global] interface), so the
        // original descriptor is put back rather than deleting the override.
        const own = Object.getOwnPropertyDescriptor(obj, prop);
        if (own && !own.configurable) continue;
        Object.defineProperty(obj, prop, { configurable: true, get: () => value - 1 });
        restore.push(() => (own ? Object.defineProperty(obj, prop, own) : delete obj[prop]));
      }
      window.dispatchEvent(new Event("resize"));
      setTimeout(() => {
        for (const undo of restore) undo();
        window.dispatchEvent(new Event("resize"));
      }, 300);
    }, 30);
  }

  read();
  new MutationObserver(read).observe(root, {
    attributes: true,
    attributeFilter: ["class", "data-gwd-contrast"],
  });
})();

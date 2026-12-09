// Dark theme by recoloring: reads the page's stylesheets and adds a dark
// copy of every color they set (background, text, borders, SVG fill, CSS
// variables...). Nothing is filtered, so pictures, logos and file icons are
// never touched. Document content (Docs pages, slides, the Sheets grid) is
// left to dark.css and page.js.
//
// Each color goes through the same math as `invert(1) hue-rotate(180deg)
// contrast(c)`: white becomes dark gray, dark text becomes light, and colors
// keep their hue.
//
// content.js tells this script what to do through attributes on <html>:
//   class gwd-on                 recolor
//   data-gwd-contrast="0.82"     contrast of the active theme

(() => {
  const root = document.documentElement;
  const OWN = "data-gwd-recolor";

  let on = false;
  let contrast = 0.82;

  // --- color math ----------------------------------------------------------

  // hue-rotate(180deg) matrix from the Filter Effects spec.
  const H = [-0.574, 1.43, 0.144, 0.426, 0.43, 0.144, 0.426, 1.43, -0.856];
  const clamp = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

  function darken(r, g, b) {
    r = 1 - r / 255; g = 1 - g / 255; b = 1 - b / 255;
    const c = (x) => Math.round(clamp((clamp(x) - 0.5) * contrast + 0.5) * 255);
    return [
      c(H[0] * r + H[1] * g + H[2] * b),
      c(H[3] * r + H[4] * g + H[5] * b),
      c(H[6] * r + H[7] * g + H[8] * b),
    ];
  }

  const ctx = document.createElement("canvas").getContext("2d");
  const parsed = new Map();

  // Any CSS color -> [r, g, b, a], or null.
  function parse(s) {
    let v = parsed.get(s);
    if (v !== undefined) return v;
    v = null;
    const lower = s.toLowerCase();
    if (lower !== "transparent" && lower !== "currentcolor" && !lower.includes("var(")) {
      // The canvas normalizes colors to "#rrggbb" or "rgba(r, g, b, a)".
      ctx.fillStyle = "#010203";
      ctx.fillStyle = s;
      const n = ctx.fillStyle;
      if (n !== "#010203" || lower === "#010203" || lower === "rgb(1, 2, 3)") {
        if (n[0] === "#") {
          v = [parseInt(n.slice(1, 3), 16), parseInt(n.slice(3, 5), 16), parseInt(n.slice(5, 7), 16), 1];
        } else {
          const p = n.slice(n.indexOf("(") + 1, -1).split(",").map(Number);
          v = [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
        }
      }
    }
    parsed.set(s, v);
    return v;
  }

  const lum = (r, g, b) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;

  // role: "fg" (text, borders, icons), "bg" (backgrounds), "scrim" (dialog
  // backdrops), "shadow", "var"
  function recolor(s, role) {
    const rgba = parse(s);
    if (!rgba) return s;
    const [r, g, b, a] = rgba;
    if (a === 0) return s;
    const l = lum(r, g, b);
    // Translucent black over the page is a scrim or a shadow: it already
    // darkens, inverting it would turn it into a white haze.
    if ((role === "bg" || role === "shadow") && a < 1 && a >= 0.2 && l < 0.25) return s;
    // Backdrops behind dialogs: dark, made translucent with `opacity`.
    if (role === "scrim" && l < 0.25) return s;
    // Dark shadows stay dark; light ones are hairline borders drawn as shadows.
    if (role === "shadow" && l < 0.5) return s;
    const [R, G, B] = darken(r, g, b);
    return a === 1 ? `rgb(${R}, ${G}, ${B})` : `rgba(${R}, ${G}, ${B}, ${a})`;
  }

  // --- values ----------------------------------------------------------------

  const NAMED = new Set([
    "white", "black", "gray", "grey", "silver", "red", "green", "blue", "yellow", "orange",
    "purple", "pink", "brown", "navy", "teal", "maroon", "olive", "lime", "aqua", "fuchsia",
    "whitesmoke", "gainsboro", "lightgray", "lightgrey", "darkgray", "darkgrey", "dimgray",
    "dimgrey", "ghostwhite", "aliceblue", "snow", "ivory", "beige", "linen", "azure",
  ]);
  const COLOR_FN = /^(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)$/i;

  // Replaces each color in a CSS value; url() contents are made absolute.
  function mapValue(value, role, base) {
    let out = "";
    let i = 0;
    const n = value.length;
    while (i < n) {
      const ch = value[i];
      if (ch === '"' || ch === "'") {
        const j = value.indexOf(ch, i + 1);
        const end = j < 0 ? n : j + 1;
        out += value.slice(i, end);
        i = end;
      } else if (ch === "#") {
        const m = /^#[0-9a-fA-F]{3,8}\b/.exec(value.slice(i, i + 10));
        if (m) {
          out += recolor(m[0], role);
          i += m[0].length;
        } else {
          out += ch;
          i++;
        }
      } else if (/[a-zA-Z-]/.test(ch)) {
        let j = i;
        while (j < n && /[\w-]/.test(value[j])) j++;
        const word = value.slice(i, j);
        if (value[j] === "(") {
          const close = matchParen(value, j);
          const inner = value.slice(j + 1, close);
          if (/^url$/i.test(word)) {
            out += "url(" + absolute(inner, base) + ")";
          } else if (COLOR_FN.test(word)) {
            out += recolor(value.slice(i, close + 1), role);
          } else {
            out += word + "(" + mapValue(inner, role, base) + ")";
          }
          i = close + 1;
        } else {
          out += NAMED.has(word.toLowerCase()) ? recolor(word, role) : word;
          i = j;
        }
      } else {
        out += ch;
        i++;
      }
    }
    return out;
  }

  function matchParen(s, open) {
    let depth = 0;
    for (let k = open; k < s.length; k++) {
      const c = s[k];
      if (c === "(") depth++;
      else if (c === ")" && --depth === 0) return k;
      else if (c === '"' || c === "'") k = s.indexOf(c, k + 1) < 0 ? s.length : s.indexOf(c, k + 1);
    }
    return s.length - 1;
  }

  function absolute(inner, base) {
    if (!base) return inner;
    const t = inner.trim();
    const q = t[0] === '"' || t[0] === "'" ? t[0] : "";
    const u = q ? t.slice(1, -1) : t;
    if (/^(data:|[a-z]+:\/\/|#)/i.test(u)) return inner;
    try {
      return JSON.stringify(new URL(u, base).href);
    } catch {
      return inner;
    }
  }

  // --- declarations ---------------------------------------------------------

  const PROPS =
    /^(color|fill|stroke|stop-color|flood-color|lighting-color|caret-color|accent-color|-webkit-text-fill-color|-webkit-text-stroke(-color)?|text-decoration(-color)?|text-emphasis(-color)?|column-rule(-color)?|outline(-color)?|border(-(top|right|bottom|left|block|inline)(-(start|end))?)?(-color)?|background(-color|-image)?|box-shadow|text-shadow|--[\w-]+)$/;

  const roleOf = (name) =>
    name.startsWith("--")
      ? /shadow|scrim|elevation|backdrop/i.test(name)
        ? "shadow"
        : "var"
      : name.startsWith("background")
        ? "bg"
        : name.endsWith("shadow")
          ? "shadow"
          : "fg";

  // Monochrome icons drawn as images (Docs' gray sprite sheets, Material
  // icons named "black-24dp"...): an image can't be recolored, so these get
  // the inverting filter. Colored pictures and logos don't match.
  const ICON_IMAGE = /url\([^)]*((sprite|icons?)[^)]*(gr[ae]y|black)|(gr[ae]y|black)[^)]*(sprite|icons?))/i;
  const IMAGE_PROPS = /^(content|background|background-image|list-style(-image)?|border-image(-source)?)$/;

  // "a: b; c: d !important" -> recolored declarations, or "" if none.
  // Every color declaration is copied, changed or not: the copies come after
  // all page rules, so a copy only wins where its original won if the rules
  // it competed with (a `transparent`, a `var()`) are copied too.
  function mapDeclarations(text, base, scrim) {
    let out = "";
    for (const decl of splitTop(text, ";")) {
      const colon = decl.indexOf(":");
      if (colon < 0) continue;
      const name = decl.slice(0, colon).trim();
      let value = decl.slice(colon + 1).trim();
      if (IMAGE_PROPS.test(name) && ICON_IMAGE.test(value)) {
        out += "filter: invert(1) hue-rotate(180deg) contrast(var(--gwd-c, 0.82)) !important; ";
      }
      if (!PROPS.test(name)) continue;
      let important = "";
      const imp = /\s*!\s*important\s*$/i.exec(value);
      if (imp) {
        value = value.slice(0, imp.index);
        important = " !important";
      }
      const role = scrim && name.startsWith("background") ? "scrim" : roleOf(name);
      out += `${name}: ${mapValue(value, role, base)}${important}; `;
    }
    return out;
  }

  function splitTop(s, sep) {
    const parts = [];
    let depth = 0, start = 0;
    for (let k = 0; k < s.length; k++) {
      const c = s[k];
      if (c === "(") depth++;
      else if (c === ")") depth--;
      else if (c === '"' || c === "'") {
        const j = s.indexOf(c, k + 1);
        k = j < 0 ? s.length : j;
      } else if (c === sep && depth === 0) {
        parts.push(s.slice(start, k));
        start = k + 1;
      }
    }
    parts.push(s.slice(start));
    return parts;
  }

  // --- rules -----------------------------------------------------------------

  // Rules about document content: Docs pages follow the page setting in
  // dark.css, not the UI theme.
  const CONTENT = /\.kix-(page|lineview|cursor|selection|paragraphrenderer|htmloverlay|embedded|canvas-tile|spell|equation|table-|smartchip|link-bubble-preview)/;

  // Dialog backdrops, by name.
  const SCRIM = /scrim|backdrop|dialog-bg\b|modal-bg\b/i;

  function mapRules(rules, base) {
    let out = "";
    for (let i = 0; i < rules.length; i++) {
      const rule = rules[i];
      switch (rule.type) {
        case 1: { // style
          const text = rule.cssText;
          const open = text.indexOf("{");
          const selector = text.slice(0, open).trim();
          if (CONTENT.test(selector)) break;
          const body = text.slice(open + 1, text.lastIndexOf("}"));
          const decls = mapDeclarations(body, base, SCRIM.test(selector));
          if (decls) out += `${selector} { ${decls}}\n`;
          break;
        }
        case 4: { // @media
          const inner = mapRules(rule.cssRules, base);
          if (inner) out += `@media ${rule.media.mediaText} {\n${inner}}\n`;
          break;
        }
        case 12: { // @supports
          const inner = mapRules(rule.cssRules, base);
          if (inner) out += `@supports ${rule.conditionText} {\n${inner}}\n`;
          break;
        }
        case 3: { // @import
          try {
            if (rule.styleSheet) out += mapRules(rule.styleSheet.cssRules, rule.styleSheet.href || base);
          } catch {
            // cross-origin import: skipped
          }
          break;
        }
        default:
          if (rule.cssRules && rule.name !== undefined && !rule.cssText.startsWith("@keyframes")) {
            // @layer blocks
            const inner = mapRules(rule.cssRules, base);
            if (inner) out += `@layer ${rule.name} {\n${inner}}\n`;
          }
      }
    }
    return out;
  }

  // --- sheets ----------------------------------------------------------------

  // One <style> of ours per page sheet, in the same order, after all of them:
  // each recolored rule has its original's selector, so it wins exactly where
  // the original did.
  const entries = new Map(); // owner node -> { el, key }
  const fetched = new Map(); // href -> css text (cross-origin sheets)

  function fetchSheet(href) {
    fetched.set(href, null);
    browser.runtime
      .sendMessage({ type: "gwd-fetch-css", url: href })
      .then((text) => {
        fetched.set(href, typeof text === "string" ? text : "");
        scan();
      })
      .catch(() => fetched.set(href, ""));
  }

  // Rules of fetched CSS text, from a sheet in a detached document.
  const scratch = document.implementation.createHTMLDocument("");
  function rulesOf(text) {
    const style = scratch.createElement("style");
    style.textContent = text;
    scratch.head.append(style);
    const rules = style.sheet.cssRules;
    style.remove();
    return rules;
  }

  function ownStyle() {
    const el = document.createElement("style");
    el.setAttribute(OWN, "");
    return el;
  }

  let scanning = false;
  function scan() {
    if (!on || scanning) return;
    scanning = true;
    try {
      const seen = new Set();
      const order = [];
      for (const sheet of document.styleSheets) {
        const node = sheet.ownerNode;
        if (!node || node.hasAttribute(OWN)) continue;
        if (sheet.disabled) continue;
        seen.add(node);
        let entry = entries.get(node);
        if (!entry) {
          entry = { el: ownStyle(), key: "" };
          entries.set(node, entry);
        }
        order.push(entry.el);
        let rules = null;
        let key;
        try {
          rules = sheet.cssRules;
          key = `${contrast}|${rules.length}|${node.tagName === "STYLE" ? node.textContent.length : sheet.href}`;
        } catch {
          // Cross-origin: fetched by the background script, parsed once.
          const text = fetched.get(sheet.href);
          if (text === undefined) fetchSheet(sheet.href);
          if (!text) continue;
          key = `${contrast}|fetched|${sheet.href}`;
          if (entry.key !== key) rules = rulesOf(text);
        }
        if (entry.key === key) continue;
        entry.key = key;
        const css = mapRules(rules, sheet.href || document.baseURI);
        if (entry.el.textContent !== css) entry.el.textContent = css;
      }
      for (const [node, entry] of entries) {
        if (!seen.has(node)) {
          entry.el.remove();
          entries.delete(node);
        }
      }
      place(order);
    } finally {
      scanning = false;
    }
  }

  // Ours go after <body>, so they follow every page sheet in document order.
  function place(order) {
    const tail = root.children;
    const start = tail.length - order.length;
    let inPlace = start > 0;
    for (let k = 0; inPlace && k < order.length; k++) inPlace = tail[start + k] === order[k];
    if (!inPlace) for (const el of order) root.append(el);
  }

  function clear() {
    for (const entry of entries.values()) entry.el.remove();
    entries.clear();
  }

  // --- settings and timing --------------------------------------------------

  function read() {
    const was = [on, contrast];
    on = root.classList.contains("gwd-on");
    contrast = parseFloat(root.dataset.gwdContrast) || 0.82;
    if (was[0] === on && was[1] === contrast) return;
    if (!on) return clear();
    if (was[1] !== contrast) for (const e of entries.values()) e.key = "";
    scan();
  }

  new MutationObserver(read).observe(root, {
    attributes: true,
    attributeFilter: ["class", "data-gwd-contrast"],
  });

  // New sheets: <link> loads, <style> tags added or filled in later. While
  // the page is parsed the whole document is watched, so the first pass runs
  // as soon as the main stylesheet is in, before the first paint; after that
  // only <head> (Google adds its styles there).
  const loading = new MutationObserver(() => scan());
  loading.observe(root, { childList: true, subtree: true });
  document.addEventListener("DOMContentLoaded", () => {
    loading.disconnect();
    new MutationObserver(() => scan()).observe(root, { childList: true });
    new MutationObserver(() => scan()).observe(document.head, { childList: true, subtree: true, characterData: true });
    scan();
  });
  document.addEventListener("load", (e) => e.target.tagName === "LINK" && scan(), true);
  window.addEventListener("load", () => scan());
  // Rules inserted through the CSSOM (insertRule) fire no mutation.
  setInterval(() => scan(), 1500);

  read();
})();

// Builds dark.css from src/dark.template.css.
//
// The "keep" selectors (content that must keep its real colors) have to be
// repeated inside several :has() rules, and once more for the light Sheets
// grid variant. Writing them out by hand let the copies drift apart, so the
// lists live here and the section between /* @repeat */ and /* @end */ is
// emitted once per variant.
//
//   node tools/build-css.mjs

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

// Content that keeps its real colors. Inside :has() a descendant selector
// like "#a b" only matches when #a is itself below the tested element, so
// "b:is(#a *)" is used instead. If Google renames a container and,
// say, Docs pages or slides come out inverted, update it here.
const KEEP = [
  // Docs: pages (paginated canvas, pageless, legacy DOM)
  ".kix-page-paginated", ".kix-page-compact", ".kix-page",
  // Slides: editing canvas, filmstrip, viewer and presenter
  "#pages", ".punch-viewer-svgpage-svgcontainer",
  ".punch-filmstrip-thumbnail", ".punch-viewer-container",
  ".punch-present-iframe", ".punch-full-screen-element",
  // Sheets: the grid canvas (recolored by page.js), charts, images over cells
  "canvas:is(#waffle-grid-container *)",
  ".waffle-objwrap-gvizchart", ".waffle-embedded-object-overlay",
  ".waffle-borderless-embedded-object-overlay",
  // Drive: thumbnails and file previews
  "[data-gwd-keep]",
  // Video
  "iframe[src*='youtube']",
];

// Extra keep when the Sheets grid is left light: the whole grid, with its
// selection and cell editor, stays as Google draws it.
const KEEP_LIGHT_GRID = ["#waffle-grid-container"];

// Media inside the filtered UI that is inverted back (besides img/video/picture).
const MEDIA = [
  "svg image",
  "[style*='background-image: url(\"https://lh3.googleusercontent']",
  // Colored logos drawn as inline SVG (Drive's Docs/Slides/Sheets/PDF file
  // icons): they have white details or gradients; monochrome UI icons use
  // currentColor or no fill at all and stay inverted.
  "svg:has([fill='white' i], [fill='#fff' i], [fill='#ffffff' i], [fill^='url(#'])",
  // Docs/Slides/Sheets logo in the editor's top-left corner.
  ".docs-branding-icon-img",
  // App icons in the side panel (Calendar, Keep, Tasks, Contacts).
  "[style*='/companion/icon_assets/']",
  "[style*='/productlogos/']",
];

// Pictures inside the filtered UI that should stay inverted: monochrome icons
// drawn as images, which would otherwise come out black on the dark UI.
const NOUNDO = ["img[src*='/icons/'][src$='.svg']", "img[src^='data:image/svg']"];

// Overlays that Google already draws dark, kept whole and unfiltered: Drive's
// file viewer (PDFs, images, videos...) is a full-screen iframe with its own
// dark toolbar over a black backdrop; filtered, the backdrop turned into a
// light haze and the file itself came out inverted.
const WHOLE = [":has(iframe[src*='drive.google.com/viewer'])"];

// Translucent full-screen layers behind dialogs and menus: kept at their real
// colors (black stays black, transparent stays transparent) instead of being
// inverted into a white haze. Only empty ones, so nothing inside goes light.
const SCRIM = ['[class*="scrim" i]:empty'];

const variants = [
  { on: "html.gwd-on:not(.gwd-grid-light)", keep: KEEP },
  { on: "html.gwd-on.gwd-grid-light", keep: [...KEEP_LIGHT_GRID, ...KEEP] },
];

const list = (items, indent) => items.join(`,\n${indent}`);

const template = readFileSync(join(root, "src/dark.template.css"), "utf8");
const css = template.replace(/\/\* @repeat \*\/\n([\s\S]*?)\/\* @end \*\/\n/, (_, section) =>
  variants
    .map(({ on, keep }) =>
      section
        .replaceAll("{{ON}}", on)
        .replace(/^( *)(.*)\{\{KEEP\}\}/gm, (_m, indent, before) => `${indent}${before}${list(keep, indent + "  ")}`)
        .replaceAll("{{MEDIA}}", list(MEDIA, ""))
        .replaceAll("{{NOUNDO}}", list(NOUNDO, ""))
        .replaceAll("{{SCRIM}}", list(SCRIM, ""))
        .replaceAll("{{WHOLE}}", list(WHOLE, "")),
    )
    .join("\n"),
);

if (/\{\{\w+\}\}/.test(css)) throw new Error("unexpanded placeholder in dark.css");
writeFileSync(join(root, "dark.css"), css);
console.log(`dark.css: ${css.length} bytes`);

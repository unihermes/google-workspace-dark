# Workspace Dark

A Firefox extension that puts Google Drive, Docs, Slides and Sheets in dark mode, inspired by [DocsAfterDark](https://github.com/waymondrang/docsafterdark) (which only covers Docs). Pictures are never inverted, in any of the four apps.

| App    | UI   | Content                                                                 |
|--------|------|-------------------------------------------------------------------------|
| Drive  | dark | thumbnails, previews, file icons and avatars keep their real colors     |
| Docs   | dark | pages dark (or dim, or white "paper"); pictures in the document untouched |
| Slides | dark | slides and filmstrip keep their real colors                             |
| Sheets | dark | cell grid dark (optional); pictures in cells, charts and images untouched |

## Features

- **Themes:** *Dark* (soft grays, like DocsAfterDark's default) and *Midnight* (true black).
- **Docs page:** *Dark*, *Dim* (a lighter gray page) or *Paper* (white, as it prints).
- **Per-app switches** for Drive, Docs, Slides and Sheets, plus a master switch.
- **Dark cell grid** for Sheets, with cell colors kept recognizable; switch it off to keep the grid white.
- **Page outline** around Docs pages.
- **Quick toggle:** a small round button in the corner (bottom-left; bottom-right in Slides) pauses dark mode in that tab only. Hide it from the popup.
- Dark mode pauses while something is fullscreen (Slides **Present**, videos).

Everything is set from the toolbar popup.

## Install

**[⬇ Install Workspace Dark for Firefox](https://github.com/unihermes/google-workspace-dark/releases/latest/download/workspace_dark.xpi)**: open this link in Firefox and click **Add** when it asks. Updates come from the [Releases](https://github.com/unihermes/google-workspace-dark/releases) page.

The current release is unsigned, so regular Firefox will refuse it: use Firefox Developer Edition or Nightly with `xpinstall.signatures.required` set to `false` in `about:config`, or load it temporarily (below). Requires Firefox 128 or later.

### Temporary (for development)

1. Open `about:debugging#/runtime/this-firefox`
2. Click **Load Temporary Add-on…** and pick `manifest.json` in this folder.

Temporary add-ons are removed when Firefox restarts.

### Permanent

Firefox only installs signed extensions permanently. Either:

- **Sign it yourself (unlisted):** create an account on [addons.mozilla.org](https://addons.mozilla.org/developers/), then
  ```sh
  npx web-ext sign --channel=unlisted --api-key=$AMO_JWT_ISSUER --api-secret=$AMO_JWT_SECRET
  ```
  and install the `.xpi` it produces from `web-ext-artifacts/`.
- **Firefox Developer Edition / Nightly:** set `xpinstall.signatures.required` to `false` in `about:config`, then `npx web-ext build` and install the `.zip`.

Requires Firefox 128 or later (page-world content scripts).

Turn off other dark-mode extensions (DocsAfterDark, Dark Reader) for `docs.google.com` and `drive.google.com`: two dark modes stack and flip colors back.

## How it works

**UI.** The interface is recolored, not filtered. `recolor.js` reads the page's stylesheets and adds a copy of every rule that sets a color (backgrounds, text, borders, SVG fills, CSS variables), with each color passed through the same math as `invert` + 180° `hue-rotate` + reduced `contrast`: white becomes soft dark gray, dark text becomes light, and colors keep their hue. The copies keep their original selectors and come after every page stylesheet, so each one wins exactly where its original did. Since nothing is filtered, pictures, logos, file icons, avatars, thumbnails and previews are never touched. Monochrome icons drawn as images (Docs' gray icon sprites, Material icons named `black-24dp`) are the exception: an image can't be recolored, so those are inverted. Dialog backdrops keep their dark color so they still dim the page. Stylesheets from `www.gstatic.com` (the Google bar) can't be read by the page, so `background.js` fetches them.

**Docs.** A Docs page is three layers: an SVG with the page background, a canvas with the text, and an SVG with the pictures. Only the first two are darkened, so pictures in the document are drawn exactly as they are.

**Sheets.** The grid is a single canvas, and pictures placed in cells are drawn into that same canvas, so a filter can't be used without inverting them. Instead `page.js` runs in the page's own JavaScript world and passes every fill and stroke color the grid sets through the same color math, leaving `drawImage()` (the pictures) alone. When a setting changes, it makes Sheets repaint the grid by reporting a viewport one pixel narrower around a `resize` event.

**Slides and Drive.** Slides are drawn as SVG with their colors in attributes, which recoloring doesn't touch. Drive's file viewer is a frame Google already draws dark, and the extension doesn't run in it. The sharing dialog is a frame too; the extension runs inside it.

Settings are cached in the site's `localStorage` so a page loads straight into the right mode instead of waiting for extension storage. The first recolor pass runs as soon as the main stylesheet has loaded, before the first paint.

### If Google changes its markup

Recoloring follows Google's stylesheets, so it doesn't depend on class names. The few that matter are in `recolor.js` (`CONTENT`: Docs page internals that follow the page setting; `SCRIM`: dialog backdrops; `ICON_IMAGE`: which images are monochrome icons) and in `dark.css` (the Docs page layers).

## Files

```
manifest.json            extension manifest (MV3)
recolor.js               recolors the interface from the page's stylesheets
content.js               detects the app, applies settings as classes on <html>, quick toggle
background.js            fetches cross-origin stylesheets for recolor.js
page.js                  Sheets grid recoloring (runs in the page's world)
dark.css                 Docs pages, icon images, frames, quick toggle
popup/                   toolbar popup
icons/icon.svg
```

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

**UI.** The interface is darkened with a CSS filter (`invert` + 180° `hue-rotate` so colors keep their hue, + reduced `contrast` for soft grays). Content that must keep its real colors is never put under that filter: the filter goes on the largest parts of the page that contain none of it, and the containers that do hold it get no filter and a transparent background. Pictures inside the filtered UI (avatars, file icons, Drive thumbnails) are inverted back. Dialog scrims are adjusted so they still dim the page instead of turning into a white haze.

**Docs.** A Docs page is three layers: an SVG with the page background, a canvas with the text, and an SVG with the pictures. Only the first two are darkened, so pictures in the document are drawn exactly as they are.

**Sheets.** The grid is a single canvas, and pictures placed in cells are drawn into that same canvas, so a filter can't be used without inverting them. Instead `page.js` runs in the page's own JavaScript world and passes every fill and stroke color the grid sets through the same math as the UI filter, leaving `drawImage()` (the pictures) alone. When a setting changes, it makes Sheets repaint the grid by reporting a viewport one pixel narrower around a `resize` event.

**Slides and Drive** keep slides, the filmstrip, and previews out of the filter.

Settings are cached in the site's `localStorage` so a page loads straight into the right mode instead of waiting for extension storage.

### If Google changes its markup

The list of containers that keep their real colors lives in `tools/build-css.mjs` (`KEEP`). If, say, slides or Docs pages come out inverted after a Google update, fix the selector there and rebuild:

```sh
node tools/build-css.mjs   # writes dark.css from src/dark.template.css
```

`dark.css` is generated: edit `src/dark.template.css` instead.

## Files

```
manifest.json            extension manifest (MV3)
content.js               detects the app, applies settings as classes on <html>, quick toggle
page.js                  Sheets grid recoloring (runs in the page's world)
dark.css                 generated stylesheet
src/dark.template.css    stylesheet source
tools/build-css.mjs      builds dark.css (expands the KEEP selector lists)
popup/                   toolbar popup
icons/icon.svg
```

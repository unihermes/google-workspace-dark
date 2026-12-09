// Fetches stylesheets the page can't read itself (cross-origin, such as the
// Google bar's CSS on www.gstatic.com), so recolor.js can recolor them too.

browser.runtime.onMessage.addListener((msg) => {
  if (!msg || msg.type !== "gwd-fetch-css" || !/^https:\/\/(www\.gstatic\.com|drive\.google\.com|docs\.google\.com)\//.test(msg.url)) {
    return undefined;
  }
  return fetch(msg.url, { credentials: "omit" })
    .then((r) => (r.ok ? r.text() : ""))
    .catch(() => "");
});

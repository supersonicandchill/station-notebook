// Network first so updates arrive; the cached copy is used only when offline.
var CACHE = "station-notebook-4";
var FILES = ["./", "index.html", "css/style.css", "js/store.js", "js/app.js", "js/data.js", "js/views.js", "js/pdfin.js", "vendor/pdf.min.mjs", "vendor/pdf.worker.min.mjs", "vendor/jspdf.umd.min.js", "manifest.webmanifest",
  "icons/add.png", "icons/today.png", "icons/crew.png", "icons/drills.png", "icons/notes.png", "icons/topics.png", "icons/doc.png", "icons/flag.png", "icons/edit.png", "icons/trash.png", "icons/backup.png", "icons/restore.png",
  "icons/app-180.png", "icons/app-192.png", "icons/app-512.png"];
self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf("station-notebook-") === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (e) {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: "no-cache" }).then(function (r) {
    if (r.ok) { var copy = r.clone(); caches.open(CACHE).then(function (c) { c.put(e.request, copy); }); }
    return r;
  }).catch(function () { return caches.match(e.request, { ignoreSearch: true }); }));
});

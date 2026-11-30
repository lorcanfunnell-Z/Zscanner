// Offline support and speed: keeps the page, chocolate data and models on the phone after the first visit.
// Bump VERSION whenever a page/code file changes so phones pick up the new version.
// Bump MODEL_VERSION only when a model file changes: models are big (several MB) and are loaded from the phone
// after the first visit (cache first), so a second visit doesn't download them again.
const VERSION = "scanner-v70";   // 30 Nov: the reference round offers "Turned: slope away from you" (admin only; the scanner is unchanged from v69: which-way-up retrained on real photos, shell checked only when it separates the top two)
const MODEL_VERSION = "models-6.2.0";   // 30 Nov: model6/quarter retrained on real photos (training/train_quarter_real.js); gallery unchanged (1409 references, 16-bit pack)
// choc3d/ (the 3D result-card mesh + materials, 3 Nov) treated the same as a model: large, static once published,
// only ever needed after a chocolate is identified - cache once and keep, rather than refetching every visit.
const isModel = url => /\/(model\d+\/|vendor\/tf\.min\.js|vendor\/mnv2\/|choc3d\/)/.test(url) && !/meta\.json/.test(url);   // settings (meta.json) always fresh
// 13 Nov: only what the client page needs before its first scan is fetched up front. The admin files, jszip and the
// 28 fallback photos (0.73 MB together, of a ~10 MB first visit) used to be precached too; they are still cached the
// first time they are actually used (network first, below), so the only change is that a result card viewed offline
// before that photo was ever fetched shows no fallback picture.
const FILES = [
  "./", "index.html", "styles.css", "app.js", "recognizer.js", "choc3d.js", "install.js", "idbstore.js", "hooks-config.js", "hooks.js", "manifest.webmanifest",
  "data/chocolates.js",   // models (model6) are saved on the phone the first time they load (cache first, below)
  "vendor/tf.min.js",
  "icons/icon-192.png", "icons/apple-touch-icon.png"
];
self.addEventListener("install", e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== MODEL_VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())
));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  // Models: from the phone if saved (cache first), else download once and save
  if (isModel(e.request.url)) {
    e.respondWith(caches.open(MODEL_VERSION).then(c => c.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request).then(res => {
      if (res.ok) c.put(e.request, res.clone());
      return res;
    }))));
    return;
  }
  // Everything else: network first, so updates show straight away; the saved copy is only used offline
  e.respondWith(fetch(e.request).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});

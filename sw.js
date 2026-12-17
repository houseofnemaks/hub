/* Nemak's Hub service worker: lets phones install the app and opens it fast.
   The app page is always fetched fresh when there is internet (so updates arrive at once);
   the saved copy is used only when the network is slow or down. Google (data) calls are never touched. */
var CACHE = 'nh-shell-v3';
var CDN = /^https:\/\/(fonts\.googleapis\.com|fonts\.gstatic\.com|cdnjs\.cloudflare\.com)\//;
var SHELL = ['./', 'promises.html', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return c.addAll(SHELL).then(function () {   // the tool that turns documents into pictures, so Share works offline too
      return c.add('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js').catch(function () {});
    });
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;
  if (CDN.test(req.url)) {   // fonts and document tools: keep a copy so they work with no signal
    e.respondWith(caches.open(CACHE).then(function (c) {
      return c.match(req).then(function (hit) {
        var net = fetch(req).then(function (res) { if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; }).catch(function () { return hit; });
        return hit || net;
      });
    }));
    return;
  }
  if (url.origin !== location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith(new Promise(function (resolve) {
      var done = false;
      var fallback = function () { caches.match('./').then(function (r) { if (!done && r) { done = true; resolve(r); } }); };
      var timer = setTimeout(fallback, 4000);
      fetch(req).then(function (res) {
        clearTimeout(timer);
        if (res.ok && url.pathname.replace(/\/$/, '/index.html').endsWith('/index.html')) {
          var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put('./', copy); });
        }
        if (!done) { done = true; resolve(res); }
      }).catch(function () {
        clearTimeout(timer);
        caches.match('./').then(function (r) { if (!done) { done = true; resolve(r || Response.error()); } });
      });
    }));
    return;
  }
  e.respondWith(caches.match(req).then(function (hit) {
    var net = fetch(req).then(function (res) {
      if (res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); }
      return res;
    }).catch(function () { return hit; });
    return hit || net;
  }));
});

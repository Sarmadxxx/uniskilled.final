/* Study Campus service worker. Registered only by studyhq.html with scope "/studyhq", so it controls
 * Study Campus pages and nothing else on uniskilled.com. It keeps a copy of Study Campus's own files so the
 * page opens offline (notes written offline wait on the device and sync later). It never touches
 * requests to other sites (Supabase, payments, analytics) and never caches API responses. */
var CACHE = 'studyhq-v71';
var SHELL = ['quad.css','quad-still-day.webp','quad-still-night.webp','quad-day.webp','quad-night.webp','quad-sky-day.webp','quad-sky-night.webp','quad-mask.webp','quad-living.js','studyhq-syllabus-logic.js','studyhq-syllabus.js','course-suggest.js','campus-menu.js','studyhq.html', 'studyhq.js', 'studyhq-today.js', 'studyhq-uni.js', 'studyhq-courses-logic.js', 'studyhq-courses.js', 'studyhq-courses.css', 'studyhq-progress.js', 'studyhq-progress.css', 'studyhq-lights.js', 'studyhq-universe.js', 'studyhq-today.css', 'studyhq-logic.js', 'studyhq-sky.js', 'studyhq-brain.js', 'studyhq-tutoring.js', 'studyhq-companion.js', 'studyhq-sources.js', 'studyhq-reader.js', 'studyhq-library.js', 'studyhq-quiz-logic.js', 'studyhq-quiz-engine.js', 'studyhq-quiz-files.js', 'studyhq-quiz.js', 'media/quiz/room-day.webp', 'media/quiz/room-day-phone.webp', 'media/quiz/room-night.webp', 'media/quiz/room-night-phone.webp', 'studyhq-brain-poster.webp', 'studyhq-brain-poster-phone.webp', 'studyhq-skin-garden.js', 'studyhq-skin-campus.js', 'studyhq.webmanifest',
  'site.css', 'ui.js', 'site-nav.js', 'supabase-config.js', 'vendor/supabase-js/2.39.3/supabase.js', 'fonts/fonts.css', 'fonts/source-serif-4-latin-opsz-normal.woff2', 'fonts/source-sans-3-latin-wght-normal.woff2',
  'vendor/three/0.170.0/three.module.min.js', 'vendor/three/0.170.0/addons/postprocessing/EffectComposer.js', 'vendor/three/0.170.0/addons/postprocessing/RenderPass.js',
  'vendor/three/0.170.0/addons/postprocessing/UnrealBloomPass.js', 'vendor/three/0.170.0/addons/postprocessing/OutputPass.js', 'vendor/three/0.170.0/addons/postprocessing/Pass.js',
  'vendor/three/0.170.0/addons/postprocessing/ShaderPass.js', 'vendor/three/0.170.0/addons/postprocessing/MaskPass.js', 'vendor/three/0.170.0/addons/shaders/CopyShader.js',
  'vendor/three/0.170.0/addons/shaders/LuminosityHighPassShader.js', 'vendor/three/0.170.0/addons/shaders/OutputShader.js'];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return Promise.all(SHELL.map(function (u) { return c.add(u).catch(function () {}); })); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) { return Promise.all(keys.filter(function (k) { return k.indexOf('studyhq-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;           // other sites: untouched
  var path = url.pathname.replace(/^\//, '');
  if (path === 'studyhq') path = 'studyhq.html';                                     // clean address, same page
  if (SHELL.indexOf(path) === -1) return;                                             // only Study Campus's own files
  // Network first so updates arrive at once; the cached copy is used only when offline.
  e.respondWith(fetch(req).then(function (res) {
    if (res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); }
    return res;
  }).catch(function () { return caches.match(path === 'studyhq.html' ? 'studyhq.html' : req, { ignoreSearch: true }); }));
});

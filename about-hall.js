// About page: the camera moves through the exam hall as you scroll, then the laptop shows the real screens.
// Without this script, or with reduced motion, the page is a normal list with the same words and pictures.
(function () {
  var P = '/media/about/', calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var price = document.getElementById('price');
  function sum() {
    var v = +price.value, n = Math.round(v * 80) / 100;
    document.getElementById('priceOut').textContent = '\u20ac' + v;
    document.querySelectorAll('.path .full').forEach(function (e) { e.textContent = '\u20ac' + v; });
    document.querySelector('.path .net').textContent = '\u20ac' + (n % 1 ? n.toFixed(2) : n);
  }
  price.addEventListener('input', sum); sum();
  if (calm) return;

  var walk = document.getElementById('walk'), stage = walk.querySelector('.stage'), film = walk.querySelector('.film'), first = walk.querySelector('.first'), mid = walk.querySelector('.mid'),
      veil = walk.querySelector('.veil'), lap = walk.querySelector('.lap'), rail = walk.querySelector('.rail'), stops = [].slice.call(walk.querySelectorAll('.stops li')),
      tabs = [].slice.call(rail.children), shots = [].slice.call(lap.children), lamps = document.getElementById('lamps'), lit = lamps.querySelector('.lit');
  var cv = document.createElement('canvas'), cx = cv.getContext('2d', { alpha: false });
  film.appendChild(cv);
  // the laptop screen's corners in the last picture (from the 3D scene), and the picture's shape
  var SET = {"wide": {"dir": "walk", "n": 71, "w": 1920, "h": 1080, "last": "desk.webp", "quad": [[0.50994, 0.22841], [0.97289, 0.22841], [0.9697, 0.76975], [0.50987, 0.76975]]}, "phone": {"dir": "walk-phone", "n": 35, "w": 720, "h": 1440, "last": "desk-phone.webp", "quad": [[0.11469, 0.26389], [0.88531, 0.26389], [0.87299, 0.51559], [0.12701, 0.51559]]}};
  var TRAVEL = 2.3, STOP = .85, set, W, H, cur = -1, at = -1, busy = false;
  function show(el, yes) { el.classList.toggle('hid', !yes); }
  function load(s) {
    if (s.img) return; s.img = [];
    // every eighth picture first, so scrolling works early; the rest fill in
    var order = []; [8, 4, 2, 1].forEach(function (g) { for (var i = 0; i < s.n; i += g) if (order.indexOf(i) < 0) order.push(i); });
    var k = 0;
    (function next() {
      if (k >= order.length) return; var i = order[k++], im = new Image();
      im.onload = function () { s.img[i] = im; ask(); next(); }; im.onerror = next; im.src = P + s.dir + '/' + i + '.webp';
    })();
    (function next2() { if (k >= order.length) return; var i = order[k++], im = new Image(); im.onload = function () { s.img[i] = im; ask(); next2(); }; im.onerror = next2; im.src = P + s.dir + '/' + i + '.webp'; })();
    s.end = new Image(); s.end.onload = ask; s.end.src = P + s.last;
  }
  function cover() { var r = Math.max(W / s0().w, H / s0().h); return { w: s0().w * r, h: s0().h * r, x: (W - s0().w * r) / 2, y: (H - s0().h * r) / 2 }; }
  function s0() { return set; }
  // place the flat screen on the four corners of the laptop
  function warp(q, w, h) {
    var x0 = q[0][0], y0 = q[0][1], x1 = q[1][0], y1 = q[1][1], x2 = q[2][0], y2 = q[2][1], x3 = q[3][0], y3 = q[3][1];
    var dx1 = x1 - x2, dx2 = x3 - x2, sx = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, sy = y0 - y1 + y2 - y3, d = dx1 * dy2 - dx2 * dy1;
    var g = (sx * dy2 - dx2 * sy) / d, k = (dx1 * sy - sx * dy1) / d;
    return 'matrix3d(' + [(x1 - x0 + g * x1) / w, (y1 - y0 + g * y1) / w, 0, g / w, (x3 - x0 + k * x3) / h, (y3 - y0 + k * y3) / h, 0, k / h, 0, 0, 1, 0, x0, y0, 0, 1].join(',') + ')';
  }
  function size() {
    W = stage.clientWidth; H = stage.clientHeight; set = W / H < .8 ? SET.phone : SET.wide;
    var d = Math.min(devicePixelRatio || 1, 2); cv.width = Math.round(Math.min(W * d, 1920)); cv.height = Math.round(cv.width * H / W);
    walk.style.height = 'calc(' + (1 + TRAVEL + STOP * stops.length) * 100 + 'svh)';
    var c = cover(); lap.style.transform = warp(set.quad.map(function (p) { return [c.x + p[0] * c.w, c.y + p[1] * c.h]; }), 1180, 779);
    load(set); cur = -1; at = -1; ask();
  }
  function draw(im) {
    if (!im) return; var r = Math.max(cv.width / im.naturalWidth, cv.height / im.naturalHeight), w = im.naturalWidth * r, h = im.naturalHeight * r;
    cx.drawImage(im, (cv.width - w) / 2, (cv.height - h) / 2, w, h);
  }
  function near(i, d) { while (i >= 0 && i < set.n) { if (set.img[i]) return i; i += d; } return -1; }
  function paint() {
    busy = false;
    var y = -walk.getBoundingClientRect().top / H, u = Math.min(1, Math.max(0, y / TRAVEL));
    if (y < 1 + TRAVEL + STOP * stops.length) {
      film.style.visibility = u > .004 ? 'visible' : 'hidden';
      // the picture glides after the scroll and always comes to rest on an even, fully rendered frame
      var goal = Math.round(u * (set.n - 1) / 2) * 2, gap = goal - at;
      at = at < 0 || Math.abs(gap) < .5 ? goal : at + gap * .16;
      if (at !== goal) ask();
      if (at === set.n - 1 && set.end.naturalWidth && set.end.complete) draw(set.end);
      else { var a = near(Math.round(at), -1); if (a >= 0) draw(set.img[a]); }
      show(first, u < .13); show(mid, u > .3 && u < .74);
      var i = u < .985 || at < set.n - 2 ? -1 : Math.min(stops.length - 1, Math.max(0, Math.floor((y - TRAVEL) / STOP)));
      if (i !== cur) {
        cur = i; var yes = i >= 0; show(veil, yes); show(lap, yes); show(rail, yes);
        stops.forEach(function (s, k) { show(s, k === i); });
        tabs.forEach(function (t, k) { t.setAttribute('aria-current', k === i); });
        shots.forEach(function (s, k) { if ((yes || u > .5) && !s.src) s.src = s.dataset.src; s.classList.toggle('is', k === i); });
      }
    }
    var l = lamps.getBoundingClientRect(), t = Math.min(1, Math.max(0, (-l.top / H + .35) / 1.15)), e = t * t * 135;
    lit.style.setProperty('--a', (e - 16) + '%'); lit.style.setProperty('--z', e + '%');
  }
  function ask() { if (!busy) { busy = true; requestAnimationFrame(paint); } }
  tabs.forEach(function (t, k) { t.addEventListener('click', function () { scrollTo({ top: walk.offsetTop + (TRAVEL + STOP * (k + .4)) * H, behavior: 'auto' }); }); });
  walk.classList.add('on');
  stops.forEach(function (s) { s.classList.add('hid'); });
  addEventListener('scroll', ask, { passive: true }); addEventListener('resize', size); size();
})();

/* The shelf on the Study Campus landing page (study-campus.html): sample books standing in the library hall.
 * Covers, spines and book shapes are the ones of the real library (studyhq-library.js, 16 Dec 2026), copied so the page
 * does not load all of Study Campus. Drawn with three.js (vendor/three) only while the hall is on screen and something moves.
 *   CampusShelf.start({ canvas, hall, onPick }) → { go(±1), front(key), add(item), scroll({open, x, y, size}) } or null without 3D */
window.CampusShelf = (function () {
  'use strict';
  var SF = 'Source Serif 4', UF = 'Source Sans 3', RM = matchMedia('(prefers-reduced-motion: reduce)').matches, FINE = matchMedia('(hover:hover)').matches;
  var covers = {}, api = { colorOf: function () { return '#0F2460'; } };
  function E(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function T(k, en) { return en; }
  function cl(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function ss(x) { x = cl(x, 0, 1); return x * x * (3 - 2 * x); }
  var TH, gl, pend = 0, pageTex, wake = function () {};
  function reveal() { if (gl && pend <= 0) gl.domElement.classList.add('on'); }
  function ctex(w, h, f) { var c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')); var t = new TH.CanvasTexture(c); t.colorSpace = TH.SRGBColorSpace; t.anisotropy = 8; return t; }
  function dim3(it) { var b = it.type === 'book', h = b ? .88 + ((it.title.length * 7) % 13) / 100 : { article: .9, thesis: .97, note: .8, slide: .72 }[it.type]; return { h: h, cw: h * vw(it) / 450, t: b ? .085 + Math.min(it.pages || 260, 700) / 5000 : it.type === 'thesis' ? .115 : .085 }; }
  function mix(a, b, k) { function h(x) { return [1, 3, 5].map(function (i) { return parseInt(x.substr(i, 2), 16); }); } var A = h(a), B = h(b); return '#' + A.map(function (v, i) { return Math.round(v + (B[i] - v) * k).toString(16).padStart(2, '0'); }).join(''); }
  function tone(it) { var c = it.ck ? api.colorOf(it.ck) : '#0F2460'; if (!/^#[0-9a-f]{6}$/i.test(c)) c = '#0F2460'; return c; }
  function hash(s) { var n = 0; for (var i = 0; i < s.length; i++) n = (n * 31 + s.charCodeAt(i)) >>> 0; return n; }
  // Covers: [cloth, lettering, second colour, accent]. Lettering on cloth is at least 4.5 to 1.
  var CLOTH = [['#0B5C8E', '#F9F4E6', '#62B6DD', '#F4C552'], ['#B2382A', '#FBF3E4', '#EE8A6C', '#FFD79A'], ['#1B6548', '#F7F3E3', '#79C39A', '#F5CC6A'], ['#F0B42B', '#2A1D05', '#CB7A12', '#8C2F1B'],
    ['#6A2C6C', '#FBF1EC', '#C28BC6', '#F5B79C'], ['#93CDEB', '#0A2946', '#2C7DB4', '#FFF4CC'], ['#A84509', '#FFF4E2', '#F29A54', '#FFE08F'], ['#0E6F69', '#F4F7EA', '#69CBBF', '#FFDF88'],
    ['#F39382', '#3B0E0A', '#C7483F', '#FFE6CC'], ['#3A399C', '#F6F3FF', '#908FE8', '#FF9F7C'], ['#9BD9BF', '#0B3A2D', '#2B9A75', '#FFF1C8'], ['#9A1D49', '#FFF2EC', '#E77C9C', '#F8CA76'],
    ['#566319', '#FAF6E0', '#B2C158', '#F7E5A6'], ['#15245E', '#F6F1E4', '#5F7CDA', '#F6BB4C']];
  var DEEP = ['#101F52', '#4A1220', '#0F3B2E', '#3A1747', '#0B3A4A', '#43260F', '#33401A', '#232A3A'];
  function pal(it) { return CLOTH[(it.n || 0) % CLOTH.length]; }
  function motif(it) { return ART[((it.n || 0) * 3 + 5) % ART.length]; }
  function wrap(t, m) { var o = ['']; String(t).split(/\s+/).forEach(function (w) { while (w.length > m + 4) { if (o[o.length - 1]) o.push(''); o[o.length - 1] = w.slice(0, m); w = w.slice(m); o.push(''); } var l = o.length - 1; if ((o[l] + ' ' + w).trim().length > m && o[l]) o.push(w); else o[l] = (o[l] + ' ' + w).trim(); }); return o.filter(Boolean); }
  function cut(lines, n) { if (lines.length > n) { lines = lines.slice(0, n); lines[n - 1] = lines[n - 1].replace(/[\s.,;:]+$/, '') + '…'; } return lines; }
  function line(t, x, y, s, f, fam, wt, mid) { return '<text x="' + x + '" y="' + y + '"' + (mid ? ' text-anchor="middle"' : '') + ' font-family="\'' + fam + '\'" font-weight="' + wt + '" font-size="' + s + '" fill="' + f + '" letter-spacing="' + (mid ? 0 : -s * .012) + '">' + E(t) + '</text>'; }
  function txt(t, x, y, s, m, f, fam, wt, lh, mx) { return cut(wrap(t, m), mx).map(function (l, i) { return line(l, x, y + i * s * lh, s, f, fam, wt); }).join(''); }
  function R(x, y, w, h, f, r) { return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + f + '" rx="' + (r || 0) + '"/>'; }
  function C(x, y, r, f) { return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + f + '"/>'; }
  function P(d, f, x) { return '<path d="' + d + '" fill="' + f + '" ' + (x || '') + '/>'; }
  function rep(k, f) { var s = ''; for (var i = 0; i < k; i++) s += f(i); return s; }
  var ART = [
    function (b, i, a, c) { return rep(6, function (k) { var h = 230 - k * 38, s = 40 + k * 4, d = 'M0 450'; for (var x = 0; x <= 306; x += 6) d += 'L' + x + ' ' + (450 - h * Math.exp(-Math.pow(x - 153, 2) / (2 * s * s * 1.4))).toFixed(1); return P(d + 'L306 450Z', k === 3 ? c : k % 2 ? b : a); }); },
    function (b, i, a, c) { return rep(48, function (k) { var x = k % 6, y = k / 6 | 0; return C(40 + x * 45, 196 + y * 33, (3 + 12 * Math.exp(-(Math.pow(x - 2.5, 2) + Math.pow(y - 3.5, 2)) / 7)).toFixed(1), k === 26 ? c : (x + y) % 2 ? a : i); }); },
    function (b, i, a, c) { return P('M0 170H306V450H0Z', c) + P('M0 190 306 420V450H270L0 244Z', a) + P('M306 190 0 420v30h36L306 244Z', i) + C(153, 318, 30, b); },
    function (b, i, a, c) { return rep(4, function (k) { var x = 28 + (k % 2) * 128, y = 170 + (k >> 1) * 124, d = k === 0 || k === 3; return R(x, y, 118, 118, d ? a : c) + P('M' + x + ' ' + y + 'h118L' + x + ' ' + (y + 118) + 'Z', d ? c : b); }); },
    function (b, i, a, c) { return [[0, 170], [1, 120], [2, 104], [2, 60], [1, 140], [2, 90], [0, 110]].map(function (z, k) { return R(28 + z[0] * 38, 180 + k * 33, z[1], 20, k % 3 === 2 ? a : i, 10); }).join(''); },
    function (b, i, a, c) { return rep(11, function (k) { var h = 26 + k * 19; return R(22 + k * 24, 410 - h, 19, h, k % 3 === 0 ? c : a); }); },
    function (b, i, a, c) { return rep(4, function (k) { var s = 1 - k * .21, w = 125 * s, h = 250 * s; return P('M' + (153 - w) + ' 450V' + (450 - h * .55) + 'Q' + (153 - w) + ' ' + (450 - h * .85) + ' 153 ' + (450 - h) + 'Q' + (153 + w) + ' ' + (450 - h * .85) + ' ' + (153 + w) + ' ' + (450 - h * .55) + 'V450Z', [a, c, i, b][k]); }); },
    function (b, i, a, c) { return rep(34, function (k) { var x = 18 + (k * 83) % 272, y = 400 - x * .62 + ((k * 47) % 90 - 45); return C(x, y.toFixed(1), 5 + k % 4 * 2, k % 3 ? a : c); }) + P('M-5 414 311 218', 'none', 'stroke="' + i + '" stroke-width="9"'); }
  ];
  function isImg(it) { return it.kind === 'file' && it.mime !== 'application/pdf'; }
  function wide(it) { return isImg(it) || it.wide || (it.type === 'slide' && !covers[it.key]); }
  function vw(it) { return it.type === 'slide' || isImg(it) ? (wide(it) ? 600 : 318) : it.type === 'book' ? 306 : 318; }
  function art(it, pic) {
    var w = vw(it), c = tone(it), s = '', src = pic === false ? '' : covers[it.key] || '';
    if (src) return R(0, 0, w, 450, '#fff') + '<image href="' + E(src) + '" x="' + (isImg(it) ? 14 : 0) + '" y="' + (isImg(it) ? 14 : 0) + '" width="' + (isImg(it) ? w - 28 : w) + '" height="' + (isImg(it) ? 422 : 450) + '" preserveAspectRatio="xMidYMid slice"/>';
    if (it.type === 'book') {
      var p = pal(it), big = it.title.length <= 24, fs = big ? 35 : 29, m = big ? 13 : 16, n = cut(wrap(it.title, m), 4).length, win = mix(p[0], p[2], .16), by = it.by ? it.by + (it.year ? ', ' + it.year : '') : '', lay = (it.n || 0) % 3;
      var draw = function (x, y, w, h, box, bg) { return '<svg x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" viewBox="' + box + '" preserveAspectRatio="xMidYMid slice">' + R(0, 0, 306, 460, bg) + motif(it)(bg, p[1], p[2], p[3]) + '</svg>'; }, hinge = R(0, 0, 8, 450, 'rgba(0,0,0,.14)');
      var name = function (y) { return txt(it.title, 26, y, fs, m, p[1], SF, 600, 1.1, 4) + (by ? txt(by, 26, y + 25 + (n - 1) * fs * 1.1, 13.5, 32, p[1], UF, 600, 1.2, 1) : ''); };
      // 1: the drawing runs off the cover. 2: the drawing on top, the title below. 0: the drawing in a frame.
      if (lay === 1) return R(0, 0, 306, 450, p[0]) + draw(0, 196, 306, 216, '0 186 306 216', p[0]) + R(0, 410, 306, 40, p[0]) + name(56) + txt(it.course, 26, 435, 13.5, 30, p[1], UF, 700, 1, 1) + hinge;
      if (lay === 2) return R(0, 0, 306, 450, p[0]) + draw(0, 0, 306, 222, '0 170 306 222', win) + R(0, 222, 306, 7, p[3]) + name(272 - (n > 3 ? 8 : 0)) + txt(it.course, 26, 434, 13.5, 30, p[1], UF, 700, 1, 1) + hinge;
      return R(0, 0, 306, 450, p[0]) + name(56) + draw(26, 188, 254, 206, '0 162 306 248', win) + R(26, 410, 254, 1.2, p[2]) + txt(it.course, 26, 432, 13.5, 30, p[1], UF, 700, 1, 1) + hinge;
    }
    if (it.type === 'thesis') {
      var g = '#E6C36A', l = cut(wrap(it.title, 16), 6), y = 150 - l.length * 6;
      return R(0, 0, w, 450, DEEP[(it.n || 0) % DEEP.length]) + '<rect x="18" y="18" width="' + (w - 36) + '" height="414" fill="none" stroke="' + g + '" stroke-width="2"/><rect x="24" y="24" width="' + (w - 48) + '" height="402" fill="none" stroke="' + g + '" stroke-width=".8"/>' +
        line(it.course.slice(0, 30), w / 2, 70, 14, g, UF, 700, true) + l.map(function (t, i) { return line(t, w / 2, y + i * 33, 28, g, SF, 600, true); }).join('') + R(w / 2 - 30, 336, 60, 1.5, g) + line(T('thesis', 'Thesis'), w / 2, 362, 17, g, SF, 500, true) + (it.by ? line(it.by.slice(0, 34), w / 2, 388, 14, g, UF, 600, true) : '') + (it.year ? line(it.year, w / 2, 408, 14, g, UF, 600, true) : '');
    }
    if (it.type === 'article') {
      var q = pal(it), an = cut(wrap(it.title, 21), 4).length, qb = mix(q[0], q[2], .3);   // a journal issue: colour and a drawing above, the paper below
      return R(0, 0, w, 450, '#FDFDFB') + R(0, 0, w, 200, q[0]) + txt(it.title, 26, 56, 25, 21, q[1], SF, 600, 1.15, 4) + (it.by ? txt(it.by + (it.year ? ', ' + it.year : ''), 26, 60 + an * 29, 13, 40, q[1], UF, 700, 1.2, 1) : '') +
        '<svg x="0" y="200" width="' + w + '" height="104" viewBox="0 262 306 100" preserveAspectRatio="xMidYMid slice">' + R(0, 0, 306, 460, qb) + motif(it)(qb, q[1], q[2], q[3]) + '</svg>' +
        rep(2, function (k) { return rep(9, function (j) { return R(26 + k * 138, 326 + j * 12, j === 8 ? 70 : (j * 7) % 4 ? 126 : 112, 4.5, j === 0 && !k ? q[2] : '#BCC5D2'); }); });
    }
    if (it.type === 'note') {
      s = R(0, 0, w, 450, '#FFFDF2') + rep(14, function (k) { return R(0, 92 + k * 25.6, w, 1.2, '#BFD6EA'); }) + R(0, 0, w, 40, c) + rep(11, function (k) { return C(20 + k * 28, 40, 5, '#0A1630'); }) + txt(it.title, 24, 84, 23, 25, '#14243B', SF, 600, 1, 1);
      var ny = 112.5; String(it.body || '').split('\n').forEach(function (t) { wrap(t, 36).forEach(function (z) { if (ny < 435) s += line(z, 24, ny, 15.5, '#33486A', UF, 500); ny += 25.6; }); });
      return s;
    }
    return R(0, 0, w, 450, '#fff') + R(0, 0, w * .326, 450, c) + txt(it.title, w * .376, 96, w > 400 ? 42 : 24, w > 400 ? 15 : 14, '#14243B', SF, 600, 1.1, 4) + txt(it.course, w * .04, 60, w > 400 ? 24 : 13, 11, '#fff', UF, 800, 1.1, 2) + rep(3, function (k) { return C(w * .39, 300 + k * 40, w * .01, c) + R(w * .424, 294 + k * 40, w * [.45, .366, .3][k], 11, '#C7D0DD', 5); });
  }
  function unesc(x) { var d = document.createElement('textarea'); d.innerHTML = x; return d.value; }
  function coverTex(it) {
    var w = vw(it), k = 1.8, words = [], rest = art(it, false).replace(/<text ([^>]*)>([\s\S]*?)<\/text>/g, function (_, a, x) { var o = {}; a.replace(/([\w-]+)="([^"]*)"/g, function (_, n, v) { o[n] = v; }); words.push([o, unesc(x)]); return ''; });
    var t = ctex(Math.round(w * k), Math.round(450 * k), function (g) { g.fillStyle = it.type === 'book' ? pal(it)[0] : '#fff'; g.fillRect(0, 0, 9999, 9999); }), g = t.image.getContext('2d'), im = new Image(), pic = covers[it.key];
    function finish() { t.needsUpdate = true; pend--; reveal(); wake(); }
    pend++;
    im.onerror = finish;
    im.onload = function () {
      g.setTransform(k, 0, 0, k, 0, 0);
      if (pic) { var m = isImg(it) ? 14 : 0, W = w - 2 * m, Hh = 450 - 2 * m, r = Math.max(W / im.width, Hh / im.height); g.fillStyle = '#fff'; g.fillRect(0, 0, w, 450); g.save(); g.beginPath(); g.rect(m, m, W, Hh); g.clip(); g.drawImage(im, m + (W - im.width * r) / 2, m + (Hh - im.height * r) / 2, im.width * r, im.height * r); g.restore(); finish(); return; }
      g.drawImage(im, 0, 0, w, 450);
      words.forEach(function (x) { var o = x[0]; g.font = o['font-weight'] + ' ' + o['font-size'] + 'px ' + o['font-family']; g.fillStyle = o.fill; g.textAlign = o['text-anchor'] === 'middle' ? 'center' : 'left'; if ('letterSpacing' in g) g.letterSpacing = (o['letter-spacing'] || 0) + 'px'; g.fillText(x[1], +o.x, +o.y); });
      finish();
    };
    im.src = pic || 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="' + w * k + '" height="' + 450 * k + '" viewBox="0 0 ' + w + ' 450">' + rest + '</svg>');
    return t;
  }
  function look(it) { var c = tone(it), p; if (it.type === 'book') { p = pal(it); return [p[0], p[1], p[2]]; } return it.type === 'thesis' ? [DEEP[(it.n || 0) % DEEP.length], '#E6C36A', '#E6C36A'] : it.type === 'note' ? [c, '#fff', '#fff'] : it.type === 'article' ? [pal(it)[0], pal(it)[1], pal(it)[3]] : ['#E6EDF4', '#14243B', c]; }
  function spineTex(it, d) {
    var L = look(it), h = 820, bk = it.type === 'book', th = it.type === 'thesis', w = Math.max(64, Math.round(h * d.t / d.h * (bk ? 1.22 : 1)));
    return ctex(w, h, function (g) {
      g.fillStyle = L[0]; g.fillRect(0, 0, w, h); g.fillStyle = L[2];
      if (bk || th) [34, 46, h - 92, h - 80].forEach(function (y) { g.fillRect(0, y, w, y === 34 || y === h - 80 ? 4 : th ? 2 : 7); });
      if (it.type === 'article') g.fillRect(0, 0, w, 58); if (it.type === 'slide') { g.beginPath(); g.arc(w / 2, h - 46, 13, 0, 7); g.fill(); }
      var fam = '"' + (bk || th ? SF : UF) + '"', top = bk || th ? 74 : it.type === 'article' ? 78 : 34, room = h - (bk || th ? 190 : 130), fs = Math.min(w * (bk ? .4 : .46), 58), rows = [it.title];
      function F(x) { g.font = '600 ' + x + 'px ' + fam; } function W(x) { return g.measureText(x).width; }
      F(fs);
      if (W(it.title) > room) {
        var one = fs * room / W(it.title), ws = it.title.split(' '), best = null;
        for (var i = 1; i < ws.length; i++) { var p = [ws.slice(0, i).join(' '), ws.slice(i).join(' ')], m = Math.max(W(p[0]), W(p[1])); if (!best || m < best.m) best = { p: p, m: m }; }
        var two = best ? Math.min(w * .3, fs * room / best.m) : 0; if (two > one || (one < w * .27 && two > one * .9)) { rows = best.p; fs = two; } else fs = one;
      }
      fs = Math.max(fs, 17); F(fs); g.save(); g.translate(w / 2, top); g.rotate(Math.PI / 2); g.fillStyle = L[1]; g.textBaseline = 'middle';
      rows.forEach(function (r, i) { if (W(r) > room) { while (r.length > 3 && W(r + '…') > room) r = r.slice(0, -1); r = r.trim() + '…'; } g.fillText(r, 0, (i - (rows.length - 1) / 2) * fs * 1.08); }); g.restore();
    });
  }
  function make(it, d) {
    var g = new TH.Group(), L = look(it), a = L[0], h = d.h, t = d.t, cw = d.cw, hard = it.type === 'book' || it.type === 'thesis', i;
    function std(o) { return new TH.MeshStandardMaterial(Object.assign({ roughness: .5 }, o)); }
    function add(p, geo, mat, x, y, z) { var m = new TH.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); m.castShadow = m.receiveShadow = true; p.add(m); return m; }
    function box(x, y, z) { return new TH.BoxGeometry(x, y, z); }
    var front = std({ map: coverTex(it), roughness: hard ? .38 : .72 }), spine = std({ map: spineTex(it, d), roughness: hard ? .42 : .72 }), edge = std({ color: a }), paper = std({ color: '#F7F2E6', roughness: .95 });
    var pg = it.pages && it.at >= it.pages ? std({ color: '#E0A92E', metalness: .25, roughness: .35 }) : std({ map: pageTex, roughness: .95 });
    if (hard) {
      var bt = .011, oh = .016, bu = it.type === 'book' ? Math.min(.05, t * .3) : .004, N = 14, V = [], U = [], X = [];
      var tp = std({ roughness: .95, map: ctex(300, 440, function (c) { c.fillStyle = '#FAF6EC'; c.fillRect(0, 0, 300, 440); c.fillStyle = '#2A3346'; c.font = '600 25px "' + SF + '"'; c.textAlign = 'center'; cut(wrap(it.title, 17), 5).forEach(function (l, i) { c.fillText(l, 150, 130 + i * 30); }); c.fillStyle = '#7C8496'; c.font = '600 14px "' + UF + '"'; c.fillText(String(it.by || it.course || '').slice(0, 34), 150, 310); }) });
      add(g, box(t - 2 * bt, h - 2 * oh, cw - oh), [tp, paper, pg, pg, pg, pg], 0, 0, oh / 2); add(g, box(bt, h, cw), edge, -t / 2 + bt / 2);
      var pv = new TH.Group(); pv.position.set(t / 2 - bt / 2, 0, cw / 2); g.add(pv); add(pv, box(bt, h, cw), [front, std({ color: it.type === 'thesis' ? '#E9E4D6' : L[1] }), edge, edge, edge, edge], 0, 0, -cw / 2); g.userData.pv = pv;
      for (i = 0; i <= N; i++) { var an = -Math.PI / 2 + Math.PI * i / N, x = Math.sin(an) * t / 2, z = Math.pow(Math.max(0, Math.cos(an)), .8) * bu; V.push(x, -h / 2, z, x, h / 2, z); U.push(i / N, 0, i / N, 1); if (i < N) { var k = i * 2; X.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } }
      var sg = new TH.BufferGeometry(); sg.setAttribute('position', new TH.Float32BufferAttribute(V, 3)); sg.setAttribute('uv', new TH.Float32BufferAttribute(U, 2)); sg.setIndex(X); sg.computeVertexNormals(); add(g, sg, spine, 0, 0, cw / 2);
      var sh = new TH.Shape(); sh.moveTo(-t / 2, 0); for (i = 0; i <= N; i++) sh.lineTo(V[i * 6], -V[i * 6 + 2]); var cap = add(g, new TH.ShapeGeometry(sh), std({ color: a, side: 2 }), 0, h / 2, cw / 2); cap.rotation.x = -Math.PI / 2;
    } else {
      var sl = it.type === 'slide'; add(g, box(t, h, cw), [front, paper, sl ? edge : pg, pg, spine, sl ? edge : pg]); var me = std({ color: '#C9D0DA', metalness: .35, roughness: .3 });
      if (it.type === 'article') [-1, 1].forEach(function (n) { add(g, box(.006, .05, .007), me, t / 2 + .002, n * h * .27, cw / 2 - .022); });
      if (it.type === 'note') { var tg = new TH.TorusGeometry(t / 2 + .012, .0042, 8, 22); for (i = 0; i < 10; i++) add(g, tg, me, 0, h / 2 - .022, cw * (.43 - i * .0955)); }
    }
    if (it.pages && it.at && it.at < it.pages) add(g, box(.004, .07, .045), std({ color: '#E23D3D', roughness: .6 }), t * .5 - t * (it.at / it.pages), h / 2 + .005, -cw * .22);
    g.rotation.order = 'ZXY'; g.traverse(function (m) { m.userData.g = g; }); return g;
  }
  // The open page: a short text written for this sample, with one highlighted line.
  function openPage() {
    return ctex(1040, 1480, function (c) {
      c.fillStyle = '#FBF7EC'; c.fillRect(0, 0, 1040, 1480);
      var g = c.createLinearGradient(0, 0, 150, 0); g.addColorStop(0, 'rgba(70,52,22,.34)'); g.addColorStop(1, 'rgba(70,52,22,0)'); c.fillStyle = g; c.fillRect(0, 0, 150, 1480);
      c.fillStyle = '#6A6F7D'; c.font = '600 27px "' + UF + '"'; c.fillText('Inference from Samples', 130, 112); c.textAlign = 'right'; c.fillText('186', 930, 112); c.textAlign = 'left';
      c.fillStyle = '#1D2740'; c.font = '600 64px "' + SF + '"'; c.fillText('How wide is an interval?', 130, 240);
      c.font = '500 39px "' + SF + '"'; var y = 336;
      [['A confidence interval gives a range of', 0], ['plausible values for the thing you want to', 0], ['know. Its width tells you how precise the', 0], ['estimate is.', 0], null, ['A larger sample makes the interval', 1], ['narrower, because the standard error', 1], ['shrinks as the sample grows.', 1], null, ['To halve the width you need about four', 0], ['times as many observations. That is why', 0], ['a study often stops well before the', 0], ['interval is as narrow as you would like.', 0]].forEach(function (l) {
        if (!l) { y += 34; return; } if (l[1]) { c.fillStyle = '#FFE27A'; c.fillRect(122, y - 40, c.measureText(l[0]).width + 16, 54); } c.fillStyle = '#1D2740'; c.fillText(l[0], 130, y); y += 58;
      });
      c.strokeStyle = '#1D2740'; c.lineWidth = 4; [[330, 250, 'n = 25'], [420, 125, 'n = 100']].forEach(function (r, i) { var yy = 1215 + i * 104, x = 590, w = r[1]; c.beginPath(); c.moveTo(x - w, yy); c.lineTo(x + w, yy); c.moveTo(x - w, yy - 17); c.lineTo(x - w, yy + 17); c.moveTo(x + w, yy - 17); c.lineTo(x + w, yy + 17); c.stroke(); c.beginPath(); c.arc(x, yy, 10, 0, 7); c.fillStyle = '#1D2740'; c.fill(); c.font = '600 32px "' + UF + '"'; c.fillText(r[2], 130, yy + 11); });
    });
  }

  // The page before it, on the inside of the open cover.
  function leftPage() {
    return ctex(1040, 1480, function (c) {
      c.fillStyle = '#F8F3E6'; c.fillRect(0, 0, 1040, 1480);
      var g = c.createLinearGradient(1040, 0, 890, 0); g.addColorStop(0, 'rgba(70,52,22,.34)'); g.addColorStop(1, 'rgba(70,52,22,0)'); c.fillStyle = g; c.fillRect(890, 0, 150, 1480);
      c.fillStyle = '#6A6F7D'; c.font = '600 27px "' + UF + '"'; c.fillText('185', 110, 112); c.textAlign = 'right'; c.fillText('Chapter 9', 910, 112); c.textAlign = 'left';
      c.fillStyle = '#1D2740'; c.font = '500 39px "' + SF + '"'; var y = 220;
      ['Ask twenty students how long they slept', 'and you get one average. Ask another', 'twenty and you get a different one. Both', 'groups are honest. They are only small.', '', 'Draw many samples and their averages', 'pile up around the true value.'].forEach(function (l) { if (l) c.fillText(l, 110, y); y += l ? 58 : 34; });
      c.strokeStyle = '#1D2740'; c.lineWidth = 4; c.beginPath(); c.moveTo(110, 1300); c.lineTo(910, 1300); c.stroke();
      [1, 2, 4, 7, 11, 13, 12, 8, 4, 2, 1].forEach(function (h, i) { c.fillStyle = i === 5 ? '#F4C552' : '#62A6CF'; c.fillRect(132 + i * 70, 1298 - h * 38, 58, h * 38); });
      c.fillStyle = '#6A6F7D'; c.font = '600 29px "' + UF + '"'; c.fillText('Averages of 65 samples', 110, 1360);
    });
  }

  async function start(o) {
    var probe = document.createElement('canvas'); if (!probe.getContext('webgl2')) return null;
    TH = await import(new URL('vendor/three/0.170.0/three.module.min.js', document.baseURI).href);
    await Promise.all(['600 20px "' + SF + '"', '500 20px "' + SF + '"', '600 20px "' + UF + '"', '700 20px "' + UF + '"'].map(function (f) { return document.fonts.load(f); })).catch(function () {});
    var cv = o.canvas, lost = false; gl = new TH.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, powerPreference: 'low-power' });
    gl.shadowMap.enabled = true; gl.shadowMap.type = TH.PCFShadowMap; gl.setClearColor(0, 0);
    cv.addEventListener('webglcontextlost', function (e) { e.preventDefault(); lost = true; cv.classList.remove('on'); });
    var scene = new TH.Scene(), cam = new TH.PerspectiveCamera(17, 1, .5, 60), vcam = cam.clone(), books = new TH.Group(), ray = new TH.Raycaster(); scene.add(books);
    // the light of the hall: warm shelves on the right, blue windows on the left
    var es = new TH.Scene(); es.background = new TH.Color('#1a2540');
    [['#ffd9a6', 7, 6, 4, 6, 3, 3], ['#7fb2ff', 5, 3, 7, -6, 3, 3], ['#fff3df', 4, 7, 1.5, 0, 7, 2]].forEach(function (p) { var m = new TH.Mesh(new TH.PlaneGeometry(p[2], p[3]), new TH.MeshBasicMaterial({ color: new TH.Color(p[0]).multiplyScalar(p[1]), side: 2 })); m.position.set(p[4], p[5], p[6]); m.lookAt(0, 0, 0); es.add(m); });
    var pm = new TH.PMREMGenerator(gl); scene.environment = pm.fromScene(es, .03).texture; scene.environmentIntensity = .75; pm.dispose();
    scene.add(new TH.HemisphereLight('#dfe8ff', '#3a2c1c', .75));
    var key = new TH.DirectionalLight('#fff0da', 2.5); key.position.set(1.6, 3.2, 4.4); key.castShadow = true; key.shadow.mapSize.set(2048, 1024); key.shadow.radius = 8; key.shadow.bias = -.0006; key.shadow.normalBias = .012; scene.add(key, key.target);
    var sc = key.shadow.camera; sc.left = -4; sc.right = 4; sc.top = 2.4; sc.bottom = -1.6; sc.near = .5; sc.far = 14; sc.updateProjectionMatrix();
    var rim = new TH.DirectionalLight('#6fa6ff', 1.1); rim.position.set(-4, 2, 1.5); scene.add(rim);
    pageTex = ctex(128, 32, function (g) { g.fillStyle = '#F4EEDF'; g.fillRect(0, 0, 128, 32); for (var i = 0; i < 128; i += 2) { g.fillStyle = 'rgba(110,92,60,' + (.1 + ((i * 37) % 11) / 34) + ')'; g.fillRect(i, 0, 1, 32); } });
    // the polished floor: the books seen from below, softer the further they are from the floor
    var rt = new TH.WebGLRenderTarget(4, 4, { type: TH.HalfFloatType, samples: 2 }), res = new TH.Vector2();
    var floor = new TH.Mesh(new TH.PlaneGeometry(60, 7), new TH.ShaderMaterial({ transparent: true, depthWrite: false, premultipliedAlpha: true, uniforms: { t: { value: rt.texture }, res: { value: res } },
      vertexShader: 'varying vec3 p;void main(){vec4 q=modelMatrix*vec4(position,1.);p=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}',
      fragmentShader: 'uniform sampler2D t;uniform vec2 res;varying vec3 p;void main(){vec2 u=gl_FragCoord.xy/res;u.y=1.-u.y;float d=clamp(p.z/2.6,0.,1.);float b=.0012+.011*d;vec4 s=vec4(0.);float n=0.;for(int i=-3;i<=3;i++)for(int j=-3;j<=3;j++){vec2 o=vec2(float(i),float(j));float g=exp(-dot(o,o)/7.);s+=g*texture2D(t,u+o*b*.5*vec2(res.y/res.x,1.));n+=g;}s/=n;float k=.5*(1.-smoothstep(.05,1.,d));vec3 c=s.a>.001?s.rgb/s.a:vec3(0.);c=pow(clamp(c,0.,1.),vec3(1./2.2));gl_FragColor=vec4(c*s.a*k,s.a*k);}' }));
    floor.rotation.x = -Math.PI / 2; floor.position.z = 2.2; scene.add(floor);
    var contact = new TH.Mesh(new TH.PlaneGeometry(60, 7), new TH.ShadowMaterial({ color: '#01040d', opacity: .55 })); contact.rotation.x = -Math.PI / 2; contact.position.set(0, .001, 2.2); contact.receiveShadow = true; scene.add(contact);

    var els = [], s = 0, t = 0, V = { open: 0, x: .2, y: .15, size: .42 }, now = Object.assign({}, V), raf = 0, last = 0, mx = -1, my = -1, tx = 0, ty = 0, hov = -1, act = -1, drag = null, moved = false, W = 1, H = 1, seen = true;
    function mesh(it) { var d = dim3(it), g = make(it, d); if (it.open) { var m = g.children[0].material[0]; m.map = openPage(); m.color.set('#fff'); m.needsUpdate = true; m = g.userData.pv.children[0].material[1]; m.map = leftPage(); m.color.set('#dfe4f2'); m.roughness = .95; m.needsUpdate = true; } books.add(g); return { it: it, d: d, g: g, lift: 0, o: 0, drop: 0 }; }
    els = o.items.map(mesh); s = t = o.first || 0;
    function size() { W = cv.clientWidth; H = cv.clientHeight; if (!W || !H) return; gl.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75)); gl.setSize(W, H, false); var p = gl.getPixelRatio(); rt.setSize(Math.max(1, W * p * .5 | 0), Math.max(1, H * p * .5 | 0)); res.set(W * p, H * p); cam.aspect = vcam.aspect = W / H; cam.updateProjectionMatrix(); vcam.updateProjectionMatrix(); wake(); }
    function pick(x, y) { var r = cv.getBoundingClientRect(); ray.setFromCamera(new TH.Vector2((x - r.left) / r.width * 2 - 1, 1 - (y - r.top) / r.height * 2), cam); var h = ray.intersectObjects(books.children, true)[0]; return h ? els.findIndex(function (b) { return b.g === h.object.userData.g; }) : -1; }
    wake = function () { if (!raf && !lost && seen && !document.hidden) raf = requestAnimationFrame(frame); };
    function frame(time) {
      raf = 0; if (lost) return; var dt = Math.min(.05, (time - last) / 1e3 || .016), busy = false; last = time;
      function ease(k) { return RM ? 1 : 1 - Math.exp(-k * dt); }
      function to(a, b, k, e) { var d = b - a; if (Math.abs(d) < (e || .0008)) return b; busy = true; return a + d * ease(k); }
      s = to(s, t, drag && moved ? 16 : 5); ['open', 'x', 'y', 'size'].forEach(function (k) { now[k] = to(now[k], V[k], 9); });
      var L = els.length, ai = cl(Math.round(s), 0, L - 1), unit = H * now.size, vh = 1 / now.size, vw_ = vh * W / H, D = vh / 2 / Math.tan(8.5 * Math.PI / 180), D2R = Math.PI / 180, op = now.open;
      var hx = mx < 0 || drag ? 0 : cl(mx / innerWidth * 2 - 1, -1, 1), hy = mx < 0 || drag ? 0 : cl(my / innerHeight * 2 - 1, -1, 1); tx = to(tx, hx * 5, 5, .02); ty = to(ty, hy * 2.5, 5, .02);
      hov = mx >= 0 && !moved && op < .1 && FINE && o.live() ? pick(mx, my) : -1; cv.parentNode.style.cursor = hov >= 0 ? 'pointer' : '';
      var x = 0; els.forEach(function (b, i) { b.o = ss(1 - Math.abs(i - s)); var full = b.d.cw * 1.1 + b.d.t * .6 + .27; b.w = b.d.t + (full - b.d.t) * b.o + .022; b.x = x + b.w / 2; x += b.w; });
      var f = Math.floor(s), A = els[f].x, n = els[Math.min(f + 1, L - 1)].x, c0 = A + (n - A) * ss(s - f), ox = now.x * vw_;
      els.forEach(function (b, i) {
        var q = b.o, X = b.x - c0 + q * .035, up = hov === i && i !== ai ? 1 : 0; b.lift = to(b.lift, up, 12, .01); b.drop = to(b.drop, 0, 4.5, .004);
        var away = ss(op * 1.25) * (1 - q), k = op * q, y = b.d.h / 2;
        b.g.visible = Math.abs(X + ox + away * 5) < vw_ / 2 + .6;
        b.g.position.set(ox + X * (1 - k) + away * 5 + k * b.d.cw * .02, y + q * .06 + b.lift * .05 + b.drop * 1.5 + k * .1, -b.d.cw / 2 * (1 - q) + q * .3 + b.lift * .05 + k * .25);
        b.g.rotation.set((ty * q) * D2R, (-77 * q - 11 * k + tx * q) * D2R, (4.5 * q * (1 - k) + b.drop * 14) * D2R);
        if (b.g.userData.pv) b.g.userData.pv.rotation.y = -2.86 * ss((k - .25) / .75);
      });
      var el = .13, cy = vh * (.5 - now.y); cam.position.set(0, cy + D * Math.sin(el), D * Math.cos(el)); cam.lookAt(0, cy, 0); vcam.position.set(0, -cam.position.y, cam.position.z); vcam.lookAt(0, -cy, 0);
      floor.visible = contact.visible = false; gl.setRenderTarget(rt); gl.clear(); gl.render(scene, vcam); gl.setRenderTarget(null); floor.visible = contact.visible = true; gl.render(scene, cam);
      if (ai !== act) { act = ai; o.onPick(els[ai].it, ai, L); }
      if (busy || drag) wake();
    }
    addEventListener('pointermove', function (e) { if (e.pointerType === 'mouse') { mx = e.clientX; my = e.clientY; } if (drag) { var dx = e.clientX - drag.x; if (Math.abs(dx) > 6) moved = true; if (moved) t = cl(drag.t - dx / 120, 0, els.length - 1); } wake(); }, { passive: true });
    var hall = o.hall;
    hall.addEventListener('pointerdown', function (e) { if (now.open > .1 || e.button) return; drag = { x: e.clientX, t: t }; moved = false; });
    addEventListener('pointerup', function (e) { if (!drag) return; if (!moved) { var i = pick(e.clientX, e.clientY); if (i >= 0) t = i; } else t = Math.round(t); drag = null; moved = false; wake(); });
    addEventListener('pointercancel', function () { if (drag) { t = Math.round(t); drag = null; moved = false; wake(); } });
    new ResizeObserver(size).observe(cv); new IntersectionObserver(function (e) { seen = e[0].isIntersecting; wake(); }).observe(cv);
    document.addEventListener('visibilitychange', wake); size(); setTimeout(function () { pend = 0; reveal(); }, 2500); reveal();
    return {
      go: function (d) { t = cl(Math.round(t) + d, 0, els.length - 1); wake(); },
      front: function (k) { var i = els.findIndex(function (b) { return b.it.key === k; }); if (i >= 0 && Math.round(t) !== i) { t = i; wake(); } },
      add: function (it) { var b = mesh(it), i = cl(Math.round(t) + 1, 0, els.length); b.drop = RM ? 0 : 1; els.splice(i, 0, b); s = t = i; act = -1; wake(); },
      scroll: function (v) { Object.assign(V, v); wake(); }
    };
  }
  return { start: start };
})();

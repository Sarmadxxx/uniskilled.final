/* Water on the window. Every drop is a body with a size: it lands, grows, runs when it is too heavy to hold,
   swallows what it touches and leaves small beads behind. The result is drawn as a map of surface slopes for the shader. */
(function (root) {
  function Rain(cv) {
    const g = cv.getContext('2d', { alpha: true }), beads = [], runs = [], old = [], R = Math.random; let mask = null, mw = 0, mh = 0, near = () => 1, due = 0, area = .5;
    // one drop seen from the front: red and green hold the slope, transparency holds the thickness
    const spr = [0, 1, 2].map(k => { const n = 64, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'), d = x.createImageData(n, n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let a = (i + .5) / n * 2 - 1, b = (j + .5) / n * 2 - 1; const w = k === 2 ? 1 : 1 - .22 * Math.max(0, -b) - (k ? .10 * Math.sin(b * 3 + 1) : 0), q = Math.hypot(a / w, b), o = (j * n + i) * 4; if (q >= 1) continue; const s = Math.min(1, q * 1.12); d.data[o] = 127.5 + 127 * a / (q || 1) * s; d.data[o + 1] = 127.5 + 127 * b / (q || 1) * s; d.data[o + 2] = 255; d.data[o + 3] = 255 * Math.min(1, (1 - q) * 3.2); } x.putImageData(d, 0, 0); return c; });
    const glass = (x, y) => mask && x > 0 && y > 0 && x < 1 && y < 1 ? mask[(y * mh | 0) * mw + (x * mw | 0)] > 170 : false;
    const spot = () => { for (let i = 0; i < 12; i++) { const x = R(), y = R(); if (glass(x, y)) return [x, y]; } return null; };
    const land = (k, old) => { const p = spot(); if (!p) return; const s = near(p[0]), u = R(); beads.push({ x: p[0], y: p[1], r: s * (.0009 + .0019 * u * u * u) * (k || 1), a: old ? 1 : 0, w: .8 + R() * .5, k: R() * 2 | 0 }); };
    const self = {
      room(img, fn) { mw = 418; mh = 235; const c = document.createElement('canvas'); c.width = mw; c.height = mh; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, mw, mh); const d = x.getImageData(0, 0, mw, mh).data; mask = new Uint8Array(mw * mh); let n = 0; for (let i = 0; i < mask.length; i++) { mask[i] = d[i * 4]; n += mask[i] > 170; } area = n / mask.length; near = fn; beads.length = runs.length = old.length = 0; self.full = false; },
      step(dt, amt, low) {
        const want = Math.round((low ? 1300 : 2600) * area * Math.min(1, .25 + amt)) * (amt > .01 ? 1 : 0);
        if (!self.full && want) { self.full = true; while (beads.length < want) { const n = beads.length; land(1, true); if (n === beads.length && R() < .01) break; } }
        for (let n = Math.min(60, want * dt * .16 + R()); n >= 1 && beads.length < want * 1.25; n--) land(1);
        for (let i = beads.length - 1; i >= 0; i--) { const b = beads[i]; if (b.a < 1) b.a = Math.min(1, b.a + dt * 9); if (b.life != null && (b.life -= dt) < 0) b.r -= dt * .0009; if (b.r < .0006 || (!want && (b.r -= dt * .0006) < .0006)) beads.splice(i, 1); }
        due -= dt * amt * area * (low ? 26 : 46); while (due < 0 && amt > .01) { due += .4 + R() * 1.4; const b = beads[R() * beads.length | 0]; if (b && runs.length < 110) { b.go = 1; runs.push(Object.assign(b, { r: near(b.x) * (.0022 + R() * .0017), v: 0, hold: R() * .5, last: b.y, wx: R() * 9 })); beads.splice(beads.indexOf(b), 1); } }
        runs.concat(old).forEach(d => d.path && d.path.forEach(p => { p[2] -= dt * .16; })); for (let i = old.length - 1; i >= 0; i--) if (!old[i].path.length || old[i].path[old[i].path.length - 1][2] <= 0) old.splice(i, 1);
        for (let i = runs.length - 1; i >= 0; i--) {
          const d = runs[i], s = near(d.x); d.hold -= dt; if (d.hold < -(.5 + d.r / s * 260)) d.hold = R() * R() * .8; // water slips, sticks, and slips again
          const vt = d.hold > 0 ? .004 : (.05 + (d.r / s - .0018) * 72) * s; d.v += (vt - d.v) * Math.min(1, dt * (d.hold > 0 ? 9 : 4)); if (!d.path) d.path = []; if (!d.path.length || d.y - d.path[d.path.length - 1][1] > .004) { d.path.push([d.x, d.y, 1]); if (d.path.length > 90) d.path.shift(); } d.y += d.v * dt; d.x += Math.sin(d.y * 70 + d.wx) * d.v * dt * .045;
          if (d.y - d.last > d.r * (1.5 + R() * 2.4)) { d.last = d.y; const r = d.r * (.16 + R() * .26); beads.push({ x: d.x + (R() - .5) * d.r * .35, y: d.y - d.r * 1.6, r, a: 1, w: .7, k: 0, life: 2 + R() * 7, tall: 1.2 + R() * 1.8 }); d.r -= s * .000035; }
          for (let j = beads.length - 1; j >= 0; j--) { const b = beads[j], dx = (b.x - d.x) * 1.7778, dy = b.y - d.y; if (dy > -d.r * .4 && dy < d.r * 1.4 && Math.abs(dx) < d.r * .9 + b.r) { d.r = Math.min(s * .0066, Math.cbrt(d.r ** 3 + b.r ** 3)); d.x += dx * .16; beads.splice(j, 1); } }
          if (d.r < s * .0013 || !glass(d.x, d.y + d.r)) { if (glass(d.x, d.y)) beads.push({ x: d.x, y: d.y, r: d.r, a: 1, w: 1, k: 0 }); if (d.path) old.push(d); runs.splice(i, 1); }
        }
      },
      draw(w, h, x, y, vw, vh) { // the part of the window that is on screen
        if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } else g.clearRect(0, 0, w, h); const x0 = x - vw / 2, y0 = y - vh / 2, S = h / vh;
        const one = (b, tall) => { const px = (b.x - x0) / vw * w, py = (b.y - y0) * S, r = Math.max(1.6, b.r * S * 1.35); if (px < -r || py < -r * 3 || px > w + r || py > h + r) return; g.globalAlpha = b.a; const rx = r * (b.w > 1 ? 1 : b.w), ry = r * tall; g.drawImage(spr[b.k], px - rx, py - ry, rx * 2, ry * 2); };
        runs.concat(old).forEach(d => { if (!d.path || d.path.length < 2) return; const W = Math.max(1.1, near(d.x) * .0011 * S), P = d.path.map(p => [(p[0] - x0) / vw * w, (p[1] - y0) * S, p[2]]); if (P[0][0] < -9 || P[0][0] > w + 9) return; for (let k = 1; k < P.length; k++) { const q = P[k - 1], p = P[k]; if (p[2] <= 0) continue; g.globalAlpha = Math.min(1, .45 + p[2] * .5) * Math.min(1, p[2] * 3); g.lineWidth = W; for (const e of [-1, 1]) { g.strokeStyle = e < 0 ? 'rgb(22,128,255)' : 'rgb(233,128,255)'; g.beginPath(); g.moveTo(q[0] + e * W * .5, q[1]); g.lineTo(p[0] + e * W * .5, p[1]); g.stroke(); } } });
        beads.forEach(b => one(b, b.tall || 1.12)); runs.forEach(d => { const len = Math.min(7, 1.2 + d.v * 14); g.globalAlpha = .8; const px = (d.x - x0) / vw * w, py = (d.y - y0) * S, r = Math.max(1.6, d.r * S * 1.35); if (px > -r && px < w + r) { g.drawImage(spr[2], px - r * .42, py - r * len, r * .84, r * (len + .6)); one(d, 1.2); } }); g.globalAlpha = 1;
      }, count: () => [beads.length, runs.length], full: false
    }; return self;
  }
  root.GlassRain = Rain;
})(window);

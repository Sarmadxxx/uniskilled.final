/* Focus Studio sound. Everything is generated here in the browser: no recordings, no downloads, no licences.
   Music: piano, lofi, ambient (one at a time). Background: rain, thunder, city, library (any mix).
   Nothing is created until the student presses a sound control. */
(function (root) {
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  function Sound(ctx) {
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, sr = ctx.sampleRate;
    const G = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; }, F = (type, f, q, to) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q || .7; b.connect(to); return b; };
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3; comp.connect(ctx.destination); const master = G(.8, comp);
    const buf = (s, fn) => { const b = ctx.createBuffer(2, Math.floor(sr * s), sr); for (let c = 0; c < 2; c++) fn(b.getChannelData(c), c); return b; };
    const pink = buf(9, d => { let a = 0, b = 0, c = 0; for (let i = 0; i < d.length; i++) { const w = rnd() * 2 - 1; a = .997 * a + w * .029; b = .985 * b + w * .032; c = .95 * c + w * .048; d[i] = (a + b + c + w * .02) * 1.6; } });
    const brown = buf(11, d => { let a = 0; for (let i = 0; i < d.length; i++) { a = (a + (rnd() * 2 - 1) * .02) / 1.02; d[i] = a * 3.4; } });
    [pink, brown].forEach(b => { for (let c = 0; c < 2; c++) { const d = b.getChannelData(c), n = Math.floor(sr * .5), L = d.length; for (let i = 0; i < n; i++) { const k = i / n; d[i] = d[i] * k + d[L - n + i] * (1 - k); } } b.loopTo = b.duration - .5; });
    const verb = ctx.createConvolver(); verb.buffer = buf(3.2, d => { for (let i = 0; i < d.length; i++) d[i] = (rnd() * 2 - 1) * Math.pow(1 - i / d.length, 2.6) * .5; }); const wet = G(.32, master); verb.connect(wet);
    const loop = (b, to, at) => { const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.loopEnd = b.loopTo; s.connect(to); s.start(0, at || 0); return s; };
    const env = (g, t, a, v, d) => { g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); };
    const osc = (type, f, t, len, to, det) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; if (det) o.detune.value = det; o.connect(to); o.start(t); o.stop(t + len); return o; };
    const burst = (b, t, len, to) => { const s = ctx.createBufferSource(); s.buffer = b; s.connect(to); s.loop = true; s.start(t, rnd() * Math.max(0, b.duration - .2), len); };

    const ch = {}, CH = ['piano', 'lofi', 'ambient', 'rain', 'thunder', 'city', 'library'], on = {}, next = {};
    CH.forEach(k => { ch[k] = G(0, master); on[k] = 0; next[k] = 0; });
    ['piano', 'ambient'].forEach(k => ch[k].connect(verb)); { const s = G(.35, verb); ch.lofi.connect(s); }
    const started = {};
    const beds = { // steady layers
      rain() { const hi = F('highpass', 900, .4, F('lowpass', 7200, .4, G(.30, ch.rain))); loop(pink, hi); loop(brown, F('bandpass', 420, .5, G(.32, ch.rain)), 3); },
      thunder() { loop(pink, F('lowpass', 1500, .4, G(.07, ch.thunder)), 2); }, city() { loop(brown, F('lowpass', 300, .5, G(.50, ch.city)), 1); loop(pink, F('bandpass', 700, .4, G(.05, ch.city)), 5); }, library() { loop(brown, F('lowpass', 240, .5, G(.22, ch.library)), 6); loop(pink, F('bandpass', 1800, .3, G(.012, ch.library))); }
    };
    function key(f, t, v, len, to) { // a soft felt piano note
      const lp = F('lowpass', Math.min(5200, 900 + f * 3.2 * (v * 3 + .5)), .3, to), g = G(0, lp); env(g, t, .006, v, len); [[1, 1], [2.001, .42], [3.004, .16], [4.01, .07], [5.02, .03]].forEach(([m, a], i) => { const p = G(a, g); osc('sine', f * m, t, len + .1, p, i ? 0 : 2); }); const n = G(0, F('bandpass', 1400, .8, to)); env(n, t, .002, v * .10, .05); burst(pink, t, .07, n);
    }
    const PROG = [[48, 55, 64, 71, 74], [45, 52, 60, 67, 71], [41, 53, 60, 64, 69], [43, 50, 59, 64, 69], [40, 52, 59, 62, 67], [45, 52, 60, 64, 71], [38, 50, 57, 65, 72], [43, 50, 57, 62, 71]]; let bar = 0, lb = 0, ab = 0;
    const play = {
      piano(t) { const c = PROG[bar++ % 8], B = 60 / 58; key(hz(c[0]), t, .26, 5.5, ch.piano); [1, 2, 3, 4, 3, 2].forEach((n, i) => { if (rnd() > .16) key(hz(c[n]), t + (i * .5 + .5) * B + rnd() * .025, .11 + rnd() * .07, 3.6, ch.piano); }); if (rnd() > .35) key(hz(c[3 + Math.floor(rnd() * 2)] + 12), t + (rnd() > .5 ? 2.5 : 1.5) * B, .10 + rnd() * .05, 4.4, ch.piano); return 4 * B; },
      lofi(t) { const c = PROG[(lb++ >> 0) % 4].slice(), B = 60 / 74, o = F('lowpass', 2600, .4, ch.lofi); c.slice(1).forEach((n, i) => { const g = G(0, o); env(g, t + i * .018, .02, .085, 3.0); osc('sine', hz(n), t, 3.4, g); const h2 = G(.22, g); osc('sine', hz(n) * 2, t, 3.4, h2, 5); osc('triangle', hz(n), t, 3.4, G(.25, g), -6); });
        [0, 1.75, 2.5].forEach(b => { const g = G(0, ch.lofi); env(g, t + b * B, .004, .40, .22); const k = osc('sine', 110, t + b * B, .3, g); k.frequency.setValueAtTime(115, t + b * B); k.frequency.exponentialRampToValueAtTime(46, t + b * B + .09); }); [1, 3].forEach(b => { const g = G(0, F('bandpass', 1500, .6, ch.lofi)); env(g, t + b * B, .003, .26, .15); burst(pink, t + b * B, .22, g); });
        for (let i = 0; i < 8; i++) { const g = G(0, F('highpass', 5200, .5, ch.lofi)), at = t + (i * .5 + (i % 2 ? .08 : 0)) * B; env(g, at, .002, i % 2 ? .05 : .085, .045); burst(pink, at, .08, g); } const bs = G(0, o); env(bs, t, .02, .24, 1.3); osc('sine', hz(c[0] - 12 < 28 ? c[0] : c[0] - 12), t, 1.5, bs); for (let i = 0; i < 9; i++) { const g = G(0, F('highpass', 2500, .5, ch.lofi)); const at = t + rnd() * 4 * B; env(g, at, .001, .025 * rnd(), .006); burst(pink, at, .02, g); } return 4 * B; },
      ambient(t) { const c = PROG[(ab++ * 2) % 8], L = 11; c.slice(0, 4).forEach((n, i) => { const lp = F('lowpass', 520, .5, ch.ambient); lp.frequency.setValueAtTime(380, t); lp.frequency.linearRampToValueAtTime(980, t + L * .5); lp.frequency.linearRampToValueAtTime(360, t + L + 4); const g = G(0, lp); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.055, t + 4.5); g.gain.setValueAtTime(.055, t + L - 1); g.gain.linearRampToValueAtTime(0, t + L + 4); [-7, 6].forEach(d => osc('sawtooth', hz(n), t, L + 4.2, g, d)); osc('sine', hz(n + 12), t, L + 4.2, G(.5, g), 3); }); if (rnd() > .3) key(hz(c[4] + 12), t + 3 + rnd() * 4, .05, 6, ch.ambient); return L; },
      rain(t) { for (let i = 0; i < 26; i++) { const at = t + rnd() * 2, g = G(0, F('bandpass', 1600 + rnd() * 3600, 5, ch.rain)); env(g, at, .001, .05 + rnd() * .16, .018 + rnd() * .03); burst(pink, at, .06, g); } return 2; },
      thunder(t) { const n = 2 + Math.floor(rnd() * 3), d = 5 + rnd() * 3; for (let i = 0; i < n; i++) { const at = t + 1 + i * (.5 + rnd() * .8), lp = F('lowpass', 210, .4, ch.thunder), g = G(0, lp); lp.frequency.setValueAtTime(230 - i * 30, at); lp.frequency.exponentialRampToValueAtTime(65, at + d); env(g, at, .25 + rnd() * .5, (1.25 - i * .25) * (.7 + rnd() * .4), d); burst(brown, at, Math.min(d + .6, 10), g); } return 16 + rnd() * 20; },
      city(t) { const L = 6 + rnd() * 4, g = G(0, F('bandpass', 260 + rnd() * 260, .7, ch.city)); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.16 + rnd() * .14, t + L * .5); g.gain.linearRampToValueAtTime(0, t + L); burst(pink, t, L, g); return 4 + rnd() * 6; },
      library(t) { const at = t + rnd() * 4; if (rnd() > .4) { const f = F('bandpass', 2200, .7, ch.library), g = G(0, f); f.frequency.setValueAtTime(1500, at); f.frequency.linearRampToValueAtTime(4200, at + .32); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(.10, at + .12); g.gain.linearRampToValueAtTime(.03, at + .22); g.gain.linearRampToValueAtTime(.08, at + .30); g.gain.linearRampToValueAtTime(0, at + .46); burst(pink, at, .5, g); } else for (let i = 0; i < 3; i++) { const g = G(0, F('lowpass', 420, .7, ch.library)); env(g, at + i * .62, .005, .09, .10); burst(brown, at + i * .62, .2, g); } return 7 + rnd() * 9; }
    };
    const pump = (until) => CH.forEach(k => { if (!on[k]) return; if (next[k] < ctx.currentTime) next[k] = ctx.currentTime + .08; while (next[k] < until) next[k] += play[k](next[k]); });
    return { channels: CH, level: on, pump, master: v => master.gain.setTargetAtTime(v, ctx.currentTime, .08),
      set(k, v) { const was = on[k]; on[k] = v; if (v && beds[k] && !started[k]) { started[k] = 1; beds[k](); } if (v && !was) next[k] = 0; ch[k].gain.setTargetAtTime(v, ctx.currentTime, v > was ? .35 : .18); } };
  }
  root.StudioSound = Sound;
})(window);

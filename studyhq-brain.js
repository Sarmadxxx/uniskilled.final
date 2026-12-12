/* UniSkilled Study Campus — the living brain on Home.
 *
 * A real-time 3D brain (three.js, self-hosted in vendor/three/) with six destinations around it. Each destination
 * links to a section that already exists in Study Campus; studyhq.js decides the links and the short lines under
 * each name, from the student's own data. Nothing here reads or writes the database and nothing is sent anywhere.
 *
 * - Loaded lazily: three.js is fetched only when Home is shown on a device that can draw WebGL.
 * - The canvas is created once and moved into the page on each render, so re-renders don't rebuild the scene.
 * - Rendering stops when Home is left, the tab is hidden or the brain is scrolled out of view.
 * - "Reduce motion" (system setting or the Motion button) stops rotation, pulses and travelling signals.
 * - Real activity saved elsewhere in Study Campus (a note, a file, a finished review...) is queued with note() and
 *   played as a pulse towards the matching destination the next time Home is shown. Nothing is invented.
 * - If 3D can't run, the destinations still work and the page falls back to the sky greeting (see enabled()).
 */
(function (root) {
  'use strict';
  var VER = '0.170.0', BASE = 'vendor/three/' + VER + '/';
  var QKEY = 'shq_brain_events', SETKEY = 'shq_brain';

  // Six destinations: where each sits around the brain (angle on screen), which brain region its pathway starts
  // from, its accent hue and its line symbol (32 x 32 grid, drawn as strokes).
  var DEST = [
    { id: 'learning', angle: 198, dir: [-0.45, 0.10, -0.95], h: 190, icon: '<path d="M16 9.5C13 7.3 8.8 6.8 5 7.6v15.6c3.8-.8 8-.3 11 1.9 3-2.2 7.2-2.7 11-1.9V7.6c-3.8-.8-8-.3-11 1.9z"/><path d="M16 9.5v15.6"/><circle cx="24.5" cy="4.5" r="1.6"/><path d="M21.8 7.2l1.5-1.5"/>' },
    { id: 'ai', angle: 160, dir: [-0.45, 0.75, -0.55], h: 262, icon: '<path d="M16 6c.9 4.8 3.2 7.1 8 8-4.8.9-7.1 3.2-8 8-.9-4.8-3.2-7.1-8-8 4.8-.9 7.1-3.2 8-8z"/><path d="M24.5 4.5c.3 1.6 1 2.3 2.5 2.5-1.5.3-2.2 1-2.5 2.5-.3-1.5-1-2.2-2.5-2.5 1.5-.2 2.2-.9 2.5-2.5z"/><path d="M6.5 25.5c2.6 1.6 6 2.5 9.5 2.5 2.4 0 4.6-.4 6.6-1.2"/>' },
    { id: 'practice', angle: 20, dir: [-0.40, 0.80, 0.45], h: 172, icon: '<circle cx="14" cy="18" r="9.5"/><circle cx="14" cy="18" r="5"/><circle cx="14" cy="18" r="1.2"/><path d="M14.8 17.2L26 6M21.5 5.5H26.5V10.5"/>' },
    { id: 'exams', angle: -20, dir: [-0.40, 0.15, 0.95], h: 214, icon: '<rect x="5.5" y="7.5" width="21" height="19" rx="4"/><path d="M5.5 13h21M11 5v5M21 5v5"/><path d="M11.5 19.5l3 3 6-6"/>' },
    { id: 'journey', angle: -65, dir: [-0.85, -0.45, 0.35], h: 286, icon: '<path d="M6 26c4 0 4-6 9-6s4-7 9-7"/><circle cx="6" cy="26" r="1.8"/><circle cx="15" cy="20" r="1.8"/><path d="M24 13V4.5l5 2.2-5 2.3"/>' },
    { id: 'together', angle: -115, dir: [-0.85, -0.40, -0.35], h: 200, icon: '<circle cx="9.5" cy="11" r="3.2"/><circle cx="22.5" cy="11" r="3.2"/><circle cx="16" cy="20.5" r="3.2"/><path d="M12.6 12.2h6.8M11.2 13.8l2.9 4M20.8 13.8l-2.9 4"/><path d="M10.5 28c.8-2.3 3-3.6 5.5-3.6s4.7 1.3 5.5 3.6"/>' }
  ];
  // Saved activity -> the destination that reacts to it.
  var EVENT_DEST = { file: 'learning', note: 'learning', course: 'learning', ask: 'ai', review: 'practice', task: 'exams', exam: 'exams', focus: 'journey', reflect: 'journey', tutor: 'together' };

  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function ssGet(k) { try { return JSON.parse(sessionStorage.getItem(k) || '[]'); } catch (e) { return []; } }
  function ssSet(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function svgIcon(d) { var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 32 32'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = d.icon; return s; } // icon markup is the constant above, never user text
  function reducedMotion() { return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); }

  var glOk = null;
  function webglOk() {
    if (glOk !== null) return glOk;
    try { var c = document.createElement('canvas'); glOk = !!(root.WebGL2RenderingContext && c.getContext('webgl2')); } catch (e) { glOk = false; }
    return glOk;
  }
  // The brain is shown unless the student switched it off in Settings. Whether it is live 3D or the still
  // picture depends on the device: no WebGL2, Data Saver, or a failed load all keep the still picture.
  function enabled() { return lsGet(SETKEY, true) !== false; }
  function live() {
    var c = navigator.connection; if (c && c.saveData) return false;
    return webglOk() && !failed;
  }

  /* ------------------------------------------------------------------ styles (scoped to .shqb) */
  var CSS = [
    '.shqb{position:relative;margin-bottom:14px}',
    '.shqb-stage{position:relative;height:clamp(470px,64vh,640px);border-radius:26px;overflow:hidden;isolation:isolate;color:#E7EEF8;',
    '  background:radial-gradient(120% 90% at 50% 45%,#10244a 0%,#0a1729 46%,#060d1a 100%);box-shadow:0 30px 60px -34px rgba(6,13,26,.65)}',
    '.shqb-stage canvas{position:absolute;inset:0;width:100%;height:100%;display:block;opacity:0;transition:opacity 1.2s ease}',
    '.shqb-stage.ready canvas{opacity:1}',
    '.shqb-stage::after{content:"";position:absolute;inset:0;pointer-events:none;z-index:1;background:radial-gradient(120% 90% at 50% 45%,rgba(30,60,110,.14) 0%,rgba(0,0,0,0) 45%,rgba(3,8,16,.5) 100%)}',
    '.shqb-net{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2}',
    '.shqb-greet{position:absolute;left:24px;top:20px;z-index:3;max-width:min(520px,60%);pointer-events:none}',
    '.shqb-greet .date{font-size:.84rem;font-weight:600;color:#93A7C0}',
    '.shqb-greet h1{font-size:clamp(1.35rem,2.4vw,1.85rem);font-weight:800;letter-spacing:-.02em;line-height:1.15;margin:4px 0 2px;color:#F2F6FC}',
    '.shqb-greet p{font-size:.92rem;font-weight:600;color:#A9BBD1;margin:0}',
    '.shqb-hud{position:absolute;right:16px;top:16px;z-index:5;display:flex;gap:8px}',
    '.shqb-hud button{display:inline-flex;align-items:center;gap:6px;font:inherit;font-size:.78rem;font-weight:700;color:#CFE3F7;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.14);padding:0 12px;min-height:34px;border-radius:999px;cursor:pointer}',
    '.shqb-hud button:hover{background:rgba(255,255,255,.1)}',
    '.shqb-hud button[aria-pressed=true]{background:rgba(95,227,255,.14);border-color:rgba(95,227,255,.42);color:#EFFFFF}',
    '.shqb-hud svg{width:15px;height:15px;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}',
    '.shqb-cap{position:absolute;left:24px;bottom:14px;z-index:3;font-size:.72rem;color:#6F82A0;pointer-events:none}',
    /* destinations: fine gradient ring + white line symbol */
    '.shqb-node{--h:190;position:absolute;z-index:4;transform:translate(-50%,-50%);display:flex;align-items:center;gap:12px;color:#EAF4FF;text-decoration:none;padding:4px;border-radius:999px;transition:transform .3s ease,opacity .3s}',
    '.shqb-node.r{flex-direction:row-reverse;text-align:right}',
    '.shqb-node b{display:block;font-size:.8rem;font-weight:800;letter-spacing:.05em;white-space:nowrap;text-transform:uppercase}',
    '.shqb-node small{display:block;font-size:.72rem;font-weight:600;color:#9FB6D0;white-space:nowrap;max-width:200px;overflow:hidden;text-overflow:ellipsis}',
    '.shqb-ring{position:relative;width:56px;height:56px;border-radius:50%;flex:none;display:grid;place-items:center;background:radial-gradient(circle at 50% 35%,rgba(255,255,255,.06),rgba(255,255,255,0) 62%),rgba(7,15,30,.55);transition:box-shadow .3s}',
    '.shqb-ring::before{content:"";position:absolute;inset:0;border-radius:50%;padding:1.3px;background:linear-gradient(150deg,hsla(var(--h),95%,72%,.95),rgba(139,131,214,.35) 55%,rgba(255,255,255,.08));-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude;transition:padding .3s}',
    '.shqb-ring svg{position:relative;width:26px;height:26px;stroke:#EEF4FF;fill:none;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}',
    '.shqb-node:hover .shqb-ring,.shqb-node:focus-visible .shqb-ring,.shqb-node.on .shqb-ring{box-shadow:0 0 30px -4px hsla(var(--h),90%,60%,.6),inset 0 0 14px hsla(var(--h),90%,60%,.18)}',
    '.shqb-node:hover .shqb-ring::before,.shqb-node.on .shqb-ring::before{padding:1.8px}',
    '.shqb-node:focus-visible{outline:2px solid #6FF0FF;outline-offset:4px}',
    '.shqb-node.on{transform:translate(-50%,-50%) scale(1.05)}',
    '.shqb-node.ping .shqb-ring{animation:shqbPing 1.2s ease-out 2}',
    '@keyframes shqbPing{0%{box-shadow:0 0 0 0 hsla(var(--h),95%,65%,.65)}100%{box-shadow:0 0 0 18px hsla(var(--h),95%,65%,0)}}',
    '.shqb-tip{position:absolute;top:calc(100% + 6px);left:0;width:230px;font-size:.74rem;line-height:1.4;font-weight:500;color:#C9D6EE;background:rgba(6,12,30,.94);border:1px solid rgba(150,170,240,.22);border-radius:12px;padding:8px 11px;opacity:0;transform:translateY(-4px);pointer-events:none;transition:.22s;white-space:normal;text-align:left}',
    '.shqb-node.r .shqb-tip{left:auto;right:0;text-align:right}',
    '.shqb-node:hover .shqb-tip,.shqb-node:focus-visible .shqb-tip{opacity:1;transform:none}',
    /* phone: the destinations as a grid under the brain */
    '.shqb-grid{display:none}',
    '.shqb-grid a{--h:190;display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center;text-decoration:none;color:var(--ink,#14243b);background:var(--card,#fff);border:1px solid var(--line,#e4e5db);border-radius:16px;padding:12px 6px 10px;min-height:96px}',
    '.shqb-grid .shqb-ring{width:44px;height:44px;background:none}',
    '.shqb-grid .shqb-ring::before{background:linear-gradient(150deg,hsl(var(--h),75%,48%),rgba(139,131,214,.45) 60%,rgba(20,36,59,.12))}',
    '.shqb-grid .shqb-ring svg{width:21px;height:21px;stroke:currentColor}',
    '.shqb-grid b{font-size:.8rem;font-weight:800;line-height:1.2}',
    '.shqb-grid small{font-size:.7rem;font-weight:600;color:var(--muted,#5b6880);line-height:1.25}',
    '.shqb-grid a.ping{border-color:hsla(var(--h),80%,55%,.6);box-shadow:0 0 0 3px hsla(var(--h),80%,55%,.15)}',
    'html[data-theme="dark"] .shqb-grid .shqb-ring::before{background:linear-gradient(150deg,hsla(var(--h),95%,72%,.95),rgba(139,131,214,.35) 55%,rgba(255,255,255,.08))}',
    '.shqb-off .shqb-net{display:none}',
    '.shqb-poster{position:absolute;inset:0;z-index:0;background:url(studyhq-brain-poster.webp) center/cover no-repeat}',
    '.shqb-off canvas{display:none}.shqb-off .shqb-hud button:first-child{display:none}',
    '.shqb-off .shqb-poster{animation:shqbBreath 7s ease-in-out infinite}',
    '@keyframes shqbBreath{0%,100%{filter:brightness(1)}50%{filter:brightness(1.18)}}',
    '@media(max-width:820px){',
    '  .shqb-stage{height:380px;border-radius:22px}',
    '  .shqb-stage::after{background:linear-gradient(180deg,rgba(0,0,0,0) 55%,rgba(4,9,18,.75) 100%)}',
    '  .shqb-node,.shqb-net,.shqb-cap{display:none}',
    '  .shqb-poster{background-image:url(studyhq-brain-poster-phone.webp)}',
    '  .shqb-greet{top:auto;bottom:16px;left:18px;max-width:calc(100% - 36px)}',
    '  .shqb-hud{right:12px;top:12px}.shqb-hud button span{display:none}.shqb-hud button{padding:0;width:38px;justify-content:center}',
    '  .shqb-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:10px}',
    '}',
    '@media (prefers-reduced-motion: reduce){.shqb-poster{animation:none!important}.shqb-node,.shqb-tip,.shqb-stage canvas{transition:none}.shqb-node.ping .shqb-ring{animation:none}}'
  ].join('\n');
  function injectCss() { if (document.getElementById('shqb-css')) return; var s = el('style'); s.id = 'shqb-css'; s.textContent = CSS; document.head.appendChild(s); }

  /* ------------------------------------------------------------------ page-level state */
  var mounted = null;      // { slot, stage, svg, nodes{}, grid, data }
  var engine = null;       // the 3D scene once three.js has loaded
  var loading = null;
  var failed = false;
  var motion = !reducedMotion() && lsGet('shq_brain_motion', true) !== false;

  function mount(slot, data) {
    if (!slot) return;
    injectCss();
    var greet = slot.querySelector('.shqb-greet');
    var extra = slot.querySelector('.shqb-ask');     // a skin may put its own ask bar inside the stage
    var L = data.layout || null;                     // a skin may place the destinations itself: { cls, scale, pos: { id: [x, y] } } (fractions of the stage)
    var stage = el('div', 'shqb-stage' + (L && L.cls ? ' ' + L.cls : ''));
    stage.appendChild(el('div', 'shqb-poster'));    // still picture of the brain: shown at once, stays if 3D can't run
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('class', 'shqb-net'); svg.setAttribute('aria-hidden', 'true');
    stage.appendChild(svg);
    if (greet) stage.appendChild(greet);
    if (extra) stage.appendChild(extra);
    // controls: motion + light/dark (the theme button reuses Study Campus's own handler through data-act="theme")
    var hud = el('div', 'shqb-hud');
    var mb = el('button'); mb.type = 'button'; mb.setAttribute('aria-pressed', String(motion));
    mb.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h3l3-7 4 14 3-7h5"/></svg>';
    var ml = el('span', null, motion ? data.labels.motionOn : data.labels.motionOff); mb.appendChild(ml); mb.setAttribute('aria-label', ml.textContent);
    mb.addEventListener('click', function () { setMotion(!motion); mb.setAttribute('aria-pressed', String(motion)); ml.textContent = motion ? data.labels.motionOn : data.labels.motionOff; mb.setAttribute('aria-label', ml.textContent); });
    var tb = el('button'); tb.type = 'button'; tb.setAttribute('data-act', 'theme');
    tb.innerHTML = document.documentElement.getAttribute('data-theme') === 'dark'
      ? '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/></svg>'
      : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z"/></svg>';
    var tl = el('span', null, document.documentElement.getAttribute('data-theme') === 'dark' ? data.labels.light : data.labels.dark); tb.appendChild(tl); tb.setAttribute('aria-label', tl.textContent);
    hud.appendChild(mb); hud.appendChild(tb); stage.appendChild(hud);
    stage.appendChild(el('div', 'shqb-cap', data.labels.caption));

    var nodes = {}, grid = el('nav', 'shqb-grid'); grid.setAttribute('aria-label', data.labels.nav);
    DEST.forEach(function (d) {
      var info = data.dests[d.id]; if (!info) return;
      var side = L && L.pos && L.pos[d.id] ? L.pos[d.id][0] > 0.5 : (d.angle > 90 || d.angle < -90);
      var a = el('a', 'shqb-node' + (side ? ' r' : '')); a.href = info.href; a.style.setProperty('--h', d.h); a.dataset.id = d.id;
      a.setAttribute('aria-label', info.name + '. ' + info.meta + '. ' + info.tip);
      var ring = el('span', 'shqb-ring'); ring.appendChild(svgIcon(d)); a.appendChild(ring);
      var t = el('span'); t.appendChild(el('b', null, info.name)); t.appendChild(el('small', null, info.meta)); a.appendChild(t);
      var tip = el('span', 'shqb-tip', info.tip); tip.setAttribute('aria-hidden', 'true'); a.appendChild(tip);
      a.addEventListener('pointerenter', function () { hover(d.id); }); a.addEventListener('pointerleave', function () { hover(null); });
      a.addEventListener('focus', function () { hover(d.id); }); a.addEventListener('blur', function () { hover(null); });
      a.addEventListener('click', function (e) { go(e, d.id, info.href); });
      stage.appendChild(a); nodes[d.id] = a;
      var g = el('a'); g.href = info.href; g.style.setProperty('--h', d.h); g.dataset.id = d.id;
      var gr = el('span', 'shqb-ring'); gr.appendChild(svgIcon(d)); g.appendChild(gr); g.appendChild(el('b', null, info.name)); g.appendChild(el('small', null, info.meta));
      g.addEventListener('click', function (e) { go(e, d.id, info.href); });
      grid.appendChild(g);
    });
    slot.textContent = '';
    slot.appendChild(stage);
    if (L && L.gridInside) stage.appendChild(grid); else slot.appendChild(grid);   // a skin may keep the phone grid inside the dark stage
    if (mounted && mounted.ro) mounted.ro.disconnect();
    mounted = { slot: slot, stage: stage, svg: svg, nodes: nodes, grid: grid, data: data, sel: null, hover: null };
    if (!motion) stage.classList.add('shqb-still');
    layoutNodes();
    if (root.ResizeObserver) { mounted.ro = new ResizeObserver(function () { layoutNodes(); if (engine) engine.resize(); }); mounted.ro.observe(stage); }
    if (engine) { engine.attach(stage); stage.classList.add('ready'); playQueue(); }
    else if (!live()) stage.classList.add('shqb-off');
    else load().then(function () { if (mounted && mounted.stage === stage) { engine.attach(stage); requestAnimationFrame(function () { stage.classList.add('ready'); }); playQueue(); } }).catch(fail);
  }
  function unmount() { if (engine) engine.detach(); if (mounted && mounted.ro) mounted.ro.disconnect(); mounted = null; }

  function layoutNodes() {
    if (!mounted) return;
    var r = mounted.stage.getBoundingClientRect(), W = r.width, H = r.height;
    mounted.W = W; mounted.H = H;
    var rx = Math.min(W * 0.37, 500), ry = H * 0.36, L = mounted.data.layout;
    DEST.forEach(function (d) {
      var n = mounted.nodes[d.id]; if (!n) return;
      var p = L && L.pos && L.pos[d.id];
      if (p) {
        // the ring sits on the given point and the label reads inwards; the pathway ends where the label ends
        var w = n.offsetWidth, hw = w / 2, rx0 = p[0] * W, right = p[0] > 0.5;
        d.x = right ? rx0 - hw + 32 : rx0 + hw - 32; d.y = p[1] * H;
        d.x = Math.max(hw + 14, Math.min(W - hw - 14, d.x));
        n.style.left = d.x + 'px'; n.style.top = d.y + 'px';
        d.ox = right ? d.x - hw - 8 : d.x + hw + 8;
        return;
      }
      var a = d.angle * Math.PI / 180, half = n.offsetWidth / 2;
      d.x = W / 2 + Math.cos(a) * rx; d.y = H * 0.55 - Math.sin(a) * ry;
      d.x = Math.max(half + 14, Math.min(W - half - 14, d.x));        // the label always stays inside the stage
      n.style.left = d.x + 'px'; n.style.top = d.y + 'px';
      d.ox = d.x + (d.x > W / 2 ? -(half - 32) - 30 : (half - 32) + 30);  // pathway ends at the ring
    });
  }
  function hover(id) { if (mounted) mounted.hover = id; }
  function go(e, id, href) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;          // new tab: let the browser do it
    e.preventDefault();
    if (!mounted) { location.href = href; return; }
    mounted.sel = id;
    try { if (root.usTrack) root.usTrack('studyhq_brain_open', { dest: id }); } catch (x) {}     // which destinations students use (no personal data)
    Object.keys(mounted.nodes).forEach(function (k) { mounted.nodes[k].classList.toggle('on', k === id); });
    if (engine) { engine.pulse(id); engine.react(id, 14); }
    setTimeout(function () { location.href = href; }, motion && engine ? 620 : 0);
  }
  function setMotion(v) { motion = v; try { localStorage.setItem('shq_brain_motion', JSON.stringify(v)); } catch (e) {} if (mounted) mounted.stage.classList.toggle('shqb-still', !v); }

  /* Real activity -> a pulse the next time Home is seen */
  function note(type) {
    var id = EVENT_DEST[type]; if (!id) return;
    var q = ssGet(QKEY); q.push({ id: id, at: Date.now() }); ssSet(QKEY, q.slice(-6));
    if (mounted && engine) setTimeout(playQueue, 300);
  }
  function playQueue() {
    var q = ssGet(QKEY).filter(function (x) { return Date.now() - x.at < 6 * 3600e3; }); ssSet(QKEY, []);
    var seen = {};
    q.reverse().filter(function (x) { if (seen[x.id]) return false; seen[x.id] = 1; return true; }).slice(0, 3).forEach(function (x, i) {
      setTimeout(function () {
        if (!mounted || !engine) return;
        engine.pulse(x.id); engine.react(x.id, 8);
        [mounted.nodes[x.id], mounted.grid.querySelector('[data-id="' + x.id + '"]')].forEach(function (n) { if (!n) return; n.classList.remove('ping'); void n.offsetWidth; n.classList.add('ping'); setTimeout(function () { n.classList.remove('ping'); }, 2600); });
      }, 900 + i * 900);
    });
  }

  function fail(e) {
    failed = true;
    try { if (root.Sentry && root.Sentry.captureException) root.Sentry.captureException(e); } catch (x) {}
    if (mounted) mounted.stage.classList.add('shqb-off');
  }
  function load() {
    if (loading) return loading;
    loading = Promise.all([
      import('./' + BASE + 'three.module.min.js'),
      import('./' + BASE + 'addons/postprocessing/EffectComposer.js'),
      import('./' + BASE + 'addons/postprocessing/RenderPass.js'),
      import('./' + BASE + 'addons/postprocessing/UnrealBloomPass.js'),
      import('./' + BASE + 'addons/postprocessing/OutputPass.js')
    ]).then(function (m) { engine = buildEngine(m[0], m[1].EffectComposer, m[2].RenderPass, m[3].UnrealBloomPass, m[4].OutputPass); });
    return loading;
  }

  /* ------------------------------------------------------------------ the 3D scene */
  function buildEngine(THREE, EffectComposer, RenderPass, UnrealBloomPass, OutputPass) {
    var small = root.matchMedia('(max-width:820px)').matches;
    var lowMem = (navigator.deviceMemory || 8) <= 4;
    var canvas = document.createElement('canvas'); canvas.setAttribute('aria-hidden', 'true');
    var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(root.devicePixelRatio || 1, small ? 1.5 : 1.75));
    renderer.setClearColor(new THREE.Color(0x0A1729).convertSRGBToLinear(), 1);   // composer targets are linear
    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); fail(new Error('WebGL context lost')); });
    var scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(34, 1, 0.1, 50); camera.position.set(0, 0.15, 6.2);
    var brain = new THREE.Group(); scene.add(brain);

    var seed = 7; function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
    function smooth(a, b, x) { var t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
    function gyri(x, y, z) { return Math.sin(x * 10.5 + Math.sin(z * 6.5) * 1.7) * Math.sin(y * 9.5 + Math.sin(x * 7.5) * 1.5) * 0.55 + Math.sin(z * 11.5 + Math.sin(y * 8.5) * 1.6) * Math.sin(x * 8.5 + y * 4.2) * 0.45; }
    function shape(d, side) {
      var R = [0.62, 0.74, 1.14], x = d[0] * R[0], y = d[1] * R[1], z = d[2] * R[2];
      if (side * x < 0) x *= 0.30;
      if (y < 0) { var fr = smooth(0.25, 0.75, z), oc = smooth(-0.35, -0.85, z), fl = 0.62 * (1 - fr) * (1 - oc) + 0.30 * fr + 0.42 * oc, lat = Math.min(1, Math.max(0, side * x) / 0.62); fl *= (0.55 + 0.45 * lat); y = (y / R[1]) * fl; }
      y += 0.05 * z - 0.04 * z * z; if (z < -0.6) y -= (z + 0.6) * (z + 0.6) * 0.25;
      return [x + side * 0.33, y, z];
    }
    function hemiPoint(side, inset) {
      var u = rnd() * 2 - 1, t = rnd() * Math.PI * 2, s = Math.sqrt(1 - u * u);
      var p = shape([s * Math.cos(t), u, s * Math.sin(t)], side), lx = p[0] - side * 0.33;
      var a = Math.abs(gyri(lx * 1.15, p[1] * 1.1, p[2] * 1.05)), groove = 1 - smooth(0, 0.26, a);
      var lat = smooth(0.1, 0.45, side * lx);
      var syl = Math.exp(-Math.pow((p[1] - (-0.08 + 0.42 * (p[2] - 0.25))) / 0.045, 2)) * lat * smooth(-0.55, -0.2, p[2]) * smooth(0.75, 0.45, p[2]);
      var cen = Math.exp(-Math.pow((p[2] - (0.05 - 0.35 * (p[1] - 0.3))) / 0.04, 2)) * smooth(-0.05, 0.25, p[1]);
      groove = Math.max(groove, syl, cen * 0.9);
      var k = 1 - 0.06 * groove - inset;
      return { p: [lx * k + side * 0.33, p[1] * k, p[2] * k], b: (0.10 + 0.90 * smooth(0.06, 0.6, a)) * (1 - 0.85 * Math.max(syl, cen * 0.9)) };
    }
    var N = small ? 16000 : lowMem ? 22000 : 34000, pos = [], bright = [], seedA = [], i;
    for (i = 0; i < N; i++) { var side = i % 2 ? 1 : -1, inset = rnd() < 0.82 ? 0 : rnd() * 0.14, hp = hemiPoint(side, inset); pos.push(hp.p[0], hp.p[1], hp.p[2]); bright.push(hp.b * (inset ? 0.55 : 1)); seedA.push(rnd()); }
    for (i = 0; i < (small ? 1800 : 3600); i++) {        // cerebellum with folia
      var u = rnd() * 2 - 1, t = rnd() * Math.PI * 2, s = Math.sqrt(1 - u * u), p = [s * Math.cos(t) * 0.58, u * 0.24, s * Math.sin(t) * 0.36];
      if (p[2] > 0.05) p[2] *= 0.5; p[1] += -0.5; p[2] += -0.72;
      pos.push(p[0], p[1], p[2]); bright.push(0.25 + 0.6 * (0.5 + 0.5 * Math.sin(p[1] * 70 + p[2] * 8))); seedA.push(rnd());
    }
    for (i = 0; i < (small ? 400 : 800); i++) { var tt = rnd(), aa = rnd() * Math.PI * 2, rr = 0.11 + rnd() * 0.02; pos.push(Math.cos(aa) * rr, -0.45 - tt * 0.75, -0.42 - tt * 0.18 + Math.sin(aa) * rr); bright.push(0.35); seedA.push(rnd()); }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aB', new THREE.Float32BufferAttribute(bright, 1)); g.setAttribute('aS', new THREE.Float32BufferAttribute(seedA, 1));
    var U = { uT: { value: 0 }, uPR: { value: renderer.getPixelRatio() }, uSize: { value: small ? 2.4 : 2.9 }, uFocus: { value: new THREE.Vector3(9, 9, 9) }, uFocusAmt: { value: 0 },
      uPtr: { value: new THREE.Vector3(9, 9, 9) }, uPtrA: { value: 0 }, uWaveO: { value: new THREE.Vector3() }, uWaveT: { value: 9 }, uAutoO: { value: new THREE.Vector3() }, uAutoT: { value: 9 }, uBreath: { value: 0.5 } };
    var pMat = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: [
        'uniform float uT,uPR,uSize,uFocusAmt,uPtrA,uWaveT,uAutoT,uBreath; uniform vec3 uFocus,uPtr,uWaveO,uAutoO;',
        'attribute float aB,aS; varying vec3 vCol; varying float vA;',
        'void main(){',
        '  vec4 mv=modelViewMatrix*vec4(position,1.);',
        '  float tw=.75+.25*sin(uT*1.6+aS*40.);',
        '  vec3 c=mix(vec3(.2,.5,.95),vec3(.37,.89,1.),aB); c=mix(c,vec3(.55,.51,.84),smoothstep(.55,1.,aS)*.35*(1.-aB));',
        '  float a=aB*tw;',
        '  float f=uFocusAmt*smoothstep(.55,0.,distance(vec3(-abs(position.x),position.yz),uFocus)); c=mix(c,vec3(.8,.98,1.),f*.7); a+=f*.9;',
        '  float cur=pow(.5+.5*sin(dot(position,vec3(2.1,1.3,-1.7))*2.6-uT*1.1+aS*1.5),7.)+pow(.5+.5*sin(dot(position,vec3(-1.2,2.,1.4))*2.2+uT*.8),9.)*.7;',
        '  a*=.82+.18*uBreath; a+=cur*.55; c=mix(c,vec3(.55,.85,1.),cur*.35);',
        '  float pp=uPtrA*smoothstep(.5,0.,distance(position,uPtr)); a+=pp*1.1; c=mix(c,vec3(.85,.98,1.),pp*.6);',
        '  float wv=exp(-pow((distance(position,uWaveO)-uWaveT*1.5)/.1,2.))*smoothstep(1.8,.2,uWaveT); a+=wv*1.6; c=mix(c,vec3(.9,1.,1.),wv*.7);',
        '  float aw=exp(-pow((distance(position,uAutoO)-uAutoT*.9)/.12,2.))*smoothstep(1.6,.2,uAutoT); a+=aw*.7; c=mix(c,vec3(.7,.6,1.),aw*.4);',
        '  vCol=c; vA=a; gl_PointSize=uSize*uPR*(1.+f*.8+pp*.6+wv*.8)*(3.4/ -mv.z); gl_Position=projectionMatrix*mv;',
        '}'].join('\n'),
      fragmentShader: 'varying vec3 vCol; varying float vA; void main(){ float r=length(gl_PointCoord-.5); if(r>.5) discard; float s=smoothstep(.5,0.,r); gl_FragColor=vec4(vCol*s*1.25,vA*s); }' });
    brain.add(new THREE.Points(g, pMat));

    // glass shell (also used to find where the pointer touches the brain)
    var shellMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec3 vN,vV; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'varying vec3 vN,vV; void main(){ float f=pow(1.-max(dot(vN,vV),0.),2.4); gl_FragColor=vec4(mix(vec3(.12,.3,.7),vec3(.35,.8,1.),f)*f*.55,f*.22); }' });
    var proxies = [];
    [-1, 1].forEach(function (sd) {
      var sg = new THREE.IcosahedronGeometry(1, 12), at = sg.attributes.position, v = new THREE.Vector3();
      for (var k = 0; k < at.count; k++) { v.set(at.getX(k), at.getY(k), at.getZ(k)).normalize(); var q = shape([v.x, v.y, v.z], sd); at.setXYZ(k, q[0] * 0.985, q[1] * 0.985, q[2] * 0.985); }
      sg.computeVertexNormals(); var mesh = new THREE.Mesh(sg, shellMat); brain.add(mesh); proxies.push(mesh);
    });

    // inner network + travelling signals with short trails
    var nodes = [];
    for (i = 0; i < (small ? 90 : 170); i++) { var hp2 = hemiPoint(i % 2 ? 1 : -1, 0.18 + rnd() * 0.45); nodes.push(new THREE.Vector3(hp2.p[0], hp2.p[1], hp2.p[2])); }
    var adj = nodes.map(function () { return []; }), lp = [];
    nodes.forEach(function (a, ia) {
      nodes.map(function (b, j) { return [a.distanceTo(b), j]; }).filter(function (x) { return x[1] !== ia; }).sort(function (x, y) { return x[0] - y[0]; }).slice(0, 3)
        .forEach(function (x) { var j = x[1]; if (x[0] < 0.55 && adj[ia].indexOf(j) < 0) { adj[ia].push(j); adj[j].push(ia); lp.push(a.x, a.y, a.z, nodes[j].x, nodes[j].y, nodes[j].z); } });
    });
    var lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
    var netMat = new THREE.LineBasicMaterial({ color: 0x4fb6ff, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false });
    brain.add(new THREE.LineSegments(lg, netMat));
    var linked = []; nodes.forEach(function (n, j) { if (adj[j].length) linked.push(j); });
    var SIG = small ? 40 : 90, sigPos = new Float32Array(SIG * 12), sigA = new Float32Array(SIG * 4), sigs = [];
    for (i = 0; i < SIG; i++) { var st = linked[Math.floor(rnd() * linked.length)]; sigs.push({ a: st, b: adj[st][0], t: rnd(), v: 0.5 + rnd() * 0.9, boost: 0 }); }
    var sg2 = new THREE.BufferGeometry(); sg2.setAttribute('position', new THREE.BufferAttribute(sigPos, 3)); sg2.setAttribute('aA', new THREE.BufferAttribute(sigA, 1));
    brain.add(new THREE.Points(sg2, new THREE.ShaderMaterial({ uniforms: { uPR: U.uPR }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'uniform float uPR; attribute float aA; varying float vA; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); vA=aA; gl_PointSize=(4.+7.*aA)*uPR*(3.4/ -mv.z); gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'varying float vA; void main(){ float r=length(gl_PointCoord-.5); if(r>.5) discard; float s=pow(smoothstep(.5,0.,r),2.2); gl_FragColor=vec4(vec3(.78,.97,1.)*s*vA*1.4,s*vA); }' })));

    // drifting dust
    var dust = []; for (i = 0; i < (small ? 250 : 600); i++) dust.push((rnd() - 0.5) * 9, (rnd() - 0.5) * 6, (rnd() - 0.5) * 5 - 1);
    var dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(dust, 3));
    var dustPts = new THREE.Points(dg, new THREE.PointsMaterial({ color: 0x6fb7ff, size: 0.018, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }));
    scene.add(dustPts);

    var baseScale = small ? 1.25 : 1.5; brain.rotation.x = 0.12; brain.scale.setScalar(baseScale);
    function nrm(v) { var l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; }
    DEST.forEach(function (d) { var q = shape(nrm(d.dir), -1); d.anchor = new THREE.Vector3(q[0], q[1], q[2]); });

    var composer = new EffectComposer(renderer); composer.addPass(new RenderPass(scene, camera));
    var bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), small ? 0.7 : 0.85, 0.45, 0.22); composer.addPass(bloom); composer.addPass(new OutputPass());

    /* overlay pathways (SVG), rebuilt per mount */
    var NS = 'http://www.w3.org/2000/svg', PE = {}, pulses = [];
    function buildPaths(svg) {
      svg.innerHTML = '<defs><filter id="shqbGw"><feGaussianBlur stdDeviation="3"/></filter></defs>';
      PE = {};
      DEST.forEach(function (d) {
        var mk = function (tag, attrs) { var n = document.createElementNS(NS, tag); Object.keys(attrs).forEach(function (k) { n.setAttribute(k, attrs[k]); }); svg.appendChild(n); return n; };
        PE[d.id] = { glow: mk('path', { fill: 'none', stroke: '#5FE3FF', 'stroke-width': 6, filter: 'url(#shqbGw)', opacity: 0 }), line: mk('path', { fill: 'none', stroke: '#7FDDF7', 'stroke-width': 1.4, 'stroke-dasharray': '2 6', 'stroke-linecap': 'round' }),
          halo: mk('circle', { r: 11, fill: '#5FE3FF', filter: 'url(#shqbGw)', opacity: 0 }), dot: mk('circle', { r: 4.5, fill: '#E9FDFF', opacity: 0 }), anc: mk('circle', { r: 3, fill: '#BFF4FF', opacity: 0.8 }) };
      });
    }

    var host = null, visible = true, running = false, io = null;
    var ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), ptrOn = false, ptrHit = null, ptrA = 0, mx = 0, my = 0;
    function pick(e) { var r = host.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera); var h = ray.intersectObjects(proxies, false)[0]; return h ? brain.worldToLocal(h.point.clone()) : null; }
    var UI = '.shqb-node,.shqb-hud,.shqb-greet,.shqb-ask,.shqb-grid';
    function onMove(e) { var r = host.getBoundingClientRect(); mx = (e.clientX - r.left) / r.width - 0.5; my = (e.clientY - r.top) / r.height - 0.5; if (e.target.closest(UI)) { ptrOn = false; return; } ptrHit = pick(e); ptrOn = !!ptrHit; host.style.cursor = ptrOn ? 'pointer' : ''; }
    function onLeave() { ptrOn = false; host.style.cursor = ''; }
    function onClick(e) { if (e.target.closest(UI)) return; var h = pick(e); if (h) { U.uWaveO.value.copy(h); U.uWaveT.value = 0; burst(h, 12); } }
    function burst(at, n) {
      var near = nodes.map(function (p, j) { return [p.distanceToSquared(at), j]; }).filter(function (x) { return adj[x[1]].length; }).sort(function (a, b) { return a[0] - b[0]; }).slice(0, Math.max(4, n));
      for (var k = 0; k < n; k++) { var s = sigs[Math.floor(Math.random() * SIG)], j = near[k % near.length][1]; s.a = j; s.b = adj[j][Math.floor(Math.random() * adj[j].length)]; s.t = 0; s.boost = 1; }
    }

    function attach(stage) {
      if (host === stage) return;
      detach();
      host = stage; stage.insertBefore(canvas, stage.firstChild);
      buildPaths(stage.querySelector('.shqb-net'));
      stage.addEventListener('pointermove', onMove); stage.addEventListener('pointerleave', onLeave); stage.addEventListener('click', onClick);
      io = root.IntersectionObserver ? new IntersectionObserver(function (es) { visible = es[0].isIntersecting; }) : null; if (io) io.observe(stage);
      resize(); clock.getDelta();
      if (!running) { running = true; requestAnimationFrame(frame); }
    }
    function detach() {
      if (!host) return;
      host.removeEventListener('pointermove', onMove); host.removeEventListener('pointerleave', onLeave); host.removeEventListener('click', onClick);
      if (io) io.disconnect(); io = null; host = null; running = false; pulses = [];
    }
    var W = 1, H = 1;
    function resize() {
      if (!host) return; var r = host.getBoundingClientRect(); W = Math.max(1, r.width); H = Math.max(1, r.height);
      renderer.setSize(W, H, false); composer.setSize(W, H); bloom.resolution.set(W * 0.5, H * 0.5);
      camera.aspect = W / H; camera.position.z = W < 820 ? 5.4 : (W / H < 1.25 ? 7.4 : 6.2); camera.updateProjectionMatrix();
      host.querySelector('.shqb-net').setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    }
    function pulse(id) { if (PE[id]) pulses.push({ id: id, t: 0 }); }
    function react(id, n) { var d = DEST.filter(function (x) { return x.id === id; })[0]; if (!d) return; U.uWaveO.value.copy(d.anchor); U.uWaveT.value = 0; burst(d.anchor, n || 10); }

    var clock = new THREE.Clock(), T = 0, focusV = 0, autoNext = 2.5, tmp = new THREE.Vector3();
    function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
    function frame() {
      if (!running) return;
      requestAnimationFrame(frame);
      if (!visible || document.hidden || !host) { clock.getDelta(); return; }
      var dt = Math.min(clock.getDelta(), 0.05), mv = motion, M0 = mounted;
      if (mv) { T += dt; U.uT.value = T; }
      brain.rotation.y = 1.2 + (mv ? Math.sin(T * 0.16) * 0.42 : 0) + mx * 0.3;
      brain.rotation.x = 0.12 + my * 0.1;
      var lay = M0 && M0.data.layout, sc = (lay && (W >= 820 ? lay.scale : lay.phoneScale)) || 1, py = null;
      if (lay && W < 820 && lay.phoneTop) {
        // the skin's phone stage can be any height: keep the brain the size it has on a 380px stage, centred phoneTop px from the top
        var vis = 2 * camera.position.z * Math.tan(camera.fov * Math.PI / 360);
        sc *= 380 / H; py = camera.position.y + (H / 2 - lay.phoneTop) * vis / H;
      }
      brain.scale.setScalar(baseScale * sc * (1 + (mv ? Math.sin(T * 0.9) * 0.006 : 0)));
      brain.position.y = (W < 820 ? (py != null ? py : 0.34) : 0) + (mv ? Math.sin(T * 0.7) * 0.04 : 0);   // on phones the brain sits above the greeting
      dustPts.rotation.y = T * 0.01;
      U.uBreath.value = mv ? 0.5 + 0.5 * Math.sin(T * 0.9) : 0.5;
      var M = mounted, fid = M && (M.hover || M.sel), fd = fid && DEST.filter(function (x) { return x.id === fid; })[0];
      if (fd) U.uFocus.value.copy(fd.anchor);
      focusV += ((fd ? 1 : 0) - focusV) * Math.min(1, dt * 6); U.uFocusAmt.value = mv ? focusV : (fd ? 1 : 0);
      ptrA += ((ptrOn ? 1 : 0) - ptrA) * Math.min(1, dt * 8); U.uPtrA.value = ptrA; if (ptrHit) U.uPtr.value.lerp(ptrHit, Math.min(1, dt * 12));
      if (U.uWaveT.value < 3) U.uWaveT.value += mv ? dt : 3;
      if (mv) { U.uAutoT.value += dt; autoNext -= dt; if (autoNext <= 0) { autoNext = 3.5 + Math.random() * 3; var nn = nodes[linked[Math.floor(Math.random() * linked.length)]]; U.uAutoO.value.copy(nn); U.uAutoT.value = 0; burst(nn, 3); } }
      netMat.opacity = 0.11 + (mv ? 0.05 * U.uBreath.value : 0.02);
      for (var k = 0; k < SIG; k++) {
        var s = sigs[k];
        if (mv) { s.t += dt * s.v * (1 + s.boost * 1.6); if (s.t >= 1) { var nb = adj[s.b], n2 = nb.length ? nb[Math.floor(Math.random() * nb.length)] : s.a; s.a = s.b; s.b = n2; s.t = 0; } s.boost = Math.max(0, s.boost - dt * 0.6); }
        for (var q = 0; q < 4; q++) { tmp.lerpVectors(nodes[s.a], nodes[s.b], Math.max(0, s.t - q * 0.07)); sigPos[(k * 4 + q) * 3] = tmp.x; sigPos[(k * 4 + q) * 3 + 1] = tmp.y; sigPos[(k * 4 + q) * 3 + 2] = tmp.z; sigA[k * 4 + q] = mv ? (0.55 + 0.45 * s.boost) * [1, 0.55, 0.3, 0.15][q] : 0; }
      }
      sg2.attributes.position.needsUpdate = true; sg2.attributes.aA.needsUpdate = true;
      composer.render();
      // pathways follow the brain (desktop only)
      if (W >= 820 && M) {
        brain.updateMatrixWorld();
        DEST.forEach(function (d) {
          var pe = PE[d.id]; if (!pe || d.ox == null) return;
          tmp.copy(d.anchor).applyMatrix4(brain.matrixWorld).project(camera);
          var ax = (tmp.x * 0.5 + 0.5) * W, ay = (-tmp.y * 0.5 + 0.5) * H, ex = d.ox, ey = d.y, cx = (ax + ex) / 2 + (ey - ay) * 0.18, cy = (ay + ey) / 2 - (ex - ax) * 0.18;
          var path = 'M' + ax.toFixed(1) + ',' + ay.toFixed(1) + ' Q' + cx.toFixed(1) + ',' + cy.toFixed(1) + ' ' + ex.toFixed(1) + ',' + ey.toFixed(1);
          pe.line.setAttribute('d', path); pe.glow.setAttribute('d', path); pe.anc.setAttribute('cx', ax); pe.anc.setAttribute('cy', ay);
          var on = M.hover === d.id || M.sel === d.id;
          pe.glow.setAttribute('opacity', on ? 0.55 : 0); pe.line.setAttribute('opacity', on ? 1 : 0.55); pe.line.setAttribute('stroke-width', on ? 2 : 1.4);
          pe.line.setAttribute('stroke-dashoffset', mv ? (-(T * 14) % 8).toFixed(1) : '0');
        });
        for (var p = pulses.length - 1; p >= 0; p--) {
          var pl = pulses[p], e2 = PE[pl.id]; pl.t += mv ? dt * 1.4 : 2;
          var L = e2.line.getTotalLength(); if (!L) { pulses.splice(p, 1); continue; }
          var pt = e2.line.getPointAtLength(L * ease(Math.min(pl.t, 1))), o = pl.t < 1 ? 1 : Math.max(0, 1 - (pl.t - 1) * 3);
          e2.dot.setAttribute('cx', pt.x); e2.dot.setAttribute('cy', pt.y); e2.halo.setAttribute('cx', pt.x); e2.halo.setAttribute('cy', pt.y);
          e2.dot.setAttribute('opacity', o); e2.halo.setAttribute('opacity', o * 0.8);
          if (pl.t > 1.4) pulses.splice(p, 1);
        }
      } else pulses = [];
    }
    return { attach: attach, detach: detach, resize: resize, pulse: pulse, react: react };
  }

  root.StudyBrain = { enabled: enabled, live: live, mount: mount, unmount: unmount, note: note, DEST_IDS: DEST.map(function (d) { return d.id; }), EVENT_DEST: EVENT_DEST };
})(typeof window !== 'undefined' ? window : this);

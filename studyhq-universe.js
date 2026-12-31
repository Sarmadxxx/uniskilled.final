/* Study Campus, My courses: the solar system itself (three.js, loaded by studyhq-courses.js only for this view).
 * StudyUniverse(THREE, { pick, reduce, lost }) -> { el, set(scene), stop() }. It draws what set() is given and
 * reports clicks through pick(key); it knows nothing about courses. Every surface is computed, no pictures are loaded.
 * All planets move at one slow angular speed, so they keep their distance and names never drift over each other. */
(function (root) {
  'use strict';
  var NOISE = 'float h(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}' +
    'float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}' +
    'float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n3(p);p=p*2.03+7.1;a*=.5;}return s;}';
  var VERT = 'varying vec3 vP,vN,vW;void main(){vP=normalize(position);vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*w;}';
  var SUN = NOISE + 'uniform float t;varying vec3 vP,vN,vW;void main(){float mu=max(dot(normalize(vN),normalize(cameraPosition-vW)),0.);' +
    'vec3 q=vP*3.2;float w=fbm(q+vec3(0,t*.05,t*.03));float g=fbm(q*2.6+w*2.4+vec3(t*.06));float cell=n3(vP*26.+vec3(t*.12));float v=g*.78+w*.3+cell*.13;' +
    'vec3 c=mix(vec3(.74,.2,.02),vec3(1.,.55,.1),smoothstep(.3,.56,v));c=mix(c,vec3(1.,.82,.38),smoothstep(.5,.72,v));c=mix(c,vec3(1.,.97,.84),smoothstep(.68,.9,v));' +
    'c*=.62+.5*pow(mu,.55);c+=vec3(1.,.45,.1)*pow(1.-mu,3.)*.5;gl_FragColor=vec4(c,1.);}';
  // kind 0: banded gas planet, 1: sea, land and cloud, 2: cratered rock
  var PLANET = NOISE + 'uniform vec3 col;uniform float seed,kind,dim;varying vec3 vP,vN,vW;void main(){vec3 N=normalize(vN),V=normalize(cameraPosition-vW),S=normalize(-vW);vec3 p=vP+seed;' +
    'vec3 lo=col*.42,hi=mix(col,vec3(1.),.52),c;float cl=0.;' +
    'if(kind<.5){float w=fbm(p*2.4);float b=sin((vP.y*7.+w*2.6)*2.1+seed);float f=fbm(vec3(p.x*2.,p.y*13.+w*2.,p.z*2.));c=mix(lo,col*1.08,smoothstep(-.9,.5,b));c=mix(c,hi,smoothstep(.45,.75,f)*.75);}' +
    'else if(kind<1.5){float l=fbm(p*2.1);float e=smoothstep(.48,.53,l);c=mix(col*mix(.5,.85,smoothstep(.2,.5,l)),mix(hi,vec3(.86,.8,.68),.35)*(.62+fbm(p*8.)*.6),e);cl=smoothstep(.52,.74,fbm(p*3.1+vec3(9.)))*.75;c=mix(c,vec3(.97),cl);}' +
    'else{float r=fbm(p*3.4),k=fbm(p*11.);c=mix(lo,hi,smoothstep(.25,.75,r)*.8+k*.25);c*=.72+.5*smoothstep(.32,.5,n3(p*7.));}' +
    'float d=dot(N,S),lit=smoothstep(-.18,.75,d);float rim=pow(1.-max(dot(N,V),0.),2.6);vec3 a=mix(col,vec3(.75,.9,1.),.55);' +
    'c=c*(.2+1.08*lit)+a*rim*(.18+.75*smoothstep(-.3,.5,d));if(kind>.5&&kind<1.5)c+=vec3(1.,.95,.85)*pow(max(dot(reflect(-S,N),V),0.),38.)*.35*(1.-cl);gl_FragColor=vec4(c*dim,1.);}';

  root.StudyUniverse = function (THREE, opt) {
    var el = document.createElement('div'); el.className = 'uc-stage on'; el.setAttribute('data-uc-stage', '');
    var names = document.createElement('div'); names.className = 'uc-names';
    var r = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power' }), ratio = Math.min(root.devicePixelRatio || 1, 1.75);
    r.setPixelRatio(ratio); r.setClearColor(0x050a18); var cv = r.domElement; cv.setAttribute('aria-hidden', 'true'); el.append(cv, names);
    var scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(38, 1, 0.1, 400), bodies = new THREE.Group(); scene.add(bodies);
    function flatMat(c, o) { return new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, side: THREE.DoubleSide, depthWrite: false }); }
    function hex(c) { var n = parseInt(String(c).slice(1), 16); return new THREE.Vector3((n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255); }
    function canvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

    /* the sky, the same for everybody */
    (function () {
      var s = 7; function rnd() { s = (s * 16807) % 2147483647; return s / 2147483647; }
      // The stars are points, so they stay sharp at every size of the window.
      [[1500, 1.1, .55], [420, 1.7, .8], [70, 2.6, 1]].forEach(function (g) {
        var p = [], k = []; for (var i = 0; i < g[0]; i++) { var a = rnd() * Math.PI * 2, y = i % 2 ? Math.sin(a + .6) * -.34 + (rnd() + rnd() - 1) * .34 : rnd() * 2 - 1; y = Math.max(-.98, Math.min(.98, y)); var q = Math.sqrt(1 - y * y), b = .35 + rnd() * .65, w = rnd(); p.push(-Math.cos(a) * q * 150, y * 150, Math.sin(a) * q * 150); k.push(b * (w < .3 ? .78 : 1), b * (w < .3 ? .87 : .93), b * (w > .8 ? .78 : 1)); }
        var o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); o.setAttribute('color', new THREE.Float32BufferAttribute(k, 3));
        scene.add(new THREE.Points(o, new THREE.PointsMaterial({ size: g[1] * ratio, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: g[2], depthWrite: false })));
      });
    })();

    /* the sun */
    var SR = 1.12, sunMat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: SUN, uniforms: { t: { value: 0 } } }), sun = new THREE.Mesh(new THREE.SphereGeometry(SR, 64, 48), sunMat); scene.add(sun);
    function halo(stops, size) { var c = canvas(256, 256), x = c.getContext('2d'), g = x.createRadialGradient(128, 128, 0, 128, 128, 128); stops.forEach(function (s) { g.addColorStop(s[0], s[1]); }); x.fillStyle = g; x.fillRect(0, 0, 256, 256); var t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; var p = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); p.scale.set(size, size, 1); return p; }
    scene.add(halo([[0, 'rgba(255,190,90,.95)'], [.27, 'rgba(255,160,60,.75)'], [.36, 'rgba(255,120,40,.3)'], [.6, 'rgba(255,100,40,.08)'], [1, 'rgba(255,90,30,0)']], SR * 6.4));
    scene.add(halo([[0, 'rgba(255,170,90,.2)'], [.4, 'rgba(255,130,70,.07)'], [1, 'rgba(255,110,60,0)']], SR * 15));
    var sunRing = new THREE.Group(); sunRing.rotation.x = -Math.PI / 2; scene.add(sunRing);
    var moonMat = { due: new THREE.MeshBasicMaterial({ color: 0xdfe8f6 }), exam: new THREE.MeshBasicMaterial({ color: 0xffb454 }), late: new THREE.MeshBasicMaterial({ color: 0xff5a4a }) };
    var hitMat = new THREE.MeshBasicMaterial({ visible: false });

    var P = [], data = null, sig = '', R = 9, sunName = name(''), clock = 0, moonClock = 0, sel = null, over = false, yaw = 0.5, yawTo = 0.5, yawHome = 0.5, tilt = 0.55, tiltTo = 0.55, look = new THREE.Vector3(), lookTo = new THREE.Vector3(), dist = 30, distTo = 30, side = 0, sideTo = 0, first = true;
    function name(key) { var b = document.createElement('button'); b.type = 'button'; b.className = 'uc-name'; b.innerHTML = '<b></b><small></small>'; b.addEventListener('click', function () { opt.pick(key === sel ? '' : key, b); }); b.addEventListener('pointerenter', function () { over = true; }); b.addEventListener('pointerleave', function () { over = false; }); names.appendChild(b); return b; }
    function arc(g, a, b, pct, color) {
      g.add(new THREE.Mesh(new THREE.RingGeometry(a, b, 96), flatMat(0x9fb6d8, .2)));
      if (pct > 0) g.add(new THREE.Mesh(new THREE.RingGeometry(a, b, 96, 1, Math.PI / 2, Math.PI * 2 * Math.min(100, pct) / 100), flatMat(color, .95)));
    }
    function wipe(o) { o.traverse(function (x) { if (x.geometry) x.geometry.dispose(); if (x.material && x.material !== hitMat && x.material !== moonMat.due && x.material !== moonMat.exam && x.material !== moonMat.late) x.material.dispose(); }); }
    function build() {
      wipe(bodies); bodies.clear(); wipe(sunRing); sunRing.clear(); P.forEach(function (p) { p.name.remove(); p.tags.forEach(function (t) { t.remove(); }); });
      if (data.sun.pct != null) arc(sunRing, SR * 1.42, SR * 1.52, data.sun.pct, 0xffffff);
      var n = data.courses.length, size = n <= 5 ? 0.6 : n <= 9 ? 0.54 : n <= 16 ? 0.46 : 0.4, near = 3.9; R = n <= 1 ? 6 : n <= 5 ? 6.4 + n * 0.95 : 12.4;
      P = data.courses.map(function (c, i) {
        // Even spacing for any number of courses: the golden angle, with the radius growing by its square root.
        var rad = n < 2 ? near + .6 : Math.sqrt(near * near + (R * R - near * near) * i / (n - 1)), h = 0; for (var j = 0; j < c.key.length; j++) h = (h * 31 + c.key.charCodeAt(j)) >>> 0;
        var orbit = new THREE.Mesh(new THREE.RingGeometry(rad - .012, rad + .012, 200), flatMat(0x8fb4e6, n > 9 ? .16 : .3)); orbit.rotation.x = -Math.PI / 2; bodies.add(orbit);
        var g = new THREE.Group(); bodies.add(g);
        var mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: PLANET, uniforms: { col: { value: hex(c.color) }, seed: { value: h % 97 + .3 }, kind: { value: (h >> 3) % 3 }, dim: { value: 1 } } });
        var ball = new THREE.Mesh(new THREE.SphereGeometry(size, 48, 32), mat); ball.rotation.z = .3; g.add(ball);
        var ring = new THREE.Group(); ring.rotation.set(-Math.PI / 2 + .42, .16, 0); g.add(ring); arc(ring, size * 1.42, size * 1.6, c.pct, 0x6cc6f2);
        var hit = new THREE.Mesh(new THREE.SphereGeometry(Math.max(size * 1.7, .95), 10, 8), hitMat); hit.userData.key = c.key; g.add(hit);
        var moons = c.moons.map(function (m, k) {
          var o = new THREE.Mesh(new THREE.SphereGeometry(size * (m.exam ? .2 : .125), 16, 12), m.late ? moonMat.late : m.exam ? moonMat.exam : moonMat.due); g.add(o);
          return { o: o, d: size * (m.late ? 1.2 : 1.95 + 1.45 * m.at), a: k * Math.PI * 2 / c.moons.length + .5, up: m.late ? .55 : 0, m: m };
        });
        var b = name(c.key); b.classList.toggle('now', c.state === 'now'); b.classList.toggle('behind', c.state === 'behind'); b.firstChild.textContent = c.label; b.lastChild.textContent = c.note; b.title = c.label;
        return { c: c, g: g, ball: ball, mat: mat, rad: rad, a: i * 2.39996 + 3.25, size: size, moons: moons, hit: hit, name: b, tags: [], x: 0, y: 0 };
      });
    }
    function aim(p) { var a = p.a + clock; return new THREE.Vector3(Math.cos(a) * p.rad, 0, Math.sin(a) * p.rad); }
    function frame() { // where the camera should stand for what is chosen
      var w = el.clientWidth, h = el.clientHeight; if (!w || !h) return; var wide = w > 820, half = Math.tan(cam.fov * Math.PI / 360), room = (w - (wide ? 372 : 0)) / h, p = P.filter(function (x) { return x.c.key === sel; })[0];
      sideTo = wide ? 186 : 0;
      if (p) {
        lookTo.copy(aim(p)); distTo = p.size * 4.5 / (half * Math.min(1, room)); tiltTo = .34; var az = Math.PI / 2 - (p.a + clock) + 1.75; yawTo = az + Math.round((yaw - az) / (Math.PI * 2)) * Math.PI * 2; // seen from the side, half in sunlight
        return;
      }
      lookTo.set(0, 0, 0); tiltTo = room < 1.15 ? .98 : .52; var out = R + (P[0] ? P[0].size * 1.9 : 1);
      distTo = Math.max(out / (half * room) + out * .1 * Math.cos(tiltTo), out * Math.sin(tiltTo) / half * .95 + out * .5 * Math.cos(tiltTo));
    }
    function set(d) {
      data = d; var s = JSON.stringify([d.sun.pct, d.courses.map(function (c) { return [c.key, c.label, c.color, c.pct, c.state, c.note, c.moons]; })]);
      if (s !== sig) { sig = s; build(); }
      var was = sel; sel = d.sel || null; sunName.classList.add('sun'); sunName.setAttribute('aria-label', d.sun.aria); // nothing is written on the sun itself
      P.forEach(function (p, i) {
        var c = d.courses[i], on = c.key === sel; p.off = c.dim; p.mat.uniforms.dim.value = c.dim ? .22 : 1; p.moons.forEach(function (m) { m.o.visible = !c.dim; }); p.name.hidden = c.dim || on; p.name.setAttribute('aria-pressed', on);
        if (on && !p.tags.length) p.tags = p.moons.map(function (m) { var t = document.createElement('span'); t.className = 'uc-tag' + (m.m.late ? ' late' : m.m.exam ? ' exam' : ''); t.innerHTML = '<b></b><small></small>'; t.firstChild.textContent = m.m.when; t.lastChild.textContent = m.m.title; names.appendChild(t); return t; });
        if (!on && p.tags.length) { p.tags.forEach(function (t) { t.remove(); }); p.tags = []; }
      });
      sunName.hidden = !!sel; el.classList.toggle('near', !!sel);
      if (sel && !was) yawHome = yawTo; else if (!sel && was) yawTo = yawHome + Math.round((yaw - yawHome) / (Math.PI * 2)) * Math.PI * 2; frame(); // coming back restores the view the student left
      if (first || opt.reduce.matches) { yaw = yawTo; tilt = tiltTo; dist = distTo; look.copy(lookTo); side = sideTo; if (first) prepare(); first = false; }
      wake();
    }

    /* turning and choosing. Up and down stays with the page on touch screens. */
    var drag = null, ray = new THREE.Raycaster(), at = new THREE.Vector2();
    function hitAt(e) { var b = cv.getBoundingClientRect(); at.set((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2); ray.setFromCamera(at, cam); var h = ray.intersectObjects(P.filter(function (p) { return !p.off; }).map(function (p) { return p.hit; }).concat(sun))[0]; return h ? h.object.userData.key || '' : null; }
    cv.addEventListener('pointerdown', function (e) { drag = { x: e.clientX, y: e.clientY, yaw: yawTo, tilt: tiltTo, moved: 0 }; });
    cv.addEventListener('pointermove', function (e) {
      if (drag) { drag.moved = Math.max(drag.moved, Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y)); if (drag.moved > 6) { yawTo = drag.yaw - (e.clientX - drag.x) * .006; if (e.pointerType === 'mouse') tiltTo = Math.max(.12, Math.min(1.35, drag.tilt + (e.clientY - drag.y) * .005)); wake(); } return; }
      if (e.pointerType === 'mouse') { var k = hitAt(e); over = k !== null; cv.style.cursor = over || sel ? 'pointer' : 'grab'; }
    });
    cv.addEventListener('pointerleave', function () { over = false; });
    cv.addEventListener('click', function (e) { if (drag && drag.moved > 6) return; var k = hitAt(e); if (k !== null || sel) opt.pick(k && k !== sel ? k : ''); }); // empty sky, the sun or the same planet again: back to the whole system
    function up() { setTimeout(function () { drag = null; }); }
    root.addEventListener('pointerup', up); root.addEventListener('pointercancel', up);
    cv.addEventListener('webglcontextlost', function (e) { e.preventDefault(); if (!dead) opt.lost(); });

    function fit() { var w = el.clientWidth, h = el.clientHeight; if (!w || !h) return; r.setSize(w, h, false); cam.aspect = w / h; frame(); if (opt.reduce.matches || !painted) { dist = distTo; tilt = tiltTo; side = sideTo; } wake(); }
    var ro = new ResizeObserver(fit); ro.observe(el);
    var seen = true, io = new IntersectionObserver(function (en) { seen = en[en.length - 1].isIntersecting; wake(); }); io.observe(el);
    var raf = 0, last = 0, dead = false, painted = 0, slow = 0, calm = false, ready = false, v = new THREE.Vector3(), cr = new THREE.Vector3();
    // The surfaces are prepared in the background before the first picture, so opening the page does not freeze it.
    function prepare() { function go() { ready = true; wake(); } if (r.compileAsync) r.compileAsync(scene, cam).then(go, go); else go(); }
    function wake() { if (!raf && !dead) { last = 0; raf = requestAnimationFrame(loop); } }
    function put(e, x, y, show) { e.style.visibility = show ? '' : 'hidden'; if (show) e.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) translate(-50%,0)'; }
    function loop(now) {
      raf = 0; if (dead || !data || !ready) return; if (!seen || document.hidden || !el.isConnected) return;
      var dt = last ? Math.min(.05, (now - last) / 1000) : 0, still = opt.reduce.matches || calm, w = el.clientWidth, h = el.clientHeight;
      // A slow device first draws fewer pixels; if that is not enough the orbits rest, and it only draws when something is chosen or turned.
      if (last && painted > 12 && !still) { slow = now - last > 45 ? slow + 1 : Math.max(0, slow - .5); if (slow > 18) { slow = 0; if (ratio > 1) { ratio = 1; r.setPixelRatio(1); r.setSize(w, h, false); } else calm = true; } }
      last = now; painted++;
      if (!still) { sunMat.uniforms.t.value += dt * 1.6; if (!sel) moonClock += dt * .16; if (!sel && !drag && !over && !names.contains(document.activeElement)) clock += dt * .022; }
      var e = still ? 1 : 1 - Math.exp(-dt * 4.2); yaw += (yawTo - yaw) * e; tilt += (tiltTo - tilt) * e; dist += (distTo - dist) * e; side += (sideTo - side) * e; look.lerp(lookTo, e);
      P.forEach(function (p) {
        p.g.position.copy(aim(p)); if (!still) p.ball.rotation.y += dt * .11;
        p.moons.forEach(function (m) { var a = m.a + moonClock; m.o.position.set(Math.cos(a) * m.d * Math.cos(m.up), Math.sin(m.up) * m.d + Math.sin(a) * m.d * .16, Math.sin(a) * m.d * Math.cos(m.up)); });
      });
      cam.position.set(look.x + Math.sin(yaw) * Math.cos(tilt) * dist, look.y + Math.sin(tilt) * dist, look.z + Math.cos(yaw) * Math.cos(tilt) * dist); cam.lookAt(look); cam.setViewOffset(w, h, side, 0, w, h); cam.updateMatrixWorld();
      r.render(scene, cam);
      cr.setFromMatrixColumn(cam.matrixWorld, 1); var room = w - (w > 820 ? 372 : 0), taken = [];
      function where(o, s) { v.copy(o).addScaledVector(cr, -s).project(cam); return { x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h, z: v.z }; }
      if (!sel) { var s0 = where(sun.position, 0), sd = Math.max(44, (where(sun.position, SR).y - s0.y) * 2); sunName.style.width = sunName.style.height = sd.toFixed(0) + 'px'; put(sunName, s0.x, s0.y - sd / 2, true); taken.push([s0.x, s0.y - sd * .3, sd * .9, sd * .6]); }
      P.slice().sort(function (a, b) { var k = { now: 2, behind: 1 }; return (k[b.c.state] || 0) - (k[a.c.state] || 0); }).forEach(function (p) {
        if (!p.name.hidden) {
          var q = where(p.g.position, p.size * 1.75), wd = p.w || (p.w = p.name.offsetWidth || 80), hh = p.c.note ? 40 : 26, x = Math.max(wd / 2 + 6, Math.min(room - wd / 2 - 6, q.x)), y = q.y, ok = q.x > -20 && q.x < room + 20 && y > 0 && y < h - hh;
          // A name in the way of another moves down until it is free. Only courses that need the student may move far;
          // on a phone with many planets they are also the only ones named, the rest answer to a tap.
          var urgent = p.c.state === 'now' || p.c.state === 'behind', far = urgent ? 130 : P.length <= 9 ? 90 : 26, clash = true;
          if (!urgent && w < 500 && P.length > 10) ok = false;
          while (ok && clash) { clash = false; for (var i = 0; i < taken.length; i++) { var t = taken[i]; if (Math.abs(t[0] - x) < (t[2] + wd) / 2 && y < t[1] + t[3] + 2 && t[1] < y + hh + 2) { y = t[1] + t[3] + 3; clash = true; } } if (y - q.y > far) ok = false; }
          if (sel && q.z > 1) ok = false; put(p.name, x, y, ok && y < h - hh); if (ok) taken.push([x, y, wd, hh]);
        }
        p.tags.forEach(function (t, i) { p.moons[i].o.getWorldPosition(v); var q = where(v.clone(), 0), mid = where(p.g.position, 0).x, tw = t.half || (t.half = t.offsetWidth / 2); put(t, Math.max(tw + 6, Math.min(room - tw - 6, q.x + (q.x < mid ? -1 : 1) * (tw + 16))), Math.max(6, Math.min(h - 44, q.y - 19)), dist < distTo * 1.35); });
      });
      var moving = Math.abs(yawTo - yaw) + Math.abs(tiltTo - tilt) + Math.abs(distTo - dist) * .1 > .002; if (!still || moving) raf = requestAnimationFrame(loop);
    }
    function back() { wake(); } document.addEventListener('visibilitychange', back);
    return { el: el, set: set, stop: function () { dead = true; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); root.removeEventListener('pointerup', up); root.removeEventListener('pointercancel', up); document.removeEventListener('visibilitychange', back); scene.traverse(function (o) { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } }); r.dispose(); el.replaceWith(Object.assign(document.createElement('div'), { className: 'uc-stage' })); } };
  };
})(window);

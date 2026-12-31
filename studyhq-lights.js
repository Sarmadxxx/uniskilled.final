/* Study Campus, My progress: the semester as northern lights over a lake (three.js, loaded by studyhq-progress.js only).
 * StudyLights(THREE, { pick, reduce, lost, gone }) -> { el, set(scene), stop() }.
 * Along the shore stand the weeks. What was finished in a week feeds the light above it, in the colour of its course; each
 * finished thing is also one point of light over the water. Open work is a ring, an exam a beam. The lake mirrors the real scene.
 * set({ sel, weeks: [{ key, label, sub, aria, state, days, things: [{ kind: done|open|late|exam|past, color, title, note }] }] })
 * It draws only what it is given. Every surface is computed, no pictures are loaded. */
(function (root) {
  'use strict';
  var N = 'float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}' +
    'float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}' +
    'float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n2(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.7;a*=.5;}return s;}';
  var WORLD = 'varying vec3 vW;varying vec2 vU;void main(){vU=uv;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}';
  var SKY = N + 'uniform vec3 glow;uniform float t;varying vec3 vW;void main(){vec3 d=normalize(vW-cameraPosition);float y=abs(d.y);' +
    'vec3 c=mix(vec3(.045,.085,.17),vec3(.012,.024,.066),smoothstep(0.,.2,y));c=mix(c,vec3(.006,.01,.034),smoothstep(.16,.5,y));c+=vec3(.05,.085,.12)*exp(-y*20.);c+=glow*(.1*exp(-pow((y-.17)/.15,2.)));' +
    'float a=atan(d.x,-d.z);float m=fbm(vec2(a*3.2+y*3.4,y*6.-a*1.2));float band=exp(-pow((y-.34-a*.24)/.12,2.));c+=band*(vec3(.105,.115,.19)*m*m*2.6);' +
    'vec2 g=vec2(a*120.,y*132.);for(int k=0;k<2;k++){vec2 i=floor(g),f=fract(g)-.5;float r=h2(i+float(k)*17.);vec2 o=(vec2(h2(i+3.1),h2(i+7.7))-.5)*.7;float s=smoothstep(mix(.93,.8,band),1.,r);float q=length(f-o);c+=s*s*exp(-q*q*(k==0?150.:260.))*(.75+.25*sin(t*(1.+r*2.)+r*60.))*mix(vec3(.72,.84,1.),vec3(1.,.9,.78),h2(i+1.3))*smoothstep(.015,.09,y);g=g*.4+11.;}' +
    'c+=(h2(gl_FragCoord.xy)-.5)/170.;gl_FragColor=vec4(c,1.);}';
  // A curtain of light. amp holds its strength along the semester.
  var CURTV = 'uniform sampler2D amp;uniform float row,t,span,seed,grow,low;varying float vA,vV,vX;void main(){vX=uv.x;vV=uv.y;vec4 s=texture2D(amp,vec2(uv.x,row));vA=s.r*smoothstep(0.,.06,grow-uv.x*.94);float x=(uv.x-.5)*2.*span*1.06;' +
    'float f=x*.9/max(1.,span*.16);float z=sin(f*1.5+seed+t*.11)*1.05+sin(f*3.3+seed*2.3-t*.17)*.42+sin(f*7.1+seed*5.1+t*.23)*.13;float b=low+sin(f*1.1+seed*1.7+t*.07)*.5;' +
    'vec3 p=vec3(x+sin(f*2.2+seed+t*.09)*.3,b+uv.y*(1.6+5.6*sqrt(vA)),z-4.5);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}';
  var CURTF = N + 'uniform vec3 col;uniform float t,seed,soft;varying float vA,vV,vX;void main(){float x=vX*(soft>.5?26.:64.);float r=fbm(vec2(x+seed*9.+t*.05,t*.07+vV*.35));float r2=n2(vec2(x*3.3-t*.12,seed+vV*.5));' +
    'float s=soft>.5?.45+.9*r:pow(.18+1.15*r,2.4)*(.62+.6*r2)*1.7;float up=exp(-vV*(soft>.5?2.6:2.9+r*1.4))*(1.-smoothstep(.72,1.,vV));float e=smoothstep(0.,soft>.5?.16:.035+.05*r2,vV);float edge=exp(-pow((vV-.06)/.05,2.));' +
    'vec3 k=max(vec3(0.),mix(vec3(dot(col,vec3(.3,.55,.15))),col,1.55));vec3 c=mix(k*1.1,mix(k,vec3(.42,.26,1.),.55),smoothstep(.12,.75,vV));c=mix(c,vec3(1.),edge*.16*r);float a=vA*e*(up*s+edge*s*.3)*(soft>.5?.4:.92);c*=a;gl_FragColor=vec4(1.-exp(-c*1.5),1.);}';
  var LANDV = 'varying vec3 vW,vN;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=normal;gl_Position=projectionMatrix*viewMatrix*w;}';
  var LANDF = N + 'uniform vec3 glow;varying vec3 vW,vN;void main(){vec3 p=vec3(vW.x,abs(vW.y),vW.z);vec3 n=normalize(vN);float d1=fbm(p.xz*.9+p.y*.5),d2=fbm(p.xz*2.7+vec2(5.,p.y));n=normalize(n+vec3(d1-.47,0.,d2-.47)*1.15);' +
    'float snow=smoothstep(.42,.72,n.y+(d2-.5)*.45)*smoothstep(1.5,3.6,p.y+d1*2.2);vec3 L=normalize(vec3(-.55,.5,.42));float l=max(dot(n,L),0.);vec3 rock=vec3(.022,.032,.058)*(.55+d2);vec3 c=mix(rock*(.55+1.8*l),vec3(.13,.18,.29)*(.2+1.35*l),snow);' +
    'c+=glow*(.05+.26*snow)*max(n.y,0.);float far=smoothstep(14.,62.,-vW.z);c=mix(c,vec3(.035,.066,.135)+glow*.07,far*.72);c+=vec3(.05,.085,.13)*exp(-p.y*1.5)*(.3+.5*far);c+=(h2(gl_FragCoord.xy)-.5)/180.;gl_FragColor=vec4(c,1.);}';
  var TREEV = 'attribute vec4 tree;varying vec2 vU;varying float vS;void main(){vU=uv;vS=tree.w;vec3 p=vec3(tree.x+(position.x)*tree.z*.36,(position.y+.5)*tree.z+.04,tree.y);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}';
  var TREEF = N + 'uniform vec3 glow;varying vec2 vU;varying float vS;void main(){float y=vU.y,x=abs(vU.x-.5)*2.;float k=fract(y*(7.+vS*3.)+(vU.x>.5?.35:0.)+vS);float w=(1.-y)*(.55+.45*(1.-k))*(.8+.3*n2(vec2(y*30.,vS*40.)));if(y<.05)w=.1;if(x>w)discard;gl_FragColor=vec4(vec3(.008,.014,.03)+glow*.022*y,1.);}';
  var WATER = N + 'uniform sampler2D mirror;uniform vec2 res;uniform float t;varying vec3 vW;void main(){vec2 uv=gl_FragCoord.xy/res;float d=length(vW-cameraPosition);float near=1./(1.+d*.055);' +
    'vec2 q=vW.xz*vec2(.55,1.5);float a=fbm(q+vec2(t*.05,t*.12))-.48,b=fbm(q*2.6-vec2(t*.09,-t*.1))-.48,k=n2(q*8.+t*.35)-.5;vec2 o=vec2(a*.012+b*.008,a*.05+b*.035+k*.006)*near;' +
    'vec3 c=vec3(0.);float w=0.;for(int i=-3;i<=3;i++){float g=exp(-float(i*i)*.18);c+=g*texture2D(mirror,clamp(uv+o*(1.+float(i)*.12)+vec2(0.,float(i)*.0055*near*2.),.001,.999)).rgb;w+=g;}c/=w;' +
    'vec3 V=normalize(cameraPosition-vW);float f=.42+.5*pow(1.-max(V.y,0.),5.);c=c*f*1.06+vec3(.004,.011,.026);c+=vec3(.045,.08,.115)*exp(-max(0.,24.-d)*.0)*smoothstep(22.,40.,d)*.55;c+=(h2(gl_FragCoord.xy)-.5)/170.;gl_FragColor=vec4(c,1.);}';
  var PTV = 'attribute vec4 dat;attribute vec3 col;uniform float px,t,grow,sel,on;varying vec4 vD;varying vec3 vC;varying float vT,vK;void main(){vD=dat;vC=col;vT=.86+.14*sin(t*1.3+dat.y*30.);vK=mix(1.,.1,on*step(.002,abs(dat.w-sel)));vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=px*dat.z/-m.z*step(dat.w,grow);}';
  // x kind: 0 finished, 1 ring (open), 2 exam head
  var PTF = 'varying vec4 vD;varying vec3 vC;varying float vT,vK;void main(){vec2 p=(gl_PointCoord-.5)*2.;float d=length(p);if(d>1.)discard;float f=1.-smoothstep(.55,1.,d);vec3 c;' +
    'if(vD.x<.5){float core=exp(-d*d*95.),h=exp(-d*d*17.)*.95+exp(-d*5.)*.4;c=vec3(1.)*core*1.3+vC*h*vT;}' +
    'else if(vD.x<1.5){float r=exp(-pow((d-.24)/.034,2.));c=(vC*1.05+.12)*r+vC*exp(-d*5.5)*.28;}' +
    'else{float core=exp(-d*d*120.);float ray=exp(-abs(p.x)*46.)*exp(-abs(p.y)*4.)+exp(-abs(p.y)*46.)*exp(-abs(p.x)*4.);c=vec3(1.)*core*1.4+vC*(exp(-d*d*16.)*.6+ray*.75);}gl_FragColor=vec4(c*f*vK,1.);}';
  var BEAMF = 'uniform float t;uniform vec3 col;varying vec2 vU;varying float vK;void main(){float x=abs(vU.x-.5)*2.;float a=(exp(-x*x*60.)*.6+exp(-x*x*7.)*.16)*pow(1.-vU.y,1.5)*smoothstep(0.,.02,vU.y+.01)*vK;gl_FragColor=vec4(col*a*(.93+.07*sin(t*.8)),1.);}';
  var BEAMV = 'attribute vec2 k;uniform float sel,on;varying vec2 vU;varying float vK;void main(){vU=uv;vK=k.x*mix(1.,.12,on*step(.002,abs(k.y-sel)));gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';

  root.StudyLights = function (THREE, opt) {
    var el = document.createElement('div'); el.className = 'pg-stage on'; el.setAttribute('data-pg-stage', '');
    var names = document.createElement('div'); names.className = 'pg-names';
    var r = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power' }), ratio = Math.min(root.devicePixelRatio || 1, 1.75);
    r.setPixelRatio(ratio); r.setClearColor(0x050a18); r.outputColorSpace = THREE.LinearSRGBColorSpace; var cv = r.domElement; cv.setAttribute('aria-hidden', 'true'); el.append(cv, names);
    var T = { value: 0 }, GLOW = { value: new THREE.Vector3(.1, .3, .4) }, GROW = { value: 0 }, SPAN = { value: 8 }, PX = { value: 900 }, SEL = { value: 0 }, ON = { value: 0 }, RES = { value: new THREE.Vector2(1, 1) };
    var scene = new THREE.Scene(), world = new THREE.Group(), cam = new THREE.PerspectiveCamera(38, 2, .1, 400); scene.add(world);
    var rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }); rt.texture.minFilter = rt.texture.magFilter = THREE.LinearFilter;
    function mat(v, f, u, o) { return new THREE.ShaderMaterial(Object.assign({ vertexShader: v, fragmentShader: f, uniforms: u, side: THREE.DoubleSide }, o || {})); }
    var ADD = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor }; // light on light keeps its colour instead of turning white

    var rs = 11; function rnd() { rs = (rs * 16807) % 2147483647; return rs / 2147483647; }
    world.add(new THREE.Mesh(new THREE.SphereGeometry(180, 48, 32), mat(WORLD, SKY, { glow: GLOW, t: T }, { depthWrite: false })));
    world.children[0].renderOrder = -2;

    /* the mountains: one ridged surface, higher towards the back and the sides */
    (function () {
      function hash(x, y) { var s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
      function noise(x, y) { var i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); var a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1); return a + (b - a) * f + (c - a) * g + (a - b - c + d) * f * g; }
      function ridge(x, y) { var a = .56, s = 0, w = 1; for (var i = 0; i < 6; i++) { var n = 1 - Math.abs(noise(x, y) * 2 - 1); n *= n * w; s += n * a; w = Math.min(1, n * 1.9); var k = x * 1.62 + y * 1.26; y = -x * 1.26 + y * 1.62 + 4.1; x = k + 1.7; a *= .5; } return s; }
      var g = new THREE.PlaneGeometry(124, 46, 330, 96); g.rotateX(-Math.PI / 2); g.translate(0, 0, -37);
      var p = g.attributes.position;
      for (var i = 0; i < p.count; i++) {
        var x = p.getX(i), z = p.getZ(i), far = Math.max(0, Math.min(1, (-z - 14) / 26)), e = far * far * (3 - 2 * far), side = .62 + .5 * Math.min(1, Math.abs(x + 3) / 24);
        p.setY(i, Math.max(-.12, ridge(x * .062 + 9.3, z * .078 + 2.2) * (1 + 8.2 * e) * side * Math.min(1, far * 7) - .14 + far * .3));
      }
      g.computeVertexNormals(); world.add(new THREE.Mesh(g, mat(LANDV, LANDF, { glow: GLOW })));
      var q = new THREE.PlaneGeometry(1, 1), ig = new THREE.InstancedBufferGeometry(); ig.index = q.index; ig.attributes.position = q.attributes.position; ig.attributes.uv = q.attributes.uv;
      var d = []; for (var t = 0; t < 900; t++) { var tx = (rnd() * 2 - 1) * 40, grove = noise(tx * .28 + 4, 2); if (rnd() > grove * 1.5 - .25) continue; d.push(tx, -14.3 - rnd() * 2.4, (.34 + rnd() * .62) * (.55 + grove * .75), rnd()); }
      ig.setAttribute('tree', new THREE.InstancedBufferAttribute(new Float32Array(d), 4)); ig.instanceCount = d.length / 4;
      var trees = new THREE.Mesh(ig, mat(TREEV, TREEF, { glow: GLOW })); trees.frustumCulled = false; world.add(trees);
    })();
    var water = new THREE.Mesh(new THREE.PlaneGeometry(220, 60), mat(WORLD, WATER, { mirror: { value: rt.texture }, res: RES, t: T })); water.rotation.x = -Math.PI / 2; water.position.set(0, 0, -12); scene.add(water);
    var show = new THREE.Group(); world.add(show);

    var W = [], data = null, sig = '', sel = null, amp = null, px = 0, pxTo = 0, dist = 17, distTo = 17, py = 2, pyTo = 2, onTo = 0, first = true, painted = 0;
    // Course colours are made for white pages; as light they need to be brighter.
    function light(c) { var k = new THREE.Color(c).convertLinearToSRGB(), a = {}; k.getHSL(a, THREE.LinearSRGBColorSpace); k.setHSL(a.h, a.s < .12 ? a.s : Math.min(1, Math.max(.72, a.s)), Math.max(.6, Math.min(.68, a.l + .24)), THREE.LinearSRGBColorSpace); return [k.r, k.g, k.b]; }
    function X(i) { return ((i + .5) / W.length - .5) * 2 * SPAN.value; }
    function wipe(o) { o.traverse(function (x) { if (x.geometry) x.geometry.dispose(); if (x.material && x.material !== ptMat && x.material !== beamMat) x.material.dispose(); }); o.clear(); }
    function build() {
      wipe(show); names.textContent = ''; if (amp) amp.dispose();
      var n = data.weeks.length, cols = [], by = {}, RESO = 256; W = data.weeks.map(function (w) { return { w: w, tags: [] }; });
      function lane(c) { if (!(c in by)) { by[c] = cols.length; cols.push({ c: c, a: new Float32Array(RESO), sum: 0 }); } return cols[by[c]]; }
      data.weeks.forEach(function (w, i) {
        function feed(l, k, wide) { for (var x = 0; x < RESO; x++) { var d = ((x + .5) / RESO * n - i - .5) / wide; l.a[x] += k * Math.exp(-d * d); } l.sum += k; }
        w.things.forEach(function (o) { if (o.kind === 'done') feed(lane(o.color), .5, Math.max(1, n / 11)); });
        if (w.days) feed(lane('#28A9E0'), .05 * w.days, Math.max(1.1, n / 13)); // days with any study: a faint light of their own
      });
      if (!cols.length) lane('#28A9E0');
      var buf = new Float32Array(RESO * cols.length * 4), g = [0, 0, 0], all = 0;
      cols.forEach(function (l, y) { var c = light(l.c); for (var x = 0; x < RESO; x++) buf[(y * RESO + x) * 4] = 1.25 * (1 - Math.exp(-l.a[x])) ; for (var k = 0; k < 3; k++) g[k] += c[k] * l.sum; all += l.sum; });
      var power = .25 + .75 * (1 - Math.exp(-all / 3)); GLOW.value.set.apply(GLOW.value, g.map(function (v) { return all ? v / all * power : .12; }));
      amp = new THREE.DataTexture(buf, RESO, cols.length, THREE.RGBAFormat, THREE.FloatType); amp.minFilter = amp.magFilter = THREE.NearestFilter; amp.needsUpdate = true;
      cols.forEach(function (l, y) {
        if (!l.sum) return; var c = new THREE.Vector3().fromArray(light(l.c));
        [0, 1].forEach(function (soft) { var m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 420, 6), mat(CURTV, CURTF, { amp: { value: amp }, row: { value: (y + .5) / cols.length }, t: T, span: SPAN, seed: { value: y * 2.4 + 1.3 }, grow: GROW, low: { value: 3.7 + (y % 4) * .5 }, col: { value: c }, soft: { value: soft } }, ADD)); m.frustumCulled = false; m.renderOrder = 2 + y; show.add(m); });
      });
      W.forEach(function (o, i) {
        var b = document.createElement('button'), w = o.w; b.type = 'button'; b.className = 'pg-name ' + w.state; b.innerHTML = '<b></b><small></small>'; b.firstChild.textContent = w.label; b.lastChild.textContent = w.sub; b.setAttribute('aria-label', w.aria);
        b.addEventListener('click', function () { opt.pick(w.key === sel ? '' : w.key); }); o.name = b; names.appendChild(b);
      });
      place();
    }
    /* the points of light, placed again whenever the window changes its shape */
    var pts = null, beams = null, ptMat = mat(PTV, PTF, { px: PX, t: T, grow: GROW, sel: SEL, on: ON }, ADD), beamMat = mat(BEAMV, BEAMF, { t: T, sel: SEL, on: ON, col: { value: new THREE.Vector3(1, .87, .62) } }, ADD); // kept: they may still be being prepared
    function place() {
      [pts, beams].forEach(function (o) { if (o) { show.remove(o); o.geometry.dispose(); } }); pts = beams = null;
      var p = [], d = [], c = [], bp = [], bu = [], bk = [], bi = [], n = W.length;
      W.forEach(function (o, i) {
        var gap = Math.min(.46, 3.6 / Math.max(1, o.w.things.length)), x = X(i); o.at = [];
        o.w.things.forEach(function (th, k) {
          var y = .42 + k * gap, z = Math.sin(i * 5.3 + k * 2.1) * .25, ex = th.kind === 'exam' || th.kind === 'past'; o.at.push([x, y, z]); p.push(x, y, z);
          d.push(ex ? 2 : th.kind === 'done' ? 0 : 1, (i * 7 + k * 3) % 11 / 11, ex ? 2.1 : 1.5, (i + .5) / n * .9); c.push.apply(c, ex ? [1, .87, .62] : th.kind === 'late' ? [1, .36, .3] : light(th.color));
          if (ex) { var j = bp.length / 3, wd = .55; bp.push(x - wd, 0, z, x + wd, 0, z, x + wd, 8.5, z, x - wd, 8.5, z); bu.push(0, 0, 1, 0, 1, 1, 0, 1); var a = th.kind === 'past' ? .3 : .95; var wk = (i + .5) / n * .9; bk.push(a, wk, a, wk, a, wk, a, wk); bi.push(j, j + 1, j + 2, j, j + 2, j + 3); }
        });
      });
      if (p.length) { var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('dat', new THREE.Float32BufferAttribute(d, 4)); g.setAttribute('col', new THREE.Float32BufferAttribute(c, 3)); pts = new THREE.Points(g, ptMat); pts.frustumCulled = false; pts.renderOrder = 20; show.add(pts); }
      if (bp.length) { var h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); h.setAttribute('uv', new THREE.Float32BufferAttribute(bu, 2)); h.setAttribute('k', new THREE.Float32BufferAttribute(bk, 2)); h.setIndex(bi); beams = new THREE.Mesh(h, beamMat); beams.renderOrder = 19; show.add(beams); }
    }
    function frame() { var i = W.findIndex(function (o) { return o.w.key === sel; }), on = i >= 0; onTo = on ? 1 : 0; if (on) SEL.value = (i + .5) / W.length * .9; var narrow = el.clientWidth < 620; pxTo = on ? X(i) + (narrow ? .9 : 0) : 0; distTo = on ? 9.2 : 17; pyTo = on ? 1.55 : 2; }
    function set(d) {
      data = d; var s = JSON.stringify(d.weeks); if (s !== sig) { sig = s; build(); }
      sel = d.sel || null; el.classList.toggle('near', !!sel);
      W.forEach(function (o) {
        var on = o.w.key === sel; o.name.setAttribute('aria-pressed', on);
        if (on && !o.tags.length) o.tags = o.w.things.map(function (th) { var t = document.createElement('span'); t.className = 'pg-tag ' + th.kind; t.innerHTML = '<b></b> <small></small>'; t.firstChild.textContent = th.title; t.lastChild.textContent = th.note; names.appendChild(t); return t; });
        if (!on && o.tags.length) { o.tags.forEach(function (t) { t.remove(); }); o.tags = []; }
      });
      frame(); if (first || opt.reduce.matches) { px = pxTo; dist = distTo; py = pyTo; ON.value = onTo; } if (first) { first = false; if (opt.reduce.matches) GROW.value = 1.2; prepare(); } wake();
    }

    /* choosing a week: anywhere above or below its place on the shore */
    var hot = -1;
    function weekAt(e) { var b = cv.getBoundingClientRect(), x = e.clientX - b.left, best = -1, far = 1e9; W.forEach(function (o, i) { var d = Math.abs((o.sx || 0) - x); if (d < far) { far = d; best = i; } }); return far < (W[1] ? Math.abs(W[1].sx - W[0].sx) * .6 : 200) ? best : -1; }
    function heat(i) { if (i === hot) return; if (W[hot]) W[hot].name.classList.remove('hot'); hot = i; if (W[i]) W[i].name.classList.add('hot'); }
    cv.addEventListener('pointermove', function (e) { if (e.pointerType === 'mouse') heat(weekAt(e)); }); cv.addEventListener('pointerleave', function () { heat(-1); });
    cv.addEventListener('click', function (e) { var i = weekAt(e), k = i < 0 ? '' : W[i].w.key; opt.pick(k === sel ? '' : k); });
    cv.addEventListener('webglcontextlost', function (e) { e.preventDefault(); if (!dead) opt.lost(); });

    function fit() {
      var w = el.clientWidth, h = el.clientHeight; if (!w || !h) return; r.setSize(w, h, false); cam.aspect = w / h; var half = Math.tan(cam.fov * Math.PI / 360);
      SPAN.value = 17 * half * w / h * (w < 620 ? .95 : .93); PX.value = h * ratio / (2 * half); RES.value.set(cv.width, cv.height); rt.setSize(Math.ceil(cv.width * .6), Math.ceil(cv.height * .6)); cam.updateProjectionMatrix(); if (W.length) place(); frame(); if (!painted) px = pxTo; wake();
    }
    var ro = new ResizeObserver(fit); ro.observe(el);
    var seen = true, io = new IntersectionObserver(function (en) { seen = en[en.length - 1].isIntersecting; setTimeout(function () { if (!dead && !el.isConnected) opt.gone(); else wake(); }, 60); }); io.observe(el);
    var raf = 0, last = 0, dead = false, slow = 0, calm = false, ready = false, v = new THREE.Vector3();
    // Everything is prepared in the background before the first picture, so opening the page does not freeze it.
    function prepare() { function go() { if (!ready) { ready = true; wake(); } } setTimeout(go, 4000); if (r.compileAsync) r.compileAsync(scene, cam).then(go, go); else go(); }
    function wake() { if (!raf && !dead) { last = 0; raf = requestAnimationFrame(loop); } }
    function put(e, x, y, on) { e.style.visibility = on ? '' : 'hidden'; if (on) e.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)'; }
    function loop(now) {
      raf = 0; if (dead || !data || !ready) return; if (!seen || document.hidden || !el.isConnected) return;
      var dt = last ? Math.min(.05, (now - last) / 1000) : 0, still = opt.reduce.matches || calm, w = el.clientWidth, h = el.clientHeight; if (!w || !h) return;
      // A slow device first draws fewer pixels; if that is not enough the lights rest and it only draws when a week is chosen.
      if (last && painted > 12 && !still) { slow = now - last > 45 ? slow + 1 : Math.max(0, slow - .5); if (slow > 18) { slow = 0; if (ratio > .8) { ratio = ratio > 1 ? 1 : .75; r.setPixelRatio(ratio); fit(); } else calm = true; } }
      last = now; painted++; if (!still) T.value += dt; if (calm) GROW.value = 1.2; GROW.value = Math.min(1.2, GROW.value + dt * .75);
      var e = still ? 1 : 1 - Math.exp(-dt * 3.4); px += (pxTo - px) * e; dist += (distTo - dist) * e; py += (pyTo - py) * e; ON.value += (onTo - ON.value) * e;
      cam.position.set(px, py, dist); cam.rotation.set(0, 0, 0); cam.setViewOffset(w, h, 0, -h * .13, w, h); cam.updateMatrixWorld();
      water.visible = false; world.scale.y = -1; world.updateMatrixWorld(); r.setRenderTarget(rt); r.render(scene, cam); r.setRenderTarget(null); water.visible = true; world.scale.y = 1; world.updateMatrixWorld(); r.render(scene, cam);
      function where(x, y, z) { v.set(x, y, z).project(cam); return { x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h }; }
      W.forEach(function (o, i) {
        var q = where(X(i), 0, 0); o.sx = q.x; put(o.name, q.x - o.name.offsetWidth / 2, h - 66, q.x > 4 && q.x < w - 4);
        o.tags.forEach(function (t, k) { var a = where(o.at[k][0], o.at[k][1], o.at[k][2]); put(t, a.x + 24, a.y - 12, Math.abs(distTo - dist) < 1.6); });
      });
      if (!still || Math.abs(pxTo - px) + Math.abs(distTo - dist) > .004) raf = requestAnimationFrame(loop);
    }
    function back() { wake(); } document.addEventListener('visibilitychange', back);
    return { el: el, set: set, stop: function () { if (dead) return; dead = true; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); document.removeEventListener('visibilitychange', back); scene.traverse(function (o) { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); if (amp) amp.dispose(); rt.dispose(); r.dispose(); el.remove(); } };
  };
})(window);

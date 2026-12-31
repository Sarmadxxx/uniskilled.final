/* Study Campus home: the living courtyard. One picture, lit and moved by a small WebGL shader
 * (clouds, leaves, fountain, windows at night). Without WebGL, or before it has loaded, quad.css shows the
 * still picture. The canvas is created once and moved into each newly drawn page, so it never restarts.
 *   LivingCampus.show(slot, 'day' | 'night', rest)   rest = draw it once and stand still (inner pages stay fast)
 *   LivingCampus.leave() */
window.LivingCampus = (function () {
  let one = null;
  return {
    show(slot, light, rest) {
      const first = !one;
      if (first) { const c = document.createElement('canvas'); c.setAttribute('aria-hidden', 'true'); one = make(c); one.canvas = c; }
      slot.append(one.canvas); one.away = false; one.rest = !!rest;
      one.set(light === 'night' ? 1 : 0, light === 'evening' ? 1 : 0, first);
    },
    leave() { if (one) { one.away = true; one.stop(); } },
    ready: () => one ? one.ready : Promise.resolve(false),
    freeze: t => one.freeze(t)
  };
  function make(canvas) {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' });
  const still = matchMedia('(prefers-reduced-motion:reduce)');
  const s = { night: 0, gold: 0, tNight: 0, tGold: 0, ok: false, raf: 0, last: 0, clock: 0 };
  const load = n => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; fetch(n).then(r => { if (!r.ok) throw Error(n); return r.blob(); }).then(b => window.createImageBitmap ? createImageBitmap(b).then(ok, () => { i.src = URL.createObjectURL(b); }) : void (i.src = URL.createObjectURL(b))).catch(no); });   // pictures are unpacked beside the page, not in its way
  const VS = 'attribute vec2 p;varying vec2 v;void main(){v=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}';
  const FS = `precision highp float;varying vec2 v;uniform sampler2D D,N,S,M,K;uniform float t,night,gold;
  float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
  float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
  vec3 sky(sampler2D s,vec2 u){                       // clouds drift: two overlapping, endlessly restarting slides
    float k=smoothstep(.185,.05,u.y),a=fract(t/46.),b=fract(t/46.+.5);vec2 d=vec2(.05,.0)*k;
    vec2 q=vec2(u.x,u.y/${(190 / 887).toFixed(5)});
    return mix(texture2D(s,q-d*(a-.5)).rgb,texture2D(s,q-d*(b-.5)).rgb,abs(a*2.-1.));}
  void main(){
    vec3 m=texture2D(M,v).rgb;vec2 u=v,px=vec2(1./1774.,1./887.);
    float gust=.45+.55*n(vec2(t*.22+v.x*2.,3.));       // leaves
    vec2 sw=vec2(sin(t*1.3+v.x*70.+v.y*30.)+n(v*90.+t*.7)*1.6-.8,cos(t*1.05+v.x*60.)*.5);
    u+=sw*px*1.7*m.g*gust;
    float f=m.b;                                       // fountain
    u+=vec2(n(vec2(v.x*500.,v.y*160.+t*7.))-.5,n(vec2(v.x*300.,v.y*220.+t*9.))-.5)*px*vec2(3.,9.)*f;
    vec2 c=(v-vec2(.5383,.519))/vec2(.031,.0115);float pool=smoothstep(1.,.75,length(c))*smoothstep(.12,.3,length(c));
    u.x+=sin(length(c)*22.-t*3.2)*px.x*1.3*pool;
    vec3 day=texture2D(D,u).rgb,nig=texture2D(N,u).rgb;
    day=mix(day,sky(S,v),m.r);nig=mix(nig,sky(K,v),m.r);
    float spark=n(vec2(v.x*900.,v.y*420.+t*14.));day+=f*(spark-.45)*.28;nig+=f*(spark-.45)*.3*vec3(1.,.85,.6);
    float shade=n(vec2(v.x*3.-t*.028,v.y*5.+2.));       // cloud shadow crossing the lawn
    float ground=smoothstep(.36,.5,v.y);day*=1.-ground*.2*smoothstep(.45,.75,shade);
    // a calmer, more photographic grade: softer greens, gentler contrast, distance haze
    float l=dot(day,vec3(.3,.59,.11));float green=clamp((day.g-max(day.r,day.b))*5.,0.,1.);
    day=mix(day,vec3(l),.10+.24*green);day.r+=green*.018;
    day=mix(day,vec3(.80,.85,.91),(1.-m.r)*.34*smoothstep(.30,.17,v.y)*smoothstep(.13,.17,v.y)*(1.-smoothstep(.0,.06,.0)));
    day=day*.95+.028;
    vec3 warm=day*vec3(1.13,.97,.76)+vec3(.045,.012,.0)*(1.-v.y);warm=mix(warm,warm*warm*(3.-2.*warm),.25);
    warm=mix(warm,mix(vec3(.98,.70,.48),day*vec3(1.05,.88,.88),.52+.3*(.18-v.y)/.18),m.r*.75);
    day=mix(day,warm,gold*.86);
    // windows come on one after another while the sky darkens
    float lit=clamp((nig.r-nig.b)*2.2-.25,0.,1.)*smoothstep(.17,.22,v.y);
    float when=h(floor(v*vec2(74.,30.)));float on=smoothstep(when*.55,when*.55+.12,night);
    float w=smoothstep(.12,1.,night);
    vec3 dusk=day*mix(vec3(1.),vec3(.40,.47,.72),smoothstep(0.,.65,night));
    vec3 col=mix(dusk,nig,w);col=mix(col,max(col,nig),lit*on);
    col*=1.+lit*night*.045*sin(t*.8+when*40.);
    col+=(h(v*887.+fract(t))-.5)*.014;
    gl_FragColor=vec4(col,1.);}`;
  function sh(type, src) { const o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); return o; }
  // The graphics driver prepares the program on its own; asking for the result too early would make the page wait for it.
  const built = p => { const x = gl.getExtension('KHR_parallel_shader_compile'), end = performance.now() + 8000; return new Promise(ok => (function ask() { if (!x || performance.now() > end || gl.isContextLost() || gl.getProgramParameter(p, x.COMPLETION_STATUS_KHR)) ok(); else setTimeout(ask, 30); })()); };
  let U;
  function draw(now) {
    const dt = Math.min(.1, (now - s.last) / 1000 || 0); s.last = now; if (!still.matches) s.clock += dt;
    const step = (a, b, r) => still.matches ? b : Math.abs(b - a) < r * dt ? b : a + Math.sign(b - a) * r * dt;
    s.night = step(s.night, s.tNight, .3); s.gold = step(s.gold, s.tGold, .5);
    gl.uniform1f(U.t, s.clock + 40); gl.uniform1f(U.night, s.night); gl.uniform1f(U.gold, s.gold); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function loop(now) { if (now - s.last > 30) draw(now); s.raf = requestAnimationFrame(loop); }
  const run = () => { cancelAnimationFrame(s.raf); s.last = performance.now(); if (!s.ok || s.away || document.hidden) return; if (still.matches || s.rest) { if (s.rest) { s.night = s.tNight; s.gold = s.tGold; } draw(s.last); } else { draw(s.last); s.raf = requestAnimationFrame(loop); } };   // draw at once: a canvas that has just been moved is black until it is drawn again
  s.set = (night, gold, now) => { s.tNight = night; s.tGold = gold; if (now) { s.night = night; s.gold = gold; } run(); };
  s.stop = () => cancelAnimationFrame(s.raf);
  s.freeze = t => { cancelAnimationFrame(s.raf); s.clock = t; s.night = s.tNight; s.gold = s.tGold; s.last = performance.now(); draw(s.last); };
  s.ready = !gl ? Promise.resolve(false) : Promise.all(['quad-day.webp', 'quad-night.webp', 'quad-sky-day.webp', 'quad-mask.webp', 'quad-sky-night.webp'].map(load)).then(async im => {
    const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(p); await built(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p) || 'shader'); gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(p, 'p'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    im.forEach((i, k) => { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, i);
      [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]].forEach(x => gl.texParameteri(gl.TEXTURE_2D, x[0], x[1]));
      gl.uniform1i(gl.getUniformLocation(p, 'DNSMK'[k]), k); });
    U = { t: gl.getUniformLocation(p, 't'), night: gl.getUniformLocation(p, 'night'), gold: gl.getUniformLocation(p, 'gold') };
    canvas.width = 1774; canvas.height = 887; gl.viewport(0, 0, 1774, 887); s.ok = true; run(); canvas.classList.add('on'); return true;
  }).catch(e => { console.warn('Living campus: showing the still picture.', e); return false; });
  document.addEventListener('visibilitychange', run); still.addEventListener('change', run);
  canvas.addEventListener('webglcontextlost', () => { s.ok = false; cancelAnimationFrame(s.raf); canvas.classList.remove('on'); });
  return s;
}
})();

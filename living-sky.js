// Living atmosphere for the tutor dashboard hero.
// One WebGL2 quad: the same pre-rendered clouds, lit for seven moments of the day, blended by the real sun height.
// Falls back to still pictures when WebGL2 is missing, data saving is on, or the GPU context is lost.
(function () {
  'use strict';
  var KEYS = ['morning', 'day', 'golden', 'sunset', 'dusk', 'night'];
  var BASE = '/media/overlook/sky/';

  /* ---------- sun height from the visitor's own clock (no location permission, no weather service) ---------- */
  function sunHeight(date, lat) {
    var start = Date.UTC(date.getFullYear(), 0, 0), day = (Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - start) / 864e5;
    var std = Math.max(new Date(date.getFullYear(), 0, 1).getTimezoneOffset(), new Date(date.getFullYear(), 6, 1).getTimezoneOffset());
    var hours = date.getHours() + date.getMinutes() / 60 + date.getSeconds() / 3600 - (std - date.getTimezoneOffset()) / 60;
    var dec = -23.44 * Math.cos(2 * Math.PI * (day + 10) / 365) * Math.PI / 180, la = lat * Math.PI / 180;
    function h(t) { return Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos((t - 12.2) * Math.PI / 12)) * 180 / Math.PI; }
    return { now: h(hours), max: h(12.2), morning: hours < 12.2 };
  }
  function stateAt(date, lat) {
    var s = sunHeight(date, lat == null ? 48 : lat), m = Math.max(s.max, 6);
    // [sun height, look]; winter days are scaled so they still reach full daylight
    var up = [[-11, 'night'], [-4.5, 'dusk'], [0.5, 'sunset'], [Math.min(7, m * 0.4), 'morning'], [Math.min(24, m * 0.8), 'day']];
    var down = [[-11, 'night'], [-4.5, 'dusk'], [0.8, 'sunset'], [Math.min(8, m * 0.45), 'golden'], [Math.min(24, m * 0.8), 'day']];
    var L = s.morning ? up : down, e = s.now;
    if (e <= L[0][0]) return { a: 'night', b: 'night', k: 0 };
    for (var i = 1; i < L.length; i++) if (e < L[i][0]) { var t = (e - L[i - 1][0]) / (L[i][0] - L[i - 1][0]); return { a: L[i - 1][1], b: L[i][1], k: t * t * (3 - 2 * t) }; }
    return { a: 'day', b: 'day', k: 0 };
  }

  // Files can be fetched early (from the page's <head>) and are then handed over to the sky, never loaded twice.
  var early = {};
  function get(url) { return fetch(url).then(function (r) { if (!r.ok) throw r.status; return r.blob(); }); }
  function warm(files) { files.forEach(function (f) { var u = BASE + f; if (!early[u]) { early[u] = get(u); early[u].catch(function () { delete early[u]; }); } }); }
  function take(url) { var p = early[url]; delete early[url]; return p ? p.catch(function () { return get(url); }) : get(url); }

  var VS = '#version 300 es\nin vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  var FS = `#version 300 es
precision highp float;
uniform sampler2D uAlpha,uA,uB,uSky,uRain,uMoon;
uniform vec2 uRes,uMoonPos;uniform vec4 uView;uniform float uDpr,uT,uK,uRa,uRb,uNight,uWet,uMoving,uCalm;uniform vec3 uRainTint;
out vec4 o;
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec2 h2(vec2 p){float n=h1(p);return vec2(n,h1(p+n*17.+3.1));}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
vec3 skyRow(float r,vec2 v){return texture(uSky,vec2(v.x,(r*32.+.5+clamp(v.y,0.,1.)*31.)/192.)).rgb;}
// stars: few, mostly faint, slightly coloured, hidden by cloud
vec3 stars(vec2 px){vec3 c=vec3(0);for(int i=0;i<3;i++){float g=i==0?23.:i==1?47.:104.;vec2 q=px/g+float(i)*7.3,id=floor(q),f=fract(q)-.5;vec2 r=h2(id+float(i)*31.);float on=step(h1(id+9.7),i==0?.30:.34);
 vec2 d=(f-(r-.5)*.8)*g;float s=i==0?.50:i==1?.62:.86;float mag=mix(.34,1.25,pow(h1(id+4.4),2.6))*(i==0?.45:i==1?.75:1.);float tw=1.-.22*uMoving*(.5+.5*sin(uT*(.7+r.x*1.6)+r.y*40.));
 c+=on*mag*tw*exp(-dot(d,d)/(s*s*1.6))*mix(vec3(1.,.86,.70),vec3(.74,.86,1.),smoothstep(.1,.5,r.y));}return c;}
vec3 scene(vec2 px,float blur){ // px in CSS pixels from the top left
 vec2 u=px/uRes;vec2 tex=vec2(uView.x+u.x*uView.z,uView.y+u.y*uView.w);
 // billowing: a slow, tiny inner movement on top of the drift
 vec2 w=tex*vec2(3072.,900.)/150.;vec2 bo=vec2(ns(w+uT*.035)-.5,ns(w.yx*1.1+11.-uT*.03)-.5)+.45*vec2(ns(w*2.6-uT*.05)-.5,ns(w*2.5+5.+uT*.05)-.5);
 tex+=uMoving*bo*vec2(9./3072.,7./900.);
 vec2 sv=vec2((300./3072.)+u.x*uView.z,tex.y);
 float a=textureLod(uAlpha,tex,blur).r*(1.-.72*smoothstep(.80,.95,tex.y));vec3 c=mix(textureLod(uA,tex,blur).rgb,textureLod(uB,tex,blur).rgb,uK);
 vec3 s=mix(skyRow(uRa,sv),skyRow(uRb,sv),uK);
 if(uNight>.001){float hz=1.-smoothstep(.45,1.,u.y);vec2 m=px-uMoonPos;float R=12.5,l=length(m);
  s+=stars(px)*uNight*hz*smoothstep(30.,110.,l)*(blur>.5?.35:1.);
  vec4 mo=texture(uMoon,m/(2.*R)+.5);float in_=step(max(abs(m.x),abs(m.y)),R);
  s=mix(s,max(s,mo.rgb),mo.a*in_*uNight*uNight*uNight);
  float glow=exp(-l/26.)*.30+exp(-l/120.)*.13;s+=vec3(.62,.78,1.)*glow*uNight*uNight;c+=vec3(.62,.78,1.)*(exp(-l/70.)*.34)*uNight*(1.-a*.35);}
 vec3 clear=mix(s,c,a);
 if(uWet<.001)return clear;
 vec2 rt=vec2(uView.x*1.25+u.x*uView.z-.06,uView.y+u.y*uView.w)+bo*vec2(.012,.02);
 vec3 r=textureLod(uRain,rt,blur).rgb*uRainTint;return mix(clear,r,smoothstep(0.,1.,uWet));}
// rain on the window: small resting beads and a few slow runners, each one a real little lens
vec3 beads(vec2 px,float t){vec3 res=vec3(0);
 for(int i=0;i<2;i++){float g=i==0?21.:43.;vec2 q=px/g+float(i)*13.7,id=floor(q),f=fract(q)-.5;vec2 r=h2(id);float life=fract(r.x+t*(.012+.01*r.y));float k=smoothstep(0.,.12,life)*(1.-smoothstep(.72,1.,life));if(h1(id+2.2)>(i==0?.42:.34))continue;
  float rad=g*(i==0?.13:.15)*(.55+.75*r.y)*k;vec2 d=(f-(r-.5)*.55)*g;d.y*=.88;d.x+=ns(px*.16+id)*1.6-.8;float l=length(d)/max(rad,.001);if(l<1.)res=vec3(d/max(rad,.001),1.-smoothstep(.78,1.,l));}
 vec2 cell=vec2(118.,330.);float col=floor(px.x/cell.x);float s=h1(vec2(col,3.));vec2 q=vec2(px.x,px.y-t*(7.+9.*s)-s*900.);vec2 id=vec2(col,floor(q.y/cell.y));vec2 r=h2(id);if(r.x<.62){float y=q.y-id.y*cell.y-cell.y*.8;float cx=(id.x+.28+.44*r.y)*cell.x+5.*sin(px.y*.033+r.x*20.)+2.*sin(px.y*.09);float R=4.2+2.6*r.y;vec2 d=vec2(px.x-cx,y);d.y*=d.y>0.?1.05:.72;float l=length(d)/R;if(l<1.)res=vec3(d/R,1.-smoothstep(.8,1.,l));
  else if(y<0.&&y>-190.){float w=R*.42*(1.+y/190.);float b=floor(px.y/9.);float yy=(fract(px.y/9.)-.5)*9.;float x=px.x-cx-(h1(vec2(b,col))-.5)*2.;float rr=w*(.35+.65*h1(vec2(b,col+5.)));float l2=length(vec2(x,yy))/max(rr,.001);if(l2<1.&&res.z<.1)res=vec3(vec2(x,yy)/max(rr,.001),(1.-smoothstep(.7,1.,l2))*(1.+y/190.));}}
 return res;}
void main(){vec2 px=vec2(gl_FragCoord.x,uRes.y*uDpr-gl_FragCoord.y)/uDpr;vec3 c;
 if(uWet>.001){c=scene(px,uWet*1.2);
  // far rain, only just visible
  float fall=0.;for(int i=0;i<2;i++){float g=i==0?5.:9.;vec2 q=vec2(px.x+px.y*.10,px.y);float cx=floor(q.x/g);float sp=520.+260.*h1(vec2(cx,float(i)));float y=(q.y-uT*uMoving*sp)/(150.+60.*float(i))+h1(vec2(cx,2.+float(i)))*9.;float on=step(.74,h1(vec2(cx,floor(y))));fall+=on*smoothstep(0.,.5,fract(y))*(1.-smoothstep(.5,.54,fract(y)))*(1.-smoothstep(.2,.5,abs(fract(q.x/g)-.5)))*.5;}
  c+=fall*.026*uWet*vec3(.85,.93,1.);
  float quiet=mix(1.,smoothstep(uCalm*.72,uCalm*1.12,px.x/uRes.x),step(.01,uCalm));
  if(quiet>.02){vec3 b=beads(px,uT*uMoving+40.);float m=b.z*uWet*quiet;if(m>.004){vec2 n=b.xy;vec3 l=scene(px-n*vec2(90.,-70.)*vec2(1.,-1.),1.5);float e=dot(n,n);l*=1.08-.42*e*smoothstep(-.6,.8,-n.y);l+=.34*smoothstep(.36,.0,length(n-vec2(-.32,-.42)))*dot(l,vec3(.33));c=mix(c,l,m*.92);}}
 }else c=scene(px,0.);
 c+=(h1(gl_FragCoord.xy+fract(uT)*61.)-.5)/170.;o=vec4(c,1.);}`;

  function mount(host, opt) {
    opt = opt || {};
    var base = opt.base || BASE, still = host.querySelector('img'), cv = document.createElement('canvas');
    cv.setAttribute('aria-hidden', 'true'); cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;opacity:0;transition:opacity .5s';
    var mq = matchMedia('(prefers-reduced-motion: reduce)'), wet = opt.rain ? 1 : 0, wetTo = wet, st = null, gl = null, dead = false;
    var api = { setRain: function (v) { wetTo = v ? 1 : 0; kick(); }, setClock: function (f) { opt.clock = f; kick(); }, refresh: function () { kick(); }, state: function () { return st; }, gl: function () { return !!gl; } };
    var clock = function () { return opt.clock ? opt.clock() : new Date(); };
    function near(s) { return s.k < 0.5 ? s.a : s.b; }
    var shown = '';
    function stillFor(s) { var n = wetTo ? 'rain' : near(s); if (n === shown) return; shown = n; if (still) still.src = base + 'still-' + n + '.webp'; }
    st = stateAt(clock(), opt.lat); stillFor(st);
    var tell = function () { if (opt.onstate) opt.onstate(st, wet); }; tell();
    function plain() { dead = true; if (cv.parentNode) cv.remove(); setInterval(function () { st = stateAt(clock(), opt.lat); stillFor(st); tell(); }, opt.poll || 3e4); }
    function kick() { if (dead) { st = stateAt(clock(), opt.lat); stillFor(st); tell(); } else need = true; }
    var need = true;
    if (navigator.connection && navigator.connection.saveData) { plain(); return api; }
    try { gl = cv.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power', preserveDrawingBuffer: !!opt.keep }); } catch (e) {}
    if (!gl) { plain(); return api; }
    function sh(t, s) { var x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; }
    var pr, U = {};
    try { pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr)); } catch (e) { console.warn('sky', e); gl = null; plain(); return api; }
    gl.useProgram(pr); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); var loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    ['uAlpha', 'uA', 'uB', 'uSky', 'uRain', 'uMoon', 'uRes', 'uMoonPos', 'uView', 'uDpr', 'uT', 'uK', 'uRa', 'uRb', 'uNight', 'uWet', 'uMoving', 'uCalm', 'uRainTint'].forEach(function (n) { U[n] = gl.getUniformLocation(pr, n); });
    ['uAlpha', 'uA', 'uB', 'uSky', 'uRain', 'uMoon'].forEach(function (n, i) { gl.uniform1i(U[n], i); });
    var tex = {}, use = 0;
    function load(name, ext, mono) {
      if (tex[name]) return tex[name];
      var e = tex[name] = { ok: false, at: 0, t: null };
      take(base + name + '.' + ext).then(function (b) { return createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); }).then(function (im) {
        if (!gl || tex[name] !== e) return; e.t = gl.createTexture(); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, e.t);
        var mip = ext === 'webp', f = mono ? gl.RED : ext === 'webp' || name === 'skies' ? gl.RGB : gl.RGBA;
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        try { gl.texImage2D(gl.TEXTURE_2D, 0, mono ? gl.R8 : f === gl.RGB ? gl.RGB8 : gl.RGBA8, f, gl.UNSIGNED_BYTE, im); } catch (x) { gl = null; plain(); return; }
        if (mip) gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, mip ? gl.MIRRORED_REPEAT : gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); e.ok = true; need = true; if (im.close) im.close();
      }).catch(function () { setTimeout(function () { if (tex[name] === e) delete tex[name]; }, 4000); }); return e;
    }
    function trim() { var L = KEYS.filter(function (k) { return tex[k] && tex[k].ok; }); if (L.length <= 3) return; L.sort(function (a, b) { return tex[a].at - tex[b].at; }); var k = L[0]; if (use - tex[k].at > 90) { gl.deleteTexture(tex[k].t); delete tex[k]; } }
    load('alpha', 'webp', true); load('skies', 'png');
    var cw = 0, ch = 0, dpr = 1;
    function size() { cw = host.clientWidth; ch = host.clientHeight; dpr = Math.min(devicePixelRatio || 1, 1.5); cv.width = Math.max(1, Math.round(cw * dpr)); cv.height = Math.max(1, Math.round(ch * dpr)); need = true; }
    host.insertBefore(cv, still ? still.nextSibling : host.firstChild); size(); new ResizeObserver(size).observe(host);
    var seen = true; new IntersectionObserver(function (x) { seen = x[0].isIntersecting; }).observe(host);
    cv.addEventListener('webglcontextlost', function (e) { e.preventDefault(); gl = null; plain(); });
    var last = 0, T = opt.start || 0, curA = null;
    function bind(i, e) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, e.t); }
    function frame(now) {
      if (!gl || dead) return; requestAnimationFrame(frame);
      var still_ = mq.matches || opt.frozen, dt = Math.min((now - last) / 1000, 0.1);
      if (document.hidden || !seen || cw < 2) { last = now; return; }
      if (now - last < (opt.fps ? 1000 / opt.fps : 30)) return; last = now;
      if (!still_) T += dt;
      st = stateAt(clock(), opt.lat); stillFor(st); use++;
      if (wet !== wetTo) { wet = still_ ? wetTo : wet + Math.sign(wetTo - wet) * Math.min(Math.abs(wetTo - wet), dt / 7); need = true; }
      var a = load(st.a, 'webp'), b = load(st.b, 'webp'), al = load('alpha', 'webp', true), sk = load('skies', 'png'), rn = wetTo || wet > 0 ? load('rain', 'webp') : null, nt = (st.a === 'night' ? 1 - st.k : 0) + (st.b === 'night' ? st.k : 0) + 0.16 * ((st.a === 'dusk' ? 1 - st.k : 0) + (st.b === 'dusk' ? st.k : 0)), mo = load('moon', 'png');
      if (a) a.at = use; if (b) b.at = use; tell();
      if (!(a && b && al && sk && mo && a.ok && b.ok && al.ok && sk.ok && mo.ok && (!rn || rn.ok))) return;
      if (still_ && !need && curA === st.a + st.k.toFixed(3)) return; need = false; curA = st.a + st.k.toFixed(3);
      gl.viewport(0, 0, cv.width, cv.height);
      // frame the 3072 x 900 panorama like object-fit: cover; narrow screens look towards the moon side
      var asp = cw / ch, h = asp > 1.4 ? Math.max(480, Math.min(900, 2240 / asp)) : Math.min(900, Math.max(660, 620 / asp)), w = h * asp, x0 = asp > 1.4 ? 300 : 1640, y0 = asp > 1.4 ? (h <= 744 ? 844 - h : 900 - h) : Math.min(230, 900 - h); if (asp > 1.4 && w < 2240) x0 += (2240 - w) * 0.72;
      var drift = (asp > 1.4 ? 270 : 420) * Math.sin(T * 2 * Math.PI / 760);
      gl.uniform2f(U.uRes, cw, ch); gl.uniform4f(U.uView, (x0 + drift) / 3072, y0 / 900, w / 3072, h / 900); gl.uniform1f(U.uDpr, dpr); gl.uniform1f(U.uT, T);
      gl.uniform2f(U.uMoonPos, (asp > 1.4 ? (2161 - x0) / w : document.documentElement.dir === 'rtl' ? 0.12 : 0.88) * cw, (asp > 1.4 ? (330 - y0) / h : 0.12) * ch);
      gl.uniform1f(U.uK, st.k); gl.uniform1f(U.uRa, KEYS.indexOf(st.a)); gl.uniform1f(U.uRb, KEYS.indexOf(st.b)); gl.uniform1f(U.uNight, nt); gl.uniform1f(U.uWet, wet); gl.uniform1f(U.uMoving, still_ ? 0 : 1); gl.uniform1f(U.uCalm, asp > 1.4 ? 0.44 : 0);
      var RT = { morning: [.93, .93, .95], day: [.95, .98, 1], golden: [.88, .84, .80], sunset: [.70, .60, .60], dusk: [.36, .33, .45], night: [.13, .18, .30] }, ra = RT[st.a], rb = RT[st.b]; gl.uniform3f(U.uRainTint, ra[0] + (rb[0] - ra[0]) * st.k, ra[1] + (rb[1] - ra[1]) * st.k, ra[2] + (rb[2] - ra[2]) * st.k);
      bind(0, al); bind(1, a); bind(2, b); bind(3, sk); bind(4, rn || a); bind(5, mo); gl.drawArrays(gl.TRIANGLES, 0, 3); cv.style.opacity = 1; host.dataset.sky = 'live'; trim();
    }
    requestAnimationFrame(frame); return api;
  }
  window.LivingSky = { mount: mount, warm: warm, stateAt: stateAt, sunHeight: sunHeight };
})();

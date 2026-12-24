/* The course shelf: hardback books drawn with three.js, only while something moves.
   A ready-made still of the same view (skills/img/shelf, made by scripts/build-shelf-stills.py) shows at once;
   the live shelf is prepared behind it and takes over. The camera and every position are the same in both.
   Shelf.paint(canvas, course, width)  a flat cover, also used where 3D is not needed
   Shelf.mount(host, courses, options) the shelf itself; returns {go, step, stop} */
window.Shelf=(()=>{
const SERIF='"Source Serif 4",Georgia,serif', SANS='Manrope,system-ui,sans-serif', RM=matchMedia('(prefers-reduced-motion:reduce)');
/* binding, cloth or paper colour, second colour, emblem, letter */
const LOOK={ai:['cloth','#1f3a5f','gold','net'],genai:['jacket','#c4512d','#f4ede0','arcs'],agents:['cloth','#24483f','gold','orbit'],hfllm:['jacket','#e3b23c','#1d2433','arcs'],hfagents:['label','#54304f','#efe6d2','orbit'],ml:['cloth','#6d2830','gold','contour'],mlcc:['jacket','#2f5f8f','#f3efe6','contour'],nvdl:['label','#4c5a34','#f0e9d8','net'],nvllm:['cloth','#2b2f36','silver','arcs'],skl:['jacket','#d9d3c4','#b4502c','contour'],ds:['cloth','#4a2f20','gold','dots'],fast:['jacket','#37415f','#e8b04a','net'],eoai:['label','#2e6670','#f2ecdd','net'],
py:['cloth','#274a78','gold','code'],git:['jacket','#b8492e','#f4ede0','branch'],sql:['label','#4a3d63','#efe8d8','dots'],web:['cloth','#1f5a58','gold','code'],sec:['jacket','#232a38','#d9b36a','rings'],owasp:['cloth','#5c1f27','silver','rings'],cs50:['label','#7c2a2a','#f1e9d9','code'],cs50p:['cloth','#3a3f33','gold','code'],fcc:['jacket','#e6e0d2','#22304f','code'],
de:['jacket','#d9a62e','#231f1a','glyph','ß'],fr:['cloth','#28436f','gold','glyph','ç'],es:['jacket','#b63f2b','#f5ecdd','glyph','ñ'],tr:['label','#1f5b66','#f1eadb','glyph','ğ'],eap:['cloth','#264539','gold','glyph','¶'],ttw:['jacket','#e4ded0','#3b3566','vault'],stat:['cloth','#22506e','silver','dots'],pm:['label','#8a4f2a','#f2ebdc','vault']};
/* printed colours, calmed down to what dyed cloth and uncoated paper look like */
const calm=(x,k,d)=>{const n=parseInt(x.slice(1),16),c=[n>>16,n>>8&255,n&255],g=c[0]*.3+c[1]*.59+c[2]*.11;return'#'+c.map(v=>Math.round((v+(g-v)*k)*d).toString(16).padStart(2,'0')).join('')};for(const k in LOOK)LOOK[k][1]=calm(LOOK[k][1],LOOK[k][0]==='jacket'?.2:.24,LOOK[k][0]==='jacket'?.93:.9);
const FOIL={gold:'#efd08e',silver:'#e4e8ec'}, lookOf=c=>LOOK[c.id]||['cloth','#2a3f63','gold','net'];
const seed=s=>{let h=2166136261;for(const x of s)h=Math.imul(h^x.charCodeAt(0),16777619);return()=>{h=Math.imul(h^h>>>15,h|1);h^=h+Math.imul(h^h>>>7,h|61);return((h^h>>>14)>>>0)/4294967296}};
const lum=h=>{const n=parseInt(h.slice(1),16);return((n>>16)*.3+(n>>8&255)*.59+(n&255)*.11)/255};
const mk=(w,h)=>{const c=document.createElement('canvas');c.width=Math.round(w);c.height=Math.round(h);return c};

/* ---- line emblems, drawn in a 100 x 100 box ---- */
const EM={
net(g,r){const L=[4,7,7,3].map((n,i)=>Array.from({length:n},(_,k)=>[8+i*28,50+(k-(n-1)/2)*(i===0||i===3?22:14)]));for(let i=0;i<3;i++)for(const a of L[i])for(const b of L[i+1]){g.globalAlpha=.22+.78*Math.pow(r(),3);g.beginPath();g.moveTo(...a);g.bezierCurveTo(a[0]+12,a[1],b[0]-12,b[1],...b);g.stroke()}g.globalAlpha=1;L.flat().forEach(p=>{g.beginPath();g.arc(p[0],p[1],2,0,7);g.fill()})},
arcs(g,r){const X=Array.from({length:15},(_,i)=>5+i*6.43);for(let i=0;i<15;i++)for(let j=i+1;j<15;j++)if(r()<.36){const R=(X[j]-X[i])/2;g.globalAlpha=.35+.65*r();g.beginPath();g.ellipse((X[i]+X[j])/2,72,R,R*1.35,0,Math.PI,0);g.stroke()}g.globalAlpha=1;X.forEach(x=>{const h=5+r()*17;g.fillRect(x-1.1,76,2.2,h)})},
orbit(g){for(let i=0;i<9;i++){g.beginPath();g.ellipse(50,50,44,15,i*Math.PI/9,0,7);g.stroke()}g.beginPath();g.arc(50,50,3.4,0,7);g.fill();for(let i=0;i<9;i+=3){const a=i*Math.PI/9;g.beginPath();g.arc(50+44*Math.cos(a),50+44*Math.sin(a),2.6,0,7);g.fill()}},
contour(g,r){const p=Array.from({length:4},()=>[20+r()*60,20+r()*60,12+r()*16,.6+r()*.7]),f=(x,y)=>p.reduce((s,q)=>s+q[3]*Math.exp(-((x-q[0])**2+(y-q[1])**2)/(2*q[2]*q[2])),0),n=50,d=100/n;for(let k=1;k<12;k++){const v=k*.115;g.globalAlpha=k%3?.55:1;g.beginPath();for(let i=0;i<n;i++)for(let j=0;j<n;j++){const x=i*d,y=j*d,c=[f(x,y),f(x+d,y),f(x+d,y+d),f(x,y+d)],P=[[x,y],[x+d,y],[x+d,y+d],[x,y+d]],e=[];for(let q=0;q<4;q++){const a=c[q],b=c[(q+1)%4];if(a<v!==b<v){const t=(v-a)/(b-a),A=P[q],B=P[(q+1)%4];e.push([A[0]+(B[0]-A[0])*t,A[1]+(B[1]-A[1])*t])}}for(let q=0;q+1<e.length;q+=2){g.moveTo(...e[q]);g.lineTo(...e[q+1])}}g.stroke()}g.globalAlpha=1},
dots(g){for(let i=0;i<19;i++){const z=(i-9)/3.4,n=Math.round(15*Math.exp(-z*z/2));for(let k=0;k<n;k++){g.beginPath();g.arc(5+i*5,86-k*5,1.65,0,7);g.fill()}}g.fillRect(2,91,96,.9)},
code(g,r){let y=8,ind=0;while(y<94){let x=6+ind*8;const n=1+Math.floor(r()*3);for(let k=0;k<n;k++){const w=6+r()*20;if(x+w>95)break;g.globalAlpha=k?.55:1;g.fillRect(x,y,w,2.5);x+=w+3.5}ind=Math.max(0,Math.min(4,ind+Math.round(r()*2.4-1.1)));y+=6.6}g.globalAlpha=1},
branch(g){const X=[22,41,60,79],k=(x,y)=>{g.beginPath();g.arc(x,y,2.5,0,7);g.fill()},c=(a,y,b,z)=>{g.beginPath();g.moveTo(a,y);g.bezierCurveTo(a,(y+z)/2,b,(y+z)/2,b,z);g.stroke()},l=(x,a,b)=>{g.beginPath();g.moveTo(x,a);g.lineTo(x,b);g.stroke()};l(22,3,97);c(22,14,41,28);l(41,28,60);c(41,60,22,76);c(41,34,60,48);l(60,48,68);c(60,68,41,84);c(41,84,22,95);c(60,50,79,62);l(79,62,97);[[22,14],[22,40],[22,76],[22,95],[41,28],[41,46],[41,60],[60,48],[60,68],[79,62],[79,80]].forEach(p=>k(...p))},
rings(g,r){for(let i=1;i<12;i++){let a=r()*7;const e=a+6.283;while(a<e-.3){const s=.5+r()*2.1;g.beginPath();g.arc(50,50,i*4,a,Math.min(a+s,e-.12));g.stroke();a+=s+.16+r()*.3}}g.beginPath();g.arc(50,50,1.8,0,7);g.fill()},
vault(g){for(let i=0;i<10;i++){const R=44-i*4.4;g.globalAlpha=1-i*.05;g.beginPath();g.moveTo(50-R,95);g.lineTo(50-R,50);g.arc(50,50,R,Math.PI,0);g.lineTo(50+R,95);g.stroke()}g.globalAlpha=1;g.fillRect(2,95,96,.9)}};
function emblem(g,c,x,y,s,col,lw){const L=lookOf(c);g.save();g.translate(x,y);g.scale(s/100,s/100);g.strokeStyle=g.fillStyle=col;g.lineWidth=lw;if(L[3]==='glyph'){g.font=`400 118px ${SERIF}`;g.textAlign='center';g.textBaseline='alphabetic';const m=g.measureText(L[4]);g.fillText(L[4],50,50+(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2)}else EM[L[3]](g,seed(c.id));g.restore()}

/* ---- type ---- */
function rows(g,t,w){const o=[];let l='';for(const x of t.split(' ')){const n=l?l+' '+x:x;if(l&&g.measureText(n).width>w){o.push(l);l=x}else l=n}o.push(l);return o}
function fit(g,t,w,max,min,n,f){let s=max,r;for(;;s-=1){g.font=f(s);r=rows(g,t,w);if((r.length<=n&&r.every(x=>g.measureText(x).width<=w))||s<=min)return[r,s]}}
const short=c=>c.p.split(',')[0].replace(' and MinnaLearn','').replace('Adrienne Watt','A. Watt'), name=c=>c.t;
/* every mark goes to the colour canvas and, where it is foil, to the surface canvas (green: roughness, blue: metal) */
function face(c,w,h,spine){
 const [bind,col,two]=lookOf(c),k=mk(w,h),g=k.getContext('2d'),o=mk(w/2,h/2),q=o.getContext('2d'),rnd=seed(c.id+(spine?'s':'f')),metal=!!FOIL[two],foil=metal?FOIL[two]:two,cloth=bind!=='jacket',both=f=>{f(g,foil);if(metal){q.save();q.scale(.5,.5);f(q,'rgb(0,84,150)');q.restore()}};
 g.fillStyle=col;g.fillRect(0,0,w,h);q.fillStyle=cloth?'rgb(0,226,0)':'rgb(0,122,0)';q.fillRect(0,0,w,h);
 /* uneven dye, fibres and rubbed edges */
 for(let i=0;i<(spine?10:26);i++){const x=rnd()*w,y=rnd()*h,R=(.15+rnd()*.4)*h*.5,m=g.createRadialGradient(x,y,0,x,y,R),v=rnd()<.5?'255,255,255':'0,0,0';m.addColorStop(0,`rgba(${v},${cloth?.035:.012})`);m.addColorStop(1,`rgba(${v},0)`);g.fillStyle=m;g.fillRect(0,0,w,h)}
 if(cloth)for(let i=0;i<w*h/260;i++){g.fillStyle=rnd()<.5?'rgba(255,255,255,.05)':'rgba(0,0,0,.06)';const f=rnd()<.5;g.fillRect(rnd()*w,rnd()*h,f?1:3+rnd()*9,f?3+rnd()*9:1)}
 const S=h/900,ink=cloth?foil:two,dark=lum(col)>.5;
 if(spine){
  const foot=(y,f0,lines)=>{const W0=w*.58;let z=Math.min(16.5*S,w*.17),r;for(;;z-=.5){g.font=`700 ${z}px ${SANS}`;r=rows(g,short(c),W0);if((r.length<=lines&&r.every(t=>g.measureText(t).width<=W0))||z<=7.5*S)break}const dr=(G,f)=>{G.font=`700 ${z}px ${SANS}`;G.textAlign='center';G.fillStyle=f;r.slice(0,lines+1).forEach((t,i)=>G.fillText(t,w/2,y+(i-(Math.min(r.length,lines+1)-1)/2)*z*1.22,W0))};f0?dr(g,f0):both(dr)};
  g.textBaseline=q.textBaseline='middle';
  const txt=(a,b,room,colr,wide)=>{let [r,s]=fit(g,name(c),room,Math.min(w*.36,44*S),15*S,1,z=>`600 ${z}px ${SERIF}`);if(s<Math.min(w*.27,29*S)){const t2=fit(g,name(c),room,Math.min(w*.29,33*S),12*S,2,z=>`600 ${z}px ${SERIF}`);if(t2[1]>s)[r,s]=t2}
   const dr=(G,f)=>{G.save();G.translate(w/2,a+(b-a)/2);G.rotate(Math.PI/2);G.font=`600 ${s}px ${SERIF}`;G.fillStyle=f;G.textAlign='center';r.forEach((x,i)=>G.fillText(x,0,(i-(r.length-1)/2)*s*1.1));G.restore()};colr?dr(g,colr):both(dr)};
  if(bind==='cloth'){both((G,f)=>{G.fillStyle=f;for(const y of [44,52,150,h/S-150,h/S-52,h/S-44])G.fillRect(0,y*S,w,(y===52||y===h/S-52?1.4:3.6)*S)});both((G,f)=>emblem(G,c,w/2-Math.min(w*.62,66*S)/2,101*S-Math.min(w*.62,66*S)/2,Math.min(w*.62,66*S),f,2.6));txt(168*S,h-168*S,h-350*S);foot(h-101*S,null,2)}
  if(bind==='label'){const a=92*S,b=h*.68;g.fillStyle='rgba(0,0,0,.28)';g.fillRect(w*.07,a+2*S,w*.88,b-a+2*S);g.fillStyle=two;g.fillRect(w*.07,a,w*.86,b-a);q.fillStyle='rgb(0,200,0)';q.fillRect(w*.035,a/2,w*.43,(b-a)/2);g.strokeStyle=col;g.lineWidth=2*S;g.strokeRect(w*.13,a+9*S,w*.74,b-a-18*S);txt(a+20*S,b-20*S,b-a-60*S,'#23262e');foot(h-104*S,two,2)}
  if(bind==='jacket'){txt(56*S,h-196*S,h-268*S,two);emblem(g,c,w/2-Math.min(w*.62,76*S)/2,h-158*S,Math.min(w*.62,76*S),two,2);foot(h-42*S,two,2)}
  /* a round back catches less light at its sides */
  const m=g.createLinearGradient(0,0,w,0);m.addColorStop(0,'rgba(0,0,0,.34)');m.addColorStop(.2,'rgba(0,0,0,0)');m.addColorStop(.8,'rgba(0,0,0,0)');m.addColorStop(1,'rgba(0,0,0,.34)');g.fillStyle=m;g.fillRect(0,0,w,h);
 }else{
  g.textBaseline=q.textBaseline='alphabetic';const M=52*S,serif=z=>`600 ${z}px ${SERIF}`;
  if(bind==='cloth'){both((G,f)=>{G.strokeStyle=f;G.lineWidth=3.4*S;G.strokeRect(34*S,34*S,w-68*S,h-68*S);G.lineWidth=1.3*S;G.strokeRect(43*S,43*S,w-86*S,h-86*S)});const [r,s]=fit(g,name(c),w-150*S,62*S,26*S,4,serif);both((G,f)=>{G.fillStyle=f;G.font=serif(s);G.textAlign='center';r.forEach((x,i)=>G.fillText(x,w/2,112*S+s*.8+i*s*1.12))});const top=112*S+r.length*s*1.12,room=h-150*S-top,E=Math.min(w-170*S,room-40*S);both((G,f)=>emblem(G,c,(w-E)/2,top+(room-E)/2+6*S,E,f,1.05));both((G,f)=>{G.fillStyle=f;G.textAlign='center';G.font=`600 ${21*S}px ${SANS}`;G.fillText(short(c),w/2,h-86*S)})}
  if(bind==='label'){const lw=w-150*S,[r,s]=fit(g,name(c),lw-64*S,48*S,22*S,4,serif),lh=r.length*s*1.14+104*S,x=(w-lw)/2,y=120*S;g.fillStyle='rgba(0,0,0,.3)';g.fillRect(x+2*S,y+3*S,lw,lh);g.fillStyle=two;g.fillRect(x,y,lw,lh);q.fillStyle='rgb(0,200,0)';q.fillRect(x/2,y/2,lw/2,lh/2);g.strokeStyle=col;g.lineWidth=2.4*S;g.strokeRect(x+11*S,y+11*S,lw-22*S,lh-22*S);g.fillStyle='#23262e';g.textAlign='center';g.font=serif(s);r.forEach((t,i)=>g.fillText(t,w/2,y+34*S+s*.86+i*s*1.14));g.font=`600 ${18*S}px ${SANS}`;g.fillStyle='#565a63';g.fillText(short(c),w/2,y+lh-30*S);const E=Math.min(w*.62,h-y-lh-130*S);g.globalAlpha=.85;emblem(g,c,(w-E)/2,y+lh+(h-y-lh-E)/2-8*S,E,two,.95);g.globalAlpha=1}
  if(bind==='jacket'){const [r,s]=fit(g,name(c),w-2*M,70*S,30*S,5,serif);g.fillStyle=two;g.textAlign='left';g.font=serif(s);r.forEach((x,i)=>g.fillText(x,M,M+s*.86+i*s*1.08));const top=M+r.length*s*1.08+20*S,E=Math.max(w*1.02,h-top-(lookOf(c)[3]==='glyph'?40:110)*S)*(lookOf(c)[3]==='glyph'?.92:1);g.save();g.beginPath();g.rect(0,top,w,h-top-(lookOf(c)[3]==='glyph'?0:96*S));g.clip();g.globalAlpha=.94;emblem(g,c,lookOf(c)[3]==='glyph'?w-E*.93:(w-E)/2+w*.1,h-E-(lookOf(c)[3]==='glyph'?0:92*S),E,two,.62);g.restore();g.fillStyle=two;g.font=`700 ${21*S}px ${SANS}`;const tw=g.measureText(short(c)).width;g.fillStyle=col;g.fillRect(M-10*S,h-M-26*S,tw+20*S,38*S);g.fillStyle=two;g.fillText(short(c),M,h-M)}
  if(cloth){g.strokeStyle='rgba(255,255,255,.09)';g.lineWidth=5*S;g.strokeRect(0,0,w,h)}
 }
 return[k,o];
}
let fonts;const ready=()=>fonts??=Promise.all([`600 20px ${SERIF}`,`400 20px ${SERIF}`,`600 20px ${SANS}`,`700 20px ${SANS}`].map(f=>document.fonts.load(f,'ßçñğ¶A'))).catch(()=>{});
const dim=c=>{const r=seed('d'+c.id),h=.9+r()*.13,t=.074+Math.min(c.h||(c.n||8)/3.2,9)/9*.085+r()*.018;return{h,w:h*(.655+r()*.045),t}};
async function paint(cv,c,w){await ready();const d=dim(c),p=Math.min(devicePixelRatio||1,2),[k]=face(c,Math.max(420,w*p),Math.max(420,w*p)*d.h/d.w);cv.width=k.width;cv.height=k.height;cv.getContext('2d').drawImage(k,0,0)}

/* ================= 3D ================= */
let warm=false,T,gl,scene,cam,vcam,rt,sun,fill,counter,back,group,weave,pages,band,state='new',ray,pool=new Map(),covers=new Map(),live=null;
const U=[],D2R=Math.PI/180,cl=(x,a,b)=>Math.min(b,Math.max(a,x));
const tex=(k,srgb=true)=>{const t=new T.CanvasTexture(k);if(srgb)t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t};
let starting;const init=()=>starting??=begin();
async function begin(){
 state='loading';
 try{const probe=mk(1,1);if(!probe.getContext('webgl2'))throw 0;T=await import(new URL('vendor/three/0.170.0/three.module.min.js',document.baseURI).href);await ready();
  gl=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});gl.debug.checkShaderErrors=false;gl.toneMapping=T.NeutralToneMapping;gl.toneMappingExposure=1;gl.shadowMap.enabled=true;gl.shadowMap.type=T.PCFSoftShadowMap;gl.shadowMap.autoUpdate=false;
  gl.domElement.setAttribute('aria-hidden','true');gl.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();state='off';live?.lost()});
  scene=new T.Scene();cam=new T.PerspectiveCamera(19,1,.5,40);vcam=cam.clone();group=new T.Group();scene.add(group);ray=new T.Raycaster();
  sun=new T.DirectionalLight('#fff1dc',2.6);sun.position.set(-2.3,3.6,3.3);sun.castShadow=true;const s=innerWidth<760?1024:1536;sun.shadow.mapSize.set(s,s);sun.shadow.radius=5;sun.shadow.bias=-.0004;sun.shadow.normalBias=.008;scene.add(sun,sun.target);
  fill=new T.DirectionalLight('#cfe0ff',.55);fill.position.set(2.2,1.3,4);scene.add(fill);
  /* cloth weave as a normal map */
  {const n=256,k=mk(n,n),g=k.getContext('2d'),d=g.createImageData(n,n),r=seed('weave'),N=32,wob=Array.from({length:N*2},()=>.7+r()*.6),H=(x,y)=>{x=(x+n)%n;y=(y+n)%n;const p=n/N,i=Math.floor(x/p),j=Math.floor(y/p),u=Math.sin((x/p-i)*Math.PI),v=Math.sin((y/p-j)*Math.PI);return(i+j)%2?u*.9*wob[i]*(.55+.45*v):v*.9*wob[N+j]*(.55+.45*u)};for(let y=0;y<n;y++)for(let x=0;x<n;x++){const a=(H(x-1,y)-H(x+1,y))*1.1,b=(H(x,y+1)-H(x,y-1))*1.1,l=Math.hypot(a,b,1),q=(y*n+x)*4;d.data[q]=127.5+127.5*a/l;d.data[q+1]=127.5-127.5*b/l;d.data[q+2]=127.5+127.5/l;d.data[q+3]=255}g.putImageData(d,0,0);weave=tex(k,false);weave.wrapS=weave.wrapT=T.RepeatWrapping}
  {const k=mk(512,64),g=k.getContext('2d'),r=seed('pages');g.fillStyle='#efe6d3';g.fillRect(0,0,512,64);for(let i=0;i<512;i++){g.fillStyle=`rgba(${r()<.5?'92,72,44':'255,252,244'},${.06+r()*.3})`;g.fillRect(i,0,1,64)}pages=tex(k);pages.wrapS=pages.wrapT=T.RepeatWrapping}
  const L=(u,srgb)=>new Promise((ok,no)=>new T.TextureLoader().load(u,t=>{t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;ok(t)},0,no));
  const wood=await L('skills/img/walnut.webp');wood.wrapS=wood.wrapT=T.MirroredRepeatWrapping;wood.repeat.set(1.25,1);
  rt=new T.WebGLRenderTarget(4,4,{type:T.HalfFloatType,samples:2});U.res={value:new T.Vector2(1,1)};U.k={value:.3};
  const m=new T.MeshStandardMaterial({map:wood,roughness:.5,metalness:0,envMapIntensity:.45,color:'#d0b9ab'});
  m.onBeforeCompile=s=>{s.uniforms.mir={value:rt.texture};s.uniforms.mres=U.res;s.uniforms.mk=U.k;s.vertexShader='varying vec3 wp;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nwp=(modelMatrix*vec4(position,1.)).xyz;');
   s.fragmentShader='uniform sampler2D mir;uniform vec2 mres;uniform float mk;varying vec3 wp;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`vec2 mu=gl_FragCoord.xy/mres;mu.y=1.-mu.y;float md=clamp((wp.z-.02)/1.1,0.,1.);float mb=.0012+.011*md;vec4 ms=vec4(0.);float mn=0.;for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++){vec2 o=vec2(float(i),float(j));float w=exp(-dot(o,o)/3.5);ms+=w*texture2D(mir,mu+o*mb*vec2(mres.y/mres.x,1.));mn+=w;}ms/=mn;outgoingLight=mix(outgoingLight,outgoingLight*.55+ms.rgb,ms.a*mk*pow(1.-md,1.4));\n#include <opaque_fragment>`)};
  counter=new T.Mesh(new T.PlaneGeometry(9,1.9),m);counter.rotation.x=-Math.PI/2;counter.position.z=.12;counter.receiveShadow=true;scene.add(counter);
  back=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({toneMapped:false,depthWrite:false}));back.position.z=-3.2;back.renderOrder=-1;scene.add(back);
  state='on';return true}catch(e){state='off';console.warn('3D shelf not available',e);return false}
}
const rooms={};
async function room(name,night){
 if(!rooms[name])rooms[name]=new Promise(ok=>new T.TextureLoader().load(`skills/img/campus-${name}-soft.webp`,t=>{t.colorSpace=T.SRGBColorSpace;const k=mk(256,128),g=k.getContext('2d');g.drawImage(t.image,0,0,256,128);const e=tex(k);
  /* the room itself lights the books, with a tall window on the left and a lamp above */
  const es=new T.Scene(),sp=new T.Mesh(new T.SphereGeometry(10,24,16),new T.MeshBasicMaterial({map:e,side:1}));sp.material.color.setScalar(night?1.5:1.05);es.add(sp);
  for(const [c,I,w,h,x,y,z] of night?[['#ffdcae',9,3,1.6,-2.5,6,4],['#9dbcff',3.2,2,6,-7,2,2],['#ffd9a8',2.4,1.5,3,6,2,4]]:[['#fff6e8',7,3.4,5,-6,3.4,4.5],['#ffffff',3.2,6,2,0,7.5,2],['#dbe9ff',2,1.6,5,6.5,2,3]]){const p=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color(c).multiplyScalar(I),side:2}));p.position.set(x,y,z);p.lookAt(0,.4,0);es.add(p)}
  const pm=new T.PMREMGenerator(gl),env=pm.fromScene(es,.02).texture;pm.dispose();ok({t,env})}));
 const r=await rooms[name];back.material.map=r.t;back.material.color.setScalar(night?1:1);back.material.needsUpdate=true;scene.environment=r.env;scene.environmentIntensity=night?.72:.82;sun.color.set(night?'#ffd7a3':'#fff0da');sun.intensity=night?2.5:2.5;fill.color.set(night?'#ffe3c0':'#e6eeff');fill.intensity=night?1.9:1.15;gl.toneMappingExposure=night?1.32:1.12;U.k.value=night?.5:.42;back.userData.a=r.t.image.width/r.t.image.height
}
/* ---- one hardback. x: thickness, y: height, z: width; the spine looks to +z ---- */
function geo(V,UV,X){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(V,3));g.setAttribute('uv',new T.Float32BufferAttribute(UV,2));g.setIndex(X);g.computeVertexNormals();return g}
function board(h,w,t){const r=.006,b=.0026,s=new T.Shape(),x=w-2*b,y=h-2*b;s.moveTo(r,0);s.lineTo(x-r,0);s.quadraticCurveTo(x,0,x,r);s.lineTo(x,y-r);s.quadraticCurveTo(x,y,x-r,y);s.lineTo(r,y);s.quadraticCurveTo(0,y,0,y-r);s.lineTo(0,r);s.quadraticCurveTo(0,0,r,0);const g=new T.ExtrudeGeometry(s,{depth:t-2*b,bevelEnabled:true,bevelThickness:b,bevelSize:b,bevelSegments:2,curveSegments:3});g.translate(b,b-h/2,b-t/2);const p=g.attributes.position,u=g.attributes.uv;for(let i=0;i<p.count;i++)u.setXY(i,p.getX(i)/w,p.getY(i)/h+.5);return g}
function book(c){
 const d=dim(c),[bind,col,two]=lookOf(c),{h,w,t}=d,cloth=bind!=='jacket',bt=.0115,sq=.0085,J=.03,B=new T.Group(),add=(p,g,m)=>{const x=new T.Mesh(g,m);x.castShadow=x.receiveShadow=true;p.add(x);return x};
 const skin=(o,rx,ry)=>{const n=weave.clone();n.repeat.set(rx,ry);n.needsUpdate=true;return new T.MeshStandardMaterial({roughness:cloth?.88:.44,metalness:0,normalMap:n,normalScale:new T.Vector2(cloth?.3:0,cloth?.3:0),...o})};
 /* spine with its two grooves */
 const z0=w/2,bulge=Math.min(.03,t*.24),P=[],R=t/2+.0022,n=18;P.push([-t/2,z0-J-.002]);P.push([-t/2+.0008,z0-J+.004]);P.push([-t/2+.0062,z0-J*.62]);P.push([-t/2+.0055,z0-J*.4]);
 for(let i=0;i<=n;i++){const a=-Math.PI/2+Math.PI*i/n;P.push([Math.sin(a)*R,z0-.008+Math.pow(Math.max(0,Math.cos(a)),.72)*bulge])}
 P.push([t/2-.0055,z0-J*.4]);P.push([t/2-.0062,z0-J*.62]);P.push([t/2-.0008,z0-J+.004]);P.push([t/2,z0-J-.002]);
 const len=[0];for(let i=1;i<P.length;i++)len.push(len[i-1]+Math.hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]));const all=len.at(-1);
 {const V=[],Q=[],X=[],m=P.length;for(let i=0;i<m;i++){V.push(P[i][0],-h/2,P[i][1],P[i][0],h/2,P[i][1]);Q.push(len[i]/all,0,len[i]/all,1);if(i<m-1){const k=i*2;X.push(k,k+2,k+1,k+1,k+2,k+3)}}
  const H=900,W=Math.max(110,H*all/h),[k,o]=face(c,W,H,true),orm=tex(o,false),sp=add(B,geo(V,Q,X),skin({map:tex(k),roughnessMap:orm,metalnessMap:orm,roughness:1,metalness:1},all*7,h*7));sp.material.side=2;
  /* turned-in cloth at head and tail */
  const E=[],EU=[],EX=[];for(const y of [h/2,-h/2]){const o0=E.length/3;P.forEach((p,i)=>{const a=P[Math.max(0,i-1)],b=P[Math.min(m-1,i+1)],l=Math.hypot(b[0]-a[0],b[1]-a[1]),nx=-(b[1]-a[1])/l,nz=(b[0]-a[0])/l,s=.006;E.push(p[0],y,p[1],p[0]-nx*s,y,p[1]-nz*s);EU.push(0,0,1,0);if(i<m-1){const k=o0+i*2;y>0?EX.push(k,k+1,k+2,k+2,k+1,k+3):EX.push(k,k+2,k+1,k+1,k+2,k+3)}})}
  const cap=add(B,geo(E,EU,EX),new T.MeshStandardMaterial({color:col,roughness:.9,side:2}));cap.castShadow=false}
 /* boards; the front one is hinged */
 const bw=w-J,bg=board(h,bw,bt),plain=skin({color:col},bw*7,h*7),rear=add(B,bg,plain);rear.rotation.y=Math.PI/2;rear.position.set(-t/2+bt/2,0,bw-w/2);
 const pv=new T.Group();pv.position.set(t/2-bt/2,0,bw-w/2);B.add(pv);const frontM=skin({color:col},bw*7,h*7),fr=add(pv,bg,frontM);fr.rotation.y=Math.PI/2;
 /* endpaper and page block, hollow at the fore-edge */
 const paper=new T.MeshStandardMaterial({color:cloth?new T.Color(col).lerp(new T.Color('#f0e7d5'),.72):'#f3ecdd',roughness:.95}),ep=add(pv,new T.PlaneGeometry(bw-.012,h-.02),paper);ep.rotation.y=-Math.PI/2;ep.position.set(-bt/2-.0004,0,-bw/2);ep.castShadow=false;
 const pt=t/2-bt,ph=h/2-sq,f=-w/2+sq,s=new T.Shape();s.moveTo(-pt,-f);s.quadraticCurveTo(0,-f-Math.min(.016,t*.1),pt,-f);s.lineTo(pt,-(z0-.02));s.quadraticCurveTo(0,-(z0-.012+bulge*.75),-pt,-(z0-.02));const pg=new T.ExtrudeGeometry(s,{depth:ph*2,bevelEnabled:false,curveSegments:10});pg.rotateX(-Math.PI/2);pg.translate(0,-ph,0);{const p=pg.attributes.position,u=pg.attributes.uv;for(let i=0;i<p.count;i++)u.setXY(i,p.getX(i)*9,p.getZ(i)*2)}
 add(B,pg,new T.MeshStandardMaterial({map:pages,roughness:.96}));
 const title=add(B,new T.PlaneGeometry(w-.05,ph*2-.004),new T.MeshStandardMaterial({color:'#f6f0e3',roughness:.96}));title.rotation.y=Math.PI/2;title.position.set(pt+.0006,0,-.006);title.castShadow=false;title.visible=false;B.userData.title=title;
 /* headbands */
 const hb=new T.CatmullRomCurve3(Array.from({length:9},(_,i)=>{const a=-1.25+2.5*i/8;return new T.Vector3(Math.sin(a)*(pt-.001),0,z0-.013+Math.cos(a)*bulge*.55)})),hm=new T.MeshStandardMaterial({color:FOIL[two]?'#c9a25a':'#d8cbb0',roughness:.8});for(const y of [ph+.002,-ph-.002]){const x=add(B,new T.TubeGeometry(hb,12,.0042,6),hm);x.position.y=y;x.castShadow=false}
 B.userData={...B.userData,c,d,pv,frontM,bind};B.traverse(x=>{x.userData.b=B});return B}
function ribbon(B){const {h,t,w}=B.userData.d,m=new T.MeshStandardMaterial({color:'#a3242e',roughness:.55,side:2}),V=[],Q=[],X=[],pts=[[h/2-.014,-.02],[h/2+.004,-.0],[h/2+.006,.04]];const c=new T.CatmullRomCurve3([new T.Vector3(0,h/2-.03,w*.3),new T.Vector3(0,h/2-.006,w*.22),new T.Vector3(.002,h/2-.0115,0),new T.Vector3(0,h/2-.0112,-w*.3),new T.Vector3(.001,h/2-.014,-w/2-.004),new T.Vector3(.004,h/2-.09,-w/2-.012),new T.Vector3(-.002,h/2-.2,-w/2-.008)]).getPoints(30);c.forEach((p,i)=>{V.push(p.x-.0075,p.y,p.z,p.x+.0075,p.y,p.z);Q.push(0,0,1,0);if(i<30){const k=i*2;X.push(k,k+1,k+2,k+2,k+1,k+3)}});const r=new T.Mesh(geo(V,Q,X),m);r.castShadow=true;r.userData.b=B;B.add(r);B.userData.rib=r}
function dress(B){const c=B.userData.c;let e=covers.get(c.id);if(!e){const {w,h}=B.userData.d,[k,o]=face(c,660,660*h/(w-.03));e=[tex(k),tex(o,false)];covers.set(c.id,e)}else covers.delete(c.id);covers.set(c.id,e);const m=B.userData.frontM;if(!m.map){m.color.set('#fff');m.map=e[0];m.roughnessMap=m.metalnessMap=e[1];m.roughness=m.metalness=1;m.needsUpdate=true;gl.initTexture?.(e[0]);gl.initTexture?.(e[1])}
 if(covers.size>11){const [id,x]=covers.entries().next().value,b=pool.get(id);covers.delete(id);if(b){const q=b.userData.frontM;q.map=q.roughnessMap=q.metalnessMap=null;q.color.set(lookOf(b.userData.c)[1]);q.roughness=.88;q.metalness=0;q.needsUpdate=true}x.forEach(t=>t.dispose())}}

/* ---- where the books stand ---- */
const VH=1.42, WIDE=6.2, gap=W=>W<760?.075:.09;
/* a long shelf starts at the left edge of the window; the window is counted in steps, so a few stills cover every width */
const start=(tot,stage)=>{const q=Math.max(2,Math.floor(stage/.4)*.4);return tot<q-.4?null:q};
const length=(list,W)=>list.reduce((a,c)=>a+dim(c).t+gap(W),0)+dim(list[0]).w*.98-dim(list[0]).t*.38+.16;
const still=(list,W,H)=>{if(W<760)return'phone';const q=start(length(list,W),VH*W/H);return q===null?'mid':'w'+Math.round(q*10)};

/* ---- the shelf in the page ---- */
function mount(host,list,o){
 let dead=false,set=false,raf=0,last=0,idx=Math.max(0,list.findIndex(c=>c.id===o.at)),goal=idx,s=idx,vs=0,W=1,H=1,stage=2,mx=0,my=0,inside=false,hov=-1,tx=0,ty=0,drag=null,opening=0,open=0,items=[],shown=-1,sel=idx;
 const night0=document.documentElement.dataset.theme==='dark',W0=host.clientWidth,H0=host.clientHeight;
 host.innerHTML=(o.still&&idx===0&&state!=='on'&&state!=='off'?`<img class="s3-still" alt="" fetchpriority="high" src="skills/img/shelf/${o.still}-${night0?'night':'day'}-${still(list,W0,H0)}.webp" onerror="this.remove()">`:'')+'<div class="s3-stage"></div><div class="s3-tip" hidden></div>';const tip=host.lastChild,st=tip.previousSibling;
 /* nothing is drawn until every book stands in place; a choice made before that is kept in goal */
 const wake=()=>{if(!raf&&!dead&&set&&state==='on')raf=requestAnimationFrame(frame)};
 const flat=()=>{host.classList.add('flat','on');st.innerHTML=list.map((c,i)=>`<button type="button" class="s3-flat" data-i="${i}" tabindex="-1"><canvas></canvas></button>`).join('');st.querySelectorAll('canvas').forEach((k,i)=>paint(k,list[i],190));st.onclick=e=>{const b=e.target.closest('[data-i]');if(b)go(+b.dataset.i)};mark()};
 const mark=()=>{if(state!=='on')st.querySelectorAll('.s3-flat').forEach((b,i)=>{b.classList.toggle('on',i===goal);if(i===goal)st.scrollTo({left:b.offsetLeft-st.clientWidth/2+b.offsetWidth/2,behavior:RM.matches?'auto':'smooth'})})};
 const tell=()=>{if(sel!==goal){const d=Math.sign(goal-sel);sel=goal;o.change(list[goal],d)}mark()};
 const go=i=>{goal=cl(i,0,list.length-1);tell();wake()}, step=d=>go(goal+d);
 function size(){if(state!=='on'||!st.clientWidth)return;W=st.clientWidth;H=st.clientHeight;const p=Math.min(devicePixelRatio||1,W<760?2:1.75);gl.setPixelRatio(p);gl.setSize(W,H,false);rt.setSize(Math.max(2,W*p*.5|0),Math.max(2,H*p*.5|0));U.res.value.set(W*p,H*p);cam.aspect=vcam.aspect=W/H;
  const vh=VH,D=vh/2/Math.tan(9.5*D2R),el=9*D2R,cy=.47;cam.position.set(0,cy+D*Math.sin(el),D*Math.cos(el));cam.lookAt(0,cy,0);cam.updateProjectionMatrix();vcam.position.set(0,-cam.position.y,cam.position.z);vcam.lookAt(0,-cy,0);vcam.updateProjectionMatrix();stage=vh*W/H;
  const a=back.userData.a||2,bw=WIDE*(D+3.3)/D*1.04;back.scale.set(bw,bw/a,1);back.position.y=-.25;back.lookAt(cam.position);
  const c=sun.shadow.camera,x=stage>4.4?3.4:stage/2+.7;c.left=-x;c.right=x;c.top=1.7;c.bottom=-1.1;c.near=1;c.far=9;c.updateProjectionMatrix();wake()}
 const hit=(x,y)=>{const r=gl.domElement.getBoundingClientRect();ray.setFromCamera(new T.Vector2((x-r.left)/r.width*2-1,1-(y-r.top)/r.height*2),cam);const h=ray.intersectObjects(items.filter(b=>b.g.visible).map(b=>b.g),true)[0];return h?items.findIndex(b=>b.g===h.object.userData.b):-1};
 const ss=x=>x*x*x*(x*(6*x-15)+10);
 function frame(now){raf=0;if(dead||state!=='on')return;if(!host.isConnected)return stop();if(document.hidden)return;
  const dt=Math.min(.034,(now-last)/1e3||.016),RMm=RM.matches,L=items.length;let busy=false;last=now;const ez=k=>RMm?1:1-Math.exp(-k*dt);
  /* position follows a critically damped spring, so it never overshoots or jerks */
  if(RMm){s=goal;vs=0}else if(drag?.on){const q=drag.to-s;vs=q/Math.max(dt,.008)*.3;s+=q*ez(26);busy=true}else{const k=drag?0:44;const n=Math.ceil(dt/.008);for(let i=0;i<n;i++){const e=dt/n;vs+=(k*(goal-s)-2*Math.sqrt(k)*vs)*e;s+=vs*e}if(Math.abs(goal-s)<4e-4&&Math.abs(vs)<4e-3){s=goal;vs=0}else busy=true}
  const ai=cl(Math.round(s),0,L-1);if(drag?.on&&ai!==goal){goal=ai;tell()}
  const h=inside&&!drag?.on&&!opening?hit(mx,my):-1;if(h!==hov){hov=h;st.style.cursor=h>=0?'pointer':'';const c=h>=0&&h!==goal?list[h]:null;tip.hidden=!c;if(c)tip.textContent=c.t}
  if(!tip.hidden){const r=host.getBoundingClientRect();tip.style.transform=`translate(${cl(mx-r.left-tip.offsetWidth/2,8,W-tip.offsetWidth-8)}px,${Math.max(6,my-r.top-52)}px)`}
  const on=hov===ai&&Math.abs(goal-s)<.2;let gx=0,gy=0;if(on){const r=st.getBoundingClientRect();gx=cl((mx-r.left-r.width/2)/(r.width*.16),-1,1)*6;gy=cl((my-r.top-r.height/2)/(r.height*.4),-1,1)*2.2}tx+=(gx-tx)*ez(6);ty+=(gy-ty)*ez(6);if(Math.abs(gx-tx)+Math.abs(gy-ty)>.02)busy=true;
  open+=(opening-open)*ez(opening?5.5:9);if(Math.abs(opening-open)>.004)busy=true;
  /* lay out: the chosen book needs room to turn */
  let x=0;const GAP=gap(W);items.forEach((b,i)=>{b.o=ss(Math.max(0,1-Math.abs(i-s)));const full=b.d.w*.98+b.d.t*.62+.16;b.x=x+(b.d.t+(full-b.d.t)*b.o)/2;x+=b.d.t+(full-b.d.t)*b.o+GAP});
  const f=Math.floor(s),A=items[f].x,N=items[Math.min(f+1,L-1)].x;let c0=A+(N-A)*ss(s-f);const tot=x,q=o.as===undefined?start(tot,stage):o.as;if(W>=760)c0=q===null?tot/2:cl(c0,Math.min(q/2-.2,tot/2),Math.max(tot-q/2+.2,tot/2));
  items.forEach((b,i)=>{const X=b.x-c0,o=b.o,g=b.g,to=hov===i&&i!==ai&&!drag?1:0;b.l+=(to-b.l)*ez(11);if(Math.abs(to-b.l)>.004)busy=true;g.visible=Math.abs(X)<stage/2+.75;if(!g.visible)return;if(Math.abs(i-goal)<2||o>.01)dress(g);
   const back0=-b.d.w/2+b.j;g.position.set(X,b.d.h/2+.0012,back0*(1-o)+(.13+open*.1)*o+b.l*.055);g.rotation.set(ty*o*D2R*.4,(b.y*(1-o)+(-66+tx-open*6)*o)*D2R,0);g.userData.pv.rotation.y=-open*62*o*D2R;g.userData.title.visible=open>.01&&o>.5});
  gl.shadowMap.needsUpdate=true;counter.visible=back.visible=false;gl.setClearColor(0,0);gl.setRenderTarget(rt);gl.clear();group.scale.y=1;gl.render(scene,vcam);gl.setRenderTarget(null);counter.visible=back.visible=true;gl.render(scene,cam);
  if(!host.classList.contains('on'))requestAnimationFrame(()=>{host.classList.add('on');const p=host.querySelector('.s3-still');if(p)setTimeout(()=>p.remove(),400)});if(busy||drag)wake()}
 function openBook(){if(opening)return;const c=list[goal];tip.hidden=true;if(RM.matches||state!=='on')return o.open(c);opening=1;wake();setTimeout(()=>{if(!dead)o.open(c)},620)}
 const dn=e=>{if(e.button)return;drag={x:e.clientX,y:e.clientY,s,to:s,on:false,id:e.pointerId,t:e.timeStamp,v:0,lx:e.clientX}},
 mv=e=>{mx=e.clientX;my=e.clientY;inside=e.pointerType==='mouse';if(drag){const d=e.clientX-drag.x;if(!drag.on&&Math.abs(d)>7){drag.on=true;try{st.setPointerCapture(drag.id)}catch{}st.classList.add('drag')}if(drag.on){const q=Math.max(1,e.timeStamp-drag.t);drag.v=.7*drag.v+.3*(e.clientX-drag.lx)/q;drag.lx=e.clientX;drag.t=e.timeStamp;const n=drag.s-d/(W<760?120:135);drag.to=n<0?n*.25:n>items.length-1?items.length-1+(n-items.length+1)*.25:n}}wake()},
 up=e=>{const d=drag;drag=null;st.classList.remove('drag');if(!d)return;if(d.on){go(Math.round(d.to-d.v*(e.timeStamp-d.t<60?1.5:0)))}else if(e.type==='pointerup'&&state==='on'){const i=hit(e.clientX,e.clientY);if(i===goal)openBook();else if(i>=0)go(i)}wake()},
 lv=()=>{inside=false;tip.hidden=true;wake()};let acc=0,wt=0;
 const wh=e=>{const d=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.shiftKey?e.deltaY:0;if(!d)return;e.preventDefault();if(e.timeStamp-wt>220)acc=0;wt=e.timeStamp;acc+=d;if(Math.abs(acc)>46){step(Math.sign(acc));acc=0}};
 const ro=new ResizeObserver(size),vis=()=>wake(),th=new MutationObserver(()=>dressRoom());
 async function dressRoom(){const n=document.documentElement.dataset.theme==='dark';await room(o.room(n),n);if(!dead){size();wake()}}
 function stop(){if(dead)return;dead=true;cancelAnimationFrame(raf);ro.disconnect();th.disconnect();document.removeEventListener('visibilitychange',vis);if(live===me)live=null}
 const me={go,step,stop,open:openBook,lost:flat,shot:()=>{frame(performance.now());return gl.domElement.toDataURL('image/webp',.82)},get at(){return goal}};live?.stop();live=me;
 (async()=>{if(!await init()){if(!dead){host.querySelector('.s3-still')?.remove();flat()}return}if(dead)return;
  /* new books are bound a few at a time, so the page never stops answering */
  let t0=performance.now();for(const c of list){if(pool.has(c.id))continue;pool.set(c.id,book(c));if(performance.now()-t0>12){await new Promise(ok=>setTimeout(ok));if(dead)return;t0=performance.now()}}
  group.clear();items=list.map((c,i)=>{let g=pool.get(c.id);if(!g){g=book(c);pool.set(c.id,g)}g.userData.title.visible=false;if(o.marked(c)&&!g.userData.rib)ribbon(g);if(g.userData.rib)g.userData.rib.visible=o.marked(c);const r=seed('j'+c.id);group.add(g);return{g,d:g.userData.d,j:-r()*.012,y:(r()-.5)*1.6,l:0,o:0,x:0}});
  await dressRoom();if(dead)return;if(items[idx])dress(items[idx].g);if(!warm){warm=true;try{await gl.compileAsync(scene,cam)}catch{}if(dead)return}set=true;st.append(gl.domElement);ro.observe(st);th.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});document.addEventListener('visibilitychange',vis);
  st.addEventListener('pointerdown',dn);st.addEventListener('pointermove',mv);st.addEventListener('pointerup',up);st.addEventListener('pointercancel',up);st.addEventListener('pointerleave',lv);st.addEventListener('wheel',wh,{passive:false});size()})();
 return me}
return{paint,mount,dim,length,start,WIDE,VH,prepare:()=>init()}
})();

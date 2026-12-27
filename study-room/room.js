/* The rooms. Tokyo and Forest pictures enlarged with 4xNomosWebPhoto_RealPLKSR by Philip Hofmann (CC BY 4.0); painted rain reduced with Restormer (MIT). Skyline: three aligned photos (day, sunset, night) and one map. Tokyo and Forest: one photo and one map each.
   Time blends the photos; weather is added only behind the glass; the room itself never moves.
   Without WebGL2, or if it fails, the photos cross-fade as plain pictures. */
(function (root) {
  const VS = '#version 300 es\nin vec2 p;out vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
  const FS = `#version 300 es
precision highp float;in vec2 v;out vec4 o;
uniform sampler2D D,S,N,M;uniform vec2 res,cam;uniform float zoom,t,cloud,grey,rain,snow,fog,lamp,move,asp;uniform vec3 w,tint,inside;uniform float ev,out_;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec2 h2(vec2 p){float n=h(p);return vec2(n,h(p+n+3.1));}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n2(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
vec3 plate(vec2 u,float b){return w.x*texture(D,u,b).rgb+w.y*texture(S,u,b).rgb+w.z*texture(N,u,b).rgb;}
// drops on the glass: still beads plus a few that run down
vec3 drops(vec2 u,float amt){
  vec2 g=vec2(9.,3.2),q=u*g*vec2(1.7,1.);float col=floor(q.x),sp=.10+.16*h(vec2(col,7.));float y=q.y-t*sp-h(vec2(col,3.))*9.;
  vec2 id=vec2(col,floor(y)),f=vec2(fract(q.x)-.5,fract(y));float on=step(1.-amt*.85,h(id+1.7));
  float wob=(h(id)-.5)*.5+sin(u.y*38.+id.x*6.)*.05;float py=.18+.1*sin(t*.7+h(id)*6.3);
  vec2 dd=(f-vec2(.5*0.+wob,py))*vec2(1.,3.4/1.7*1.)/vec2(1.,1.);float r=length(dd*vec2(1.,1.35));float head=smoothstep(.115,.03,r)*on;
  float tr=smoothstep(.05,.0,abs(f.x-wob))*smoothstep(py,py+.05,f.y)*smoothstep(1.,py+.1,f.y)*on;
  vec2 off=dd*head*vec2(-1.1,1.1);float all_=max(head,tr*.35);
  for(int j=0;j<2;j++){float J=float(j);vec2 bq=u*mix(44.,92.,J)+J*7.3,bi=floor(bq),br=h2(bi+J*31.);float life=fract(br.x*7.+t*.018*(1.+br.y));vec2 bf=fract(bq)-.5-(br-.5)*.55;
  float sz=mix(.10,.34,br.y*br.y);sz*=mix(1.,.9,J);float bead=smoothstep(sz,sz*.55,length(bf*vec2(1.+.3*br.x,.85)))*step(1.-amt*.62,h(bi+9.))*smoothstep(0.,.08,life)*smoothstep(1.,.75,life)*(1.-tr);
  off+=bf*bead*vec2(-1.3,1.3)/max(sz*3.,.3)*.5;all_=max(all_,bead);}return vec3(off,all_);}
float flakes(vec2 u,float s,float sp,float seed){vec2 q=u*s;q.y+=t*sp;q.x+=sin(t*.35+q.y*.5+seed)*.35;vec2 i=floor(q),f=fract(q)-.5,r=h2(i+seed);f-=(r-.5)*.7;return smoothstep(.13*(.5+r.x),.0,length(f))*step(.45,r.y);}
void main(){
  vec2 u=vec2(v.x,1.-v.y);u=(u-.5)*asp_()/zoom+cam;
  // the student breathes, and the writing hand moves a little
  vec2 b0=(u-vec2(.392,.665))*vec2(1.78,1.);float br=exp(-dot(b0,b0)*46.);vec2 hd=(u-vec2(.462,.652))*vec2(1.78,1.);float hw=exp(-dot(hd,hd)*2300.);
  vec2 uw=u+move*(vec2(0.,br*.00075*sin(t*1.35))+hw*vec2(.0011*sin(t*5.1)*n2(vec2(t*.8,1.)),.0007*sin(t*7.3))*step(.42,n2(vec2(t*.22,4.))));
  vec3 m=texture(M,uw).rgb;float glass=m.r,sky=m.g,dist=m.b;vec2 su=vec2(uw.x*asp,uw.y);
  vec3 dr=vec3(0.);if(rain>.01&&glass>.01)dr=drops(vec2(uw.x*1.777,uw.y),rain);
  float blur=rain*.5*(1.-dr.z)+fog*.4;vec2 ou=uw+dr.xy*.028;
  // never let a drop show the inside of the room
  if(texture(M,ou).r<.8)ou=uw;
  vec3 room=plate(uw,0.),city=plate(ou,blur*glass);float Y=dot(city,vec3(.3,.59,.11));float hz=.2755;
  // sky: moving clouds with perspective toward the horizon
  float up=max(hz-ou.y,.004);vec2 cp=vec2((ou.x-.55)*1.5/(up+.16),1.15/(up+.16));cp.x+=t*.006;float c=fbm(cp*1.15+vec2(t*.004,0.));float c2=fbm(cp*2.6-vec2(t*.009,3.));
  float cov=smoothstep(.72-cloud*.52,.98-cloud*.40,c*.78+c2*.30);
  vec3 lit=w.x*vec3(.97,.98,1.)+w.y*vec3(1.,.66,.46)+w.z*vec3(.17,.19,.27);vec3 shade=w.x*vec3(.66,.71,.78)+w.y*vec3(.47,.36,.42)+w.z*vec3(.055,.065,.115);
  vec3 cl=mix(lit,shade,smoothstep(.35,.85,c2*.6+c*.5+cloud*.18));float edge=smoothstep(0.,.05,up);
  float skyL=max(sky-.0,0.);vec3 flat_=w.x*vec3(.70,.735,.775)+w.y*vec3(.50,.45,.46)+w.z*vec3(.075,.085,.125);
  vec3 sk=mix(city,cl,cov*step(.01,cloud)*mix(.55,1.,edge));sk=mix(sk,flat_*(.92+.16*c),grey*.94);city=mix(city,sk,skyL);
  // the city loses its sun under cloud, and fades with distance in mist
  float land=1.-sky;vec3 dull=mix(vec3(Y),city,.55)*mix(vec3(.80,.84,.90),vec3(.96,.98,1.02),w.z);dull=mix(dull,vec3(dot(dull,vec3(.33)))*vec3(.95,.99,1.06),.25*(1.-w.z));city=mix(city,dull,grey*.85*land);
  vec3 mist=flat_*1.02;city=mix(city,mist,clamp(fog*(.12+1.15*dist)*land+fog*.55*sky*smoothstep(.12,0.,up),0.,.97)*(1.-.35*w.z));
  // roofs whiten in snow
  if(snow>.01){float f=smoothstep(.36,.72,Y+(n2(uw*vec2(420.,300.))-.5)*.22)*(1.-smoothstep(.0,.5,w.z)*.55);city=mix(city,vec3(.86,.90,.96)*mix(1.,.36,w.z)*mix(vec3(1.),vec3(1.,.86,.78),w.y),f*snow*.44*land);}
  // night: lit windows change now and then, traffic moves down the avenue
  float nt=clamp(w.z+w.y*.35,0.,1.);vec2 cid=floor(uw*vec2(520.,300.));float tw=h(cid);city*=1.+nt*land*smoothstep(.42,.8,Y)*(.24*sin(t*(.25+tw)+tw*40.)-.05);
  vec2 A=vec2(.6535,.548),B=vec2(.6815,.408);vec2 ab=B-A,ap=ou-A;float k=clamp(dot(ap,ab)/dot(ab,ab),0.,1.);float dl=length((ap-ab*k)*vec2(1.78,1.));float wd=mix(.0052,.0012,k);float side=sign(ab.x*ap.y-ab.y*ap.x);
  float pk=pow(k,.62)*22.+side*t*.42;float car=smoothstep(.20,.0,abs(fract(pk)-.5))*step(.35,h(vec2(floor(pk),side)));city+=(side>0.?vec3(1.,.9,.72):vec3(1.,.16,.08))*car*smoothstep(wd,wd*.25,dl)*(.06+.62*nt)*glass*(1.-fog*.6);
  if(snow>.01){float s=flakes(su,16.,.55,1.)*.9+flakes(su,30.,.8,5.)*.75+flakes(su,56.,1.1,9.)*.6+flakes(su,95.,1.3,13.)*.45;city=mix(city,vec3(.97,.98,1.)*mix(1.,.62,w.z),min(s,1.)*snow*.85);}
  if(rain>.01){vec2 rs=vec2(su.x*70.+su.y*5.,su.y*3.2+t*3.4);float st=smoothstep(.93,1.,h(floor(rs*vec2(1.,1.))))*smoothstep(.5,.0,abs(fract(rs.x)-.5))*fract(rs.y);city+=st*.05*rain*(1.-w.z*.4);city*=1.-smoothstep(.15,.6,dr.z)*smoothstep(1.,.55,dr.z)*.15;city+=smoothstep(.5,1.,dr.z)*smoothstep(.0,.35,-dr.y)*.16*(1.-.45*w.z);}
  city*=out_;
  // the room answers the weather: less sun, cooler walls, warmer lamps
  float RY=dot(room,vec3(.3,.59,.11));vec3 soft=mix(room,vec3(RY)*vec3(.93,.98,1.06),.38)*mix(.91,.95,w.z);float hi=smoothstep(.55,.95,RY);soft=mix(soft,soft*.86,hi);room=mix(room,soft,grey*(1.-w.z*.75));
  room*=1.+.020*sin(t*.11)*(1.-w.z)*(.4+cloud);
  vec2 l0=(uw-vec2(.575,.63))*vec2(1.78,1.);float pool=exp(-dot(l0,l0)*7.);vec2 l1=(uw-vec2(.125,.40))*vec2(1.78,1.);pool+=.6*exp(-dot(l1,l1)*16.);
  room*=mix(vec3(1.),vec3(1.16,1.05,.90),(lamp-.5)*1.1*(.25+pool));room*=1.+(lamp-.5)*.55*(.15+pool)*(.45+.55*w.z+.3*w.y+.35*grey);
  // steam from the cup
  vec2 sp=(uw-vec2(.537,.587))*vec2(1.78,1.);if(sp.y<0.&&sp.y>-.085){float yy=-sp.y/.085;float cx=sp.x+.009*sin(yy*7.-t*.9)*yy+.006*(n2(vec2(yy*4.-t*.5,2.))-.5);room+=move*.085*exp(-cx*cx*26000./(1.+6.*yy))*(1.-yy)*smoothstep(0.,.18,yy)*n2(vec2(yy*5.-t*.7,8.))*(1.-.35*w.z);}
  room*=inside;vec3 c3=mix(room,city,glass);c3*=tint*ev;
  vec2 q=v-.5;c3*=1.-dot(q,q)*.34;c3+=(h(gl_FragCoord.xy+fract(t))-.5)/255.*1.5;o=vec4(clamp(c3,0.,1.),1.);}`.replace('asp_()', 'vec2(min(1.,res.x/res.y/1.7778),min(1.,1.7778/(res.x/res.y)))');
  // Rooms made from one photo of a rainy night. Map: R = glass, G = water and wet floor, B = lights.
  const ONE = FS.split('void main(){')[0].replace('sampler2D D,S,N,M', 'sampler2D P,M,W').replace(/vec3 plate[^\n]*\n/, 'uniform float gain,pond;uniform vec3 glow;uniform vec2 who;\n') + `
// one sheet of falling rain: thin blurred lines, s = how many across, len = line length, sp = screen heights per second
float fall(vec2 p,float s,float len,float sp,float seed,float lean){p.x+=p.y*lean;float cx=floor(p.x*s);float r0=h(vec2(cx,seed)),r1=h(vec2(cx,seed+5.7));float k=1./(len*(3.2+4.*r1));float y=(p.y-t*sp*(.85+.3*r0))*k+r0*31.;float id=floor(y),fy=fract(y);vec2 q=h2(vec2(cx,id+seed*13.));
  float x=(fract(p.x*s)-.15-.7*q.x);float px=fwidth(p.x*s);float wd=max(.035,px*.75);float ln=len*k;return smoothstep(wd,0.,abs(x))*smoothstep(0.,ln*.75,fy)*smoothstep(ln,ln*.8,fy)*(.35+.65*q.y)*min(1.,.06/wd+.25);}
void main(){
  vec2 u=vec2(v.x,1.-v.y);u=(u-.5)*asp_()/zoom+cam;vec2 b0=(u-who)*vec2(1.78,1.);vec2 uw=u+move*vec2(0.,exp(-dot(b0,b0)*90.)*.0008*sin(t*1.3));
  vec3 m=texture(M,uw).rgb;float glass=m.r,wet=m.g;vec2 su=vec2(uw.x*asp,uw.y);
  // water moves; the wet floor only shimmers
  vec2 rp=vec2(n2(vec2(su.x*34.,uw.y*210.-t*1.1))-.5,n2(vec2(su.x*22.+9.,uw.y*150.+t*.9))-.5)*move;uw+=rp*vec2(.0050,.0034)*wet*mix(.45,1.,glass);
  vec4 wt=texture(W,vec2(v.x,1.-v.y));float drop=smoothstep(.40,.72,wt.a)*glass*step(.01,rain);vec2 nm=(wt.rg*2.-1.)*drop;
  // a drop is a small lens: it shows the scene beyond it upside down
  vec2 ou=uw-nm*vec2(.050,.095);if(texture(M,ou).r<.8)ou=uw-nm*vec2(.012,.020);if(texture(M,ou).r<.8)ou=uw;
  // a thin film of water runs down the pane and bends the lights a little
  if(rain>.01&&drop<.5&&glass>.9){vec2 fl=vec2((n2(vec2(su.x*70.,su.y*5.-t*.33))-.5)+.5*(n2(vec2(su.x*150.,su.y*11.-t*.6))-.5),0.)*.0016*rain*move;if(texture(M,uw+fl*2.).r>.9)uw+=fl;}
  vec3 room=texture(P,uw).rgb,city=mix(texture(P,uw).rgb,texture(P,ou,2.6).rgb*1.35+.006,drop);float li=texture(M,ou).b;
  // light outside: later or earlier in the day
  float Y=dot(city,vec3(.3,.59,.11));city*=1.+gain*(1.-li*.75);city=mix(city,vec3(dot(city,vec3(.3,.59,.11)))*vec3(.90,1.,1.06),clamp(gain*.16,0.,.3));city=1.-(1.-min(city,1.))*(1.-glow*(1.-li)*smoothstep(.75,.05,uw.y)*(1.-smoothstep(.1,.5,Y)*.6));
  city*=1.+li*(.10*sin(t*(.3+h(floor(uw*vec2(90.,60.))))+40.*h(floor(uw*vec2(90.,60.))))*move);
  // mist drifts between the trees or towers
  float ms=fbm(vec2(su.x*2.1-t*.018,uw.y*4.6+t*.006))*smoothstep(.05,.30,uw.y)*smoothstep(.72,.42,uw.y);city=mix(city,mix(vec3(.17,.215,.225),vec3(.13,.135,.165),1.-pond)*(1.+gain*1.5)+glow*.5,clamp(ms*fog*1.25,0.,.8)*(1.-li*.6));
  if(rain>.01){
    // rain is seen by the light behind it, so it shines near lamps and windows and disappears in the dark
    vec3 amb=texture(P,uw,5.5).rgb*(1.+gain*.8)+texture(P,uw,3.5).rgb*.35;float gust=.55+.45*n2(vec2(t*.23,3.))+.35*(n2(vec2(su.x*1.6-t*.35,t*.12))-.5);float lean=.045+.05*(n2(vec2(t*.13,8.))-.3);
    // sheets at 3, 5, 9, 16 and 30 metres: a drop falls at about 8 m/s, so distance alone sets its speed, length and width
    float a=fall(su,250.,.010,.42,1.,lean)*.30+fall(su,150.,.017,.72,4.,lean)*.42+fall(su,84.,.030,1.25,8.,lean)*.55+fall(su,46.,.052,2.1,15.,lean)*.62*smoothstep(.1,.7,rain+.2)+fall(su,24.,.088,3.5,23.,lean)*.42*smoothstep(.4,1.,rain);
    float deep=mix(1.,smoothstep(.86,.50,uw.y)*.75+.25,pond);city+=a*gust*deep*(amb*2.7+.036)*vec3(.94,1.,1.05)*(.55+.75*rain)*(1.-drop);
    // far rain hangs in moving curtains
    float cur=n2(vec2(su.x*9.+t*.10,su.y*.7-t*.55))*n2(vec2(su.x*3.-t*.05,2.));city+=cur*amb*.16*rain*smoothstep(.75,.35,uw.y);
    // rings where drops meet the pond
    if(pond>.5){float ps=mix(1.7,.8,smoothstep(.62,.76,uw.y));vec2 q=vec2(su.x*34.,uw.y*118.)*ps;for(int j=0;j<4;j++){vec2 i=floor(q+float(j)*3.7),f_=fract(q+float(j)*3.7)-.5,r=h2(i+float(j)*11.);float ck=t*(.9+.4*r.x)+r.x*7.;float k=fract(ck);float go=step(.62-.45*rain,h(i+floor(ck)*3.1+float(j)));float d=length(f_-(r-.5)*.35);float ring=smoothstep(.05,.0,abs(d-k*.42))-.6*smoothstep(.06,.0,abs(d-k*.42+.07));city+=(ring*(1.-k)*(1.-k)+smoothstep(.07,.0,d)*smoothstep(.12,.0,k)*2.2)*go*wet*glass*(amb*.75+.02);}
      // splashes on the stones and steps
      vec2 sq=vec2(su.x*150.,uw.y*120.);vec2 si=floor(sq);float sc=t*3.1+h(si)*9.;float on=step(.975-.05*rain,h(si+floor(sc)*1.7));vec2 sf=fract(sq)-.5;city+=on*smoothstep(.34,.0,length(sf*vec2(1.,1.5)))*(1.-fract(sc))*(1.-wet)*smoothstep(.60,.74,uw.y)*(amb*1.3+.02);}
    // edges of a drop are dark, its lower side gathers the light
    float e=length(nm);city*=1.-.30*smoothstep(.70,1.,e)*drop;city+=drop*(amb*.60+.010)*smoothstep(.25,.95,nm.y);city+=drop*smoothstep(.22,.0,length(nm-vec2(-.34,-.52)))*(.035+amb*.8);}
  city*=out_;
  float w_=smoothstep(.0,.22,room.r-room.b);room*=mix(1.,mix(.72,1.34,lamp),.35+.65*w_);room*=1.+wet*(1.-glass)*(gain*.28+(out_-1.)*.5);room*=mix(vec3(1.),vec3(.97,1.02,1.06)*1.10,clamp(gain*.4,0.,1.));
  vec3 c=mix(room,city,glass)*tint*ev;vec2 q=v-.5;c*=1.-dot(q,q)*.22;c+=(h(gl_FragCoord.xy+fract(t))-.5)/255.*(2.+7.*sqrt(clamp(dot(c,vec3(.33)),0.,1.)));o=vec4(clamp(c,0.,1.),1.);}`.replace('asp_()', 'vec2(min(1.,res.x/res.y/1.7778),min(1.,1.7778/(res.x/res.y)))');
  const ROOMS = {
    tokyo: { label: 'A student with headphones works at a desk in a dark timber lounge, high above Tokyo in the rain.', who: [.10, .50], near: x => 1.35 - .75 * Math.min(1, Math.max(0, (x - .1) / .7)), pond: 0, sky: ['overcast', 'rain', 'heavy'], time: { evening: { gain: .55, glow: [.13, .12, .22], lamp: .5, out: 1 }, midnight: { gain: 0, glow: [0, 0, 0], lamp: .5, out: .92 } } },
    forest: { label: 'A student works at a long wooden table beside tall windows. Outside, rain falls on a pond between giant trees.', who: [.113, .665], near: x => .7 + .65 * Math.min(1, Math.max(0, (x - .28) / .7)), pond: 1, sky: ['overcast', 'rain', 'heavy'], time: { morning: { gain: 1.35, glow: [.10, .125, .13], lamp: .42, out: 1 }, evening: { gain: .32, glow: [.02, .03, .045], lamp: .5, out: 1 }, midnight: { gain: 0, glow: [0, 0, 0], lamp: .52, out: .74 } } },
    skyline: { label: 'A student writes at a wooden desk high above a city, beside tall windows.', who: [0, 0], pond: 0 }
  };
  const WET = { overcast: { rain: 0, fog: .16 }, rain: { rain: .55, fog: .2 }, heavy: { rain: 1, fog: .45 } };
  // Six times of day from three photos, and six kinds of weather.
  const TIME = {
    sunrise: { w: [.38, .62, 0], tint: [1.05, .985, 1.03], ev: 1.07, lamp: .35 }, morning: { w: [1, 0, 0], tint: [.985, 1, 1.03], ev: 1.02, lamp: .3 }, afternoon: { w: [.94, .06, 0], tint: [1.035, 1.005, .96], ev: 1.0, lamp: .3 },
    golden: { w: [.10, .90, 0], tint: [1.03, 1, .96], ev: 1.06, lamp: .5 }, evening: { w: [0, .40, .60], tint: [.99, .985, 1.05], ev: 1.02, lamp: .6 }, midnight: { w: [0, 0, 1], tint: [.985, .99, 1.02], ev: .95, lamp: .6, out: .86 }
  };
  const SKY = {
    clear: { cloud: .0, grey: 0, rain: 0, snow: 0, fog: 0 }, partly: { cloud: .56, grey: .06, rain: 0, snow: 0, fog: .03 }, overcast: { cloud: .9, grey: .86, rain: 0, snow: 0, fog: .26 },
    rain: { cloud: .9, grey: .84, rain: .5, snow: 0, fog: .36 }, heavy: { cloud: 1, grey: 1, rain: 1, snow: 0, fog: .60 }, snow: { cloud: .9, grey: .84, rain: 0, snow: 1, fog: .42 }
  };
  const KEYS = ['cloud', 'grey', 'rain', 'snow', 'fog', 'lamp', 'ev', 'out_', 'move', 'zoom', 'gain'], VECS = ['w', 'tint', 'inside', 'glow'];

  function Room(host, opt) {
    const cv = document.createElement('canvas'); cv.setAttribute('role', 'img'); host.appendChild(cv);
    const back = document.createElement('div'); back.className = 'plain'; host.appendChild(back);
    const self = { cv, name: (opt && opt.name) || 'tokyo', time: 'midnight', sky: 'rain', low: false, still: matchMedia('(prefers-reduced-motion: reduce)').matches, ok: false, fps: 0, lampSet: null };
    const U = n => (opt && opt.base || '') + 'img/' + n + '.webp?v=3';
    let gl = null, loc = {}, cur = null, to = null, cam = { x: .5, y: .5, z: 1 }, camTo = { x: .5, y: .5, z: 1 }, clock = 0, last = 0, raf = 0, scale = 1, slow = 0, eco = 0, frames = 0, stamp = 0, ptr = [0, 0], pp = [0, 0];
    const goal = () => { const R = ROOMS[self.name]; if (R.time) { const T = R.time[self.time], k = WET[self.sky]; return { w: [0, 0, 1], tint: [1, 1, 1], inside: [1, 1, 1], glow: T.glow, gain: T.gain, cloud: 0, grey: 0, rain: k.rain, snow: 0, fog: k.fog, lamp: self.lampSet ?? T.lamp, ev: 1, out_: T.out, move: self.still ? 0 : 1, zoom: 1 }; } const T = TIME[self.time], k = SKY[self.sky]; const wet = Math.max(k.grey, 0); return { glow: [0, 0, 0], gain: 0, w: T.w.slice(), tint: T.tint.map((c, i) => c + (([.985, 1, 1.02][i]) - c) * wet * .55), inside: [1, 1, 1], cloud: k.cloud, grey: k.grey, rain: k.rain, snow: k.snow, fog: k.fog, lamp: self.lampSet ?? Math.min(1, T.lamp + wet * .15), ev: T.ev, out_: T.out || 1, move: self.still ? 0 : 1, zoom: 1 }; };
    const plain = () => { const R = ROOMS[self.name]; if (R.time) { back.innerHTML = '<img alt="' + R.label + '" src="' + U(self.name) + '" style="filter:brightness(' + (R.time[self.time].out * (1 + R.time[self.time].gain * .3)) + ')">'; return; } const T = TIME[self.time].w, n = T[2] > .5 ? 'night' : T[1] > .5 ? 'sunset' : 'day'; back.innerHTML = ['day', 'sunset', 'night'].map(x => '<img alt="" src="' + U(x) + '" style="opacity:' + (x === n ? 1 : 0) + '">').join(''); };
    function sh(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s)); return s; }
    const progs = {}, water = document.createElement('canvas'), drops = GlassRain(water); let tex = [], turn = 0, wet = 0;
    function use(kind) { let p = progs[kind]; if (!p) { p = progs[kind] = { p: gl.createProgram(), loc: {} }; gl.attachShader(p.p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p.p, sh(gl.FRAGMENT_SHADER, kind === 'one' ? ONE : FS)); gl.bindAttribLocation(p.p, 0, 'p'); gl.linkProgram(p.p); if (!gl.getProgramParameter(p.p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p.p)); for (let i = 0, n = gl.getProgramParameter(p.p, gl.ACTIVE_UNIFORMS); i < n; i++) { const q = gl.getActiveUniform(p.p, i).name; p.loc[q] = gl.getUniformLocation(p.p, q); } } return p; }
    async function load(name, my) { // pictures are fetched for the room in use only
      const one = !!ROOMS[name].time, names = one ? [name, name + '-map'] : ['day', 'sunset', 'night', 'map'], p = use(one ? 'one' : 'many');
      const im = await Promise.all(names.map(n => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(Error('picture ' + n)); i.src = U(n); }))); if (my !== turn) return false;
      tex.forEach(x => gl.deleteTexture(x)); gl.useProgram(p.p); loc = p.loc;
      tex = im.map((i, n) => { const x = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, x); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, i); gl.generateMipmap(gl.TEXTURE_2D); [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(y => gl.texParameteri(gl.TEXTURE_2D, y[0], y[1])); gl.uniform1i(loc[(one ? 'PM' : 'DSNM')[n]], n); return x; });
      if (one) { const nx = ROOMS[name].near; drops.room(im[1], nx); gl.activeTexture(gl.TEXTURE2); const x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(y => gl.texParameteri(gl.TEXTURE_2D, y[0], y[1])); tex.push(x); gl.uniform1i(loc.W, 2); gl.uniform2fv(loc.who, ROOMS[name].who); gl.uniform1f(loc.pond, ROOMS[name].pond); } self.shown = name; cv.setAttribute('aria-label', ROOMS[name].label); return true;
    }
    const flat = e => { console.warn('Room shown as pictures:', e.message); self.ok = false; cancelAnimationFrame(raf); cv.remove(); plain(); back.classList.add('on'); };
    async function start() {
      try {
        if (opt && opt.plain) throw Error('plain'); gl = cv.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' }); if (!gl) throw Error('no webgl2');
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        do { await load(self.name, ++turn); } while (self.shown !== self.name);
        self.ok = true; cur = goal(); to = goal(); size(); draw(0); new ResizeObserver(() => { size(); draw(clock); }).observe(host); document.addEventListener('visibilitychange', run); cv.addEventListener('webglcontextlost', e => { e.preventDefault(); flat(Error('context lost')); }); run();
      } catch (e) { flat(e); }
      return self;
    }
    // walk to another room: fade out, change the pictures, fade in
    self.go = async (name, p, cam3) => {
      const my = ++turn; Object.assign(self, p, { name }); if (!self.ok) { plain(); return; } host.classList.add('away'); const wait = new Promise(r => setTimeout(r, self.still ? 0 : 450));
      try { if (self.shown !== name) { await wait; if (my !== turn || !await load(name, my)) return; } cur = goal(); to = goal(); if (cam3) { const c = cam3(); camTo = { x: c[0], y: c[1], z: c[2] }; Object.assign(cam, camTo); } draw(clock); } catch (e) { flat(e); } host.classList.remove('away');
    };
    function size() { const r = host.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, self.low ? 1.25 : 2.5) * scale * (self.low ? .8 : 1), k = Math.min(1, 2880 / Math.max(r.width * d, r.height * d)); cv.width = Math.max(2, Math.round(r.width * d * k)); cv.height = Math.max(2, Math.round(r.height * d * k)); }
    function draw(t) {
      if (!self.ok) return; const a = cv.width / cv.height, vw = Math.min(1, a / 1.7778) / cam.z, vh = Math.min(1, 1.7778 / a) / cam.z, dr = self.still ? 0 : 1;
      const x = Math.min(1 - vw / 2, Math.max(vw / 2, cam.x + dr * (Math.sin(t * .05) * .0035 * (cam.z > 1.01 ? 1 : 0) + pp[0] * .006 * Math.min(1, (cam.z - 1) * 12)))), y = Math.min(1 - vh / 2, Math.max(vh / 2, cam.y + dr * pp[1] * .005 * Math.min(1, (cam.z - 1) * 12)));
      if (loc.W) { const dt = Math.min(.1, Math.max(0, t - wet)); wet = t; if (!self.still || !drops.full) drops.step(dt, cur.rain, self.low); const k = Math.min(1, (self.low ? 960 : 1920) / Math.max(cv.width, cv.height)); drops.draw(Math.round(cv.width * k), Math.round(cv.height * k), x, y, vw, vh); gl.activeTexture(gl.TEXTURE2); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, water); }
      gl.viewport(0, 0, cv.width, cv.height); gl.uniform2f(loc.res, cv.width, cv.height); gl.uniform2f(loc.cam, x, y); gl.uniform1f(loc.t, self.still ? 40 : t % 3600 + 40); gl.uniform1f(loc.asp, 1.7778); VECS.forEach(k => loc[k] && gl.uniform3fv(loc[k], cur[k]));
      KEYS.forEach(k => loc[k] && gl.uniform1f(loc[k], k === 'zoom' ? cam.z : cur[k])); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    function ease(dt) { // light and weather change over about four seconds, the camera over two
      const k = 1 - Math.exp(-dt / 1.25), c = 1 - Math.exp(-dt / .7); let moving = 0;
      VECS.forEach(n => cur[n] = cur[n].map((v, i) => { const d = to[n][i] - v; moving += Math.abs(d); return v + d * k; })); KEYS.forEach(n => { const d = to[n] - cur[n]; moving += Math.abs(d); cur[n] += d * k; });
      ['x', 'y', 'z'].forEach(n => { const d = camTo[n] - cam[n]; moving += Math.abs(d); cam[n] += d * c; }); pp = pp.map((v, i) => v + (ptr[i] - v) * k); return moving > .002;
    }
    function run() { cancelAnimationFrame(raf); last = 0; if (self.ok && !document.hidden) raf = requestAnimationFrame(loop); }
    function loop(n) {
      raf = requestAnimationFrame(loop); if (!last) { last = n; stamp = n; frames = 0; return; } const dt = (n - last) / 1000, cap = self.low ? 1 / 21 : eco > 1 ? 1 / 25 : eco ? 1 / 31 : 1 / 75; if (dt < cap) return; last = n; clock += Math.min(dt, .1);
      const mv = ease(Math.min(dt, .1)); if (self.still && !mv && !self.dirty) return; self.dirty = false; draw(clock); frames++;
      if (n - stamp > 2500) { self.fps = Math.round(frames / (n - stamp) * 1000); if (!self.low && self.fps < [40, 22, 17][eco] && !self.still) { if (++slow > 1) { slow = 0; if (eco < 2) eco++; else if (scale > .65) { scale *= .85; size(); } } } else slow = 0; frames = 0; stamp = n; }
    }
    self.set = p => { Object.assign(self, p); if (!self.ok) { plain(); return; } if (self.shown !== self.name) return; to = goal(); if (p.now) { cur = goal(); Object.assign(cam, camTo); } if ('low' in p) size(); self.dirty = true; if (p.now) draw(clock); };
    self.look = (x, y, z, now) => { camTo = { x, y, z }; if (now) { cam = { x, y, z }; draw(clock); } self.dirty = true; back.style.setProperty('--px', x * 100 + '%'); }; self.point = (x, y) => { ptr = [x, y]; };
    self.jump = (s, warm) => { cur = goal(); Object.assign(cam, camTo); if (loc.W) for (let i = 0; i < (warm || 0) * 30; i++) drops.step(1 / 30, cur.rain, self.low); clock = s; wet = s; draw(s); }; self.drops = drops; self.stop = () => cancelAnimationFrame(raf); self.start = start; return self;
  }
  root.Room = Room; Room.ROOMS = ROOMS; Room.TIME = TIME; Room.SKY = SKY;
})(window);

/* Academic Skills Center: free courses inside Study Campus (academic-skills.html).
 * Courses, paths and the German set: academic-skills-data.js. Lesson text: skills/lessons/<course>/<number>.json, cleaned when it was
 * imported (no scripts, no raw HTML). Bookshelf: academic-skills-shelf.js (three.js, with a flat fallback).
 * Progress, notes and saved courses stay in this browser, one set per account. The database is only written when a student
 * presses "Add to planner" or "Save to my Library": one row of their own in study_items, the table Study Campus uses.
 * No AI, no paid service. */
(function () {
'use strict';
const TOKEN='sb-orghkbbohnabcietidiv-auth-token', DEMO=new URLSearchParams(location.search).get('demo')==='1';
const me=(()=>{try{return JSON.parse(localStorage.getItem(TOKEN)).user||null}catch(e){return null}})();
if(!me&&!DEMO){location.replace('signin.html?redirect='+encodeURIComponent('academic-skills'+location.hash));return}
const {C,P,W,X}=window.SkillsData, M=window.SkillsMore, Shelf=window.Shelf, $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)], by=id=>C.find(c=>c.id===id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const I={search:'<circle cx="11" cy="11" r="7"/><path d="M16.5 16.5L21 21"/>',save:'<path d="M6 4h12v16l-6-4.5L6 20z"/>',say:'<path d="M4 9.5v5h3.5L12 19V5L7.500 9.500zM15.500 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>'};
const ic=n=>`<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;

const LV=['Beginner','Intermediate','Advanced'], CAT={ai:['AI and data'],code:['Programming and security'],lang:['Languages'],skill:['Academic and career skills']};
const host=u=>{try{return new URL(u).host.replace(/^www\./,'')}catch(e){return ''}};
const mode=c=>!c.here?'On the provider\'s site':c.here>=c.L.length?'All lessons here':`${c.here} of ${c.L.length} lessons here, the others on the provider's site`;

/* ---- student state ---- */
const KEY='us_skills_'+(me?me.id:'demo'), seed=()=>({enr:{},saved:[],notes:{},missed:[],cards:{},path:'engineer',look:'list'});
let S=seed();if(!DEMO)try{S={...S,...JSON.parse(localStorage.getItem(KEY)||'{}')}}catch(e){/* storage off: this visit only */}
const keep=()=>{if(!DEMO)try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){/* storage off */}};
const pct=c=>{const e=S.enr[c.id];if(!e)return 0;return c.here?Math.round(e.d.length/c.L.length*100):e.man||0}, isDone=c=>pct(c)>=100;

/* ---- one row in the student's own Study Campus ---- */
let sb=null;
async function put(row){if(DEMO||!me)throw new Error('demo');sb=sb||window.supabase.createClient(window.USK_CONFIG.url,window.USK_CONFIG.anonKey,{realtime:{params:{eventsPerSecond:0}}});
 const s=await sb.auth.getSession(),u=s.data&&s.data.session&&s.data.session.user;if(!u)throw new Error('signed out');const r=await sb.from('study_items').insert({user_id:u.id,...row});if(r.error)throw r.error}
const failed=e=>toast(e.message==='demo'?'This is the sample campus. Sign in to save to your own.':e.message==='signed out'?'You have been signed out. Sign in and try again.':'That did not save. Check your connection and try again.');

/* ---- address: #/home, #/course/ai, #/lesson/ai/2 ---- */
const NOF={q:'',cat:'',p:'',lv:'',h:'',here:false};
let V='home',A1='',A2='',F={...NOF}, pick=null, ex={i:0};
const go=(v,...a)=>'#/'+[v,...a].join('/'), parse=h=>{const x=h.replace(/^#\/?/,'').split('/');return Object.hasOwn(R,x[0])?x:['home']};
const toast=t=>{const l=$('#live');l.innerHTML=`<div class="toast">${esc(t)}</div>`;clearTimeout(toast.t);toast.t=setTimeout(()=>l.innerHTML='',4200)};

/* ---- small pieces ---- */
const cov=c=>`<div class="cov" style="--ar:${(1/(Shelf.dim(c).h/Shelf.dim(c).w)).toFixed(3)}" role="img" aria-label="Cover of ${esc(c.t)}"><canvas data-cov="${c.id}"></canvas></div>`;
/* covers are drawn one at a time, and only when they are about to be seen */
const todo=[];let drawing=false,eye=null;
async function drawCovers(){if(drawing)return;drawing=true;for(let k;(k=todo.shift());){if(!k.isConnected)continue;await Shelf.paint(k,by(k.dataset.cov),k.parentNode.clientWidth);await new Promise(ok=>setTimeout(ok))}drawing=false}
const paintCovers=()=>{if(eye)eye.disconnect();eye=new IntersectionObserver(l=>{for(const e of l)if(e.isIntersecting){eye.unobserve(e.target);todo.push(e.target)}drawCovers()},{rootMargin:'250px'});$$('canvas[data-cov]').forEach(k=>eye.observe(k))};
const tag=c=>`<span class="tag ${c.here?'full':'link'}">${c.here?'Lessons here':'External'}</span>`;
const size=c=>c.n?`${c.n} ${c.cat==='lang'||['skl','mlcc','nvdl','nvllm'].includes(c.id)?'modules':'lessons'}`:'Set by provider';
const hrs=c=>c.h?`about ${c.h<2?c.h.toFixed(1):Math.round(c.h)} h of reading`:'';
const sv=c=>`<button class="sv" data-do="save" data-id="${c.id}" aria-pressed="${S.saved.includes(c.id)}" aria-label="Save ${esc(c.t)} for later">${ic('save')}</button>`;
const bar=p=>`<div class="bar" role="progressbar" aria-valuenow="${p}" aria-valuemin="0" aria-valuemax="100" aria-label="Progress"><i style="width:${p}%"></i></div>`;
const nextUrl=c=>{const e=S.enr[c.id];if(c.id==='de')return go('practice');const n=e?e.at:0;return c.L[n]&&c.L[n].full?go('lesson',c.id,n):go('course',c.id)};
const line=c=>`<div class="ix"><a class="nm" href="${go('course',c.id)}">${esc(c.t)}<small>${esc(c.topic)}. ${esc(c.d.split('. ')[0].replace(/\.$/,''))}.</small></a><span class="o">${esc(c.p)}</span><span class="lvv">${LV[c.lv]}</span><span class="mu o">${size(c)}</span><span>${tag(c)}</span>${sv(c)}</div>`;
const search=(ph='Try "agents", "Python" or "German"')=>`<form class="find" data-do="search" role="search">${ic('search')}<input id="q" type="search" placeholder='${ph}' aria-label="Search courses" value="${esc(F.q)}" autocomplete="off"><button class="btn" style="min-height:40px">Search</button></form>`;
const hit=c=>{const q=F.q.trim().toLowerCase().split(/\s+/).filter(Boolean),t=[c.t,c.p,c.topic,c.d,c.out.join(' '),CAT[c.cat][0],c.L.map(l=>l.t).join(' ')].join(' ').toLowerCase();
  return q.every(w=>t.includes(w))&&(!F.cat||c.cat===F.cat)&&(!F.p||c.p===F.p)&&(F.lv===''||c.lv==F.lv)&&(!F.here||c.here)&&(!F.h||(c.h&&(F.h==='s'?c.h<2:F.h==='m'?c.h>=2&&c.h<=4:c.h>4)))};
const filters=()=>`<div class="fil">${[['cat','Subject',Object.entries(CAT).map(([k,v])=>[k,v[0]])],['p','Provider',[...new Set(C.map(c=>c.p))].sort().map(x=>[x,x])],['lv','Level',LV.map((x,i)=>[i,x])],['h','Reading time',[['s','Under 2 hours'],['m','2 to 4 hours'],['l','Over 4 hours']]]].map(([k,n,o])=>`<select id="f-${k}" data-f="${k}" aria-label="${n}"><option value="">${n}: any</option>${o.map(([v,t])=>`<option value="${esc(v)}"${String(F[k])===String(v)&&F[k]!==''?' selected':''}>${esc(t)}</option>`).join('')}</select>`).join('')}<label><input type="checkbox" id="f-here" data-f="here"${F.here?' checked':''}>Only courses with lessons here</label></div>`;
const cont=()=>C.filter(c=>S.enr[c.id]&&!isDone(c)).sort((a,b)=>(a.m==='link')-(b.m==='link')||pct(b)-pct(a));
const nxt=c=>c.L[S.enr[c.id]?.at]?.t||'';

/* ---- 3D shelf ---- */
let SH=null,shList=[];
function shelf(list,label){ if(!list.length)return `<div class="gls"><h2>No course matches</h2><p>Remove a filter, or search for a broader word.</p></div>`;
  const c=list.find(x=>x.id===pick)||list[0]; pick=c.id; shList=list;
  if(S.look==='list')return `<div class="case" id="case"><ul class="blist" aria-label="${esc(label)}">${list.map((b,i)=>`<li>${V==='path'?`<span class="bn">${i+1}</span>`:''}<a class="bc" href="${go('course',b.id)}" tabindex="-1" aria-hidden="true">${cov(b)}</a><div class="bt"><a href="${go('course',b.id)}">${esc(b.t)}</a><p>${esc(b.d)}</p><small>${esc(b.p)}, ${LV[b.lv].toLowerCase()}, ${size(b).toLowerCase()}. ${mode(b)}.</small>${S.enr[b.id]?`<span class="bp">${bar(pct(b))}<b>${pct(b)}% done</b></span>`:''}</div><div class="ba"><a class="btn${S.enr[b.id]?'':' two'}" href="${S.enr[b.id]?nextUrl(b):go('course',b.id)}" aria-label="${S.enr[b.id]?'Continue':'Open'} ${esc(b.t)}">${S.enr[b.id]?'Continue':'Open'}</a>${sv(b)}</div></li>`).join('')}</ul></div>`;
  return `<div class="case" id="case"><div class="s3box" id="s3box" role="listbox" tabindex="0" aria-label="${esc(label)}. Use the left and right arrow keys, Enter opens the course." aria-activedescendant="o-${c.id}">${list.map(b=>`<span class="sr" role="option" id="o-${b.id}" aria-selected="${b===c}">${esc(b.t)}, ${esc(b.p)}</span>`).join('')}<div class="s3" id="s3" aria-hidden="true"></div></div>
  <div class="plate"><div class="nav3"><button class="ar" data-do="prev" aria-label="Previous book"><svg viewBox="0 0 24 24" class="i"><path d="M15 5l-7 7 7 7"/></svg></button><span id="cnt3"></span><button class="ar" data-do="next" aria-label="Next book"><svg viewBox="0 0 24 24" class="i"><path d="M9 5l7 7-7 7"/></svg></button></div><div id="plate" class="pin">${plate(c)}</div></div></div>`}
const count=()=>{const i=shList.findIndex(c=>c.id===pick);$('#cnt3').textContent=`${i+1} of ${shList.length}`;$('[data-do=prev]').disabled=i<1;$('[data-do=next]').disabled=i>=shList.length-1};
function mountShelf(){SH?.stop();SH=null;const h=$('#s3');if(!h)return;count();
  SH=Shelf.mount(h,shList,{at:pick,marked:c=>!!S.enr[c.id],room:n=>n?'night':'day',still:V==='path'?'path-'+(P.find(x=>x.id===A1)||P[0]).id:V==='mine'?'':V,
   change(c,d){pick=c.id;const b=$('#s3box');b.setAttribute('aria-activedescendant','o-'+c.id);$$('#s3box [role=option]').forEach(o=>o.setAttribute('aria-selected',o.id==='o-'+c.id));const p=$('#plate');p.innerHTML=plate(c);count();if(!matchMedia('(prefers-reduced-motion:reduce)').matches)p.animate([{opacity:0,transform:`translateX(${d*14}px)`},{opacity:1,transform:'none'}],{duration:340,easing:'cubic-bezier(.2,.8,.2,1)'})},
   open(c){location.hash=(S.enr[c.id]?nextUrl(c):go('course',c.id)).slice(1)}})}
const plate=c=>`<div><h2>${esc(c.t)}</h2><p>${esc(c.d)}</p><p class="fx">${esc(c.p)}, ${LV[c.lv].toLowerCase()}, ${size(c).toLowerCase()}. ${mode(c)}.</p></div><div class="row"><a class="btn" href="${S.enr[c.id]?nextUrl(c):go('course',c.id)}">${S.enr[c.id]?'Continue':'Open course'}</a><button class="btn two" data-do="save" data-id="${c.id}" data-t="1">${S.saved.includes(c.id)?'Saved':'Save'}</button></div>`;
const views=()=>`<div class="vsw"><div role="group" aria-label="Show courses as">${[['list','List','<path d="M4 6h16M4 12h16M4 18h16"/>'],['shelf','Shelf','<path d="M5 4v16M9.500 4v16M14 5l4.500 14.500M3 20h18"/>']].map(([v,t,d])=>`<button data-do="view" data-v="${v}" aria-pressed="${S.look===v}"><svg viewBox="0 0 24 24" class="i" aria-hidden="true">${d}</svg>${t}</button>`).join('')}</div></div>`;
const TABS=[['home','Explore'],['tech','AI and technology'],['lang','Languages'],['skills','Academic skills'],['paths','Learning paths'],['labs','Visual labs'],['free','Courses and certificates'],['mine','My learning']];
const tabs=v=>`<nav class="tabs" aria-label="Academic Skills Center">${TABS.map(([k,t])=>`<a href="${go(k)}"${(k===v||(k==='paths'&&V==='path'))?' aria-current="page"':''}>${t}</a>`).join('')}</nav>`;

/* ---- pages ---- */
const head=(t,d)=>`<div class="hh"><h1 tabindex="-1">${t}</h1>${d?`<p>${d}</p>`:''}</div>`;
const bar2=(v,n)=>`<div class="tv">${tabs(v)}${n?views():''}</div>`;
const hall=(v,t,d,l,below)=>head(t,d)+bar2(v,l.length)+shelf(l,t)+below;
const R={
home(){return hall('home','The library is open.','Pick a course. Every one is free, and your notes and progress are kept for you.',C.filter(c=>c.cat==='ai'),`<div class="g2"><section class="gls"><h2>Continue</h2><ul class="list">${cont().slice(0,2).map(c=>`<li><div><b>${esc(c.t)}</b><br><span class="mu">${esc(c.here?nxt(c):'On the provider\'s site')}</span></div><a class="btn two" href="${nextUrl(c)}">Continue</a></li>`).join('')||'<li>Nothing started yet. Pick a course above.</li>'}</ul></section><section class="gls"><h2>Reading lists for a goal</h2><ul class="list">${P.slice(0,3).map(p=>`<li><div><b>${esc(p.t)}</b><br><span class="mu">${p.steps.length} steps</span></div><a class="btn two" href="${go('path',p.id)}">See the list</a></li>`).join('')}</ul></section></div><section class="gls"><h2>Learn by looking and trying</h2><ul class="list"><li><div><b>Visual labs</b><br><span class="mu">${M.labs.length} interactive tools, from neural networks to pendulums</span></div><a class="btn two" href="${go('labs')}">Open the labs</a></li><li><div><b>Free courses and certificates</b><br><span class="mu">${M.free.filter(c=>c.proof!=='none').length} courses that end with a certificate, badge or statement</span></div><a class="btn two" href="${go('free')}">See the courses</a></li></ul></section>`)},
tech(){const l=C.filter(c=>c.cat==='ai'||c.cat==='code');return hall('tech','AI and technology',`${l.length} courses, from a first Python script to running agents safely.`,l,'')},
lang(){return hall('lang','Languages','Five university courses, plus a German practice set that remembers what you forget.',C.filter(c=>c.cat==='lang'),`<section class="gls"><h2>German practice, first set</h2><p>Flashcards, gap filling, word order, listening and reading. ${due()} of ${W.length} words are due today.</p><div class="row" style="margin-top:14px"><a class="btn" href="${go('practice')}">Practise for 10 minutes</a><a class="btn two" href="find-tutors.html?q=German">Speak with a tutor</a></div></section><div class="gls"><p class="mu" style="max-width:46em">We show a CEFR level only when the course's own authors state one. We found none for these five, so they carry the author's wording instead.</p></div>`)},
skills(){return hall('skills','Academic skills','For the thesis, the statistics exam and the group project.',C.filter(c=>c.cat==='skill'||c.id==='eap'),'')},
find(){return `<div class="pg"><h1 class="h2" style="font-size:38px;margin:6px 0 16px" tabindex="-1">Find a course</h1>${search()}${filters()}<p id="cnt" class="mu" style="margin:10px 0" role="status"></p><div id="res"></div></div>`},
course(){const c=by(A1)||C[0],e=S.enr[c.id],p=pct(c),ps=P.filter(x=>x.steps.some(s=>s.c===c.id));let m='';
 const act=e?(c.here&&nextUrl(c)!==go('course',c.id)?`<a class="btn" href="${nextUrl(c)}">Continue</a>`:`<a class="btn" href="${esc(c.here&&c.L[e.at]?c.L[e.at].u:c.url)}" target="_blank" rel="noopener">${c.here?'Continue on':'Open on'} ${esc(host(c.here&&c.L[e.at]?c.L[e.at].u:c.url))}</a>`):`<button class="btn" data-do="enroll" data-id="${c.id}">${c.here?'Start for free':'Add and track it here'}</button>`;
 const list=c.here?`<h2>What is inside</h2><p class="mu">${size(c)}, ${hrs(c)}. ${mode(c)}.</p><ul class="out">${c.L.map((l,i)=>{const hd=l.m&&l.m!==m?`<li class="md">${esc((m=l.m).replace(/🤗 ?/g,''))}</li>`:'',d=!!e&&e.d.includes(i),b=`<span class="n">${i+1}</span><span>${esc(l.t)}</span><small>${l.w?l.w+' min':''}${l.full?'':', '+esc(host(l.u))}</small>`;
  return hd+`<li class="${d?'dn ':''}x">${l.full?`<a href="${go('lesson',c.id,i)}">${b}</a>`:`<a href="${esc(l.u)}" target="_blank" rel="noopener">${b}</a>`}${e&&!l.full?`<button class="mk" data-do="mark" data-id="${c.id}" data-n="${i}" aria-pressed="${d}" aria-label="Lesson ${i+1} done">${d?'Done':'Mark done'}</button>`:''}</li>`}).join('')}</ul>`
  :`<h2>How this works</h2><p style="max-width:42em">You study on ${esc(host(c.url))}, under the provider's own terms. Add the course here to put it in your plan and record how far you are. Any certificate comes from the provider.</p>${c.L.length?`<h2>What is inside</h2><ul class="ticks">${c.L.map(l=>`<li>${esc(l.t)}</li>`).join('')}</ul>`:''}`;
 return `<div class="pg"><div class="cd"><div><span class="row">${tag(c)}<span class="mu">${esc(c.p)}</span></span><h1 tabindex="-1">${esc(c.t)}</h1><p class="d">${esc(c.d)}</p><h2>You will learn to</h2><ul class="ticks">${c.out.map(o=>`<li>${esc(o)}</li>`).join('')}</ul><h2>Before you start</h2><p>${c.pre.map(esc).join('. ')}.</p>${list}
 ${ps.length?`<h2>Part of these paths</h2><div class="row">${ps.slice(0,5).map(x=>`<a class="btn two" href="${go('path',x.id)}">${esc(x.t)}</a>`).join('')}</div>`:''}</div>
 <aside>${cov(c)}${act}<button class="btn two" data-do="planner" data-id="${c.id}">Add to planner</button><button class="btn two" data-do="save" data-id="${c.id}" data-t="1">${S.saved.includes(c.id)?'Saved':'Save for later'}</button><a class="btn two" data-t="1" href="find-tutors.html?q=${encodeURIComponent(c.topic)}">Find a tutor</a>
 ${e?`<p style="margin:12px 0 8px;font-weight:700">${p}% done</p>${bar(p)}${c.here?'':`<label style="display:block;margin-top:12px;font-weight:650">I am this far<input type="range" id="man" data-id="${c.id}" min="0" max="100" step="5" value="${p}" style="width:100%;height:44px"></label>`}`:''}
 <div class="src" style="margin-top:18px"><h3>${c.here?'Source and licence':'Source'}</h3><p>${esc(c.t)} by ${esc(c.p)}.</p>${c.here?`<p>Licence: ${esc(c.lic)}. Version ${esc(c.commit)}, ${esc(c.date)}. <a href="skills/notices.txt">Licence notices</a></p>`:''}<p><a href="${esc(c.url)}" target="_blank" rel="noopener">Open the original</a></p><p class="mu">UniSkilled is not a partner of ${esc(c.p.split(',')[0])}.</p></div></aside></div></div>`},
lesson(){const c=by(A1),n=+A2||0,l=c&&c.L[n];if(!l||!l.full){location.replace(go('course',c?c.id:'ai'));return ''}const e=S.enr[c.id]||(S.enr[c.id]={d:[],at:n});e.at=n;keep();
 const lo=Math.max(0,Math.min(n-3,c.L.length-9)),near=c.L.map((x,i)=>[x,i]).slice(lo,lo+9);
 const toc=`<nav class="toc" aria-label="Lessons"><h3 style="padding:8px"><a style="display:inline;padding:0" href="${go('course',c.id)}">${esc(c.t)}</a></h3>${near.map(([x,i])=>`<a class="${e.d.includes(i)?'dn':''}" ${x.full?`href="${go('lesson',c.id,i)}"`:`href="${esc(x.u)}" target="_blank" rel="noopener"`}${i===n?' aria-current="page"':''}><i></i><span>${esc(x.t)}</span></a>`).join('')}</nav>`;
 return `<div class="pg"><div class="ls">${toc}<main><p class="mu">${esc(c.t)}, lesson ${n+1} of ${c.L.length}${l.w?`. About ${l.w} minutes to read`:''}</p><h1 tabindex="-1">${esc(l.t)}</h1><article class="txt" id="txt"><p class="mu">Loading the lesson</p></article><section id="quiz"></section>
 <div class="foot">${n?`<a class="btn two" href="${go('lesson',c.id,n-1)}">Previous</a>`:''}<button class="btn" data-do="finish" data-id="${c.id}" data-n="${n}">${e.d.includes(n)?'Finished. Go on':'Mark as finished'}</button></div>
 <div class="src"><h3>Source</h3><p>"${esc(l.t)}" from ${esc(c.t)} by ${esc(c.p)}, <a href="${esc(l.u)}" target="_blank" rel="noopener">original lesson</a>. Licence: ${esc(c.lic)}. Version ${esc(c.commit)}, ${esc(c.date)}.</p><p><a href="skills/notices.txt">Licence notices</a>. Changes: layout adapted to UniSkilled, videos and some pictures linked instead of copied${l.fix?', two code errors corrected':''}.</p></div></main>
 <aside class="side"><h3>My notes</h3><textarea id="note" data-k="${c.id}-${n}" maxlength="15000" aria-label="My notes for this lesson" placeholder="Notes for this lesson">${esc(S.notes[c.id+'-'+n]||'')}</textarea><p class="mu" id="nst" style="font-size:14px">${DEMO?'Sample campus: notes are not kept':'Kept in this browser as you type'}</p><button class="btn two" data-do="tolib" data-id="${c.id}" data-n="${n}">Save to my Library</button><button class="btn two" data-do="planner" data-id="${c.id}">Plan the next session</button><a class="btn two" href="find-tutors.html?q=${encodeURIComponent(c.topic)}">Stuck? Find a tutor</a></aside></div></div>`},
practice(){return `<div class="pg"><div class="pr" id="pr"></div></div>`},
paths(){return head('Learning paths','What to learn, in which order, and why. A path is study advice. It is not a qualification and does not promise a job.')+bar2('paths',0)+`<div class="pg"><div class="pths">${P.map(p=>`<a href="${go('path',p.id)}"><b>${esc(p.t)}</b><span class="mu">${p.steps.length} steps</span><small>${esc(p.d)}</small></a>`).join('')}</div></div>`},
path(){const p=P.find(x=>x.id===A1)||P[0];if(S.path!==p.id){S.path=p.id;keep()}if(!p.steps.some(s=>s.c&&s.c===pick))pick=(p.steps.find(s=>s.c)||{}).c;
 const at=p.steps.findIndex(s=>!(s.c&&isDone(by(s.c)))),steps=`<ol class="steps">${p.steps.map((s,i)=>{const c=s.c&&by(s.c),dn=c&&isDone(c);return `<li class="${dn?'dn':i===at?'at':''}"><span class="no">${i+1}</span><div><h3>${esc(s.t)}</h3><p style="margin:4px 0 8px">${esc(s.why)}</p><p>${c?`<a class="lnk" style="min-height:32px" href="${go('course',c.id)}">${esc(c.t)}</a> ${tag(c)}`:`<a class="lnk" style="min-height:32px" href="${esc(s.url)}" target="_blank" rel="noopener">Open the provider's site</a> <span class="tag link">External</span>`}</p>${s.les?`<p class="mu">Use: ${esc(s.les)}</p>`:''}${s.proj?`<p class="pj">Milestone: ${esc(s.proj)}</p>`:''}</div></li>`}).join('')}</ol><p class="mu">Study advice, not a qualification.</p>`;
 return `${head(esc(p.t),esc(p.d)+' Take the courses in this order.')}${bar2('paths',1)}${shelf([...new Set(p.steps.filter(s=>s.c).map(s=>s.c))].map(by),p.t)}<div class="gls"><h2 style="margin-bottom:20px">Why this order</h2>${steps}</div>`},
/* visual labs and free courses (academic-skills-more.js) */
labs(){return head('Visual labs','Change something and see what happens. Each lab is free and opens on its maker\'s own site in a new tab.')+bar2('labs',0)+`<nav class="jump" aria-label="Subjects">${Object.entries(M.majors).map(([k,t])=>`<button data-do="jump" data-t="lab-${k}">${t}</button>`).join('')}<button data-do="jump" data-t="lab-pics">Medicine and biology</button></nav>${Object.entries(M.majors).map(([k,t])=>`<section class="gls lab" id="lab-${k}"><h2 tabindex="-1">${t}</h2><ul>${M.labs.filter(l=>l.m===k).map(l=>`<li><div class="pic" aria-hidden="true">${l.img?`<img src="skills/img/labs/${l.img}.webp" width="640" height="400" alt="" loading="lazy" decoding="async">`:ART[l.art]}</div><div><h3>${esc(l.t)}</h3><p>${esc(l.d)}</p><p class="mu">By ${esc(l.by)}.${l.n?' '+esc(l.n):''}</p><a class="btn" href="${esc(l.u)}" target="_blank" rel="noopener noreferrer">Open the lab<span class="sr"> ${esc(l.t)}, new tab</span></a></div></li>`).join('')}</ul></section>`).join('')}<section class="gls lab" id="lab-pics"><h2 tabindex="-1">Medicine and biology</h2><p>Picture libraries for your presentations and notes.</p><ul class="list">${M.pics.map(l=>`<li><div><b>${esc(l.t)}</b><p>${esc(l.d)}</p></div><a class="btn two" href="${esc(l.u)}" target="_blank" rel="noopener noreferrer">Open the library<span class="sr"> ${esc(l.t)}, new tab</span></a></li>`).join('')}</ul></section><p class="gls mu">UniSkilled is not a partner of the makers of these tools. Their sites have their own privacy rules. Preview pictures: ${M.labs.filter(l=>l.img).map(l=>`${esc(l.t)} (${l.lic})`).join(', ')}. <a href="skills/notices.txt">Licence notices</a></p>`},
free(){const o=(k,n,l)=>`<select id="g-${k}" data-g="${k}" aria-label="${n}"><option value="">${n}: any</option>${l.map(([v,t])=>`<option value="${v}"${G[k]===v?' selected':''}>${t}</option>`).join('')}</select>`;
 return head('Free courses and certificates','Each course says what you get at the end. The provider gives it to you, and it is not a degree or university credit.')+bar2('free',0)+`<div class="fil">${o('s','Subject',Object.entries(M.subj))}${o('proof','You get',Object.entries(PROOF).map(([k,v])=>[k,v[1]]))}<label><input type="checkbox" id="g-vid" data-g="vid"${G.vid?' checked':''}>Only video courses</label></div><p id="gcnt" class="mu" style="margin:10px 0" role="status"></p><div id="gres"></div><p class="gls mu">Checked on ${M.checked}. Providers can change their rules, so read the course page before you start. UniSkilled is not a partner of these providers and does not issue their certificates.</p>`},

mine(){const l=C.filter(c=>S.enr[c.id]),sa=S.saved.map(by).filter(Boolean);
 const body=`<h2 class="h2">In progress</h2><ul class="list">${l.map(c=>`<li><div style="flex:0 0 52px">${cov(c)}</div><div><b>${esc(c.t)}</b><p class="mu" style="margin:2px 0 8px">${isDone(c)?'Finished':c.here?`Next: ${esc(nxt(c)||'first lesson')}`:'Tracked by hand'}</p>${bar(pct(c))}</div><span style="width:46px;text-align:end;font-weight:750">${pct(c)}%</span><a class="btn two" href="${nextUrl(c)}">${isDone(c)?'Review':'Continue'}</a></li>`).join('')||'<li>You have not started a course. Open one and choose Start for free.</li>'}</ul>
 <div class="cam" style="margin-top:14px"><section><h2 class="h2">Saved for later</h2><ul class="list">${sa.map(c=>`<li><div><b>${esc(c.t)}</b><br><span class="mu">${esc(c.p)}</span></div><a class="btn two" href="${go('course',c.id)}">Open</a></li>`).join('')||'<li>Nothing saved.</li>'}</ul></section><section><h2 class="h2">My notes</h2><ul class="list">${Object.entries(S.notes).filter(x=>x[1]&&by(x[0].split('-')[0])).map(([k,t])=>{const[a,b]=k.split('-');return `<li><div><a href="${go('lesson',a,b)}"><b>${esc((by(a).L[b]||{}).t)}</b></a><p>${esc(t.slice(0,140))}</p></div></li>`}).join('')||'<li>Notes you write in a lesson appear here.</li>'}</ul></section></div>
 ${S.missed.length?`<h2 class="h2">Questions to look at again</h2><ul class="list">${S.missed.map((m,i)=>`<li><div><b>${esc(m.q)}</b><br><span class="mu">${esc(m.s)}</span></div>${m.k?`<a class="btn two" href="${go('lesson',...m.k.split('-'))}">Open the lesson</a>`:''}</li>`).join('')}</ul>`:''}<p class="mu" style="margin-top:22px">Progress and notes are kept in this browser. To have a note on every device, save it to your Library.</p>`;
 return `${head('My learning','')}${bar2('mine',l.length)}${l.length?shelf(l,'Courses in progress'):''}<div class="gls">${body}</div>`}};
const stamp=d=>{const x=new Date();x.setDate(x.getDate()+d);return `${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,'0')}-${String(x.getDate()).padStart(2,'0')}`};
const due=()=>W.filter(w=>{const s=S.cards[w[0]];return !s||s.due<=stamp(0)}).length;

/* ---- results, lesson body, quiz ---- */
function results(){const l=C.filter(hit),r=$('#res');if(!r)return;$('#cnt').textContent=`${l.length} of ${C.length} courses`;r.innerHTML=l.length?`<section class="idx">${l.map(line).join('')}</section>`:`<div class="src"><h3>No course matches</h3><p>Try a broader word, or clear the filters.</p><button class="btn two" data-do="clear" style="margin-top:12px">Clear filters</button></div>`}
const cache={};
async function body(){const id=A1,n=+A2||0,k=id+'-'+n,c=by(id);
 try{if(!cache[k]){const r=await fetch(`skills/lessons/${id}/${n}.json`);if(!r.ok)throw 0;cache[k]=await r.json()}}catch(e){const t=$('#txt');if(t&&V==='lesson'&&A1===id)t.innerHTML='<p>This lesson could not be loaded. Check your connection and open it again.</p>';return}
 if(V!=='lesson'||id!==A1||n!==(+A2||0))return;const j=cache[k],l=c.L[n];$('#txt').innerHTML=(l.fix?`<div class="ed"><b>Editor's note.</b> ${esc(l.fix)}</div>`:'')+j.h;
 $$('#txt pre').forEach(p=>p.tabIndex=0);
 if(j.q.length)$('#quiz').innerHTML=`<div class="quiz"><h2>Check yourself</h2><p class="mu">${j.q.length} questions from the original course.</p>${j.q.map((q,i)=>`<div class="qq" id="qq${i}"><p>${esc(q.q)}</p>${q.a.map((a,x)=>`<button class="opt" data-do="ans" data-q="${i}" data-n="${x}">${esc(a.t)}</button>`).join('')}<p class="fb" role="status"></p></div>`).join('')}</div>`}

/* ---- free courses ---- */
const PROOF={cert:['full','Certificate'],badge:['part','Badge'],part:['part','Statement of participation'],none:['link','No certificate']}, FORM={video:'video',read:''};
let G={s:'',proof:'',vid:false};
function freeList(){const r=$('#gres');if(!r)return;const l=M.free.filter(c=>(!G.s||c.s===G.s)&&(!G.proof||c.proof===G.proof)&&(!G.vid||c.f==='video'));$('#gcnt').textContent=`${l.length} of ${M.free.length} courses`;
 r.innerHTML=l.length?`<div class="case"><ul class="blist fl">${l.map(c=>{const a=`href="${esc(c.u)}" target="_blank" rel="noopener noreferrer"`;return `<li><div class="bt"><a ${a}>${esc(c.t)}</a><p>${esc(c.d)}</p><small>${esc(c.p)}, ${c.time}${FORM[c.f]?', '+FORM[c.f]:''}.${c.acc?` You need ${c.acc}.`:''}</small>${c.n?`<small>${esc(c.n)}</small>`:''}</div><div class="pf"><span class="tag ${PROOF[c.proof][0]}">${PROOF[c.proof][1]}</span>${c.how?`<small>${esc(c.how)}</small>`:''}</div><a class="btn two" ${a} aria-label="Open ${esc(c.t)}, new tab">Open</a></li>`}).join('')}</ul></div>`:`<div class="src"><h3>No course matches</h3><p>Choose another subject, or show everything.</p><button class="btn two" data-do="gclear" style="margin-top:12px">Show all courses</button></div>`}

/* drawn stand-ins for labs without a picture we may copy */
const ART={net:`<svg viewBox="0 0 320 200"><rect width="320" height="200" fill="#eef3fa"/><g stroke="#8fb4dc" stroke-width="2.5">${[50,100,150].flatMap(a=>[35,78,122,165].map(b=>`<path d="M60 ${a}L160 ${b}"/>`)).join('')}${[35,78,122,165].map(b=>`<path d="M160 ${b}L260 100"/>`).join('')}</g><g fill="#0b5fb0">${[50,100,150].map(a=>`<circle cx="60" cy="${a}" r="14"/>`).join('')}</g><g fill="#28a9e0">${[35,78,122,165].map(b=>`<circle cx="160" cy="${b}" r="14"/>`).join('')}</g><circle cx="260" cy="100" r="18" fill="#0f2460"/></svg>`,
 wave:`<svg viewBox="0 0 320 200"><rect width="320" height="200" fill="#0f2460"/><path d="M0 100h320" stroke="#4d679f" stroke-dasharray="5 7"/><path d="M0 100Q40 10 80 100T160 100T240 100T320 100" fill="none" stroke="#28a9e0" stroke-width="5"/><g fill="#ffd166"><circle cx="40" cy="55" r="9"/><circle cx="120" cy="145" r="9"/><circle cx="200" cy="55" r="9"/><circle cx="280" cy="145" r="9"/></g></svg>`};

/* ---- German practice ---- */
const say=t=>{const s=window.speechSynthesis;if(!s)return toast('This device cannot read text aloud');const v=s.getVoices().find(v=>v.lang.startsWith('de'));s.cancel();const u=new SpeechSynthesisUtterance(t);u.lang='de-DE';u.rate=.88;if(v)u.voice=v;s.speak(u)};
const mix=a=>{const b=a.map((x,i)=>[x,(i*7+3)%a.length+i/100]);return b.sort((p,q)=>p[1]-q[1]).map(x=>x[0])};
function prac(){const el=$('#pr');if(!el)return;const x=X[ex.i];const top=`<div class="row" style="justify-content:space-between"><span class="mu">German, set 1</span></div><div class="st" aria-label="Step ${ex.i+1} of ${X.length}">${X.map((_,i)=>`<i class="${i<ex.i?'dn':i===ex.i?'at':''}"></i>`).join('')}</div>`;
 if(!x){el.innerHTML=top+`<h1 tabindex="-1">Set finished</h1><p style="font-size:18px">You answered ${ex.ok||0} of ${X.length-1} exercises right on the first try. ${W.length-due()} words are scheduled to come back, the first ones tomorrow.</p><div class="row" style="margin-top:22px"><button class="btn" data-do="again">Practise again</button><a class="btn two" href="${go('mine')}">My learning</a></div><p class="mu" style="margin-top:26px">Exercises written by UniSkilled. Pronunciation from the open IPA dictionary (MIT licence).</p>`;return}
 const nextB=`<div id="nx" style="margin-top:20px"></div>`;let b='';
 if(x.k==='cards'){const n=ex.c||0,w=W[n];b=`<h1 tabindex="-1">Do you know this word?</h1><button class="flash" data-do="flip"><b lang="de">${esc(w[0])}</b><span>[${esc(w[2])}]</span>${ex.f?`<em>${esc(w[1])}</em>`:'<span>Tap to see the meaning</span>'}</button><div class="row" style="margin-top:16px"><button class="btn two" data-do="say" data-t="${esc(w[0])}">${ic('say')}Listen</button>${ex.f?`<button class="btn two" data-do="know" data-v="0">Not yet</button><button class="btn" data-do="know" data-v="1">I knew it</button>`:''}<span class="mu" style="margin-inline-start:auto">Word ${n+1} of ${W.length}</span></div>`}
 if(x.k==='choice'||x.k==='listen'||x.k==='read')b=`${x.k==='read'?`<p lang="de" style="font:400 21px/1.6 var(--serif);margin-bottom:26px">${esc(x.text)}</p>`:''}${x.k==='listen'?`<button class="btn" data-do="say" data-t="${esc(x.say)}" style="margin-bottom:22px;min-height:60px">${ic('say')}Play the sentence</button>`:''}<h1 tabindex="-1">${esc(x.q)}</h1>${x.a.map((a,i)=>`<button class="opt" data-do="pc" data-n="${i}">${esc(a)}</button>`).join('')}<p class="fb" role="status"></p>${x.k==='listen'?'<p class="mu" style="margin-top:12px">Read by your device\'s own German voice, so it costs nothing.</p>':''}`;
 if(x.k==='gap')b=`<h1 tabindex="-1" lang="de">${esc(x.q)}</h1><form data-do="gap"><label class="mu" for="gp">Type the German word for "${esc(x.hint)}"</label><div class="row" style="margin-top:10px"><input class="gapin" id="gp" lang="de" autocomplete="off" autocapitalize="off" spellcheck="false"><button class="btn" style="min-height:56px">Check</button></div></form><div class="row" style="margin-top:12px">${['ä','ö','ü','ß'].map(u=>`<button class="btn two" data-do="uml" data-t="${u}">${u}</button>`).join('')}</div><p class="fb" role="status"></p>`;
 if(x.k==='order'){ex.w??=[];const all=mix(x.ok);b=`<h1 tabindex="-1">Build the sentence</h1><p style="font-size:19px;margin-bottom:16px">${esc(x.q)}</p><div class="chips slot" lang="de" aria-label="Your sentence">${ex.w.map((i,n)=>`<button data-do="unw" data-n="${n}">${esc(all[i])}</button>`).join('')}</div><div class="chips" lang="de">${all.map((w,i)=>ex.w.includes(i)?'':`<button data-do="wd" data-n="${i}">${esc(w)}</button>`).join('')}</div><div class="row" style="margin-top:18px"><button class="btn" data-do="co"${ex.w.length<x.ok.length?' disabled':''}>Check</button></div><p class="fb" role="status"></p>`}
 if(x.k==='match'){ex.m??={};const R=mix(x.pairs.map((p,i)=>i));b=`<h1 tabindex="-1">Match the words</h1><div class="pair"><div class="chips" lang="de">${x.pairs.map((p,i)=>`<button data-do="ma" data-n="${i}" class="${ex.m[i]?'done':ex.s===i?'sel':''}"${ex.m[i]?' disabled':''}>${esc(p[0])}</button>`).join('')}</div><div class="chips">${R.map(i=>`<button data-do="mb" data-n="${i}" class="${ex.m[i]?'done':''}"${ex.m[i]?' disabled':''}>${esc(x.pairs[i][1])}</button>`).join('')}</div></div><p class="fb" role="status"></p>`}
 el.innerHTML=top+b+nextB}
function judge(ok,x){const f=$('#pr .fb');f.className='fb '+(ok?'ok':'no');f.textContent=(ok?'Right. ':'Not quite. ')+x.why;if(!ex.t){ex.t=1;if(ok)ex.ok=(ex.ok||0)+1}$('#nx').innerHTML=`<button class="btn" data-do="nx">Next</button>`;$('#nx button').focus()}
const step=()=>{ex={i:ex.i+1,ok:ex.ok};prac();$('#pr h1')?.focus()};


/* ---- back: every page has one, in the same place, and it names where it goes ---- */
const LBL={home:'Explore',tech:'AI and technology',lang:'Languages',skills:'Academic skills',find:'search results',paths:'Learning paths',labs:'Visual labs',free:'Courses and certificates',mine:'My learning'}, HUB=[...Object.keys(LBL),'path'];
let from='';/* the last list the student came from */
function backTo(){
 if(V==='home')return ['studyhq.html'+(DEMO?'?demo=1':'')+'#/overview','Study Campus'];
 if(V==='lesson'){const c=by(A1)||C[0];return [go('course',c.id),c.t]}
 if(V==='practice')return from==='mine'?[go('mine'),LBL.mine]:[go('lang'),LBL.lang];
 if(V==='path')return [go('paths'),LBL.paths];
 if(V==='course'){const c=by(A1)||C[0],f=from||(c.cat==='lang'?'lang':c.cat==='skill'?'skills':'tech'),[v,a]=f.split('/');return ['#/'+f,v==='path'?(P.find(p=>p.id===a)||{t:LBL.paths}).t:LBL[v]]}
 if(V==='find'&&from&&from!=='find'&&LBL[from])return [go(from),LBL[from]];
 return [go('home'),LBL.home]}
const backBar=()=>{const [h,t]=backTo();return `<div class="bb"><a class="bbk" data-do="back" href="${esc(h)}"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H5M11 5.500L4.500 12l6.500 6.500"/></svg><span>Back to ${esc(t)}</span></a>${V==='find'?'':`<a class="btn two bbs" href="${go('find')}" aria-label="Search all courses">${ic('search')}<span>Search all courses</span></a>`}</div>`};

/* ---- draw ---- */
const isDark=()=>document.documentElement.getAttribute('data-theme')==='dark';
function draw(focus){[V,A1='',A2='']=parse(location.hash);
 const s=$('#sheet');s.innerHTML=backBar()+R[V]();if(!s.children[1])return;mountShelf();paintCovers();
 const h1=s.querySelector('h1');document.title=(V==='home'?'':(h1?h1.textContent:LBL[V]||'German practice').replace(/\.$/,'')+' — ')+'Academic Skills — UniSkilled';
 if(V==='find')results();if(V==='free')freeList();if(V==='lesson')body();if(V==='practice')prac();
 $$('.tabs [aria-current]').forEach(a=>{const t=a.parentNode;t.scrollLeft=a.offsetLeft-t.offsetLeft-40});
 if(focus){scrollTo(0,focus.y||0);const h=s.querySelector('h1');if(h)h.focus({preventScroll:true})}}

/* ---- the Study Campus menu at the left (wide screens), with the numbers Study Campus showed last ---- */
function menu(){let last={};try{last=JSON.parse(localStorage.getItem('shq_menu_last'))||{}}catch(e){/* none */}if(!me||last.uid!==me.id)last={};
 const a=$('#campusMenu'),q=DEMO?'?demo=1':'',tab=(h,d,t)=>`<a href="studyhq.html${q}${h}"><svg class="i" viewBox="0 0 24 24" aria-hidden="true">${d}</svg><span>${t}</span></a>`;
 $('#tabbar').innerHTML=tab('#/overview','<path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4.500v-6h-5v6H5a1 1 0 0 1-1-1z"/>','Home')+tab('#/courses','<path d="M6 4h13v16H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM4 18a2 2 0 0 1 2-2h13"/>','Courses')+tab('#/learn','<circle cx="12" cy="12" r="9"/><path d="M9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.7.3-1 .8-1 1.700M12 16.500h.01"/>','Quiz me')+tab('#/companion','<path d="M12 3v5M12 16v5M3 12h5M16 12h5M5.600 5.600l3.500 3.500M14.900 14.900l3.500 3.500M18.400 5.600l-3.500 3.500M9.100 14.900l-3.500 3.500"/>','Campus AI')+'<button type="button" data-do="menu" aria-haspopup="true"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h.01M12 12h.01M19 12h.01"/></svg><span>Menu</span></button>';
 a.innerHTML='<div class="mh"><b>Menu</b><button type="button" data-do="menu" aria-label="Close"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg></button></div>'+window.CampusMenu.html({...last,cur:'/academic-skills'+(DEMO?'?demo=1':''),base:'studyhq.html'+(DEMO?'?demo=1':''),isTutor:last.isTutor||(!!me&&(me.user_metadata||{}).role==='tutor')}).replace(/<\/nav>$/,'<button type="button" class="cf-dark" role="switch" data-do="theme"><span>Dark mode</span><i></i></button></nav>');theme()}
const theme=()=>{const d=isDark();$('#campusMenu').classList.toggle('night',d);$('.quad-bg').classList.toggle('night',d);const b=$('.cf-dark');if(b)b.setAttribute('aria-checked',d)};

/* ---- actions ---- */
const box=h=>{const d=$('#dlg');d.innerHTML=h;d.showModal()};
const ACT={
 menu(){const o=document.body.classList.toggle('mopen');$(o?'.mh button':'#tabbar button').focus({preventScroll:true})},
 theme(){const d=!isDark();if(d)document.documentElement.setAttribute('data-theme','dark');else document.documentElement.removeAttribute('data-theme');try{localStorage.setItem('shq_theme',JSON.stringify(d?'dark':'light'))}catch(e){/* storage off */}theme()},
 view(e){if(S.look===e.dataset.v)return;const y=scrollY;S.look=e.dataset.v;keep();draw();scrollTo(0,y);const b=$(`[data-do=view][data-v=${S.look}]`);if(b)b.focus({preventScroll:true})},
 back(e,ev){if(urls[at-1]&&urls[at-1]===e.getAttribute('href')){ev.preventDefault();history.back()}},
 save(e){const i=e.dataset.id,on=S.saved.includes(i);S.saved=on?S.saved.filter(x=>x!==i):[...S.saved,i];keep();if(e.dataset.t)e.textContent=on?'Save for later':'Saved';else e.setAttribute('aria-pressed',!on);toast(on?'Removed from saved':'Saved for later')},
 enroll(e){const c=by(e.dataset.id);S.enr[c.id]={d:[],at:0};keep();if(c.here)location.hash=go('lesson',c.id,0);else{toast('Added. Set your progress by hand.');draw()}},
 prev(){if(SH)SH.step(-1)},next(){if(SH)SH.step(1)},
 clear(){F={...NOF};draw()},
 mark(e){const c=by(e.dataset.id),n=+e.dataset.n,s=S.enr[c.id];s.d=s.d.includes(n)?s.d.filter(x=>x!==n):[...s.d,n];const i=c.L.findIndex((l,j)=>!s.d.includes(j));s.at=i<0?c.L.length-1:i;keep();const y=scrollY;draw();scrollTo(0,y);const b=$(`.mk[data-n="${n}"]`);if(b)b.focus({preventScroll:true})},
 ans(e){const i=+e.dataset.q,n=+e.dataset.n,k=A1+'-'+(+A2||0),q=cache[k].q[i],a=q.a[n],w=$('#qq'+i);w.querySelectorAll('.opt').forEach((o,j)=>{o.disabled=true;if(q.a[j].ok)o.classList.add('ok')});
  if(a.ok)S.missed=S.missed.filter(m=>m.q!==q.q);else{e.classList.add('no');if(!S.missed.some(m=>m.q===q.q))S.missed.push({q:q.q,s:by(A1).L[+A2||0].t,k})}keep();
  const f=w.querySelector('.fb');f.className='fb '+(a.ok?'ok':'no');f.textContent=(a.ok?'Right. ':'Not this one. You can find the question again in My learning. ')+(a.why||'')},
 finish(e){const c=by(e.dataset.id),n=+e.dataset.n,s=S.enr[c.id];if(!s.d.includes(n))s.d.push(n);const nx=c.L[n+1];s.at=Math.min(n+1,c.L.length-1);keep();if(nx&&nx.full){location.hash=go('lesson',c.id,n+1);toast(`Lesson finished. ${pct(c)}% of the course done`)}else{location.hash=go('course',c.id);toast(nx?`Lesson finished. The next one opens on ${host(nx.u)}.`:'Course finished')}},
 planner(e){const c=by(e.dataset.id);box(`<form method="dialog" data-do="addplan" data-id="${c.id}"><h2 id="dlgh">Plan a study session</h2><p>${esc(c.t)}. It becomes a task in your weekly planner.</p><label>Day<input type="date" id="pd" value="${stamp(1)}" min="${stamp(0)}" required></label><label>Minutes<select id="pm"><option>25</option><option selected>45</option><option>90</option></select></label><div class="row"><button class="btn">Add to planner</button><button class="btn two" type="button" data-do="close">Cancel</button></div></form>`)},
 async tolib(e){const c=by(e.dataset.id),n=+e.dataset.n,t=(S.notes[c.id+'-'+n]||'').trim();if(!t){toast('Write a note first');$('#note').focus();return}e.disabled=true;try{await put({kind:'note',title:`${c.L[n].t} (${c.t})`.slice(0,200),body:t,url:'https://uniskilled.com/academic-skills'+go('lesson',c.id,n)});e.textContent='Saved to your Library'}catch(x){e.disabled=false;failed(x)}},
 close(){$('#dlg').close()},
 say(e){say(e.dataset.t)},flip(){ex.f=!ex.f;prac();$('.flash').focus()},
 know(e){const w=W[ex.c||0][0],s=S.cards[w]||{box:0},v=+e.dataset.v,B=[0,1,2,4,8,16,32];s.box=v?Math.min(6,s.box+1):1;s.due=stamp(B[s.box]);S.cards[w]=s;keep();if((ex.c||0)+1<W.length){ex.c=(ex.c||0)+1;ex.f=false;prac();$('.flash').focus()}else step()},
 pc(e){const x=X[ex.i],n=+e.dataset.n;$$('#pr .opt').forEach((o,i)=>{o.disabled=true;if(i===x.ok)o.classList.add('ok')});if(n!==x.ok)e.classList.add('no');judge(n===x.ok,x)},
 uml(e){const g=$('#gp');g.value+=e.dataset.t;g.focus()},
 wd(e){ex.w.push(+e.dataset.n);prac()},unw(e){ex.w.splice(+e.dataset.n,1);prac()},
 co(){const x=X[ex.i],all=mix(x.ok),s=ex.w.map(i=>all[i]).join(' ');const ok=s===x.ok.join(' ')||s==='Wir lernen heute in der Bibliothek';judge(ok,{why:ok?x.why:`One right order: ${x.ok.join(' ')}. ${x.why}`})},
 ma(e){ex.s=+e.dataset.n;prac()},mb(e){const n=+e.dataset.n,x=X[ex.i];if(ex.s==null)return toast('Choose a German word first');if(n===ex.s){ex.m[n]=1;ex.s=null;prac();if(Object.keys(ex.m).length===x.pairs.length)judge(!ex.bad,{why:ex.bad?'All matched now. One pair took a second try.':'All four matched.'})}else{ex.bad=1;const f=$('#pr .fb');f.className='fb no';f.textContent='Those two do not belong together.'}},
 jump(e){const s=$('#'+e.dataset.t);s.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'});s.querySelector('h2').focus({preventScroll:true})},
 gclear(){G={s:'',proof:'',vid:false};draw()},
 nx(){step()},again(){ex={i:0};prac()}};
document.addEventListener('click',e=>{if(e.target.closest('.skip')){e.preventDefault();$('#sheet').focus();return}if(e.target.closest('#txt a[href="#"]')){e.preventDefault();return}const b=e.target.closest('[data-do]');if(!b||b.tagName==='FORM')return;const f=ACT[b.dataset.do];if(f)f(b,e)});
document.addEventListener('submit',e=>{const f=e.target;if(f.dataset.do==='search'){e.preventDefault();F.q=$('#q').value;if(V==='find')results();else location.hash=go('find')}
 if(f.dataset.do==='gap'){e.preventDefault();const x=X[ex.i],v=$('#gp').value.trim();if(!v)return $('#gp').focus();const n=s=>s.toLowerCase().replace(/ue/g,'ü');judge(x.ok.some(o=>n(o)===n(v)),{why:`${x.ok[0]}. ${x.why}`})}
 if(f.dataset.do==='addplan'){const c=by(f.dataset.id),day=$('#pd').value;put({kind:'task',title:('Study: '+c.t).slice(0,200),planned_for:day,estimate_min:+$('#pm').value,url:'https://uniskilled.com/academic-skills'+go('course',c.id)}).then(()=>toast('Added to your weekly planner'),failed)}});
document.addEventListener('input',e=>{const t=e.target;if(t.id==='q'&&V==='find'){F.q=t.value;results()}if(t.dataset.f){F[t.dataset.f]=t.type==='checkbox'?t.checked:t.value;results()}if(t.dataset.g){G[t.dataset.g]=t.type==='checkbox'?t.checked:t.value;freeList()}if(t.id==='note'){S.notes[t.dataset.k]=t.value;keep();const b=$('[data-do=tolib]');b.disabled=false;b.textContent='Save to my Library'}if(t.id==='man'){S.enr[t.dataset.id].man=+t.value;keep()}});
document.addEventListener('change',e=>{if(e.target.id==='man'){const y=scrollY;draw();scrollTo(0,y)}});
document.addEventListener('keydown',e=>{if(e.target.id!=='s3box'||!SH)return;const k={ArrowRight:1,ArrowLeft:-1}[e.key];if(k){e.preventDefault();SH.step(k)}else if(e.key==='Home'||e.key==='End'){e.preventDefault();SH.go(e.key==='Home'?0:shList.length-1)}else if(e.key==='Enter'||e.key===' '){e.preventDefault();SH.open()}});

/* ---- history: each entry carries its number, so Back can use the browser's own history and return to the same place ---- */
let last=parse(location.hash).join('/'),lastHash=location.hash,at=0,y0=0;const kept={},urls=[location.hash],ys=[];
const num=n=>{try{history.replaceState({n},'')}catch(e){/* not allowed */}};try{history.scrollRestoration='manual'}catch(e){/* old browser */}num(0);
addEventListener('scroll',()=>{if(location.hash===lastHash)y0=scrollY;const b=$('.bb');if(b)b.classList.toggle('up',scrollY>16)},{passive:true});
addEventListener('hashchange',()=>{document.body.classList.remove('mopen');const h=location.hash,to=parse(h),now=to.join('/'),was=last.split('/');if($('#dlg').open)$('#dlg').close();if(V==='practice'&&to[0]!=='practice')ex={i:0};ys[at]=y0;
 const n=history.state&&history.state.n,known=n!=null&&urls[n]===h;if(known)at=n;else{at++;urls.length=at;ys.length=at;urls[at]=h;num(at)}
 if(now!==last){if(HUB.includes(was[0])&&['course','lesson','practice','find'].includes(to[0]))from=last;
  kept[last]=to[0]==='course'&&shList.some(c=>c.id===to[1])?to[1]:pick;pick=kept[now]||null}
 last=now;lastHash=h;y0=known?ys[at]||0:0;draw({y:y0})});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&document.body.classList.contains('mopen'))ACT.menu()});
menu();draw();
/* for students who chose the shelf, 3D gets ready in the background, so it is there when a shelf opens */
if(S.look==='shelf'&&!$('#s3'))(window.requestIdleCallback||(f=>setTimeout(f,1200)))(()=>Shelf.prepare());
})();

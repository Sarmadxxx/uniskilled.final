const _sb=window.supabase.createClient(USK_CONFIG.url,USK_CONFIG.anonKey);
(async function(){
  'use strict';
  const E=window.ExamPrep,$=id=>document.getElementById(id),sb=_sb;
  const p=new URLSearchParams(location.search);
  const T=(key,en,vars)=>I18N.t('exam.js.'+key,en,vars);
  const typeLabel=s=>s.meta.kind==='mock'?T('mock-type','Mock exam & review'):T('revision-type','Exam revision');
  let rows=[],visibleRows=[],user=null,failed=false,busy=false,chosenId=p.get("session"),kind="";
  const narrow=matchMedia("(max-width:1060px)");
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt=(v,options={weekday:'short',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})=>I18N.lang==='ar'?I18N.dateTime(v,options):new Date(v).toLocaleString('en-GB',options);
  const date=v=>fmt(v+'T12:00:00',{day:'numeric',month:'short',year:'numeric'});
  const symbol=(n,c)=>I18N.lang==='ar'?I18N.money(n,c==='USD'?'USD':'EUR',{minimumFractionDigits:0,maximumFractionDigits:2}):new Intl.NumberFormat(undefined,{style:'currency',currency:c==='USD'?'USD':'EUR',minimumFractionDigits:0,maximumFractionDigits:2}).format(n);
  const avatar=t=>{let src='';try{const u=new URL(t.avatar_url);if(u.protocol==='https:'||u.origin===location.origin)src=u.href;}catch{}return src?'<img class="avatar" alt="" src="'+esc(src)+'">':'<span class="avatar" aria-hidden="true">'+esc((t.full_name||'Tutor').split(/\s+/).slice(0,2).map(s=>s[0]).join(''))+'</span>';};
  for(const [id,k] of [['course','q'],['university','university'],['exam','exam']])$(id).value=p.get(k)||'';
  $('exam').min=E.localDate();
  function links(){
    const q={q:$('course').value.trim(),university:$('university').value.trim(),exam:$('exam').value};
    $('requestUniversity').value=q.university;$('requestExamDate').value=q.exam;
    $('privateLink').href=E.link('find-tutors.html',{...q,prep:'private'});
  }
  // The same missing-course bookshelf as Private Tutoring. No separate request flow.
  const shelf=$('request'),shelfInput=$('shelfCourse');
  function drawSpine(){
    const text=shelfInput.value.trim().replace(/\s+/g,' '), b=shelf.querySelector('.spine b');
    shelf.classList.toggle('has',!!text);if(!text)return;
    const m=text.match(/^([A-Za-zÄÖÜäöü]{2,5}[ -]?\d{2,4}[A-Za-z]?)(?: (.*))?$/),title=m?m[2]||'':text;
    shelf.querySelector('.spine small').textContent=m?m[1].toUpperCase():'';
    b.style.fontSize='';
    const put=(...lines)=>b.replaceChildren(...lines.map(t=>{const i=document.createElement('i');i.textContent=t;return i;}));
    const ratio=()=>b.clientHeight/Math.max(...[...b.children].map(i=>i.offsetHeight),1);
    put(title);let k=ratio();
    if(k<.72&&title.includes(' ')){
      const w=title.split(' ');let best=1,gap=Infinity;
      for(let i=1;i<w.length;i++){const x=Math.abs(w.slice(0,i).join(' ').length-w.slice(i).join(' ').length);if(x<gap){gap=x;best=i;}}
      put(w.slice(0,best).join(' '),w.slice(best).join(' '));k=Math.min(ratio(),.74);
    }
    if(k<1)b.style.fontSize=parseFloat(getComputedStyle(b).fontSize)*k*.97+'px';
    shelf.querySelector('.mir .spine').innerHTML=shelf.querySelector('.spine').innerHTML;
  }
  shelfInput.value=$('course').value;
  shelfInput.addEventListener('input',drawSpine);window.addEventListener('resize',drawSpine);drawSpine();
  $('course').addEventListener('input',()=>{shelfInput.value=$('course').value;drawSpine();});
  $('examRequestForm').addEventListener('submit',e=>{
    e.preventDefault();
    location.href=E.link('find-tutors.html',{q:shelfInput.value.trim(),university:$('university').value.trim(),exam:$('exam').value,prep:'group'},'#request');
  });
  const profile=s=>'tutor-profile.html?id='+encodeURIComponent(s.tutor_id);
  const price=s=>'<div class="market-price"><b>'+esc(symbol(s.price_per_student,s.currency))+'</b><small>'+esc(T('per-student','per student'))+'</small></div>';
  const duration=s=>{const h=Math.floor(s.duration_minutes/60),m=s.duration_minutes%60;return (h?T('hours','{{h}}h ',{h}):'')+(m?T('minutes','{{m}} min',{m}):'');};
  const day=v=>fmt(v+'T12:00:00',{weekday:'short',day:'numeric',month:'short'});
  const person=s=>'<div class="market-person">'+avatar(s.tutor)+'<div class="market-person-name"><small>'+esc(T('led-by','Led by'))+'</small><strong dir="auto">'+esc(s.tutor.full_name)+'</strong></div><a class="market-profile" href="'+esc(profile(s))+'">'+esc(T('profile','Profile'))+'</a></div>';
  const fact=(label,value)=>'<div class="market-fact"><span>'+esc(label)+'</span><b>'+esc(value)+'</b></div>';
  function card(s){
    return '<article class="market-card session-card" id="session-'+esc(s.id)+'" data-session="'+esc(s.id)+'" aria-expanded="false"><span class="market-type" data-kind="'+esc(s.meta.kind)+'">'+esc(typeLabel(s))+'</span><div class="market-top"><div class="market-subject"><h3 class="market-name" dir="auto">'+esc(s.subject)+'</h3><p class="market-university" dir="auto">'+esc(s.meta.university)+'</p></div>'+price(s)+'</div>'+person(s)+'<div class="market-body"><span class="market-time">'+esc(fmt(s.starts_at))+'</span><span class="market-meta">'+esc(duration(s).trim())+' · '+esc(s.max_students===2?T('students-two','2 students'):T('students-range','2–{{max}} students',{max:s.max_students}))+' · '+esc(T('online','Online'))+'</span></div><div class="market-end"><span class="market-meta">'+esc(T('exam','Exam {{date}}',{date:day(s.meta.examDate)}))+'</span><button type="button" class="market-select" aria-controls="sessionDetail" aria-expanded="false">'+esc(T('view-session','View session'))+'</button></div></article>';
  }
  function detail(s){
    const full=s.seats>=s.max_students,own=s.tutor_id===user?.id,existing=s.ownSeat;
    return '<div class="market-hd"><div><p class="market-format">'+esc(typeLabel(s))+'</p><h3 dir="auto">'+esc(s.subject)+'</h3><p dir="auto">'+esc(s.meta.university)+'</p></div><span class="market-book" aria-hidden="true"><span>'+esc(s.subject.length>34?s.subject.slice(0,32)+'…':s.subject)+'</span></span></div><div class="market-bd">'+person(s)+fact(T('starts','Starts'),fmt(s.starts_at))+fact(T('exam-date','Exam date'),date(s.meta.examDate))+fact(T('duration','Duration'),duration(s).trim()+' · '+T('online','Online'))+fact(T('language','Language'),s.meta.language)+'<div class="market-topics"><strong>'+esc(T('topics','Topics covered'))+'</strong><p dir="auto">'+esc(s.meta.topics)+'</p></div><div class="market-end">'+price(s)+'<button class="market-action primary" data-reserve="'+esc(s.id)+'" '+(own||(full&&!existing)?'disabled':'')+'>'+esc(own?T('own','Your session'):existing?.status==='confirmed'?T('campus','View in Study Campus'):existing?.status==='awaiting_payment'?T('pay','Complete payment'):full?T('full','Full'):T('reserve','Reserve a seat'))+'</button></div><p class="market-seat">'+esc(T('paid-seats','{{seats}} / {{max}} paid seats',{seats:s.seats,max:s.max_students}))+'</p></div>';
  }
  function showDetail(){
    const grid=$('sessionGrid'),panel=$('sessionDetail');if(!panel)return;
    const active=visibleRows.find(r=>r.id===chosenId);
    grid.querySelectorAll('[data-session]').forEach(c=>{const selected=!!active&&c.dataset.session===chosenId;c.setAttribute('aria-expanded',selected);const b=c.querySelector('.market-select');b.setAttribute('aria-expanded',selected);b.textContent=selected?T('selected-session','Selected session'):T('view-session','View session');});
    // Hidden means no selection, not an empty or duplicate panel.
    panel.hidden=!active;if(!active)return;
    panel.setAttribute('aria-label',T('detail-label','{{subject}} session details',{subject:active.subject}));panel.innerHTML=detail(active);panel.scrollTop=0;
    if(!narrow.matches){grid.append(panel);return;}
    panel.remove();const list=grid.querySelector('.market-list'),cards=[...list.querySelectorAll('[data-session]')],cols=matchMedia('(max-width:600px)').matches?1:2,i=cards.findIndex(c=>c.dataset.session===chosenId);cards[Math.min(cards.length-1,i-i%cols+cols-1)].after(panel);
  }
  function draw(){
    links();const q=E.norm($('course').value),u=E.norm($('university').value),d=$('exam').value;
    const list=rows.filter(s=>(!q||E.norm(s.subject).includes(q))&&(!u||E.norm(s.meta.university).includes(u))&&(!d||s.meta.examDate===d)&&(!kind||s.meta.kind===kind));
    if($('sort').value==='price')list.sort((a,b)=>a.currency===b.currency?a.price_per_student-b.price_per_student:a.currency.localeCompare(b.currency));
    else list.sort((a,b)=>new Date(a.starts_at)-new Date(b.starts_at));
    visibleRows=list;
    $('count').textContent=failed?T('failed-count','Sessions could not be loaded'):rows.length?T('available-count',{one:'{{count}} session available',other:'{{count}} sessions available'},{count:list.length}):T('listed-count',{one:'{{count}} session currently listed',other:'{{count}} sessions currently listed'},{count:list.length});
    if(!list.length){chosenId=null;$('sessionGrid').innerHTML='<div class="empty"><h3>'+esc(failed?T('failed-title','We couldn’t load exam sessions.'):T('empty-title','No matching exam sessions yet.'))+'</h3><p>'+esc(failed?T('failed-text','Reload to try again, or browse private tutors.'):T('empty-text','Request your exact exam below, or find a private tutor for personalised preparation.'))+'</p></div>';return;}
    if(!list.some(s=>s.id===chosenId))chosenId=narrow.matches?null:list[0].id;
    $('sessionGrid').innerHTML='<div class="market-list">'+list.map(card).join('')+'</div><section id="sessionDetail" class="market-panel"></section>';
    showDetail();
  }
  $('examSearch').addEventListener('submit',e=>{e.preventDefault();draw();$('sessions').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});});
  ['course','university','exam'].forEach(id=>$(id).addEventListener('input',links));
  document.querySelectorAll('.market-tab').forEach(b=>b.addEventListener('click',()=>{kind=b.dataset.kind;document.querySelectorAll('.market-tab').forEach(t=>t.setAttribute('aria-pressed',t===b));draw();}));
  $('sort').addEventListener('change',draw);
  [narrow,matchMedia('(max-width:600px)')].forEach(m=>m.addEventListener('change',()=>{if(!narrow.matches&&!chosenId)chosenId=visibleRows[0]?.id;showDetail();}));
  $('sessionGrid').addEventListener('click',async e=>{
    const b=e.target.closest('button[data-reserve]');
    if(busy)return;
    if(!b){const card=e.target.closest('[data-session]');if(!card||e.target.closest('a'))return;const before=card.getBoundingClientRect().top;chosenId=narrow.matches&&chosenId===card.dataset.session?null:card.dataset.session;showDetail();const moved=card.getBoundingClientRect().top-before;if(narrow.matches&&Math.abs(moved)>1)window.scrollBy({top:moved,behavior:'instant'});return;}
    const id=b.dataset.reserve;
    const existing=rows.find(r=>r.id===id)?.ownSeat;if(existing){location.href=GroupBooking.destination(existing);return;}
    if(!user){location.href='signin.html?redirect='+encodeURIComponent(E.link('exam-preparation.html',{session:id},'#sessions'));return;}
    busy=true;b.disabled=true;b.textContent=T('reserving','Reserving…');$('sessionNotice').textContent='';
    try{const seat=await GroupBooking.reserve(sb,user,id);location.href=GroupBooking.destination(seat);}catch(err){$('sessionNotice').textContent=reservationError(err);b.disabled=false;b.textContent=T('reserve','Reserve a seat');busy=false;}
  });
  function reservationError(err){
    if(I18N.lang!=='ar')return err.message||'Could not reserve a seat. Please try again.';
    const known={
      'Sign in to reserve a seat.':T('err-signin','Sign in to reserve a seat.'),
      'Only student accounts can join group sessions.':T('err-student','Only student accounts can join group sessions.'),
      'You already have a record for this group. Check My lessons.':T('err-existing','You already have a record for this group. Check My lessons.'),
      'This group lesson is not available.':T('err-closed','This group lesson is not available.'),
      "You can't join your own group session.":T('err-own',"You can't join your own group session.")
    };
    return known[err.message]||T('reserve-error','Could not reserve a seat. Please try again.');
  }
  links();
  try{
    const {data:auth}=await sb.auth.getSession();user=auth?.session?.user||null;
    if(!user)$('teachLink').href='signin.html?redirect='+encodeURIComponent('tutor-dashboard.html?tab=groupSessions&exam=1');
    const {data:groups,error}=await sb.from('group_sessions').select('id,tutor_id,subject,notes,starts_at,scheduled_date,duration_minutes,max_students,price_per_student,currency,status').eq('status','open').gt('starts_at',new Date(Date.now()+3600000).toISOString()).like('notes',E.prefix+'%').order('starts_at').limit(200);
    if(error)throw error;
    if(groups?.length){
      const ids=[...new Set(groups.map(g=>g.tutor_id))],groupIds=groups.map(g=>g.id);
      const [profiles,tutors,courses,seats]=await Promise.all([sb.from('tutor_profiles').select('user_id,is_active,location,verified_university').in('user_id',ids),sb.from('public_tutors').select('id,full_name,avatar_url').in('id',ids),sb.from('tutor_courses').select('tutor_id,course_name,course_code,university').in('tutor_id',ids),sb.from('group_session_seats').select('group_session_id,confirmed_count').in('group_session_id',groupIds)]);
      if([profiles,tutors,courses,seats].some(r=>r.error))throw Error('Could not load listing details.');
      rows=groups.flatMap(g=>{const meta=E.parseGroup(g.notes),profile=profiles.data.find(x=>x.user_id===g.tutor_id),tutor=tutors.data.find(x=>x.id===g.tutor_id),cs=courses.data.filter(x=>x.tutor_id===g.tutor_id);return meta&&meta.examDate>=E.localDate()&&tutor&&E.matches(profile,cs,g.subject,meta.university)?[{...g,meta,tutor,seats:seats.data.find(x=>x.group_session_id===g.id)?.confirmed_count||0}]:[];});
    }
    if(user&&rows.length){const {data:ownSeats}=await sb.from('group_session_participants').select('id,status,group_session_id').eq('student_id',user.id).in('group_session_id',rows.map(r=>r.id));for(const r of rows)r.ownSeat=(ownSeats||[]).find(p=>p.group_session_id===r.id&&['confirmed','awaiting_payment'].includes(p.status));}
    $('universities').replaceChildren(...[...new Set(rows.map(s=>s.meta.university))].sort().map(v=>{const o=document.createElement('option');o.value=v;return o;}));
  }catch(err){failed=true;console.error('Exam listing load failed',err);}
  draw();
  if(p.get('session'))document.getElementById('session-'+p.get('session'))?.scrollIntoView({block:'center'});
})();

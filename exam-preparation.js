const _sb=window.supabase.createClient(USK_CONFIG.url,USK_CONFIG.anonKey);
(async function(){
  'use strict';
  const E=window.ExamPrep,$=id=>document.getElementById(id),sb=_sb;
  const p=new URLSearchParams(location.search);
  let rows=[],user=null,failed=false,busy=false;
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt=(v,options={weekday:'short',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})=>new Date(v).toLocaleString(undefined,options);
  const date=v=>fmt(v+'T12:00:00',{day:'numeric',month:'short',year:'numeric'});
  const symbol=(n,c)=>new Intl.NumberFormat(undefined,{style:'currency',currency:c==='USD'?'USD':'EUR',maximumFractionDigits:2}).format(n);
  const avatar=t=>{let src='';try{const u=new URL(t.avatar_url);if(u.protocol==='https:')src=u.href;}catch{}return src?'<img class="avatar" alt="" src="'+esc(src)+'">':'<span class="avatar" aria-hidden="true">'+esc((t.full_name||'Tutor').split(/\s+/).slice(0,2).map(s=>s[0]).join(''))+'</span>';};
  for(const [id,k] of [['course','q'],['university','university'],['exam','exam']])$(id).value=p.get(k)||'';
  $('exam').min=E.localDate();
  function links(){
    const q={q:$('course').value.trim(),university:$('university').value.trim(),exam:$('exam').value};
    $('requestLink').href=E.link('find-tutors.html',{...q,prep:'group'},'#request');$('privateLink').href=E.link('find-tutors.html',{...q,prep:'private'});
  }
  function draw(){
    links();const q=E.norm($('course').value),u=E.norm($('university').value),d=$('exam').value,k=$('kind').value;
    let list=rows.filter(s=>(!q||E.norm(s.subject).includes(q))&&(!u||E.norm(s.meta.university).includes(u))&&(!d||s.meta.examDate===d)&&(!k||s.meta.kind===k));
    if($('sort').value==='price')list.sort((a,b)=>a.currency===b.currency?a.price_per_student-b.price_per_student:a.currency.localeCompare(b.currency));
    $('count').textContent=failed?'Sessions could not be loaded':list.length+' '+(list.length===1?'session':'sessions')+(rows.length?' available':' currently listed');
    $('sessionGrid').innerHTML=list.length?list.map(s=>{
      const profile='tutor-profile.html?id='+encodeURIComponent(s.tutor_id),full=s.seats>=s.max_students;
      const own=s.tutor_id===user?.id, existing=s.ownSeat;
      return '<article class="session-card" id="session-'+esc(s.id)+'"><div class="card-top"><span class="type">'+esc(E.types[s.meta.kind])+'</span><div class="price">'+esc(symbol(s.price_per_student,s.currency))+'<small>per student</small></div></div><div><h3>'+esc(s.subject)+'</h3><p class="uni">'+esc(s.meta.university)+'</p></div><div class="tutor">'+avatar(s.tutor)+'<div><a href="'+esc(profile)+'">'+esc(s.tutor.full_name)+'</a><small>View tutor profile</small></div></div><div class="facts"><div><span>Session</span><b>'+esc(fmt(s.starts_at))+'</b></div><div><span>Exam date</span><b>'+esc(date(s.meta.examDate))+'</b></div><div><span>Duration</span><b>'+esc(s.duration_minutes)+' min · Online</b></div><div><span>Language</span><b>'+esc(s.meta.language)+'</b></div></div><div><strong>What you’ll cover</strong><p class="topics">'+esc(s.meta.topics)+'</p></div><div class="card-bottom"><span class="seat">'+esc(s.seats)+' / '+esc(s.max_students)+' paid seats</span><button class="ep-btn" data-reserve="'+esc(s.id)+'" '+(own||(full&&!existing)?'disabled':'')+'>'+(own?'Your session':existing?.status==='confirmed'?'View in Study Campus':existing?.status==='awaiting_payment'?'Complete payment':full?'Full':'Reserve a seat')+'</button></div></article>';
    }).join(''):'<div class="empty"><h3>'+(failed?'We couldn’t load exam sessions.':'No matching exam sessions yet.')+'</h3><p>'+(failed?'Reload to try again, or browse private tutors.':'Request your exact exam below, or find a private tutor for personalised preparation.')+'</p></div>';
  }
  $('examSearch').addEventListener('submit',e=>{e.preventDefault();draw();$('sessions').scrollIntoView({behavior:'smooth'});});
  ['course','university','exam'].forEach(id=>$(id).addEventListener('input',links));['kind','sort'].forEach(id=>$(id).addEventListener('change',draw));
  $('sessionGrid').addEventListener('click',async e=>{
    const b=e.target.closest('button[data-reserve]');if(!b||busy)return;
    const id=b.dataset.reserve;
    const existing=rows.find(r=>r.id===id)?.ownSeat;if(existing){location.href=GroupBooking.destination(existing);return;}
    if(!user){location.href='signin.html?redirect='+encodeURIComponent(E.link('exam-preparation.html',{session:id},'#sessions'));return;}
    busy=true;b.disabled=true;b.textContent='Reserving…';$('sessionNotice').textContent='';
    try{const seat=await GroupBooking.reserve(sb,user,id);location.href=GroupBooking.destination(seat);}catch(err){$('sessionNotice').textContent=err.message||'Could not reserve a seat. Please try again.';b.disabled=false;b.textContent='Reserve a seat';busy=false;}
  });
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

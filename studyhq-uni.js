/* Uni: a deterministic, opt-in campus walkthrough. No network/model calls.
 * PSUT recommended CS plan 2026–27, not a student's enrollment record.
 * https://psut.edu.jo/uploads/2026/12/2026-2027.pdf */
(function () {
  'use strict';
  const SOURCE = 'https://psut.edu.jo/uploads/2026/12/2026-2027.pdf';
  const plans = [
    ['11105 Introduction to Computing Sciences','20132 Calculus (1)','31122 English Language Communication Skills','31112 Arabic Language Communication Skills','20141 Physics (1)','20148 Physics (1) Lab'],
    ['11103 Structured Programming','11151 Structured Programming Lab','14120 Computational Statistics (1)','20133 Calculus (2)','22241 Digital Logic Design','31151 National Education'],
    ['11206 Object Oriented Programming','11253 Object Oriented Programming Lab','14220 Computational Statistics (2)','14221 Computational Statistics Lab','22342 Computer Organization and Assembly Language','20234 Linear Algebra','20134 Discrete Mathematics (1)'],
    ['11212 Data Structures and Introduction to Algorithms','11316 Theory of Computation','12343 Visual Programming','11323 Database Systems','11354 Database Systems Lab','20200 Technical Writing and Communication Skills'],
    ['11313 Algorithms Design and Analysis','11330 Artificial Intelligence','11331 Artificial Intelligence Lab','13477 Software Engineering','12243 Webpage Design and Internet Programming','12242 Webpage Design and Internet Programming Lab'],
    ['11335 Operating Systems','11355 Operating Systems Lab','11435 Data Communications and Computer Networks','11388 Industry Apprenticeship Practicum','11349 Ethics in Computing'],
    ['11493 Graduation Project 1','13428 Software Quality Assurance and Testing','22541 Computer Architecture','31256 Entrepreneurship and Innovation','31375 Life Skills','11464 Information Systems Security'],
    ['11494 Graduation Project 2','31251 Military Science','31162 Leadership and Societal Responsibility']
  ];
  const norm = x => String(x || '').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  function catalog(p) {
    const u = norm(p.university), major = norm(p.major || p.degree), degree = norm(p.degree);
    if (!/\b(bachelor|bsc|b sc|bs|b s|undergraduate)\b/.test(degree) || !['psut','princess sumaya university for technology','princess sumaya university'].includes(u) ||
        !/(^| )computer science( |$)/.test(major) || /\b(master|msc|m sc|phd|doctor|diploma)\b/.test(degree) ||
        !Number.isInteger(+p.year) || +p.year < 1 || +p.year > 4 || ![1,2].includes(+p.semester)) return [];
    return plans[(+p.year - 1)*2 + +p.semester - 1].slice();
  }
  function stage(S, quiz) {
    const course = !!((S.courses && S.courses.list || []).length);
    const exam = (S.follows || []).some(f => !!f.exam_date) || (S.exams || []).some(e => !!e.exam_date);
    const assignment = (S.items || []).some(i => i.kind === 'assignment' && i.due_at);
    const practice = !!quiz || (S.log || []).some(x => x.type === 'review' && +x.n > 0);
    const flags = [course,exam,assignment,practice];
    return { flags, next: flags.indexOf(false), count: flags.filter(Boolean).length };
  }
  let api, owner, guided = false, tour = -1, context = null, spot = null, lastTarget = '', result = null;
  const key = name => 'shq_uni_' + name + '_' + (api.demo ? 'demo' : api.S.uid);
  function get(name, fallback) { try { const x=localStorage.getItem(key(name)); return x === null ? fallback : JSON.parse(x); } catch(e) { return fallback; } }
  function put(name, value) { try { localStorage.setItem(key(name), JSON.stringify(value)); } catch(e) {} }
  function bind(a) { const id=a.demo?'demo':a.S.uid; if(owner!==id){owner=id;guided=false;tour=-1;context=null;result=null;} api=a; }
  const esc = s => api.esc(String(s || ''));
  const button = (action, label, cls='') => '<button type="button" class="uni-btn '+cls+'" data-uni="'+action+'">'+esc(label)+'</button>';
  function robot() { return '<span class="td-uni-robot" aria-hidden="true"><span class="td-uni-shadow"></span><span class="td-uni-bot"><span class="td-uni-antenna"></span><span class="td-uni-head"><span class="td-uni-visor"><i></i><i></i><em></em></span></span><span class="td-uni-body"><i></i></span></span></span>'; }
  const steps = ['Courses','Exam','Assignment','Quiz'];
  const messages = [
    ['Let’s get your semester ready.','I can look for a verified curriculum using your university and programme. You choose the courses you actually take.','Find my courses','catalog'],
    ['Your courses are ready!','What’s your next exam? Choose its course and date. I’ll open the right week in your planner.','Schedule an exam','exam'],
    ['Let’s stay ahead of deadlines.','Add an essay, assignment or project and its due date. I’ll show you where it lands in your planner.','Add an assignment','assignment'],
    ['Time to put your knowledge to work.','Open Quiz Me, add a lecture note or PDF, then build a practice quiz from your own material.','Practice a quiz','quiz']
  ];
  const tours = [
    ['#/today','.td-hero, .td-welcome, .td-v3 > section:first-child','Your daily launchpad','Today brings together your next tasks, upcoming deadlines and study progress.'],
    ['#/courses','#main .gd h1, #main .gd h2','Your course workspace','Open any course to see its materials, notes, deadlines and available tutoring.'],
    ['#/planner','#main .gd h1, #main .gd h2','Your week at a glance','Your scheduled exams and assignment due dates appear in the planner.'],
    ['#/learn','#sqRoot','Practice with your own notes','Add study material, build a quiz and review your actual results.']
  ];
  function message() {
    const s=stage(api.S,result || get('quiz',false));
    if(s.next<0) return ['Your campus is ready.','Check your study plan for the next task, or revisit your courses whenever you need.','Open my planner','planner'];
    return messages[s.next];
  }
  function view(a) {
    bind(a);
    if(get('hidden',false)) return '<section class="td-uni td-uni-mini uni-v2">'+robot()+'<span>Uni is here if you need a hand.</span>'+button('show','Show guidance')+'</section>';
    const s=stage(a.S,result || get('quiz',false)), m=message();
    return '<section class="td-uni td-uni-start uni-v2" aria-label="Uni campus companion">'+robot()+'<div class="uni-bubble"><div class="uni-kicker">UNI · YOUR CAMPUS GUIDE <span>'+s.count+'/4 ready</span></div><h2>'+esc(m[0])+'</h2><p class="uni-speech">'+esc(m[1])+'</p><div class="uni-progress">'+steps.map((x,i)=>'<span class="'+(s.flags[i]?'done':i===s.next?'current':'')+'">'+(s.flags[i]?'✓ ': '')+esc(x)+'</span>').join('')+'</div><div class="uni-actions">'+button(m[3],m[2],'primary')+(s.next===0?button('manual','Add manually'):button('catalog','Find more courses'))+button('tour','Take a tour')+'</div></div>'+button('hide','Maybe later','quiet')+'</section>';
  }
  function clearSpot() { if(spot)spot.classList.remove('uni-spot'); spot=null; }
  function after(a,r) {
    bind(a); clearSpot();
    let dock=document.getElementById('uniDock');
    if(dock)dock.remove();
    if(get('hidden',false)||(!guided&&tour<0))return;
    if(document.getElementById('sqRoom'))return;
    let t, title, copy, controls;
    if(tour>=0) {
      t=tours[tour]; if(location.hash!==t[0])return;
      title=t[2];copy=t[3];controls=button('tour-back','Back')+button('tour-next',tour===tours.length-1?'Finish tour':'Next','primary');
    } else {
      if(r.today)return;
      if(!['course','courses','planner','learn'].includes(r.name)){stop();return;}
      const m=message();
      title=context?context.title:m[0]; copy=context?context.copy:r.name==='learn'?'Use Add material or Write a question to build a quiz. Your answers determine the result.':m[1];
      controls=(context&&context.course?button('course-link','Open course'): '')+(r.name==='learn'&&m[3]==='quiz'?'':button(m[3],m[2],'primary'))+button('today','Back to Today');
      t=[location.hash,r.name==='learn'?'#sqRoot':'#main .gd h1, #main .gd h2'];
    }
    let target=document.querySelector(t[1]);
    if(tour<0&&r.name==='planner'&&context&&context.date){const entry=Array.from(document.querySelectorAll('[data-date]')).find(el=>el.dataset.date===context.date);if(entry)target=entry.closest('.gd-day')||entry;}
    if(target){spot=target;target.classList.add('uni-spot');const k=location.hash+'|'+t[1]+'|'+(context&&context.date||'');if(k!==lastTarget){lastTarget=k;target.scrollIntoView({block:'nearest',behavior:'auto'});}}
    dock=document.createElement('aside');dock.id='uniDock';dock.className='uni-dock';dock.setAttribute('aria-label','Uni guidance');
    dock.innerHTML='<div class="uni-dock-top"><span class="uni-face" aria-hidden="true">••</span><div><div class="uni-kicker">UNI '+(tour>=0?' · '+(tour+1)+' / '+tours.length:'')+'</div><strong>'+esc(title)+'</strong></div>'+button('stop','×','quiet')+'</div><p class="uni-speech">'+esc(copy)+'</p><div class="uni-actions">'+controls+'</div>';
    document.body.appendChild(dock);
  }
  function saved(kind,label,date) {
    guided=true; tour=-1;
    const n=kind==='course'?'Course saved':kind==='exam'?'Exam scheduled':'Assignment saved';
    context={title:n,copy:kind==='course'?label+' is ready. Open its workspace or schedule your next exam.':label+' is on your planner for '+date+'. You can now plan your next step.',date:date||null,course:kind==='exam'?label:null};
    if(kind==='assignment')context.course=null;
  }
  function quizResult(right,total){ if(!api||!total)return;result={right,total};put('quiz',true);if(guided){context={title:'Practice complete!',copy:right+' of '+total+' answered correctly. Revisit missed questions or return to Today.'};} }
  function openCatalog() {
    const d=document.createElement('dialog');d.className='uni-modal';d.setAttribute('aria-labelledby','uniCatalogTitle');
    const p=api.S.profile||{}, pref=get('semester',{}), yr=String(pref.year||p.year_of_study||'');
    d.innerHTML='<form><header><div><div class="uni-kicker">SET UP YOUR SEMESTER</div><h2 id="uniCatalogTitle">Find your courses</h2></div>'+button('close-catalog','×','quiet')+'</header><p>Confirm your programme and semester. We only suggest courses from a documented curriculum, never assume enrollment.</p><label>University<input name="university" maxlength="150" value="'+esc(pref.university||p.university)+'" placeholder="University name" required></label><div class="uni-form-grid"><label>Degree<input name="degree" maxlength="100" value="'+esc(pref.degree||p.degree)+'" placeholder="e.g. Bachelor of Science" required></label><label>Major / programme<input name="major" maxlength="100" value="'+esc(pref.major||p.major)+'" placeholder="e.g. Computer Science"></label><label>Year of study<select name="year" required><option value="">Choose year</option>'+[1,2,3,4,5,6].map(i=>'<option '+(yr===String(i)?'selected':'')+'>'+i+'</option>').join('')+'</select></label><label>Semester within year<select name="semester" required><option value="">Choose semester</option>'+[1,2].map(i=>'<option '+(+pref.semester===i?'selected':'')+'>'+i+'</option>').join('')+'</select></label></div><button class="uni-btn primary" type="submit">Find courses</button><div class="uni-catalog-results" aria-live="polite"></div><div class="uni-actions">'+button('close-catalog','Cancel')+button('catalog-manual','Add manually')+'</div></form>';
    const f=d.querySelector('form'), out=d.querySelector('.uni-catalog-results'); let found=[], selection=null;
    f.addEventListener('input',e=>{if(e.target.name&&e.target.name!=='pick'){found=[];selection=null;out.innerHTML='';}});
    f.addEventListener('submit',e=>{e.preventDefault();selection=Object.fromEntries(new FormData(f));found=catalog(selection);
      if(!found.length){out.innerHTML='<p>No verified semester plan is available for this combination yet. Add your own courses or import your university timetable.</p>'+button('catalog-manual','Add a course')+button('ical','Import timetable');return;}
      const known=api.S.follows.map(c=>c.course_code);out.innerHTML='<div class="uni-source"><strong>PSUT · Computer Science · 2026–27</strong><a href="'+SOURCE+'" target="_blank" rel="noopener noreferrer">Official study plan ↗</a></div><p>Recommended courses, not enrollment. Select only your actual courses; electives can be added manually.</p>'+found.map((label,i)=>{const exists=known.some(k=>api.H.courseKey(k)===api.H.courseKey(label)||k.split(' ')[0]===label.split(' ')[0]);return '<label class="uni-pick"><input type="checkbox" name="pick" value="'+i+'" '+(exists?'disabled checked':'')+'><span>'+esc(label)+(exists?' · already added':'')+'</span></label>';}).join('')+button('import','Add selected courses','primary')+'<p class="uni-error" role="status"></p>';
    });
    d.addEventListener('click',async e=>{const b=e.target.closest('[data-uni]');if(!b)return;const act=b.dataset.uni;if(act==='close-catalog'){d.close();return;}if(act==='catalog-manual'||act==='ical'){d.close();guided=true;act==='ical'?api.uni.ical():api.uni.openCourse();return;}if(act!=='import'||!selection)return;const selected=Array.from(out.querySelectorAll('input:checked:not(:disabled)')).map(x=>found[+x.value]);const err=out.querySelector('.uni-error');if(!selected.length){err.textContent='Select at least one course.';return;}b.disabled=true;const details=selection;try {await api.uni.importCourses(selected);put('semester',{university:details.university,degree:details.degree,major:details.major,year:details.year,semester:details.semester});d.close();saved('course',selected.length+' selected courses');api.uni.go('#/courses');}catch(ex){err.textContent='Some courses may have saved. Search again to see what’s already added.';b.disabled=false;api.render();}});
    d.addEventListener('close',()=>d.remove(),{once:true});document.body.appendChild(d);d.showModal();
  }
  function stop(){guided=false;tour=-1;context=null;clearSpot();const d=document.getElementById('uniDock');if(d)d.remove();}
  function action(act) {
    if(act==='hide'){put('hidden',true);stop();api.render();return;}
    if(act==='show'){put('hidden',false);api.render();return;}
    if(act==='stop'){stop();return;}
    if(act==='tour'){guided=true;context=null;tour=0;api.uni.go(tours[0][0]);return;}
    if(act==='tour-next'||act==='tour-back'){tour+=act==='tour-next'?1:-1;if(tour<0)tour=0;if(tour>=tours.length){stop();api.uni.go('#/today');}else api.uni.go(tours[tour][0]);return;}
    guided=true;tour=-1;
    const previous=context;context=null;
    if(act==='catalog')openCatalog();
    else if(act==='manual')api.uni.openCourse();
    else if(act==='exam'||act==='assignment')api.uni.openQuick(act);
    else if(act==='quiz')api.uni.go('#/learn');
    else if(act==='planner')api.uni.go('#/planner');
    else if(act==='today'){stop();api.uni.go('#/today');}
    else if(act==='course-link'&&previous)api.uni.go(api.courseHref(api.H.courseKey(previous.course)));
  }
  if(typeof document!=='undefined'){
    document.addEventListener('click',e=>{const b=e.target.closest('[data-uni]');if(!b||b.closest('.uni-modal')||!api)return;action(b.dataset.uni);});
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!document.querySelector('dialog[open]')&&!document.getElementById('sqRoom'))stop();});
  }
  window.StudyUni={catalog,stage,view,after,saved,quizResult};
})();

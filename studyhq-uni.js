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
  // Every stop points to an existing control; nothing is automatically saved or booked.
  const tours = [
    {id:'today',route:'#/today',target:'.td-welcome [data-act="td-plan"]',title:'Your daily launchpad',copy:'My study plan takes you to the tasks that matter today. Quick add captures an exam or deadline without leaving Today.'},
    {id:'courses',route:'#/courses',target:'#main [data-act="add-course"]',title:'Your courses',copy:'Add your actual courses or import your timetable. Each course has its own notes, exams, materials and tutoring.'},
    {id:'library',route:'#/library',target:'#sl-add, #sl-em [data-new="file"], #sl-list [data-new="file"]',fallback:'#sl-wall',title:'Your academic library',copy:'Choose a starter book or Add a file to save a lecture PDF, image or link. Your shelf keeps your course materials organised.'},
    {id:'sources',route:'#/sources',target:'#srcQ',title:'Find academic sources',copy:'Search a research question or essay topic. Filter for free full text, copy a citation or save a source to your library.'},
    {id:'quiz',route:'#/learn',target:'#sqRoot >>> .mat .bar [data-act="add"]',fallback:'#sqRoot',title:'Quiz Me',copy:'Add a note or study material and build a practice quiz. Your answers help you see what to review. Try it when you are ready.'},
    {id:'deadlines',route:'#/assignments',target:'#qaInput',title:'Exams & deadlines',copy:'Enter a deadline in your own words, choose its course and confirm the date. All your exams and assignments collect here.'},
    {id:'planner',route:'#/planner',target:'#main [data-act="week"][data-v="0"]',title:'Plan your week',copy:'Move between weeks and see your scheduled work and exams. Your daily study plan follows these dates.'},
    {id:'focus',route:'#/today',target:'.td-welcome [data-act="td-studio"]',title:'Focus Studio',copy:'Open a quiet study room, choose a focus interval and begin working. Finish the session to return here.'},
    {id:'tutoring',route:'#/sessions',target:'#main a[href="find-tutors.html"]',title:'Find academic support',copy:'Find a tutor for a course you need help with. Review the available tutors before choosing a lesson; Uni never books anything for you.'},
    {id:'progress',route:'#/progress',target:'#main [data-act="reflect"]',fallback:'#main .gd-acc button',title:'Your progress',copy:'See what you accomplished, record research and reflect on your week. Your actual activity matters, not invented mastery scores.'},
    {id:'requests',route:'#/requests',target:'#main a[href="find-tutors.html#request"]',title:'Subject requests & sessions',copy:'If you cannot find a tutor for your course, request the subject here. Your tutoring bookings and lessons live under My sessions.'}
  ];
  const steps = ['Courses','Exam','Assignment','Quiz'];
  const messages = [
    ['Let’s get your semester ready.','Find your programme’s documented course plan, then select the courses you actually take.','Find my courses','catalog'],
    ['Your courses are ready!','Choose a course and its next exam date. I’ll open the right week in your planner.','Schedule an exam','exam'],
    ['Stay ahead of deadlines.','Add an essay, assignment or project and its due date. I’ll show you where it lands in your planner.','Add an assignment','assignment'],
    ['Put your knowledge to work.','Add a lecture note or PDF in Quiz Me and practice from your own material.','Practice a quiz','quiz']
  ];
  const DAY=86400000;
  function dayNumber(v){if(!v)return null;if(typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)){const [y,m,d]=v.split('-').map(Number);return Date.UTC(y,m-1,d)/DAY;}const d=new Date(v);return Number.isFinite(d.getTime())?Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/DAY:null;}
  function recommendation(S, quiz, now=new Date()) {
    const s=stage(S,quiz), today=dayNumber(now), days=v=>{const d=dayNumber(v);return d===null?null:d-today;};
    if(S.itemsReady===false)return ['Your campus is loading','Your plan isn’t available yet. Check your courses when the connection is ready.','Open courses','courses'];
    if(!s.flags[0])return messages[0];
    const work=(S.items||[]).filter(i=>i.kind==='assignment'&&i.status!=='done'&&i.due_at&&days(i.due_at)!==null).sort((a,b)=>days(a.due_at)-days(b.due_at));
    const next=work[0], left=next?days(next.due_at):null;
    const exams=(S.exams||[]).concat(S.follows||[]).filter(e=>e.exam_date&&days(e.exam_date)!==null&&days(e.exam_date)>=0).sort((a,b)=>days(a.exam_date)-days(b.exam_date));
    const exam=exams[0], until=exam?days(exam.exam_date):null;
    if(next&&left<0)return ['Let’s adjust your study plan.',(next.title||'An assignment')+' is past its due date. Check what still needs to be done.','Review deadlines','deadlines'];
    if(exam&&until<=7&&(left===null||until<=left))return ['An exam is '+(until===0?'today':until===1?'tomorrow':'in '+until+' days')+'.',(exam.course_code||exam.title||'Your course')+' — make time to review your topics or plan a practice session.','Open exam calendar','deadlines'];
    if(next&&left<=3)return ['A deadline is '+(left===0?'today':left===1?'tomorrow':'in '+left+' days')+'.',(next.title||'Your assignment')+' is coming up. Review the date and plan your work.','Review deadlines','deadlines'];
    if(quiz&&typeof quiz==='object'&&quiz.total>=3&&quiz.right/quiz.total<.7&&quiz.at&&now.getTime()-quiz.at>=0&&now.getTime()-quiz.at<7*DAY)return ['Let’s revisit your last quiz.','You answered '+quiz.right+' of '+quiz.total+' correctly. Try reviewing your questions or find support for that course.','Review quiz material','quiz'];
    if(s.next===3&&(S.files||[]).some(f=>f.created_at&&days(f.created_at)>=-2&&days(f.created_at)<=0))return ['Turn your latest material into practice.','Open Quiz Me and choose the lecture material you recently added.','Practice a quiz','quiz'];
    if(s.next>=0)return messages[s.next];
    if(next&&/essay|research|paper|thesis|report/i.test(next.title||'')&&left<=14)return ['Working on '+(next.title||'an assignment')+'?','Find academic references and save the sources you choose to your library.','Find academic sources','sources'];
    const newest=(S.files||[]).filter(f=>f.created_at&&days(f.created_at)>=-2&&days(f.created_at)<=0).sort((a,b)=>new Date(b.created_at)-new Date(a.created_at))[0];
    if(newest)return ['New material in your library.','Revisit '+(newest.title||newest.name||'your latest file')+' or open it to continue reading.','Open library','library'];
    if(exam&&until<=14)return ['Prepare for your next exam.',(exam.course_code||exam.title||'Your course')+' is approaching. Check the planner and make a revision plan.','Open my planner','planner'];
    return ['Your campus is ready.','Check your study plan, practice a quiz or explore your library whenever you need.','Open my planner','planner'];
  }
  let api, owner, guided=false, tour=-1, context=null, spot=null, lastTarget='', result=null, expanded=false, ring=null, goal=null, libraryWatch=null;
  const key=name=>'shq_uni_'+name+'_'+(api.demo?'demo':api.S.uid);
  function get(name,fallback){try{const x=localStorage.getItem(key(name));return x===null?fallback:JSON.parse(x);}catch(e){return fallback;}}
  function put(name,value){try{localStorage.setItem(key(name),JSON.stringify(value));}catch(e){}}
  function bind(a){const id=a.demo?'demo':a.S.uid;if(owner!==id){owner=id;guided=false;tour=-1;context=null;result=null;expanded=false;goal=null;lastTarget='';}api=a;}
  const esc=s=>api.esc(String(s||''));
  const button=(action,label,cls='')=>'<button type="button" class="uni-btn '+cls+'" data-uni="'+action+'">'+esc(label)+'</button>';
  // The same original character appears in Today, the guide launcher and tour.
  function robot(mood='calm',interactive=false){
    const art='<span class="uni-character" data-mood="'+mood+'" aria-hidden="true"><span class="uni-char-halo"></span><span class="uni-char-shadow"></span><span class="uni-char-float"><span class="uni-char-aerial"><i></i></span><span class="uni-char-shell"><span class="uni-char-ear left"></span><span class="uni-char-ear right"></span><span class="uni-char-screen"><span class="uni-char-eyes"><i></i><i></i></span><span class="uni-char-mouth"></span></span></span><span class="uni-char-body"><i></i></span><span class="uni-char-arm left"></span><span class="uni-char-arm right"></span></span></span>';
    return interactive?'<button type="button" class="td-uni-robot uni-avatar" data-uni="avatar" aria-label="Talk to Uni" title="Talk to Uni">'+art+'</button>':'<span class="uni-avatar-static" aria-hidden="true">'+art+'</span>';
  }
  const goals={
    semester:{label:'Plan my semester',icon:'calendar',title:'Let’s organise your semester.',copy:'Start with your real courses, then add the dates that matter. Your planner will bring them together.',actions:[['catalog','Find my courses'],['manual','Add manually'],['planner','Open planner']]},
    study:{label:'Study for an exam',icon:'book',title:'Let’s prepare for your next exam.',copy:'Choose a course and schedule an exam, or practice questions from your lecture material.',actions:[['exam','Schedule an exam'],['quiz','Practice a quiz'],['courses','Open my courses']]},
    research:{label:'Work on an assignment',icon:'search',title:'Let’s find a starting point for your work.',copy:'Look up credible academic references, save them in your library, then add your submission deadline.',actions:[['sources','Find academic sources'],['library','Open library'],['assignment','Add an assignment']]},
    support:{label:'Get academic support',icon:'people',title:'You don’t have to study alone.',copy:'Find a tutor for your course, request a subject if you can’t find one, or review your study progress.',actions:[['find-tutor','Find tutoring'],['requests','Request a subject'],['progress','View my progress']]}
  };
  function goalIcon(name){
    const paths={calendar:'<rect x="3" y="5" width="18" height="16" rx="3"></rect><path d="M7 3v4m10-4v4M3 10h18m-13 5 2 2 4-4"></path>',book:'<path d="M12 7c-3-3-6-3-9-2v14c3-1 6-1 9 2 3-3 6-3 9-2V5c-3-1-6-1-9 2v14"></path>',search:'<circle cx="10.5" cy="10.5" r="6.5"></circle><path d="m16 16 5 5"></path>',people:'<circle cx="9" cy="8" r="3"></circle><path d="M3 20v-2a6 6 0 0 1 12 0v2m1-15a3 3 0 0 1 0 6m5 9v-2a6 6 0 0 0-3-5"></path>'};
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths[name]+'</svg>';
  }
  function goalChoices(){return '<div class="uni-goals" aria-label="Choose a study goal">'+Object.entries(goals).map(([id,g])=>'<button type="button" class="uni-goal" data-uni="goal-'+id+'" aria-pressed="'+(goal===id)+'">'+goalIcon(g.icon)+'<span>'+esc(g.label)+'</span></button>').join('')+'</div>';}
  function goalResponse(){if(goal==='menu')return '<div class="uni-response" aria-live="polite"><h2>What are we working on?</h2><p class="uni-speech">Choose a goal and I’ll guide you to the right place.</p><div class="uni-actions">'+button('goal-reset','Back to my recommendation','text-link')+'</div></div>';const g=goals[goal];return g?'<div class="uni-response" aria-live="polite"><h2>'+esc(g.title)+'</h2><p class="uni-speech">'+esc(g.copy)+'</p><div class="uni-actions">'+g.actions.map(([id,label],i)=>button(id,label,i===0?'primary':'secondary')).join('')+'</div><div class="uni-return">'+button('goal-reset','Back to my recommendation','text-link')+'</div></div>':'';}
  function quizState(){return result||get('quiz',false);}
  function message(){return recommendation(api.S,quizState());}
  function savedTour(){const x=get('tour_step',null);return Number.isInteger(x)&&x>=0&&x<tours.length?x:null;}
  function tourLabel(){return savedTour()!==null?'Resume tour':get('tour_done',false)?'Replay tour':'Take a tour';}
  function view(a){
    bind(a);
    const s=stage(a.S,quizState()),m=message(),hidden=get('hidden',false),compact=s.count===4&&!expanded;
    const mood=goal?'listening':s.count===4?'happy':m[3]==='deadlines'?'focused':'curious';
    if(hidden)return '<section class="td-uni td-uni-mini uni-v2">'+robot('calm',true)+'<span>Uni is here if you need a hand.</span>'+button('show','Show guidance')+'</section>';
    if(compact)return '<section class="td-uni td-uni-mini uni-v2 uni-ready">'+robot(mood,true)+'<div class="uni-compact-copy"><strong>'+esc(m[0])+'</strong><p>'+esc(m[1])+'</p></div><div class="uni-actions">'+button(m[3],m[2],'primary')+button('expand','Explore Uni')+button('tour',tourLabel())+'</div></section>';
    const setup=messages[s.next], extra=setup&&setup[3]!==m[3]?button(setup[3],setup[2]):s.next===0?button('manual','Add manually'):button('catalog','Find more courses');
    const progress='<div class="uni-setup" aria-label="Semester setup"><span>Semester setup <strong>'+s.count+'/4 ready</strong></span><div class="uni-setup-track" aria-hidden="true">'+s.flags.map((done,i)=>'<i class="'+(done?'done':i===s.next?'current':'')+'"></i>').join('')+'</div><span class="uni-visually-hidden">'+steps.map((x,i)=>x+': '+(s.flags[i]?'complete':'not completed')).join(', ')+'</span></div>';
    return '<section class="td-uni td-uni-start uni-v2 uni-interactive uni-refined" aria-label="Uni campus companion">'+robot(mood,true)+'<div class="uni-bubble"><div class="uni-kicker"><span class="uni-name">Uni <span>Campus guide</span></span></div><div class="uni-content"><div class="uni-conversation">'+
      (goal?goalResponse():'<div class="uni-response"><h2>'+esc(m[0])+'</h2><p class="uni-speech">'+esc(m[1])+'</p><div class="uni-actions">'+button(m[3],m[2],'primary')+extra+'</div></div>')+
      (!goal&&s.count<4?progress:'')+'</div><div class="uni-goal-panel">'+(goal==='menu'?'':'<div class="uni-goal-heading">'+(goal?'Change your goal':'I can also help you with')+'</div>')+goalChoices()+'<div class="uni-tour-link">'+button('tour',tourLabel(),'text-link')+'</div></div></div></div>'+button('hide',s.count===4?'Minimize':'Maybe later','quiet')+'</section>';

  }
  function clearSpot(){if(spot)spot.classList.remove('uni-spot');spot=null;if(ring)ring.remove();ring=null;}
  function targetFor(selector){
    const parts=selector.split(' >>> ');
    if(parts.length>1){const host=document.querySelector(parts[0]);return host&&host.shadowRoot?Array.from(host.shadowRoot.querySelectorAll(parts[1])).find(x=>x.getClientRects().length)||null:null;}
    return Array.from(document.querySelectorAll(parts[0])).find(x=>x.getClientRects().length)||null;
  }
  function placeRing(){
    if(!spot||!ring)return;
    const b=spot.getBoundingClientRect();
    if(!spot.isConnected||b.bottom<0||b.top>innerHeight||b.right<0||b.left>innerWidth){ring.hidden=true;return;}
    ring.hidden=false;
    const x=Math.max(2,b.left-5),y=Math.max(2,b.top-5),w=Math.max(0,Math.min(innerWidth-2,b.right+5)-x),h=Math.max(0,Math.min(innerHeight-2,b.bottom+5)-y);
    Object.assign(ring.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'});
  }
  function highlight(target,k){
    if(!target)return;
    spot=target;target.classList.add('uni-spot');
    if(k!==lastTarget){lastTarget=k;target.scrollIntoView({block:'center',behavior:'auto'});}
    ring=document.createElement('div');ring.className='uni-spot-ring';ring.setAttribute('aria-hidden','true');document.body.appendChild(ring);placeRing();
  }
  function disconnectLibraryWatch(){if(libraryWatch){libraryWatch.disconnect();libraryWatch=null;}}
  function positionDock(){
    const dock=document.getElementById('uniDock');
    if(!dock)return;
    if(spot&&innerWidth<=760&&spot.getBoundingClientRect().bottom>innerHeight*.57)dock.dataset.placement='top';
    else delete dock.dataset.placement;
  }
  function watchLibraryTarget(t){
    const library=document.querySelector('#main .sl');
    if(!library||typeof MutationObserver==='undefined')return;
    libraryWatch=new MutationObserver(()=>{
      if(tour<0||tours[tour]!==t||location.hash!==t.route)return;
      const next=targetFor(t.target)||targetFor(t.fallback);
      if(next===spot)return;
      clearSpot();
      if(next){highlight(next,'tour|'+t.id+'|'+(next.id||next.parentElement.id));positionDock();}
    });
    libraryWatch.observe(library,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','class']});
  }
  function stop(pause=false){disconnectLibraryWatch();if(pause&&tour>=0)put('tour_step',tour);guided=false;tour=-1;context=null;clearSpot();const d=document.getElementById('uniDock');if(d)d.remove();}
  const hints={
    courses:['Your course workspace','Select a course to see its notes, assignments, exams and tutoring.','Find more courses','catalog'],
    course:['Keep everything for this course together','Add materials, schedule dates or practice questions for this course.','Open library','library'],
    library:['Your academic library','Add a file or continue reading. To find more reading, use Find Sources.','Find sources','sources'],
    sources:['Find reliable academic references','Search for your topic, then save relevant results to your library.','Open library','library'],
    learn:['Practice at your own pace','Add material or write a question to build a quiz. Your answers determine the result.','Open library','library'],
    assignments:['All your deadlines','Confirm a course and date when adding work, then plan the week.','Open planner','planner'],
    planner:['Your week at a glance','Use the week controls to organise deadlines, classes and revision.','Back to Today','today'],
    progress:['Your study record','Review what you accomplished and reflect on what needs more practice.','Back to Today','today'],
    sessions:['Your tutoring sessions','Find support for a course, and manage any bookings here.','Subject requests','requests'],
    requests:['Can’t find a tutor?','Request the specific course or subject you need help with.','My sessions','sessions'],
    companion:['AI Companion is a separate tool','Uni guides you using your study records. The AI Companion is a separate optional feature.','Back to Today','today']
  };
  function after(a,r){
    bind(a);disconnectLibraryWatch();clearSpot();
    let dock=document.getElementById('uniDock');if(dock)dock.remove();
    if(get('hidden',false)||document.getElementById('sqRoom'))return;
    if(tour>=0&&location.hash!==tours[tour].route){stop(true);}
    if(tour<0&&!guided){
      if(r.today||!hints[r.name])return;
      dock=document.createElement('aside');dock.id='uniDock';dock.className='uni-dock uni-launcher';dock.setAttribute('aria-label','Open Uni guidance');
      dock.innerHTML='<button type="button" class="uni-launch-btn" data-uni="help" aria-label="Open Uni campus guide">' +robot('calm')+'<span>Uni guide</span></button>';
      document.body.appendChild(dock);return;
    }
    let title,copy,controls,label='';
    if(tour>=0){
      const t=tours[tour];title=t.title;copy=t.copy;label=' · Step '+(tour+1)+' / '+tours.length;
      const target=targetFor(t.target)||(t.fallback?targetFor(t.fallback):null);
      highlight(target,'tour|'+t.id);if(t.id==='library')watchLibraryTarget(t);
      controls='<div class="uni-tour-progress" role="progressbar" aria-label="Campus tour progress" aria-valuemin="0" aria-valuemax="'+tours.length+'" aria-valuenow="'+(tour+1)+'"><i style="width:'+((tour+1)/tours.length*100)+'%"></i></div><div class="uni-tour-actions">'+(tour>0?button('tour-back','Back'):'')+button('tour-pause','Pause','text-link')+button('tour-skip','Skip','text-link')+button('tour-next',tour===tours.length-1?'Finish tour':'Next','primary')+'</div>';
    }else{
      if(r.today)return;
      const m=context?message():hints[r.name]||message();
      title=context?context.title:m[0];copy=context?context.copy:m[1];
      const setup=messages[stage(api.S,quizState()).next];
      controls=(context&&context.course?button('course-link','Open course'):'')+button(m[3],m[2],'primary')+(context&&setup&&setup[3]!==m[3]?button(setup[3],setup[2]):'')+button('tour',tourLabel())+(m[3]!=='today'?button('today','Back to Today'):'');
      if(context&&context.date&&r.name==='planner'){const entry=Array.from(document.querySelectorAll('[data-date]')).find(el=>el.dataset.date===context.date);if(entry)highlight(entry.closest('.gd-day')||entry,'saved|'+context.date);}
    }
    dock=document.createElement('aside');dock.id='uniDock';dock.className='uni-dock'+(tour>=0?' uni-tour-dock':'');dock.setAttribute('aria-label','Uni guidance');
    dock.innerHTML='<div class="uni-dock-top">'+robot(tour>=0?'pointing':context?'happy':'curious')+'<div><div class="uni-kicker">Uni'+esc(label)+'</div><strong>'+esc(title)+'</strong></div><button type="button" class="uni-btn quiet" data-uni="'+(tour>=0?'tour-pause':'stop')+'" aria-label="'+(tour>=0?'Pause tour':'Close Uni')+'">×</button></div><p class="uni-speech">'+esc(copy)+'</p><div class="uni-actions">'+controls+'</div>';
    document.body.appendChild(dock);
    positionDock();
  }
  function saved(kind,label,date){
    guided=true;tour=-1;
    const n=kind==='course'?'Course saved':kind==='exam'?'Exam scheduled':'Assignment saved';
    context={title:n,copy:kind==='course'?label+(/^\d+ selected courses$/.test(label)?' are ready.':' is ready.')+' Open your course workspace or schedule your next exam.':label+' is on your planner for '+date+'. You can now plan your next step.',date:date||null,course:kind==='exam'?label:null};
  }
  function quizResult(right,total){if(!api||!total)return;result={right,total,at:Date.now()};put('quiz',result);if(guided){context={title:'Practice complete!',copy:right+' of '+total+' answered correctly. Revisit missed questions or return to Today.'};}}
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
    d.addEventListener('click',async e=>{const b=e.target.closest('[data-uni]');if(!b)return;const act=b.dataset.uni;if(act==='close-catalog'){d.close();return;}if(act==='catalog-manual'||act==='ical'){d.close();guided=true;act==='ical'?api.uni.ical():api.uni.openCourse();return;}if(act!=='import'||!selection)return;const selected=Array.from(out.querySelectorAll('input:checked:not(:disabled)')).map(x=>found[+x.value]);const err=out.querySelector('.uni-error');if(!selected.length){err.textContent='Select at least one course.';return;}b.disabled=true;const details=selection;try {await api.uni.importCourses(selected);put('semester',{university:details.university,degree:details.degree,major:details.major,year:details.year,semester:details.semester});d.close();saved('course',selected.length===1?'Your selected course':selected.length+' selected courses');api.uni.go('#/courses');}catch(ex){err.textContent='Some courses may have saved. Search again to see what’s already added.';b.disabled=false;api.render();}});
    d.addEventListener('close',()=>d.remove(),{once:true});document.body.appendChild(d);d.showModal();
  }
  const routes={courses:'#/courses',quiz:'#/learn',planner:'#/planner',deadlines:'#/assignments',library:'#/library',sources:'#/sources',sessions:'#/sessions',requests:'#/requests',progress:'#/progress'};
  function action(act){
    if(act==='avatar'){
      if(get('hidden',false))put('hidden',false);
      expanded=true;goal=goal?null:'menu';api.render();document.querySelector('.uni-avatar')?.focus({preventScroll:true});return;
    }
    if(act==='goal-reset'){goal=null;api.render();document.querySelector('.uni-avatar')?.focus({preventScroll:true});return;}
    if(act.startsWith('goal-')&&goals[act.slice(5)]){goal=act.slice(5);expanded=true;api.render();const title=document.querySelector('.uni-response h2');if(title&&window.matchMedia('(max-width: 760px)').matches){title.setAttribute('tabindex','-1');title.focus({preventScroll:true});title.scrollIntoView({block:'center',behavior:'auto'});}else document.querySelector('[data-uni="'+act+'"]')?.focus({preventScroll:true});return;}
    if(act==='hide'){put('hidden',true);expanded=false;goal=null;stop(true);api.render();return;}
    if(act==='show'){put('hidden',false);expanded=true;api.render();return;}
    if(act==='expand'){expanded=true;goal=null;api.render();return;}
    if(act==='help'){guided=true;context=null;api.render();return;}
    if(act==='stop'||act==='tour-pause'){stop(true);api.render();return;}
    if(act==='tour'){guided=true;context=null;goal=null;tour=savedTour()??0;put('tour_step',tour);api.uni.go(tours[tour].route);return;}
    if(['tour-next','tour-back','tour-skip'].includes(act)&&tour>=0){
      tour=Math.max(0,tour+(act==='tour-back'?-1:1));
      if(tour>=tours.length){put('tour_step',null);put('tour_done',true);stop();api.uni.go('#/today');}
      else{put('tour_step',tour);api.uni.go(tours[tour].route);}return;
    }
    guided=true;if(tour>=0)put('tour_step',tour);tour=-1;goal=null;
    const previous=context;context=null;
    if(act==='find-tutor'){stop();window.location.assign('find-tutors.html');}
    else if(act==='catalog')openCatalog();
    else if(act==='manual')api.uni.openCourse();
    else if(act==='exam'||act==='assignment')api.uni.openQuick(act);
    else if(routes[act])api.uni.go(routes[act]);
    else if(act==='today'){stop();api.uni.go('#/today');}
    else if(act==='course-link'&&previous)api.uni.go(api.courseHref(api.H.courseKey(previous.course)));
  }
  if(typeof document!=='undefined'){
    document.addEventListener('click',e=>{const b=e.target.closest('[data-uni]');if(!b||b.closest('.uni-modal')||!api)return;action(b.dataset.uni);});
    document.addEventListener('pointermove',e=>{
      const avatar=e.target.closest('.uni-avatar');if(!avatar||e.pointerType==='touch'||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
      const r=avatar.getBoundingClientRect(), eyes=avatar.querySelector('.uni-char-eyes');if(!eyes)return;
      eyes.style.setProperty('--look-x',Math.max(-3,Math.min(3,(e.clientX-r.left-r.width/2)/10))+'px');
      eyes.style.setProperty('--look-y',Math.max(-2,Math.min(2,(e.clientY-r.top-r.height/2)/12))+'px');
    });
    document.addEventListener('pointerout',e=>{const a=e.target.closest('.uni-avatar');if(a&&!a.contains(e.relatedTarget)){const eyes=a.querySelector('.uni-char-eyes');if(eyes){eyes.style.removeProperty('--look-x');eyes.style.removeProperty('--look-y');}}});
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!document.querySelector('dialog[open]')&&!document.getElementById('sqRoom')&&(guided||tour>=0)){stop(true);api.render();}});
    if(window.addEventListener){window.addEventListener('scroll',placeRing,true);window.addEventListener('resize',placeRing);}
  }
  window.StudyUni={avatar:()=>robot('happy',false),catalog,stage,recommendation,goalOptions:()=>Object.values(goals).map(g=>({label:g.label,actions:g.actions.map(a=>a.slice())})),tourStops:()=>tours.map(t=>({...t})),view,after,saved,quizResult};
})();

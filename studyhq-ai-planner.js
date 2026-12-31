/* AI Study Planner private preview. Model produces only day-offset suggestions.
 * Explicitly selected tasks are saved as normal owner-scoped study_items via the
 * existing store; no existing task/deadline is changed and no message is sent. */
(function(){
 'use strict';
 const enabled=new URLSearchParams(location.search).get('aiPreview')==='1';
 let api,dlg,state;
 const $=s=>dlg?.querySelector(s);
 const entry=a=>{api=a;return enabled?'<section class="aiq-entry"><div><h2>AI Study Planner</h2><p>Plan a week around your course, deadlines and available time. Paid Uni AI · Private preview. Your regular planner stays free.</p></div><button class="aiq-primary" type="button" data-aipl-open>Open AI Study Planner</button></section>':'';};
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
 const btn=(text,action)=>{const n=el('button',text,'aiq-primary');n.type='button';n.onclick=action;return n;};
 const access=d=>d?.available===true&&d.mode==='subscription'&&['starter','plus'].includes(d.plan)&&Number.isInteger(d.creditsRemaining)&&d.creditsRemaining>=0&&d.creditsIncluded===(d.plan==='starter'?100:250)&&d.creditsRemaining<=d.creditsIncluded&&Number.isInteger(d.remainingDay)&&d.remainingDay>=0&&Number.isInteger(d.remainingMonth)&&d.remainingMonth>=0;
 const eligible=d=>access(d)&&d.creditsRemaining>0&&d.remainingDay>0&&d.remainingMonth>0;
 const balance=d=>d.creditsRemaining+' of '+d.creditsIncluded+' credits remaining · '+d.remainingDay+' attempts available today';
 const sample=[{day:0,title:'Review supply and demand definitions',minutes:30,reason:'Refresh the core concepts before practice.'},{day:2,title:'Solve elasticity practice problems',minutes:45,reason:'Apply the lecture examples and review mistakes.'},{day:4,title:'Practice a short economics quiz',minutes:30,reason:'Check understanding before the next class.'}];
 async function invoke(body){
  if(!window._sb?.functions||!state||state.demo)throw Error('disabled');
  const r=await window._sb.functions.invoke('ai-syllabus-import',{body});if(r.error||!r.data)throw Error('unavailable');return r.data;
 }
 function notify(text){const n=$('#aiplMessage');if(n)n.textContent=text;}
 function busy(s,v){s.busy=v;$('[data-aipl-close]').disabled=v;}
 function date(s,offset=0){return s.api.H.iso(s.api.H.addDays(s.api.H.parseDay(s.start),offset));}
 function dateValid(s,v){
  try{const h=s.api.H,d=h.parseDay(v),now=h.startOfDay(new Date());return h.iso(d)===v&&d>=now&&d<=h.addDays(now,30);}catch{return false;}
 }
 function labelDay(s,i){return new Date(date(s,i)+'T12:00:00').toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'});}
 function courses(s){return (s.api.S.courses?.list||[]).filter(c=>c&&typeof c.key==='string'&&typeof c.label==='string'&&c.label.trim().length>0&&c.label.length<=120);}
 function course(s){return courses(s).find(c=>c.key===s.courseKey);}
 function capacity(s){
  if(!dateValid(s,s.start)||![30,60,90,120].includes(s.daily))return null;
  const h=s.api.H,S=s.api.S;
  const days=h.weekPlan({start:h.parseDay(s.start),items:S.items||[],exams:S.exams||[],tasksByExam:S.tasksByExam||{},sessions:S.sessions||[]});
  if(!Array.isArray(days)||days.length!==7||days.some(d=>!Number.isFinite(d.minutes)||d.minutes<0))return null;
  return days.map(d=>Math.max(0,Math.floor((s.daily-d.minutes)/15)*15));
 }
 function context(s){
  const c=course(s);if(!c)return '';
  const h=s.api.H,today=h.iso(new Date()),end=date(s,6),lines=['Course: '+c.label,'Plan window: '+s.start+' to '+end,'Upcoming deadlines and exams (from my Study Campus):'];
  (c.items||[]).filter(i=>i.kind==='assignment'&&i.status!=='done'&&i.due_at&&Number.isFinite(Date.parse(i.due_at))).sort((a,b)=>a.due_at.localeCompare(b.due_at)).slice(0,12).forEach(i=>lines.push('Assignment: '+String(i.title||'').slice(0,140)+' — '+h.iso(new Date(i.due_at))));
  (c.exams||[]).filter(e=>e.exam_date&&e.exam_date>=today).sort((a,b)=>a.exam_date.localeCompare(b.exam_date)).slice(0,8).forEach(e=>lines.push('Exam: '+String(e.title||c.label).slice(0,140)+' — '+e.exam_date));
  lines.push('My study goals: ');return lines.join('\n').slice(0,6000);
 }
 function update(s){
  if(state!==s||!$('#aiplGenerate'))return;
  const a=capacity(s),node=$('#aiplDays');node.replaceChildren();
  if(a)a.forEach((v,i)=>{const n=el('div');n.append(el('small',labelDay(s,i)),el('b',v+' min'));node.append(n);});
  $('#aiplGenerate').disabled=s.busy||!eligible(s.access)||!course(s)||!a||!a.some(n=>n>0)||$('#aiplContext').value.trim().length<20||!$('#aiplConsent').checked;
 }
 function configure(s){
  const body=$('#aiplBody');body.innerHTML='<p class="aiq-balance" id="aiplBalance"></p><form id="aiplForm"><label for="aiplCourse">Course</label><select id="aiplCourse"></select><div class="aiq-settings"><label>First day<input type="date" id="aiplStart"></label><label>Total study time per day<select id="aiplDaily"><option value="30">30 min</option><option value="60" selected>60 min</option><option value="90">90 min</option><option value="120">120 min</option></select></label></div><p class="aiq-small">Remaining time after planned work and booked lessons. No exact time of day is assigned.</p><div class="aipl-days" id="aiplDays"></div><label for="aiplContext">Course context and goals to send to Gemini</label><textarea id="aiplContext" rows="8" maxlength="6000" autocomplete="off" spellcheck="false"></textarea><p class="aiq-small">Edit or remove anything private. One credit per generated draft. You choose which tasks to add; nothing is changed automatically.</p><label class="aiq-consent"><input type="checkbox" id="aiplConsent"> I agree to send the displayed course context and daily time budget to Gemini.</label><button class="aiq-primary" id="aiplGenerate" type="submit" disabled>Generate weekly plan · 1 credit</button><p class="aiq-small" role="status" id="aiplMessage"></p></form>';
  $('#aiplBalance').textContent=balance(s.access);
  const list=courses(s),select=$('#aiplCourse');
  if(!list.length){body.replaceChildren(el('p','Add a course in Study Campus before making a plan.'));return;}
  list.forEach(c=>{const o=el('option',c.label);o.value=c.key;select.append(o);});
  s.courseKey=list[0].key;s.start=s.api.H.iso(new Date());s.daily=60;
  const start=$('#aiplStart');start.min=s.start;start.max=s.api.H.iso(s.api.H.addDays(s.api.H.startOfDay(new Date()),30));start.value=s.start;
  const ctx=$('#aiplContext');ctx.value=context(s);
  function changed(refresh){$('#aiplConsent').checked=false;if(refresh&&dateValid(s,s.start))ctx.value=context(s);update(s);}
  select.addEventListener('change',()=>{s.courseKey=select.value;changed(true);});
  start.addEventListener('change',()=>{s.start=start.value;changed(true);});
  $('#aiplDaily').addEventListener('change',()=>{s.daily=Number($('#aiplDaily').value);changed(false);});
  ctx.addEventListener('input',()=>changed(false));$('#aiplConsent').addEventListener('change',()=>update(s));
  $('#aiplForm').addEventListener('submit',e=>{e.preventDefault();generate(s);});update(s);
 }
 async function open(){
  if(!enabled||dlg||!api)return;
  state={api,uid:api.S.uid,demo:!!api.demo,busy:false,access:null,tasks:[]};const s=state;
  dlg=el('dialog',null,'aiq-dialog ph-no-capture');dlg.setAttribute('aria-labelledby','aiplTitle');
  dlg.innerHTML='<header class="aiq-head"><div><p>UNI AI · PRIVATE PREVIEW</p><h2 id="aiplTitle">AI Study Planner</h2></div><button type="button" data-aipl-close aria-label="Close AI Study Planner">×</button></header><div class="aiq-body" id="aiplBody"></div>';
  document.body.append(dlg);$('[data-aipl-close]').onclick=()=>{if(!s.busy)dlg.close();};dlg.addEventListener('cancel',e=>{if(s.busy)e.preventDefault();});dlg.addEventListener('close',()=>{dlg.remove();dlg=null;state=null;},{once:true});dlg.showModal();
  const body=$('#aiplBody');
  if(s.demo){s.start=s.api.H.iso(new Date());s.tasks=sample;body.append(el('p','Recorded example only. No model request, credits, or calendar writes.'),btn('View sample study plan',()=>showPlan(s)));return;}
  body.append(el('p','Checking your subscription and credit balance…'));
  try{s.access=await invoke({action:'plan_status'});}catch{s.access=null;}
  if(state!==s)return;body.replaceChildren();
  if(!eligible(s.access)){
   if(s.access?.state==='subscription_required'){
    body.append(el('p','AI Study Planner requires a paid Uni AI subscription. Your regular planner stays free.'));
    const a=el('a','Review Uni AI plans');a.href='#/ai';a.onclick=()=>dlg.close();body.append(a);
   }else if(access(s.access))body.append(el('p',balance(s.access)),el('p','Credit or safety limit reached. No extra charges.'));
   else body.append(el('p','AI Study Planner is not enabled for this account yet.'));
   return;
  }
  if(!s.api.S.itemsReady||!s.api.S.uid){body.append(el('p','Your Study Campus data is not ready. Reopen when your courses have loaded.'));return;}
  configure(s);
 }
 function validTasks(tasks,available){
  if(!Array.isArray(tasks)||tasks.length<1||tasks.length>14)return false;
  const used=Array(7).fill(0),seen=new Set();
  return tasks.every(t=>{
   if(!t||!Number.isInteger(t.day)||t.day<0||t.day>6||!Number.isInteger(t.minutes)||t.minutes<15||t.minutes%15!==0||
      typeof t.title!=='string'||t.title.trim().length<3||t.title.length>140||typeof t.reason!=='string'||t.reason.length>220||/[\u0000-\u001f\u007f]/.test(t.title+t.reason))return false;
   used[t.day]+=t.minutes;const key=t.day+'|'+t.title.trim().toLowerCase();if(seen.has(key)||used[t.day]>available[t.day])return false;seen.add(key);return true;
  });
 }
 async function generate(s){
  if(state!==s||s.demo||s.busy||!eligible(s.access)||!$('#aiplConsent').checked)return;
  const c=course(s),available=capacity(s),text=$('#aiplContext').value.trim();
  if(!c||!available||!available.some(n=>n>0)||text.length<20||text.length>6000)return;
  s.savedCourse={key:c.key,label:c.label};s.available=available;
  busy(s,true);update(s);$('#aiplForm').querySelectorAll('input,textarea,select').forEach(n=>n.disabled=true);notify('Preparing a study plan…');
  try{
   const r=await invoke({action:'plan',requestId:crypto.randomUUID(),consent:true,text,available});
   if(state!==s)return;if(r.mode!=='subscription'||r.reviewRequired!==true||!validTasks(r.tasks,available))throw Error('invalid');
   s.tasks=r.tasks.map(t=>({...t,selected:true}));
   let next;try{next=await invoke({action:'plan_status'});}catch{next=null;}if(state!==s)return;s.access=access(next)?next:null;
   showPlan(s);
  }catch{
   if(state!==s)return;s.access=null;$('#aiplConsent').checked=false;notify('Could not generate the plan. No automatic retry. Close and reopen to check your credit balance.');
  }finally{if(state===s){busy(s,false);$('#aiplForm')?.querySelectorAll('input,textarea,select').forEach(n=>n.disabled=false);update(s);}}
 }
 function showPlan(s){
  const body=$('#aiplBody');body.replaceChildren();
  if(s.demo)body.append(el('p','Recorded example only. Nothing will be saved.'));
  else body.append(el('p',s.access?balance(s.access):'Reopen to check your current credit balance.'),el('p','Review your proposed tasks. Select only tasks you want to add to your existing course. Deadlines, lessons and other tasks are unchanged.'));
  body.append(el('h3',s.demo?'Example weekly plan':s.savedCourse.label+' · weekly plan'));
  const list=el('div',null,'aipl-tasks');body.append(list);
  let save;
  s.tasks.forEach((t,i)=>{
   const row=el('label',null,'aipl-task'),box=el('input');box.type='checkbox';box.checked=s.demo||t.selected;box.disabled=s.demo;
   const content=el('div');content.append(el('small',labelDay(s,t.day)+' · '+t.minutes+' min'),el('b',t.title),el('p',t.reason));row.append(box,content);list.append(row);
   box.addEventListener('change',()=>{t.selected=box.checked;if(save)save.disabled=!s.tasks.some(q=>q.selected)||s.busy;});
  });
  const result=el('p',null,'aiq-small');result.id='aiplMessage';result.setAttribute('role','status');
  if(!s.demo){save=btn('Add selected tasks to my course',()=>savePlan(s,save));body.append(save);}
  body.append(btn('Close',()=>{if(!s.busy)dlg.close();}),result);
 }
 function duplicate(s,t){
  return (s.api.S.items||[]).some(i=>i.kind==='task'&&i.planned_for===date(s,t.day)&&
   (i.course_key||s.api.H.courseKey(i.course_label))===s.savedCourse.key&&String(i.title||'').trim().toLowerCase()===t.title.trim().toLowerCase());
 }
 async function savePlan(s,button){
  if(state!==s||s.demo||s.busy||s.savingAttempted||!s.api.S.itemsReady||!s.uid||s.api.S.uid!==s.uid)return;
  const c=course(s),selected=s.tasks.filter(t=>t.selected&&!duplicate(s,t)),available=capacity(s);
  if(!c||c.key!==s.savedCourse.key||c.label!==s.savedCourse.label||!available||!selected.length||!validTasks(selected,available)){
   notify('Course, time budget or tasks have changed. Nothing was added. Review the existing planner first.');return;
  }
  s.savingAttempted=true;busy(s,true);button.disabled=true;$('#aiplBody').querySelectorAll('input').forEach(n=>n.disabled=true);let confirmed=0;
  try{
   for(const t of selected){
    if(state!==s||s.api.S.uid!==s.uid||!course(s))throw Error('session_changed');
    // Never pass a model-generated row/id/URL to the database. Only approved
    // fixed task fields through the existing authenticated owner-scoped store.
    await s.api.addItem({kind:'task',title:t.title,course_label:s.savedCourse.label,planned_for:date(s,t.day),estimate_min:t.minutes,status:'todo'});
    confirmed++;
   }
   notify(confirmed+' task'+(confirmed===1?'':'s')+' added to '+s.savedCourse.label+'. No existing deadlines changed.');
   button.textContent='Tasks added';s.api.render();
  }catch{
   notify(confirmed+' task'+(confirmed===1?'':'s')+' confirmed saved. Another save may be uncertain. Check your Planner before trying again; no automatic retry.');
   button.textContent='Check your Planner';
  }finally{if(state===s)busy(s,false);}
 }
 if(enabled)document.addEventListener('click',e=>{if(e.target.closest('[data-aipl-open]'))open();});
 window.StudyAIPlanner={enabled,entry};
})();

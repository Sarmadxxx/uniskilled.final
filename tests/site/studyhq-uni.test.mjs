import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

function model() {
  const window = {}, localStorage = new Map();
  localStorage.getItem = key => localStorage.get(key) ?? null;
  localStorage.setItem = (key, value) => localStorage.set(key, value);
  const document = {addEventListener(){},querySelector(){return null;}};
  const ctx = {window,document,localStorage,setInterval:()=>0,clearInterval(){}};
  for (const f of ['studyhq-logic.js','studyhq-today.js']) vm.runInNewContext(readFileSync(new URL('../../'+f,import.meta.url),'utf8'),ctx);
  const H = window.StudyHQ, today = window.StudyToday;
  const S = {uid:'student-a', user:{full_name:'Lina'}, items:[], exams:[], tasksByExam:{}, timetable:[], sessions:[], files:[], courses:{list:[]}, dailyReady:true};
  const opened = [], api = {H,S,ui:{capacity:120,skipped:[]},T:(k,v)=>v,esc:s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;'),fmt:()=>'',mins:n=>n+' min',colorOf:()=> '#345678',keyOf:()=>'',courseHref:()=> '#/courses',term:()=>null,today:{queue:()=>({total:0,minutes:0}),open:(...args)=>opened.push(args)},render(){}};
  const view = () => today.view(api).match(/<section class="td-uni[^]*?<\/section>/)[0];
  const act = (act,id) => today.act({dataset:{act,id}},api);
  return {H,S,api,view,act,opened};
}
test('Uni welcomes empty campus and points to the exact existing actions',()=>{
  const {view,act,opened} = model();
  let html = view();
  assert.match(html,/td-uni-start/); assert.match(html,/Add a course/); assert.match(html,/data-act="add-course"/);
  assert.match(html,/Add an exam/); assert.match(html,/Add an assignment/); assert.match(html,/href="#\/learn"/);
  act('td-uni-add','exam'); act('td-uni-add','assignment');
  assert.deepEqual(opened,[[null,'exam'],[null,'assignment']]);
});
test('Uni reacts to real course and task state; no fabricated quiz or deadline',()=>{
  const {H,S,view,api} = model();
  S.courses.list.push({label:'LAW 101',key:'law101',items:[],exams:[],sessions:[],tasks:[]});
  assert.match(view(),/Your course is in/);
  const d=H.addDays(new Date(),1);
  S.items.push({id:'i',kind:'assignment',title:'Essay',status:'todo',due_at:d.toISOString(),course_label:'LAW 101'});
  assert.match(view(),/Your next task is ready/);
  S.items[0].status='done';
  api.today.queue=()=>({total:3,minutes:5});
  assert.match(view(),/quiz questions ready/);
});
test('Uni collapse stays specific to a user and can be restored',()=>{
  const {S,view,act} = model();
  view(); act('td-uni-hide');
  assert.match(view(),/td-uni-mini/);
  S.uid='student-b'; assert.match(view(),/td-uni-start/);
  S.uid='student-a'; assert.match(view(),/td-uni-mini/);
  act('td-uni-show'); assert.match(view(),/td-uni-start/);
});

function v2() {
  const window={};
  vm.runInNewContext(readFileSync(new URL('../../studyhq-uni.js',import.meta.url),'utf8'),{window});
  return window.StudyUni;
}
test('verified PSUT catalogue differentiates years and semesters and never invents unsupported plans',()=>{
  const {catalog}=v2(), p={university:'Princess Sumaya University for Technology',degree:'BSc Computer Science',year:1,semester:1};
  assert.equal(catalog(p).length,6);
  assert.match(catalog(p)[0],/11105/);
  assert.match(catalog({...p,semester:2})[0],/11103/);
  assert.match(catalog({...p,year:2})[0],/11206/);
  for(const change of [{university:'Other university'},{degree:'MSc Computer Science'},{degree:'Bachelor of Science',major:'Engineering'},{semester:''},{year:5}])assert.equal(catalog({...p,...change}).length,0);
});
test('completion is based on actual persisted course and deadline data or completed review',()=>{
  const {stage}=v2(), S={courses:{list:[]},follows:[],exams:[],items:[],log:[]};
  assert.equal(stage(S).next,0);S.courses.list.push({label:'CS'});assert.equal(stage(S).next,1);
  S.follows.push({exam_date:'2027-01-03'});assert.equal(stage(S).next,2);
  S.items.push({kind:'assignment',due_at:'2027-01-04'});assert.equal(stage(S).next,3);
  assert.equal(stage(S,true).count,4);assert.equal(stage(S).count,3);
  S.log.push({type:'review',n:1});assert.equal(stage(S).next,-1);
});

test('Uni card markup closes the robot before the speech bubble and dismiss button',()=>{
  const {view}=v2(), api={demo:true,esc:s=>String(s),S:{courses:{list:[]},follows:[],exams:[],items:[],log:[]}};
  const html=view(api), stack=[], direct=[];
  for(const m of html.matchAll(/<(\/?)([a-z][a-z0-9-]*)([^>]*)>/gi)){
    const [,close,tag,attrs]=m;
    if(close){assert.equal(stack.pop(),tag,'balanced closing tag');}
    else {
      if(stack.length===1) direct.push([tag,attrs]);
      stack.push(tag);
    }
  }
  assert.deepEqual(stack,[],'all elements closed');
  assert.equal(direct.length,3,'robot, speech bubble and dismissal are direct siblings');
  assert.match(direct[0][1],/td-uni-robot/);
  assert.match(direct[1][1],/uni-bubble/);
  assert.match(direct[2][1],/data-uni="hide"/);
});

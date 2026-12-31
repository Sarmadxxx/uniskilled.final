import {test,expect,type Page} from '@playwright/test';
const scenario=(mode:string)=>`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/studyhq-ai-quiz.css"></head><body><main id="root"></main><section id="free">Regular planner</section><script src="/studyhq-logic.js"></script><script src="/studyhq-ai-planner.js"></script><script>
const mode=${JSON.stringify(mode)}, H=window.StudyHQ;window.__calls=[];window.__saves=[];let balance=100;
const today=H.iso(new Date()); const item={kind:'task',title:'Existing reading',planned_for:today,estimate_min:30,course_label:'ECON 101',status:'todo'};
const assignment={kind:'assignment',title:'Problem set',due_at:new Date(Date.now()+3*86400000).toISOString(),course_label:'ECON 101',status:'todo'};
const course={key:H.courseKey('ECON 101'),label:'ECON 101',items:[assignment],exams:[]};
const S={uid:'private-student',itemsReady:true,courses:{list:[course]},items:[item,assignment],exams:[],tasksByExam:{},sessions:[]};
window._sb={functions:{invoke:async(name,{body})=>{window.__calls.push({name,body});if(body.action==='plan_status'){
 if(mode==='denied')return {error:new Error('disabled')};if(mode==='unpaid')return {data:{mode:'subscription',state:'subscription_required'}};
 return {data:{available:true,mode:'subscription',remainingDay:20,remainingMonth:balance,plan:'starter',creditsIncluded:100,creditsRemaining:balance}};}
 if(mode==='failed')return {error:new Error('provider failed')};balance--;return {data:{available:true,mode:'subscription',reviewRequired:true,tasks:[{day:0,title:'Review concepts',minutes:30,reason:'Refresh core topics.'},{day:2,title:'Practice problem set',minutes:30,reason:'Prepare before the deadline.'}]}};
}}};const api={demo:mode==='demo',H,S,addItem:async row=>{window.__saves.push(row);S.items.push(row);return row;},render:()=>{}};
document.querySelector('#root').innerHTML=StudyAIPlanner.entry(api);
</script></body></html>`;
async function open(page:Page,mode:string,preview=true){
 await page.route('**/__ai-planner-fixture.html*',r=>r.fulfill({contentType:'text/html',body:scenario(mode)}));
 await page.goto('/__ai-planner-fixture.html'+(preview?'?aiPreview=1':''));
 if(preview)await page.getByRole('button',{name:'Open AI Study Planner'}).click();
}
const calls=(p:Page)=>p.evaluate(()=>(window as any).__calls);
const saves=(p:Page)=>p.evaluate(()=>(window as any).__saves);
test('ordinary planner remains free and never contacts AI',async({page})=>{
 await open(page,'paid',false);await expect(page.locator('#free')).toBeVisible();await expect(page.getByRole('button',{name:'Open AI Study Planner'})).toHaveCount(0);expect(await calls(page)).toEqual([]);
});
test('recorded example and unpaid account cannot generate or save',async({page})=>{
 await open(page,'demo');await page.getByRole('button',{name:'View sample study plan'}).click();await expect(page.getByRole('heading',{name:'Example weekly plan'})).toBeVisible();expect(await calls(page)).toEqual([]);expect(await saves(page)).toEqual([]);
 await open(page,'unpaid');await expect(page.getByText('AI Study Planner requires a paid Uni AI subscription.',{exact:false})).toBeVisible();
 await expect(page.getByRole('button',{name:/Generate weekly plan/})).toHaveCount(0);expect((await calls(page)).length).toBe(1);expect(await saves(page)).toEqual([]);
});
test('selected course context, existing work reduces capacity, consent and save only selected tasks',async({page})=>{
 await open(page,'paid');const generate=page.getByRole('button',{name:/Generate weekly plan/});
 await expect(page.locator('#aiplCourse option:checked')).toHaveText('ECON 101');await expect(page.locator('#aiplContext')).toHaveValue(/Problem set/);
 await expect(page.locator('#aiplDays').locator('b').first()).toHaveText('30 min');await expect(generate).toBeDisabled();
 await page.locator('#aiplConsent').check();await page.locator('#aiplContext').fill('Review the problem set and practice the course concepts.');await expect(generate).toBeDisabled();
 await page.locator('#aiplConsent').check();await generate.click();
 await expect(page.getByRole('heading',{name:'ECON 101 · weekly plan'})).toBeVisible();expect(await saves(page)).toEqual([]);
 const sent=await calls(page);expect(sent.map((c:any)=>c.body.action)).toEqual(['plan_status','plan','plan_status']);expect(sent[1].body.available).toEqual([30,60,60,60,60,60,60]);
 await page.locator('.aipl-task').filter({hasText:'Review concepts'}).locator('input').uncheck();
 await page.getByRole('button',{name:'Add selected tasks to my course'}).click();await expect(page.getByText('1 task added to ECON 101.',{exact:false})).toBeVisible();
 const rows=await saves(page);expect(rows).toHaveLength(1);expect(rows[0]).toMatchObject({kind:'task',title:'Practice problem set',course_label:'ECON 101',estimate_min:30,status:'todo'});expect(rows[0].due_at).toBeUndefined();expect(rows[0].planned_for).toMatch(/^\d{4}-\d{2}-\d{2}$/);
 await expect(page.getByRole('button',{name:'Tasks added'})).toBeDisabled();
});
test('provider failure disables retry; no automatic calendar write',async({page})=>{
 await open(page,'failed');await page.locator('#aiplConsent').check();const b=page.getByRole('button',{name:/Generate weekly plan/});await b.click();
 await expect(page.getByText('Could not generate the plan.',{exact:false})).toBeVisible();await expect(b).toBeDisabled();expect(await saves(page)).toEqual([]);expect((await calls(page)).length).toBe(2);
});
test('planner dialog fits light and dark phone and desktop',async({page})=>{
 await open(page,'paid');await expect(page.locator('#aiplContext')).toBeVisible();
 for(const mode of ['light','dark']){await page.evaluate(m=>document.documentElement.setAttribute('data-theme',m),mode);const b=await page.getByRole('dialog').boundingBox();expect(b).not.toBeNull();expect(b!.x).toBeGreaterThanOrEqual(0);expect(b!.x+b!.width).toBeLessThanOrEqual(page.viewportSize()!.width+1);}
});
test('actual Study Campus Planner includes AI entry only with private flag',async({page})=>{
 await page.addInitScript(()=>localStorage.setItem('us_analytics_consent','no'));
 await page.goto('/studyhq.html?demo=1&design=campus&aiPreview=1#/planner');await expect(page.getByRole('button',{name:'Open AI Study Planner'})).toBeVisible({timeout:20000});
 await page.getByRole('button',{name:'Open AI Study Planner'}).click();await expect(page.getByRole('button',{name:'View sample study plan'})).toBeVisible();
 await page.goto('/studyhq.html?demo=1&design=campus#/planner');await expect(page.getByRole('button',{name:'Open AI Study Planner'})).toHaveCount(0);
});

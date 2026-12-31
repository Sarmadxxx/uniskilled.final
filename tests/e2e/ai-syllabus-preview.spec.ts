import { test, expect, type Page } from '@playwright/test';
const scenario = (mode:string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/quad.css"><style>body{margin:0;padding:20px;box-sizing:border-box;font-family:Arial,sans-serif;color:#14264c;background:#f2f5f8}*{box-sizing:border-box}#root.quad{position:relative;height:auto;min-height:0;overflow:visible;padding:0;background:transparent}#root .quad-syl{position:relative;inset:auto;width:auto;max-width:530px;max-height:none;overflow:visible;background:white;padding:22px;border-radius:16px;margin:auto}</style></head>
<body><main id="root" class="quad"></main><script src="/studyhq-syllabus-logic.js"></script><script src="/studyhq-syllabus.js"></script><script>
const scenario=${JSON.stringify(mode)},demo=scenario==='demo';window.__calls=[];window.__saves=0;
const extracted={semester:'Spring 2027',starts:null,weeks:[{n:1,title:'Algorithms',date:'2027-02-01'},{n:2,title:'Data structures',date:'2027-02-08'},{n:3,title:'Recursion',date:'2027-02-15'}],dates:[{title:'Midterm exam',date:'2027-03-01',kind:'exam',weight:30},{title:'Project',date:'2027-03-15',kind:'assignment',weight:40}]};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ctx={demo,esc,uid:'private-tester',courses:()=>[{key:'cs101',label:'CS 101'}],university:()=> 'Example University',items:()=>[],toast:()=>{},track:()=>{},render:()=>{document.querySelector('#root').innerHTML=StudySyllabus.card();},sb:{
from:()=>({select:()=>({eq:async()=>({data:[]})}),upsert:()=>{window.__saves++;throw Error('must not save during preview');}}),
rpc:async()=>({data:[]}),
functions:{invoke:async(name,{body})=>{window.__calls.push({name,body});if(name==='ai-subscription-billing'){if(body.action==='checkout')return {data:{sandbox:true,state:'checkout',url:'https://checkout.stripe.com/c/pay/cs_test_fixture'}};if(body.action==='portal')return {data:{sandbox:true,url:'https://billing.stripe.com/p/session/test_fixture'}};if(scenario==='sandbox-paid'||body.action==='refresh')return {data:{enabled:true,sandbox:true,state:'paid',plan:'starter',creditsIncluded:100,periodEndsAt:'2027-02-01T00:00:00Z'}};if(scenario==='sandbox-pending')return {data:{enabled:true,sandbox:true,state:'payment_pending',plan:'starter'}};return {data:{enabled:true,sandbox:true,state:'subscription_required'}};}if(body.action==='status')return scenario==='denied'?{error:Error('denied')}:scenario==='unpaid'?{data:{available:false,mode:'subscription',state:'subscription_required'}}:{data:{available:true,mode:scenario==='failed'?'subscription':scenario,remainingDay:3,remainingMonth:20,plan:'starter',creditsRemaining:99,creditsIncluded:100,periodEndsAt:'2027-02-01T00:00:00Z'}};if(scenario==='failed')return {error:Error('provider failed')};return {data:{reviewRequired:true,mode:scenario,extracted}};}}
}};StudySyllabus.load(ctx).then(()=>window.__ready=true);
</script></body></html>`;
const text='Spring 2027\nWeek 1: Introduction to Computing 2027-02-01\nWeek 2: Data structures\nMidterm exam: 2027-03-01 (30%)';
async function open(page:Page,mode:string,preview=true){
  await page.route('**/__ai-syllabus-fixture.html*',route=>route.fulfill({contentType:'text/html',body:scenario(mode)}));
  await page.goto('/__ai-syllabus-fixture.html'+(preview?'?aiPreview=1':''));
  await page.waitForFunction(()=>Boolean((window as any).__ready));
  await page.locator('button[data-syl=add]').click();
  await page.locator('#sylText').fill(text);
  await page.locator('button[data-syl=paste]').click();
}
const calls=(page:Page)=>page.evaluate(()=>(window as any).__calls);
const saves=(page:Page)=>page.evaluate(()=>(window as any).__saves);
test('ordinary syllabus import does not contact an AI endpoint',async({page})=>{
  await open(page,'subscription',false);
  await expect(page.locator('#syl-ai-preview')).toHaveCount(0);
  expect(await calls(page)).toEqual([]);
});
test('uninvited account retains free reader and no AI action',async({page})=>{
  await open(page,'denied');
  await expect.poll(async()=> (await calls(page)).length).toBe(1);
  await expect(page.getByText('Improve with AI',{exact:true})).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Save only for me'})).toBeVisible();
});
test('recorded demo sample has no provider request or save',async({page})=>{
  await open(page,'demo');await page.getByText('AI syllabus preview',{exact:true}).click();
  await page.getByRole('button',{name:'View sample extraction'}).click();
  await expect(page.getByText('Recorded example: Introduction to Computing')).toBeVisible();
  expect(await calls(page)).toEqual([]);expect(await saves(page)).toBe(0);
});
test('authorized synthetic mode does not send local syllabus text',async({page})=>{
  await open(page,'synthetic');await page.getByText('AI syllabus preview',{exact:true}).click();
  await page.getByRole('button',{name:'Run sample with Gemini'}).click();
  await expect(page.getByText('Live fictional sample: Introduction to Computing')).toBeVisible();
  const result=await calls(page);expect(result[1].body.action).toBe('sample');
  expect(result[1].body.text).toBeUndefined();expect(await saves(page)).toBe(0);
});
test('paid preview requires consent, keeps a private editable result, supports undo',async({page})=>{
  await open(page,'subscription');await page.getByText('Improve with AI',{exact:true}).click();
  const generate=page.getByRole('button',{name:'Generate AI draft'});
  await expect(generate).toBeDisabled();
  await page.locator('#sylAiText').fill(text+'\nRedacted example only');await page.locator('#sylAiConsent').check();
  await expect(generate).toBeEnabled();await generate.click();
  await expect(page.getByText('AI-assisted result.',{exact:true})).toBeVisible();
  await expect(page.locator('button[data-syl=save-share]')).toHaveCount(0);
  const result=await calls(page);expect(result[1].body.consent).toBe(true);
  expect(result[1].body.text).toContain('Redacted example only');expect(await saves(page)).toBe(0);
  await page.getByRole('button',{name:'Restore previous result'}).click();await expect(page.getByText('Improve with AI',{exact:true})).toBeVisible();
});
test('provider failure retains original form and makes no retry',async({page})=>{
  await open(page,'failed');await page.getByText('Improve with AI',{exact:true}).click();
  await page.locator('#sylAiConsent').check();await page.getByRole('button',{name:'Generate AI draft'}).click();
  await expect(page.getByText('AI could not finish this attempt.',{exact:false})).toBeVisible();
  await expect(page.getByRole('button',{name:'Save only for me'})).toBeVisible();
  expect((await calls(page)).length).toBe(2);expect(await saves(page)).toBe(0);
});
test('preview dialog fits viewport and consent control has normal size',async({page})=>{
  await open(page,'subscription');await page.getByText('Improve with AI',{exact:true}).click();
  await page.locator('#sylAiConsent').scrollIntoViewIfNeeded();
  const box=await page.locator('.syl-d').boundingBox(),checkbox=await page.locator('#sylAiConsent').boundingBox();
  expect(box).not.toBeNull();expect(checkbox).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);expect(box!.x+box!.width).toBeLessThanOrEqual(page.viewportSize()!.width+1);expect(checkbox!.width).toBeLessThanOrEqual(25);
});

test('unpaid account sees subscription plans, no free AI and no live checkout',async({page})=>{
 await open(page,'unpaid');await expect(page.getByRole('heading',{name:'Unlock UniSkilled AI'})).toBeVisible();
 await expect(page.getByText('100 credits per billing month')).toBeVisible();await expect(page.getByText('250 credits per billing month')).toBeVisible();
 await expect(page.getByRole('button',{name:'Generate AI draft'})).toHaveCount(0);
 await expect(page.getByText('Subscriptions are not available for purchase in this preview.')).toBeVisible();
 expect((await calls(page)).length).toBe(1);expect(await saves(page)).toBe(0);
});

async function openBillingFixture(page:Page,mode:string){
  await page.route('**/__ai-syllabus-fixture.html*',route=>route.fulfill({contentType:'text/html',body:scenario(mode)}));
  await page.goto('/__ai-syllabus-fixture.html?aiPreview=1&aiBillingSandbox=1');
  await page.waitForFunction(()=>Boolean((window as any).__ready));
  await page.getByRole('button',{name:'AI subscription sandbox'}).click();
}
test('sandbox checkout offers only paid monthly plans and navigates to hosted Stripe',async({page})=>{
  await openBillingFixture(page,'sandbox-unpaid');
  await expect(page.getByRole('heading',{name:'Choose your monthly plan'})).toBeVisible();
  await expect(page.getByText('100 credits each paid month')).toBeVisible();
  await expect(page.getByText('250 credits each paid month')).toBeVisible();
  await expect(page.getByText('Subscription test environment. No real payment or live AI access.')).toBeVisible();
  await page.route('https://checkout.stripe.com/**',r=>r.fulfill({contentType:'text/html',body:'<p>Simulated hosted Stripe checkout</p>'}));
  await page.getByRole('button',{name:'Choose Starter'}).click();
  await expect(page.getByText('Simulated hosted Stripe checkout')).toBeVisible();
  expect(page.url()).toContain('checkout.stripe.com/c/pay/cs_test_fixture');
});
test('sandbox pending status never grants credits until verified server refresh',async({page})=>{
  await openBillingFixture(page,'sandbox-pending');
  await expect(page.getByText('Waiting for a verified paid invoice. No credits granted yet.')).toBeVisible();
  await expect(page.getByText('test credits available')).toHaveCount(0);
  await page.getByRole('button',{name:'Check payment'}).click();
  await expect(page.getByRole('heading',{name:'Starter subscription confirmed'})).toBeVisible();
  await expect(page.getByText('test credits available')).toBeVisible();
  expect((await calls(page)).map((c:any)=>c.body.action)).toEqual(['status','refresh']);
});
test('sandbox paid entitlement is visibly test-only and portal is available',async({page})=>{
  await openBillingFixture(page,'sandbox-paid');
  await expect(page.getByText('Test credits do not unlock live Gemini.',{exact:false})).toBeVisible();
  await expect(page.getByRole('button',{name:'Manage subscription'})).toBeVisible();
  expect((await calls(page)).every((c:any)=>c.name==='ai-subscription-billing')).toBe(true);
});

const hub='/studyhq.html?demo=1&design=campus&aiPreview=1';
test('Uni AI plans page: opens from Campus AI, keeps the menu, and never takes a payment',async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('us_analytics_consent','no'));
  const wide=(page.viewportSize()?.width||0)>760;
  await page.goto(hub+'#/companion');
  await page.getByRole('link',{name:'See the plans'}).click({timeout:20000});
  await expect(page.getByRole('heading',{name:'A study aide for the whole term.'})).toBeVisible({timeout:20000});
  // The menu is the live one: no extra item, nothing renamed, Campus AI marked as the open page.
  await expect(page.locator('.quad-menu a[href="#/ai"]')).toHaveCount(0);
  await expect(page.locator('.quad-menu a[href="#/companion"]')).toHaveText('Campus AI');
  if(wide)await expect(page.locator('.quad-menu [data-quad=study] summary')).toHaveClass(/on/);
  else await expect(page.locator('.cp-tabbar a[href="#/companion"]')).toHaveAttribute('aria-current','page');
  await expect(page.getByRole('radio',{name:/Plus/})).toBeChecked();
  await expect(page.locator('.aip-total')).toContainText('€10.00');
  await page.getByRole('radio',{name:/Starter/}).check();
  await expect(page.locator('.aip-total')).toContainText('€5.00');
  await expect(page.locator('#aipSum')).toContainText('100 credits');
  await expect(page.getByText('Private preview. Payments are switched off.')).toBeVisible();
  await page.locator('[data-aip-pay]').click();
  await expect(page.getByRole('dialog',{name:'Payments are switched off'})).toContainText('Starter: €5.00 a month, 100 credits');
  await page.getByRole('button',{name:'Back to the plans'}).click();
  await expect(page.locator('.aip-dialog')).toBeHidden();
  expect(page.url()).toContain('#/ai');
});
test('Uni AI plans page states the credit rules and does not sell unbuilt tools as ready',async({page})=>{
  await page.goto(hub+'#/ai');
  const uses=page.locator('.aip-uses');
  await expect(uses).toContainText('A finished syllabus import',{timeout:20000});
  await expect(uses).toContainText('1 credit');await expect(uses).toContainText('20 import attempts a day');
  await expect(page.locator('.aip-later').getByText('Opening later')).toHaveCount(2);
  await expect(page.locator('.aip input:not([type=radio])')).toHaveCount(0);   // no card fields, ever
  for(const theme of ['light','dark']){
    await page.evaluate(t=>{if(t==='dark')document.documentElement.setAttribute('data-theme','dark');},theme);
    await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  }
});
test('the cookie banner never covers the subscribe button on a phone',async({page})=>{
  test.skip((page.viewportSize()?.width||0)>760,'phones only');
  await page.addInitScript(()=>localStorage.setItem('us_analytics_consent','no'));
  await page.goto(hub+'#/ai');await expect(page.locator('.aip-bar')).toBeVisible({timeout:20000});
  // The banner itself needs the analytics service, so a stand-in with its position is used.
  await page.evaluate(()=>{const b=document.createElement('div');b.id='us-consent';b.style.cssText='position:fixed;z-index:9999;left:16px;right:16px;height:150px';document.body.append(b);});
  await page.locator('[data-aip-pay]').click();
  await expect(page.locator('.aip-dialog')).toBeVisible();
});
test('next payment falls on the same day next month, or on its last day',async({page})=>{
  await page.goto(hub+'#/ai');await page.waitForFunction(()=>Boolean((window as any).StudyAIHub));
  expect(await page.evaluate(()=>[[2026,11,31],[2027,0,31],[2028,0,30],[2027,3,15]].map(d=>(window as any).StudyAIHub.nextPayment(new Date(d[0],d[1],d[2]))))).toEqual(['31 January','28 February','29 February','15 May']);
});
test('normal Study Campus does not expose private paid AI route',async({page})=>{
  await page.goto('/studyhq.html?demo=1&design=campus#/ai');
  await expect(page.locator('#hq .quad-menu')).toHaveCount(1,{timeout:20000});
  await expect(page.locator('.aip,.aip-entry')).toHaveCount(0);
  await expect(page.locator('a[href="#/ai"]')).toHaveCount(0);
});

test('Uni AI checkout button creates only the chosen sandbox checkout after explicit click',async({page})=>{
 const mode='sandbox-unpaid';
 const fixture=scenario(mode).replace('window.__calls.push({name,body});','window.__calls.push({name,body});await window.recordHubBilling(body);').replace('</body>','<script src="/studyhq-ai.js"></script><script>document.body.insertAdjacentHTML("beforeend",StudyAIHub.view({demo:false}));</script></body>');
 await page.route('**/__ai-syllabus-fixture.html*',route=>route.fulfill({contentType:'text/html',body:fixture}));
 let recorded:unknown[]=[];
 await page.exposeFunction('recordHubBilling', (x:unknown)=>{recorded.push(x);});
 await page.route('https://checkout.stripe.com/**',r=>r.fulfill({contentType:'text/html',body:'<p>Simulated hosted Stripe checkout</p>'}));
 await page.goto('/__ai-syllabus-fixture.html?aiPreview=1&aiBillingSandbox=1');
 await page.waitForFunction(()=>Boolean((window as any).__ready));
 await page.getByRole('radio',{name:/Plus/}).check();
 expect(await calls(page)).toEqual([]);
 await page.locator('[data-aip-pay]').click();
 await expect(page.getByText('Simulated hosted Stripe checkout')).toBeVisible();
 expect(recorded).toEqual([{action:'status'},{action:'checkout',plan:'plus'}]);
});

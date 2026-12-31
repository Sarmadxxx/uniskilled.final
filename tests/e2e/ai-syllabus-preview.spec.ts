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

test('private AI hub is discoverable in actual campus menu and clearly preview-only',async({page})=>{
  await page.goto('/studyhq.html?demo=1&design=campus&aiPreview=1#/ai');
  await expect(page.getByRole('heading',{name:'Your semester. In focus.'})).toBeVisible({timeout:20000});
  if ((page.viewportSize()?.width||0)>760){
    await expect(page.locator('.quad-menu a[href="#/ai"]')).toHaveAttribute('aria-current','page');
    await expect(page.locator('.quad-menu a[href="#/ai"]')).toContainText('UniSkilled AI');
  } else {
    await expect(page.locator('.cp-tabbar a[href="#/ai"]')).toBeVisible();
    await page.locator('.cp-tabbar button[data-cp="menu"]').click();
    await expect(page.locator('.quad-menu a[href="#/ai"]')).toBeVisible();
    await page.locator('.quad-menu a[href="#/ai"]').click();
  }
  await expect(page.getByText('Private preview.',{exact:true})).toBeVisible();
  await expect(page.locator('.aihub-mascot .uni-character')).toBeVisible();
  await expect(page.getByText('100 AI credits',{exact:true})).toBeVisible();
  await expect(page.getByText('250 AI credits',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Explore plans'}).click();
  await page.getByRole('button',{name:'Review Starter'}).click();
  await expect(page.getByRole('dialog',{name:'Starter subscription'})).toBeVisible();
  await expect(page.getByText('No real payment will be taken.',{exact:false})).toBeVisible();
  await page.getByRole('button',{name:'Continue to payment · €5.00'}).click();
  await expect(page.getByRole('dialog',{name:'Secure checkout preview'})).toBeVisible();
  await expect(page.getByText('Payment is disabled in this preview.')).toBeVisible();
  await page.getByRole('button',{name:'Return to plan review'}).click();
  await expect(page.getByRole('dialog',{name:'Starter subscription'})).toBeVisible();
  await page.getByRole('button',{name:'Back to plans'}).click();
  await page.getByRole('button',{name:'Review Plus'}).click();
  await expect(page.getByRole('dialog',{name:'Plus subscription'})).toBeVisible();
  await page.getByRole('button',{name:'Continue to payment · €10.00'}).click();
  await expect(page.getByRole('dialog',{name:'Secure checkout preview'})).toBeVisible();
  await expect(page.getByText('€10.00',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Back to plans'}).click();
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});
test('normal Study Campus does not expose private paid AI route',async({page})=>{
  await page.goto('/studyhq.html?demo=1&design=campus#/ai');
  await expect(page.locator('#hq .quad-menu')).toHaveCount(1,{timeout:20000});
  await expect(page.locator('.aihub')).toHaveCount(0);
  await expect(page.locator('a[href="#/ai"]')).toHaveCount(0);
});

test('hub review payment CTA creates only the chosen sandbox checkout after explicit click',async({page})=>{
 const mode='sandbox-unpaid';
 const fixture=scenario(mode).replace('window.__calls.push({name,body});','window.__calls.push({name,body});await window.recordHubBilling(body);').replace('</body>','<script src="/studyhq-ai.js"></script><script>document.body.insertAdjacentHTML("beforeend",StudyAIHub.view({demo:false}));</script></body>');
 await page.route('**/__ai-syllabus-fixture.html*',route=>route.fulfill({contentType:'text/html',body:fixture}));
 let recorded:unknown[]=[];
 await page.exposeFunction('recordHubBilling', (x:unknown)=>{recorded.push(x);});
 await page.route('https://checkout.stripe.com/**',r=>r.fulfill({contentType:'text/html',body:'<p>Simulated hosted Stripe checkout</p>'}));
 await page.goto('/__ai-syllabus-fixture.html?aiPreview=1&aiBillingSandbox=1');
 await page.waitForFunction(()=>Boolean((window as any).__ready));
 await page.getByRole('button',{name:'Review Plus'}).click();
 expect(await calls(page)).toEqual([]);
 await page.getByRole('button',{name:'Continue to payment · €10.00'}).click();
 await expect(page.getByText('Simulated hosted Stripe checkout')).toBeVisible();
 expect(recorded).toEqual([{action:'status'},{action:'checkout',plan:'plus'}]);
});

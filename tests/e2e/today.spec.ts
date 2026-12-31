// Study Campus: Today (#/today), the reading room, on the in-browser sample data (?demo=1), signed out.
// Checks the deadline order, ticking with Undo, "Not now", the day's agenda, Quick add (deadline, task, exam),
// opening a book at its saved page, a new student's first steps, dark mode, the picture for each time of day and small screens.
// Nothing here reaches the real database.
import { test, expect, type Page } from '@playwright/test';

let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', (e) => { if (!/ResizeObserver loop/i.test(e.message)) errors.push(e.message); });
  await page.addInitScript(() => { try { localStorage.setItem('us_analytics_consent', 'no'); } catch (e) { /* storage off */ } });
  await page.route(/posthog\.com|sentry\.io/, (route) => route.abort());
});
test.afterEach(() => { expect(errors).toEqual([]); });

// Wednesday 9 December 2026, 13:20 on the test machine's clock: classes before and after, a response due the next morning.
async function open(page: Page, time = '2026-12-09T13:20:00') {
  await page.clock.install({ time: new Date(time) });
  await page.goto('studyhq.html?demo=1');
  await expect(page.locator('.tdy h1')).toBeVisible({ timeout: 20000 });
}
const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
const progress = (page: Page) => page.locator('.td-metric').filter({ hasText: 'Tasks completed' }).locator('b, strong').first();

test('Deadline order: due by tomorrow first, then overdue, then today', async ({ page }) => {
  await open(page);
  await expect(page.locator('.tdy h1')).toHaveText('Good afternoon, Lina.');
  await expect(page.locator('#tdFocus')).toHaveText('Reading response, week 7');
  await expect(page.locator('.tdy .grp .gt').first()).toContainText('Overdue');
  await expect(page.locator('.tdy .grp').first().locator('.lt')).toHaveText('2 days late');
  await expect(page.locator('.tdy .grp .gt').nth(1)).toContainText('Planned for today');
  await page.locator('[data-act="td-all"]').click();
  await expect(page.locator('.tdy .grp .gt').last()).toContainText('Later');
  await noOverflow(page);
});

test('Ticking updates everything at once and can be undone, revision steps too', async ({ page }) => {
  await open(page);
  const start = await progress(page).textContent();
  await page.locator('.focus [data-act="td-done"]').click();
  await expect(page.locator('#tdToast')).toContainText('Done: Reading response, week 7');
  await expect(page.locator('#tdFocus')).not.toHaveText('Reading response, week 7');
  await expect(progress(page)).toHaveText(/^1 \/ /);
  await expect(page.locator('.td-upcoming')).not.toContainText('Reading response');
  await page.locator('#tdToast button').click();
  await expect(page.locator('#tdFocus')).toHaveText('Reading response, week 7');
  await expect(progress(page)).toHaveText(start!);
  const step = page.locator('.tdy .grp [data-step]').first(), name = await step.getAttribute('aria-label');
  await step.click();
  await expect(progress(page)).toHaveText(/^1 \/ /);
  await expect(page.locator('.tdy .grp').getByLabel(name!)).toHaveCount(0);
  await page.locator('#tdToast button').click();
  await expect(page.locator('.tdy .grp').getByLabel(name!)).toHaveCount(1);
});

test('Not now, choosing a task and folding a group', async ({ page }) => {
  await open(page);
  await page.locator('[data-act="td-later"]').click();
  await expect(page.locator('#tdFocus')).toHaveText('Lab 6 reflection');
  await page.locator('.tdy .grp .tx', { hasText: 'Outline essay arguments' }).click();
  await expect(page.locator('#tdFocus')).toHaveText('Outline essay arguments');
  const fold = page.locator('[data-act="td-fold"]').first(); await fold.click();
  await expect(page.locator('.tdy .grp').first().locator('ul')).toHaveCount(0);
});

test('The agenda moves between days', async ({ page }) => {
  await open(page);
  await expect(page.locator('.ag ol li')).toHaveCount(4);                  // three classes and Now
  await page.locator('.ag [aria-label="Next day"]').click();
  await expect(page.locator('.ag h2')).toHaveText('Tomorrow');
  await expect(page.locator('.ag')).toContainText('Reading response, week 7 due');
  await page.locator('.ag [data-act="td-day"][data-id="0"]').click();
  await expect(page.locator('.ag h2')).toHaveText('Today');
});

test('Quick add reads one line: deadline, task, exam; Undo removes it', async ({ page }) => {
  await open(page);
  const add = async (text: string) => { await page.locator('[data-act="quick-capture"]').click(); await page.locator('#tdText').fill(text); };
  await add('STAT essay due 15 Dec 20%');
  await expect(page.locator('#tdSay')).toContainText('Assignment: Essay');
  await page.locator('#dlgSave').click();
  await expect(page.locator('.td-upcoming')).toContainText('Essay');
  await page.locator('#tdToast button').click();
  await expect(page.locator('#tdToast')).toContainText('Undone');
  await add('Read chapter 8');
  await expect(page.locator('#dlgSave')).toBeDisabled();                   // a date is never guessed
  await page.locator('.td-seg [data-k="task"]').click(); await page.locator('#tdDate').fill('2026-12-09');
  await page.locator('#dlgSave').click();
  await expect(page.locator('.tdy .g2')).toContainText('Read chapter 8');
  await add('CS exam 20 Dec');
  await page.locator('#dlgSave').click();
  await expect(page.locator('.td-upcoming')).toContainText('CS 102');
  await add('STAT exam 20 Dec');
  await expect(page.locator('#tdSay')).toContainText('This replaces the exam date you saved for STAT 201');
  await page.locator('#dlgCancel').click();
  await page.locator('[data-act="quick-capture"]').click(); await page.locator('[data-qc="note"]').click();
  await expect(page.locator('#dlgSave')).toBeEnabled();                    // the note form is the usual one
});

test('Continue studying opens the book in the library', async ({ page }) => {
  await open(page);
  await expect(page.locator('.tdy')).toContainText('Page 186 of 412');
  await page.locator('.td-courses button', { hasText: 'Inference from Samples' }).click();
  await expect(page).toHaveURL(/#\/library/);
});

test('A new student gets three first steps, not an empty page', async ({ page }) => {
  await page.route(/studyhq-demo\.js/, async (route) => {
    const r = await route.fetch(); const body = await r.text();
    await route.fulfill({ response: r, body: body + '\n;(function(){var b=StudyHQDemo.build;StudyHQDemo.build=function(n){return Object.assign(b(n),{follows:[],items:[],exams:[],planner:[],tasksByExam:{},timetable:[],files:[],sessions:[],cardStates:{},log:[],term:null})}})();' });
  });
  await open(page);
  await expect(page.locator('.setup li')).toHaveCount(3);
  await page.locator('#tdCourse').fill('LAW 101'); await page.locator('.addc .btn').click();
  await expect(page.locator('.setup li').first()).toHaveClass('ok');
  await page.locator('.setup [data-act="td-add"], .focus [data-act="td-add"]').first().click();
  await page.locator('#tdText').fill('LAW 101 essay in 1 days'); await page.locator('#dlgSave').click();
  await expect(page.locator('#tdFocus')).toHaveText('Essay');
  await noOverflow(page);
});

// Reported 25 Dec 2026: after "Your list is clear", adding an exam still said nothing was waiting, and Note opened an unrelated bookshelf.
test('A clear list: an added exam is shown with its next step, and a note never leaves the student on another shelf', async ({ page }) => {
  await page.route(/studyhq-demo\.js/, async (route) => {
    const r = await route.fetch(); const body = await r.text();
    await route.fulfill({ response: r, body: body + `\n;(function(){var b=StudyHQDemo.build;StudyHQDemo.build=function(n){return Object.assign(b(n),{exams:[],planner:[],tasksByExam:{},timetable:[],sessions:[],follows:[{id:'f1',course_code:'STAT 201',course_key:'stat201',exam_date:null}],items:[{id:'z',kind:'task',title:'Old',status:'done',done_at:'2026-12-01T10:00:00Z',created_at:'2026-12-01T10:00:00Z',course_key:''}]})}})();` });
  });
  await open(page);
  await expect(page.locator('.focus h2')).toHaveText('Your list is clear.');
  await page.locator('.focus [data-act="td-add"]').click();
  await expect(page.locator('#tdOr')).toBeVisible();
  await page.locator('#tdText').fill('I have an exam due to 15 Jan');
  await expect(page.locator('#tdSay')).toContainText('Which exam is it?'); await expect(page.locator('#dlgSave')).toBeDisabled();
  await expect(page.locator('#tdOr')).toBeHidden();                        // a typed line cannot be thrown away by "Note"
  await page.locator('#tdText').fill('I have an exam in biology');
  await expect(page.locator('#tdSay')).toHaveText('Choose a date to save it.');
  await page.locator('#tdDate').fill('2027-01-15'); await page.locator('#tdDate').dispatchEvent('change');
  await expect(page.locator('#tdSay')).toContainText('Exam: Biology');
  await page.locator('#dlgSave').click();
  await expect(page).toHaveURL(/studyhq(\.html)?\?demo=1(#\/today)?$/);   // Today is where Study Campus opens, with or without its address
  await expect(page.locator('#tdFocus')).toHaveText('Biology');
  await expect(page.locator('.focus')).toContainText('In 37 days'); await expect(page.locator('.focus')).toContainText('No revision plan yet');
  await expect(page.locator('.focus a.btn')).toHaveAttribute('href', 'exam-planner.html?course=Biology&date=2027-01-15');
  await page.locator('.focus [data-act="td-add"]').click(); await page.locator('[data-qc="note"]').click();
  await page.locator('#fTitle').fill('My biology note'); await page.locator('#dlgSave').click();
  await expect(page).toHaveURL(/studyhq(\.html)?\?demo=1(#\/today)?$/);
  await expect(page.locator('#tdToast')).toContainText('Saved in your library');
  await page.locator('#tdToast button').click();
  await expect(page).toHaveURL(/#\/library/);
  await expect(page.locator('.sl')).toContainText('My biology note', { timeout: 20000 });
  await noOverflow(page);
});

test('Default Today ignores an old manual choice, changes automatically and keeps explicit routes', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('shq_today_v3_campus', 'night'));
  await open(page, '2026-12-09T16:59:30');
  await expect(page.locator('.td-campus-image')).toHaveAttribute('src', 'media/today/v3-campus-afternoon.webp');
  await expect(page.locator('[data-act="td-sky"]')).toHaveCount(0);
  await page.clock.fastForward(61000);
  await expect(page.locator('.td-campus-image')).toHaveAttribute('src', 'media/today/v3-campus-night.webp');
  await page.goto('studyhq.html?demo=1#/overview');
  await expect(page.locator('.quad')).toBeVisible();
  await page.goto('studyhq.html?demo=1');
  await expect(page.locator('.tdy h1')).toBeVisible();
});

for (const [name, time] of [['morning', '08:40'], ['afternoon', '13:20'], ['evening', '18:30'], ['night', '22:10']]) {
  test(`Library picture: ${name}`, async ({ page }) => {
    await open(page, `2026-12-09T${time}:00`);
    const img = page.locator('.td-campus-image');
    await expect(img).toHaveAttribute('src', `media/today/v3-campus${{ morning: '', afternoon: '-afternoon', evening: '-night', night: '-night' }[name]}.webp`);
    await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(900);
  });
}

for (const width of [320, 390, 768, 1024, 1440]) {
  test(`No sideways scroll at ${width}px, light and dark`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await open(page); await noOverflow(page);
    await page.locator('[data-act="theme"]').first().click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark'); await noOverflow(page);
  });
}

// Signed in, with a small pretend database: what is saved, where, and that a failed save changes nothing on the page.
test('Signed in: ticks and new work are saved to the student\'s own rows, and a failed save says so', async ({ page }) => {
  const UID = '00000000-0000-4000-8000-000000000002', mine = { user_id: UID, course_key: 'stat201', course_label: 'STAT 201', body: null, url: null, planned_for: null, weight_pct: 10, estimate_min: 60, done_at: null, created_at: '2026-12-01T09:00:00Z', library: null };
  const db: Record<string, any[]> = {
    users: [{ id: UID, full_name: 'Test Student' }], study_courses: [{ id: 'c1', name: 'STAT 201', course_key: 'stat201', exam_date: null, archived: false }],
    study_items: [{ ...mine, id: 'i1', kind: 'assignment', title: 'Problem set 1', status: 'todo', due_at: '2026-12-10T08:00:00Z' }],
    student_exams: [{ id: 'e1', title: 'Statistics midterm', course_code: 'STAT 201', course_key: 'stat201', exam_date: '2026-12-18', topics: [] }],
    exam_plan_tasks: [{ id: 't1', exam_id: 'e1', day: '2026-12-09', topic: 'Regression', kind: 'learn', done_at: null, unsure: false, created_at: '2026-12-01T09:00:00Z' }]
  };
  const writes: string[] = []; let broken = false;
  const u = { id: UID, email: 'student@example.com', aud: 'authenticated', role: 'authenticated', user_metadata: { role: 'student' }, app_metadata: {} };
  const token = ['test', Buffer.from(JSON.stringify({ sub: UID })).toString('base64url'), 'not-signed'].join('.');
  const session = { access_token: token, token_type: 'bearer', expires_in: 360000, expires_at: Math.floor(Date.parse('2027-06-01') / 1000), refresh_token: 'test-refresh', user: u };
  await page.addInitScript((v) => localStorage.setItem('sb-orghkbbohnabcietidiv-auth-token', v), JSON.stringify(session));
  await page.route(/supabase\.co\//, async (r) => {
    const q = r.request(), url = new URL(q.url()), table = url.pathname.split('/').pop()!, one = (q.headers()['accept'] || '').includes('vnd.pgrst.object');
    if (url.pathname.startsWith('/auth/v1/user')) return r.fulfill({ json: u });
    if (url.pathname.startsWith('/auth/v1')) return r.fulfill({ json: session });
    const rows = db[table] || [];
    if (['PATCH', 'POST', 'DELETE'].includes(q.method()) && /study_items|exam_plan_tasks/.test(table)) {
      if (broken) return r.fulfill({ status: 500, json: { message: 'down' } });
      const id = (url.searchParams.get('id') || '').replace('eq.', ''), owner = url.searchParams.get('user_id') || url.searchParams.get('student_id') || '';
      if (q.method() === 'POST') { const x = { ...mine, id: 'new1', status: 'todo', due_at: null, ...q.postDataJSON() }; rows.push(x); writes.push('add ' + x.kind + ' ' + x.user_id); return r.fulfill({ status: 201, json: x }); }
      const x = rows.find((y) => y.id === id); writes.push(`${q.method()} ${table} ${id} ${owner}`);
      if (q.method() === 'DELETE') { db[table] = rows.filter((y) => y !== x); return r.fulfill({ status: 204, body: '' }); }
      Object.assign(x, q.postDataJSON()); if (table === 'study_items') x.done_at = x.status === 'done' ? '2026-12-09T12:20:00Z' : null;
      return r.fulfill({ json: x });
    }
    return r.fulfill({ json: one ? rows[0] || null : rows });
  });
  await page.clock.install({ time: new Date('2026-12-09T13:20:00') });
  await page.goto('studyhq.html');
  await expect(page.locator('#tdFocus')).toHaveText('Problem set 1', { timeout: 20000 });
  broken = true; await page.locator('.focus [data-act="td-done"]').click();
  await expect(page.locator('#tdToast')).toContainText('didn’t save'); await expect(page.locator('#tdFocus')).toHaveText('Problem set 1');
  broken = false; await page.locator('.focus [data-act="td-done"]').click();
  await expect(page.locator('#tdFocus')).toHaveText('Revise: Regression');
  await page.locator('.focus [data-act="td-done"]').click();
  await expect(page.locator('.focus .why')).toHaveText('Done for today. Your next exam'); await expect(page.locator('.focus')).toContainText('All your revision steps are done.');
  await page.locator('#tdToast button').click(); await expect(page.locator('#tdFocus')).toHaveText('Revise: Regression');
  await page.locator('[data-act="quick-capture"]').click(); await page.locator('#tdText').fill('STAT essay due 11 Dec'); await page.locator('#dlgSave').click();
  await expect(page.locator('.td-upcoming')).toContainText('Essay');
  await page.locator('#tdToast button').click(); await expect(page.locator('.td-upcoming')).not.toContainText('Essay');
  expect(writes).toEqual([`PATCH study_items i1 eq.${UID}`, `PATCH exam_plan_tasks t1 eq.${UID}`, `PATCH exam_plan_tasks t1 eq.${UID}`, `add assignment ${UID}`, `DELETE study_items new1 eq.${UID}`]);
});

test('Uni imports verified courses, guides saved dates into the correct planner week and tours the real pages', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('shq_invited', '1'));
  await page.route(/studyhq-demo\.js/, async (route) => {
    const r = await route.fetch(); const body = await r.text();
    await route.fulfill({ response: r, body: body + '\n;(function(){var b=StudyHQDemo.build;StudyHQDemo.build=function(n){return Object.assign(b(n),{profile:{university:"Princess Sumaya University for Technology",degree:"BSc Computer Science",year_of_study:1},follows:[],items:[],exams:[],planner:[],tasksByExam:{},timetable:[],files:[],sessions:[],cardStates:{},log:[],term:null})}})();' });
  });
  await open(page);
  const uni = page.locator('.td-uni');
  await uni.getByRole('button', { name: 'Find my courses' }).click();
  const catalog = page.locator('.uni-modal');
  await catalog.locator('[name=semester]').selectOption('1');
  await catalog.getByRole('button', { name: 'Find courses', exact: true }).click();
  await expect(catalog).toContainText('Official study plan');
  await catalog.getByLabel('11105 Introduction to Computing Sciences').check();
  await catalog.getByRole('button', { name: 'Add selected courses' }).click();
  await expect(page).toHaveURL(/#\/courses/);
  await expect(page.locator('#main')).toContainText('Introduction to Computing Sciences');
  await page.locator('#uniDock').getByRole('button', { name: 'Schedule an exam' }).click();
  await page.locator('#tdCourseSel').selectOption({label:'11105 Introduction to Computing Sciences'});
  await page.locator('#tdDate').fill('2026-12-20');
  await page.locator('#dlgSave').click();
  await expect(page).toHaveURL(/#\/planner/);
  await expect(page.locator('.gd-days')).toContainText('Introduction to Computing Sciences');
  await expect(page.locator('#uniDock')).toContainText('Exam scheduled');
  await page.locator('#uniDock').getByRole('button', {name:'Add an assignment'}).click();
  await page.locator('#tdText').fill('Essay');
  await page.locator('#tdCourseSel').selectOption({label:'11105 Introduction to Computing Sciences'});
  await page.locator('#tdDate').fill('2026-12-11');
  await page.locator('#dlgSave').click();
  await expect(page.locator('.gd-days')).toContainText('Essay');
  await expect(page.locator('#uniDock')).toContainText('Assignment saved');
  await page.locator('#uniDock').getByRole('button', {name:'Back to Today'}).click();
  await expect(uni).toContainText('3/4 ready');
  await uni.getByRole('button', {name:'Take a tour'}).click();
  const dock = page.locator('#uniDock');
  await expect(page.locator('.td-welcome [data-act="td-plan"]')).toHaveClass(/uni-spot/);
  const stops = [
    ['courses', '#main [data-act="add-course"].uni-spot'],
    ['library', '#sl-add.uni-spot, #sl-em [data-new="file"].uni-spot, #sl-list [data-new="file"].uni-spot, #sl-wall.uni-spot'],
    ['sources', '#srcQ.uni-spot'],
    ['learn', '#sqRoot [data-act="add"].uni-spot, #sqRoot.uni-spot'],
    ['assignments', '#qaInput.uni-spot'],
    ['planner', '#main [data-act="week"][data-v="0"].uni-spot'],
    ['today', '.td-welcome [data-act="td-studio"].uni-spot'],
    ['sessions', '#main a[href="find-tutors.html"].uni-spot'],
    ['progress', '#main [data-act="reflect"].uni-spot, #main .gd-acc button.uni-spot'],
    ['requests', '#main a[href="find-tutors.html#request"].uni-spot']
  ];
  for (const [i, [route, target]] of stops.entries()) {
    await dock.getByRole('button', {name:'Next',exact:true}).click();
    await expect(page).toHaveURL(new RegExp('#/'+route+'$'));
    await expect(page.locator(target).first()).toBeVisible();
    await expect(dock).toContainText((i+2)+' / 11');
    if(route==='library'){
      await dock.getByRole('button',{name:'Pause',exact:true}).click();
      await expect(page.locator('.uni-launcher')).toBeVisible();
      await page.reload();
      await page.locator('.uni-launch-btn').click();
      await dock.getByRole('button',{name:'Resume tour'}).click();
      await expect(dock).toContainText('3 / 11');
      await expect(page.locator(target).first()).toBeVisible();
    }
  }
  await dock.getByRole('button', {name:'Finish tour'}).click();
  await expect(page).toHaveURL(/#\/today/);
  await expect(uni.getByRole('button',{name:'Replay tour'})).toBeVisible();
  await uni.getByRole('button', { name:'Maybe later' }).click();
  await expect(uni).toHaveClass(/td-uni-mini/);
  await page.reload();
  await expect(uni).toHaveClass(/td-uni-mini/);
  await uni.getByRole('button', {name:'Show guidance'}).click();
  await expect(uni).toHaveClass(/td-uni-start/);
});

test('Uni keeps its new-user card responsive in both themes and respects reduced motion', async ({ page }) => {
  await page.route(/studyhq-demo\.js/, async (route) => {
    const r = await route.fetch(); const body = await r.text();
    await route.fulfill({ response: r, body: body + '\n;(function(){var b=StudyHQDemo.build;StudyHQDemo.build=function(n){return Object.assign(b(n),{follows:[],items:[],exams:[],planner:[],tasksByExam:{},timetable:[],files:[],sessions:[],cardStates:{},log:[],term:null})}})();' });
  });
  await page.emulateMedia({reducedMotion:'reduce'});
  await open(page);
  for (const width of [320,390,768,1440]) {
    await page.setViewportSize({width,height:844});
    const card = page.locator('.td-uni');
    await expect(card).toBeVisible();
    // The speech bubble must be a sibling, never a child of the 84px robot.
    await expect(card.locator(':scope > .td-uni-robot')).toBeVisible();
    await expect(card.locator(':scope > .uni-bubble')).toBeVisible();
    await expect(card.locator('.td-uni-robot .uni-bubble')).toHaveCount(0);
    const geometry = await card.evaluate(el => {
      const c = el.getBoundingClientRect();
      const b = el.querySelector('.uni-bubble')!.getBoundingClientRect();
      const r = el.querySelector('.td-uni-robot')!.getBoundingClientRect();
      const dismiss=el.querySelector('[data-uni=hide]')!.getBoundingClientRect();
      return { card: c.width, bubble: b.width, robot: r.width,
        dismissContained:dismiss.left>=c.left&&dismiss.right<=c.right,
        contained: b.left >= c.left && b.right <= c.right && b.top >= c.top && b.bottom <= c.bottom };
    });
    expect(geometry.contained).toBeTruthy();
    expect(geometry.dismissContained).toBeTruthy();
    expect(geometry.bubble).toBeGreaterThan(geometry.card * .50);
    expect(geometry.robot).toBeGreaterThan(30);
    await noOverflow(page);
    expect(await card.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  }
  await page.locator('[data-act="theme"]').first().click();
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
  await expect(page.locator('.uni-char-float')).toHaveCSS('animation-name','none');
});

test('Uni character responds to student goals and links to real campus tools', async ({page})=>{
  await page.route(/studyhq-demo\.js/,async(route)=>{
    const r=await route.fetch();const body=await r.text();
    await route.fulfill({response:r,body:body+'\n;(function(){var b=StudyHQDemo.build;StudyHQDemo.build=function(n){return Object.assign(b(n),{follows:[],items:[],exams:[],planner:[],tasksByExam:{},timetable:[],files:[],sessions:[],cardStates:{},log:[],term:null})}})();'});
  });
  await open(page);
  const card=page.locator('.td-uni');
  await card.getByRole('button',{name:'Talk to Uni'}).click();
  await expect(card).toContainText('What are we working on?');
  await card.getByRole('button',{name:'Work on an assignment'}).click();
  await expect(card).toContainText('Let’s find a starting point');
  await expect(card.getByRole('button',{name:'Work on an assignment'})).toHaveAttribute('aria-pressed','true');
  await card.getByRole('button',{name:'Find academic sources'}).click();
  await expect(page).toHaveURL(/#\/sources/);
  await expect(page.locator('#srcQ')).toBeVisible();
  await page.locator('#uniDock').getByRole('button',{name:'Back to Today'}).click();
  await card.getByRole('button',{name:'Get academic support'}).click();
  await card.getByRole('button',{name:'Find tutoring'}).click();
  await expect(page).toHaveURL(/\/find-tutors(?:\.html)?(?:[?#]|$)/);
  await expect(page.locator('h1')).toContainText('Find the person who');
});

// Study Campus: Today (#/today) on the in-browser sample data (?demo=1), signed out: one thing to do now, the day in order,
// the next two weeks. Checks the order of work, that every link opens a real page at the right place, the study timer and the
// question after it, revision plans from a list of topics, Quick add, the study room, a new student's first steps and small screens.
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
  await page.goto('studyhq.html?demo=1#/today');
  await expect(page.locator('.tdy h1')).toBeVisible({ timeout: 20000 });
}
const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);

test('One thing first: due by tomorrow, then overdue, then today', async ({ page }) => {
  await open(page);
  await expect(page.locator('#tdFocus')).toHaveText('Reading response, week 7 is due tomorrow at 09:00.');
  await expect(page.locator('.tl .st.on')).toContainText('Reading response, week 7');
  await page.locator('.st .tx', { hasText: 'Lab 6 reflection' }).click();
  await expect(page.locator('#tdFocus')).toContainText('Lab 6 reflection was due');
  await expect(page.locator('.mat')).toContainText('Python');
  await noOverflow(page);
});

test('The day: classes stay where they are and study is placed only in free time', async ({ page }) => {
  await open(page, '2026-12-09T07:30:00');
  const rows = await page.locator('.tl > li:not(.gap):not(.nw)').evaluateAll((l) => l.map((x) => [x.className, x.querySelector('time')!.textContent!]));
  expect(rows.filter((r) => r[0].startsWith('fx')).map((r) => r[1])).toEqual(['08:15', '10:00', '14:00']);
  const m = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3);
  for (const [k, t] of rows) if (k.startsWith('st')) for (const [a, b] of [[495, 585], [600, 690], [840, 930]]) expect(m(t) >= b || m(t) < a).toBe(true);
  await page.selectOption('#tdCap', '60');
  await expect(page.locator('.day header p')).toContainText('1 h');
  await expect(page.locator('.day')).toContainText('More than fits today');
});

test('Ticking updates the page at once and can be undone, revision steps too', async ({ page }) => {
  await open(page);
  await page.locator('.acts [data-act="td-done"]').click();
  await expect(page.locator('#tdToast')).toContainText('Done: Reading response, week 7');
  await expect(page.locator('#tdFocus')).not.toContainText('Reading response');
  await expect(page.locator('.day')).toContainText('Done today');
  await page.locator('#tdToast button').click();
  await expect(page.locator('#tdFocus')).toContainText('Reading response, week 7');
  const step = page.locator('.day [data-step]').first(), name = await step.getAttribute('aria-label');
  await step.click();
  await expect(page.locator('.day').getByLabel(name!)).toHaveCount(0);
  await page.locator('#tdToast button').click();
  await expect(page.locator('.day').getByLabel(name!)).toHaveCount(1);
  await page.locator('[data-act="td-later"]').click();
  await expect(page.locator('#tdFocus')).toContainText('Lab 6 reflection');
});

test('Every link leads to the right place', async ({ page }) => {
  await open(page);
  const back = async () => { await page.goto('studyhq.html?demo=1#/today'); await expect(page.locator('.tdy h1')).toBeVisible({ timeout: 20000 }); };
  await page.locator('.mat [data-kind="file"]').first().click(); await expect(page).toHaveURL(/#\/library/); await back();
  await page.locator('.mat [data-kind="note"]').click(); await expect(page).toHaveURL(/#\/library/); await back();
  await page.locator('.mat [data-kind="quiz"]').click(); await expect(page).toHaveURL(/#\/learn/); await expect(page.locator('#main')).toContainText('1 / 3'); await back();
  await page.locator('.st .tx', { hasText: 'Confidence intervals' }).first().click();
  await expect(page.locator('#tdFocus')).toHaveText('Your Statistics II midterm is in 9 days.');
  await expect(page.locator('.mat [data-kind="tutor"]')).toContainText('Omar K.'); await page.locator('.mat [data-kind="tutor"]').click(); await expect(page).toHaveURL(/#\/sessions/); await back();
  await page.locator('.fx a').first().click(); await expect(page).toHaveURL(/#\/course\//); await back();
  await page.locator('.wks header a').click(); await expect(page).toHaveURL(/#\/assignments/); await back();
  await page.locator('.crs li a').first().click(); await expect(page).toHaveURL(/#\/course\//);
});

test('Start, pause, leave the page, finish: the answer updates the plan', async ({ page }) => {
  await open(page);
  await page.locator('[data-act="td-start"]').click();
  await expect(page.locator('.kick')).toHaveText('Studying now'); await expect(page.locator('#tdClock')).toHaveText(/^(50:00|49:5\d)$/);
  await page.clock.fastForward(12 * 60 * 1000); await expect(page.locator('#tdClock')).toHaveText(/^3[78]:/);
  await page.locator('[data-act="td-hold"]').click(); const held = await page.locator('#tdClock').textContent();
  await page.clock.fastForward(5 * 60 * 1000); await expect(page.locator('#tdClock')).toHaveText(held!);
  await page.locator('[data-act="td-hold"]').click();
  await page.locator('.mat [data-kind="file"]').first().click(); await expect(page).toHaveURL(/#\/library/);
  await expect(page.locator('.shq-timer')).toBeVisible(); await expect(page.locator('.shq-timer')).toContainText('Reading response');
  await page.locator('.shq-timer [data-stop]').click();
  await expect(page).toHaveURL(/#\/today/); await expect(page.locator('#tdFocus')).toHaveText('How far did you get?'); await expect(page.locator('.lead')).toContainText('You studied 1');
  await page.locator('[data-act="td-still"][data-id="30"]').click();
  await expect(page.locator('#tdToast')).toContainText('30 min left'); await expect(page.locator('.lead .ld')).toContainText('About 30 min of work');
  await page.locator('[data-act="td-start"]').click(); await page.clock.fastForward(31 * 60 * 1000);
  await expect(page.locator('#tdFocus')).toHaveText('How far did you get?');                  // the timer ran out
  await page.locator('[data-act="td-fin"]').click(); await expect(page.locator('#tdFocus')).not.toContainText('Reading response');
});

test('The study room opens over the page, keeps the timer and ends with the same question', async ({ page }) => {
  await open(page);
  await page.locator('[data-act="td-room"]').click();
  await expect(page.locator('dialog.srm')).toBeVisible({ timeout: 20000 }); await expect(page.locator('.srm-t')).toHaveText('Reading response, week 7');
  await page.locator('.srm [data-r="rooms"]').click(); await page.locator('.srm [data-r="room:forest"]').click();
  await page.locator('.srm [data-r="sky"]').click(); await page.locator('.srm [data-r="sky1:heavy"]').click(); await expect(page.locator('.srm [data-r="sky1:heavy"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.srm [data-r="snd"]').click(); await page.locator('.srm [data-r="mus:piano"]').click();
  await page.locator('.srm [data-r="snd"]').click();
  expect(await page.evaluate(() => { const d = document.querySelector('.srm-d')!.getBoundingClientRect(); return d.left >= 0 && d.right <= innerWidth && d.bottom <= innerHeight; })).toBe(true);
  await page.locator('.srm [data-r="back"]').click(); await expect(page.locator('dialog.srm')).toHaveCount(0); await expect(page.locator('.kick')).toHaveText('Studying now');
  await page.locator('[data-act="td-room"]').click(); await page.locator('.srm [data-r="fin"]').click();
  await expect(page.locator('#tdFocus')).toHaveText('How far did you get?');
});

test('Two weeks: a day opens beside the task, an exam shows its path', async ({ page }) => {
  await open(page);
  await page.locator('.strip button').nth(1).click();
  await expect(page.locator('.day h2')).toHaveText('Tomorrow'); await expect(page.locator('.day')).toContainText('Reading response, week 7 due');
  await page.locator('.strip .xm').first().click();
  await expect(page.locator('.path h3')).toHaveText('Statistics II midterm'); await expect(page.locator('.path')).toContainText('1 of 8 revision steps done');
  await page.locator('.day [data-act="td-day"][data-id="0"]').click(); await expect(page.locator('.day h2')).toHaveText('Your day');
});

test('Quick add reads one line: deadline, task, exam; Undo removes it', async ({ page }) => {
  await open(page);
  const add = async (text: string) => { await page.locator('[data-act="quick-capture"]').click(); await page.locator('#tdText').fill(text); };
  await add('STAT essay due 15 Dec 20%');
  await expect(page.locator('#tdSay')).toContainText('Assignment: Essay');
  await page.locator('#dlgSave').click();
  await expect(page.locator('.strip')).toContainText('Essay');
  await page.locator('#tdToast button').click();
  await expect(page.locator('#tdToast')).toContainText('Undone');
  await add('Read chapter 8');
  await expect(page.locator('#dlgSave')).toBeDisabled();                   // a date is never guessed
  await page.locator('.td-seg [data-k="task"]').click(); await page.locator('#tdDate').fill('2026-12-09');
  await page.locator('#dlgSave').click();
  await expect(page.locator('.day')).toContainText('Read chapter 8');
  await add('CS exam 20 Dec');
  await page.locator('#dlgSave').click();
  await expect(page.locator('.strip .xm').last()).toContainText('CS 102 exam');
  await add('STAT exam 20 Dec');
  await expect(page.locator('#tdSay')).toContainText('This replaces the exam date you saved for STAT 201');
  await page.locator('#dlgCancel').click();
  await page.locator('[data-act="quick-capture"]').click(); await page.locator('[data-qc="note"]').click();
  await expect(page.locator('#dlgSave')).toBeEnabled();                    // the note form is the usual one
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
  await page.locator('.setup [data-act="td-add"]').first().click();
  await page.locator('#tdText').fill('LAW 101 essay in 1 days'); await page.locator('#dlgSave').click();
  await expect(page.locator('#tdFocus')).toContainText('Essay is due');
  await noOverflow(page);
});

// Reported 25 Dec 2026: after "Your list is clear", adding an exam still said nothing was waiting, and Note opened an unrelated bookshelf.
test('A clear list: an added exam is shown with its next step, and a note never leaves the student on another shelf', async ({ page }) => {
  await page.route(/studyhq-demo\.js/, async (route) => {
    const r = await route.fetch(); const body = await r.text();
    await route.fulfill({ response: r, body: body + `\n;(function(){var b=StudyHQDemo.build;StudyHQDemo.build=function(n){return Object.assign(b(n),{exams:[],planner:[],tasksByExam:{},timetable:[],sessions:[],follows:[{id:'f1',course_code:'STAT 201',course_key:'stat201',exam_date:null}],items:[{id:'z',kind:'task',title:'Old',status:'done',done_at:'2026-12-01T10:00:00Z',created_at:'2026-12-01T10:00:00Z',course_key:''}]})}})();` });
  });
  await open(page);
  await expect(page.locator('#tdFocus')).toHaveText('Nothing is due today.');
  await page.locator('.lead [data-act="td-add"]').click();
  await expect(page.locator('#tdOr')).toBeVisible();
  await page.locator('#tdText').fill('I have an exam due to 15 Jan');
  await expect(page.locator('#tdSay')).toContainText('Which exam is it?'); await expect(page.locator('#dlgSave')).toBeDisabled();
  await expect(page.locator('#tdOr')).toBeHidden();                        // a typed line cannot be thrown away by "Note"
  await page.locator('#tdText').fill('I have an exam in biology');
  await expect(page.locator('#tdSay')).toHaveText('Choose a date to save it.');
  await page.locator('#tdDate').fill('2027-01-15'); await page.locator('#tdDate').dispatchEvent('change');
  await expect(page.locator('#tdSay')).toContainText('Exam: Biology');
  await page.locator('#dlgSave').click();
  await expect(page).toHaveURL(/#\/today/);
  await expect(page.locator('.lead')).toContainText('Your Biology exam is in 37 days. It has no revision plan yet.');
  await page.locator('.lead [data-act="td-go"]').click();
  await expect(page.locator('.path h3')).toHaveText('Biology exam');
  await page.locator('.path .btn').click(); await expect(page.locator('.path .err')).toHaveText('Write at least one topic.');
  await page.locator('#tdTopics').fill('cells, genetics, evolution'); await page.locator('.path .btn').click();
  await expect(page.locator('.path ol')).toContainText('Revise: Genetics'); await expect(page.locator('.path ol')).toContainText('Mock exam');
  await page.locator('.day [data-act="td-day"][data-id="0"]').click(); await expect(page.locator('#tdFocus')).toHaveText('Your Biology exam is in 37 days.');
  await page.locator('[data-act="quick-capture"]').click(); await page.locator('[data-qc="note"]').click();
  await page.locator('#fTitle').fill('My biology note'); await page.locator('#dlgSave').click();
  await expect(page).toHaveURL(/#\/today/);
  await expect(page.locator('#tdToast')).toContainText('Saved in your library');
  await page.locator('#tdToast button').click();
  await expect(page).toHaveURL(/#\/library/);
  await expect(page.locator('.sl')).toContainText('My biology note', { timeout: 20000 });
  await noOverflow(page);
});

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
  await page.goto('studyhq.html#/today');
  await expect(page.locator('#tdFocus')).toContainText('Problem set 1 is due tomorrow', { timeout: 20000 });
  broken = true; await page.locator('.acts [data-act="td-done"]').click();
  await expect(page.locator('#tdToast')).toContainText('didn’t save'); await expect(page.locator('#tdFocus')).toContainText('Problem set 1');
  broken = false; await page.locator('.acts [data-act="td-done"]').click();
  await expect(page.locator('.lead')).toContainText('revise regression');
  await page.locator('.acts [data-act="td-done"]').click();
  await expect(page.locator('#tdFocus')).toHaveText('You are done for today.');
  await page.locator('#tdToast button').click(); await expect(page.locator('.lead')).toContainText('revise regression');
  await page.locator('[data-act="quick-capture"]').click(); await page.locator('#tdText').fill('STAT essay due 11 Dec'); await page.locator('#dlgSave').click();
  await expect(page.locator('.strip')).toContainText('Essay');
  await page.locator('#tdToast button').click(); await expect(page.locator('.strip')).not.toContainText('Essay');
  expect(writes).toEqual([`PATCH study_items i1 eq.${UID}`, `PATCH exam_plan_tasks t1 eq.${UID}`, `PATCH exam_plan_tasks t1 eq.${UID}`, `add assignment ${UID}`, `DELETE study_items new1 eq.${UID}`]);
});

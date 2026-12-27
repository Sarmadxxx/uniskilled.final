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
  await page.goto('studyhq.html?demo=1#/today');
  await expect(page.locator('.tdy h1')).toBeVisible({ timeout: 20000 });
}
const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
const progress = (page: Page) => page.locator('.tdy .prog b');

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
  await expect(progress(page)).toHaveText(/^1 of /);
  await expect(page.locator('.ahead')).not.toContainText('Reading response');
  await page.locator('#tdToast button').click();
  await expect(page.locator('#tdFocus')).toHaveText('Reading response, week 7');
  await expect(progress(page)).toHaveText(start!);
  const step = page.locator('.tdy .grp [data-step]').first(), name = await step.getAttribute('aria-label');
  await step.click();
  await expect(progress(page)).toHaveText(/^1 of /);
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
  await expect(page.locator('.ahead')).toContainText('Essay');
  await page.locator('#tdToast button').click();
  await expect(page.locator('#tdToast')).toContainText('Undone');
  await add('Read chapter 8');
  await expect(page.locator('#dlgSave')).toBeDisabled();                   // a date is never guessed
  await page.locator('.td-seg [data-k="task"]').click(); await page.locator('#tdDate').fill('2026-12-09');
  await page.locator('#dlgSave').click();
  await expect(page.locator('.tdy .g2')).toContainText('Read chapter 8');
  await add('CS exam 20 Dec');
  await page.locator('#dlgSave').click();
  await expect(page.locator('.ahead > div').first()).toContainText('CS 102');
  await add('STAT exam 20 Dec');
  await expect(page.locator('#tdSay')).toContainText('This replaces the exam date you saved for STAT 201');
  await page.locator('#dlgCancel').click();
  await page.locator('[data-act="quick-capture"]').click(); await page.locator('[data-qc="note"]').click();
  await expect(page.locator('#dlgSave')).toBeEnabled();                    // the note form is the usual one
});

test('Continue studying opens the book in the library', async ({ page }) => {
  await open(page);
  await expect(page.locator('.shelf')).toContainText('Page 186 of 412');
  await page.locator('.shelf button', { hasText: 'Inference from Samples' }).click();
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

for (const [name, time] of [['morning', '08:40'], ['afternoon', '13:20'], ['evening', '18:30'], ['night', '22:10']]) {
  test(`Library picture: ${name}`, async ({ page }) => {
    await open(page, `2026-12-09T${time}:00`);
    const img = page.locator('.tdy .ph img');
    await expect(img).toHaveAttribute('src', `media/today/read-${name}.webp`);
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
  await page.goto('studyhq.html#/today');
  await expect(page.locator('#tdFocus')).toHaveText('Problem set 1', { timeout: 20000 });
  broken = true; await page.locator('.focus [data-act="td-done"]').click();
  await expect(page.locator('#tdToast')).toContainText('didn’t save'); await expect(page.locator('#tdFocus')).toHaveText('Problem set 1');
  broken = false; await page.locator('.focus [data-act="td-done"]').click();
  await expect(page.locator('#tdFocus')).toHaveText('Revise: Regression');
  await page.locator('.focus [data-act="td-done"]').click();
  await expect(page.locator('.focus h2')).toHaveText('That was the last one.');
  await page.locator('#tdToast button').click(); await expect(page.locator('#tdFocus')).toHaveText('Revise: Regression');
  await page.locator('[data-act="quick-capture"]').click(); await page.locator('#tdText').fill('STAT essay due 11 Dec'); await page.locator('#dlgSave').click();
  await expect(page.locator('.ahead')).toContainText('Essay');
  await page.locator('#tdToast button').click(); await expect(page.locator('.ahead')).not.toContainText('Essay');
  expect(writes).toEqual([`PATCH study_items i1 eq.${UID}`, `PATCH exam_plan_tasks t1 eq.${UID}`, `PATCH exam_plan_tasks t1 eq.${UID}`, `add assignment ${UID}`, `DELETE study_items new1 eq.${UID}`]);
});

test('The quiet study room: the live picture replaces the still one, rain and view can be changed, sound waits for a press', async ({ page }) => {
  await page.goto('studyhq.html?demo=1#/today');
  await page.locator('.td-welcome [data-act="td-studio"]').click();
  const d = page.locator('#tdStudio'); await expect(d).toHaveClass(/td-live/, { timeout: 60000 }); await expect(d.locator('canvas')).toHaveCount(1);
  const rain = d.locator('[data-act="td-rain"]'); await expect(rain).toHaveText('Gentle rain'); await rain.click(); await expect(rain).toHaveText('Heavy rain'); await rain.click(); await expect(rain).toHaveText('No rain'); await rain.click(); await expect(rain).toHaveText('Gentle rain');
  await d.locator('[data-act="td-scene-in"]').click(); await expect(d).toHaveAttribute('data-scene', 'tokyo');
  const sound = d.locator('[data-act="td-sound"]'); await expect(sound).not.toHaveAttribute('aria-pressed', 'true'); await sound.click(); await expect(sound).toHaveAttribute('aria-pressed', 'true'); await sound.click(); await expect(sound).toHaveAttribute('aria-pressed', 'false');
  await d.locator('[data-act="td-play"]').click(); await expect(d.locator('#tdTimer')).not.toHaveText('25:00', { timeout: 5000 });
  expect(await d.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1);
  await d.locator('[data-act="td-studio-close"]').first().click(); await expect(d).toBeHidden(); await expect(d.locator('canvas')).toHaveCount(0);
  await page.locator('.td-studio-banner [data-act="td-studio"]').click(); await expect(d).toHaveClass(/td-live/, { timeout: 60000 });
});

test('Without 3D graphics the study room still opens, with the still picture', async ({ page }) => {
  await page.addInitScript(() => { const o = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, k: string, ...r: unknown[]) { return /webgl/.test(k) ? null : (o as any).call(this, k, ...r); } as any; });
  await page.goto('studyhq.html?demo=1#/today');
  await page.locator('.td-welcome [data-act="td-studio"]').click();
  const d = page.locator('#tdStudio'); await expect(d.locator('#tdTimer')).toHaveText('25:00'); await page.waitForTimeout(1500);
  await expect(d).not.toHaveClass(/td-live/); expect(await d.evaluate((e) => getComputedStyle(e).backgroundImage)).toContain('forest-s.webp');
});

// Exam planner (27 Dec 2026): one exam at a time, the day's work beside a calendar of the whole plan.
// The database is simulated; no real data is touched.
import { test, expect, type Page } from '@playwright/test';
const UID = '00000000-0000-4000-8000-000000000003';
test.use({ timezoneId: 'Europe/Berlin' });
const wide = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

async function open(page: Page, rows: { exams?: any[]; tasks?: any[]; sessions?: any[] } = {}, query = '', dark = false) {
  const u = { id: UID, email: 's@example.com', aud: 'authenticated', role: 'authenticated', user_metadata: { role: 'student' }, app_metadata: {} };
  const session = { access_token: 'test', refresh_token: 'r', token_type: 'bearer', expires_in: 99999999, expires_at: 4102444800, user: u };
  await page.addInitScript(([v, d]) => { localStorage.setItem('sb-orghkbbohnabcietidiv-auth-token', v as string); localStorage.setItem('us_analytics_consent', 'no'); if (d) localStorage.setItem('shq_theme', '"dark"'); }, [JSON.stringify(session), dark] as const);
  await page.clock.setFixedTime(new Date('2026-12-28T09:00:00Z'));                       // a Monday
  await page.route(/posthog|sentry\.io/, (r) => r.abort());
  const db: Record<string, any[]> = { student_exams: rows.exams || [], exam_plan_tasks: rows.tasks || [], sessions: rows.sessions || [] }, writes: any[] = [], state = { broken: false };
  await page.route(/supabase\.co\//, (r) => {
    const q = r.request(), url = new URL(q.url()), table = url.pathname.split('/').pop()!, one = (q.headers()['accept'] || '').includes('vnd.pgrst.object');
    if (url.pathname.startsWith('/auth/v1')) return r.fulfill({ json: url.pathname.endsWith('/user') ? u : session });
    if (q.method() === 'GET') return r.fulfill({ json: one ? (db[table] || [])[0] || null : db[table] || [] });
    if (q.method() === 'HEAD') return r.fulfill({ status: 200, headers: { 'content-range': '*/0' } });
    if (!db[table]) return r.fulfill({ json: [] });
    if (state.broken) return r.fulfill({ status: 500, json: { message: 'down' } });
    const id = (url.searchParams.get('id') || '').replace('eq.', ''), body = q.postDataJSON();
    writes.push([q.method(), table, url.search, body]);
    if (q.method() === 'POST') { const made = [body].flat().map((b: any, i: number) => ({ id: `${table}-${db[table].length + i}`, done_at: null, unsure: false, ...b })); db[table].push(...made); return r.fulfill({ status: 201, json: one ? made[0] : made }); }
    if (q.method() === 'PATCH') db[table].filter((x) => x.id === id).forEach((x) => Object.assign(x, body));
    if (q.method() === 'DELETE') { const ex = (url.searchParams.get('exam_id') || '').replace('eq.', ''); db[table] = db[table].filter((x) => (ex ? x.exam_id !== ex || x.done_at : x.id !== id)); }
    return r.fulfill({ json: [] });
  });
  await page.goto('exam-planner.html' + query);
  return { db, writes, state };
}
const exam = { id: 'e1', title: 'Statistics <b>II</b>', course_code: 'STAT 201', course_key: 'stat201', exam_date: '2027-01-08', topics: ['Sampling', 'Regression'], study_days: [1, 2, 3, 4, 5] };
const task = (id: string, day: string, topic: string, kind: string, more = {}) => ({ id, exam_id: 'e1', day, topic, kind, done_at: null, unsure: false, ...more });
const tasks = () => [task('t1', '2026-12-24', 'Sampling', 'learn'), task('t2', '2026-12-28', 'Regression', 'learn'), task('t3', '2026-12-30', 'Sampling', 'review'), task('t4', '2027-01-07', 'Mock exam under timed conditions', 'practice')];

test('a first exam: the plan is drawn while typing, then saved exactly as drawn', async ({ page }) => {
  const { db } = await open(page);
  await expect(page.locator('#previewTitle')).toHaveText('Example of a plan');
  await expect(page.locator('#cancelBtn')).toBeHidden();
  await page.locator('#saveBtn').click();
  await expect(page.locator('#formErr')).toHaveText('Give the exam a name.');
  await page.fill('#fTitle', 'Calculus I'); await page.fill('#fDate', '2027-01-08'); await page.fill('#fTopics', 'Limits\nDerivatives\nIntegrals');
  await expect(page.locator('#previewTitle')).toHaveText('Your plan');
  await expect(page.locator('#previewMap .chip').first()).toContainText('Limits'); await expect(page.locator('#previewMap .cal .ex')).toHaveCount(1);
  const said = await page.locator('#preview').textContent();
  await page.locator('#saveBtn').click();
  await expect(page.locator('.tab.on strong')).toHaveText('Calculus I');
  expect(db.student_exams[0]).toMatchObject({ title: 'Calculus I', course_code: null, exam_date: '2027-01-08', topics: ['Limits', 'Derivatives', 'Integrals'], study_days: [1, 2, 3, 4, 5], student_id: UID });
  expect(said).toContain(`${db.exam_plan_tasks.length} tasks`);
  expect(db.exam_plan_tasks.every((t) => t.day < '2027-01-08' && t.student_id === UID && t.exam_id === db.student_exams[0].id)).toBe(true);
  await expect(page.locator('#dayTitle')).toHaveText('Today');
  await expect(page.locator('.day')).toContainText('Limits');
  await wide(page);
});

test('today, catching up, ticking, not sure, and a failed save', async ({ page }) => {
  const { db, state } = await open(page, { exams: [exam], tasks: tasks() });
  await expect(page.locator('.tab.on strong')).toHaveText('Statistics <b>II</b>');
  await expect(page.locator('.day h4')).toHaveText('Catch up');
  await expect(page.locator('.day .task')).toHaveCount(2);
  state.broken = true; await page.locator('#tk-t2').click();
  await expect(page.getByText('That didn’t save. Please try again.')).toBeVisible(); await expect(page.locator('#tk-t2')).not.toBeChecked();
  state.broken = false; await page.locator('#tk-t2').click();
  await expect(page.locator('.tab.on .prog')).toContainText('1 of 4 tasks done'); await expect(page.locator('#tk-t2')).toBeFocused();
  expect(db.exam_plan_tasks[1].done_at).toBeTruthy();
  await page.locator('[data-unsure=t1]').click();
  await expect(page.locator('.unsure')).toContainText('Sampling'); await expect(page.locator('.unsure a')).toHaveAttribute('href', /find-tutors\.html\?q=.*&ask=1/);
  await page.locator('.cal [data-day="2026-12-30"]').click();
  await expect(page.locator('#dayTitle')).toContainText('30'); await expect(page.locator('.day')).toContainText('Sampling');
  await page.locator('.day .step button').last().click();
  await expect(page.locator('.day')).toContainText('Mock exam under timed conditions');
  await expect(page.locator('.day .step button').last()).toBeDisabled();
  await wide(page);
});

test('changing an exam keeps what is done and rebuilds the rest; deleting asks first', async ({ page }) => {
  const list = tasks(); list[0].done_at = '2026-12-24T10:00:00Z';
  const { db } = await open(page, { exams: [exam], tasks: list });
  await page.locator('[data-edit]').click();
  await expect(page.locator('#fTopics')).toHaveValue('Sampling\nRegression');
  await page.fill('#fTopics', 'Sampling\nRegression\nANOVA'); await page.locator('#saveBtn').click();
  await expect(page.locator('.cal')).toContainText('ANOVA');
  expect(db.exam_plan_tasks.filter((t) => t.topic === 'Sampling' && t.kind === 'learn').map((t) => t.id)).toEqual(['t1']);   // learned already, not again
  page.once('dialog', (d) => d.dismiss()); await page.locator('[data-delete]').click();
  expect(db.student_exams).toHaveLength(1);
  page.once('dialog', (d) => d.accept()); await page.locator('[data-delete]').click();
  await expect(page.locator('#previewTitle')).toHaveText('Example of a plan');
  expect(db.student_exams).toHaveLength(0);
});

test('from Today and from a booking the form opens filled in; two exams are two cards', async ({ page }) => {
  await open(page, { exams: [exam, { ...exam, id: 'e2', title: 'Old one', exam_date: '2026-12-01' }], tasks: tasks(), sessions: [{ subject: 'Physics', exam_date: '2027-02-01' }] }, '?course=Biology&date=2027-01-15');
  await expect(page.locator('#fTitle')).toHaveValue('Biology exam'); await expect(page.locator('#fDate')).toHaveValue('2027-01-15');
  await page.locator('#cancelBtn').click();
  await expect(page.locator('.tab')).toHaveCount(2);
  await page.locator('.tab', { hasText: 'Old one' }).click();
  await expect(page.locator('.tab.on')).toContainText('Exam passed'); await expect(page.locator('.none')).toContainText('no plan yet');
  await page.locator('[data-suggest]').click();
  await expect(page.locator('#fTitle')).toHaveValue('Physics exam');
});

test('a year of study days still fits, a month at a time', async ({ page }) => {
  await open(page);
  await page.fill('#fTitle', 'State exam'); await page.fill('#fDate', '2027-11-30'); await page.fill('#fTopics', Array.from({ length: 30 }, (_, i) => `A rather long topic name number ${i + 1}`).join('\n'));
  await expect(page.locator('#previewMap .cal .c')).toHaveCount(28);
  await page.locator('#previewNav [data-map]').last().click();
  await expect(page.locator('#previewNav [data-map]').first()).toBeEnabled();
  await wide(page);
  await page.locator('#saveBtn').click(); await expect(page.locator('.tab.on')).toBeVisible(); await wide(page);
});

test('the sample semester opens the planner with sample exams, never the sign-in page', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('us_analytics_consent', 'no'));
  await page.route(/posthog|sentry\.io|supabase\.co/, (r) => r.abort());
  await page.goto('studyhq.html?demo=1#/exams');
  await page.locator('a[href^="exam-planner.html"]').first().click();
  await expect(page).toHaveURL(/exam-planner(\.html)?\?demo=1/);
  await expect(page.locator('.tab.on strong')).toHaveText('Statistics II midterm');
  const done = await page.locator('.tab.on .prog').textContent();
  await page.locator('.day .task input').first().click();
  await expect(page.locator('.tab.on .prog')).not.toHaveText(done!);
});

test('a student sees the Study Campus menu without tutor tools, and every text is readable in dark mode', async ({ page, isMobile }) => {
  await open(page, { exams: [exam], tasks: tasks() }, '', true);
  await expect(page.locator('.tab.on')).toBeVisible();
  if (!isMobile) { await expect(page.locator('.cf-side [data-quad=plan] [aria-current=page]')).toHaveText(/Deadlines & exams/); await expect(page.locator('[data-quad=teaching]')).toHaveCount(0); }
  const poor = await page.evaluate(() => {
    const rgb = (c: string) => (c.match(/[\d.]+/g) || []).map(Number), lum = (c: number[]) => { const f = (v: number) => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
    return [...document.querySelectorAll('.page *')].flatMap((e) => {
      if (!(e as HTMLElement).offsetParent  || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim())) return [];
      let p: Element | null = e, bg = [255, 255, 255]; while (p) { const c = rgb(getComputedStyle(p).backgroundColor); if (c.length === 3 || c[3] > .9) { bg = c; break; } p = p.parentElement; }
      const a = lum(rgb(getComputedStyle(e).color)), b = lum(bg), r = (Math.max(a, b) + .05) / (Math.min(a, b) + .05); return r < 4.4 ? [`${r.toFixed(1)} ${e.className} ${e.textContent!.slice(0, 30)}`] : [];
    });
  });
  expect(poor).toEqual([]);
});

import { test, expect, Page } from '@playwright/test';
// My courses (#/courses): the semester as a solar system, cards, list, filters, continue and archived semesters.
const open = async (page: Page, view = 'cards') => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript((v) => { try { if (!localStorage.getItem('shq_lib_courses-view')) localStorage.setItem('shq_lib_courses-view', JSON.stringify(v)); } catch (e) { /* storage off */ } }, view);
  await page.goto('studyhq.html?demo=1#/courses'); await expect(page.locator('#ucRoot')).toBeVisible();
};
const watch = (page: Page) => { const e: string[] = []; page.on('pageerror', (x) => { if (!/ResizeObserver loop/.test(x.message)) e.push(x.message); }); return e; };
const wide = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

test('cards show status with its reason, filters narrow them, and the view is remembered', async ({ page }) => {
  const errors = watch(page); await open(page);
  await expect(page.locator('.uc-card h3')).toHaveText(['CS 102', 'HIST 230', 'STAT 201', 'ECON 110']);
  await expect(page.locator('.uc-card').first()).toContainText('“Lab 6 reflection” is 2 days late');
  await page.getByRole('button', { name: /^Overdue/ }).click();
  await expect(page.locator('.uc-card')).toHaveCount(1);
  await page.getByRole('button', { name: /^Completed/ }).click();
  await expect(page.locator('.uc-card h3')).toHaveText(['ENG 105', 'MATH 101']);
  await page.getByRole('button', { name: 'List', exact: true }).click();
  await page.reload();
  await expect(page.locator('.uc-tab tbody tr')).toHaveCount(4);
  expect(await wide(page)).toBeLessThanOrEqual(1); expect(errors).toEqual([]);
});

test('continue opens the book at its page', async ({ page }) => {
  await open(page);
  await page.locator('.uc-card', { hasText: 'STAT 201' }).getByRole('button', { name: /page 186 of 412/ }).click();
  await expect(page.locator('.slr .pg')).toHaveValue('186', { timeout: 20000 });
});

test('a semester is archived with its courses, leaves Today and Deadlines, and a course comes back with its work', async ({ page }) => {
  const errors = watch(page); await open(page, 'universe');
  await page.getByRole('button', { name: 'Archive this semester' }).click();
  await page.locator('.shq-pick', { hasText: 'ECON 110' }).locator('input').uncheck();
  await page.locator('#fArcName').fill('Autumn test'); await page.locator('#dlgSave').click();
  await expect(page.locator('.uc-look li')).toHaveCount(0);
  await expect(page.locator('.uc-f button').first()).toContainText('1');
  await page.evaluate(() => { location.hash = '#/assignments'; });
  await expect(page.locator('#main')).toContainText('Essay: price controls'); await expect(page.locator('#main')).not.toContainText('Lab 6 reflection'); await expect(page.locator('#main')).not.toContainText('Statistics II midterm');
  await page.evaluate(() => { location.hash = '#/courses'; });
  await page.locator('.uc-sem select').selectOption({ label: 'Autumn test' });
  await page.getByRole('button', { name: 'Cards', exact: true }).click();
  await expect(page.locator('.uc-card')).toHaveCount(3);
  await page.locator('.uc-card', { hasText: 'CS 102' }).getByRole('button', { name: 'Bring back' }).click();
  await expect(page.locator('.uc-card')).toHaveCount(2);
  await expect(page.locator('.uc-card', { hasText: 'CS 102' })).toContainText('Lab 6 reflection');
  expect(errors).toEqual([]);
});

test('from a course there are three ways back to the whole system, and nothing is written on the sun', async ({ page }) => {
  const errors = watch(page); await open(page, 'universe');
  const planet = page.locator('.uc-name', { hasText: 'STAT 201' }), back = page.locator('.uc-back');
  await expect(page.locator('.uc-name.sun')).toHaveText('');
  await expect(planet).toHaveAttribute('style', /translate/); await page.waitForTimeout(600);     // drawn and settled
  const place = async () => { const a = (await planet.boundingBox())!, s = (await page.locator('.uc-stage').boundingBox())!; return [a.x - s.x, a.y - s.y]; }, start = await place();     // inside the sky: a click may scroll the page
  const ways = [() => back.click(), () => page.keyboard.press('Escape'), () => page.locator('.uc-stage canvas').click({ position: { x: 12, y: 290 } })];
  for (const way of ways) {
    await planet.click(); await expect(page.locator('.uc-panel h2')).toHaveText('STAT 201'); await expect(back).toBeVisible();
    await way();
    await expect(back).toHaveCount(0); await expect(page.locator('.uc-name.sun')).toBeVisible(); await expect(page.locator('.uc-name:not(.sun):visible')).toHaveCount(4);
    await expect.poll(async () => { const p = await place(); return Math.hypot(p[0] - start[0], p[1] - start[1]); }).toBeLessThan(4);
  }
  expect(errors).toEqual([]);
});

test('without 3D the courses still show, as cards', async ({ page }) => {
  await page.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext as any; HTMLCanvasElement.prototype.getContext = function (t: string, ...a: any[]) { return /webgl/.test(t) ? null : g.call(this, t, ...a); } as any; });
  await open(page, 'universe');
  await expect(page.locator('.uc-card')).toHaveCount(4);
  await expect(page.getByRole('button', { name: 'Universe' })).toBeDisabled();
});

test('ticking a deadline in the panel updates the course and stays done on Deadlines', async ({ page }) => {
  await open(page, 'universe');
  await page.locator('.uc-look button', { hasText: 'CS 102' }).click();
  await expect(page.locator('.uc-panel h2')).toHaveText('CS 102');
  await page.getByRole('checkbox', { name: /Lab 6 reflection/ }).or(page.locator('[aria-label*="Lab 6 reflection"]')).first().click();
  await expect(page.locator('.uc-panel')).toContainText('3 of 5 done');
  await expect(page.locator('.uc-f button', { hasText: 'Overdue' })).toContainText('0');
});

// A signed-in student, with a stand-in for the database: once with the semesters table, once before it exists.
for (const ready of [true, false])
  test(`signed in, semesters table ${ready ? 'live' : 'not there yet'}: archiving and bringing back are saved to the student's own rows`, async ({ page }) => {
    const errors = watch(page), uid = '00000000-0000-4000-8000-0000000000aa', b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url'), exp = Math.floor(Date.now() / 1000) + 3600;
    const user = { id: uid, aud: 'authenticated', role: 'authenticated', email: 's@example.com', user_metadata: { full_name: 'Mira Koch', role: 'student' }, app_metadata: {} }, calls: [string, string, any, string][] = [];
    const courses: any[] = ['STAT 201', 'ECON 110'].map((name, i) => ({ id: 'c' + i, name, course_key: name.toLowerCase().replace(' ', ''), exam_date: null, archived: false })), terms: any[] = [];
    await page.addInitScript(([s]) => { localStorage.setItem('sb-orghkbbohnabcietidiv-auth-token', s); if (!localStorage.getItem('shq_lib_courses-view')) localStorage.setItem('shq_lib_courses-view', '"cards"'); }, [JSON.stringify({ access_token: `${b64({ alg: 'HS256' })}.${b64({ sub: uid, exp })}.x`, refresh_token: 'x', token_type: 'bearer', expires_in: 3600, expires_at: exp, user })]);
    await page.route(/supabase\.co/, async (r) => {
      const q = r.request(), u = new URL(q.url()), t = u.pathname.split('/').pop()!, m = q.method(), one = (q.headers()['accept'] || '').includes('vnd.pgrst.object');
      let body: any = null; try { body = q.postDataJSON(); } catch { /* none */ } if (m !== 'GET' && /^study_(terms|courses)$/.test(t)) calls.push([m, t, body, u.search]);
      if (t === 'user') return r.fulfill({ json: user });
      if (t === 'study_terms') { if (!ready) return r.fulfill({ status: 404, json: { code: 'PGRST205', message: 'no table' } }); if (m === 'POST') { terms.push({ id: 't1', ...body }); return r.fulfill({ json: { id: 't1' } }); } return r.fulfill({ json: terms }); }
      if (t === 'study_courses') { if (m === 'PATCH') { courses.forEach((c) => { if (u.search.includes(c.id)) Object.assign(c, body); }); return r.fulfill({ status: 204 }); } return r.fulfill({ json: courses }); }
      if (t === 'study_items') return r.fulfill({ json: [{ id: 'i1', kind: 'assignment', title: 'Lab report', status: 'todo', course_label: 'STAT 201', course_key: 'stat201', due_at: new Date(Date.now() + 3 * 864e5).toISOString(), created_at: new Date().toISOString() }] });
      return r.fulfill({ json: one ? null : [] });
    });
    await page.goto('studyhq.html#/courses'); await expect(page.locator('.uc-card')).toHaveCount(2);
    await page.getByRole('button', { name: 'Universe', exact: true }).click(); await page.getByRole('button', { name: 'Archive this semester' }).click();
    await page.locator('.shq-pick', { hasText: 'ECON 110' }).locator('input').uncheck();
    await page.locator('#fArcName').fill('Autumn'); await page.locator('#fArcStart').fill('2026-09-01'); await page.locator('#fArcEnd').fill('2026-12-20'); await page.locator('#dlgSave').click();
    await expect(page.locator('.uc-sem select')).toBeVisible();
    const patch = calls.find((c) => c[0] === 'PATCH')!; expect(patch[2]).toEqual(ready ? { archived: true, term_id: 't1' } : { archived: true }); expect(patch[3]).toContain(uid);
    if (ready) expect(calls[0].slice(0, 3)).toMatchObject(['POST', 'study_terms', { user_id: uid, name: 'Autumn', starts: '2026-09-01', ends: '2026-12-20' }]);
    await page.reload(); await page.locator('.uc-sem select').selectOption({ label: 'Autumn' });
    await page.getByRole('button', { name: 'Cards', exact: true }).click(); await expect(page.locator('.uc-card h3')).toHaveText(['STAT 201']);
    await page.getByRole('button', { name: 'Bring back' }).click(); await expect(page.locator('.uc-card')).toHaveCount(2); await expect(page.locator('.uc-card', { hasText: 'STAT 201' })).toContainText('Lab report');
    expect(errors).toEqual([]);
  });

test('a new student with courses but no dates: every planet is named and nothing is called on track', async ({ page }) => {
  await page.route(/studyhq-demo\.js/, async (r) => { const x = await r.fetch(); await r.fulfill({ response: x, body: await x.text() + ";(()=>{const o=StudyHQDemo.build;StudyHQDemo.build=n=>{const d=o(n);d.items=[];d.planner=[];d.archived=[];d.terms=[];d.sessions=[];d.follows=['Politics','Math','international relations','IR Global studies'].map((x,i)=>({id:'q'+i,course_code:x,course_key:StudyHQ.courseKey(x),exam_date:null}));return d}})();" }); });
  await open(page, 'universe');
  await expect(page.locator('.uc-name:not(.sun):visible')).toHaveCount(4);
  await expect(page.locator('.uc-panel')).toContainText('Add a deadline or an exam date'); await expect(page.locator('.uc-panel')).not.toContainText('Nothing needs your attention');
});

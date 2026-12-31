import { test, expect, Page } from '@playwright/test';
// My progress (#/progress): the semester week by week. And the way from a course to a tutor when nobody teaches it yet.
const watch = (page: Page) => { const e: string[] = []; page.on('pageerror', (x) => { if (!/ResizeObserver loop/.test(x.message)) e.push(x.message); }); return e; };
const asChart = (page: Page) => page.addInitScript(() => { if (!localStorage.getItem('shq_lib_progress-view')) localStorage.setItem('shq_lib_progress-view', '"chart"'); });
const wide = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
async function signedIn(page: Page, tables: Record<string, any[]> = {}) {
  const uid = '00000000-0000-4000-8000-0000000000ab', b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url'), exp = Math.floor(Date.now() / 1000) + 3600;
  const user = { id: uid, aud: 'authenticated', role: 'authenticated', email: 's@example.com', user_metadata: { full_name: 'Mira Koch', role: 'student' }, app_metadata: {} };
  await page.addInitScript((s) => { localStorage.setItem('sb-orghkbbohnabcietidiv-auth-token', s); localStorage.setItem('us_analytics_consent', 'no'); }, JSON.stringify({ access_token: `${b64({ alg: 'HS256' })}.${b64({ sub: uid, exp })}.x`, refresh_token: 'x', token_type: 'bearer', expires_in: 3600, expires_at: exp, user }));
  await page.route(/supabase\.co/, (r) => {
    const t = new URL(r.request().url()).pathname.split('/').pop()!, one = (r.request().headers()['accept'] || '').includes('vnd.pgrst.object');
    return r.fulfill({ json: t === 'user' ? user : tables[t] || (one ? null : []) });
  });
}

test('choosing a week lists what is behind its blocks; ticking a deadline moves it to finished', async ({ page }) => {
  const errors = watch(page); await asChart(page); await page.goto('studyhq.html?demo=1#/progress');
  const now = page.locator('.pg-w.now'), card = page.locator('.pg-list');
  await expect(now).toHaveAttribute('aria-pressed', 'true');
  const blocks = await now.locator('i').count(), open = await now.locator('i.open:not(.exam)').count(); expect(open).toBeGreaterThan(0);
  await expect(card.locator('li')).toHaveCount(blocks);
  await card.getByRole('checkbox').first().click();
  await expect(now.locator('i.open:not(.exam)')).toHaveCount(open - 1); await expect(now.locator('i')).toHaveCount(blocks);
  await page.getByRole('button', { name: 'Previous week' }).click();
  await expect(now).toHaveAttribute('aria-pressed', 'false'); await expect(page.locator('.pg-w[aria-pressed=true]')).toHaveCount(1);
  expect(await wide(page)).toBeLessThanOrEqual(1); expect(errors).toEqual([]);
});

test('lights: a week comes closer with its work named, goes back, and the chart is remembered', async ({ page }) => {
  const errors = watch(page); await page.emulateMedia({ reducedMotion: 'reduce' }); await page.goto('studyhq.html?demo=1#/progress');
  await expect(page.locator('.pg-stage canvas')).toHaveCount(1, { timeout: 20000 }); await expect(page.locator('.pg-name')).toHaveCount(16);
  const week = page.locator('.pg-name', { hasText: /^6/ }), n = Number((await week.getAttribute('aria-label'))!.match(/(\d+) finished/)![1]);
  await week.press('Enter');
  await expect(week).toHaveAttribute('aria-pressed', 'true'); await expect(page.locator('.pg-tag.done')).toHaveCount(n); await expect(page.locator('.pg-wh h2').first()).toHaveText('Week 6');
  await page.getByRole('button', { name: 'Next week' }).click(); await expect(page.locator('.pg-name.now')).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Whole semester' }).click(); await expect(page.locator('.pg-tag')).toHaveCount(0);
  await page.evaluate(() => { location.hash = '#/planner'; }); await expect(page.locator('.pg-stage')).toHaveCount(0); await page.evaluate(() => { location.hash = '#/progress'; });
  await expect(page.locator('.pg-stage canvas')).toHaveCount(1, { timeout: 20000 });
  await page.getByRole('button', { name: 'Chart', exact: true }).click(); await expect(page.locator('.pg-w')).toHaveCount(16); await page.reload(); await expect(page.locator('.pg-w')).toHaveCount(16);
  expect(await wide(page)).toBeLessThanOrEqual(1); expect(errors).toEqual([]);
});

test('without 3D the chart takes over', async ({ page }) => {
  await page.addInitScript(() => { const o = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (this: any, k: string, ...a: any[]) { return /webgl/.test(k) ? null : (o as any).call(this, k, ...a); } as any; });
  await page.goto('studyhq.html?demo=1#/progress'); await expect(page.locator('.pg-w')).toHaveCount(16); await expect(page.getByRole('button', { name: 'Lights', exact: true })).toBeDisabled();
});

test('a new student sees their weeks and what to do first', async ({ page }) => {
  const errors = watch(page); await signedIn(page); await asChart(page); await page.goto('studyhq.html#/progress');
  await expect(page.locator('.pg-sem h2')).toHaveText('Your semester is ready to fill'); await expect(page.locator('.pg-w')).toHaveCount(8);
  await expect(page.getByRole('button', { name: 'Add your first task' })).toBeVisible(); await expect(page.getByRole('button', { name: 'Add term dates' })).toBeVisible(); await expect(page.getByRole('button', { name: 'Add a course' })).toBeVisible();
  expect(await wide(page)).toBeLessThanOrEqual(1); expect(errors).toEqual([]);
});

test('Find a tutor in a course opens the request form with the course filled in when nobody teaches it', async ({ page }) => {
  await signedIn(page, { study_courses: [{ id: 'c1', name: 'IR Global studies', course_key: 'irglobalstudies', exam_date: null, archived: false }] });
  await page.goto('studyhq.html#/course/irglobalstudies');
  const link = page.locator('#main a', { hasText: 'Find a tutor' }).first();
  await expect(link).toHaveAttribute('href', 'find-tutors.html?q=IR%20Global%20studies&ask=1'); await link.click();
  await expect(page.locator('#reqSubject')).toHaveValue('IR Global studies'); await expect(page.locator('#reqSubject')).toBeVisible();
});

test('an old link to a course nobody teaches goes to the request form under the student’s own name for it', async ({ page }) => {
  await signedIn(page, { study_courses: [{ name: 'IR Global studies' }] });
  await page.goto('course.html?c=irglobalstudies'); await page.waitForURL(/find-tutors/);
  await expect(page.locator('#reqSubject')).toHaveValue('IR Global studies'); await expect(page.locator('#reqSubject')).toBeVisible();
});

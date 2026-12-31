import { test, expect, Page } from '@playwright/test';
// My progress (#/progress): completed work against the student's own plan. And the way from a course to a tutor when nobody teaches it yet.
const watch = (page: Page) => { const e: string[] = []; page.on('pageerror', (x) => { if (!/ResizeObserver loop/.test(x.message)) e.push(x.message); }); return e; };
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

test('the headline is the difference between the two lines, and ticking overdue work closes the gap', async ({ page }) => {
  const errors = watch(page); await page.goto('studyhq.html?demo=1#/progress');
  const head = page.locator('.pg-main-c h2'), num = async () => Number((await head.textContent())!.match(/\d+/)![0]);
  await expect(page.locator('.pg-fig svg')).toBeVisible(); await expect(head).toContainText('behind your plan'); const before = await num();
  const [done, due] = (await page.locator('.pg-main-c header p').textContent())!.match(/\d+/g)!.map(Number); expect(due - done).toBe(before);
  await page.locator('.pg-list .late').getByRole('checkbox').first().click();
  await expect.poll(num).toBe(before - 1);
  await page.getByRole('button', { name: 'Previous week' }).click(); await expect(page.locator('.pg-wh h2').first()).toHaveText('Week 6');
  expect(await wide(page)).toBeLessThanOrEqual(1); expect(errors).toEqual([]);
});

test('a new student sees what to do first', async ({ page }) => {
  const errors = watch(page); await signedIn(page); await page.goto('studyhq.html#/progress');
  await expect(page.locator('.pg-main-c h2')).toHaveText('Add a deadline to see your plan');
  for (const name of ['Add a deadline', 'Add term dates', 'Add a course']) await expect(page.locator('.pg').getByRole('button', { name })).toBeVisible();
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

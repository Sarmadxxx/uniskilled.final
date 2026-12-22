// Quick student sign-up (join.html), the sign-in return page (auth-callback.html) and the
// "Start yours free" invitation in the Study Campus sample preview. The database is never reached:
// Supabase's sign-up and settings answers are stand-ins.
import { test, expect } from '@playwright/test';

const IGNORED = [/ResizeObserver loop/i];
const SUPA = /orghkbbohnabcietidiv\.supabase\.co/;

test.beforeEach(async ({ page }) => {
  await page.route(/posthog\.com|sentry\.io/, (route) => route.abort());
});

async function stubSupabase(page, opts: { google: boolean; signupBody?: object }) {
  const calls: { url: string; body: any }[] = [];
  await page.route(SUPA, async (route) => {
    const req = route.request(), url = req.url();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    const H = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
    if (url.includes('/auth/v1/settings')) return route.fulfill({ status: 200, headers: H, body: JSON.stringify({ external: { google: opts.google, email: true } }) });
    if (url.includes('/auth/v1/signup')) {
      calls.push({ url, body: req.postDataJSON() });
      return route.fulfill({ status: 200, headers: H, body: JSON.stringify(opts.signupBody ?? { id: 'u-new', email: 'ana@example.com', identities: [{ id: 'i1' }], user_metadata: { role: 'student' } }) });
    }
    return route.abort();
  });
  return calls;
}

test('join: two steps, course kept for Study Campus, account created with email', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => { if (!IGNORED.some((r) => r.test(e.message))) errors.push(e.message); });
  const calls = await stubSupabase(page, { google: false });
  await page.goto('join.html');

  await expect(page.locator('#h1')).toHaveText('What are you studying?');
  await page.fill('#uni', 'TU Berlin');
  await page.fill('#course', 'Statistics I');
  await page.fill('#code', 'STAT 101');
  await page.click('#f1 button[type=submit]');

  await expect(page.locator('#scr2')).toBeVisible();
  await expect(page.locator('#sub2')).toContainText('STAT 101 Statistics I');
  await expect(page.locator('#gooWrap')).toBeHidden();          // Google not switched on yet: no button
  const first = await page.evaluate(() => JSON.parse(localStorage.getItem('usk_first_course') || 'null'));
  expect(first.label).toBe('STAT 101 Statistics I');

  // The password rules light up as you type; a weak password is refused before anything is sent.
  await page.fill('#email', 'ana@example.com');
  await page.fill('#pw', 'short');
  await page.click('#go');
  await expect(page.locator('#alert')).toContainText('four things');
  expect(calls.length).toBe(0);
  await page.fill('#pw', 'Good-pass-2027');
  await expect(page.locator('#rules li.ok')).toHaveCount(4);
  await page.click('#eye');
  await expect(page.locator('#pw')).toHaveAttribute('type', 'text');

  await page.click('#go');
  await expect(page.locator('#scr3')).toBeVisible();
  await expect(page.locator('#sentTo')).toHaveText('ana@example.com');
  expect(calls.length).toBe(1);
  expect(calls[0].body.email).toBe('ana@example.com');
  expect(calls[0].body.data).toEqual({ role: 'student', profile: { university: 'TU Berlin' } });
  expect(errors).toEqual([]);
});

test('join: Skip goes straight to the account step and keeps no course', async ({ page }) => {
  await stubSupabase(page, { google: true });
  await page.goto('join.html');
  await page.click('#skip');
  await expect(page.locator('#scr2')).toBeVisible();
  await expect(page.locator('#gooWrap')).toBeVisible();          // switched on: the Google button shows
  expect(await page.evaluate(() => localStorage.getItem('usk_first_course'))).toBeNull();
  await page.click('#back');
  await expect(page.locator('#scr1')).toBeVisible();
});

test('join: an email that already has an account is told to sign in', async ({ page }) => {
  await stubSupabase(page, { google: false, signupBody: { id: 'u-old', email: 'old@example.com', identities: [], user_metadata: {} } });
  await page.goto('join.html?step=2');
  await page.fill('#email', 'old@example.com');
  await page.fill('#pw', 'Good-pass-2027');
  await page.click('#go');
  await expect(page.locator('#alert')).toContainText('already has an account');
  await expect(page.locator('#scr2')).toBeVisible();
});

test('join on a phone: one column, no overflow', async ({ page }) => {
  await stubSupabase(page, { google: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('join.html');
  await expect(page.locator('.jn-art')).toBeHidden();
  await expect(page.locator('.jn-top .jn-logo')).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test('the student button on the old sign-up page now opens join.html; tutors keep their flow', async ({ page }) => {
  await page.route(SUPA, (route) => route.abort());
  await page.goto('onboarding.html');
  await page.click('#landing .role-card[data-role="student"]');
  await expect(page).toHaveURL(/\/join(\.html)?$/);
  await page.goto('onboarding.html?role=student');
  await expect(page).toHaveURL(/\/join(\.html)?$/);
  await page.goto('onboarding.html');
  await page.click('#landing .role-card[data-role="tutor"]');
  await expect(page.locator('#screen2')).toHaveClass(/active/);
});

test('auth-callback: an error in the link is shown as text, with a way to sign in', async ({ page }) => {
  await page.route(SUPA, (route) => route.abort());
  await page.goto('auth-callback.html#error=access_denied&error_description=%3Cb%3EUser%20cancelled%3C%2Fb%3E');
  await expect(page.locator('h1')).toContainText('didn’t sign you in');
  await expect(page.locator('#box p')).toHaveText('<b>User cancelled</b>');   // shown as text, never as HTML
  await expect(page.locator('#box a[href="signin.html"]')).toBeVisible();
});

test('sample preview: "Start yours free" in the bar, and the invitation when adding your own course', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => { if (!IGNORED.some((r) => r.test(e.message))) errors.push(e.message); });
  // The cookie banner (shown where analytics can load) sits over the dialog's buttons on a phone: answer it first.
  await page.addInitScript(() => { try { localStorage.setItem('us_analytics_consent', 'no'); } catch (e) { /* storage off */ } });
  await page.goto('studyhq.html?demo=1#/courses');
  await expect(page.locator('#demoBar a[href="join.html?from=preview"]')).toBeVisible();
  await page.locator('[data-act="add-course"]').first().evaluate((el: HTMLElement) => el.click());
  await page.fill('#fCourseNew', 'ECON 220');
  await page.click('#dlgSave');
  const inv = page.locator('#shqInvite');
  await expect(inv).toBeVisible();
  await expect(inv.locator('a.shq-inv-go')).toHaveAttribute('href', 'join.html?from=preview');
  await inv.locator('.shq-inv-x').click();
  await expect(inv).toHaveCount(0);
  // Once per visit: adding another course does not ask again.
  await page.evaluate(() => { location.hash = '#/courses'; });
  await page.locator('[data-act="add-course"]').first().evaluate((el: HTMLElement) => el.click());
  await page.fill('#fCourseNew', 'ECON 230');
  await page.click('#dlgSave');
  await page.waitForTimeout(700);
  await expect(inv).toHaveCount(0);
  expect(errors).toEqual([]);
});

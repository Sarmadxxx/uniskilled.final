// Sign-up by email code (onboarding.html), sign-in by code, the sign-in return page (auth-callback.html) and the
// "Start yours free" invitation in the Study Campus sample preview. The database is never reached:
// Supabase's sign-up and settings answers are stand-ins.
import { test, expect } from '@playwright/test';

const IGNORED = [/ResizeObserver loop/i];
const SUPA = /orghkbbohnabcietidiv\.supabase\.co/;

test.beforeEach(async ({ page }) => {
  await page.route(/posthog\.com|sentry\.io/, (route) => route.abort());
});

const USER = (over = {}) => ({ id: 'u-new', aud: 'authenticated', role: 'authenticated', email: 'sara.keller@campus.tu-berlin.de', email_confirmed_at: new Date().toISOString(), created_at: new Date().toISOString(), app_metadata: { provider: 'email' }, user_metadata: {}, identities: [{ id: 'i1' }], ...over });

// Sign-up by email code, with every answer of Supabase replaced. `log` is what the page sent.
async function stubCode(page, o: { user?: object; tutor?: object | null; failCourses?: number; verified?: boolean } = {}) {
  const log: { path: string; method: string; body: any; redirect: string | null }[] = [];
  let fail = o.failCourses ?? 0;
  await page.route(SUPA, async (route) => {
    const req = route.request(), u = new URL(req.url()), m = req.method();
    const H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'content-type': 'application/json' };
    if (m === 'OPTIONS') return route.fulfill({ status: 200, headers: H });
    const send = (body: unknown, status = 200) => route.fulfill({ status, headers: H, body: JSON.stringify(body) });
    let body: any = null; try { body = req.postDataJSON(); } catch (e) { /* none */ }
    log.push({ path: u.pathname, method: m, body, redirect: u.searchParams.get('redirect_to') });
    if (u.pathname.endsWith('/settings')) return send({ external: { google: false, email: true } });
    if (u.pathname.endsWith('/otp')) return send({});
    if (u.pathname.endsWith('/verify')) {
      if (body.token !== '482913') return send({ code: 403, error_code: 'otp_expired', msg: 'Token has expired or is invalid' }, 403);
      return send({ access_token: 'a.b.c', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'r1', user: USER(o.user) });
    }
    if (u.pathname.endsWith('/university_domains')) return send(/tu-berlin\.de/.test(decodeURIComponent(u.search)) ? [{ domain: 'tu-berlin.de', name: 'Technische Universität Berlin' }] : []);
    if (u.pathname.endsWith('/rpc/syllabus_suggest')) return send([]);
    if (u.pathname.endsWith('/tutor_profiles') && m === 'GET') return send(o.tutor ? [o.tutor] : []);
    if (u.pathname.endsWith('/tutor_courses') && fail-- > 0) return send({ message: 'no' }, 500);
    if (u.pathname.endsWith('/verify-university')) return send(o.verified === false ? { error: 'Unknown action' } : { ok: true, verified: true }, o.verified === false ? 400 : 200);
    return send(m === 'GET' ? [] : null, m === 'GET' ? 200 : 201);
  });
  // The product pages themselves are not part of these tests.
  await page.route(/\/(studyhq|find-tutors)(\.html)?(\?.*)?$/, (r) => r.fulfill({ contentType: 'text/html', body: '<h1>arrived</h1>' }));
  return { log, sent: (p: string) => log.filter((l) => l.path.endsWith(p)) };
}
const TOKEN = () => JSON.parse(localStorage.getItem('sb-orghkbbohnabcietidiv-auth-token') || 'null');

test('sign-up, student: email, code, first course, and still signed in afterwards', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => { if (!IGNORED.some((r) => r.test(e.message))) errors.push(e.message); });
  const { sent } = await stubCode(page);
  // An old "only until the browser closes" choice on this device must not sign a new person out.
  await page.addInitScript(() => { if (!sessionStorage.getItem('t')) { sessionStorage.setItem('t', '1'); localStorage.setItem('usk_session_only', '1'); document.cookie = 'usk_alive=1; path=/'; } });
  await page.goto('onboarding.html');
  await page.fill('#email', 'not an email');
  await page.click('#bEmail');
  await expect(page.locator('#eEmail')).toContainText('full email address');
  expect(sent('/otp').length).toBe(0);
  await page.fill('#email', 'sara.keller@campus.tu-berlin.de');
  await expect(page.locator('#know')).toHaveText('Technische Universität Berlin');
  await page.click('#bEmail');
  await expect(page.locator('#fCode')).toBeVisible();
  expect(sent('/otp')[0].redirect).toMatch(/\/auth-callback\.html$/);          // an English page asks for the English email
  expect(sent('/otp')[0].body).toMatchObject({ email: 'sara.keller@campus.tu-berlin.de', create_user: true, data: { role: 'student' } });
  await page.fill('#code', '111111');
  await expect(page.locator('#eCode')).toContainText('didn\'t match');
  await page.fill('#code', '482 913');
  await expect(page.locator('#fStudent')).toBeVisible();
  await expect(page.locator('#sName')).toHaveValue('Sara Keller');
  await page.fill('#course', 'Statistics I');
  await page.click('#bStudent');
  await expect(page).toHaveURL(/studyhq/);
  expect(sent('/student_profiles')[0].body).toMatchObject({ user_id: 'u-new', university: 'Technische Universität Berlin' });
  const kept = await page.evaluate(() => ({ course: JSON.parse(localStorage.getItem('usk_first_course') || '{}').label, only: localStorage.getItem('usk_session_only') }));
  expect(kept).toEqual({ course: 'Statistics I', only: null });
  // Browser closed and opened again: the cookie is gone, the login is not.
  await page.context().clearCookies();
  await page.goto('signin.html');
  expect((await page.evaluate(TOKEN)).refresh_token).toBe('r1');
  expect(errors).toEqual([]);
});

test('sign-up, tutor: one screen, a failed save is retried without doubling, badge from the same code', async ({ page }) => {
  const { sent } = await stubCode(page, { failCourses: 1 });
  await page.goto('onboarding.html?role=tutor');
  await page.fill('#email', 'sara.keller@campus.tu-berlin.de');
  await page.click('#bEmail');
  await page.fill('#code', '482913');
  await expect(page.locator('#fTutor')).toBeVisible();
  await page.click('#bTutor');
  await expect(page.locator('#eTutor')).toContainText('at least one course');
  await page.fill('#tCourse', 'Statistics I, STAT 201 Regression');
  await page.fill('#rate', '10');
  await page.click('#bTutor');
  await expect(page.locator('#eTutor')).toContainText('between €15 and €200');
  await page.fill('#rate', '22');
  await expect(page.locator('#keep')).toContainText('€17.60');
  await page.click('#bTutor');
  await expect(page.locator('#eTutor')).toContainText('wasn\'t saved');
  await page.click('#bTutor');
  await expect(page.locator('#hLive')).toHaveText('You\'re live, Sara');
  await expect(page.locator('#card .badge')).toBeVisible();
  expect(sent('/tutor_profiles').filter((l) => l.method === 'POST').length).toBe(1);
  expect(sent('/tutor_profiles').find((l) => l.method === 'POST')!.body).toMatchObject({ hourly_rate: 22, currency: 'EUR', subjects: ['Statistics I', 'Regression'], location: 'Technische Universität Berlin' });
  expect(sent('/tutor_courses').at(-1)!.body.map((c: any) => c.course_code)).toEqual([null, 'STAT 201']);
  expect(sent('/verify-university')[0].body).toEqual({ action: 'from_login' });
});

test('sign-up, tutor: no badge is shown when the server did not give one', async ({ page }) => {
  await stubCode(page, { verified: false });
  await page.goto('onboarding.html?role=tutor');
  await page.fill('#email', 'sara.keller@campus.tu-berlin.de');
  await page.click('#bEmail');
  await page.fill('#code', '482913');
  await page.fill('#tCourse', 'Statistics I');
  await page.click('#bTutor');
  await expect(page.locator('#live')).toBeVisible();
  await expect(page.locator('#card .badge')).toHaveCount(0);
});

test('sign-up: an existing account is simply signed in; signed-in visitors need no code', async ({ page }) => {
  await stubCode(page, { user: { created_at: '2026-06-01T00:00:00Z' } });
  await page.goto('onboarding.html?redirect=find-tutors.html');
  await page.fill('#email', 'sara.keller@campus.tu-berlin.de');
  await page.click('#bEmail');
  await page.fill('#code', '482913');
  await expect(page).toHaveURL(/find-tutors/);
  await page.goto('onboarding.html');
  await expect(page).toHaveURL(/studyhq/);
});

test('sign-in: a code instead of the password, and the person stays signed in', async ({ page }) => {
  const { sent } = await stubCode(page, { user: { created_at: '2026-06-01T00:00:00Z' } });
  await page.goto('signin.html');
  await page.fill('#email', 'sara.keller@campus.tu-berlin.de');
  await page.click('#codeBtn');
  await expect(page.locator('#codeForm')).toBeVisible();
  await expect(page.locator('#signinForm')).toBeHidden();
  await expect(page.locator('#keepSignedIn')).toBeChecked();
  expect(sent('/otp')[0].body.create_user).toBe(false);
  await page.click('#codeBack');
  await expect(page.locator('#password')).toBeVisible();
  await page.click('#codeBtn');
  await page.fill('#code', '482913');
  await expect(page).toHaveURL(/studyhq/);
  expect(await page.evaluate(() => localStorage.getItem('usk_session_only'))).toBeNull();
});

test('settings: a password can be set, and a weak one is refused', async ({ page }) => {
  await page.addInitScript(() => { try { localStorage.setItem('us_analytics_consent', 'no'); } catch (e) { /* storage off */ } });
  await page.goto('studyhq.html?demo=1#/settings');
  await page.fill('#pwNew', 'short');
  await page.click('[data-act="pw-save"]');
  await expect(page.locator('#pwErr')).toContainText('missing something');
  await page.click('[data-act="pw-show"]');
  await expect(page.locator('#pwNew')).toHaveAttribute('type', 'text');
  await page.fill('#pwNew', 'Good-pass-2027');
  await page.click('[data-act="pw-save"]');
  await expect(page.locator('#pwErr')).toHaveText('');
  await expect(page.locator('#pwNew')).toHaveValue('');
});

test('sign-up on a phone: no sideways scrolling, and join.html links still work', async ({ page }) => {
  await stubCode(page);
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('join.html?course=Statistics%20I&from=preview');
  await expect(page).toHaveURL(/onboarding(\.html)?\?course=Statistics\+I&from=preview&role=student/);
  await expect(page.locator('#hEmail')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
});

test('auth-callback: an error in the link is shown as text, with a way to sign in', async ({ page }) => {
  await page.route(SUPA, (route) => route.abort());
  await page.goto('auth-callback.html#error=access_denied&error_description=%3Cb%3EUser%20cancelled%3C%2Fb%3E');
  await expect(page.locator('h1')).toContainText('didn’t sign you in');
  await expect(page.locator('#box p')).toHaveText('<b>User cancelled</b>');   // shown as text, never as HTML
  await expect(page.locator('#box a[href="signin.html"]')).toBeVisible();
});

test('sample preview: the invitation when adding your own course', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => { if (!IGNORED.some((r) => r.test(e.message))) errors.push(e.message); });
  // The cookie banner (shown where analytics can load) sits over the dialog's buttons on a phone: answer it first.
  await page.addInitScript(() => { try { localStorage.setItem('us_analytics_consent', 'no'); } catch (e) { /* storage off */ } });
  await page.goto('studyhq.html?demo=1#/courses');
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

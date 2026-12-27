// The tutor's Sessions page (27 Dec 2026): next lesson, seven days, what is ahead, the past. The database is simulated.
import { test, expect, type Page } from '@playwright/test';
const UID = '00000000-0000-4000-8000-000000000002', H = 3600e3, D = 24 * H;
test.use({ timezoneId: 'Europe/Berlin' });
const lesson = (id: string, inMs: number, status: string, name: string, more = {}) => { const s = new Date(Date.now() + inMs); return { id, tutor_id: UID, student_id: 'u-' + id, student_name: name, subject: 'Statistics II', status, price: 25, currency: 'EUR', duration_minutes: 60, starts_at: s.toISOString(), ends_at: new Date(+s + H).toISOString(), completed_at: status === 'completed' ? new Date(+s + H).toISOString() : null, payment_status: status === 'awaiting_payment' ? 'unpaid' : 'paid', timezone: 'Europe/Berlin', scheduled_time: '12:00:00', scheduled_date: '2026-12-30', ...more }; };

async function open(page: Page, sessions: any[], extra: Record<string, any[]> = {}) {
  const user = { id: UID, email: 't@example.com', aud: 'authenticated', role: 'authenticated', user_metadata: { role: 'tutor', full_name: 'Test Tutor' }, app_metadata: {} };
  const token = ['test', Buffer.from(JSON.stringify({ sub: UID })).toString('base64url'), 'x'].join('.'), session = { access_token: token, refresh_token: 'r', token_type: 'bearer', expires_in: 99999999, expires_at: 4102444800, user };
  await page.addInitScript((v) => { localStorage.setItem('sb-orghkbbohnabcietidiv-auth-token', v); localStorage.setItem('us_analytics_consent', 'no'); }, JSON.stringify(session));
  await page.route(/posthog|sentry\.io/, (r) => r.abort());
  const calls: any[] = [], data: Record<string, any[]> = { sessions, users: [{ id: UID, full_name: 'Test Tutor', role: 'tutor', roles: ['tutor'] }], tutor_profiles: [{ user_id: UID, subjects: ['Statistics II'], currency: 'EUR', hourly_rate: 25 }], ...extra };
  await page.route(/supabase\.co\//, (r) => {
    const q = r.request(), url = new URL(q.url()), one = (q.headers()['accept'] || '').includes('vnd.pgrst.object');
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    if (url.pathname.startsWith('/auth/v1')) return r.fulfill({ json: url.pathname.endsWith('/user') ? user : session });
    if (q.method() === 'HEAD') return r.fulfill({ status: 200, headers: { 'content-range': '*/0' } });
    if (url.pathname.includes('/functions/v1/')) { calls.push([url.pathname.split('/').pop(), q.postDataJSON()]); return r.fulfill({ json: { ok: true, outcome: 'refunded' } }); }
    if (q.method() !== 'GET') return r.fulfill({ json: [] });
    const rows = data[url.pathname.split('/').pop()!] || [], id = (url.searchParams.get('id') || '').replace('eq.', ''), out = id ? rows.filter((x) => x.id === id) : rows;
    return r.fulfill({ json: one ? out[0] || null : url.search.includes('student_id=eq') ? [] : out });
  });
  await page.goto('tutor-dashboard.html?tab=sessions');
  return calls;
}
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

test('the next paid lesson comes first, unpaid and later ones after it, past ones last', async ({ page }) => {
  await open(page, [lesson('old', -9 * D, 'completed', 'Old One'), lesson('late', 5 * D, 'confirmed', 'Later <b>One</b>'), lesson('wait', 2 * D, 'awaiting_payment', 'Unpaid One', { payment_due_at: new Date(Date.now() + 9 * H + 60e3).toISOString() }), lesson('next', 3 * D, 'confirmed', 'Next One', { exam_date: '2027-02-01' }), lesson('done', -5 * H, 'completed', 'Fresh One'), lesson('gone', -20 * D, 'cancelled', 'Gone One', { cancelled_by: 'student' })],
    { group_sessions: [{ id: 'g', subject: 'Exam', status: 'open', starts_at: new Date(Date.now() + D).toISOString(), duration_minutes: 90 }] });
  await expect(page.locator('.ss-next')).toContainText('Next One'); await expect(page.locator('.ss-next')).toContainText('Exam on');
  await expect(page.locator('.ss-wk i')).toHaveCount(4);                                       // three lessons and the group
  const ahead = page.locator('.ss-box', { hasText: 'After that' }).locator('.ss-l'), past = page.locator('.ss-l.old');
  await expect(ahead).toHaveCount(2); await expect(ahead.nth(0)).toContainText('Waiting for payment, 9h left'); await expect(ahead.nth(1)).toContainText('Later <b>One</b>');
  await expect(past).toHaveCount(3); await expect(past.nth(0)).toContainText('Fresh One'); await expect(past.nth(2)).toContainText('Cancelled by the student');
  await expect(past.getByRole('button', { name: 'Report a problem' })).toHaveCount(1);          // only within 48 hours
  await fits(page);
});

test('joining, messaging, rescheduling, reporting and cancelling all still work', async ({ page }) => {
  const calls = await open(page, [lesson('next', 2 * D, 'confirmed', 'Next One'), lesson('two', 4 * D, 'confirmed', 'Second One')], { reschedule_requests: [{ id: 'q', session_id: 'two', requested_by: 'u-two', requester_role: 'student', new_date: '2027-01-20', new_time: '12:00:00', expires_at: new Date(Date.now() + D).toISOString() }] });
  const next = page.locator('.ss-next'), two = page.locator('.ss-l');
  await expect(next.getByRole('link', { name: 'Message' })).toHaveAttribute('href', 'messages.html?with=u-next');
  const [room] = await Promise.all([page.waitForEvent('popup'), next.getByRole('button', { name: 'Join lesson' }).click()]); expect(room.url()).toContain('session=next'); await room.close();
  await next.getByRole('button', { name: 'Reschedule' }).click(); await expect(page.locator('#usRsDate')).toBeVisible(); await page.keyboard.press('Escape');
  await expect(two).toContainText('Second One asked to move this session'); await two.getByRole('button', { name: 'Accept new time' }).click();
  await expect.poll(() => calls.some((c) => c[0] === 'reschedule-session')).toBe(true);
  await next.locator('summary').click(); await page.keyboard.press('Escape'); await expect(next.locator('details')).not.toHaveAttribute('open');
  await next.locator('summary').click(); await next.getByRole('button', { name: 'Report a problem' }).click(); await expect(page.locator('#reportModalOverlay')).toBeVisible(); await page.evaluate(() => (window as any).closeReportModal());
  await next.locator('summary').click(); await next.getByRole('button', { name: 'Cancel lesson' }).click();
  expect(calls.some((c) => c[0] === 'cancel-session')).toBe(false);                             // asks first
  await page.getByRole('button', { name: 'Yes, cancel' }).click();
  await expect.poll(() => calls.find((c) => c[0] === 'cancel-session')?.[1].session_id).toBe('next');
});

test('a lesson that is on now says so, and a new tutor sees how the first lesson gets here', async ({ page }) => {
  await open(page, [lesson('now', -10 * 60e3, 'confirmed', 'Now One')]);
  await expect(page.locator('.ss-next')).toContainText('Your lesson is on now'); await expect(page.locator('.ss-next h2')).toHaveText(/Today|day/);
  await page.unrouteAll({ behavior: 'ignoreErrors' }); await open(page, []);
  await expect(page.locator('.ss-next')).toContainText('No lessons yet'); await expect(page.locator('.ss-how li')).toHaveCount(3); await fits(page);
});

test('phones: the sections are one row under the header, the open one in view, and the page starts right below', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'computers have the Study Campus menu');
  await open(page, [lesson('next', 2 * D, 'confirmed', 'Next One')]);
  const row = page.locator('.sidebar-nav'), at = row.locator('.active');
  await expect(page.locator('.ss-next')).toBeInViewport(); expect((await page.locator('#page-sessions h1').boundingBox())!.y).toBeLessThan(300);
  for (const [name, title] of [['Notifications', 'notifications'], ['Booking requests', 'requests'], ['Reviews', 'reviews']]) {
    await row.getByRole('link', { name }).click();
    await expect(page.locator('#page-' + title)).toBeVisible(); await expect(at).toHaveAttribute('aria-current', 'page');
    const b = (await at.boundingBox())!; expect(b.x).toBeGreaterThanOrEqual(0); expect(b.x + b.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  }
  await fits(page);
});

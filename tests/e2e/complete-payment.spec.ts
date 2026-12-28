// The payment page (28 Dec 2026). The database, the server functions and Stripe are simulated; no real payment is touched.
import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
const ME = '00000000-0000-4000-8000-000000000001', H = 3600e3, NOW = +new Date('2026-12-28T12:00:00Z');
test.use({ timezoneId: 'Europe/Berlin' });
const iso = (h: number) => new Date(NOW + h * H).toISOString();
const lesson = (inH: number, more = {}) => ({ id: 's1', student_id: ME, tutor_id: 't1', tutor_name: 'Mira <b>Kessler</b>', subject: 'Statistics II', status: 'awaiting_payment', payment_status: 'unpaid', price: 25, currency: 'EUR', duration_minutes: 90, starts_at: iso(inH), ends_at: iso(inH + 1.5), scheduled_date: '2027-01-05', scheduled_time: '15:00:00', timezone: 'Europe/Berlin', payment_due_at: iso(5), ...more });

async function open(page: Page, row: any, o: { query?: string; referral?: number; checkout?: any; paypal?: boolean; paidAfter?: number; photo?: string } = {}) {
  const calls: any[] = []; let asked = 0;
  await page.clock.install({ time: NOW });
  await page.addInitScript((id) => { localStorage.setItem('sb-orghkbbohnabcietidiv-auth-token', JSON.stringify({ access_token: 'test', refresh_token: 'r', token_type: 'bearer', expires_in: 99999999, expires_at: 4102444800, user: { id, email: 's@example.com', user_metadata: { role: 'student', full_name: 'Test Student' } } })); localStorage.setItem('us_analytics_consent', 'no'); }, ME);
  await page.route(/posthog|sentry\.io|paypal\.com/, (r) => r.abort());
  await page.route(/checkout\.stripe\.test/, (r) => r.fulfill({ contentType: 'text/html', body: 'Stripe' }));
  await page.route(/supabase\.co\//, (r) => {
    const q = r.request(), name = new URL(q.url()).pathname.split('/').pop()!, cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: cors });
    if (name === 'user') return r.fulfill({ headers: cors, json: { id: ME, email: 's@example.com' } });
    if (name === 'paypal-config') return r.fulfill({ headers: cors, json: { checkout_enabled: !!o.paypal, client_id: 'x' } });
    if (name === 'create-stripe-checkout') { calls.push(q.postDataJSON()); return r.fulfill({ headers: cors, ...(o.checkout || { json: { checkout_url: 'https://checkout.stripe.test/pay' } }) }); }
    if (name === 'public_tutors') return r.fulfill({ headers: cors, json: [{ avatar_url: o.photo || '' }] });
    if (name === 'referrals') return r.fulfill({ headers: cors, json: o.referral ? [{ invitee_discount_amount: o.referral }] : [] });
    if (name === 'sessions' || name === 'group_session_participants') { asked++; const done = o.paidAfter && asked > o.paidAfter; return r.fulfill({ headers: cors, json: row ? [done ? { ...row, status: 'confirmed', payment_status: 'paid' } : row] : [] }); }
    return r.fulfill({ headers: cors, json: [] });
  });
  await page.goto('complete-payment.html?' + (o.query || 'session=s1'));
  return calls;
}
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

test('shows the lesson, the time left, the total and the refund deadline, then opens Stripe for this booking', async ({ page }) => {
  const calls = await open(page, lesson(194));                                                  // Tue 5 January, 15:00 in Berlin
  await expect(page.locator('#lesson')).toContainText('Statistics II'); await expect(page.locator('#lesson')).toContainText('With Mira <b>Kessler</b>'); await expect(page.locator('#lesson')).toContainText(/Tuesday 5 January\s*15:00 to 16:30/);
  await expect(page.locator('#countdown')).toHaveText(/4h 59m|5h 0m/); await expect(page.locator('#priceTotal')).toHaveText('€25'); await expect(page.locator('#discountRow')).toBeHidden();
  await expect(page.locator('#freeUntil')).toHaveText('Until Monday 4 January, 15:00'); await expect(page.locator('#lateBookingNote')).toBeHidden(); await expect(page.locator('#methodToggle')).toBeHidden(); await expect(page.locator('#paypal-button-container')).toBeHidden();
  await expect(page.getByRole('link', { name: 'Read the full refund policy' })).toHaveAttribute('href', 'legal.html#refund'); await fits(page);
  await page.getByRole('button', { name: 'Continue to payment' }).click(); await page.waitForURL(/checkout\.stripe\.test/); expect(calls).toEqual([{ session_id: 's1' }]);
});

test('short notice: the 30-minute rule is stated above the button and no refund date is promised', async ({ page }) => {
  await open(page, lesson(20));
  await expect(page.locator('#lateBookingNote')).toContainText('only within the first 30 minutes'); await expect(page.locator('#ruleFree')).toBeHidden();
  const note = (await page.locator('#lateBookingNote').boundingBox())!, btn = (await page.locator('#btnPayWithCard').boundingBox())!; expect(note.y).toBeLessThan(btn.y); await fits(page);
});

test('a welcome discount is capped at the platform fee and shown in the total', async ({ page }) => {
  await open(page, lesson(194), { referral: 10 });
  await expect(page.locator('#discountRow')).toContainText('Welcome discount'); await expect(page.locator('#discountAmount')).toHaveText('−€5.00'); await expect(page.locator('#priceTotal')).toHaveText('€20.00');
});

test('if checkout cannot start, the reason is shown and the button works again', async ({ page }) => {
  await open(page, lesson(194), { checkout: { status: 400, json: { error: 'This booking is not currently awaiting payment.' } } });
  await page.locator('#btnPayWithCard').click();
  await expect(page.getByRole('alert')).toHaveText('This booking is not currently awaiting payment.'); await expect(page.locator('#btnPayWithCard')).toBeEnabled(); await expect(page.locator('#btnPayWithCard')).toHaveText('Continue to payment');
});

test('back from Stripe: waits for the server, then shows what was booked', async ({ page }) => {
  await open(page, lesson(194), { query: 'session=s1&stripe_success=1', paidAfter: 1 });
  await expect(page.locator('#loadingText')).toHaveText('Confirming your payment…'); await expect(page.locator('#doneCard')).toBeHidden();
  await page.clock.runFor(2500);
  await expect(page.locator('#doneCard')).toBeVisible(); await expect(page.locator('#doneLesson')).toContainText(/Tuesday 5 January\s*15:00 to 16:30/);
  await expect(page.locator('#doneMsg')).toHaveAttribute('href', 'messages.html?with=t1'); await expect(page.getByRole('link', { name: 'See my sessions' })).toHaveAttribute('href', 'studyhq.html#/sessions'); await fits(page);
});

test('back from Stripe without a confirmation: never says it is booked', async ({ page }) => {
  await open(page, lesson(194), { query: 'session=s1&stripe_success=1' });
  await expect(page.locator('#loadingText')).toHaveText('Confirming your payment…');
  for (let i = 0; i < 12; i++) { await page.clock.runFor(2100); await page.waitForTimeout(40); }
  await expect(page.locator('#loadingText')).toContainText('taking longer than expected'); await expect(page.locator('#doneCard')).toBeHidden();
});

test('the time runs out while the page is open: same tutor offered again', async ({ page }) => {
  await open(page, lesson(194, { payment_due_at: new Date(NOW + 60e3).toISOString() }));
  await expect(page.locator('#left')).toHaveClass(/soon/); await page.clock.runFor(61e3);
  await expect(page.locator('#expiredCard')).toBeVisible(); await expect(page.locator('#paymentCard')).toBeHidden(); await expect(page.locator('#again')).toHaveAttribute('href', /book-session\.html\?tutor=t1/);
});

test('someone else’s booking is never shown', async ({ page }) => {
  await open(page, lesson(194, { student_id: 'someone-else' }));
  await expect(page.locator('#notFoundCard')).toBeVisible(); await expect(page.locator('body')).not.toContainText('Statistics II');
});

test('a group seat: its own price, no dated one-to-one rules, and the right booking is sent', async ({ page }) => {
  const calls = await open(page, { id: 'g1', student_id: ME, status: 'awaiting_payment', payment_due_at: iso(5), group_sessions: { ...lesson(194), price_per_student: 12.5 } }, { query: 'group_participant=g1' });
  await expect(page.locator('#lesson')).toContainText('Group session with'); await expect(page.locator('#priceTotal')).toHaveText('€12.50'); await expect(page.locator('#cancelRules')).toBeHidden();
  await page.locator('#btnPayWithCard').click(); await page.waitForURL(/checkout\.stripe\.test/); expect(calls).toEqual([{ group_participant_id: 'g1' }]);
});

test('the tutor is shown with a photo, or with initials when there is none; ways to pay are named', async ({ page }) => {
  await open(page, lesson(194, { tutor_name: 'Mira Kessler' })); await expect(page.locator('#lesson .face')).toHaveText('MK'); await expect(page.locator('.ways-note')).toContainText('Klarna where available');
  await page.unrouteAll({ behavior: 'ignoreErrors' }); await page.route(/photo\.test/, (r) => r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>' }));
  await open(page, lesson(194), { photo: 'https://photo.test/a.svg' }); await expect(page.locator('#lesson .face img')).toHaveAttribute('src', 'https://photo.test/a.svg');
});

test('the booked lesson can be saved as a calendar file with the right time', async ({ page }) => {
  await open(page, lesson(194, { status: 'confirmed', payment_status: 'paid', subject: 'Statistics, part 2' }));
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Add to calendar' }).click()]);
  expect(file.suggestedFilename()).toBe('uniskilled-lesson.ics');
  const ics = readFileSync((await file.path())!, 'utf8');
  expect(ics).toContain('DTSTART:20270105T140000Z\r\nDTEND:20270105T153000Z'); expect(ics).toContain('SUMMARY:Statistics\\, part 2 - Mira'); expect(ics).toContain('classroom.html?session=s1');
});

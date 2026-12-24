// Booking page: tap the answers, send, see what happens next. The database is simulated; no real data is touched.
import { test, expect, type Page } from '@playwright/test';

const TUTOR = '00000000-0000-4000-8000-000000000009', ME = '00000000-0000-4000-8000-000000000001';
async function open(page: Page, tutor: Record<string, unknown> = {}, extra: { session?: unknown; slot?: string; blocks?: unknown[]; query?: string } = {}) {
  const sent: Record<string, any> = {};
  await page.clock.setFixedTime(new Date('2026-12-23T19:35:00Z'));
  await page.addInitScript((id) => localStorage.setItem('sb-orghkbbohnabcietidiv-auth-token', JSON.stringify({
    access_token: 'test', refresh_token: 'r', token_type: 'bearer', expires_in: 99999999, expires_at: 4102444800,
    user: { id, email: 's@example.com', user_metadata: { role: 'student' } } })), ME);
  await page.route(/posthog|sentry\.io/, (r) => r.abort());
  await page.route(/supabase\.co\//, (r) => {
    const req = r.request(), table = new URL(req.url()).pathname.split('/').pop() || '';
    if (req.method() === 'POST' && !req.url().includes('/rpc/')) sent[table] = req.postDataJSON();
    const one = (req.headers()['accept'] || '').includes('vnd.pgrst.object');
    const data: Record<string, unknown> = {
      users: { full_name: 'Test Tutor' }, sessions: extra.session || { id: 's1' }, conversations: { id: 'c1' }, profile_highlights: { slot: extra.slot || null, minutes: 60 },
      tutor_profiles: { user_id: TUTOR, hourly_rate: 15, currency: 'EUR', subjects: ['European Studies'], availability: ['tue', 'sat', 'sun'], session_length: '60', ...tutor },
    };
    if (table === 'tutor_blocked_slots') return r.fulfill({ json: extra.blocks || [] });
    const row = data[table] ?? null;
    return r.fulfill({ json: one || req.url().includes('/rpc/') ? row : row ? [row] : [] });
  });
  await page.goto(`book-session.html?tutor=${TUTOR}&name=Test%20Tutor${extra.query || ''}`);
  await expect(page.locator('#pageTitle')).toHaveText('Request a session with Test');
  return sent;
}
const go = (page: Page) => page.locator('#submitBtn:visible, #barBtn:visible');
// Phones keep one question open at a time
async function openQ(page: Page, id: string) {
  const head = page.locator(`#${id} .q-head`);
  if (await head.isVisible() && (await head.getAttribute('aria-expanded')) !== 'true') await head.click();
}
const QUESTION: Record<string, string> = { subj: 'qSubject', len: 'qLength', day: 'qDay', hour: 'qTime' };
async function pick(page: Page, name: string, value: string) {
  await page.waitForTimeout(250); // let the previous answer fold away
  await openQ(page, QUESTION[name]);
  const el = page.locator(`input[name=${name}][value="${value}"]`);
  if (name === 'hour' && !(await el.isVisible())) await page.locator(`input[name=part][value=${+value.slice(0, 2) < 12 ? 'morning' : +value.slice(0, 2) < 18 ? 'afternoon' : 'evening'}]`).check();
  await el.check();
}

test('one subject: day, time, send. The price is the tutor\'s rate and cannot be edited', async ({ page }) => {
  const sent = await open(page);
  await expect(page.locator('#offerPrice')).toHaveCount(0);
  await expect(go(page)).toHaveText('Choose a day');
  await pick(page, 'len', '90');
  await pick(page, 'day', '2026-12-26');
  await expect(go(page)).toHaveText('Choose a time');
  await pick(page, 'hour', '17:00');
  await expect(page.locator('#sumTime')).toHaveText('17:00 to 18:30');
  await expect(page.locator('#priceCharge')).toHaveText('€22.50');
  await go(page).click();
  await expect(page.locator('#sent h1')).toHaveText('Your request is with Test');
  expect(sent.sessions).toMatchObject({ subject: 'European Studies', scheduled_date: '2026-12-26', scheduled_time: '17:00', duration_minutes: 90, price: 22.5, currency: 'EUR', status: 'pending', payment_status: 'unpaid' });
});

test('only teaching days are offered, and blocked days and hours cannot be picked', async ({ page }) => {
  await open(page, {}, { blocks: [
    { blocked_date: '2026-12-26', all_day: true },
    { blocked_date: '2026-12-27', all_day: false, start_time: '14:00:00', end_time: '16:00:00' }] });
  await expect(page.locator('input[name=day]')).not.toHaveCount(0); // loaded
  const days = await page.locator('input[name=day]').evaluateAll((l) => l.map((i) => (i as HTMLInputElement).value));
  expect(days.slice(0, 3)).toEqual(['2026-12-27', '2026-12-29', '2027-01-02']);
  await pick(page, 'day', '2026-12-27');
  await expect(page.locator('input[name=hour][value="15:00"]')).toBeDisabled();
  await expect(page.locator('input[name=hour][value="13:00"]')).toBeEnabled();
  await pick(page, 'hour', '13:00');
  await pick(page, 'len', '120'); // would now run into the blocked time
  await expect(go(page)).toHaveText('Choose a time');
  await page.waitForTimeout(250);
  await openQ(page, 'qDay');
  await page.locator('#moreDays').click();
  expect(await page.locator('input[name=day]').count()).toBe(18);
});

test('a missing answer is pointed out next to its question; any other time can be typed', async ({ page }) => {
  await open(page, { subjects: ['Statistics', 'Calculus'] });
  await go(page).click();
  await expect(page.locator('#qSubject .q-need')).toHaveText('Please enter a subject.');
  await pick(page, 'subj', '');
  await page.locator('#subject').fill('Econometrics');
  await pick(page, 'day', '2026-12-26');
  await page.waitForTimeout(250);
  await openQ(page, 'qTime');
  await page.locator('#otherTime').click();
  await page.locator('#timeInput').fill('18:30');
  await expect(page.locator('#sumTime')).toHaveText('18:30 to 19:30');
  await expect(page.locator('#sumSubject')).toContainText('Econometrics');
  await expect(go(page)).toHaveText('Send request');
});

test('no teaching days set: any day works. No rate: nothing to send', async ({ page }) => {
  await open(page, { availability: null, subjects: null }, { query: '&subject=Microeconomics%20%3Cb%3E' });
  await expect(page.locator('input[name=day][value="2026-12-24"]')).toHaveCount(1);
  await expect(page.locator('#subject')).toHaveValue('Microeconomics <b>');
  await open(page, { hourly_rate: null });
  await expect(page.locator('#alert')).toBeVisible();
  await expect(go(page)).toHaveCount(0);
});

test('the page never gets wider than the screen', async ({ page }) => {
  await open(page, { subjects: ['Donaudampfschifffahrtsgesellschaftsrecht und Verwaltung', 'Law'] });
  await pick(page, 'day', '2026-12-26');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test('the next checked appointment is booked in two taps', async ({ page }) => {
  const sent = await open(page, {}, { slot: '2026-12-29T17:30:00Z' });
  await page.locator('#nextFree').click();
  await expect(go(page)).toHaveText('Send request');
  await go(page).click();
  await expect(page.locator('#sent h1')).toBeVisible();
  const d = await page.evaluate(() => new Date('2026-12-29T17:30:00Z').getHours());
  expect(sent.sessions).toMatchObject({ scheduled_date: '2026-12-29', scheduled_time: String(d).padStart(2, '0') + ':30', duration_minutes: 60, price: 15 });
});

test('only facts on record are shown about the tutor', async ({ page }) => {
  await open(page);
  await expect(page.locator('#facts span')).toHaveCount(0);
  await open(page, { university_verified_at: '2026-11-01', verified_university: 'Test University', review_count: 3, rating_avg: 4.67 });
  await expect(page.locator('#facts')).toHaveText('Verified at Test UniversityRated 4.7 out of 5 (3)');
});

test('phone: one question is open at a time and each answer opens the next', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone');
  await open(page, { subjects: ['Statistics', 'Calculus'] });
  await expect(page.locator('input[name=day]')).not.toHaveCount(0); // loaded
  const isOpen = () => page.locator('.q.open').evaluateAll((l) => l.map((q) => q.id));
  expect(await isOpen()).toEqual(['qSubject']);
  await page.locator('input[name=subj][value=Calculus]').tap({ force: true });
  await expect.poll(isOpen).toEqual(['qDay']);
  await expect(page.locator('#qSubject .q-head b')).toHaveText('Calculus');
  await page.locator('input[name=day]').first().tap({ force: true });
  await expect.poll(isOpen).toEqual(['qTime']);
  await page.locator('input[name=hour][value="14:00"]').tap({ force: true });
  await expect.poll(isOpen).toEqual([]);
  await expect(page.locator('#barBtn')).toHaveText('Send request');
  // everything needed to send fits on one screen, without scrolling
  expect(await page.locator('#qNotes').evaluate((q) => q.getBoundingClientRect().bottom)).toBeLessThan(await page.locator('#bar').evaluate((b) => b.getBoundingClientRect().top));
});

const ROW = { id: 's1', subject: 'Statistics', scheduled_date: '2026-12-27', scheduled_time: '14:00:00', duration_minutes: 60, price: 15, currency: 'EUR', created_at: '2026-12-23T19:00:00Z' };
for (const [status, title, button, href] of [
  ['pending', 'Your request is with Test', 'See my sessions', /studyhq/],
  ['awaiting_payment', 'Test accepted your request', 'Pay €15', /complete-payment(\.html)?\?session=s1/],
  ['declined', "This session can't go ahead", 'Find another tutor', /find-tutors(\.html)?\?q=Statistics/],
] as const) test(`coming back to a sent request: ${status}`, async ({ page }) => {
  await open(page, {}, { query: '&sent=s1', session: { ...ROW, status, payment_due_at: status === 'awaiting_payment' ? '2026-12-24T19:00:00Z' : null } });
  await expect(page.locator('#sent h1')).toHaveText(title);
  await expect(page.locator('#booking')).toBeHidden();
  await expect(page.locator('#sent a.go')).toHaveText(button);
  await expect(page.locator('#sent a.go')).toHaveAttribute('href', href);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test('after sending, the address keeps the request and a note reaches the chat', async ({ page }) => {
  const sent = await open(page);
  await pick(page, 'day', '2026-12-26'); await pick(page, 'hour', '17:00'); await go(page).click();
  await expect(page).toHaveURL(/sent=s1/);
  await page.locator('#prepText').fill('Chapter 3, exercise 4');
  await page.locator('#prep button').click();
  await expect(page.locator('#prepDone')).toContainText('Sent.');
  expect(sent.messages).toMatchObject({ content: 'Chapter 3, exercise 4', receiver_id: TUTOR, conversation_id: 'c1' });
});

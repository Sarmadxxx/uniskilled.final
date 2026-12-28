// Rate a lesson (29 Dec 2026). The database is simulated; no real review is written.
import { test, expect, type Page } from '@playwright/test';
const ME = '00000000-0000-4000-8000-000000000001', SID = '00000000-0000-4000-8000-0000000000aa', H = 3600e3, NOW = +new Date('2026-12-28T18:00:00Z');
test.use({ timezoneId: 'Europe/Berlin' });
const iso = (h: number) => new Date(NOW + h * H).toISOString();
const lesson = (more = {}) => ({ id: SID, student_id: ME, tutor_id: 't1', tutor_name: 'Mira <b>Kessler</b>', subject: 'Statistics II', status: 'completed', duration_minutes: 60, starts_at: iso(-3), completed_at: iso(-2), scheduled_date: '2026-12-28', scheduled_time: '16:00:00', timezone: 'Europe/Berlin', ...more });

async function open(page: Page, row: any, o: { query?: string; review?: any; fail?: string; photo?: string } = {}) {
  const saved: any[] = []; const state = { fail: o.fail };
  await page.clock.install({ time: NOW });
  await page.addInitScript((id) => { localStorage.setItem('sb-orghkbbohnabcietidiv-auth-token', JSON.stringify({ access_token: 'test', refresh_token: 'r', token_type: 'bearer', expires_in: 99999999, expires_at: 4102444800, user: { id, email: 's@example.com', user_metadata: { role: 'student', full_name: 'Test Student' } } })); localStorage.setItem('us_analytics_consent', 'no'); }, ME);
  await page.route(/posthog|sentry\.io/, (r) => r.abort());
  await page.route(/supabase\.co\//, (r) => {
    const q = r.request(), name = new URL(q.url()).pathname.split('/').pop()!, cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: cors });
    if (name === 'user') return r.fulfill({ headers: cors, json: { id: ME, email: 's@example.com' } });
    if (name === 'submit_lesson_review') { saved.push(q.postDataJSON()); return state.fail ? r.fulfill({ status: 400, headers: cors, json: { message: state.fail } }) : r.fulfill({ headers: cors, json: 'r1' }); }
    if (name === 'public_tutors') return r.fulfill({ headers: cors, json: [{ avatar_url: o.photo || '' }] });
    if (name === 'sessions') return r.fulfill({ headers: cors, json: row ? [row] : [] });
    if (name === 'reviews') return r.fulfill({ headers: cors, json: o.review ? [o.review] : [] });
    return r.fulfill({ headers: cors, json: [] });
  });
  await page.goto('rate-lesson.html?session=' + SID + (o.query || ''));
  return { saved, state };
}
const star = (page: Page, n: number) => page.getByRole('radio', { name: n > 1 ? n + ' stars' : '1 star' });
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

test('one question first; the rest appears with a star, and everything is sent once', async ({ page }) => {
  const { saved } = await open(page, lesson());
  await expect(page.locator('#title')).toHaveText('How was your lesson with Mira <b>Kessler</b>?'); await expect(page.locator('#lessonInfo')).toHaveText('Statistics II, Monday 28 December, 16:00');
  await expect(page.locator('#more')).toBeHidden(); await expect(page.locator('#starLabel')).toHaveText('Tap a star to rate'); await fits(page);
  await star(page, 4).click(); await expect(page.locator('#starLabel')).toHaveText('Very good'); await expect(page.locator('#trouble')).toBeHidden();
  await page.getByRole('checkbox', { name: 'Patient' }).click(); await page.getByLabel('Your review').fill('Clear and calm.'); await expect(page.locator('#cc')).toHaveText('15'); await page.getByLabel('Private feedback to UniSkilled').fill('Sound was low.'); await fits(page);
  await page.getByRole('button', { name: 'Submit rating' }).click();
  await expect(page.locator('#doneTitle')).toBeVisible(); await expect(page.getByRole('img', { name: '4 stars' })).toBeVisible(); await expect(page.locator('#bookAgain')).toHaveAttribute('href', 'book-session.html?tutor=t1'); await fits(page);
  expect(saved).toEqual([{ p_session_id: SID, p_rating: 4, p_comment: 'Clear and calm.', p_tags: ['Patient'], p_private_note: 'Sound was low.' }]);
});

test('the stars work with the keyboard', async ({ page }) => {
  await open(page, lesson()); await star(page, 1).focus(); await page.keyboard.press('Space'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight');
  await expect(star(page, 3)).toBeChecked(); await expect(star(page, 3)).toBeFocused(); await expect(page.locator('#starLabel')).toHaveText('Good');
});

test('at most five things can stand out', async ({ page }) => {
  await open(page, lesson(), { query: '&stars=5' });
  for (const t of ['Clear explanations', 'Patient', 'Well prepared', 'Helpful materials', 'Encouraging']) await page.getByRole('checkbox', { name: t }).click();
  await expect(page.getByRole('checkbox', { name: 'On time' })).toBeDisabled(); await page.getByRole('checkbox', { name: 'Patient' }).click(); await expect(page.getByRole('checkbox', { name: 'On time' })).toBeEnabled();
});

test('a low rating offers to report a problem while that is possible', async ({ page }) => {
  await open(page, lesson(), { query: '&stars=2' }); await expect(page.locator('#trouble')).toContainText('within 48 hours');
  await page.getByRole('button', { name: 'Submit rating' }).click(); await expect(page.locator('#doneText')).toContainText('report a problem'); await expect(page.locator('#bookAgain')).toBeHidden();
});
test('after the 48 hours a low rating no longer promises a report', async ({ page }) => {
  await open(page, lesson({ completed_at: iso(-60), starts_at: iso(-61) }), { query: '&stars=1' }); await expect(page.locator('#starLabel')).toHaveText('Poor'); await expect(page.locator('#trouble')).toBeHidden();
  await page.getByRole('button', { name: 'Submit rating' }).click(); await expect(page.locator('#doneText')).toContainText('reads every low rating'); await expect(page.locator('#doneText')).not.toContainText('48 hours');
});

test('an earlier rating can be changed, and a failed save keeps everything', async ({ page }) => {
  const { state, saved } = await open(page, lesson(), { review: { rating: 5, comment: 'Great', tags: ['On time'], created_at: iso(-24) }, fail: 'boom' });
  await expect(star(page, 5)).toBeChecked(); await expect(page.getByRole('checkbox', { name: 'On time' })).toBeChecked(); await expect(page.locator('#comment')).toHaveValue('Great');
  await page.getByRole('button', { name: 'Update rating' }).click(); await expect(page.getByRole('alert')).toHaveText("Your rating couldn't be saved. Please try again."); await expect(page.locator('#comment')).toHaveValue('Great');
  state.fail = undefined; await page.getByRole('button', { name: 'Update rating' }).click(); await expect(page.locator('#doneTitle')).toBeVisible(); expect(saved).toHaveLength(2);
});

for (const [name, row, review, text] of [
  ['before the lesson', lesson({ status: 'confirmed', completed_at: null, starts_at: iso(5) }), null, 'once it has taken place'],
  ['after 14 days', lesson(), { rating: 5, tags: [], created_at: iso(-15 * 24) }, 'already rated'],
  ['a cancelled lesson', lesson({ status: 'cancelled' }), null, "didn't take place"],
  ["someone else's lesson", lesson({ student_id: 'other' }), null, 'Only the student'],
  ['an unknown lesson', null, null, 'could not be found'],
] as const) test('not possible: ' + name, async ({ page }) => {
  await open(page, row, { review }); await expect(page.locator('#blockedText')).toContainText(text); await expect(page.locator('#form')).toBeHidden(); await fits(page);
});

test('the tutor photo replaces the initials', async ({ page }) => {
  await page.route(/photo\.test/, (r) => r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"/>' }));
  await open(page, lesson(), { photo: 'https://photo.test/a.svg' }); await expect(page.locator('#face img')).toBeVisible();
});

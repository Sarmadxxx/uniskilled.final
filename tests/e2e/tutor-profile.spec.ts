// Public tutor profile: real data only, booking links intact. The database is simulated; no real data is touched.
import { test, expect, type Page } from '@playwright/test';

const ID = '00000000-0000-4000-8000-000000000009';
async function open(page: Page, tutor: Record<string, unknown>, reviews: unknown[] = []) {
  await page.route(/posthog|sentry\.io/, (r) => r.abort());
  await page.route(/supabase\.co\//, (r) => {
    const table = new URL(r.request().url()).pathname.split('/').pop() || '';
    const one = (r.request().headers()['accept'] || '').includes('vnd.pgrst.object');
    const data: Record<string, unknown> = {
      public_tutors: { id: ID, full_name: 'Test Tutor', country: 'Germany', created_at: '2026-06-14T00:00:00Z' },
      tutor_profiles: { user_id: ID, hourly_rate: 20, currency: 'EUR', ...tutor },
    };
    if (table === 'reviews') return r.fulfill({ json: reviews });
    const row = data[table] ?? null;
    return r.fulfill({ json: one ? row : row ? [row] : [] });
  });
  await page.goto(`tutor-profile.html?id=${ID}`);
  await expect(page.locator('#profileName')).toHaveText('Test Tutor');
  await expect(page.locator('#rateDisplay')).toHaveText('€20');
}

test('a visitor books through sign-in and comes back to this tutor and subject', async ({ page }) => {
  await open(page, { subjects: ['Statistics'], availability: ['mon', 'wed'] });
  const back = async (sel: string) => new URL(await page.locator(sel).first().evaluate((a: HTMLAnchorElement) => a.href)).searchParams.get('redirect') || '';
  expect(await back('#bookActions .book-btn')).toContain(`book-session.html?tutor=${ID}`);
  expect(await back('#bookActions .msg-btn')).toContain(`messages.html?with=${ID}`);
  expect(await back('#subjectsBody .tp-course-book')).toContain('subject=Statistics');
  await expect(page.locator('#pfNextDays a')).toHaveCount(4);
});

test('nothing is shown that the tutor does not have', async ({ page }) => {
  await open(page, { subjects: null, availability: [] });
  await expect(page.locator('#verifiedBadge')).toBeHidden();
  for (const id of ['statSessions', 'statRating', 'statReviews', 'about', 'availability', 'styleBody', 'pfNext']) await expect(page.locator('#' + id)).toBeHidden();
});

test('the page never gets wider than the screen', async ({ page }) => {
  await open(page, { subjects: ['Donaudampfschifffahrtsgesellschaftsrecht und Verwaltung'], availability: ['sun'], teaching_style: 'x'.repeat(200) });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test('no zeros or "nothing added yet" flash while the data loads', async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((ok) => { release = ok; });
  await page.route(/supabase\.co\//, async (r) => {
    const table = new URL(r.request().url()).pathname.split('/').pop() || '';
    if (table === 'reviews') await held;
    const one = (r.request().headers()['accept'] || '').includes('vnd.pgrst.object');
    const row = ({ public_tutors: { id: ID, full_name: 'Test Tutor' }, tutor_profiles: { user_id: ID, hourly_rate: 20, subjects: ['Statistics'] } } as Record<string, unknown>)[table] ?? null;
    return r.fulfill({ json: one ? row : row ? [row] : [] });
  });
  await page.goto(`tutor-profile.html?id=${ID}`);
  await expect(page.locator('#profileName')).toHaveText('Test Tutor');
  for (const id of ['statReviews', 'coursesBody', 'rateDisplay']) await expect(page.locator('#' + id)).toBeHidden();
  release();
  await expect(page.locator('#rateDisplay')).toBeVisible();
  await expect(page.locator('#coursesBody')).toBeHidden();
});

test('an unknown tutor gets a clear message and no empty profile', async ({ page }) => {
  await page.route(/supabase\.co\//, (r) => r.fulfill({ json: (r.request().headers()['accept'] || '').includes('vnd.pgrst.object') ? null : [] }));
  await page.goto(`tutor-profile.html?id=${ID}`);
  await expect(page.locator('#profileName')).toHaveText('Tutor not found');
  await expect(page.locator('.pf-cols')).toBeHidden();
});

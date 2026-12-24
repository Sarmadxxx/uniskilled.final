// The tutor profile leaves out blocked days, using dates only. The database is simulated.
import { test, expect } from '@playwright/test';
test.use({ timezoneId: 'Europe/Berlin' });
test('a blocked day is not shown as available on the profile', async ({ page }) => {
  const id = '00000000-0000-4000-8000-000000000009', reads: string[] = [];
  await page.clock.setFixedTime(new Date('2026-12-23T12:00:00Z'));
  await page.route(/posthog|sentry\.io/, (r) => r.abort());
  await page.route(/supabase\.co\//, (r) => {
    const u = r.request().url(), one = (r.request().headers()['accept'] || '').includes('vnd.pgrst.object');
    reads.push(u);
    if (u.includes('/rpc/tutor_blocked_days')) return r.fulfill({ json: ['2026-12-29'] });
    const row = u.includes('/tutor_profiles') ? { user_id: id, is_active: true, hourly_rate: 15, currency: 'EUR', subjects: ['Statistics'], availability: ['tue'] } : /\/(public_)?(users|tutors)/.test(u) ? { id, full_name: 'Test Tutor' } : null;
    return r.fulfill({ json: one ? row : row ? [row] : [] });
  });
  await page.goto(`tutor-profile.html?id=${id}`);
  await expect(page.locator('.pf-day.on')).toHaveCount(1); // Tuesdays 29 Dec (blocked) and 5 Jan
  await expect(page.locator('.pf-day.on')).toContainText('5');
  expect(reads.some((u) => u.includes('tutor_blocked_slots'))).toBe(false);
});

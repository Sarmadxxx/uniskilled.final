// Tutor's weekly teaching hours. The database is simulated; no real data is touched.
import { test, expect, type Page } from '@playwright/test';
const ME = '00000000-0000-4000-8000-000000000001';
test.use({ timezoneId: 'Europe/Berlin' });
async function open(page: Page, profile: Record<string, unknown>) {
  const sent: any[] = [];
  await page.addInitScript((id) => localStorage.setItem('sb-orghkbbohnabcietidiv-auth-token', JSON.stringify({
    access_token: 'test', refresh_token: 'r', token_type: 'bearer', expires_in: 99999999, expires_at: 4102444800,
    user: { id, email: 't@example.com', user_metadata: { role: 'tutor' } } })), ME);
  await page.route(/posthog|sentry\.io/, (r) => r.abort());
  await page.route(/supabase\.co\//, (r) => {
    const q = r.request(), one = (q.headers()['accept'] || '').includes('vnd.pgrst.object');
    if (q.url().includes('/tutor_profiles')) {
      if (q.method() === 'PATCH') { sent.push(q.postDataJSON()); return r.fulfill({ json: [{ user_id: ME }] }); }
      const row = { user_id: ME, teaching_hours: null, hours_zone: null, teaching_zone: null, availability: ['tue', 'sat'], ...profile };
      return r.fulfill({ json: one ? row : [row] });
    }
    return r.fulfill({ json: one ? null : [] });
  });
  await page.goto('manage-availability.html');
  await expect(page.locator('#week')).toBeVisible();
  return sent;
}

test('a tutor sets hours, uses them for every day, and saves days and time zone together', async ({ page }) => {
  const sent = await open(page, {});
  await expect(page.locator('#wkState')).toContainText('08:00 to 22:00');
  await expect(page.locator('[data-on=tue]')).toBeChecked();
  await expect(page.locator('[data-on=mon]')).not.toBeChecked();
  await page.locator('select[data-day=tue][data-end="0"]').selectOption('16:00');
  await page.locator('select[data-day=tue][data-end="1"]').selectOption('20:00');
  await page.locator('[data-copy]').click();
  await page.locator('[data-add=sat]').click();
  await page.locator('#wkSave').click();
  await expect(page.locator('#wkMsg')).toHaveText('Saved. Students now see these hours.');
  expect(sent).toEqual([{ teaching_hours: { tue: [['16:00', '20:00']], sat: [['16:00', '20:00'], ['21:00', '23:00']] }, hours_zone: 'Europe/Berlin', availability: ['tue', 'sat'] }]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test('hours that cannot work are explained and not saved', async ({ page }) => {
  const sent = await open(page, { teaching_hours: { tue: [['16:00', '20:00']] }, hours_zone: 'Asia/Qatar', availability: ['tue'] });
  await expect(page.locator('#wkZone')).toHaveValue('Asia/Qatar');
  await expect(page.locator('#wkSave')).toBeDisabled();
  await page.locator('select[data-day=tue][data-end="1"]').selectOption('16:00');
  await page.locator('#wkSave').click();
  await expect(page.locator('#wkMsg')).toContainText('at least 1 hour');
  await page.locator('[data-on=tue]').uncheck();
  await page.locator('#wkSave').click();
  await expect(page.locator('#wkMsg')).toContainText('at least one day');
  expect(sent).toEqual([]);
});

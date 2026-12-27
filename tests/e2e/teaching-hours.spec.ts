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

test('hours can be drawn on the week, moved, and joined', async ({ page, isMobile }) => {
  test.skip(isMobile, 'phones use the list');
  await page.setViewportSize({ width: 1440, height: 1100 });
  const sent = await open(page, { teaching_hours: { tue: [['16:00', '18:00']] }, hours_zone: 'Europe/Berlin', availability: ['tue'] });
  const box = (await page.locator('#drGrid').boundingBox())!, x = (d: number) => box.x + box.width * (d + .5) / 7, y = (h: number) => box.y + box.height * (h - 6) / 18;
  const drag = async (d: number, a: number, b: number) => { await page.mouse.move(x(d), y(a)); await page.mouse.down(); await page.mouse.move(x(d), y((a + b) / 2)); await page.mouse.move(x(d), y(b)); await page.mouse.up(); };
  await drag(3, 10.1, 11.9);                                                       // a new stretch on Thursday
  await expect(page.locator('select[data-day=thu][data-end="0"]')).toHaveValue('10:00');
  await expect(page.locator('select[data-day=thu][data-end="1"]')).toHaveValue('12:00');
  await drag(1, 17, 18);                                                           // Tuesday, one hour later
  await expect(page.locator('select[data-day=tue][data-end="0"]')).toHaveValue('17:00');
  await drag(1, 14.1, 17.4);                                                       // reaches the other stretch: they become one
  await expect(page.locator('select[data-day=tue]')).toHaveCount(2);
  await expect(page.locator('#wkSum')).toHaveText('7 hours a week, on 2 days');
  await page.locator('#wkSave').click();
  await expect(page.locator('#wkMsg')).toHaveText('Saved. Students now see these hours.');
  expect(sent[0].teaching_hours).toEqual({ tue: [['14:00', '19:00']], thu: [['10:00', '12:00']] });
});

test('time off: several days at once, a warning about booked lessons, and one line to remove them', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-27T11:00:00Z'));
  let rows: any[] = []; const gone: string[] = [];
  await open(page, { teaching_hours: { tue: [['16:00', '18:00']] }, hours_zone: 'Europe/Berlin' });
  await page.route(/rest\/v1\/sessions/, (r) => r.fulfill({ json: [{ starts_at: '2026-12-29T23:30:00Z', status: 'confirmed' }] }));   // 30 Dec in Berlin
  await page.route(/rest\/v1\/tutor_blocked_slots/, (r) => {
    const m = r.request().method();
    if (m === 'POST') { rows = r.request().postDataJSON().map((b: any, i: number) => ({ id: `b${i}`, ...b })); return r.fulfill({ status: 201, json: [] }); }
    if (m === 'DELETE') { gone.push(decodeURIComponent(r.request().url())); rows = []; return r.fulfill({ json: [] }); }
    return r.fulfill({ json: rows });
  });
  await page.reload();
  await page.locator('[data-key="2026-12-29"]').click();
  await expect(page.locator('#blockWarn')).toBeHidden();
  await page.locator('#blockLast').fill('2026-12-31');
  await page.locator('#blockLast').blur();
  await expect(page.locator('#selectedDateLabel')).toHaveText('29 December to 31 December');
  await expect(page.locator('#blockWarn')).toContainText('1 lesson');
  await page.locator('#blockReason').fill('Exams');
  await page.locator('#blockSave').click();
  await expect(page.locator('#blockedList li')).toHaveCount(1);
  expect(rows.map((r) => [r.blocked_date, r.all_day, r.start_time, r.reason])).toEqual(['2026-12-29', '2026-12-30', '2026-12-31'].map((d) => [d, true, null, 'Exams']));
  await expect(page.locator('[data-key="2026-12-30"]')).toHaveClass(/full/);
  await page.locator('#blockedList button').click();
  await expect(page.locator('#offEmpty')).toHaveText('No time off planned.');
  expect(gone[0]).toContain('id=in.(b0,b1,b2)');
});

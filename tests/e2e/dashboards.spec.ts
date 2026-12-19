// Signed-in dashboard regressions. The database and login are simulated with fake answers,
// so these tests never touch real accounts or data.
//
// Bugs fixed 2026-11-20 (audit of 19 Nov):
//  1. Since the shared navy header (26 Oct) the notification bell never appeared: notifications.js
//     looked for a <nav> that the new header doesn't have.
//  2. On phones both dashboards rendered wider than the screen (filter chips widened the grid),
//     cutting off buttons on the right.
//  3. On phones a tutor's tab (Notifications, Requests, …) opened ~1,100 px down, under the menu,
//     so the tap looked like it did nothing.
import { test, expect, type Page } from '@playwright/test';

const REF = 'orghkbbohnabcietidiv';
const KEY = `sb-${REF}-auth-token`;
const UID = '00000000-0000-4000-8000-000000000002';
// Obviously fake token, assembled at runtime so the secret scanner never mistakes it for a real key.
const fakeToken = ['test', Buffer.from(JSON.stringify({ sub: UID })).toString('base64url'), 'not-signed'].join('.');

function user(role: 'student' | 'tutor') {
  return { id: UID, email: `${role}@example.com`, aud: 'authenticated', role: 'authenticated', user_metadata: { role, full_name: `Test ${role}` }, app_metadata: {} };
}

const notifications = [1, 2, 3].map((i) => ({
  id: `n${i}`, user_id: UID, type: i === 1 ? 'new_message' : 'booking_request',
  title: `Test notification ${i}`, body: 'Body', read: false, link: '',
  created_at: new Date(Date.now() - i * 60_000).toISOString(),
}));

async function signIn(page: Page, role: 'student' | 'tutor') {
  const u = user(role);
  const session = { access_token: fakeToken, token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'test-refresh', user: u };
  await page.addInitScript(([k, v]) => { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } }, [KEY, JSON.stringify(session)]);
  await page.route(/posthog|sentry\.io|api\.github\.com/, (r) => r.abort());
  await page.route(/supabase\.co\//, (r) => {
    const url = new URL(r.request().url());
    const single = (r.request().headers()['accept'] || '').includes('vnd.pgrst.object');
    if (url.pathname.startsWith('/auth/v1/user')) return r.fulfill({ json: u });
    if (url.pathname.startsWith('/auth/v1/token')) return r.fulfill({ json: session });
    if (r.request().method() === 'HEAD') return r.fulfill({ status: 200, headers: { 'content-range': '*/0' } });
    if (url.pathname.startsWith('/rest/v1/notifications') && r.request().method() === 'GET') return r.fulfill({ json: notifications });
    if (url.pathname.startsWith('/rest/v1/users')) {
      const row = { id: UID, full_name: u.user_metadata.full_name, role, roles: [role] };
      return r.fulfill({ json: single ? row : [row] });
    }
    return r.fulfill({ json: single ? null : [] });
  });
}

async function pageWidth(page: Page) {
  return page.evaluate(() => ({ doc: document.documentElement.scrollWidth, vw: window.innerWidth, screen: window.screen.width }));
}

for (const role of ['student', 'tutor'] as const) {
  const file = `${role}-dashboard.html`;

  test(`${role} dashboard: notification bell is in the header and opens/closes`, async ({ page }) => {
    await signIn(page, role);
    await page.goto(file);
    const bell = page.locator('#site-nav #uskBell');
    await expect(bell).toBeVisible();
    await expect(bell.locator('.usk-count')).toHaveText('3');
    await bell.click();
    await expect(page.locator('#uskPanel')).toBeVisible();
    await expect(page.locator('#uskPanel .usk-item')).toHaveCount(3);
    await page.keyboard.press('Escape');
    await expect(page.locator('#uskPanel')).toBeHidden();
    await bell.click();
    await expect(page.locator('#uskPanel')).toBeVisible();
    await page.mouse.click(5, 300); // outside the panel
    await expect(page.locator('#uskPanel')).toBeHidden();
  });

  test(`${role} dashboard: page is never wider than the screen`, async ({ page }) => {
    await signIn(page, role);
    await page.goto(role === 'tutor' ? `${file}?tab=notifications` : file);
    await expect(page.locator('#uskBell')).toBeVisible();
    const w = await pageWidth(page);
    expect(w.vw, 'layout viewport widened by content').toBeLessThanOrEqual(w.screen);
    expect(w.doc, 'horizontal scrolling').toBeLessThanOrEqual(w.vw);
  });

  test(`${role} dashboard: Messages link opens the inbox`, async ({ page }) => {
    await signIn(page, role);
    if (role === 'tutor') {
      await page.goto(file);
      await page.locator('.sidebar-nav a.nav-item[href^="messages"]').first().click();
    } else {
      // Students: the old dashboard now forwards to Study Campus, whose menu holds Messages
      // (side menu on desktop; on phones the menu slides in from "More" in the tab bar).
      await page.goto('studyhq.html');
      await expect(page.locator('.cp')).toBeVisible();
      if ((page.viewportSize()?.width ?? 1280) <= 760) await page.locator('.cp-tabbar [data-cp="menu"]').click();
      await page.locator('.cp-side a[href^="messages"]').click();
    }
    await expect(page).toHaveURL(/\/messages(\.html)?$/);
  });
}

test('tutor dashboard: a tab opens in view, even on phones', async ({ page }) => {
  await signIn(page, 'tutor');
  for (const tab of ['notifications', 'requests', 'sessions', 'reviews']) {
    await page.goto(`tutor-dashboard.html?tab=${tab}`);
    const section = page.locator(`#page-${tab}`);
    await expect(section).toBeVisible();
    await expect(section).toBeInViewport();
  }
});

test('tutor dashboard: an unknown tab falls back to the overview', async ({ page }) => {
  await signIn(page, 'tutor');
  await page.goto('tutor-dashboard.html?tab=nope');
  await expect(page.locator('#page-overview')).toBeVisible();
});

test('old student dashboard links open My sessions in Study Campus, with the notification bell', async ({ page }) => {
  await signIn(page, 'student');
  await page.goto('student-dashboard.html#notifsCard');
  await page.waitForURL(/studyhq(\.html)?#\/sessions/);
  await expect(page.locator('#uskBell')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'My sessions & bookings' })).toBeVisible();
});

// The Overlook (19 Dec 2026): today's lessons are lit windows, and the classroom is only offered close to
// the start, because opening it tells the student that the lesson has begun.
async function withLessons(page: Page, minutesAhead: number[]) {
  await signIn(page, 'tutor');
  await page.clock.setFixedTime(new Date('2026-12-19T12:00:00Z'));
  const now = Date.parse('2026-12-19T12:00:00Z');
  const rows = minutesAhead.map((m, i) => ({
    id: `s${i}`, tutor_id: UID, student_id: `u${i}`, student_name: `Student${i} Test`, subject: 'Statistics II', status: m < -60 ? 'completed' : 'confirmed',
    price: 20, currency: 'EUR', duration_minutes: 60, starts_at: new Date(now + m * 60_000).toISOString(), ends_at: new Date(now + (m + 60) * 60_000).toISOString(),
    completed_at: m < -60 ? new Date(now + (m + 60) * 60_000).toISOString() : null, scheduled_date: '2026-12-19', scheduled_time: '12:00:00', timezone: 'UTC',
  }));
  await page.route(/rest\/v1\/sessions/, (r) => r.fulfill({ json: r.request().url().includes('eq.pending') ? [] : rows }));
}

test('tutor overview: next lesson and lesson windows', async ({ page }) => {
  await withLessons(page, [-120, 180, 300]);
  await page.goto('tutor-dashboard.html');
  await expect(page.locator('#ovWho')).toContainText('with Student1');
  await expect(page.locator('#ovLine')).toHaveText('Next lesson, in 3 hours');
  await expect(page.locator('#ovGo')).toHaveText('See lesson');
  await expect(page.locator('.ovk-win')).toHaveCount(3);
  await expect(page.locator('.ovk-win.next b')).toContainText('Student1');
  await expect(page.locator('#statSessions')).toHaveText('1');
  await expect(page.locator('#statEarnings')).toHaveText('€16');
});

test('tutor overview: the lesson can be opened from 15 minutes before', async ({ page }) => {
  await withLessons(page, [10]);
  await page.goto('tutor-dashboard.html');
  await expect(page.locator('#ovGo')).toHaveText('Open lesson');
});

test('tutor overview: nothing booked, and the hero stays out of the other tabs', async ({ page }) => {
  await withLessons(page, []);
  await page.goto('tutor-dashboard.html');
  await expect(page.locator('#ovWho')).toHaveText('No lessons booked yet');
  await expect(page.locator('#ovGo')).toHaveAttribute('href', 'manage-availability');
  await page.goto('tutor-dashboard.html?tab=sessions');
  await expect(page.locator('#page-sessions')).toBeVisible();
  await expect(page.locator('#ovHero')).toBeHidden();
});

// 19 Dec 2026: Messages and the dashboard's own sections had no way back.
test('tutor: every page opened from the dashboard menu has a way back to it', async ({ page }) => {
  await signIn(page, 'tutor');
  await page.goto('tutor-dashboard.html');
  await expect(page.locator('#ovHi')).toHaveClass(/ready/);
  for (const path of ['messages.html', 'calendar.html', 'manage-availability.html', 'feed.html', 'tutor-dashboard.html?tab=notifications', 'tutor-dashboard.html?tab=sessions', 'tutor-dashboard.html?tab=referrals']) {
    await page.goto(path);
    const back = page.locator('a[data-back]:visible');
    await expect(back, path).toHaveText('← Back to Dashboard');
    await expect(back, path).toBeInViewport();
    await back.click();
    await expect(page, path).toHaveURL(/\/tutor-dashboard$/);
  }
  await page.goto('studyhq.html');
  await page.locator('.cp-back').click();
  await expect(page).toHaveURL(/\/tutor-dashboard(\?mode=tutor)?$/);
});

test('student: Back on Messages leads to Study Campus', async ({ page }) => {
  await signIn(page, 'student');
  await page.goto('messages.html');
  await expect(page.locator('a[data-back]')).toHaveAttribute('href', 'studyhq.html');
});

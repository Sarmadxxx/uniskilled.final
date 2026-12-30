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

/** On phones the Study Campus menu opens with the button in the bottom bar. */
async function openMenu(page: Page) {
  if (page.viewportSize()!.width > 760) return;
  await page.waitForLoadState('networkidle');
  await page.locator('.cp-tabbar [data-cp="menu"]').click();
}

async function pageWidth(page: Page) {
  return page.evaluate(() => ({ doc: document.documentElement.scrollWidth, vw: window.innerWidth, screen: window.screen.width }));
}

for (const role of ['student', 'tutor'] as const) {
  const file = `${role}-dashboard.html`;

  test(`${role} dashboard: notification bell is in the header and opens/closes`, async ({ page }) => {
    await signIn(page, role);
    await page.goto(role === 'tutor' ? `${file}?tab=requests` : file);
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

  test(`${role} dashboard: Messages link opens the inbox`, async ({ page, isMobile }) => {
    await signIn(page, role);
    if (role === 'tutor') {
      await page.goto(`${file}?tab=requests`);
      await page.locator(isMobile ? '.sidebar-nav a.nav-item[href^="messages"]' : '.cf-side a[href^="messages"]').first().click();
    } else {
      await page.goto('studyhq.html');
      await openMenu(page);
      const campus = page.getByRole('navigation', { name: 'Study Campus', exact: true });
      await expect(campus).toBeVisible();
      await campus.getByRole('link', { name: /^Messages/ }).click();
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

test('tutor dashboard: an unknown tab falls back to Earnings & payouts', async ({ page }) => {
  await signIn(page, 'tutor');
  await page.goto('tutor-dashboard.html?tab=nope');
  await expect(page.locator('#page-earnings')).toBeVisible();
});

test('old student dashboard links open My sessions in Study Campus, with the notification bell', async ({ page }) => {
  await signIn(page, 'student');
  await page.goto('student-dashboard.html#notifsCard');
  await page.waitForURL(/studyhq(\.html)?#\/sessions/);
  await expect(page.locator('#uskBell')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'My sessions & bookings' })).toBeVisible();
});

// 22 Dec 2026: Study Campus is the home page for tutors too. The old tutor home is gone; what only it
// showed (earnings, courses, verification) is on Earnings & payouts.
async function asTutor(page: Page, lessons: { m: number; status: string }[] = []) {
  await signIn(page, 'tutor');
  const now = Date.now();
  const rows = lessons.map(({ m, status }, i) => ({
    id: `s${i}`, tutor_id: UID, student_id: `u${i}`, student_name: `Student${i} Test`, subject: 'Statistics II', status, price: 20, currency: 'EUR', duration_minutes: 60,
    starts_at: new Date(now + m * 60_000).toISOString(), ends_at: new Date(now + (m + 60) * 60_000).toISOString(),
    completed_at: status === 'completed' ? new Date(now + (m + 60) * 60_000).toISOString() : null, scheduled_date: '2026-12-19', scheduled_time: '12:00:00', timezone: 'UTC',
  }));
  await page.route(/rest\/v1\/sessions/, (r) => r.fulfill({ json: r.request().url().includes('student_id=eq') ? [] : rows }));
  await page.route(/rest\/v1\/tutor_profiles/, (r) => r.fulfill({ json: (r.request().headers()['accept'] || '').includes('vnd.pgrst.object') ? { user_id: UID, subjects: ['Statistics II'], currency: 'EUR', hourly_rate: 20 } : [{ user_id: UID }] }));
}

test('tutor: the old home address opens Study Campus', async ({ page }) => {
  await asTutor(page);
  await page.goto('tutor-dashboard.html');
  await page.waitForURL(/\/studyhq/);
  await openMenu(page);
  await expect(page.locator('.quad-menu')).toBeVisible();
});

test('tutor: Study Campus shows the next lesson, open requests and every tutor page', async ({ page }) => {
  await asTutor(page, [{ m: 180, status: 'confirmed' }, { m: 600, status: 'pending' }, { m: 900, status: 'pending' }]);
  await page.goto('studyhq.html#/overview');
  await expect(page.locator('.quad-now')).toContainText('with Student0');
  await expect(page.locator('.quad-go')).toHaveText('Answer 2 booking requests');
  const teaching = page.locator('[data-quad=teaching]');
  await openMenu(page);
  await teaching.locator('summary').click();
  for (const name of ['Booking requests', 'Sessions', 'Calendar', 'Availability', 'Open subject requests', 'Earnings & payouts', 'Reviews', 'Notifications', 'My tutor profile'])
    await expect(teaching.getByRole('link', { name: new RegExp(`^${name}`) })).toBeVisible();
  await expect(teaching.getByRole('link').first()).toHaveText('My tutor profile');
  await expect(teaching.getByRole('link', { name: 'Group sessions' })).toBeVisible(); // tutors can create their first exam session
  await page.keyboard.press('Escape');
  await expect(teaching.getByRole('link', { name: 'Reviews' })).toBeHidden();
  await expect(teaching.locator('summary')).toContainText('2');
  await openMenu(page);                                                                         // Escape closed it on phones
  await teaching.locator('summary').click();
  await teaching.getByRole('link', { name: 'Earnings & payouts' }).click();
  await expect(page.locator('#page-earnings')).toBeVisible();
});

test('tutor: Earnings & payouts keeps the numbers from the old home', async ({ page }) => {
  await asTutor(page, [{ m: -120, status: 'completed' }, { m: 180, status: 'confirmed' }]);
  await page.goto('tutor-dashboard.html?tab=overview');   // address used by payout notifications
  await expect(page.locator('#page-earnings')).toBeVisible();
  await expect(page.locator('#statSessions')).toHaveText('1');
  await expect(page.locator('#statEarnings')).toHaveText('€16');
});

test('tutor: Earnings shows where each payment is, and leaves out lessons nobody paid for', async ({ page }) => {
  await asTutor(page);
  const h = 3600e3, now = Date.now(), row = (id: string, end: number, status: string, more = {}) => ({ id, tutor_id: UID, student_id: 'u', student_name: `Student ${id} <b>x</b>`, subject: 'Statistics II', status, payment_status: 'paid', price: 20, currency: 'EUR', duration_minutes: 60, starts_at: new Date(now + end - h).toISOString(), ends_at: new Date(now + end).toISOString(), completed_at: status === 'completed' ? new Date(now + end).toISOString() : null, ...more });
  const rows = [row('ahead', 30 * h, 'confirmed'), row('hold', -5 * h, 'completed'), row('out', -100 * h, 'completed'), row('dispute', -60 * h, 'completed'), row('unpaid', -200 * h, 'completed', { payment_status: 'unpaid' }), row('refunded', -300 * h, 'completed')];
  const pay = (id: string, status: string, released: string | null = null) => ({ session_id: id, group_session_id: null, status, tutor_payout: 16, currency: 'EUR', released_at: released });
  await page.route(/rest\/v1\/sessions/, (r) => r.request().method() === 'HEAD' ? r.fulfill({ status: 200, headers: { 'content-range': '*/6', 'access-control-expose-headers': 'content-range' } }) : r.fulfill({ json: r.request().url().includes('student_id=eq') || r.request().url().includes('status=eq.pending') ? [] : rows }));
  await page.route(/rest\/v1\/payments/, (r) => r.fulfill({ json: [pay('ahead', 'paid'), pay('hold', 'paid'), pay('out', 'released', new Date(now - 50 * h).toISOString()), pay('dispute', 'paid'), pay('refunded', 'refunded')] }));
  await page.route(/rest\/v1\/disputes/, (r) => r.fulfill({ json: [{ session_id: 'dispute' }] }));
  await page.route(/rpc\/get_my_tutor_private/, (r) => r.fulfill({ json: { stripe_account_id: 'a', stripe_account_status: 'active' } }));
  await page.goto('tutor-dashboard.html?tab=earnings');
  await expect(page.locator('#enAhead')).toHaveText('€16');
  await expect(page.locator('#enHold')).toHaveText('€32');
  await expect(page.locator('#enOut')).toHaveText('€16');
  await expect(page.locator('#statEarnings')).toHaveText('€48');
  const list = page.locator('.en-list li');
  await expect(list).toHaveCount(4);
  await expect(list.filter({ hasText: 'Student hold <b>x</b>' })).toContainText('On hold until');
  await expect(list.filter({ hasText: 'Student dispute' })).toContainText('Problem being looked at');
  await expect(page.locator('#payoutTitle')).toHaveText('Bank account connected');
  await expect(page.locator('#payoutSetupBtn')).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test('tutor: before the first lesson, Earnings says what a lesson would pay', async ({ page }) => {
  await asTutor(page);
  await page.route(/rest\/v1\/tutor_profiles/, (r) => r.fulfill({ json: [{ user_id: UID, currency: 'EUR', hourly_rate: 20 }] }));
  await page.goto('tutor-dashboard.html?tab=earnings');
  await expect(page.locator('.en-ex tbody tr').first()).toContainText('€16.00');
  await expect(page.locator('#payoutSetupBtn')).toBeHidden();
  await expect(page.locator('#payoutNote')).toContainText('booking request');
});

test('tutor: every tutor page has a way back to Study Campus', async ({ page, isMobile }) => {
  await asTutor(page);
  for (const path of ['messages.html', 'calendar.html', 'manage-availability.html', 'feed.html', 'tutor-dashboard.html?tab=notifications', 'tutor-dashboard.html?tab=sessions', 'tutor-dashboard.html?tab=earnings', 'tutor-dashboard.html?tab=referrals']) {
    await page.goto(path);
    // Wide screens: the Study Campus menu itself (the feed keeps its link). Phones: the link at the top.
    const menu = !isMobile && path !== 'feed.html';
    const back = menu ? page.locator('.cf-side').getByRole('link', { name: 'Home' }) : page.locator('a[data-back]:visible');
    if (!menu) await expect(back, path).toHaveText('← Back to Study Campus');
    await expect(back, path).toBeInViewport();
    await back.click();
    await expect(page, path).toHaveURL(/\/studyhq(\.html)?(#\/overview)?$/);
  }
});

test('student: the menu has no tutor tools', async ({ page }) => {
  await signIn(page, 'student');
  await page.goto('studyhq.html');
  await openMenu(page);
  await expect(page.locator('.quad-menu')).toBeVisible();
  await expect(page.locator('[data-quad=teaching]')).toHaveCount(0);
});

test('student: Back on Messages leads to Study Campus', async ({ page }) => {
  await signIn(page, 'student');
  await page.goto('messages.html');
  await expect(page.locator('a[data-back]')).toHaveAttribute('href', 'studyhq.html');
});

// Every Study Campus page: the home page's menu at the left, the campus picture behind, the page itself beside it.
test('one menu and the campus picture on every Study Campus page', async ({ page, isMobile }) => {
  await page.addInitScript(() => { try { localStorage.setItem('us_analytics_consent', 'no'); } catch { /* storage off */ } });   // the cookie question covers the phone tab bar
  await page.goto('/studyhq.html?demo=1#/overview');
  const names = () => page.locator('.quad-menu > a, .quad-menu > details > summary').evaluateAll((l) => l.map((e) => e.childNodes[0].textContent));
  const home = await names();
  for (const [r, open] of [['today', 'Today'], ['courses', 'My courses'], ['library', 'Library'], ['learn', 'Quiz me'], ['companion', 'Campus AI'], ['assignments', 'Deadlines & exams'], ['sessions', 'My lessons'], ['settings', 'Settings']]) {
    await page.evaluate((x) => { location.hash = '#/' + x; }, r);
    await expect(page.locator('.quad-menu a[aria-current="page"]')).toContainText(open);
    expect(await names()).toEqual(home);
    await expect(page.locator('.quad-bg .quad-art')).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
  if (isMobile) await page.locator('.cp-tabbar [data-cp="menu"]').click();
  expect(home).toEqual(['Home', 'Today', 'Study Tools', 'Tutoring', 'Plan', 'Messages', 'Settings']);
  const plan = page.locator('[data-quad=plan]');
  if (!(await plan.getByRole('link', { name: 'Weekly planner' }).isVisible())) await plan.locator('summary').click();
  await plan.getByRole('link', { name: 'Weekly planner' }).click();
  await expect(page).toHaveURL(/#\/planner/);
});

test('tutor: Messages and the Teaching pages have the menu, open at their own entry', async ({ page, isMobile }) => {
  test.skip(isMobile, 'phones keep the back link');
  await asTutor(page, [{ m: 600, status: 'pending' }]);
  await page.goto('studyhq.html'); await expect(page.locator('[data-quad=teaching] summary')).toContainText('1');   // Study Campus leaves the numbers behind
  for (const [path, name] of [['messages.html', 'Messages'], ['calendar.html', 'Calendar'], ['manage-availability.html', 'Availability'], ['tutor-dashboard.html?tab=requests', 'Booking requests'], ['tutor-dashboard.html?tab=reviews', 'Reviews']]) {
    await page.goto(path);
    await expect(page.locator('.cf-side [aria-current=page]'), path).toContainText(name);
    await expect(page.locator('.quad-bg'), path).toBeVisible();
    await expect(page.locator('[data-quad=teaching] summary'), path).toContainText('1');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), path).toBeLessThanOrEqual(0);
  }
  await page.goto('tutor-dashboard.html?tab=earnings');
  await expect(page.locator('#page-earnings')).toContainText('Edit tutor profile');
  await page.locator('[data-quad=study] summary').hover();
  await page.locator('[data-quad=study]').getByRole('link', { name: 'My courses' }).click();
  await expect(page).toHaveURL(/studyhq(\.html)?#\/courses/);
});

test('the tutor profile stays a separate page', async ({ page }) => {
  await asTutor(page);
  await page.goto('tutor-profile.html');
  await expect(page.locator('.cf-side')).toHaveCount(0);
});

// Calendar (23 Dec 2026): lessons as blocks in a week, or by name in a month; dark mode on Messages and the tutor pages.
async function asBusyTutor(page: Page) {
  await asTutor(page);
  const now = new Date(), at = (add: number, h: number, m = 0) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + add, h, m);
  const row = (id: string, start: Date, mins: number, status: string, student: string, subject: string, more = {}) => ({ id, tutor_id: UID, student_id: 's1', student_name: student, tutor_name: 'Test tutor', subject, status, starts_at: start.toISOString(), ends_at: new Date(+start + mins * 6e4).toISOString(), duration_minutes: mins, ...more });
  const list = [
    row('a', at(0, 10), 60, 'confirmed', 'Layla Hassan', 'Introduction to Statistics'), row('b', at(0, 10, 30), 60, 'pending', 'Omar <b>K</b>', 'Calculus I'),
    row('c', at(0, 15), 90, 'awaiting_payment', 'Sara Nasser', 'International Law'), row('d', at(0, 18), 60, 'cancelled', 'Not Shown', 'Physics'),
    row('e', at(1, 9), 60, 'confirmed', 'Yousef Ali', 'Microeconomics'), row('f', at(-1, 14), 120, 'completed', 'Mona Said', 'Academic Writing'),
    row('g', at(2, 16), 60, 'confirmed', 'My Tutor', 'German', { tutor_id: 't9', student_id: UID, tutor_name: 'Anna Weber' }),
  ];
  const day = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  await page.route(/rest\/v1\/sessions/, (r) => r.request().method() === 'GET' ? r.fulfill({ json: list }) : r.fallback());
  await page.route(/rest\/v1\/group_sessions/, (r) => r.fulfill({ json: [{ id: 'g1', subject: 'Exam practice', status: 'open', starts_at: at(1, 13).toISOString(), ends_at: at(1, 15).toISOString(), duration_minutes: 120 }] }));
  await page.route(/rest\/v1\/tutor_blocked_slots/, (r) => r.fulfill({ json: [{ blocked_date: day(at(3, 0)), all_day: true }, { blocked_date: day(at(0, 0)), all_day: false, start_time: '12:00:00', end_time: '14:00:00' }] }));
}

test('Calendar: lessons are readable in the week, the month and the list', async ({ page }) => {
  await asBusyTutor(page);
  await page.clock.setFixedTime(new Date(new Date().setHours(8, 0, 0, 0)));                     // before today's lessons, whenever this runs
  await page.goto('calendar.html');
  const grid = page.locator('#calGrid'), side = page.locator('#calSide'), phone = page.viewportSize()!.width < 761;
  await expect(side).toContainText('Layla Hassan');
  await expect(page.locator('#cal')).not.toContainText('Not Shown');                            // cancelled
  await expect(page.locator('#cal b b')).toHaveCount(0);                                        // names are text, never markup
  if (!phone) {
    const [a, b] = await Promise.all(['a', 'b'].map((x) => grid.locator(`[data-ev=s${x}]`).boundingBox()));
    expect(a!.x + a!.width).toBeLessThanOrEqual(b!.x + 1);                                      // same time: side by side
    await expect(grid.locator('.off').first()).toContainText('Not available');
    await grid.locator('[data-ev=sc]').click();
  } else await side.locator('[data-ev=sc]').click();
  await expect(side).toContainText('International Law');
  await expect(side.getByRole('link', { name: /Go to session/ })).toHaveAttribute('href', /tab=sessions/);
  await page.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Month', exact: true }).click();
  await expect(grid.locator('.mo-d.today')).toHaveAttribute('aria-label', /Layla Hassan/);
  await grid.locator('.mo-d.today').click();
  await expect(side.locator('[data-ev]')).toHaveCount(3);
  await page.reload();
  await expect(page.locator('#calGrid .mo')).toBeVisible();                                     // the chosen view is kept
  const w = await pageWidth(page); expect(w.doc).toBeLessThanOrEqual(w.vw);
});

test('dark mode follows Study Campus on Messages and the tutor pages, and every text stays readable', async ({ page }) => {
  test.setTimeout(120_000);
  await asBusyTutor(page);
  await page.addInitScript(() => { try { if (!localStorage.getItem('shq_theme')) localStorage.setItem('shq_theme', '"dark"'); localStorage.setItem('us_analytics_consent', 'no'); } catch (e) { /* off */ } });
  for (const path of ['calendar.html', 'messages.html', 'manage-availability.html', ...['requests', 'sessions', 'groupSessions', 'subjectRequests', 'earnings', 'reviews', 'notifications'].map((t) => 'tutor-dashboard.html?tab=' + t)]) {
    await page.goto(path);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.waitForTimeout(700);
    const poor = await page.evaluate(() => {
      const rgb = (c: string) => (c.match(/[\d.]+/g) || []).map(Number), lum = (c: number[]) => { const f = (v: number) => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
      const out: string[] = [];
      document.querySelectorAll('.chat-layout *, .page *, .layout .main *, .layout .sidebar *').forEach((e) => {
        if (!(e as HTMLElement).offsetParent || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()) || e.closest('svg')) return;
        let p: Element | null = e, bg: number[] | null = null;
        while (p) { const s = getComputedStyle(p); if (s.backgroundImage !== 'none') return; const c = rgb(s.backgroundColor); if (c.length === 3 || c[3] > .9) { bg = c; break; } p = p.parentElement; }
        const c = rgb(getComputedStyle(e).color), a = lum(c), b = lum(bg || [255, 255, 255]), r = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
        if (r < 4.2) out.push(`${r.toFixed(1)} ${e.tagName}.${e.className} "${e.textContent!.trim().slice(0, 30)}"`);
      });
      return out;
    });
    expect.soft(poor, path).toEqual([]);
  }
  if (page.viewportSize()!.width > 1000) {
    await page.locator('.cf-dark').click();
    await expect(page.locator('html')).not.toHaveAttribute('data-theme', 'dark');
    await page.reload();
    await expect(page.locator('.cf-dark')).toHaveAttribute('aria-checked', 'false');
  }
});

// 23 Dec 2026: on phones Home was the one page without the bottom bar, with its menu far below a tall picture.
test('phone: Home fits the phone, has the bottom bar, and the menu fills the screen', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'phones only');
  await asTutor(page, [{ m: 600, status: 'pending' }]);
  await page.addInitScript(() => { try { localStorage.setItem('us_analytics_consent', 'no'); } catch (e) { /* off */ } });
  for (const [w, h] of [[360, 600], [390, 664], [430, 800]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto('studyhq.html#/overview');
    const bar = page.locator('.cp-tabbar'), last = page.locator('.quad-tiles a').last();
    await expect(page.locator('.quad-tiles')).toContainText('1 waiting');
    await page.waitForLoadState('networkidle');
    const b = (await bar.boundingBox())!, l = (await last.boundingBox())!;
    expect(b.y + b.height).toBeGreaterThan(h - 2);
    expect(l.y + l.height, `${w}x${h}: tiles visible without scrolling`).toBeLessThanOrEqual(b.y);
    await bar.getByRole('button', { name: 'Menu' }).click();
    const menu = page.locator('.cp-side');
    await expect.poll(async () => { const m = (await menu.boundingBox())!; return [Math.round(m.x), Math.round(m.y), Math.round(m.width), Math.round(m.height)]; }).toEqual([0, 0, w, h]);
    await menu.locator('[data-quad=teaching] summary').click();
    await expect(menu.getByRole('link', { name: 'My tutor profile' })).toBeVisible();
    await menu.getByRole('link', { name: 'My tutor profile' }).scrollIntoViewIfNeeded();
    await expect(menu.getByRole('link', { name: 'My tutor profile' })).toBeInViewport();
    await menu.getByRole('button', { name: 'Close' }).click();
    await expect(menu).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
});

test('phone: a new student can answer, scroll past or ignore the cookie notice on Home', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'phones only');
  await signIn(page, 'student');
  await page.route(/posthog-js/, (r) => r.fulfill({ contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: 'window.posthog={init(k,o){o.loaded(this)},capture(){},opt_out_capturing(){}}' }));   // the notice comes with it
  for (const [w, h] of [[360, 600], [412, 840]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto('studyhq.html#/overview'); await page.waitForLoadState('networkidle');
    const note = page.locator('#us-consent'); await expect(note).toBeVisible();
    const n = (await note.boundingBox())!, bar = (await page.locator('.cp-tabbar').boundingBox())!;
    expect(n.y + n.height).toBeLessThanOrEqual(bar.y);                                          // the bottom bar stays free
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    const last = (await page.locator('.quad > :is(.quad-syl,.quad-now) :is(a,button):visible').last().boundingBox())!;
    expect(last.y + last.height).toBeLessThanOrEqual(n.y);                                      // and nothing is stuck behind the notice
    await page.locator('.cp-tabbar').getByRole('button', { name: 'Menu' }).click();
    await expect(note).toBeHidden();
    await page.locator('.cp-mh button').click();
  }
});

// 23 Dec 2026: the sample preview kept the light sheet in dark mode, so its white text vanished on phones.
for (const theme of ['light', 'dark'])
  for (const who of ['sample', 'signed in'])
    test(`Study Campus (${who}, ${theme}): every text on the page and in the menu is readable`, async ({ page, isMobile }) => {
      if (who === 'signed in') await asBusyTutor(page); else await page.route(/posthog|sentry\.io|supabase\.co/, (r) => r.abort());
      await page.addInitScript((t) => { try { localStorage.setItem('shq_theme', JSON.stringify(t)); localStorage.setItem('us_analytics_consent', 'no'); } catch (e) { /* off */ } }, theme);
      for (const at of ['overview', 'courses', 'today', 'learn', 'companion', 'library', 'assignments', 'planner', 'progress', 'settings', 'sessions', 'requests']) {
        await page.goto(`studyhq.html${who === 'sample' ? '?demo=1' : ''}#/${at}`); await page.waitForTimeout(500);
        if (at === 'overview' && isMobile) await page.locator('.cp-tabbar [data-cp="menu"]').click();
        await page.waitForTimeout(400);
        const poor = await page.evaluate(() => {
          const rgb = (c: string) => (c.match(/[\d.]+/g) || []).map(Number), lum = (c: number[]) => { const f = (v: number) => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
          const out: string[] = [];
          document.querySelectorAll('#hq *').forEach((e) => {
            const s = getComputedStyle(e), r = e.getBoundingClientRect();
            if (!r.width || s.visibility === 'hidden' || +s.opacity < 1 || e.matches('option,.sr') || e.closest('svg,.sr,[disabled],.sl-tabs') || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim())) return;
            let p: Element | null = e, bg: number[] | null = null;
            while (p) { const q = getComputedStyle(p); if (q.backgroundImage !== 'none') return; if (/color-mix|color\(/.test(q.backgroundColor)) return; const c = rgb(q.backgroundColor); if (c.length === 3 || c[3] > .9) { bg = c; break; } if (p.matches('.quad>*') && !p.matches('.quad-now,.quad-syl')) return; p = p.parentElement; }
            if (!bg) return;
            const a = lum(rgb(s.color)), b = lum(bg), k = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
            if (k < 2.85) out.push(`${k.toFixed(1)} ${e.tagName}.${String(e.className)} "${e.textContent!.trim().slice(0, 30)}"`);
          });
          return out;
        });
        expect.soft(poor, at).toEqual([]);
      }
    });

// 23 Dec 2026: on phones a tapped tutor opens into one card; photo, name and price are not shown a second time.
test('phone: tapping a tutor opens only the facts, directly below', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'phones only');
  const ids = ['t1', 't2'];
  await page.addInitScript(() => { try { localStorage.setItem('us_analytics_consent', 'no'); } catch (e) { /* off */ } });
  await page.route(/posthog|sentry\.io/, (r) => r.abort());
  await page.route(/supabase\.co\//, (r) => {
    const u = r.request().url();
    if (u.includes('/tutor_profiles')) return r.fulfill({ json: ids.map((id) => ({ id, user_id: id, subjects: ['European Studies'], university: 'Istanbul Bilgi University', degree_level: 'master', major: 'International Relations', field_of_study: 'International Relations', hourly_rate: 15, currency: 'EUR', availability: ['Tuesday', 'Saturday'], preferred_times: ['flexible'] })) });
    if (u.includes('/public_tutors')) return r.fulfill({ json: ids.map((id, i) => ({ id, full_name: ['Test Tutor', 'Second Tutor'][i], avatar_url: null, country: 'Turkey' })) });
    return r.fulfill({ json: [] });
  });
  await page.goto('find-tutors.html');
  const rows = page.locator('#tutorGrid .row'), de = page.locator('#tutorDetail');
  await expect(rows).toHaveCount(2);
  await expect(de).toBeHidden();                                                                // nothing opens by itself
  await rows.first().click();
  await expect(de).toContainText('Subjects');
  await expect(de.locator('.hd')).toBeHidden();
  await expect(de.locator('.price')).toBeHidden();
  await expect(de.getByRole('link', { name: /Profile/ })).toBeVisible();
  const a = (await rows.first().boundingBox())!, b = (await de.boundingBox())!;
  expect(Math.abs(b.y - a.y - a.height)).toBeLessThanOrEqual(1);                                // one card, no gap
  await rows.nth(1).click();
  await expect(rows.first()).toHaveAttribute('aria-expanded', 'false');
  await rows.nth(1).click();
  await expect(de).toBeHidden();
});

// 24 Dec 2026: every click on a Teaching item loaded a new page that showed Earnings until all data had arrived.
test('tutor: a section never shows another section first, and switching does not load a new page', async ({ page, isMobile }) => {
  await page.addInitScript(() => {
    (window as any).__seen = [];
    const look = () => { document.querySelectorAll('.main>div[id^="page-"]').forEach((e) => { if (e.getClientRects().length && !(window as any).__seen.includes(e.id)) (window as any).__seen.push(e.id); }); requestAnimationFrame(look); };
    requestAnimationFrame(look);
  });
  await asTutor(page, [{ m: 1500, status: 'pending' }]);
  await page.goto('tutor-dashboard.html?tab=requests');
  await expect(page.locator('.bk')).toHaveCount(1);
  expect(await page.evaluate(() => (window as any).__seen)).toEqual(['page-requests']);
  if (!isMobile) await page.locator('.cf-side [data-quad=teaching] summary').click();
  await page.locator(`${isMobile ? '.sidebar-nav' : '.cf-side'} a[href$="tab=reviews"]`).click();
  await expect(page.locator('#page-reviews')).toBeVisible();
  await expect(page).toHaveURL(/tab=reviews$/);
  expect(await page.evaluate(() => (window as any).__seen), 'same page, right order').toEqual(['page-requests', 'page-reviews']);
  if (!isMobile) await expect(page.locator('.cf-side a[href$="tab=reviews"]')).toHaveAttribute('aria-current', 'page');
  await page.goBack();
  await expect(page.locator('#page-requests')).toBeVisible();
});

test('tutor: accept and decline a booking request', async ({ page }) => {
  await asTutor(page);
  const at = (h: number) => new Date(Date.now() + h * 3600_000).toISOString();
  const rows: any[] = ['Ada One', 'Ben Two'].map((student_name, i) => ({ id: `r${i}`, tutor_id: UID, student_id: `u${i}`, student_name, subject: 'Statistics II', status: 'pending', price: 20, currency: 'EUR', duration_minutes: 60, starts_at: at(72 + i * 24), created_at: at(-1), scheduled_date: '2026-12-30', scheduled_time: '12:00:00', timezone: 'UTC' }));
  const sent: any[] = [];
  await page.route(/rest\/v1\/sessions/, (r) => {
    const q = new URL(r.request().url()).searchParams, id = (q.get('id') || '').slice(3), status = (q.get('status') || '').replace('eq.', '');
    if (r.request().method() === 'PATCH') { const body = r.request().postDataJSON(); sent.push([id, body.status]); Object.assign(rows.find((x) => x.id === id), body); return r.fulfill({ status: 204 }); }
    const out = rows.filter((x) => (!id || x.id === id) && (!status || x.status === status));
    return r.fulfill({ json: (r.request().headers()['accept'] || '').includes('vnd.pgrst.object') ? out[0] ?? null : out });
  });
  await page.goto('tutor-dashboard.html?tab=requests');
  const card = (name: string) => page.locator('.bk', { hasText: name });
  await expect(page.locator('.bk-tab')).toHaveCount(2);
  await page.locator('.bk-tab', { hasText: 'Ben Two' }).click();
  await expect(card('Ben Two')).toBeVisible();
  await page.locator('.bk-tab', { hasText: 'Ada One' }).click();
  await expect(card('Ada One')).toContainText('€16.00');                     // the tutor's own share
  await card('Ada One').getByRole('button', { name: 'Decline' }).click();
  await card('Ada One').getByRole('button', { name: 'Keep it' }).click();
  expect(sent).toEqual([]);                                                   // nothing is sent before the second click
  await card('Ada One').getByRole('button', { name: 'Decline' }).click();
  await card('Ada One').getByRole('button', { name: 'Decline' }).click();
  await expect(card('Ada One')).toHaveCount(0);
  await expect(page.locator('.bk-tab')).toHaveCount(0);                       // one request left: nothing to choose
  await card('Ben Two').getByRole('button', { name: 'Accept request' }).click();
  await expect(page.locator('#page-sessions')).toBeVisible();
  await expect(page.locator('#sessionsList')).toContainText('Ben Two');
  expect(sent).toEqual([['r0', 'declined'], ['r1', 'awaiting_payment']]);
});

// 25 Dec 2026: group sessions are opened from a student's request; the menu lists them only once there is one.
test('tutor: a group request opens a group lesson, and the menu allows first-time group session creation', async ({ page }) => {
  await signIn(page, 'tutor');
  await page.addInitScript(() => { try { localStorage.setItem('us_analytics_consent', 'no'); } catch (e) { /* off */ } });
  const at = (d: number, h: number) => { const x = new Date(); x.setDate(x.getDate() + d); x.setHours(h, 0, 0, 0); return x; };
  const day = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const g = (id: string, subject: string, d: number, h: number, max: number, status = 'open') => ({ id, subject, status, starts_at: at(d, h).toISOString(), scheduled_date: day(at(d, h)), scheduled_time: `${h}:00:00`, duration_minutes: 90, max_students: max, price_per_student: 12, currency: 'EUR' });
  let groups: any[] = []; const sent: any = {};
  await page.route(/rest\/v1\/group_sessions/, (r) => { if (r.request().method() !== 'POST') return r.fulfill({ json: groups }); sent.group = r.request().postDataJSON(); groups = [g('g1', 'BIO 340 Immunology', 4, 17, 4), g('g2', 'STAT 201 Statistics', 9, 14, 3), g('g3', 'ECON 110 Microeconomics', -12, 16, 4, 'completed')]; return r.fulfill({ status: 201, json: groups[0] }); });
  await page.route(/rest\/v1\/group_session_participants/, (r) => r.fulfill({ json: [['g1', 3], ['g2', 1], ['g3', 4]].flatMap(([id, n]) => Array.from({ length: n as number }, () => ({ group_session_id: id, status: 'confirmed' }))) }));
  await page.route(/rest\/v1\/notifications/, (r) => { if (r.request().method() === 'POST') sent.note = r.request().postDataJSON(); return r.fallback(); });
  await page.route(/rest\/v1\/subject_requests/, (r) => {
    if (r.request().method() === 'PATCH') { sent.taken = r.request().url(); return r.fulfill({ json: [] }); }
    return r.fulfill({ json: [
      { id: 'q1', student_id: 's1', student_name: 'Layla Hassan', subject: 'BIO 340 Immunology', notes: 'Group request for 3 to 4 students. Exam date: 2 February 2027.', university: 'Qatar University', status: 'open', created_at: at(-1, 9).toISOString() },
      { id: 'q2', student_id: 's2', student_name: 'Jonas Weber', subject: 'MATH 210 Linear algebra', notes: 'I need help with eigenvalues before my exam.', university: 'TU Berlin', status: 'open', created_at: at(-2, 9).toISOString() }] });
  });
  await page.goto('tutor-dashboard.html?tab=subjectRequests');
  const row = page.locator('#subjectRequestsList .sr'), menu = page.locator('.cf-side a[href*="tab=groupSessions"]');
  await expect(row).toHaveCount(2);
  await expect(menu).toHaveCount(1);
  await expect(page.locator('#navGroups')).toBeHidden();
  await expect(row.nth(1).getByRole('button', { name: 'I can offer this' })).toBeVisible();
  await expect(row.nth(1).getByRole('button', { name: 'Open a group lesson' })).toHaveCount(0);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/requests-${page.viewportSize()!.width}.png` });
  await row.nth(0).getByRole('button', { name: 'Open a group lesson' }).click();
  await expect(page.locator('#gsSubject')).toHaveValue('BIO 340 Immunology');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/form-${page.viewportSize()!.width}.png` });
  await page.fill('#gsDate', day(at(4, 17))); await page.fill('#gsTime', '17:00'); await page.fill('#gsPrice', '12');
  await page.locator('#gsSubmitBtn').click();
  await expect(page).toHaveURL(/tab=groupSessions/);
  await expect(page.locator('#groupSessionsList .gl')).toHaveCount(3);
  await expect(page.locator('#groupSessionsList .gl').nth(0)).toContainText('Going ahead');
  await expect(page.locator('#groupSessionsList .gl').nth(1)).toContainText('Needs 1 more');
  await expect(menu).toHaveCount(1);
  expect(sent.group.subject).toBe('BIO 340 Immunology'); expect(JSON.stringify(sent.note)).toContain('s1'); expect(sent.taken).toContain('id=eq.q1');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/groups-${page.viewportSize()!.width}.png` });
});

test('tutor: with no open requests the page says what to do first, and a group can still be started', async ({ page }) => {
  await asTutor(page);
  await page.addInitScript(() => { try { localStorage.setItem('us_analytics_consent', 'no'); } catch (e) { /* off */ } });
  await page.goto('tutor-dashboard.html?tab=subjectRequests');
  const list = page.locator('#subjectRequestsList');
  await expect(list.locator('article')).toHaveCount(3);
  await expect(page.locator('#srLead')).toContainText('No student is waiting');
  await expect(list.getByRole('link', { name: 'Add courses' })).toHaveAttribute('href', /edit=courses/);
  await expect(list.getByRole('link', { name: 'Set teaching hours' })).toHaveAttribute('href', 'manage-availability.html');
  await expect(page.locator('.cf-side a[href*="tab=groupSessions"]')).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/first-${page.viewportSize()!.width}.png` });
  if (process.env.SHOTS) { await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark')); await page.screenshot({ path: `${process.env.SHOTS}/dark-${page.viewportSize()!.width}.png` }); await page.evaluate(() => document.documentElement.removeAttribute('data-theme')); }
  await list.getByRole('button', { name: 'Open a group lesson' }).click();
  await expect(page.locator('#gsSubject')).toBeVisible();
});

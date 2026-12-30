// Homepage and group request (23 Dec 2026): the menu, every picture, the unrolling screens, the forwarded
// Study Campus address, and a group request that is sent as an ordinary course request.
import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => { await page.route(/posthog\.com|sentry\.io/, (r) => r.abort()); });

test('homepage: menu, pictures and screens', async ({ page }) => {
  const bad: string[] = [];
  page.on('pageerror', (e) => bad.push(e.message));
  page.on('response', (r) => { if (r.url().includes('127.0.0.1') && r.status() >= 400) bad.push(r.url()); });
  await page.goto('/index.html');
  await expect(page.locator('#site-nav a[href="onboarding.html?role=tutor"]').first()).toBeAttached();
  await expect(page.locator('#site-nav a[href="study-campus.html"]').first()).toBeAttached();
  await expect(page.locator('#site-nav .snav-find')).toHaveCount(0);
  await expect(page.locator('a[href^="group-sessions"]')).toHaveCount(0);
  await expect(page.locator('main a[href="study-campus"], footer a[href="study-campus"]')).toHaveCount(3);
  for (const s of await page.locator('.st').all()) {
    await s.locator('img').evaluate((e) => window.scrollTo({ top: e.getBoundingClientRect().bottom + scrollY - innerHeight * 0.55, behavior: 'instant' as ScrollBehavior }));
    await expect.poll(() => s.locator('.sc').evaluate((e) => +(e as HTMLElement).style.getPropertyValue('--p'))).toBe(1);
    await expect.poll(() => s.locator('img').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(400);
  }
  await page.locator('footer.desk').scrollIntoViewIfNeeded();
  await expect.poll(() => page.locator('.dk-scene img').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(400);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  expect(bad).toEqual([]);
});

test('Study Campus landing page: pictures of the real pages, tabs, weeks, and into the sample', async ({ page }) => {
  const bad: string[] = [];
  page.on('pageerror', (e) => bad.push(e.message));
  await page.goto('/study-campus.html');
  await expect(page.locator('#site-nav a[href="study-campus.html"][aria-current="page"]').first()).toBeAttached();
  for (const n of ['Quiz me', 'Today', 'My courses']) { await page.getByRole('tab', { name: n }).click(); const i = page.locator('.pane:visible img'); await i.scrollIntoViewIfNeeded(); await expect.poll(() => i.evaluate((e: HTMLImageElement) => e.naturalWidth)).toBeGreaterThan(400); }
  for (const id of ['#sources', '#library', '#sky']) { const i = page.locator(id + ' img'); await i.scrollIntoViewIfNeeded(); await expect.poll(() => i.evaluate((e: HTMLImageElement) => e.naturalWidth)).toBeGreaterThan(400); }
  await page.locator('#line input').nth(8).check({ force: true }); await expect(page.locator('#now')).toContainText('Midterm, this week');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.locator('main a[href="studyhq?demo=1"]').first().click();
  await page.waitForURL(/studyhq(\.html)?\?demo=1/);
  expect(bad).toEqual([]);
});

test('a signed-in member who opens a sample link gets their own Study Campus, on the same page', async ({ page }) => {
  await page.route(/supabase\.co/, (r) => r.fulfill({ json: [] }));
  await page.addInitScript(() => localStorage.setItem('sb-orghkbbohnabcietidiv-auth-token', '{}'));
  const asked = page.waitForRequest((r) => /\/studyhq(\.html)?$/.test(new URL(r.url()).pathname) && !r.url().includes('demo'));
  await page.goto('/studyhq.html?demo=1#/sources', { waitUntil: 'commit' });
  await asked;
});

test('signed out: the sample campus takes no files', async ({ page }) => {
  // First visit: the cookie banner is open too. It must not lie on top of the notice.
  await page.addInitScript(() => addEventListener('DOMContentLoaded', () => { if (document.getElementById('us-consent')) return; const b = document.createElement('div'); b.id = 'us-consent'; b.style.cssText = 'position:fixed;z-index:9999;left:16px;right:16px;bottom:16px;height:300px;background:#0f1f3d'; document.body.append(b); }));
  const sent: string[] = [];
  page.on('request', (r) => { if (/supabase\.co/.test(r.url()) && r.method() !== 'GET') sent.push(r.url()); });
  let windows = 0; page.on('filechooser', () => { windows++; });
  const invite = page.locator('#shqInvite'), stop = async () => { await expect(invite).toContainText('You need an account to add files'); await invite.getByRole('button').click(); await expect(invite).toHaveCount(0); };
  await page.goto('/studyhq.html?demo=1#/overview');
  await page.locator('.quad-syl [data-syl-pick]').selectOption({ index: 1 }).catch(() => {});
  // whichever course is open, a file dropped anywhere on the page is refused
  await page.evaluate(() => { const d = new DataTransfer(); d.items.add(new File(['Week 1: Test'], 's.txt')); document.querySelector('.quad-syl')!.dispatchEvent(new DragEvent('drop', { dataTransfer: d, bubbles: true, cancelable: true })); });
  await stop();
  // a file button and the paste link, put on the page the way the syllabus card draws them
  await page.evaluate(() => { document.querySelector('.quad-syl')!.insertAdjacentHTML('beforeend', '<label class="syl-up" id="tUp"><input type="file" data-syl-file>Add syllabus file</label><button data-syl="add" id="tPaste">Paste text instead</button>'); });
  await page.evaluate(() => document.getElementById('tUp')!.click()); await stop();
  await page.evaluate(() => document.getElementById('tPaste')!.click()); await stop();
  await page.goto('/studyhq.html?demo=1#/library');
  await page.locator('#sl-fi').waitFor({ state: 'attached', timeout: 3000 }).catch(() => {});
  await page.evaluate(() => { const i = document.createElement('input'); i.type = 'file'; document.body.append(i); i.click(); }); await stop();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  expect(windows).toBe(0); expect(sent).toEqual([]);
});

test('the courses page is off: old links open Find a Tutor, and nothing links to it', async ({ page }) => {
  await page.route(/supabase\.co\//, (r) => r.fulfill({ json: [] }));
  await page.goto('/courses.html?q=STAT');
  await page.waitForURL(/find-tutors(\.html)?\?q=STAT/);
  await expect(page.locator('#searchInput')).toHaveValue('STAT');
  await expect(page.locator('#quickSubjects, .qs-chip')).toHaveCount(0);
  for (const p of ['/find-tutors.html', '/index.html', '/course.html']) {
    await page.goto(p);
    await expect(page.locator('#site-nav a').first()).toBeAttached();
    await expect(page.locator('a[href="courses"], a[href^="courses."]')).toHaveCount(0);
  }
});

test('group request: a visitor signs in and keeps the request; a student sends it', async ({ page }) => {
  await page.route(/signin/, (r) => r.fulfill({ contentType: 'text/html', body: '<h1>sign in</h1>' }));
  await page.route(/\/rest\/v1\/group_sessions/, (r) => r.fulfill({ json: [] }));
  await page.goto('/group-sessions.html');
  await expect(page.locator('#openGroups')).toBeHidden();
  await page.click('#gSend');
  await expect(page.locator('#gMsg')).toContainText('enter your course');
  await page.fill('#gCourse', 'STAT 201');
  await page.check('input[name=gCount][value="3-4"]', { force: true });
  await page.click('#gSend');
  await page.waitForURL(/signin/);

  const user = { id: '11111111-1111-4111-8111-111111111111', aud: 'authenticated', role: 'authenticated', email: 's@example.com', app_metadata: {}, user_metadata: { role: 'student', full_name: 'Test Student' }, created_at: '2026-01-01T00:00:00Z' };
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const exp = Math.floor(Date.now() / 1000) + 3600;
  await page.addInitScript((s) => localStorage.setItem('sb-orghkbbohnabcietidiv-auth-token', s),
    JSON.stringify({ access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: user.id, exp, role: 'authenticated' })}.x`, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: exp, user }));
  await page.route(/supabase\.co/, (r) => r.fulfill({ json: [] }));
  let sent: any = null;
  await page.route(/\/rest\/v1\/subject_requests/, (r) => { sent = r.request().postDataJSON(); return r.fulfill({ status: 201, body: '' }); });
  await page.goto('/group-sessions.html');
  await expect(page.locator('#gCourse')).toHaveValue('STAT 201');
  await page.click('#gSend');
  await expect(page.locator('#gMsg')).toContainText('Request sent');
  expect(sent).toMatchObject({ student_id: user.id, subject: 'STAT 201', notes: 'Group request for 3 to 4 students.', status: 'open' });
});

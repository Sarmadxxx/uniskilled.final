// UniSkilled — the real Arabic pages (built by scripts/build-locales.mjs) and the language button.
// Database answers are fake; nothing real is read or written.
import { test, expect, Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { readFileSync, existsSync, mkdirSync, cpSync, rmSync } from 'node:fs';

const ROOT = join(__dirname, '..', '..');
const SITE = join(ROOT, 'test-results', 'built-site');
const AR_LIVE = JSON.parse(readFileSync(join(ROOT, 'locales', 'languages.json'), 'utf8')).languages.find((l: any) => l.code === 'ar').live;
const PAGES = ['index.html', 'about.html', 'find-tutors.html', 'exam-preparation.html', 'group-sessions.html', '404.html', 'signin.html', 'study-campus.html'];

test.beforeAll(() => {
  if (existsSync(join(SITE, 'ar', 'index.html'))) return;
  rmSync(SITE, { recursive: true, force: true }); mkdirSync(SITE, { recursive: true });
  for (const f of execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { cwd: ROOT }).toString().split('\n')) {
    if (!f || /^(node_modules|test-results|db|supabase|tests|scripts|locales)\//.test(f)) continue;
    mkdirSync(join(SITE, f, '..'), { recursive: true }); cpSync(join(ROOT, f), join(SITE, f));
  }
  execFileSync('node', ['-e', `import('./scripts/build-locales.mjs').then(m => m.build({ site: ${JSON.stringify(SITE)}, log: () => {} }))`], { cwd: ROOT });
});

async function serveBuilt(page: Page) {
  await page.route(/posthog\.com|sentry\.io/, (r) => r.abort());
  await page.route(/supabase\.co\//, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await page.route(/127\.0\.0\.1:4173\/ar\//, (route) => {
    let path = decodeURIComponent(new URL(route.request().url()).pathname);
    if (!/\.[a-z0-9]+$/i.test(path) && existsSync(join(SITE, path + '.html'))) path += '.html';   // /ar/about = /ar/about.html, as on GitHub Pages
    const file = join(SITE, path);
    if (!existsSync(file)) return route.fulfill({ status: 404, body: 'missing' });
    const type = path.endsWith('.html') ? 'text/html' : path.endsWith('.js') ? 'text/javascript' : path.endsWith('.css') ? 'text/css'
      : path.endsWith('.png') ? 'image/png' : path.endsWith('.woff2') ? 'font/woff2' : 'application/octet-stream';
    return route.fulfill({ status: 200, body: readFileSync(file), contentType: type });
  });
}

for (const p of PAGES) {
  test(`Arabic page works: ${p}`, async ({ page }) => {
    const crashes: string[] = [], missing: string[] = [];
    page.on('pageerror', (e) => crashes.push(e.message));
    page.on('response', (r) => { if (r.url().startsWith('http://127.0.0.1:4173/') && r.status() >= 400 && !r.url().endsWith('/404-test')) missing.push(`${r.status()} ${r.url()}`); });
    await serveBuilt(page);
    await page.goto(`/ar/${p}`, { waitUntil: 'load' });
    await page.waitForTimeout(400);
    expect(await page.getAttribute('html', 'lang')).toBe('ar');
    expect(await page.getAttribute('html', 'dir')).toBe('rtl');
    if (AR_LIVE && p === '404.html') expect(await page.locator('meta[name="robots"]').getAttribute('content')).toContain('noindex'); // error page: never indexed, as in English
    else if (AR_LIVE) await expect(page.locator('meta[name="robots"]')).toHaveCount(0);                   // live: open to search engines
    else expect(await page.locator('meta[name="robots"]').getAttribute('content')).toContain('noindex'); // hidden until approved
    expect(crashes).toEqual([]);
    expect(missing).toEqual([]);
    // Header is in Arabic and the logo stays on the left
    await expect(page.locator('#site-nav')).toContainText('ابحث عن مدرّس');
    const logo = await page.locator('#site-nav img[src*="uniskilled-logo"]').boundingBox();
    expect(logo!.x + logo!.width / 2).toBeLessThan(page.viewportSize()!.width / 2);
  });
}

test('language button: lists English and Arabic, switches page, remembers the choice', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the phone sheet is checked separately');
  await serveBuilt(page);
  await page.goto('/ar/find-tutors.html?subject=x');
  const btn = page.locator('.snav-lang-btn');
  await expect(btn).toHaveText(/AR/);
  await btn.click();
  const opts = page.locator('#snavLangPanel .snav-lang-opt');
  await expect(opts).toHaveCount(2);
  await expect(opts.nth(0)).toContainText('English');
  await expect(opts.nth(1)).toHaveAttribute('aria-current', 'true');
  await opts.nth(0).click();
  await page.waitForURL(/\/find-tutors(\.html)?\?subject=x$/);
  expect(page.url()).not.toContain('/ar/');
  expect(await page.evaluate(() => localStorage.getItem('uniskilled_lang'))).toBe('en');
});

test('phone: language sheet opens from the menu', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'phone only');
  await serveBuilt(page);
  await page.goto('/ar/index.html');
  await page.click('.snav-burger');
  await page.click('.snav-lang-row');
  const sheet = page.locator('.snav-sheet');
  await expect(sheet).toBeVisible();
  await expect(sheet.locator('.snav-lang-opt')).toHaveCount(2);
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
});

test('English pages: language button only once another language is live', async ({ page, isMobile }) => {
  await page.route(/posthog\.com|sentry\.io/, (r) => r.abort());
  await page.route(/supabase\.co\//, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await page.goto('/index.html');
  await expect(page.locator('#site-nav')).toBeVisible();
  // An English-speaking browser never gets the "view in Arabic" suggestion.
  await expect(page.locator('.snav-lang-bar')).toHaveCount(0);
  if (!AR_LIVE) { await expect(page.locator('.snav-lang-btn')).toHaveCount(0); return; }
  if (isMobile) {
    await page.click('.snav-burger');
    await page.click('.snav-lang-row');
    await expect(page.locator('.snav-sheet .snav-lang-opt')).toHaveCount(2);
  } else {
    const btn = page.locator('.snav-lang-btn');
    await expect(btn).toHaveText(/EN/);
    await btn.click();
    await expect(page.locator('#snavLangPanel .snav-lang-opt')).toHaveCount(2);
    await expect(page.locator('#snavLangPanel .snav-lang-opt').nth(1)).toContainText('العربية');
  }
});

test('English pages: an Arabic-speaking browser gets a one-time suggestion', async ({ browser }) => {
  test.skip(!AR_LIVE, 'only once Arabic is live');
  const ctx = await browser.newContext({ locale: 'ar-SA' });
  const page = await ctx.newPage();
  await page.route(/posthog\.com|sentry\.io/, (r) => r.abort());
  await page.route(/supabase\.co\//, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await page.goto('/index.html');
  const bar = page.locator('.snav-lang-bar');
  await expect(bar).toBeVisible();
  await expect(bar.locator('a')).toHaveAttribute('href', /ar\//);
  await bar.locator('button').last().click();
  await expect(bar).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.snav-lang-bar')).toHaveCount(0);
  await ctx.close();
});


// Exercise the real compiled Arabic marketplace, including data-dependent copy and the
// existing authenticated request handoff. No actual user, booking or payment is created.
test('Arabic exam marketplace: cards, filters and request handoff stay Arabic', async ({ page, isMobile }) => {
  await serveBuilt(page);
  // Match other form tests: simulate a visitor who already declined analytics cookies.
  await page.addInitScript(() => { try { localStorage.setItem('us_analytics_consent', 'no'); } catch { /* storage off */ } });
  const examDate = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
  const starts = new Date(Date.now() + 7 * 86400000).toISOString();
  const notes = '[UniSkilled Exam Prep v1]\nType: revision\nExam date: ' + examDate + '\nUniversity: جامعة الاختبار\nLanguage: العربية\nTopics:\nالتكامل';
  const data: Record<string, unknown> = {
    group_sessions: [{id:'test-session',tutor_id:'test-tutor',subject:'التفاضل والتكامل',notes,starts_at:starts,duration_minutes:90,max_students:4,price_per_student:15,currency:'EUR',status:'open'}],
    tutor_profiles: [{user_id:'test-tutor',is_active:true,verified_university:'جامعة الاختبار'}],
    public_tutors: [{id:'test-tutor',full_name:'أحمد علي',avatar_url:null}],
    tutor_courses: [{tutor_id:'test-tutor',course_name:'التفاضل والتكامل',university:'جامعة الاختبار'}],
    group_session_seats: [{group_session_id:'test-session',confirmed_count:1}]
  };
  await page.route(/supabase\.co\/rest\/v1\/(group_sessions|tutor_profiles|public_tutors|tutor_courses|group_session_seats)\?/, async route => {
    const table = new URL(route.request().url()).pathname.split('/').pop()!;
    await route.fulfill({ json: data[table] || [] });
  });
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('/ar/exam-preparation.html');
  await expect(page.locator('#examHeading')).toHaveText('استعد لامتحان مادتك الجامعية.');
  await expect(page.locator('#count')).toHaveText('عدد الجلسات المتاحة: 1');
  await expect(page.locator('.session-card')).toContainText('بإشراف');
  await expect(page.locator('.session-card')).toContainText('أحمد علي');
  if (isMobile) await page.locator('.market-select').click();
  await expect(page.locator('#sessionDetail')).toContainText('احجز مقعدًا');
  await expect(page.locator('#sessionDetail')).toContainText('الموضوعات المشمولة');
  await expect(page.locator('#sessionDetail')).toContainText('المقاعد المدفوعة: 1 من 4');
  await expect(page.locator('#sessionDetail').getByRole('link', {name:'الملف الشخصي'})).toHaveAttribute('href','tutor-profile.html?id=test-tutor');
  await page.locator('.market-tab[data-kind="mock"]').click();
  await expect(page.locator('#sessionGrid')).toContainText('لا توجد جلسات تحضير مطابقة حاليًا.');
  await page.locator('#university').fill('جامعة الاختبار');
  await page.locator('#exam').fill(examDate);
  await page.locator('#shelfCourse').fill('التفاضل والتكامل');
  await expect(page.locator('#request .shot > .spine b')).toContainText('التفاضل');
  await expect(page.locator('#request .shot img')).toHaveJSProperty('complete',true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  await page.locator('#requestLink').click();
  await expect(page).toHaveURL(/\/ar\/find-tutors(?:\.html)?\?.*prep=group#request/);
  await expect(page.locator('#reqModalTitle')).toHaveText('اطلب جلسة تحضير للامتحان');
  await expect(page.locator('#reqSubject')).toHaveValue('التفاضل والتكامل');
  await expect(page.locator('label[for=reqUniversity]')).toHaveText('الجامعة (مطلوب)');
  await expect(page.locator('#reqExam')).toHaveValue(examDate);
  await page.locator('#reqUniversity').fill('');
  await page.locator('#reqSubmitBtn').click();
  await expect(page.locator('#reqAlert')).toHaveText('يُرجى إدخال اسم الجامعة وتحديد موعد صالح للامتحان في المستقبل.');
  expect(errors).toEqual([]);
});

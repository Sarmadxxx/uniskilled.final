// Study Campus: Quiz me (#/learn), Quiz Studio and Focus Room, on the in-browser sample data (?demo=1), signed out.
// The sample PDFs are read for real: text, chapters, questions and pages come from the same code students use.
// Nothing here reaches the real database.
import { test, expect, type Page } from '@playwright/test';

test.setTimeout(90_000);
let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { (window as any).SHQ_TEST_FILES = true; });   // the sample itself takes no files (home.spec.ts)
  errors = []; page.on('pageerror', (e) => { if (!/ResizeObserver loop/i.test(e.message)) errors.push(e.message); });
  await page.addInitScript(() => { try { localStorage.setItem('us_analytics_consent', 'no'); } catch (e) { /* storage off */ } });
  await page.route(/posthog\.com|sentry\.io/, (route) => route.abort());
});
test.afterEach(() => { expect(errors).toEqual([]); });

const act = (page: Page, a: string, v?: string) => page.locator(`#sqRoot [data-act="${a}"]${v === undefined ? '' : `[data-v="${v}"]`}`);
const room = (page: Page, s = '') => page.locator(`#sqRoom ${s}`.trim());
async function openQuiz(page: Page, course = 'CS 102') {
  await page.goto('studyhq.html?demo=1#/learn');
  await page.locator('#sqRoot .courses button', { hasText: course }).click();
  await expect(page.locator('#sqRoot .from, #sqRoot .res').first()).toBeAttached();
}
async function material(page: Page) { // on phones the list is folded away behind one row
  const fold = act(page, 'src'); if (await fold.isVisible() && await fold.getAttribute('aria-expanded') === 'false') await fold.click();
}
const source = (page: Page, t: string) => page.locator('#sqRoot .res', { hasText: t });
async function ready(page: Page) { await material(page); await expect(source(page, 'How beginners read code')).toContainText(/\d+ facts/, { timeout: 45000 }); }
async function noOverflow(page: Page) { expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1); }
// Answers the open question. Typed and matched answers are wrong on purpose.
async function answer(page: Page) {
  await expect(room(page, '.ask')).toBeVisible();
  if (await room(page, '#fill').count()) { await room(page, '#fill').fill('zzz'); await room(page, '.fill button').click(); }
  else if (await room(page, '[data-act="peek"]').count()) { await room(page, '[data-act="peek"]').click(); await room(page, '[data-act="knew"][data-v=""]').click(); }
  else if (await room(page, '.mt').count()) { for (let i = 0; i < 4; i++) { await room(page, `[data-act="mterm"][data-v="${i}"]`).click(); if (await room(page, `[data-act="mterm"][data-v="${i}"]`).getAttribute('aria-pressed') === 'false') await room(page, `[data-act="mterm"][data-v="${i}"]`).click(); await room(page, `[data-act="mdef"][data-v="${(i + 1) % 4}"]`).click(); } await room(page, '[data-act="mcheck"]').click(); }
  else await room(page, '.opts button').first().click();
}

for (const theme of ['light', 'dark']) {
  test(`Quiz Studio shows the first question and real counts (${theme})`, async ({ page }) => {
    await page.addInitScript((t) => { try { localStorage.setItem('shq_theme', JSON.stringify(t)); } catch (e) { /* storage off */ } }, theme);
    await openQuiz(page); await ready(page);
    await expect(page.locator('#sqRoot .daily h2')).not.toBeEmpty();
    await expect(source(page, 'CS 102 notes')).toContainText('right last time');
    await expect(source(page, 'Python from Zero')).toContainText('No sentence here could be turned into a fair question');
    await expect(act(page, 'start')).toBeEnabled();
    await expect(page.locator('.sq-old')).toContainText('Your notes');
    await noOverflow(page);
  });
}

test('A whole quiz: the source after each answer, results, the PDF opens on the page, and Back leads home', async ({ page }) => {
  await openQuiz(page); await ready(page);
  await source(page, 'CS 102 notes').locator('[data-act="res"]').click();
  await act(page, 'n', '5').click(); await act(page, 'start').click();
  for (let i = 1; i <= 5; i++) {
    await expect(room(page, '.rh')).toContainText(`${i} of 5`);
    await answer(page);
    await expect(room(page, '.src')).toContainText('How beginners read code'); await expect(room(page, '.src')).toContainText(/page\s\d+/);
    await room(page, '[data-act="next"]').click();
  }
  await expect(room(page, '.big')).toContainText(/\d of 5 right/);
  await noOverflow(page);
  const read = room(page, '[data-act="read"]').first(), n = (await read.textContent())!.replace(/\D/g, '');
  await read.click();
  await expect(page.locator('.slr .pg')).toHaveValue(n, { timeout: 30000 });
  await page.goBack();
  await expect(page.locator('.slr')).toHaveCount(0);
  await expect(room(page, '.big')).toBeVisible();
  await page.goBack();
  await expect(page.locator('#sqRoom')).toHaveCount(0);
  await expect(page.locator('#sqRoot .pr')).toContainText('of 5 right');
  await expect(act(page, 'mode', 'missed')).toBeEnabled();
  expect(await page.evaluate(() => document.querySelectorAll('[inert]').length + document.body.style.overflow.length)).toBe(0);
});

test('A reload inside a quiz keeps the place and the answers', async ({ page }) => {
  await openQuiz(page); await ready(page);
  await act(page, 'n', '5').click(); await act(page, 'start').click();
  await answer(page); await room(page, '[data-act="next"]').click();
  await expect(room(page, '.rh')).toContainText('2 of 5');
  const q = await room(page, '.ask h1').textContent();
  await page.reload();
  await expect(room(page, '.rh')).toContainText('2 of 5', { timeout: 30000 });
  await expect(room(page, '.ask h1')).toHaveText(q!);
  await room(page, '[data-act="leave"]').click();
  await expect(page.locator('#sqRoot .daily')).toContainText('1 of 5');
  await act(page, 'resume').first().click();
  await expect(room(page, '.rh')).toContainText('2 of 5');
});

test('A timed exam hides the answers until the end', async ({ page }) => {
  await openQuiz(page); await ready(page);
  await act(page, 'mode', 'exam').click(); await act(page, 'n', '5').click(); await act(page, 'start').click();
  await expect(room(page, '.clock')).toContainText(/^(10:00|9:5)/);
  await room(page, '[data-act="flag"]').click();
  await answer(page);
  await expect(room(page, '.rh')).toContainText('2 of 5');
  await expect(room(page, '.src')).toHaveCount(0);
  await room(page, '[data-act="jump"][data-v="4"]').click(); await room(page, '[data-act="end"]').click();
  await expect(room(page, 'dialog')).toContainText('4 questions are still open');
  await room(page, '[data-act="finish!"]').click();
  await expect(room(page, '.big')).toContainText(/of 1 right/);
});

test('Own material: pasted text, a CSV list and a written question become questions', async ({ page }) => {
  await openQuiz(page); await ready(page); const dialog = page.locator('#sqRoot dialog');
  await act(page, 'add').first().click();
  await page.locator('#sqRoot #paste').fill('nothing useful'); await act(page, 'paste').click();
  await expect(dialog.locator('[role="alert"]')).toContainText('too little text');
  await page.locator('#sqRoot #paste').fill('Trees and graphs\nA robust method is defined as one whose result changes little when its conditions are not quite met.\nA nuisance variable refers to anything that varies along with the groups and could explain the difference.\nBlinding means that the people who measure do not know who belongs to which group.');
  await act(page, 'paste').click();
  await expect(source(page, 'Trees and graphs')).toContainText(/\d facts/);
  await act(page, 'add').first().click();
  await page.locator('#sqRoot #file').setInputFiles({ name: 'terms.csv', mimeType: 'text/csv', buffer: Buffer.from('term,meaning\nstack,"last in, first out"\nqueue,"first in, first out"\n') });
  await expect(source(page, 'terms')).toContainText('2 facts');
  await act(page, 'tab', 'bank').click(); await act(page, 'write').click();
  await page.locator('#sqRoot #w-q').fill('What does CPU stand for?'); await page.locator('#sqRoot #w-a').fill('Central processing unit'); await act(page, 'wsave').click();
  await expect(source(page, 'CS 102 notes')).toContainText('4 facts');
});

test('A reported question is not asked again, and can be brought back', async ({ page }) => {
  await openQuiz(page); await ready(page);
  await act(page, 'tab', 'bank').click(); const first = page.locator('#sqRoot .qrow p').first(), text = await first.textContent();
  await act(page, 'report').first().click(); await act(page, 'bad').first().click();
  await expect(first).not.toHaveText(text!);
  await act(page, 'tab', 'rep').click(); await expect(first).toHaveText(text!);
  await act(page, 'unbad').click(); await expect(page.locator('#sqRoot #low')).toContainText('You have not reported any question');
});

test('The bookshelf stays available, and only the near books are built', async ({ page }) => {
  await page.route(/studyhq-demo\.js/, async (route) => {
    const r = await route.fetch(); const body = await r.text();
    await route.fulfill({ response: r, body: body + ';(function(){var b=StudyHQDemo.build;StudyHQDemo.build=function(n){var d=b(n),f=d.files.filter(function(x){return x.id==="file17"})[0];for(var i=0;i<40;i++)d.files.push(Object.assign({},f,{id:"x"+i,name:"Script "+(i+1)+".pdf",path:"demo/x"+i+".pdf"}));return d;};})();' });
  });
  await openQuiz(page); await material(page); await act(page, 'view', 'shelf').click();
  const left = () => page.locator('#sqRoot .scr').evaluate((e) => e.scrollLeft), shelf = page.locator('#sqRoot .shelf');
  await expect(shelf.locator('.cnt')).toContainText('of 45');
  await expect(shelf.locator('.ar.pv')).toBeHidden();
  await shelf.locator('.ar.nx').click();
  await expect.poll(left).toBeGreaterThan(150);
  expect(await shelf.locator('.scn').count()).toBeLessThan(30);
  await page.locator('#sqRoot .scr').evaluate((e) => { e.scrollLeft = 1e6; });
  await expect(shelf.locator('.cnt')).toContainText('45 of 45');
  await noOverflow(page);
});

test('A scan is named, not guessed at', async ({ page }) => {
  await page.route(/studyhq-demo\.js/, async (route) => {
    const r = await route.fetch(); const body = await r.text();
    await route.fulfill({ response: r, body: body + ';(function(){var p=StudyHQDemo.pdf;StudyHQDemo.pdf=function(f){if(f.id!=="file17")return p(f);return Uint8Array.from("%PDF-1.4\\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\\n2 0 obj<</Type/Pages/Count 1/Kids[3 0 R]>>endobj\\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 400]>>endobj\\ntrailer<</Root 1 0 R>>",function(c){return c.charCodeAt(0)})};})();' });
  });
  await openQuiz(page); await material(page);
  await expect(source(page, 'How beginners read code')).toContainText('It may be a scan', { timeout: 45000 });
  await expect(source(page, 'How beginners read code').locator('[data-act="res"]')).toHaveCount(0);
});

// Signed in, with a small pretend database: each answer is saved to the student's own row, and the
// quizzes kept on this device belong to one account.
test('Signed in: answers are saved per fact, and another account on the same device sees none of it', async ({ page }) => {
  const A = '00000000-0000-4000-8000-000000000002', B = '00000000-0000-4000-8000-000000000003'; let who = A; const cards: any[] = [];
  const body = 'A robust method is defined as one whose result changes little when its conditions are not quite met.\nA nuisance variable refers to anything that varies along with the groups and could explain the difference.\nBlinding means that the people who measure do not know who belongs to which group.';
  const user = () => ({ id: who, email: 'student@example.com', aud: 'authenticated', role: 'authenticated', user_metadata: { role: 'student' }, app_metadata: {} });
  const session = () => ({ access_token: ['test', Buffer.from(JSON.stringify({ sub: who })).toString('base64url'), 'not-signed'].join('.'), token_type: 'bearer', expires_in: 360000, expires_at: Math.floor(Date.now() / 1000) + 360000, refresh_token: 'test-refresh', user: user() });
  await page.route(/supabase\.co\//, async (r) => {
    const q = r.request(), url = new URL(q.url()), table = url.pathname.split('/').pop()!, one = (q.headers()['accept'] || '').includes('vnd.pgrst.object');
    if (url.pathname.startsWith('/auth/v1/user')) return r.fulfill({ json: user() }); if (url.pathname.startsWith('/auth/v1')) return r.fulfill({ json: session() });
    if (q.method() === 'POST' && table === 'study_card_states') { cards.push(q.postDataJSON()); return r.fulfill({ status: 201, json: q.postDataJSON() }); }
    const rows: any[] = ({ users: [{ id: who, full_name: 'Test Student' }], study_courses: [{ id: 'c1', name: 'STAT 201', course_key: 'stat201', exam_date: null, archived: false }], study_items: [{ id: 'i1', user_id: who, kind: 'note', title: 'Week 8', body, course_key: 'stat201', course_label: 'STAT 201', status: 'todo', due_at: null, done_at: null, url: null, planned_for: null, created_at: '2026-12-01T09:00:00Z', library: null }] } as any)[table] || [];
    return r.fulfill({ json: one ? rows[0] || null : rows });
  });
  const enter = async () => { await page.goto('index.html'); await page.evaluate((v) => localStorage.setItem('sb-orghkbbohnabcietidiv-auth-token', v), JSON.stringify(session())); await page.goto('studyhq.html#/learn'); await expect(page.locator('#sqRoot .daily')).toBeVisible({ timeout: 20000 }); };
  await enter(); await act(page, 'daily').click(); await answer(page);
  await expect.poll(() => cards.length).toBe(1); const c = [cards[0]].flat()[0];
  expect(c.user_id).toBe(A); expect(c.card_id).toMatch(/^notes:stat201:[a-z0-9]+$/); expect(c.reviews).toBe(1);
  await room(page, '[data-act="leave"]').click(); await expect(page.locator('#sqRoot .pr')).toHaveCount(1);
  who = B; await enter(); await expect(page.locator('#sqRoot .pr')).toHaveCount(0); await expect(page.locator('#sqRoot .daily .side')).toContainText('questions for today');
});

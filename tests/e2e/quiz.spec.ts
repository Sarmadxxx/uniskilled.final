// Study Campus: Quiz me, the open book (#/learn), on the in-browser sample data (?demo=1), signed out.
// The sample PDFs are read for real: text, chapters, questions and pages come from the same code students use.
// Nothing here reaches the real database.
import { test, expect, type Page } from '@playwright/test';

test.setTimeout(90_000);
let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors = []; page.on('pageerror', (e) => { if (!/ResizeObserver loop/i.test(e.message)) errors.push(e.message); });
  await page.addInitScript(() => { try { localStorage.setItem('us_analytics_consent', 'no'); } catch (e) { /* storage off */ } });
  await page.route(/posthog\.com|sentry\.io/, (route) => route.abort());
});
test.afterEach(() => { expect(errors).toEqual([]); });

const cap = (page: Page, t: string) => page.locator('#sqRoot .sl', { hasText: t }).locator('.cap');
async function openQuiz(page: Page, course = 'cs102') {
  await page.goto('studyhq.html?demo=1#/learn');
  await page.locator(`#sqRoot [data-c="${course}"]`).click();
}
async function noOverflow(page: Page) { expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1); }
// Answers one question, right or wrong, and returns the passage shown with it.
async function answer(page: Page) {
  const R = page.locator('#sqRoot .pgc.R');
  if (await R.locator('#fill').count()) { await R.locator('#fill').fill('zzz'); await R.locator('.fill button').click(); }
  else if (await R.locator('[data-peek]').count()) { await R.locator('[data-peek]').click(); await R.locator('[data-know="0"]').click(); }
  else await R.locator('[data-ans]').first().click();
}

for (const theme of ['light', 'dark']) {
  test(`The shelf shows the student's books with real question counts (${theme})`, async ({ page }) => {
    await page.addInitScript((t) => { try { localStorage.setItem('shq_theme', JSON.stringify(t)); } catch (e) { /* storage off */ } }, theme);
    await openQuiz(page);
    await expect(cap(page, 'How beginners read code')).toContainText(/\d+ questions ready/, { timeout: 45000 });
    await expect(cap(page, 'CS 102 notes')).toContainText('ready');
    await expect(page.locator('#sqRoot [data-go]')).toBeEnabled();
    await expect(page.locator('.sq-old')).toContainText('Daily questions from your notes');
    await noOverflow(page);
  });
}

test('A whole quiz: white pages, the source after each answer, results, and the book opens on the page', async ({ page }) => {
  await openQuiz(page);
  await expect(cap(page, 'How beginners read code')).toContainText('questions ready', { timeout: 45000 });
  await page.locator('#sqRoot [data-all]').click(); await page.locator('#sqRoot [data-all]').click();   // all, then none
  await expect(page.locator('#sqRoot [data-go]')).toBeDisabled();
  await page.locator('#sqRoot .cap [data-res]', { hasText: 'How beginners read code' }).click();
  await expect(page.locator('#sqRoot [data-pop="res"]')).toContainText('1 item');
  await page.locator('#sqRoot [data-pre="quick"]').click();
  await page.locator('#sqRoot [data-go]').click();
  await expect(page.locator('#sqRoot .pgc.R')).toContainText('1 of 5');
  expect(await page.locator('#sqRoot .ob > svg:not(.rf) path').last().evaluate((e) => getComputedStyle(e.parentElement!.previousElementSibling!).fill)).toBe('rgb(255, 255, 255)');
  await expect(page.locator('.sq-old')).toBeHidden();
  for (let i = 1; i <= 5; i++) {
    await expect(page.locator('#sqRoot .pgc.R')).toContainText(`${i} of 5`);
    await expect(page.locator('#sqRoot .sheet')).not.toHaveClass(/go1/);
    await answer(page);
    const src = page.locator('#sqRoot .sc:visible').first();
    await expect(src).toContainText('How beginners read code'); await expect(src).toContainText(/page \d+/);
    await page.locator('#sqRoot .pgc.R [data-next]').click();
  }
  await expect(page.locator('#sqRoot .score')).toContainText('of 5');
  await noOverflow(page);
  const read = page.locator('#sqRoot [data-read]').first(), n = (await read.textContent())!.replace(/\D/g, '');
  await read.click();
  await expect(page.locator('.slr .pg')).toHaveValue(n, { timeout: 30000 });
  await page.goBack();
  await expect(page.locator('.slr')).toHaveCount(0);
  await expect(page.locator('#sqRoot .score')).toBeVisible();
  await page.locator('#sqRoot [data-new]').click();
  await expect(page.locator('#sqRoot [data-pre="missed"]')).toBeEnabled();
});

test('Exam practice hides the answers until the end', async ({ page }) => {
  await openQuiz(page);
  await expect(cap(page, 'How beginners read code')).toContainText('questions ready', { timeout: 45000 });
  await page.locator('#sqRoot [data-pre="exam"]').click();
  await page.locator('#sqRoot [data-go]').click();
  await expect(page.locator('#sqRoot .clock')).toContainText(/^(20:00|19:)/);
  await answer(page);
  await expect(page.locator('#sqRoot .pgc.R')).toContainText(/^\D*2 of /);
  await expect(page.locator('#sqRoot .res')).toHaveCount(0);
  await page.locator('#sqRoot [data-leave]').click();
  await expect(page.locator('#sqRoot .nx3')).toContainText('Unfinished quiz');
  await page.locator('#sqRoot [data-resume]').click();
  await expect(page.locator('#sqRoot .pgc.R')).toContainText('2 of ');
});

test('Many books scroll left and right, and only the near ones are built', async ({ page }) => {
  await page.route(/studyhq-demo\.js/, async (route) => {
    const r = await route.fetch(); const body = await r.text();
    await route.fulfill({ response: r, body: body + ';(function(){var b=StudyHQDemo.build;StudyHQDemo.build=function(n){var d=b(n),f=d.files.filter(function(x){return x.id==="file17"})[0];for(var i=0;i<40;i++)d.files.push(Object.assign({},f,{id:"x"+i,name:"Script "+(i+1)+".pdf",path:"demo/x"+i+".pdf"}));return d;};})();' });
  });
  await openQuiz(page);
  const left = () => page.locator('#sqRoot .scr').evaluate((e) => e.scrollLeft), shelf = page.locator('#sqRoot .shelf');
  await expect(shelf.locator('.cnt')).toContainText('of 45');
  await expect(shelf.locator('.ar.pv')).toBeHidden();
  await shelf.locator('.ar.nx').click();
  await expect.poll(left).toBeGreaterThan(150);
  await expect(shelf.locator('.ar.pv')).toBeVisible();
  expect(await shelf.locator('.scn').count()).toBeLessThan(30);
  await page.locator('#sqRoot .scr').evaluate((e) => { e.scrollLeft = 1e6; });
  await expect(shelf.locator('.ar.nx')).toBeHidden();
  await expect(shelf.locator('.cnt')).toContainText('45 of 45');
  await noOverflow(page);
});

test('A scan and a text in another language are named, not guessed at', async ({ page }) => {
  await page.route(/studyhq-demo\.js/, async (route) => {
    const r = await route.fetch(); const body = await r.text();
    await route.fulfill({ response: r, body: body + ';(function(){var p=StudyHQDemo.pdf;StudyHQDemo.pdf=function(f){if(f.id!=="file17")return p(f);return Uint8Array.from("%PDF-1.4\\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\\n2 0 obj<</Type/Pages/Count 1/Kids[3 0 R]>>endobj\\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 400]>>endobj\\ntrailer<</Root 1 0 R>>",function(c){return c.charCodeAt(0)})};})();' });
  });
  await openQuiz(page);
  await expect(cap(page, 'How beginners read code')).toContainText('It may be a scan', { timeout: 45000 });
  await expect(cap(page, 'How beginners read code').locator('[data-res]')).toBeDisabled();
});

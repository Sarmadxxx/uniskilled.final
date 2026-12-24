// Study Campus: the library (#/library) on the in-browser sample data (?demo=1), signed out.
// Checks the shelf and the list, the exam shelf (only with an exam date), opening an item, the phone's Back button,
// the PDF reader (pages, find, highlight, question), adding a PDF, saving a source with and without a course,
// and that a device without 3D gets the list. Nothing here reaches the real database.
import { test, expect, type Page } from '@playwright/test';

const IGNORED = [/ResizeObserver loop/i];
let errors: string[] = [];

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { (window as any).SHQ_TEST_FILES = true; });   // the sample itself takes no files (home.spec.ts)
  errors = [];
  page.on('pageerror', (e) => { if (!IGNORED.some((r) => r.test(e.message))) errors.push(e.message); });
  // The cookie question is answered already, so its banner does not cover the buttons at the bottom.
  await page.addInitScript(() => { try { localStorage.setItem('us_analytics_consent', 'no'); } catch (e) { /* storage off */ } });
  await page.route(/posthog\.com|sentry\.io/, (route) => route.abort());
});
test.afterEach(() => { expect(errors).toEqual([]); });

// The list view has the same items as the shelf and does not depend on the test machine's 3D.
async function openList(page: Page) {
  await page.addInitScript(() => { try { localStorage.setItem('shq_lib_view', '"list"'); } catch (e) { /* storage off */ } });
  await page.goto('studyhq.html?demo=1#/library');
  await expect(page.locator('#sl-tabs [data-tab="book"]')).toContainText('Books');
  await expect(page.locator('#sl-list .sl-row').first()).toBeVisible({ timeout: 20000 });
}
const row = (page: Page, title: string) => page.locator('.sl-row', { hasText: title });
async function noOverflow(page: Page) { expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1); }

for (const theme of ['light', 'dark']) {
  test(`Library opens (${theme}): shelf or list, tabs, no overflow`, async ({ page }) => {
    await page.addInitScript((t) => { try { localStorage.setItem('shq_theme', JSON.stringify(t)); } catch (e) { /* storage off */ } }, theme);
    await page.goto('studyhq.html?demo=1#/library');
    await expect(page.locator('#sl-c1, #sl-list .sl-row b').filter({ hasText: 'Inference from Samples' }).first()).toBeVisible({ timeout: 30000 });
    for (const t of ['Books', 'Articles', 'Theses', 'Notes', 'Slides & photos', 'STAT 201 exam in 9 days']) await expect(page.locator('#sl-tabs')).toContainText(t);
    await noOverflow(page);
  });
}

test('No exam date, no exam shelf', async ({ page }) => {
  await page.route(/studyhq-demo\.js/, async (route) => {
    const r = await route.fetch(); const body = await r.text();
    await route.fulfill({ response: r, body: body + ';(function(){var b=StudyHQDemo.build;StudyHQDemo.build=function(n){var d=b(n);d.exams=[];d.planner=[];d.sessions=[];return d;};})();' });
  });
  await openList(page);
  await expect(page.locator('#sl-tabs')).not.toContainText('exam');
});

test('Open a book, read, highlight and make a question; Back closes one layer at a time', async ({ page }) => {
  await openList(page);
  await row(page, 'Inference from Samples').getByRole('button').click();
  await expect(page.locator('#sl-dtt')).toHaveText('Inference from Samples');
  await page.click('[data-a="read"]');
  await expect(page.locator('.slr .of')).toHaveText('of 412', { timeout: 30000 });
  await expect(page.locator('.slr .pg')).toHaveValue('186');
  const span = page.locator('.slr-pp[data-n="186"] .textLayer span').nth(2);
  await expect(span).toBeVisible({ timeout: 20000 });
  await span.evaluate((el) => { const r = document.createRange(); r.selectNodeContents(el); const s = getSelection()!; s.removeAllRanges(); s.addRange(r); });
  await page.click('.slr-pop [data-h="quiz"]');
  await page.fill('.slr-pn textarea[name="a"]', 'What does this page say?');
  await page.click('.slr-pn .pri');
  await expect(page.locator('.slr .hb')).toHaveText('Highlights 1');
  await expect(page.locator('.slr-pp[data-n="186"] .slr-hl i').first()).toBeAttached();
  await page.goBack();
  await expect(page.locator('.slr')).toHaveCount(0);
  await expect(page.locator('#sl-g')).toContainText('What does this page say?');
  await expect(page.locator('#sl-g')).toContainText('Your highlights');
  await page.click('[data-a="show"]'); await page.click('[data-a="ok"]');
  await expect(page.locator('#sl-qz')).toContainText('Nothing left to practise');
  await page.goBack();
  await expect(page.locator('.sl-dt')).toHaveCount(0);
  await expect(page).toHaveURL(/#\/library$/);
  await noOverflow(page);
});

// A small valid PDF, written by hand.
function tinyPdf(pages: number) {
  const o = ['<</Type/Catalog/Pages 2 0 R>>', '', '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>']; const kids: string[] = [];
  for (let i = 1; i <= pages; i++) { const c = `BT /F1 20 Tf 60 700 Td (Page ${i} about rivers) Tj ET`; kids.push(`${o.length + 1} 0 R`); o.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</F1 3 0 R>>>>/Contents ${o.length + 2} 0 R>>`, `<</Length ${c.length}>>stream\n${c}\nendstream`); }
  o[1] = `<</Type/Pages/Count ${pages}/Kids[${kids.join(' ')}]>>`;
  let s = '%PDF-1.4\n'; const off = o.map((x, i) => { const a = s.length; s += `${i + 1} 0 obj\n${x}\nendobj\n`; return a; }); const x = s.length;
  s += `xref\n0 ${o.length + 1}\n0000000000 65535 f \n${off.map((a) => String(a).padStart(10, '0') + ' 00000 n \n').join('')}trailer<</Size ${o.length + 1}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`;
  return Buffer.from(s, 'latin1');
}

test('Add a PDF: damaged files are refused, a good one lands on its shelf without a course and is searchable', async ({ page }) => {
  await openList(page);
  await page.click('#sl-add');
  await page.setInputFiles('#sl-fi', { name: 'broken.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 nothing') });
  await expect(page.locator('#sl-dn')).toContainText('damaged', { timeout: 20000 });
  await expect(page.locator('#sl-ok')).toBeDisabled();
  await page.setInputFiles('#sl-fi', { name: 'River_systems.pdf', mimeType: 'application/pdf', buffer: tinyPdf(90) });
  await expect(page.locator('#sl-dn')).toContainText('90 pages', { timeout: 20000 });
  await expect(page.locator('#sl-fs')).toHaveValue('book');
  await page.click('#sl-ok');
  await expect(page.locator('#sl-c1, .sl-row b').filter({ hasText: 'River systems' }).first()).toBeVisible({ timeout: 20000 });
  await page.fill('#sl-q', 'rivers');
  await expect(row(page, 'River systems')).toContainText('No course');
});

test('Find sources: added without a course by default, or under one; then shown in the library', async ({ page }) => {
  await page.addInitScript(() => { try { localStorage.setItem('shq_lib_view', '"list"'); } catch (e) { /* storage off */ } });
  await page.goto('studyhq.html?demo=1#/sources');
  await page.fill('#srcQ', 'confidence intervals'); await page.click('.srx-go');
  await page.locator('.srx-pick').first().click();
  await page.click('.srx-side [data-act="src-add"]');
  await expect(page.locator('.srx-side .srx-ok')).toContainText('In your library');
  await expect(page.locator('.srx-side .srx-course')).toHaveValue('');
  await page.click('[data-act="src-show"]');
  await expect(page).toHaveURL(/#\/library$/);
  await expect(page.locator('#sl-tabs [data-tab="article"]')).toHaveAttribute('aria-pressed', 'true');
  await page.selectOption('#sl-course', '-');
  await expect(page.locator('#sl-c1, .sl-row b').filter({ hasText: 'Statistical tests' }).first()).toBeVisible({ timeout: 20000 });
});

test('A device without 3D gets the list', async ({ page }) => {
  await page.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; (HTMLCanvasElement.prototype as any).getContext = function (t: string, ...a: unknown[]) { return /webgl/.test(t) ? null : (g as any).call(this, t, ...a); }; });
  await page.goto('studyhq.html?demo=1#/library');
  await expect(row(page, 'Inference from Samples')).toBeVisible({ timeout: 30000 });
  await expect(page.locator('#sl-view')).toBeHidden();
});

test('Deleting closes the item, also after a reload with an item open, and never leaves the library', async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  await openList(page);
  await row(page, 'Inference from Samples').locator('[data-open]').click();
  await expect(page.locator('.sl-dt')).toBeVisible();
  await page.reload();
  await row(page, 'Inference from Samples').locator('[data-open]').click();
  await page.click('.sl-dt [data-a="rm"]');
  await expect(page.locator('.sl-dt')).toHaveCount(0);
  await expect(row(page, 'Inference from Samples')).toHaveCount(0);
  await expect(page).toHaveURL(/#\/library$/);
});

test('A double click on Close closes once', async ({ page }) => {
  await openList(page);
  await row(page, 'Inference from Samples').locator('[data-open]').click();
  await page.waitForTimeout(1300);
  await page.dblclick('.sl-dt [data-a="close"]');
  await expect(page.locator('.sl-dt')).toHaveCount(0);
  await expect(page).toHaveURL(/#\/library$/);
});

test('Books do not look alike: every new one gets the next cover, and keeps it', async ({ page }) => {
  await page.addInitScript(() => { try { localStorage.setItem('shq_lib_view', '"list"'); } catch (e) { /* storage off */ } });
  await page.goto('studyhq.html?demo=1#/library');
  const cloth = () => page.locator('.sl-row').evaluateAll((rows) => rows.map((r) => [r.querySelector('b')!.textContent, r.querySelector('.th svg rect')?.getAttribute('fill')].join('|')));
  await expect(page.locator('.sl-row').first()).toBeVisible();
  const first = await cloth();
  expect(first.length).toBeGreaterThan(5);
  expect(new Set(first.map((x) => x.split('|')[1])).size).toBe(first.length);
  await page.reload();
  await expect(page.locator('.sl-row').first()).toBeVisible();
  expect(await cloth()).toEqual(first);
});

test('My courses and the library are linked: a course shelf, a book opened from it, and the library filtered to one course', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => { if (!/ResizeObserver loop/.test(e.message)) errors.push(e.message); });
  await page.addInitScript(() => { try { localStorage.setItem('shq_lib_view', '"list"'); } catch (e) { /* storage off */ } });
  await page.goto('studyhq.html?demo=1#/courses');
  await expect(page.locator('.slc-k')).toHaveCount(4);
  await page.locator('.slc-k', { hasText: 'ECON 110' }).click();
  await expect(page).toHaveURL(/#\/library$/);
  await expect(page.locator('#sl-course')).toHaveValue('econ110');
  await expect(page.locator('.sl-row b')).toHaveText(['Markets and Choice', 'Games and Strategy']);

  await page.goto('studyhq.html?demo=1#/course/stat201');
  const shelf = page.locator('#courseLibrary');
  await expect(shelf.locator('.slc-b')).toHaveCount(7);
  await shelf.locator('.slc-b', { hasText: 'Regression, Step by Step' }).click();
  await expect(page.locator('.sl-dt h2')).toHaveText('Regression, Step by Step');
  await page.waitForTimeout(1300);
  await page.goBack();
  await expect(page.locator('.sl-dt')).toHaveCount(0);
  await expect(page).toHaveURL(/#\/library$/);
  await page.goBack();
  await expect(shelf).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
});

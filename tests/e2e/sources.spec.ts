// Study Campus: Find sources (#/sources), on the in-browser sample data (?demo=1), signed out.
// Checks the page draws in light and dark, desktop and phone; that a search shows the two labelled sample records;
// the detail panel's tabs (Overview, Access, Cite); each citation style; topic filtering; saving to a course;
// and that nothing crashes or overflows.
import { test, expect } from '@playwright/test';

const IGNORED = [/ResizeObserver loop/i];

test.beforeEach(async ({ page }) => {
  await page.route(/posthog\.com|sentry\.io/, (route) => route.abort());
});

for (const theme of ['light', 'dark']) {
  test(`Find sources (${theme}): search, read details, cite and save`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => { if (!IGNORED.some((r) => r.test(e.message))) errors.push(e.message); });
    await page.addInitScript((t) => { try { localStorage.setItem('shq_theme', JSON.stringify(t)); } catch (e) { /* storage off */ } }, theme);
    await page.goto('studyhq.html?demo=1#/sources');

    await expect(page.locator('.srx-hero h1')).toContainText('Discover knowledge');
    await expect(page.locator('#srcCore')).toBeAttached();
    await expect(page.locator('.cp a[href="#/sources"]').first()).toBeAttached();

    await page.fill('#srcQ', 'confidence intervals');
    await page.click('.srx-go');
    await expect(page.locator('.srx-item')).toHaveCount(2);
    await expect(page.locator('.srx-sample')).toContainText('sample records');
    await expect(page.locator('.srx-item').first()).toContainText('Free full text');
    await expect(page.locator('.srx-item').nth(1)).toContainText('Access unknown');

    // Topic tags from the results narrow the list.
    await page.locator('[data-act="src-topic"][data-v="Psychology"]:visible').first().click();
    await expect(page.locator('.srx-item')).toHaveCount(1);
    await page.locator('[data-act="src-topic"][data-v="Psychology"]:visible').first().click();
    await expect(page.locator('.srx-item')).toHaveCount(2);

    await page.locator('.srx-item').nth(1).click();
    await expect(page.locator('.srx-side h2')).toContainText('Inference by Eye');
    await expect(page.locator('.srx-side')).toContainText('no abstract');

    await page.click('.srx-tabs [data-v="access"]');
    await expect(page.locator('.srx-side')).toContainText('does not say whether a free copy exists');

    await page.click('.srx-tabs [data-v="cite"]');
    await expect(page.locator('#srcCite')).toContainText('Cumming, G., & Finch, S. (2005).');
    await page.click('[data-act="src-style"][data-v="mla"]');
    await expect(page.locator('#srcCite')).toContainText('Cumming, Geoff, and Sue Finch.');
    await page.click('[data-act="src-style"][data-v="bibtex"]');
    await expect(page.locator('#srcCite')).toContainText('@article{cumming2005inference');

    await page.selectOption('#srcCourse', 'ECON 110');
    await page.click('[data-act="src-save"]');
    await expect(page.locator('.srx-ok')).toContainText('ECON 110');

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    expect(errors).toEqual([]);
  });
}

test('Find sources on a phone: details open as a sheet and close', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => { if (!IGNORED.some((r) => r.test(e.message))) errors.push(e.message); });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('studyhq.html?demo=1#/sources');
  await page.fill('#srcQ', 'confidence intervals');
  await page.click('.srx-go');
  await expect(page.locator('.srx-item')).toHaveCount(2);
  await expect(page.locator('.srx-side')).toBeHidden();
  await page.locator('.srx-item').first().click();
  await expect(page.locator('.srx-side.open')).toBeVisible();
  await page.click('.srx-side .srx-close');
  await expect(page.locator('.srx-side')).toBeHidden();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
});

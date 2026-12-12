// Study Campus: Find sources (#/sources), on the in-browser sample data (?demo=1), signed out.
// Checks the page draws on desktop and phone, that a search shows the sample record, that each citation
// style is produced, that a source saves to a course in Notes & files, and that nothing crashes.
import { test, expect } from '@playwright/test';

const IGNORED = [/ResizeObserver loop/i];

test.beforeEach(async ({ page }) => {
  await page.route(/posthog\.com|sentry\.io/, (route) => route.abort());
});

test('Find sources: search, cite and save to a course', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => { if (!IGNORED.some((r) => r.test(e.message))) errors.push(e.message); });
  await page.goto('studyhq.html?demo=1#/sources');

  await expect(page.locator('.src-h h1')).toContainText('Find sources');
  await expect(page.locator('.src-fine').first()).toContainText('OpenAlex');

  await page.fill('#srcQ', 'confidence intervals');
  await page.click('.src-go');
  await expect(page.locator('.src-it')).toHaveCount(1);
  await expect(page.locator('#srcHead')).toContainText('1 source');

  await page.click('[data-act="src-cite"]');
  await expect(page.locator('#srcT0')).toContainText('Cumming, G., & Finch, S. (2005).');
  await page.click('[data-act="src-style"][data-v="mla"]');
  await expect(page.locator('#srcT0')).toContainText('Cumming, Geoff, and Sue Finch.');
  await page.click('[data-act="src-style"][data-v="bibtex"]');
  await expect(page.locator('#srcT0')).toContainText('@article{cumming2005inference');

  await page.selectOption('#srcC0', 'STAT 201');
  await page.click('[data-act="src-save"]');
  await expect(page.locator('.src-ok')).toContainText('STAT 201');
  await page.goto('studyhq.html?demo=1#/sources');   // the menu link exists
  await expect(page.locator('.cp a[href="#/sources"]').first()).toBeAttached();

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
});

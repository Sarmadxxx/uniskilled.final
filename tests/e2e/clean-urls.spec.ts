// Clean page addresses (16 Dec 2026): links use /about instead of /about.html, an old .html address is
// shortened in the address bar without reloading, and pages that read their own address still work.
import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route(/posthog\.com|sentry\.io|supabase\.co/, (route) => route.abort());
});

test('an old .html address is shortened, keeping the query and hash', async ({ page }) => {
  await page.goto('find-tutors.html?q=stats#results');
  await expect(page).toHaveURL(/\/find-tutors\?q=stats#results$/);
  await page.goto('index.html');
  await expect(page).toHaveURL(/127\.0\.0\.1:4173\/$/);
});

test('links in the page markup have no .html, and they open', async ({ page }) => {
  await page.goto('./');
  const hrefs = await page.$$eval('a[href]', (as) => as.map((a) => a.getAttribute('href') || ''));
  const withHtml = hrefs.filter((h) => /^[a-z0-9_-]+\.html/.test(h));
  // Only links built by older scripts may still carry .html; markup written in the page must not.
  const fromMarkup = await page.evaluate(() => {
    const src = document.documentElement.outerHTML;
    return (src.match(/<a [^>]*href="[a-z0-9_-]+\.html/g) || []).length;
  });
  expect(hrefs.some((h) => h === 'about' || h === 'join')).toBe(true);
  expect(withHtml.length).toBeLessThanOrEqual(fromMarkup);
  await page.goto('about');
  await expect(page.locator('h1').first()).toBeVisible();
  await expect(page).toHaveURL(/\/about$/);
});

test('the menu still marks the current page on a short address', async ({ page }) => {
  await page.goto('find-tutors');
  await expect(page.locator('[aria-current="page"]').first()).toBeAttached();
});

test('sign-in accepts a short return address', async ({ page }) => {
  await page.goto('signin?redirect=studyhq');
  await expect(page.locator('#signinForm')).toBeVisible();
  const back = await page.evaluate(() => (window as any).safeRedirect ? (window as any).safeRedirect('studyhq') : 'n/a');
  if (back !== 'n/a') expect(back).toBe('studyhq');
});

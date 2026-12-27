// Study Campus: the AI companion page (#/companion), on the in-browser sample data (?demo=1), signed out.
// Checks the page draws in light and dark mode on desktop and phone, that Ask shows passages from the
// student's own notes, that Explain it back compares with the notes, and that nothing crashes.
import { test, expect } from '@playwright/test';

const IGNORED = [/ResizeObserver loop/i];

test.beforeEach(async ({ page }) => {
  await page.route(/posthog\.com|sentry\.io/, (route) => route.abort());
});

for (const theme of ['light', 'dark']) {
  test(`AI companion page works (${theme} mode)`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => { if (!IGNORED.some((r) => r.test(e.message))) errors.push(e.message); });
    await page.addInitScript((t) => { try { localStorage.setItem('shq_theme', JSON.stringify(t)); } catch (e) {} }, theme);
    await page.goto('studyhq.html?demo=1#/companion');

    // The Campus design's Campus AI page: spaces and tools, the conversation, and the honest "coming later" label.
    await expect(page.locator('.cai-hello h2')).toContainText('understand');
    await expect(page.locator('.cai-status')).toContainText('coming later');
    await expect(page.locator('.cai-sp[data-act="cmp-scope"]').first()).toBeVisible();
    // The menu shows where you are: its group Study on desktop, the tab bar on phones.
    await expect(page.locator('.quad-menu [data-quad=study]:has(a[href="#/companion"][aria-current="page"]) > summary.on:visible, .cp-tabbar a[href="#/companion"][aria-current="page"]:visible').first()).toBeVisible();

    // Ask: answers come from the student's own notes and files.
    await page.fill('#cmpQ', 'confidence interval');
    await page.click('form[data-form="cmp-ask"] button[type=submit]');
    await expect(page.locator('.cai-q')).toContainText('confidence interval');
    await expect(page.locator('.cai-a .cai-hit').first()).toBeVisible();

    // Explain it back: a word check against the notes on that topic.
    await page.click('[data-act="cmp-explain-q"]');
    await expect(page.locator('.cmp-ex h1')).toBeVisible();
    await expect(page.locator('#cmpT')).toHaveValue('confidence interval');
    await page.fill('#cmpX', 'A range where the true mean probably lies.');
    await page.click('form[data-form="cmp-explain"] button[type=submit]');
    await expect(page.locator('.cmp-two, .cmp-box:has-text("No notes on this topic")').first()).toBeVisible();
    await page.click('[data-act="cmp-home"]');
    await expect(page.locator('.cai-c')).toBeVisible();

    // Nothing on the page is wider than the screen (phones).
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    expect(errors).toEqual([]);
  });
}

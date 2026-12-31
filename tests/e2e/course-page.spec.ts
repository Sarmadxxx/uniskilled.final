import { test, expect, Page } from '@playwright/test';
// One course in Study Campus (#/course/<key>), and the header between phone and wide screens.
const watch = (page: Page) => { const e: string[] = []; page.on('pageerror', (x) => { if (!/ResizeObserver loop/.test(x.message)) e.push(x.message); }); return e; };

test('one list with the most urgent first; ticking, undoing, notes, quiz', async ({ page }) => {
  const errors = watch(page); await page.addInitScript(() => localStorage.setItem('us_analytics_consent', 'no')); await page.goto('studyhq.html?demo=1#/course/stat201');
  const now = page.locator('.pc-now'), rows = now.locator('> ul > li'), bar = page.locator('.pc-bar span');
  await expect(rows).toHaveCount(4); await expect(rows.first()).toContainText('late'); await expect(page.locator('.pc-bar em')).toHaveText('2 late');
  const before = (await bar.textContent())!, n = Number(before.match(/\d+/)![0]);
  await rows.first().getByRole('checkbox').click(); await expect(bar).toContainText(`${n + 1} of`); await expect(page.locator('.pc-bar em')).toHaveText('1 late');
  await now.getByRole('button', { name: /^Show \d+ more/ }).click(); expect(await rows.count()).toBeGreaterThan(4); await now.getByRole('button', { name: 'Show fewer' }).click(); await expect(rows).toHaveCount(4);
  await now.locator('summary').click(); await now.locator('.pc-done').getByRole('checkbox').first().click(); await expect(bar).toContainText(`${n} of`);
  await page.locator('.pc-notes li button').first().click(); await expect(page.locator('dialog[open]')).toBeVisible(); await page.keyboard.press('Escape');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  await page.getByRole('button', { name: 'Quiz me', exact: true }).click(); await expect(page).toHaveURL(/#\/learn$/); expect(errors).toEqual([]);
});

test('the menu in the header never runs into the logo or the buttons', async ({ page, isMobile }) => {
  test.skip(isMobile, 'wide screens only');
  for (const p of ['studyhq.html?demo=1#/today', 'find-tutors.html']) {
    await page.goto(p);
    for (const w of [961, 1000, 1025, 1100, 1240, 1241, 1366]) {
      await page.setViewportSize({ width: w, height: 800 });
      const gap = await page.evaluate(() => { const l = [...document.querySelectorAll('.snav-links > a')].map((a) => a.getBoundingClientRect()).filter((r) => r.width); return Math.min(l[0].left - document.querySelector('.snav-logo')!.getBoundingClientRect().right, document.querySelector('.snav-end')!.getBoundingClientRect().left - l[l.length - 1].right); });
      expect(gap, `${p} at ${w}`).toBeGreaterThanOrEqual(10);
    }
  }
});

import { test, expect } from '@playwright/test';
// The study room (studyhq-room.js) on the sample data: every part must do real work, and leaving must give the page back.
test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-09T13:20:00') });
  await page.goto('studyhq.html?demo=1#/today');
  await page.locator('.td-studio-banner [data-act="td-studio"]').click({ timeout: 30000 });
  await expect(page.locator('#stRoom')).toBeVisible();
});

test('Study room: timer, break and the summary count real minutes', async ({ page }) => {
  await expect(page.locator('#stTime')).toHaveText('25:00');
  await page.locator('#stGo').click(); await page.clock.runFor(65_000);
  await expect(page.locator('#stTime')).toHaveText('23:55'); await expect(page.locator('#stGo')).toHaveText('Pause');
  await page.locator('#stGo').click(); await page.clock.runFor(30_000); await expect(page.locator('#stTime')).toHaveText('23:55');
  await page.locator('#stGo').click(); await page.clock.runFor(24 * 60_000);
  await expect(page.locator('#stSay')).toHaveText('Session complete. Take a short break.'); await expect(page.locator('#stTime')).toHaveText('05:00');
  await page.locator('[data-room="end"]').click(); await expect(page.locator('.st-sum')).toContainText('25 min');
  await page.locator('[data-room="leave"]').click(); await expect(page.locator('#stRoom')).toHaveCount(0);
  await expect(page).toHaveURL(/#\/today$/); expect(await page.locator('[data-st-inert]').count()).toBe(0);
});

test('Study room: tasks can be added, finished and undone', async ({ page }) => {
  await page.locator('#stTask').fill('Read chapter 4'); await page.locator('.st-add button').click();
  await expect(page.locator('#stNow')).toContainText('Read chapter 4');
  const first = page.locator('.st-list li').first(), name = await first.locator('b').innerText();
  await first.locator('[data-room="done"]').click(); await expect(page.locator('.st-did')).toContainText(name);
  await page.locator('#tdToast button').click(); await expect(page.locator('.st-did')).toHaveCount(0); await expect(page.locator('.st-list')).toContainText(name);
});

test('Study room: files open in the reader, notes become quiz questions, quiz answers count', async ({ page }) => {
  await page.locator('#stTab-files').click(); await page.locator('[data-room="file"]').first().click();
  await expect(page.locator('.slr')).toBeVisible(); await page.keyboard.press('Escape'); await expect(page.locator('.slr')).toHaveCount(0); await expect(page.locator('#stRoom')).toBeVisible();
  await page.locator('#stTab-notes').click(); await page.locator('#stTitle').fill('Room note'); await page.locator('#stBody').fill('Q: What is a room?\nA: A place to study.');
  await page.locator('#stTab-tasks').click(); await page.locator('#stTab-notes').click(); await expect(page.locator('#stBody')).toHaveValue(/A place to study/);
  await page.locator('.st-note button').click(); await expect(page.locator('#stBody')).toHaveValue('');
  await page.locator('#stTab-quiz').click(); await page.locator('[data-room="show"]').click(); await page.locator('[data-room="grade"][data-id="1"]').click();
  await expect(page.locator('#stPane')).toContainText('Question 2 of');
  await page.locator('[data-room="end"]').click(); await expect(page.locator('.st-sum')).toContainText('1 of 1');
});

test('Study room: views change, sound waits for a press, nothing spills over, Back leaves', async ({ page }) => {
  await page.locator('[data-room="view"][data-id="sunset"]').click(); await expect(page.locator('.st-pic img.on').last()).toHaveAttribute('data-v', 'sunset');
  expect(await page.evaluate(() => !!(window as any).StudioSound)).toBe(false);
  await page.locator('#stTab-sound').click(); const p = page.locator('[data-room="music"][data-id="piano"]'); await p.click(); await expect(p).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => page.evaluate(() => !!(window as any).StudioSound)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.goBack(); await expect(page.locator('#stRoom')).toHaveCount(0);
});

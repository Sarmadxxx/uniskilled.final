// Messages in the sample semester (27 Dec 2026): opens with invented conversations, never on the sign-in page, and sends nothing.
import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('us_analytics_consent', 'no'));
  await page.route(/posthog|sentry\.io/, (r) => r.abort());
});

test('Messages opens from the sample semester, and a message written there stays on the page', async ({ page, isMobile }) => {
  const calls: string[] = [], errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('studyhq.html?demo=1');
  const link = page.locator('a[href^="messages.html"]'); await expect(link.first()).toBeAttached();
  await link.first().evaluate((a) => (a as HTMLElement).click());
  await expect(page).toHaveURL(/messages(\.html)?\?demo=1/);
  await page.route(/supabase\.co/, (r) => { calls.push(r.request().url()); return r.abort(); });
  await expect(page.locator('#sampleNote')).toBeVisible();
  await expect(page.locator('.conv-item')).toHaveCount(3);
  if (isMobile) { await expect(page.locator('.conv-item .unread-badge')).toHaveCount(2); await page.locator('.conv-item').first().click(); }
  await expect(page.locator('#activeChatName')).toHaveText('Mira K.'); await expect(page.locator('#activeChatSub')).toHaveText('Sample tutor');
  await expect(page.locator('.row')).toHaveCount(6); await expect(page.locator('#attachBtn')).toBeHidden();
  await page.fill('#msgInput', 'Thank you, see you there!'); await page.locator('#sendBtn').click();
  await expect(page.locator('.row.me').last()).toContainText('Thank you, see you there!'); await expect(page.locator('.row.pending,.row.failed')).toHaveCount(0);
  await expect(page.locator('.conv-item').first()).toContainText('Thank you, see you there!');
  if (isMobile) await page.locator('.back-to-list').click();
  await page.locator('.conv-item', { hasText: 'Leila H.' }).click(); await expect(page.locator('#activeChatName')).toHaveText('Leila H.');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  if (isMobile) { await page.locator('.back-to-list').click(); await expect(page.locator('.us-back')).toHaveAttribute('href', 'studyhq.html?demo=1'); }
  else await expect(page.locator('.cf-side a[aria-current=page]')).toContainText('Messages');
  expect(calls).toEqual([]); expect(errors).toEqual([]);
});

test('without the sample, a visitor still has to sign in', async ({ page }) => {
  await page.route(/supabase\.co/, (r) => r.abort());
  await page.goto('messages.html');
  await expect(page).toHaveURL(/signin/);
});

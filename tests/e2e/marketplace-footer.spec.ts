import { test, expect } from '@playwright/test';

for (const path of ['find-tutors.html', 'exam-preparation.html']) {
  test(`${path}: compact footer preserves the artwork and controls`, async ({ page, isMobile }) => {
    await page.setViewportSize({ width: isMobile ? 390 : 1440, height: 900 });
    await page.route(/posthog\.com|sentry\.io/, route => route.abort());
    await page.route(/supabase\.co\//, route =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
    await page.addInitScript(() => localStorage.setItem('us_analytics_consent', 'no'));
    await page.goto('/' + path, { waitUntil: 'domcontentloaded' });

    const footer = page.locator('footer.compact-market-footer');
    await footer.scrollIntoViewIfNeeded();
    await expect(footer.locator('.shot img')).toBeVisible();
    await expect.poll(() => footer.locator('.shot img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    await page.evaluate(() => document.fonts.ready);

    // Remove only the new class to recover the original layout for a like-for-like comparison.
    const { before, after } = await footer.evaluate(el => {
      const after = el.getBoundingClientRect().height;
      el.classList.remove('compact-market-footer');
      const before = el.getBoundingClientRect().height;
      el.classList.add('compact-market-footer');
      return { before, after };
    });
    expect(after).toBeLessThan(before * (isMobile ? 0.85 : 0.72));

    const input = footer.locator('#shelfCourse');
    const button = footer.locator('.ask button');
    await expect(input).toBeVisible();
    await expect(button).toBeEnabled();
    await input.fill('Calculus I');
    await expect(input).toHaveValue('Calculus I');
    await expect(footer.locator('.market-footer-base nav a')).toHaveCount(path === 'find-tutors.html' ? 7 : 8);

    const layout = await footer.evaluate(el => {
      const bounds = el.getBoundingClientRect();
      const shelf = el.querySelector('.shelf')!.getBoundingClientRect();
      const slot = el.querySelector('.shot > .slot')!.getBoundingClientRect();
      const controls = [...el.querySelectorAll('.ask input, .ask button, .market-footer-base nav a')];
      return {
        outside: controls.filter(control => {
          const r = control.getBoundingClientRect();
          return r.left < bounds.left - 1 || r.right > bounds.right + 1 ||
            r.top < bounds.top - 1 || r.bottom > bounds.bottom + 1;
        }).length,
        buttonHeight: el.querySelector('.ask button')!.getBoundingClientRect().height,
        bookGapVisible: slot.top >= shelf.top - 1 && slot.bottom <= shelf.bottom + 1,
      };
    });
    expect(layout.outside).toBe(0);
    expect(layout.buttonHeight).toBeGreaterThanOrEqual(44);
    expect(layout.bookGapVisible).toBeTruthy();
  });
}

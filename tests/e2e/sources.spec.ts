// Study Campus: Find sources (#/sources), on the in-browser sample data (?demo=1), signed out.
// Checks the page draws in light and dark, desktop and phone; that a search shows the two labelled sample records;
// the detail panel's tabs (Overview, Access, Cite); each citation style; topic filtering; saving to a course;
// and that nothing crashes or overflows.
import { test, expect } from '@playwright/test';

const IGNORED = [/ResizeObserver loop/i];

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { try { localStorage.setItem('us_analytics_consent', 'no'); } catch (e) { /* storage off */ } });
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

    await page.locator('.srx-pick').nth(1).click();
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

    // The panel adds without a course first; the course is chosen in the same place.
    const panel = page.locator('.srx-side');
    await panel.locator('[data-act="src-add"]').click();
    await expect(panel.locator('.srx-ok')).toContainText('In your library');
    await panel.locator('.srx-course').selectOption('ECON 110');
    await expect(page.locator('.srx-item').nth(1).locator('.srx-course')).toHaveValue('ECON 110');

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
  await page.locator('.srx-pick').first().click();
  await expect(page.locator('.srx-side.open')).toBeVisible();
  await page.click('.srx-side .srx-close');
  await expect(page.locator('.srx-side')).toBeHidden();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
});

test('Every result has its own Add to library button: add, choose a course, undo, find it on the shelf', async ({ page }) => {
  await page.goto('studyhq.html?demo=1#/sources');
  await page.fill('#srcQ', 'confidence intervals');
  await page.click('.srx-go');
  const item = page.locator('.srx-item').nth(1);
  await expect(page.locator('.srx-list [data-act="src-add"]')).toHaveCount(2);
  await item.locator('[data-act="src-add"]').click();
  await expect(item.locator('.srx-ok')).toContainText('In your library');
  await expect(item.locator('.srx-course')).toHaveValue('');
  await expect(page.locator('.srx-item').first()).toHaveAttribute('aria-current', 'true');   // adding does not open or switch anything
  await expect(page.locator('.srx-side.open')).toHaveCount(0);
  await item.locator('[data-act="src-undo"]').click();
  await expect(item.locator('[data-act="src-add"]')).toBeVisible();
  await item.locator('[data-act="src-add"]').click();
  await item.locator('.srx-course').selectOption('STAT 201');
  await expect(item.locator('.srx-course')).toHaveValue('STAT 201');
  await page.evaluate(() => { location.hash = '#/library'; });
  await page.evaluate(() => { location.hash = '#/sources'; });
  await expect(page.locator('.srx-item').nth(1).locator('.srx-course')).toHaveValue('STAT 201');
});

test('On a computer the details panel stays in view while the results scroll, and picking does not move the page', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  // The preview has two results; repeat them so the list is long, as in a real search.
  await page.route('**/studyhq-sources.js*', async (route) => {
    const body = await (await route.fetch()).text();
    const at = "st.results = SAMPLE.filter(function (s) { return !st.openOnly || s.access.free === true; });";
    expect(body).toContain(at);
    await route.fulfill({ contentType: 'text/javascript', body: body.replace(at, "st.results = Array.from({ length: 16 }, function (_, i) { return Object.assign({}, SAMPLE[i % 2], { doi: '10.1/' + i, title: 'Result ' + i }); });") });
  });
  await page.goto('studyhq.html?demo=1#/sources');
  await page.fill('#srcQ', 'confidence intervals');
  await page.click('.srx-go');
  await expect(page.locator('.srx-item')).toHaveCount(16);
  await page.locator('.srx-pick').nth(11).evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const before = await page.evaluate(() => new Promise<number>((done) => {   // wait until the page has come to rest
    let last = -1, still = 0; const look = () => { still = window.scrollY === last ? still + 1 : 0; last = window.scrollY; if (still > 10) done(last); else requestAnimationFrame(look); }; look();
  }));
  expect(before).toBeGreaterThan(400);
  const moves = page.evaluate(() => new Promise<number>((done) => { const y = window.scrollY; let far = 0; addEventListener('scroll', () => { far = Math.max(far, Math.abs(window.scrollY - y)); }); setTimeout(() => done(far), 1200); }));
  // A plain mouse click: locator.click() may scroll the page itself before it clicks.
  const box = (await page.locator('.srx-pick').nth(11).boundingBox())!;
  await page.mouse.click(box.x + 40, box.y + 20);
  await expect(page.locator('.srx-side h2')).toHaveText('Result 11');
  await expect(page.locator('.srx-side h2')).toBeInViewport();
  await expect(page.locator('.srx-side [data-act="src-add"]')).toBeInViewport({ ratio: 1 });
  expect(await moves).toBeLessThan(2);
});

test('In a narrow window the Add button never covers the title', async ({ page }) => {
  await page.goto('studyhq.html?demo=1#/sources');
  for (const width of [920, 1024, 1180, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.fill('#srcQ', 'confidence intervals');
    await page.click('.srx-go');
    await expect(page.locator('.srx-item')).toHaveCount(2);
    const bad = await page.locator('.srx-item').evaluateAll((items) => items.filter((i) => {
      const t = document.createRange(); t.selectNodeContents(i.querySelector('.srx-pick')!); const b = i.querySelector('.srx-add')!.getBoundingClientRect();
      const title = i.querySelector('b')!.getBoundingClientRect();
      return title.width < 190 || [...t.getClientRects()].some((r) => r.right > b.left + 1 && r.left < b.right && r.bottom > b.top + 1 && r.top < b.bottom);
    }).length);
    expect(bad, 'window ' + width).toBe(0);
  }
});

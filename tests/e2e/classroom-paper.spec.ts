// Shared paper: two people in one lesson (two tabs of one browser, which only works on localhost).
import { test, expect, Page } from '@playwright/test';

test.use({ launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--disable-features=WebRtcHideLocalIpsWithMdns'] } });
test.skip(({ browserName }) => browserName !== 'chromium');

async function join(page: Page, role: string, name: string, other: string) {
  await page.goto(`/classroom-next.html?test=e2e&role=${role}&name=${name}&other=${other}`);
  await page.locator('#joinb:enabled').click();
  await expect(page.locator('#lesson')).toBeVisible();
}
const count = (p: Page) => p.evaluate(() => (window as any).__us.doc.keys('i:').length);

test('both see the same drawing, and undo only takes back your own', async ({ context }) => {
  const errors: string[] = [];
  const tutor = await context.newPage(), student = await context.newPage();
  for (const p of [tutor, student]) p.on('pageerror', (e) => errors.push(e.message));
  await join(tutor, 'tutor', 'Elara', 'Alex');
  await join(student, 'student', 'Alex', 'Elara');
  await expect.poll(() => tutor.evaluate(() => (window as any).__us.room.paperOpen), { timeout: 20000 }).toBe(true);
  for (const p of [tutor, student]) {
    const b = (await p.locator('#cv').boundingBox())!;
    await p.mouse.move(b.x + 60, b.y + 60); await p.mouse.down(); await p.mouse.move(b.x + 160, b.y + 100, { steps: 5 }); await p.mouse.up();
  }
  await expect.poll(() => count(tutor)).toBe(2);
  await expect.poll(() => count(student)).toBe(2);
  await student.locator('[data-x=undo]').click();
  await expect.poll(() => count(tutor)).toBe(1);
  await expect(student.locator('[data-x=undo]')).toBeDisabled();
  expect(errors).toEqual([]);
});

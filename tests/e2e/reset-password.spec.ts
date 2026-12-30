// Reset password (30 Dec 2026). The login service is simulated: no email is sent and no password changes.
import { test, expect, type Page } from '@playwright/test';
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
const JWT = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: 'u1', exp: 4102444800, role: 'authenticated' })}.x`;
const LINK = `#access_token=${JWT}&refresh_token=r&expires_in=3600&expires_at=4102444800&token_type=bearer&type=recovery`;
async function open(page: Page, tail = '') {
  const sent: any[] = [], state = { fail: '' };
  await page.addInitScript(() => localStorage.setItem('us_analytics_consent', 'no'));
  await page.route(/posthog|sentry\.io/, (r) => r.abort());
  await page.route(/supabase\.co\//, (r) => {
    const q = r.request(), name = new URL(q.url()).pathname.split('/').pop()!, cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: cors });
    if (q.method() !== 'GET' && name !== 'logout') { sent.push([name, q.postDataJSON()]); if (state.fail) return r.fulfill({ status: 422, headers: cors, json: { message: state.fail, msg: state.fail } }); }
    return r.fulfill({ headers: cors, json: name === 'user' ? { id: 'u1', email: 'lena@example.com' } : {} });
  });
  await page.goto('reset-password.html' + tail); return { sent, state };
}
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
const save = (page: Page) => page.getByRole('button', { name: 'Save new password' }).click();

test('a good link: the rules tick off, mistakes are explained, and the password is saved', async ({ page }) => {
  const { sent } = await open(page, LINK); await expect(page.getByRole('heading', { name: 'Set a new password' })).toBeVisible(); await fits(page);
  const one = page.getByLabel('New password', { exact: true }), two = page.getByLabel('Repeat new password');
  await one.fill('short1A'); await expect(page.locator('.rules .ok')).toHaveCount(2); await save(page); await expect(page.locator('#resetErr')).toHaveText('Password must be at least 10 characters.'); await expect(one).toBeFocused();
  await one.fill('Longer-pass-2027'); await expect(page.locator('.rules .ok')).toHaveCount(4); await two.fill('other'); await save(page); await expect(page.locator('#resetErr')).toHaveText('The two passwords do not match.'); await expect(two).toBeFocused(); expect(sent).toEqual([]);
  await page.getByRole('button', { name: 'Show password' }).first().click(); await expect(one).toHaveAttribute('type', 'text'); await expect(page.getByRole('button', { name: 'Hide password' })).toBeVisible();
  await two.fill('Longer-pass-2027'); await save(page); await expect(page.getByRole('heading', { name: 'Your password is updated' })).toBeVisible(); await expect(page.locator('#done a')).toHaveAttribute('href', 'signin.html'); await fits(page);
  expect(sent).toHaveLength(1); expect(sent[0][1].password).toBe('Longer-pass-2027');
});

test('a refused password shows the reason and keeps the form', async ({ page }) => {
  const { state } = await open(page, LINK); state.fail = 'New password should be different from the old password.';
  await page.locator('#pw1').fill('Longer-pass-2027'); await page.locator('#pw2').fill('Longer-pass-2027'); await save(page); await expect(page.locator('#resetErr')).toHaveText(state.fail); await expect(page.locator('#pw1')).toHaveValue('Longer-pass-2027');
});

test('an expired link: a new one can be sent', async ({ page }) => {
  const { sent } = await open(page, '#error=access_denied&error_description=Email+link+is+invalid+or+has+expired'); await expect(page.getByRole('heading', { name: 'This link has expired' })).toBeVisible(); await fits(page);
  await page.getByRole('button', { name: 'Send me a new reset link' }).click(); await expect(page.locator('#requestErr')).toHaveText('Please enter your email address.');
  await page.getByLabel('Email address').fill('lena@example.com'); await page.keyboard.press('Enter'); await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible(); await expect(page.locator('#sentTo')).toHaveText('lena@example.com'); await fits(page);
  expect(sent[0][0]).toBe('recover'); await page.getByRole('button', { name: 'Use another email or try again' }).click(); await expect(page.getByRole('heading', { name: 'Get a new link' })).toBeVisible();
});

test('opened without a link: says so instead of staying blank', async ({ page }) => {
  await open(page); await expect(page.locator('#checking')).toBeVisible(); await expect(page.getByRole('heading', { name: 'Link not valid' })).toBeVisible(); await expect(page.locator('#reset')).toBeHidden();
});

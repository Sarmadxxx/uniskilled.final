// The student's own profile (29 Dec 2026). The database, storage and login are simulated.
import { test, expect, type Page } from '@playwright/test';
const ME = '00000000-0000-4000-8000-000000000001';
const USER = { full_name: 'Lena Maria Vogt', avatar_url: null }, STUDIES = { university: 'TU Berlin', degree: 'BSc Computer Science', year_of_study: 2, subjects: ['Statistics II', 'A <b>course</b>'] };

async function open(page: Page, o: { studies?: any; failLoad?: boolean; failSave?: boolean } = {}) {
  const sent: any[] = []; const state = { ...o };
  await page.addInitScript((id) => { localStorage.setItem('sb-orghkbbohnabcietidiv-auth-token', JSON.stringify({ access_token: 'test', refresh_token: 'r', token_type: 'bearer', expires_in: 99999999, expires_at: 4102444800, user: { id, email: 'lena@example.com', user_metadata: { role: 'student', full_name: 'Lena Maria Vogt' } } })); localStorage.setItem('us_analytics_consent', 'no'); }, ME);
  await page.route(/posthog|sentry\.io/, (r) => r.abort());
  await page.route(/supabase\.co\//, (r) => {
    const q = r.request(), path = new URL(q.url()).pathname, name = path.split('/').pop()!, m = q.method(), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (m === 'OPTIONS') return r.fulfill({ status: 200, headers: cors });
    if (path.includes('/storage/')) { sent.push(['photo', name]); return r.fulfill({ headers: cors, json: { Key: 'x', path: name } }); }
    if (name === 'user') { if (m === 'PUT') sent.push(['login', q.postDataJSON().data]); return r.fulfill({ headers: cors, json: { id: ME, email: 'lena@example.com' } }); }
    if (name === 'users' && m === 'GET') return state.failLoad ? r.fulfill({ status: 500, headers: cors, json: { message: 'x' } }) : r.fulfill({ headers: cors, json: [USER] });
    if (name === 'student_profiles' && m === 'GET') return r.fulfill({ headers: cors, json: o.studies === null ? [] : [o.studies || STUDIES] });
    if (name === 'users' || name === 'student_profiles') { sent.push([name, q.postDataJSON()]); return state.failSave ? r.fulfill({ status: 500, headers: cors, json: { message: 'x' } }) : r.fulfill({ status: 204, headers: cors, body: '' }); }
    return r.fulfill({ headers: cors, json: [] });
  });
  await page.goto('student-profile.html');
  return { sent, state };
}
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
const save = (page: Page) => page.getByRole('button', { name: 'Save changes' }).click();

test('shows what is saved and what tutors see, and saves only the fields on the page', async ({ page }) => {
  const { sent } = await open(page);
  await expect(page.getByLabel('First name')).toHaveValue('Lena'); await expect(page.getByLabel('Last name')).toHaveValue('Maria Vogt'); await expect(page.getByLabel('Year of study')).toHaveValue('2'); await expect(page.locator('#email')).toHaveText('lena@example.com');
  await expect(page.locator('#subjects li').nth(1)).toContainText('A <b>course</b>'); await expect(page.locator('#subjects a').first()).toHaveAttribute('href', 'find-tutors.html?q=Statistics%20II'); await fits(page);
  await page.getByLabel('Last name').fill('Vogt'); await expect(page.locator('#seenName')).toHaveText('Lena Vogt'); await expect(page.locator('#state')).toHaveText('You have unsaved changes');
  await page.getByLabel('Year of study').selectOption('5'); await page.getByLabel('Add a subject').fill('Algebra'); await page.keyboard.press('Enter'); await page.getByRole('button', { name: 'Remove Statistics II' }).click();
  await save(page); await expect(page.locator('#state')).toHaveText('Saved'); await fits(page);
  expect(sent).toEqual([['users', { full_name: 'Lena Vogt' }], ['student_profiles', { user_id: ME, university: 'TU Berlin', degree: 'BSc Computer Science', year_of_study: 5, subjects: ['A <b>course</b>', 'Algebra'] }], ['login', { full_name: 'Lena Vogt' }]]);
});

test('a subject typed but not added is saved too, and never twice', async ({ page }) => {
  const { sent } = await open(page); await page.getByLabel('Add a subject').fill('statistics ii'); await page.getByRole('button', { name: 'Add', exact: true }).click(); await expect(page.locator('#subjects li')).toHaveCount(2);
  await page.getByLabel('Add a subject').fill('Physics'); await save(page); await expect(page.locator('#state')).toHaveText('Saved'); expect(sent[1][1].subjects).toContain('Physics');
});

test('a new student gets an empty form and can fill it', async ({ page }) => {
  const { sent } = await open(page, { studies: null }); await expect(page.getByLabel('University', { exact: true })).toHaveValue(''); await expect(page.locator('#subjects')).toBeHidden(); await fits(page);
  await page.getByLabel('University', { exact: true }).fill('HU Berlin'); await save(page); await expect(page.locator('#state')).toHaveText('Saved'); expect(sent[1][1]).toMatchObject({ university: 'HU Berlin', year_of_study: null, subjects: null });
});

test('the name is needed, and a failed save says so and keeps what was typed', async ({ page }) => {
  const { sent, state } = await open(page, { failSave: true }); await page.getByLabel('First name').fill(''); await save(page); await expect(page.locator('#state')).toHaveText('Please enter your first name.'); await expect(page.getByLabel('First name')).toBeFocused(); expect(sent).toEqual([]);
  await page.getByLabel('First name').fill('Leni'); await save(page); await expect(page.locator('#state')).toContainText("couldn't be saved"); await expect(page.getByLabel('First name')).toHaveValue('Leni');
  state.failSave = false; await save(page); await expect(page.locator('#state')).toHaveText('Saved');
});

test('if loading fails there is no empty form to save over the old details', async ({ page }) => {
  const { state } = await open(page, { failLoad: true }); await expect(page.locator('#loadText')).toContainText("couldn't be loaded"); await expect(page.locator('#form')).toBeHidden();
  state.failLoad = false; await page.getByRole('button', { name: 'Try again' }).click(); await expect(page.getByLabel('First name')).toHaveValue('Lena');
});

test('a photo is checked, uploaded and saved at once', async ({ page }) => {
  const { sent } = await open(page); await expect(page.getByLabel('First name')).toHaveValue('Lena');
  await page.locator('#photo').setInputFiles({ name: 'a.gif', mimeType: 'image/gif', buffer: Buffer.from('x') }); await expect(page.locator('#photoNote')).toContainText('JPG, PNG or WebP picture'); expect(sent).toEqual([]);
  await page.locator('#photo').setInputFiles({ name: 'me.PNG', mimeType: 'image/png', buffer: Buffer.from('x') }); await expect(page.locator('#photoNote')).toHaveText('Photo saved');
  expect(sent[0]).toEqual(['photo', 'student-avatar.png']); expect(sent[1][1].avatar_url).toMatch(/student-avatar\.png\?v=\d+$/);
});

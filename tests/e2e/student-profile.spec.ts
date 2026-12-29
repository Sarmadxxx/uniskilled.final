// The student's own profile (29 Dec 2026). The database, storage and login are simulated.
import { test, expect, type Page } from '@playwright/test';
const ME = '00000000-0000-4000-8000-000000000001';
const USER = { full_name: 'Lena Maria Vogt', avatar_url: null, created_at: '2026-09-14T10:00:00Z' }, STUDIES = { university: 'TU Berlin', degree: 'BSc Computer Science', year_of_study: 2, bio: 'I want to pass in spring.', subjects: ['Statistics II', 'A <b>course</b>'] };

async function open(page: Page, o: { studies?: any; failLoad?: boolean; failSave?: boolean; next?: any } = {}) {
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
    if (name === 'user_languages') return r.fulfill({ headers: cors, json: [{ lang: 'de', level: 'native' }] });
    if (name === 'set_my_languages') { sent.push([name, q.postDataJSON()]); return r.fulfill({ headers: cors, json: null }); }
    if (name === 'sessions') return r.fulfill({ headers: cors, json: q.url().includes('completed') ? [{ id: 1 }, { id: 2 }] : o.next ? [o.next] : [] });
    if (name === 'users' || name === 'student_profiles') { sent.push([name, q.postDataJSON()]); return state.failSave ? r.fulfill({ status: 500, headers: cors, json: { message: 'x' } }) : r.fulfill({ status: 204, headers: cors, body: '' }); }
    return r.fulfill({ headers: cors, json: [] });
  });
  await page.goto('student-profile.html');
  return { sent, state };
}
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
const save = (page: Page) => page.getByRole('button', { name: 'Save changes' }).click();
const edit = (page: Page) => page.getByRole('button', { name: 'Edit profile' }).click();
const dlg = (page: Page) => page.getByRole('dialog', { name: 'Edit profile' });

test('shows the student their own details, real numbers and who can see them', async ({ page }) => {
  await open(page); await expect(page.getByRole('heading', { level: 1 })).toHaveText('Lena Maria Vogt'); await expect(page.locator('#doneN')).toHaveText('2'); await expect(page.locator('#since')).toHaveText(/Sept? 2026/);
  await expect(page.locator('#aboutText')).toHaveText('I want to pass in spring.'); await expect(page.locator('#studies')).toContainText(/TU Berlin\s*BSc Computer Science\s*2nd year/); await expect(page.locator('#langList')).toContainText('German'); await expect(page.locator('#email')).toHaveText('lena@example.com');
  await expect(page.locator('#subjects li').nth(1)).toContainText('A <b>course</b>'); await expect(page.locator('#subjects a').first()).toHaveAttribute('href', 'find-tutors.html?q=Statistics%20II');
  await expect(page.locator('.side')).toContainText('Only you can open this page.'); await expect(page.locator('#nextGo')).toHaveAttribute('href', 'find-tutors.html'); await fits(page);
});

test('the next booked lesson is shown', async ({ page }) => {
  await open(page, { next: { subject: 'Algebra', tutor_name: 'Mira', starts_at: '2030-01-07T14:00:00Z' } }); await expect(page.locator('#nextTitle')).toHaveText('Algebra'); await expect(page.locator('#nextText')).toContainText('Monday 7 January'); await expect(page.locator('#nextGo')).toHaveAttribute('href', 'studyhq.html#/sessions');
});

test('editing saves only what is on the page and shows it at once', async ({ page }) => {
  const { sent } = await open(page); await edit(page); await expect(page.getByLabel('First name')).toBeFocused(); await expect(page.getByLabel('Last name')).toHaveValue('Maria Vogt'); await fits(page);
  await page.getByLabel('Last name').fill('Vogt'); await page.getByLabel('Year of study').selectOption('5'); await page.getByLabel('Subjects I need help with').fill('Algebra'); await page.keyboard.press('Enter'); await page.getByRole('button', { name: 'Remove Statistics II' }).click();
  await save(page); await expect(dlg(page)).toBeHidden(); await expect(page.locator('#toast')).toHaveText('Profile saved'); await expect(page.getByRole('heading', { level: 1 })).toHaveText('Lena Vogt'); await expect(page.locator('#studies')).toContainText('5th year or later');
  expect(sent).toEqual([['users', { full_name: 'Lena Vogt' }], ['student_profiles', { user_id: ME, bio: 'I want to pass in spring.', university: 'TU Berlin', degree: 'BSc Computer Science', year_of_study: 5, subjects: ['A <b>course</b>', 'Algebra'] }], ['login', { full_name: 'Lena Vogt' }]]);
});

test('languages are saved only when changed', async ({ page }) => {
  const { sent } = await open(page); await page.getByRole('button', { name: 'Edit languages' }).click(); await page.getByLabel('Add a language').selectOption('en'); await save(page); await expect(page.locator('#langList')).toContainText('English');
  expect(sent.map((x) => x[0])).toEqual(['users', 'student_profiles', 'set_my_languages']);
});

test('a subject typed but not added is saved too, and never twice', async ({ page }) => {
  const { sent } = await open(page); await page.getByRole('button', { name: 'Edit subjects' }).click(); await expect(page.locator('#newSubject')).toBeFocused();
  await page.locator('#newSubject').fill('statistics ii'); await page.getByRole('button', { name: 'Add', exact: true }).click(); await expect(page.locator('#chips li')).toHaveCount(2);
  await page.locator('#newSubject').fill('Physics'); await save(page); await expect(page.locator('#subjects li')).toHaveCount(3); expect(sent[1][1].subjects).toContain('Physics');
});

test('closing with changes asks first, then discards them', async ({ page }) => {
  const { sent } = await open(page); await edit(page); await page.getByLabel('First name').fill('Other'); await page.keyboard.press('Escape'); await expect(page.locator('#state')).toContainText("aren't saved"); await expect(dlg(page)).toBeVisible();
  await page.getByRole('button', { name: 'Cancel' }).click(); await expect(dlg(page)).toBeHidden(); expect(sent).toEqual([]); await edit(page); await expect(page.getByLabel('First name')).toHaveValue('Lena');
});

test('a new student sees what to add', async ({ page }) => {
  const { sent } = await open(page, { studies: null }); await expect(page.locator('#noSubjects')).toBeVisible(); await expect(page.locator('#studies')).toContainText('Add your university'); await fits(page);
  await page.getByRole('button', { name: 'Edit my studies' }).click(); await page.locator('#uni').fill('HU Berlin'); await save(page); await expect(page.locator('#studies')).toContainText('HU Berlin'); expect(sent[1][1]).toMatchObject({ university: 'HU Berlin', year_of_study: null, subjects: null, bio: null });
});

test('the name is needed, and a failed save says so and keeps what was typed', async ({ page }) => {
  const { sent, state } = await open(page, { failSave: true }); await edit(page); await page.getByLabel('First name').fill(''); await save(page); await expect(page.locator('#state')).toHaveText('Please enter your first name.'); await expect(page.getByLabel('First name')).toBeFocused(); expect(sent).toEqual([]);
  await page.getByLabel('First name').fill('Leni'); await save(page); await expect(page.locator('#state')).toContainText("couldn't be saved"); await expect(page.getByLabel('First name')).toHaveValue('Leni'); await expect(dlg(page)).toBeVisible();
  state.failSave = false; await save(page); await expect(page.getByRole('heading', { level: 1 })).toHaveText('Leni Maria Vogt');
});

test('if loading fails there is nothing to save over the old details', async ({ page }) => {
  const { state } = await open(page, { failLoad: true }); await expect(page.locator('#loadText')).toContainText("couldn't be loaded"); await expect(page.locator('#page')).toBeHidden();
  state.failLoad = false; await page.getByRole('button', { name: 'Try again' }).click(); await expect(page.getByRole('heading', { level: 1 })).toHaveText('Lena Maria Vogt');
});

test('a photo is checked, uploaded and saved at once', async ({ page }) => {
  const { sent } = await open(page); await expect(page.getByRole('button', { name: 'Change photo' })).toBeVisible();
  await page.locator('#photo').setInputFiles({ name: 'a.gif', mimeType: 'image/gif', buffer: Buffer.from('x') }); await expect(page.locator('#photoNote')).toContainText('JPG, PNG or WebP picture'); expect(sent).toEqual([]);
  await page.locator('#photo').setInputFiles({ name: 'me.PNG', mimeType: 'image/png', buffer: Buffer.from('x') }); await expect(page.locator('#toast')).toHaveText('Photo saved');
  expect(sent[0]).toEqual(['photo', 'student-avatar.png']); expect(sent[1][1].avatar_url).toMatch(/student-avatar\.png\?v=\d+$/);
});

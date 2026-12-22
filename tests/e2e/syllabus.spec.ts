import { test, expect, Page } from '@playwright/test';

// The syllabus on the Study Campus home page, with a stand-in for the database (its own rules are tested
// in tests/db/studyhq-local/syllabus_tests.sql). Real PDF and Word files are read by the page itself.
const KEY = 'sb-orghkbbohnabcietidiv-auth-token', UID = '00000000-0000-4000-8000-0000000000aa';
type Row = Record<string, any>;
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const ck = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

async function student(page: Page, o: { university?: string; courses?: string[]; library?: Row[]; first?: { label: string; uni: string } } = {}) {
  const exp = Math.floor(Date.now() / 1000) + 3600, user = { id: UID, aud: 'authenticated', role: 'authenticated', email: 's@example.com', user_metadata: { full_name: 'Mira Koch', role: 'student' }, app_metadata: {} };
  const db = { university: o.university ?? '', courses: (o.courses ?? []).map((name, i) => ({ id: `c${i}`, name, course_key: ck(name), exam_date: null, archived: false })) as Row[], mine: [] as Row[], items: [] as Row[], calls: [] as [string, any][] };
  await page.addInitScript(([k, s, f]) => { localStorage.setItem(k as string, s as string); if (f && !sessionStorage.getItem('once')) { localStorage.setItem('usk_first_course', f as string); sessionStorage.setItem('once', '1'); } },
    [KEY, JSON.stringify({ access_token: `${b64({ alg: 'HS256' })}.${b64({ sub: UID, exp })}.x`, refresh_token: 'x', token_type: 'bearer', expires_in: 3600, expires_at: exp, user }), o.first ? JSON.stringify({ ...o.first, at: Date.now() }) : '']);
  await page.route(/supabase\.co/, async (r) => {
    const q = r.request(), u = new URL(q.url()), t = u.pathname.split('/').pop()!, m = q.method(), one = (q.headers()['accept'] || '').includes('vnd.pgrst.object');
    const body = ['POST', 'PATCH'].includes(m) ? (() => { try { return q.postDataJSON(); } catch { return {}; } })() : null;
    if (body) db.calls.push([t, body]);
    if (t === 'user') return r.fulfill({ json: user });
    if (t === 'syllabus_find') return r.fulfill({ json: db.university ? (o.library ?? []).filter((s) => s.uni === db.university && s.keys.some((k: string) => body.p_keys.includes(k))) : [] });
    if (t === 'syllabus_share') return r.fulfill({ json: 'shared-1' });
    if (t === 'study_syllabi') { if (m === 'POST') { const x = { id: `y${db.mine.length}`, shared_id: null, ...body, course_key: ck(body.course_label) }; db.mine = db.mine.filter((y) => y.course_key !== x.course_key).concat(x); return r.fulfill({ json: x }); } if (m === 'DELETE') { db.mine = []; return r.fulfill({ status: 204 }); } return r.fulfill({ json: db.mine }); }
    if (t === 'study_courses') { if (m === 'POST') { const x = { id: `c${db.courses.length}`, exam_date: null, archived: false, ...body, course_key: ck(body.name) }; db.courses.push(x); return r.fulfill({ json: x }); } if (m === 'PATCH') return r.fulfill({ status: 204 }); return r.fulfill({ json: db.courses }); }
    if (t === 'student_profiles') { if (m === 'POST') { db.university = body.university; return r.fulfill({ status: 201 }); } return r.fulfill({ json: db.university ? [{ university: db.university }] : [] }); }
    if (t === 'study_items') { if (m === 'POST') { const x = { id: `i${db.items.length}`, status: 'todo', ...body }; db.items.push(x); return r.fulfill({ json: x }); } return r.fulfill({ json: db.items }); }
    return r.fulfill({ json: one ? null : [] });
  });
  return db;
}
const day = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const shared = () => ({ id: 'lib1', uni: 'TU Berlin', label: 'STAT 201 Statistics II', keys: ['stat201statisticsii', 'stat201', 'statisticsii'], semester: 'Winter 2026/27', starts: day(-14), origin: 'student',
  weeks: ['Sampling', 'Intervals', 'Hypothesis tests', 'Regression', 'Review'].map((title, i) => ({ n: i + 1, title })), dates: [{ title: 'Midterm', date: day(5), kind: 'exam', weight: 40 }] });

test('new student: sign-up course and university bring the syllabus to the home page by themselves', async ({ page }) => {
  const db = await student(page, { library: [shared()], first: { label: 'STAT 201', uni: 'TU Berlin' } });
  await page.goto('studyhq.html');
  const card = page.locator('.quad-syl');
  await expect(card).toContainText('Week 3 of 5');
  await expect(card.locator('[aria-current]')).toContainText('Hypothesis tests');
  await expect(card).toContainText('Midterm');
  expect(db.university).toBe('TU Berlin');
  await card.getByRole('button', { name: 'Full syllabus' }).click();
  await expect(page.locator('.syl-d')).toContainText('Added by a student on your course');
  await page.getByRole('button', { name: 'Add 1 date to my deadlines' }).click();
  await expect(page.getByRole('button', { name: /to my deadlines/ })).toHaveCount(0);
  expect(db.items[0]).toMatchObject({ kind: 'assignment', title: 'Midterm', course_label: 'STAT 201', weight_pct: 40 });
});

test('not in the library: a PDF is read on the device, checked, saved and shared', async ({ page }) => {
  const db = await student(page, { university: 'Qatar University', courses: ['POL 210 Democratic Theories'], library: [shared()] });
  await page.goto('studyhq.html');
  await expect(page.locator('.quad-syl')).toContainText('Nobody at Qatar University has added this one yet');
  await page.getByRole('button', { name: 'Add syllabus' }).click();
  await page.locator('.syl-drop input').setInputFiles('tests/e2e/files/syllabus.pdf');
  await expect(page.locator('.syl-d h2')).toContainText('Check POL 210');
  const topics = await page.locator('#sylW .t').evaluateAll((x) => x.map((i) => (i as HTMLInputElement).value));
  expect(topics.slice(0, 2)).toEqual(['What is democracy?', 'Schumpeter and competition']); expect(topics).toHaveLength(8);
  expect(topics[2]).toBe('Participation and its critics: from Rousseau to the present day');   // wrapped inside its table cell
  await expect(page.locator('#sylStart')).toHaveValue('2026-10-05');
  expect(await page.locator('#sylD li').evaluateAll((l) => l.map((x) => (x.querySelector('.d') as HTMLInputElement).value + ' ' + (x.querySelector('.p') as HTMLInputElement).value))).toEqual(['2026-11-09 30', '2027-01-11 20', '2027-02-03 50']);
  await page.getByRole('button', { name: 'Save and share with my course' }).click();
  await expect(page.locator('.syl-d')).toContainText('Week by week');
  expect(db.calls.find((c) => c[0] === 'syllabus_share')![1].p_keys).toEqual(['POL 210 Democratic Theories', 'POL 210', 'Democratic Theories']);
  expect(JSON.stringify(db.calls)).not.toContain('555 0100');   // nothing but topics and dates leaves the device
});

test('a Word file works too, and stays private unless shared', async ({ page }) => {
  const db = await student(page, { university: 'TU Berlin', courses: ['BIO 101'] });
  await page.goto('studyhq.html');
  await page.getByRole('button', { name: 'Add syllabus' }).click();
  await page.locator('.syl-drop input').setInputFiles('tests/e2e/files/syllabus.docx');
  await expect(page.locator('#sylW .t').first()).toHaveValue('Die Zelle');
  await expect(page.locator('#sylW li')).toHaveCount(4);
  await page.getByRole('button', { name: 'Save only for me' }).click();
  await expect(page.locator('.syl-dates')).toContainText('Klausur');
  expect(db.calls.some((c) => c[0] === 'syllabus_share')).toBe(false);
});

test('without a university the home page asks once, then looks', async ({ page }) => {
  await student(page, { courses: ['STAT 201'], library: [shared()] });
  await page.goto('studyhq.html');
  await page.getByLabel('Your university').fill('TU Berlin');
  await page.getByRole('button', { name: 'Find it' }).click();
  await expect(page.locator('.quad-syl')).toContainText('Hypothesis tests');
});

test('one switch for light and dark, remembered', async ({ page }) => {
  await student(page, {});
  await page.goto('studyhq.html');
  const sw = page.getByRole('switch', { name: 'Dark mode' });
  await expect(page.locator('.quad')).not.toHaveClass(/night/);
  await sw.click();
  await expect(page.locator('.quad')).toHaveClass(/night/);
  await expect(page.getByRole('button', { name: 'Evening' })).toHaveCount(0);
  await page.reload();
  await expect(sw).toBeChecked();
});

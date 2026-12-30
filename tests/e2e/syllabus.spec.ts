import { test, expect, Page } from '@playwright/test';

// The syllabus on the Study Campus home page, with a stand-in for the database (its own rules are tested
// in tests/db/studyhq-local/syllabus_tests.sql). Real PDF and Word files are read by the page itself.
const KEY = 'sb-orghkbbohnabcietidiv-auth-token', UID = '00000000-0000-4000-8000-0000000000aa';
type Row = Record<string, any>;
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const ck = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

async function student(page: Page, o: { university?: string; courses?: string[]; library?: Row[]; suggest?: string[]; first?: { label: string; uni: string } } = {}) {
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
    if (t === 'syllabus_suggest') return r.fulfill({ json: (o.suggest ?? []).filter((l) => l.toLowerCase().includes(body.p_q.toLowerCase())).map((label) => ({ label })) });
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

// One click on the home page opens the file window; no dialog in between.
async function pick(page: Page, file: string) {
  const [win] = await Promise.all([page.waitForEvent('filechooser'), page.locator('.quad-syl .syl-up').click()]);
  await win.setFiles(`tests/e2e/files/${file}`);
}
const topicList = () => ({ id: 'off1', uni: 'Qatar University', label: 'CMPS 303 Data Structures', keys: ['cmps303datastructures', 'cmps303', 'datastructures'], semester: null, starts: null, origin: 'official', source_url: 'https://mybanner.qu.edu.qa/x',
  weeks: ['Linked lists', 'Stacks', 'Trees'].map((title, i) => ({ n: i + 1, title })), dates: [] });

test('new student: sign-up course and university bring the syllabus to the home page by themselves', async ({ page }) => {
  const db = await student(page, { library: [shared()], first: { label: 'STAT 201', uni: 'TU Berlin' } });
  await page.goto('studyhq.html#/overview');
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
  await page.goto('studyhq.html#/overview');
  await expect(page.locator('.quad-syl')).toContainText('Nobody at Qatar University has added this one yet');
  await pick(page, 'syllabus.pdf');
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
  await page.goto('studyhq.html#/overview');
  await pick(page, 'syllabus.docx');
  await expect(page.locator('#sylW .t').first()).toHaveValue('Die Zelle');
  await expect(page.locator('#sylW li')).toHaveCount(4);
  await page.getByRole('button', { name: 'Save only for me' }).click();
  await expect(page.locator('.syl-dates')).toContainText('Klausur');
  expect(db.calls.some((c) => c[0] === 'syllabus_share')).toBe(false);
});

test('without a university the home page asks once, then looks', async ({ page }) => {
  await student(page, { courses: ['STAT 201'], library: [shared()] });
  await page.goto('studyhq.html#/overview');
  await page.getByLabel('Your university').fill('TU Berlin');
  await page.getByRole('button', { name: 'Find it' }).click();
  await expect(page.locator('.quad-syl')).toContainText('Hypothesis tests');
});

test('topics from the university show at once, and a classmate’s week plan replaces them', async ({ page }) => {
  const library: Row[] = [topicList()];
  await student(page, { university: 'Qatar University', courses: ['BIO 101', 'CMPS 303'], library });
  await page.goto('studyhq.html#/overview');
  const card = page.locator('.quad-syl');
  await expect(card).toContainText('Linked lists');
  await expect(card.locator('select')).toHaveValue('cmps303');   // the menu names the course that is shown
  await expect(card).not.toContainText(/week \d/i);
  await expect(card.getByRole('link', { name: 'course description' })).toHaveAttribute('href', 'https://mybanner.qu.edu.qa/x');
  await expect(card.locator('.syl-up')).toBeVisible();
  library.push({ ...shared(), uni: 'Qatar University', keys: ['cmps303'] });
  await page.reload();
  await expect(card).toContainText('Week 3 of 5');
  await expect(card).not.toContainText('Linked lists');
});

test('a file can be dropped on the card; a wrong file says what to do', async ({ page }) => {
  await student(page, { university: 'TU Berlin', courses: ['BIO 101'] });
  await page.goto('studyhq.html#/overview');
  const drop = (name: string, text: string) => page.evaluate(([n, t]) => { const d = new DataTransfer(); d.items.add(new File([t], n)); document.querySelector('.quad-syl')!.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: d })); }, [name, text]);
  await expect(page.locator('.syl-up')).toBeVisible();
  await drop('photo.jpg', 'x');
  await expect(page.locator('.syl-err')).toContainText('PDF or Word');
  await page.getByRole('button', { name: 'Close' }).click();
  await drop('plan.txt', 'Week 1: The cell\nWeek 2: Membranes and transport\nWeek 3: Enzymes and energy');
  await expect(page.locator('#sylW li')).toHaveCount(3);
});

const MATH = ['MATH 101 Calculus I', 'MATH 102 Calculus II'];
const calculus = () => ({ ...topicList(), id: 'off2', label: MATH[0], keys: ['math101calculusi', 'math101', 'calculusi'], weeks: ['Limits', 'Continuity', 'Integration'].map((title, i) => ({ n: i + 1, title })) });

test('a course name that is too general: the home page asks which one is meant', async ({ page }) => {
  const db = await student(page, { university: 'Qatar University', courses: ['Math'], library: [calculus()], suggest: MATH });
  await page.goto('studyhq.html#/overview');
  await expect(page.locator('.syl-is button')).toHaveText(MATH);
  await page.getByRole('button', { name: MATH[0] }).click();
  await expect(page.locator('.quad-syl')).toContainText('Limits');
  await expect(page.locator('.quad-syl')).toContainText(MATH[0]);
  expect(db.mine[0]).toMatchObject({ course_label: 'Math', found_as: MATH[0], origin: 'official' });
});

test('adding a course suggests the university’s courses, by keyboard too', async ({ page }) => {
  const db = await student(page, { university: 'Qatar University', library: [calculus()], suggest: MATH });
  await page.goto('studyhq.html#/overview');
  await page.locator('.quad-syl [data-act="add-course"]').click();
  const box = page.locator('#fCourseNew');
  await box.fill('calc');
  await expect(page.getByRole('option')).toHaveCount(2);
  await box.press('ArrowDown'); await box.press('Enter');
  await expect(box).toHaveValue(MATH[0]);
  await expect(page.getByRole('listbox')).toBeHidden();
  await box.press('Enter');
  await expect.poll(() => db.courses[0]?.name).toBe(MATH[0]);
  await expect.poll(() => db.mine[0]?.origin).toBe('official');
});

test('sign-up suggests courses of the university that was typed', async ({ page }) => {
  await page.route(/supabase\.co/, (r) => {
    const u = r.request().url();
    if (u.includes('/verify')) return r.fulfill({ json: { access_token: 'a.b.c', token_type: 'bearer', expires_in: 3600, refresh_token: 'r', user: { id: 'u1', email: 'mona@gmail.com', created_at: new Date().toISOString(), user_metadata: {} } } });
    return r.fulfill({ json: u.includes('syllabus_suggest') ? (r.request().postDataJSON().p_uni === 'Qatar University' ? MATH.map((label) => ({ label })) : []) : r.request().method() === 'GET' ? [] : {} });
  });
  await page.goto('onboarding.html');
  await page.locator('#email').fill('mona@gmail.com');
  await page.locator('#bEmail').click();
  await page.locator('#code').fill('123456');
  await page.locator('#sUniIn').fill('Qatar University');
  await page.locator('#course').fill('math');
  await page.getByRole('option', { name: /Calculus II/ }).click();
  await expect(page.locator('#course')).toHaveValue('MATH 102 Calculus II');
});

test('one switch for light and dark, remembered', async ({ page }) => {
  await student(page, {});
  await page.goto('studyhq.html#/overview');
  const sw = page.getByRole('switch', { name: 'Dark mode' });
  await expect(page.locator('.quad')).not.toHaveClass(/night/);
  await sw.click();
  await expect(page.locator('.quad')).toHaveClass(/night/);
  await expect(page.getByRole('button', { name: 'Evening' })).toHaveCount(0);
  await page.reload();
  await expect(sw).toBeChecked();
});

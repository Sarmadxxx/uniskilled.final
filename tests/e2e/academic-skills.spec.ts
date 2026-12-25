// Study Campus: Academic Skills (academic-skills.html), on the sample campus (?demo=1), signed out, and once with a
// pretend login whose database calls are answered here. Nothing reaches the real database.
import { test, expect, type Page } from '@playwright/test';

let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', (e) => { if (!/ResizeObserver loop/i.test(e.message)) errors.push(e.message); });
  await page.addInitScript(() => { try { localStorage.setItem('us_analytics_consent', 'no'); } catch (e) { /* storage off */ } });
  await page.route(/posthog\.com|sentry\.io/, (route) => route.abort());
});
test.afterEach(() => { expect(errors).toEqual([]); });
const open = async (page: Page, at = '#/home') => { await page.goto('academic-skills.html?demo=1' + at); await expect(page.locator('#sheet h1')).toBeVisible(); };
const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);

test('Signed out: sent to sign in, and back to the same page afterwards', async ({ page }) => {
  await page.goto('academic-skills.html#/course/ai');
  await page.waitForURL(/signin/);
  expect(decodeURIComponent(page.url())).toContain('redirect=academic-skills#/course/ai');
});

test('Every page opens, fits the screen and has a back button', async ({ page }) => {
  test.setTimeout(120_000);   // 17 page loads: about 41 s on GitHub's machine, too close to the usual 45 s
  await open(page);
  for (const at of ['home', 'tech', 'lang', 'skills', 'find', 'labs', 'free', 'paths', 'path/cyber', 'mine', 'practice', 'course/ai', 'course/cs50', 'course/hfllm', 'course/de', 'lesson/ai/2', 'lesson/web/0', 'lesson/hfllm/95', 'lesson/ai/19', 'lesson/sec/6', 'lesson/git/6', 'nonsense']) {
    await page.goto('academic-skills.html?demo=1#/' + at);
    await expect(page.locator('#sheet h1')).toBeVisible();
    await expect(page.locator('.bbk')).toContainText('Back to');
    await noOverflow(page);
  }
});

test('Shelf and list, a lesson, its quiz, and back to the same place', async ({ page }) => {
  await open(page, '#/tech');
  await expect(page.locator('.blist li')).toHaveCount(22);                   // the list is the default
  await page.locator('[data-v=shelf]').click();
  await page.locator('[data-do=next]').click();
  await expect(page.locator('#cnt3')).toHaveText('2 of 22');
  await page.locator('[data-v=list]').click();
  await page.locator('.blist .bt a', { hasText: 'AI for Beginners' }).first().click();
  await page.locator('[data-do=enroll]').click();
  await expect(page.locator('#txt p').nth(2)).toBeVisible();
  await page.locator('#qq0 .opt').first().click();
  await expect(page.locator('#qq0 .fb')).not.toBeEmpty();
  await page.locator('[data-do=finish]').click();
  await expect(page).toHaveURL(/#\/lesson\/ai\/1$/);
  await page.locator('.bbk').click();
  await expect(page.locator('.out li.dn')).toHaveCount(1);
    await page.locator('.bbk').click();
  await expect(page.locator('.blist')).toBeVisible();
});

test('A lesson on the provider\'s site is ticked by hand', async ({ page }) => {
  await open(page, '#/course/hfagents');
  await page.locator('[data-do=enroll]').click();
  await page.locator('.bbk').click();
  await page.locator('.mk').first().click();
  await expect(page.locator('.out li.dn')).toHaveCount(1);
});

test('Visual labs and free courses: pictures load, filters work, links leave safely', async ({ page }) => {
  await open(page, '#/labs');
  const bad = await page.evaluate(async () => {
    const M = (window as any).SkillsMore, out: string[] = [];
    for (const l of M.labs) if (l.img && !(await fetch(`skills/img/labs/${l.img}.webp`, { method: 'HEAD' })).ok) out.push(l.t);
    for (const l of [...M.labs, ...M.free, ...M.pics]) if (!/^https:\/\//.test(l.u)) out.push(l.t);
    document.querySelectorAll('.lab a[target]').forEach((a) => { if (!/noopener/.test(a.getAttribute('rel') || '')) out.push(a.textContent!); });
    return out;
  });
  expect(bad).toEqual([]);
  await open(page, '#/free');
  await expect(page.locator('.fl li')).toHaveCount(20);
  await page.locator('#g-proof').selectOption('cert');
  await page.locator('#g-vid').check();
  await expect(page.locator('.fl li')).toHaveCount(4);
  await page.locator('#g-s').selectOption('eng');
  await page.locator('[data-do=gclear]').click();
  await expect(page.locator('.fl li')).toHaveCount(20);
  await page.locator('.bbk').click();
  await expect(page).toHaveURL(/#\/(home|labs)$/);
});

test('Search and filters', async ({ page }) => {
  await open(page, '#/find');
  await page.locator('#q').fill('agents');
  const all = await page.locator('#res .ix').count();
  await page.locator('#f-p').selectOption('Hugging Face');
  expect(await page.locator('#res .ix').count()).toBeLessThan(all);
  await page.locator('#q').fill('zzzz');
  await page.locator('[data-do=clear]').click();
  await expect(page.locator('#res .ix')).toHaveCount(30);
});

test('Every lesson that says it is here loads, is safe, and its pictures and links work', async ({ page }) => {
  test.setTimeout(120_000);
  await open(page);
  const bad = await page.evaluate(async () => {
    const out: string[] = [];
    for (const c of (window as any).SkillsData.C) {
      if (!c.here) continue;
      await Promise.all(c.L.map(async (l: any, i: number) => {
        if (!/^https:\/\//.test(l.u)) out.push('link ' + c.id + i);
        if (!l.full) return;
        const j = await (await fetch(`skills/lessons/${c.id}/${i}.json`)).json(), d = new DOMParser().parseFromString(j.h, 'text/html');
        if (d.body.textContent!.trim().length < 150 && !j.q.length) out.push('empty ' + c.id + i);
        if (d.querySelector('script,iframe,object,embed,form,style,svg,[href^="javascript"],[src^="http"],[src^="data"]') || [...d.querySelectorAll('*')].some((e) => [...e.attributes].some((a) => /^on/i.test(a.name)))) out.push('unsafe ' + c.id + i);
        d.querySelectorAll('a[href^="#/lesson/"]').forEach((e) => { const p = e.getAttribute('href')!.split('/'); const k = (window as any).SkillsData.C.find((x: any) => x.id === p[2]); if (!k?.L[+p[3]]?.full) out.push('dead link ' + c.id + i); });
        for (const e of d.querySelectorAll('img')) if (!(await fetch(e.getAttribute('src')!, { method: 'HEAD' })).ok) out.push('picture ' + c.id + i);
      }));
    }
    return out;
  });
  expect(bad).toEqual([]);
});

test('Signed in: progress stays per account; planner and Library get one row of the student\'s own', async ({ page }) => {
  const uid = '11111111-1111-4111-8111-111111111111', rows: any[] = [];
  await page.addInitScript((id) => {
    const exp = Math.floor(Date.now() / 1000) + 3600, b = (o: any) => btoa(JSON.stringify(o)).replace(/=+$/, '');
    localStorage.setItem('sb-orghkbbohnabcietidiv-auth-token', JSON.stringify({ access_token: [b({ alg: 'HS256' }), b({ sub: id, exp, role: 'authenticated' }), 'x'].join('.'), refresh_token: 'x', token_type: 'bearer', expires_in: 3600, expires_at: exp, user: { id, email: 's@example.com', user_metadata: { role: 'student', full_name: 'Test Student' } } }));
  }, uid);
  await page.route(/supabase\.co/, async (route) => {
    const r = route.request();
    if (r.method() === 'POST' && r.url().includes('/rest/v1/study_items')) { rows.push(r.postDataJSON()); return route.fulfill({ status: 201, body: '' }); }
    return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
  });
  await page.goto('academic-skills.html#/course/ai');
  await page.locator('[data-do=enroll]').click();
  await page.locator('#note').fill('Rules written by people');
  await page.locator('[data-do=tolib]').click();
  await expect(page.locator('[data-do=tolib]')).toHaveText('Saved to your Library');
  await page.locator('[data-do=planner]').click();
  await page.locator('#dlg .btn').first().click();
  await expect(page.locator('.toast')).toHaveText('Added to your weekly planner');
  expect(rows.map((r) => [r.user_id, r.kind])).toEqual([[uid, 'note'], [uid, 'task']]);
  expect(rows[1].planned_for).toMatch(/^\d{4}-\d\d-\d\d$/);
  await page.reload();
  await expect(page.locator('#note')).toHaveValue('Rules written by people');
});

test('The Study Campus menu leads here', async ({ page, isMobile }) => {
  test.skip(!!isMobile, 'on phones the menu opens from the bottom bar');
  await page.goto('studyhq.html?demo=1#/courses');
  await page.locator('.quad-menu summary', { hasText: 'Study Tools' }).first().click();
  await page.locator('.quad-menu a', { hasText: 'Academic Skills' }).first().click();
  await expect(page.locator('#sheet h1')).toHaveText('The library is open.');
  await expect(page.locator('#campusMenu .quad-menu')).toBeVisible();
  await page.locator('.bbk').click();
  await expect(page).toHaveURL(/studyhq/);
});

test('The window sits exactly where Library has it, on the campus picture', async ({ page }) => {
  const box = (sel: string) => page.locator(sel).evaluate((e) => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return [r.x, r.y, r.width, c.borderRadius].map(String); });
  const art = () => page.locator('.quad-bg .quad-art').evaluate((e) => getComputedStyle(e).backgroundImage.split('/').pop());
  await page.goto('studyhq.html?demo=1#/library');
  await expect(page.locator('.cp-main')).toBeVisible({ timeout: 20000 });
  const library = await box('.cp-main'), picture = await art();
  await open(page, '#/tech');
  expect(await box('#sheet')).toEqual(library);
  expect(await art()).toEqual(picture);
});

test('Every shelf has its still pictures, and one shows before the 3D library has even arrived', async ({ page }) => {
  await page.route(/three\.module/, () => { /* never answers */ });
  await page.goto('academic-skills.html?demo=1#/tech', { waitUntil: 'domcontentloaded' });
  await page.locator('[data-v=shelf]').click();
  await expect.poll(() => page.locator('.s3-still').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(700);
  const missing = await page.evaluate(async () => {
    const D = (window as any).SkillsData, S = (window as any).Shelf, out: string[] = [];
    const lists: any = { home: D.C.filter((c: any) => c.cat === 'ai'), tech: D.C.filter((c: any) => c.cat === 'ai' || c.cat === 'code'), lang: D.C.filter((c: any) => c.cat === 'lang'), skills: D.C.filter((c: any) => c.cat === 'skill' || c.id === 'eap') };
    for (const p of D.P) lists['path-' + p.id] = [...new Set(p.steps.filter((s: any) => s.c).map((s: any) => s.c))].map((id) => D.C.find((c: any) => c.id === id));
    for (const [n, l] of Object.entries(lists)) for (const t of ['day', 'night']) {
      const keys = new Set(['phone']); for (let w = 2.1; w < S.WIDE; w += .05) { const q = S.start(S.length(l, 1000), w); keys.add(q === null ? 'mid' : 'w' + Math.round(q * 10)); }
      for (const k of keys) if (!(await fetch(`skills/img/shelf/${n}-${t}-${k}.webp`, { method: 'HEAD' })).ok) out.push(`${n}-${t}-${k}`);
    }
    return out;
  });
  expect(missing).toEqual([]);
});

test('Phones have the bottom bar and the full menu', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'phones only');
  await open(page, '#/home');
  await page.locator('#tabbar [data-do=menu]').click();
  await page.locator('#campusMenu summary', { hasText: 'Study Tools' }).click();
  await expect(page.locator('#campusMenu a', { hasText: 'Find sources' })).toBeVisible();
  await page.locator('.mh button').click();
  await expect(page.locator('#campusMenu .quad-menu')).toBeHidden();
  await page.locator('#tabbar a', { hasText: 'Courses' }).click();
  await expect(page).toHaveURL(/studyhq.*#\/courses/);
});

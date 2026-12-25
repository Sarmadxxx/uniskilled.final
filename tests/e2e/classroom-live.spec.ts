// Every lesson link (classroom.html?session=…) opens the new classroom, through the real sign-in path
// with the server and the message service replaced by stand-ins.
import { test, expect, BrowserContext } from '@playwright/test';

test.use({ launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--disable-features=WebRtcHideLocalIpsWithMdns'] } });
test.skip(({ browserName }) => browserName !== 'chromium');
const ID = '11111111-2222-4333-8444-555555555555';

// Stand-in for supabase-js: signed in, tables of the shared paper do not exist, channels go between tabs.
const FAKE = `(() => { const role = () => sessionStorage.getItem('role');
  const missing = { data: null, error: { code: 'PGRST205', message: "Could not find the table 'public.classroom_papers'" } };
  const q = new Proxy({}, { get: (_, k) => k === 'maybeSingle' ? async () => missing : () => q });
  window.__rpc = [];
  window.supabase = { createClient: () => ({
    auth: { getSession: async () => ({ data: { session: role() ? { access_token: role() } : null } }), getUser: async () => ({ data: { user: { id: role() } } }) },
    realtime: { setAuth() {} }, from: () => q, storage: { from: () => ({}) }, removeChannel(c) { c.bc.close(); },
    rpc: async (n) => { window.__rpc.push(n); return { data: null, error: null }; },
    channel(name) { const bc = new BroadcastChannel(name); return { bc, on(_, __, cb) { bc.onmessage = (e) => cb({ payload: e.data }); return this; }, subscribe(cb) { setTimeout(() => cb('SUBSCRIBED'), 5); }, send: (m) => bc.postMessage(m.payload) }; },
  }) }; })();`;

async function server(context: BrowserContext) {
  await context.route('**/vendor/supabase-js/**', (r) => r.fulfill({ contentType: 'text/javascript', body: FAKE }));
  await context.route('**/functions/v1/classroom-join', (r) => {
    const role = (r.request().headers().authorization || '').replace('Bearer ', ''), tutor = role === 'tutor';
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*, authorization, content-type' } });
    return r.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, json: { sessionId: ID, room: ID + ':key', me: { id: role, name: tutor ? 'Elara' : 'Alex', role }, other: { name: tutor ? 'Alex' : 'Elara', role: tutor ? 'student' : 'tutor' }, lesson: { subject: 'Physics', when: 'Today' }, iceServers: [], dashboard: 'student-dashboard.html' } });
  });
}

test('a lesson link opens the new classroom and two people share the paper', async ({ context }) => {
  await server(context); const errors: string[] = [];
  const pages = [];
  for (const role of ['tutor', 'student']) {
    const p = await context.newPage(); p.on('pageerror', (e) => errors.push(e.message));
    await p.addInitScript((r) => sessionStorage.setItem('role', r), role);
    await p.goto(`/classroom.html?session=${ID}`);
    await expect(p).toHaveURL(new RegExp(`/classroom-next(\\.html)?\\?session=${ID}`));
    await p.locator('#joinb:enabled').click();
    await expect(p.locator('#lesson')).toBeVisible(); pages.push(p);
  }
  const [tutor, student] = pages;
  for (const p of pages) await expect.poll(() => p.evaluate(() => { const v = document.querySelector('#remoteVideo') as HTMLVideoElement; return v.videoWidth; }), { timeout: 20000 }).toBeGreaterThan(0);
  const ink = (p: any) => p.evaluate(() => { const c = document.querySelector('#cv') as HTMLCanvasElement; const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 60 && d[i] + d[i + 1] + d[i + 2] < 420) n++; return n; });
  const before = await ink(student), b = (await tutor.locator('#cv').boundingBox())!;
  await tutor.bringToFront();
  await tutor.mouse.move(b.x + 60, b.y + 60); await tutor.mouse.down(); await tutor.mouse.move(b.x + 200, b.y + 120, { steps: 8 }); await tutor.mouse.up();
  await student.bringToFront();
  await expect.poll(() => ink(student), { timeout: 10000 }).toBeGreaterThan(before + 50);
  expect(await tutor.evaluate(() => (window as any).__rpc)).toContain('classroom_heartbeat');
  expect(errors).toEqual([]);
});

test('without a login the lesson link leads to sign-in and back to the lesson', async ({ context }) => {
  await server(context); const p = await context.newPage();
  await p.goto(`/classroom.html?session=${ID}`);
  await expect(p).toHaveURL(new RegExp('signin(\\.html)?\\?redirect=classroom-next\\.html%3Fsession%3D' + ID));
});

test('the old classroom stays available as the backup', async ({ context }) => {
  await server(context); const p = await context.newPage();
  await p.addInitScript(() => sessionStorage.setItem('role', 'student'));
  await p.goto(`/classroom.html?session=${ID}&old=1`);
  await expect(p.locator('#pjMeta')).toBeVisible();
  expect(new URL(p.url()).pathname).toMatch(/\/classroom(\.html)?$/);
});

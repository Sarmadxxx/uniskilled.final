// The old student dashboard was folded into Study Campus (3 Dec 2026). Its address must keep working
// for links already sent in emails and stored in notifications, and send each one to the right place.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../../student-dashboard.html', import.meta.url), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];

function go(search, hash) {
  let to = null;
  const location = { search, hash, replace: (u) => { to = u; } };
  new Function('location', 'URLSearchParams', script)(location, URLSearchParams);
  return to;
}

test('old student dashboard addresses forward to Study Campus', () => {
  assert.equal(go('', ''), 'studyhq.html#/sessions');
  assert.equal(go('', '#notifsCard'), 'studyhq.html#/sessions');
  assert.equal(go('?tab=referrals', ''), 'studyhq.html#/refer');
  assert.equal(go('', '#referralCard'), 'studyhq.html#/refer');
  assert.equal(go('?mode=student', ''), 'studyhq.html');
});

test('the redirect page reads and writes nothing', () => {
  assert.doesNotMatch(html, /supabase|_sb\.|fetch\(|localStorage/);
});

test('the tutor dashboard sends "switch to student mode" to Study Campus, not the old dashboard', () => {
  const td = readFileSync(new URL('../../tutor-dashboard.html', import.meta.url), 'utf8');
  assert.match(td, /function switchToStudent\(\) \{[\s\S]{0,200}studyhq\.html/);
  assert.doesNotMatch(td, /student-dashboard\.html\?mode=student/);
});

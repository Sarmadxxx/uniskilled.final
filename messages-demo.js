/* Messages with the sample semester (messages.html?demo=1): three invented conversations, kept in this page only.
 * It answers the same calls as the real database client, so the page itself works exactly as for a member.
 * Nothing is read from or sent to any account. The tutors and courses are those of studyhq-tutoring.js. */
window.UskMessagesDemo = function () {
  const me = 'demo', now = Date.now(), min = 60000, day = 1440 * min, iso = ago => new Date(now - ago).toISOString();
  const talks = [
    { id: 'c1', tutor: 'demo-mira', name: 'Mira K.', lines: [
      [1, 4 * day, 'Hi Mira, my Statistics II midterm is coming up. Could we go over hypothesis tests together?'],
      [0, 4 * day - 22 * min, 'Yes, happy to. Which part is giving you trouble?'],
      [1, 4 * day - 25 * min, 'I never know when to use the t-test and when the z-test.'],
      [0, 4 * day - 31 * min, 'If you don’t know the population standard deviation, use the t-test. We can do five short examples and you’ll start to see the pattern.', '🙏'],
      [1, day + 90 * min, 'That already helps. I sent you a request for 60 minutes.'],
      [0, 12 * min, 'I accepted it. Bring two exercises you got stuck on and we’ll start with those.'] ] },
    { id: 'c2', tutor: 'demo-jonas', name: 'Jonas B.', lines: [
      [0, 2 * day - 80 * min, 'Good work today. Try the elasticity exercises before we meet again.'],
      [1, 2 * day - 95 * min, 'Will do. Can we look at market structures next time?'],
      [0, 2 * day - 101 * min, 'Sure, we’ll keep the last 20 minutes for that.'],
      [1, day - 40 * min, 'I got 4 out of 5 right. Number 3 confused me.'],
      [0, 55 * min, 'Nice! Number 3 is about total revenue. We’ll draw the curve together in the lesson.'] ] },
    { id: 'c3', tutor: 'demo-leila', name: 'Leila H.', lines: [
      [1, day + 200 * min, 'Hi Leila, I sent you a request for a lesson on recursion. Is 90 minutes enough for that?'],
      [0, day + 150 * min, 'Hi Lina! Yes, that’s plenty. I’ll check my calendar and get back to you.'] ] },
  ];
  const db = { conversations: [], messages: [], message_reactions: [], notifications: [], users: [], public_tutors: talks.map(t => ({ id: t.tutor, avatar_url: '' })) };
  talks.forEach(t => {
    t.lines.forEach(([mine, ago, content, emoji], i) => {
      const id = t.id + '-' + i;
      db.messages.push({ id, conversation_id: t.id, sender_id: mine ? me : t.tutor, receiver_id: mine ? t.tutor : me, sender_name: mine ? 'Lina Haddad' : t.name, content, created_at: iso(ago), read: ago > 120 * min });
      if (emoji) db.message_reactions.push({ message_id: id, user_id: me, emoji, conversation_id: t.id });
    });
    const [, ago, text] = t.lines[t.lines.length - 1];
    db.conversations.push({ id: t.id, participant_1: me, participant_2: t.tutor, participant_1_name: 'Lina Haddad', participant_2_name: t.name, last_message: text, last_message_at: iso(ago) });
  });
  let made = 0;
  function from(table) {
    const rows = db[table] || (db[table] = []), tests = []; let op = '', body, one = false, sort = null;
    const run = () => {
      if (op === 'insert') { const r = { id: 'new-' + ++made, created_at: new Date().toISOString(), ...body }; rows.push(r); return one ? { ...r } : null; }
      if (op === 'upsert') { const old = rows.find(r => r.message_id === body.message_id && r.user_id === body.user_id); if (old) Object.assign(old, body); else rows.push({ ...body }); return null; }
      const hit = rows.filter(r => tests.every(t => t(r)));
      if (op === 'update') { hit.forEach(r => Object.assign(r, body)); return null; }
      if (sort) hit.sort((a, b) => String(a[sort[0]]).localeCompare(String(b[sort[0]])) * (sort[1] ? 1 : -1));
      return one ? (hit[0] ? { ...hit[0] } : null) : hit.map(r => ({ ...r }));
    };
    const q = {
      select: () => q, or: () => q,
      insert: b => { op = 'insert'; body = b; return q; }, update: b => { op = 'update'; body = b; return q; }, upsert: b => { op = 'upsert'; body = b; return q; },
      eq: (k, v) => { tests.push(r => r[k] === v); return q; }, in: (k, v) => { tests.push(r => v.includes(r[k])); return q; },
      order: (k, o) => { sort = [k, !o || o.ascending !== false]; return q; },
      single: () => { one = true; return q; }, maybeSingle: () => { one = true; return q; },
      then: (ok, no) => Promise.resolve({ data: run(), error: null }).then(ok, no),
    };
    return q;
  }
  const quiet = { on: () => quiet, subscribe: () => quiet, unsubscribe: () => {}, send: () => {} };
  return {
    from, channel: () => quiet,
    auth: { getSession: async () => ({ data: { session: { user: { id: me, user_metadata: { role: 'student', full_name: 'Lina Haddad' } } } } }) },
  };
};

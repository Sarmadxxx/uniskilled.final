/* UniSkilled Study Campus: the Tutoring section (My sessions & bookings, My requests).
 *
 * This file only SHOWS bookings and opens the existing tools. Every rule about money and lessons stays
 * on the server, exactly as on the student dashboard:
 *   - Pay now      → complete-payment.html (create-stripe-checkout checks owner, status and deadline)
 *   - Join         → classroom.html (classroom-join checks the booked people, payment and the time window)
 *   - Cancel       → cancel-session Edge Function (refund rules, 24-hour cutoff)
 *   - Report       → open-dispute Edge Function (pauses the tutor payout)
 *   - Reschedule   → reschedule.js + reschedule-session Edge Function
 *   - Rate         → rate-lesson.html
 * Nothing here writes to sessions or payments. The only direct write is the same courtesy
 * "your student is in the classroom" notification the student dashboard sends.
 *
 *   StudyTutoring.load({ sb, uid, demo })   → loads the student's bookings, group seats, requests, unread count
 *   StudyTutoring.view('sessions'|'requests', api) → HTML for the Study Campus page
 *   StudyTutoring.act(button, api)           → handles data-act="tut-…" clicks
 *   StudyTutoring.counts()                   → { pay, unread, isTutor } for the menu
 */
(function (root) {
  'use strict';
  var FN = 'https://orghkbbohnabcietidiv.supabase.co/functions/v1/';
  var D = { ready: false, failed: false, demo: false, sessions: [], rated: {}, resched: {}, seats: [], requests: [], unread: 0, isTutor: false, teach: null, ref: null };
  var ctx = null;

  function esc(v) { return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
  function T(k, en, v) {
    if (root.I18N) return root.I18N.t('studyhq.tut.' + k, en, v);
    return String(en).replace(/\{\{(\w+)\}\}/g, function (m, x) { return v && x in v ? v[x] : m; });
  }
  function startOf(s) {
    if (s.starts_at) return new Date(s.starts_at);
    if (s.scheduled_date) return new Date(s.scheduled_date + 'T' + String(s.scheduled_time || '00:00').slice(0, 5));
    return null;
  }
  function endOf(s) {
    if (s.ends_at) return new Date(s.ends_at);
    var st = startOf(s); return st ? new Date(st.getTime() + (s.duration_minutes || 60) * 60000) : null;
  }
  function when(d) {
    if (!d || isNaN(d)) return '';
    return d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' }) + ', ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  function money(n, cur) { return (String(cur || 'EUR').toUpperCase() === 'USD' ? '$' : '€') + Number(n || 0).toFixed(0); }
  function released(s) { return s.status === 'declined' && /^No answer from the tutor/.test(s.cancellation_reason || ''); }
  function lessonOver(s) { var e = endOf(s); return s.status === 'completed' || (s.status === 'confirmed' && e && Date.now() >= e.getTime()); }

  // Page contract for the shared reschedule.js (same helpers the student dashboard defines).
  function shimReschedule() {
    if (!root.__esc) root.__esc = esc;
    if (!root.__tzNote) root.__tzNote = function () { return ''; };
    if (!root.authedHeaders) root.authedHeaders = headers;
    if (root.UsResched) root.UsResched.onChange = function () { reload(); };
  }
  async function headers() {
    if (root.usAuthHeaders && ctx && ctx.sb) return root.usAuthHeaders(ctx.sb);
    var r = await ctx.sb.auth.getSession();
    var tok = r.data && r.data.session ? r.data.session.access_token : '';
    return { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + tok };
  }

  /* ------------------------------------------------------------------ data */
  function demoData() {
    var now = Date.now(), h = 3600000, day = 24 * h;
    var at = function (ms) { var d = new Date(now + ms); d.setMinutes(0, 0, 0); return d.toISOString(); };
    return {
      sessions: [
        { id: 'demo-pay', tutor_name: 'Mira K.', subject: 'STAT 201', status: 'awaiting_payment', starts_at: at(3 * day), duration_minutes: 60, price: 30, currency: 'EUR', payment_due_at: new Date(now + 18 * h).toISOString() },
        { id: 'demo-next', tutor_name: 'Jonas B.', subject: 'ECON 110', status: 'confirmed', starts_at: at(day + 2 * h), duration_minutes: 60, price: 25, currency: 'EUR' },
        { id: 'demo-wait', tutor_name: 'Leila H.', subject: 'CS 102', status: 'pending', starts_at: at(5 * day), duration_minutes: 90, price: 36, currency: 'EUR' },
        { id: 'demo-done', tutor_name: 'Jonas B.', subject: 'ECON 110', status: 'completed', starts_at: at(-2 * day), duration_minutes: 60, price: 25, currency: 'EUR', completed_at: new Date(now - 2 * day + h).toISOString() },
        { id: 'demo-exp', tutor_name: 'Mira K.', subject: 'STAT 201', status: 'payment_expired', starts_at: at(-9 * day), duration_minutes: 60, price: 30, currency: 'EUR' }
      ],
      seats: [{ id: 'demo-seat', status: 'confirmed', group_sessions: { subject: 'STAT 201 exam prep', tutor_name: 'Mira K.', starts_at: at(6 * day), status: 'open', price_per_student: 12, currency: 'EUR' } }],
      requests: [{ id: 'demo-req', subject: 'HIST 230', status: 'open', created_at: new Date(now - 3 * day).toISOString() }],
      unread: 2, isTutor: false, ref: { code: 'SARA10', credit: 10, total: 2, qualified: 1 }
    };
  }
  async function load(c) {
    ctx = c || ctx;
    if (!ctx) return;
    if (ctx.demo) { Object.assign(D, demoData(), { ready: true, demo: true, rated: {}, resched: {} }); return; }
    var sb = ctx.sb, uid = ctx.uid;
    try {
      var r = await Promise.all([
        sb.from('sessions').select('*').eq('student_id', uid).order('starts_at', { ascending: false }).limit(100),
        sb.from('reviews').select('session_id').eq('student_id', uid).not('session_id', 'is', null),
        sb.from('group_session_participants').select('id,status,payment_due_at,group_session_id,group_sessions(subject,tutor_name,starts_at,scheduled_date,scheduled_time,status,price_per_student,currency)').eq('student_id', uid),
        sb.from('subject_requests').select('id,subject,status,created_at').eq('student_id', uid).order('created_at', { ascending: false }).limit(50),
        sb.from('messages').select('id', { count: 'exact', head: true }).eq('receiver_id', uid).eq('read', false),
        sb.from('tutor_profiles').select('user_id').eq('user_id', uid).maybeSingle()
      ]);
      if (r[0].error) throw r[0].error;
      D.sessions = r[0].data || [];
      D.rated = {}; (r[1].data || []).forEach(function (x) { D.rated[x.session_id] = true; });
      D.seats = r[2].data || [];
      D.requests = r[3].data || [];
      D.unread = r[4].count || 0;
      D.isTutor = !!(r[5].data);
      // Tutors: what the menu and the home page show about their teaching (open requests, next lesson).
      D.teach = null;
      if (D.isTutor) {
        var tl = await sb.from('sessions').select('id,status,student_name,starts_at,ends_at,scheduled_date,scheduled_time,duration_minutes').eq('tutor_id', uid).in('status', ['pending', 'confirmed']).order('starts_at', { ascending: true }).limit(200);
        var soon = (tl.data || []).filter(function (s) { var e = endOf(s); return s.status === 'confirmed' && e && e > new Date(); }).sort(function (a, b) { return startOf(a) - startOf(b); })[0];
        D.teach = { waiting: (tl.data || []).filter(function (s) { return s.status === 'pending'; }).length, next: soon ? when(startOf(soon)) + (soon.student_name ? ' with ' + String(soon.student_name).split(' ')[0] : '') : '' };
      }
      // Refer & earn (moved here from the old student dashboard): same RPC and table.
      try {
        var me = (await sb.rpc('get_my_account').maybeSingle()).data;
        var refs = (await sb.from('referrals').select('status').eq('referrer_id', uid)).data || [];
        D.ref = me ? { code: me.referral_code, credit: Number(me.credit_balance || 0), total: refs.length, qualified: refs.filter(function (x) { return x.status === 'qualified'; }).length } : null;
      } catch (e) { D.ref = null; }
      D.resched = {};
      shimReschedule();
      if (root.UsResched) {
        var ids = D.sessions.filter(function (s) { return s.status === 'confirmed' || s.status === 'awaiting_payment'; }).map(function (s) { return s.id; });
        try { D.resched = await root.UsResched.loadPending(ids) || {}; } catch (e) { D.resched = {}; }
      }
      D.ready = true; D.failed = false;
    } catch (e) {
      D.ready = true; D.failed = true;
      if (root.Sentry && root.Sentry.captureException) try { root.Sentry.captureException(e); } catch (e2) {}
    }
  }
  async function reload() { await load(ctx); if (ctx && ctx.render) ctx.render(); }
  function counts() {
    return { pay: D.sessions.filter(function (s) { return s.status === 'awaiting_payment'; }).length + D.seats.filter(function (s) { return s.status === 'awaiting_payment'; }).length, unread: D.unread, isTutor: D.isTutor, ready: D.ready, teach: D.teach };
  }
  // Every tutor page, for the Study Campus menus: [address, icon, name, count]
  function teachMenu() {
    var tab = 'tutor-dashboard.html?tab=';
    return [[tab + 'requests', 'flag', T('teach.requests', 'Booking requests'), D.teach && D.teach.waiting], [tab + 'sessions', 'user', T('teach.sessions', 'Sessions')], ['calendar.html', 'cal', T('teach.calendar', 'Calendar')],
      ['manage-availability.html', 'clock', T('teach.availability', 'Availability')], [tab + 'groupSessions', 'users', T('teach.groups', 'Group sessions')], [tab + 'subjectRequests', 'search', T('teach.open', 'Open subject requests')],
      [tab + 'earnings', 'chart', T('teach.earnings', 'Earnings & payouts')], [tab + 'reviews', 'star', T('teach.reviews', 'Reviews')], [tab + 'notifications', 'alert', T('teach.notifications', 'Notifications')], ['tutor-profile.html', 'cap', T('teach.profile', 'My tutor profile')]];
  }

  /* ------------------------------------------------------------------ views */
  var STATUS = {
    pending: ['wait', 'Waiting for the tutor'], awaiting_payment: ['now', 'Payment due'], confirmed: ['ok', 'Confirmed'],
    completed: ['', 'Completed'], payment_expired: ['', 'Expired'], declined: ['', 'Declined'], cancelled: ['', 'Cancelled']
  };
  function tag(s) {
    if (released(s)) return '<span class="shq-d-tag">' + esc(T('st.released', 'No answer · released')) + '</span>';
    var st = STATUS[s.status] || ['', s.status];
    return '<span class="shq-d-tag' + (st[0] === 'now' ? ' now' : st[0] === 'ok' ? ' ok' : '') + '">' + esc(T('st.' + s.status, st[1])) + '</span>';
  }
  function btn(act, id, label, cls) { return '<button type="button" class="shq-btn ' + (cls || 'ghost') + ' small" data-act="' + act + '" data-id="' + esc(id) + '">' + esc(label) + '</button>'; }
  function link(href, label, cls) { return '<a class="shq-btn ' + (cls || 'ghost') + ' small" href="' + esc(href) + '">' + esc(label) + '</a>'; }
  // Same rule reschedule.js uses: no open request, fewer than 2 moves, at least 2 hours before the start.
  function canResched(s) {
    if (D.resched[s.id]) return false;
    var startsIn = s.starts_at ? new Date(s.starts_at).getTime() - Date.now() : Infinity;
    return (s.reschedule_count || 0) < 2 && startsIn >= 2 * 3600000;
  }
  function actions(s) {
    var out = [];
    var rate = lessonOver(s) ? link('rate-lesson.html?session=' + encodeURIComponent(s.id), D.rated[s.id] ? T('edit-rating', 'Edit rating') : T('rate', 'Rate lesson')) : '';
    if (s.status === 'awaiting_payment') {
      var left = s.payment_due_at ? new Date(s.payment_due_at).getTime() - Date.now() : 0;
      // Past the deadline the server refuses checkout and the hourly job expires the booking; don't offer to pay.
      if (left <= 0) return '<span class="shq-d-fine">' + esc(T('pay-closed', 'Payment window closed')) + '</span>';
      out.push(link('complete-payment.html?session=' + encodeURIComponent(s.id), T('pay-now', 'Pay now ({{h}}h {{m}}m left)', { h: Math.floor(left / 3600000), m: Math.floor((left % 3600000) / 60000) }), 'primary'));
      if (canResched(s)) out.push(btn('tut-resched', s.id, T('reschedule', 'Reschedule')));
      out.push(btn('tut-cancel', s.id, T('cancel', 'Cancel')));
    } else if (s.status === 'confirmed') {
      if (!lessonOver(s) || Date.now() <= endOf(s).getTime() + 30 * 60000) out.push(btn('tut-join', s.id, T('join', 'Join lesson'), 'primary'));
      if (!lessonOver(s)) { if (canResched(s)) out.push(btn('tut-resched', s.id, T('reschedule', 'Reschedule'))); out.push(btn('tut-cancel', s.id, T('cancel', 'Cancel'))); }
      out.push(btn('tut-report', s.id, T('report', 'Report a problem')));
      if (rate) out.push(rate);
    } else if (s.status === 'completed') {
      // Issues can be reported until 48 hours after the lesson ended (the same window open-dispute enforces).
      if (!s.completed_at || Date.now() - new Date(s.completed_at).getTime() <= 48 * 3600000) out.push(btn('tut-report', s.id, T('report', 'Report a problem')));
      if (rate) out.push(rate);
    }
    return out.join('');
  }
  function row(s) {
    var st = startOf(s);
    var rr = D.resched[s.id] && root.UsResched && ctx && ctx.uid ? root.UsResched.rowHtml(s, D.resched[s.id], ctx.uid) : '';
    return '<li class="shq-tut-row"><span class="grow"><b>' + esc(s.subject || T('lesson', 'Lesson')) + '</b><small>' +
      esc([s.tutor_name || T('tutor', 'Tutor'), when(st), (s.duration_minutes || 60) + ' min', s.price != null ? money(s.price, s.currency) : ''].filter(Boolean).join(' · ')) +
      '</small></span>' + tag(s) + '<span class="shq-tut-acts">' + actions(s) + '</span>' + (rr ? '<div class="shq-tut-rr">' + rr + '</div>' : '') + '</li>';
  }
  function seatRow(p) {
    var g = p.group_sessions || {};
    var st = g.starts_at ? new Date(g.starts_at) : (g.scheduled_date ? new Date(g.scheduled_date + 'T' + String(g.scheduled_time || '00:00').slice(0, 5)) : null);
    var tg = p.status === 'awaiting_payment' ? '<span class="shq-d-tag now">' + esc(T('st.awaiting_payment', 'Payment due')) + '</span>'
      : p.status === 'confirmed' ? '<span class="shq-d-tag ok">' + esc(T('seat-paid', 'Seat paid')) + '</span>'
      : '<span class="shq-d-tag">' + esc(T('st.' + p.status, String(p.status || '').replace(/_/g, ' '))) + '</span>';
    var act = p.status === 'awaiting_payment' ? link('complete-payment.html?group_participant=' + encodeURIComponent(p.id), T('pay-seat', 'Pay for your seat'), 'primary') : '';
    return '<li class="shq-tut-row"><span class="grow"><b>' + esc(g.subject || T('group', 'Group session')) + '</b><small>' +
      esc([g.tutor_name || T('tutor', 'Tutor'), when(st), g.price_per_student != null ? money(g.price_per_student, g.currency) + ' ' + T('per-student', 'per student') : ''].filter(Boolean).join(' · ')) +
      '</small></span>' + tg + '<span class="shq-tut-acts">' + act + '</span></li>';
  }
  function head(title, sub, right) {
    return '<header class="shq-page-h"><div><h1>' + esc(title) + '</h1><p>' + esc(sub) + '</p></div>' + (right ? '<div class="shq-row">' + right + '</div>' : '') + '</header>';
  }
  function sessionsView() {
    var right = link('find-tutors.html', T('find', 'Find a tutor'), 'primary') + link('group-sessions.html', T('groups', 'Group sessions'));
    var top = head(T('s-h', 'My sessions & bookings'), T('s-sub', 'Your tutoring lessons. Pay, join, reschedule or cancel here.'), right);
    if (!D.ready) return '<div class="shq-page">' + top + '<section class="shq-sec"><p class="shq-d-muted">' + esc(T('loading', 'Loading your lessons…')) + '</p></section></div>';
    if (D.failed) return '<div class="shq-page">' + top + '<section class="shq-sec"><p class="shq-d-muted">' + esc(T('fail', 'Your lessons could not be loaded. Please reload the page.')) + '</p></section></div>';
    var now = Date.now();
    var needs = D.sessions.filter(function (s) { return s.status === 'awaiting_payment' || s.status === 'pending'; });
    var upcoming = D.sessions.filter(function (s) { return s.status === 'confirmed' && !lessonOver(s); }).sort(function (a, b) { return startOf(a) - startOf(b); });
    var past = D.sessions.filter(function (s) { return needs.indexOf(s) === -1 && upcoming.indexOf(s) === -1; });
    var seats = D.seats.filter(function (p) { var g = p.group_sessions || {}; var st = g.starts_at ? new Date(g.starts_at).getTime() : 0; return p.status !== 'cancelled' && (!st || st > now - 2 * 3600000); });
    var sec = function (title, list, fn, note) {
      return list.length ? '<section class="shq-sec"><h2>' + esc(title) + ' <small>' + list.length + '</small></h2>' + (note ? '<p class="shq-d-fine">' + esc(note) + '</p>' : '') + '<ul class="shq-list">' + list.map(fn).join('') + '</ul></section>' : '';
    };
    var body = sec(T('needs', 'Needs you'), needs, row, T('needs-note', 'A booking is only confirmed once it is paid. Unpaid bookings expire at the deadline shown.')) +
      sec(T('upcoming', 'Upcoming lessons'), upcoming, row, T('class-note', 'The classroom opens 10 minutes before the lesson and closes 30 minutes after it ends.')) +
      sec(T('my-groups', 'My group seats'), seats, seatRow) +
      sec(T('past', 'Past and closed'), past, row);
    if (!body) body = '<section class="shq-sec"><h2>' + esc(T('none', 'No lessons yet')) + '</h2><p class="shq-d-fine">' + esc(T('none-sub', 'Book a tutor who passed your course, or join a group session. Your lessons will show here.')) + '</p><div class="shq-row">' + link('find-tutors.html', T('find', 'Find a tutor'), 'primary') + '</div></section>';
    return '<div class="shq-page shq-tut">' + top + body + '</div>';
  }
  function requestsView() {
    var right = link('find-tutors.html#request', T('req-new', 'Request a subject'), 'primary');
    var top = head(T('r-h', 'My subject requests'), T('r-sub', 'Subjects you asked tutors for. Tutors who can help will contact you.'), right);
    if (!D.ready) return '<div class="shq-page">' + top + '</div>';
    if (!D.requests.length) return '<div class="shq-page">' + top + '<section class="shq-sec"><p class="shq-d-muted">' + esc(T('r-none', 'No requests yet. Can’t find a tutor for your course? Post a request.')) + '</p></section></div>';
    return '<div class="shq-page">' + top + '<section class="shq-sec"><ul class="shq-list">' + D.requests.map(function (q) {
      var open = q.status === 'open';
      return '<li><span class="grow"><b>' + esc(q.subject) + '</b><small>' + esc(T('asked', 'Asked {{d}}', { d: new Date(q.created_at).toLocaleDateString([], { day: 'numeric', month: 'short' }) })) + '</small></span><span class="shq-d-tag' + (open ? ' now' : ' ok') + '">' + esc(open ? T('r-open', 'Open') : T('st.' + q.status, String(q.status).replace(/_/g, ' '))) + '</span></li>';
    }).join('') + '</ul></section></div>';
  }
  function refLink() { return D.ref && D.ref.code ? 'https://uniskilled.com/?ref=' + encodeURIComponent(D.ref.code) : ''; }
  function referView() {
    var top = head(T('ref-h', 'Refer & earn'), T('ref-sub', 'Invite a friend. You both get €10 credit once they complete their first session.'));
    if (!D.ready) return '<div class="shq-page">' + top + '</div>';
    if (!D.ref) return '<div class="shq-page">' + top + '<section class="shq-sec"><p class="shq-d-muted">' + esc(T('ref-fail', 'Your referral link could not be loaded. Please reload the page.')) + '</p></section></div>';
    var stats = D.ref.total ? T('ref-friends', '{{n}} friends referred · {{q}} qualified', { n: D.ref.total, q: D.ref.qualified }) : T('ref-none', 'No referrals yet. Share your link to get started.');
    return '<div class="shq-page">' + top + '<section class="shq-sec"><h2>' + esc(T('ref-link', 'Your link')) + '</h2>' +
      '<div class="shq-ref"><input class="shq-input" readonly value="' + esc(refLink()) + '" aria-label="' + esc(T('ref-link', 'Your link')) + '" id="tutRefLink"><button type="button" class="shq-btn primary" data-act="tut-copy">' + esc(T('copy', 'Copy link')) + '</button><button type="button" class="shq-btn ghost" data-act="tut-share">' + esc(T('share', 'Share')) + '</button></div>' +
      '<p class="shq-d-fine">' + esc(stats) + '</p></section>' +
      '<section class="shq-sec"><h2>' + esc(T('credit', 'Your credit')) + '</h2><p class="shq-ref-credit">€' + D.ref.credit.toFixed(2) + '</p><p class="shq-d-fine">' + esc(T('credit-note', 'Credit is applied automatically at checkout, up to the platform fee of each booking.')) + '</p></section></div>';
  }
  function teachView() {
    var top = head(T('teach-h', 'Teach on UniSkilled'), T('teach-sub', 'Passed a course? Help other students with it and get paid per lesson.'));
    if (!D.ready) return '<div class="shq-page">' + top + '</div>';
    if (D.isTutor) return '<div class="shq-page">' + top + '<section class="shq-sec"><p>' + esc(T('teach-already', 'You already have a tutor profile.')) + '</p><div class="shq-row">' + link('tutor-dashboard.html?tab=requests', T('teach.requests', 'Booking requests'), 'primary') + '</div></section></div>';
    return '<div class="shq-page">' + top + '<section class="shq-sec"><form class="shq-teach" data-tut-form="teach" novalidate>' +
      '<label class="shq-lbl" for="tTeachSubj">' + esc(T('teach-subj', 'Courses or subjects you can teach')) + '</label><input class="shq-input" id="tTeachSubj" required placeholder="' + esc(T('teach-subj-ph', 'e.g. STAT 201, Microeconomics, Python')) + '">' +
      '<div class="shq-teach-row"><div><label class="shq-lbl" for="tTeachRate">' + esc(T('teach-rate', 'Hourly rate')) + '</label><input class="shq-input" id="tTeachRate" type="number" min="15" step="1" placeholder="20"></div>' +
      '<div><label class="shq-lbl" for="tTeachCur">' + esc(T('teach-cur', 'Currency')) + '</label><select class="shq-input" id="tTeachCur"><option value="EUR">€ EUR</option><option value="USD">$ USD</option></select></div></div>' +
      '<label class="shq-lbl" for="tTeachBio">' + esc(T('teach-bio', 'Short bio')) + '</label><textarea class="shq-input" id="tTeachBio" rows="3" maxlength="1000" placeholder="' + esc(T('teach-bio-ph', 'Your course, grade and how you explain things')) + '"></textarea>' +
      '<p class="shq-d-fine">' + esc(T('teach-note', 'All lessons are online. The minimum rate is €15 / $17 per hour. Once you have a tutor profile, this account teaches; booking lessons as a student from it is not possible yet.')) + '</p>' +
      '<p class="tdlg-err" role="alert" id="tTeachErr"></p><div class="shq-row"><button class="shq-btn primary" type="submit">' + esc(T('teach-go', 'Create my tutor profile')) + '</button></div></form></section></div>';
  }
  async function submitTeach(form, api) {
    var err = form.querySelector('#tTeachErr'); err.textContent = '';
    if (D.demo) { if (api && api.toast) api.toast(T('demo', 'This is a preview with sample data. Nothing happens here.')); return; }
    var subjects = form.querySelector('#tTeachSubj').value.split(',').map(function (x) { return x.trim(); }).filter(Boolean);
    var rate = form.querySelector('#tTeachRate').value, cur = form.querySelector('#tTeachCur').value || 'EUR';
    var min = cur === 'USD' ? 17 : 15;
    if (!subjects.length) { err.textContent = T('teach-need', 'Please enter at least one course or subject.'); return; }
    if (rate && parseFloat(rate) < min) { err.textContent = T('teach-min', 'The minimum hourly rate is {{m}}.', { m: cur === 'USD' ? '$17' : '€15' }); return; }
    var btn = form.querySelector('button[type=submit]'); btn.disabled = true;
    // Same write the old student dashboard made; the database guard decides what is allowed.
    var res = await ctx.sb.from('tutor_profiles').upsert({ user_id: ctx.uid, subjects: subjects, hourly_rate: rate ? parseFloat(rate) : null, currency: cur, teaching_format: 'online', bio: form.querySelector('#tTeachBio').value.trim() || null }, { onConflict: 'user_id' });
    btn.disabled = false;
    if (res.error) { err.textContent = srv(res.error.message); return; }
    location.href = 'tutor-dashboard.html?tab=earnings';   // verification and courses are the next steps
  }
  function view(name) { return name === 'requests' ? requestsView() : name === 'refer' ? referView() : name === 'teach' ? teachView() : sessionsView(); }

  /* ------------------------------------------------------------------ actions */
  var dlg = null, target = null;
  function dialog() {
    if (dlg) return dlg;
    dlg = document.createElement('dialog');
    dlg.className = 'shq-tdlg';
    dlg.setAttribute('aria-labelledby', 'tdlgH');
    dlg.innerHTML = '<h2 id="tdlgH"></h2><div class="tdlg-body"></div><div class="tdlg-acts"></div>';
    dlg.addEventListener('click', function (e) {
      if (e.target === dlg) { dlg.close(); return; }
      var b = e.target.closest('[data-t]'); if (!b) return;
      var k = b.getAttribute('data-t');
      if (k === 'close') dlg.close();
      else if (k === 'close-reload') { dlg.close(); reload(); }
      else if (k === 'cancel-confirm') runCancel(true);
      else if (k === 'resched') { dlg.close(); if (root.UsResched) root.UsResched.open(target); }
      else if (k === 'report-send') runReport();
    });
    document.body.appendChild(dlg);
    return dlg;
  }
  function show(title, body, acts) {
    var d = dialog();
    d.querySelector('#tdlgH').textContent = title;
    d.querySelector('.tdlg-body').innerHTML = body;
    d.querySelector('.tdlg-acts').innerHTML = acts;
    if (!d.open) d.showModal();
  }
  function b2(k, label, cls) { return '<button type="button" class="shq-btn ' + (cls || 'ghost') + '" data-t="' + k + '">' + esc(label) + '</button>'; }
  function srv(m) { return root.I18N && root.I18N.server ? root.I18N.server(m) : m; }

  async function call(fn, body) {
    var res = await fetch(FN + fn, { method: 'POST', headers: await headers(), body: JSON.stringify(body) });
    return res.json().catch(function () { return { error: T('net', 'Something went wrong. Please try again.') }; });
  }
  async function runCancel(confirmNoRefund) {
    show(T('c-h', 'Cancel this lesson?'), '<p>' + esc(T('checking', 'Checking your cancellation options…')) + '</p>', '');
    var data = await call('cancel-session', { session_id: target, requester_id: ctx.uid, confirm_no_refund: !!confirmNoRefund });
    if (data.requires_confirmation) {
      show(T('c-h', 'Cancel this lesson?'), '<p>' + esc(srv(data.message)) + '</p>',
        b2('resched', T('resched-instead', 'Reschedule instead'), 'primary') + b2('cancel-confirm', T('cancel-anyway', 'Cancel without a refund')) + b2('close', T('keep', 'Keep the lesson')));
      return;
    }
    if (data.error) { show(T('c-h', 'Cancel this lesson?'), '<p class="tdlg-err">' + esc(srv(data.error)) + '</p>', b2('close', T('close', 'Close'))); return; }
    if (data.success) {
      var msg = data.outcome === 'not_paid' ? T('c-unpaid', 'Booking cancelled. Nothing was charged, and your tutor has been notified.')
        : data.refunded ? T('c-refund', 'Cancelled. A full refund has been issued to your original payment method.') : T('c-done', 'Lesson cancelled.');
      show(T('c-done-h', 'Cancelled'), '<p>' + esc(msg) + '</p>', b2('close-reload', T('ok', 'OK'), 'primary'));
    }
  }
  async function runReport() {
    var ta = dlg.querySelector('textarea'), err = dlg.querySelector('.tdlg-err');
    var reason = ta ? ta.value.trim() : '';
    if (!reason) { err.textContent = T('describe', 'Please describe the problem.'); return; }
    var send = dlg.querySelector('[data-t="report-send"]'); send.disabled = true;
    var data = await call('open-dispute', { session_id: target, opener_id: ctx.uid, reason: reason });
    send.disabled = false;
    if (data.error) { err.textContent = srv(data.error); return; }
    if (root.usTrack) try { root.usTrack('issue_reported', { reporter_role: 'student', from: 'studyhq' }, { now: true }); } catch (e) {}
    show(T('rep-done-h', 'Report sent'), '<p>' + esc(T('reported', 'We’ll review it and email you. The payment stays on hold meanwhile.')) + '</p>', b2('close-reload', T('ok', 'OK'), 'primary'));
  }
  async function join(id) {
    // Open the classroom inside the click so phones don't block the new tab; classroom-join decides access.
    var w = root.open('classroom.html?session=' + encodeURIComponent(id), '_blank');
    if (!w) location.href = 'classroom.html?session=' + encodeURIComponent(id);
    var s = D.sessions.filter(function (x) { return x.id === id; })[0];
    if (!s || !s.tutor_id) return;
    try {
      await ctx.sb.from('notifications').insert({
        user_id: s.tutor_id, type: 'call_started',
        title: '📹 ' + (s.student_name || 'Your student') + ' is in the classroom',
        body: 'Your ' + (s.subject || 'lesson') + ' lesson is ready. Click to join.',
        link: 'classroom.html?session=' + id, read: false
      });
    } catch (e) { /* the classroom is already open; the notification is a courtesy */ }
  }
  function act(b, api) {
    var k = b.getAttribute('data-act'), id = b.getAttribute('data-id');
    if (D.demo && k !== 'tut-copy' && k !== 'tut-share') { if (api && api.toast) api.toast(T('demo', 'This is a preview with sample data. Nothing happens here.')); return; }
    target = id;
    if (k === 'tut-copy' || k === 'tut-share') {
      var url = refLink(); if (!url) return;
      if (k === 'tut-share' && navigator.share) { navigator.share({ title: 'Join me on UniSkilled', text: 'Use my link and we both get €10 credit on UniSkilled:', url: url }).catch(function () {}); return; }
      (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(function () { if (api && api.toast) api.toast(T('copied', 'Link copied')); }, function () { var i = document.getElementById('tutRefLink'); if (i) i.select(); });
      return;
    }
    if (k === 'tut-join') join(id);
    else if (k === 'tut-cancel') runCancel(false);
    else if (k === 'tut-resched') { if (root.UsResched) root.UsResched.open(id); }
    else if (k === 'tut-report') {
      show(T('rep-h', 'Report a problem with this lesson'),
        '<p class="tdlg-fine">' + esc(T('rep-sub', 'Tell us what happened. The tutor’s payment is held while we review it.')) + '</p><label class="tdlg-lbl" for="tdlgReason">' + esc(T('rep-what', 'What went wrong?')) + '</label><textarea id="tdlgReason" rows="4" maxlength="2000"></textarea><p class="tdlg-err" role="alert"></p>',
        b2('report-send', T('rep-send', 'Send report'), 'primary') + b2('close', T('close', 'Close')));
      setTimeout(function () { var t = dlg.querySelector('textarea'); if (t) t.focus(); }, 30);
    }
  }

  // Form submits inside the Tutoring pages (Teach on UniSkilled).
  document.addEventListener('submit', function (e) {
    var f = e.target.closest && e.target.closest('[data-tut-form="teach"]');
    if (!f) return;
    e.preventDefault(); e.stopPropagation();
    submitTeach(f, ctx && ctx.api);
  }, true);
  root.StudyTutoring = { load: load, reload: reload, view: view, act: act, counts: counts, teachMenu: teachMenu, _data: D };
})(window);

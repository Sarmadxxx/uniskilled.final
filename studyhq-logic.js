/* UniSkilled Study Campus — the workspace's logic (used by studyhq.html, tested by tests/site/studyhq-logic.test.mjs).
 *
 * Pure functions, no network, no page: they take the student's own rows and the current time and
 * return what the page shows. Keeping them here means every rule below is unit-tested.
 *
 *   courseKey()     same normalisation as public.course_key() in the database (Course Hubs)
 *   buildCourses()  one course per key, joining followed courses, exams, Study Campus items and lessons
 *   courseProgress() done / total work for a course, unsure exam topics, next deadline
 *   whatNext()      the "focus on next" pick: a fixed, explainable score, never a guess about grades
 *   weekPlan()      seven days of deadlines, planned tasks, exam revision and lessons, with minutes
 *   achievements()  verified records, platform records and self-reported items, never mixed up
 *   parseCards() / reviewNext() / reviewQueue()   review cards from the student's own notes, spaced out
 *   todayClasses() / learningRecord() / conceptMap() / searchNotes() / suggestCards() / suggestions()
 *                   the daily loop (prototype): classes, the week's record, concepts, "ask my notes", proposals
 */
(function (root) {
  'use strict';

  var DAY = 86400000;
  var DEFAULT_EST = { assignment: 240, task: 30, exam: 45 }; // minutes, used only when no estimate is set
  var MIN_SESSION = 15, MAX_SESSION = 90;

  function courseKey(s) {
    var k = String(s == null ? '' : s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
    return k || null;
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parseDay(s) { var p = String(s).slice(0, 10).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function startOfDay(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  function addDays(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function round4(x) { return Math.round(x * 10000) / 10000; }

  // When a lesson starts: starts_at when set, else its date and time (local).
  function sessionStart(s) {
    if (s.starts_at) return new Date(s.starts_at);
    if (!s.scheduled_date) return null;
    var d = parseDay(s.scheduled_date);
    var t = String(s.scheduled_time || '00:00').split(':');
    d.setHours(+t[0] || 0, +t[1] || 0, 0, 0);
    return d;
  }
  // A due date: an assignment's due_at, else the day it is planned for (end of that day).
  function dueOf(item) {
    if (item.due_at) return new Date(item.due_at);
    if (item.planned_for) { var d = parseDay(item.planned_for); d.setHours(23, 59, 0, 0); return d; }
    return null;
  }
  var LIVE_LESSON = { confirmed: 1, completed: 1, awaiting_payment: 1, pending: 1 };

  /* ---------------------------------------------------------------- courses */
  function buildCourses(input) {
    var follows = input.follows || [], exams = input.exams || [], items = input.items || [], sessions = input.sessions || [];
    var map = {}, order = [];
    function get(key, label) {
      if (!key) return null;
      if (!map[key]) { map[key] = { key: key, label: label || key, followed: false, followId: null, exams: [], items: [], sessions: [] }; order.push(key); }
      return map[key];
    }
    follows.forEach(function (f) {
      var c = get(f.course_key || courseKey(f.course_code), f.course_code);
      if (c) { c.followed = true; c.followId = f.id; c.label = f.course_code || c.label; }
    });
    exams.forEach(function (x) {
      var c = get(x.course_key || courseKey(x.course_code || x.title), x.course_code || x.title);
      if (c) c.exams.push(x);
    });
    items.forEach(function (i) {
      var k = i.course_key || courseKey(i.course_label);
      if (!k) return;
      var c = get(k, i.course_label);
      c.items.push(i);
    });
    // Lessons only join a course the student already has; other subjects are offered as suggestions.
    var suggest = {}, suggestions = [];
    sessions.forEach(function (s) {
      if (!LIVE_LESSON[s.status]) return;
      var k = courseKey(s.subject);
      if (!k) return;
      if (map[k]) map[k].sessions.push(s);
      else if (!suggest[k]) { suggest[k] = 1; suggestions.push({ key: k, label: s.subject }); }
    });
    var list = order.map(function (k) { return map[k]; });
    list.sort(function (a, b) {
      if (a.followed !== b.followed) return a.followed ? -1 : 1;
      return a.label.localeCompare(b.label);
    });
    return { list: list, byKey: map, suggestions: suggestions };
  }

  /* ---------------------------------------------------------------- progress */
  function courseProgress(course, tasksByExam, now) {
    now = now || new Date();
    var work = course.items.filter(function (i) { return i.kind === 'assignment' || i.kind === 'task'; });
    var workDone = work.filter(function (i) { return i.status === 'done'; }).length;
    var examTasks = [], unsure = {};
    course.exams.forEach(function (x) {
      (tasksByExam[x.id] || []).forEach(function (t) {
        examTasks.push(t);
        if (t.unsure && !t.done_at) unsure[t.topic] = { topic: t.topic, examId: x.id, examTitle: x.title };
      });
    });
    var examDone = examTasks.filter(function (t) { return !!t.done_at; }).length;
    var total = work.length + examTasks.length, done = workDone + examDone;
    var upcoming = [];
    work.forEach(function (i) { var d = dueOf(i); if (d && i.status !== 'done' && d >= startOfDay(now)) upcoming.push({ when: d, title: i.title, kind: i.kind, id: i.id }); });
    course.exams.forEach(function (x) { var d = parseDay(x.exam_date); if (d >= startOfDay(now)) upcoming.push({ when: d, title: x.title, kind: 'exam', id: x.id }); });
    upcoming.sort(function (a, b) { return a.when - b.when || String(a.id).localeCompare(String(b.id)); });
    var lessonsDone = course.sessions.filter(function (s) { return s.status === 'completed'; }).length;
    var nextLesson = course.sessions.map(function (s) { return { s: s, at: sessionStart(s) }; })
      .filter(function (x) { return x.at && x.at > now && x.s.status === 'confirmed'; })
      .sort(function (a, b) { return a.at - b.at; })[0] || null;
    return {
      total: total, done: done, pct: total ? Math.round(done / total * 100) : null,
      work: work.length, workDone: workDone, examTasks: examTasks.length, examDone: examDone,
      unsure: Object.keys(unsure).sort().map(function (k) { return unsure[k]; }),
      next: upcoming[0] || null, upcoming: upcoming,
      notes: course.items.filter(function (i) { return i.kind === 'note' || i.kind === 'resource'; }).length,
      lessonsDone: lessonsDone, nextLesson: nextLesson
    };
  }

  /* ---------------------------------------------------------------- what next */
  /* input: { items, exams, tasksByExam, minutesFree, now }
   * returns { state, pick, alternates, held, notes }
   *   state: 'no_items' | 'too_little_time' | 'ahead' | 'ok'
   * A candidate is one open assignment or task, or one exam topic due for revision today or earlier.
   * Score = 0.35 urgency + 0.25 weight + 0.20 pressure + 0.10 unsure topic + 0.05 momentum + 0.05 fit.
   * Ties: score, then sooner due, then higher weight, then older, then id. Same input, same answer. */
  function whatNext(input) {
    var now = input.now || new Date();
    var today = startOfDay(now);
    var minutesFree = input.minutesFree == null ? 60 : input.minutesFree;
    var exams = input.exams || [], tasksByExam = input.tasksByExam || {};
    var held = [], cands = [];

    (input.items || []).forEach(function (i) {
      if (i.kind !== 'assignment' && i.kind !== 'task') return;
      if (i.status === 'done') return;
      if (i.status === 'blocked') { held.push({ item: i, reason: 'blocked' }); return; }
      var due = dueOf(i);
      if (due && due < addDays(today, -7)) { held.push({ item: i, reason: 'long_overdue' }); return; }
      var est = i.estimate_min != null ? i.estimate_min : DEFAULT_EST[i.kind];
      cands.push({
        type: i.kind, id: String(i.id), title: i.title, course: i.course_label || null, due: due,
        weight: i.weight_pct != null ? Number(i.weight_pct) : null, remaining: Math.max(est, MIN_SESSION),
        estKnown: i.estimate_min != null, unsure: false, doing: i.status === 'doing', planned: !i.due_at && !!i.planned_for,
        created: i.created_at ? new Date(i.created_at).getTime() : 0, ref: i
      });
    });

    exams.forEach(function (x) {
      var examDay = parseDay(x.exam_date);
      if (examDay < today) return;
      var unsureTopics = {};
      (tasksByExam[x.id] || []).forEach(function (t) { if (t.unsure) unsureTopics[t.topic] = 1; });
      (tasksByExam[x.id] || []).forEach(function (t) {
        if (t.done_at) return;
        var day = parseDay(t.day);
        if (day > today) return; // only revision that is due now
        cands.push({
          type: 'exam_task', id: String(t.id), title: t.topic, course: x.course_code || x.title, due: examDay,
          weight: null, remaining: DEFAULT_EST.exam, estKnown: false, unsure: !!unsureTopics[t.topic] && (examDay - today) / DAY <= 21,
          doing: false, behind: day < today, created: t.created_at ? new Date(t.created_at).getTime() : 0, kind: t.kind, examTitle: x.title, ref: t
        });
      });
    });

    if (!cands.length && !held.length) return { state: 'no_items', pick: null, alternates: [], held: held };
    if (minutesFree < MIN_SESSION) return { state: 'too_little_time', pick: null, alternates: [], held: held };

    var scored = [];
    cands.forEach(function (c) {
      var session = Math.min(c.remaining, minutesFree, MAX_SESSION);
      if (session < MIN_SESSION) return;
      var daysLeft = c.due ? (c.due - now) / DAY : null;
      var U = c.due == null ? 0.1 : daysLeft <= 0 ? 1 : clamp(1 - daysLeft / 14, 0, 1);
      if (c.behind) U = Math.max(U, 0.9); // a revision step whose day has passed: catch up first (matches the early warning)
      var W = c.weight == null ? 0.15 : clamp(c.weight / 50, 0, 1);
      var capacityMin = c.due == null ? Infinity : Math.max(daysLeft, 0) * (input.dailyMinutes || 120);
      var P = c.due == null ? 0 : clamp(c.remaining / Math.max(capacityMin, 1), 0, 1);
      var T = c.unsure ? 1 : 0, M = c.doing ? 1 : 0, F = session >= c.remaining ? 1 : 0.6;
      var score = round4(0.35 * U + 0.25 * W + 0.20 * P + 0.10 * T + 0.05 * M + 0.05 * F + (input.pin && input.pin === c.id ? 1 : 0));
      var reasons = [];
      var calDays = c.due ? Math.round((startOfDay(c.due) - today) / DAY) : null; // calendar days, for the wording
      if (c.planned) reasons.push({ k: 'planned', days: calDays });
      else if (c.due && c.due < now) reasons.push({ k: 'overdue' });
      else if (c.due && calDays <= 14) reasons.push({ k: 'due', days: calDays });
      if (c.weight != null && c.weight >= 20) reasons.push({ k: 'weight', pct: c.weight });
      if (c.behind) reasons.push({ k: 'behind' });
      if (c.unsure) reasons.push({ k: 'unsure' });
      if (c.doing) reasons.push({ k: 'started' });
      if (P >= 1 && c.due) reasons.push({ k: 'at_risk' });
      if (!c.estKnown && c.type !== 'exam_task') reasons.push({ k: 'no_estimate' });
      scored.push({ c: c, score: score, session: session, daysLeft: daysLeft, P: P, reasons: reasons,
        factors: { urgency: round4(0.35 * U), weight: round4(0.25 * W), pressure: round4(0.20 * P), unsure: round4(0.10 * T), started: round4(0.05 * M), fit: round4(0.05 * F) } });
    });

    scored.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      var ad = a.c.due ? a.c.due.getTime() : Infinity, bd = b.c.due ? b.c.due.getTime() : Infinity;
      if (ad !== bd) return ad - bd;
      var aw = a.c.weight == null ? -1 : a.c.weight, bw = b.c.weight == null ? -1 : b.c.weight;
      if (aw !== bw) return bw - aw;
      if (a.c.created !== b.c.created) return a.c.created - b.c.created;
      return a.c.id < b.c.id ? -1 : a.c.id > b.c.id ? 1 : 0;
    });

    if (!scored.length) return { state: 'too_little_time', pick: null, alternates: [], held: held };

    var ahead = scored.every(function (s) { return s.daysLeft == null || (s.daysLeft > 7 && s.P < 0.3); }) &&
                !scored.some(function (s) { return s.c.type === 'exam_task'; });
    if (ahead) {
      var weak = scored.filter(function (s) { return s.c.unsure; })[0] || null;
      return { state: 'ahead', pick: weak ? shape(weak) : null, alternates: [], held: held };
    }

    var pick = scored[0];
    var rest = scored.slice(1);
    var other = rest.filter(function (s) { return s.c.course !== pick.c.course; });
    var alts = other.slice(0, 2);
    if (alts.length < 2) alts = alts.concat(rest.filter(function (s) { return alts.indexOf(s) === -1; }).slice(0, 2 - alts.length));
    return { state: 'ok', pick: shape(pick), alternates: alts.map(shape), held: held };

    function shape(s) {
      return { type: s.c.type, id: s.c.id, title: s.c.title, course: s.c.course, due: s.c.due, minutes: s.session,
               score: s.score, factors: s.factors, reasons: s.reasons, examTitle: s.c.examTitle || null, kind: s.c.kind || null, ref: s.c.ref };
    }
  }

  /* ---------------------------------------------------------------- week */
  function weekPlan(input) {
    var start = startOfDay(input.start || new Date());
    var days = [];
    for (var i = 0; i < 7; i++) days.push({ date: addDays(start, i), iso: iso(addDays(start, i)), entries: [], minutes: 0 });
    function slot(d) { var n = Math.round((startOfDay(d) - start) / DAY); return n >= 0 && n < 7 ? days[n] : null; }
    (input.items || []).forEach(function (it) {
      if (it.kind !== 'assignment' && it.kind !== 'task') return;
      if (it.planned_for) {
        var p = slot(parseDay(it.planned_for));
        if (p) { p.entries.push({ type: 'planned', item: it }); if (it.status !== 'done') p.minutes += it.estimate_min || DEFAULT_EST[it.kind]; }
      }
      if (it.due_at) { var dd = slot(new Date(it.due_at)); if (dd) dd.entries.push({ type: 'due', item: it }); }
    });
    var exams = input.exams || [], tasksByExam = input.tasksByExam || {};
    exams.forEach(function (x) {
      var e = slot(parseDay(x.exam_date)); if (e) e.entries.push({ type: 'exam', exam: x });
      (tasksByExam[x.id] || []).forEach(function (t) {
        var d = slot(parseDay(t.day));
        if (d) { d.entries.push({ type: 'revision', task: t, exam: x }); if (!t.done_at) d.minutes += DEFAULT_EST.exam; }
      });
    });
    (input.sessions || []).forEach(function (s) {
      if (s.status !== 'confirmed' && s.status !== 'completed') return;
      var at = sessionStart(s); if (!at) return;
      var d = slot(at); if (d) { d.entries.push({ type: 'lesson', session: s, at: at }); d.minutes += s.duration_minutes || 60; }
    });
    var rank = { exam: 0, due: 1, lesson: 2, planned: 3, revision: 4 };
    days.forEach(function (d) { d.entries.sort(function (a, b) { return rank[a.type] - rank[b.type]; }); });
    return days;
  }

  /* ---------------------------------------------------------------- achievements */
  // level: 'verified' = confirmed by UniSkilled's checks (university email)
  //        'record'   = recorded by the platform itself (lessons the tutor completed), not an academic credential
  //        'self'     = ticked off or written by the student (finished plans, assignments, own achievements);
  //                     never shown as verified
  function achievements(input) {
    var out = [];
    var user = input.user || {};
    if (user.university_email_verified) out.push({ level: 'verified', key: 'uni_email', university: (input.profile || {}).university || null });
    var done = (input.sessions || []).filter(function (s) { return s.status === 'completed'; });
    if (done.length) out.push({ level: 'record', key: 'lessons', count: done.length, minutes: done.reduce(function (a, s) { return a + (s.duration_minutes || 60); }, 0) });
    (input.exams || []).forEach(function (x) {
      var t = (input.tasksByExam || {})[x.id] || [];
      if (t.length && t.every(function (k) { return !!k.done_at; })) out.push({ level: 'self', key: 'plan_done', title: x.title });
    });
    var assignmentsDone = (input.items || []).filter(function (i) { return i.kind === 'assignment' && i.status === 'done'; }).length;
    if (assignmentsDone) out.push({ level: 'self', key: 'assignments', count: assignmentsDone });
    (input.items || []).filter(function (i) { return i.kind === 'achievement'; }).forEach(function (i) {
      out.push({ level: 'self', key: 'self', title: i.title, body: i.body || null, id: i.id, date: i.done_at || i.created_at });
    });
    return out;
  }


  /* ---------------------------------------------------------------- progress: what got done
   * Productivity is measured only from things the student really did in Study Campus: tasks and
   * assignments ticked off, deadlines met, quiz questions answered, notes written. No scores,
   * no guessing, no comparison with other students. */
  function inRange(t, a, b) { if (!t) return false; var d = new Date(t); return d >= a && d < b; }
  function weekStats(input, from) {
    var to = addDays(from, 7), items = input.items || [], log = input.log || [];
    var work = items.filter(function (i) { return i.kind === 'task' || i.kind === 'assignment'; });
    var done = work.filter(function (i) { return i.status === 'done' && inRange(i.done_at, from, to); });
    var due = items.filter(function (i) { return i.kind === 'assignment' && inRange(i.due_at, from, to) && new Date(i.due_at) <= (input.now || new Date()); });
    var onTime = due.filter(function (i) { return i.status === 'done' && i.done_at && new Date(i.done_at) <= new Date(i.due_at); });
    var quiz = 0, days = [0, 0, 0, 0, 0, 0, 0];
    function mark(t) { if (inRange(t, from, to)) days[Math.floor((startOfDay(new Date(t)) - from) / 86400000 + 0.5)] += 1; }
    log.forEach(function (l) { if (!inRange(l.at, from, to)) return; if (l.type === 'review') quiz += l.n || 0; mark(l.at); });
    done.forEach(function (i) { mark(i.done_at); });
    var notes = items.filter(function (i) { return i.kind === 'note' && inRange(i.created_at, from, to); });
    notes.forEach(function (i) { if (!log.some(function (l) { return l.type === 'note' && Math.abs(new Date(l.at) - new Date(i.created_at)) < 60000; })) mark(i.created_at); });
    var focus = log.filter(function (l) { return l.type === 'focus' && inRange(l.at, from, to); }).reduce(function (a, l) { return a + (l.minutes || 0); }, 0);
    return { done: done.length, due: due.length, onTime: onTime.length, quiz: quiz, notes: notes.length, focus: focus,
      studyDays: days.filter(function (n) { return n > 0; }).length, days: days };
  }
  function productivity(input) {
    var now = input.now || new Date(), mon = startOfWeek(now);
    var a = weekStats(Object.assign({}, input, { now: now }), mon), b = weekStats(Object.assign({}, input, { now: now }), addDays(mon, -7));
    function trend(x, y) { return x > y ? 'up' : x < y ? 'down' : 'same'; }
    return { thisWeek: a, lastWeek: b, dayOfWeek: (now.getDay() + 6) % 7,
      trend: { done: trend(a.done, b.done), quiz: trend(a.quiz, b.quiz), studyDays: trend(a.studyDays, b.studyDays), notes: trend(a.notes, b.notes) },
      empty: !a.done && !a.quiz && !a.notes && !a.due && !b.done && !b.quiz && !b.notes };
  }
  // Everything the student finished, newest first: work, revision plans, tutoring lessons and
  // things they added themselves. Each entry says where it came from.
  function accomplishments(input) {
    var out = [];
    (input.items || []).forEach(function (i) {
      if ((i.kind === 'task' || i.kind === 'assignment') && i.status === 'done' && i.done_at) out.push({ type: i.kind, title: i.title, course: i.course_label || null, at: i.done_at, onTime: i.kind === 'assignment' && i.due_at ? new Date(i.done_at) <= new Date(i.due_at) : null, source: 'ticked' });
      else if (i.kind === 'achievement') out.push({ type: 'achievement', title: i.title, body: i.body || null, at: i.done_at || i.created_at, id: i.id, source: 'self' });
      else if (i.kind === 'research' && i.status === 'done') out.push({ type: 'research', title: i.title, course: i.course_label || null, at: i.done_at || i.updated_at || i.created_at, source: 'ticked' });
    });
    (input.exams || []).forEach(function (x) {
      var t = (input.tasksByExam || {})[x.id] || [];
      if (t.length && t.every(function (k) { return !!k.done_at; })) out.push({ type: 'plan', title: x.title, at: t.map(function (k) { return k.done_at; }).sort().pop(), source: 'ticked' });
    });
    (input.sessions || []).filter(function (s) { return s.status === 'completed'; }).forEach(function (s) {
      out.push({ type: 'lesson', title: s.subject || '', minutes: s.duration_minutes || 60, at: s.completed_at || s.starts_at || s.scheduled_date, source: 'record' });
    });
    return out.filter(function (e) { return e.at; }).sort(function (x, y) { return new Date(y.at) - new Date(x.at); });
  }
  // Research the student is working on: a question or topic, its sources (links) and notes.
  function researchList(items) {
    return (items || []).filter(function (i) { return i.kind === 'research'; }).map(function (i) {
      var links = String(i.body || '').match(/https:\/\/[^\s<>"']+/g) || [];
      if (i.url && links.indexOf(i.url) < 0) links.unshift(i.url);
      return { id: i.id, title: i.title, course: i.course_label || null, done: i.status === 'done', sources: links.length, at: i.updated_at || i.created_at };
    }).sort(function (x, y) { return (x.done - y.done) || (new Date(y.at) - new Date(x.at)); });
  }

  /* ---------------------------------------------------------------- daily learning (prototype)
   * The daily loop: Plan (today's classes) -> Capture (notes after class) -> Recall (review cards
   * made from the student's own notes, spaced out) -> Reflect (the week's honest record).
   * Everything here runs without AI. Where the browser has an on-device model, the page may use it
   * to suggest extra cards; these rules are the fallback and the baseline. */
  var BOX_DAYS = [0, 1, 2, 4, 8, 16, 32]; // review box -> days until the card comes back
  var SECONDS_PER_CARD = 15;

  function hashStr(s) { var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
  function plain(s) { return String(s).replace(/\[\[([^\]\n]+)\]\]/g, '$1').replace(/\s+/g, ' ').trim(); }
  // #tags and [[links]] in a note name its concepts. Names are matched case-insensitively.
  function conceptsIn(text) {
    var out = [], seen = {}, m, re = /#([\p{L}\p{N}][\p{L}\p{N}_-]{1,40})|\[\[([^\]\n]{1,60})\]\]/gu;
    text = String(text || '');
    while ((m = re.exec(text))) {
      var label = (m[1] || m[2]).replace(/[-_]+/g, ' ').trim(), key = label.toLowerCase();
      if (key && !seen[key]) { seen[key] = 1; out.push({ key: key, label: label }); }
    }
    return out;
  }

  // Three ways to write a card in a note, so no AI is needed:
  //   Q: question  followed by  A: answer   (also "Question:/Answer:", German "F:/A:")
  //   term :: definition
  //   a sentence with {{hidden words}}       (cloze)
  function parseCards(note) {
    var lines = String(note.body || '').split(/\r?\n/), out = [], seen = {};
    var tags = conceptsIn((note.title || '') + ' ' + (note.body || '')).map(function (c) { return c.key; });
    function add(kind, front, back) {
      front = plain(front); back = plain(back);
      if (!front || !back || front.length > 300 || back.length > 600) return;
      var id = String(note.id) + ':' + hashStr(kind + '|' + front);
      if (seen[id]) return; seen[id] = 1;
      out.push({ id: id, noteId: note.id, kind: kind, front: front, back: back, course: note.course_label || null, tags: tags });
    }
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].trim(), m;
      if (!line) continue;
      if ((m = line.match(/^(?:q|question|f|frage)\s*[:.]\s*(.+)$/i))) {
        for (var j = i + 1; j < lines.length && j <= i + 3; j++) {
          var nx = lines[j].trim(), a;
          if (!nx) continue;
          if ((a = nx.match(/^(?:a|answer|antwort)\s*[:.]\s*(.+)$/i))) { add('qa', m[1], a[1]); i = j; }
          break;
        }
      } else if (line.indexOf('::') > 0) {
        var k = line.indexOf('::');
        add('term', line.slice(0, k), line.slice(k + 2));
      } else if (/\{\{[^}]+\}\}/.test(line)) {
        var hidden = []; line.replace(/\{\{([^}]+)\}\}/g, function (x, g) { hidden.push(g.trim()); return x; });
        add('cloze', line.replace(/\{\{[^}]+\}\}/g, '_____'), hidden.join(', '));
      }
    }
    return out;
  }

  // One review: knew it -> the card moves up a box and comes back later; not yet -> back to box 1 (tomorrow).
  function reviewNext(state, knew, now) {
    state = state || {};
    var box = knew ? Math.min(BOX_DAYS.length - 1, (state.box || 0) + 1) : 1;
    return { box: box, due: iso(addDays(startOfDay(now), BOX_DAYS[box])), reviews: (state.reviews || 0) + 1, right: (state.right || 0) + (knew ? 1 : 0), last: iso(startOfDay(now)) };
  }

  // Today's review: cards that are due, then up to newPerDay new cards. Before an exam (21 days or less)
  // a card of that course is brought forward so it is seen at least once more before the exam day.
  function reviewQueue(input) {
    var now = input.now || new Date(), today = startOfDay(now), todayIso = iso(today), states = input.states || {};
    var newPerDay = input.newPerDay == null ? 10 : input.newPerDay;
    var examDay = {};
    (input.exams || []).forEach(function (x) {
      var d = parseDay(x.exam_date), k = x.course_key || courseKey(x.course_code || x.title), n = Math.round((d - today) / DAY);
      if (n >= 1 && n <= 21 && (!examDay[k] || d < examDay[k])) examDay[k] = d;
    });
    var due = [], fresh = [];
    (input.cards || []).forEach(function (c) {
      var st = states[c.id], k = courseKey(c.course), ex = k && examDay[k];
      if (!st) { fresh.push({ card: c, exam: ex || null }); return; }
      var eff = st.due;
      if (ex) { var before = iso(addDays(ex, -1)); if (eff > before && st.last < before) eff = before; }
      if (eff <= todayIso) due.push({ card: c, state: st, effDue: eff, exam: ex || null });
    });
    due.sort(function (a, b) { return a.effDue < b.effDue ? -1 : a.effDue > b.effDue ? 1 : (a.state.box - b.state.box) || (a.card.id < b.card.id ? -1 : 1); });
    fresh.sort(function (a, b) { return ((a.exam ? a.exam.getTime() : Infinity) - (b.exam ? b.exam.getTime() : Infinity)) || 0; });
    var picked = fresh.slice(0, newPerDay);
    var total = due.length + picked.length;
    return { due: due.map(function (x) { return x.card; }), fresh: picked.map(function (x) { return x.card; }), waitingNew: fresh.length - picked.length, total: total, minutes: total ? Math.max(1, Math.round(total * SECONDS_PER_CARD / 60)) : 0 };
  }

  function hm(s) { var p = String(s || '0:0').split(':'); return (+p[0]) * 60 + (+p[1] || 0); }
  // Today's classes from the weekly timetable, with whether the student has captured notes since each ended.
  function todayClasses(input) {
    var now = input.now || new Date(), d0 = startOfDay(now), wd = ((now.getDay() + 6) % 7) + 1;
    var nowMin = (now - d0) / 60000;
    var notes = (input.items || []).filter(function (i) { return i.kind === 'note'; });
    return (input.timetable || []).filter(function (c) { return +c.weekday === wd; })
      .sort(function (a, b) { return hm(a.start) - hm(b.start); })
      .map(function (c) {
        var s = hm(c.start), e = hm(c.end), start = new Date(d0.getTime() + s * 60000);
        var state = nowMin >= e ? 'done' : nowMin >= s ? 'now' : 'next';
        var k = courseKey(c.course_label);
        var captured = notes.some(function (n) { return courseKey(n.course_label) === k && n.created_at && new Date(n.created_at) >= start; });
        return { id: c.id, course: c.course_label, key: k, kind: c.kind || 'Lecture', room: c.room || '', start: c.start, end: c.end, state: state, captured: captured, needsCapture: state === 'done' && !captured };
      });
  }

  // The week's honest record: days with any study, focus minutes, cards reviewed and recall rate. No streaks.
  function learningRecord(input) {
    var now = input.now || new Date(), monday = addDays(startOfDay(now), -((now.getDay() + 6) % 7));
    var days = [], byDay = {};
    for (var i = 0; i < 7; i++) { var d = addDays(monday, i); byDay[iso(d)] = { iso: iso(d), date: d, minutes: 0, cards: 0, active: false, future: d > startOfDay(now) }; days.push(byDay[iso(d)]); }
    var focus = 0, reviewed = 0, right = 0, notes = 0;
    (input.log || []).forEach(function (e) {
      var k = iso(new Date(e.at)), slot = byDay[k];
      if (!slot) return;
      slot.active = true;
      if (e.type === 'focus') { slot.minutes += e.minutes || 0; focus += e.minutes || 0; }
      if (e.type === 'review') { slot.cards += e.n || 0; reviewed += e.n || 0; right += e.right || 0; }
      if (e.type === 'note') notes += 1;
    });
    return { days: days, activeDays: days.filter(function (d) { return d.active; }).length, reviewDays: days.filter(function (d) { return d.cards > 0; }).length, focusMinutes: focus, reviewed: reviewed, recall: reviewed ? Math.round(right / reviewed * 100) : null, notes: notes };
  }

  // Concepts across notes (#tags and [[links]]) with how well their cards are held.
  function conceptMap(input) {
    var map = {}, states = input.states || {};
    (input.items || []).filter(function (i) { return i.kind === 'note'; }).forEach(function (n) {
      conceptsIn((n.title || '') + ' ' + (n.body || '')).forEach(function (c) {
        var m = map[c.key] || (map[c.key] = { key: c.key, label: c.label, notes: 0, courses: {}, cards: 0, seen: 0, boxSum: 0 });
        m.notes += 1; if (n.course_label) m.courses[n.course_label] = 1;
      });
    });
    (input.cards || []).forEach(function (card) {
      card.tags.forEach(function (t) {
        var m = map[t]; if (!m) return;
        m.cards += 1; var st = states[card.id];
        if (st) { m.seen += 1; m.boxSum += st.box; }
      });
    });
    return Object.keys(map).map(function (k) {
      var m = map[k];
      return { key: k, label: m.label, notes: m.notes, courses: Object.keys(m.courses), cards: m.cards,
        strength: m.cards ? Math.round(m.boxSum / ((BOX_DAYS.length - 1) * m.cards) * 100) : null };
    }).sort(function (a, b) { return (b.notes - a.notes) || (a.label < b.label ? -1 : 1); });
  }

  // "Ask my notes" without AI: rank notes by the question's words and return the best sentence.
  var STOP = ' the and for are was what when where which with from that this how why does into über und der die das ist wie was wann eine einer den dem des ';
  function searchNotes(items, query, limit) {
    var words = String(query || '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(function (w) { return w.length >= 3 && STOP.indexOf(' ' + w + ' ') === -1; });
    if (!words.length) return [];
    return (items || []).filter(function (i) { return i.kind === 'note' || i.kind === 'resource'; }).map(function (n) {
      var title = String(n.title || '').toLowerCase(), body = String(n.body || '');
      var lower = body.toLowerCase(), score = 0;
      words.forEach(function (w) { if (title.indexOf(w) !== -1) score += 3; var p = -1; while ((p = lower.indexOf(w, p + 1)) !== -1) score += 1; });
      var sentences = body.split(/(?<=[.!?])\s+|\n+/).filter(Boolean), best = '', bestN = 0;
      sentences.forEach(function (s) { var n2 = words.filter(function (w) { return s.toLowerCase().indexOf(w) !== -1; }).length; if (n2 > bestN) { bestN = n2; best = s; } });
      return { item: n, score: score, snippet: plain(best || body.slice(0, 160)) };
    }).filter(function (r) { return r.score > 0; }).sort(function (a, b) { return b.score - a.score; }).slice(0, limit || 5);
  }

  // Card ideas from plain sentences such as "X is Y" (the non-AI fallback for "suggest cards").
  function suggestCards(text) {
    var out = [], BAD = /^(use|using|when|if|that|this|it|there|here|you|we|they|which|what|so|but|and|or|for|wenn|dass|es|man)$/i;
    String(text || '').split(/(?<=[.!?])\s+|\n+/).forEach(function (s) {
      var m = s.trim().match(/^((?:an?|the|der|die|das|ein|eine)\s+)?([^.,;:]{2,50}?)\s+(is|are|means|refers to|ist|sind|bedeutet)\s+(.{8,240}?)[.!?]?$/i);
      if (!m || /\{\{|::|^\s*[qa]\s*:/i.test(s)) return;
      var subj = plain(m[2]), words = subj.split(' ');
      if (words.length > 5 || BAD.test(words[0]) || words.some(function (w) { return /^(when|if|that|because|wenn|weil)$/i.test(w); })) return;
      var de = /^(ist|sind|bedeutet)$/i.test(m[3]), art = m[1] ? m[1].trim().toLowerCase() + ' ' : '';
      var verb = m[3].toLowerCase();
      out.push({ front: (de ? 'Was ' + verb + ' ' : 'What ' + (verb === 'is' || verb === 'are' ? verb : 'does ' + art + subj + ' ' + (verb === 'means' ? 'mean' : 'refer to')) + ' ') + (de || verb === 'is' || verb === 'are' ? art + subj : '').trim() + '?', back: plain(m[4]) });
    });
    return out.slice(0, 5).map(function (c) { c.front = c.front.replace(/\s+\?$/, '?').replace(/\s+/g, ' '); return c; });
  }

  // Approve-first suggestions: Study Campus proposes, the student approves. Fixed rules, in this order.
  function suggestions(input) {
    var now = input.now || new Date(), today = startOfDay(now), out = [];
    (input.classes || []).filter(function (c) { return c.needsCapture; }).forEach(function (c) { out.push({ k: 'capture', id: 'capture:' + c.id, course: c.course }); });
    if (input.queue && input.queue.total) out.push({ k: 'review', id: 'review:' + iso(today), n: input.queue.total, minutes: input.queue.minutes });
    (input.exams || []).forEach(function (x) {
      var n = Math.round((parseDay(x.exam_date) - today) / DAY), tasks = (input.tasksByExam || {})[x.id] || [];
      if (n >= 0 && n <= 21 && !tasks.length) out.push({ k: 'plan', id: 'plan:' + x.id, exam: x.title, days: n });
      if (n >= 0 && n <= 14) {
        var unsure = tasks.filter(function (t) { return t.unsure && !t.done_at; }).map(function (t) { return t.topic; });
        if (unsure.length) out.push({ k: 'rescue', id: 'rescue:' + x.id + ':' + unsure[0], topic: unsure[0], course: x.course_code || x.title, days: n });
      }
    });
    var wd = now.getDay();
    if ((wd === 5 || wd === 6 || wd === 0) && !input.reflectedThisWeek) out.push({ k: 'reflect', id: 'reflect:' + iso(today) });
    var dismissed = input.dismissed || [];
    return out.filter(function (s) { return dismissed.indexOf(s.id) === -1; });
  }


  /* ---------------------------------------------------------------- timetable import (iCal / .ics)
     Campus systems (Stud.IP, TUCaN, ZEuS, campo, eKVV, Moodle) export a semester as iCal. Some send
     one weekly event with an RRULE, others one event per meeting. Either way we keep the weekly
     pattern: the same title on the same weekday at the same time, seen at least twice (or with a
     weekly RRULE) and still running in the last two weeks. One-off events whose title looks like an
     exam become suggested exam dates. Nothing is saved until the student confirms the list. */
  var EXAM_WORDS = /(?<!\p{L})(klausur|prüfung|pruefung|exam|examination|final exam|midterm|sınav|sinav|امتحان|اختبار)(?!\p{L})/iu;
  var KIND_WORDS = [
    [/(?<!\p{L})(vorlesung|lecture|vl)(?!\p{L})/iu, 'Lecture'], [/(?<!\p{L})(übung|uebung|exercise|ü|ue|tutorium|tutorial)(?!\p{L})/iu, 'Tutorial'],
    [/(?<!\p{L})(seminar|se)(?!\p{L})/iu, 'Seminar'], [/(?<!\p{L})(praktikum|lab|labor)(?!\p{L})/iu, 'Lab']
  ];
  function icsUnescape(v) { return String(v || '').replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1').replace(/\s+/g, ' ').trim(); }
  function icsDate(prop) {
    // prop = { params: 'TZID=Europe/Berlin' | 'VALUE=DATE' | '', value: '20261020T081500Z' }
    var m = String(prop.value || '').match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/);
    if (!m) return null;
    if (!m[4]) return { date: new Date(+m[1], +m[2] - 1, +m[3]), allDay: true };
    var d = m[7] ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5])) : new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
    return { date: d, allDay: false };
  }
  function parseICS(text, opts) {
    opts = opts || {};
    var now = opts.now || new Date(), recent = addDays(startOfDay(now), -14);
    var lines = String(text || '').replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n');
    var events = [], ev = null, i;
    for (i = 0; i < lines.length && events.length < 5000; i++) {
      var line = lines[i];
      if (/^BEGIN:VEVENT/i.test(line)) { ev = {}; continue; }
      if (/^END:VEVENT/i.test(line)) { if (ev) events.push(ev); ev = null; continue; }
      if (!ev) continue;
      var c = line.indexOf(':'); if (c < 1) continue;
      var head = line.slice(0, c), value = line.slice(c + 1), semi = head.indexOf(';');
      var name = (semi === -1 ? head : head.slice(0, semi)).toUpperCase(), params = semi === -1 ? '' : head.slice(semi + 1);
      if (name === 'SUMMARY' || name === 'LOCATION' || name === 'RRULE' || name === 'STATUS') ev[name] = value;
      else if (name === 'DTSTART' || name === 'DTEND') ev[name] = { params: params, value: value.trim() };
    }
    var groups = {}, exams = [], seenExam = {};
    events.forEach(function (e) {
      if (/^CANCELLED$/i.test(e.STATUS || '')) return;
      var title = icsUnescape(e.SUMMARY).slice(0, 120);
      var s = e.DTSTART && icsDate(e.DTSTART), en = e.DTEND && icsDate(e.DTEND);
      if (!title || !s) return;
      if (EXAM_WORDS.test(title) && !e.RRULE) {
        var day = iso(s.date), k = title + '|' + day;
        if (s.date >= startOfDay(now) && !seenExam[k]) { seenExam[k] = 1; exams.push({ course_label: title, date: day }); }
        return;
      }
      if (s.allDay) return;
      var end = en && !en.allDay ? en.date : new Date(s.date.getTime() + 90 * 60000);
      var wd = ((s.date.getDay() + 6) % 7) + 1, st = pad(s.date.getHours()) + ':' + pad(s.date.getMinutes()), et = pad(end.getHours()) + ':' + pad(end.getMinutes());
      var rr = String(e.RRULE || ''), weekly = /FREQ=WEEKLY/i.test(rr), last = s.date;
      if (weekly) {
        var u = rr.match(/UNTIL=(\d{8}(?:T\d{6}Z?)?)/i);
        last = u ? icsDate({ value: u[1] }).date : addDays(now, 365);
      }
      var days = [wd];
      var by = rr.match(/BYDAY=([A-Z,0-9+-]+)/i);
      if (weekly && by) {
        var map = { MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6, SU: 7 };
        days = by[1].split(',').map(function (x) { return map[x.replace(/[^A-Z]/gi, '').toUpperCase()]; }).filter(Boolean);
      }
      days.forEach(function (d) {
        var key = title.toLowerCase() + '|' + d + '|' + st + '|' + et;
        var g = groups[key] || (groups[key] = { course_label: title, weekday: d, start: st, end: et, room: icsUnescape(e.LOCATION).slice(0, 120), count: 0, weekly: false, last: last });
        g.count++; if (weekly) g.weekly = true; if (last > g.last) g.last = last;
        if (!g.room && e.LOCATION) g.room = icsUnescape(e.LOCATION).slice(0, 120);
      });
    });
    var classes = [], skipped = 0;
    Object.keys(groups).forEach(function (k) {
      var g = groups[k];
      if ((g.weekly || g.count >= 2) && g.last >= recent) {
        var kind = null; KIND_WORDS.forEach(function (kw) { if (!kind && kw[0].test(g.course_label)) kind = kw[1]; });
        classes.push({ course_label: g.course_label, kind: kind, room: g.room || null, weekday: g.weekday, start: g.start, end: g.end, count: g.count });
      } else skipped++;
    });
    classes.sort(function (a, b) { return a.weekday - b.weekday || hm(a.start) - hm(b.start); });
    exams.sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    return { classes: classes.slice(0, 300), exams: exams.slice(0, 40), events: events.length, skipped: skipped };
  }

  // Exam period: the six weeks before a student's next exam change what Today puts first.
  function examMode(input) {
    var today = startOfDay(input.now || new Date()), next = null;
    (input.exams || []).forEach(function (x) {
      var d = parseDay(x.exam_date), n = Math.round((d - today) / DAY);
      if (n >= 0 && n <= 42 && (!next || n < next.days)) next = { exam: x, days: n };
    });
    return { on: !!next, next: next };
  }

  /* ================================================================ release 2: exams & deadlines */

  // One exam list from the three places a student can give an exam date: the Exam planner (student_exams,
  // with topics and a plan), a course's exam date in Study Campus (study_courses) and a lesson booking
  // (sessions.exam_date). The same course on the same day is one exam; the planner's version wins,
  // then the course's (so "change date" still edits the course), then the lesson's.
  function mergeExams(input) {
    var out = [], byKey = {};
    function add(x, source, rank) {
      if (!x.exam_date) return;
      var date = String(x.exam_date).slice(0, 10);
      var k = (x.course_key || courseKey(x.course_code || x.title) || 'x') + '|' + date;
      var cur = byKey[k];
      if (cur) {
        if (cur.sources.indexOf(source) === -1) cur.sources.push(source);
        if (x.courseId && !cur.courseId) cur.courseId = x.courseId;
        if (rank < cur.rank) { var keep = { sources: cur.sources, courseId: cur.courseId }; for (var p in x) cur[p] = x[p]; cur.exam_date = date; cur.source = source; cur.rank = rank; cur.sources = keep.sources; cur.courseId = cur.courseId || keep.courseId; }
        return;
      }
      var e = {}; for (var q in x) e[q] = x[q];
      e.exam_date = date; e.source = source; e.rank = rank; e.sources = [source];
      e.course_key = x.course_key || courseKey(x.course_code || x.title);
      byKey[k] = e; out.push(e);
    }
    (input.planner || []).forEach(function (x) { add({ id: x.id, title: x.title, course_code: x.course_code || x.title, course_key: x.course_key, exam_date: x.exam_date, topics: x.topics || [], planned: true }, 'planner', 0); });
    (input.courses || []).forEach(function (x) { add({ id: x.id, courseId: x.courseId, title: x.title, course_code: x.course_code, course_key: x.course_key, exam_date: x.exam_date, topics: x.topics || [], planned: false }, 'course', 1); });
    (input.sessions || []).forEach(function (s) {
      if (!s.exam_date || !s.subject) return;
      add({ id: 'lesson-' + s.id, title: s.subject, course_code: s.subject, course_key: courseKey(s.subject), exam_date: s.exam_date, topics: [], planned: false }, 'lesson', 2);
    });
    out.forEach(function (e) { delete e.rank; });
    out.sort(function (a, b) { return a.exam_date < b.exam_date ? -1 : a.exam_date > b.exam_date ? 1 : String(a.id).localeCompare(String(b.id)); });
    return out;
  }

  function startOfWeek(d) { var s = startOfDay(d), w = s.getDay(); return addDays(s, w === 0 ? -6 : 1 - w); } // Monday

  // When to start an assignment: enough days at an easy pace (dailyMinutes) plus one spare day, never in the past.
  function startBy(item, opts) {
    opts = opts || {};
    var now = opts.now || new Date(), today = startOfDay(now), due = item.due_at ? new Date(item.due_at) : null;
    if (!due) return null;
    var est = item.estimate_min != null ? Number(item.estimate_min) : DEFAULT_EST[item.kind] || DEFAULT_EST.task;
    var days = Math.ceil(est / (opts.dailyMinutes || 90)) + 1;
    var d = addDays(startOfDay(due), -days);
    if (d < today) d = today;
    return { date: d, iso: iso(d), days: Math.round((d - today) / DAY), today: d.getTime() === today.getTime() };
  }

  // Every exam and assignment/task with a due date, grouped for the Exams & deadlines page.
  // Groups: overdue (up to 30 days late; older ones are counted, not listed), week (to Sunday),
  // next (next Monday to Sunday), later. Done items are left out but counted.
  function deadlineList(input) {
    var now = input.now || new Date(), today = startOfDay(now);
    var wk = startOfWeek(today), nextWk = addDays(wk, 7), after = addDays(wk, 14);
    var rows = [], doneThisWeek = 0, oldOverdue = 0;
    function group(d) { return d < now ? 'overdue' : d < nextWk ? 'week' : d < after ? 'next' : 'later'; }
    (input.items || []).forEach(function (i) {
      if ((i.kind !== 'assignment' && i.kind !== 'task') || !i.due_at) return;
      var due = new Date(i.due_at);
      if (i.status === 'done') { if (due >= wk && due < nextWk) doneThisWeek++; return; }
      if (due < addDays(today, -30)) { oldOverdue++; return; }
      var sb = startBy(i, { now: now, dailyMinutes: input.dailyMinutes });
      rows.push({ type: i.kind, id: String(i.id), title: i.title, course: i.course_label || null, courseKey: i.course_key || courseKey(i.course_label),
        due: due, days: Math.round((startOfDay(due) - today) / DAY), group: group(due), weight: i.weight_pct != null ? Number(i.weight_pct) : null,
        estimate: i.estimate_min != null ? Number(i.estimate_min) : null, status: i.status, startBy: sb && sb.days > 0 ? sb : null, ref: i });
    });
    (input.exams || []).forEach(function (x) {
      var d = parseDay(x.exam_date);
      if (d < today) return;
      var tasks = (input.tasksByExam || {})[x.id] || [];
      var done = tasks.filter(function (t) { return !!t.done_at; }).length;
      var unsure = {}; tasks.forEach(function (t) { if (t.unsure && !t.done_at) unsure[t.topic] = 1; });
      rows.push({ type: 'exam', id: String(x.id), title: x.title, course: x.course_code || x.title, courseKey: x.course_key || courseKey(x.course_code || x.title),
        due: d, days: Math.round((d - today) / DAY), group: d < nextWk ? 'week' : d < after ? 'next' : 'later', weight: null, estimate: null, status: null, startBy: null,
        plan: tasks.length ? { done: done, total: tasks.length } : null, unsure: Object.keys(unsure).sort(), ref: x });
    });
    rows.sort(function (a, b) { return a.due - b.due || (a.type === 'exam' ? -1 : 0) - (b.type === 'exam' ? -1 : 0) || a.id.localeCompare(b.id); });
    var groups = ['overdue', 'week', 'next', 'later'].map(function (g) { return { key: g, rows: rows.filter(function (r) { return r.group === g; }) }; });
    return { rows: rows, groups: groups, doneThisWeek: doneThisWeek, oldOverdue: oldOverdue,
             counts: { all: rows.length, exam: rows.filter(function (r) { return r.type === 'exam'; }).length, work: rows.filter(function (r) { return r.type !== 'exam'; }).length,
                       soon: rows.filter(function (r) { return r.group === 'overdue' || r.group === 'week'; }).length } };
  }

  // Load per week for the next few weeks: an exam counts 2, an assignment 1, a small task 0.5.
  function busyWeeks(input) {
    var now = input.now || new Date(), first = startOfWeek(now), n = input.weeks || 6, weeks = [];
    for (var i = 0; i < n; i++) weeks.push({ start: addDays(first, i * 7), iso: iso(addDays(first, i * 7)), points: 0, exams: 0, work: 0, titles: [] });
    (input.rows || []).forEach(function (r) {
      if (r.group === 'overdue') return;
      var idx = Math.floor((startOfDay(r.due) - first) / (7 * DAY));
      if (idx < 0 || idx >= n) return;
      var w = weeks[idx];
      w.points += r.type === 'exam' ? 2 : r.type === 'assignment' ? 1 : 0.5;
      if (r.type === 'exam') w.exams++; else w.work++;
      w.titles.push(r.course ? r.course + ' ' + r.title : r.title);
    });
    var max = 0, busiest = null;
    weeks.forEach(function (w, i) { w.busy = w.points >= 4; if (w.points > max) { max = w.points; busiest = i; } });
    return { weeks: weeks, max: max, busiest: max >= 3 ? busiest : null };
  }

  // Review without a backlog: at most `cap` cards today; the rest wait for days with time.
  function capReview(queue, cap) {
    cap = cap == null ? 15 : cap;
    var all = (queue.due || []).concat(queue.fresh || []);
    var today = all.slice(0, cap);
    return { cards: today, waiting: Math.max(0, all.length - cap) + (queue.waitingNew || 0), total: today.length,
             minutes: today.length ? Math.max(1, Math.round(today.length * SECONDS_PER_CARD / 60)) : 0 };
  }

  // Greeting sky: the student's own clock decides.
  function skyPeriod(hour) { return hour >= 5 && hour < 12 ? 'morning' : hour >= 12 && hour < 17 ? 'afternoon' : hour >= 17 && hour < 21 ? 'evening' : 'night'; }

  // One-line add: "EUS essay due 18 Dec 30%", "STAT exam 8.12. 10:00", "lab 4 cs102 friday".
  // Never guesses a date: without one it answers ok:false, missing:['date'] so the page can ask.
  var MONTHS = { jan: 0, feb: 1, mar: 2, mär: 2, apr: 3, may: 4, mai: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, okt: 9, nov: 10, dec: 11, dez: 11 };
  var WEEKDAYS = { mon: 1, monday: 1, mo: 1, montag: 1, tue: 2, tues: 2, tuesday: 2, di: 2, dienstag: 2, wed: 3, wednesday: 3, mi: 3, mittwoch: 3,
                   thu: 4, thur: 4, thurs: 4, thursday: 4, do: 4, donnerstag: 4, fri: 5, friday: 5, fr: 5, freitag: 5, sat: 6, saturday: 6, sa: 6, samstag: 6,
                   sun: 0, sunday: 0, so: 0, sonntag: 0 };
  function parseQuickAdd(text, opts) {
    opts = opts || {};
    var now = opts.now || new Date(), today = startOfDay(now);
    var s = ' ' + String(text || '').replace(/\s+/g, ' ').trim() + ' ';
    var out = { ok: false, kind: 'assignment', title: '', course_label: null, date: null, time: null, weight_pct: null, missing: [] };
    if (!s.trim()) { out.missing.push('title'); return out; }
    function cut(re, ok) { var mm = s.match(re); if (mm && (!ok || ok(mm))) { s = s.replace(mm[0], ' '); return mm; } return null; }
    function mon(w) { var v = MONTHS[String(w).slice(0, 3).toLowerCase()]; return v == null ? null : v; }
    function yr(y) { return y ? (y.length === 2 ? 2000 + +y : +y) : today.getFullYear(); }
    var m;
    if ((m = cut(/\s(\d{1,3})\s?%/))) { var w = +m[1]; if (w >= 0 && w <= 100) out.weight_pct = w; }
    if ((m = cut(/\s(?:at\s|um\s|@\s?)?([01]?\d|2[0-3])[:h]([0-5]\d)(?=\s)/i))) out.time = pad(+m[1]) + ':' + m[2];
    var d = null;
    if ((m = cut(/\s(\d{4})-(\d{2})-(\d{2})(?=\s)/))) d = new Date(+m[1], +m[2] - 1, +m[3]);
    else if ((m = cut(/\s(\d{1,2})\.(\d{1,2})\.(\d{2,4})?(?=\s)/))) d = new Date(yr(m[3]), +m[2] - 1, +m[1]);
    else if ((m = cut(/\s(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?=\s)/))) d = new Date(yr(m[3]), +m[2] - 1, +m[1]);
    else if ((m = cut(/\s(\d{1,2})(?:st|nd|rd|th)?\.?\s([a-zäö]{3,9})\.?(?=\s)/i, function (x) { return mon(x[2]) != null; }))) d = new Date(today.getFullYear(), mon(m[2]), +m[1]);
    else if ((m = cut(/\s([a-zäö]{3,9})\.?\s(\d{1,2})(?:st|nd|rd|th)?(?=\s)/i, function (x) { return mon(x[1]) != null; }))) d = new Date(today.getFullYear(), mon(m[1]), +m[2]);
    if (!d && cut(/\s(today|heute)(?=\s)/i)) d = today;
    if (!d && cut(/\s(tomorrow|morgen)(?=\s)/i)) d = addDays(today, 1);
    if (!d && (m = cut(/\sin\s(\d{1,3})\s(days?|tagen?|weeks?|wochen?)(?=\s)/i))) d = addDays(today, +m[1] * (/^w/i.test(m[2]) ? 7 : 1));
    if (!d && (m = s.match(/\s(?:next\s|nächsten?\s|on\s|am\s)?([a-z]{2,10})(?=\s)/gi))) {
      for (var i = 0; i < m.length && !d; i++) {
        var word = m[i].trim().split(' ').pop().toLowerCase();
        if (WEEKDAYS[word] != null && word.length >= 3) { var add = (WEEKDAYS[word] - today.getDay() + 7) % 7 || 7; d = addDays(today, add); s = s.replace(m[i], ' '); }
      }
    }
    if (d && !isNaN(d) && !/\d{4}/.test(String(text)) && d < today) d = new Date(d.getFullYear() + 1, d.getMonth(), d.getDate()); // a past day means next year
    if (d && isNaN(d)) d = null;
    if (/\s(exam|exams|klausur|prüfung|midterm|final|finals|test|oral)\s/i.test(s)) out.kind = 'exam';
    s = s.replace(/^\s(?:i have|i've got|i got|there is|ich habe)\s(?:(?:an?|my|the|eine?n?)\s)?/i, ' ').replace(/\sdue to(?=\s)/i, ' ');
    // course: a known course of the student first (full name or its letter part), else a code like "STAT 201"
    var known = (opts.courses || []).slice().sort(function (a, b) { return b.length - a.length; });
    for (var k = 0; k < known.length && !out.course_label; k++) {
      var label = known[k], esc = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s?');
      var re = new RegExp('\\s' + esc + '(?=\\s)', 'i');
      if (re.test(s)) { out.course_label = label; s = s.replace(re, ' '); break; }
      var letters = (label.match(/^[A-Za-zÄÖÜäöü]{2,6}/) || [])[0];
      if (letters && letters.length >= 2) {
        var re2 = new RegExp('\\s' + letters + '(?=\\s)', 'i');
        if (re2.test(s) && known.filter(function (o) { return o.toLowerCase().indexOf(letters.toLowerCase()) === 0; }).length === 1) { out.course_label = label; s = s.replace(re2, ' '); }
      }
    }
    if (!out.course_label && (m = cut(/\s([A-Za-z]{2,6})\s?(\d{2,4}[A-Za-z]?)(?=\s)/))) out.course_label = m[1].toUpperCase() + ' ' + m[2].toUpperCase();
    s = s.replace(/\s(due|bis|by|deadline|abgabe|on|am|at|um|is|ist|the|for|für)(?=\s)/gi, ' ').replace(/[,;:–-]+/g, ' ').replace(/\s+/g, ' ').trim();
    out.title = s ? s.charAt(0).toUpperCase() + s.slice(1) : (out.kind === 'exam' ? 'Exam' : '');
    if (d) out.date = iso(d);
    if (!out.date) out.missing.push('date');
    if (!out.title) out.missing.push('title');
    out.ok = !out.missing.length;
    return out;
  }

  // The calendar file for "Add all to my phone calendar". Exams are all-day; work is a 15-minute
  // reminder at its due time with an alert the day before. Text is escaped and lines folded (RFC 5545).
  function toICS(rows, opts) {
    opts = opts || {};
    var now = opts.now || new Date();
    function utc(d) { return d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()) + 'T' + pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + pad(d.getUTCSeconds()) + 'Z'; }
    function day(d) { return d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()); }
    function esc(v) { return String(v == null ? '' : v).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n'); }
    function fold(line) { var o = [], b = line; while (b.length > 74) { o.push(b.slice(0, 74)); b = ' ' + b.slice(74); } o.push(b); return o.join('\r\n'); }
    var L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//UniSkilled//Study Campus//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:' + esc(opts.name || 'Study Campus deadlines')];
    (rows || []).forEach(function (r) {
      if (r.group === 'overdue') return;
      var summary = (r.type === 'exam' ? 'Exam: ' : 'Due: ') + (r.course && r.title.indexOf(r.course) === -1 ? r.course + ' · ' : '') + r.title;
      L.push('BEGIN:VEVENT', 'UID:' + esc(r.type + '-' + r.id) + '@studyhq.uniskilled.com', 'DTSTAMP:' + utc(now), 'SUMMARY:' + esc(summary));
      if (r.type === 'exam') { L.push('DTSTART;VALUE=DATE:' + day(r.due), 'DTEND;VALUE=DATE:' + day(addDays(r.due, 1))); }
      else { L.push('DTSTART:' + utc(new Date(r.due.getTime() - 15 * 60000)), 'DTEND:' + utc(r.due)); }
      if (r.weight != null) L.push('DESCRIPTION:' + esc(r.weight + '% of the grade'));
      L.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + esc(summary), 'TRIGGER:-P1D', 'END:VALARM', 'END:VEVENT');
    });
    L.push('END:VCALENDAR');
    return L.map(fold).join('\r\n') + '\r\n';
  }

  // Tutors for a course, same fair ranking as course.html: rating blended with the platform average
  // (worth 3 reviews), stars only from 3 reviews; the student's own university first, then verified.
  // Only tutors who listed the course (tutor_courses) and are active and not suspended (public_tutors).
  function rankTutors(input) {
    var rows = input.rows || [], profiles = input.profiles || [], people = {}, rv = {}, all = [];
    (input.people || []).forEach(function (p) { people[p.id] = p; });
    (input.reviews || []).forEach(function (r) { (rv[r.tutor_id] = rv[r.tutor_id] || { t: 0, n: 0 }); rv[r.tutor_id].t += r.rating; rv[r.tutor_id].n++; all.push(r.rating); });
    var mean = all.length ? all.reduce(function (a, b) { return a + b; }, 0) / all.length : 4.5;
    var myUni = String(input.myUni || '').trim().toLowerCase();
    return profiles.filter(function (tp) { return tp.is_active !== false && people[tp.user_id] && rows.some(function (r) { return r.tutor_id === tp.user_id; }); })
      .map(function (tp) {
        var c = rows.filter(function (r) { return r.tutor_id === tp.user_id; })[0], s = rv[tp.user_id] || { t: 0, n: 0 };
        var uni = c.university || tp.verified_university || '';
        return { id: tp.user_id, name: people[tp.user_id].full_name || 'Tutor', avatar: tp.avatar_url || people[tp.user_id].avatar_url || null,
          course: c.course_code || c.course_name || null, grade: c.grade || null, university: uni, verified: !!tp.university_verified_at,
          mine: !!myUni && uni.trim().toLowerCase() === myUni, rate: tp.hourly_rate != null ? Number(tp.hourly_rate) : null, currency: tp.currency || 'EUR',
          reviews: s.n, stars: s.n >= 3 ? Math.round(s.t / s.n * 10) / 10 : null, score: (3 * mean + s.t) / (3 + s.n) };
      })
      .sort(function (a, b) { return (b.mine - a.mine) || ((b.verified ? 1 : 0) - (a.verified ? 1 : 0)) || (b.score - a.score) || (b.reviews - a.reviews); });
  }

  // The "Exam help" box: for the next two exams (within 6 weeks) the best real tutor match or, when
  // there is none, an "Ask for a tutor" card; plus one "Tutor this course" invite for a finished course.
  // Wording never says a student is struggling: unsure topics are only ones the student marked.
  function examHelp(input) {
    var today = startOfDay(input.now || new Date()), cards = [];
    (input.exams || []).filter(function (x) { var n = Math.round((parseDay(x.exam_date) - today) / DAY); return n >= 0 && n <= 42; })
      .slice(0, 2).forEach(function (x) {
        var key = x.course_key || courseKey(x.course_code || x.title), tutors = (input.tutorsByKey || {})[key] || [];
        var unsure = []; ((input.tasksByExam || {})[x.id] || []).forEach(function (t) { if (t.unsure && !t.done_at && unsure.indexOf(t.topic) === -1) unsure.push(t.topic); });
        var base = { exam: x, course: x.course_code || x.title, courseKey: key, days: Math.round((parseDay(x.exam_date) - today) / DAY), unsure: unsure.slice(0, 2) };
        if (tutors.length) cards.push(Object.assign({ type: 'tutor', tutor: tutors[0] }, base));
        else cards.push(Object.assign({ type: 'request', requested: (input.requested || []).indexOf(key) !== -1 }, base));
      });
    var finished = (input.finished || [])[0] || null;
    return { cards: cards, invite: finished ? { course: finished } : null };
  }

  // "How much time do you have today?": a short list that fits the time. Review comes first (it is
  // short and capped), then the explainable whatNext() pick, again and again, until the time is used
  // or four steps are planned. Nothing is invented: each step is the student's own work.

  /* ---------------------------------------------------------------- early warning
   * One calm warning at most, only when the student is really falling behind, judged from their
   * own plan, never from a guess: revision steps whose day has passed (exam in 21 days or less),
   * or three or more things that slipped in the last 7 days. The most urgent exam wins. */
  function earlyWarning(input) {
    var now = input.now || new Date(), today = startOfDay(now), weekAgo = addDays(today, -7);
    var tbe = input.tasksByExam || {}, best = null;
    (input.exams || []).forEach(function (x) {
      if (!x.exam_date) return;
      var examDay = parseDay(x.exam_date), daysLeft = Math.round((examDay - today) / DAY);
      if (daysLeft < 0 || daysLeft > 21) return;
      var tasks = tbe[x.id] || [];
      var behind = tasks.filter(function (t) { return !t.done_at && parseDay(t.day) < today; });
      if (!(behind.length >= 2 || (behind.length >= 1 && daysLeft <= 7))) return;
      var w = { kind: 'exam', title: x.title, course: x.course_code || x.title, daysLeft: daysLeft, behind: behind.length,
        open: tasks.filter(function (t) { return !t.done_at; }).length, total: tasks.length, first: behind[0].topic, firstId: String(behind[0].id), level: daysLeft <= 7 ? 'high' : 'medium' };
      if (!best || w.daysLeft < best.daysLeft) best = w;
    });
    if (best) return best;
    var slipped = (input.items || []).filter(function (i) {
      if ((i.kind !== 'task' && i.kind !== 'assignment') || i.status === 'done') return false;
      var due = i.due_at ? new Date(i.due_at) : null;
      if (due) return due < now && due >= weekAgo;
      if (i.planned_for) { var d = parseDay(i.planned_for); return d < today && d >= weekAgo; }
      return false;
    }).sort(function (a, b) { return String(a.due_at || a.planned_for).localeCompare(String(b.due_at || b.planned_for)); });
    if (slipped.length >= 3) return { kind: 'slipped', n: slipped.length, titles: slipped.slice(0, 2).map(function (i) { return i.title; }), level: 'medium' };
    return null;
  }

  function dayPlan(input) {
    var minutes = input.minutes == null ? 60 : input.minutes, left = minutes, steps = [], taken = {};
    if (input.reviewCount > 0 && input.reviewMinutes > 0 && left >= 5) {
      var rm = Math.min(input.reviewMinutes, left);
      steps.push({ type: 'review', id: 'review', title: null, n: input.reviewCount, minutes: rm, reasons: [] });
      left -= rm;
    }
    var skip = input.skip || [];
    for (var i = 0; i < 6 && steps.length < 4 && left >= MIN_SESSION; i++) {
      var items = (input.items || []).filter(function (x) { return !taken[String(x.id)] && skip.indexOf(String(x.id)) === -1; });
      var tbe = {}; Object.keys(input.tasksByExam || {}).forEach(function (k) { tbe[k] = input.tasksByExam[k].filter(function (t) { return !taken[String(t.id)] && skip.indexOf(String(t.id)) === -1; }); });
      var r = whatNext({ items: items, exams: input.exams, tasksByExam: tbe, minutesFree: left, dailyMinutes: input.dailyMinutes, now: input.now, pin: input.pin });
      if (!r.pick) break;
      taken[r.pick.id] = 1; steps.push(r.pick); left -= r.pick.minutes;
      if (r.state === 'ahead') break;
    }
    return { steps: steps, minutes: minutes, used: minutes - left };
  }

  var api = {
    dayPlan: dayPlan, earlyWarning: earlyWarning,
    mergeExams: mergeExams, startBy: startBy, deadlineList: deadlineList, busyWeeks: busyWeeks, capReview: capReview,
    skyPeriod: skyPeriod, productivity: productivity, weekStats: weekStats, accomplishments: accomplishments, researchList: researchList, parseQuickAdd: parseQuickAdd, toICS: toICS, rankTutors: rankTutors, examHelp: examHelp, startOfWeek: startOfWeek,
    courseKey: courseKey, iso: iso, parseDay: parseDay, startOfDay: startOfDay, addDays: addDays,
    sessionStart: sessionStart, dueOf: dueOf, buildCourses: buildCourses, courseProgress: courseProgress,
    whatNext: whatNext, weekPlan: weekPlan, achievements: achievements, DEFAULT_EST: DEFAULT_EST,
    conceptsIn: conceptsIn, parseCards: parseCards, reviewNext: reviewNext, reviewQueue: reviewQueue,
    todayClasses: todayClasses, learningRecord: learningRecord, conceptMap: conceptMap, searchNotes: searchNotes,
    suggestCards: suggestCards, suggestions: suggestions, BOX_DAYS: BOX_DAYS,
    parseICS: parseICS, examMode: examMode
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.StudyHQ = api;
})(typeof window !== 'undefined' ? window : globalThis);

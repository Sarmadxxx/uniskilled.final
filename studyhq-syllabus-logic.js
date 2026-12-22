/* Reads a syllabus with fixed rules (no AI, nothing leaves the device).
 *   StudySyllabusLogic.parse(lines, now) -> { weeks: [{n,title,date}], dates: [{title,date,kind,weight}], semester, starts }
 *   lines: strings; table cells are separated by a tab. Also used by tests/site/studyhq-syllabus.test.mjs. */
(function (root) {
  'use strict';
  var MONTHS = {};
  [['jan', 'january', 'januar', 'jän', 'jänner'], ['feb', 'february', 'februar'], ['mar', 'march', 'märz', 'mrz', 'maerz'], ['apr', 'april'], ['may', 'mai'], ['jun', 'june', 'juni'], ['jul', 'july', 'juli'],
    ['aug', 'august'], ['sep', 'sept', 'september'], ['oct', 'october', 'okt', 'oktober'], ['nov', 'november'], ['dec', 'december', 'dez', 'dezember']].forEach(function (l, i) { l.forEach(function (m) { MONTHS[m] = i + 1; }); });
  var MON = Object.keys(MONTHS).sort(function (a, b) { return b.length - a.length; }).join('|');
  var DAY = '(?:(?:mon|tue|tues|wed|weds|thu|thur|thurs|fri|sat|sun|mo|di|mi|do|fr|sa|so)(?:day|sday|nesday|rsday|urday)?\\.?,?\\s+)?';
  var B = '(?<![\\p{L}\\p{N}.])', E = '(?![\\p{L}\\p{N}])';
  var RX = [
    { re: new RegExp(B + '(20\\d\\d)-(\\d{1,2})-(\\d{1,2})' + E, 'iu'), f: function (m) { return [+m[1], +m[2], +m[3]]; } },
    { re: new RegExp(B + '(\\d{1,2})\\.\\s?(\\d{1,2})\\.(?:\\s?(20\\d\\d|\\d\\d))?' + E, 'iu'), f: function (m) { return [yr(m[3]), +m[2], +m[1]]; } },
    { re: new RegExp(B + '(\\d{1,2})[/-](\\d{1,2})(?:[/-](20\\d\\d|\\d\\d))' + E, 'iu'), f: function (m, us) { return us ? [yr(m[3]), +m[1], +m[2]] : [yr(m[3]), +m[2], +m[1]]; } },
    { re: new RegExp(B + '(\\d{1,2})/(\\d{1,2})' + E + '(?!\\s*(?:%|points|pts))', 'iu'), f: function (m, us) { return us ? [0, +m[1], +m[2]] : [0, +m[2], +m[1]]; } },
    { re: new RegExp(B + '(\\d{1,2})(?:st|nd|rd|th|\\.)?\\s+(?:of\\s+)?(' + MON + ')\\.?(?:,?\\s+(20\\d\\d))?' + E, 'iu'), f: function (m) { return [yr(m[3]), MONTHS[m[2].toLowerCase()], +m[1]]; } },
    { re: new RegExp(B + '(' + MON + ')\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(20\\d\\d))?' + E, 'iu'), f: function (m) { return [yr(m[3]), MONTHS[m[1].toLowerCase()], +m[2]]; } }
  ];
  function yr(s) { return !s ? 0 : s.length === 2 ? 2000 + +s : +s; }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function real(y, m, d) { var x = new Date(y, m - 1, d); return x.getMonth() === m - 1 && x.getDate() === d; }
  // First date in the text: { iso, at, end } or null. A date without a year gets the one closest to the term.
  function findDate(s, ctx) {
    var best = null;
    RX.forEach(function (r) {
      var m = r.re.exec(s); if (!m || (best && m.index >= best.at)) return;
      var p = r.f(m, ctx.us); if (!p[1] || p[1] > 12 || !p[2] || p[2] > 31) return;
      var y = p[0] || near(p[1], p[2], ctx.ref); if (y < 2015 || y > 2040 || !real(y, p[1], p[2])) return;
      best = { iso: y + '-' + pad(p[1]) + '-' + pad(p[2]), at: m.index, end: m.index + m[0].length };
    });
    return best;
  }
  function near(m, d, ref) {
    var y = ref.getFullYear(), pick = y, gap = 1e15;
    [y - 1, y, y + 1].forEach(function (c) { var g = Math.abs(new Date(c, m - 1, d) - ref); if (g < gap) { gap = g; pick = c; } });
    return pick;
  }
  var WEEK = /^\s*(?:(?:weeks?|wks?|wochen?|kw|session|sitzung|lecture|vorlesung|class|unit|einheit|topic|thema|الأسبوع|hafta)\s*(?:no\.?|nr\.?|#)?\s*(\d{1,2})|(\d{1,2})\.?\s*(?:week|woche|sitzung|vorlesung|hafta))(?:\s*(?:-|–|&|and|und|to|bis)\s*(\d{1,2}))?(?!\d)\s*[:.)\-–—|\t]*\s*/i;
  var HEAD = /\b(week|woche|wk|session|sitzung|lecture|hafta)\b|الأسبوع/i, HEADT = /\b(topics?|subjects?|contents?|themen?|inhalte?|reading|title|date|datum|konu)\b|الموضوع/i;
  var EXAM = /\b(mid[- ]?terms?|final exam(?:ination)?|finals|exam(?:ination)?|klausur|prüfung|zwischenprüfung|test)\b|اختبار|امتحان|\b(sınav|vize)\b/i;
  var WORK = /\b(assignment|homework|problem set|quiz|essay|paper|report|project|presentation|portfolio|lab report|thesis|hausarbeit|hausaufgabe|übungsblatt|referat|abgabe|projekt|ödev|due|deadline|submission|submit)\b|واجب|مشروع/i;
  var SKIP = /\b(office hours?|sprechstunde|holiday|feiertag|no class|vorlesungsfrei|printed|updated|version|registration|add\/drop|withdraw|published|edition|isbn|phone|tel)\b/i;
  var STOP = /^\s*(grading|assessment|evaluation|bewertung|prüfungsleistung|course policies|policies|attendance|academic integrity|literature|literatur|bibliography|references|required (?:text|reading)|textbooks?|learning outcomes|important dates|key dates|contact|accessibility|disclaimer)\b/i;
  function tidy(s) {
    return String(s || '').replace(/[\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').replace(/^[\s:.,;|)\-–—•·*(]+|[\s:,;|(\-–—•·*]+$/g, '').trim().slice(0, 200);
  }
  function cells(s) { return s.split(/\t+|\s\|\s|\s{4,}/).map(tidy).filter(Boolean); }
  function semester(text) {
    var m = /\b((?:winter|summer|spring|fall|autumn)\s*(?:semester|term|quarter)?|(?:winter|sommer)semester|ws|wise|ss|sose|semester\s+[12]|term\s+[123])\s*,?\s*(20\d\d(?:\s*[\/–-]\s*(?:20)?\d\d)?)/i.exec(text);
    return m ? tidy(m[0]).slice(0, 40) : null;
  }
  function weight(s) { var m = /(\d{1,3}(?:[.,]\d{1,2})?)\s?%/.exec(s); if (!m) return null; var n = +m[1].replace(',', '.'); return n > 0 && n <= 100 ? n : null; }
  function strip(s, d) { return d ? s.slice(0, d.at) + '\t' + s.slice(d.end) : s; }
  // The topic of a row: what is left after week number and date; the first real cell wins.
  var DAYNAME = /^(mon|tues?|weds?|thu(?:rs?)?|fri|sat|sun|monday|tuesday|wednesday|thursday|friday|saturday|sunday|mo|di|mi|do|fr|sa|so|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)\.?$/i;
  function topic(rest, ctx) {
    var dated = false;
    for (var i = 0; i < 3; i++) { var d = findDate(rest, ctx); if (!d || d.at > 40) break; rest = strip(rest, d); dated = true; }
    if (dated) rest = rest.replace(new RegExp('^[\\s\\t]*' + DAY, 'i'), '');
    var c = cells(rest).filter(function (x) { return /[\p{L}]{2}/u.test(x) && !DAYNAME.test(x); });
    return c[0] || '';
  }
  function parse(lines, now) {
    now = now || new Date();
    lines = (lines || []).map(function (l) { return String(l).replace(/\u00a0/g, ' ').replace(/[ ]+$/, ''); }).filter(function (l) { return l.trim(); }).slice(0, 6000);
    var all = lines.join('\n'), sem = semester(all), ym = sem && /20\d\d/.exec(sem);
    var ctx = { ref: now, us: false };
    // 10/23/2026 can only be month first; then the whole document is read that way.
    var us = 0, eu = 0; (all.match(/\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/g) || []).forEach(function (x) { var p = x.split('/'); if (+p[1] > 12 && +p[0] <= 12) us++; if (+p[0] > 12 && +p[1] <= 12) eu++; });
    ctx.us = us > eu;
    if (ym) ctx.ref = new Date(+ym[0], /summer|sommer|spring|sose|\bss\b/i.test(sem) ? 4 : 10, 15);
    var found = [];
    // 1. rows that name the week: "Week 3: Supply and demand", "3. Woche", "Session 4 | 12 Oct | …"
    lines.forEach(function (l, i) {
      var m = WEEK.exec(l); if (!m) return;
      var n = +(m[1] || m[2]), to = m[3] ? +m[3] : n; if (!n || n > 40) return;
      var rest = l.slice(m[0].length), dt = findDate(rest, ctx), t = topic(rest, ctx);
      for (var j = i + 1; !t && j < Math.min(lines.length, i + 3) && !WEEK.test(lines[j]); j++) { dt = dt || findDate(lines[j], ctx); t = topic(lines[j], ctx); }
      if (t) for (var k = n; k <= Math.min(to, n + 3); k++) found.push({ n: k, title: t, date: k === n && dt ? dt.iso : null, line: i });
    });
    // 2. a table with a header and plain numbers: "Week  Topic" then "1  Introduction"
    if (uniq(found).length < 3) {
      var best = [];
      lines.forEach(function (h, i) {
        if (!(HEAD.test(h) && HEADT.test(h) && h.length < 140)) return;
        var run = [], next = 1;
        for (var j = i + 1; j < lines.length && next <= 40; j++) {
          var m = /^\s*(\d{1,2})(?:\s*[-–]\s*(\d{1,2}))?[.):]?[\s\t]+(?=\S)/.exec(lines[j]);
          if (m && +m[1] === next) { var r = lines[j].slice(m[0].length), d = findDate(r, ctx), t = topic(r, ctx); if (t) run.push({ n: next, title: t, date: d && d.iso, line: j }); next = (m[2] ? +m[2] : next) + 1; }
          else if (STOP.test(lines[j]) && run.length > 2) break;
        }
        if (run.length > best.length) best = run;
      });
      if (best.length >= 3) found = best;
    }
    // 3. a list of dated sessions without numbers: "12 Oct  Introduction"
    if (uniq(found).length < 3) {
      var run2 = [], top = [];
      lines.forEach(function (l, i) {
        var s = l.replace(new RegExp('^\\s*' + DAY, 'i'), ''), d = findDate(s, ctx), t = d && d.at < 4 ? topic(s, ctx) : '';
        if (t && !SKIP.test(l) && (!run2.length || d.iso > run2[run2.length - 1].date)) run2.push({ title: t, date: d.iso, line: i });
        else if (t) { if (run2.length > top.length) top = run2; run2 = [{ title: t, date: d.iso, line: i }]; }
      });
      if (run2.length > top.length) top = run2;
      if (top.length >= 5) { var w0 = monday(top[0].date); found = top.map(function (x) { return { n: 1 + Math.round((monday(x.date) - w0) / 6048e5), title: x.title, date: x.date, line: x.line }; }); }
    }
    var weeks = merge(found), used = {}; weeks.length && found.forEach(function (f) { used[f.line] = 1; });
    // Exams and hand-ins: a line (or a schedule row) with a date and a word such as exam, quiz, essay.
    var shares = [], dates = [], seen = {};
    lines.forEach(function (l) { var w = weight(l), k = kindOf(l); if (w && k && l.length < 160) shares.push({ w: w, words: tidy(l.replace(/[\d.,]+\s?%/g, '')).toLowerCase() }); });
    lines.forEach(function (l, i) {
      if (l.length > 260 || SKIP.test(l) && !EXAM.test(l)) return;
      var hay = l; if (!kindOf(hay)) return;
      var d = findDate(l, ctx); if (!d && lines[i + 1] && l.length < 90 && lines[i + 1].length < 60 && !kindOf(lines[i + 1])) d = { iso: (findDate(lines[i + 1], ctx) || {}).iso, at: l.length, end: l.length };
      if (!d || !d.iso) return;
      var c = cells(strip(l.replace(WEEK, ''), l.replace(WEEK, '') === l ? d : findDate(l.replace(WEEK, ''), ctx)).replace(/\(?\s*[\d.,]+\s?%[^\t)]*\)?/g, ' ')).filter(function (x) { return kindOf(x); });
      var t = tidy((c[0] || '').replace(new RegExp('^' + DAY, 'i'), '').replace(/\b(is\s+)?(due|on|by|deadline|date|bis|am)\s*:?\s*$/i, '')); if (!t || t.length > 120) return;
      var key = t.toLowerCase() + d.iso; if (seen[key]) return; seen[key] = 1;
      var w = weight(l); if (w == null) { var s = shares.filter(function (x) { return x.words && (x.words.indexOf(t.toLowerCase()) >= 0 || t.toLowerCase().indexOf(x.words) >= 0); })[0]; w = s ? s.w : null; }
      dates.push({ title: t, date: d.iso, kind: kindOf(t), weight: w });
    });
    dates.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    var first = weeks.filter(function (w) { return w.date; })[0];
    return { weeks: weeks, dates: dates.slice(0, 30), semester: sem, starts: first ? iso(new Date(monday(first.date).getTime() - (first.n - 1) * 6048e5 + 432e5)) : null };
  }
  function kindOf(s) { var e = EXAM.exec(s), w = WORK.exec(s); return e && (!w || e.index <= w.index || /exam|klausur|midterm/i.test(e[0])) ? 'exam' : w ? 'assignment' : null; }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function monday(s) { var p = String(s).split('-'), d = new Date(+p[0], p[1] - 1, +p[2]); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return d; }
  function uniq(f) { var o = {}; f.forEach(function (x) { o[x.n] = 1; }); return Object.keys(o); }
  // One row per week: two sessions in a week are joined. A second list with the same numbers (e.g. a reading list) is ignored.
  function merge(found) {
    var by = {}, last = 0, out = [];
    found.forEach(function (f) {
      if (by[f.n] && f.n < last) return;
      last = Math.max(last, f.n);
      if (!by[f.n]) out.push(by[f.n] = { n: f.n, title: f.title, date: f.date || null });
      else { if (by[f.n].title.toLowerCase().indexOf(f.title.toLowerCase()) < 0 && by[f.n].title.length + f.title.length < 170) by[f.n].title += ' · ' + f.title; by[f.n].date = by[f.n].date || f.date || null; }
    });
    return out.sort(function (a, b) { return a.n - b.n; }).slice(0, 40);
  }
  function key(s) { return String(s == null ? '' : s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ''); }
  // "STAT 201 Statistics II" can be found as the whole name, the code alone and the name alone.
  function names(label) {
    var l = tidy(label), m = /^(\p{L}{2,8}[ -]?\d{2,5}\p{L}?)(?:\s*[-:–—]?\s+(.+))?$/iu.exec(l), out = m ? [l, m[1], m[2]] : [l], seen = {};
    return out.filter(function (x) { var k = key(x); return k && k.length >= 3 && !seen[k] && (seen[k] = 1); });
  }
  function keys(label) { return names(label).map(key); }
  // Which week is it? Dates in the plan win, then the first day of week 1. 0 = not started, > length = finished.
  function weekNow(s, now) {
    var w = s.weeks || [], today = monday(iso(now)), start = s.starts ? monday(s.starts) : null, n = null;
    w.forEach(function (x) { if (x.date && monday(x.date) <= today) n = x.n; });
    var lastDated = w.filter(function (x) { return x.date; }).pop();
    if (n != null && lastDated && lastDated.n === n && start) { var c = 1 + Math.round((today - start) / 6048e5); return Math.max(n, c - Math.max(0, Math.round((monday(lastDated.date) - start) / 6048e5) - (n - 1))); }
    if (n != null) return n;
    if (lastDated) return 0;
    return start ? Math.max(0, 1 + Math.round((today - start) / 6048e5)) : null;
  }
  var api = { parse: parse, names: names, keys: keys, key: key, weekNow: weekNow, tidy: tidy };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.StudySyllabusLogic = api;
})(typeof window !== 'undefined' ? window : globalThis);

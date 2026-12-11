/* Study Campus design C — Campus (the 2026/27 redesign).
 * A white side menu grouped Study / Tutoring / Courses that is always open on load and can be shrunk to icons
 * or hidden; a top bar; Home led by the living brain with My courses right under it; a phone tab bar; and a
 * dark mode in the brain's navy. Layout only: all data and actions come from studyhq.js, exactly as with the
 * Study Garden skin, whose screens are reused for every page this skin does not redraw yet.
 * Shown only when the student opens Study Campus with ?design=campus (remembered on that device). */
(function () {
  'use strict';
  var G = (window.StudyHQSkins || {}).garden;
  if (!G) return;

  var css = G.css.split('body[data-concept="garden"]').join('body[data-concept="campus"]') + `
body[data-concept="campus"]{background:#F5F6F3}
body[data-concept="campus"] #site-nav{display:none}
.cp{--cp-ink:#1A3763;--cp-tx:#22324F;--cp-mu:#5B6B85;--cp-ln:#E3E8F0;--cp-act:#0B6FAF;--cp-sky:#28A9E0;--cp-card:#fff;--cp-page:#F5F6F3;--cp-side:#fff;--cp-soft:#F3F6FA;
  display:flex;min-height:100vh;background:var(--cp-page);color:var(--cp-tx);font-family:Manrope,system-ui,sans-serif}
.cp *{box-sizing:border-box;min-width:0}
.cp a{color:inherit}
.cp-side{position:sticky;top:0;height:100vh;flex:none;width:248px;display:flex;flex-direction:column;padding:14px 10px;background:var(--cp-side);border-right:1px solid #E7EAEE;transition:width .25s ease;z-index:30}
.cp-brand{display:flex;align-items:center;gap:10px;height:42px;padding:0 6px;margin-bottom:6px}
.cp-logo{flex:none;width:34px;height:34px;border-radius:50%;background:radial-gradient(circle at 50% 40%,#1B4F8A,#0B1730 70%);display:grid;place-items:center;color:#9BE3FF}
.cp-brand b{display:block;font-size:15.5px;color:var(--cp-ink);white-space:nowrap}.cp-brand small{display:block;font-size:11px;color:var(--cp-mu);font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cp-ib{margin-left:auto;flex:none;width:30px;height:30px;border-radius:8px;border:1px solid var(--cp-ln);background:var(--cp-card);color:var(--cp-mu);display:grid;place-items:center;cursor:pointer}
.cp-scroll{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;scrollbar-width:thin;margin:0 -4px;padding:0 4px}
.cp-side h4{margin:14px 11px 4px;font-size:11px;font-weight:800;letter-spacing:.09em;text-transform:uppercase;color:#8A94A6;white-space:nowrap}
.cp-nav{display:flex;flex-direction:column;gap:2px}
.cp-nav a,.cp-nav button{display:flex;align-items:center;gap:12px;min-height:38px;padding:0 11px;border:0;border-radius:10px;background:none;color:#3C4B63;font:600 14px Manrope,system-ui,sans-serif;text-decoration:none;white-space:nowrap;cursor:pointer;text-align:left}
.cp-nav a:hover,.cp-nav button:hover{background:#F3F6FA}
.cp-nav a[aria-current="page"]{background:#EAF3FA;color:var(--cp-act)}
.cp-nav svg{flex:none}
.cp-n{margin-left:auto;font-size:11px;font-weight:800;padding:1px 7px;border-radius:999px;background:#E6F2FA;color:var(--cp-act)}
.cp-n.warn{background:#FDE7E4;color:#B42318}
.cp-dot{flex:none;width:9px;height:9px;border-radius:3px;margin:0 3px}
.cp-foot{margin-top:8px;padding-top:8px;border-top:1px solid #EEF1F5}
.cp.mini .cp-side{width:72px}
.cp.mini .cp-lbl,.cp.mini .cp-side h4,.cp.mini .cp-n,.cp.mini .cp-brand div{display:none}
.cp.mini .cp-brand{flex-direction:column;height:auto;gap:8px}.cp.mini .cp-ib{margin:0}
.cp.mini .cp-nav a,.cp.mini .cp-nav button{justify-content:center;padding:0}
.cp.hide .cp-side{display:none}
.cp-main{flex:1;min-width:0;display:flex;flex-direction:column}
.cp-top{position:sticky;top:0;z-index:20;display:flex;align-items:center;gap:12px;height:64px;padding:0 24px;background:color-mix(in srgb,var(--cp-page) 88%,transparent);backdrop-filter:blur(10px)}
.cp-top h1{margin:0;font-size:18px;font-weight:800;color:var(--cp-ink);letter-spacing:-.01em;white-space:nowrap}
.cp-sp{flex:1}
.cp-btn{display:inline-flex;align-items:center;gap:7px;height:38px;padding:0 14px;border-radius:10px;border:1px solid var(--cp-ln);background:var(--cp-card);color:var(--cp-ink);font:700 13.5px Manrope,system-ui,sans-serif;text-decoration:none;cursor:pointer;white-space:nowrap}
.cp-btn.pri{background:var(--cp-act);border-color:var(--cp-act);color:#fff}
.cp-sq{width:38px;padding:0;justify-content:center}
.cp .cp-av{flex:none;width:36px;height:36px;border-radius:50%;background:var(--cp-ink);color:#fff;display:grid;place-items:center;font-size:12.5px;font-weight:800;text-decoration:none}
.cp-body{flex:1;padding:0 24px 40px;max-width:1440px;width:100%}
.cp-body .gd{background:transparent}
.cp-tabbar{display:none}
.cp-scrim{display:none}
/* Home */
.cp .shqb-hud [data-act="theme"]{display:none}
.cp .shqb{margin-bottom:0}
.cp-sec{display:flex;align-items:center;gap:10px;margin:26px 2px 12px;flex-wrap:wrap}
.cp-sec h2{margin:0;font-size:18px;font-weight:800;color:var(--cp-ink);letter-spacing:-.01em}
.cp-sec .m{color:var(--cp-mu);font-size:13px}
.cp-sec>a{margin-left:auto}
.cp-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:12px}
.cp-card{position:relative;display:flex;flex-direction:column;gap:2px;padding:16px;border-radius:18px;background:var(--cp-card);border:1px solid #E7EAEE;text-decoration:none;transition:transform .2s,box-shadow .2s}
.cp-card:hover{transform:translateY(-2px);box-shadow:0 12px 30px rgba(14,31,61,.08)}
.cp-pl{width:30px;height:30px;border-radius:50%;margin-bottom:8px;background:radial-gradient(circle at 35% 30%,rgba(255,255,255,.55),transparent 45%),var(--c);box-shadow:0 0 0 4px color-mix(in srgb,var(--c) 16%,transparent)}
.cp-card b{font-size:15px;color:var(--cp-ink)}.cp-card small{font-size:12.5px;color:var(--cp-mu)}
.cp-bar{display:block;height:5px;border-radius:9px;background:#EDF1F6;margin:8px 0 4px;overflow:hidden}.cp-bar i{display:block;height:100%;border-radius:9px;background:var(--c)}
.cp-card.add{align-items:center;justify-content:center;border:1.5px dashed #C9D6E5;background:transparent;color:var(--cp-act);font-weight:800;min-height:136px;cursor:pointer;font-family:inherit;font-size:14px}
.cp-cols{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:16px;margin-top:16px}
.cp-panel{background:var(--cp-card);border:1px solid #E7EAEE;border-radius:20px;padding:18px}
.cp-panel h2{display:flex;align-items:center;gap:8px;margin:0 0 6px;font-size:15.5px;font-weight:800;color:var(--cp-ink)}
.cp-panel h2 a{margin-left:auto;font-size:13px;font-weight:700;color:var(--cp-act);text-decoration:none}
.cp-steps{list-style:none;margin:0;padding:0}
.cp-steps li{display:flex;align-items:center;gap:12px;padding:10px 0;border-bottom:1px solid #F0F2F5}
.cp-steps li:last-child{border:0}
.cp-steps .tx{flex:1;min-width:0}.cp-steps b{display:block;font-size:14px;color:var(--cp-ink)}.cp-steps small{font-size:12.5px;color:var(--cp-mu)}
.cp-steps .mn{font-size:12.5px;color:var(--cp-mu);font-weight:700;white-space:nowrap}
.cp-go{display:grid;place-items:center;width:30px;height:30px;border-radius:9px;background:var(--cp-act);color:#fff;flex:none}
.cp-rows{list-style:none;margin:0;padding:0}
.cp-rows li{display:flex;gap:12px;align-items:center;padding:10px 0;border-bottom:1px solid #F0F2F5}.cp-rows li:last-child{border:0}
.cp-d{flex:none;width:40px;text-align:center;font-size:11px;font-weight:800;color:var(--cp-mu);line-height:1.15}.cp-d b{display:block;font-size:19px;color:var(--cp-ink)}
.cp-rows .tx b{display:block;font-size:14px;color:var(--cp-ink)}.cp-rows .tx small{font-size:12.5px;color:var(--cp-mu)}
.cp-rows li.late .tx small{color:#B42318}
.cp-tag{margin-left:auto;font-size:11px;font-weight:800;padding:2px 8px;border-radius:999px;background:#FFF1D6;color:#8A5A00}
.cp-muted{color:var(--cp-mu);font-size:13.5px}
@media (max-width:1100px){.cp-cols{grid-template-columns:1fr}}
@media (max-width:760px){
  .cp-side{position:fixed;top:0;bottom:0;left:0;width:min(300px,86vw)!important;transform:translateX(-105%);transition:transform .3s ease;box-shadow:20px 0 50px rgba(14,31,61,.2);display:flex!important}
  .cp.open .cp-side{transform:none}
  .cp .cp-lbl,.cp .cp-side h4,.cp .cp-n,.cp .cp-brand div{display:revert!important}
  .cp .cp-nav a,.cp .cp-nav button{justify-content:flex-start!important;padding:0 11px!important}
  .cp-brand .cp-ib{display:none}
  .cp.open .cp-scrim{display:block;position:fixed;inset:0;background:rgba(14,22,40,.35);z-index:25}
  .cp-top{padding:0 14px;height:58px}.cp-top h1{font-size:16.5px}
  .cp-top .cp-hide-ph{display:none}
  .cp-body{padding:0 12px 96px}
  .cp-cards{grid-template-columns:repeat(2,minmax(0,1fr))}
  .cp-tabbar{display:flex;position:fixed;left:0;right:0;bottom:0;z-index:20;justify-content:space-around;padding:6px 6px calc(8px + env(safe-area-inset-bottom));background:rgba(255,255,255,.94);backdrop-filter:blur(12px);border-top:1px solid var(--cp-ln)}
  .cp-tabbar a,.cp-tabbar button{position:relative;flex:1;display:flex;flex-direction:column;align-items:center;gap:2px;min-height:48px;border:0;background:none;color:#5B6B85;font:700 10.5px Manrope,system-ui,sans-serif;text-decoration:none;cursor:pointer}
  .cp-tabbar [aria-current="page"]{color:var(--cp-act)}
  .cp-tabbar .cp-n{position:absolute;top:0;left:calc(50% + 6px);margin:0;background:#D9534F;color:#fff;font-size:9.5px;padding:0 5px;line-height:15px}
}
@media (prefers-reduced-motion:reduce){.cp *{transition:none!important}}
/* Dark mode: the brain's navy, cards one shade lighter */
html[data-theme="dark"] body[data-concept="campus"]{background:#0A1630}
html[data-theme="dark"] .cp{--cp-ink:#EEF5FF;--cp-tx:#C9D6EA;--cp-mu:#8FA3C1;--cp-ln:rgba(155,227,255,.12);--cp-card:#10224A;--cp-side:#091530;--cp-soft:rgba(155,227,255,.07);
  --cp-page:#0A1630;background:radial-gradient(90% 60% at 50% -5%,#15305F 0%,rgba(21,48,95,0) 70%),linear-gradient(180deg,#0C1A36 0%,#0A1630 50%,#08122A 100%)}
html[data-theme="dark"] .cp-side{border-color:rgba(155,227,255,.08)}
html[data-theme="dark"] .cp-nav a,html[data-theme="dark"] .cp-nav button{color:#B7C6DD}
html[data-theme="dark"] .cp-nav a:hover,html[data-theme="dark"] .cp-nav button:hover{background:rgba(155,227,255,.07)}
html[data-theme="dark"] .cp-nav a[aria-current="page"]{background:rgba(40,169,224,.16);color:#9BE3FF}
html[data-theme="dark"] .cp-foot{border-color:rgba(155,227,255,.1)}
html[data-theme="dark"] :is(.cp-card,.cp-panel){background:linear-gradient(180deg,#112650,#0F2147);border-color:rgba(155,227,255,.1)}
html[data-theme="dark"] :is(.cp-steps li,.cp-rows li){border-color:rgba(155,227,255,.09)}
html[data-theme="dark"] .cp-bar{background:rgba(155,227,255,.12)}
html[data-theme="dark"] .cp .cp-av{background:linear-gradient(135deg,#9BE3FF,#28A9E0);color:#04121F}
html[data-theme="dark"] .cp-n{background:rgba(40,169,224,.18);color:#9BE3FF}
html[data-theme="dark"] .cp-tabbar{background:rgba(9,21,48,.95);border-color:rgba(155,227,255,.1)}
html[data-theme="dark"] .cp-tabbar a,html[data-theme="dark"] .cp-tabbar button{color:#8FA3C1}
html[data-theme="dark"] .cp-tabbar [aria-current="page"]{color:#7FD3FF}
html[data-theme="dark"] .cp .gd{--bg:#0B1A3A;--card:#10224A;--ink:#EEF5FF;--ink2:#C9D6EA;--muted:#8FA3C1;--line:rgba(155,227,255,.12)}
html[data-theme="dark"] body[data-concept="campus"]{--d-ink:#EEF5FF;--d-ink2:#C9D6EA;--d-muted:#8FA3C1;--d-line:rgba(155,227,255,.12);--d-surface:#10224A;--d-field:#0B1A3A}
`;

  /* UI state that must survive re-renders (studyhq.js redraws the whole shell on every change). */
  var st = window.__cpState || (window.__cpState = { mini: false, hide: false, open: false });

  function cls() { return 'cp' + (st.mini ? ' mini' : '') + (st.hide ? ' hide' : '') + (st.open ? ' open' : ''); }
  function root() { return document.querySelector('.cp'); }
  if (!window.__cpBound) {
    window.__cpBound = true;
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-cp]');
      if (!b) { if (st.open && e.target.closest && e.target.closest('.cp-side a')) { st.open = false; var r0 = root(); if (r0) r0.className = cls(); } return; }
      var k = b.getAttribute('data-cp');
      if (k === 'mini') st.mini = !st.mini;
      else if (k === 'menu') { if (window.innerWidth <= 760) st.open = true; else st.hide = !st.hide; }
      else if (k === 'close') st.open = false;
      var r = root(); if (r) r.className = cls();
      var mb = document.querySelector('[data-cp="menu"]'); if (mb) mb.setAttribute('aria-expanded', String(window.innerWidth <= 760 ? st.open : !st.hide));
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && st.open) { st.open = false; var r = root(); if (r) r.className = cls(); } });
    window.addEventListener('hashchange', function () { st.open = false; });
  }

  function shell(a, nav) {
    var p = nav.profile || {}, u = nav.user || {};
    var byId = function (id) { return nav.items.filter(function (n) { return n.id === id; })[0]; };
    var tc = a.tutoring ? a.tutoring() : { pay: 0, unread: 0, isTutor: false, ready: false };
    var link = function (n, label, icon) {
      if (!n) return '';
      var c = n.count ? '<span class="cp-n' + (n.warn ? ' warn' : '') + '">' + n.count + '</span>' : '';
      return '<a href="' + n.href + '" title="' + a.esc(label || n.label) + '"' + (n.current ? ' aria-current="page"' : '') + '>' + a.ic(icon || n.icon, 19) + '<span class="cp-lbl">' + a.esc(label || n.label) + '</span>' + c + '</a>';
    };
    var ext = function (href, icon, label, count, warn) { return '<a href="' + href + '" title="' + a.esc(label) + '">' + a.ic(icon, 19) + '<span class="cp-lbl">' + a.esc(label) + '</span>' + (count ? '<span class="cp-n' + (warn ? ' warn' : '') + '">' + count + '</span>' : '') + '</a>'; };
    var study = link(byId('overview'), a.T('nav.home', 'Home')) + link(byId('courses'), a.T('cp.courses', 'My courses')) + link(byId('companion'), a.T('cp.ai', 'Campus AI')) + link(byId('learn')) +
      link(byId('library')) + link(byId('assignments'), a.T('cp.deadlines', 'Deadlines & exams')) + link(byId('planner')) + link(byId('progress'));
    var sess = byId('sessions');
    var tutoring = ext('find-tutors.html', 'search', a.T('find-a-tutor', 'Find a tutor')) + link(sess, a.T('cp.lessons', 'My lessons')) + link(byId('requests'), a.T('cp.requests', 'Requests')) +
      ext('messages.html', 'chat', a.T('nav.messages', 'Messages'), tc.unread) + ext('group-sessions.html', 'users', a.T('nav.groups', 'Group sessions'));
    var courses = nav.courses.map(function (c) { return '<a href="' + c.href + '" title="' + a.esc(c.label) + '"' + (c.current ? ' aria-current="page"' : '') + '><span class="cp-dot" style="background:' + c.color + '"></span><span class="cp-lbl">' + a.esc(c.label) + '</span></a>'; }).join('') +
      '<button type="button" data-act="add-course" title="' + a.esc(a.T('add-course', 'Add a course')) + '" style="color:var(--cp-act)">' + a.ic('plus', 18) + '<span class="cp-lbl">' + a.esc(a.T('add-course', 'Add a course')) + '</span></button>';
    var foot = link(byId('refer')) + (tc.isTutor ? ext('tutor-dashboard.html?mode=tutor', 'cap', a.T('nav.tutor-dash', 'Tutor Dashboard')) : (tc.ready ? link(byId('teach')) : '')) + link(byId('settings'));
    var cur = nav.items.filter(function (n) { return n.current; })[0];
    var title = nav.route.name === 'overview' ? a.T('nav.home', 'Home') : nav.route.name === 'course' ? a.T('cp.courses', 'My courses') : cur ? ({ companion: a.T('cp.ai', 'Campus AI'), assignments: a.T('cp.deadlines', 'Deadlines & exams'), sessions: a.T('cp.lessons', 'My lessons'), courses: a.T('cp.courses', 'My courses') }[cur.id] || cur.label) : 'Study Campus';
    var name = String(u.full_name || p.full_name || '').trim();
    var initials = name ? name.split(/\s+/).map(function (w) { return w.charAt(0); }).join('').slice(0, 2).toUpperCase() : '';
    var dark = document.documentElement.getAttribute('data-theme') === 'dark';
    var learn = byId('learn'), r = nav.route.name;
    var tab = function (href, icon, label, on, n) { return '<a href="' + href + '"' + (on ? ' aria-current="page"' : '') + '>' + a.ic(icon, 22) + '<span>' + a.esc(label) + '</span>' + (n ? '<span class="cp-n">' + n + '</span>' : '') + '</a>'; };
    var tabbar = tab('#/overview', 'home', a.T('nav.home', 'Home'), r === 'overview') + tab('#/courses', 'book', a.T('courses', 'Courses'), r === 'courses' || r === 'course') +
      tab('#/learn', 'brain', a.T('nav.quiz', 'Quiz me'), r === 'learn', learn && learn.count) + tab('#/companion', 'spark', a.T('cp.ai', 'Campus AI'), r === 'companion') +
      '<button type="button" data-cp="menu" aria-label="' + a.esc(a.T('cp.more', 'More')) + '">' + a.ic('more', 22) + '<span>' + a.esc(a.T('cp.more', 'More')) + '</span></button>';
    return '<div class="' + cls() + '">' +
      '<aside class="cp-side" aria-label="Study Campus"><div class="cp-brand"><span class="cp-logo">' + a.ic('campus', 20) + '</span><div><b>Study Campus</b><small>' + a.esc(p.university || 'UniSkilled') + '</small></div>' +
      '<button type="button" class="cp-ib" data-cp="mini" aria-label="' + a.esc(a.T('cp.shrink', 'Shrink the menu to icons')) + '" title="' + a.esc(a.T('cp.shrink', 'Shrink the menu to icons')) + '">' + a.ic(st.mini ? 'arrow' : 'grid', 15) + '</button></div>' +
      '<div class="cp-scroll"><h4>' + a.esc(a.T('grp-study', 'Study')) + '</h4><nav class="cp-nav" aria-label="' + a.esc(a.T('grp-study', 'Study')) + '">' + study + '</nav>' +
      '<h4>' + a.esc(a.T('grp-tutoring', 'Tutoring')) + '</h4><nav class="cp-nav" aria-label="' + a.esc(a.T('grp-tutoring', 'Tutoring')) + '">' + tutoring + '</nav>' +
      '<h4>' + a.esc(a.T('my-courses', 'My courses')) + '</h4><nav class="cp-nav" aria-label="' + a.esc(a.T('my-courses', 'My courses')) + '">' + courses + '</nav></div>' +
      '<nav class="cp-nav cp-foot" aria-label="' + a.esc(a.T('grp-account', 'Account')) + '">' + foot + '</nav></aside><div class="cp-scrim" data-cp="close"></div>' +
      '<div class="cp-main"><header class="cp-top"><button type="button" class="cp-btn cp-sq" data-cp="menu" aria-expanded="' + !st.hide + '" aria-label="' + a.esc(a.T('cp.menu', 'Show or hide the menu')) + '" title="' + a.esc(a.T('cp.menu', 'Show or hide the menu')) + '">' + a.ic('grid', 18) + '</button>' +
      '<h1>' + a.esc(title) + '</h1><span class="cp-sp"></span>' +
      '<button type="button" class="cp-btn cp-sq" data-act="theme" role="switch" aria-checked="' + dark + '" aria-label="' + a.esc(a.T('dark-mode', 'Dark mode')) + '" title="' + a.esc(dark ? a.T('br.light', 'Light mode') : a.T('br.dark', 'Dark mode')) + '">' + a.ic(dark ? 'sun' : 'moon', 18) + '</button>' +
      '<button type="button" class="cp-btn pri" data-act="quick-capture">' + a.ic('plus', 16) + '<span class="cp-hide-ph">' + a.esc(a.T('capture-h', 'Quick add')) + '</span></button>' +
      '<a class="cp-av" href="#/settings" aria-label="' + a.esc(a.T('nav.settings', 'Settings')) + '">' + (initials ? a.esc(initials) : a.ic('user', 17)) + '</a></header>' +
      '<main id="main" tabindex="-1" class="cp-body"><div class="gd"><!--VIEW--></div></main></div>' +
      '<nav class="cp-tabbar" aria-label="Study Campus">' + tabbar + '</nav></div>';
  }

  /* Home: the brain first, My courses right under it, then today's plan and what is coming up. */
  function brainHero(a, m, line) {
    var t = m.term;
    var tw = !t ? '' : t.before ? a.T('term-starts-s', 'Starts {{d}}', { d: a.fmt(t.start, { day: 'numeric', month: 'short' }) }) : t.after ? a.T('term-over', 'Term finished') : a.T('week-of-n', 'Week {{w}} of {{n}}', { w: t.week, n: t.weeks });
    return '<section class="shqb" data-brain><div class="shqb-greet"><div class="date">' + a.esc(m.dateText) + (tw ? ' · ' + a.esc(tw) : '') + '</div><h1>' + a.esc(m.greet + (m.first ? ', ' + m.first : '') + '.') + '</h1><p>' + a.esc(line) + '</p></div></section>';
  }
  function nextText(a, p) {
    if (!p.next) return a.T('all-calm', 'All calm here');
    return p.next.kind === 'exam' ? a.T('exam-on', 'Exam {{d}}', { d: a.relDay(p.next.when) }) : p.next.title + ' · ' + a.relDay(p.next.when);
  }
  function courseCards(a, list) {
    var cards = list.map(function (c) {
      var p = c.p;
      return '<a class="cp-card" style="--c:' + c.color + '" href="' + c.href + '"><span class="cp-pl"></span><b>' + a.esc(c.label) + '</b>' +
        '<small>' + a.esc(p.total ? a.T('done-of', '{{d}} of {{t}} done', { d: p.done, t: p.total }) : a.T('nothing-yet', 'Nothing added yet')) + '</small>' +
        '<span class="cp-bar" role="img" aria-label="' + a.esc(p.pct == null ? a.T('no-work', 'No work yet') : a.T('pct-done', '{{n}}% done', { n: p.pct })) + '"><i style="width:' + (p.pct || 0) + '%"></i></span><small>' + a.esc(nextText(a, p)) + '</small></a>';
    }).join('');
    return '<div class="cp-sec"><h2>' + a.esc(a.T('my-courses', 'My courses')) + '</h2><span class="m">' + a.esc(list.length ? a.T('cp.courses-sub', 'Open one to see everything in it') : a.T('no-courses-sub', 'Each course gets its own space for assignments, exams, notes and tutoring.')) + '</span>' +
      (list.length ? '<a class="cp-btn" href="#/courses">' + a.ic('book', 16) + a.esc(a.T('all-courses', 'All courses')) + '</a>' : '') + '</div>' +
      '<div class="cp-cards">' + cards + '<button type="button" class="cp-card add" data-act="add-course">' + a.ic('plus', 22) + a.esc(a.T('add-course', 'Add a course')) + '</button></div>';
  }
  function stepRow(a, s) {
    var ctl;
    if (s.type === 'review') ctl = '<a class="cp-go" href="#/learn" aria-label="' + a.esc(a.T('start-review', 'Start Quiz me')) + '">' + a.ic('arrow', 14) + '</a>';
    else if (s.type === 'exam_task') ctl = '<a class="shq-check" href="exam-planner.html" aria-label="' + a.esc(a.T('tick-in-planner', 'Tick “{{t}}” in the Exam planner', { t: s.title })) + '"></a>';
    else ctl = a.checkbox('done', s.id, false, a.T('mark-done', 'Mark “{{t}}” done', { t: s.title }), !a.S.itemsReady);
    var title = s.type === 'exam_task' ? a.T('revise-topic', 'Revise {{t}}', { t: s.title }) : s.title;
    var sub = [s.course, s.why].filter(Boolean).join(' · ');
    return '<li>' + ctl + '<div class="tx"><b>' + a.esc(title) + '</b>' + (sub ? '<small>' + a.esc(sub) + '</small>' : '') + '</div><span class="mn">' + a.esc(a.mins(s.minutes)) + '</span></li>';
  }
  function todayPanel(a, m) {
    var T = m.today, f = m.focus, d = m.daily;
    var classes = d && d.ready ? (d.classes || []).filter(function (x) { return x.state !== 'done'; }) : [];
    var cls = classes.map(function (c) { return '<li><span class="cp-d"><b style="font-size:13px;color:var(--cp-act)">' + a.esc(c.start) + '</b></span><div class="tx"><b>' + a.esc(c.course) + '</b><small>' + a.esc((c.start || '') + (c.end ? '–' + c.end : '') + (c.room ? ' · ' + c.room : '')) + '</small></div>' + (c.state === 'now' ? '<span class="cp-tag" style="background:#EAF3FA;color:var(--cp-act)">' + a.esc(a.T('cp.now', 'Now')) + '</span>' : '') + '</li>'; }).join('');
    var steps = T.plan.steps.map(function (s) { return stepRow(a, s); }).join('');
    var body = cls || steps ? '<ul class="cp-steps">' + cls + steps + '</ul>' : '<p class="cp-muted">' + a.esc(f.message || a.T('wn.none', 'Nothing to plan yet. Add your first assignment or exam and Study Campus will suggest what to do next.')) + '</p>' +
      (f.state === 'no_items' ? '<p style="margin-top:10px"><a class="cp-btn pri" href="#/assignments">' + a.esc(a.T('add-deadline', 'Add a deadline')) + '</a></p>' : '');
    return '<section class="cp-panel"><h2>' + a.esc(a.T('today', 'Today')) + '<a href="#/planner">' + a.esc(a.T('planner', 'Planner')) + '</a></h2>' + body + '</section>';
  }
  function comingPanel(a, list) {
    var rows = list.slice(0, 6).map(function (e) {
      var sub = [e.late ? a.T('overdue', 'Overdue') : null, e.type === 'exam' ? a.T('exam', 'Exam') : e.course, e.weight ? a.T('weight', '{{n}}% of grade', { n: e.weight }) : null].filter(Boolean).join(' · ');
      return '<li class="' + (e.late ? 'late' : '') + '"><span class="cp-d">' + a.esc(a.fmt(e.at, { weekday: 'short' })) + '<b>' + e.at.getDate() + '</b></span><div class="tx"><b>' + a.esc(e.title) + '</b><small>' + a.esc(sub) + '</small></div>' + (e.type === 'exam' ? '<span class="cp-tag">' + a.esc(a.T('exam', 'Exam')) + '</span>' : '') + '</li>';
    }).join('');
    return '<section class="cp-panel"><h2>' + a.esc(a.T('coming-up', 'Coming up')) + '<a href="#/assignments">' + a.esc(a.T('all-deadlines', 'All deadlines')) + '</a></h2>' +
      (rows ? '<ul class="cp-rows">' + rows + '</ul>' : '<p class="cp-muted">' + a.esc(a.T('nothing-14', 'Nothing due in the next two weeks.')) + '</p>') + '</section>';
  }
  function overview(a, m) {
    var T = m.today;
    var line = T.left ? a.T(T.left === 1 ? 'one-thing' : 'n-things', T.left === 1 ? 'One thing to do today.' : '{{n}} things to do today.', { n: T.left }) : a.T('calm-day', 'Nothing urgent today. A good moment to get ahead.');
    var hero = a.brainOn && a.brainOn() ? brainHero(a, m, line) : G.views.overview(a, m).split('<div class="gd-home">')[0];
    return hero + a.storageNotice() + courseCards(a, m.courses) + '<div class="cp-cols">' + todayPanel(a, m) + comingPanel(a, m.upcoming) + '</div>';
  }

  var views = {};
  Object.keys(G.views).forEach(function (k) { views[k] = G.views[k]; });
  views.overview = overview;

  window.StudyHQSkins.campus = { id: 'campus', name: 'Campus', palette: ['#0B6FAF', '#B45309', '#7A3E9D', '#2F7D32', '#C2185B', '#00838F', '#5D4037', '#3949AB'], css: css, shell: shell, views: views,
    // Names of the brain's six destinations, matching this skin's menu.
    brainNames: { learning: 'My courses', ai: 'Campus AI', practice: 'Quiz me', exams: 'Deadlines & exams', journey: 'My journey', together: 'Tutors' },
    brainKeys: { learning: 'cp.courses', ai: 'cp.ai', practice: 'nav.quiz', exams: 'cp.deadlines', journey: 'br.journey', together: 'cp.tutors' } };
})();

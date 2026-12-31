/* The one Study Campus menu. Groups open beside it; on phones they open in place.
 *   CampusMenu.html(m)   used by studyhq.js. m = { cur, base, isTutor, ready, courses, files, due, pay, unread, waiting, groups }  (groups: this tutor has group sessions, so the menu lists them)
 * On Messages and the tutor pages this file also puts the menu at the left, the campus picture behind the page and
 * the page itself on a sheet:  <script src="campus-menu.js" data-frame></script>  right after site-nav.js (styles: quad.css).
 * Those pages have no Study Campus data; the numbers are the ones Study Campus showed last, kept on this device. */
window.CampusMenu = (function () {
  'use strict';
  const KEY = 'sb-orghkbbohnabcietidiv-auth-token', LAST = 'shq_menu_last', wide = matchMedia('(min-width:761px)'), mouse = matchMedia('(hover:hover) and (min-width:761px)');
  const T = (k, en) => window.I18N ? window.I18N.t(k, en) : en;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  let open = '', y = 0, away = 0;
  const ICON = {
    home: '<path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z"/>',
    ai: '<path d="M12 2.5 14.5 9.5 21.5 12 14.5 14.5 12 21.5 9.5 14.5 2.5 12 9.5 9.5z"/><path d="M20 2v4m-2-2h4"/>',
    today: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    study: '<path d="M12 6.5C10 5 7 4.5 3.5 4.5v13.5c3.5 0 6.5.5 8.5 2 2-1.5 5-2 8.5-2V4.5C17 4.5 14 5 12 6.5zM12 6.5V20"/>',
    tutoring: '<path d="M2.5 9.5L12 5l9.5 4.5L12 14zM6.5 11.5V16c1.5 1.5 3.5 2 5.5 2s4-.5 5.5-2v-4.5M21.5 9.5V15"/>',
    teaching: '<path d="M3.5 4.5h17v11h-17zM12 15.5V18M8 20.5l4-2.5 4 2.5M7.5 8.5h6M7.5 11.5h9"/>',
    plan: '<path d="M4 6h16v14H4zM4 10.5h16M8.5 3.5V7M15.5 3.5V7"/>',
    messages: '<path d="M4 5h16v11.5h-8.5L7 20v-3.5H4z"/>',
    dark: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>',
    settings: '<path d="M4 7.5h9M18 7.5h2M4 16.5h2M11 16.5h9"/><circle cx="15.5" cy="7.5" r="2.5"/><circle cx="8.5" cy="16.5" r="2.5"/>'
  };
  const row = (icon, title) => '<span><svg viewBox="0 0 24 24" aria-hidden="true">' + ICON[icon] + '</svg>' + esc(title) + '</span>';

  function html(m) {
    const at = '#/' + m.cur, base = m.base || '';
    const link = (url, title, n, ask, icon) => '<a href="' + esc((url[0] === '#' ? base : '') + url) + '"' + (url === at || url === m.cur ? ' aria-current="page"' : '') + '>' + (icon ? row(icon, title) : esc(title)) + (n ? '<small' + (ask ? ' class="ask"' : '') + '>' + esc(n) + '</small>' : '') + '</a>';
    const group = (id, title, links, n) => '<details data-quad="' + id + '"' + (open === id ? ' open' : '') + '><summary' + (links.includes('aria-current') ? ' class="on"' : '') + '>' + row(id, title) + (n ? '<small class="ask">' + esc(n) + '</small>' : '') + '</summary><div class="quad-sub" style="top:' + y + 'px">' + links + '</div></details>';
    const tab = 'tutor-dashboard.html?tab=';
    return '<nav class="quad-menu" aria-label="Study Campus">' +
      link('#/overview', T('studyhq.js.nav.home', 'Home'), 0, false, 'home') + link('#/today', T('studyhq.js.nav.today', 'Today'), 0, false, 'today') + (m.aiPreview ? link('#/ai', 'UniSkilled AI', 0, false, 'ai') : '') + '<hr>' +
      group('study', T('studyhq.js.grp-tools', 'Study Tools'), link('#/courses', T('studyhq.js.cp.courses', 'My courses'), m.courses) + link('#/library', T('studyhq.js.nav.mylibrary', 'Library'), m.files) + link('#/learn', T('studyhq.js.nav.quiz', 'Quiz me'), m.due) +
        link('/academic-skills' + (/[?&]demo=1/.test(location.search) ? '?demo=1' : ''), T('studyhq.js.menu.skills', 'Academic Skills')) +
        link('#/companion', m.aiPreview ? 'Study assistant' : T('studyhq.js.cp.ai', 'Campus AI')) + link('#/sources', T('studyhq.js.nav.sources', 'Find sources'))) +
      group('tutoring', T('studyhq.js.grp-tutoring', 'Tutoring'), link('find-tutors.html', T('studyhq.js.find-a-tutor', 'Find a tutor')) + link('exam-preparation.html',T('nav.examPreparation','Exam preparation')) + link('#/sessions', T('studyhq.js.cp.lessons', 'My lessons'), m.pay ? m.pay + ' ' + T('studyhq.js.menu.to-pay', 'to pay') : '', true) + link('#/requests', T('studyhq.js.cp.requests', 'Requests')) +
        (m.ready && !m.isTutor ? link('#/teach', T('studyhq.js.cp.become-tutor', 'Become a tutor')) : ''), m.pay) +
      (m.isTutor ? group('teaching', T('studyhq.js.grp-teaching', 'Teaching'), [['tutor-profile.html', 'teach.profile', 'My tutor profile'], [tab + 'requests', 'teach.requests', 'Booking requests', m.waiting], [tab + 'sessions', 'teach.sessions', 'Sessions'], ['calendar.html', 'teach.calendar', 'Calendar'], ['manage-availability.html', 'teach.availability', 'Availability'],
        [tab + 'groupSessions', 'teach.groups', 'Group sessions'], [tab + 'subjectRequests', 'teach.open', 'Open subject requests'], [tab + 'earnings', 'teach.earnings', 'Earnings & payouts'], [tab + 'reviews', 'teach.reviews', 'Reviews'], [tab + 'notifications', 'teach.notifications', 'Notifications']].map(l => link(l[0], T('studyhq.js.' + l[1], l[2]), l[3], true)).join(''), m.waiting) : '') +
      group('plan', T('studyhq.js.menu.plan', 'Plan'), link('#/planner', T('studyhq.js.menu.planner', 'Weekly planner')) + link('#/assignments', T('studyhq.js.cp.deadlines', 'Deadlines & exams')) + link('#/progress', T('studyhq.js.nav.progress', 'My progress'))) +
      '<hr>' + link('messages.html', T('studyhq.js.nav.messages', 'Messages'), m.unread, true, 'messages') + link('#/settings', T('studyhq.js.nav.settings', 'Settings'), 0, false, 'settings') + '</nav>';
  }

  /* one group open at a time: with the mouse by pointing at it, else by a tap, click or Enter */
  function show(id) {
    clearTimeout(away); open = id;
    document.querySelectorAll('.quad-menu [data-quad]').forEach(d => {
      const on = d.dataset.quad === id; d.open = on; if (!on) return;
      if (!wide.matches) { requestAnimationFrame(() => d.scrollIntoView({ block: d.offsetHeight > innerHeight - 90 ? 'start' : 'nearest' })); return; }      // phones: what just opened is in view
      const sub = d.lastElementChild, menu = d.parentNode, top = menu.getBoundingClientRect().top;      // beside its row, but never below the window
      y = Math.max(0, Math.min(d.offsetTop - 8, innerHeight - top - sub.offsetHeight - 16)); sub.style.top = y + 'px';
    });
  }
  document.addEventListener('click', e => {
    const s = e.target.closest('.quad-menu summary');
    if (s) { e.preventDefault(); const id = s.parentNode.dataset.quad; show(open === id && (e.detail === 0 || !mouse.matches) ? '' : id); }
    else if (open && (e.target.closest('.quad-menu a') || !e.target.closest('.quad-menu'))) show('');
  });
  document.addEventListener('pointerover', e => {
    if (e.pointerType !== 'mouse' || !mouse.matches) return;
    const s = e.target.closest('.quad-menu summary');
    if (s) { if (open !== s.parentNode.dataset.quad) show(s.parentNode.dataset.quad); clearTimeout(away); }
    else if (e.target.closest('.quad-sub')) clearTimeout(away);
    else if (open) { clearTimeout(away); away = setTimeout(show, 350, ''); }
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !open) return;
    const s = document.querySelector('.quad-menu [data-quad="' + open + '"]>summary'); show(''); if (s) s.focus();
  });

  /* Messages and the tutor pages */
  function user() { try { return JSON.parse(localStorage.getItem(KEY)).user || null; } catch (e) { return null; } }
  function last(uid) { try { const l = JSON.parse(localStorage.getItem(LAST)); return l && l.uid === uid ? l : null; } catch (e) { return null; } }
  function remember(uid, m) { try { localStorage.setItem(LAST, JSON.stringify({ uid: uid, isTutor: m.isTutor, ready: m.ready, courses: m.courses, files: m.files, due: m.due, pay: m.pay, unread: m.unread, waiting: m.waiting, groups: m.groups })); } catch (e) { /* storage off */ } }
  const root = document.documentElement, dark = () => root.getAttribute('data-theme') === 'dark';
  function paint(on) {                                                                         // the same setting as in Study Campus
    if (on) root.setAttribute('data-theme', 'dark'); else root.removeAttribute('data-theme');
    document.querySelectorAll('.quad-bg,.cf-side').forEach(e => e.classList.toggle('night', on));
    const b = document.querySelector('.cf-dark'); if (b) b.setAttribute('aria-checked', on);
  }
  let shown = null;                                                                            // what the menu on this page shows now
  const menu = () => html(shown).replace(/<\/nav>$/, '<button type="button" class="cf-dark" role="switch" aria-checked="' + dark() + '">' + row('dark', T('studyhq.js.dark-mode', 'Dark mode')) + '<i></i></button></nav>');
  /* A page that changes without loading again (the tutor sections) keeps the menu right: which page is open, how many requests wait. */
  function update(patch) {
    const side = document.querySelector('.cf-side'), me = user();
    if (!shown || !side || !Object.keys(patch).some(k => shown[k] !== patch[k])) return;
    Object.assign(shown, patch);
    const keep = {}; ['waiting', 'groups'].forEach(k => { if (k in patch) keep[k] = patch[k]; });
    if (me && Object.keys(keep).length) { const l = last(me.id); if (l) remember(me.id, Object.assign(l, keep)); }
    const inside = side.contains(document.activeElement);
    side.innerHTML = menu();
    if (inside) { const at = side.querySelector('summary.on,a[aria-current]'); if (at) at.focus({ preventScroll: true }); }
  }
  /* Fetch the next page while the pointer is still on its way to the click. */
  const fetched = new Set();
  function ahead(e) {
    const a = e.target.closest && e.target.closest('.quad-menu a[href],.snav-links a[href]'); if (!a) return;
    const url = new URL(a.href), here = p => p.replace(/\.html$/, '');
    if (url.origin !== location.origin || here(url.pathname) === here(location.pathname) || fetched.has(url.pathname + url.search)) return;
    fetched.add(url.pathname + url.search);
    const l = document.createElement('link'); l.rel = 'prefetch'; l.href = url.pathname + url.search; document.head.appendChild(l);
  }
  ['pointerover', 'focusin', 'touchstart'].forEach(t => document.addEventListener(t, ahead, { passive: true }));
  function frame() {
    const sample = new URLSearchParams(location.search).get('demo') === '1', me = sample ? { id: 'demo' } : user(), page = location.pathname.split('/').pop().replace(/\.html$/, ''), q = new URLSearchParams(location.search);
    if (!me) return;
    const seen = last(me.id) || {};
    const cur = page + '.html' + (page === 'tutor-dashboard' ? '?tab=' + (q.get('tab') || 'earnings') : '');
    const m = shown = Object.assign({}, seen, { cur: page === 'exam-planner' ? 'assignments' : cur, base: 'studyhq.html' + (sample ? '?demo=1' : ''), isTutor: seen.isTutor || (page !== 'messages' && page !== 'exam-planner') || (me.user_metadata || {}).role === 'tutor' });
    if (page === 'messages') m.unread = 0;                                                       // they are being read right now
    document.body.classList.add('cf');
    document.getElementById('site-nav').insertAdjacentHTML('afterend', '<div class="quad-bg" aria-hidden="true"><div class="quad-art"></div></div><aside class="quad-side cf-side">' + menu() + '</aside>');
    let night = false; try { night = JSON.parse(localStorage.getItem('shq_theme')) === 'dark'; } catch (e) { /* light */ }
    paint(night);
    document.querySelector('.cf-side').onclick = e => { if (!e.target.closest('.cf-dark')) return; const on = !dark(); paint(on); try { localStorage.setItem('shq_theme', JSON.stringify(on ? 'dark' : 'light')); } catch (e) { /* storage off */ } };
  }
  const me = document.currentScript; if (me && me.hasAttribute('data-frame')) frame();
  return { html: html, remember: remember, last: last, update: update };
})();

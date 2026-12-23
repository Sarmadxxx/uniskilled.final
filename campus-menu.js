/* The one Study Campus menu. Groups open beside it; on phones they open in place.
 *   CampusMenu.html(m)   used by studyhq.js. m = { cur, base, isTutor, ready, courses, files, due, pay, unread, waiting }
 * On Messages and the tutor pages this file also puts the menu at the left, the campus picture behind the page and
 * the page itself on a sheet:  <script src="campus-menu.js" data-frame></script>  right after site-nav.js (styles: quad.css).
 * Those pages have no Study Campus data; the numbers are the ones Study Campus showed last, kept on this device. */
window.CampusMenu = (function () {
  'use strict';
  const KEY = 'sb-orghkbbohnabcietidiv-auth-token', LAST = 'shq_menu_last', wide = matchMedia('(min-width:761px)'), mouse = matchMedia('(hover:hover) and (min-width:761px)');
  const T = (k, en) => window.I18N ? window.I18N.t(k, en) : en;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  let open = '', y = 0, away = 0;

  function html(m) {
    const at = '#/' + m.cur, base = m.base || '';
    const link = (url, title, n, ask) => '<a href="' + esc((url[0] === '#' ? base : '') + url) + '"' + (url === at || url === m.cur ? ' aria-current="page"' : '') + '>' + esc(title) + (n ? '<small' + (ask ? ' class="ask"' : '') + '>' + esc(n) + '</small>' : '') + '</a>';
    const group = (id, title, about, links, n) => '<details data-quad="' + id + '"' + (open === id ? ' open' : '') + '><summary' + (links.includes('aria-current') ? ' class="on"' : '') + '><span>' + esc(title) + '<em>' + esc(about) + '</em></span>' + (n ? '<small class="ask">' + esc(n) + '</small>' : '') + '</summary><div class="quad-sub" style="top:' + y + 'px"><b>' + esc(title) + '</b>' + links + '</div></details>';
    const tab = 'tutor-dashboard.html?tab=';
    return '<nav class="quad-menu" aria-label="Study Campus">' +
      link('#/overview', T('studyhq.js.nav.home', 'Home')) + link('#/today', T('studyhq.js.nav.today', 'Today')) + '<hr>' +
      group('study', T('studyhq.js.grp-study', 'Study'), 'Courses, library, quizzes', link('#/courses', T('studyhq.js.cp.courses', 'My courses'), m.courses) + link('#/library', T('studyhq.js.nav.mylibrary', 'Library'), m.files) + link('#/learn', T('studyhq.js.nav.quiz', 'Quiz me'), m.due) +
        link('#/companion', T('studyhq.js.cp.ai', 'Campus AI')) + link('#/sources', T('studyhq.js.nav.sources', 'Find sources'))) +
      group('plan', 'Plan', 'Week, deadlines, exams', link('#/planner', 'Weekly planner') + link('#/assignments', T('studyhq.js.cp.deadlines', 'Deadlines & exams')) + link('#/progress', T('studyhq.js.nav.progress', 'My progress'))) +
      group('tutoring', T('studyhq.js.grp-tutoring', 'Tutoring'), 'Tutors, my lessons', link('find-tutors.html', T('studyhq.js.find-a-tutor', 'Find a tutor')) + link('#/sessions', T('studyhq.js.cp.lessons', 'My lessons'), m.pay ? m.pay + ' to pay' : '', true) + link('#/requests', T('studyhq.js.cp.requests', 'Requests')) +
        link('group-sessions.html', T('studyhq.js.nav.groups', 'Group sessions')) + (m.ready && !m.isTutor ? link('#/teach', T('studyhq.js.cp.become-tutor', 'Become a tutor')) : ''), m.pay) +
      (m.isTutor ? group('teaching', T('studyhq.js.grp-teaching', 'Teaching'), 'Bookings, calendar', [[tab + 'requests', 'teach.requests', 'Booking requests', m.waiting], [tab + 'sessions', 'teach.sessions', 'Sessions'], ['calendar.html', 'teach.calendar', 'Calendar'], ['manage-availability.html', 'teach.availability', 'Availability'],
        [tab + 'groupSessions', 'teach.groups', 'Group sessions'], [tab + 'subjectRequests', 'teach.open', 'Open subject requests'], [tab + 'earnings', 'teach.earnings', 'Earnings & payouts'], [tab + 'reviews', 'teach.reviews', 'Reviews'], [tab + 'notifications', 'teach.notifications', 'Notifications'],
        ['tutor-profile.html', 'teach.profile', 'My tutor profile']].map(l => link(l[0], T('studyhq.js.' + l[1], l[2]), l[3], true)).join(''), m.waiting) : '') +
      '<hr>' + link('messages.html', T('studyhq.js.nav.messages', 'Messages'), m.unread, true) + link('#/settings', T('studyhq.js.nav.settings', 'Settings')) + '</nav>';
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
  function remember(uid, m) { try { localStorage.setItem(LAST, JSON.stringify({ uid: uid, isTutor: m.isTutor, ready: m.ready, courses: m.courses, files: m.files, due: m.due, pay: m.pay, unread: m.unread, waiting: m.waiting })); } catch (e) { /* storage off */ } }
  const root = document.documentElement, dark = () => root.getAttribute('data-theme') === 'dark';
  function paint(on) {                                                                         // the same setting as in Study Campus
    if (on) root.setAttribute('data-theme', 'dark'); else root.removeAttribute('data-theme');
    document.querySelectorAll('.quad-bg,.cf-side').forEach(e => e.classList.toggle('night', on));
    const b = document.querySelector('.cf-dark'); if (b) b.setAttribute('aria-checked', on);
  }
  function frame() {
    const me = user(), page = location.pathname.split('/').pop().replace(/\.html$/, ''), q = new URLSearchParams(location.search);
    if (!me) return;
    let last = null; try { last = JSON.parse(localStorage.getItem(LAST)); } catch (e) { /* none */ }
    if (!last || last.uid !== me.id) last = {};
    const cur = page + '.html' + (page === 'tutor-dashboard' ? '?tab=' + (q.get('tab') || 'earnings') : '');
    const m = Object.assign({}, last, { cur: cur, base: 'studyhq.html', isTutor: last.isTutor || page !== 'messages' || (me.user_metadata || {}).role === 'tutor' });
    if (page === 'messages') m.unread = 0;                                                       // they are being read right now
    document.body.classList.add('cf');
    // The card from the old side panel (payout method, edit profile, student mode) now opens the Earnings & payouts page.
    if (page === 'tutor-dashboard') document.addEventListener('DOMContentLoaded', () => { const c = document.querySelector('.profile-card'), e = document.getElementById('page-earnings'); if (c && e && matchMedia('(min-width:1001px)').matches) e.prepend(c); });
    document.getElementById('site-nav').insertAdjacentHTML('afterend', '<div class="quad-bg" aria-hidden="true"><div class="quad-art"></div></div><aside class="quad-side cf-side">' + html(m).replace(/<\/nav>$/, '<button type="button" class="cf-dark" role="switch">' + esc(T('studyhq.js.dark-mode', 'Dark mode')) + '<i></i></button></nav>') + '</aside>');
    let night = false; try { night = JSON.parse(localStorage.getItem('shq_theme')) === 'dark'; } catch (e) { /* light */ }
    paint(night);
    document.querySelector('.cf-dark').onclick = () => { const on = !dark(); paint(on); try { localStorage.setItem('shq_theme', JSON.stringify(on ? 'dark' : 'light')); } catch (e) { /* storage off */ } };
  }
  const me = document.currentScript; if (me && me.hasAttribute('data-frame')) frame();
  return { html: html, remember: remember };
})();

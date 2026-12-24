/* Study Campus: Find sources (#/sources), design concept C (approved 12 Dec 2026).
 * A compact discovery hero (a slowly turning knowledge core; topic tags from the results narrow the list),
 * the search inside it, a filter bar, the results list and a detail panel (Overview, Access, Cite, Related).
 * Light and dark: the hero stays midnight in both, like Home's brain stage; the workspace follows the theme.
 *
 * Searches go to UniSkilled's server function "find-sources" (OpenAlex, with free copies confirmed by Unpaywall),
 * so the providers never see who is searching. Citations come only from the record's own details.
 * "Add to library" sits on every result and in the detail panel: one click adds the source (studyhq-library.js) without a course, with its
 * details (source_meta) and its APA citation; the same spot then offers the course and Undo. The detail panel stays in view while the list scrolls.
 * The preview (?demo=1) shows two real sample records, labelled as such; signed-in students never see samples.
 * Loaded by studyhq.html; studyhq.js calls StudySources.view / act / submit / after. */
(function () {
  'use strict';

  var st = {
    q: '', mode: 'all', openOnly: false, fromYear: '', lang: '',
    busy: false, more: false, page: 1, total: 0, results: null, err: '', note: '', sample: false,
    sel: 0, open: false, tab: 'overview', style: 'apa', topic: '', related: {}, relBusy: false, saving: {}, fresh: {}, anim: false
  };

  /* ---------------------------------------------------------------- citations */
  function initials(given) {
    return String(given || '').split(/\s+/).filter(Boolean).map(function (w) {
      return w.split('-').map(function (p) { return p ? p.charAt(0).toUpperCase() + '.' : ''; }).join('-');
    }).join(' ');
  }
  function doiUrl(s) { return s.doi ? 'https://doi.org/' + s.doi : (s.url || ''); }
  function vi(s) { return (s.volume || '') + (s.issue ? '(' + s.issue + ')' : ''); }
  function end(t) { t = String(t || '').trim(); return /[.?!]$/.test(t) ? t : t + '.'; }
  function joinAnd(list, and) {
    if (list.length <= 1) return list.join('');
    if (list.length === 2) return list[0] + ' ' + and + ' ' + list[1];
    return list.slice(0, -1).join(', ') + ', ' + and + ' ' + list[list.length - 1];
  }
  var STYLES = [['apa', 'APA 7'], ['mla', 'MLA 9'], ['chicago', 'Chicago'], ['harvard', 'Harvard'], ['bibtex', 'BibTeX']];
  function cite(s, style) {
    var A = s.authors || [], y = s.year || 'n.d.', t = String(s.title || '').trim();
    if (style === 'apa') {
      var names = A.map(function (a) { return a.family + (a.given ? ', ' + initials(a.given) : ''); });
      var au = !names.length ? '' : names.length === 1 ? names[0] : names.length <= 20 ? names.slice(0, -1).join(', ') + ', & ' + names[names.length - 1] : names.slice(0, 19).join(', ') + ', … ' + names[names.length - 1];
      var src = s.venue ? ' ' + s.venue + (vi(s) ? ', ' + vi(s) : '') + (s.pages ? ', ' + s.pages : '') + '.' : '';
      return (au ? au + ' ' : '') + '(' + y + '). ' + end(t) + src + (doiUrl(s) ? ' ' + doiUrl(s) : '');
    }
    if (style === 'mla') {
      var m = !A.length ? '' : A.length === 1 ? A[0].family + (A[0].given ? ', ' + A[0].given : '') : A.length === 2 ? A[0].family + ', ' + A[0].given + ', and ' + A[1].given + ' ' + A[1].family : A[0].family + ', ' + A[0].given + ', et al';
      var parts = [s.venue, s.volume ? 'vol. ' + s.volume : '', s.issue ? 'no. ' + s.issue : '', s.year ? String(s.year) : '', s.pages ? 'pp. ' + s.pages : ''].filter(Boolean);
      return (m ? end(m) + ' ' : '') + '“' + end(t) + '”' + (parts.length ? ' ' + parts.join(', ') + '.' : '') + (s.doi ? ' https://doi.org/' + s.doi + '.' : s.url ? ' ' + s.url + '.' : '');
    }
    if (style === 'chicago') {
      var cn = A.slice(0, 10).map(function (a, i) { return i === 0 ? a.family + (a.given ? ', ' + a.given : '') : (a.given ? a.given + ' ' : '') + a.family; });
      var ca = !cn.length ? '' : (A.length > 10 ? cn.slice(0, 7).join(', ') + ', et al' : cn.length === 2 ? cn[0] + ', and ' + cn[1] : joinAnd(cn, 'and'));
      var cs = s.venue ? ' ' + s.venue + (s.volume ? ' ' + s.volume : '') + (s.issue ? ' (' + s.issue + ')' : '') + (s.pages ? ': ' + s.pages : '') + '.' : '';
      return (ca ? end(ca) + ' ' : '') + y + '. “' + end(t) + '”' + cs + (doiUrl(s) ? ' ' + doiUrl(s) + '.' : '');
    }
    if (style === 'harvard') {
      var hn = A.map(function (a) { return a.family + (a.given ? ', ' + initials(a.given).replace(/ /g, '') : ''); });
      var ha = !hn.length ? '' : hn.length > 3 ? hn[0] + ' et al.' : joinAnd(hn, 'and');
      var hs = s.venue ? ', ' + s.venue + (vi(s) ? ', ' + vi(s) : '') + (s.pages ? ', pp. ' + s.pages : '') : '';
      return (ha ? ha + ' ' : '') + '(' + y + ') ‘' + t.replace(/[.]$/, '') + '’' + hs + '.' + (s.doi ? ' doi:' + s.doi + '.' : s.url ? ' Available at: ' + s.url + '.' : '');
    }
    // BibTeX
    var key = ((A[0] && A[0].family) || 'source').replace(/[^A-Za-z]/g, '').toLowerCase() + (s.year || '') + (t.split(/\s+/)[0] || '').replace(/[^A-Za-z]/g, '').toLowerCase();
    var kind = s.type === 'book' ? 'book' : s.type === 'book-chapter' ? 'incollection' : s.type === 'preprint' ? 'misc' : 'article';
    var f = [['author', A.map(function (a) { return a.family + (a.given ? ', ' + a.given : ''); }).join(' and ')], ['title', '{' + t + '}'],
      [kind === 'article' ? 'journal' : kind === 'misc' ? 'howpublished' : 'booktitle', s.venue], ['year', s.year ? String(s.year) : ''], ['volume', s.volume], ['number', s.issue],
      ['pages', String(s.pages || '').replace('–', '--')], ['doi', s.doi], ['url', s.doi ? '' : s.url]].filter(function (x) { return x[1]; });
    return '@' + kind + '{' + key + ',\n' + f.map(function (x) { return '  ' + x[0] + ' = {' + String(x[1]).replace(/[{}]/g, function (c) { return x[0] === 'title' ? c : ''; }) + '}'; }).join(',\n') + '\n}';
  }


  /* ---------------------------------------------------------------- preview sample (demo only) */
  // Two real records, checked against Crossref on 12 Dec 2026. Shown only in the signed-out preview.
  var SAMPLE = [
    { id: '', title: 'Statistical tests, P values, confidence intervals, and power: a guide to misinterpretations',
      authors: [{ given: 'Sander', family: 'Greenland' }, { given: 'Stephen J.', family: 'Senn' }, { given: 'Kenneth J.', family: 'Rothman' }, { given: 'John B.', family: 'Carlin' }, { given: 'Charles', family: 'Poole' }, { given: 'Steven N.', family: 'Goodman' }, { given: 'Douglas G.', family: 'Altman' }],
      year: 2016, date: '', venue: 'European Journal of Epidemiology', publisher: 'Springer', volume: '31', issue: '4', pages: '337–350', doi: '10.1007/s10654-016-0149-3',
      url: 'https://doi.org/10.1007/s10654-016-0149-3', type: 'article', language: 'en', abstract: '', inJournal: true, retracted: false, topic: 'Medicine', cites: null, related: [],
      access: { free: true, url: 'https://doi.org/10.1007/s10654-016-0149-3', pdf: '', version: 'publishedVersion', license: 'cc-by', checkedBy: 'Crossref' }, from: ['Crossref'] },
    { id: '', title: 'Inference by Eye: Confidence Intervals and How to Read Pictures of Data',
      authors: [{ given: 'Geoff', family: 'Cumming' }, { given: 'Sue', family: 'Finch' }],
      year: 2005, date: '', venue: 'American Psychologist', publisher: '', volume: '60', issue: '2', pages: '170–180', doi: '10.1037/0003-066X.60.2.170',
      url: 'https://doi.org/10.1037/0003-066X.60.2.170', type: 'article', language: 'en', abstract: '', inJournal: true, retracted: false, topic: 'Psychology', cites: null, related: [],
      access: { free: null, url: '', pdf: '', version: '', license: '', checkedBy: '' }, from: ['Crossref'] }
  ];

  /* ---------------------------------------------------------------- helpers */
  var TYPE = { article: 'Journal article', review: 'Review article', preprint: 'Preprint, not peer reviewed', book: 'Book', 'book-chapter': 'Book chapter', dissertation: 'Thesis', report: 'Report', other: 'Publication' };
  var VERSION = { publishedVersion: 'the published version', acceptedVersion: 'the accepted manuscript (final text, before the publisher’s layout)', submittedVersion: 'the submitted preprint (before peer review)' };
  var MODES = [['all', 'All'], ['papers', 'Papers'], ['books', 'Books'], ['preprints', 'Preprints'], ['theses', 'Theses']];
  var LANGS = [['', 'Any language'], ['en', 'English'], ['de', 'German'], ['fr', 'French'], ['es', 'Spanish'], ['ar', 'Arabic']];
  var TAGPOS = [[.66, .14], [.88, .18], [.93, .58], [.82, .86]];   // where topic tags sit in the hero (fractions)

  function T(api, k, d, v) { return api.T('src.' + k, d, v); }
  function shortAuthors(A) { if (!A || !A.length) return ''; return A.length > 2 ? A[0].family + ' et al.' : A.map(function (a) { return a.family; }).join(' & '); }
  function longAuthors(A) { return (A || []).map(function (a) { return (a.given ? a.given + ' ' : '') + a.family; }).join(', '); }
  function accessOf(s) { var a = s.access || {}; return a.free === true ? 'free' : a.free === false ? 'none' : 'unknown'; }
  function licenceName(l) { l = String(l || '').toLowerCase(); if (!l) return ''; if (/^cc/.test(l)) return l.toUpperCase().replace(/-/g, ' '); return l === 'public-domain' ? 'Public domain' : l; }
  function visible() {
    var r = st.results || [];
    return st.topic ? r.filter(function (s) { return s.topic === st.topic; }) : r;
  }
  function current() { var v = visible(); return v[Math.min(st.sel, v.length - 1)] || null; }
  function topics() {
    var n = {}; (st.results || []).forEach(function (s) { if (s.topic) n[s.topic] = (n[s.topic] || 0) + 1; });
    return Object.keys(n).sort(function (a, b) { return n[b] - n[a]; }).slice(0, 4).map(function (k) { return { label: k, n: n[k] }; });
  }
  function savedItem(api, s) {
    var doi = String(s.doi || '').toLowerCase();
    return (api.S.items || []).filter(function (x) {
      if (x.kind !== 'resource') return false;
      var m = x.source_meta || {};
      return doi ? String(m.doi || '').toLowerCase() === doi : (!!s.id && m.openalex === s.id) || (!!s.url && (x.url === s.url || m.url === s.url));
    })[0] || null;
  }
  function keyFor(s) { return s.doi ? 'd' + String(s.doi).toLowerCase() : s.id ? 'i' + s.id : 't' + s.title; }
  function byKey(k) { return (st.results || []).filter(function (s) { return keyFor(s) === k; })[0] || null; }

  /* ---------------------------------------------------------------- search */
  async function call(body) {
    if (!window._sb || !window._sb.functions) throw new Error('offline');
    var r = await window._sb.functions.invoke('find-sources', { body: body });
    if (r.error) {
      var msg = '';
      try { var ctx = r.error.context; if (ctx && ctx.json) { var j = await ctx.json(); msg = j && j.error; } } catch (e) { /* no body */ }
      var err = new Error(msg || 'failed'); err.user = !!msg; throw err;
    }
    return r.data;
  }

  async function search(api, more) {
    var q = st.q.trim();
    if (q.length < 2) { st.err = T(api, 'e-short', 'Type at least two letters.'); api.render(); return; }
    st.busy = true; st.err = ''; st.note = '';
    if (!more) { st.results = null; st.page = 1; st.sel = 0; st.open = false; st.topic = ''; st.related = {}; st.tab = 'overview'; st.anim = true; }
    api.render();
    try {
      if (api.demo) {
        await new Promise(function (r) { setTimeout(r, 350); });
        st.results = SAMPLE.filter(function (s) { return !st.openOnly || s.access.free === true; }); st.sample = true; st.more = false; st.total = st.results.length;
      } else {
        var page = more ? st.page + 1 : 1;
        var d = await call({ q: q, mode: st.mode, openOnly: st.openOnly, fromYear: st.fromYear ? +st.fromYear : null, lang: st.lang, page: page });
        if (!d || !Array.isArray(d.results)) throw new Error('bad answer');
        var seen = {}, list = (more && st.results ? st.results : []).concat(d.results).filter(function (s) {
          var k = keyFor(s); if (seen[k]) return false; seen[k] = 1; return true;
        });
        st.results = list; st.page = page; st.more = !!d.more; st.total = d.total || list.length; st.sample = false;
        if (d.semantic) st.note = T(api, 'semantic', 'Long question: matched by meaning, not only by words.');
      }
      try { if (window.posthog) window.posthog.capture('studyhq_sources_search', { n: st.results.length, mode: st.mode, more: !!more }); } catch (e) { /* analytics off */ }
    } catch (e) {
      st.err = navigator.onLine === false ? T(api, 'e-off', 'You are offline. Find sources needs the internet.') : (e && e.user ? e.message : T(api, 'e-fail', 'The scholarly index could not be reached. Please try again in a minute.'));
    }
    st.busy = false; api.render();
  }

  async function loadRelated(api, s) {
    var key = s.id || s.doi; if (!key || st.related[key] || !s.related || !s.related.length || api.demo) return;
    st.relBusy = true; paint(api);
    try { var d = await call({ action: 'related', ids: s.related }); st.related[key] = (d && d.results) || []; }
    catch (e) { st.related[key] = 'error'; }
    st.relBusy = false; paint(api);
  }

  async function add(api, s) {
    var key = s && keyFor(s); if (!s || st.saving[key]) return;
    if (savedItem(api, s)) { api.toast(T(api, 'already-lib', 'Already in your library')); return; }
    var link = (s.access && s.access.free === true && s.access.url) || s.url || (s.access && s.access.url);
    if (!/^https:\/\//i.test(link || '')) { api.toast(T(api, 'e-link', 'This source has no web link to save.')); return; }
    st.saving[key] = true; paint(api);
    try {
      var row = await api.addItem({
        kind: 'resource', title: String(s.title).slice(0, 200), url: link.slice(0, 1000), course_label: null,
        body: cite(s, 'apa') + (s.access && s.access.pdf && s.access.pdf !== link ? '\n\nFree PDF: ' + s.access.pdf : ''),
        source_meta: {
          doi: s.doi || '', openalex: s.id || '', title: String(s.title).slice(0, 300), year: s.year || null, type: s.type || '', venue: s.venue || '',
          authors: (s.authors || []).slice(0, 25).map(function (a) { return { given: a.given || '', family: a.family || '' }; }),
          volume: s.volume || '', issue: s.issue || '', pages: s.pages || '', url: s.url || '',
          access: { free: s.access ? s.access.free : null, url: (s.access && s.access.url) || '', version: (s.access && s.access.version) || '', license: (s.access && s.access.license) || '', checkedBy: (s.access && s.access.checkedBy) || '' },
          retracted: !!s.retracted, from: s.from || [], savedAt: new Date().toISOString(), via: 'find-sources'
        }
      });
      if (row && row.id) st.fresh[row.id] = true;
      api.toast(T(api, 'added2', 'Added to your library'));
    } catch (e) {
      var dup = /duplicate|unique/i.test(String(e && (e.message || e.details || '')));
      api.toast(dup ? T(api, 'already-lib', 'Already in your library') : api.T('e.save', 'That didn’t save. Please try again.'));
    }
    delete st.saving[key]; paint(api);
  }

  async function setCourse(api, s, label) {
    var x = s && savedItem(api, s); if (!x) return;
    try {
      await api.lib.setCourse({ kind: 'resource', row: x }, label);
      api.toast(label ? T(api, 'moved-c', 'Now under {{c}}', { c: label }) : T(api, 'moved-none', 'Now without a course'));
    } catch (e) { api.toast(api.T('e.save', 'That didn’t save. Please try again.')); }
    paint(api);
  }

  async function undo(api, s) {
    var x = s && savedItem(api, s), key = s && keyFor(s); if (!x || !st.fresh[x.id] || st.saving[key]) return;
    st.saving[key] = true;
    try { await api.lib.remove({ kind: 'resource', row: x }); delete st.fresh[x.id]; api.toast(T(api, 'undone', 'Removed from your library')); }
    catch (e) { api.toast(api.T('e.save', 'That didn’t save. Please try again.')); }
    delete st.saving[key]; paint(api);
  }

  function copy(text, api) {
    var done = function () { api.toast(T(api, 'copied', 'Citation copied')); };
    var fallback = function () {
      var ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); done(); } catch (e) { /* the text stays selectable */ } ta.remove();
    };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
  }

  /* ---------------------------------------------------------------- the knowledge core (2D canvas, no library) */
  var core = { raf: 0, cv: null, mx: 0, my: 0, pts: null };
  function startCore() {
    var cv = document.getElementById('srcCore'); if (!cv || !cv.getContext) return;
    if (core.cv === cv && core.raf) return;
    cancelAnimationFrame(core.raf); core.cv = cv;
    var ctx = cv.getContext('2d'), dpr = Math.min(2, window.devicePixelRatio || 1);
    var W = cv.clientWidth, H = cv.clientHeight; if (!W || !H) return;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!core.pts) { core.pts = []; var n = 460; for (var i = 0; i < n; i++) { var y = 1 - (i / (n - 1)) * 2, r = Math.sqrt(1 - y * y), th = i * 2.39996; core.pts.push([Math.cos(th) * r, y, Math.sin(th) * r]); } }
    var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    var s = 5, rnd = function () { s = (s * 16807) % 2147483647; return s / 2147483647; };
    var stars = []; for (var k = 0; k < 90; k++) stars.push([rnd() * W, rnd() * H, rnd() + .2, rnd() * 6]);
    var narrow = W < 760, cx = W * (narrow ? .82 : .76), cy = H * (narrow ? .3 : .48), R = narrow ? 44 : 88, t0 = performance.now();
    var hero = cv.parentNode;
    if (hero && !hero._srcMove) { hero._srcMove = true; hero.addEventListener('pointermove', function (e) { var b = hero.getBoundingClientRect(); core.mx = (e.clientX - b.left) / b.width - .5; core.my = (e.clientY - b.top) / b.height - .5; }); }
    var draw = function (now) {
      if (!cv.isConnected) { core.raf = 0; core.cv = null; return; }
      var t = still ? 0 : (now - t0) / 1000, ry = t * .16 + core.mx * .6, rx = .35 + core.my * .3, on = st.topic;
      var g = ctx.createRadialGradient(cx, cy, 0, cx, cy, W * .6); g.addColorStop(0, '#13306A'); g.addColorStop(.5, '#0A1838'); g.addColorStop(1, '#070F24');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      for (var i = 0; i < stars.length; i++) { var p = stars[i]; ctx.globalAlpha = .2 + .3 * (0.5 + 0.5 * Math.sin(t * .7 + p[3])); ctx.fillStyle = '#CFE6FF'; ctx.beginPath(); ctx.arc(p[0], p[1], p[2], 0, 7); ctx.fill(); }
      ctx.globalAlpha = 1;
      var hg = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 1.9); hg.addColorStop(0, 'rgba(155,227,255,.26)'); hg.addColorStop(1, 'rgba(155,227,255,0)');
      ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(cx, cy, R * 1.9, 0, 7); ctx.fill();
      var c1 = Math.cos(ry), s1 = Math.sin(ry), c2 = Math.cos(rx), s2 = Math.sin(rx);
      for (var j = 0; j < core.pts.length; j++) {
        var q = core.pts[j], x = q[0] * c1 + q[2] * s1, z = -q[0] * s1 + q[2] * c1, yy = q[1] * c2 - z * s2; z = q[1] * s2 + z * c2;
        ctx.fillStyle = 'rgba(190,236,255,' + (.18 + .62 * (z + 1) / 2).toFixed(3) + ')'; ctx.beginPath(); ctx.arc(cx + x * R, cy + yy * R, .6 + .9 * (z + 1) / 2, 0, 7); ctx.fill();
      }
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(-.25);
      ctx.strokeStyle = 'rgba(183,156,255,.45)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(0, 0, R * 1.75, R * .5, 0, 0, 7); ctx.stroke();
      ctx.strokeStyle = 'rgba(155,227,255,.22)'; ctx.beginPath(); ctx.ellipse(0, 0, R * 2.4, R * .78, 0, 0, 7); ctx.stroke(); ctx.restore();
      if (window.innerWidth > 1240) {   // the topic tags sit in the hero only when there is room
        var tp = core.tags || [];
        for (var m = 0; m < tp.length; m++) {
          var tx = TAGPOS[m][0] * W, ty = TAGPOS[m][1] * H, act = on === tp[m];
          ctx.strokeStyle = act ? 'rgba(126,240,194,.7)' : 'rgba(183,156,255,.32)'; ctx.setLineDash(act ? [] : [3, 5]);
          ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(tx, ty); ctx.stroke(); ctx.setLineDash([]);
          var f = (t * .3 + m * .25) % 1; ctx.fillStyle = act ? '#7EF0C2' : '#C9B8FF'; ctx.beginPath(); ctx.arc(cx + (tx - cx) * f, cy + (ty - cy) * f, 1.8, 0, 7); ctx.fill();
        }
      }
      var cg = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * .34); cg.addColorStop(0, 'rgba(255,255,255,.95)'); cg.addColorStop(1, 'rgba(155,227,255,0)');
      ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(cx, cy, R * .34, 0, 7); ctx.fill();
      core.raf = still || document.hidden ? 0 : requestAnimationFrame(draw);
      if (!core.raf) core.cv = null;
    };
    core.raf = requestAnimationFrame(draw);
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) startCore(); });

  /* ---------------------------------------------------------------- view */
  function css() {
    if (document.getElementById('src-css')) return;
    var s = document.createElement('style'); s.id = 'src-css';
    s.textContent = [
      '.srx{display:flex;flex-direction:column;gap:0;margin:-4px 0 0;border-radius:22px;overflow:hidden;overflow:clip;border:1px solid var(--cp-ln,#E3E8F0);background:var(--cp-card,#fff)}',   // clip, not hidden: hidden would stop the detail panel from staying in view
      '.srx-hero{position:relative;min-height:320px;color:#EEF5FF;background:#0A1838;isolation:isolate}',
      '.srx-hero canvas{position:absolute;inset:0;width:100%;height:100%;display:block;z-index:-1}',
      '.srx-copy{padding:30px 32px 0;max-width:600px}',
      '.srx-eye{margin:0;font-size:13px;font-weight:700;color:#9BE3FF}',
      '.srx-hero h1{margin:8px 0 10px;font-size:clamp(28px,3vw,38px);line-height:1.08;font-weight:800;letter-spacing:-.03em;color:#fff}',
      '.srx-sub{margin:0;font-size:15px;line-height:1.55;color:#B4C4DA;max-width:520px}',
      '.srx-tag{position:absolute;transform:translate(-50%,-50%);height:34px;padding:0 13px;border-radius:999px;cursor:pointer;font:700 12.5px Manrope,system-ui,sans-serif;background:rgba(20,16,48,.72);border:1px solid rgba(183,156,255,.5);color:#E2D8FF;transition:background .2s,border-color .2s}',
      '.srx-tag:hover{border-color:#C9B8FF}.srx-tag[aria-pressed="true"]{background:rgba(126,240,194,.16);border-color:#7EF0C2;color:#D4FCEB}',
      '.srx-tag small{font-weight:600;opacity:.75;margin-left:4px}',
      '.srx-hint{position:absolute;right:6%;bottom:22%;font-size:12px;color:#93A7C0;max-width:220px;text-align:right}',
      '.srx-form{position:relative;margin:22px 32px 26px;max-width:720px;display:flex;align-items:center;gap:10px;padding:7px 7px 7px 16px;border-radius:16px;background:rgba(10,22,48,.88);border:1px solid rgba(155,227,255,.32);box-shadow:0 18px 50px rgba(0,0,0,.35);transition:box-shadow .2s,border-color .2s}',
      '.srx-form:focus-within{border-color:rgba(155,227,255,.7);box-shadow:0 0 0 4px rgba(40,169,224,.18),0 18px 50px rgba(0,0,0,.35)}',
      '.srx-form svg{flex:none;color:#9BE3FF}',
      '.srx-form input{flex:1;min-width:0;height:42px;border:0;outline:0;background:transparent;color:#EEF5FF;font:600 16px Manrope,system-ui,sans-serif}',
      '.srx-form input::placeholder{color:#8FA3C1}',
      '.srx-form select{flex:none;max-width:170px;height:42px;border-radius:11px;border:1px solid rgba(155,227,255,.22);background:#0B1B3E;color:#EEF5FF;font:700 13px Manrope,system-ui,sans-serif;padding:0 10px}',
      '.srx-go{flex:none;height:42px;padding:0 22px;border-radius:11px;border:0;background:#28A9E0;color:#04121F;font:800 14px Manrope,system-ui,sans-serif;cursor:pointer}',
      '.srx-go:hover{background:#5FC4EE}.srx-go[disabled]{opacity:.65;cursor:default}',
      '.srx-bar{display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:12px 20px;border-bottom:1px solid var(--cp-ln,#E3E8F0)}',
      '.srx-seg{display:flex;gap:2px;padding:3px;border-radius:12px;background:var(--cp-soft,#F3F6FA)}',
      '.srx-seg button{height:34px;padding:0 12px;border-radius:9px;border:0;background:transparent;color:var(--cp-mu,#5B6B85);font:700 13px Manrope,system-ui,sans-serif;cursor:pointer}',
      '.srx-seg button[aria-pressed="true"]{background:var(--cp-card,#fff);color:var(--cp-ink,#1A3763);box-shadow:0 1px 3px rgba(15,30,60,.12)}',
      '.srx-chip{height:36px;padding:0 12px;border-radius:10px;border:1px solid var(--cp-ln,#E3E8F0);background:var(--cp-card,#fff);color:var(--cp-tx,#22324F);font:700 13px Manrope,system-ui,sans-serif;cursor:pointer}',
      '.srx-chip[aria-pressed="true"]{border-color:#0F9A6C;background:#E7F8F0;color:#05603F}',
      'select.srx-chip{padding:0 8px}.srx-chip small{margin-left:5px;font-size:12px;opacity:.75}',
      '.srx-count{margin-left:auto;font-size:12.5px;color:var(--cp-mu,#5B6B85)}',
      '.srx-tagrow{display:none;gap:6px;flex-wrap:wrap;padding:10px 16px 0}',
      '.srx-work{display:grid;grid-template-columns:minmax(0,1fr) 400px;min-height:420px}',
      '.srx-list{padding:16px 20px;display:flex;flex-direction:column;gap:10px;min-width:0}',
      '.srx-item{position:relative;display:flex;gap:16px;align-items:center;padding:14px 16px;border-radius:16px;border:1px solid var(--cp-ln,#E3E8F0);background:var(--cp-card,#fff);transition:border-color .2s,background .2s}',
      '.srx-list.in .srx-item{animation:srxIn .35s ease both}',
      '.srx-pick{flex:1;min-width:0;display:flex;flex-direction:column;gap:8px;padding:0;border:0;background:none;cursor:pointer;text-align:left;font:inherit;color:inherit}',
      '.srx-pick::after{content:"";position:absolute;inset:0;border-radius:16px}.srx-pick:focus-visible{outline:0}.srx-pick:focus-visible::after{outline:3px solid var(--cp-act,#0B6FAF);outline-offset:2px}',
      '.srx-lib{position:relative;z-index:1;flex:none;width:176px;display:flex;flex-direction:column;gap:6px;align-items:stretch}',
      '.srx-btn.srx-add{width:100%;white-space:nowrap;border-color:#B9D6EA;color:var(--cp-act,#0B6FAF)}.srx-btn.srx-add:hover{background:var(--cp-act,#0B6FAF);border-color:var(--cp-act,#0B6FAF);color:#fff}.srx-add[disabled]{opacity:.65;cursor:default}',
      '.srx-in{display:flex;align-items:center;justify-content:space-between;gap:6px;min-height:28px}',
      '.srx-ok{display:inline-flex;align-items:center;gap:5px}',
      '.srx-undo{min-height:28px;padding:0 4px;border:0;background:none;cursor:pointer;color:var(--cp-act,#0B6FAF);font:700 13px Manrope,system-ui,sans-serif;text-decoration:underline;text-underline-offset:3px}',
      '.srx-course{width:100%;min-width:0;height:40px;border-radius:12px;border:1px solid var(--cp-ln,#E3E8F0);background:var(--cp-card,#fff);color:var(--cp-tx,#22324F);font:600 13.5px Manrope,system-ui,sans-serif;padding:0 10px}',
      '.srx-item:hover{border-color:#9CC9E8}.srx-item[aria-current="true"]{border-color:var(--cp-act,#0B6FAF);box-shadow:0 0 0 1px var(--cp-act,#0B6FAF) inset;background:#F3F9FD}',
      '@keyframes srxIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}',
      '.srx-item b{font-size:15.5px;line-height:1.35;color:var(--cp-ink,#1A3763)}',
      '.srx-meta{font-size:13px;line-height:1.45;color:var(--cp-mu,#5B6B85)}',
      '.srx-tags{display:flex;gap:6px;flex-wrap:wrap;align-items:center}',
      '.srx-pill{font-size:11.5px;font-weight:800;padding:3px 9px;border-radius:999px;background:var(--cp-soft,#F3F6FA);color:var(--cp-tx,#22324F)}',
      '.srx-pill.free{background:#E7F8F0;color:#05603F}.srx-pill.none{background:#F1F3F7;color:#5B6B85}.srx-pill.pre{background:#F1ECFF;color:#4B32B0}.srx-pill.ret{background:#FDECEC;color:#A12121}',
      '.srx-via{font-size:11.5px;color:var(--cp-mu,#5B6B85)}',
      '.srx-more{align-self:center;margin-top:4px}',
      '.srx-skel{height:96px;border-radius:16px;background:linear-gradient(90deg,var(--cp-soft,#F3F6FA) 25%,rgba(155,190,230,.18) 50%,var(--cp-soft,#F3F6FA) 75%);background-size:200% 100%;animation:srxSk 1.3s linear infinite}',
      '@keyframes srxSk{from{background-position:200% 0}to{background-position:-200% 0}}',
      '.srx-empty{padding:28px 22px;border:1px dashed var(--cp-ln,#E3E8F0);border-radius:18px;color:var(--cp-mu,#5B6B85);font-size:14px;line-height:1.6}',
      '.srx-empty b{display:block;color:var(--cp-ink,#1A3763);font-size:16px;margin-bottom:4px}',
      '.srx-ideas{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}',
      '.srx-err{padding:14px 16px;border-radius:14px;background:#FFF4E5;color:#7A4B00;font-size:14px;display:flex;gap:12px;align-items:center;flex-wrap:wrap}',
      '.srx-note{font-size:12.5px;color:var(--cp-mu,#5B6B85)}',
      '.srx-sample a{color:inherit;font-weight:700}.srx-sample{padding:10px 14px;border-radius:12px;background:#EEF5FB;color:#0B4F7C;font-size:13px}',
      '.srx-side{border-left:1px solid var(--cp-ln,#E3E8F0);background:var(--cp-soft,#F7F9FC);padding:18px 20px;display:flex;flex-direction:column;gap:12px;min-width:0}',
      '.srx-side-in{position:sticky;top:calc(var(--cp-navh,64px) + 12px);max-height:calc(100vh - var(--cp-navh,64px) - 24px);display:flex;flex-direction:column;gap:12px}',
      '.srx-body{flex:1;min-height:0;overflow:auto;overscroll-behavior:auto;display:flex;flex-direction:column;gap:12px;scrollbar-width:thin;margin:0 -8px;padding:2px 8px}.srx-body>*{flex:none}',
      '.srx-close{display:none}',
      '.srx-tabs{display:flex;gap:2px;border-bottom:1px solid var(--cp-ln,#E3E8F0)}',
      '.srx-tabs button{height:40px;padding:0 12px;border:0;background:none;cursor:pointer;color:var(--cp-mu,#5B6B85);font:700 13px Manrope,system-ui,sans-serif}',
      '.srx-tabs button[aria-selected="true"]{color:var(--cp-ink,#1A3763);box-shadow:inset 0 -2px 0 var(--cp-act,#0B6FAF)}',
      '.srx-side h2{margin:0;font-size:18px;line-height:1.35;font-weight:800;color:var(--cp-ink,#1A3763)}',
      '.srx-auth{margin:0;font-size:13px;line-height:1.5;color:var(--cp-mu,#5B6B85)}',
      '.srx-abs{margin:0;font-size:13.5px;line-height:1.6;color:var(--cp-tx,#22324F)}',
      '.srx-lbl{font-size:11.5px;font-weight:800;color:var(--cp-mu,#5B6B85)}',
      '.srx-facts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}',
      '.srx-facts div{padding:10px;border-radius:12px;background:var(--cp-card,#fff);border:1px solid var(--cp-ln,#E3E8F0);font-size:12.5px;color:var(--cp-tx,#22324F);overflow-wrap:anywhere}',
      '.srx-facts b{display:block;font-size:11.5px;color:var(--cp-mu,#5B6B85);margin-bottom:2px}',
      '.srx-styles{display:flex;gap:6px;flex-wrap:wrap}',
      '.srx-styles button{height:32px;padding:0 12px;border-radius:999px;border:1px solid var(--cp-ln,#E3E8F0);background:var(--cp-card,#fff);color:var(--cp-tx,#22324F);font:700 12.5px Manrope,system-ui,sans-serif;cursor:pointer}',
      '.srx-styles button[aria-pressed="true"]{background:var(--cp-act,#0B6FAF);border-color:var(--cp-act,#0B6FAF);color:#fff}',
      '.srx-cite{margin:0;padding:12px;border-radius:12px;background:var(--cp-card,#fff);border:1px solid var(--cp-ln,#E3E8F0);color:var(--cp-ink,#1A3763);white-space:pre-wrap;word-break:break-word;font:13px/1.6 Manrope,system-ui,sans-serif;user-select:all}',
      '.srx-cite.code{font:12px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace}',
      '.srx-acts{display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding-top:12px;border-top:1px solid var(--cp-ln,#E3E8F0)}',
      '.srx-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:42px;padding:0 15px;border-radius:12px;border:1px solid var(--cp-ln,#E3E8F0);background:var(--cp-card,#fff);color:var(--cp-ink,#1A3763);font:700 14px Manrope,system-ui,sans-serif;cursor:pointer;text-decoration:none}',
      '.srx-btn:hover{border-color:var(--cp-act,#0B6FAF);color:var(--cp-act,#0B6FAF)}',
      '.srx-btn.pri{background:var(--cp-act,#0B6FAF);border-color:var(--cp-act,#0B6FAF);color:#fff}.srx-btn.pri:hover{background:#0A5F96;color:#fff}',
      '.srx-acts .srx-lib{width:100%}.srx-acts .srx-btn{flex:1}',
      '.srx-ok{font-size:13px;font-weight:700;color:#05603F}',
      '.srx-fine{margin:0;font-size:12px;line-height:1.5;color:var(--cp-mu,#5B6B85)}',
      '.srx-rel{display:flex;flex-direction:column;gap:8px}',
      '.srx-rel button{all:unset;cursor:pointer;display:block;padding:10px 12px;border-radius:12px;border:1px solid var(--cp-ln,#E3E8F0);background:var(--cp-card,#fff);font-size:13px;line-height:1.4;color:var(--cp-ink,#1A3763)}',
      '.srx-rel button:hover,.srx-rel button:focus-visible{border-color:var(--cp-act,#0B6FAF)}',
      '.srx-rel small{display:block;color:var(--cp-mu,#5B6B85);margin-top:2px}',
      '.srx-scrim{display:none}',
      'html[data-theme="dark"] .srx{border-color:rgba(155,227,255,.1);background:#0D1D44}',
      'html[data-theme="dark"] .srx-seg{background:#0A1838}html[data-theme="dark"] .srx-seg button[aria-pressed="true"]{background:#EEF5FF;color:#071430;box-shadow:none}',
      'html[data-theme="dark"] .srx-chip,html[data-theme="dark"] .srx-btn,html[data-theme="dark"] .srx-styles button,html[data-theme="dark"] .srx-course{background:transparent;border-color:rgba(155,227,255,.18);color:#DCE8F8}',
      'html[data-theme="dark"] .srx-chip[aria-pressed="true"]{border-color:#7EF0C2;background:rgba(126,240,194,.12);color:#CFFBEA}',
      'html[data-theme="dark"] .srx-item{background:#0E1F47;border-color:rgba(155,227,255,.08)}html[data-theme="dark"] .srx-item:hover{border-color:rgba(155,227,255,.3)}',
      'html[data-theme="dark"] .srx-item[aria-current="true"]{background:#13295B;border-color:rgba(155,227,255,.45);box-shadow:none}',
      'html[data-theme="dark"] .srx-btn.srx-add{border-color:rgba(155,227,255,.35);color:#9BE3FF}html[data-theme="dark"] .srx-btn.srx-add:hover{background:#28A9E0;border-color:#28A9E0;color:#04121F}html[data-theme="dark"] .srx-undo{color:#9BE3FF}html[data-theme="dark"] .srx-course option{background:#0E1F47}',
      'html[data-theme="dark"] .srx-pill{background:rgba(155,227,255,.08);color:#C9D6EA}html[data-theme="dark"] .srx-pill.free{background:rgba(126,240,194,.12);color:#7EF0C2}',
      'html[data-theme="dark"] .srx-pill.none{background:rgba(155,227,255,.06);color:#A9BBD3}html[data-theme="dark"] .srx-pill.pre{background:rgba(183,156,255,.14);color:#E2D8FF}html[data-theme="dark"] .srx-pill.ret{background:rgba(255,120,120,.14);color:#FFB4B4}',
      'html[data-theme="dark"] .srx-side{background:#0B1A3E;border-color:rgba(155,227,255,.1)}',
      'html[data-theme="dark"] .srx-facts div,html[data-theme="dark"] .srx-cite,html[data-theme="dark"] .srx-rel button{background:#0A1838;border-color:rgba(155,227,255,.12)}',
      'html[data-theme="dark"] .srx-btn.pri,html[data-theme="dark"] .srx-styles button[aria-pressed="true"],html[data-theme="dark"] .srx-tabs button[aria-selected="true"]{color:#04121F}',
      'html[data-theme="dark"] .srx-btn.pri,html[data-theme="dark"] .srx-styles button[aria-pressed="true"]{background:#28A9E0;border-color:#28A9E0}',
      'html[data-theme="dark"] .srx-tabs button[aria-selected="true"]{color:#EEF5FF;box-shadow:inset 0 -2px 0 #9BE3FF}',
      'html[data-theme="dark"] .srx-ok{color:#7EF0C2}html[data-theme="dark"] .srx-err{background:rgba(255,196,120,.1);color:#FFD27A}html[data-theme="dark"] .srx-sample{background:rgba(155,227,255,.08);color:#9BE3FF}',
      'html[data-theme="dark"] .srx-skel{background:linear-gradient(90deg,#0E1F47 25%,#15306A 50%,#0E1F47 75%);background-size:200% 100%}',
      '@media (max-width:1100px){.srx-work{grid-template-columns:minmax(0,1fr) 340px}}',
      '@media (max-width:900px){.srx-work{grid-template-columns:minmax(0,1fr)}.srx-side{display:none}',
      '.srx-side.open{display:flex;position:fixed;z-index:1200;left:0;right:0;bottom:0;max-height:86vh;overflow:auto;border-radius:22px 22px 0 0;border:0;box-shadow:0 -20px 50px rgba(0,0,0,.35);padding-bottom:calc(18px + env(safe-area-inset-bottom,0px))}',
      '.srx-side-in{position:static;max-height:none}.srx-body{overflow:visible;flex:none}.srx-close{display:flex;align-self:flex-end;width:44px;height:44px;margin:-8px -8px 0 0;align-items:center;justify-content:center;border:0;background:none;color:var(--cp-mu,#5B6B85);cursor:pointer;font-size:22px}',
      '.srx-scrim.open{display:block;position:fixed;inset:0;z-index:1150;background:rgba(4,10,24,.5)}}',
      // The cookie banner sits at the bottom of the screen until answered: leave room so Save can scroll above it.
      '@media (max-width:900px){body:has(#us-consent) .srx-side.open{padding-bottom:calc(320px + env(safe-area-inset-bottom,0px))}}',
      '@media (max-width:760px){.srx{border-radius:18px}.srx-hero{min-height:0}.srx-copy{padding:20px 18px 0;max-width:70%}.srx-hero h1{font-size:24px}.srx-sub{display:none}',
      '.srx-tag,.srx-hint{display:none}.srx-tagrow{display:flex}.srx-form{margin:16px 14px 16px;flex-wrap:wrap;padding:7px}.srx-form input{flex:1 0 100%;padding:0 8px}.srx-form select{flex:1;max-width:none}',
      '.srx-bar{padding:10px 14px;gap:8px}.srx-seg{overflow-x:auto;max-width:100%}.srx-count{margin-left:0;width:100%}.srx-list{padding:12px 14px}',
      '.srx-list .srx-item{flex-direction:column;align-items:stretch;gap:12px}.srx-list .srx-lib{width:100%}.srx-add,.srx-course{min-height:44px}.srx-undo{min-height:44px;padding:0 8px}.srx-in{min-height:44px}}',
      // Narrow windows with the side menu open: go by the room the list really has, not by the screen.
      '.srx-list{container-type:inline-size}@container (max-width:560px){.srx-item{flex-direction:column;align-items:stretch;gap:12px}.srx-item .srx-lib{width:100%}}',
      '@media (max-width:1240px){.srx-hint,.srx-tag{display:none}.srx-tagrow{display:flex}}',
      '@media (prefers-reduced-motion:reduce){.srx-list.in .srx-item{animation:none}.srx-skel{animation:none}}'
    ].join('\n');
    document.head.appendChild(s);
  }

  var ICON_SEARCH = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>';

  function view(api) {
    css();
    var esc = api.esc;
    var y = new Date().getFullYear(), years = [['', T(api, 'any-year', 'Any year')], [String(y - 5), T(api, 'since', 'Since {{y}}', { y: y - 5 })], [String(y - 10), T(api, 'since', 'Since {{y}}', { y: y - 10 })], [String(y - 20), T(api, 'since', 'Since {{y}}', { y: y - 20 })]];
    var tps = topics(); core.tags = tps.map(function (t) { return t.label; });
    var tagBtn = function (t, i, cls) {
      var pos = cls === 'srx-tag' ? ' style="left:' + (TAGPOS[i][0] * 100) + '%;top:' + (TAGPOS[i][1] * 100) + '%"' : '';
      return '<button type="button" class="' + cls + '" data-act="src-topic" data-v="' + esc(t.label) + '" aria-pressed="' + (st.topic === t.label) + '"' + pos + '>' + esc(t.label) + '<small>' + t.n + '</small></button>';
    };

    var h = '<div class="srx"><section class="srx-hero" aria-label="' + esc(T(api, 'h', 'Find sources')) + '"><canvas id="srcCore" aria-hidden="true"></canvas>' +
      '<div class="srx-copy"><p class="srx-eye">' + esc(T(api, 'eyebrow', 'Academic discovery')) + '</p><h1>' + esc(T(api, 'h1', 'Discover knowledge beyond your classroom.')) + '</h1>' +
      '<p class="srx-sub">' + esc(T(api, 'sub3', 'Scholarly papers, books and theses from around the world, ready to add to your library.')) + '</p></div>' +
      tps.map(function (t, i) { return tagBtn(t, i, 'srx-tag'); }).join('') +
      (st.results && !tps.length ? '' : (!st.results ? '<p class="srx-hint">' + esc(T(api, 'hint', 'Topics from your results appear here. Click one to narrow the list.')) + '</p>' : '')) +
      '<form class="srx-form" data-form="src-search" role="search">' + ICON_SEARCH +
      '<label class="sr" for="srcQ">' + esc(T(api, 'label', 'Topic, research question or lecture title')) + '</label>' +
      '<input id="srcQ" name="q" maxlength="300" autocomplete="off" enterkeyhint="search" placeholder="' + esc(T(api, 'ph2', 'A topic, a research question or a lecture title')) + '" value="' + esc(st.q) + '">' +
      '<button class="srx-go" type="submit"' + (st.busy ? ' disabled' : '') + '>' + esc(st.busy ? T(api, 'busy', 'Searching…') : api.T('search', 'Search')) + '</button></form></section>';

    h += '<div class="srx-bar"><div class="srx-seg" role="group" aria-label="' + esc(T(api, 'type', 'Resource type')) + '">' +
      MODES.map(function (m) { return '<button type="button" data-act="src-mode" data-v="' + m[0] + '" aria-pressed="' + (st.mode === m[0]) + '">' + esc(T(api, 'm-' + m[0], m[1])) + '</button>'; }).join('') + '</div>' +
      '<button type="button" class="srx-chip" data-act="src-free" aria-pressed="' + st.openOnly + '">' + esc(T(api, 'free-only', 'Free full text')) + '</button>' +
      '<label class="sr" for="srcY">' + esc(T(api, 'published', 'Published')) + '</label><select id="srcY" class="srx-chip" data-src-filter="year">' + years.map(function (o) { return '<option value="' + o[0] + '"' + (st.fromYear === o[0] ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select>' +
      '<label class="sr" for="srcL">' + esc(T(api, 'language', 'Language')) + '</label><select id="srcL" class="srx-chip" data-src-filter="lang">' + LANGS.map(function (o) { return '<option value="' + o[0] + '"' + (st.lang === o[0] ? ' selected' : '') + '>' + esc(T(api, 'lang-' + (o[0] || 'any'), o[1])) + '</option>'; }).join('') + '</select>' +
      '<span class="srx-count" aria-live="polite">' + esc(countText(api)) + '</span></div>';
    if (tps.length) h += '<div class="srx-tagrow" role="group" aria-label="' + esc(T(api, 'topics', 'Topics')) + '">' + tps.map(function (t, i) { return tagBtn(t, i, 'srx-chip'); }).join('') + '</div>';

    h += '<div class="srx-work"><div class="srx-list' + (st.anim ? ' in' : '') + '">' + listHtml(api) + '</div><div id="srcSide" style="display:contents">' + sideHtml(api) + '</div></div></div>';
    if (st.results) st.anim = false;   // the list slides in once per search, not on every click
    return h;
  }

  function countText(api) {
    if (st.busy && !st.results) return T(api, 'busy-long', 'Searching more than 250 million works…');
    if (!st.results) return T(api, 'idle-count', 'Results are sorted by how well they match your question');
    var v = visible().length;
    return st.topic ? T(api, 'n-topic', '{{n}} in {{t}} · closest match first', { n: v, t: st.topic })
      : (st.total > v ? T(api, 'n-of', '{{n}} of about {{t}} · closest match first', { n: v, t: st.total.toLocaleString() }) : T(api, 'n', '{{n}} results · closest match first', { n: v }));
  }

  function listHtml(api) {
    var esc = api.esc, h = '';
    if (st.err) h += '<div class="srx-err" role="alert"><span>' + esc(st.err) + '</span><button type="button" class="srx-btn" data-act="src-retry">' + esc(T(api, 'retry', 'Try again')) + '</button></div>';
    if (st.busy && !st.results) return h + '<div class="srx-skel"></div><div class="srx-skel"></div><div class="srx-skel"></div><p class="srx-note" aria-live="polite">' + esc(T(api, 'busy-long', 'Searching more than 250 million works…')) + '</p>';
    if (!st.results) {
      var courses = ((api.S.courses && api.S.courses.list) || []).slice(0, 3);
      return h + '<div class="srx-empty"><b>' + esc(T(api, 'start-h', 'Start with what you are studying')) + '</b>' +
        esc(T(api, 'start2', 'Type a lecture topic, a concept you find hard, or your essay question. Long questions are matched by meaning, so write them as you would ask a tutor.')) +
        (courses.length ? '<div class="srx-ideas">' + courses.map(function (c) { return '<button type="button" class="srx-chip" data-act="src-try" data-v="' + esc(c.label) + '">' + esc(T(api, 'try', 'Try “{{c}}”', { c: c.label })) + '</button>'; }).join('') + '</div>' : '') + '</div>';
    }
    if (st.sample) h += '<div class="srx-sample">' + esc(T(api, 'sample3', 'This sample always shows the same two sample records, whatever you search for. With a free account you search more than 250 million works.')) + ' <a href="join.html?from=preview">' + esc(T(api, 'sample-go', 'Start free')) + '</a></div>';
    if (st.note) h += '<p class="srx-note">' + esc(st.note) + '</p>';
    var v = visible();
    if (!v.length) return h + '<div class="srx-empty"><b>' + esc(T(api, 'none-h', 'Nothing found for “{{q}}”', { q: st.q })) + '</b>' + esc(T(api, 'none2', 'Try fewer or broader words, the English term for the topic, another resource type, or switch off “Free full text”.')) + '</div>';
    var cur = current();
    h += v.map(function (s, i) {
      var a = accessOf(s);
      var meta = [shortAuthors(s.authors), s.year, s.venue].filter(Boolean).join(' · ');
      return '<div class="srx-item" data-k="' + esc(keyFor(s)) + '" aria-current="' + (s === cur) + '" style="animation-delay:' + Math.min(i, 8) * 30 + 'ms"><button type="button" class="srx-pick" data-act="src-pick" data-i="' + i + '">' +
        '<b>' + esc(s.title) + '</b>' + (meta ? '<span class="srx-meta">' + esc(meta) + '</span>' : '') +
        '<span class="srx-tags">' + (s.retracted ? '<span class="srx-pill ret">' + esc(T(api, 'retracted', 'Retracted')) + '</span>' : '') +
        '<span class="srx-pill ' + a + '">' + esc(a === 'free' ? T(api, 'free', 'Free full text') : a === 'none' ? T(api, 'no-free', 'No free copy found') : T(api, 'unknown', 'Access unknown')) + '</span>' +
        '<span class="srx-pill' + (s.type === 'preprint' ? ' pre' : '') + '">' + esc(T(api, 't-' + s.type, TYPE[s.type] || TYPE.other)) + '</span>' +
        '<span class="srx-via">' + esc(T(api, 'via', 'via {{s}}', { s: (s.from || []).join(', ') })) + '</span></span></button><div class="srx-lib">' + libHtml(api, s, false) + '</div></div>';
    }).join('');
    if (st.more && !st.topic) h += '<button type="button" class="srx-btn srx-more" data-act="src-more"' + (st.busy ? ' disabled' : '') + '>' + esc(st.busy ? T(api, 'busy', 'Searching…') : T(api, 'more', 'Show more results')) + '</button>';
    return h;
  }

  var ICON_PLUS = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
  var ICON_CHECK = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  // The same control on a result and in the panel: add with one click, then choose a course or undo in the same place.
  function libHtml(api, s, side) {
    var esc = api.esc, k = esc(keyFor(s)), x = savedItem(api, s), busy = !!st.saving[keyFor(s)];
    if (!x) return '<button type="button" class="srx-btn srx-add" data-act="src-add" data-k="' + k + '" aria-label="' + esc(T(api, 'add-lib-t', 'Add to library: {{t}}', { t: s.title })) + '"' + (busy ? ' disabled' : '') + '>' + ICON_PLUS + esc(busy ? T(api, 'saving', 'Saving…') : T(api, 'add-lib', 'Add to library')) + '</button>';
    var labels = ((api.S.courses && api.S.courses.list) || []).map(function (c) { return c.label; }), now = x.course_label || '';
    if (now && labels.indexOf(now) < 0) labels.push(now);
    return '<div class="srx-in"><span class="srx-ok">' + ICON_CHECK + esc(T(api, 'in-lib2', 'In your library')) + '</span>' +
      (st.fresh[x.id] && !(x.library && Object.keys(x.library).length) ? '<button type="button" class="srx-undo" data-act="src-undo" data-k="' + k + '" aria-label="' + esc(T(api, 'undo-t', 'Undo: remove {{t}} from your library', { t: s.title })) + '">' + esc(T(api, 'undo', 'Undo')) + '</button>' : '') + '</div>' +
      '<select class="srx-course" data-src-course data-k="' + k + '" aria-label="' + esc(T(api, 'course-t', 'Course for {{t}}', { t: s.title })) + '"><option value="">' + esc(api.T('no-course', 'No course')) + '</option>' +
      labels.map(function (l) { return '<option value="' + esc(l) + '"' + (l === now ? ' selected' : '') + '>' + esc(l) + '</option>'; }).join('') + '</select>' +
      (side ? '<button type="button" class="srx-btn" data-act="src-show" data-id="' + esc(x.id) + '">' + esc(T(api, 'show', 'Show on shelf')) + '</button>' : '');
  }

  // Redraws only what a click changed (the panel, the marked result, the library buttons), so the list never jumps or flickers.
  function paint(api) {
    var box = document.getElementById('srcSide'); if (!box) return;
    var f = document.activeElement, inSide = box.contains(f), v = visible(), cur = current();
    var mark = f && f.getAttribute && (f.getAttribute('data-k') || f.getAttribute('data-act')) ? { k: f.getAttribute('data-k'), a: f.getAttribute('data-act'), v: f.getAttribute('data-v') } : null;
    var old = box.querySelector('.srx-body'), top = old ? old.scrollTop : 0, sheet = box.querySelector('.srx-side'), stop = sheet ? sheet.scrollTop : 0, same = box._k === (cur ? keyFor(cur) + st.tab : '');
    box.innerHTML = sideHtml(api); box._k = cur ? keyFor(cur) + st.tab : '';
    if (same) { var nb = box.querySelector('.srx-body'); if (nb) nb.scrollTop = top; box.querySelector('.srx-side').scrollTop = stop; }
    var items = document.querySelectorAll('.srx-list .srx-item');
    for (var i = 0; i < items.length; i++) {
      var s = v[i]; if (!s || items[i].getAttribute('data-k') !== keyFor(s)) continue;
      items[i].setAttribute('aria-current', String(s === cur));
      var lib = items[i].querySelector('.srx-lib'), h = libHtml(api, s, false); if (lib._h !== h) { lib.innerHTML = h; lib._h = h; }
    }
    if (mark && !document.body.contains(f)) {   // keep the keyboard where it was
      var root = inSide ? box : document.querySelector('.srx-list'), all = root ? root.querySelectorAll('button,select') : [], hit = null;
      for (var j = 0; j < all.length && !hit; j++) if (mark.k ? all[j].getAttribute('data-k') === mark.k && (mark.a !== null || all[j].tagName === 'SELECT') : all[j].getAttribute('data-act') === mark.a && all[j].getAttribute('data-v') === mark.v) hit = all[j];
      if (hit) hit.focus({ preventScroll: true });
    }
  }

  function sideHtml(api) {
    var esc = api.esc, s = st.results ? current() : null;
    if (!s) return '<aside class="srx-side" aria-label="' + esc(T(api, 'details', 'Publication details')) + '"><div class="srx-side-in"><p class="srx-fine">' + esc(T(api, 'side-empty', 'Pick a result to see its abstract, free copies, citations and related work.')) + '</p></div></aside>';
    var a = accessOf(s);
    var tabs = [['overview', 'Overview'], ['access', 'Access'], ['cite', 'Cite'], ['related', 'Related']];
    var body = '';
    if (st.tab === 'overview') {
      var facts = [[T(api, 'f-type', 'Type'), T(api, 't-' + s.type, TYPE[s.type] || TYPE.other)], [T(api, 'f-year', 'Published'), s.date || s.year || ''],
        [T(api, 'f-in', 'In'), s.venue], [T(api, 'f-vol', 'Volume, issue, pages'), [s.volume, s.issue ? '(' + s.issue + ')' : '', s.pages ? ', ' + s.pages : ''].join('').replace(/^,\s*/, '')],
        [T(api, 'f-pub', 'Publisher'), s.publisher], [T(api, 'f-lang', 'Language'), s.language ? s.language.toUpperCase() : ''],
        [T(api, 'f-cites', 'Cited by'), s.cites != null ? T(api, 'cites-n', '{{n}} works', { n: s.cites.toLocaleString() }) : '']].filter(function (f) { return f[1]; });
      body = (s.retracted ? '<p class="srx-err" style="margin:0">' + esc(T(api, 'ret-warn', 'This work has been retracted. Do not rely on it, and do not cite it as evidence.')) + '</p>' : '') +
        (s.abstract ? '<span class="srx-lbl">' + esc(T(api, 'abs-l', 'Abstract (from the index, as published)')) + '</span><p class="srx-abs">' + esc(s.abstract) + '</p>' : '<p class="srx-fine">' + esc(T(api, 'no-abs', 'The index has no abstract for this work. Open it to read the summary on the publisher’s page.')) + '</p>') +
        '<div class="srx-facts">' + facts.map(function (f) { return '<div><b>' + esc(f[0]) + '</b>' + esc(f[1]) + '</div>'; }).join('') + '</div>' +
        (s.doi ? '<p class="srx-fine">DOI <a href="https://doi.org/' + esc(s.doi) + '" target="_blank" rel="noopener noreferrer">' + esc(s.doi) + '</a></p>' : '');
    } else if (st.tab === 'access') {
      var ac = s.access || {};
      body = '<span class="srx-pill ' + a + '" style="align-self:flex-start">' + esc(a === 'free' ? T(api, 'free', 'Free full text') : a === 'none' ? T(api, 'no-free', 'No free copy found') : T(api, 'unknown', 'Access unknown')) + '</span>' +
        '<p class="srx-fine" style="font-size:13.5px">' + esc(a === 'free'
          ? T(api, 'acc-free', 'A legal free copy is available: {{v}}.', { v: VERSION[ac.version] || T(api, 'acc-v-unknown', 'version not stated') })
          : a === 'none' ? T(api, 'acc-none', 'No legal free copy was found. Your university library may give you access through the publisher page, or ask a tutor who has the paper.')
            : T(api, 'acc-unknown', 'The index does not say whether a free copy exists. Try the publisher page or your university library.')) + '</p>' +
        (ac.license ? '<p class="srx-fine">' + esc(T(api, 'licence', 'Licence: {{l}}', { l: licenceName(ac.license) })) + '</p>' : '') +
        (ac.checkedBy ? '<p class="srx-fine">' + esc(T(api, 'checked-by', 'Checked by {{s}}', { s: ac.checkedBy })) + '</p>' : '') +
        '<div style="display:flex;gap:8px;flex-wrap:wrap">' + (a === 'free' && ac.url ? '<a class="srx-btn pri" href="' + esc(ac.url) + '" target="_blank" rel="noopener noreferrer">' + esc(T(api, 'read-free', 'Read free copy')) + '</a>' : '') +
        (ac.pdf ? '<a class="srx-btn" href="' + esc(ac.pdf) + '" target="_blank" rel="noopener noreferrer">PDF</a>' : '') +
        (s.url ? '<a class="srx-btn" href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer">' + esc(T(api, 'publisher', 'Publisher page')) + '</a>' : '') + '</div>';
    } else if (st.tab === 'cite') {
      body = '<div class="srx-styles" role="group" aria-label="' + esc(T(api, 'style', 'Citation style')) + '">' + STYLES.map(function (x) { return '<button type="button" data-act="src-style" data-v="' + x[0] + '" aria-pressed="' + (st.style === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div>' +
        '<pre class="srx-cite' + (st.style === 'bibtex' ? ' code' : '') + '" id="srcCite">' + esc(cite(s, st.style)) + '</pre>' +
        '<div><button type="button" class="srx-btn pri" data-act="src-copy">' + esc(T(api, 'copy', 'Copy citation')) + '</button></div>' +
        '<p class="srx-fine">' + esc(T(api, 'check2', 'Built only from the record’s own details: nothing is filled in by guessing. Check it against your department’s style guide.')) + '</p>';
    } else {
      var key = s.id || s.doi, rel = st.related[key];
      if (!s.related || !s.related.length) body = '<p class="srx-fine">' + esc(T(api, 'rel-none', 'The index lists no related works for this one.')) + '</p>';
      else if (rel === 'error') body = '<p class="srx-fine">' + esc(T(api, 'rel-err', 'Related works could not be loaded. Try again in a minute.')) + '</p>';
      else if (!rel) body = '<p class="srx-fine">' + esc(T(api, 'rel-busy', 'Loading related works…')) + '</p>';
      else body = '<div class="srx-rel">' + rel.map(function (r, i) { return '<button type="button" data-act="src-rel" data-i="' + i + '">' + esc(r.title) + '<small>' + esc([shortAuthors(r.authors), r.year, r.venue].filter(Boolean).join(' · ')) + '</small></button>'; }).join('') + '</div>';
    }
    var read = a === 'free' && s.access.url ? s.access.url : s.url;
    return '<div class="srx-scrim' + (st.open ? ' open' : '') + '" data-act="src-close"></div>' +
      '<aside class="srx-side' + (st.open ? ' open' : '') + '" aria-label="' + esc(T(api, 'details', 'Publication details')) + '"><div class="srx-side-in">' +
      '<button type="button" class="srx-close" data-act="src-close" aria-label="' + esc(api.T('close', 'Close')) + '">×</button>' +
      '<div class="srx-tabs" role="tablist">' + tabs.map(function (t) { return '<button type="button" role="tab" data-act="src-tab" data-v="' + t[0] + '" aria-selected="' + (st.tab === t[0]) + '">' + esc(T(api, 'tab-' + t[0], t[1])) + '</button>'; }).join('') + '</div>' +
      '<div class="srx-body"><h2 id="srcDetH" tabindex="-1">' + esc(s.title) + '</h2>' + (s.authors && s.authors.length ? '<p class="srx-auth">' + esc(longAuthors(s.authors)) + '</p>' : '') +
      body + '<p class="srx-fine">' + esc(T(api, 'found-by', 'Found by {{s}}', { s: (s.from || []).join(', ') })) + '</p></div>' +
      '<div class="srx-acts">' + (read ? '<a class="srx-btn pri" href="' + esc(read) + '" target="_blank" rel="noopener noreferrer">' + esc(a === 'free' ? T(api, 'read-free', 'Read free copy') : T(api, 'publisher', 'Publisher page')) + '</a>' : '') +
      (st.tab !== 'cite' ? '<button type="button" class="srx-btn" data-act="src-tab" data-v="cite">' + esc(T(api, 'cite', 'Cite')) + '</button>' : '') +
      '<div class="srx-lib">' + libHtml(api, s, true) + '</div></div></div></aside>';
  }

  /* ---------------------------------------------------------------- events */
  function act(b, api) {
    var a = b.getAttribute('data-act'), v = b.getAttribute('data-v'), i = +b.getAttribute('data-i');
    if (a === 'src-pick') {
      st.sel = i; st.open = true; if (st.tab === 'related') st.tab = 'overview'; paint(api);
      if (window.innerWidth <= 900) { var c = document.querySelector('.srx-side.open .srx-close'); if (c) c.focus(); }
      return;
    }
    if (a === 'src-tab') { st.tab = v; paint(api); if (v === 'related') loadRelated(api, current()); var tb = document.querySelector('.srx-tabs [data-v="' + v + '"]'); if (tb) tb.focus({ preventScroll: true }); return; }
    if (a === 'src-style') { st.style = v || 'apa'; paint(api); var p = document.querySelector('.srx-styles [data-v="' + st.style + '"]'); if (p) p.focus({ preventScroll: true }); return; }
    if (a === 'src-copy') { var s = current(); if (s) copy(cite(s, st.style), api); return; }
    if (a === 'src-add') { add(api, byKey(b.getAttribute('data-k'))); return; }
    if (a === 'src-undo') { undo(api, byKey(b.getAttribute('data-k'))); return; }
    if (a === 'src-show') { if (window.StudyLibrary) window.StudyLibrary.show('resource:' + b.getAttribute('data-id')); return; }
    if (a === 'src-close') { close(api); return; }
    if (a === 'src-topic') { st.topic = st.topic === v ? '' : v; st.sel = 0; api.render(); return; }
    if (a === 'src-mode') { st.mode = v; if (st.results) search(api); else api.render(); return; }
    if (a === 'src-free') { st.openOnly = !st.openOnly; if (st.results) search(api); else api.render(); return; }
    if (a === 'src-more') { search(api, true); return; }
    if (a === 'src-retry') { search(api, false); return; }
    if (a === 'src-try') { st.q = v; search(api); return; }
    if (a === 'src-rel') {
      var cur = current(), list = cur && st.related[cur.id || cur.doi];
      if (Array.isArray(list) && list[i]) { st.results.splice(st.results.indexOf(cur) + 1, 0, list[i]); st.topic = ''; st.sel = visible().indexOf(list[i]); st.tab = 'overview'; api.render(); var n = document.querySelector('.srx-item[aria-current="true"]'); if (n) n.scrollIntoView({ block: 'nearest' }); }
      return;
    }
  }

  function submit(form, api) {
    st.q = String(form.querySelector('[name=q]').value || '').trim().slice(0, 300);
    search(api);
  }

  function close(api) {
    st.open = false; paint(api);
    var p = document.querySelector('.srx-item[aria-current="true"] .srx-pick'); if (p) p.focus({ preventScroll: true });
  }

  // Filter selects change without a click: listen once, by delegation.
  document.addEventListener('change', function (e) {
    var cs = e.target && e.target.closest && e.target.closest('[data-src-course]');
    if (cs && window.__srcApi) { setCourse(window.__srcApi, byKey(cs.getAttribute('data-k')), cs.value); return; }
    var el = e.target && e.target.closest && e.target.closest('[data-src-filter]'); if (!el || !window.__srcApi) return;
    if (el.getAttribute('data-src-filter') === 'year') st.fromYear = el.value; else st.lang = el.value;
    if (st.results) search(window.__srcApi); else window.__srcApi.render();
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && st.open && window.innerWidth <= 900 && window.__srcApi) close(window.__srcApi); });

  function after(api) {
    window.__srcApi = api; startCore();
    var box = document.getElementById('srcSide'), cur = st.results ? current() : null; if (box) box._k = cur ? keyFor(cur) + st.tab : '';
  }

  window.StudySources = { view: view, act: act, submit: submit, after: after, cite: cite };
})();

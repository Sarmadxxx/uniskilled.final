/* Study Campus: Find sources (#/sources).
 * Searches free scholarly indexes (OpenAlex, Crossref, arXiv, DOAJ, with free PDFs found through Unpaywall)
 * through UniSkilled's server function "find-sources", so the services never see who is searching.
 * Each result can be opened, cited (APA 7, MLA 9, Chicago author-date, Harvard, BibTeX) and saved to a
 * course as a link in Notes & files. In the preview (?demo=1) the results are a fixed sample.
 * Loaded by studyhq.html; studyhq.js calls StudySources.view / act / submit. */
(function () {
  'use strict';

  var st = { q: '', openOnly: false, fromYear: '', busy: false, results: null, err: '', asked: null, cite: {}, style: 'apa', saved: {}, course: '' };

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

  /* ---------------------------------------------------------------- sample for the preview */
  // A real record (checked against Crossref), so the preview shows how a result looks.
  var SAMPLE = [{
    title: 'Inference by Eye: Confidence Intervals and How to Read Pictures of Data', authors: [{ given: 'Geoff', family: 'Cumming' }, { given: 'Sue', family: 'Finch' }],
    year: 2005, venue: 'American Psychologist', volume: '60', issue: '2', pages: '170–180', doi: '10.1037/0003-066X.60.2.170', url: 'https://doi.org/10.1037/0003-066X.60.2.170',
    pdf: '', oa: false, type: 'article', cites: null, from: ['OpenAlex', 'Crossref']
  }];

  /* ---------------------------------------------------------------- search */
  async function search(api) {
    var q = st.q.trim();
    if (q.length < 2) { st.err = api.T('src.e-short', 'Type at least two letters.'); api.render(); return; }
    st.busy = true; st.err = ''; st.results = null; st.cite = {}; api.render();
    try {
      if (api.demo) {
        await new Promise(function (r) { setTimeout(r, 300); });
        st.results = SAMPLE.slice(); st.asked = null; st.sample = true;
      } else {
        if (!window._sb || !window._sb.functions) throw new Error('offline');
        var r = await window._sb.functions.invoke('find-sources', { body: { q: q, openOnly: st.openOnly, fromYear: st.fromYear ? +st.fromYear : null } });
        if (r.error || !r.data || !Array.isArray(r.data.results)) throw r.error || new Error('bad answer');
        st.results = r.data.results; st.asked = r.data.asked || null; st.sample = false;
      }
      try { if (window.posthog) window.posthog.capture('studyhq_sources_search', { n: st.results.length }); } catch (e) { /* analytics off */ }
    } catch (e) {
      st.err = navigator.onLine === false ? api.T('src.e-off', 'You are offline. Find sources needs the internet.') : api.T('src.e-fail', 'The search services could not be reached. Please try again in a minute.');
    }
    st.busy = false; api.render();
    var h = document.getElementById('srcHead'); if (h && st.results) h.focus();
  }

  async function save(api, i) {
    var s = st.results && st.results[i]; if (!s) return;
    var sel = document.getElementById('srcC' + i), course = sel ? sel.value : st.course;
    var url = s.pdf && !s.url ? s.pdf : (s.url || s.pdf);
    if (!/^https:\/\//i.test(url || '')) { api.toast(api.T('src.e-link', 'This source has no web link to save.')); return; }
    try {
      await api.addItem({ kind: 'resource', title: String(s.title).slice(0, 200), url: url, course_label: course || null, body: cite(s, 'apa') + (s.pdf && s.pdf !== url ? '\n\nFree PDF: ' + s.pdf : '') });
      st.saved[i] = course || api.T('no-course', 'No course'); st.course = course;
      api.render(); api.toast(api.T('src.saved', 'Saved to Notes & files'));
    } catch (e) { api.toast(api.T('e.save', 'That didn’t save. Please try again.')); }
  }

  function copy(text, api) {
    var done = function () { api.toast(api.T('src.copied', 'Citation copied')); };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
    function fallback() {
      var ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); done(); } catch (e) { /* the text stays selectable on the page */ } ta.remove();
    }
  }

  /* ---------------------------------------------------------------- view */
  function css() {
    if (document.getElementById('src-css')) return;
    var s = document.createElement('style'); s.id = 'src-css';
    s.textContent = [
      '.src{display:grid;gap:16px;max-width:1100px}',
      '.src-h h1{margin:4px 0 6px;font-size:clamp(26px,2.6vw,32px);font-weight:800;letter-spacing:-.025em;color:var(--cp-ink,#1A3763)}',
      '.src-h p{margin:0;max-width:680px;color:var(--cp-mu,#5B6B85);font-size:14.5px;line-height:1.5}',
      '.src-form{display:grid;gap:10px;background:var(--cp-card,#fff);border:1px solid var(--cp-ln,#E3E8F0);border-radius:20px;padding:16px}',
      '.src-bar{display:flex;gap:10px;align-items:center;border:1px solid var(--cp-ln,#E3E8F0);border-radius:14px;padding:6px 6px 6px 14px;background:var(--cp-card,#fff)}',
      '.src-bar:focus-within{border-color:var(--cp-act,#0B6FAF);box-shadow:0 0 0 3px rgba(11,111,175,.15)}',
      '.src-bar svg{flex:none;color:var(--cp-mu,#5B6B85)}',
      '.src-bar input{flex:1;min-width:0;height:40px;border:0;outline:0;background:transparent;color:var(--cp-ink,#1A3763);font:inherit;font-size:16px}',
      '.src-go{flex:none;height:40px;padding:0 20px;border:0;border-radius:11px;background:var(--cp-act,#0B6FAF);color:#fff;font:inherit;font-weight:700;font-size:14px;cursor:pointer}',
      '.src-go[disabled]{opacity:.6;cursor:default}',
      '.src-opts{display:flex;flex-wrap:wrap;gap:8px 18px;align-items:center;font-size:13.5px;color:var(--cp-tx,#22324F)}',
      '.src-opts label{display:inline-flex;gap:7px;align-items:center;cursor:pointer;font-weight:600}',
      '.src-opts select{height:34px;border:1px solid var(--cp-ln,#E3E8F0);border-radius:10px;background:var(--cp-card,#fff);color:inherit;font:inherit;font-size:13px;padding:0 8px}',
      '.src-opts input[type=checkbox]{width:17px;height:17px;accent-color:var(--cp-act,#0B6FAF)}',
      '.src-fine{margin:0;font-size:12.5px;line-height:1.5;color:var(--cp-mu,#5B6B85)}',
      '.src-res{display:grid;gap:10px}',
      '.src-res-h{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:baseline}',
      '.src-res-h h2{margin:0;font-size:17px;font-weight:800;color:var(--cp-ink,#1A3763);outline:none}',
      '.src-it{background:var(--cp-card,#fff);border:1px solid var(--cp-ln,#E3E8F0);border-radius:18px;padding:16px 18px;display:grid;gap:8px}',
      '.src-it h3{margin:0;font-size:15.5px;line-height:1.4;font-weight:700;color:var(--cp-ink,#1A3763)}',
      '.src-it h3 a{text-decoration:none}.src-it h3 a:hover{text-decoration:underline}',
      '.src-meta{font-size:13px;line-height:1.5;color:var(--cp-mu,#5B6B85)}',
      '.src-tags{display:flex;flex-wrap:wrap;gap:6px}',
      '.src-tag{font-size:11px;font-weight:800;border-radius:999px;padding:3px 9px;background:var(--cp-soft,#F3F6FA);color:var(--cp-tx,#22324F)}',
      '.src-tag.oa{background:#E7F8F0;color:#047857}.src-tag.pre{background:#F1ECFF;color:#4B32B0}',
      '.src-acts{display:flex;flex-wrap:wrap;gap:8px;align-items:center}',
      '.src-btn{display:inline-flex;align-items:center;gap:6px;height:34px;padding:0 12px;border-radius:10px;border:1px solid var(--cp-ln,#E3E8F0);background:var(--cp-card,#fff);color:var(--cp-ink,#1A3763);font:inherit;font-size:13px;font-weight:700;cursor:pointer;text-decoration:none}',
      '.src-btn:hover{border-color:var(--cp-act,#0B6FAF);color:var(--cp-act,#0B6FAF)}',
      '.src-btn.pri{background:var(--cp-act,#0B6FAF);border-color:var(--cp-act,#0B6FAF);color:#fff}',
      '.src-save{display:inline-flex;gap:6px;align-items:center;margin-left:auto}',
      '.src-save select{height:34px;max-width:170px;border:1px solid var(--cp-ln,#E3E8F0);border-radius:10px;background:var(--cp-card,#fff);color:var(--cp-tx,#22324F);font:inherit;font-size:13px;padding:0 8px}',
      '.src-ok{font-size:13px;font-weight:700;color:#047857}',
      '.src-cite{border:1px solid var(--cp-ln,#E3E8F0);border-radius:14px;padding:12px;background:var(--cp-soft,#F3F6FA);display:grid;gap:10px}',
      '.src-styles{display:flex;flex-wrap:wrap;gap:6px}',
      '.src-styles button{height:30px;padding:0 11px;border-radius:999px;border:1px solid var(--cp-ln,#E3E8F0);background:var(--cp-card,#fff);color:var(--cp-tx,#22324F);font:inherit;font-size:12.5px;font-weight:700;cursor:pointer}',
      '.src-styles button[aria-pressed="true"]{background:var(--cp-act,#0B6FAF);border-color:var(--cp-act,#0B6FAF);color:#fff}',
      '.src-cite pre{margin:0;white-space:pre-wrap;word-break:break-word;font:13.5px/1.6 Manrope,system-ui,sans-serif;color:var(--cp-ink,#1A3763);user-select:all}',
      '.src-cite pre.code{font:12.5px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace}',
      '.src-empty{background:var(--cp-card,#fff);border:1px dashed var(--cp-ln,#E3E8F0);border-radius:18px;padding:22px;text-align:center;color:var(--cp-mu,#5B6B85);font-size:14px;line-height:1.55}',
      '.src-err{background:#FFF4E5;color:#7A4B00;border-radius:14px;padding:12px 14px;font-size:14px}',
      '.src-sample{background:#EEF5FB;color:#0B4F7C;border-radius:14px;padding:10px 14px;font-size:13.5px}',
      '.src-ideas{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin-top:12px}',
      '.src-ideas button{font:inherit;font-size:13px;font-weight:600;color:var(--cp-tx,#22324F);background:var(--cp-soft,#F3F6FA);border:1px solid var(--cp-ln,#E3E8F0);border-radius:999px;padding:7px 13px;cursor:pointer}',
      'html[data-theme="dark"] .src-tag.oa{background:rgba(126,240,194,.1);color:#7EF0C2}html[data-theme="dark"] .src-tag.pre{background:rgba(183,156,255,.12);color:#E2D8FF}',
      'html[data-theme="dark"] .src-ok{color:#7EF0C2}html[data-theme="dark"] .src-err{background:rgba(255,196,120,.1);color:#FFD27A}html[data-theme="dark"] .src-sample{background:rgba(155,227,255,.08);color:#9BE3FF}',
      'html[data-theme="dark"] :is(.src-form,.src-it){background:linear-gradient(180deg,#112650,#0F2147);border-color:rgba(155,227,255,.1)}',
      'html[data-theme="dark"] .src-go,html[data-theme="dark"] .src-btn.pri,html[data-theme="dark"] .src-styles button[aria-pressed="true"]{background:#28A9E0;border-color:#28A9E0;color:#04121F}',
      'html[data-theme="dark"] :is(.src-bar,.src-btn,.src-save select,.src-opts select,.src-styles button){background:transparent;border-color:rgba(155,227,255,.16)}',
      '@media (max-width:640px){.src-save{margin-left:0;width:100%}.src-save select{flex:1;max-width:none}.src-bar{padding-left:10px}.src-go{padding:0 14px}}'
    ].join('\n');
    document.head.appendChild(s);
  }

  function authorsShort(A) {
    if (!A || !A.length) return '';
    var n = A.slice(0, 3).map(function (a) { return (a.given ? a.given + ' ' : '') + a.family; });
    return n.join(', ') + (A.length > 3 ? ' et al.' : '');
  }

  function view(api) {
    css();
    var T = api.T, esc = api.esc;
    var courses = (api.S.courses && api.S.courses.list) || [];
    var opts = function (sel) { return '<option value="">' + esc(T('no-course', 'No course')) + '</option>' + courses.map(function (c) { return '<option' + (c.label === sel ? ' selected' : '') + '>' + esc(c.label) + '</option>'; }).join(''); };
    var y = new Date().getFullYear();
    var years = ['', y - 2, y - 5, y - 10, y - 20];
    var h = '<div class="src"><header class="src-h"><h1>' + esc(T('src.h', 'Find sources')) + '</h1><p>' +
      esc(T('src.sub', 'Search more than 250 million scholarly papers, books and preprints. Cite them in one click and save them to your courses.')) + '</p></header>' +
      '<form class="src-form" data-form="src-search" role="search"><div class="src-bar">' + api.ic('search', 18) +
      '<label class="sr" for="srcQ">' + esc(T('src.label', 'Topic or title')) + '</label>' +
      '<input id="srcQ" name="q" maxlength="200" autocomplete="off" placeholder="' + esc(T('src.ph', 'Topic, title or author, e.g. confidence intervals')) + '" value="' + esc(st.q) + '">' +
      '<button class="src-go" type="submit"' + (st.busy ? ' disabled' : '') + '>' + esc(st.busy ? T('src.busy', 'Searching…') : T('search', 'Search')) + '</button></div>' +
      '<div class="src-opts"><label><input type="checkbox" name="oa"' + (st.openOnly ? ' checked' : '') + '> ' + esc(T('src.oa', 'Free to read only')) + '</label>' +
      '<label>' + esc(T('src.since', 'Published')) + ' <select name="y">' + years.map(function (v) { return '<option value="' + v + '"' + (String(v) === String(st.fromYear) ? ' selected' : '') + '>' + esc(v ? T('src.since-y', 'since {{y}}', { y: v }) : T('src.any', 'any year')) + '</option>'; }).join('') + '</select></label></div>' +
      '<p class="src-fine">' + esc(T('src.fine', 'Results come from OpenAlex, Crossref, arXiv and DOAJ, with free PDFs found through Unpaywall. Your search goes through UniSkilled’s server, so these services don’t see who you are. Nothing is saved unless you save it.')) + '</p></form>';

    if (st.err) h += '<div class="src-err" role="alert">' + esc(st.err) + '</div>';
    if (st.busy) h += '<div class="src-empty" aria-live="polite">' + esc(T('src.busy-long', 'Searching OpenAlex, Crossref, arXiv and DOAJ…')) + '</div>';
    else if (st.results) {
      h += '<section class="src-res" aria-labelledby="srcHead"><div class="src-res-h"><h2 id="srcHead" tabindex="-1">' +
        esc(st.results.length === 1 ? T('src.n1', '1 source for “{{q}}”', { q: st.q }) : st.results.length ? T('src.n', '{{n}} sources for “{{q}}”', { n: st.results.length, q: st.q }) : T('src.none', 'Nothing found for “{{q}}”', { q: st.q })) + '</h2>' +
        (st.asked ? '<span class="src-fine">' + esc(Object.keys(st.asked).map(function (k) { return k + ' ' + st.asked[k]; }).join(' · ')) + '</span>' : '') + '</div>';
      if (st.sample) h += '<div class="src-sample">' + esc(T('src.sample', 'Preview: this is one sample record. Sign in to search for real.')) + '</div>';
      if (!st.results.length) h += '<div class="src-empty">' + esc(T('src.none-s', 'Try fewer or other words, an English term, or switch off “Free to read only”.')) + '</div>';
      h += st.results.map(function (s, i) {
        var meta = [authorsShort(s.authors), s.year, s.venue].filter(Boolean).map(String).join(' · ');
        var tags = (s.oa ? '<span class="src-tag oa">' + esc(T('src.free', 'Free to read')) + '</span>' : '') + (s.type === 'preprint' ? '<span class="src-tag pre">' + esc(T('src.pre', 'Preprint, not peer reviewed')) + '</span>' : '') +
          (s.cites ? '<span class="src-tag">' + esc(T('src.cites', 'Cited {{n}} times', { n: s.cites })) + '</span>' : '') + '<span class="src-tag">' + esc(T('src.via', 'via {{s}}', { s: (s.from || []).join(', ') })) + '</span>';
        var open = st.cite[i];
        var styleBtns = STYLES.map(function (x) { return '<button type="button" data-act="src-style" data-v="' + x[0] + '" data-i="' + i + '" aria-pressed="' + (st.style === x[0]) + '">' + x[1] + '</button>'; }).join('');
        var txt = open ? cite(s, st.style) : '';
        return '<article class="src-it"><h3>' + (s.url ? '<a href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer">' + esc(s.title) + '</a>' : esc(s.title)) + '</h3>' +
          (meta ? '<div class="src-meta">' + esc(meta) + '</div>' : '') + '<div class="src-tags">' + tags + '</div>' +
          '<div class="src-acts">' + (s.url ? '<a class="src-btn" href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer">' + esc(T('src.open', 'Open')) + '</a>' : '') +
          (s.pdf ? '<a class="src-btn" href="' + esc(s.pdf) + '" target="_blank" rel="noopener noreferrer">' + esc(T('src.pdf', 'Free PDF')) + '</a>' : '') +
          '<button type="button" class="src-btn' + (open ? ' pri' : '') + '" data-act="src-cite" data-i="' + i + '" aria-expanded="' + !!open + '">' + esc(T('src.cite', 'Cite')) + '</button>' +
          (st.saved[i] ? '<span class="src-save src-ok">' + esc(T('src.saved-to', 'Saved to {{c}}', { c: st.saved[i] })) + '</span>' :
            '<span class="src-save"><label class="sr" for="srcC' + i + '">' + esc(T('src.course', 'Course')) + '</label><select id="srcC' + i + '">' + opts(st.course) + '</select><button type="button" class="src-btn" data-act="src-save" data-i="' + i + '">' + esc(T('src.save', 'Save to course')) + '</button></span>') + '</div>' +
          (open ? '<div class="src-cite"><div class="src-styles" role="group" aria-label="' + esc(T('src.style', 'Citation style')) + '">' + styleBtns + '</div><pre' + (st.style === 'bibtex' ? ' class="code"' : '') + ' id="srcT' + i + '">' + esc(txt) + '</pre>' +
            '<div><button type="button" class="src-btn pri" data-act="src-copy" data-i="' + i + '">' + esc(T('src.copy', 'Copy citation')) + '</button></div>' +
            '<p class="src-fine">' + esc(T('src.check', 'Check it against your department’s style guide: indexes sometimes miss a page number or an accent.')) + '</p></div>' : '') + '</article>';
      }).join('') + '</section>';
    } else {
      h += '<div class="src-empty">' + esc(T('src.start', 'Type a topic from your course, for example from a lecture title or an essay question.')) + '</div>';
    }
    return h + '</div>';
  }

  function act(b, api) {
    var a = b.getAttribute('data-act'), i = +b.getAttribute('data-i');
    if (a === 'src-cite') { st.cite[i] = !st.cite[i]; api.render(); return; }
    if (a === 'src-style') { st.style = b.getAttribute('data-v') || 'apa'; st.cite[i] = true; api.render(); var p = document.querySelector('[data-act="src-style"][data-i="' + i + '"][aria-pressed="true"]'); if (p) p.focus(); return; }
    if (a === 'src-copy') { var s = st.results && st.results[i]; if (s) copy(cite(s, st.style), api); return; }
    if (a === 'src-save') { save(api, i); return; }
  }

  function submit(form, api) {
    st.q = String(form.querySelector('[name=q]').value || '').trim().slice(0, 200);
    st.openOnly = !!form.querySelector('[name=oa]').checked;
    st.fromYear = form.querySelector('[name=y]').value || '';
    search(api);
  }

  window.StudySources = { view: view, act: act, submit: submit, cite: cite };
})();

/* Study Campus: Quiz me, reading Word files, slides and text in the browser. PDFs are read by studyhq-reader.js.
 * Nothing is sent anywhere for this: the text is saved as private notes in the student's own account (library.quizDoc),
 * because the file storage takes PDFs and pictures only. The file itself is not kept.
 *   read(file)    → { name, text }  headings are lines starting with "# ", slides are "# Slide 3: Title"
 *   split(text)   → pieces that fit into one note each
 *   digest(text)  → the same record a PDF gives: chapters, slide numbers and facts
 * Every failure has its own code, so the page can say what went wrong and what to do. */
(function (root) {
  'use strict';
  var L = root.StudyQuizLogic || (typeof require === 'function' ? require('./studyhq-quiz-logic.js') : null);
  var MAX = 20 * 1048576, NOTE = 19000, NOTES = 20;
  function fail(code) { var e = new Error(code); e.code = code; return e; }
  // The entries whose name matches, as text. Capped by what really comes out, so a small file cannot unpack into a huge one.
  async function unzip(buf, want) {
    var v = new DataView(buf), u = new Uint8Array(buf), e = buf.byteLength - 22, low = Math.max(0, e - 65535), out = {}, sum = 0; while (e >= low && v.getUint32(e, true) !== 0x06054b50) e--; if (e < low || e < 0) throw fail('broken');
    var n = v.getUint16(e + 10, true), at = v.getUint32(e + 16, true);
    for (var i = 0; i < n; i++) {
      if (v.getUint32(at, true) !== 0x02014b50) throw fail('broken');
      var m = v.getUint16(at + 10, true), cs = v.getUint32(at + 20, true), nl = v.getUint16(at + 28, true), xl = v.getUint16(at + 30, true), cl = v.getUint16(at + 32, true), lo = v.getUint32(at + 42, true), name = new TextDecoder().decode(u.subarray(at + 46, at + 46 + nl));
      if (want.test(name)) {
        var ds = lo + 30 + v.getUint16(lo + 26, true) + v.getUint16(lo + 28, true), raw = u.subarray(ds, ds + cs), dec = new TextDecoder(), t = '';
        if (!m) { sum += raw.length; t = dec.decode(raw); }
        else { var rd = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), c; while (!(c = await rd.read()).done) { sum += c.value.length; if (sum > 40e6) { rd.cancel(); throw fail('big'); } t += dec.decode(c.value, { stream: true }); } }
        out[name] = t;
      }
      at += 46 + nl + xl + cl;
    }
    return out;
  }
  function xml(s) { return new DOMParser().parseFromString(s, 'application/xml'); }
  function texts(p, tag) { return Array.from(p.getElementsByTagName(tag)).map(function (t) { return t.textContent; }).join('').replace(/\s+/g, ' ').trim(); }
  async function docx(buf) {
    var s = (await unzip(buf, /^word\/document\.xml$/))['word/document.xml']; if (!s) throw fail('broken');
    return Array.from(xml(s).getElementsByTagName('w:p')).map(function (p) { var st = p.getElementsByTagName('w:pStyle')[0], h = st && /^(heading|title|berschrift|titre)/i.test(String(st.getAttribute('w:val')).replace(/ü/i, '')), t = texts(p, 'w:t'); return t && (h ? '# ' + t.slice(0, 90) : t); }).filter(Boolean).join('\n');
  }
  async function pptx(buf) { // the slide title is the chapter, and the slide number is kept
    var z = await unzip(buf, /^ppt\/slides\/slide\d+\.xml$/), names = Object.keys(z).sort(function (a, b) { return a.match(/\d+/) - b.match(/\d+/); }); if (!names.length) throw fail('broken');
    return names.map(function (n) {
      var title = '', body = [];
      Array.from(xml(z[n]).getElementsByTagName('p:sp')).forEach(function (sp) { var ph = sp.getElementsByTagName('p:ph')[0], k = ph && ph.getAttribute('type'), ps = Array.from(sp.getElementsByTagName('a:p')).map(function (p) { return texts(p, 'a:t'); }).filter(Boolean); if (/title/i.test(k || '') && !title) title = ps.join(' '); else body = body.concat(ps); });
      if (!title && body.length > 1 && body[0].length < 70) title = body.shift();
      return '# Slide ' + n.match(/\d+/)[0] + (title ? ': ' + title.slice(0, 80) : '') + '\n' + body.join('\n');
    }).join('\n');
  }
  // Lists of terms become "Q:" and "A:" lines, the form every Study Campus note already understands.
  function cards(text) { var c = root.QuizEngine.importCards(text); return { n: c.cards.length, skipped: c.skipped, text: c.cards.map(function (x) { return 'Q: ' + x.q.replace(/\s+/g, ' ').slice(0, 300) + '\nA: ' + x.a.replace(/\s+/g, ' ').slice(0, 600); }).join('\n') }; }
  function text(s) { // pasted text or a text file
    s = String(s || '').replace(/^\uFEFF/, '').replace(/\u0000/g, '').trim(); if (!s) throw fail('empty');
    if (/\t|^q\s*[:.]/im.test(s) && s.indexOf('::') < 0) { var c = cards(s); if (c.n && c.n >= c.skipped) return c.text; } return s;
  }
  async function read(f) {
    if (f.size > MAX) throw fail('big'); if (!f.size) throw fail('empty'); var n = f.name.toLowerCase(), t;
    try { t = /\.docx$/.test(n) ? await docx(await f.arrayBuffer()) : /\.pptx$/.test(n) ? await pptx(await f.arrayBuffer()) : /\.(csv|tsv)$/.test(n) ? cards(await f.text()).text : /\.(txt|md)$/.test(n) ? text(await f.text()) : null; } catch (e) { throw e.code && WHY[e.code] ? e : fail('broken'); }
    if (t === null) throw fail('type'); return check(t);
  }
  function check(t) { var d = digest(t), qa = /^q\s*[:.].+\n+a\s*[:.]|.::.|\{\{.+\}\}/im.test(t); if (t.length < 200 && !qa) throw fail('empty'); if (!d.english && !qa) throw fail('lang'); if (!d.facts.defs.length && !d.facts.gaps.length && !qa) throw fail('thin'); if (t.length > NOTE * NOTES) throw fail('long'); return t; }
  function split(t) {
    var out = [], cur = ''; t.split('\n').forEach(function (l) { while (l.length > NOTE) { if (cur) { out.push(cur); cur = ''; } var i = l.lastIndexOf(' ', NOTE); if (i < 1) i = NOTE; out.push(l.slice(0, i)); l = l.slice(i + 1); } if (cur && cur.length + l.length + 1 > NOTE) { out.push(cur); cur = l; } else cur = cur ? cur + '\n' + l : l; });
    if (cur.trim()) out.push(cur); return out;
  }
  function digest(t) {
    var parts = [], bl = L.readNote(t).blocks.map(function (b) { var m = /^Slide (\d+)(?:: (.+))?$/.exec(b.s), p = m ? +m[1] : 0, s = m ? m[2] || 'Slide ' + m[1] : b.s, k = s ? parts.indexOf(s) : -1; if (s && k < 0) { parts.push(s); k = parts.length - 1; } return Object.assign(b, { s: s, p: p, m: [[0, p]], k: k }); });
    var chars = bl.reduce(function (n, b) { return n + b.t.length; }, 0), w = bl.map(function (b) { return b.t; }).join(' ').slice(0, 60000).toLowerCase().match(/[a-zà-ÿ]+/g) || [], en = w.filter(function (x) { return /^(the|of|and|to|in|is|that|for|with|are|by|this|be|or|from)$/.test(x); }).length, ok = w.length <= 40 ? w.length > 0 : en / w.length > .1;
    return { v: L.VERSION, total: 0, read: 0, chars: chars, english: ok, parts: parts, facts: ok ? L.facts({ blocks: bl, heads: [] }) : { defs: [], gaps: [], terms: [] } };
  }
  var WHY = {
    broken: 'This file is damaged and could not be opened. Download it again from where you got it.', lang: 'This text is not in English. The questions can be made from English texts only for now.', empty: 'There is too little text here to make questions. Add a longer text, or write your own questions.',
    big: 'This file is too large. The limit is 20 MB.', long: 'This text is too long to save as notes. Save it as a PDF and add that, or add only the chapters you need.', type: 'This kind of file cannot be read. Use PDF, Word (.docx), PowerPoint (.pptx), text, Markdown or CSV.', thin: 'No sentence here could be turned into a fair question. The rules need definitions such as “X is…” or “X refers to…”.'
  };
  var api = { read: read, text: function (s) { return check(text(s)); }, split: split, digest: digest, WHY: WHY };
  root.QuizFiles = api; if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

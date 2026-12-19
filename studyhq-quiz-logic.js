/* Study Campus: how Quiz me turns a student's own material into questions.
 *
 * Fixed rules only. No AI, no service, no key: everything runs in the student's browser.
 *   1. read(pages)      PDF text pieces → passages that keep their page and chapter
 *   2. facts(doc)       passages → glossary entries, definitions and sentences about a key term
 *   3. questions(facts) facts → multiple choice, true or false, missing word and flashcards
 * Every question carries the sentence it came from and its page, word for word. The rules prefer few good
 * questions over many: a sentence that needs the one before it, tells a story or cites a figure is left out.
 * Tested in tests/site/studyhq-quiz.test.mjs. English material only for now. */
(function (root) {
  'use strict';
  var VERSION = 1;

  /* ---------------------------------------------------------------- 1. reading */
  // pages: [{ n, items: [{ s, x, y, h, w, f }] }] in the order pdf.js gives them.
  function read(pages) {
    var sizes = {}, rep = {}, all = [];
    pages.forEach(function (p) {
      var L = [], c = null;
      p.items.forEach(function (i) {
        var blank = !i.s.trim();
        if (!c || (!blank && Math.abs(c.y - i.y) > Math.max(2, c.h * 0.45))) { if (blank) return; c = { y: i.y, x: i.x, h: i.h, s: '', xe: i.x, runs: [] }; L.push(c); }
        if (!i.s) return;
        if (i.x - c.xe > c.h * 0.18 && c.s && !/\s$/.test(c.s) && !/^\s/.test(i.s)) { c.s += ' '; }
        if (!blank) c.runs.push({ f: i.f, a: c.s.length, b: c.s.length + i.s.length });
        c.s += i.s; c.xe = i.x + i.w; if (!blank && i.h > c.h) c.h = i.h;
      });
      L = L.filter(function (l) { return l.s.trim(); });
      L.forEach(function (l) { sizes[l.h] = (sizes[l.h] || 0) + l.s.length; });
      var seen = {}; L.forEach(function (l) { var k = l.s.trim().replace(/\d+/g, '#'); if (!seen[k]) { seen[k] = 1; rep[k] = (rep[k] || 0) + 1; } });
      all.push({ n: p.n, L: L });
    });
    var body = +(Object.keys(sizes).sort(function (a, b) { return sizes[b] - sizes[a]; })[0] || 10), fonts = {};
    all.forEach(function (p) { p.L.forEach(function (l) { if (Math.abs(l.h - body) < 0.6) l.runs.forEach(function (r) { fonts[r.f] = (fonts[r.f] || 0) + r.b - r.a; }); }); });
    var main = Object.keys(fonts).sort(function (a, b) { return fonts[b] - fonts[a]; })[0], blocks = [], sec = '', cur = null, heads = [];
    all.forEach(function (p) {
      var prev = null;
      p.L.forEach(function (l) {
        var t = l.s.replace(/\s+/g, ' ').trim();
        if ((all.length > 4 && rep[l.s.trim().replace(/\d+/g, '#')] > all.length * 0.35) || /^[\d\s.|-]+$/.test(t)) return;   // running header, page number
        var bold = l.runs.length && l.runs.every(function (r) { return r.f !== main; });
        var head = t.length < 110 && /[A-Za-z]{3}/.test(t) && (l.h >= body * 1.12 || (bold && t.length < 70 && !/[.,;:]$/.test(t) && (!prev || prev.y - l.y > body * 1.5 || prev.head)));
        if (head) { if (prev && prev.head && Math.abs(prev.y - l.y) < l.h * 1.7 && heads.length) { sec = heads[heads.length - 1].t += ' ' + t; } else { sec = t; heads.push({ n: p.n, t: t, h: l.h }); } cur = null; prev = { head: 1, y: l.y }; return; }
        if (l.h < body * 0.8) { prev = null; return; }                                                              // footnotes, labels in figures
        var bullet = /^\s*[•▪◦‣●○■–-]\s+/.test(l.s), gap = prev && !prev.head && (prev.y - l.y > body * 1.75 || l.y > prev.y + body * 3);
        var entry = GLOSS.test(sec) && cur && cur.t && l.runs[0] && l.runs[0].f !== main && !l.runs.every(function (r) { return r.f !== main; });   // the next word in a list of key terms
        if (!cur || cur.sec !== sec || bullet || gap || entry) { cur = { sec: sec, hd: heads.length - 1, p: p.n, t: '', marks: [], em: [], lead: '' }; blocks.push(cur); }
        var raw = l.s.replace(/^\s*[•▪◦‣●○■–-]\s+/, function (m) { return ' '.repeat(m.length); }), lead0 = raw.length - raw.trimStart().length;
        if (/[a-z]-$/.test(cur.t) && /^[a-z]/.test(raw.trim())) cur.t = cur.t.slice(0, -1); else if (cur.t) cur.t += ' ';
        var at = cur.t.length; cur.marks.push([at, p.n]);
        var run = '', first = at === 0; l.runs.concat([{ f: main, a: l.s.length, b: l.s.length }]).forEach(function (r, i) {
          if (r.f !== main && i < l.runs.length) run += (run ? ' ' : '') + l.s.slice(r.a, r.b);
          else if (run) { var e = run.replace(/\s+/g, ' ').trim(); if (first && !cur.lead && raw.trim().indexOf(e.slice(0, 8)) === 0) cur.lead = e; cur.em.push(e); run = ''; }
        });
        cur.t += raw.slice(lead0).replace(/\s+/g, ' ').replace(/\s*\(\s*\)/g, '').trim(); prev = { y: l.y };
      });
    });
    var P = partsOf(heads), out = blocks.filter(function (b) { return b.t.length > 2; }).map(function (b) { return { s: b.sec, p: b.p, t: b.t, m: b.marks, e: b.em, l: b.lead, k: b.hd < 0 ? -1 : P.of[b.hd] }; });
    return { v: VERSION, pages: pages.length, blocks: out, heads: heads, parts: P.list };
  }
  // Chapters: the largest size of heading that gives a short list. The same title twice is one chapter.
  function partsOf(heads) {
    var by = {}, best = null; heads.forEach(function (h) { (by[h.h] = by[h.h] || {})[h.t.toLowerCase()] = 1; });
    Object.keys(by).map(Number).sort(function (a, b) { return b - a; }).some(function (h) { var n = Object.keys(by[h]).length; if (n >= 3 && n <= 30) { best = h; return true; } return false; });
    var list = [], ix = {}, now = -1, of = heads.map(function (h) { if (best !== null && h.h === best) { var k = h.t.toLowerCase(); if (ix[k] === undefined) { ix[k] = list.length; list.push(h.t.slice(0, 90)); } now = ix[k]; } return now; });
    return { list: list, of: of };
  }
  // Roughly: is this English? Counts the small words every English text is full of.
  function english(blocks) {
    var w = 0, n = 0, t = blocks.slice(0, 400).map(function (b) { return b.t; }).join(' ').slice(0, 60000).toLowerCase().match(/[a-zà-ÿ]+/g) || [];
    t.forEach(function (x) { n++; if (/^(the|of|and|to|in|is|that|for|with|are|by|this|be|or|from)$/.test(x)) w++; });
    return n < 40 || w / n > 0.1;
  }
  // Everything the page needs to keep about one file. Small enough to store; the text itself is not kept.
  function digest(pages, total) {
    var d = read(pages), chars = d.blocks.reduce(function (a, b) { return a + b.t.length; }, 0), ok = english(d.blocks);
    return { v: VERSION, total: total || pages.length, read: pages.length, chars: chars, english: ok, parts: d.parts, facts: ok ? facts(d) : { defs: [], gaps: [], terms: [] } };
  }
  // Notes of one course, read as one notebook: each note is a chapter.
  function digestNotes(notes) {
    var blocks = []; notes.forEach(function (n, i) { readNote(n.body).blocks.forEach(function (b) { b.k = i; b.s = b.s || n.title; blocks.push(b); }); });
    var ok = english(blocks); return { v: VERSION, total: 0, read: 0, chars: blocks.reduce(function (a, b) { return a + b.t.length; }, 0), english: ok, parts: notes.map(function (n) { return n.title; }), facts: ok ? facts({ blocks: blocks, heads: [] }) : { defs: [], gaps: [], terms: [] } };
  }
  // A note or a pasted text: lines are passages, there are no pages.
  function readNote(text) {
    var sec = '', out = [];
    String(text || '').split(/\r?\n/).forEach(function (l) { l = l.replace(/\s+/g, ' ').trim(); if (!l || /^(q|a|question|answer)\s*[:.]/i.test(l) || l.indexOf('::') > 0 || /\{\{/.test(l)) return; if (/^#{1,4}\s/.test(l)) { sec = l.replace(/^#+\s*/, ''); return; } out.push({ s: sec, p: 0, t: l.replace(/^[-*•]\s+/, ''), m: [[0, 0]], e: [], l: '' }); });
    return { v: VERSION, pages: 0, blocks: out, heads: [] };
  }

  /* ---------------------------------------------------------------- 2. facts */
  var ABB = /(\b(e\.g|i\.e|etc|vs|Dr|Mr|Mrs|Ms|Prof|Fig|Eq|No|cf|approx|U\.S|U\.K|al)\.|\b[A-Z]\.)$/;
  function sentences(b) {
    var out = [], st = 0, re = /[.!?]["”’)]*(?=\s+["“(]?[A-Z0-9])|[.!?]["”’)]*$/g, m;
    while ((m = re.exec(b.t))) { var e = m.index + m[0].length, s = b.t.slice(st, e); if (ABB.test(s.trim())) continue; push(s, st); st = e; }
    if (st < b.t.length) push(b.t.slice(st), st);
    function push(s, i) { i += s.length - s.trimStart().length; s = s.trim(); if (s) out.push({ t: s, sec: b.s, k: b.k, p: pageAt(b, i) }); }
    return out;
  }
  function pageAt(b, i) { var p = b.p; b.m.forEach(function (x) { if (x[0] <= i) p = x[1]; }); return p; }
  var GLOSS = /key terms|glossary|vocabulary|key definitions/i;
  var SKIP = /key concepts|self.?check|review questions|critical thinking|problems|exercises|references|bibliograph|further reading|acknowledg|contents|index$|learning (outcomes|objectives)|personal application|short answer|about the author|appendix|preface|copyright/i;
  var POINT = /^(it|its|this|that|these|those|they|he|she|we|you|i|his|her|their|such|both|here|there|but|and|or|so|yet|also|thus|therefore|hence|however|moreover|furthermore|similarly|then|another|other|others|many|most|some|several|consider|suppose|imagine|let|recall|note|notice|if|when|what|how|why|who|which|where|although|though|because|since|while|instead|second|third|finally|first|next|now|today|perhaps|one|two|three|in|on|for|as|at|by|with|from|to|of|after|before|during|under|over|between|each|either|neither|not|no|unlike|like|an? (example|result)|the (first|second|third|last|next|result|reason|answer|problem|question|point|goal|idea|example|former|latter|other|same|above|following|term|word|key|main|most|only|best|difference|purpose|author|authors|researchers|study|studies|figure|table))\b/i;
  var VAGUE = /\b(this|that|these|those) (section|chapter|module|case|example|way|type|approach|process|study|figure|table|theory|idea|is|was|means)\b|\b(figure|fig\.?|table|section|chapter|equation|eq\.?|theorem|lemma|page)\s*\(?\d|\[\d|https?:|www\.|©|\bet al\b|\?|[A-Z]\d|\b[Ll]et[’']s\b|\bLet\b|\b(still|now)\b|\b(we|our|us|you|your|I|my|he|his|she|her)\b|\b(above|below|aforementioned|previously|earlier|latter|former)\b|[=<>∑∫√≤≥±×]|\(\d{4}|\d{4}\)|\.[A-Z]/;
  var WEAK = {}; ('thing things way ways part parts kind kinds type types form forms people person example examples case cases number numbers time times year years result results fact facts idea ideas point points problem problems question questions section chapter figure table something anything everything someone individual individuals group groups change changes effect effects factor factors level levels area areas order use uses work value values term terms word words book text course lecture slide slides note notes today world country countries student students author authors et al yes no not all none one two three four five true false important new different same good better best more less many much first second third last next only also very often usually sometimes always never').split(' ').forEach(function (w) { WEAK[w] = 1; });
  function cleanTerm(t) { return String(t).replace(/^(the|an?)\s+/i, '').replace(/[“”"‘’'*:;,.]+$/g, '').replace(/^[“”"‘’'*(]+/, '').replace(/\s+/g, ' ').trim(); }
  function okTerm(t) {
    var w = t.split(' '), n = w.length;
    if (t.length < 3 || /-$/.test(t) || t.length > 48 || n > 5 || /[^A-Za-z0-9À-ÿ' \-–()]/.test(t) || !/[A-Za-z]{3}/.test(t)) return false;
    if (/^(it|this|that|these|those|they|he|she|we|you|i|there|here|what|who|which|one|some|many|most|another|both|such|and|or|but|if|when|while|although|because|in|on|for|as|at|by|with|from|to|of|not|no|is|are|was|be|all|each|every|any|other|explain|describe|discuss|define|compare|list|identify|see|note|yes|how|why)\b/i.test(t)) return false;
    if (/\b(is|are|was|were|be|been|has|have|had|can|could|will|would|may|might|must|should|do|does|did|the|that|which|who|than|then|because|if|and|or|of|to|in|for|with|by|just|only|also|still|now|simply|often)$/i.test(t) || /\b(is|are|was|were|has|have|had|can|could|will|would|that|which|who|because)\b/i.test(t)) return false;
    if (n === 1 && (WEAK[t.toLowerCase()] || /ly$/.test(t))) return false;
    return !w.every(function (x) { return WEAK[x.toLowerCase()]; });
  }
  function okDef(d) { return d.length >= 22 && d.length <= 220 && !VAGUE.test(d) && !/, (and|but|while|whereas) [a-z' -]{3,40} (is|are|was|were) /.test(d) && !/ and (the|an?) [a-z' -]{3,40} (is|are|was|were) /.test(d) && !/^(see|not|also|often|usually|very|more|less|now|so|thus|one of|the same|known|called|based|used|important|essential|necessary|likely|possible|found|made|given|shown|discussed|an? (example|important|key|common|good|major|very|useful|result))\b/i.test(d) && (d.match(/\(/g) || []).length === (d.match(/\)/g) || []).length && (d.match(/["“”]/g) || []).length % 2 === 0; }
  function esc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function wordRe(t, g) { return new RegExp('(^|[^A-Za-z0-9-])(' + esc(t) + ')(?![A-Za-z0-9-])', g === undefined ? 'i' : g); }
  function full(s) { return /^["“(]?[A-Z]/.test(s) && /[.!]["”)]?$/.test(s); }

  function facts(doc) {
    var defs = [], seen = {}, sents = [], strong = {};
    function def(term, d, s, rank, quote) {
      term = cleanTerm(term); d = String(d).replace(/\s+/g, ' ').replace(/[.;,:]+$/, '').replace(/[.,;]([”"])$/, '$1').trim(); var k = term.toLowerCase();
      if (!okTerm(term) || !okDef(d) || wordRe(term).test(d)) return; if (/^[A-Z][a-z]/.test(term)) term = keepCase(term);
      if (seen[k]) { if (seen[k].rank >= rank) return; defs.splice(defs.indexOf(seen[k]), 1); }
      seen[k] = { term: term, def: d, p: s.p, k: s.k === undefined ? -1 : s.k, sec: s.sec, rank: rank, quote: quote || s.t }; defs.push(seen[k]);
    }
    var lower = doc.blocks.map(function (b) { return b.t; }).join('\n');
    function keepCase(t) { var low = t.toLowerCase(); if (low !== t && wordRe(low, '').test(lower)) return low; var l = t.charAt(0).toLowerCase() + t.slice(1); return lower.indexOf(' ' + l) >= 0 || !new RegExp('[a-z,] ' + esc(t)).test(lower) ? l : t; }
    doc.blocks.forEach(function (b) {
      if (GLOSS.test(b.s)) {
        var t = b.l && b.t.indexOf(b.l) === 0 && b.l.length < 50 ? b.l : (b.t.match(/^([^:–—]{3,48}?)\s*[:–—]\s+/) || [])[1];
        if (t) def(t, b.t.slice(t.length).replace(/^\s*[:–—-]?\s*/, ''), { p: b.p, k: b.k, sec: b.s, t: b.t }, 5, b.t);
        return;
      }
      if (SKIP.test(b.s)) return;
      // "Term: what it means" on a slide or in a handout
      var m = b.t.length < 240 && b.t.match(/^([A-Za-z][A-Za-z0-9'() \-]{2,44}?)\s*(?::|\s[–—-]\s|=)\s*([A-Za-z].{20,200})$/);
      if (m && !/[.!?]\s+[A-Z]/.test(m[2]) && m[1].split(' ').length <= 4 && !/^(example|examples|note|notes|source|goal|goals|aim|step|task|question|answer|recall|idea|proof|remark|warning|tip|date|time|room|email|homework|reading|today|outline|summary|input|output|result|results|case|hint|solution|assume|given|pros|cons)\b/i.test(m[1])) def(m[1], m[2], { p: b.p, k: b.k, sec: b.s, t: b.t }, b.l && cleanTerm(b.l).toLowerCase() === cleanTerm(m[1]).toLowerCase() ? 4 : 2, b.t);
      b.e.forEach(function (e) { e = cleanTerm(e); if (okTerm(e) && e.split(' ').length <= 4) strong[e.toLowerCase()] = e; });
      sentences(b).forEach(function (s) { sents.push(s); });
    });
    sents.forEach(function (s) {
      var t = s.t, m; if (!full(t) || t.length > 280) return;
      var A = "([A-Za-z][A-Za-z0-9' \\-]{2,46}?)", P = t.replace(/^In [a-z ]{3,30}, /, '').replace(/^(The term|The concept of|The word)\s+/, '');
      if ((m = P.match(new RegExp('^(?:(?:An?|The)\\s+)?' + A + ',?\\s+(?:is|are) defined as\\s+(.+)$')))) def(m[1], m[2], s, 4);
      else if ((m = P.match(new RegExp('^(?:(?:An?|The)\\s+)?' + A + '\\s+(?:refers to|means|describes)\\s+(.+)$')))) def(m[1], m[2], s, 4);
      else if ((m = t.match(/^(.{22,200}?),?\s+(?:is|are)\s+(?:called|known as|termed|referred to as)\s+(?:an?\s+|the\s+)?["“]?([A-Za-z][A-Za-z' \-]{2,40}?)["”]?\.$/))) { if (!POINT.test(m[1])) def(m[2], m[1].charAt(0).toLowerCase() + m[1].slice(1), s, 4); }
      else if ((m = P.match(new RegExp('^(?:(?:An?|The)\\s+)?' + A + '\\s+(?:is|are)\\s+((?:an?|the|any)\\s+.+)$')))) { var k = cleanTerm(m[1]).toLowerCase(), key = strong[k]; if (key || /\b(that|which|who|whose|where|in which|for which|of|between|used to|designed to)\b/.test(m[2])) def(m[1], m[2], s, key ? 4 : 1); }
    });
    // Rank 1 ("X is a ... of ...") is kept only when the text treats X as a term: it comes back, or it is a heading.
    var hay = lower.toLowerCase(), hs = doc.heads.map(function (h) { return h.t.toLowerCase(); }).join('\n');
    defs = defs.filter(function (d) { if (d.rank > 1) return true; var k = d.term.toLowerCase(), n = hay.split(k).length - 1; return (n >= 4 || hs.indexOf(k) >= 0) && k.split(' ').length <= 3; });
    var key = {}; defs.forEach(function (d) { key[d.term.toLowerCase()] = d.term; });
    Object.keys(strong).forEach(function (k) { if (!key[k] && (hay.split(k).length > 3 || hs.indexOf(k) >= 0)) key[k] = keepCase(strong[k]); });
    var terms = Object.keys(key).sort(function (a, b) { return b.length - a.length; }), gaps = [], per = {};
    sents.forEach(function (s) {
      var t = s.t; if (!full(t) || t.length < 55 || t.length > 210 || POINT.test(t) || VAGUE.test(t) || /["“”:;]/.test(t) || (t.match(/\(/g) || []).length !== (t.match(/\)/g) || []).length) return;
      var names = (t.slice(1).match(/(?:^|[a-z,] )[A-Z][a-z]+/g) || []).length; if (names > 1 || /\b(1[5-9]|20)\d\d\b/.test(t)) return;
      for (var i = 0; i < terms.length; i++) {
        var k = terms[i], re = wordRe(k), m = t.match(re); if (!m) continue;
        if ((t.match(wordRe(k, 'gi')) || []).length !== 1) return;
        var at = m.index + m[1].length, rest = t.slice(at + k.length), start = at <= 4;
        // The term must be what the sentence is about: its subject with a plain verb, or the word it introduces.
        if (!(start && /^\s+(is|are|was|were|has|have|can|may|occurs?|involves?|includes?|consists?|requires?|allows?|measures?|shows?|uses?|helps?|causes?|leads?|happens?|begins?|increases?|decreases?|reduces?|produces?|provides?|states?|assumes?|compares?|contains?|depends?|focuse?s?|suggests?|claims?|argues?|holds?|explains?|predicts?|represents?|results?|exists?|arises?|makes?|gives?|takes?|means?|tends?|emphasizes?)\b/.test(rest)) && !/\b(called|known as|termed|referred to as|an? (form|type|kind|example|measure|process) of)\s+(an?\s+|the\s+)?$/i.test(t.slice(0, at))) return;
        if (per[k] >= 2) return; per[k] = (per[k] || 0) + 1;
        gaps.push({ term: t.slice(at, at + k.length), key: key[k], ask: (t.slice(0, at) + '_____' + rest).replace(/\b(an?) _____/gi, function (x, a) { return (a.charAt(0) === 'A' ? 'A(n)' : 'a(n)') + ' _____'; }), quote: t, p: s.p, k: s.k === undefined ? -1 : s.k, sec: s.sec }); return;
      }
    });
    return { defs: defs, gaps: gaps, terms: terms.map(function (k) { return key[k]; }) };
  }

  /* ---------------------------------------------------------------- 3. questions */
  function rng(seed) { var s = (seed >>> 0) || 1; return function () { s = (s * 48271) % 2147483647; return s / 2147483647; }; }
  function shuffle(a, r) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)), x = a[i]; a[i] = a[j]; a[j] = x; } return a; }
  function hash(s) { var h = 5381; for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
  function stemOf(t) { return t.toLowerCase().replace(/(ies|es|s)$/, ''); }
  function plural(t) { return /[^s]s$/i.test(t) && !/(is|us|ss|ics|sis)$/i.test(t); }
  function shareWord(a, b) { var A = stemWords(a); return stemWords(b).some(function (w) { return A.indexOf(w) >= 0; }); }
  function stemWords(t) { return t.toLowerCase().split(/[ -]/).filter(function (w) { return w.length > 3; }).map(stemOf); }
  // Three wrong terms that look like the right one: same number, similar length, not the same word family.
  function wrong(term, pool, r, level, avoid) {
    var seen = {}; seen[stemOf(term)] = 1;
    var c = shuffle(pool, r).filter(function (x) { var k = stemOf(x.term); if (seen[k] || (avoid && wordRe(x.term).test(avoid)) || stemOf(x.term).indexOf(stemOf(term)) >= 0 || stemOf(term).indexOf(k) >= 0 || (level !== 'Harder' && shareWord(x.term, term))) return false; seen[k] = 1; return true; })
      .map(function (x) { var d = Math.abs(x.term.split(' ').length - term.split(' ').length) + (plural(x.term) !== plural(term) ? 3 : 0) + (/[A-Z]/.test(x.term.charAt(0)) !== /[A-Z]/.test(term.charAt(0)) ? 1 : 0); d += level === 'Harder' ? (shareWord(x.term, term) ? -2 : 0) + (x.sec === (pool.sec || '') ? -1 : 0) : 0; return [d, x.term]; })
      .sort(function (a, b) { return a[0] - b[0]; });
    if (level === 'Easier') c = c.filter(function (x) { return x[0] < 3; }).reverse().concat(c.filter(function (x) { return x[0] >= 3; }));
    return c.slice(0, 3).map(function (x) { return x[1]; });
  }
  // sources: [{ id, facts, cards }]. Returns every question that can be made, at most one per fact and type.
  function build(sources, opt) {
    opt = opt || {}; var r = rng(opt.seed || 7), level = opt.level || 'Standard', out = [], types = opt.types || ['choice', 'tf', 'blank', 'card'];
    var pool = [], words = []; sources.forEach(function (s) { (s.facts ? s.facts.defs : []).forEach(function (d) { pool.push({ term: d.term, def: d.def, sec: d.sec, src: s.id }); }); (s.facts ? s.facts.terms : []).forEach(function (t) { words.push({ term: t, src: s.id }); }); });
    function add(s, f, type, q) { out.push(Object.assign({ id: s.id + ':' + hash(type + '|' + (q.q) + '|' + q.a), src: s.id, type: type, part: f.k === undefined ? -1 : f.k, page: f.p || 0, chap: f.sec || '', text: f.quote || '', mark: f.term || '', fact: s.id + '|' + String(f.term || f.key || f.front).toLowerCase() }, q)); }
    sources.forEach(function (s) {
      var F = s.facts || { defs: [], gaps: [] }, mine = pool.filter(function (x) { return x.src === s.id; }), near = mine.length >= 4 ? mine : pool, wordsHere = words.filter(function (x) { return x.src === s.id; }); if (wordsHere.length < 5) wordsHere = words;
      F.defs.forEach(function (d) {
        var o = wrong(d.term, near, r, level, d.def);
        if (types.indexOf('choice') >= 0 && o.length === 3) add(s, d, 'choice', { q: 'Which term matches this description: ' + d.def + '?', a: cap(d.term), o: shuffle(o.concat(d.term), r).map(cap) });
        if (types.indexOf('tf') >= 0 && near.length >= 3) { var rt = rng(parseInt(hash(d.term + d.def), 36)), f = rt() < 0.5 ? near.filter(function (x) { return x.term !== d.term && !wordRe(d.term).test(x.def) && !shareWord(x.term, d.term); }) : []; f = f.length ? f[Math.floor(rt() * f.length)] : null; add(s, d, 'tf', { q: cap(d.term) + ': ' + (f ? f.def : d.def) + '.', a: f ? 'False' : 'True', why: f ? 'That describes ' + f.term + '.' : '' }); }
        if (types.indexOf('card') >= 0) add(s, d, 'card', { q: cap(d.term), a: cap(d.def) + '.' });
        if (types.indexOf('blank') >= 0 && d.term.split(' ').length <= 3) add(s, d, 'blank', { q: 'The term for this is _____: ' + d.def + '.', a: d.term });
      });
      F.gaps.forEach(function (g) {
        var f = { p: g.p, k: g.k, sec: g.sec, quote: g.quote, key: g.key, term: g.key }, o = wrong(g.key, wordsHere, r, level, g.quote);
        if (types.indexOf('choice') >= 0 && o.length === 3) add(s, f, 'choice', { q: g.ask, a: cap(g.key), o: shuffle(o.concat(g.key), r).map(cap) });
        if (types.indexOf('blank') >= 0 && g.term.split(' ').length <= 3) add(s, f, 'blank', { q: g.ask, a: g.term });
      });
      (s.cards || []).forEach(function (c) { if (types.indexOf('card') >= 0) add(s, { front: c.front, quote: '', k: c.part, sec: c.title || '' }, 'card', { q: c.front, a: c.back, card: c.id }); else if (types.indexOf('blank') >= 0 && c.kind === 'cloze' && c.back.split(' ').length <= 3) add(s, { front: c.front, k: c.part, sec: c.title || '' }, 'blank', { q: c.front, a: c.back, card: c.id }); });
    });
    return out;
  }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function count(s) { var k = {}; build([s], {}).forEach(function (q) { k[q.fact] = 1; }); return Object.keys(k).length; }
  // Choose n: one question per fact first, spread over sources, sections and types; weak topics and unseen ones come first.
  function pick(list, n, opt) {
    opt = opt || {}; var r = rng(opt.seed || 11), seen = opt.seen || {}, weak = opt.weak || {}, bad = opt.bad || {}, used = {}, typ = {}, sec = {}, src = {}, out = [];
    var c = shuffle(list.filter(function (q) { return !bad[q.id]; }), r);
    while (out.length < n && c.length) {
      var best = -1, bs = Infinity; for (var i = 0; i < c.length; i++) { var q = c[i]; if (used[q.fact]) continue; var sc = (typ[q.type] || 0) * 1.2 + (sec[q.src + q.chap] || 0) * 0.8 + (src[q.src] || 0) * 0.6 + (seen[q.id] || 0) * 2 - (weak[q.id] || 0) * 2; if (sc < bs) { bs = sc; best = i; } }
      if (best < 0) break; var p = c.splice(best, 1)[0]; used[p.fact] = 1; typ[p.type] = (typ[p.type] || 0) + 1; sec[p.src + p.chap] = (sec[p.src + p.chap] || 0) + 1; src[p.src] = (src[p.src] || 0) + 1; out.push(p);
    }
    return out;
  }
  function norm(s) { return String(s).toLowerCase().replace(/[^a-z0-9à-ÿ]+/g, ' ').replace(/^(the|an?) /, '').trim(); }
  function same(a, b) { a = norm(a); b = norm(b); return !!a && (a === b || a.replace(/ /g, '') === b.replace(/ /g, '') || stemOf(a) === stemOf(b)); }

  var api = { VERSION: VERSION, read: read, digest: digest, digestNotes: digestNotes, readNote: readNote, facts: facts, build: build, count: count, pick: pick, same: same, sentences: sentences };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.StudyQuizLogic = api;
  // The same file is the background worker that reads a book, so the page never stops while it counts words.
  if (typeof importScripts === 'function' && typeof document === 'undefined') root.onmessage = function (e) { try { root.postMessage({ id: e.data.id, d: digest(e.data.pages, e.data.total) }); } catch (x) { root.postMessage({ id: e.data.id, error: String(x) }); } };
})(typeof window !== 'undefined' ? window : globalThis);

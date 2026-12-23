/* Study Campus: Quiz me, the question maker. Fixed rules, no AI, no network.
 * It sits on top of studyhq-quiz-logic.js, which reads a file and finds the facts.
 *   tidy(facts)     merges facts that say the same thing and separates "long-term memory (LTM)" from its short form
 *   build(sources)  makes questions, checks each one, and says why any was left out
 *   pick(list, n)   one question per fact: missed ones first, then due, then new
 * A question that fails a check is dropped, never repaired by guessing. Tested in tests/site/studyhq-quiz.test.mjs. */
(function (root) {
  'use strict';
  var L = root.StudyQuizLogic || (typeof require === 'function' ? require('./studyhq-quiz-logic.js') : null);
  var STOP = {}; 'the a an of in to and or that which who by for with from as is are was were be been it its their into on at this these those than then when where while can may about between other some any each more most used using use over under through during after before not no one two own also both such has have had'.split(' ').forEach(function (w) { STOP[w] = 1; });
  function stem(w) { return w.toLowerCase().replace(/(ies)$/, 'y').replace(/(ings?|ed|es|s)$/, '').slice(0, 9); }
  function toks(s) { return (String(s).toLowerCase().match(/[a-zà-ÿ]{3,}/g) || []).filter(function (w) { return !STOP[w]; }).map(stem); }
  function set(a) { var o = {}; a.forEach(function (x) { o[x] = 1; }); return o; }
  function overlap(a, b) { var A = set(toks(a)), B = set(toks(b)), n = 0, u = Object.keys(A).length; Object.keys(B).forEach(function (k) { if (A[k]) n++; else u++; }); return u ? n / u : 0; }
  function hash(s) { var h = 5381; for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
  function rng(seed) { var s = (seed >>> 0) || 1; return function () { s = (s * 48271) % 2147483647; return s / 2147483647; }; }
  function shuffle(a, r) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)), x = a[i]; a[i] = a[j]; a[j] = x; } return a; }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function plural(t) { return /[^s]s$/i.test(t) && !/(is|us|ss|ics|sis)$/i.test(t); }
  function key(t) { return t.toLowerCase().split(/[ -]+/).map(stem).join(' '); }
  function short(t) { var m = t.match(/^(.+?)\s*\(([A-Z][A-Za-z]{1,6})\)$/); return m ? { term: m[1], alt: [m[2]] } : { term: t.replace(/\s*\([^)]*\)$/, ''), alt: [] }; }
  function head(t) { var w = t.toLowerCase().split(/[ -]/); return stem(w[w.length - 1]); }
  // A sentence with a gap is fair only when the rest of it pins the term down.
  var PINS = /^_____ (is|are) (the|an?|any|one) .{12,}|^A\(n\) _____ (is|are) (the|an?|any) .{12,}|^The _____ (is|are) the .{12,}|(known as|called|termed|referred to as) (the |an? |a\(n\) )?_____\.$|_____ (occurs?|happens?) when |_____ (states?|assumes?|predicts?|measures?|refers to|means|describes) /i;
  var LOOSE = /_____ (is|are) (an? )?(simply|just|usually|often|more|very|important|common|also|widely|generally)\b/i;

  function tidy(F) {
    var by = {}, merged = 0, list = [];
    F.defs.slice().sort(function (a, b) { return b.rank - a.rank; }).forEach(function (d) {
      var s = short(d.term), k = key(s.term);
      if (/\(\d+\)/.test(d.def)) return;                                                    // a citation number left in the sentence
      if (by[k]) { merged++; by[k].alt = by[k].alt.concat(s.alt); return; }
      by[k] = Object.assign({}, d, { term: s.term, alt: s.alt, key: k, def: d.def.replace(/^\((also|or)[^)]*\)\s*/i, '').replace(/^that (?=\w+ )/, '') }); list.push(by[k]);
    });
    var gaps = [], seen = {};
    F.gaps.forEach(function (g) {
      var s = short(g.key), k = key(s.term), d = by[k];
      gaps.push(Object.assign({}, g, { term: s.term, alt: s.alt.concat(d ? d.alt : []), key: k, repeats: !!(d && overlap(d.def, g.ask) > 0.55) || !!seen[k + g.ask], sameAs: d || null })); seen[k + g.ask] = 1;
    });
    return { defs: list, gaps: gaps, merged: merged };
  }
  // Wrong answers a student could really confuse with the right one: same chapter, same kind of word, related meaning.
  function wrong(d, pool, level, text) {
    var leak = toks(text), T = toks(d.term);
    return pool.filter(function (x) {
      if (x.key === d.key || overlap(x.def, d.def) > 0.5) return false;                  // its description is so close that it could also be right
      var X = toks(x.term); return !X.every(function (w) { return leak.indexOf(w) >= 0; });
    }).map(function (x) {
      var s = 0; if (x.src === d.src) s += 1; if (x.k === d.k && x.src === d.src) s += 2; if (head(x.term) === head(d.term)) s += 2.5;
      s += Math.min(3, overlap(x.def, d.def) * 9) + (Math.abs((x.p || 0) - (d.p || 0)) <= 1 && x.src === d.src ? 1 : 0);
      s -= Math.abs(x.term.split(' ').length - d.term.split(' ').length) * 0.8; if (plural(x.term) !== plural(d.term)) s -= 2;
      return { x: x, s: level === 'Easier' ? -Math.abs(s) : s + (level === 'Harder' && head(x.term) === head(d.term) ? 2 : 0) };
    }).sort(function (a, b) { return b.s - a.s || (a.x.term < b.x.term ? -1 : 1); }).slice(0, 3).map(function (r) { return r.x; });
  }
  function build(sources, opt) {
    opt = opt || {}; var level = opt.level || 'Standard', out = [], left = [], pool = [], T = {}, r = rng(opt.seed || 7), merged = 0;
    sources.forEach(function (s) { var t = T[s.id] = tidy(s.facts || { defs: [], gaps: [] }); merged += t.merged; t.defs.forEach(function (d) { d.src = s.id; if (d.k === undefined) d.k = -1; pool.push(d); }); });
    function drop(s, term, type, why) { left.push({ src: s.id, term: term, type: type, why: why }); }
    function add(s, d, type, q) { out.push(Object.assign({ id: s.id + ':' + hash(type + '|' + d.key + '|' + key((d.def || d.quote || '').slice(0, 80))), src: s.id, type: type, part: d.k, page: d.p || 0, text: d.quote || '', term: d.term, alt: d.alt || [], fact: s.id + '|' + d.key, origin: 'rule' }, q)); }
    function told(term, text) { var X = toks(text), w = toks(term); return w.filter(function (y) { return X.indexOf(y) >= 0; }); }
    sources.forEach(function (s) {
      var t = T[s.id];
      t.defs.forEach(function (d) {
        var gives = told(d.term, d.def), o = wrong(d, pool, level, d.def), all = gives.length === toks(d.term).length && gives.length;
        // A word of the answer in the question is fine only when every option has it too.
        var fair = !gives.length || o.every(function (x) { var X = toks(x.term); return gives.every(function (g) { return X.indexOf(g) >= 0; }); });
        add(s, d, 'card', { lead: '', q: cap(d.term), a: cap(d.def) + '.' });
        if (o.length < 3) drop(s, d.term, 'choice', 'Fewer than three believable wrong answers');
        else if (!fair) drop(s, d.term, 'choice', 'The question would give the answer away');
        else add(s, d, 'choice', { lead: 'Which term does this describe?', q: cap(d.def) + '.', a: cap(d.term), o: shuffle(o.map(function (x) { return x.term; }).concat(d.term), r).map(cap), why: o.map(function (x) { return { term: cap(x.term), def: x.def, page: x.p, src: x.src }; }) });
        if (o.length) { var rt = rng(parseInt(hash(d.key + d.def), 36)), f = rt() < 0.5 ? o[0] : null; add(s, d, 'tf', { lead: 'True or false?', q: cap(d.term) + ': ' + (f ? f.def : d.def) + '.', a: f ? 'False' : 'True', note: f ? 'That is the description of ' + f.term + '.' : '' }); }
        if (d.term.split(' ').length > 3) drop(s, d.term, 'blank', 'The answer is too long to type fairly');
        else if (gives.length) drop(s, d.term, 'blank', 'The question would give the answer away');
        else add(s, d, 'blank', { lead: 'Type the term.', q: cap(d.def) + '.', a: d.term });
      });
      t.gaps.forEach(function (g) {
        if (g.repeats) return drop(s, g.term, 'gap', 'Says the same as another question');
        if (!PINS.test(g.ask) || LOOSE.test(g.ask)) return drop(s, g.term, 'gap', 'More than one word could fit the gap');
        if (told(g.term, g.ask).length) return drop(s, g.term, 'gap', 'The question would give the answer away');
        var d = { term: g.term, alt: g.alt, key: g.key, def: g.sameAs ? g.sameAs.def : g.ask, p: g.p, k: g.k === undefined ? -1 : g.k, src: s.id, quote: g.quote }, o = wrong(d, pool, level, g.ask);
        if (g.term.split(' ').length <= 3) add(s, Object.assign({}, d, { def: g.ask }), 'blank', { lead: 'Fill the gap.', q: g.ask, a: g.term, gap: 1 });
        if (o.length === 3 && !g.sameAs) add(s, Object.assign({}, d, { def: g.ask }), 'choice', { lead: 'Which word fits the gap?', q: g.ask, gap: 1, a: cap(g.term), o: shuffle(o.map(function (x) { return x.term; }).concat(g.term), r).map(cap), why: o.map(function (x) { return { term: cap(x.term), def: x.def, page: x.p, src: x.src }; }) });
      });
      // Matching: four terms from one chapter whose descriptions cannot be swapped.
      var parts = {}; t.defs.forEach(function (d) { if (!told(d.term, d.def).length) (parts[d.k] = parts[d.k] || []).push(d); });
      Object.keys(parts).forEach(function (k) {
        var bag = parts[k].slice(); while (bag.length >= 4) {
          var g = [bag.shift()]; for (var i = 0; i < bag.length && g.length < 4;) { if (g.every(function (x) { return overlap(x.def, bag[i].def) < 0.34; })) g.push(bag.splice(i, 1)[0]); else i++; }
          if (g.length < 4) break;
          out.push({ id: s.id + ':' + hash('match|' + g.map(function (x) { return x.key; }).join('|')), src: s.id, type: 'match', part: +k, page: g[0].p, text: '', term: g[0].term, alt: [], fact: s.id + '|m|' + g[0].key, origin: 'rule', lead: 'Match each term to its meaning.', q: '', a: '', pairs: g.map(function (x) { return { term: cap(x.term), def: cap(x.def) + '.', page: x.p, quote: x.quote, fact: s.id + '|' + x.key }; }) });
        }
      });
      (s.cards || []).forEach(function (c, i) { out.push(Object.assign({ id: s.id + ':' + (c.id || 'own' + hash(c.q + c.a)), src: s.id, part: -1, page: 0, text: '', term: '', alt: [], fact: s.id + '|own|' + hash(c.q + c.a), origin: 'own', lead: '' }, c, { id: s.id + ':' + (c.id || 'own' + hash(c.q + c.a)) })); });
    });
    // The same term from two sources is one question, not two.
    var uniq = {}, dup = 0; out = out.filter(function (q) { var k = q.type + '|' + key(q.term || q.q) + '|' + (q.gap ? 'g' : ''); if (q.origin === 'own' || q.type === 'match') return true; if (uniq[k] && overlap(uniq[k].q, q.q) > 0.6) { dup++; return false; } uniq[k] = q; return true; });
    return { list: out, left: left, merged: merged + dup };
  }
  // Choose n. One question per fact, what was missed first, then what is due, then what is new; types and chapters mixed.
  function pick(list, n, opt) {
    opt = opt || {}; var seen = opt.stats || {}, r = rng(opt.seed || Date.now() % 1e9), used = {}, typ = {}, sec = {}, out = [], c = shuffle(list, r);
    while (out.length < n && c.length) {
      var best = -1, bs = 1e9; for (var i = 0; i < c.length; i++) { var q = c[i]; if (used[q.fact] || (q.pairs && q.pairs.some(function (p) { return used[p.fact]; }))) continue; var h = seen[q.fact], sc = (typ[q.type] || 0) * 1.1 + (sec[q.src + q.part] || 0) * 0.7 + (h ? (h.last ? 2 : -3) : 0) + (q.type === 'match' ? 1.5 : 0); if (sc < bs) { bs = sc; best = i; } }
      if (best < 0) break; var p = c.splice(best, 1)[0]; used[p.fact] = 1; (p.pairs || []).forEach(function (x) { used[x.fact] = 1; }); typ[p.type] = (typ[p.type] || 0) + 1; sec[p.src + p.part] = (sec[p.src + p.part] || 0) + 1; out.push(p);
    }
    return out;
  }
  function near(a, b) { // one slip in a word of six letters or more
    if (Math.abs(a.length - b.length) > 1 || Math.min(a.length, b.length) < 6) return false; var i = 0, j = 0, e = 0;
    while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++; } else { if (++e > 1) return false; if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; } } } return e + (a.length - i) + (b.length - j) <= 1;
  }
  function mark(given, q) { var all = [q.a].concat(q.alt || []); if (all.some(function (a) { return L.same(given, a); })) return { right: true }; var g = String(given).toLowerCase().trim(); return all.some(function (a) { return near(g, a.toLowerCase()); }) ? { right: true, spelling: true } : { right: false }; }
  // Terms, questions and answers a student brings: "term<tab>meaning", CSV, "Q: / A:" and "term :: meaning".
  function importCards(text) {
    var out = [], bad = 0, q = null; String(text).replace(/^\uFEFF/, '').split(/\r?\n/).forEach(function (l) {
      l = l.trim(); if (!l || /^#/.test(l) || (!out.length && /^"?(term|front|question|word)"?\s*[,;\t]\s*"?(meaning|definition|back|answer)/i.test(l))) return; var m;
      if ((m = l.match(/^q(?:uestion)?\s*[:.]\s*(.+)/i))) { q = m[1]; return; } if ((m = l.match(/^a(?:nswer)?\s*[:.]\s*(.+)/i))) { if (q) out.push([q, m[1]]); else bad++; q = null; return; }
      m = l.indexOf('\t') > 0 ? l.split('\t') : l.indexOf('::') > 0 ? l.split('::') : csv(l); if (m && m.length >= 2 && m[0].trim() && m[1].trim()) out.push([m[0].trim(), m[1].trim()]); else bad++;
    });
    var s = {}; out = out.filter(function (c) { var k = c.join('|').toLowerCase(); if (s[k] || c[0].length > 400 || c[1].length > 600) { bad++; return false; } s[k] = 1; return true; });
    return { cards: out.map(function (c) { return { type: 'card', q: c[0], a: c[1] }; }), skipped: bad };
    function csv(l) { var o = [], c = '', i, inq = false, sep = l.indexOf(';') > 0 && l.indexOf(',') < 0 ? ';' : ','; for (i = 0; i < l.length; i++) { if (l[i] === '"') { if (inq && l[i + 1] === '"') { c += '"'; i++; } else inq = !inq; } else if (l[i] === sep && !inq) { o.push(c); c = ''; } else c += l[i]; } o.push(c); return o; }
  }
  var api = { tidy: tidy, build: build, pick: pick, mark: mark, importCards: importCards, overlap: overlap, toks: toks };
  root.QuizEngine = api; if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

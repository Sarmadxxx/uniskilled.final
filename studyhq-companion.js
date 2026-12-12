/* UniSkilled Study Campus: the AI companion page (#/companion).
 *
 * Launch version (approved by Sarmad, 4 Dec 2026): everything on this page works today WITHOUT a paid AI
 * service, and nothing pretends otherwise.
 *   - Ask         → searches the student's own notes and readable files (studyhq-logic searchNotes). In Chrome,
 *                   if Google's built-in on-device model is already installed, it writes a short answer from
 *                   those notes on the device. Nothing is sent to a server.
 *   - Explain it back → the student says or types an explanation; we compare it with the words in their own
 *                   notes on that topic (a word check, not AI) and show the passages to reread.
 *                   Voice uses the browser's own speech recognition, only when the student presses the mic.
 *   - Mistake notebook → Quiz me questions the student has missed and not yet mastered (from study_card_states).
 *   - Coming in January → answers with page references, "likely on the exam", practice exams, AI feedback.
 *     These need the AI backend and are labelled as coming, never faked.
 *
 * Reads only what Study Campus already loaded (api.S). Writes nothing except through Study Campus's own
 * actions (Quiz me review, the note form).
 *
 *   StudyCompanion.view(api)          → HTML for the page
 *   StudyCompanion.act(button, api)   → data-act="cmp-…" clicks
 *   StudyCompanion.submit(form, api)  → data-form="cmp-…" forms
 */
(function (root) {
  'use strict';
  var st = { mode: 'home', q: '', course: '', ask: null, ex: { topic: '', course: '', text: '', result: null }, rec: null };
  var STOP = ' about above after again also because been before being below between both could does doing during each from further have having here into itself just more most other over same should some such than that their them then there these they this those through under until very were what when where which while will with would your yours ' +
    'gives given makes made means meant shows shown describes described called using based often usually always every first second third another other others large larger largest small smaller smallest level higher lower important example examples following follows thing things which whose cannot might shall since while among within without across along around value values number numbers point points simple simply different general really still state states ' +
    'aber also auch dass denn dies diese dieser durch eine einem einen einer eines haben hier immer kann mehr nach nicht noch oder schon sein sind sowie über unter weil wenn werden wird ';

  function css() {
    if (document.getElementById('cmp-css')) return;
    var s = document.createElement('style'); s.id = 'cmp-css';
    s.textContent = [
      '.cmp{--cmp-a:#1d4f91;--cmp-glow1:rgba(103,224,250,.45);--cmp-glow2:rgba(165,182,255,.50);--cmp-glow3:rgba(214,190,255,.42);--cmp-star1:#22c3e6;--cmp-star2:#7c8cff;--cmp-chip:#eef6fd;--cmp-ok:#047857;--cmp-ok-l:#e7f8f0;--cmp-warn:#9a5208;--cmp-warn-l:#fff4e5;--cmp-v:#4b32b0;--cmp-v-l:#f1ecff;--cmp-v-b:#d9ccff;position:relative;isolation:isolate;max-width:1040px;margin:0 auto;padding-bottom:40px;overflow-x:clip}',
      'html[data-theme="dark"] .cmp{--cmp-a:#7fddf7;--cmp-glow1:rgba(95,227,255,.30);--cmp-glow2:rgba(124,156,255,.32);--cmp-glow3:rgba(183,156,255,.24);--cmp-star1:#e9fdff;--cmp-star2:#c9d4ff;--cmp-chip:rgba(95,212,245,.10);--cmp-ok:#7ef0c2;--cmp-ok-l:rgba(126,240,194,.10);--cmp-warn:#ffc478;--cmp-warn-l:rgba(255,196,120,.10);--cmp-v:#e2d8ff;--cmp-v-l:rgba(183,156,255,.12);--cmp-v-b:rgba(183,156,255,.35)}',
      '.cmp-sky{position:absolute;left:50%;top:-30px;width:980px;max-width:120%;height:440px;transform:translateX(-50%);pointer-events:none;z-index:-1;overflow:visible}',
      '.cmp-sky i{position:absolute;border-radius:50%}',
      '.cmp-sky .b1{left:16%;top:6%;width:46%;height:62%;background:var(--cmp-glow1);filter:blur(70px);animation:cmpD1 14s ease-in-out infinite}',
      '.cmp-sky .b2{left:40%;top:0;width:44%;height:58%;background:var(--cmp-glow2);filter:blur(80px);animation:cmpD2 17s ease-in-out infinite}',
      '.cmp-sky .b3{left:30%;top:34%;width:40%;height:46%;background:var(--cmp-glow3);filter:blur(90px);animation:cmpD1 20s ease-in-out infinite reverse}',
      '.cmp-sky svg{position:absolute;opacity:.25;animation:cmpTw 4.2s ease-in-out infinite}',
      '@keyframes cmpD1{50%{transform:translate(40px,18px) scale(1.08)}}@keyframes cmpD2{50%{transform:translate(-50px,24px) scale(.94)}}',
      '@keyframes cmpTw{0%,100%{opacity:.2;transform:scale(.6) rotate(0)}45%{opacity:1;transform:scale(1) rotate(45deg)}}',
      '.cmp-hero{text-align:center;padding:40px 8px 6px;display:flex;flex-direction:column;align-items:center}',
      '.cmp-badge{border-radius:999px;padding:1px;background:linear-gradient(90deg,#5fe3ff,#7c9cff,#b79cff)}',
      '.cmp-badge span{display:flex;align-items:center;gap:8px;border-radius:999px;padding:6px 14px 6px 10px;background:var(--card);font-size:.8rem;font-weight:800;letter-spacing:.04em;color:var(--ink)}',
      '.cmp-hero h1{margin:16px 0 0;font-size:clamp(1.8rem,3.6vw,2.85rem);line-height:1.1;letter-spacing:-.03em;font-weight:800;color:var(--ink)}',
      '.cmp-shine{background:linear-gradient(100deg,#0e7490 0%,#22c3e6 30%,#5b5bd6 55%,#14243b 80%,#0e7490 100%);background-size:240% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;animation:cmpSh 6s linear infinite}',
      'html[data-theme="dark"] .cmp-shine{background-image:linear-gradient(100deg,#9eefff 0%,#fff 35%,#a9b8ff 55%,#5fe3ff 75%,#9eefff 100%)}',
      '@keyframes cmpSh{to{background-position:-240% 0}}',
      '.cmp-hero p{margin:10px 0 0;max-width:620px;color:var(--muted);font-size:1rem;line-height:1.5}',
      '.cmp-ask{margin:24px auto 0;max-width:860px;border-radius:24px;padding:1px;background:linear-gradient(135deg,#67d4ee,#b9c6ff 45%,var(--line));box-shadow:0 24px 60px -30px rgba(11,27,51,.28)}',
      'html[data-theme="dark"] .cmp-ask{background:linear-gradient(135deg,rgba(95,227,255,.55),rgba(124,156,255,.25) 40%,rgba(150,190,255,.10));box-shadow:0 30px 80px -30px rgba(95,227,255,.30)}',
      '.cmp-ask form{border-radius:23px;background:var(--card);padding:16px 16px 12px}',
      '.cmp-ask textarea,.cmp-ex textarea,.cmp-ex input[type=text]{width:100%;box-sizing:border-box;border:0;outline:0;background:transparent;color:var(--ink);font:inherit;font-size:1.05rem;line-height:1.5;resize:none}',
      '.cmp-ask textarea::placeholder,.cmp-ex textarea::placeholder,.cmp-ex input::placeholder{color:var(--muted)}',
      '.cmp-row{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;margin-top:8px}',
      '.cmp-sel{font:inherit;font-size:.85rem;font-weight:700;color:var(--ink);background:var(--card);border:1px solid var(--line);border-radius:12px;min-height:40px;padding:0 10px}',
      '.cmp-go{font:inherit;font-size:.95rem;font-weight:800;color:var(--on-btn,#fff);background:var(--btn);border:0;border-radius:14px;min-height:44px;padding:0 20px;display:inline-flex;align-items:center;gap:8px;cursor:pointer;text-decoration:none}',
      'html[data-theme="dark"] .cmp-go{box-shadow:0 0 22px rgba(95,212,245,.35)}',
      '.cmp-ghost{font:inherit;font-size:.85rem;font-weight:700;color:var(--ink2);background:transparent;border:1px solid var(--line);border-radius:12px;min-height:40px;padding:0 14px;display:inline-flex;align-items:center;gap:8px;cursor:pointer;text-decoration:none}',
      '.cmp-ghost:hover,.cmp-card:hover{border-color:var(--cmp-a)}',
      '.cmp-fine{margin:10px 0 0;font-size:.78rem;color:var(--muted);text-align:center}',
      '.cmp-cards{margin-top:24px;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}',
      '.cmp-card{font:inherit;text-align:left;cursor:pointer;display:flex;gap:14px;align-items:flex-start;padding:16px;border-radius:18px;border:1px solid var(--line);background:var(--card);color:var(--ink);text-decoration:none;transition:border-color .2s,transform .2s}',
      '.cmp-card:hover{transform:translateY(-1px)}',
      '.cmp-ring{flex:none;width:40px;height:40px;border-radius:50%;border:1.4px solid var(--c);display:flex;align-items:center;justify-content:center;color:var(--ink);box-shadow:0 0 14px color-mix(in srgb,var(--c) 30%,transparent)}',
      '.cmp-card b{display:block;font-size:.95rem}.cmp-card small{display:block;margin-top:3px;font-size:.8rem;line-height:1.4;color:var(--muted)}',
      '.cmp-n{display:inline-block;margin-left:6px;font-size:.72rem;font-weight:800;padding:1px 7px;border-radius:999px;background:var(--cmp-chip);color:var(--cmp-a)}',
      '.cmp-panels{margin-top:20px;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}',
      '.cmp-panel{padding:18px;border-radius:18px;border:1px solid var(--line);background:var(--card);min-width:0}',
      '.cmp-panel h2{margin:0;font-size:.95rem;display:flex;justify-content:space-between;align-items:baseline;gap:8px}.cmp-panel h2 a,.cmp-panel h2 span{font-size:.8rem;font-weight:700;color:var(--cmp-a);text-decoration:none}',
      '.cmp-li{display:flex;justify-content:space-between;gap:10px;align-items:center;padding:10px 0;border-top:1px solid var(--line);margin-top:10px}',
      '.cmp-li .t{display:flex;flex-direction:column;gap:2px;min-width:0}.cmp-li .t b{font-size:.88rem;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.cmp-li .t small{font-size:.75rem;color:var(--muted)}',
      '.cmp-st{flex:none;font-size:.72rem;font-weight:800;padding:3px 9px;border-radius:999px}',
      '.cmp-st.ok{color:var(--cmp-ok);background:var(--cmp-ok-l)}.cmp-st.warn{color:var(--cmp-warn);background:var(--cmp-warn-l)}.cmp-st.soon{color:var(--cmp-v);background:var(--cmp-v-l)}',
      '.cmp-empty{margin:12px 0 0;font-size:.85rem;line-height:1.5;color:var(--muted)}',
      '.cmp-soon{background:linear-gradient(160deg,var(--cmp-v-l),var(--card) 70%);border-color:var(--cmp-v-b)}',
      '.cmp-soon ul{margin:10px 0 0;padding:0;list-style:none;display:flex;flex-direction:column;gap:9px}.cmp-soon li{font-size:.85rem;line-height:1.4;display:flex;gap:8px;color:var(--ink2)}.cmp-soon li svg{flex:none;color:var(--cmp-v);margin-top:1px}',
      '.cmp-res{max-width:860px;margin:18px auto 0;display:flex;flex-direction:column;gap:10px}',
      '.cmp-answer{padding:16px 18px;border-radius:18px;border:1px solid var(--line);background:var(--card);font-size:1rem;line-height:1.6}',
      '.cmp-hit{padding:14px 16px;border-radius:16px;border:1px solid var(--line);background:var(--card)}.cmp-hit b{font-size:.9rem}.cmp-hit p{margin:6px 0 0;font-size:.92rem;line-height:1.55;color:var(--ink2)}',
      '.cmp-tag{font-size:.72rem;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:var(--cmp-a)}',
      '.cmp-ex{max-width:860px;margin:0 auto;display:flex;flex-direction:column;gap:16px;padding-top:24px}',
      '.cmp-ex h1{margin:0;font-size:clamp(1.5rem,2.6vw,2rem);letter-spacing:-.02em;color:var(--ink)}',
      '.cmp-box{padding:16px 18px;border-radius:20px;border:1px solid var(--line);background:var(--card)}',
      '.cmp-mic{flex:none;width:60px;height:60px;border-radius:50%;border:0;cursor:pointer;display:flex;align-items:center;justify-content:center;background:var(--btn);color:var(--on-btn,#fff)}',
      '.cmp-mic[aria-pressed="true"]{background:#d6336c;color:#fff;box-shadow:0 0 0 8px rgba(214,51,108,.16),0 0 28px rgba(214,51,108,.45)}',
      '.cmp-two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}',
      '.cmp-words{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}.cmp-words span{font-size:.82rem;font-weight:700;padding:4px 10px;border-radius:999px}',
      '.cmp-ok-b{background:var(--cmp-ok-l)}.cmp-ok-b b{color:var(--cmp-ok)}.cmp-ok-b span{background:var(--card);color:var(--cmp-ok)}',
      '.cmp-warn-b{background:var(--cmp-warn-l)}.cmp-warn-b b{color:var(--cmp-warn)}.cmp-warn-b span{background:var(--card);color:var(--cmp-warn)}',
      '.cmp-back{align-self:flex-start;font:inherit;font-size:.85rem;font-weight:700;color:var(--muted);background:transparent;border:0;cursor:pointer;min-height:36px;padding:0}',
      '@media (max-width:860px){.cmp-cards,.cmp-panels{grid-template-columns:repeat(2,minmax(0,1fr))}}',
      '@media (max-width:600px){.cmp-cards,.cmp-panels,.cmp-two{grid-template-columns:minmax(0,1fr)}.cmp-hero{padding-top:22px}.cmp-sky{height:340px}}',
      '@media (prefers-reduced-motion:reduce){.cmp-sky i,.cmp-sky svg,.cmp-shine{animation:none}.cmp-sky svg{opacity:.8}.cmp-card:hover{transform:none}}'
    ].join('\n');
    document.head.appendChild(s);
  }

  var STAR = 'M12 1.5 13.7 10.3 22.5 12 13.7 13.7 12 22.5 10.3 13.7 1.5 12 10.3 10.3Z';
  function star(x, y, s, c, d) { return '<svg aria-hidden="true" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" style="left:' + x + '%;top:' + y + '%;animation-delay:' + d + 's;filter:drop-shadow(0 0 6px var(' + c + '))"><path d="' + STAR + '" fill="var(' + c + ')"/></svg>'; }
  function sky() {
    return '<div class="cmp-sky" aria-hidden="true"><i class="b1"></i><i class="b2"></i><i class="b3"></i>' +
      star(8, 30, 18, '--cmp-star1', 0) + star(90, 22, 12, '--cmp-star2', 1.1) + star(16, 72, 10, '--cmp-star2', 2.2) + star(84, 64, 16, '--cmp-star1', 0.6) +
      star(70, 8, 8, '--cmp-star1', 1.7) + star(28, 8, 9, '--cmp-star2', 2.8) + star(96, 52, 7, '--cmp-star1', 3.3) + star(3, 52, 7, '--cmp-star1', 1.4) + '</div>';
  }
  var MIC = '<path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3"/>';
  function svg(path, s) { return '<svg aria-hidden="true" width="' + (s || 18) + '" height="' + (s || 18) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + path + '</svg>'; }

  /* ---------------------------------------------------------------- data from what Study Campus already loaded */
  function searchable(api, courseKey) {
    var S = api.S;
    var list = S.items.filter(function (i) { return i.kind === 'note' || i.kind === 'resource'; }).concat(S.files.filter(function (f) { return f.text_content; }).map(function (f) {
      return { id: 'file-' + f.id, kind: 'note', title: f.name, body: f.text_content, course_label: f.course_label, course_key: f.course_key, file: f };
    }));
    return courseKey ? list.filter(function (i) { return (i.course_key || api.H.courseKey(i.course_label)) === courseKey; }) : list;
  }
  // Quiz me questions the student has got wrong at least once and does not yet know well (box 3+ = known).
  function mistakes(api) {
    var states = api.S.cardStates || {};
    return api.allCards().filter(function (c) { var s = states[c.id]; return s && !s.dismissed && (s.reviews || 0) > (s.right_n != null ? s.right_n : s.right || 0) && (s.box || 0) < 3; })
      .sort(function (a, b) { return String((states[b.id] || {}).last || '') < String((states[a.id] || {}).last || '') ? -1 : 1; });
  }
  function fileStatus(api, f) {
    var T = api.T;
    if (f.mime === 'application/pdf') return f.text_content ? { c: 'ok', t: T('cmp.searchable', 'Searchable') } : { c: 'warn', t: T('cmp.not-yet', 'Not searchable yet') };
    return { c: 'soon', t: T('cmp.photo', 'Saved, not read yet') };
  }
  function courseList(api) { return (api.S.courses && api.S.courses.list) || []; }
  function courseOptions(api, sel) {
    return '<option value="">' + api.esc(api.T('cmp.all-courses', 'All courses')) + '</option>' + courseList(api).map(function (c) {
      return '<option value="' + api.esc(c.key) + '"' + (c.key === sel ? ' selected' : '') + '>' + api.esc(c.label) + '</option>';
    }).join('');
  }

  /* ---------------------------------------------------------------- the page */
  function view(api, layout) {
    css();
    if (layout === 'campus') { campusCss(); return st.mode === 'explain' ? '<div class="cai-ex">' + explainView(api) + '</div>' : campusView(api); }
    return st.mode === 'explain' ? explainView(api) : homeView(api);
  }

  /* ---------------------------------------------------------------- Campus design (approved prototype, Dec 2026)
   * Three columns: spaces and tools on the left, the conversation in the middle, the student's sources on the right.
   * Same honest features as the page above: search of their own notes and files (plus Chrome's on-device model
   * where installed), Explain it back, the mistake notebook. Written AI answers are labelled as coming in January. */
  function campusCss() {
    if (document.getElementById('cai-css')) return;
    var s = document.createElement('style'); s.id = 'cai-css';
    s.textContent = [
      '.cai{display:grid;grid-template-columns:230px minmax(0,1fr) 290px;gap:14px;align-items:start}',
      '.cai-l,.cai-r{position:sticky;top:calc(var(--cp-navh,64px) + 12px);display:flex;flex-direction:column;gap:6px;background:var(--cp-card);border:1px solid var(--cp-ln);border-radius:18px;padding:14px;max-height:calc(100vh - var(--cp-navh,64px) - 110px);overflow:auto}',
      '.cai h4{margin:12px 4px 4px;font-size:11px;font-weight:800;letter-spacing:.09em;text-transform:uppercase;color:#8A94A6}',
      '.cai-new{display:flex;align-items:center;justify-content:center;gap:8px;height:40px;border:0;border-radius:12px;background:var(--cp-act);color:#fff;font:inherit;font-size:14px;font-weight:700;cursor:pointer}',
      '.cai-sp{display:flex;align-items:center;gap:9px;width:100%;text-align:left;border:0;background:none;font:inherit;font-size:14px;font-weight:600;color:var(--cp-tx);padding:8px 9px;border-radius:10px;cursor:pointer;text-decoration:none}',
      '.cai-sp:hover{background:var(--cp-soft)}.cai-sp[aria-current="true"]{background:color-mix(in srgb,var(--cp-act) 10%,transparent);color:var(--cp-act)}',
      '.cai-sp small{margin-left:auto;font-size:11.5px;font-weight:700;color:var(--cp-mu)}.cai-sp .n{margin-left:auto;font-size:11px;font-weight:800;padding:1px 7px;border-radius:999px;background:color-mix(in srgb,var(--cp-act) 12%,transparent);color:var(--cp-act)}',
      '.cai-dot{flex:none;width:10px;height:10px;border-radius:50%}',
      '.cai-sp svg{flex:none;color:var(--cp-mu)}',
      '.cai-trust{margin-top:10px;display:flex;gap:8px;font-size:12px;line-height:1.45;color:var(--cp-mu);background:var(--cp-soft);border-radius:12px;padding:10px}',
      '.cai-trust svg{flex:none;color:var(--cp-act);margin-top:1px}',
      '.cai-c{display:flex;flex-direction:column;background:var(--cp-card);border:1px solid var(--cp-ln);border-radius:18px;min-height:calc(100vh - var(--cp-navh,64px) - 110px)}',
      '.cai-h{display:flex;align-items:center;gap:12px;padding:14px 18px;border-bottom:1px solid var(--cp-ln);flex-wrap:wrap}',
      '.cai-em{flex:none;width:36px;height:36px;border-radius:50%;background:radial-gradient(circle at 50% 40%,#1B4F8A,#0B1730 70%);display:grid;place-items:center;color:#9BE3FF}',
      '.cai-h b{display:block;font-size:16px;color:var(--cp-ink)}.cai-h .m{font-size:12.5px;color:var(--cp-mu)}',
      '.cai-status{margin-left:auto;display:inline-flex;align-items:center;gap:7px;font-size:12px;font-weight:700;color:#7A4B00;background:#FFF4DC;border-radius:999px;padding:5px 11px}',
      '.cai-status i{width:7px;height:7px;border-radius:50%;background:#E3A008}',
      '.cai-msgs{flex:1;padding:22px 22px 8px;display:flex;flex-direction:column;gap:14px}',
      '.cai-hello{margin:auto 0;text-align:center;padding:30px 10px}',
      '.cai-hello h2{margin:12px 0 6px;font-size:clamp(22px,2.4vw,28px);letter-spacing:-.02em;color:var(--cp-ink)}',
      '.cai-hello p{margin:0 auto;max-width:480px;color:var(--cp-mu);font-size:14.5px;line-height:1.5}',
      '.cai-starts{margin-top:18px;display:flex;flex-wrap:wrap;gap:8px;justify-content:center}',
      '.cai-starts button{font:inherit;font-size:13.5px;font-weight:600;color:var(--cp-tx);background:var(--cp-soft);border:1px solid var(--cp-ln);border-radius:999px;padding:8px 14px;cursor:pointer}',
      '.cai-starts button:hover{border-color:var(--cp-act);color:var(--cp-act)}',
      '.cai-q{align-self:flex-end;max-width:80%;background:var(--cp-act);color:#fff;border-radius:16px 16px 4px 16px;padding:10px 14px;font-size:14.5px;line-height:1.5}',
      '.cai-a{display:flex;gap:12px;align-items:flex-start}.cai-a .body{flex:1;min-width:0;display:flex;flex-direction:column;gap:10px}',
      '.cai-tag{align-self:flex-start;font-size:11px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:var(--cp-act);background:color-mix(in srgb,var(--cp-act) 9%,transparent);border-radius:999px;padding:3px 9px}',
      '.cai-text{font-size:14.5px;line-height:1.6;color:var(--cp-tx)}',
      '.cai-hit{border:1px solid var(--cp-ln);border-radius:14px;padding:12px 14px;background:var(--cp-card)}',
      '.cai-hit b{font-size:13.5px;color:var(--cp-ink)}.cai-hit p{margin:6px 0 0;font-size:13.5px;line-height:1.55;color:var(--cp-tx)}',
      '.cai-acts{display:flex;flex-wrap:wrap;gap:8px}',
      '.cai-btn{display:inline-flex;align-items:center;gap:7px;height:34px;padding:0 13px;border-radius:10px;border:1px solid var(--cp-ln);background:var(--cp-card);color:var(--cp-ink);font:inherit;font-size:13px;font-weight:700;cursor:pointer;text-decoration:none}',
      '.cai-btn.pri{background:var(--cp-act);border-color:var(--cp-act);color:#fff}.cai-btn:hover{border-color:var(--cp-act)}',
      '.cai-comp{padding:12px 16px 14px;border-top:1px solid var(--cp-ln)}',
      '.cai-box{display:flex;align-items:flex-end;gap:10px;border:1px solid var(--cp-ln);border-radius:16px;padding:8px 8px 8px 14px;background:var(--cp-card)}',
      '.cai-box:focus-within{border-color:var(--cp-act);box-shadow:0 0 0 3px color-mix(in srgb,var(--cp-act) 15%,transparent)}',
      '.cai-box textarea{flex:1;border:0;outline:0;resize:none;background:transparent;color:var(--cp-ink);font:inherit;font-size:15px;line-height:1.5;padding:7px 0;max-height:160px}',
      '.cai-box textarea::placeholder{color:var(--cp-mu)}',
      '.cai-box select{flex:none;height:38px;max-width:150px;border:1px solid var(--cp-ln);border-radius:10px;background:var(--cp-soft);color:var(--cp-tx);font:inherit;font-size:13px;font-weight:700;padding:0 8px}',
      '.cai-box button{flex:none;height:38px;padding:0 18px;border:0;border-radius:11px;background:var(--cp-act);color:#fff;font:inherit;font-size:14px;font-weight:700;cursor:pointer}',
      '.cai-foot{margin:8px 2px 0;font-size:12px;color:var(--cp-mu)}',
      '.cai-file{display:flex;gap:9px;align-items:flex-start;padding:9px 4px;border-top:1px solid var(--cp-ln)}.cai-file:first-of-type{border-top:0}',
      '.cai-file svg{flex:none;color:var(--cp-mu);margin-top:2px}.cai-file b{display:block;font-size:13px;font-weight:600;color:var(--cp-ink);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.cai-file small{font-size:11.5px;color:var(--cp-mu)}',
      '.cai-st{flex:none;margin-left:auto;font-size:10.5px;font-weight:800;padding:2px 8px;border-radius:999px;white-space:nowrap}.cai-st.ok{color:#047857;background:#E7F8F0}.cai-st.warn{color:#9A5208;background:#FFF4E5}.cai-st.soon{color:#4B32B0;background:#F1ECFF}',
      '.cai-empty{margin:4px 4px 0;font-size:12.5px;line-height:1.5;color:var(--cp-mu)}',
      '.cai-soon{margin-top:8px;border-radius:14px;padding:12px;background:linear-gradient(160deg,#F1ECFF,var(--cp-card) 75%);border:1px solid #E2D8FF}',
      '.cai-soon b{font-size:13px;color:#4B32B0}.cai-soon ul{margin:8px 0 0;padding:0 0 0 16px;font-size:12.5px;line-height:1.5;color:var(--cp-tx)}',
      '.cai-link{font:inherit;font-size:12.5px;font-weight:700;color:var(--cp-act);background:none;border:0;padding:6px 4px;cursor:pointer;text-align:left;text-decoration:none}',
      'html[data-theme="dark"] .cai-status{color:#FFD27A;background:rgba(255,196,120,.12)}',
      'html[data-theme="dark"] .cai-st.ok{color:#7EF0C2;background:rgba(126,240,194,.1)}html[data-theme="dark"] .cai-st.warn{color:#FFC478;background:rgba(255,196,120,.1)}html[data-theme="dark"] .cai-st.soon{color:#E2D8FF;background:rgba(183,156,255,.12)}',
      'html[data-theme="dark"] .cai-soon{background:rgba(183,156,255,.08);border-color:rgba(183,156,255,.22)}html[data-theme="dark"] .cai-soon b{color:#E2D8FF}',
      '.cai-ex .cmp{max-width:900px}',
      '@media (max-width:1180px){.cai{grid-template-columns:210px minmax(0,1fr)}.cai-r{display:none}}',
      '@media (max-width:760px){.cai{grid-template-columns:minmax(0,1fr)}.cai-l{position:static;max-height:none;flex-direction:row;flex-wrap:wrap;gap:6px}.cai-l h4,.cai-l .cai-trust{display:none}.cai-l div.cai-tools{display:contents}.cai-l .cai-new{width:100%}.cai-l .cai-sp{width:auto;background:var(--cp-soft)}.cai-c{min-height:60vh}.cai-msgs{padding:16px 14px 8px}.cai-q{max-width:92%}.cai-box{flex-wrap:wrap;padding:8px}.cai-box textarea{flex:1 0 100%;padding:6px 6px 2px}.cai-box select{flex:1;max-width:none}}'
    ].join('\n');
    document.head.appendChild(s);
  }
  function campusView(api) {
    var T = api.T, esc = api.esc, S = api.S, a = st.ask;
    var courses = courseList(api), mis = mistakes(api), q = api.learn().queue || { total: 0 };
    var all = searchable(api), inScope = searchable(api, st.course);
    var cur = courses.filter(function (c) { return c.key === st.course; })[0];
    var count = function (k) { return searchable(api, k).length; };
    var sp = function (key, dot, label, n) {
      return '<button type="button" class="cai-sp" data-act="cmp-scope" data-v="' + esc(key) + '" aria-current="' + (st.course === key) + '">' + dot + '<span>' + esc(label) + '</span><small>' + n + '</small></button>';
    };
    var tool = function (href, act, icon, label, n) {
      var inner = svg(icon, 17) + '<span>' + esc(label) + '</span>' + (n ? '<span class="n">' + n + '</span>' : '');
      return href ? '<a class="cai-sp" href="' + href + '"' + (act ? ' data-act="' + act + '"' : '') + '>' + inner + '</a>' : '<button type="button" class="cai-sp" data-act="' + act + '">' + inner + '</button>';
    };
    var left = '<aside class="cai-l" aria-label="' + esc(T('cai.spaces-l', 'Spaces and tools')) + '">' +
      '<button type="button" class="cai-new" data-act="cmp-new">' + svg('<path d="M12 5v14M5 12h14"/>', 16) + esc(T('cai.new', 'New question')) + '</button>' +
      '<h4>' + esc(T('cai.spaces', 'Spaces')) + '</h4>' +
      sp('', svg('<circle cx="12" cy="12" r="3"/><ellipse cx="12" cy="12" rx="10" ry="4"/>', 16), T('cmp.all-courses', 'All courses'), all.length) +
      courses.map(function (c) { return sp(c.key, '<span class="cai-dot" style="background:' + api.colorOf(c.key) + '"></span>', c.label, count(c.key)); }).join('') +
      '<h4 class="cai-tools">' + esc(T('cai.tools', 'Tools')) + '</h4><div class="cai-tools">' +
      tool('#/learn', 'rv-start', '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>', T('cmp.c-quiz', 'Quiz me'), q.total) +
      tool('', 'cmp-explain', MIC, T('cmp.c-ex', 'Explain it back')) +
      tool('', 'cmp-mistakes', '<path d="M4 4h12l4 4v12H4zM8 12l3 3 5-6"/>', T('cmp.c-mis', 'Mistake notebook'), mis.length) +
      tool('#/planner', '', '<path d="M4 6h16v14H4zM4 10h16M8 3v5M16 3v5"/>', T('cmp.c-plan', 'Plan my week')) +
      tool('#/sources', '', '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>', T('nav.sources', 'Find sources')) +
      tool(st.course ? api.tutorHref(st.course) : 'find-tutors.html', '', '<path d="M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M17 11l2 2 4-4"/>', T('cmp.c-tutor', 'Find a tutor')) + '</div>' +
      '<div class="cai-trust">' + svg('<path d="' + STAR + '" fill="currentColor" stroke="none"/>', 14) + '<span>' + esc(T('cai.trust', 'Answers come only from your own notes and files. Nothing from the open web, and nothing is sent anywhere.')) + '</span></div></aside>';

    var msgs;
    if (!a) {
      var titles = inScope.slice(0, 3).map(function (i) { return String(i.title || '').replace(/\.(pdf|docx?|txt)$/i, '').replace(/#[\w-]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 48); }).filter(Boolean);
      var starts = titles.map(function (t) { return T('cai.start', 'What do my notes say about “{{t}}”?', { t: t }); });
      msgs = '<div class="cai-hello"><span class="cai-em" style="margin:0 auto;width:52px;height:52px">' + svg('<path d="' + STAR + '" fill="currentColor" stroke="none"/>', 24) + '</span>' +
        '<h2>' + esc(T('cmp.h1a', 'What do you want to') + ' ' + T('cmp.h1b', 'understand') + ' ' + T('cmp.h1c', 'today?')) + '</h2>' +
        '<p>' + esc(all.length ? T('cai.hello', 'Ask anything about your courses. Campus AI finds the passages in your own notes and files that answer it.') : T('cmp.fine-empty', 'Add notes or PDFs first: answers come only from your own materials.')) + '</p>' +
        (starts.length ? '<div class="cai-starts">' + starts.map(function (x) { return '<button type="button" data-act="cmp-start" data-v="' + esc(x) + '">' + esc(x) + '</button>'; }).join('') + '</div>' : '') +
        (all.length ? '' : '<div class="cai-starts"><a class="cai-btn pri" href="#/library">' + esc(T('cai.add-files', 'Add notes and files')) + '</a></div>') + '</div>';
    } else {
      var body = '';
      if (a.busy) body = '<p class="cai-text">' + esc(T('cmp.busy', 'Reading your notes on this device…')) + '</p>';
      else {
        if (a.answer) body += '<span class="cai-tag">' + esc(T('cmp.from-notes', 'From your notes · written on this device')) + '</span><div class="cai-text">' + esc(a.answer) + '</div>';
        else body += '<span class="cai-tag">' + esc(T('cai.search-tag', 'Search of your notes · not an AI answer yet')) + '</span>';
        body += a.results.length ? (a.answer ? '' : '<div class="cai-text">' + esc(T('cai.found', 'Here is where your notes and files talk about this. From January, Campus AI will write the answer from these same passages.')) + '</div>') +
          a.results.map(function (h) { return '<div class="cai-hit"><b>' + esc(h.item.title) + '</b> ' + api.courseTag(h.item.course_label, h.item.course_key) + '<p>' + esc(h.snippet) + '</p></div>'; }).join('')
          : '<div class="cai-text"><b>' + esc(T('cmp.none', 'Nothing in your notes or files matches that yet.')) + '</b> ' + esc(T('cmp.none-s', 'Try other words, add the lecture PDF in Notes & files, or ask a tutor who passed the course.')) + '</div>';
        body += '<div class="cai-acts"><a class="cai-btn pri" href="#/learn" data-act="rv-start">' + esc(T('cai.quiz', 'Quiz me')) + '</a><button type="button" class="cai-btn" data-act="cmp-explain-q">' + esc(T('cmp.c-ex', 'Explain it back')) + '</button>' +
          '<a class="cai-btn" href="' + (st.course ? api.tutorHref(st.course) : 'find-tutors.html') + '">' + esc(T('cmp.c-tutor', 'Find a tutor')) + '</a></div>';
        if (a.mode === 'ai') body += '<p class="cai-empty" style="margin:0">' + esc(T('cmp.mode-ai', 'Answered on your device by Chrome’s built-in model from the passages above. Check it against them.')) + '</p>';
      }
      msgs = '<div class="cai-q">' + esc(st.q) + '</div><div class="cai-a" aria-live="polite"><span class="cai-em">' + svg('<path d="' + STAR + '" fill="currentColor" stroke="none"/>', 18) + '</span><div class="body">' + body + '</div></div>';
    }
    var center = '<section class="cai-c" aria-label="Campus AI">' +
      '<div class="cai-h"><span class="cai-em">' + svg('<path d="' + STAR + '" fill="currentColor" stroke="none"/>', 18) + '</span><div><b>Campus AI</b><div class="m">' +
      esc((cur ? cur.label : T('cmp.all-courses', 'All courses')) + ' · ' + T('cai.in-use', '{{n}} notes and files searchable', { n: inScope.length })) + '</div></div>' +
      '<span class="cai-status"><i></i>' + esc(T('cai.status', 'Full AI answers from January')) + '</span></div>' +
      '<div class="cai-msgs">' + msgs + '</div>' +
      '<div class="cai-comp"><form data-form="cmp-ask" class="cai-box"><label for="cmpQ" class="sr">' + esc(T('cmp.ask-label', 'Ask your notes')) + '</label>' +
      '<textarea id="cmpQ" name="q" rows="1" maxlength="300" placeholder="' + esc(T('cai.ph', 'Ask about your courses')) + '">' + (a ? '' : esc(st.q)) + '</textarea>' +
      '<label class="sr" for="cmpC">' + esc(T('cmp.course', 'Course')) + '</label><select id="cmpC" name="course">' + courseOptions(api, st.course) + '</select>' +
      '<button type="submit">' + esc(T('cmp.ask', 'Ask')) + '</button></form>' +
      '<p class="cai-foot">' + esc(window.LanguageModel ? T('cmp.fine-ai', 'Searches your notes and files. Chrome’s built-in model can answer on this device; nothing is sent anywhere.') : T('cai.foot', 'Today Campus AI searches your notes and files. Written answers start in January.')) + '</p></div></section>';

    var files = S.files.filter(function (f) { return !st.course || f.course_key === st.course || api.H.courseKey(f.course_label) === st.course; }).slice(0, 8).map(function (f) {
      var x = fileStatus(api, f);
      return '<div class="cai-file">' + svg('<path d="M14 3H6v18h12V7zM14 3v4h4"/>', 15) + '<span style="min-width:0;flex:1"><b title="' + esc(f.name) + '">' + esc(f.name) + '</b><small>' + esc(f.course_label || T('no-course', 'No course')) + '</small></span><span class="cai-st ' + x.c + '">' + esc(x.t) + '</span></div>';
    }).join('');
    var notesN = inScope.filter(function (i) { return !i.file; }).length;
    var right = '<aside class="cai-r" aria-label="' + esc(T('cai.sources', 'Sources')) + '"><h4 style="margin-top:0">' + esc(T('cai.sources', 'Sources')) + '</h4>' +
      '<p class="cai-empty" style="margin-bottom:6px">' + esc(T('cai.sources-s', 'Campus AI may use only these. Add a lecture PDF and it becomes searchable.')) + '</p>' +
      (files || '<p class="cai-empty">' + esc(T('cmp.no-files', 'No files yet. Add lecture PDFs in Notes & files and they become searchable here.')) + '</p>') +
      '<p class="cai-empty">' + esc(T('cai.notes-n', 'Plus {{n}} of your own notes.', { n: notesN })) + '</p><a class="cai-link" href="#/library">' + esc(T('cai.add-files', 'Add notes and files')) + '</a>' +
      '<h4>' + esc(T('cmp.c-mis', 'Mistake notebook')) + '</h4>' +
      (mis.length ? mis.slice(0, 3).map(function (c) { return '<div class="cai-file"><span style="min-width:0;flex:1"><b title="' + esc(c.front) + '">' + esc(c.front) + '</b><small>' + esc(c.course || T('no-course', 'No course')) + '</small></span></div>'; }).join('') +
        '<button type="button" class="cai-link" data-act="cmp-mistakes">' + esc(T('cmp.review-mis', 'Review my mistakes')) + '</button>'
        : '<p class="cai-empty" id="cmp-mis">' + esc(T('cmp.no-mis', 'Questions you answer with “Not yet” in Quiz me collect here until you know them well.')) + '</p>') +
      '<div class="cai-soon"><b>' + esc(T('cmp.soon', 'Coming in January')) + '</b><ul>' +
      ['cmp.s1|Answers from your PDFs with the page they came from', 'cmp.s2|“Likely on the exam” for topics your lectures keep repeating', 'cmp.s3|Practice exams built from your own materials', 'cmp.s4|AI feedback on your Explain it back answers'].map(function (x) { var p = x.split('|'); return '<li>' + esc(T(p[0], p[1])) + '</li>'; }).join('') +
      '</ul></div></aside>';
    return '<div class="cai">' + left + center + right + '</div>';
  }
  function homeView(api) {
    var T = api.T, esc = api.esc, S = api.S;
    var mis = mistakes(api), q = api.learn().queue || { total: 0 };
    var hasNotes = searchable(api).length > 0;
    var tutor = st.course ? api.tutorHref(st.course) : 'find-tutors.html';
    var card = function (href, act, color, icon, title, sub, n) {
      var inner = '<span class="cmp-ring" style="--c:' + color + '">' + svg(icon) + '</span><span><b>' + esc(title) + (n ? '<span class="cmp-n">' + n + '</span>' : '') + '</b><small>' + esc(sub) + '</small></span>';
      return href ? '<a class="cmp-card" href="' + href + '"' + (act ? ' data-act="' + act + '"' : '') + '>' + inner + '</a>' : '<button type="button" class="cmp-card" data-act="' + act + '">' + inner + '</button>';
    };
    var files = S.files.slice(0, 4).map(function (f) { var s = fileStatus(api, f); return '<div class="cmp-li"><span class="t"><b>' + esc(f.name) + '</b><small>' + esc((f.course_label || T('no-course', 'No course')) + (f.pages ? ' · ' + T('cmp.pages', '{{n}} pages', { n: f.pages }) : '')) + '</small></span><span class="cmp-st ' + s.c + '">' + esc(s.t) + '</span></div>'; }).join('');
    var mlist = mis.slice(0, 3).map(function (c) { return '<div class="cmp-li"><span class="t"><b title="' + esc(c.front) + '">' + esc(c.front) + '</b><small>' + esc(c.course || T('no-course', 'No course')) + '</small></span></div>'; }).join('');
    return '<div class="cmp">' + sky() +
      '<section class="cmp-hero"><div class="cmp-badge"><span>' + svg('<path d="' + STAR + '" fill="currentColor" stroke="none"/>', 15) + esc(T('cmp.badge', 'AI companion')) + '</span></div>' +
      '<h1>' + esc(T('cmp.h1a', 'What do you want to')) + ' <span class="cmp-shine">' + esc(T('cmp.h1b', 'understand')) + '</span> ' + esc(T('cmp.h1c', 'today?')) + '</h1>' +
      '<p>' + esc(T('cmp.sub', 'Ask your own notes and files, explain a topic back in your own words, and review the questions you got wrong.')) + '</p></section>' +
      '<div class="cmp-ask"><form data-form="cmp-ask"><label for="cmpQ" class="sr">' + esc(T('cmp.ask-label', 'Ask your notes')) + '</label>' +
      '<textarea id="cmpQ" name="q" rows="2" maxlength="300" placeholder="' + esc(T('cmp.ask-ph', 'Ask anything about your courses, e.g. when do I use a t-test instead of a z-test?')) + '">' + esc(st.q) + '</textarea>' +
      '<div class="cmp-row"><label class="sr" for="cmpC">' + esc(T('cmp.course', 'Course')) + '</label><select id="cmpC" name="course" class="cmp-sel">' + courseOptions(api, st.course) + '</select>' +
      '<button type="submit" class="cmp-go">' + esc(T('cmp.ask', 'Ask')) + svg('<path d="M5 12h14M13 6l6 6-6 6"/>', 16) + '</button></div></form></div>' +
      answerBlock(api) +
      '<div class="cmp-cards">' +
      card('', 'cmp-focus', '#22c3e6', '<path d="M4 5h16v11H8l-4 4zM8 10h8M8 13h5"/>', T('cmp.c-ask', 'Ask your notes'), T('cmp.c-ask-s', 'Finds the passages in your notes and files that answer it')) +
      card('#/learn', 'rv-start', '#7c9cff', '<path d="M9 9a3 3 0 1 1 4 2.8c-.6.3-1 .9-1 1.6V14M12 18h.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z"/>', T('cmp.c-quiz', 'Quiz me'), T('cmp.c-quiz-s', 'Your questions due today, spaced so they stick'), q.total) +
      card('', 'cmp-explain', '#b79cff', MIC, T('cmp.c-ex', 'Explain it back'), T('cmp.c-ex-s', 'Say it out loud or type it, then see what you left out')) +
      card('', 'cmp-mistakes', '#e0884f', '<path d="M4 4h12l4 4v12H4zM8 12l3 3 5-6"/>', T('cmp.c-mis', 'Mistake notebook'), T('cmp.c-mis-s', 'Practise only the questions you got wrong'), mis.length) +
      card('#/planner', '', '#22c3e6', '<path d="M4 6h16v14H4zM4 10h16M8 3v5M16 3v5"/>', T('cmp.c-plan', 'Plan my week'), T('cmp.c-plan-s', 'Put study time next to your exams and deadlines')) +
      card(tutor, '', '#7c9cff', '<path d="M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M17 11l2 2 4-4"/>', T('cmp.c-tutor', 'Find a tutor'), T('cmp.c-tutor-s', 'A student who passed your course can help')) +
      '</div><div class="cmp-panels">' +
      '<section class="cmp-panel"><h2>' + esc(T('cmp.materials', 'Your materials')) + '<a href="#/library">' + esc(T('cmp.open', 'Open')) + '</a></h2>' + (files || '<p class="cmp-empty">' + esc(T('cmp.no-files', 'No files yet. Add lecture PDFs in Notes & files and they become searchable here.')) + '</p>') +
      (hasNotes ? '' : '<p class="cmp-empty">' + esc(T('cmp.no-notes', 'Notes you write are searchable too.')) + '</p>') + '</section>' +
      '<section class="cmp-panel" id="cmp-mis"><h2>' + esc(T('cmp.c-mis', 'Mistake notebook')) + '<span>' + esc(T('cmp.to-review', '{{n}} to review', { n: mis.length })) + '</span></h2>' +
      (mis.length ? mlist + '<button type="button" class="cmp-go" style="width:100%;justify-content:center;margin-top:12px;min-height:40px;font-size:.85rem" data-act="cmp-mistakes">' + esc(T('cmp.review-mis', 'Review my mistakes')) + '</button>'
        : '<p class="cmp-empty">' + esc(T('cmp.no-mis', 'Questions you answer with “Not yet” in Quiz me collect here until you know them well.')) + '</p>') + '</section>' +
      '<section class="cmp-panel cmp-soon"><h2>' + esc(T('cmp.soon', 'Coming in January')) + '</h2><ul>' +
      ['cmp.s1|Answers from your PDFs with the page they came from', 'cmp.s2|“Likely on the exam” for topics your lectures keep repeating', 'cmp.s3|Practice exams built from your own materials', 'cmp.s4|AI feedback on your Explain it back answers'].map(function (x) {
        var p = x.split('|'); return '<li>' + svg('<path d="' + STAR + '" fill="currentColor" stroke="none"/>', 14) + esc(T(p[0], p[1])) + '</li>';
      }).join('') + '</ul></section></div></div>';
  }
  function answerBlock(api) {
    var T = api.T, esc = api.esc, a = st.ask;
    var none = searchable(api).length === 0;
    if (!a) return '<p class="cmp-fine">' + esc(none ? T('cmp.fine-empty', 'Add notes or PDFs first: answers come only from your own materials.') : window.LanguageModel ? T('cmp.fine-ai', 'Searches your notes and files. Chrome’s built-in model can answer on this device; nothing is sent anywhere.') : T('cmp.fine', 'Searches your own notes and files. Nothing is sent anywhere.')) + '</p>';
    var out = '<div class="cmp-res" aria-live="polite">';
    if (a.busy) out += '<p class="cmp-fine">' + esc(T('cmp.busy', 'Reading your notes on this device…')) + '</p>';
    if (a.answer) out += '<div class="cmp-answer"><span class="cmp-tag">' + esc(T('cmp.from-notes', 'From your notes · written on this device')) + '</span><p style="margin:6px 0 0">' + esc(a.answer) + '</p></div>';
    if (!a.busy) {
      out += a.results.length ? a.results.map(function (h) {
        return '<div class="cmp-hit"><b>' + esc(h.item.title) + '</b> ' + api.courseTag(h.item.course_label, h.item.course_key) + '<p>' + esc(h.snippet) + '</p></div>';
      }).join('') : '<div class="cmp-hit"><b>' + esc(T('cmp.none', 'Nothing in your notes or files matches that yet.')) + '</b><p>' + esc(T('cmp.none-s', 'Try other words, add the lecture PDF in Notes & files, or ask a tutor who passed the course.')) + '</p></div>';
      out += '<p class="cmp-fine">' + esc(a.mode === 'ai' ? T('cmp.mode-ai', 'Answered on your device by Chrome’s built-in model from the passages above. Check it against them.') : T('cmp.mode-search', 'These are the closest passages in your own notes and files. No AI used.')) + '</p>';
    }
    return out + '</div>';
  }

  /* ---------------------------------------------------------------- Explain it back */
  function speechOK() { return !!(root.SpeechRecognition || root.webkitSpeechRecognition); }
  function explainView(api) {
    var T = api.T, esc = api.esc, e = st.ex, r = e.result;
    var res = '';
    if (r) {
      if (!r.sources.length) res = '<div class="cmp-box"><b>' + esc(T('cmp.ex-none', 'No notes on this topic yet.')) + '</b><p class="cmp-empty">' + esc(T('cmp.ex-none-s', 'Write or upload notes for it first, then your explanation can be compared with them.')) + '</p></div>';
      else {
        res = '<div class="cmp-two"><div class="cmp-box cmp-ok-b"><b>' + esc(T('cmp.used', 'Ideas from your notes you used')) + '</b>' + (r.used.length ? '<div class="cmp-words">' + r.used.map(function (w) { return '<span>' + esc(w) + '</span>'; }).join('') + '</div>' : '<p class="cmp-empty">' + esc(T('cmp.used-none', 'None of the key words from your notes yet.')) + '</p>') + '</div>' +
          '<div class="cmp-box cmp-warn-b"><b>' + esc(T('cmp.missed', 'From your notes, not in your explanation')) + '</b>' + (r.missed.length ? '<div class="cmp-words">' + r.missed.map(function (w) { return '<span>' + esc(w) + '</span>'; }).join('') + '</div>' : '<p class="cmp-empty">' + esc(T('cmp.missed-none', 'You covered every key word. Well done.')) + '</p>') + '</div></div>' +
          '<div><span class="cmp-tag">' + esc(T('cmp.reread', 'Reread these passages')) + '</span></div>' + r.sources.map(function (h) { return '<div class="cmp-hit"><b>' + esc(h.item.title) + '</b> ' + api.courseTag(h.item.course_label, h.item.course_key) + '<p>' + esc(h.snippet) + '</p></div>'; }).join('') +
          '<div class="cmp-row" style="justify-content:flex-start"><button type="button" class="cmp-go" data-act="cmp-ex-again">' + esc(T('cmp.again', 'Try again')) + '</button><button type="button" class="cmp-ghost" data-act="cmp-ex-save">' + esc(T('cmp.save-note', 'Save as a note')) + '</button><a class="cmp-ghost" href="#/learn" data-act="rv-start">' + esc(T('cmp.c-quiz', 'Quiz me')) + '</a></div>' +
          '<p class="cmp-fine">' + esc(T('cmp.ex-fine', 'This is a word check against your own notes, not AI. AI feedback that explains what you missed arrives in January.')) + '</p>';
      }
    }
    var mic = speechOK() ? '<button type="button" class="cmp-mic" data-act="cmp-rec" aria-pressed="' + (st.rec ? 'true' : 'false') + '" aria-label="' + esc(st.rec ? T('cmp.rec-stop', 'Stop recording') : T('cmp.rec', 'Say your explanation')) + '">' + svg(MIC, 24) + '</button>' : '';
    return '<div class="cmp">' + sky() + '<section class="cmp-ex"><button type="button" class="cmp-back" data-act="cmp-home">← ' + esc(T('cmp.badge', 'AI companion')) + '</button>' +
      '<div><span class="cmp-tag">' + esc(T('cmp.c-ex', 'Explain it back')) + '</span><h1>' + esc(T('cmp.ex-h', 'Explain it as if to a friend who missed the lecture.')) + '</h1><p class="cmp-empty" style="margin-top:6px">' + esc(T('cmp.ex-sub', 'Explaining from memory is one of the best ways to learn. Then compare with your own notes.')) + '</p></div>' +
      '<form data-form="cmp-explain" class="cmp-ex" style="padding:0;gap:12px"><div class="cmp-box"><label for="cmpT" class="cmp-tag">' + esc(T('cmp.topic', 'Topic')) + '</label><input type="text" id="cmpT" name="topic" maxlength="120" required value="' + esc(e.topic) + '" placeholder="' + esc(T('cmp.topic-ph', 'e.g. confidence intervals')) + '">' +
      '<div class="cmp-row" style="justify-content:flex-start"><label class="sr" for="cmpEC">' + esc(T('cmp.course', 'Course')) + '</label><select id="cmpEC" name="course" class="cmp-sel">' + courseOptions(api, e.course) + '</select></div></div>' +
      '<div class="cmp-box" style="display:flex;gap:14px;align-items:flex-start">' + mic + '<div style="flex:1;min-width:0"><label for="cmpX" class="cmp-tag">' + esc(st.rec ? T('cmp.listening', 'Listening… press the mic to stop') : T('cmp.yours', 'Your explanation')) + '</label>' +
      '<textarea id="cmpX" name="text" rows="5" maxlength="4000" required placeholder="' + esc(T('cmp.yours-ph', 'In my own words, …')) + '">' + esc(e.text) + '</textarea></div></div>' +
      '<div class="cmp-row"><span class="cmp-empty" style="margin:0;max-width:520px">' + esc(speechOK() ? T('cmp.voice-note', 'Voice uses your browser’s speech recognition. In Chrome, Google turns the audio into text.') : T('cmp.voice-off', 'Voice is not available in this browser. Type your explanation instead.')) + '</span>' +
      '<button type="submit" class="cmp-go">' + esc(T('cmp.check', 'Compare with my notes')) + '</button></div></form>' + res + '</section></div>';
  }
  function words(text) {
    return String(text || '').toLowerCase().split(/[^\p{L}\p{N}-]+/u).filter(function (w) { return w.length >= 5 && !/^\d+$/.test(w) && STOP.indexOf(' ' + w + ' ') === -1; });
  }
  // Key words of the notes on this topic: frequent in the matching passages, ignoring the topic words themselves.
  function compare(api, topic, text, courseKey) {
    var sources = api.H.searchNotes(searchable(api, courseKey), topic, 3);
    var topicW = words(topic), mine = words(text).join(' '), count = {};
    var stem = function (w) { return w.replace(/(ing|ed|es|s|en|e)$/, ''); };
    var topicS = topicW.map(stem);
    sources.forEach(function (h) { var body = String(h.item.body || ''); words(body.length > 6000 ? h.snippet + ' ' + body.slice(0, 6000) : body).forEach(function (w) { if (topicS.indexOf(stem(w)) === -1) count[w] = (count[w] || 0) + 1; }); });
    var key = Object.keys(count).filter(function (w) { return count[w] >= 2 || sources.length === 1; }).sort(function (a, b) { return count[b] - count[a]; }).slice(0, 10);
    var used = key.filter(function (w) { return mine.indexOf(stem(w)) !== -1; });
    return { sources: sources, used: used, missed: key.filter(function (w) { return used.indexOf(w) === -1; }) };
  }
  var recog = null;
  function toggleRec(api) {
    if (st.rec) { try { recog && recog.stop(); } catch (e) {} st.rec = null; api.render(); return; }
    var R = root.SpeechRecognition || root.webkitSpeechRecognition; if (!R) return;
    var ta = document.getElementById('cmpX'); st.ex.text = ta ? ta.value : st.ex.text;
    var tp = document.getElementById('cmpT'); if (tp) st.ex.topic = tp.value;
    var base = st.ex.text ? st.ex.text.replace(/\s*$/, ' ') : '';
    recog = new R(); recog.lang = document.documentElement.lang || navigator.language || 'en'; recog.continuous = true; recog.interimResults = true;
    recog.onresult = function (ev) {
      var fin = '', tmp = '';
      for (var i = 0; i < ev.results.length; i++) { if (ev.results[i].isFinal) fin += ev.results[i][0].transcript; else tmp += ev.results[i][0].transcript; }
      st.ex.text = (base + fin).slice(0, 4000);
      var el = document.getElementById('cmpX'); if (el) el.value = (st.ex.text + (tmp ? ' ' + tmp : '')).slice(0, 4000);
    };
    recog.onerror = function (ev) { st.rec = null; api.toast(ev && ev.error === 'not-allowed' ? api.T('cmp.mic-denied', 'Microphone access was not allowed.') : api.T('cmp.mic-err', 'Voice stopped. You can type instead.')); api.render(); };
    recog.onend = function () { if (st.rec) { st.rec = null; api.render(); } };
    try { recog.start(); st.rec = true; } catch (e) { st.rec = null; }
    api.render();
  }

  /* ---------------------------------------------------------------- actions */
  async function ask(api, q, course) {
    st.q = q; st.course = course;
    var results = api.H.searchNotes(searchable(api, course), q, 5);
    st.ask = { results: results, mode: 'search' };
    try {
      if (root.LanguageModel && results.length && (await root.LanguageModel.availability()) === 'available') {
        st.ask.busy = true; api.render();
        var session = await root.LanguageModel.create({ initialPrompts: [{ role: 'system', content: 'You help a university student using only the notes provided. Answer in at most four sentences. If the notes do not contain the answer, say so.' }] });
        var ctx = results.map(function (h) { return 'Note "' + h.item.title + '":\n' + (h.item.body || ''); }).join('\n\n').slice(0, 6000);
        var answer = await session.prompt('Notes:\n' + ctx + '\n\nQuestion: ' + q);
        if (session.destroy) session.destroy();
        st.ask = { results: results, mode: 'ai', answer: String(answer || '').trim() };
      }
    } catch (e) { st.ask = { results: results, mode: 'search' }; }
    api.render();
  }
  function submit(form, api) {
    var name = form.getAttribute('data-form');
    if (name === 'cmp-ask') {
      var q = String(form.querySelector('[name=q]').value || '').trim().slice(0, 300); if (!q) return;
      ask(api, q, form.querySelector('[name=course]').value || '');
    } else if (name === 'cmp-explain') {
      if (st.rec) { try { recog && recog.stop(); } catch (e) {} st.rec = null; }
      var e = st.ex;
      e.topic = String(form.querySelector('[name=topic]').value || '').trim().slice(0, 120);
      e.text = String(form.querySelector('[name=text]').value || '').trim().slice(0, 4000);
      e.course = form.querySelector('[name=course]').value || '';
      if (!e.topic || !e.text) return;
      e.result = compare(api, e.topic, e.text, e.course);
      api.render();
    }
  }
  function act(b, api) {
    var a = b.getAttribute('data-act');
    if (a === 'cmp-focus') { var t = document.getElementById('cmpQ'); if (t) { t.focus(); t.scrollIntoView({ block: 'center', behavior: 'smooth' }); } return; }
    if (a === 'cmp-explain') { st.mode = 'explain'; api.render(); window.scrollTo(0, 0); var tp = document.getElementById('cmpT'); if (tp) tp.focus(); return; }
    if (a === 'cmp-home') { if (st.rec) { try { recog && recog.stop(); } catch (e) {} st.rec = null; } st.mode = 'home'; api.render(); return; }
    if (a === 'cmp-rec') { toggleRec(api); return; }
    if (a === 'cmp-scope') { st.course = b.getAttribute('data-v') || ''; api.render(); return; }
    if (a === 'cmp-new') { st.ask = null; st.q = ''; api.render(); var nq = document.getElementById('cmpQ'); if (nq) nq.focus(); return; }
    if (a === 'cmp-start') { ask(api, String(b.getAttribute('data-v') || '').slice(0, 300), st.course); return; }
    if (a === 'cmp-explain-q') { st.ex.topic = st.q.slice(0, 120); st.ex.course = st.course; st.ex.text = ''; st.ex.result = null; st.mode = 'explain'; api.render(); window.scrollTo(0, 0); var tx = document.getElementById('cmpX'); if (tx) tx.focus(); return; }
    if (a === 'cmp-ex-again') { st.ex.text = ''; st.ex.result = null; api.render(); var x = document.getElementById('cmpX'); if (x) x.focus(); return; }
    if (a === 'cmp-ex-save') {
      var e = st.ex, course = (courseList(api).filter(function (c) { return c.key === e.course; })[0] || {}).label || '';
      api.newNote({ title: api.T('cmp.note-title', 'In my own words: {{t}}', { t: e.topic }).slice(0, 200), body: e.text, course_label: course }); return;
    }
    if (a === 'cmp-mistakes') {
      var ids = mistakes(api).map(function (c) { return c.id; });
      if (!ids.length) { var p = document.getElementById('cmp-mis'); if (p) p.scrollIntoView({ block: 'center', behavior: 'smooth' }); api.toast(api.T('cmp.no-mis-toast', 'No mistakes to review yet.')); return; }
      api.reviewCards(ids); return;
    }
  }

  root.StudyCompanion = { view: view, act: act, submit: submit, _compare: compare, _mistakes: mistakes };
})(window);

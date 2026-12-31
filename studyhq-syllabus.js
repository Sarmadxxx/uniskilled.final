/* The syllabus on the Study Campus home page. Free: shared library plus a fixed-rule reader.
 * AI preview is opt-in and server-authorized; normal import never sends source text.
 *  1. After sign-in, every course without a syllabus is looked up in the library of the student's own
 *     university (syllabus_find). A match is saved to the account and shown at once.
 *     The library also holds topic lists from public course descriptions (origin 'official', no weeks or dates).
 *     They are shown as topics until a student adds the real plan, which then replaces them for everyone.
 *  2. No match: the student adds the file once (PDF, Word or pasted text). It is read on the device
 *     (studyhq-syllabus-logic.js), checked by the student, and shared with the course only if they choose to.
 * Original files are never uploaded by this importer. Extracted text stays on-device unless an authorized tester
 * explicitly consents to the separate AI preview; only reviewed fields are saved. Table: supabase/migrations/20261222212415. */
(function () {
  'use strict';
  const L = window.StudySyllabusLogic, COLS = 'id,course_label,course_key,semester,starts,weeks,dates,origin,shared_id,source_url,found_as';
  const AI_PREVIEW = typeof location !== 'undefined' && new URLSearchParams(location.search).get('aiPreview') === '1';
  const AI_BILLING_SANDBOX = AI_PREVIEW && new URLSearchParams(location.search).get('aiBillingSandbox') === '1';
  const AI_SAMPLE = Object.freeze({semester:'Spring 2027',starts:null,weeks:[{n:1,title:'Algorithms',date:'2027-02-01'},{n:2,title:'Data structures',date:'2027-02-08'},{n:3,title:'Recursion',date:'2027-02-15'}],dates:[{title:'Midterm exam',date:'2027-03-01',kind:'exam',weight:30},{title:'Project',date:'2027-03-15',kind:'assignment',weight:40}]});
  let X = null, D = { ready: false, rows: [], pick: '', maybe: {} }, dlg = null, F = null;
  const e = s => X.esc(s), $ = q => dlg.querySelector(q);
  const day = s => { const p = String(s).split('-'); return new Date(+p[0], p[1] - 1, +p[2]); };
  const show = (s, o) => day(s).toLocaleDateString(document.documentElement.lang || undefined, o || { day: 'numeric', month: 'short' });
  const today = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
  const bad = r => { if (r.error) throw r.error; return r.data; };
  const rowOf = key => D.rows.find(r => r.course_key === key);
  const uni = () => X.university() || '';
  const topics = r => r.origin === 'official' && !r.starts && !(r.dates || []).length;      // a topic list without weeks
  const known = c => (rowOf(c.key) || {}).found_as || c.label;                              // the name to search with
  const current = () => { const cs = X.courses(); return cs.find(x => x.key === D.pick) || cs.find(x => rowOf(x.key)) || cs[0]; };

  /* ---------------------------------------------------------------- data */
  async function load(ctx) {
    X = ctx;
    if (X.demo) { D.rows = sample(); D.ready = true; X.render(); return; }
    const r = await X.sb.from('study_syllabi').select(COLS).eq('user_id', X.uid);
    if (r.error) return;                       // table not there yet: the home page simply shows no syllabus card
    D.rows = r.data; D.ready = true; X.render();
    if (AI_BILLING_SANDBOX && new URLSearchParams(location.search).has('billingResult')) {
      // The redirect is not proof of payment. Reconcile from Stripe on the server.
      const u=new URL(location.href);u.searchParams.delete('billingResult');history.replaceState(null,'',u.href);
      openBilling(true);
    }
    await look();
  }
  // Look for the missing ones. Runs on every visit, so a syllabus a classmate adds later also arrives by itself.
  async function look() {
    if (X.demo || !uni()) return;
    const miss = X.courses().filter(c => !rowOf(c.key) || topics(rowOf(c.key))); if (!miss.length) return;
    const all = [...new Set(miss.flatMap(c => L.keys(known(c))))].slice(0, 120); if (!all.length) return;
    let hits; try { hits = bad(await X.sb.rpc('syllabus_find', { p_keys: all })) || []; } catch (x) { return; }
    const got = [];
    for (const c of miss) {
      const mine = L.keys(known(c)), best = l => l.find(s => s.keys.includes(mine[0])) || l.find(s => s.keys.some(k => mine.includes(k)));
      const h = best(hits.filter(s => s.origin !== 'official')) || (rowOf(c.key) ? null : best(hits));
      if (!h) continue;
      try { await keep(c, h, (rowOf(c.key) || {}).found_as); got.push(c.label); } catch (x) { /* next visit tries again */ }
    }
    if (got.length) { D.pick = X.courses().find(c => c.label === got[0]).key; X.track('syllabus_found', { n: got.length }); X.render(); X.toast(got.length === 1 ? 'We found ' + (topics(rowOf(D.pick)) ? 'the topics' : 'the syllabus') + ' for ' + got[0] + '.' : 'We found ' + got.length + ' of your courses at ' + uni() + '.'); }
  }
  async function keep(c, h, as) {
    const row = bad(await X.sb.from('study_syllabi').upsert({ user_id: X.uid, course_label: c.label, semester: h.semester, starts: h.starts, weeks: h.weeks, dates: h.dates, origin: h.origin, shared_id: h.id, source_url: h.source_url || null, found_as: as || null }, { onConflict: 'user_id,course_key' }).select(COLS).single());
    D.rows = D.rows.filter(r => r.course_key !== row.course_key).concat(row);
  }
  // A name that is too general ("Math"): ask which of the university's courses is meant.
  function guess(c) {
    if (X.demo || !uni() || !window.CourseSuggest) return '';
    const g = D.maybe[c.key];
    if (!g) { D.maybe[c.key] = []; window.CourseSuggest.find(X.sb, c.label, '').then(l => { D.maybe[c.key] = l.slice(0, 4); if (l.length) X.render(); }); return ''; }
    return g.length ? '<p class="syl-w">Is it one of these?</p><div class="syl-is">' + g.map((l, i) => '<button type="button" data-syl-is="' + i + '">' + e(l) + '</button>').join('') + '</div>' : '';
  }
  async function choose(c, label) {
    const keys = L.keys(label), hits = bad(await X.sb.rpc('syllabus_find', { p_keys: keys })) || [], h = hits.find(s => s.origin !== 'official') || hits.find(s => s.keys.includes(keys[0]));
    if (!h) throw Error('none');
    await keep(c, h, label); D.pick = c.key; X.track('syllabus_chosen', {}); X.render();
  }
  async function save(row, share) {
    if (X.demo) { row = Object.assign({ id: 'new-' + Date.now(), course_key: L.key(row.course_label), shared_id: null }, row); }
    else row = bad(await X.sb.from('study_syllabi').upsert(Object.assign({ user_id: X.uid, shared_id: null, source_url: null, found_as: (rowOf(L.key(row.course_label)) || {}).found_as || null }, row), { onConflict: 'user_id,course_key' }).select(COLS).single());
    D.rows = D.rows.filter(r => r.course_key !== row.course_key).concat(row); D.pick = row.course_key;
    if (share && !X.demo) row.shared_id = bad(await X.sb.rpc('syllabus_share', { p_id: row.id, p_keys: L.names(row.found_as || row.course_label) }));
    return row;
  }
  // Exams and hand-ins that are still ahead and not in Study Campus yet.
  function newDates(r) {
    const have = X.items().filter(i => i.kind === 'assignment'), t = today();
    return (r.dates || []).filter(d => day(d.date) >= t && !have.some(i => L.key(i.title) === L.key(d.title) && L.key(i.course_label) === r.course_key));
  }
  async function addDates(r, list) {
    const exam = list.filter(d => d.kind === 'exam').pop();      // the last exam is the final one
    for (const d of list) await X.addItem({ kind: 'assignment', title: d.title, course_label: r.course_label, due_at: new Date(day(d.date).getTime() + (23 * 60 + 59) * 6e4).toISOString(), weight_pct: d.weight == null ? null : d.weight });
    if (exam) await X.setExam(r.course_key, exam.date);
  }

  /* ---------------------------------------------------------------- the card on the home page */
  function card() {
    if (!D.ready) return '';
    const cs = X.courses();
    if (!cs.length) return box('Your syllabus', '<p>Add your first course and we look for its syllabus at your university.</p><button class="syl-b" data-act="add-course">Add a course</button>');
    const c = current(), r = rowOf(c.key);
    const tabs = cs.length > 1 ? '<label class="syl-sel"><span class="sr">Course</span><select data-syl-pick>' + cs.map(x => '<option value="' + e(x.key) + '"' + (x.key === c.key ? ' selected' : '') + '>' + e(x.label) + (rowOf(x.key) ? '' : ' (no syllabus yet)') + '</option>').join('') + '</select></label>' : '<p class="syl-c">' + e(c.label) + '</p>';
    if (!r) {
      const g = guess(c);
      return box('Syllabus', tabs + (uni()
        ? g + '<p>' + (g ? 'Not in the list? ' : 'Nobody at ' + e(uni()) + ' has added this one yet. ') + 'Choose the file from your lecturer and your weeks and exam dates appear here.</p>' + pick
        : '<p>Which university do you go to? We use it to find your syllabus.</p><form data-syl-uni><input name="uni" maxlength="150" required autocomplete="organization" aria-label="Your university" placeholder="e.g. TU Berlin"><button class="syl-b">Find it</button></form>'));
    }
    if (topics(r)) return box('Syllabus', tabs + '<p class="syl-w">' + (r.found_as ? e(r.found_as) : 'Topics') + '</p><ul>' + r.weeks.slice(0, 7).map(x => '<li>' + e(x.title) + '</li>').join('') + '</ul><p>From the ' + source(r) + '. Add your lecturer’s file to see weeks and exam dates.</p>' + pick + '<button class="syl-l" data-syl="open">Details</button>');
    const n = L.weekNow(r, new Date()), w = r.weeks, last = w.length ? w[w.length - 1].n : 0;
    const from = !w.length ? 0 : n == null || n < 1 ? 0 : Math.max(0, Math.min(w.length - 4, w.findIndex(x => x.n >= Math.min(n, last)) - 1));
    const list = w.slice(from, from + 4).map(x => '<li' + (x.n === n ? ' aria-current="step"' : '') + '><b>' + x.n + '</b><span>' + e(x.title) + '</span></li>').join('');
    const next = (r.dates || []).find(d => day(d.date) >= today());
    return box('Syllabus', tabs +
      (w.length ? '<p class="syl-w">' + (n == null ? last + ' weeks' : n < 1 ? 'Starts ' + (r.starts ? show(r.starts) : 'soon') : n > last ? 'All ' + last + ' weeks done' : 'Week ' + n + ' of ' + last) + '</p><ol>' + list + '</ol>' : '') +
      (next ? '<p class="syl-n">Next: <b>' + e(next.title) + '</b>, ' + e(show(next.date)) + (next.weight ? ' (' + next.weight + '%)' : '') + '</p>' : '') +
      '<button class="syl-b two" data-syl="open">Full syllabus</button>');
  }
  const ACCEPT = AI_PREVIEW ? '.pdf,.txt,.md,application/pdf,text/plain,text/markdown' : '.pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain';
  // One click: this opens the file window directly. The file can also be dropped anywhere on the card.
  const pick = '<label class="syl-b syl-up"><input type="file" data-syl-file accept="' + ACCEPT + '">Add syllabus file</label><button class="syl-l" data-syl="add">Paste text instead</button>';
  const source = r => /^https:\/\//.test(r.source_url || '') ? '<a href="' + e(r.source_url) + '" target="_blank" rel="noopener">university’s course description</a>' : 'university’s course description';
  const box = (h, inner) => '<section class="quad-syl" aria-label="Syllabus"><h2>' + h + '</h2>' + inner + (AI_BILLING_SANDBOX && X && !X.demo ? '<button type="button" class="syl-l" data-syl="ai-billing">AI subscription sandbox</button>' : '') + '</section>';

  /* ---------------------------------------------------------------- dialogs */
  function open(html) {
    if (!dlg) {
      dlg = document.createElement('dialog'); dlg.className = 'syl-d'; document.body.append(dlg);
      dlg.addEventListener('click', ev => { if (ev.target === dlg) dlg.close(); else click(ev); });
      dlg.addEventListener('close', () => { if (!dlg.open && F) { F.source = ''; F.aiOriginal = null; } });
      dlg.addEventListener('change', change); dlg.addEventListener('submit', ev => { ev.preventDefault(); });
      dlg.addEventListener('dragover', ev => ev.preventDefault());
      dlg.addEventListener('drop', ev => { ev.preventDefault(); if ($('.syl-drop') && ev.dataTransfer.files[0]) read(ev.dataTransfer.files[0]); });
    }
    dlg.innerHTML = '<button type="button" class="syl-x" data-syl="close" aria-label="Close">×</button>' + html;
    if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0;
  }
  async function openBilling(refresh=false,preferredPlan=null,startCheckout=false) {
    if (!AI_BILLING_SANDBOX || !X || X.demo) return;
    F={billing:true}; const state=F;
    open('<h2>UniSkilled AI</h2><p class="syl-s">Subscription test environment. No real payment or live AI access.</p><div id="syl-billing" aria-live="polite">Checking subscription…</div>');
    try {
      const r=await X.sb.functions.invoke('ai-subscription-billing',{body:{action:refresh?'refresh':'status'}});
      if (F!==state||!dlg.open) return;
      if(r.error||!r.data?.enabled||r.data.sandbox!==true)throw Error('disabled');
      const v=r.data, target=$('#syl-billing');
      if(v.state==='paid'&&(v.plan==='starter'||v.plan==='plus')&&Number.isInteger(v.creditsIncluded)){
        target.innerHTML='<section class="syl-ai-panel syl-ai-paywall"><h3>'+ (v.plan==='plus'?'Plus':'Starter')+' subscription confirmed</h3><p class="syl-ai-credit">'+ e(String(v.creditsIncluded))+' <small>test credits available</small></p><p class="syl-s">Paid billing period ends '+e(new Date(v.periodEndsAt).toLocaleDateString())+'. Test credits do not unlock live Gemini.</p><button class="syl-b" type="button" data-syl="billing-portal">Manage subscription</button></section>';
      } else if(v.state==='payment_pending'){
        target.innerHTML='<p class="syl-s">Waiting for a verified paid invoice. No credits granted yet.</p><div class="syl-f"><button class="syl-b" type="button" data-syl="billing-refresh">Check payment</button><button class="syl-b two" type="button" data-syl="billing-portal">Manage payment method</button></div>';
      } else {
        const pending=v.state==='checkout_pending',plan=v.plan;
        target.innerHTML='<section class="syl-ai-panel syl-ai-paywall"><h3>Choose your monthly plan</h3><div class="syl-ai-plans"><div><b>Starter</b><strong>€5 <small>/ month</small></strong><span>100 credits each paid month</span><button class="syl-b" type="button" data-syl="billing-starter"'+(pending&&plan!=='starter'?' disabled':'')+'>'+(pending&&plan==='starter'?'Resume checkout':'Choose Starter')+'</button></div><div><b>Plus</b><strong>€10 <small>/ month</small></strong><span>250 credits each paid month</span><button class="syl-b" type="button" data-syl="billing-plus"'+(pending&&plan!=='plus'?' disabled':'')+'>'+(pending&&plan==='plus'?'Resume checkout':'Choose Plus')+'</button></div></div><p class="syl-s">Renews monthly until canceled. No free trial, no overages. Unused credits reset at renewal. Apple Pay or card where eligible.</p></section>';
      }
      target.insertAdjacentHTML('beforeend','<p class="syl-err" role="alert"></p>');
      if(preferredPlan==='starter'||preferredPlan==='plus'){
        const button=target.querySelector('[data-syl="billing-'+preferredPlan+'"]:not(:disabled)');
        if(button&&startCheckout&&(v.state==='subscription_required'||(v.state==='checkout_pending'&&v.plan===preferredPlan)))return billingAction('billing-'+preferredPlan,button);
        button?.focus();
      }
    }catch(_){if(F===state&&dlg.open)$('#syl-billing').textContent='Subscription testing is unavailable for this account. No payment or credits have been granted.';}
  }
  async function billingAction(action,button){
    if(!AI_BILLING_SANDBOX||X.demo||!F?.billing||F.busy)return;
    if(action==='billing-refresh')return openBilling(true);
    const state=F;state.busy=true;button.disabled=true;
    try{
      const portal=action==='billing-portal';
      const body=portal?{action:'portal'}:{action:'checkout',plan:action==='billing-plus'?'plus':'starter'};
      const r=await X.sb.functions.invoke('ai-subscription-billing',{body});
      if(F!==state||!dlg.open)return;
      if(r.error||r.data?.sandbox!==true)throw Error('unavailable');
      if(!portal&&['payment_pending','expired'].includes(r.data.state))return openBilling(true);
      const u=new URL(r.data.url);
      if(u.protocol!=='https:'||u.hostname!==(portal?'billing.stripe.com':'checkout.stripe.com')||u.port||u.username||u.password)throw Error('bad_url');
      location.assign(u.href);
    }catch(_){if(F===state&&dlg.open)say('Checkout could not start. No new credits were granted. Try again or check your subscription.');}
    finally{state.busy=false;if(button.isConnected)button.disabled=false;}
  }
  const say = (m) => { const p = $('.syl-err'); if (p) p.textContent = m; };
  function full(r) {
    const n = L.weekNow(r, new Date()), add = newDates(r), old = (r.dates || []).length && r.dates.every(d => day(d.date) < today());
    F = { row: r };
    open('<h2>' + e(r.course_label) + '</h2><p class="syl-s">' + e([uni(), r.semester].filter(Boolean).join(', ')) + (r.origin === 'student' ? '. Added by a student on your course, so check it against your lecturer’s version.' : '') + (topics(r) ? '. Topics from the ' + source(r) + '. Your lecturer may teach them in another order.' : '') + '</p>' +
      (topics(r) ? '<h3>Topics</h3><ul class="syl-dates">' + r.weeks.map(w => '<li><span>' + e(w.title) + '</span></li>').join('') + '</ul>' : r.weeks.length ? '<h3>Week by week</h3><ol class="syl-all">' + r.weeks.map(w => '<li' + (w.n === n ? ' aria-current="step"' : '') + '><b>' + w.n + '</b><span>' + e(w.title) + '</span><small>' + (w.date ? e(show(w.date)) : '') + '</small></li>').join('') + '</ol>' : '') +
      ((r.dates || []).length ? '<h3>Exams and hand-ins</h3>' + (old ? '<p class="syl-s">These dates have passed. They may be from an earlier semester.</p>' : '') + '<ul class="syl-dates">' + r.dates.map(d => '<li><span>' + e(d.title) + (d.weight ? ' <small>' + d.weight + '%</small>' : '') + '</span><b>' + e(show(d.date, { day: 'numeric', month: 'short', year: 'numeric' })) + '</b></li>').join('') + '</ul>' : '') +
      '<p class="syl-err" role="alert"></p><div class="syl-f">' +
      (add.length ? '<button type="button" class="syl-b" data-syl="dates">' + (add.length === 1 ? 'Add 1 date' : 'Add ' + add.length + ' dates') + ' to my deadlines</button>' : '') +
      (r.origin === 'own' && !r.shared_id && r.weeks.length >= 3 ? '<button type="button" class="syl-b two" data-syl="share">Share with my course</button>' : '') +
      (topics(r) ? '' : '<button type="button" class="syl-b two" data-syl="edit">Edit</button>') +
      (r.shared_id && r.origin !== 'own' ? '<button type="button" class="syl-b two" data-syl="wrong">This isn’t right</button>' : '<button type="button" class="syl-b two" data-syl="drop">Remove</button>') + '</div>');
  }
  function start(label, paste) {
    F = { label: label };
    open('<h2>Add the syllabus for ' + e(label) + '</h2><p class="syl-s">Use the course outline from your lecturer. It is read on this device and the file itself is not uploaded.</p>' +
      '<label class="syl-drop"><input type="file" accept="' + ACCEPT + '"><b>Choose a file</b><span>' + (AI_PREVIEW ? 'Plain PDF or text, or paste the schedule.' : 'PDF or Word. You can also drop it here.') + '</span></label>' +
      '<details' + (paste ? ' open' : '') + '><summary>No file? Paste the schedule instead</summary><textarea id="sylText" rows="8" maxlength="60000" aria-label="Schedule" placeholder="Week 1: Introduction&#10;Week 2: Supply and demand"></textarea><button type="button" class="syl-b" data-syl="paste">Read it</button></details><p class="syl-err" role="alert"></p>');
  }
  async function read(file) {
    const reading = F;
    if (reading.fileBusy) return;
    reading.fileBusy = true;
    say('Reading…');
    let lines;
    try {
      if (AI_PREVIEW) {
        if (!window.StudySafeAIFile) throw Error('file');
        const kind = window.StudySafeAIFile.classify(file);
        lines = kind === 'pdf' ? await pdf(file, true) : (await window.StudySafeAIFile.read(file)).split(/\r?\n/);
      } else {
      if (file.size > 20971520) return say('This file is larger than 20 MB.');
      if (/\.docx$/i.test(file.name)) lines = await docx(file); else if (/\.txt$/i.test(file.name)) lines = (await file.text()).split(/\r?\n/); else if (/\.pdf$/i.test(file.name) || file.type === 'application/pdf') lines = await pdf(file);
      else return say('Please use a PDF or Word (.docx) file, or paste the schedule.');
      }
    } catch (x) { return say(AI_PREVIEW ? 'File blocked or unreadable. Use a plain PDF (5 MB / 30 pages), UTF-8 text (256 KB), or paste the schedule.' : 'This file could not be opened. Try saving it as PDF, or paste the schedule.'); }
    finally { reading.fileBusy = false; }
    if (lines.join('').replace(/\s/g, '').length < 40) return say('This file is a scan without text, so it can’t be read. Please paste the schedule instead.');
    if (!dlg.open || reading !== F) return;
    F.source = AI_PREVIEW ? lines.join('\n') : '';
    check(L.parse(lines, new Date()));
  }
  // The student always checks the result before anything is saved.
  function check(p, row) {
    F.p = p; const label = row ? row.course_label : F.label, w = p.weeks.length, d = p.dates.length;
    F.label = label; F.editing = !!row;
    open('<h2>' + (row ? 'Edit ' : 'Check ') + e(label) + '</h2><p class="syl-s">' + (row ? 'Change what is wrong and save.' : w || d ? 'Found ' + w + ' week' + (w === 1 ? '' : 's') + ' and ' + d + ' date' + (d === 1 ? '' : 's') + '. Please check them before you save.' : 'We couldn’t find a week plan in this text. Type your weeks below, or go back and paste only the schedule.') + '</p>' +
      '<div class="syl-2"><label>' + (F.aiApplied ? 'Course / semester start' : 'First day of week 1') + '<input type="date" id="sylStart" value="' + e(p.starts || '') + '"></label><label>Semester<input id="sylSem" maxlength="40" value="' + e(p.semester || '') + '" placeholder="Winter 2026/27"></label></div>' +
      '<h3>Weeks</h3><ol class="syl-ed" id="sylW">' + (w ? p.weeks : [1, 2, 3].map(n => ({ n: n, title: '' }))).map(week).join('') + '</ol><button type="button" class="syl-b two" data-syl="week">Add a week</button>' +
      '<h3>Exams and hand-ins</h3><ul class="syl-ed" id="sylD">' + p.dates.map(date).join('') + '</ul><button type="button" class="syl-b two" data-syl="date">Add a date</button>' +
      (AI_PREVIEW ? '<div id="syl-ai-preview"></div>' : '') + '<p class="syl-err" role="alert"></p><div class="syl-f">' + (F.aiApplied ? '<button type="button" class="syl-b" data-syl="save">Save privately</button><button type="button" class="syl-b two" data-syl="ai-undo">Restore previous result</button>' : '<button type="button" class="syl-b" data-syl="save-share">Save and share with my course</button><button type="button" class="syl-b two" data-syl="save">Save only for me</button>') + (row ? '' : '<button type="button" class="syl-b two" data-syl="again">Back</button>') + '</div>' +
      '<p class="syl-s">Sharing gives students of this course' + (uni() ? ' at ' + e(uni()) : ' at your university') + ' the topics and dates. Your name and the file are not shared.</p>');
    if (!row && AI_PREVIEW) setupAiPreview(F);
  }

  // This opt-in preview does not grant authorization. Only an authenticated,
  // server-allowlisted account can see a live action. Demo is a recorded fixture.
  async function setupAiPreview(state) {
    const target = $('#syl-ai-preview');
    if (!target || !AI_PREVIEW || state.aiApplied) {
      if (target && state.aiApplied) target.innerHTML = '<p class="syl-s"><b>AI-assisted result.</b> Check every topic, date and grading weight against your syllabus before saving. Nothing has been added to your calendar or shared.</p>';
      return;
    }
    if (X.demo) {
      target.innerHTML = '<details class="syl-ai-panel"><summary>AI syllabus preview</summary><p class="syl-s">Internal recorded example only. No live AI access or uploaded text.</p><button type="button" class="syl-b two" data-syl="ai-demo">View sample extraction</button><div class="syl-ai-result" aria-live="polite"></div></details>';
      return;
    }
    if (!state.source || state.aiBusy) return;
    try {
      const r = await X.sb.functions.invoke('ai-syllabus-import', {body:{action:'status'}});
      if (r.error || !r.data || F !== state || !dlg.open || !target.isConnected) return;
      if (r.data.mode === 'subscription' && r.data.state === 'subscription_required') {
        target.innerHTML = '<section class="syl-ai-panel syl-ai-paywall" aria-label="UniSkilled AI subscription"><h3>Unlock UniSkilled AI</h3><p class="syl-s">AI syllabus import requires a paid monthly subscription. Your regular syllabus reader remains free.</p><div class="syl-ai-plans"><div><b>Starter</b><strong>€5 <small>/ month</small></strong><span>100 credits per billing month</span></div><div><b>Plus</b><strong>€10 <small>/ month</small></strong><span>250 credits per billing month</span></div></div><p class="syl-s">1 credit per completed syllabus draft. Up to 20 attempts per day. Unused credits reset at renewal. No free trial, no overage charges.</p><p class="syl-s" role="status">Subscriptions are not available for purchase in this preview.</p></section>';
        return;
      }
      if (r.data.available !== true) return;
      const mode = r.data.mode;
      if (mode !== 'synthetic' && mode !== 'subscription') return;
      if (!Number.isInteger(r.data.remainingDay) || !Number.isInteger(r.data.remainingMonth)) return;
      state.aiMode = mode;
      const remaining = Math.min(r.data.remainingDay,r.data.remainingMonth);
      const quota = mode === 'subscription' ? '<p class="syl-s"><b>' + (r.data.plan === 'plus' ? 'Plus' : 'Starter') + '</b> · ' + e(String(r.data.creditsRemaining)) + ' of ' + e(String(r.data.creditsIncluded)) + ' credits remaining · ' + e(String(r.data.remainingDay)) + ' attempts available today.</p><p class="syl-s">Renews ' + e(new Date(r.data.periodEndsAt).toLocaleDateString()) + '. No extra charges at your limit.</p>' : '<p class="syl-s">Internal test · ' + e(String(r.data.remainingDay)) + ' attempts left today · ' + e(String(r.data.remainingMonth)) + ' this month.</p>';
      if (remaining <= 0) { target.innerHTML = quota + '<p class="syl-s">AI limit reached. No extra charges. Continue with the regular reader or wait for your allowance to reset.</p>'; return; }
      if (mode === 'synthetic') {
        target.innerHTML = '<details class="syl-ai-panel"><summary>AI syllabus preview</summary>' + quota + '<p class="syl-s">Try the fictional computer science syllabus. Your own text will not be sent.</p><button type="button" class="syl-b two" data-syl="ai-sample">Run sample with Gemini</button><div class="syl-ai-result" aria-live="polite"></div></details>';
      } else {
        const tooLong = state.source.length > 12000;
        target.innerHTML = '<details class="syl-ai-panel"><summary>Improve with AI</summary>' + quota + '<p class="syl-s">Optional. AI can help read a difficult schedule; review all suggestions. The original file is not sent. Only the text below is sent to Google Gemini when you confirm. Remove personal or confidential information first.</p>' +
          (tooLong ? '<p class="syl-s">This syllabus is over the 12,000-character preview limit. Copy only the relevant schedule into the box below.</p>' : '') +
          '<label>Text to send<textarea id="sylAiText" rows="6" maxlength="12000">' + (tooLong ? '' : e(state.source)) + '</textarea></label><p class="syl-s">One credit per completed AI draft. Failed generations do not consume a credit once reconciled; attempts count toward safety limits. Maximum 3,000 input / 1,500 output tokens. No automatic retries.</p>' +
          '<label class="syl-ai-consent"><input id="sylAiConsent" type="checkbox"> I agree to send the displayed text to Gemini for this extraction.</label><div class="syl-f"><button type="button" class="syl-b two" data-syl="ai-extract" disabled>Generate AI draft</button></div><div class="syl-ai-result" aria-live="polite"></div></details>';
      }
    } catch (_) { /* Fail closed: normal free reader stays available. */ }
  }
  function showAiSample(extracted, recorded) {
    const target=$('.syl-ai-result'); if(!target) return;
    target.innerHTML='<p class="syl-s"><b>' + (recorded?'Recorded example':'Live fictional sample') + ': Introduction to Computing</b> · ' + e(extracted.semester || '') + '</p><ol class="syl-all">' + extracted.weeks.map(w=>'<li><b>'+e(String(w.n))+'</b><span>'+e(w.title)+'</span><small>'+e(w.date||'')+'</small></li>').join('') + '</ol><ul class="syl-dates">' + extracted.dates.map(d=>'<li><span>'+e(d.title)+(d.weight==null?'':' · '+e(String(d.weight))+'%')+'</span><b>'+e(d.date)+'</b></li>').join('') + '</ul><p class="syl-s">Sample only; your current course and calendar are unchanged.</p>';
  }
  async function runAi(state, button, action) {
    if (!AI_PREVIEW || X.demo || state !== F || state.aiBusy || !state.aiMode) return;
    const target=$('.syl-ai-result'); if(!target)return;
    const body={action,requestId:crypto.randomUUID()};
    let localResult;
    if(action==='extract') {
      if(state.aiMode!=='subscription' || !$('#sylAiConsent')?.checked) return;
      const text=$('#sylAiText')?.value.trim();
      if(!text || text.length<40 || text.length>12000){target.textContent='Use 40–12,000 characters of schedule text.';return;}
      body.text=text;body.consent=true;localResult=form();
    } else if(action!=='sample' || state.aiMode!=='synthetic')return;
    state.aiBusy=true;button.disabled=true;
    target.textContent='Reading with Gemini…';
    try {
      const res=await X.sb.functions.invoke('ai-syllabus-import',{body});
      if(F!==state||!dlg.open||!target.isConnected)return;
      if(res.error||!res.data?.reviewRequired||res.data.mode!==state.aiMode||!Array.isArray(res.data.extracted?.weeks)||!Array.isArray(res.data.extracted?.dates)) throw Error('unavailable');
      if(action==='sample') {
        showAiSample(res.data.extracted,false);
        // No repeat from a stale counter; reopen the preview for a fresh server limit.
        button.textContent='Sample complete';
      } else {
        state.aiOriginal=localResult;state.aiApplied=true;check(res.data.extracted);
      }
    } catch (_) {
      if(F===state&&dlg.open&&target.isConnected)target.textContent='AI could not finish this attempt. Your free reader result is unchanged. No automatic retry.';
    } finally {state.aiBusy=false;}
  }
  const week = w => '<li data-date="' + e(w.date || '') + '"><input class="n" type="number" min="1" max="40" value="' + w.n + '" aria-label="Week"><input class="t" maxlength="200" value="' + e(w.title) + '" aria-label="Topic" placeholder="Topic"><button type="button" data-syl="less" aria-label="Remove this week">×</button></li>';
  const date = d => '<li><input class="t" maxlength="200" value="' + e(d.title) + '" aria-label="What" placeholder="Midterm exam"><input class="d" type="date" value="' + e(d.date || '') + '" aria-label="Date"><select aria-label="Type"><option value="exam"' + (d.kind === 'exam' ? ' selected' : '') + '>Exam</option><option value="assignment"' + (d.kind === 'exam' ? '' : ' selected') + '>Hand-in</option></select><input class="p" type="number" min="0" max="100" value="' + (d.weight == null ? '' : d.weight) + '" aria-label="Share of the grade in percent" placeholder="%"><button type="button" data-syl="less" aria-label="Remove this date">×</button></li>';
  function form() {
    const old = F.p.starts, st = $('#sylStart').value || null;
    const weeks = [...dlg.querySelectorAll('#sylW li')].map(l => ({ n: +l.querySelector('.n').value, title: L.tidy(l.querySelector('.t').value), date: st === old && l.dataset.date || null })).filter(w => w.n > 0 && w.n <= 40 && w.title).sort((a, b) => a.n - b.n);
    const dates = [...dlg.querySelectorAll('#sylD li')].map(l => ({ title: L.tidy(l.querySelector('.t').value), date: l.querySelector('.d').value, kind: l.querySelector('select').value, weight: l.querySelector('.p').value === '' ? null : Math.min(100, Math.max(0, +l.querySelector('.p').value)) })).filter(d => d.title && d.date).sort((a, b) => a.date < b.date ? -1 : 1);
    weeks.forEach(w => { if (!w.date) delete w.date; });
    return { course_label: F.label, starts: st, semester: L.tidy($('#sylSem').value).slice(0, 40) || null, weeks: weeks, dates: dates, origin: 'own' };
  }
  async function click(ev) {
    const b = ev.target.closest('[data-syl]'); if (!b) return; const a = b.dataset.syl;
    if (a === 'close') return dlg.close();
    if (['billing-refresh','billing-starter','billing-plus','billing-portal'].includes(a)) return billingAction(a,b);
    if (a === 'less') return b.closest('li').remove();
    if (a === 'week') { const n = Math.max(0, ...[...dlg.querySelectorAll('#sylW .n')].map(x => +x.value)) + 1; $('#sylW').insertAdjacentHTML('beforeend', week({ n: n, title: '' })); return $('#sylW li:last-child .t').focus(); }
    if (a === 'date') { $('#sylD').insertAdjacentHTML('beforeend', date({ title: '', kind: 'exam' })); return $('#sylD li:last-child .t').focus(); }
    if (a === 'paste') { const text=$('#sylText').value.trim(); if(!text)return say('Paste the schedule first.'); F.source=AI_PREVIEW?text:''; return check(L.parse(text.split(/\r?\n/),new Date())); }
    if (a === 'ai-demo') { if (AI_PREVIEW && X.demo) showAiSample(AI_SAMPLE,true); return; }
    if (a === 'ai-sample' || a === 'ai-extract') return runAi(F,b,a==='ai-sample'?'sample':'extract');
    if (a === 'ai-undo') { if(F.aiOriginal){const previous=F.aiOriginal;F.aiApplied=false;F.aiOriginal=null;check(previous);}return; }
    if (a === 'again') return start(F.label);
    if (a === 'edit') return check(F.row, F.row);
    b.disabled = true;
    try {
      const r = F.row;
      if (a === 'save' || a === 'save-share') {
        const f = form(), share = a === 'save-share' && !F.aiApplied;
        if (!f.weeks.length && !f.dates.length) { b.disabled = false; return say('Add at least one week or date.'); }
        if (share && f.weeks.length < 3) { b.disabled = false; return say('Sharing needs at least 3 weeks. You can save it only for you.'); }
        if (share && !uni()) { b.disabled = false; return say('Add your university in the syllabus box first, then share.'); }
        let saved; try { saved = await save(f, share); } catch (x) { if (!rowOf(L.key(f.course_label)) || !share) throw x; saved = rowOf(L.key(f.course_label)); X.toast('Saved for you. Sharing did not work: ' + (x.message || 'please try again.')); }
        X.track('syllabus_saved', { shared: !!saved.shared_id, weeks: f.weeks.length, dates: f.dates.length }); X.render();
        full(saved); if (share && saved.shared_id) X.toast('Saved. Students on your course get it automatically.'); return;
      }
      if (a === 'dates') { const list = newDates(r); await addDates(r, list); X.render(); full(r); X.toast(list.length === 1 ? 'Date added to your deadlines.' : list.length + ' dates added to your deadlines.'); return; }
      if (a === 'share') { if (!uni()) { b.disabled = false; return say('Add your university in Settings first.'); } if (!X.demo) r.shared_id = bad(await X.sb.rpc('syllabus_share', { p_id: r.id, p_keys: L.names(r.found_as || r.course_label) })); else r.shared_id = 'demo'; full(r); return X.toast('Shared. Students on your course get it automatically.'); }
      if (a === 'wrong' || a === 'drop') {
        if (!X.demo) { if (a === 'wrong') bad(await X.sb.rpc('syllabus_report', { p_shared: r.shared_id })); bad(await X.sb.from('study_syllabi').delete().eq('id', r.id).eq('user_id', X.uid)); }
        D.rows = D.rows.filter(x => x !== r); dlg.close(); X.render(); X.toast(a === 'wrong' ? 'Thanks. We removed it from your page.' : 'Syllabus removed.');
      }
    } catch (x) { b.disabled = false; say('That did not work. ' + (x && x.message ? x.message : 'Please try again.')); }
  }
  function change(ev) { if (ev.target.id==='sylAiConsent') { const b=$('[data-syl=ai-extract]'); if(b&&!F.aiBusy)b.disabled=!ev.target.checked; return; } if (ev.target.type === 'file' && ev.target.files[0]) read(ev.target.files[0]); }
  document.addEventListener('click', async ev => {
    const is = ev.target.closest('[data-syl-is]'); if (!is || !X) return;
    const c = current(), label = D.maybe[c.key][+is.dataset.sylIs]; document.querySelectorAll('[data-syl-is]').forEach(x => { x.disabled = true; });
    try { await choose(c, label); } catch (x) { X.render(); X.toast('That did not work. Please try again.'); }
  });
  document.addEventListener('click', ev => {
    const b = ev.target.closest('.quad-syl [data-syl]'); if (!b || !X) return;
    if(b.dataset.syl==='ai-billing')return openBilling();
    const c = current();
    if (b.dataset.syl === 'open') full(rowOf(c.key)); else if (b.dataset.syl === 'add') { start(c.label, true); $('#sylText').focus(); }
  });
  // From the home page straight to the result: file chosen or dropped -> read -> check.
  const take = file => { if (!X || !file || !current()) return; start(current().label); read(file); };
  const onCard = ev => ev.target.closest && ev.target.closest('.quad-syl') && document.querySelector('.syl-up');
  document.addEventListener('dragover', ev => { if (onCard(ev)) ev.preventDefault(); });
  document.addEventListener('drop', ev => { if (onCard(ev)) { ev.preventDefault(); take(ev.dataTransfer.files[0]); } });
  document.addEventListener('change', ev => {
    if (ev.target.matches('[data-syl-file]')) { const f = ev.target.files[0]; ev.target.value = ''; return take(f); }
     if (ev.target.matches('[data-syl-pick]')) { D.pick = ev.target.value; X.render(); const s = document.querySelector('[data-syl-pick]'); if (s) s.focus(); } });
  document.addEventListener('submit', async ev => {
    if (!ev.target.matches('[data-syl-uni]')) return; ev.preventDefault();
    const v = L.tidy(ev.target.uni.value).slice(0, 150); if (!v) return;
    try { await X.saveUniversity(v); X.render(); await look(); } catch (x) { X.toast('That did not save. Please try again.'); }
  });

  /* ---------------------------------------------------------------- files -> lines (table cells separated by a tab) */
  async function pdf(file, safe = false) {
    const safePages = safe ? await window.StudySafeAIFile.pdfPages(file) : null;
    const lib = safe ? null : await window.StudyPdf.load(), doc = safe ? null : await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), enableXfa: false, isEvalSupported: false }).promise, out = [];
    try {
      for (let i = 1; i <= (safePages ? safePages.length : Math.min(doc.numPages, 60)); i++) {
        const it = (safePages ? safePages[i - 1] : (await (await doc.getPage(i)).getTextContent()).items).filter(x => x.str && x.str.trim()).map(x => ({ s: x.str, x: x.transform[4], y: x.transform[5], w: x.width, h: Math.abs(x.transform[3]) || 10 }));
        it.sort((a, b) => b.y - a.y || a.x - b.x);
        let line = [], row = null;
        const flush = () => {
          if (!line.length) return; line.sort((a, b) => a.x - b.x);
          const cs = []; let end = null;
          line.forEach(t => { const gap = end == null ? 1e3 : t.x - end, c = cs[cs.length - 1]; if (gap > t.h * 0.9) cs.push({ x: t.x, s: t.s }); else c.s += (gap > t.h * 0.12 && !/\s$/.test(c.s) ? ' ' : '') + t.s; end = t.x + t.w; });
          const y = line[0].y, h = line[0].h, at = c => row.cs.findIndex(p => Math.abs(p.x - c.x) < 3);
          // a second line inside a table cell belongs to the row above it
          if (row && row.cs.length > 1 && row.y - y < h * 1.7 && cs.every(c => at(c) > 0)) { cs.forEach(c => { row.cs[at(c)].s += ' ' + c.s; }); row.y = y; out[out.length - 1] = row.cs.map(c => c.s).join('\t'); }
          else { row = { cs: cs, y: y }; out.push(cs.map(c => c.s).join('\t')); }
          line = [];
        };
        it.forEach(t => { if (line.length && Math.abs(line[0].y - t.y) > Math.min(line[0].h, t.h) * 0.5) flush(); line.push(t); }); flush();
      }
    } finally { try { if (doc) doc.loadingTask.destroy(); } catch (x) { /* closed */ } }
    return out;
  }
  // Word files are zip archives; only word/document.xml is opened, with the browser's own unzip.
  async function docx(file) {
    const b = await file.arrayBuffer(), v = new DataView(b), u8 = new Uint8Array(b); let p = b.byteLength - 22;
    while (p >= 0 && v.getUint32(p, true) !== 0x06054b50) p--;
    if (p < 0) throw Error('zip');
    let at = v.getUint32(p + 16, true), xml = null;
    for (let i = v.getUint16(p + 10, true); i > 0; i--) {
      const nl = v.getUint16(at + 28, true), name = new TextDecoder().decode(u8.subarray(at + 46, at + 46 + nl));
      if (name === 'word/document.xml') {
        const lo = v.getUint32(at + 42, true), from = lo + 30 + v.getUint16(lo + 26, true) + v.getUint16(lo + 28, true), raw = u8.subarray(from, from + v.getUint32(at + 20, true));
        if (v.getUint32(at + 24, true) > 3e7) throw Error('too big');
        xml = v.getUint16(at + 10, true) ? await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text() : new TextDecoder().decode(raw); break;
      }
      at += 46 + nl + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
    }
    if (!xml) throw Error('docx');
    const doc = new DOMParser().parseFromString(xml, 'application/xml'), out = [], W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    const txt = n => [...n.getElementsByTagNameNS(W, '*')].filter(x => ['t', 'tab', 'br'].includes(x.localName)).map(x => x.localName === 't' ? x.textContent : x.localName === 'tab' ? '\t' : ' ').join('');
    const walk = n => [...n.children].forEach(c => { if (c.localName === 'p') out.push(txt(c)); else if (c.localName === 'tr') out.push([...c.children].filter(x => x.localName === 'tc').map(x => [...x.getElementsByTagNameNS(W, 'p')].map(txt).join(' ').replace(/\t/g, ' ')).join('\t')); else walk(c); });
    walk(doc.documentElement); return out;
  }

  /* ---------------------------------------------------------------- sample semester (?demo=1) */
  function sample() {
    const mon = today(); mon.setDate(mon.getDate() - (mon.getDay() + 6) % 7); const at = n => { const d = new Date(mon); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 101).slice(1) + '-' + String(d.getDate() + 100).slice(1); };
    const plan = (label, t, dates, origin) => ({ id: 'd-' + label, course_label: label, course_key: L.key(label), semester: 'Winter 2026/27', starts: at(-42), weeks: t.map((x, i) => ({ n: i + 1, title: x })), dates: dates, origin: origin, shared_id: 'demo' });
    return [plan('STAT 201', ['Data and distributions', 'Probability rules', 'Random variables', 'Sampling', 'Confidence intervals', 'Hypothesis tests', 'Comparing two groups', 'Correlation', 'Simple regression', 'Multiple regression', 'Model checking', 'Review'], [], 'student'),
      Object.assign(plan('ECON 110', ['Supply and demand', 'Market equilibrium', 'Elasticity', 'Consumer choice', 'Market structures'], [], 'official'), { starts: null, semester: null })];
  }
  window.StudySyllabus = { load: load, card: card, look: look, openBillingSandbox: (plan,confirmed=false) => { if(!AI_BILLING_SANDBOX || !X || X.demo || !['starter','plus'].includes(plan)) return false; openBilling(false,plan,confirmed===true); return true; }, rows: () => D.rows, forget: () => { D.rows = []; F = null; if (dlg?.open) dlg.close(); } };
})();


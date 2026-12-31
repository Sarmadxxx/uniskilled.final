/* Private Uni AI Quiz Me. This does not alter the existing free quiz engine.
 * Student text and answers are session-only; do not capture analytics or save them.
 * URL flag is only presentation. The server independently verifies paid access,
 * review flags and the shared durable reservation before contacting Gemini. */
(function () {
  'use strict';
  const enabled = new URLSearchParams(location.search).get('aiPreview') === '1';
  const MAX = 12000, MIN = 200, counts = [3, 5, 8], levels = ['foundation', 'standard', 'challenging'];
  let demo = false, dlg = null, state = null;
  const $ = sel => dlg?.querySelector(sel);
  const entry = api => {
    demo = !!api.demo;
    return enabled ? '<section class="aiq-entry"><div><h2>AI Quiz Me</h2><p>Generate practice questions from your lecture materials. Paid Uni AI · Private preview. Your regular Quiz me stays free.</p></div><button class="aiq-primary" type="button" data-aiq-open>Open AI Quiz Me</button></section>' : '';
  };
  const button = (label, action) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'aiq-primary'; b.textContent = label;
    b.addEventListener('click', action); return b;
  };
  const note = (text, tag = 'p') => { const el = document.createElement(tag); el.textContent = text; return el; };
  const message = text => { if ($('#aiqMessage')) $('#aiqMessage').textContent = text; };
  const sample = [
    {question:'What is opportunity cost?',options:['A fixed production cost','The value of the next best alternative forgone','A tax on goods','The total price of all alternatives'],answerIndex:1,explanation:'Choosing one alternative means giving up the next best one.',evidence:'Opportunity cost is the value of the next best alternative forgone.'},
    {question:'What happens to demand when price rises, other things equal?',options:['Quantity demanded tends to fall','Quantity demanded always doubles','Demand becomes unlimited','Price has no effect'],answerIndex:0,explanation:'The law of demand describes an inverse relation between price and quantity demanded.',evidence:'Other things equal, quantity demanded falls as price rises.'},
    {question:'Which variable does price elasticity of demand measure?',options:['Total revenue only','The cost of labour','The responsiveness of quantity demanded to price','The number of suppliers'],answerIndex:2,explanation:'Price elasticity compares responsiveness of quantity demanded to changes in price.',evidence:'Price elasticity measures the responsiveness of quantity demanded to a change in price.'}
  ];
  function reset() {
    state = null;
    if (dlg) { dlg.remove(); dlg = null; }
  }
  function ensure() {
    dlg = document.createElement('dialog'); dlg.className = 'aiq-dialog ph-no-capture';
    dlg.setAttribute('aria-labelledby','aiqTitle');
    dlg.innerHTML = '<header class="aiq-head"><div><p>UNI AI · PRIVATE PREVIEW</p><h2 id="aiqTitle">AI Quiz Me</h2></div><button type="button" data-aiq-close aria-label="Close AI Quiz Me">×</button></header><div class="aiq-body" id="aiqBody"></div>';
    document.body.append(dlg);
    $('[data-aiq-close]').addEventListener('click', () => { if (!state?.busy) dlg.close(); });
    dlg.addEventListener('cancel', e => { if (state?.busy) e.preventDefault(); });
    dlg.addEventListener('close', reset, {once:true});
    dlg.showModal();
  }
  async function invoke(body) {
    if (!window._sb?.functions || demo) throw Error('unavailable');
    const res = await window._sb.functions.invoke('ai-syllabus-import',{body});
    if (res.error || !res.data) throw Error('unavailable');
    return res.data;
  }
  const validAccess = d => d?.available === true && d.mode === 'subscription' && Number.isInteger(d.remainingDay) && d.remainingDay >= 0 &&
    Number.isInteger(d.remainingMonth) && d.remainingMonth >= 0 && Number.isInteger(d.creditsRemaining) && d.creditsRemaining >= 0 &&
    Number.isInteger(d.creditsIncluded) && d.creditsIncluded === (d.plan === 'starter' ? 100 : 250) &&
    d.creditsRemaining <= d.creditsIncluded && ['starter','plus'].includes(d.plan);
  const eligible = d => validAccess(d) && d.remainingDay > 0 && d.remainingMonth > 0 && d.creditsRemaining > 0;
  async function open() {
    if (!enabled || dlg) return;
    state = {busy:false, reading:false, source:'', questions:[], i:0, score:0, answered:false, access:null};
    const s = state; ensure();
    const body = $('#aiqBody');
    if (demo) {
      body.append(note('Recorded fictional example. No AI request, credit or subscription is used.'));
      body.append(button('View sample quiz', () => { s.questions = sample; stage(s); }));
      return;
    }
    body.append(note('Checking your subscription and credit balance…'));
    let data;
    try { data = await invoke({action:'quiz_status'}); } catch { data = null; }
    if (state !== s) return;
    body.replaceChildren();
    if (!eligible(data)) {
      if (data?.state === 'subscription_required') {
        body.append(note('AI Quiz Me requires a paid Uni AI subscription. The regular quiz remains free.'));
        const link = document.createElement('a'); link.href = '#/ai'; link.textContent = 'Review Uni AI plans'; link.addEventListener('click', () => dlg.close()); body.append(link);
      } else if (validAccess(data)) {
        body.append(note(balance(data)));
        body.append(note('Your credit or safety limit has been reached. No extra charges. Continue with the regular Quiz me.'));
      } else body.append(note('AI Quiz Me is not enabled for this account yet. Your regular Quiz me is unchanged.'));
      return;
    }
    s.access = data; form(s);
  }
  function balance(d) { return d.creditsRemaining + ' of ' + d.creditsIncluded + ' credits remaining · ' + d.remainingDay + ' attempts available today'; }
  function sync(s) {
    if (state !== s || !$('#aiqGenerate')) return;
    const valid = ($('#aiqSource').value.trim().length >= MIN && $('#aiqSource').value.trim().length <= MAX);
    $('#aiqLength').textContent = $('#aiqSource').value.length + ' / ' + MAX.toLocaleString('en-GB') + ' characters';
    $('#aiqGenerate').disabled = s.busy || s.reading || !eligible(s.access) || !valid || !$('#aiqConsent').checked;
  }
  function form(s) {
    const body = $('#aiqBody');
    body.innerHTML = '<p class="aiq-balance" id="aiqBalance"></p><form id="aiqForm"><label for="aiqFile">Lecture file (PDF, TXT or Markdown)</label><input id="aiqFile" type="file" accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown"><label for="aiqSource">Text to send to Gemini</label><textarea id="aiqSource" rows="7" maxlength="12000" autocomplete="off" spellcheck="false" placeholder="Paste an excerpt or read a file in your browser."></textarea><p class="aiq-small" id="aiqLength"></p><div class="aiq-settings"><label>Questions<select id="aiqCount"><option>3</option><option selected>5</option><option>8</option></select></label><label>Difficulty<select id="aiqDifficulty"><option value="foundation">Foundation</option><option value="standard" selected>Standard</option><option value="challenging">Challenging</option></select></label></div><p class="aiq-small">One credit for a completed quiz. Failed generations release the credit after settlement; technical attempts still count. Only the displayed text goes to Gemini. Remove personal and confidential details first.</p><label class="aiq-consent"><input type="checkbox" id="aiqConsent"> I agree to send the displayed text to Gemini for this quiz.</label><button class="aiq-primary" id="aiqGenerate" type="submit" disabled>Generate quiz · 1 credit</button><p class="aiq-small" id="aiqMessage" role="status" aria-live="polite"></p></form>';
    $('#aiqBalance').textContent = balance(s.access);
    $('#aiqSource').addEventListener('input', () => { $('#aiqConsent').checked = false; sync(s); });
    $('#aiqConsent').addEventListener('change', () => sync(s));
    $('#aiqFile').addEventListener('change', async e => {
      const file = e.target.files?.[0]; if (!file || s.busy || s.reading) return;
      s.reading = true; $('#aiqConsent').checked = false; $('#aiqSource').disabled = true; e.target.disabled = true; sync(s); message('Reading on this device…');
      try {
        if (!window.StudySafeAIFile) throw Error('file');
        const text = await window.StudySafeAIFile.read(file);
        if (state !== s) return;
        if (!text || text.trim().length < MIN) throw Error('file');
        $('#aiqSource').value = text.slice(0,MAX);
        message(text.length > MAX ? 'Only the first 12,000 characters are shown. Review or replace this excerpt before sending.' : 'File read locally. Review the text before sending.');
      } catch { if (state === s) message('File blocked or unreadable. Use a plain text-based PDF (up to 5 MB / 30 pages), UTF-8 text (up to 256 KB), or paste a 200–12,000 character excerpt. Protected or complex PDFs are not supported.'); }
      finally { if (state === s) { s.reading = false; e.target.value = ''; e.target.disabled = false; $('#aiqSource').disabled = false; sync(s); } }
    });
    $('#aiqForm').addEventListener('submit', e => { e.preventDefault(); generate(s); });
    sync(s);
  }
  function validateResult(qs, count) {
    return Array.isArray(qs) && qs.length === count && qs.every(q => q && typeof q.question === 'string' &&
      Array.isArray(q.options) && q.options.length === 4 && q.options.every(v => typeof v === 'string') &&
      Number.isInteger(q.answerIndex) && q.answerIndex >= 0 && q.answerIndex <= 3 &&
      typeof q.explanation === 'string' && typeof q.evidence === 'string');
  }
  async function generate(s) {
    if (state !== s || demo || s.busy || s.reading || !eligible(s.access) || !$('#aiqConsent').checked) return;
    const text = $('#aiqSource').value.trim(), count = Number($('#aiqCount').value), difficulty = $('#aiqDifficulty').value;
    if (text.length < MIN || text.length > MAX || !counts.includes(count) || !levels.includes(difficulty)) return;
    s.busy = true; sync(s); $('[data-aiq-close]').disabled = true;
    $('#aiqForm').querySelectorAll('input, textarea, select').forEach(el => {el.disabled = true;});
    message('Generating your practice questions… Please keep this window open.');
    try {
      const result = await invoke({action:'quiz',requestId:crypto.randomUUID(),consent:true,text,count,difficulty});
      if (state !== s) return;
      if (result.mode !== 'subscription' || result.reviewRequired !== true || !validateResult(result.questions,count)) throw Error('unavailable');
      s.questions = result.questions;
      let refreshed; try { refreshed = await invoke({action:'quiz_status'}); } catch { refreshed = null; }
      if (state !== s) return;
      s.access = validAccess(refreshed) ? refreshed : null;
      stage(s);
    } catch {
      if (state !== s) return;
      s.access = null;
      $('#aiqConsent').checked = false;
      message('The quiz could not finish. No automatic retry. Close and reopen to check your current allowance before another attempt.');
    } finally {
      if (state === s) {
        s.busy = false; $('[data-aiq-close]').disabled = false;
        $('#aiqForm')?.querySelectorAll('input,textarea,select').forEach(el => {el.disabled = false;}); sync(s);
      }
    }
  }
  function stage(s) {
    const body = $('#aiqBody'); body.replaceChildren();
    if (!demo) body.append(note(s.access ? balance(s.access) : 'Open again to refresh your credit balance.'));
    body.append(note(demo ? 'Recorded example • no credits used' : 'AI-generated practice. Check answers against your lecture material.'));
    if (s.i >= s.questions.length) {
      const h = note(s.score + ' / ' + s.questions.length + ' correct','h3'); body.append(h);
      body.append(note('Review the source explanations before starting another quiz. This practice is not an official grade.'));
      body.append(button('Review this quiz again (no extra credit)', () => {s.i=0;s.score=0;s.answered=false;stage(s);}));
      body.append(button('Finish', () => dlg.close())); return;
    }
    const q=s.questions[s.i]; body.append(note('Question ' + (s.i+1) + ' of ' + s.questions.length));
    const h=note(q.question,'h3');h.tabIndex=-1;body.append(h);
    const options=document.createElement('div'); options.className='aiq-options'; body.append(options);
    q.options.forEach((v,i) => {
      const b=button(v, () => {
        if (s.answered || state !== s) return; s.answered=true;
        const correct=i===q.answerIndex; if(correct)s.score++;
        Array.from(options.children).forEach((el,k)=>{el.disabled=true; if(k===q.answerIndex)el.classList.add('aiq-correct'); else if(k===i)el.classList.add('aiq-wrong');});
        const feedback=document.createElement('div'); feedback.className='aiq-feedback'; feedback.setAttribute('role','status');
        feedback.append(note(correct?'Correct':'Not quite','h4'),note(q.explanation),note('From your material:'),note(q.evidence,'blockquote')); body.append(feedback);
        const next=button(s.i===s.questions.length-1?'View result':'Next question',()=>{s.i++;s.answered=false;stage(s);});body.append(next);next.focus();
      }); b.className='aiq-option';options.append(b);
    });h.focus();
  }
  if(enabled)document.addEventListener('click',e=>{if(e.target.closest('[data-aiq-open]'))open();});
  window.StudyAIQuiz={enabled,entry};
})();

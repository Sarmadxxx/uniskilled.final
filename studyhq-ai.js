/* Uni AI: the plans page (#/ai), opened from Campus AI. Private: it exists only with ?aiPreview=1.
 * Payments stay switched off. Only an authorised, explicitly configured Stripe sandbox (?aiBillingSandbox=1)
 * can start a test checkout, on Stripe's own page. No card details are ever collected here.
 * The credit rules on the page repeat docs/ai-syllabus-private-preview.md and docs/ai-subscription-proposed.sql:
 * change them there first. Styles: studyhq-ai.css. */
(function () {
  'use strict';
  const params = new URLSearchParams(location.search);
  const enabled = params.get('aiPreview') === '1';
  const sandbox = enabled && params.get('aiBillingSandbox') === '1';
  const plans = Object.freeze({
    starter: { name: 'Starter', price: 5, credits: 100, note: 'For a lighter term' },
    plus: { name: 'Plus', price: 10, credits: 250, note: 'For a full course load' }
  });
  const PATHS = {
    file: '<path d="M13.5 3H6v18h13V8.5zM13 3v6h6M9 13.5h6M9 17h4"/>',
    quiz: '<path d="M9 4h6v3H9zM7 5.5H5V21h14V5.5h-2M8.5 13.5l2.200 2.200 4.5-4.700"/>',
    plan: '<path d="M4 6h16v14H4zM4 10.5h16M8.5 3.5V7M15.5 3.5V7"/>',
    lock: '<path d="M6 10.5h12V20H6zM8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>'
  };
  const icon = (name, size) => '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + PATHS[name] + '</svg>';
  const money = p => '€' + p.price.toFixed(2);
  // A monthly plan renews on the same day next month, or on that month's last day if it is shorter.
  function nextPayment(from) {
    const d = new Date(from.getFullYear(), from.getMonth() + 1, 1), last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(from.getDate(), last));
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
  }
  let demo = true, chosen = 'plus', dialog;

  const option = id => {
    const p = plans[id];
    return '<label class="aip-plan"><input type="radio" name="aipPlan" value="' + id + '"' + (chosen === id ? ' checked' : '') + '><span class="aip-name"><b>' + p.name + '</b><small>' + p.note + '</small></span>' +
      '<span class="aip-credits"><b>' + p.credits + '</b><span>AI credits a month</span></span><span class="aip-price"><b>€' + p.price + '</b><small>per month</small></span></label>';
  };
  const row = (a, b, c, key) => '<tr' + (key ? ' class="key"' : '') + '><th scope="row">' + a + '</th><td>' + b + '</td><td>' + c + '</td></tr>';
  const cost = (what, price) => '<div><dt>' + what + '</dt><dd>' + price + '</dd></div>';
  const summary = () => {
    const p = plans[chosen];
    return '<h2>Your subscription</h2><dl class="aip-sum"><div><dt>Uni AI ' + p.name + '</dt><dd>' + p.credits + ' credits</dd></div><div><dt>Automatic extra charges</dt><dd>None</dd></div>' +
      '<div><dt>Next payment</dt><dd>' + nextPayment(new Date()) + ', €' + p.price + '</dd></div><div class="aip-total"><dt>Due today</dt><dd>' + money(p) + '</dd></div></dl>';
  };
  const pay = () => '<button type="button" class="aip-pay" data-aip-pay>' + icon('lock', 20) + '<span class="aip-w">Continue to secure checkout</span><span class="aip-n">Continue with ' + plans[chosen].name + ', €' + plans[chosen].price + ' a month</span></button>';

  function view(api) {
    if (!enabled) return '';
    demo = !!api.demo;
    return '<div class="aip"><div class="aip-scene" aria-hidden="true"><div class="aip-arch"></div><div class="aip-uni"></div></div>' +
      '<header class="aip-hero"><h2>A study aide for the whole term.</h2><p>Uni reads your course outline and lays out the weeks, the exams and the deadlines. You choose a fixed monthly allowance.</p></header>' +
      '<div class="aip-sheet"><div class="aip-plans"><h2 id="aipChoose">Choose your monthly allowance</h2><div role="radiogroup" aria-labelledby="aipChoose">' + option('starter') + option('plus') + '</div></div>' +
      '<aside class="aip-slip" aria-label="Your subscription"><div id="aipSum" aria-live="polite">' + summary() + '</div>' +
        '<div class="aip-bar">' + pay() + '</div><p>You pay on Stripe’s checkout page. Use a card, or Apple Pay if your device supports it.</p>' +
        '<ul class="aip-ways" aria-label="Ways to pay"><li>Card</li><li>Apple Pay</li></ul>' +
        '<p class="aip-off"><b>Private preview.</b> Payments are switched off.</p>' +
        '<p class="aip-fine">Renews monthly until you cancel. If you cancel, you keep your credits until the paid month ends. The rest of Study Campus stays free.</p></aside>' +
      '<section class="aip-does"><h2>What Uni can do for you</h2>' +
        '<div class="aip-main"><div><h3>' + icon('file', 26) + 'AI Syllabus Import</h3><p>Give Uni the course outline your lecturer sent. It finds the weekly topics, exam dates, deadlines and grade weights.</p><p>Know in the first week that the project counts for 40%, and see every date before you save it.</p></div>' +
        '<div class="aip-ex"><table><caption><b>Example result</b><span>Check it, then save</span></caption><tbody>' + row('Week 1', 'Algorithms', '1 Feb') + row('Week 2', 'Data structures', '8 Feb') + row('Week 3', 'Recursion', '15 Feb') + row('Exam', 'Midterm, 30%', '1 Mar', 1) + row('Due', 'Project, 40%', '15 Mar', 1) + '</tbody></table></div></div>' +
        '<div class="aip-later"><div><h3>' + icon('quiz', 26) + 'AI Quiz Me</h3><p>Turn Tuesday’s lecture PDF into practice questions, and find out which topics to reread before the midterm.</p><b>Opening later</b></div>' +
        '<div><h3>' + icon('plan', 26) + 'AI Study Planner</h3><p>Two exams and an essay in the same fortnight? Get the work spread over the weeks before, with reminders.</p><b>Opening later</b></div></div></section>' +
      '<section class="aip-uses"><h2>What uses a credit</h2><dl>' + cost('A finished syllabus import', '1 credit') + cost('An import that fails', '0, your credit comes back') +
        cost('Library, Planner, the current Quiz me, reading a file without AI', 'Free') + cost('AI Quiz Me and AI Study Planner', 'Shown here before they open') + '</dl>' +
        '<p>You can run up to 20 import attempts a day, each up to 12,000 characters. At zero credits, Uni AI pauses until your next paid month. Unused credits reset at renewal.</p>' +
        '<a href="#/companion">Back to Campus AI</a></section></div></div>';
  }
  // One line on Campus AI that leads here; nothing at all outside the private preview.
  const entry = () => enabled ? '<p class="aip-entry"><b>Uni AI</b> <span>AI Syllabus Import, from €5 a month.</span> <a href="#/ai">See the plans</a></p>' : '';

  function say(title, text) {
    if (!dialog) {
      dialog = document.createElement('dialog'); dialog.className = 'aip-dialog'; dialog.setAttribute('aria-labelledby', 'aipDlgH'); document.body.append(dialog);
      dialog.addEventListener('click', e => { if (e.target === dialog || e.target.closest('[data-aip-close]')) dialog.close(); });
    }
    dialog.innerHTML = '<h2 id="aipDlgH">' + title + '</h2><p>' + text + '</p><button type="button" class="aip-pay" data-aip-close>Back to the plans</button>';
    if (!dialog.open) dialog.showModal();
  }
  if (enabled) {
    document.addEventListener('change', e => {
      if (e.target.name !== 'aipPlan' || !Object.hasOwn(plans, e.target.value)) return;
      chosen = e.target.value;
      const sum = document.getElementById('aipSum'), bar = document.querySelector('.aip-bar');
      if (sum) sum.innerHTML = summary(); if (bar) bar.innerHTML = pay();
    });
    document.addEventListener('click', e => {
      if (!e.target.closest('[data-aip-pay]')) return;
      const open = sandbox && !demo && window.StudySyllabus && window.StudySyllabus.openBillingSandbox;
      if (open && open(chosen, true) !== false) return;
      const p = plans[chosen];
      say('Payments are switched off', 'This is a private preview, so nothing is charged. Once payments open, this button goes to Stripe’s checkout page for ' + p.name + ': ' + money(p) + ' a month, ' + p.credits + ' credits.');
    });
  }
  window.StudyAIHub = { enabled, view, entry, nextPayment };
})();

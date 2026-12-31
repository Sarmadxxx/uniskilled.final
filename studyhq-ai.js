/* Paid AI entry point. Private preview only: no activation or provider call from this page.
 * The existing Study Assistant and all non-AI Study Campus tools remain unchanged. */
(function () {
  'use strict';
  const params = new URLSearchParams(location.search);
  const enabled = params.get('aiPreview') === '1';
  const sandbox = enabled && params.get('aiBillingSandbox') === '1';
  const plans = Object.freeze({starter:{name:'Starter',price:5,credits:100},plus:{name:'Plus',price:10,credits:250}});
  const icons = {
    spark:'<path d="M12 2.5 14.5 9.5 21.5 12 14.5 14.5 12 21.5 9.5 14.5 2.5 12 9.5 9.5z"/><path d="M20 2v4m-2-2h4"/>',
    file:'<path d="M13.5 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9.5z"/><path d="M13 3v7h7M8 14h8m-8 3h6"/>',
    quiz:'<path d="M9 4h6a2 2 0 0 1 2 2v1h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h2V6a2 2 0 0 1 2-2z"/><path d="M8 13l2 2 5-5M8 18h8"/>',
    calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7.5 3v4m9-4v4M3 11h18m-13 4h2m4 0h2m-8 3h2"/>',
    check:'<path d="m5 12 4 4L19 6"/>',
    lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
    arrow:'<path d="M5 12h14m-6-6 6 6-6 6"/>'
  };
  const icon = (name,size=22) => '<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[name]+'</svg>';
  const escape = s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  function feature(i,title,desc,status,link){
    return '<article class="aihub-feature"><div class="aihub-feature-icon">'+icon(i)+'</div><div><h3>'+title+'</h3><p>'+desc+'</p><span class="aihub-state'+(link?' next':'')+'">'+status+'</span></div></article>';
  }
  function plan(id){
    const p=plans[id];
    return '<article class="aihub-plan'+(id==='plus'?' aihub-plus':'')+'"><div class="aihub-plan-head"><h3>'+p.name+'</h3>'+(id==='plus'?'<span>More credits</span>':'')+'</div><p class="aihub-price">€'+p.price+'<small> / month</small></p><p class="aihub-allowance"><b>'+p.credits+' AI credits</b> per paid month</p><ul><li>'+icon('check',16)+' AI syllabus import at launch</li><li>'+icon('check',16)+' Fixed monthly allowance</li><li>'+icon('check',16)+' No automatic extra charges</li></ul><button class="aihub-button'+(id==='plus'?'':' aihub-outline')+'" type="button" data-aihub-plan="'+id+'">Review '+p.name+' '+icon('arrow',17)+'</button></article>';
  }
  let demo=true;
  function view(api){
    if(!enabled)return '';
    demo=!!api.demo;
    return '<section class="aihub" aria-label="UniSkilled AI subscription">'+
      '<div class="aihub-hero"><div class="aihub-hero-copy"><div class="aihub-kicker">'+icon('spark',18)+' UniSkilled AI</div><h2>Study smarter.<br>Stay in control.</h2><p>Turn your course syllabus into a structured study plan. One subscription, clear limits, no surprise charges.</p><button class="aihub-button aihub-hero-button" type="button" data-aihub-scroll>Explore plans '+icon('arrow',18)+'</button><small>From €5/month · No free trial</small></div><div class="aihub-illustration" aria-hidden="true"><div class="aihub-orbit orbit-1"></div><div class="aihub-orbit orbit-2"></div><div class="aihub-doc"><div class="aihub-doc-top">'+icon('file',24)+'<span>Syllabus</span><i></i></div><div class="aihub-doc-line"></div><div class="aihub-doc-line short"></div><div class="aihub-doc-row">'+icon('check',17)+' Weekly topics</div><div class="aihub-doc-row">'+icon('check',17)+' Exam dates</div><div class="aihub-doc-row">'+icon('check',17)+' Deadlines</div></div><div class="aihub-orb">'+icon('spark',34)+'</div></div></div>'+
      '<div class="aihub-notice" role="status">'+icon('lock',17)+' <span><b>Private preview.</b> Paid AI is not active yet. No purchases or credits are granted from this screen.</span></div>'+
      '<section class="aihub-section"><div class="aihub-section-head"><h2>What AI will do for you</h2></div><div class="aihub-features">'+
      feature('file','AI syllabus import','Extract weekly topics, exams and deadlines. Review before saving.','First release',true)+
      feature('quiz','AI quiz generator','Create practice questions from your course materials.','Planned',false)+
      feature('calendar','AI academic planner','Turn academic tasks into a personalized schedule.','Planned',false)+'</div></section>'+
      '<section class="aihub-section" id="aihub-plans" tabindex="-1"><div class="aihub-section-head"><h2>Choose your monthly plan</h2><p>One credit per completed syllabus draft. Up to 20 technical attempts per day. Unused credits reset at renewal.</p></div><div class="aihub-plans">'+plan('starter')+plan('plus')+'</div><p class="aihub-terms">'+icon('lock',16)+' Monthly renewal until canceled. AI stops at your limit — no automatic overages. Regular Study Campus remains free.</p></section>'+
      '<div class="aihub-footer">Looking for your existing notes assistant? <a href="#/companion">Open Study assistant '+icon('arrow',15)+'</a></div></section>';
  }
  let dialog;
  function review(id){
    if(!enabled||!Object.hasOwn(plans,id))return;
    const p=plans[id];
    if(!dialog){dialog=document.createElement('dialog');dialog.className='aihub-dialog';dialog.setAttribute('aria-labelledby','aihub-dialog-title');document.body.append(dialog);dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});}
    dialog.innerHTML='<button type="button" data-aihub-close aria-label="Close plan review" class="aihub-x">×</button><div class="aihub-modal-icon">'+icon('spark',24)+'</div><h2 id="aihub-dialog-title">'+escape(p.name)+' subscription</h2><p class="aihub-modal-price">€'+p.price+' <small>/ month</small></p><p><b>'+p.credits+' credits</b> per paid month, renewed monthly until canceled. No trial or automatic overages.</p><div class="aihub-modal-note">'+icon('lock',18)+'<span>This is a private design preview. No payment will be taken. Checkout is not enabled for real students.</span></div>'+
      (sandbox&&!demo&&window.StudySyllabus?.openBillingSandbox?'<button type="button" class="aihub-button" data-aihub-test="'+id+'">Open Stripe test checkout '+icon('arrow',17)+'</button>':'')+'<button type="button" class="aihub-button aihub-outline" data-aihub-close>Back to plans</button>';
    dialog.showModal();
  }
  document.addEventListener('click',e=>{
    if(!enabled)return;
    const b=e.target.closest('[data-aihub-scroll],[data-aihub-plan],[data-aihub-close],[data-aihub-test]');
    if(!b)return;
    if(b.hasAttribute('data-aihub-scroll')){const target=document.getElementById('aihub-plans');if(target){target.focus({preventScroll:true});target.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});}}
    else if(b.hasAttribute('data-aihub-plan'))review(b.dataset.aihubPlan);
    else if(b.hasAttribute('data-aihub-close'))dialog?.close();
    else if(b.hasAttribute('data-aihub-test')&&sandbox&&!demo){dialog?.close();window.StudySyllabus?.openBillingSandbox(b.dataset.aihubTest);}
  });
  window.StudyAIHub={enabled,view};
})();

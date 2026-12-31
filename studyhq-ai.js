/* Paid AI entry point. Production payment and generation stay disabled.
 * Only an authorized, explicitly configured Stripe sandbox can start test checkout. */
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
    arrow:'<path d="M5 12h14m-6-6 6 6-6 6"/>',
    shield:'<path d="M12 3 21 7v5c0 5-5 8-9 10-4-2-9-5-9-10V7z"/><path d="m8 12 3 3 5-6"/>',
    card:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18m-14 5h4"/>',
    circle:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'
  };
  const icon = (name,size=22) => '<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[name]+'</svg>';
  const mascot=()=>window.StudyUni?.avatar?.()||'';
  const price=p=>'€'+p.price.toFixed(2);
  function feature(i,title,desc,status,ready){
    return '<article class="aihub-feature'+(ready?' aihub-feature-live':'')+'"><div class="aihub-feature-icon">'+icon(i,24)+'</div><div class="aihub-feature-copy"><span class="aihub-state'+(ready?' next':'')+'">'+status+'</span><h3>'+title+'</h3><p>'+desc+'</p></div></article>';
  }
  function plan(id){
    const p=plans[id];
    return '<article class="aihub-plan'+(id==='plus'?' aihub-plus':'')+'"><div class="aihub-plan-head"><div><h3>'+p.name+'</h3><p>'+(id==='plus'?'For intensive study weeks':'For everyday coursework')+'</p></div>'+(id==='plus'?'<span class="aihub-value">2.5× credits</span>':'')+'</div><div class="aihub-price-row"><p class="aihub-price">€'+p.price+'<small> / month</small></p><div class="aihub-credit-chip">'+icon('spark',17)+' <b>'+p.credits+' AI credits</b></div></div><div class="aihub-credit-meter" aria-hidden="true"><i style="width:'+(id==='plus'?'100%':'40%')+'"></i></div><ul><li>'+icon('check',16)+' AI syllabus import at launch</li><li>'+icon('check',16)+' Fixed allowance each billing month</li><li>'+icon('check',16)+' No automatic extra charges</li></ul><button class="aihub-button'+(id==='plus'?'':' aihub-outline')+'" type="button" data-aihub-plan="'+id+'">Review '+p.name+' '+icon('arrow',18)+'</button></article>';
  }
  let demo=true, dialog;
  function view(api){
    if(!enabled)return '';
    demo=!!api.demo;
    return '<section class="aihub" aria-label="UniSkilled AI subscription">'+
      '<div class="aihub-hero"><div class="aihub-hero-copy"><div class="aihub-kicker">'+icon('spark',17)+' UniSkilled AI</div><h2>Your semester.<br><em>In focus.</em></h2><p>Meet Uni. Turn a complex syllabus into organized weekly topics, exams and deadlines — reviewed by you, ready for your course.</p><button class="aihub-button aihub-hero-button" type="button" data-aihub-scroll>Explore plans '+icon('arrow',19)+'</button><div class="aihub-hero-fine"><span>From €5/month</span><i></i><span>No free trial</span></div></div><div class="aihub-universe" aria-hidden="true"><div class="aihub-grid"></div><div class="aihub-ring ring-one"></div><div class="aihub-ring ring-two"></div><div class="aihub-ring ring-three"></div><div class="aihub-glow"></div><div class="aihub-mascot">'+mascot()+'</div><div class="aihub-float-card"><div class="aihub-example-title"><span class="aihub-icon-tile">'+icon('file',19)+'</span><div><b>Syllabus import</b><small>Example result</small></div></div><div class="aihub-example-rule"></div><div class="aihub-example-row"><span>'+icon('check',14)+' Topics extracted</span><b>12 weeks</b></div><div class="aihub-example-row"><span>'+icon('check',14)+' Important dates</span><b>3 found</b></div><div class="aihub-example-review">'+icon('lock',13)+' Review before saving</div></div><span class="aihub-uni-label">UNI <i></i> Study companion</span></div></div>'+
      '<div class="aihub-notice" role="status">'+icon('lock',17)+' <span><b>Private preview.</b> Paid AI is not active yet. No purchases or credits are granted from this screen.</span></div>'+
      '<section class="aihub-section"><div class="aihub-section-head"><h2>Built for your academic journey</h2></div><div class="aihub-features">'+
      feature('file','AI syllabus import','Extract weekly topics, exams and deadlines. You decide what to save.','First release',true)+
      feature('quiz','AI quiz generator','Practice questions from your lecture notes and course materials.','Planned',false)+
      feature('calendar','AI academic planner','Turn academic tasks into a personalized schedule.','Planned',false)+'</div></section>'+
      '<section class="aihub-section" id="aihub-plans" tabindex="-1"><div class="aihub-section-head aihub-plan-heading"><div><h2>Choose your monthly plan</h2><p>One credit per completed syllabus draft. Up to 20 technical attempts per day.</p></div><span class="aihub-plan-interval">Monthly billing</span></div><div class="aihub-plans">'+plan('starter')+plan('plus')+'</div><div class="aihub-trust"><div>'+icon('shield',19)+' <span><b>Stay in control</b><small>AI stops at your limit.</small></span></div><div>'+icon('circle',19)+' <span><b>Monthly renewal</b><small>Unused credits reset.</small></span></div><div>'+icon('card',19)+' <span><b>Secure checkout</b><small>Card or eligible Apple Pay.</small></span></div></div><p class="aihub-terms">Renews monthly until canceled. No trial or automatic overages. Regular Study Campus remains free.</p></section>'+
      '<div class="aihub-footer">Looking for your existing notes assistant? <a href="#/companion">Open Study assistant '+icon('arrow',15)+'</a></div></section>';
  }
  function getDialog(){
    if(!dialog){dialog=document.createElement('dialog');dialog.className='aihub-dialog';dialog.setAttribute('aria-labelledby','aihub-dialog-title');document.body.append(dialog);dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});}
    return dialog;
  }
  function review(id){
    if(!enabled||!Object.hasOwn(plans,id))return;
    const p=plans[id], d=getDialog();
    d.innerHTML='<button type="button" data-aihub-close aria-label="Close plan review" class="aihub-x">×</button><div class="aihub-review-top"><div class="aihub-modal-icon">'+icon('spark',24)+'</div><div><span class="aihub-review-eyebrow">Review your subscription</span><h2 id="aihub-dialog-title">'+p.name+' subscription</h2></div></div><p class="aihub-review-description">Get '+p.credits+' AI credits each paid month. You control your usage and can cancel renewal.</p><div class="aihub-order"><div><span>'+p.name+' monthly plan</span><b>'+price(p)+'</b></div><div><span>Included AI credits</span><b>'+p.credits+'</b></div><div class="aihub-total"><span>Total today</span><strong>'+price(p)+'</strong></div><div class="aihub-renew">Then '+price(p)+' per month until canceled. Unused credits reset at renewal.</div></div><div class="aihub-paymethods">'+icon('card',19)+' <span>Card or Apple Pay when eligible</span></div><button type="button" class="aihub-button aihub-pay-button" data-aihub-pay="'+id+'">Continue to payment · '+price(p)+' '+icon('arrow',19)+'</button><p class="aihub-modal-note">'+icon('lock',15)+' <span>Private preview. No real payment will be taken. Authorized testers can open Stripe test checkout; test payments never grant live credits.</span></p><button type="button" class="aihub-back" data-aihub-close>Back to plans</button>';
    if(!d.open)d.showModal();
  }
  function checkoutPreview(id){
    const p=plans[id],d=getDialog();
    d.innerHTML='<button type="button" data-aihub-close aria-label="Close payment preview" class="aihub-x">×</button><div class="aihub-review-top"><div class="aihub-modal-icon">'+icon('lock',24)+'</div><div><span class="aihub-review-eyebrow">Payment step</span><h2 id="aihub-dialog-title">Secure checkout preview</h2></div></div><div class="aihub-order"><div><span>'+p.name+' plan</span><b>'+p.credits+' credits / month</b></div><div class="aihub-total"><span>Amount due</span><strong>'+price(p)+'</strong></div><div class="aihub-renew">Recurring monthly. No automatic overages.</div></div><div class="aihub-checkout-demo"><b>Payment is disabled in this preview.</b><p>When activated, this button takes the student to Stripe-hosted checkout. Apple Pay appears on eligible devices; otherwise they can use a card. No card details are collected here.</p></div><button type="button" class="aihub-button aihub-outline" data-aihub-plan="'+id+'">Return to plan review</button><button type="button" class="aihub-back" data-aihub-close>Back to plans</button>';
    if(!d.open)d.showModal();
  }
  document.addEventListener('click',e=>{
    if(!enabled)return;
    const b=e.target.closest('[data-aihub-scroll],[data-aihub-plan],[data-aihub-close],[data-aihub-pay]');
    if(!b)return;
    if(b.hasAttribute('data-aihub-scroll')){const target=document.getElementById('aihub-plans');if(target){target.focus({preventScroll:true});target.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});}}
    else if(b.hasAttribute('data-aihub-plan'))review(b.dataset.aihubPlan);
    else if(b.hasAttribute('data-aihub-close'))dialog?.close();
    else if(b.hasAttribute('data-aihub-pay')&&Object.hasOwn(plans,b.dataset.aihubPay)){
      const id=b.dataset.aihubPay;
      if(sandbox&&!demo&&window.StudySyllabus?.openBillingSandbox){
        dialog?.close();if(window.StudySyllabus.openBillingSandbox(id,true)===false)checkoutPreview(id);
      }else checkoutPreview(id);
    }
  });
  window.StudyAIHub={enabled,view};
})();

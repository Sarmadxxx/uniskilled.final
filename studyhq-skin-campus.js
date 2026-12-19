/* Study Campus design C — Campus (the 2026/27 redesign).
 * A white side menu grouped Study / Tutoring / Courses that is always open on load and can be shrunk to icons
 * or hidden; a top bar; Home led by the living brain with My courses right under it; a phone tab bar; and a
 * dark mode in the brain's navy. Layout only: all data and actions come from studyhq.js, exactly as with the
 * Study Garden skin, whose screens are reused for every page this skin does not redraw yet.
 * The default design since 12 Dec 2026; ?design=garden switches a device back to Study Garden. */
(function () {
  'use strict';
  var G = (window.StudyHQSkins || {}).garden;
  if (!G) return;

  // Opened from the tutor dashboard in this tab: offer the way back
  function fromTutorDash() { try { return sessionStorage.getItem('usk_home') === 'tutor'; } catch (e) { return false; } }

  var css = G.css.split('body[data-concept="garden"]').join('body[data-concept="campus"]') + `
body[data-concept="campus"]{background:#F5F6F3}
.cp{--cp-ink:#1A3763;--cp-tx:#22324F;--cp-mu:#5B6B85;--cp-ln:#E3E8F0;--cp-act:#0B6FAF;--cp-sky:#28A9E0;--cp-card:#fff;--cp-page:#F5F6F3;--cp-side:#fff;--cp-soft:#F3F6FA;
  display:flex;min-height:100vh;background:var(--cp-page);color:var(--cp-tx);font-family:Manrope,system-ui,sans-serif}
.cp *{box-sizing:border-box;min-width:0}
.cp a{color:inherit}
.cp-side{position:sticky;top:var(--cp-navh,64px);height:calc(100vh - var(--cp-navh,64px));flex:none;width:248px;display:flex;flex-direction:column;padding:14px 10px;background:var(--cp-side);border-right:1px solid #E7EAEE;transition:width .25s ease;z-index:30}
.cp-brand{display:flex;align-items:center;gap:10px;height:42px;padding:0 6px;margin-bottom:6px}
.cp-logo{flex:none;width:34px;height:34px;border-radius:50%;background:radial-gradient(circle at 50% 40%,#1B4F8A,#0B1730 70%);display:grid;place-items:center;color:#9BE3FF}
.cp-brand b{display:block;font-size:15.5px;color:var(--cp-ink);white-space:nowrap}.cp-brand small{display:block;font-size:11px;color:var(--cp-mu);font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cp-ib{margin-left:auto;flex:none;width:30px;height:30px;border-radius:8px;border:1px solid var(--cp-ln);background:var(--cp-card);color:var(--cp-mu);display:grid;place-items:center;cursor:pointer}
.cp-scroll{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;scrollbar-width:thin;margin:0 -4px;padding:0 4px}
.cp-side h4{margin:14px 11px 4px;font-size:11px;font-weight:800;letter-spacing:.09em;text-transform:uppercase;color:#8A94A6;white-space:nowrap}
.cp-nav{display:flex;flex-direction:column;gap:2px}
.cp-nav a,.cp-nav button{display:flex;align-items:center;gap:12px;min-height:38px;padding:0 11px;border:0;border-radius:10px;background:none;color:#3C4B63;font:600 14px Manrope,system-ui,sans-serif;text-decoration:none;white-space:nowrap;cursor:pointer;text-align:left}
.cp-nav a:hover,.cp-nav button:hover{background:#F3F6FA}
.cp-nav a[aria-current="page"]{background:#EAF3FA;color:var(--cp-act)}
.cp-nav svg{flex:none}
.cp-n{margin-left:auto;font-size:11px;font-weight:800;padding:1px 7px;border-radius:999px;background:#E6F2FA;color:var(--cp-act)}
.cp-n.warn{background:#FDE7E4;color:#B42318}
.cp-dot{flex:none;width:9px;height:9px;border-radius:3px;margin:0 3px}
.cp-foot{margin-top:8px;padding-top:8px;border-top:1px solid #EEF1F5}
.cp.mini .cp-side{width:72px}
.cp.mini .cp-lbl,.cp.mini .cp-side h4,.cp.mini .cp-n,.cp.mini .cp-brand div{display:none}
.cp.mini .cp-brand{flex-direction:column;height:auto;gap:8px}.cp.mini .cp-ib{margin:0}
.cp.mini .cp-nav a,.cp.mini .cp-nav button{justify-content:center;padding:0}
.cp.hide .cp-side{display:none}
.cp-main{flex:1;min-width:0;display:flex;flex-direction:column}
.cp-top{position:relative;z-index:20;display:flex;align-items:center;gap:12px;height:64px;padding:0 24px;background:color-mix(in srgb,var(--cp-page) 88%,transparent);backdrop-filter:blur(10px)}
.cp-top h1{margin:0;font-size:18px;font-weight:800;color:var(--cp-ink);letter-spacing:-.01em;white-space:nowrap}
.cp-sp{flex:1}
.cp-btn{display:inline-flex;align-items:center;gap:7px;height:38px;padding:0 14px;border-radius:10px;border:1px solid var(--cp-ln);background:var(--cp-card);color:var(--cp-ink);font:700 13.5px Manrope,system-ui,sans-serif;text-decoration:none;cursor:pointer;white-space:nowrap}
.cp-btn.pri{background:var(--cp-act);border-color:var(--cp-act);color:#fff}
.cp-sq{width:38px;padding:0;justify-content:center}
.cp .cp-av{flex:none;width:36px;height:36px;border-radius:50%;background:var(--cp-ink);color:#fff;display:grid;place-items:center;font-size:12.5px;font-weight:800;text-decoration:none}
.cp-body{flex:1;padding:0 24px 40px;max-width:1440px;width:100%}
.cp-body .gd{background:transparent}
.cp-tabbar{display:none}
.cp-scrim{display:none}

/* course universe */
.cp-uni{position:relative;height:clamp(420px,58vh,600px);border-radius:26px;overflow:hidden;background:radial-gradient(120% 100% at 50% 50%,#0d1b38 0%,#070e1f 60%,#04080f 100%);color:#E7EEF8;margin-top:6px}
.cp-uni canvas{position:absolute;inset:0;width:100%;height:100%;cursor:grab}
.cp-uni-lbl{position:absolute;transform:translate(-50%,-150%);display:none;background:rgba(7,14,31,.62);backdrop-filter:blur(6px);color:#fff!important;border-radius:10px;padding:5px 10px;text-decoration:none;white-space:nowrap;z-index:2}
.cp-uni-lbl b{display:block;font-size:12.5px}.cp-uni-lbl small{display:block;font-size:11px;color:#9FB3CF;max-width:260px;overflow:hidden;text-overflow:ellipsis}
.cp-uni-lbl:focus-visible{outline:2px solid #9BE3FF}
.cp-uni-help{position:absolute;left:16px;bottom:12px;margin:0;font-size:11.5px;color:#9FB3CF;z-index:2}
.cp-uni-still{position:absolute;inset:0;display:none;place-items:center;color:#9FB3CF;font-size:13px}
.cp-uni.flat{height:120px}.cp-uni.flat .cp-uni-still{display:grid}.cp-uni.flat .cp-uni-help{display:none}
html[data-theme="dark"] .cp-uni{box-shadow:0 0 0 1px rgba(155,227,255,.10)}
@media (max-width:760px){.cp-uni{height:360px}.cp-uni-help{display:none}.cp-uni-lbl small{display:none}.cp-uni-lbl{padding:4px 8px}}

/* Quiz me */
.cp-qhero{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(0,1fr);gap:24px;padding:28px;border-radius:26px;color:#fff;background:radial-gradient(120% 140% at 0% 0%,#1B4F8A 0%,#10264B 45%,#0B1730 100%);margin-top:4px}
.cp-k{font-size:11.5px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:#9BE3FF}
.cp-qhero h2{margin:6px 0;font-size:30px;letter-spacing:-.02em;line-height:1.1;color:#fff}.cp-qhero h2 b{font-size:50px;color:#9BE3FF}
.cp-qhero p{margin:0 0 16px;color:#C9D8EA}
.cp-big{height:48px;padding:0 22px;font-size:15px;border-radius:13px}
.cp-btn kbd,.cp-grade kbd{font:700 11px Manrope,sans-serif;padding:1px 6px;border-radius:5px;background:rgba(255,255,255,.2)}
.cp-qh-r{display:flex;flex-direction:column;gap:16px;justify-content:center}
.cp-wk{display:flex;justify-content:space-between;gap:6px}
.cp-wk span{display:flex;flex-direction:column;align-items:center;gap:5px;font-size:11px;font-weight:700;color:#A9C8E0}
.cp-wk i{width:28px;height:28px;border-radius:50%;border:2px dashed rgba(255,255,255,.25)}
.cp-wk .on i{border:0;background:linear-gradient(135deg,#9BE3FF,#28A9E0)}.cp-wk .today i{box-shadow:0 0 0 3px rgba(255,184,107,.5)}
.cp-figs{display:flex;gap:18px;flex-wrap:wrap;font-size:12.5px;color:#C9D8EA}.cp-figs b{display:block;font-size:22px;color:#fff}
.cp-mmap{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;margin-top:8px}
.cp-mt{display:flex;flex-direction:column;gap:2px;padding:12px;border-radius:14px;border:1px solid color-mix(in srgb,var(--lc) 30%,transparent);background:color-mix(in srgb,var(--lc) 7%,var(--cp-card))}
.cp-mt .lv{font-size:10.5px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:var(--lc)}.cp-mt b{font-size:13.5px;color:var(--cp-ink)}.cp-mt small{font-size:11px;color:var(--cp-mu)}
.cp-mt .mb{height:5px;border-radius:9px;background:rgba(0,0,0,.07);margin-top:6px;overflow:hidden}.cp-mt .mb i{display:block;height:100%;background:var(--lc)}
.cp-decks{display:flex;flex-direction:column;gap:8px;margin-top:8px}
.cp-deck{display:flex;gap:12px;align-items:center;padding:12px 14px;border-radius:14px;background:var(--cp-soft);border-left:4px solid var(--c)}
.cp-deck>div{flex:1}.cp-deck b{display:flex;align-items:center;gap:4px;font-size:14px;color:var(--cp-ink)}.cp-deck small{display:block;font-size:12px;color:var(--cp-mu)}.cp-deck small.ex{color:#8A5A00;font-weight:700}
.cp-pc{font-size:20px;font-weight:800;color:var(--cp-ink);text-align:right;line-height:1}.cp-pc small{display:block;font-size:11px;font-weight:600;color:var(--cp-mu)}
.cp-qrun{max-width:760px;margin:6px auto 0}
.cp-qtop{display:flex;align-items:center;gap:12px;margin-bottom:14px}
.cp-segs{flex:1;display:flex;gap:4px}.cp-segs i{flex:1;height:8px;border-radius:9px;background:#E3E8F0}.cp-segs i.cur{background:#9BC8E6}.cp-segs i.ok{background:#2F7D32}.cp-segs i.no{background:#D9534F}
.cp-qn{font-size:13px;font-weight:800;color:var(--cp-mu)}
.cp-qcard{background:var(--cp-card);border:1px solid #E7EAEE;border-top:4px solid var(--c);border-radius:24px;padding:26px;box-shadow:0 20px 50px rgba(14,31,61,.06);animation:cpIn .3s ease}
@keyframes cpIn{from{opacity:0;transform:translateY(10px)}}
.cp-qmeta{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:12.5px;color:var(--cp-mu)}.cp-qmeta b{color:var(--cp-ink);margin-right:6px}
.cp-front{margin:14px 0 12px;font-size:22px;line-height:1.4;font-weight:700;color:var(--cp-ink);white-space:pre-wrap}
.cp-back{margin:0 0 6px;padding:14px 16px;border-radius:14px;background:var(--cp-soft);font-size:16px;line-height:1.55;color:var(--cp-tx);white-space:pre-wrap;animation:cpIn .25s ease}
.cp-qacts{display:flex;gap:10px;margin-top:18px;flex-wrap:wrap}
.cp-grade{flex:1;min-width:150px;display:grid;grid-template-columns:1fr auto;align-items:center;text-align:left;gap:2px 8px;padding:14px 16px;border-radius:14px;border:1.5px solid;cursor:pointer;font-family:inherit}
.cp-grade b{font-size:15px}.cp-grade small{grid-column:1;font-size:12px;opacity:.8}.cp-grade kbd{grid-row:1/3;grid-column:2;background:rgba(0,0,0,.06)}
.cp-grade.no{border-color:#F3C5BF;background:#FDEEEC;color:#8A2017}.cp-grade.ok{border-color:#B9DDBB;background:#EEF7EE;color:#1F4D22}
.cp-qdone{display:flex;gap:20px;align-items:center;padding:22px;border-radius:22px;background:var(--cp-card);border:1px solid #E7EAEE;margin:4px 0 16px}
.cp-qdone h2{margin:0 0 4px;font-size:20px;color:var(--cp-ink)}.cp-qdone p{margin:0 0 10px;color:var(--cp-mu)}
.cp-ringn{flex:none;width:86px;height:86px;border-radius:50%;display:grid;place-items:center;background:conic-gradient(#2F7D32 0 var(--p,70%),#E3E8F0 0);font-size:20px;font-weight:800;color:var(--cp-ink)}
.cp-ringn b{display:grid;place-items:center;width:68px;height:68px;border-radius:50%;background:var(--cp-card)}
@media (max-width:760px){.cp-qhero{grid-template-columns:1fr;padding:20px}.cp-qhero h2{font-size:24px}.cp-qhero h2 b{font-size:40px}.cp-qcard{padding:18px}.cp-front{font-size:19px}}
html[data-theme="dark"] .cp-qhero{background:radial-gradient(120% 140% at 0% 0%,#1D5494 0%,#12305F 45%,#0C1D40 100%);box-shadow:0 0 0 1px rgba(155,227,255,.1)}
html[data-theme="dark"] :is(.cp-qcard,.cp-qdone){background:linear-gradient(180deg,#112650,#0F2147);border-color:rgba(155,227,255,.1)}
html[data-theme="dark"] .cp-segs i{background:rgba(155,227,255,.12)}html[data-theme="dark"] .cp-segs i.cur{background:#5BB8E8}
html[data-theme="dark"] .cp-grade.no{background:rgba(229,83,75,.14);border-color:rgba(229,83,75,.5);color:#F8D2CF}
html[data-theme="dark"] .cp-grade.ok{background:rgba(63,174,70,.15);border-color:rgba(63,174,70,.5);color:#CDEFD0}
html[data-theme="dark"] .cp-mt{background:color-mix(in srgb,var(--lc) 9%,#10224A)}html[data-theme="dark"] .cp-deck small.ex{color:#FFD27A}
html[data-theme="dark"] .cp-ringn{background:conic-gradient(#3FAE46 0 var(--p,70%),rgba(155,227,255,.12) 0)}
/* Home */
.cp .shqb-hud [data-act="theme"]{display:none}
.cp .shqb{margin-bottom:0}
/* The Home stage from the approved prototype: a taller stage, the six destinations in two columns at the sides
   (rings outside, labels reading in), and an ask bar along the bottom. Phones keep the grid under the brain. */
@media (min-width:821px){
.cp .shqb-wide{height:clamp(560px,72vh,700px)}
.cp .shqb-wide .shqb-cap{left:0;right:0;bottom:10px;text-align:center}
.cp .shqb-wide .shqb-node b,.cp .shqb-wide .shqb-node small{text-shadow:0 1px 2px rgba(3,8,18,.95),0 0 12px rgba(3,8,18,.9)}
.cp .shqb-wide .shqb-node small{color:#B9CCE2}
/* The still picture shows the old layout, so on desktop it is only the fallback when 3D can't run: no flash of the old brain on load or when switching light/dark. */
.cp .shqb-wide .shqb-poster{display:none}
.cp .shqb-wide.shqb-off .shqb-poster{display:block}
.cp .shqb-wide canvas{transition-duration:.5s}
}
.cp .shqb-ask{position:absolute;z-index:5;left:50%;bottom:34px;transform:translateX(-50%);width:min(620px,calc(100% - 48px));display:flex;align-items:center;gap:10px;padding:8px 8px 8px 16px;border-radius:16px;background:rgba(7,15,30,.6);border:1px solid rgba(155,227,255,.22);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}
.cp .shqb-ask svg{flex:none;color:#9BE3FF}
.cp .shqb-ask input{flex:1;min-width:0;height:36px;border:0;background:transparent;color:#F2F6FC;font:inherit;font-size:15px;outline:none}
.cp .shqb-ask input::placeholder{color:#93A7C0}
.cp .shqb-ask:focus-within{border-color:rgba(155,227,255,.55);box-shadow:0 0 0 3px rgba(95,227,255,.15)}
.cp .shqb-ask .chip{flex:none;font-size:11.5px;font-weight:700;color:#9BE3FF;background:rgba(95,227,255,.12);border-radius:999px;padding:4px 10px;white-space:nowrap}
.cp .shqb-ask button{flex:none;height:36px;padding:0 16px;border:0;border-radius:11px;background:#0B6FAF;color:#fff;font:inherit;font-size:14px;font-weight:700;cursor:pointer}
.cp .shqb-ask button:hover{background:#0A5F96}
/* Phones, as in the prototype: one dark stage with the greeting on top, the brain, the ask bar and the six
   destinations as dark tiles. The old still picture is only a fallback when 3D can't run. */
@media (max-width:820px){
.cp .shqb-wide{height:auto;padding:320px 12px 12px;display:flex;flex-direction:column;gap:10px}
.cp .shqb-wide .shqb-poster{display:none}
.cp .shqb-wide.shqb-off .shqb-poster{display:block;bottom:auto;height:300px}
.cp .shqb-wide::after{background:linear-gradient(180deg,rgba(0,0,0,0) 40%,rgba(4,9,18,.5) 100%)}
.cp .shqb-wide .shqb-greet{top:16px;bottom:auto;left:16px;max-width:calc(100% - 70px)}
.cp .shqb-wide .shqb-greet h1{font-size:22px}
.cp .shqb-ask{position:relative;left:auto;bottom:auto;width:auto;transform:none;padding:6px 6px 6px 12px}
.cp .shqb-ask .chip{display:none}
.cp .shqb-ask input{font-size:16px}
.cp .shqb-wide .shqb-grid{position:relative;z-index:5;margin:0;gap:8px}
.cp .shqb-wide .shqb-grid a{min-height:0;padding:12px 4px 10px;color:#fff;background:rgba(255,255,255,.06);border:1px solid rgba(155,227,255,.14);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}
.cp .shqb-wide .shqb-grid .shqb-ring{width:40px;height:40px}
.cp .shqb-wide .shqb-grid .shqb-ring::before{background:linear-gradient(135deg,#9BE3FF,#28A9E0 45%,#2A63D6)}
.cp .shqb-wide .shqb-grid b{font-size:10.5px;letter-spacing:.05em;text-transform:uppercase;color:#fff}
.cp .shqb-wide .shqb-grid small{color:#A9C8E0;font-size:11px}
}
}
@media (max-width:1100px){.cp .shqb-ask .chip{display:none}}
.cp-sec{display:flex;align-items:center;gap:10px;margin:26px 2px 12px;flex-wrap:wrap}
.cp-sec h2{margin:0;font-size:18px;font-weight:800;color:var(--cp-ink);letter-spacing:-.01em}
.cp-sec .m{color:var(--cp-mu);font-size:13px}
.cp-sec>a{margin-left:auto}
.cp-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:12px}
.cp-card{position:relative;display:flex;flex-direction:column;gap:2px;padding:16px;border-radius:18px;background:var(--cp-card);border:1px solid #E7EAEE;text-decoration:none;transition:transform .2s,box-shadow .2s}
.cp-card:hover{transform:translateY(-2px);box-shadow:0 12px 30px rgba(14,31,61,.08)}
.cp-pl{width:30px;height:30px;border-radius:50%;margin-bottom:8px;background:radial-gradient(circle at 35% 30%,rgba(255,255,255,.55),transparent 45%),var(--c);box-shadow:0 0 0 4px color-mix(in srgb,var(--c) 16%,transparent)}
.cp-card b{font-size:15px;color:var(--cp-ink)}.cp-card small{font-size:12.5px;color:var(--cp-mu)}
.cp-bar{display:block;height:5px;border-radius:9px;background:#EDF1F6;margin:8px 0 4px;overflow:hidden}.cp-bar i{display:block;height:100%;border-radius:9px;background:var(--c)}
.cp-card.add{align-items:center;justify-content:center;border:1.5px dashed #C9D6E5;background:transparent;color:var(--cp-act);font-weight:800;min-height:136px;cursor:pointer;font-family:inherit;font-size:14px}
.cp-cols{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:16px;margin-top:16px}
.cp-panel{background:var(--cp-card);border:1px solid #E7EAEE;border-radius:20px;padding:18px}
.cp-panel h2{display:flex;align-items:center;gap:8px;margin:0 0 6px;font-size:15.5px;font-weight:800;color:var(--cp-ink)}
.cp-panel h2 a{margin-left:auto;font-size:13px;font-weight:700;color:var(--cp-act);text-decoration:none}
.cp-steps{list-style:none;margin:0;padding:0}
.cp-steps li{display:flex;align-items:center;gap:12px;padding:10px 0;border-bottom:1px solid #F0F2F5}
.cp-steps li:last-child{border:0}
.cp-steps .tx{flex:1;min-width:0}.cp-steps b{display:block;font-size:14px;color:var(--cp-ink)}.cp-steps small{font-size:12.5px;color:var(--cp-mu)}
.cp-steps .mn{font-size:12.5px;color:var(--cp-mu);font-weight:700;white-space:nowrap}
.cp-go{display:grid;place-items:center;width:30px;height:30px;border-radius:9px;background:var(--cp-act);color:#fff;flex:none}
.cp-rows{list-style:none;margin:0;padding:0}
.cp-rows li{display:flex;gap:12px;align-items:center;padding:10px 0;border-bottom:1px solid #F0F2F5}.cp-rows li:last-child{border:0}
.cp-d{flex:none;width:40px;text-align:center;font-size:11px;font-weight:800;color:var(--cp-mu);line-height:1.15}.cp-d b{display:block;font-size:19px;color:var(--cp-ink)}
.cp-rows .tx b{display:block;font-size:14px;color:var(--cp-ink)}.cp-rows .tx small{font-size:12.5px;color:var(--cp-mu)}
.cp-rows li.late .tx small{color:#B42318}
.cp-tag{margin-left:auto;font-size:11px;font-weight:800;padding:2px 8px;border-radius:999px;background:#FFF1D6;color:#8A5A00}
.cp-muted{color:var(--cp-mu);font-size:13.5px}
@media (max-width:1100px){.cp-cols{grid-template-columns:1fr}}
@media (max-width:760px){
  .cp-side{position:fixed;top:0;bottom:0;left:0;height:100vh;z-index:1100;width:min(300px,86vw)!important;transform:translateX(-105%);transition:transform .3s ease;box-shadow:20px 0 50px rgba(14,31,61,.2);display:flex!important}
  .cp.open .cp-side{transform:none}
  .cp .cp-lbl,.cp .cp-side h4,.cp .cp-n,.cp .cp-brand div{display:revert!important}
  .cp .cp-nav a,.cp .cp-nav button{justify-content:flex-start!important;padding:0 11px!important}
  .cp-brand .cp-ib{display:none}
  .cp.open .cp-scrim{display:block;position:fixed;inset:0;background:rgba(14,22,40,.35);z-index:1050}
  .cp-top{padding:0 14px;height:58px}.cp-top h1{font-size:16.5px}
  .cp-top .cp-hide-ph{display:none}
  .cp-body{padding:0 12px 96px}
  .cp-cards{grid-template-columns:repeat(2,minmax(0,1fr))}
  .cp-tabbar{display:flex;position:fixed;left:0;right:0;bottom:0;z-index:20;justify-content:space-around;padding:6px 6px calc(8px + env(safe-area-inset-bottom));background:rgba(255,255,255,.94);backdrop-filter:blur(12px);border-top:1px solid var(--cp-ln)}
  .cp-tabbar a,.cp-tabbar button{position:relative;flex:1;display:flex;flex-direction:column;align-items:center;gap:2px;min-height:48px;border:0;background:none;color:#5B6B85;font:700 10.5px Manrope,system-ui,sans-serif;text-decoration:none;cursor:pointer}
  .cp-tabbar [aria-current="page"]{color:var(--cp-act)}
  .cp-tabbar .cp-n{position:absolute;top:0;left:calc(50% + 6px);margin:0;background:#D9534F;color:#fff;font-size:9.5px;padding:0 5px;line-height:15px}
}
/* While the analytics cookie choice is open it sits over the bottom of the screen: leave room to scroll past it. */
body:has(#us-consent) .cp-body{padding-bottom:240px}
@media (max-width:760px){body:has(#us-consent) .cp-body{padding-bottom:300px}}
@media (prefers-reduced-motion:reduce){.cp *{transition:none!important}}
/* Dark mode: the brain's navy, cards one shade lighter */
html[data-theme="dark"] body[data-concept="campus"]{background:#0A1630}
/* ===== Campus look for the shared pages (Notes & files, Deadlines & exams, Planner, My progress, My lessons,
   Requests, Settings): the same blue, cards, pills and type as Home, Courses and Campus AI. Behaviour is unchanged. ===== */
body[data-concept="campus"]{--d-ink:#1A3763;--d-ink2:#22324F;--d-muted:#5B6B85;--d-line:#E3E8F0;--d-accent:#0B6FAF;--d-radius:18px;--d-surface:#fff;--d-field:#fff}
.cp .gd{--bg:#F3F6FA;--card:#fff;--ink:#1A3763;--ink2:#22324F;--muted:#5B6B85;--line:#E3E8F0;--sage:#0B6FAF;--sage2:#28A9E0;--sage-l:#E6F2FA;--lav:#0B6FAF;--lav2:#28A9E0;--lav-l:#E6F2FA;--sky:#0B6FAF;--sky-l:#EEF5FB;--r:18px;--glass:#fff;--glass2:#fff;--btn:#0B6FAF;--btn2:#0B6FAF;--on-btn:#fff;color:var(--cp-tx);font-family:Manrope,system-ui,sans-serif}
.cp :is(.gd-title,.shq-page-h h1){font-size:clamp(26px,2.6vw,32px);font-weight:800;letter-spacing:-.025em;line-height:1.15;color:var(--cp-ink);margin:0}
.cp :is(.gd-sub,.shq-page-h p){color:var(--cp-mu);font-size:14.5px;line-height:1.5;max-width:640px}
.cp :is(.gd-head,.shq-page-h){margin:4px 0 20px;align-items:flex-end}
.cp :is(.gd-card,.shq-sec,.gd-day){background:var(--cp-card);border:1px solid var(--cp-ln);border-radius:20px;box-shadow:none}
.cp :is(.gd-card,.shq-sec){padding:18px 20px}
.cp :is(.gd-card,.shq-sec) h2,.cp .gd-card-h h2,.cp .gd-prod-h h2{font-size:17px;font-weight:800;letter-spacing:-.01em;color:var(--cp-ink)}
.cp .shq-btn{border-radius:11px;font-weight:700;font-family:inherit;min-height:38px;padding:0 15px;box-shadow:none}
.cp .shq-btn.small{min-height:34px;padding:0 12px;font-size:13px}
.cp .shq-btn.primary{background:var(--cp-act);border-color:var(--cp-act);color:#fff;box-shadow:none}
.cp .shq-btn.primary:hover{background:#0A5F96}
.cp .shq-btn.ghost{background:var(--cp-card);border:1px solid var(--cp-ln);color:var(--cp-ink)}
.cp .shq-btn.ghost:hover{border-color:var(--cp-act);color:var(--cp-act)}
.cp :is(.shq-chips button,.gd-filters button,.gd-types button,.gd-seg button,.gd-filters a,.gd-types a){border-radius:999px;border:1px solid var(--cp-ln);background:var(--cp-card);color:var(--cp-tx);font-weight:700;font-family:inherit}
.cp :is(.shq-chips button,.gd-filters button,.gd-types button,.gd-seg button)[aria-pressed="true"],.cp :is(.gd-filters,.gd-types,.gd-seg) :is([aria-current="page"],[aria-selected="true"],.on){background:var(--cp-act);border-color:var(--cp-act);color:#fff}
.cp .gd-seg{background:var(--cp-soft);border-radius:12px;padding:3px;border:0}
.cp :is(.shq-item,.shq-tut-row,.gd-done-row,.gd-rs-row){border-radius:14px}
.cp .gd .shq-item{background:var(--cp-soft)}
.cp .shq-pill{border-radius:999px;font-weight:700}
.cp :is(.shq-lib-search,.gd-qa) input,.cp .shq-d-ask input,.cp .gd input[type=text],.cp .gd input[type=search],.cp .gd textarea,.cp .gd select{border-radius:12px;border-color:var(--cp-ln);font-family:inherit}
.cp :is(.shq-lib-search,.gd-qa,.shq-d-ask){border-radius:14px}
.cp :is(.shq-lib-search,.gd-qa) :focus-visible,.cp .gd :is(input,textarea,select):focus{outline:none;border-color:var(--cp-act);box-shadow:0 0 0 3px rgba(11,111,175,.15)}
.cp .shq-check[aria-checked="true"],.cp a.shq-check.on{background:var(--cp-act);border-color:var(--cp-act);color:#fff}
.cp .gd-day.today{border-color:var(--cp-act);box-shadow:0 0 0 1px var(--cp-act) inset}
.cp .gd-day.today .date{background:var(--cp-act);color:#fff}
.cp .gd-sec{color:var(--cp-mu);font-size:11.5px;letter-spacing:.09em;font-weight:800}
.cp .shq-file{border-radius:14px;border-color:var(--cp-ln)}
.cp .shq-note-c{border-radius:16px;border-color:var(--cp-ln)}
.cp .gd-card > .gd-examcard{background:none;padding:2px}
.cp .gd-examgrid{align-items:start}
.cp .shq-page{max-width:none}
html[data-theme="dark"] body[data-concept="campus"]{--d-ink:#EEF5FF;--d-ink2:#C9D6EA;--d-muted:#8FA3C1;--d-line:rgba(155,227,255,.12);--d-accent:#28A9E0;--d-surface:#10224A;--d-field:#0C1B3B}
html[data-theme="dark"] .cp .gd{--bg:rgba(155,227,255,.06);--card:#10224A;--ink:#EEF5FF;--ink2:#C9D6EA;--muted:#8FA3C1;--line:rgba(155,227,255,.12);--sage:#9BE3FF;--sage2:#5FD4F5;--sage-l:rgba(95,212,245,.12);--lav:#9BE3FF;--lav2:#5FD4F5;--lav-l:rgba(95,212,245,.12);--sky:#9BE3FF;--sky-l:rgba(155,227,255,.07);--glass:#10224A;--glass2:#10224A;--btn:#28A9E0;--btn2:#28A9E0;--on-btn:#04121F}
html[data-theme="dark"] .cp :is(.gd-card,.shq-sec,.gd-day){background:linear-gradient(180deg,#112650,#0F2147);border-color:rgba(155,227,255,.1)}
html[data-theme="dark"] .cp .shq-btn.primary{background:#28A9E0;border-color:#28A9E0;color:#04121F}
html[data-theme="dark"] .cp .shq-btn.primary:hover{background:#5FC4EE}
html[data-theme="dark"] .cp .shq-btn.ghost{background:transparent;border-color:rgba(155,227,255,.18);color:#DCE8F8}
html[data-theme="dark"] .cp :is(.shq-chips button,.gd-filters button,.gd-types button,.gd-seg button,.gd-filters a,.gd-types a){background:transparent;border-color:rgba(155,227,255,.16);color:#C9D6EA}
html[data-theme="dark"] .cp :is(.shq-chips button,.gd-filters button,.gd-types button,.gd-seg button)[aria-pressed="true"],html[data-theme="dark"] .cp :is(.gd-filters,.gd-types,.gd-seg) :is([aria-current="page"],[aria-selected="true"],.on){background:#28A9E0;border-color:#28A9E0;color:#04121F}
html[data-theme="dark"] .cp .shq-check[aria-checked="true"],html[data-theme="dark"] .cp a.shq-check.on{background:#28A9E0;border-color:#28A9E0;color:#04121F}
html[data-theme="dark"] .cp .gd-day.today .date{background:#28A9E0;color:#04121F}
html[data-theme="dark"] .cp :is(.shq-file,.shq-note-c){background:rgba(155,227,255,.04)}
html[data-theme="dark"] .cp{--cp-ink:#EEF5FF;--cp-tx:#C9D6EA;--cp-mu:#8FA3C1;--cp-ln:rgba(155,227,255,.12);--cp-card:#10224A;--cp-side:#091530;--cp-soft:rgba(155,227,255,.07);
  --cp-page:#0A1630;background:radial-gradient(90% 60% at 50% -5%,#15305F 0%,rgba(21,48,95,0) 70%),linear-gradient(180deg,#0C1A36 0%,#0A1630 50%,#08122A 100%)}
html[data-theme="dark"] .cp-side{border-color:rgba(155,227,255,.08)}
html[data-theme="dark"] .cp-nav a,html[data-theme="dark"] .cp-nav button{color:#B7C6DD}
html[data-theme="dark"] .cp-nav a:hover,html[data-theme="dark"] .cp-nav button:hover{background:rgba(155,227,255,.07)}
html[data-theme="dark"] .cp-nav a[aria-current="page"]{background:rgba(40,169,224,.16);color:#9BE3FF}
html[data-theme="dark"] .cp-foot{border-color:rgba(155,227,255,.1)}
html[data-theme="dark"] :is(.cp-card,.cp-panel){background:linear-gradient(180deg,#112650,#0F2147);border-color:rgba(155,227,255,.1)}
html[data-theme="dark"] :is(.cp-steps li,.cp-rows li){border-color:rgba(155,227,255,.09)}
html[data-theme="dark"] .cp-bar{background:rgba(155,227,255,.12)}
html[data-theme="dark"] .cp .cp-av{background:linear-gradient(135deg,#9BE3FF,#28A9E0);color:#04121F}
html[data-theme="dark"] .cp-n{background:rgba(40,169,224,.18);color:#9BE3FF}
html[data-theme="dark"] .cp-tabbar{background:rgba(9,21,48,.95);border-color:rgba(155,227,255,.1)}
html[data-theme="dark"] .cp-tabbar a,html[data-theme="dark"] .cp-tabbar button{color:#8FA3C1}
html[data-theme="dark"] .cp-tabbar [aria-current="page"]{color:#7FD3FF}
html[data-theme="dark"] .cp .gd{--bg:#0B1A3A;--card:#10224A;--ink:#EEF5FF;--ink2:#C9D6EA;--muted:#8FA3C1;--line:rgba(155,227,255,.12)}
html[data-theme="dark"] body[data-concept="campus"]{--d-ink:#EEF5FF;--d-ink2:#C9D6EA;--d-muted:#8FA3C1;--d-line:rgba(155,227,255,.12);--d-surface:#10224A;--d-field:#0B1A3A}
`;

  /* UI state that must survive re-renders (studyhq.js redraws the whole shell on every change). */
  var st = window.__cpState || (window.__cpState = { mini: false, hide: false, open: false });

  function cls() { return 'cp' + (st.mini ? ' mini' : '') + (st.hide ? ' hide' : '') + (st.open ? ' open' : ''); }
  function root() { return document.querySelector('.cp'); }
  if (!window.__cpBound) {
    window.__cpBound = true;
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-cp]');
      if (!b) { if (st.open && e.target.closest && e.target.closest('.cp-side a')) { st.open = false; var r0 = root(); if (r0) r0.className = cls(); } return; }
      var k = b.getAttribute('data-cp');
      if (k === 'mini') st.mini = !st.mini;
      else if (k === 'menu') { if (window.innerWidth <= 760) st.open = true; else st.hide = !st.hide; }
      else if (k === 'close') st.open = false;
      var r = root(); if (r) r.className = cls();
      var mb = document.querySelector('[data-cp="menu"]'); if (mb) mb.setAttribute('aria-expanded', String(window.innerWidth <= 760 ? st.open : !st.hide));
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && st.open) { st.open = false; var r = root(); if (r) r.className = cls(); } });
    window.addEventListener('hashchange', function () { st.open = false; });
  }

  function shell(a, nav) {
    var p = nav.profile || {}, u = nav.user || {};
    var byId = function (id) { return nav.items.filter(function (n) { return n.id === id; })[0]; };
    var tc = a.tutoring ? a.tutoring() : { pay: 0, unread: 0, isTutor: false, ready: false };
    var link = function (n, label, icon) {
      if (!n) return '';
      var c = n.count ? '<span class="cp-n' + (n.warn ? ' warn' : '') + '">' + n.count + '</span>' : '';
      return '<a href="' + n.href + '" title="' + a.esc(label || n.label) + '"' + (n.current ? ' aria-current="page"' : '') + '>' + a.ic(icon || n.icon, 19) + '<span class="cp-lbl">' + a.esc(label || n.label) + '</span>' + c + '</a>';
    };
    var ext = function (href, icon, label, count, warn) { return '<a href="' + href + '" title="' + a.esc(label) + '">' + a.ic(icon, 19) + '<span class="cp-lbl">' + a.esc(label) + '</span>' + (count ? '<span class="cp-n' + (warn ? ' warn' : '') + '">' + count + '</span>' : '') + '</a>'; };
    var study = link(byId('overview'), a.T('nav.home', 'Home')) + link(byId('courses'), a.T('cp.courses', 'My courses')) + link(byId('companion'), a.T('cp.ai', 'Campus AI')) + link(byId('learn')) +
      link(byId('library')) + link(byId('sources')) + link(byId('assignments'), a.T('cp.deadlines', 'Deadlines & exams')) + link(byId('planner')) + link(byId('progress'));
    var sess = byId('sessions');
    // Tutoring: the existing UniSkilled pages. Tutors get their dashboard and their own profile
    // (tutor-profile.html without an id opens the signed-in tutor's profile); everyone else can apply to teach.
    var tutorLinks = tc.isTutor ? ext('tutor-dashboard.html?mode=tutor', 'grid', a.T('nav.tutor-dash', 'Tutor dashboard')) + ext('tutor-profile.html', 'user', a.T('cp.tutor-profile', 'My tutor profile'))
      : (tc.ready ? link(byId('teach'), a.T('cp.become-tutor', 'Become a tutor'), 'cap') : '');
    var tutoring = ext('find-tutors.html', 'search', a.T('find-a-tutor', 'Find a tutor')) + tutorLinks + link(sess, a.T('cp.lessons', 'My lessons')) + link(byId('requests'), a.T('cp.requests', 'Requests')) +
      ext('messages.html', 'chat', a.T('nav.messages', 'Messages'), tc.unread) + ext('group-sessions.html', 'users', a.T('nav.groups', 'Group sessions'));
    var courses = nav.courses.map(function (c) { return '<a href="' + c.href + '" title="' + a.esc(c.label) + '"' + (c.current ? ' aria-current="page"' : '') + '><span class="cp-dot" style="background:' + c.color + '"></span><span class="cp-lbl">' + a.esc(c.label) + '</span></a>'; }).join('') +
      '<button type="button" data-act="add-course" title="' + a.esc(a.T('add-course', 'Add a course')) + '" style="color:var(--cp-act)">' + a.ic('plus', 18) + '<span class="cp-lbl">' + a.esc(a.T('add-course', 'Add a course')) + '</span></button>';
    var foot = link(byId('settings'));   // Refer & earn left out of Study Campus (Sarmad, 4 Dec)
    var cur = nav.items.filter(function (n) { return n.current; })[0];
    var title = nav.route.name === 'overview' ? a.T('nav.home', 'Home') : nav.route.name === 'course' ? a.T('cp.courses', 'My courses') : cur ? ({ companion: a.T('cp.ai', 'Campus AI'), assignments: a.T('cp.deadlines', 'Deadlines & exams'), sessions: a.T('cp.lessons', 'My lessons'), courses: a.T('cp.courses', 'My courses') }[cur.id] || cur.label) : 'Study Campus';
    var name = String(u.full_name || p.full_name || '').trim();
    var initials = name ? name.split(/\s+/).map(function (w) { return w.charAt(0); }).join('').slice(0, 2).toUpperCase() : '';
    var dark = document.documentElement.getAttribute('data-theme') === 'dark';
    var learn = byId('learn'), r = nav.route.name;
    var tab = function (href, icon, label, on, n) { return '<a href="' + href + '"' + (on ? ' aria-current="page"' : '') + '>' + a.ic(icon, 22) + '<span>' + a.esc(label) + '</span>' + (n ? '<span class="cp-n">' + n + '</span>' : '') + '</a>'; };
    var tabbar = tab('#/overview', 'home', a.T('nav.home', 'Home'), r === 'overview') + tab('#/courses', 'book', a.T('courses', 'Courses'), r === 'courses' || r === 'course') +
      tab('#/learn', 'brain', a.T('nav.quiz', 'Quiz me'), r === 'learn', learn && learn.count) + tab('#/companion', 'spark', a.T('cp.ai', 'Campus AI'), r === 'companion') +
      '<button type="button" data-cp="menu" aria-label="' + a.esc(a.T('cp.more', 'More')) + '">' + a.ic('more', 22) + '<span>' + a.esc(a.T('cp.more', 'More')) + '</span></button>';
    return '<div class="' + cls() + '">' +
      '<aside class="cp-side" aria-label="Study Campus"><div class="cp-brand"><span class="cp-logo">' + a.ic('campus', 20) + '</span><div><b>Study Campus</b><small>' + a.esc(p.university || 'UniSkilled') + '</small></div>' +
      '<button type="button" class="cp-ib" data-cp="mini" aria-label="' + a.esc(a.T('cp.shrink', 'Shrink the menu to icons')) + '" title="' + a.esc(a.T('cp.shrink', 'Shrink the menu to icons')) + '">' + a.ic(st.mini ? 'arrow' : 'grid', 15) + '</button></div>' +
      '<div class="cp-scroll"><h4>' + a.esc(a.T('grp-study', 'Study')) + '</h4><nav class="cp-nav" aria-label="' + a.esc(a.T('grp-study', 'Study')) + '">' + study + '</nav>' +
      '<h4>' + a.esc(a.T('grp-tutoring', 'Tutoring')) + '</h4><nav class="cp-nav" aria-label="' + a.esc(a.T('grp-tutoring', 'Tutoring')) + '">' + tutoring + '</nav>' +
      '<h4>' + a.esc(a.T('my-courses', 'My courses')) + '</h4><nav class="cp-nav" aria-label="' + a.esc(a.T('my-courses', 'My courses')) + '">' + courses + '</nav></div>' +
      '<nav class="cp-nav cp-foot" aria-label="' + a.esc(a.T('grp-account', 'Account')) + '">' + foot + '</nav></aside><div class="cp-scrim" data-cp="close"></div>' +
      '<div class="cp-main"><header class="cp-top">' + (fromTutorDash() ? '<a class="cp-btn cp-back" href="tutor-dashboard.html" aria-label="' + a.esc(a.T('nav.tutor-dash', 'Tutor dashboard')) + '"><svg class="flip-rtl" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 18l-6-6 6-6"/></svg><span class="cp-hide-ph">' + a.esc(a.T('nav.tutor-dash', 'Tutor dashboard')) + '</span></a>' : '') + '<button type="button" class="cp-btn cp-sq" data-cp="menu" aria-expanded="' + !st.hide + '" aria-label="' + a.esc(a.T('cp.menu', 'Show or hide the menu')) + '" title="' + a.esc(a.T('cp.menu', 'Show or hide the menu')) + '">' + a.ic('grid', 18) + '</button>' +
      '<h1>' + a.esc(title) + '</h1><span class="cp-sp"></span>' +
      '<button type="button" class="cp-btn cp-sq" data-act="theme" role="switch" aria-checked="' + dark + '" aria-label="' + a.esc(a.T('dark-mode', 'Dark mode')) + '" title="' + a.esc(dark ? a.T('br.light', 'Light mode') : a.T('br.dark', 'Dark mode')) + '">' + a.ic(dark ? 'sun' : 'moon', 18) + '</button>' +
      '<button type="button" class="cp-btn pri" data-act="quick-capture">' + a.ic('plus', 16) + '<span class="cp-hide-ph">' + a.esc(a.T('capture-h', 'Quick add')) + '</span></button>' +
      '</header>' +
      '<main id="main" tabindex="-1" class="cp-body"><div class="gd"><!--VIEW--></div></main></div>' +
      '<nav class="cp-tabbar" aria-label="Study Campus">' + tabbar + '</nav></div>';
  }

  /* Home: the brain first, My courses right under it, then today's plan and what is coming up. */
  function brainHero(a, m, line) {
    var t = m.term;
    var tw = !t ? '' : t.before ? a.T('term-starts-s', 'Starts {{d}}', { d: a.fmt(t.start, { day: 'numeric', month: 'short' }) }) : t.after ? a.T('term-over', 'Term finished') : a.T('week-of-n', 'Week {{w}} of {{n}}', { w: t.week, n: t.weeks });
    return '<section class="shqb" data-brain><div class="shqb-greet"><div class="date">' + a.esc(m.dateText) + (tw ? ' · ' + a.esc(tw) : '') + '</div><h1>' + a.esc(m.greet + (m.first ? ', ' + m.first : '') + '.') + '</h1><p>' + a.esc(line) + '</p></div>' +
      // Ask runs Campus AI's notes search (and Chrome's on-device model where it is installed). Full AI answers come in January.
      '<form class="shqb-ask" data-cp-ask role="search"><label class="sr" for="cpAsk">' + a.esc(a.T('cp.ask-label', 'Ask Campus AI')) + '</label>' + a.ic('spark', 18) +
      '<input id="cpAsk" name="q" maxlength="300" autocomplete="off" placeholder="' + a.esc(a.T('cp.ask-ph', 'Ask about any of your courses')) + '">' +
      '<span class="chip" title="' + a.esc(a.T('cp.ask-tip', 'For now it searches your notes and files. Full AI answers arrive in January.')) + '">' + a.esc(a.T('cp.ask-chip', 'Searches your notes')) + '</span>' +
      '<button type="submit">' + a.esc(a.T('cp.ask-go', 'Ask')) + '</button></form></section>';
  }
  function nextText(a, p) {
    if (!p.next) return a.T('all-calm', 'All calm here');
    return p.next.kind === 'exam' ? a.T('exam-on', 'Exam {{d}}', { d: a.relDay(p.next.when) }) : p.next.title + ' · ' + a.relDay(p.next.when);
  }
  function courseCards(a, list) {
    var cards = list.map(function (c) {
      var p = c.p;
      return '<a class="cp-card" style="--c:' + c.color + '" href="' + c.href + '"><span class="cp-pl"></span><b>' + a.esc(c.label) + '</b>' +
        '<small>' + a.esc(p.total ? a.T('done-of', '{{d}} of {{t}} done', { d: p.done, t: p.total }) : a.T('nothing-yet', 'Nothing added yet')) + '</small>' +
        '<span class="cp-bar" role="img" aria-label="' + a.esc(p.pct == null ? a.T('no-work', 'No work yet') : a.T('pct-done', '{{n}}% done', { n: p.pct })) + '"><i style="width:' + (p.pct || 0) + '%"></i></span><small>' + a.esc(nextText(a, p)) + '</small></a>';
    }).join('');
    return '<div class="cp-sec"><h2>' + a.esc(a.T('my-courses', 'My courses')) + '</h2><span class="m">' + a.esc(list.length ? a.T('cp.courses-sub', 'Open one to see everything in it') : a.T('no-courses-sub', 'Each course gets its own space for assignments, exams, notes and tutoring.')) + '</span>' +
      (list.length ? '<a class="cp-btn" href="#/courses">' + a.ic('book', 16) + a.esc(a.T('all-courses', 'All courses')) + '</a>' : '') + '</div>' +
      '<div class="cp-cards">' + cards + '<button type="button" class="cp-card add" data-act="add-course">' + a.ic('plus', 22) + a.esc(a.T('add-course', 'Add a course')) + '</button></div>';
  }
  function stepRow(a, s) {
    var ctl;
    if (s.type === 'review') ctl = '<a class="cp-go" href="#/learn" aria-label="' + a.esc(a.T('start-review', 'Start Quiz me')) + '">' + a.ic('arrow', 14) + '</a>';
    else if (s.type === 'exam_task') ctl = '<a class="shq-check" href="exam-planner.html" aria-label="' + a.esc(a.T('tick-in-planner', 'Tick “{{t}}” in the Exam planner', { t: s.title })) + '"></a>';
    else ctl = a.checkbox('done', s.id, false, a.T('mark-done', 'Mark “{{t}}” done', { t: s.title }), !a.S.itemsReady);
    var title = s.type === 'exam_task' ? a.T('revise-topic', 'Revise {{t}}', { t: s.title }) : s.title;
    var sub = [s.course, s.why].filter(Boolean).join(' · ');
    return '<li>' + ctl + '<div class="tx"><b>' + a.esc(title) + '</b>' + (sub ? '<small>' + a.esc(sub) + '</small>' : '') + '</div><span class="mn">' + a.esc(a.mins(s.minutes)) + '</span></li>';
  }
  function todayPanel(a, m) {
    var T = m.today, f = m.focus, d = m.daily;
    var classes = d && d.ready ? (d.classes || []).filter(function (x) { return x.state !== 'done'; }) : [];
    var cls = classes.map(function (c) { return '<li><span class="cp-d"><b style="font-size:13px;color:var(--cp-act)">' + a.esc(c.start) + '</b></span><div class="tx"><b>' + a.esc(c.course) + '</b><small>' + a.esc((c.start || '') + (c.end ? '–' + c.end : '') + (c.room ? ' · ' + c.room : '')) + '</small></div>' + (c.state === 'now' ? '<span class="cp-tag" style="background:#EAF3FA;color:var(--cp-act)">' + a.esc(a.T('cp.now', 'Now')) + '</span>' : '') + '</li>'; }).join('');
    var steps = T.plan.steps.map(function (s) { return stepRow(a, s); }).join('');
    var body = cls || steps ? '<ul class="cp-steps">' + cls + steps + '</ul>' : '<p class="cp-muted">' + a.esc(f.message || a.T('wn.none', 'Nothing to plan yet. Add your first assignment or exam and Study Campus will suggest what to do next.')) + '</p>' +
      (f.state === 'no_items' ? '<p style="margin-top:10px"><a class="cp-btn pri" href="#/assignments">' + a.esc(a.T('add-deadline', 'Add a deadline')) + '</a></p>' : '');
    return '<section class="cp-panel"><h2>' + a.esc(a.T('today', 'Today')) + '<a href="#/planner">' + a.esc(a.T('planner', 'Planner')) + '</a></h2>' + body + '</section>';
  }
  function comingPanel(a, list) {
    var rows = list.slice(0, 6).map(function (e) {
      var sub = [e.late ? a.T('overdue', 'Overdue') : null, e.type === 'exam' ? a.T('exam', 'Exam') : e.course, e.weight ? a.T('weight', '{{n}}% of grade', { n: e.weight }) : null].filter(Boolean).join(' · ');
      return '<li class="' + (e.late ? 'late' : '') + '"><span class="cp-d">' + a.esc(a.fmt(e.at, { weekday: 'short' })) + '<b>' + e.at.getDate() + '</b></span><div class="tx"><b>' + a.esc(e.title) + '</b><small>' + a.esc(sub) + '</small></div>' + (e.type === 'exam' ? '<span class="cp-tag">' + a.esc(a.T('exam', 'Exam')) + '</span>' : '') + '</li>';
    }).join('');
    return '<section class="cp-panel"><h2>' + a.esc(a.T('coming-up', 'Coming up')) + '<a href="#/assignments">' + a.esc(a.T('all-deadlines', 'All deadlines')) + '</a></h2>' +
      (rows ? '<ul class="cp-rows">' + rows + '</ul>' : '<p class="cp-muted">' + a.esc(a.T('nothing-14', 'Nothing due in the next two weeks.')) + '</p>') + '</section>';
  }
  function overview(a, m) {
    var T = m.today;
    var line = T.left ? a.T(T.left === 1 ? 'one-thing' : 'n-things', T.left === 1 ? 'One thing to do today.' : '{{n}} things to do today.', { n: T.left }) : a.T('calm-day', 'Nothing urgent today. A good moment to get ahead.');
    var hero = a.brainOn && a.brainOn() ? brainHero(a, m, line) : G.views.overview(a, m).split('<div class="gd-home">')[0];
    return hero + a.storageNotice() + courseCards(a, m.courses) + '<div class="cp-cols">' + todayPanel(a, m) + comingPanel(a, m.upcoming) + '</div>';
  }


  /* ---------------------------------------------------------------- My courses: the course universe */
  // Each course is a planet; its ring is the share of work done; moons are its upcoming deadlines and exams,
  // closer when sooner. Clicking a planet opens the course. A list of the same courses sits under the stage,
  // so everything also works without 3D, by keyboard and with a screen reader.
  function moonsOf(a, key) {
    var now = a.H.startOfDay(new Date()), out = [];
    a.S.items.forEach(function (i) { var d = a.H.dueOf(i); if (i.kind === 'assignment' && i.status !== 'done' && d && d >= a.H.addDays(now, -7) && a.keyOf(i) === key) out.push({ t: i.title, d: d, exam: false }); });
    a.S.exams.forEach(function (x) { var d = a.H.parseDay(x.exam_date); if (d >= now && a.keyOf(x) === key) out.push({ t: x.title, d: d, exam: true }); });
    return out.sort(function (p, q) { return p.d - q.d; }).slice(0, 4);
  }
  function courses(a, m) {
    var list = m.courses.map(function (c) {
      var p = c.p;
      return { label: c.label, color: c.color, href: c.href, pct: p.pct || 0, sub: (p.total ? a.T('done-of', '{{d}} of {{t}} done', { d: p.done, t: p.total }) : a.T('nothing-yet', 'Nothing added yet')) + ' · ' + nextText(a, p),
        moons: moonsOf(a, c.key).map(function (x) { var n = a.daysUntil(x.d); return { t: x.t, n: n, exam: x.exam, txt: n < 0 ? a.T('overdue', 'Overdue') : n === 0 ? a.T('today', 'Today') : a.T('in-days', 'in {{n}} d', { n: n }) }; }) };
    });
    uniData = list;
    var sugg = m.suggestions.length ? '<div class="cp-panel" style="margin-top:16px"><h2>' + a.esc(a.T('from-lessons', 'From your lessons')) + '</h2><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px">' + m.suggestions.slice(0, 5).map(function (s) {
      return '<button type="button" class="cp-btn" data-act="follow" data-label="' + a.esc(s.label) + '">' + a.ic('plus', 14) + a.esc(s.label) + '</button>'; }).join('') + '</div></div>' : '';
    var stage = list.length ? '<section class="cp-uni" data-cp-uni aria-label="' + a.esc(a.T('cp.uni', 'Your courses as planets')) + '"><div class="cp-uni-lbls"></div><p class="cp-uni-help">' + a.esc(a.T('cp.uni-help', 'Ring = how much is done · moons = deadlines and exams, closer when sooner · drag to turn · click a planet')) + '</p><div class="cp-uni-still">' + a.esc(a.T('cp.uni-still', 'Your courses are listed below.')) + '</div></section>' : '';
    var cards = m.courses.map(function (c) {
      var p = c.p;
      return '<a class="cp-card" style="--c:' + c.color + '" href="' + c.href + '"><span class="cp-pl"></span><b>' + a.esc(c.label) + '</b><small>' + a.esc(p.total ? a.T('done-of', '{{d}} of {{t}} done', { d: p.done, t: p.total }) : a.T('nothing-yet', 'Nothing added yet')) + '</small>' +
        '<span class="cp-bar"><i style="width:' + (p.pct || 0) + '%"></i></span><small>' + a.esc(nextText(a, p)) + '</small></a>';
    }).join('');
    return '<div class="cp-sec" style="margin-top:4px"><span class="m">' + a.esc(a.T('cp.courses-intro', 'Every course has its own space for assignments, exams, notes, its library and tutoring.')) + '</span><span style="flex:1"></span>' +
      '<button type="button" class="cp-btn" data-act="ical"' + a.storageOff() + '>' + a.ic('cal', 16) + a.esc(a.T('import-tt', 'Import timetable')) + '</button><button type="button" class="cp-btn pri" data-act="add-course">' + a.ic('plus', 16) + a.esc(a.T('add-course', 'Add a course')) + '</button></div>' +
      stage + sugg + '<div class="cp-sec"><h2>' + a.esc(a.T('all-courses', 'All courses')) + '</h2></div><div class="cp-cards">' + cards + '<button type="button" class="cp-card add" data-act="add-course">' + a.ic('plus', 22) + a.esc(a.T('add-course', 'Add a course')) + '</button></div>' +
      (window.StudyLibrary ? window.StudyLibrary.coursesShelf(a) : '') +
      (list.length ? '' : '<p class="cp-muted" style="margin-top:12px">' + a.esc(a.T('cp.uni-empty', 'Import your timetable and each course appears as a planet here.')) + '</p>');
  }
  var uniData = [], uni = null, threeP = null;
  function webgl() { try { var c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; } }
  function stopUni() { if (uni) { try { uni.stop(); } catch (e) {} uni = null; } }
  // A question typed on Home opens Campus AI and runs there.
  var pendingAsk = null;
  function homeAsk(r) {
    var f = document.querySelector('[data-cp-ask]');
    if (f) f.addEventListener('submit', function (e) {
      e.preventDefault();
      var q = String(f.querySelector('[name=q]').value || '').trim().slice(0, 300); if (!q) return;
      pendingAsk = q; location.hash = '#/companion';
    });
    if (r && r.name === 'companion' && pendingAsk) {
      var cf = document.querySelector('[data-form="cmp-ask"]'), q = pendingAsk; pendingAsk = null;
      if (cf && cf.querySelector('[name=q]')) { cf.querySelector('[name=q]').value = q; if (cf.requestSubmit) cf.requestSubmit(); else cf.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); }
    }
  }
  function after(api, r) {
    homeAsk(r);
    var host = document.querySelector('[data-cp-uni]');
    if (!host) { stopUni(); return; }
    if (uni && uni.host === host) return;
    stopUni();
    var saveData = navigator.connection && navigator.connection.saveData;
    if (!webgl() || saveData) { host.classList.add('flat'); return; }
    threeP = threeP || import('./vendor/three/0.170.0/three.module.min.js');
    threeP.then(function (THREE) { if (document.body.contains(host)) uni = buildUni(THREE, host, uniData); }).catch(function () { host.classList.add('flat'); });
  }
  function buildUni(THREE, host, data) {
    var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    var r = new THREE.WebGLRenderer({ antialias: true, alpha: true }); r.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
    host.insertBefore(r.domElement, host.firstChild); r.domElement.setAttribute('aria-hidden', 'true');
    var scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(45, 1, 0.1, 300);
    var sp = []; for (var i = 0; i < 1400; i++) { var v = new THREE.Vector3(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).normalize().multiplyScalar(50 + Math.random() * 50); sp.push(v.x, v.y, v.z); }
    var sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xbfd9ff, size: 0.14, transparent: true, opacity: 0.7 })));
    var texCache = {};
    function glow(col, s) {
      if (!texCache[col]) { var c = document.createElement('canvas'); c.width = c.height = 128; var x = c.getContext('2d'); var g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, col); g.addColorStop(0.35, col + '88'); g.addColorStop(1, col + '00'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); texCache[col] = new THREE.CanvasTexture(c); }
      var spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: texCache[col], blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); spr.scale.set(s, s, 1); return spr;
    }
    scene.add(glow('#9BE3FF', 3.4));
    scene.add(new THREE.Mesh(new THREE.SphereGeometry(0.5, 32, 32), new THREE.MeshBasicMaterial({ color: 0xcff2ff })));
    scene.add(new THREE.AmbientLight(0xffffff, 1.2)); var pl = new THREE.PointLight(0x9BE3FF, 40, 0, 1.2); scene.add(pl);
    var lbl = host.querySelector('.cp-uni-lbls');
    var P = data.map(function (c, i) {
      var rad = 4.4 + i * 2.4, inc = ((i % 3) - 1) * 0.13;
      var orbit = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.012, 6, 200), new THREE.MeshBasicMaterial({ color: new THREE.Color(c.color).lerp(new THREE.Color('#4a6a9a'), 0.5), transparent: true, opacity: 0.45 }));
      orbit.rotation.x = Math.PI / 2 + inc; scene.add(orbit);
      var g = new THREE.Group(); scene.add(g);
      var size = 0.72;
      var planet = new THREE.Mesh(new THREE.SphereGeometry(size, 32, 32), new THREE.MeshPhongMaterial({ color: c.color, emissive: new THREE.Color(c.color), emissiveIntensity: 0.3, shininess: 30 }));
      g.add(planet); g.add(glow(c.color, size * 4.2));
      var track = new THREE.Mesh(new THREE.TorusGeometry(size * 1.65, 0.012, 6, 80), new THREE.MeshBasicMaterial({ color: 0x2a3d5c })); track.rotation.x = 1.2; g.add(track);
      if (c.pct > 0) { var ring = new THREE.Mesh(new THREE.TorusGeometry(size * 1.65, 0.03, 6, 80, Math.PI * 2 * c.pct / 100), new THREE.MeshBasicMaterial({ color: 0x9BE3FF })); ring.rotation.x = 1.2; g.add(ring); }
      var moons = c.moons.map(function (x, j) { var m = new THREE.Mesh(new THREE.SphereGeometry(x.exam ? 0.16 : 0.1, 12, 12), new THREE.MeshBasicMaterial({ color: x.exam ? 0xFFB86B : 0xFFE2B8 })); g.add(m); return { m: m, dist: size * 1.95 + Math.min(Math.max(x.n, 1), 60) / 22, sp: 0.5 + ((j * 37) % 10) / 14, ph: j * 1.9 }; });
      var b = document.createElement('a'); b.className = 'cp-uni-lbl'; b.href = c.href; b.innerHTML = '<b></b><small></small>'; b.firstChild.textContent = c.label; b.lastChild.textContent = c.sub; lbl.appendChild(b);
      return { c: c, g: g, rad: rad, inc: inc, ph: i * 1.7 + 0.4, sp: 0.05 / (1 + i * 0.5), moons: moons, planet: planet, el: b };
    });
    var yaw = 0.4, pitch = 0.55, dist = Math.max(16, 9 + data.length * 2.7), tYaw = yaw, tPitch = pitch, drag = null;
    function size() { var w = host.clientWidth, h = host.clientHeight; if (!w) return; r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
    size(); var ro = new ResizeObserver(size); ro.observe(host);
    var cv = r.domElement;
    cv.addEventListener('pointerdown', function (e) { drag = { x: e.clientX, y: e.clientY, a: tYaw, b: tPitch, moved: 0 }; });
    function up() { setTimeout(function () { drag = null; }); }
    addEventListener('pointerup', up);
    cv.addEventListener('pointermove', function (e) { if (!drag) return; drag.moved += Math.abs(e.movementX) + Math.abs(e.movementY); tYaw = drag.a - (e.clientX - drag.x) * 0.005; tPitch = Math.max(0.15, Math.min(1.25, drag.b + (e.clientY - drag.y) * 0.004)); });
    var ray = new THREE.Raycaster(), mv = new THREE.Vector2();
    cv.addEventListener('click', function (e) { if (drag && drag.moved > 6) return; var bb = cv.getBoundingClientRect(); mv.set(((e.clientX - bb.left) / bb.width) * 2 - 1, -((e.clientY - bb.top) / bb.height) * 2 + 1); ray.setFromCamera(mv, cam); var hit = ray.intersectObjects(P.map(function (p) { return p.planet; }))[0]; if (hit) { var p = P.filter(function (q) { return q.planet === hit.object; })[0]; location.hash = p.c.href.replace(/^#/, ''); } });
    var run = true, raf, t0 = performance.now(), tmp = new THREE.Vector3(), visible = true;
    var io = new IntersectionObserver(function (en) { visible = en[0].isIntersecting; }); io.observe(host);
    function loop(now) {
      if (!run) return; raf = requestAnimationFrame(loop);
      if (!visible || document.hidden) return;
      var t = reduce ? 0 : (now - t0) / 1000;
      P.forEach(function (p) { var an = p.ph + t * p.sp; p.g.position.set(Math.cos(an) * p.rad, Math.sin(an) * p.rad * Math.sin(p.inc), Math.sin(an) * p.rad * Math.cos(p.inc)); p.planet.rotation.y = t * 0.3;
        p.moons.forEach(function (m) { var bb = m.ph + t * m.sp; m.m.position.set(Math.cos(bb) * m.dist, Math.sin(bb * 1.3) * 0.2, Math.sin(bb) * m.dist); }); });
      yaw += (tYaw - yaw) * 0.08; pitch += (tPitch - pitch) * 0.08; if (!drag && !reduce) tYaw += 0.0006;
      cam.position.set(Math.sin(yaw) * Math.cos(pitch) * dist, Math.sin(pitch) * dist, Math.cos(yaw) * Math.cos(pitch) * dist); cam.lookAt(0, 0, 0); r.render(scene, cam);
      var w = host.clientWidth, h = host.clientHeight;
      P.forEach(function (p) { tmp.copy(p.g.position).project(cam); p.el.style.left = ((tmp.x + 1) / 2 * w) + 'px'; p.el.style.top = ((1 - tmp.y) / 2 * h) + 'px'; p.el.style.display = tmp.z < 1 ? 'block' : 'none'; });
    }
    raf = requestAnimationFrame(loop); host.classList.add('ready');
    return { host: host, stop: function () { run = false; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); removeEventListener('pointerup', up); scene.traverse(function (o) { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); r.dispose(); } };
  }


  /* ---------------------------------------------------------------- Quiz me */
  // The same review flow as before (questions made from the student's notes, spaced repetition, "Not yet" /
  // "I knew it"), laid out as: today's practice, the live question, how each idea is holding, decks, ideas.
  function lvl(a, s) {
    if (s == null) return { k: 'none', t: a.T('cp.lv-none', 'No questions yet'), c: '#8A94A6' };
    return s >= 85 ? { k: 'm', t: a.T('cp.lv-m', 'Mastered'), c: '#2F7D32' } : s >= 70 ? { k: 's', t: a.T('cp.lv-s', 'Solid'), c: '#5B9E3A' } : s >= 50 ? { k: 'l', t: a.T('cp.lv-l', 'Learning'), c: '#C98A00' } : { k: 'w', t: a.T('cp.lv-w', 'Shaky'), c: '#D9534F' };
  }
  function liveCard(a, m) {
    var r = m.review, c = m.current, pos = r.i + 1, tot = r.ids.length, key = a.H.courseKey(c.course);
    var note = a.S.items.filter(function (i) { return i.id === c.noteId; })[0];
    var segs = r.ids.map(function (id, i) { var g = r.graded && r.graded[id]; return '<i class="' + (i < r.i ? (g === 0 ? 'no' : 'ok') : i === r.i ? 'cur' : '') + '"></i>'; }).join('');
    return '<section class="cp-qrun"><div class="cp-qtop"><button type="button" class="cp-btn" data-act="rv-close">' + a.esc(a.T('cp.stop', 'Stop')) + '</button><div class="cp-segs" role="progressbar" aria-valuemin="0" aria-valuemax="' + tot + '" aria-valuenow="' + r.i + '" aria-label="' + a.esc(a.T('rv-prog', 'Question {{i}} of {{n}}', { i: pos, n: tot })) + '">' + segs + '</div><span class="cp-qn">' + pos + ' / ' + tot + '</span></div>' +
      '<div class="cp-qcard" style="--c:' + a.colorOf(key) + '"><div class="cp-qmeta">' + (c.course ? '<span class="cp-dot" style="background:' + a.colorOf(key) + '"></span><b>' + a.esc(c.course) + '</b>' : '') + (note ? '<span>' + a.esc(a.T('rv-from', 'From your note “{{t}}”', { t: note.title || '' })) + '</span>' : '') + '</div>' +
      '<p class="cp-front">' + a.esc(c.front) + '</p>' + (r.shown ? '<div class="cp-back">' + a.esc(c.back) + '</div>' : '<p class="cp-muted">' + a.esc(a.T('cp.say-first', 'Say the answer to yourself first, then reveal it.')) + '</p>') +
      '<div class="cp-qacts">' + (r.shown
        ? '<button type="button" class="cp-grade no" data-act="rv-grade" data-v="0"><b>' + a.esc(a.T('rv-no', 'Not yet')) + '</b><small>' + a.esc(a.T('cp.no-sub', 'Comes back soon')) + '</small><kbd>1</kbd></button><button type="button" class="cp-grade ok" data-act="rv-grade" data-v="1"><b>' + a.esc(a.T('rv-yes', 'I knew it')) + '</b><small>' + a.esc(a.T('cp.ok-sub', 'Comes back later')) + '</small><kbd>2</kbd></button>'
        : '<button type="button" class="cp-btn pri cp-big" data-act="rv-show">' + a.esc(a.T('rv-show', 'Show answer')) + ' <kbd>Space</kbd></button>') + '</div></div></section>';
  }
  function learn(a, m) {
    if (!m.ready) return '<p class="cp-muted">' + a.esc(a.T('daily-off', 'Your timetable, Quiz me questions and weekly record arrive with the daily-learning update.')) + '</p>';
    var r = m.review, q = m.queue, rec = m.record;
    if (r && !r.finished && m.current) return liveCard(a, m);
    var wd = [a.T('wd.mo', 'Mo'), a.T('wd.tu', 'Tu'), a.T('wd.we', 'We'), a.T('wd.th', 'Th'), a.T('wd.fr', 'Fr'), a.T('wd.sa', 'Sa'), a.T('wd.su', 'Su')];
    var week = '<div class="cp-wk" role="img" aria-label="' + a.esc(a.T('rec-aria', 'Studied on {{n}} of 7 days this week', { n: rec.activeDays })) + '">' + rec.days.map(function (d, i) { return '<span class="' + (d.active ? 'on' : '') + (a.H.iso(new Date()) === d.iso ? ' today' : '') + '"><i></i>' + a.esc(wd[i]) + '</span>'; }).join('') + '</div>';
    var done = r && r.finished ? '<section class="cp-qdone" role="status"><div class="cp-ringn" style="--p:' + (r.n ? Math.round(r.right / r.n * 100) : 0) + '%"><b>' + r.right + '/' + r.n + '</b></div><div><h2>' + a.esc(a.T('rv-done', 'Done for today')) + '</h2><p>' + a.esc(a.T('rv-done-sub', '{{n}} questions, {{k}} remembered. The ones you missed come back tomorrow.', { n: r.n, k: r.right })) + '</p><button type="button" class="cp-btn" data-act="rv-close">' + a.esc(a.T('rv-close', 'Close')) + '</button></div></section>' : '';
    var hero = '<section class="cp-qhero"><div class="cp-qh-l"><span class="cp-k">' + a.esc(a.T('today-review', 'Today’s questions')) + '</span>' +
      (q.total ? '<h2><b>' + q.total + '</b> ' + a.esc(a.T('rv-cards', 'questions today')) + '</h2><p>' + a.esc(a.T('rv-time', 'About {{m}} min · {{d}} due again, {{f}} new', { m: q.minutes, d: q.due.length, f: q.fresh.length })) + '</p><button type="button" class="cp-btn pri cp-big" data-act="rv-start">' + a.ic('play', 16) + a.esc(a.T('rv-start', 'Start Quiz me')) + '</button>'
        : '<h2>' + a.esc(a.T('rv-none', 'No questions due today')) + '</h2><p>' + a.esc(m.cards ? a.T('rv-none-sub', 'You are up to date. New questions appear as you write notes.') : a.T('rv-first', 'Write a note with “Q:” and “A:” lines and it becomes a Quiz me question.')) + '</p>') +
      '</div><div class="cp-qh-r">' + week + '<div class="cp-figs"><span><b>' + rec.activeDays + '/7</b>' + a.esc(a.T('rec-days', 'days studied')) + '</span><span><b>' + rec.reviewed + '</b>' + a.esc(a.T('rec-cards', 'questions answered')) + '</span><span><b>' + (rec.recall == null ? '–' : rec.recall + '%') + '</b>' + a.esc(a.T('rec-recall', 'remembered')) + '</span></div></div></section>';
    var map = m.concepts.length ? '<div class="cp-mmap">' + m.concepts.map(function (c) { var L = lvl(a, c.strength); return '<div class="cp-mt" style="--lc:' + L.c + '"><span class="lv">' + a.esc(L.t) + '</span><b>' + a.esc(a.capWord(c.label)) + '</b><small>' + a.esc(c.courses.join(' · ') || a.T('no-course', 'No course')) + '</small><span class="mb"><i style="width:' + (c.strength || 0) + '%"></i></span></div>'; }).join('') + '</div>' +
      '<p class="cp-muted" style="margin-top:8px">' + a.esc(a.T('cp.mmap-how', 'How well each idea is holding, from your answers. Ideas come from #tags and [[links]] in your notes.')) + '</p>'
      : '<p class="cp-muted">' + a.esc(a.T('cx-none', 'Tag ideas in your notes with #tags or [[links]] and they connect here across courses.')) + '</p>';
    var exams = a.S.exams.map(function (x) { return { x: x, n: a.daysUntil(a.H.parseDay(x.exam_date)) }; }).filter(function (e) { return e.n >= 0; }).sort(function (p, s) { return p.n - s.n; });
    var decks = m.decks.map(function (d) {
      var ex = exams.filter(function (e) { return a.H.courseKey(e.x.course_code || e.x.title) === d.key; })[0];
      var pct = d.total ? Math.round(d.known / d.total * 100) : 0;
      return '<div class="cp-deck" style="--c:' + d.color + '"><div><b><span class="cp-dot" style="background:' + d.color + '"></span>' + a.esc(d.label) + '</b><small>' + a.esc(a.T('dk-line', '{{t}} questions · {{d}} today · {{k}} well known', { t: d.total, d: d.due, k: d.known })) + '</small>' +
        (ex ? '<small class="ex">' + a.esc(ex.n === 0 ? a.T('br.exam-today', 'Exam today') : a.T('cp.exam-in', '{{t}} in {{n}} days', { t: ex.x.title, n: ex.n })) + '</small>' : '') + '</div><span class="cp-pc">' + pct + '%<small>' + a.esc(a.T('cp.known', 'known')) + '</small></span></div>';
    }).join('');
    return done + hero +
      '<div class="cp-cols"><section class="cp-panel"><h2>' + a.esc(a.T('cp.mmap', 'How your ideas are holding')) + '</h2>' + map + '</section>' +
      '<section class="cp-panel"><h2>' + a.esc(a.T('decks', 'Your decks')) + '</h2>' + (decks ? '<div class="cp-decks">' + decks + '</div>' : '<p class="cp-muted">' + a.esc(a.T('rv-first', 'Write a note with “Q:” and “A:” lines and it becomes a Quiz me question.')) + '</p>') + '</section></div>' +
      '<div class="cp-cols"><section class="cp-panel"><h2>' + a.esc(a.T('ask-h', 'Ask your notes')) + '</h2>' + a.askBlock(m) + '</section>' +
      '<section class="cp-panel"><h2>' + a.esc(a.T('ideas', 'Question ideas from your notes')) + '</h2>' + (m.ideas.length ? a.ideasBlock(m) : '<p class="cp-muted">' + a.esc(a.T('cp.no-ideas', 'No new ideas right now.')) + '</p>') + a.formatHelp() + '</section></div>';
  }

  var views = {};
  Object.keys(G.views).forEach(function (k) { views[k] = G.views[k]; });
  views.overview = overview;
  views.courses = courses;
  views.learn = learn;

  window.StudyHQSkins.campus = { id: 'campus', name: 'Campus', palette: ['#0B6FAF', '#B45309', '#7A3E9D', '#2F7D32', '#C2185B', '#00838F', '#5D4037', '#3949AB'], css: css, shell: shell, views: views, after: after,
    // Names of the brain's six destinations, matching this skin's menu.
    brainNames: { learning: 'My courses', ai: 'Campus AI', practice: 'Quiz me', exams: 'Deadlines & exams', journey: 'My journey', together: 'Tutors' },
    // Where the six destinations sit on Home: left column Campus AI, My courses, Tutors; right column Quiz me, Deadlines, My journey.
    brainLayout: { cls: 'shqb-wide', scale: 0.8, gridInside: true, phoneTop: 205, phoneScale: 0.66, pos: { ai: [0.19, 0.3], learning: [0.13, 0.5], together: [0.19, 0.7], practice: [0.81, 0.3], exams: [0.87, 0.5], journey: [0.81, 0.7] } },
    brainKeys: { learning: 'cp.courses', ai: 'cp.ai', practice: 'nav.quiz', exams: 'cp.deadlines', journey: 'br.journey', together: 'cp.tutors' } };
})();

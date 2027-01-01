/* ============================================================
   Magd ERP v3.8.0 — magd-ux.js
   UI/UX Upgrade Suite (All 5 Pillars):
   1) Speed & Focus: Ctrl+K Command Palette, Focus Mode,
      POS Above-the-Fold + Sticky Checkout Bar, E-Pay Quick Presets
   2) Modern SaaS Feel: IBM Plex Sans Arabic + tabular-nums,
      Daily Brief action card, Smart Empty States, Soft-UI tokens,
      Non-blocking Toast w/ Undo + Styled Confirm/Alert
   3) Error-Prevention: Live "Before You Save" Δ preview on #yf,
      subtle 8px limit dot on [data-wal], Web Audio subtle chimes
   4) Thumb-First Mobile: Single synced Bottom Nav, #yf clean grid,
      Quick Amount Chips (+50/+100/+500/+1000), Bottom Sheet modals,
      touch-target polish, online/offline status pill
   5) Domain UX: Pro WhatsApp Share Modal, Font Scale control,
      Staff Onboarding Checklist, End-of-Day PNG Summary Card
   ============================================================ */
(function () {
  'use strict';

  var VER = '3.8.0';
  var K_FOCUS = 'magd_ux_focus';
  var K_FONT = 'magd_ux_font';
  var K_SOUND = 'magd_ux_sound';
  var K_ONB = 'magd_ux_onboard_hide';
  var K_POS_EXTRA = 'magd_pos_extra_open';

  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, String(v)); } catch (e) {} }
  function esc(x) {
    return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function normAr(s) {
    return String(s || '').toLowerCase()
      .replace(/[\u064B-\u065F\u0670]/g, '')
      .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
      .replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').trim();
  }
  function num(x) { var n = +x; return Number.isFinite(n) ? n : 0; }
  function fmtMoney(x) {
    var v = Math.round(num(x) * 100) / 100;
    var cur = (typeof window !== 'undefined' && window.__mdxCur) ? window.__mdxCur : 'ج';
    var sign = v < 0 ? '-' : '';
    var abs = Math.abs(v).toLocaleString('en-US', { maximumFractionDigits: 2 });
    return '\u2066' + sign + abs + '\u2069 ' + cur;
  }
  function safeUrl(u) {
    return /^https:\/\//i.test(String(u || '')) ? String(u) : '';
  }

  /* ---------- Web Audio subtle offline chime ---------- */
  function beep(kind) {
    if (lsGet(K_SOUND, '0') !== '1') return;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      var ctx = window.__uxAudioCtx || (window.__uxAudioCtx = new AC());
      if (ctx.state === 'suspended') ctx.resume();
      var osc = ctx.createOscillator();
      var g = ctx.createGain();
      osc.connect(g); g.connect(ctx.destination);
      if (kind === 'warn') {
        osc.type = 'triangle'; osc.frequency.setValueAtTime(280, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(210, ctx.currentTime + 0.14);
        g.gain.setValueAtTime(0.06, ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.16);
        osc.start(); osc.stop(ctx.currentTime + 0.17);
      } else {
        osc.type = 'sine'; osc.frequency.setValueAtTime(587.33, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.08);
        g.gain.setValueAtTime(0.05, ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);
        osc.start(); osc.stop(ctx.currentTime + 0.15);
      }
    } catch (e) {}
  }

  /* ---------- Offline-first Arabic font stack (strict CSP safe, zero external requests) ---------- */
  function injectFont() {
    // Intentionally skips external fonts.googleapis.com link to stay 100% compliant
    // with the app's strict CSP (style-src 'self' 'unsafe-inline') and offline-first mode.
  }

  /* ---------- Design System & Responsive Polish CSS ---------- */
  function injectCSS() {
    if (document.getElementById('uxStyle')) return;
    var st = document.createElement('style');
    st.id = 'uxStyle';
    st.textContent = [
      '/* Magd ERP v3.8.0 UX Layer */',
      ':root{--ux-font:"IBM Plex Sans Arabic",system-ui,-apple-system,"Segoe UI",Tahoma,Arial,sans-serif}',
      'body{font-family:var(--ux-font)!important;font-variant-numeric:tabular-nums}',
      'html[data-ux-font="lg"] body{font-size:16px}',
      'html[data-ux-font="xl"] body{font-size:17.5px}',
      'table td,table th,.stat b,.kpi b,.num,.bi-num,.cbi-num{font-variant-numeric:tabular-nums}',
      /* Crisp Light Mode borders & hero contrast */
      'html:not([data-theme="dark"]) input,html:not([data-theme="dark"]) select,html:not([data-theme="dark"]) textarea{border-color:#cbd5e1}',
      'html:not([data-theme="dark"]) input:focus,html:not([data-theme="dark"]) select:focus{border-color:var(--pri);box-shadow:0 0 0 3px rgba(13,148,136,.15)}',
      '.pay-hero,.mdx-hero{color:#fff!important}',
      '.pay-hero .mut,.pay-hero small,.mdx-hero .mut{color:rgba(255,255,255,.88)!important}',
      /* Clean wallet status dot (NO progress bars on compact cards) */
      '[data-wal]{position:relative!important}',
      '.ux-wdot{position:absolute;top:6px;inset-inline-start:6px;width:8px;height:8px;border-radius:50%;box-shadow:0 0 0 2px rgba(0,0,0,.15)}',
      '.ux-wdot.ok{background:#10b981}.ux-wdot.warn{background:#f59e0b}.ux-wdot.bad{background:#ef4444}',
      /* Wallet column pills larger touch targets */
      '[data-wcols]{min-height:30px!important;min-width:34px!important;padding:4px 10px!important;font-size:12px!important}',
      /* Header utility pills */
      '.ux-hdr-pill{display:inline-flex;align-items:center;gap:4px;font-size:11.5px!important;font-weight:600;padding:5px 9px!important;border-radius:999px!important;white-space:nowrap}',
      '#uxNetDot{display:inline-flex;align-items:center;gap:4px;padding:4px 8px;border-radius:999px;font-size:11px;font-weight:700;border:1px solid var(--bd);background:var(--card);color:var(--tx);cursor:pointer;white-space:nowrap}',
      '#uxNetDot .d{width:7px;height:7px;border-radius:50%;background:#10b981}',
      '#uxNetDot.off .d{background:#f59e0b}',
      /* Focus Mode hides analytical clutter & enlarges primary buttons */
      'html[data-ux-focus="1"] #hdrBiBtn,html[data-ux-focus="1"] #hdrCbiBtn,html[data-ux-focus="1"] #uxDailyBrief,html[data-ux-focus="1"] #uxOnboard{display:none!important}',
      'html[data-ux-focus="1"] nav#nav button[data-t="pdb"],html[data-ux-focus="1"] nav#nav button[data-t="cc"],html[data-ux-focus="1"] nav#nav button[data-t="dash"],html[data-ux-focus="1"] nav#nav button[data-t="kdb"]{opacity:.55}',
      'html[data-ux-focus="1"] .btn{min-height:42px}',
      '#hdrFocusBtn.on{background:var(--pri)!important;color:#fff!important;border-color:var(--pri)!important}',
      /* Daily Brief action card */
      '#uxDailyBrief{background:var(--card);border:1px solid var(--bd);border-inline-start:4px solid var(--pri);border-radius:14px;padding:8px 12px;margin-bottom:10px;display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
      '#uxDailyBrief.ux-db-closed{background:transparent;border:0;padding:0;margin:0 0 8px;display:block}',
      '#uxBriefTgl{width:auto!important;flex:0 0 auto!important;border-radius:999px!important;padding:5px 12px!important;min-height:32px!important;font-size:12px!important}',
      '#uxDailyBrief .ux-db-title{font-weight:800;font-size:12.5px;color:var(--tx);display:flex;align-items:center;gap:6px;white-space:nowrap}',
      '#uxDailyBrief .ux-db-pills{display:flex;gap:6px;flex-wrap:wrap;flex:1;min-width:200px}',
      '.ux-chip{display:inline-flex;align-items:center;gap:5px;padding:5px 10px;border-radius:999px;font-size:11.5px;font-weight:600;border:1px solid var(--bd);background:var(--surf-2,rgba(148,163,184,.1));color:var(--tx);cursor:pointer;transition:transform .12s,border-color .12s}',
      '.ux-chip:hover{transform:translateY(-1px);border-color:var(--pri)}',
      '.ux-chip.warn{border-color:#f59e0b;color:#f59e0b;background:rgba(245,158,11,.10)}',
      '.ux-chip.bad{border-color:#ef4444;color:#ef4444;background:rgba(239,68,68,.10)}',
      '.ux-chip.ok{border-color:#10b981;color:#10b981;background:rgba(16,185,129,.10)}',
      /* Onboarding Checklist */
      '#uxOnboard{background:var(--card);border:1px dashed var(--pri);border-radius:14px;padding:10px 12px;margin-bottom:10px}',
      '.ux-onb-row{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}',
      '.ux-onb-step{flex:1;min-width:165px;padding:8px 10px;border-radius:10px;border:1px solid var(--bd);background:var(--surf-2,rgba(148,163,184,.06));cursor:pointer;display:flex;align-items:center;gap:7px;font-size:12px}',
      '.ux-onb-step.done{border-color:#10b981;background:rgba(16,185,129,.08)}',
      /* Inline Backup Strip (NEVER covers buttons or forms) */
      '#bkb.ux-inline-bk{position:static!important;margin:0 0 10px!important;box-shadow:none!important;background:var(--card)!important;color:var(--tx)!important;border:1px solid #f59e0b!important;border-inline-start:4px solid #f59e0b!important}',
      '#bkb.ux-inline-bk #bklater{color:var(--tx)!important;background:transparent!important;border-color:var(--bd)!important}',
      /* #yf — 8 boxes side-by-side on Desktop + sleek hover/focus motion */
      '@keyframes uxYfCardIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}',
      '.card:has(#yf){animation:uxYfCardIn .32s cubic-bezier(.22,1,.36,1) both}',
      '#yf{display:grid!important;grid-template-columns:repeat(8,minmax(0,1fr))!important;gap:8px!important;align-items:stretch}',
      '#yf > .full,#yf > #lmn,#yf > #ypmHint,#yf > #ycr,#yf > #uxYfPreview{grid-column:1 / -1!important}',
      '#yf > label:not(:has(input[type="checkbox"])){grid-column:span 1!important;min-width:0!important;margin:0!important;font-size:11.5px;display:flex!important;flex-direction:column!important;justify-content:space-between!important;gap:6px!important;padding:9px 8px!important;border-radius:12px!important;border:1px solid var(--bd)!important;background:var(--surf-2,rgba(148,163,184,.06))!important;transition:transform .18s cubic-bezier(.22,1,.36,1),border-color .18s ease,box-shadow .18s ease,background-color .18s ease!important}',
      '#yf > label:not(:has(input[type="checkbox"])):hover{transform:translateY(-2px);border-color:rgba(13,148,136,.55)!important;box-shadow:0 6px 18px rgba(13,148,136,.14)!important}',
      '#yf > label:not(:has(input[type="checkbox"])):focus-within{transform:translateY(-2px);border-color:var(--pri)!important;box-shadow:0 0 0 3px rgba(13,148,136,.18),0 8px 20px rgba(13,148,136,.16)!important;background:var(--card)!important}',
      '#yf label select,#yf label input:not([type="checkbox"]){width:100%!important;min-width:0!important;min-height:40px!important;padding:6px 8px!important;font-size:12.5px!important;border-radius:9px!important;transition:border-color .16s ease,background-color .16s ease}',
      '#yf label input[type="checkbox"]{width:18px!important;height:18px!important;min-height:18px!important;min-width:18px!important;flex:0 0 auto!important;accent-color:var(--pri);cursor:pointer}',
      '#yf label:has(input[type="checkbox"]){order:20;grid-column:span 4!important;display:flex!important;flex-direction:row!important;align-items:center!important;justify-content:flex-start!important;gap:7px!important;cursor:pointer;min-height:38px}',
      '#yf > #ypv{display:none!important}',
      '#yf > #opsLossWarn{order:18;grid-column:1 / -1!important}',
      '#yf > #uxYfPreview{order:19}',
      '#yf > .full:has(button:not([type="button"])){order:21;grid-column:span 4!important;display:flex!important;justify-content:flex-end!important;align-items:center!important;margin:0!important}',
      '#yf > .full:has(button:not([type="button"])) button{min-width:140px;min-height:42px;transition:transform .16s cubic-bezier(.22,1,.36,1),box-shadow .16s ease}',
      '#yf > .full:has(button:not([type="button"])) button:hover{transform:translateY(-1px);box-shadow:0 8px 20px rgba(13,148,136,.28)}',
      '#yf > .full:has(button:not([type="button"])) button:active{transform:scale(.97)}',
      '#ypmHint{display:block!important;text-align:right;line-height:1.45!important;padding:6px 10px!important;font-size:11.5px!important}',
      '#lmn{font-size:11.5px!important;line-height:1.45!important}',
      '.ux-pre-btn{border:1px solid var(--bd);background:var(--surf-2,rgba(148,163,184,.08));color:var(--tx);border-radius:999px;padding:4px 10px;font-size:11.5px;font-weight:700;cursor:pointer;min-height:30px;transition:all .14s ease}',
      '.ux-pre-btn:hover{border-color:var(--pri);color:var(--pri)}',
      /* Live "Before You Save" Impact Preview — slim 1-row bar with crisp short labels */
      '#uxYfPreview{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;padding:5px 6px;border-radius:10px;border:1px solid var(--bd);background:var(--surf-2,rgba(148,163,184,.08))}',
      '.ux-pv-box{padding:5px 6px;border-radius:7px;background:var(--card);border:1px solid var(--bd);text-align:center;transition:transform .16s ease,border-color .16s ease}',
      '.ux-pv-box:hover{transform:translateY(-1px);border-color:rgba(13,148,136,.4)}',
      '.ux-pv-box small{display:block;font-size:10.5px;color:var(--mut);margin-bottom:1px;white-space:nowrap}',
      '.ux-pv-box b{display:block;font-size:12.5px;font-variant-numeric:tabular-nums;white-space:nowrap}',
      '.ux-pv-box.pos b{color:#10b981}.ux-pv-box.neg b{color:#ef4444}.ux-pv-box.zero b{color:var(--mut)}',
      /* Copy button in #yf card header */
      '#uxYfCopyBtn{transition:transform .14s ease,border-color .14s ease,color .14s ease}',
      '#uxYfCopyBtn:hover{transform:translateY(-1px);border-color:var(--pri)!important;color:var(--pri)!important}',
      '#uxYfCopyBtn:active{transform:scale(.96)}',
      '@media (prefers-reduced-motion:reduce){.card:has(#yf),#yf > label,.ux-pv-box,#uxYfCopyBtn,#yf button{animation:none!important;transition:none!important;transform:none!important}}',
      /* POS Smart Cart Empty State & Sticky Mobile Bar */
      '#uxCartEmpty{border:1.5px dashed var(--bd);border-radius:12px;padding:18px 14px;text-align:center;color:var(--mut);margin-top:8px;background:var(--card)}',
      '#uxStickyCart{display:none;position:fixed;bottom:64px;inset-inline:12px;z-index:9970;background:linear-gradient(135deg,#0f766e,#0d9488);color:#fff;border-radius:14px;padding:10px 14px;box-shadow:0 10px 26px rgba(15,118,110,.4);align-items:center;justify-content:space-between;gap:10px;cursor:pointer;font-weight:700;font-size:13.5px}',
      '#uxStickyCart .ux-sc-cta{background:#fff;color:#0f766e;border-radius:999px;padding:5px 12px;font-size:12px;font-weight:800;white-space:nowrap}',
      /* POS compact collapsible top strip */
      '#uxPosExtraBar{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:8px}',
      /* Command Palette (Ctrl+K) */
      '#uxCmdOv{position:fixed;inset:0;z-index:10020;background:rgba(2,6,23,.62);backdrop-filter:blur(4px);display:flex;align-items:flex-start;justify-content:center;padding:8vh 14px 14px}',
      '#uxCmdBox{width:min(620px,100%);background:var(--card);color:var(--tx);border:1px solid var(--bd);border-radius:16px;box-shadow:0 24px 60px rgba(0,0,0,.45);overflow:hidden}',
      '#uxCmdBox input{width:100%;border:0;border-bottom:1px solid var(--bd);border-radius:0;padding:14px 16px;font-size:15px;background:transparent;color:var(--tx);outline:none;box-shadow:none}',
      '#uxCmdList{max-height:56vh;overflow-y:auto;padding:6px}',
      '.ux-cmd-item{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:10px;cursor:pointer;font-size:13.5px;border:0;background:transparent;color:var(--tx);width:100%;text-align:right}',
      '.ux-cmd-item:hover,.ux-cmd-item.on{background:rgba(13,148,136,.14);color:var(--pri)}',
      '.ux-cmd-item small{margin-inline-start:auto;color:var(--mut);font-size:11px;white-space:nowrap}',
      /* Non-blocking Toast w/ Undo */
      '#uxToastWrap{position:fixed;bottom:20px;inset-inline-start:20px;z-index:10030;display:flex;flex-direction:column;gap:8px;max-width:min(360px,calc(100vw - 24px))}',
      '.ux-toast{background:var(--card);color:var(--tx);border:1px solid var(--bd);border-inline-start:4px solid var(--pri);border-radius:12px;padding:10px 12px;box-shadow:0 12px 28px rgba(0,0,0,.28);display:flex;align-items:center;gap:10px;font-size:13px;animation:uxSlideIn .2s ease}',
      '.ux-toast.warn{border-inline-start-color:#f59e0b}.ux-toast.bad{border-inline-start-color:#ef4444}.ux-toast.ok{border-inline-start-color:#10b981}',
      '@keyframes uxSlideIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}',
      /* Generic UX Modal / Bottom Sheet on mobile */
      '.ux-ov{position:fixed;inset:0;z-index:10025;background:rgba(2,6,23,.58);backdrop-filter:blur(3px);display:flex;align-items:center;justify-content:center;padding:16px}',
      '.ux-md{width:min(520px,100%);max-height:88vh;overflow:auto;background:var(--card);color:var(--tx);border:1px solid var(--bd);border-radius:16px;padding:16px;box-shadow:0 24px 60px rgba(0,0,0,.4)}',
      '.ux-md h3{margin:0 0 8px;font-size:16px}',
      /* Mobile Ergonomics (<= 720px) */
      '@media (max-width:720px){',
      '  nav#nav{display:flex!important;overflow-x:auto!important;-webkit-overflow-scrolling:touch;scrollbar-width:none;gap:5px!important;padding:6px 4px!important}',
      '  nav#nav::-webkit-scrollbar{display:none}',
      '  nav#nav button{flex:0 0 auto!important}',
      '  #mBotNav{display:flex!important;padding-bottom:calc(6px + env(safe-area-inset-bottom,0px))!important}',
      '  #mBotNav button{min-height:48px!important;font-size:11px!important}',
      '  #mBotNav button small{font-size:11px!important}',
      '  #mBotNav button.on{background:rgba(13,148,136,.12)!important;color:var(--pri)!important;font-weight:700}',
      '  .top{gap:5px!important;margin-bottom:8px!important}',
      '  .top h1{font-size:15.5px!important}',
      '  #hb{flex-wrap:wrap!important}',
      '  .btn,.btn.sm,button.btn{min-height:38px}',
      '  #yf{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:7px!important}',
      '  #yf > label:not(:has(input[type="checkbox"])){padding:7px!important}',
      '  #yf label:has(input[type="checkbox"]){grid-column:1 / 2!important;font-size:11px!important}',
      '  #yf > .full:has(button:not([type="button"])){grid-column:2 / 3!important}',
      '  #yf > .full:has(button:not([type="button"])) button{width:100%!important;min-width:0!important}',
      '  #uxYfPreview{grid-template-columns:repeat(4,minmax(0,1fr))!important;gap:4px!important;padding:4px!important}',
      '  .ux-pv-box small{font-size:9.5px!important}',
      '  .ux-pv-box b{font-size:11px!important}',
      '  .ux-ov{align-items:flex-end!important;padding:0!important}',
      '  .ux-md,.ov > .md,.ov > .card{border-radius:20px 20px 0 0!important;max-height:90vh!important;width:100%!important;margin:0!important;padding-bottom:calc(16px + env(safe-area-inset-bottom,0px))!important}',
      '  .ux-md::before{content:"";display:block;width:40px;height:4px;border-radius:9px;background:var(--bd);margin:-6px auto 12px}',
      '  #uxStickyCart.show{display:flex!important}',
      '  #uxToastWrap{bottom:78px!important;inset-inline:12px!important;max-width:none!important}',
      '  #updBtn{bottom:70px!important;top:auto!important}',
      '  .ux-pre-btn{min-height:36px!important;padding:6px 12px!important;font-size:12px!important}',
      '  /* Responsive Customer Table -> Clean Cards */',
      '  .ux-mob-cards thead{display:none}',
      '  .ux-mob-cards tbody tr{display:grid;grid-template-columns:1fr auto;gap:4px 8px;padding:10px;border:1px solid var(--bd);border-radius:12px;margin-bottom:8px;background:var(--card)}',
      '  .ux-mob-cards tbody td{border:0!important;padding:2px 0!important;display:flex;align-items:center;gap:4px;font-size:12.5px}',
      '  .ux-mob-cards tbody td:last-child{grid-column:1 / -1;justify-content:flex-start;flex-wrap:wrap;margin-top:4px;padding-top:6px!important;border-top:1px dashed var(--bd)!important}',
      '}',
      '@media (min-width:721px) and (max-width:1099px){#yf{grid-template-columns:repeat(4,minmax(0,1fr))!important}#yf label:has(input[type="checkbox"]),#yf > .full:has(button:not([type="button"])){grid-column:span 2!important}}'
    ].join('\n');
    document.head.appendChild(st);
  }

  /* ---------- Apply persisted prefs ---------- */
  function applyPrefs() {
    var root = document.documentElement;
    if (lsGet(K_FOCUS, '0') === '1') root.setAttribute('data-ux-focus', '1');
    else root.removeAttribute('data-ux-focus');
    var fs = lsGet(K_FONT, 'md');
    if (fs && fs !== 'md') root.setAttribute('data-ux-font', fs);
    else root.removeAttribute('data-ux-font');
    var fb = document.getElementById('hdrFocusBtn');
    if (fb) fb.classList.toggle('on', lsGet(K_FOCUS, '0') === '1');
  }

  /* ---------- Non-blocking Toast (with optional Undo) ---------- */
  function ensureToastWrap() {
    var w = document.getElementById('uxToastWrap');
    if (!w) { w = document.createElement('div'); w.id = 'uxToastWrap'; w.setAttribute('aria-live', 'polite'); document.body.appendChild(w); }
    return w;
  }
  function uxToast(msg, opts) {
    opts = opts || {};
    var w = ensureToastWrap();
    var el = document.createElement('div');
    el.className = 'ux-toast ' + (opts.type || '');
    var sp = document.createElement('span');
    sp.style.flex = '1';
    sp.textContent = String(msg || '');
    el.appendChild(sp);
    if (typeof opts.onUndo === 'function') {
      var u = document.createElement('button');
      u.type = 'button';
      u.className = 'btn sm';
      u.style.cssText = 'min-height:28px;padding:3px 9px;font-size:11.5px';
      u.textContent = opts.undoLabel || '↩️ تراجع';
      u.onclick = function () { try { opts.onUndo(); } catch (e) {} el.remove(); };
      el.appendChild(u);
    }
    var x = document.createElement('button');
    x.type = 'button';
    x.setAttribute('aria-label', 'إغلاق');
    x.style.cssText = 'border:0;background:transparent;color:var(--mut);cursor:pointer;font-size:14px;padding:0 3px';
    x.textContent = '✕';
    x.onclick = function () { el.remove(); };
    el.appendChild(x);
    w.appendChild(el);
    var ms = opts.duration || (opts.onUndo ? 5500 : 3400);
    setTimeout(function () { if (el.parentNode) el.remove(); }, ms);
    return el;
  }

  /* ---------- Styled In-App Confirm & Alert ---------- */
  function uxConfirm(message, title) {
    return new Promise(function (resolve) {
      var ov = document.createElement('div'); ov.className = 'ux-ov ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
      ov.innerHTML = '<div class="ux-md"><h3>' + esc(title || 'تأكيد الإجراء') + '</h3>' +
        '<p style="margin:6px 0 14px;font-size:13.5px;line-height:1.6">' + esc(message) + '</p>' +
        '<div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap">' +
        '<button type="button" class="btn g sm" data-ux="no">إلغاء</button>' +
        '<button type="button" class="btn sm" data-ux="yes">تأكيد</button></div></div>';
      document.body.appendChild(ov);
      var done = function (v) { ov.remove(); resolve(v); };
      ov.querySelector('[data-ux="yes"]').onclick = function () { done(true); };
      ov.querySelector('[data-ux="no"]').onclick = function () { done(false); };
      ov.onclick = function (e) { if (e.target === ov) done(false); };
    });
  }
  function uxConfirmPro(opts) {
    opts = opts || {};
    return new Promise(function (resolve) {
      var ov = document.createElement('div'); ov.className = 'ux-ov ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
      var rows = Array.isArray(opts.lines) && opts.lines.length
        ? '<div style="margin:8px 0 12px;padding:8px 10px;border-radius:10px;background:var(--surf-2,rgba(148,163,184,.08));border:1px solid var(--bd);display:grid;gap:4px;font-size:12.5px">' +
          opts.lines.map(function (ln) {
            return '<div style="display:flex;justify-content:space-between;gap:8px"><span class="mut">' + esc(ln[0]) + '</span><b' + (ln[2] ? ' class="' + esc(ln[2]) + '"' : '') + '>' + esc(ln[1]) + '</b></div>';
          }).join('') + '</div>'
        : '';
      var okCls = opts.danger ? 'btn d sm' : 'btn sm';
      ov.innerHTML = '<div class="ux-md" style="width:min(410px,100%)"><h3>' + esc(opts.title || 'تأكيد الإجراء') + '</h3>' +
        (opts.message ? '<p style="margin:6px 0 10px;font-size:13.5px;line-height:1.6">' + esc(opts.message) + '</p>' : '') +
        rows +
        '<div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap">' +
        '<button type="button" class="btn g sm" data-ux="no">' + esc(opts.cancelText || 'إلغاء') + '</button>' +
        '<button type="button" class="' + okCls + '" data-ux="yes">' + esc(opts.okText || 'تأكيد') + '</button></div></div>';
      document.body.appendChild(ov);
      var onKey = function (e) { if (e.key === 'Escape') { e.preventDefault(); done(false); } };
      var done = function (v) { document.removeEventListener('keydown', onKey); ov.remove(); resolve(v); };
      document.addEventListener('keydown', onKey);
      ov.querySelector('[data-ux="yes"]').onclick = function () { done(true); };
      ov.querySelector('[data-ux="no"]').onclick = function () { done(false); };
      ov.onclick = function (e) { if (e.target === ov) done(false); };
      setTimeout(function () { try { ov.querySelector('[data-ux="yes"]').focus(); } catch (e) {} }, 25);
    });
  }
  function uxPrompt(message, defaultValue, title) {
    return new Promise(function (resolve) {
      var ov = document.createElement('div'); ov.className = 'ux-ov ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
      ov.innerHTML = '<div class="ux-md" style="width:min(400px,100%)"><h3>' + esc(title || 'إدخال') + '</h3>' +
        '<p style="margin:6px 0 10px;font-size:13.5px;line-height:1.6">' + esc(message || '') + '</p>' +
        '<input type="text" data-ux="in" value="' + esc(defaultValue == null ? '' : defaultValue) + '" style="width:100%;margin-bottom:12px">' +
        '<div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap">' +
        '<button type="button" class="btn g sm" data-ux="no">إلغاء</button>' +
        '<button type="button" class="btn sm" data-ux="yes">حفظ</button></div></div>';
      document.body.appendChild(ov);
      var inp = ov.querySelector('[data-ux="in"]');
      var done = function (v) { ov.remove(); resolve(v); };
      ov.querySelector('[data-ux="yes"]').onclick = function () { done(inp.value); };
      ov.querySelector('[data-ux="no"]').onclick = function () { done(null); };
      ov.onclick = function (e) { if (e.target === ov) done(null); };
      inp.onkeydown = function (e) {
        if (e.key === 'Enter') { e.preventDefault(); done(inp.value); }
        else if (e.key === 'Escape') { e.preventDefault(); done(null); }
      };
      setTimeout(function () { try { inp.focus(); inp.select(); } catch (e) {} }, 25);
    });
  }
  function uxUndo(message, undoFn, ms) {
    return uxToast(message, { type: 'info', onUndo: undoFn, duration: ms || 6000 });
  }
  window.uxConfirmPro = uxConfirmPro;
  window.uxPrompt = uxPrompt;
  window.uxUndo = uxUndo;
  if (!window.__origAlert && typeof window.alert === 'function') window.__origAlert = window.alert.bind(window);
  window.alert = function (msg) {
    var s = String(msg == null ? '' : msg).trim();
    if (!s) return;
    var tp = /خطأ|فشل|لا يمكن|غير مسموح|مرفوض|تجاوز|مفقود|غير صحيح/.test(s) ? 'bad'
      : /تنبيه|تحذير|انتبه|اختر|اكتب|لازم|فاضي|مطلوب|أدخل/.test(s) ? 'warn'
      : /تم |نجح|✅|حُفظ|اتحفظ/.test(s) ? 'ok' : '';
    uxToast(s, { type: tp, duration: Math.min(6500, Math.max(2800, s.length * 55)) });
  };

  /* ---------- Pillar 1: Global Command Palette (Ctrl+K) ---------- */
  function buildCmdItems() {
    var items = [];
    // Tabs
    try {
      (typeof tabs !== 'undefined' ? tabs : []).forEach(function (t) {
        if (!t || !t[0]) return;
        items.push({ grp: 'صفحة', icon: t[1] || '📄', title: t[2] || t[0], sub: 'تبويب رئيسي', run: function () { if (typeof go === 'function') go(t[0]); } });
      });
    } catch (e) {}
    // Tools (TL2)
    try {
      (typeof TL2 !== 'undefined' ? TL2 : []).forEach(function (t) {
        if (!t || !t[0]) return;
        items.push({ grp: 'أداة', icon: t[1] || '⚙️', title: t[2] || t[0], sub: 'أداة / تقرير', run: function () {
          try { if (typeof TOOL !== 'undefined') TOOL = t[0]; if (typeof go === 'function') go('tools'); else { tab = 'tools'; render(); } } catch (e) {}
        } });
      });
    } catch (e) {}
    // Quick Actions
    items.push(
      { grp: 'إجراء سريع', icon: '🎯', title: 'تبديل وضع تركيز الكاشير', sub: 'إخفاء/إظهار التحليلات', run: toggleFocusMode },
      { grp: 'إجراء سريع', icon: '📸', title: 'صورة ملخص نهاية اليوم للمدير', sub: 'تصدير PNG للواتساب', run: exportEodImage },
      { grp: 'إجراء سريع', icon: '📲', title: 'رسالة واتساب احترافية', sub: 'فاتورة / دين / إيصال', run: function () { openWaModal(); } },
      { grp: 'إجراء سريع', icon: '🔊', title: 'تبديل صوت التنبيهات', sub: lsGet(K_SOUND, '0') === '1' ? 'مفعّل حالياً' : 'موقّف حالياً', run: toggleSound },
      { grp: 'إجراء سريع', icon: '🔤', title: 'تغيير حجم الخط', sub: 'عادي / مريح / كبير', run: openSettingsQuick }
    );
    // Wallets
    try {
      var wls = (typeof PV !== 'undefined' && Array.isArray(PV)) ? PV : [];
      wls.forEach(function (w) {
        items.push({ grp: 'محفظة', icon: '👛', title: w, sub: 'فتح الدفع', run: function () { if (typeof go === 'function') go('pay'); } });
      });
    } catch (e) {}
    // Customers (top 80)
    try {
      ((S && S.customers) || []).slice(0, 80).forEach(function (c) {
        if (!c || !c.name) return;
        items.push({ grp: 'عميل', icon: '👤', title: c.name, sub: (c.phone || c.area || 'عميل'), run: function () {
          if (typeof go === 'function') go('cust');
          setTimeout(function () {
            var inp = document.getElementById('cq');
            if (inp) { inp.value = c.name; inp.dispatchEvent(new Event('input', { bubbles: true })); }
          }, 80);
        } });
      });
    } catch (e) {}
    // Products (top 80)
    try {
      ((S && S.products) || []).slice(0, 80).forEach(function (p) {
        if (!p || !p.name) return;
        items.push({ grp: 'منتج', icon: '📦', title: p.name, sub: 'مخزون: ' + (p.qty || 0), run: function () {
          if (typeof go === 'function') go('sale');
          setTimeout(function () {
            var inp = document.getElementById('pq');
            if (inp) { inp.value = p.name; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.focus(); }
          }, 80);
        } });
      });
    } catch (e) {}
    return items;
  }

  function openCmdPalette() {
    var old = document.getElementById('uxCmdOv');
    if (old) { old.remove(); return; }
    var all = buildCmdItems();
    var ov = document.createElement('div');
    ov.id = 'uxCmdOv'; ov.className = 'ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
    ov.innerHTML = '<div id="uxCmdBox">' +
      '<input id="uxCmdIn" type="search" autocomplete="off" placeholder="🔍 ابحث عن صفحة، أداة (ربح/سيولة/BI)، عميل، منتج، أو محفظة...">' +
      '<div id="uxCmdList"></div>' +
      '<div style="padding:7px 14px;border-top:1px solid var(--bd);font-size:11px;color:var(--mut);display:flex;justify-content:space-between"><span>↑↓ للتنقل · Enter للفتح · Esc للإغلاق</span><span>Ctrl+K</span></div></div>';
    document.body.appendChild(ov);
    var inp = ov.querySelector('#uxCmdIn');
    var list = ov.querySelector('#uxCmdList');
    var shown = [], idx = 0;

    function draw() {
      var q = normAr(inp.value);
      shown = q ? all.filter(function (it) {
        return normAr(it.title + ' ' + it.sub + ' ' + it.grp).indexOf(q) !== -1;
      }).slice(0, 24) : all.slice(0, 16);
      if (idx >= shown.length) idx = 0;
      if (!shown.length) {
        list.innerHTML = '<div style="padding:20px;text-align:center;color:var(--mut);font-size:13px">مفيش نتائج مطابقة لـ «' + esc(inp.value) + '»</div>';
        return;
      }
      list.innerHTML = shown.map(function (it, i) {
        return '<button type="button" class="ux-cmd-item ' + (i === idx ? 'on' : '') + '" data-ci="' + i + '">' +
          '<span style="font-size:17px">' + it.icon + '</span>' +
          '<b>' + esc(it.title) + '</b>' +
          '<small>' + esc(it.grp) + (it.sub ? ' · ' + esc(it.sub) : '') + '</small></button>';
      }).join('');
      list.querySelectorAll('[data-ci]').forEach(function (b) {
        b.onclick = function () { var it = shown[+b.dataset.ci]; ov.remove(); if (it && it.run) it.run(); };
      });
    }
    inp.oninput = function () { idx = 0; draw(); };
    inp.onkeydown = function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); idx = Math.min(shown.length - 1, idx + 1); draw(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); idx = Math.max(0, idx - 1); draw(); }
      else if (e.key === 'Enter' && shown[idx]) { e.preventDefault(); var it = shown[idx]; ov.remove(); it.run(); }
    };
    ov.onclick = function (e) { if (e.target === ov) ov.remove(); };
    draw();
    setTimeout(function () { try { inp.focus(); } catch (e) {} }, 30);
  }

  /* ---------- Pillar 1 & 5: Focus Mode / Sound / Font Quick Menu ---------- */
  function toggleFocusMode() {
    var next = lsGet(K_FOCUS, '0') === '1' ? '0' : '1';
    lsSet(K_FOCUS, next);
    applyPrefs();
    uxToast(next === '1' ? '🎯 تم تفعيل وضع تركيز الكاشير' : '↩️ رجعنا للوضع الكامل', { type: 'ok' });
  }
  function toggleSound() {
    var next = lsGet(K_SOUND, '0') === '1' ? '0' : '1';
    lsSet(K_SOUND, next);
    if (next === '1') beep('ok');
    uxToast(next === '1' ? '🔊 تم تفعيل صوت التنبيهات الخفيف' : '🔇 تم كتم صوت التنبيهات', { type: 'ok' });
  }
  function openSettingsQuick() {
    var curFont = lsGet(K_FONT, 'md');
    var curSnd = lsGet(K_SOUND, '0') === '1';
    var curFoc = lsGet(K_FOCUS, '0') === '1';
    var lastBk = (typeof S !== 'undefined' && +S.lastBk) ? new Date(+S.lastBk).toLocaleDateString('ar-EG') : 'مفيش نسخة لسه';
    var ov = document.createElement('div'); ov.className = 'ux-ov ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
    ov.innerHTML = '<div class="ux-md"><h3>🎛️ تفضيلات الواجهة وحالة النظام</h3>' +
      '<div style="display:grid;gap:10px;margin-top:10px">' +
      '<div class="card" style="margin:0;padding:10px"><b>🔤 حجم الخط</b><div style="display:flex;gap:6px;margin-top:8px">' +
      [['md', 'عادي'], ['lg', 'مريح'], ['xl', 'كبير']].map(function (f) {
        return '<button type="button" class="btn ' + (curFont === f[0] ? '' : 'g') + ' sm" data-uxfont="' + f[0] + '" style="flex:1">' + f[1] + '</button>';
      }).join('') + '</div></div>' +
      '<div class="card" style="margin:0;padding:10px;display:flex;justify-content:space-between;align-items:center;gap:8px"><div><b>🎯 وضع تركيز الكاشير</b><div class="mut" style="font-size:11.5px">يخفي التحليلات الزائدة ويكبّر الأزرار</div></div><button type="button" class="btn ' + (curFoc ? '' : 'g') + ' sm" id="uxFocTgl">' + (curFoc ? 'مفعّل' : 'تفعيل') + '</button></div>' +
      '<div class="card" style="margin:0;padding:10px;display:flex;justify-content:space-between;align-items:center;gap:8px"><div><b>🔊 صوت تنبيه خفيف</b><div class="mut" style="font-size:11.5px">نغمة بسيطة عند الحفظ أو التحذير (أوفلاين)</div></div><button type="button" class="btn ' + (curSnd ? '' : 'g') + ' sm" id="uxSndTgl">' + (curSnd ? 'مفعّل' : 'موقّف') + '</button></div>' +
      '<div class="card" style="margin:0;padding:10px;display:flex;justify-content:space-between;align-items:center;gap:8px"><div><b>📡 الحالة والنسخة الاحتياطية</b><div class="mut" style="font-size:11.5px">' + (navigator.onLine ? '🟢 متصل بالإنترنت' : '🟠 أوفلاين (شغّال محلياً)') + ' · آخر نسخة: ' + esc(lastBk) + '</div></div><button type="button" class="btn sm" id="uxBkNow">💾 حفظ</button></div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn g sm" id="uxOpenEod" style="flex:1">📸 صورة ملخص اليوم</button><button type="button" class="btn g sm" id="uxOpenWa" style="flex:1">📲 رسالة واتساب</button></div>' +
      '<div style="text-align:left"><button type="button" class="btn g sm" id="uxQSClose">إغلاق</button></div>' +
      '</div></div>';
    document.body.appendChild(ov);
    ov.querySelectorAll('[data-uxfont]').forEach(function (b) {
      b.onclick = function () {
        lsSet(K_FONT, b.dataset.uxfont);
        applyPrefs();
        ov.querySelectorAll('[data-uxfont]').forEach(function (x) { x.classList.toggle('g', x.dataset.uxfont !== b.dataset.uxfont); });
        uxToast('تم تحديث حجم الخط', { type: 'ok' });
      };
    });
    ov.querySelector('#uxFocTgl').onclick = function () { toggleFocusMode(); this.textContent = lsGet(K_FOCUS, '0') === '1' ? 'مفعّل' : 'تفعيل'; this.classList.toggle('g', lsGet(K_FOCUS, '0') !== '1'); };
    ov.querySelector('#uxSndTgl').onclick = function () { toggleSound(); this.textContent = lsGet(K_SOUND, '0') === '1' ? 'مفعّل' : 'موقّف'; this.classList.toggle('g', lsGet(K_SOUND, '0') !== '1'); };
    ov.querySelector('#uxBkNow').onclick = async function () {
      try { if (typeof bkExport === 'function') { var ok = await bkExport(); if (ok) { if (typeof save === 'function') save(); uxToast('تم تصدير النسخة الاحتياطية ✅', { type: 'ok' }); } } } catch (e) {}
    };
    ov.querySelector('#uxOpenEod').onclick = function () { ov.remove(); exportEodImage(); };
    ov.querySelector('#uxOpenWa').onclick = function () { ov.remove(); openWaModal(); };
    ov.querySelector('#uxQSClose').onclick = function () { ov.remove(); };
    ov.onclick = function (e) { if (e.target === ov) ov.remove(); };
  }

  /* ---------- Pillar 5: One-Tap Pro WhatsApp Share Modal ---------- */
  function openWaModal(prefill) {
    prefill = prefill || {};
    var shop = (typeof S !== 'undefined' && S.shop) ? S.shop : 'Magd ERP';
    var tpl = {
      inv: '🧾 فاتورة من *' + shop + '*\nالتاريخ: ' + new Date().toLocaleDateString('ar-EG') + '\nالإجمالي: ' + (prefill.amt || '0 ج') + '\nشكراً لتعاملكم معنا 🙏',
      debt: '👋 أهلاً بحضرتك من *' + shop + '*\nنود التذكير برصيد مستحق بقيمة: *' + (prefill.amt || '0 ج') + '*\nيسعدنا تواصلكم في أي وقت 🙏',
      epay: '✅ إيصال عملية دفع إلكتروني — *' + shop + '*\nالخدمة: ' + (prefill.prov || 'محفظة') + '\nالمبلغ: ' + (prefill.amt || '0 ج') + '\nالتاريخ: ' + new Date().toLocaleString('ar-EG')
    };
    var ov = document.createElement('div'); ov.className = 'ux-ov ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
    ov.innerHTML = '<div class="ux-md"><h3>📲 مشاركة واتساب احترافية</h3>' +
      '<div style="display:flex;gap:6px;margin-bottom:8px;flex-wrap:wrap">' +
      '<button type="button" class="btn sm" data-watpl="inv">🧾 فاتورة</button>' +
      '<button type="button" class="btn g sm" data-watpl="debt">⏰ تذكير دين</button>' +
      '<button type="button" class="btn g sm" data-watpl="epay">💳 إيصال دفع</button></div>' +
      '<label style="display:block;font-size:12px;margin-bottom:6px">رقم الموبايل (اختياري)<input id="uxWaPh" type="tel" inputmode="tel" placeholder="010xxxxxxxx" value="' + esc(prefill.phone || '') + '"></label>' +
      '<label style="display:block;font-size:12px;margin-bottom:10px">نص الرسالة<textarea id="uxWaMsg" rows="5" style="width:100%;font:inherit;padding:8px;border-radius:10px;border:1px solid var(--bd);background:var(--card);color:var(--tx)">' + esc(prefill.msg || tpl.epay) + '</textarea></label>' +
      '<div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap">' +
      '<button type="button" class="btn g sm" id="uxWaCopy">📋 نسخ</button>' +
      '<button type="button" class="btn sm" id="uxWaSend">إرسال عبر واتساب</button>' +
      '<button type="button" class="btn g sm" id="uxWaX">إغلاق</button></div></div>';
    document.body.appendChild(ov);
    var msgEl = ov.querySelector('#uxWaMsg');
    ov.querySelectorAll('[data-watpl]').forEach(function (b) {
      b.onclick = function () {
        msgEl.value = tpl[b.dataset.watpl] || '';
        ov.querySelectorAll('[data-watpl]').forEach(function (x) { x.classList.toggle('g', x !== b); });
      };
    });
    ov.querySelector('#uxWaCopy').onclick = function () {
      try { navigator.clipboard.writeText(msgEl.value); uxToast('تم نسخ الرسالة ✅', { type: 'ok' }); } catch (e) { uxToast('انسخ النص يدوياً', { type: 'warn' }); }
    };
    ov.querySelector('#uxWaSend').onclick = function () {
      var ph = (ov.querySelector('#uxWaPh').value || '').replace(/\D/g, '');
      if (ph && ph.indexOf('01') === 0) ph = '2' + ph;
      var url = safeUrl('https://wa.me/' + ph + '?text=' + encodeURIComponent(msgEl.value));
      if (url) window.open(url, '_blank', 'noopener,noreferrer');
    };
    ov.querySelector('#uxWaX').onclick = function () { ov.remove(); };
    ov.onclick = function (e) { if (e.target === ov) ov.remove(); };
  }

  /* ---------- Pillar 5: End-of-Day PNG Summary Card ---------- */
  function computeDailyBrief() {
    var st = (typeof S !== 'undefined' && S) ? S : {};
    var day0 = new Date(); day0.setHours(0, 0, 0, 0);
    var t0 = day0.getTime();
    var lowStock = (st.products || []).filter(function (p) { return p && num(p.qty) <= num(p.min != null ? p.min : 3); }).length;
    var pendEp = (st.pt || []).filter(function (x) { return x && x.pend; }).length;
    var overdue = 0;
    try {
      if (window.mdxOps && typeof window.mdxOps.collectDebtors === 'function') {
        var todayS = new Date().toISOString().slice(0, 10);
        var dList = window.mdxOps.collectDebtors();
        overdue = dList.filter(function (x) { return x.fu && x.fu.promiseDate && x.fu.promiseDate <= todayS; }).length;
        if (!overdue) overdue = dList.length;
      } else {
        overdue = (st.dbt || []).filter(function (d) { return d && !d.paid && num(d.due) > 0 && num(d.due) < Date.now(); }).length +
          (st.epd || []).filter(function (d) { return d && !d.paid && num(d.due) > 0 && num(d.due) < Date.now(); }).length;
      }
    } catch (e) {}
    var salesToday = (st.sales || []).filter(function (x) { return x && num(x.date) >= t0; });
    var revToday = salesToday.reduce(function (a, x) { return a + num(x.qty) * num(x.price); }, 0);
    var profToday = salesToday.reduce(function (a, x) { return a + num(x.qty) * (num(x.price) - num(x.cost)); }, 0);
    var ptToday = (st.pt || []).filter(function (x) { return x && num(x.date) >= t0; });
    var epProfToday = ptToday.reduce(function (a, x) { return a + num(x.fee) - num(x.cost); }, 0);
    // Min remaining daily limit across wallets
    var minWal = null;
    try {
      var wls = (typeof PV !== 'undefined' && Array.isArray(PV)) ? PV : [];
      wls.forEach(function (v) {
        if (typeof L0 !== 'function' || typeof usedD !== 'function') return;
        var l = L0(v);
        ['in', 'out'].forEach(function (dir) {
          var lim = dir === 'in' ? l.inD : l.outD;
          if (!(lim > 0)) return;
          var rem = Math.max(0, lim - usedD(v, dir));
          var pct = (usedD(v, dir) / lim) * 100;
          if (!minWal || rem < minWal.rem) minWal = { prov: v, dir: dir, rem: rem, lim: lim, pct: pct };
        });
      });
    } catch (e) {}
    return { lowStock: lowStock, pendEp: pendEp, overdue: overdue, revToday: revToday, profToday: profToday, invToday: salesToday.length, epCountToday: ptToday.length, epProfToday: epProfToday, minWal: minWal };
  }

  function exportEodImage() {
    try {
      var d = computeDailyBrief();
      var shop = (typeof S !== 'undefined' && S.shop) ? S.shop : 'Magd ERP';
      var walTotal = 0;
      try { if (typeof PV !== 'undefined' && typeof wal === 'function') walTotal = PV.reduce(function (a, v) { return a + num(wal(v)); }, 0); } catch (e) {}
      var cv = document.createElement('canvas');
      cv.width = 900; cv.height = 560;
      var ctx = cv.getContext('2d');
      var gr = ctx.createLinearGradient(0, 0, 900, 560);
      gr.addColorStop(0, '#0f172a'); gr.addColorStop(1, '#0f766e');
      ctx.fillStyle = gr; ctx.fillRect(0, 0, 900, 560);
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(36, 36, 828, 488);
      ctx.direction = 'rtl'; ctx.textAlign = 'right';
      ctx.fillStyle = '#5eead4'; ctx.font = 'bold 20px Tahoma, Arial, sans-serif';
      ctx.fillText('ملخص نهاية اليوم — ' + shop, 836, 92);
      ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.font = '15px Tahoma, Arial, sans-serif';
      ctx.fillText(new Date().toLocaleString('ar-EG'), 836, 122);
      var cards = [
        ['مبيعات اليوم', fmtMoney(d.revToday), '#38bdf8'],
        ['ربح المبيعات', fmtMoney(d.profToday), '#4ade80'],
        ['عمليات الدفع', d.epCountToday + ' عملية', '#a78bfa'],
        ['ربح الدفع', fmtMoney(d.epProfToday), '#34d399'],
        ['إجمالي المحافظ', fmtMoney(walTotal), '#fbbf24'],
        ['تنبيهات سريعة', 'نواقص ' + d.lowStock + ' · معلّق ' + d.pendEp + ' · متأخر ' + d.overdue, '#fb7185']
      ];
      cards.forEach(function (c, i) {
        var col = i % 2, row = Math.floor(i / 2);
        var x = col === 0 ? 464 : 64, y = 160 + row * 108;
        ctx.fillStyle = 'rgba(15,23,42,0.72)'; ctx.fillRect(x, y, 372, 90);
        ctx.fillStyle = c[2]; ctx.fillRect(x + 366, y, 6, 90);
        ctx.fillStyle = 'rgba(255,255,255,0.72)'; ctx.font = '15px Tahoma, Arial, sans-serif';
        ctx.fillText(c[0], x + 348, y + 32);
        ctx.fillStyle = '#fff'; ctx.font = 'bold 24px Tahoma, Arial, sans-serif';
        ctx.fillText(c[1], x + 348, y + 68);
      });
      ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.font = '13px Tahoma, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Magd ERP v' + VER + ' · جاهز للمشاركة عبر واتساب', 450, 502);
      var a = document.createElement('a');
      a.href = cv.toDataURL('image/png');
      a.download = 'magd-eod-' + new Date().toISOString().slice(0, 10) + '.png';
      a.click();
      uxToast('تم حفظ صورة ملخص اليوم ✅', { type: 'ok' });
      beep('ok');
    } catch (e) { uxToast('تعذّر إنشاء صورة الملخص', { type: 'bad' }); }
  }

  /* ---------- Pillar 2: Daily Brief Action Card & Onboarding ---------- */
  function injectDailyBrief() {
    if (typeof tab === 'undefined' || (tab !== 'pdb' && tab !== 'dash')) return;
    if (lsGet(K_FOCUS, '0') === '1') return;
    var view = document.getElementById('view');
    if (!view || document.getElementById('uxDailyBrief')) return;
    var d = computeDailyBrief();
    var K_BRIEF = 'magd_ux_brief_open';
    var isOpen = lsGet(K_BRIEF, '0') === '1';
    var alertN = d.lowStock + d.pendEp + d.overdue;
    var bar = document.createElement('div');
    bar.id = 'uxDailyBrief';
    var pills = '';
    pills += '<button type="button" class="ux-chip ' + (d.lowStock ? 'warn' : 'ok') + '" data-dbgo="inv">📦 نواقص المخزون: <b>' + d.lowStock + '</b></button>';
    pills += '<button type="button" class="ux-chip ' + (d.pendEp ? 'bad' : 'ok') + '" data-dbgo="pay">⏳ دفع معلّق: <b>' + d.pendEp + '</b></button>';
    pills += '<button type="button" class="ux-chip ' + (d.overdue ? 'bad' : 'ok') + '" data-dbgo="cust">⏰ مدينون للمتابعة: <b>' + d.overdue + '</b></button>';
    if (d.minWal) {
      pills += '<button type="button" class="ux-chip ' + (d.minWal.pct >= 80 ? 'bad' : d.minWal.pct >= 50 ? 'warn' : '') + '" data-dbgo="pay">👛 أقل حد متبقي (' + esc(d.minWal.prov) + '): <b>' + fmtMoney(d.minWal.rem) + '</b></button>';
    }
    pills += '<button type="button" class="ux-chip" id="uxBriefEod">📸 ملخص اليوم</button>';
    var badge = alertN > 0 ? ' <span style="background:#f59e0b;color:#0f172a;border-radius:999px;padding:1px 7px;font-size:11px;font-weight:800">' + alertN + '</span>' : ' <span style="background:#10b981;color:#fff;border-radius:999px;padding:1px 7px;font-size:11px;font-weight:800">✓</span>';
    if (!isOpen) bar.classList.add('ux-db-closed');
    bar.innerHTML = '<button type="button" class="btn g sm" id="uxBriefTgl" aria-expanded="' + (isOpen ? 'true' : 'false') + '" style="display:inline-flex;align-items:center;gap:6px;min-height:34px">☀️ <b>مهام اليوم</b>' + badge + ' <span>' + (isOpen ? '▴ إخفاء' : '▾') + '</span></button>' +
      '<div class="ux-db-pills" id="uxBriefPills" style="display:' + (isOpen ? 'flex' : 'none') + '">' + pills + '</div>';
    view.insertAdjacentElement('afterbegin', bar);
    var tgl = bar.querySelector('#uxBriefTgl');
    var pBox = bar.querySelector('#uxBriefPills');
    if (tgl) tgl.onclick = function () {
      var openNow = lsGet(K_BRIEF, '0') !== '1';
      lsSet(K_BRIEF, openNow ? '1' : '0');
      bar.classList.toggle('ux-db-closed', !openNow);
      if (pBox) pBox.style.display = openNow ? 'flex' : 'none';
      tgl.setAttribute('aria-expanded', openNow ? 'true' : 'false');
      tgl.innerHTML = '☀️ <b>مهام اليوم</b>' + badge + ' <span>' + (openNow ? '▴ إخفاء' : '▾') + '</span>';
    };
    bar.querySelectorAll('[data-dbgo]').forEach(function (b) {
      b.onclick = function () { if (typeof go === 'function') go(b.dataset.dbgo); };
    });
    var eod = bar.querySelector('#uxBriefEod');
    if (eod) eod.onclick = exportEodImage;

  }

  /* ---------- Pillar 3: E-Pay Impact Preview, Quick Presets, Amount Chips & Wallet Dots ---------- */
  function enhancePayView() {
    if (typeof tab === 'undefined' || tab !== 'pay') return;
    // 1) Tiny 8px status dot on compact [data-wal] cards (keeps cards completely clean!)
    document.querySelectorAll('[data-wal]').forEach(function (card) {
      if (card.querySelector('.ux-wdot')) return;
      var prov = card.getAttribute('data-wal');
      try {
        if (typeof L0 !== 'function' || typeof usedD !== 'function') return;
        var l = L0(prov);
        var pIn = l.inD > 0 ? (usedD(prov, 'in') / l.inD) * 100 : 0;
        var pOut = l.outD > 0 ? (usedD(prov, 'out') / l.outD) * 100 : 0;
        var mx = Math.max(pIn, pOut);
        if (l.inD > 0 || l.outD > 0) {
          var dot = document.createElement('span');
          dot.className = 'ux-wdot ' + (mx >= 90 ? 'bad' : mx >= 65 ? 'warn' : 'ok');
          dot.title = 'الاستهلاك اليومي: داخل ' + Math.round(pIn) + '% · خارج ' + Math.round(pOut) + '%';
          card.appendChild(dot);
        }
      } catch (e) {}
    });

    // 2) Enhance #yf form: inputmode, quick presets, amount chips, and live "Before You Save" Δ preview
    var yf = document.getElementById('yf');
    if (!yf) return;
    if (yf.elements.amt) yf.elements.amt.setAttribute('inputmode', 'decimal');
    if (yf.elements.fee) yf.elements.fee.setAttribute('inputmode', 'decimal');

    // Clean header Copy button (copies current operation summary in 1 tap)
    if (!document.getElementById('uxYfCopyBtn')) {
      var card = yf.closest('.card');
      if (card) {
        var hdr = card.firstElementChild;
        var cb = document.createElement('button');
        cb.type = 'button'; cb.id = 'uxYfCopyBtn'; cb.className = 'btn g sm';
        cb.style.cssText = 'padding:4px 10px;min-height:30px;font-size:11.5px';
        cb.textContent = '📄 نسخ';
        cb.title = 'نسخ تفاصيل العملية الحالية';
        cb.onclick = function () {
          var getSel = function (el) { return el && el.options && el.selectedIndex >= 0 ? el.options[el.selectedIndex].text : (el ? el.value : ''); };
          var prov = yf.elements.prov ? yf.elements.prov.value : '';
          var typ = getSel(yf.elements.type);
          var amt = num(yf.elements.amt && yf.elements.amt.value);
          var fee = num(yf.elements.fee && yf.elements.fee.value);
          var ref = yf.elements.ref ? (yf.elements.ref.value || '').trim() : '';
          var pm = getSel(yf.elements.pm);
          var txt = '💳 عملية دفع — ' + ((typeof S !== 'undefined' && S.shop) || 'Magd ERP') +
            '\nالخدمة: ' + prov +
            '\nالنوع: ' + typ +
            '\nالمبلغ: ' + fmtMoney(amt) +
            '\nالعمولة: ' + fmtMoney(fee) +
            (ref ? '\nالمرجع: ' + ref : '') +
            '\nطريقة التحصيل: ' + pm;
          try { navigator.clipboard.writeText(txt); uxToast('تم نسخ تفاصيل العملية ✅', { type: 'ok' }); beep('ok'); }
          catch (e) { uxToast('تعذّر النسخ التلقائي', { type: 'warn' }); }
        };
        if (hdr && hdr.style && hdr.style.display === 'flex') {
          hdr.appendChild(cb);
        } else {
          var tEl = card.querySelector('b');
          if (tEl && tEl.parentNode === card) {
            var wrap = document.createElement('div');
            wrap.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap';
            var btns = document.createElement('div');
            btns.style.cssText = 'display:flex;gap:6px;align-items:center;flex-wrap:wrap';
            card.insertBefore(wrap, tEl);
            wrap.appendChild(tEl);
            wrap.appendChild(btns);
            btns.appendChild(cb);
          }
        }
      }
    }

    // Keep #yf uncluttered (quick presets & quick amount chips removed per user preference)
    var _oldPre = document.getElementById('uxEpPresets'); if (_oldPre) _oldPre.remove();
    var _oldChips = document.getElementById('uxAmtChips'); if (_oldChips) _oldChips.remove();

    if (!document.getElementById('uxYfPreview')) {
      var pv = document.createElement('div');
      pv.id = 'uxYfPreview';
      pv.className = 'full';
      var subBtn = yf.querySelector('button:not([type="button"])');
      var subWrap = subBtn ? subBtn.closest('.full') || subBtn.parentElement : null;
      if (subWrap && subWrap.parentNode === yf) subWrap.insertAdjacentElement('beforebegin', pv);
      else yf.appendChild(pv);
    }

    function updPreview() {
      var box = document.getElementById('uxYfPreview');
      if (!box) return;
      var amt = num(yf.elements.amt && yf.elements.amt.value);
      var fee = num(yf.elements.fee && yf.elements.fee.value);
      var cost = num(yf.elements.cost && yf.elements.cost.value);
      var type = (yf.elements.type && yf.elements.type.value) || 'wd';
      var pm = (yf.elements.pm && yf.elements.pm.value) || 'cash';
      var isIn = (type === 'wd' || type === 'trin');
      var dWal = 0, dCash = 0, dCust = 0, net = fee - cost;
      if (pm === 'cash') {
        dWal = isIn ? amt : -amt;
        dCash = isIn ? (-amt + fee - cost) : (amt + fee - cost);
      } else if (pm === 'credit') {
        dWal = isIn ? amt : -amt;
        dCust = isIn ? (amt - fee) : (amt + fee);
      } else if (pm === 'transfer') {
        var trNet = Math.max(0, Math.round((amt - fee) * 100) / 100);
        dWal = amt;
        dCust = -trNet; // له عندي (المبلغ − العمولة)
      } else if (pm === 'pending') {
        dCash = -amt;
        dCust = amt; // عليه ليا
      }
      var cell = function (lbl, val, note) {
        var cls = val > 0 ? 'pos' : val < 0 ? 'neg' : 'zero';
        var txt = (val > 0 ? '+' : '') + fmtMoney(val);
        return '<div class="ux-pv-box ' + cls + '"><small>' + lbl + '</small><b>' + txt + '</b>' + (note ? '<small style="font-size:10px">' + note + '</small>' : '') + '</div>';
      };
      var custNote = dCust > 0 ? 'عليه ليا' : dCust < 0 ? (pm === 'transfer' && fee > 0 ? 'له عندي (صافي)' : 'له عندي') : (pm === 'transfer' && amt > 0 && fee > amt ? 'العمولة > المبلغ' : '');
      box.innerHTML =
        cell('المحفظة', dWal, dWal === 0 ? '' : '') +
        cell('الدرج', dCash, dCash === 0 ? '' : '') +
        cell('العميل', dCust, custNote) +
        cell('الربح', net, amt > 0 ? ((net / amt) * 100).toFixed(1) + '%' : '');
    }

    if (!yf.__uxBound) {
      yf.__uxBound = true;
      yf.addEventListener('input', updPreview);
      yf.addEventListener('change', updPreview);
      yf.addEventListener('submit', function () { setTimeout(function () { beep('ok'); }, 120); });
    }
    updPreview();
  }

  /* ---------- Pillar 1 & 4: POS Above-the-Fold, Empty Cart & Sticky Mobile Bar ---------- */
  function enhanceSaleView() {
    var sticky = document.getElementById('uxStickyCart');
    if (typeof tab === 'undefined' || tab !== 'sale') {
      if (sticky) sticky.classList.remove('show');
      return;
    }
    // 1) Make sure Cart has a helpful Empty State when visible and empty
    var cartItems = [];
    try { cartItems = (typeof CART !== 'undefined' && Array.isArray(CART)) ? CART : []; } catch (e) {}
    var cartEl = document.getElementById('cartBox') || document.getElementById('scart');
    var cartHidden = lsGet('magd_pos_cart_vis', '1') === '0';
    var oldEmpty = document.getElementById('uxCartEmpty');
    if (oldEmpty) oldEmpty.remove();
    if (!cartHidden && cartItems.length === 0) {
      var pq = document.getElementById('pq');
      var anchor = cartEl || (pq && pq.closest('.card'));
      if (anchor) {
        var emp = document.createElement('div');
        emp.id = 'uxCartEmpty';
        emp.innerHTML = '<div style="font-size:24px;margin-bottom:4px">🛒</div><b style="font-size:13px;color:var(--tx)">السلة فاضية حالياً</b><div style="font-size:12px;margin-top:2px">اكتب أول حرف من اسم المنتج أو اضغط على أي صنف عشان تبدأ الفاتورة فوراً.</div>';
        anchor.insertAdjacentElement('afterend', emp);
      }
    }

    // 2) Sticky Mobile Checkout Bar
    if (!sticky) {
      sticky = document.createElement('div');
      sticky.id = 'uxStickyCart';
      sticky.innerHTML = '<span id="uxScInfo"></span><span class="ux-sc-cta">إتمام البيع ←</span>';
      sticky.onclick = function () {
        var btn = document.getElementById('chkbtn') || document.getElementById('scart') || document.getElementById('cartBox');
        if (btn) btn.scrollIntoView({ behavior: 'smooth', block: 'center' });
      };
      document.body.appendChild(sticky);
    }
    if (cartItems.length > 0) {
      var qty = cartItems.reduce(function (a, it) { return a + num(it.qty || 1); }, 0);
      var tot = cartItems.reduce(function (a, it) { return a + num(it.qty || 1) * num(it.price); }, 0);
      sticky.querySelector('#uxScInfo').textContent = '🛒 ' + qty + ' صنف · ' + fmtMoney(tot);
      sticky.classList.add('show');
    } else {
      sticky.classList.remove('show');
    }
  }

  /* ---------- Pillar 4: Responsive Customer Cards on Mobile ---------- */
  function enhanceTables() {
    if (typeof tab === 'undefined') return;
    if (tab === 'cust') {
      document.querySelectorAll('#view table').forEach(function (tbl) {
        if (tbl.rows && tbl.rows[0] && tbl.rows[0].cells.length >= 5) tbl.classList.add('ux-mob-cards');
      });
    }
  }

  /* ---------- Header Enhancements: Cmd+K, Focus Mode, Settings, Online Pill ---------- */
  function injectHeaderControls() {
    var themeBtn = document.getElementById('hdrThemeBtn');
    if (!themeBtn || !themeBtn.parentNode) return;
    if (!document.getElementById('hdrCmdBtn')) {
      var cmd = document.createElement('button');
      cmd.type = 'button'; cmd.id = 'hdrCmdBtn';
      cmd.className = 'btn g sm ux-hdr-pill';
      cmd.title = 'بحث شامل (Ctrl+K)';
      cmd.setAttribute('aria-label', 'بحث شامل');
      cmd.innerHTML = '🔍<span class="ux-hide-mob"> بحث</span>';
      cmd.onclick = openCmdPalette;
      themeBtn.insertAdjacentElement('beforebegin', cmd);
    }
    if (!document.getElementById('hdrFocusBtn')) {
      var foc = document.createElement('button');
      foc.type = 'button'; foc.id = 'hdrFocusBtn';
      foc.className = 'btn g sm';
      foc.style.padding = '6px 9px';
      foc.title = 'وضع تركيز الكاشير';
      foc.setAttribute('aria-label', 'وضع تركيز الكاشير');
      foc.textContent = '🎯';
      foc.onclick = toggleFocusMode;
      themeBtn.insertAdjacentElement('beforebegin', foc);
    }
    if (!document.getElementById('hdrUxSetBtn')) {
      var qs = document.createElement('button');
      qs.type = 'button'; qs.id = 'hdrUxSetBtn';
      qs.className = 'btn g sm';
      qs.style.padding = '6px 9px';
      qs.title = 'تفضيلات الواجهة (الخط / الصوت / ملخص اليوم)';
      qs.setAttribute('aria-label', 'تفضيلات الواجهة');
      qs.textContent = '🎛️';
      qs.onclick = openSettingsQuick;
      themeBtn.insertAdjacentElement('beforebegin', qs);
    }
    if (!document.getElementById('uxNetDot')) {
      var nd = document.createElement('button');
      nd.type = 'button'; nd.id = 'uxNetDot';
      nd.title = 'حالة الاتصال والنسخ الاحتياطي';
      nd.onclick = openSettingsQuick;
      themeBtn.insertAdjacentElement('beforebegin', nd);
    }
    syncNetDot();
    applyPrefs();
  }

  function syncNetDot() {
    var nd = document.getElementById('uxNetDot');
    if (!nd) return;
    var on = navigator.onLine !== false;
    nd.classList.toggle('off', !on);
    nd.innerHTML = '<span class="d"></span>' + (on ? 'متصل' : 'أوفلاين');
  }

  /* ---------- Pillar 4: Real-time Mobile Bottom Nav Active Sync ---------- */
  function syncBottomNav() {
    var cur = (typeof tab !== 'undefined') ? tab : '';
    document.querySelectorAll('#mBotNav [data-mb]').forEach(function (b) {
      b.classList.toggle('on', b.getAttribute('data-mb') === cur);
    });
  }

  /* ---------- Relocate backup banner inline so it NEVER blocks buttons ---------- */
  function tameBackupBanner() {
    var b = document.getElementById('bkb');
    if (!b || b.classList.contains('ux-inline-bk')) return;
    b.classList.add('ux-inline-bk');
    b.style.cssText = 'border-radius:12px;padding:9px 12px;font-size:12.5px;display:flex;gap:8px;align-items:center;flex-wrap:wrap';
    var view = document.getElementById('view');
    if (view && view.parentNode) view.parentNode.insertBefore(b, view);
  }

  /* ---------- Global Render Enhancement Hook ---------- */
  function runUxPass() {
    try {
      injectHeaderControls();
      syncBottomNav();
      tameBackupBanner();
      injectDailyBrief();
      enhancePayView();
      enhanceSaleView();
      enhanceTables();
    } catch (e) {}
  }

  /* ---------- Boot ---------- */
  injectFont();
  injectCSS();
  applyPrefs();

  // Ctrl+K / Cmd+K shortcut
  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && String(e.key).toLowerCase() === 'k') {
      e.preventDefault();
      openCmdPalette();
    }
  });
  window.addEventListener('online', syncNetDot);
  window.addEventListener('offline', syncNetDot);

  // Wrap window.render cleanly (idempotent)
  function hookRender() {
    if (typeof window.render === 'function' && !window.render.__uxWrapped) {
      var orig = window.render;
      var w = function () {
        var r = orig.apply(this, arguments);
        runUxPass();
        return r;
      };
      w.__uxWrapped = true;
      window.render = w;
    }
  }

  hookRender();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { hookRender(); runUxPass(); });
  } else {
    runUxPass();
  }
  setTimeout(function () { hookRender(); tameBackupBanner(); runUxPass(); }, 400);
  setTimeout(function () { tameBackupBanner(); }, 2100);

  // Public API
  window.mdxUx = {
    version: VER,
    openCmdPalette: openCmdPalette,
    toggleFocusMode: toggleFocusMode,
    toggleSound: toggleSound,
    openSettingsQuick: openSettingsQuick,
    openWaModal: openWaModal,
    exportEodImage: exportEodImage,
    toast: uxToast,
    confirm: uxConfirm,
    computeDailyBrief: computeDailyBrief,
    runPass: runUxPass
  };
  window.uxToast = uxToast;
  window.uxConfirm = uxConfirm;
})();

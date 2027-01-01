/* Magd ERP — UI/UX Pro Engine (v3.9.0)
 * Offline-first, CSP-safe, zero external dependencies.
 * Adds: non-blocking alert/confirm/prompt bridge, Undo toast, unified modal
 * bottom-sheets & Escape/Focus-Trap, density toggle, customizable mobile nav,
 * sticky table headers, responsive mobile card view, smart empty states,
 * keyboard shortcuts bar, sticky cart bottom sheet, quick settle drawer,
 * data trust badges, and unified @media print rules.
 */
(function () {
  'use strict';
  if (window.__magdUiProLoaded) return;
  window.__magdUiProLoaded = true;

  var K_DENSITY = 'magd_density';
  var K_MNAV = 'magd_mnav';
  var K_TBLMODE = 'magd_tbl_mode';
  var K_KBDHINT = 'magd_kbd_hint';

  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, String(v)); } catch (e) {} }
  function esc(x) {
    return String(x == null ? '' : x)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function fmtNum(x) {
    var n = +x;
    if (!Number.isFinite(n)) n = 0;
    try { return (typeof fmt === 'function') ? fmt(n) : n.toLocaleString('en-US', { maximumFractionDigits: 2 }); }
    catch (e) { return String(Math.round(n * 100) / 100); }
  }
  function toast(msg, opts) {
    opts = opts || {};
    if (typeof window.uxToast === 'function') return window.uxToast(msg, opts);
    try { if (typeof window.toast === 'function') return window.toast(msg); } catch (e) {}
  }

  /* ----------------------------------------------------------------------
   * 1) CSS: Bottom Sheets, Sticky Tables, Mobile Cards, Density, Undo, Print
   * -------------------------------------------------------------------- */
  function injectCSS() {
    if (document.getElementById('magd-ui-pro-css')) return;
    var st = document.createElement('style');
    st.id = 'magd-ui-pro-css';
    st.textContent = [
      /* Accessibility / focus polish */
      '.uip-focus-ring:focus-visible{outline:2px solid var(--pri);outline-offset:2px}',

      /* Compact Density Mode (#9) */
      'html[data-density="compact"] .card{padding:9px 10px;margin-bottom:8px;border-radius:10px}',
      'html[data-density="compact"] .card.stat{padding:7px 9px}',
      'html[data-density="compact"] .card.stat b,html[data-density="compact"] .card.stat div[style*="font-size:24px"]{font-size:18px!important}',
      'html[data-density="compact"] table td,html[data-density="compact"] table th{padding:4px 6px!important;font-size:11.5px!important}',
      'html[data-density="compact"] .lr{padding:6px 8px!important;font-size:12px!important}',
      'html[data-density="compact"] .btn{min-height:30px;padding:4px 9px;font-size:11.5px}',
      'html[data-density="compact"] .tile{padding:8px 6px!important}',

      /* Undo Toast Bar (#5) */
      '.uip-undo-bar{height:3px;width:100%;background:rgba(255,255,255,.22);border-radius:99px;overflow:hidden;margin-top:6px}',
      '.uip-undo-bar>i{display:block;height:100%;width:100%;background:var(--pri,#2dd4bf);transform-origin:right center;animation:uipShrink var(--uip-ms,6000ms) linear forwards}',
      '@keyframes uipShrink{from{transform:scaleX(1)}to{transform:scaleX(0)}}',
      '.uip-undo-btn{background:var(--pri,#0f766e);color:var(--pri-tx,#fff);border:0;border-radius:8px;padding:4px 10px;font-weight:800;font-size:12px;cursor:pointer;white-space:nowrap}',

      /* Unified Modal & Mobile Bottom Sheet (#6) */
      '.ov,.ux-ov{backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px)}',
      '.ov>.md,.ov>.box,.ux-ov>.ux-md{animation:uipPop .16s ease-out}',
      '@keyframes uipPop{from{opacity:.5;transform:translateY(10px) scale(.985)}to{opacity:1;transform:none}}',
      '@media(max-width:640px){',
      '  .ov,.ux-ov{align-items:flex-end!important;padding:0!important}',
      '  .ov>.md,.ov>.box,.ux-ov>.ux-md,.uip-sheet{width:100%!important;max-width:100%!important;max-height:90vh!important;overflow-y:auto!important;border-radius:18px 18px 0 0!important;margin:0!important;padding-bottom:calc(18px + env(safe-area-inset-bottom,0px))!important;animation:uipSheet .2s cubic-bezier(.22,.8,.36,1)!important}',
      '  .ov>.md::before,.ux-ov>.ux-md::before{content:"";display:block;width:38px;height:4px;border-radius:99px;background:var(--bd,#cbd5e1);margin:0 auto 10px;opacity:.9}',
      '}',
      '@keyframes uipSheet{from{transform:translateY(42px);opacity:.7}to{transform:none;opacity:1}}',

      /* Sticky Table Headers & Totals (#17) */
      '.tw{position:relative;max-height:72vh;overflow:auto;-webkit-overflow-scrolling:touch;border-radius:10px}',
      '.tw table{border-collapse:separate;border-spacing:0;width:100%}',
      '.tw thead th{position:sticky!important;top:0!important;z-index:4;background:var(--surf,var(--card,#fff))!important;box-shadow:inset 0 -1px 0 var(--bd,#e3e7ee)}',
      '.tw tfoot td,.tw tfoot th{position:sticky!important;bottom:0!important;z-index:3;background:var(--surf-2,var(--card,#fff))!important;box-shadow:inset 0 1px 0 var(--bd,#e3e7ee);font-weight:800}',

      /* Responsive Card View on Mobile (#18) */
      '.uip-tbl-bar{display:none;justify-content:flex-end;align-items:center;gap:6px;margin-bottom:6px}',
      '@media(max-width:640px){',
      '  .uip-tbl-bar{display:flex}',
      '  html[data-tbl="cards"] .tw.uip-cardable{max-height:none!important;overflow:visible!important}',
      '  html[data-tbl="cards"] .tw.uip-cardable table,html[data-tbl="cards"] .tw.uip-cardable tbody{display:block;width:100%}',
      '  html[data-tbl="cards"] .tw.uip-cardable thead{display:none}',
      '  html[data-tbl="cards"] .tw.uip-cardable tbody tr{display:grid;grid-template-columns:1fr 1fr;gap:4px 10px;background:var(--card,#fff);border:1px solid var(--bd,#e3e7ee);border-radius:12px;padding:10px 11px;margin-bottom:8px;box-shadow:0 1px 4px rgba(15,23,42,.04)}',
      '  html[data-tbl="cards"] .tw.uip-cardable tbody td{display:flex;flex-direction:column;border:0!important;padding:2px 0!important;text-align:right!important;font-size:12.5px;min-width:0;word-break:break-word}',
      '  html[data-tbl="cards"] .tw.uip-cardable tbody td::before{content:attr(data-label);font-size:10px;color:var(--mut,#6b7686);font-weight:700;margin-bottom:1px}',
      '  html[data-tbl="cards"] .tw.uip-cardable tbody td[data-label=""],html[data-tbl="cards"] .tw.uip-cardable tbody td:last-child:has(button){grid-column:1 / -1;flex-direction:row;flex-wrap:wrap;gap:6px;justify-content:flex-end;border-top:1px dashed var(--bd,#e3e7ee)!important;padding-top:6px!important;margin-top:4px}',
      '  html[data-tbl="cards"] .tw.uip-cardable tbody td[data-label=""]::before,html[data-tbl="cards"] .tw.uip-cardable tbody td:last-child:has(button)::before{display:none}',
      '  html[data-tbl="cards"] .tw.uip-cardable tfoot,html[data-tbl="cards"] .tw.uip-cardable tfoot tr{display:block;border-radius:10px;background:var(--surf-2,var(--card));border:1px solid var(--bd)}',
      '}',

      /* Keyboard Shortcut Hint Strip (#15) */
      '.uip-kbd-bar{display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:11px;color:var(--mut);padding:6px 10px;margin:0 0 8px;border-radius:10px;background:var(--surf-2,rgba(148,163,184,.08));border:1px dashed var(--bd)}',
      '.uip-kbd{display:inline-flex;align-items:center;justify-content:center;padding:1px 6px;border-radius:5px;border:1px solid var(--bd);background:var(--card);color:var(--tx);font-weight:800;font-size:10px;font-family:ui-monospace,monospace}',
      '@media(max-width:768px){.uip-kbd-bar{display:none!important}}',

      /* Smart Empty State (#19) */
      '.uip-empty{text-align:center;padding:22px 14px;border:1px dashed var(--bd);border-radius:12px;background:var(--surf-2,rgba(148,163,184,.05));margin:8px 0}',
      '.uip-empty .uip-ei{font-size:28px;margin-bottom:4px}',
      '.uip-empty b{display:block;font-size:13.5px;margin-bottom:3px;color:var(--tx)}',
      '.uip-empty small{display:block;font-size:11.5px;color:var(--mut);margin-bottom:10px}',

      /* Data Trust Badge (#20) */
      '.uip-trust{display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:7px 10px;margin:0 0 10px;border-radius:10px;font-size:11.5px;border:1px solid var(--bd);background:var(--surf-2,rgba(148,163,184,.08))}',
      '.uip-trust.ok{border-color:rgba(21,128,61,.35);background:var(--soft-ok,rgba(21,128,61,.08))}',
      '.uip-trust.warn{border-color:rgba(180,83,9,.4);background:var(--soft-warn,rgba(180,83,9,.09))}',

      /* Tool Category Chips (#3) */
      '.uip-tl-grp{margin-top:12px}',
      '.uip-tl-grp>h4{margin:0 0 7px;font-size:12px;color:var(--mut);display:flex;align-items:center;gap:6px;font-weight:800}',
      '.uip-chips{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}',
      '.uip-chip{border:1px solid var(--bd);background:var(--card);color:var(--tx);padding:4px 10px;border-radius:999px;font-size:11.5px;font-weight:700;cursor:pointer;transition:.14s}',
      '.uip-chip.on{background:var(--pri);color:var(--pri-tx);border-color:var(--pri)}',

      /* Quick Settle Drawer & Recent Ops (#12, #14) */
      '.uip-recent-ops{margin-top:10px;padding-top:9px;border-top:1px dashed var(--bd)}',
      '.uip-rop-row{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 8px;border-radius:9px;background:var(--surf-2,rgba(148,163,184,.06));margin-top:5px;font-size:12px;flex-wrap:wrap}',
      '.uip-rop-row b{font-weight:800}',
      '.uip-settle-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:10px 0}',
      '.uip-settle-box{padding:10px;border-radius:10px;border:1px solid var(--bd);background:var(--surf-2,rgba(148,163,184,.06));text-align:center}',

      /* Wallet progress inside statement modal (#13) */
      '.uip-wlim-box{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px;margin:8px 0}',
      '.uip-wlim-track{height:6px;border-radius:99px;background:var(--bd,#e2e8f0);overflow:hidden;margin-top:4px}',
      '.uip-wlim-fill{height:100%;border-radius:99px;transition:width .25s}',

      /* Unified Print Rules (#20) */
      '@media print{',
      '  body{background:#fff!important;color:#000!important;font-size:11.5px!important}',
      '  header,nav,#nav,#mBotNav,#pwaBtnWrap,.uip-kbd-bar,.uip-tbl-bar,.uip-trust,.ux-toast-wrap,#uxStickyCart,#uxHdrCtrls,.fab,.no-print,#hdrBiBtn,#hdrCbiBtn,#hdrKdbBtn,#bkBanner{display:none!important}',
      '  .tw{max-height:none!important;overflow:visible!important}',
      '  .tw thead th,.tw tfoot td{position:static!important;background:#f1f5f9!important;color:#000!important}',
      '  .card{box-shadow:none!important;border:1px solid #cbd5e1!important;break-inside:avoid;page-break-inside:avoid}',
      '  .ov,.ux-ov{position:static!important;background:#fff!important;padding:0!important;display:block!important;backdrop-filter:none!important}',
      '  .ov>.md,.ov>.box,.ux-ov>.ux-md{max-height:none!important;box-shadow:none!important;border:0!important;width:100%!important}',
      '  button,.btn{display:none!important}',
      '  a{color:#000!important;text-decoration:none!important}',
      '}',
      '@media(prefers-reduced-motion:reduce){.ov>.md,.ux-ov>.ux-md,.uip-undo-bar>i{animation:none!important}}'
    ].join('\n');
    document.head.appendChild(st);
  }

  /* ----------------------------------------------------------------------
   * 2) Density (#9) & Mobile Table Mode (#18)
   * -------------------------------------------------------------------- */
  function applyDensity() {
    var d = lsGet(K_DENSITY, 'comfort');
    document.documentElement.setAttribute('data-density', d === 'compact' ? 'compact' : 'comfort');
  }
  function toggleDensity() {
    var cur = lsGet(K_DENSITY, 'comfort');
    var next = cur === 'compact' ? 'comfort' : 'compact';
    lsSet(K_DENSITY, next);
    applyDensity();
    toast(next === 'compact' ? 'تم تفعيل العرض المضغوط 📐' : 'تم تفعيل العرض المريح 🛋️', { type: 'ok' });
  }
  function applyTblMode() {
    var m = lsGet(K_TBLMODE, 'cards');
    document.documentElement.setAttribute('data-tbl', m === 'scroll' ? 'scroll' : 'cards');
  }
  function toggleTblMode() {
    var next = lsGet(K_TBLMODE, 'cards') === 'cards' ? 'scroll' : 'cards';
    lsSet(K_TBLMODE, next);
    applyTblMode();
    document.querySelectorAll('.uip-tbl-tog').forEach(function (b) {
      b.textContent = next === 'cards' ? '▤ عرض جدول' : '⊞ عرض بطاقات';
    });
  }
  window.uipToggleDensity = toggleDensity;
  window.uipToggleTblMode = toggleTblMode;

  /* ----------------------------------------------------------------------
   * 3) Non-blocking Dialog Bridge (#4) + Undo Toast (#5)
   * -------------------------------------------------------------------- */
  if (!window.__origAlert && typeof window.alert === 'function') {
    window.__origAlert = window.alert.bind(window);
  }
  window.alert = function (msg) {
    var s = String(msg == null ? '' : msg).trim();
    if (!s) return;
    var isErr = /خطأ|فشل|لا يمكن|غير مسموح|مرفوض|تجاوز|مفقود|غير صحيح/.test(s);
    var isWarn = /تنبيه|تحذير|انتبه|اختر|اكتب|لازم|فاضي|مطلوب|أدخل/.test(s);
    var isOk = /تم |نجح|✅|حُفظ|اتحفظ/.test(s);
    var tp = isErr ? 'bad' : isWarn ? 'warn' : isOk ? 'ok' : 'info';
    toast(s, { type: tp, ms: Math.min(6500, Math.max(2800, s.length * 55)) });
  };

  window.uxPrompt = function (message, defaultValue, title) {
    return new Promise(function (resolve) {
      var ov = document.createElement('div');
      ov.className = 'ux-ov ov';
      ov.setAttribute('role', 'dialog');
      ov.setAttribute('aria-modal', 'true');
      ov.innerHTML = '<div class="ux-md" style="width:min(400px,100%)">' +
        '<h3>' + esc(title || 'إدخال') + '</h3>' +
        '<p style="margin:6px 0 10px;color:var(--tx);font-size:13.5px;line-height:1.6">' + esc(message || '') + '</p>' +
        '<input id="uipPromptIn" type="text" value="' + esc(defaultValue == null ? '' : defaultValue) + '" style="width:100%;margin-bottom:12px">' +
        '<div style="display:flex;gap:8px;justify-content:flex-end">' +
        '<button type="button" class="btn g sm" id="uipPromptNo">إلغاء</button>' +
        '<button type="button" class="btn sm" id="uipPromptOk">حفظ</button>' +
        '</div></div>';
      document.body.appendChild(ov);
      var inp = ov.querySelector('#uipPromptIn');
      var done = function (val) { ov.remove(); resolve(val); };
      ov.querySelector('#uipPromptNo').onclick = function () { done(null); };
      ov.querySelector('#uipPromptOk').onclick = function () { done(inp.value); };
      ov.onclick = function (e) { if (e.target === ov) done(null); };
      inp.onkeydown = function (e) {
        if (e.key === 'Enter') { e.preventDefault(); done(inp.value); }
        else if (e.key === 'Escape') { e.preventDefault(); done(null); }
      };
      setTimeout(function () { try { inp.focus(); inp.select(); } catch (e) {} }, 25);
    });
  };

  window.uxConfirmPro = function (opts) {
    opts = opts || {};
    return new Promise(function (resolve) {
      var ov = document.createElement('div');
      ov.className = 'ux-ov ov';
      ov.setAttribute('role', 'dialog');
      ov.setAttribute('aria-modal', 'true');
      var rows = Array.isArray(opts.lines) && opts.lines.length
        ? '<div style="margin:8px 0 12px;padding:8px 10px;border-radius:10px;background:var(--surf-2,rgba(148,163,184,.08));border:1px solid var(--bd);display:grid;gap:4px;font-size:12.5px">' +
          opts.lines.map(function (ln) {
            return '<div style="display:flex;justify-content:space-between;gap:8px"><span class="mut">' + esc(ln[0]) + '</span><b' + (ln[2] ? ' class="' + esc(ln[2]) + '"' : '') + '>' + esc(ln[1]) + '</b></div>';
          }).join('') + '</div>'
        : '';
      var okCls = opts.danger ? 'btn d sm' : 'btn sm';
      ov.innerHTML = '<div class="ux-md" style="width:min(410px,100%)">' +
        '<h3>' + esc(opts.title || 'تأكيد العملية') + '</h3>' +
        (opts.message ? '<p style="margin:6px 0 8px;font-size:13.5px;line-height:1.6">' + esc(opts.message) + '</p>' : '') +
        rows +
        '<div style="display:flex;gap:8px;justify-content:flex-end">' +
        '<button type="button" class="btn g sm" id="uipCNo">' + esc(opts.cancelText || 'إلغاء') + '</button>' +
        '<button type="button" class="' + okCls + '" id="uipCOk">' + esc(opts.okText || 'تأكيد') + '</button>' +
        '</div></div>';
      document.body.appendChild(ov);
      var done = function (val) { ov.remove(); resolve(val); };
      ov.querySelector('#uipCNo').onclick = function () { done(false); };
      ov.querySelector('#uipCOk').onclick = function () { done(true); };
      ov.onclick = function (e) { if (e.target === ov) done(false); };
      setTimeout(function () { try { ov.querySelector('#uipCOk').focus(); } catch (e) {} }, 25);
    });
  };

  window.uxUndo = function (message, undoFn, ms) {
    ms = ms || 6000;
    var wrap = document.getElementById('uxToastWrap');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.id = 'uxToastWrap';
      wrap.className = 'ux-toast-wrap';
      document.body.appendChild(wrap);
    }
    var el = document.createElement('div');
    el.className = 'ux-toast info';
    el.style.cssText = 'pointer-events:auto;flex-direction:column;align-items:stretch;--uip-ms:' + ms + 'ms';
    el.innerHTML = '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px">' +
      '<span>' + esc(message) + '</span>' +
      '<button type="button" class="uip-undo-btn">↩ تراجع</button>' +
      '</div><div class="uip-undo-bar"><i></i></div>';
    wrap.appendChild(el);
    var undone = false;
    var timer = setTimeout(function () { if (el.parentNode) el.remove(); }, ms + 80);
    el.querySelector('.uip-undo-btn').onclick = function () {
      if (undone) return;
      undone = true;
      clearTimeout(timer);
      el.remove();
      try { if (typeof undoFn === 'function') undoFn(); } catch (e) {}
      toast('تم التراجع بنجاح ✅', { type: 'ok' });
    };
  };

  /* ----------------------------------------------------------------------
   * 4) Unified Modals: role=dialog, aria-modal, Escape & Focus Trap (#6)
   * -------------------------------------------------------------------- */
  function upgradeModal(ov) {
    if (!ov || ov.nodeType !== 1) return;
    if (!ov.classList.contains('ov') && !ov.classList.contains('ux-ov')) return;
    if (!ov.getAttribute('role')) ov.setAttribute('role', 'dialog');
    if (!ov.getAttribute('aria-modal')) ov.setAttribute('aria-modal', 'true');
  }
  function getTopModal() {
    var list = document.querySelectorAll('.ov, .ux-ov');
    for (var i = list.length - 1; i >= 0; i--) {
      var el = list[i];
      if (el.offsetParent !== null || getComputedStyle(el).display !== 'none') return el;
    }
    return null;
  }
  function closeModal(ov) {
    if (!ov) return;
    var closeBtn = ov.querySelector('[id$="x"], [id$="X"], [id$="Close"], [id$="Cancel"], [data-close]');
    if (closeBtn && typeof closeBtn.click === 'function') { closeBtn.click(); return; }
    ov.remove();
  }
  function initModalObserver() {
    var obs = new MutationObserver(function (muts) {
      muts.forEach(function (m) {
        m.addedNodes.forEach(function (n) {
          if (n.nodeType === 1) {
            upgradeModal(n);
            if (n.querySelectorAll) n.querySelectorAll('.ov, .ux-ov').forEach(upgradeModal);
          }
        });
      });
    });
    obs.observe(document.body, { childList: true });
    document.querySelectorAll('.ov, .ux-ov').forEach(upgradeModal);
  }

  /* ----------------------------------------------------------------------
   * 5) Customizable Mobile Bottom Nav (#2)
   * -------------------------------------------------------------------- */
  var DEF_MNAV = ['pdb', 'sale', 'pay', 'prod'];
  window.getMobNavKeys = function () {
    try {
      var raw = JSON.parse(lsGet(K_MNAV, 'null'));
      if (Array.isArray(raw) && raw.length) return raw.slice(0, 4);
    } catch (e) {}
    return DEF_MNAV.slice();
  };
  window.saveMobNavKeys = function (keys) {
    var clean = (Array.isArray(keys) ? keys : DEF_MNAV).filter(Boolean).slice(0, 4);
    if (!clean.length) clean = DEF_MNAV.slice();
    lsSet(K_MNAV, JSON.stringify(clean));
    if (typeof S !== 'undefined' && S) S.mnav = clean;
    window.applyMobNav();
  };
  window.applyMobNav = function () {
    var nav = document.getElementById('mBotNav');
    if (!nav || typeof tabs === 'undefined') return;
    var keys = window.getMobNavKeys();
    var okFn = typeof tabOK === 'function' ? tabOK : function () { return true; };
    var chosen = [];
    keys.forEach(function (k) {
      var t = tabs.find(function (x) { return x[0] === k; });
      if (t && okFn(k) && chosen.indexOf(t) < 0) chosen.push(t);
    });
    if (!chosen.length) {
      tabs.forEach(function (t) { if (chosen.length < 4 && okFn(t[0])) chosen.push(t); });
    }
    var shortName = function (t) {
      if (t[0] === 'pdb') return 'الفلوس';
      if (t[0] === 'sale') return 'بيع';
      if (t[0] === 'pay') return 'الدفع';
      if (t[0] === 'prod') return 'منتجات';
      if (t[0] === 'epd') return 'مدينون';
      if (t[0] === 'dash') return 'اليوم';
      if (t[0] === 'kdb') return 'مؤشرات';
      if (t[0] === 'ca') return 'ذكاء';
      return String(t[2] || t[0]).split(' ')[0];
    };
    nav.innerHTML = chosen.map(function (t) {
      var active = (typeof tab !== 'undefined' && tab === t[0]) ? ' class="on"' : '';
      return '<button type="button" data-mb="' + esc(t[0]) + '"' + active + '><span>' + esc(t[1]) + '</span><small>' + esc(shortName(t)) + '</small></button>';
    }).join('') + '<button type="button" data-mb="__all"><span>☰</span><small>الكل</small></button>';
    nav.querySelectorAll('button').forEach(function (b) {
      b.onclick = function () {
        var k = b.dataset.mb;
        if (k === '__all') { if (typeof menu === 'function') menu(); }
        else if (typeof go === 'function') go(k);
      };
    });
  };

  /* ----------------------------------------------------------------------
   * 6) Responsive Mobile Cards + Toggle Bar (#18)
   * -------------------------------------------------------------------- */
  function stampTables() {
    var wraps = document.querySelectorAll('#view .tw');
    wraps.forEach(function (tw) {
      var tbl = tw.querySelector('table');
      if (!tbl) return;
      var ths = tbl.querySelectorAll('thead th');
      if (!ths.length || ths.length < 3) return;
      var labels = [];
      ths.forEach(function (th) { labels.push((th.textContent || '').trim().replace(/\s+/g, ' ')); });
      var rows = tbl.querySelectorAll('tbody tr');
      rows.forEach(function (tr) {
        var tds = tr.children;
        if (tds.length !== labels.length) return;
        for (var i = 0; i < tds.length; i++) {
          if (tds[i].tagName === 'TD' && !tds[i].hasAttribute('data-label')) {
            tds[i].setAttribute('data-label', labels[i] || '');
          }
        }
      });
      if (rows.length > 0 && labels.length >= 4 && !tw.classList.contains('uip-cardable')) {
        tw.classList.add('uip-cardable');
        var prev = tw.previousElementSibling;
        if (!prev || !prev.classList.contains('uip-tbl-bar')) {
          var bar = document.createElement('div');
          bar.className = 'uip-tbl-bar';
          var cur = lsGet(K_TBLMODE, 'cards');
          bar.innerHTML = '<button type="button" class="btn g sm uip-tbl-tog" style="min-height:26px;padding:2px 9px;font-size:11px">' + (cur === 'cards' ? '▤ عرض جدول' : '⊞ عرض بطاقات') + '</button>';
          bar.querySelector('button').onclick = toggleTblMode;
          tw.parentNode.insertBefore(bar, tw);
        }
      }
    });
  }

  /* ----------------------------------------------------------------------
   * 7) Keyboard Shortcuts Bar + Auto-focus (#15)
   * -------------------------------------------------------------------- */
  function injectKbdBar() {
    if (typeof tab === 'undefined' || tab !== 'sale') return;
    if (lsGet(K_KBDHINT, '1') === '0') return;
    var view = document.getElementById('view');
    if (!view || document.getElementById('uipKbdBar')) return;
    var bar = document.createElement('div');
    bar.id = 'uipKbdBar';
    bar.className = 'uip-kbd-bar';
    bar.innerHTML = '<span>⌨️ اختصارات سريعة:</span>' +
      '<span><kbd class="uip-kbd">F2</kbd> بحث سريع</span>' +
      '<span><kbd class="uip-kbd">F4</kbd> إتمام البيع</span>' +
      '<span><kbd class="uip-kbd">Ctrl+K</kbd> بحث الأوامر</span>' +
      '<span><kbd class="uip-kbd">Esc</kbd> إغلاق نافذة</span>' +
      '<button type="button" id="uipKbdHide" style="margin-inline-start:auto;border:0;background:transparent;color:var(--mut);cursor:pointer;font-size:11px">إخفاء ✕</button>';
    view.insertBefore(bar, view.firstChild);
    bar.querySelector('#uipKbdHide').onclick = function () { lsSet(K_KBDHINT, '0'); bar.remove(); };
  }

  function handleGlobalKeys(e) {
    if (e.key === 'Escape') {
      var top = getTopModal();
      if (top) { e.preventDefault(); closeModal(top); return; }
    }
    if (e.key === 'Tab') {
      var md = getTopModal();
      if (md) {
        var f = md.querySelectorAll('button:not([disabled]),[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])');
        if (f.length) {
          var first = f[0], last = f[f.length - 1];
          if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
          else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        }
      }
    }
    if (e.key === 'F2') {
      e.preventDefault();
      var q = document.querySelector('#pq, #eq, #epdq, #tlQ, #view input[type="search"]');
      if (q) { try { q.focus(); q.select(); } catch (_) {} }
      return;
    }
    if (e.key === 'F4' && typeof tab !== 'undefined' && tab === 'sale') {
      e.preventDefault();
      var btn = document.getElementById('chkbtn') || document.getElementById('sgo');
      if (btn) btn.click();
      return;
    }
  }

  /* ----------------------------------------------------------------------
   * 8) Upgrade #uxStickyCart to open Bottom Sheet Drawer (#16)
   * -------------------------------------------------------------------- */
  window.openCartSheet = function () {
    var old = document.getElementById('uipCartOv');
    if (old) old.remove();
    var items = (typeof CART !== 'undefined' && Array.isArray(CART)) ? CART : [];
    var ov = document.createElement('div');
    ov.id = 'uipCartOv';
    ov.className = 'ux-ov ov';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    var draw = function () {
      var cur = (typeof CART !== 'undefined' && Array.isArray(CART)) ? CART : [];
      var sub = cur.reduce(function (a, it) { return a + (+it.qty || 1) * (+it.price || 0); }, 0);
      var discEl = document.getElementById('sd');
      var disc = discEl ? (+discEl.value || 0) : 0;
      var net = Math.max(0, sub - disc);
      ov.innerHTML = '<div class="ux-md uip-sheet" style="width:min(460px,100%)">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><h3 style="margin:0">🛒 السلة (' + cur.length + ')</h3><button type="button" class="btn g sm" id="uipCsX">إغلاق</button></div>' +
        (cur.length
          ? '<div style="margin-top:8px;max-height:48vh;overflow:auto">' + cur.map(function (it, ix) {
              return '<div class="cart-line"><div style="flex:1;min-width:0"><b>' + esc(it.name || it.n || 'منتج') + '</b><div class="mut" style="font-size:11px">' + fmtNum(it.price) + ' × ' + (+it.qty || 1) + ' = ' + fmtNum((+it.qty || 1) * (+it.price || 0)) + '</div></div>' +
                '<div style="display:flex;gap:4px;align-items:center">' +
                '<button type="button" class="btn g sm" data-cq="' + ix + ':-1" style="min-width:28px;padding:2px 7px">−</button>' +
                '<b style="min-width:20px;text-align:center">' + (+it.qty || 1) + '</b>' +
                '<button type="button" class="btn g sm" data-cq="' + ix + ':1" style="min-width:28px;padding:2px 7px">+</button>' +
                '<button type="button" class="btn d sm" data-cr="' + ix + '" style="min-width:28px;padding:2px 7px">✕</button>' +
                '</div></div>';
            }).join('') + '</div>' +
            '<div class="cart-sum-box">' +
            '<div style="display:flex;justify-content:space-between;font-size:12.5px"><span class="mut">الإجمالي</span><b>' + fmtNum(sub) + '</b></div>' +
            (disc > 0 ? '<div style="display:flex;justify-content:space-between;font-size:12.5px"><span class="mut">الخصم</span><b class="warn">−' + fmtNum(disc) + '</b></div>' : '') +
            '<div style="display:flex;justify-content:space-between;font-size:15px;margin-top:4px;padding-top:4px;border-top:1px dashed var(--bd)"><b>الصافي</b><b class="ok">' + fmtNum(net) + '</b></div>' +
            '</div>' +
            '<div style="display:flex;gap:8px;margin-top:12px">' +
            '<button type="button" class="btn sm" id="uipCsGo" style="flex:1">✅ الذهاب لإتمام البيع</button>' +
            '</div>'
          : '<div class="uip-empty"><div class="uip-ei">🛒</div><b>السلة فاضية</b><small>ابحث عن منتج أو امسح باركود لإضافته</small></div>') +
        '</div>';
      ov.querySelector('#uipCsX').onclick = function () { ov.remove(); };
      ov.querySelectorAll('[data-cq]').forEach(function (b) {
        b.onclick = function () {
          var p = b.dataset.cq.split(':'), ix = +p[0], d = +p[1];
          if (!CART[ix]) return;
          CART[ix].qty = (+CART[ix].qty || 1) + d;
          if (CART[ix].qty <= 0) {
            var removed = CART.splice(ix, 1)[0];
            window.uxUndo('تم حذف ' + (removed.name || 'الصنف'), function () { CART.splice(ix, 0, removed); if (typeof render === 'function') render(); });
          }
          if (typeof render === 'function') render();
          draw();
        };
      });
      ov.querySelectorAll('[data-cr]').forEach(function (b) {
        b.onclick = function () {
          var ix = +b.dataset.cr;
          var removed = CART.splice(ix, 1)[0];
          if (removed) window.uxUndo('تم حذف ' + (removed.name || 'الصنف'), function () { CART.splice(ix, 0, removed); if (typeof render === 'function') render(); });
          if (typeof render === 'function') render();
          draw();
        };
      });
      var goBtn = ov.querySelector('#uipCsGo');
      if (goBtn) goBtn.onclick = function () {
        ov.remove();
        var el = document.getElementById('chkbtn') || document.getElementById('sgo') || document.getElementById('scart') || document.getElementById('cartBox');
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      };
    };
    ov.onclick = function (e) { if (e.target === ov) ov.remove(); };
    document.body.appendChild(ov);
    draw();
  };

  function wireStickyCartSheet() {
    var sc = document.getElementById('uxStickyCart');
    if (sc && !sc.__uipWired) {
      sc.__uipWired = true;
      sc.onclick = function (e) { e.preventDefault(); e.stopPropagation(); window.openCartSheet(); };
    }
  }

  /* ----------------------------------------------------------------------
   * 9) Quick Settle Drawer for E-Pay Debtors (#12)
   * -------------------------------------------------------------------- */
  window.openEpSettleDrawer = function (pid) {
    if (typeof S === 'undefined' || !S.ep || typeof epInfo !== 'function') return;
    var person = S.ep.find(function (x) { return x && x.id === pid; });
    if (!person) return;
    var info = epInfo(pid);
    var old = document.getElementById('uipSettleOv');
    if (old) old.remove();
    var ov = document.createElement('div');
    ov.id = 'uipSettleOv';
    ov.className = 'ux-ov ov';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    var hasBal = (info.bal || 0) > 0;
    var hasCr = (info.credit || 0) > 0;
    var netAmt = hasBal ? info.bal : hasCr ? info.credit : 0;
    var waMsg = hasBal
      ? 'السلام عليكم ' + person.name + '، المتبقي عليكم ' + fmtNum(info.bal) + '. شكراً لتعاملكم.'
      : hasCr
        ? 'السلام عليكم ' + person.name + '، ليكم رصيد عندنا ' + fmtNum(info.credit) + '.'
        : 'السلام عليكم ' + person.name + '، حسابكم مسوّى بالكامل ✅';
    ov.innerHTML = '<div class="ux-md uip-sheet" style="width:min(440px,100%)">' +
      '<div style="display:flex;justify-content:space-between;align-items:center"><h3 style="margin:0">⚡ تسوية سريعة — ' + esc(person.name) + '</h3><button type="button" class="btn g sm" id="uipStX">✕</button></div>' +
      (person.phone ? '<div class="mut" style="font-size:12px;margin-top:2px">📱 ' + esc(person.phone) + (person.area ? ' · 📍 ' + esc(person.area) : '') + '</div>' : '') +
      '<div class="uip-settle-grid">' +
      '<div class="uip-settle-box"><small class="mut">عليه (مستحق لنا)</small><div class="' + (hasBal ? 'warn' : '') + '" style="font-size:18px;font-weight:900">' + fmtNum(info.bal || 0) + '</div></div>' +
      '<div class="uip-settle-box"><small class="mut">ليه (مستحق له)</small><div class="' + (hasCr ? 'ok' : '') + '" style="font-size:18px;font-weight:900">' + fmtNum(info.credit || 0) + '</div></div>' +
      '</div>' +
      (netAmt > 0
        ? '<label style="display:block;font-size:12px;margin-bottom:8px">المبلغ المطلوب ' + (hasBal ? 'تحصيله' : 'صرفه') + '<input id="uipStAmt" type="number" step="any" min="0.01" value="' + netAmt + '" style="width:100%;margin-top:4px"></label>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
          '<button type="button" class="btn sm" id="uipStFull" style="flex:1">' + (hasBal ? '✅ تحصيل كامل (' + fmtNum(info.bal) + ')' : '💸 صرف كامل (' + fmtNum(info.credit) + ')') + '</button>' +
          '<button type="button" class="btn g sm" id="uipStPart">دفعة جزئية</button>' +
          '</div>'
        : '<div class="uip-empty" style="padding:12px"><div class="uip-ei">✅</div><b>الحساب متصفّي بالكامل</b></div>') +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;padding-top:10px;border-top:1px dashed var(--bd)">' +
      '<button type="button" class="btn g sm" id="uipStWa" style="flex:1">📲 تذكير واتساب</button>' +
      '<button type="button" class="btn g sm" id="uipStLedger" style="flex:1">📒 كشف الحساب</button>' +
      '</div></div>';
    document.body.appendChild(ov);
    var close = function () { ov.remove(); };
    ov.querySelector('#uipStX').onclick = close;
    ov.onclick = function (e) { if (e.target === ov) close(); };
    var settle = function (amt) {
      amt = Math.round((+amt || 0) * 100) / 100;
      if (!(amt > 0)) { toast('أدخل مبلغاً صحيحاً', { type: 'warn' }); return; }
      var recId = (typeof uid === 'function') ? uid() : String(Date.now());
      if (hasBal) {
        var take = Math.min(amt, info.bal);
        S.epp.push({ id: recId, co: (typeof mdxCoId === 'function' ? mdxCoId() : ''), pid: pid, amt: take, pm: 'cash', ref: 'تسوية سريعة', date: Date.now() });
        if (typeof logA === 'function') logA('تسوية سريعة تحصيل ' + person.name + ': ' + fmtNum(take));
        close();
        if (typeof save === 'function') save();
        if (typeof render === 'function') render();
        window.uxUndo('تم تحصيل ' + fmtNum(take) + ' من ' + person.name, function () {
          S.epp = (S.epp || []).filter(function (x) { return x.id !== recId; });
          if (typeof save === 'function') save();
          if (typeof render === 'function') render();
        });
      } else if (hasCr) {
        var pay = Math.min(amt, info.credit);
        var eppRec = { id: recId, co: (typeof mdxCoId === 'function' ? mdxCoId() : ''), pid: pid, amt: -pay, pm: 'cash', ref: 'صرف رصيد للعميل', date: Date.now() };
        S.epp.push(eppRec);
        if (typeof logA === 'function') logA('تسوية سريعة صرف ' + person.name + ': ' + fmtNum(pay));
        close();
        if (typeof save === 'function') save();
        if (typeof render === 'function') render();
        window.uxUndo('تم صرف ' + fmtNum(pay) + ' لـ ' + person.name, function () {
          S.epp = (S.epp || []).filter(function (x) { return x.id !== recId; });
          if (typeof save === 'function') save();
          if (typeof render === 'function') render();
        });
      }
    };
    var bFull = ov.querySelector('#uipStFull');
    if (bFull) bFull.onclick = function () { settle(netAmt); };
    var bPart = ov.querySelector('#uipStPart');
    if (bPart) bPart.onclick = function () { var v = ov.querySelector('#uipStAmt'); settle(v ? v.value : 0); };
    ov.querySelector('#uipStWa').onclick = function () {
      if (typeof window.openWaModal === 'function') window.openWaModal(waMsg);
      else if (person.phone) {
        var ph = String(person.phone).replace(/\D/g, '');
        if (ph.startsWith('0')) ph = '2' + ph;
        window.open('https://wa.me/' + ph + '?text=' + encodeURIComponent(waMsg), '_blank', 'noopener');
      } else {
        try { navigator.clipboard.writeText(waMsg); toast('تم نسخ رسالة التذكير ✅', { type: 'ok' }); } catch (_) {}
      }
    };
    ov.querySelector('#uipStLedger').onclick = function () {
      close();
      var b = document.querySelector('[data-epl="' + pid + '"]');
      if (b) b.click();
    };
  };

  /* ----------------------------------------------------------------------
   * 10) Data Trust Badges (#20)
   * -------------------------------------------------------------------- */
  function injectTrustBadge() {
    if (typeof tab === 'undefined' || typeof S === 'undefined') return;
    var view = document.getElementById('view');
    if (!view || document.getElementById('uipTrust')) return;
    var issues = [];
    if (tab === 'sale') {
      var neg = (S.products || []).filter(function (p) { return p && (+p.stock || 0) < 0; }).length;
      if (neg > 0) issues.push('⚠️ ' + neg + ' منتج بمخزون سالب');
    } else if (tab === 'epd') {
      var phMap = {};
      (S.ep || []).forEach(function (x) {
        var k = String((x && x.phone) || '').replace(/\D/g, '');
        if (k.length >= 8) phMap[k] = (phMap[k] || 0) + 1;
      });
      var dup = Object.keys(phMap).filter(function (k) { return phMap[k] > 1; }).length;
      if (dup > 0) issues.push('⚠️ ' + dup + ' رقم موبايل مكرّر في مديني الدفع');
      var noName = (S.pt || []).filter(function (x) { return x && !x.pid && !String(x.ref || '').trim() && x.type !== 'trin' && x.type !== 'tout'; }).length;
      if (noName > 0) issues.push('ℹ️ ' + noName + ' عملية دفع بدون اسم عميل');
    } else if (tab === 'dash') {
      var lastBk = +S.lastBk || 0;
      if (!lastBk) issues.push('⚠️ مفيش نسخة احتياطية محفوظة بعد');
      else if (Date.now() - lastBk > 3 * 86400000) issues.push('ℹ️ آخر نسخة احتياطية من ' + Math.floor((Date.now() - lastBk) / 86400000) + ' يوم');
    } else {
      return;
    }
    var div = document.createElement('div');
    div.id = 'uipTrust';
    div.className = 'uip-trust ' + (issues.length ? 'warn' : 'ok');
    div.innerHTML = issues.length
      ? '<b>فحص جودة البيانات:</b> ' + issues.map(esc).join(' · ')
      : '<b>✓ سلامة البيانات:</b> كل المؤشرات الأساسية في هذه الصفحة متطابقة ومظبوطة';
    view.insertBefore(div, view.firstChild);
  }

  /* ----------------------------------------------------------------------
   * 11) Smart Empty State helper (#19)
   * -------------------------------------------------------------------- */
  function enhanceEmptyStates() {
    var view = document.getElementById('view');
    if (!view) return;
    view.querySelectorAll('.empty').forEach(function (el) {
      if (el.dataset.uipEmp) return;
      el.dataset.uipEmp = '1';
      var qInput = view.querySelector('#eq, #epdq, #pq, #tlQ, #custq, #prodq');
      if (qInput && qInput.value && qInput.value.trim()) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn g sm';
        btn.style.marginTop = '8px';
        btn.textContent = '↺ مسح البحث وعرض الكل';
        btn.onclick = function () {
          qInput.value = '';
          qInput.dispatchEvent(new Event('input', { bubbles: true }));
        };
        el.appendChild(btn);
      }
    });
  }

  /* ----------------------------------------------------------------------
   * 12) Inject Density Toggle into Quick Settings Modal (#9)
   * -------------------------------------------------------------------- */
  function injectDensityInSettings() {
    var qs = document.querySelector('.ux-md');
    if (!qs || !/تفضيلات الواجهة/.test(qs.textContent || '') || qs.querySelector('#uipDensBox')) return;
    var cur = lsGet(K_DENSITY, 'comfort');
    var box = document.createElement('div');
    box.id = 'uipDensBox';
    box.className = 'card';
    box.style.cssText = 'margin:0;padding:10px';
    box.innerHTML = '<b>📐 كثافة العرض (للقوائم والجداول)</b><div style="display:flex;gap:6px;margin-top:8px">' +
      '<button type="button" class="btn ' + (cur === 'comfort' ? '' : 'g') + ' sm" data-uipdens="comfort" style="flex:1">مريح</button>' +
      '<button type="button" class="btn ' + (cur === 'compact' ? '' : 'g') + ' sm" data-uipdens="compact" style="flex:1">مضغوط (أكتر صفوف)</button>' +
      '</div>';
    var grid = qs.querySelector('div[style*="display:grid"]');
    if (grid) grid.insertBefore(box, grid.children[1] || null);
    box.querySelectorAll('[data-uipdens]').forEach(function (b) {
      b.onclick = function () {
        lsSet(K_DENSITY, b.dataset.uipdens);
        applyDensity();
        box.querySelectorAll('[data-uipdens]').forEach(function (x) { x.classList.toggle('g', x.dataset.uipdens !== b.dataset.uipdens); });
        toast(b.dataset.uipdens === 'compact' ? 'تم تفعيل العرض المضغوط 📐' : 'تم تفعيل العرض المريح 🛋️', { type: 'ok' });
      };
    });
  }

  /* ----------------------------------------------------------------------
   * 13) Pass runner & hook into render()
   * -------------------------------------------------------------------- */
  function runPass() {
    try { applyDensity(); } catch (e) {}
    try { applyTblMode(); } catch (e) {}
    try { stampTables(); } catch (e) {}
    try { injectKbdBar(); } catch (e) {}
    try { wireStickyCartSheet(); } catch (e) {}
    try { injectTrustBadge(); } catch (e) {}
    try { enhanceEmptyStates(); } catch (e) {}
    try { injectDensityInSettings(); } catch (e) {}
    try { window.applyMobNav(); } catch (e) {}
  }

  function hookRender() {
    if (typeof window.render === 'function' && !window.render.__uipHooked) {
      var orig = window.render;
      var wrapped = function () {
        var r = orig.apply(this, arguments);
        setTimeout(runPass, 0);
        return r;
      };
      wrapped.__uipHooked = true;
      window.render = wrapped;
    }
  }

  function init() {
    injectCSS();
    applyDensity();
    applyTblMode();
    initModalObserver();
    document.addEventListener('keydown', handleGlobalKeys, true);
    document.addEventListener('click', function () { setTimeout(injectDensityInSettings, 40); });
    hookRender();
    setTimeout(function () { hookRender(); runPass(); }, 60);
    setTimeout(runPass, 350);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

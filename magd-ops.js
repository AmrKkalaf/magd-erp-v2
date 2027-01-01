/* ============================================================
   Magd ERP v3.8.0 — magd-ops.js
   Pro Operations Suite (8 Commercial Modules — Audited & Hardened):
   1) Smart Egyptian Cash SMS Parser + inline live preview + dup-ref guard
   2) Tiered Commission Engine + overlap detection + Profit Erosion Guard
   3) Shift Handover & Cash Denomination Counter (draft-safe + breakdown + PNG)
   4) Anti-Fraud Owner Alerts + PBKDF2 Manager PIN Policy
   5) Promise-to-Pay Debt Collection Tracker (search/filter + safe row save + WA)
   6) Profit Allocation + Recurring Bills (day-31 safe month rollover + due badge)
   7) Product Bundles (up to 4 items, all products) & Wholesale Pricing
   8) Time Machine Restore Points (cleanState safe) + Quote-aware CSV Importer
   ============================================================ */
(function () {
  'use strict';

  var VER = '3.8.0';
  var K_SNAPS = 'magd_ops_snaps';
  var ACTIVE_TAB = 'sms';
  var DENOMS = [200, 100, 50, 20, 10, 5, 1];
  var SHIFT_DRAFT = { d: {}, coins: '', from: '', to: '', note: '' };
  var P2P_Q = '', P2P_F = 'all';

  function esc(x) {
    return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function n(x) { var v = Number(x); return Number.isFinite(v) ? v : 0; }
  function r2(x) { return Math.round(n(x) * 100) / 100; }
  function fmtM(x) {
    var v = r2(x);
    var cur = (typeof window !== 'undefined' && window.__mdxCur) ? window.__mdxCur : 'ج';
    var sg = v < 0 ? '-' : '';
    return '\u2066' + sg + Math.abs(v).toLocaleString('en-US', { maximumFractionDigits: 2 }) + '\u2069 ' + cur;
  }
  function fmtDT(ts) {
    if (!ts) return '—';
    try {
      var d = new Date(ts);
      var dd = d.toLocaleDateString('en-GB');
      var hh = String(d.getHours()).padStart(2, '0'), mm = String(d.getMinutes()).padStart(2, '0');
      return dd + ' ' + hh + ':' + mm;
    } catch (e) { return '—'; }
  }
  function localIso(ts) {
    var d = new Date(ts == null ? Date.now() : ts);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }
  function addOneMonthIso(iso) {
    var parts = String(iso || localIso()).split('-').map(Number);
    var y = parts[0] || new Date().getFullYear(), m = (parts[1] || (new Date().getMonth() + 1)) - 1, d = parts[2] || 1;
    var ny = m === 11 ? y + 1 : y, nm = (m + 1) % 12;
    var maxD = new Date(ny, nm + 1, 0).getDate();
    return ny + '-' + String(nm + 1).padStart(2, '0') + '-' + String(Math.min(d, maxD)).padStart(2, '0');
  }
  function notify(msg, type) {
    if (typeof window.uxToast === 'function') window.uxToast(msg, { type: type || 'ok' });
    else if (typeof window.toast === 'function') window.toast(msg);
  }
  function genId(pfx) {
    try { if (typeof uid === 'function') return uid(); } catch (e) {}
    return (pfx || 'op') + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
  }
  function arToEnDigits(s) {
    return String(s || '').replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); })
      .replace(/[۰-۹]/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'.indexOf(d); })
      .replace(/[٫،٬]/g, function (c) { return c === '٫' ? '.' : ','; });
  }
  function normAr(s) {
    return arToEnDigits(s).toLowerCase()
      .replace(/[\u064B-\u065F\u0670]/g, '')
      .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').trim();
  }
  function saveState() {
    try { if (typeof save === 'function') save(); } catch (e) {}
  }
  function safeCo() {
    try { if (typeof mdxCoId === 'function') return mdxCoId(); } catch (e) {}
    return '';
  }
  function dayStart(ts) {
    var d = new Date(ts || Date.now()); d.setHours(0, 0, 0, 0); return d.getTime();
  }
  function byDataAttr(root, attr, val) {
    var nodes = (root || document).querySelectorAll('[' + attr + ']');
    for (var i = 0; i < nodes.length; i++) {
      if (nodes[i].getAttribute(attr) === val) return nodes[i];
    }
    return null;
  }
  function splitCsvLine(line, sep) {
    var out = [], cur = '', inQ = false;
    for (var i = 0; i < line.length; i++) {
      var ch = line[i];
      if (ch === '"') {
        if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
        else inQ = !inQ;
      } else if (ch === sep && !inQ) {
        out.push(cur.trim()); cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  }
  function ensureOpsState() {
    if (typeof S === 'undefined' || !S) return {};
    if (!S.opsTiers || typeof S.opsTiers !== 'object') {
      S.opsTiers = {
        '__default': [
          { min: 0, max: 500, mode: 'flat', val: 5 },
          { min: 501, max: 1000, mode: 'flat', val: 10 },
          { min: 1001, max: 5000, mode: 'pct', val: 1 },
          { min: 5001, max: 9999999, mode: 'pct', val: 0.8 }
        ]
      };
    }
    if (!Array.isArray(S.opsShifts)) S.opsShifts = [];
    if (!S.opsSec || typeof S.opsSec !== 'object') {
      S.opsSec = { pinHash: '', maxDiscPct: 10, maxDiscAmt: 100, lockBelowCost: true };
    }
    if (!Array.isArray(S.opsAlerts)) S.opsAlerts = [];
    if (!S.opsFollowups || typeof S.opsFollowups !== 'object') S.opsFollowups = {};
    if (!S.opsAlloc || typeof S.opsAlloc !== 'object') {
      S.opsAlloc = { ownerPct: 30, reservePct: 20, capitalPct: 50 };
    }
    if (!Array.isArray(S.opsBills)) S.opsBills = [];
    if (!Array.isArray(S.opsBundles)) S.opsBundles = [];
    if (!S.opsWholesale || typeof S.opsWholesale !== 'object') {
      S.opsWholesale = { minQty: 3, mode: 'useWholesale', pctOff: 5, active: true };
    }
    return S;
  }

  /* ---------- 1) Smart Egyptian Cash SMS Parser ---------- */
  function parseCashSms(rawText) {
    var orig = String(rawText || '').trim();
    var txt = arToEnDigits(orig);
    var norm = normAr(orig);
    var res = {
      raw: orig, prov: '', type: '', amt: 0, phone: '', ref: '',
      balanceAfter: null, dupRef: false, confidence: 0, reasons: []
    };
    if (!orig) return res;

    if (/فودافون|vodafone|vf\s*cash|\*9#|\bvf[0-9]{4,}/i.test(norm)) { res.prov = 'فودافون كاش'; res.confidence += 25; res.reasons.push('فودافون كاش'); }
    else if (/انستاباي|instapay|ipn/.test(norm)) { res.prov = 'انستاباي'; res.confidence += 25; res.reasons.push('إنستاباي'); }
    else if (/اورنج|اورانج|orange\s*cash|orange/.test(norm)) { res.prov = 'أورنج كاش'; res.confidence += 25; res.reasons.push('أورنج كاش'); }
    else if (/اتصالات|etisalat|e&\s*cash/.test(norm)) { res.prov = 'اتصالات كاش'; res.confidence += 25; res.reasons.push('اتصالات كاش'); }
    else if (/فوري|fawry/.test(norm)) { res.prov = 'فوري'; res.confidence += 25; res.reasons.push('فوري'); }

    if (/تم استلام|استلمت|وصل لك|تم ايداع|تم اضافة|اضيف لحسابك|received|credited|incoming/.test(norm)) {
      res.type = 'wd'; res.confidence += 25; res.reasons.push('استلام/داخل');
    } else if (/تم تحويل|تم ارسال|تم سحب|تم خصم|تم دفع|transferred|sent|debited|paid|withdrawn/.test(norm)) {
      res.type = 'dep'; res.confidence += 25; res.reasons.push('إرسال/خارج');
    }

    var amtPatterns = [
      /(?:مبلغ|بقيمة|بمبلغ|amount|received|sent|transferred|paid)\s*[:\-]?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i,
      /([0-9][0-9,]*(?:\.[0-9]{1,2})?)\s*(?:جنيه|ج\.م|جم|ج|egp|le)\b/i
    ];
    for (var i = 0; i < amtPatterns.length; i++) {
      var m = txt.match(amtPatterns[i]);
      if (m && m[1]) {
        var val = Number(m[1].replace(/,/g, ''));
        if (val > 0 && val < 10000000) {
          res.amt = r2(val); res.confidence += 30; res.reasons.push('المبلغ'); break;
        }
      }
    }

    var balM = txt.match(/(?:رصيدك الحالي|الرصيد الحالي|رصيدك|balance)\s*[:\-]?\s*(?:هو)?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i);
    if (balM && balM[1]) res.balanceAfter = r2(Number(balM[1].replace(/,/g, '')));

    var phM = txt.match(/(?:\+?20)?(01[0125][0-9]{8})\b/);
    if (phM && phM[1]) { res.phone = phM[1]; res.confidence += 10; res.reasons.push('رقم العميل'); }

    var refM = txt.match(/(?:رقم العملية|مرجع|المرجع|رقم المرجع|ref(?:erence)?|txn|id|ترخيص)\s*[:\-#]?\s*([A-Z0-9]{5,24})/i);
    if (refM && refM[1]) { res.ref = refM[1].trim(); res.confidence += 10; res.reasons.push('رقم المرجع'); }

    if (res.ref && typeof S !== 'undefined' && Array.isArray(S.pt)) {
      var lowRef = normAr(res.ref).replace(/#/g, '');
      res.dupRef = S.pt.some(function (x) {
        return x && normAr(x.ref || '').replace(/#/g, '').indexOf(lowRef) !== -1;
      });
    }
    res.confidence = Math.min(100, res.confidence);
    return res;
  }

  function smsPreviewHtml(p, btnId) {
    if (!p || !p.raw) return '';
    var badgeCls = p.confidence >= 70 ? 'ok' : p.confidence >= 40 ? 'warn' : 'bad';
    return '<div class="card" style="margin:0;padding:10px;border-inline-start:4px solid ' + (p.dupRef ? '#ef4444' : 'var(--pri)') + '">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;gap:6px;flex-wrap:wrap"><b>نتيجة التحليل</b><span class="ux-chip ' + badgeCls + '">دقة ' + p.confidence + '%</span></div>' +
      (p.dupRef ? '<div class="bad" style="font-size:12px;font-weight:700;margin-bottom:6px">⚠️ تحذير: رقم العملية «' + esc(p.ref) + '» مسجّل بالفعل في سجل الدفع!</div>' : '') +
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:6px;font-size:12.5px">' +
      '<div>المحفظة: <b>' + esc(p.prov || 'غير محددة') + '</b></div>' +
      '<div>النوع: <b>' + (p.type === 'wd' ? '📥 استلام/سحب' : p.type === 'dep' ? '📤 إرسال/إيداع' : 'غير محدد') + '</b></div>' +
      '<div>المبلغ: <b>' + (p.amt > 0 ? fmtM(p.amt) : '—') + '</b></div>' +
      '<div>رقم العميل: <b>' + esc(p.phone || '—') + '</b></div>' +
      '<div>المرجع: <b>' + esc(p.ref || '—') + '</b></div>' +
      '<div>الرصيد بعد: <b>' + (p.balanceAfter != null ? fmtM(p.balanceAfter) : '—') + '</b></div></div>' +
      (p.amt > 0 ? '<div style="margin-top:10px"><button type="button" class="btn sm" id="' + btnId + '" style="width:100%">✅ تعبئة نموذج الدفع فوراً</button></div>' : '<div class="warn" style="font-size:12px;margin-top:8px">لم يُعثر على مبلغ واضح — تأكد أن الرسالة تحتوي على المبلغ.</div>') +
      '</div>';
  }

  function applyParsedToForm(p) {
    if (!p || !p.amt) { notify('لا يوجد مبلغ واضح لتعبئته', 'warn'); return false; }
    try { if (typeof tab !== 'undefined' && tab !== 'pay' && typeof go === 'function') go('pay'); } catch (e) {}
    function fill(attempt) {
      var yf = document.getElementById('yf');
      if (!yf) {
        if (attempt < 5) { setTimeout(function () { fill(attempt + 1); }, 90); return; }
        notify('افتح تبويب الدفع لتعبئة النموذج', 'warn'); return;
      }
      if (p.prov && yf.elements.prov) {
        var opts = Array.prototype.slice.call(yf.elements.prov.options);
        var match = opts.find(function (o) { return normAr(o.value) === normAr(p.prov) || normAr(o.value).indexOf(normAr(p.prov.split(' ')[0])) !== -1; });
        if (match) yf.elements.prov.value = match.value;
      }
      if (p.type && yf.elements.type) yf.elements.type.value = p.type;
      if (p.amt && yf.elements.amt) yf.elements.amt.value = p.amt;
      if (yf.elements.ref) {
        var refParts = [];
        if (p.phone) refParts.push(p.phone);
        if (p.ref) refParts.push('#' + p.ref);
        if (refParts.length) yf.elements.ref.value = refParts.join(' · ');
      }
      yf.dispatchEvent(new Event('change', { bubbles: true }));
      yf.dispatchEvent(new Event('input', { bubbles: true }));
      var fee = calcTierFee(yf.elements.prov ? yf.elements.prov.value : '', p.amt);
      if (fee > 0 && yf.elements.fee && !(n(yf.elements.fee.value) > 0)) {
        yf.elements.fee.value = fee;
        yf.dispatchEvent(new Event('input', { bubbles: true }));
      }
      try { yf.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
      notify(p.dupRef ? '⚠️ تم التعبئة — انتبه! رقم المرجع مسجّل من قبل!' : '✅ تم تعبئة عملية الدفع من الرسالة', p.dupRef ? 'warn' : 'ok');
    }
    setTimeout(function () { fill(0); }, 80);
    return true;
  }

  function openSmsModal() {
    var ov = document.createElement('div'); ov.className = 'ux-ov ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
    ov.innerHTML = '<div class="ux-md"><h3>📋 لصق رسالة SMS (فودافون كاش / إنستاباي / فوري)</h3>' +
      '<p class="mut" style="font-size:12px;margin:0 0 8px">الزق رسالة التحويل هنا والسيستم هيقرأ المبلغ والنوع والرقم والمرجع أوفلاين 100% ويتأكد إنها مش مكررة.</p>' +
      '<textarea id="opsSmsIn" rows="4" placeholder="مثال: تم استلام مبلغ 1500 جنيه من رقم 01012345678 رقم العملية ABC123456 رصيدك الحالي 8500 جنيه" style="width:100%;font:inherit;padding:9px;border-radius:10px;border:1px solid var(--bd);background:var(--card);color:var(--tx)"></textarea>' +
      '<div style="display:flex;gap:6px;margin:8px 0;flex-wrap:wrap">' +
      '<button type="button" class="btn g sm" id="opsSmsPaste">📥 لصق من الحافظة</button>' +
      '<button type="button" class="btn sm" id="opsSmsParse">🔍 تحليل الرسالة</button></div>' +
      '<div id="opsSmsOut"></div>' +
      '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:10px">' +
      '<button type="button" class="btn g sm" id="opsSmsX">إغلاق</button></div></div>';
    document.body.appendChild(ov);
    var inp = ov.querySelector('#opsSmsIn'), out = ov.querySelector('#opsSmsOut');
    function showParsed() {
      var p = parseCashSms(inp.value);
      out.innerHTML = smsPreviewHtml(p, 'opsSmsFill');
      var fb = out.querySelector('#opsSmsFill');
      if (fb) fb.onclick = function () { applyParsedToForm(p); ov.remove(); };
    }
    inp.oninput = showParsed;
    ov.querySelector('#opsSmsParse').onclick = showParsed;
    ov.querySelector('#opsSmsPaste').onclick = async function () {
      try { var t = await navigator.clipboard.readText(); if (t) { inp.value = t; showParsed(); } else notify('الحافظة فاضية', 'warn'); }
      catch (e) { notify('اسمح بقراءة الحافظة أو الصق يدوياً (Ctrl+V)', 'warn'); }
    };
    ov.querySelector('#opsSmsX').onclick = function () { ov.remove(); };
    ov.onclick = function (e) { if (e.target === ov) ov.remove(); };
  }

  /* ---------- 2) Tiered Commission Engine & Profit Erosion Guard ---------- */
  function getTiersFor(prov) {
    ensureOpsState();
    var t = S.opsTiers;
    if (prov && Array.isArray(t[prov]) && t[prov].length) return t[prov];
    return Array.isArray(t.__default) ? t.__default : [];
  }
  function findTierIssues(tiers) {
    var sorted = (tiers || []).map(function (t, i) { return { min: n(t.min), max: n(t.max), i: i }; }).sort(function (a, b) { return a.min - b.min; });
    var issues = [];
    for (var i = 0; i < sorted.length; i++) {
      if (sorted[i].max < sorted[i].min) issues.push('الشريحة #' + (sorted[i].i + 1) + ': الحد الأعلى أقل من الحد الأدنى.');
      if (i > 0 && sorted[i].min <= sorted[i - 1].max) issues.push('تداخل بين الشريحة (' + sorted[i - 1].min + '–' + sorted[i - 1].max + ') و(' + sorted[i].min + '–' + sorted[i].max + ').');
    }
    return issues;
  }
  function calcTierFee(prov, amt) {
    var a = n(amt);
    if (!(a > 0)) return 0;
    var tiers = getTiersFor(prov).slice().sort(function (x, y) { return n(x.min) - n(y.min); });
    for (var i = 0; i < tiers.length; i++) {
      var tr = tiers[i];
      if (!tr) continue;
      if (a >= n(tr.min) && a <= n(tr.max || 99999999)) {
        return tr.mode === 'pct' ? r2(a * n(tr.val) / 100) : r2(n(tr.val));
      }
    }
    return 0;
  }

  function enhancePayFormWithOps() {
    if (typeof tab === 'undefined' || tab !== 'pay') return;
    var yf = document.getElementById('yf');
    if (!yf) return;

    var oldTier = document.getElementById('opsTierApplyBtn');
    if (oldTier) oldTier.remove();
    if (!document.getElementById('opsSmsBtn')) {
      var b = document.createElement('button');
      b.type = 'button'; b.id = 'opsSmsBtn'; b.className = 'btn g sm';
      b.style.cssText = 'padding:4px 10px;min-height:30px;font-size:11.5px;border-color:var(--pri);color:var(--pri)';
      b.textContent = '📋 لصق SMS';
      b.title = 'قراءة رسالة تحويل فودافون كاش / إنستاباي تلقائياً';
      b.onclick = openSmsModal;
      var card = yf.closest('.card');
      var copyBtn = document.getElementById('uxYfCopyBtn');
      if (copyBtn && copyBtn.parentNode) {
        copyBtn.insertAdjacentElement('beforebegin', b);
      } else {
        var titleEl = card ? card.querySelector('b') : null;
        if (titleEl && titleEl.parentNode === card) {
          var hdr = document.createElement('div');
          hdr.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap';
          var acts = document.createElement('div');
          acts.style.cssText = 'display:flex;gap:6px;align-items:center;flex-wrap:wrap';
          card.insertBefore(hdr, titleEl);
          hdr.appendChild(titleEl);
          hdr.appendChild(acts);
          acts.appendChild(b);
        }
      }
    }

    if (!document.getElementById('opsLossWarn')) {
      var lw = document.createElement('div');
      lw.id = 'opsLossWarn'; lw.className = 'full';
      lw.style.cssText = 'display:none;grid-column:1 / -1;padding:8px 10px;border-radius:10px;font-size:12px;font-weight:700;line-height:1.5';
      var pv = document.getElementById('uxYfPreview') || yf.querySelector('button:not([type="button"])');
      if (pv && pv.parentNode === yf) pv.insertAdjacentElement('beforebegin', lw);
      else yf.appendChild(lw);
    }

    function updGuard() {
      var lw = document.getElementById('opsLossWarn');
      if (!lw) return;
      var amt = n(yf.elements.amt && yf.elements.amt.value);
      var fee = n(yf.elements.fee && yf.elements.fee.value);
      var cost = n(yf.elements.cost && yf.elements.cost.value);
      var prov = yf.elements.prov ? yf.elements.prov.value : '';
      var sug = calcTierFee(prov, amt);
      var net = fee - cost;
      if (amt > 0 && net < 0) {
        lw.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;grid-column:1 / -1;padding:8px 10px;border-radius:10px;font-size:12px;font-weight:700;border:1px solid #ef4444;background:rgba(239,68,68,.12);color:#ef4444';
        lw.innerHTML = '<span>🚨 حارس الربح: العملية دي بخسارة صافية (' + fmtM(net) + ')!</span>' +
          (sug > cost ? '<button type="button" class="btn sm" id="opsFixFeeBtn" style="min-height:28px;padding:3px 9px;font-size:11px">تطبيق ' + fmtM(sug) + '</button>' : '');
      } else if (amt >= 500 && fee === 0 && cost === 0) {
        lw.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;grid-column:1 / -1;padding:8px 10px;border-radius:10px;font-size:12px;font-weight:700;border:1px solid #f59e0b;background:rgba(245,158,11,.12);color:#f59e0b';
        lw.innerHTML = '<span>⚠️ انتبه: مبلغ كبير (' + fmtM(amt) + ') بدون عمولة!' + (sug > 0 ? ' المقترح: ' + fmtM(sug) : '') + '</span>' +
          (sug > 0 ? '<button type="button" class="btn sm" id="opsFixFeeBtn" style="min-height:28px;padding:3px 9px;font-size:11px">تطبيق الشريحة</button>' : '');
      } else {
        lw.style.display = 'none'; lw.innerHTML = '';
      }
      var fx = lw.querySelector('#opsFixFeeBtn');
      if (fx) fx.onclick = function () {
        if (yf.elements.fee) { yf.elements.fee.value = sug; yf.dispatchEvent(new Event('input', { bubbles: true })); }
      };
    }
    if (!yf.__opsBound) {
      yf.__opsBound = true;
      yf.addEventListener('input', updGuard);
      yf.addEventListener('change', updGuard);
    }
    updGuard();
  }

  /* ---------- 3) Shift Handover & Cash Denomination Counter ---------- */
  function liveDrawerExpected() {
    ensureOpsState();
    try {
      if (typeof window !== 'undefined' && typeof window.cashBal === 'function') return r2(window.cashBal());
    } catch (e) {}
    var openCash = n((S.cdr || []).reduce(function (a, c) { return Math.max(a, n(c && c.open)); }, 0));
    var t0 = dayStart(Date.now());
    var cashSales = (S.sales || []).filter(function (x) { return x && n(x.date) >= t0 && !x.credit; }).reduce(function (a, x) { return a + n(x.qty) * n(x.price); }, 0);
    var debtPay = (S.pay || []).filter(function (x) { return x && n(x.date) >= t0; }).reduce(function (a, x) { return a + n(x.amt); }, 0);
    var exp = (S.expenses || []).filter(function (x) { return x && n(x.date) >= t0; }).reduce(function (a, x) { return a + n(x.amt); }, 0);
    var peDrw = (S.pe || []).filter(function (x) { return x && n(x.date) >= t0 && x.src === 'drawer' && x.kind !== 'shop_paid'; }).reduce(function (a, x) {
      return a + (x.kind === 'settle' ? (x.dir === 'in' ? n(x.amt) : -n(x.amt)) : -n(x.amt));
    }, 0);
    var epCash = (S.pt || []).filter(function (x) { return x && n(x.date) >= t0 && !x.credit && (!x.pend || x.pendCashOut); }).reduce(function (a, x) {
      if (x.pend && x.pendCashOut) return a - n(x.amt);
      var isIn = x.type === 'wd' || x.type === 'trin';
      return a + (isIn ? (-n(x.amt) + n(x.fee) - n(x.cost)) : (n(x.amt) + n(x.fee) - n(x.cost)));
    }, 0);
    return r2(openCash + cashSales + debtPay + epCash + peDrw - exp);
  }
  function todayDrawerBreakdown() {
    var t0 = dayStart(Date.now()), t1 = t0 + 86400000;
    try { if (typeof cashNet === 'function') return cashNet(t0, t1); } catch (e) {}
    return null;
  }

  function exportShiftPng(sh) {
    try {
      var shop = (typeof S !== 'undefined' && S.shop) ? S.shop : 'Magd ERP';
      var cv = document.createElement('canvas'); cv.width = 860; cv.height = 540;
      var ctx = cv.getContext('2d');
      var g = ctx.createLinearGradient(0, 0, 860, 540); g.addColorStop(0, '#0f172a'); g.addColorStop(1, '#115e59');
      ctx.fillStyle = g; ctx.fillRect(0, 0, 860, 540);
      ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.fillRect(30, 30, 800, 480);
      ctx.direction = 'rtl'; ctx.textAlign = 'right';
      ctx.fillStyle = '#5eead4'; ctx.font = 'bold 22px Tahoma, Arial, sans-serif';
      ctx.fillText('محضر تسليم واستلام شفت — ' + shop, 800, 82);
      ctx.fillStyle = '#cbd5e1'; ctx.font = '14px Tahoma, Arial, sans-serif';
      ctx.fillText(fmtDT(sh.date), 800, 112);
      var rows = [
        ['المسلّم ← المستلم', (sh.from || '—') + '  ←  ' + (sh.to || '—')],
        ['الدرج الفعلي (عدّ الفئات)', fmtM(sh.actual)],
        ['الدرج المتوقع (النظام)', fmtM(sh.expected)],
        ['الفرق (عجز / زيادة)', (sh.diff > 0 ? '+' : '') + fmtM(sh.diff)],
        ['إجمالي المحافظ', fmtM(sh.walTotal)],
        ['عمليات دفع معلّقة', String(sh.pendingEp || 0) + ' عملية']
      ];
      rows.forEach(function (rw, i) {
        var y = 160 + i * 52;
        ctx.fillStyle = 'rgba(15,23,42,0.72)'; ctx.fillRect(60, y - 30, 740, 42);
        ctx.fillStyle = '#94a3b8'; ctx.font = '15px Tahoma, Arial, sans-serif'; ctx.textAlign = 'right';
        ctx.fillText(rw[0], 780, y - 4);
        ctx.fillStyle = (i === 3 && sh.diff < 0) ? '#f87171' : (i === 3 && sh.diff > 0) ? '#4ade80' : '#fff';
        ctx.font = 'bold 17px Tahoma, Arial, sans-serif'; ctx.textAlign = 'left';
        ctx.fillText(rw[1], 80, y - 4);
      });
      ctx.fillStyle = '#94a3b8'; ctx.font = '12.5px Tahoma, Arial, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('Magd ERP v' + VER + (sh.note ? ' · ' + sh.note : ''), 430, 488);
      var a = document.createElement('a'); a.href = cv.toDataURL('image/png');
      a.download = 'magd-shift-' + localIso(sh.date) + '.png'; a.click();
      notify('تم تحميل صورة محضر الشفت ✅', 'ok');
    } catch (e) { notify('تعذر إنشاء صورة الشفت', 'bad'); }
  }

  /* ---------- 4) Anti-Fraud Owner Alerts + PBKDF2 Manager PIN ---------- */
  function logSecurityAlert(kind, msg, severity) {
    ensureOpsState();
    S.opsAlerts.unshift({
      id: genId('al'), co: safeCo(), date: Date.now(),
      kind: String(kind || 'info'), msg: String(msg || ''),
      severity: severity || 'warn',
      user: (typeof CU !== 'undefined' && CU && CU.name) ? CU.name : 'المستخدم',
      seen: false
    });
    if (S.opsAlerts.length > 200) S.opsAlerts.length = 200;
    saveState();
  }
  async function hashPin(pin) {
    var clean = String(pin || '').trim();
    if (window.PW && typeof window.PW.hash === 'function') return await window.PW.hash('ops_pin:' + clean);
    var buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('magd_pin:' + clean));
    return 'sha:' + Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }
  async function verifyPin(pin) {
    ensureOpsState();
    var stored = S.opsSec.pinHash;
    if (!stored) return true;
    var clean = String(pin || '').trim();
    if (stored.indexOf('sha:') === 0) {
      var buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('magd_pin:' + clean));
      return ('sha:' + Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('')) === stored;
    }
    if (window.PW && typeof window.PW.verify === 'function') return await window.PW.verify('ops_pin:' + clean, stored);
    return false;
  }
  function promptManagerPin(reason) {
    return new Promise(function (resolve) {
      ensureOpsState();
      if (!S.opsSec.pinHash) { resolve(true); return; }
      var ov = document.createElement('div'); ov.className = 'ux-ov ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
      ov.innerHTML = '<div class="ux-md"><h3>🔐 موافقة المالك (Manager PIN)</h3>' +
        '<p class="mut" style="font-size:12.5px;margin:4px 0 10px">' + esc(reason || 'هذا الإجراء يحتاج رقم المالك السري للمتابعة.') + '</p>' +
        '<input id="opsPinTry" type="password" inputmode="numeric" maxlength="8" placeholder="••••" style="width:100%;font-size:20px;text-align:center;letter-spacing:8px;padding:10px">' +
        '<div id="opsPinErr" class="bad" style="font-size:12px;margin-top:6px;min-height:16px"></div>' +
        '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:8px">' +
        '<button type="button" class="btn g sm" id="opsPinNo">إلغاء</button>' +
        '<button type="button" class="btn sm" id="opsPinOk">تأكيد</button></div></div>';
      document.body.appendChild(ov);
      var inp = ov.querySelector('#opsPinTry');
      setTimeout(function () { try { inp.focus(); } catch (e) {} }, 40);
      var check = async function () {
        var ok = await verifyPin(inp.value);
        if (ok) { logSecurityAlert('pin_ok', 'موافقة المالك بـ PIN: ' + (reason || ''), 'ok'); ov.remove(); resolve(true); }
        else { ov.querySelector('#opsPinErr').textContent = 'رقم سري غير صحيح ❌'; logSecurityAlert('pin_fail', 'محاولة PIN خاطئة: ' + (reason || ''), 'bad'); inp.value = ''; inp.focus(); }
      };
      ov.querySelector('#opsPinOk').onclick = check;
      inp.onkeydown = function (e) { if (e.key === 'Enter') check(); };
      ov.querySelector('#opsPinNo').onclick = function () { ov.remove(); resolve(false); };
      ov.onclick = function (e) { if (e.target === ov) { ov.remove(); resolve(false); } };
    });
  }

  /* ---------- 5) Promise-to-Pay Debt Tracker (Exact ERP Balances) ---------- */
  function collectDebtors() {
    ensureOpsState();
    var out = [], nowP = Date.now() + 1;
    var seenC = {};
    (S.customers || []).forEach(function (c) {
      if (!c || !c.id) return;
      seenC[c.id] = true;
      var due = 0;
      try {
        if (typeof debt === 'function') due = n(debt(c.id));
        else {
          due = (S.sales || []).filter(function (x) { return x && x.cid === c.id && x.credit; }).reduce(function (a, x) { return a + n(x.qty) * n(x.price); }, 0)
            - (S.pay || []).filter(function (x) { return x && x.cid === c.id; }).reduce(function (a, x) { return a + n(x.amt); }, 0)
            + (S.dbt || []).filter(function (x) { return x && x.cid === c.id; }).reduce(function (a, x) { return a + n(x.amt); }, 0);
        }
      } catch (e) {}
      due = r2(due);
      if (due > 0.01) {
        var k = 'c:' + c.id;
        out.push({ key: k, kind: 'مبيعات', name: c.name || 'عميل', phone: c.phone || '', area: c.area || '', due: due, fu: S.opsFollowups[k] || null });
      }
    });
    (S.dbt || []).forEach(function (d) {
      if (!d || d.paid || (d.cid && seenC[d.cid])) return;
      var due = r2(Math.max(0, n(d.amt) - n(d.paidAmt)));
      if (due > 0.01) {
        var k = 'd:' + (d.id || d.name || 'x');
        out.push({ key: k, kind: 'دين يدوي', name: d.name || 'عميل', phone: d.phone || '', area: '', due: due, fu: S.opsFollowups[k] || null });
      }
    });
    // E-Pay Debtors — delegate directly to exact epInfo(pid).bal when available!
    var seenE = {};
    (S.ep || []).forEach(function (p) {
      if (!p || !p.id) return;
      seenE[p.id] = true;
      var due = 0;
      try {
        if (typeof epInfo === 'function') due = n(epInfo(p.id).bal);
        else {
          var ptCr = (S.pt || []).filter(function (x) { return x && x.pid === p.id && x.credit && n(x.date) < nowP; }).reduce(function (a, x) { return a + n(x.amt) + n(x.fee); }, 0);
          var ptPco = (S.pt || []).filter(function (x) { return x && x.pid === p.id && x.pend && x.pendCashOut && !x.credit && !x.transfer && n(x.date) < nowP; }).reduce(function (a, x) { return a + n(x.amt); }, 0);
          var ptTr = (S.pt || []).filter(function (x) { return x && x.pid === p.id && x.transfer && !x.credit && n(x.date) < nowP; }).reduce(function (a, x) { return a + Math.max(0, n(x.amt) - n(x.fee)); }, 0);
          var epdN = (S.epd || []).filter(function (x) { return x && x.pid === p.id && n(x.date) < nowP; }).reduce(function (a, x) { return a + (x.dir === 'out' ? -n(x.amt) : n(x.amt)); }, 0);
          var paid = (S.epp || []).filter(function (x) { return x && x.pid === p.id && n(x.date) < nowP; }).reduce(function (a, x) { return a + n(x.amt); }, 0)
            + (S.epm || []).filter(function (x) { return x && x.pid === p.id && x.type === 'in' && !x.pending && n(x.date) < nowP; }).reduce(function (a, x) { return a + n(x.amt); }, 0);
          var outC = (S.epm || []).filter(function (x) { return x && x.pid === p.id && x.type === 'out' && n(x.date) < nowP; }).reduce(function (a, x) { return a + n(x.amt); }, 0);
          due = Math.max(0, ptCr + ptPco - ptTr + epdN - paid + outC);
        }
      } catch (e) {}
      due = r2(due);
      if (due > 0.01) {
        var k = 'e:' + p.id;
        out.push({ key: k, kind: 'دفع إلكتروني', name: p.name || 'عميل دفع', phone: p.phone || '', area: p.area || '', due: due, fu: S.opsFollowups[k] || null });
      }
    });
    (S.epd || []).forEach(function (d) {
      if (!d || d.paid || d.dir === 'out' || (d.pid && seenE[d.pid])) return;
      var due = r2(Math.max(0, n(d.amt) - n(d.paidAmt)));
      if (due > 0.01) {
        var k = 'e:' + (d.pid || d.id || d.name);
        out.push({ key: k, kind: 'دفع إلكتروني', name: d.name || 'عميل دفع', phone: d.phone || '', area: '', due: due, fu: S.opsFollowups[k] || null });
      }
    });
    return out.sort(function (a, b) { return b.due - a.due; });
  }

  /* ---------- 6) Profit Allocation & Recurring Bills ---------- */
  function calcMonthNetProfit() {
    ensureOpsState();
    var now = new Date();
    var m0 = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    var sp = (S.sales || []).filter(function (x) { return x && n(x.date) >= m0; }).reduce(function (a, x) { return a + n(x.qty) * (n(x.price) - n(x.cost)); }, 0);
    var ret = (S.sr || []).filter(function (x) { return x && n(x.date) >= m0; }).reduce(function (a, x) {
      if (x.qty != null && x.price != null) return a + n(x.qty) * (n(x.price) - n(x.cost));
      return a + n(x.profit || x.total || x.amt);
    }, 0);
    var ep = (S.pt || []).filter(function (x) { return x && n(x.date) >= m0; }).reduce(function (a, x) { return a + n(x.fee) - n(x.cost); }, 0);
    var ex = (S.expenses || []).filter(function (x) { return x && n(x.date) >= m0; }).reduce(function (a, x) { return a + n(x.amt); }, 0);
    return { salesProfit: r2(sp - ret), returns: r2(ret), epProfit: r2(ep), expenses: r2(ex), net: r2(sp - ret + ep - ex) };
  }
  function dueBillsCount() {
    ensureOpsState();
    var now = Date.now();
    return (S.opsBills || []).filter(function (b) {
      if (!b || !b.nextDue) return false;
      var diffD = Math.ceil((new Date(b.nextDue + 'T23:59:59').getTime() - now) / 864e5);
      return diffD <= 3;
    }).length;
  }

  /* ---------- 7) Bundles & Auto Wholesale Pricing ---------- */
  function computeBundlePrice(b) {
    ensureOpsState();
    var cost = 0, retail = 0;
    (b.items || []).forEach(function (it) {
      var p = (S.products || []).find(function (x) { return x && x.id === it.pid; });
      if (!p) return;
      cost += n(p.cost) * n(it.qty || 1);
      retail += n(p.price) * n(it.qty || 1);
    });
    return { cost: r2(cost), retail: r2(retail), discount: r2(retail - n(b.price)), profit: r2(n(b.price) - cost) };
  }
  function applyWholesaleToCart() {
    ensureOpsState();
    var ws = S.opsWholesale || {};
    if (!ws.active || typeof CART === 'undefined' || !Array.isArray(CART)) return 0;
    var minQ = Math.max(2, Math.round(n(ws.minQty || 3))), changed = 0;
    CART.forEach(function (it) {
      if (!it || it.w || n(it.qty) < minQ) return;
      var p = (S.products || []).find(function (x) { return x && x.id === it.pid; });
      if (!p) return;
      var newP = ws.mode === 'pct' ? r2(n(p.price) * (1 - n(ws.pctOff) / 100)) : (n(p.wp) > 0 ? r2(n(p.wp)) : 0);
      if (newP > 0 && newP < n(it.price)) { it.price = newP; it.w = true; changed++; }
    });
    return changed;
  }

  /* ---------- 8) Time Machine Restore Points & Quote-Aware CSV Importer ---------- */
  function loadSnaps() {
    try { var r = localStorage.getItem(K_SNAPS); var a = r ? JSON.parse(r) : []; return Array.isArray(a) ? a : []; }
    catch (e) { return []; }
  }
  function saveSnaps(arr) {
    try { localStorage.setItem(K_SNAPS, JSON.stringify(arr.slice(0, 7))); return true; }
    catch (e) {
      for (var keep = Math.min(arr.length, 4); keep >= 1; keep--) {
        try { localStorage.setItem(K_SNAPS, JSON.stringify(arr.slice(0, keep))); return true; } catch (_) {}
      }
      return false;
    }
  }
  function takeRestorePoint(label) {
    ensureOpsState();
    var snap = {
      id: genId('sn'), date: Date.now(), label: String(label || 'لقطة يدوية'),
      stats: {
        products: (S.products || []).length, sales: (S.sales || []).length,
        customers: (S.customers || []).length, pt: (S.pt || []).length
      },
      data: JSON.stringify(S)
    };
    var list = loadSnaps(); list.unshift(snap);
    return { ok: saveSnaps(list), snap: snap };
  }
  function parseCsvPreview(raw, mode) {
    var lines = String(raw || '').split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
    if (!lines.length) return { rows: [], valid: 0, dup: 0, bad: 0 };
    var sep = lines[0].indexOf('\t') !== -1 ? '\t' : (lines[0].indexOf(';') !== -1 ? ';' : ',');
    var start = /الاسم|name|product|العميل|سعر/i.test(lines[0]) ? 1 : 0;
    var rows = [], valid = 0, dup = 0, bad = 0;
    var existingNames = {};
    var srcArr = mode === 'cust' ? (S.customers || []) : (S.products || []);
    srcArr.forEach(function (x) { if (x && x.name) existingNames[normAr(x.name)] = true; });
    for (var i = start; i < lines.length; i++) {
      var rawCols = splitCsvLine(lines[i], sep);
      var numCols = rawCols.map(function (c) { return arToEnDigits(c).replace(/,/g, ''); });
      var name = String(rawCols[0] || '').trim();
      if (!name) { bad++; rows.push({ status: 'bad', msg: 'اسم فارغ', name: '—' }); continue; }
      var isDup = !!existingNames[normAr(name)];
      if (mode === 'cust') {
        var phone = arToEnDigits(rawCols[1] || '').replace(/\D/g, '');
        var area = String(rawCols[2] || '').trim();
        if (isDup) dup++; else { valid++; existingNames[normAr(name)] = true; }
        rows.push({ status: isDup ? 'dup' : 'ok', name: name, phone: phone, area: area });
      } else {
        var cost = r2(numCols[1]), price = r2(numCols[2]), qty = Math.max(0, Math.round(n(numCols[3]))), barcode = String(rawCols[4] || '').trim();
        if (!(price > 0)) { bad++; rows.push({ status: 'bad', msg: 'سعر بيع غير صالح', name: name }); continue; }
        if (isDup) dup++; else { valid++; existingNames[normAr(name)] = true; }
        rows.push({ status: isDup ? 'dup' : 'ok', name: name, cost: cost, price: price, qty: qty, barcode: barcode });
      }
    }
    return { rows: rows, valid: valid, dup: dup, bad: bad };
  }

  /* ---------- UI Styling ---------- */
  function injectOpsCSS() {
    if (document.getElementById('opsStyle')) return;
    var st = document.createElement('style'); st.id = 'opsStyle';
    st.textContent = [
      '.ops-wrap{display:grid;grid-template-columns:minmax(0,1fr);gap:10px;max-width:100%;overflow-x:clip}',
      '.ops-wrap>*,.ops-wrap .card{min-width:0;max-width:100%;box-sizing:border-box}',
      '.ops-wrap .tw{max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch}',
      '.ops-hero{background:linear-gradient(135deg,#0f172a 0%,#0f766e 100%);color:#fff;border-radius:16px;padding:13px 16px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;box-shadow:0 10px 26px rgba(15,118,110,.22)}',
      '.ops-tabs{display:flex;gap:6px;flex-wrap:nowrap;overflow-x:auto;-webkit-overflow-scrolling:touch;scrollbar-width:none;padding:2px 0 4px;margin:0}',
      '.ops-tabs::-webkit-scrollbar{display:none}',
      '.ops-tab{flex:0 0 auto;border:1px solid var(--bd);background:var(--card);color:var(--tx);border-radius:999px;padding:7px 13px;font-size:12.5px;font-weight:700;cursor:pointer;min-height:36px;display:inline-flex;align-items:center;gap:5px;white-space:nowrap;transition:transform .14s ease,border-color .14s ease,background-color .14s ease}',
      '.ops-tab:hover{transform:translateY(-1px);border-color:var(--pri)}',
      '.ops-tab.on{background:var(--pri);border-color:var(--pri);color:#fff;box-shadow:0 4px 12px rgba(13,148,136,.3)}',
      '.ops-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px}',
      '.ops-k{background:var(--card);border:1px solid var(--bd);border-radius:12px;padding:10px 12px;border-inline-start:3px solid var(--pri)}',
      '.ops-k small{display:block;color:var(--mut);font-size:11px;margin-bottom:2px}',
      '.ops-k b{font-size:17px;font-variant-numeric:tabular-nums}',
      '.ops-den-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(108px,1fr));gap:7px}',
      '.ops-den-item{background:var(--surf-2,rgba(148,163,184,.08));border:1px solid var(--bd);border-radius:10px;padding:7px;text-align:center;transition:border-color .14s ease}',
      '.ops-den-item:focus-within{border-color:var(--pri)}',
      '.ops-den-item input{text-align:center;font-weight:700;margin-top:4px;width:100%}',
      '.ops-bdg{display:inline-block;padding:2px 7px;border-radius:999px;font-size:10.5px;font-weight:800}'
    ].join('\n');
    document.head.appendChild(st);
  }

  /* ---------- Render 8-Module Pro Ops Hub ---------- */
  function buildOpsHtml() {
    ensureOpsState();
    injectOpsCSS();
    var TABS = [
      ['sms', '📋', 'محلّل SMS'],
      ['tiers', '💹', 'شرائح العمولات'],
      ['shift', '🧮', 'إقفال الشفت'],
      ['sec', '🛡️', 'أمان وPIN'],
      ['p2p', '⏰', 'تحصيل الديون'],
      ['alloc', '🏦', 'الأرباح والفواتير'],
      ['bundle', '🎁', 'الباقات والجملة'],
      ['time', '⏪', 'آلة الزمن وExcel']
    ];
    var unseen = (S.opsAlerts || []).filter(function (a) { return a && !a.seen; }).length;
    var dueB = dueBillsCount();
    var h = '<div class="ops-wrap"><div class="ops-hero">' +
      '<div><div style="font-size:18px;font-weight:900">🚀 مركز العمليات الذكية — Pro Ops Suite</div>' +
      '<div style="font-size:11.5px;opacity:.88;margin-top:2px">8 أدوات احترافية أوفلاين · SMS · عمولات · شفت · أمان · تحصيل · أرباح · باقات · استعادة</div></div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap"><span style="background:rgba(255,255,255,.16);padding:5px 10px;border-radius:999px;font-size:12px">v' + VER + '</span>' +
      (unseen ? '<span style="background:#ef4444;padding:5px 10px;border-radius:999px;font-size:12px;font-weight:800">🚨 ' + unseen + ' تنبيه</span>' : '') +
      (dueB ? '<span style="background:#f59e0b;color:#111;padding:5px 10px;border-radius:999px;font-size:12px;font-weight:800">📅 ' + dueB + ' فاتورة</span>' : '') + '</div></div>';
    h += '<div class="ops-tabs">' + TABS.map(function (t) {
      var badge = (t[0] === 'sec' && unseen) ? ' (' + unseen + ')' : (t[0] === 'alloc' && dueB) ? ' (' + dueB + ')' : '';
      return '<button type="button" class="ops-tab ' + (ACTIVE_TAB === t[0] ? 'on' : '') + '" data-opstab="' + t[0] + '">' + t[1] + ' ' + t[2] + badge + '</button>';
    }).join('') + '</div>';

    if (ACTIVE_TAB === 'sms') h += renderSmsTab();
    else if (ACTIVE_TAB === 'tiers') h += renderTiersTab();
    else if (ACTIVE_TAB === 'shift') h += renderShiftTab();
    else if (ACTIVE_TAB === 'sec') h += renderSecTab();
    else if (ACTIVE_TAB === 'p2p') h += renderP2pTab();
    else if (ACTIVE_TAB === 'alloc') h += renderAllocTab();
    else if (ACTIVE_TAB === 'bundle') h += renderBundleTab();
    else if (ACTIVE_TAB === 'time') h += renderTimeTab();
    return h + '</div>';
  }

  function renderSmsTab() {
    return '<div class="card"><b>📋 محلّل رسائل فودافون كاش / إنستاباي / أورانج / اتصالات / فوري</b>' +
      '<p class="mut" style="font-size:12.5px;margin:6px 0 10px">الزق أي رسالة تحويل — هتظهرلك المعاينة الفورية تحت وتقدر تتأكد من عدم التكرار قبل التعبئة في نموذج الدفع (أوفلاين 100%).</p>' +
      '<textarea id="opsHubSms" rows="4" placeholder="مثال: تم استلام مبلغ 2,500 جنيه من رقم 01099887766 رقم العملية VF98765432 رصيدك الحالي 12,500 جنيه" style="width:100%;font:inherit;padding:10px;border-radius:10px;border:1px solid var(--bd);background:var(--card);color:var(--tx)"></textarea>' +
      '<div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">' +
      '<button type="button" class="btn g sm" id="opsHubPaste">📥 لصق من الحافظة</button>' +
      '<button type="button" class="btn g sm" id="opsHubDemo">🧪 رسالة تجريبية</button>' +
      '<button type="button" class="btn sm" id="opsHubParse">🔍 تحليل</button></div>' +
      '<div id="opsHubSmsRes" style="margin-top:10px"></div></div>';
  }

  function renderTiersTab() {
    var tiers = getTiersFor('__default');
    var issues = findTierIssues(tiers);
    return '<div class="card"><b>💹 شرائح العمولات التلقائية (لكل المحافظ)</b>' +
      '<p class="mut" style="font-size:12px;margin:4px 0 10px">بتشتغل تلقائي مع <b>«📋 لصق SMS»</b> و<b>«حارس تآكل الربح»</b> جوه نموذج الدفع لاقتراح العمولة الصح وتنبيهك لو العملية بخسارة.</p>' +
      (issues.length ? '<div class="card" style="margin:0 0 10px;padding:8px 10px;border-color:#f59e0b;background:rgba(245,158,11,.1);font-size:12px"><b>⚠️ ملاحظات في الشرائح:</b><br>' + issues.map(esc).join('<br>') + '</div>' : '') +
      '<div class="tw"><table><thead><tr><th>من مبلغ</th><th>إلى مبلغ</th><th>النوع</th><th>القيمة</th><th></th></tr></thead><tbody>' +
      tiers.map(function (t, i) {
        return '<tr><td><input type="number" data-tr-min="' + i + '" value="' + n(t.min) + '" style="width:90px"></td>' +
          '<td><input type="number" data-tr-max="' + i + '" value="' + n(t.max) + '" style="width:95px"></td>' +
          '<td><select data-tr-mode="' + i + '"><option value="flat" ' + (t.mode === 'flat' ? 'selected' : '') + '>ثابت (ج)</option><option value="pct" ' + (t.mode === 'pct' ? 'selected' : '') + '>نسبة (%)</option></select></td>' +
          '<td><input type="number" step="any" data-tr-val="' + i + '" value="' + n(t.val) + '" style="width:80px"></td>' +
          '<td><button type="button" class="btn d sm" data-tr-del="' + i + '">🗑</button></td></tr>';
      }).join('') +
      '</tbody></table></div>' +
      '<div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">' +
      '<button type="button" class="btn g sm" id="opsTrAdd">➕ إضافة شريحة</button>' +
      '<button type="button" class="btn sm" id="opsTrSave">💾 حفظ وترتيب الشرائح</button></div>' +
      '<div class="card" style="margin:12px 0 0;padding:10px;background:var(--surf-2,rgba(148,163,184,.08))"><b>🧪 تجربة فورية:</b><div style="display:flex;gap:8px;align-items:center;margin-top:6px;flex-wrap:wrap"><input id="opsTrTestAmt" type="number" placeholder="اكتب مبلغ مثلاً 1500" value="1500" style="max-width:190px"><span id="opsTrTestOut" class="ok" style="font-weight:800">العمولة المقترحة: ' + fmtM(calcTierFee('', 1500)) + '</span></div></div></div>';
  }

  function renderShiftTab() {
    var exp = liveDrawerExpected();
    var bd = todayDrawerBreakdown();
    var walTotal = 0;
    try { if (typeof PV !== 'undefined' && typeof wal === 'function') walTotal = PV.reduce(function (a, v) { return a + n(wal(v)); }, 0); } catch (e) {}
    var pendEp = (S.pt || []).filter(function (x) { return x && x.pend; }).length;
    var actInit = n(SHIFT_DRAFT.coins) + DENOMS.reduce(function (a, d) { return a + n(SHIFT_DRAFT.d[d]) * d; }, 0);
    var hasAny = actInit > 0 || SHIFT_DRAFT.coins !== '' || DENOMS.some(function (d) { return SHIFT_DRAFT.d[d] !== undefined && SHIFT_DRAFT.d[d] !== ''; });
    var diffInit = r2(actInit - exp);
    return '<div class="card"><b>🧮 عدّاد فئات النقدية وإقفال الشفت</b>' +
      '<div class="ops-grid" style="margin:10px 0"><div class="ops-k"><small>الدرج المتوقع (النظام)</small><b>' + fmtM(exp) + '</b></div>' +
      '<div class="ops-k"><small>الدرج الفعلي (عدّ الفئات)</small><b id="opsShAct">' + fmtM(actInit) + '</b></div>' +
      '<div class="ops-k"><small>الفرق (عجز / زيادة)</small><b id="opsShDiff" class="' + (!hasAny ? 'mut' : diffInit < 0 ? 'bad' : diffInit > 0 ? 'ok' : 'ok') + '">' + (!hasAny ? 'ابدأ العدّ' : (diffInit === 0 ? 'مطابق ✅' : (diffInit > 0 ? '+' : '') + fmtM(diffInit))) + '</b></div>' +
      '<div class="ops-k"><small>إجمالي المحافظ · معلّق</small><b>' + fmtM(walTotal) + '</b><small>' + pendEp + ' عملية معلّقة</small></div></div>' +
      (bd ? '<div style="display:flex;gap:8px;flex-wrap:wrap;font-size:11px;padding:7px 9px;border-radius:10px;background:var(--surf-2,rgba(148,163,184,.08));margin-bottom:10px"><span><b>حركة اليوم:</b></span><span>مبيعات كاش: <b class="ok">' + fmtM(bd.cashSales) + '</b></span><span>تحصيل: <b class="ok">' + fmtM(bd.col) + '</b></span><span>مصاريف: <b class="bad">' + fmtM(bd.ex) + '</b></span>' + (bd.peDrw ? '<span>شخصي من الدرج: <b class="warn">' + fmtM(bd.peDrw) + '</b></span>' : '') + '</div>' : '') +
      '<div class="ops-den-grid">' + DENOMS.map(function (d) {
        var q = SHIFT_DRAFT.d[d] || '';
        return '<div class="ops-den-item"><b>' + d + ' ج</b><input type="number" min="0" inputmode="numeric" data-den="' + d + '" value="' + esc(q) + '" placeholder="0"><small class="mut" data-densub="' + d + '" style="display:block;font-size:10px;margin-top:3px">' + (n(q) > 0 ? fmtM(n(q) * d) : '—') + '</small></div>';
      }).join('') + '<div class="ops-den-item"><b>فكة (إجمالي)</b><input type="number" min="0" step="0.5" inputmode="decimal" id="opsDenCoins" value="' + esc(SHIFT_DRAFT.coins || '') + '" placeholder="0"><small class="mut" style="display:block;font-size:10px;margin-top:3px">مجموع الفكة</small></div></div>' +
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;margin-top:10px">' +
      '<label style="font-size:12px">الموظف المسلّم<input id="opsShFrom" value="' + esc(SHIFT_DRAFT.from || '') + '" placeholder="اسم الموظف"></label>' +
      '<label style="font-size:12px">الموظف المستلم<input id="opsShTo" value="' + esc(SHIFT_DRAFT.to || '') + '" placeholder="اسم المستلم"></label>' +
      '<label style="font-size:12px">ملاحظات<input id="opsShNote" value="' + esc(SHIFT_DRAFT.note || '') + '" placeholder="اختياري"></label></div>' +
      '<div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">' +
      '<button type="button" class="btn sm" id="opsShSave">💾 حفظ محضر الشفت</button>' +
      '<button type="button" class="btn g sm" id="opsShPng">📸 حفظ كصورة</button><button type="button" class="btn g sm" id="opsShClr">🔄 تصفير العد</button></div></div>' +
      ((S.opsShifts || []).length ? '<div class="card"><b>📜 آخر محاضر الشفت</b><div class="tw" style="margin-top:8px"><table><thead><tr><th>التاريخ</th><th>من ← إلى</th><th>الفعلي</th><th>المتوقع</th><th>الفرق</th><th></th></tr></thead><tbody>' +
        S.opsShifts.slice(0, 12).map(function (sh, i) {
          return '<tr><td>' + fmtDT(sh.date) + '</td><td>' + esc(sh.from || '—') + ' ← ' + esc(sh.to || '—') + '</td><td>' + fmtM(sh.actual) + '</td><td>' + fmtM(sh.expected) + '</td><td class="' + (sh.diff < 0 ? 'bad' : sh.diff > 0 ? 'ok' : '') + '">' + (sh.diff > 0 ? '+' : '') + fmtM(sh.diff) + '</td><td><button type="button" class="btn g sm" data-shpng="' + i + '">📸</button></td></tr>';
        }).join('') + '</tbody></table></div></div>' : '');
  }

  function renderSecTab() {
    var sec = S.opsSec, alerts = S.opsAlerts || [];
    var hasSeen = alerts.some(function (a) { return a && a.seen; });
    return '<div class="card"><b>🔐 سياسة الأمان و Manager PIN (تشفير PBKDF2)</b>' +
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px;margin-top:10px">' +
      '<label style="font-size:12px">Manager PIN جديد (4-8 أرقام)<input id="opsPinNew" type="password" inputmode="numeric" maxlength="8" placeholder="' + (sec.pinHash ? 'مفعّل — اتركه فارغاً للإبقاء' : 'غير مفعّل') + '"></label>' +
      '<label style="font-size:12px">أقصى خصم للكاشير (%)<input id="opsMaxDiscP" type="number" min="0" max="100" value="' + n(sec.maxDiscPct) + '"></label>' +
      '<label style="font-size:12px">أقصى خصم للكاشير (ج)<input id="opsMaxDiscA" type="number" min="0" value="' + n(sec.maxDiscAmt) + '"></label>' +
      '<label style="display:flex;align-items:center;gap:8px;font-size:12px;margin-top:16px"><input type="checkbox" id="opsLockCost" style="width:18px;height:18px" ' + (sec.lockBelowCost ? 'checked' : '') + '> طلب PIN عند البيع تحت التكلفة</label></div>' +
      '<div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">' +
      '<button type="button" class="btn sm" id="opsSecSave">💾 حفظ السياسة</button>' +
      (sec.pinHash ? '<button type="button" class="btn d sm" id="opsPinClear">🗑 إلغاء الـ PIN</button>' : '') +
      '<button type="button" class="btn g sm" id="opsPinTest">🧪 اختبار الـ PIN</button></div></div>' +
      '<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px"><b>🚨 سجل تنبيهات المالك (ضد التلاعب)</b><div style="display:flex;gap:6px;flex-wrap:wrap">' +
      (alerts.some(function (a) { return a && !a.seen; }) ? '<button type="button" class="btn g sm" id="opsAlReadAll">✅ تمّت مراجعة الكل</button>' : '') +
      (hasSeen ? '<button type="button" class="btn d sm" id="opsAlClrSeen">🗑 مسح المقروء</button>' : '') + '</div></div>' +
      (alerts.length ? '<div class="tw" style="margin-top:8px"><table><thead><tr><th>الوقت</th><th>المستخدم</th><th>الحدث</th><th>الحالة</th></tr></thead><tbody>' +
        alerts.slice(0, 40).map(function (a) {
          var sCls = a.severity === 'bad' ? 'bad' : a.severity === 'ok' ? 'ok' : 'warn';
          return '<tr><td style="white-space:nowrap">' + fmtDT(a.date) + '</td><td>' + esc(a.user || '—') + '</td><td class="' + sCls + '">' + esc(a.msg) + '</td><td>' + (a.seen ? '✅ مراجَع' : '<span class="bad">جديد</span>') + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '<div class="empty" style="padding:14px">✅ مفيش أي حركات مشبوهة أو تنبيهات حالياً</div>') + '</div>';
  }

  function renderP2pTab() {
    var all = collectDebtors();
    var todayStr = localIso();
    var dueToday = all.filter(function (x) { return x.fu && x.fu.promiseDate && x.fu.promiseDate <= todayStr; });
    var noDate = all.filter(function (x) { return !(x.fu && x.fu.promiseDate); });
    var qn = normAr(P2P_Q);
    var list = all.filter(function (x) {
      if (P2P_F === 'due' && !(x.fu && x.fu.promiseDate && x.fu.promiseDate <= todayStr)) return false;
      if (P2P_F === 'none' && (x.fu && x.fu.promiseDate)) return false;
      if (qn && normAr(x.name + ' ' + x.phone + ' ' + x.kind + ' ' + (x.area || '')).indexOf(qn) === -1) return false;
      return true;
    });
    return '<div class="ops-grid"><div class="ops-k"><small>إجمالي العملاء المدينين</small><b>' + all.length + ' عميل</b></div>' +
      '<div class="ops-k"><small>إجمالي المبالغ المستحقة</small><b class="bad">' + fmtM(all.reduce(function (a, x) { return a + x.due; }, 0)) + '</b></div>' +
      '<div class="ops-k"><small>مواعيد تحصيل اليوم/متأخرة</small><b class="' + (dueToday.length ? 'warn' : 'ok') + '">' + dueToday.length + ' عميل</b></div></div>' +
      '<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px"><b>⏰ جدول متابعة وتحصيل الديون (Promise-to-Pay)</b>' +
      '<div style="display:flex;gap:5px;flex-wrap:wrap">' +
      [['all', 'الكل (' + all.length + ')'], ['due', 'اليوم/متأخر (' + dueToday.length + ')'], ['none', 'بدون موعد (' + noDate.length + ')']].map(function (c) {
        return '<button type="button" class="btn ' + (P2P_F === c[0] ? '' : 'g') + ' sm" data-p2pf="' + c[0] + '" style="min-height:29px;padding:2px 9px;font-size:11px">' + c[1] + '</button>';
      }).join('') + '</div></div>' +
      '<input id="opsP2pQ" type="search" placeholder="🔍 ابحث بالاسم أو الموبايل..." value="' + esc(P2P_Q) + '" style="margin-bottom:8px">' +
      (list.length ? '<div class="tw"><table><thead><tr><th>العميل</th><th>النوع</th><th>المبلغ</th><th>وعد بالسداد</th><th>النتيجة / ملاحظة</th><th>إجراء</th></tr></thead><tbody>' +
        list.map(function (x) {
          var fu = x.fu || {};
          var isOver = fu.promiseDate && fu.promiseDate < todayStr;
          var ph = (x.phone || '').replace(/\D/g, '');
          var waPh = ph && ph.indexOf('01') === 0 ? '2' + ph : ph;
          return '<tr><td><b>' + esc(x.name) + '</b><div class="mut" style="font-size:11px">' + esc(x.phone || x.area || '') + '</div></td>' +
            '<td>' + esc(x.kind) + '</td><td class="bad"><b>' + fmtM(x.due) + '</b></td>' +
            '<td><input type="date" data-p2p-dt="' + esc(x.key) + '" value="' + esc(fu.promiseDate || '') + '" style="' + (isOver ? 'border-color:#ef4444' : '') + '"></td>' +
            '<td><select data-p2p-st="' + esc(x.key) + '" style="margin-bottom:4px"><option value="">— اختر —</option>' +
            ['وعد بالسداد', 'رد وسيحوّل', 'لم يرد', 'مؤجّل'].map(function (o) { return '<option ' + (fu.status === o ? 'selected' : '') + '>' + o + '</option>'; }).join('') +
            '</select><input data-p2p-nt="' + esc(x.key) + '" value="' + esc(fu.note || '') + '" placeholder="ملاحظة..."></td>' +
            '<td><div style="display:flex;gap:4px;flex-wrap:wrap"><button type="button" class="btn sm" data-p2p-sv="' + esc(x.key) + '" title="حفظ المتابعة">💾</button>' +
            (waPh ? '<button type="button" class="btn g sm" data-p2p-wa="' + esc(waPh) + '" data-p2p-nm="' + esc(x.name) + '" data-p2p-du="' + esc(fmtM(x.due)) + '" title="تذكير واتساب">📲</button>' : '') +
            '</div></td></tr>';
        }).join('') + '</tbody></table></div>' : '<div class="empty" style="padding:14px">' + (all.length ? 'مفيش نتائج مطابقة للبحث' : '🎉 ممتاز! مفيش ديون مستحقة حالياً') + '</div>') + '</div>';
  }

  function renderAllocTab() {
    var mp = calcMonthNetProfit(), al = S.opsAlloc, base = Math.max(0, mp.net);
    var todayStr = localIso(), bills = S.opsBills || [];
    var sumP = r2(n(al.ownerPct) + n(al.reservePct) + n(al.capitalPct));
    return '<div class="card"><b>🏦 توزيع الأرباح الذكي (فصل مسحوباتك عن رأس المال)</b>' +
      '<div style="display:flex;height:10px;border-radius:99px;overflow:hidden;margin:10px 0;background:var(--surf-2,rgba(148,163,184,.2))">' +
      '<div style="width:' + Math.max(0, n(al.ownerPct)) + '%;background:#f59e0b" title="مسحوباتك"></div>' +
      '<div style="width:' + Math.max(0, n(al.reservePct)) + '%;background:#38bdf8" title="احتياطي"></div>' +
      '<div style="width:' + Math.max(0, n(al.capitalPct)) + '%;background:#10b981" title="رأس مال"></div></div>' +
      '<div class="ops-grid" style="margin:8px 0">' +
      '<div class="ops-k" style="border-inline-start-color:#14b8a6"><small>صافي ربح الشهر</small><b class="' + (mp.net >= 0 ? 'ok' : 'bad') + '">' + fmtM(mp.net) + '</b></div>' +
      '<div class="ops-k" style="border-inline-start-color:#f59e0b"><small>مسحوباتك (' + n(al.ownerPct) + '%)</small><b>' + fmtM(base * n(al.ownerPct) / 100) + '</b></div>' +
      '<div class="ops-k" style="border-inline-start-color:#38bdf8"><small>احتياطي مصاريف (' + n(al.reservePct) + '%)</small><b>' + fmtM(base * n(al.reservePct) / 100) + '</b></div>' +
      '<div class="ops-k" style="border-inline-start-color:#10b981"><small>تدوير رأس المال (' + n(al.capitalPct) + '%)</small><b class="ok">' + fmtM(base * n(al.capitalPct) / 100) + '</b></div></div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:end">' +
      '<label style="font-size:12px">مسحوبات %<input id="opsAlOwn" type="number" min="0" max="100" value="' + n(al.ownerPct) + '" style="width:90px"></label>' +
      '<label style="font-size:12px">احتياطي %<input id="opsAlRes" type="number" min="0" max="100" value="' + n(al.reservePct) + '" style="width:90px"></label>' +
      '<label style="font-size:12px">رأس مال %<input id="opsAlCap" type="number" min="0" max="100" value="' + n(al.capitalPct) + '" style="width:90px"></label>' +
      '<span id="opsAlSum" class="' + (Math.abs(sumP - 100) <= 0.5 ? 'ok' : 'bad') + '" style="font-size:12px;font-weight:800;padding-bottom:8px">المجموع: ' + sumP + '%</span>' +
      '<button type="button" class="btn sm" id="opsAlSave">💾 حفظ النسب</button></div></div>' +
      '<div class="card"><b>📅 المصاريف الثابتة والمتكررة (إيجار / كهرباء / نت / رواتب)</b>' +
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px;margin:10px 0">' +
      '<input id="opsBillNm" placeholder="البند (مثلاً: إيجار المحل)">' +
      '<input id="opsBillAmt" type="number" step="any" placeholder="المبلغ">' +
      '<input id="opsBillDue" type="date" value="' + todayStr + '">' +
      '<button type="button" class="btn sm" id="opsBillAdd">➕ إضافة بند شهري</button></div>' +
      (bills.length ? '<div class="tw"><table><thead><tr><th>البند</th><th>المبلغ</th><th>الموعد القادم</th><th>الحالة</th><th>إجراء</th></tr></thead><tbody>' +
        bills.map(function (b, i) {
          var diffD = Math.ceil((new Date(b.nextDue + 'T23:59:59').getTime() - Date.now()) / 864e5);
          var badge = diffD < 0 ? '<span class="bad">متأخر ' + Math.abs(diffD) + ' يوم</span>' : diffD <= 3 ? '<span class="warn">فاضل ' + diffD + ' يوم</span>' : '<span class="ok">بعد ' + diffD + ' يوم</span>';
          return '<tr><td><b>' + esc(b.name) + '</b></td><td>' + fmtM(b.amt) + '</td><td>' + esc(b.nextDue) + '</td><td>' + badge + '</td>' +
            '<td><button type="button" class="btn sm" data-billpay="' + i + '">💸 سجّل مصروف</button> <button type="button" class="btn d sm" data-billdel="' + i + '">🗑</button></td></tr>';
        }).join('') + '</tbody></table></div>' : '<div class="empty" style="padding:12px">أضف مصاريفك الثابتة عشان السيستم يفكّرك قبل ميعادها بـ 3 أيام.</div>') + '</div>';
  }

  function renderBundleTab() {
    var ws = S.opsWholesale;
    var prods = (S.products || []).slice().sort(function (a, b) { return String(a.name || '').localeCompare(String(b.name || ''), 'ar'); });
    var prodOpts = prods.map(function (p) { return '<option value="' + esc(p.id) + '">' + esc(p.name) + ' (' + fmtM(p.price) + ' · متاح ' + (p.unl ? '∞' : n(p.stock)) + ')</option>'; }).join('');
    return '<div class="card"><b>💲 قاعدة سعر الجملة التلقائي حسب الكمية</b>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:end;margin-top:8px">' +
      '<label style="font-size:12px">أقل كمية لتفعيل الجملة<input id="opsWsQty" type="number" min="2" value="' + n(ws.minQty || 3) + '" style="width:100px"></label>' +
      '<label style="font-size:12px">طريقة التسعير<select id="opsWsMode"><option value="useWholesale" ' + (ws.mode === 'useWholesale' ? 'selected' : '') + '>سعر الجملة المسجّل للمنتج</option><option value="pct" ' + (ws.mode === 'pct' ? 'selected' : '') + '>خصم نسبة % تلقائياً</option></select></label>' +
      '<label style="font-size:12px">نسبة الخصم %<input id="opsWsPct" type="number" step="any" min="0" value="' + n(ws.pctOff || 5) + '" style="width:90px"></label>' +
      '<label style="display:flex;align-items:center;gap:6px;font-size:12px;padding-bottom:8px"><input type="checkbox" id="opsWsOn" style="width:16px;height:16px" ' + (ws.active !== false ? 'checked' : '') + '> مفعّلة</label>' +
      '<button type="button" class="btn sm" id="opsWsSave">💾 حفظ</button></div>' +
      '<div class="mut" style="font-size:11px;margin-top:6px">تُطبّق تلقائياً على سلة المبيعات عند الضغط على «⚡ تطبيق الجملة» أو عبر API المبيعات.</div></div>' +
      '<div class="card"><b>🎁 باقات وعروض جاهزة (Bundles — حتى 4 أصناف)</b>' +
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;margin:8px 0">' +
      '<input id="opsBndNm" placeholder="اسم الباقة (مثلاً: باقة الشحن)">' +
      '<input id="opsBndPr" type="number" step="any" min="0.01" placeholder="سعر الباقة النهائي">' +
      '<select id="opsBndP1"><option value="">— صنف 1 —</option>' + prodOpts + '</select>' +
      '<select id="opsBndP2"><option value="">— صنف 2 —</option>' + prodOpts + '</select>' +
      '<select id="opsBndP3"><option value="">— صنف 3 (اختياري) —</option>' + prodOpts + '</select>' +
      '<select id="opsBndP4"><option value="">— صنف 4 (اختياري) —</option>' + prodOpts + '</select>' +
      '<button type="button" class="btn sm" id="opsBndAdd">➕ إنشاء باقة</button></div>' +
      '<div id="opsBndPrev" class="mut" style="font-size:11.5px;margin-bottom:8px"></div>' +
      ((S.opsBundles || []).length ? '<div class="tw"><table><thead><tr><th>الباقة</th><th>الأصناف</th><th>قيمة القطاعي</th><th>سعر الباقة</th><th>الربح المتوقع</th><th>إجراء</th></tr></thead><tbody>' +
        S.opsBundles.map(function (b, i) {
          var st = computeBundlePrice(b);
          return '<tr><td><b>' + esc(b.name) + '</b></td><td>' + (b.items || []).map(function (it) {
            var p = (S.products || []).find(function (x) { return x && x.id === it.pid; });
            return esc(p ? p.name : 'صنف محذوف');
          }).join(' + ') + '</td><td>' + fmtM(st.retail) + '</td><td><b>' + fmtM(b.price) + '</b>' + (st.discount > 0 ? '<br><small class="ok">وفر ' + fmtM(st.discount) + '</small>' : '') + '</td><td class="' + (st.profit >= 0 ? 'ok' : 'bad') + '">' + fmtM(st.profit) + '</td>' +
            '<td><button type="button" class="btn sm" data-bndsell="' + i + '">🛒 للسلة</button> <button type="button" class="btn d sm" data-bnddel="' + i + '">🗑</button></td></tr>';
        }).join('') + '</tbody></table></div>' : '<div class="empty" style="padding:12px">لسه مفيش باقات — أنشئ باقة من صنفين أو أكتر للبيع السريع.</div>') + '</div>';
  }

  function renderTimeTab() {
    var snaps = loadSnaps();
    return '<div class="card"><b>⏪ آلة الزمن — نقاط استعادة يومية (آخر 7 لقطات)</b>' +
      '<div style="display:flex;gap:8px;margin:8px 0;flex-wrap:wrap">' +
      '<button type="button" class="btn sm" id="opsSnapNow">📸 حفظ لقطة الآن</button>' +
      '<span class="mut" style="font-size:12px;align-self:center">المحفوظ حالياً: <b>' + snaps.length + '</b> / 7 لقطات محلية</span></div>' +
      (snaps.length ? '<div class="tw"><table><thead><tr><th>التاريخ</th><th>الوصف</th><th>ملخّص البيانات</th><th>إجراء</th></tr></thead><tbody>' +
        snaps.map(function (sn, i) {
          var st = sn.stats || {};
          return '<tr><td style="white-space:nowrap">' + fmtDT(sn.date) + '</td><td>' + esc(sn.label) + '</td><td>' + (st.products || 0) + ' منتج · ' + (st.sales || 0) + ' مبيعة · ' + (st.pt || 0) + ' دفع</td>' +
            '<td><button type="button" class="btn sm" data-snrst="' + i + '">↩️ استعادة</button> <button type="button" class="btn d sm" data-sndel="' + i + '">🗑</button></td></tr>';
        }).join('') + '</tbody></table></div>' : '<div class="empty" style="padding:12px">اضغط «حفظ لقطة الآن» عشان تقدر ترجع في الزمن لو حصل أي خطأ.</div>') + '</div>' +
      '<div class="card"><b>📥 استيراد Excel / CSV ذكي (مع جدول معاينة وكشف التكرار)</b>' +
      '<div style="display:flex;gap:8px;margin:8px 0;flex-wrap:wrap"><select id="opsCsvMode" style="max-width:250px"><option value="prod">منتجات (الاسم, التكلفة, البيع, الكمية, الباركود)</option><option value="cust">عملاء (الاسم, الموبايل, المنطقة)</option></select>' +
      '<button type="button" class="btn g sm" id="opsCsvPrev">👁️ معاينة وفحص الأخطاء</button>' +
      '<button type="button" class="btn sm" id="opsCsvImp" style="display:none">✅ استيراد الصفوف الصالحة</button></div>' +
      '<textarea id="opsCsvIn" rows="4" placeholder="الزق صفوف من Excel أو CSV هنا..." style="width:100%;font:inherit;padding:9px;border-radius:10px;border:1px solid var(--bd);background:var(--card);color:var(--tx)"></textarea>' +
      '<div id="opsCsvOut" style="margin-top:8px"></div></div>';
  }

  /* ---------- Event Wiring ---------- */
  function bindOpsEvents() {
    ensureOpsState();
    document.querySelectorAll('[data-opstab]').forEach(function (b) {
      b.onclick = function () { ACTIVE_TAB = b.dataset.opstab; try { render(); } catch (e) {} };
    });

    // SMS tab (live inline preview!)
    var hs = document.getElementById('opsHubSms'), hrOut = document.getElementById('opsHubSmsRes');
    if (hs && hrOut) {
      var showHubSms = function () {
        var p = parseCashSms(hs.value);
        hrOut.innerHTML = smsPreviewHtml(p, 'opsHubSmsFill');
        var fb = hrOut.querySelector('#opsHubSmsFill');
        if (fb) fb.onclick = function () { applyParsedToForm(p); };
      };
      hs.oninput = showHubSms;
      var hp = document.getElementById('opsHubPaste');
      if (hp) hp.onclick = async function () { try { hs.value = await navigator.clipboard.readText(); showHubSms(); } catch (e) { notify('الصق يدوياً Ctrl+V', 'warn'); } };
      var hd = document.getElementById('opsHubDemo');
      if (hd) hd.onclick = function () { hs.value = 'تم استلام مبلغ 1,500 جنيه من رقم 01012345678 رقم العملية VF' + String(Date.now()).slice(-6) + ' رصيدك الحالي 12,450 جنيه'; showHubSms(); };
      var hr = document.getElementById('opsHubParse');
      if (hr) hr.onclick = showHubSms;
    }

    // Tiers tab
    var tAdd = document.getElementById('opsTrAdd');
    if (tAdd) tAdd.onclick = function () {
      var arr = getTiersFor('__default').slice();
      var maxEnd = arr.reduce(function (m, t) { return Math.max(m, n(t.max)); }, 0);
      arr.push({ min: maxEnd < 999999 ? maxEnd + 1 : 0, max: maxEnd < 999999 ? maxEnd + 1000 : 1000, mode: 'flat', val: 10 });
      S.opsTiers.__default = arr; saveState(); render();
    };
    document.querySelectorAll('[data-tr-del]').forEach(function (b) {
      b.onclick = function () { S.opsTiers.__default.splice(+b.dataset.trDel, 1); saveState(); render(); };
    });
    var tSave = document.getElementById('opsTrSave');
    if (tSave) tSave.onclick = function () {
      var arr = getTiersFor('__default').map(function (_, i) {
        return {
          min: n((document.querySelector('[data-tr-min="' + i + '"]') || {}).value),
          max: n((document.querySelector('[data-tr-max="' + i + '"]') || {}).value),
          mode: (document.querySelector('[data-tr-mode="' + i + '"]') || {}).value || 'flat',
          val: n((document.querySelector('[data-tr-val="' + i + '"]') || {}).value)
        };
      }).sort(function (a, b) { return a.min - b.min; });
      S.opsTiers.__default = arr; saveState();
      var iss = findTierIssues(arr);
      notify(iss.length ? 'تم الحفظ مع ملاحظة: راجع تداخل الشرائح' : 'تم حفظ وترتيب شرائح العمولات ✅', iss.length ? 'warn' : 'ok');
      render();
    };
    var tTest = document.getElementById('opsTrTestAmt');
    if (tTest) tTest.oninput = function () {
      document.getElementById('opsTrTestOut').textContent = 'العمولة المقترحة: ' + fmtM(calcTierFee('', tTest.value));
    };

    // Shift tab (draft-safe + per-denomination subtotals)
    var denInputs = document.querySelectorAll('[data-den]');
    var coinsIn = document.getElementById('opsDenCoins');
    var shFrom = document.getElementById('opsShFrom'), shTo = document.getElementById('opsShTo'), shNote = document.getElementById('opsShNote');
    if (denInputs.length) {
      var calcSh = function () {
        var tot = n(coinsIn && coinsIn.value), any = (coinsIn && coinsIn.value !== '');
        if (coinsIn) SHIFT_DRAFT.coins = coinsIn.value;
        denInputs.forEach(function (inp) {
          SHIFT_DRAFT.d[inp.dataset.den] = inp.value;
          if (inp.value !== '') any = true;
          var sub = n(inp.value) * n(inp.dataset.den);
          tot += sub;
          var sb = document.querySelector('[data-densub="' + inp.dataset.den + '"]');
          if (sb) sb.textContent = n(inp.value) > 0 ? fmtM(sub) : '—';
        });
        var exp = liveDrawerExpected(), diff = r2(tot - exp);
        var actEl = document.getElementById('opsShAct'), dEl = document.getElementById('opsShDiff');
        if (actEl) actEl.textContent = fmtM(tot);
        if (dEl) {
          if (!any) { dEl.textContent = 'ابدأ العدّ'; dEl.className = 'mut'; }
          else if (Math.abs(diff) < 0.01) { dEl.textContent = 'مطابق ✅'; dEl.className = 'ok'; }
          else { dEl.textContent = (diff > 0 ? '+' : '') + fmtM(diff); dEl.className = diff < 0 ? 'bad' : 'ok'; }
        }
        return { actual: r2(tot), expected: exp, diff: diff };
      };
      denInputs.forEach(function (i) { i.oninput = calcSh; });
      if (coinsIn) coinsIn.oninput = calcSh;
      if (shFrom) shFrom.oninput = function () { SHIFT_DRAFT.from = shFrom.value; };
      if (shTo) shTo.oninput = function () { SHIFT_DRAFT.to = shTo.value; };
      if (shNote) shNote.oninput = function () { SHIFT_DRAFT.note = shNote.value; };
      var shObj = function () {
        var c = calcSh(), wt = 0;
        try { if (typeof PV !== 'undefined' && typeof wal === 'function') wt = PV.reduce(function (a, v) { return a + n(wal(v)); }, 0); } catch (e) {}
        return {
          id: genId('sh'), date: Date.now(), from: (shFrom || {}).value || '',
          to: (shTo || {}).value || '', note: (shNote || {}).value || '',
          actual: c.actual, expected: c.expected, diff: c.diff, walTotal: r2(wt),
          pendingEp: (S.pt || []).filter(function (x) { return x && x.pend; }).length
        };
      };
      var sBtn = document.getElementById('opsShSave');
      if (sBtn) sBtn.onclick = function () {
        var rec = shObj(); S.opsShifts.unshift(rec); if (S.opsShifts.length > 60) S.opsShifts.length = 60;
        if (Math.abs(rec.diff) >= 1) logSecurityAlert('shift_diff', 'فرق شفت ' + fmtM(rec.diff) + ' (' + (rec.from || '—') + ')', rec.diff < 0 ? 'bad' : 'warn');
        SHIFT_DRAFT = { d: {}, coins: '', from: '', to: '', note: '' };
        saveState(); notify('تم حفظ محضر الشفت ✅', 'ok'); render();
      };
      var cBtn = document.getElementById('opsShClr');
      if (cBtn) cBtn.onclick = function () {
        SHIFT_DRAFT = { d: {}, coins: '', from: '', to: '', note: '' };
        denInputs.forEach(function (i) { i.value = ''; }); if (coinsIn) coinsIn.value = '';
        if (shFrom) shFrom.value = ''; if (shTo) shTo.value = ''; if (shNote) shNote.value = '';
        calcSh();
      };
      var pBtn = document.getElementById('opsShPng');
      if (pBtn) pBtn.onclick = function () { exportShiftPng(shObj()); };
      document.querySelectorAll('[data-shpng]').forEach(function (b) {
        b.onclick = function () { var sh = S.opsShifts[+b.dataset.shpng]; if (sh) exportShiftPng(sh); };
      });
    }

    // Security tab
    var secSave = document.getElementById('opsSecSave');
    if (secSave) secSave.onclick = async function () {
      var np = (document.getElementById('opsPinNew') || {}).value || '';
      if (np) {
        if (!/^\d{4,8}$/.test(np.trim())) { notify('الـ PIN لازم يكون 4 إلى 8 أرقام فقط', 'warn'); return; }
        S.opsSec.pinHash = await hashPin(np.trim());
      }
      S.opsSec.maxDiscPct = n((document.getElementById('opsMaxDiscP') || {}).value);
      S.opsSec.maxDiscAmt = n((document.getElementById('opsMaxDiscA') || {}).value);
      S.opsSec.lockBelowCost = !!((document.getElementById('opsLockCost') || {}).checked);
      saveState(); notify('تم حفظ سياسة الأمان بنجاح 🔒', 'ok'); render();
    };
    var pinClr = document.getElementById('opsPinClear');
    if (pinClr) pinClr.onclick = async function () {
      if (await promptManagerPin('إلغاء رقم المالك السري')) { S.opsSec.pinHash = ''; saveState(); notify('تم إلغاء الـ PIN', 'ok'); render(); }
    };
    var pinTst = document.getElementById('opsPinTest');
    if (pinTst) pinTst.onclick = async function () {
      if (!S.opsSec.pinHash) { notify('الـ PIN غير مفعّل بعد — اكتب رقم من 4-8 أرقام واضغط حفظ السياسة', 'warn'); return; }
      var ok = await promptManagerPin('اختبار رقم المالك السري');
      notify(ok ? '✅ الـ PIN مطابق' : 'تم الإلغاء', ok ? 'ok' : 'warn');
    };
    var ra = document.getElementById('opsAlReadAll');
    if (ra) ra.onclick = function () { (S.opsAlerts || []).forEach(function (a) { a.seen = true; }); saveState(); render(); };
    var clrS = document.getElementById('opsAlClrSeen');
    if (clrS) clrS.onclick = function () { S.opsAlerts = (S.opsAlerts || []).filter(function (a) { return a && !a.seen; }); saveState(); notify('تم مسح التنبيهات المقروءة ✅', 'ok'); render(); };

    // P2P tab (safe lookup + search/filter + in-place save so other unsaved rows survive!)
    document.querySelectorAll('[data-p2pf]').forEach(function (b) {
      b.onclick = function () { P2P_F = b.dataset.p2pf; render(); };
    });
    var pq = document.getElementById('opsP2pQ');
    if (pq) pq.oninput = function (ev) {
      P2P_Q = ev.target.value; var pos = ev.target.selectionStart; render();
      var npq = document.getElementById('opsP2pQ');
      if (npq) { npq.focus(); try { npq.setSelectionRange(pos, pos); } catch (_) {} }
    };
    document.querySelectorAll('[data-p2p-sv]').forEach(function (b) {
      b.onclick = function () {
        var k = b.getAttribute('data-p2p-sv');
        var dtEl = byDataAttr(document, 'data-p2p-dt', k);
        var stEl = byDataAttr(document, 'data-p2p-st', k);
        var ntEl = byDataAttr(document, 'data-p2p-nt', k);
        S.opsFollowups[k] = {
          promiseDate: dtEl ? dtEl.value : '',
          status: stEl ? stEl.value : '',
          note: ntEl ? ntEl.value : '',
          upd: Date.now()
        };
        saveState();
        b.textContent = '✅';
        setTimeout(function () { if (b) b.textContent = '💾'; }, 1200);
        notify('تم حفظ متابعة التحصيل ✅', 'ok');
      };
    });
    document.querySelectorAll('[data-p2p-wa]').forEach(function (b) {
      b.onclick = function () {
        var ph = b.dataset.p2pWa || '', nm = b.dataset.p2pNm || 'عميلنا العزيز', du = b.dataset.p2pDu || '';
        var shop = (typeof S !== 'undefined' && S.shop) ? S.shop : 'Magd ERP';
        var msg = '👋 أهلاً أ/ ' + nm + ' من *' + shop + '*\nتذكير ودي بوجود رصيد مستحق بقيمة: *' + du + '*\nيسعدنا تواصلكم وتحديد موعد السداد 🙏';
        if (window.mdxUx && typeof window.mdxUx.openWaModal === 'function') {
          window.mdxUx.openWaModal({ phone: ph, amt: du, msg: msg });
        } else {
          window.open('https://wa.me/' + ph + '?text=' + encodeURIComponent(msg), '_blank', 'noopener,noreferrer');
        }
      };
    });

    // Alloc & Recurring Bills tab
    var alOwn = document.getElementById('opsAlOwn'), alRes = document.getElementById('opsAlRes'), alCap = document.getElementById('opsAlCap'), alSum = document.getElementById('opsAlSum');
    if (alOwn && alRes && alCap && alSum) {
      var updSum = function () {
        var s = r2(n(alOwn.value) + n(alRes.value) + n(alCap.value));
        alSum.textContent = 'المجموع: ' + s + '%';
        alSum.className = Math.abs(s - 100) <= 0.5 ? 'ok' : 'bad';
      };
      alOwn.oninput = updSum; alRes.oninput = updSum; alCap.oninput = updSum;
    }
    var alS = document.getElementById('opsAlSave');
    if (alS) alS.onclick = function () {
      var o = n(alOwn.value), r = n(alRes.value), c = n(alCap.value);
      if (Math.abs((o + r + c) - 100) > 0.5) { notify('مجموع النسب لازم يساوي 100% (حالياً ' + r2(o + r + c) + '%)', 'warn'); return; }
      S.opsAlloc = { ownerPct: o, reservePct: r, capitalPct: c }; saveState(); notify('تم حفظ قاعدة التوزيع ✅', 'ok'); render();
    };
    var bAdd = document.getElementById('opsBillAdd');
    if (bAdd) bAdd.onclick = function () {
      var nm = (document.getElementById('opsBillNm').value || '').trim();
      var amt = r2(document.getElementById('opsBillAmt').value);
      var dt = document.getElementById('opsBillDue').value || localIso();
      if (!nm || !(amt > 0)) { notify('اكتب اسم البند والمبلغ', 'warn'); return; }
      S.opsBills.push({ id: genId('bl'), name: nm, amt: amt, nextDue: dt });
      saveState(); notify('تمت إضافة البند الشهري ✅', 'ok'); render();
    };
    document.querySelectorAll('[data-billpay]').forEach(function (b) {
      b.onclick = function () {
        var bill = S.opsBills[+b.dataset.billpay];
        if (!bill) return;
        S.expenses = S.expenses || [];
        S.expenses.push({ id: genId('ex'), co: safeCo(), d: bill.name + ' (مصروف متكرر)', amt: bill.amt, date: Date.now() });
        bill.nextDue = addOneMonthIso(bill.nextDue);
        saveState(); notify('تم تسجيل «' + bill.name + '» كمصروف · الموعد القادم: ' + bill.nextDue + ' ✅', 'ok'); render();
      };
    });
    document.querySelectorAll('[data-billdel]').forEach(function (b) {
      b.onclick = function () { S.opsBills.splice(+b.dataset.billdel, 1); saveState(); render(); };
    });

    // Bundles & Wholesale tab
    var wsS = document.getElementById('opsWsSave');
    if (wsS) wsS.onclick = function () {
      S.opsWholesale = {
        minQty: Math.max(2, Math.round(n(document.getElementById('opsWsQty').value))),
        mode: document.getElementById('opsWsMode').value,
        pctOff: r2(document.getElementById('opsWsPct').value),
        active: !!(document.getElementById('opsWsOn') || {}).checked
      };
      saveState(); notify('تم حفظ قاعدة الجملة التلقائية ✅', 'ok');
    };
    var bndPrev = document.getElementById('opsBndPrev');
    var bIds = ['opsBndP1', 'opsBndP2', 'opsBndP3', 'opsBndP4'];
    var updBndPrev = function () {
      if (!bndPrev) return;
      var ids = bIds.map(function (id) { return (document.getElementById(id) || {}).value || ''; }).filter(Boolean);
      var pr = r2((document.getElementById('opsBndPr') || {}).value);
      if (!ids.length) { bndPrev.textContent = ''; return; }
      var st = computeBundlePrice({ price: pr, items: ids.map(function (pid) { return { pid: pid, qty: 1 }; }) });
      bndPrev.innerHTML = 'إجمالي القطاعي: <b>' + fmtM(st.retail) + '</b> · التكلفة: <b>' + fmtM(st.cost) + '</b>' + (pr > 0 ? ' · صافي ربح الباقة: <b class="' + (st.profit >= 0 ? 'ok' : 'bad') + '">' + fmtM(st.profit) + '</b>' : '');
    };
    bIds.forEach(function (id) { var el = document.getElementById(id); if (el) el.onchange = updBndPrev; });
    var bpEl = document.getElementById('opsBndPr'); if (bpEl) bpEl.oninput = updBndPrev;
    var bndA = document.getElementById('opsBndAdd');
    if (bndA) bndA.onclick = function () {
      var nm = (document.getElementById('opsBndNm').value || '').trim();
      var pr = r2(document.getElementById('opsBndPr').value);
      var map = {};
      bIds.forEach(function (id) {
        var pid = (document.getElementById(id) || {}).value || '';
        if (pid) map[pid] = (map[pid] || 0) + 1;
      });
      var items = Object.keys(map).map(function (pid) { return { pid: pid, qty: map[pid] }; });
      if (!nm || !(pr > 0) || !items.length) { notify('اكتب اسم الباقة والسعر واختر صنف واحد على الأقل', 'warn'); return; }
      S.opsBundles.push({ id: genId('bd'), name: nm, price: pr, items: items });
      saveState(); notify('تم إنشاء الباقة ✅', 'ok'); render();
    };
    document.querySelectorAll('[data-bnddel]').forEach(function (b) {
      b.onclick = function () { S.opsBundles.splice(+b.dataset.bnddel, 1); saveState(); render(); };
    });
    document.querySelectorAll('[data-bndsell]').forEach(function (b) {
      b.onclick = function () {
        var bd = S.opsBundles[+b.dataset.bndsell];
        if (!bd || !Array.isArray(bd.items)) return;
        var st = computeBundlePrice(bd), ratio = st.retail > 0 ? bd.price / st.retail : 1;
        if (typeof CART === 'undefined') { notify('افتح المبيعات لإتمام الباقة', 'warn'); return; }
        var lowStock = [];
        bd.items.forEach(function (it) {
          var p = (S.products || []).find(function (x) { return x && x.id === it.pid; });
          if (!p) return;
          if (!p.unl && n(p.stock) < n(it.qty || 1)) lowStock.push(p.name);
          var _q = Math.max(1, n(it.qty || 1)), _pr = r2(n(p.price) * ratio);
          var _ex = CART.find(function (z) { return z && z.pid === p.id && !z.w && z.price === _pr; });
          if (_ex) _ex.qty = r2(_ex.qty + _q);
          else CART.push({ pid: p.id, qty: _q, price: _pr, w: false });
        });
        if (typeof go === 'function') go('sale');
        notify(lowStock.length ? '⚠️ أُضيفت للسلة (مخزون ناقص: ' + lowStock.join('، ') + ')' : 'تمت إضافة الباقة للسلة بسعر ' + fmtM(bd.price) + ' ✅', lowStock.length ? 'warn' : 'ok');
      };
    });

    // Time Machine & Quote-Aware CSV tab
    var snBtn = document.getElementById('opsSnapNow');
    if (snBtn) snBtn.onclick = function () {
      var r = takeRestorePoint('لقطة يدوية');
      notify(r.ok ? 'تم حفظ نقطة استعادة جديدة ✅' : 'مساحة التخزين ممتلئة', r.ok ? 'ok' : 'warn');
      render();
    };
    document.querySelectorAll('[data-sndel]').forEach(function (b) {
      b.onclick = function () { var ls = loadSnaps(); ls.splice(+b.dataset.sndel, 1); saveSnaps(ls); render(); };
    });
    document.querySelectorAll('[data-snrst]').forEach(function (b) {
      b.onclick = async function () {
        var ls = loadSnaps(), sn = ls[+b.dataset.snrst];
        if (!sn || !sn.data) return;
        var ok = window.uxConfirm ? await window.uxConfirm('هترجع كل بيانات النظام لحالة «' + fmtDT(sn.date) + '». هنحفظ نسخة أمان حالية تلقائياً قبل الاستعادة.', 'استعادة نقطة زمنية') : true;
        if (!ok) return;
        takeRestorePoint('قبل الاستعادة تلقائياً');
        try {
          var raw = JSON.parse(sn.data);
          var parsed = (typeof cleanState === 'function') ? cleanState(raw) : raw;
          if (!parsed) throw new Error('bad state');
          Object.keys(S).forEach(function (k) { delete S[k]; });
          Object.assign(S, parsed);
          if (typeof loadPV === 'function') loadPV();
          saveState();
          notify('تمت الاستعادة بنجاح ⏪', 'ok');
          render();
        } catch (e) { notify('اللقطة تالفة — لم يتم التغيير', 'bad'); }
      };
    });
    var csvPrev = document.getElementById('opsCsvPrev'), csvImp = document.getElementById('opsCsvImp'), lastCsv = null;
    if (csvPrev) csvPrev.onclick = function () {
      var mode = document.getElementById('opsCsvMode').value;
      lastCsv = parseCsvPreview(document.getElementById('opsCsvIn').value, mode);
      var tb = lastCsv.rows.slice(0, 20).map(function (rw) {
        var bdg = rw.status === 'ok' ? '<span class="ops-bdg" style="background:rgba(16,185,129,.18);color:#10b981">جديد</span>'
          : rw.status === 'dup' ? '<span class="ops-bdg" style="background:rgba(245,158,11,.18);color:#f59e0b">مكرر</span>'
          : '<span class="ops-bdg" style="background:rgba(239,68,68,.18);color:#ef4444">خطأ</span>';
        return '<tr><td>' + bdg + '</td><td><b>' + esc(rw.name) + '</b></td><td>' + (mode === 'cust' ? esc(rw.phone || '—') : fmtM(rw.price || 0)) + '</td><td>' + (mode === 'cust' ? esc(rw.area || '—') : (rw.status === 'bad' ? esc(rw.msg || '') : n(rw.qty))) + '</td></tr>';
      }).join('');
      document.getElementById('opsCsvOut').innerHTML =
        '<div class="mut" style="font-size:12.5px;margin-bottom:6px">صالح للاستيراد: <b class="ok">' + lastCsv.valid + '</b> · مكرر (سيُتخطى): <b class="warn">' + lastCsv.dup + '</b> · أخطاء: <b class="bad">' + lastCsv.bad + '</b></div>' +
        (tb ? '<div class="tw"><table><thead><tr><th>الحالة</th><th>الاسم</th><th>' + (mode === 'cust' ? 'الموبايل' : 'سعر البيع') + '</th><th>' + (mode === 'cust' ? 'المنطقة' : 'الكمية / ملاحظة') + '</th></tr></thead><tbody>' + tb + '</tbody></table></div>' : '');
      csvImp.style.display = lastCsv.valid > 0 ? 'inline-flex' : 'none';
    };
    if (csvImp) csvImp.onclick = function () {
      if (!lastCsv || !lastCsv.valid) return;
      var mode = document.getElementById('opsCsvMode').value, added = 0, nowTs = Date.now();
      lastCsv.rows.forEach(function (rw) {
        if (rw.status !== 'ok') return;
        if (mode === 'cust') {
          S.customers.push({ id: genId('cu'), co: safeCo(), name: rw.name, phone: rw.phone || '', area: rw.area || '', upd: nowTs });
        } else {
          S.products.push({ id: genId('pr'), co: safeCo(), name: rw.name, cost: rw.cost, price: rw.price, stock: rw.qty, barcode: rw.barcode || '', min: 3, upd: nowTs });
        }
        added++;
      });
      saveState();
      notify('تم استيراد ' + added + ' سجل بنجاح ✅', 'ok');
      document.getElementById('opsCsvIn').value = '';
      csvImp.style.display = 'none';
      document.getElementById('opsCsvOut').innerHTML = '';
    };
  }

  /* ---------- Hook into TL2, toolBody, toolCtl, render ---------- */
  try {
    if (typeof TL2 !== 'undefined' && !TL2.some(function (t) { return t && t[0] === 'opspro'; })) {
      TL2.unshift(['opspro', '🚀', 'العمليات الذكية']);
    }
  } catch (e) {}
  try {
    var _tb = toolBody;
    toolBody = function (k) {
      if (k === 'opspro') {
        try { return buildOpsHtml(); }
        catch (e) { return '<div class="card bad">خطأ في العمليات الذكية: ' + esc(e && e.message || e) + '</div>'; }
      }
      return _tb.apply(this, arguments);
    };
  } catch (e) {}
  try {
    var _tc = toolCtl;
    toolCtl = function (k) {
      if (k === 'opspro') { try { bindOpsEvents(); } catch (e) {} return; }
      return _tc.apply(this, arguments);
    };
  } catch (e) {}

  function hookOpsRender() {
    if (typeof window.render === 'function' && !window.render.__opsWrapped) {
      var orig = window.render;
      var w = function () {
        var r = orig.apply(this, arguments);
        try { enhancePayFormWithOps(); } catch (e) {}
        return r;
      };
      w.__opsWrapped = true;
      window.render = w;
    }
  }
  function injectOpsHdrBtn() {
    if (document.getElementById('hdrOpsBtn')) return;
    var anchor = document.getElementById('hdrCmdBtn') || document.getElementById('hdrThemeBtn');
    if (!anchor || !anchor.parentNode) return;
    var b = document.createElement('button');
    b.type = 'button'; b.id = 'hdrOpsBtn'; b.className = 'btn g sm';
    b.style.padding = '6px 9px';
    b.title = 'العمليات الذكية (SMS / عمولات / شفت / أمان / تحصيل / باقات / استعادة)';
    b.setAttribute('aria-label', 'العمليات الذكية');
    b.textContent = '🚀';
    b.onclick = function () {
      try {
        if (typeof TOOL !== 'undefined') TOOL = 'opspro';
        if (typeof go === 'function') go('tools');
        else { tab = 'tools'; render(); }
      } catch (e) {}
    };
    anchor.insertAdjacentElement('beforebegin', b);
  }
  setTimeout(injectOpsHdrBtn, 550);
  hookOpsRender();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { hookOpsRender(); enhancePayFormWithOps(); });
  else enhancePayFormWithOps();
  setTimeout(function () { hookOpsRender(); enhancePayFormWithOps(); }, 500);

  function guardSaleCheckout() {
    ensureOpsState();
    var sec = S.opsSec || {};
    if (!sec.pinHash) return Promise.resolve(true);
    try {
      var cart = (typeof CART !== 'undefined' && Array.isArray(CART)) ? CART : [];
      var prods = S.products || [];
      var below = false;
      if (sec.lockBelowCost) {
        below = cart.some(function (it) {
          var p = prods.find(function (z) { return z && z.id === it.pid; });
          return p && n(p.cost) > 0 && n(it.price) < n(p.cost);
        });
      }
      var sub = cart.reduce(function (a, it) { return a + n(it.qty) * n(it.price); }, 0);
      var disc = (typeof CDSC !== 'undefined') ? n(CDSC) : 0;
      var discType = (typeof CDT !== 'undefined') ? CDT : 'a';
      var discAmt = discType === 'p' ? (sub * disc / 100) : disc;
      var discPct = sub > 0 ? (discAmt / sub * 100) : 0;
      var overDisc = (n(sec.maxDiscAmt) > 0 && discAmt > n(sec.maxDiscAmt)) || (n(sec.maxDiscPct) > 0 && discPct > n(sec.maxDiscPct));
      if (below) return promptManagerPin('يوجد صنف بسعر أقل من التكلفة');
      if (overDisc) return promptManagerPin('الخصم (' + r2(discAmt) + ' ج) يتجاوز الحد المسموح للكاشير');
    } catch (e) {}
    return Promise.resolve(true);
  }
  function hookCheckoutPin() {
    if (typeof window.checkout !== 'function' || window.checkout.__opsPinWrapped) return;
    var origChk = window.checkout;
    var w = function () {
      var self = this, args = arguments;
      ensureOpsState();
      try { applyWholesaleToCart(); } catch (e) {}
      if (!S.opsSec || !S.opsSec.pinHash) return origChk.apply(self, args);
      if (window.__opsPinBypass) { window.__opsPinBypass = false; return origChk.apply(self, args); }
      guardSaleCheckout().then(function (ok) {
        if (ok) { window.__opsPinBypass = true; origChk.apply(self, args); }
      });
    };
    w.__opsPinWrapped = true;
    window.checkout = w;
  }
  setTimeout(hookCheckoutPin, 700);

  window.mdxOps = {
    version: VER,
    parseCashSms: parseCashSms,
    calcTierFee: calcTierFee,
    findTierIssues: findTierIssues,
    liveDrawerExpected: liveDrawerExpected,
    collectDebtors: collectDebtors,
    calcMonthNetProfit: calcMonthNetProfit,
    computeBundlePrice: computeBundlePrice,
    applyWholesaleToCart: applyWholesaleToCart,
    addOneMonthIso: addOneMonthIso,
    parseCsvPreview: parseCsvPreview,
    takeRestorePoint: takeRestorePoint,
    logSecurityAlert: logSecurityAlert,
    promptManagerPin: promptManagerPin,
    guardSaleCheckout: guardSaleCheckout,
    openSmsModal: openSmsModal
  };
})();

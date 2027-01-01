/* ============================================================
   Magd ERP v2.5.0 — magd-cfo.js
   🏛️ المكتب المالي للمالك:
   1) دفتر مسحوبات المالك وضخ رأس المال (منفصل تماماً عن المصروفات والربح)
   2) الميزانية العمومية المبسّطة (الأصول / الالتزامات / صافي حقوق الملكية)
   3) حاسبة زكاة المال السنوية (2.5% + نصاب 85 جم ذهب قابل للتعديل)
   4) متوسط التكلفة المرجّح (WAC) من فواتير الشراء مع تطبيق آمن بضغطة واحدة
   5) مقارنة العائد على رأس المال العامل (المحل مقابل الدفع الإلكتروني ROCE)
   ============================================================ */
(function () {
  'use strict';
  if (typeof S === 'undefined' || typeof TL2 === 'undefined') return;

  var DAY = 86400000;

  function n(x) { var v = +x; return isFinite(v) ? v : 0; }
  function r2(x) { return Math.round(n(x) * 100) / 100; }
  function ar(x) { try { return (Math.round(n(x) * 100) / 100).toLocaleString('en-US'); } catch (e) { return String(Math.round(n(x))); } }
  function money(x) { try { return fmt(x); } catch (e) { return ar(x) + ' ج'; } }
  function pct(x) { return ar(Math.round(n(x) * 10) / 10) + '%'; }
  function esc2(s) {
    try { return esc(s); } catch (e) {
      return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
      });
    }
  }
  function g(id) { return document.getElementById(id); }
  function sum(arr, fn) { var t = 0; (arr || []).forEach(function (x) { t += n(fn(x)); }); return t; }
  function getCfg() {
    S.mgdCfoCfg = S.mgdCfoCfg || {};
    return Object.assign({ goldPrice: 4200, zakatMode: 'cost' }, S.mgdCfoCfg);
  }
  function saveCfg(patch) {
    S.mgdCfoCfg = Object.assign(getCfg(), patch || {});
    try { if (typeof save === 'function') save(); } catch (e) {}
  }
  function ownerList() {
    if (!Array.isArray(S.ownerTx)) S.ownerTx = [];
    return S.ownerTx;
  }

  function calcBalanceSheet(data, cfg) {
    data = data || S;
    cfg = cfg || getCfg();
    var invCost = 0, invSell = 0;
    (data.products || []).forEach(function (p) {
      if (!p || p.unl) return;
      var st = Math.max(0, n(p.stock));
      invCost += st * n(p.cost);
      invSell += st * n(p.price);
    });

    var wallets = 0, usedLiveWal = false;
    try {
      var _wf = (typeof walf === 'function') ? walf : ((typeof window !== 'undefined' && typeof window.walf === 'function') ? window.walf : null);
      var _pv = (typeof PV !== 'undefined' && Array.isArray(PV)) ? PV : ((typeof window !== 'undefined' && Array.isArray(window.PV)) ? window.PV : null);
      if (_wf && _pv && _pv.length) {
        wallets = sum(_pv, function (v) { return n(_wf(v)); });
        usedLiveWal = true;
      }
    } catch (e) {}
    if (!usedLiveWal && Array.isArray(data.wallets) && data.wallets.length) {
      wallets = sum(data.wallets, function (w) { return n(w && (w.bal != null ? w.bal : w.balance)); });
    }

    var drawer = 0, usedLiveCash = false;
    try {
      var _cb = (typeof cashBal === 'function') ? cashBal : ((typeof window !== 'undefined' && typeof window.cashBal === 'function') ? window.cashBal : null);
      if (_cb) { drawer = n(_cb()); usedLiveCash = true; }
    } catch (e) {}
    if (!usedLiveCash) {
      (data.cdr || []).forEach(function (x) {
        if (!x) return;
        drawer += (x.type === 'in' ? n(x.amt) : (x.type === 'out' ? -n(x.amt) : 0));
      });
      drawer = Math.max(0, drawer);
    }

    var aging = (typeof window !== 'undefined' && window.mdxAnalytics)
      ? window.mdxAnalytics.calcArApAging(data)
      : { arTotal: 0, epTotal: 0, epPayable: 0, epPending: 0, apTotal: 0 };
    var ar = n(aging.arTotal);
    var epReceivable = n(aging.epTotal);
    var epPayable = n(aging.epPayable);
    var epPending = n(aging.epPending);
    var ap = n(aging.apTotal);

    var totalAssets = drawer + wallets + invCost + ar + epReceivable;
    var totalLiab = ap + epPayable;
    var equity = totalAssets - totalLiab;
    var workingCap = totalAssets - totalLiab;

    // Owner drawings vs capital injections (never touches net profit!)
    var otx = Array.isArray(data.ownerTx) ? data.ownerTx : [];
    var draws = sum(otx.filter(function (x) { return x && x.type === 'draw'; }), function (x) { return n(x.amt); });
    var capitalIn = sum(otx.filter(function (x) { return x && x.type === 'capital'; }), function (x) { return n(x.amt); });

    // Zakat calculation (2.5% when base >= 85g gold)
    var nisab = Math.max(0, n(cfg.goldPrice)) * 85;
    var invZakat = cfg.zakatMode === 'sell' ? invSell : invCost;
    var zakatBase = Math.max(0, drawer + wallets + invZakat + ar + epReceivable - ap - epPayable);
    var zakatDue = (nisab > 0 && zakatBase >= nisab) ? r2(zakatBase * 0.025) : 0;

    // Capital allocation & annualized ROCE (last 30 days)
    var a30 = Date.now() - 30 * DAY;
    var shopGP30 = sum((data.sales || []).filter(function (s) { return s && n(s.date) >= a30; }), function (s) {
      var q = n(s.qty), d = n(s.disc) + n(s.discount);
      return (s.r || q < 0) ? -(Math.abs(q) * (n(s.price) - n(s.cost))) : (q * (n(s.price) - n(s.cost)) - d);
    });
    var epNet30 = sum((data.pt || []).filter(function (x) { return x && n(x.date) >= a30 && x.type !== 'trin' && x.type !== 'tout'; }), function (x) { return n(x.fee) - n(x.cost); });
    var shopRoce = invCost > 0 ? r2(((shopGP30 * 12) / invCost) * 100) : 0;
    var epRoce = wallets > 0 ? r2(((epNet30 * 12) / wallets) * 100) : 0;

    return {
      drawer: r2(drawer), wallets: r2(wallets), invCost: r2(invCost), invSell: r2(invSell),
      ar: r2(ar), epReceivable: r2(epReceivable), epPayable: r2(epPayable), epPending: r2(epPending), ap: r2(ap),
      totalAssets: r2(totalAssets), totalLiab: r2(totalLiab), equity: r2(equity), workingCap: r2(workingCap),
      draws: r2(draws), capitalIn: r2(capitalIn),
      nisab: r2(nisab), zakatBase: r2(zakatBase), zakatDue: zakatDue,
      shopRoce: shopRoce, epRoce: epRoce,
      shopShare: (Math.max(0, invCost) + Math.max(0, wallets)) > 0 ? r2((Math.max(0, invCost) / (Math.max(0, invCost) + Math.max(0, wallets))) * 100) : 0,
      epShare: (Math.max(0, invCost) + Math.max(0, wallets)) > 0 ? r2((Math.max(0, wallets) / (Math.max(0, invCost) + Math.max(0, wallets))) * 100) : 0
    };
  }

  function calcWac(data) {
    data = data || S;
    var pMap = {};
    (data.products || []).forEach(function (p) { if (p && p.id) pMap[p.id] = p; });
    var acc = {};
    (data.pinv || []).forEach(function (inv) {
      if (!inv) return;
      (inv.items || inv.lines || []).forEach(function (it) {
        if (!it || !it.pid) return;
        var q = Math.max(0, n(it.qty)), c = n(it.cost != null ? it.cost : it.price);
        if (q <= 0 || c <= 0) return;
        if (!acc[it.pid]) acc[it.pid] = { pid: it.pid, qty: 0, total: 0, name: it.name || (pMap[it.pid] && pMap[it.pid].name) || it.pid };
        acc[it.pid].qty += q;
        acc[it.pid].total += q * c;
      });
    });
    return Object.keys(acc).map(function (pid) {
      var a = acc[pid], prod = pMap[pid];
      var wac = a.qty > 0 ? r2(a.total / a.qty) : 0;
      var curCost = prod ? r2(n(prod.cost)) : 0;
      var diff = r2(wac - curCost);
      return { pid: pid, name: a.name, totalQty: a.qty, curCost: curCost, wac: wac, diff: diff, exists: !!prod };
    }).sort(function (a, b) { return Math.abs(b.diff) - Math.abs(a.diff); });
  }

  function body() {
    if (typeof UN !== 'undefined' && !UN) {
      return '<div class="card empty">🔒 المكتب المالي للمالك فقط<br><br><button class="btn" id="unl">فتح بكلمة السر</button></div>';
    }
    var cfg = getCfg();
    var B = calcBalanceSheet(S, cfg);
    var wacRows = calcWac(S);
    var otx = ownerList().slice().sort(function (a, b) { return n(b.date) - n(a.date); });

    var h = '<div class="card" style="background:linear-gradient(135deg,rgba(15,118,110,.12),rgba(139,92,246,.08));border:1px solid rgba(15,118,110,.18)">' +
      '<div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px">' +
      '<div><b style="font-size:18px">🏛️ المكتب المالي للمالك (CFO)</b><div class="mut" style="font-size:11.5px">ميزانية عمومية · مسحوبات ورأس مال · حاسبة الزكاة · متوسط التكلفة المرجّح (WAC) · العائد على رأس المال.</div></div>' +
      '<span class="mut" style="font-size:11px">Magd ERP v2.5.0</span></div></div>';

    // 1) Balance Sheet
    h += '<div class="card"><b>📊 الميزانية العمومية المبسّطة (الآن)</b>' +
      '<div class="grid" style="margin-top:8px">' +
      '<div class="stat"><small>إجمالي الأصول</small><b class="ok">' + money(B.totalAssets) + '</b></div>' +
      '<div class="stat"><small>إجمالي الالتزامات (موردين + دفع)</small><b class="warn">' + money(B.totalLiab) + '</b></div>' +
      '<div class="stat"><small>صافي حقوق الملكية (الثروة)</small><b style="color:var(--pri)">' + money(B.equity) + '</b></div>' +
      '<div class="stat"><small>رأس المال العامل</small><b>' + money(B.workingCap) + '</b></div>' +
      '</div>' +
      '<div class="tw" style="margin-top:8px"><table><tbody>' +
      '<tr><td>كاش الدرج</td><td style="text-align:left"><b>' + money(B.drawer) + '</b></td></tr>' +
      '<tr><td>أرصدة المحافظ الإلكترونية</td><td style="text-align:left"><b>' + money(B.wallets) + '</b></td></tr>' +
      '<tr><td>المخزون بالتكلفة (سعر البيع: ' + money(B.invSell) + ')</td><td style="text-align:left"><b>' + money(B.invCost) + '</b></td></tr>' +
      '<tr><td>مستحقات عملاء البضاعة (AR)</td><td style="text-align:left"><b>' + money(B.ar) + '</b></td></tr>' +
      '<tr><td>مدينو الدفع الإلكتروني (لنا)</td><td style="text-align:left"><b>' + money(B.epReceivable) + '</b></td></tr>' +
      (B.epPayable > 0 ? '<tr><td>(−) مستحق لعملاء الدفع (علينا)</td><td style="text-align:left" class="bad"><b>−' + money(B.epPayable) + '</b></td></tr>' : '') +
      '<tr><td>(−) مستحقات الموردين (AP)</td><td style="text-align:left" class="bad"><b>−' + money(B.ap) + '</b></td></tr>' +
      (B.epPending > 0 ? '<tr><td class="mut">⏳ عمليات دفع معلّقة (خارج الميزانية لحين التأكيد)</td><td style="text-align:left" class="mut">' + money(B.epPending) + '</td></tr>' : '') +
      '</tbody></table></div></div>';

    // 2) Capital Allocation & ROCE
    h += '<div class="card"><b>⚖️ توزيع رأس المال والعائد السنوي (ROCE)</b>' +
      '<div class="grid" style="margin-top:8px">' +
      '<div class="stat"><small>المحل (المخزون) — ' + pct(B.shopShare) + '</small><b>' + money(B.invCost) + '</b><div class="mut" style="font-size:10.5px">عائد سنوي تقريبي: <b class="' + (B.shopRoce > 0 ? 'ok' : '') + '">' + pct(B.shopRoce) + '</b></div></div>' +
      '<div class="stat"><small>الدفع الإلكتروني (المحافظ) — ' + pct(B.epShare) + '</small><b>' + money(B.wallets) + '</b><div class="mut" style="font-size:10.5px">عائد سنوي تقريبي: <b class="' + (B.epRoce > 0 ? 'ok' : '') + '">' + pct(B.epRoce) + '</b></div></div>' +
      '</div></div>';

    // 3) Owner Drawings & Capital Injections
    h += '<div class="card" style="border-right:4px solid #8b5cf6"><b>👛 دفتر مسحوبات المالك وضخ رأس المال</b>' +
      '<div class="mut" style="font-size:11.5px;margin:4px 0 8px">منفصل تماماً عن مصروفات التشغيل حتى يبقى صافي ربح المحل حقيقياً 100%.</div>' +
      '<div class="grid" style="margin-bottom:8px">' +
      '<div class="stat"><small>إجمالي المسحوبات الشخصية</small><b class="warn">' + money(B.draws) + '</b></div>' +
      '<div class="stat"><small>إجمالي ضخ رأس المال</small><b class="ok">' + money(B.capitalIn) + '</b></div>' +
      '</div>' +
      '<div class="row" style="gap:6px;flex-wrap:wrap;align-items:end">' +
      '<select id="cfoOType" style="min-width:130px"><option value="draw">سحب شخصي للمالك</option><option value="capital">ضخ رأس مال</option></select>' +
      '<input id="cfoOAmt" type="number" step="0.01" min="0" placeholder="المبلغ" style="width:120px">' +
      '<input id="cfoONote" type="text" placeholder="ملاحظة (اختياري)" style="flex:1;min-width:140px">' +
      '<button class="btn sm" id="cfoOAdd">➕ تسجيل</button></div>' +
      (otx.length ? '<div class="tw" style="margin-top:8px"><table><thead><tr><th>التاريخ</th><th>النوع</th><th>المبلغ</th><th>ملاحظة</th><th></th></tr></thead><tbody>' +
        otx.slice(0, 15).map(function (x) {
          return '<tr><td>' + new Date(n(x.date)).toLocaleDateString('en-GB') + '</td><td class="' + (x.type === 'draw' ? 'warn' : 'ok') + '"><b>' + (x.type === 'draw' ? 'سحب شخصي' : 'ضخ رأس مال') + '</b></td><td><b>' + money(x.amt) + '</b></td><td>' + esc2(x.note || '—') + '</td><td><button class="btn g sm" data-cfodel="' + esc2(x.id) + '" style="padding:2px 6px">✕</button></td></tr>';
        }).join('') + '</tbody></table></div>' : '<div class="mut" style="font-size:12px;margin-top:6px">لا توجد حركات مسجلة للمالك بعد.</div>') + '</div>';

    // 4) Zakat Calculator
    h += '<div class="card" style="border-right:4px solid #10b981"><b>🕌 حاسبة زكاة المال السنوية (2.5%)</b>' +
      '<div class="row" style="gap:8px;flex-wrap:wrap;margin:8px 0;align-items:end">' +
      '<label style="font-size:12px">سعر جرام الذهب عيار 24<input id="cfoGold" type="number" min="100" value="' + esc2(cfg.goldPrice) + '" style="width:110px;margin-right:4px"></label>' +
      '<label style="font-size:12px">تقييم البضاعة<select id="cfoZMode" style="margin-right:4px"><option value="cost" ' + (cfg.zakatMode === 'cost' ? 'selected' : '') + '>بسعر التكلفة</option><option value="sell" ' + (cfg.zakatMode === 'sell' ? 'selected' : '') + '>بسعر البيع</option></select></label>' +
      '<button class="btn g sm" id="cfoZSave">تحديث</button></div>' +
      '<div class="grid">' +
      '<div class="stat"><small>النصاب (85 جم ذهب)</small><b>' + money(B.nisab) + '</b></div>' +
      '<div class="stat"><small>الوعاء الزكوي</small><b>' + money(B.zakatBase) + '</b></div>' +
      '<div class="stat"><small>الزكاة المستحقة (2.5%)</small><b class="' + (B.zakatDue > 0 ? 'ok' : 'mut') + '">' + (B.zakatDue > 0 ? money(B.zakatDue) : 'أقل من النصاب') + '</b></div>' +
      '</div><div class="mut" style="font-size:11px;margin-top:6px">⚠️ حسبة إرشادية فقط (تُراجع بعد مرور الحول ومع أهل الاختصاص).</div></div>';

    // 5) Weighted Average Cost (WAC)
    h += '<div class="card" style="border-right:4px solid #2563eb"><div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px"><b>🧮 متوسط التكلفة المرجّح (WAC) من فواتير الشراء</b>' +
      (wacRows.some(function (r) { return r.exists && Math.abs(r.diff) > 0.01; }) ? '<button class="btn sm" id="cfoApplyWac">✅ تحديث تكلفة الأصناف بالمتوسط المرجّح</button>' : '') + '</div>' +
      (wacRows.length ? '<div class="tw" style="margin-top:8px"><table><thead><tr><th>الصنف</th><th>كميات الشراء</th><th>التكلفة الحالية</th><th>المتوسط المرجّح</th><th>الفرق</th></tr></thead><tbody>' +
        wacRows.map(function (r) {
          return '<tr><td><b>' + esc2(r.name) + '</b></td><td>' + ar(r.totalQty) + '</td><td>' + money(r.curCost) + '</td><td><b>' + money(r.wac) + '</b></td><td class="' + (r.diff > 0 ? 'bad' : (r.diff < 0 ? 'ok' : 'mut')) + '">' + (r.diff > 0 ? '+' : '') + money(r.diff) + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '<div class="mut" style="font-size:12px;margin-top:6px">أضف فواتير شراء لحساب متوسط التكلفة المرجّح تلقائياً.</div>') + '</div>';

    return h;
  }

  function ctl() {
    if (g('unl')) g('unl').onclick = function () { try { askPw('unlock'); } catch (e) {} };
    var oa = g('cfoOAdd');
    if (oa) oa.onclick = function () {
      var amt = n((g('cfoOAmt') || {}).value);
      if (amt <= 0) { try { toast('اكتب مبلغاً صحيحاً'); } catch (e) {} return; }
      var tp = (g('cfoOType') || {}).value === 'capital' ? 'capital' : 'draw';
      var nt = String((g('cfoONote') || {}).value || '').trim();
      ownerList().push({ id: 'otx_' + Date.now().toString(36), type: tp, amt: r2(amt), note: nt, date: Date.now() });
      try { if (typeof logA === 'function') logA((tp === 'draw' ? 'سحب شخصي للمالك: ' : 'ضخ رأس مال: ') + money(amt)); } catch (e) {}
      try { if (typeof save === 'function') save(); } catch (e) {}
      try { render(); } catch (e) {}
    };
    document.querySelectorAll('[data-cfodel]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-cfodel');
        S.ownerTx = ownerList().filter(function (x) { return x && x.id !== id; });
        try { if (typeof save === 'function') save(); } catch (e) {}
        try { render(); } catch (e) {}
      };
    });
    var zs = g('cfoZSave');
    if (zs) zs.onclick = function () {
      saveCfg({
        goldPrice: Math.max(100, n((g('cfoGold') || {}).value) || 4200),
        zakatMode: (g('cfoZMode') || {}).value === 'sell' ? 'sell' : 'cost'
      });
      try { render(); } catch (e) {}
    };
    var aw = g('cfoApplyWac');
    if (aw) aw.onclick = function () {
      var rows = calcWac(S), changed = 0;
      rows.forEach(function (r) {
        if (!r.exists || Math.abs(r.diff) <= 0.01) return;
        var p = (S.products || []).find(function (x) { return x && x.id === r.pid; });
        if (p) { p.cost = r.wac; p.upd = Date.now(); changed++; }
      });
      if (changed) {
        try { if (typeof logA === 'function') logA('تحديث تكلفة ' + changed + ' صنف بالمتوسط المرجّح (WAC)'); } catch (e) {}
        try { if (typeof save === 'function') save(); } catch (e) {}
        try { if (typeof toast === 'function') toast('تم تحديث تكلفة ' + changed + ' صنف ✅'); } catch (e) {}
        try { render(); } catch (e) {}
      }
    };
  }

  try { if (!TL2.some(function (t) { return t && t[0] === 'cfo23'; })) TL2.push(['cfo23', '🏛️', 'المكتب المالي']); } catch (e) {}
  try {
    var _tb = toolBody;
    toolBody = function (k) { if (k === 'cfo23') { try { return body(); } catch (e) { return '<div class="card bad">خطأ: ' + esc2(e && e.message || e) + '</div>'; } } return _tb.apply(this, arguments); };
  } catch (e) {}
  try {
    var _tc = toolCtl;
    toolCtl = function (k) { if (k === 'cfo23') { try { ctl(); } catch (e) {} return; } return _tc.apply(this, arguments); };
  } catch (e) {}

  window.mdxCfo = { calcBalanceSheet: calcBalanceSheet, calcWac: calcWac };
})();

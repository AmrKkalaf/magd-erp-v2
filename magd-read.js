/* ============================================================
   Magd ERP v2.1.0 — magd-read.js
   أساس القراءة المالية: لغة ألوان موحّدة، كارت KPI غني،
   قاموس المعادلات، شجرة تفكيك، شارة ثقة، وسجل مصدر/تحذيرات.
   قراءة فقط — لا يغيّر بيانات الأعمال.
   ============================================================ */
(function () {
  'use strict';
  if (typeof S === 'undefined' || typeof TL2 === 'undefined') return;

  var ANALYTICS = ['epay', 'growth', 'expert', 'flow', 'profit', 'age', 'vision'];
  var PAL = { sales: '#0f766e', profit: '#f59e0b', risk: '#ef4444', cash: '#2563eb', stock: '#8b5cf6', info: '#06b6d4', good: '#10b981', mut: '#6b7280' };
  var EST = { inv: 1, runway: 1, roi: 1, dso: 1, conv: 1, cash: 1 };
  var SOURCE = {
    rev: ['S.sales → الكمية × سعر البيع'], cost: ['S.sales → الكمية × التكلفة'],
    gross: ['S.sales → الكمية × (السعر − التكلفة)'], ep: ['S.pt → العمولة − تكلفة العملية'],
    exp: ['S.expenses → المبلغ'], net: ['S.sales', 'S.pt', 'S.expenses'],
    margin: ['S.sales → السعر والتكلفة'], recv: ['S.ep', 'S.epd', 'S.epp', 'S.pt'],
    inv: ['S.products → الكمية × التكلفة'], cash: ['S.pt', 'S.wr', 'S.pb (رصيد افتتاحي)'],
    runway: ['S.expenses', 'أرصدة المحافظ'], roi: ['S.sales', 'S.products', 'S.ep'],
    dso: ['S.sales', 'S.ep'], conv: ['S.sales.cust', 'S.pt.pid']
  };
  var LIST_OF = { rev: 'sales', cost: 'products', gross: 'products', ep: 'pt', exp: 'expenses', net: 'days', margin: 'products', recv: 'due', inv: 'dead', cash: 'pt', runway: 'expenses', roi: 'products', dso: 'due', conv: 'customers' };

  function n(x) { var v = +x; return isFinite(v) ? v : 0; }
  function ar(x) { try { return (Math.round(n(x) * 100) / 100).toLocaleString('en-US'); } catch (e) { return String(Math.round(n(x))); } }
  function money(x) { try { return fmt(x); } catch (e) { return ar(x) + ' ج'; } }
  function pct(x) { return ar(Math.round(n(x) * 10) / 10) + '%'; }
  function esc2(s) { try { return esc(s); } catch (e) { return String(s == null ? '' : s); } }
  function dt(ts) { try { return ts ? new Date(n(ts)).toLocaleDateString('en-GB') : '—'; } catch (e) { return '—'; } }
  function coOf(x) { var A = (S.companies || []).filter(function (c) { return c && c.active !== false; }); return (x && x.co) || (A[0] && A[0].id) || 'co-main'; }
  function model() { try { return window.mdxVision && window.mdxVision.getModel ? window.mdxVision.getModel() : null; } catch (e) { return null; } }
  function metricDefs() { return (window.mdxVision && window.mdxVision.metricDefs) || {}; }

  function badge(col, label, title) { return '<span title="' + esc2(title || label) + '" style="display:inline-flex;align-items:center;gap:4px;font-size:10px;font-weight:700;padding:2px 7px;border-radius:999px;background:' + col + '18;color:' + col + '">' + esc2(label) + '</span>'; }
  function health(key, v, M) {
    if (key === 'margin') return v >= 20 ? badge(PAL.good, 'سليم', 'هامش 20% أو أكثر') : (v >= 10 ? badge(PAL.profit, 'تحذير', 'هامش بين 10% و20%') : badge(PAL.risk, 'خطر', 'هامش أقل من 10%'));
    if (key === 'runway') return v >= 30 ? badge(PAL.good, 'آمن', 'أيام بقاء 30 أو أكثر') : (v >= 14 ? badge(PAL.profit, 'تحذير', 'أيام بقاء بين 14 و30') : badge(PAL.risk, 'خطر', 'أقل من 14 يوم'));
    if (key === 'conv') return v >= 10 ? badge(PAL.good, 'قوي', 'تحويل 10% أو أكثر') : (v >= 5 ? badge(PAL.profit, 'تحذير', 'تحويل بين 5% و10%') : badge(PAL.risk, 'ضعيف', 'تحويل أقل من 5%'));
    if (key === 'roi') return v >= 15 ? badge(PAL.good, 'كفء', 'عائد 15% أو أكثر') : (v >= 5 ? badge(PAL.profit, 'تحذير', 'عائد بين 5% و15%') : badge(PAL.risk, 'ضعيف', 'عائد أقل من 5%'));
    if (key === 'net' || key === 'rev') return v > 0 ? badge(PAL.good, 'إيجابي') : (v === 0 ? badge(PAL.mut, 'محايد') : badge(PAL.risk, 'سالب'));
    if (key === 'recv') { var d = M ? n(M.dso) : 0; return d <= 30 ? badge(PAL.good, 'سريع', 'تحصيل خلال 30 يوم') : (d <= 60 ? badge(PAL.profit, 'بطيء') : badge(PAL.risk, 'متأخر')); }
    if (key === 'inv') { var c = M ? n(M.low.length) + n(M.dead.length) : 0; return c === 0 ? badge(PAL.good, 'صحي') : (c <= 3 ? badge(PAL.profit, 'راقب', c + ' أصناف تحتاج مراجعة') : badge(PAL.risk, 'عالٍ', c + ' أصناف')); }
    return badge(PAL.mut, 'محايد');
  }
  function confidence(key) { return EST[key] ? badge(PAL.info, 'يحتوي تقدير', 'بعض المدخلات غير مسجّلة في النظام وتُقدَّر — الرقم ليس قياسًا مباشرًا') : badge(PAL.good, 'من سجلات فعلية', 'محسوب من سجلات مسجّلة داخل النظام'); }
  function dictBtn(key) { return '<button type="button" data-rd="dict:' + esc2(key) + '" title="ⓘ قاموس المؤشر: المعادلة والمصدر والثقة" style="border:0;background:transparent;color:' + PAL.cash + ';cursor:pointer;font-size:15px;padding:0 2px">ⓘ</button>'; }

  function legendHTML() {
    var L = [['مبيعات', PAL.sales], ['ربح/هدف', PAL.profit], ['سيولة', PAL.cash], ['مخزون', PAL.stock], ['خطر/خسارة', PAL.risk], ['تقدير', PAL.info]];
    return '<div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:6px"><b style="font-size:12px">🎨 لغة الألوان</b><div class="row" style="gap:10px;flex-wrap:wrap">' + L.map(function (x) { return '<span style="font-size:10px;color:var(--mut);display:inline-flex;align-items:center;gap:4px"><i style="width:9px;height:9px;border-radius:3px;background:' + x[1] + ';display:inline-block"></i>' + esc2(x[0]) + '</span>'; }).join('') + '</div></div>';
  }

  function kpiCard(o) {
    var tone = o.tone || PAL.sales, h = health(o.key, o.value, o.M);
    var target = '';
    if (o.target > 0) {
      var pr = Math.min(100, Math.max(0, n(o.value) / n(o.target) * 100));
      target = '<div style="margin-top:6px"><div class="row" style="justify-content:space-between"><span class="mut" style="font-size:10px">هدف الشهر</span><b style="font-size:10px">' + pct(pr) + '</b></div><div class="bar" style="height:7px"><i style="width:' + pr.toFixed(1) + '%;background:' + tone + '"></i></div></div>';
    }
    return '<div class="card mdx-w vd-kpi" style="--sp:3;border-top:3px solid ' + tone + '">' +
      '<div class="row" style="justify-content:space-between;align-items:center;gap:4px"><small style="color:var(--mut)">' + esc2(o.title) + '</small><span class="row" style="gap:4px">' + dictBtn(o.key) + (o.spark || '') + '</span></div>' +
      '<b style="display:block;font-size:21px;margin-top:6px"><button type="button" class="vd-num" ' + (o.vd ? 'data-vd="' + esc2(o.vd) + '" title="اضغط للتفاصيل"' : '') + '>' + esc2(o.value) + '</button></b>' +
      '<div style="margin-top:4px;font-size:11px">' + (o.sub || '') + '</div>' + target +
      '<div class="row" style="justify-content:space-between;gap:4px;margin-top:7px;flex-wrap:wrap">' + h + confidence(o.key) + '</div></div>';
  }

  function decompHTML(key, M) {
    var d = metricDefs()[key], pp = (d && d.parts && M) ? (d.parts(M) || []) : [];
    if (!pp.length) return '<div class="mut" style="font-size:11px;margin-top:6px">لا مكوّنات إضافية مسجّلة لهذا المؤشر.</div>';
    var mx = Math.max.apply(null, pp.map(function (x) { return Math.abs(n(x[1])); }).concat([1]));
    return '<div style="margin-top:8px">' + pp.map(function (x) {
      var v = n(x[1]), w = Math.max(2, Math.abs(v) / mx * 100), col = v >= 0 ? PAL.good : PAL.risk;
      return '<div ' + (x[2] ? 'data-vd="' + esc2(x[2]) + '" style="cursor:pointer"' : '') + '><div class="row" style="justify-content:space-between"><span style="font-size:11px">' + esc2(x[0]) + '</span><b style="font-size:11px;color:' + (v >= 0 ? PAL.good : PAL.risk) + '">' + esc2(money(v)) + '</b></div>' +
        '<div style="background:var(--bd);border-radius:999px;height:8px;overflow:hidden;margin:4px 0"><div style="width:' + w.toFixed(1) + '%;height:100%;background:' + col + ';border-radius:999px"></div></div></div>';
    }).join('') + '</div>';
  }

  function lineageHTML(key, M) {
    var src = SOURCE[key] || ['محسوب من سجلات النظام'];
    var lk = LIST_OF[key], cnt = (M && lk && M.lists && M.lists[lk]) ? M.lists[lk].length : null;
    return '<div style="font-size:12px;line-height:2;margin-top:6px">' + src.map(function (s) { return '<div>▸ ' + esc2(s) + '</div>'; }).join('') +
      (cnt !== null ? '<div class="mut" style="font-size:11px">سجلات مرتبطة في النطاق الحالي: <b>' + ar(cnt) + '</b></div>' : '') +
      '<div class="mut" style="font-size:11px">المؤشر ← الجدول ← الحقل ← السجل. أي سجل مستبعد من النطاق لا يدخل الحساب.</div></div>';
  }

  function dictHTML(key, M) {
    var d = metricDefs()[key];
    if (!d) return '<div class="card"><b>📘 قاموس المؤشرات</b><div class="mut" style="font-size:12px;margin-top:6px">اختر مؤشرًا من البطاقات أو اضغط ⓘ بجانبه.</div><div class="row" style="gap:6px;flex-wrap:wrap;margin-top:8px">' + Object.keys(metricDefs()).map(function (k) { return '<button class="btn g sm" data-vd="dict:' + esc2(k) + '">' + esc2(metricDefs()[k].t) + '</button>'; }).join('') + '</div></div>';
    var val = d.get ? d.get(M) : 0;
    return '<div class="card" style="background:linear-gradient(135deg,rgba(37,99,235,.08),rgba(15,118,110,.05))"><div class="row" style="justify-content:space-between;flex-wrap:wrap"><b style="font-size:15px">📘 ' + esc2(d.t) + '</b>' + health(key, val, M) + '</div>' +
      '<b style="display:block;font-size:26px;margin-top:6px">' + esc2(money(val)) + '</b>' +
      '<div style="font-size:12px;line-height:1.9;margin-top:6px"><b>المعادلة:</b> ' + esc2(d.f) + '<br><b>المعنى:</b> ' + esc2(d.note || '') + '</div>' +
      '<div class="row" style="gap:6px;margin-top:8px">' + confidence(key) + (d.list ? '<button class="btn g sm" data-vd="list:' + esc2(d.list) + '">📄 السجلات</button>' : '') + '</div></div>' +
      '<div class="card" style="margin-top:10px"><b>🧮 تفكيك المؤشر</b>' + decompHTML(key, M) + '</div>' +
      '<div class="card" style="margin-top:10px"><b>🔗 من أين جاء الرقم؟</b>' + lineageHTML(key, M) + '</div>';
  }

  function trustRail(M) {
    var m = M || null;
    var noCo = 0, noCost = 0, last = 0, seen = {}, dup = 0;
    ['sales', 'pt', 'expenses', 'products'].forEach(function (k) { (S[k] || []).forEach(function (x) { if (x && !x.co) noCo++; }); });
    (S.products || []).forEach(function (p) { if (p && !(n(p.cost) > 0)) noCost++; });
    (S.sales || []).forEach(function (x) {
      if (!x) return; var d = n(x.date || x.d); if (d > last) last = d;
      var k = String(x.date || x.d) + '|' + String(x.name || x.pid || '') + '|' + String(n(x.qty) * n(x.price));
      seen[k] = (seen[k] || 0) + 1;
    });
    Object.keys(seen).forEach(function (k) { if (seen[k] > 1) dup += seen[k] - 1; });
    var estN = Object.keys(EST).length;
    var items = [
      { t: 'تقديرات', v: estN + ' مؤشرات', c: PAL.info, rd: 'dict:inv', note: 'فيها مدخلات غير مسجّلة' },
      { t: 'بلا شركة', v: ar(noCo) + ' سجل', c: noCo ? PAL.risk : PAL.good, rd: 'list:unattributed', note: 'تُنسب للشركة الرئيسية' },
      { t: 'بلا تكلفة', v: ar(noCost) + ' صنف', c: noCost ? PAL.profit : PAL.good, rd: 'list:missingcost', note: 'التكلفة مفقودة أو صفر' },
      { t: 'تكرار محتمل', v: ar(dup) + ' عملية', c: dup ? PAL.profit : PAL.good, rd: null, note: 'نفس اليوم/الصنف/المبلغ — مراجعة بس' },
      { t: 'آخر عملية', v: last ? dt(last) : '—', c: PAL.cash, rd: null, note: 'حداثة البيانات' }
    ];
    var h = '<div class="card" style="background:var(--surf-2);border-right:4px solid ' + PAL.info + '"><div class="row" style="justify-content:space-between;flex-wrap:wrap"><b style="font-size:13px">🛡️ شريط الثقة وجودة البيانات</b><span class="mut" style="font-size:10px">اضغط أي عنصر تعرف إيه وراه — قراءة فقط</span></div>' +
      '<div class="full" style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap">' + items.map(function (o) {
        var attr = o.rd ? ' data-rd="' + esc2(o.rd) + '" style="cursor:pointer"' : '';
        return '<div ' + attr + ' title="' + esc2(o.note) + '" style="border:1px solid var(--bd);border-radius:10px;padding:6px 9px;min-width:105px;background:var(--card)"><div class="mut" style="font-size:10px">' + esc2(o.t) + '</div><b style="font-size:12px;color:' + o.c + '">' + esc2(o.v) + '</b></div>';
      }).join('') + '</div></div>';
    return h;
  }

  try {
    var _tb = toolBody;
    toolBody = function (k) {
      var html = _tb.apply(this, arguments);
      if (ANALYTICS.indexOf(k) < 0 || k === 'vision') return html;
      try { return trustRail(null) + html; } catch (e) { return html; }
    };
  } catch (e) { }

  try {
    document.addEventListener('click', function (e) {
      var el = e.target && e.target.closest ? e.target.closest('[data-rd]') : null;
      if (!el) return;
      var v = el.getAttribute('data-rd') || '', p = v.indexOf(':'), t = p < 0 ? v : v.slice(0, p), k = p < 0 ? '' : v.slice(p + 1);
      if (window.mdxVision && window.mdxVision.open) window.mdxVision.open(t, k, t === 'dict' ? '📘 قاموس المؤشر' : '');
    });
  } catch (e) { }

  try {
    window.mdxRead = {
      PAL: PAL, legendHTML: legendHTML, kpiCard: kpiCard, health: health, confidence: confidence,
      decompHTML: decompHTML, lineageHTML: lineageHTML, dictHTML: dictHTML, trustRail: trustRail
    };
  } catch (e) { }
})();

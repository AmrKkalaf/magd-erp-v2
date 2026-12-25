/* ============================================================
   Magd ERP v2.0.0 — magd-pro.js
   موجات 3-5: بحث/مقارنة/What-if/سجل قرارات/ملخص تنفيذي/مصفوفة شركات/طباعة.
   قراءة فقط لبيانات الأعمال. الإعدادات المحلية فقط في localStorage.
   ============================================================ */
(function () {
  'use strict';
  if (typeof S === 'undefined') return;
  var DAY = 86400000;
  var K = 'mdx_pro_cfg_v1';
  function n(x) { var v = +x; return isFinite(v) ? v : 0; }
  function ar(x) { try { return (Math.round(n(x) * 100) / 100).toLocaleString('ar-EG'); } catch (e) { return String(Math.round(n(x))); } }
  function money(x) { try { return fmt(x); } catch (e) { return ar(x) + ' ج'; } }
  function pct(x) { return ar(Math.round(n(x) * 10) / 10) + '%'; }
  function esc2(s) { try { return esc(s); } catch (e) { return String(s == null ? '' : s); } }
  function dt(ts) { try { return ts ? new Date(n(ts)).toLocaleDateString('ar-EG') : '—'; } catch (e) { return '—'; } }
  function sum(a, f) { var t = 0; (a || []).forEach(function (x) { t += f(x); }); return t; }
  function load() { try { return JSON.parse(localStorage.getItem(K) || '{}') || {}; } catch (e) { return {}; } }
  function saveCfg(o) { try { localStorage.setItem(K, JSON.stringify(o || {})); } catch (e) { } }
  function M() { try { return window.mdxVision && window.mdxVision.getModel ? window.mdxVision.getModel() : null; } catch (e) { return null; } }
  function g(id) { return document.getElementById(id); }

  function cfg() { var o = load(); if (!o.decisions) o.decisions = []; if (!o.whatif) o.whatif = { price: 0, qty: 0, fee: 0 }; return o; }

  function topN(arr, nN) { return (arr || []).slice().sort(function (a, b) { return b.v - a.v; }).slice(0, nN || 5); }
  function share(v, tot) { return tot > 0 ? n(v) / tot * 100 : 0; }

  function narrative(Md) {
    var c = Md.cur, p = Md.prev, out = [];
    if (p.rev) out.push('المبيعات ' + (c.rev >= p.rev ? 'ارتفعت' : 'انخفضت') + ' بنسبة ' + pct(Math.abs((c.rev - p.rev) / Math.abs(p.rev) * 100)) + ' عن الفترة السابقة.');
    if (Md.products.length) { var top = Md.products[0], tot = sum(Md.products, function (x) { return Math.max(0, x.profit); }) || 1; out.push('أعلى منتج ربحًا: ' + top.name + ' (مساهمة ' + pct(share(top.profit, tot)) + ' من ربح المنتجات).'); }
    if (Md.customers.length) { var tc = Md.customers[0], totc = sum(Md.customers, function (x) { return Math.max(0, x.profit); }) || 1; out.push('أعلى عميل تأثيرًا: ' + tc.name + ' (مساهمة ' + pct(share(tc.profit, totc)) + ').'); }
    if (Md.margin < 10 && c.rev > 0) out.push('تحذير: الهامش ' + pct(Md.margin) + ' أقل من 10% — راجع التسعير أو التكلفة.');
    if (Md.runway < 14) out.push('تحذير سيولة: أيام البقاء ' + ar(Math.round(Md.runway)) + ' يوم — راجع المصروفات والتحصيل.');
    if (!out.length) out.push('أضف بيانات أكثر للحصول على تحليل تلقائي أدق.');
    return out;
  }

  function questions(Md) {
    var qs = [];
    if (Md.products.length) qs.push({ q: 'ليه هامش "' + Md.products[Md.products.length - 1].name + '" ضعيف؟', vd: 'product:' + Md.products[Md.products.length - 1].key });
    if (Md.customers.length) qs.push({ q: 'إزاي أحافظ على "' + Md.customers[0].name + '" وأكرر ربحه؟', vd: 'customer:' + Md.customers[0].key });
    if (Md.lists.due && Md.lists.due.length) qs.push({ q: 'مين المتأخر في السداد ومطلوب منه كام؟', vd: 'list:due' });
    if (!qs.length) qs.push({ q: 'ما هي أعلى عملية ربحًا في الفترة؟', vd: 'list:sales' });
    return qs.slice(0, 3);
  }

  function gapCard(Md) {
    var curId = Md.sc ? Md.sc.id : null;
    var goal = 0, name = '';
    (S.companies || []).forEach(function (c) { if (c && c.active !== false && (curId === '__all' ? !goal : c.id === curId)) { goal = n(c.goal); name = c.name || ''; } });
    if (curId === '__all') { goal = sum((S.companies || []).filter(function (c) { return c && c.active !== false; }), function (c) { return n(c.goal); }); name = 'كل الشركات'; }
    if (!(goal > 0)) return '<div class="mut" style="font-size:12px">لا يوجد هدف مسجّل للشركة. حدده من إعدادات الشركة لتظهر فجوة الهدف.</div>';
    var actual = n(Md.cur.net), gap = goal - actual, pr = Math.min(100, Math.max(0, actual / goal * 100));
    var avg = Md.sales.length ? (sum(Md.sales, function (x) { return n(x.qty) * (n(x.price) - n(x.cost)); }) / Md.sales.length) : 0;
    var need = (gap > 0 && avg > 0) ? Math.ceil(gap / avg) : 0;
    return '<div style="font-size:12px;line-height:1.9">الهدف: <b>' + esc2(money(goal)) + '</b> · الفعلي: <b>' + esc2(money(actual)) + '</b> · الفجوة: <b style="color:' + (gap <= 0 ? '#10b981' : '#ef4444') + '">' + esc2(money(gap)) + '</b></div>' +
      '<div class="bar" style="margin-top:8px"><i style="width:' + pr.toFixed(1) + '%"></i></div>' +
      '<div class="mut" style="font-size:11px;margin-top:6px">' + (gap <= 0 ? '✅ الهدف متحقق.' : (need > 0 ? 'تقديرًا: تحتاج حوالي ' + ar(need) + ' عملية بمتوسط ربح ' + esc2(money(avg)) + ' لسد الفجوة (تقدير تقريبي).' : 'أضف مبيعات لقياس متوسط الربح لكل عملية.')) + '</div>';
  }

  function matrix(Md) {
    var cos = (Md.sc && Md.sc.list) || (S.companies || []).filter(function (c) { return c && c.active !== false; });
    if (cos.length < 2) return '<div class="mut">أضف شركة ثانية لتظهر المصفوفة المقارنة.</div>';
    function row(c) {
      var _uS = window.mdxUnfilteredS ? window.mdxUnfilteredS : function (k) { return (S && S[k]) || []; };
      var sales = (_uS('sales') || []).filter(function (x) { return ((x && x.co) || (cos[0] && cos[0].id) || 'co-main') === c.id; });
      var pts = (_uS('pt') || []).filter(function (x) { return ((x && x.co) || (cos[0] && cos[0].id) || 'co-main') === c.id; });
      var exps = (_uS('expenses') || []).filter(function (x) { return ((x && x.co) || (cos[0] && cos[0].id) || 'co-main') === c.id; });
      var rev = sum(sales, function (x) { return n(x.qty) * n(x.price); });
      var net = sum(sales, function (x) { return n(x.qty) * (n(x.price) - n(x.cost)); }) + sum(pts, function (x) { return n(x.fee) - n(x.cost); }) - sum(exps, function (x) { return n(x.amt); });
      return { id: c.id, name: c.name, rev: rev, net: net, n: sales.length + pts.length, margin: rev > 0 ? (rev - sum(sales, function (x) { return n(x.qty) * n(x.cost); })) / rev * 100 : 0 };
    }
    var rows = cos.map(row);
    var mx = Math.max.apply(null, rows.map(function (r) { return Math.max(Math.abs(r.rev), Math.abs(r.net), 1); }));
    return '<div class="tw"><table><thead><tr><th>الشركة</th><th>المبيعات</th><th>الصافي</th><th>الهامش</th><th>العمليات</th></tr></thead><tbody>' + rows.map(function (r) {
      return '<tr data-vd="company:' + esc2(r.id) + '" style="cursor:pointer"><td><b>' + esc2(r.name) + '</b></td>' +
        '<td><div style="min-width:120px"><div style="background:#e5e7eb;border-radius:999px;height:8px"><div style="width:' + (Math.abs(r.rev) / mx * 100).toFixed(1) + '%;height:100%;background:#0f766e;border-radius:999px"></div></div><span style="font-size:11px">' + esc2(money(r.rev)) + '</span></div></td>' +
        '<td style="color:' + (r.net >= 0 ? '#10b981' : '#ef4444') + '"><b>' + esc2(money(r.net)) + '</b></td><td>' + pct(r.margin) + '</td><td>' + ar(r.n) + '</td></tr>';
    }).join('') + '</tbody></table></div><div class="mut" style="font-size:10px;margin-top:6px">اضغط أي شركة لفتح بصمتها. الأرقام تتبع نفس منطق النطاق.</div>';
  }

  function searchBox() {
    return '<div class="card" style="margin-top:10px"><div class="row" style="justify-content:space-between;gap:8px;flex-wrap:wrap"><b style="font-size:13px">🔎 بحث سريع داخل البيانات</b><span class="mut" style="font-size:10px">ابحث عن عميل/منتج/مزود/تصنيف ثم اضغط نتيجة</span></div>' +
      '<input id="proQ" placeholder="اكتب اسم عميل أو منتج أو مزود..." style="margin-top:8px;width:100%">' +
      '<div id="proQOut" class="mut" style="font-size:11px;margin-top:8px">اكتب حرفين أو أكثر.</div></div>';
  }

  function doSearch(q) {
    var Md = M(); if (!Md) return '<div class="mut">افتح لوحة القيادة أولًا.</div>';
    q = String(q || '').trim().toLowerCase(); if (q.length < 2) return '<div class="mut">اكتب حرفين أو أكثر.</div>';
    var res = [];
    (Md.products || []).forEach(function (p) { if ((p.name || '').toLowerCase().indexOf(q) >= 0) res.push({ l: '📦 ' + p.name, s: 'منتج · ربح ' + money(p.profit), vd: 'product:' + p.key }); });
    (Md.customers || []).forEach(function (c) { if ((c.name || '').toLowerCase().indexOf(q) >= 0) res.push({ l: '👤 ' + c.name, s: 'عميل · ربح ' + money(c.profit), vd: 'customer:' + c.key }); });
    (Md.provs || []).forEach(function (p) { if ((p.key || '').toLowerCase().indexOf(q) >= 0) res.push({ l: '💳 ' + p.key, s: 'مزود · حجم ' + money(p.amt), vd: 'prov:' + p.key }); });
    (Md.lists.sales || []).slice(0, 200).forEach(function (r) { if ((r.label + ' ' + r.sub).toLowerCase().indexOf(q) >= 0) res.push({ l: '🧾 ' + r.label, s: r.sub, vd: r.vd }); });
    res = res.slice(0, 12);
    if (!res.length) return '<div class="mut">لا نتائج.</div>';
    return res.map(function (r) { return '<div data-vd="' + esc2(r.vd) + '" style="padding:8px 0;border-bottom:1px solid var(--bd);cursor:pointer"><b style="font-size:12px">' + esc2(r.l) + '</b><div class="mut" style="font-size:10px">' + esc2(r.s) + '</div></div>'; }).join('');
  }

  function whatIf(Md) {
    var o = cfg().whatif || { price: 0, qty: 0, fee: 0 };
    var base = n(Md.cur.net);
    var rev = n(Md.cur.rev), cost = n(Md.cur.cost);
    var sim = base + (rev * n(o.price) / 100) + (n(Md.cur.gross) * n(o.qty) / 100) + (n(Md.cur.fee) * n(o.fee) / 100);
    return '<div class="mut" style="font-size:10px;margin-bottom:8px">محاكاة محلية فقط — لا تغيّر أي بيانات فعلية.</div>' +
      '<label style="font-size:11px">تغيير السعر % <input id="wiPrice" type="number" value="' + esc2(o.price) + '" style="width:100%"></label>' +
      '<label style="font-size:11px">تغيير الكمية % <input id="wiQty" type="number" value="' + esc2(o.qty) + '" style="width:100%"></label>' +
      '<label style="font-size:11px">تحسين عمولة الدفع % <input id="wiFee" type="number" value="' + esc2(o.fee) + '" style="width:100%"></label>' +
      '<div class="row" style="gap:6px;margin-top:8px"><button class="btn sm" id="wiRun">احسب الأثر</button><button class="btn g sm" id="wiSave">حفظ محليًا</button></div>' +
      '<div id="wiOut" style="margin-top:10px;font-size:12px">الصافي الحالي: <b>' + esc2(money(base)) + '</b> · بعد المحاكاة: <b style="color:' + (sim >= base ? '#10b981' : '#ef4444') + '">' + esc2(money(sim)) + '</b> (' + (sim - base >= 0 ? '+' : '') + esc2(money(sim - base)) + ')</div>';
  }

  function decisions() {
    var o = cfg(); var list = (o.decisions || []).slice(-8).reverse();
    return '<div class="mut" style="font-size:10px;margin-bottom:8px">سجل محلي على جهازك فقط — لا يغيّر بيانات الأعمال.</div>' +
      '<div class="row" style="gap:6px;flex-wrap:wrap"><input id="decTxt" placeholder="قرار/إجراء..." style="flex:1;min-width:160px"><button class="btn sm" id="decAdd">سجّل</button></div>' +
      '<div style="margin-top:8px">' + (list.length ? list.map(function (d) { return '<div style="padding:6px 0;border-bottom:1px solid var(--bd);font-size:11px"><b>' + esc2(d.t) + '</b><div class="mut">' + esc2(dt(d.at)) + '</div></div>'; }).join('') : '<div class="mut">لا قرارات مسجلة.</div>') + '</div>';
  }

  function buildPanel() {
    var Md = M(); if (!Md) return '';
    var h = '<div class="mdx-grid" style="margin-top:10px">';
    h += '<div class="card mdx-w" style="--sp:12"><div class="row" style="justify-content:space-between;flex-wrap:wrap"><b style="font-size:14px">🧠 غرفة المدير المالي (موجات 3-5)</b><span class="mut" style="font-size:10px">قراءة + محاكاة محلية فقط</span></div></div>';
    h += '<div class="card" style="grid-column:span 6"><b>⚡ اقرأ في 5 ثواني</b><div style="margin-top:8px;font-size:12px;line-height:2">' + narrative(Md).map(function (x) { return '<div>• ' + esc2(x) + '</div>'; }).join('') + '</div></div>';
    h += '<div class="card" style="grid-column:span 6"><b>❓ 3 أسئلة تسألها لبياناتك</b><div style="margin-top:8px">' + questions(Md).map(function (q) { return '<div data-vd="' + esc2(q.vd) + '" style="padding:7px 0;border-bottom:1px solid var(--bd);cursor:pointer;font-size:12px">• ' + esc2(q.q) + '</div>'; }).join('') + '</div></div>';
    h += '<div class="card" style="grid-column:span 6"><b>🎯 فجوة الهدف</b><div style="margin-top:8px">' + gapCard(Md) + '</div></div>';
    h += '<div class="card" style="grid-column:span 6"><b>🏢 مصفوفة الشركات</b><div style="margin-top:8px">' + matrix(Md) + '</div></div>';
    h += '<div class="card" style="grid-column:span 6"><b>🧪 What-if (محاكاة)</b><div style="margin-top:8px">' + whatIf(Md) + '</div></div>';
    h += '<div class="card" style="grid-column:span 6"><b>📝 سجل قرارات</b><div style="margin-top:8px">' + decisions() + '</div></div>';
    h += '</div>';
    h += searchBox();
    h += '<div class="card" style="margin-top:10px"><div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:8px"><b>🖨️ تقرير سريع</b><div class="row" style="gap:6px"><button class="btn g sm" id="proPrint">طباعة/PDF</button><button class="btn g sm" data-vd="export:main">CSV</button></div></div><div class="mut" style="font-size:10px;margin-top:6px">الطباعة تستخدم متصفح الجهاز (على الموبايل: مشاركة/Print).</div></div>';
    return h;
  }

  function bind() {
    var q = g('proQ'); if (q) q.oninput = function () { var out = g('proQOut'); if (out) out.innerHTML = doSearch(q.value); };
    var run = g('wiRun'); if (run) run.onclick = function () {
      var Md = M(); if (!Md) return; var o = cfg(); o.whatif = { price: n(g('wiPrice') && g('wiPrice').value), qty: n(g('wiQty') && g('wiQty').value), fee: n(g('wiFee') && g('wiFee').value) };
      var base = n(Md.cur.net), rev = n(Md.cur.rev), sim = base + (rev * n(o.whatif.price) / 100) + (n(Md.cur.gross) * n(o.whatif.qty) / 100) + (n(Md.cur.fee) * n(o.whatif.fee) / 100);
      var out = g('wiOut'); if (out) out.innerHTML = 'الصافي الحالي: <b>' + esc2(money(base)) + '</b> · بعد المحاكاة: <b style="color:' + (sim >= base ? '#10b981' : '#ef4444') + '">' + esc2(money(sim)) + '</b> (' + (sim - base >= 0 ? '+' : '') + esc2(money(sim - base)) + ')';
    };
    var ws = g('wiSave'); if (ws) ws.onclick = function () { var o = cfg(); o.whatif = { price: n(g('wiPrice') && g('wiPrice').value), qty: n(g('wiQty') && g('wiQty').value), fee: n(g('wiFee') && g('wiFee').value) }; saveCfg(o); try { toast('تم حفظ المحاكاة محليًا'); } catch (e) { } };
    var da = g('decAdd'); if (da) da.onclick = function () { var t = (g('decTxt') && g('decTxt').value || '').trim(); if (!t) return; var o = cfg(); o.decisions.push({ t: t, at: Date.now() }); saveCfg(o); try { render(); } catch (e) { } };
    var pr = g('proPrint'); if (pr) pr.onclick = function () { try { window.print(); } catch (e) { } };
  }

  // hook into vision
  try {
    var _tb = toolBody;
    toolBody = function (k) {
      var html = _tb.apply(this, arguments);
      if (k === 'vision') { try { html += buildPanel(); } catch (e) { } }
      return html;
    };
  } catch (e) { }
  try {
    var _tc = toolCtl;
    toolCtl = function (k) { var r = _tc.apply(this, arguments); if (k === 'vision') { try { bind(); } catch (e) { } } return r; };
  } catch (e) { }

  window.mdxPro = { buildPanel: buildPanel, bind: bind, search: doSearch };
})();

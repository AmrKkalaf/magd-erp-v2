/* ============================================================
   Magd ERP v2.1.0 — magd-dash.js
   مجموعة 1: داشبورد مؤشرات سريعة + رسومات + تنبيهات قابلة للتنفيذ.
   - لا يغيّر بيانات. يقرأ S فقط ويضيف قسمًا أسفل لوحة المتابعة.
   - يعمل عبر window.dashExtra (يستدعيه dash() بعد الرسم).
   ============================================================ */
(function () {
  'use strict';
  if (typeof S === 'undefined') return;

  var DAY = 86400000;
  var CHARTS = [];

  function n(x) { var v = +x; return isFinite(v) ? v : 0; }
  function ar(x) { try { return (Math.round(n(x) * 100) / 100).toLocaleString('en-US'); } catch (e) { return String(Math.round(n(x))); } }
  function money(x) { try { return fmt(x); } catch (e) { return ar(x) + ' ج'; } }
  function pct(x) { return ar(Math.round(n(x) * 10) / 10) + '%'; }
  function esc2(s) { try { return esc(s); } catch (e) { return String(s == null ? '' : s); } }
  function g(id) { return document.getElementById(id); }
  function sodTs(t) { try { return sod(t); } catch (e) { var d = new Date(t); d.setHours(0,0,0,0); return d.getTime(); } }

  function range() {
    var now = Date.now(), N = new Date();
    var per = (typeof DPER !== 'undefined' ? DPER : 'month');
    if (per === 'day') return { a: sodTs(now), b: sodTs(now) + DAY, pa: sodTs(now) - DAY, pb: sodTs(now), label: 'اليوم', prev: 'أمس' };
    if (per === 'week') return { a: sodTs(now) - 6 * DAY, b: sodTs(now) + DAY, pa: sodTs(now) - 13 * DAY, pb: sodTs(now) - 6 * DAY, label: 'آخر 7 أيام', prev: 'الـ 7 أيام السابقة' };
    if (per === 'all') return { a: 0, b: now + 1, pa: null, pb: null, label: 'الكل', prev: '—' };
    // month
    return { a: new Date(N.getFullYear(), N.getMonth(), 1).getTime(), b: now + 1, pa: new Date(N.getFullYear(), N.getMonth() - 1, 1).getTime(), pb: new Date(N.getFullYear(), N.getMonth(), 1).getTime(), label: 'الشهر', prev: 'الشهر السابق' };
  }

  function salesIn(a, b) { return (S.sales || []).filter(function (s) { return s && !s.r && n(s.date) >= a && n(s.date) < b; }); }
  function retsIn(a, b) { return (S.sales || []).filter(function (s) { return s && s.r && n(s.date) >= a && n(s.date) < b; }); }

  function metrics(a, b) {
    var ss = salesIn(a, b);
    var rs = retsIn(a, b);
    var rev = 0, cogs = 0, qty = 0, disc = 0;
    var invIds = {};
    ss.forEach(function (s) {
      var q = n(s.qty), pr = n(s.price), co = n(s.cost);
      rev += q * pr; cogs += q * co; qty += q; disc += n(s.disc || s.discount);
      invIds[s.iv || s.id] = 1;
    });
    var retAmt = 0; rs.forEach(function (s) { retAmt += n(s.qty) * n(s.price); });
    var netRev = rev - retAmt;
    var gross = netRev - cogs; // تقريبي
    var margin = netRev > 0 ? (gross / netRev * 100) : 0;
    var invN = Object.keys(invIds).length;
    var aov = invN ? netRev / invN : 0;
    var upt = invN ? qty / invN : 0;
    var exp = (S.expenses || []).filter(function (x) { return n(x.date) >= a && n(x.date) < b; }).reduce(function (s, x) { return s + n(x.amt); }, 0);
    return { rev: rev, netRev: netRev, cogs: cogs, gross: gross, margin: margin, qty: qty, invN: invN, aov: aov, upt: upt, disc: disc, retAmt: retAmt, exp: exp };
  }

  function delta(cur, prev, isPct) {
    if (prev == null || !isFinite(prev) || prev === 0) return { cls: 'flat', txt: '—', dir: 'flat' };
    var d = ((cur - prev) / Math.abs(prev)) * 100;
    var dir = Math.abs(d) < 0.5 ? 'flat' : (d > 0 ? 'up' : 'dn');
    var arrow = d > 0.5 ? '▲ ' : (d < -0.5 ? '▼ ' : '• ');
    return { cls: dir, txt: arrow + ar(Math.abs(d)) + '%', dir: dir, raw: d };
  }

  function stockStats() {
    var now = Date.now();
    var lastSale = {};
    (S.sales || []).forEach(function (s) { if (!s || s.r) return; var t = n(s.date), pid = s.pid; if (pid && t) lastSale[pid] = Math.max(lastSale[pid] || 0, t); });
    var total = 0, dead90 = 0, deadCount = 0, count = 0;
    var buckets = { d0: 0, d31: 0, d61: 0, d91: 0, d180: 0, never: 0 };
    (S.products || []).forEach(function (p) {
      if (!p) return; var st = n(p.stock); if (p.unl || st <= 0) return;
      var val = st * n(p.cost); total += val; count++;
      var ls = lastSale[p.id] || 0;
      var age = ls ? Math.floor((now - ls) / DAY) : null;
      var k = !ls ? 'never' : age <= 30 ? 'd0' : age <= 60 ? 'd31' : age <= 90 ? 'd61' : age <= 180 ? 'd91' : 'd180';
      buckets[k] += val;
      if (!ls || age > 90) { dead90 += val; deadCount++; }
    });
    return { total: total, dead90: dead90, deadCount: deadCount, count: count, buckets: buckets, deadPct: total > 0 ? dead90 / total * 100 : 0 };
  }

  function repeatRate(a, b) {
    var seen = {};
    (S.sales || []).forEach(function (s) { if (!s || s.r) return; var cid = s.cid || s.customerId || ''; if (!cid) return; var t = n(s.date); if (!seen[cid]) seen[cid] = { before: false, inRange: false }; if (t < a) seen[cid].before = true; if (t >= a && t < b) seen[cid].inRange = true; });
    var inRange = 0, returning = 0;
    Object.keys(seen).forEach(function (k) { if (seen[k].inRange) { inRange++; if (seen[k].before) returning++; } });
    return { inRange: inRange, returning: returning, rate: inRange > 0 ? returning / inRange * 100 : 0 };
  }

  function weekdayData(a, b) {
    var names = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
    var arr = names.map(function (nm) { return { name: nm, rev: 0, n: 0 }; });
    salesIn(a, b).forEach(function (s) { var d = new Date(n(s.date)).getDay(); arr[d].rev += n(s.qty) * n(s.price); arr[d].n++; });
    return arr;
  }

  function topCats(a, b) {
    var map = {};
    var prodCat = {};
    (S.products || []).forEach(function (p) { if (p) prodCat[p.id] = p.cat || 'غير مصنف'; });
    salesIn(a, b).forEach(function (s) { var cat = (s.cat) || (s.pid && prodCat[s.pid]) || 'غير مصنف'; if (!map[cat]) map[cat] = { name: cat, rev: 0, gross: 0 }; map[cat].rev += n(s.qty) * n(s.price); map[cat].gross += n(s.qty) * (n(s.price) - n(s.cost)); });
    return Object.keys(map).map(function (k) { return map[k]; }).sort(function (x, y) { return y.rev - x.rev; }).slice(0, 6);
  }

  function monthSeries() {
    var now = Date.now();
    var out = [];
    for (var i = 5; i >= 0; i--) {
      var d = new Date(now); d.setDate(1); d.setHours(0,0,0,0); d.setMonth(d.getMonth() - i);
      var a = d.getTime();
      var e = new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime();
      var m = metrics(a, e);
      out.push({ label: d.toLocaleDateString('ar-EG', { month: 'short' }), rev: m.netRev, gross: m.gross, cogs: m.cogs, exp: m.exp });
    }
    return out;
  }

  function destroyCharts() {
    CHARTS.forEach(function (c) { try { c.destroy(); } catch (e) {} });
    CHARTS = [];
  }

  function mkChart(canvasId, config) {
    try {
      if (typeof Chart === 'undefined') return null;
      var el = g(canvasId);
      if (!el) return null;
      var c = new Chart(el, config);
      CHARTS.push(c);
      return c;
    } catch (e) { return null; }
  }

  function kpiCard(title, value, sub, deltaObj, tone, explain) {
    var cls = deltaObj ? deltaObj.cls : 'flat';
    var d = deltaObj ? '<small class="delta ' + cls + '">' + esc2(deltaObj.txt) + '</small>' : '';
    var t = tone ? ' style="border-inline-start:4px solid ' + tone + '"' : '';
    return '<div class="card" ' + t + '><small style="color:var(--mut)">' + esc2(title) + '</small>' +
      '<b style="display:block;font-size:20px;margin-top:4px">' + value + '</b>' + d +
      (sub ? '<div class="mut" style="font-size:11px;margin-top:4px">' + sub + '</div>' : '') +
      (explain ? '<div style="font-size:11px;margin-top:6px;color:var(--mut);line-height:1.5">' + explain + '</div>' : '') +
      '</div>';
  }

  function build() {
    var R = range();
    var cur = metrics(R.a, R.b);
    var prev = (R.pa == null) ? null : metrics(R.pa, R.pb);
    var st = stockStats();
    var rep = repeatRate(R.a, R.b);
    var D = function (k) { return prev ? delta(cur[k], prev[k]) : { cls: 'flat', txt: '—' }; };
    var discountRate = cur.rev > 0 ? (cur.disc / cur.rev * 100) : 0;

    // explanations
    var marginExplain = cur.margin < 30 ? '⚠️ هامش منخفض — راجع الخصم/التكلفة.' : (cur.margin < 45 ? 'مقبول — حاول توصله 45–60%.' : '✅ هامش صحي.');
    var aovExplain = (prev && prev.aov > 0 && cur.aov < prev.aov * 0.9) ? '⚠️ أقل من الفترة السابقة — فعّل البيع الإضافي/الباقات.' : 'ارفعه بعرض قطعة مكملة لكل فاتورة.';
    var deadExplain = st.deadPct > 20 ? '⚠️ رأس مال واقف — اعمل عرض/باقة لأقدم الأصناف.' : '✅ ضمن الحد المقبول.';
    var repExplain = rep.rate < 20 ? '⚠️ التكرار ضعيف — فعّل كوبون الزيارة الثانية/رسالة واتساب.' : '✅ جيد — حافظ على التواصل.';

    var _tM = (S.mgdProfitCfg && +S.mgdProfitCfg.targetMargin) || 30;
    var _missCost = (S.sales || []).filter(function (s) { return s && +s.qty > 0 && !(+s.cost > 0); }).length;
    var kpis = '<div class="kpi2" style="margin-top:10px">' +
      kpiCard('مجمل الربح', money(cur.gross), _missCost ? ('⚠️ ' + _missCost + ' بيع بدون تكلفة') : 'بعد تكلفة البضاعة', D('gross'), _missCost ? 'var(--warn)' : 'var(--ok)', marginExplain) +
      kpiCard('نسبة الهامش', pct(cur.margin), 'مجمل الربح ÷ صافي المبيعات', D('margin'), cur.margin < _tM ? 'var(--bad)' : 'var(--ok)', 'الهدف القابل للتعديل: ' + _tM + '% (من مركز الربح).') +
      kpiCard('متوسط الفاتورة (AOV)', money(cur.aov), 'صافي المبيعات ÷ عدد الفواتير', D('aov'), 'var(--pri)', aovExplain) +
      kpiCard('قطع/فاتورة (UPT)', ar(cur.upt), 'عدد القطع ÷ عدد الفواتير (هدف 1.6–2.0)', D('upt'), '#9333ea', cur.upt < 1.4 ? '⚠️ اعرض لوك كامل/قطعة مكملة.' : '✅ جيد.') +
      kpiCard('قيمة المخزون', money(st.total), ar(st.count) + ' صنف بمخزون', null, '#2563eb', 'فلوس محبوسة — راقب الدوران.') +
      kpiCard('راكد > 90 يوم', money(st.dead90), pct(st.deadPct) + ' من قيمة المخزون · ' + ar(st.deadCount) + ' صنف', null, st.deadPct > 20 ? 'var(--bad)' : 'var(--warn)', deadExplain) +
      kpiCard('معدل تكرار الشراء', pct(rep.rate), ar(rep.returning) + ' من ' + ar(rep.inRange) + ' عميلة اشترت سابقاً', null, '#0f766e', repExplain) +
      kpiCard('نسبة الخصم', pct(discountRate), 'خصم ' + money(cur.disc) + ' من ' + money(cur.rev), null, discountRate > 10 ? 'var(--bad)' : 'var(--ok)', discountRate > 10 ? '⚠️ الخصم يأكل الهامش — قيّده.' : '✅ ضمن حد آمن.') +
      '</div>';

    // alerts
    var alerts = [];
    if (cur.margin < 30 && cur.netRev > 0) alerts.push(['bad', 'الهامش ' + pct(cur.margin) + ' منخفض — راجع أسعار الشراء/الخصومات.']);
    if (st.deadPct > 20) alerts.push(['bad', 'المخزون الراكد ' + pct(st.deadPct) + ' (' + money(st.dead90) + ') — سيّل أقدم 10 قطع.']);
    if (cur.aov > 0 && prev && prev.aov > 0 && cur.aov < prev.aov * 0.9) alerts.push(['warn', 'متوسط الفاتورة نزل ' + ar(Math.round((1 - cur.aov / prev.aov) * 100)) + '% — فعّل الباقات.']);
    if (rep.inRange >= 5 && rep.rate < 20) alerts.push(['warn', 'تكرار الشراء ' + pct(rep.rate) + ' ضعيف — أرسل عرض "زيارة ثانية" للخاملين.']);
    if (cur.upt > 0 && cur.upt < 1.4) alerts.push(['warn', 'UPT منخفض (' + ar(cur.upt) + ') — درّب على إضافة قطعة مكملة.']);
    if (discountRate > 10) alerts.push(['warn', 'نسبة الخصم ' + pct(discountRate) + ' مرتفعة — كل 1% خصم بيضغط الربح.']);
    if (!alerts.length) alerts.push(['ok', 'المؤشرات الأساسية ضمن النطاق الجيد. استمر على نفس الإيقاع وراقب الراكد أسبوعياً.']);
    var alertsHtml = '<div class="card"><b>🧭 تنبيهات وقرارات</b><div style="margin-top:8px">' + alerts.map(function (a) {
      return '<div class="row" style="margin-top:6px;align-items:flex-start"><span class="' + a[0] + '" style="font-size:13px;line-height:1.6">• ' + esc2(a[1]) + '</span></div>';
    }).join('') + '</div></div>';

    // charts containers
    var charts = '<div class="card"><div class="row" style="margin:0 0 8px"><b>📈 المبيعات مقابل مجمل الربح (آخر 6 أشهر)</b><small class="mut">يفهمك النمو حقيقي ولا شكلي</small></div>' +
      '<div style="height:240px;position:relative"><canvas id="mdxCh1"></canvas></div>' +
      '<div class="mut" style="font-size:11px;margin-top:6px">لو المبيعات طالعة والربح مش ماشي معاها: الخصم/التكلفة بتاكل الهامش.</div></div>' +
      '<div class="card"><div class="row" style="margin:0 0 8px"><b>🧺 أعمار المخزون (قيمة بالتكلفة)</b><small class="mut">فين الفلوس الواقفة</small></div>' +
      '<div style="height:240px;position:relative"><canvas id="mdxCh2"></canvas></div></div>' +
      '<div class="card"><div class="row" style="margin:0 0 8px"><b>🏷️ أفضل التصنيفات (' + esc2(R.label) + ')</b><small class="mut">المبيعات ومجمل الربح</small></div>' +
      '<div style="height:240px;position:relative"><canvas id="mdxCh3"></canvas></div></div>' +
      '<div class="card"><div class="row" style="margin:0 0 8px"><b>📅 المبيعات حسب يوم الأسبوع (' + esc2(R.label) + ')</b><small class="mut">اختار يوم النزول/الإعلان</small></div>' +
      '<div style="height:220px;position:relative"><canvas id="mdxCh4"></canvas></div></div>';

    var header = '<div class="card" style="margin-top:10px;background:linear-gradient(135deg,rgba(37,99,235,.06),rgba(15,118,110,.06))">' +
      '<div class="row" style="justify-content:space-between;align-items:center"><b>📊 مؤشرات الربح السريعة (v2.1.0)</b><span class="mut" style="font-size:12px">' + esc2(R.label) + (R.pa == null ? '' : ' · مقارنة بـ ' + esc2(R.prev)) + '</span></div>' +
      '<div class="mut" style="font-size:12px;margin-top:4px">أرقام تساعدك تاخد قرار: تبيع إزاي، تشتري إيه، وتسيّل الراكد إمتى.</div>' +
      '</div>';

    return '<div id="mdxDash61">' + header + kpis + alertsHtml + charts + '</div>';
  }

  function drawCharts() {
    destroyCharts();
    var R = range();

    // 1) sales vs gross - last 6 months
    var ms = monthSeries();
    mkChart('mdxCh1', {
      type: 'bar',
      data: {
        labels: ms.map(function (x) { return x.label; }),
        datasets: [
          { label: 'المبيعات', data: ms.map(function (x) { return Math.round(x.rev); }), backgroundColor: 'rgba(37,99,235,.55)', borderRadius: 6 },
          { label: 'مجمل الربح', data: ms.map(function (x) { return Math.round(x.gross); }), backgroundColor: 'rgba(16,185,129,.65)', borderRadius: 6 },
          { label: 'المصاريف', data: ms.map(function (x) { return Math.round(x.exp); }), type: 'line', borderColor: '#ef4444', backgroundColor: 'rgba(239,68,68,.08)', tension: .3, fill: false }
        ]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } }, scales: { y: { beginAtZero: true } } }
    });

    // 2) stock age donut
    var st = stockStats();
    var b = st.buckets;
    var _ageSum = (b.d0 || 0) + (b.d31 || 0) + (b.d61 || 0) + (b.d91 || 0) + (b.d180 || 0) + (b.never || 0);
    if (_ageSum <= 0) {
      var _c2 = g('mdxCh2');
      if (_c2 && _c2.parentNode) _c2.parentNode.innerHTML = '<div class="empty" style="padding:40px 10px;text-align:center;color:var(--mut);font-size:12px">📦 لا توجد بيانات مخزون حالياً لعرض أعماره</div>';
    } else mkChart('mdxCh2', {
      type: 'doughnut',
      data: {
        labels: ['0-30 يوم', '31-60', '61-90', '91-180', '+180', 'لم يُبع'],
        datasets: [{ data: [b.d0, b.d31, b.d61, b.d91, b.d180, b.never].map(function (v) { return Math.round(v); }), backgroundColor: ['#10b981', '#34d399', '#f59e0b', '#fb923c', '#ef4444', '#9ca3af'] }]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } } }
    });

    // 3) top categories
    var cats = topCats(R.a, R.b);
    mkChart('mdxCh3', {
      type: 'bar',
      data: {
        labels: cats.map(function (c) { return c.name; }),
        datasets: [
          { label: 'المبيعات', data: cats.map(function (c) { return Math.round(c.rev); }), backgroundColor: 'rgba(37,99,235,.55)', borderRadius: 6 },
          { label: 'مجمل الربح', data: cats.map(function (c) { return Math.round(c.gross); }), backgroundColor: 'rgba(16,185,129,.65)', borderRadius: 6 }
        ]
      },
      options: { responsive: true, maintainAspectRatio: false, indexAxis: 'y', plugins: { legend: { position: 'bottom' } }, scales: { x: { beginAtZero: true } } }
    });

    // 4) weekday
    var wd = weekdayData(R.a, R.b);
    mkChart('mdxCh4', {
      type: 'bar',
      data: { labels: wd.map(function (x) { return x.name; }), datasets: [{ label: 'المبيعات', data: wd.map(function (x) { return Math.round(x.rev); }), backgroundColor: 'rgba(147,51,234,.55)', borderRadius: 6 }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true } } }
    });
  }

  window.dashExtra = function () {
    try {
      var view = g('view');
      if (!view) return;
      // avoid duplicate
      var old = g('mdxDash61');
      if (old) old.remove();
      destroyCharts();
      view.insertAdjacentHTML('beforeend', build());
      // draw after DOM ready
      setTimeout(drawCharts, 0);
    } catch (e) { try { console.error('mdx-dash', e); } catch (_) {} }
  };

  // cleanup when leaving
  var _go = typeof go === 'function' ? go : null;
  // no risky wrap needed; charts are destroyed on next dashExtra

  try {
    window.mdxDash = { metrics: metrics, stockStats: stockStats, repeatRate: repeatRate, range: range, destroyCharts: destroyCharts };
  } catch (e) {}
})();

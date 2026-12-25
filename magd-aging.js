/* ============================================================
   Magd ERP v2.1.0 — magd-aging.js
   تقرير «⏳ أعمار المخزون ورأس المال المحتجز» + تكلفة البضاعة المباعة.
   - يحسب عمر المخزون من آخر بيع لكل صنف (تقديري، بدون دفعات شراء).
   - قيمة المخزون بالتكلفة، توزيع الفئات العمرية، أيام التغطية.
   - إيراد/تكلفة/هامش آخر 6 أشهر + تفصيل شهري.
   - تصدير CSV. قراءة فقط — لا يغيّر أي بيانات.
   ============================================================ */
(function () {
  'use strict';
  if (typeof S === 'undefined' || typeof TL2 === 'undefined') return;

  var DAY = 86400000;

  /* ---------- أدوات ---------- */
  function num(x) { var v = +x; return isFinite(v) ? v : 0; }
  function ar(n) { try { return (Math.round(n * 100) / 100).toLocaleString('en-US'); } catch (e) { return String(n); } }
  function money(n) { try { return fmt(n); } catch (e) { return ar(n) + ' ج'; } }
  function pct(n) { return ar(Math.round(n * 10) / 10) + '%'; }
  function esc2(s) { try { return esc(s); } catch (e) { return String(s == null ? '' : s); } }
  function dstr(t) { if (!t) return '—'; try { return new Date(t).toLocaleDateString('ar-EG', { day: '2-digit', month: 'short', year: 'numeric' }); } catch (e) { return '—'; } }
  function csvOut(rows, name) {
    try {
      var txt = rows.map(function (r) {
        return r.map(function (c) {
          c = String(c == null ? '' : c);
          if (/^[=+\-@\t\r]/.test(c)) c = "'" + c;
          return /[",\n\r]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c;
        }).join(',');
      }).join('\r\n');
      var a = document.createElement('a');
      var u = URL.createObjectURL(new Blob(['\ufeff' + txt], { type: 'text/csv;charset=utf-8' }));
      a.href = u; a.download = name; a.style.display = 'none';
      document.body.appendChild(a); a.click();
      setTimeout(function () { try { URL.revokeObjectURL(u); a.remove(); } catch (e) {} }, 800);
      try { toast('تم تصدير التقرير ✅'); } catch (e) {}
    } catch (e) { try { toast('تعذر التصدير: ' + (e.message || e)); } catch (_) {} }
  }

  /* ---------- التحليل ---------- */
  function analyzeAging() {
    var now = Date.now();
    var prods = (S.products || []).filter(function (p) { return p && typeof p === 'object'; });
    var lastSale = {}, sold90 = {}, sold180 = {};
    var rev180 = 0, cogs180 = 0;
    var months = [];
    for (var i = 5; i >= 0; i--) {
      var d = new Date(now); d.setDate(1); d.setMonth(d.getMonth() - i);
      var start = d.getTime();
      var e = new Date(d.getFullYear(), d.getMonth() + 1, 1);
      months.push({ start: start, end: e.getTime(), label: d.toLocaleDateString('ar-EG', { month: 'short', year: 'numeric' }), rev: 0, cogs: 0, n: 0 });
    }

    (S.sales || []).forEach(function (s) {
      if (!s || s.r) return; // استبعاد المرتجعات
      var t = +s.date || 0;
      if (!t) return;
      var pid = s.pid;
      if (pid) { lastSale[pid] = Math.max(lastSale[pid] || 0, t); }
      var q = num(s.qty), pr = num(s.price), co = num(s.cost);
      if (t >= now - 90 * DAY && pid) sold90[pid] = (sold90[pid] || 0) + q;
      if (t >= now - 180 * DAY) {
        if (pid) sold180[pid] = (sold180[pid] || 0) + q;
        rev180 += pr * q; cogs180 += co * q;
      }
      for (var mi = 0; mi < months.length; mi++) {
        if (t >= months[mi].start && t < months[mi].end) {
          months[mi].rev += pr * q; months[mi].cogs += co * q; months[mi].n++;
          break;
        }
      }
    });

    var bucketDefs = [
      { k: 'd0', label: '0–30 يوم', max: 30, value: 0, count: 0, qty: 0 },
      { k: 'd31', label: '31–60 يوم', max: 60, value: 0, count: 0, qty: 0 },
      { k: 'd61', label: '61–90 يوم', max: 90, value: 0, count: 0, qty: 0 },
      { k: 'd91', label: '91–180 يوم', max: 180, value: 0, count: 0, qty: 0 },
      { k: 'd180', label: 'أكثر من 180 يوم', max: Infinity, value: 0, count: 0, qty: 0 },
      { k: 'never', label: 'لم يُبَع أبداً', max: null, value: 0, count: 0, qty: 0 }
    ];
    var bmap = {}; bucketDefs.forEach(function (b) { bmap[b.k] = b; });

    var rows = [], totalValue = 0, totalQty = 0, saleValue = 0;
    prods.forEach(function (p) {
      var st = num(p.stock);
      if (p.unl || st <= 0) return; // لا رأس مال محتجز
      var cost = num(p.cost), price = num(p.price);
      var val = st * cost;
      totalValue += val; totalQty += st; saleValue += st * price;
      var ls = lastSale[p.id] || 0;
      var ageDays = ls ? Math.floor((now - ls) / DAY) : null;
      var bk = 'never';
      if (ls) {
        if (ageDays <= 30) bk = 'd0';
        else if (ageDays <= 60) bk = 'd31';
        else if (ageDays <= 90) bk = 'd61';
        else if (ageDays <= 180) bk = 'd91';
        else bk = 'd180';
      }
      var b = bmap[bk];
      b.value += val; b.count++; b.qty += st;
      var s90 = sold90[p.id] || 0;
      var dos = s90 > 0 ? Math.round(st * 90 / s90) : null;
      rows.push({
        p: p, stock: st, cost: cost, price: price, value: val,
        ageDays: ageDays, bucket: bk, sold90: s90, daysOfSupply: dos, neverSold: !ls
      });
    });
    rows.sort(function (a, b) { return b.value - a.value; });

    var turns = totalValue > 0 ? (cogs180 * 2) / totalValue : null; // دورات/سنة تقديرية
    var dosTotal = turns && turns > 0 ? Math.round(365 / turns) : null;
    var margin180 = rev180 - cogs180;

    return {
      now: now, buckets: bucketDefs, rows: rows, months: months,
      totalValue: totalValue, totalQty: totalQty, saleValue: saleValue,
      expectedProfit: saleValue - totalValue,
      rev180: rev180, cogs180: cogs180, margin180: margin180,
      marginPct: rev180 > 0 ? (margin180 / rev180 * 100) : 0,
      turns: turns, daysOfSupply: dosTotal, lastSale: lastSale
    };
  }

  /* ---------- CSV ---------- */
  function exportCsv() {
    var A = analyzeAging();
    var rows = [['الصنف', 'التصنيف', 'المخزون', 'التكلفة', 'السعر', 'قيمة التكلفة', 'قيمة البيع', 'آخر بيع', 'أيام بدون بيع', 'الفئة العمرية', 'مبيعات 90 يوم', 'أيام التغطية']];
    A.buckets.forEach(function () {});
    A.rows.forEach(function (r) {
      var b = A.buckets.find(function (x) { return x.k === r.bucket; });
      rows.push([
        r.p.name || '', r.p.cat || '', ar(r.stock), ar(r.cost), ar(r.price),
        ar(Math.round(r.value * 100) / 100), ar(Math.round(r.stock * r.price * 100) / 100),
        r.ageDays == null ? 'لم يُبَع' : dstr(A.lastSale[r.p.id]),
        r.ageDays == null ? '' : ar(r.ageDays),
        b ? b.label : '',
        ar(r.sold90),
        r.daysOfSupply == null ? '∞' : ar(r.daysOfSupply)
      ]);
    });
    rows.push([]);
    rows.push(['الإجمالي', '', ar(A.totalQty), '', '', ar(Math.round(A.totalValue * 100) / 100), ar(Math.round(A.saleValue * 100) / 100)]);
    rows.push(['إيراد 180 يوم', ar(Math.round(A.rev180 * 100) / 100), 'تكلفة 180 يوم', ar(Math.round(A.cogs180 * 100) / 100), 'هامش 180 يوم', ar(Math.round(A.margin180 * 100) / 100), pct(A.marginPct)]);
    csvOut(rows, 'magd-inventory-aging-' + new Date().toISOString().slice(0, 10) + '.csv');
  }

  /* ---------- الشاشة ---------- */
  function body() {
    if (typeof UN !== 'undefined' && !UN) {
      return '<div class="card empty">🔒 تقرير أعمار المخزون للمالك أو المدير فقط<br><br><button class="btn" id="unl">فتح بكلمة السر</button></div>';
    }
    var A = analyzeAging();
    var pctOf = function (v) { return A.totalValue > 0 ? (v / A.totalValue * 100) : 0; };

    var bucketRows = A.buckets.map(function (b) {
      var w = Math.min(100, Math.round(pctOf(b.value)));
      var cls = (b.k === 'never' || b.k === 'd180') ? 'bad' : (b.k === 'd91' ? 'warn' : 'ok');
      return '<div style="margin-top:8px">' +
        '<div class="row" style="justify-content:space-between;font-size:12px"><b>' + b.label + '</b><span class="' + cls + '">' + money(b.value) + ' · ' + ar(b.count) + ' صنف</span></div>' +
        '<div style="height:8px;background:var(--bd);border-radius:5px;margin-top:4px;overflow:hidden"><div style="height:100%;width:' + w + '%;background:' + (cls === 'bad' ? 'var(--bad)' : cls === 'warn' ? 'var(--warn)' : 'var(--ok)') + '"></div></div>' +
        '<div class="mut" style="font-size:11px;margin-top:2px">' + pct(pctOf(b.value)) + ' من رأس المال</div>' +
        '</div>';
    }).join('');

    var topRows = A.rows.slice(0, 12).map(function (r) {
      var age = r.ageDays == null ? '<span class="bad">لم يُبَع</span>' : (r.ageDays > 180 ? '<span class="bad">' + ar(r.ageDays) + ' يوم</span>' : ar(r.ageDays) + ' يوم');
      return '<tr>' +
        '<td>' + esc2(r.p.name || 'منتج') + '<div class="mut" style="font-size:11px">' + esc2(r.p.cat || '') + '</div></td>' +
        '<td>' + ar(r.stock) + '</td>' +
        '<td>' + money(r.cost) + '</td>' +
        '<td><b>' + money(r.value) + '</b></td>' +
        '<td>' + age + '</td>' +
        '<td>' + ar(r.sold90) + '</td>' +
        '<td>' + (r.daysOfSupply == null ? '<span class="bad">∞</span>' : (r.daysOfSupply > 180 ? '<span class="warn">' + ar(r.daysOfSupply) + '</span>' : ar(r.daysOfSupply))) + '</td>' +
        '</tr>';
    }).join('') || '<tr><td colspan="7" class="empty">لا يوجد مخزون برأس مال محتجز</td></tr>';

    var overstock = A.rows.filter(function (r) { return r.daysOfSupply == null || r.daysOfSupply > 180; }).sort(function (a, b) { return b.value - a.value; }).slice(0, 8);
    var overRows = overstock.map(function (r) {
      return '<tr><td>' + esc2(r.p.name || 'منتج') + '</td><td>' + ar(r.stock) + '</td><td>' + money(r.value) + '</td><td>' + (r.daysOfSupply == null ? '<span class="bad">مش بيتباع</span>' : ar(r.daysOfSupply) + ' يوم') + '</td></tr>';
    }).join('');

    var monthRows = A.months.map(function (m) {
      var margin = m.rev - m.cogs;
      var mp = m.rev > 0 ? (margin / m.rev * 100) : 0;
      return '<tr><td>' + esc2(m.label) + '</td><td>' + ar(m.n) + '</td><td>' + money(m.rev) + '</td><td>' + money(m.cogs) + '</td><td class="' + (margin >= 0 ? 'ok' : 'bad') + '">' + money(margin) + '</td><td>' + pct(mp) + '</td></tr>';
    }).join('');

    return '<div class="card">' +
      '<div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px"><b>⏳ أعمار المخزون ورأس المال المحتجز</b><span class="mut" style="font-size:12px">Magd ERP v2.1.0</span></div>' +
      '<div class="mut" style="font-size:12px;margin-top:4px">تقدير عمر المخزون من آخر عملية بيع لكل صنف (لأن النظام لا يسجّل دفعات شراء منفصلة). يساعدك تعرف فلوسك واقفة فين.</div>' +
      '<div class="row" style="gap:14px;margin-top:12px;flex-wrap:wrap">' +
      '<div style="flex:1;min-width:150px"><div class="mut" style="font-size:12px">المخزون بالتكلفة</div><div style="font-size:22px;font-weight:800">' + money(A.totalValue) + '</div></div>' +
      '<div style="flex:1;min-width:150px"><div class="mut" style="font-size:12px">قيمة البيع المتوقعة</div><div style="font-size:22px;font-weight:800" class="ok">' + money(A.saleValue) + '</div></div>' +
      '<div style="flex:1;min-width:150px"><div class="mut" style="font-size:12px">الربح المتوقع</div><div style="font-size:22px;font-weight:800">' + money(A.expectedProfit) + '</div></div>' +
      '</div>' +
      '<div class="row" style="gap:14px;margin-top:10px;flex-wrap:wrap">' +
      '<div style="flex:1;min-width:130px"><div class="mut" style="font-size:12px">دورات المخزون/سنة</div><b>' + (A.turns == null ? '—' : (A.turns < 0.1 ? 'أقل من 0.1' : ar(Math.round(A.turns * 10) / 10))) + '</b></div>' +
      '<div style="flex:1;min-width:130px"><div class="mut" style="font-size:12px">أيام تغطية المخزون</div><b>' + (A.daysOfSupply == null ? '—' : ar(A.daysOfSupply) + ' يوم') + '</b></div>' +
      '<div style="flex:1;min-width:130px"><div class="mut" style="font-size:12px">عدد الأصناف المخزّنة</div><b>' + ar(A.rows.length) + '</b></div>' +
      '</div>' +
      '<div class="full" style="margin-top:12px;flex-wrap:wrap"><button class="btn" id="ageCsv">⬇️ تصدير CSV</button><button class="btn g" id="ageRef">🔄 تحديث</button><button class="btn g" id="ageHealth">🩺 صحة البيانات</button></div>' +
      '</div>' +

      '<div class="card"><b>📊 توزيع رأس المال حسب العمر</b><div class="mut" style="font-size:12px;margin-top:4px">كل ما الفئة أقدم، كل ما الفلوس واقفة أكتر.</div>' + bucketRows + '</div>' +

      '<div class="card"><b>💰 أعلى الأصناف المحتجزة لرأس مال</b>' +
      '<div class="tw" style="margin-top:8px"><table><thead><tr><th>الصنف</th><th>مخزون</th><th>تكلفة</th><th>قيمة</th><th>آخر بيع</th><th>بيع 90 يوم</th><th>تغطية</th></tr></thead><tbody>' + topRows + '</tbody></table></div></div>' +

      (overstock.length ? '<div class="card"><b>🐢 مخزون بطيء (تغطية &gt; 180 يوم)</b><div class="tw" style="margin-top:8px"><table><thead><tr><th>الصنف</th><th>مخزون</th><th>قيمة</th><th>التغطية</th></tr></thead><tbody>' + overRows + '</tbody></table></div>' +
        '<div class="mut" style="font-size:11px;margin-top:6px">💡 اعمل عرض/باقة للأصناف دي أو وقف شراءها مؤقتاً — كل جنيه محتجز فيها مش بيشتغل.</div></div>' : '') +

      '<div class="card"><b>📈 تكلفة البضاعة المباعة والهامش (آخر 6 أشهر)</b>' +
      '<div class="row" style="gap:14px;margin-top:8px;flex-wrap:wrap">' +
      '<div style="flex:1;min-width:130px"><div class="mut" style="font-size:12px">إيراد 180 يوم</div><b>' + money(A.rev180) + '</b></div>' +
      '<div style="flex:1;min-width:130px"><div class="mut" style="font-size:12px">تكلفة البضاعة المباعة</div><b>' + money(A.cogs180) + '</b></div>' +
      '<div style="flex:1;min-width:130px"><div class="mut" style="font-size:12px">إجمالي الهامش</div><b class="' + (A.margin180 >= 0 ? 'ok' : 'bad') + '">' + money(A.margin180) + ' · ' + pct(A.marginPct) + '</b></div>' +
      '</div>' +
      '<div class="tw" style="margin-top:10px"><table><thead><tr><th>الشهر</th><th>فواتير</th><th>إيراد</th><th>تكلفة</th><th>هامش</th><th>نسبة</th></tr></thead><tbody>' + monthRows + '</tbody></table></div></div>' +

      '<div class="card"><b>💡 قرارات مقترحة</b><ol style="font-size:13px;margin:8px 0 0;padding-inline-start:18px">' +
      '<li>ابدأ بالأصناف اللي في فئة «أكثر من 180 يوم» أو «لم يُبَع» — دي فلوس واقفة.</li>' +
      '<li>الأصناف اللي تغطيتها أكتر من 180 يوم: قلّل كمية الشراء القادمة أو اعمل عليها خصم.</li>' +
      '<li>راجع أسعار شراء الأصناف اللي هامشها أقل من 10% — ممكن تكون بتتكسب فيها قليل جداً.</li>' +
      '<li>استخدم «🛒 طلب نواقص» للأصناف سريعة الحركة عشان ما تخسرش بيع.</li>' +
      '</ol></div>';
  }

  /* ---------- تسجيل الأداة ---------- */
  try {
    var has = TL2.some(function (t) { return t && t[0] === 'age'; });
    if (!has) TL2.push(['age', '⏳', 'أعمار المخزون']);
  } catch (e) {}

  try {
    var _tb = toolBody;
    toolBody = function (k) {
      if (k === 'age') {
        try { return body(); }
        catch (e) { return '<div class="card bad">خطأ في تقرير الأعمار: ' + esc2(e && e.message || e) + '</div>'; }
      }
      return _tb.apply(this, arguments);
    };
  } catch (e) {}

  try {
    var _tc = toolCtl;
    toolCtl = function (k) {
      if (k === 'age') {
        try {
          var g = function (id) { return document.getElementById(id); };
          if (g('ageCsv')) g('ageCsv').onclick = exportCsv;
          if (g('ageRef')) g('ageRef').onclick = function () { try { render(); } catch (e) {} };
          if (g('ageHealth')) g('ageHealth').onclick = function () { try { go('tools'); TOOL = 'health'; render(); } catch (e) {} };
        } catch (e) { try { console.error('ageCtl', e); } catch (_) {} }
        return;
      }
      return _tc.apply(this, arguments);
    };
  } catch (e) {}

  try {
    window.mdxAging = { analyze: analyzeAging, body: body, exportCsv: exportCsv };
  } catch (e) {}
})();

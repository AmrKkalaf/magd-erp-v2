/* ============================================================
   Magd ERP v2.2.0 — magd-aging.js
   تقرير «⏳ أعمار المخزون ورأس المال المحتجز»:
   - إصلاح خطأ الصنف الجديد: لو الصنف متباعش يحسب عمره من تاريخ الشراء/الإنشاء
   - بحث + فلتر بالتصنيف والفئة العمرية + رسم Chart.js تفاعلي
   - رابط مباشر لباقات تسييل الراكد داخل «تحليلات v2.1»
   قراءة فقط — لا يغيّر البيانات.
   ============================================================ */
(function () {
  'use strict';
  if (typeof S === 'undefined' || typeof TL2 === 'undefined') return;

  var DAY = 86400000;
  var Q = '';
  var CAT_F = '';
  var B_F = '';
  var CHART = null;

  function num(x) { var v = +x; return isFinite(v) ? v : 0; }
  function ar(n) { try { return (Math.round(num(n) * 100) / 100).toLocaleString('en-US'); } catch (e) { return String(n); } }
  function money(n) { try { return fmt(n); } catch (e) { return ar(n) + ' ج'; } }
  function pct(n) { return ar(Math.round(num(n) * 10) / 10) + '%'; }
  function esc2(s) {
    try { return esc(s); } catch (e) {
      return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
      });
    }
  }
  function dstr(t) { if (!t) return '—'; try { return new Date(t).toLocaleDateString('en-GB'); } catch (e) { return '—'; } }
  function g(id) { return document.getElementById(id); }

  function analyzeAging() {
    var now = Date.now();
    var prods = (S.products || []).filter(function (p) { return p && typeof p === 'object' && !p.unl; });
    var lastSale = {}, sold180 = {}, rev180 = 0, cogs180 = 0;
    var firstPur = {};

    (S.pinv || []).forEach(function (inv) {
      if (!inv) return;
      var t = num(inv.date);
      (inv.items || inv.lines || []).forEach(function (it) {
        if (!it || !it.pid) return;
        if (!firstPur[it.pid] || t < firstPur[it.pid]) firstPur[it.pid] = t;
      });
    });

    (S.sales || []).forEach(function (s) {
      if (!s || !s.pid) return;
      var q = num(s.qty), pr = num(s.price), co = num(s.cost), t = num(s.date);
      if (q > 0) lastSale[s.pid] = Math.max(lastSale[s.pid] || 0, t);
      if (t >= now - 180 * DAY) {
        sold180[s.pid] = (sold180[s.pid] || 0) + q;
        rev180 += q * pr;
        cogs180 += q * co;
      }
    });

    var bucketDefs = [
      { k: 'new', label: 'جديد (< 30 يوم)', color: '#06b6d4', value: 0, count: 0 },
      { k: 'd0', label: '0-30 يوم', color: '#10b981', value: 0, count: 0 },
      { k: 'd31', label: '31-60 يوم', color: '#34d399', value: 0, count: 0 },
      { k: 'd61', label: '61-90 يوم', color: '#f59e0b', value: 0, count: 0 },
      { k: 'd91', label: '91-180 يوم', color: '#fb923c', value: 0, count: 0 },
      { k: 'd180', label: '+180 يوم', color: '#ef4444', value: 0, count: 0 },
      { k: 'never', label: 'لم يُبع (قديم)', color: '#9ca3af', value: 0, count: 0 }
    ];
    var bmap = {};
    bucketDefs.forEach(function (b) { bmap[b.k] = b; });

    var cats = {};
    var rows = [], totalValue = 0, deadValue = 0;

    prods.forEach(function (p) {
      var stock = Math.max(0, num(p.stock));
      var val = stock * num(p.cost);
      if (p.cat) cats[p.cat] = 1;
      totalValue += val;

      var ls = lastSale[p.id] || 0;
      var entryDate = num(firstPur[p.id] || p.created || 0);
      var k, ageDays = null;

      if (ls > 0) {
        ageDays = Math.max(0, Math.floor((now - ls) / DAY));
        k = ageDays <= 30 ? 'd0' : (ageDays <= 60 ? 'd31' : (ageDays <= 90 ? 'd61' : (ageDays <= 180 ? 'd91' : 'd180')));
      } else if (entryDate > 0 && (now - entryDate) <= 30 * DAY) {
        // Fix v2.2.0: newly arrived/purchased item is NOT stagnant stock!
        ageDays = Math.max(0, Math.floor((now - entryDate) / DAY));
        k = 'new';
      } else {
        k = 'never';
      }

      if (stock > 0) {
        bmap[k].value += val;
        bmap[k].count++;
        if (k === 'd91' || k === 'd180' || k === 'never') deadValue += val;
      }

      var s180 = Math.max(0, sold180[p.id] || 0);
      var daily = s180 / 180;
      var dos = daily > 0 ? Math.round(stock / daily) : null;
      rows.push({ id: p.id, name: p.name || p.id, cat: p.cat || '', stock: stock, cost: num(p.cost), value: val, lastSale: ls, entryDate: entryDate, ageDays: ageDays, bucket: k, sold180: s180, daysOfSupply: dos });
    });

    rows.sort(function (a, b) { return b.value - a.value; });
    var turns = totalValue > 0 ? ((cogs180 * 2) / totalValue) : null;
    var dosAll = cogs180 > 0 ? Math.round(totalValue / (cogs180 / 180)) : null;

    return {
      buckets: bucketDefs, bmap: bmap, rows: rows, cats: Object.keys(cats).sort(),
      totalValue: totalValue, deadValue: deadValue, rev180: rev180, cogs180: cogs180,
      turns: turns, daysOfSupply: dosAll
    };
  }

  function drawChart(A) {
    if (CHART) { try { CHART.destroy(); } catch (e) {} CHART = null; }
    var el = g('ageChBar');
    if (!el || typeof Chart === 'undefined') return;
    CHART = new Chart(el, {
      type: 'bar',
      data: {
        labels: A.buckets.map(function (b) { return b.label; }),
        datasets: [{ label: 'رأس المال المحتجز', data: A.buckets.map(function (b) { return Math.round(b.value); }), backgroundColor: A.buckets.map(function (b) { return b.color; }), borderRadius: 6 }]
      },
      options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { beginAtZero: true } } }
    });
  }

  function exportCsv(A) {
    var rows = [['الصنف', 'التصنيف', 'المخزون', 'التكلفة', 'القيمة', 'الفئة العمرية', 'آخر بيع', 'أيام التغطية']];
    A.rows.forEach(function (r) {
      var b = A.bmap[r.bucket];
      rows.push([r.name, r.cat, r.stock, r.cost, Math.round(r.value), b ? b.label : r.bucket, dstr(r.lastSale), r.daysOfSupply == null ? '—' : r.daysOfSupply]);
    });
    if (window.MDX && window.MDX.downloadCsv) window.MDX.downloadCsv(rows, 'magd-stock-aging-' + new Date().toISOString().slice(0, 10) + '.csv');
  }

  function body() {
    if (typeof UN !== 'undefined' && !UN) {
      return '<div class="card empty">🔒 تقرير أعمار المخزون للمالك/المدير فقط<br><br><button class="btn" id="unl">فتح بكلمة السر</button></div>';
    }
    var A = analyzeAging();
    var qn = Q.trim().toLowerCase();
    var filtered = A.rows.filter(function (r) {
      if (r.stock <= 0) return false;
      if (CAT_F && r.cat !== CAT_F) return false;
      if (B_F && r.bucket !== B_F) return false;
      if (qn && r.name.toLowerCase().indexOf(qn) < 0 && r.cat.toLowerCase().indexOf(qn) < 0) return false;
      return true;
    });

    var h = '<div class="card" style="background:linear-gradient(135deg,rgba(15,118,110,.10),rgba(37,99,235,.06));border:1px solid rgba(15,118,110,.16)">' +
      '<div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px">' +
      '<div><b style="font-size:18px">⏳ أعمار المخزون ورأس المال المحتجز</b><div class="mut" style="font-size:11.5px">الأصناف الجديدة (&lt;30 يوم من تاريخ الشراء) تُفصل تلقائياً عن المخزون الراكد.</div></div>' +
      '<span class="mut" style="font-size:11px">Magd ERP v2.2.0</span></div>' +
      '<div class="grid" style="margin-top:10px">' +
      '<div class="stat"><small>قيمة المخزون بالتكلفة</small><b>' + money(A.totalValue) + '</b></div>' +
      '<div class="stat"><small>رأس مال راكد (+90 يوم)</small><b class="' + (A.deadValue > 0 ? 'bad' : 'ok') + '">' + money(A.deadValue) + '</b><div class="mut" style="font-size:10.5px">' + pct(A.totalValue > 0 ? (A.deadValue / A.totalValue) * 100 : 0) + ' من المخزون</div></div>' +
      '<div class="stat"><small>دورات المخزون/سنة</small><b>' + (A.turns == null ? '—' : A.turns.toFixed(2)) + '</b></div>' +
      '<div class="stat"><small>متوسط أيام التغطية</small><b>' + (A.daysOfSupply == null ? '—' : ar(A.daysOfSupply) + ' يوم') + '</b></div>' +
      '</div></div>';

    h += '<div class="card"><b>📊 توزيع رأس المال حسب العمر</b><div style="height:230px;margin-top:8px"><canvas id="ageChBar"></canvas></div></div>';

    h += '<div class="card"><div class="row" style="gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:8px">' +
      '<input id="ageQ" type="search" placeholder="🔍 ابحث باسم الصنف..." value="' + esc2(Q) + '" style="flex:1;min-width:140px">' +
      '<select id="ageCat" style="max-width:140px"><option value="">كل التصنيفات</option>' +
      A.cats.map(function (c) { return '<option value="' + esc2(c) + '" ' + (CAT_F === c ? 'selected' : '') + '>' + esc2(c) + '</option>'; }).join('') +
      '</select>' +
      '<select id="ageB" style="max-width:150px"><option value="">كل الأعمار</option>' +
      A.buckets.map(function (b) { return '<option value="' + b.k + '" ' + (B_F === b.k ? 'selected' : '') + '>' + esc2(b.label) + ' (' + b.count + ')</option>'; }).join('') +
      '</select>' +
      '<button class="btn g sm" id="ageCsv">⬇️ CSV</button>' +
      '<button class="btn g sm" id="ageGoBundle">🎁 باقات تسييل</button></div>' +
      (filtered.length ? '<div class="tw"><table><thead><tr><th>الصنف</th><th>الفئة</th><th>المخزون</th><th>القيمة</th><th>آخر بيع</th><th>التغطية</th></tr></thead><tbody>' +
        filtered.slice(0, 40).map(function (r) {
          var b = A.bmap[r.bucket];
          var cls = (r.bucket === 'd180' || r.bucket === 'never') ? 'bad' : (r.bucket === 'd91' ? 'warn' : (r.bucket === 'new' ? 'ok' : ''));
          return '<tr><td><b>' + esc2(r.name) + '</b><div class="mut" style="font-size:10px">' + esc2(r.cat || '—') + '</div></td><td class="' + cls + '"><b>' + esc2(b ? b.label : '') + '</b></td><td>' + ar(r.stock) + '</td><td><b>' + money(r.value) + '</b></td><td>' + (r.lastSale ? dstr(r.lastSale) : (r.bucket === 'new' ? 'جديد (' + r.ageDays + ' ي)' : '—')) + '</td><td>' + (r.daysOfSupply == null ? '—' : ar(r.daysOfSupply) + ' ي') + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '<div class="mut">لا توجد أصناف مطابقة للفلاتر.</div>') + '</div>';

    setTimeout(function () { drawChart(A); }, 20);
    return h;
  }

  function ctl() {
    if (g('unl')) g('unl').onclick = function () { try { askPw('unlock'); } catch (e) {} };
    var qi = g('ageQ'); if (qi) qi.onchange = function () { Q = qi.value; try { render(); } catch (e) {} };
    var cf = g('ageCat'); if (cf) cf.onchange = function () { CAT_F = cf.value; try { render(); } catch (e) {} };
    var bf = g('ageB'); if (bf) bf.onchange = function () { B_F = bf.value; try { render(); } catch (e) {} };
    var csv = g('ageCsv'); if (csv) csv.onclick = function () { exportCsv(analyzeAging()); };
    var gb = g('ageGoBundle'); if (gb) gb.onclick = function () { try { TOOL = 'analytics21'; render(); } catch (e) {} };
  }

  try { if (!TL2.some(function (t) { return t && t[0] === 'age'; })) TL2.push(['age', '⏳', 'أعمار المخزون']); } catch (e) {}
  try {
    var _tb = toolBody;
    toolBody = function (k) { if (k === 'age') { try { return body(); } catch (e) { return '<div class="card bad">خطأ: ' + esc2(e && e.message || e) + '</div>'; } } return _tb.apply(this, arguments); };
  } catch (e) {}
  try {
    var _tc = toolCtl;
    toolCtl = function (k) { if (k === 'age') { try { ctl(); } catch (e) {} return; } return _tc.apply(this, arguments); };
  } catch (e) {}
})();

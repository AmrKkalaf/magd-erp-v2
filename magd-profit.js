/* ============================================================
   Magd ERP v2.2.0 — magd-profit.js
   مركز الربح والقرارات المتكامل:
   - فلاتر فترة (7 / 30 / 90 / الكل) + بحث + CSV + طباعة
   - فصل المصروفات الثابتة عن المتغيرة لنقطة تعادل دقيقة
   - جسر الربح (Profit Bridge) + مقارنة المحل مقابل الدفع الإلكتروني
   - محاكي الخصم + محاكي رفع السعر (Price Uplift Simulator)
   - رسوم Chart.js تفاعلية + هدف هامش قابل للتعديل
   قراءة فقط لبيانات الأعمال (تحفظ فقط إعدادات الهدف في S.mgdProfitCfg).
   ============================================================ */
(function () {
  'use strict';
  if (typeof S === 'undefined' || typeof TL2 === 'undefined') return;

  var DAY = 86400000;
  var RANGE = 30; // 7 | 30 | 90 | 0
  var Q = '';
  var CHARTS = [];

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
  function getCfg() {
    S.mgdProfitCfg = S.mgdProfitCfg || {};
    return Object.assign({ targetMargin: 30, fixedMonthly: 0 }, S.mgdProfitCfg);
  }
  function saveCfg(patch) {
    S.mgdProfitCfg = Object.assign(getCfg(), patch || {});
    try { if (typeof save === 'function') save(); } catch (e) {}
  }

  function isFixedExpense(e) {
    if (e && e.fixed === true) return true;
    var txt = String((e && (e.d || e.note || e.cat)) || '');
    return /إيجار|ايجار|مرتب|رواتب|كهرباء|مياه|إنترنت|انترنت|نت|غاز|حارس|نظافة|أمن|امن|ضريب|اشتراك/.test(txt);
  }

  function _pfBounds() {
    if (typeof window !== 'undefined' && window.mdxTime && typeof window.mdxTime.bounds === 'function') {
      var mt = window.mdxTime.bounds('profit');
      RANGE = mt.isAll ? 0 : mt.days;
      return { a: mt.a, b: mt.b, days: mt.days };
    }
    var now = Date.now(), a = RANGE === 0 ? 0 : (now - RANGE * DAY);
    return { a: a, b: now + 1, days: RANGE === 0 ? 90 : Math.max(1, RANGE) };
  }
  function calcMetrics() {
    var now = Date.now(), _r = _pfBounds(), a = _r.a, b = _r.b;
    var sales = (S.sales || []).filter(function (s) { return s && n(s.date) >= a && n(s.date) < b; });
    var grossSales = 0, returnsAmt = 0, disc = 0, cogs = 0, qty = 0, ids = {};
    var catProfit = {};

    sales.forEach(function (s) {
      var q = n(s.qty), pr = n(s.price), co = n(s.cost), d = n(s.disc) + n(s.discount);
      if (s.r || q < 0) {
        returnsAmt += Math.abs(q * pr);
        cogs -= Math.abs(q) * co;
      } else {
        grossSales += q * pr;
        cogs += q * co;
        disc += d;
        qty += q;
        ids[s.iv || s.id] = 1;
        var cat = s.cat || ((S.products || []).find(function (p) { return p && p.id === s.pid; }) || {}).cat || 'أخرى';
        catProfit[cat] = (catProfit[cat] || 0) + (q * (pr - co) - d);
      }
    });

    var netRev = grossSales - returnsAmt - disc;
    var shopGross = netRev - cogs;
    var margin = netRev > 0 ? (shopGross / netRev) * 100 : 0;

    var pts = (S.pt || []).filter(function (x) { return x && x.type !== 'trin' && x.type !== 'tout' && n(x.date) >= a && n(x.date) < b; });
    var epNet = pts.reduce(function (acc, x) { return acc + n(x.fee) - n(x.cost); }, 0);

    var exps = (S.expenses || []).filter(function (x) { return x && n(x.date) >= a && n(x.date) < b; });
    var fixedExp = 0, varExp = 0;
    exps.forEach(function (x) {
      if (isFixedExpense(x)) fixedExp += n(x.amt);
      else varExp += n(x.amt);
    });
    var totalExp = fixedExp + varExp;
    var netProfit = shopGross + epNet - totalExp;
    var invN = Object.keys(ids).length;

    // Last 30 days baseline for break-even stability
    var a30 = now - 30 * DAY;
    var rev30 = 0, cogs30 = 0, ids30 = {};
    (S.sales || []).filter(function (s) { return s && n(s.date) >= a30 && n(s.date) < b; }).forEach(function (s) {
      var q3 = n(s.qty), d3 = n(s.disc) + n(s.discount);
      if (s.r || q3 < 0) {
        rev30 -= Math.abs(q3) * n(s.price);
        cogs30 -= Math.abs(q3) * n(s.cost);
      } else {
        rev30 += q3 * n(s.price) - d3;
        cogs30 += q3 * n(s.cost);
        ids30[s.iv || s.id] = 1;
      }
    });
    var gross30 = rev30 - cogs30;
    var margin30 = rev30 > 0 ? (gross30 / rev30) * 100 : 0;
    var invN30 = Object.keys(ids30).length;

    return {
      grossSales: r2(grossSales), returnsAmt: r2(returnsAmt), disc: r2(disc), netRev: r2(netRev),
      cogs: r2(cogs), shopGross: r2(shopGross), margin: r2(margin), epNet: r2(epNet),
      fixedExp: r2(fixedExp), varExp: r2(varExp), exp: r2(totalExp), net: r2(netProfit),
      qty: qty, invN: invN, aov: invN ? r2(netRev / invN) : 0, upt: invN ? r2(qty / invN) : 0,
      rev30: r2(rev30), cogs30: r2(cogs30), gross30: r2(gross30), margin30: r2(margin30),
      aov30: invN30 ? r2(rev30 / invN30) : 0, catProfit: catProfit
    };
  }

  function productMarginRows() {
    var map = {}, _r = _pfBounds(), a = _r.a, b = _r.b;
    var daysDiv = _r.days;
    (S.products || []).forEach(function (p) {
      if (!p) return;
      map[p.id] = { id: p.id, name: p.name || 'منتج', cat: p.cat || '', cost: n(p.cost), price: n(p.price), stock: n(p.stock), sold: 0, rev: 0, gross: 0 };
    });
    (S.sales || []).filter(function (s) { return s && n(s.date) >= a && n(s.date) < b; }).forEach(function (s) {
      var pid = s.pid; if (!pid) return;
      if (!map[pid]) map[pid] = { id: pid, name: s.name || pid, cat: s.cat || '', cost: n(s.cost), price: n(s.price), stock: 0, sold: 0, rev: 0, gross: 0 };
      var q = n(s.qty), pr = n(s.price), co = n(s.cost), d = n(s.disc) + n(s.discount);
      if (s.r || q < 0) {
        var aq = Math.abs(q);
        map[pid].sold -= aq; map[pid].rev -= aq * pr; map[pid].gross -= aq * (pr - co);
      } else {
        map[pid].sold += q; map[pid].rev += q * pr - d; map[pid].gross += q * (pr - co) - d;
      }
    });
    var qn = Q.trim().toLowerCase();
    return Object.keys(map).map(function (k) {
      var r = map[k];
      r.margin = r.price > 0 ? ((r.price - r.cost) / r.price) * 100 : 0;
      r.cover = r.sold > 0 ? (r.stock / (r.sold / daysDiv)) : (r.stock > 0 ? Infinity : 0);
      return r;
    }).filter(function (r) {
      return !qn || r.name.toLowerCase().indexOf(qn) >= 0 || r.cat.toLowerCase().indexOf(qn) >= 0;
    });
  }

  function stat(label, value, cls) {
    return '<div class="stat"><small>' + esc2(label) + '</small><b class="' + (cls || '') + '">' + value + '</b></div>';
  }

  function bridgeHtml(M) {
    var items = [
      ['إجمالي المبيعات', M.grossSales, ''],
      ['(−) المرتجعات', -M.returnsAmt, M.returnsAmt > 0 ? 'bad' : 'mut'],
      ['(−) الخصومات', -M.disc, M.disc > 0 ? 'warn' : 'mut'],
      ['(−) تكلفة البضاعة', -M.cogs, ''],
      ['(+) صافي الدفع الإلكتروني', M.epNet, M.epNet >= 0 ? 'ok' : 'bad'],
      ['(−) مصروفات ثابتة', -M.fixedExp, ''],
      ['(−) مصروفات متغيرة', -M.varExp, ''],
      ['(=) صافي الربح النهائي', M.net, M.net >= 0 ? 'ok' : 'bad']
    ];
    return '<div class="card"><b>🌉 جسر الربح (Profit Bridge)</b>' +
      '<div class="tw" style="margin-top:8px"><table><tbody>' +
      items.map(function (it, idx) {
        var bold = idx === items.length - 1;
        return '<tr style="' + (bold ? 'border-top:2px solid var(--bd);background:var(--bg)' : '') + '"><td>' + (bold ? '<b>' : '') + esc2(it[0]) + (bold ? '</b>' : '') + '</td><td style="text-align:left" class="' + it[2] + '">' + (bold ? '<b style="font-size:15px">' : '<b>') + money(it[1]) + '</b></td></tr>';
      }).join('') + '</tbody></table></div></div>';
  }

  function breakEvenHtml(M, cfg) {
    var fixed = n(cfg.fixedMonthly) > 0 ? n(cfg.fixedMonthly) : (M.fixedExp > 0 ? M.fixedExp : M.exp);
    var srcTxt = n(cfg.fixedMonthly) > 0 ? 'مصروف ثابت يدوي' : (M.fixedExp > 0 ? 'مصروفات ثابتة مكتشفة تلقائياً' : 'إجمالي المصروفات (لم تُرصد ثابتة)');
    var marginRate = M.rev30 > 0 ? (M.gross30 / M.rev30) : (M.netRev > 0 ? M.shopGross / M.netRev : 0);
    var be = marginRate > 0 ? fixed / marginRate : null;
    var gap = be != null ? (be - M.rev30) : null;
    var avg = M.aov30 || M.aov || 0;
    var invNeed = (be != null && avg > 0) ? Math.ceil(be / avg) : null;
    return '<div class="card"><b>🧮 نقطة التعادل الحقيقية (فصل الثابت عن المتغير)</b>' +
      '<div class="mut" style="font-size:11.5px;margin-top:3px">المصدر: ' + esc2(srcTxt) + ' · مصروف ثابت: <b>' + money(fixed) + '</b> · متغير: <b>' + money(M.varExp) + '</b></div>' +
      '<div class="grid" style="margin-top:8px">' +
      stat('نقطة التعادل الشهرية', be == null ? '—' : money(be), 'ok') +
      stat('هامش آخر 30 يوم', pct(marginRate * 100), marginRate * 100 < n(cfg.targetMargin) ? 'warn' : 'ok') +
      stat('فواتير مطلوبة', invNeed == null ? '—' : ar(invNeed) + ' فاتورة', '') +
      '</div>' +
      (gap == null ? '' : '<div style="margin-top:6px;font-size:12.5px">' +
        (gap <= 0 ? '<span class="ok">✅ مبيعات 30 يوم تغطي التعادل بفائض ' + money(Math.abs(gap)) + '.</span>' :
          '<span class="bad">⚠️ تحتاج ' + money(gap) + ' مبيعات إضافية للوصول للتعادل.</span>') + '</div>') + '</div>';
  }

  function discountAndPriceSims(M) {
    var avg = M.aov30 || M.aov || 250;
    var costRate = M.rev30 > 0 ? Math.min(1, Math.max(0, M.cogs30 / M.rev30)) : 0.55;
    var marginRate = 1 - costRate;
    var baseProfit = avg * marginRate;

    var discRows = [0, 0.05, 0.10, 0.15, 0.20, 0.30].map(function (disc) {
      var nm = (1 - disc - costRate) / (1 - disc);
      var pp = avg * (1 - disc) - avg * costRate;
      var need = (baseProfit > 0 && pp > 0) ? ((baseProfit / pp) - 1) * 100 : null;
      return '<tr><td>' + pct(disc * 100) + '</td><td>' + money(avg * (1 - disc)) + '</td><td class="' + (nm < 0.15 ? 'bad' : nm < 0.3 ? 'warn' : 'ok') + '">' + pct(nm * 100) + '</td><td>' + money(pp) + '</td><td>' + (need == null ? '—' : '+' + pct(need) + ' مبيعات') + '</td></tr>';
    }).join('');

    var upRows = [0.03, 0.05, 0.10, 0.15].map(function (up) {
      var newRev = avg * (1 + up);
      var profitNoDrop = newRev - avg * costRate;
      var profit5Drop = (newRev - avg * costRate) * 0.95;
      var profit10Drop = (newRev - avg * costRate) * 0.90;
      return '<tr><td class="ok"><b>+' + pct(up * 100) + '</b></td><td>' + money(newRev) + '</td><td class="ok">' + money(profitNoDrop) + '</td><td class="' + (profit5Drop >= baseProfit ? 'ok' : 'bad') + '">' + money(profit5Drop) + '</td><td class="' + (profit10Drop >= baseProfit ? 'ok' : 'bad') + '">' + money(profit10Drop) + '</td></tr>';
    }).join('');

    return '<div class="card"><b>🏷️ محاكاة الخصم vs رفع السعر</b>' +
      '<div class="mut" style="font-size:11.5px;margin:4px 0 8px">متوسط فاتورة ' + money(avg) + ' · نسبة تكلفة <b>' + pct(costRate * 100) + '</b>.</div>' +
      '<div class="tw"><table><thead><tr><th>خصم</th><th>فاتورة بعد الخصم</th><th>الهامش الجديد</th><th>ربح/فاتورة</th><th>زيادة بيع مطلوبة للتعويض</th></tr></thead><tbody>' + discRows + '</tbody></table></div>' +
      '<div style="margin-top:12px"><b style="font-size:13px">📈 لو رفعت السعر (تأثير تراجع الكمية 0% / 5% / 10%)</b>' +
      '<div class="tw" style="margin-top:6px"><table><thead><tr><th>رفع السعر</th><th>فاتورة جديدة</th><th>لو الكمية ثابتة</th><th>لو نزلت 5%</th><th>لو نزلت 10%</th></tr></thead><tbody>' + upRows + '</tbody></table></div></div></div>';
  }

  function destroyCharts() {
    CHARTS.forEach(function (c) { try { c.destroy(); } catch (e) {} });
    CHARTS = [];
  }

  function drawCharts(M) {
    destroyCharts();
    if (typeof Chart === 'undefined') return;
    var c1 = g('pfChCat');
    if (c1) {
      var cats = Object.keys(M.catProfit).map(function (k) { return [k, r2(M.catProfit[k])]; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 8);
      if (cats.length) {
        CHARTS.push(new Chart(c1, {
          type: 'bar',
          data: { labels: cats.map(function (x) { return x[0]; }), datasets: [{ label: 'الربح', data: cats.map(function (x) { return x[1]; }), backgroundColor: '#0f766e', borderRadius: 6 }] },
          options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true } } }
        }));
      }
    }
    var c2 = g('pfChMix');
    if (c2 && (Math.max(0, M.shopGross) + Math.max(0, M.epNet)) > 0) {
      CHARTS.push(new Chart(c2, {
        type: 'doughnut',
        data: { labels: ['مجمل ربح المحل', 'صافي الدفع الإلكتروني'], datasets: [{ data: [Math.max(0, M.shopGross), Math.max(0, M.epNet)], backgroundColor: ['#0f766e', '#2563eb'] }] },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } } }
      }));
    }
  }

  function body() {
    if (typeof UN !== 'undefined' && !UN) {
      return '<div class="card empty">🔒 مركز الربح للمالك/المدير فقط<br><br><button class="btn" id="unl">فتح بكلمة السر</button></div>';
    }
    var cfg = getCfg();
    var M = calcMetrics();
    var rows = productMarginRows();
    var top = rows.filter(function (r) { return r.gross > 0; }).sort(function (a, b) { return b.gross - a.gross; }).slice(0, 10);
    var weak = rows.filter(function (r) { return r.sold > 0 && r.margin < n(cfg.targetMargin); }).sort(function (a, b) { return a.margin - b.margin; }).slice(0, 10);

    var h = '<div class="card" style="background:linear-gradient(135deg,rgba(15,118,110,.10),rgba(37,99,235,.06));border:1px solid rgba(15,118,110,.16)">' +
      '<div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px">' +
      '<div><b style="font-size:18px">💹 مركز الربح والقرارات</b><div class="mut" style="font-size:11.5px">جسر الربح · تعادل حقيقي · محاكي خصم ورفع سعر · رسوم تفاعلية.</div></div>' +
      '<span class="mut" style="font-size:11px">Magd ERP v2.2.0</span></div>' +
      '<div style="margin-top:10px">' +
      ((typeof window !== 'undefined' && window.mdxTime) ? window.mdxTime.barHtml('profit', { compact: true }) : '') +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;align-items:center">' +
      ((typeof window !== 'undefined' && window.mdxTime) ? '' : [7, 30, 90, 0].map(function (v) { return '<button class="btn ' + (RANGE === v ? '' : 'g') + ' sm" id="pfR' + v + '">' + (v === 0 ? 'الكل' : 'آخر ' + v + ' يوم') + '</button>'; }).join('')) +
      '<input id="pfQ" type="search" placeholder="🔍 ابحث باسم الصنف..." value="' + esc2(Q) + '" style="flex:1;min-width:140px">' +
      '<button class="btn g sm" id="pfCsv">⬇️ CSV</button>' +
      '<button class="btn g sm" id="pfPrint">🖨️ طباعة</button></div></div></div>';

    h += '<div class="grid">' +
      stat('صافي المبيعات', money(M.netRev), '') +
      stat('مجمل ربح المحل', money(M.shopGross), M.shopGross >= 0 ? 'ok' : 'bad') +
      stat('نسبة الهامش', pct(M.margin), M.margin < n(cfg.targetMargin) ? 'warn' : 'ok') +
      stat('صافي الدفع الإلكتروني', money(M.epNet), M.epNet >= 0 ? 'ok' : 'bad') +
      stat('صافي الربح النهائي', money(M.net), M.net >= 0 ? 'ok' : 'bad') +
      '</div>';

    h += '<div class="card"><div class="row" style="gap:12px;flex-wrap:wrap">' +
      '<div style="flex:1;min-width:240px"><b>📊 الربح حسب التصنيف</b><div style="height:200px;margin-top:6px"><canvas id="pfChCat"></canvas></div></div>' +
      '<div style="flex:1;min-width:240px"><b>⚖️ المحل مقابل الدفع الإلكتروني</b><div style="height:200px;margin-top:6px"><canvas id="pfChMix"></canvas></div></div>' +
      '</div></div>';

    h += bridgeHtml(M);
    h += breakEvenHtml(M, cfg);
    h += discountAndPriceSims(M);

    h += '<div class="card"><b>⚙️ إعدادات مركز الربح</b><div class="row" style="gap:8px;flex-wrap:wrap;margin-top:8px;align-items:end">' +
      '<label style="font-size:12px">هدف الهامش %<input id="pfTgt" type="number" min="1" max="90" value="' + esc2(cfg.targetMargin) + '" style="width:80px;margin-right:4px"></label>' +
      '<label style="font-size:12px">مصروف ثابت شهري يدوي (0 = تلقائي)<input id="pfFix" type="number" min="0" value="' + esc2(cfg.fixedMonthly) + '" style="width:120px;margin-right:4px"></label>' +
      '<button class="btn sm" id="pfSave">حفظ</button></div></div>';

    h += '<div class="card"><b>🏆 أعلى الأصناف ربحاً</b>' +
      (top.length ? '<div class="tw" style="margin-top:6px"><table><thead><tr><th>الصنف</th><th>مباع</th><th>مبيعات</th><th>الربح</th><th>الهامش</th></tr></thead><tbody>' +
        top.map(function (r) { return '<tr><td><b>' + esc2(r.name) + '</b></td><td>' + ar(r.sold) + '</td><td>' + money(r.rev) + '</td><td class="ok"><b>' + money(r.gross) + '</b></td><td>' + pct(r.margin) + '</td></tr>'; }).join('') +
        '</tbody></table></div>' : '<div class="mut">لا توجد مبيعات كافية.</div>') + '</div>';

    h += '<div class="card" style="border-right:4px solid #f59e0b"><b>⚠️ أصناف هامشها أقل من الهدف (' + pct(cfg.targetMargin) + ')</b>' +
      (weak.length ? '<div class="tw" style="margin-top:6px"><table><thead><tr><th>الصنف</th><th>تكلفة</th><th>سعر</th><th>الهامش</th></tr></thead><tbody>' +
        weak.map(function (r) { return '<tr><td><b>' + esc2(r.name) + '</b></td><td>' + money(r.cost) + '</td><td>' + money(r.price) + '</td><td class="bad"><b>' + pct(r.margin) + '</b></td></tr>'; }).join('') +
        '</tbody></table></div>' : '<div class="ok" style="font-size:12px;margin-top:6px">كل الأصناف المباعة فوق هدف الهامش ✅</div>') + '</div>';

    h += '<div class="card"><b>🗓️ خطة 30 يوم لزيادة الربح</b>' +
      '<ol style="font-size:12.5px;line-height:1.8;margin:8px 0 0;padding-inline-start:18px">' +
      '<li><b>أسبوع 1 — ضبط الأرقام:</b> راجع الأصناف بدون تكلفة، وأصلح أي صنف هامشه أقل من ' + pct(cfg.targetMargin) + '.</li>' +
      '<li><b>أسبوع 2 — رفع السلة:</b> اعمل باقات من أعلى الثنائيات في <b>تحليلات v2.1 → سلة الشراء</b>.</li>' +
      '<li><b>أسبوع 3 — تسييل الراكد:</b> اربط صنفاً مطلوباً بصنف راكد بدل حرق الأسعار.</li>' +
      '<li><b>أسبوع 4 — مراجعة القرارات:</b> راجع نتائج قراراتك في <b>سجل القرارات المغلق</b> وكرّر اللي نجح فقط.</li>' +
      '</ol><div class="full" style="margin-top:10px;display:flex;gap:6px;flex-wrap:wrap">' +
      '<button class="btn g sm" id="pfGoFlow">💰 السيولة</button>' +
      '<button class="btn g sm" id="pfGoAn">🧠 تحليلات v2.1</button></div></div>';

    setTimeout(function () { drawCharts(M); }, 20);
    return h;
  }

  function exportCsv() {
    var rows = productMarginRows();
    var out = [['الصنف', 'التصنيف', 'التكلفة', 'سعر البيع', 'المخزون', 'مباع', 'المبيعات', 'الربح', 'الهامش%']];
    rows.forEach(function (r) { out.push([r.name, r.cat, r2(r.cost), r2(r.price), r.stock, r.sold, r2(r.rev), r2(r.gross), r2(r.margin)]); });
    if (window.MDX && window.MDX.downloadCsv) window.MDX.downloadCsv(out, 'magd-profit-center.csv');
  }

  function ctl() {
    if (g('unl')) g('unl').onclick = function () { try { askPw('unlock'); } catch (e) {} };
    [7, 30, 90, 0].forEach(function (v) { var b = g('pfR' + v); if (b) b.onclick = function () { RANGE = v; try { render(); } catch (e) {} }; });
    var qi = g('pfQ'); if (qi) qi.onchange = function () { Q = qi.value; try { render(); } catch (e) {} };
    var csv = g('pfCsv'); if (csv) csv.onclick = exportCsv;
    var pr = g('pfPrint'); if (pr) pr.onclick = function () { try { window.print(); } catch (e) {} };
    var sv = g('pfSave'); if (sv) sv.onclick = function () {
      saveCfg({
        targetMargin: Math.max(1, Math.min(95, n((g('pfTgt') || {}).value) || 30)),
        fixedMonthly: Math.max(0, n((g('pfFix') || {}).value) || 0)
      });
      try { if (typeof toast === 'function') toast('تم حفظ إعدادات مركز الربح ✅'); } catch (e) {}
      try { render(); } catch (e) {}
    };
    var gf = g('pfGoFlow'); if (gf) gf.onclick = function () { try { TOOL = 'flow'; render(); } catch (e) {} };
    var ga = g('pfGoAn'); if (ga) ga.onclick = function () { try { TOOL = 'analytics21'; render(); } catch (e) {} };
  }

  try { if (!TL2.some(function (t) { return t && t[0] === 'profit'; })) TL2.push(['profit', '💹', 'مركز الربح']); } catch (e) {}
  try {
    var _tb = toolBody;
    toolBody = function (k) { if (k === 'profit') { try { return body(); } catch (e) { return '<div class="card bad">خطأ: ' + esc2(e && e.message || e) + '</div>'; } } return _tb.apply(this, arguments); };
  } catch (e) {}
  try {
    var _tc = toolCtl;
    toolCtl = function (k) { if (k === 'profit') { try { ctl(); } catch (e) {} return; } return _tc.apply(this, arguments); };
  } catch (e) {}
})();

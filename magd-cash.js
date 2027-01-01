/* ============================================================
   Magd ERP v2.2.0 — magd-cash.js
   رادار السيولة والتدفق النقدي:
   - الرصيد الحقيقي المتاح الآن (الدرج + المحافظ) + أيام البقاء (Runway)
   - حد أمان أدنى للسيولة (Cash Buffer) قابل للتعديل
   - توقع سيولة للأمام 30 يوم (+7 / +14 / +21 / +30) + اختبار صدمة (Stress Test)
   - رسم Chart.js تفاعلي لآخر 8 أسابيع (داخل / خارج / صافي)
   - توقّع نفاد المخزون + زر تجهيز قائمة شراء واتساب للمورد
   قراءة فقط لبيانات الأعمال.
   ============================================================ */
(function () {
  'use strict';
  if (typeof S === 'undefined' || typeof TL2 === 'undefined') return;

  var DAY = 86400000;
  var RANGE = 30;
  var CHART = null;

  function n(x) { var v = +x; return isFinite(v) ? v : 0; }
  function r2(x) { return Math.round(n(x) * 100) / 100; }
  function ar(x) { try { return (Math.round(n(x) * 100) / 100).toLocaleString('en-US'); } catch (e) { return String(Math.round(n(x))); } }
  function money(x) { try { return fmt(x); } catch (e) { return ar(x) + ' ج'; } }
  function esc2(s) {
    try { return esc(s); } catch (e) {
      return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
      });
    }
  }
  function g(id) { return document.getElementById(id); }
  function sum(arr, fn) { var t = 0; (arr || []).forEach(function (x) { t += n(fn(x)); }); return t; }
  function inRange(x, a, b) { var t = n(x && x.date); return t >= a && t < b; }
  function getCfg() {
    S.mgdCashCfg = S.mgdCashCfg || {};
    return Object.assign({ minBuffer: 5000 }, S.mgdCashCfg);
  }
  function saveCfg(patch) {
    S.mgdCashCfg = Object.assign(getCfg(), patch || {});
    try { if (typeof save === 'function') save(); } catch (e) {}
  }

  function flowFor(a, b) {
    var cashSales = sum((S.sales || []).filter(function (s) { return s && inRange(s, a, b) && !s.credit && n(s.qty) > 0; }), function (s) { return n(s.qty) * n(s.price) - n(s.disc); });
    var returnsOut = sum((S.sales || []).filter(function (s) { return s && inRange(s, a, b) && (s.r || n(s.qty) < 0); }), function (s) { return Math.abs(n(s.qty) * n(s.price)); });
    var custPay = sum((S.pay || []).filter(function (x) { return x && inRange(x, a, b); }), function (x) { return n(x.amt); });
    var epFee = sum((S.pt || []).filter(function (x) { return x && inRange(x, a, b) && x.type !== 'trin' && x.type !== 'tout'; }), function (x) { return n(x.fee) - n(x.cost); });
    var exp = sum((S.expenses || []).filter(function (x) { return x && inRange(x, a, b); }), function (x) { return n(x.amt); });
    var supPay = sum((S.sl || []).filter(function (x) { return x && inRange(x, a, b) && n(x.amt) < 0; }), function (x) { return Math.abs(n(x.amt)); });
    var cdrIn = sum((S.cdr || []).filter(function (x) { return x && inRange(x, a, b) && x.type === 'in'; }), function (x) { return n(x.amt); });
    var cdrOut = sum((S.cdr || []).filter(function (x) { return x && inRange(x, a, b) && x.type === 'out'; }), function (x) { return n(x.amt); });
    var cashIn = cashSales + custPay + Math.max(0, epFee) + cdrIn;
    var cashOut = exp + supPay + returnsOut + Math.max(0, -epFee) + cdrOut;
    return { cashSales: cashSales, custPay: custPay, epFee: epFee, cdrIn: cdrIn, exp: exp, supPay: supPay, returnsOut: returnsOut, cdrOut: cdrOut, cashIn: cashIn, cashOut: cashOut, net: cashIn - cashOut };
  }

  function cashOnHand() {
    var walBal = 0, usedLiveWal = false;
    try {
      var _wf = (typeof walf === 'function') ? walf : ((typeof window !== 'undefined' && typeof window.walf === 'function') ? window.walf : null);
      var _pv = (typeof PV !== 'undefined' && Array.isArray(PV)) ? PV : ((typeof window !== 'undefined' && Array.isArray(window.PV)) ? window.PV : null);
      if (_wf && _pv && _pv.length) {
        walBal = sum(_pv, function (v) { return n(_wf(v)); });
        usedLiveWal = true;
      }
    } catch (e) {}
    if (!usedLiveWal && Array.isArray(S.wallets) && S.wallets.length) {
      walBal = sum(S.wallets, function (w) { return n(w && (w.bal != null ? w.bal : w.balance)); });
    }
    var cdr = 0, usedLiveCash = false;
    try {
      var _cb = (typeof cashBal === 'function') ? cashBal : ((typeof window !== 'undefined' && typeof window.cashBal === 'function') ? window.cashBal : null);
      if (_cb) { cdr = n(_cb()); usedLiveCash = true; }
    } catch (e) {}
    if (!usedLiveCash) {
      (S.cdr || []).forEach(function (x) { if (x) cdr += (x.type === 'in' ? n(x.amt) : (x.type === 'out' ? -n(x.amt) : 0)); });
      cdr = Math.max(0, cdr);
    }
    return { wallets: r2(walBal), drawer: r2(cdr), total: r2(walBal + cdr) };
  }

  function weeks(count) {
    var now = Date.now(), out = [];
    for (var i = count - 1; i >= 0; i--) {
      var b = now - i * 7 * DAY, a = b - 7 * DAY;
      var d = new Date(a);
      out.push({ label: d.getDate() + '/' + (d.getMonth() + 1), p: flowFor(a, b) });
    }
    return out;
  }

  function stockoutRisk() {
    var now = Date.now(), a30 = now - 30 * DAY, sold = {};
    (S.sales || []).forEach(function (s) {
      if (s && s.pid && n(s.qty) > 0 && n(s.date) >= a30) sold[s.pid] = (sold[s.pid] || 0) + n(s.qty);
    });
    var out = [];
    (S.products || []).forEach(function (p) {
      if (!p || p.unl) return;
      var s30 = sold[p.id] || 0;
      if (s30 <= 0) return;
      var daily = s30 / 30, stock = Math.max(0, n(p.stock)), cover = stock / daily;
      if (cover <= 14) out.push({ id: p.id, name: p.name || p.id, stock: stock, daily: r2(daily), cover: r2(cover), needQty: Math.max(1, Math.ceil(daily * 14 - stock)), estCost: r2(Math.max(1, Math.ceil(daily * 14 - stock)) * n(p.cost)) });
    });
    return out.sort(function (a, b) { return a.cover - b.cover; }).slice(0, 12);
  }

  function calcSnapshot() {
    var now = Date.now();
    var _cr = (typeof window !== 'undefined' && window.mdxTime) ? window.mdxTime.bounds('cash') : { a: now - RANGE * DAY, b: now + 1 };
    var p = flowFor(_cr.a, _cr.b);
    var p30 = flowFor(now - 30 * DAY, now + 1);
    var coh = cashOnHand();
    var recv = sum(S.customers || [], function (c) { try { return Math.max(0, typeof debt === 'function' ? n(debt(c.id)) : n(c.bal)); } catch (e) { return Math.max(0, n(c.bal)); } });
    var ap = sum(S.sp || [], function (sp) { return Math.max(0, sum((S.sl || []).filter(function (x) { return x && x.sid === sp.id; }), function (x) { return n(x.amt); })); });
    var dailyBurn = p30.exp / 30;
    var runway = dailyBurn > 0 ? (coh.total / dailyBurn) : (coh.total > 0 ? 999 : 0);

    // 30-day forward forecast (+7, +14, +21, +30)
    var dailyIn = (p30.cashSales + Math.max(0, p30.epFee)) / 30;
    var dailyOut = (p30.exp) / 30;
    var forecast = [7, 14, 21, 30].map(function (days) {
      var projIn = dailyIn * days + recv * (days / 60);
      var projOut = dailyOut * days + ap * (days / 30);
      return { days: days, projIn: r2(projIn), projOut: r2(projOut), projEnd: r2(coh.total + projIn - projOut) };
    });
    // Stress test: sales drop 30% + no debt collected for 14 days
    var stress14 = r2(coh.total + (dailyIn * 0.7 * 14) - (dailyOut * 14 + ap * 0.5));
    var stress30 = r2(coh.total + (dailyIn * 0.7 * 30) - (dailyOut * 30 + ap));

    return { p: p, p30: p30, coh: coh, recv: r2(recv), ap: r2(ap), runway: runway, forecast: forecast, stress14: stress14, stress30: stress30 };
  }

  function drawChart(wList) {
    if (CHART) { try { CHART.destroy(); } catch (e) {} CHART = null; }
    var el = g('flCh8w');
    if (!el || typeof Chart === 'undefined') return;
    CHART = new Chart(el, {
      type: 'bar',
      data: {
        labels: wList.map(function (w) { return w.label; }),
        datasets: [
          { label: 'داخل', data: wList.map(function (w) { return Math.round(w.p.cashIn); }), backgroundColor: 'rgba(16,185,129,.7)', borderRadius: 5 },
          { label: 'خارج', data: wList.map(function (w) { return Math.round(w.p.cashOut); }), backgroundColor: 'rgba(239,68,68,.65)', borderRadius: 5 },
          { type: 'line', label: 'الصافي', data: wList.map(function (w) { return Math.round(w.p.net); }), borderColor: '#2563eb', backgroundColor: '#2563eb', tension: 0.3 }
        ]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } }, scales: { y: { beginAtZero: true } } }
    });
  }

  function body() {
    if (typeof UN !== 'undefined' && !UN) {
      return '<div class="card empty">🔒 تقرير السيولة للمالك/المدير فقط<br><br><button class="btn" id="unl">فتح بكلمة السر</button></div>';
    }
    var cfg = getCfg();
    var S0 = calcSnapshot();
    var wList = weeks(8);
    var stocks = stockoutRisk();
    var lowBuf = S0.coh.total < n(cfg.minBuffer);

    var h = '<div class="card" style="background:linear-gradient(135deg,rgba(15,118,110,.10),rgba(37,99,235,.06));border:1px solid rgba(15,118,110,.16)">' +
      '<div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px">' +
      '<div><b style="font-size:18px">💰 رادار السيولة والتدفق النقدي</b><div class="mut" style="font-size:11.5px">الرصيد الفعلي الآن · أيام البقاء · توقع 30 يوم · اختبار صدمة.</div></div>' +
      '<span class="mut" style="font-size:11px">Magd ERP v2.2.0</span></div>' +
      '<div style="margin-top:10px">' +
      ((typeof window !== 'undefined' && window.mdxTime) ? window.mdxTime.barHtml('cash', { compact: true }) : '') +
      '<div class="full" style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap">' +
      ((typeof window !== 'undefined' && window.mdxTime) ? '' : [7, 30, 90].map(function (v) { return '<button class="btn ' + (RANGE === v ? '' : 'g') + ' sm" id="flR' + v + '">آخر ' + v + ' يوم</button>'; }).join('')) +
      '<button class="btn g sm" id="flowCsv">⬇️ CSV</button>' +
      '<button class="btn g sm" id="flowProfit">💹 مركز الربح</button>' +
      '<button class="btn g sm" id="flowAge">⏳ أعمار المخزون</button></div></div></div>';

    h += '<div class="grid">' +
      '<div class="stat"><small>السيولة المتاحة الآن</small><b class="' + (lowBuf ? 'bad' : 'ok') + '">' + money(S0.coh.total) + '</b><div class="mut" style="font-size:10.5px">محافظ ' + money(S0.coh.wallets) + ' · درج ' + money(S0.coh.drawer) + '</div></div>' +
      '<div class="stat"><small>أيام البقاء (Runway)</small><b class="' + (S0.runway < 14 ? 'bad' : (S0.runway < 30 ? 'warn' : 'ok')) + '">' + (S0.runway >= 999 ? '∞' : Math.round(S0.runway) + ' يوم') + '</b><div class="mut" style="font-size:10.5px">الحد الأدنى الآمن: ' + money(cfg.minBuffer) + '</div></div>' +
      '<div class="stat"><small>صافي تدفق (' + RANGE + ' ي)</small><b class="' + (S0.p.net >= 0 ? 'ok' : 'bad') + '">' + money(S0.p.net) + '</b><div class="mut" style="font-size:10.5px">داخل ' + money(S0.p.cashIn) + ' · خارج ' + money(S0.p.cashOut) + '</div></div>' +
      '<div class="stat"><small>لنا / علينا</small><b>' + money(S0.recv) + '</b><div class="mut" style="font-size:10.5px">مستحق موردين: ' + money(S0.ap) + '</div></div>' +
      '</div>';

    if (lowBuf) {
      h += '<div class="card" style="border-right:4px solid #ef4444;background:rgba(239,68,68,.06)"><b>⚠️ السيولة أقل من الحد الأدنى الآمن (' + money(cfg.minBuffer) + ')</b> — أجّل أي مشتريات غير عاجلة وركّز على التحصيل.</div>';
    }

    h += '<div class="card"><b>📈 التدفق الأسبوعي التفاعلي (آخر 8 أسابيع)</b><div style="height:230px;margin-top:8px"><canvas id="flCh8w"></canvas></div></div>';

    h += '<div class="card" style="border-right:4px solid #2563eb"><b>🔮 توقّع السيولة للأمام (30 يوم) + اختبار صدمة</b>' +
      '<div class="tw" style="margin-top:8px"><table><thead><tr><th>الفترة</th><th>متوقع دخوله</th><th>متوقع خروجه</th><th>الرصيد المتوقع</th></tr></thead><tbody>' +
      S0.forecast.map(function (f) {
        return '<tr><td><b>بعد ' + f.days + ' يوم</b></td><td class="ok">' + money(f.projIn) + '</td><td class="bad">' + money(f.projOut) + '</td><td class="' + (f.projEnd < n(cfg.minBuffer) ? 'bad' : 'ok') + '"><b>' + money(f.projEnd) + '</b></td></tr>';
      }).join('') + '</tbody></table></div>' +
      '<div style="margin-top:10px;padding:8px 10px;border-radius:8px;background:var(--bg);font-size:12px">' +
      '<b>🧪 اختبار صدمة (مبيعات −30% بدون تحصيل آجل):</b> بعد 14 يوم: <b class="' + (S0.stress14 < 0 ? 'bad' : 'ok') + '">' + money(S0.stress14) + '</b> · بعد 30 يوم: <b class="' + (S0.stress30 < 0 ? 'bad' : 'ok') + '">' + money(S0.stress30) + '</b></div></div>';

    h += '<div class="card"><div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px"><b>🚀 توقّع نفاد المخزون (خلال 14 يوم)</b>' +
      (stocks.length ? '<button class="btn sm" id="flOrderWa">📲 قائمة شراء واتساب</button>' : '') + '</div>' +
      (stocks.length ? '<div class="tw" style="margin-top:8px"><table><thead><tr><th>الصنف</th><th>المخزون</th><th>بيع/يوم</th><th>ينفد خلال</th><th>اطلب</th><th>تكلفة تقريبية</th></tr></thead><tbody>' +
        stocks.map(function (r) {
          return '<tr><td><b>' + esc2(r.name) + '</b></td><td>' + r.stock + '</td><td>' + r.daily + '</td><td class="' + (r.cover <= 7 ? 'bad' : 'warn') + '"><b>' + (r.cover <= 0 ? 'نفد ⚠️' : '~' + Math.round(r.cover) + ' يوم') + '</b></td><td>' + r.needQty + '</td><td>' + money(r.estCost) + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '<div class="mut" style="margin-top:6px">لا توجد أصناف مهددة بالنفاد خلال 14 يوم ✅</div>') + '</div>';

    h += '<div class="card"><b>⚙️ إعدادات حد الأمان النقدي</b><div class="row" style="gap:8px;align-items:end;flex-wrap:wrap;margin-top:6px">' +
      '<label style="font-size:12px">الحد الأدنى الآمن للسيولة<input id="flMinBuf" type="number" min="0" value="' + esc2(cfg.minBuffer) + '" style="width:120px;margin-right:6px"></label>' +
      '<button class="btn g sm" id="flSaveCfg">حفظ</button></div></div>';

    setTimeout(function () { drawChart(wList); }, 20);
    return h;
  }

  function exportCsv() {
    var rows = [['الفترة', 'داخل', 'خارج', 'الصافي']];
    weeks(8).forEach(function (w) { rows.push([w.label, Math.round(w.p.cashIn), Math.round(w.p.cashOut), Math.round(w.p.net)]); });
    if (window.MDX && window.MDX.downloadCsv) window.MDX.downloadCsv(rows, 'magd-cashflow.csv');
  }

  function ctl() {
    if (g('unl')) g('unl').onclick = function () { try { askPw('unlock'); } catch (e) {} };
    [7, 30, 90].forEach(function (v) { var b = g('flR' + v); if (b) b.onclick = function () { RANGE = v; try { render(); } catch (e) {} }; });
    var csv = g('flowCsv'); if (csv) csv.onclick = exportCsv;
    var p = g('flowProfit'); if (p) p.onclick = function () { try { go('tools'); TOOL = 'profit'; render(); } catch (e) {} };
    var a = g('flowAge'); if (a) a.onclick = function () { try { go('tools'); TOOL = 'age'; render(); } catch (e) {} };
    var sv = g('flSaveCfg'); if (sv) sv.onclick = function () {
      saveCfg({ minBuffer: Math.max(0, n((g('flMinBuf') || {}).value)) });
      try { if (typeof toast === 'function') toast('تم حفظ حد الأمان ✅'); } catch (e) {}
      try { render(); } catch (e) {}
    };
    var wa = g('flOrderWa'); if (wa) wa.onclick = function () {
      var list = stockoutRisk();
      var txt = '🛒 طلب شراء نواقص عاجلة — ' + (S.shop || 'Magd ERP') + '\n' +
        list.map(function (r, i) { return (i + 1) + ') ' + r.name + ' — الكمية: ' + r.needQty; }).join('\n');
      window.open('https://wa.me/?text=' + encodeURIComponent(txt), '_blank', 'noopener');
    };
  }

  try { if (!TL2.some(function (t) { return t && t[0] === 'flow'; })) TL2.push(['flow', '💰', 'السيولة']); } catch (e) {}
  try {
    var _tb = toolBody;
    toolBody = function (k) { if (k === 'flow') { try { return body(); } catch (e) { return '<div class="card bad">خطأ: ' + esc2(e && e.message || e) + '</div>'; } } return _tb.apply(this, arguments); };
  } catch (e) {}
  try {
    var _tc = toolCtl;
    toolCtl = function (k) { if (k === 'flow') { try { ctl(); } catch (e) {} return; } return _tc.apply(this, arguments); };
  } catch (e) {}
})();

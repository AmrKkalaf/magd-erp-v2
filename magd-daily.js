/* ============================================================
   Magd ERP v2.2.0 — magd-daily.js
   1) ⏱️ مراجعة آخر اليوم في 60 ثانية (5 كروت + زر واتساب واحد للمالك)
   2) 🏆 ترتيب الفروع جنباً إلى جنب (Branch Leaderboard)
   3) 🎯 أهداف وعمولة الكاشير/الموظفين (مرتبطة بالمبيعات والمرتجعات)
   قراءة فقط لبيانات الأعمال (يحفظ فقط إعدادات الأهداف/العمولة في S.mgdDailyCfg).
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
  function getCfg() {
    S.mgdDailyCfg = S.mgdDailyCfg || {};
    return Object.assign({ empTarget: 10000, commPct: 2, retPenalty: 1 }, S.mgdDailyCfg);
  }
  function saveCfg(patch) {
    S.mgdDailyCfg = Object.assign(getCfg(), patch || {});
    try { if (typeof save === 'function') save(); } catch (e) {}
  }

  function calcDaily() {
    var d0 = new Date(); d0.setHours(0, 0, 0, 0);
    var t0 = d0.getTime();
    var sr = window.MDX && window.MDX.shiftSummary ? window.MDX.shiftSummary() : null;
    var salesToday = (S.sales || []).filter(function (s) { return s && n(s.date) >= t0; });
    var cashToday = 0, creditToday = 0, gpToday = 0;
    salesToday.forEach(function (s) {
      var q = n(s.qty), p = n(s.price), c = n(s.cost);
      if (s.credit) creditToday += q * p; else cashToday += q * p;
      gpToday += q * (p - c);
    });
    var epNet = (S.pt || []).filter(function (x) { return x && n(x.date) >= t0; }).reduce(function (a, x) { return a + n(x.fee) - n(x.cost); }, 0);
    var expToday = (S.expenses || []).filter(function (x) { return x && n(x.date) >= t0; }).reduce(function (a, x) { return a + n(x.amt); }, 0);
    var expectedDrawer = sr ? sr.expectedCash : (cashToday + epNet - expToday);
    var netToday = gpToday + epNet - expToday;

    // Aging alerts (overdue > 7d) + AP + urgent low stock
    var aging = window.mdxAnalytics ? window.mdxAnalytics.calcArApAging(S) : null;
    var overdue = aging ? (aging.ar.d8_30 + aging.ar.d31_60 + aging.ar.d60p + aging.ep.d8_30 + aging.ep.d31_60 + aging.ep.d60p) : 0;
    var apDue = aging ? aging.apTotal : 0;
    var lowStock = (S.products || []).filter(function (p) { return p && !p.unl && n(p.stock) <= n(p.min == null ? 3 : p.min); });

    // Branch leaderboard (last 30 days)
    var a30 = Date.now() - 30 * DAY;
    var brMap = {};
    (S.br || []).forEach(function (b) { if (b && b.id) brMap[b.id] = { id: b.id, name: b.name || b.id, rev: 0, profit: 0, invN: 0, retN: 0, disc: 0, belowCost: 0 }; });
    (S.sales || []).filter(function (s) { return s && n(s.date) >= a30; }).forEach(function (s) {
      var bid = s.br || 'main';
      if (!brMap[bid]) brMap[bid] = { id: bid, name: bid === 'main' ? 'الفرع الرئيسي' : bid, rev: 0, profit: 0, invN: 0, retN: 0, disc: 0, belowCost: 0 };
      var o = brMap[bid], q = n(s.qty), pr = n(s.price), co = n(s.cost), d = n(s.disc) + n(s.discount);
      if (s.r || q < 0) { o.retN++; o.rev -= Math.abs(q * pr); }
      else {
        o.invN++; o.rev += q * pr - d; o.profit += q * (pr - co) - d; o.disc += d;
        if (co > 0 && pr > 0 && pr < co) o.belowCost++;
      }
    });
    var branches = Object.keys(brMap).map(function (k) {
      var o = brMap[k];
      o.margin = o.rev > 0 ? (o.profit / o.rev) * 100 : 0;
      o.retRate = o.invN > 0 ? (o.retN / o.invN) * 100 : 0;
      return o;
    }).sort(function (a, b) { return b.profit - a.profit || b.rev - a.rev; });

    // Cashier targets & commissions (last 30 days)
    var cfg = getCfg();
    var cMap = {};
    (S.sales || []).filter(function (s) { return s && n(s.date) >= a30; }).forEach(function (s) {
      var u = String(s.u || s.by || s.user || 'المالك/الافتراضي').trim() || 'المالك/الافتراضي';
      if (!cMap[u]) cMap[u] = { user: u, rev: 0, retAmt: 0, invN: 0, retN: 0 };
      var o = cMap[u], q = n(s.qty), pr = n(s.price), d = n(s.disc) + n(s.discount);
      if (s.r || q < 0) { o.retN++; o.retAmt += Math.abs(q * pr); }
      else { o.invN++; o.rev += q * pr - d; }
    });
    var cashiers = Object.keys(cMap).map(function (k) {
      var o = cMap[k];
      o.netRev = Math.max(0, o.rev - o.retAmt);
      o.progress = n(cfg.empTarget) > 0 ? (o.netRev / n(cfg.empTarget)) * 100 : 0;
      var rawComm = o.netRev * (n(cfg.commPct) / 100);
      var penalty = o.retAmt * (n(cfg.retPenalty) / 100);
      o.commission = Math.max(0, r2(rawComm - penalty));
      return o;
    }).sort(function (a, b) { return b.netRev - a.netRev; });

    return {
      day: d0.toISOString().slice(0, 10), expectedDrawer: r2(expectedDrawer), netToday: r2(netToday),
      cashToday: r2(cashToday), creditToday: r2(creditToday), expToday: r2(expToday), epNet: r2(epNet),
      invToday: salesToday.length, overdue: r2(overdue), apDue: r2(apDue), lowStock: lowStock,
      branches: branches, cashiers: cashiers, cfg: cfg
    };
  }

  function buildWaMsg(D) {
    return [
      '⏱️ مراجعة 60 ثانية — ' + (S.shop || 'Magd ERP') + ' (' + D.day + ')',
      '1) المتوقع بالدرج: ' + money(D.expectedDrawer) + ' (' + D.invToday + ' عملية)',
      '2) صافي ربح اليوم: ' + money(D.netToday) + ' (مصروف: ' + money(D.expToday) + ')',
      '3) ديون متأخرة >7 ي: ' + money(D.overdue),
      '4) مستحق للموردين: ' + money(D.apDue),
      '5) نواقص عاجلة: ' + D.lowStock.length + ' صنف' + (D.lowStock.length ? (' (' + D.lowStock.slice(0, 3).map(function (p) { return p.name; }).join('، ') + ')') : ' ✅')
    ].join('\n');
  }

  function body() {
    var D = calcDaily();
    var msg = buildWaMsg(D);
    var ph = String(S.ownerPhone || '').replace(/\D/g, '').replace(/^0/, '20');
    var wa = 'https://wa.me/' + (ph.length >= 11 ? ph : '') + '?text=' + encodeURIComponent(msg);

    var h = '<div class="card" style="background:linear-gradient(135deg,rgba(15,118,110,.12),rgba(37,99,235,.06));border:1px solid rgba(15,118,110,.18)">' +
      '<div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">' +
      '<div><b style="font-size:18px">⏱️ مراجعة آخر اليوم في 60 ثانية</b><div class="mut" style="font-size:11.5px">5 أرقام تحكي لك حال المحل كله النهارده + ترتيب الفروع وعمولة الكاشير.</div></div>' +
      '<a class="btn sm" href="' + wa + '" target="_blank" rel="noopener" style="text-decoration:none">📲 إرسال ملخص واتساب</a></div></div>';

    h += '<div class="grid">' +
      '<div class="stat"><small>1) المتوقع بالدرج</small><b class="ok">' + money(D.expectedDrawer) + '</b><div class="mut" style="font-size:10.5px">' + D.invToday + ' فاتورة اليوم</div></div>' +
      '<div class="stat"><small>2) صافي ربح اليوم</small><b class="' + (D.netToday >= 0 ? 'ok' : 'bad') + '">' + money(D.netToday) + '</b><div class="mut" style="font-size:10.5px">دفع إلكتروني ' + money(D.epNet) + '</div></div>' +
      '<div class="stat"><small>3) ديون متأخرة (+7 ي)</small><b class="' + (D.overdue > 0 ? 'warn' : 'ok') + '">' + money(D.overdue) + '</b><div class="mut" style="font-size:10.5px">عملاء + دفع إلكتروني</div></div>' +
      '<div class="stat"><small>4) مستحق للموردين</small><b>' + money(D.apDue) + '</b><div class="mut" style="font-size:10.5px">إجمالي AP</div></div>' +
      '<div class="stat"><small>5) نواقص عاجلة</small><b class="' + (D.lowStock.length ? 'bad' : 'ok') + '">' + D.lowStock.length + ' صنف</b><div class="mut" style="font-size:10.5px">' + (D.lowStock.slice(0, 2).map(function (p) { return esc2(p.name); }).join('، ') || 'كله متوفر ✅') + '</div></div>' +
      '</div>';

    h += '<div class="card"><b>🏆 ترتيب الفروع (آخر 30 يوم)</b>' +
      (D.branches.length ? '<div class="tw" style="margin-top:8px"><table><thead><tr><th>الفرع</th><th>المبيعات</th><th>الربح</th><th>الهامش</th><th>المرتجعات</th><th>تحت التكلفة</th></tr></thead><tbody>' +
        D.branches.map(function (b) {
          return '<tr><td><b>' + esc2(b.name) + '</b></td><td>' + money(b.rev) + '</td><td class="' + (b.profit >= 0 ? 'ok' : 'bad') + '"><b>' + money(b.profit) + '</b></td><td>' + pct(b.margin) + '</td><td>' + b.retN + ' (' + pct(b.retRate) + ')</td><td class="' + (b.belowCost ? 'bad' : 'ok') + '">' + b.belowCost + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '<div class="mut">لا توجد مبيعات في آخر 30 يوم.</div>') + '</div>';

    h += '<div class="card"><b>🎯 أهداف وعمولة الكاشير/الموظفين (آخر 30 يوم)</b>' +
      '<div class="row" style="gap:8px;flex-wrap:wrap;margin:8px 0;align-items:end">' +
      '<label style="font-size:11.5px">هدف الموظف<input id="dlTgt" type="number" min="0" value="' + esc2(D.cfg.empTarget) + '" style="width:100px;margin-right:4px"></label>' +
      '<label style="font-size:11.5px">عمولة %<input id="dlCom" type="number" step="0.5" min="0" max="50" value="' + esc2(D.cfg.commPct) + '" style="width:70px;margin-right:4px"></label>' +
      '<label style="font-size:11.5px">خصم مرتجع %<input id="dlPen" type="number" step="0.5" min="0" max="50" value="' + esc2(D.cfg.retPenalty) + '" style="width:70px;margin-right:4px"></label>' +
      '<button class="btn g sm" id="dlSave">حفظ</button></div>' +
      (D.cashiers.length ? '<div class="tw"><table><thead><tr><th>الموظف</th><th>صافي المبيعات</th><th>نسبة الهدف</th><th>المرتجعات</th><th>العمولة المستحقة</th></tr></thead><tbody>' +
        D.cashiers.map(function (c) {
          return '<tr><td><b>' + esc2(c.user) + '</b></td><td>' + money(c.netRev) + '</td><td class="' + (c.progress >= 100 ? 'ok' : (c.progress >= 60 ? 'warn' : '')) + '"><b>' + pct(c.progress) + '</b></td><td>' + money(c.retAmt) + '</td><td class="ok"><b>' + money(c.commission) + '</b></td></tr>';
        }).join('') + '</tbody></table></div>' : '<div class="mut">لا توجد بيانات مبيعات موظفين في آخر 30 يوم.</div>') + '</div>';

    return h;
  }

  function ctl() {
    var sv = g('dlSave');
    if (sv) sv.onclick = function () {
      saveCfg({
        empTarget: Math.max(0, n((g('dlTgt') || {}).value)),
        commPct: Math.max(0, Math.min(50, n((g('dlCom') || {}).value))),
        retPenalty: Math.max(0, Math.min(50, n((g('dlPen') || {}).value)))
      });
      try { if (typeof toast === 'function') toast('تم حفظ أهداف وعمولات الكاشير ✅'); } catch (e) {}
      try { render(); } catch (e) {}
    };
  }

  try { if (!TL2.some(function (t) { return t && t[0] === 'daily60'; })) TL2.push(['daily60', '⏱️', 'مراجعة 60 ثانية']); } catch (e) {}
  try {
    var _tb = toolBody;
    toolBody = function (k) { if (k === 'daily60') { try { return body(); } catch (e) { return '<div class="card bad">خطأ: ' + esc2(e && e.message || e) + '</div>'; } } return _tb.apply(this, arguments); };
  } catch (e) {}
  try {
    var _tc = toolCtl;
    toolCtl = function (k) { if (k === 'daily60') { try { ctl(); } catch (e) {} return; } return _tc.apply(this, arguments); };
  } catch (e) {}

  window.mdxDaily = { calcDaily: calcDaily };
})();

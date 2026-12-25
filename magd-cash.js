/* ============================================================
   Magd ERP v2.0.0 — magd-cash.js
   مجموعة: تقرير السيولة والتدفق النقدي + توقّع نفاد المخزون.
   قراءة فقط — لا يغيّر البيانات ولا صيغة التخزين.
   ============================================================ */
(function () {
  'use strict';
  if (typeof S === 'undefined' || typeof TL2 === 'undefined') return;

  var DAY = 86400000;
  var RANGE = 30;
  function n(x) { var v = +x; return isFinite(v) ? v : 0; }
  function ar(x) { try { return (Math.round(n(x) * 100) / 100).toLocaleString('ar-EG'); } catch (e) { return String(Math.round(n(x))); } }
  function money(x) { try { return fmt(x); } catch (e) { return ar(x) + ' ج'; } }
  function pct(x) { return ar(Math.round(n(x) * 10) / 10) + '%'; }
  function esc2(s) { try { return esc(s); } catch (e) { return String(s == null ? '' : s); } }
  function g(id) { return document.getElementById(id); }
  function sum(arr, fn) { var t = 0; (arr || []).forEach(function (x) { t += fn(x); }); return t; }
  function inRange(x, a, b) { var d = n(x && x.date); return d >= a && d < b; }

  /* نفس منطق دفتر الدرج/تقرير Z داخل التطبيق، لكن على أي فترة */
  function cashParts(a, b) {
    var sales = (S.sales || []).filter(function (s) {
      return s && !s.r && inRange(s, a, b) && !s.credit && (!s.pm || s.pm === 'cash');
    });
    var cashSales = sum(sales, function (s) { return n(s.qty) * n(s.price); });

    var pt = (S.pt || []).filter(function (x) {
      return x && inRange(x, a, b) && !x.credit && !x.pend && x.pm !== 'transfer' && x.type !== 'trin' && x.type !== 'tout';
    });
    var epNet = sum(pt, function (x) { return (x.type === 'wd' ? -n(x.amt) : n(x.amt)) + n(x.fee); });

    var col = sum((S.pay || []).filter(function (x) { return inRange(x, a, b); }), function (x) { return n(x.amt); });
    col += sum((S.epp || []).filter(function (x) { return inRange(x, a, b) && (!x.pm || x.pm === 'cash'); }), function (x) { return n(x.amt); });
    col += sum((S.epm || []).filter(function (x) {
      return inRange(x, a, b) && x.type === 'in' && !x.pending && (!x.pm || x.pm === 'cash');
    }), function (x) { return n(x.amt); });
    col -= sum((S.epm || []).filter(function (x) {
      return inRange(x, a, b) && x.type === 'out' && (!x.pm || x.pm === 'cash');
    }), function (x) { return n(x.amt); });

    var ex = sum((S.expenses || []).filter(function (x) { return inRange(x, a, b); }), function (x) { return n(x.amt); });
    var sp = sum((S.sl || []).filter(function (x) { return inRange(x, a, b) && n(x.amt) < 0; }), function (x) { return -n(x.amt); });
    var cdrIn = sum((S.cdr || []).filter(function (x) { return inRange(x, a, b) && x.type === 'in'; }), function (x) { return n(x.amt); });
    var cdrOut = sum((S.cdr || []).filter(function (x) { return inRange(x, a, b) && x.type === 'out'; }), function (x) { return n(x.amt); });

    var epIn = Math.max(0, epNet), epOut = Math.max(0, -epNet);
    var cashIn = cashSales + col + cdrIn + epIn;
    var cashOut = ex + sp + cdrOut + epOut;
    return {
      cashSales: cashSales, epNet: epNet, epIn: epIn, epOut: epOut, col: col,
      cdrIn: cdrIn, cdrOut: cdrOut, ex: ex, sp: sp,
      cashIn: cashIn, cashOut: cashOut, net: cashIn - cashOut
    };
  }

  function period() {
    var now = Date.now(), b = now + 1, a = now - RANGE * DAY;
    return { a: a, b: b, label: RANGE === 7 ? 'آخر 7 أيام' : RANGE === 30 ? 'آخر 30 يوم' : 'آخر 90 يوم' };
  }

  function weeks(count) {
    var now = Date.now(), out = [];
    for (var i = count - 1; i >= 0; i--) {
      var b = now - i * 7 * DAY + 1;
      var a = b - 7 * DAY;
      var p = cashParts(a, b);
      out.push({ label: new Date(a).toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' }), a: a, b: b, p: p });
    }
    return out;
  }

  function stocks() {
    var now = Date.now(), a = now - 30 * DAY, sold = {};
    (S.sales || []).forEach(function (s) {
      if (!s || s.r || n(s.date) < a || n(s.date) > now) return;
      var pid = s.pid; if (!pid || n(s.qty) <= 0) return;
      sold[pid] = (sold[pid] || 0) + n(s.qty);
    });
    var out = [];
    (S.products || []).forEach(function (p) {
      if (!p || p.unl) return;
      var q = n(sold[p.id] || 0), st = n(p.stock);
      if (q <= 0) return;
      var cover = st > 0 ? st / (q / 30) : 0;
      if (cover <= 14) out.push({ name: p.name || p.id, stock: st, sold30: q, cover: cover, cost: n(p.cost) });
    });
    return out.sort(function (x, y) { return x.cover - y.cover || y.sold30 - x.sold30; }).slice(0, 10);
  }

  function snapshot(P) {
    var recv = sum(S.customers || [], function (c) {
      try { return Math.max(0, n(typeof debt === 'function' ? debt(c.id) : 0)); } catch (e) { return 0; }
    });
    var pay = sum(S.sp || [], function (s) {
      return Math.max(0, sum((S.sl || []).filter(function (x) { return x && x.sid === s.id; }), function (x) { return n(x.amt); }));
    });
    var inv = sum(S.products || [], function (p) { return p && !p.unl ? n(p.stock) * n(p.cost) : 0; });
    return { recv: recv, pay: pay, inv: inv, perDayOut: P.cashOut / RANGE, ratio: P.cashOut > 0 ? P.cashIn / P.cashOut : (P.cashIn > 0 ? 999 : 0) };
  }

  function mini(label, value, sub, cls) {
    return '<div class="card"><small style="color:var(--mut)">' + esc2(label) + '</small>' +
      '<b class="' + (cls || '') + '" style="display:block;font-size:20px;margin-top:4px">' + value + '</b>' +
      (sub ? '<div class="mut" style="font-size:11px;margin-top:4px">' + sub + '</div>' : '') + '</div>';
  }

  function bars(list) {
    var max = 1;
    list.forEach(function (w) { max = Math.max(max, Math.abs(w.p.net)); });
    return '<div class="card"><div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px">' +
      '<b>📈 صافي التدفق أسبوعياً (آخر 8 أسابيع)</b><small class="mut">أخضر = داخل أكبر من خارج</small></div>' +
      '<div style="display:flex;align-items:flex-end;gap:6px;height:150px;margin-top:12px;padding-bottom:18px;position:relative">' +
      list.map(function (w) {
        var h = Math.max(4, Math.round(Math.abs(w.p.net) / max * 100));
        var color = w.p.net >= 0 ? 'var(--ok,#10b981)' : 'var(--bad,#ef4444)';
        return '<div title="' + esc2(w.label) + ' · ' + esc2(money(w.p.net)) + '" style="flex:1;text-align:center">' +
          '<div style="height:' + h + '%;background:' + color + ';border-radius:5px 5px 0 0;margin:auto;max-width:38px"></div>' +
          '<small class="mut" style="position:absolute;bottom:0;transform:translateX(-50%);font-size:10px;white-space:nowrap">' + esc2(w.label) + '</small></div>';
      }).join('') + '</div>' +
      '<div class="mut" style="font-size:11px;margin-top:6px">قارن الأعمدة: لو الخارج بيزيد باستمرار، راجع المصروفات وسداد الموردين قبل التوسع في الشراء.</div></div>';
  }

  function flowTable(P) {
    function line(label, value, cls) {
      return '<div class="row"><span>' + esc2(label) + '</span><b class="' + (cls || '') + '">' + money(value) + '</b></div>';
    }
    return '<div class="card"><b>💵 منين جت الفلوس وإين راحت (' + esc2(period().label) + ')</b>' +
      '<div style="margin-top:8px;display:grid;grid-template-columns:1fr 1fr;gap:12px">' +
      '<div><b class="ok">داخل</b>' +
      line('مبيعات نقدية', P.cashSales, 'ok') +
      line('تحصيل عملاء/محافظ', P.col, 'ok') +
      line('صافي الدفع الإلكتروني', P.epNet, P.epNet >= 0 ? 'ok' : 'bad') +
      line('تسوية درج (زيادة)', P.cdrIn, 'ok') +
      '</div><div><b class="bad">خارج</b>' +
      line('مصروفات', P.ex, 'bad') +
      line('سداد موردين', P.sp, 'bad') +
      line('سحوبات إلكترونية', P.epOut, 'bad') +
      line('تسوية درج (عجز)', P.cdrOut, 'bad') +
      '</div></div>' +
      '<div class="row" style="margin-top:10px;border-top:1px solid var(--bd);padding-top:8px;justify-content:space-between">' +
      '<b>الصافي</b><b class="' + (P.net >= 0 ? 'ok' : 'bad') + '" style="font-size:20px">' + money(P.net) + '</b></div>' +
      '<div class="mut" style="font-size:11px;margin-top:6px">الحساب مطابق لمنطق «تقرير Z / دفتر الدرج» في النظام، لكن على الفترة المختارة.</div></div>';
  }

  function stockTable() {
    var L = stocks();
    if (!L.length) return '<div class="card"><b>🚀 توقّع نفاد المخزون (14 يوم)</b><div class="mut" style="margin-top:8px">لا أصناف قاربت على النفاد خلال 14 يوم حسب مبيعات آخر 30 يوم. ممتاز.</div></div>';
    return '<div class="card"><b>🚀 توقّع نفاد المخزون (أسرع 10 أصناف)</b>' +
      '<div class="mut" style="font-size:12px;margin-top:4px">التغطية = المخزون ÷ متوسط البيع اليومي خلال آخر 30 يوم. الصفر يعني إن الصنف خلص وبيتطلب.</div>' +
      '<div class="tw" style="margin-top:8px"><table><thead><tr><th>الصنف</th><th>متبقي</th><th>مباع 30 يوم</th><th>يغطي</th><th>قرار</th></tr></thead><tbody>' +
      L.map(function (r) {
        var act = r.cover <= 0 ? 'اطلب فوراً / بديل جاهز' : (r.cover <= 7 ? 'اطلب خلال يومين' : 'جهّز طلبية الأسبوع الجاي');
        return '<tr><td>' + esc2(r.name) + '</td><td>' + ar(r.stock) + '</td><td>' + ar(r.sold30) + '</td>' +
          '<td class="' + (r.cover <= 7 ? 'bad' : 'warn') + '">' + (r.cover <= 0 ? 'نفد ⚠️' : '~' + ar(Math.round(r.cover)) + ' يوم') + '</td><td>' + act + '</td></tr>';
      }).join('') + '</tbody></table></div></div>';
  }

  function decisions(P, SNAP) {
    var items = [];
    if (P.net < 0) items.push(['bad', 'التدفق سالب (' + money(P.net) + ') — أجّل شراء غير ضروري وركّز على التحصيل.']);
    if (SNAP.ratio < 1) items.push(['bad', 'الداخل أقل من الخارج — نسبة التغطية ' + pct(SNAP.ratio * 100) + '.']);
    else if (SNAP.ratio < 1.2) items.push(['warn', 'الهامش بين الداخل والخارج ضيق (' + pct(SNAP.ratio * 100) + ') — ارفع التحصيل قبل أي توسع.']);
    if (SNAP.recv > 0) items.push(['warn', 'تحصيل متوقع ' + money(SNAP.recv) + ' من العملاء — ابدأ بالأقدم وأرسل تذكير واتساب.']);
    if (SNAP.pay > 0) items.push(['warn', 'التزامات موردين ' + money(SNAP.pay) + ' — رتّب السداد حسب أولوية الأصناف سريعة البيع.']);
    if (SNAP.inv > 0) items.push(['ok', 'رأس مال في المخزون ' + money(SNAP.inv) + ' — سيّل الراكد بدل زيادة الطلبات.']);
    if (!items.length) items.push(['ok', 'التدفق إيجابي والمصروفات مغطاة. حافظ على التحصيل الأسبوعي وراقب الراكد.']);
    return '<div class="card"><b>🧭 قرار السيولة</b><div style="margin-top:8px">' +
      items.map(function (x) { return '<div class="row" style="margin-top:6px;align-items:flex-start"><span class="' + x[0] + '" style="font-size:13px;line-height:1.6">• ' + esc2(x[1]) + '</span></div>'; }).join('') +
      '</div><div class="full" style="margin-top:10px"><button class="btn g sm" id="flowCsv">⬇️ تصدير CSV</button>' +
      '<button class="btn g sm" id="flowProfit">💹 مركز الربح</button><button class="btn g sm" id="flowAge">⏳ أعمار المخزون</button></div></div>';
  }

  function body() {
    if (typeof UN !== 'undefined' && !UN) {
      return '<div class="card empty">🔒 تقرير السيولة للمالك/المدير فقط<br><br><button class="btn" id="unl">فتح بكلمة السر</button></div>';
    }
    var P = cashParts(period().a, period().b);
    var SNAP = snapshot(P);
    var daily = P.cashOut / RANGE;
    var rangeBtn = function (v, label) {
      return '<button class="btn ' + (RANGE === v ? '' : 'g') + ' sm" id="flow' + v + '">' + label + '</button>';
    };
    return '<div class="card"><div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px">' +
      '<b>💰 تقرير السيولة والتدفق النقدي</b><span class="mut" style="font-size:12px">Magd ERP v2.0.0</span></div>' +
      '<div class="mut" style="font-size:12px;margin-top:4px">إيه اللي دخل وإيه اللي خرج، وتوقّع الأصناف اللي هتخلص قبل ما تطلبها.</div>' +
      '<div class="full" style="margin-top:10px">' + rangeBtn(7, 'آخر 7 أيام') + rangeBtn(30, 'آخر 30 يوم') + rangeBtn(90, 'آخر 90 يوم') + '</div></div>' +
      '<div class="kpi2">' +
      mini('داخل', money(P.cashIn), 'نقدي + تحصيل + إلكتروني', 'ok') +
      mini('خارج', money(P.cashOut), 'مصروفات + موردين + سحوبات', 'bad') +
      mini('الصافي', money(P.net), period().label, P.net >= 0 ? 'ok' : 'bad') +
      mini('نسبة التغطية', pct(SNAP.ratio * 100), 'داخل ÷ خارج', SNAP.ratio >= 1.2 ? 'ok' : SNAP.ratio >= 1 ? 'warn' : 'bad') +
      mini('متوسط خارج/يوم', money(daily), 'على أساس الفترة المختارة') +
      mini('تحصيل متوقع', money(SNAP.recv), 'أرصدة عملاء', 'warn') +
      '</div>' +
      flowTable(P) +
      bars(weeks(8)) +
      stockTable() +
      decisions(P, SNAP);
  }

  function csvDownload() {
    try {
      var rows = [['الفترة', 'داخل', 'خارج', 'الصافي']];
      weeks(8).forEach(function (w) { rows.push([w.label, Math.round(w.p.cashIn), Math.round(w.p.cashOut), Math.round(w.p.net)]); });
      var txt = '\uFEFF' + rows.map(function (r) {
        return r.map(function (v) { var s = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; }).join(',');
      }).join('\r\n');
      var blob = new Blob([txt], { type: 'text/csv;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = 'magd-cashflow.csv'; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      try { toast('تم تصدير التقرير ✅'); } catch (e) {}
    } catch (e) { try { toast('التصدير غير متاح هنا'); } catch (_) {} }
  }

  function ctl() {
    [7, 30, 90].forEach(function (v) {
      var b = g('flow' + v);
      if (b) b.onclick = function () { RANGE = v; try { render(); } catch (e) {} };
    });
    var c = g('flowCsv'); if (c) c.onclick = csvDownload;
    var p = g('flowProfit'); if (p) p.onclick = function () { try { go('tools'); TOOL = 'profit'; render(); } catch (e) {} };
    var a = g('flowAge'); if (a) a.onclick = function () { try { go('tools'); TOOL = 'age'; render(); } catch (e) {} };
  }

  try { if (!TL2.some(function (t) { return t && t[0] === 'flow'; })) TL2.push(['flow', '💰', 'السيولة']); } catch (e) {}

  try {
    var _tb = toolBody;
    toolBody = function (k) {
      if (k === 'flow') {
        try { return body(); } catch (e) { return '<div class="card bad">خطأ: ' + esc2(e && e.message || e) + '</div>'; }
      }
      return _tb.apply(this, arguments);
    };
  } catch (e) {}
  try {
    var _tc = toolCtl;
    toolCtl = function (k) {
      if (k === 'flow') { try { ctl(); } catch (e) {} return; }
      return _tc.apply(this, arguments);
    };
  } catch (e) {}

  try { window.mdxCash = { cashParts: cashParts, weeks: weeks, stocks: stocks, snapshot: snapshot }; } catch (e) {}
})();

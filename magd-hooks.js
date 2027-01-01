/* ============================================================
   Magd ERP v2.0.0 — magd-hooks.js
   طبقة أدوات موحّدة: أمان CSV، تحميل ملفات بدون تسريب ذاكرة،
   سجل أخطاء خفيف، نظام Events/Hooks، رابط ديناميكي،
   طباعة حرارية (58mm/80mm)، وملخص إقفال الوردية.
   ============================================================ */
(function () {
  'use strict';

  var ERR_MAX = 50;
  var errs = [];
  var listeners = {};

  function logErr(ctx, err) {
    try {
      var msg = err && (err.message || err.code || String(err)) || 'unknown';
      var item = { t: Date.now(), ctx: String(ctx || 'app'), msg: String(msg).slice(0, 300) };
      errs.push(item);
      if (errs.length > ERR_MAX) errs.splice(0, errs.length - ERR_MAX);
      if (typeof console !== 'undefined' && console.debug) {
        console.debug('[MagdERP:' + item.ctx + ']', item.msg);
      }
    } catch (e) {}
  }

  function getErrors() {
    return errs.slice();
  }

  function clearErrors() {
    errs = [];
  }

  function on(ev, fn) {
    if (!ev || typeof fn !== 'function') return function () {};
    (listeners[ev] = listeners[ev] || []).push(fn);
    return function () {
      listeners[ev] = (listeners[ev] || []).filter(function (f) { return f !== fn; });
    };
  }

  function emit(ev, payload) {
    var list = listeners[ev] || [];
    for (var i = 0; i < list.length; i++) {
      try { list[i](payload); } catch (e) { logErr('hook:' + ev, e); }
    }
  }

  /* حماية من CSV Formula Injection (=, +, -, @, \t, \r) */
  function csvCell(v) {
    var s = String(v == null ? '' : v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }

  function csvText(rows) {
    return '\ufeff' + (rows || []).map(function (r) {
      return (r || []).map(csvCell).join(',');
    }).join('\n');
  }

  /* تنزيل Blob مع تحرير الذاكرة تلقائياً */
  function downloadBlob(blob, filename) {
    try {
      var u = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = u;
      a.download = filename || 'export.bin';
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () {
        try { URL.revokeObjectURL(u); a.remove(); } catch (e) {}
      }, 1500);
      return true;
    } catch (e) {
      logErr('downloadBlob', e);
      return false;
    }
  }

  function downloadCsv(rows, filename) {
    var blob = new Blob([csvText(rows)], { type: 'text/csv;charset=utf-8;' });
    return downloadBlob(blob, filename || 'magd-export.csv');
  }

  /* رابط ديناميكي للتطبيق بدل الدومين الثابت */
  function appBaseUrl() {
    try {
      var loc = window.location;
      if (!loc || !/^https?:$/i.test(loc.protocol)) return './';
      var p = loc.pathname || '/';
      if (/\/index\.html$/i.test(p)) p = p.slice(0, -10);
      if (!p.endsWith('/')) p += '/';
      return loc.origin + p;
    } catch (e) {
      return './';
    }
  }

  function appHost() {
    try {
      var u = appBaseUrl();
      if (u === './') return 'Magd ERP';
      return u.replace(/^https?:\/\//i, '').replace(/\/$/, '');
    } catch (e) {
      return 'Magd ERP';
    }
  }

  function safeEsc(s) {
    try { if (typeof esc === 'function') return esc(s); } catch (e) {}
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function moneyLat(v) {
    var n = Number(v);
    if (!isFinite(n)) n = 0;
    n = Math.round(n * 100) / 100;
    try { return n.toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' ' + (window.__mdxCur || 'ج'); }
    catch (e) { return n + ' ' + (window.__mdxCur || 'ج'); }
  }

  /* طباعة فاتورة حرارية 58mm أو 80mm */
  function printThermal(opts) {
    opts = opts || {};
    var widthMm = opts.width === 58 ? 58 : 80;
    var rc = (typeof S !== 'undefined' && S && S.rcpt) || {};
    var shop = opts.shop || rc.shop || (typeof S !== 'undefined' && S && S.shop) || 'Magd ERP';
    var phone = opts.phone != null ? opts.phone : (rc.phone || (typeof S !== 'undefined' && S && S.ownerPhone) || '');
    var footer = opts.footer != null ? opts.footer : (rc.footer || 'شكراً لتسوقكم');
    var invNo = opts.invNo || ('#' + String(Date.now()).slice(-6));
    var dateStr = opts.dateStr || new Date().toLocaleString('en-GB');
    var cust = opts.customer || '';
    var items = Array.isArray(opts.items) ? opts.items : [];
    var disc = Number(opts.discount || 0);
    var paid = opts.paid != null ? Number(opts.paid) : null;
    var sub = 0;
    var rowsHtml = items.map(function (it) {
      var q = Number(it.qty || 1);
      var p = Number(it.price || 0);
      var tot = q * p;
      sub += tot;
      return '<tr><td class="n">' + safeEsc(it.name || '') + '</td><td class="c">' + q + '</td><td class="r">' + p.toFixed(2) + '</td><td class="r"><b>' + tot.toFixed(2) + '</b></td></tr>';
    }).join('');
    var grand = Math.max(0, sub - disc);
    if (paid == null) paid = grand;
    var rem = grand - paid;

    var css = '@page{size:' + widthMm + 'mm auto;margin:2mm}' +
      '*{box-sizing:border-box}body{margin:0;padding:3mm;width:' + (widthMm - 4) + 'mm;font-family:Tahoma,Arial,sans-serif;font-size:' + (widthMm === 58 ? '10px' : '11px') + ';color:#000;direction:rtl}' +
      '.c{text-align:center}.r{text-align:left}.n{word-break:break-word}' +
      '.hd{text-align:center;border-bottom:1px dashed #000;padding-bottom:4px;margin-bottom:4px}' +
      '.hd b{font-size:' + (widthMm === 58 ? '13px' : '15px') + ';display:block}' +
      'table{width:100%;border-collapse:collapse;margin:4px 0}th,td{padding:2px 1px;vertical-align:top}' +
      'th{border-bottom:1px solid #000;font-size:9px}.sum{border-top:1px dashed #000;padding-top:4px;margin-top:4px}' +
      '.kv{display:flex;justify-content:space-between;margin:1px 0}.gt{font-weight:bold;font-size:' + (widthMm === 58 ? '12px' : '13px') + ';border-top:1px solid #000;padding-top:3px;margin-top:3px}' +
      '.ft{text-align:center;border-top:1px dashed #000;margin-top:6px;padding-top:4px;font-size:9px}';

    var html = '<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>فاتورة ' + safeEsc(invNo) + '</title><style>' + css + '</style></head><body>' +
      '<div class="hd"><b>' + safeEsc(shop) + '</b>' + (phone ? '<div>' + safeEsc(phone) + '</div>' : '') + '<div>فاتورة: ' + safeEsc(invNo) + '</div><div>' + safeEsc(dateStr) + '</div>' + (cust ? '<div>العميل: ' + safeEsc(cust) + '</div>' : '') + '</div>' +
      '<table><thead><tr><th class="n">الصنف</th><th class="c">ك</th><th class="r">سعر</th><th class="r">إجمالي</th></tr></thead><tbody>' + rowsHtml + '</tbody></table>' +
      '<div class="sum">' +
      '<div class="kv"><span>المجموع الفرعي</span><span>' + sub.toFixed(2) + ' ج</span></div>' +
      (disc > 0 ? '<div class="kv"><span>الخصم</span><span>-' + disc.toFixed(2) + ' ج</span></div>' : '') +
      '<div class="kv gt"><span>الإجمالي</span><span>' + grand.toFixed(2) + ' ج</span></div>' +
      '<div class="kv"><span>المدفوع</span><span>' + paid.toFixed(2) + ' ج</span></div>' +
      (Math.abs(rem) > 0.009 ? '<div class="kv"><span>' + (rem > 0 ? 'المتبقي' : 'الباقي') + '</span><span>' + Math.abs(rem).toFixed(2) + ' ج</span></div>' : '') +
      '</div>' +
      '<div class="ft">' + safeEsc(footer) + '<br>' + safeEsc(appHost()) + '</div></body></html>';

    try {
      var old = document.getElementById('mdxThermalFrame');
      if (old) old.remove();
      var f = document.createElement('iframe');
      f.id = 'mdxThermalFrame';
      f.setAttribute('sandbox', 'allow-modals');
      f.style.cssText = 'position:fixed;left:-9999px;top:0;width:0;height:0;border:0';
      f.srcdoc = html;
      document.body.appendChild(f);
      setTimeout(function () {
        try { if (f.contentWindow) { f.contentWindow.focus(); f.contentWindow.print(); } } catch (e) { logErr('thermalPrint', e); }
        setTimeout(function () { try { f.remove(); } catch (e) {} }, 2500);
      }, 260);
      return true;
    } catch (e) {
      logErr('thermalPrint', e);
      return false;
    }
  }

  /* ملخص إقفال وردية اليوم */
  function shiftSummary(actualCash) {
    var st = (typeof S !== 'undefined' && S) || {};
    var d0 = new Date(); d0.setHours(0, 0, 0, 0);
    var t0 = d0.getTime();
    var sales = (st.sales || []).filter(function (x) { return (+x.date || 0) >= t0; });
    var pts = (st.pt || []).filter(function (x) { return (+x.date || 0) >= t0; });
    var exps = (st.expenses || []).filter(function (x) { return (+x.date || 0) >= t0; });
    var pays = (st.pay || []).filter(function (x) { return (+x.date || 0) >= t0; });

    var cashSales = 0, creditSales = 0, grossProfit = 0;
    sales.forEach(function (x) {
      var q = Number(x.qty || 0), p = Number(x.price || 0), c = Number(x.cost || 0);
      var tot = q * p;
      if (x.credit) creditSales += tot; else cashSales += tot;
      grossProfit += q * (p - c);
    });
    var epFee = 0, epNet = 0;
    pts.forEach(function (x) { epFee += Number(x.fee || 0); epNet += Number(x.fee || 0) - Number(x.cost || 0); });
    var expTotal = exps.reduce(function (a, x) { return a + Number(x.amt || 0); }, 0);
    var debtCollected = pays.reduce(function (a, x) { return a + Number(x.amt || 0); }, 0);
    var expected = cashSales + debtCollected + epNet - expTotal;
    var hasAct = actualCash !== undefined && actualCash !== '' && actualCash !== null && isFinite(Number(actualCash));
    var diff = hasAct ? (Number(actualCash) - expected) : 0;

    return {
      day: d0.toISOString().slice(0, 10),
      shop: st.shop || 'Magd ERP',
      invCount: sales.length,
      cashSales: cashSales,
      creditSales: creditSales,
      debtCollected: debtCollected,
      epCount: pts.length,
      epFee: epFee,
      epNet: epNet,
      expTotal: expTotal,
      grossProfit: grossProfit,
      netProfit: grossProfit + epNet - expTotal,
      expectedCash: expected,
      actualCash: hasAct ? Number(actualCash) : null,
      diff: diff
    };
  }

  function shiftWhatsAppUrl(actualCash) {
    var r = shiftSummary(actualCash);
    var ph = String((typeof S !== 'undefined' && S && S.ownerPhone) || '').replace(/\D/g, '').replace(/^0/, '20');
    var lines = [
      '📋 ملخص إقفال اليوم — ' + r.shop,
      '📅 التاريخ: ' + r.day,
      '🧾 عدد الفواتير: ' + r.invCount,
      '💵 مبيعات نقدي: ' + moneyLat(r.cashSales),
      '📝 مبيعات آجل: ' + moneyLat(r.creditSales),
      '🤝 تحصيل ديون: ' + moneyLat(r.debtCollected),
      '💳 صافي الدفع الإلكتروني: ' + moneyLat(r.epNet) + ' (' + r.epCount + ' عملية)',
      '💸 المصاريف: ' + moneyLat(r.expTotal),
      '📈 صافي الربح التقديري: ' + moneyLat(r.netProfit),
      '🏦 المتوقع في الدرج: ' + moneyLat(r.expectedCash)
    ];
    if (r.actualCash !== null) {
      lines.push('🧮 الفعلي في الدرج: ' + moneyLat(r.actualCash));
      lines.push(r.diff === 0 ? '✅ مطابق تماماً' : (r.diff > 0 ? '➕ زيادة: ' : '⚠️ عجز: ') + moneyLat(Math.abs(r.diff)));
    }
    return 'https://wa.me/' + (ph.length >= 11 ? ph : '') + '?text=' + encodeURIComponent(lines.join('\n'));
  }

  /* تطبيع النصوص العربية والأرقام والهواتف ومزودي الدفع */
  function normAr(s) {
    return String(s == null ? '' : s)
      .replace(/[٠-٩]/g, function (d) { return String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)); })
      .replace(/[۰-۹]/g, function (d) { return String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)); })
      .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .replace(/ؤ/g, 'و')
      .replace(/ئ/g, 'ي')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  function normPhone(p) {
    var d = String(p == null ? '' : p)
      .replace(/[٠-٩]/g, function (x) { return String('٠١٢٣٤٥٦٧٨٩'.indexOf(x)); })
      .replace(/\D/g, '');
    return d.length >= 10 ? d.slice(-10) : d;
  }

  function normProv(p) {
    var raw = String(p == null ? '' : p).trim();
    if (!raw) return 'غير محدد';
    var k = normAr(raw).replace(/\s+/g, '');
    if (k.indexOf('انستاباي') >= 0 || k.indexOf('instapay') >= 0) return 'إنستاباي';
    if (k.indexOf('فودافون') >= 0 || k.indexOf('vodafone') >= 0) return 'فودافون كاش';
    if (k.indexOf('اورنج') >= 0 || k.indexOf('orange') >= 0) return 'أورنج كاش';
    if (k.indexOf('اتصالات') >= 0 || k.indexOf('etisalat') >= 0) return 'اتصالات كاش';
    if (k.indexOf('فوري') >= 0 || k.indexOf('fawry') >= 0) return 'فوري';
    return raw;
  }

  function normPtType(t) {
    var k = normAr(t);
    if (!k) return 'other';
    if (k === 'wd' || k.indexOf('سحب') >= 0) return 'wd';
    if (k === 'dep' || k.indexOf('ايداع') >= 0) return 'dep';
    if (k === 'trf' || k === 'transfer' || k.indexOf('تحويل') >= 0) return 'trf';
    if (k === 'bill' || k.indexOf('فاتور') >= 0 || k.indexOf('فواتير') >= 0) return 'bill';
    if (k === 'topup' || k.indexOf('شحن') >= 0) return 'topup';
    return 'other';
  }

  function validPhoneKey(p) {
    var d = normPhone(p);
    return d.length >= 8 ? d : '';
  }

  function isInternalPt(x) {
    var t = x && (x.type || x.kind);
    return t === 'trin' || t === 'tout';
  }

  function ptTrNet(x) {
    var a = Number(x && x.amt) || 0;
    var f = Number(x && x.fee) || 0;
    return Math.max(0, Math.round((a - f + Number.EPSILON) * 100) / 100);
  }

  window.MDX = {
    version: '3.8.0',
    logErr: logErr,
    getErrors: getErrors,
    clearErrors: clearErrors,
    on: on,
    emit: emit,
    csvCell: csvCell,
    csvText: csvText,
    downloadBlob: downloadBlob,
    downloadCsv: downloadCsv,
    appBaseUrl: appBaseUrl,
    appHost: appHost,
    printThermal: printThermal,
    shiftSummary: shiftSummary,
    shiftWhatsAppUrl: shiftWhatsAppUrl,
    moneyLat: moneyLat,
    normAr: normAr,
    normPhone: normPhone,
    validPhoneKey: validPhoneKey,
    isInternalPt: isInternalPt,
    ptTrNet: ptTrNet,
    normProv: normProv,
    normPtType: normPtType
  };
  window.__mdxErrLog = errs;
})();

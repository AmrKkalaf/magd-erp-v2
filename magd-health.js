/* ============================================================
   Magd ERP v2.0.0 — magd-health.js
   مركز «صحة البيانات»: تشخيص التخزين والصور وجودة البيانات،
   مع رؤى مخزون وتسويق، وأدوات آمنة (نسخة احتياطية، ضغط صور، CSV).
   ملف مستقل لا يغيّر منطق البيع — يستخدم واجهات النظام الحالية فقط.
   ============================================================ */
(function () {
  'use strict';
  if (typeof S === 'undefined' || typeof TL2 === 'undefined') return;

  var DAY = 86400000;

  /* ---------- أدوات مساعدة ---------- */
  function num(x) { var v = +x; return isFinite(v) ? v : 0; }
  function norm(s) { return String(s == null ? '' : s).trim().replace(/\s+/g, ' ').toLowerCase(); }
  function ar(n) { try { return (Math.round(n * 100) / 100).toLocaleString('ar-EG'); } catch (e) { return String(n); } }
  function money(n) { try { return fmt(n); } catch (e) { return ar(n) + ' ج'; } }
  function pct(n) { return ar(Math.round(n * 10) / 10) + '%'; }
  function dl(name, blob) {
    try {
      var a = document.createElement('a');
      var u = URL.createObjectURL(blob);
      a.href = u; a.download = name; a.style.display = 'none';
      document.body.appendChild(a); a.click();
      setTimeout(function () { try { URL.revokeObjectURL(u); a.remove(); } catch (e) {} }, 800);
    } catch (e) { try { toast('تعذر التنزيل: ' + (e.message || e)); } catch (_) {} }
  }
  function csvOut(rows, name) {
    var txt = rows.map(function (r) {
      return r.map(function (c) {
        c = String(c == null ? '' : c);
        if (/^[=+\-@\t\r]/.test(c)) c = "'" + c;
        return /[",\n\r]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c;
      }).join(',');
    }).join('\r\n');
    dl(name, new Blob(['\ufeff' + txt], { type: 'text/csv;charset=utf-8' }));
  }
  function imgBytes() {
    var n = 0, b = 0, list = [];
    (S.products || []).forEach(function (p) {
      if (p && typeof p.img === 'string' && p.img.indexOf('data:') === 0) {
        n++; b += p.img.length; list.push({ name: p.name || 'منتج', size: p.img.length });
      }
    });
    (S.companies || []).forEach(function (c) {
      if (c && typeof c.logo === 'string' && c.logo.indexOf('data:') === 0) { n++; b += c.logo.length; }
    });
    list.sort(function (a, c) { return c.size - a.size; });
    return { count: n, bytes: b, top: list.slice(0, 5) };
  }
  function mb(bytes) { return ar(Math.round(bytes / 1024 / 10) / 100) + ' MB'; }
  function sz(bytes) { bytes = num(bytes); if (bytes < 1024) return ar(bytes) + ' بايت'; if (bytes < 1048576) return ar(Math.round(bytes / 1024)) + ' KB'; return mb(bytes); }

  /* ---------- حساب المؤشرات ---------- */
  function analyze() {
    var now = Date.now();
    var sales = (S.sales || []).filter(function (s) { return s && typeof s === 'object'; });
    var within = function (t, d) { return num(t) >= now - d * DAY; };
    var s30 = sales.filter(function (s) { return within(s.date, 30); });
    var s90 = sales.filter(function (s) { return within(s.date, 90); });

    var q30 = {}, q90 = {}, rev90 = {};
    s30.forEach(function (s) { if (s.pid) q30[s.pid] = (q30[s.pid] || 0) + num(s.qty); });
    s90.forEach(function (s) {
      if (!s.pid) return;
      q90[s.pid] = (q90[s.pid] || 0) + num(s.qty);
      rev90[s.pid] = (rev90[s.pid] || 0) + num(s.qty) * num(s.price) - num(s.disc);
    });

    var products = (S.products || []).filter(function (p) { return p && typeof p === 'object'; });
    var prodMap = {};
    products.forEach(function (p) { if (p.id) prodMap[p.id] = p; });

    var dead = [], belowCost = [], lowMargin = [], outOfStock = [], noCost = [], noBarcode = [], lowStock = [], noPrice = [], negStock = [];
    var stockValue = 0, deadValue = 0;
    var nameCount = {};
    products.forEach(function (p) {
      var nm = norm(p.name);
      if (nm) nameCount[nm] = (nameCount[nm] || 0) + 1;
      var st = num(p.stock), cost = num(p.cost), price = num(p.price), mn = num(p.min);
      var v = st * cost;
      if (st > 0) stockValue += v;
      if (!(cost > 0)) noCost.push(p);
      if (!String(p.barcode || '').trim()) noBarcode.push(p);
      if (!(price > 0)) noPrice.push(p);
      if (st < 0) negStock.push(p);
      if (st <= mn) lowStock.push(p);
      if (cost > 0 && price > 0 && price < cost - 0.001) belowCost.push(p);
      else if (cost > 0 && price > 0 && (price - cost) / price < 0.10) lowMargin.push(p);
      if (st > 0 && (q90[p.id] || 0) <= 0) { dead.push(p); deadValue += v; }
      if (st <= 0 && (q30[p.id] || 0) > 0) outOfStock.push(p);
    });

    var dupNames = Object.keys(nameCount).filter(function (k) { return nameCount[k] > 1; });

    /* أفضل المبيعات */
    var best = products.map(function (p) {
      return { p: p, q: q30[p.id] || 0, r: rev90[p.id] || 0 };
    }).filter(function (x) { return x.q > 0; }).sort(function (a, b) { return b.q - a.q; }).slice(0, 8);

    /* مخزون زائد: يغطي أكثر من 8 أشهر */
    var overstock = products.map(function (p) {
      var q = q30[p.id] || 0;
      return { p: p, q: q, cover: q > 0 ? num(p.stock) / (q / 30) : 999 };
    }).filter(function (x) { return num(x.p.stock) > 0 && x.q > 0 && x.cover > 240; })
      .sort(function (a, b) { return num(b.p.stock) * num(b.p.cost) - num(a.p.stock) * num(a.p.cost); }).slice(0, 8);

    /* العملاء */
    var custRev = {}, custLast = {}, custInvoices = {};
    sales.forEach(function (s) {
      if (!s.cid) return;
      custLast[s.cid] = Math.max(custLast[s.cid] || 0, num(s.date));
      if (within(s.date, 90)) {
        custRev[s.cid] = (custRev[s.cid] || 0) + num(s.qty) * num(s.price) - num(s.disc);
        custInvoices[s.cid] = (custInvoices[s.cid] || 0) + 1;
      }
    });
    var custs = (S.customers || []).filter(function (c) { return c && c.id; });
    var topCust = custs.map(function (c) { return { c: c, r: custRev[c.id] || 0, last: custLast[c.id] || 0, n: custInvoices[c.id] || 0 }; })
      .filter(function (x) { return x.r > 0; }).sort(function (a, b) { return b.r - a.r; }).slice(0, 6);
    var dormant = custs.filter(function (c) {
      var last = custLast[c.id] || 0;
      return last > 0 && last < now - 60 * DAY;
    });

    var revenue90 = s90.reduce(function (a, s) { return a + num(s.qty) * num(s.price) - num(s.disc); }, 0);
    var invoices90 = s90.length;
    var avgBasket = invoices90 ? revenue90 / invoices90 : 0;

    /* الديون */
    var recv = 0, recvN = 0, pay = 0, payN = 0;
    if (typeof debt === 'function') {
      custs.forEach(function (c) { try { var d = num(debt(c.id)); if (d > 0) { recv += d; recvN++; } } catch (e) {} });
    }
    (S.sp || []).forEach(function (s) { var b = num(s.bal); if (b > 0) { pay += b; payN++; } });

    /* أفضل يوم أسبوع */
    var dow = [0, 0, 0, 0, 0, 0, 0], dowN = [0, 0, 0, 0, 0, 0, 0];
    s90.forEach(function (s) {
      try { var d = new Date(num(s.date)).getDay(); dow[d] += num(s.qty) * num(s.price) - num(s.disc); dowN[d]++; } catch (e) {}
    });
    var bestDow = 0; for (var i = 1; i < 7; i++) if (dow[i] > dow[bestDow]) bestDow = i;

    /* جودة البيانات */
    var salesBad = sales.filter(function (s) { return num(s.qty) <= 0 || num(s.price) < 0; });
    var orphan = sales.filter(function (s) { return s.pid && !prodMap[s.pid]; });
    var dupPhones = {};
    custs.forEach(function (c) { var ph = String(c.phone || '').replace(/\D/g, ''); if (ph.length > 5) dupPhones[ph] = (dupPhones[ph] || 0) + 1; });
    var dupPhoneN = Object.keys(dupPhones).filter(function (k) { return dupPhones[k] > 1; }).length;

    var issues = [
      { n: 'منتجات بدون تكلفة', c: noCost.length, w: 2 },
      { n: 'منتجات بدون باركود', c: noBarcode.length, w: 1 },
      { n: 'منتجات بدون سعر بيع', c: noPrice.length, w: 3 },
      { n: 'أسماء منتجات مكررة', c: dupNames.length, w: 1 },
      { n: 'مخزون سالب', c: negStock.length, w: 3 },
      { n: 'سجلّات بيع غير سليمة', c: salesBad.length, w: 3 },
      { n: 'فواتير لصنف محذوف', c: orphan.length, w: 1 },
      { n: 'عملاء بأرقام مكررة', c: dupPhoneN, w: 1 }
    ];
    var penalty = 0;
    issues.forEach(function (x) { penalty += Math.min(18, x.c * x.w); });
    var score = Math.max(0, Math.min(100, 100 - penalty));

    return {
      now: now, s30: s30.length, s90: s90.length, revenue90: revenue90, avgBasket: avgBasket,
      products: products, q30: q30, q90: q90, dead: dead, deadValue: deadValue, stockValue: stockValue,
      belowCost: belowCost, lowMargin: lowMargin, outOfStock: outOfStock, lowStock: lowStock,
      noCost: noCost, noBarcode: noBarcode, noPrice: noPrice, negStock: negStock, dupNames: dupNames,
      best: best, overstock: overstock, topCust: topCust, dormant: dormant,
      recv: recv, recvN: recvN, pay: pay, payN: payN,
      bestDow: bestDow, dowVal: dow[bestDow], issues: issues, score: score
    };
  }

  /* ---------- شاشة صحة البيانات ---------- */
  function healthBody() {
    if (typeof UN !== 'undefined' && !UN) {
      return '<div class="card empty">🔒 صحة البيانات للمالك فقط<br><br><button class="btn" id="unl">فتح بكلمة السر</button></div>';
    }
    var A = analyze();
    var dataBytes = 0;
    try { dataBytes = new Blob([JSON.stringify(S)]).size; } catch (e) { dataBytes = JSON.stringify(S).length; }
    var im = imgBytes();
    var legacyN = 0, userN = 0, pinLegacy = 0;
    (S.users || []).forEach(function (u) { if (u && u.ph) { userN++; if (!(window.PW && PW.isModern(u.ph))) legacyN++; } });
    (S.emps || []).forEach(function (e) { if (e && e.pin && !(window.PW && PW.isModern(e.pin))) pinLegacy++; });
    var swOn = false;
    try { swOn = !!(navigator.serviceWorker && navigator.serviceWorker.controller); } catch (e) {}
    var cloudOn = false;
    try { cloudOn = (typeof FB !== 'undefined' && FB && FB.ready); } catch (e) {}
    var slim = num(window.__mdxSlim);
    var lastBk = num(S.lastBk);
    var grade = A.score >= 85 ? ['ok', 'ممتازة'] : A.score >= 65 ? ['warn', 'مقبولة'] : ['bad', 'تحتاج تصحيح'];

    var scoreColor = A.score >= 85 ? 'var(--ok)' : A.score >= 65 ? 'var(--warn)' : 'var(--bad)';

    function row(label, value, cls) {
      return '<div class="lr"><span>' + label + '</span><b class="' + (cls || '') + '">' + value + '</b></div>';
    }
    function issueRows() {
      return A.issues.map(function (x) {
        var cls = x.c === 0 ? 'ok' : (x.w >= 3 ? 'bad' : 'warn');
        return row(esc(x.n), x.c === 0 ? 'سليم ✅' : ar(x.c), cls);
      }).join('');
    }
    function listBlock(title, arr, render, empty) {
      return '<div style="margin-top:10px"><b style="font-size:13px">' + title + '</b>' +
        (arr.length ? '<div class="tw" style="margin-top:6px"><table><tbody>' + arr.map(render).join('') + '</tbody></table></div>'
          : '<div class="mut" style="font-size:12px;margin-top:4px">' + (empty || 'لا يوجد') + '</div>') + '</div>';
    }

    return '<div class="card" style="border-color:' + scoreColor + '">' +
      '<div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">' +
      '<b>🩺 مركز صحة البيانات</b><span class="mut" style="font-size:12px">Magd ERP v2.0.0</span></div>' +
      '<div class="row" style="gap:14px;align-items:center;margin-top:10px;flex-wrap:wrap">' +
      '<div style="text-align:center;min-width:104px"><div style="font-size:34px;font-weight:800;color:' + scoreColor + ';line-height:1">' + ar(A.score) + '</div><div class="mut" style="font-size:12px">من 100 · <b class="' + grade[0] + '">' + grade[1] + '</b></div></div>' +
      '<div style="flex:1;min-width:190px">' +
      row('حجم البيانات', sz(dataBytes)) +
      row('صور المنتجات', ar(im.count) + ' صورة · ' + mb(im.bytes), im.bytes > 900000 ? 'bad' : '') +
      row('قيمة المخزون', money(A.stockValue)) +
      row('مبيعات آخر 90 يوم', money(A.revenue90)) +
      '</div></div>' +
      '<div class="mut" style="font-size:11px;margin-top:8px">آخر نسخة احتياطية: ' + (lastBk ? new Date(lastBk).toLocaleString('ar-EG') : 'غير معروفة') + '</div>' +
      '<div class="row" style="gap:8px;margin-top:12px;flex-wrap:wrap">' +
      '<button class="btn sm" id="hcRef">🔄 تحديث</button>' +
      '<button class="btn g sm" id="hcBk">⬇️ نسخة احتياطية</button>' +
      '<button class="btn g sm" id="hcImg">🖼️ ضغط الصور</button>' +
      '<button class="btn g sm" id="hcCsv">📤 تصدير CSV</button>' +
      '<button class="btn g sm" id="hcBc">🏷️ باركود وملصقات</button>' +
      '<button class="btn g sm" id="hcWa">📲 حملة واتساب</button>' +
      '<button class="btn g sm" id="hcSync">🔗 ربط الأجهزة</button>' +
      '</div></div>' +

      /* التخزين */
      '<div class="card"><b>💾 التخزين والمساحة</b>' +
      '<div class="mut" style="font-size:12px;margin-top:4px">البيانات محفوظة في المتصفح (localStorage). الحد العملي ~5 ميجا؛ لو قربت من الحد ممكن يفشل الحفظ.</div>' +
      '<div style="height:10px;background:var(--bd);border-radius:6px;margin-top:10px;overflow:hidden"><div id="hcBar" style="height:100%;width:' + Math.min(100, Math.round(dataBytes / 5242880 * 100)) + '%;background:' + (dataBytes > 3670016 ? 'var(--bad)' : dataBytes > 2621440 ? 'var(--warn)' : 'var(--ok)') + '"></div></div>' +
      '<div class="mut" style="font-size:12px;margin-top:6px" id="hcQuota">المستخدم تقريباً: ' + mb(dataBytes) + ' من ~5 MB</div>' +
      (im.bytes > 700000 ? '<div class="warn" style="font-size:12px;margin-top:8px">⚠️ الصور بتاخد ' + mb(im.bytes) + ' — اضغط «ضغط الصور» لتقليل الحجم مع الحفاظ على الجودة.</div>' : '') +
      (im.top.length ? listBlock('أكبر الصور', im.top, function (x) { return '<tr><td>' + esc(x.name) + '</td><td>' + ar(Math.round(x.size / 1024)) + ' KB</td></tr>'; }) : '') +
      '<div id="hcIdbBox" style="margin-top:10px;padding-top:10px;border-top:1px dashed var(--bd)">' +
      '<b style="font-size:13px">🗄️ نسخة IndexedDB (مساحة أوسع)</b>' +
      '<div class="mut" style="font-size:12px;margin-top:4px" id="hcIdbTxt">جاري الفحص…</div>' +
      '<div class="row" style="gap:6px;margin-top:8px;flex-wrap:wrap">' +
      '<button class="btn g sm" id="hcIdbSave">💾 حفظ الآن</button>' +
      '<button class="btn g sm" id="hcIdbExport">⬇️ تصدير</button>' +
      '<button class="btn g sm" id="hcIdbRestore">♻️ استعادة</button>' +
      '</div></div>' +
      '</div>' +

      /* جودة البيانات */
      '<div class="card"><b>🧹 جودة البيانات</b><div class="mut" style="font-size:12px;margin-top:4px">كل بند ناقص بيأثر على دقة التقارير والأرباح.</div>' +
      '<div style="margin-top:10px">' + issueRows() + '</div>' +
      (A.dupNames.length ? '<div class="mut" style="font-size:11px;margin-top:6px">أمثلة أسماء مكررة: ' + esc(A.dupNames.slice(0, 4).join(' · ')) + '</div>' : '') +
      '</div>' +

      /* المخزون */
      '<div class="card"><b>📦 رؤى المخزون</b>' +
      row('رأس مال راكد (بدون بيع 90 يوم)', money(A.deadValue), A.deadValue > A.stockValue * 0.3 ? 'bad' : 'warn') +
      row('عدد الأصناف الراكدة', ar(A.dead.length)) +
      row('أصناف بسعر أقل من التكلفة', ar(A.belowCost.length), A.belowCost.length ? 'bad' : 'ok') +
      row('هامش ربح ضعيف (<10%)', ar(A.lowMargin.length), A.lowMargin.length ? 'warn' : 'ok') +
      row('نواقص مطلوبة (خلصت وبتتباع)', ar(A.outOfStock.length), A.outOfStock.length ? 'warn' : 'ok') +
      row('وصلت للحد الأدنى', ar(A.lowStock.length)) +
      listBlock('أعلى الأصناف مبيعاً (30 يوم)', A.best, function (x) {
        return '<tr><td>' + esc(x.p.name) + '</td><td>' + ar(x.q) + ' قطعة</td><td>' + money(x.r) + '</td></tr>';
      }, 'لا مبيعات في آخر 30 يوم') +
      listBlock('أصناف راكدة بأعلى قيمة', A.dead.slice().sort(function (a, b) { return num(b.stock) * num(b.cost) - num(a.stock) * num(a.cost); }).slice(0, 6), function (p) {
        return '<tr><td>' + esc(p.name) + '</td><td>' + ar(num(p.stock)) + ' × ' + money(p.cost) + '</td><td>' + money(num(p.stock) * num(p.cost)) + '</td></tr>';
      }) +
      listBlock('مخزون زائد (تغطية > 8 أشهر)', A.overstock, function (x) {
        return '<tr><td>' + esc(x.p.name) + '</td><td>مخزون ' + ar(num(x.p.stock)) + '</td><td>تغطية ' + ar(Math.round(x.cover / 30)) + ' شهر</td></tr>';
      }) +
      '<div class="row" style="gap:8px;margin-top:10px;flex-wrap:wrap"><button class="btn g sm" id="hcAge">⏳ تقرير أعمار المخزون + التكلفة</button></div>' +
      '</div>' +

      /* التسويق */
      '<div class="card"><b>📣 رؤى تسويقية</b>' +
      row('متوسط الفاتورة (90 يوم)', money(A.avgBasket), A.avgBasket < 50 ? 'warn' : '') +
      row('عدد فواتير 90 يوم', ar(A.s90)) +
      row('ديون لي (عملاء)', money(A.recv) + ' · ' + ar(A.recvN) + ' عميل', A.recv > 0 ? 'warn' : 'ok') +
      row('ديون عليّ (موردين/محافظ)', money(A.pay) + ' · ' + ar(A.payN), A.pay > 0 ? 'warn' : 'ok') +
      row('أفضل يوم في الأسبوع', ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'][A.bestDow] + ' · ' + money(A.dowVal)) +
      listBlock('أفضل العملاء (90 يوم)', A.topCust, function (x) {
        return '<tr><td>' + esc(x.c.name) + '</td><td>' + ar(x.n) + ' فاتورة</td><td>' + money(x.r) + '</td></tr>';
      }, 'لا مشتريات مسجّلة') +
      (A.dormant.length ? '<div class="warn" style="font-size:12px;margin-top:8px">💤 ' + ar(A.dormant.length) + ' عميل لم يشترِ من 60 يوم — حمّلة رسائل واتساب جاهزة بضغطة.</div>' : '') +
      '<div class="row" style="gap:8px;margin-top:10px;flex-wrap:wrap">' +
      '<button class="btn g sm" id="hcWa2">📲 حملة إعادة تنشيط</button>' +
      '<button class="btn g sm" id="hcWaDebt">💳 تذكير الديون واتساب</button>' +
      '<button class="btn g sm" id="hcWaVip">💛 VIP / وصول جديد</button>' +
      '<button class="btn g sm" id="hcWa2nd">🎁 زيارة ثانية</button>' +
      '</div>' +
      (A.recv > 0 ? '<div class="mut" style="font-size:12px;margin-top:6px">💡 تحصيل ' + money(A.recv) + ' من العملاء بيحسّن السيولة فوراً.</div>' : '') +
      '</div>' +

      /* الأمان والمزامنة */
      '<div class="card"><b>🔐 الأمان والمزامنة</b>' +
      row('تشفير كلمات السر', legacyN + pinLegacy ? '<span class="warn">' + ar(legacyN + pinLegacy) + ' قديمة (تترقّى عند الدخول)</span>' : '<span class="ok">PBKDF2 مُفعّل</span>') +
      row('عدد الحسابات', ar(userN)) +
      row('قفل المدير', (typeof S !== 'undefined' && S.pw) ? '<span class="ok">مُفعّل</span>' : '<span class="bad">غير مُفعّل</span>') +
      row('Service Worker (أوفلاين)', swOn ? '<span class="ok">نشط</span>' : '<span class="warn">غير نشط</span>') +
      row('Firebase', cloudOn ? '<span class="ok">متصل</span>' : '<span class="mut">غير متصل</span>') +
      (slim ? '<div class="warn" style="font-size:12px;margin-top:8px">ℹ️ آخر رفع سحابي كان مصغّراً (بدون صور) عشان يعدّي حد Firebase. الصور تفضل على الجهاز الأصلي.</div>' : '') +
      '<div class="mut" style="font-size:11px;margin-top:8px">تنبيه: من يملك الجهاز ويفتحه يمكنه التبديل لوضع المدير — القفل يمنع الاطلاع السريع فقط. استخدم PIN للجهاز نفسه.</div>' +
      '</div>' +

      /* ROI / أفكار تطوير */
      '<div class="card"><b>🧭 أولويات التحسين المقترحة</b>' +
      '<div class="mut" style="font-size:12px;margin-top:4px">مرتبة حسب الأثر على الفلوس والدقة:</div>' +
      '<ol style="font-size:13px;margin:8px 0 0;padding-inline-start:18px">' +
      (A.belowCost.length ? '<li class="bad">صحّح ' + ar(A.belowCost.length) + ' صنف بسعر أقل من التكلفة (خسارة مباشرة).</li>' : '') +
      (A.deadValue > 0 ? '<li class="warn">حرّك المخزون الراكد بقيمة ' + money(A.deadValue) + ' بعروض أو باقات.</li>' : '') +
      (A.noBarcode.length ? '<li>اضغط «🏷️ باركود وملصقات» لتوليد وطباعة باركود لـ ' + ar(A.noBarcode.length) + ' صنف ناقص.</li>' : '') +
      (A.recv > 0 ? '<li>تابع تحصيل ' + money(A.recv) + ' من العملاء.</li>' : '') +
      (im.bytes > 700000 ? '<li>اضغط الصور لتقليل حجم النسخ والرفع السحابي.</li>' : '') +
      '<li>فعّل المزامنة السحابية مع تقليل حجم البيانات لتفادي حد 1 ميجا.</li>' +
      '</ol></div>';
  }

  function healthCtl() {
    var g = function (id) { return document.getElementById(id); };
    if (g('hcRef')) g('hcRef').onclick = function () { render(); };
    if (g('hcBk')) g('hcBk').onclick = function () {
      try {
        S.lastBk = Date.now();
        dl('magd-backup-' + new Date().toISOString().slice(0, 10) + '.json', new Blob([JSON.stringify(S)], { type: 'application/json' }));
        if (typeof save === 'function') save();
        toast('تم تنزيل نسخة احتياطية ✅');
      } catch (e) { toast('تعذر النسخ: ' + (e.message || e)); }
    };
    if (g('hcSync')) g('hcSync').onclick = function () { try { go('tools'); TOOL = 'sync'; render(); } catch (e) { try { toast('افتح الأدوات → ربط الأجهزة'); } catch (_) {} } };
    if (g('hcBc')) g('hcBc').onclick = function () { try { go('tools'); TOOL = 'bc'; render(); } catch (e) {} };
    if (g('hcWa')) g('hcWa').onclick = function () { try { openCampaign('dormant'); } catch (e) { try { toast('تعذر فتح الحملة'); } catch (_) {} } };
    if (g('hcWa2')) g('hcWa2').onclick = function () { try { openCampaign('dormant'); } catch (e) {} };
    if (g('hcWaDebt')) g('hcWaDebt').onclick = function () { try { openCampaign('debt'); } catch (e) {} };
    if (g('hcWaVip')) g('hcWaVip').onclick = function () { try { openCampaign('all'); var s=document.getElementById('cwaSrc'), t=document.getElementById('cwaTpl'); if(s&&t){s.value='all';t.value='vip';t.onchange();} } catch (e) {} };
    if (g('hcWa2nd')) g('hcWa2nd').onclick = function () { try { openCampaign('all'); var s=document.getElementById('cwaSrc'), t=document.getElementById('cwaTpl'); if(s&&t){s.value='all';t.value='second';t.onchange();} } catch (e) {} };
    if (g('hcImg')) g('hcImg').onclick = function () { compressAll(); };
    if (g('hcCsv')) g('hcCsv').onclick = function () { exportCsv(); };
    if (g('hcAge')) g('hcAge').onclick = function () { try { go('tools'); TOOL = 'age'; render(); } catch (e) {} };

    /* حالة IndexedDB */
    function fillIdb() {
      try {
        if (!window.mdxStore) { var t0 = g('hcIdbTxt'); if (t0) t0.innerHTML = '<span class="warn">وحدة IndexedDB لم تُحمّل</span>'; return; }
        window.mdxStore.info().then(function (I) {
          var t = g('hcIdbTxt');
          if (!t || !I) return;
          if (!I.supported) { t.innerHTML = '<span class="bad">IndexedDB غير متاح في هذا المتصفح</span>'; return; }
          var parts = [];
          if (I.hasRecord) {
            parts.push('<span class="ok">مفعّلة</span>');
            if (I.lastAt || I.lastSavedAt) parts.push('آخر حفظ: ' + new Date(I.lastAt || I.lastSavedAt).toLocaleString('ar-EG'));
            if (I.bytes) parts.push('حجم النسخة: ' + sz(I.bytes));
          } else {
            parts.push('<span class="warn">لا توجد نسخة بعد</span>');
          }
          if (I.localSlim) parts.push('<span class="warn">localStorage مصغّر (بدون صور) — الاستعادة من IndexedDB</span>');
          if (I.err) parts.push('<span class="bad">' + esc(I.err) + '</span>');
          t.innerHTML = parts.join(' · ');
        }).catch(function () {});
      } catch (e) {}
    }
    fillIdb();
    if (g('hcIdbSave')) g('hcIdbSave').onclick = function () {
      try {
        if (!window.mdxStore) { toast('IndexedDB غير متاح'); return; }
        window.mdxStore.writeNow().then(function (ok) { toast(ok ? 'تم الحفظ في IndexedDB ✅' : 'تعذر الحفظ في IndexedDB'); fillIdb(); });
      } catch (e) {}
    };
    if (g('hcIdbExport')) g('hcIdbExport').onclick = function () { try { if (window.mdxStore) window.mdxStore.exportBackup(); } catch (e) {} };
    if (g('hcIdbRestore')) g('hcIdbRestore').onclick = function () {
      try {
        if (!window.mdxStore) { toast('IndexedDB غير متاح'); return; }
        if (!confirm('استعادة البيانات الكاملة من IndexedDB؟ ده هيستبدل البيانات المعروضة حالياً بالنسخة المحفوظة.')) return;
        window.mdxStore.restore().then(function () { fillIdb(); });
      } catch (e) {}
    };

    /* مساحة التخزين التقديرية */
    try {
      if (navigator.storage && navigator.storage.estimate) {
        navigator.storage.estimate().then(function (st) {
          var el = g('hcQuota');
          if (!el || !st || !st.quota) return;
          var used = st.usage || 0;
          el.textContent = 'مستخدم من المتصفح: ' + mb(used) + ' من ' + mb(st.quota) + ' (تقديري)';
          var bar = g('hcBar');
          if (bar) bar.style.width = Math.min(100, Math.round(used / st.quota * 100)) + '%';
        }).catch(function () {});
      }
    } catch (e) {}
  }

  function exportCsv() {
    try {
      var A = analyze();
      var rows = [['الاسم', 'الباركود', 'التكلفة', 'السعر', 'الهامش%', 'المخزون', 'الحد الأدنى', 'مبيعات 30 يوم', 'الحالة']];
      (S.products || []).forEach(function (p) {
        var cost = num(p.cost), price = num(p.price), st = num(p.stock), mn = num(p.min);
        var margin = price > 0 ? ((price - cost) / price * 100) : 0;
        var stt = [];
        if (!(cost > 0)) stt.push('بدون تكلفة');
        if (!String(p.barcode || '').trim()) stt.push('بدون باركود');
        if (st < 0) stt.push('مخزون سالب');
        if (price > 0 && price < cost) stt.push('أقل من التكلفة');
        if (st <= mn) stt.push('تحت الحد');
        if ((A.q30[p.id] || 0) <= 0 && st > 0) stt.push('راكد');
        rows.push([p.name || '', p.barcode || '', cost, price, Math.round(margin * 10) / 10, st, mn, A.q30[p.id] || 0, stt.join(' · ')]);
      });
      csvOut(rows, 'magd-health-' + new Date().toISOString().slice(0, 10) + '.csv');
      toast('تم تصدير CSV ✅');
    } catch (e) { toast('تعذر التصدير: ' + (e.message || e)); }
  }

  /* ---------- حملات واتساب ---------- */
  function waPhone(c) {
    var p = String((c && c.phone) || '').replace(/\D/g, '').replace(/^0/, '20');
    return p.length >= 11 ? p : '';
  }
  function waLink(text, ph) {
    try { if (typeof wa === 'function') return wa(text, ph); } catch (e) {}
    return 'https://wa.me/' + String(ph || '').replace(/\D/g, '') + '?text=' + encodeURIComponent(text);
  }
  function lastSaleMap() {
    var m = {};
    (S.sales || []).forEach(function (s) { if (s && s.cid) m[s.cid] = Math.max(m[s.cid] || 0, num(s.date)); });
    return m;
  }
  function custDebt(id) { try { if (typeof debt === 'function') return num(debt(id)); } catch (e) {} var c = (S.customers || []).find(function (x) { return x.id === id; }); return num(c && c.bal); }

  var WA_TPL = {
    react: 'أهلاً {name} 👋\nوحشتنا في {shop}! وصلنا جديد يناسب ذوقك. تحبي أبعتلك الصور؟ 🌟',
    offer: 'أهلاً {name} 👋\nعرض خاص من {shop} لفترة محدودة على مجموعة مختارة. لو تحب نجهّزلك طلبك ابعتلنا 🛍️',
    vip: 'أهلاً {name} 💛\nلأنك من عميلات {shop} المميزين، حابين نبلغك الأول بوصول الجديد قبل الكل. تحبي تشوفيه؟',
    second: 'أهلاً {name} 👋\nشكراً لزيارتك {shop}! حابين نرحب بيكي تاني — ليكي مفاجأة بسيطة على الزيارة الجاية خلال 14 يوم 🎁',
    thanks: 'شكراً يا {name} على طلبك من {shop} 🌸\nلو احتجتي أي مساعدة في المقاس أو الاستبدال إحنا معاكِ. يسعدنا رأيك كمان.',
    review: 'أهلاً {name} 👋\nإيه رأيك في قطعتك من {shop}؟ رأيك/صورتك تهمنا جداً وتساعد بنات تانية تختار. ولو في أي ملاحظة قوليلنا فوراً.',
    debt: 'أهلاً {name}،\nتذكير ودّي بمتبقي {amount} من حسابك في {shop}. شكراً لتعاملك معنا 🌸',
    custom: ''
  };

  function openCampaign(preSrc) {
    var A = analyze();
    var last = lastSaleMap();
    var old = document.getElementById('cwaov');
    if (old) { try { old.remove(); } catch (e) {} }

    var o = document.createElement('div');
    o.id = 'cwaov';
    o.className = 'ov';
    o.innerHTML = '<div class="card" style="max-width:760px;width:96vw;max-height:92vh;overflow:auto">' +
      '<div class="top"><b>📲 حملة واتساب</b><button type="button" class="btn g sm" id="cwax">✕</button></div>' +
      '<div class="mut" style="font-size:12px;margin-top:4px">واتساب لا يسمح بالإرسال التلقائي — كل زر يفتح المحادثة برسالة جاهزة، وأنت تضغط إرسال. الأرقام من ملف العملاء.</div>' +
      '<div class="row" style="gap:8px;margin-top:10px;flex-wrap:wrap">' +
      '<select id="cwaSrc" style="flex:1;min-width:150px"><option value="dormant">😴 عملاء خاملين (60+ يوم)</option><option value="all">👥 كل العملاء بأرقام</option><option value="debt">💳 عليهم دين</option></select>' +
      '<select id="cwaTpl" style="flex:1;min-width:170px"><option value="react">إعادة تنشيط (خاملين)</option><option value="vip">VIP / وصول جديد</option><option value="second">زيارة ثانية + مفاجأة</option><option value="thanks">شكر بعد الشراء</option><option value="review">طلب رأي/صورة (UGC)</option><option value="offer">عرض/خصم</option><option value="debt">تذكير دين</option><option value="custom">رسالة مخصصة</option></select>' +
      '</div>' +
      '<label style="margin-top:8px">نص الرسالة (استخدم {name} و{shop} و{amount})' +
      '<textarea id="cwaText" style="min-height:88px;width:100%;margin-top:4px"></textarea></label>' +
      '<div class="row" style="justify-content:space-between;align-items:center;margin-top:8px;flex-wrap:wrap;gap:6px">' +
      '<b style="font-size:13px">المستلمون: <span id="cwaN">0</span></b>' +
      '<div class="row" style="gap:6px"><button class="btn g sm" type="button" id="cwaCopy">📋 نسخ الأرقام</button><button class="btn g sm" type="button" id="cwaCsv">⬇️ CSV</button></div>' +
      '</div>' +
      '<div class="tw" style="margin-top:6px;max-height:40vh;overflow:auto"><table><thead><tr><th>العميل</th><th>آخر شراء</th><th>دين</th><th style="width:84px">إرسال</th></tr></thead><tbody id="cwaRows"></tbody></table></div>' +
      '<div class="mut" style="font-size:11px;margin-top:8px">💡 ابدأ بأصحاب أعلى قيمة/أقدم زيارة. لا ترسل أكتر من رسالة لكل عميل في الأسبوع.</div>' +
      '</div>';
    document.body.appendChild(o);

    var src = o.querySelector('#cwaSrc'), tpl = o.querySelector('#cwaTpl'), ta = o.querySelector('#cwaText');
    var rowsEl = o.querySelector('#cwaRows'), nEl = o.querySelector('#cwaN');
    var current = [];

    function build() {
      var s = src.value;
      var list;
      if (s === 'debt') {
        list = (S.customers || []).filter(function (c) { return c && c.id && waPhone(c) && custDebt(c.id) > 0; });
        list.sort(function (a, b) { return custDebt(b.id) - custDebt(a.id); });
      } else if (s === 'all') {
        list = (S.customers || []).filter(function (c) { return c && waPhone(c); });
      } else {
        list = A.dormant.filter(function (c) { return c && waPhone(c); });
        if (!list.length) list = (S.customers || []).filter(function (c) { return c && waPhone(c); });
      }
      current = list;
      nEl.textContent = ar(list.length);
      rowsEl.innerHTML = list.map(function (c) {
        var d = custDebt(c.id), l = last[c.id] || 0;
        return '<tr data-cid="' + esc(c.id) + '">' +
          '<td><b>' + esc(c.name || 'عميل') + '</b><div class="mut" style="font-size:11px;direction:ltr">' + esc(waPhone(c)) + '</div></td>' +
          '<td style="font-size:12px">' + (l ? new Date(l).toLocaleDateString('ar-EG') : '—') + '</td>' +
          '<td class="' + (d > 0 ? 'warn' : 'mut') + '">' + (d > 0 ? money(d) : '—') + '</td>' +
          '<td><button class="btn g sm" type="button" data-cwasend="' + esc(c.id) + '">📲 إرسال</button></td>' +
          '</tr>';
      }).join('') || '<tr><td colspan="4" class="empty">لا يوجد عملاء بأرقام هواتف في هذه القائمة</td></tr>';
      rowsEl.querySelectorAll('[data-cwasend]').forEach(function (b) {
        b.onclick = function () {
          var c = current.find(function (x) { return x.id === b.dataset.cwasend; });
          if (!c) return;
          var d = custDebt(c.id);
          var txt = String(ta.value || '')
            .split('{name}').join(c.name || 'عميل')
            .split('{shop}').join(S.shop || 'المحل')
            .split('{amount}').join(money(d));
          try { window.open(waLink(txt, waPhone(c)), '_blank', 'noopener'); } catch (e) { try { toast('تعذر فتح واتساب'); } catch (_) {} }
          b.textContent = '✅ تم';
          b.disabled = true;
        };
      });
    }

    function applyTpl() { ta.value = WA_TPL[tpl.value] || ''; build(); }
    src.onchange = build;
    tpl.onchange = applyTpl;
    o.querySelector('#cwax').onclick = function () { try { o.remove(); } catch (e) {} };
    o.onclick = function (e) { if (e.target === o) { try { o.remove(); } catch (x) {} } };

    o.querySelector('#cwaCopy').onclick = function () {
      var txt = current.map(function (c) { return waPhone(c); }).filter(Boolean).join('\n');
      try {
        navigator.clipboard.writeText(txt).then(function () { toast('تم نسخ ' + current.length + ' رقم ✅'); });
      } catch (e) { try { toast('تعذر النسخ'); } catch (_) {} }
    };
    o.querySelector('#cwaCsv').onclick = function () {
      var rows = [['العميل', 'الهاتف', 'آخر شراء', 'الدين']];
      current.forEach(function (c) {
        var l = last[c.id] || 0;
        rows.push([c.name || '', waPhone(c), l ? new Date(l).toISOString().slice(0, 10) : '', custDebt(c.id)]);
      });
      csvOut(rows, 'magd-wa-campaign-' + new Date().toISOString().slice(0, 10) + '.csv');
      toast('تم تصدير قائمة الحملة ✅');
    };

    tpl.value = (preSrc === 'debt') ? 'debt' : 'react';
    src.value = preSrc === 'debt' ? 'debt' : preSrc === 'all' ? 'all' : 'dormant';
    applyTpl();
  }

  function shrink(u, max, q) {
    return new Promise(function (res) {
      if (!u || typeof u !== 'string' || u.indexOf('data:') !== 0) return res(u);
      var im = new Image();
      im.onload = function () {
        try {
          var w = im.naturalWidth || im.width, h = im.naturalHeight || im.height;
          if (Math.max(w, h) <= max && u.length < 80000) return res(u);
          var k = Math.min(1, max / Math.max(w, h));
          var c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
          var x = c.getContext('2d');
          x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height);
          x.drawImage(im, 0, 0, c.width, c.height);
          var out = c.toDataURL('image/jpeg', q);
          res(out.length < u.length ? out : u);
        } catch (e) { res(u); }
      };
      im.onerror = function () { res(u); };
      im.src = u;
    });
  }

  async function compressAll() {
    if (!confirm('هننزّل نسخة احتياطية كاملة الأول، وبعدها نضغط صور المنتجات والشعارات الأكبر من 360px. تقدر توقف؟')) return;
    try {
      S.lastBk = Date.now();
      dl('magd-backup-' + new Date().toISOString().slice(0, 10) + '.json', new Blob([JSON.stringify(S)], { type: 'application/json' }));
    } catch (e) {}
    await new Promise(function (r) { setTimeout(r, 500); });
    var changed = 0, before = imgBytes().bytes;
    var i;
    for (i = 0; i < (S.products || []).length; i++) {
      var p = S.products[i];
      if (p && p.img) {
        var o = await shrink(p.img, 360, 0.72);
        if (o && o !== p.img && o.length < p.img.length * 0.94) { p.img = o; changed++; }
      }
    }
    for (i = 0; i < (S.companies || []).length; i++) {
      var c = S.companies[i];
      if (c && c.logo) {
        var o2 = await shrink(c.logo, 360, 0.75);
        if (o2 && o2 !== c.logo && o2.length < c.logo.length * 0.94) { c.logo = o2; changed++; }
      }
    }
    if (typeof save === 'function') save();
    var after = imgBytes().bytes;
    if (changed) {
      try { logA('ضغط صور: ' + changed + ' صورة · توفير ' + Math.max(0, Math.round((before - after) / 1024)) + ' KB'); } catch (e) {}
      toast('تم ضغط ' + changed + ' صورة · توفير ' + Math.max(0, Math.round((before - after) / 1024)) + ' KB ✅');
    } else {
      toast('لا توجد صور تحتاج ضغط 👍');
    }
    render();
  }

  /* ---------- تسجيل الأداة والواجهة ---------- */
  try {
    var has = TL2.some(function (t) { return t && t[0] === 'health'; });
    if (!has) TL2.push(['health', '🩺', 'صحة البيانات']);
  } catch (e) {}

  try {
    var _tb = toolBody;
    toolBody = function (k) {
      if (k === 'health') {
        try { return healthBody(); }
        catch (e) { return '<div class="card bad">خطأ في صحة البيانات: ' + esc(e && e.message || e) + '</div>'; }
      }
      return _tb.apply(this, arguments);
    };
  } catch (e) {}

  try {
    var _tc = toolCtl;
    toolCtl = function (k) {
      if (k === 'health') {
        try { healthCtl(); } catch (e) { try { console.error('healthCtl', e); } catch (_) {} }
        return;
      }
      return _tc.apply(this, arguments);
    };
  } catch (e) {}

  /* تصدير للتشخيص */
  try { window.mdxHealth = { analyze: analyze, body: healthBody, ctl: healthCtl, compressAll: compressAll, exportCsv: exportCsv, openCampaign: openCampaign }; } catch (e) {}
})();

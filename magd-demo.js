/* ============================================================
   Magd ERP v2.3.0 — magd-demo.js
   إضافات v2.3.0:
   - وضع بيانات تجريبية واقعية بضغطة زر (مع نسخة احتياطية قبلها واستعادة)
   - طباعة فاتورة حرارية تجريبية / سريعة (58mm / 80mm)
   - إقفال وردية سريع مع حساب العجز/الزيادة وتقرير واتساب للمالك
   - عارض سجل الأخطاء التشخيصي (للمطور/المالك)
   ============================================================ */
(function () {
  'use strict';
  if (typeof S === 'undefined' || typeof TL2 === 'undefined') return;

  var PRE_DEMO_KEY = 'shop_pre_demo_backup_v2';
  var DEMO_FLAG = 'shop_is_demo_v2';

  function esc2(s) {
    try { return esc(s); } catch (e) {
      return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
      });
    }
  }
  function isDemo() {
    try { return localStorage.getItem(DEMO_FLAG) === '1'; } catch (e) { return false; }
  }
  function hasBackup() {
    try { return !!localStorage.getItem(PRE_DEMO_KEY); } catch (e) { return false; }
  }
  function isEmptyStore() {
    return !(S.products && S.products.length) && !(S.sales && S.sales.length) && !(S.customers && S.customers.length);
  }
  function money(v) {
    try { if (window.MDX && window.MDX.moneyLat) return window.MDX.moneyLat(v); } catch (e) {}
    return (Math.round((Number(v) || 0) * 100) / 100).toLocaleString('en-US') + ' ج';
  }
  function toastSafe(msg) {
    try { if (typeof toast === 'function') { toast(msg); return; } } catch (e) {}
    try { alert(msg); } catch (e) {}
  }

  function loadDemoData() {
    try {
      if (!isDemo()) {
        localStorage.setItem(PRE_DEMO_KEY, JSON.stringify(S));
      }
      var now = Date.now();
      var DAY = 86400000;
      var co1 = 'co-main', co2 = 'co-elec';

      var companies = [
        { id: co1, name: 'المجد للمستلزمات', color: '#0f766e', active: true, goal: 45000, phone: '01000000001' },
        { id: co2, name: 'المجد للدفع الإلكتروني', color: '#2563eb', active: true, goal: 12000, phone: '01000000002' }
      ];
      var products = [
        { id: 'dm-p1', co: co1, name: 'شاحن أصلي 25W', cat: 'شواحن', barcode: 'MGD100001', cost: 160, price: 250, wprice: 215, stock: 24, min: 6 },
        { id: 'dm-p2', co: co1, name: 'كابل Type-C مضفّر 1م', cat: 'كابلات', barcode: 'MGD100002', cost: 35, price: 75, wprice: 55, stock: 4, min: 10 },
        { id: 'dm-p3', co: co1, name: 'سماعة بلوتوث TWS', cat: 'سماعات', barcode: 'MGD100003', cost: 280, price: 420, wprice: 360, stock: 12, min: 4 },
        { id: 'dm-p4', co: co1, name: 'اسكرينة زجاج 9D', cat: 'إكسسوارات', barcode: 'MGD100004', cost: 12, price: 40, wprice: 25, stock: 3, min: 15 },
        { id: 'dm-p5', co: co1, name: 'جراب سيليكون شفاف', cat: 'جرابات', barcode: 'MGD100005', cost: 20, price: 55, wprice: 35, stock: 38, min: 10 },
        { id: 'dm-p6', co: co1, name: 'باور بنك 10000mAh', cat: 'باور بنك', barcode: 'MGD100006', cost: 310, price: 460, wprice: 400, stock: 9, min: 3 },
        { id: 'dm-p7', co: co1, name: 'حامل موبايل سيارة', cat: 'إكسسوارات', barcode: 'MGD100007', cost: 65, price: 110, wprice: 85, stock: 20, min: 5 },
        { id: 'dm-p8', co: co1, name: 'فلاشة USB 64GB', cat: 'تخزين', barcode: 'MGD100008', cost: 110, price: 165, wprice: 140, stock: 16, min: 5 },
        { id: 'dm-p9', co: co1, name: 'ماوس لاسلكي صامت', cat: 'كمبيوتر', barcode: 'MGD100009', cost: 95, price: 160, wprice: 130, stock: 28, min: 4 },
        { id: 'dm-p10', co: co1, name: 'كابل HDMI 2م', cat: 'كابلات', barcode: 'MGD100010', cost: 45, price: 90, wprice: 65, stock: 30, min: 5 },
        { id: 'dm-p11', co: co1, name: 'ستاند مكتب معدن', cat: 'إكسسوارات', barcode: 'MGD100011', cost: 70, price: 125, wprice: 95, stock: 18, min: 4 },
        { id: 'dm-p12', co: co1, name: 'عدسة حماية كاميرا', cat: 'إكسسوارات', barcode: 'MGD100012', cost: 10, price: 30, wprice: 18, stock: 0, min: 10 }
      ];
      var customers = [
        { id: 'dm-c1', co: co1, name: 'أحمد محمود', phone: '01012345678', bal: 450 },
        { id: 'dm-c2', co: co1, name: 'سارة علي', phone: '01123456789', bal: 0 },
        { id: 'dm-c3', co: co1, name: 'محمد حسن', phone: '01234567890', bal: 1200 },
        { id: 'dm-c4', co: co1, name: 'منى إبراهيم', phone: '01511223344', bal: 0 },
        { id: 'dm-c5', co: co1, name: 'كريم طارق', phone: '01099887766', bal: 300 },
        { id: 'dm-c6', co: co1, name: 'هند سمير', phone: '01155667788', bal: 0 }
      ];
      var sales = [];
      var activeProducts = products.slice(0, 7);
      for (var i = 0; i < 48; i++) {
        var ageDays = i < 8 ? 0 : Math.floor((i * 0.9) + (i % 5));
        var p = activeProducts[i % activeProducts.length];
        var c = customers[i % customers.length];
        var qty = (i % 4 === 0) ? 2 : 1;
        var dt = now - ageDays * DAY - (i % 7) * 3600000;
        var isCredit = (i === 2 || i === 9 || i === 15);
        sales.push({
          id: 'dm-s' + i, co: co1, pid: p.id, name: p.name, qty: qty,
          price: p.price, cost: p.cost, date: dt,
          cid: (i % 3 === 0 || isCredit) ? c.id : '',
          credit: isCredit, pm: isCredit ? 'credit' : 'cash',
          br: 'main'
        });
      }
      var pt = [];
      var provs = ['فودافون كاش', 'إنستاباي', 'أورنج كاش', 'فوري'];
      for (var j = 0; j < 28; j++) {
        var amt = [500, 1000, 1500, 2000, 750, 300][j % 6];
        var fee = Math.round(amt * 0.015);
        var cost = Math.round(amt * 0.004);
        pt.push({
          id: 'dm-pt' + j, co: j % 3 === 0 ? co1 : co2,
          prov: provs[j % provs.length],
          kind: j % 2 === 0 ? 'تحويل' : 'سحب',
          amt: amt, fee: fee, cost: cost,
          phone: '010' + String(11111110 + j),
          date: now - (j < 4 ? 0 : Math.floor(j * 1.4)) * DAY
        });
      }
      var expenses = [
        { id: 'dm-e1', co: co1, d: 'كهرباء المحل', amt: 650, date: now - 12 * DAY },
        { id: 'dm-e2', co: co1, d: 'شحن بضاعة', amt: 420, date: now - 6 * DAY },
        { id: 'dm-e3', co: co1, d: 'أكياس وتغليف', amt: 180, date: now - 2 * DAY },
        { id: 'dm-e4', co: co1, d: 'مستلزمات اليوم', amt: 95, date: now - 3600000 },
        { id: 'dm-e5', co: co2, d: 'رسوم إنترنت', amt: 320, date: now - 8 * DAY }
      ];
      var pay = [
        { id: 'dm-py1', co: co1, cid: 'dm-c1', amt: 300, date: now - 3600000 },
        { id: 'dm-py2', co: co1, cid: 'dm-c3', amt: 500, date: now - 5 * DAY }
      ];
      var dbt = [
        { id: 'dm-d1', co: co1, cid: 'dm-c1', amt: 450, date: now - 14 * DAY, note: 'فاتورة آجل' },
        { id: 'dm-d2', co: co1, cid: 'dm-c3', amt: 1200, date: now - 21 * DAY, note: 'سماعات وشواحن' },
        { id: 'dm-d3', co: co1, cid: 'dm-c5', amt: 300, date: now - 9 * DAY, note: 'متبقي فاتورة' }
      ];
      var wallets = [
        { id: 'dm-w1', name: 'فودافون كاش', bal: 18500 },
        { id: 'dm-w2', name: 'إنستاباي', bal: 24000 },
        { id: 'dm-w3', name: 'أورنج كاش', bal: 6500 },
        { id: 'dm-w4', name: 'فوري', bal: 9200 }
      ];

      // Add multi-item baskets (shared iv), discounts, returns & cashier tags for v2.1 analytics
      var cashiers = ['أحمد', 'سارة', 'المالك'];
      sales.forEach(function (s, idx) {
        s.u = cashiers[idx % cashiers.length];
        if (idx % 6 === 0) s.disc = 15;
      });
      // Co-purchased baskets: charger + cable, screen protector + case
      for (var bi = 0; bi < 6; bi++) {
        var bDay = now - (bi * 3 + 1) * DAY;
        var bIv = 'DM-BASKET-' + bi;
        sales.push({ id: 'dm-ba-' + bi, iv: bIv, co: co1, pid: 'dm-p1', name: products[0].name, qty: 1, price: products[0].price, cost: products[0].cost, date: bDay, cid: customers[bi % customers.length].id, pm: 'cash', u: 'أحمد' });
        sales.push({ id: 'dm-bb-' + bi, iv: bIv, co: co1, pid: 'dm-p2', name: products[1].name, qty: 1, price: products[1].price, cost: products[1].cost, date: bDay, cid: customers[bi % customers.length].id, pm: 'cash', u: 'أحمد' });
      }
      for (var bi2 = 0; bi2 < 5; bi2++) {
        var bDay2 = now - (bi2 * 4 + 2) * DAY;
        var bIv2 = 'DM-BASKET2-' + bi2;
        sales.push({ id: 'dm-bc-' + bi2, iv: bIv2, co: co1, pid: 'dm-p4', name: products[3].name, qty: 2, price: products[3].price, cost: products[3].cost, disc: 10, date: bDay2, cid: customers[(bi2 + 1) % customers.length].id, pm: 'cash', u: 'سارة' });
        sales.push({ id: 'dm-bd-' + bi2, iv: bIv2, co: co1, pid: 'dm-p5', name: products[4].name, qty: 1, price: products[4].price, cost: products[4].cost, date: bDay2, cid: customers[(bi2 + 1) % customers.length].id, pm: 'cash', u: 'سارة' });
      }
      // Sample return & below-cost sale for Loss Prevention Audit
      sales.push({ id: 'dm-ret1', co: co1, pid: 'dm-p3', name: products[2].name, qty: -1, price: products[2].price, cost: products[2].cost, date: now - 3 * DAY, r: true, u: 'سارة', pm: 'cash' });
      sales.push({ id: 'dm-bcost1', co: co1, pid: 'dm-p6', name: products[5].name, qty: 1, price: 295, cost: products[5].cost, date: now - 5 * DAY, u: 'أحمد', pm: 'cash' });

      // Aged customer debts across all buckets (0-7, 8-30, 31-60, +60)
      dbt = [
        { id: 'dm-d1', co: co1, cid: 'dm-c1', amt: 450, date: now - 5 * DAY, note: 'فاتورة آجل حديثة' },
        { id: 'dm-d2', co: co1, cid: 'dm-c1', amt: 300, date: now - 22 * DAY, note: 'رصيد سابق' },
        { id: 'dm-d3', co: co1, cid: 'dm-c3', amt: 1200, date: now - 45 * DAY, note: 'سماعات وشواحن' },
        { id: 'dm-d4', co: co1, cid: 'dm-c5', amt: 650, date: now - 72 * DAY, note: 'دين متأخر' }
      ];
      // E-pay debtors
      var ep = [
        { id: 'dm-ep1', co: co2, name: 'عميل تحويل 1', phone: '01033334444' },
        { id: 'dm-ep2', co: co2, name: 'عميل تحويل 2', phone: '01144445555' }
      ];
      var epd = [
        { id: 'dm-epd1', co: co2, pid: 'dm-ep1', amt: 900, date: now - 12 * DAY },
        { id: 'dm-epd2', co: co2, pid: 'dm-ep2', amt: 1500, date: now - 38 * DAY }
      ];
      var epp = [{ id: 'dm-epp1', co: co2, pid: 'dm-ep1', amt: 300, date: now - 4 * DAY }];

      // Suppliers, ledger & purchase invoices with real unit cost inflation
      var sp = [
        { id: 'dm-sp1', co: co1, name: 'شركة النور للتوزيع', phone: '01055551111' },
        { id: 'dm-sp2', co: co1, name: 'مؤسسة الشرق للإكسسوارات', phone: '01266662222' }
      ];
      var sl = [
        { id: 'dm-sl1', co: co1, sid: 'dm-sp1', amt: 6500, date: now - 40 * DAY, note: 'فاتورة شراء #1' },
        { id: 'dm-sl2', co: co1, sid: 'dm-sp1', amt: -3500, date: now - 25 * DAY, note: 'دفعة سداد' },
        { id: 'dm-sl3', co: co1, sid: 'dm-sp1', amt: 4200, date: now - 8 * DAY, note: 'فاتورة شراء #2' },
        { id: 'dm-sl4', co: co1, sid: 'dm-sp2', amt: 3800, date: now - 18 * DAY, note: 'فاتورة شراء #3' },
        { id: 'dm-sl5', co: co1, sid: 'dm-sp2', amt: -1800, date: now - 6 * DAY, note: 'دفعة سداد' }
      ];
      var pinv = [
        { id: 'dm-pi1', co: co1, sid: 'dm-sp1', date: now - 40 * DAY, items: [
          { pid: 'dm-p1', name: products[0].name, qty: 20, cost: 135 },
          { pid: 'dm-p3', name: products[2].name, qty: 10, cost: 250 }
        ]},
        { id: 'dm-pi2', co: co1, sid: 'dm-sp1', date: now - 8 * DAY, items: [
          { pid: 'dm-p1', name: products[0].name, qty: 15, cost: 160 },
          { pid: 'dm-p3', name: products[2].name, qty: 8, cost: 280 }
        ]},
        { id: 'dm-pi3', co: co1, sid: 'dm-sp2', date: now - 18 * DAY, items: [
          { pid: 'dm-p4', name: products[3].name, qty: 50, cost: 9 },
          { pid: 'dm-p5', name: products[4].name, qty: 40, cost: 20 }
        ]},
        { id: 'dm-pi4', co: co1, sid: 'dm-sp2', date: now - 3 * DAY, items: [
          { pid: 'dm-p4', name: products[3].name, qty: 40, cost: 12 }
        ]}
      ];

      S.shop = 'Magd ERP (تجريبي)';
      S.ownerPhone = '01000000001';
      S.goal = 45000;
      S.companies = companies;
      S.products = products;
      S.customers = customers;
      S.sales = sales;
      S.pt = pt;
      S.expenses = expenses;
      S.pay = pay;
      S.dbt = dbt;
      S.ep = ep; S.epd = epd; S.epp = epp;
      S.sp = sp; S.sl = sl; S.pinv = pinv;
      S.wallets = wallets;
      S.log = [
        { id: 'dm-l1', t: now, x: 'تم تحميل بيانات تجريبية للاستكشاف (v2.3.0)', u: 'المالك' },
        { id: 'dm-l2', t: now - 2 * DAY, x: 'تعديل فاتورة بيع', u: 'سارة' },
        { id: 'dm-l3', t: now - 3 * DAY, x: 'مرتجع: سماعة بلوتوث TWS', u: 'سارة' }
      ];
      localStorage.setItem(DEMO_FLAG, '1');
      if (typeof save === 'function') save();
      if (typeof render === 'function') render();
      toastSafe('✅ تم تحميل بيانات تجريبية واقعية — تقدر ترجّع بياناتك في أي وقت من الأدوات');
    } catch (e) {
      if (window.MDX) window.MDX.logErr('loadDemo', e);
      toastSafe('تعذر تحميل البيانات التجريبية');
    }
  }

  function restoreBeforeDemo() {
    try {
      var raw = localStorage.getItem(PRE_DEMO_KEY);
      if (raw) {
        var obj = JSON.parse(raw);
        if (typeof cleanState === 'function') obj = cleanState(obj) || obj;
        S = obj;
      } else {
        S.products = []; S.sales = []; S.customers = []; S.pt = []; S.expenses = [];
        S.pay = []; S.dbt = []; S.wallets = []; S.shop = 'Magd ERP';
      }
      localStorage.removeItem(DEMO_FLAG);
      localStorage.removeItem(PRE_DEMO_KEY);
      if (typeof save === 'function') save();
      if (typeof render === 'function') render();
      toastSafe('✅ تم استرجاع الحالة الأصلية ومسح البيانات التجريبية');
    } catch (e) {
      if (window.MDX) window.MDX.logErr('restoreDemo', e);
      toastSafe('تعذر الاستعادة');
    }
  }

  function buildTool() {
    var sr = window.MDX ? window.MDX.shiftSummary() : null;
    var errs = window.MDX ? window.MDX.getErrors() : [];
    var demoOn = isDemo();
    var h = '';

    // 1) Demo data card
    h += '<div class="card" style="border-right:4px solid #0f766e">' +
      '<b>🧪 وضع البيانات التجريبية</b>' +
      '<div class="mut" style="font-size:12px;margin:4px 0 10px">' +
      (demoOn ? 'السيستم حالياً يعرض <b>بيانات تجريبية</b>. بياناتك الأصلية محفوظة بأمان ويمكنك استرجاعها الآن.' : 'جرّب كل التقارير والرسومات ولوحة القيادة ببيانات محل واقعية (12 صنف · 48 فاتورة · 28 عملية دفع · شركتين). يتم حفظ نسخة من بياناتك الحالية تلقائياً قبل التحميل.') +
      '</div>' +
      '<div class="full" style="display:flex;gap:8px;flex-wrap:wrap">' +
      (demoOn ? '<button class="btn" id="dmRestore">↩️ مسح التجريبي واسترجاع الأصلي</button>' : '<button class="btn" id="dmLoad">🚀 تحميل بيانات تجريبية</button>') +
      (hasBackup() && !demoOn ? '<button class="btn g sm" id="dmRestore">استرجاع آخر نسخة قبل التجريبي</button>' : '') +
      '</div></div>';

    // 2) Quick shift close + WhatsApp summary
    if (sr) {
      h += '<div class="card" style="border-right:4px solid #2563eb">' +
        '<b>🏦 إقفال وردية اليوم السريع (' + esc2(sr.day) + ')</b>' +
        '<div class="grid" style="margin-top:10px">' +
        '<div class="stat"><small>مبيعات نقدي</small><b>' + esc2(money(sr.cashSales)) + '</b></div>' +
        '<div class="stat"><small>تحصيل ديون</small><b>' + esc2(money(sr.debtCollected)) + '</b></div>' +
        '<div class="stat"><small>صافي الدفع الإلكتروني</small><b>' + esc2(money(sr.epNet)) + '</b></div>' +
        '<div class="stat"><small>المصاريف</small><b class="bad">' + esc2(money(sr.expTotal)) + '</b></div>' +
        '<div class="stat"><small>المتوقع في الدرج</small><b class="ok">' + esc2(money(sr.expectedCash)) + '</b></div>' +
        '</div>' +
        '<div class="row" style="gap:8px;flex-wrap:wrap;margin-top:8px;align-items:end">' +
        '<label style="flex:1;min-width:160px;font-size:12px">المبلغ الفعلي في الدرج (اختياري)<input id="dmActCash" type="number" step="0.01" placeholder="اكتب الجرد الفعلي..." style="width:100%;margin-top:4px"></label>' +
        '<button class="btn" id="dmShiftWa">📲 إرسال تقرير واتساب للمالك</button>' +
        '</div>' +
        '<div id="dmShiftDiff" class="mut" style="font-size:12px;margin-top:6px"></div></div>';
    }

    // 3) Thermal receipt printer
    h += '<div class="card" style="border-right:4px solid #f59e0b">' +
      '<b>🧾 طباعة فاتورة حرارية (58mm / 80mm)</b>' +
      '<div class="mut" style="font-size:12px;margin:4px 0 10px">تطبع آخر فاتورة مسجلة (أو فاتورة معاينة عند عدم وجود مبيعات) بتنسيق مناسب لطابعات الكاشير الحرارية.</div>' +
      '<div class="full" style="display:flex;gap:8px;flex-wrap:wrap">' +
      '<button class="btn" id="dmPrint80">🖨️ طباعة حرارية 80mm</button>' +
      '<button class="btn g" id="dmPrint58">🖨️ طباعة حرارية 58mm</button>' +
      '</div></div>';

    // 3.5) AES-GCM-256 Encrypted Backup Export / Restore
    h += '<div class="card" style="border-right:4px solid #8b5cf6">' +
      '<b>🔐 نسخة احتياطية مشفّرة (AES-GCM-256)</b>' +
      '<div class="mut" style="font-size:12px;margin:4px 0 8px">احفظ نسخة من كل بياناتك (العملاء + الديون + المبيعات) مشفّرة بكلمة سر خاصة — آمنة حتى لو رفعتها على Google Drive!</div>' +
      '<div class="row" style="gap:6px;flex-wrap:wrap;align-items:center">' +
      '<input id="dmEncPw" type="password" placeholder="كلمة سر التشفير (6 أحرف على الأقل)" style="flex:1;min-width:190px" autocomplete="new-password">' +
      '<button class="btn sm" id="dmEncExp">🔐 تصدير مشفّر</button>' +
      '<label class="btn g sm" style="cursor:pointer">🔓 استعادة مشفّرة<input id="dmEncImp" type="file" accept=".json,.magdenc" style="display:none"></label>' +
      '</div><div id="dmEncMsg" class="mut" style="font-size:11.5px;margin-top:6px"></div></div>';

    // 4) Runtime error diagnostics
    h += '<div class="card">' +
      '<div class="row" style="justify-content:space-between;align-items:center"><b>🩺 سجل تشخيص الأخطاء (' + errs.length + ')</b>' +
      (errs.length ? '<button class="btn g sm" id="dmClrErr">مسح السجل</button>' : '') + '</div>' +
      (errs.length
        ? '<div style="max-height:200px;overflow:auto;margin-top:8px;font-size:11px;font-family:monospace">' +
          errs.slice().reverse().map(function (e) {
            return '<div style="padding:4px 0;border-bottom:1px solid var(--bd)"><b>' + esc2(e.ctx) + '</b> — ' + esc2(e.msg) + '</div>';
          }).join('') + '</div>'
        : '<div class="mut" style="font-size:12px;margin-top:6px">لا توجد أخطاء مسجلة في هذه الجلسة ✅</div>') +
      '</div>';

    return h;
  }

  function bindTool() {
    var ld = document.getElementById('dmLoad');
    if (ld) ld.onclick = loadDemoData;
    var rs = document.getElementById('dmRestore');
    if (rs) rs.onclick = restoreBeforeDemo;

    var act = document.getElementById('dmActCash');
    var diffEl = document.getElementById('dmShiftDiff');
    if (act && diffEl && window.MDX) {
      act.oninput = function () {
        var r = window.MDX.shiftSummary(act.value);
        if (r.actualCash === null) { diffEl.textContent = ''; return; }
        diffEl.innerHTML = r.diff === 0
          ? '<span class="ok">✅ الدرج مطابق تماماً</span>'
          : (r.diff > 0 ? '<span class="ok">➕ زيادة في الدرج: ' + esc2(money(r.diff)) + '</span>' : '<span class="bad">⚠️ عجز في الدرج: ' + esc2(money(Math.abs(r.diff))) + '</span>');
      };
    }
    var waBtn = document.getElementById('dmShiftWa');
    if (waBtn && window.MDX) {
      waBtn.onclick = function () {
        var url = window.MDX.shiftWhatsAppUrl(act ? act.value : '');
        window.open(url, '_blank', 'noopener');
      };
    }

    function printLast(w) {
      if (!window.MDX) return;
      var last = (S.sales || []).slice().sort(function (a, b) { return (+b.date || 0) - (+a.date || 0); })[0];
      var items = last
        ? [{ name: last.name || 'صنف', qty: last.qty || 1, price: last.price || 0 }]
        : [{ name: 'شاحن أصلي 25W (معاينة)', qty: 1, price: 250 }, { name: 'اسكرينة زجاج 9D (معاينة)', qty: 2, price: 40 }];
      window.MDX.printThermal({
        width: w,
        invNo: last ? String(last.id || '').slice(-6) : 'PREVIEW',
        items: items,
        discount: last ? Number(last.disc || 0) : 0
      });
    }
    var p80 = document.getElementById('dmPrint80'); if (p80) p80.onclick = function () { printLast(80); };
    var p58 = document.getElementById('dmPrint58'); if (p58) p58.onclick = function () { printLast(58); };

    var encExp = document.getElementById('dmEncExp');
    var encMsg = document.getElementById('dmEncMsg');
    if (encExp) encExp.onclick = async function () {
      try {
        var pw = (document.getElementById('dmEncPw') || {}).value || '';
        if (!window.PW || !window.PW.encryptJson) throw new Error('وحدة التشفير غير متاحة');
        var enc = await window.PW.encryptJson(S, pw);
        var blob = new Blob([enc], { type: 'application/json;charset=utf-8' });
        if (window.MDX && window.MDX.downloadBlob) window.MDX.downloadBlob(blob, 'magd-backup-enc-' + new Date().toISOString().slice(0, 10) + '.json');
        if (encMsg) encMsg.innerHTML = '<span class="ok">تم تصدير النسخة المشفّرة بنجاح ✅</span>';
      } catch (e) { if (encMsg) encMsg.innerHTML = '<span class="bad">' + esc2(e && e.message || e) + '</span>'; }
    };
    var encImp = document.getElementById('dmEncImp');
    if (encImp) encImp.onchange = async function (ev) {
      try {
        var f = ev.target.files && ev.target.files[0]; if (!f) return;
        var pw = (document.getElementById('dmEncPw') || {}).value || '';
        if (!pw) { if (encMsg) encMsg.innerHTML = '<span class="bad">اكتب كلمة سر فك التشفير أولاً</span>'; return; }
        var txt = await f.text();
        var dec = await window.PW.decryptJson(txt, pw);
        if (typeof cleanState === 'function') dec = cleanState(dec) || dec;
        S = dec;
        if (typeof save === 'function') save();
        if (typeof render === 'function') render();
        toastSafe('تم فك التشفير واستعادة البيانات بنجاح ✅');
      } catch (e) { if (encMsg) encMsg.innerHTML = '<span class="bad">فشل فك التشفير — تأكد من كلمة السر وصحة الملف</span>'; }
    };

    var clr = document.getElementById('dmClrErr');
    if (clr && window.MDX) clr.onclick = function () { window.MDX.clearErrors(); if (typeof render === 'function') render(); };
  }

  /* بانر لطيف على لوحة التحكم لو المتجر فاضي تماماً أو في وضع تجريبي */
  function injectBanner() {
    try {
      var v = document.getElementById('view');
      if (!v) return;
      var old = document.getElementById('mdxDemoBanner');
      if (old) old.remove();
      if (typeof tab !== 'undefined' && tab !== 'pdb' && tab !== 'dash') return;

      if (isDemo()) {
        var b = document.createElement('div');
        b.id = 'mdxDemoBanner';
        b.className = 'card';
        b.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding:10px 14px;border-right:4px solid #f59e0b;margin-bottom:10px';
        b.innerHTML = '<div style="font-size:12px"><b>🧪 أنت تتصفح بيانات تجريبية</b> — بياناتك الأصلية محفوظة بأمان.</div>' +
          '<button class="btn sm g" id="mdxBannerExit">↩️ مسح والعودة للبيانات الأصلية</button>';
        v.insertBefore(b, v.firstChild);
        var ex = document.getElementById('mdxBannerExit');
        if (ex) ex.onclick = restoreBeforeDemo;
      } else if (isEmptyStore()) {
        var b2 = document.createElement('div');
        b2.id = 'mdxDemoBanner';
        b2.className = 'card';
        b2.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding:10px 14px;border-right:4px solid #0f766e;margin-bottom:10px';
        b2.innerHTML = '<div style="font-size:12px"><b>👋 أول مرة هنا؟</b> جرّب قوة التقارير والرسومات ببيانات محل تجريبية واقعية (تقدر تمسحها في أي لحظة).</div>' +
          '<button class="btn sm" id="mdxBannerDemo">🧪 تحميل بيانات تجريبية</button>';
        v.insertBefore(b2, v.firstChild);
        var dm = document.getElementById('mdxBannerDemo');
        if (dm) dm.onclick = loadDemoData;
      }
    } catch (e) { if (window.MDX) window.MDX.logErr('demoBanner', e); }
  }

  try {
    if (!TL2.some(function (t) { return t && t[0] === 'v2tools'; })) {
      TL2.push(['v2tools', '🧪', 'إضافات v2']);
    }
  } catch (e) {}
  try {
    var _tb = toolBody;
    toolBody = function (k) {
      if (k === 'v2tools') {
        try { return buildTool(); }
        catch (e) { return '<div class="card bad">خطأ: ' + esc2(e && e.message || e) + '</div>'; }
      }
      return _tb.apply(this, arguments);
    };
  } catch (e) {}
  try {
    var _tc = toolCtl;
    toolCtl = function (k) {
      if (k === 'v2tools') { try { bindTool(); } catch (e) {} return; }
      return _tc.apply(this, arguments);
    };
  } catch (e) {}
  try {
    var _rn = render;
    render = function () {
      var r = _rn.apply(this, arguments);
      setTimeout(injectBanner, 0);
      return r;
    };
  } catch (e) {}

  setTimeout(injectBanner, 250);
  window.mdxDemo = { load: loadDemoData, restore: restoreBeforeDemo, isDemo: isDemo };
})();

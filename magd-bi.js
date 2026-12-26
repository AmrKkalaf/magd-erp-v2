/* ============================================================
   Magd ERP v2.6.0 — magd-bi.js
   📈 بوابة المدير التنفيذية (Executive Power BI-Style Dashboard)
   - صفحة واحدة تفاعلية تجمع كل شغل الشركة (محل + دفع إلكتروني + سيولة + مخزون + ديون)
   - Cross-Filtering حقيقي (اضغط على أي شركة/فئة/مزوّد/كاشير/فترة لتحديث كل الصفحة)
   - ثيم فاتح/ليلي فخم + تغيير اللون الرئيسي (5 ألوان جاهزة + Color Picker حر)
   - محاكي ماذا لو (What-If) + أهداف شهرية لكل شركة (Target vs Actual) + حفظ Views
   - وضع عرض شاشة/تلفزيون (TV Mode) مع تحديث تلقائي كل 60 ثانية
   - تصدير وإرسال للمدير:
     1) صورة PNG عالية الدقة (بوستر جاهز لواتساب — Canvas محلي بدون سيرفر)
     2) ملف HTML تفاعلي مستقل (يعمل أوفلاين على أي موبايل/لاب زي Power BI)
     3) طباعة / حفظ PDF أفقية (A4 Landscape — بدون document.write)
     4) ملخص واتساب تنفيذي
   - خيار خصوصية (Privacy Mask) قبل التصدير + صفر أسرار أو كلمات سر في أي ملف مصدَّر.
   ============================================================ */
(function () {
  'use strict';
  if (typeof S === 'undefined' || typeof TL2 === 'undefined') return;

  var DAY = 86400000;
  var THEME_KEY = 'magd_theme';
  var ACCENT_KEY = 'magd_bi_accent';

  var PALETTES = {
    teal:    { label: 'تيل أصلي',       pri: '#0f766e', pri2: '#0e7490', darkPri: '#2dd4bf', soft: 'rgba(15,118,110,0.12)',  series: ['#0f766e', '#2563eb', '#f59e0b', '#8b5cf6', '#ef4444', '#06b6d4'] },
    powerbi: { label: 'أزرق Power BI',  pri: '#2563eb', pri2: '#0284c7', darkPri: '#60a5fa', soft: 'rgba(37,99,235,0.12)',   series: ['#2563eb', '#0ea5e9', '#f59e0b', '#10b981', '#ef4444', '#8b5cf6'] },
    violet:  { label: 'بنفسجي تنفيذي',  pri: '#7c3aed', pri2: '#4f46e5', darkPri: '#a78bfa', soft: 'rgba(124,58,237,0.12)',  series: ['#7c3aed', '#2563eb', '#ec4899', '#10b981', '#f59e0b', '#06b6d4'] },
    emerald: { label: 'زمردي مالي',     pri: '#059669', pri2: '#0f766e', darkPri: '#34d399', soft: 'rgba(5,150,105,0.12)',   series: ['#059669', '#0284c7', '#f59e0b', '#8b5cf6', '#ef4444', '#14b8a6'] },
    amber:   { label: 'كهرماني ذهبي',   pri: '#d97706', pri2: '#b45309', darkPri: '#fbbf24', soft: 'rgba(217,119,6,0.12)',   series: ['#d97706', '#0f766e', '#2563eb', '#dc2626', '#7c3aed', '#0891b2'] }
  };

  var STATE = {
    range: 30,       // 1 | 7 | 30 | 90 | 365 | 0 | 'custom'
    dFrom: '',
    dTo: '',
    co: '__all',
    br: '',
    act: 'all',      // all | shop | epay
    cashier: '',
    provMode: 'bar', // bar | doughnut
    tblTab: 'cos',   // cos | prods | debts
    // Cross-filters (click any chart bar/slice!)
    xf: { co: '', cat: '', prov: '', cashier: '', bucket: '' },
    // What-If simulation sliders
    wi: { pricePct: 0, expPct: 0, feePct: 0 },
    showGoalsEdit: false,
    showExport: false,
    showViews: false,
    // Privacy mask defaults for export
    maskPhones: true,
    maskCost: false,
    maskNames: false
  };

  var CHARTS = {};
  var LAST = null;
  var TV_TIMER = null;
  var TV_COUNT = 60;
  var TV_PAUSED = false;

  /* ---------- Utilities ---------- */
  function n(x) { var v = +x; return isFinite(v) ? v : 0; }
  function r2(x) { return Math.round((n(x) + Number.EPSILON) * 100) / 100; }
  function ar(x) { try { return (Math.round(n(x) * 100) / 100).toLocaleString('en-US'); } catch (e) { return String(Math.round(n(x))); } }
  function money(x) { try { return fmt(x); } catch (e) { return ar(x) + ' ج'; } }
  function moneyShort(x) {
    var v = n(x), a = Math.abs(v), s = v < 0 ? '-' : '';
    if (a >= 1000000) return s + (a / 1000000).toFixed(1) + 'M';
    if (a >= 1000) return s + (a / 1000).toFixed(a >= 10000 ? 0 : 1) + 'K';
    return ar(Math.round(v));
  }
  function pct(x) { return (Math.round(n(x) * 10) / 10).toLocaleString('en-US') + '%'; }
  function esc2(s) {
    try { return esc(s); } catch (e) {
      return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
      });
    }
  }
  function g(id) { return document.getElementById(id); }
  function sum(arr, fn) { var t = 0; (arr || []).forEach(function (x) { t += n(fn(x)); }); return t; }
  function sodTs(t) { var d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); }
  function nProv(p) { return (window.MDX && window.MDX.normProv) ? window.MDX.normProv(p) : (String(p || '').trim() || 'غير محدد'); }
  function nPhone(p) {
    if (window.MDX && window.MDX.normPhone) return window.MDX.normPhone(p);
    var d = String(p || '').replace(/\D/g, '');
    return d.length >= 10 ? d.slice(-10) : d;
  }
  function maskPhone(p) {
    var s = String(p || '').trim();
    if (!s) return '—';
    return s.length <= 4 ? '••••' : s.slice(0, 3) + '••••' + s.slice(-2);
  }
  function maskName(nm, idx) {
    if (!nm) return 'عميل #' + ((idx || 0) + 1);
    return 'عميل ' + ((idx || 0) + 1);
  }
  function safeHex(h, fb) { return /^#[0-9a-f]{6}$/i.test(String(h || '')) ? String(h) : (fb || '#0f766e'); }
  function hexToRgba(hex, a) {
    var h = safeHex(hex, '#0f766e').slice(1);
    return 'rgba(' + parseInt(h.slice(0, 2), 16) + ',' + parseInt(h.slice(2, 4), 16) + ',' + parseInt(h.slice(4, 6), 16) + ',' + a + ')';
  }
  function dtStr(t) {
    if (!t) return '—';
    try { return new Date(t).toLocaleDateString('en-GB'); } catch (e) { return '—'; }
  }
  function nowStr() {
    try { return new Date().toLocaleString('en-GB', { hour12: false }); } catch (e) { return ''; }
  }

  /* ---------- Config, Theme & Accent ---------- */
  function getCfg() {
    S.mgdBiCfg = S.mgdBiCfg || {};
    if (!S.mgdBiCfg.goals) S.mgdBiCfg.goals = {};
    if (!Array.isArray(S.mgdBiCfg.views)) S.mgdBiCfg.views = [];
    if (!S.mgdBiCfg.accent) {
      try { S.mgdBiCfg.accent = localStorage.getItem(ACCENT_KEY) || 'powerbi'; } catch (e) { S.mgdBiCfg.accent = 'powerbi'; }
    }
    return S.mgdBiCfg;
  }
  function saveCfg() {
    try { localStorage.setItem(ACCENT_KEY, getCfg().accent || 'powerbi'); } catch (e) {}
    try { if (typeof save === 'function') save(); } catch (e) {}
  }
  function isDark() {
    try {
      var th = document.documentElement && document.documentElement.getAttribute('data-theme');
      if (th === 'dark') return true;
      if (th === 'light') return false;
      return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme:dark)').matches);
    } catch (e) { return false; }
  }
  function applyTheme(next) {
    try {
      document.documentElement.setAttribute('data-theme', next);
      localStorage.setItem(THEME_KEY, next);
    } catch (e) {}
  }
  function toggleTheme() {
    var next = isDark() ? 'light' : 'dark';
    applyTheme(next);
    if (typeof window.mdxSyncThemeBtns === 'function') window.mdxSyncThemeBtns();
    try { if (typeof render === 'function') render(); } catch (e) {}
  }
  window.mdxToggleTheme = window.mdxToggleTheme || toggleTheme;
  window.mdxIsDark = window.mdxIsDark || isDark;

  function activePalette() {
    var cfg = getCfg();
    var acc = String(cfg.accent || 'powerbi');
    var dk = isDark();
    if (PALETTES[acc]) {
      var p = PALETTES[acc];
      var main = dk ? p.darkPri : p.pri;
      return {
        key: acc, label: p.label, pri: main, priSolid: p.pri, pri2: p.pri2,
        soft: hexToRgba(main, dk ? 0.18 : 0.11),
        series: [main].concat(p.series.slice(1)),
        dk: dk,
        bg: dk ? '#0b1220' : '#f4f6f9',
        card: dk ? '#111b2e' : '#ffffff',
        card2: dk ? '#162238' : '#f8fafc',
        tx: dk ? '#f1f5f9' : '#0f172a',
        mut: dk ? '#94a3b8' : '#64748b',
        bd: dk ? '#243247' : '#e2e8f0',
        grid: dk ? 'rgba(148,163,184,0.14)' : 'rgba(15,23,42,0.08)',
        ok: dk ? '#4ade80' : '#10b981',
        bad: dk ? '#f87171' : '#ef4444',
        warn: dk ? '#fbbf24' : '#f59e0b'
      };
    }
    var custom = safeHex(acc, '#2563eb');
    return {
      key: custom, label: 'لون مخصّص', pri: custom, priSolid: custom, pri2: custom,
      soft: hexToRgba(custom, dk ? 0.20 : 0.12),
      series: [custom, '#0f766e', '#f59e0b', '#8b5cf6', '#ef4444', '#06b6d4'],
      dk: dk,
      bg: dk ? '#0b1220' : '#f4f6f9',
      card: dk ? '#111b2e' : '#ffffff',
      card2: dk ? '#162238' : '#f8fafc',
      tx: dk ? '#f1f5f9' : '#0f172a',
      mut: dk ? '#94a3b8' : '#64748b',
      bd: dk ? '#243247' : '#e2e8f0',
      grid: dk ? 'rgba(148,163,184,0.14)' : 'rgba(15,23,42,0.08)',
      ok: dk ? '#4ade80' : '#10b981',
      bad: dk ? '#f87171' : '#ef4444',
      warn: dk ? '#fbbf24' : '#f59e0b'
    };
  }

  /* ---------- Unfiltered Multi-Company Data Access ---------- */
  function rawArr(k) {
    try {
      if (typeof window.mdxUnfilteredS === 'function') {
        var r = window.mdxUnfilteredS(k);
        if (Array.isArray(r)) return r;
      }
    } catch (e) {}
    return Array.isArray(S[k]) ? S[k] : [];
  }
  function liveCompanies() {
    var list = rawArr('companies').filter(function (c) { return c && c.active !== false; });
    if (!list.length) return [{ id: 'co-main', name: S.shop || 'الشركة الرئيسية', color: '#0f766e', active: true, goal: 0 }];
    return list;
  }
  function defCoId() { return liveCompanies()[0].id; }
  function coOf(x) { return (x && x.co) || defCoId(); }
  function companyName(id) {
    var c = liveCompanies().find(function (x) { return x.id === id; });
    return c ? (c.name || id) : id;
  }
  function companyGoal(coObj) {
    var cfg = getCfg();
    if (cfg.goals && n(cfg.goals[coObj.id]) > 0) return n(cfg.goals[coObj.id]);
    return n(coObj.goal);
  }
  function liveCashBal() {
    var fn = (typeof window !== 'undefined' && typeof window.cashBal === 'function') ? window.cashBal : (typeof cashBal === 'function' ? cashBal : null);
    if (fn) { try { return n(fn()); } catch (e) {} }
    return sum(rawArr('cdr'), function (x) { return x && x.type === 'in' ? n(x.amt) : -n(x.amt); });
  }
  function liveWalTotal() {
    var fn = (typeof window !== 'undefined' && typeof window.walf === 'function') ? window.walf : (typeof walf === 'function' ? walf : null);
    var provs = {};
    try { (typeof PV !== 'undefined' && PV || []).forEach(function (p) { if (p) provs[nProv(p)] = 1; }); } catch (e) {}
    rawArr('pt').forEach(function (x) { if (x && x.prov) provs[nProv(x.prov)] = 1; });
    rawArr('wallets').forEach(function (w) { if (w && w.name) provs[nProv(w.name)] = 1; });
    var keys = Object.keys(provs);
    if (fn && keys.length) {
      return sum(keys, function (p) { try { return n(fn(p)); } catch (e) { return 0; } });
    }
    return sum(rawArr('wallets'), function (w) { return n(w && w.bal); });
  }

  function rangeBounds() {
    var now = Date.now(), s0 = sodTs(now);
    if (STATE.range === 'custom' && (STATE.dFrom || STATE.dTo)) {
      var a = STATE.dFrom ? new Date(STATE.dFrom + 'T00:00:00').getTime() : 0;
      var b = STATE.dTo ? new Date(STATE.dTo + 'T23:59:59.999').getTime() : (now + 1);
      var len = Math.max(DAY, b - a);
      return { a: a, b: b + 1, pa: a - len, pb: a, label: (STATE.dFrom || 'البداية') + ' ← ' + (STATE.dTo || 'اليوم'), days: Math.max(1, Math.round(len / DAY)) };
    }
    if (STATE.range === 0) return { a: 0, b: now + 1, pa: 0, pb: 0, label: 'كل الوقت', days: 30 };
    if (STATE.range === 1) return { a: s0, b: now + 1, pa: s0 - DAY, pb: s0, label: 'اليوم', days: 1 };
    var days = n(STATE.range) || 30;
    var a2 = now - days * DAY;
    return { a: a2, b: now + 1, pa: a2 - days * DAY, pb: a2, label: days === 365 ? 'آخر 12 شهر' : ('آخر ' + days + ' يوم'), days: days };
  }

  function bucketOf(ts, R) {
    var d = new Date(n(ts));
    if (R.days <= 45 && STATE.range !== 0) {
      var dd = d.getDate(), mm = d.getMonth() + 1;
      return (dd < 10 ? '0' + dd : dd) + '/' + (mm < 10 ? '0' + mm : mm);
    }
    var m2 = d.getMonth() + 1;
    return (m2 < 10 ? '0' + m2 : m2) + '/' + String(d.getFullYear()).slice(-2);
  }
  function bucketOrder(R) {
    var list = [], now = Date.now();
    if (R.days <= 45 && STATE.range !== 0) {
      var count = Math.max(1, Math.min(31, R.days));
      var base = R.b - 1;
      for (var i = count - 1; i >= 0; i--) {
        var d = new Date(sodTs(base) - i * DAY);
        var dd = d.getDate(), mm = d.getMonth() + 1;
        list.push((dd < 10 ? '0' + dd : dd) + '/' + (mm < 10 ? '0' + mm : mm));
      }
      return list;
    }
    var mCount = STATE.range === 90 ? 4 : 12;
    for (var j = mCount - 1; j >= 0; j--) {
      var dm = new Date(now);
      dm.setDate(1); dm.setHours(0, 0, 0, 0);
      dm.setMonth(dm.getMonth() - j);
      var m2 = dm.getMonth() + 1;
      list.push((m2 < 10 ? '0' + m2 : m2) + '/' + String(dm.getFullYear()).slice(-2));
    }
    return list;
  }

  function epBalSnapshot(coFilter) {
    var eps = rawArr('ep').filter(function (e) { return e && (!coFilter || coFilter === '__all' || coOf(e) === coFilter); });
    var due = 0, payable = 0, pend = 0;
    eps.forEach(function (e) {
      var inf = null;
      try { if (typeof epInfo === 'function') inf = epInfo(e.id); } catch (err) {}
      if (!inf) {
        var d = sum(rawArr('epd').filter(function (x) { return x && x.pid === e.id && x.dir !== 'out'; }), function (x) { return n(x.amt); });
        var dOut = sum(rawArr('epd').filter(function (x) { return x && x.pid === e.id && x.dir === 'out'; }), function (x) { return n(x.amt); });
        var p = sum(rawArr('epp').filter(function (x) { return x && x.pid === e.id; }), function (x) { return n(x.amt); });
        var cr = sum(rawArr('pt').filter(function (x) { return x && x.pid === e.id && x.credit; }), function (x) { return n(x.amt) + n(x.fee); });
        var net = d - dOut + cr - p;
        inf = { net: net, pending: 0, pendIn: 0, pendOut: 0 };
      }
      var nv = n(inf.net);
      if (nv > 0) due += nv; else if (nv < 0) payable += Math.abs(nv);
      pend += n(inf.pending) + n(inf.pendIn) + n(inf.pendOut);
    });
    return { due: r2(due), payable: r2(payable), pend: r2(pend) };
  }

  /* ---------- Core BI Compute Engine ---------- */
  function compute() {
    var R = rangeBounds();
    var cos = liveCompanies();
    var products = rawArr('products');
    var prodById = {};
    products.forEach(function (p) { if (p && p.id) prodById[p.id] = p; });
    var customers = rawArr('customers');
    var allSales = rawArr('sales');
    var allPt = rawArr('pt');
    var allExp = rawArr('expenses');
    var allWr = rawArr('wr');
    var allSl = rawArr('sl');
    var allDbt = rawArr('dbt');
    var allPay = rawArr('pay');
    var allBr = rawArr('br');

    // Collect slicer option lists
    var branchesMap = {}, cashiersMap = {};
    allBr.forEach(function (b) { if (b && b.id) branchesMap[b.id] = b.name || b.id; });
    allSales.forEach(function (s) {
      if (!s) return;
      if (s.br && !branchesMap[s.br]) branchesMap[s.br] = s.br === 'main' ? 'الرئيسي' : s.br;
      if (s.u) cashiersMap[s.u] = 1;
    });
    var brOpts = Object.keys(branchesMap).map(function (id) { return { id: id, name: branchesMap[id] }; });
    var cashierOpts = Object.keys(cashiersMap);

    var effCo = STATE.xf.co || STATE.co || '__all';

    function passDate(x, a, b) {
      var t = n(x && x.date);
      return (a === 0 && STATE.range === 0) ? true : (t >= a && t < b);
    }
    function passSale(s, a, b, skipXfKey) {
      if (!s || !passDate(s, a, b)) return false;
      if (STATE.act === 'epay') return false;
      if (skipXfKey !== 'co' && effCo !== '__all' && coOf(s) !== effCo) return false;
      if (STATE.br && (s.br || 'main') !== STATE.br) return false;
      if (skipXfKey !== 'cashier' && STATE.cashier && (s.u || '') !== STATE.cashier) return false;
      if (skipXfKey !== 'cashier' && STATE.xf.cashier && (s.u || '') !== STATE.xf.cashier) return false;
      var prod = s.pid ? prodById[s.pid] : null;
      var cat = (prod && prod.cat) || s.cat || 'بدون فئة';
      if (skipXfKey !== 'cat' && STATE.xf.cat && cat !== STATE.xf.cat) return false;
      if (skipXfKey !== 'bucket' && STATE.xf.bucket && bucketOf(s.date, R) !== STATE.xf.bucket) return false;
      return true;
    }
    function passPt(x, a, b, skipXfKey) {
      if (!x || !passDate(x, a, b)) return false;
      if (STATE.act === 'shop') return false;
      if (skipXfKey !== 'co' && effCo !== '__all' && coOf(x) !== effCo) return false;
      if (skipXfKey !== 'prov' && STATE.xf.prov && nProv(x.prov) !== STATE.xf.prov) return false;
      if (skipXfKey !== 'bucket' && STATE.xf.bucket && bucketOf(x.date, R) !== STATE.xf.bucket) return false;
      return true;
    }
    function passExp(e, a, b) {
      if (!e || !passDate(e, a, b)) return false;
      if (STATE.act === 'epay') return false;
      if (effCo !== '__all' && coOf(e) !== effCo) return false;
      if (STATE.xf.bucket && bucketOf(e.date, R) !== STATE.xf.bucket) return false;
      return true;
    }
    function passWr(w, a, b) {
      if (!w || !passDate(w, a, b)) return false;
      if (STATE.act === 'shop') return false;
      if (effCo !== '__all' && coOf(w) !== effCo) return false;
      if (STATE.xf.prov && nProv(w.prov) !== STATE.xf.prov) return false;
      return true;
    }

    function aggPeriod(a, b) {
      var ss = allSales.filter(function (s) { return passSale(s, a, b); });
      var pp = allPt.filter(function (x) { return passPt(x, a, b); });
      var ee = allExp.filter(function (e) { return passExp(e, a, b); });
      var ww = allWr.filter(function (w) { return passWr(w, a, b); });

      var shopRev = 0, shopCost = 0, shopDisc = 0, shopRet = 0, ivSet = {};
      ss.forEach(function (s) {
        var q = n(s.qty), pr = n(s.price), co = n(s.cost), di = n(s.disc);
        var lineRev = q * pr - di;
        shopRev += lineRev;
        shopCost += q * co;
        shopDisc += Math.max(0, di);
        if (q < 0 || s.r) shopRet += Math.abs(q * pr);
        ivSet[s.iv || s.id || Math.random()] = 1;
      });
      var epAmt = sum(pp, function (x) { return n(x.amt); });
      var epFee = sum(pp, function (x) { return n(x.fee); });
      var epCost = sum(pp, function (x) { return n(x.cost); });
      var epProfit = epFee - epCost;
      var expAmt = sum(ee, function (e) { return n(e.amt); });
      var shortage = sum(ww, function (w) { return n(w.diff) < 0 ? n(w.diff) : 0; });

      var totalRev = shopRev + epFee;
      var shopGross = shopRev - shopCost;
      var netProfit = shopGross + epProfit - expAmt + shortage;
      var margin = totalRev > 0 ? (netProfit / totalRev) * 100 : 0;
      var invCount = Object.keys(ivSet).length;
      var aov = invCount > 0 ? (shopRev / invCount) : 0;

      return {
        sales: ss, pt: pp, exp: ee, wr: ww,
        shopRev: r2(shopRev), shopCost: r2(shopCost), shopGross: r2(shopGross),
        shopDisc: r2(shopDisc), shopRet: r2(shopRet),
        epAmt: r2(epAmt), epFee: r2(epFee), epCost: r2(epCost), epProfit: r2(epProfit),
        expAmt: r2(expAmt), shortage: r2(shortage),
        totalRev: r2(totalRev), netProfit: r2(netProfit), margin: r2(margin),
        invCount: invCount, ptCount: pp.length, totalOps: invCount + pp.length, aov: r2(aov)
      };
    }

    var cur = aggPeriod(R.a, R.b);
    var prev = (R.pa === 0 && R.pb === 0) ? null : aggPeriod(R.pa, R.pb);

    // What-If calculation
    var wiRevDelta = cur.shopRev * (n(STATE.wi.pricePct) / 100);
    var wiExpDelta = cur.expAmt * (n(STATE.wi.expPct) / 100);
    var wiFeeDelta = cur.epFee * (n(STATE.wi.feePct) / 100);
    var wiNet = r2(cur.netProfit + wiRevDelta - wiExpDelta + wiFeeDelta);
    var wiDiff = r2(wiNet - cur.netProfit);

    // Time Series & Sparklines
    var labels = bucketOrder(R);
    var bMap = {};
    labels.forEach(function (l) { bMap[l] = { label: l, rev: 0, net: 0, shopRev: 0, epProfit: 0 }; });
    allSales.filter(function (s) { return passSale(s, R.a, R.b, 'bucket'); }).forEach(function (s) {
      var k = bucketOf(s.date, R);
      if (!bMap[k]) bMap[k] = { label: k, rev: 0, net: 0, shopRev: 0, epProfit: 0 };
      var lr = n(s.qty) * n(s.price) - n(s.disc);
      bMap[k].rev += lr; bMap[k].shopRev += lr;
      bMap[k].net += lr - n(s.qty) * n(s.cost);
    });
    allPt.filter(function (x) { return passPt(x, R.a, R.b, 'bucket'); }).forEach(function (x) {
      var k = bucketOf(x.date, R);
      if (!bMap[k]) bMap[k] = { label: k, rev: 0, net: 0, shopRev: 0, epProfit: 0 };
      var ep = n(x.fee) - n(x.cost);
      bMap[k].rev += n(x.fee); bMap[k].epProfit += ep; bMap[k].net += ep;
    });
    allExp.filter(function (e) { return passExp(e, R.a, R.b); }).forEach(function (e) {
      var k = bucketOf(e.date, R);
      if (bMap[k]) bMap[k].net -= n(e.amt);
    });
    var series = labels.map(function (l) { return bMap[l]; });

    // Companies Comparison (unfiltered by xf.co so all companies show side-by-side)
    var compRows = cos.map(function (c, i) {
      var cRev = 0, cCost = 0, cExp = 0, cEpFee = 0, cEpProf = 0, cShort = 0, cCnt = 0;
      allSales.forEach(function (s) {
        if (!passSale(s, R.a, R.b, 'co')) return;
        if (coOf(s) !== c.id) return;
        cRev += n(s.qty) * n(s.price) - n(s.disc);
        cCost += n(s.qty) * n(s.cost);
        cCnt++;
      });
      allPt.forEach(function (x) {
        if (!passPt(x, R.a, R.b, 'co')) return;
        if (coOf(x) !== c.id) return;
        cEpFee += n(x.fee); cEpProf += n(x.fee) - n(x.cost); cCnt++;
      });
      allExp.forEach(function (e) {
        if (!e || !passDate(e, R.a, R.b) || STATE.act === 'epay') return;
        if (coOf(e) !== c.id) return;
        cExp += n(e.amt);
      });
      allWr.forEach(function (w) {
        if (!w || !passDate(w, R.a, R.b) || STATE.act === 'shop') return;
        if (coOf(w) !== c.id) return;
        if (n(w.diff) < 0) cShort += n(w.diff);
      });
      var totRev = r2(cRev + cEpFee);
      var net = r2((cRev - cCost) + cEpProf - cExp + cShort);
      var goal = companyGoal(c);
      var goalPct = goal > 0 ? Math.min(999, (totRev / goal) * 100) : 0;
      return {
        id: c.id, name: c.name || 'شركة', color: safeHex(c.color, PALETTES.teal.series[i % 6]),
        rev: totRev, shopRev: r2(cRev), epFee: r2(cEpFee), epProf: r2(cEpProf),
        exp: r2(cExp), net: net, margin: totRev > 0 ? r2(net / totRev * 100) : 0,
        cnt: cCnt, goal: goal, goalPct: r2(goalPct)
      };
    });
    var totalCompRev = Math.max(0.01, sum(compRows, function (c) { return c.rev; }));
    compRows.forEach(function (c) { c.share = r2((c.rev / totalCompRev) * 100); });

    // Categories breakdown (skip xf.cat so clicking switches category smoothly)
    var catMap = {};
    allSales.filter(function (s) { return passSale(s, R.a, R.b, 'cat'); }).forEach(function (s) {
      var pr = s.pid ? prodById[s.pid] : null;
      var cat = (pr && pr.cat) || s.cat || 'بدون فئة';
      if (!catMap[cat]) catMap[cat] = { name: cat, rev: 0, profit: 0, qty: 0 };
      var lr = n(s.qty) * n(s.price) - n(s.disc);
      catMap[cat].rev += lr; catMap[cat].profit += lr - n(s.qty) * n(s.cost); catMap[cat].qty += n(s.qty);
    });
    var catRows = Object.keys(catMap).map(function (k) { return catMap[k]; }).sort(function (a, b) { return b.profit - a.profit; }).slice(0, 8);

    // Top products
    var prodAgg = {};
    cur.sales.forEach(function (s) {
      var nm = s.name || (s.pid && prodById[s.pid] && prodById[s.pid].name) || 'صنف';
      if (!prodAgg[nm]) prodAgg[nm] = { name: nm, qty: 0, rev: 0, profit: 0 };
      var lr = n(s.qty) * n(s.price) - n(s.disc);
      prodAgg[nm].qty += n(s.qty); prodAgg[nm].rev += lr; prodAgg[nm].profit += lr - n(s.qty) * n(s.cost);
    });
    var topProds = Object.keys(prodAgg).map(function (k) { return prodAgg[k]; }).sort(function (a, b) { return b.profit - a.profit; }).slice(0, 10);

    // E-pay provider breakdown (skip xf.prov so clicking switches provider smoothly)
    var provMap = {};
    allPt.filter(function (x) { return passPt(x, R.a, R.b, 'prov'); }).forEach(function (x) {
      var p = nProv(x.prov);
      if (!provMap[p]) provMap[p] = { name: p, n: 0, amt: 0, fee: 0, profit: 0 };
      provMap[p].n++; provMap[p].amt += n(x.amt); provMap[p].fee += n(x.fee); provMap[p].profit += n(x.fee) - n(x.cost);
    });
    var provRows = Object.keys(provMap).map(function (k) { return provMap[k]; }).sort(function (a, b) { return b.profit - a.profit; });

    // Cashiers breakdown
    var cshMap = {};
    allSales.filter(function (s) { return passSale(s, R.a, R.b, 'cashier'); }).forEach(function (s) {
      var u = s.u || 'غير محدد';
      if (!cshMap[u]) cshMap[u] = { name: u, rev: 0, profit: 0, disc: 0, ret: 0, cnt: 0 };
      var lr = n(s.qty) * n(s.price) - n(s.disc);
      cshMap[u].rev += lr; cshMap[u].profit += lr - n(s.qty) * n(s.cost);
      cshMap[u].disc += Math.max(0, n(s.disc));
      if (n(s.qty) < 0 || s.r) cshMap[u].ret++;
      cshMap[u].cnt++;
    });
    var cashierRows = Object.keys(cshMap).map(function (k) { return cshMap[k]; }).sort(function (a, b) { return b.rev - a.rev; });

    // Cash, Inventory, AR/AP Snapshot (Live)
    var cashDrawer = liveCashBal();
    var walTotal = liveWalTotal();
    var totalCash = r2(cashDrawer + walTotal);

    var coProds = products.filter(function (p) { return p && (effCo === '__all' || coOf(p) === effCo); });
    var invCost = r2(sum(coProds, function (p) { return Math.max(0, n(p.stock)) * n(p.cost); }));
    var invSell = r2(sum(coProds, function (p) { return Math.max(0, n(p.stock)) * n(p.price); }));
    var lowStock = coProds.filter(function (p) { return n(p.stock) <= n(p.min || 0); });
    var outStock = coProds.filter(function (p) { return n(p.stock) <= 0; });

    // AR (Shop debtors + credit sales - payments)
    var custDebts = {};
    var coCusts = customers.filter(function (c) { return c && (effCo === '__all' || coOf(c) === effCo); });
    coCusts.forEach(function (c) { custDebts[c.id] = { id: c.id, name: c.name || 'عميل', phone: c.phone || '', bal: 0, type: 'محل' }; });
    allDbt.forEach(function (d) { if (d && custDebts[d.cid]) custDebts[d.cid].bal += n(d.amt); });
    allSales.forEach(function (s) { if (s && s.credit && custDebts[s.cid]) custDebts[s.cid].bal += n(s.qty) * n(s.price) - n(s.disc); });
    allPay.forEach(function (p) { if (p && custDebts[p.cid]) custDebts[p.cid].bal -= n(p.amt); });
    var shopDebtRows = Object.keys(custDebts).map(function (k) { return custDebts[k]; }).filter(function (c) { return c.bal > 0.5; }).sort(function (a, b) { return b.bal - a.bal; });
    var shopArTotal = r2(sum(shopDebtRows, function (c) { return c.bal; }));
    var epSnap = epBalSnapshot(effCo);
    var totalAr = r2(shopArTotal + epSnap.due);
    var apSup = r2(sum(allSl.filter(function (x) { return x && (effCo === '__all' || coOf(x) === effCo); }), function (x) { return n(x.dir) === -1 ? -n(x.amt) : n(x.amt); }));
    var totalAp = r2(Math.max(0, apSup) + epSnap.payable);

    // Smart Alerts
    var alerts = [];
    if (outStock.length) alerts.push({ tone: 'bad', icon: '📦', title: outStock.length + ' صنف نفد من المخزن', sub: outStock.slice(0, 3).map(function (p) { return p.name; }).join('، ') });
    if (lowStock.length > outStock.length) alerts.push({ tone: 'warn', icon: '⚠️', title: (lowStock.length - outStock.length) + ' صنف قرب يخلص (أقل من الحد)', sub: 'راجع طلب النواقص لمنع فقدان المبيعات.' });
    if (cur.netProfit < 0) alerts.push({ tone: 'bad', icon: '📉', title: 'صافي الربح بالسالب في الفترة (' + money(cur.netProfit) + ')', sub: 'راجع المصروفات والخصومات فوراً أو جرّب محاكي ماذا لو.' });
    if (cur.shortage < 0) alerts.push({ tone: 'bad', icon: '⚖️', title: 'عجز تسوية محافظ: ' + money(cur.shortage), sub: 'افتح مركز CFO الدفع لمراجعة المحفظة المتأثرة.' });
    if (totalAr > cur.totalRev && totalAr > 0) alerts.push({ tone: 'warn', icon: '⏳', title: 'المستحقات (' + money(totalAr) + ') أعلى من إيراد الفترة', sub: 'ركز على التحصيل قبل التوسع في الآجل.' });
    if (epSnap.pend > 0) alerts.push({ tone: 'warn', icon: '🔔', title: 'مبالغ معلّقة في الدفع: ' + money(epSnap.pend), sub: 'تحتاج تأكيد إقفال يومي لتجنب فجوة الدرج.' });
    if (!alerts.length) alerts.push({ tone: 'ok', icon: '✅', title: 'مؤشرات الشركة ممتازة ومتوازنة', sub: 'مفيش إنذارات عاجلة في النطاق المحدد حالياً.' });

    // Executive Narrative Story
    var topCo = compRows.slice().sort(function (a, b) { return b.net - a.net; })[0];
    var topCat = catRows[0];
    var topProv = provRows[0];
    var revDelta = (prev && prev.totalRev > 0) ? ((cur.totalRev - prev.totalRev) / prev.totalRev * 100) : null;
    var profDelta = (prev && Math.abs(prev.netProfit) > 0.01) ? ((cur.netProfit - prev.netProfit) / Math.abs(prev.netProfit) * 100) : null;
    var story = 'خلال ' + R.label + '، حقّقت الشركة إيرادات إجمالية ' + money(cur.totalRev) +
      (revDelta != null ? ' (' + (revDelta >= 0 ? '▲ نمو ' : '▼ تراجع ') + pct(Math.abs(revDelta)) + ' عن الفترة السابقة)' : '') +
      '، وصافي ربح موحّد ' + money(cur.netProfit) + ' بهامش ' + pct(cur.margin) +
      (profDelta != null ? ' (' + (profDelta >= 0 ? '▲ ' : '▼ ') + pct(Math.abs(profDelta)) + ')' : '') + '. ';
    if (topCo && compRows.length > 1) story += 'أعلى شركة ربحاً: ' + topCo.name + ' (' + money(topCo.net) + '). ';
    if (topCat) story += 'أقوى فئة مبيعاً: ' + topCat.name + ' (' + money(topCat.profit) + ' ربح). ';
    if (topProv) story += 'أفضل مزود دفع: ' + topProv.name + ' (' + money(topProv.profit) + '). ';
    story += 'السيولة الحية الآن ' + money(totalCash) + ' ومستحقاتنا المفتوحة ' + money(totalAr) + '.';

    return {
      R: R, cos: cos, brOpts: brOpts, cashierOpts: cashierOpts, effCo: effCo,
      cur: cur, prev: prev, wiNet: wiNet, wiDiff: wiDiff,
      series: series, compRows: compRows, catRows: catRows, topProds: topProds,
      provRows: provRows, cashierRows: cashierRows,
      cashDrawer: cashDrawer, walTotal: walTotal, totalCash: totalCash,
      invCost: invCost, invSell: invSell, lowStockCount: lowStock.length, outStockCount: outStock.length,
      shopArTotal: shopArTotal, epDue: epSnap.due, epPayable: epSnap.payable, epPend: epSnap.pend,
      totalAr: totalAr, totalAp: totalAp, shopDebtRows: shopDebtRows.slice(0, 12),
      alerts: alerts, story: story, revDelta: revDelta, profDelta: profDelta
    };
  }

  /* ---------- Micro SVG Sparkline ---------- */
  function sparkSvg(vals, color) {
    var arr = (vals || []).slice(-14);
    if (arr.length < 2) return '';
    var W = 68, H = 22, pad = 2;
    var min = Math.min.apply(null, arr), max = Math.max.apply(null, arr);
    if (max === min) max = min + 1;
    var pts = arr.map(function (v, i) {
      var x = pad + (i / (arr.length - 1)) * (W - pad * 2);
      var y = H - pad - ((v - min) / (max - min)) * (H - pad * 2);
      return x.toFixed(1) + ',' + y.toFixed(1);
    });
    return '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" style="display:block;flex-shrink:0">' +
      '<polyline fill="none" stroke="' + color + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" points="' + pts.join(' ') + '"/></svg>';
  }

  function kpiCard(title, val, sub, delta, color, sparkVals) {
    var dHtml = delta == null ? '' : '<span style="font-size:10.5px;font-weight:700;white-space:nowrap;color:' + (delta >= 0 ? '#10b981' : '#ef4444') + '">' + (delta >= 0 ? '▲' : '▼') + pct(Math.abs(delta)) + '</span>';
    return '<div class="bi-kpi" style="border-top:3px solid ' + color + '">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px">' +
      '<small class="bi-mut" style="font-size:11px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc2(title) + '</small>' + dHtml + '</div>' +
      '<div style="display:flex;justify-content:space-between;align-items:end;gap:6px;margin-top:6px">' +
      '<b style="font-size:18px;line-height:1.15;color:var(--bi-tx);white-space:nowrap">' + val + '</b>' +
      (sparkVals ? sparkSvg(sparkVals, color) : '') + '</div>' +
      (sub ? '<div class="bi-mut" style="font-size:10.5px;margin-top:5px">' + sub + '</div>' : '') + '</div>';
  }

  function deltaVal(cur, prev) {
    if (prev == null || Math.abs(prev) < 0.01) return null;
    return ((cur - prev) / Math.abs(prev)) * 100;
  }

  function hasAnyXf() {
    var x = STATE.xf;
    return !!(x.co || x.cat || x.prov || x.cashier || x.bucket);
  }

  /* ---------- Render Main Dashboard HTML ---------- */
  function buildHtml() {
    var A = compute();
    LAST = A;
    var P = activePalette();
    var cfg = getCfg();
    var vars = '--bi-acc:' + P.pri + ';--bi-acc2:' + P.pri2 + ';--bi-soft:' + P.soft + ';--bi-bg:' + P.bg + ';--bi-card:' + P.card + ';--bi-card2:' + P.card2 + ';--bi-tx:' + P.tx + ';--bi-mut:' + P.mut + ';--bi-bd:' + P.bd + ';';

    var css = '<style id="biStyle">' +
      '.bi-wrap{background:var(--bi-bg);color:var(--bi-tx);border-radius:16px;padding:12px;border:1px solid var(--bi-bd);max-width:100%;overflow-x:hidden}' +
      '.bi-hero{background:linear-gradient(135deg,' + P.priSolid + ' 0%,' + P.pri2 + ' 100%);color:#fff;border-radius:14px;padding:14px 16px;margin-bottom:10px;box-shadow:0 8px 24px rgba(0,0,0,.14)}' +
      '.bi-card{background:var(--bi-card);border:1px solid var(--bi-bd);border-radius:14px;padding:12px;min-width:0;max-width:100%;box-shadow:0 2px 10px rgba(0,0,0,.04)}' +
      '.bi-kpi{background:var(--bi-card);border:1px solid var(--bi-bd);border-radius:12px;padding:11px 12px;min-width:0;transition:transform .14s,box-shadow .14s}' +
      '.bi-kpi:hover{transform:translateY(-2px);box-shadow:0 6px 18px rgba(0,0,0,.08)}' +
      '.bi-grid-kpi{display:grid;grid-template-columns:repeat(auto-fit,minmax(205px,1fr));gap:10px;margin-bottom:10px}' +
      '.bi-grid-2{display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:10px;margin-bottom:10px}' +
      '.bi-mut{color:var(--bi-mut)}' +
      '.bi-btn{border:1px solid var(--bi-bd);background:var(--bi-card2);color:var(--bi-tx);border-radius:9px;padding:5px 10px;font-size:12px;font-weight:600;cursor:pointer;font-family:inherit;transition:all .14s;white-space:nowrap}' +
      '.bi-btn:hover{border-color:var(--bi-acc)}' +
      '.bi-btn.on{background:var(--bi-acc);color:' + (P.dk ? '#06141a' : '#fff') + ';border-color:var(--bi-acc)}' +
      '.bi-btn-w{border:1px solid rgba(255,255,255,.35);background:rgba(255,255,255,.16);color:#fff;border-radius:9px;padding:5px 10px;font-size:12px;font-weight:700;cursor:pointer;font-family:inherit;white-space:nowrap}' +
      '.bi-btn-w:hover{background:rgba(255,255,255,.28)}' +
      '.bi-wrap .bi-sel,.bi-wrap .bi-inp{width:auto!important;max-width:170px;min-width:0;flex:0 1 auto;margin:0;border:1px solid var(--bi-bd);background:var(--bi-card2);color:var(--bi-tx);border-radius:8px;padding:5px 8px;font-size:12px;font-family:inherit}' +
      '.bi-wrap #biCustomColor{width:26px!important;height:22px!important;flex:0 0 auto;margin:0}' +
      '.bi-wrap input[type="range"]{width:auto!important;margin:0}' +
      '.bi-chip{display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:999px;background:var(--bi-soft);color:var(--bi-acc);font-size:11px;font-weight:700;cursor:pointer;border:1px solid ' + hexToRgba(P.pri, 0.35) + '}' +
      '.bi-ch{position:relative;height:240px;width:100%;max-width:100%;min-width:0;margin-top:8px}' +
      '.bi-bar-bg{height:8px;background:var(--bi-bd);border-radius:999px;overflow:hidden}' +
      '.bi-tw{overflow-x:auto;margin-top:8px}' +
      '.bi-tw table{width:100%;border-collapse:collapse;font-size:12px}' +
      '.bi-tw th{color:var(--bi-mut);font-weight:700;text-align:right;padding:7px 8px;border-bottom:1px solid var(--bi-bd);white-space:nowrap}' +
      '.bi-tw td{padding:7px 8px;border-bottom:1px solid var(--bi-bd);color:var(--bi-tx);white-space:nowrap}' +
      '.bi-swatch{width:20px;height:20px;border-radius:50%;cursor:pointer;border:2px solid transparent;display:inline-block;transition:transform .12s;flex:0 0 auto}' +
      '.bi-swatch.on{border-color:#fff;box-shadow:0 0 0 2px var(--bi-tx);transform:scale(1.12)}' +
      '@media (max-width:480px){.bi-wrap{padding:8px}.bi-grid-kpi{grid-template-columns:repeat(2,minmax(0,1fr))}.bi-wrap .bi-sel,.bi-wrap .bi-inp{max-width:145px}.bi-ch{height:215px}}' +
      '</style>';

    var h = css + '<div id="biRoot" class="bi-wrap" style="' + vars + '">';

    // HERO HEADER
    h += '<div class="bi-hero">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">' +
      '<div><div style="font-size:19px;font-weight:900">📈 بوابة المدير التنفيذية — BI</div>' +
      '<div style="font-size:11.5px;opacity:.9;margin-top:2px">' + esc2(A.R.label) + ' · ' + (A.effCo === '__all' ? ('كل الشركات (' + A.cos.length + ')') : esc2(companyName(A.effCo))) + ' · آخر تحديث: ' + esc2(nowStr()) + '</div></div>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">' +
      '<button class="bi-btn-w" id="biThemeBtn" title="تبديل فاتح/ليلي">' + (P.dk ? '☀️ فاتح' : '🌙 ليلي') + '</button>' +
      '<button class="bi-btn-w" id="biViewsBtn">💾 العروض</button>' +
      '<button class="bi-btn-w" id="biTvBtn">📺 وضع TV</button>' +
      '<button class="bi-btn-w" id="biExportBtn" style="background:#fff;color:' + P.priSolid + '">📤 حفظ وإرسال</button>' +
      '</div></div>' +
      // Accent Palette Row
      '<div style="display:flex;gap:7px;align-items:center;flex-wrap:wrap;margin-top:10px;padding-top:8px;border-top:1px solid rgba(255,255,255,.2)">' +
      '<span style="font-size:11px;opacity:.9">🎨 اللون:</span>' +
      Object.keys(PALETTES).map(function (k) {
        return '<span class="bi-swatch ' + (P.key === k ? 'on' : '') + '" data-biacc="' + k + '" title="' + PALETTES[k].label + '" style="background:' + PALETTES[k].pri + '"></span>';
      }).join('') +
      '<input id="biCustomColor" type="color" value="' + safeHex(PALETTES[P.key] ? PALETTES[P.key].pri : P.key, '#2563eb') + '" title="اختر أي لون" style="width:24px;height:22px;padding:0;border:1px solid rgba(255,255,255,.5);border-radius:6px;background:transparent;cursor:pointer">' +
      '<span style="font-size:10.5px;opacity:.85;margin-inline-start:auto">Magd ERP v2.6.0 · اضغط على أي عمود/قطاع لفلترة الصفحة كلها</span>' +
      '</div></div>';

    // Saved Views Panel
    if (STATE.showViews) {
      h += '<div class="bi-card" style="margin-bottom:12px;border-right:4px solid var(--bi-acc)">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px">' +
        '<b>💾 العروض المحفوظة (Saved Views)</b>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap"><input id="biViewName" class="bi-inp" placeholder="اسم العرض (مثال: تقرير الصباح)" style="width:180px"><button class="bi-btn on" id="biSaveView">حفظ الحالي</button></div></div>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
        (cfg.views.length ? cfg.views.map(function (v, idx) {
          return '<span class="bi-chip" data-biloadv="' + idx + '">📌 ' + esc2(v.name) + ' <b data-bidelv="' + idx + '" style="margin-inline-start:4px;color:var(--bi-tx)">✕</b></span>';
        }).join('') : '<span class="bi-mut" style="font-size:11.5px">مفيش عروض محفوظة بعد — اضبط الفلاتر واحفظها هنا لفتحها بضغطة واحدة.</span>') +
        '</div></div>';
    }

    // Export Modal / Panel
    if (STATE.showExport) {
      h += '<div class="bi-card" style="margin-bottom:12px;border:2px solid var(--bi-acc);background:var(--bi-card)">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px">' +
        '<b style="font-size:15px">📤 حفظ وإرسال الداش بورد للمدير</b>' +
        '<button class="bi-btn" id="biExportClose">✕ إغلاق</button></div>' +
        '<div style="display:flex;gap:14px;flex-wrap:wrap;padding:8px 10px;border-radius:10px;background:var(--bi-card2);border:1px solid var(--bi-bd);margin-bottom:10px;font-size:12px">' +
        '<span><b>🔒 الخصوصية قبل التصدير:</b></span>' +
        '<label style="cursor:pointer"><input type="checkbox" id="biMaskPhones" ' + (STATE.maskPhones ? 'checked' : '') + '> إخفاء أرقام الهواتف</label>' +
        '<label style="cursor:pointer"><input type="checkbox" id="biMaskCost" ' + (STATE.maskCost ? 'checked' : '') + '> إخفاء التكاليف الدقيقة</label>' +
        '<label style="cursor:pointer"><input type="checkbox" id="biMaskNames" ' + (STATE.maskNames ? 'checked' : '') + '> إخفاء أسماء العملاء</label>' +
        '</div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
        '<button class="bi-btn on" id="biDoHtml">🌐 تنزيل ملف HTML تفاعلي (يعمل أوفلاين زي Power BI)</button>' +
        '<button class="bi-btn on" id="biDoPng" style="background:#059669;border-color:#059669;color:#fff">📸 تنزيل صورة PNG عالية الدقة لواتساب</button>' +
        '<button class="bi-btn" id="biDoPdf">🖨️ طباعة / حفظ PDF (A4 أفقية)</button>' +
        '<button class="bi-btn" id="biDoWa">📲 إرسال ملخص واتساب</button>' +
        '</div>' +
        '<div class="bi-mut" style="font-size:11px;margin-top:8px">✅ ملف الـ HTML تفاعلي بالكامل (فلاتر + رسوم + فاتح/ليلي) ويفتح على أي موبايل أو كمبيوتر بدون إنترنت، ولا يحتوي أبداً على أي كلمات سر أو مفاتيح.</div></div>';
    }

    // GLOBAL SLICERS BAR
    h += '<div class="bi-card" style="margin-bottom:12px">' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">' +
      [[1, 'اليوم'], [7, '7ي'], [30, '30ي'], [90, '90ي'], [365, '12ش'], [0, 'الكل']].map(function (r) {
        return '<button class="bi-btn ' + (STATE.range === r[0] ? 'on' : '') + '" data-bir="' + r[0] + '">' + r[1] + '</button>';
      }).join('') +
      '<input id="biFrom" type="date" class="bi-inp" value="' + esc2(STATE.dFrom) + '" title="من تاريخ">' +
      '<input id="biTo" type="date" class="bi-inp" value="' + esc2(STATE.dTo) + '" title="إلى تاريخ">' +
      '<select id="biCo" class="bi-sel"><option value="__all">🏢 كل الشركات (' + A.cos.length + ')</option>' +
      A.cos.map(function (c) { return '<option value="' + esc2(c.id) + '" ' + (STATE.co === c.id ? 'selected' : '') + '>' + esc2(c.name) + '</option>'; }).join('') +
      '</select>' +
      (A.brOpts.length > 1 ? '<select id="biBr" class="bi-sel"><option value="">كل الفروع</option>' +
        A.brOpts.map(function (b) { return '<option value="' + esc2(b.id) + '" ' + (STATE.br === b.id ? 'selected' : '') + '>' + esc2(b.name) + '</option>'; }).join('') +
        '</select>' : '') +
      '<select id="biAct" class="bi-sel">' +
      '<option value="all" ' + (STATE.act === 'all' ? 'selected' : '') + '>النشاط: الكل</option>' +
      '<option value="shop" ' + (STATE.act === 'shop' ? 'selected' : '') + '>🛍️ المحل فقط</option>' +
      '<option value="epay" ' + (STATE.act === 'epay' ? 'selected' : '') + '>💳 الدفع فقط</option>' +
      '</select>' +
      (A.cashierOpts.length ? '<select id="biCashier" class="bi-sel"><option value="">كل الكاشير</option>' +
        A.cashierOpts.map(function (u) { return '<option value="' + esc2(u) + '" ' + (STATE.cashier === u ? 'selected' : '') + '>' + esc2(u) + '</option>'; }).join('') +
        '</select>' : '') +
      '<button class="bi-btn" id="biReset" title="تصفير كل الفلاتر">🔄 تصفير</button>' +
      '</div>';

    // Active Cross-filter Chips
    if (hasAnyXf()) {
      h += '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:8px;padding-top:8px;border-top:1px dashed var(--bi-bd);font-size:11px">' +
        '<span class="bi-mut">فلتر تفاعلي نشط:</span>';
      if (STATE.xf.co) h += '<span class="bi-chip" data-bixf="co">🏢 ' + esc2(companyName(STATE.xf.co)) + ' ✕</span>';
      if (STATE.xf.cat) h += '<span class="bi-chip" data-bixf="cat">📦 ' + esc2(STATE.xf.cat) + ' ✕</span>';
      if (STATE.xf.prov) h += '<span class="bi-chip" data-bixf="prov">💳 ' + esc2(STATE.xf.prov) + ' ✕</span>';
      if (STATE.xf.cashier) h += '<span class="bi-chip" data-bixf="cashier">👤 ' + esc2(STATE.xf.cashier) + ' ✕</span>';
      if (STATE.xf.bucket) h += '<span class="bi-chip" data-bixf="bucket">📅 ' + esc2(STATE.xf.bucket) + ' ✕</span>';
      h += '</div>';
    }
    h += '</div>';

    // EXECUTIVE STORY
    h += '<div class="bi-card" style="margin-bottom:12px;border-right:4px solid var(--bi-acc);background:linear-gradient(90deg,var(--bi-card),var(--bi-soft))">' +
      '<b style="font-size:12.5px">📝 ملخص المدير الآلي</b>' +
      '<div style="font-size:12.5px;margin-top:4px;line-height:1.65">' + esc2(A.story) + '</div></div>';

    // ROW 1: KPIs WITH SPARKLINES
    var revSpk = A.series.map(function (s) { return s.rev; });
    var netSpk = A.series.map(function (s) { return s.net; });
    var invPct = A.invCost > 0 ? Math.min(100, (A.lowStockCount / Math.max(1, rawArr('products').length)) * 100) : 0;
    h += '<div class="bi-grid-kpi">' +
      kpiCard('إجمالي الإيرادات', money(A.cur.totalRev), 'محل ' + money(A.cur.shopRev) + ' + عمولات ' + money(A.cur.epFee), A.revDelta, P.pri, revSpk) +
      kpiCard('صافي الربح الموحّد', money(A.cur.netProfit), 'هامش ' + pct(A.cur.margin) + ' · مصروف ' + money(A.cur.expAmt), A.profDelta, A.cur.netProfit >= 0 ? P.ok : P.bad, netSpk) +
      kpiCard('السيولة المتاحة الآن', money(A.totalCash), 'درج ' + money(A.cashDrawer) + ' · محافظ ' + money(A.walTotal), null, '#0284c7') +
      kpiCard('لنا vs علينا', money(A.totalAr), 'علينا ' + money(A.totalAp) + (A.epPend ? ' · معلّق ' + money(A.epPend) : ''), null, A.totalAr > A.totalCash ? P.warn : '#8b5cf6') +
      kpiCard('قيمة المخزون (تكلفة)', money(A.invCost), 'نفد ' + ar(A.outStockCount) + ' · ناقص ' + ar(A.lowStockCount) + ' (' + pct(invPct) + ')', null, A.outStockCount ? P.bad : '#059669') +
      kpiCard('الفواتير والعمليات', ar(A.cur.totalOps), 'متوسط الفاتورة ' + money(A.cur.aov) + ' · خصم ' + money(A.cur.shopDisc), null, '#d97706') +
      '</div>';

    // ROW 2: WHAT-IF + GOALS
    var wiActive = STATE.wi.pricePct !== 0 || STATE.wi.expPct !== 0 || STATE.wi.feePct !== 0;
    h += '<div class="bi-grid-2">' +
      // What-If Simulator
      '<div class="bi-card">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px"><b>🎛️ محاكي «ماذا لو؟» (What-If)</b>' +
      (wiActive ? '<button class="bi-btn" id="biWiReset" style="padding:2px 8px;font-size:11px">تصفير</button>' : '') + '</div>' +
      '<div style="display:grid;gap:8px;margin-top:8px;font-size:11.5px">' +
      '<label style="display:flex;justify-content:space-between;gap:8px;align-items:center"><span>تعديل أسعار البيع: <b id="biWiPv">' + (STATE.wi.pricePct > 0 ? '+' : '') + STATE.wi.pricePct + '%</b></span><input id="biWiP" type="range" min="-20" max="30" step="1" value="' + STATE.wi.pricePct + '" style="flex:1;max-width:160px;accent-color:' + P.pri + '"></label>' +
      '<label style="display:flex;justify-content:space-between;gap:8px;align-items:center"><span>تعديل المصروفات: <b id="biWiEv">' + (STATE.wi.expPct > 0 ? '+' : '') + STATE.wi.expPct + '%</b></span><input id="biWiE" type="range" min="-40" max="30" step="1" value="' + STATE.wi.expPct + '" style="flex:1;max-width:160px;accent-color:' + P.pri + '"></label>' +
      '<label style="display:flex;justify-content:space-between;gap:8px;align-items:center"><span>تعديل عمولات الدفع: <b id="biWiFv">' + (STATE.wi.feePct > 0 ? '+' : '') + STATE.wi.feePct + '%</b></span><input id="biWiF" type="range" min="-30" max="50" step="1" value="' + STATE.wi.feePct + '" style="flex:1;max-width:160px;accent-color:' + P.pri + '"></label>' +
      '</div>' +
      '<div style="margin-top:10px;padding:8px 10px;border-radius:10px;background:var(--bi-soft);display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px">' +
      '<span style="font-size:11.5px">صافي الربح المتوقع:</span>' +
      '<div><b id="biWiOut" style="font-size:16px;color:' + (A.wiNet >= 0 ? P.ok : P.bad) + '">' + money(A.wiNet) + '</b> ' +
      '<small id="biWiDiff" style="font-weight:700;color:' + (A.wiDiff >= 0 ? P.ok : P.bad) + '">(' + (A.wiDiff >= 0 ? '+' : '') + money(A.wiDiff) + ')</small></div></div></div>' +

      // Targets (Target vs Actual)
      '<div class="bi-card">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px"><b>🎯 الأهداف الشهرية (Target vs Actual)</b>' +
      '<button class="bi-btn" id="biGoalsToggle" style="padding:2px 8px;font-size:11px">' + (STATE.showGoalsEdit ? 'إغلاق' : '✏️ تعديل') + '</button></div>' +
      '<div style="margin-top:8px">' +
      A.compRows.map(function (c) {
        var gp = c.goal > 0 ? Math.min(100, c.goalPct) : 0;
        var gcol = c.goalPct >= 100 ? P.ok : c.goalPct >= 65 ? P.pri : P.warn;
        return '<div style="margin:8px 0">' +
          '<div style="display:flex;justify-content:space-between;font-size:12px;gap:6px"><span><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:' + c.color + ';margin-left:5px"></span><b>' + esc2(c.name) + '</b></span>' +
          '<span style="font-weight:700;color:' + (c.goal > 0 ? gcol : P.mut) + '">' + (c.goal > 0 ? (pct(c.goalPct) + ' (' + moneyShort(c.rev) + ' / ' + moneyShort(c.goal) + ')') : 'بدون هدف') + '</span></div>' +
          '<div class="bi-bar-bg" style="margin-top:4px"><div style="width:' + gp.toFixed(1) + '%;height:100%;background:' + (c.goal > 0 ? gcol : P.bd) + ';border-radius:999px"></div></div>' +
          (STATE.showGoalsEdit ? '<div style="margin-top:4px;display:flex;gap:6px;align-items:center"><small class="bi-mut">الهدف:</small><input class="bi-inp" type="number" min="0" data-bigoal="' + esc2(c.id) + '" value="' + c.goal + '" style="width:120px"></div>' : '') +
          '</div>';
      }).join('') +
      (STATE.showGoalsEdit ? '<button class="bi-btn on" id="biGoalsSave" style="margin-top:6px">حفظ الأهداف</button>' : '') +
      '</div></div></div>';

    // ROW 3: MAIN CHARTS (TREND + WATERFALL)
    h += '<div class="bi-grid-2">' +
      '<div class="bi-card"><b>📊 اتجاه الإيرادات وصافي الربح <small class="bi-mut" style="font-weight:400">(اضغط لفلترة الفترة)</small></b><div class="bi-ch"><canvas id="biTrendCh"></canvas></div></div>' +
      '<div class="bi-card"><b>🧱 جسر صافي الربح (Profit Waterfall)</b><div class="bi-ch"><canvas id="biWaterfallCh"></canvas></div></div>' +
      '</div>';

    // ROW 4: COMPANIES COMPARISON
    if (A.compRows.length > 0) {
      h += '<div class="bi-card" style="margin-bottom:12px">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px"><b>🏢 مقارنة الشركات جنباً إلى جنب <small class="bi-mut" style="font-weight:400">(اضغط على الشركة لفلترة كل الداش بورد)</small></b></div>' +
        '<div class="bi-grid-2" style="margin-bottom:0;margin-top:6px">' +
        '<div class="bi-ch" style="height:220px"><canvas id="biCompCh"></canvas></div>' +
        '<div class="bi-tw"><table><thead><tr><th>الشركة</th><th>الإيرادات</th><th>الصافي</th><th>هامش%</th><th>الحصة%</th><th>الهدف%</th></tr></thead><tbody>' +
        A.compRows.map(function (c) {
          var sel = STATE.xf.co === c.id;
          return '<tr data-bicorow="' + esc2(c.id) + '" style="cursor:pointer;' + (sel ? 'background:var(--bi-soft);font-weight:700' : '') + '">' +
            '<td><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:' + c.color + ';margin-left:5px"></span><b>' + esc2(c.name) + '</b></td>' +
            '<td>' + money(c.rev) + '</td>' +
            '<td style="color:' + (c.net >= 0 ? P.ok : P.bad) + '"><b>' + money(c.net) + '</b></td>' +
            '<td>' + pct(c.margin) + '</td><td>' + pct(c.share) + '</td><td>' + (c.goal > 0 ? pct(c.goalPct) : '—') + '</td></tr>';
        }).join('') +
        '</tbody></table></div></div></div>';
    }

    // ROW 5: 2x2 CHANNELS GRID
    h += '<div class="bi-grid-2">' +
      '<div class="bi-card"><b>📦 أعلى الفئات ربحاً <small class="bi-mut" style="font-weight:400">(اضغط للفلترة)</small></b><div class="bi-ch"><canvas id="biCatCh"></canvas></div></div>' +
      '<div class="bi-card"><div style="display:flex;justify-content:space-between;align-items:center"><b>💳 أداء مزودي الدفع <small class="bi-mut" style="font-weight:400">(اضغط للفلترة)</small></b>' +
      '<button class="bi-btn" id="biProvMode" style="padding:2px 8px;font-size:11px">' + (STATE.provMode === 'bar' ? '◔ دائري' : '▐ أعمدة') + '</button></div><div class="bi-ch"><canvas id="biProvCh"></canvas></div></div>' +
      '</div>';

    h += '<div class="bi-grid-2">' +
      '<div class="bi-card"><b>👤 أداء الكاشير والفريق <small class="bi-mut" style="font-weight:400">(اضغط للفلترة)</small></b><div class="bi-ch"><canvas id="biCashierCh"></canvas></div></div>' +
      '<div class="bi-card"><b>🚨 رادار التنبيهات الذكية</b><div style="margin-top:8px;display:grid;gap:7px">' +
      A.alerts.map(function (al) {
        var col = al.tone === 'bad' ? P.bad : al.tone === 'warn' ? P.warn : P.ok;
        return '<div style="padding:8px 10px;border-radius:10px;border-right:4px solid ' + col + ';background:' + hexToRgba(col, 0.10) + '">' +
          '<b style="font-size:12.5px">' + al.icon + ' ' + esc2(al.title) + '</b>' +
          '<div class="bi-mut" style="font-size:11px;margin-top:2px">' + esc2(al.sub) + '</div></div>';
      }).join('') +
      '</div></div></div>';

    // ROW 6: EXECUTIVE SUMMARY TABLES
    h += '<div class="bi-card">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px">' +
      '<b>📋 جداول الملخص التنفيذي</b>' +
      '<div style="display:flex;gap:5px;flex-wrap:wrap">' +
      [['cos', 'أعلى الأصناف'], ['debts', 'أكبر المستحقات']].map(function (t) {
        return '<button class="bi-btn ' + (STATE.tblTab === t[0] ? 'on' : '') + '" data-bitbl="' + t[0] + '">' + t[1] + '</button>';
      }).join('') +
      '</div></div>';
    if (STATE.tblTab === 'cos') {
      h += '<div class="bi-tw"><table><thead><tr><th>الصنف</th><th>الكمية</th><th>الإيرادات</th><th>صافي الربح</th></tr></thead><tbody>' +
        (A.topProds.length ? A.topProds.map(function (p) {
          return '<tr><td><b>' + esc2(p.name) + '</b></td><td>' + ar(p.qty) + '</td><td>' + money(p.rev) + '</td><td style="color:' + (p.profit >= 0 ? P.ok : P.bad) + '"><b>' + money(p.profit) + '</b></td></tr>';
        }).join('') : '<tr><td colspan="4" class="bi-mut">لا توجد مبيعات في الفترة المحددة.</td></tr>') +
        '</tbody></table></div>';
    } else {
      h += '<div class="bi-tw"><table><thead><tr><th>العميل</th><th>الهاتف</th><th>المستحق</th><th>النوع</th></tr></thead><tbody>' +
        (A.shopDebtRows.length ? A.shopDebtRows.map(function (c, i) {
          return '<tr><td><b>' + esc2(STATE.maskNames ? maskName(c.name, i) : c.name) + '</b></td><td>' + esc2(STATE.maskPhones ? maskPhone(c.phone) : (c.phone || '—')) + '</td><td style="color:' + P.bad + '"><b>' + money(c.bal) + '</b></td><td>' + esc2(c.type) + '</td></tr>';
        }).join('') : '<tr><td colspan="4" class="bi-mut">لا توجد مستحقات مفتوحة.</td></tr>') +
        '</tbody></table></div>';
    }
    h += '</div></div>';
    return h;
  }

  /* ---------- Mount Chart.js Charts with Cross-Filtering ---------- */
  function destroyCharts() {
    Object.keys(CHARTS).forEach(function (k) {
      try { if (CHARTS[k] && CHARTS[k].destroy) CHARTS[k].destroy(); } catch (e) {}
    });
    CHARTS = {};
  }

  function mountCharts(A) {
    destroyCharts();
    if (typeof Chart === 'undefined') return;
    var P = activePalette();
    var leg = { labels: { color: P.tx, font: { size: 11 }, boxWidth: 11 } };
    var scale = function (title) {
      return {
        ticks: { color: P.mut, font: { size: 10.5 } },
        grid: { color: P.grid },
        title: title ? { display: true, text: title, color: P.mut, font: { size: 10 } } : { display: false }
      };
    };
    function mk(key, id, cfg) {
      var el = g(id);
      if (!el) return;
      try { CHARTS[key] = new Chart(el.getContext('2d'), cfg); } catch (e) {}
    }

    // 1. Trend Combo Chart (click to cross-filter bucket)
    mk('trend', 'biTrendCh', {
      type: 'bar',
      data: {
        labels: A.series.map(function (s) { return s.label; }),
        datasets: [
          { type: 'bar', label: 'الإيرادات', data: A.series.map(function (s) { return r2(s.rev); }), backgroundColor: hexToRgba(P.pri, 0.35), borderColor: P.pri, borderWidth: 1, borderRadius: 4 },
          { type: 'line', label: 'صافي الربح', data: A.series.map(function (s) { return r2(s.net); }), borderColor: P.ok, backgroundColor: P.ok, borderWidth: 2.4, tension: 0.32, pointRadius: 3 }
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        onClick: function (_ev, els) {
          if (!els || !els.length) return;
          var lbl = A.series[els[0].index].label;
          STATE.xf.bucket = (STATE.xf.bucket === lbl) ? '' : lbl;
          renderBi();
        },
        plugins: { legend: leg },
        scales: { x: scale(), y: scale('ج') }
      }
    });

    // 2. Profit Waterfall Chart
    var sRev = A.cur.shopRev, sCost = -A.cur.shopCost, sExp = -A.cur.expAmt, sEp = A.cur.epProfit, sSh = A.cur.shortage;
    var run = 0;
    var wfSteps = [
      { l: 'مبيعات', v: sRev, c: P.pri, base: 0, end: sRev },
      { l: 'تكلفة بضاعة', v: sCost, c: P.bad, base: sRev, end: sRev + sCost },
      { l: 'ربح الدفع', v: sEp, c: '#0284c7', base: sRev + sCost, end: sRev + sCost + sEp },
      { l: 'مصروفات', v: sExp, c: P.warn, base: sRev + sCost + sEp, end: sRev + sCost + sEp + sExp },
      { l: 'عجز محافظ', v: sSh, c: '#dc2626', base: sRev + sCost + sEp + sExp, end: sRev + sCost + sEp + sExp + sSh },
      { l: 'الصافي', v: A.cur.netProfit, c: A.cur.netProfit >= 0 ? P.ok : P.bad, base: 0, end: A.cur.netProfit }
    ];
    run = wfSteps;
    mk('wf', 'biWaterfallCh', {
      type: 'bar',
      data: {
        labels: run.map(function (w) { return w.l; }),
        datasets: [{
          label: 'ج',
          data: run.map(function (w) { return [r2(Math.min(w.base, w.end)), r2(Math.max(w.base, w.end))]; }),
          backgroundColor: run.map(function (w) { return w.c; }),
          borderRadius: 6
        }]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: function (ctx) { return money(run[ctx.dataIndex].v); }
            }
          }
        },
        scales: { x: scale(), y: scale('ج') }
      }
    });

    // 3. Companies Comparison
    if (A.compRows.length) {
      mk('comp', 'biCompCh', {
        type: 'bar',
        data: {
          labels: A.compRows.map(function (c) { return c.name; }),
          datasets: [
            { label: 'الإيرادات', data: A.compRows.map(function (c) { return c.rev; }), backgroundColor: hexToRgba(P.pri, 0.72), borderRadius: 6 },
            { label: 'صافي الربح', data: A.compRows.map(function (c) { return c.net; }), backgroundColor: A.compRows.map(function (c) { return c.net >= 0 ? P.ok : P.bad; }), borderRadius: 6 }
          ]
        },
        options: {
          responsive: true, maintainAspectRatio: false,
          onClick: function (_ev, els) {
            if (!els || !els.length) return;
            var id = A.compRows[els[0].index].id;
            STATE.xf.co = (STATE.xf.co === id) ? '' : id;
            renderBi();
          },
          plugins: { legend: leg },
          scales: { x: scale(), y: scale('ج') }
        }
      });
    }

    // 4. Categories Horizontal Bar
    if (A.catRows.length) {
      mk('cat', 'biCatCh', {
        type: 'bar',
        data: {
          labels: A.catRows.map(function (c) { return c.name; }),
          datasets: [{
            label: 'صافي الربح (ج)',
            data: A.catRows.map(function (c) { return r2(c.profit); }),
            backgroundColor: A.catRows.map(function (c, i) { return STATE.xf.cat && STATE.xf.cat !== c.name ? hexToRgba(P.mut, 0.25) : P.series[i % P.series.length]; }),
            borderRadius: 5
          }]
        },
        options: {
          indexAxis: 'y', responsive: true, maintainAspectRatio: false,
          onClick: function (_ev, els) {
            if (!els || !els.length) return;
            var nm = A.catRows[els[0].index].name;
            STATE.xf.cat = (STATE.xf.cat === nm) ? '' : nm;
            renderBi();
          },
          plugins: { legend: { display: false } },
          scales: { x: scale('ج'), y: scale() }
        }
      });
    }

    // 5. E-Pay Providers (bar or doughnut)
    if (A.provRows.length) {
      var isD = STATE.provMode === 'doughnut';
      mk('prov', 'biProvCh', {
        type: isD ? 'doughnut' : 'bar',
        data: {
          labels: A.provRows.map(function (p) { return p.name; }),
          datasets: [{
            label: isD ? 'الحركة (ج)' : 'صافي الربح (ج)',
            data: A.provRows.map(function (p) { return r2(isD ? p.amt : p.profit); }),
            backgroundColor: A.provRows.map(function (p, i) { return STATE.xf.prov && STATE.xf.prov !== p.name ? hexToRgba(P.mut, 0.25) : P.series[i % P.series.length]; }),
            borderRadius: isD ? 0 : 6,
            borderColor: P.dk ? '#111b2e' : '#fff',
            borderWidth: isD ? 1.5 : 0
          }]
        },
        options: {
          responsive: true, maintainAspectRatio: false,
          cutout: isD ? '56%' : undefined,
          onClick: function (_ev, els) {
            if (!els || !els.length) return;
            var nm = A.provRows[els[0].index].name;
            STATE.xf.prov = (STATE.xf.prov === nm) ? '' : nm;
            renderBi();
          },
          plugins: { legend: isD ? { position: 'bottom', labels: { color: P.tx, font: { size: 11 } } } : { display: false } },
          scales: isD ? undefined : { x: scale(), y: scale('ج') }
        }
      });
    }

    // 6. Cashiers Performance
    if (A.cashierRows.length) {
      mk('cashier', 'biCashierCh', {
        type: 'bar',
        data: {
          labels: A.cashierRows.map(function (c) { return c.name; }),
          datasets: [{
            label: 'المبيعات (ج)',
            data: A.cashierRows.map(function (c) { return r2(c.rev); }),
            backgroundColor: A.cashierRows.map(function (c, i) { return STATE.xf.cashier && STATE.xf.cashier !== c.name ? hexToRgba(P.mut, 0.25) : P.series[(i + 1) % P.series.length]; }),
            borderRadius: 5
          }]
        },
        options: {
          indexAxis: 'y', responsive: true, maintainAspectRatio: false,
          onClick: function (_ev, els) {
            if (!els || !els.length) return;
            var nm = A.cashierRows[els[0].index].name;
            STATE.xf.cashier = (STATE.xf.cashier === nm) ? '' : nm;
            renderBi();
          },
          plugins: { legend: { display: false } },
          scales: { x: scale('ج'), y: scale() }
        }
      });
    }
  }

  function renderBi() {
    try { if (typeof render === 'function') render(); } catch (e) {}
  }

  /* ---------- Export 1: High-Res PNG Poster (Offline Canvas, Zero External Deps) ---------- */
  function exportPng() {
    var A = LAST || compute();
    var P = activePalette();
    var W = 1440, pad = 36;
    var H = 1180;
    var c = document.createElement('canvas');
    c.width = W; c.height = H;
    var ctx = c.getContext('2d');
    if (!ctx) return;

    function rr(x, y, w, h, rad, fill, stroke) {
      ctx.beginPath();
      ctx.moveTo(x + rad, y);
      ctx.arcTo(x + w, y, x + w, y + h, rad);
      ctx.arcTo(x + w, y + h, x, y + h, rad);
      ctx.arcTo(x, y + h, x, y, rad);
      ctx.arcTo(x, y, x + w, y, rad);
      ctx.closePath();
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.5; ctx.stroke(); }
    }

    // Background
    ctx.fillStyle = P.bg;
    ctx.fillRect(0, 0, W, H);
    ctx.direction = 'rtl';

    // Header gradient
    var gr = ctx.createLinearGradient(0, 0, W, 120);
    gr.addColorStop(0, P.priSolid);
    gr.addColorStop(1, P.pri2);
    rr(pad, 28, W - pad * 2, 108, 18, gr);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'right';
    ctx.font = 'bold 34px system-ui, Tahoma, Arial';
    ctx.fillText('📈 تقرير بوابة المدير التنفيذية — Magd ERP BI', W - pad - 28, 76);
    ctx.font = '18px system-ui, Tahoma, Arial';
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillText(A.R.label + '  ·  ' + (A.effCo === '__all' ? ('كل الشركات (' + A.cos.length + ')') : companyName(A.effCo)) + '  ·  ' + nowStr(), W - pad - 28, 112);

    // Story box
    rr(pad, 154, W - pad * 2, 74, 14, P.card, P.bd);
    ctx.fillStyle = P.pri;
    ctx.fillRect(W - pad - 6, 154, 6, 74);
    ctx.fillStyle = P.tx;
    ctx.font = 'bold 17px system-ui, Tahoma, Arial';
    ctx.fillText('ملخص المدير: ' + A.story.slice(0, 125) + (A.story.length > 125 ? '…' : ''), W - pad - 22, 198);

    // 4 Main KPI cards
    var kpis = [
      ['إجمالي الإيرادات', money(A.cur.totalRev), 'محل + عمولات دفع', P.pri],
      ['صافي الربح الموحّد', money(A.cur.netProfit), 'هامش ' + pct(A.cur.margin), A.cur.netProfit >= 0 ? P.ok : P.bad],
      ['السيولة المتاحة الآن', money(A.totalCash), 'درج + محافظ حية', '#0284c7'],
      ['مستحقات لنا (AR)', money(A.totalAr), 'علينا ' + money(A.totalAp), '#8b5cf6']
    ];
    var kw = (W - pad * 2 - 48) / 4;
    kpis.forEach(function (k, i) {
      var x = W - pad - (i + 1) * kw - i * 16;
      rr(x, 248, kw, 118, 14, P.card, P.bd);
      ctx.fillStyle = k[3];
      ctx.fillRect(x, 248, kw, 5);
      ctx.textAlign = 'right';
      ctx.fillStyle = P.mut;
      ctx.font = 'bold 16px system-ui, Tahoma, Arial';
      ctx.fillText(k[0], x + kw - 18, 282);
      ctx.fillStyle = P.tx;
      ctx.font = 'bold 29px system-ui, Tahoma, Arial';
      ctx.fillText(k[1], x + kw - 18, 324);
      ctx.fillStyle = P.mut;
      ctx.font = '14px system-ui, Tahoma, Arial';
      ctx.fillText(k[2], x + kw - 18, 350);
    });

    // Embed 2 main Chart.js charts (Trend + Waterfall)
    function drawChartSnap(chartKey, title, x, y, w, h) {
      rr(x, y, w, h, 14, P.card, P.bd);
      ctx.fillStyle = P.tx;
      ctx.textAlign = 'right';
      ctx.font = 'bold 18px system-ui, Tahoma, Arial';
      ctx.fillText(title, x + w - 20, y + 32);
      var ch = CHARTS[chartKey];
      if (ch && ch.canvas) {
        try { ctx.drawImage(ch.canvas, x + 16, y + 48, w - 32, h - 64); } catch (e) {}
      }
    }
    var cw = (W - pad * 2 - 20) / 2;
    drawChartSnap('trend', 'اتجاه الإيرادات وصافي الربح', pad + cw + 20, 388, cw, 340);
    drawChartSnap('wf', 'جسر صافي الربح (Waterfall)', pad, 388, cw, 340);

    // Embed Companies chart + Providers chart
    drawChartSnap('comp', 'مقارنة الشركات', pad + cw + 20, 748, cw, 320);
    drawChartSnap('prov', 'أداء مزودي الدفع الإلكتروني', pad, 748, cw, 320);

    // Footer
    ctx.fillStyle = P.mut;
    ctx.textAlign = 'center';
    ctx.font = '15px system-ui, Tahoma, Arial';
    ctx.fillText('تم التوليد تلقائياً من Magd ERP v2.6.0 · بدون أي بيانات دخول أو كلمات سر' + (STATE.maskPhones || STATE.maskNames ? ' · وضع الخصوصية مفعّل' : ''), W / 2, H - 36);

    try {
      c.toBlob(function (blob) {
        if (!blob) return;
        if (window.MDX && window.MDX.downloadBlob) {
          window.MDX.downloadBlob(blob, 'magd-bi-report-' + new Date().toISOString().slice(0, 10) + '.png');
        }
        try { if (typeof toast === 'function') toast('تم حفظ صورة التقرير PNG ✅'); } catch (e) {}
      }, 'image/png');
    } catch (e) {}
  }

  /* ---------- Export 2: Standalone Offline Interactive HTML File (Power BI Viewer!) ---------- */
  function buildSnapshotPayload(A) {
    var P = activePalette();
    return {
      title: 'تقرير بوابة المدير التنفيذية — ' + (S.shop || 'Magd ERP'),
      version: 'v2.6.0',
      generatedAt: nowStr(),
      rangeLabel: A.R.label,
      dark: P.dk,
      accent: P.pri,
      accent2: P.pri2,
      privacy: { phones: STATE.maskPhones, cost: STATE.maskCost, names: STATE.maskNames },
      story: A.story,
      kpis: {
        totalRev: A.cur.totalRev,
        shopRev: A.cur.shopRev,
        epFee: A.cur.epFee,
        netProfit: A.cur.netProfit,
        margin: A.cur.margin,
        expAmt: STATE.maskCost ? null : A.cur.expAmt,
        totalCash: A.totalCash,
        cashDrawer: A.cashDrawer,
        walTotal: A.walTotal,
        totalAr: A.totalAr,
        totalAp: A.totalAp,
        invCost: STATE.maskCost ? null : A.invCost,
        totalOps: A.cur.totalOps,
        aov: A.cur.aov
      },
      series: A.series,
      compRows: A.compRows.map(function (c) {
        return { id: c.id, name: c.name, color: c.color, rev: c.rev, net: c.net, margin: c.margin, share: c.share, goal: c.goal, goalPct: c.goalPct };
      }),
      catRows: A.catRows.map(function (c) { return { name: c.name, rev: r2(c.rev), profit: r2(c.profit) }; }),
      provRows: A.provRows.map(function (p) { return { name: p.name, amt: r2(p.amt), profit: r2(p.profit), n: p.n }; }),
      cashierRows: A.cashierRows.map(function (c) { return { name: c.name, rev: r2(c.rev), profit: r2(c.profit), cnt: c.cnt }; }),
      topProds: A.topProds.map(function (p) { return { name: p.name, qty: p.qty, rev: r2(p.rev), profit: STATE.maskCost ? null : r2(p.profit) }; }),
      debts: A.shopDebtRows.map(function (d, i) {
        return { name: STATE.maskNames ? maskName(d.name, i) : d.name, phone: STATE.maskPhones ? maskPhone(d.phone) : (d.phone || '—'), bal: r2(d.bal), type: d.type };
      }),
      alerts: A.alerts
    };
  }

  function exportStandaloneHtml() {
    var A = LAST || compute();
    var snap = buildSnapshotPayload(A);
    var safeJson = JSON.stringify(snap).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
    var doc = '<!DOCTYPE html><html lang="ar" dir="rtl" data-theme="' + (snap.dark ? 'dark' : 'light') + '"><head>' +
      '<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<title>' + esc2(snap.title) + '</title>' +
      '<style>' +
      ':root{--bg:#f4f6f9;--card:#fff;--card2:#f8fafc;--tx:#0f172a;--mut:#64748b;--bd:#e2e8f0;--acc:' + snap.accent + ';--acc2:' + snap.accent2 + ';--ok:#10b981;--bad:#ef4444;--warn:#f59e0b}' +
      ':root[data-theme="dark"]{--bg:#0b1220;--card:#111b2e;--card2:#162238;--tx:#f1f5f9;--mut:#94a3b8;--bd:#243247;--ok:#4ade80;--bad:#f87171;--warn:#fbbf24}' +
      '*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--tx);font-family:system-ui,-apple-system,Tahoma,Arial,sans-serif;line-height:1.5;padding:16px}' +
      '.wrap{max-width:1280px;margin:0 auto}.hero{background:linear-gradient(135deg,var(--acc),var(--acc2));color:#fff;border-radius:16px;padding:18px 20px;margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px}' +
      '.btn{border:1px solid rgba(255,255,255,.35);background:rgba(255,255,255,.18);color:#fff;border-radius:9px;padding:6px 12px;font-weight:700;cursor:pointer;font-family:inherit}' +
      '.card{background:var(--card);border:1px solid var(--bd);border-radius:14px;padding:14px;margin-bottom:12px}' +
      '.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(185px,1fr));gap:10px;margin-bottom:12px}' +
      '.grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:12px;margin-bottom:12px}' +
      '.kpi{background:var(--card);border:1px solid var(--bd);border-radius:12px;padding:12px}.mut{color:var(--mut);font-size:12px}' +
      'table{width:100%;border-collapse:collapse;font-size:12.5px}th,td{padding:8px;border-bottom:1px solid var(--bd);text-align:right;white-space:nowrap}th{color:var(--mut)}' +
      '.tw{overflow-x:auto}.bar{height:10px;border-radius:999px;background:var(--bd);overflow:hidden}.bar>i{display:block;height:100%;border-radius:999px}' +
      '.pill{border:1px solid var(--bd);background:var(--card2);color:var(--tx);border-radius:999px;padding:4px 10px;font-size:12px;cursor:pointer;font-weight:600;font-family:inherit}.pill.on{background:var(--acc);color:#fff;border-color:var(--acc)}' +
      '@media print{body{padding:0}.no-print{display:none!important}}' +
      '</style></head><body><div class="wrap" id="app"></div>' +
      '<script>const D=' + safeJson + ';' +
      'const E=s=>String(s==null?"":s).replace(/[&<>"\x27]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","\\"":"&quot;","\x27":"&#39;"}[c]));' +
      'const M=v=>v==null?"مخفي":(Math.round((+v||0)*100)/100).toLocaleString("en-US")+" ج";' +
      'const P=v=>(Math.round((+v||0)*10)/10).toLocaleString("en-US")+"%";' +
      'let selCo="__all";' +
      'function barList(rows,lblK,valK,col){const mx=Math.max(1,...rows.map(r=>Math.abs(+r[valK]||0)));return rows.map(r=>`<div style="margin:8px 0"><div style="display:flex;justify-content:space-between;font-size:12px"><b>${E(r[lblK])}</b><b>${M(r[valK])}</b></div><div class="bar"><i style="width:${Math.max(3,Math.abs(+r[valK]||0)/mx*100).toFixed(1)}%;background:${(+r[valK]||0)<0?"var(--bad)":(col||"var(--acc)")}"></i></div></div>`).join("")||"<div class=mut>لا توجد بيانات</div>"}' +
      'function spark(arr){if(!arr.length)return"";const mx=Math.max(1,...arr.map(x=>x.rev)),W=560,H=150,p=26;const bw=(W-p*2)/arr.length;return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block">${arr.map((s,i)=>{const bh=Math.max(2,(Math.max(0,s.rev)/mx)*(H-p*2));const x=p+i*bw+2;return `<rect x="${x.toFixed(1)}" y="${(H-p-bh).toFixed(1)}" width="${Math.max(4,bw-4).toFixed(1)}" height="${bh.toFixed(1)}" rx="3" fill="var(--acc)" opacity=".75"><title>${E(s.label)}: إيراد ${M(s.rev)} | صافي ${M(s.net)}</title></rect>${arr.length<=16||i%3===0?`<text x="${(x+bw/2).toFixed(1)}" y="${H-8}" text-anchor="middle" font-size="9" fill="var(--mut)">${E(s.label)}</text>`:""}`}).join("")}</svg>`}' +
      'function render(){const dk=document.documentElement.getAttribute("data-theme")==="dark";const c=selCo==="__all"?null:D.compRows.find(x=>x.id===selCo);const rev=c?c.rev:D.kpis.totalRev,net=c?c.net:D.kpis.netProfit,mrg=c?c.margin:D.kpis.margin;' +
      'document.getElementById("app").innerHTML=`<div class="hero"><div><h2 style="margin:0;font-size:20px">${E(D.title)}</h2><div style="font-size:12px;opacity:.9;margin-top:4px">${E(D.rangeLabel)} · تاريخ اللقطة: ${E(D.generatedAt)} · ${E(D.version)}</div></div><div class="no-print" style="display:flex;gap:6px"><button class="btn" onclick="document.documentElement.setAttribute(\x27data-theme\x27,document.documentElement.getAttribute(\x27data-theme\x27)===\x27dark\x27?\x27light\x27:\x27dark\x27);render()">${dk?"☀️ فاتح":"🌙 ليلي"}</button><button class="btn" onclick="window.print()">🖨️ PDF</button></div></div>`+' +
      '`<div class="card no-print" style="display:flex;gap:6px;flex-wrap:wrap;align-items:center"><span class="mut">الشركة:</span><button class="pill ${selCo==="__all"?"on":""}" onclick="selCo=\x27__all\x27;render()">🏢 الكل</button>${D.compRows.map(x=>`<button class="pill ${selCo===x.id?"on":""}" onclick="selCo=\x27${E(x.id)}\x27;render()">${E(x.name)}</button>`).join("")}</div>`+' +
      '`<div class="card" style="border-right:4px solid var(--acc)"><b>📝 ملخص المدير</b><div style="margin-top:4px;font-size:13px">${E(D.story)}</div></div>`+' +
      '`<div class="grid"><div class="kpi" style="border-top:3px solid var(--acc)"><div class="mut">إجمالي الإيرادات</div><b style="font-size:22px">${M(rev)}</b></div><div class="kpi" style="border-top:3px solid ${net>=0?"var(--ok)":"var(--bad)"}"><div class="mut">صافي الربح</div><b style="font-size:22px;color:${net>=0?"var(--ok)":"var(--bad)"}">${M(net)}</b><div class="mut">هامش ${P(mrg)}</div></div><div class="kpi" style="border-top:3px solid #0284c7"><div class="mut">السيولة الحية</div><b style="font-size:22px">${M(D.kpis.totalCash)}</b><div class="mut">درج ${M(D.kpis.cashDrawer)} · محافظ ${M(D.kpis.walTotal)}</div></div><div class="kpi" style="border-top:3px solid #8b5cf6"><div class="mut">لنا / علينا</div><b style="font-size:22px">${M(D.kpis.totalAr)}</b><div class="mut">علينا ${M(D.kpis.totalAp)}</div></div></div>`+' +
      '`<div class="grid2"><div class="card"><b>📊 اتجاه الإيرادات</b>${spark(D.series)}</div><div class="card"><b>🏢 مقارنة الشركات</b><div class="tw"><table><thead><tr><th>الشركة</th><th>إيرادات</th><th>صافي</th><th>هامش%</th><th>الحصة%</th></tr></thead><tbody>${D.compRows.map(x=>`<tr><td><b>${E(x.name)}</b></td><td>${M(x.rev)}</td><td style="color:${x.net>=0?"var(--ok)":"var(--bad)"}"><b>${M(x.net)}</b></td><td>${P(x.margin)}</td><td>${P(x.share)}</td></tr>`).join("")}</tbody></table></div></div></div>`+' +
      '`<div class="grid2"><div class="card"><b>📦 أعلى الفئات ربحاً</b>${barList(D.catRows,"name","profit","var(--acc)")}</div><div class="card"><b>💳 أداء مزودي الدفع</b>${barList(D.provRows,"name","profit","#0284c7")}</div></div>`+' +
      '`<div class="grid2"><div class="card"><b>👤 أداء الكاشير</b>${barList(D.cashierRows,"name","rev","#8b5cf6")}</div><div class="card"><b>🚨 التنبيهات</b>${D.alerts.map(a=>`<div style="margin:6px 0;padding:8px;border-radius:8px;background:var(--card2);border-right:3px solid ${a.tone==="bad"?"var(--bad)":a.tone==="warn"?"var(--warn)":"var(--ok)"}"><b>${E(a.icon)} ${E(a.title)}</b><div class="mut">${E(a.sub)}</div></div>`).join("")}</div></div>`+' +
      '`<div class="grid2"><div class="card"><b>🏆 أعلى الأصناف</b><div class="tw"><table><thead><tr><th>الصنف</th><th>كمية</th><th>إيراد</th><th>ربح</th></tr></thead><tbody>${D.topProds.map(p=>`<tr><td>${E(p.name)}</td><td>${p.qty}</td><td>${M(p.rev)}</td><td>${M(p.profit)}</td></tr>`).join("")}</tbody></table></div></div><div class="card"><b>⏳ أكبر المستحقات</b><div class="tw"><table><thead><tr><th>العميل</th><th>الهاتف</th><th>المبلغ</th></tr></thead><tbody>${D.debts.map(d=>`<tr><td>${E(d.name)}</td><td>${E(d.phone)}</td><td>${M(d.bal)}</td></tr>`).join("")||"<tr><td colspan=3 class=mut>لا يوجد</td></tr>"}</tbody></table></div></div></div>`+' +
      '`<div class="mut" style="text-align:center;padding:12px">تقرير تفاعلي مستقل من Magd ERP ${E(D.version)} — يعمل بدون إنترنت ولا يتضمن أي كلمات سر أو مفاتيح.</div>`;}render();<\/script></body></html>';

    var blob = new Blob([doc], { type: 'text/html;charset=utf-8' });
    if (window.MDX && window.MDX.downloadBlob) {
      window.MDX.downloadBlob(blob, 'magd-bi-dashboard-' + new Date().toISOString().slice(0, 10) + '.html');
    }
    try { if (typeof toast === 'function') toast('تم تنزيل ملف HTML التفاعلي المستقل ✅'); } catch (e) {}
  }

  /* ---------- Export 3: PDF / Print Landscape (Sandboxed iframe, ZERO document.write) ---------- */
  function exportPdf() {
    var A = LAST || compute();
    var snap = buildSnapshotPayload(A);
    var htmlPrint = '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>' + esc2(snap.title) + '</title>' +
      '<style>@page{size:A4 landscape;margin:10mm}body{font-family:system-ui,Tahoma,Arial,sans-serif;color:#111;margin:0}h2{margin:0 0 6px;color:' + snap.accent + '}' +
      '.k{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:10px 0}.kb{border:1px solid #cbd5e1;border-top:3px solid ' + snap.accent + ';border-radius:8px;padding:8px}' +
      'table{width:100%;border-collapse:collapse;font-size:11px;margin-top:8px}th,td{border:1px solid #cbd5e1;padding:5px;text-align:right}th{background:#f1f5f9}</style></head><body>' +
      '<h2>📈 ' + esc2(snap.title) + '</h2><div style="font-size:11px;color:#475569">' + esc2(A.R.label) + ' · ' + esc2(snap.generatedAt) + '</div>' +
      '<p style="font-size:12px;background:#f8fafc;padding:8px;border-right:3px solid ' + snap.accent + '">' + esc2(snap.story) + '</p>' +
      '<div class="k">' +
      '<div class="kb"><small>إجمالي الإيرادات</small><div><b>' + money(A.cur.totalRev) + '</b></div></div>' +
      '<div class="kb"><small>صافي الربح الموحّد</small><div><b>' + money(A.cur.netProfit) + ' (' + pct(A.cur.margin) + ')</b></div></div>' +
      '<div class="kb"><small>السيولة الحية</small><div><b>' + money(A.totalCash) + '</b></div></div>' +
      '<div class="kb"><small>لنا / علينا</small><div><b>' + money(A.totalAr) + ' / ' + money(A.totalAp) + '</b></div></div></div>' +
      '<table><thead><tr><th>الشركة</th><th>الإيرادات</th><th>صافي الربح</th><th>الهامش%</th><th>الحصة%</th><th>الهدف%</th></tr></thead><tbody>' +
      A.compRows.map(function (c) { return '<tr><td>' + esc2(c.name) + '</td><td>' + money(c.rev) + '</td><td>' + money(c.net) + '</td><td>' + pct(c.margin) + '</td><td>' + pct(c.share) + '</td><td>' + (c.goal > 0 ? pct(c.goalPct) : '—') + '</td></tr>'; }).join('') +
      '</tbody></table></body></html>';
    var fr = document.createElement('iframe');
    fr.style.cssText = 'position:fixed;left:-9999px;width:1000px;height:600px;border:0';
    fr.setAttribute('sandbox', 'allow-same-origin allow-modals');
    fr.srcdoc = htmlPrint;
    document.body.appendChild(fr);
    fr.onload = function () {
      setTimeout(function () {
        try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) {}
        setTimeout(function () { try { fr.remove(); } catch (e) {} }, 2500);
      }, 200);
    };
  }

  /* ---------- Export 4: WhatsApp Executive Summary ---------- */
  function exportWhatsApp() {
    var A = LAST || compute();
    var lines = [
      '📈 *ملخص بوابة المدير BI — ' + (S.shop || 'Magd ERP') + '*',
      '🗓️ الفترة: ' + A.R.label,
      '💰 الإيرادات: ' + money(A.cur.totalRev),
      '✅ صافي الربح: ' + money(A.cur.netProfit) + ' (هامش ' + pct(A.cur.margin) + ')',
      '🏦 السيولة الآن: ' + money(A.totalCash),
      '⏳ مستحقات لنا: ' + money(A.totalAr) + ' | علينا: ' + money(A.totalAp),
      '',
      '📝 ' + A.story
    ];
    if (A.alerts.length) {
      lines.push('', '🚨 أهم تنبيه: ' + A.alerts[0].title);
    }
    window.open('https://wa.me/?text=' + encodeURIComponent(lines.join('\n')), '_blank', 'noopener');
  }

  /* ---------- TV Kiosk Mode (Fullscreen + Auto-Refresh 60s) ---------- */
  function closeTv() {
    if (TV_TIMER) { clearInterval(TV_TIMER); TV_TIMER = null; }
    var ov = g('biTvOv');
    if (ov) ov.remove();
    try { if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(function () {}); } catch (e) {}
  }

  function openTv() {
    closeTv();
    TV_COUNT = 60;
    TV_PAUSED = false;
    var ov = document.createElement('div');
    ov.id = 'biTvOv';
    ov.className = 'ov';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#070d19;color:#f1f5f9;overflow:auto;padding:18px;display:block';
    document.body.appendChild(ov);
    try { if (ov.requestFullscreen) ov.requestFullscreen().catch(function () {}); } catch (e) {}

    function drawTv() {
      var A = compute();
      var P = activePalette();
      ov.innerHTML = '<div style="max-width:1440px;margin:0 auto">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;border-bottom:1px solid #1e293b;padding-bottom:12px">' +
        '<div><div style="font-size:13px;color:#94a3b8">📺 وضع عرض شاشة المدير (TV Mode) · ' + esc2(A.R.label) + '</div>' +
        '<div style="font-size:28px;font-weight:900;color:' + (P.dk ? P.pri : '#38bdf8') + '">' + esc2(S.shop || 'Magd ERP') + ' — BI Live</div></div>' +
        '<div style="display:flex;gap:8px;align-items:center">' +
        '<span id="biTvTimer" style="background:#1e293b;padding:6px 12px;border-radius:999px;font-size:13px;font-weight:700">⏱️ تحديث خلال ' + TV_COUNT + 'ث</span>' +
        '<button class="bi-btn" id="biTvPause" style="background:#1e293b;color:#fff;border-color:#334155">' + (TV_PAUSED ? '▶️ استئناف' : '⏸️ إيقاف') + '</button>' +
        '<button class="bi-btn" id="biTvNow" style="background:#1e293b;color:#fff;border-color:#334155">↻ تحديث الآن</button>' +
        '<button class="bi-btn" id="biTvExit" style="background:#dc2626;color:#fff;border-color:#dc2626">✕ خروج</button>' +
        '</div></div>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;margin:18px 0">' +
        [['إجمالي الإيرادات', money(A.cur.totalRev), '#38bdf8'], ['صافي الربح الموحّد', money(A.cur.netProfit), A.cur.netProfit >= 0 ? '#4ade80' : '#f87171'], ['السيولة الحية', money(A.totalCash), '#a78bfa'], ['مستحقات لنا', money(A.totalAr), '#fbbf24']].map(function (k) {
          return '<div style="background:#0f172a;border:1px solid #1e293b;border-top:4px solid ' + k[2] + ';border-radius:16px;padding:18px"><div style="color:#94a3b8;font-size:14px">' + k[0] + '</div><div style="font-size:34px;font-weight:900;margin-top:8px;color:' + k[2] + '">' + k[1] + '</div></div>';
        }).join('') +
        '</div>' +
        '<div style="background:#0f172a;border:1px solid #1e293b;border-right:5px solid #38bdf8;border-radius:14px;padding:14px 18px;font-size:17px;line-height:1.7;margin-bottom:16px">' + esc2(A.story) + '</div>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:14px">' +
        '<div style="background:#0f172a;border:1px solid #1e293b;border-radius:14px;padding:16px"><b style="font-size:16px">🏢 أداء الشركات</b>' +
        A.compRows.map(function (c) {
          return '<div style="display:flex;justify-content:space-between;padding:10px 0;border-bottom:1px dashed #1e293b;font-size:16px"><span><b>' + esc2(c.name) + '</b></span><span style="color:' + (c.net >= 0 ? '#4ade80' : '#f87171') + '"><b>' + money(c.net) + '</b> <small style="color:#94a3b8">(' + money(c.rev) + ')</small></span></div>';
        }).join('') + '</div>' +
        '<div style="background:#0f172a;border:1px solid #1e293b;border-radius:14px;padding:16px"><b style="font-size:16px">🚨 أهم التنبيهات</b>' +
        A.alerts.slice(0, 4).map(function (al) {
          return '<div style="padding:10px 0;border-bottom:1px dashed #1e293b;font-size:15px"><b>' + al.icon + ' ' + esc2(al.title) + '</b><div style="color:#94a3b8;font-size:13px">' + esc2(al.sub) + '</div></div>';
        }).join('') + '</div></div></div>';
      g('biTvExit').onclick = closeTv;
      g('biTvNow').onclick = function () { TV_COUNT = 60; drawTv(); };
      g('biTvPause').onclick = function () { TV_PAUSED = !TV_PAUSED; drawTv(); };
    }
    drawTv();
    TV_TIMER = setInterval(function () {
      if (!g('biTvOv')) { closeTv(); return; }
      if (TV_PAUSED) return;
      TV_COUNT--;
      var tm = g('biTvTimer');
      if (tm) tm.textContent = '⏱️ تحديث خلال ' + TV_COUNT + 'ث';
      if (TV_COUNT <= 0) { TV_COUNT = 60; drawTv(); }
    }, 1000);
    ov._t = TV_TIMER;
  }

  /* ---------- Event Binding ---------- */
  function bindEvents() {
    var A = LAST || compute();
    if (g('biThemeBtn')) g('biThemeBtn').onclick = toggleTheme;
    if (g('biViewsBtn')) g('biViewsBtn').onclick = function () { STATE.showViews = !STATE.showViews; STATE.showExport = false; renderBi(); };
    if (g('biExportBtn')) g('biExportBtn').onclick = function () { STATE.showExport = !STATE.showExport; STATE.showViews = false; renderBi(); };
    if (g('biExportClose')) g('biExportClose').onclick = function () { STATE.showExport = false; renderBi(); };
    if (g('biTvBtn')) g('biTvBtn').onclick = openTv;

    // Color swatches & custom color picker
    document.querySelectorAll('[data-biacc]').forEach(function (el) {
      el.onclick = function () { getCfg().accent = el.getAttribute('data-biacc'); saveCfg(); renderBi(); };
    });
    var cp = g('biCustomColor');
    if (cp) cp.onchange = function () { getCfg().accent = cp.value; saveCfg(); renderBi(); };

    // Range & Slicers
    document.querySelectorAll('[data-bir]').forEach(function (b) {
      b.onclick = function () {
        var v = b.getAttribute('data-bir');
        STATE.range = +v; STATE.dFrom = ''; STATE.dTo = ''; STATE.xf.bucket = '';
        renderBi();
      };
    });
    if (g('biFrom')) g('biFrom').onchange = function () { STATE.dFrom = this.value; STATE.range = 'custom'; renderBi(); };
    if (g('biTo')) g('biTo').onchange = function () { STATE.dTo = this.value; STATE.range = 'custom'; renderBi(); };
    if (g('biCo')) g('biCo').onchange = function () { STATE.co = this.value; STATE.xf.co = ''; renderBi(); };
    if (g('biBr')) g('biBr').onchange = function () { STATE.br = this.value; renderBi(); };
    if (g('biAct')) g('biAct').onchange = function () { STATE.act = this.value; renderBi(); };
    if (g('biCashier')) g('biCashier').onchange = function () { STATE.cashier = this.value; renderBi(); };
    if (g('biReset')) g('biReset').onclick = function () {
      STATE.range = 30; STATE.dFrom = ''; STATE.dTo = ''; STATE.co = '__all'; STATE.br = '';
      STATE.act = 'all'; STATE.cashier = ''; STATE.xf = { co: '', cat: '', prov: '', cashier: '', bucket: '' };
      STATE.wi = { pricePct: 0, expPct: 0, feePct: 0 };
      renderBi();
    };
    document.querySelectorAll('[data-bixf]').forEach(function (el) {
      el.onclick = function () { STATE.xf[el.getAttribute('data-bixf')] = ''; renderBi(); };
    });
    document.querySelectorAll('[data-bicorow]').forEach(function (tr) {
      tr.onclick = function () {
        var id = tr.getAttribute('data-bicorow');
        STATE.xf.co = (STATE.xf.co === id) ? '' : id;
        renderBi();
      };
    });
    if (g('biProvMode')) g('biProvMode').onclick = function () { STATE.provMode = STATE.provMode === 'bar' ? 'doughnut' : 'bar'; renderBi(); };
    document.querySelectorAll('[data-bitbl]').forEach(function (b) {
      b.onclick = function () { STATE.tblTab = b.getAttribute('data-bitbl'); renderBi(); };
    });

    // What-If live sliders (updates result instantly without full page re-render!)
    function updWi() {
      STATE.wi.pricePct = n((g('biWiP') || {}).value);
      STATE.wi.expPct = n((g('biWiE') || {}).value);
      STATE.wi.feePct = n((g('biWiF') || {}).value);
      if (g('biWiPv')) g('biWiPv').textContent = (STATE.wi.pricePct > 0 ? '+' : '') + STATE.wi.pricePct + '%';
      if (g('biWiEv')) g('biWiEv').textContent = (STATE.wi.expPct > 0 ? '+' : '') + STATE.wi.expPct + '%';
      if (g('biWiFv')) g('biWiFv').textContent = (STATE.wi.feePct > 0 ? '+' : '') + STATE.wi.feePct + '%';
      var wn = r2(A.cur.netProfit + A.cur.shopRev * (STATE.wi.pricePct / 100) - A.cur.expAmt * (STATE.wi.expPct / 100) + A.cur.epFee * (STATE.wi.feePct / 100));
      var wd = r2(wn - A.cur.netProfit);
      var P = activePalette();
      if (g('biWiOut')) { g('biWiOut').textContent = money(wn); g('biWiOut').style.color = wn >= 0 ? P.ok : P.bad; }
      if (g('biWiDiff')) { g('biWiDiff').textContent = '(' + (wd >= 0 ? '+' : '') + money(wd) + ')'; g('biWiDiff').style.color = wd >= 0 ? P.ok : P.bad; }
    }
    if (g('biWiP')) g('biWiP').oninput = updWi;
    if (g('biWiE')) g('biWiE').oninput = updWi;
    if (g('biWiF')) g('biWiF').oninput = updWi;
    if (g('biWiReset')) g('biWiReset').onclick = function () { STATE.wi = { pricePct: 0, expPct: 0, feePct: 0 }; renderBi(); };

    // Goals editor
    if (g('biGoalsToggle')) g('biGoalsToggle').onclick = function () { STATE.showGoalsEdit = !STATE.showGoalsEdit; renderBi(); };
    if (g('biGoalsSave')) g('biGoalsSave').onclick = function () {
      var cfg = getCfg();
      document.querySelectorAll('[data-bigoal]').forEach(function (inp) {
        cfg.goals[inp.getAttribute('data-bigoal')] = Math.max(0, n(inp.value));
      });
      saveCfg();
      STATE.showGoalsEdit = false;
      try { if (typeof toast === 'function') toast('تم حفظ الأهداف الشهرية ✅'); } catch (e) {}
      renderBi();
    };

    // Saved Views
    if (g('biSaveView')) g('biSaveView').onclick = function () {
      var nm = String((g('biViewName') || {}).value || '').trim();
      if (!nm) { try { toast('اكتب اسم العرض أولاً'); } catch (e) {} return; }
      getCfg().views.push({ name: nm, range: STATE.range, co: STATE.co, act: STATE.act, accent: getCfg().accent, xf: Object.assign({}, STATE.xf) });
      saveCfg();
      try { if (typeof toast === 'function') toast('تم حفظ العرض ✅'); } catch (e) {}
      renderBi();
    };
    document.querySelectorAll('[data-biloadv]').forEach(function (el) {
      el.onclick = function (e) {
        if (e.target && e.target.hasAttribute('data-bidelv')) return;
        var v = getCfg().views[+el.getAttribute('data-biloadv')];
        if (!v) return;
        STATE.range = v.range; STATE.co = v.co || '__all'; STATE.act = v.act || 'all';
        STATE.xf = Object.assign({ co: '', cat: '', prov: '', cashier: '', bucket: '' }, v.xf || {});
        if (v.accent) getCfg().accent = v.accent;
        saveCfg(); renderBi();
      };
    });
    document.querySelectorAll('[data-bidelv]').forEach(function (el) {
      el.onclick = function (e) {
        e.stopPropagation();
        getCfg().views.splice(+el.getAttribute('data-bidelv'), 1);
        saveCfg(); renderBi();
      };
    });

    // Export privacy toggles & actions
    if (g('biMaskPhones')) g('biMaskPhones').onchange = function () { STATE.maskPhones = this.checked; };
    if (g('biMaskCost')) g('biMaskCost').onchange = function () { STATE.maskCost = this.checked; };
    if (g('biMaskNames')) g('biMaskNames').onchange = function () { STATE.maskNames = this.checked; renderBi(); };
    if (g('biDoHtml')) g('biDoHtml').onclick = exportStandaloneHtml;
    if (g('biDoPng')) g('biDoPng').onclick = exportPng;
    if (g('biDoPdf')) g('biDoPdf').onclick = exportPdf;
    if (g('biDoWa')) g('biDoWa').onclick = exportWhatsApp;

    setTimeout(function () { mountCharts(A); }, 18);
  }

  /* ---------- Public API (for tests & header shortcut) ---------- */
  window.mdxBi = {
    compute: compute,
    buildSnapshotPayload: function () { return buildSnapshotPayload(LAST || compute()); },
    setState: function (patch) { Object.assign(STATE, patch || {}); },
    palettes: PALETTES,
    toggleTheme: toggleTheme
  };

  /* ---------- Register Tool in TL2 (first analytical item!) ---------- */
  try {
    if (!TL2.some(function (t) { return t && t[0] === 'bi'; })) {
      TL2.unshift(['bi', '📈', 'بوابة المدير BI']);
    }
  } catch (e) {}
  try {
    var _tb = toolBody;
    toolBody = function (k) {
      if (k === 'bi') {
        try { return buildHtml(); }
        catch (e) { return '<div class="card bad">خطأ في بوابة المدير BI: ' + esc2(e && e.message || e) + '</div>'; }
      }
      return _tb.apply(this, arguments);
    };
  } catch (e) {}
  try {
    var _tc = toolCtl;
    toolCtl = function (k) {
      if (k === 'bi') {
        try { bindEvents(); } catch (e) {}
        return;
      }
      return _tc.apply(this, arguments);
    };
  } catch (e) {}
})();

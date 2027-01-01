/* ============================================================
   Magd ERP v3.8.0 — magd-bi.js
   📈 بوابة المدير التنفيذية — Power BI Visual Studio Edition
   - 3 صفحات مترابطة (النظرة التنفيذية + عملاء الدفع 360° + المقارنة والقرارات)
   - جديد v3.8.0 (تحسين بصري خالص بدون المساس بالبيانات أو الحسابات):
     * توهج محيطي ناعم للوضع الليلي (Ambient Glow) + لمعان زجاجي للهيدر + نقطة نبض حية متحركة في Live Ticker
     * بطاقات KPI بتوهج لوني رقيق في الزاوية + دوائر أيقونات مضيئة + Sparklines بتعبئة متدرجة (Gradient Area)
     * عدّاد قوس دائري لنقطة التعادل اليومية (Radial Gauge SVG) + أشرطة حصة الشركات المصغّرة داخل الجدول
     * ميزان السحب × الإيداع بثلاث بطاقات قياس داخلية + خط توازن 50% + انتقال ناعم ومتجاوب للموبايل
     * أرقام Data Labels بهالة تباين (Contrast Halo) + Tooltip مخصّص متناغم مع الثيم وحواف أعمدة ناعمة
     * ألوان متناسقة للأيقونات والتقويم (color-scheme) + رؤوس جداول ثابتة وتظليل عند المرور
   - أمان: صفر document.write، صفر أسرار في أي ملف مصدَّر، Privacy Mask، و Escape لكل النوافذ.
   ============================================================ */
(function () {
  'use strict';
  if (typeof S === 'undefined' || typeof TL2 === 'undefined') return;

  var DAY = 86400000;
  var THEME_KEY = 'magd_theme';
  var ACCENT_KEY = 'magd_bi_accent';
  var LOGO_KEY = 'magd_bi_logo';
  var TYPE_AR = { wd: 'سحب', dep: 'إيداع', trf: 'تحويل', transfer: 'تحويل', bill: 'فواتير', topup: 'شحن', cash: 'كاش', other: 'أخرى' };
  var PALETTES = {
    teal:    { label: 'تيل أصلي',      pri: '#0f766e', pri2: '#0e7490', darkPri: '#2dd4bf', soft: 'rgba(15,118,110,0.13)', series: ['#0f766e', '#2563eb', '#f59e0b', '#8b5cf6', '#ef4444', '#06b6d4'] },
    powerbi: { label: 'أزرق Power BI', pri: '#2563eb', pri2: '#0284c7', darkPri: '#60a5fa', soft: 'rgba(37,99,235,0.13)',  series: ['#2563eb', '#0ea5e9', '#f59e0b', '#10b981', '#ef4444', '#8b5cf6'] },
    violet:  { label: 'بنفسجي تنفيذي', pri: '#7c3aed', pri2: '#4f46e5', darkPri: '#a78bfa', soft: 'rgba(124,58,237,0.13)', series: ['#7c3aed', '#2563eb', '#ec4899', '#10b981', '#f59e0b', '#06b6d4'] },
    emerald: { label: 'زمردي مالي',    pri: '#059669', pri2: '#0f766e', darkPri: '#34d399', soft: 'rgba(5,150,105,0.13)',  series: ['#059669', '#0284c7', '#f59e0b', '#8b5cf6', '#ef4444', '#14b8a6'] },
    amber:   { label: 'كهرماني ذهبي',  pri: '#d97706', pri2: '#b45309', darkPri: '#fbbf24', soft: 'rgba(217,119,6,0.13)',  series: ['#d97706', '#0f766e', '#2563eb', '#dc2626', '#7c3aed', '#0891b2'] }
  };

  var STATE = {
    page: 'exec',      // exec | epay360 | compare
    range: 30,         // 1 | 7 | 30 | 90 | 365 | 0 | 'custom'
    dFrom: '', dTo: '',
    co: '__all', br: '', act: 'all', cashier: '',
    provMode: 'bar',
    epSegF: 'all',     // all | gold | epOnly | shopOnly
    rfmF: 'all',       // all | platinum | rising | drain | idle
    cmpMode: 'period', // period | company
    cmpCoA: '', cmpCoB: '',
    xf: { co: '', cat: '', prov: '', cashier: '', bucket: '', epType: '', epCust: '' },
    wi: { pricePct: 0, expPct: 0, feePct: 0 },
    showGoalsEdit: false, showExport: false, showViews: false,
    maskPhones: true, maskCost: false, maskNames: false
  };

  var CHARTS = {}, LAST = null, TV_TIMER = null, TV_COUNT = 60, TV_PAUSED = false;

  /* ---------- Utilities ---------- */
  function n(x) { var v = +x; return isFinite(v) ? v : 0; }
  function r2(x) { return Math.round((n(x) + Number.EPSILON) * 100) / 100; }
  function ar(x) { try { return (Math.round(n(x) * 100) / 100).toLocaleString('en-US'); } catch (e) { return String(Math.round(n(x))); } }
  function money(x) { try { return fmt(x); } catch (e) { return ar(x) + ' ج'; } }
  function moneyShort(x) {
    var v = n(x), a = Math.abs(v), s = v < 0 ? '-' : '';
    if (a >= 1e6) return s + (a / 1e6).toFixed(1) + 'M';
    if (a >= 1e3) return s + (a / 1e3).toFixed(a >= 1e4 ? 0 : 1) + 'K';
    return ar(Math.round(v));
  }
  function pct(x) { return (Math.round(n(x) * 10) / 10).toLocaleString('en-US') + '%'; }
  function esc2(s) {
    try { return esc(s); } catch (e) {
      return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
    }
  }
  function g(id) { return document.getElementById(id); }
  function sum(arr, fn) { var t = 0; (arr || []).forEach(function (x) { t += n(fn(x)); }); return t; }
  function sodTs(t) { var d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); }
  function nProv(p) { return (window.MDX && window.MDX.normProv) ? window.MDX.normProv(p) : (String(p || '').trim() || 'غير محدد'); }
  function nType(t) { return (window.MDX && window.MDX.normPtType) ? window.MDX.normPtType(t) : (t || 'other'); }
  function tLabel(t) { var k = nType(t); return TYPE_AR[k] || t || 'أخرى'; }
  function nPhone(p) {
    if (window.MDX && window.MDX.normPhone) return window.MDX.normPhone(p);
    var d = String(p || '').replace(/\D/g, '');
    return d.length >= 10 ? d.slice(-10) : d;
  }
  function maskPhone(p) { var s = String(p || '').trim(); return !s ? '—' : (s.length <= 4 ? '••••' : s.slice(0, 3) + '••••' + s.slice(-2)); }
  function maskName(nm, i) { return 'عميل ' + ((i || 0) + 1); }
  function dispName(nm, i) { return STATE.maskNames ? maskName(nm, i) : (nm || 'عميل'); }
  function dispPhone(ph) { return STATE.maskPhones ? maskPhone(ph) : (ph || '—'); }
  function safeHex(h, fb) { return /^#[0-9a-f]{6}$/i.test(String(h || '')) ? String(h) : (fb || '#2563eb'); }
  function hexToRgba(hex, a) {
    var h = safeHex(hex).slice(1);
    return 'rgba(' + parseInt(h.slice(0, 2), 16) + ',' + parseInt(h.slice(2, 4), 16) + ',' + parseInt(h.slice(4, 6), 16) + ',' + a + ')';
  }
  function nowStr() { try { return new Date().toLocaleString('en-GB', { hour12: false }); } catch (e) { return ''; } }
  function dtStr(t) { try { return t ? new Date(t).toLocaleDateString('en-GB') : '—'; } catch (e) { return '—'; } }
  function waHref(phone, text) {
    var ph = String(phone || '').replace(/\D/g, '').replace(/^0/, '20');
    return 'https://wa.me/' + (ph.length >= 11 ? ph : '') + '?text=' + encodeURIComponent(text || '');
  }
  function rfmMeta(tier) {
    if (tier === 'platinum') return { label: '🏆 بلاتيني', color: '#f59e0b' };
    if (tier === 'rising')   return { label: '🌱 صاعد/جديد', color: '#3b82f6' };
    if (tier === 'drain')    return { label: '⚠️ مستنزف سيولة', color: '#ef4444' };
    if (tier === 'idle')     return { label: '😴 خامل', color: '#64748b' };
    return { label: '✅ منتظم', color: '#10b981' };
  }

  /* ---------- Logo Storage (Local Only — safe dataURL PNG/JPEG) ---------- */
  function getLogo() {
    try {
      var v = localStorage.getItem(LOGO_KEY) || '';
      return /^data:image\/(png|jpeg|webp);base64,/i.test(v) ? v : '';
    } catch (e) { return ''; }
  }
  function setLogo(dataUrl) {
    try {
      if (!dataUrl) localStorage.removeItem(LOGO_KEY);
      else if (/^data:image\/(png|jpeg|webp);base64,/i.test(dataUrl)) localStorage.setItem(LOGO_KEY, dataUrl);
    } catch (e) {}
  }
  function handleLogoFile(file) {
    if (!file || !/^image\/(png|jpeg|webp)$/i.test(file.type || '')) { try { toast('اختر صورة PNG / JPG / WEBP'); } catch (e) {} return; }
    if (file.size > 2 * 1024 * 1024) { try { toast('حجم الصورة كبير (أقصى 2MB)'); } catch (e) {} return; }
    var reader = new FileReader();
    reader.onload = function () {
      var img = new Image();
      img.onload = function () {
        var max = 140, sc = Math.min(1, max / Math.max(img.width || 1, img.height || 1));
        var cw = Math.max(16, Math.round(img.width * sc)), ch = Math.max(16, Math.round(img.height * sc));
        var cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
        var cx = cv.getContext('2d'); if (cx) cx.drawImage(img, 0, 0, cw, ch);
        try { setLogo(cv.toDataURL('image/png')); } catch (e) {}
        try { toast('تم حفظ لوجو المحل ✅'); } catch (e) {}
        renderBi();
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  }

  /* ---------- Config, Theme & Palette ---------- */
  function getCfg() {
    S.mgdBiCfg = S.mgdBiCfg || {};
    if (!S.mgdBiCfg.goals) S.mgdBiCfg.goals = {};
    if (!Array.isArray(S.mgdBiCfg.views)) S.mgdBiCfg.views = [];
    if (typeof S.mgdBiCfg.managerNote !== 'string') S.mgdBiCfg.managerNote = '';
    if (!S.mgdBiCfg.accent) { try { S.mgdBiCfg.accent = localStorage.getItem(ACCENT_KEY) || 'powerbi'; } catch (e) { S.mgdBiCfg.accent = 'powerbi'; } }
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
  function toggleTheme() {
    var next = isDark() ? 'light' : 'dark';
    try { document.documentElement.setAttribute('data-theme', next); localStorage.setItem(THEME_KEY, next); } catch (e) {}
    if (typeof window.mdxSyncThemeBtns === 'function') window.mdxSyncThemeBtns();
    try { if (typeof render === 'function') render(); } catch (e) {}
  }
  window.mdxToggleTheme = window.mdxToggleTheme || toggleTheme;
  window.mdxIsDark = window.mdxIsDark || isDark;

  function activePalette() {
    var acc = String(getCfg().accent || 'powerbi'), dk = isDark(), p = PALETTES[acc];
    var main = p ? (dk ? p.darkPri : p.pri) : safeHex(acc, '#2563eb');
    var priSolid = p ? p.pri : main, pri2 = p ? p.pri2 : main;
    var series = p ? [main].concat(p.series.slice(1)) : [main, '#0f766e', '#f59e0b', '#8b5cf6', '#ef4444', '#06b6d4'];
    return {
      key: p ? acc : main, pri: main, priSolid: priSolid, pri2: pri2, soft: hexToRgba(main, dk ? 0.18 : 0.11), series: series, dk: dk,
      bg: dk ? '#09101e' : '#f2f5f9', card: dk ? '#101a2e' : '#ffffff', card2: dk ? '#152238' : '#f8fafc',
      tx: dk ? '#f1f5f9' : '#0f172a', mut: dk ? '#94a3b8' : '#64748b', bd: dk ? '#22314a' : '#e2e8f0',
      grid: dk ? 'rgba(148,163,184,0.13)' : 'rgba(15,23,42,0.07)',
      ok: dk ? '#4ade80' : '#10b981', bad: dk ? '#f87171' : '#ef4444', warn: dk ? '#fbbf24' : '#f59e0b'
    };
  }

  /* ---------- Unfiltered Multi-Company Helpers ---------- */
  function rawArr(k) {
    try { if (typeof window.mdxUnfilteredS === 'function') { var r = window.mdxUnfilteredS(k); if (Array.isArray(r)) return r; } } catch (e) {}
    return Array.isArray(S[k]) ? S[k] : [];
  }
  function liveCompanies() {
    var list = rawArr('companies').filter(function (c) { return c && c.active !== false; });
    return list.length ? list : [{ id: 'co-main', name: S.shop || 'الشركة الرئيسية', color: '#0f766e', active: true, goal: 0 }];
  }
  function defCoId() { return liveCompanies()[0].id; }
  function coOf(x) { return (x && x.co) || defCoId(); }
  function companyName(id) { var c = liveCompanies().find(function (x) { return x.id === id; }); return c ? (c.name || id) : id; }
  function companyGoal(co) { var cg = getCfg().goals; return (cg && n(cg[co.id]) > 0) ? n(cg[co.id]) : n(co.goal); }
  function liveCashBal() {
    var fn = (typeof window !== 'undefined' && typeof window.cashBal === 'function') ? window.cashBal : (typeof cashBal === 'function' ? cashBal : null);
    if (fn) { try { return n(fn()); } catch (e) {} }
    return sum(rawArr('cdr'), function (x) { return x && x.type === 'in' ? n(x.amt) : -n(x.amt); });
  }
  function liveWalBal(prov) {
    var fn = (typeof window !== 'undefined' && typeof window.walf === 'function') ? window.walf : (typeof walf === 'function' ? walf : null);
    if (fn) { try { return n(fn(prov)); } catch (e) {} }
    var arr = rawArr('wallets'), np = nProv(prov);
    for (var i = 0; i < arr.length; i++) if (arr[i] && nProv(arr[i].name) === np) return n(arr[i].bal);
    return 0;
  }
  function allProviders() {
    var m = {};
    try { (typeof PV !== 'undefined' && PV || []).forEach(function (p) { if (p) m[nProv(p)] = 1; }); } catch (e) {}
    rawArr('pt').forEach(function (x) { if (x && x.prov) m[nProv(x.prov)] = 1; });
    rawArr('wallets').forEach(function (w) { if (w && w.name) m[nProv(w.name)] = 1; });
    return Object.keys(m);
  }
  function liveWalTotal() { return sum(allProviders(), liveWalBal); }
  function epInfoSafe(pid) {
    try { if (typeof epInfo === 'function') return epInfo(pid) || {}; } catch (e) {}
    var d = sum(rawArr('epd').filter(function (x) { return x && x.pid === pid && x.dir !== 'out'; }), function (x) { return n(x.amt); });
    var dOut = sum(rawArr('epd').filter(function (x) { return x && x.pid === pid && x.dir === 'out'; }), function (x) { return n(x.amt); });
    var p = sum(rawArr('epp').filter(function (x) { return x && x.pid === pid; }), function (x) { return n(x.amt); });
    var mIn = sum(rawArr('epm').filter(function (x) { return x && x.pid === pid && x.type === 'in' && !x.pending; }), function (x) { return n(x.amt); });
    var mOut = sum(rawArr('epm').filter(function (x) { return x && x.pid === pid && x.type === 'out'; }), function (x) { return n(x.amt); });
    var mPend = sum(rawArr('epm').filter(function (x) { return x && x.pid === pid && x.type === 'in' && x.pending; }), function (x) { return n(x.amt); });
    var ptCr = sum(rawArr('pt').filter(function (x) { return x && x.pid === pid && x.credit; }), function (x) { return n(x.amt) + n(x.fee); });
    var ptTr = sum(rawArr('pt').filter(function (x) { return x && x.pid === pid && x.transfer && !x.credit; }), function (x) { return Math.max(0, n(x.amt) - n(x.fee)); });
    var ptPo = sum(rawArr('pt').filter(function (x) { return x && x.pid === pid && x.pendCashOut; }), function (x) { return n(x.amt); });
    var net = r2(d - dOut + ptCr + ptPo - ptTr - p - mIn + mOut);
    return { bal: Math.max(0, net), credit: Math.max(0, -net), net: net, pending: mPend, pendIn: 0, pendOut: 0, due: null, open: [] };
  }

  function rangeBounds() {
    if (typeof window !== 'undefined' && window.mdxTime && typeof window.mdxTime.bounds === 'function') {
      var mt = window.mdxTime.bounds('bi');
      STATE.range = mt.isAll ? 0 : mt.isCustom ? 'custom' : mt.days;
      return { a: mt.a, b: mt.b, pa: mt.pa, pb: mt.pb, label: mt.label, days: mt.days, mode: mt.mode };
    }
    var now = Date.now(), s0 = sodTs(now);
    if (STATE.range === 'custom' && (STATE.dFrom || STATE.dTo)) {
      var a = STATE.dFrom ? new Date(STATE.dFrom + 'T00:00:00').getTime() : 0;
      var b = STATE.dTo ? new Date(STATE.dTo + 'T23:59:59.999').getTime() : (now + 1);
      var len = Math.max(DAY, b - a);
      return { a: a, b: b + 1, pa: a - len, pb: a, label: (STATE.dFrom || 'البداية') + ' ← ' + (STATE.dTo || 'اليوم'), days: Math.max(1, Math.round(len / DAY)) };
    }
    if (STATE.range === 0) return { a: 0, b: now + 1, pa: 0, pb: 0, label: 'كل الوقت', days: 30 };
    if (STATE.range === 1) return { a: s0, b: now + 1, pa: s0 - DAY, pb: s0, label: 'اليوم', days: 1 };
    var days = n(STATE.range) || 30, a2 = now - days * DAY;
    return { a: a2, b: now + 1, pa: a2 - days * DAY, pb: a2, label: days === 365 ? 'آخر 12 شهر' : ('آخر ' + days + ' يوم'), days: days };
  }
  function bucketOf(ts, R) {
    var d = new Date(n(ts));
    if (R.days <= 45 && STATE.range !== 0) return (d.getDate() < 10 ? '0' : '') + d.getDate() + '/' + ((d.getMonth() + 1) < 10 ? '0' : '') + (d.getMonth() + 1);
    return ((d.getMonth() + 1) < 10 ? '0' : '') + (d.getMonth() + 1) + '/' + String(d.getFullYear()).slice(-2);
  }
  function bucketOrder(R) {
    var out = [], now = Date.now();
    if (R.days <= 45 && STATE.range !== 0) {
      var cnt = Math.max(1, Math.min(31, R.days));
      for (var i = cnt - 1; i >= 0; i--) {
        var d = new Date(sodTs(R.b - 1) - i * DAY);
        out.push((d.getDate() < 10 ? '0' : '') + d.getDate() + '/' + ((d.getMonth() + 1) < 10 ? '0' : '') + (d.getMonth() + 1));
      }
      return out;
    }
    var mc = STATE.range === 90 ? 4 : 12;
    for (var j = mc - 1; j >= 0; j--) {
      var dm = new Date(now); dm.setDate(1); dm.setHours(0, 0, 0, 0); dm.setMonth(dm.getMonth() - j);
      out.push(((dm.getMonth() + 1) < 10 ? '0' : '') + (dm.getMonth() + 1) + '/' + String(dm.getFullYear()).slice(-2));
    }
    return out;
  }

  /* ---------- Compute Engine ---------- */
  function compute() {
    var R = rangeBounds(), now = Date.now(), s0 = sodTs(now);
    var cos = liveCompanies();
    var products = rawArr('products'), prodById = {};
    products.forEach(function (p) { if (p && p.id) prodById[p.id] = p; });
    var customers = rawArr('customers'), epList = rawArr('ep');
    var allSales = rawArr('sales'), allPt = rawArr('pt'), allExp = rawArr('expenses');
    var allWr = rawArr('wr'), allSl = rawArr('sl'), allDbt = rawArr('dbt'), allPay = rawArr('pay'), allBr = rawArr('br');

    var nAr = function (s) {
      if (window.MDX && window.MDX.normAr) return window.MDX.normAr(s);
      return String(s == null ? '' : s).replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim().toLowerCase();
    };
    var vPhone = function (p) { var d = nPhone(p); return d && d.length >= 8 ? d : ''; };
    var epById = {}, epByPh = {}, epByNm = {}, dupEpNm = {}, custById = {}, custByPh = {}, custByNm = {}, dupCustNm = {};
    epList.forEach(function (e) { if (!e) return; if (e.id) epById[e.id] = e; var ph = vPhone(e.phone); if (ph) epByPh[ph] = e; var nm = nAr(e.name); if (nm) { if (epByNm[nm] && epByNm[nm].id !== e.id) dupEpNm[nm] = 1; else epByNm[nm] = e; } });
    customers.forEach(function (c) { if (!c) return; if (c.id) custById[c.id] = c; var ph = vPhone(c.phone); if (ph) custByPh[ph] = c; var nm = nAr(c.name); if (nm) { if (custByNm[nm] && custByNm[nm].id !== c.id) dupCustNm[nm] = 1; else custByNm[nm] = c; } });

    function epKeyOf(x) {
      if (x && x.pid && epById[x.pid]) return 'ep:' + x.pid;
      var ph = vPhone(x && x.phone); if (ph) return 'ph:' + ph;
      var raw = String((x && (x.pname || x.name || x.ref)) || '').trim();
      if (raw) {
        var nm = nAr(raw);
        if (nm && epByNm[nm] && !dupEpNm[nm]) { var ep = epByNm[nm], eph = vPhone(ep.phone); return eph ? ('ph:' + eph) : ('ep:' + ep.id); }
        if (nm && custByNm[nm] && !dupCustNm[nm]) { var cu = custByNm[nm], cph = vPhone(cu.phone); return cph ? ('ph:' + cph) : ('cu:' + cu.id); }
        var rph = vPhone(raw);
        if (rph && epByPh[rph]) return 'ph:' + rph;
        if (rph && custByPh[rph]) return 'ph:' + rph;
        return 'nm:' + (nm || raw.toLowerCase());
      }
      return 'anon';
    }
    function epNameOf(x) {
      if (x && x.pid && epById[x.pid]) return epById[x.pid].name || 'عميل';
      var ph = vPhone(x && x.phone);
      if (ph && epByPh[ph]) return epByPh[ph].name || ph;
      if (ph && custByPh[ph]) return custByPh[ph].name || ph;
      var raw = String((x && (x.pname || x.name || x.ref)) || '').trim();
      if (raw) {
        var nm = nAr(raw);
        if (nm && epByNm[nm] && !dupEpNm[nm]) return epByNm[nm].name || raw;
        if (nm && custByNm[nm] && !dupCustNm[nm]) return custByNm[nm].name || raw;
        var rph = vPhone(raw);
        if (rph && epByPh[rph]) return epByPh[rph].name || raw;
        if (rph && custByPh[rph]) return custByPh[rph].name || raw;
        return raw;
      }
      return String((x && x.phone) || 'عملية نقدية').trim();
    }

    var brMap = {}, cshSet = {};
    allBr.forEach(function (b) { if (b && b.id) brMap[b.id] = b.name || b.id; });
    allSales.forEach(function (s) { if (!s) return; if (s.br && !brMap[s.br]) brMap[s.br] = s.br === 'main' ? 'الرئيسي' : s.br; if (s.u) cshSet[s.u] = 1; });
    var brOpts = Object.keys(brMap).map(function (id) { return { id: id, name: brMap[id] }; });
    var cashierOpts = Object.keys(cshSet);
    var effCo = STATE.xf.co || STATE.co || '__all';

    function passDate(x, a, b) { var t = n(x && x.date); return (a === 0 && STATE.range === 0) ? true : (t >= a && t < b); }
    function passSale(s, a, b, skip) {
      if (!s || !passDate(s, a, b) || STATE.act === 'epay') return false;
      if (skip !== 'co' && effCo !== '__all' && coOf(s) !== effCo) return false;
      if (STATE.br && (s.br || 'main') !== STATE.br) return false;
      if (skip !== 'cashier' && STATE.cashier && (s.u || '') !== STATE.cashier) return false;
      if (skip !== 'cashier' && STATE.xf.cashier && (s.u || '') !== STATE.xf.cashier) return false;
      var pr = s.pid ? prodById[s.pid] : null, cat = (pr && pr.cat) || s.cat || 'بدون فئة';
      if (skip !== 'cat' && STATE.xf.cat && cat !== STATE.xf.cat) return false;
      if (skip !== 'bucket' && STATE.xf.bucket && bucketOf(s.date, R) !== STATE.xf.bucket) return false;
      return true;
    }
    function passPt(x, a, b, skip) {
      if (!x || x.type === 'trin' || x.type === 'tout' || !passDate(x, a, b) || STATE.act === 'shop') return false;
      if (skip !== 'co' && effCo !== '__all' && coOf(x) !== effCo) return false;
      if (skip !== 'prov' && STATE.xf.prov && nProv(x.prov) !== STATE.xf.prov) return false;
      if (skip !== 'epType' && STATE.xf.epType && nType(x.type || x.kind) !== STATE.xf.epType) return false;
      if (skip !== 'epCust' && STATE.xf.epCust && epKeyOf(x) !== STATE.xf.epCust) return false;
      if (skip !== 'bucket' && STATE.xf.bucket && bucketOf(x.date, R) !== STATE.xf.bucket) return false;
      return true;
    }
    function passExp(e, a, b, coOvr) {
      if (!e || !passDate(e, a, b) || STATE.act === 'epay') return false;
      var cc = coOvr || effCo; if (cc !== '__all' && coOf(e) !== cc) return false;
      if (!coOvr && STATE.xf.bucket && bucketOf(e.date, R) !== STATE.xf.bucket) return false;
      return true;
    }
    function passWr(w, a, b, coOvr) {
      if (!w || !passDate(w, a, b) || STATE.act === 'shop') return false;
      var cc = coOvr || effCo; if (cc !== '__all' && coOf(w) !== cc) return false;
      if (!coOvr && STATE.xf.prov && nProv(w.prov) !== STATE.xf.prov) return false;
      return true;
    }

    function aggPeriod(a, b, coOvr) {
      var ss = allSales.filter(function (s) { return coOvr ? (s && passDate(s, a, b) && (coOvr === '__all' || coOf(s) === coOvr)) : passSale(s, a, b); });
      var pp = allPt.filter(function (x) { return coOvr ? (x && x.type !== 'trin' && x.type !== 'tout' && passDate(x, a, b) && (coOvr === '__all' || coOf(x) === coOvr)) : passPt(x, a, b); });
      var ee = allExp.filter(function (e) { return passExp(e, a, b, coOvr); });
      var ww = allWr.filter(function (w) { return passWr(w, a, b, coOvr); });
      var shopRev = 0, shopCost = 0, shopDisc = 0, ivSet = {};
      ss.forEach(function (s) { var q = n(s.qty); shopRev += q * n(s.price) - n(s.disc); shopCost += q * n(s.cost); shopDisc += Math.max(0, n(s.disc)); ivSet[s.iv || s.id || Math.random()] = 1; });
      var epAmt = sum(pp, function (x) { return n(x.amt); }), epFee = sum(pp, function (x) { return n(x.fee); }), epCost = sum(pp, function (x) { return n(x.cost); });
      var epProfit = epFee - epCost, expAmt = sum(ee, function (e) { return n(e.amt); }), shortage = sum(ww, function (w) { return n(w.diff) < 0 ? n(w.diff) : 0; });
      var totalRev = shopRev + epFee, shopGross = shopRev - shopCost, netProfit = shopGross + epProfit - expAmt + shortage, invCount = Object.keys(ivSet).length;
      return {
        sales: ss, pt: pp, shopRev: r2(shopRev), shopCost: r2(shopCost), shopGross: r2(shopGross), shopDisc: r2(shopDisc),
        epAmt: r2(epAmt), epFee: r2(epFee), epCost: r2(epCost), epProfit: r2(epProfit), expAmt: r2(expAmt), shortage: r2(shortage),
        totalRev: r2(totalRev), netProfit: r2(netProfit), margin: totalRev > 0 ? r2(netProfit / totalRev * 100) : 0,
        invCount: invCount, ptCount: pp.length, totalOps: invCount + pp.length, aov: invCount > 0 ? r2(shopRev / invCount) : 0
      };
    }

    var cur = aggPeriod(R.a, R.b);
    var prev = (R.pa === 0 && R.pb === 0) ? null : aggPeriod(R.pa, R.pb);
    var wiNet = r2(cur.netProfit + cur.shopRev * (n(STATE.wi.pricePct) / 100) - cur.expAmt * (n(STATE.wi.expPct) / 100) + cur.epFee * (n(STATE.wi.feePct) / 100));
    var wiDiff = r2(wiNet - cur.netProfit);

    // Daily Break-Even & Forecast
    var exp30 = sum(allExp.filter(function (e) { return e && n(e.date) >= now - 30 * DAY && (effCo === '__all' || coOf(e) === effCo); }), function (e) { return n(e.amt); });
    var dailyBurn = r2(Math.max(0, exp30 / 30));
    var todaySales = allSales.filter(function (s) { return s && n(s.date) >= s0 && (effCo === '__all' || coOf(s) === effCo); });
    var todayPt = allPt.filter(function (x) { return x && n(x.date) >= s0 && (effCo === '__all' || coOf(x) === effCo); });
    var todayGross = r2(sum(todaySales, function (s) { return n(s.qty) * (n(s.price) - n(s.cost)) - n(s.disc); }) + sum(todayPt, function (x) { return n(x.fee) - n(x.cost); }));
    var breakEven = { dailyBurn: dailyBurn, todayGross: todayGross, pct: dailyBurn > 0 ? r2(todayGross / dailyBurn * 100) : (todayGross > 0 ? 100 : 0), remaining: r2(Math.max(0, dailyBurn - todayGross)) };
    var dNow = new Date(now), dim = new Date(dNow.getFullYear(), dNow.getMonth() + 1, 0).getDate();
    var elapsedDays = Math.max(1, dNow.getDate()), daysLeft = Math.max(0, dim - dNow.getDate());
    var mtd = aggPeriod(new Date(dNow.getFullYear(), dNow.getMonth(), 1).getTime(), now + 1);
    var forecast = { projRev: r2(mtd.totalRev + (mtd.totalRev / elapsedDays) * daysLeft), projNet: r2(mtd.netProfit + (mtd.netProfit / elapsedDays) * daysLeft), daysLeft: daysLeft, dailyAvgRev: r2(mtd.totalRev / elapsedDays) };

    // Time Series
    var labels = bucketOrder(R), bMap = {};
    labels.forEach(function (l) { bMap[l] = { label: l, rev: 0, net: 0 }; });
    allSales.filter(function (s) { return passSale(s, R.a, R.b, 'bucket'); }).forEach(function (s) {
      var k = bucketOf(s.date, R); if (!bMap[k]) bMap[k] = { label: k, rev: 0, net: 0 };
      var lr = n(s.qty) * n(s.price) - n(s.disc); bMap[k].rev += lr; bMap[k].net += lr - n(s.qty) * n(s.cost);
    });
    allPt.filter(function (x) { return passPt(x, R.a, R.b, 'bucket'); }).forEach(function (x) {
      var k = bucketOf(x.date, R); if (!bMap[k]) bMap[k] = { label: k, rev: 0, net: 0 };
      bMap[k].rev += n(x.fee); bMap[k].net += n(x.fee) - n(x.cost);
    });
    allExp.filter(function (e) { return passExp(e, R.a, R.b); }).forEach(function (e) {
      var k = bucketOf(e.date, R); if (bMap[k]) bMap[k].net -= n(e.amt);
    });
    var series = labels.map(function (l) { return bMap[l]; });

    // Companies Comparison
    var compRows = cos.map(function (c, i) {
      var p = aggPeriod(R.a, R.b, c.id), goal = companyGoal(c);
      return { id: c.id, name: c.name || 'شركة', color: safeHex(c.color, PALETTES.teal.series[i % 6]), rev: p.totalRev, shopRev: p.shopRev, epFee: p.epFee, epProf: p.epProfit, exp: p.expAmt, net: p.netProfit, margin: p.margin, cnt: p.invCount + p.ptCount, goal: goal, goalPct: goal > 0 ? r2(Math.min(999, p.totalRev / goal * 100)) : 0 };
    });
    var totCompRev = Math.max(0.01, sum(compRows, function (c) { return c.rev; }));
    compRows.forEach(function (c) { c.share = r2(c.rev / totCompRev * 100); });

    // Categories, Products, Providers, E-Pay Types, Cashiers
    var catMap = {}, prodAgg = {}, provMap = {}, epTypeMap = {}, cshMap = {};
    allSales.filter(function (s) { return passSale(s, R.a, R.b, 'cat'); }).forEach(function (s) {
      var pr = s.pid ? prodById[s.pid] : null, cat = (pr && pr.cat) || s.cat || 'بدون فئة';
      if (!catMap[cat]) catMap[cat] = { name: cat, rev: 0, profit: 0 };
      var lr = n(s.qty) * n(s.price) - n(s.disc); catMap[cat].rev += lr; catMap[cat].profit += lr - n(s.qty) * n(s.cost);
    });
    cur.sales.forEach(function (s) {
      var nm = s.name || (s.pid && prodById[s.pid] && prodById[s.pid].name) || 'صنف';
      if (!prodAgg[nm]) prodAgg[nm] = { name: nm, qty: 0, rev: 0, profit: 0 };
      var lr = n(s.qty) * n(s.price) - n(s.disc); prodAgg[nm].qty += n(s.qty); prodAgg[nm].rev += lr; prodAgg[nm].profit += lr - n(s.qty) * n(s.cost);
    });
    allPt.filter(function (x) { return passPt(x, R.a, R.b, 'prov'); }).forEach(function (x) {
      var p = nProv(x.prov); if (!provMap[p]) provMap[p] = { name: p, n: 0, amt: 0, fee: 0, profit: 0 };
      provMap[p].n++; provMap[p].amt += n(x.amt); provMap[p].fee += n(x.fee); provMap[p].profit += n(x.fee) - n(x.cost);
    });
    allPt.filter(function (x) { return passPt(x, R.a, R.b, 'epType'); }).forEach(function (x) {
      var tk = nType(x.type || x.kind); if (!epTypeMap[tk]) epTypeMap[tk] = { type: tk, name: tLabel(tk), n: 0, amt: 0, profit: 0 };
      epTypeMap[tk].n++; epTypeMap[tk].amt += n(x.amt); epTypeMap[tk].profit += n(x.fee) - n(x.cost);
    });
    allSales.filter(function (s) { return passSale(s, R.a, R.b, 'cashier'); }).forEach(function (s) {
      var u = s.u || 'غير محدد'; if (!cshMap[u]) cshMap[u] = { name: u, rev: 0, profit: 0, cnt: 0 };
      var lr = n(s.qty) * n(s.price) - n(s.disc); cshMap[u].rev += lr; cshMap[u].profit += lr - n(s.qty) * n(s.cost); cshMap[u].cnt++;
    });
    var catRows = Object.keys(catMap).map(function (k) { return catMap[k]; }).sort(function (a, b) { return b.profit - a.profit; }).slice(0, 8);
    var topProds = Object.keys(prodAgg).map(function (k) { return prodAgg[k]; }).sort(function (a, b) { return b.profit - a.profit; }).slice(0, 10);
    var provRows = Object.keys(provMap).map(function (k) { return provMap[k]; }).sort(function (a, b) { return b.profit - a.profit; });
    var epTypeRows = Object.keys(epTypeMap).map(function (k) { return epTypeMap[k]; }).sort(function (a, b) { return b.profit - a.profit; });
    var cashierRows = Object.keys(cshMap).map(function (k) { return cshMap[k]; }).sort(function (a, b) { return b.rev - a.rev; });

    /* ---------- v2.8.0: E-Pay Records, Equilibrium & X-Ray Breakdown ---------- */
    var wdTotal = 0, wdCnt = 0, depTotal = 0, depCnt = 0, trfTotal = 0, trfCnt = 0, billTotal = 0, billCnt = 0;
    var biggestWd = null, biggestDep = null, biggestTrf = null, hourCounts = {};
    cur.pt.forEach(function (x) {
      var tk = nType(x.type || x.kind), amt = n(x.amt), hr = new Date(n(x.date)).getHours();
      if (isFinite(hr)) hourCounts[hr] = (hourCounts[hr] || 0) + 1;
      if (tk === 'wd') { wdTotal += amt; wdCnt++; if (!biggestWd || amt > n(biggestWd.amt)) biggestWd = { amt: amt, prov: nProv(x.prov), name: epNameOf(x), date: x.date }; }
      else if (tk === 'dep') { depTotal += amt; depCnt++; if (!biggestDep || amt > n(biggestDep.amt)) biggestDep = { amt: amt, prov: nProv(x.prov), name: epNameOf(x), date: x.date }; }
      else if (tk === 'trf') { trfTotal += amt; trfCnt++; if (!biggestTrf || amt > n(biggestTrf.amt)) biggestTrf = { amt: amt, prov: nProv(x.prov), name: epNameOf(x), date: x.date }; }
      else { billTotal += amt; billCnt++; }
    });
    var epPeakHour = '—', epPeakN = 0;
    Object.keys(hourCounts).forEach(function (h) { if (hourCounts[h] > epPeakN) { epPeakN = hourCounts[h]; epPeakHour = (+h < 10 ? '0' + h : h) + ':00'; } });
    var drawerIn = r2(depTotal + billTotal), drawerOut = r2(wdTotal), drawerNet = r2(drawerIn - drawerOut);
    var wdDepSum = Math.max(0.01, wdTotal + depTotal);
    var wdPct = r2(wdTotal / wdDepSum * 100), depPct = r2(depTotal / wdDepSum * 100);
    var eqMsg = (wdTotal + depTotal) <= 0 ? 'لا توجد حركات سحب أو إيداع في الفترة.' :
      (wdPct >= 65 ? '⚠️ السحب غالب (' + pct(wdPct) + '): الدرج بيقل والمحافظ بتتملي — صرّف كاش من المحافظ.' :
      (depPct >= 65 ? '⚠️ الإيداع غالب (' + pct(depPct) + '): المحافظ بتقل والدرج بيتملي — اشحن المحافظ.' :
      '✅ توازن ممتاز بين السحب والإيداع (السيولة مستقرة).'));
    var equilibrium = { wdTotal: r2(wdTotal), wdCnt: wdCnt, depTotal: r2(depTotal), depCnt: depCnt, trfTotal: r2(trfTotal), trfCnt: trfCnt, billTotal: r2(billTotal), billCnt: billCnt, drawerNet: drawerNet, wdPct: wdPct, depPct: depPct, msg: eqMsg, tone: (wdPct >= 65 || depPct >= 65) ? 'warn' : 'ok' };
    var biggestTodayOp = todayPt.slice().sort(function (a, b) { return n(b.amt) - n(a.amt); })[0] || null;

    // Customer 360° + X-Ray + RFM Lite + Retention
    var uniMap = {};
    function touchUni(key, name, phone, pid, cid) {
      if (!uniMap[key]) uniMap[key] = { key: key, name: name || 'عميل', phone: phone || '', pid: pid || '', cid: cid || '', shopRev: 0, shopProfit: 0, shopCnt: 0, epVol: 0, epFee: 0, epProfit: 0, epCnt: 0, lastEp: 0, bal: 0, payable: 0, pend: 0, byType: { wd: { n: 0, a: 0 }, dep: { n: 0, a: 0 }, trf: { n: 0, a: 0 }, bill: { n: 0, a: 0 } }, provs: {}, hours: {} };
      var o = uniMap[key];
      if (pid && !o.pid) o.pid = pid; if (cid && !o.cid) o.cid = cid; if (phone && !o.phone) o.phone = phone;
      if (name && (o.name === 'عميل' || !o.name)) o.name = name;
      return o;
    }
    customers.forEach(function (c) { if (!c || (effCo !== '__all' && coOf(c) !== effCo)) return; var ph = vPhone(c.phone); touchUni(ph ? ('ph:' + ph) : ('cu:' + c.id), c.name, c.phone, '', c.id); });
    epList.forEach(function (e) {
      if (!e || (effCo !== '__all' && coOf(e) !== effCo)) return;
      var ph = vPhone(e.phone), o = touchUni(ph ? ('ph:' + ph) : ('ep:' + e.id), e.name, e.phone, e.id, ''), inf = epInfoSafe(e.id);
      o.bal += Math.max(0, n(inf.net)); o.payable += Math.max(0, -n(inf.net)); o.pend += n(inf.pending) + n(inf.pendIn) + n(inf.pendOut);
    });
    cur.sales.forEach(function (s) {
      if (!s.cid || !custById[s.cid]) return;
      var c = custById[s.cid], ph = vPhone(c.phone), o = touchUni(ph ? ('ph:' + ph) : ('cu:' + c.id), c.name, c.phone, '', c.id);
      var lr = n(s.qty) * n(s.price) - n(s.disc); o.shopRev += lr; o.shopProfit += lr - n(s.qty) * n(s.cost); o.shopCnt++;
    });
    var allEpLast = {}, allEpCnt = {}, allEpProf = {}, beforeEpSet = {};
    allPt.forEach(function (x) {
      if (!x || x.type === 'trin' || x.type === 'tout' || (effCo !== '__all' && coOf(x) !== effCo)) return;
      var ph = vPhone(x.phone) || (x.pid && epById[x.pid] ? vPhone(epById[x.pid].phone) : ''), k = ph ? ('ph:' + ph) : epKeyOf(x);
      allEpLast[k] = Math.max(allEpLast[k] || 0, n(x.date)); allEpCnt[k] = (allEpCnt[k] || 0) + 1; allEpProf[k] = (allEpProf[k] || 0) + (n(x.fee) - n(x.cost));
      if (R.a > 0 && n(x.date) < R.a) beforeEpSet[k] = 1;
    });
    allPt.filter(function (x) { return passPt(x, R.a, R.b, 'epCust'); }).forEach(function (x) {
      var ep = x.pid ? epById[x.pid] : null, ph = vPhone(x.phone || (ep && ep.phone)), k = ph ? ('ph:' + ph) : epKeyOf(x);
      var o = touchUni(k, epNameOf(x), x.phone || (ep && ep.phone) || '', x.pid || '', '');
      var tk = nType(x.type || x.kind), bkt = (tk === 'wd' || tk === 'dep' || tk === 'trf') ? tk : 'bill';
      o.epVol += n(x.amt); o.epFee += n(x.fee); o.epProfit += n(x.fee) - n(x.cost); o.epCnt++; o.lastEp = Math.max(o.lastEp, n(x.date));
      o.byType[bkt].n++; o.byType[bkt].a += n(x.amt);
      var pr = nProv(x.prov); o.provs[pr] = (o.provs[pr] || 0) + 1;
      var hr = new Date(n(x.date)).getHours(); if (isFinite(hr)) o.hours[hr] = (o.hours[hr] || 0) + 1;
    });

    var epAvgVol = 0, epActiveRaw = Object.keys(uniMap).filter(function (k) { return uniMap[k].epCnt > 0; });
    if (epActiveRaw.length) epAvgVol = sum(epActiveRaw, function (k) { return uniMap[k].epVol; }) / epActiveRaw.length;
    var rfmCounts = { platinum: 0, rising: 0, drain: 0, idle: 0, standard: 0 }, epNewCnt = 0, epRetCnt = 0;

    var uniList = Object.keys(uniMap).map(function (k) {
      var o = uniMap[k], lastAll = Math.max(o.lastEp, allEpLast[k] || 0);
      o.lastEpAll = lastAll; o.daysSinceEp = lastAll ? Math.max(0, Math.floor((now - lastAll) / DAY)) : null;
      o.totalLtv = r2(o.shopProfit + o.epProfit); o.per1k = o.epVol > 0 ? r2(o.epProfit / o.epVol * 1000) : 0;
      o.avgOp = o.epCnt > 0 ? r2(o.epVol / o.epCnt) : 0;
      o.segment = (o.shopCnt > 0 && o.epCnt > 0) ? 'gold' : (o.epCnt > 0 ? 'epOnly' : (o.shopCnt > 0 ? 'shopOnly' : (o.pid ? 'epOnly' : 'shopOnly')));
      o.allEpCnt = allEpCnt[k] || o.epCnt; o.allEpProf = r2(allEpProf[k] || o.epProfit);
      o.topProv = Object.keys(o.provs).sort(function (a, b) { return o.provs[b] - o.provs[a]; })[0] || '—';
      var pkH = Object.keys(o.hours).sort(function (a, b) { return o.hours[b] - o.hours[a]; })[0];
      o.peakHr = pkH != null ? ((+pkH < 10 ? '0' + pkH : pkH) + ':00') : '—';
      // RFM Lite Tier
      if (o.epCnt > 0) {
        if (beforeEpSet[k]) epRetCnt++; else epNewCnt++;
        if (o.epProfit < 0 || (o.epVol >= epAvgVol && o.per1k < 3)) o.rfm = 'drain';
        else if (o.epCnt >= 2 && o.epVol >= epAvgVol && o.daysSinceEp != null && o.daysSinceEp <= 14) o.rfm = 'platinum';
        else if (!beforeEpSet[k] && o.daysSinceEp != null && o.daysSinceEp <= 14) o.rfm = 'rising';
        else if (o.daysSinceEp != null && o.daysSinceEp >= 10) o.rfm = 'idle';
        else o.rfm = 'standard';
        rfmCounts[o.rfm]++;
      } else if (o.pid) {
        o.rfm = (o.daysSinceEp != null && o.daysSinceEp >= 10) ? 'idle' : 'standard';
        rfmCounts[o.rfm]++;
      } else o.rfm = 'standard';
      return o;
    });

    var segCounts = { gold: 0, epOnly: 0, shopOnly: 0 };
    uniList.forEach(function (u) { segCounts[u.segment] = (segCounts[u.segment] || 0) + 1; });
    var epTopCusts = uniList.filter(function (u) { return u.key !== 'anon' && (u.epCnt > 0 || u.epVol > 0); }).sort(function (a, b) { return b.epProfit - a.epProfit; });
    var epByVol = epTopCusts.slice().sort(function (a, b) { return b.epVol - a.epVol; });
    var epRecords = {
      biggestCustVol: epByVol[0] || null,
      biggestCustProf: epTopCusts[0] || null,
      smallestCust: epTopCusts.length ? epTopCusts[epTopCusts.length - 1] : null,
      biggestWd: biggestWd, biggestDep: biggestDep, biggestTrf: biggestTrf,
      epPeakHour: epPeakHour, epPeakN: epPeakN,
      biggestTodayOp: biggestTodayOp ? { amt: n(biggestTodayOp.amt), prov: nProv(biggestTodayOp.prov), name: epNameOf(biggestTodayOp) } : null
    };
    var epRetention = { newCnt: epNewCnt, retCnt: epRetCnt, rate: (epNewCnt + epRetCnt) > 0 ? r2(epRetCnt / (epNewCnt + epRetCnt) * 100) : 0 };
    var epPosSum = sum(epTopCusts.filter(function (u) { return u.epProfit > 0; }), function (u) { return u.epProfit; });
    var top1EpShare = epPosSum > 0 && epTopCusts[0] ? r2(Math.max(0, epTopCusts[0].epProfit) / epPosSum * 100) : 0;
    var top2EpShare = epPosSum > 0 ? r2(sum(epTopCusts.slice(0, 2).filter(function (u) { return u.epProfit > 0; }), function (u) { return u.epProfit; }) / epPosSum * 100) : 0;
    var silentVips = uniList.filter(function (u) { return u.allEpCnt >= 2 && u.daysSinceEp != null && u.daysSinceEp >= 10; }).sort(function (a, b) { return b.allEpProf - a.allEpProf; }).slice(0, 10);

    var openOpt3 = allPt.filter(function (x) { return x && x.transfer && !x.credit && !x.trDone && (effCo === '__all' || coOf(x) === effCo); });
    var openOpt4 = allPt.filter(function (x) { return x && x.pend && x.pendCashOut && (effCo === '__all' || coOf(x) === effCo); });

    var walHealth = allProviders().map(function (v) {
      var lim = {};
      if (S.wlim) { if (S.wlim[v]) lim = S.wlim[v]; else Object.keys(S.wlim).forEach(function (lk) { if (nProv(lk) === v) lim = S.wlim[lk] || lim; }); }
      var wlx = {};
      if (S.wlimits) { if (S.wlimits[v]) wlx = S.wlimits[v]; else Object.keys(S.wlimits).forEach(function (lk) { if (nProv(lk) === v) wlx = S.wlimits[lk] || wlx; }); }
      var inLim = n(lim.inD || lim.d || lim.ld || wlx.maxIn), outLim = n(lim.outD || lim.d || lim.ld || wlx.maxOut);
      var inLimM = n(lim.inM || lim.m || lim.lm), outLimM = n(lim.outM || lim.m || lim.lm);
      if (inLimM > 0 && inLim > inLimM) { var _ti = inLim; inLim = inLimM; inLimM = _ti; }
      if (outLimM > 0 && outLim > outLimM) { var _to = outLim; outLim = outLimM; outLimM = _to; }
      var todayV = allPt.filter(function (x) { return x && nProv(x.prov) === v && n(x.date) >= s0; });
      var usedIn = sum(todayV.filter(function (x) { var tk = nType(x.type || x.kind); return tk === 'wd' || tk === 'trin'; }), function (x) { return n(x.amt); });
      var usedOut = sum(todayV.filter(function (x) { var tk = nType(x.type || x.kind); return tk !== 'wd' && tk !== 'trin'; }), function (x) { return n(x.amt); });
      var usedD = usedIn + usedOut, dLim = Math.max(inLim, outLim);
      return { prov: v, bal: liveWalBal(v), usedD: usedD, dLim: dLim, usedIn: usedIn, inLim: inLim, pctIn: inLim > 0 ? r2(usedIn / inLim * 100) : 0, usedOut: usedOut, outLim: outLim, pctOut: outLim > 0 ? r2(usedOut / outLim * 100) : 0, pctD: Math.max(inLim > 0 ? r2(usedIn / inLim * 100) : 0, outLim > 0 ? r2(usedOut / outLim * 100) : 0) };
    });

    // Cash, Inventory, Unified AR/AP
    var cashDrawer = liveCashBal(), walTotal = liveWalTotal(), totalCash = r2(cashDrawer + walTotal);
    var coProds = products.filter(function (p) { return p && (effCo === '__all' || coOf(p) === effCo); });
    var invCost = r2(sum(coProds, function (p) { return Math.max(0, n(p.stock)) * n(p.cost); }));
    var lowStock = coProds.filter(function (p) { return n(p.stock) <= n(p.min || 0); });
    var outStock = coProds.filter(function (p) { return n(p.stock) <= 0; });

    var custDebts = {};
    customers.filter(function (c) { return c && (effCo === '__all' || coOf(c) === effCo); }).forEach(function (c) { custDebts[c.id] = { name: c.name || 'عميل', phone: c.phone || '', bal: 0, kind: 'دين محل', dir: 'in' }; });
    allDbt.forEach(function (d) { if (d && custDebts[d.cid]) custDebts[d.cid].bal += n(d.amt); });
    allSales.forEach(function (s) { if (s && s.credit && custDebts[s.cid]) custDebts[s.cid].bal += n(s.qty) * n(s.price); });
    allPay.forEach(function (p) { if (p && custDebts[p.cid]) custDebts[p.cid].bal -= n(p.amt); });
    var shopDebtRows = Object.keys(custDebts).map(function (k) { return custDebts[k]; }).filter(function (c) { return c.bal > 0.5; });
    var shopArTotal = r2(sum(shopDebtRows, function (c) { return c.bal; }));
    var epDue = 0, epPayable = 0, epPend = 0, epDebtRows = [];
    epList.filter(function (e) { return e && (effCo === '__all' || coOf(e) === effCo); }).forEach(function (e) {
      var inf = epInfoSafe(e.id), nv = n(inf.net); epPend += n(inf.pending) + n(inf.pendIn) + n(inf.pendOut);
      if (nv > 0.5) { epDue += nv; epDebtRows.push({ name: e.name || 'عميل دفع', phone: e.phone || '', bal: r2(nv), kind: 'مدين دفع (لنا)', dir: 'in' }); }
      else if (nv < -0.5) { epPayable += Math.abs(nv); epDebtRows.push({ name: e.name || 'عميل دفع', phone: e.phone || '', bal: r2(Math.abs(nv)), kind: 'رصيد عميل (علينا)', dir: 'out' }); }
    });
    var uniDebts = shopDebtRows.concat(epDebtRows).sort(function (a, b) { return b.bal - a.bal; });
    var totalAr = r2(shopArTotal + epDue), apSup = r2(sum(allSl.filter(function (x) { return x && (effCo === '__all' || coOf(x) === effCo); }), function (x) { return n(x.dir) === -1 ? -n(x.amt) : n(x.amt); }));
    var totalAp = r2(Math.max(0, apSup) + epPayable);

    var absWal = Math.max(0, Math.abs(walTotal)), scaleAnn = R.days > 0 ? (365 / R.days) : 12;
    var roce = { shopCap: invCost, shopProfit: cur.shopGross, shopRoce: invCost > 0 ? r2(cur.shopGross * scaleAnn / invCost * 100) : 0, epCap: absWal, epProfit: cur.epProfit, epRoce: absWal > 0 ? r2(cur.epProfit * scaleAnn / absWal * 100) : 0 };

    // Anomalies, Alerts & Action Plan
    var alerts = [], actions = [];
    if (outStock.length) { alerts.push({ tone: 'bad', icon: '📦', title: outStock.length + ' صنف نفد من المخزن', sub: outStock.slice(0, 3).map(function (p) { return p.name; }).join('، ') }); actions.push('🛒 اطلب نواقص فورية لـ ' + outStock.length + ' صنف نفد.'); }
    if (silentVips.length) { alerts.push({ tone: 'warn', icon: '🔕', title: silentVips.length + ' عميل دفع VIP متوقف (+10 يوم)', sub: 'تواصل معهم واتساب قبل خسارتهم.' }); actions.push('📲 تابع ' + silentVips.length + ' عميل دفع متوقف لاستعادتهم.'); }
    if (openOpt3.length || openOpt4.length) { alerts.push({ tone: 'warn', icon: '🔁', title: 'تحويلات غير مسوّاة: ' + (openOpt3.length + openOpt4.length), sub: 'علينا ' + openOpt3.length + ' · لنا ' + openOpt4.length }); actions.push('✅ أقفل ' + (openOpt3.length + openOpt4.length) + ' تحويل معلّق بين الدرج والمحافظ.'); }
    if (equilibrium.tone === 'warn') { alerts.push({ tone: 'warn', icon: '⚖️', title: 'اختلال سحب/إيداع الدفع', sub: equilibrium.msg }); actions.push(equilibrium.msg); }
    if (top1EpShare > 40) alerts.push({ tone: 'bad', icon: '🎯', title: 'تركّز عمولات الدفع: ' + pct(top1EpShare) + ' بيد عميل واحد', sub: 'وسّع قاعدة العملاء لتقليل المخاطر.' });
    if (cur.netProfit < 0) { alerts.push({ tone: 'bad', icon: '📉', title: 'صافي الربح سالب (' + money(cur.netProfit) + ')', sub: 'راجع المصروفات والتسعير.' }); actions.push('📉 راجع بنود المصروفات وهامش التسعير.'); }
    if (!alerts.length) alerts.push({ tone: 'ok', icon: '✅', title: 'كل مؤشرات الشركة ممتازة ومتوازنة', sub: 'لا توجد إنذارات عاجلة.' });
    if (!actions.length) actions.push('✅ حافظ على نفس الأداء وراجع الأهداف الشهرية.');

    // Compare Mode
    var cmpA, cmpB, cmpTitleA, cmpTitleB;
    if (STATE.cmpMode === 'company' && cos.length >= 1) {
      var idA = STATE.cmpCoA || cos[0].id, idB = STATE.cmpCoB || (cos[1] ? cos[1].id : cos[0].id);
      cmpA = aggPeriod(R.a, R.b, idA); cmpB = aggPeriod(R.a, R.b, idB); cmpTitleA = companyName(idA); cmpTitleB = companyName(idB);
    } else {
      cmpA = cur; cmpB = prev || { totalRev: 0, netProfit: 0, shopRev: 0, epProfit: 0, expAmt: 0, totalOps: 0, margin: 0 };
      cmpTitleA = R.label + ' (الحالية)'; cmpTitleB = 'الفترة السابقة';
    }

    var revDelta = (prev && prev.totalRev > 0) ? ((cur.totalRev - prev.totalRev) / prev.totalRev * 100) : null;
    var profDelta = (prev && Math.abs(prev.netProfit) > 0.01) ? ((cur.netProfit - prev.netProfit) / Math.abs(prev.netProfit) * 100) : null;
    var story = 'خلال ' + R.label + '، الإيرادات ' + money(cur.totalRev) + (revDelta != null ? ' (' + (revDelta >= 0 ? '▲' : '▼') + pct(Math.abs(revDelta)) + ')' : '') +
      ' وصافي الربح ' + money(cur.netProfit) + ' (هامش ' + pct(cur.margin) + '). ' +
      'السيولة الحية ' + money(totalCash) + '، ومستحقاتنا ' + money(totalAr) + '. ' +
      'سحب ' + moneyShort(equilibrium.wdTotal) + ' vs إيداع ' + moneyShort(equilibrium.depTotal) + '.';

    return {
      R: R, cos: cos, brOpts: brOpts, cashierOpts: cashierOpts, effCo: effCo,
      cur: cur, prev: prev, wiNet: wiNet, wiDiff: wiDiff, breakEven: breakEven, forecast: forecast,
      series: series, compRows: compRows, catRows: catRows, topProds: topProds,
      provRows: provRows, epTypeRows: epTypeRows, cashierRows: cashierRows,
      uniList: uniList, segCounts: segCounts, rfmCounts: rfmCounts, epTopCusts: epTopCusts,
      epRecords: epRecords, epRetention: epRetention, equilibrium: equilibrium,
      top1EpShare: top1EpShare, top2EpShare: top2EpShare, silentVips: silentVips,
      openOpt3: openOpt3, openOpt4: openOpt4, walHealth: walHealth,
      cashDrawer: cashDrawer, walTotal: walTotal, totalCash: totalCash,
      invCost: invCost, lowStockCount: lowStock.length, outStockCount: outStock.length,
      shopArTotal: shopArTotal, epDue: r2(epDue), epPayable: r2(epPayable), epPend: r2(epPend),
      totalAr: totalAr, totalAp: totalAp, uniDebts: uniDebts, roce: roce,
      alerts: alerts, actions: actions, story: story, revDelta: revDelta, profDelta: profDelta,
      cmp: { a: cmpA, b: cmpB, titleA: cmpTitleA, titleB: cmpTitleB }
    };
  }

  /* ---------- UI Helpers (Power BI Pro Polish) ---------- */
  function sparkSvg(vals, color) {
    var arr = (vals || []).slice(-14); if (arr.length < 2) return '';
    var W = 74, H = 26, pad = 2, min = Math.min.apply(null, arr), max = Math.max.apply(null, arr); if (max === min) max = min + 1;
    var pts = arr.map(function (v, i) { return (pad + (i / (arr.length - 1)) * (W - pad * 2)).toFixed(1) + ',' + (H - pad - ((v - min) / (max - min)) * (H - pad * 2)).toFixed(1); });
    var gid = 'sp' + String(color).replace(/[^a-z0-9]/gi, '');
    return '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" style="display:block;flex-shrink:0">' +
      '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="' + color + '" stop-opacity=".35"/><stop offset="100%" stop-color="' + color + '" stop-opacity="0"/></linearGradient></defs>' +
      '<polygon fill="url(#' + gid + ')" points="' + pad + ',' + (H - pad) + ' ' + pts.join(' ') + ' ' + (W - pad) + ',' + (H - pad) + '"/>' +
      '<polyline fill="none" stroke="' + color + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" points="' + pts.join(' ') + '"/></svg>';
  }
  function gaugeSvg(valPct, color) {
    var clamped = Math.max(0, Math.min(100, n(valPct)));
    var r = 34, cx = 44, cy = 44, circ = Math.PI * r;
    var dash = (clamped / 100) * circ;
    return '<svg direction="ltr" width="92" height="54" viewBox="0 0 88 52" style="display:block;flex-shrink:0">' +
      '<path d="M ' + (cx - r) + ' ' + cy + ' A ' + r + ' ' + r + ' 0 0 1 ' + (cx + r) + ' ' + cy + '" fill="none" stroke="var(--bi-bd)" stroke-width="8" stroke-linecap="round"/>' +
      '<path d="M ' + (cx - r) + ' ' + cy + ' A ' + r + ' ' + r + ' 0 0 1 ' + (cx + r) + ' ' + cy + '" fill="none" stroke="' + color + '" stroke-width="8" stroke-linecap="round" stroke-dasharray="' + dash.toFixed(1) + ' ' + circ.toFixed(1) + '" style="transition:stroke-dasharray .4s ease"/>' +
      '<text x="' + cx + '" y="' + (cy - 4) + '" text-anchor="middle" font-family="system-ui,Tahoma,Arial" font-size="13" font-weight="900" fill="' + color + '">' + Math.round(n(valPct)) + '%</text></svg>';
  }
  function kpiCard(title, val, sub, delta, color, icon, sparkVals) {
    var dHtml = delta == null ? '' : '<span style="font-size:10.5px;font-weight:700;white-space:nowrap;padding:2px 7px;border-radius:999px;background:' + hexToRgba(delta >= 0 ? '#10b981' : '#ef4444', 0.15) + ';color:' + (delta >= 0 ? '#10b981' : '#ef4444') + '">' + (delta >= 0 ? '▲' : '▼') + pct(Math.abs(delta)) + '</span>';
    return '<div class="bi-kpi" style="--kc:' + color + ';--kc-soft:' + hexToRgba(color, 0.14) + '">' +
      '<div class="bi-kpi-glow"></div>' +
      '<div style="position:relative;display:flex;justify-content:space-between;align-items:center;gap:6px">' +
      '<div style="display:flex;align-items:center;gap:7px;min-width:0"><span class="bi-kpi-ico" style="background:' + hexToRgba(color, 0.18) + ';color:' + color + ';box-shadow:0 0 0 1px ' + hexToRgba(color, 0.25) + '">' + (icon || '📊') + '</span>' +
      '<small class="bi-mut" style="font-size:11px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc2(title) + '</small></div>' + dHtml + '</div>' +
      '<div style="position:relative;display:flex;justify-content:space-between;align-items:end;gap:8px;margin-top:10px"><b class="bi-num" style="font-size:21px;font-weight:900;letter-spacing:-0.02em;line-height:1.1;color:var(--bi-tx);white-space:nowrap">' + val + '</b>' + (sparkVals ? sparkSvg(sparkVals, color) : '') + '</div>' +
      (sub ? '<div class="bi-mut bi-num" style="position:relative;font-size:10.5px;margin-top:6px;line-height:1.4">' + sub + '</div>' : '') + '</div>';
  }
  function hasAnyXf() { var x = STATE.xf; return !!(x.co || x.cat || x.prov || x.cashier || x.bucket || x.epType || x.epCust); }

  /* ---------- Customer X-Ray Drawer ---------- */
  function openCustomerXray(key) {
    var A = LAST || compute();
    var u = A.uniList.find(function (x) { return x.key === key; });
    if (!u) return;
    var old = g('biXrayOv'); if (old) old.remove();
    var P = activePalette(), rm = rfmMeta(u.rfm);
    var ov = document.createElement('div');
    ov.id = 'biXrayOv'; ov.className = 'ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
    ov.style.cssText = 'position:fixed;inset:0;z-index:9998;background:rgba(2,6,23,.68);display:flex;align-items:center;justify-content:center;padding:14px;backdrop-filter:blur(4px)';
    var wa = waHref(u.phone, 'أهلاً ' + u.name + ' 👋 شكراً لتعاملك مع ' + (S.shop || 'المحل') + '.');
    var card = '<div style="background:' + P.card + ';color:' + P.tx + ';border:1px solid ' + P.bd + ';border-radius:18px;max-width:540px;width:100%;padding:18px;box-shadow:0 20px 50px rgba(0,0,0,.45);max-height:90vh;overflow:auto">' +
      '<div style="display:flex;justify-content:space-between;align-items:start;gap:10px;border-bottom:1px solid ' + P.bd + ';padding-bottom:10px">' +
      '<div><div style="font-size:18px;font-weight:900">🔬 أشعة X — ' + esc2(dispName(u.name, 0)) + '</div>' +
      '<div style="font-size:12px;color:' + P.mut + ';margin-top:3px">' + esc2(dispPhone(u.phone)) + ' · <span style="background:' + hexToRgba(rm.color, 0.16) + ';color:' + rm.color + ';padding:2px 8px;border-radius:999px;font-weight:700">' + rm.label + '</span></div></div>' +
      '<button type="button" id="biXrayClose" style="border:1px solid ' + P.bd + ';background:' + P.card2 + ';color:' + P.tx + ';border-radius:9px;padding:4px 10px;cursor:pointer;font-weight:700">✕</button></div>' +
      '<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:12px;font-variant-numeric:tabular-nums">' +
      [['إجمالي حركة الدفع', money(u.epVol), P.pri], ['صافي ربح الدفع', money(u.epProfit), u.epProfit >= 0 ? P.ok : P.bad],
       ['ربح لكل 1,000 ج', money(u.per1k), '#0284c7'], ['متوسط العملية', money(u.avgOp), '#8b5cf6']].map(function (k) {
        return '<div style="background:' + P.card2 + ';border:1px solid ' + P.bd + ';border-radius:12px;padding:10px"><small style="color:' + P.mut + '">' + k[0] + '</small><div style="font-size:17px;font-weight:800;color:' + k[2] + '">' + k[1] + '</div></div>';
      }).join('') + '</div>' +
      '<div style="margin-top:12px;background:' + P.card2 + ';border:1px solid ' + P.bd + ';border-radius:12px;padding:12px;font-size:12.5px;font-variant-numeric:tabular-nums">' +
      '<b style="display:block;margin-bottom:6px">تفصيل خدمات الدفع للعميل (في الفترة)</b>' +
      [['سحب كاش', u.byType.wd, '#ef4444'], ['إيداع', u.byType.dep, '#10b981'], ['تحويل', u.byType.trf, '#3b82f6'], ['فواتير / شحن', u.byType.bill, '#f59e0b']].map(function (r) {
        return '<div style="display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px dashed ' + P.bd + '"><span>' + r[0] + ' (' + ar(r[1].n) + ' عملية)</span><b style="color:' + r[2] + '">' + money(r[1].a) + '</b></div>';
      }).join('') +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:8px;color:' + P.mut + ';font-size:11.5px">' +
      '<span>🏦 أكثر محفظة: <b style="color:' + P.tx + '">' + esc2(u.topProv) + '</b></span>' +
      '<span>⏰ ساعة الذروة: <b style="color:' + P.tx + '">' + esc2(u.peakHr) + '</b></span>' +
      '<span>📅 آخر تعامل: <b style="color:' + P.tx + '">' + (u.daysSinceEp != null ? ('منذ ' + ar(u.daysSinceEp) + ' يوم') : '—') + '</b></span>' +
      '<span>💼 رصيد: <b style="color:' + (u.bal > 0 ? P.bad : P.ok) + '">' + (u.bal > 0 ? ('لنا ' + money(u.bal)) : (u.payable > 0 ? ('علينا ' + money(u.payable)) : 'صفر')) + '</b></span></div></div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px">' +
      (u.phone && !STATE.maskPhones ? '<a class="bi-btn on" href="' + wa + '" target="_blank" rel="noopener" style="text-decoration:none;background:#10b981;border-color:#10b981;color:#fff;padding:7px 14px;border-radius:10px">📲 تواصل واتساب</a>' : '') +
      (u.pid ? '<button type="button" id="biXrayFull" style="border:1px solid ' + P.pri + ';background:' + P.soft + ';color:' + P.pri + ';padding:7px 14px;border-radius:10px;cursor:pointer;font-weight:700">📒 كشف الحساب الكامل</button>' : '') +
      '<button type="button" id="biXrayFilter" style="border:1px solid ' + P.bd + ';background:' + P.card2 + ';color:' + P.tx + ';padding:7px 14px;border-radius:10px;cursor:pointer;font-weight:700">🔎 فلترة الداش بورد عليه</button></div></div>';
    ov.innerHTML = card;
    document.body.appendChild(ov);
    g('biXrayClose').onclick = function () { ov.remove(); };
    if (g('biXrayFull')) g('biXrayFull').onclick = function () { ov.remove(); if (typeof window.caOpenEpDetail === 'function') window.caOpenEpDetail(u.pid); };
    g('biXrayFilter').onclick = function () { ov.remove(); STATE.xf.epCust = u.key; renderBi(); };
  }

  /* ---------- Page Renderers ---------- */
  function renderExecPage(A, P) {
    var wiActive = STATE.wi.pricePct !== 0 || STATE.wi.expPct !== 0 || STATE.wi.feePct !== 0;
    var beCol = A.breakEven.pct >= 100 ? P.ok : A.breakEven.pct >= 50 ? P.pri : P.warn;
    var revSpk = A.series.map(function (s) { return s.rev; }), netSpk = A.series.map(function (s) { return s.net; });

    var h = '<div class="bi-grid-kpi">' +
      kpiCard('إجمالي الإيرادات', money(A.cur.totalRev), 'محل ' + money(A.cur.shopRev) + ' + عمولات ' + money(A.cur.epFee), A.revDelta, P.pri, '💰', revSpk) +
      kpiCard('صافي الربح الموحّد', money(A.cur.netProfit), 'هامش ' + pct(A.cur.margin) + ' · مصروف ' + money(A.cur.expAmt), A.profDelta, A.cur.netProfit >= 0 ? P.ok : P.bad, '📈', netSpk) +
      kpiCard('السيولة المتاحة الآن', money(A.totalCash), 'درج ' + money(A.cashDrawer) + ' · محافظ ' + money(A.walTotal), null, '#0284c7', '🏦') +
      kpiCard('مستحقات لنا (محل+دفع)', money(A.totalAr), 'علينا ' + money(A.totalAp) + (A.epPend ? ' · معلّق ' + money(A.epPend) : ''), null, A.totalAr > A.totalCash ? P.warn : '#8b5cf6', '🧾') +
      kpiCard('قيمة المخزون (تكلفة)', money(A.invCost), 'نفد ' + ar(A.outStockCount) + ' · ناقص ' + ar(A.lowStockCount), null, A.outStockCount ? P.bad : '#059669', '📦') +
      kpiCard('الفواتير والعمليات', ar(A.cur.totalOps), 'متوسط الفاتورة ' + money(A.cur.aov) + ' · دفع ' + ar(A.cur.ptCount), null, '#d97706', '🛒') +
      '</div>';

    h += '<div class="bi-grid-2">' +
      '<div class="bi-card bi-anim" style="border-right:4px solid var(--bi-acc);background:linear-gradient(120deg,var(--bi-card) 30%,var(--bi-soft) 100%)"><b style="font-size:13px">📝 ملخص المدير الآلي</b><div style="font-size:12.5px;margin-top:6px;line-height:1.7">' + esc2(A.story) + '</div></div>' +
      '<div class="bi-card bi-anim" style="border-right:4px solid ' + beCol + ';display:flex;align-items:center;gap:14px;justify-content:space-between;flex-wrap:wrap">' +
      '<div style="flex:1;min-width:170px"><b style="font-size:13px">🎯 نقطة التعادل اليومية</b>' +
      '<div class="bi-mut bi-num" style="font-size:11.5px;margin-top:5px;line-height:1.6">ربح اليوم: <b style="color:var(--bi-tx)">' + money(A.breakEven.todayGross) + '</b><br>مصروف يومي تقديري: <b style="color:var(--bi-tx)">' + money(A.breakEven.dailyBurn) + '</b><br>🔮 توقع الشهر: <b style="color:' + P.pri + '">' + moneyShort(A.forecast.projRev) + '</b> (متبقي ' + A.forecast.daysLeft + 'ي)</div></div>' +
      gaugeSvg(A.breakEven.pct, beCol) + '</div></div>';

    h += '<div class="bi-grid-2">' +
      '<div class="bi-card"><b>📊 اتجاه الإيرادات والربح <small class="bi-mut" style="font-weight:400">(اضغط للفلترة)</small></b><div class="bi-ch"><canvas id="biTrendCh"></canvas></div></div>' +
      '<div class="bi-card"><b>🧱 جسر صافي الربح (Profit Waterfall)</b><div class="bi-ch"><canvas id="biWaterfallCh"></canvas></div></div></div>';

    h += '<div class="bi-grid-2">' +
      '<div class="bi-card"><div style="display:flex;justify-content:space-between;align-items:center"><b>🎛️ محاكي «ماذا لو؟» (What-If)</b>' + (wiActive ? '<button class="bi-btn" id="biWiReset" style="padding:2px 8px;font-size:11px">تصفير</button>' : '') + '</div>' +
      '<div style="display:grid;gap:7px;margin-top:8px;font-size:11.5px">' +
      '<label style="display:flex;justify-content:space-between;gap:8px;align-items:center"><span>أسعار البيع: <b id="biWiPv" class="bi-num">' + (STATE.wi.pricePct > 0 ? '+' : '') + STATE.wi.pricePct + '%</b></span><input id="biWiP" type="range" min="-20" max="30" step="1" value="' + STATE.wi.pricePct + '" style="flex:1;max-width:155px;accent-color:' + P.pri + '"></label>' +
      '<label style="display:flex;justify-content:space-between;gap:8px;align-items:center"><span>المصروفات: <b id="biWiEv" class="bi-num">' + (STATE.wi.expPct > 0 ? '+' : '') + STATE.wi.expPct + '%</b></span><input id="biWiE" type="range" min="-40" max="30" step="1" value="' + STATE.wi.expPct + '" style="flex:1;max-width:155px;accent-color:' + P.pri + '"></label>' +
      '<label style="display:flex;justify-content:space-between;gap:8px;align-items:center"><span>عمولات الدفع: <b id="biWiFv" class="bi-num">' + (STATE.wi.feePct > 0 ? '+' : '') + STATE.wi.feePct + '%</b></span><input id="biWiF" type="range" min="-30" max="50" step="1" value="' + STATE.wi.feePct + '" style="flex:1;max-width:155px;accent-color:' + P.pri + '"></label></div>' +
      '<div style="margin-top:9px;padding:7px 10px;border-radius:10px;background:var(--bi-soft);display:flex;justify-content:space-between;align-items:center"><span style="font-size:11.5px">الربح المتوقع:</span><div><b id="biWiOut" class="bi-num" style="font-size:16px;color:' + (A.wiNet >= 0 ? P.ok : P.bad) + '">' + money(A.wiNet) + '</b> <small id="biWiDiff" class="bi-num" style="font-weight:700;color:' + (A.wiDiff >= 0 ? P.ok : P.bad) + '">(' + (A.wiDiff >= 0 ? '+' : '') + money(A.wiDiff) + ')</small></div></div></div>' +
      '<div class="bi-card"><div style="display:flex;justify-content:space-between;align-items:center"><b>🎯 الأهداف الشهرية (Target vs Actual)</b><button class="bi-btn" id="biGoalsToggle" style="padding:2px 8px;font-size:11px">' + (STATE.showGoalsEdit ? 'إغلاق' : '✏️ تعديل') + '</button></div><div style="margin-top:8px">' +
      A.compRows.map(function (c) {
        var gp = c.goal > 0 ? Math.min(100, c.goalPct) : 0, gc = c.goalPct >= 100 ? P.ok : c.goalPct >= 65 ? P.pri : P.warn;
        return '<div style="margin:7px 0"><div style="display:flex;justify-content:space-between;font-size:12px"><span><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:' + c.color + ';margin-left:5px"></span><b>' + esc2(c.name) + '</b></span><span class="bi-num" style="font-weight:700;color:' + (c.goal > 0 ? gc : P.mut) + '">' + (c.goal > 0 ? (pct(c.goalPct) + ' (' + moneyShort(c.rev) + '/' + moneyShort(c.goal) + ')') : 'بدون هدف') + '</span></div>' +
          '<div class="bi-bar-bg" style="margin-top:4px"><div style="width:' + gp.toFixed(1) + '%;height:100%;background:' + (c.goal > 0 ? gc : P.bd) + ';border-radius:999px"></div></div>' +
          (STATE.showGoalsEdit ? '<div style="margin-top:4px;display:flex;gap:6px;align-items:center"><small class="bi-mut">الهدف:</small><input class="bi-inp" type="number" min="0" data-bigoal="' + esc2(c.id) + '" value="' + c.goal + '"></div>' : '') + '</div>';
      }).join('') + (STATE.showGoalsEdit ? '<button class="bi-btn on" id="biGoalsSave" style="margin-top:6px">حفظ الأهداف</button>' : '') + '</div></div></div>';

    h += '<div class="bi-card" style="margin-bottom:10px"><b>🏢 مقارنة الشركات جنباً إلى جنب <small class="bi-mut" style="font-weight:400">(اضغط على الشركة للفلترة)</small></b>' +
      '<div class="bi-grid-2" style="margin-bottom:0;margin-top:6px"><div class="bi-ch" style="height:215px"><canvas id="biCompCh"></canvas></div>' +
      '<div class="bi-tw"><table><thead><tr><th>الشركة</th><th>الإيرادات</th><th>الصافي</th><th>هامش%</th><th>الحصة%</th></tr></thead><tbody>' +
      A.compRows.map(function (c) {
        return '<tr data-bicorow="' + esc2(c.id) + '" style="cursor:pointer;' + (STATE.xf.co === c.id ? 'background:var(--bi-soft);font-weight:700' : '') + '"><td><span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:' + c.color + ';margin-left:6px;box-shadow:0 0 0 2px ' + hexToRgba(c.color, 0.25) + '"></span><b>' + esc2(c.name) + '</b></td><td class="bi-num">' + money(c.rev) + '</td><td class="bi-num" style="color:' + (c.net >= 0 ? P.ok : P.bad) + '"><b>' + money(c.net) + '</b></td><td class="bi-num">' + pct(c.margin) + '</td><td class="bi-num"><div style="display:flex;align-items:center;gap:6px;min-width:90px"><div class="bi-bar-bg" style="flex:1;height:6px"><div style="width:' + Math.min(100, c.share).toFixed(1) + '%;height:100%;background:' + c.color + ';border-radius:999px"></div></div><span>' + pct(c.share) + '</span></div></td></tr>';
      }).join('') + '</tbody></table></div></div></div>';

    h += '<div class="bi-grid-2">' +
      '<div class="bi-card"><b>📦 أعلى الفئات ربحاً</b><div class="bi-ch"><canvas id="biCatCh"></canvas></div></div>' +
      '<div class="bi-card"><div style="display:flex;justify-content:space-between;align-items:center"><b>💳 أداء مزودي الدفع</b><button class="bi-btn" id="biProvMode" style="padding:2px 8px;font-size:11px">' + (STATE.provMode === 'bar' ? '◔ دائري' : '▐ أعمدة') + '</button></div><div class="bi-ch"><canvas id="biProvCh"></canvas></div></div></div>';

    h += '<div class="bi-grid-2">' +
      '<div class="bi-card"><b>👤 أداء الكاشير والفريق</b><div class="bi-ch"><canvas id="biCashierCh"></canvas></div></div>' +
      '<div class="bi-card"><b>🚨 رادار التنبيهات الذكية</b><div style="margin-top:8px;display:grid;gap:6px">' +
      A.alerts.slice(0, 6).map(function (al) { var col = al.tone === 'bad' ? P.bad : al.tone === 'warn' ? P.warn : P.ok; return '<div style="padding:7px 10px;border-radius:10px;border-right:4px solid ' + col + ';background:' + hexToRgba(col, 0.10) + '"><b style="font-size:12px">' + al.icon + ' ' + esc2(al.title) + '</b><div class="bi-mut" style="font-size:11px">' + esc2(al.sub) + '</div></div>'; }).join('') + '</div></div></div>';
    return h;
  }

  function renderEpay360Page(A, P) {
    var rec = A.epRecords, eq = A.equilibrium;
    var list = A.uniList.filter(function (u) {
      if (STATE.epSegF !== 'all' && u.segment !== STATE.epSegF) return false;
      if (STATE.rfmF !== 'all' && u.rfm !== STATE.rfmF) return false;
      return u.epCnt > 0 || u.shopCnt > 0 || u.pid;
    }).sort(function (a, b) { return b.totalLtv - a.totalLtv; }).slice(0, 25);

    var h = '<div class="bi-grid-kpi">' +
      kpiCard('صافي ربح الدفع', money(A.cur.epProfit), ar(A.cur.ptCount) + ' عملية · حركة ' + moneyShort(A.cur.epAmt), null, P.ok, '💳') +
      kpiCard('إجمالي السحب (طلع)', money(eq.wdTotal), ar(eq.wdCnt) + ' عملية · ذروة ' + rec.epPeakHour, null, '#ef4444', '⬇️') +
      kpiCard('إجمالي الإيداع (دخل)', money(eq.depTotal), ar(eq.depCnt) + ' عملية · تحويل ' + moneyShort(eq.trfTotal), null, '#10b981', '⬆️') +
      kpiCard('عملاء جدد vs عائدين', ar(A.epRetention.retCnt) + ' / ' + ar(A.epRetention.newCnt), 'نسبة الاحتفاظ: ' + pct(A.epRetention.rate), null, '#2563eb', '🔁') +
      kpiCard('عملاء VIP متوقفون', ar(A.silentVips.length), 'تحويلات معلّقة (3/4): ' + (A.openOpt3.length + A.openOpt4.length), null, A.silentVips.length ? P.bad : P.ok, '🔕') +
      kpiCard('مدينو الدفع (لنا)', money(A.epDue), 'علينا ' + money(A.epPayable) + ' · تركّز ' + pct(A.top1EpShare), null, A.epDue > 0 ? P.warn : '#8b5cf6', '⏳') +
      '</div>';

    // Cash Equilibrium Meter (Withdrawal vs Deposit!)
    h += '<div class="bi-card bi-anim" style="margin-bottom:10px;border-right:4px solid ' + (eq.tone === 'warn' ? P.warn : P.ok) + '">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:8px">' +
      '<b style="font-size:13.5px">⚖️ ميزان السحب × الإيداع (صافي الدرج النقدي)</b>' +
      '<span class="bi-num" style="font-size:11.5px;padding:3px 10px;border-radius:999px;font-weight:700;background:' + hexToRgba(eq.drawerNet >= 0 ? P.ok : P.bad, 0.14) + ';color:' + (eq.drawerNet >= 0 ? P.ok : P.bad) + '">صافي الدرج: ' + (eq.drawerNet >= 0 ? '+' : '') + money(eq.drawerNet) + '</span></div>' +
      '<div class="bi-eq-grid bi-num">' +
      '<div style="background:var(--bi-card2);border:1px solid var(--bi-bd);border-radius:10px;padding:7px 10px"><small class="bi-mut">⬇️ إجمالي السحب</small><div style="font-size:14.5px;font-weight:800;color:#ef4444">' + money(eq.wdTotal) + ' <small>(' + pct(eq.wdPct) + ')</small></div></div>' +
      '<div style="background:var(--bi-card2);border:1px solid var(--bi-bd);border-radius:10px;padding:7px 10px"><small class="bi-mut">⬆️ إجمالي الإيداع</small><div style="font-size:14.5px;font-weight:800;color:#10b981">' + money(eq.depTotal) + ' <small>(' + pct(eq.depPct) + ')</small></div></div>' +
      '<div style="background:var(--bi-card2);border:1px solid var(--bi-bd);border-radius:10px;padding:7px 10px"><small class="bi-mut">🔁 التحويلات</small><div style="font-size:14.5px;font-weight:800;color:#8b5cf6">' + money(eq.trfTotal) + ' <small>(' + ar(eq.trfCnt) + ')</small></div></div></div>' +
      '<div style="position:relative;height:16px;border-radius:999px;overflow:hidden;display:flex;background:var(--bi-bd)">' +
      '<div style="width:' + eq.wdPct + '%;background:linear-gradient(90deg,#ef4444,#f97316);transition:width .4s"></div>' +
      '<div style="width:' + eq.depPct + '%;background:linear-gradient(90deg,#10b981,#0f766e);transition:width .4s"></div>' +
      '<div title="خط التوازن 50%" style="position:absolute;top:0;bottom:0;left:50%;width:2px;background:#fff;opacity:.85;box-shadow:0 0 6px rgba(0,0,0,.5)"></div></div>' +
      '<div style="display:flex;justify-content:space-between;font-size:11px;margin-top:6px"><span class="bi-mut">' + esc2(eq.msg) + '</span><span class="bi-mut" style="white-space:nowrap">│ خط التوازن 50%</span></div></div>';

    // Records & Extremes Strip (Biggest / Smallest Customer + Biggest Withdraw/Deposit/Transfer!)
    h += '<div class="bi-grid-kpi" style="margin-bottom:10px">' +
      '<div class="bi-kpi" style="--kc:#f59e0b"><div class="bi-kpi-glow"></div><small class="bi-mut">🏆 أكبر عميل دفع (حركة)</small><div style="font-size:15px;font-weight:900;margin-top:5px">' + (rec.biggestCustVol ? esc2(dispName(rec.biggestCustVol.name, 0)) : '—') + '</div><div class="bi-num" style="font-size:12px;color:#f59e0b;font-weight:700">' + (rec.biggestCustVol ? (money(rec.biggestCustVol.epVol) + ' · ربح ' + money(rec.biggestCustVol.epProfit)) : 'لا بيانات') + '</div></div>' +
      '<div class="bi-kpi" style="--kc:#ef4444"><div class="bi-kpi-glow"></div><small class="bi-mut">🔻 أصغر عميل دفع (ربحاً)</small><div style="font-size:15px;font-weight:900;margin-top:5px">' + (rec.smallestCust ? esc2(dispName(rec.smallestCust.name, 0)) : '—') + '</div><div class="bi-num" style="font-size:12px;color:#ef4444;font-weight:700">' + (rec.smallestCust ? (money(rec.smallestCust.epProfit) + ' · حركة ' + money(rec.smallestCust.epVol)) : 'لا بيانات') + '</div></div>' +
      '<div class="bi-kpi" style="--kc:#2563eb"><div class="bi-kpi-glow"></div><small class="bi-mut">⬇️ أكبر عملية سحب</small><div style="font-size:17px;font-weight:900;margin-top:5px" class="bi-num">' + (rec.biggestWd ? money(rec.biggestWd.amt) : '—') + '</div><div class="bi-mut" style="font-size:11px">' + (rec.biggestWd ? (esc2(rec.biggestWd.prov) + ' · ' + dtStr(rec.biggestWd.date)) : 'لا يوجد') + '</div></div>' +
      '<div class="bi-kpi" style="--kc:#10b981"><div class="bi-kpi-glow"></div><small class="bi-mut">⬆️ أكبر عملية إيداع</small><div style="font-size:17px;font-weight:900;margin-top:5px" class="bi-num">' + (rec.biggestDep ? money(rec.biggestDep.amt) : '—') + '</div><div class="bi-mut" style="font-size:11px">' + (rec.biggestDep ? (esc2(rec.biggestDep.prov) + ' · ' + dtStr(rec.biggestDep.date)) : 'لا يوجد') + '</div></div>' +
      '<div class="bi-kpi" style="--kc:#8b5cf6"><div class="bi-kpi-glow"></div><small class="bi-mut">🔁 أكبر عملية تحويل</small><div style="font-size:17px;font-weight:900;margin-top:5px" class="bi-num">' + (rec.biggestTrf ? money(rec.biggestTrf.amt) : '—') + '</div><div class="bi-mut" style="font-size:11px">' + (rec.biggestTrf ? (esc2(rec.biggestTrf.prov) + ' · ' + dtStr(rec.biggestTrf.date)) : 'لا يوجد') + '</div></div>' +
      '<div class="bi-kpi" style="--kc:#06b6d4"><div class="bi-kpi-glow"></div><small class="bi-mut">⏰ ذروة عمليات الدفع</small><div style="font-size:17px;font-weight:900;margin-top:5px" class="bi-num">' + esc2(rec.epPeakHour) + '</div><div class="bi-mut" style="font-size:11px">' + ar(rec.epPeakN) + ' عملية في هذه الساعة</div></div>' +
      '</div>';

    // Charts
    h += '<div class="bi-grid-2">' +
      '<div class="bi-card"><b>👑 أعلى عملاء الدفع ربحاً <small class="bi-mut" style="font-weight:400">(اضغط للفلترة)</small></b><div class="bi-ch"><canvas id="biEpTopCh"></canvas></div></div>' +
      '<div class="bi-card"><b>🧩 الربح حسب نوع الخدمة <small class="bi-mut" style="font-weight:400">(اضغط للفلترة)</small></b><div class="bi-ch"><canvas id="biEpTypeCh"></canvas></div></div></div>';

    h += '<div class="bi-grid-2">' +
      '<div class="bi-card"><b>⚖️ العائد على رأس المال (ROCE): المحل vs الدفع</b><div class="bi-ch" style="height:210px"><canvas id="biRoceCh"></canvas></div>' +
      '<div class="bi-mut bi-num" style="font-size:11px;margin-top:6px">المحل: <b>' + pct(A.roce.shopRoce) + '</b> · الدفع: <b>' + pct(A.roce.epRoce) + '</b></div></div>' +
      '<div class="bi-card"><b>👛 صحة وحدود المحافظ اليومية</b><div style="margin-top:8px">' +
      (A.walHealth.length ? A.walHealth.map(function (w) {
        var col = w.pctD >= 85 ? P.bad : w.pctD >= 60 ? P.warn : P.ok;
        var split = (w.inLim > 0 || w.outLim > 0 || w.usedIn > 0 || w.usedOut > 0) ? '<div class="bi-mut bi-num" style="display:flex;justify-content:space-between;font-size:10px;margin-top:2px"><span>📥 استلام: ' + moneyShort(w.usedIn) + (w.inLim ? '/' + moneyShort(w.inLim) : '') + '</span><span>📤 إرسال: ' + moneyShort(w.usedOut) + (w.outLim ? '/' + moneyShort(w.outLim) : '') + '</span></div>' : '';
        return '<div style="margin:7px 0"><div style="display:flex;justify-content:space-between;font-size:12px"><b>' + esc2(w.prov) + '</b><span class="bi-num" style="color:' + (w.bal < 0 ? P.bad : P.tx) + '"><b>' + money(w.bal) + '</b>' + (w.dLim > 0 ? ' · ' + pct(w.pctD) : '') + '</span></div><div class="bi-bar-bg" style="margin-top:3px"><div style="width:' + Math.min(100, Math.max(2, w.pctD)).toFixed(1) + '%;height:100%;background:' + col + ';border-radius:999px"></div></div>' + split + '</div>';
      }).join('') : '<div class="bi-mut">لا توجد محافظ.</div>') + '</div></div></div>';

    // Silent VIP Churn Radar
    h += '<div class="bi-card" style="margin-bottom:10px;border-right:4px solid ' + (A.silentVips.length ? P.bad : P.ok) + '"><b>🔕 رادار العملاء الصامتين (Silent VIPs — +10 يوم)</b>' +
      '<div class="bi-tw"><table><thead><tr><th>العميل</th><th>الهاتف</th><th>العمليات</th><th>الربح</th><th>منذ</th><th>أشعة X</th></tr></thead><tbody>' +
      (A.silentVips.length ? A.silentVips.map(function (u, i) {
        return '<tr><td><b>' + esc2(dispName(u.name, i)) + '</b></td><td class="bi-num">' + esc2(dispPhone(u.phone)) + '</td><td class="bi-num">' + ar(u.allEpCnt) + '</td><td class="bi-num" style="color:' + P.ok + '"><b>' + money(u.allEpProf) + '</b></td><td class="bi-num" style="color:' + P.bad + '"><b>' + ar(u.daysSinceEp) + ' يوم</b></td><td><button type="button" class="bi-btn" data-bixray="' + esc2(u.key) + '" style="padding:2px 8px;font-size:11px">🔬 X-Ray</button></td></tr>';
      }).join('') : '<tr><td colspan="6" class="bi-mut">🎉 ممتاز — لا يوجد عملاء VIP متوقفون حالياً.</td></tr>') + '</tbody></table></div></div>';

    // Customer 360° + RFM Lite Table
    h += '<div class="bi-card"><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px"><b>🧬 جدول Customer 360° + RFM Lite (اضغط 🔬 لأشعة X الكاملة)</b>' +
      '<div style="display:flex;gap:4px;flex-wrap:wrap">' +
      [['all', 'الكل'], ['gold', '🌟 ذهب (' + A.segCounts.gold + ')'], ['epOnly', '💳 دفع فقط (' + A.segCounts.epOnly + ')']].map(function (s) { return '<button class="bi-btn ' + (STATE.epSegF === s[0] ? 'on' : '') + '" data-biepseg="' + s[0] + '" style="padding:3px 9px;font-size:11px">' + s[1] + '</button>'; }).join('') +
      [['all', 'RFM: الكل'], ['platinum', '🏆 (' + A.rfmCounts.platinum + ')'], ['rising', '🌱 (' + A.rfmCounts.rising + ')'], ['drain', '⚠️ (' + A.rfmCounts.drain + ')'], ['idle', '😴 (' + A.rfmCounts.idle + ')']].map(function (r) { return '<button class="bi-btn ' + (STATE.rfmF === r[0] ? 'on' : '') + '" data-birfm="' + r[0] + '" style="padding:3px 9px;font-size:11px">' + r[1] + '</button>'; }).join('') +
      '</div></div><div class="bi-tw"><table><thead><tr><th>العميل</th><th>RFM</th><th>سحب</th><th>إيداع</th><th>تحويل</th><th>ربح الدفع</th><th>ربح/1000ج</th><th>أشعة X</th></tr></thead><tbody>' +
      (list.length ? list.map(function (u, i) {
        var rm = rfmMeta(u.rfm);
        return '<tr><td><b>' + esc2(dispName(u.name, i)) + '</b></td><td><span style="background:' + hexToRgba(rm.color, 0.16) + ';color:' + rm.color + ';padding:2px 7px;border-radius:999px;font-size:10.5px;font-weight:700">' + rm.label + '</span></td>' +
          '<td class="bi-num">' + moneyShort(u.byType.wd.a) + '</td><td class="bi-num">' + moneyShort(u.byType.dep.a) + '</td><td class="bi-num">' + moneyShort(u.byType.trf.a) + '</td>' +
          '<td class="bi-num" style="color:' + (u.epProfit >= 0 ? P.ok : P.bad) + '"><b>' + money(u.epProfit) + '</b></td><td class="bi-num">' + money(u.per1k) + '</td>' +
          '<td><button type="button" class="bi-btn" data-bixray="' + esc2(u.key) + '" style="padding:2px 8px;font-size:11px">🔬 X-Ray</button></td></tr>';
      }).join('') : '<tr><td colspan="8" class="bi-mut">لا توجد نتائج مطابقة للفلاتر.</td></tr>') + '</tbody></table></div></div>';
    return h;
  }

  function renderComparePage(A, P) {
    var ca = A.cmp.a, cb = A.cmp.b;
    function cmpRow(lbl, va, vb, isPct) {
      var diff = va - vb, dp = !isPct && Math.abs(vb) > 0.01 ? ((va - vb) / Math.abs(vb) * 100) : null, col = diff >= 0 ? P.ok : P.bad;
      return '<tr><td><b>' + lbl + '</b></td><td class="bi-num"><b>' + (isPct ? pct(va) : money(va)) + '</b></td><td class="bi-num">' + (isPct ? pct(vb) : money(vb)) + '</td><td class="bi-num" style="color:' + col + '"><b>' + (diff >= 0 ? '+' : '') + (isPct ? pct(diff) : money(diff)) + (dp != null ? ' (' + (dp >= 0 ? '▲' : '▼') + pct(Math.abs(dp)) + ')' : '') + '</b></td></tr>';
    }
    var h = '<div class="bi-card" style="margin-bottom:10px"><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">' +
      '<b>⚖️ وضع المقارنة (فترة vs سابقة / شركة vs شركة)</b>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">' +
      '<button class="bi-btn ' + (STATE.cmpMode === 'period' ? 'on' : '') + '" data-bicmpm="period">فترة vs سابقة</button>' +
      '<button class="bi-btn ' + (STATE.cmpMode === 'company' ? 'on' : '') + '" data-bicmpm="company">شركة vs شركة</button>' +
      (STATE.cmpMode === 'company' ? '<select id="biCmpA" class="bi-sel">' + A.cos.map(function (c) { return '<option value="' + esc2(c.id) + '" ' + ((STATE.cmpCoA || A.cos[0].id) === c.id ? 'selected' : '') + '>' + esc2(c.name) + '</option>'; }).join('') + '</select><span>vs</span><select id="biCmpB" class="bi-sel">' + A.cos.map(function (c) { var def = A.cos[1] ? A.cos[1].id : A.cos[0].id; return '<option value="' + esc2(c.id) + '" ' + ((STATE.cmpCoB || def) === c.id ? 'selected' : '') + '>' + esc2(c.name) + '</option>'; }).join('') + '</select>' : '') +
      '</div></div><div class="bi-grid-2" style="margin-bottom:0;margin-top:8px"><div class="bi-ch" style="height:230px"><canvas id="biCmpModeCh"></canvas></div>' +
      '<div class="bi-tw"><table><thead><tr><th>المؤشر</th><th>' + esc2(A.cmp.titleA) + '</th><th>' + esc2(A.cmp.titleB) + '</th><th>الفرق</th></tr></thead><tbody>' +
      cmpRow('الإيرادات', ca.totalRev, cb.totalRev) + cmpRow('المحل', ca.shopRev, cb.shopRev) + cmpRow('ربح الدفع', ca.epProfit, cb.epProfit) + cmpRow('المصروفات', ca.expAmt, cb.expAmt) + cmpRow('صافي الربح', ca.netProfit, cb.netProfit) + cmpRow('الهامش %', ca.margin, cb.margin, true) +
      '</tbody></table></div></div></div>';

    h += '<div class="bi-card" style="margin-bottom:10px"><b>🧾 جدول المستحقات الموحّد (محل + مدينو دفع + أرصدة عملاء)</b>' +
      '<div class="bi-tw"><table><thead><tr><th>الاسم</th><th>الهاتف</th><th>النوع</th><th>المبلغ</th><th>إجراء</th></tr></thead><tbody>' +
      (A.uniDebts.length ? A.uniDebts.slice(0, 20).map(function (d, i) {
        var wa = waHref(d.phone, 'أهلاً ' + d.name + '، تذكير برصيد ' + money(d.bal) + ' لدى ' + (S.shop || 'المحل') + '.');
        return '<tr><td><b>' + esc2(dispName(d.name, i)) + '</b></td><td class="bi-num">' + esc2(dispPhone(d.phone)) + '</td><td>' + esc2(d.kind) + '</td><td class="bi-num" style="color:' + (d.dir === 'out' ? P.warn : P.bad) + '"><b>' + money(d.bal) + '</b></td><td>' + (d.phone && !STATE.maskPhones ? '<a class="bi-btn" href="' + wa + '" target="_blank" rel="noopener" style="text-decoration:none;padding:2px 7px">📲</a>' : '—') + '</td></tr>';
      }).join('') : '<tr><td colspan="5" class="bi-mut">🎉 لا توجد مستحقات مفتوحة.</td></tr>') + '</tbody></table></div></div>';

    h += '<div class="bi-card" style="border-right:4px solid var(--bi-acc)"><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px"><b>✅ خطة قرارات الأسبوع المقترحة تلقائياً</b><button class="bi-btn on" id="biSendPlanWa">📲 إرسال واتساب</button></div><ul style="margin:8px 0 0;padding-inline-start:20px;line-height:1.9;font-size:13px">' + A.actions.map(function (ac) { return '<li>' + esc2(ac) + '</li>'; }).join('') + '</ul></div>';
    return h;
  }

  /* ---------- Main Shell Builder (Compact Power BI Pro Header + Live Ticker) ---------- */
  function buildHtml() {
    var A = compute(); LAST = A;
    var P = activePalette(), cfg = getCfg(), logo = getLogo();
    var vars = '--bi-acc:' + P.pri + ';--bi-acc2:' + P.pri2 + ';--bi-soft:' + P.soft + ';--bi-bg:' + P.bg + ';--bi-card:' + P.card + ';--bi-card2:' + P.card2 + ';--bi-tx:' + P.tx + ';--bi-mut:' + P.mut + ';--bi-bd:' + P.bd + ';';
    var css = '<style id="biStyle">' +
      '@keyframes biPulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.45;transform:scale(.85)}}' +
      '@keyframes biFadeUp{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:translateY(0)}}' +
      '.bi-wrap{position:relative;color-scheme:' + (P.dk ? 'dark' : 'light') + ';background:radial-gradient(900px 260px at 85% -40px,' + hexToRgba(P.pri, P.dk ? 0.14 : 0.08) + ',transparent 70%),var(--bi-bg);color:var(--bi-tx);border-radius:20px;padding:12px;border:1px solid var(--bi-bd);max-width:100%;overflow-x:hidden}' +
      '.bi-num{font-variant-numeric:tabular-nums}.bi-anim{animation:biFadeUp .28s ease both}' +
      '.bi-hero{position:relative;overflow:hidden;background:linear-gradient(135deg,' + P.priSolid + ' 0%,' + P.pri2 + ' 100%);color:#fff;border-radius:16px;padding:12px 16px;margin-bottom:9px;box-shadow:0 12px 30px ' + hexToRgba(P.priSolid, 0.32) + ',inset 0 1px 0 rgba(255,255,255,.25)}' +
      '.bi-hero::after{content:"";position:absolute;top:-50%;inset-inline-start:-10%;width:45%;height:200%;background:linear-gradient(120deg,rgba(255,255,255,.14),transparent 65%);pointer-events:none;transform:rotate(12deg)}' +
      '.bi-ticker{display:flex;align-items:center;gap:14px;overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch;background:var(--bi-card);border:1px solid var(--bi-bd);border-radius:12px;padding:7px 14px;margin-bottom:9px;font-size:11.5px;white-space:nowrap;box-shadow:' + (P.dk ? 'inset 0 1px 0 rgba(255,255,255,.04)' : '0 1px 4px rgba(15,23,42,.03)') + '}' +
      '.bi-ticker::-webkit-scrollbar{display:none}' +
      '.bi-dot{width:8px;height:8px;border-radius:50%;background:#10b981;display:inline-block;flex:0 0 auto;box-shadow:0 0 0 3px rgba(16,185,129,.22);animation:biPulse 1.8s infinite}' +
      '.bi-card{background:' + (P.dk ? 'linear-gradient(180deg,#111d33 0%,#0d1729 100%)' : 'var(--bi-card)') + ';border:1px solid var(--bi-bd);border-radius:15px;padding:13px 14px;min-width:0;max-width:100%;box-shadow:' + (P.dk ? '0 6px 22px rgba(0,0,0,.32),inset 0 1px 0 rgba(255,255,255,.03)' : '0 3px 14px rgba(15,23,42,.05)') + '}' +
      '.bi-kpi{position:relative;background:' + (P.dk ? 'linear-gradient(155deg,#13223b 0%,#0e182a 100%)' : 'linear-gradient(155deg,#ffffff 0%,#f8fafc 100%)') + ';border:1px solid var(--bi-bd);border-radius:15px;padding:12px 13px;min-width:0;overflow:hidden;transition:transform .16s ease,border-color .16s ease,box-shadow .16s ease}' +
      '.bi-kpi::before{content:"";position:absolute;top:0;inset-inline:0;height:3px;background:var(--kc,var(--bi-acc))}' +
      '.bi-kpi-glow{position:absolute;top:-28px;inset-inline-start:-24px;width:96px;height:96px;border-radius:50%;background:radial-gradient(circle,var(--kc-soft,rgba(37,99,235,.15)),transparent 70%);pointer-events:none}' +
      '.bi-kpi:hover{transform:translateY(-2px);border-color:var(--kc,var(--bi-acc));box-shadow:0 10px 26px rgba(0,0,0,' + (P.dk ? '.42' : '.10') + ')}' +
      '.bi-kpi-ico{width:28px;height:28px;border-radius:9px;display:inline-flex;align-items:center;justify-content:center;font-size:14px;flex:0 0 auto}' +
      '.bi-grid-kpi{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-bottom:10px}' +
      '.bi-grid-2{display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:10px;margin-bottom:10px}' +
      '.bi-eq-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-bottom:10px}' +
      '.bi-mut{color:var(--bi-mut)}.bi-bar-bg{height:8px;background:var(--bi-bd);border-radius:999px;overflow:hidden}' +
      '.bi-btn{border:1px solid var(--bi-bd);background:var(--bi-card2);color:var(--bi-tx);border-radius:9px;padding:5px 11px;font-size:11.5px;font-weight:600;cursor:pointer;font-family:inherit;white-space:nowrap;transition:all .14s}' +
      '.bi-btn:hover{border-color:var(--bi-acc);transform:translateY(-1px)}.bi-btn.on{background:var(--bi-acc);color:' + (P.dk ? '#06141a' : '#fff') + ';border-color:var(--bi-acc);box-shadow:0 4px 12px ' + hexToRgba(P.pri, 0.30) + '}' +
      '.bi-btn-w{position:relative;z-index:1;border:1px solid rgba(255,255,255,.32);background:rgba(255,255,255,.14);color:#fff;border-radius:9px;padding:5px 10px;font-size:11.5px;font-weight:700;cursor:pointer;font-family:inherit;white-space:nowrap;transition:all .14s;backdrop-filter:blur(4px)}' +
      '.bi-btn-w:hover{background:rgba(255,255,255,.26)}.bi-btn-w.on{background:#fff;color:' + P.priSolid + ';box-shadow:0 4px 12px rgba(0,0,0,.18)}' +
      '.bi-wrap .bi-sel,.bi-wrap .bi-inp{width:auto!important;max-width:162px;min-width:0;flex:0 1 auto;margin:0;border:1px solid var(--bi-bd);background:var(--bi-card2);color:var(--bi-tx);border-radius:9px;padding:5px 8px;font-size:11.5px;font-family:inherit;color-scheme:' + (P.dk ? 'dark' : 'light') + '}' +
      '.bi-wrap #biMgrNote{width:100%!important;max-width:100%!important}.bi-wrap #biCustomColor{width:24px!important;height:20px!important;flex:0 0 auto;margin:0}.bi-wrap input[type="range"]{width:auto!important;margin:0}' +
      '.bi-chip{display:inline-flex;align-items:center;gap:5px;padding:3px 10px;border-radius:999px;background:var(--bi-soft);color:var(--bi-acc);font-size:11px;font-weight:700;cursor:pointer;border:1px solid ' + hexToRgba(P.pri, 0.35) + '}' +
      '.bi-ch{position:relative;height:240px;width:100%;max-width:100%;min-width:0;margin-top:8px}' +
      '.bi-tw{overflow-x:auto;margin-top:8px;border-radius:10px;border:1px solid var(--bi-bd)}.bi-tw table{width:100%;border-collapse:collapse;font-size:12px}' +
      '.bi-tw th{position:sticky;top:0;background:var(--bi-card2);color:var(--bi-mut);font-weight:700;text-align:right;padding:8px 9px;border-bottom:1px solid var(--bi-bd);white-space:nowrap}' +
      '.bi-tw td{padding:7px 9px;border-bottom:1px solid var(--bi-bd);color:var(--bi-tx);white-space:nowrap;transition:background .12s}.bi-tw tbody tr:hover td{background:var(--bi-soft)}.bi-tw tbody tr:last-child td{border-bottom:0}' +
      '.bi-swatch{position:relative;z-index:1;width:19px;height:19px;border-radius:50%;cursor:pointer;border:2px solid transparent;display:inline-block;flex:0 0 auto;transition:transform .14s}.bi-swatch.on{border-color:#fff;box-shadow:0 0 0 2px rgba(255,255,255,.45);transform:scale(1.15)}' +
      '@media (max-width:680px){.bi-wrap{padding:8px}.bi-grid-kpi{grid-template-columns:repeat(2,minmax(0,1fr))}.bi-eq-grid{grid-template-columns:1fr}.bi-wrap .bi-sel,.bi-wrap .bi-inp{max-width:140px}.bi-ch{height:212px}}' +
      '</style>';

    var h = css + '<div id="biRoot" class="bi-wrap" style="' + vars + '">';
    // COMPACT UNIFIED HERO (Title + Logo + 3 Page Tabs + Actions!)
    h += '<div class="bi-hero">' +
      '<div style="position:relative;z-index:1;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">' +
      '<div style="display:flex;align-items:center;gap:10px">' +
      (logo ? '<img src="' + logo + '" alt="logo" style="width:38px;height:38px;border-radius:10px;object-fit:cover;border:1.5px solid rgba(255,255,255,.45);box-shadow:0 4px 12px rgba(0,0,0,.2)">' : '') +
      '<div><div style="font-size:18px;font-weight:900;line-height:1.2;letter-spacing:-0.01em">📈 ' + esc2(S.shop || 'Magd ERP') + ' — بوابة المدير BI</div>' +
      '<div style="font-size:10.5px;opacity:.92;margin-top:1px">' + esc2(A.R.label) + ' · v3.8.0 · ' + esc2(nowStr()) + '</div></div></div>' +
      '<div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center">' +
      [['exec', '🏢 التنفيذية'], ['epay360', '💳 الدفع 360°' + (A.silentVips.length ? ' (' + A.silentVips.length + ')' : '')], ['compare', '⚖️ المقارنة']].map(function (pg) {
        return '<button class="bi-btn-w ' + (STATE.page === pg[0] ? 'on' : '') + '" data-bipage="' + pg[0] + '">' + pg[1] + '</button>';
      }).join('') +
      '<button class="bi-btn-w" id="biThemeBtn">' + (P.dk ? '☀️' : '🌙') + '</button>' +
      '<button class="bi-btn-w" id="biViewsBtn" title="العروض المحفوظة">💾</button>' +
      '<button class="bi-btn-w" id="biTvBtn" title="وضع TV">📺</button>' +
      '<button class="bi-btn-w on" id="biExportBtn">📤 تصدير</button></div></div>' +
      '<div style="position:relative;z-index:1;display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-top:9px;padding-top:7px;border-top:1px solid rgba(255,255,255,.20)">' +
      '<span style="font-size:10.5px;opacity:.9">🎨</span>' +
      Object.keys(PALETTES).map(function (k) { return '<span class="bi-swatch ' + (P.key === k ? 'on' : '') + '" data-biacc="' + k + '" title="' + PALETTES[k].label + '" style="background:' + PALETTES[k].pri + '"></span>'; }).join('') +
      '<input id="biCustomColor" type="color" value="' + safeHex(PALETTES[P.key] ? PALETTES[P.key].pri : P.key) + '">' +
      '<span style="font-size:10.5px;opacity:.88;margin-inline-start:auto">اضغط على أي عمود للفلترة أو 🔬 لبطاقة أشعة X للعميل</span></div></div>';

    // Live Pulse Ticker with pulsing dot
    var bToday = A.epRecords.biggestTodayOp;
    h += '<div id="biTicker" class="bi-ticker bi-num">' +
      '<span style="display:inline-flex;align-items:center;gap:6px"><span class="bi-dot"></span><b>نبض اليوم:</b> تعادل <b style="color:' + (A.breakEven.pct >= 100 ? P.ok : P.warn) + '">' + pct(A.breakEven.pct) + '</b></span>' +
      '<span>💰 ربح اليوم: <b style="color:' + P.ok + '">' + money(A.breakEven.todayGross) + '</b></span>' +
      '<span>⚖️ سحب/إيداع: <b>' + pct(A.equilibrium.wdPct) + ' / ' + pct(A.equilibrium.depPct) + '</b></span>' +
      (bToday ? '<span>🔥 أكبر دفع اليوم: <b>' + money(bToday.amt) + '</b> (' + esc2(bToday.prov) + ')</span>' : '') +
      '<span>🔕 VIP متوقفون: <b style="color:' + (A.silentVips.length ? P.bad : P.ok) + '">' + ar(A.silentVips.length) + '</b></span>' +
      '<span>🔁 تحويلات معلّقة: <b>' + ar(A.openOpt3.length + A.openOpt4.length) + '</b></span></div>';

    // Saved Views Panel
    if (STATE.showViews) {
      h += '<div class="bi-card" style="margin-bottom:8px;border-right:4px solid var(--bi-acc)">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:6px"><b>💾 العروض المحفوظة</b>' +
        '<div style="display:flex;gap:6px"><input id="biViewName" class="bi-inp" placeholder="اسم العرض"><button class="bi-btn on" id="biSaveView">حفظ</button></div></div>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
        (cfg.views.length ? cfg.views.map(function (v, idx) { return '<span class="bi-chip" data-biloadv="' + idx + '">📌 ' + esc2(v.name) + ' <b data-bidelv="' + idx + '" style="color:var(--bi-tx)">✕</b></span>'; }).join('') : '<span class="bi-mut" style="font-size:11px">لا توجد عروض محفوظة بعد.</span>') + '</div></div>';
    }

    // Export Panel (Manager Note + Logo Upload + Privacy Mask + Wide/Portrait PNG + 3-tab HTML + PDF + WA!)
    if (STATE.showExport) {
      h += '<div class="bi-card" style="margin-bottom:8px;border:2px solid var(--bi-acc)">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><b>📤 حفظ وإرسال الداش بورد للمدير</b><button class="bi-btn" id="biExportClose">✕ إغلاق</button></div>' +
        '<div style="display:grid;gap:8px;margin-bottom:8px">' +
        '<div><label style="font-size:11.5px;font-weight:600;display:block;margin-bottom:3px">📝 ملاحظة المدير (تظهر في كل التقارير):</label><input id="biMgrNote" class="bi-inp" type="text" placeholder="مثال: تقرير الأسبوع — تعزيز سيولة فودافون كاش" value="' + esc2(cfg.managerNote || '') + '"></div>' +
        '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:11.5px"><b>🖼️ لوجو المحل:</b>' +
        '<input id="biLogoInp" type="file" accept="image/png,image/jpeg,image/webp" style="width:auto!important;font-size:11px">' +
        (logo ? '<img src="' + logo + '" style="width:28px;height:28px;border-radius:6px;object-fit:cover"><button type="button" class="bi-btn" id="biLogoDel">حذف اللوجو</button>' : '<span class="bi-mut">يظهر في الهيدر وPNG وPDF</span>') + '</div></div>' +
        '<div style="display:flex;gap:14px;flex-wrap:wrap;padding:6px 10px;border-radius:10px;background:var(--bi-card2);border:1px solid var(--bi-bd);margin-bottom:9px;font-size:11.5px">' +
        '<b>🔒 الخصوصية:</b>' +
        '<label style="cursor:pointer"><input type="checkbox" id="biMaskPhones" ' + (STATE.maskPhones ? 'checked' : '') + '> إخفاء الهواتف</label>' +
        '<label style="cursor:pointer"><input type="checkbox" id="biMaskCost" ' + (STATE.maskCost ? 'checked' : '') + '> إخفاء التكاليف</label>' +
        '<label style="cursor:pointer"><input type="checkbox" id="biMaskNames" ' + (STATE.maskNames ? 'checked' : '') + '> إخفاء الأسماء</label></div>' +
        '<div style="display:flex;gap:7px;flex-wrap:wrap">' +
        '<button class="bi-btn on" id="biDoHtml">🌐 HTML تفاعلي (3 تبويبات)</button>' +
        '<button class="bi-btn on" id="biDoPngMob" style="background:#059669;border-color:#059669;color:#fff">📱 بوستر طولي لواتساب (1080×1920)</button>' +
        '<button class="bi-btn" id="biDoPng">🖼️ بوستر عريض (1440×1220)</button>' +
        '<button class="bi-btn" id="biDoPdf">🖨️ PDF أفقية</button>' +
        '<button class="bi-btn" id="biDoWa">📲 واتساب</button></div></div>';
    }

    // Compact Global Slicers Bar
    h += '<div class="bi-card" style="margin-bottom:9px;padding:8px 10px">' +
      ((typeof window !== 'undefined' && window.mdxTime) ? window.mdxTime.barHtml('bi', { compact: true }) : '') +
      '<div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center">' +
      ((typeof window !== 'undefined' && window.mdxTime) ? '' :
        [[1, 'اليوم'], [7, '7ي'], [30, '30ي'], [90, '90ي'], [365, '12ش'], [0, 'الكل']].map(function (r) { return '<button class="bi-btn ' + (STATE.range === r[0] ? 'on' : '') + '" data-bir="' + r[0] + '">' + r[1] + '</button>'; }).join('') +
        '<input id="biFrom" type="date" class="bi-inp" value="' + esc2(STATE.dFrom) + '"><input id="biTo" type="date" class="bi-inp" value="' + esc2(STATE.dTo) + '">') +
      '<select id="biCo" class="bi-sel"><option value="__all">🏢 كل الشركات (' + A.cos.length + ')</option>' + A.cos.map(function (c) { return '<option value="' + esc2(c.id) + '" ' + (STATE.co === c.id ? 'selected' : '') + '>' + esc2(c.name) + '</option>'; }).join('') + '</select>' +
      (A.brOpts.length > 1 ? '<select id="biBr" class="bi-sel"><option value="">كل الفروع</option>' + A.brOpts.map(function (b) { return '<option value="' + esc2(b.id) + '" ' + (STATE.br === b.id ? 'selected' : '') + '>' + esc2(b.name) + '</option>'; }).join('') + '</select>' : '') +
      '<select id="biAct" class="bi-sel"><option value="all" ' + (STATE.act === 'all' ? 'selected' : '') + '>الكل</option><option value="shop" ' + (STATE.act === 'shop' ? 'selected' : '') + '>🛍️ المحل</option><option value="epay" ' + (STATE.act === 'epay' ? 'selected' : '') + '>💳 الدفع</option></select>' +
      (A.cashierOpts.length ? '<select id="biCashier" class="bi-sel"><option value="">كل الكاشير</option>' + A.cashierOpts.map(function (u) { return '<option value="' + esc2(u) + '" ' + (STATE.cashier === u ? 'selected' : '') + '>' + esc2(u) + '</option>'; }).join('') + '</select>' : '') +
      '<button class="bi-btn" id="biReset">🔄</button></div>';

    if (hasAnyXf()) {
      h += '<div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center;margin-top:6px;padding-top:6px;border-top:1px dashed var(--bi-bd);font-size:11px"><span class="bi-mut">فلتر نشط:</span>';
      if (STATE.xf.co) h += '<span class="bi-chip" data-bixf="co">🏢 ' + esc2(companyName(STATE.xf.co)) + ' ✕</span>';
      if (STATE.xf.cat) h += '<span class="bi-chip" data-bixf="cat">📦 ' + esc2(STATE.xf.cat) + ' ✕</span>';
      if (STATE.xf.prov) h += '<span class="bi-chip" data-bixf="prov">💳 ' + esc2(STATE.xf.prov) + ' ✕</span>';
      if (STATE.xf.epType) h += '<span class="bi-chip" data-bixf="epType">🧩 ' + esc2(tLabel(STATE.xf.epType)) + ' ✕</span>';
      if (STATE.xf.epCust) h += '<span class="bi-chip" data-bixf="epCust">👤 عميل محدّد ✕</span>';
      if (STATE.xf.cashier) h += '<span class="bi-chip" data-bixf="cashier">👤 ' + esc2(STATE.xf.cashier) + ' ✕</span>';
      if (STATE.xf.bucket) h += '<span class="bi-chip" data-bixf="bucket">📅 ' + esc2(STATE.xf.bucket) + ' ✕</span>';
      h += '</div>';
    }
    h += '</div>';

    if (STATE.page === 'exec') h += renderExecPage(A, P);
    else if (STATE.page === 'epay360') h += renderEpay360Page(A, P);
    else h += renderComparePage(A, P);
    return h + '</div>';
  }

  /* ---------- Chart.js Inline DataLabels Plugin + Gradient Helper ---------- */
  function dataLabelsPlugin(col, bgCol) {
    return {
      id: 'biDataLabels',
      afterDatasetsDraw: function (chart) {
        if (!chart || chart.config.type === 'doughnut' || chart.config.type === 'pie') return;
        var ctx = chart.ctx, isHor = chart.options && chart.options.indexAxis === 'y';
        ctx.save(); ctx.font = 'bold 10px system-ui,Tahoma,Arial'; ctx.fillStyle = col;
        ctx.strokeStyle = bgCol || 'rgba(15,23,42,0.75)'; ctx.lineWidth = 3; ctx.lineJoin = 'round';
        var ds = chart.data.datasets[0]; if (!ds || !ds.data || ds.data.length > 14) { ctx.restore(); return; }
        var meta = chart.getDatasetMeta(0);
        if (!meta || !meta.data) { ctx.restore(); return; }
        meta.data.forEach(function (el, i) {
          var raw = ds.data[i]; if (raw == null || Array.isArray(raw)) return;
          var txt = moneyShort(raw);
          if (isHor) {
            var tx = Math.min(chart.width - 28, el.x + 5);
            ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.strokeText(txt, tx, el.y); ctx.fillText(txt, tx, el.y);
          } else {
            var ty = Math.max(12, el.y - 5);
            ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.strokeText(txt, el.x, ty); ctx.fillText(txt, el.x, ty);
          }
        });
        ctx.restore();
      }
    };
  }
  function makeGrad(ctx, h, color, a1, a2) {
    try { var gr = ctx.createLinearGradient(0, 0, 0, h || 240); gr.addColorStop(0, hexToRgba(color, a1)); gr.addColorStop(1, hexToRgba(color, a2)); return gr; } catch (e) { return hexToRgba(color, a1); }
  }

  /* ---------- Charts Mounting ---------- */
  function destroyCharts() { Object.keys(CHARTS).forEach(function (k) { try { if (CHARTS[k] && CHARTS[k].destroy) CHARTS[k].destroy(); } catch (e) {} }); CHARTS = {}; }
  function mountCharts(A) {
    destroyCharts(); if (typeof Chart === 'undefined') return;
    var P = activePalette(), leg = { labels: { color: P.tx, font: { size: 11 }, boxWidth: 11 } };
    var scale = function (t) { return { ticks: { color: P.mut, font: { size: 10.5 } }, grid: { color: P.grid }, title: t ? { display: true, text: t, color: P.mut, font: { size: 10 } } : { display: false } }; };
    var ttBase = { backgroundColor: P.dk ? '#0f172a' : '#ffffff', titleColor: P.tx, bodyColor: P.tx, borderColor: P.bd, borderWidth: 1, cornerRadius: 10, padding: 10, boxPadding: 5, rtl: true, textDirection: 'rtl' };
    var dl = dataLabelsPlugin(P.tx, P.dk ? '#0e192c' : '#ffffff');
    function mk(k, id, cfg) {
      var el = g(id); if (!el) return;
      cfg.options = cfg.options || {};
      cfg.options.plugins = cfg.options.plugins || {};
      cfg.options.plugins.tooltip = Object.assign({}, ttBase, cfg.options.plugins.tooltip || {});
      cfg.plugins = (cfg.plugins || []).concat([dl]);
      try { CHARTS[k] = new Chart(el.getContext('2d'), cfg); } catch (e) {}
    }

    if (STATE.page === 'exec') {
      var tLabels = A.series.map(function (s) { return s.label; }), tRev = A.series.map(function (s) { return r2(s.rev); }), tNet = A.series.map(function (s) { return r2(s.net); });
      if (A.forecast.daysLeft > 0) { tLabels = tLabels.concat(['متوقع']); tRev = tRev.concat([r2(A.forecast.dailyAvgRev)]); tNet = tNet.concat([null]); }
      var trEl = g('biTrendCh'), trFill = trEl ? makeGrad(trEl.getContext('2d'), 235, P.ok, 0.30, 0.0) : hexToRgba(P.ok, 0.14);
      mk('trend', 'biTrendCh', {
        type: 'bar',
        data: { labels: tLabels, datasets: [
          { type: 'bar', label: 'الإيرادات', data: tRev, backgroundColor: tLabels.map(function (l) { return l === 'متوقع' ? hexToRgba(P.warn, 0.48) : hexToRgba(P.pri, 0.40); }), borderColor: tLabels.map(function (l) { return l === 'متوقع' ? P.warn : P.pri; }), borderWidth: 1, borderRadius: 7 },
          { type: 'line', label: 'صافي الربح', data: tNet, borderColor: P.ok, backgroundColor: trFill, fill: true, borderWidth: 2.5, tension: 0.34, pointRadius: 3 }
        ] },
        options: { responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, onClick: function (_e, els) { if (!els || !els.length) return; var lbl = tLabels[els[0].index]; if (lbl === 'متوقع') return; STATE.xf.bucket = (STATE.xf.bucket === lbl) ? '' : lbl; renderBi(); }, plugins: { legend: leg }, scales: { x: scale(), y: scale('ج') } }
      });
      var sRev = A.cur.shopRev, sCost = -A.cur.shopCost, sEp = A.cur.epProfit, sExp = -A.cur.expAmt, sSh = A.cur.shortage;
      var wf = [{ l: 'مبيعات', v: sRev, c: P.pri, b: 0, e: sRev }, { l: 'تكلفة', v: sCost, c: P.bad, b: sRev, e: sRev + sCost }, { l: 'دفع', v: sEp, c: '#0284c7', b: sRev + sCost, e: sRev + sCost + sEp }, { l: 'مصروف', v: sExp, c: P.warn, b: sRev + sCost + sEp, e: sRev + sCost + sEp + sExp }, { l: 'عجز', v: sSh, c: '#dc2626', b: sRev + sCost + sEp + sExp, e: sRev + sCost + sEp + sExp + sSh }, { l: 'الصافي', v: A.cur.netProfit, c: A.cur.netProfit >= 0 ? P.ok : P.bad, b: 0, e: A.cur.netProfit }];
      mk('wf', 'biWaterfallCh', { type: 'bar', data: { labels: wf.map(function (w) { return w.l; }), datasets: [{ data: wf.map(function (w) { return [r2(Math.min(w.b, w.e)), r2(Math.max(w.b, w.e))]; }), backgroundColor: wf.map(function (w) { return w.c; }), borderRadius: 7 }] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: function (c) { return money(wf[c.dataIndex].v); } } } }, scales: { x: scale(), y: scale('ج') } } });
      mk('comp', 'biCompCh', { type: 'bar', data: { labels: A.compRows.map(function (c) { return c.name; }), datasets: [{ label: 'الإيرادات', data: A.compRows.map(function (c) { return c.rev; }), backgroundColor: hexToRgba(P.pri, 0.78), borderRadius: 7 }, { label: 'صافي الربح', data: A.compRows.map(function (c) { return c.net; }), backgroundColor: A.compRows.map(function (c) { return c.net >= 0 ? P.ok : P.bad; }), borderRadius: 7 }] }, options: { responsive: true, maintainAspectRatio: false, onClick: function (_e, els) { if (!els || !els.length) return; var id = A.compRows[els[0].index].id; STATE.xf.co = (STATE.xf.co === id) ? '' : id; renderBi(); }, plugins: { legend: leg }, scales: { x: scale(), y: scale('ج') } } });
      if (A.catRows.length) mk('cat', 'biCatCh', { type: 'bar', data: { labels: A.catRows.map(function (c) { return c.name; }), datasets: [{ data: A.catRows.map(function (c) { return r2(c.profit); }), backgroundColor: A.catRows.map(function (_, i) { return P.series[i % P.series.length]; }), borderRadius: 7 }] }, options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, onClick: function (_e, els) { if (!els || !els.length) return; var nm = A.catRows[els[0].index].name; STATE.xf.cat = (STATE.xf.cat === nm) ? '' : nm; renderBi(); }, plugins: { legend: { display: false } }, scales: { x: scale('ج'), y: scale() } } });
      if (A.provRows.length) {
        var isD = STATE.provMode === 'doughnut';
        mk('prov', 'biProvCh', { type: isD ? 'doughnut' : 'bar', data: { labels: A.provRows.map(function (p) { return p.name; }), datasets: [{ data: A.provRows.map(function (p) { return r2(isD ? p.amt : p.profit); }), backgroundColor: A.provRows.map(function (_, i) { return P.series[i % P.series.length]; }), borderRadius: isD ? 0 : 7 }] }, options: { responsive: true, maintainAspectRatio: false, cutout: isD ? '58%' : undefined, onClick: function (_e, els) { if (!els || !els.length) return; var nm = A.provRows[els[0].index].name; STATE.xf.prov = (STATE.xf.prov === nm) ? '' : nm; renderBi(); }, plugins: { legend: isD ? { position: 'bottom', labels: { color: P.tx, font: { size: 11 } } } : { display: false } }, scales: isD ? undefined : { x: scale(), y: scale('ج') } } });
      }
      if (A.cashierRows.length) mk('cashier', 'biCashierCh', { type: 'bar', data: { labels: A.cashierRows.map(function (c) { return c.name; }), datasets: [{ data: A.cashierRows.map(function (c) { return r2(c.rev); }), backgroundColor: A.cashierRows.map(function (_, i) { return P.series[(i + 1) % P.series.length]; }), borderRadius: 7 }] }, options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, onClick: function (_e, els) { if (!els || !els.length) return; var nm = A.cashierRows[els[0].index].name; STATE.xf.cashier = (STATE.xf.cashier === nm) ? '' : nm; renderBi(); }, plugins: { legend: { display: false } }, scales: { x: scale('ج'), y: scale() } } });
    } else if (STATE.page === 'epay360') {
      var topE = A.epTopCusts.slice(0, 8);
      if (topE.length) mk('epTop', 'biEpTopCh', { type: 'bar', data: { labels: topE.map(function (u, i) { return dispName(u.name, i).slice(0, 12); }), datasets: [{ label: 'صافي الربح (ج)', data: topE.map(function (u) { return r2(u.epProfit); }), backgroundColor: topE.map(function (u) { return u.epProfit >= 0 ? P.ok : P.bad; }), borderRadius: 7 }] }, options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, onClick: function (_e, els) { if (!els || !els.length) return; openCustomerXray(topE[els[0].index].key); }, plugins: { legend: { display: false } }, scales: { x: scale('ج'), y: scale() } } });
      if (A.epTypeRows.length) mk('epType', 'biEpTypeCh', { type: 'doughnut', data: { labels: A.epTypeRows.map(function (t) { return t.name; }), datasets: [{ data: A.epTypeRows.map(function (t) { return Math.max(0, r2(t.amt)); }), backgroundColor: A.epTypeRows.map(function (_, i) { return P.series[i % P.series.length]; }), borderWidth: 1, borderColor: P.dk ? '#111b2e' : '#fff' }] }, options: { responsive: true, maintainAspectRatio: false, cutout: '58%', onClick: function (_e, els) { if (!els || !els.length) return; var t = A.epTypeRows[els[0].index].type; STATE.xf.epType = (STATE.xf.epType === t) ? '' : t; renderBi(); }, plugins: { legend: { position: 'bottom', labels: { color: P.tx, font: { size: 11 } } } } } });
      mk('roce', 'biRoceCh', { type: 'bar', data: { labels: ['المحل (المخزون)', 'الدفع (المحافظ)'], datasets: [{ label: 'رأس المال (ج)', data: [A.roce.shopCap, A.roce.epCap], backgroundColor: hexToRgba(P.pri, 0.55), borderRadius: 7 }, { label: 'عائد ROCE سنوي %', data: [A.roce.shopRoce, A.roce.epRoce], backgroundColor: P.ok, borderRadius: 7, yAxisID: 'y2' }] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: leg }, scales: { x: scale(), y: scale('رأس المال'), y2: { position: 'right', ticks: { color: P.ok, font: { size: 10 } }, grid: { drawOnChartArea: false }, title: { display: true, text: 'ROCE %', color: P.ok, font: { size: 10 } } } } } });
    } else if (STATE.page === 'compare') {
      mk('cmpMode', 'biCmpModeCh', { type: 'bar', data: { labels: ['الإيرادات', 'المحل', 'ربح الدفع', 'المصروفات', 'صافي الربح'], datasets: [{ label: A.cmp.titleA, data: [A.cmp.a.totalRev, A.cmp.a.shopRev, A.cmp.a.epProfit, A.cmp.a.expAmt, A.cmp.a.netProfit], backgroundColor: P.pri, borderRadius: 7 }, { label: A.cmp.titleB, data: [A.cmp.b.totalRev, A.cmp.b.shopRev, A.cmp.b.epProfit, A.cmp.b.expAmt, A.cmp.b.netProfit], backgroundColor: '#94a3b8', borderRadius: 7 }] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: leg }, scales: { x: scale(), y: scale('ج') } } });
    }
  }
  function renderBi() { try { if (typeof render === 'function') render(); } catch (e) {} }

  /* ---------- Snapshot Payload (ZERO Secrets!) ---------- */
  function buildSnapshotPayload(A) {
    var P = activePalette(), note = String(getCfg().managerNote || '').trim();
    return {
      title: 'تقرير بوابة المدير — ' + (S.shop || 'Magd ERP'), version: 'v3.8.0', generatedAt: nowStr(), rangeLabel: A.R.label, managerNote: note,
      dark: P.dk, accent: P.pri, accent2: P.pri2, privacy: { phones: STATE.maskPhones, cost: STATE.maskCost, names: STATE.maskNames },
      story: A.story, breakEven: A.breakEven, forecast: A.forecast, equilibrium: A.equilibrium,
      kpis: { totalRev: A.cur.totalRev, shopRev: A.cur.shopRev, epFee: A.cur.epFee, epProfit: A.cur.epProfit, netProfit: A.cur.netProfit, margin: A.cur.margin, expAmt: STATE.maskCost ? null : A.cur.expAmt, totalCash: A.totalCash, totalAr: A.totalAr, totalAp: A.totalAp, totalOps: A.cur.totalOps },
      compRows: A.compRows.map(function (c) { return { id: c.id, name: c.name, rev: c.rev, net: c.net, margin: c.margin }; }),
      catRows: A.catRows.map(function (c) { return { name: c.name, profit: STATE.maskCost ? null : r2(c.profit), rev: r2(c.rev) }; }),
      provRows: A.provRows.map(function (p) { return { name: p.name, amt: r2(p.amt), profit: r2(p.profit) }; }),
      epTypeRows: A.epTypeRows.map(function (t) { return { name: t.name, amt: r2(t.amt), profit: r2(t.profit) }; }),
      epTopCusts: A.epTopCusts.slice(0, 12).map(function (u, i) { return { name: dispName(u.name, i), phone: dispPhone(u.phone), rfm: rfmMeta(u.rfm).label, epVol: r2(u.epVol), epProfit: r2(u.epProfit), wd: r2(u.byType.wd.a), dep: r2(u.byType.dep.a) }; }),
      silentVips: A.silentVips.map(function (u, i) { return { name: dispName(u.name, i), phone: dispPhone(u.phone), days: u.daysSinceEp, prof: r2(u.allEpProf) }; }),
      segCounts: A.segCounts, rfmCounts: A.rfmCounts, openOpt3Count: A.openOpt3.length, openOpt4Count: A.openOpt4.length,
      debts: A.uniDebts.slice(0, 20).map(function (d, i) { return { name: dispName(d.name, i), phone: dispPhone(d.phone), bal: r2(d.bal), kind: d.kind }; }),
      alerts: A.alerts, actions: A.actions
    };
  }

  /* ---------- PNG Exports (Wide 1440×1220 & Mobile Portrait 1080×1920!) ---------- */
  function drawLogoOnCanvas(ctx, x, y, size, cb) {
    var lg = getLogo(); if (!lg) return cb(false);
    var im = new Image(); im.onload = function () { try { ctx.drawImage(im, x, y, size, size); } catch (e) {} cb(true); }; im.onerror = function () { cb(false); }; im.src = lg;
  }
  function exportPng(portrait) {
    var A = LAST || compute(), P = activePalette(), note = String(getCfg().managerNote || '').trim(), eq = A.equilibrium, rec = A.epRecords;
    var W = portrait ? 1080 : 1440, H = portrait ? 1920 : 1220, pad = portrait ? 44 : 36;
    var c = document.createElement('canvas'); c.width = W; c.height = H; var ctx = c.getContext('2d'); if (!ctx) return;
    function rr(x, y, w, h, r, fill, st) {
      ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
      if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (st) { ctx.strokeStyle = st; ctx.lineWidth = 1.5; ctx.stroke(); }
    }
    function finish() {
      try { c.toBlob(function (b) { if (b && window.MDX && window.MDX.downloadBlob) window.MDX.downloadBlob(b, 'magd-bi-' + (portrait ? 'mobile-' : 'wide-') + new Date().toISOString().slice(0, 10) + '.png'); try { toast('تم حفظ صورة PNG ✅'); } catch (e) {} }, 'image/png'); } catch (e) {}
    }
    ctx.fillStyle = P.bg; ctx.fillRect(0, 0, W, H); ctx.direction = 'rtl'; ctx.textAlign = 'right';
    var gr = ctx.createLinearGradient(0, 0, W, 140); gr.addColorStop(0, P.priSolid); gr.addColorStop(1, P.pri2);
    rr(pad, 28, W - pad * 2, portrait ? 150 : 108, 22, gr);
    drawLogoOnCanvas(ctx, W - pad - (portrait ? 112 : 96), portrait ? 54 : 44, portrait ? 84 : 72, function (hasLogo) {
      var txR = W - pad - (hasLogo ? (portrait ? 132 : 114) : 28);
      ctx.fillStyle = '#fff'; ctx.font = 'bold ' + (portrait ? 40 : 32) + 'px system-ui,Tahoma,Arial';
      ctx.fillText('📈 ' + (S.shop || 'Magd ERP') + ' — BI', txR, portrait ? 96 : 74);
      ctx.font = (portrait ? 22 : 17) + 'px system-ui,Tahoma,Arial'; ctx.fillStyle = 'rgba(255,255,255,.9)';
      ctx.fillText(A.R.label + ' · ' + nowStr(), txR, portrait ? 138 : 108);

      var y = portrait ? 204 : 152;
      if (note) { rr(pad, y, W - pad * 2, portrait ? 76 : 52, 14, hexToRgba(P.pri, 0.14), P.pri); ctx.fillStyle = P.tx; ctx.font = 'bold ' + (portrait ? 22 : 16) + 'px system-ui,Tahoma,Arial'; ctx.fillText('📝 ' + note.slice(0, portrait ? 58 : 110), W - pad - 24, y + (portrait ? 46 : 32)); y += (portrait ? 96 : 66); }
      var cols = portrait ? 2 : 4, kpis = [['إجمالي الإيرادات', money(A.cur.totalRev), P.pri], ['صافي الربح', money(A.cur.netProfit), A.cur.netProfit >= 0 ? P.ok : P.bad], ['ربح الدفع', money(A.cur.epProfit), '#0284c7'], ['السيولة المتاحة', money(A.totalCash), '#8b5cf6']];
      var kw = (W - pad * 2 - (cols - 1) * 18) / cols, kh = portrait ? 148 : 104;
      kpis.forEach(function (k, i) {
        var r = Math.floor(i / cols), co = i % cols, x = W - pad - (co + 1) * kw - co * 18, yy = y + r * (kh + 16);
        rr(x, yy, kw, kh, 16, P.card, P.bd); ctx.fillStyle = k[2]; ctx.fillRect(x, yy, kw, 6);
        ctx.fillStyle = P.mut; ctx.font = 'bold ' + (portrait ? 21 : 15) + 'px system-ui,Tahoma,Arial'; ctx.fillText(k[0], x + kw - 22, yy + (portrait ? 48 : 34));
        ctx.fillStyle = P.tx; ctx.font = 'bold ' + (portrait ? 38 : 27) + 'px system-ui,Tahoma,Arial'; ctx.fillText(k[1], x + kw - 22, yy + (portrait ? 108 : 76));
      });
      y += Math.ceil(kpis.length / cols) * (kh + 16) + 12;

      // Equilibrium Bar
      rr(pad, y, W - pad * 2, portrait ? 140 : 96, 16, P.card, P.bd);
      ctx.fillStyle = P.tx; ctx.font = 'bold ' + (portrait ? 24 : 18) + 'px system-ui,Tahoma,Arial'; ctx.fillText('⚖️ ميزان السحب × الإيداع (صافي الدرج: ' + money(eq.drawerNet) + ')', W - pad - 24, y + (portrait ? 44 : 32));
      ctx.font = 'bold ' + (portrait ? 20 : 15) + 'px system-ui,Tahoma,Arial'; ctx.fillStyle = '#ef4444'; ctx.fillText('⬇️ سحب: ' + money(eq.wdTotal) + ' (' + pct(eq.wdPct) + ')', W - pad - 24, y + (portrait ? 84 : 62));
      ctx.textAlign = 'left'; ctx.fillStyle = '#10b981'; ctx.fillText('⬆️ إيداع: ' + money(eq.depTotal) + ' (' + pct(eq.depPct) + ')', pad + 24, y + (portrait ? 84 : 62)); ctx.textAlign = 'right';
      ctx.fillStyle = '#ef4444'; ctx.fillRect(pad + 24, y + (portrait ? 100 : 72), (W - pad * 2 - 48) * (eq.wdPct / 100), portrait ? 20 : 12);
      ctx.fillStyle = '#10b981'; ctx.fillRect(pad + 24 + (W - pad * 2 - 48) * (eq.wdPct / 100), y + (portrait ? 100 : 72), (W - pad * 2 - 48) * (eq.depPct / 100), portrait ? 20 : 12);
      y += (portrait ? 164 : 114);

      // Records & Extremes
      rr(pad, y, W - pad * 2, portrait ? 240 : 140, 16, P.card, P.bd);
      ctx.fillStyle = P.tx; ctx.font = 'bold ' + (portrait ? 24 : 18) + 'px system-ui,Tahoma,Arial'; ctx.fillText('🏆 الأرقام القياسية للدفع الإلكتروني', W - pad - 24, y + (portrait ? 44 : 32));
      ctx.font = (portrait ? 21 : 15) + 'px system-ui,Tahoma,Arial';
      ctx.fillText('أكبر عميل: ' + (rec.biggestCustVol ? (dispName(rec.biggestCustVol.name, 0) + ' (' + money(rec.biggestCustVol.epVol) + ')') : '—'), W - pad - 24, y + (portrait ? 92 : 68));
      ctx.fillText('أصغر عميل: ' + (rec.smallestCust ? (dispName(rec.smallestCust.name, 0) + ' (' + money(rec.smallestCust.epProfit) + ')') : '—'), W - pad - 24, y + (portrait ? 132 : 98));
      ctx.fillText('أكبر سحب: ' + (rec.biggestWd ? money(rec.biggestWd.amt) : '—') + '  ·  أكبر إيداع: ' + (rec.biggestDep ? money(rec.biggestDep.amt) : '—'), W - pad - 24, y + (portrait ? 172 : 124));
      if (portrait) ctx.fillText('ذروة الدفع: ' + rec.epPeakHour + '  ·  VIP متوقفون: ' + A.silentVips.length, W - pad - 24, y + 212);
      y += (portrait ? 264 : 158);

      // Chart Snap + Top 5 Customers
      if (portrait) {
        var ch = CHARTS.trend || CHARTS.epTop;
        rr(pad, y, W - pad * 2, 340, 16, P.card, P.bd);
        ctx.fillStyle = P.tx; ctx.font = 'bold 24px system-ui,Tahoma,Arial'; ctx.fillText('📊 الرسم التنفيذي الرئيسي', W - pad - 24, y + 44);
        if (ch && ch.canvas) try { ctx.drawImage(ch.canvas, pad + 20, y + 60, W - pad * 2 - 40, 260); } catch (e) {}
        y += 364;
      }
      rr(pad, y, W - pad * 2, portrait ? 300 : 280, 16, P.card, P.bd);
      ctx.fillStyle = P.tx; ctx.font = 'bold ' + (portrait ? 24 : 18) + 'px system-ui,Tahoma,Arial'; ctx.fillText('👑 أعلى عملاء الدفع الإلكتروني', W - pad - 24, y + (portrait ? 44 : 34));
      ctx.font = (portrait ? 22 : 16) + 'px system-ui,Tahoma,Arial';
      A.epTopCusts.slice(0, 5).forEach(function (u, i) {
        ctx.fillStyle = P.tx; ctx.fillText((i + 1) + '. ' + dispName(u.name, i) + ' — ' + rfmMeta(u.rfm).label, W - pad - 24, y + (portrait ? 94 + i * 44 : 78 + i * 38));
        ctx.textAlign = 'left'; ctx.fillStyle = P.ok; ctx.fillText(money(u.epProfit), pad + 24, y + (portrait ? 94 + i * 44 : 78 + i * 38)); ctx.textAlign = 'right';
      });

      ctx.fillStyle = P.mut; ctx.textAlign = 'center'; ctx.font = (portrait ? 18 : 14) + 'px system-ui,Tahoma,Arial';
      ctx.fillText('Magd ERP v3.8.0 · بدون كلمات سر أو مفاتيح' + (STATE.maskPhones || STATE.maskNames ? ' · وضع الخصوصية مفعّل' : ''), W / 2, H - 30);
      finish();
    });
  }

  /* ---------- Standalone Offline 3-Tab Interactive HTML ---------- */
  function exportStandaloneHtml() {
    var A = LAST || compute(), snap = buildSnapshotPayload(A), logo = getLogo();
    var safeJson = JSON.stringify(snap).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
    var doc = '<!DOCTYPE html><html lang="ar" dir="rtl" data-theme="' + (snap.dark ? 'dark' : 'light') + '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc2(snap.title) + '</title>' +
      '<style>:root{--bg:#f2f5f9;--card:#fff;--card2:#f8fafc;--tx:#0f172a;--mut:#64748b;--bd:#e2e8f0;--acc:' + snap.accent + ';--acc2:' + snap.accent2 + ';--ok:#10b981;--bad:#ef4444;--warn:#f59e0b}' +
      ':root[data-theme="dark"]{--bg:#09101e;--card:#101a2e;--card2:#152238;--tx:#f1f5f9;--mut:#94a3b8;--bd:#22314a;--ok:#4ade80;--bad:#f87171;--warn:#fbbf24}' +
      '*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--tx);font-family:system-ui,Tahoma,Arial,sans-serif;padding:16px;font-variant-numeric:tabular-nums}.wrap{max-width:1280px;margin:0 auto}' +
      '.hero{background:linear-gradient(135deg,var(--acc),var(--acc2));color:#fff;border-radius:16px;padding:14px 18px;margin-bottom:12px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px}' +
      '.btn{border:1px solid rgba(255,255,255,.35);background:rgba(255,255,255,.18);color:#fff;border-radius:9px;padding:5px 11px;font-weight:700;cursor:pointer;font-family:inherit}' +
      '.pill{border:1px solid var(--bd);background:var(--card2);color:var(--tx);border-radius:999px;padding:5px 13px;font-size:12px;cursor:pointer;font-weight:700;font-family:inherit}.pill.on{background:var(--acc);color:#fff;border-color:var(--acc)}' +
      '.card{background:var(--card);border:1px solid var(--bd);border-radius:14px;padding:13px;margin-bottom:10px}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;margin-bottom:10px}' +
      '.grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:10px;margin-bottom:10px}.kpi{background:var(--card);border:1px solid var(--bd);border-radius:12px;padding:12px}.mut{color:var(--mut);font-size:12px}' +
      'table{width:100%;border-collapse:collapse;font-size:12px}th,td{padding:7px 8px;border-bottom:1px solid var(--bd);text-align:right;white-space:nowrap}th{color:var(--mut)}.tw{overflow-x:auto}' +
      '.bar{height:9px;border-radius:999px;background:var(--bd);overflow:hidden}.bar>i{display:block;height:100%;border-radius:999px}@media print{.no-print{display:none!important}}</style></head><body><div class="wrap" id="app"></div>' +
      '<script>const D=' + safeJson + ',LG=' + JSON.stringify(logo) + ';const E=s=>String(s==null?"":s).replace(/[&<>"\x27]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","\\"":"&quot;","\x27":"&#39;"}[c]));' +
      'const M=v=>v==null?"مخفي":(Math.round((+v||0)*100)/100).toLocaleString("en-US")+" ج";const P=v=>(Math.round((+v||0)*10)/10).toLocaleString("en-US")+"%";' +
      'let pg="exec";function bl(rs,lk,vk,col){const mx=Math.max(1,...rs.map(r=>Math.abs(+r[vk]||0)));return rs.map(r=>`<div style="margin:8px 0"><div style="display:flex;justify-content:space-between;font-size:12px"><b>${E(r[lk])}</b><b>${M(r[vk])}</b></div><div class="bar"><i style="width:${Math.max(3,Math.abs(+r[vk]||0)/mx*100).toFixed(1)}%;background:${(+r[vk]||0)<0?"var(--bad)":(col||"var(--acc)")}"></i></div></div>`).join("")||"<div class=mut>لا توجد بيانات</div>"}' +
      'function render(){const dk=document.documentElement.getAttribute("data-theme")==="dark";' +
      'let h=`<div class="hero"><div style="display:flex;align-items:center;gap:10px">${LG?`<img src="${LG}" style="width:40px;height:40px;border-radius:9px;object-fit:cover">`:""}<div><h2 style="margin:0;font-size:19px">${E(D.title)}</h2><div style="font-size:11.5px;opacity:.9">${E(D.rangeLabel)} · ${E(D.generatedAt)} · ${E(D.version)}</div></div></div><div class="no-print" style="display:flex;gap:6px"><button class="btn" onclick="document.documentElement.setAttribute(\x27data-theme\x27,document.documentElement.getAttribute(\x27data-theme\x27)===\x27dark\x27?\x27light\x27:\x27dark\x27);render()">${dk?"☀️":"🌙"}</button><button class="btn" onclick="window.print()">🖨️ PDF</button></div></div>`;' +
      'if(D.managerNote)h+=`<div class="card" style="border-right:4px solid var(--warn)"><b>📝 ملاحظة المدير:</b> ${E(D.managerNote)}</div>`;' +
      'h+=`<div class="no-print" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px"><button class="pill ${pg==="exec"?"on":""}" onclick="pg=\x27exec\x27;render()">🏢 النظرة التنفيذية</button><button class="pill ${pg==="epay"?"on":""}" onclick="pg=\x27epay\x27;render()">💳 عملاء الدفع 360°</button><button class="pill ${pg==="cmp"?"on":""}" onclick="pg=\x27cmp\x27;render()">🧾 المستحقات والقرارات</button></div>`;' +
      'if(pg==="exec"){h+=`<div class="card" style="border-right:4px solid var(--acc)">${E(D.story)}</div><div class="grid"><div class="kpi"><div class="mut">الإيرادات</div><b style="font-size:21px">${M(D.kpis.totalRev)}</b></div><div class="kpi"><div class="mut">صافي الربح</div><b style="font-size:21px;color:${D.kpis.netProfit>=0?"var(--ok)":"var(--bad)"}">${M(D.kpis.netProfit)}</b></div><div class="kpi"><div class="mut">السيولة الحية</div><b style="font-size:21px">${M(D.kpis.totalCash)}</b></div><div class="kpi"><div class="mut">تعادل اليوم</div><b style="font-size:21px">${P(D.breakEven.pct)}</b></div></div><div class="grid2"><div class="card"><b>🏢 الشركات</b><div class="tw"><table><thead><tr><th>الشركة</th><th>إيراد</th><th>صافي</th><th>هامش%</th></tr></thead><tbody>${D.compRows.map(x=>`<tr><td><b>${E(x.name)}</b></td><td>${M(x.rev)}</td><td>${M(x.net)}</td><td>${P(x.margin)}</td></tr>`).join("")}</tbody></table></div></div><div class="card"><b>💳 مزودو الدفع</b>${bl(D.provRows,"name","profit","#0284c7")}</div></div>`;}' +
      'else if(pg==="epay"){h+=`<div class="grid"><div class="kpi"><div class="mut">سحب (طلع)</div><b style="font-size:20px;color:#ef4444">${M(D.equilibrium.wdTotal)}</b></div><div class="kpi"><div class="mut">إيداع (دخل)</div><b style="font-size:20px;color:#10b981">${M(D.equilibrium.depTotal)}</b></div><div class="kpi"><div class="mut">صافي الدرج</div><b style="font-size:20px">${M(D.equilibrium.drawerNet)}</b></div><div class="kpi"><div class="mut">VIP متوقفون</div><b style="font-size:20px">${D.silentVips.length}</b></div></div><div class="card"><b>👑 أعلى عملاء الدفع</b><div class="tw"><table><thead><tr><th>العميل</th><th>RFM</th><th>سحب</th><th>إيداع</th><th>ربح الدفع</th></tr></thead><tbody>${D.epTopCusts.map(u=>`<tr><td><b>${E(u.name)}</b></td><td>${E(u.rfm)}</td><td>${M(u.wd)}</td><td>${M(u.dep)}</td><td><b>${M(u.epProfit)}</b></td></tr>`).join("")}</tbody></table></div></div>`;}' +
      'else{h+=`<div class="card"><b>🧾 المستحقات الموحّدة</b><div class="tw"><table><thead><tr><th>الاسم</th><th>الهاتف</th><th>النوع</th><th>المبلغ</th></tr></thead><tbody>${D.debts.map(d=>`<tr><td>${E(d.name)}</td><td>${E(d.phone)}</td><td>${E(d.kind)}</td><td><b>${M(d.bal)}</b></td></tr>`).join("")||"<tr><td colspan=4 class=mut>لا يوجد</td></tr>"}</tbody></table></div></div><div class="card"><b>✅ خطة الأسبوع</b><ul>${D.actions.map(a=>`<li>${E(a)}</li>`).join("")}</ul></div>`;}' +
      'h+=`<div class="mut" style="text-align:center;padding:10px">Magd ERP ${E(D.version)} — ملف تفاعلي أوفلاين بدون كلمات سر أو مفاتيح.</div>`;document.getElementById("app").innerHTML=h;}render();<\/script></body></html>';
    var blob = new Blob([doc], { type: 'text/html;charset=utf-8' });
    if (window.MDX && window.MDX.downloadBlob) window.MDX.downloadBlob(blob, 'magd-bi-v290-' + new Date().toISOString().slice(0, 10) + '.html');
    try { toast('تم تنزيل ملف HTML التفاعلي ✅'); } catch (e) {}
  }

  /* ---------- PDF Landscape (Sandboxed iframe) ---------- */
  function exportPdf() {
    var A = LAST || compute(), snap = buildSnapshotPayload(A), logo = getLogo();
    var pHtml = '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>' + esc2(snap.title) + '</title>' +
      '<style>@page{size:A4 landscape;margin:10mm}body{font-family:system-ui,Tahoma,Arial,sans-serif;color:#111}h2{margin:0;color:' + snap.accent + '}.k{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:10px 0}.kb{border:1px solid #cbd5e1;border-top:3px solid ' + snap.accent + ';border-radius:8px;padding:8px}table{width:100%;border-collapse:collapse;font-size:11px;margin-top:8px}th,td{border:1px solid #cbd5e1;padding:5px;text-align:right}th{background:#f1f5f9}</style></head><body>' +
      '<div style="display:flex;align-items:center;gap:10px">' + (logo ? '<img src="' + logo + '" style="width:42px;height:42px;border-radius:8px">' : '') + '<div><h2>📈 ' + esc2(snap.title) + '</h2><div style="font-size:11px;color:#475569">' + esc2(A.R.label) + ' · ' + esc2(snap.generatedAt) + '</div></div></div>' +
      (snap.managerNote ? '<p style="font-size:12px;background:#fef3c7;padding:7px;border-right:3px solid #d97706"><b>ملاحظة المدير:</b> ' + esc2(snap.managerNote) + '</p>' : '') +
      '<p style="font-size:12px;background:#f8fafc;padding:7px;border-right:3px solid ' + snap.accent + '">' + esc2(snap.story) + '</p>' +
      '<div class="k"><div class="kb"><small>الإيرادات</small><div><b>' + money(A.cur.totalRev) + '</b></div></div><div class="kb"><small>صافي الربح</small><div><b>' + money(A.cur.netProfit) + '</b></div></div><div class="kb"><small>سحب / إيداع</small><div><b>' + money(A.equilibrium.wdTotal) + ' / ' + money(A.equilibrium.depTotal) + '</b></div></div><div class="kb"><small>السيولة</small><div><b>' + money(A.totalCash) + '</b></div></div></div>' +
      '<h3>أعلى عملاء الدفع</h3><table><thead><tr><th>العميل</th><th>RFM</th><th>سحب</th><th>إيداع</th><th>ربح الدفع</th></tr></thead><tbody>' + snap.epTopCusts.slice(0, 10).map(function (u) { return '<tr><td>' + esc2(u.name) + '</td><td>' + esc2(u.rfm) + '</td><td>' + money(u.wd) + '</td><td>' + money(u.dep) + '</td><td>' + money(u.epProfit) + '</td></tr>'; }).join('') + '</tbody></table></body></html>';
    var fr = document.createElement('iframe'); fr.style.cssText = 'position:fixed;left:-9999px;width:1000px;height:600px;border:0';
    fr.setAttribute('sandbox', 'allow-same-origin allow-modals'); fr.srcdoc = pHtml; document.body.appendChild(fr);
    fr.onload = function () { setTimeout(function () { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) {} setTimeout(function () { try { fr.remove(); } catch (e) {} }, 2500); }, 200); };
  }

  function exportWhatsApp(includePlan) {
    var A = LAST || compute(), note = String(getCfg().managerNote || '').trim();
    var lines = ['📈 *ملخص بوابة المدير BI — ' + (S.shop || 'Magd ERP') + '*', '🗓️ ' + A.R.label];
    if (note) lines.push('📝 *ملاحظة المدير:* ' + note);
    lines.push('💰 الإيرادات: ' + money(A.cur.totalRev), '✅ صافي الربح: ' + money(A.cur.netProfit) + ' (' + pct(A.cur.margin) + ')',
      '⚖️ سحب: ' + money(A.equilibrium.wdTotal) + ' | إيداع: ' + money(A.equilibrium.depTotal) + ' (صافي الدرج: ' + money(A.equilibrium.drawerNet) + ')',
      '💳 ربح الدفع: ' + money(A.cur.epProfit) + ' · متوقفين (+10ي): ' + A.silentVips.length, '🏦 السيولة: ' + money(A.totalCash));
    if (includePlan || A.actions.length) { lines.push('', '*خطة قرارات الأسبوع:*'); A.actions.forEach(function (a) { lines.push('• ' + a); }); }
    window.open('https://wa.me/?text=' + encodeURIComponent(lines.join('\n')), '_blank', 'noopener');
  }

  /* ---------- TV Mode ---------- */
  function closeTv() { if (TV_TIMER) { clearInterval(TV_TIMER); TV_TIMER = null; } var ov = g('biTvOv'); if (ov) ov.remove(); try { if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(function () {}); } catch (e) {} }
  function openTv() {
    closeTv(); TV_COUNT = 60; TV_PAUSED = false;
    var ov = document.createElement('div'); ov.id = 'biTvOv'; ov.className = 'ov'; ov.setAttribute('role', 'dialog');
    ov.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#070d19;color:#f1f5f9;overflow:auto;padding:18px;display:block';
    document.body.appendChild(ov); try { if (ov.requestFullscreen) ov.requestFullscreen().catch(function () {}); } catch (e) {}
    function drawTv() {
      var A = compute();
      ov.innerHTML = '<div style="max-width:1440px;margin:0 auto"><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;border-bottom:1px solid #1e293b;padding-bottom:12px">' +
        '<div><div style="font-size:13px;color:#94a3b8">📺 وضع شاشة المدير (TV Mode)</div><div style="font-size:28px;font-weight:900;color:#38bdf8">' + esc2(S.shop || 'Magd ERP') + ' — BI Live</div></div>' +
        '<div style="display:flex;gap:8px;align-items:center"><span id="biTvTimer" style="background:#1e293b;padding:6px 12px;border-radius:999px;font-size:13px">⏱️ ' + TV_COUNT + 'ث</span>' +
        '<button class="bi-btn" id="biTvPause" style="background:#1e293b;color:#fff;border-color:#334155">' + (TV_PAUSED ? '▶️' : '⏸️') + '</button>' +
        '<button class="bi-btn" id="biTvExit" style="background:#dc2626;color:#fff;border-color:#dc2626">✕ خروج</button></div></div>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;margin:18px 0">' +
        [['الإيرادات', money(A.cur.totalRev), '#38bdf8'], ['صافي الربح', money(A.cur.netProfit), A.cur.netProfit >= 0 ? '#4ade80' : '#f87171'], ['سحب / إيداع', moneyShort(A.equilibrium.wdTotal) + ' / ' + moneyShort(A.equilibrium.depTotal), '#fbbf24'], ['السيولة الحية', money(A.totalCash), '#a78bfa']].map(function (k) {
          return '<div style="background:#0f172a;border:1px solid #1e293b;border-top:4px solid ' + k[2] + ';border-radius:16px;padding:18px"><div style="color:#94a3b8;font-size:14px">' + k[0] + '</div><div style="font-size:30px;font-weight:900;margin-top:8px;color:' + k[2] + '">' + k[1] + '</div></div>';
        }).join('') + '</div><div style="background:#0f172a;border:1px solid #1e293b;border-right:5px solid #38bdf8;border-radius:14px;padding:14px 18px;font-size:16px">' + esc2(A.story) + '</div></div>';
      g('biTvExit').onclick = closeTv; g('biTvPause').onclick = function () { TV_PAUSED = !TV_PAUSED; drawTv(); };
    }
    drawTv();
    TV_TIMER = setInterval(function () { if (!g('biTvOv')) { closeTv(); return; } if (TV_PAUSED) return; TV_COUNT--; var t = g('biTvTimer'); if (t) t.textContent = '⏱️ ' + TV_COUNT + 'ث'; if (TV_COUNT <= 0) { TV_COUNT = 60; drawTv(); } }, 1000);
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
    document.querySelectorAll('[data-bipage]').forEach(function (b) { b.onclick = function () { STATE.page = b.getAttribute('data-bipage'); renderBi(); }; });
    document.querySelectorAll('[data-biacc]').forEach(function (el) { el.onclick = function () { getCfg().accent = el.getAttribute('data-biacc'); saveCfg(); renderBi(); }; });
    if (g('biCustomColor')) g('biCustomColor').onchange = function () { getCfg().accent = this.value; saveCfg(); renderBi(); };
    document.querySelectorAll('[data-bir]').forEach(function (b) { b.onclick = function () { STATE.range = +b.getAttribute('data-bir'); STATE.dFrom = ''; STATE.dTo = ''; STATE.xf.bucket = ''; renderBi(); }; });
    if (g('biFrom')) g('biFrom').onchange = function () { STATE.dFrom = this.value; STATE.range = 'custom'; renderBi(); };
    if (g('biTo')) g('biTo').onchange = function () { STATE.dTo = this.value; STATE.range = 'custom'; renderBi(); };
    if (g('biCo')) g('biCo').onchange = function () { STATE.co = this.value; STATE.xf.co = ''; renderBi(); };
    if (g('biBr')) g('biBr').onchange = function () { STATE.br = this.value; renderBi(); };
    if (g('biAct')) g('biAct').onchange = function () { STATE.act = this.value; renderBi(); };
    if (g('biCashier')) g('biCashier').onchange = function () { STATE.cashier = this.value; renderBi(); };
    if (g('biReset')) g('biReset').onclick = function () {
      STATE.range = 30; STATE.dFrom = ''; STATE.dTo = ''; STATE.co = '__all'; STATE.br = ''; STATE.act = 'all'; STATE.cashier = '';
      STATE.xf = { co: '', cat: '', prov: '', cashier: '', bucket: '', epType: '', epCust: '' }; STATE.wi = { pricePct: 0, expPct: 0, feePct: 0 }; renderBi();
    };
    document.querySelectorAll('[data-bixf]').forEach(function (el) { el.onclick = function () { STATE.xf[el.getAttribute('data-bixf')] = ''; renderBi(); }; });
    document.querySelectorAll('[data-bicorow]').forEach(function (tr) { tr.onclick = function () { var id = tr.getAttribute('data-bicorow'); STATE.xf.co = (STATE.xf.co === id) ? '' : id; renderBi(); }; });
    if (g('biProvMode')) g('biProvMode').onclick = function () { STATE.provMode = STATE.provMode === 'bar' ? 'doughnut' : 'bar'; renderBi(); };
    document.querySelectorAll('[data-biepseg]').forEach(function (b) { b.onclick = function () { STATE.epSegF = b.getAttribute('data-biepseg'); renderBi(); }; });
    document.querySelectorAll('[data-birfm]').forEach(function (b) { b.onclick = function () { STATE.rfmF = b.getAttribute('data-birfm'); renderBi(); }; });
    document.querySelectorAll('[data-bixray]').forEach(function (b) { b.onclick = function () { openCustomerXray(b.getAttribute('data-bixray')); }; });
    document.querySelectorAll('[data-bicmpm]').forEach(function (b) { b.onclick = function () { STATE.cmpMode = b.getAttribute('data-bicmpm'); renderBi(); }; });
    if (g('biCmpA')) g('biCmpA').onchange = function () { STATE.cmpCoA = this.value; renderBi(); };
    if (g('biCmpB')) g('biCmpB').onchange = function () { STATE.cmpCoB = this.value; renderBi(); };
    if (g('biSendPlanWa')) g('biSendPlanWa').onclick = function () { exportWhatsApp(true); };

    function updWi() {
      STATE.wi.pricePct = n((g('biWiP') || {}).value); STATE.wi.expPct = n((g('biWiE') || {}).value); STATE.wi.feePct = n((g('biWiF') || {}).value);
      if (g('biWiPv')) g('biWiPv').textContent = (STATE.wi.pricePct > 0 ? '+' : '') + STATE.wi.pricePct + '%';
      if (g('biWiEv')) g('biWiEv').textContent = (STATE.wi.expPct > 0 ? '+' : '') + STATE.wi.expPct + '%';
      if (g('biWiFv')) g('biWiFv').textContent = (STATE.wi.feePct > 0 ? '+' : '') + STATE.wi.feePct + '%';
      var wn = r2(A.cur.netProfit + A.cur.shopRev * (STATE.wi.pricePct / 100) - A.cur.expAmt * (STATE.wi.expPct / 100) + A.cur.epFee * (STATE.wi.feePct / 100)), wd = r2(wn - A.cur.netProfit), P = activePalette();
      if (g('biWiOut')) { g('biWiOut').textContent = money(wn); g('biWiOut').style.color = wn >= 0 ? P.ok : P.bad; }
      if (g('biWiDiff')) { g('biWiDiff').textContent = '(' + (wd >= 0 ? '+' : '') + money(wd) + ')'; g('biWiDiff').style.color = wd >= 0 ? P.ok : P.bad; }
    }
    if (g('biWiP')) g('biWiP').oninput = updWi; if (g('biWiE')) g('biWiE').oninput = updWi; if (g('biWiF')) g('biWiF').oninput = updWi;
    if (g('biWiReset')) g('biWiReset').onclick = function () { STATE.wi = { pricePct: 0, expPct: 0, feePct: 0 }; renderBi(); };

    if (g('biGoalsToggle')) g('biGoalsToggle').onclick = function () { STATE.showGoalsEdit = !STATE.showGoalsEdit; renderBi(); };
    if (g('biGoalsSave')) g('biGoalsSave').onclick = function () { document.querySelectorAll('[data-bigoal]').forEach(function (i) { getCfg().goals[i.getAttribute('data-bigoal')] = Math.max(0, n(i.value)); }); saveCfg(); STATE.showGoalsEdit = false; renderBi(); };
    if (g('biSaveView')) g('biSaveView').onclick = function () { var nm = String((g('biViewName') || {}).value || '').trim(); if (!nm) return; getCfg().views.push({ name: nm, page: STATE.page, range: STATE.range, co: STATE.co, act: STATE.act, accent: getCfg().accent, xf: Object.assign({}, STATE.xf) }); saveCfg(); renderBi(); };
    document.querySelectorAll('[data-biloadv]').forEach(function (el) { el.onclick = function (e) { if (e.target && e.target.hasAttribute('data-bidelv')) return; var v = getCfg().views[+el.getAttribute('data-biloadv')]; if (!v) return; STATE.page = v.page || 'exec'; STATE.range = v.range; STATE.co = v.co || '__all'; STATE.act = v.act || 'all'; STATE.xf = Object.assign({ co: '', cat: '', prov: '', cashier: '', bucket: '', epType: '', epCust: '' }, v.xf || {}); if (v.accent) getCfg().accent = v.accent; saveCfg(); renderBi(); }; });
    document.querySelectorAll('[data-bidelv]').forEach(function (el) { el.onclick = function (e) { e.stopPropagation(); getCfg().views.splice(+el.getAttribute('data-bidelv'), 1); saveCfg(); renderBi(); }; });

    if (g('biMgrNote')) g('biMgrNote').oninput = function () { getCfg().managerNote = this.value; saveCfg(); };
    if (g('biLogoInp')) g('biLogoInp').onchange = function () { if (this.files && this.files[0]) handleLogoFile(this.files[0]); };
    if (g('biLogoDel')) g('biLogoDel').onclick = function () { setLogo(''); renderBi(); };
    if (g('biMaskPhones')) g('biMaskPhones').onchange = function () { STATE.maskPhones = this.checked; renderBi(); };
    if (g('biMaskCost')) g('biMaskCost').onchange = function () { STATE.maskCost = this.checked; renderBi(); };
    if (g('biMaskNames')) g('biMaskNames').onchange = function () { STATE.maskNames = this.checked; renderBi(); };
    if (g('biDoHtml')) g('biDoHtml').onclick = exportStandaloneHtml;
    if (g('biDoPngMob')) g('biDoPngMob').onclick = function () { exportPng(true); };
    if (g('biDoPng')) g('biDoPng').onclick = function () { exportPng(false); };
    if (g('biDoPdf')) g('biDoPdf').onclick = exportPdf;
    if (g('biDoWa')) g('biDoWa').onclick = function () { exportWhatsApp(false); };

    setTimeout(function () { mountCharts(A); }, 18);
  }

  window.mdxBi = {
    compute: compute,
    buildSnapshotPayload: function () { return buildSnapshotPayload(LAST || compute()); },
    openCustomerXray: openCustomerXray,
    setState: function (patch) { Object.assign(STATE, patch || {}); },
    palettes: PALETTES,
    toggleTheme: toggleTheme
  };

  try { if (!TL2.some(function (t) { return t && t[0] === 'bi'; })) TL2.unshift(['bi', '📈', 'بوابة المدير BI']); } catch (e) {}
  try { var _tb = toolBody; toolBody = function (k) { if (k === 'bi') { try { return buildHtml(); } catch (e) { return '<div class="card bad">خطأ في بوابة المدير BI: ' + esc2(e && e.message || e) + '</div>'; } } return _tb.apply(this, arguments); }; } catch (e) {}
  try { var _tc = toolCtl; toolCtl = function (k) { if (k === 'bi') { try { bindEvents(); } catch (e) {} return; } return _tc.apply(this, arguments); }; } catch (e) {}
})();

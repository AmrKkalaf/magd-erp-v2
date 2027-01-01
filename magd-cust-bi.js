/* ============================================================
   Magd ERP v3.8.0 — magd-cust-bi.js
   👥 مركز ذكاء العملاء — Customer Power BI Studio
   - أيقونة وداش بورد مستقل تماماً مخصّص 100% لعملاء البيع وعملاء الدفع الإلكتروني
   - لا يلمس magd-bi.js أو magd-epay.js أو بيانات المستخدم أو أي حسابات موجودة!
   - 4 صفحات مترابطة مع Cross-Filtering حقيقي + شركات + فروع + كاشير + بحث فوري:
     1) النظرة الموحّدة 360° (Unified LTV, Health Gauge, RFM, New vs Returning, Pareto 80/20, Cross-Sell, Companies)
     2) عملاء البيع والمحل (Wholesale/Retail, Payment Mix, Volume×Profit Matrix, AR Aging, Records, Sortable Table)
     3) عملاء الدفع الإلكتروني (Wd/Dep/Trf/Bill Breakdown, Bubble Matrix, Wallet Pref, Peak Hours, Records, Sortable Table)
     4) المخاطر والفرص والشركات (Churn Radar, Unified Debt Risk, Concentration, Multi-Company Compare, Action Playbook)
   - بطاقة بروفايل موحّد للعميل (#cbiProfOv) بالخط الزمني المدمج وتُغلق بـ Escape
   - تصدير آمن بدون أسرار: HTML تفاعلي 4 تبويبات + CSV (BOM + Formula Guard) + PDF معزول + واتساب
   - أمان: صفر document.write، Privacy Mask، Escape لكل النوافذ.
   ============================================================ */
(function () {
  'use strict';
  if (typeof S === 'undefined' || typeof TL2 === 'undefined') return;

  var DAY = 86400000;
  var THEME_KEY = 'magd_theme';
  var ACCENT_KEY = 'magd_cbi_accent';
  var TYPE_AR = { wd: 'سحب', dep: 'إيداع', trf: 'تحويل', transfer: 'تحويل', bill: 'فواتير', topup: 'شحن', cash: 'كاش', other: 'أخرى' };
  var DOW_AR = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

  var PALETTES = {
    emerald: { label: 'زمردي العملاء', pri: '#059669', pri2: '#0284c7', darkPri: '#34d399', series: ['#059669', '#2563eb', '#f59e0b', '#8b5cf6', '#ef4444', '#06b6d4'] },
    cyan:    { label: 'سماوي BI',      pri: '#0891b2', pri2: '#2563eb', darkPri: '#22d3ee', series: ['#0891b2', '#10b981', '#f59e0b', '#8b5cf6', '#ef4444', '#3b82f6'] },
    powerbi: { label: 'أزرق Power BI', pri: '#2563eb', pri2: '#4f46e5', darkPri: '#60a5fa', series: ['#2563eb', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6'] },
    violet:  { label: 'بنفسجي تنفيذي', pri: '#7c3aed', pri2: '#0284c7', darkPri: '#a78bfa', series: ['#7c3aed', '#06b6d4', '#10b981', '#f59e0b', '#ec4899', '#ef4444'] },
    amber:   { label: 'ذهبي فاخر',     pri: '#d97706', pri2: '#0f766e', darkPri: '#fbbf24', series: ['#d97706', '#0f766e', '#2563eb', '#8b5cf6', '#ef4444', '#06b6d4'] }
  };

  var RFM_META = {
    champion: { label: '👑 بطل VIP',       short: 'أبطال',     color: '#f59e0b' },
    loyal:    { label: '💎 وفيّ منتظم',     short: 'أوفياء',    color: '#10b981' },
    rising:   { label: '🌱 صاعد / جديد',    short: 'صاعدون',    color: '#3b82f6' },
    atrisk:   { label: '⚠️ بحاجة تنشيط',    short: 'تنشيط',     color: '#f97316' },
    drain:    { label: '🔻 مستنزف سيولة',   short: 'مستنزف',    color: '#ef4444' },
    dormant:  { label: '😴 خامل',           short: 'خاملون',    color: '#64748b' }
  };

  var STATE = {
    page: 'overview',      // overview | sales | epay | risk
    range: 30,             // 1 | 7 | 30 | 90 | 365 | 0 | 'custom'
    dFrom: '', dTo: '',
    co: '__all', br: '',
    src: 'all',            // all | gold | shopOnly | epOnly
    wsF: 'all',            // all | ws | rt
    area: '',
    cashier: '',
    q: '',
    salesSort: 'rev',      // rev | profit | invs | debt | disc | last
    epSort: 'profit',      // profit | vol | per1k | cnt | wd | dep | due | last
    rfmChartMode: 'bar',   // bar | doughnut
    xf: { co: '', rfm: '', prov: '', cat: '', epType: '', payMode: '', ws: '', age: '', area: '', custKey: '' },
    showExport: false, showViews: false,
    maskPhones: true, maskCost: false, maskNames: false
  };

  var CHARTS = {}, LAST = null;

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
  function csvCell(v) {
    var s = String(v == null ? '' : v);
    if (typeof window !== 'undefined' && window.MDX && window.MDX.csvSafe) return window.MDX.csvSafe(s);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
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
  function dispName(nm, i) { return STATE.maskNames ? ('عميل ' + ((i || 0) + 1)) : (nm || 'عميل'); }
  function dispPhone(ph) { return STATE.maskPhones ? maskPhone(ph) : (ph || '—'); }
  function safeHex(h, fb) { return /^#[0-9a-f]{6}$/i.test(String(h || '')) ? String(h) : (fb || '#059669'); }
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
  function rfmMeta(tier) { return RFM_META[tier] || RFM_META.loyal; }
  function segMeta(seg) {
    if (seg === 'gold') return { label: '🌟 ذهب (بيع+دفع)', color: '#f59e0b' };
    if (seg === 'epOnly') return { label: '💳 دفع فقط', color: '#0891b2' };
    return { label: '🛒 بيع فقط', color: '#10b981' };
  }
  function payModeOf(s) {
    if (s && s.credit) return 'آجل';
    var pm = String((s && s.pm) || 'cash').toLowerCase();
    if (pm === 'transfer' || pm === 'trf' || pm === 'wallet' || pm === 'instapay' || pm === 'bank') return 'محفظة/تحويل';
    if (pm === 'card' || pm === 'visa') return 'بطاقة';
    return 'كاش';
  }

  /* ---------- Config & Theme ---------- */
  function getCfg() {
    S.mgdCbiCfg = S.mgdCbiCfg || {};
    var c = S.mgdCbiCfg;
    if (!c.accent) { try { c.accent = localStorage.getItem(ACCENT_KEY) || 'emerald'; } catch (e) { c.accent = 'emerald'; } }
    if (!Array.isArray(c.views)) c.views = [];
    return c;
  }
  function saveCfg() {
    try { localStorage.setItem(ACCENT_KEY, getCfg().accent); } catch (e) {}
    try { if (typeof save === 'function') save(); } catch (e) {}
  }
  function isDark() {
    if (typeof window !== 'undefined' && typeof window.mdxIsDark === 'function') return window.mdxIsDark();
    try {
      var th = document.documentElement.getAttribute('data-theme');
      if (th === 'dark') return true;
      if (th === 'light') return false;
      var saved = localStorage.getItem(THEME_KEY);
      if (saved === 'dark' || saved === 'light') return saved === 'dark';
      return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    } catch (e) { return false; }
  }
  function toggleTheme() {
    if (typeof window !== 'undefined' && typeof window.mdxToggleTheme === 'function') { window.mdxToggleTheme(); return; }
    var nx = isDark() ? 'light' : 'dark';
    try { document.documentElement.setAttribute('data-theme', nx); localStorage.setItem(THEME_KEY, nx); } catch (e) {}
    renderCbi();
  }
  function activePalette() {
    var acc = String(getCfg().accent || 'emerald'), dk = isDark(), p = PALETTES[acc];
    var main = p ? (dk ? p.darkPri : p.pri) : safeHex(acc, '#059669');
    var priSolid = p ? p.pri : main, pri2 = p ? p.pri2 : main;
    var series = p ? [main].concat(p.series.slice(1)) : [main, '#2563eb', '#f59e0b', '#8b5cf6', '#ef4444', '#06b6d4'];
    return {
      key: p ? acc : main, pri: main, priSolid: priSolid, pri2: pri2, soft: hexToRgba(main, dk ? 0.18 : 0.11), series: series, dk: dk,
      bg: dk ? '#07111c' : '#f1f5f9', card: dk ? '#0e1b2d' : '#ffffff', card2: dk ? '#14243b' : '#f8fafc',
      tx: dk ? '#f1f5f9' : '#0f172a', mut: dk ? '#94a3b8' : '#64748b', bd: dk ? '#1f334f' : '#e2e8f0',
      grid: dk ? 'rgba(148,163,184,0.13)' : 'rgba(15,23,42,0.07)',
      ok: dk ? '#4ade80' : '#10b981', bad: dk ? '#f87171' : '#ef4444', warn: dk ? '#fbbf24' : '#f59e0b', info: dk ? '#38bdf8' : '#0284c7'
    };
  }
  function getLogo() {
    try {
      var v = localStorage.getItem('magd_bi_logo') || '';
      return /^data:image\/(png|jpeg|webp);base64,/i.test(v) ? v : '';
    } catch (e) { return ''; }
  }

  /* ---------- Unfiltered Multi-Company Helpers ---------- */
  function rawArr(k) {
    try { if (typeof window.mdxUnfilteredS === 'function') { var r = window.mdxUnfilteredS(k); if (Array.isArray(r)) return r; } } catch (e) {}
    return Array.isArray(S[k]) ? S[k] : [];
  }
  function liveCompanies() {
    var list = rawArr('companies').filter(function (c) { return c && c.active !== false; });
    return list.length ? list : [{ id: 'co-main', name: S.shop || 'الشركة الرئيسية', color: '#059669', active: true }];
  }
  function defCoId() { return liveCompanies()[0].id; }
  function coOf(x) { return (x && x.co) || defCoId(); }
  function companyName(id) { var c = liveCompanies().find(function (x) { return x.id === id; }); return c ? (c.name || id) : id; }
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
    return { bal: Math.max(0, net), credit: Math.max(0, -net), net: net, pending: mPend, pendIn: 0, pendOut: 0 };
  }

  function rangeBounds() {
    if (typeof window !== 'undefined' && window.mdxTime && typeof window.mdxTime.bounds === 'function') {
      var mt = window.mdxTime.bounds('cbi');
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
  function ageBucket(days) {
    if (days <= 7) return '0-7';
    if (days <= 30) return '8-30';
    if (days <= 60) return '31-60';
    return '60+';
  }
  function ageLabel(k) {
    if (k === '0-7') return '0–7 يوم';
    if (k === '8-30') return '8–30 يوم';
    if (k === '31-60') return '31–60 يوم';
    return '+60 يوم';
  }

  /* ---------- Core Customer Intelligence Compute Engine ---------- */
  function compute() {
    var R = rangeBounds(), now = Date.now();
    var cos = liveCompanies();
    var products = rawArr('products'), prodById = {};
    products.forEach(function (p) { if (p && p.id) prodById[p.id] = p; });
    var customers = rawArr('customers'), epList = rawArr('ep');
    var allSales = rawArr('sales'), allPt = rawArr('pt'), allDbt = rawArr('dbt'), allPay = rawArr('pay');
    var allEpd = rawArr('epd'), allEpp = rawArr('epp'), allBr = rawArr('br');

    var nAr = function (s) {
      if (window.MDX && window.MDX.normAr) return window.MDX.normAr(s);
      return String(s == null ? '' : s).replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim().toLowerCase();
    };
    var vPhone = function (p) { var d = nPhone(p); return d && d.length >= 8 ? d : ''; };
    var custById = {}, custByPh = {}, custByNm = {}, dupCustNm = {}, epById = {}, epByPh = {}, epByNm = {}, dupEpNm = {}, dupPhones = {};
    customers.forEach(function (c) {
      if (!c) return;
      if (c.id) custById[c.id] = c;
      var ph = vPhone(c.phone);
      if (ph) { if (custByPh[ph] && custByPh[ph].id !== c.id) dupPhones[ph] = (dupPhones[ph] || [custByPh[ph].name]).concat([c.name]); custByPh[ph] = c; }
      var nm = nAr(c.name);
      if (nm) { if (custByNm[nm] && custByNm[nm].id !== c.id) dupCustNm[nm] = 1; else custByNm[nm] = c; }
    });
    epList.forEach(function (e) {
      if (!e) return;
      if (e.id) epById[e.id] = e;
      var ph = vPhone(e.phone);
      if (ph) { if (epByPh[ph] && epByPh[ph].id !== e.id) dupPhones[ph] = (dupPhones[ph] || [epByPh[ph].name]).concat([e.name]); epByPh[ph] = e; }
      var nm = nAr(e.name);
      if (nm) { if (epByNm[nm] && epByNm[nm].id !== e.id) dupEpNm[nm] = 1; else epByNm[nm] = e; }
    });

    var brMap = {}, cshSet = {};
    allBr.forEach(function (b) { if (b && b.id) brMap[b.id] = b.name || b.id; });
    allSales.forEach(function (s) { if (!s) return; if (s.br && !brMap[s.br]) brMap[s.br] = s.br === 'main' ? 'الرئيسي' : s.br; if (s.u) cshSet[s.u] = 1; });
    var brOpts = Object.keys(brMap).map(function (id) { return { id: id, name: brMap[id] }; });
    var cashierOpts = Object.keys(cshSet);

    var effCo = STATE.xf.co || STATE.co || '__all';
    var qNorm = String(STATE.q || '').trim().toLowerCase();

    function keyForCust(c) { var ph = vPhone(c && c.phone); return ph && !dupPhones[ph] ? ('ph:' + ph) : ('cu:' + c.id); }
    function keyForEp(e) { var ph = vPhone(e && e.phone); return ph && !dupPhones[ph] ? ('ph:' + ph) : ('ep:' + e.id); }
    function keyForPt(x) {
      if (x && x.pid && epById[x.pid]) return keyForEp(epById[x.pid]);
      var ph = vPhone(x && x.phone); if (ph && !dupPhones[ph]) return 'ph:' + ph;
      var raw = String((x && (x.pname || x.name || x.ref)) || '').trim();
      if (raw) {
        var nm = nAr(raw);
        if (nm && epByNm[nm] && !dupEpNm[nm]) return keyForEp(epByNm[nm]);
        if (nm && custByNm[nm] && !dupCustNm[nm]) return keyForCust(custByNm[nm]);
        var rph = vPhone(raw);
        if (rph && !dupPhones[rph] && epByPh[rph]) return keyForEp(epByPh[rph]);
        if (rph && !dupPhones[rph] && custByPh[rph]) return keyForCust(custByPh[rph]);
        return 'nm:' + (nm || raw.toLowerCase());
      }
      return 'anon';
    }
    function nameForPt(x) {
      if (x && x.pid && epById[x.pid]) return epById[x.pid].name || 'عميل دفع';
      var ph = vPhone(x && x.phone);
      if (ph && !dupPhones[ph] && epByPh[ph]) return epByPh[ph].name || ph;
      if (ph && !dupPhones[ph] && custByPh[ph]) return custByPh[ph].name || ph;
      var raw = String((x && (x.pname || x.name || x.ref)) || '').trim();
      if (raw) {
        var nm = nAr(raw);
        if (nm && epByNm[nm] && !dupEpNm[nm]) return epByNm[nm].name || raw;
        if (nm && custByNm[nm] && !dupCustNm[nm]) return custByNm[nm].name || raw;
        var rph = vPhone(raw);
        if (rph && !dupPhones[rph] && epByPh[rph]) return epByPh[rph].name || raw;
        if (rph && !dupPhones[rph] && custByPh[rph]) return custByPh[rph].name || raw;
        return raw;
      }
      return String((x && x.phone) || 'عمليات نقدية (بدون عميل)').trim();
    }

    // All-time debt & last payment/activity maps (for accurate aging & churn!)
    var shopDebtMap = {}, shopOldestUnpaid = {}, shopLastSaleAll = {}, shopFirstSaleAll = {}, shopAllCnt = {}, shopAllRev = {}, shopLastPay = {};
    customers.forEach(function (c) { if (c && c.id) shopDebtMap[c.id] = 0; });
    allSales.forEach(function (s) {
      if (!s || !s.cid || (effCo !== '__all' && coOf(s) !== effCo)) return;
      var t = n(s.date), lr = n(s.qty) * n(s.price) - n(s.disc);
      if (s.credit) {
        shopDebtMap[s.cid] = (shopDebtMap[s.cid] || 0) + n(s.qty) * n(s.price);
        if (!shopOldestUnpaid[s.cid] || t < shopOldestUnpaid[s.cid]) shopOldestUnpaid[s.cid] = t;
      }
      if (!shopFirstSaleAll[s.cid] || t < shopFirstSaleAll[s.cid]) shopFirstSaleAll[s.cid] = t;
      if (!shopLastSaleAll[s.cid] || t > shopLastSaleAll[s.cid]) shopLastSaleAll[s.cid] = t;
      shopAllCnt[s.cid] = (shopAllCnt[s.cid] || 0) + 1;
      shopAllRev[s.cid] = (shopAllRev[s.cid] || 0) + lr;
    });
    allDbt.forEach(function (d) {
      if (!d || !d.cid || (effCo !== '__all' && coOf(d) !== effCo)) return;
      shopDebtMap[d.cid] = (shopDebtMap[d.cid] || 0) + n(d.amt);
      var t = n(d.date);
      if (n(d.amt) > 0 && (!shopOldestUnpaid[d.cid] || t < shopOldestUnpaid[d.cid])) shopOldestUnpaid[d.cid] = t;
    });
    allPay.forEach(function (p) {
      if (!p || !p.cid || (effCo !== '__all' && coOf(p) !== effCo)) return;
      shopDebtMap[p.cid] = (shopDebtMap[p.cid] || 0) - n(p.amt);
      var t = n(p.date);
      if (!shopLastPay[p.cid] || t > shopLastPay[p.cid]) shopLastPay[p.cid] = t;
    });

    var epFirstAll = {}, epLastAll = {}, epAllCnt = {}, epAllProf = {}, epLastPay = {}, epOldestDebt = {};
    allPt.forEach(function (x) {
      if (!x || x.type === 'trin' || x.type === 'tout' || (effCo !== '__all' && coOf(x) !== effCo)) return;
      var k = keyForPt(x), t = n(x.date);
      if (!epFirstAll[k] || t < epFirstAll[k]) epFirstAll[k] = t;
      if (!epLastAll[k] || t > epLastAll[k]) epLastAll[k] = t;
      epAllCnt[k] = (epAllCnt[k] || 0) + 1;
      epAllProf[k] = (epAllProf[k] || 0) + (n(x.fee) - n(x.cost));
      if (x.pid && (x.credit || x.pendCashOut)) {
        if (!epOldestDebt[x.pid] || t < epOldestDebt[x.pid]) epOldestDebt[x.pid] = t;
      }
    });
    allEpd.forEach(function (d) {
      if (!d || !d.pid || (effCo !== '__all' && coOf(d) !== effCo)) return;
      var t = n(d.date);
      if (d.dir !== 'out' && (!epOldestDebt[d.pid] || t < epOldestDebt[d.pid])) epOldestDebt[d.pid] = t;
    });
    allEpp.forEach(function (p) {
      if (!p || !p.pid || (effCo !== '__all' && coOf(p) !== effCo)) return;
      var t = n(p.date);
      if (!epLastPay[p.pid] || t > epLastPay[p.pid]) epLastPay[p.pid] = t;
    });

    // Build period-scoped unified customer map
    function inRange(x, a, b) { var t = n(x && x.date); return (a === 0 && STATE.range === 0) ? true : (t >= a && t < b); }
    var effWs = STATE.xf.ws || (STATE.wsF === 'all' ? '' : STATE.wsF);

    var uniMap = {};
    function ensureUni(key, name, phone, cid, pid, coId, ws, area) {
      if (!uniMap[key]) {
        uniMap[key] = {
          key: key, name: name || 'عميل', phone: phone || '', cid: cid || '', pid: pid || '',
          coIds: {}, ws: !!ws, dsc: 0, area: String(area || '').trim(),
          // Period shop
          sRev: 0, sCost: 0, sProfit: 0, sDisc: 0, sRet: 0, sInvs: {}, sItems: 0, sCnt: 0, sCreditRev: 0, sCashRev: 0, sTrfRev: 0, sLast: 0,
          sCats: {}, sProds: {}, sCashiers: {}, sPayModes: {},
          // Period e-pay
          eVol: 0, eFee: 0, eCost: 0, eProfit: 0, eCnt: 0, eLast: 0,
          byType: { wd: { n: 0, a: 0, p: 0 }, dep: { n: 0, a: 0, p: 0 }, trf: { n: 0, a: 0, p: 0 }, bill: { n: 0, a: 0, p: 0 } },
          eProvs: {}, eHours: {}, eDows: {},
          // Debt / balances (live)
          shopDebt: 0, shopDebtDays: 0, shopAge: '', shopLastPay: 0,
          epDue: 0, epPayable: 0, epPend: 0, epDebtDays: 0, epAge: '', epLastPay: 0,
          // All-time
          firstTs: 0, lastTs: 0, allSCnt: 0, allECnt: 0, allSRev: 0, allEProf: 0,
          isNewPeriod: false, isRetPeriod: false,
          timeline: []
        };
      }
      var u = uniMap[key];
      if (cid && !u.cid) u.cid = cid;
      if (pid && !u.pid) u.pid = pid;
      if (phone && !u.phone) u.phone = phone;
      if (name && (u.name === 'عميل' || u.name === 'عميل دفع' || !u.name)) u.name = name;
      if (coId) u.coIds[coId] = 1;
      if (ws) u.ws = true;
      if (area && !u.area) u.area = String(area).trim();
      return u;
    }

    // Seed registered customers & ep people
    customers.forEach(function (c) {
      if (!c || (effCo !== '__all' && coOf(c) !== effCo)) return;
      var k = keyForCust(c), u = ensureUni(k, c.name, c.phone, c.id, '', coOf(c), !!c.ws, c.area);
      u.dsc = Math.max(u.dsc, n(c.dsc));
      var dVal = r2(Math.max(0, n(shopDebtMap[c.id])));
      u.shopDebt += dVal;
      u.shopLastPay = Math.max(u.shopLastPay, shopLastPay[c.id] || 0);
      if (dVal > 0.5 && shopOldestUnpaid[c.id]) {
        var dd = Math.max(0, Math.floor((now - shopOldestUnpaid[c.id]) / DAY));
        if (dd > u.shopDebtDays) u.shopDebtDays = dd;
        u.shopAge = ageBucket(u.shopDebtDays);
      }
      u.allSCnt += shopAllCnt[c.id] || 0;
      u.allSRev += n(shopAllRev[c.id]);
      if (shopFirstSaleAll[c.id] && (!u.firstTs || shopFirstSaleAll[c.id] < u.firstTs)) u.firstTs = shopFirstSaleAll[c.id];
      if (shopLastSaleAll[c.id] && shopLastSaleAll[c.id] > u.lastTs) u.lastTs = shopLastSaleAll[c.id];
    });
    epList.forEach(function (e) {
      if (!e || (effCo !== '__all' && coOf(e) !== effCo)) return;
      var k = keyForEp(e), u = ensureUni(k, e.name, e.phone, '', e.id, coOf(e), false, e.area);
      var inf = epInfoSafe(e.id), nv = n(inf.net);
      if (nv > 0.5) {
        u.epDue += r2(nv);
        var od = epOldestDebt[e.id];
        if (od) {
          var dd = Math.max(0, Math.floor((now - od) / DAY));
          if (dd > u.epDebtDays) u.epDebtDays = dd;
          u.epAge = ageBucket(u.epDebtDays);
        }
      } else if (nv < -0.5) {
        u.epPayable += r2(Math.abs(nv));
      }
      u.epPend += r2(n(inf.pending) + n(inf.pendIn) + n(inf.pendOut));
      u.epLastPay = Math.max(u.epLastPay, epLastPay[e.id] || 0);
      u.allECnt += epAllCnt[k] || 0;
      u.allEProf += n(epAllProf[k]);
      if (epFirstAll[k] && (!u.firstTs || epFirstAll[k] < u.firstTs)) u.firstTs = epFirstAll[k];
      if (epLastAll[k] && epLastAll[k] > u.lastTs) u.lastTs = epLastAll[k];
    });

    // Global aggregates for charts (walk-in tracked separately!)
    var walkInRev = 0, walkInCnt = 0, payModeMap = {}, wsMix = { ws: { rev: 0, prof: 0, cnt: 0 }, rt: { rev: 0, prof: 0, cnt: 0 } };
    var epHourArr = new Array(24).fill(0), epDowArr = new Array(7).fill(0);
    var catAgg = {}, provAgg = {}, epTypeAgg = {};
    var biggestInv = null, invTotals = {};
    var labels = bucketOrder(R), growthMap = {};
    labels.forEach(function (l) { growthMap[l] = { label: l, newSet: {}, retSet: {} }; });

    // Process period sales
    var prevSaleRev = 0, prevPtProf = 0, prevActiveSet = {};
    allSales.forEach(function (s) {
      if (!s || (effCo !== '__all' && coOf(s) !== effCo)) return;
      if (STATE.br && (s.br || 'main') !== STATE.br) return;
      if (STATE.cashier && (s.u || '') !== STATE.cashier) return;
      var q = n(s.qty), lr = q * n(s.price) - n(s.disc), lprof = lr - q * n(s.cost);
      if (R.pa !== 0 && inRange(s, R.pa, R.pb)) {
        prevSaleRev += lr;
        if (s.cid && custById[s.cid]) prevActiveSet[keyForCust(custById[s.cid])] = 1;
        return;
      }
      if (!inRange(s, R.a, R.b)) return;
      var pr = s.pid ? prodById[s.pid] : null, cat = (pr && pr.cat) || s.cat || 'بدون فئة', pm = payModeOf(s);
      if (STATE.xf.cat && cat !== STATE.xf.cat) return;
      if (STATE.xf.payMode && pm !== STATE.xf.payMode) return;
      if (STATE.xf.bucket && bucketOf(s.date, R) !== STATE.xf.bucket) return;

      if (!s.cid || !custById[s.cid]) {
        if (!effWs || effWs === 'rt') { walkInRev += lr; walkInCnt++; }
        return;
      }
      var c = custById[s.cid], isWs = !!c.ws;
      if (effWs === 'ws' && !isWs) return;
      if (effWs === 'rt' && isWs) return;

      var k = keyForCust(c);
      if (STATE.xf.custKey && k !== STATE.xf.custKey) return;
      var u = ensureUni(k, c.name, c.phone, c.id, '', coOf(s), isWs, c.area);
      u.sRev += lr; u.sCost += q * n(s.cost); u.sProfit += lprof; u.sDisc += Math.max(0, n(s.disc));
      if (q < 0) u.sRet += Math.abs(lr);
      u.sItems += Math.max(0, q); u.sCnt++;
      var ivKey = s.iv || s.id; u.sInvs[ivKey] = (u.sInvs[ivKey] || 0) + lr;
      if (!invTotals[ivKey]) invTotals[ivKey] = { amt: 0, name: u.name, key: k, date: s.date, iv: ivKey };
      invTotals[ivKey].amt += lr;
      if (s.credit) u.sCreditRev += lr;
      else if (pm === 'محفظة/تحويل') u.sTrfRev += lr;
      else u.sCashRev += lr;
      u.sLast = Math.max(u.sLast, n(s.date));
      u.sCats[cat] = (u.sCats[cat] || 0) + lr;
      var pn = s.name || (pr && pr.name) || 'صنف';
      u.sProds[pn] = (u.sProds[pn] || 0) + Math.max(0, q);
      if (s.u) u.sCashiers[s.u] = (u.sCashiers[s.u] || 0) + lr;
      u.sPayModes[pm] = (u.sPayModes[pm] || 0) + lr;
      u.timeline.push({ ts: n(s.date), kind: 'sale', icon: q < 0 ? '↩️' : '🛒', text: (q < 0 ? 'مرتجع: ' : 'شراء: ') + pn + ' × ' + Math.abs(q), amt: lr, tone: q < 0 ? 'bad' : 'ok' });

      payModeMap[pm] = (payModeMap[pm] || 0) + lr;
      var wb = isWs ? wsMix.ws : wsMix.rt; wb.rev += lr; wb.prof += lprof; wb.cnt++;
      catAgg[cat] = (catAgg[cat] || 0) + lr;

      var bk = bucketOf(s.date, R);
      if (growthMap[bk]) {
        if (R.a > 0 && (shopFirstSaleAll[c.id] || n(s.date)) >= R.a && !(epFirstAll[k] && epFirstAll[k] < R.a)) growthMap[bk].newSet[k] = 1;
        else growthMap[bk].retSet[k] = 1;
      }
    });
    Object.keys(invTotals).forEach(function (ik) {
      if (!biggestInv || invTotals[ik].amt > biggestInv.amt) biggestInv = invTotals[ik];
    });

    // Process period e-pay transactions
    var epRecs = { biggestWd: null, biggestDep: null, biggestTrf: null };
    var sysEpProf = 0, unlinkedEpProf = 0, unlinkedEpVol = 0, unlinkedEpCnt = 0;
    allPt.forEach(function (x) {
      if (!x || x.type === 'trin' || x.type === 'tout' || (effCo !== '__all' && coOf(x) !== effCo)) return;
      var prof = n(x.fee) - n(x.cost), amt = n(x.amt), tk = nType(x.type || x.kind), pv = nProv(x.prov);
      var k = keyForPt(x);
      if (R.pa !== 0 && inRange(x, R.pa, R.pb)) {
        prevPtProf += prof;
        prevActiveSet[k] = 1;
        return;
      }
      if (!inRange(x, R.a, R.b)) return;
      if (STATE.xf.prov && pv !== STATE.xf.prov) return;
      if (STATE.xf.epType && tk !== STATE.xf.epType) return;
      if (STATE.xf.bucket && bucketOf(x.date, R) !== STATE.xf.bucket) return;
      if (STATE.xf.custKey && k !== STATE.xf.custKey) return;

      sysEpProf += prof;
      if (k === 'anon') {
        unlinkedEpProf += prof; unlinkedEpVol += amt; unlinkedEpCnt++;
        var bkA = bucketOf(x.date, R);
        if (tk === 'wd' && (!epRecs.biggestWd || amt > epRecs.biggestWd.amt)) epRecs.biggestWd = { amt: amt, name: 'عملية نقدية', prov: pv, date: x.date, key: '' };
        if (tk === 'dep' && (!epRecs.biggestDep || amt > epRecs.biggestDep.amt)) epRecs.biggestDep = { amt: amt, name: 'عملية نقدية', prov: pv, date: x.date, key: '' };
        if (tk === 'trf' && (!epRecs.biggestTrf || amt > epRecs.biggestTrf.amt)) epRecs.biggestTrf = { amt: amt, name: 'عملية نقدية', prov: pv, date: x.date, key: '' };
        provAgg[pv] = provAgg[pv] || { name: pv, vol: 0, prof: 0, n: 0, custs: {} };
        provAgg[pv].vol += amt; provAgg[pv].prof += prof; provAgg[pv].n++;
        var bktA = (tk === 'wd' || tk === 'dep' || tk === 'trf') ? tk : 'bill';
        epTypeAgg[bktA] = epTypeAgg[bktA] || { key: bktA, name: tLabel(bktA), vol: 0, prof: 0, n: 0 };
        epTypeAgg[bktA].vol += amt; epTypeAgg[bktA].prof += prof; epTypeAgg[bktA].n++;
        var dA = new Date(n(x.date));
        if (isFinite(dA.getHours())) epHourArr[dA.getHours()]++;
        if (isFinite(dA.getDay())) epDowArr[dA.getDay()]++;
        return;
      }

      var ep = x.pid ? epById[x.pid] : null;
      var u = ensureUni(k, nameForPt(x), x.phone || (ep && ep.phone) || '', '', x.pid || '', coOf(x), false, ep && ep.area);
      if (effWs === 'ws' && !u.ws) return;
      if (effWs === 'rt' && u.ws) return;

      var bkt = (tk === 'wd' || tk === 'dep' || tk === 'trf') ? tk : 'bill';
      u.eVol += amt; u.eFee += n(x.fee); u.eCost += n(x.cost); u.eProfit += prof; u.eCnt++;
      u.eLast = Math.max(u.eLast, n(x.date));
      u.byType[bkt].n++; u.byType[bkt].a += amt; u.byType[bkt].p += prof;
      u.eProvs[pv] = (u.eProvs[pv] || 0) + 1;
      var dObj = new Date(n(x.date)), hr = dObj.getHours(), dw = dObj.getDay();
      if (isFinite(hr)) { u.eHours[hr] = (u.eHours[hr] || 0) + 1; epHourArr[hr]++; }
      if (isFinite(dw)) { u.eDows[dw] = (u.eDows[dw] || 0) + 1; epDowArr[dw]++; }
      u.timeline.push({ ts: n(x.date), kind: 'epay', icon: '💳', text: tLabel(tk) + ' — ' + pv + (x.ref ? (' · ' + x.ref) : ''), amt: amt, sub: 'عمولة ' + money(x.fee) + (n(x.cost) ? (' − رسوم ' + money(x.cost)) : '') + ' = ' + money(prof), tone: prof >= 0 ? 'info' : 'bad' });

      if (tk === 'wd' && (!epRecs.biggestWd || amt > epRecs.biggestWd.amt)) epRecs.biggestWd = { amt: amt, name: u.name, prov: pv, date: x.date, key: k };
      if (tk === 'dep' && (!epRecs.biggestDep || amt > epRecs.biggestDep.amt)) epRecs.biggestDep = { amt: amt, name: u.name, prov: pv, date: x.date, key: k };
      if (tk === 'trf' && (!epRecs.biggestTrf || amt > epRecs.biggestTrf.amt)) epRecs.biggestTrf = { amt: amt, name: u.name, prov: pv, date: x.date, key: k };

      provAgg[pv] = provAgg[pv] || { name: pv, vol: 0, prof: 0, n: 0, custs: {} };
      provAgg[pv].vol += amt; provAgg[pv].prof += prof; provAgg[pv].n++; provAgg[pv].custs[k] = 1;
      epTypeAgg[bkt] = epTypeAgg[bkt] || { key: bkt, name: tLabel(bkt), vol: 0, prof: 0, n: 0 };
      epTypeAgg[bkt].vol += amt; epTypeAgg[bkt].prof += prof; epTypeAgg[bkt].n++;

      var bk = bucketOf(x.date, R);
      if (growthMap[bk]) {
        if (R.a > 0 && (epFirstAll[k] || n(x.date)) >= R.a && !(u.firstTs && u.firstTs < R.a)) growthMap[bk].newSet[k] = 1;
        else growthMap[bk].retSet[k] = 1;
      }
    });

    // Attach recent payments to timeline
    allPay.forEach(function (p) {
      if (!p || !p.cid || !custById[p.cid]) return;
      var k = keyForCust(custById[p.cid]);
      if (uniMap[k]) uniMap[k].timeline.push({ ts: n(p.date), kind: 'pay', icon: '📥', text: 'سداد دين محل', amt: n(p.amt), tone: 'ok' });
    });
    allEpp.forEach(function (p) {
      if (!p || !p.pid || !epById[p.pid]) return;
      var k = keyForEp(epById[p.pid]);
      if (uniMap[k]) uniMap[k].timeline.push({ ts: n(p.date), kind: 'pay', icon: '✅', text: 'سداد مديونية دفع', amt: n(p.amt), tone: 'ok' });
    });

    // Finalize every unified customer record (RFM, segment, LTV, averages, search)
    var allList = Object.keys(uniMap).map(function (k) {
      var u = uniMap[k];
      u.invCount = Object.keys(u.sInvs).length;
      u.totalOps = u.invCount + u.eCnt;
      u.totalRev = r2(u.sRev + u.eFee);
      u.ltv = r2(u.sProfit + u.eProfit);
      u.aov = u.invCount > 0 ? r2(u.sRev / u.invCount) : 0;
      u.per1k = u.eVol > 0 ? r2(u.eProfit / u.eVol * 1000) : 0;
      u.avgOp = u.eCnt > 0 ? r2(u.eVol / u.eCnt) : 0;
      u.totalDebt = r2(u.shopDebt + u.epDue);
      u.maxDebtDays = Math.max(u.shopDebtDays, u.epDebtDays);
      u.age = u.totalDebt > 0.5 ? ageBucket(u.maxDebtDays) : '';
      u.svcCount = Object.keys(u.byType).filter(function (tk) { return u.byType[tk].n > 0; }).length;
      u.lastPeriodTs = Math.max(u.sLast, u.eLast);
      u.lastAnyTs = Math.max(u.lastPeriodTs, u.lastTs);
      u.daysSince = u.lastAnyTs ? Math.max(0, Math.floor((now - u.lastAnyTs) / DAY)) : null;
      u.daysSinceSale = u.sLast ? Math.max(0, Math.floor((now - u.sLast) / DAY)) : (u.cid && shopLastSaleAll[u.cid] ? Math.max(0, Math.floor((now - shopLastSaleAll[u.cid]) / DAY)) : null);
      u.daysSinceEp = u.eLast ? Math.max(0, Math.floor((now - u.eLast) / DAY)) : (epLastAll[k] ? Math.max(0, Math.floor((now - epLastAll[k]) / DAY)) : null);
      u.topCat = Object.keys(u.sCats).sort(function (a, b) { return u.sCats[b] - u.sCats[a]; })[0] || '—';
      u.topProd = Object.keys(u.sProds).sort(function (a, b) { return u.sProds[b] - u.sProds[a]; })[0] || '—';
      u.topProv = Object.keys(u.eProvs).sort(function (a, b) { return u.eProvs[b] - u.eProvs[a]; })[0] || '—';
      u.topPayMode = Object.keys(u.sPayModes).sort(function (a, b) { return u.sPayModes[b] - u.sPayModes[a]; })[0] || '—';
      u.topCashier = Object.keys(u.sCashiers).sort(function (a, b) { return u.sCashiers[b] - u.sCashiers[a]; })[0] || '—';
      var pkH = Object.keys(u.eHours).sort(function (a, b) { return u.eHours[b] - u.eHours[a]; })[0];
      u.peakHr = pkH != null ? ((+pkH < 10 ? '0' + pkH : pkH) + ':00') : '—';
      var hasShop = u.sCnt > 0 || u.allSCnt > 0, hasEp = u.eCnt > 0 || u.allECnt > 0;
      u.segment = (hasShop && hasEp) ? 'gold' : (hasEp ? 'epOnly' : (hasShop ? 'shopOnly' : (u.pid && !u.cid ? 'epOnly' : 'shopOnly')));
      u.periodSeg = (u.sCnt > 0 && u.eCnt > 0) ? 'gold' : (u.eCnt > 0 ? 'epOnly' : (u.sCnt > 0 ? 'shopOnly' : 'idle'));
      if (u.totalOps > 0) {
        if (R.a > 0 && u.firstTs && u.firstTs >= R.a) u.isNewPeriod = true;
        else u.isRetPeriod = true;
      }
      u.timeline.sort(function (a, b) { return b.ts - a.ts; });
      u.timeline = u.timeline.slice(0, 12);
      return u;
    });

    // Compute dynamic averages for RFM scoring
    var activeRaw = allList.filter(function (u) { return u.totalOps > 0; });
    var avgLtv = activeRaw.length ? sum(activeRaw, function (u) { return Math.max(0, u.ltv); }) / activeRaw.length : 0;
    var avgEpVol = activeRaw.filter(function (u) { return u.eVol > 0; }).length
      ? sum(activeRaw, function (u) { return u.eVol; }) / activeRaw.filter(function (u) { return u.eVol > 0; }).length : 0;

    allList.forEach(function (u) {
      if (u.eVol >= Math.max(100, avgEpVol) && (u.eProfit < 0 || (u.eCnt > 0 && u.per1k < 2.5))) u.rfm = 'drain';
      else if (u.totalOps >= 2 && u.ltv >= Math.max(1, avgLtv * 1.1) && u.daysSince != null && u.daysSince <= 14) u.rfm = 'champion';
      else if (u.isNewPeriod && u.daysSince != null && u.daysSince <= 14) u.rfm = 'rising';
      else if (u.totalOps >= 2 && u.daysSince != null && u.daysSince <= 21 && u.ltv >= 0) u.rfm = 'loyal';
      else if ((u.allSCnt + u.allECnt) >= 2 && u.daysSince != null && u.daysSince >= 14) u.rfm = 'atrisk';
      else if (u.daysSince == null || u.daysSince >= 30 || u.totalOps === 0) u.rfm = 'dormant';
      else u.rfm = 'loyal';
    });

    // Apply Source / RFM / Age / Search filters for display lists
    var effArea = STATE.xf.area || STATE.area || '';
    function matchGlobalFilters(u, skip) {
      if (STATE.src !== 'all' && u.segment !== STATE.src) return false;
      if (skip !== 'area' && effArea && (u.area || 'غير محددة') !== effArea) return false;
      if (skip !== 'rfm' && STATE.xf.rfm && u.rfm !== STATE.xf.rfm) return false;
      if (skip !== 'age' && STATE.xf.age && u.age !== STATE.xf.age) return false;
      if (qNorm) {
        var hay = (u.name + ' ' + (u.area || '') + ' ' + u.phone + ' ' + u.topProv + ' ' + u.topCat).toLowerCase();
        if (hay.indexOf(qNorm) === -1) return false;
      }
      return true;
    }

    var rfmCounts = { champion: 0, loyal: 0, rising: 0, atrisk: 0, drain: 0, dormant: 0 };
    var segCounts = { gold: 0, shopOnly: 0, epOnly: 0 };
    allList.forEach(function (u) {
      if (matchGlobalFilters(u, 'rfm')) rfmCounts[u.rfm] = (rfmCounts[u.rfm] || 0) + 1;
      if (matchGlobalFilters(u, '')) segCounts[u.segment] = (segCounts[u.segment] || 0) + 1;
    });

    var filtered = allList.filter(function (u) { return matchGlobalFilters(u, ''); });
    var activeCusts = filtered.filter(function (u) { return u.totalOps > 0; });
    var salesCusts = filtered.filter(function (u) { return u.sCnt > 0 || u.shopDebt > 0.5; });
    var epCusts = filtered.filter(function (u) { return u.eCnt > 0 || u.epDue > 0.5 || u.epPayable > 0.5; });

    // Sales sort
    var salesSorted = salesCusts.slice().sort(function (a, b) {
      if (STATE.salesSort === 'profit') return b.sProfit - a.sProfit;
      if (STATE.salesSort === 'invs') return b.invCount - a.invCount;
      if (STATE.salesSort === 'debt') return b.shopDebt - a.shopDebt;
      if (STATE.salesSort === 'disc') return b.sDisc - a.sDisc;
      if (STATE.salesSort === 'last') return (a.daysSinceSale == null ? 9999 : a.daysSinceSale) - (b.daysSinceSale == null ? 9999 : b.daysSinceSale);
      return b.sRev - a.sRev;
    });
    // E-pay sort
    var epSorted = epCusts.slice().sort(function (a, b) {
      if (STATE.epSort === 'vol') return b.eVol - a.eVol;
      if (STATE.epSort === 'per1k') return b.per1k - a.per1k;
      if (STATE.epSort === 'cnt') return b.eCnt - a.eCnt;
      if (STATE.epSort === 'wd') return b.byType.wd.a - a.byType.wd.a;
      if (STATE.epSort === 'dep') return b.byType.dep.a - a.byType.dep.a;
      if (STATE.epSort === 'due') return b.epDue - a.epDue;
      if (STATE.epSort === 'last') return (a.daysSinceEp == null ? 9999 : a.daysSinceEp) - (b.daysSinceEp == null ? 9999 : b.daysSinceEp);
      return b.eProfit - a.eProfit;
    });
    var uniSorted = filtered.slice().sort(function (a, b) { return b.ltv - a.ltv; });

    // KPI Totals
    var totLtv = r2(sum(activeCusts, function (u) { return u.ltv; }));
    var totSRev = r2(sum(salesCusts, function (u) { return u.sRev; }));
    var totSProf = r2(sum(salesCusts, function (u) { return u.sProfit; }));
    var totSInvs = sum(salesCusts, function (u) { return u.invCount; });
    var totSDisc = r2(sum(salesCusts, function (u) { return u.sDisc; }));
    var totSDebt = r2(sum(filtered, function (u) { return u.shopDebt; }));
    var totEVol = r2(sum(epCusts, function (u) { return u.eVol; }));
    var totEProf = r2(sum(epCusts, function (u) { return u.eProfit; }));
    var totECnt = sum(epCusts, function (u) { return u.eCnt; });
    var totEDue = r2(sum(filtered, function (u) { return u.epDue; }));
    var totEPayable = r2(sum(filtered, function (u) { return u.epPayable; }));
    var totDebt = r2(totSDebt + totEDue);
    var overdue30 = filtered.filter(function (u) { return u.totalDebt > 0.5 && u.maxDebtDays > 30; });
    var overdue30Amt = r2(sum(overdue30, function (u) { return u.totalDebt; }));
    var newCnt = activeCusts.filter(function (u) { return u.isNewPeriod; }).length;
    var retCnt = activeCusts.filter(function (u) { return u.isRetPeriod; }).length;
    var retRate = activeCusts.length ? r2(retCnt / activeCusts.length * 100) : 0;
    var avgFreq = activeCusts.length ? r2(sum(activeCusts, function (u) { return u.totalOps; }) / activeCusts.length) : 0;
    var avgAov = totSInvs > 0 ? r2(totSRev / totSInvs) : 0;
    var epPer1k = totEVol > 0 ? r2(totEProf / totEVol * 1000) : 0;
    var goldRate = filtered.length ? r2(segCounts.gold / filtered.length * 100) : 0;

    // Cross-Sell Opportunities
    var crossShopToEp = filtered.filter(function (u) { return u.sCnt > 0 && u.allECnt === 0; }).sort(function (a, b) { return b.sRev - a.sRev; }).slice(0, 8);
    var crossEpToShop = filtered.filter(function (u) { return u.eCnt > 0 && u.allSCnt === 0; }).sort(function (a, b) { return b.eVol - a.eVol; }).slice(0, 8);

    // Pareto 80/20 on unified positive LTV
    var posLtv = activeCusts.filter(function (u) { return u.ltv > 0; }).sort(function (a, b) { return b.ltv - a.ltv; });
    var posSum = Math.max(0.01, sum(posLtv, function (u) { return u.ltv; }));
    var cum = 0, count80 = 0;
    var pareto = posLtv.slice(0, 12).map(function (u) {
      cum += u.ltv;
      var cp = r2(cum / posSum * 100);
      if (!count80 && cp >= 80) count80 = posLtv.indexOf(u) + 1;
      return { name: u.name, ltv: r2(u.ltv), cumPct: cp, key: u.key };
    });
    if (!count80) count80 = posLtv.length;
    var top1Share = posLtv[0] ? r2(posLtv[0].ltv / posSum * 100) : 0;
    var top3Share = r2(sum(posLtv.slice(0, 3), function (u) { return u.ltv; }) / posSum * 100);
    var top5Share = r2(sum(posLtv.slice(0, 5), function (u) { return u.ltv; }) / posSum * 100);

    // AR Aging (unified + shop)
    var agingShop = { '0-7': 0, '8-30': 0, '31-60': 0, '60+': 0 };
    var agingUni = { '0-7': 0, '8-30': 0, '31-60': 0, '60+': 0 };
    filtered.forEach(function (u) {
      if (u.shopDebt > 0.5) agingShop[u.shopAge || '0-7'] += u.shopDebt;
      if (u.epDue > 0.5) agingUni[u.epAge || '0-7'] += u.epDue;
      if (u.shopDebt > 0.5) agingUni[u.shopAge || '0-7'] += u.shopDebt;
    });

    // Churn Radars
    var churnShop = filtered.filter(function (u) { return u.allSCnt >= 2 && u.daysSinceSale != null && u.daysSinceSale >= 14; }).sort(function (a, b) { return b.allSRev - a.allSRev; }).slice(0, 12);
    var churnEp = filtered.filter(function (u) { return u.allECnt >= 2 && u.daysSinceEp != null && u.daysSinceEp >= 10; }).sort(function (a, b) { return b.allEProf - a.allEProf; }).slice(0, 12);

    // Debt Risk Table
    var debtRows = filtered.filter(function (u) { return u.totalDebt > 0.5; }).sort(function (a, b) { return b.totalDebt - a.totalDebt; }).slice(0, 25);

    // Multi-Company Customer Comparison
    var compRows = cos.map(function (c, i) {
      var cSet = {}, csRev = 0, csProf = 0, ceVol = 0, ceProf = 0, csCnt = 0, ceCnt = 0, cShopCust = {}, cEpCust = {}, cRet = 0;
      allSales.forEach(function (s) {
        if (!s || coOf(s) !== c.id || !inRange(s, R.a, R.b) || !s.cid || !custById[s.cid]) return;
        var k = keyForCust(custById[s.cid]), lr = n(s.qty) * n(s.price) - n(s.disc);
        csRev += lr; csProf += lr - n(s.qty) * n(s.cost); csCnt++; cSet[k] = 1; cShopCust[k] = 1;
      });
      allPt.forEach(function (x) {
        if (!x || coOf(x) !== c.id || !inRange(x, R.a, R.b)) return;
        var k = keyForPt(x);
        ceVol += n(x.amt); ceProf += n(x.fee) - n(x.cost); ceCnt++; cSet[k] = 1; cEpCust[k] = 1;
      });
      var totalCust = Object.keys(cSet).length;
      var goldCnt = Object.keys(cShopCust).filter(function (k) { return cEpCust[k]; }).length;
      Object.keys(cSet).forEach(function (k) { if (prevActiveSet[k]) cRet++; });
      var cDebt = 0;
      customers.filter(function (cu) { return cu && coOf(cu) === c.id; }).forEach(function (cu) { cDebt += Math.max(0, n(shopDebtMap[cu.id])); });
      epList.filter(function (ep) { return ep && coOf(ep) === c.id; }).forEach(function (ep) { cDebt += Math.max(0, n(epInfoSafe(ep.id).net)); });
      var ltv = r2(csProf + ceProf);
      return {
        id: c.id, name: c.name || 'شركة', color: safeHex(c.color, PALETTES.emerald.series[i % 6]),
        custCnt: totalCust, shopCustCnt: Object.keys(cShopCust).length, epCustCnt: Object.keys(cEpCust).length, goldCnt: goldCnt,
        sRev: r2(csRev), eVol: r2(ceVol), eProf: r2(ceProf), ltv: ltv, debt: r2(cDebt),
        avgLtv: totalCust > 0 ? r2(ltv / totalCust) : 0, retRate: totalCust > 0 ? r2(cRet / totalCust * 100) : 0, share: 0
      };
    });
    var totCompLtv = Math.max(0.01, sum(compRows, function (c) { return Math.max(0, c.ltv); }));
    compRows.forEach(function (c) { c.share = r2(Math.max(0, c.ltv) / totCompLtv * 100); });

    // Customer Health Score (0-100)
    var debtRatio = (totSRev + totEVol * 0.05) > 0 ? (overdue30Amt / Math.max(1, totSRev + totEVol * 0.05)) : 0;
    var activeRatio = filtered.length > 0 ? (activeCusts.length / filtered.length) : 0;
    var healthScore = Math.round(Math.max(0, Math.min(100,
      (activeRatio * 30) +
      ((retRate / 100) * 30) +
      (Math.min(1, goldRate / 35) * 20) +
      (Math.max(0, 1 - debtRatio) * 20)
    )));

    // Sales & E-pay records
    var salesByRev = salesCusts.slice().sort(function (a, b) { return b.sRev - a.sRev; });
    var salesByProf = salesCusts.slice().sort(function (a, b) { return b.sProfit - a.sProfit; });
    var salesByDebt = salesCusts.slice().sort(function (a, b) { return b.shopDebt - a.shopDebt; });
    var salesByDisc = salesCusts.slice().sort(function (a, b) { return (b.sDisc + b.sRet) - (a.sDisc + a.sRet); });
    var cshPerf = {};
    salesCusts.forEach(function (u) { Object.keys(u.sCashiers).forEach(function (cs) { cshPerf[cs] = (cshPerf[cs] || 0) + u.sCashiers[cs]; }); });
    var topCashier = Object.keys(cshPerf).sort(function (a, b) { return cshPerf[b] - cshPerf[a]; })[0] || '—';
    var salesRecords = {
      topBuyer: salesByRev[0] || null, topProf: salesByProf[0] || null, biggestInv: biggestInv,
      topDebtor: salesByDebt[0] && salesByDebt[0].shopDebt > 0 ? salesByDebt[0] : null,
      topDisc: salesByDisc[0] && (salesByDisc[0].sDisc + salesByDisc[0].sRet) > 0 ? salesByDisc[0] : null,
      topCashier: topCashier, topCashierAmt: r2(cshPerf[topCashier] || 0)
    };
    var epByVol = epCusts.slice().sort(function (a, b) { return b.eVol - a.eVol; });
    var epByProf = epCusts.slice().sort(function (a, b) { return b.eProfit - a.eProfit; });
    var epByCnt = epCusts.slice().sort(function (a, b) { return b.eCnt - a.eCnt; });
    var epByDue = epCusts.slice().sort(function (a, b) { return b.epDue - a.epDue; });
    var epBySvc = epCusts.slice().sort(function (a, b) { return b.svcCount - a.svcCount || b.eProfit - a.eProfit; });
    var epDrain = epCusts.filter(function (u) { return u.eCnt > 0; }).sort(function (a, b) { return a.per1k - b.per1k; })[0] || null;
    // Region / Area breakdown (all regions across customers & ep)
    var areaSet = {}, areaAgg = {};
    allList.forEach(function (u) {
      var ak = u.area || 'غير محددة';
      if (u.area) areaSet[u.area] = 1;
      if (!matchGlobalFilters(u, 'area')) return;
      if (!areaAgg[ak]) areaAgg[ak] = { name: ak, custs: 0, active: 0, sRev: 0, eVol: 0, ltv: 0, debt: 0 };
      var ao = areaAgg[ak]; ao.custs++; if (u.totalOps > 0) ao.active++; ao.sRev += u.sRev; ao.eVol += u.eVol; ao.ltv += u.ltv; ao.debt += u.totalDebt;
    });
    var areaOpts = Object.keys(areaSet).sort();
    var areaRows = Object.keys(areaAgg).map(function (k) { return areaAgg[k]; }).sort(function (a, b) { return b.ltv - a.ltv || b.custs - a.custs; }).slice(0, 10);

    // Best & Worst E-Pay Leaderboards (Withdraw / Deposit / Transfer / Total Volume)
    function mkLb(arr, amtFn) {
      var act = arr.slice();
      var best = act.slice().sort(function (a, b) { return amtFn(b) - amtFn(a); }).slice(0, 5);
      var worst = act.slice().sort(function (a, b) { return amtFn(a) - amtFn(b); }).slice(0, 5);
      return { best: best, worst: worst, count: act.length };
    }
    var epLeaderboards = {
      wd: mkLb(epCusts.filter(function (u) { return u.byType.wd.n > 0; }), function (u) { return u.byType.wd.a; }),
      dep: mkLb(epCusts.filter(function (u) { return u.byType.dep.n > 0; }), function (u) { return u.byType.dep.a; }),
      trf: mkLb(epCusts.filter(function (u) { return u.byType.trf.n > 0; }), function (u) { return u.byType.trf.a; }),
      vol: mkLb(epCusts.filter(function (u) { return u.eVol > 0; }), function (u) { return u.eVol; }),
      worstMargin: epCusts.filter(function (u) { return u.eCnt > 0; }).sort(function (a, b) { return a.per1k - b.per1k; }).slice(0, 5)
    };

    var epRecords = {
      topVol: epByVol[0] || null, topProf: epByProf[0] || null, drain: epDrain,
      topCnt: epByCnt[0] || null, topDue: epByDue[0] && epByDue[0].epDue > 0 ? epByDue[0] : null,
      topMulti: epBySvc[0] && epBySvc[0].svcCount > 0 ? epBySvc[0] : null,
      biggestWd: epRecs.biggestWd, biggestDep: epRecs.biggestDep, biggestTrf: epRecs.biggestTrf
    };

    var growthSeries = labels.map(function (l) {
      return { label: l, newN: Object.keys(growthMap[l].newSet).length, retN: Object.keys(growthMap[l].retSet).length };
    });
    var provRows = Object.keys(provAgg).map(function (k) { var o = provAgg[k]; return { name: o.name, vol: r2(o.vol), prof: r2(o.prof), n: o.n, custN: Object.keys(o.custs).length }; }).sort(function (a, b) { return b.prof - a.prof; });
    var epTypeRows = Object.keys(epTypeAgg).map(function (k) { return epTypeAgg[k]; }).sort(function (a, b) { return b.vol - a.vol; });
    var catRows = Object.keys(catAgg).map(function (k) { return { name: k, rev: r2(catAgg[k]) }; }).sort(function (a, b) { return b.rev - a.rev; }).slice(0, 8);
    var payModeRows = Object.keys(payModeMap).map(function (k) { return { name: k, rev: r2(payModeMap[k]) }; }).sort(function (a, b) { return b.rev - a.rev; });

    // Deltas vs previous period
    var prevActiveN = Object.keys(prevActiveSet).length;
    var activeDelta = prevActiveN > 0 ? r2((activeCusts.length - prevActiveN) / prevActiveN * 100) : null;
    var totLtvPrev = r2(prevPtProf); // partial proxy only for display when prev > 0
    var ltvDelta = null;

    // Auto Playbook & Analyst Story
    var actions = [];
    if (crossShopToEp.length) actions.push('🌟 حوّل ' + crossShopToEp.length + ' عميل بيع منتظم لاستخدام الدفع الإلكتروني (أكبرهم: ' + crossShopToEp[0].name + ').');
    if (crossEpToShop.length) actions.push('🛍️ اعرض خصم ترحيبي على ' + crossEpToShop.length + ' عميل دفع نشط لتجربة الشراء من المحل.');
    if (churnEp.length) actions.push('🔕 تواصل فوراً مع ' + churnEp.length + ' عميل دفع VIP متوقف (+10 يوم).');
    if (churnShop.length) actions.push('🛒 استعد ' + churnShop.length + ' عميل بيع متوقف (+14 يوم) برسالة عرض واتساب.');
    if (overdue30.length) actions.push('⏳ حصّل ' + money(overdue30Amt) + ' مديونيات متأخرة أكثر من 30 يوم من ' + overdue30.length + ' عميل.');
    if (top1Share > 35) actions.push('🎯 قلّل مخاطرة التركّز: أعلى عميل يمثل ' + pct(top1Share) + ' من صافي أرباح العملاء.');
    if (!actions.length) actions.push('✅ قاعدة عملائك متوازنة ومستقرة — حافظ على سرعة المتابعة والخدمة.');

    var story = 'لديك ' + ar(activeCusts.length) + ' عميل نشط خلال ' + R.label +
      ' (ذهب مشترك: ' + ar(segCounts.gold) + ' · احتفاظ: ' + pct(retRate) + '). ' +
      'إجمالي قيمة العملاء (LTV): ' + money(totLtv) + ' ' +
      '(مبيعات محل مسجّلة ' + moneyShort(totSRev) + ' + حركة دفع ' + moneyShort(totEVol) + '). ' +
      'أكبر ' + ar(count80) + ' عميل يصنعون 80% من الأرباح، وصحة القاعدة ' + healthScore + '/100.';

    var dupPhoneCount = Object.keys(dupPhones).length;
    var recon = {
      sysEpProf: r2(sysEpProf),
      linkedEpProf: r2(totEProf),
      unlinkedEpProf: r2(unlinkedEpProf),
      unlinkedEpVol: r2(unlinkedEpVol),
      unlinkedEpCnt: unlinkedEpCnt,
      diff: r2(sysEpProf - (totEProf + unlinkedEpProf)),
      dupPhoneCount: dupPhoneCount,
      dupPhones: dupPhones
    };

    return {
      R: R, cos: cos, brOpts: brOpts, cashierOpts: cashierOpts, effCo: effCo,
      allList: allList, filtered: filtered, activeCusts: activeCusts, uniSorted: uniSorted,
      salesCusts: salesCusts, salesSorted: salesSorted, epCusts: epCusts, epSorted: epSorted,
      segCounts: segCounts, rfmCounts: rfmCounts,
      totLtv: totLtv, totSRev: totSRev, totSProf: totSProf, totSInvs: totSInvs, totSDisc: totSDisc, totSDebt: totSDebt,
      totEVol: totEVol, totEProf: totEProf, totECnt: totECnt, totEDue: totEDue, totEPayable: totEPayable, totDebt: totDebt,
      overdue30: overdue30, overdue30Amt: overdue30Amt, walkInRev: r2(walkInRev), walkInCnt: walkInCnt,
      newCnt: newCnt, retCnt: retCnt, retRate: retRate, avgFreq: avgFreq, avgAov: avgAov, epPer1k: epPer1k, goldRate: goldRate,
      crossShopToEp: crossShopToEp, crossEpToShop: crossEpToShop,
      pareto: pareto, count80: count80, top1Share: top1Share, top3Share: top3Share, top5Share: top5Share,
      agingShop: agingShop, agingUni: agingUni, churnShop: churnShop, churnEp: churnEp, debtRows: debtRows,
      compRows: compRows, areaOpts: areaOpts, areaRows: areaRows, epLeaderboards: epLeaderboards, healthScore: healthScore, salesRecords: salesRecords, epRecords: epRecords,
      growthSeries: growthSeries, provRows: provRows, epTypeRows: epTypeRows, catRows: catRows, payModeRows: payModeRows,
      wsMix: wsMix, epHourArr: epHourArr, epDowArr: epDowArr,
      activeDelta: activeDelta, ltvDelta: ltvDelta, actions: actions, story: story,
      topLtvCust: uniSorted[0] || null,
      recon: recon
    };
  }

  /* ---------- UI Visual Helpers (Power BI Visual Studio Style) ---------- */
  function sparkSvg(vals, color) {
    var arr = (vals || []).slice(-14); if (arr.length < 2) return '';
    var W = 74, H = 26, pad = 2, min = Math.min.apply(null, arr), max = Math.max.apply(null, arr); if (max === min) max = min + 1;
    var pts = arr.map(function (v, i) { return (pad + (i / (arr.length - 1)) * (W - pad * 2)).toFixed(1) + ',' + (H - pad - ((v - min) / (max - min)) * (H - pad * 2)).toFixed(1); });
    var gid = 'csp' + String(color).replace(/[^a-z0-9]/gi, '');
    return '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" style="display:block;flex-shrink:0">' +
      '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="' + color + '" stop-opacity=".35"/><stop offset="100%" stop-color="' + color + '" stop-opacity="0"/></linearGradient></defs>' +
      '<polygon fill="url(#' + gid + ')" points="' + pad + ',' + (H - pad) + ' ' + pts.join(' ') + ' ' + (W - pad) + ',' + (H - pad) + '"/>' +
      '<polyline fill="none" stroke="' + color + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" points="' + pts.join(' ') + '"/></svg>';
  }
  function gaugeSvg(valPct, color, label) {
    var clamped = Math.max(0, Math.min(100, n(valPct)));
    var r = 34, cx = 44, cy = 44, circ = Math.PI * r, dash = (clamped / 100) * circ;
    return '<svg direction="ltr" width="96" height="58" viewBox="0 0 88 54" style="display:block;flex-shrink:0">' +
      '<path d="M ' + (cx - r) + ' ' + cy + ' A ' + r + ' ' + r + ' 0 0 1 ' + (cx + r) + ' ' + cy + '" fill="none" stroke="var(--cbi-bd)" stroke-width="8" stroke-linecap="round"/>' +
      '<path d="M ' + (cx - r) + ' ' + cy + ' A ' + r + ' ' + r + ' 0 0 1 ' + (cx + r) + ' ' + cy + '" fill="none" stroke="' + color + '" stroke-width="8" stroke-linecap="round" stroke-dasharray="' + dash.toFixed(1) + ' ' + circ.toFixed(1) + '" style="transition:stroke-dasharray .4s ease"/>' +
      '<text x="' + cx + '" y="' + (cy - 4) + '" text-anchor="middle" font-family="system-ui,Tahoma,Arial" font-size="13" font-weight="900" fill="' + color + '">' + Math.round(clamped) + (label || '') + '</text></svg>';
  }
  function kpiCard(title, val, sub, delta, color, icon, sparkVals) {
    var dHtml = delta == null ? '' : '<span style="font-size:10.5px;font-weight:700;white-space:nowrap;padding:2px 7px;border-radius:999px;background:' + hexToRgba(delta >= 0 ? '#10b981' : '#ef4444', 0.15) + ';color:' + (delta >= 0 ? '#10b981' : '#ef4444') + '">' + (delta >= 0 ? '▲' : '▼') + pct(Math.abs(delta)) + '</span>';
    return '<div class="cbi-kpi" style="--kc:' + color + ';--kc-soft:' + hexToRgba(color, 0.14) + '">' +
      '<div class="cbi-kpi-glow"></div>' +
      '<div style="position:relative;display:flex;justify-content:space-between;align-items:center;gap:6px">' +
      '<div style="display:flex;align-items:center;gap:7px;min-width:0"><span class="cbi-kpi-ico" style="background:' + hexToRgba(color, 0.18) + ';color:' + color + ';box-shadow:0 0 0 1px ' + hexToRgba(color, 0.25) + '">' + (icon || '👥') + '</span>' +
      '<small class="cbi-mut" style="font-size:11px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc2(title) + '</small></div>' + dHtml + '</div>' +
      '<div style="position:relative;display:flex;justify-content:space-between;align-items:end;gap:8px;margin-top:10px"><b class="cbi-num" style="font-size:21px;font-weight:900;letter-spacing:-0.02em;line-height:1.1;color:var(--cbi-tx);white-space:nowrap">' + val + '</b>' + (sparkVals ? sparkSvg(sparkVals, color) : '') + '</div>' +
      (sub ? '<div class="cbi-mut cbi-num" style="position:relative;font-size:10.5px;margin-top:6px;line-height:1.4">' + sub + '</div>' : '') + '</div>';
  }
  function hasAnyXf() {
    var x = STATE.xf;
    return !!(x.co || x.area || x.rfm || x.prov || x.cat || x.epType || x.payMode || x.ws || x.age || x.custKey || STATE.area || STATE.src !== 'all' || STATE.wsF !== 'all' || STATE.q);
  }
  function rfmBadge(tier) {
    var rm = rfmMeta(tier);
    return '<span style="background:' + hexToRgba(rm.color, 0.16) + ';color:' + rm.color + ';padding:2px 8px;border-radius:999px;font-size:10.5px;font-weight:700;white-space:nowrap">' + rm.label + '</span>';
  }
  function segBadge(seg) {
    var sm = segMeta(seg);
    return '<span style="background:' + hexToRgba(sm.color, 0.15) + ';color:' + sm.color + ';padding:2px 7px;border-radius:999px;font-size:10.5px;font-weight:700;white-space:nowrap">' + sm.label + '</span>';
  }

  /* ---------- Unified Customer 360° Profile Drawer (Escape-safe) ---------- */
  function openProfile(key) {
    var A = LAST || compute();
    var u = A.allList.find(function (x) { return x.key === key; });
    if (!u) return;
    var old = g('cbiProfOv'); if (old) old.remove();
    var P = activePalette(), rm = rfmMeta(u.rfm), sm = segMeta(u.segment);
    var ov = document.createElement('div');
    ov.id = 'cbiProfOv'; ov.className = 'ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
    ov.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(2,6,23,.70);display:flex;align-items:center;justify-content:center;padding:14px;backdrop-filter:blur(4px)';
    var wa = waHref(u.phone, 'أهلاً ' + u.name + ' 👋 شكراً لتعاملك الدائم معنا في ' + (S.shop || 'المحل') + '.');
    var maxBar = Math.max(1, u.sRev, u.eVol);
    var html = '<div style="background:' + P.card + ';color:' + P.tx + ';border:1px solid ' + P.bd + ';border-radius:18px;max-width:680px;width:100%;padding:18px;box-shadow:0 24px 60px rgba(0,0,0,.48);max-height:90vh;overflow:auto;font-variant-numeric:tabular-nums">' +
      '<div style="display:flex;justify-content:space-between;align-items:start;gap:10px;border-bottom:1px solid ' + P.bd + ';padding-bottom:10px">' +
      '<div><div style="font-size:18px;font-weight:900">👤 بروفايل العميل 360° — ' + esc2(dispName(u.name, 0)) + '</div>' +
      '<div style="font-size:12px;color:' + P.mut + ';margin-top:4px;display:flex;gap:6px;flex-wrap:wrap;align-items:center">' +
      '<span>' + esc2(dispPhone(u.phone)) + '</span>' + (u.area ? '<span style="background:' + hexToRgba('#06b6d4', 0.16) + ';color:#06b6d4;padding:2px 7px;border-radius:999px;font-size:10.5px;font-weight:700">📍 ' + esc2(u.area) + '</span>' : '') + segBadge(u.segment) + rfmBadge(u.rfm) +
      (u.ws ? '<span style="background:' + hexToRgba('#8b5cf6', 0.16) + ';color:#8b5cf6;padding:2px 7px;border-radius:999px;font-size:10.5px;font-weight:700">📦 عميل جملة</span>' : '') +
      (u.dsc > 0 ? '<span style="background:' + hexToRgba('#f59e0b', 0.16) + ';color:#f59e0b;padding:2px 7px;border-radius:999px;font-size:10.5px;font-weight:700">خصم ' + pct(u.dsc) + '</span>' : '') +
      '</div></div>' +
      '<button type="button" id="cbiProfClose" style="border:1px solid ' + P.bd + ';background:' + P.card2 + ';color:' + P.tx + ';border-radius:9px;padding:4px 10px;cursor:pointer;font-weight:700">✕</button></div>' +

      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin-top:12px">' +
      [['إجمالي الربح (LTV)', money(u.ltv), u.ltv >= 0 ? P.ok : P.bad],
       ['إجمالي المبيعات', money(u.sRev), P.pri],
       ['حركة الدفع', money(u.eVol), P.info],
       ['إجمالي المستحق لنا', money(u.totalDebt), u.totalDebt > 0 ? P.bad : P.ok]].map(function (k) {
        return '<div style="background:' + P.card2 + ';border:1px solid ' + P.bd + ';border-top:3px solid ' + k[2] + ';border-radius:12px;padding:9px 10px"><small style="color:' + P.mut + ';font-size:11px">' + k[0] + '</small><div style="font-size:16px;font-weight:900;color:' + k[2] + ';margin-top:2px">' + k[1] + '</div></div>';
      }).join('') + '</div>' +

      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:10px;margin-top:12px;font-size:12px">' +
      '<div style="background:' + P.card2 + ';border:1px solid ' + P.bd + ';border-radius:12px;padding:11px">' +
      '<b style="display:block;margin-bottom:6px;color:' + P.pri + '">🛒 ملخص البيع والمحل</b>' +
      [['عدد الفواتير', ar(u.invCount) + ' (' + ar(u.sItems) + ' قطعة)'],
       ['صافي ربح البيع', STATE.maskCost ? 'مخفي' : money(u.sProfit)],
       ['متوسط الفاتورة (AOV)', money(u.aov)],
       ['الخصومات / المرتجعات', money(u.sDisc) + ' / ' + money(u.sRet)],
       ['دين المحل', money(u.shopDebt) + (u.shopDebtDays ? ' (' + u.shopDebtDays + 'ي)' : '')],
       ['الأكثر شراءً', u.topProd + ' · ' + u.topCat],
       ['طريقة الدفع / الكاشير', u.topPayMode + ' · ' + u.topCashier],
       ['آخر فاتورة', u.daysSinceSale != null ? ('منذ ' + u.daysSinceSale + ' يوم') : '—']].map(function (r) {
        return '<div style="display:flex;justify-content:space-between;gap:8px;padding:4px 0;border-bottom:1px dashed ' + P.bd + '"><span style="color:' + P.mut + '">' + r[0] + '</span><b>' + esc2(r[1]) + '</b></div>';
      }).join('') + '</div>' +

      '<div style="background:' + P.card2 + ';border:1px solid ' + P.bd + ';border-radius:12px;padding:11px">' +
      '<b style="display:block;margin-bottom:6px;color:' + P.info + '">💳 ملخص الدفع الإلكتروني</b>' +
      [['عدد العمليات', ar(u.eCnt) + ' (' + u.svcCount + ' خدمات)'],
       ['صافي ربح الدفع', money(u.eProfit) + ' · ' + money(u.per1k) + '/1000ج'],
       ['سحب / إيداع', moneyShort(u.byType.wd.a) + ' / ' + moneyShort(u.byType.dep.a)],
       ['تحويل / فواتير', moneyShort(u.byType.trf.a) + ' / ' + moneyShort(u.byType.bill.a)],
       ['الرصيد (لنا / علينا)', money(u.epDue) + ' / ' + money(u.epPayable)],
       ['أكثر محفظة', u.topProv],
       ['ساعة الذروة', u.peakHr],
       ['آخر عملية دفع', u.daysSinceEp != null ? ('منذ ' + u.daysSinceEp + ' يوم') : '—']].map(function (r) {
        return '<div style="display:flex;justify-content:space-between;gap:8px;padding:4px 0;border-bottom:1px dashed ' + P.bd + '"><span style="color:' + P.mut + '">' + r[0] + '</span><b>' + esc2(r[1]) + '</b></div>';
      }).join('') + '</div></div>' +

      '<div style="margin-top:10px;background:' + P.card2 + ';border:1px solid ' + P.bd + ';border-radius:12px;padding:10px;font-size:11.5px">' +
      '<b>⚖️ توازن نشاط العميل (محل vs دفع)</b>' +
      '<div style="display:flex;gap:8px;align-items:center;margin-top:6px"><span style="width:65px;color:' + P.mut + '">مبيعات</span><div style="flex:1;height:8px;border-radius:999px;background:' + P.bd + ';overflow:hidden"><div style="width:' + Math.min(100, u.sRev / maxBar * 100).toFixed(1) + '%;height:100%;background:' + P.pri + ';border-radius:999px"></div></div><b style="width:76px;text-align:left">' + moneyShort(u.sRev) + '</b></div>' +
      '<div style="display:flex;gap:8px;align-items:center;margin-top:5px"><span style="width:65px;color:' + P.mut + '">حركة دفع</span><div style="flex:1;height:8px;border-radius:999px;background:' + P.bd + ';overflow:hidden"><div style="width:' + Math.min(100, u.eVol / maxBar * 100).toFixed(1) + '%;height:100%;background:' + P.info + ';border-radius:999px"></div></div><b style="width:76px;text-align:left">' + moneyShort(u.eVol) + '</b></div></div>' +

      '<div style="margin-top:10px;background:' + P.card2 + ';border:1px solid ' + P.bd + ';border-radius:12px;padding:10px;font-size:11.5px">' +
      '<b style="display:block;margin-bottom:5px">🕒 آخر الحركات الموحّدة</b>' +
      (u.timeline.length ? u.timeline.slice(0, 8).map(function (ev) {
        var c = ev.tone === 'bad' ? P.bad : ev.tone === 'info' ? P.info : P.ok;
        return '<div style="display:flex;justify-content:space-between;gap:8px;padding:4px 0;border-bottom:1px dashed ' + P.bd + '"><span>' + ev.icon + ' ' + esc2(ev.text) + ' <small style="color:' + P.mut + '">· ' + dtStr(ev.ts) + '</small></span><b style="color:' + c + '">' + money(ev.amt) + '</b></div>';
      }).join('') : '<div style="color:' + P.mut + '">لا توجد حركات مسجّلة.</div>') + '</div>' +

      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">' +
      (u.phone && !STATE.maskPhones ? '<a class="cbi-btn on" href="' + wa + '" target="_blank" rel="noopener" style="text-decoration:none;background:#10b981;border-color:#10b981;color:#fff;padding:7px 14px">📲 تواصل واتساب</a>' : '') +
      '<button type="button" id="cbiProfFilter" style="border:1px solid ' + P.pri + ';background:' + P.soft + ';color:' + P.pri + ';padding:7px 14px;border-radius:9px;cursor:pointer;font-weight:700;font-family:inherit">🔎 فلترة الداش بورد عليه</button>' +
      (u.pid ? '<button type="button" id="cbiProfEp" style="border:1px solid ' + P.bd + ';background:' + P.card2 + ';color:' + P.tx + ';padding:7px 14px;border-radius:9px;cursor:pointer;font-weight:700;font-family:inherit">📒 كشف حساب الدفع</button>' : '') +
      '</div></div>';
    ov.innerHTML = html;
    document.body.appendChild(ov);
    ov.onclick = function (e) { if (e.target === ov) ov.remove(); };
    g('cbiProfClose').onclick = function () { ov.remove(); };
    g('cbiProfFilter').onclick = function () { ov.remove(); STATE.xf.custKey = u.key; renderCbi(); };
    if (g('cbiProfEp')) g('cbiProfEp').onclick = function () { ov.remove(); if (typeof window.caOpenEpDetail === 'function') window.caOpenEpDetail(u.pid); };
  }

  /* ---------- Page Renderers ---------- */
  function renderOverviewPage(A, P) {
    var hCol = A.healthScore >= 75 ? P.ok : A.healthScore >= 50 ? P.warn : P.bad;
    var gSpk = A.growthSeries.map(function (g) { return g.newN + g.retN; });
    var rSpk = A.growthSeries.map(function (g) { return g.retN; });

    var h = '<div class="cbi-grid-kpi">' +
      kpiCard('العملاء النشطين (موحّد)', ar(A.activeCusts.length), 'من إجمالي ' + ar(A.filtered.length) + ' عميل مسجّل', A.activeDelta, P.pri, '👥', gSpk) +
      kpiCard('إجمالي قيمة العملاء (LTV)', money(A.totLtv), 'ربح بيع ' + moneyShort(A.totSProf) + ' + دفع ' + moneyShort(A.totEProf), A.ltvDelta, A.totLtv >= 0 ? P.ok : P.bad, '💎') +
      kpiCard('عملاء ذهب (بيع + دفع)', ar(A.segCounts.gold), 'نسبة الدمج ' + pct(A.goldRate) + ' · فرصة cross-sell: ' + ar(A.crossShopToEp.length + A.crossEpToShop.length), null, '#f59e0b', '🌟') +
      kpiCard('نسبة الاحتفاظ والعودة', pct(A.retRate), 'عائدون: ' + ar(A.retCnt) + ' · جدد: ' + ar(A.newCnt), null, '#2563eb', '🔁', rSpk) +
      kpiCard('إجمالي المستحقات (محل+دفع)', money(A.totDebt), 'متأخر +30ي: ' + money(A.overdue30Amt) + ' (' + A.overdue30.length + ')', null, A.overdue30.length ? P.bad : P.warn, '⏳') +
      kpiCard('متوسط التكرار & الفاتورة', ar(A.avgFreq) + ' حركة/عميل', 'متوسط فاتورة البيع: ' + money(A.avgAov), null, '#8b5cf6', '🛒') +
      '</div>';

    h += '<div class="cbi-grid-2">' +
      '<div class="cbi-card cbi-anim" style="border-right:4px solid var(--cbi-acc);background:linear-gradient(120deg,var(--cbi-card) 30%,var(--cbi-soft) 100%)"><b style="font-size:13px">🧠 قراءة محلل البيانات</b><div style="font-size:12.5px;margin-top:6px;line-height:1.75">' + esc2(A.story) + '</div></div>' +
      '<div class="cbi-card cbi-anim" style="border-right:4px solid ' + hCol + ';display:flex;align-items:center;gap:14px;justify-content:space-between;flex-wrap:wrap">' +
      '<div style="flex:1;min-width:170px"><b style="font-size:13px">💚 مؤشر صحة قاعدة العملاء</b>' +
      '<div class="cbi-mut cbi-num" style="font-size:11.5px;margin-top:5px;line-height:1.65">نشاط: <b>' + pct(A.filtered.length ? A.activeCusts.length / A.filtered.length * 100 : 0) + '</b> · عودة: <b>' + pct(A.retRate) + '</b><br>أبطال VIP: <b>' + ar(A.rfmCounts.champion) + '</b> · بحاجة تنشيط: <b style="color:' + P.warn + '">' + ar(A.rfmCounts.atrisk) + '</b><br>تركّز أكبر عميل: <b style="color:' + (A.top1Share > 35 ? P.bad : P.ok) + '">' + pct(A.top1Share) + '</b></div></div>' +
      gaugeSvg(A.healthScore, hCol, '/100') + '</div></div>';

    h += '<div class="cbi-grid-2">' +
      '<div class="cbi-card"><div style="display:flex;justify-content:space-between;align-items:center"><b>🎯 شرائح RFM للعملاء <small class="cbi-mut" style="font-weight:400">(اضغط للفلترة)</small></b><button class="cbi-btn" id="cbiRfmMode" style="padding:2px 8px;font-size:11px">' + (STATE.rfmChartMode === 'bar' ? '◔ دائري' : '▐ أعمدة') + '</button></div><div class="cbi-ch"><canvas id="cbiRfmCh"></canvas></div></div>' +
      '<div class="cbi-card"><b>📈 نمو العملاء: جدد vs عائدين</b><div class="cbi-ch"><canvas id="cbiGrowthCh"></canvas></div></div></div>';

    h += '<div class="cbi-grid-2">' +
      '<div class="cbi-card"><b>⚖️ تركّز الربح Pareto 80/20 <small class="cbi-mut" style="font-weight:400">(أكبر ' + A.count80 + ' عميل = 80%)</small></b><div class="cbi-ch"><canvas id="cbiParetoCh"></canvas></div></div>' +
      '<div class="cbi-card"><b>🏆 أعلى 10 عملاء قيمة (LTV) <small class="cbi-mut" style="font-weight:400">(اضغط لبروفايل 360°)</small></b><div class="cbi-ch"><canvas id="cbiTopLtvCh"></canvas></div></div></div>';

    // Companies Customer Matrix
    h += '<div class="cbi-card" style="margin-bottom:10px"><b>🏢 مقارنة الشركات من منظور العملاء <small class="cbi-mut" style="font-weight:400">(اضغط على الشركة للفلترة)</small></b>' +
      '<div class="cbi-grid-2" style="margin-bottom:0;margin-top:6px"><div class="cbi-ch" style="height:215px"><canvas id="cbiCompCh"></canvas></div>' +
      '<div class="cbi-tw"><table><thead><tr><th>الشركة</th><th>عملاء</th><th>ذهب</th><th>مبيعات</th><th>ربح دفع</th><th>LTV</th><th>الحصة</th></tr></thead><tbody>' +
      A.compRows.map(function (c) {
        return '<tr data-cbicorow="' + esc2(c.id) + '" style="cursor:pointer;' + (STATE.xf.co === c.id ? 'background:var(--cbi-soft);font-weight:700' : '') + '">' +
          '<td><span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:' + c.color + ';margin-left:6px"></span><b>' + esc2(c.name) + '</b></td>' +
          '<td class="cbi-num">' + ar(c.custCnt) + '</td><td class="cbi-num">' + ar(c.goldCnt) + '</td>' +
          '<td class="cbi-num">' + moneyShort(c.sRev) + '</td><td class="cbi-num" style="color:' + P.info + '">' + moneyShort(c.eProf) + '</td>' +
          '<td class="cbi-num" style="color:' + (c.ltv >= 0 ? P.ok : P.bad) + '"><b>' + moneyShort(c.ltv) + '</b></td>' +
          '<td class="cbi-num"><div style="display:flex;align-items:center;gap:5px;min-width:82px"><div class="cbi-bar-bg" style="flex:1;height:6px"><div style="width:' + Math.min(100, c.share).toFixed(1) + '%;height:100%;background:' + c.color + ';border-radius:999px"></div></div><span>' + pct(c.share) + '</span></div></td></tr>';
      }).join('') + '</tbody></table></div></div></div>';

    // Area / Region Analytics Card
    h += '<div class="cbi-card" style="margin-bottom:10px"><b>📍 توزيع العملاء والربحية حسب المنطقة / المدينة <small class="cbi-mut" style="font-weight:400">(اضغط على المنطقة للفلترة)</small></b>' +
      '<div class="cbi-grid-2" style="margin-bottom:0;margin-top:6px"><div class="cbi-ch" style="height:215px"><canvas id="cbiAreaCh"></canvas></div>' +
      '<div class="cbi-tw"><table><thead><tr><th>المنطقة</th><th>عملاء</th><th>نشطين</th><th>مبيعات</th><th>حركة دفع</th><th>LTV</th><th>ديون</th></tr></thead><tbody>' +
      A.areaRows.map(function (ar0) {
        return '<tr data-cbiarea="' + esc2(ar0.name) + '" style="cursor:pointer;' + (STATE.xf.area === ar0.name ? 'background:var(--cbi-soft);font-weight:700' : '') + '"><td><b>📍 ' + esc2(ar0.name) + '</b></td><td class="cbi-num">' + ar(ar0.custs) + '</td><td class="cbi-num">' + ar(ar0.active) + '</td><td class="cbi-num">' + moneyShort(ar0.sRev) + '</td><td class="cbi-num">' + moneyShort(ar0.eVol) + '</td><td class="cbi-num" style="color:' + (ar0.ltv >= 0 ? P.ok : P.bad) + '"><b>' + moneyShort(ar0.ltv) + '</b></td><td class="cbi-num" style="color:' + (ar0.debt > 0 ? P.warn : P.mut) + '">' + moneyShort(ar0.debt) + '</td></tr>';
      }).join('') + '</tbody></table></div></div></div>';

    // Cross-Sell Opportunities
    h += '<div class="cbi-grid-2">' +
      '<div class="cbi-card" style="border-right:4px solid #10b981"><b>🌟 فرص Cross-Sell: عملاء بيع بدون دفع إلكتروني (' + A.crossShopToEp.length + ')</b>' +
      '<div class="cbi-tw"><table><thead><tr><th>العميل</th><th>مشترياته</th><th>ربحه</th><th>بروفايل</th></tr></thead><tbody>' +
      (A.crossShopToEp.length ? A.crossShopToEp.map(function (u, i) {
        return '<tr><td><b>' + esc2(dispName(u.name, i)) + '</b></td><td class="cbi-num">' + moneyShort(u.sRev) + '</td><td class="cbi-num" style="color:' + P.ok + '">' + moneyShort(u.sProfit) + '</td><td><button class="cbi-btn" data-cbiprof="' + esc2(u.key) + '" style="padding:2px 8px;font-size:11px">🔬</button></td></tr>';
      }).join('') : '<tr><td colspan="4" class="cbi-mut">ممتاز — كل كبار عملاء البيع بيستخدموا الدفع!</td></tr>') + '</tbody></table></div></div>' +
      '<div class="cbi-card" style="border-right:4px solid #0891b2"><b>🛍️ فرص Cross-Sell: عملاء دفع بدون شراء من المحل (' + A.crossEpToShop.length + ')</b>' +
      '<div class="cbi-tw"><table><thead><tr><th>العميل</th><th>حركة الدفع</th><th>ربحه</th><th>بروفايل</th></tr></thead><tbody>' +
      (A.crossEpToShop.length ? A.crossEpToShop.map(function (u, i) {
        return '<tr><td><b>' + esc2(dispName(u.name, i)) + '</b></td><td class="cbi-num">' + moneyShort(u.eVol) + '</td><td class="cbi-num" style="color:' + P.info + '">' + moneyShort(u.eProfit) + '</td><td><button class="cbi-btn" data-cbiprof="' + esc2(u.key) + '" style="padding:2px 8px;font-size:11px">🔬</button></td></tr>';
      }).join('') : '<tr><td colspan="4" class="cbi-mut">ممتاز — كل كبار عملاء الدفع بيشتروا من المحل!</td></tr>') + '</tbody></table></div></div></div>';
    return h;
  }

  function renderSalesPage(A, P) {
    var sr = A.salesRecords, wsCnt = A.salesCusts.filter(function (u) { return u.ws; }).length;
    var h = '<div class="cbi-grid-kpi">' +
      kpiCard('عملاء البيع النشطين', ar(A.salesCusts.length), 'عابر (غير مسجّل): ' + ar(A.walkInCnt) + ' بند · ' + moneyShort(A.walkInRev), null, P.pri, '🛒') +
      kpiCard('مبيعات العملاء المسجّلين', money(A.totSRev), 'عدد الفواتير: ' + ar(A.totSInvs) + ' فاتورة', null, '#2563eb', '💰') +
      kpiCard('ربح عملاء البيع', STATE.maskCost ? 'مخفي' : money(A.totSProf), 'الهامش: ' + (A.totSRev > 0 ? pct(A.totSProf / A.totSRev * 100) : '0%'), null, A.totSProf >= 0 ? P.ok : P.bad, '📈') +
      kpiCard('متوسط الفاتورة (AOV)', money(A.avgAov), 'الخصومات الممنوحة: ' + money(A.totSDisc), null, '#8b5cf6', '🧾') +
      kpiCard('عملاء جملة vs قطاعي', ar(wsCnt) + ' / ' + ar(Math.max(0, A.salesCusts.length - wsCnt)), 'مبيعات جملة: ' + moneyShort(A.wsMix.ws.rev), null, '#0891b2', '📦') +
      kpiCard('مديونيات عملاء المحل', money(A.totSDebt), 'متأخر +30 يوم: ' + moneyShort(sum(A.salesCusts.filter(function (u) { return u.shopDebtDays > 30; }), function (u) { return u.shopDebt; })), null, A.totSDebt > 0 ? P.warn : P.ok, '⏳') +
      '</div>';

    // Sales Records Strip
    h += '<div class="cbi-grid-kpi" style="margin-bottom:10px">' +
      '<div class="cbi-kpi" style="--kc:#f59e0b"><div class="cbi-kpi-glow"></div><small class="cbi-mut">🏆 أكبر مشتري (إيراد)</small><div style="font-size:15px;font-weight:900;margin-top:5px">' + (sr.topBuyer ? esc2(dispName(sr.topBuyer.name, 0)) : '—') + '</div><div class="cbi-num" style="font-size:12px;color:#f59e0b;font-weight:700">' + (sr.topBuyer ? money(sr.topBuyer.sRev) : 'لا بيانات') + '</div></div>' +
      '<div class="cbi-kpi" style="--kc:#10b981"><div class="cbi-kpi-glow"></div><small class="cbi-mut">💎 أعلى ربحية بيع</small><div style="font-size:15px;font-weight:900;margin-top:5px">' + (sr.topProf ? esc2(dispName(sr.topProf.name, 0)) : '—') + '</div><div class="cbi-num" style="font-size:12px;color:#10b981;font-weight:700">' + (sr.topProf ? (STATE.maskCost ? 'مخفي' : money(sr.topProf.sProfit)) : 'لا بيانات') + '</div></div>' +
      '<div class="cbi-kpi" style="--kc:#2563eb"><div class="cbi-kpi-glow"></div><small class="cbi-mut">🧾 أكبر فاتورة واحدة</small><div style="font-size:16px;font-weight:900;margin-top:5px" class="cbi-num">' + (sr.biggestInv ? money(sr.biggestInv.amt) : '—') + '</div><div class="cbi-mut" style="font-size:11px">' + (sr.biggestInv ? (esc2(dispName(sr.biggestInv.name, 0)) + ' · ' + dtStr(sr.biggestInv.date)) : '—') + '</div></div>' +
      '<div class="cbi-kpi" style="--kc:#ef4444"><div class="cbi-kpi-glow"></div><small class="cbi-mut">⚠️ أكبر مديون محل</small><div style="font-size:15px;font-weight:900;margin-top:5px">' + (sr.topDebtor ? esc2(dispName(sr.topDebtor.name, 0)) : '—') + '</div><div class="cbi-num" style="font-size:12px;color:#ef4444;font-weight:700">' + (sr.topDebtor ? (money(sr.topDebtor.shopDebt) + ' · ' + sr.topDebtor.shopDebtDays + 'ي') : 'صفر ديون') + '</div></div>' +
      '<div class="cbi-kpi" style="--kc:#f97316"><div class="cbi-kpi-glow"></div><small class="cbi-mut">↩️ أكثر خصم / مرتجع</small><div style="font-size:15px;font-weight:900;margin-top:5px">' + (sr.topDisc ? esc2(dispName(sr.topDisc.name, 0)) : '—') + '</div><div class="cbi-num" style="font-size:12px;color:#f97316;font-weight:700">' + (sr.topDisc ? money(sr.topDisc.sDisc + sr.topDisc.sRet) : 'صفر') + '</div></div>' +
      '<div class="cbi-kpi" style="--kc:#8b5cf6"><div class="cbi-kpi-glow"></div><small class="cbi-mut">👤 أنشط كاشير (مسجّلين)</small><div style="font-size:15px;font-weight:900;margin-top:5px">' + esc2(sr.topCashier) + '</div><div class="cbi-num" style="font-size:12px;color:#8b5cf6;font-weight:700">' + money(sr.topCashierAmt) + '</div></div>' +
      '</div>';

    h += '<div class="cbi-grid-2">' +
      '<div class="cbi-card"><b>👑 أعلى 10 عملاء بيع (إيراد vs ربح)</b><div class="cbi-ch"><canvas id="cbiSalesTopCh"></canvas></div></div>' +
      '<div class="cbi-card"><b>💳 طريقة الدفع & جملة/قطاعي <small class="cbi-mut" style="font-weight:400">(اضغط للفلترة)</small></b><div class="cbi-ch"><canvas id="cbiPayMixCh"></canvas></div></div></div>';

    h += '<div class="cbi-grid-2">' +
      '<div class="cbi-card"><b>🔬 مصفوفة عملاء البيع (فواتير × ربحية)</b><div class="cbi-ch"><canvas id="cbiSalesMatCh"></canvas></div></div>' +
      '<div class="cbi-card"><b>⏳ أعمار مديونيات عملاء المحل <small class="cbi-mut" style="font-weight:400">(اضغط للفلترة)</small></b><div class="cbi-ch"><canvas id="cbiShopAgeCh"></canvas></div></div></div>';

    h += '<div class="cbi-card"><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px"><b>📋 جدول عملاء البيع والمحل (' + A.salesSorted.length + ')</b>' +
      '<select id="cbiSalesSort" class="cbi-sel">' +
      [['rev', 'ترتيب: الإيراد'], ['profit', 'ترتيب: الربح'], ['invs', 'ترتيب: الفواتير'], ['debt', 'ترتيب: الدين'], ['disc', 'ترتيب: الخصم'], ['last', 'ترتيب: الأحدث']].map(function (o) {
        return '<option value="' + o[0] + '" ' + (STATE.salesSort === o[0] ? 'selected' : '') + '>' + o[1] + '</option>';
      }).join('') + '</select></div>' +
      '<div class="cbi-tw"><table><thead><tr><th>العميل</th><th>النوع</th><th>RFM</th><th>فواتير</th><th>المبيعات</th><th>الربح</th><th>الخصم</th><th>الدين</th><th>أكثر فئة</th><th>آخر زيارة</th><th>360°</th></tr></thead><tbody>' +
      (A.salesSorted.length ? A.salesSorted.slice(0, 35).map(function (u, i) {
        return '<tr><td><b>' + esc2(dispName(u.name, i)) + '</b><div class="cbi-mut" style="font-size:10px">' + esc2(dispPhone(u.phone)) + '</div></td>' +
          '<td>' + (u.ws ? '<span style="color:#8b5cf6;font-weight:700">📦 جملة</span>' : 'قطاعي') + '</td>' +
          '<td>' + rfmBadge(u.rfm) + '</td>' +
          '<td class="cbi-num">' + ar(u.invCount) + '</td>' +
          '<td class="cbi-num"><b>' + money(u.sRev) + '</b></td>' +
          '<td class="cbi-num" style="color:' + (u.sProfit >= 0 ? P.ok : P.bad) + '">' + (STATE.maskCost ? '—' : money(u.sProfit)) + '</td>' +
          '<td class="cbi-num">' + moneyShort(u.sDisc) + '</td>' +
          '<td class="cbi-num" style="color:' + (u.shopDebt > 0 ? P.bad : P.mut) + '"><b>' + money(u.shopDebt) + '</b></td>' +
          '<td>' + esc2(u.topCat) + '</td>' +
          '<td class="cbi-num">' + (u.daysSinceSale != null ? (u.daysSinceSale + 'ي') : '—') + '</td>' +
          '<td><button class="cbi-btn" data-cbiprof="' + esc2(u.key) + '" style="padding:2px 8px;font-size:11px">🔬</button></td></tr>';
      }).join('') : '<tr><td colspan="11" class="cbi-mut">لا توجد نتائج مطابقة للفلاتر.</td></tr>') + '</tbody></table></div></div>';
    return h;
  }

  function renderEpayPage(A, P) {
    var er = A.epRecords, epNew = A.epCusts.filter(function (u) { return u.isNewPeriod; }).length;
    var h = '<div class="cbi-grid-kpi">' +
      kpiCard('عملاء الدفع النشطين', ar(A.epCusts.length), 'متوسط عمليات العميل: ' + ar(A.epCusts.length ? r2(A.totECnt / A.epCusts.length) : 0), null, P.info, '💳') +
      kpiCard('إجمالي حركة الدفع', money(A.totEVol), ar(A.totECnt) + ' عملية منفّذة', null, P.pri, '🔄') +
      kpiCard('صافي ربح عملاء الدفع', money(A.totEProf), 'الربح/1,000ج: ' + money(A.epPer1k), null, A.totEProf >= 0 ? P.ok : P.bad, '💰') +
      kpiCard('جدد vs عائدين (دفع)', ar(epNew) + ' / ' + ar(Math.max(0, A.epCusts.length - epNew)), 'عملاء ذهب (بيع+دفع): ' + ar(A.segCounts.gold), null, '#2563eb', '🔁') +
      kpiCard('مدينو الدفع (لنا)', money(A.totEDue), 'علينا (أرصدة عملاء): ' + money(A.totEPayable), null, A.totEDue > 0 ? P.warn : P.ok, '⏳') +
      kpiCard('تركّز ربح الدفع', pct(A.top3Share), 'أكبر عميل: ' + pct(A.top1Share) + ' · أكبر 5: ' + pct(A.top5Share), null, A.top1Share > 40 ? P.bad : '#8b5cf6', '🎯') +
      '</div>';

    // E-Pay Profit Reconciliation & Data Quality Audit Strip
    var rc = A.recon || { sysEpProf: A.totEProf, linkedEpProf: A.totEProf, unlinkedEpProf: 0, unlinkedEpCnt: 0, diff: 0, dupPhoneCount: 0 };
    var rcOk = Math.abs(rc.diff) < 0.01 && rc.dupPhoneCount === 0;
    h += '<div id="cbiReconBar" class="cbi-card" style="padding:9px 12px;margin-bottom:10px;border-right:4px solid ' + (rcOk ? P.ok : P.warn) + ';display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;font-size:11.5px">' +
      '<span><b>' + (rcOk ? '✅ مطابقة أرباح الدفع سليمة' : '⚠️ مراجعة جودة البيانات والمطابقة') + ':</b> ' +
      'ربح النظام <b class="cbi-num">' + money(rc.sysEpProf) + '</b> = عملاء مسجلين <b class="cbi-num">' + money(rc.linkedEpProf) + '</b>' +
      (rc.unlinkedEpCnt > 0 ? (' + نقدي بدون عميل <b class="cbi-num">' + money(rc.unlinkedEpProf) + '</b> <small class="cbi-mut">(' + ar(rc.unlinkedEpCnt) + ' عملية)</small>') : '') +
      ' · الفرق: <b class="cbi-num" style="color:' + (Math.abs(rc.diff) < 0.01 ? P.ok : P.bad) + '">' + money(rc.diff) + '</b></span>' +
      (rc.dupPhoneCount > 0 ? ('<span style="color:' + P.warn + ';font-weight:700">⚠️ ' + ar(rc.dupPhoneCount) + ' رقم موبايل مكرر (تم فصله بالـ ID لمنع الخلط)</span>') : '<span class="cbi-mut">اضغط أي كارت بالأسفل لعرض تفصيل العمليات 🔍</span>') +
      '</div>';

    // E-Pay Customer Records Strip (clickable -> opens #cbiProfOv audit breakdown!)
    h += '<div class="cbi-grid-kpi" style="margin-bottom:10px">' +
      '<div class="cbi-kpi" ' + (er.topVol ? 'data-cbiprof="' + esc2(er.topVol.key) + '" title="اضغط لعرض العمليات"' : '') + ' style="--kc:#f59e0b;' + (er.topVol ? 'cursor:pointer' : '') + '"><div class="cbi-kpi-glow"></div><small class="cbi-mut">🏆 أكبر عميل حركة</small><div style="font-size:15px;font-weight:900;margin-top:5px">' + (er.topVol ? esc2(dispName(er.topVol.name, 0)) : '—') + '</div><div class="cbi-num" style="font-size:12px;color:#f59e0b;font-weight:700">' + (er.topVol ? (money(er.topVol.eVol) + ' · ' + ar(er.topVol.eCnt) + ' عملية') : '—') + '</div></div>' +
      '<div class="cbi-kpi" ' + (er.topProf ? 'data-cbiprof="' + esc2(er.topProf.key) + '" title="اضغط لمراجعة تفصيل العمولة والرسوم"' : '') + ' style="--kc:#10b981;' + (er.topProf ? 'cursor:pointer' : '') + '"><div class="cbi-kpi-glow"></div><small class="cbi-mut">💎 أعلى ربح دفع 🔍</small><div style="font-size:15px;font-weight:900;margin-top:5px">' + (er.topProf ? esc2(dispName(er.topProf.name, 0)) : '—') + '</div><div class="cbi-num" style="font-size:12px;color:#10b981;font-weight:700">' + (er.topProf ? money(er.topProf.eProfit) : '—') + '</div>' + (er.topProf ? '<div class="cbi-mut" style="font-size:10px">عمولة ' + moneyShort(er.topProf.eFee) + (er.topProf.eCost ? (' − رسوم ' + moneyShort(er.topProf.eCost)) : '') + ' · ' + ar(er.topProf.eCnt) + ' عملية</div>' : '') + '</div>' +
      '<div class="cbi-kpi" ' + (er.drain ? 'data-cbiprof="' + esc2(er.drain.key) + '" title="اضغط لعرض العمليات"' : '') + ' style="--kc:#ef4444;' + (er.drain ? 'cursor:pointer' : '') + '"><div class="cbi-kpi-glow"></div><small class="cbi-mut">🔻 أقل هامش /1000ج</small><div style="font-size:15px;font-weight:900;margin-top:5px">' + (er.drain ? esc2(dispName(er.drain.name, 0)) : '—') + '</div><div class="cbi-num" style="font-size:12px;color:#ef4444;font-weight:700">' + (er.drain ? (money(er.drain.per1k) + ' / 1K') : '—') + '</div></div>' +
      '<div class="cbi-kpi" ' + (er.topCnt ? 'data-cbiprof="' + esc2(er.topCnt.key) + '" title="اضغط لعرض العمليات"' : '') + ' style="--kc:#0891b2;' + (er.topCnt ? 'cursor:pointer' : '') + '"><div class="cbi-kpi-glow"></div><small class="cbi-mut">⚡ الأكثر تكراراً</small><div style="font-size:15px;font-weight:900;margin-top:5px">' + (er.topCnt ? esc2(dispName(er.topCnt.name, 0)) : '—') + '</div><div class="cbi-num" style="font-size:12px;color:#0891b2;font-weight:700">' + (er.topCnt ? (ar(er.topCnt.eCnt) + ' عملية') : '—') + '</div></div>' +
      '<div class="cbi-kpi" ' + (er.topMulti ? 'data-cbiprof="' + esc2(er.topMulti.key) + '" title="اضغط لعرض العمليات"' : '') + ' style="--kc:#8b5cf6;' + (er.topMulti ? 'cursor:pointer' : '') + '"><div class="cbi-kpi-glow"></div><small class="cbi-mut">🧩 بطل تعدد الخدمات</small><div style="font-size:15px;font-weight:900;margin-top:5px">' + (er.topMulti ? esc2(dispName(er.topMulti.name, 0)) : '—') + '</div><div class="cbi-num" style="font-size:12px;color:#8b5cf6;font-weight:700">' + (er.topMulti ? (er.topMulti.svcCount + ' خدمات') : '—') + '</div></div>' +
      '<div class="cbi-kpi" style="--kc:#f97316"><div class="cbi-kpi-glow"></div><small class="cbi-mut">⬇️/⬆️ أكبر سحب وإيداع</small><div style="font-size:13px;font-weight:900;margin-top:5px" class="cbi-num">س: ' + (er.biggestWd ? moneyShort(er.biggestWd.amt) : '—') + ' · إ: ' + (er.biggestDep ? moneyShort(er.biggestDep.amt) : '—') + '</div><div class="cbi-mut" style="font-size:10.5px">تحويل: ' + (er.biggestTrf ? moneyShort(er.biggestTrf.amt) : '—') + '</div></div>' +
      '</div>';

    h += '<div class="cbi-grid-2">' +
      '<div class="cbi-card"><b>🫧 مصفوفة عملاء الدفع (حجم × ربح — اضغط لبروفايل)</b><div class="cbi-ch"><canvas id="cbiEpBubCh"></canvas></div></div>' +
      '<div class="cbi-card"><b>📊 سحب × إيداع × تحويل × فواتير (أكبر 8 عملاء)</b><div class="cbi-ch"><canvas id="cbiEpStackCh"></canvas></div></div></div>';

    h += '<div class="cbi-grid-2">' +
      '<div class="cbi-card"><b>👛 تفضيل المحافظ والمزودين <small class="cbi-mut" style="font-weight:400">(اضغط للفلترة)</small></b><div class="cbi-ch"><canvas id="cbiProvCh"></canvas></div></div>' +
      '<div class="cbi-card"><b>⏰ ذروة حضور عملاء الدفع (24 ساعة)</b><div class="cbi-ch"><canvas id="cbiHourCh"></canvas></div></div></div>';

    // Best & Worst E-Pay Leaderboards (Withdraw / Deposit / Transfer / Volume)
    function lbCard(title, ic, col, data, valFn, cntFn) {
      function listHtml(arr, tone) {
        if (!arr.length) return '<div class="cbi-mut" style="font-size:11px;padding:6px">لا توجد عمليات</div>';
        return arr.map(function (u, idx) {
          return '<div data-cbiprof="' + esc2(u.key) + '" style="cursor:pointer;display:flex;justify-content:space-between;align-items:center;gap:6px;padding:5px 7px;border-bottom:1px dashed var(--cbi-bd);font-size:11.5px">' +
            '<span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"><b>' + (idx + 1) + '. ' + esc2(dispName(u.name, idx)) + '</b>' + (u.area ? ' <small class="cbi-mut">· ' + esc2(u.area) + '</small>' : '') + '</span>' +
            '<span class="cbi-num" style="white-space:nowrap;color:' + tone + '"><b>' + moneyShort(valFn(u)) + '</b> <small class="cbi-mut">(' + ar(cntFn(u)) + ')</small></span></div>';
        }).join('');
      }
      return '<div class="cbi-card" style="border-top:3px solid ' + col + '"><b style="font-size:13px">' + ic + ' ' + title + '</b>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;margin-top:8px">' +
        '<div style="background:var(--cbi-card2);border:1px solid var(--cbi-bd);border-radius:10px;padding:7px"><small style="color:' + P.ok + ';font-weight:700;display:block;margin-bottom:4px">🏆 الأفضل / الأعلى</small>' + listHtml(data.best, P.ok) + '</div>' +
        '<div style="background:var(--cbi-card2);border:1px solid var(--cbi-bd);border-radius:10px;padding:7px"><small style="color:' + P.bad + ';font-weight:700;display:block;margin-bottom:4px">🔻 الأقل / الأسوأ</small>' + listHtml(data.worst, P.bad) + '</div></div></div>';
    }
    var lb = A.epLeaderboards;
    h += '<div class="cbi-lb-grid" style="margin-bottom:10px">' +
      lbCard('أفضل وأسوأ عملاء السحب', '⬇️', '#ef4444', lb.wd, function (u) { return u.byType.wd.a; }, function (u) { return u.byType.wd.n; }) +
      lbCard('أفضل وأسوأ عملاء الإيداع', '⬆️', '#10b981', lb.dep, function (u) { return u.byType.dep.a; }, function (u) { return u.byType.dep.n; }) +
      lbCard('أفضل وأسوأ عملاء التحويل', '🔁', '#3b82f6', lb.trf, function (u) { return u.byType.trf.a; }, function (u) { return u.byType.trf.n; }) +
      lbCard('أفضل وأسوأ عملاء (حجم العمليات)', '📊', '#f59e0b', lb.vol, function (u) { return u.eVol; }, function (u) { return u.eCnt; }) +
      '</div>';

    h += '<div class="cbi-card"><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px"><b>📋 جدول عملاء الدفع الإلكتروني (' + A.epSorted.length + ')</b>' +
      '<select id="cbiEpSort" class="cbi-sel">' +
      [['profit', 'ترتيب: الربح'], ['vol', 'ترتيب: الحركة'], ['per1k', 'ترتيب: ربح/1000ج'], ['cnt', 'ترتيب: العمليات'], ['wd', 'ترتيب: السحب'], ['dep', 'ترتيب: الإيداع'], ['due', 'ترتيب: المديونية'], ['last', 'ترتيب: الأحدث']].map(function (o) {
        return '<option value="' + o[0] + '" ' + (STATE.epSort === o[0] ? 'selected' : '') + '>' + o[1] + '</option>';
      }).join('') + '</select></div>' +
      '<div class="cbi-tw"><table><thead><tr><th>العميل</th><th>RFM</th><th>عمليات</th><th>سحب</th><th>إيداع</th><th>تحويل</th><th>الربح</th><th>ربح/1K</th><th>المحفظة</th><th>رصيد</th><th>360°</th></tr></thead><tbody>' +
      (A.epSorted.length ? A.epSorted.slice(0, 35).map(function (u, i) {
        return '<tr><td><b>' + esc2(dispName(u.name, i)) + '</b><div class="cbi-mut" style="font-size:10px">' + esc2(dispPhone(u.phone)) + ' · ذروة ' + u.peakHr + '</div></td>' +
          '<td>' + rfmBadge(u.rfm) + '</td><td class="cbi-num">' + ar(u.eCnt) + '</td>' +
          '<td class="cbi-num">' + moneyShort(u.byType.wd.a) + '</td><td class="cbi-num">' + moneyShort(u.byType.dep.a) + '</td><td class="cbi-num">' + moneyShort(u.byType.trf.a) + '</td>' +
          '<td class="cbi-num" style="color:' + (u.eProfit >= 0 ? P.ok : P.bad) + '"><b>' + money(u.eProfit) + '</b></td>' +
          '<td class="cbi-num">' + money(u.per1k) + '</td><td>' + esc2(u.topProv) + '</td>' +
          '<td class="cbi-num" style="color:' + (u.epDue > 0 ? P.bad : (u.epPayable > 0 ? P.warn : P.mut)) + '">' + (u.epDue > 0 ? ('لنا ' + moneyShort(u.epDue)) : (u.epPayable > 0 ? ('علينا ' + moneyShort(u.epPayable)) : '0')) + '</td>' +
          '<td><button class="cbi-btn" data-cbiprof="' + esc2(u.key) + '" style="padding:2px 8px;font-size:11px">🔬</button></td></tr>';
      }).join('') : '<tr><td colspan="11" class="cbi-mut">لا توجد نتائج مطابقة للفلاتر.</td></tr>') + '</tbody></table></div></div>';
    return h;
  }

  function renderRiskPage(A, P) {
    var h = '<div class="cbi-grid-kpi">' +
      kpiCard('عملاء بيع متوقفون (+14ي)', ar(A.churnShop.length), 'إيراد معرّض للخسارة: ' + moneyShort(sum(A.churnShop, function (u) { return u.allSRev; })), null, A.churnShop.length ? P.warn : P.ok, '🛒') +
      kpiCard('عملاء دفع صامتون (+10ي)', ar(A.churnEp.length), 'ربح تاريخي: ' + moneyShort(sum(A.churnEp, function (u) { return u.allEProf; })), null, A.churnEp.length ? P.bad : P.ok, '🔕') +
      kpiCard('إجمالي الديون الموحّدة', money(A.totDebt), 'محل: ' + moneyShort(A.totSDebt) + ' · دفع: ' + moneyShort(A.totEDue), null, A.totDebt > 0 ? P.bad : P.ok, '🧾') +
      kpiCard('متأخر أكثر من 30 يوم', money(A.overdue30Amt), ar(A.overdue30.length) + ' عميل متأخر', null, A.overdue30.length ? P.bad : P.ok, '⏰') +
      kpiCard('تركّز أعلى 3 عملاء', pct(A.top3Share), 'أكبر 1: ' + pct(A.top1Share) + ' · أكبر 5: ' + pct(A.top5Share), null, A.top3Share > 65 ? P.warn : P.ok, '🎯') +
      kpiCard('يوم الذروة الأسبوعي', (Math.max.apply(null, A.epDowArr) > 0 ? DOW_AR[A.epDowArr.indexOf(Math.max.apply(null, A.epDowArr))] : '—'), 'حركات الدفع: ' + ar(A.totECnt), null, P.info, '📅') +
      '</div>';

    h += '<div class="cbi-grid-2">' +
      '<div class="cbi-card" style="border-right:4px solid ' + (A.churnShop.length ? P.warn : P.ok) + '"><b>🛒 رادار تسرّب عملاء البيع (+14 يوم)</b>' +
      '<div class="cbi-tw"><table><thead><tr><th>العميل</th><th>عمليات</th><th>تاريخي</th><th>منذ</th><th>استعادة</th></tr></thead><tbody>' +
      (A.churnShop.length ? A.churnShop.map(function (u, i) {
        var wa = waHref(u.phone, 'أهلاً ' + u.name + ' 👋 وحشتنا! عاملينلك عرض خاص لو نورتنا في ' + (S.shop || 'المحل') + '.');
        return '<tr><td><b>' + esc2(dispName(u.name, i)) + '</b></td><td class="cbi-num">' + ar(u.allSCnt) + '</td><td class="cbi-num">' + moneyShort(u.allSRev) + '</td><td class="cbi-num" style="color:' + P.warn + '"><b>' + u.daysSinceSale + 'ي</b></td><td>' + (u.phone && !STATE.maskPhones ? '<a class="cbi-btn" href="' + wa + '" target="_blank" rel="noopener" style="text-decoration:none;padding:2px 7px">📲</a> ' : '') + '<button class="cbi-btn" data-cbiprof="' + esc2(u.key) + '" style="padding:2px 7px">🔬</button></td></tr>';
      }).join('') : '<tr><td colspan="5" class="cbi-mut">🎉 لا يوجد عملاء بيع متوقفون حالياً.</td></tr>') + '</tbody></table></div></div>' +

      '<div class="cbi-card" style="border-right:4px solid ' + (A.churnEp.length ? P.bad : P.ok) + '"><b>🔕 رادار تسرّب عملاء الدفع (+10 يوم)</b>' +
      '<div class="cbi-tw"><table><thead><tr><th>العميل</th><th>عمليات</th><th>ربح تاريخي</th><th>منذ</th><th>استعادة</th></tr></thead><tbody>' +
      (A.churnEp.length ? A.churnEp.map(function (u, i) {
        var wa = waHref(u.phone, 'أهلاً ' + u.name + ' 👋 تحت أمرك في أي خدمة دفع إلكتروني أو شحن في ' + (S.shop || 'المحل') + '.');
        return '<tr><td><b>' + esc2(dispName(u.name, i)) + '</b></td><td class="cbi-num">' + ar(u.allECnt) + '</td><td class="cbi-num" style="color:' + P.ok + '">' + moneyShort(u.allEProf) + '</td><td class="cbi-num" style="color:' + P.bad + '"><b>' + u.daysSinceEp + 'ي</b></td><td>' + (u.phone && !STATE.maskPhones ? '<a class="cbi-btn" href="' + wa + '" target="_blank" rel="noopener" style="text-decoration:none;padding:2px 7px">📲</a> ' : '') + '<button class="cbi-btn" data-cbiprof="' + esc2(u.key) + '" style="padding:2px 7px">🔬</button></td></tr>';
      }).join('') : '<tr><td colspan="5" class="cbi-mut">🎉 لا يوجد عملاء دفع متوقفون حالياً.</td></tr>') + '</tbody></table></div></div></div>';

    h += '<div class="cbi-grid-2">' +
      '<div class="cbi-card"><b>⏳ أعمار المديونيات الموحّدة (محل + دفع)</b><div class="cbi-ch"><canvas id="cbiUniAgeCh"></canvas></div></div>' +
      '<div class="cbi-card"><b>📅 نشاط عملاء الدفع حسب أيام الأسبوع</b><div class="cbi-ch"><canvas id="cbiDowCh"></canvas></div></div></div>';

    h += '<div class="cbi-card" style="margin-bottom:10px"><b>🧾 سجل مخاطر المديونيات الموحّد (محل + دفع)</b>' +
      '<div class="cbi-tw"><table><thead><tr><th>العميل</th><th>الشريحة</th><th>دين محل</th><th>مدين دفع</th><th>الإجمالي</th><th>العمر</th><th>إجراء</th></tr></thead><tbody>' +
      (A.debtRows.length ? A.debtRows.map(function (u, i) {
        var ac = u.maxDebtDays > 60 ? P.bad : u.maxDebtDays > 30 ? P.warn : P.ok;
        var wa = waHref(u.phone, 'أهلاً ' + u.name + '، تذكير لطيف برصيد ' + money(u.totalDebt) + ' لدى ' + (S.shop || 'المحل') + '.');
        return '<tr><td><b>' + esc2(dispName(u.name, i)) + '</b></td><td>' + segBadge(u.segment) + '</td><td class="cbi-num">' + moneyShort(u.shopDebt) + '</td><td class="cbi-num">' + moneyShort(u.epDue) + '</td><td class="cbi-num" style="color:' + P.bad + '"><b>' + money(u.totalDebt) + '</b></td><td class="cbi-num" style="color:' + ac + '"><b>' + u.maxDebtDays + 'ي</b></td><td>' + (u.phone && !STATE.maskPhones ? '<a class="cbi-btn" href="' + wa + '" target="_blank" rel="noopener" style="text-decoration:none;padding:2px 7px">📲</a> ' : '') + '<button class="cbi-btn" data-cbiprof="' + esc2(u.key) + '" style="padding:2px 7px">🔬</button></td></tr>';
      }).join('') : '<tr><td colspan="7" class="cbi-mut">🎉 ممتاز — لا توجد مديونيات مفتوحة!</td></tr>') + '</tbody></table></div></div>';

    h += '<div class="cbi-card" style="margin-bottom:10px"><b>🏢 مقارنة الشركات الكاملة (عملاء البيع + الدفع + الاحتفاظ + الديون)</b>' +
      '<div class="cbi-tw"><table><thead><tr><th>الشركة</th><th>عملاء بيع</th><th>عملاء دفع</th><th>ذهب مشترك</th><th>مبيعات</th><th>حركة دفع</th><th>LTV</th><th>متوسط LTV</th><th>ديون</th><th>عودة%</th></tr></thead><tbody>' +
      A.compRows.map(function (c) {
        return '<tr><td><span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:' + c.color + ';margin-left:6px"></span><b>' + esc2(c.name) + '</b></td>' +
          '<td class="cbi-num">' + ar(c.shopCustCnt) + '</td><td class="cbi-num">' + ar(c.epCustCnt) + '</td><td class="cbi-num"><b>' + ar(c.goldCnt) + '</b></td>' +
          '<td class="cbi-num">' + moneyShort(c.sRev) + '</td><td class="cbi-num">' + moneyShort(c.eVol) + '</td>' +
          '<td class="cbi-num" style="color:' + P.ok + '"><b>' + money(c.ltv) + '</b></td><td class="cbi-num">' + money(c.avgLtv) + '</td>' +
          '<td class="cbi-num" style="color:' + (c.debt > 0 ? P.warn : P.mut) + '">' + moneyShort(c.debt) + '</td><td class="cbi-num">' + pct(c.retRate) + '</td></tr>';
      }).join('') + '</tbody></table></div></div>';

    h += '<div class="cbi-card" style="border-right:4px solid var(--cbi-acc)"><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px"><b>✅ خطة العمل الذكية لعملائك هذا الأسبوع</b><button class="cbi-btn on" id="cbiSendWaPlan">📲 إرسال الخطة واتساب</button></div><ul style="margin:8px 0 0;padding-inline-start:20px;line-height:1.95;font-size:13px">' +
      A.actions.map(function (ac) { return '<li>' + esc2(ac) + '</li>'; }).join('') + '</ul></div>';
    return h;
  }

  /* ---------- Main Shell Builder ---------- */
  function buildHtml() {
    var A = compute(); LAST = A;
    var P = activePalette(), cfg = getCfg(), logo = getLogo();
    var vars = '--cbi-acc:' + P.pri + ';--cbi-acc2:' + P.pri2 + ';--cbi-soft:' + P.soft + ';--cbi-bg:' + P.bg + ';--cbi-card:' + P.card + ';--cbi-card2:' + P.card2 + ';--cbi-tx:' + P.tx + ';--cbi-mut:' + P.mut + ';--cbi-bd:' + P.bd + ';';
    var css = '<style id="cbiStyle">' +
      '@keyframes cbiPulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.45;transform:scale(.85)}}' +
      '@keyframes cbiFadeUp{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:translateY(0)}}' +
      '.cbi-wrap{position:relative;color-scheme:' + (P.dk ? 'dark' : 'light') + ';background:radial-gradient(920px 280px at 85% -40px,' + hexToRgba(P.pri, P.dk ? 0.16 : 0.09) + ',transparent 70%),var(--cbi-bg);color:var(--cbi-tx);border-radius:20px;padding:12px;border:1px solid var(--cbi-bd);max-width:100%;overflow-x:hidden}' +
      '.cbi-num{font-variant-numeric:tabular-nums}.cbi-anim{animation:cbiFadeUp .28s ease both}' +
      '.cbi-hero{position:relative;overflow:hidden;background:linear-gradient(135deg,' + P.priSolid + ' 0%,' + P.pri2 + ' 100%);color:#fff;border-radius:16px;padding:12px 16px;margin-bottom:9px;box-shadow:0 12px 30px ' + hexToRgba(P.priSolid, 0.30) + ',inset 0 1px 0 rgba(255,255,255,.25)}' +
      '.cbi-hero::after{content:"";position:absolute;top:-50%;inset-inline-start:-10%;width:45%;height:200%;background:linear-gradient(120deg,rgba(255,255,255,.14),transparent 65%);pointer-events:none;transform:rotate(12deg)}' +
      '.cbi-ticker{display:flex;align-items:center;gap:14px;overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch;background:var(--cbi-card);border:1px solid var(--cbi-bd);border-radius:12px;padding:7px 14px;margin-bottom:9px;font-size:11.5px;white-space:nowrap}' +
      '.cbi-ticker::-webkit-scrollbar{display:none}' +
      '.cbi-dot{width:8px;height:8px;border-radius:50%;background:#10b981;display:inline-block;flex:0 0 auto;box-shadow:0 0 0 3px rgba(16,185,129,.22);animation:cbiPulse 1.8s infinite}' +
      '.cbi-card{background:' + (P.dk ? 'linear-gradient(180deg,#0f1e33 0%,#0b1627 100%)' : 'var(--cbi-card)') + ';border:1px solid var(--cbi-bd);border-radius:15px;padding:13px 14px;min-width:0;max-width:100%;box-shadow:' + (P.dk ? '0 6px 22px rgba(0,0,0,.32),inset 0 1px 0 rgba(255,255,255,.03)' : '0 3px 14px rgba(15,23,42,.05)') + '}' +
      '.cbi-kpi{position:relative;background:' + (P.dk ? 'linear-gradient(155deg,#11243d 0%,#0c1729 100%)' : 'linear-gradient(155deg,#ffffff 0%,#f8fafc 100%)') + ';border:1px solid var(--cbi-bd);border-radius:15px;padding:12px 13px;min-width:0;overflow:hidden;transition:transform .16s ease,border-color .16s ease,box-shadow .16s ease}' +
      '.cbi-kpi::before{content:"";position:absolute;top:0;inset-inline:0;height:3px;background:var(--kc,var(--cbi-acc))}' +
      '.cbi-kpi-glow{position:absolute;top:-28px;inset-inline-start:-24px;width:96px;height:96px;border-radius:50%;background:radial-gradient(circle,var(--kc-soft,rgba(5,150,105,.16)),transparent 70%);pointer-events:none}' +
      '.cbi-kpi:hover{transform:translateY(-2px);border-color:var(--kc,var(--cbi-acc));box-shadow:0 10px 26px rgba(0,0,0,' + (P.dk ? '.42' : '.10') + ')}' +
      '.cbi-kpi-ico{width:28px;height:28px;border-radius:9px;display:inline-flex;align-items:center;justify-content:center;font-size:14px;flex:0 0 auto}' +
      '.cbi-grid-kpi{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-bottom:10px}' +
      '.cbi-grid-2{display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:10px;margin-bottom:10px}' +
      '.cbi-lb-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-bottom:10px}' +
      '.cbi-mut{color:var(--cbi-mut)}.cbi-bar-bg{height:8px;background:var(--cbi-bd);border-radius:999px;overflow:hidden}' +
      '.cbi-btn{border:1px solid var(--cbi-bd);background:var(--cbi-card2);color:var(--cbi-tx);border-radius:9px;padding:5px 10px;font-size:11.5px;font-weight:600;cursor:pointer;font-family:inherit;white-space:nowrap;transition:all .14s}' +
      '.cbi-btn:hover{border-color:var(--cbi-acc);transform:translateY(-1px)}.cbi-btn.on{background:var(--cbi-acc);color:' + (P.dk ? '#06141a' : '#fff') + ';border-color:var(--cbi-acc);box-shadow:0 4px 12px ' + hexToRgba(P.pri, 0.28) + '}' +
      '.cbi-btn-w{position:relative;z-index:1;border:1px solid rgba(255,255,255,.32);background:rgba(255,255,255,.14);color:#fff;border-radius:9px;padding:5px 10px;font-size:11.5px;font-weight:700;cursor:pointer;font-family:inherit;white-space:nowrap;transition:all .14s;backdrop-filter:blur(4px)}' +
      '.cbi-btn-w:hover{background:rgba(255,255,255,.26)}.cbi-btn-w.on{background:#fff;color:' + P.priSolid + ';box-shadow:0 4px 12px rgba(0,0,0,.18)}' +
      '.cbi-wrap .cbi-sel,.cbi-wrap .cbi-inp{width:auto!important;max-width:162px;min-width:0;flex:0 1 auto;margin:0;border:1px solid var(--cbi-bd);background:var(--cbi-card2);color:var(--cbi-tx);border-radius:9px;padding:5px 8px;font-size:11.5px;font-family:inherit;color-scheme:' + (P.dk ? 'dark' : 'light') + '}' +
      '.cbi-wrap #cbiSearch{max-width:185px}.cbi-wrap #cbiCustomColor{width:24px!important;height:20px!important;flex:0 0 auto;margin:0}' +
      '.cbi-chip{display:inline-flex;align-items:center;gap:5px;padding:3px 10px;border-radius:999px;background:var(--cbi-soft);color:var(--cbi-acc);font-size:11px;font-weight:700;cursor:pointer;border:1px solid ' + hexToRgba(P.pri, 0.35) + '}' +
      '.cbi-ch{position:relative;height:240px;width:100%;max-width:100%;min-width:0;margin-top:8px}' +
      '.cbi-tw{overflow-x:auto;margin-top:8px;border-radius:10px;border:1px solid var(--cbi-bd)}.cbi-tw table{width:100%;border-collapse:collapse;font-size:11.8px}' +
      '.cbi-tw th{position:sticky;top:0;background:var(--cbi-card2);color:var(--cbi-mut);font-weight:700;text-align:right;padding:8px 8px;border-bottom:1px solid var(--cbi-bd);white-space:nowrap}' +
      '.cbi-tw td{padding:7px 8px;border-bottom:1px solid var(--cbi-bd);color:var(--cbi-tx);white-space:nowrap;transition:background .12s}.cbi-tw tbody tr:hover td{background:var(--cbi-soft)}.cbi-tw tbody tr:last-child td{border-bottom:0}' +
      '.cbi-swatch{position:relative;z-index:1;width:19px;height:19px;border-radius:50%;cursor:pointer;border:2px solid transparent;display:inline-block;flex:0 0 auto;transition:transform .14s}.cbi-swatch.on{border-color:#fff;box-shadow:0 0 0 2px rgba(255,255,255,.45);transform:scale(1.15)}' +
      '@media (max-width:680px){.cbi-wrap{padding:8px}.cbi-grid-kpi{grid-template-columns:repeat(2,minmax(0,1fr))}.cbi-lb-grid{grid-template-columns:1fr}.cbi-wrap .cbi-sel,.cbi-wrap .cbi-inp{max-width:142px}.cbi-ch{height:212px}}' +
      '</style>';

    var h = css + '<div id="cbiRoot" class="cbi-wrap" style="' + vars + '">';
    // Hero Banner
    h += '<div class="cbi-hero">' +
      '<div style="position:relative;z-index:1;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">' +
      '<div style="display:flex;align-items:center;gap:10px">' +
      (logo ? '<img src="' + logo + '" alt="logo" style="width:38px;height:38px;border-radius:10px;object-fit:cover;border:1.5px solid rgba(255,255,255,.45)">' : '') +
      '<div><div style="font-size:18px;font-weight:900;line-height:1.2;display:flex;align-items:center;gap:7px"><span style="display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:9px;background:rgba(255,255,255,.22);border:1px solid rgba(255,255,255,.35);font-size:16px">👥</span><span>مركز ذكاء العملاء — Customer BI</span></div>' +
      '<div style="font-size:10.5px;opacity:.92;margin-top:1px">' + esc2(S.shop || 'Magd ERP') + ' · ' + esc2(A.R.label) + ' · v3.8.0 · ' + esc2(nowStr()) + '</div></div></div>' +
      '<div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center">' +
      [['overview', '🌐 موحّد 360°'], ['sales', '🛒 البيع'], ['epay', '💳 الدفع'], ['risk', '⚠️ المخاطر' + ((A.churnShop.length + A.churnEp.length) ? ' (' + (A.churnShop.length + A.churnEp.length) + ')' : '')]].map(function (pg) {
        return '<button class="cbi-btn-w ' + (STATE.page === pg[0] ? 'on' : '') + '" data-cbipage="' + pg[0] + '">' + pg[1] + '</button>';
      }).join('') +
      '<button class="cbi-btn-w" id="cbiThemeBtn">' + (P.dk ? '☀️' : '🌙') + '</button>' +
      '<button class="cbi-btn-w" id="cbiViewsBtn" title="العروض المحفوظة">💾</button>' +
      '<button class="cbi-btn-w on" id="cbiExportBtn">📤 تصدير</button></div></div>' +
      '<div style="position:relative;z-index:1;display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-top:9px;padding-top:7px;border-top:1px solid rgba(255,255,255,.20)">' +
      '<span style="font-size:10.5px;opacity:.9">🎨</span>' +
      Object.keys(PALETTES).map(function (k) { return '<span class="cbi-swatch ' + (P.key === k ? 'on' : '') + '" data-cbiacc="' + k + '" title="' + PALETTES[k].label + '" style="background:' + PALETTES[k].pri + '"></span>'; }).join('') +
      '<input id="cbiCustomColor" type="color" value="' + safeHex(PALETTES[P.key] ? PALETTES[P.key].pri : P.key) + '">' +
      '<span style="font-size:10.5px;opacity:.88;margin-inline-start:auto">اضغط على أي عمود/شريحة للفلترة المباشرة أو 🔬 لبروفايل 360°</span></div></div>';

    // Live Ticker
    h += '<div id="cbiTicker" class="cbi-ticker cbi-num">' +
      '<span style="display:inline-flex;align-items:center;gap:6px"><span class="cbi-dot"></span><b>نبض العملاء:</b> نشطين <b style="color:' + P.pri + '">' + ar(A.activeCusts.length) + '</b></span>' +
      '<span>🌟 ذهب مشترك: <b style="color:#f59e0b">' + ar(A.segCounts.gold) + '</b></span>' +
      '<span>💚 صحة القاعدة: <b>' + A.healthScore + '/100</b></span>' +
      (A.topLtvCust ? '<span>👑 أعلى LTV: <b>' + esc2(dispName(A.topLtvCust.name, 0)) + '</b> (' + moneyShort(A.topLtvCust.ltv) + ')</span>' : '') +
      '<span>⏳ متأخر +30ي: <b style="color:' + (A.overdue30.length ? P.bad : P.ok) + '">' + moneyShort(A.overdue30Amt) + '</b></span>' +
      '<span>🔁 احتفاظ: <b>' + pct(A.retRate) + '</b></span></div>';

    // Saved Views Drawer
    if (STATE.showViews) {
      h += '<div class="cbi-card" style="margin-bottom:8px;border-right:4px solid var(--cbi-acc)">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:6px"><b>💾 العروض المحفوظة</b>' +
        '<div style="display:flex;gap:6px"><input id="cbiViewName" class="cbi-inp" placeholder="اسم العرض"><button class="cbi-btn on" id="cbiSaveView">حفظ</button></div></div>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
        (cfg.views.length ? cfg.views.map(function (v, idx) { return '<span class="cbi-chip" data-cbiloadv="' + idx + '">📌 ' + esc2(v.name) + ' <b data-cbidelv="' + idx + '" style="color:var(--cbi-tx)">✕</b></span>'; }).join('') : '<span class="cbi-mut" style="font-size:11px">لا توجد عروض محفوظة بعد.</span>') + '</div></div>';
    }

    // Export Drawer
    if (STATE.showExport) {
      h += '<div class="cbi-card" style="margin-bottom:8px;border:2px solid var(--cbi-acc)">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><b>📤 حفظ وتصدير تقارير العملاء</b><button class="cbi-btn" id="cbiExportClose">✕ إغلاق</button></div>' +
        '<div style="display:flex;gap:14px;flex-wrap:wrap;padding:6px 10px;border-radius:10px;background:var(--cbi-card2);border:1px solid var(--cbi-bd);margin-bottom:9px;font-size:11.5px">' +
        '<b>🔒 الخصوصية:</b>' +
        '<label style="cursor:pointer"><input type="checkbox" id="cbiMaskPhones" ' + (STATE.maskPhones ? 'checked' : '') + '> إخفاء الهواتف</label>' +
        '<label style="cursor:pointer"><input type="checkbox" id="cbiMaskCost" ' + (STATE.maskCost ? 'checked' : '') + '> إخفاء التكاليف</label>' +
        '<label style="cursor:pointer"><input type="checkbox" id="cbiMaskNames" ' + (STATE.maskNames ? 'checked' : '') + '> إخفاء الأسماء</label></div>' +
        '<div style="display:flex;gap:7px;flex-wrap:wrap">' +
        '<button class="cbi-btn on" id="cbiDoHtml">🌐 HTML تفاعلي (4 تبويبات)</button>' +
        '<button class="cbi-btn on" id="cbiDoCsv" style="background:#0284c7;border-color:#0284c7;color:#fff">📊 Excel / CSV العملاء</button>' +
        '<button class="cbi-btn" id="cbiDoPdf">🖨️ PDF أفقية</button>' +
        '<button class="cbi-btn" id="cbiDoWa">📲 ملخص واتساب</button></div></div>';
    }

    // Slicer Ribbon
    h += '<div class="cbi-card" style="margin-bottom:9px;padding:8px 10px">' +
      ((typeof window !== 'undefined' && window.mdxTime) ? window.mdxTime.barHtml('cbi', { compact: true }) : '') +
      '<div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center">' +
      ((typeof window !== 'undefined' && window.mdxTime) ? '' :
        [[1, 'اليوم'], [7, '7ي'], [30, '30ي'], [90, '90ي'], [365, '12ش'], [0, 'الكل']].map(function (r) { return '<button class="cbi-btn ' + (STATE.range === r[0] ? 'on' : '') + '" data-cbir="' + r[0] + '">' + r[1] + '</button>'; }).join('') +
        '<input id="cbiFrom" type="date" class="cbi-inp" value="' + esc2(STATE.dFrom) + '"><input id="cbiTo" type="date" class="cbi-inp" value="' + esc2(STATE.dTo) + '">') +
      '<select id="cbiCo" class="cbi-sel"><option value="__all">🏢 كل الشركات (' + A.cos.length + ')</option>' + A.cos.map(function (c) { return '<option value="' + esc2(c.id) + '" ' + (STATE.co === c.id ? 'selected' : '') + '>' + esc2(c.name) + '</option>'; }).join('') + '</select>' +
      (A.brOpts.length > 1 ? '<select id="cbiBr" class="cbi-sel"><option value="">كل الفروع</option>' + A.brOpts.map(function (b) { return '<option value="' + esc2(b.id) + '" ' + (STATE.br === b.id ? 'selected' : '') + '>' + esc2(b.name) + '</option>'; }).join('') + '</select>' : '') +
      '<select id="cbiSrc" class="cbi-sel"><option value="all" ' + (STATE.src === 'all' ? 'selected' : '') + '>كل العملاء</option><option value="gold" ' + (STATE.src === 'gold' ? 'selected' : '') + '>🌟 ذهب (بيع+دفع)</option><option value="shopOnly" ' + (STATE.src === 'shopOnly' ? 'selected' : '') + '>🛒 بيع فقط</option><option value="epOnly" ' + (STATE.src === 'epOnly' ? 'selected' : '') + '>💳 دفع فقط</option></select>' +
      '<select id="cbiWs" class="cbi-sel"><option value="all" ' + (STATE.wsF === 'all' ? 'selected' : '') + '>جملة + قطاعي</option><option value="ws" ' + (STATE.wsF === 'ws' ? 'selected' : '') + '>📦 جملة</option><option value="rt" ' + (STATE.wsF === 'rt' ? 'selected' : '') + '>🛍️ قطاعي</option></select>' +
      (A.areaOpts.length ? '<select id="cbiArea" class="cbi-sel"><option value="">📍 كل المناطق (' + A.areaOpts.length + ')</option>' + A.areaOpts.map(function (ar0) { return '<option value="' + esc2(ar0) + '" ' + (STATE.area === ar0 ? 'selected' : '') + '>' + esc2(ar0) + '</option>'; }).join('') + '</select>' : '') +
      (A.cashierOpts.length ? '<select id="cbiCashier" class="cbi-sel"><option value="">كل الكاشير</option>' + A.cashierOpts.map(function (u) { return '<option value="' + esc2(u) + '" ' + (STATE.cashier === u ? 'selected' : '') + '>' + esc2(u) + '</option>'; }).join('') + '</select>' : '') +
      '<input id="cbiSearch" class="cbi-inp" type="search" placeholder="🔎 اسم أو هاتف..." value="' + esc2(STATE.q) + '">' +
      '<button class="cbi-btn" id="cbiReset" title="إعادة ضبط الفلاتر">🔄</button></div>';

    if (hasAnyXf()) {
      h += '<div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center;margin-top:6px;padding-top:6px;border-top:1px dashed var(--cbi-bd);font-size:11px"><span class="cbi-mut">فلتر نشط:</span>';
      if (STATE.xf.co) h += '<span class="cbi-chip" data-cbixf="co">🏢 ' + esc2(companyName(STATE.xf.co)) + ' ✕</span>';
      if (STATE.xf.area) h += '<span class="cbi-chip" data-cbixf="area">📍 ' + esc2(STATE.xf.area) + ' ✕</span>';
      if (STATE.xf.rfm) h += '<span class="cbi-chip" data-cbixf="rfm">' + rfmMeta(STATE.xf.rfm).label + ' ✕</span>';
      if (STATE.xf.prov) h += '<span class="cbi-chip" data-cbixf="prov">👛 ' + esc2(STATE.xf.prov) + ' ✕</span>';
      if (STATE.xf.payMode) h += '<span class="cbi-chip" data-cbixf="payMode">💳 ' + esc2(STATE.xf.payMode) + ' ✕</span>';
      if (STATE.xf.age) h += '<span class="cbi-chip" data-cbixf="age">⏳ ' + esc2(ageLabel(STATE.xf.age)) + ' ✕</span>';
      if (STATE.xf.cat) h += '<span class="cbi-chip" data-cbixf="cat">📦 ' + esc2(STATE.xf.cat) + ' ✕</span>';
      if (STATE.xf.custKey) h += '<span class="cbi-chip" data-cbixf="custKey">👤 عميل محدّد ✕</span>';
      if (STATE.src !== 'all') h += '<span class="cbi-chip" id="cbiClrSrc">' + segMeta(STATE.src).label + ' ✕</span>';
      if (STATE.q) h += '<span class="cbi-chip" id="cbiClrQ">🔎 ' + esc2(STATE.q) + ' ✕</span>';
      h += '</div>';
    }
    h += '</div>';

    if (STATE.page === 'overview') h += renderOverviewPage(A, P);
    else if (STATE.page === 'sales') h += renderSalesPage(A, P);
    else if (STATE.page === 'epay') h += renderEpayPage(A, P);
    else h += renderRiskPage(A, P);
    return h + '</div>';
  }

  /* ---------- Chart.js Halo DataLabels + Themed Tooltips ---------- */
  function dataLabelsPlugin(col, bgCol) {
    return {
      id: 'cbiDataLabels',
      afterDatasetsDraw: function (chart) {
        if (!chart || chart.config.type === 'doughnut' || chart.config.type === 'pie' || chart.config.type === 'bubble' || chart.config.type === 'scatter') return;
        var ctx = chart.ctx, isHor = chart.options && chart.options.indexAxis === 'y';
        var ds = chart.data.datasets[0]; if (!ds || !ds.data || ds.data.length > 14) return;
        var meta = chart.getDatasetMeta(0); if (!meta || !meta.data) return;
        ctx.save(); ctx.font = 'bold 10px system-ui,Tahoma,Arial'; ctx.fillStyle = col;
        ctx.strokeStyle = bgCol; ctx.lineWidth = 3; ctx.lineJoin = 'round';
        meta.data.forEach(function (el, i) {
          var raw = ds.data[i]; if (raw == null || typeof raw === 'object') return;
          var txt = ds.label && ds.label.indexOf('عملاء') !== -1 ? String(raw) : moneyShort(raw);
          if (isHor) { var tx = Math.min(chart.width - 28, el.x + 5); ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.strokeText(txt, tx, el.y); ctx.fillText(txt, tx, el.y); }
          else { var ty = Math.max(12, el.y - 5); ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.strokeText(txt, el.x, ty); ctx.fillText(txt, el.x, ty); }
        });
        ctx.restore();
      }
    };
  }
  function destroyCharts() { Object.keys(CHARTS).forEach(function (k) { try { if (CHARTS[k] && CHARTS[k].destroy) CHARTS[k].destroy(); } catch (e) {} }); CHARTS = {}; }

  function mountCharts(A) {
    destroyCharts(); if (typeof Chart === 'undefined') return;
    var P = activePalette(), leg = { labels: { color: P.tx, font: { size: 11 }, boxWidth: 11 } };
    var scale = function (t) { return { ticks: { color: P.mut, font: { size: 10.5 } }, grid: { color: P.grid }, title: t ? { display: true, text: t, color: P.mut, font: { size: 10 } } : { display: false } }; };
    var ttBase = { backgroundColor: P.dk ? '#0f172a' : '#ffffff', titleColor: P.tx, bodyColor: P.tx, borderColor: P.bd, borderWidth: 1, cornerRadius: 10, padding: 10, boxPadding: 5, rtl: true, textDirection: 'rtl' };
    var dl = dataLabelsPlugin(P.tx, P.dk ? '#0d1a2c' : '#ffffff');
    function mk(k, id, cfg) {
      var el = g(id); if (!el) return;
      cfg.options = cfg.options || {};
      cfg.options.plugins = cfg.options.plugins || {};
      cfg.options.plugins.tooltip = Object.assign({}, ttBase, cfg.options.plugins.tooltip || {});
      cfg.plugins = (cfg.plugins || []).concat([dl]);
      try { CHARTS[k] = new Chart(el.getContext('2d'), cfg); } catch (e) {}
    }

    if (STATE.page === 'overview') {
      var rfmKeys = ['champion', 'loyal', 'rising', 'atrisk', 'drain', 'dormant'];
      var isD = STATE.rfmChartMode === 'doughnut';
      mk('rfm', 'cbiRfmCh', {
        type: isD ? 'doughnut' : 'bar',
        data: { labels: rfmKeys.map(function (k) { return RFM_META[k].short; }), datasets: [{ label: 'عملاء', data: rfmKeys.map(function (k) { return A.rfmCounts[k] || 0; }), backgroundColor: rfmKeys.map(function (k) { return RFM_META[k].color; }), borderRadius: isD ? 0 : 7, borderWidth: isD ? 1 : 0, borderColor: P.dk ? '#0e1b2d' : '#fff' }] },
        options: { responsive: true, maintainAspectRatio: false, cutout: isD ? '58%' : undefined, onClick: function (_e, els) { if (!els || !els.length) return; var tk = rfmKeys[els[0].index]; STATE.xf.rfm = (STATE.xf.rfm === tk) ? '' : tk; renderCbi(); }, plugins: { legend: isD ? { position: 'bottom', labels: { color: P.tx, font: { size: 11 } } } : { display: false } }, scales: isD ? undefined : { x: scale(), y: scale('عدد العملاء') } }
      });
      mk('growth', 'cbiGrowthCh', {
        type: 'bar',
        data: { labels: A.growthSeries.map(function (g) { return g.label; }), datasets: [
          { label: 'عملاء عائدون', data: A.growthSeries.map(function (g) { return g.retN; }), backgroundColor: hexToRgba(P.pri, 0.78), borderRadius: 5 },
          { label: 'عملاء جدد', data: A.growthSeries.map(function (g) { return g.newN; }), backgroundColor: hexToRgba('#2563eb', 0.80), borderRadius: 5 }
        ] },
        options: { responsive: true, maintainAspectRatio: false, scales: { x: Object.assign({ stacked: true }, scale()), y: Object.assign({ stacked: true }, scale('عملاء')) }, plugins: { legend: leg } }
      });
      if (A.pareto.length) {
        mk('pareto', 'cbiParetoCh', {
          type: 'bar',
          data: { labels: A.pareto.map(function (x, i) { return dispName(x.name, i).slice(0, 10); }), datasets: [
            { type: 'bar', label: 'ربح العميل (LTV)', data: A.pareto.map(function (x) { return x.ltv; }), backgroundColor: hexToRgba(P.pri, 0.65), borderRadius: 6 },
            { type: 'line', label: 'التراكمي %', data: A.pareto.map(function (x) { return x.cumPct; }), borderColor: '#f59e0b', backgroundColor: 'transparent', borderWidth: 2.5, tension: 0.3, yAxisID: 'y2', pointRadius: 3 }
          ] },
          options: { responsive: true, maintainAspectRatio: false, onClick: function (_e, els) { if (!els || !els.length) return; openProfile(A.pareto[els[0].index].key); }, plugins: { legend: leg }, scales: { x: scale(), y: scale('ج'), y2: { position: 'right', max: 100, min: 0, ticks: { color: '#f59e0b', font: { size: 10 } }, grid: { drawOnChartArea: false }, title: { display: true, text: '%', color: '#f59e0b', font: { size: 10 } } } } }
        });
      }
      var topL = A.uniSorted.slice(0, 10);
      if (topL.length) {
        mk('topLtv', 'cbiTopLtvCh', {
          type: 'bar',
          data: { labels: topL.map(function (u, i) { return dispName(u.name, i).slice(0, 12); }), datasets: [{ label: 'LTV (ج)', data: topL.map(function (u) { return u.ltv; }), backgroundColor: topL.map(function (u) { return segMeta(u.segment).color; }), borderRadius: 6 }] },
          options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, onClick: function (_e, els) { if (!els || !els.length) return; openProfile(topL[els[0].index].key); }, plugins: { legend: { display: false } }, scales: { x: scale('ج'), y: scale() } }
        });
      }
      if (A.areaRows && A.areaRows.length) {
        mk('area', 'cbiAreaCh', {
          type: 'bar',
          data: { labels: A.areaRows.map(function (a) { return a.name; }), datasets: [
            { label: 'LTV (ج)', data: A.areaRows.map(function (a) { return r2(a.ltv); }), backgroundColor: hexToRgba(P.pri, 0.78), borderRadius: 7 },
            { label: 'عملاء', data: A.areaRows.map(function (a) { return a.custs; }), backgroundColor: hexToRgba(P.info, 0.65), borderRadius: 7, yAxisID: 'y2' }
          ] },
          options: { responsive: true, maintainAspectRatio: false, onClick: function (_e, els) { if (!els || !els.length) return; var nm = A.areaRows[els[0].index].name; STATE.xf.area = (STATE.xf.area === nm) ? '' : nm; renderCbi(); }, plugins: { legend: leg }, scales: { x: scale(), y: scale('ج'), y2: { position: 'right', ticks: { color: P.info, font: { size: 10 } }, grid: { drawOnChartArea: false }, title: { display: true, text: 'عملاء', color: P.info, font: { size: 10 } } } } }
        });
      }
      mk('comp', 'cbiCompCh', {
        type: 'bar',
        data: { labels: A.compRows.map(function (c) { return c.name; }), datasets: [
          { label: 'ربح المحل + دفع (LTV)', data: A.compRows.map(function (c) { return c.ltv; }), backgroundColor: P.pri, borderRadius: 7 },
          { label: 'ربح الدفع', data: A.compRows.map(function (c) { return c.eProf; }), backgroundColor: P.info, borderRadius: 7 }
        ] },
        options: { responsive: true, maintainAspectRatio: false, onClick: function (_e, els) { if (!els || !els.length) return; var id = A.compRows[els[0].index].id; STATE.xf.co = (STATE.xf.co === id) ? '' : id; renderCbi(); }, plugins: { legend: leg }, scales: { x: scale(), y: scale('ج') } }
      });
    } else if (STATE.page === 'sales') {
      var ts = A.salesSorted.slice(0, 10);
      if (ts.length) {
        mk('salesTop', 'cbiSalesTopCh', {
          type: 'bar',
          data: { labels: ts.map(function (u, i) { return dispName(u.name, i).slice(0, 11); }), datasets: [
            { label: 'المبيعات', data: ts.map(function (u) { return r2(u.sRev); }), backgroundColor: hexToRgba(P.pri, 0.72), borderRadius: 6 },
            { label: 'الربح', data: ts.map(function (u) { return STATE.maskCost ? 0 : r2(u.sProfit); }), backgroundColor: P.info, borderRadius: 6 }
          ] },
          options: { responsive: true, maintainAspectRatio: false, onClick: function (_e, els) { if (!els || !els.length) return; openProfile(ts[els[0].index].key); }, plugins: { legend: leg }, scales: { x: scale(), y: scale('ج') } }
        });
      }
      if (A.payModeRows.length) {
        mk('payMix', 'cbiPayMixCh', {
          type: 'doughnut',
          data: { labels: A.payModeRows.map(function (r) { return r.name; }), datasets: [{ data: A.payModeRows.map(function (r) { return Math.max(0, r.rev); }), backgroundColor: P.series, borderWidth: 1, borderColor: P.dk ? '#0e1b2d' : '#fff' }] },
          options: { responsive: true, maintainAspectRatio: false, cutout: '56%', onClick: function (_e, els) { if (!els || !els.length) return; var pm = A.payModeRows[els[0].index].name; STATE.xf.payMode = (STATE.xf.payMode === pm) ? '' : pm; renderCbi(); }, plugins: { legend: { position: 'bottom', labels: { color: P.tx, font: { size: 11 } } } } }
        });
      }
      var matS = A.salesCusts.filter(function (u) { return u.invCount > 0; }).slice(0, 40);
      if (matS.length) {
        mk('salesMat', 'cbiSalesMatCh', {
          type: 'bubble',
          data: { datasets: [{ label: 'عملاء البيع', data: matS.map(function (u, i) { return { x: u.invCount, y: STATE.maskCost ? r2(u.sRev) : r2(u.sProfit), r: Math.max(5, Math.min(20, Math.sqrt(Math.max(1, u.sRev)) / 6)), nm: dispName(u.name, i), key: u.key }; }), backgroundColor: matS.map(function (u) { return hexToRgba(u.ws ? '#8b5cf6' : P.pri, 0.58); }), borderColor: matS.map(function (u) { return u.ws ? '#8b5cf6' : P.pri; }) }] },
          options: { responsive: true, maintainAspectRatio: false, onClick: function (_e, els) { if (!els || !els.length) return; openProfile(matS[els[0].index].key); }, plugins: { legend: { display: false }, tooltip: { callbacks: { label: function (c) { var d = c.raw; return d.nm + ': ' + d.x + ' فاتورة · ' + money(d.y); } } } }, scales: { x: scale('عدد الفواتير'), y: scale(STATE.maskCost ? 'الإيراد' : 'الربح') } }
        });
      }
      var ak = ['0-7', '8-30', '31-60', '60+'];
      mk('shopAge', 'cbiShopAgeCh', {
        type: 'bar',
        data: { labels: ak.map(ageLabel), datasets: [{ label: 'دين المحل (ج)', data: ak.map(function (k) { return r2(A.agingShop[k]); }), backgroundColor: ['#10b981', '#f59e0b', '#f97316', '#ef4444'], borderRadius: 7 }] },
        options: { responsive: true, maintainAspectRatio: false, onClick: function (_e, els) { if (!els || !els.length) return; var k = ak[els[0].index]; STATE.xf.age = (STATE.xf.age === k) ? '' : k; renderCbi(); }, plugins: { legend: { display: false } }, scales: { x: scale(), y: scale('ج') } }
      });
    } else if (STATE.page === 'epay') {
      var epB = A.epCusts.filter(function (u) { return u.eVol > 0; }).slice(0, 40);
      if (epB.length) {
        mk('epBub', 'cbiEpBubCh', {
          type: 'bubble',
          data: { datasets: [{ label: 'عملاء الدفع', data: epB.map(function (u, i) { return { x: r2(u.eVol), y: r2(u.eProfit), r: Math.max(5, Math.min(20, 4 + u.eCnt * 1.4)), nm: dispName(u.name, i), key: u.key }; }), backgroundColor: epB.map(function (u) { return hexToRgba(rfmMeta(u.rfm).color, 0.62); }), borderColor: epB.map(function (u) { return rfmMeta(u.rfm).color; }) }] },
          options: { responsive: true, maintainAspectRatio: false, onClick: function (_e, els) { if (!els || !els.length) return; openProfile(epB[els[0].index].key); }, plugins: { legend: { display: false }, tooltip: { callbacks: { label: function (c) { var d = c.raw; return d.nm + ': حركة ' + money(d.x) + ' · ربح ' + money(d.y); } } } }, scales: { x: scale('حركة الدفع (ج)'), y: scale('الربح (ج)') } }
        });
      }
      var st = A.epSorted.slice(0, 8);
      if (st.length) {
        mk('epStack', 'cbiEpStackCh', {
          type: 'bar',
          data: { labels: st.map(function (u, i) { return dispName(u.name, i).slice(0, 10); }), datasets: [
            { label: 'سحب', data: st.map(function (u) { return r2(u.byType.wd.a); }), backgroundColor: '#ef4444' },
            { label: 'إيداع', data: st.map(function (u) { return r2(u.byType.dep.a); }), backgroundColor: '#10b981' },
            { label: 'تحويل', data: st.map(function (u) { return r2(u.byType.trf.a); }), backgroundColor: '#3b82f6' },
            { label: 'فواتير', data: st.map(function (u) { return r2(u.byType.bill.a); }), backgroundColor: '#f59e0b' }
          ] },
          options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, scales: { x: Object.assign({ stacked: true }, scale('ج')), y: Object.assign({ stacked: true }, scale()) }, plugins: { legend: leg } }
        });
      }
      if (A.provRows.length) {
        mk('prov', 'cbiProvCh', {
          type: 'doughnut',
          data: { labels: A.provRows.map(function (r) { return r.name; }), datasets: [{ data: A.provRows.map(function (r) { return r.custN; }), backgroundColor: P.series, borderWidth: 1, borderColor: P.dk ? '#0e1b2d' : '#fff' }] },
          options: { responsive: true, maintainAspectRatio: false, cutout: '56%', onClick: function (_e, els) { if (!els || !els.length) return; var pv = A.provRows[els[0].index].name; STATE.xf.prov = (STATE.xf.prov === pv) ? '' : pv; renderCbi(); }, plugins: { legend: { position: 'bottom', labels: { color: P.tx, font: { size: 11 } } } } }
        });
      }
      mk('hour', 'cbiHourCh', {
        type: 'bar',
        data: { labels: A.epHourArr.map(function (_, i) { return (i < 10 ? '0' + i : i) + ':00'; }), datasets: [{ label: 'عمليات', data: A.epHourArr, backgroundColor: hexToRgba(P.info, 0.72), borderRadius: 4 }] },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: scale(), y: scale('عمليات') } }
      });
    } else if (STATE.page === 'risk') {
      var ak2 = ['0-7', '8-30', '31-60', '60+'];
      mk('uniAge', 'cbiUniAgeCh', {
        type: 'bar',
        data: { labels: ak2.map(ageLabel), datasets: [{ label: 'مديونية موحّدة (ج)', data: ak2.map(function (k) { return r2(A.agingUni[k]); }), backgroundColor: ['#10b981', '#f59e0b', '#f97316', '#ef4444'], borderRadius: 7 }] },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: scale(), y: scale('ج') } }
      });
      mk('dow', 'cbiDowCh', {
        type: 'bar',
        data: { labels: DOW_AR, datasets: [{ label: 'عمليات', data: A.epDowArr, backgroundColor: P.pri, borderRadius: 7 }] },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: scale(), y: scale('عمليات') } }
      });
    }
  }

  /* ---------- Snapshot & Secure Exports (ZERO Secrets) ---------- */
  function buildSnapshotPayload(A) {
    var P = activePalette();
    return {
      title: 'تقرير ذكاء العملاء BI — ' + (S.shop || 'Magd ERP'), version: 'v3.8.0', generatedAt: nowStr(), rangeLabel: A.R.label,
      dark: P.dk, accent: P.pri, accent2: P.pri2, privacy: { phones: STATE.maskPhones, cost: STATE.maskCost, names: STATE.maskNames },
      story: A.story, healthScore: A.healthScore,
      kpis: { active: A.activeCusts.length, total: A.filtered.length, gold: A.segCounts.gold, ltv: A.totLtv, retRate: A.retRate, totDebt: A.totDebt, overdue30: A.overdue30Amt, totSRev: A.totSRev, totEVol: A.totEVol, totEProf: A.totEProf },
      compRows: A.compRows,
      salesTop: A.salesSorted.slice(0, 20).map(function (u, i) { return { name: dispName(u.name, i), phone: dispPhone(u.phone), rfm: rfmMeta(u.rfm).label, invs: u.invCount, rev: r2(u.sRev), prof: STATE.maskCost ? null : r2(u.sProfit), debt: r2(u.shopDebt) }; }),
      epTop: A.epSorted.slice(0, 20).map(function (u, i) { return { name: dispName(u.name, i), phone: dispPhone(u.phone), rfm: rfmMeta(u.rfm).label, cnt: u.eCnt, vol: r2(u.eVol), prof: r2(u.eProfit), wd: r2(u.byType.wd.a), dep: r2(u.byType.dep.a), due: r2(u.epDue) }; }),
      debts: A.debtRows.slice(0, 20).map(function (u, i) { return { name: dispName(u.name, i), phone: dispPhone(u.phone), seg: segMeta(u.segment).label, total: r2(u.totalDebt), days: u.maxDebtDays }; }),
      actions: A.actions
    };
  }
  function exportCsv() {
    var A = LAST || compute();
    var rows = [['الاسم', 'المنطقة', 'الهاتف', 'الشريحة', 'RFM', 'جملة', 'فواتير_البيع', 'إجمالي_المبيعات', 'ربح_البيع', 'دين_المحل', 'عمليات_الدفع', 'حركة_الدفع', 'سحب', 'إيداع', 'تحويل', 'ربح_الدفع', 'مدين_دفع', 'إجمالي_LTV', 'أيام_منذ_آخر_تعامل']];
    A.uniSorted.forEach(function (u, i) {
      rows.push([dispName(u.name, i), u.area || '', dispPhone(u.phone), segMeta(u.segment).label, rfmMeta(u.rfm).label, u.ws ? 'نعم' : 'لا', u.invCount, r2(u.sRev), STATE.maskCost ? '' : r2(u.sProfit), r2(u.shopDebt), u.eCnt, r2(u.eVol), r2(u.byType.wd.a), r2(u.byType.dep.a), r2(u.byType.trf.a), r2(u.eProfit), r2(u.epDue), r2(u.ltv), u.daysSince == null ? '' : u.daysSince]);
    });
    var csv = '\uFEFF' + rows.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n');
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    if (window.MDX && window.MDX.downloadBlob) window.MDX.downloadBlob(blob, 'magd-customers-bi-' + new Date().toISOString().slice(0, 10) + '.csv');
    try { toast('تم تصدير ملف CSV للعملاء ✅'); } catch (e) {}
  }
  function exportStandaloneHtml() {
    var A = LAST || compute(), snap = buildSnapshotPayload(A);
    var safeJson = JSON.stringify(snap).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
    var doc = '<!DOCTYPE html><html lang="ar" dir="rtl" data-theme="' + (snap.dark ? 'dark' : 'light') + '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc2(snap.title) + '</title>' +
      '<style>:root{--bg:#f1f5f9;--card:#fff;--card2:#f8fafc;--tx:#0f172a;--mut:#64748b;--bd:#e2e8f0;--acc:' + snap.accent + ';--acc2:' + snap.accent2 + ';--ok:#10b981;--bad:#ef4444;--warn:#f59e0b}' +
      ':root[data-theme="dark"]{--bg:#07111c;--card:#0e1b2d;--card2:#14243b;--tx:#f1f5f9;--mut:#94a3b8;--bd:#1f334f;--ok:#4ade80;--bad:#f87171;--warn:#fbbf24}' +
      '*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--tx);font-family:system-ui,Tahoma,Arial,sans-serif;padding:16px;font-variant-numeric:tabular-nums}.wrap{max-width:1280px;margin:0 auto}' +
      '.hero{background:linear-gradient(135deg,var(--acc),var(--acc2));color:#fff;border-radius:16px;padding:14px 18px;margin-bottom:12px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px}' +
      '.pill{border:1px solid var(--bd);background:var(--card2);color:var(--tx);border-radius:999px;padding:5px 13px;font-size:12px;cursor:pointer;font-weight:700;font-family:inherit}.pill.on{background:var(--acc);color:#fff;border-color:var(--acc)}' +
      '.card{background:var(--card);border:1px solid var(--bd);border-radius:14px;padding:13px;margin-bottom:10px}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;margin-bottom:10px}' +
      'table{width:100%;border-collapse:collapse;font-size:12px}th,td{padding:7px 8px;border-bottom:1px solid var(--bd);text-align:right;white-space:nowrap}th{color:var(--mut)}.tw{overflow-x:auto}@media print{.no-print{display:none!important}}</style></head><body><div class="wrap" id="app"></div>' +
      '<script>const D=' + safeJson + ';const E=s=>String(s==null?"":s).replace(/[&<>"\x27]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","\\"":"&quot;","\x27":"&#39;"}[c]));' +
      'const M=v=>v==null?"مخفي":(Math.round((+v||0)*100)/100).toLocaleString("en-US")+" ج";let pg="ov";' +
      'function R(){let h=`<div class="hero"><div><h2 style="margin:0;font-size:19px">${E(D.title)}</h2><div style="font-size:11.5px;opacity:.9">${E(D.rangeLabel)} · ${E(D.generatedAt)} · ${E(D.version)}</div></div><button class="pill no-print" onclick="window.print()">🖨️ PDF</button></div>`;' +
      'h+=`<div class="no-print" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">${[["ov","🌐 موحّد"],["sales","🛒 البيع"],["epay","💳 الدفع"],["risk","⚠️ المخاطر"]].map(t=>`<button class="pill ${pg===t[0]?"on":""}" onclick="pg=\x27${t[0]}\x27;R()">${t[1]}</button>`).join("")}</div>`;' +
      'if(pg==="ov")h+=`<div class="card">${E(D.story)}</div><div class="grid"><div class="card"><small>النشطين</small><div><b style="font-size:21px">${D.kpis.active}</b></div></div><div class="card"><small>LTV</small><div><b style="font-size:21px">${M(D.kpis.ltv)}</b></div></div><div class="card"><small>صحة القاعدة</small><div><b style="font-size:21px">${D.healthScore}/100</b></div></div><div class="card"><small>الديون</small><div><b style="font-size:21px">${M(D.kpis.totDebt)}</b></div></div></div><div class="card"><b>🏢 الشركات</b><div class="tw"><table><thead><tr><th>الشركة</th><th>عملاء</th><th>ذهب</th><th>مبيعات</th><th>ربح دفع</th><th>LTV</th></tr></thead><tbody>${D.compRows.map(c=>`<tr><td>${E(c.name)}</td><td>${c.custCnt}</td><td>${c.goldCnt}</td><td>${M(c.sRev)}</td><td>${M(c.eProf)}</td><td><b>${M(c.ltv)}</b></td></tr>`).join("")}</tbody></table></div></div>`;' +
      'else if(pg==="sales")h+=`<div class="card"><b>🛒 أعلى عملاء البيع</b><div class="tw"><table><thead><tr><th>العميل</th><th>RFM</th><th>فواتير</th><th>المبيعات</th><th>الربح</th><th>الدين</th></tr></thead><tbody>${D.salesTop.map(u=>`<tr><td><b>${E(u.name)}</b></td><td>${E(u.rfm)}</td><td>${u.invs}</td><td>${M(u.rev)}</td><td>${M(u.prof)}</td><td>${M(u.debt)}</td></tr>`).join("")}</tbody></table></div></div>`;' +
      'else if(pg==="epay")h+=`<div class="card"><b>💳 أعلى عملاء الدفع</b><div class="tw"><table><thead><tr><th>العميل</th><th>RFM</th><th>عمليات</th><th>سحب</th><th>إيداع</th><th>الربح</th><th>مدين</th></tr></thead><tbody>${D.epTop.map(u=>`<tr><td><b>${E(u.name)}</b></td><td>${E(u.rfm)}</td><td>${u.cnt}</td><td>${M(u.wd)}</td><td>${M(u.dep)}</td><td><b>${M(u.prof)}</b></td><td>${M(u.due)}</td></tr>`).join("")}</tbody></table></div></div>`;' +
      'else h+=`<div class="card"><b>🧾 مخاطر المديونيات</b><div class="tw"><table><thead><tr><th>العميل</th><th>الشريحة</th><th>الإجمالي</th><th>العمر</th></tr></thead><tbody>${D.debts.map(d=>`<tr><td>${E(d.name)}</td><td>${E(d.seg)}</td><td><b>${M(d.total)}</b></td><td>${d.days}ي</td></tr>`).join("")}</tbody></table></div></div><div class="card"><b>✅ خطة الأسبوع</b><ul>${D.actions.map(a=>`<li>${E(a)}</li>`).join("")}</ul></div>`;' +
      'h+=`<div style="text-align:center;opacity:.65;font-size:11px;padding:10px">Magd ERP ${E(D.version)} — ملف تفاعلي أوفلاين بدون كلمات سر أو مفاتيح.</div>`;document.getElementById("app").innerHTML=h;}R();<\/script></body></html>';
    var blob = new Blob([doc], { type: 'text/html;charset=utf-8' });
    if (window.MDX && window.MDX.downloadBlob) window.MDX.downloadBlob(blob, 'magd-customers-bi-v300-' + new Date().toISOString().slice(0, 10) + '.html');
    try { toast('تم تنزيل تقرير HTML التفاعلي للعملاء ✅'); } catch (e) {}
  }
  function exportPdf() {
    var A = LAST || compute(), snap = buildSnapshotPayload(A);
    var pHtml = '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>' + esc2(snap.title) + '</title>' +
      '<style>@page{size:A4 landscape;margin:10mm}body{font-family:system-ui,Tahoma,Arial,sans-serif;color:#111}h2{margin:0;color:' + snap.accent + '}.k{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:10px 0}.kb{border:1px solid #cbd5e1;border-top:3px solid ' + snap.accent + ';border-radius:8px;padding:8px}table{width:100%;border-collapse:collapse;font-size:11px;margin-top:8px}th,td{border:1px solid #cbd5e1;padding:5px;text-align:right}th{background:#f1f5f9}</style></head><body>' +
      '<h2>👥 ' + esc2(snap.title) + '</h2><div style="font-size:11px;color:#475569">' + esc2(A.R.label) + ' · ' + esc2(snap.generatedAt) + '</div>' +
      '<p style="font-size:12px;background:#f8fafc;padding:7px;border-right:3px solid ' + snap.accent + '">' + esc2(snap.story) + '</p>' +
      '<div class="k"><div class="kb"><small>العملاء النشطين</small><div><b>' + ar(A.activeCusts.length) + '</b></div></div><div class="kb"><small>LTV</small><div><b>' + money(A.totLtv) + '</b></div></div><div class="kb"><small>صحة القاعدة</small><div><b>' + A.healthScore + '/100</b></div></div><div class="kb"><small>الديون</small><div><b>' + money(A.totDebt) + '</b></div></div></div>' +
      '<h3>أعلى عملاء البيع</h3><table><thead><tr><th>العميل</th><th>RFM</th><th>فواتير</th><th>المبيعات</th><th>الربح</th><th>الدين</th></tr></thead><tbody>' + snap.salesTop.slice(0, 8).map(function (u) { return '<tr><td>' + esc2(u.name) + '</td><td>' + esc2(u.rfm) + '</td><td>' + u.invs + '</td><td>' + money(u.rev) + '</td><td>' + (u.prof == null ? '—' : money(u.prof)) + '</td><td>' + money(u.debt) + '</td></tr>'; }).join('') + '</tbody></table>' +
      '<h3>أعلى عملاء الدفع</h3><table><thead><tr><th>العميل</th><th>RFM</th><th>عمليات</th><th>حركة</th><th>الربح</th><th>مدين</th></tr></thead><tbody>' + snap.epTop.slice(0, 8).map(function (u) { return '<tr><td>' + esc2(u.name) + '</td><td>' + esc2(u.rfm) + '</td><td>' + u.cnt + '</td><td>' + money(u.vol) + '</td><td>' + money(u.prof) + '</td><td>' + money(u.due) + '</td></tr>'; }).join('') + '</tbody></table></body></html>';
    var fr = document.createElement('iframe'); fr.style.cssText = 'position:fixed;left:-9999px;width:1000px;height:600px;border:0';
    fr.setAttribute('sandbox', 'allow-same-origin allow-modals'); fr.srcdoc = pHtml; document.body.appendChild(fr);
    fr.onload = function () { setTimeout(function () { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) {} setTimeout(function () { try { fr.remove(); } catch (e) {} }, 2500); }, 200); };
  }
  function exportWhatsApp(includePlan) {
    var A = LAST || compute();
    var lines = ['👥 *تقرير ذكاء العملاء BI — ' + (S.shop || 'Magd ERP') + '*', '🗓️ ' + A.R.label,
      '✅ النشطين: ' + ar(A.activeCusts.length) + ' (ذهب: ' + ar(A.segCounts.gold) + ' · احتفاظ: ' + pct(A.retRate) + ')',
      '💎 إجمالي LTV: ' + money(A.totLtv),
      '🛒 مبيعات مسجّلة: ' + money(A.totSRev) + ' · 💳 ربح دفع: ' + money(A.totEProf),
      '💚 صحة القاعدة: ' + A.healthScore + '/100 · ⏳ ديون: ' + money(A.totDebt) + ' (متأخر +30ي: ' + money(A.overdue30Amt) + ')'];
    if (includePlan || A.actions.length) { lines.push('', '*خطة العمل للعملاء:*'); A.actions.forEach(function (a) { lines.push('• ' + a); }); }
    window.open('https://wa.me/?text=' + encodeURIComponent(lines.join('\n')), '_blank', 'noopener');
  }

  /* ---------- Event Binding ---------- */
  function renderCbi() { try { if (typeof render === 'function') render(); } catch (e) {} }
  function bindEvents() {
    var A = LAST || compute();
    if (g('cbiThemeBtn')) g('cbiThemeBtn').onclick = toggleTheme;
    if (g('cbiViewsBtn')) g('cbiViewsBtn').onclick = function () { STATE.showViews = !STATE.showViews; STATE.showExport = false; renderCbi(); };
    if (g('cbiExportBtn')) g('cbiExportBtn').onclick = function () { STATE.showExport = !STATE.showExport; STATE.showViews = false; renderCbi(); };
    if (g('cbiExportClose')) g('cbiExportClose').onclick = function () { STATE.showExport = false; renderCbi(); };
    document.querySelectorAll('[data-cbipage]').forEach(function (b) { b.onclick = function () { STATE.page = b.getAttribute('data-cbipage'); renderCbi(); }; });
    document.querySelectorAll('[data-cbiacc]').forEach(function (el) { el.onclick = function () { getCfg().accent = el.getAttribute('data-cbiacc'); saveCfg(); renderCbi(); }; });
    if (g('cbiCustomColor')) g('cbiCustomColor').onchange = function () { getCfg().accent = this.value; saveCfg(); renderCbi(); };
    document.querySelectorAll('[data-cbir]').forEach(function (b) { b.onclick = function () { STATE.range = +b.getAttribute('data-cbir'); STATE.dFrom = ''; STATE.dTo = ''; STATE.xf.bucket = ''; renderCbi(); }; });
    if (g('cbiFrom')) g('cbiFrom').onchange = function () { STATE.dFrom = this.value; STATE.range = 'custom'; renderCbi(); };
    if (g('cbiTo')) g('cbiTo').onchange = function () { STATE.dTo = this.value; STATE.range = 'custom'; renderCbi(); };
    if (g('cbiCo')) g('cbiCo').onchange = function () { STATE.co = this.value; STATE.xf.co = ''; renderCbi(); };
    if (g('cbiBr')) g('cbiBr').onchange = function () { STATE.br = this.value; renderCbi(); };
    if (g('cbiSrc')) g('cbiSrc').onchange = function () { STATE.src = this.value; renderCbi(); };
    if (g('cbiWs')) g('cbiWs').onchange = function () { STATE.wsF = this.value; renderCbi(); };
    if (g('cbiArea')) g('cbiArea').onchange = function () { STATE.area = this.value; STATE.xf.area = ''; renderCbi(); };
    document.querySelectorAll('[data-cbiarea]').forEach(function (tr) { tr.onclick = function () { var nm = tr.getAttribute('data-cbiarea'); STATE.xf.area = (STATE.xf.area === nm) ? '' : nm; renderCbi(); }; });
    if (g('cbiCashier')) g('cbiCashier').onchange = function () { STATE.cashier = this.value; renderCbi(); };
    if (g('cbiSearch')) {
      var si = g('cbiSearch');
      si.onkeydown = function (e) { if (e.key === 'Enter') { STATE.q = this.value; renderCbi(); } };
      si.onchange = function () { STATE.q = this.value; renderCbi(); };
    }
    if (g('cbiReset')) g('cbiReset').onclick = function () {
      STATE.range = 30; STATE.dFrom = ''; STATE.dTo = ''; STATE.co = '__all'; STATE.br = ''; STATE.src = 'all'; STATE.wsF = 'all'; STATE.area = ''; STATE.cashier = ''; STATE.q = '';
      STATE.xf = { co: '', rfm: '', prov: '', cat: '', epType: '', payMode: '', ws: '', age: '', area: '', custKey: '' }; renderCbi();
    };
    document.querySelectorAll('[data-cbixf]').forEach(function (el) { el.onclick = function () { STATE.xf[el.getAttribute('data-cbixf')] = ''; renderCbi(); }; });
    if (g('cbiClrSrc')) g('cbiClrSrc').onclick = function () { STATE.src = 'all'; renderCbi(); };
    if (g('cbiClrQ')) g('cbiClrQ').onclick = function () { STATE.q = ''; renderCbi(); };
    document.querySelectorAll('[data-cbicorow]').forEach(function (tr) { tr.onclick = function () { var id = tr.getAttribute('data-cbicorow'); STATE.xf.co = (STATE.xf.co === id) ? '' : id; renderCbi(); }; });
    document.querySelectorAll('[data-cbiprof]').forEach(function (b) { b.onclick = function () { openProfile(b.getAttribute('data-cbiprof')); }; });
    if (g('cbiRfmMode')) g('cbiRfmMode').onclick = function () { STATE.rfmChartMode = STATE.rfmChartMode === 'bar' ? 'doughnut' : 'bar'; renderCbi(); };
    if (g('cbiSalesSort')) g('cbiSalesSort').onchange = function () { STATE.salesSort = this.value; renderCbi(); };
    if (g('cbiEpSort')) g('cbiEpSort').onchange = function () { STATE.epSort = this.value; renderCbi(); };
    if (g('cbiSendWaPlan')) g('cbiSendWaPlan').onclick = function () { exportWhatsApp(true); };

    if (g('cbiSaveView')) g('cbiSaveView').onclick = function () {
      var nm = String((g('cbiViewName') || {}).value || '').trim(); if (!nm) return;
      getCfg().views.push({ name: nm, page: STATE.page, range: STATE.range, co: STATE.co, src: STATE.src, wsF: STATE.wsF, accent: getCfg().accent, xf: Object.assign({}, STATE.xf) });
      saveCfg(); renderCbi();
    };
    document.querySelectorAll('[data-cbiloadv]').forEach(function (el) {
      el.onclick = function (e) {
        if (e.target && e.target.hasAttribute('data-cbidelv')) return;
        var v = getCfg().views[+el.getAttribute('data-cbiloadv')]; if (!v) return;
        STATE.page = v.page || 'overview'; STATE.range = v.range; STATE.co = v.co || '__all'; STATE.src = v.src || 'all'; STATE.wsF = v.wsF || 'all';
        STATE.xf = Object.assign({ co: '', rfm: '', prov: '', cat: '', epType: '', payMode: '', ws: '', age: '', custKey: '' }, v.xf || {});
        if (v.accent) getCfg().accent = v.accent; saveCfg(); renderCbi();
      };
    });
    document.querySelectorAll('[data-cbidelv]').forEach(function (el) { el.onclick = function (e) { e.stopPropagation(); getCfg().views.splice(+el.getAttribute('data-cbidelv'), 1); saveCfg(); renderCbi(); }; });

    if (g('cbiMaskPhones')) g('cbiMaskPhones').onchange = function () { STATE.maskPhones = this.checked; renderCbi(); };
    if (g('cbiMaskCost')) g('cbiMaskCost').onchange = function () { STATE.maskCost = this.checked; renderCbi(); };
    if (g('cbiMaskNames')) g('cbiMaskNames').onchange = function () { STATE.maskNames = this.checked; renderCbi(); };
    if (g('cbiDoHtml')) g('cbiDoHtml').onclick = exportStandaloneHtml;
    if (g('cbiDoCsv')) g('cbiDoCsv').onclick = exportCsv;
    if (g('cbiDoPdf')) g('cbiDoPdf').onclick = exportPdf;
    if (g('cbiDoWa')) g('cbiDoWa').onclick = function () { exportWhatsApp(false); };

    setTimeout(function () { mountCharts(A); }, 18);
  }

  window.mdxCustBi = {
    compute: compute,
    buildSnapshotPayload: function () { return buildSnapshotPayload(LAST || compute()); },
    openProfile: openProfile,
    setState: function (patch) { Object.assign(STATE, patch || {}); },
    palettes: PALETTES
  };

  try { if (!TL2.some(function (t) { return t && t[0] === 'cbi'; })) TL2.unshift(['cbi', '👥', 'ذكاء العملاء BI']); } catch (e) {}
  try { var _tb = toolBody; toolBody = function (k) { if (k === 'cbi') { try { return buildHtml(); } catch (e) { return '<div class="card bad">خطأ في ذكاء العملاء BI: ' + esc2(e && e.message || e) + '</div>'; } } return _tb.apply(this, arguments); }; } catch (e) {}
  try { var _tc = toolCtl; toolCtl = function (k) { if (k === 'cbi') { try { bindEvents(); } catch (e) {} return; } return _tc.apply(this, arguments); }; } catch (e) {}
})();

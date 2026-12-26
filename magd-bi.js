/* ============================================================
   Magd ERP v2.7.0 — magd-bi.js
   📈 بوابة المدير التنفيذية — 3 صفحات تفاعلية بأسلوب Power BI Pro:
   1) 🏢 النظرة التنفيذية: KPIs + Sparklines + Break-Even اليومي + Forecast + Anomaly Watch + Waterfall + مقارنة الشركات
   2) 💳 عملاء الدفع 360°: ربط المحل+الدفع بالموبايل (LTV) + Silent VIP Churn Radar + فلتر نوع الخدمة +
      تحويلات معلّقة (طريقتين 3 و 4) + تركّز الربح + حدود المحافظ + ROCE (المحل vs الدفع)
   3) ⚖️ المقارنة والقرارات: مقارنة فترتين أو شركتين + جدول المستحقات الموحّد (محل+دفع+طريقتين 3/4) + خطة الأسبوع
   - Cross-Filtering حقيقي + ثيم فاتح/ليلي + 5 ألوان + Color Picker + What-If + أهداف شهرية + Views + TV Mode (60ث)
   - التصدير للمدير مع ملاحظة المدير و Privacy Mask:
     HTML تفاعلي مستقل أوفلاين (بـ 3 تبويبات!) + صورة PNG عالية الدقة + PDF أفقي معزول + واتساب.
   ============================================================ */
(function () {
  'use strict';
  if (typeof S === 'undefined' || typeof TL2 === 'undefined') return;

  var DAY = 86400000;
  var THEME_KEY = 'magd_theme';
  var ACCENT_KEY = 'magd_bi_accent';
  var TYPE_AR = { wd: 'سحب', dep: 'إيداع', trf: 'تحويل', transfer: 'تحويل', bill: 'فواتير', topup: 'شحن', cash: 'كاش', other: 'أخرى' };
  var PALETTES = {
    teal:    { label: 'تيل أصلي',      pri: '#0f766e', pri2: '#0e7490', darkPri: '#2dd4bf', soft: 'rgba(15,118,110,0.12)', series: ['#0f766e', '#2563eb', '#f59e0b', '#8b5cf6', '#ef4444', '#06b6d4'] },
    powerbi: { label: 'أزرق Power BI', pri: '#2563eb', pri2: '#0284c7', darkPri: '#60a5fa', soft: 'rgba(37,99,235,0.12)',  series: ['#2563eb', '#0ea5e9', '#f59e0b', '#10b981', '#ef4444', '#8b5cf6'] },
    violet:  { label: 'بنفسجي تنفيذي', pri: '#7c3aed', pri2: '#4f46e5', darkPri: '#a78bfa', soft: 'rgba(124,58,237,0.12)', series: ['#7c3aed', '#2563eb', '#ec4899', '#10b981', '#f59e0b', '#06b6d4'] },
    emerald: { label: 'زمردي مالي',    pri: '#059669', pri2: '#0f766e', darkPri: '#34d399', soft: 'rgba(5,150,105,0.12)',  series: ['#059669', '#0284c7', '#f59e0b', '#8b5cf6', '#ef4444', '#14b8a6'] },
    amber:   { label: 'كهرماني ذهبي',  pri: '#d97706', pri2: '#b45309', darkPri: '#fbbf24', soft: 'rgba(217,119,6,0.12)',  series: ['#d97706', '#0f766e', '#2563eb', '#dc2626', '#7c3aed', '#0891b2'] }
  };

  var STATE = {
    page: 'exec',      // exec | epay360 | compare
    range: 30,         // 1 | 7 | 30 | 90 | 365 | 0 | 'custom'
    dFrom: '', dTo: '',
    co: '__all', br: '', act: 'all', cashier: '',
    provMode: 'bar',
    tblTab: 'prods',
    epSegF: 'all',     // all | gold | epOnly | shopOnly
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
      bg: dk ? '#0b1220' : '#f4f6f9', card: dk ? '#111b2e' : '#ffffff', card2: dk ? '#162238' : '#f8fafc',
      tx: dk ? '#f1f5f9' : '#0f172a', mut: dk ? '#94a3b8' : '#64748b', bd: dk ? '#243247' : '#e2e8f0',
      grid: dk ? 'rgba(148,163,184,0.14)' : 'rgba(15,23,42,0.08)',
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
    var ptTr = sum(rawArr('pt').filter(function (x) { return x && x.pid === pid && x.transfer && !x.credit; }), function (x) { return n(x.amt); });
    var ptPo = sum(rawArr('pt').filter(function (x) { return x && x.pid === pid && x.pendCashOut; }), function (x) { return n(x.amt); });
    var net = r2(d - dOut + ptCr + ptPo - ptTr - p - mIn + mOut);
    return { bal: Math.max(0, net), credit: Math.max(0, -net), net: net, pending: mPend, pendIn: 0, pendOut: 0, due: null, open: [] };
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

  /* ---------- Main Compute Engine ---------- */
  function compute() {
    var R = rangeBounds(), now = Date.now(), s0 = sodTs(now);
    var cos = liveCompanies();
    var products = rawArr('products'), prodById = {};
    products.forEach(function (p) { if (p && p.id) prodById[p.id] = p; });
    var customers = rawArr('customers'), epList = rawArr('ep');
    var allSales = rawArr('sales'), allPt = rawArr('pt'), allExp = rawArr('expenses');
    var allWr = rawArr('wr'), allSl = rawArr('sl'), allDbt = rawArr('dbt'), allPay = rawArr('pay'), allBr = rawArr('br');

    // Maps for Customer 360° linkage (normPhone + pid)
    var epById = {}, epByPh = {}, custById = {}, custByPh = {};
    epList.forEach(function (e) { if (!e) return; if (e.id) epById[e.id] = e; var ph = nPhone(e.phone); if (ph) epByPh[ph] = e; });
    customers.forEach(function (c) { if (!c) return; if (c.id) custById[c.id] = c; var ph = nPhone(c.phone); if (ph) custByPh[ph] = c; });

    function epKeyOf(x) {
      if (x && x.pid && epById[x.pid]) return 'ep:' + x.pid;
      var ph = nPhone(x && x.phone);
      if (ph) return 'ph:' + ph;
      var nm = String((x && (x.pname || x.ref || x.name)) || '').trim();
      return nm ? ('nm:' + nm.toLowerCase()) : 'anon';
    }
    function epNameOf(x) {
      if (x && x.pid && epById[x.pid]) return epById[x.pid].name || 'عميل';
      var ph = nPhone(x && x.phone);
      if (ph && epByPh[ph]) return epByPh[ph].name || ph;
      if (ph && custByPh[ph]) return custByPh[ph].name || ph;
      return String((x && (x.pname || x.ref || x.phone)) || 'عميل دفع').trim();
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
      if (!x || !passDate(x, a, b) || STATE.act === 'shop') return false;
      if (skip !== 'co' && effCo !== '__all' && coOf(x) !== effCo) return false;
      if (skip !== 'prov' && STATE.xf.prov && nProv(x.prov) !== STATE.xf.prov) return false;
      if (skip !== 'epType' && STATE.xf.epType && nType(x.type || x.kind) !== STATE.xf.epType) return false;
      if (skip !== 'epCust' && STATE.xf.epCust && epKeyOf(x) !== STATE.xf.epCust) return false;
      if (skip !== 'bucket' && STATE.xf.bucket && bucketOf(x.date, R) !== STATE.xf.bucket) return false;
      return true;
    }
    function passExp(e, a, b, coOvr) {
      if (!e || !passDate(e, a, b) || STATE.act === 'epay') return false;
      var cc = coOvr || effCo;
      if (cc !== '__all' && coOf(e) !== cc) return false;
      if (!coOvr && STATE.xf.bucket && bucketOf(e.date, R) !== STATE.xf.bucket) return false;
      return true;
    }
    function passWr(w, a, b, coOvr) {
      if (!w || !passDate(w, a, b) || STATE.act === 'shop') return false;
      var cc = coOvr || effCo;
      if (cc !== '__all' && coOf(w) !== cc) return false;
      if (!coOvr && STATE.xf.prov && nProv(w.prov) !== STATE.xf.prov) return false;
      return true;
    }

    function aggPeriod(a, b, coOvr) {
      var ss = allSales.filter(function (s) {
        if (coOvr) return s && passDate(s, a, b) && (coOvr === '__all' || coOf(s) === coOvr);
        return passSale(s, a, b);
      });
      var pp = allPt.filter(function (x) {
        if (coOvr) return x && passDate(x, a, b) && (coOvr === '__all' || coOf(x) === coOvr);
        return passPt(x, a, b);
      });
      var ee = allExp.filter(function (e) { return passExp(e, a, b, coOvr); });
      var ww = allWr.filter(function (w) { return passWr(w, a, b, coOvr); });
      var shopRev = 0, shopCost = 0, shopDisc = 0, shopRet = 0, ivSet = {};
      ss.forEach(function (s) {
        var q = n(s.qty), pr = n(s.price), co = n(s.cost), di = n(s.disc);
        shopRev += q * pr - di; shopCost += q * co; shopDisc += Math.max(0, di);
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
      var invCount = Object.keys(ivSet).length;
      return {
        sales: ss, pt: pp, exp: ee, wr: ww,
        shopRev: r2(shopRev), shopCost: r2(shopCost), shopGross: r2(shopGross), shopDisc: r2(shopDisc), shopRet: r2(shopRet),
        epAmt: r2(epAmt), epFee: r2(epFee), epCost: r2(epCost), epProfit: r2(epProfit),
        expAmt: r2(expAmt), shortage: r2(shortage),
        totalRev: r2(totalRev), netProfit: r2(netProfit), margin: totalRev > 0 ? r2(netProfit / totalRev * 100) : 0,
        invCount: invCount, ptCount: pp.length, totalOps: invCount + pp.length, aov: invCount > 0 ? r2(shopRev / invCount) : 0
      };
    }

    var cur = aggPeriod(R.a, R.b);
    var prev = (R.pa === 0 && R.pb === 0) ? null : aggPeriod(R.pa, R.pb);
    var wiNet = r2(cur.netProfit + cur.shopRev * (n(STATE.wi.pricePct) / 100) - cur.expAmt * (n(STATE.wi.expPct) / 100) + cur.epFee * (n(STATE.wi.feePct) / 100));
    var wiDiff = r2(wiNet - cur.netProfit);

    // Daily Break-Even Meter
    var exp30 = sum(allExp.filter(function (e) { return e && n(e.date) >= now - 30 * DAY && (effCo === '__all' || coOf(e) === effCo); }), function (e) { return n(e.amt); });
    var dailyBurn = r2(Math.max(0, exp30 / 30));
    var todaySales = allSales.filter(function (s) { return s && n(s.date) >= s0 && (effCo === '__all' || coOf(s) === effCo); });
    var todayPt = allPt.filter(function (x) { return x && n(x.date) >= s0 && (effCo === '__all' || coOf(x) === effCo); });
    var todayGross = r2(sum(todaySales, function (s) { return n(s.qty) * (n(s.price) - n(s.cost)) - n(s.disc); }) + sum(todayPt, function (x) { return n(x.fee) - n(x.cost); }));
    var bePct = dailyBurn > 0 ? r2((todayGross / dailyBurn) * 100) : (todayGross > 0 ? 100 : 0);
    var breakEven = { dailyBurn: dailyBurn, todayGross: todayGross, pct: bePct, remaining: r2(Math.max(0, dailyBurn - todayGross)) };

    // Month-End Forecast
    var dNow = new Date(now), dim = new Date(dNow.getFullYear(), dNow.getMonth() + 1, 0).getDate();
    var elapsedDays = Math.max(1, dNow.getDate()), daysLeft = Math.max(0, dim - dNow.getDate());
    var monthStart = new Date(dNow.getFullYear(), dNow.getMonth(), 1).getTime();
    var mtd = aggPeriod(monthStart, now + 1);
    var forecast = {
      projRev: r2(mtd.totalRev + (mtd.totalRev / elapsedDays) * daysLeft),
      projNet: r2(mtd.netProfit + (mtd.netProfit / elapsedDays) * daysLeft),
      mtdRev: mtd.totalRev, mtdNet: mtd.netProfit, daysLeft: daysLeft, dailyAvgRev: r2(mtd.totalRev / elapsedDays)
    };

    // Anomaly Watch
    var avgPtAmt = allPt.length ? (sum(allPt, function (x) { return n(x.amt); }) / allPt.length) : 0;
    var anomalies = [];
    todayPt.forEach(function (x) {
      if (avgPtAmt > 0 && n(x.amt) >= 500 && n(x.amt) > avgPtAmt * 2.5) {
        anomalies.push({ tone: 'warn', icon: '⚡', title: 'عملية دفع ضخمة اليوم: ' + money(x.amt), sub: nProv(x.prov) + ' — ' + epNameOf(x) + ' (أكثر من 2.5× المتوسط)' });
      }
      if (n(x.fee) - n(x.cost) < 0) {
        anomalies.push({ tone: 'bad', icon: '🔻', title: 'عملية دفع بخسارة: ' + money(n(x.fee) - n(x.cost)), sub: nProv(x.prov) + ' — مبلغ ' + money(x.amt) });
      }
    });
    todaySales.forEach(function (s) {
      var line = n(s.qty) * n(s.price), di = n(s.disc);
      if (di >= 50 || (line > 0 && di / line >= 0.15)) {
        anomalies.push({ tone: 'warn', icon: '🏷️', title: 'خصم مرتفع اليوم: ' + money(di), sub: (s.name || 'صنف') + (s.u ? ' — كاشير: ' + s.u : '') });
      }
    });

    // Time Series
    var labels = bucketOrder(R), bMap = {};
    labels.forEach(function (l) { bMap[l] = { label: l, rev: 0, net: 0 }; });
    allSales.filter(function (s) { return passSale(s, R.a, R.b, 'bucket'); }).forEach(function (s) {
      var k = bucketOf(s.date, R); if (!bMap[k]) bMap[k] = { label: k, rev: 0, net: 0 };
      var lr = n(s.qty) * n(s.price) - n(s.disc); bMap[k].rev += lr; bMap[k].net += lr - n(s.qty) * n(s.cost);
    });
    allPt.filter(function (x) { return passPt(x, R.a, R.b, 'bucket'); }).forEach(function (x) {
      var k = bucketOf(x.date, R); if (!bMap[k]) bMap[k] = { label: k, rev: 0, net: 0 };
      var ep = n(x.fee) - n(x.cost); bMap[k].rev += n(x.fee); bMap[k].net += ep;
    });
    allExp.filter(function (e) { return passExp(e, R.a, R.b); }).forEach(function (e) {
      var k = bucketOf(e.date, R); if (bMap[k]) bMap[k].net -= n(e.amt);
    });
    var series = labels.map(function (l) { return bMap[l]; });

    // Companies Comparison
    var compRows = cos.map(function (c, i) {
      var p = aggPeriod(R.a, R.b, c.id), goal = companyGoal(c);
      return {
        id: c.id, name: c.name || 'شركة', color: safeHex(c.color, PALETTES.teal.series[i % 6]),
        rev: p.totalRev, shopRev: p.shopRev, epFee: p.epFee, epProf: p.epProfit, exp: p.expAmt,
        net: p.netProfit, margin: p.margin, cnt: p.invCount + p.ptCount,
        goal: goal, goalPct: goal > 0 ? r2(Math.min(999, p.totalRev / goal * 100)) : 0
      };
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

    // Customer 360° (Unified Shop + E-Pay via normPhone!)
    var uniMap = {};
    function touchUni(key, name, phone, pid, cid) {
      if (!uniMap[key]) uniMap[key] = { key: key, name: name || 'عميل', phone: phone || '', pid: pid || '', cid: cid || '', shopRev: 0, shopProfit: 0, shopCnt: 0, epVol: 0, epFee: 0, epProfit: 0, epCnt: 0, lastEp: 0, bal: 0, payable: 0, pend: 0 };
      var o = uniMap[key];
      if (pid && !o.pid) o.pid = pid;
      if (cid && !o.cid) o.cid = cid;
      if (phone && !o.phone) o.phone = phone;
      if (name && (o.name === 'عميل' || !o.name)) o.name = name;
      return o;
    }
    customers.forEach(function (c) {
      if (!c || (effCo !== '__all' && coOf(c) !== effCo)) return;
      var ph = nPhone(c.phone);
      touchUni(ph ? ('ph:' + ph) : ('cu:' + c.id), c.name, c.phone, '', c.id);
    });
    epList.forEach(function (e) {
      if (!e || (effCo !== '__all' && coOf(e) !== effCo)) return;
      var ph = nPhone(e.phone);
      var o = touchUni(ph ? ('ph:' + ph) : ('ep:' + e.id), e.name, e.phone, e.id, '');
      var inf = epInfoSafe(e.id);
      o.bal += Math.max(0, n(inf.net));
      o.payable += Math.max(0, -n(inf.net));
      o.pend += n(inf.pending) + n(inf.pendIn) + n(inf.pendOut);
    });
    cur.sales.forEach(function (s) {
      if (!s.cid || !custById[s.cid]) return;
      var c = custById[s.cid], ph = nPhone(c.phone);
      var o = touchUni(ph ? ('ph:' + ph) : ('cu:' + c.id), c.name, c.phone, '', c.id);
      var lr = n(s.qty) * n(s.price) - n(s.disc);
      o.shopRev += lr; o.shopProfit += lr - n(s.qty) * n(s.cost); o.shopCnt++;
    });
    // Track all-time last e-pay txn date for Churn Radar
    var allEpLast = {}, allEpCnt = {}, allEpProf = {};
    allPt.forEach(function (x) {
      if (!x || (effCo !== '__all' && coOf(x) !== effCo)) return;
      var ph = nPhone(x.phone) || (x.pid && epById[x.pid] ? nPhone(epById[x.pid].phone) : '');
      var k = ph ? ('ph:' + ph) : epKeyOf(x);
      allEpLast[k] = Math.max(allEpLast[k] || 0, n(x.date));
      allEpCnt[k] = (allEpCnt[k] || 0) + 1;
      allEpProf[k] = (allEpProf[k] || 0) + (n(x.fee) - n(x.cost));
    });
    allPt.filter(function (x) { return passPt(x, R.a, R.b, 'epCust'); }).forEach(function (x) {
      var ep = x.pid ? epById[x.pid] : null;
      var ph = nPhone(x.phone || (ep && ep.phone));
      var k = ph ? ('ph:' + ph) : epKeyOf(x);
      var o = touchUni(k, epNameOf(x), x.phone || (ep && ep.phone) || '', x.pid || '', '');
      o.epVol += n(x.amt); o.epFee += n(x.fee); o.epProfit += n(x.fee) - n(x.cost); o.epCnt++;
      o.lastEp = Math.max(o.lastEp, n(x.date));
    });

    var uniList = Object.keys(uniMap).map(function (k) {
      var o = uniMap[k];
      var lastAll = Math.max(o.lastEp, allEpLast[k] || 0);
      o.lastEpAll = lastAll;
      o.daysSinceEp = lastAll ? Math.max(0, Math.floor((now - lastAll) / DAY)) : null;
      o.totalLtv = r2(o.shopProfit + o.epProfit);
      o.per1k = o.epVol > 0 ? r2(o.epProfit / o.epVol * 1000) : 0;
      o.segment = (o.shopCnt > 0 && o.epCnt > 0) ? 'gold' : (o.epCnt > 0 ? 'epOnly' : (o.shopCnt > 0 ? 'shopOnly' : (o.pid ? 'epOnly' : 'shopOnly')));
      o.allEpCnt = allEpCnt[k] || o.epCnt;
      o.allEpProf = r2(allEpProf[k] || o.epProfit);
      return o;
    });
    var segCounts = { gold: 0, epOnly: 0, shopOnly: 0 };
    uniList.forEach(function (u) { segCounts[u.segment] = (segCounts[u.segment] || 0) + 1; });

    var epTopCusts = uniList.filter(function (u) { return u.epCnt > 0 || u.epVol > 0; }).sort(function (a, b) { return b.epProfit - a.epProfit; });
    var epPosSum = sum(epTopCusts.filter(function (u) { return u.epProfit > 0; }), function (u) { return u.epProfit; });
    var top1EpShare = epPosSum > 0 && epTopCusts[0] ? r2(Math.max(0, epTopCusts[0].epProfit) / epPosSum * 100) : 0;
    var top2EpShare = epPosSum > 0 ? r2(sum(epTopCusts.slice(0, 2).filter(function (u) { return u.epProfit > 0; }), function (u) { return u.epProfit; }) / epPosSum * 100) : 0;

    // Silent VIP Churn Radar (≥ 2 txns all-time & inactive ≥ 10 days)
    var silentVips = uniList.filter(function (u) {
      return u.allEpCnt >= 2 && u.daysSinceEp != null && u.daysSinceEp >= 10;
    }).sort(function (a, b) { return b.allEpProf - a.allEpProf; }).slice(0, 10);

    // Open Transfers Option 3 & 4
    var openOpt3 = allPt.filter(function (x) { return x && x.transfer && !x.credit && !x.trDone && (effCo === '__all' || coOf(x) === effCo); });
    var openOpt4 = allPt.filter(function (x) { return x && x.pend && x.pendCashOut && (effCo === '__all' || coOf(x) === effCo); });

    // Wallet Health & Limits
    var walHealth = allProviders().map(function (v) {
      var lim = {};
      if (S.wlim) { if (S.wlim[v]) lim = S.wlim[v]; else Object.keys(S.wlim).forEach(function (lk) { if (nProv(lk) === v) lim = S.wlim[lk] || lim; }); }
      var dLim = n(lim.d), mLim = n(lim.m);
      var usedD = sum(allPt.filter(function (x) { return x && nProv(x.prov) === v && n(x.date) >= s0; }), function (x) { return n(x.amt); });
      var ms = new Date(now); ms.setDate(1); ms.setHours(0, 0, 0, 0);
      var usedM = sum(allPt.filter(function (x) { return x && nProv(x.prov) === v && n(x.date) >= ms.getTime(); }), function (x) { return n(x.amt); });
      return { prov: v, bal: liveWalBal(v), usedD: usedD, dLim: dLim, pctD: dLim > 0 ? r2(usedD / dLim * 100) : 0, usedM: usedM, mLim: mLim, pctM: mLim > 0 ? r2(usedM / mLim * 100) : 0 };
    });

    // Cash, Inventory, Unified AR/AP (Shop + E-Pay + Options 3/4!)
    var cashDrawer = liveCashBal(), walTotal = liveWalTotal(), totalCash = r2(cashDrawer + walTotal);
    var coProds = products.filter(function (p) { return p && (effCo === '__all' || coOf(p) === effCo); });
    var invCost = r2(sum(coProds, function (p) { return Math.max(0, n(p.stock)) * n(p.cost); }));
    var lowStock = coProds.filter(function (p) { return n(p.stock) <= n(p.min || 0); });
    var outStock = coProds.filter(function (p) { return n(p.stock) <= 0; });

    var custDebts = {};
    customers.filter(function (c) { return c && (effCo === '__all' || coOf(c) === effCo); }).forEach(function (c) { custDebts[c.id] = { name: c.name || 'عميل', phone: c.phone || '', bal: 0, kind: 'دين محل', dir: 'in' }; });
    allDbt.forEach(function (d) { if (d && custDebts[d.cid]) custDebts[d.cid].bal += n(d.amt); });
    allSales.forEach(function (s) { if (s && s.credit && custDebts[s.cid]) custDebts[s.cid].bal += n(s.qty) * n(s.price) - n(s.disc); });
    allPay.forEach(function (p) { if (p && custDebts[p.cid]) custDebts[p.cid].bal -= n(p.amt); });
    var shopDebtRows = Object.keys(custDebts).map(function (k) { return custDebts[k]; }).filter(function (c) { return c.bal > 0.5; });
    var shopArTotal = r2(sum(shopDebtRows, function (c) { return c.bal; }));

    var epDue = 0, epPayable = 0, epPend = 0, epDebtRows = [];
    epList.filter(function (e) { return e && (effCo === '__all' || coOf(e) === effCo); }).forEach(function (e) {
      var inf = epInfoSafe(e.id), nv = n(inf.net);
      epPend += n(inf.pending) + n(inf.pendIn) + n(inf.pendOut);
      if (nv > 0.5) { epDue += nv; epDebtRows.push({ name: e.name || 'عميل دفع', phone: e.phone || '', bal: r2(nv), kind: 'مدين دفع (لنا)', dir: 'in', pid: e.id }); }
      else if (nv < -0.5) { epPayable += Math.abs(nv); epDebtRows.push({ name: e.name || 'عميل دفع', phone: e.phone || '', bal: r2(Math.abs(nv)), kind: 'رصيد عميل (علينا)', dir: 'out', pid: e.id }); }
    });
    var uniDebts = shopDebtRows.concat(epDebtRows).sort(function (a, b) { return b.bal - a.bal; });
    var totalAr = r2(shopArTotal + epDue);
    var apSup = r2(sum(allSl.filter(function (x) { return x && (effCo === '__all' || coOf(x) === effCo); }), function (x) { return n(x.dir) === -1 ? -n(x.amt) : n(x.amt); }));
    var totalAp = r2(Math.max(0, apSup) + epPayable);

    // ROCE (Shop Inventory vs E-Pay Wallets)
    var absWal = Math.max(0, Math.abs(walTotal));
    var scaleAnn = R.days > 0 ? (365 / R.days) : 12;
    var roce = {
      shopCap: invCost, shopProfit: cur.shopGross, shopRoce: invCost > 0 ? r2(cur.shopGross * scaleAnn / invCost * 100) : 0,
      epCap: absWal, epProfit: cur.epProfit, epRoce: absWal > 0 ? r2(cur.epProfit * scaleAnn / absWal * 100) : 0
    };

    // Smart Alerts & Weekly Action Plan
    var alerts = [], actions = [];
    if (outStock.length) { alerts.push({ tone: 'bad', icon: '📦', title: outStock.length + ' صنف نفد من المخزن', sub: outStock.slice(0, 3).map(function (p) { return p.name; }).join('، ') }); actions.push('🛒 اطلب نواقص فورية لـ ' + outStock.length + ' صنف نفد.'); }
    if (silentVips.length) { alerts.push({ tone: 'warn', icon: '🔕', title: silentVips.length + ' عميل دفع VIP متوقف (+10 يوم)', sub: 'تواصل معهم واتساب قبل خسارتهم.' }); actions.push('📲 تابع ' + silentVips.length + ' عميل دفع متوقف لاستعادتهم.'); }
    if (openOpt3.length || openOpt4.length) { alerts.push({ tone: 'warn', icon: '🔁', title: 'تحويلات غير مسوّاة: ' + (openOpt3.length + openOpt4.length), sub: 'علينا ' + openOpt3.length + ' (تحويل بدون كاش) · لنا ' + openOpt4.length + ' (كاش بدون تحويل)' }); actions.push('✅ أقفل ' + (openOpt3.length + openOpt4.length) + ' تحويل معلّق بين الدرج والمحافظ.'); }
    if (top1EpShare > 40) { alerts.push({ tone: 'bad', icon: '🎯', title: 'تركّز عمولات الدفع: ' + pct(top1EpShare) + ' بيد عميل واحد', sub: 'وسّع قاعدة عملاء الدفع لتقليل المخاطر.' }); }
    if (cur.netProfit < 0) { alerts.push({ tone: 'bad', icon: '📉', title: 'صافي الربح سالب (' + money(cur.netProfit) + ')', sub: 'راجع المصروفات والتسعير.' }); actions.push('📉 راجع بنود المصروفات وهامش التسعير.'); }
    if (cur.shortage < 0) { alerts.push({ tone: 'bad', icon: '⚖️', title: 'عجز تسوية محافظ: ' + money(cur.shortage), sub: 'راجع تسويات المحافظ فوراً.' }); }
    if (totalAr > cur.totalRev && totalAr > 0) { actions.push('💰 ركّز على تحصيل المستحقات (' + money(totalAr) + ') لتحسين السيولة.'); }
    anomalies.slice(0, 2).forEach(function (an) { alerts.push(an); });
    if (!alerts.length) alerts.push({ tone: 'ok', icon: '✅', title: 'كل مؤشرات الشركة ممتازة ومتوازنة', sub: 'لا توجد إنذارات عاجلة في النطاق المحدد.' });
    if (!actions.length) actions.push('✅ حافظ على نفس الأداء وراجع الأهداف الشهرية.');

    // Compare Mode Data
    var cmpA, cmpB, cmpTitleA, cmpTitleB;
    if (STATE.cmpMode === 'company' && cos.length >= 1) {
      var idA = STATE.cmpCoA || cos[0].id;
      var idB = STATE.cmpCoB || (cos[1] ? cos[1].id : cos[0].id);
      cmpA = aggPeriod(R.a, R.b, idA); cmpB = aggPeriod(R.a, R.b, idB);
      cmpTitleA = companyName(idA); cmpTitleB = companyName(idB);
    } else {
      cmpA = cur; cmpB = prev || { totalRev: 0, netProfit: 0, shopRev: 0, epProfit: 0, expAmt: 0, totalOps: 0, margin: 0 };
      cmpTitleA = R.label + ' (الحالية)'; cmpTitleB = 'الفترة السابقة';
    }

    // Executive Story
    var revDelta = (prev && prev.totalRev > 0) ? ((cur.totalRev - prev.totalRev) / prev.totalRev * 100) : null;
    var profDelta = (prev && Math.abs(prev.netProfit) > 0.01) ? ((cur.netProfit - prev.netProfit) / Math.abs(prev.netProfit) * 100) : null;
    var story = 'خلال ' + R.label + '، الإيرادات ' + money(cur.totalRev) + (revDelta != null ? ' (' + (revDelta >= 0 ? '▲' : '▼') + pct(Math.abs(revDelta)) + ')' : '') +
      ' وصافي الربح ' + money(cur.netProfit) + ' (هامش ' + pct(cur.margin) + '). ' +
      'السيولة الحية ' + money(totalCash) + '، ومستحقاتنا ' + money(totalAr) + ' (محل ' + money(shopArTotal) + ' + دفع ' + money(epDue) + '). ' +
      (silentVips.length ? 'تنبيه: ' + silentVips.length + ' عميل دفع متوقف (+10 يوم). ' : '') +
      'التعادل اليومي: ' + pct(breakEven.pct) + '.';

    return {
      R: R, cos: cos, brOpts: brOpts, cashierOpts: cashierOpts, effCo: effCo,
      cur: cur, prev: prev, wiNet: wiNet, wiDiff: wiDiff, breakEven: breakEven, forecast: forecast,
      anomalies: anomalies, series: series, compRows: compRows, catRows: catRows, topProds: topProds,
      provRows: provRows, epTypeRows: epTypeRows, cashierRows: cashierRows,
      uniList: uniList, segCounts: segCounts, epTopCusts: epTopCusts,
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

  /* ---------- UI Helpers ---------- */
  function sparkSvg(vals, color) {
    var arr = (vals || []).slice(-14); if (arr.length < 2) return '';
    var W = 68, H = 22, pad = 2, min = Math.min.apply(null, arr), max = Math.max.apply(null, arr);
    if (max === min) max = min + 1;
    var pts = arr.map(function (v, i) { return (pad + (i / (arr.length - 1)) * (W - pad * 2)).toFixed(1) + ',' + (H - pad - ((v - min) / (max - min)) * (H - pad * 2)).toFixed(1); });
    return '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" style="display:block;flex-shrink:0"><polyline fill="none" stroke="' + color + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" points="' + pts.join(' ') + '"/></svg>';
  }
  function kpiCard(title, val, sub, delta, color, sparkVals) {
    var dHtml = delta == null ? '' : '<span style="font-size:10.5px;font-weight:700;white-space:nowrap;color:' + (delta >= 0 ? '#10b981' : '#ef4444') + '">' + (delta >= 0 ? '▲' : '▼') + pct(Math.abs(delta)) + '</span>';
    return '<div class="bi-kpi" style="border-top:3px solid ' + color + '">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px"><small class="bi-mut" style="font-size:11px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc2(title) + '</small>' + dHtml + '</div>' +
      '<div style="display:flex;justify-content:space-between;align-items:end;gap:6px;margin-top:6px"><b style="font-size:18px;line-height:1.15;color:var(--bi-tx);white-space:nowrap">' + val + '</b>' + (sparkVals ? sparkSvg(sparkVals, color) : '') + '</div>' +
      (sub ? '<div class="bi-mut" style="font-size:10.5px;margin-top:5px">' + sub + '</div>' : '') + '</div>';
  }
  function deltaVal(c, p) { return (p == null || Math.abs(p) < 0.01) ? null : ((c - p) / Math.abs(p) * 100); }
  function hasAnyXf() { var x = STATE.xf; return !!(x.co || x.cat || x.prov || x.cashier || x.bucket || x.epType || x.epCust); }

  /* ---------- Page Renderers ---------- */
  function renderExecPage(A, P) {
    var wiActive = STATE.wi.pricePct !== 0 || STATE.wi.expPct !== 0 || STATE.wi.feePct !== 0;
    var beCol = A.breakEven.pct >= 100 ? P.ok : A.breakEven.pct >= 50 ? P.pri : P.warn;
    var h = '';

    // Story + Break-Even + Forecast Strip
    h += '<div class="bi-grid-2">' +
      '<div class="bi-card" style="border-right:4px solid var(--bi-acc);background:linear-gradient(90deg,var(--bi-card),var(--bi-soft))">' +
      '<b style="font-size:12.5px">📝 ملخص المدير الآلي</b>' +
      '<div style="font-size:12.5px;margin-top:4px;line-height:1.65">' + esc2(A.story) + '</div></div>' +
      '<div class="bi-card" style="border-right:4px solid ' + beCol + '">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px"><b style="font-size:12.5px">🎯 نقطة التعادل اليومية</b>' +
      '<b style="color:' + beCol + '">' + pct(A.breakEven.pct) + '</b></div>' +
      '<div class="bi-bar-bg" style="margin:7px 0"><div style="width:' + Math.min(100, Math.max(2, A.breakEven.pct)).toFixed(1) + '%;height:100%;background:' + beCol + ';border-radius:999px"></div></div>' +
      '<div class="bi-mut" style="font-size:11px">إجمالي ربح اليوم: <b>' + money(A.breakEven.todayGross) + '</b> · مصروف يومي تقديري: <b>' + money(A.breakEven.dailyBurn) + '</b>' +
      (A.breakEven.remaining > 0 ? ' · متبقي: ' + money(A.breakEven.remaining) : ' · ✅ تم التغطية!') + '</div>' +
      '<div class="bi-mut" style="font-size:11px;margin-top:4px">🔮 توقع نهاية الشهر: إيراد <b>' + money(A.forecast.projRev) + '</b> · صافي <b>' + money(A.forecast.projNet) + '</b> (متبقي ' + A.forecast.daysLeft + ' يوم)</div>' +
      '</div></div>';

    // 6 KPI Cards
    var revSpk = A.series.map(function (s) { return s.rev; }), netSpk = A.series.map(function (s) { return s.net; });
    h += '<div class="bi-grid-kpi">' +
      kpiCard('إجمالي الإيرادات', money(A.cur.totalRev), 'محل ' + money(A.cur.shopRev) + ' + عمولات ' + money(A.cur.epFee), A.revDelta, P.pri, revSpk) +
      kpiCard('صافي الربح الموحّد', money(A.cur.netProfit), 'هامش ' + pct(A.cur.margin) + ' · مصروف ' + money(A.cur.expAmt), A.profDelta, A.cur.netProfit >= 0 ? P.ok : P.bad, netSpk) +
      kpiCard('السيولة المتاحة الآن', money(A.totalCash), 'درج ' + money(A.cashDrawer) + ' · محافظ ' + money(A.walTotal), null, '#0284c7') +
      kpiCard('مستحقات لنا (محل+دفع)', money(A.totalAr), 'علينا ' + money(A.totalAp) + (A.epPend ? ' · معلّق ' + money(A.epPend) : ''), null, A.totalAr > A.totalCash ? P.warn : '#8b5cf6') +
      kpiCard('قيمة المخزون (تكلفة)', money(A.invCost), 'نفد ' + ar(A.outStockCount) + ' · ناقص ' + ar(A.lowStockCount), null, A.outStockCount ? P.bad : '#059669') +
      kpiCard('الفواتير والعمليات', ar(A.cur.totalOps), 'متوسط الفاتورة ' + money(A.cur.aov) + ' · دفع ' + ar(A.cur.ptCount), null, '#d97706') +
      '</div>';

    // What-If + Goals
    h += '<div class="bi-grid-2">' +
      '<div class="bi-card"><div style="display:flex;justify-content:space-between;align-items:center"><b>🎛️ محاكي «ماذا لو؟» (What-If)</b>' +
      (wiActive ? '<button class="bi-btn" id="biWiReset" style="padding:2px 8px;font-size:11px">تصفير</button>' : '') + '</div>' +
      '<div style="display:grid;gap:7px;margin-top:8px;font-size:11.5px">' +
      '<label style="display:flex;justify-content:space-between;gap:8px;align-items:center"><span>أسعار البيع: <b id="biWiPv">' + (STATE.wi.pricePct > 0 ? '+' : '') + STATE.wi.pricePct + '%</b></span><input id="biWiP" type="range" min="-20" max="30" step="1" value="' + STATE.wi.pricePct + '" style="flex:1;max-width:155px;accent-color:' + P.pri + '"></label>' +
      '<label style="display:flex;justify-content:space-between;gap:8px;align-items:center"><span>المصروفات: <b id="biWiEv">' + (STATE.wi.expPct > 0 ? '+' : '') + STATE.wi.expPct + '%</b></span><input id="biWiE" type="range" min="-40" max="30" step="1" value="' + STATE.wi.expPct + '" style="flex:1;max-width:155px;accent-color:' + P.pri + '"></label>' +
      '<label style="display:flex;justify-content:space-between;gap:8px;align-items:center"><span>عمولات الدفع: <b id="biWiFv">' + (STATE.wi.feePct > 0 ? '+' : '') + STATE.wi.feePct + '%</b></span><input id="biWiF" type="range" min="-30" max="50" step="1" value="' + STATE.wi.feePct + '" style="flex:1;max-width:155px;accent-color:' + P.pri + '"></label></div>' +
      '<div style="margin-top:9px;padding:7px 10px;border-radius:10px;background:var(--bi-soft);display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px">' +
      '<span style="font-size:11.5px">صافي الربح المتوقع:</span><div><b id="biWiOut" style="font-size:16px;color:' + (A.wiNet >= 0 ? P.ok : P.bad) + '">' + money(A.wiNet) + '</b> <small id="biWiDiff" style="font-weight:700;color:' + (A.wiDiff >= 0 ? P.ok : P.bad) + '">(' + (A.wiDiff >= 0 ? '+' : '') + money(A.wiDiff) + ')</small></div></div></div>' +
      '<div class="bi-card"><div style="display:flex;justify-content:space-between;align-items:center"><b>🎯 الأهداف الشهرية (Target vs Actual)</b>' +
      '<button class="bi-btn" id="biGoalsToggle" style="padding:2px 8px;font-size:11px">' + (STATE.showGoalsEdit ? 'إغلاق' : '✏️ تعديل') + '</button></div><div style="margin-top:8px">' +
      A.compRows.map(function (c) {
        var gp = c.goal > 0 ? Math.min(100, c.goalPct) : 0, gc = c.goalPct >= 100 ? P.ok : c.goalPct >= 65 ? P.pri : P.warn;
        return '<div style="margin:7px 0"><div style="display:flex;justify-content:space-between;font-size:12px"><span><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:' + c.color + ';margin-left:5px"></span><b>' + esc2(c.name) + '</b></span><span style="font-weight:700;color:' + (c.goal > 0 ? gc : P.mut) + '">' + (c.goal > 0 ? (pct(c.goalPct) + ' (' + moneyShort(c.rev) + '/' + moneyShort(c.goal) + ')') : 'بدون هدف') + '</span></div>' +
          '<div class="bi-bar-bg" style="margin-top:4px"><div style="width:' + gp.toFixed(1) + '%;height:100%;background:' + (c.goal > 0 ? gc : P.bd) + ';border-radius:999px"></div></div>' +
          (STATE.showGoalsEdit ? '<div style="margin-top:4px;display:flex;gap:6px;align-items:center"><small class="bi-mut">الهدف:</small><input class="bi-inp" type="number" min="0" data-bigoal="' + esc2(c.id) + '" value="' + c.goal + '"></div>' : '') + '</div>';
      }).join('') + (STATE.showGoalsEdit ? '<button class="bi-btn on" id="biGoalsSave" style="margin-top:6px">حفظ الأهداف</button>' : '') + '</div></div></div>';

    // Main Charts
    h += '<div class="bi-grid-2">' +
      '<div class="bi-card"><b>📊 اتجاه الإيرادات والربح <small class="bi-mut" style="font-weight:400">(اضغط للفلترة)</small></b><div class="bi-ch"><canvas id="biTrendCh"></canvas></div></div>' +
      '<div class="bi-card"><b>🧱 جسر صافي الربح (Profit Waterfall)</b><div class="bi-ch"><canvas id="biWaterfallCh"></canvas></div></div></div>';

    // Companies Comparison
    h += '<div class="bi-card" style="margin-bottom:10px"><b>🏢 مقارنة الشركات جنباً إلى جنب <small class="bi-mut" style="font-weight:400">(اضغط على الشركة للفلترة)</small></b>' +
      '<div class="bi-grid-2" style="margin-bottom:0;margin-top:6px"><div class="bi-ch" style="height:215px"><canvas id="biCompCh"></canvas></div>' +
      '<div class="bi-tw"><table><thead><tr><th>الشركة</th><th>الإيرادات</th><th>الصافي</th><th>هامش%</th><th>الحصة%</th></tr></thead><tbody>' +
      A.compRows.map(function (c) {
        return '<tr data-bicorow="' + esc2(c.id) + '" style="cursor:pointer;' + (STATE.xf.co === c.id ? 'background:var(--bi-soft);font-weight:700' : '') + '">' +
          '<td><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:' + c.color + ';margin-left:5px"></span><b>' + esc2(c.name) + '</b></td>' +
          '<td>' + money(c.rev) + '</td><td style="color:' + (c.net >= 0 ? P.ok : P.bad) + '"><b>' + money(c.net) + '</b></td><td>' + pct(c.margin) + '</td><td>' + pct(c.share) + '</td></tr>';
      }).join('') + '</tbody></table></div></div></div>';

    // Channels 2x2
    h += '<div class="bi-grid-2">' +
      '<div class="bi-card"><b>📦 أعلى الفئات ربحاً <small class="bi-mut" style="font-weight:400">(اضغط للفلترة)</small></b><div class="bi-ch"><canvas id="biCatCh"></canvas></div></div>' +
      '<div class="bi-card"><div style="display:flex;justify-content:space-between;align-items:center"><b>💳 أداء مزودي الدفع <small class="bi-mut" style="font-weight:400">(اضغط للفلترة)</small></b>' +
      '<button class="bi-btn" id="biProvMode" style="padding:2px 8px;font-size:11px">' + (STATE.provMode === 'bar' ? '◔ دائري' : '▐ أعمدة') + '</button></div><div class="bi-ch"><canvas id="biProvCh"></canvas></div></div></div>';

    h += '<div class="bi-grid-2">' +
      '<div class="bi-card"><b>👤 أداء الكاشير والفريق <small class="bi-mut" style="font-weight:400">(اضغط للفلترة)</small></b><div class="bi-ch"><canvas id="biCashierCh"></canvas></div></div>' +
      '<div class="bi-card"><b>🚨 رادار التنبيهات وكاشف الشذوذ</b><div style="margin-top:8px;display:grid;gap:6px">' +
      A.alerts.slice(0, 6).map(function (al) {
        var col = al.tone === 'bad' ? P.bad : al.tone === 'warn' ? P.warn : P.ok;
        return '<div style="padding:7px 10px;border-radius:10px;border-right:4px solid ' + col + ';background:' + hexToRgba(col, 0.10) + '">' +
          '<b style="font-size:12px">' + al.icon + ' ' + esc2(al.title) + '</b><div class="bi-mut" style="font-size:11px">' + esc2(al.sub) + '</div></div>';
      }).join('') + '</div></div></div>';

    // Top Products Card
    h += '<div class="bi-card"><b>🏆 أعلى الأصناف ربحاً في الفترة</b><div class="bi-tw"><table><thead><tr><th>الصنف</th><th>الكمية</th><th>الإيرادات</th><th>صافي الربح</th></tr></thead><tbody>' +
      (A.topProds.length ? A.topProds.map(function (p) {
        return '<tr><td><b>' + esc2(p.name) + '</b></td><td>' + ar(p.qty) + '</td><td>' + money(p.rev) + '</td><td style="color:' + (p.profit >= 0 ? P.ok : P.bad) + '"><b>' + (STATE.maskCost ? 'مخفي' : money(p.profit)) + '</b></td></tr>';
      }).join('') : '<tr><td colspan="4" class="bi-mut">لا توجد مبيعات في الفترة.</td></tr>') + '</tbody></table></div></div>';
    return h;
  }

  function renderEpay360Page(A, P) {
    var epList = A.uniList.filter(function (u) {
      if (STATE.epSegF === 'all') return u.epCnt > 0 || u.shopCnt > 0 || u.pid;
      return u.segment === STATE.epSegF;
    }).sort(function (a, b) { return b.totalLtv - a.totalLtv; }).slice(0, 25);

    var h = '<div class="bi-grid-kpi">' +
      kpiCard('صافي ربح الدفع', money(A.cur.epProfit), ar(A.cur.ptCount) + ' عملية · حركة ' + moneyShort(A.cur.epAmt), null, P.ok) +
      kpiCard('عملاء ذهب (محل+دفع)', ar(A.segCounts.gold), 'دفع فقط ' + ar(A.segCounts.epOnly) + ' · محل فقط ' + ar(A.segCounts.shopOnly), null, '#f59e0b') +
      kpiCard('عملاء VIP متوقفون', ar(A.silentVips.length), 'آخر تعامل منذ +10 يوم', null, A.silentVips.length ? P.bad : P.ok) +
      kpiCard('تركّز أكبر عميلين', pct(A.top2EpShare), 'أكبر عميل: ' + pct(A.top1EpShare), null, A.top1EpShare > 40 ? P.bad : P.pri) +
      kpiCard('مدينو الدفع (لنا)', money(A.epDue), 'علينا ' + money(A.epPayable), null, A.epDue > 0 ? P.warn : P.ok) +
      kpiCard('تحويلات معلّقة (3 و 4)', ar(A.openOpt3.length + A.openOpt4.length), 'علينا ' + A.openOpt3.length + ' · لنا ' + A.openOpt4.length, null, (A.openOpt3.length + A.openOpt4.length) ? P.bad : P.ok) +
      '</div>';

    // Top E-Pay Customers + Service Type + ROCE
    h += '<div class="bi-grid-2">' +
      '<div class="bi-card"><b>👑 أعلى عملاء الدفع ربحاً <small class="bi-mut" style="font-weight:400">(اضغط للفلترة)</small></b><div class="bi-ch"><canvas id="biEpTopCh"></canvas></div></div>' +
      '<div class="bi-card"><b>🧩 الربح حسب نوع الخدمة <small class="bi-mut" style="font-weight:400">(اضغط للفلترة)</small></b><div class="bi-ch"><canvas id="biEpTypeCh"></canvas></div></div></div>';

    h += '<div class="bi-grid-2">' +
      '<div class="bi-card"><b>⚖️ العائد على رأس المال (ROCE): المحل vs الدفع</b><div class="bi-ch" style="height:210px"><canvas id="biRoceCh"></canvas></div>' +
      '<div class="bi-mut" style="font-size:11px;margin-top:6px">المحل: مخزون <b>' + money(A.roce.shopCap) + '</b> (ROCE ' + pct(A.roce.shopRoce) + ') · الدفع: محافظ <b>' + money(A.roce.epCap) + '</b> (ROCE ' + pct(A.roce.epRoce) + ')</div></div>' +
      '<div class="bi-card"><b>👛 صحة وحدود المحافظ اليومية والشهرية</b><div style="margin-top:8px">' +
      (A.walHealth.length ? A.walHealth.map(function (w) {
        var col = w.pctD >= 85 ? P.bad : w.pctD >= 60 ? P.warn : P.ok;
        return '<div style="margin:8px 0"><div style="display:flex;justify-content:space-between;font-size:12px"><b>' + esc2(w.prov) + '</b><span style="color:' + (w.bal < 0 ? P.bad : P.tx) + '"><b>' + money(w.bal) + '</b>' + (w.dLim > 0 ? ' · اليوم ' + pct(w.pctD) : '') + '</span></div>' +
          '<div class="bi-bar-bg" style="margin-top:3px"><div style="width:' + Math.min(100, Math.max(2, w.pctD)).toFixed(1) + '%;height:100%;background:' + col + ';border-radius:999px"></div></div></div>';
      }).join('') : '<div class="bi-mut">لا توجد محافظ مسجلة.</div>') + '</div></div></div>';

    // Silent VIP Churn Radar
    h += '<div class="bi-card" style="margin-bottom:10px;border-right:4px solid ' + (A.silentVips.length ? P.bad : P.ok) + '">' +
      '<b>🔕 رادار العملاء الصامتين (Silent VIPs — عملاء دفع متوقفين +10 يوم)</b>' +
      '<div class="bi-tw"><table><thead><tr><th>العميل</th><th>الهاتف</th><th>إجمالي العمليات</th><th>إجمالي الربح</th><th>منذ آخر عملية</th><th>متابعة</th></tr></thead><tbody>' +
      (A.silentVips.length ? A.silentVips.map(function (u, i) {
        var wa = waHref(u.phone, 'أهلاً ' + u.name + ' 👋 مفتقدينك في ' + (S.shop || 'المحل') + '! متاح عندنا تنفيذ فوري لكل خدمات الدفع والتحويل.');
        return '<tr><td><b>' + esc2(dispName(u.name, i)) + '</b></td><td>' + esc2(dispPhone(u.phone)) + '</td><td>' + ar(u.allEpCnt) + '</td><td style="color:' + P.ok + '"><b>' + money(u.allEpProf) + '</b></td><td style="color:' + P.bad + '"><b>' + ar(u.daysSinceEp) + ' يوم</b></td><td>' + (u.phone && !STATE.maskPhones ? '<a class="bi-btn" href="' + wa + '" target="_blank" rel="noopener" style="text-decoration:none;padding:2px 8px">📲</a>' : '—') + '</td></tr>';
      }).join('') : '<tr><td colspan="6" class="bi-mut">🎉 ممتاز — لا يوجد عملاء VIP متوقفون حالياً.</td></tr>') + '</tbody></table></div></div>';

    // Open Transfers Option 3 & 4
    if (A.openOpt3.length || A.openOpt4.length) {
      h += '<div class="bi-grid-2">' +
        '<div class="bi-card" style="border-right:4px solid ' + P.warn + '"><b>3️⃣ تحويلات حوّلها العميل ولم يستلم الكاش (علينا: ' + A.openOpt3.length + ')</b><div class="bi-tw"><table><thead><tr><th>التاريخ</th><th>المزود</th><th>المبلغ</th></tr></thead><tbody>' +
        (A.openOpt3.length ? A.openOpt3.slice(0, 8).map(function (x) { return '<tr><td>' + dtStr(x.date) + '</td><td>' + esc2(nProv(x.prov)) + '</td><td><b>' + money(x.amt) + '</b></td></tr>'; }).join('') : '<tr><td colspan="3" class="bi-mut">لا يوجد</td></tr>') + '</tbody></table></div></div>' +
        '<div class="bi-card" style="border-right:4px solid ' + P.bad + '"><b>4️⃣ دفعت للعميل كاش ولم يحوّل بعد (لنا: ' + A.openOpt4.length + ')</b><div class="bi-tw"><table><thead><tr><th>التاريخ</th><th>المزود</th><th>المبلغ</th></tr></thead><tbody>' +
        (A.openOpt4.length ? A.openOpt4.slice(0, 8).map(function (x) { return '<tr><td>' + dtStr(x.date) + '</td><td>' + esc2(nProv(x.prov)) + '</td><td><b>' + money(x.amt) + '</b></td></tr>'; }).join('') : '<tr><td colspan="3" class="bi-mut">لا يوجد</td></tr>') + '</tbody></table></div></div></div>';
    }

    // Unified Customer 360° Table
    h += '<div class="bi-card"><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px">' +
      '<b>🧬 جدول Customer 360° (ربط المحل + الدفع بالموبايل)</b>' +
      '<div style="display:flex;gap:5px;flex-wrap:wrap">' +
      [['all', 'الكل'], ['gold', '🌟 ذهب (' + A.segCounts.gold + ')'], ['epOnly', '💳 دفع فقط (' + A.segCounts.epOnly + ')'], ['shopOnly', '🛍️ محل فقط (' + A.segCounts.shopOnly + ')']].map(function (s) {
        return '<button class="bi-btn ' + (STATE.epSegF === s[0] ? 'on' : '') + '" data-biepseg="' + s[0] + '">' + s[1] + '</button>';
      }).join('') + '</div></div><div class="bi-tw"><table><thead><tr><th>العميل</th><th>التصنيف</th><th>ربح المحل</th><th>ربح الدفع</th><th>إجمالي LTV</th><th>حركة الدفع</th><th>لنا/علينا</th><th>عرض</th></tr></thead><tbody>' +
      (epList.length ? epList.map(function (u, i) {
        var segLbl = u.segment === 'gold' ? '🌟 ذهب' : (u.segment === 'epOnly' ? '💳 دفع فقط' : '🛍️ محل فقط');
        var msg = u.segment === 'epOnly' ? ('أهلاً ' + u.name + '، ليك خصم خاص على منتجات المحل في زيارتك الجاية 🎁') : ('أهلاً ' + u.name + '، متاح تنفيذ فوري لتحويلات ودفع فواتير في المحل.');
        var wa = waHref(u.phone, msg);
        var nmHtml = u.pid ? '<button type="button" data-biepdet="' + esc2(u.pid) + '" style="background:none;border:0;padding:0;color:var(--bi-acc);font-weight:700;cursor:pointer;font-family:inherit">' + esc2(dispName(u.name, i)) + ' ↗</button>' : '<b>' + esc2(dispName(u.name, i)) + '</b>';
        return '<tr><td>' + nmHtml + '</td><td>' + segLbl + '</td><td>' + (STATE.maskCost ? 'مخفي' : money(u.shopProfit)) + '</td><td style="color:' + P.ok + '">' + money(u.epProfit) + '</td><td><b>' + (STATE.maskCost ? 'مخفي' : money(u.totalLtv)) + '</b></td><td>' + money(u.epVol) + '</td><td>' + (u.bal > 0 ? '<span style="color:' + P.bad + '">لنا ' + money(u.bal) + '</span>' : (u.payable > 0 ? '<span style="color:' + P.warn + '">علينا ' + money(u.payable) + '</span>' : '—')) + '</td><td>' + (u.phone && !STATE.maskPhones ? '<a class="bi-btn" href="' + wa + '" target="_blank" rel="noopener" style="text-decoration:none;padding:2px 7px">📲</a>' : '—') + '</td></tr>';
      }).join('') : '<tr><td colspan="8" class="bi-mut">لا توجد بيانات عملاء مطابقة.</td></tr>') + '</tbody></table></div></div>';
    return h;
  }

  function renderComparePage(A, P) {
    var ca = A.cmp.a, cb = A.cmp.b;
    function cmpRow(lbl, va, vb, isPct) {
      var diff = va - vb, dp = !isPct && Math.abs(vb) > 0.01 ? ((va - vb) / Math.abs(vb) * 100) : null;
      var col = diff >= 0 ? P.ok : P.bad;
      return '<tr><td><b>' + lbl + '</b></td><td><b>' + (isPct ? pct(va) : money(va)) + '</b></td><td>' + (isPct ? pct(vb) : money(vb)) + '</td><td style="color:' + col + '"><b>' + (diff >= 0 ? '+' : '') + (isPct ? pct(diff) : money(diff)) + (dp != null ? ' (' + (dp >= 0 ? '▲' : '▼') + pct(Math.abs(dp)) + ')' : '') + '</b></td></tr>';
    }
    var h = '<div class="bi-card" style="margin-bottom:10px">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">' +
      '<b>⚖️ وضع المقارنة (Period vs Period / Company vs Company)</b>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">' +
      '<button class="bi-btn ' + (STATE.cmpMode === 'period' ? 'on' : '') + '" data-bicmpm="period">فترة vs سابقة</button>' +
      '<button class="bi-btn ' + (STATE.cmpMode === 'company' ? 'on' : '') + '" data-bicmpm="company">شركة vs شركة</button>' +
      (STATE.cmpMode === 'company' ? '<select id="biCmpA" class="bi-sel">' + A.cos.map(function (c) { return '<option value="' + esc2(c.id) + '" ' + ((STATE.cmpCoA || A.cos[0].id) === c.id ? 'selected' : '') + '>' + esc2(c.name) + '</option>'; }).join('') + '</select>' +
        '<span>vs</span><select id="biCmpB" class="bi-sel">' + A.cos.map(function (c, i) { var def = A.cos[1] ? A.cos[1].id : A.cos[0].id; return '<option value="' + esc2(c.id) + '" ' + ((STATE.cmpCoB || def) === c.id ? 'selected' : '') + '>' + esc2(c.name) + '</option>'; }).join('') + '</select>' : '') +
      '</div></div>' +
      '<div class="bi-grid-2" style="margin-bottom:0;margin-top:8px"><div class="bi-ch" style="height:230px"><canvas id="biCmpModeCh"></canvas></div>' +
      '<div class="bi-tw"><table><thead><tr><th>المؤشر</th><th>' + esc2(A.cmp.titleA) + '</th><th>' + esc2(A.cmp.titleB) + '</th><th>الفرق</th></tr></thead><tbody>' +
      cmpRow('إجمالي الإيرادات', ca.totalRev, cb.totalRev) +
      cmpRow('مبيعات المحل', ca.shopRev, cb.shopRev) +
      cmpRow('ربح الدفع الإلكتروني', ca.epProfit, cb.epProfit) +
      cmpRow('المصروفات', ca.expAmt, cb.expAmt) +
      cmpRow('صافي الربح الموحّد', ca.netProfit, cb.netProfit) +
      cmpRow('هامش الربح %', ca.margin, cb.margin, true) +
      '</tbody></table></div></div></div>';

    // Unified Receivables & Payables Table (Shop + E-Pay + Option 3/4!)
    h += '<div class="bi-card" style="margin-bottom:10px"><b>🧾 جدول المستحقات الموحّد (المحل + مدينو الدفع + أرصدة عملاء علينا)</b>' +
      '<div class="bi-tw"><table><thead><tr><th>الاسم</th><th>الهاتف</th><th>النوع</th><th>المبلغ</th><th>إجراء</th></tr></thead><tbody>' +
      (A.uniDebts.length ? A.uniDebts.slice(0, 20).map(function (d, i) {
        var wa = waHref(d.phone, 'أهلاً ' + d.name + '، تذكير ودّي برصيد ' + money(d.bal) + ' لدى ' + (S.shop || 'المحل') + '.');
        return '<tr><td><b>' + esc2(dispName(d.name, i)) + '</b></td><td>' + esc2(dispPhone(d.phone)) + '</td><td>' + esc2(d.kind) + '</td><td style="color:' + (d.dir === 'out' ? P.warn : P.bad) + '"><b>' + money(d.bal) + '</b></td><td>' + (d.phone && !STATE.maskPhones ? '<a class="bi-btn" href="' + wa + '" target="_blank" rel="noopener" style="text-decoration:none;padding:2px 7px">📲</a>' : '—') + '</td></tr>';
      }).join('') : '<tr><td colspan="5" class="bi-mut">🎉 لا توجد مستحقات مفتوحة.</td></tr>') + '</tbody></table></div></div>';

    // Weekly Action Plan
    h += '<div class="bi-card" style="border-right:4px solid var(--bi-acc)"><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px">' +
      '<b>✅ خطة قرارات الأسبوع المقترحة تلقائياً</b><button class="bi-btn on" id="biSendPlanWa">📲 إرسال الخطة واتساب</button></div>' +
      '<ul style="margin:8px 0 0;padding-inline-start:20px;line-height:1.9;font-size:13px">' +
      A.actions.map(function (ac) { return '<li>' + esc2(ac) + '</li>'; }).join('') + '</ul></div>';
    return h;
  }

  /* ---------- Build Full Shell ---------- */
  function buildHtml() {
    var A = compute(); LAST = A;
    var P = activePalette(), cfg = getCfg();
    var vars = '--bi-acc:' + P.pri + ';--bi-acc2:' + P.pri2 + ';--bi-soft:' + P.soft + ';--bi-bg:' + P.bg + ';--bi-card:' + P.card + ';--bi-card2:' + P.card2 + ';--bi-tx:' + P.tx + ';--bi-mut:' + P.mut + ';--bi-bd:' + P.bd + ';';
    var css = '<style id="biStyle">' +
      '.bi-wrap{background:var(--bi-bg);color:var(--bi-tx);border-radius:16px;padding:12px;border:1px solid var(--bi-bd);max-width:100%;overflow-x:hidden}' +
      '.bi-hero{background:linear-gradient(135deg,' + P.priSolid + ' 0%,' + P.pri2 + ' 100%);color:#fff;border-radius:14px;padding:13px 16px;margin-bottom:10px;box-shadow:0 8px 24px rgba(0,0,0,.14)}' +
      '.bi-card{background:var(--bi-card);border:1px solid var(--bi-bd);border-radius:14px;padding:12px;min-width:0;max-width:100%;box-shadow:0 2px 10px rgba(0,0,0,.04)}' +
      '.bi-kpi{background:var(--bi-card);border:1px solid var(--bi-bd);border-radius:12px;padding:11px 12px;min-width:0;transition:transform .14s,box-shadow .14s}' +
      '.bi-kpi:hover{transform:translateY(-2px);box-shadow:0 6px 18px rgba(0,0,0,.08)}' +
      '.bi-grid-kpi{display:grid;grid-template-columns:repeat(auto-fit,minmax(205px,1fr));gap:10px;margin-bottom:10px}' +
      '.bi-grid-2{display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:10px;margin-bottom:10px}' +
      '.bi-mut{color:var(--bi-mut)}.bi-bar-bg{height:8px;background:var(--bi-bd);border-radius:999px;overflow:hidden}' +
      '.bi-btn{border:1px solid var(--bi-bd);background:var(--bi-card2);color:var(--bi-tx);border-radius:9px;padding:5px 10px;font-size:12px;font-weight:600;cursor:pointer;font-family:inherit;white-space:nowrap}' +
      '.bi-btn:hover{border-color:var(--bi-acc)}.bi-btn.on{background:var(--bi-acc);color:' + (P.dk ? '#06141a' : '#fff') + ';border-color:var(--bi-acc)}' +
      '.bi-btn-w{border:1px solid rgba(255,255,255,.35);background:rgba(255,255,255,.16);color:#fff;border-radius:9px;padding:5px 10px;font-size:12px;font-weight:700;cursor:pointer;font-family:inherit;white-space:nowrap}' +
      '.bi-wrap .bi-sel,.bi-wrap .bi-inp{width:auto!important;max-width:170px;min-width:0;flex:0 1 auto;margin:0;border:1px solid var(--bi-bd);background:var(--bi-card2);color:var(--bi-tx);border-radius:8px;padding:5px 8px;font-size:12px;font-family:inherit}' +
      '.bi-wrap #biMgrNote{width:100%!important;max-width:100%!important}.bi-wrap #biCustomColor{width:26px!important;height:22px!important;flex:0 0 auto;margin:0}.bi-wrap input[type="range"]{width:auto!important;margin:0}' +
      '.bi-chip{display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:999px;background:var(--bi-soft);color:var(--bi-acc);font-size:11px;font-weight:700;cursor:pointer;border:1px solid ' + hexToRgba(P.pri, 0.35) + '}' +
      '.bi-ch{position:relative;height:240px;width:100%;max-width:100%;min-width:0;margin-top:8px}' +
      '.bi-tw{overflow-x:auto;margin-top:8px}.bi-tw table{width:100%;border-collapse:collapse;font-size:12px}' +
      '.bi-tw th{color:var(--bi-mut);font-weight:700;text-align:right;padding:7px 8px;border-bottom:1px solid var(--bi-bd);white-space:nowrap}.bi-tw td{padding:7px 8px;border-bottom:1px solid var(--bi-bd);color:var(--bi-tx);white-space:nowrap}' +
      '.bi-swatch{width:20px;height:20px;border-radius:50%;cursor:pointer;border:2px solid transparent;display:inline-block;flex:0 0 auto}.bi-swatch.on{border-color:#fff;box-shadow:0 0 0 2px var(--bi-tx);transform:scale(1.12)}' +
      '@media (max-width:480px){.bi-wrap{padding:8px}.bi-grid-kpi{grid-template-columns:repeat(2,minmax(0,1fr))}.bi-wrap .bi-sel,.bi-wrap .bi-inp{max-width:145px}.bi-ch{height:215px}}' +
      '</style>';

    var h = css + '<div id="biRoot" class="bi-wrap" style="' + vars + '">';
    h += '<div class="bi-hero"><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">' +
      '<div><div style="font-size:19px;font-weight:900">📈 بوابة المدير التنفيذية — BI</div>' +
      '<div style="font-size:11.5px;opacity:.9;margin-top:2px">' + esc2(S.shop || 'Magd ERP') + ' · ' + esc2(A.R.label) + ' · ' + (A.effCo === '__all' ? ('كل الشركات (' + A.cos.length + ')') : esc2(companyName(A.effCo))) + ' · ' + esc2(nowStr()) + '</div></div>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">' +
      '<button class="bi-btn-w" id="biThemeBtn">' + (P.dk ? '☀️ فاتح' : '🌙 ليلي') + '</button>' +
      '<button class="bi-btn-w" id="biViewsBtn">💾 العروض</button>' +
      '<button class="bi-btn-w" id="biTvBtn">📺 وضع TV</button>' +
      '<button class="bi-btn-w" id="biExportBtn" style="background:#fff;color:' + P.priSolid + '">📤 حفظ وإرسال</button></div></div>' +
      '<div style="display:flex;gap:7px;align-items:center;flex-wrap:wrap;margin-top:9px;padding-top:8px;border-top:1px solid rgba(255,255,255,.2)">' +
      '<span style="font-size:11px;opacity:.9">🎨 اللون:</span>' +
      Object.keys(PALETTES).map(function (k) { return '<span class="bi-swatch ' + (P.key === k ? 'on' : '') + '" data-biacc="' + k + '" title="' + PALETTES[k].label + '" style="background:' + PALETTES[k].pri + '"></span>'; }).join('') +
      '<input id="biCustomColor" type="color" value="' + safeHex(PALETTES[P.key] ? PALETTES[P.key].pri : P.key) + '">' +
      '<span style="font-size:10.5px;opacity:.85;margin-inline-start:auto">Magd ERP v2.7.0 · اضغط على أي عمود للفلترة</span></div></div>';

    // Page Tabs Bar (3 Power BI Pages!)
    h += '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">' +
      [['exec', '🏢 النظرة التنفيذية'], ['epay360', '💳 عملاء الدفع 360°' + (A.silentVips.length ? ' (' + A.silentVips.length + '!)' : '')], ['compare', '⚖️ المقارنة والقرارات']].map(function (pg) {
        return '<button class="bi-btn ' + (STATE.page === pg[0] ? 'on' : '') + '" data-bipage="' + pg[0] + '" style="padding:7px 14px;font-size:12.5px">' + pg[1] + '</button>';
      }).join('') + '</div>';

    // Saved Views Panel
    if (STATE.showViews) {
      h += '<div class="bi-card" style="margin-bottom:10px;border-right:4px solid var(--bi-acc)">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px"><b>💾 العروض المحفوظة</b>' +
        '<div style="display:flex;gap:6px"><input id="biViewName" class="bi-inp" placeholder="اسم العرض"><button class="bi-btn on" id="biSaveView">حفظ</button></div></div>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
        (cfg.views.length ? cfg.views.map(function (v, idx) { return '<span class="bi-chip" data-biloadv="' + idx + '">📌 ' + esc2(v.name) + ' <b data-bidelv="' + idx + '" style="color:var(--bi-tx)">✕</b></span>'; }).join('') : '<span class="bi-mut" style="font-size:11.5px">لا توجد عروض محفوظة بعد.</span>') + '</div></div>';
    }

    // Export Panel with Manager Note & Privacy Mask
    if (STATE.showExport) {
      h += '<div class="bi-card" style="margin-bottom:10px;border:2px solid var(--bi-acc)">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><b style="font-size:14.5px">📤 حفظ وإرسال الداش بورد للمدير</b><button class="bi-btn" id="biExportClose">✕ إغلاق</button></div>' +
        '<div style="margin-bottom:8px"><label style="font-size:11.5px;font-weight:600;display:block;margin-bottom:3px">📝 ملاحظة المدير (تظهر في الـ PNG والـ PDF والـ HTML):</label>' +
        '<input id="biMgrNote" class="bi-inp" type="text" placeholder="مثال: تقرير الأسبوع — يُرجى تعزيز سيولة فودافون كاش قبل الخميس" value="' + esc2(cfg.managerNote || '') + '"></div>' +
        '<div style="display:flex;gap:14px;flex-wrap:wrap;padding:7px 10px;border-radius:10px;background:var(--bi-card2);border:1px solid var(--bi-bd);margin-bottom:9px;font-size:12px">' +
        '<b>🔒 الخصوصية:</b>' +
        '<label style="cursor:pointer"><input type="checkbox" id="biMaskPhones" ' + (STATE.maskPhones ? 'checked' : '') + '> إخفاء الهواتف</label>' +
        '<label style="cursor:pointer"><input type="checkbox" id="biMaskCost" ' + (STATE.maskCost ? 'checked' : '') + '> إخفاء التكاليف</label>' +
        '<label style="cursor:pointer"><input type="checkbox" id="biMaskNames" ' + (STATE.maskNames ? 'checked' : '') + '> إخفاء الأسماء</label></div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
        '<button class="bi-btn on" id="biDoHtml">🌐 ملف HTML تفاعلي (3 تبويبات أوفلاين)</button>' +
        '<button class="bi-btn on" id="biDoPng" style="background:#059669;border-color:#059669;color:#fff">📸 صورة PNG لواتساب</button>' +
        '<button class="bi-btn" id="biDoPdf">🖨️ طباعة / PDF أفقية</button>' +
        '<button class="bi-btn" id="biDoWa">📲 ملخص واتساب</button></div></div>';
    }

    // Global Slicers Bar
    h += '<div class="bi-card" style="margin-bottom:10px"><div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">' +
      [[1, 'اليوم'], [7, '7ي'], [30, '30ي'], [90, '90ي'], [365, '12ش'], [0, 'الكل']].map(function (r) { return '<button class="bi-btn ' + (STATE.range === r[0] ? 'on' : '') + '" data-bir="' + r[0] + '">' + r[1] + '</button>'; }).join('') +
      '<input id="biFrom" type="date" class="bi-inp" value="' + esc2(STATE.dFrom) + '"><input id="biTo" type="date" class="bi-inp" value="' + esc2(STATE.dTo) + '">' +
      '<select id="biCo" class="bi-sel"><option value="__all">🏢 كل الشركات (' + A.cos.length + ')</option>' + A.cos.map(function (c) { return '<option value="' + esc2(c.id) + '" ' + (STATE.co === c.id ? 'selected' : '') + '>' + esc2(c.name) + '</option>'; }).join('') + '</select>' +
      (A.brOpts.length > 1 ? '<select id="biBr" class="bi-sel"><option value="">كل الفروع</option>' + A.brOpts.map(function (b) { return '<option value="' + esc2(b.id) + '" ' + (STATE.br === b.id ? 'selected' : '') + '>' + esc2(b.name) + '</option>'; }).join('') + '</select>' : '') +
      '<select id="biAct" class="bi-sel"><option value="all" ' + (STATE.act === 'all' ? 'selected' : '') + '>النشاط: الكل</option><option value="shop" ' + (STATE.act === 'shop' ? 'selected' : '') + '>🛍️ المحل</option><option value="epay" ' + (STATE.act === 'epay' ? 'selected' : '') + '>💳 الدفع</option></select>' +
      (A.cashierOpts.length ? '<select id="biCashier" class="bi-sel"><option value="">كل الكاشير</option>' + A.cashierOpts.map(function (u) { return '<option value="' + esc2(u) + '" ' + (STATE.cashier === u ? 'selected' : '') + '>' + esc2(u) + '</option>'; }).join('') + '</select>' : '') +
      '<button class="bi-btn" id="biReset">🔄 تصفير</button></div>';

    if (hasAnyXf()) {
      h += '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:8px;padding-top:7px;border-top:1px dashed var(--bi-bd);font-size:11px"><span class="bi-mut">فلتر نشط:</span>';
      if (STATE.xf.co) h += '<span class="bi-chip" data-bixf="co">🏢 ' + esc2(companyName(STATE.xf.co)) + ' ✕</span>';
      if (STATE.xf.cat) h += '<span class="bi-chip" data-bixf="cat">📦 ' + esc2(STATE.xf.cat) + ' ✕</span>';
      if (STATE.xf.prov) h += '<span class="bi-chip" data-bixf="prov">💳 ' + esc2(STATE.xf.prov) + ' ✕</span>';
      if (STATE.xf.epType) h += '<span class="bi-chip" data-bixf="epType">🧩 ' + esc2(tLabel(STATE.xf.epType)) + ' ✕</span>';
      if (STATE.xf.epCust) h += '<span class="bi-chip" data-bixf="epCust">👤 عميل دفع محدّد ✕</span>';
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

  /* ---------- Charts Mounting ---------- */
  function destroyCharts() {
    Object.keys(CHARTS).forEach(function (k) { try { if (CHARTS[k] && CHARTS[k].destroy) CHARTS[k].destroy(); } catch (e) {} });
    CHARTS = {};
  }
  function mountCharts(A) {
    destroyCharts();
    if (typeof Chart === 'undefined') return;
    var P = activePalette(), leg = { labels: { color: P.tx, font: { size: 11 }, boxWidth: 11 } };
    var scale = function (t) { return { ticks: { color: P.mut, font: { size: 10.5 } }, grid: { color: P.grid }, title: t ? { display: true, text: t, color: P.mut, font: { size: 10 } } : { display: false } }; };
    function mk(k, id, cfg) { var el = g(id); if (!el) return; try { CHARTS[k] = new Chart(el.getContext('2d'), cfg); } catch (e) {} }

    if (STATE.page === 'exec') {
      // Trend + Forecast dotted point
      var tLabels = A.series.map(function (s) { return s.label; });
      var tRev = A.series.map(function (s) { return r2(s.rev); });
      var tNet = A.series.map(function (s) { return r2(s.net); });
      if (A.forecast.daysLeft > 0) {
        tLabels = tLabels.concat(['متوقع']);
        tRev = tRev.concat([r2(A.forecast.dailyAvgRev)]);
        tNet = tNet.concat([null]);
      }
      mk('trend', 'biTrendCh', {
        type: 'bar',
        data: { labels: tLabels, datasets: [
          { type: 'bar', label: 'الإيرادات', data: tRev, backgroundColor: tLabels.map(function (l) { return l === 'متوقع' ? hexToRgba(P.warn, 0.45) : hexToRgba(P.pri, 0.35); }), borderColor: tLabels.map(function (l) { return l === 'متوقع' ? P.warn : P.pri; }), borderWidth: 1, borderRadius: 4 },
          { type: 'line', label: 'صافي الربح', data: tNet, borderColor: P.ok, backgroundColor: P.ok, borderWidth: 2.4, tension: 0.32, pointRadius: 3 }
        ] },
        options: { responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
          onClick: function (_e, els) { if (!els || !els.length) return; var lbl = tLabels[els[0].index]; if (lbl === 'متوقع') return; STATE.xf.bucket = (STATE.xf.bucket === lbl) ? '' : lbl; renderBi(); },
          plugins: { legend: leg }, scales: { x: scale(), y: scale('ج') } }
      });
      var sRev = A.cur.shopRev, sCost = -A.cur.shopCost, sEp = A.cur.epProfit, sExp = -A.cur.expAmt, sSh = A.cur.shortage;
      var wf = [
        { l: 'مبيعات', v: sRev, c: P.pri, b: 0, e: sRev },
        { l: 'تكلفة', v: sCost, c: P.bad, b: sRev, e: sRev + sCost },
        { l: 'دفع', v: sEp, c: '#0284c7', b: sRev + sCost, e: sRev + sCost + sEp },
        { l: 'مصروف', v: sExp, c: P.warn, b: sRev + sCost + sEp, e: sRev + sCost + sEp + sExp },
        { l: 'عجز', v: sSh, c: '#dc2626', b: sRev + sCost + sEp + sExp, e: sRev + sCost + sEp + sExp + sSh },
        { l: 'الصافي', v: A.cur.netProfit, c: A.cur.netProfit >= 0 ? P.ok : P.bad, b: 0, e: A.cur.netProfit }
      ];
      mk('wf', 'biWaterfallCh', {
        type: 'bar',
        data: { labels: wf.map(function (w) { return w.l; }), datasets: [{ data: wf.map(function (w) { return [r2(Math.min(w.b, w.e)), r2(Math.max(w.b, w.e))]; }), backgroundColor: wf.map(function (w) { return w.c; }), borderRadius: 6 }] },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: function (c) { return money(wf[c.dataIndex].v); } } } }, scales: { x: scale(), y: scale('ج') } }
      });
      mk('comp', 'biCompCh', {
        type: 'bar',
        data: { labels: A.compRows.map(function (c) { return c.name; }), datasets: [
          { label: 'الإيرادات', data: A.compRows.map(function (c) { return c.rev; }), backgroundColor: hexToRgba(P.pri, 0.72), borderRadius: 6 },
          { label: 'صافي الربح', data: A.compRows.map(function (c) { return c.net; }), backgroundColor: A.compRows.map(function (c) { return c.net >= 0 ? P.ok : P.bad; }), borderRadius: 6 }
        ] },
        options: { responsive: true, maintainAspectRatio: false, onClick: function (_e, els) { if (!els || !els.length) return; var id = A.compRows[els[0].index].id; STATE.xf.co = (STATE.xf.co === id) ? '' : id; renderBi(); }, plugins: { legend: leg }, scales: { x: scale(), y: scale('ج') } }
      });
      if (A.catRows.length) mk('cat', 'biCatCh', {
        type: 'bar',
        data: { labels: A.catRows.map(function (c) { return c.name; }), datasets: [{ data: A.catRows.map(function (c) { return r2(c.profit); }), backgroundColor: A.catRows.map(function (c, i) { return P.series[i % P.series.length]; }), borderRadius: 5 }] },
        options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, onClick: function (_e, els) { if (!els || !els.length) return; var nm = A.catRows[els[0].index].name; STATE.xf.cat = (STATE.xf.cat === nm) ? '' : nm; renderBi(); }, plugins: { legend: { display: false } }, scales: { x: scale('ج'), y: scale() } }
      });
      if (A.provRows.length) {
        var isD = STATE.provMode === 'doughnut';
        mk('prov', 'biProvCh', {
          type: isD ? 'doughnut' : 'bar',
          data: { labels: A.provRows.map(function (p) { return p.name; }), datasets: [{ data: A.provRows.map(function (p) { return r2(isD ? p.amt : p.profit); }), backgroundColor: A.provRows.map(function (_, i) { return P.series[i % P.series.length]; }), borderRadius: isD ? 0 : 6 }] },
          options: { responsive: true, maintainAspectRatio: false, cutout: isD ? '56%' : undefined, onClick: function (_e, els) { if (!els || !els.length) return; var nm = A.provRows[els[0].index].name; STATE.xf.prov = (STATE.xf.prov === nm) ? '' : nm; renderBi(); }, plugins: { legend: isD ? { position: 'bottom', labels: { color: P.tx, font: { size: 11 } } } : { display: false } }, scales: isD ? undefined : { x: scale(), y: scale('ج') } }
        });
      }
      if (A.cashierRows.length) mk('cashier', 'biCashierCh', {
        type: 'bar',
        data: { labels: A.cashierRows.map(function (c) { return c.name; }), datasets: [{ data: A.cashierRows.map(function (c) { return r2(c.rev); }), backgroundColor: A.cashierRows.map(function (_, i) { return P.series[(i + 1) % P.series.length]; }), borderRadius: 5 }] },
        options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, onClick: function (_e, els) { if (!els || !els.length) return; var nm = A.cashierRows[els[0].index].name; STATE.xf.cashier = (STATE.xf.cashier === nm) ? '' : nm; renderBi(); }, plugins: { legend: { display: false } }, scales: { x: scale('ج'), y: scale() } }
      });
    } else if (STATE.page === 'epay360') {
      var topE = A.epTopCusts.slice(0, 8);
      if (topE.length) mk('epTop', 'biEpTopCh', {
        type: 'bar',
        data: { labels: topE.map(function (u, i) { return dispName(u.name, i).slice(0, 12); }), datasets: [{ label: 'صافي الربح (ج)', data: topE.map(function (u) { return r2(u.epProfit); }), backgroundColor: topE.map(function (u) { return u.epProfit >= 0 ? P.ok : P.bad; }), borderRadius: 5 }] },
        options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, onClick: function (_e, els) { if (!els || !els.length) return; var k = topE[els[0].index].key; STATE.xf.epCust = (STATE.xf.epCust === k) ? '' : k; renderBi(); }, plugins: { legend: { display: false } }, scales: { x: scale('ج'), y: scale() } }
      });
      if (A.epTypeRows.length) mk('epType', 'biEpTypeCh', {
        type: 'doughnut',
        data: { labels: A.epTypeRows.map(function (t) { return t.name; }), datasets: [{ data: A.epTypeRows.map(function (t) { return Math.max(0, r2(t.amt)); }), backgroundColor: A.epTypeRows.map(function (_, i) { return P.series[i % P.series.length]; }), borderWidth: 1, borderColor: P.dk ? '#111b2e' : '#fff' }] },
        options: { responsive: true, maintainAspectRatio: false, cutout: '56%', onClick: function (_e, els) { if (!els || !els.length) return; var t = A.epTypeRows[els[0].index].type; STATE.xf.epType = (STATE.xf.epType === t) ? '' : t; renderBi(); }, plugins: { legend: { position: 'bottom', labels: { color: P.tx, font: { size: 11 } } } } }
      });
      mk('roce', 'biRoceCh', {
        type: 'bar',
        data: { labels: ['المحل (المخزون)', 'الدفع (المحافظ)'], datasets: [
          { label: 'حجم رأس المال (ج)', data: [A.roce.shopCap, A.roce.epCap], backgroundColor: hexToRgba(P.pri, 0.5), borderRadius: 6 },
          { label: 'عائد ROCE سنوي %', data: [A.roce.shopRoce, A.roce.epRoce], backgroundColor: P.ok, borderRadius: 6, yAxisID: 'y2' }
        ] },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: leg }, scales: { x: scale(), y: scale('رأس المال'), y2: { position: 'right', ticks: { color: P.ok, font: { size: 10 } }, grid: { drawOnChartArea: false }, title: { display: true, text: 'ROCE %', color: P.ok, font: { size: 10 } } } } }
      });
    } else if (STATE.page === 'compare') {
      mk('cmpMode', 'biCmpModeCh', {
        type: 'bar',
        data: { labels: ['الإيرادات', 'المحل', 'ربح الدفع', 'المصروفات', 'صافي الربح'], datasets: [
          { label: A.cmp.titleA, data: [A.cmp.a.totalRev, A.cmp.a.shopRev, A.cmp.a.epProfit, A.cmp.a.expAmt, A.cmp.a.netProfit], backgroundColor: P.pri, borderRadius: 5 },
          { label: A.cmp.titleB, data: [A.cmp.b.totalRev, A.cmp.b.shopRev, A.cmp.b.epProfit, A.cmp.b.expAmt, A.cmp.b.netProfit], backgroundColor: '#94a3b8', borderRadius: 5 }
        ] },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: leg }, scales: { x: scale(), y: scale('ج') } }
      });
    }
  }
  function renderBi() { try { if (typeof render === 'function') render(); } catch (e) {} }

  /* ---------- Snapshot Payload (ZERO Secrets + Full 3-Page Data!) ---------- */
  function buildSnapshotPayload(A) {
    var P = activePalette(), note = String(getCfg().managerNote || '').trim();
    return {
      title: 'تقرير بوابة المدير التنفيذية — ' + (S.shop || 'Magd ERP'),
      version: 'v2.7.0', generatedAt: nowStr(), rangeLabel: A.R.label, managerNote: note,
      dark: P.dk, accent: P.pri, accent2: P.pri2,
      privacy: { phones: STATE.maskPhones, cost: STATE.maskCost, names: STATE.maskNames },
      story: A.story, breakEven: A.breakEven, forecast: A.forecast,
      kpis: {
        totalRev: A.cur.totalRev, shopRev: A.cur.shopRev, epFee: A.cur.epFee, epProfit: A.cur.epProfit,
        netProfit: A.cur.netProfit, margin: A.cur.margin, expAmt: STATE.maskCost ? null : A.cur.expAmt,
        totalCash: A.totalCash, cashDrawer: A.cashDrawer, walTotal: A.walTotal,
        totalAr: A.totalAr, shopAr: A.shopArTotal, epDue: A.epDue, totalAp: A.totalAp, epPayable: A.epPayable,
        invCost: STATE.maskCost ? null : A.invCost, totalOps: A.cur.totalOps, aov: A.cur.aov
      },
      series: A.series,
      compRows: A.compRows.map(function (c) { return { id: c.id, name: c.name, rev: c.rev, net: c.net, margin: c.margin, share: c.share, goalPct: c.goalPct }; }),
      catRows: A.catRows.map(function (c) { return { name: c.name, profit: STATE.maskCost ? null : r2(c.profit), rev: r2(c.rev) }; }),
      provRows: A.provRows.map(function (p) { return { name: p.name, amt: r2(p.amt), profit: r2(p.profit), n: p.n }; }),
      epTypeRows: A.epTypeRows.map(function (t) { return { name: t.name, amt: r2(t.amt), profit: r2(t.profit), n: t.n }; }),
      epTopCusts: A.epTopCusts.slice(0, 12).map(function (u, i) { return { name: dispName(u.name, i), phone: dispPhone(u.phone), seg: u.segment, epVol: r2(u.epVol), epProfit: r2(u.epProfit), shopProfit: STATE.maskCost ? null : r2(u.shopProfit), ltv: STATE.maskCost ? null : r2(u.totalLtv) }; }),
      silentVips: A.silentVips.map(function (u, i) { return { name: dispName(u.name, i), phone: dispPhone(u.phone), days: u.daysSinceEp, cnt: u.allEpCnt, prof: r2(u.allEpProf) }; }),
      segCounts: A.segCounts, openOpt3Count: A.openOpt3.length, openOpt4Count: A.openOpt4.length, top1EpShare: A.top1EpShare,
      walHealth: A.walHealth,
      cashierRows: A.cashierRows.map(function (c) { return { name: c.name, rev: r2(c.rev), cnt: c.cnt }; }),
      topProds: A.topProds.map(function (p) { return { name: p.name, qty: p.qty, rev: r2(p.rev), profit: STATE.maskCost ? null : r2(p.profit) }; }),
      debts: A.uniDebts.slice(0, 20).map(function (d, i) { return { name: dispName(d.name, i), phone: dispPhone(d.phone), bal: r2(d.bal), kind: d.kind, dir: d.dir }; }),
      alerts: A.alerts, actions: A.actions
    };
  }

  /* ---------- Export 1: High-Res PNG Poster ---------- */
  function exportPng() {
    var A = LAST || compute(), P = activePalette(), note = String(getCfg().managerNote || '').trim();
    var W = 1440, H = 1220, pad = 36, c = document.createElement('canvas');
    c.width = W; c.height = H; var ctx = c.getContext('2d'); if (!ctx) return;
    function rr(x, y, w, h, r, fill, st) {
      ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
      if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (st) { ctx.strokeStyle = st; ctx.lineWidth = 1.5; ctx.stroke(); }
    }
    ctx.fillStyle = P.bg; ctx.fillRect(0, 0, W, H); ctx.direction = 'rtl';
    var gr = ctx.createLinearGradient(0, 0, W, 120); gr.addColorStop(0, P.priSolid); gr.addColorStop(1, P.pri2);
    rr(pad, 24, W - pad * 2, 108, 18, gr);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'right'; ctx.font = 'bold 34px system-ui,Tahoma,Arial';
    ctx.fillText('📈 ' + (S.shop || 'Magd ERP') + ' — بوابة المدير BI', W - pad - 28, 72);
    ctx.font = '18px system-ui,Tahoma,Arial'; ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fillText(A.R.label + ' · ' + nowStr() + ' · تعادل اليوم ' + pct(A.breakEven.pct), W - pad - 28, 108);
    var y = 148;
    if (note) {
      rr(pad, y, W - pad * 2, 52, 12, hexToRgba(P.pri, 0.14), P.pri);
      ctx.fillStyle = P.tx; ctx.font = 'bold 17px system-ui,Tahoma,Arial';
      ctx.fillText('📝 ملاحظة المدير: ' + note.slice(0, 120), W - pad - 20, y + 32); y += 66;
    }
    rr(pad, y, W - pad * 2, 66, 12, P.card, P.bd);
    ctx.fillStyle = P.tx; ctx.font = 'bold 16px system-ui,Tahoma,Arial';
    ctx.fillText(A.story.slice(0, 130) + (A.story.length > 130 ? '…' : ''), W - pad - 20, y + 40); y += 82;
    var kpis = [['إجمالي الإيرادات', money(A.cur.totalRev), P.pri], ['صافي الربح', money(A.cur.netProfit), A.cur.netProfit >= 0 ? P.ok : P.bad], ['ربح الدفع الإلكتروني', money(A.cur.epProfit), '#0284c7'], ['السيولة المتاحة', money(A.totalCash), '#8b5cf6']];
    var kw = (W - pad * 2 - 48) / 4;
    kpis.forEach(function (k, i) {
      var x = W - pad - (i + 1) * kw - i * 16; rr(x, y, kw, 102, 14, P.card, P.bd); ctx.fillStyle = k[2]; ctx.fillRect(x, y, kw, 5);
      ctx.fillStyle = P.mut; ctx.font = 'bold 15px system-ui,Tahoma,Arial'; ctx.fillText(k[0], x + kw - 18, y + 34);
      ctx.fillStyle = P.tx; ctx.font = 'bold 28px system-ui,Tahoma,Arial'; ctx.fillText(k[1], x + kw - 18, y + 76);
    });
    y += 120;
    function box(title, x, yy, w, hh, fn) {
      rr(x, yy, w, hh, 14, P.card, P.bd); ctx.fillStyle = P.tx; ctx.font = 'bold 18px system-ui,Tahoma,Arial'; ctx.textAlign = 'right'; ctx.fillText(title, x + w - 20, yy + 32); fn(x, yy, w, hh);
    }
    var cw = (W - pad * 2 - 20) / 2;
    box('اتجاه الإيرادات / أعلى عملاء الدفع', pad + cw + 20, y, cw, 310, function (x, yy, w, hh) {
      var ch = CHARTS.trend || CHARTS.epTop; if (ch && ch.canvas) try { ctx.drawImage(ch.canvas, x + 16, yy + 46, w - 32, hh - 62); } catch (e) {}
    });
    box('جسر الربح / ROCE', pad, y, cw, 310, function (x, yy, w, hh) {
      var ch = CHARTS.wf || CHARTS.roce; if (ch && ch.canvas) try { ctx.drawImage(ch.canvas, x + 16, yy + 46, w - 32, hh - 62); } catch (e) {}
    });
    y += 328;
    box('أعلى 5 عملاء دفع إلكتروني', pad + cw + 20, y, cw, 280, function (x, yy, w) {
      ctx.font = '15px system-ui,Tahoma,Arial';
      A.epTopCusts.slice(0, 5).forEach(function (u, i) {
        ctx.fillStyle = P.tx; ctx.fillText((i + 1) + '. ' + dispName(u.name, i), x + w - 22, yy + 74 + i * 40);
        ctx.fillStyle = P.ok; ctx.textAlign = 'left'; ctx.fillText(money(u.epProfit), x + 22, yy + 74 + i * 40); ctx.textAlign = 'right';
      });
    });
    box('أهم التنبيهات والقرارات', pad, y, cw, 280, function (x, yy, w) {
      ctx.font = '15px system-ui,Tahoma,Arial';
      A.actions.slice(0, 5).forEach(function (ac, i) {
        ctx.fillStyle = P.tx; ctx.fillText('• ' + ac.slice(0, 62), x + w - 22, yy + 74 + i * 40);
      });
    });
    ctx.fillStyle = P.mut; ctx.textAlign = 'center'; ctx.font = '14px system-ui,Tahoma,Arial';
    ctx.fillText('Magd ERP v2.7.0 · بدون كلمات سر أو مفاتيح' + (STATE.maskPhones || STATE.maskNames ? ' · وضع الخصوصية مفعّل' : ''), W / 2, H - 28);
    try { c.toBlob(function (b) { if (b && window.MDX && window.MDX.downloadBlob) window.MDX.downloadBlob(b, 'magd-bi-v270-' + new Date().toISOString().slice(0, 10) + '.png'); try { toast('تم حفظ صورة PNG ✅'); } catch (e) {} }, 'image/png'); } catch (e) {}
  }

  /* ---------- Export 2: Standalone Offline 3-Tab Interactive HTML ---------- */
  function exportStandaloneHtml() {
    var A = LAST || compute(), snap = buildSnapshotPayload(A);
    var safeJson = JSON.stringify(snap).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
    var doc = '<!DOCTYPE html><html lang="ar" dir="rtl" data-theme="' + (snap.dark ? 'dark' : 'light') + '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc2(snap.title) + '</title>' +
      '<style>:root{--bg:#f4f6f9;--card:#fff;--card2:#f8fafc;--tx:#0f172a;--mut:#64748b;--bd:#e2e8f0;--acc:' + snap.accent + ';--acc2:' + snap.accent2 + ';--ok:#10b981;--bad:#ef4444;--warn:#f59e0b}' +
      ':root[data-theme="dark"]{--bg:#0b1220;--card:#111b2e;--card2:#162238;--tx:#f1f5f9;--mut:#94a3b8;--bd:#243247;--ok:#4ade80;--bad:#f87171;--warn:#fbbf24}' +
      '*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--tx);font-family:system-ui,Tahoma,Arial,sans-serif;padding:16px}.wrap{max-width:1280px;margin:0 auto}' +
      '.hero{background:linear-gradient(135deg,var(--acc),var(--acc2));color:#fff;border-radius:16px;padding:16px 20px;margin-bottom:12px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px}' +
      '.btn{border:1px solid rgba(255,255,255,.35);background:rgba(255,255,255,.18);color:#fff;border-radius:9px;padding:6px 12px;font-weight:700;cursor:pointer;font-family:inherit}' +
      '.pill{border:1px solid var(--bd);background:var(--card2);color:var(--tx);border-radius:999px;padding:6px 13px;font-size:12.5px;cursor:pointer;font-weight:700;font-family:inherit}.pill.on{background:var(--acc);color:#fff;border-color:var(--acc)}' +
      '.card{background:var(--card);border:1px solid var(--bd);border-radius:14px;padding:14px;margin-bottom:12px}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;margin-bottom:12px}' +
      '.grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:12px;margin-bottom:12px}.kpi{background:var(--card);border:1px solid var(--bd);border-radius:12px;padding:12px}.mut{color:var(--mut);font-size:12px}' +
      'table{width:100%;border-collapse:collapse;font-size:12px}th,td{padding:7px 8px;border-bottom:1px solid var(--bd);text-align:right;white-space:nowrap}th{color:var(--mut)}.tw{overflow-x:auto}' +
      '.bar{height:9px;border-radius:999px;background:var(--bd);overflow:hidden}.bar>i{display:block;height:100%;border-radius:999px}@media print{.no-print{display:none!important}}</style></head><body><div class="wrap" id="app"></div>' +
      '<script>const D=' + safeJson + ';const E=s=>String(s==null?"":s).replace(/[&<>"\x27]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","\\"":"&quot;","\x27":"&#39;"}[c]));' +
      'const M=v=>v==null?"مخفي":(Math.round((+v||0)*100)/100).toLocaleString("en-US")+" ج";const P=v=>(Math.round((+v||0)*10)/10).toLocaleString("en-US")+"%";' +
      'let pg="exec",selCo="__all";' +
      'function bl(rows,lk,vk,col){const mx=Math.max(1,...rows.map(r=>Math.abs(+r[vk]||0)));return rows.map(r=>`<div style="margin:8px 0"><div style="display:flex;justify-content:space-between;font-size:12px"><b>${E(r[lk])}</b><b>${M(r[vk])}</b></div><div class="bar"><i style="width:${Math.max(3,Math.abs(+r[vk]||0)/mx*100).toFixed(1)}%;background:${(+r[vk]||0)<0?"var(--bad)":(col||"var(--acc)")}"></i></div></div>`).join("")||"<div class=mut>لا توجد بيانات</div>"}' +
      'function render(){const dk=document.documentElement.getAttribute("data-theme")==="dark";const c=selCo==="__all"?null:D.compRows.find(x=>x.id===selCo);' +
      'let h=`<div class="hero"><div><h2 style="margin:0;font-size:20px">${E(D.title)}</h2><div style="font-size:12px;opacity:.9">${E(D.rangeLabel)} · ${E(D.generatedAt)} · ${E(D.version)}</div></div><div class="no-print" style="display:flex;gap:6px"><button class="btn" onclick="document.documentElement.setAttribute(\x27data-theme\x27,document.documentElement.getAttribute(\x27data-theme\x27)===\x27dark\x27?\x27light\x27:\x27dark\x27);render()">${dk?"☀️":"🌙"}</button><button class="btn" onclick="window.print()">🖨️ PDF</button></div></div>`;' +
      'if(D.managerNote)h+=`<div class="card" style="border-right:4px solid var(--warn)"><b>📝 ملاحظة المدير:</b> ${E(D.managerNote)}</div>`;' +
      'h+=`<div class="no-print" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px"><button class="pill ${pg==="exec"?"on":""}" onclick="pg=\x27exec\x27;render()">🏢 النظرة التنفيذية</button><button class="pill ${pg==="epay"?"on":""}" onclick="pg=\x27epay\x27;render()">💳 عملاء الدفع 360°</button><button class="pill ${pg==="cmp"?"on":""}" onclick="pg=\x27cmp\x27;render()">🧾 المستحقات والقرارات</button></div>`;' +
      'if(pg==="exec"){const rev=c?c.rev:D.kpis.totalRev,net=c?c.net:D.kpis.netProfit,mrg=c?c.margin:D.kpis.margin;' +
      'h+=`<div class="card no-print" style="display:flex;gap:6px;flex-wrap:wrap;align-items:center"><span class="mut">الشركة:</span><button class="pill ${selCo==="__all"?"on":""}" onclick="selCo=\x27__all\x27;render()">🏢 الكل</button>${D.compRows.map(x=>`<button class="pill ${selCo===x.id?"on":""}" onclick="selCo=\x27${E(x.id)}\x27;render()">${E(x.name)}</button>`).join("")}</div>`;' +
      'h+=`<div class="card" style="border-right:4px solid var(--acc)"><b>ملخص المدير:</b> ${E(D.story)}</div>`;' +
      'h+=`<div class="grid"><div class="kpi"><div class="mut">الإيرادات</div><b style="font-size:21px">${M(rev)}</b></div><div class="kpi"><div class="mut">صافي الربح</div><b style="font-size:21px;color:${net>=0?"var(--ok)":"var(--bad)"}">${M(net)}</b><div class="mut">هامش ${P(mrg)}</div></div><div class="kpi"><div class="mut">السيولة الحية</div><b style="font-size:21px">${M(D.kpis.totalCash)}</b></div><div class="kpi"><div class="mut">التعادل اليومي</div><b style="font-size:21px">${P(D.breakEven.pct)}</b></div></div>`;' +
      'h+=`<div class="grid2"><div class="card"><b>🏢 الشركات</b><div class="tw"><table><thead><tr><th>الشركة</th><th>إيراد</th><th>صافي</th><th>هامش%</th></tr></thead><tbody>${D.compRows.map(x=>`<tr><td><b>${E(x.name)}</b></td><td>${M(x.rev)}</td><td>${M(x.net)}</td><td>${P(x.margin)}</td></tr>`).join("")}</tbody></table></div></div><div class="card"><b>📦 أعلى الفئات</b>${bl(D.catRows,"name","profit")}</div></div>`+' +
      '`<div class="grid2"><div class="card"><b>💳 مزودو الدفع</b>${bl(D.provRows,"name","profit","#0284c7")}</div><div class="card"><b>🚨 التنبيهات</b>${D.alerts.map(a=>`<div style="margin:5px 0"><b>${E(a.icon)} ${E(a.title)}</b><div class="mut">${E(a.sub)}</div></div>`).join("")}</div></div>`;}' +
      'else if(pg==="epay"){h+=`<div class="grid"><div class="kpi"><div class="mut">ربح الدفع</div><b style="font-size:21px;color:var(--ok)">${M(D.kpis.epProfit)}</b></div><div class="kpi"><div class="mut">عملاء ذهب (محل+دفع)</div><b style="font-size:21px">${D.segCounts.gold}</b><div class="mut">دفع فقط ${D.segCounts.epOnly}</div></div><div class="kpi"><div class="mut">عملاء VIP متوقفون</div><b style="font-size:21px;color:var(--bad)">${D.silentVips.length}</b></div><div class="kpi"><div class="mut">تحويلات معلّقة (3/4)</div><b style="font-size:21px">${D.openOpt3Count+D.openOpt4Count}</b></div></div>`;' +
      'h+=`<div class="grid2"><div class="card"><b>👑 أعلى عملاء الدفع</b>${bl(D.epTopCusts.slice(0,8),"name","epProfit","var(--ok)")}</div><div class="card"><b>🧩 حسب نوع الخدمة</b>${bl(D.epTypeRows,"name","profit","#0284c7")}</div></div>`;' +
      'h+=`<div class="card"><b>🔕 عملاء VIP متوقفون (+10 يوم)</b><div class="tw"><table><thead><tr><th>العميل</th><th>الهاتف</th><th>منذ</th><th>ربح سابق</th></tr></thead><tbody>${D.silentVips.map(u=>`<tr><td>${E(u.name)}</td><td>${E(u.phone)}</td><td>${u.days} يوم</td><td>${M(u.prof)}</td></tr>`).join("")||"<tr><td colspan=4 class=mut>لا يوجد</td></tr>"}</tbody></table></div></div>`;}' +
      'else{h+=`<div class="card"><b>🧾 المستحقات الموحّدة (محل + دفع + علينا)</b><div class="tw"><table><thead><tr><th>الاسم</th><th>الهاتف</th><th>النوع</th><th>المبلغ</th></tr></thead><tbody>${D.debts.map(d=>`<tr><td>${E(d.name)}</td><td>${E(d.phone)}</td><td>${E(d.kind)}</td><td><b>${M(d.bal)}</b></td></tr>`).join("")||"<tr><td colspan=4 class=mut>لا يوجد</td></tr>"}</tbody></table></div></div>`;' +
      'h+=`<div class="card"><b>✅ خطة قرارات الأسبوع</b><ul>${D.actions.map(a=>`<li>${E(a)}</li>`).join("")}</ul></div>`;}' +
      'h+=`<div class="mut" style="text-align:center;padding:10px">Magd ERP ${E(D.version)} — ملف تفاعلي أوفلاين بدون كلمات سر أو مفاتيح.</div>`;document.getElementById("app").innerHTML=h;}render();<\/script></body></html>';
    var blob = new Blob([doc], { type: 'text/html;charset=utf-8' });
    if (window.MDX && window.MDX.downloadBlob) window.MDX.downloadBlob(blob, 'magd-bi-v270-' + new Date().toISOString().slice(0, 10) + '.html');
    try { toast('تم تنزيل ملف HTML التفاعلي (3 تبويبات) ✅'); } catch (e) {}
  }

  /* ---------- Export 3: PDF Landscape (Sandboxed iframe) ---------- */
  function exportPdf() {
    var A = LAST || compute(), snap = buildSnapshotPayload(A);
    var pHtml = '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>' + esc2(snap.title) + '</title>' +
      '<style>@page{size:A4 landscape;margin:10mm}body{font-family:system-ui,Tahoma,Arial,sans-serif;color:#111}h2{margin:0;color:' + snap.accent + '}.k{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:10px 0}.kb{border:1px solid #cbd5e1;border-top:3px solid ' + snap.accent + ';border-radius:8px;padding:8px}table{width:100%;border-collapse:collapse;font-size:11px;margin-top:8px}th,td{border:1px solid #cbd5e1;padding:5px;text-align:right}th{background:#f1f5f9}</style></head><body>' +
      '<h2>📈 ' + esc2(snap.title) + '</h2><div style="font-size:11px;color:#475569">' + esc2(A.R.label) + ' · ' + esc2(snap.generatedAt) + '</div>' +
      (snap.managerNote ? '<p style="font-size:12px;background:#fef3c7;padding:7px;border-right:3px solid #d97706"><b>ملاحظة المدير:</b> ' + esc2(snap.managerNote) + '</p>' : '') +
      '<p style="font-size:12px;background:#f8fafc;padding:7px;border-right:3px solid ' + snap.accent + '">' + esc2(snap.story) + '</p>' +
      '<div class="k"><div class="kb"><small>الإيرادات</small><div><b>' + money(A.cur.totalRev) + '</b></div></div><div class="kb"><small>صافي الربح</small><div><b>' + money(A.cur.netProfit) + '</b></div></div><div class="kb"><small>ربح الدفع</small><div><b>' + money(A.cur.epProfit) + '</b></div></div><div class="kb"><small>السيولة</small><div><b>' + money(A.totalCash) + '</b></div></div></div>' +
      '<h3>الشركات</h3><table><thead><tr><th>الشركة</th><th>إيرادات</th><th>صافي</th><th>هامش%</th></tr></thead><tbody>' + A.compRows.map(function (c) { return '<tr><td>' + esc2(c.name) + '</td><td>' + money(c.rev) + '</td><td>' + money(c.net) + '</td><td>' + pct(c.margin) + '</td></tr>'; }).join('') + '</tbody></table>' +
      '<h3>المستحقات الموحّدة (محل + دفع)</h3><table><thead><tr><th>الاسم</th><th>الهاتف</th><th>النوع</th><th>المبلغ</th></tr></thead><tbody>' + snap.debts.slice(0, 12).map(function (d) { return '<tr><td>' + esc2(d.name) + '</td><td>' + esc2(d.phone) + '</td><td>' + esc2(d.kind) + '</td><td>' + money(d.bal) + '</td></tr>'; }).join('') + '</tbody></table></body></html>';
    var fr = document.createElement('iframe'); fr.style.cssText = 'position:fixed;left:-9999px;width:1000px;height:600px;border:0';
    fr.setAttribute('sandbox', 'allow-same-origin allow-modals'); fr.srcdoc = pHtml; document.body.appendChild(fr);
    fr.onload = function () { setTimeout(function () { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) {} setTimeout(function () { try { fr.remove(); } catch (e) {} }, 2500); }, 200); };
  }

  /* ---------- Export 4: WhatsApp ---------- */
  function exportWhatsApp(includePlan) {
    var A = LAST || compute(), note = String(getCfg().managerNote || '').trim();
    var lines = ['📈 *ملخص بوابة المدير BI — ' + (S.shop || 'Magd ERP') + '*', '🗓️ ' + A.R.label];
    if (note) lines.push('📝 *ملاحظة المدير:* ' + note);
    lines.push('💰 الإيرادات: ' + money(A.cur.totalRev), '✅ صافي الربح: ' + money(A.cur.netProfit) + ' (' + pct(A.cur.margin) + ')',
      '💳 ربح الدفع: ' + money(A.cur.epProfit) + ' · متوقفين (+10ي): ' + A.silentVips.length,
      '🎯 التعادل اليومي: ' + pct(A.breakEven.pct), '🏦 السيولة: ' + money(A.totalCash),
      '⏳ لنا: ' + money(A.totalAr) + ' | علينا: ' + money(A.totalAp));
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
        '<div><div style="font-size:13px;color:#94a3b8">📺 وضع شاشة المدير (TV Mode) · ' + esc2(A.R.label) + '</div><div style="font-size:28px;font-weight:900;color:#38bdf8">' + esc2(S.shop || 'Magd ERP') + ' — BI Live</div></div>' +
        '<div style="display:flex;gap:8px;align-items:center"><span id="biTvTimer" style="background:#1e293b;padding:6px 12px;border-radius:999px;font-size:13px">⏱️ تحديث خلال ' + TV_COUNT + 'ث</span>' +
        '<button class="bi-btn" id="biTvPause" style="background:#1e293b;color:#fff;border-color:#334155">' + (TV_PAUSED ? '▶️ استئناف' : '⏸️ إيقاف') + '</button>' +
        '<button class="bi-btn" id="biTvNow" style="background:#1e293b;color:#fff;border-color:#334155">↻</button>' +
        '<button class="bi-btn" id="biTvExit" style="background:#dc2626;color:#fff;border-color:#dc2626">✕ خروج</button></div></div>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;margin:18px 0">' +
        [['الإيرادات', money(A.cur.totalRev), '#38bdf8'], ['صافي الربح', money(A.cur.netProfit), A.cur.netProfit >= 0 ? '#4ade80' : '#f87171'], ['ربح الدفع', money(A.cur.epProfit), '#fbbf24'], ['السيولة الحية', money(A.totalCash), '#a78bfa']].map(function (k) {
          return '<div style="background:#0f172a;border:1px solid #1e293b;border-top:4px solid ' + k[2] + ';border-radius:16px;padding:18px"><div style="color:#94a3b8;font-size:14px">' + k[0] + '</div><div style="font-size:32px;font-weight:900;margin-top:8px;color:' + k[2] + '">' + k[1] + '</div></div>';
        }).join('') + '</div>' +
        '<div style="background:#0f172a;border:1px solid #1e293b;border-right:5px solid #38bdf8;border-radius:14px;padding:14px 18px;font-size:16px">' + esc2(A.story) + '</div></div>';
      g('biTvExit').onclick = closeTv; g('biTvNow').onclick = function () { TV_COUNT = 60; drawTv(); }; g('biTvPause').onclick = function () { TV_PAUSED = !TV_PAUSED; drawTv(); };
    }
    drawTv();
    TV_TIMER = setInterval(function () { if (!g('biTvOv')) { closeTv(); return; } if (TV_PAUSED) return; TV_COUNT--; var t = g('biTvTimer'); if (t) t.textContent = '⏱️ تحديث خلال ' + TV_COUNT + 'ث'; if (TV_COUNT <= 0) { TV_COUNT = 60; drawTv(); } }, 1000);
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
    document.querySelectorAll('[data-biepdet]').forEach(function (b) { b.onclick = function () { var id = b.getAttribute('data-biepdet'); if (id && typeof window.caOpenEpDetail === 'function') window.caOpenEpDetail(id); }; });
    document.querySelectorAll('[data-bicmpm]').forEach(function (b) { b.onclick = function () { STATE.cmpMode = b.getAttribute('data-bicmpm'); renderBi(); }; });
    if (g('biCmpA')) g('biCmpA').onchange = function () { STATE.cmpCoA = this.value; renderBi(); };
    if (g('biCmpB')) g('biCmpB').onchange = function () { STATE.cmpCoB = this.value; renderBi(); };
    if (g('biSendPlanWa')) g('biSendPlanWa').onclick = function () { exportWhatsApp(true); };

    // What-If sliders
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

    // Goals & Views
    if (g('biGoalsToggle')) g('biGoalsToggle').onclick = function () { STATE.showGoalsEdit = !STATE.showGoalsEdit; renderBi(); };
    if (g('biGoalsSave')) g('biGoalsSave').onclick = function () { document.querySelectorAll('[data-bigoal]').forEach(function (i) { getCfg().goals[i.getAttribute('data-bigoal')] = Math.max(0, n(i.value)); }); saveCfg(); STATE.showGoalsEdit = false; renderBi(); };
    if (g('biSaveView')) g('biSaveView').onclick = function () { var nm = String((g('biViewName') || {}).value || '').trim(); if (!nm) return; getCfg().views.push({ name: nm, page: STATE.page, range: STATE.range, co: STATE.co, act: STATE.act, accent: getCfg().accent, xf: Object.assign({}, STATE.xf) }); saveCfg(); renderBi(); };
    document.querySelectorAll('[data-biloadv]').forEach(function (el) { el.onclick = function (e) { if (e.target && e.target.hasAttribute('data-bidelv')) return; var v = getCfg().views[+el.getAttribute('data-biloadv')]; if (!v) return; STATE.page = v.page || 'exec'; STATE.range = v.range; STATE.co = v.co || '__all'; STATE.act = v.act || 'all'; STATE.xf = Object.assign({ co: '', cat: '', prov: '', cashier: '', bucket: '', epType: '', epCust: '' }, v.xf || {}); if (v.accent) getCfg().accent = v.accent; saveCfg(); renderBi(); }; });
    document.querySelectorAll('[data-bidelv]').forEach(function (el) { el.onclick = function (e) { e.stopPropagation(); getCfg().views.splice(+el.getAttribute('data-bidelv'), 1); saveCfg(); renderBi(); }; });

    // Manager Note & Export privacy toggles
    if (g('biMgrNote')) g('biMgrNote').oninput = function () { getCfg().managerNote = this.value; saveCfg(); };
    if (g('biMaskPhones')) g('biMaskPhones').onchange = function () { STATE.maskPhones = this.checked; renderBi(); };
    if (g('biMaskCost')) g('biMaskCost').onchange = function () { STATE.maskCost = this.checked; renderBi(); };
    if (g('biMaskNames')) g('biMaskNames').onchange = function () { STATE.maskNames = this.checked; renderBi(); };
    if (g('biDoHtml')) g('biDoHtml').onclick = exportStandaloneHtml;
    if (g('biDoPng')) g('biDoPng').onclick = exportPng;
    if (g('biDoPdf')) g('biDoPdf').onclick = exportPdf;
    if (g('biDoWa')) g('biDoWa').onclick = function () { exportWhatsApp(false); };

    setTimeout(function () { mountCharts(A); }, 18);
  }

  window.mdxBi = {
    compute: compute,
    buildSnapshotPayload: function () { return buildSnapshotPayload(LAST || compute()); },
    setState: function (patch) { Object.assign(STATE, patch || {}); },
    palettes: PALETTES,
    toggleTheme: toggleTheme
  };

  try { if (!TL2.some(function (t) { return t && t[0] === 'bi'; })) TL2.unshift(['bi', '📈', 'بوابة المدير BI']); } catch (e) {}
  try { var _tb = toolBody; toolBody = function (k) { if (k === 'bi') { try { return buildHtml(); } catch (e) { return '<div class="card bad">خطأ في بوابة المدير BI: ' + esc2(e && e.message || e) + '</div>'; } } return _tb.apply(this, arguments); }; } catch (e) {}
  try { var _tc = toolCtl; toolCtl = function (k) { if (k === 'bi') { try { bindEvents(); } catch (e) {} return; } return _tc.apply(this, arguments); }; } catch (e) {}
})();

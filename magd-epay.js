/* ============================================================
   Magd ERP v2.5.0 — magd-epay.js
   مركز قيادة CFO لعملاء الدفع الإلكتروني (5 تبويبات تفاعلية + رسوم Chart.js + خريطة ذروة SVG).
   يشمل: اتجاه 12 شهر، ذروة العمليات، الربح حسب النوع، مصفوفة العميل (حجم × ربح)،
   تركّز الربح (Pareto 80/20)، سرعة السداد (DSO + أعمار المستحقات)، تشتت خدمات العميل
   (Cross-sell)، كفاءة ودوران المحافظ، العمولات الفعلية vs المستهدفة، عملاء جدد vs عائدين،
   وقائمة المراقبة اليومية.
   قراءة فقط لبيانات الأعمال (يحفظ فقط إعدادات العتبات في S.mgdEpayCfg).
   ============================================================ */
(function () {
  'use strict';
  if (typeof S === 'undefined' || typeof TL2 === 'undefined') return;

  var DAY = 86400000;
  var RANGE = 30; // 7 | 30 | 90 | 0 (all)
  var SUBTAB = 'summary'; // summary | trends | customers | risk | wallets
  var QUAD_F = 'all'; // all | star | cow | small | risk
  var PROV_F = '';
  var TYPE_F = '';
  var Q = '';
  var CHARTS = [];

  var TYPE_AR = {
    wd: 'سحب',
    dep: 'إيداع',
    trf: 'تحويل',
    transfer: 'تحويل',
    bill: 'فواتير',
    topup: 'شحن',
    cash: 'كاش',
    other: 'أخرى'
  };
  var PALETTE = ['#0f766e', '#2563eb', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#84cc16', '#f97316', '#64748b', '#ec4899'];
  var DAY_NAMES = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

  function nProv(p) { return (window.MDX && window.MDX.normProv) ? window.MDX.normProv(p) : (String(p || '').trim() || 'غير محدد'); }
  function nType(t) { return (window.MDX && window.MDX.normPtType) ? window.MDX.normPtType(t) : (t || 'other'); }
  function nPhone(p) {
    if (window.MDX && window.MDX.normPhone) return window.MDX.normPhone(p);
    var d = String(p || '').replace(/\D/g, '');
    return d.length >= 10 ? d.slice(-10) : d;
  }
  function typeLabel(k) {
    var nk = nType(k);
    return TYPE_AR[nk] || k || 'أخرى';
  }
  function n(x) { var v = +x; return isFinite(v) ? v : 0; }
  function r2(x) { return Math.round((n(x) + Number.EPSILON) * 100) / 100; }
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
  function sum(arr, fn) { var t = 0; (arr || []).forEach(function (x) { t += n(fn(x)); }); return t; }
  function sodTs(t) { var d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); }
  function dt(t) { if (!t) return '—'; try { return new Date(t).toLocaleDateString('en-GB'); } catch (e) { return '—'; } }
  function isDark() {
    try {
      var th = document.documentElement && document.documentElement.getAttribute('data-theme');
      if (th === 'dark') return true;
      if (th === 'light') return false;
      return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme:dark)').matches);
    } catch (e) { return false; }
  }
  function themeColors() {
    var dk = isDark();
    return {
      dark: dk,
      tx: dk ? '#e2e8f0' : '#1e293b',
      mut: dk ? '#94a3b8' : '#64748b',
      grid: dk ? 'rgba(148,163,184,0.16)' : 'rgba(15,23,42,0.08)',
      bg2: dk ? '#1e293b' : '#f1f5f9',
      heatEmpty: dk ? 'rgba(148,163,184,0.10)' : 'rgba(15,118,110,0.06)',
      heatBase: dk ? '#2dd4bf' : '#0f766e',
      heatLowTx: dk ? '#99f6e4' : '#065f46',
      heatHiTx: dk ? '#042f2e' : '#ffffff'
    };
  }
  function waHref(phone, text) {
    var ph = String(phone || '').replace(/\D/g, '').replace(/^0/, '20');
    return 'https://wa.me/' + (ph.length >= 11 ? ph : '') + '?text=' + encodeURIComponent(text || '');
  }
  function getCfg() {
    S.mgdEpayCfg = S.mgdEpayCfg || {};
    return Object.assign({ lowFeePct: 0.3 }, S.mgdEpayCfg);
  }
  function saveCfg(patch) {
    S.mgdEpayCfg = Object.assign(getCfg(), patch || {});
    try { if (typeof save === 'function') save(); } catch (e) {}
  }

  function liveWalBal(prov) {
    var fn = (typeof window !== 'undefined' && typeof window.walf === 'function') ? window.walf : (typeof walf === 'function' ? walf : null);
    if (fn) {
      try { return n(fn(prov)); } catch (e) {}
    }
    var arr = Array.isArray(S.wallets) ? S.wallets : [];
    var np = nProv(prov);
    for (var i = 0; i < arr.length; i++) {
      if (arr[i] && nProv(arr[i].name) === np) return n(arr[i].bal);
    }
    return 0;
  }

  function epMaps() {
    var byId = {}, byPhone = {}, byName = {}, dupName = {};
    var nAr = function (s) {
      if (window.MDX && window.MDX.normAr) return window.MDX.normAr(s);
      return String(s == null ? '' : s).replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim().toLowerCase();
    };
    (S.ep || []).forEach(function (e) {
      if (!e) return;
      if (e.id) byId[e.id] = e;
      var ph = nPhone(e.phone);
      if (ph && ph.length >= 8) byPhone[ph] = e;
      var nm = nAr(e.name);
      if (nm) { if (byName[nm] && byName[nm].id !== e.id) dupName[nm] = 1; else byName[nm] = e; }
    });
    return { byId: byId, byPhone: byPhone, byName: byName, dupName: dupName, nAr: nAr };
  }
  function resolveEp(x, maps) {
    if (!x) return null;
    if (x.pid && maps.byId[x.pid]) return maps.byId[x.pid];
    var ph = nPhone(x.phone);
    if (ph && ph.length >= 8 && maps.byPhone[ph]) return maps.byPhone[ph];
    var raw = String(x.pname || x.name || x.ref || x.cust || '').trim();
    if (raw && maps.nAr) {
      var nm = maps.nAr(raw);
      if (nm && maps.byName[nm] && !maps.dupName[nm]) return maps.byName[nm];
      var rph = nPhone(raw);
      if (rph && rph.length >= 8 && maps.byPhone[rph]) return maps.byPhone[rph];
    }
    return null;
  }
  function personKey(x, maps) {
    var ep = maps ? resolveEp(x, maps) : null;
    if (ep && ep.id) return 'id:' + ep.id;
    if (x && x.pid) return 'id:' + x.pid;
    var ph = nPhone(x && x.phone);
    if (ph && ph.length >= 8) return 'ph:' + ph;
    var nm = String((x && (x.pname || x.name || x.cust || x.ref)) || '').trim();
    return nm ? ('nm:' + (maps && maps.nAr ? maps.nAr(nm) : nm.toLowerCase())) : 'anon';
  }
  function personName(x, maps) {
    var ep = maps ? resolveEp(x, maps) : null;
    if (ep && ep.name) return ep.name;
    var nm = String((x && (x.pname || x.name || x.cust || x.ref)) || '').trim();
    if (nm) return nm;
    var ph = String((x && x.phone) || '').trim();
    return ph || 'عملية نقدية (بدون عميل)';
  }
  function profitPT(x) { return n(x.fee) - n(x.cost); }
  function amtPT(x) { return n(x.amt); }
  function isPendingPT(x) { return !!(x && x.pend && !x.credit && !x.transfer && !x.pendCashOut); }
  function isPendCashOutOpen(x) { return !!(x && x.pend && x.pendCashOut); }
  function isCreditPT(x) { return !!(x && x.credit); }

  function epInfoSafe(pid) {
    try { if (typeof epInfo === 'function') return epInfo(pid) || {}; } catch (e) {}
    var d = sum((S.epd || []).filter(function (x) { return x && x.pid === pid && x.dir !== 'out'; }), function (x) { return n(x.amt); });
    var dOut = sum((S.epd || []).filter(function (x) { return x && x.pid === pid && x.dir === 'out'; }), function (x) { return n(x.amt); });
    var p = sum((S.epp || []).filter(function (x) { return x && x.pid === pid; }), function (x) { return n(x.amt); });
    var mIn = sum((S.epm || []).filter(function (x) { return x && x.pid === pid && x.type === 'in' && !x.pending; }), function (x) { return n(x.amt); });
    var mOut = sum((S.epm || []).filter(function (x) { return x && x.pid === pid && x.type === 'out'; }), function (x) { return n(x.amt); });
    var mPend = sum((S.epm || []).filter(function (x) { return x && x.pid === pid && x.type === 'in' && x.pending; }), function (x) { return n(x.amt); });
    var ptCr = sum((S.pt || []).filter(function (x) { return x && x.pid === pid && x.credit; }), function (x) { return n(x.amt) + n(x.fee); });
    var ptTr = sum((S.pt || []).filter(function (x) { return x && x.pid === pid && x.transfer && !x.credit; }), function (x) { return Math.max(0, n(x.amt) - n(x.fee)); });
    var ptPo = sum((S.pt || []).filter(function (x) { return x && x.pid === pid && x.pendCashOut; }), function (x) { return n(x.amt); });
    var net = r2(d - dOut + ptCr + ptPo - ptTr - p - mIn + mOut);
    return { bal: Math.max(0, net), credit: Math.max(0, -net), net: net, pending: mPend, pendIn: 0, pendOut: 0, due: null, open: [] };
  }

  function range() {
    if (typeof window !== 'undefined' && window.mdxTime && typeof window.mdxTime.bounds === 'function') {
      var mt = window.mdxTime.bounds('epay');
      RANGE = mt.isAll ? 0 : mt.days;
      return { a: mt.a, b: mt.b, pa: mt.pa, pb: mt.pb, label: mt.label, mode: mt.mode };
    }
    var now = Date.now(), b = now + 1;
    var a = RANGE === 0 ? 0 : (now - RANGE * DAY);
    var len = RANGE === 0 ? 0 : RANGE * DAY;
    return { a: a, b: b, pa: RANGE === 0 ? 0 : (a - len), pb: a, label: RANGE === 0 ? 'كل الوقت' : ('آخر ' + RANGE + ' يوم') };
  }
  function inR(x, a, b) { var t = n(x && x.date); return t >= a && t < b; }

  function matchFilters(x, maps, qn) {
    if (PROV_F && nProv(x.prov) !== PROV_F) return false;
    if (TYPE_F && nType(x.type || x.kind) !== TYPE_F) return false;
    if (qn) {
      var nm = personName(x, maps).toLowerCase();
      var ep = resolveEp(x, maps);
      var ph = String((ep && ep.phone) || x.phone || x.ref || '').toLowerCase();
      if (nm.indexOf(qn) < 0 && ph.indexOf(qn) < 0) return false;
    }
    return true;
  }

  function filterPts(a, b, applyFilters, ignoreDate) {
    var maps = epMaps();
    var qn = Q.trim().toLowerCase();
    return (S.pt || []).filter(function (x) {
      if (!x) return false;
      if (x.type === 'trin' || x.type === 'tout') return false;
      if (!ignoreDate && !(typeof window !== 'undefined' && window.mdxTime ? window.mdxTime.bounds('epay').isAll : RANGE === 0) && !inR(x, a, b)) return false;
      if (applyFilters && !matchFilters(x, maps, qn)) return false;
      return true;
    });
  }

  function deltaBadge(cur, prev) {
    if (RANGE === 0 || !prev) return '';
    var d = ((cur - prev) / Math.max(Math.abs(prev), 1)) * 100;
    var cls = d >= 0 ? 'ok' : 'bad';
    return ' <small class="' + cls + '">' + (d >= 0 ? '▲' : '▼') + pct(Math.abs(d)) + '</small>';
  }

  function table(headers, rows, emptyMsg) {
    if (!rows.length) return '<div class="mut" style="padding:10px 0">📭 ' + esc2(emptyMsg || 'لا توجد بيانات مطابقة.') + '</div>';
    return '<div class="tw"><table><thead><tr>' +
      headers.map(function (h) { return '<th>' + h + '</th>'; }).join('') +
      '</tr></thead><tbody>' + rows.map(function (r) {
        return '<tr>' + r.map(function (c) { return '<td>' + c + '</td>'; }).join('') + '</tr>';
      }).join('') + '</tbody></table></div>';
  }

  function kpi(label, val, sub, cls, border) {
    var st = border ? ' style="border-top:3px solid ' + border + '"' : '';
    return '<div class="stat"' + st + '><small>' + esc2(label) + '</small><b class="' + (cls || '') + '">' + val + '</b>' + (sub ? '<div class="mut" style="font-size:10.5px;margin-top:3px;line-height:1.45">' + sub + '</div>' : '') + '</div>';
  }

  function custLink(p) {
    var nm = esc2(p.name || 'عميل غير مسجل');
    if (p.pid) {
      return '<button type="button" class="ep-clink" data-epdetail="' + esc2(p.pid) + '" style="background:none;border:0;padding:0;margin:0;color:var(--pri);font-weight:700;cursor:pointer;text-align:right;font-family:inherit;font-size:inherit">' + nm + ' ↗</button>';
    }
    return '<b>' + nm + '</b>';
  }

  function chartBox(id, height) {
    return '<div style="position:relative;height:' + (height || 245) + 'px;width:100%;max-width:100%;min-width:0"><canvas id="' + id + '"></canvas></div>';
  }

  function getQuadInfo(q) {
    if (q === 'star') return { key: 'star', label: '⭐ نجم', color: '#10b981', desc: 'حجم كبير وهامش أعلى من المتوسط' };
    if (q === 'cow') return { key: 'cow', label: '🐄 حجم بلا هامش', color: '#f59e0b', desc: 'حجم كبير لكن هامشه أقل من المتوسط — راجع العمولة' };
    if (q === 'small') return { key: 'small', label: '✅ صغير مربح', color: '#3b82f6', desc: 'ربح موجب وحجم صغير — فرصة تنمية' };
    return { key: 'risk', label: '⚠️ خطر', color: '#ef4444', desc: 'صافي ربح سالب — ارفع التسعير أو أوقفه' };
  }

  function analyze() {
    var R = range();
    var cfg = getCfg();
    var maps = epMaps();
    var now = Date.now();
    var cur = filterPts(R.a, R.b, true, false);
    var prev = RANGE === 0 ? [] : filterPts(R.pa, R.pb, true, false);
    var allFiltered = filterPts(0, now + 1, true, true);

    var amt = sum(cur, amtPT), fee = sum(cur, function (x) { return n(x.fee); }), cost = sum(cur, function (x) { return n(x.cost); });
    var profit = fee - cost;
    var pAmt = sum(prev, amtPT), pFee = sum(prev, function (x) { return n(x.fee); }), pCost = sum(prev, function (x) { return n(x.cost); });
    var pProfit = pFee - pCost;
    var feeRate = amt > 0 ? (fee / amt) * 100 : 0;
    var pFeeRate = pAmt > 0 ? (pFee / pAmt) * 100 : 0;
    var marginRate = amt > 0 ? (profit / amt) * 100 : 0;

    var pendingList = cur.filter(function (x) { return isPendingPT(x) || isPendCashOutOpen(x); });
    var pendingAmt = sum(pendingList, function (x) { return amtPT(x) + (x.pendCashOut ? 0 : n(x.fee)); });
    var creditAmt = sum(cur.filter(isCreditPT), function (x) { return amtPT(x) + n(x.fee); });

    // Group by person
    var pMap = {};
    cur.forEach(function (x) {
      var ep = resolveEp(x, maps);
      var k = personKey(x, maps);
      if (!pMap[k]) {
        var pid = (ep && ep.id) || x.pid || '';
        var inf = pid ? epInfoSafe(pid) : { net: 0, bal: 0, credit: 0, pending: 0, pendIn: 0, pendOut: 0 };
        pMap[k] = {
          key: k, pid: pid, name: personName(x, maps),
          phone: (ep && ep.phone) || x.phone || '',
          n: 0, amt: 0, fee: 0, cost: 0, profit: 0,
          pending: n(inf.pending) + n(inf.pendIn),
          credit: Math.max(0, n(inf.net)),
          last: 0, types: {}
        };
      }
      var o = pMap[k];
      o.n++; o.amt += amtPT(x); o.fee += n(x.fee); o.cost += n(x.cost); o.profit += profitPT(x);
      o.last = Math.max(o.last, n(x.date));
      var tk = nType(x.type || x.kind);
      o.types[tk] = (o.types[tk] || 0) + 1;
    });
    var persons = Object.keys(pMap).map(function (k) {
      var o = pMap[k];
      o.margin = o.amt > 0 ? (o.profit / o.amt) * 100 : 0;
      o.per1k = o.amt > 0 ? (o.profit / o.amt) * 1000 : 0;
      o.typeKeys = Object.keys(o.types);
      o.kinds = o.typeKeys.length;
      return o;
    });

    // Quadrant classification (Volume × Profit Matrix)
    var avgAmt = persons.length ? (amt / persons.length) : 0;
    persons.forEach(function (p) {
      if (p.profit < 0) p.quad = 'risk';
      else if (p.amt >= avgAmt && p.margin >= marginRate) p.quad = 'star';
      else if (p.amt >= avgAmt) p.quad = 'cow';
      else p.quad = 'small';
    });
    var quadCounts = { star: 0, cow: 0, small: 0, risk: 0 };
    persons.forEach(function (p) { quadCounts[p.quad] = (quadCounts[p.quad] || 0) + 1; });

    // Pareto 80/20 (Profit Concentration)
    var sortedProfit = persons.filter(function (p) { return p.profit > 0; }).sort(function (a, b) { return b.profit - a.profit; });
    var profitPos = sum(sortedProfit, function (p) { return p.profit; });
    var cum = 0, count80 = 0, found80 = false;
    var pareto = sortedProfit.map(function (p) {
      cum += p.profit;
      var share = profitPos > 0 ? (p.profit / profitPos) * 100 : 0;
      var cumPct = profitPos > 0 ? (cum / profitPos) * 100 : 0;
      if (!found80) { count80++; if (cumPct >= 80) found80 = true; }
      return { name: p.name, pid: p.pid, profit: r2(p.profit), share: share, cumPct: cumPct };
    });
    var top1Share = pareto.length ? pareto[0].share : 0;
    var top3Share = pareto.slice(0, 3).reduce(function (a, b) { return a + b.share; }, 0);

    // New vs Returning customers (Retention)
    var beforeSet = {};
    if (RANGE !== 0) {
      (S.pt || []).forEach(function (x) {
        if (x && n(x.date) < R.a) beforeSet[personKey(x, maps)] = true;
      });
    } else {
      persons.forEach(function (p) { if (p.n >= 2) beforeSet[p.key] = true; });
    }
    var newCount = 0, retCount = 0, newProfit = 0, retProfit = 0;
    persons.forEach(function (p) {
      if (beforeSet[p.key]) { retCount++; retProfit += p.profit; }
      else { newCount++; newProfit += p.profit; }
    });
    var retRate = (newCount + retCount) > 0 ? (retCount / (newCount + retCount)) * 100 : 0;

    // Cross-sell: Service Dispersion
    var crossMap = { wd: 0, dep: 0, trf: 0, bill: 0, topup: 0, other: 0, multi: 0 };
    var singleServiceVips = [];
    persons.forEach(function (p) {
      if (p.kinds >= 2) {
        crossMap.multi++;
      } else {
        var only = p.typeKeys[0] || 'other';
        crossMap[crossMap[only] != null ? only : 'other']++;
        singleServiceVips.push({
          pid: p.pid, name: p.name, phone: p.phone, n: p.n, amt: p.amt, profit: p.profit,
          onlyType: only, onlyLabel: typeLabel(only),
          suggest: only === 'wd' ? 'إيداع أو دفع فواتير' : (only === 'dep' ? 'سحب كاش أو فواتير' : (only === 'trf' ? 'فواتير أو شحن رصيد' : 'تحويل أو سحب كاش'))
        });
      }
    });
    singleServiceVips.sort(function (a, b) { return b.amt - a.amt; });
    var crossRows = [
      { key: 'wd', name: 'سحب فقط', n: crossMap.wd, color: '#2563eb' },
      { key: 'dep', name: 'إيداع فقط', n: crossMap.dep, color: '#0f766e' },
      { key: 'trf', name: 'تحويل فقط', n: crossMap.trf, color: '#8b5cf6' },
      { key: 'bill', name: 'فواتير فقط', n: crossMap.bill, color: '#f59e0b' },
      { key: 'topup', name: 'شحن فقط', n: crossMap.topup, color: '#06b6d4' },
      { key: 'multi', name: 'متعدد الخدمات ⭐', n: crossMap.multi, color: '#10b981' }
    ];
    if (crossMap.other > 0) crossRows.push({ key: 'other', name: 'أخرى فقط', n: crossMap.other, color: '#64748b' });
    var multiRate = persons.length ? (crossMap.multi / persons.length) * 100 : 0;

    // All providers list
    var allProvsMap = {};
    try { (typeof PV !== 'undefined' && PV || []).forEach(function (p) { if (p) allProvsMap[nProv(p)] = 1; }); } catch (e) {}
    (S.pt || []).forEach(function (x) { if (x && x.prov) allProvsMap[nProv(x.prov)] = 1; });
    var allProvs = Object.keys(allProvsMap);

    // Reconciliation shortages by provider (S.wr)
    var wrByProv = {};
    (S.wr || []).forEach(function (w) {
      if (!w) return;
      if (RANGE !== 0 && !inR(w, R.a, R.b)) return;
      var p = nProv(w.prov);
      if (!wrByProv[p]) wrByProv[p] = { prov: p, n: 0, diff: 0, shortage: 0, excess: 0, last: 0 };
      var o = wrByProv[p];
      o.n++; o.diff += n(w.diff);
      if (n(w.diff) < 0) o.shortage += n(w.diff);
      if (n(w.diff) > 0) o.excess += n(w.diff);
      o.last = Math.max(o.last, n(w.date));
    });
    var wrRows = Object.keys(wrByProv).map(function (k) { return wrByProv[k]; }).sort(function (a, b) { return Math.abs(b.shortage) - Math.abs(a.shortage); });
    var totalShortage = sum(wrRows, function (w) { return w.shortage; });

    // By provider (including net profit AFTER shortage!)
    var byProv = {};
    cur.forEach(function (x) {
      var p = nProv(x.prov);
      if (!byProv[p]) byProv[p] = { prov: p, n: 0, amt: 0, fee: 0, cost: 0, profit: 0 };
      var o = byProv[p];
      o.n++; o.amt += amtPT(x); o.fee += n(x.fee); o.cost += n(x.cost); o.profit += profitPT(x);
    });
    var provRows = Object.keys(byProv).map(function (k) {
      var o = byProv[k];
      o.margin = o.amt > 0 ? (o.profit / o.amt) * 100 : 0;
      o.per1k = o.amt > 0 ? (o.profit / o.amt) * 1000 : 0;
      o.shortage = wrByProv[k] ? wrByProv[k].shortage : 0;
      o.netAfterShortage = o.profit + o.shortage;
      return o;
    }).sort(function (a, b) { return b.netAfterShortage - a.netAfterShortage; });

    // Actual vs target fee rate (S.rt with normalized provider key)
    var rtNorm = {};
    try {
      var rawRt = S.rt || {};
      Object.keys(rawRt).forEach(function (k) { rtNorm[nProv(k)] = n(rawRt[k]); });
    } catch (e) {}
    var rateRows = provRows.map(function (p) {
      var actual = p.amt > 0 ? (p.fee / p.amt) * 100 : 0;
      var target = n(rtNorm[p.prov]);
      return { prov: p.prov, actual: actual, target: target, diff: target > 0 ? (actual - target) : null, amt: p.amt, fee: p.fee, profit: p.profit };
    }).sort(function (a, b) { return b.amt - a.amt; });

    // By type (Arabic labels!)
    var byType = {};
    cur.forEach(function (x) {
      var t = nType(x.type || x.kind);
      if (!byType[t]) byType[t] = { type: t, label: typeLabel(t), n: 0, amt: 0, fee: 0, cost: 0, profit: 0 };
      var o = byType[t];
      o.n++; o.amt += amtPT(x); o.fee += n(x.fee); o.cost += n(x.cost); o.profit += profitPT(x);
    });
    var typeRows = Object.keys(byType).map(function (k) {
      var o = byType[k];
      o.margin = o.amt > 0 ? (o.profit / o.amt) * 100 : 0;
      o.per1k = o.amt > 0 ? (o.profit / o.amt) * 1000 : 0;
      return o;
    }).sort(function (a, b) { return b.profit - a.profit; });

    // 12-Month Trend (always last 12 calendar months, respecting provider/type/search filters)
    var months12 = [];
    for (var mi = 11; mi >= 0; mi--) {
      var dtm = new Date();
      dtm.setDate(1); dtm.setHours(0, 0, 0, 0);
      dtm.setMonth(dtm.getMonth() - mi);
      var ma = dtm.getTime();
      var mb = new Date(dtm.getFullYear(), dtm.getMonth() + 1, 1).getTime();
      var mList = allFiltered.filter(function (x) { var t = n(x.date); return t >= ma && t < mb; });
      var mAmt = sum(mList, amtPT), mFee = sum(mList, function (x) { return n(x.fee); }), mCost = sum(mList, function (x) { return n(x.cost); });
      var mProf = mFee - mCost;
      var mm = dtm.getMonth() + 1;
      months12.push({
        label: (mm < 10 ? '0' + mm : '' + mm) + '/' + String(dtm.getFullYear()).slice(-2),
        n: mList.length, amt: r2(mAmt), fee: r2(mFee), cost: r2(mCost), profit: r2(mProf),
        margin: mAmt > 0 ? (mProf / mAmt) * 100 : 0, mom: null
      });
    }
    for (var mj = 1; mj < months12.length; mj++) {
      var prevM = months12[mj - 1].profit;
      if (Math.abs(prevM) > 0.01) months12[mj].mom = ((months12[mj].profit - prevM) / Math.abs(prevM)) * 100;
    }

    // Peak Hours & Days Heatmap
    var heat = {};
    var maxHeat = 0, offHours = 0;
    cur.forEach(function (x) {
      var t = n(x.date);
      if (!t) return;
      var d = new Date(t);
      var hr = d.getHours();
      if (hr < 8) offHours++;
      var k = d.getDay() + '-' + hr;
      heat[k] = (heat[k] || 0) + 1;
      if (heat[k] > maxHeat) maxHeat = heat[k];
    });
    var peak = { day: '—', hour: '—', n: 0 };
    Object.keys(heat).forEach(function (k) {
      if (heat[k] > peak.n) {
        var ps = k.split('-');
        peak = { day: DAY_NAMES[+ps[0]] || '—', hour: (+ps[1] < 10 ? '0' + ps[1] : ps[1]) + ':00', n: heat[k] };
      }
    });
    var dayAgg = DAY_NAMES.map(function (nm, di) {
      var dList = cur.filter(function (x) { return n(x.date) && new Date(n(x.date)).getDay() === di; });
      return { name: nm, n: dList.length, amt: sum(dList, amtPT), profit: sum(dList, profitPT) };
    });
    var bestDay = dayAgg.slice().sort(function (a, b) { return b.profit - a.profit; })[0] || { name: '—', profit: 0 };
    var quietDay = dayAgg.slice().sort(function (a, b) { return a.n - b.n; })[0] || { name: '—', n: 0 };

    // Wallet limits + live balance (fixed walf!) + turnover / efficiency
    var s0 = sodTs(now), elapsedHrs = Math.max(0.5, (now - s0) / 3600000);
    var ms = new Date(now); ms.setDate(1); ms.setHours(0, 0, 0, 0);
    var periodDays = RANGE === 0 ? 30 : RANGE;
    var walRows = allProvs.map(function (v) {
      var lim = {};
      if (S.wlim) {
        if (S.wlim[v]) lim = S.wlim[v];
        else {
          Object.keys(S.wlim).forEach(function (lk) { if (nProv(lk) === v) lim = S.wlim[lk] || lim; });
        }
      }
      var wlx = (S.wlimits && (S.wlimits[v] || null)) || {};
      if (!Object.keys(wlx).length && S.wlimits) {
        Object.keys(S.wlimits).forEach(function (lk) { if (nProv(lk) === v) wlx = S.wlimits[lk] || wlx; });
      }
      var inLimD = n(lim.inD || lim.d || lim.ld || wlx.maxIn), outLimD = n(lim.outD || lim.d || lim.ld || wlx.maxOut);
      var inLimM = n(lim.inM || lim.m || lim.lm), outLimM = n(lim.outM || lim.m || lim.lm);
      if (inLimM > 0 && inLimD > inLimM) { var _ti = inLimD; inLimD = inLimM; inLimM = _ti; }
      if (outLimM > 0 && outLimD > outLimM) { var _to = outLimD; outLimD = outLimM; outLimM = _to; }
      var dLim = Math.max(inLimD, outLimD), mLim = Math.max(inLimM, outLimM);
      var isInOp = function (x) { var tk = nType(x.type || x.kind); return tk === 'wd' || tk === 'trin'; };
      var ptDay = (S.pt || []).filter(function (x) { return x && nProv(x.prov) === v && n(x.date) >= s0; });
      var ptMon = (S.pt || []).filter(function (x) { return x && nProv(x.prov) === v && n(x.date) >= ms.getTime(); });
      var usedInD = sum(ptDay.filter(isInOp), amtPT), usedOutD = sum(ptDay.filter(function (x) { return !isInOp(x); }), amtPT);
      var usedInM = sum(ptMon.filter(isInOp), amtPT), usedOutM = sum(ptMon.filter(function (x) { return !isInOp(x); }), amtPT);
      var usedD = usedInD + usedOutD, usedM = usedInM + usedOutM;
      var inHrs = (inLimD > 0 && usedInD > 0 && usedInD < inLimD) ? ((inLimD - usedInD) / (usedInD / elapsedHrs)) : null;
      var outHrs = (outLimD > 0 && usedOutD > 0 && usedOutD < outLimD) ? ((outLimD - usedOutD) / (usedOutD / elapsedHrs)) : null;
      var hrsLeft = (inHrs != null && outHrs != null) ? Math.min(inHrs, outHrs) : (inHrs != null ? inHrs : outHrs);
      var bal = liveWalBal(v);
      var pRow = byProv[v] || { amt: 0, profit: 0, n: 0 };
      var absBal = Math.abs(bal);
      var turnover = absBal > 0 ? (pRow.amt / absBal) : 0;
      var profitPer1kBal = absBal > 0 ? (pRow.profit / absBal) * 1000 : 0;
      var idleScore = (bal > 0 && pRow.amt < bal * 0.25) ? 'راكد' : (turnover >= 2 ? 'ممتاز' : (pRow.n > 0 ? 'متوازن' : 'بلا حركة'));
      return {
        prov: v, bal: bal, usedD: usedD, dLim: dLim, pctD: dLim > 0 ? (usedD / dLim) * 100 : 0,
        usedInD: usedInD, inLimD: inLimD, pctInD: inLimD > 0 ? (usedInD / inLimD) * 100 : 0,
        usedOutD: usedOutD, outLimD: outLimD, pctOutD: outLimD > 0 ? (usedOutD / outLimD) * 100 : 0,
        usedInM: usedInM, inLimM: inLimM, pctInM: inLimM > 0 ? (usedInM / inLimM) * 100 : 0,
        usedOutM: usedOutM, outLimM: outLimM, pctOutM: outLimM > 0 ? (usedOutM / outLimM) * 100 : 0,
        usedM: usedM, mLim: mLim, pctM: mLim > 0 ? (usedM / mLim) * 100 : 0, hrsLeft: hrsLeft,
        pAmt: pRow.amt, pProfit: pRow.profit, pCount: pRow.n, turnover: turnover,
        profitPer1kBal: profitPer1kBal, idleScore: idleScore, periodDays: periodDays
      };
    });

    // Low-fee txns using configurable threshold
    var lowFee = cur.filter(function (x) {
      var a = amtPT(x);
      return a > 0 && ((n(x.fee) / a) * 100) < n(cfg.lowFeePct);
    }).sort(function (a, b) { return (n(a.fee) / Math.max(1, amtPT(a))) - (n(b.fee) / Math.max(1, amtPT(b))); }).slice(0, 10);

    // Debtors, Payables, Pending, DSO & Aging
    var epAll = (S.ep || []).map(function (e) {
      var inf = epInfoSafe(e.id);
      var net = n(inf.net);
      var pend = n(inf.pending) + n(inf.pendIn) + n(inf.pendOut);
      var exposure = Math.max(0, net) + n(inf.pending) + n(inf.pendIn);
      return {
        id: e.id, name: e.name || '—', phone: e.phone || '',
        net: net, bal: Math.max(0, net), payable: Math.max(0, -net),
        pend: pend, pendIn: n(inf.pending) + n(inf.pendIn), exposure: exposure,
        due: inf.due || null, open: Array.isArray(inf.open) ? inf.open : []
      };
    });
    var dueList = epAll.filter(function (x) { return x.exposure > 0; }).sort(function (a, b) { return b.exposure - a.exposure; });
    var totalDue = sum(epAll, function (x) { return x.bal; });
    var totalPayable = sum(epAll, function (x) { return x.payable; });
    var totalPendEP = sum(epAll, function (x) { return x.pend; });

    // DSO Aging buckets from open entries (fallback to customer due date or last debt date)
    var aging = [
      { label: '0-7 يوم', amt: 0, count: 0, color: '#10b981' },
      { label: '8-30 يوم', amt: 0, count: 0, color: '#3b82f6' },
      { label: '31-60 يوم', amt: 0, count: 0, color: '#f59e0b' },
      { label: '+60 يوم', amt: 0, count: 0, color: '#ef4444' }
    ];
    epAll.forEach(function (p) {
      if (p.bal <= 0) return;
      if (p.open.length) {
        p.open.forEach(function (o) {
          var amtO = n(o.left);
          if (amtO <= 0) return;
          var refT = n(o.t) || n(o.due) || now;
          var age = Math.max(0, Math.floor((now - refT) / DAY));
          var bi = age <= 7 ? 0 : age <= 30 ? 1 : age <= 60 ? 2 : 3;
          aging[bi].amt += amtO;
          aging[bi].count++;
        });
      } else {
        var age2 = p.due ? Math.max(0, Math.floor((now - n(p.due)) / DAY)) : 0;
        var bi2 = age2 <= 7 ? 0 : age2 <= 30 ? 1 : age2 <= 60 ? 2 : 3;
        aging[bi2].amt += p.bal;
        aging[bi2].count++;
      }
    });

    // DSO days to collect
    var paidMovs = [];
    (S.epp || []).forEach(function (x) { if (x && x.pid) paidMovs.push({ pid: x.pid, t: n(x.date) }); });
    (S.epm || []).forEach(function (x) { if (x && x.pid && x.type === 'in' && !x.pending) paidMovs.push({ pid: x.pid, t: n(x.date) }); });
    var dsoSamples = [];
    epAll.forEach(function (p) {
      var debtDates = [];
      (S.pt || []).forEach(function (x) { if (x && x.pid === p.id && (x.credit || x.pendCashOut)) debtDates.push(n(x.date)); });
      (S.epd || []).forEach(function (x) { if (x && x.pid === p.id && x.dir !== 'out' && n(x.amt) > 0) debtDates.push(n(x.date)); });
      var payDates = paidMovs.filter(function (x) { return x.pid === p.id && x.t > 0; }).map(function (x) { return x.t; }).sort(function (a, b) { return a - b; });
      if (debtDates.length && payDates.length) {
        var lastDebt = Math.max.apply(null, debtDates);
        var lastPay = payDates[payDates.length - 1];
        if (lastPay >= lastDebt) dsoSamples.push((lastPay - lastDebt) / DAY);
        else {
          var firstDebt = Math.min.apply(null, debtDates);
          var matchPay = payDates.find(function (t) { return t >= firstDebt; });
          if (matchPay != null) dsoSamples.push((matchPay - firstDebt) / DAY);
        }
      }
    });
    var avgDso = dsoSamples.length ? (sum(dsoSamples, function (x) { return x; }) / dsoSamples.length) : null;

    // Profitable but Liquidity Risk
    var riskList = epAll.map(function (p) {
      var per = persons.find(function (x) { return x.pid === p.id; });
      return {
        pid: p.id, name: p.name, phone: p.phone,
        profit: per ? per.profit : 0, exposure: p.exposure,
        bal: p.bal, pend: p.pendIn, openCount: p.open.length
      };
    }).filter(function (x) { return x.profit > 0 && x.exposure > 0; })
      .sort(function (a, b) { return b.exposure - a.exposure; }).slice(0, 10);

    // Watchlist: big today + old pending (+2 days)
    var bigToday = (S.pt || []).filter(function (x) { return x && n(x.date) >= s0; })
      .sort(function (a, b) { return amtPT(b) - amtPT(a); }).slice(0, 5);
    var pendingOld = (S.pt || []).filter(function (x) {
      return x && (isPendingPT(x) || isPendCashOutOpen(x)) && ((now - n(x.date)) >= 2 * DAY);
    }).sort(function (a, b) { return n(a.date) - n(b.date); }).slice(0, 10);

    // Shop cross-sell opportunity (e-pay customers not in S.customers)
    var shopPhones = {};
    (S.customers || []).forEach(function (c) { var ph = nPhone(c && c.phone); if (ph) shopPhones[ph] = 1; });
    var crossSell = persons.filter(function (p) {
      var ph = nPhone(p.phone);
      return p.n >= 2 && (!ph || !shopPhones[ph]);
    }).sort(function (a, b) { return b.amt - a.amt; }).slice(0, 8);

    return {
      R: R, cfg: cfg, cur: cur, amt: amt, fee: fee, cost: cost, profit: profit,
      pAmt: pAmt, pProfit: pProfit, feeRate: feeRate, pFeeRate: pFeeRate, marginRate: marginRate,
      pendingAmt: pendingAmt, creditAmt: creditAmt, pendingList: pendingList, pendingOld: pendingOld,
      bigToday: bigToday, persons: persons, avgAmt: avgAmt, quadCounts: quadCounts,
      pareto: pareto, profitPos: profitPos, count80: count80, top1Share: top1Share, top3Share: top3Share,
      newCount: newCount, retCount: retCount, newProfit: newProfit, retProfit: retProfit, retRate: retRate,
      crossRows: crossRows, singleServiceVips: singleServiceVips.slice(0, 10), multiRate: multiRate,
      allProvs: allProvs, provRows: provRows, rateRows: rateRows, typeRows: typeRows,
      months12: months12, heat: heat, maxHeat: maxHeat, peak: peak, offHours: offHours,
      dayAgg: dayAgg, bestDay: bestDay, quietDay: quietDay,
      walRows: walRows, wrRows: wrRows, totalShortage: totalShortage,
      lowFee: lowFee, dueList: dueList, totalDue: totalDue, totalPayable: totalPayable,
      totalPendEP: totalPendEP, aging: aging, avgDso: avgDso, dsoSamples: dsoSamples,
      riskList: riskList, crossSell: crossSell, maps: maps
    };
  }

  function heatGridSvg(heat, maxHeat) {
    var tc = themeColors();
    var hs = []; for (var h = 8; h <= 23; h++) hs.push(h);
    var denom = Math.max(1, maxHeat);
    var cell = 24, gap = 3, left = 62, top = 22;
    var W = left + hs.length * (cell + gap) + 6;
    var H = top + DAY_NAMES.length * (cell + gap) + 6;
    var out = '';
    DAY_NAMES.forEach(function (name, di) {
      out += '<text x="' + (left - 8) + '" y="' + (top + di * (cell + gap) + 16) + '" text-anchor="end" font-size="10.5" fill="' + tc.mut + '">' + esc2(name) + '</text>';
      hs.forEach(function (hr, hi) {
        var v = heat[di + '-' + hr] || 0;
        var alpha = v <= 0 ? 0 : (0.20 + 0.80 * (v / denom));
        var x = left + hi * (cell + gap), y = top + di * (cell + gap);
        var fill = v <= 0 ? tc.heatEmpty : tc.heatBase;
        var fop = v <= 0 ? '1' : alpha.toFixed(2);
        out += '<rect x="' + x + '" y="' + y + '" width="' + cell + '" height="' + cell + '" rx="5" fill="' + fill + '" fill-opacity="' + fop + '"><title>' + esc2(name) + ' — الساعة ' + hr + ':00 (' + ar(v) + ' عملية)</title></rect>';
        if (v > 0) {
          out += '<text x="' + (x + cell / 2) + '" y="' + (y + 15.5) + '" text-anchor="middle" font-size="9.5" font-weight="700" fill="' + (alpha > 0.55 ? tc.heatHiTx : tc.heatLowTx) + '">' + ar(v) + '</text>';
        }
      });
    });
    var xlabels = hs.map(function (hr, hi) {
      return '<text x="' + (left + hi * (cell + gap) + cell / 2) + '" y="13" text-anchor="middle" font-size="9.5" fill="' + tc.mut + '">' + hr + '</text>';
    }).join('');
    var legend = '<div style="display:flex;gap:6px;align-items:center;justify-content:center;flex-wrap:wrap;font-size:11px;color:var(--mut);margin-top:8px"><span>هادئ</span>' +
      [0.08, 0.28, 0.52, 0.76, 1].map(function (op, i) {
        return '<span style="width:14px;height:14px;border-radius:3px;display:inline-block;background:' + (i === 0 ? tc.heatEmpty : tc.heatBase) + ';opacity:' + (i === 0 ? 1 : op) + '"></span>';
      }).join('') + '<span>ذروة (' + ar(maxHeat) + ' عملية)</span></div>';
    return '<div style="overflow-x:auto;padding-bottom:4px"><svg direction="ltr" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" style="direction:ltr;min-width:440px;max-width:100%;height:auto;display:block;margin:0 auto">' + xlabels + out + '</svg></div>' + legend;
  }

  function renderSummary(A) {
    var netAfterAll = A.profit + A.totalShortage;
    var h = '<div class="grid">' +
      kpi('صافي ربح الدفع', money(A.profit) + deltaBadge(A.profit, A.pProfit), 'عمولة ' + money(A.fee) + ' − تكلفة ' + money(A.cost) + (A.totalShortage < 0 ? ' · بعد العجز: ' + money(netAfterAll) : ''), A.profit >= 0 ? 'ok' : 'bad', A.profit >= 0 ? '#10b981' : '#ef4444') +
      kpi('حجم الحركة', money(A.amt) + deltaBadge(A.amt, A.pAmt), ar(A.cur.length) + ' عملية · متوسط ' + money(A.cur.length ? A.amt / A.cur.length : 0), '', '#2563eb') +
      kpi('هامش العمولة', pct(A.marginRate), 'عمولة ' + pct(A.feeRate) + deltaBadge(A.feeRate, A.pFeeRate) + ' · ربح/1000ج: ' + money(A.amt > 0 ? A.profit / A.amt * 1000 : 0), A.marginRate >= 0.5 ? 'ok' : 'warn', '#0f766e') +
      kpi('معلّق / آجل بالفترة', money(A.pendingAmt + A.creditAmt), 'معلّق ' + money(A.pendingAmt) + ' · آجل ' + money(A.creditAmt), (A.pendingAmt + A.creditAmt) > 0 ? 'warn' : 'ok', '#f59e0b') +
      kpi('مستحقات مفتوحة (لنا)', money(A.totalDue), 'علينا ' + money(A.totalPayable) + ' · معلّق ' + money(A.totalPendEP), A.totalDue > 0 ? 'bad' : 'ok', '#ef4444') +
      kpi('تركّز أعلى عميل', pct(A.top1Share), A.pareto[0] ? esc2(A.pareto[0].name) : '—', A.top1Share > 40 ? 'bad' : 'ok', A.top1Share > 40 ? '#ef4444' : '#8b5cf6') +
      '</div>';

    h += '<div class="card"><b>🏦 أداء المزودين (صافي الربح قبل وبعد عجز التسوية)</b>' +
      chartBox('epProvBar', 220) +
      '<div style="margin-top:10px">' +
      table(['المزود', 'عدد', 'الحركة', 'عمولة', 'تكلفة', 'عجز تسوية', 'صافي حقيقي', 'هامش%', 'ربح/1000ج'], A.provRows.map(function (p) {
        return ['<b>' + esc2(p.prov) + '</b>', ar(p.n), money(p.amt), money(p.fee), money(p.cost),
          p.shortage < 0 ? '<span class="bad">' + money(p.shortage) + '</span>' : '0',
          '<b class="' + (p.netAfterShortage >= 0 ? 'ok' : 'bad') + '">' + money(p.netAfterShortage) + '</b>',
          pct(p.margin), money(p.per1k)];
      })) + '</div></div>';

    h += '<div class="card" style="border-right:4px solid #2563eb"><b>🧩 الربح حسب نوع العملية (سحب / إيداع / تحويل / فواتير / شحن)</b>' +
      '<div class="mut" style="font-size:11.5px;margin:4px 0 10px">يقارن حصة حجم الحركة (دائرة) مقابل صافي الربح الفعلي لكل خدمة (أعمدة).</div>' +
      '<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px">' +
      '<div style="min-width:0"><small class="mut" style="display:block;margin-bottom:4px;font-weight:700">توزيع حجم الحركة حسب الخدمة</small>' + chartBox('epTypeDonut', 225) + '</div>' +
      '<div style="min-width:0"><small class="mut" style="display:block;margin-bottom:4px;font-weight:700">صافي الربح حسب الخدمة (ج)</small>' + chartBox('epTypeBar', 225) + '</div>' +
      '</div>' +
      '<div style="margin-top:10px">' +
      table(['الخدمة', 'عدد', 'الحركة', 'عمولة', 'تكلفة', 'صافي الربح', 'هامش%', 'ربح/1000ج'], A.typeRows.map(function (t) {
        return ['<b>' + esc2(t.label) + '</b>', ar(t.n), money(t.amt), money(t.fee), money(t.cost),
          '<b class="' + (t.profit >= 0 ? 'ok' : 'bad') + '">' + money(t.profit) + '</b>',
          pct(t.margin), money(t.per1k)];
      })) + '</div></div>';

    if (A.lowFee.length) {
      h += '<div class="card" style="border-right:4px solid #f59e0b"><b>⚠️ عمليات بعمولة منخفضة (&lt; ' + pct(A.cfg.lowFeePct) + ')</b>' +
        table(['التاريخ', 'المزود', 'العميل', 'المبلغ', 'العمولة', 'النسبة'], A.lowFee.map(function (x) {
          var rate = amtPT(x) > 0 ? (n(x.fee) / amtPT(x)) * 100 : 0;
          return [dt(x.date), esc2(nProv(x.prov)), esc2(personName(x, A.maps)), money(x.amt), money(x.fee), '<span class="bad">' + pct(rate) + '</span>'];
        })) + '</div>';
    }
    return h;
  }

  function renderTrends(A) {
    var total12Profit = sum(A.months12, function (m) { return m.profit; });
    var total12Amt = sum(A.months12, function (m) { return m.amt; });
    var bestM = A.months12.slice().sort(function (a, b) { return b.profit - a.profit; })[0] || { label: '—', profit: 0 };
    var lastM = A.months12[A.months12.length - 1] || { mom: null, profit: 0, label: '—' };

    var h = '<div class="card" style="border-right:4px solid #0f766e"><b>📈 اتجاه خدمة الدفع — آخر 12 شهر</b>' +
      '<div class="mut" style="font-size:11.5px;margin:4px 0 8px">يعرض آخر 12 شهراً كاملة (تستجيب لفلاتر المزود والخدمة والبحث). اضغط على أي اسم في المفتاح لإخفائه أو إظهاره.</div>' +
      '<div class="grid" style="margin-bottom:10px">' +
      kpi('إجمالي ربح 12 شهر', money(total12Profit), 'حجم الحركة ' + money(total12Amt), total12Profit >= 0 ? 'ok' : 'bad', '#0f766e') +
      kpi('أفضل شهر ربحاً', esc2(bestM.label), money(bestM.profit), 'ok', '#10b981') +
      kpi('نمو الشهر الحالي (MoM)', lastM.mom == null ? '—' : ((lastM.mom >= 0 ? '▲ ' : '▼ ') + pct(Math.abs(lastM.mom))), 'ربح ' + esc2(lastM.label) + ': ' + money(lastM.profit), lastM.mom == null ? '' : (lastM.mom >= 0 ? 'ok' : 'bad'), '#2563eb') +
      '</div>' +
      chartBox('epTrend12Ch', 280) +
      '<div style="margin-top:10px">' +
      table(['الشهر', 'عمليات', 'حركة', 'عمولة', 'تكلفة', 'صافي الربح', 'هامش%', 'نمو MoM'], A.months12.slice().reverse().map(function (m) {
        var momTxt = m.mom == null ? '<span class="mut">—</span>' : '<span class="' + (m.mom >= 0 ? 'ok' : 'bad') + '">' + (m.mom >= 0 ? '▲' : '▼') + pct(Math.abs(m.mom)) + '</span>';
        return ['<b>' + esc2(m.label) + '</b>', ar(m.n), money(m.amt), money(m.fee), money(m.cost),
          '<b class="' + (m.profit >= 0 ? 'ok' : 'bad') + '">' + money(m.profit) + '</b>', pct(m.margin), momTxt];
      })) + '</div></div>';

    h += '<div class="card" style="border-right:4px solid #f59e0b"><b>🔥 ذروة العمليات (اليوم × الساعة)</b>' +
      '<div class="mut" style="font-size:11.5px;margin:4px 0 8px">لتجهيز سيولة الدرج والمحافظ وتوزيع الموظفين قبل أوقات الضغط.</div>' +
      '<div class="grid" style="margin-bottom:10px">' +
      kpi('وقت الذروة', esc2(A.peak.hour), esc2(A.peak.day) + ' · ' + ar(A.peak.n) + ' عملية', '', '#ef4444') +
      kpi('أقوى يوم ربحاً', esc2(A.bestDay.name), money(A.bestDay.profit), 'ok', '#10b981') +
      kpi('أهدأ يوم حركة', esc2(A.quietDay.name), ar(A.quietDay.n) + ' عملية', '', '#64748b') +
      '</div>' +
      '<b style="font-size:12.5px">خريطة الذروة الحرارية (8:00 ص — 11:00 م)</b>' +
      heatGridSvg(A.heat, A.maxHeat) +
      (A.offHours ? '<div class="mut" style="font-size:11px;margin-top:4px">ℹ️ توجد ' + ar(A.offHours) + ' عملية مسجّلة قبل الساعة 8:00 صباحاً.</div>' : '') +
      '<div style="margin-top:12px"><b style="font-size:12.5px">توزيع العمليات والأرباح حسب أيام الأسبوع</b>' + chartBox('epDayBar', 220) + '</div>' +
      '<div style="margin-top:8px">' +
      table(['اليوم', 'عدد العمليات', 'الحركة', 'صافي الربح'], A.dayAgg.map(function (d) {
        return ['<b>' + esc2(d.name) + '</b>', ar(d.n), money(d.amt), '<b class="' + (d.profit >= 0 ? 'ok' : 'bad') + '">' + money(d.profit) + '</b>'];
      })) + '</div></div>';

    h += '<div class="card" style="border-right:4px solid #8b5cf6"><b>🎯 معدل العمولة الفعلي vs المستهدف</b>' +
      '<div class="mut" style="font-size:11.5px;margin:4px 0 8px">يكشف أي محفظة أو مزود يتم تحصيل عمولة أقل من المستهدف فيه (من إعدادات نسب العمولات <code>S.rt</code>).</div>' +
      (A.rateRows.length ? A.rateRows.map(function (r) {
        var maxv = Math.max(r.actual, r.target || 0, 1);
        var aw = Math.max(2, r.actual / maxv * 100);
        var tw = r.target > 0 ? Math.max(2, r.target / maxv * 100) : 0;
        var col = r.diff == null ? '#64748b' : (r.diff < -0.05 ? '#ef4444' : r.diff > 0.05 ? '#10b981' : '#0f766e');
        return '<div style="margin:10px 0">' +
          '<div class="row" style="justify-content:space-between;gap:8px;flex-wrap:wrap"><b style="font-size:12.5px">' + esc2(r.prov) + '</b>' +
          '<span style="font-size:11.5px;color:' + col + '">فعلي ' + pct(r.actual) + (r.target ? ' / هدف ' + pct(r.target) + ' (' + (r.diff > 0 ? '+' : '') + pct(r.diff) + ')' : ' / بدون هدف') + '</span></div>' +
          '<div style="background:var(--bd);border-radius:999px;height:10px;overflow:hidden;margin-top:4px"><div style="width:' + aw + '%;height:100%;background:' + col + ';border-radius:999px"></div></div>' +
          (r.target ? '<div style="background:var(--bd);border-radius:999px;height:5px;overflow:hidden;margin-top:3px"><div style="width:' + tw + '%;height:100%;background:#94a3b8;border-radius:999px"></div></div>' : '') +
          '</div>';
      }).join('') : '<div class="mut">لا توجد بيانات في الفترة.</div>') +
      '<div style="margin-top:8px">' +
      table(['المزود', 'فعلي%', 'مستهدف%', 'فرق', 'حركة', 'عمولة'], A.rateRows.map(function (r) {
        var cls = r.diff == null ? '' : (r.diff < -0.05 ? 'bad' : r.diff > 0.05 ? 'ok' : '');
        return ['<b>' + esc2(r.prov) + '</b>', pct(r.actual), r.target ? pct(r.target) : '<span class="mut">—</span>',
          r.diff == null ? '—' : '<b class="' + cls + '">' + (r.diff > 0 ? '+' : '') + pct(r.diff) + '</b>', money(r.amt), money(r.fee)];
      })) + '</div></div>';
    return h;
  }

  function renderCustomers(A) {
    var matrixList = A.persons.filter(function (p) { return QUAD_F === 'all' || p.quad === QUAD_F; })
      .sort(function (a, b) { return b.amt - a.amt; }).slice(0, 20);
    var top10 = A.persons.slice().sort(function (a, b) { return b.profit - a.profit; }).slice(0, 10);
    var worst10 = A.persons.slice().sort(function (a, b) { return a.profit - b.profit; }).slice(0, 10);
    var totalNR = Math.max(1, A.newCount + A.retCount);

    var h = '';

    // Matrix (Volume × Profit)
    h += '<div class="card" style="border-right:4px solid #10b981"><b>🎯 مصفوفة العميل (حجم × ربح)</b>' +
      '<div class="mut" style="font-size:11.5px;margin:4px 0 8px">المحور الأفقي = حجم الحركة، الرأسي = صافي الربح، حجم الدائرة = عدد العمليات. تكشف العميل الكبير اللي بياخد شغل بهامش ضعيف.</div>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">' +
      [['all', 'الكل (' + A.persons.length + ')'], ['star', '⭐ نجم (' + A.quadCounts.star + ')'], ['cow', '🐄 حجم بلا هامش (' + A.quadCounts.cow + ')'], ['small', '✅ صغير مربح (' + A.quadCounts.small + ')'], ['risk', '⚠️ خطر (' + A.quadCounts.risk + ')']].map(function (q) {
        return '<button class="btn ' + (QUAD_F === q[0] ? '' : 'g') + ' sm" data-epquad="' + q[0] + '">' + q[1] + '</button>';
      }).join('') +
      '</div>' +
      chartBox('epMatrixCh', 280) +
      '<div style="margin-top:10px">' +
      table(['العميل', 'حجم الحركة', 'صافي الربح', 'عمليات', 'هامش%', 'التصنيف'], matrixList.map(function (p) {
        var qi = getQuadInfo(p.quad);
        return [custLink(p), money(p.amt), '<b class="' + (p.profit >= 0 ? 'ok' : 'bad') + '">' + money(p.profit) + '</b>',
          ar(p.n), pct(p.margin), '<span style="background:' + qi.color + '22;color:' + qi.color + ';padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;white-space:nowrap">' + qi.label + '</span>'];
      })) + '</div></div>';

    // Pareto 80/20 (Profit Concentration)
    h += '<div class="card" style="border-right:4px solid #8b5cf6"><b>📊 تركّز الربح (Pareto 80/20)</b>' +
      '<div class="mut" style="font-size:11.5px;margin:4px 0 8px">الأعمدة = صافي ربح العميل، الخط = النسبة التراكمية من إجمالي الربح الموجب (الخط المتقطع عند 80%).</div>' +
      '<div class="grid" style="margin-bottom:10px">' +
      kpi('عدد عملاء يحققون ~80% ربح', ar(A.count80), 'من أصل ' + ar(A.pareto.length) + ' عميل مربح', '', '#2563eb') +
      kpi('حصة أكبر عميل', pct(A.top1Share), A.pareto[0] ? esc2(A.pareto[0].name) : '—', A.top1Share > 40 ? 'bad' : 'ok', A.top1Share > 40 ? '#ef4444' : '#10b981') +
      kpi('حصة أعلى 3 عملاء', pct(A.top3Share), A.top3Share > 65 ? '⚠️ تركّز مرتفع — نوّع القاعدة' : 'توزيع متوازن', A.top3Share > 65 ? 'warn' : 'ok', '#8b5cf6') +
      '</div>' +
      (A.top1Share > 40 ? '<div style="padding:8px 10px;border-radius:10px;background:var(--soft-bad);color:var(--bad);font-size:12px;margin-bottom:8px">🚨 <b>تنبيه تركّز:</b> أكبر عميل يمثّل أكثر من 40% من أرباح الدفع! أي توقف أو خسارة له ستؤثر بقوة على دخلك.</div>' : '') +
      chartBox('epParetoCh', 250) + '</div>';

    // Cross-sell: Service Dispersion
    h += '<div class="card" style="border-right:4px solid #2563eb"><b>🧬 تشتت خدمات العميل (Cross-sell)</b>' +
      '<div class="mut" style="font-size:11.5px;margin:4px 0 8px">العميل متعدد الخدمات أعلى ولاءً وربحية. نسبة متعددي الخدمات حالياً: <b>' + pct(A.multiRate) + '</b>.</div>' +
      '<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px">' +
      '<div style="min-width:0"><small class="mut" style="display:block;margin-bottom:4px;font-weight:700">توزيع العملاء حسب نوع الخدمة</small>' + chartBox('epCrossDonut', 225) + '</div>' +
      '<div style="min-width:0"><small class="mut" style="display:block;margin-bottom:4px;font-weight:700">عدد العملاء بكل شريحة</small>' + chartBox('epCrossBar', 225) + '</div>' +
      '</div>' +
      (A.singleServiceVips.length ? '<div style="margin-top:10px"><b style="font-size:12.5px">🎯 عملاء خدمة واحدة (فرصة عرض خدمة إضافية)</b>' +
        table(['العميل', 'الخدمة الحالية', 'عمليات', 'الحركة', 'اقترح عليه', 'واتساب'], A.singleServiceVips.map(function (c) {
          var wa = waHref(c.phone, 'أهلاً ' + c.name + ' 👋 متاح عندنا كمان خدمة ' + c.suggest + ' بأسرع تنفيذ في ' + (S.shop || 'المحل') + '.');
          return [custLink(c), esc2(c.onlyLabel), ar(c.n), money(c.amt), '<small>' + esc2(c.suggest) + '</small>',
            c.phone ? '<a class="btn g sm" href="' + wa + '" target="_blank" rel="noopener" style="text-decoration:none;padding:3px 7px">📲</a>' : '—'];
        })) + '</div>' : '') +
      '</div>';

    // Retention (New vs Returning) + Profit per 1,000 EGP
    h += '<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px">' +
      '<div class="card" style="min-width:0"><b>🔁 عملاء جدد vs عائدين (Retention)</b>' +
      '<div class="grid" style="margin:8px 0">' +
      kpi('عائدون', ar(A.retCount), 'ربحهم ' + money(A.retProfit), 'ok') +
      kpi('جدد', ar(A.newCount), 'ربحهم ' + money(A.newProfit), '') +
      kpi('معدل الاحتفاظ', pct(A.retRate), 'لهم تعامل سابق', A.retRate >= 40 ? 'ok' : 'warn') +
      '</div>' +
      '<div style="height:12px;background:var(--bd);border-radius:999px;overflow:hidden;display:flex;margin-bottom:10px">' +
      '<div style="width:' + (A.retCount / totalNR * 100).toFixed(1) + '%;background:#10b981"></div>' +
      '<div style="width:' + (A.newCount / totalNR * 100).toFixed(1) + '%;background:#2563eb"></div></div>' +
      chartBox('epRetDonut', 190) + '</div>' +
      '<div class="card" style="min-width:0"><b>💎 ربحية كل 1,000 جنيه حركة</b>' +
      '<div class="mut" style="font-size:11px;margin:4px 0 8px">مقارنة عادلة بين العميل الصغير والكبير.</div>' +
      chartBox('epPer1kCh', 260) + '</div>' +
      '</div>';

    // Top 10 & Worst 10
    h += '<div class="card"><b>🏆 أعلى 10 عملاء ربحية (' + A.persons.length + ' عميل)</b>' +
      table(['العميل', 'عمليات', 'الحركة', 'صافي الربح', 'هامش%', 'ربح/1000ج', 'إجراء'], top10.map(function (p) {
        var wa = waHref(p.phone, 'أهلاً ' + p.name + ' 👋 شكراً لتعاملك الدائم مع ' + (S.shop || 'المحل') + '! متاح عروض جديدة على منتجات المحل.');
        return [custLink(p), ar(p.n), money(p.amt), '<b class="' + (p.profit >= 0 ? 'ok' : 'bad') + '">' + money(p.profit) + '</b>',
          pct(p.margin), money(p.per1k), p.phone ? '<a class="btn g sm" href="' + wa + '" target="_blank" rel="noopener" style="text-decoration:none;padding:3px 7px">📲</a>' : '—'];
      })) + '</div>';

    if (worst10.some(function (p) { return p.profit <= 0 || p.margin < n(A.cfg.lowFeePct); })) {
      h += '<div class="card" style="border-right:4px solid #ef4444"><b>📉 أضعف العملاء ربحية (راجع التسعير)</b>' +
        table(['العميل', 'عمليات', 'الحركة', 'صافي', 'هامش%', 'قرار'], worst10.map(function (p) {
          var act = p.profit < 0 ? '🔴 خسارة — ارفع العمولة/أوقف' : (p.margin < n(A.cfg.lowFeePct) ? '🟡 هامش ضعيف — راجع السعر' : '🟢 مقبول');
          return [custLink(p), ar(p.n), money(p.amt), '<span class="' + (p.profit < 0 ? 'bad' : 'warn') + '">' + money(p.profit) + '</span>', pct(p.margin), '<small>' + esc2(act) + '</small>'];
        })) + '</div>';
    }

    if (A.crossSell.length) {
      h += '<div class="card" style="border-right:4px solid #0f766e"><b>🛍️ تحويل عملاء الدفع لمشتري متجر</b>' +
        '<div class="mut" style="font-size:11.5px;margin:4px 0 8px">عملاء يزورونك للدفع الإلكتروني بكثرة وغير مسجلين كمشتري محل.</div>' +
        table(['العميل', 'عدد العمليات', 'الحركة', 'دعوة واتساب'], A.crossSell.map(function (p) {
          var wa = waHref(p.phone, 'أهلاً ' + p.name + ' 👋 لأنك من عملائنا المميزين في ' + (S.shop || 'المحل') + '، ليك خصم ترحيبي على منتجات المحل في زيارتك الجاية 🎁');
          return [custLink(p), ar(p.n), money(p.amt), p.phone ? '<a class="btn g sm" href="' + wa + '" target="_blank" rel="noopener" style="text-decoration:none">📲 دعوة</a>' : '<span class="mut">بدون رقم</span>'];
        })) + '</div>';
    }
    return h;
  }

  function renderRisk(A) {
    var dso = A.avgDso;
    var dsoTone = dso == null ? '#64748b' : (dso <= 3 ? '#10b981' : dso <= 7 ? '#0f766e' : dso <= 14 ? '#f59e0b' : '#ef4444');
    var dsoLbl = dso == null ? 'عينات غير كافية' : (dso <= 3 ? 'ممتاز وسريع' : dso <= 7 ? 'جيد' : dso <= 14 ? 'بطيء — انتبه' : 'خطر سيولة');
    var dsoPos = dso == null ? 0 : Math.min(100, Math.max(4, (dso / 30) * 100));

    var h = '<div class="card" style="border-right:4px solid ' + dsoTone + '"><b>⏱️ سرعة السداد (DSO للدفع) وأعمار المستحقات</b>' +
      '<div class="grid" style="margin:8px 0">' +
      kpi('متوسط أيام السداد (DSO)', dso == null ? '—' : ar(r2(dso)) + ' يوم', dsoLbl + (A.dsoSamples.length ? ' · ' + ar(A.dsoSamples.length) + ' حالة سداد' : ''), dso != null && dso > 14 ? 'bad' : (dso != null && dso > 7 ? 'warn' : 'ok'), dsoTone) +
      kpi('مدينو الدفع (لنا)', money(A.totalDue), ar(A.dueList.length) + ' عميل مفتوح', A.totalDue > 0 ? 'bad' : 'ok', '#ef4444') +
      kpi('أرصدة عملاء (علينا)', money(A.totalPayable), 'تحويلات لم تُسلَّم بعد/دائنة', A.totalPayable > 0 ? 'warn' : 'ok', '#f59e0b') +
      kpi('معلّق (حركات/عمليات)', money(A.totalPendEP), 'يحتاج تأكيد أو إقفال', A.totalPendEP > 0 ? 'warn' : 'ok', '#2563eb') +
      '</div>' +
      '<div style="margin:10px 0 14px"><div class="row" style="justify-content:space-between;font-size:11px;color:var(--mut);margin-bottom:4px"><span>0 يوم (فوري)</span><span>7 أيام</span><span>14 يوم</span><span>30+ يوم</span></div>' +
      '<div style="position:relative;height:14px;border-radius:999px;background:linear-gradient(270deg,#10b981 0%,#10b981 23%,#f59e0b 47%,#ef4444 100%);opacity:0.88">' +
      (dso != null ? '<div style="position:absolute;top:-4px;right:calc(' + dsoPos.toFixed(1) + '% - 7px);width:14px;height:22px;border-radius:6px;background:var(--card);border:3px solid ' + dsoTone + ';box-shadow:0 2px 6px rgba(0,0,0,.3)" title="' + ar(r2(dso)) + ' يوم"></div>' : '') +
      '</div></div>' +
      '<b style="font-size:12.5px">توزيع أعمار المستحقات المفتوحة</b>' +
      chartBox('epDsoAgeCh', 220) +
      '</div>';

    if (A.riskList.length) {
      h += '<div class="card" style="border-right:4px solid #f59e0b"><b>⚠️ العميل المربح لكن خطر سيولة</b>' +
        '<div class="mut" style="font-size:11.5px;margin:4px 0 8px">عملاء يحققون ربحاً على الورق لكن فلوسهم محبوسة كمستحقات أو معلّقات.</div>' +
        table(['العميل', 'ربح الفترة', 'لنا (مستحق)', 'معلّق', 'إجمالي التعرض', 'قرار'], A.riskList.map(function (p) {
          var wa = waHref(p.phone, 'أهلاً ' + p.name + '، تذكير ودّي بمراجعة المستحق ' + money(p.exposure) + ' لدى ' + (S.shop || 'المحل') + '.');
          return [custLink({ pid: p.pid, name: p.name }), '<b class="ok">' + money(p.profit) + '</b>', money(p.bal), money(p.pend),
            '<b class="bad">' + money(p.exposure) + '</b>',
            p.phone ? '<a class="btn g sm" href="' + wa + '" target="_blank" rel="noopener" style="text-decoration:none;padding:3px 7px">📲 تحصيل</a>' : '<small>حصّل قبل رفع الحد</small>'];
        })) + '</div>';
    }

    h += '<div class="card" style="border-right:4px solid #ef4444"><b>⏳ قائمة المستحقات والمعلّقات + تذكير واتساب فوري</b>' +
      table(['العميل', 'مستحق (لنا)', 'معلّق', 'الإجمالي', 'إجراء'], A.dueList.map(function (p) {
        var msg = 'أهلاً ' + p.name + '،\nتذكير ودّي برصيد مستحق ' + money(p.exposure) + ' في حساب خدمات الدفع لدى ' + (S.shop || 'المحل') + '. شكراً لتعاونك.';
        var wa = waHref(p.phone, msg);
        return [custLink({ pid: p.id, name: p.name }), money(p.bal), money(p.pendIn), '<b class="warn">' + money(p.exposure) + '</b>',
          p.phone ? '<a class="btn sm" href="' + wa + '" target="_blank" rel="noopener" style="text-decoration:none;padding:4px 8px">📲 تذكير</a>' : '<span class="mut">لا يوجد رقم</span>'];
      }), 'لا توجد مستحقات مفتوحة 🎉') + '</div>';

    h += '<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px">' +
      '<div class="card" style="min-width:0"><b>👀 أكبر 5 عمليات اليوم (Watchlist)</b>' +
      table(['عميل/مرجع', 'نوع', 'مبلغ', 'صافي'], A.bigToday.map(function (x) {
        return [esc2(personName(x, A.maps)), esc2(typeLabel(x.type || x.kind)), money(amtPT(x)), '<b class="' + (profitPT(x) >= 0 ? 'ok' : 'bad') + '">' + money(profitPT(x)) + '</b>'];
      }), 'لا توجد عمليات اليوم.') + '</div>' +
      '<div class="card" style="min-width:0;border-right:4px solid #f59e0b"><b>🚨 معلّق قديم (+2 يوم)</b>' +
      table(['التاريخ', 'العميل', 'مزود', 'المبلغ', 'العمر'], A.pendingOld.map(function (x) {
        var age = Math.floor((Date.now() - n(x.date)) / DAY);
        return [dt(x.date), esc2(personName(x, A.maps)), esc2(nProv(x.prov)), money(amtPT(x) + n(x.fee)), '<b class="' + (age > 3 ? 'bad' : 'warn') + '">' + ar(age) + ' يوم</b>'];
      }), 'لا توجد عمليات معلّقة قديمة ✅') + '</div>' +
      '</div>';
    return h;
  }

  function renderWallets(A) {
    var totalBal = sum(A.walRows, function (w) { return w.bal; });
    var h = '<div class="grid">' +
      kpi('إجمالي أرصدة المحافظ الحية', money(totalBal), ar(A.walRows.length) + ' محفظة/مزود', totalBal >= 0 ? 'ok' : 'bad', '#0f766e') +
      kpi('إجمالي عجز التسويات بالفترة', money(A.totalShortage), ar(A.wrRows.length) + ' محفظة بها تسويات', A.totalShortage < 0 ? 'bad' : 'ok', A.totalShortage < 0 ? '#ef4444' : '#10b981') +
      '</div>';

    h += '<div class="card" style="border-right:4px solid #0f766e"><b>⚡ كفاءة ودوران كل محفظة (Turnover &amp; العائد على الرصيد)</b>' +
      '<div class="mut" style="font-size:11.5px;margin:4px 0 8px">يكشف المحافظ اللي فلوسها راكدة مقابل المحافظ اللي بتلف بسرعة وبتكسب أكثر لكل 1,000 ج رصيد.</div>' +
      chartBox('epWalEffCh', 235) +
      '<div style="margin-top:10px">' +
      table(['المحفظة', 'الرصيد الحي', 'حركة الفترة', 'صافي الربح', 'معدل الدوران', 'ربح/1000ج رصيد', 'التقييم'], A.walRows.map(function (w) {
        var col = w.idleScore === 'ممتاز' ? '#10b981' : w.idleScore === 'راكد' ? '#ef4444' : '#f59e0b';
        return ['<b>' + esc2(w.prov) + '</b>', '<b class="' + (w.bal < 0 ? 'bad' : '') + '">' + money(w.bal) + '</b>', money(w.pAmt),
          '<b class="' + (w.pProfit >= 0 ? 'ok' : 'bad') + '">' + money(w.pProfit) + '</b>',
          w.turnover ? (ar(r2(w.turnover)) + '×') : '—',
          w.profitPer1kBal ? money(w.profitPer1kBal) : '—',
          '<span style="background:' + col + '22;color:' + col + ';padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700">' + w.idleScore + '</span>'];
      })) + '</div></div>';

    h += '<div class="card"><b>👛 رادار حدود المحافظ اليومية والشهرية (نظام فودافون كاش)</b>' +
      '<div class="mut" style="font-size:11.5px;margin:4px 0 8px">📥 <b>استلام (داخل المحفظة):</b> سحب كاش عميل + تحويل وارد · 📤 <b>إرسال (خارج من المحفظة):</b> إيداع لعميل + تحويل صادر + فواتير.</div>' +
      table(['المحفظة', 'الرصيد', '📥 استلام اليوم', '📤 إرسال اليوم', 'متوقع للامتلاء', '📥 / 📤 الشهر'], A.walRows.map(function (w) {
        var eta = w.hrsLeft == null ? '—' : (w.hrsLeft < 2 ? '<b class="bad">~' + w.hrsLeft.toFixed(1) + ' ساعة ⚠️</b>' : '~' + w.hrsLeft.toFixed(1) + ' ساعة');
        var inDTxt = w.inLimD > 0 ? (money(w.usedInD) + ' / ' + money(w.inLimD) + ' (' + pct(w.pctInD) + ')') : money(w.usedInD);
        var outDTxt = w.outLimD > 0 ? (money(w.usedOutD) + ' / ' + money(w.outLimD) + ' (' + pct(w.pctOutD) + ')') : money(w.usedOutD);
        var mTxt = '📥 ' + (w.inLimM > 0 ? (money(w.usedInM) + '/' + money(w.inLimM)) : money(w.usedInM)) +
          '<br>📤 ' + (w.outLimM > 0 ? (money(w.usedOutM) + '/' + money(w.outLimM)) : money(w.usedOutM));
        return ['<b>' + esc2(w.prov) + '</b>', money(w.bal), inDTxt, outDTxt, eta, mTxt];
      })) + '</div>';

    h += '<div class="card"><b>⚖️ ملخص تسويات وفروقات المحافظ</b>' +
      table(['المزود', 'عدد التسويات', 'إجمالي العجز', 'إجمالي الزيادة', 'الصافي', 'آخر تسوية'], A.wrRows.map(function (w) {
        return ['<b>' + esc2(w.prov) + '</b>', ar(w.n), '<span class="bad">' + money(w.shortage) + '</span>', '<span class="ok">' + money(w.excess) + '</span>',
          '<b class="' + (w.diff < 0 ? 'bad' : 'ok') + '">' + money(w.diff) + '</b>', dt(w.last)];
      })) + '</div>';

    h += '<div class="card"><b>⚙️ إعدادات عتبة العمولة المنخفضة</b>' +
      '<div class="row" style="gap:8px;align-items:end;flex-wrap:wrap;margin-top:8px">' +
      '<label style="font-size:12px">نبهني لو العمولة أقل من (%)<input id="epLowFee" type="number" step="0.05" min="0" max="10" value="' + esc2(A.cfg.lowFeePct) + '" style="width:90px;margin-right:6px"></label>' +
      '<button class="btn sm" id="epSaveCfg">حفظ</button></div></div>';
    return h;
  }

  function destroyCharts() {
    while (CHARTS.length) {
      var c = CHARTS.pop();
      try { if (c && c.destroy) c.destroy(); } catch (e) {}
    }
  }

  function mountCharts(A) {
    destroyCharts();
    if (typeof Chart === 'undefined') return;
    var tc = themeColors();
    var baseLegend = { labels: { color: tc.tx, font: { size: 11 }, boxWidth: 12 } };
    var baseScale = function (title) {
      return {
        ticks: { color: tc.mut, font: { size: 10.5 } },
        grid: { color: tc.grid },
        title: title ? { display: true, text: title, color: tc.mut, font: { size: 10.5 } } : { display: false }
      };
    };

    function mk(id, cfg) {
      var el = g(id);
      if (!el) return;
      try { CHARTS.push(new Chart(el.getContext('2d'), cfg)); } catch (e) {}
    }

    if (SUBTAB === 'summary') {
      if (A.provRows.length) {
        mk('epProvBar', {
          type: 'bar',
          data: {
            labels: A.provRows.map(function (p) { return p.prov; }),
            datasets: [
              { label: 'صافي الربح (قبل العجز)', data: A.provRows.map(function (p) { return r2(p.profit); }), backgroundColor: '#0f766e', borderRadius: 6 },
              { label: 'صافي حقيقي (بعد العجز)', data: A.provRows.map(function (p) { return r2(p.netAfterShortage); }), backgroundColor: '#2563eb', borderRadius: 6 }
            ]
          },
          options: { responsive: true, maintainAspectRatio: false, plugins: { legend: baseLegend }, scales: { x: baseScale(), y: baseScale('ج') } }
        });
      }
      if (A.typeRows.length) {
        mk('epTypeDonut', {
          type: 'doughnut',
          data: {
            labels: A.typeRows.map(function (t) { return t.label; }),
            datasets: [{ data: A.typeRows.map(function (t) { return Math.max(0, r2(t.amt)); }), backgroundColor: A.typeRows.map(function (_, i) { return PALETTE[i % PALETTE.length]; }), borderWidth: 1, borderColor: tc.dark ? '#111827' : '#fff' }]
          },
          options: { responsive: true, maintainAspectRatio: false, cutout: '58%', plugins: { legend: { position: 'bottom', labels: { color: tc.tx, font: { size: 11 }, boxWidth: 11 } } } }
        });
        mk('epTypeBar', {
          type: 'bar',
          data: {
            labels: A.typeRows.map(function (t) { return t.label; }),
            datasets: [{ label: 'صافي الربح (ج)', data: A.typeRows.map(function (t) { return r2(t.profit); }), backgroundColor: A.typeRows.map(function (t, i) { return t.profit < 0 ? '#ef4444' : PALETTE[i % PALETTE.length]; }), borderRadius: 6 }]
          },
          options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: baseScale(), y: baseScale('ج') } }
        });
      }
    } else if (SUBTAB === 'trends') {
      mk('epTrend12Ch', {
        type: 'bar',
        data: {
          labels: A.months12.map(function (m) { return m.label; }),
          datasets: [
            { type: 'bar', label: 'حجم الحركة (ج)', data: A.months12.map(function (m) { return m.amt; }), backgroundColor: tc.dark ? 'rgba(59,130,246,0.32)' : 'rgba(37,99,235,0.22)', borderColor: '#2563eb', borderWidth: 1, borderRadius: 4, yAxisID: 'yAmt', order: 3 },
            { type: 'line', label: 'صافي الربح', data: A.months12.map(function (m) { return m.profit; }), borderColor: '#10b981', backgroundColor: '#10b981', borderWidth: 2.5, tension: 0.32, pointRadius: 3.5, yAxisID: 'y', order: 1 },
            { type: 'line', label: 'العمولة', data: A.months12.map(function (m) { return m.fee; }), borderColor: '#f59e0b', backgroundColor: '#f59e0b', borderWidth: 1.8, borderDash: [4, 3], tension: 0.32, pointRadius: 2.5, yAxisID: 'y', order: 2 },
            { type: 'line', label: 'التكلفة', data: A.months12.map(function (m) { return m.cost; }), borderColor: '#ef4444', backgroundColor: '#ef4444', borderWidth: 1.6, tension: 0.32, pointRadius: 2, yAxisID: 'y', order: 2 }
          ]
        },
        options: {
          responsive: true, maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          plugins: { legend: baseLegend },
          scales: {
            x: baseScale(),
            y: Object.assign({ position: 'left' }, baseScale('ربح / عمولة')),
            yAmt: { position: 'right', ticks: { color: '#3b82f6', font: { size: 10 } }, grid: { drawOnChartArea: false }, title: { display: true, text: 'الحركة', color: '#3b82f6', font: { size: 10 } } }
          }
        }
      });
      mk('epDayBar', {
        type: 'bar',
        data: {
          labels: A.dayAgg.map(function (d) { return d.name; }),
          datasets: [
            { label: 'صافي الربح (ج)', data: A.dayAgg.map(function (d) { return r2(d.profit); }), backgroundColor: '#0f766e', borderRadius: 6, yAxisID: 'y' },
            { type: 'line', label: 'عدد العمليات', data: A.dayAgg.map(function (d) { return d.n; }), borderColor: '#f59e0b', backgroundColor: '#f59e0b', borderWidth: 2, tension: 0.3, pointRadius: 3.5, yAxisID: 'yCnt' }
          ]
        },
        options: {
          responsive: true, maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          plugins: { legend: baseLegend },
          scales: {
            x: baseScale(),
            y: Object.assign({ position: 'left' }, baseScale('ربح (ج)')),
            yCnt: { position: 'right', ticks: { color: '#f59e0b', font: { size: 10 } }, grid: { drawOnChartArea: false }, title: { display: true, text: 'عمليات', color: '#f59e0b', font: { size: 10 } } }
          }
        }
      });
    } else if (SUBTAB === 'customers') {
      // Bubble / Scatter Matrix
      var qOrder = ['star', 'cow', 'small', 'risk'];
      var datasets = qOrder.map(function (qk) {
        var qi = getQuadInfo(qk);
        var pts = A.persons.filter(function (p) { return p.quad === qk && (QUAD_F === 'all' || QUAD_F === qk); }).map(function (p) {
          return { x: r2(p.amt), y: r2(p.profit), r: Math.max(5, Math.min(20, 4 + Math.sqrt(Math.max(1, p.n)) * 2.5)), name: p.name, pid: p.pid, n: p.n, margin: r2(p.margin) };
        });
        return { label: qi.label, data: pts, backgroundColor: qi.color + '88', borderColor: qi.color, borderWidth: 1.5 };
      }).filter(function (ds) { return ds.data.length > 0; });
      if (datasets.length) {
        mk('epMatrixCh', {
          type: 'bubble',
          data: { datasets: datasets },
          options: {
            responsive: true, maintainAspectRatio: false,
            onClick: function (_ev, elems) {
              if (!elems || !elems.length) return;
              var el = elems[0];
              var d = datasets[el.datasetIndex].data[el.index];
              if (d && d.pid && typeof window.caOpenEpDetail === 'function') window.caOpenEpDetail(d.pid);
            },
            plugins: {
              legend: baseLegend,
              tooltip: {
                callbacks: {
                  label: function (ctx) {
                    var d = ctx.raw || {};
                    return (d.name || '') + ': حركة ' + money(d.x) + ' | ربح ' + money(d.y) + ' | ' + ar(d.n) + ' عملية | هامش ' + pct(d.margin);
                  }
                }
              }
            },
            scales: { x: baseScale('حجم الحركة (ج)'), y: baseScale('صافي الربح (ج)') }
          }
        });
      }

      // Pareto 80/20
      var pTop = A.pareto.slice(0, 12);
      if (pTop.length) {
        mk('epParetoCh', {
          type: 'bar',
          data: {
            labels: pTop.map(function (p) { return p.name.length > 10 ? p.name.slice(0, 10) + '…' : p.name; }),
            datasets: [
              { type: 'bar', label: 'صافي الربح (ج)', data: pTop.map(function (p) { return p.profit; }), backgroundColor: '#0f766e', borderRadius: 5, yAxisID: 'y' },
              { type: 'line', label: 'التراكم %', data: pTop.map(function (p) { return r2(p.cumPct); }), borderColor: '#f59e0b', backgroundColor: '#f59e0b', borderWidth: 2.3, tension: 0.25, pointRadius: 3.5, yAxisID: 'yPct' },
              { type: 'line', label: 'خط 80%', data: pTop.map(function () { return 80; }), borderColor: '#ef4444', borderWidth: 1.4, borderDash: [5, 4], pointRadius: 0, yAxisID: 'yPct' }
            ]
          },
          options: {
            responsive: true, maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false },
            plugins: { legend: baseLegend },
            scales: {
              x: baseScale(),
              y: Object.assign({ position: 'left' }, baseScale('الربح (ج)')),
              yPct: { position: 'right', min: 0, max: 105, ticks: { color: '#f59e0b', font: { size: 10 }, callback: function (v) { return v + '%'; } }, grid: { drawOnChartArea: false } }
            }
          }
        });
      }

      // Cross-sell Service Dispersion
      var activeCross = A.crossRows.filter(function (c) { return c.n > 0; });
      if (activeCross.length) {
        mk('epCrossDonut', {
          type: 'doughnut',
          data: {
            labels: activeCross.map(function (c) { return c.name; }),
            datasets: [{ data: activeCross.map(function (c) { return c.n; }), backgroundColor: activeCross.map(function (c) { return c.color; }), borderWidth: 1, borderColor: tc.dark ? '#111827' : '#fff' }]
          },
          options: { responsive: true, maintainAspectRatio: false, cutout: '56%', plugins: { legend: { position: 'bottom', labels: { color: tc.tx, font: { size: 10.5 }, boxWidth: 11 } } } }
        });
        mk('epCrossBar', {
          type: 'bar',
          data: {
            labels: activeCross.map(function (c) { return c.name; }),
            datasets: [{ label: 'عدد العملاء', data: activeCross.map(function (c) { return c.n; }), backgroundColor: activeCross.map(function (c) { return c.color; }), borderRadius: 6 }]
          },
          options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: baseScale('عملاء'), y: baseScale() } }
        });
      }

      // Retention Doughnut
      if (A.retCount + A.newCount > 0) {
        mk('epRetDonut', {
          type: 'doughnut',
          data: {
            labels: ['عائدون', 'جدد'],
            datasets: [{ data: [A.retCount, A.newCount], backgroundColor: ['#10b981', '#2563eb'], borderWidth: 1, borderColor: tc.dark ? '#111827' : '#fff' }]
          },
          options: { responsive: true, maintainAspectRatio: false, cutout: '58%', plugins: { legend: { position: 'bottom', labels: { color: tc.tx, font: { size: 11 } } } } }
        });
      }

      // Profit per 1,000 EGP
      var p1k = A.persons.filter(function (p) { return p.amt > 0; }).slice().sort(function (a, b) { return b.per1k - a.per1k; }).slice(0, 8);
      if (p1k.length) {
        mk('epPer1kCh', {
          type: 'bar',
          data: {
            labels: p1k.map(function (p) { return p.name.length > 12 ? p.name.slice(0, 12) + '…' : p.name; }),
            datasets: [{ label: 'ربح لكل 1,000 ج', data: p1k.map(function (p) { return r2(p.per1k); }), backgroundColor: p1k.map(function (p) { return p.per1k >= 0 ? '#0f766e' : '#ef4444'; }), borderRadius: 5 }]
          },
          options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: baseScale('ج / 1000ج'), y: baseScale() } }
        });
      }
    } else if (SUBTAB === 'risk') {
      mk('epDsoAgeCh', {
        type: 'bar',
        data: {
          labels: A.aging.map(function (b) { return b.label; }),
          datasets: [{ label: 'المبلغ المفتوح (ج)', data: A.aging.map(function (b) { return r2(b.amt); }), backgroundColor: A.aging.map(function (b) { return b.color; }), borderRadius: 6 }]
        },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: baseScale(), y: baseScale('ج') } }
      });
    } else if (SUBTAB === 'wallets') {
      if (A.walRows.length) {
        mk('epWalEffCh', {
          type: 'bar',
          data: {
            labels: A.walRows.map(function (w) { return w.prov; }),
            datasets: [
              { label: 'معدل الدوران (×)', data: A.walRows.map(function (w) { return r2(w.turnover); }), backgroundColor: '#2563eb', borderRadius: 5, yAxisID: 'y' },
              { label: 'ربح / 1,000 ج رصيد', data: A.walRows.map(function (w) { return r2(w.profitPer1kBal); }), backgroundColor: '#10b981', borderRadius: 5, yAxisID: 'y2' }
            ]
          },
          options: {
            responsive: true, maintainAspectRatio: false,
            plugins: { legend: baseLegend },
            scales: {
              x: baseScale(),
              y: Object.assign({ position: 'left' }, baseScale('دوران ×')),
              y2: { position: 'right', ticks: { color: '#10b981', font: { size: 10 } }, grid: { drawOnChartArea: false }, title: { display: true, text: 'ربح/1000ج', color: '#10b981', font: { size: 10 } } }
            }
          }
        });
      }
    }
  }

  var LAST_ANALYSIS = null;

  function build() {
    var A = analyze();
    LAST_ANALYSIS = A;
    var subTabs = [
      ['summary', '📊 ملخص ومزودين'],
      ['trends', '📈 الاتجاه والذروة'],
      ['customers', '👥 ربحية العملاء'],
      ['risk', '⏳ المستحقات والـ DSO'],
      ['wallets', '👛 المحافظ والتسويات']
    ];
    var h = '<div class="card" style="background:linear-gradient(135deg,rgba(15,118,110,.10),rgba(37,99,235,.06));border:1px solid rgba(15,118,110,.18)">' +
      '<div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">' +
      '<div><b style="font-size:18px">📊 مركز CFO الدفع الإلكتروني</b><div class="mut" style="font-size:11.5px;margin-top:2px">اتجاه 12 شهر · ذروة العمليات · مصفوفة العميل · Pareto 80/20 · تشتت الخدمات · DSO وأعمار المستحقات.</div></div>' +
      '<span class="mut" style="font-size:11px">Magd ERP v2.5.0</span></div>' +
      '<div style="margin-top:10px">' +
      ((typeof window !== 'undefined' && window.mdxTime) ? window.mdxTime.barHtml('epay', { compact: true }) : '') +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;align-items:center">' +
      ((typeof window !== 'undefined' && window.mdxTime) ? '' : [7, 30, 90, 0].map(function (v) {
        return '<button class="btn ' + (RANGE === v ? '' : 'g') + ' sm" id="epR' + v + '">' + (v === 0 ? 'الكل' : 'آخر ' + v + ' يوم') + '</button>';
      }).join('')) +
      '<select id="epProv" style="max-width:150px"><option value="">كل المزودين</option>' +
      A.allProvs.map(function (p) { return '<option value="' + esc2(p) + '" ' + (PROV_F === p ? 'selected' : '') + '>' + esc2(p) + '</option>'; }).join('') +
      '</select>' +
      '<select id="epType" style="max-width:130px"><option value="">كل الأنواع</option>' +
      ['wd', 'dep', 'trf', 'bill', 'topup', 'other'].map(function (t) { return '<option value="' + t + '" ' + (TYPE_F === t ? 'selected' : '') + '>' + esc2(typeLabel(t)) + '</option>'; }).join('') +
      '</select>' +
      '<input id="epQ" type="search" placeholder="🔍 عميل / موبايل" value="' + esc2(Q) + '" style="flex:1;min-width:140px">' +
      '<button class="btn g sm" id="epCsv">⬇️ CSV</button></div></div>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px;border-top:1px solid var(--bd);padding-top:8px">' +
      subTabs.map(function (t) { return '<button class="btn ' + (SUBTAB === t[0] ? '' : 'g') + ' sm" data-eptab="' + t[0] + '">' + t[1] + '</button>'; }).join('') +
      '</div></div>';

    if (SUBTAB === 'summary') h += renderSummary(A);
    else if (SUBTAB === 'trends') h += renderTrends(A);
    else if (SUBTAB === 'customers') h += renderCustomers(A);
    else if (SUBTAB === 'risk') h += renderRisk(A);
    else h += renderWallets(A);
    return h;
  }

  function exportCsv() {
    var A = LAST_ANALYSIS || analyze();
    var rows = [['العميل', 'الموبايل', 'التصنيف', 'عدد الخدمات', 'عدد العمليات', 'حجم الحركة', 'العمولة', 'التكلفة', 'صافي الربح', 'هامش%', 'ربح/1000', 'معلق', 'مستحق', 'آخر عملية']];
    A.persons.slice().sort(function (a, b) { return b.profit - a.profit; }).forEach(function (p) {
      rows.push([p.name, p.phone, getQuadInfo(p.quad).label, p.kinds, p.n, r2(p.amt), r2(p.fee), r2(p.cost), r2(p.profit), r2(p.margin), r2(p.per1k), r2(p.pending), r2(p.credit), dt(p.last)]);
    });
    if (window.MDX && window.MDX.downloadCsv) { window.MDX.downloadCsv(rows, 'magd-epay-cfo-' + RANGE + 'd.csv'); }
  }

  function bind() {
    [7, 30, 90, 0].forEach(function (v) { var b = g('epR' + v); if (b) b.onclick = function () { RANGE = v; try { render(); } catch (e) {} }; });
    document.querySelectorAll('[data-eptab]').forEach(function (b) {
      b.onclick = function () { SUBTAB = b.getAttribute('data-eptab'); try { render(); } catch (e) {} };
    });
    document.querySelectorAll('[data-epquad]').forEach(function (b) {
      b.onclick = function () { QUAD_F = b.getAttribute('data-epquad') || 'all'; try { render(); } catch (e) {} };
    });
    document.querySelectorAll('[data-epdetail]').forEach(function (b) {
      b.onclick = function () {
        var pid = b.getAttribute('data-epdetail');
        if (pid && typeof window.caOpenEpDetail === 'function') window.caOpenEpDetail(pid);
      };
    });
    var pr = g('epProv'); if (pr) pr.onchange = function () { PROV_F = pr.value; try { render(); } catch (e) {} };
    var ty = g('epType'); if (ty) ty.onchange = function () { TYPE_F = ty.value; try { render(); } catch (e) {} };
    var qi = g('epQ');
    if (qi) {
      qi.onkeydown = function (e) { if (e.key === 'Enter') { Q = qi.value; try { render(); } catch (err) {} } };
      qi.onchange = function () { Q = qi.value; try { render(); } catch (err) {} };
    }
    var csv = g('epCsv'); if (csv) csv.onclick = exportCsv;
    var sv = g('epSaveCfg');
    if (sv) sv.onclick = function () {
      var val = n((g('epLowFee') || {}).value);
      saveCfg({ lowFeePct: Math.max(0, Math.min(20, val)) });
      try { if (typeof toast === 'function') toast('تم حفظ العتبة ✅'); } catch (e) {}
      try { render(); } catch (e) {}
    };
    var A = LAST_ANALYSIS || analyze();
    setTimeout(function () { mountCharts(A); }, 15);
  }

  window.mdxEpay = {
    analyze: analyze,
    range: range,
    setTab: function (t) { SUBTAB = t || 'summary'; }
  };

  try { if (!TL2.some(function (t) { return t && t[0] === 'epay'; })) TL2.push(['epay', '📊', 'CFO الدفع']); } catch (e) {}
  try {
    var _tb = toolBody;
    toolBody = function (k) {
      if (k === 'epay') {
        try { return build(); }
        catch (e) { return '<div class="card bad">خطأ: ' + esc2(e && e.message || e) + '</div>'; }
      }
      return _tb.apply(this, arguments);
    };
  } catch (e) {}
  try {
    var _tc = toolCtl;
    toolCtl = function (k) {
      if (k === 'epay') {
        try { bind(); } catch (e) {}
        return;
      }
      return _tc.apply(this, arguments);
    };
  } catch (e) {}
})();

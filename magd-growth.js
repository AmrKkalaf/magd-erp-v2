/* ============================================================
   Magd ERP v3.8.0 — magd-growth.js
   🚀 مركز النمو والتحليل (50 قرار) — Visual Growth Cockpit
   - Fixed real schema reads: p.stock, S.sp/sbal, epInfo().bal, walf(), split _walFlow limits
   - Unified mdxTime ('growth') with accurate previous-period comparisons
   - Interactive SVG Charts: Period vs Prev Grouped Bars, 14-day Profit Trend Area,
     Daily Target Progress Bar, Top Profit vs At-Risk Stock Horizontal Bars
   - Status filter (الكل / خطر / راجع / سليم) + Group tabs + Search + Dark-mode safe
   ============================================================ */
(function () {
  'use strict';
  if (typeof S === 'undefined' || typeof TL2 === 'undefined') return;
  var DAY = 86400000, RANGE = 30;
  var F_ST = 'all', F_GRP = 'all', F_Q = '';

  function n(x) { var v = +x; return isFinite(v) ? v : 0; }
  function r2(x) { return Math.round((n(x) + Number.EPSILON) * 100) / 100; }
  function ar(x) { try { return (Math.round(n(x) * 100) / 100).toLocaleString('en-US'); } catch (e) { return String(Math.round(n(x))); } }
  function money(x) { try { return fmt(x); } catch (e) { return ar(x) + ' ج'; } }
  function shortM(x) {
    var v = n(x), av = Math.abs(v), sg = v < 0 ? '-' : '';
    if (av >= 1e6) return sg + (av / 1e6).toFixed(1) + 'M';
    if (av >= 1e3) return sg + (av / 1e3).toFixed(av >= 1e4 ? 0 : 1) + 'k';
    return sg + Math.round(av);
  }
  function pct(x) { return ar(Math.round(n(x) * 10) / 10) + '%'; }
  function esc2(s) { try { return esc(s); } catch (e) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); } }
  function g(id) { return document.getElementById(id); }
  function sum(a, fn) { var t = 0; (a || []).forEach(function (x) { t += fn(x); }); return t; }
  function sodTs(ts) {
    try { if (typeof sod === 'function') return sod(ts); } catch (e) {}
    var d = new Date(ts == null ? Date.now() : ts); d.setHours(0, 0, 0, 0); return d.getTime();
  }
  function now() { return Date.now(); }
  function pStock(p) { return p ? n(p.stock != null ? p.stock : p.qty) : 0; }
  function walBal(v) {
    try { if (typeof window.walf === 'function') return n(window.walf(v)); } catch (e) {}
    try { if (typeof walf === 'function') return n(walf(v)); } catch (e) {}
    return 0;
  }
  function walFlowSplit(v, dir, a, b) {
    try { if (typeof window._walFlow === 'function') return n(window._walFlow(v, dir, a, b)); } catch (e) {}
    var np = String(v || '').trim();
    return sum((S.pt || []).filter(function (x) {
      if (!x || String(x.prov || '').trim() !== np || (x.pend && x.pendCashOut)) return false;
      var d = n(x.date); if (d < a || d >= b) return false;
      var isIn = (x.type === 'wd' || x.type === 'trin');
      return dir === 'in' ? isIn : !isIn;
    }), function (x) { return n(x.amt); });
  }
  function walLim(v) {
    try { if (typeof L0 === 'function') return L0(v); } catch (e) {}
    var o = (S.wlim && S.wlim[v]) || {}, wl = (S.wlimits && S.wlimits[v]) || {};
    return { inD: n(o.inD || o.ld || wl.maxIn), outD: n(o.outD || o.ld || wl.maxOut), inM: n(o.inM || o.lm), outM: n(o.outM || o.lm) };
  }
  function cfg() {
    S.mgdGrowthCfg = S.mgdGrowthCfg && typeof S.mgdGrowthCfg === 'object' ? S.mgdGrowthCfg : {};
    var c = S.mgdGrowthCfg;
    if (c.dailyProfitTarget == null) c.dailyProfitTarget = 500;
    if (c.minFeePct == null) c.minFeePct = 0.3;
    if (c.maxDueDays == null) c.maxDueDays = 7;
    if (c.reorderDays == null) c.reorderDays = 14;
    if (c.dormantDays == null) c.dormantDays = 30;
    if (c.maxExpenseRatio == null) c.maxExpenseRatio = 35;
    if (c.creditLimit == null) c.creditLimit = 5000;
    if (c.cashCoverDays == null) c.cashCoverDays = 7;
    if (c.targetMargin == null) c.targetMargin = 10;
    return c;
  }
  function saveCfg(patch) { var c = cfg(); Object.keys(patch || {}).forEach(function (k) { c[k] = n(patch[k]); }); S.mgdGrowthCfg = c; try { save(); } catch (e) {} }
  function range() {
    if (typeof window !== 'undefined' && window.mdxTime && typeof window.mdxTime.bounds === 'function') {
      var mt = window.mdxTime.bounds('growth');
      RANGE = mt.isAll ? 0 : mt.days;
      return { a: mt.a, b: mt.b, pa: mt.pa, pb: mt.pb, isAll: mt.isAll, label: mt.label };
    }
    var t = now();
    if (RANGE === 0) return { a: 0, b: t + 1, pa: 0, pb: 0, isAll: true, label: 'الكل' };
    return { a: t - RANGE * DAY, b: t + 1, pa: t - RANGE * 2 * DAY, pb: t - RANGE * DAY, isAll: false, label: 'آخر ' + RANGE + ' يوم' };
  }
  function inR(d, a, b) { d = n(d); return d >= a && d < b; }
  function inRangeObj(x, a, b) { return x && inR(x.date, a, b); }
  function sales(a, b) { return (S.sales || []).filter(function (x) { return inRangeObj(x, a, b); }); }
  function expenses(a, b) { return (S.expenses || []).filter(function (x) { return inRangeObj(x, a, b); }); }
  function pts(a, b) { return (S.pt || []).filter(function (x) { return inRangeObj(x, a, b); }); }
  function epProfit(x) { return n(x.fee) - n(x.cost); }
  function saleProfit(x) { return n(x.qty) * (n(x.price) - n(x.cost)); }
  function saleRev(x) { return n(x.qty) * n(x.price); }
  function nameOf(pid) { try { return pid && typeof epn === 'function' ? (epn(pid) || pid) : (pid || ''); } catch (e) { return pid || ''; } }
  function epInfoSafe(pid) {
    try {
      if (typeof epInfo === 'function') {
        var q = epInfo(pid) || {};
        var b = n(q.bal != null ? q.bal : q.net);
        return { bal: b, net: b, pending: n(q.pend != null ? q.pend : (n(q.pending) + n(q.pendIn) + n(q.pendOut))), due: q.due || null, open: q.open || [] };
      }
    } catch (e) {}
    return { bal: 0, net: 0, pending: 0, due: null, open: [] };
  }
  function personKey(x) { if (x && x.pid) return 'p:' + x.pid; var ref = String((x && (x.ref || x.name || x.cust || x.customer)) || '').trim(); return ref ? ('r:' + ref.toLowerCase()) : 'u:__unknown__'; }
  function personName(x) { if (x && x.pid) return nameOf(x.pid) || x.pid; var ref = String((x && (x.ref || x.name || x.cust || x.customer)) || '').trim(); return ref || 'غير محدد'; }
  function daysAgo(ts) { return Math.floor((now() - n(ts)) / DAY); }
  function badge(st, txt) { var col = st === 'ok' ? '#10b981' : st === 'warn' ? '#f59e0b' : '#ef4444'; return '<span style="background:' + col + '22;color:' + col + ';padding:3px 9px;border-radius:999px;font-size:11px;font-weight:700;white-space:nowrap">' + esc2(txt) + '</span>'; }
  function card(no, title, metric, why, action, st, stTxt) {
    var col = st === 'ok' ? '#10b981' : st === 'warn' ? '#f59e0b' : '#ef4444';
    return '<div class="card" style="margin:0 0 8px;border-right:4px solid ' + col + ';padding:11px 12px">' +
      '<div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start;flex-wrap:wrap"><div style="flex:1;min-width:210px">' +
      '<b style="font-size:13.5px"><span style="background:var(--pri);color:#fff;border-radius:7px;padding:1px 7px;font-size:10px;margin-inline-end:6px">' + no + '</span>' + esc2(title) + '</b>' +
      '<div style="margin-top:5px;font-size:12.5px">' + metric + '</div>' +
      '<div class="mut" style="font-size:11px;margin-top:4px;line-height:1.6"><b>ليه:</b> ' + esc2(why) + '</div>' +
      '<div style="font-size:11px;margin-top:3px;line-height:1.6"><b>إجراء:</b> ' + esc2(action) + '</div></div>' +
      '<div>' + badge(st, stTxt) + '</div></div></div>';
  }
  function topN(arr, fn, N) { return arr.slice().sort(function (a, b) { return fn(b) - fn(a); }).slice(0, N); }
  function uniq(arr) { return Array.from(new Set(arr)); }
  function groupBy(arr, keyFn) { var m = {}; arr.forEach(function (x) { var k = keyFn(x); if (!m[k]) m[k] = []; m[k].push(x); }); return m; }

  /* ---- Crisp Responsive SVG Charts ---- */
  function svgCompare(cur, prev) {
    var items = [
      { l: 'مبيعات', c: cur.rev, p: prev.rev, clr: '#0d9488' },
      { l: 'ربح بضاعة', c: cur.gross, p: prev.gross, clr: '#2563eb' },
      { l: 'ربح دفع', c: cur.epNet, p: prev.epNet, clr: '#9333ea' },
      { l: 'مصاريف', c: cur.ex, p: prev.ex, clr: '#ef4444' },
      { l: 'الصافي', c: Math.max(0, cur.net), p: Math.max(0, prev.net), clr: '#10b981' }
    ];
    var mx = Math.max(10, ...items.reduce(function (a, x) { return a.concat([Math.abs(x.c), Math.abs(x.p)]); }, []));
    var W = 380, H = 152, padT = 18, padB = 34, ph = H - padT - padB;
    var bw = 20, gap = 28, sx = 24;
    var bars = items.map(function (it, i) {
      var gx = sx + i * (bw * 2 + 4 + gap);
      var hp = Math.max(2, Math.abs(it.p) / mx * ph), hc = Math.max(2, Math.abs(it.c) / mx * ph);
      return '<g>' +
        '<rect x="' + gx + '" y="' + (padT + ph - hp).toFixed(1) + '" width="' + bw + '" height="' + hp.toFixed(1) + '" rx="4" fill="rgba(148,163,184,.45)"/>' +
        '<rect x="' + (gx + bw + 4) + '" y="' + (padT + ph - hc).toFixed(1) + '" width="' + bw + '" height="' + hc.toFixed(1) + '" rx="4" fill="' + it.clr + '"/>' +
        '<text x="' + (gx + bw + 14) + '" y="' + Math.max(11, padT + ph - hc - 4).toFixed(1) + '" text-anchor="middle" font-size="9" font-weight="800" fill="var(--tx,#0f172a)">' + shortM(it.c) + '</text>' +
        '<text x="' + (gx + bw + 2) + '" y="' + (H - 12) + '" text-anchor="middle" font-size="9.5" fill="var(--mut,#64748b)">' + it.l + '</text></g>';
    }).join('');
    return '<div style="font-size:10.5px;color:var(--mut);margin-bottom:4px"><span style="display:inline-block;width:9px;height:9px;border-radius:2px;background:rgba(148,163,184,.45);vertical-align:middle"></span> السابق &nbsp; <span style="display:inline-block;width:9px;height:9px;border-radius:2px;background:#0d9488;vertical-align:middle"></span> الحالي</div>' +
      '<svg viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;height:auto;display:block" direction="ltr">' + bars + '</svg>';
  }

  function svgTrend14(ptsArr) {
    var mx = Math.max(1, ...ptsArr.map(function (p) { return p.v; })), mn = Math.min(0, ...ptsArr.map(function (p) { return p.v; }));
    var sp = Math.max(1, mx - mn), W = 380, H = 132, padT = 16, padB = 24, ph = H - padT - padB;
    var xy = ptsArr.map(function (p, i) {
      var x = 16 + i * ((W - 32) / Math.max(1, ptsArr.length - 1));
      var y = padT + (mx - p.v) / sp * ph;
      return { x: x, y: y, v: p.v, l: p.l };
    });
    var line = xy.map(function (p) { return p.x.toFixed(1) + ',' + p.y.toFixed(1); }).join(' ');
    var y0 = (padT + (mx - 0) / sp * ph).toFixed(1);
    var area = xy[0].x.toFixed(1) + ',' + y0 + ' ' + line + ' ' + xy[xy.length - 1].x.toFixed(1) + ',' + y0;
    var dots = xy.map(function (p, i) {
      return (i === xy.length - 1 || i % 3 === 0 ? '<text x="' + p.x.toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle" font-size="8.5" fill="var(--mut,#64748b)">' + p.l + '</text>' : '') +
        '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="3" fill="' + (p.v >= 0 ? '#10b981' : '#ef4444') + '"><title>' + p.l + ': ' + shortM(p.v) + '</title></circle>';
    }).join('');
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;height:auto;display:block" direction="ltr">' +
      '<line x1="12" x2="' + (W - 12) + '" y1="' + y0 + '" y2="' + y0 + '" stroke="rgba(148,163,184,.4)" stroke-dasharray="3 3"/>' +
      '<polygon points="' + area + '" fill="rgba(16,185,129,.16)"/>' +
      '<polyline fill="none" stroke="#10b981" stroke-width="2.2" points="' + line + '"/>' + dots + '</svg>';
  }

  function hBars(rows, clr, emptyTxt, valFn) {
    if (!rows.length) return '<div class="mut" style="font-size:11.5px;padding:8px 0">' + esc2(emptyTxt) + '</div>';
    var mx = Math.max(1, ...rows.map(function (r) { return Math.abs(r.val); }));
    return rows.map(function (r) {
      var w = Math.max(4, Math.min(100, Math.round(Math.abs(r.val) / mx * 100)));
      return '<div style="margin:5px 0"><div style="display:flex;justify-content:space-between;gap:6px;font-size:11.5px"><span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:65%">' + esc2(r.name) + '</span><b style="color:' + clr + ';white-space:nowrap">' + valFn(r) + '</b></div>' +
        '<div style="height:6px;border-radius:99px;background:rgba(148,163,184,.18);overflow:hidden;margin-top:2px"><div style="height:100%;width:' + w + '%;background:' + clr + ';border-radius:99px"></div></div></div>';
    }).join('');
  }

  function build() {
    var R = range(), a = R.a, b = R.b, C = cfg();
    var SLS = sales(a, b), prev = R.isAll ? [] : sales(R.pa, R.pb);
    var EX = expenses(a, b), prevEX = R.isAll ? [] : expenses(R.pa, R.pb);
    var PT = pts(a, b), prevPT = R.isAll ? [] : pts(R.pa, R.pb);
    var today0 = sodTs(now());
    var SLS_T = sales(today0, today0 + DAY), PT_T = pts(today0, today0 + DAY), EX_T = expenses(today0, today0 + DAY);

    var rev = sum(SLS, saleRev), cost = sum(SLS, function (x) { return n(x.qty) * n(x.cost); });
    var gross = rev - cost, exSum = sum(EX, function (x) { return n(x.amt); });
    var epFee = sum(PT, function (x) { return n(x.fee); }), epCost = sum(PT, function (x) { return n(x.cost); }), epNet = epFee - epCost;
    var net = gross + epNet - exSum;

    var pRev = sum(prev, saleRev), pGross = pRev - sum(prev, function (x) { return n(x.qty) * n(x.cost); });
    var pEpNet = sum(prevPT, epProfit), pEx = sum(prevEX, function (x) { return n(x.amt); });
    var pNet = pGross + pEpNet - pEx;

    var dayProfit = sum(SLS_T, saleProfit) + sum(PT_T, epProfit) - sum(EX_T, function (x) { return n(x.amt); });
    var remTarget = n(C.dailyProfitTarget) - dayProfit;
    var targetPct = n(C.dailyProfitTarget) > 0 ? Math.max(0, Math.min(100, Math.round(dayProfit / n(C.dailyProfitTarget) * 100))) : 0;

    // 14-day daily profit trend
    var trend14 = [];
    for (var di = 13; di >= 0; di--) {
      var da = today0 - di * DAY, db = da + DAY;
      var dv = sum(sales(da, db), saleProfit) + sum(pts(da, db), epProfit) - sum(expenses(da, db), function (x) { return n(x.amt); });
      trend14.push({ l: String(new Date(da).getDate()), v: r2(dv) });
    }

    // Products using real p.stock
    var pMap = {};
    SLS.forEach(function (x) {
      var id = x.pid || x.id || x.name || 'unknown';
      if (!pMap[id]) pMap[id] = { id: id, name: x.name || x.id || 'منتج', qty: 0, rev: 0, cost: 0, profit: 0, last: 0 };
      var p = pMap[id]; p.qty += n(x.qty); p.rev += saleRev(x); p.cost += n(x.qty) * n(x.cost); p.profit += saleProfit(x); p.last = Math.max(p.last, n(x.date));
      if (x.name) p.name = x.name;
    });
    var pArr = Object.keys(pMap).map(function (k) { var p = pMap[k]; p.margin = p.rev > 0 ? p.profit / p.rev * 100 : 0; return p; });
    var topProfitProd = topN(pArr, function (p) { return p.profit; }, 10);
    var topQtyProd = topN(pArr, function (p) { return p.qty; }, 10);
    var weakProd = pArr.filter(function (p) { return p.qty > 0 && p.margin < n(C.targetMargin); }).sort(function (a, b) { return (b.qty - a.qty) || (a.margin - b.margin); }).slice(0, 10);

    var prods = S.products || [];
    var stockouts = prods.filter(function (p) { return pStock(p) <= 0; });
    var lowStock = prods.filter(function (p) { var s = pStock(p); return s > 0 && s <= n(p.min || p.reorder || 5); });
    var sold30 = {};
    sales(now() - 30 * DAY, now() + 1).forEach(function (x) { var id = x.pid || x.id || x.name; if (id) sold30[id] = (sold30[id] || 0) + n(x.qty); });
    var daysCover = prods.map(function (p) { var id = p.id || p.name, st = pStock(p), v = n(sold30[id]) / 30; return { name: p.name || p.id, qty: st, v: v, days: v > 0 ? st / v : 9999, value: st * n(p.cost || p.price || 0) }; });
    var willOut = daysCover.filter(function (x) { return x.v > 0 && x.days <= n(C.reorderDays) && x.qty > 0; }).sort(function (a, b) { return a.days - b.days; }).slice(0, 10);
    var deadStock = prods.filter(function (p) { var id = p.id || p.name; return pStock(p) > 0 && !sold30[id]; }).slice(0, 10);
    var frozenValue = sum(deadStock, function (p) { return pStock(p) * n(p.cost || p.price || 0); });

    // Customers / EP using real bal
    var epMap = {};
    PT.forEach(function (x) {
      var k = personKey(x);
      if (!epMap[k]) epMap[k] = { key: k, pid: x.pid || '', name: personName(x), n: 0, amt: 0, profit: 0, fee: 0, last: 0 };
      var o = epMap[k]; o.n++; o.amt += n(x.amt); o.profit += epProfit(x); o.fee += n(x.fee); o.last = Math.max(o.last, n(x.date));
      if (x.pid && !o.pid) { o.pid = x.pid; o.name = nameOf(x.pid) || o.name; }
    });
    var epArr = Object.keys(epMap).map(function (k) { return epMap[k]; });
    var topEp = topN(epArr, function (x) { return x.profit; }, 5);
    var worstEp = epArr.filter(function (x) { return x.profit < 0 || (x.amt > 0 && (x.profit / x.amt * 100) < n(C.minFeePct)); }).sort(function (a, b) { return a.profit - b.profit; }).slice(0, 8);
    var lowFeeTx = PT.filter(function (x) { return n(x.amt) > 0 && (n(x.fee) / n(x.amt) * 100) < n(C.minFeePct); }).slice(0, 10);

    var epAll = (S.ep || []).map(function (e) { var inf = epInfoSafe(e.id); return { id: e.id, name: e.name || '—', net: n(inf.bal), pending: n(inf.pending), due: inf.due, open: (inf.open || []).length }; });
    var dueTotal = sum(epAll, function (x) { return Math.max(0, x.net); });
    var pendingTotal = sum(epAll, function (x) { return x.pending; });
    var overdue = epAll.filter(function (x) { return x.net > 0 && x.due && n(x.due) < now(); }).sort(function (a, b) { return n(a.due) - n(b.due); }).slice(0, 10);
    var creditRisk = epAll.filter(function (x) { return Math.max(0, x.net) + x.pending > n(C.creditLimit); }).slice(0, 10);

    // Wallets with real split IN/OUT limits
    var providers = (typeof PV !== 'undefined' && PV && PV.length) ? PV : uniq((S.pt || []).map(function (x) { return x && x.prov; }).filter(Boolean));
    var ms = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();
    var walRows = providers.map(function (v) {
      var l = walLim(v);
      var inD = walFlowSplit(v, 'in', today0, today0 + DAY), outD = walFlowSplit(v, 'out', today0, today0 + DAY);
      var inM = walFlowSplit(v, 'in', ms, now() + DAY), outM = walFlowSplit(v, 'out', ms, now() + DAY);
      return { v: v, bal: walBal(v), inD: inD, outD: outD, inM: inM, outM: outM, l: l };
    });
    var nearLimit = walRows.filter(function (w) {
      return (w.l.inD > 0 && w.inD / w.l.inD >= 0.8) || (w.l.outD > 0 && w.outD / w.l.outD >= 0.8) ||
        (w.l.inM > 0 && w.inM / w.l.inM >= 0.8) || (w.l.outM > 0 && w.outM / w.l.outM >= 0.8);
    });

    var expenseRatio = (gross + epNet) > 0 ? (exSum / (gross + epNet) * 100) : 0;
    var avgDailyExp = sum(expenses(now() - 30 * DAY, now() + 1), function (x) { return n(x.amt); }) / 30;
    var cashCover = avgDailyExp > 0 ? (sum(walRows, function (w) { return w.bal; }) / avgDailyExp) : 999;

    var lastSeen = {};
    (S.sales || []).forEach(function (x) { var k = String(x.cust || x.customer || x.cname || '').trim(); if (k) lastSeen['s:' + k] = Math.max(lastSeen['s:' + k] || 0, n(x.date)); });
    (S.pt || []).forEach(function (x) { var k = personKey(x); lastSeen[k] = Math.max(lastSeen[k] || 0, n(x.date)); });
    var dormant = Object.keys(lastSeen).map(function (k) { return { k: k, last: lastSeen[k], days: daysAgo(lastSeen[k]) }; }).filter(function (x) { return x.days >= n(C.dormantDays); }).sort(function (a, b) { return b.days - a.days; }).slice(0, 10);

    var wr = (S.wr || []).filter(function (x) { return inR(x.date, a, b) || R.isAll; });
    var wrDiff = sum(wr, function (x) { return n(x.diff); }), wrShort = sum(wr.filter(function (x) { return n(x.diff) < 0; }), function (x) { return n(x.diff); });
    var byHour = {}; PT_T.forEach(function (x) { var h = new Date(n(x.date)).getHours(); byHour[h] = (byHour[h] || 0) + n(x.amt); });
    var peakH = Object.keys(byHour).sort(function (a, b) { return byHour[b] - byHour[a]; })[0];

    var alerts = [];
    if (remTarget > 0) alerts.push('باقي ' + money(remTarget) + ' لتحقيق هدف اليوم');
    if (nearLimit.length) alerts.push(nearLimit.length + ' محفظة قرب الحد');
    if (overdue.length) alerts.push(overdue.length + ' عميل متأخر');
    if (willOut.length) alerts.push(willOut.length + ' صنف قرب النفاد');

    var items = [];
    items.push([1, 'هدف يومي صافي ربح', '<b>' + money(dayProfit) + '</b> من هدف <b>' + money(C.dailyProfitTarget) + '</b> — المتبقي: <b class="' + (remTarget <= 0 ? 'ok' : 'warn') + '">' + money(Math.max(0, remTarget)) + '</b>', 'متابعة الهدف يوميًا ترفع الانضباط وتكشف التراجع مبكرًا.', 'راجع المبيعات والعمولات قبل الإغلاق.', remTarget <= 0 ? 'ok' : 'warn', remTarget <= 0 ? 'متحقق' : 'تحت الهدف']);
    var lowMarginSales = SLS.filter(function (x) { var r = saleRev(x); var m = r > 0 ? saleProfit(x) / r * 100 : 0; return r > 0 && m < n(C.targetMargin); });
    items.push([2, 'تنبيه هامش منخفض وقت البيع', 'عمليات بهامش أقل من ' + pct(C.targetMargin) + ': <b class="' + (lowMarginSales.length ? 'warn' : 'ok') + '">' + ar(lowMarginSales.length) + '</b>', 'بيع بحجم مع هامش ضعيف يرفع التعب ولا يرفع الربح.', 'ارفع السعر أو راجع التكلفة.', lowMarginSales.length ? 'warn' : 'ok', lowMarginSales.length ? 'راجع' : 'ممتاز']);
    items.push([3, 'أفضل 10 منتجات ربحًا', topProfitProd.slice(0, 3).map(function (p) { return esc2(p.name) + ' (' + money(p.profit) + ')'; }).join('، ') || 'لا بيانات', 'الأكثر مبيعًا ليس دائمًا الأكثر ربحًا.', 'أبرز الأعلى ربحًا في الواجهة.', topProfitProd.length ? 'ok' : 'warn', topProfitProd.length ? 'متاح' : 'لا بيانات']);
    items.push([4, 'منتجات تتباع ومش بتكسب', weakProd.length ? ('<b class="warn">' + ar(weakProd.length) + '</b> منتج: ' + weakProd.slice(0, 3).map(function (p) { return esc2(p.name) + ' ' + pct(p.margin); }).join('، ')) : 'لا يوجد', 'الهامش الضعيف يستنزف وقت ومخزون.', 'أعد التسعير أو استبدل المنتج.', weakProd.length ? 'warn' : 'ok', weakProd.length ? 'راجع' : 'سليم']);
    var pairMap = {}, byCustDay = groupBy(SLS.filter(function (x) { return x.customer || x.cust; }), function (x) { return String(x.customer || x.cust) + '|' + sodTs(x.date); });
    Object.keys(byCustDay).forEach(function (k) { var names = uniq(byCustDay[k].map(function (x) { return x.name; }).filter(Boolean)); names.sort(); for (var i = 0; i < names.length; i++) for (var j = i + 1; j < names.length; j++) { var kk = names[i] + ' + ' + names[j]; pairMap[kk] = (pairMap[kk] || 0) + 1; } });
    var pairs = Object.keys(pairMap).map(function (k) { return { k: k, c: pairMap[k] }; }).sort(function (a, b) { return b.c - a.c; }).slice(0, 5);
    items.push([5, 'سلة مقترحة (Bundling)', pairs.length ? pairs.map(function (p) { return esc2(p.k) + ' ×' + ar(p.c); }).join('<br>') : 'سجّل اسم العميل في البيع لاكتشاف الباقات', 'المنتجات المشتراة معاً ترفع الفاتورة.', 'اعمل عرض باقة جاهز.', pairs.length ? 'ok' : 'warn', pairs.length ? 'فرصة' : 'اجمع بيانات']);
    var staleCost = prods.filter(function (p) { var d = n(p.costDate || p.lastCostDate || p.updated); return d && daysAgo(d) > 30 && sold30[p.id || p.name]; });
    items.push([6, 'تنبيه سعر تكلفة قديم', staleCost.length ? '<b class="warn">' + ar(staleCost.length) + '</b> منتج متحرك بتكلفة قديمة' : 'لا يوجد', 'تكلفة قديمة = ربح وهمي.', 'حدّث تكلفة الأصناف المتحركة.', staleCost.length ? 'warn' : 'ok', staleCost.length ? 'حدّث' : 'محدث']);
    items.push([7, 'حد أدنى للعمولة (دفع إلكتروني)', 'عمليات تحت ' + pct(C.minFeePct) + ': <b class="' + (lowFeeTx.length ? 'warn' : 'ok') + '">' + ar(lowFeeTx.length) + '</b>', 'رسوم قليلة قد تسبب خسارة.', 'ضع حد أدنى للعمولة.', lowFeeTx.length ? 'warn' : 'ok', lowFeeTx.length ? 'راجع' : 'مضبوط']);
    items.push([8, 'Watchlist صباحي', 'مستحق: ' + money(dueTotal) + ' · معلّق: ' + money(pendingTotal) + ' · محافظ قرب الحد: ' + ar(nearLimit.length) + ' · قرب النفاد: ' + ar(willOut.length), 'مراجعة سريعة صباحاً تمنع المفاجآت.', 'ابدأ يومك بها.', (dueTotal > 0 || pendingTotal > 0 || nearLimit.length || willOut.length) ? 'warn' : 'ok', (dueTotal > 0 || nearLimit.length || willOut.length) ? 'انتباه' : 'هادئ']);
    items.push([9, 'قائمة تحصيل اليوم', overdue.length ? overdue.map(function (x) { return esc2(x.name) + ' (' + money(x.net) + ')'; }).slice(0, 5).join('<br>') : 'لا متأخرات واضحة', 'التحصيل المتأخر يقتل السيولة.', 'تواصل مع الأقدم أولاً.', overdue.length ? 'bad' : 'ok', overdue.length ? ar(overdue.length) + ' متأخر' : 'تمام']);
    var pendingToday = sum(PT_T.filter(function (x) { return !!x.pend && !x.credit; }), function (x) { return n(x.amt); });
    items.push([10, 'إغلاق يومي (Daily Close)', 'ربح اليوم ' + money(dayProfit) + ' · معلّق اليوم ' + money(pendingToday) + ' · مصروف اليوم ' + money(sum(EX_T, function (x) { return n(x.amt); })), 'الإغلاق اليومي يكشف الفجوات مبكرًا.', 'سوِّ الدرج والمحافظ يومياً.', pendingToday > 0 ? 'warn' : 'ok', pendingToday > 0 ? 'معلّق مفتوح' : 'جاهز']);
    items.push([11, 'تسعير ذكي حسب الشريحة', 'متوسط العمولة الفعلية: ' + pct(epFee > 0 ? epFee / Math.max(1, sum(PT, function (x) { return n(x.amt); })) * 100 : 0), 'عمولة ثابتة على المبالغ الكبيرة تقلل الهامش.', 'استخدم جدول الشرائح في مركز العمليات.', 'warn', 'تحسين']);
    var byType = {}; PT.forEach(function (x) { var k = x.type || 'other'; if (!byType[k]) byType[k] = { n: 0, profit: 0, amt: 0 }; byType[k].n++; byType[k].profit += epProfit(x); byType[k].amt += n(x.amt); });
    var weakType = Object.keys(byType).map(function (k) { return { k: k, v: byType[k] }; }).sort(function (a, b) { return a.v.profit - b.v.profit; })[0];
    items.push([12, 'ربحية حسب نوع الخدمة', weakType ? ('أضعف نوع: <b>' + esc2((typeof TL !== 'undefined' && TL[weakType.k]) || weakType.k) + '</b> صافي ' + money(weakType.v.profit)) : 'لا بيانات', 'نوع منخفض الهامش يستهلك وقتك.', 'ارفع سعره أو قلل اعتماده.', (weakType && weakType.v.profit < 0) ? 'bad' : 'warn', 'راجع']);
    var abnormal = PT.filter(function (x) { return n(x.amt) > 0 && (n(x.fee) === 0 || (n(x.fee) / n(x.amt) * 100) < 0.1 || n(x.amt) > 50000); });
    items.push([13, 'كشف عمليات شاذة', abnormal.length ? '<b class="warn">' + ar(abnormal.length) + '</b> عملية للمراجعة' : 'لا شذوذ واضح', 'الاستثناءات تسرب الربح.', 'راجع العمليات الكبيرة وصفر العمولة.', abnormal.length ? 'warn' : 'ok', abnormal.length ? 'راجع' : 'سليم']);
    items.push([14, 'حد ائتمان لكل عميل دفع', creditRisk.length ? creditRisk.slice(0, 5).map(function (x) { return esc2(x.name) + ' (' + money(Math.max(0, x.net) + x.pending) + ')'; }).join('<br>') : 'لا تجاوز واضح', 'الائتمان المفتوح يحبس الكاش.', 'فعّل حد ' + money(C.creditLimit) + '.', creditRisk.length ? 'bad' : 'ok', creditRisk.length ? 'تجاوز' : 'ملتزم']);
    items.push([15, 'تقرير كاش مقفول', 'آجل ' + money(dueTotal) + ' + معلّق ' + money(pendingTotal) + ' = <b class="bad">' + money(dueTotal + pendingTotal) + '</b>', 'المال المحتجز يوقف التدوير.', 'حصّل الآجل واقفل المعلّق يومياً.', (dueTotal + pendingTotal) > 0 ? 'warn' : 'ok', (dueTotal + pendingTotal) > 0 ? 'محبوس' : 'حر']);
    items.push([16, 'تنبيه ذروة السيولة', 'ذروة اليوم: ' + (peakH != null ? peakH + ':00' : '—') + ' · محافظ قرب الحد: ' + ar(nearLimit.length), 'نفاد الحد وقت الذروة يضيع عمليات.', 'وزّع السيولة على المحافظ قبل الذروة.', nearLimit.length ? 'warn' : 'ok', nearLimit.length ? 'جهّز' : 'جاهز']);
    var byProv = {}; PT.forEach(function (x) { var k = x.prov || 'غير محدد'; if (!byProv[k]) byProv[k] = { prov: k, amt: 0, profit: 0, fee: 0, cost: 0, n: 0 }; var o = byProv[k]; o.n++; o.amt += n(x.amt); o.profit += epProfit(x); o.fee += n(x.fee); o.cost += n(x.cost); });
    var provArr = Object.keys(byProv).map(function (k) { var o = byProv[k]; o.margin = o.amt > 0 ? o.profit / o.amt * 100 : 0; return o; }).sort(function (a, b) { return b.profit - a.profit; });
    items.push([17, 'مقارنة مزودين بديلة', provArr.slice(0, 4).map(function (p) { return esc2(p.prov) + ': صافي ' + money(p.profit) + ' / هامش ' + pct(p.margin); }).join('<br>') || 'لا بيانات', 'نفس الخدمة قد تعطي هامش أفضل عبر مزود آخر.', 'حوّل الحجم للمزود الأعلى هامشاً.', provArr.length ? 'ok' : 'warn', 'قارن']);
    var targetGap = PT.filter(function (x) { return n(x.amt) > 0 && (n(x.fee) / n(x.amt) * 100) < n(C.minFeePct); });
    var lost = sum(targetGap, function (x) { return (n(C.minFeePct) / 100 * n(x.amt)) - n(x.fee); });
    items.push([18, 'هدف هامش لكل خدمة', 'فجوة العمولة تحت الهدف: <b class="warn">' + money(Math.max(0, lost)) + '</b>', 'الانحراف البسيط يتراكم شهرياً.', 'اضبط هدف هامش لكل نوع.', lost > 0 ? 'warn' : 'ok', lost > 0 ? 'فجوة' : 'ضمن الهدف']);
    items.push([19, 'تحليل فقد الربح', 'ربح دفع فعلي: ' + money(epNet) + ' · منخفضة العمولة: ' + ar(targetGap.length), 'معرفة سبب الفقد أهم من الرقم.', 'راجع التسعير والعمليات المجانية.', targetGap.length ? 'warn' : 'ok', targetGap.length ? 'يوجد فقد' : 'سليم']);
    items.push([20, 'تصنيف عملاء الدفع', 'نجم: ' + ar(topEp.length) + ' · ضعيف: ' + ar(worstEp.length) + ' · متجاوز حد: ' + ar(creditRisk.length), 'كل شريحة لها إجراء مختلف.', 'كافئ النجم وحصّل من الخطر.', (worstEp.length || creditRisk.length) ? 'warn' : 'ok', 'مصنف']);
    items.push([21, 'نقطة إعادة طلب تلقائية', willOut.length ? willOut.slice(0, 5).map(function (x) { return esc2(x.name) + ' (يكفي ' + ar(Math.ceil(x.days)) + ' يوم)'; }).join('<br>') : 'لا أصناف حرجة الآن', 'النفاد = بيع ضائع وعميل ضائع.', 'اطلب ما ينفد خلال ' + ar(C.reorderDays) + ' يوم.', willOut.length ? 'bad' : 'ok', willOut.length ? 'اطلب' : 'آمن']);
    items.push([22, 'كمية طلب مقترحة', willOut.length ? willOut.slice(0, 3).map(function (x) { return esc2(x.name) + ': اطلب ' + ar(Math.max(1, Math.ceil(x.v * 30 - x.qty))); }).join('<br>') : 'لا حاجة حالية', 'توازن بين النفاد وتجميد الكاش.', 'غطّي 30 يوم للأصناف السريعة.', willOut.length ? 'warn' : 'ok', 'محسوب']);
    items.push([23, 'تجميد بضاعة راكدة', deadStock.length ? '<b class="warn">' + ar(deadStock.length) + '</b> صنف راكد بقيمة ' + money(frozenValue) : 'لا راكد واضح', 'الراكد كاش مجمد.', 'اعمل خصم أو باقة.', deadStock.length ? 'warn' : 'ok', deadStock.length ? 'مجمد' : 'سليم']);
    items.push([24, 'تنبيه نفاد قبل الوقوع', lowStock.length ? ar(lowStock.length) + ' صنف تحت الحد الأدنى' : 'لا يوجد', 'تنبيه مبكر أرخص من نفاد مفاجئ.', 'راجع حد إعادة الطلب.', lowStock.length ? 'warn' : 'ok', lowStock.length ? 'منخفض' : 'جيد']);
    var discSales = SLS.filter(function (x) { return n(x.disc || x.discount || 0) > 0; });
    items.push([25, 'هامش بعد خصم فعلي', discSales.length ? ar(discSales.length) + ' بيعة بخصم' : 'لا خصومات بالفترة', 'الخصم قد يأكل الربح.', 'احسب الهامش بعد الخصم.', discSales.length ? 'warn' : 'ok', discSales.length ? 'راقب' : 'سليم']);
    var supArr = (Array.isArray(S.sp) && S.sp.length) ? S.sp : (S.suppliers || S.sups || []);
    items.push([26, 'تحليل موردين', supArr.length ? ar(supArr.length) + ' مورد مسجل' : 'لا موردون مسجلون', 'المورد يؤثر على الهامش والتوفر.', 'قيّم أسعار وجودة كل مورد.', supArr.length ? 'ok' : 'warn', supArr.length ? 'موجود' : 'أضف موردين']);
    var abc = prods.map(function (p) { return { name: p.name || p.id, value: pStock(p) * n(p.cost || p.price || 0) }; }).sort(function (a, b) { return b.value - a.value; });
    var totalVal = sum(abc, function (x) { return x.value; }), cumV = 0, Acount = 0;
    abc.forEach(function (x) { cumV += x.value; if (totalVal > 0 && cumV / totalVal <= 0.8) Acount++; });
    items.push([27, 'خريطة أصناف ABC', 'أصناف A (80% من القيمة): <b>' + ar(Acount || Math.min(5, abc.length)) + '</b> من ' + ar(abc.length), 'التركيز على A يعطي أكبر أثر.', 'جرد A أسبوعياً.', abc.length ? 'ok' : 'warn', 'مصنف']);
    items.push([28, 'تنبيه تذبذب التكلفة', staleCost.length ? 'توجد أصناف تحتاج تحديث تكلفة' : 'لا مؤشرات قوية', 'ارتفاع التكلفة يقتل الهامش.', 'حدّث التكلفة مع كل شراء.', staleCost.length ? 'warn' : 'ok', staleCost.length ? 'راجع' : 'مستقر']);
    items.push([29, 'جرد دوري ذكي', 'اقترح جرد ' + ar(Math.min(10, Math.max(5, topQtyProd.length))) + ' أصناف سريعة اليوم', 'جرد صغير متكرر أدق وأسهل.', 'ابدأ بأصناف A.', 'ok', 'ابدأ']);
    items.push([30, 'تقرير تلف/هالك/مرتجع', 'راقب سجل حركة المخزون بانتظام', 'الهالك غير المسجل = ربح وهمي.', 'وسم كل هالك/مرتجع.', 'warn', 'تتبع']);
    var custSales = groupBy(SLS.filter(function (x) { return x.customer || x.cust; }), function (x) { return String(x.customer || x.cust); });
    var custArr = Object.keys(custSales).map(function (k) { var arr = custSales[k]; return { name: k, n: arr.length, rev: sum(arr, saleRev), profit: sum(arr, saleProfit) }; });
    var topCust = topN(custArr, function (x) { return x.profit; }, 5);
    items.push([31, 'شرائح عملاء RFM', topCust.length ? 'الأفضل: ' + topCust.slice(0, 3).map(function (x) { return esc2(x.name); }).join('، ') : 'بحاجة لاسم عميل في البيع', 'كل شريحة تستحق معاملة مختلفة.', 'راجع ذكاء العملاء BI للتفاصيل.', custArr.length ? 'ok' : 'warn', custArr.length ? 'متاح' : 'اجمع بيانات']);
    items.push([32, 'عملاء نائمون', dormant.length ? ar(dormant.length) + ' عميل بلا نشاط منذ ' + ar(C.dormantDays) + '+ يوم' : 'لا نائمون حسب المعيار', 'الاستعادة أرخص من عميل جديد.', 'أرسل عرض واتساب.', dormant.length ? 'warn' : 'ok', dormant.length ? 'فعّل حملة' : 'نشط']);
    items.push([33, 'أفضل عملاء قيمة', topCust.length ? topCust.map(function (x) { return esc2(x.name) + ' ' + money(x.profit); }).slice(0, 5).join('<br>') : 'لا بيانات', 'ركز على الربح لا الضجيج.', 'قدّم لهم أولوية.', topCust.length ? 'ok' : 'warn', 'تابع']);
    items.push([34, 'برنامج ولاء بالشرائح', ar(custArr.length) + ' عميل مسجل', 'الولاء يرفع التكرار.', 'ذهبي / فضي حسب الربح.', custArr.length ? 'ok' : 'warn', 'صمم']);
    var quotes = S.quotes || S.offers || [];
    items.push([35, 'استرداد عروض أسعار', quotes.length ? ar(quotes.length) + ' عرض مسجل' : 'لا عروض مسجلة', 'تابع العرض خلال 24 ساعة.', 'فعّل المتابعة السريعة.', quotes.length ? 'ok' : 'warn', quotes.length ? 'تابع' : 'فعّل']);
    items.push([36, 'سبب خسارة العميل', 'أضف وسم السبب عند فقدان عميل', 'بدون سبب لا تحسين.', 'سعر / نفاد / تأخير / جودة.', 'warn', 'تتبع']);
    items.push([37, 'Cross-sell دفع/منتجات', 'راجع مركز الذكاء التحليلي للقائمة الكاملة', 'العميل المزدوج أعلى قيمة.', 'اعرض خدمة أو صنف مكمل.', 'ok', 'نفّذ']);
    items.push([38, 'حملة واتساب مستهدفة', 'الأولوية: المربح ← النائم ← المتأخر', 'رسالة مخصصة أفضل من عامة.', 'ابدأ من عملاء الذكاء التحليلي.', 'ok', 'ابدأ']);
    items.push([39, 'مؤشر رضا مبسط', 'تقييم 1–5 بعد العمليات الكبيرة', 'يحافظ على كبار العملاء.', 'اسأل العميل بعد التسليم.', 'warn', 'أضف']);
    items.push([40, 'تكلفة اكتساب عميل', 'وسم مصروف الإعلان لقياس CAC', 'بدون CAC التوسع مخاطرة.', 'سجّل مصدر العميل.', 'warn', 'تتبع']);
    items.push([41, 'توقع سيولة 14 يوم', 'تغطية نقدية: <b>' + (cashCover >= 999 ? '∞' : ar(Math.round(cashCover)) + ' يوم') + '</b>', 'التوقع يمنع الصدمات.', 'راجع مركز السيولة.', cashCover >= n(C.cashCoverDays) ? 'ok' : 'warn', cashCover >= n(C.cashCoverDays) ? 'آمن' : 'خطر']);
    items.push([42, 'فلوسك عند الناس', 'مستحق+معلّق = ' + money(dueTotal + pendingTotal), 'تحدّ من دوران الكاش.', 'حصّل وقلّل الآجل.', (dueTotal + pendingTotal) > 0 ? 'warn' : 'ok', (dueTotal + pendingTotal) > 0 ? 'مقيد' : 'حر']);
    items.push([43, 'سياسة تحصيل آلي', overdue.length ? ar(overdue.length) + ' حالة تحتاج تذكير' : 'لا متأخرات', 'التذكير المنتظم يقلل DSO.', 'قبل الاستحقاق وبعده بـ 3 أيام.', overdue.length ? 'warn' : 'ok', overdue.length ? 'أرسل' : 'جاهز']);
    items.push([44, 'المصروف ÷ مجمل الربح', 'النسبة: <b class="' + (expenseRatio > n(C.maxExpenseRatio) ? 'bad' : 'ok') + '">' + pct(expenseRatio) + '</b> (حد ' + pct(C.maxExpenseRatio) + ')', 'المصروف يأكل الربح بصمت.', 'ضع سقف أسبوعي.', expenseRatio > n(C.maxExpenseRatio) ? 'bad' : 'ok', expenseRatio > n(C.maxExpenseRatio) ? 'مرتفع' : 'مضبوط']);
    var fixedEx = EX.filter(function (x) { return /ايجار|كهرب|راتب|انترنت|إيجار|مرتبات/i.test(String(x.d || x.note || x.cat || '')); });
    items.push([45, 'مصروف ثابت / متغير', 'ثابت مكتشف: ' + money(sum(fixedEx, function (x) { return n(x.amt); })) + ' من ' + money(exSum), 'فصل الثابت عن المتغير يسهّل الضبط.', 'صنّف كل مصروف.', 'ok', 'صنّف']);
    items.push([46, 'حد سحب نقدي يومي', 'مصروفات اليوم: ' + money(sum(EX_T, function (x) { return n(x.amt); })), 'السحب العشوائي يكسر الكاش.', 'ضع حد يومي.', 'warn', 'ضع حد']);
    items.push([47, 'مؤشر أمان سيولة', 'تغطية: ' + (cashCover >= 999 ? '∞' : ar(Math.round(cashCover)) + ' يوم') + ' (هدف ' + ar(C.cashCoverDays) + ')', 'وسادة سيولة قبل التوسع.', 'احتفظ بمصروف ' + ar(C.cashCoverDays) + ' أيام.', cashCover >= n(C.cashCoverDays) ? 'ok' : 'warn', cashCover >= n(C.cashCoverDays) ? 'آمن' : 'ضعيف']);
    items.push([48, 'تسوية محافظ إلزامية', 'فرق تسويات: ' + money(wrDiff) + ' (عجز ' + money(wrShort) + ')', 'التسوية تمنع الفقد.', 'سوِّ كل محفظة نهاية اليوم.', Math.abs(wrDiff) > 0 ? 'warn' : 'ok', Math.abs(wrDiff) > 0 ? 'يوجد فرق' : 'متزن']);
    items.push([49, 'Dashboard تنفيذي صباحي', 'صافي ' + money(net) + ' · مستحق ' + money(dueTotal) + ' · نفاد ' + ar(willOut.length), 'قرار يومي أسرع من تقرير شهري.', 'افتحها أول اليوم.', 'ok', 'جاهز']);
    var kpiScore = [net >= 0, expenseRatio <= n(C.maxExpenseRatio), dueTotal <= n(C.creditLimit), willOut.length === 0, wrDiff === 0, dayProfit >= n(C.dailyProfitTarget)].filter(Boolean).length;
    items.push([50, 'مراجعة أسبوعية KPI', 'درجة سريعة: <b>' + ar(kpiScore) + '/6</b> ضمن الهدف', 'المراجعة الأسبوعية تثبت التحسن.', 'ربح، هامش، دوران، DSO، عجز، مصروف.', kpiScore >= 4 ? 'ok' : 'warn', kpiScore >= 4 ? 'جيد' : 'خطة']);

    var groups = [
      { id: 'ga', title: 'أ) قرارات يومية تزيد الربح فوراً', short: 'يومية', from: 1, to: 10 },
      { id: 'gb', title: 'ب) الدفع الإلكتروني (CFO)', short: 'الدفع', from: 11, to: 20 },
      { id: 'gc', title: 'ج) المخزون والمشتريات', short: 'المخزون', from: 21, to: 30 },
      { id: 'gd', title: 'د) العملاء والاحتفاظ والتوسع', short: 'العملاء', from: 31, to: 40 },
      { id: 'ge', title: 'هـ) الكاش والسيولة والمخاطر', short: 'السيولة', from: 41, to: 48 },
      { id: 'gf', title: 'و) لوحة القيادة والتشغيل', short: 'القيادة', from: 49, to: 50 }
    ];

    var okCnt = items.filter(function (x) { return x[5] === 'ok'; }).length;
    var wnCnt = items.filter(function (x) { return x[5] === 'warn'; }).length;
    var bdCnt = items.filter(function (x) { return x[5] === 'bad'; }).length;
    var qNorm = F_Q.trim().toLowerCase();
    var filtered = items.filter(function (x) {
      if (F_ST !== 'all' && x[5] !== F_ST) return false;
      if (F_GRP !== 'all') { var gr = groups.find(function (g) { return g.id === F_GRP; }); if (gr && (x[0] < gr.from || x[0] > gr.to)) return false; }
      if (qNorm && (x[1] + ' ' + x[3] + ' ' + x[4]).toLowerCase().indexOf(qNorm) === -1) return false;
      return true;
    });

    var dltNet = (!R.isAll && Math.abs(pNet) > 0.01) ? Math.round((net - pNet) / Math.abs(pNet) * 100) : null;
    var tBar = (typeof window !== 'undefined' && window.mdxTime) ? window.mdxTime.barHtml('growth', { compact: true }) : '';
    var html = '';
    html += '<div class="card" style="background:linear-gradient(135deg,rgba(15,118,110,.14),rgba(37,99,235,.08));border:1px solid rgba(15,118,110,.22)">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">' +
      '<div><b style="font-size:18px">🚀 مركز النمو والتحليل (50 قرار)</b>' +
      '<div class="mut" style="font-size:12px;margin-top:3px">مقارنات + شارتات نمو + مخزون حقيقي + حدود محافظ منفصلة · ' + esc2(R.label) + '</div></div>' +
      '<button type="button" class="btn g sm" id="grCsv">⬇️ CSV</button></div>' +
      (tBar ? '<div style="margin-top:10px;padding:6px 8px;border-radius:11px;background:var(--card);border:1px solid var(--bd)">' + tBar + '</div>' : '') +
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:8px;margin-top:10px">' +
      kpi('صافي الفترة', money(net), dltNet == null ? (R.isAll ? 'كل الوقت' : 'مقارنة بالفترة السابقة') : (dltNet >= 0 ? '▲ ' : '▼ ') + Math.abs(dltNet) + '% عن السابق', net >= 0 ? '#10b981' : '#ef4444') +
      kpi('ربح اليوم', money(dayProfit), 'الهدف ' + money(C.dailyProfitTarget) + ' (' + targetPct + '%)', dayProfit >= n(C.dailyProfitTarget) ? '#10b981' : '#f59e0b') +
      kpi('مستحقات مفتوحة', money(dueTotal), 'معلّق ' + money(pendingTotal), dueTotal > 0 ? '#ef4444' : '#10b981') +
      kpi('درجة KPI', ar(kpiScore) + ' / 6', alerts.length + ' تنبيه حرج', kpiScore >= 4 ? '#10b981' : '#f59e0b') +
      '</div>' +
      '<div style="margin-top:10px"><div style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:3px"><span>تقدّم هدف ربح اليوم</span><b>' + targetPct + '%</b></div>' +
      '<div style="height:8px;border-radius:99px;background:rgba(148,163,184,.2);overflow:hidden"><div style="height:100%;width:' + targetPct + '%;background:' + (targetPct >= 100 ? '#10b981' : targetPct >= 50 ? '#f59e0b' : '#ef4444') + ';border-radius:99px"></div></div></div></div>';

    // Interactive Charts Grid
    html += '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(265px,1fr));gap:10px;margin-bottom:10px">' +
      '<div class="card" style="margin:0"><b style="font-size:13.5px">⚖️ الحالي × الفترة السابقة</b>' + svgCompare({ rev: rev, gross: gross, epNet: epNet, ex: exSum, net: net }, { rev: pRev, gross: pGross, epNet: pEpNet, ex: pEx, net: pNet }) + '</div>' +
      '<div class="card" style="margin:0"><b style="font-size:13.5px">📈 صافي الربح آخر 14 يوم</b>' + svgTrend14(trend14) + '</div>' +
      '<div class="card" style="margin:0"><b style="font-size:13.5px">🏆 أعلى 5 منتجات ربحاً</b>' + hBars(topProfitProd.slice(0, 5).map(function (p) { return { name: p.name, val: p.profit }; }), '#10b981', 'لا مبيعات في الفترة', function (r) { return money(r.val); }) + '</div>' +
      '<div class="card" style="margin:0"><b style="font-size:13.5px">⏳ قرب النفاد (' + willOut.length + ') / راكد (' + deadStock.length + ')</b>' + hBars(willOut.slice(0, 5).map(function (w) { return { name: w.name, val: Math.max(1, n(C.reorderDays) - w.days), days: w.days }; }), '#ef4444', 'المخزون متوازن حالياً ✅', function (r) { return 'يكفي ' + Math.ceil(r.days) + ' يوم'; }) + '</div>' +
      '</div>';

    // Filters
    html += '<div class="card" style="padding:10px 12px;margin-bottom:10px">' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">' +
      [['all', 'الكل (' + items.length + ')'], ['bad', '🚨 خطر (' + bdCnt + ')'], ['warn', '⚠️ راجع (' + wnCnt + ')'], ['ok', '✅ سليم (' + okCnt + ')']].map(function (st) {
        return '<button type="button" class="btn ' + (F_ST === st[0] ? '' : 'g') + ' sm" data-grst="' + st[0] + '">' + st[1] + '</button>';
      }).join('') +
      '<input id="grSearch" type="search" value="' + esc2(F_Q) + '" placeholder="🔍 ابحث في البنود..." style="flex:1;min-width:160px;min-height:34px;padding:4px 10px;font-size:12px">' +
      '</div>' +
      '<div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:8px">' +
      '<button type="button" class="btn ' + (F_GRP === 'all' ? '' : 'g') + ' sm" data-grgrp="all" style="font-size:11px;min-height:28px;padding:2px 9px">كل الأقسام</button>' +
      groups.map(function (gr) {
        return '<button type="button" class="btn ' + (F_GRP === gr.id ? '' : 'g') + ' sm" data-grgrp="' + gr.id + '" style="font-size:11px;min-height:28px;padding:2px 9px">' + esc2(gr.short) + '</button>';
      }).join('') + '</div></div>';

    if (!filtered.length) {
      html += '<div class="card empty">لا توجد بنود مطابقة للفلتر</div>';
    } else {
      groups.forEach(function (gr) {
        var sl = filtered.filter(function (it) { return it[0] >= gr.from && it[0] <= gr.to; });
        if (!sl.length) return;
        html += '<div style="margin:10px 0 6px;padding:6px 10px;border-radius:10px;background:var(--surf-2,rgba(148,163,184,.12));display:flex;justify-content:space-between;align-items:center">' +
          '<b style="font-size:14px">' + esc2(gr.title) + '</b><small class="mut">' + sl.length + ' بند</small></div>' +
          sl.map(function (it) { return card(it[0], it[1], it[2], it[3], it[4], it[5], it[6]); }).join('');
      });
    }

    html += '<details class="card" style="margin-top:10px"><summary style="cursor:pointer;font-weight:700">⚙️ أهداف سريعة (تُحفظ محليًا)</summary>' +
      '<div style="margin-top:8px;display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px">' +
      inp('هدف ربح يومي', 'g_daily', C.dailyProfitTarget) + inp('أقل هامش/عمولة %', 'g_fee', C.minFeePct) +
      inp('حد ائتمان عميل دفع', 'g_credit', C.creditLimit) + inp('حد مصروف/ربح %', 'g_expr', C.maxExpenseRatio) +
      inp('أيام خطر النفاد', 'g_reorder', C.reorderDays) + inp('أيام عميل نائم', 'g_dormant', C.dormantDays) +
      '</div><div style="margin-top:8px"><button type="button" class="btn sm" id="grSaveCfg">💾 حفظ الأهداف</button></div></details>';

    window.__mgdGrowthLast = { R: R, items: items.map(function (it) { return { no: it[0], title: it[1], status: it[6] }; }) };
    return html;
  }

  function kpi(title, value, sub, tone) {
    return '<div class="card" style="margin:0;padding:11px 12px;border-top:3px solid ' + (tone || '#0f766e') + ';min-width:0">' +
      '<small style="color:var(--mut);font-size:11px">' + esc2(title) + '</small>' +
      '<b style="display:block;font-size:19px;margin-top:4px;color:' + (tone || 'var(--tx)') + ';font-variant-numeric:tabular-nums">' + value + '</b>' +
      (sub ? '<div class="mut" style="font-size:10.5px;margin-top:3px">' + sub + '</div>' : '') + '</div>';
  }
  function inp(label, id, val) { return '<label style="font-size:11.5px">' + esc2(label) + '<input id="' + id + '" type="number" step="any" value="' + esc2(val) + '" style="width:100%"></label>'; }

  function bind() {
    document.querySelectorAll('[data-grst]').forEach(function (b) { b.onclick = function () { F_ST = b.dataset.grst; try { render(); } catch (e) {} }; });
    document.querySelectorAll('[data-grgrp]').forEach(function (b) { b.onclick = function () { F_GRP = (F_GRP === b.dataset.grgrp && b.dataset.grgrp !== 'all') ? 'all' : b.dataset.grgrp; try { render(); } catch (e) {} }; });
    var sq = g('grSearch');
    if (sq) sq.oninput = function () { F_Q = sq.value; var p = sq.selectionStart; try { render(); } catch (e) {} var nq = g('grSearch'); if (nq) { nq.focus(); try { nq.setSelectionRange(p, p); } catch (e) {} } };
    var s = g('grSaveCfg');
    if (s) s.onclick = function () {
      saveCfg({
        dailyProfitTarget: n(g('g_daily') && g('g_daily').value), minFeePct: n(g('g_fee') && g('g_fee').value),
        creditLimit: n(g('g_credit') && g('g_credit').value), maxExpenseRatio: n(g('g_expr') && g('g_expr').value),
        reorderDays: n(g('g_reorder') && g('g_reorder').value), dormantDays: n(g('g_dormant') && g('g_dormant').value)
      });
      try { render(); } catch (e) {}
    };
    var c = g('grCsv'); if (c) c.onclick = exportCsv;
  }

  function exportCsv() {
    var last = window.__mgdGrowthLast, rows = [['رقم', 'البند', 'الحالة']];
    (last && last.items ? last.items : []).forEach(function (it) { rows.push([it.no, it.title, it.status]); });
    if (window.MDX && window.MDX.downloadCsv) { window.MDX.downloadCsv(rows, 'magd-growth-50.csv'); return; }
    var blob = new Blob(['\ufeff' + rows.map(function (r) { return r.map(function (v) { var s = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; }).join(','); }).join('\n')], { type: 'text/csv;charset=utf-8;' });
    var u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = 'magd-growth-50.csv'; document.body.appendChild(a); a.click(); setTimeout(function () { try { URL.revokeObjectURL(u); a.remove(); } catch (e) {} }, 1200);
  }

  try { if (!TL2.some(function (t) { return t && t[0] === 'growth'; })) TL2.push(['growth', '🚀', 'مركز النمو 50']); } catch (e) {}
  try { var _tb = toolBody; toolBody = function (k) { if (k === 'growth') { try { return build(); } catch (e) { return '<div class="card bad">خطأ: ' + esc2(e && e.message || e) + '</div>'; } } return _tb.apply(this, arguments); }; } catch (e) {}
  try { var _tc = toolCtl; toolCtl = function (k) { if (k === 'growth') { try { bind(); } catch (e) {} return; } return _tc.apply(this, arguments); }; } catch (e) {}
  try { window.mdxGrowth = { getCfg: cfg, version: '3.8.0' }; } catch (e) {}
})();

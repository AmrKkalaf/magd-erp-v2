/* ============================================================
   Magd ERP v3.8.0 — magd-expert.js
   🧠 العقل المالي والتشغيلي (35 قرار) — Executive Cockpit Edition
   - Fixed real schema reads: p.stock, S.sp/sbal, epInfo().bal, walf(), split _walFlow limits
   - Connected to window.mdxTime ('expert') with smart arrows & previous-period deltas
   - Interactive SVG Charts: Health Gauge, Profit Waterfall, CCC Cycle, 7-Pillar Risk Bars
   - Status filter (الكل / خطر / راجع / سليم) + Group tabs + Search
   - 100% offline, CSP-safe, dark/light safe, XSS-escaped, read-only on data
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
  function sum(a, f) { var t = 0; (a || []).forEach(function (x) { t += f(x); }); return t; }
  function sod(ts) {
    try { if (typeof window.sod === 'function') return window.sod(ts); } catch (e) {}
    var d = new Date(ts == null ? Date.now() : ts); d.setHours(0, 0, 0, 0); return d.getTime();
  }
  function inR(x, a, b) { var d = n(x && x.date); return d >= a && d < b; }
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
  function supPayables() {
    if (Array.isArray(S.sp) && S.sp.length) {
      return sum(S.sp, function (s) {
        try { if (typeof sbal === 'function') return Math.max(0, n(sbal(s.id))); } catch (e) {}
        return Math.max(0, n(s.bal != null ? s.bal : s.balance));
      });
    }
    var arr = S.suppliers || S.sups || [];
    return sum(arr, function (s) { return Math.max(0, n(s.balance != null ? s.balance : s.amt)); });
  }
  function custDebt(c) {
    try { if (typeof debt === 'function') return Math.max(0, n(debt(c.id))); } catch (e) {}
    return Math.max(0, n(c && c.bal));
  }
  function info(pid) {
    try {
      if (typeof epInfo === 'function') {
        var q = epInfo(pid) || {};
        var b = n(q.bal != null ? q.bal : q.net);
        return { bal: b, net: b, pend: n(q.pend != null ? q.pend : (n(q.pending) + n(q.pendIn) + n(q.pendOut))), due: q.due || null, open: q.open || [] };
      }
    } catch (e) {}
    return { bal: 0, net: 0, pend: 0, due: null, open: [] };
  }
  function cfg() {
    S.mgdExpertCfg = S.mgdExpertCfg && typeof S.mgdExpertCfg === 'object' ? S.mgdExpertCfg : {};
    var c = S.mgdExpertCfg;
    if (c.capitalPct == null) c.capitalPct = 18;
    if (c.minMargin == null) c.minMargin = 10;
    if (c.survivalDays == null) c.survivalDays = 14;
    if (c.concentrationCap == null) c.concentrationCap = 25;
    if (c.convTarget == null) c.convTarget = 5;
    if (c.bulkDiscount == null) c.bulkDiscount = 3;
    if (c.minuteCost == null) c.minuteCost = 0.5;
    if (c.payMinutes == null) c.payMinutes = 2;
    if (c.fixedMonthly == null) c.fixedMonthly = 12000;
    if (c.newCustSpend == null) c.newCustSpend = 3000;
    if (c.branchReadyDays == null) c.branchReadyDays = 30;
    return c;
  }
  function saveCfg(p) {
    var c = cfg();
    Object.keys(p || {}).forEach(function (k) { c[k] = n(p[k]); });
    S.mgdExpertCfg = c;
    try { save(); } catch (e) {}
  }
  function rng() {
    if (typeof window !== 'undefined' && window.mdxTime && typeof window.mdxTime.bounds === 'function') {
      var mt = window.mdxTime.bounds('expert');
      RANGE = mt.isAll ? 0 : mt.days;
      return { a: mt.a, b: mt.b, pa: mt.pa, pb: mt.pb, isAll: mt.isAll, label: mt.label, days: Math.max(1, mt.days) };
    }
    var t = Date.now();
    if (RANGE === 0) return { a: 0, b: t + 1, pa: 0, pb: 0, isAll: true, label: 'الكل', days: 30 };
    return { a: t - RANGE * DAY, b: t + 1, pa: t - RANGE * 2 * DAY, pb: t - RANGE * DAY, isAll: false, label: 'آخر ' + RANGE + ' يوم', days: RANGE };
  }
  function personKey(x) {
    if (x && x.pid) return 'p:' + x.pid;
    var r = String((x && (x.ref || x.name || x.cust || x.customer || x.cname)) || '').trim();
    return r ? ('r:' + r.toLowerCase()) : 'u:__x__';
  }
  function personName(x) {
    if (x && x.pid) { try { return epn(x.pid) || x.pid; } catch (e) { return x.pid; } }
    var r = String((x && (x.ref || x.name || x.cust || x.customer || x.cname)) || '').trim();
    return r || 'غير محدد';
  }
  function fmtDate(ts) { try { return ts ? new Date(ts).toLocaleDateString('en-GB') : '—'; } catch (e) { return '—'; } }
  function badge(st, txt) {
    var col = st === 'ok' ? '#10b981' : st === 'warn' ? '#f59e0b' : '#ef4444';
    return '<span style="background:' + col + '22;color:' + col + ';padding:3px 9px;border-radius:999px;font-size:11px;font-weight:700;white-space:nowrap">' + esc2(txt) + '</span>';
  }
  function deltaTag(cur, prev, inv) {
    if (!isFinite(prev) || Math.abs(prev) < 0.01) return '';
    var d = Math.round((cur - prev) / Math.abs(prev) * 100);
    if (!isFinite(d) || d === 0) return '';
    var good = inv ? d < 0 : d > 0;
    return '<span style="font-size:10.5px;font-weight:700;color:' + (good ? '#10b981' : '#ef4444') + ';margin-inline-start:5px">' + (d > 0 ? '▲ ' : '▼ ') + Math.abs(d) + '%</span>';
  }
  function kpi(t, v, s, tone, dlt) {
    return '<div class="card" style="margin:0;padding:11px 12px;border-top:3px solid ' + (tone || '#0f766e') + ';min-width:0">' +
      '<small style="color:var(--mut);font-size:11px">' + esc2(t) + '</small>' +
      '<b style="display:block;font-size:19px;margin-top:4px;color:' + (tone || 'var(--tx)') + ';font-variant-numeric:tabular-nums">' + v + (dlt || '') + '</b>' +
      (s ? '<div class="mut" style="font-size:10.5px;margin-top:3px">' + s + '</div>' : '') + '</div>';
  }

  /* ---- Crisp Responsive SVG Charts ---- */
  function svgGauge(score) {
    var s = Math.max(0, Math.min(100, Math.round(score)));
    var col = s >= 75 ? '#10b981' : s >= 50 ? '#f59e0b' : '#ef4444';
    var R = 42, C = Math.PI * R, off = C * (1 - s / 100);
    return '<svg viewBox="0 0 110 68" style="width:128px;max-width:100%;display:block;margin:0 auto" direction="ltr">' +
      '<path d="M13,56 A42,42 0 0,1 97,56" fill="none" stroke="rgba(148,163,184,.25)" stroke-width="10" stroke-linecap="round"/>' +
      '<path d="M13,56 A42,42 0 0,1 97,56" fill="none" stroke="' + col + '" stroke-width="10" stroke-linecap="round" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '"/>' +
      '<text x="55" y="48" text-anchor="middle" font-size="20" font-weight="900" fill="' + col + '">' + s + '</text>' +
      '<text x="55" y="61" text-anchor="middle" font-size="8.5" fill="var(--mut,#64748b)">من 100</text></svg>';
  }

  function svgWaterfall(rev, epFee, cogs, epCost, ex, net) {
    var steps = [
      { l: 'مبيعات', v: rev, c: '#0d9488', base: 0, h: rev },
      { l: 'عمولات', v: epFee, c: '#2563eb', base: rev, h: epFee },
      { l: 'تكلفة', v: -cogs, c: '#ef4444', base: rev + epFee - cogs, h: cogs },
      { l: 'رسوم دفع', v: -epCost, c: '#f97316', base: rev + epFee - cogs - epCost, h: epCost },
      { l: 'مصاريف', v: -ex, c: '#dc2626', base: net, h: ex },
      { l: 'الصافي', v: net, c: net >= 0 ? '#10b981' : '#b91c1c', base: Math.min(0, net), h: Math.abs(net) }
    ];
    var maxV = Math.max(1, rev + epFee, Math.abs(net)), minV = Math.min(0, net);
    var span = Math.max(1, maxV - minV);
    var W = 380, H = 160, padT = 18, padB = 34, ph = H - padT - padB;
    var yOf = function (val) { return padT + (maxV - val) / span * ph; };
    var bw = 42, gap = 16, sx = 24;
    var bars = steps.map(function (st, i) {
      var x = sx + i * (bw + gap);
      var yTop = yOf(Math.max(st.base, st.base + st.h));
      var yBot = yOf(Math.min(st.base, st.base + st.h));
      var bh = Math.max(3, yBot - yTop);
      return '<g><rect x="' + x + '" y="' + yTop.toFixed(1) + '" width="' + bw + '" height="' + bh.toFixed(1) + '" rx="6" fill="' + st.c + '" opacity=".9"/>' +
        '<text x="' + (x + bw / 2) + '" y="' + Math.max(11, yTop - 4).toFixed(1) + '" text-anchor="middle" font-size="9.5" font-weight="800" fill="var(--tx,#0f172a)">' + shortM(st.v) + '</text>' +
        '<text x="' + (x + bw / 2) + '" y="' + (H - 12) + '" text-anchor="middle" font-size="9.5" fill="var(--mut,#64748b)">' + st.l + '</text></g>';
    }).join('');
    var y0 = yOf(0).toFixed(1);
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;height:auto;display:block" direction="ltr">' +
      '<line x1="14" x2="' + (W - 14) + '" y1="' + y0 + '" y2="' + y0 + '" stroke="rgba(148,163,184,.45)" stroke-dasharray="3 3"/>' + bars + '</svg>';
  }

  function svgCCC(dio, dso, dpo, ccc) {
    var rows = [
      { l: 'مخزون DIO', v: Math.max(0, Math.round(dio)), c: '#f59e0b' },
      { l: 'تحصيل DSO', v: Math.max(0, Math.round(dso)), c: '#2563eb' },
      { l: 'موردين −DPO', v: Math.max(0, Math.round(dpo)), c: '#10b981' },
      { l: 'الصافي CCC', v: Math.round(ccc), c: ccc <= 30 ? '#10b981' : ccc <= 60 ? '#f59e0b' : '#ef4444' }
    ];
    var mx = Math.max(10, ...rows.map(function (r) { return Math.abs(r.v); }));
    return rows.map(function (r) {
      var w = Math.max(4, Math.min(100, Math.round(Math.abs(r.v) / mx * 100)));
      return '<div style="margin:6px 0"><div style="display:flex;justify-content:space-between;font-size:11.5px"><span>' + r.l + '</span><b style="color:' + r.c + '">' + ar(r.v) + ' يوم</b></div>' +
        '<div style="height:8px;border-radius:99px;background:rgba(148,163,184,.18);overflow:hidden;margin-top:3px"><div style="height:100%;width:' + w + '%;background:' + r.c + ';border-radius:99px"></div></div></div>';
    }).join('');
  }

  function svgRiskBars(groups, items) {
    return groups.map(function (gr) {
      var sl = items.filter(function (x) { return x[0] >= gr.from && x[0] <= gr.to; });
      var ok = sl.filter(function (x) { return x[5] === 'ok'; }).length;
      var wn = sl.filter(function (x) { return x[5] === 'warn'; }).length;
      var bd = sl.filter(function (x) { return x[5] === 'bad'; }).length;
      var tot = Math.max(1, sl.length);
      return '<button type="button" data-exgrp="' + gr.id + '" style="all:unset;cursor:pointer;display:block;width:100%;margin:6px 0;padding:4px 6px;border-radius:8px;background:' + (F_GRP === gr.id ? 'rgba(13,148,136,.12)' : 'transparent') + '">' +
        '<div style="display:flex;justify-content:space-between;font-size:11.5px;margin-bottom:3px"><span>' + esc2(gr.short) + '</span>' +
        '<span style="font-size:10.5px"><b style="color:#10b981">' + ok + '</b> · <b style="color:#f59e0b">' + wn + '</b> · <b style="color:#ef4444">' + bd + '</b></span></div>' +
        '<div style="display:flex;height:8px;border-radius:99px;overflow:hidden;background:rgba(148,163,184,.18)">' +
        (ok ? '<div style="width:' + (ok / tot * 100) + '%;background:#10b981"></div>' : '') +
        (wn ? '<div style="width:' + (wn / tot * 100) + '%;background:#f59e0b"></div>' : '') +
        (bd ? '<div style="width:' + (bd / tot * 100) + '%;background:#ef4444"></div>' : '') +
        '</div></button>';
    }).join('');
  }

  function itemCard(x) {
    var col = x[5] === 'ok' ? '#10b981' : x[5] === 'warn' ? '#f59e0b' : '#ef4444';
    return '<div class="card" style="margin:0 0 8px;border-right:4px solid ' + col + ';padding:11px 12px">' +
      '<div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start;flex-wrap:wrap">' +
      '<div style="flex:1;min-width:210px">' +
      '<b style="font-size:13.5px"><span style="background:var(--pri);color:#fff;border-radius:7px;padding:1px 7px;font-size:10px;margin-inline-end:6px">' + x[0] + '</span>' + esc2(x[1]) + '</b>' +
      '<div style="margin-top:5px;font-size:12.5px;line-height:1.7">' + x[2] + '</div>' +
      '<div class="mut" style="font-size:11px;margin-top:4px;line-height:1.6"><b>الخلاصة:</b> ' + esc2(x[3]) + '</div>' +
      '<div style="font-size:11px;margin-top:3px;line-height:1.6"><b>القرار:</b> ' + esc2(x[4]) + '</div></div>' +
      '<div>' + badge(x[5], x[6]) + '</div></div></div>';
  }

  function build() {
    var R = rng(), a = R.a, b = R.b, C = cfg(), t = Date.now(), t0 = sod(t);
    var SLS = (S.sales || []).filter(function (x) { return inR(x, a, b); });
    var EX = (S.expenses || []).filter(function (x) { return inR(x, a, b); });
    var PT = (S.pt || []).filter(function (x) { return x && x.type !== 'trin' && x.type !== 'tout' && inR(x, a, b); });
    var SLS_P = R.isAll ? [] : (S.sales || []).filter(function (x) { return inR(x, R.pa, R.pb); });
    var EX_P = R.isAll ? [] : (S.expenses || []).filter(function (x) { return inR(x, R.pa, R.pb); });
    var PT_P = R.isAll ? [] : (S.pt || []).filter(function (x) { return x && x.type !== 'trin' && x.type !== 'tout' && inR(x, R.pa, R.pb); });
    var EX30 = (S.expenses || []).filter(function (x) { return n(x.date) >= t - 30 * DAY; });

    var rev = sum(SLS, function (x) { return n(x.qty) * n(x.price) - (n(x.disc) + n(x.discount)); });
    var cogs = sum(SLS, function (x) { return n(x.qty) * n(x.cost); });
    var gross = rev - cogs;
    var ex = sum(EX, function (x) { return n(x.amt); });
    var epFee = sum(PT, function (x) { return n(x.fee); });
    var epCost = sum(PT, function (x) { return n(x.cost); });
    var epNet = epFee - epCost;
    var net = gross + epNet - ex;

    var prevRev = sum(SLS_P, function (x) { return n(x.qty) * n(x.price) - (n(x.disc) + n(x.discount)); });
    var prevNet = sum(SLS_P, function (x) { return n(x.qty) * (n(x.price) - n(x.cost)) - (n(x.disc) + n(x.discount)); }) + sum(PT_P, function (x) { return n(x.fee) - n(x.cost); }) - sum(EX_P, function (x) { return n(x.amt); });

    // Real schema: stock (fallback qty), S.sp/sbal, epInfo().bal, debt(), walf()
    var inv = sum(S.products || [], function (p) { return pStock(p) * n(p.cost || p.price || 0); });
    var epAll = (S.ep || []).map(function (e) { var q = info(e.id); return { id: e.id, name: e.name || '—', net: Math.max(0, n(q.bal)), pend: n(q.pend), due: q.due }; });
    var epRecv = sum(epAll, function (x) { return x.net; });
    var custRecv = sum(S.customers || [], custDebt);
    var recv = epRecv + custRecv;
    var pend = sum(epAll, function (x) { return x.pend; });
    var payables = supPayables();
    var wc = inv + recv - payables;
    var days = R.isAll ? Math.max(1, Math.round((t - Math.min.apply(null, (SLS.concat(PT)).map(function (x) { return n(x.date); }).concat([t]))) / DAY)) : R.days;
    var cogsDay = cogs / Math.max(1, days), revDay = rev / Math.max(1, days), exDay = ex / Math.max(1, days);
    var dio = cogsDay > 0 ? inv / cogsDay : 0;
    var dso = revDay > 0 ? recv / revDay : 0;
    var dpo = exDay > 0 ? payables / exDay : 0;
    var ccc = dio + dso - dpo;
    var cap = n(C.capitalPct) / 100;
    var frozenInterest = (recv + pend) * Math.min(90, Math.max(dso, 7)) * cap / 365;
    var provs = (typeof PV !== 'undefined' && PV && PV.length) ? PV : [];
    var walletCash = sum(provs, walBal);
    var drawerCash = 0; try { if (typeof window.cashBal === 'function') drawerCash = n(window.cashBal()); } catch (e) {}
    var cash = walletCash + Math.max(0, drawerCash);
    var survival = exDay > 0 ? cash / exDay : 999;

    // Products
    var pm = {};
    SLS.forEach(function (x) {
      var id = x.pid || x.id || x.name || 'x';
      if (!pm[id]) pm[id] = { id: id, name: x.name || id, qty: 0, rev: 0, cost: 0, profit: 0, last: 0 };
      var o = pm[id]; o.qty += n(x.qty); o.rev += n(x.qty) * n(x.price); o.cost += n(x.qty) * n(x.cost);
      o.profit += n(x.qty) * (n(x.price) - n(x.cost)); o.last = Math.max(o.last, n(x.date));
    });
    var pArr = Object.keys(pm).map(function (k) { var p = pm[k]; p.margin = p.rev > 0 ? p.profit / p.rev * 100 : 0; return p; });
    var belowFloor = pArr.filter(function (p) { return p.rev > 0 && p.margin < n(C.minMargin); });
    var uplift1 = sum(belowFloor, function (p) { return p.rev * 0.01 * 0.3; });

    // E-pay persons
    var em = {};
    PT.forEach(function (x) {
      var k = personKey(x);
      if (!em[k]) em[k] = { key: k, pid: x.pid || '', name: personName(x), n: 0, amt: 0, fee: 0, profit: 0, types: {}, last: 0 };
      var o = em[k]; o.n++; o.amt += n(x.amt); o.fee += n(x.fee); o.profit += n(x.fee) - n(x.cost);
      o.last = Math.max(o.last, n(x.date)); o.types[x.type || 'other'] = 1;
    });
    var epArr = Object.keys(em).map(function (k) { return em[k]; });
    var sorted = epArr.slice().sort(function (x, y) { return y.profit - x.profit; });
    var top1 = sorted.length ? Math.max(0, sorted[0].profit) / Math.max(1, sum(sorted, function (x) { return Math.max(0, x.profit); })) * 100 : 0;
    var worst = epArr.slice().sort(function (x, y) { return x.profit - y.profit; }).slice(0, 10);
    var wdOnly = epArr.filter(function (p) { return p.types.wd && Object.keys(p.types).length === 1 && p.profit < n(C.minMargin); });

    // Conversion pay -> buy
    var custNames = {}; (S.sales || []).forEach(function (x) { var k = String(x.cust || x.customer || x.cname || '').trim(); if (k) custNames[k.toLowerCase()] = true; });
    var epNames = {}; (S.pt || []).forEach(function (x) { var k = personKey(x); if (k.indexOf('r:') === 0) epNames[k.slice(2)] = true; });
    var epNamesArr = Object.keys(epNames), matched = epNamesArr.filter(function (k) { return custNames[k]; });
    var conv = epNamesArr.length ? matched.length / epNamesArr.length * 100 : 0;

    // Weekly repeat
    function keysBetween(u, v) { var m = {}; (S.pt || []).forEach(function (x) { var d = n(x.date); if (d >= u && d < v) m[personKey(x)] = true; }); return m; }
    var k1 = keysBetween(t - 7 * DAY, t + 1), k0 = keysBetween(t - 14 * DAY, t - 7 * DAY);
    var repeatKeys = Object.keys(k1).filter(function (k) { return k0[k]; });
    var repRate = Object.keys(k1).length ? repeatKeys.length / Object.keys(k1).length * 100 : 0;

    // New customers + CAC
    var firstSeen = {}; (S.pt || []).concat(S.sales || []).forEach(function (x) { var k = personKey(x); var d = n(x.date); if (!firstSeen[k] || d < firstSeen[k]) firstSeen[k] = d; });
    var newCust = Object.keys(firstSeen).filter(function (k) { return firstSeen[k] >= a; });
    var campaignEx = EX.filter(function (x) { return /حمل|اعلان|إعلان|تسويق|واتساب/i.test(String(x.d || x.cat || x.note || '')); });
    var cac = campaignEx.length ? sum(campaignEx, function (x) { return n(x.amt); }) / Math.max(1, newCust.length) : null;

    // Duplicates
    var seen = {}, dups = [];
    (S.pt || []).concat(S.sales || []).forEach(function (x) {
      var k = [n(x.date), r2(n(x.amt) || n(x.qty) * n(x.price)), String(x.ref || x.cust || x.pid || '')].join('|');
      if (seen[k]) dups.push(x); seen[k] = true;
    });

    // Shrink/halk
    var moves = S.sm || S.stkMv || S.stockMv || [];
    var halk = moves.filter(function (x) { return /هال|تلف|مرتجع|loss|damage/i.test(String(x.w || x.type || x.note || '')); });
    var wr = (S.wr || []).filter(function (x) { return inR(x, a, b) || R.isAll; });
    var shortWr = wr.filter(function (x) { return n(x.diff) < 0; });
    var wrBy = {}; shortWr.forEach(function (x) { wrBy[x.prov || '?'] = (wrBy[x.prov || '?'] || 0) + 1; });

    // Split IN/OUT wallet limit checks
    var nearLimit = provs.filter(function (v) {
      var l = walLim(v);
      var inD = walFlowSplit(v, 'in', t0, t0 + DAY), outD = walFlowSplit(v, 'out', t0, t0 + DAY);
      return (l.inD > 0 && inD / l.inD >= 0.8) || (l.outD > 0 && outD / l.outD >= 0.8);
    });

    var fixedSoon = sum(EX30.filter(function (x) { return /ايجار|إيجار|راتب|مرتب|كهرب|انترنت/i.test(String(x.d || x.cat || x.note || '')); }), function (x) { return n(x.amt); });
    var ops = {}; PT.forEach(function (x) { var k = String(x.by || x.user || x.op || 'غير محدد'); if (!ops[k]) ops[k] = { k: k, n: 0, profit: 0 }; ops[k].n++; ops[k].profit += n(x.fee) - n(x.cost); });
    var opsArr = Object.keys(ops).map(function (k) { return ops[k]; }).sort(function (x, y) { return y.n - x.n; });
    var hours = {}; PT.forEach(function (x) { var h = new Date(n(x.date)).getHours(); hours[h] = (hours[h] || 0) + 1; });
    var peakH = Object.keys(hours).sort(function (x, y) { return hours[y] - hours[x]; })[0];
    var peakShare = hours[peakH] ? hours[peakH] / Math.max(1, PT.length) * 100 : 0;
    var priceLog = S.priceLog || [];
    var restoreOk = S.lastRestoreTest && (t - n(S.lastRestoreTest) < 30 * DAY);
    var ready = (survival >= n(C.survivalDays) && ccc <= 45 && top1 <= n(C.concentrationCap) && dups.length < 5) ? 4 : ((survival >= 7 && ccc <= 60) ? 2 : 0);
    var breakeven = n(C.fixedMonthly) / Math.max(1, epNet / Math.max(1, PT.length) + gross / Math.max(1, SLS.length));

    // Dead stock using real p.stock
    var dead = [];
    (S.products || []).forEach(function (p) {
      var st = pStock(p); if (st <= 0) return;
      var id = p.id || p.name, last = 0;
      (S.sales || []).forEach(function (x) { if ((x.pid || x.id || x.name) === id) last = Math.max(last, n(x.date)); });
      var d = last ? Math.round((t - last) / DAY) : 999;
      if (d > 30) dead.push({ p: p, d: d, val: st * n(p.cost || p.price || 0) });
    });
    var deadCost = sum(dead, function (x) { return x.val * Math.min(x.d, 180) * cap / 365; });

    var items = [];
    items.push([1, 'ربح لكل جنيه رأس مال عامل', 'صافي الفترة <b>' + money(net) + '</b> ÷ رأس مال عامل <b>' + money(wc) + '</b> = <b class="' + (wc > 0 && net / wc > 0.1 ? 'ok' : 'warn') + '">' + (wc > 0 ? ar(r2(net / wc * 100)) + '%' : '—') + '</b>', 'الربح المطلق بيغريك، بس العائد على الفلوس المحبوسة بيقول حقيقة الحجم.', 'قارنها بالشهر اللي فات واستهدف تحسينها.', wc > 0 && net / wc > 0.1 ? 'ok' : 'warn', 'محسوب']);
    items.push([2, 'دورة تحويل الكاش CCC', 'مخزون ' + ar(Math.round(dio)) + ' يوم + تحصيل ' + ar(Math.round(dso)) + ' يوم − موردين ' + ar(Math.round(dpo)) + ' يوم = <b class="' + (ccc <= 45 ? 'ok' : 'warn') + '">' + ar(Math.round(ccc)) + ' يوم</b>', 'كل يوم زيادة = فلوسك مسافرة يوم أكتر قبل ما ترجع.', 'قلّل أيام التحصيل أولًا (أسرع رافعة).', ccc <= 45 ? 'ok' : 'warn', ccc <= 45 ? 'سليم' : 'بطيء']);
    items.push([3, 'الفايدة المفقودة على المستحقات', 'مستحق ' + money(recv) + ' + معلّق ' + money(pend) + ' × ' + ar(Math.round(Math.max(dso, 7))) + ' يوم × ' + pct(cap * 100) + ' ≈ <b class="bad">' + money(frozenInterest) + '</b>', 'خسارة حقيقية مش ظاهرة في قائمة الدخل.', 'حصّل الأقدم أولًا وسعّر كلفة التأخير.', frozenInterest > 0 ? 'warn' : 'ok', frozenInterest > 0 ? 'راجع' : 'سليم']);
    items.push([4, 'المعلّق كدين محبوس', 'معلّق دفع إلكتروني: <b class="warn">' + money(pend) + '</b> (داخل الفترة: ' + money(sum(PT.filter(function (x) { return !!x.pend && !x.credit; }), function (x) { return n(x.amt); })) + ')', 'المعلّق زي عميل استلم البضاعة ولسه ما دفعش.', 'اقفله يوميًا وحدد مسؤول لكل محفظة.', pend > 0 ? 'warn' : 'ok', pend > 0 ? 'محبوس' : 'جاهز']);
    items.push([5, 'السعر السفلي الحقيقي', 'منتجات تحت هامش ' + pct(C.minMargin) + ': <b class="' + (belowFloor.length ? 'warn' : 'ok') + '">' + ar(belowFloor.length) + '</b> من ' + ar(pArr.length) + (belowFloor.length ? ' (' + belowFloor.slice(0, 3).map(function (p) { return esc2(p.name) + ' ' + pct(p.margin); }).join('، ') + ')' : ''), 'البيع تحت التكلفة + المصروف = خسارة مقنّعة.', 'امنع الحفظ تحت الحد أو راجع التسعير.', belowFloor.length ? 'warn' : 'ok', belowFloor.length ? 'راجع' : 'مضبوط']);
    items.push([6, 'تجربة رفع السعر 1%', 'الأثر التقديري على الأصناف الضعيفة: <b class="ok">+' + money(uplift1) + '</b>', 'أرخص ربح بيجي من السعر مش زيادة الحجم.', 'جرّب على 20 صنف أسبوعين وقِس قبل التعميم.', uplift1 > 0 ? 'ok' : 'warn', 'فرصة']);
    items.push([7, 'تسعير ثلاثي لخدمات الدفع', 'متوسط العمولة: ' + pct(epFee > 0 ? epFee / Math.max(1, sum(PT, function (x) { return n(x.amt); })) * 100 : 0) + ' · أنواع: ' + ar(Object.keys(PT.reduce(function (m, x) { m[x.type || 'other'] = 1; return m; }, {})).length), 'العميل يقبل فرق السعر مقابل السرعة.', 'اعمل عادي / سريع / مميز.', 'warn', 'فرصة']);
    var wdProfit = sum(PT.filter(function (x) { return x.type === 'wd'; }), function (x) { return n(x.fee) - n(x.cost) - n(C.minuteCost) * n(C.payMinutes); });
    items.push([8, 'ربح السحب بعد وقت الكاشر', 'صافي السحب بعد خصم ' + ar(C.payMinutes) + ' د × ' + money(C.minuteCost) + ': <b class="' + (wdProfit < 0 ? 'bad' : 'ok') + '">' + money(wdProfit) + '</b>', 'العمولة الصغيرة قد لا تغطي وقت الموظف.', 'ارفع سعر السحب أو اربطه بحد أدنى.', wdProfit < 0 ? 'bad' : 'ok', wdProfit < 0 ? 'بيكلفك' : 'مربح']);
    items.push([9, 'الدعم المخفي للسحب', 'عملاء سحب فقط بهامش ضعيف: <b class="warn">' + ar(wdOnly.length) + '</b> — عمولتهم ' + money(sum(wdOnly, function (x) { return x.fee; })), 'بتدفع للعميل عشان يسحب ويمشي.', 'اعرض خدمة تانية مع كل سحب.', wdOnly.length ? 'warn' : 'ok', wdOnly.length ? 'خسارة مقنّعة' : 'سليم']);
    items.push([10, 'أسوأ 10 عملاء دفع', 'أسوأ عميل: ' + esc2(worst[0] ? worst[0].name : '—') + ' (' + money(worst[0] ? worst[0].profit : 0) + ')', 'الوقت الضائع معاهم أغلى من ربحهم.', 'أوقف الآجل أو ارفع العمولة.', worst.some(function (x) { return x.profit < 0; }) ? 'bad' : 'ok', worst.some(function (x) { return x.profit < 0; }) ? 'خطر' : 'سليم']);
    items.push([11, 'تحويل ساحب الكاش لمشتري', 'عملاء دفع: ' + ar(epNamesArr.length) + ' · ظهروا في المبيعات: ' + ar(matched.length) + ' = <b class="' + (conv >= n(C.convTarget) ? 'ok' : 'warn') + '">' + pct(conv) + '</b>', 'كل سحب فرصة بيع مجانية.', 'اعرض خصم/منتج سريع وقت السحب.', conv >= n(C.convTarget) ? 'ok' : 'warn', conv >= n(C.convTarget) ? 'جيد' : 'ضعيف']);
    var walletShare = epArr.length ? sum(epArr, function (x) { return x.amt; }) / Math.max(1, epArr.length * n(C.newCustSpend) * (R.isAll ? 12 : Math.min(12, R.days / 30))) * 100 : 0;
    items.push([12, 'حصة المحفظة (تقديرية)', 'متوسط نشاط عميل الدفع مقابل إنفاق ' + money(C.newCustSpend) + '/شهر ≈ <b>' + pct(walletShare) + '</b>', 'زيادة الحصة أرخص من عميل جديد.', 'سجّل مصدر العميل لقياس أدق.', walletShare >= 20 ? 'ok' : 'warn', 'تقديري']);
    items.push([13, 'سقف التركيز', 'أكبر عميل = <b class="' + (top1 <= n(C.concentrationCap) ? 'ok' : 'bad') + '">' + pct(top1) + '</b> من ربح الدفع (السقف ' + pct(C.concentrationCap) + ')', 'الاعتماد على عميل واحد نقطة فشل.', 'وزّع الحدود واستهدف عملاء متوسطين.', top1 <= n(C.concentrationCap) ? 'ok' : 'bad', top1 <= n(C.concentrationCap) ? 'آمن' : 'خطر']);
    items.push([14, 'تكلفة اكتساب العميل CAC', campaignEx.length ? ('مصروف حملة ' + money(sum(campaignEx, function (x) { return n(x.amt); })) + ' ÷ جدد ' + ar(newCust.length) + ' = <b class="ok">' + money(cac) + '</b>') : 'لا توجد مصروفات موسومة كحملة', 'CAC بدون وسم الحملات تخمين.', 'وسم مصروفات التسويق بكلمة (حملة/إعلان).', campaignEx.length ? 'ok' : 'warn', campaignEx.length ? 'محسوب' : 'ناقص']);
    items.push([15, 'التكرار الأسبوعي', 'آخر 7 أيام: ' + ar(Object.keys(k1).length) + ' · عادوا: ' + ar(repeatKeys.length) + ' = <b class="' + (repRate >= 40 ? 'ok' : 'warn') + '">' + pct(repRate) + '</b>', 'الولاء الحقيقي بالتكرار.', 'فعّل متابعة واتساب أسبوعية.', repRate >= 40 ? 'ok' : 'warn', repRate >= 40 ? 'مرتفع' : 'منخفض']);
    items.push([16, 'تكلفة تجميد المخزون', 'أصناف راكدة ' + ar(dead.length) + ' بقيمة ' + money(sum(dead, function (x) { return x.val; })) + ' → تكلفة فرصة ≈ <b class="warn">' + money(deadCost) + '</b>', 'الراكد كاش نايم على الرف.', 'خصم / باقة أو أوقف إعادة الطلب.', dead.length ? 'warn' : 'ok', dead.length ? 'مجمد' : 'سليم']);
    items.push([17, 'فخ خصم الكمية', 'خصم ' + pct(C.bulkDiscount) + ' مقابل تجميد راكد ' + money(deadCost), 'الخصم أحيانًا خسارة بعد الركود.', 'قارن الخصم بتكلفة التجميد قبل الشراء.', deadCost > 0 ? 'warn' : 'ok', 'قاعدة']);
    var fast = pArr.slice().sort(function (x, y) { return (y.qty * y.cost) - (x.qty * x.cost); }).slice(0, 5);
    var slowRich = pArr.filter(function (p) { return p.margin >= 20; }).sort(function (x, y) { return x.qty - y.qty; }).slice(0, 5);
    items.push([18, 'اشترِ السرعة مش الرخص', 'الأسرع: ' + (fast.slice(0, 3).map(function (p) { return esc2(p.name) + ' (' + ar(p.qty) + ')'; }).join('، ') || '—') + '<br>بطيء/هامش عالي: ' + (slowRich.slice(0, 3).map(function (p) { return esc2(p.name) + ' ' + pct(p.margin); }).join('، ') || '—'), 'دوران المخزون أهم من هامش الصنف وحده.', 'قدّم السريع في الواجهة.', fast.length ? 'ok' : 'warn', 'مصنف']);
    var stockList = (S.products || []).slice().sort(function (x, y) { return pStock(y) - pStock(x); }).slice(0, 10);
    items.push([19, 'جرد 10 أصناف يوميًا', 'أعلى كمية: ' + (stockList.slice(0, 3).map(function (p) { return esc2(p.name || p.id || '') + ' (' + ar(pStock(p)) + ')'; }).join('، ') || '—'), 'جرد صغير يومي يكشف النزيف مبكراً.', 'اجرد هذه القائمة يومياً.', stockList.length ? 'ok' : 'warn', 'ابدأ']);
    items.push([20, 'سجل الهالك والمرتجع', 'حركات مسجلة: <b class="' + (halk.length ? 'ok' : 'warn') + '">' + ar(halk.length) + '</b>', 'غير المسجّل = ربح وهمي.', 'سجّل كل هالك/مرتجع كحركة مخزون.', halk.length ? 'ok' : 'warn', halk.length ? 'مسجل' : 'ناقص']);
    items.push([21, 'أيام البقاء (Cash Runway)', 'السيولة (درج+محافظ) ' + money(cash) + ' ÷ مصروف يومي ' + money(exDay) + ' = <b class="' + (survival >= n(C.survivalDays) ? 'ok' : 'bad') + '">' + (survival >= 999 ? '∞' : ar(Math.round(survival)) + ' يوم') + '</b>', 'المحل بيموت بالكاش مش بالخسارة.', 'لو أقل من ' + ar(C.survivalDays) + ' يوم وقّف التوسع.', survival >= n(C.survivalDays) ? 'ok' : 'bad', survival >= n(C.survivalDays) ? 'آمن' : 'خطر']);
    items.push([22, 'الفلووت كتمويل مجاني', 'معلّق ≈ ' + money(pend) + ' مقابل مخزون ' + money(inv) + ' = <b>' + pct(inv > 0 ? pend / inv * 100 : 0) + '</b>', 'نظّم التسوية اليومية.', 'استثمر السيولة المتاحة في السريع.', pend > 0 ? 'warn' : 'ok', pend > 0 ? 'راجع' : 'سليم']);
    items.push([23, 'فجوة نهاية الشهر', 'التزامات ثابتة شهرية تقريبية: <b>' + money(fixedSoon) + '</b>', 'الإيجار والمرتبات بيجوا قبل التحصيل.', 'جهّز السيولة قبلها بـ 10 أيام.', fixedSoon > 0 ? 'warn' : 'ok', 'راقب']);
    items.push([24, 'التسويات كضبط داخلي', 'محافظ بها عجز: ' + ar(Object.keys(wrBy).length) + ' · إجمالي العجز ' + money(sum(shortWr, function (x) { return n(x.diff); })), 'العجز المتكرر مشكلة ضبط داخلي.', 'أغلق اليوم إلزامياً لكل محفظة.', Object.keys(wrBy).length ? 'bad' : 'ok', Object.keys(wrBy).length ? 'خطر' : 'متزن']);
    items.push([25, 'ائتمان بالربح مش بالعلاقة', 'متجاوزو (الربح × 2): ' + ar(epAll.filter(function (x) { var p = epArr.find(function (q) { return q.pid === x.id; }); return x.net > Math.max(100, 2 * (p ? p.profit : 0)); }).length), 'العميل القديم مش ضمانة سداد.', 'اربط الحد الائتماني بربح العميل.', 'warn', 'سياسة']);
    items.push([26, 'تحفيز الفريق على الربح', 'الأعلى نشاطًا: ' + esc2(opsArr[0] ? opsArr[0].k : '—') + ' (' + ar(opsArr[0] ? opsArr[0].n : 0) + ' · ربح ' + money(opsArr[0] ? opsArr[0].profit : 0) + ')', 'التحفيز بالعدد يشجع هامش ضعيف.', 'كافئ على صافي العمولة + الدقة.', opsArr.length ? 'ok' : 'warn', opsArr.length ? 'مقترح' : 'ناقص']);
    items.push([27, 'تصميم الذروة', 'ساعة الذروة: ' + (peakH != null ? peakH + ':00' : '—') + ' (' + pct(peakShare) + ')', 'الذروة مشكلة تصميم وتوزيع.', 'وزّع العروض على الساعات الهادية.', peakShare > 15 ? 'warn' : 'ok', peakShare > 15 ? 'مركزة' : 'موزونة']);
    items.push([28, 'وضع الاستثناءات فقط', 'متأخرات: ' + ar(epAll.filter(function (x) { return x.due && n(x.due) < t; }).length) + ' · محافظ قرب الحد: ' + ar(nearLimit.length) + ' · مكررات: ' + ar(dups.length), 'المدير يركّز على الاستثناءات.', 'راجع 5 دقائق صباحاً.', (nearLimit.length || dups.length) ? 'warn' : 'ok', (nearLimit.length || dups.length) ? 'انتباه' : 'جاهز']);
    items.push([29, 'سجل تغيير الأسعار', 'تغييرات مسجلة: ' + ar(priceLog.length), 'بدون سجل أسعار يصعب قياس أثر التسعير.', 'وثّق السبب والتاريخ عند التعديل.', priceLog.length ? 'ok' : 'warn', priceLog.length ? 'مسجل' : 'ناقص']);
    items.push([30, 'اختبار استعادة الباك أب', 'آخر اختبار: ' + (restoreOk ? fmtDate(S.lastRestoreTest) : 'لم يتم خلال 30 يوم'), 'النسخة غير المختبرة مخاطرة.', 'جرّب الاستعادة شهرياً.', restoreOk ? 'ok' : 'warn', restoreOk ? 'مختبر' : 'مطلوب']);
    items.push([31, 'كاشف العمليات المكررة', 'مكررات محتملة: <b class="' + (dups.length ? 'bad' : 'ok') + '">' + ar(dups.length) + '</b>', 'التكرار قد يسبب فقدان ربح.', 'راجعها قبل الإغلاق الأسبوعي.', dups.length ? 'bad' : 'ok', dups.length ? 'راجع' : 'سليم']);
    items.push([32, 'الهالك غير المسجّل', 'حركات هالك/مرتجع: ' + ar(halk.length), 'الفرق المخفي يضخّم الربح الورقي.', 'اربط كل هالك بحركة مخزون.', halk.length ? 'ok' : 'warn', halk.length ? 'متابع' : 'ناقص']);
    items.push([33, 'جاهزية الفرع الجديد', 'الدرجة: <b class="' + (ready >= 4 ? 'ok' : ready >= 2 ? 'warn' : 'bad') + '">' + ar(ready) + '/4</b>', 'لا تفتح فرع جديد قبل استقرار الأول.', 'استقرار ' + ar(C.branchReadyDays) + ' يوم بدون تدخلك.', ready >= 4 ? 'ok' : 'warn', ready >= 4 ? 'جاهز' : 'إصلاح أولاً']);
    items.push([34, 'نسخ النظام مش نسخ المحل', 'تسعير موحد ' + (priceLog.length ? '✓' : '✗') + ' · باك أب ' + (restoreOk ? '✓' : '✗'), 'التوسع يحتاج إجراءات مكتوبة.', 'اكتب ورقة إجراءات لكل وردية.', ready >= 4 ? 'ok' : 'warn', 'قائمة']);
    items.push([35, 'نقطة التعادل الشهرية', 'ثابت ' + money(C.fixedMonthly) + ' ÷ متوسط ربح العملية ≈ <b>' + ar(Math.round(breakeven)) + '</b> عملية/شهر', 'اعرف العدد المطلوب قبل أي خط جديد.', 'راقب تحقيق نقطة التعادل أسبوعياً.', breakeven > 200 ? 'warn' : 'ok', 'محسوب']);

    var groups = [
      { id: 'g1', title: '1) وهم الربح ورأس المال', short: 'رأس المال', from: 1, to: 4 },
      { id: 'g2', title: '2) التسعير مش المبيعات', short: 'التسعير', from: 5, to: 9 },
      { id: 'g3', title: '3) العملاء كمحفظة', short: 'العملاء', from: 10, to: 15 },
      { id: 'g4', title: '4) المخزون كاش مجمد', short: 'المخزون', from: 16, to: 20 },
      { id: 'g5', title: '5) السيولة والموت الصامت', short: 'السيولة', from: 21, to: 25 },
      { id: 'g6', title: '6) الفريق والتشغيل', short: 'التشغيل', from: 26, to: 32 },
      { id: 'g7', title: '7) التوسع بانضباط', short: 'التوسع', from: 33, to: 35 }
    ];

    var okCnt = items.filter(function (x) { return x[5] === 'ok'; }).length;
    var wnCnt = items.filter(function (x) { return x[5] === 'warn'; }).length;
    var bdCnt = items.filter(function (x) { return x[5] === 'bad'; }).length;
    var healthScore = Math.round((okCnt * 100 + wnCnt * 55 + bdCnt * 10) / Math.max(1, items.length));

    var qNorm = F_Q.trim().toLowerCase();
    var filtered = items.filter(function (x) {
      if (F_ST !== 'all' && x[5] !== F_ST) return false;
      if (F_GRP !== 'all') {
        var gr = groups.find(function (g) { return g.id === F_GRP; });
        if (gr && (x[0] < gr.from || x[0] > gr.to)) return false;
      }
      if (qNorm && (x[1] + ' ' + x[3] + ' ' + x[4]).toLowerCase().indexOf(qNorm) === -1) return false;
      return true;
    });

    var tBar = (typeof window !== 'undefined' && window.mdxTime) ? window.mdxTime.barHtml('expert', { compact: true }) : '';
    var html = '';
    html += '<div class="card" style="background:linear-gradient(135deg,rgba(15,118,110,.14),rgba(37,99,235,.08));border:1px solid rgba(15,118,110,.22)">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">' +
      '<div><b style="font-size:18px">🧠 العقل المالي والتشغيلي (35 قرار)</b>' +
      '<div class="mut" style="font-size:12px;margin-top:3px">تحليل CFO تفاعلي · بيانات حقيقية (مخزون/موردين/محافظ منفصلة) · ' + esc2(R.label) + '</div></div>' +
      '<button type="button" class="btn g sm" id="exCsv">⬇️ CSV</button></div>' +
      (tBar ? '<div style="margin-top:10px;padding:6px 8px;border-radius:11px;background:var(--card);border:1px solid var(--bd)">' + tBar + '</div>' : '') +
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:8px;margin-top:10px">' +
      kpi('صافي الفترة', money(net), 'مبيعات ' + shortM(rev) + ' + دفع ' + shortM(epNet), net >= 0 ? '#10b981' : '#ef4444', R.isAll ? '' : deltaTag(net, prevNet)) +
      kpi('رأس المال العامل', money(wc), 'مخزون ' + shortM(inv) + ' + مستحق ' + shortM(recv) + ' − موردين ' + shortM(payables), wc >= 0 ? '#0d9488' : '#ef4444') +
      kpi('دورة الكاش CCC', ar(Math.round(ccc)) + ' يوم', 'DIO ' + Math.round(dio) + ' + DSO ' + Math.round(dso) + ' − DPO ' + Math.round(dpo), ccc <= 45 ? '#10b981' : '#f59e0b') +
      kpi('أيام البقاء Runway', survival >= 999 ? '∞' : ar(Math.round(survival)) + ' يوم', 'سيولة ' + shortM(cash) + ' · مصروف/يوم ' + shortM(exDay), survival >= n(C.survivalDays) ? '#10b981' : '#ef4444') +
      kpi('مخزون راكد +30ي', money(sum(dead, function (x) { return x.val; })), ar(dead.length) + ' صنف مجمد', dead.length ? '#f59e0b' : '#10b981') +
      kpi('تحويل الدفع ← بيع', pct(conv), ar(matched.length) + ' من ' + ar(epNamesArr.length) + ' عميل', conv >= n(C.convTarget) ? '#10b981' : '#f59e0b') +
      '</div></div>';

    // Interactive Charts Grid (Health Gauge + Waterfall + CCC + 7-Pillar Risk Bars)
    html += '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px;margin-bottom:10px">' +
      '<div class="card" style="margin:0;text-align:center"><b style="font-size:13.5px">🩺 مؤشر الصحة المالية</b>' + svgGauge(healthScore) +
      '<div style="display:flex;justify-content:center;gap:10px;font-size:11.5px;margin-top:4px">' +
      '<span style="color:#10b981"><b>✅ ' + okCnt + '</b> سليم</span>' +
      '<span style="color:#f59e0b"><b>⚠️ ' + wnCnt + '</b> راجع</span>' +
      '<span style="color:#ef4444"><b>🚨 ' + bdCnt + '</b> خطر</span></div></div>' +
      '<div class="card" style="margin:0"><b style="font-size:13.5px">🌊 شلال الربح (Waterfall)</b><div class="mut" style="font-size:10.5px;margin-bottom:4px">من الإيراد وحتى الصافي الحقيقي</div>' + svgWaterfall(rev, epFee, cogs, epCost, ex, net) + '</div>' +
      '<div class="card" style="margin:0"><b style="font-size:13.5px">⏳ دورة تحويل الكاش (CCC)</b><div class="mut" style="font-size:10.5px;margin-bottom:4px">كل يوم أقل = كاش أسرع في إيدك</div>' + svgCCC(dio, dso, dpo, ccc) + '</div>' +
      '<div class="card" style="margin:0"><b style="font-size:13.5px">📊 توزيع المخاطر (اضغط للفلترة)</b>' + svgRiskBars(groups, items) + '</div>' +
      '</div>';

    // Filters + Search
    html += '<div class="card" style="padding:10px 12px;margin-bottom:10px">' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">' +
      [['all', 'الكل (' + items.length + ')'], ['bad', '🚨 خطر (' + bdCnt + ')'], ['warn', '⚠️ راجع (' + wnCnt + ')'], ['ok', '✅ سليم (' + okCnt + ')']].map(function (st) {
        return '<button type="button" class="btn ' + (F_ST === st[0] ? '' : 'g') + ' sm" data-exst="' + st[0] + '">' + st[1] + '</button>';
      }).join('') +
      '<input id="exSearch" type="search" value="' + esc2(F_Q) + '" placeholder="🔍 ابحث في القرارات..." style="flex:1;min-width:160px;min-height:34px;padding:4px 10px;font-size:12px">' +
      '</div>' +
      '<div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:8px">' +
      '<button type="button" class="btn ' + (F_GRP === 'all' ? '' : 'g') + ' sm" data-exgrp="all" style="font-size:11px;min-height:28px;padding:2px 9px">كل المحاور</button>' +
      groups.map(function (gr) {
        return '<button type="button" class="btn ' + (F_GRP === gr.id ? '' : 'g') + ' sm" data-exgrp="' + gr.id + '" style="font-size:11px;min-height:28px;padding:2px 9px">' + esc2(gr.short) + '</button>';
      }).join('') + '</div></div>';

    // Filtered items grouped
    if (!filtered.length) {
      html += '<div class="card empty">لا توجد بنود مطابقة للفلتر الحالي</div>';
    } else {
      groups.forEach(function (gr) {
        var sl = filtered.filter(function (x) { return x[0] >= gr.from && x[0] <= gr.to; });
        if (!sl.length) return;
        html += '<div style="margin:10px 0 6px;padding:6px 10px;border-radius:10px;background:var(--surf-2,rgba(148,163,184,.12));display:flex;justify-content:space-between;align-items:center">' +
          '<b style="font-size:14px">' + esc2(gr.title) + '</b><small class="mut">' + sl.length + ' قرار</small></div>' +
          sl.map(itemCard).join('');
      });
    }

    // Collapsible CFO assumptions
    html += '<details class="card" style="margin-top:10px"><summary style="cursor:pointer;font-weight:700">⚙️ افتراضات قابلة للتعديل (تُحفظ محليًا)</summary>' +
      '<div style="margin-top:8px;display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:8px">' +
      fld('تكلفة الفرصة % سنويًا', 'x_cap', C.capitalPct) + fld('أقل هامش مقبول %', 'x_margin', C.minMargin) +
      fld('سقف التركيز %', 'x_conc', C.concentrationCap) + fld('هدف تحويل %', 'x_conv', C.convTarget) +
      fld('تكلفة الدقيقة', 'x_min', C.minuteCost) + fld('دقائق عملية الدفع', 'x_pay', C.payMinutes) +
      fld('مصروف ثابت شهري', 'x_fixed', C.fixedMonthly) + fld('إنفاق عميل مفترض', 'x_spend', C.newCustSpend) +
      '</div><div style="margin-top:8px"><button type="button" class="btn sm" id="exSaveCfg">💾 حفظ الافتراضات</button></div></details>';

    window.__mgdExpertLast = { items: items.map(function (x) { return { no: x[0], title: x[1], status: x[6], level: x[5] }; }) };
    return html;
  }

  function fld(l, id, v) { return '<label style="font-size:11.5px">' + esc2(l) + '<input id="' + id + '" type="number" step="any" value="' + esc2(v) + '" style="width:100%"></label>'; }
  function bind() {
    document.querySelectorAll('[data-exst]').forEach(function (b) { b.onclick = function () { F_ST = b.dataset.exst; try { render(); } catch (e) {} }; });
    document.querySelectorAll('[data-exgrp]').forEach(function (b) { b.onclick = function () { F_GRP = (F_GRP === b.dataset.exgrp && b.dataset.exgrp !== 'all') ? 'all' : b.dataset.exgrp; try { render(); } catch (e) {} }; });
    var sq = g('exSearch');
    if (sq) sq.oninput = function () { F_Q = sq.value; var p = sq.selectionStart; try { render(); } catch (e) {} var nq = g('exSearch'); if (nq) { nq.focus(); try { nq.setSelectionRange(p, p); } catch (e) {} } };
    var s = g('exSaveCfg');
    if (s) s.onclick = function () {
      saveCfg({
        capitalPct: g('x_cap').value, minMargin: g('x_margin').value, concentrationCap: g('x_conc').value,
        convTarget: g('x_conv').value, minuteCost: g('x_min').value, payMinutes: g('x_pay').value,
        fixedMonthly: g('x_fixed').value, newCustSpend: g('x_spend').value
      });
      try { render(); } catch (e) {}
    };
    var c = g('exCsv');
    if (c) c.onclick = function () {
      var rows = [['رقم', 'الفكرة', 'الحالة']];
      (window.__mgdExpertLast && window.__mgdExpertLast.items || []).forEach(function (it) { rows.push([it.no, it.title, it.status]); });
      if (window.MDX && window.MDX.downloadCsv) { window.MDX.downloadCsv(rows, 'magd-expert-35.csv'); return; }
      var blob = new Blob(['\ufeff' + rows.map(function (r) { return r.map(function (v) { var s = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; }).join(','); }).join('\n')], { type: 'text/csv;charset=utf-8;' });
      var u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = 'magd-expert-35.csv'; document.body.appendChild(a); a.click(); setTimeout(function () { try { URL.revokeObjectURL(u); a.remove(); } catch (e) {} }, 1200);
    };
  }
  try { if (!TL2.some(function (t) { return t && t[0] === 'expert'; })) TL2.push(['expert', '🧠', 'العقل المالي 35']); } catch (e) {}
  try { var _tb = toolBody; toolBody = function (k) { if (k === 'expert') { try { return build(); } catch (e) { return '<div class="card bad">خطأ: ' + esc2(e && e.message || e) + '</div>'; } } return _tb.apply(this, arguments); }; } catch (e) {}
  try { var _tc = toolCtl; toolCtl = function (k) { if (k === 'expert') { try { bind(); } catch (e) {} return; } return _tc.apply(this, arguments); }; } catch (e) {}
  try { window.mdxExpert = { getCfg: cfg, version: '3.8.0' }; } catch (e) {}
})();

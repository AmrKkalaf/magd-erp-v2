/* ============================================================
   Magd ERP v2.0.0 — magd-vision.js
   لوحة القيادة البصرية التفاعلية (KPI + شركات + رسوم + تفاصيل متدرجة).
   قراءة فقط للبيانات. الضغط على أي رقم/صف/شريط يفتح تفاصيله.
   ============================================================ */
(function () {
  'use strict';
  if (typeof S === 'undefined' || typeof TL2 === 'undefined') return;

  var DAY = 86400000;
  var RANGE = 30;        // 7 / 30 / 90 / 0 (الكل)
  var VSCOPE = null;     // null = يتبع الشركة النشطة العامة
  var DRILL = [];        // مكدّس التفاصيل (تنقّل تدريجي)
  var MODEL = null;
  var BOUND = false;
  var PAL = ['#0f766e', '#2563eb', '#f59e0b', '#8b5cf6', '#ef4444', '#06b6d4', '#84cc16', '#f97316'];

  function n(x) { var v = +x; return isFinite(v) ? v : 0; }
  function ar(x) { try { return (Math.round(n(x) * 100) / 100).toLocaleString('en-US'); } catch (e) { return String(Math.round(n(x))); } }
  function money(x) { try { return fmt(x); } catch (e) { return ar(x) + ' ج'; } }
  function pct(x) { return ar(Math.round(n(x) * 10) / 10) + '%'; }
  function esc2(s) { try { return esc(s); } catch (e) { return String(s == null ? '' : s); } }
  function g(id) { return document.getElementById(id); }
  function sum(a, f) { var t = 0; (a || []).forEach(function (x) { t += f(x); }); return t; }
  function dt(ts) { try { return ts ? new Date(n(ts)).toLocaleDateString('en-GB') : '—'; } catch (e) { return '—'; } }
  function dayKey(ts) { var d = new Date(n(ts)); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function inR(x, a, b) { var d = n(x && (x.date || x.d)); return d >= a && d < b; }
  function sod(ts) { var d = new Date(n(ts)); d.setHours(0, 0, 0, 0); return d.getTime(); }
  function coList() { try { return (window.companies ? window.companies() : (S.companies || [])).filter(function (c) { return c && c.active !== false; }); } catch (e) { return (S.companies || []).filter(function (c) { return c && c.active !== false; }); } }
  function defCo() { var A = coList(); return (A[0] && A[0].id) || 'co-main'; }
  function recCo(x) { return (x && x.co) || defCo(); }
  function coName(id) { var A = coList(); for (var i = 0; i < A.length; i++) { if (A[i].id === id) return A[i].name || 'شركة'; } return id === '__all' ? 'كل الشركات' : (id || 'شركة'); }
  function coColor(id) { var A = coList(); for (var i = 0; i < A.length; i++) { if (A[i].id === id) { var v = String(A[i].color || ''); return /^#[0-9a-f]{6}$/i.test(v) ? v : PAL[i % PAL.length]; } } return PAL[0]; }
  function mkScope(id) {
    var ids = coList().map(function (c) { return c.id; });
    var cur;
    try { cur = VSCOPE || (window.mdxScopeNow ? window.mdxScopeNow('vision') : (window.activeCo ? window.activeCo() : (ids[0] || 'co-main'))); } catch (e) { cur = ids[0] || 'co-main'; }
    if (id) cur = id;
    if (cur !== '__all' && ids.length && ids.indexOf(cur) < 0) cur = ids[0] || 'co-main';
    return { id: cur, all: cur === '__all', ids: ids, list: coList() };
  }
  function inScope(x, sc) { return sc.all ? sc.ids.indexOf(recCo(x)) >= 0 : recCo(x) === sc.id; }
  function rng() {
    if (typeof window !== 'undefined' && window.mdxTime && typeof window.mdxTime.bounds === 'function') {
      var mt = window.mdxTime.bounds('vision');
      RANGE = mt.isAll ? 0 : mt.days;
      return { a: mt.a, b: mt.b, days: mt.days };
    }
    var t = Date.now();
    if (RANGE === 0) {
      var all = (S.sales || []).concat(S.pt || [], S.expenses || []);
      var min = t; all.forEach(function (x) { var d = n(x && (x.date || x.d)); if (d > 0) min = Math.min(min, d); });
      return { a: 0, b: t + 1, days: Math.max(1, Math.ceil((t - min) / DAY)) };
    }
    return { a: t - RANGE * DAY, b: t + 1, days: RANGE };
  }
  function keyOf(arr, x, i, p) { return (x && x.id) ? String(x.id) : (p + i); }
  function profitSale(x) { return n(x.qty) * (n(x.price) - n(x.cost)); }
  function profitPt(x) { return n(x.fee) - n(x.cost); }
  function epInfoSafe(pid) { try { return typeof epInfo === 'function' ? epInfo(pid) : { net: 0, pending: 0 }; } catch (e) { return { net: 0, pending: 0 }; } }
  function personName(x) {
    if (x && x.pid) { try { return epn(x.pid) || x.pid; } catch (e) { return x.pid; } }
    return String((x && (x.cust || x.customer || x.cname || x.ref || x.name)) || '').trim() || 'غير محدد';
  }
  function personKey(x) {
    if (x && x.pid) return 'p:' + x.pid;
    var r = String((x && (x.cust || x.customer || x.cname || x.ref || x.name)) || '').trim();
    return r ? ('r:' + r.toLowerCase()) : 'u:__unknown__';
  }

  /* ---------- النموذج: مصدر واحد لكل الرسوم والتفاصيل ---------- */
  function buildModel(sc) {
    var R = rng(), a = R.a, b = R.b, t = Date.now();
    var sales = (S.sales || []).filter(function (x) { return x && inScope(x, sc) && inR(x, a, b); }).map(function (x, i) { var o = {}; for (var k in x) o[k] = x[k]; o.__id = keyOf(S.sales || [], x, (S.sales || []).indexOf(x), 's'); return o; });
    var exps = (S.expenses || []).filter(function (x) { return x && inScope(x, sc) && inR(x, a, b); }).map(function (x) { var o = {}; for (var k in x) o[k] = x[k]; o.__id = keyOf(S.expenses || [], x, (S.expenses || []).indexOf(x), 'e'); return o; });
    var pts = (S.pt || []).filter(function (x) { return x && inScope(x, sc) && inR(x, a, b); }).map(function (x) { var o = {}; for (var k in x) o[k] = x[k]; o.__id = keyOf(S.pt || [], x, (S.pt || []).indexOf(x), 't'); return o; });
    var prod = (S.products || []).filter(function (x) { return x && inScope(x, sc); });
    var prevLen = b - a;
    var pSales = (S.sales || []).filter(function (x) { return x && inScope(x, sc) && inR(x, a - prevLen, a); });
    var pExps = (S.expenses || []).filter(function (x) { return x && inScope(x, sc) && inR(x, a - prevLen, a); });
    var pPts = (S.pt || []).filter(function (x) { return x && inScope(x, sc) && inR(x, a - prevLen, a); });

    function sums(ss, ee, tt) {
      var rev = sum(ss, function (x) { return n(x.qty) * n(x.price); });
      var cost = sum(ss, function (x) { return n(x.qty) * n(x.cost); });
      var ex = sum(ee, function (x) { return n(x.amt); });
      var fee = sum(tt, function (x) { return n(x.fee); });
      var pc = sum(tt, function (x) { return n(x.cost); });
      return { rev: rev, cost: cost, gross: rev - cost, ex: ex, fee: fee, pcost: pc, ep: fee - pc, net: rev - cost + fee - pc - ex };
    }
    var cur = sums(sales, exps, pts), prev = sums(pSales, pExps, pPts);

    // سلاسل يومية
    var N = Math.min(60, Math.max(7, R.days)), series = { rev: [], profit: [], exp: [], ep: [] }, days = [];
    for (var i = N - 1; i >= 0; i--) {
      var ts = sod(t) - i * DAY, ke = dayKey(ts);
      var d1 = sales.filter(function (x) { return dayKey(x.date || x.d) === ke; });
      var d2 = pts.filter(function (x) { return dayKey(x.date || x.d) === ke; });
      var d3 = exps.filter(function (x) { return dayKey(x.date || x.d) === ke; });
      days.push({ ts: ts, label: new Date(ts).getDate() + '/' + (new Date(ts).getMonth() + 1) });
      series.rev.push(sum(d1, function (x) { return n(x.qty) * n(x.price); }));
      series.ep.push(sum(d2, profitPt));
      series.exp.push(sum(d3, function (x) { return n(x.amt); }));
      series.profit.push(sum(d1, profitSale) + sum(d2, profitPt) - sum(d3, function (x) { return n(x.amt); }));
    }

    // تجميع المنتجات
    var pm = {};
    sales.forEach(function (x) {
      var id = x.pid || x.id || x.name || 'unknown';
      if (!pm[id]) pm[id] = { key: id, name: x.name || id, qty: 0, rev: 0, cost: 0, profit: 0, n: 0, co: recCo(x) };
      var o = pm[id]; o.n++; o.qty += n(x.qty); o.rev += n(x.qty) * n(x.price); o.cost += n(x.qty) * n(x.cost); o.profit += profitSale(x);
    });
    var products = Object.keys(pm).map(function (k) { var o = pm[k]; o.margin = o.rev > 0 ? o.profit / o.rev * 100 : 0; return o; }).sort(function (x, y) { return y.profit - x.profit; });

    // تجميع العملاء (بيع + دفع)
    var cm = {};
    function cAdd(x, rev, profit, kind) {
      var k = personKey(x); if (!cm[k]) cm[k] = { key: k, name: personName(x), rev: 0, profit: 0, n: 0, pt: 0, sale: 0, last: 0 };
      var o = cm[k]; o.rev += rev; o.profit += profit; o.n++; if (kind === 'pt') o.pt++; else o.sale++; o.last = Math.max(o.last, n(x.date || x.d));
    }
    sales.forEach(function (x) { cAdd(x, n(x.qty) * n(x.price), profitSale(x), 'sale'); });
    pts.forEach(function (x) { cAdd(x, n(x.amt), profitPt(x), 'pt'); });
    var customers = Object.keys(cm).map(function (k) { return cm[k]; }).sort(function (x, y) { return y.profit - x.profit; });

    // تصنيفات
    var catm = {};
    prod.concat(sales.map(function (x) { return { cat: x.cat || 'بدون تصنيف', rev: n(x.qty) * n(x.price), co: recCo(x) }; })).forEach(function (p) {
      var k = p.cat || 'بدون تصنيف'; if (!catm[k]) catm[k] = { key: k, rev: 0, n: 0 }; catm[k].rev += n(p.rev); catm[k].n++;
    });
    var cats = Object.keys(catm).map(function (k) { return catm[k]; }).sort(function (x, y) { return y.rev - x.rev; }).slice(0, 8);

    // مزودو الدفع
    var pm2 = {};
    pts.forEach(function (x) { var k = x.prov || 'غير محدد'; if (!pm2[k]) pm2[k] = { key: k, amt: 0, profit: 0, n: 0 }; pm2[k].amt += n(x.amt); pm2[k].profit += profitPt(x); pm2[k].n++; });
    var provs = Object.keys(pm2).map(function (k) { return pm2[k]; }).sort(function (x, y) { return y.amt - x.amt; });

    // ساعات الذروة (يوم × ساعة)
    var heat = {};
    pts.concat(sales).forEach(function (x) { var d = new Date(n(x.date || x.d)); var k = d.getDay() + '|' + d.getHours(); heat[k] = (heat[k] || 0) + 1; });

    // مستحقات/مخزون/كاش
    var eps = (S.ep || []).filter(function (x) { return inScope(x, sc); });
    var recv = 0, overdue = 0, dueRows = [];
    eps.forEach(function (e) {
      var q = epInfoSafe(e.id), net = Math.max(0, n(q.net)), pend = n(q.pending) + n(q.pendIn) + n(q.pendOut);
      recv += net + pend;
      var late = q.due && n(q.due) < t;
      if (late) { overdue++; dueRows.push({ id: e.id, name: e.name || e.id, val: net, due: q.due }); }
    });
    var invVal = sum(prod, function (p) { return n(p.qty != null ? p.qty : p.stock) * n(p.cost || p.price || 0); });
    var low = prod.filter(function (p) { var q = n(p.qty != null ? p.qty : p.stock); return q > 0 && q <= n(p.min || 5); });
    var dead = prod.filter(function (p) { var q = n(p.qty != null ? p.qty : p.stock); return q > 0 && !products.some(function (o) { return o.key === (p.id || p.name); }); });
    var cash = 0;
    try { var PVv = (typeof PV !== 'undefined' && PV) ? PV : []; cash = sum(PVv, function (v) { return typeof wal === 'function' ? n(wal(v)) : 0; }); } catch (e) { cash = 0; }
    var exDay = sum(exps, function (x) { return n(x.amt); }) / Math.max(1, R.days);
    var runway = exDay > 0 ? cash / exDay : 999;
    var margin = cur.rev > 0 ? cur.gross / cur.rev * 100 : 0;
    var dso = cur.rev > 0 ? recv / (cur.rev / Math.max(1, R.days)) : 0;
    var wc = invVal + recv;
    var roi = wc > 0 ? cur.net / wc * 100 : 0;
    var convNames = {}; var epNames = {};
    (S.sales || []).forEach(function (x) { var k = String(x.cust || x.customer || x.cname || '').trim().toLowerCase(); if (k) convNames[k] = true; });
    pts.forEach(function (x) { var k = personKey(x); if (k.indexOf('r:') === 0) epNames[k.slice(2)] = true; });
    var epN = Object.keys(epNames), matched = epN.filter(function (k) { return convNames[k]; });
    var conv = epN.length ? matched.length / epN.length * 100 : 0;

    // تنبيهات مرتبة بالأولوية
    var alerts = [];
    if (runway < 14) alerts.push({ p: 1, t: 'سيولة', v: 'أيام البقاء ' + ar(Math.round(runway)), d: 'كاش المحافظ لا يغطي 14 يوم مصروفات', vd: 'kpi:runway' });
    if (overdue) alerts.push({ p: 1, t: 'تحصيل', v: overdue + ' عميل متأخر', d: 'مستحق مفتوح في دفع إلكتروني', vd: 'list:due' });
    if (low.length) alerts.push({ p: 2, t: 'مخزون', v: low.length + ' صنف منخفض', d: 'قرب الحد الأدنى', vd: 'list:low' });
    if (conv < 5 && epN.length) alerts.push({ p: 2, t: 'نمو', v: 'تحويل الدفع ' + pct(conv), d: 'ساحبو كاش لا يشترون', vd: 'kpi:conv' });
    if (margin < 10 && cur.rev > 0) alerts.push({ p: 2, t: 'هامش', v: 'هامش ' + pct(margin), d: 'أقل من 10%', vd: 'kpi:margin' });
    if (dead.length) alerts.push({ p: 3, t: 'ركود', v: dead.length + ' صنف راكد', d: 'كاش مجمد في المخزون', vd: 'list:dead' });

    function rows(list, labelFn, subFn, valFn, vdFn) {
      return list.map(function (x, i) { return { label: labelFn(x, i), sub: subFn ? subFn(x, i) : '', val: valFn ? valFn(x, i) : 0, vd: vdFn ? vdFn(x, i) : '' }; });
    }
    var lists = {
      sales: rows(sales, function (x) { return x.name || x.pid || 'عملية بيع'; }, function (x) { return dt(x.date || x.d) + ' · ' + coName(recCo(x)); }, function (x) { return n(x.qty) * n(x.price); }, function (x) { return 'rec:s:' + x.__id; }),
      pt: rows(pts, function (x) { return personName(x); }, function (x) { return dt(x.date || x.d) + ' · ' + (x.prov || '—') + ' · ' + (x.type || '—'); }, function (x) { return n(x.fee) - n(x.cost); }, function (x) { return 'rec:t:' + x.__id; }),
      expenses: rows(exps, function (x) { return x.cat || x.note || 'مصروف'; }, function (x) { return dt(x.date || x.d) + ' · ' + coName(recCo(x)); }, function (x) { return -n(x.amt); }, function (x) { return 'rec:e:' + x.__id; }),
      products: rows(products, function (x) { return x.name; }, function (x) { return 'ربح ' + money(x.profit) + ' · هامش ' + pct(x.margin); }, function (x) { return x.profit; }, function (x) { return 'product:' + x.key; }),
      customers: rows(customers, function (x) { return x.name; }, function (x) { return x.n + ' عملية · آخر نشاط ' + dt(x.last); }, function (x) { return x.profit; }, function (x) { return 'customer:' + x.key; }),
      low: low.map(function (x) { var q = n(x.qty != null ? x.qty : x.stock); return { label: x.name || x.id, sub: 'الحد الأدنى ' + ar(n(x.min || 5)), val: q, valTxt: ar(q) + ' قطعة', vd: '' }; }),
      dead: rows(dead, function (x) { return x.name || x.id; }, function (x) { return 'لا مبيعات في الفترة'; }, function (x) { return n(x.qty != null ? x.qty : x.stock) * n(x.cost || x.price || 0); }, null),
      due: rows(dueRows, function (x) { return x.name; }, function (x) { return 'استحقاق ' + dt(x.due); }, function (x) { return x.val; }, function (x) { return 'customer:p:' + x.id; }),
      alerts: alerts.map(function (x) { return { label: '[' + x.t + '] ' + x.v, sub: x.d, val: x.p, valTxt: 'أولوية ' + x.p, vd: x.vd }; }),
      days: days.map(function (d, i) { return { label: d.label, sub: 'مبيعات ' + money(series.rev[i]) + ' · مصروف ' + money(series.exp[i]), val: series.profit[i], vd: 'day:' + d.ts }; }),
      unattributed: sales.concat(pts, exps, prod).filter(function (x) { return x && !x.co; }).map(function (x) { return { label: x.name || x.cat || x.prov || 'سجل', sub: (x.date || x.d ? dt(x.date || x.d) : 'صنف') + ' · بدون معرّف شركة', val: n(x.amt) || n(x.qty) * n(x.price) || 0, vd: '' }; }),
      missingcost: prod.filter(function (x) { return !(n(x.cost) > 0); }).map(function (x) { return { label: x.name || x.id || 'صنف', sub: 'التكلفة مفقودة أو صفر — الربح المعتبر غير مؤكد', val: n(x.qty != null ? x.qty : x.stock) * n(x.price), vd: '' }; })
    };
    if (sc.all) lists.companies = sc.list.map(function (c) {
      var sm = buildModel(mkScope(c.id));
      return { label: c.name, sub: 'هامش ' + pct(sm.margin) + ' · ' + ar(sm.sales.length) + ' عملية', val: sm.net, vd: 'company:' + c.id };
    });

    return {
      sc: sc, R: R, sales: sales, exps: exps, pts: pts, prod: prod, cur: cur, prev: prev,
      series: series, days: days, products: products, customers: customers, cats: cats, provs: provs,
      heat: heat, recv: recv, overdue: overdue, invVal: invVal, low: low, dead: dead, cash: cash,
      runway: runway, margin: margin, dso: dso, wc: wc, roi: roi, conv: conv, epN: epN.length,
      matched: matched.length, alerts: alerts, lists: lists, t: t
    };
  }

  /* ---------- أدوات العرض ---------- */
  function num(v, vd, cls) { return '<button type="button" class="vd-num ' + (cls || '') + '" ' + (vd ? 'data-vd="' + esc2(vd) + '" title="اضغط للتفاصيل"' : '') + '>' + esc2(v) + '</button>'; }
  function delta(cur, prev) {
    if (!prev) return '<span class="mut" style="font-size:11px">لا مقارنة</span>';
    var d = (cur - prev) / Math.abs(prev) * 100;
    var col = d >= 0 ? '#10b981' : '#ef4444';
    return '<span style="color:' + col + ';font-size:11px;font-weight:700">' + (d >= 0 ? '▲ +' : '▼ ') + pct(d) + '</span> <span class="mut" style="font-size:10px">vs السابق</span>';
  }
  function spark(vals, color, vd) {
    if (!vals.length) return '';
    var W = 96, H = 26, mx = Math.max.apply(null, vals.concat([1])), mn = Math.min.apply(null, vals.concat([0]));
    if (mx === mn) mx = mn + 1;
    var pts = vals.map(function (v, i) { return (i * (W - 2) / Math.max(1, vals.length - 1) + 1).toFixed(1) + ',' + (H - 2 - ((v - mn) / (mx - mn)) * (H - 5)).toFixed(1); });
    return '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" ' + (vd ? 'data-vd="' + esc2(vd) + '" style="cursor:pointer"' : '') + '><title>اضغط للتفاصيل</title><polyline points="' + pts.join(' ') + '" fill="none" stroke="' + (color || '#0f766e') + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }
  function kpiCard(key, title, value, sub, vd, tone, sparkVals, target) {
    var sv = sparkVals ? spark(sparkVals, tone, vd) : '';
    try { if (window.mdxRead && window.mdxRead.kpiCard) return window.mdxRead.kpiCard({ key: key, title: title, value: value, sub: sub, vd: vd, tone: tone, spark: sv, target: target || 0, M: MODEL }); } catch (e) { }
    return '<div class="card mdx-w vd-kpi" style="--sp:3;border-top:3px solid ' + (tone || '#0f766e') + '">' +
      '<div class="row" style="justify-content:space-between;align-items:center"><small style="color:var(--mut)">' + esc2(title) + '</small>' + sv + '</div>' +
      '<b style="display:block;font-size:21px;margin-top:6px">' + num(value, vd) + '</b>' +
      '<div style="margin-top:4px">' + sub + '</div>' +
      '<div class="mut" style="font-size:10px;margin-top:6px">👆 اضغط للتفاصيل</div></div>';
  }
  function dblLine(M) {
    var A = M.series.rev, B = M.series.profit, labels = M.days.map(function (d) { return d.label; });
    if (!A.length) return '<div class="mut">لا بيانات</div>';
    var W = 620, H = 210, L = 48, R = 12, T = 14, Btm = 30, iw = W - L - R, ih = H - T - Btm;
    var mx = Math.max.apply(null, A.concat(B, [1])), mn = Math.min.apply(null, A.concat(B, [0]));
    if (mx === mn) mx = mn + 1;
    function X(i) { return L + (A.length === 1 ? iw / 2 : i * iw / (A.length - 1)); }
    function Y(v) { return T + ih - (v - mn) / (mx - mn) * ih; }
    function path(vals) { return vals.map(function (v, i) { return (i ? 'L' : 'M') + X(i).toFixed(1) + ',' + Y(v).toFixed(1); }).join(' '); }
    var hits = A.map(function (_, i) { return '<rect x="' + (X(i) - 12).toFixed(1) + '" y="' + T + '" width="24" height="' + ih + '" fill="transparent" data-vd="day:' + M.days[i].ts + '" style="cursor:pointer"><title>' + esc2(labels[i]) + ' — مبيعات ' + esc2(money(A[i])) + ' / ربح ' + esc2(money(B[i])) + '</title></rect>'; }).join('');
    var grid = [0, .25, .5, .75, 1].map(function (f) { var v = mn + (mx - mn) * f, y = Y(v); return '<line x1="' + L + '" y1="' + y.toFixed(1) + '" x2="' + (W - R) + '" y2="' + y.toFixed(1) + '" stroke="#e5e7eb" stroke-dasharray="3 3"/><text x="' + (L - 4) + '" y="' + (y + 3).toFixed(1) + '" text-anchor="end" font-size="9" fill="#9ca3af">' + ar(Math.round(v)) + '</text>'; }).join('');
    var labs = labels.map(function (l, i) { if (labels.length > 14 && i % 3 && i !== labels.length - 1) return ''; return '<text x="' + X(i).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="9" fill="#6b7280">' + esc2(l) + '</text>'; }).join('');
    return '<div style="overflow:auto"><svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" style="max-width:100%;height:auto;display:block">' + grid +
      '<path d="' + path(A) + '" fill="none" stroke="#0f766e" stroke-width="2.5"/><path d="' + path(B) + '" fill="none" stroke="#f59e0b" stroke-width="2.5" stroke-dasharray="6 3"/>' + hits + labs + '</svg></div>' +
      '<div class="mut" style="font-size:10px">— مبيعات <span style="color:#0f766e;font-weight:700">تركواز</span> · - - صافي ربح <span style="color:#f59e0b;font-weight:700">ذهبي</span> · اضغط أي يوم</div>';
  }
  function waterfall(M) {
    var c = M.cur, steps = [
      { k: 'rev', l: 'مبيعات', v: c.rev, col: '#0f766e' },
      { k: 'cost', l: '− تكلفة البضاعة', v: -c.cost, col: '#ef4444' },
      { k: 'gross', l: '= مجمل ربح', v: c.gross, col: '#2563eb' },
      { k: 'ep', l: '+ دفع إلكتروني', v: c.ep, col: '#06b6d4' },
      { k: 'exp', l: '− مصروفات', v: -c.ex, col: '#f59e0b' },
      { k: 'net', l: '= صافي الربح', v: c.net, col: c.net >= 0 ? '#10b981' : '#ef4444' }
    ];
    var mx = Math.max.apply(null, steps.map(function (s) { return Math.abs(s.v); }).concat([1]));
    return steps.map(function (s) {
      var w = Math.max(3, Math.abs(s.v) / mx * 100);
      return '<g data-vd="kpi:' + s.k + '" style="cursor:pointer"><div style="margin:7px 0"><div class="row" style="justify-content:space-between"><span style="font-size:12px">' + esc2(s.l) + '</span>' + num(money(s.v), null) + '</div>' +
        '<div style="background:#e5e7eb;border-radius:999px;height:12px;overflow:hidden"><div style="width:' + w.toFixed(1) + '%;height:100%;background:' + s.col + ';border-radius:999px"></div></div></div></g>';
    }).join('') + '<div class="mut" style="font-size:10px">اضغط أي خطوة تشوف مكوّناتها وماذا تعني.</div>';
  }
  function donut(items, valueFn, labelFn) {
    var total = sum(items, valueFn);
    if (total <= 0) return '<div class="mut">لا بيانات</div>';
    var cx = 58, cy = 58, r = 44, sw = 15, off = 0, circ = 2 * Math.PI * r;
    var segs = items.slice(0, 8).map(function (it, i) {
      var v = Math.max(0, valueFn(it)), dash = v / total * circ;
      var s = '<g data-vd="' + esc2(it.vd || '') + '" style="cursor:pointer"><circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="' + PAL[i % PAL.length] + '" stroke-width="' + sw + '" stroke-dasharray="' + dash.toFixed(2) + ' ' + (circ - dash).toFixed(2) + '" stroke-dashoffset="' + (-off).toFixed(2) + '" transform="rotate(-90 ' + cx + ' ' + cy + ')"><title>' + esc2(labelFn(it)) + ' = ' + esc2(money(v)) + '</title></circle></g>';
      off += dash; return s;
    }).join('');
    var leg = items.slice(0, 8).map(function (it, i) {
      var v = valueFn(it), p = total > 0 ? v / total * 100 : 0;
      return '<div class="row" data-vd="' + esc2(it.vd || '') + '" style="gap:6px;align-items:center;margin:4px 0;cursor:pointer"><span style="width:10px;height:10px;border-radius:3px;background:' + PAL[i % PAL.length] + '"></span><span style="font-size:11px;flex:1">' + esc2(labelFn(it)) + '</span>' + num(pct(p), null) + '</div>';
    }).join('');
    return '<div class="row" style="gap:14px;align-items:center;flex-wrap:wrap"><svg width="116" height="116" viewBox="0 0 116 116">' + segs + '<text x="58" y="55" text-anchor="middle" font-size="9" fill="#6b7280">الإجمالي</text><text x="58" y="70" text-anchor="middle" font-size="10" font-weight="700">' + esc2(ar(total)) + '</text></svg><div style="flex:1;min-width:160px">' + leg + '</div></div>';
  }
  function hbars(items, valueFn, labelFn, vdFn) {
    if (!items.length) return '<div class="mut">لا بيانات</div>';
    var mx = Math.max.apply(null, items.map(function (x) { return Math.abs(valueFn(x)); }).concat([1]));
    return items.slice(0, 8).map(function (it, i) {
      var v = valueFn(it), w = Math.max(3, Math.abs(v) / mx * 100), col = v >= 0 ? PAL[i % PAL.length] : '#ef4444';
      return '<div data-vd="' + esc2(vdFn(it)) + '" style="margin:7px 0;cursor:pointer"><div class="row" style="justify-content:space-between"><span style="font-size:11px">' + esc2(labelFn(it)) + '</span>' + num(money(v), null) + '</div><div style="background:#e5e7eb;border-radius:999px;height:10px;overflow:hidden"><div style="width:' + w.toFixed(1) + '%;height:100%;background:' + col + ';border-radius:999px"></div></div></div>';
    }).join('');
  }
  function heatmap(M) {
    var names = ['أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'], hs = [], h;
    for (h = 8; h <= 23; h++) hs.push(h);
    var mx = 1; names.forEach(function (_, d) { hs.forEach(function (hh) { mx = Math.max(mx, n(M.heat[d + '|' + hh])); }); });
    var cell = 18, gap = 2, L = 42, T = 16, W = L + hs.length * (cell + gap) + 4, H = T + names.length * (cell + gap) + 4, out = '';
    names.forEach(function (nm, d) {
      out += '<text x="' + (L - 4) + '" y="' + (T + d * (cell + gap) + 13) + '" text-anchor="end" font-size="9" fill="#6b7280">' + nm + '</text>';
      hs.forEach(function (hh, hi) {
        var v = n(M.heat[d + '|' + hh]), al = v <= 0 ? .05 : .15 + .85 * v / mx;
        out += '<rect x="' + (L + hi * (cell + gap)) + '" y="' + (T + d * (cell + gap)) + '" width="' + cell + '" height="' + cell + '" rx="4" fill="#0f766e" fill-opacity="' + al.toFixed(2) + '" data-vd="hour:' + d + '|' + hh + '" style="cursor:pointer"><title>' + nm + ' ' + hh + ':00 = ' + ar(v) + ' عملية</title></rect>';
        if (v > 0) out += '<text x="' + (L + hi * (cell + gap) + cell / 2) + '" y="' + (T + d * (cell + gap) + 12) + '" text-anchor="middle" font-size="7" pointer-events="none" fill="' + (al > .55 ? '#fff' : '#065f46') + '">' + ar(v) + '</text>';
      });
    });
    return '<div style="overflow:auto"><svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" style="max-width:100%;height:auto;display:block">' + out + '</svg></div>';
  }
  function listTable(rows, limit, title) {
    var arr = (rows || []).slice(0, limit || 8);
    if (!arr.length) return '<div class="mut" style="padding:8px 0">📭 لا توجد بيانات</div>';
    return '<div class="tw"><table><thead><tr><th>البند</th><th>التفاصيل</th><th style="text-align:left">القيمة</th></tr></thead><tbody>' + arr.map(function (r) {
      return '<tr ' + (r.vd ? 'data-vd="' + esc2(r.vd) + '" style="cursor:pointer"' : '') + ' data-text="' + esc2(r.label + ' ' + r.sub) + '"><td><b style="font-size:12px">' + esc2(r.label) + '</b></td><td class="mut" style="font-size:11px">' + esc2(r.sub) + '</td><td style="text-align:left">' + num(r.valTxt || money(r.val), r.vd ? r.vd + '' : null) + '</td></tr>';
    }).join('') + '</tbody></table></div>' + ((rows || []).length > arr.length ? '<button class="btn g sm" style="margin-top:8px" data-vd="list:' + esc2(title) + '">عرض كل البيانات (' + ar(rows.length) + ')</button>' : '');
  }
  var CHART = {
    trend: { t: 'اتجاه المبيعات والربح', how: 'الخط التركوازي = مبيعات كل يوم، والخط الذهبي المتقطع = صافي ربح نفس اليوم. المحور الأفقي الزمن، والرأسي القيمة. اضغط أي يوم في الرسم تشوف سجلاته.', kpi: ['kpi:rev', 'kpi:net'], list: 'days' },
    waterfall: { t: 'من أين جاء الربح؟ (Waterfall)', how: 'كل شريط خطوة في المعادلة: مبيعات − تكلفة البضاعة = مجمل ربح، ثم + دفع إلكتروني − مصروفات = صافي الربح. اضغط أي خطوة تشوف مكوّناتها.', kpi: ['kpi:rev', 'kpi:cost', 'kpi:gross', 'kpi:ep', 'kpi:exp', 'kpi:net'], list: null },
    mix: { t: 'حصة المبيعات', how: 'كل قطعة = نسبة من إجمالي المبيعات. في وضع «كل الشركات» القطع هي الشركات، وفي وضع شركة واحدة القطع هي التصنيفات. اضغط القطعة أو اسمها للتفاصيل.', kpi: ['kpi:rev'], list: null },
    products: { t: 'أفضل المنتجات ربحًا', how: 'طول الشريط = ربح الصنف خلال الفترة، مرتبين من الأعلى ربحًا. اضغط الشريط تشوف فواتير الصنف وتكلفته وهامشه.', kpi: ['kpi:gross', 'kpi:margin'], list: 'products' },
    peak: { t: 'خريطة الذروة (يوم × ساعة)', how: 'كل صف يوم من أيام الأسبوع، وكل عمود ساعة. اللون أغمق والرقم أكبر = عمليات أكثر. اضغط أي خانة تشوف عمليات تلك الساعة.', kpi: null, list: 'pt' },
    providers: { t: 'مزودو الدفع', how: 'طول الشريط = إجمالي حجم عمليات المزود. اضغط المزود تشوف كل عملياته وعمولاتها وتكلفتها.', kpi: ['kpi:ep'], list: 'pt' }
  };
  function chartHTML(key) {
    var d = CHART[key]; if (!d) return '';
    var h = '<div class="card" style="margin-top:10px"><b>📖 كيف تقرأ هذا الرسم</b><div style="font-size:12px;line-height:1.9;margin-top:6px">' + esc2(d.how) + '</div>';
    if (d.kpi && d.kpi.length) h += '<div class="full" style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">' + d.kpi.map(function (v) { return '<button class="btn g sm" data-vd="' + esc2(v) + '">' + esc2((METRIC[v.slice(4)] || {}).t || v) + '</button>'; }).join('') + '</div>';
    if (d.list) h += '<div style="margin-top:8px"><button class="btn g sm" data-vd="list:' + esc2(d.list) + '">📄 فتح السجلات المرتبطة</button></div>';
    return h + '</div>';
  }
  function section(title, sub, body, wide, chartKey) {
    var subHtml = chartKey
      ? '<span class="mut" style="font-size:10px;text-decoration:underline dotted;cursor:pointer" data-vd="chart:' + esc2(chartKey) + '" title="اضغط لشرح الرسم">' + esc2(sub || '') + ' ❓</span>'
      : '<span class="mut" style="font-size:10px">' + esc2(sub || '') + '</span>';
    return '<div class="card" style="grid-column:span ' + (wide || 6) + '"><div class="row" style="justify-content:space-between;align-items:center"><b style="font-size:14px">' + esc2(title) + '</b>' + subHtml + '</div><div style="margin-top:8px">' + body + '</div></div>';
  }

  /* ---------- تعريف المقاييس (لكل مقياس تفاصيله) ---------- */
  var METRIC = {
    rev: { t: 'إجمالي المبيعات', f: '∑ (الكمية × سعر البيع) لفواتير النطاق المحدد', get: function (M) { return M.cur.rev; }, list: 'sales', parts: function (M) { return [['عدد الفواتير', M.sales.length, 'list:sales'], ['متوسط الفاتورة', M.sales.length ? M.cur.rev / M.sales.length : 0, null]]; }, note: 'المبيعات وحدها لا تكفي؛ شوف الهامش والسيولة.' },
    gross: { t: 'مجمل الربح', f: 'المبيعات − تكلفة البضاعة المباعة', get: function (M) { return M.cur.gross; }, list: 'products', parts: function (M) { return [['المبيعات', M.cur.rev, 'kpi:rev'], ['تكلفة البضاعة', -M.cur.cost, 'kpi:cost']]; }, note: 'هامش مجمل الربح = مجمل الربح ÷ المبيعات.' },
    cost: { t: 'تكلفة البضاعة', f: '∑ (الكمية × تكلفة الوحدة)', get: function (M) { return M.cur.cost; }, list: 'products', parts: function (M) { return [['تكلفة/وحدة مرجّحة', M.sales.length ? M.cur.cost / Math.max(1, sum(M.sales, function (x) { return n(x.qty); })) : 0, null]]; }, note: 'أي تكلفة قديمة = ربح وهمي.' },
    ep: { t: 'صافي الدفع الإلكتروني', f: '∑ (العمولة − تكلفة العملية)', get: function (M) { return M.cur.ep; }, list: 'pt', parts: function (M) { return [['إجمالي العمولات', M.cur.fee, null], ['تكلفة العمليات', -M.cur.pc, null], ['عدد العمليات', M.pts.length, 'list:pt']]; }, note: 'قارن العمولة بزمن الكاشر.' },
    exp: { t: 'المصروفات', f: '∑ مبالغ المصروفات في النطاق', get: function (M) { return M.cur.ex; }, list: 'expenses', parts: function (M) { return [['مصروف يومي', M.cur.ex / Math.max(1, M.R.days), null], ['عدد البنود', M.exps.length, 'list:expenses']]; }, note: 'الثابت منها أخطر من المتغير.' },
    net: { t: 'صافي الربح', f: 'مجمل ربح + صافي الدفع − المصروفات', get: function (M) { return M.cur.net; }, list: 'days', parts: function (M) { return [['مجمل ربح', M.cur.gross, 'kpi:gross'], ['دفع إلكتروني', M.cur.ep, 'kpi:ep'], ['مصروفات', -M.cur.ex, 'kpi:exp']]; }, note: 'اضغط المكوّنات تشوف التفاصيل.' },
    margin: { t: 'هامش مجمل الربح', f: 'مجمل الربح ÷ المبيعات × 100', get: function (M) { return M.margin; }, list: 'products', parts: function (M) { return [['مجمل ربح', M.cur.gross, 'kpi:gross'], ['مبيعات', M.cur.rev, 'kpi:rev']]; }, note: 'أقل من 10% يعني هامش ضعيف.' },
    recv: { t: 'المستحقات والمعلّق', f: 'أرصدة الدفع الإلكتروني + المعلّق', get: function (M) { return M.recv; }, list: 'due', parts: function (M) { return [['عملاء متأخرون', M.overdue, 'list:due'], ['متوسط أيام تحصيل', M.dso, null]]; }, note: 'دي فلوسك عند الناس.' },
    inv: { t: 'قيمة المخزون', f: '∑ (الكمية × التكلفة) للأصناف', get: function (M) { return M.invVal; }, list: 'dead', parts: function (M) { return [['أصناف منخفضة', M.low.length, 'list:low'], ['أصناف راكدة', M.dead.length, 'list:dead']]; }, note: 'المخزون كاش مجمد.' },
    cash: { t: 'كاش المحافظ', f: '∑ أرصدة مزودي الدفع', get: function (M) { return M.cash; }, list: 'pt', parts: [], note: 'الكاش المتاح فعليًا الآن.' },
    runway: { t: 'أيام البقاء', f: 'كاش المحافظ ÷ متوسط المصروف اليومي', get: function (M) { return M.runway; }, list: 'expenses', parts: function (M) { return [['كاش', M.cash, 'kpi:cash'], ['مصروف يومي', M.cur.ex / Math.max(1, M.R.days), 'kpi:exp']]; }, note: 'أقل من 14 يوم = وقّف التوسع.' },
    roi: { t: 'العائد على رأس المال العامل', f: 'صافي الربح ÷ (مخزون + مستحقات) × 100', get: function (M) { return M.roi; }, list: 'products', parts: function (M) { return [['صافي ربح', M.cur.net, 'kpi:net'], ['رأس مال عامل', M.wc, null]]; }, note: 'بيقولك هل أنت كفء ولا بس بتدور بفلوس كتير.' },
    dso: { t: 'أيام التحصيل', f: 'المستحقات ÷ (المبيعات ÷ days)', get: function (M) { return M.dso; }, list: 'due', parts: function (M) { return [['مستحقات', M.recv, 'kpi:recv'], ['مبيعات يومية', M.cur.rev / Math.max(1, M.R.days), 'kpi:rev']]; }, note: 'كل يوم زيادة = فلوس مسافرة يوم أكتر.' },
    conv: { t: 'تحويل الدفع إلى بيع', f: 'عملاء دفع ظهروا في المبيعات ÷ عملاء الدفع بالاسم', get: function (M) { return M.conv; }, list: 'customers', parts: function (M) { return [['عملاء دفع بالاسم', M.epN, null], ['ظهروا كعملاء بيع', M.matched, null]]; }, note: 'أقوى رافعة نمو مجانية.' }
  };

  /* ---------- الواجهة الرئيسية ---------- */
  function build() {
    var sc = mkScope(), M = buildModel(sc); MODEL = M;
    var c = M.cur, p = M.prev, curId = sc.id;
    var KGOAL = 0; coList().forEach(function (x) { if (x.id === curId) KGOAL = n(x.goal); });
    var h = '';
    h += '<div class="card" style="background:linear-gradient(135deg,rgba(15,118,110,.10),rgba(37,99,235,.06));border:1px solid rgba(15,118,110,.15)">';
    h += '<div class="row" style="justify-content:space-between;gap:8px;align-items:flex-start;flex-wrap:wrap"><div><b style="font-size:18px">📊 لوحة القيادة البصرية</b><div class="mut" style="font-size:12px;margin-top:4px">اضغط أي رقم أو صف أو شريط… هيفتح لك التفاصيل خطوة بخطوة.</div></div><span class="mut" style="font-size:11px">Magd ERP v2.0.0</span></div>';
    h += '<div style="margin-top:10px">' +
      ((typeof window !== 'undefined' && window.mdxTime) ? window.mdxTime.barHtml('vision', { compact: true }) : '') +
      '<div class="full" style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap;align-items:center">';
    h += (typeof window !== 'undefined' && window.mdxTime) ? '' : [7, 30, 90, 0].map(function (v) { var l = v === 0 ? 'الكل' : 'آخر ' + v + ' يوم'; return '<button class="btn ' + (RANGE === v ? '' : 'g') + ' sm" data-act="range" data-v="' + v + '">' + l + '</button>'; }).join('');
    var opts = coList().map(function (x) { return '<option value="' + esc2(x.id) + '" ' + (curId === x.id ? 'selected' : '') + '>' + esc2(x.name) + '</option>'; }).join('');
    if (coList().length > 1) opts += '<option value="__all" ' + (curId === '__all' ? 'selected' : '') + '>🏢 كل الشركات</option>';
    h += '<select id="vCo" class="sm" title="نطاق الشركة داخل اللوحة" style="max-width:190px">' + opts + '</select>';
    h += '<button class="btn g sm" data-vd="help:main">❓ كيف أقرأ اللوحة</button>';
    h += '<button class="btn g sm" data-vd="export:main">⬇️ CSV</button>';
    h += '<button class="btn g sm" data-act="adopt" title="اعتماد الشركة المختارة كشركة نشطة في كل النظام">✅ اعتماد كشركة نشطة</button>';
    h += '</div></div></div>';

    // شريط الشركات
    if (sc.all) {
      var comps = sc.list.map(function (x) { var m = buildModel(mkScope(x.id)); return { c: x, m: m }; });
      h += '<div class="card" style="border-right:4px solid #0f766e"><div class="row" style="justify-content:space-between"><b>🏢 مقارنة الشركات</b><span class="mut" style="font-size:10px">اضغط أي شركة أو أي رقم</span></div><div class="mdx-grid" style="margin-top:8px">';
      comps.forEach(function (o) {
        h += '<div class="card mdx-w" style="--sp:4;border-top:3px solid ' + coColor(o.c.id) + '"><div data-vd="company:' + esc2(o.c.id) + '" style="cursor:pointer"><b style="font-size:13px">' + esc2(o.c.name) + '</b><div class="mut" style="font-size:10px">اضغط لفتح الشركة</div></div>' +
          '<div style="font-size:11px;margin-top:8px">الربح: ' + num(money(o.m.cur.net), 'company:' + o.c.id) + '<br>المبيعات: ' + num(money(o.m.cur.rev), 'company:' + o.c.id) + '<br>الهامش: ' + num(pct(o.m.margin), 'company:' + o.c.id) + '</div></div>';
      });
      h += '</div></div>';
    } else {
      var c0 = null; coList().forEach(function (x) { if (x.id === curId) c0 = x; });
      var goal = n(c0 && c0.goal);
      h += '<div class="card" style="border-right:5px solid ' + coColor(curId) + '"><div class="row" style="justify-content:space-between;flex-wrap:wrap"><div><b style="font-size:15px">' + esc2(coName(curId)) + '</b><div class="mut" style="font-size:11px">الشركة الحالية · ' + esc2((c0 && c0.cur) || 'ج') + '</div></div>' + num(money(c.net), 'kpi:net') + '</div>' +
        (goal > 0 ? '<div style="margin-top:8px"><div class="row" style="justify-content:space-between"><span class="mut" style="font-size:11px">هدف الشهر</span><b style="font-size:11px">' + pct(Math.min(100, Math.max(0, c.net / goal * 100))) + '</b></div><div class="bar"><i style="width:' + Math.min(100, Math.max(0, c.net / goal * 100)).toFixed(1) + '%"></i></div></div>' : '') + '</div>';
    }

    // KPI
    try { if (window.mdxRead) { h += '<div class="card" style="margin-top:10px">' + window.mdxRead.legendHTML() + '</div>'; h += window.mdxRead.trustRail(M); } } catch (e) { }
    h += '<div class="mdx-grid" style="margin-top:10px">';
    h += '<div class="card mdx-w" style="--sp:12"><b style="font-size:14px">🎯 مؤشرات الأداء (KPI)</b><div class="mut" style="font-size:10px">كل مؤشر فيه خط اتجاه صغير + ضغطة تفاصيل.</div></div>';
    h += kpiCard('net', 'صافي الربح', money(c.net), delta(c.net, p.net), 'kpi:net', M.cur.net >= 0 ? '#f59e0b' : '#ef4444', M.series.profit, KGOAL);
    h += kpiCard('rev', 'المبيعات', money(c.rev), delta(c.rev, p.rev), 'kpi:rev', '#0f766e', M.series.rev, 0);
    h += kpiCard('margin', 'الهامش', pct(M.margin), 'مجمل ربح ÷ مبيعات', 'kpi:margin', '#f59e0b', null, 0);
    h += kpiCard('recv', 'المستحقات', money(M.recv), M.overdue + ' متأخر', 'kpi:recv', '#2563eb', null, 0);
    h += kpiCard('runway', 'أيام البقاء', ar(Math.round(M.runway)), 'كاش ÷ مصروف يومي', 'kpi:runway', M.runway >= 14 ? '#10b981' : '#ef4444', null, 0);
    h += kpiCard('conv', 'تحويل الدفع', pct(M.conv), M.matched + ' من ' + M.epN, 'kpi:conv', '#06b6d4', null, 0);
    h += kpiCard('roi', 'العائد على رأس المال', pct(M.roi), 'ربح ÷ مخزون ومستحقات', 'kpi:roi', '#f59e0b', null, 0);
    h += kpiCard('inv', 'قيمة المخزون', money(M.invVal), M.low.length + ' منخفض · ' + M.dead.length + ' راكد', 'kpi:inv', '#8b5cf6', null, 0);
    h += '</div>';

    // رسوم
    h += '<div class="mdx-grid" style="margin-top:10px">';
    h += section('اتجاه المبيعات والربح', 'اضغط أي يوم', dblLine(M), 8, 'trend');
    h += section('من أين جاء الربح؟ (Waterfall)', 'كل خطوة قابلة للضغط', waterfall(M), 4, 'waterfall');
    var mix = (sc.all ? sc.list.map(function (x) { var m = buildModel(mkScope(x.id)); return { key: x.id, label: x.name, rev: m.cur.rev, vd: 'company:' + x.id }; }) : M.cats.map(function (x) { return { key: x.key, label: x.key, rev: x.rev, vd: 'cat:' + x.key }; }));
    h += section(sc.all ? 'حصة كل شركة من المبيعات' : 'المبيعات حسب التصنيف', 'اضغط القطعة', donut(mix, function (x) { return x.rev; }, function (x) { return x.label; }), 6, 'mix');
    h += section('أفضل المنتجات ربحًا', 'اضغط المنتج', hbars(M.products.filter(function (x) { return x.profit > 0; }), function (x) { return x.profit; }, function (x) { return x.name; }, function (x) { return 'product:' + x.key; }), 6, 'products');
    h += section('خريطة الذروة (يوم × ساعة)', 'لون أغمق = عمليات أكثر', heatmap(M), 6, 'peak');
    h += section('مزودو الدفع', 'حسب الحجم', hbars(M.provs, function (x) { return x.amt; }, function (x) { return x.key; }, function (x) { return 'prov:' + x.key; }), 6, 'providers');
    h += '</div>';
    try { if (window.mdxCharts && window.mdxCharts.buildExtra) h += window.mdxCharts.buildExtra(); } catch (e) { }

    // قوائم
    h += '<div class="mdx-grid" style="margin-top:10px">';
    h += '<div class="card mdx-w" style="--sp:12"><div class="row" style="justify-content:space-between"><b style="font-size:14px">📋 قوائم قابلة للفتح</b><span class="mut" style="font-size:10px">اضغط الصف يفتح التفاصيل، واضغط الرقم يفتح المقياس</span></div></div>';
    h += section('أفضل المنتجات', 'ربح الفترة', listTable(M.lists.products, 6, 'products'), 6);
    h += section('أفضل العملاء', 'حسب الربح', listTable(M.lists.customers, 6, 'customers'), 6);
    h += section('أحدث المبيعات', 'اضغط فاتورة', listTable(M.lists.sales.slice().reverse(), 6, 'sales'), 6);
    h += section('عمليات الدفع', 'اضغط عملية', listTable(M.lists.pt.slice().reverse(), 6, 'pt'), 6);
    h += section('المصروفات', 'اضغط بند', listTable(M.lists.expenses.slice().reverse(), 6, 'expenses'), 6);
    h += section('تنبيهات الآن', 'مرتبة بالأولوية', listTable(M.lists.alerts, 8, 'alerts'), 6);
    h += section('مخزون منخفض', 'اضغط الصنف', listTable(M.lists.low, 6, 'low'), 6);
    h += section('مستحقات متأخرة', 'اضغط العميل', listTable(M.lists.due, 6, 'due'), 6);
    h += '</div>';
    h += '<div class="card" style="margin-top:10px;background:#f8fafc"><b>🧭 الخلاصة</b><div style="font-size:12px;line-height:2;margin-top:6px">' +
      'أعلى أولوية: <b>' + esc2(M.alerts.length ? M.alerts[0].v : 'لا تنبيهات حرجة') + '</b> · ' +
      'أسرع مكسب: <b>' + esc2(M.products.length ? 'تحسين تسعير ' + M.products[0].name : 'رفع تحويل الدفع للبيع') + '</b> · ' +
      'اعمل المتابعة من القوائم فوق، وكل رقم وراه تفاصيله.</div></div>';
    return h;
  }

  /* ---------- درج التفاصيل المتدرّج ---------- */
  function injectStyle() {
    if (g('vdStyle')) return;
    var s = document.createElement('style'); s.id = 'vdStyle';
    s.textContent = '#vdOv{display:flex;align-items:center;justify-content:center}#vdOv .card{max-width:min(980px,96vw);width:100%;max-height:92vh;overflow:hidden;padding:0;display:flex;flex-direction:column}' +
      '.vd-head{padding:12px 14px;border-bottom:1px solid var(--bd);background:var(--surf-2,var(--card));color:var(--tx);flex:none}.vd-body{padding:14px;overflow:auto;max-height:calc(92vh - 74px)}' +
      '.vd-num{border:0;background:transparent;padding:0 2px;cursor:pointer;text-decoration:underline dotted;text-underline-offset:3px;color:inherit;font:inherit;border-radius:4px}.vd-num:hover{background:#fef3c7;color:#92400e}' +
      '.vd-crumb{font-size:11px;color:var(--mut);margin-bottom:6px}.vd-crumb button{border:0;background:transparent;color:#0f766e;cursor:pointer;font-size:11px}.vd-search{width:100%;margin:8px 0}' +
      '.vd-kpi{min-width:150px}@media(max-width:600px){.vd-body{padding:10px}#vdOv .card{max-height:96vh}}';
    document.head.appendChild(s);
  }
  function ensureOv() {
    ensureListeners();
    injectStyle();
    var o = g('vdOv');
    if (o) return o;
    o = document.createElement('div'); o.id = 'vdOv'; o.className = 'ov';
    o.innerHTML = '<div class="card"><div class="vd-head" id="vdHead"></div><div class="vd-body" id="vdBody"></div></div>';
    document.body.appendChild(o);
    o.onclick = function (e) { if (e.target === o) closeDrill(); };
    return o;
  }
  function openDrill(t, k, label, replace) {
    if (!t) return;
    ensureOv();
    if (replace || !DRILL.length) DRILL = [{ t: t, k: k, label: label || '' }];
    else DRILL.push({ t: t, k: k, label: label || '' });
    drawDrill();
  }
  function backDrill() { if (DRILL.length > 1) { DRILL.pop(); drawDrill(); } else closeDrill(); }
  function closeDrill() { var o = g('vdOv'); if (o) o.remove(); DRILL = []; }
  function drawDrill() {
    var o = ensureOv(), f = DRILL[DRILL.length - 1]; if (!f) return;
    var head = '<div class="vd-crumb">' + DRILL.map(function (x, i) { return (i ? ' / ' : '') + '<button data-vd="nav:' + i + '">' + esc2(x.label || titleOf(x.t, x.k)) + '</button>'; }).join('') + '</div>' +
      '<div class="row" style="justify-content:space-between;align-items:center"><b style="font-size:15px">' + esc2(titleOf(f.t, f.k)) + '</b><div><button class="btn g sm" data-act="vdback">↩ رجوع</button> <button class="btn d sm" data-act="vdclose">إغلاق ✕</button></div></div>';
    g('vdHead').innerHTML = head;
    var _vb = g('vdHead').querySelector('[data-act="vdback"]'); if (_vb) _vb.onclick = function (e) { e.preventDefault(); e.stopPropagation(); backDrill(); };
    var _vc = g('vdHead').querySelector('[data-act="vdclose"]'); if (_vc) _vc.onclick = function (e) { e.preventDefault(); e.stopPropagation(); closeDrill(); };
    g('vdBody').innerHTML = drillHTML(f);
    var se = g('vdSearch');
    if (se) se.oninput = function () {
      var q = se.value.trim().toLowerCase(), rows = g('vdBody').querySelectorAll('[data-text]');
      rows.forEach(function (r) { r.style.display = r.getAttribute('data-text').toLowerCase().indexOf(q) >= 0 ? '' : 'none'; });
    };
  }
  function titleOf(t, k) {
    if (METRIC[k]) return METRIC[k].t;
    if (t === 'dict') return '📘 ' + (METRIC[k] ? METRIC[k].t : 'قاموس المؤشرات');
    if (t === 'chart' && CHART[k]) return '📖 ' + CHART[k].t;
    if (t === 'chart') { var map={pareto:'Pareto 80/20',rfm:'RFM العملاء',runrate:'Run-rate',smallm:'Small multiples',sankey:'تدفق الفلوس',anomaly:'شذوذ الأيام',cohort:'Cohort الولاء'}; if(map[k]) return '📖 '+map[k]; }
    if (t === 'company') return '🏢 ' + coName(k);
    if (t === 'product') return '📦 ' + String(k || '');
    if (t === 'customer') return '👤 ' + String(k || '').replace(/^(p:|r:)/, '');
    if (t === 'rec') return '📄 تفاصيل العملية';
    if (t === 'list') return '📋 ' + listName(k);
    if (t === 'day') return '📅 ' + dt(Number(k));
    if (t === 'cat') return '🏷️ ' + String(k || '');
    if (t === 'prov') return '💳 ' + String(k || '');
    if (t === 'hour') return '⏰ ' + String(k || '').replace('|', ' · ') + ':00';
    if (t === 'help') return '❓ كيف تقرأ اللوحة';
    if (t === 'export') return '⬇️ تصدير';
    return 'التفاصيل';
  }
  function listName(k) { return ({ sales: 'المبيعات', pt: 'الدفع الإلكتروني', expenses: 'المصروفات', products: 'المنتجات', customers: 'العملاء', low: 'مخزون منخفض', dead: 'مخزون راكد', due: 'متأخرات', alerts: 'التنبيهات', companies: 'الشركات', days: 'الأيام', unattributed: 'سجلات بلا شركة', missingcost: 'أصناف بلا تكلفة' })[k] || k; }

  function findRec(kind, id) {
    var M = MODEL || buildModel(mkScope());
    var arr = kind === 's' ? M.sales : kind === 't' ? M.pts : M.exps;
    for (var i = 0; i < arr.length; i++) if (arr[i].__id === id) return arr[i];
    return null;
  }
  function fieldRows(o, skip) {
    skip = skip || [];
    return Object.keys(o).filter(function (k) { return k.charAt(0) !== '_' && skip.indexOf(k) < 0 && o[k] !== undefined && o[k] !== null && typeof o[k] !== 'object'; }).map(function (k) {
      var v = o[k], txt = /date|^d$/.test(k) ? dt(v) : String(v);
      return '<tr><td class="mut" style="font-size:11px">' + esc2(k) + '</td><td style="font-size:12px"><b>' + esc2(txt) + '</b></td></tr>';
    }).join('');
  }
  function rowsHtml(rows) { return '<div class="tw"><table><thead><tr><th>البند</th><th>التفاصيل</th><th style="text-align:left">القيمة</th></tr></thead><tbody>' + rows.map(function (r) {
    return '<tr data-text="' + esc2(r.label + ' ' + r.sub) + '" ' + (r.vd ? 'data-vd="' + esc2(r.vd) + '" style="cursor:pointer"' : '') + '><td><b style="font-size:12px">' + esc2(r.label) + '</b></td><td class="mut" style="font-size:11px">' + esc2(r.sub) + '</td><td style="text-align:left">' + num(r.valTxt || money(r.val), r.vd) + '</td></tr>';
  }).join('') + '</tbody></table></div>'; }

  function metricHTML(key) {
    var M = MODEL || buildModel(mkScope()), d = METRIC[key];
    if (!d) return '<div class="mut">مقياس غير معروف</div>';
    var val = d.get(M), pp = d.parts(M) || [];
    var h = '<div class="card" style="background:linear-gradient(135deg,rgba(15,118,110,.08),rgba(37,99,235,.05))"><div class="mut" style="font-size:12px">القيمة الحالية</div><b style="display:block;font-size:30px;margin-top:4px">' + num(money(val), null) + '</b>' +
      '<div class="mut" style="font-size:11px;margin-top:6px">المعادلة: ' + esc2(d.f) + '</div></div>';
    try { if (window.mdxRead) h += '<div class="card" style="margin-top:8px"><div class="row" style="gap:6px;flex-wrap:wrap">' + window.mdxRead.health(key, val, M) + window.mdxRead.confidence(key) + '</div></div>'; } catch (e) { }
    h += '<div class="card" style="margin-top:10px"><b>🧮 تفكيك المؤشر (Waterfall)</b><div class="mut" style="font-size:11px;margin-top:4px">اضغط أي مكوّن تنزل مستوى أعمق.</div>' +
      (window.mdxRead ? window.mdxRead.decompHTML(key, M) : (pp.length ? '<div class="tw" style="margin-top:8px"><table><tbody>' + pp.map(function (x) { return '<tr><td>' + esc2(x[0]) + '</td><td style="text-align:left">' + num(money(x[1]), x[2]) + '</td></tr>'; }).join('') + '</tbody></table></div>' : '')) + '</div>';
    try { if (window.mdxRead) h += '<div class="card" style="margin-top:10px"><b>🔗 من أين جاء الرقم؟</b>' + window.mdxRead.lineageHTML(key, M) + '</div>'; } catch (e) { }
    var sv = M.series.rev, sk = key === 'net' || key === 'exp' || key === 'roi' ? 'profit' : (M.series[key] ? key : 'rev');
    h += '<div class="card" style="margin-top:10px"><b>📈 الاتجاه</b><div style="margin-top:8px">' + spark(M.series[sk], '#0f766e') + '</div><div class="mut" style="font-size:10px">آخر ' + M.series[sk].length + ' يوم</div></div>';
    h += '<div class="card" style="margin-top:10px"><b>💡 ماذا يعني؟</b><div style="font-size:12px;line-height:1.9;margin-top:6px">' + esc2(d.note || '') + '</div></div>';
    if (d.list && M.lists[d.list]) h += '<div class="card" style="margin-top:10px"><div class="row" style="justify-content:space-between"><b>📄 سجلات مرتبطة</b><button class="btn g sm" data-vd="list:' + d.list + '">كل البيانات</button></div><div style="margin-top:8px">' + rowsHtml(M.lists[d.list].slice(0, 8)) + '</div></div>';
    return h;
  }
  function listHTML(key) {
    var M = MODEL || buildModel(mkScope()), rows = M.lists[key] || [];
    var h = '<div class="card"><div class="row" style="justify-content:space-between"><b>' + esc2(listName(key)) + '</b><button class="btn g sm" data-vd="csv:' + key + '">⬇️ CSV</button></div>' +
      '<input id="vdSearch" class="vd-search" placeholder="🔍 ابحث داخل القائمة…">' +
      '<div class="mut" style="font-size:10px">' + ar(rows.length) + ' صف · اضغط أي صف للتفاصيل</div><div style="margin-top:8px">' + rowsHtml(rows) + '</div></div>';
    return h;
  }
  function recordHTML(kind, id) {
    var r = findRec(kind, id);
    if (!r) return '<div class="mut">العملية غير موجودة في النطاق الحالي.</div>';
    var h = '<div class="card"><b>📄 ' + (kind === 's' ? 'فاتورة بيع' : kind === 't' ? 'عملية دفع' : 'مصروف') + '</b><div class="mut" style="font-size:11px;margin-top:4px">كل حقل قابل للفحص.</div>' +
      '<div class="tw" style="margin-top:8px"><table><tbody>' + fieldRows(r) + '</tbody></table></div></div>';
    if (r.pid) h += '<div class="card" style="margin-top:10px"><button class="btn sm" data-vd="customer:p:' + esc2(r.pid) + '">👤 فتح العميل/الحساب</button></div>';
    if (kind === 's') h += '<div class="card" style="margin-top:10px"><b>الربحية</b><div style="font-size:13px;margin-top:6px">الكمية ' + num(ar(r.qty), null) + ' × (سعر ' + num(money(r.price), null) + ' − تكلفة ' + num(money(r.cost), null) + ') = ' + num(money(profitSale(r)), null) + '</div></div>';
    if (kind === 't') h += '<div class="card" style="margin-top:10px"><b>الربحية</b><div style="font-size:13px;margin-top:6px">عمولة ' + num(money(r.fee), null) + ' − تكلفة ' + num(money(r.cost), null) + ' = ' + num(money(profitPt(r)), null) + '</div></div>';
    return h;
  }
  function companyHTML(id) {
    var M = buildModel(mkScope(id)), c0 = null; coList().forEach(function (x) { if (x.id === id) c0 = x; });
    var h = '<div class="card" style="border-right:5px solid ' + coColor(id) + '"><b style="font-size:16px">' + esc2(coName(id)) + '</b><div class="mut" style="font-size:11px">نطاق مستقل عن الشركة النشطة</div>' +
      '<div class="full" style="margin-top:10px;display:flex;gap:6px;flex-wrap:wrap"><button class="btn sm" data-act="switchco" data-v="' + esc2(id) + '">✅ اعتماد كشركة نشطة</button><button class="btn g sm" data-vd="kpi:net">الربح</button><button class="btn g sm" data-vd="list:sales">المبيعات</button></div></div>';
    h += '<div class="mdx-grid" style="margin-top:10px">';
    [['net', M.cur.net], ['rev', M.cur.rev], ['recv', M.recv], ['inv', M.invVal]].forEach(function (x) { h += '<div class="card mdx-w" style="--sp:3"><small class="mut">' + esc2(METRIC[x[0]].t) + '</small><b style="display:block;font-size:18px;margin-top:4px">' + num(money(x[1]), 'kpi:' + x[0]) + '</b></div>'; });
    h += '</div>';
    h += '<div class="card" style="margin-top:10px"><b>📋 أحدث العمليات</b><div style="margin-top:8px">' + rowsHtml(M.lists.sales.slice().reverse().slice(0, 8)) + '</div></div>';
    return h;
  }
  function productHTML(key) {
    var M = MODEL || buildModel(mkScope()), o = null;
    M.products.forEach(function (x) { if (x.key === key) o = x; });
    if (!o) return '<div class="mut">المنتج غير موجود في النطاق.</div>';
    var p0 = null; (S.products || []).forEach(function (x) { if ((x.id || x.name) === key) p0 = x; });
    var h = '<div class="card"><b style="font-size:15px">📦 ' + esc2(o.name) + '</b><div style="font-size:13px;line-height:2;margin-top:6px">المباع: ' + num(ar(o.qty), null) + ' · المبيعات: ' + num(money(o.rev), 'kpi:rev') + ' · التكلفة: ' + num(money(o.cost), 'kpi:cost') + ' · الربح: ' + num(money(o.profit), 'kpi:gross') + ' · الهامش: ' + num(pct(o.margin), 'kpi:margin') + '</div></div>';
    h += '<div class="card" style="margin-top:10px"><b>بيانات الصنف</b><div class="tw" style="margin-top:8px"><table><tbody>' + (p0 ? fieldRows(p0) : '<tr><td class="mut">لا سجل منتج مطابق</td></tr>') + '</tbody></table></div></div>';
    var rr = M.lists.sales.filter(function (x) { return x.label === o.name; });
    h += '<div class="card" style="margin-top:10px"><b>فواتير الصنف (' + ar(rr.length) + ')</b><div style="margin-top:8px">' + rowsHtml(rr.slice(0, 10)) + '</div></div>';
    return h;
  }
  function customerHTML(key) {
    var M = MODEL || buildModel(mkScope()), o = null;
    M.customers.forEach(function (x) { if (x.key === key) o = x; });
    if (!o) {
      var pid = key.indexOf('p:') === 0 ? key.slice(2) : '';
      var inf = pid ? epInfoSafe(pid) : { net: 0, pending: 0 };
      o = { name: pid ? (function () { try { return epn(pid) || pid; } catch (e) { return pid; } })() : key, n: 0, rev: 0, profit: 0, pt: 0, sale: 0, last: 0, info: inf };
    }
    var h = '<div class="card"><b style="font-size:15px">👤 ' + esc2(o.name) + '</b><div style="font-size:13px;line-height:2;margin-top:6px">عمليات: ' + num(ar(o.n), null) + ' · مبيعات: ' + num(money(o.rev), 'kpi:rev') + ' · ربح: ' + num(money(o.profit), 'kpi:net') + ' · آخر نشاط: ' + esc2(dt(o.last)) + '</div></div>';
    if (o.info) h += '<div class="card" style="margin-top:10px"><b>حساب الدفع</b><div style="font-size:13px;margin-top:6px">الرصيد: ' + num(money(o.info.net || 0), 'kpi:recv') + ' · معلّق: ' + num(money(o.info.pending || 0), 'kpi:recv') + '</div></div>';
    var rr = M.lists.sales.concat(M.lists.pt).filter(function (x) { return x.label === o.name; });
    h += '<div class="card" style="margin-top:10px"><b>سجل العميل (' + ar(rr.length) + ')</b><div style="margin-top:8px">' + rowsHtml(rr.slice(0, 12)) + '</div></div>';
    return h;
  }
  function simpleListHTML(key, val) {
    var M = MODEL || buildModel(mkScope()), rows = (M.lists[key] || []).filter(function (x) { return key !== 'hour' || x.vd === 'hour:' + val; });
    return '<div class="card"><b>' + esc2(titleOf('list', key)) + '</b><div style="margin-top:8px">' + rowsHtml(rows.slice(0, 12)) + '</div></div>';
  }
  function drillHTML(f) {
    if (f.t === 'dict') return (window.mdxRead ? window.mdxRead.dictHTML(f.k, MODEL || buildModel(mkScope())) : '<div class="mut">قاموس المؤشرات غير متاح.</div>');
    if (f.t === 'chart') { var ex = chartHTML(f.k); if (ex) return ex; try { if (window.mdxCharts && window.mdxCharts.chartExplain) { var ex2 = window.mdxCharts.chartExplain(f.k); if (ex2) return ex2; } } catch (e) { } return '<div class="mut">لا شرح متاح.</div>'; }
    if (f.t === 'kpi') return metricHTML(f.k);
    if (f.t === 'list') return listHTML(f.k);
    if (f.t === 'rec') { var a = String(f.k).split(':'); return recordHTML(a[0], a[1]); }
    if (f.t === 'company') return companyHTML(f.k);
    if (f.t === 'product') return productHTML(f.k);
    if (f.t === 'customer') return customerHTML(f.k);
    if (f.t === 'day') return listHTML('days');
    if (f.t === 'cat') return hbars((MODEL || buildModel(mkScope())).products, function (x) { return x.profit; }, function (x) { return x.name; }, function (x) { return 'product:' + x.key; });
    if (f.t === 'prov') return listHTML('pt');
    if (f.t === 'hour') return simpleListHTML('pt', f.k);
    if (f.t === 'help') return '<div class="card"><b>🧭 دليل سريع</b><div style="font-size:13px;line-height:2.2;margin-top:8px">' +
      '1) <b>البطاقات العلوية</b>: كل بطاقة مؤشر؛ اضغط الرقم تشوف المعادلة والمكوّنات والسجلات.<br>' +
      '2) <b>الرسوم</b>: كل شريط/قطعة/خانة قابلة للضغط وتفتح نفس المستوى من التفاصيل.<br>' +
      '3) <b>القوائم</b>: اضغط الصف تفتح العملية أو العميل أو الصنف؛ اضغط الرقم تفتح المقياس.<br>' +
      '4) <b>التنقّل</b>: زر رجوع، أو المسار أعلى الدرج، أو Escape للإغلاق.<br>' +
      '5) <b>الشركات</b>: اختر شركة من القائمة أعلى اللوحة، أو «كل الشركات» للمقارنة. الاعتماد يغيّر الشركة في بقية النظام.</div></div>';
    if (f.t === 'export') return '<div class="card"><b>⬇️ تصدير اللوحة</b><div style="margin-top:8px">' + rowsHtml((MODEL || buildModel(mkScope())).lists.alerts) + '</div><button class="btn sm" style="margin-top:8px" data-vd="csv:main">تحميل CSV</button></div>';
    return '<div class="mut">لا تفاصيل متاحة.</div>';
  }

  /* ---------- CSV ---------- */
  function csv(key) {
    var M = MODEL || buildModel(mkScope()), rows = key === 'main' ? M.lists.alerts : (M.lists[key] || []);
    var out = [['البند', 'التفاصيل', 'القيمة']];
    rows.forEach(function (r) { out.push([r.label, r.sub, r.val]); });
    try {
      if (window.MDX && window.MDX.downloadCsv) { window.MDX.downloadCsv(out, 'magd-vision-' + key + '.csv'); return; }
      var txt = '\ufeff' + out.map(function (r) { return r.map(function (v) { var s = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; }).join(','); }).join('\n');
      var blob = new Blob([txt], { type: 'text/csv;charset=utf-8;' }), u = URL.createObjectURL(blob), a = document.createElement('a');
      a.href = u; a.download = 'magd-vision-' + key + '.csv'; document.body.appendChild(a); a.click();
      setTimeout(function () { try { URL.revokeObjectURL(u); a.remove(); } catch (e) {} }, 1200);
    } catch (e) { if (window.MDX) window.MDX.logErr('vision-csv', e); }
  }
  function adopt(id) {
    try { if (window.mdxSwitchCo) { window.mdxSwitchCo(id); return; } } catch (e) { }
    try { localStorage.setItem('mdx_active_co_' + ((typeof CU !== 'undefined' && CU && CU.id) || 'guest'), id); } catch (e) { }
    render();
  }

  /* ---------- الربط ---------- */
  function handle(vd) {
    if (!vd) return;
    var p = vd.indexOf(':'), t = p < 0 ? vd : vd.slice(0, p), k = p < 0 ? '' : vd.slice(p + 1);
    if (t === 'nav') { DRILL = DRILL.slice(0, Number(k) + 1); drawDrill(); return; }
    if (t === 'csv') { csv(k); return; }
    if (t === 'export') { openDrill('export', k, titleOf(t, k), true); return; }
    openDrill(t, k, titleOf(t, k));
  }
  function ensureListeners() {
    if (BOUND) return;
    BOUND = true;
    document.addEventListener('click', function (e) {
      var el = e.target && e.target.closest ? e.target.closest('[data-vd]') : null;
      if (el) { e.preventDefault(); handle(el.getAttribute('data-vd')); return; }
      var act = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
      if (!act || !g('vdOv')) return;
      var a = act.getAttribute('data-act');
      if (a === 'vdback') { e.preventDefault(); backDrill(); }
      if (a === 'vdclose') { e.preventDefault(); closeDrill(); }
      if (a === 'switchco') { adopt(act.getAttribute('data-v')); closeDrill(); }
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && g('vdOv')) { e.stopPropagation(); backDrill(); }
    }, true);
  }
  function bind() {
    ensureListeners();
    var sel = g('vCo');
    if (sel) sel.onchange = function () { VSCOPE = sel.value; try { if (window.mdxToolCo) window.mdxToolCo('vision', VSCOPE); } catch (e) { } try { render(); } catch (e) { } };
    document.querySelectorAll('[data-act="range"]').forEach(function (b) { b.onclick = function () { RANGE = Number(b.getAttribute('data-v')); try { render(); } catch (e) { } }; });
    document.querySelectorAll('[data-act="adopt"]').forEach(function (b) { b.onclick = function () { adopt(mkScope().id); }; });
  }
  ensureListeners();

  try { if (!TL2.some(function (t) { return t && t[0] === 'vision'; })) TL2.push(['vision', '📊', 'لوحة القيادة البصرية']); } catch (e) { }
  try { var _tb = toolBody; toolBody = function (k) { if (k === 'vision') { try { return build(); } catch (e) { return '<div class="card bad">خطأ: ' + esc2(e && e.message || e) + '</div>'; } } return _tb.apply(this, arguments); }; } catch (e) { }
  try { var _tc = toolCtl; toolCtl = function (k) { if (k === 'vision') { try { bind(); } catch (e) { } return; } return _tc.apply(this, arguments); }; } catch (e) { }
  try { window.mdxVisionSetScope = function (id) { VSCOPE = (id === '__all' || !id) ? null : id; try { if (window.mdxToolCo) window.mdxToolCo('vision', id || '__all'); } catch (e) { } }; } catch (e) {}
  try { window.mdxVision = { getModel: function () { return MODEL || buildModel(mkScope()); }, open: openDrill, close: closeDrill, scope: mkScope, setScope: window.mdxVisionSetScope, metricDefs: METRIC }; } catch (e) {}
})();

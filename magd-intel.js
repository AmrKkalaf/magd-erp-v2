/* ============================================================
   Magd ERP v3.8.0 — magd-intel.js
   🎯 مركز الذكاء التحليلي (Data Intelligence Studio)
   5 Advanced Data Analysis Engines on REAL live ERP data:
   1) Wallet Balance & Cap Depletion Forecast (7-day rolling burn rate)
   2) Unified Pareto 80/20 (Shop Profit vs E-Pay Profit + Top 20% Drivers)
   3) Cross-Sell Dual-Customer Finder (E-Pay-only ↔ Shop-only + 1-tap WA)
   4) Same-Weekday Benchmark (Today vs Avg of last 4 same weekdays)
   5) Pricing Leakage Radar (sales & e-pay below min margin/fee + EGP loss)
   + Optional collapsible Executive Quick Strip (الدرج · المحافظ · ربح اليوم · تنبيهات)
   100% offline, CSP-safe, XSS-escaped, 'en-GB' dates, dark/light harmonious.
   ============================================================ */
(function () {
  'use strict';
  if (typeof S === 'undefined' || typeof TL2 === 'undefined') return;

  var VER = '3.8.0';
  var DAY = 86400000;
  var TAB = 'forecast'; // forecast | pareto | cross | weekday | leak
  var K_STRIP = 'magd_exec_strip';

  function n(x) { var v = +x; return isFinite(v) ? v : 0; }
  function r2(x) { return Math.round((n(x) + Number.EPSILON) * 100) / 100; }
  function money(x) { try { return fmt(x); } catch (e) { return (Math.round(n(x) * 100) / 100).toLocaleString('en-US') + ' ج'; } }
  function shortM(x) {
    var v = n(x), av = Math.abs(v), sg = v < 0 ? '-' : '';
    if (av >= 1e6) return sg + (av / 1e6).toFixed(1) + 'M';
    if (av >= 1e3) return sg + (av / 1e3).toFixed(av >= 1e4 ? 0 : 1) + 'k';
    return sg + Math.round(av);
  }
  function pct(x) { return (Math.round(n(x) * 10) / 10) + '%'; }
  function esc2(s) {
    try { if (typeof esc === 'function') return esc(s); } catch (e) {}
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function normAr(s) {
    try { if (typeof _mdxNA === 'function') return _mdxNA(s); } catch (e) {}
    return String(s == null ? '' : s)
      .replace(/[٠-٩]/g, function (d) { return String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)); })
      .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
      .replace(/[\u064B-\u0652\u0640]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
  }
  function normPhone(p) {
    var d = String(p == null ? '' : p).replace(/[٠-٩]/g, function (c) { return String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)); }).replace(/\D/g, '');
    if (d.indexOf('20') === 0 && d.length >= 12) d = '0' + d.slice(2);
    return d.length >= 8 ? d : '';
  }
  function waLink(phone, msg) {
    var d = normPhone(phone);
    var intl = d ? (d.indexOf('0') === 0 ? '2' + d : d) : '';
    return 'https://wa.me/' + intl + '?text=' + encodeURIComponent(msg);
  }
  function sum(a, fn) { var t = 0; (a || []).forEach(function (x) { t += fn(x); }); return t; }
  function sod(ts) {
    try { if (typeof window.sod === 'function') return window.sod(ts); } catch (e) {}
    var d = new Date(ts == null ? Date.now() : ts); d.setHours(0, 0, 0, 0); return d.getTime();
  }
  function walBal(v) {
    try { if (typeof window.walf === 'function') return n(window.walf(v)); } catch (e) {}
    try { if (typeof walf === 'function') return n(walf(v)); } catch (e) {}
    return 0;
  }
  function walFlowSplit(v, dir, a, b) {
    try { if (typeof window._walFlow === 'function') return n(window._walFlow(v, dir, a, b)); } catch (e) {}
    var np = normAr(v);
    return sum((S.pt || []).filter(function (x) {
      if (!x || normAr(x.prov) !== np || (x.pend && x.pendCashOut)) return false;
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
    S.intelCfg = S.intelCfg && typeof S.intelCfg === 'object' ? S.intelCfg : {};
    if (S.intelCfg.minMarginPct == null) S.intelCfg.minMarginPct = 10;
    if (S.intelCfg.minFeePct == null) S.intelCfg.minFeePct = 0.3;
    return S.intelCfg;
  }
  function saveCfg(patch) {
    var c = cfg();
    Object.keys(patch || {}).forEach(function (k) { c[k] = Math.max(0, n(patch[k])); });
    S.intelCfg = c;
    try { if (typeof save === 'function') save(); } catch (e) {}
  }
  function getBounds() {
    if (typeof window !== 'undefined' && window.mdxTime && typeof window.mdxTime.bounds === 'function') {
      return window.mdxTime.bounds('intel');
    }
    var now = Date.now(), d = new Date();
    return { a: new Date(d.getFullYear(), d.getMonth(), 1).getTime(), b: now + DAY, isAll: false, label: 'هذا الشهر', days: Math.max(1, d.getDate()) };
  }
  function getProviders() {
    var base = (typeof PV !== 'undefined' && PV && PV.length) ? PV.slice() : [];
    (S.pt || []).forEach(function (x) { if (x && x.prov && base.indexOf(x.prov) === -1) base.push(x.prov); });
    return base.length ? base : ['فودافون كاش', 'فوري', 'انستاباي'];
  }
  function kpi(t, v, s, tone) {
    return '<div class="card" style="margin:0;padding:11px 12px;border-top:3px solid ' + (tone || '#0f766e') + ';min-width:0">' +
      '<small style="color:var(--mut);font-size:11px">' + esc2(t) + '</small>' +
      '<b style="display:block;font-size:19px;margin-top:4px;color:' + (tone || 'var(--tx)') + ';font-variant-numeric:tabular-nums">' + v + '</b>' +
      (s ? '<div class="mut" style="font-size:10.5px;margin-top:3px">' + s + '</div>' : '') + '</div>';
  }

  /* ============ ENGINE 1: Wallet Forecast ============ */
  function computeForecast() {
    var now = Date.now(), d0 = sod(now), N = new Date();
    var m0 = new Date(N.getFullYear(), N.getMonth(), 1).getTime();
    var w7 = d0 - 6 * DAY;
    var elapsedHrs = Math.max(1, (now - d0) / 3600000);
    var dayOfM = Math.max(1, N.getDate());
    var daysInM = new Date(N.getFullYear(), N.getMonth() + 1, 0).getDate();
    var daysLeftM = Math.max(0, daysInM - dayOfM);

    return getProviders().map(function (v) {
      var bal = walBal(v), l = walLim(v);
      var in7 = walFlowSplit(v, 'in', w7, now + 1), out7 = walFlowSplit(v, 'out', w7, now + 1);
      var inAvg = in7 / 7, outAvg = out7 / 7, netBurn = outAvg - inAvg; // positive = losing balance/day
      var inD = walFlowSplit(v, 'in', d0, d0 + DAY), outD = walFlowSplit(v, 'out', d0, d0 + DAY);
      var inM = walFlowSplit(v, 'in', m0, now + DAY), outM = walFlowSplit(v, 'out', m0, now + DAY);

      var balDays = netBurn > 0.5 ? (bal <= 0 ? 0 : Math.round((bal / netBurn) * 10) / 10) : null;
      var inRateH = inD / elapsedHrs, outRateH = outD / elapsedHrs;
      var inCapEtaH = (l.inD > 0 && inD < l.inD && inRateH > 0) ? Math.round((l.inD - inD) / inRateH * 10) / 10 : null;
      var outCapEtaH = (l.outD > 0 && outD < l.outD && outRateH > 0) ? Math.round((l.outD - outD) / outRateH * 10) / 10 : null;
      var inMPct = l.inM > 0 ? Math.min(100, Math.round(inM / l.inM * 100)) : 0;
      var outMPct = l.outM > 0 ? Math.min(100, Math.round(outM / l.outM * 100)) : 0;
      var inMProj = inM + inAvg * daysLeftM, outMProj = outM + outAvg * daysLeftM;
      var status = 'ok';
      if ((balDays != null && balDays <= 2) || (l.inD > 0 && inD >= l.inD * 0.9) || (l.outD > 0 && outD >= l.outD * 0.9)) status = 'bad';
      else if ((balDays != null && balDays <= 7) || inMPct >= 80 || outMPct >= 80 || (l.inM > 0 && inMProj > l.inM) || (l.outM > 0 && outMProj > l.outM)) status = 'warn';
      return {
        v: v, bal: r2(bal), inAvg: r2(inAvg), outAvg: r2(outAvg), netBurn: r2(netBurn),
        inD: r2(inD), outD: r2(outD), inM: r2(inM), outM: r2(outM), l: l,
        balDays: balDays, inCapEtaH: inCapEtaH, outCapEtaH: outCapEtaH,
        inMPct: inMPct, outMPct: outMPct, inMProj: r2(inMProj), outMProj: r2(outMProj),
        status: status
      };
    });
  }

  function renderForecast() {
    var rows = computeForecast();
    var atRisk = rows.filter(function (r) { return r.status !== 'ok'; }).length;
    var crit = rows.filter(function (r) { return r.status === 'bad'; }).length;
    var totBal = sum(rows, function (r) { return r.bal; });
    var h = '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:8px;margin-bottom:10px">' +
      kpi('إجمالي رصيد المحافظ', money(totBal), rows.length + ' محفظة متابعة', '#0f766e') +
      kpi('محافظ حرجة', String(crit), 'تحتاج تغذية / توزيع فوراً', crit ? '#ef4444' : '#10b981') +
      kpi('محافظ تحت المراقبة', String(atRisk), 'استهلاك عالي أو متوقع تجاوز الحد', atRisk ? '#f59e0b' : '#10b981') +
      '</div>';

    h += '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(270px,1fr));gap:10px">';
    rows.forEach(function (r) {
      var col = r.status === 'bad' ? '#ef4444' : r.status === 'warn' ? '#f59e0b' : '#10b981';
      var lbl = r.status === 'bad' ? '🚨 خطر قريب' : r.status === 'warn' ? '⚠️ راقب الحد' : '✅ آمن';
      var etaBal = r.balDays == null
        ? '📈 صافي وارد إيجابي (+' + money(Math.abs(r.netBurn)) + '/يوم)'
        : (r.balDays <= 0 ? '🚨 الرصيد خلص / سالب!' : '⏳ متوقع يخلص بعد <b>' + r.balDays + ' يوم</b> بمعدل −' + money(r.netBurn) + '/يوم');
      var capLines = '';
      if (r.l.inD > 0) capLines += barLine('📥 استلام اليوم', r.inD, r.l.inD, '#10b981', r.inCapEtaH != null ? ('يوصل 100% بعد ~' + r.inCapEtaH + ' س') : '');
      if (r.l.outD > 0) capLines += barLine('📤 إرسال اليوم', r.outD, r.l.outD, '#38bdf8', r.outCapEtaH != null ? ('يوصل 100% بعد ~' + r.outCapEtaH + ' س') : '');
      if (r.l.inM > 0) capLines += barLine('📥 استلام الشهر (توقع ' + shortM(r.inMProj) + ')', r.inM, r.l.inM, '#14b8a6', r.inMProj > r.l.inM ? '⚠️ متوقع تجاوز الشهري' : '');
      if (r.l.outM > 0) capLines += barLine('📤 إرسال الشهر (توقع ' + shortM(r.outMProj) + ')', r.outM, r.l.outM, '#a855f7', r.outMProj > r.l.outM ? '⚠️ متوقع تجاوز الشهري' : '');
      h += '<div class="card" style="margin:0;border-right:4px solid ' + col + '">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px"><b>' + esc2(r.v) + '</b><span style="font-size:11px;font-weight:700;color:' + col + '">' + lbl + '</span></div>' +
        '<div style="font-size:20px;font-weight:900;margin:4px 0;color:' + (r.bal < 0 ? '#ef4444' : 'var(--tx)') + '">' + money(r.bal) + '</div>' +
        '<div style="font-size:11.5px;margin-bottom:6px">' + etaBal + '</div>' +
        '<div class="mut" style="font-size:10.5px;margin-bottom:4px">متوسط آخر 7 أيام: وارد <b>' + money(r.inAvg) + '</b>/يوم · خارج <b>' + money(r.outAvg) + '</b>/يوم</div>' +
        (capLines || '<div class="mut" style="font-size:10.5px">حدّث حدود المحفظة من شاشة الدفع لتفعيل تنبيهات الوصول للحد.</div>') +
        '</div>';
    });
    h += '</div>';
    return h;
  }

  function barLine(lbl, u, l, clr, hint) {
    var p = l > 0 ? Math.min(100, Math.round(u / l * 100)) : 0;
    var c = p >= 100 ? '#ef4444' : p >= 80 ? '#f59e0b' : clr;
    return '<div style="margin-top:5px;font-size:10.5px"><div style="display:flex;justify-content:space-between;gap:4px"><span>' + esc2(lbl) + '</span><b>' + p + '%</b></div>' +
      '<div style="height:5px;border-radius:99px;background:rgba(148,163,184,.2);overflow:hidden;margin-top:2px"><div style="height:100%;width:' + p + '%;background:' + c + '"></div></div>' +
      (hint ? '<div class="mut" style="font-size:9.5px;margin-top:1px">' + esc2(hint) + '</div>' : '') + '</div>';
  }

  /* ============ ENGINE 2: Unified Pareto 80/20 ============ */
  function computePareto(a, b) {
    var SLS = (S.sales || []).filter(function (x) { return x && n(x.date) >= a && n(x.date) < b; });
    var PT = (S.pt || []).filter(function (x) { return x && x.type !== 'trin' && x.type !== 'tout' && n(x.date) >= a && n(x.date) < b; });
    var shopProf = r2(sum(SLS, function (x) { return n(x.qty) * (n(x.price) - n(x.cost)) - (n(x.disc) + n(x.discount)); }));
    var epProf = r2(sum(PT, function (x) { return n(x.fee) - n(x.cost); }));
    var totProf = Math.max(0, shopProf) + Math.max(0, epProf);

    function buildCurve(mapObj) {
      var arr = Object.keys(mapObj).map(function (k) { return mapObj[k]; }).filter(function (x) { return x.v > 0; }).sort(function (x, y) { return y.v - x.v; });
      var total = sum(arr, function (x) { return x.v; });
      var cum = 0, top80 = 0;
      var out = arr.map(function (x) {
        cum += x.v;
        var cp = total > 0 ? cum / total * 100 : 0;
        if (top80 === 0 && cp >= 80) top80 = outIdx;
        outIdx++;
        return { name: x.name, v: r2(x.v), share: total > 0 ? r2(x.v / total * 100) : 0, cum: r2(cp) };
      });
      return { list: out, total: r2(total), count80: out.length ? (top80 > 0 ? top80 : out.length) : 0 };
    }
    var pm = {};
    SLS.forEach(function (x) {
      var k = x.pid || x.name || 'منتج';
      if (!pm[k]) pm[k] = { name: x.name || k, v: 0 };
      pm[k].v += Math.max(0, n(x.qty) * (n(x.price) - n(x.cost)) - (n(x.disc) + n(x.discount)));
    });
    var em = {};
    var epByNm = {}; (S.ep || []).forEach(function (e) { if (e && e.name) epByNm[normAr(e.name)] = e; });
    PT.forEach(function (x) {
      var pid = x.pid || '';
      var nm = '';
      if (pid) nm = (typeof epn === 'function' ? epn(pid) : pid) || pid;
      else if (x.ref) {
        var rnm = normAr(x.ref);
        if (epByNm[rnm]) { pid = epByNm[rnm].id; nm = epByNm[rnm].name; }
        else { pid = 'ref:' + rnm; nm = String(x.ref).trim(); }
      } else return;
      if (!em[pid]) em[pid] = { name: nm, v: 0 };
      em[pid].v += Math.max(0, n(x.fee) - n(x.cost));
    });
    var outIdx = 1; var prodP = buildCurve(pm);
    outIdx = 1; var epP = buildCurve(em);
    return { shopProf: shopProf, epProf: epProf, totProf: totProf, prodP: prodP, epP: epP };
  }

  function svgPareto(list, clr) {
    var top = list.slice(0, 8);
    if (!top.length) return '<div class="mut" style="font-size:11.5px;padding:12px 0">لا توجد بيانات ربح موجبة في الفترة</div>';
    var mx = Math.max(1, ...top.map(function (x) { return x.v; }));
    var W = 380, H = 165, padT = 18, padB = 38, ph = H - padT - padB;
    var step = (W - 36) / top.length, bw = Math.min(34, step * 0.66);
    var linePts = [];
    var bars = top.map(function (x, i) {
      var cx = 18 + i * step + step / 2;
      var bh = Math.max(3, x.v / mx * ph);
      var yCum = padT + (1 - Math.min(100, x.cum) / 100) * ph;
      linePts.push(cx.toFixed(1) + ',' + yCum.toFixed(1));
      var nm = String(x.name || '').slice(0, 8);
      return '<rect x="' + (cx - bw / 2).toFixed(1) + '" y="' + (padT + ph - bh).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + bh.toFixed(1) + '" rx="4" fill="' + clr + '" opacity=".88"/>' +
        '<text x="' + cx.toFixed(1) + '" y="' + (H - 18) + '" text-anchor="middle" font-size="8.5" fill="var(--mut,#64748b)">' + esc2(nm) + '</text>' +
        '<text x="' + cx.toFixed(1) + '" y="' + (H - 7) + '" text-anchor="middle" font-size="8" font-weight="700" fill="var(--tx,#0f172a)">' + Math.round(x.share) + '%</text>';
    }).join('');
    var y80 = (padT + 0.2 * ph).toFixed(1);
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;height:auto;display:block" direction="ltr">' +
      '<line x1="14" x2="' + (W - 14) + '" y1="' + y80 + '" y2="' + y80 + '" stroke="#f59e0b" stroke-dasharray="4 3" stroke-width="1.2"/>' +
      '<text x="' + (W - 16) + '" y="' + (+y80 - 3) + '" text-anchor="end" font-size="8.5" font-weight="800" fill="#f59e0b">80%</text>' +
      bars +
      '<polyline fill="none" stroke="#f59e0b" stroke-width="2" points="' + linePts.join(' ') + '"/>' +
      top.map(function (x, i) { var cx = 18 + i * step + step / 2, yc = padT + (1 - Math.min(100, x.cum) / 100) * ph; return '<circle cx="' + cx.toFixed(1) + '" cy="' + yc.toFixed(1) + '" r="3" fill="#f59e0b"/>'; }).join('') +
      '</svg>';
  }

  function renderPareto(B) {
    var P = computePareto(B.a, B.b);
    var shPct = P.totProf > 0 ? Math.round(Math.max(0, P.shopProf) / P.totProf * 100) : 0;
    var epPct = P.totProf > 0 ? (100 - shPct) : 0;
    return '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:8px;margin-bottom:10px">' +
      kpi('ربح البضاعة', money(P.shopProf), shPct + '% من إجمالي الربح', '#0d9488') +
      kpi('ربح الدفع الإلكتروني', money(P.epProf), epPct + '% من إجمالي الربح', '#2563eb') +
      kpi('أصناف تصنع 80%', P.prodP.count80 + ' من ' + P.prodP.list.length, 'ركّز مخزونك عليها أولاً', '#10b981') +
      kpi('عملاء دفع تصنع 80%', P.epP.count80 + ' من ' + P.epP.list.length, 'الأهم في المتابعة والولاء', '#9333ea') +
      '</div>' +
      '<div class="card" style="margin-bottom:10px"><b style="font-size:13.5px">⚖️ توزيع مصدر الربح (بضاعة × دفع إلكتروني)</b>' +
      '<div style="display:flex;height:18px;border-radius:99px;overflow:hidden;background:rgba(148,163,184,.2);margin:8px 0">' +
      (shPct ? '<div style="width:' + shPct + '%;background:#0d9488" title="بضاعة ' + shPct + '%"></div>' : '') +
      (epPct ? '<div style="width:' + epPct + '%;background:#2563eb" title="دفع ' + epPct + '%"></div>' : '') +
      '</div><div style="display:flex;justify-content:space-between;font-size:11.5px"><span>🛒 بضاعة <b>' + shPct + '%</b></span><span>💳 دفع إلكتروني <b>' + epPct + '%</b></span></div></div>' +
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:10px">' +
      '<div class="card" style="margin:0"><b style="font-size:13.5px">📦 Pareto المنتجات (أعلى 8)</b>' + svgPareto(P.prodP.list, '#0d9488') + '</div>' +
      '<div class="card" style="margin:0"><b style="font-size:13.5px">💳 Pareto عملاء الدفع (أعلى 8)</b>' + svgPareto(P.epP.list, '#2563eb') + '</div>' +
      '</div>';
  }

  /* ============ ENGINE 3: Cross-Sell Dual-Customer Finder ============ */
  function computeCrossSell(a, b) {
    var shopMap = {}, epMap = {};
    var custById = {}; (S.customers || []).forEach(function (c) { custById[c.id] = c; });
    var epById = {}; (S.ep || []).forEach(function (e) { epById[e.id] = e; });

    function keyOf(name, phone) {
      var ph = normPhone(phone);
      if (ph && ph.length >= 8) return 'ph:' + ph;
      var nm = normAr(name);
      return nm ? 'nm:' + nm : '';
    }

    (S.sales || []).filter(function (x) { return x && n(x.date) >= a && n(x.date) < b; }).forEach(function (s) {
      var c = s.cid ? custById[s.cid] : null;
      var name = (c && c.name) || s.cust || s.customer || s.cname || '';
      var phone = (c && c.phone) || s.phone || '';
      var k = keyOf(name, phone); if (!k) return;
      if (!shopMap[k]) shopMap[k] = { key: k, name: name || phone, phone: phone, n: 0, vol: 0 };
      shopMap[k].n++; shopMap[k].vol += n(s.qty) * n(s.price) - (n(s.disc) + n(s.discount));
    });
    (S.pt || []).filter(function (x) { return x && x.type !== 'trin' && x.type !== 'tout' && n(x.date) >= a && n(x.date) < b; }).forEach(function (p) {
      var e = p.pid ? epById[p.pid] : null;
      var name = (e && e.name) || p.pname || p.ref || '';
      var phone = (e && e.phone) || p.phone || '';
      var k = keyOf(name, phone); if (!k) return;
      if (!epMap[k]) epMap[k] = { key: k, name: name || phone, phone: phone, n: 0, vol: 0 };
      epMap[k].n++; epMap[k].vol += n(p.amt);
    });

    var both = [], epOnly = [], shopOnly = [];
    Object.keys(epMap).forEach(function (k) {
      if (shopMap[k]) both.push({ name: epMap[k].name, phone: epMap[k].phone || shopMap[k].phone, epVol: r2(epMap[k].vol), shopVol: r2(shopMap[k].vol) });
      else epOnly.push(epMap[k]);
    });
    Object.keys(shopMap).forEach(function (k) { if (!epMap[k]) shopOnly.push(shopMap[k]); });
    epOnly.sort(function (x, y) { return y.vol - x.vol; });
    shopOnly.sort(function (x, y) { return y.vol - x.vol; });
    return { both: both, epOnly: epOnly, shopOnly: shopOnly };
  }

  function renderCross(B) {
    var CS = computeCrossSell(B.a, B.b);
    var tot = CS.both.length + CS.epOnly.length + CS.shopOnly.length;
    var dualPct = tot > 0 ? Math.round(CS.both.length / tot * 100) : 0;
    var shopName = (S.shop || 'محلنا');
    function listHtml(arr, msgTpl, emptyTxt) {
      if (!arr.length) return '<div class="empty" style="padding:12px">' + esc2(emptyTxt) + '</div>';
      return '<div class="tw"><table><thead><tr><th>العميل</th><th>عمليات</th><th>الحجم</th><th>واتساب</th></tr></thead><tbody>' +
        arr.slice(0, 15).map(function (c) {
          var link = c.phone ? '<a class="btn sm g" target="_blank" rel="noopener noreferrer" href="' + waLink(c.phone, msgTpl(c)) + '" style="text-decoration:none;padding:3px 8px;min-height:28px">📲 عرض</a>' : '<span class="mut" style="font-size:10.5px">بدون رقم</span>';
          return '<tr><td><b>' + esc2(c.name) + '</b></td><td>' + c.n + '</td><td>' + money(c.vol) + '</td><td>' + link + '</td></tr>';
        }).join('') + '</tbody></table></div>';
    }
    return '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:8px;margin-bottom:10px">' +
      kpi('عملاء مزدوجون (بيع + دفع)', String(CS.both.length), dualPct + '% من قاعدة الفترة', '#10b981') +
      kpi('دفع فقط (فرصة بيع)', String(CS.epOnly.length), 'يسحب/يحوّل ولم يشترِ بضاعة', '#2563eb') +
      kpi('بضاعة فقط (فرصة دفع)', String(CS.shopOnly.length), 'يشتري ولم يستخدم الدفع', '#f59e0b') +
      '</div>' +
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:10px">' +
      '<div class="card" style="margin:0"><b style="font-size:13.5px">💳←🛒 عملاء دفع فقط (اعرض لهم خصم شراء)</b>' +
      listHtml(CS.epOnly, function (c) { return 'أهلاً ' + c.name + ' 🌟 شكراً لتعاملك معانا في خدمات الدفع في ' + shopName + '! ليك عرض خاص لما تشرفنا تشتري أي منتج المرة الجاية 🎁'; }, 'ممتاز! كل عملاء الدفع اشتروا بضاعة أيضاً ✅') + '</div>' +
      '<div class="card" style="margin:0"><b style="font-size:13.5px">🛒←💳 عملاء بضاعة فقط (عرّفهم بخدمات الدفع)</b>' +
      listHtml(CS.shopOnly, function (c) { return 'أهلاً ' + c.name + ' 🌟 في ' + shopName + ' متاح عندنا سحب وإيداع وتحويل فودافون كاش وفوري وإنستاباي بسرعة وأمان 💳'; }, 'ممتاز! كل عملاء البضاعة استخدموا الدفع أيضاً ✅') + '</div>' +
      '</div>';
  }

  /* ============ ENGINE 4: Same-Weekday Benchmark ============ */
  function computeWeekday() {
    var d0 = sod(Date.now());
    var dayName = '';
    try { dayName = new Date(d0).toLocaleDateString('ar-EG', { weekday: 'long' }); } catch (e) { dayName = 'اليوم'; }
    function statsOf(a, b) {
      var sls = (S.sales || []).filter(function (x) { return x && n(x.date) >= a && n(x.date) < b; });
      var pt = (S.pt || []).filter(function (x) { return x && x.type !== 'trin' && x.type !== 'tout' && n(x.date) >= a && n(x.date) < b; });
      var ex = (S.expenses || []).filter(function (x) { return x && n(x.date) >= a && n(x.date) < b; });
      return {
        sales: r2(sum(sls, function (x) { return n(x.qty) * n(x.price) - (n(x.disc) + n(x.discount)); })),
        sProf: r2(sum(sls, function (x) { return n(x.qty) * (n(x.price) - n(x.cost)) - (n(x.disc) + n(x.discount)); })),
        epVol: r2(sum(pt, function (x) { return n(x.amt); })),
        epProf: r2(sum(pt, function (x) { return n(x.fee) - n(x.cost); })),
        exp: r2(sum(ex, function (x) { return n(x.amt); }))
      };
    }
    var today = statsOf(d0, d0 + DAY);
    var hist = [1, 2, 3, 4].map(function (w) { var a = d0 - w * 7 * DAY; return statsOf(a, a + DAY); });
    var avg = {
      sales: r2(sum(hist, function (x) { return x.sales; }) / 4),
      sProf: r2(sum(hist, function (x) { return x.sProf; }) / 4),
      epVol: r2(sum(hist, function (x) { return x.epVol; }) / 4),
      epProf: r2(sum(hist, function (x) { return x.epProf; }) / 4),
      exp: r2(sum(hist, function (x) { return x.exp; }) / 4)
    };
    return { dayName: dayName, today: today, avg: avg };
  }

  function renderWeekday() {
    var W = computeWeekday();
    var metrics = [
      { l: 'مبيعات البضاعة', t: W.today.sales, a: W.avg.sales, inv: false, c: '#0d9488' },
      { l: 'ربح البضاعة', t: W.today.sProf, a: W.avg.sProf, inv: false, c: '#10b981' },
      { l: 'ربح الدفع', t: W.today.epProf, a: W.avg.epProf, inv: false, c: '#2563eb' },
      { l: 'المصاريف', t: W.today.exp, a: W.avg.exp, inv: true, c: '#ef4444' }
    ];
    var mx = Math.max(10, ...metrics.reduce(function (a, m) { return a.concat([m.t, m.a]); }, []));
    var svgW = 380, svgH = 160, padT = 18, padB = 34, ph = svgH - padT - padB, bw = 24, gap = 36, sx = 28;
    var bars = metrics.map(function (m, i) {
      var x = sx + i * (bw * 2 + 4 + gap);
      var ha = Math.max(2, m.a / mx * ph), ht = Math.max(2, m.t / mx * ph);
      return '<rect x="' + x + '" y="' + (padT + ph - ha).toFixed(1) + '" width="' + bw + '" height="' + ha.toFixed(1) + '" rx="4" fill="rgba(148,163,184,.45)"/>' +
        '<rect x="' + (x + bw + 4) + '" y="' + (padT + ph - ht).toFixed(1) + '" width="' + bw + '" height="' + ht.toFixed(1) + '" rx="4" fill="' + m.c + '"/>' +
        '<text x="' + (x + bw + 16) + '" y="' + Math.max(11, padT + ph - ht - 4).toFixed(1) + '" text-anchor="middle" font-size="9" font-weight="800" fill="var(--tx,#0f172a)">' + shortM(m.t) + '</text>' +
        '<text x="' + (x + bw + 2) + '" y="' + (svgH - 12) + '" text-anchor="middle" font-size="9.5" fill="var(--mut,#64748b)">' + m.l.split(' ')[0] + '</text>';
    }).join('');
    var netT = W.today.sProf + W.today.epProf - W.today.exp;
    var netA = W.avg.sProf + W.avg.epProf - W.avg.exp;
    var dPct = Math.abs(netA) > 0.01 ? Math.round((netT - netA) / Math.abs(netA) * 100) : null;
    return '<div class="card" style="margin-bottom:10px;border-right:4px solid #2563eb">' +
      '<b style="font-size:14.5px">📅 مقارنة عادلة: ' + esc2(W.dayName) + ' النهارده × متوسط آخر 4 أيام ' + esc2(W.dayName) + '</b>' +
      '<div class="mut" style="font-size:11.5px;margin-top:3px">بدل ما تقارن يوم إجازة بيوم شغل عادي، دي مقارنة دقيقة بنفس اليوم من الأسبوع.</div>' +
      '<div style="margin-top:10px;font-size:13px">صافي النهارده: <b class="' + (netT >= 0 ? 'ok' : 'bad') + '">' + money(netT) + '</b> مقابل متوسط 4×' + esc2(W.dayName) + ': <b>' + money(netA) + '</b>' +
      (dPct != null ? ' <b style="color:' + (dPct >= 0 ? '#10b981' : '#ef4444') + '">(' + (dPct >= 0 ? '▲ +' : '▼ ') + dPct + '%)</b>' : '') + '</div></div>' +
      '<div class="card" style="margin-bottom:10px"><div style="font-size:10.5px;color:var(--mut);margin-bottom:4px"><span style="display:inline-block;width:9px;height:9px;border-radius:2px;background:rgba(148,163,184,.45);vertical-align:middle"></span> متوسط آخر 4 أيام ' + esc2(W.dayName) + ' &nbsp; <span style="display:inline-block;width:9px;height:9px;border-radius:2px;background:#0d9488;vertical-align:middle"></span> النهارده</div>' +
      '<svg viewBox="0 0 ' + svgW + ' ' + svgH + '" style="width:100%;height:auto;display:block" direction="ltr">' + bars + '</svg></div>' +
      '<div class="card" style="padding:0;overflow:hidden"><div class="tw"><table><thead><tr><th>المؤشر</th><th>النهارده</th><th>متوسط آخر 4 ' + esc2(W.dayName) + '</th><th>الفرق</th></tr></thead><tbody>' +
      metrics.map(function (m) {
        var df = r2(m.t - m.a), good = m.inv ? df <= 0 : df >= 0;
        return '<tr><td><b>' + esc2(m.l) + '</b></td><td>' + money(m.t) + '</td><td>' + money(m.a) + '</td><td class="' + (good ? 'ok' : 'bad') + '"><b>' + (df >= 0 ? '+' : '') + money(df) + '</b></td></tr>';
      }).join('') + '</tbody></table></div></div>';
  }

  /* ============ ENGINE 5: Pricing Leakage Radar ============ */
  function computeLeakage(a, b) {
    var C = cfg(), minM = n(C.minMarginPct), minF = n(C.minFeePct);
    var saleLeaks = [], epLeaks = [];
    (S.sales || []).filter(function (x) { return x && n(x.date) >= a && n(x.date) < b; }).forEach(function (s) {
      var d = n(s.disc) + n(s.discount);
      var rev = n(s.qty) * n(s.price) - d, prof = rev - n(s.qty) * n(s.cost);
      if (rev <= 0) return;
      var mg = prof / rev * 100;
      if (mg < minM) {
        var lost = r2((minM / 100 * rev) - prof);
        saleLeaks.push({ date: s.date, name: s.name || 'منتج', rev: r2(rev), mg: r2(mg), lost: Math.max(0, lost) });
      }
    });
    (S.pt || []).filter(function (x) { return n(x.date) >= a && n(x.date) < b && x.type !== 'trin' && x.type !== 'tout'; }).forEach(function (p) {
      var amt = n(p.amt), net = n(p.fee) - n(p.cost);
      if (amt <= 0) return;
      var fp = net / amt * 100;
      if (fp < minF) {
        var lost = r2((minF / 100 * amt) - net);
        epLeaks.push({ date: p.date, name: (p.prov || '') + ' · ' + (p.ref || (typeof TL !== 'undefined' && TL[p.type]) || p.type || ''), amt: r2(amt), fp: r2(fp), lost: Math.max(0, lost) });
      }
    });
    saleLeaks.sort(function (x, y) { return y.lost - x.lost; });
    epLeaks.sort(function (x, y) { return y.lost - x.lost; });
    var totSaleLost = r2(sum(saleLeaks, function (x) { return x.lost; }));
    var totEpLost = r2(sum(epLeaks, function (x) { return x.lost; }));
    return { saleLeaks: saleLeaks, epLeaks: epLeaks, totSaleLost: totSaleLost, totEpLost: totEpLost, totLost: r2(totSaleLost + totEpLost) };
  }

  function renderLeak(B) {
    var C = cfg(), L = computeLeakage(B.a, B.b);
    window.__intelLeak = L;
    return '<div class="card" style="margin-bottom:10px"><div style="display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap">' +
      '<label style="font-size:11.5px;margin:0">أقل هامش بيع مقبول %<input id="inMinM" type="number" step="0.5" min="0" value="' + esc2(C.minMarginPct) + '" style="width:110px"></label>' +
      '<label style="font-size:11.5px;margin:0">أقل صافي عمولة دفع %<input id="inMinF" type="number" step="0.05" min="0" value="' + esc2(C.minFeePct) + '" style="width:110px"></label>' +
      '<button type="button" class="btn sm" id="inSaveThr">💾 تطبيق الحدود</button>' +
      '<button type="button" class="btn g sm" id="inLeakCsv">⬇️ CSV</button></div></div>' +
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:8px;margin-bottom:10px">' +
      kpi('إجمالي التسرب السعري', money(L.totLost), (L.saleLeaks.length + L.epLeaks.length) + ' عملية تحت الحد', L.totLost > 0 ? '#ef4444' : '#10b981') +
      kpi('فاقد المبيعات', money(L.totSaleLost), L.saleLeaks.length + ' فاتورة/صنف', L.totSaleLost > 0 ? '#f59e0b' : '#10b981') +
      kpi('فاقد الدفع الإلكتروني', money(L.totEpLost), L.epLeaks.length + ' عملية دفع', L.totEpLost > 0 ? '#f59e0b' : '#10b981') +
      '</div>' +
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:10px">' +
      '<div class="card" style="margin:0"><b style="font-size:13.5px">🛒 مبيعات تحت هامش ' + pct(C.minMarginPct) + '</b>' +
      (L.saleLeaks.length ? '<div class="tw" style="margin-top:6px"><table><thead><tr><th>التاريخ</th><th>الصنف</th><th>الهامش</th><th>الفاقد</th></tr></thead><tbody>' +
        L.saleLeaks.slice(0, 20).map(function (x) { return '<tr><td>' + new Date(x.date).toLocaleDateString('en-GB') + '</td><td>' + esc2(x.name) + '</td><td class="bad">' + pct(x.mg) + '</td><td class="bad"><b>' + money(x.lost) + '</b></td></tr>'; }).join('') +
        '</tbody></table></div>' : '<div class="empty" style="padding:12px">مفيش تسرب سعري في المبيعات ✅</div>') + '</div>' +
      '<div class="card" style="margin:0"><b style="font-size:13.5px">💳 دفع إلكتروني تحت عمولة ' + pct(C.minFeePct) + '</b>' +
      (L.epLeaks.length ? '<div class="tw" style="margin-top:6px"><table><thead><tr><th>التاريخ</th><th>العملية</th><th>العمولة %</th><th>الفاقد</th></tr></thead><tbody>' +
        L.epLeaks.slice(0, 20).map(function (x) { return '<tr><td>' + new Date(x.date).toLocaleDateString('en-GB') + '</td><td>' + esc2(x.name) + '</td><td class="bad">' + pct(x.fp) + '</td><td class="bad"><b>' + money(x.lost) + '</b></td></tr>'; }).join('') +
        '</tbody></table></div>' : '<div class="empty" style="padding:12px">مفيش تسرب عمولة في الدفع ✅</div>') + '</div>' +
      '</div>';
  }

  /* ============ MAIN TOOL VIEW ============ */
  function build() {
    var B = getBounds();
    var tBar = (typeof window !== 'undefined' && window.mdxTime) ? window.mdxTime.barHtml('intel', { compact: true }) : '';
    var tabs = [
      ['forecast', '⏳ توقّع النفاد'],
      ['pareto', '📊 Pareto 80/20'],
      ['cross', '🤝 العميل المزدوج'],
      ['weekday', '📅 مقارنة الأيام'],
      ['leak', '🚨 التسرب السعري']
    ];
    var body = TAB === 'forecast' ? renderForecast()
      : TAB === 'pareto' ? renderPareto(B)
      : TAB === 'cross' ? renderCross(B)
      : TAB === 'weekday' ? renderWeekday()
      : renderLeak(B);

    return '<div id="intelRoot">' +
      '<div class="card" style="background:linear-gradient(135deg,rgba(15,118,110,.15),rgba(99,102,241,.10));border:1px solid rgba(15,118,110,.22)">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">' +
      '<div><b style="font-size:18px">🎯 مركز الذكاء التحليلي</b>' +
      '<div class="mut" style="font-size:12px;margin-top:3px">5 محرّكات تحليل ذكية على بياناتك الحقيقية · ' + esc2(B.label) + '</div></div>' +
      '<span class="mut" style="font-size:11px">v' + VER + '</span></div>' +
      (tBar ? '<div style="margin-top:10px;padding:6px 8px;border-radius:11px;background:var(--card);border:1px solid var(--bd)">' + tBar + '</div>' : '') +
      '<div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:10px">' +
      tabs.map(function (t) { return '<button type="button" class="btn ' + (TAB === t[0] ? '' : 'g') + ' sm" data-itab="' + t[0] + '">' + t[1] + '</button>'; }).join('') +
      '</div></div>' + body + '</div>';
  }

  function bind() {
    document.querySelectorAll('[data-itab]').forEach(function (b) {
      b.onclick = function () { TAB = b.dataset.itab; try { render(); } catch (e) {} };
    });
    var sv = document.getElementById('inSaveThr');
    if (sv) sv.onclick = function () {
      saveCfg({
        minMarginPct: (document.getElementById('inMinM') || {}).value,
        minFeePct: (document.getElementById('inMinF') || {}).value
      });
      try { render(); } catch (e) {}
    };
    var cv = document.getElementById('inLeakCsv');
    if (cv) cv.onclick = function () {
      var L = window.__intelLeak || { saleLeaks: [], epLeaks: [] };
      var rows = [['النوع', 'التاريخ', 'البيان', 'المبلغ', 'النسبة %', 'الفاقد']];
      L.saleLeaks.forEach(function (x) { rows.push(['بيع', new Date(x.date).toLocaleDateString('en-GB'), x.name, x.rev, x.mg, x.lost]); });
      L.epLeaks.forEach(function (x) { rows.push(['دفع', new Date(x.date).toLocaleDateString('en-GB'), x.name, x.amt, x.fp, x.lost]); });
      if (window.MDX && window.MDX.downloadCsv) { window.MDX.downloadCsv(rows, 'magd-pricing-leakage.csv'); return; }
      var bl = new Blob(['\ufeff' + rows.map(function (r) { return r.map(function (v) { var s = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; }).join(','); }).join('\n')], { type: 'text/csv;charset=utf-8;' });
      var u = URL.createObjectURL(bl), a = document.createElement('a'); a.href = u; a.download = 'magd-pricing-leakage.csv'; document.body.appendChild(a); a.click(); setTimeout(function () { try { URL.revokeObjectURL(u); a.remove(); } catch (e) {} }, 1200);
    };
  }

  /* ============ OPTIONAL COLLAPSIBLE EXECUTIVE STRIP ============ */
  function isStripOpen() {
    try { return localStorage.getItem(K_STRIP) === '1'; } catch (e) { return false; }
  }
  function toggleStrip() {
    var next = !isStripOpen();
    try { localStorage.setItem(K_STRIP, next ? '1' : '0'); } catch (e) {}
    renderExecStrip();
  }
  function renderExecStrip() {
    if (typeof document === 'undefined') return;
    var nav = document.getElementById('nav');
    if (!nav || !nav.parentNode) return;
    var box = document.getElementById('execStripBar');
    if (!box) {
      box = document.createElement('div');
      box.id = 'execStripBar';
      box.style.cssText = 'margin:0 0 8px';
      nav.parentNode.insertBefore(box, nav.nextSibling);
    }
    var open = isStripOpen();
    if (!open) {
      box.innerHTML = '<div style="display:flex;justify-content:flex-end"><button type="button" id="exStripTog" class="btn g sm" style="min-height:24px;padding:1px 9px;font-size:10.5px;opacity:.85">⚡ ملخص المالك السريع ▾</button></div>';
      var t0 = box.querySelector('#exStripTog'); if (t0) t0.onclick = toggleStrip;
      return;
    }
    var drw = 0; try { if (typeof window.cashBal === 'function') drw = n(window.cashBal()); } catch (e) {}
    var wTot = sum(getProviders(), walBal);
    var d0 = sod(Date.now());
    var dayP = sum((S.sales || []).filter(function (x) { return x && n(x.date) >= d0 && n(x.date) < d0 + DAY; }), function (x) { return n(x.qty) * (n(x.price) - n(x.cost)) - (n(x.disc) + n(x.discount)); }) +
      sum((S.pt || []).filter(function (x) { return x && x.type !== 'trin' && x.type !== 'tout' && n(x.date) >= d0 && n(x.date) < d0 + DAY; }), function (x) { return n(x.fee) - n(x.cost); }) -
      sum((S.expenses || []).filter(function (x) { return n(x.date) >= d0 && n(x.date) < d0 + DAY; }), function (x) { return n(x.amt); });
    var fcRisk = computeForecast().filter(function (r) { return r.status === 'bad'; }).length;
    box.innerHTML = '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:6px 10px;border-radius:11px;background:var(--card);border:1px solid var(--bd);font-size:11.5px">' +
      '<span>🏦 الدرج: <b>' + money(drw) + '</b></span>' +
      '<span>👛 المحافظ: <b>' + money(wTot) + '</b></span>' +
      '<span>📈 ربح اليوم: <b class="' + (dayP >= 0 ? 'ok' : 'bad') + '">' + money(dayP) + '</b></span>' +
      '<span>' + (fcRisk ? '🚨 تنبيهات: <b class="bad">' + fcRisk + '</b>' : '✅ <span class="ok">مستقر</span>') + '</span>' +
      '<button type="button" id="exStripTog" class="btn g sm" style="margin-inline-start:auto;min-height:24px;padding:1px 8px;font-size:10.5px">إخفاء ▴</button></div>';
    var t1 = box.querySelector('#exStripTog'); if (t1) t1.onclick = toggleStrip;
  }

  try { if (!TL2.some(function (t) { return t && t[0] === 'intel'; })) TL2.push(['intel', '🎯', 'الذكاء التحليلي']); } catch (e) {}
  try {
    var _tb = toolBody;
    toolBody = function (k) {
      if (k === 'intel') { try { return build(); } catch (e) { return '<div class="card bad">خطأ: ' + esc2(e && e.message || e) + '</div>'; } }
      return _tb.apply(this, arguments);
    };
  } catch (e) {}
  try {
    var _tc = toolCtl;
    toolCtl = function (k) {
      if (k === 'intel') { try { bind(); } catch (e) {} return; }
      return _tc.apply(this, arguments);
    };
  } catch (e) {}
  try {
    var _rn = window.render;
    if (typeof _rn === 'function' && !_rn.__intelStrip) {
      var wr = function () { var r = _rn.apply(this, arguments); try { renderExecStrip(); } catch (e) {} return r; };
      wr.__intelStrip = true;
      window.render = wr;
    }
  } catch (e) {}
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { try { renderExecStrip(); } catch (e) {} });
    else try { renderExecStrip(); } catch (e) {}
  }

  try {
    window.mdxIntel = {
      version: VER,
      computeForecast: computeForecast,
      computePareto: computePareto,
      computeCrossSell: computeCrossSell,
      computeWeekday: computeWeekday,
      computeLeakage: computeLeakage,
      toggleStrip: toggleStrip
    };
  } catch (e) {}
})();

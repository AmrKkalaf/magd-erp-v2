/* ============================================================
   Magd ERP v2.3.0 — magd-epay.js
   مركز قيادة CFO لعملاء الدفع الإلكتروني (4 تبويبات + فلاتر + بحث + واتساب + رادار حدود المحافظ).
   قراءة فقط لبيانات الأعمال (يحفظ فقط إعدادات العتبات في S.mgdEpayCfg).
   ============================================================ */
(function () {
  'use strict';
  if (typeof S === 'undefined' || typeof TL2 === 'undefined') return;

  var DAY = 86400000;
  var RANGE = 30; // 7 | 30 | 90 | 0
  var SUBTAB = 'summary'; // summary | customers | risk | wallets
  var PROV_F = '';
  var TYPE_F = '';
  var Q = '';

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

  function nProv(p) { return (window.MDX && window.MDX.normProv) ? window.MDX.normProv(p) : (String(p || '').trim() || 'غير محدد'); }
  function nType(t) { return (window.MDX && window.MDX.normPtType) ? window.MDX.normPtType(t) : (t || 'other'); }
  function typeLabel(k) {
    var nk = nType(k);
    return TYPE_AR[nk] || k || 'أخرى';
  }
  function n(x) { var v = +x; return isFinite(v) ? v : 0; }
  function r2(x) { return Math.round(n(x) * 100) / 100; }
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

  function personKey(x) {
    if (x && x.pid) return 'id:' + x.pid;
    var nm = String((x && (x.pname || x.ref || x.phone)) || '').trim();
    return nm ? ('nm:' + nm) : 'anon';
  }
  function epMap() {
    var m = {};
    (S.ep || []).forEach(function (e) { if (e && e.id) m[e.id] = e; });
    return m;
  }
  function personName(x, em) {
    if (x && x.pid && em[x.pid]) return em[x.pid].name || '—';
    return String((x && (x.pname || x.ref)) || 'عميل غير مسجل').trim() || 'عميل غير مسجل';
  }
  function profitPT(x) { return n(x.fee) - n(x.cost); }
  function amtPT(x) { return n(x.amt); }

  function epInfoSafe(pid) {
    try { if (typeof epInfo === 'function') return epInfo(pid) || {}; } catch (e) {}
    var d = sum((S.epd || []).filter(function (x) { return x && x.pid === pid; }), function (x) { return n(x.amt); });
    var p = sum((S.epp || []).filter(function (x) { return x && x.pid === pid; }), function (x) { return n(x.amt); });
    return { net: Math.max(0, d - p), pendIn: 0, pendOut: 0, pending: 0, credit: Math.max(0, p - d) };
  }

  function range() {
    var now = Date.now(), b = now + 1;
    var a = RANGE === 0 ? 0 : (now - RANGE * DAY);
    var len = RANGE === 0 ? 0 : RANGE * DAY;
    return { a: a, b: b, pa: RANGE === 0 ? 0 : (a - len), pb: a, label: RANGE === 0 ? 'كل الوقت' : ('آخر ' + RANGE + ' يوم') };
  }
  function inR(x, a, b) { var t = n(x && x.date); return t >= a && t < b; }

  function filterPts(a, b, applyFilters) {
    var em = epMap();
    var qn = Q.trim().toLowerCase();
    return (S.pt || []).filter(function (x) {
      if (!x) return false;
      if (RANGE !== 0 && !inR(x, a, b)) return false;
      if (!applyFilters) return true;
      if (PROV_F && nProv(x.prov) !== PROV_F) return false;
      if (TYPE_F && nType(x.type || x.kind) !== TYPE_F) return false;
      if (qn) {
        var nm = personName(x, em).toLowerCase();
        var ph = String((x.pid && em[x.pid] && em[x.pid].phone) || x.phone || x.ref || '').toLowerCase();
        if (nm.indexOf(qn) < 0 && ph.indexOf(qn) < 0) return false;
      }
      return true;
    });
  }

  function deltaBadge(cur, prev) {
    if (RANGE === 0 || !prev) return '';
    var d = ((cur - prev) / Math.max(Math.abs(prev), 1)) * 100;
    var cls = d >= 0 ? 'ok' : 'bad';
    return ' <small class="' + cls + '">' + (d >= 0 ? '▲' : '▼') + pct(Math.abs(d)) + '</small>';
  }

  function table(headers, rows) {
    if (!rows.length) return '<div class="mut" style="padding:8px 0">لا توجد بيانات مطابقة.</div>';
    return '<div class="tw"><table><thead><tr>' +
      headers.map(function (h) { return '<th>' + h + '</th>'; }).join('') +
      '</tr></thead><tbody>' + rows.map(function (r) {
        return '<tr>' + r.map(function (c) { return '<td>' + c + '</td>'; }).join('') + '</tr>';
      }).join('') + '</tbody></table></div>';
  }

  function kpi(label, val, sub, cls) {
    return '<div class="stat"><small>' + esc2(label) + '</small><b class="' + (cls || '') + '">' + val + '</b>' + (sub ? '<div class="mut" style="font-size:10.5px;margin-top:2px">' + sub + '</div>' : '') + '</div>';
  }

  function analyze() {
    var R = range();
    var cfg = getCfg();
    var em = epMap();
    var cur = filterPts(R.a, R.b, true);
    var prev = RANGE === 0 ? [] : filterPts(R.pa, R.pb, true);

    var amt = sum(cur, amtPT), fee = sum(cur, function (x) { return n(x.fee); }), cost = sum(cur, function (x) { return n(x.cost); });
    var profit = fee - cost;
    var pAmt = sum(prev, amtPT), pFee = sum(prev, function (x) { return n(x.fee); }), pCost = sum(prev, function (x) { return n(x.cost); });
    var pProfit = pFee - pCost;
    var feeRate = amt > 0 ? (fee / amt) * 100 : 0;
    var pFeeRate = pAmt > 0 ? (pFee / pAmt) * 100 : 0;

    // Group by person
    var pMap = {};
    cur.forEach(function (x) {
      var k = personKey(x);
      if (!pMap[k]) {
        var inf = x.pid ? epInfoSafe(x.pid) : { net: 0, pending: 0, pendIn: 0 };
        pMap[k] = {
          key: k, pid: x.pid || '', name: personName(x, em),
          phone: (x.pid && em[x.pid] && em[x.pid].phone) || x.phone || '',
          n: 0, amt: 0, fee: 0, cost: 0, profit: 0,
          pending: n(inf.pending) + n(inf.pendIn), credit: n(inf.net),
          last: 0, types: {}
        };
      }
      var o = pMap[k];
      o.n++; o.amt += amtPT(x); o.fee += n(x.fee); o.cost += n(x.cost); o.profit += profitPT(x);
      o.last = Math.max(o.last, n(x.date));
      o.types[x.type || x.kind || 'other'] = true;
    });
    var persons = Object.keys(pMap).map(function (k) {
      var o = pMap[k];
      o.margin = o.amt > 0 ? (o.profit / o.amt) * 100 : 0;
      o.per1k = o.amt > 0 ? (o.profit / o.amt) * 1000 : 0;
      o.kinds = Object.keys(o.types).length;
      return o;
    });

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
      o.shortage = wrByProv[k] ? wrByProv[k].shortage : 0;
      o.netAfterShortage = o.profit + o.shortage;
      return o;
    }).sort(function (a, b) { return b.netAfterShortage - a.netAfterShortage; });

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
      return o;
    }).sort(function (a, b) { return b.profit - a.profit; });

    // Wallet limits + proactive ETA hours to hit daily limit
    var now = Date.now(), s0 = sodTs(now), elapsedHrs = Math.max(0.5, (now - s0) / 3600000);
    var ms = new Date(now); ms.setDate(1); ms.setHours(0, 0, 0, 0);
    var walRows = allProvs.map(function (v) {
      var lim = (S.wlim && S.wlim[v]) || {};
      var dLim = n(lim.d), mLim = n(lim.m);
      var usedD = sum((S.pt || []).filter(function (x) { return x && nProv(x.prov) === v && n(x.date) >= s0; }), amtPT);
      var usedM = sum((S.pt || []).filter(function (x) { return x && nProv(x.prov) === v && n(x.date) >= ms.getTime(); }), amtPT);
      var paceHr = usedD / elapsedHrs;
      var hrsLeft = (dLim > 0 && paceHr > 0 && usedD < dLim) ? ((dLim - usedD) / paceHr) : null;
      var bal = 0; try { bal = typeof wal === 'function' ? n(wal(v)) : 0; } catch (e) {}
      return {
        prov: v, bal: bal, usedD: usedD, dLim: dLim, pctD: dLim > 0 ? (usedD / dLim) * 100 : 0,
        usedM: usedM, mLim: mLim, pctM: mLim > 0 ? (usedM / mLim) * 100 : 0, hrsLeft: hrsLeft
      };
    });

    // Low-fee txns using configurable threshold
    var lowFee = cur.filter(function (x) {
      var a = amtPT(x);
      return a > 0 && ((n(x.fee) / a) * 100) < n(cfg.lowFeePct);
    }).sort(function (a, b) { return (n(a.fee) / Math.max(1, amtPT(a))) - (n(b.fee) / Math.max(1, amtPT(b))); }).slice(0, 10);

    // Debtors & exposure
    var dueList = (S.ep || []).map(function (e) {
      var inf = epInfoSafe(e.id);
      var exposure = Math.max(0, n(inf.net)) + n(inf.pending) + n(inf.pendIn);
      return { id: e.id, name: e.name || '—', phone: e.phone || '', net: Math.max(0, n(inf.net)), pend: n(inf.pending) + n(inf.pendIn), exposure: exposure };
    }).filter(function (x) { return x.exposure > 0; }).sort(function (a, b) { return b.exposure - a.exposure; });

    // Cash withdrawers not buying from shop (cross-sell opportunity!)
    var shopPhones = {};
    (S.customers || []).forEach(function (c) { var ph = String(c && c.phone || '').replace(/\D/g, '').slice(-10); if (ph) shopPhones[ph] = 1; });
    var crossSell = persons.filter(function (p) {
      var ph = String(p.phone || '').replace(/\D/g, '').slice(-10);
      return p.n >= 2 && (!ph || !shopPhones[ph]);
    }).sort(function (a, b) { return b.amt - a.amt; }).slice(0, 8);

    return {
      R: R, cfg: cfg, cur: cur, amt: amt, fee: fee, cost: cost, profit: profit,
      pAmt: pAmt, pProfit: pProfit, feeRate: feeRate, pFeeRate: pFeeRate,
      persons: persons, allProvs: allProvs, provRows: provRows, typeRows: typeRows,
      walRows: walRows, wrRows: Object.keys(wrByProv).map(function (k) { return wrByProv[k]; }),
      lowFee: lowFee, dueList: dueList, crossSell: crossSell, em: em
    };
  }

  function renderSummary(A) {
    var h = '<div class="grid">' +
      kpi('حجم الحركة', money(A.amt) + deltaBadge(A.amt, A.pAmt), A.cur.length + ' عملية', '') +
      kpi('إجمالي العمولات', money(A.fee), 'متوسط ' + pct(A.feeRate) + deltaBadge(A.feeRate, A.pFeeRate), '') +
      kpi('صافي الربح', money(A.profit) + deltaBadge(A.profit, A.pProfit), 'بعد تكلفة ' + money(A.cost), A.profit >= 0 ? 'ok' : 'bad') +
      kpi('عمليات بعمولة منخفضة', ar(A.lowFee.length), 'أقل من ' + pct(A.cfg.lowFeePct), A.lowFee.length ? 'warn' : 'ok') +
      '</div>';

    h += '<div class="card"><b>🏦 أداء المزودين (صافي الربح بعد خصم العجز)</b>' +
      table(['المزود', 'عدد', 'الحركة', 'عمولة', 'تكلفة', 'عجز تسوية', 'صافي حقيقي', 'هامش%'], A.provRows.map(function (p) {
        return ['<b>' + esc2(p.prov) + '</b>', ar(p.n), money(p.amt), money(p.fee), money(p.cost),
          p.shortage < 0 ? '<span class="bad">' + money(p.shortage) + '</span>' : '0',
          '<b class="' + (p.netAfterShortage >= 0 ? 'ok' : 'bad') + '">' + money(p.netAfterShortage) + '</b>', pct(p.margin)];
      })) + '</div>';

    h += '<div class="card"><b>🧩 حسب نوع الخدمة</b>' +
      table(['الخدمة', 'عدد', 'الحركة', 'عمولة', 'صافي الربح', 'هامش%'], A.typeRows.map(function (t) {
        return ['<b>' + esc2(t.label) + '</b>', ar(t.n), money(t.amt), money(t.fee), '<b class="' + (t.profit >= 0 ? 'ok' : 'bad') + '">' + money(t.profit) + '</b>', pct(t.margin)];
      })) + '</div>';

    if (A.lowFee.length) {
      h += '<div class="card" style="border-right:4px solid #f59e0b"><b>⚠️ عمليات بعمولة منخفضة (&lt; ' + pct(A.cfg.lowFeePct) + ')</b>' +
        table(['التاريخ', 'المزود', 'العميل', 'المبلغ', 'العمولة', 'النسبة'], A.lowFee.map(function (x) {
          var rate = amtPT(x) > 0 ? (n(x.fee) / amtPT(x)) * 100 : 0;
          return [dt(x.date), esc2(x.prov || '—'), esc2(personName(x, A.em)), money(x.amt), money(x.fee), '<span class="bad">' + pct(rate) + '</span>'];
        })) + '</div>';
    }
    return h;
  }

  function renderCustomers(A) {
    var top10 = A.persons.slice().sort(function (a, b) { return b.profit - a.profit; }).slice(0, 12);
    var worst10 = A.persons.slice().sort(function (a, b) { return a.profit - b.profit; }).slice(0, 8);
    var h = '<div class="card"><b>🏆 أعلى العملاء ربحية (' + A.persons.length + ' عميل)</b>' +
      table(['العميل', 'عمليات', 'الحركة', 'صافي الربح', 'هامش%', 'ربح/1000', 'إجراء'], top10.map(function (p) {
        var wa = waHref(p.phone, 'أهلاً ' + p.name + ' 👋 شكراً لتعاملك الدائم مع ' + (S.shop || 'المحل') + '! متاح عروض جديدة على منتجات المحل.');
        return ['<b>' + esc2(p.name) + '</b>', ar(p.n), money(p.amt), '<b class="' + (p.profit >= 0 ? 'ok' : 'bad') + '">' + money(p.profit) + '</b>',
          pct(p.margin), money(p.per1k), p.phone ? '<a class="btn g sm" href="' + wa + '" target="_blank" rel="noopener" style="text-decoration:none;padding:3px 7px">📲</a>' : '—'];
      })) + '</div>';

    if (worst10.some(function (p) { return p.profit <= 0; })) {
      h += '<div class="card" style="border-right:4px solid #ef4444"><b>📉 أضعف العملاء ربحية (راجع التسعير)</b>' +
        table(['العميل', 'عمليات', 'الحركة', 'صافي', 'هامش%'], worst10.map(function (p) {
          return [esc2(p.name), ar(p.n), money(p.amt), '<span class="' + (p.profit < 0 ? 'bad' : 'warn') + '">' + money(p.profit) + '</span>', pct(p.margin)];
        })) + '</div>';
    }

    if (A.crossSell.length) {
      h += '<div class="card" style="border-right:4px solid #2563eb"><b>🛍️ فرصة تحويل عملاء الدفع لمشتري متجر (Cross-Sell)</b>' +
        '<div class="mut" style="font-size:11.5px;margin:4px 0 8px">عملاء يزورونك للدفع الإلكتروني بكثرة وغير مسجلين في قائمة مشتري المحل.</div>' +
        table(['العميل', 'عدد العمليات', 'الحركة', 'عرض واتساب'], A.crossSell.map(function (p) {
          var wa = waHref(p.phone, 'أهلاً ' + p.name + ' 👋 لأنك من عملائنا المميزين في ' + (S.shop || 'المحل') + '، ليك خصم ترحيبي على منتجات المحل في زيارتك الجاية 🎁');
          return ['<b>' + esc2(p.name) + '</b>', ar(p.n), money(p.amt), p.phone ? '<a class="btn g sm" href="' + wa + '" target="_blank" rel="noopener" style="text-decoration:none">📲 دعوة</a>' : '<span class="mut">بدون رقم</span>'];
        })) + '</div>';
    }
    return h;
  }

  function renderRisk(A) {
    var totalExp = sum(A.dueList, function (x) { return x.exposure; });
    var h = '<div class="grid">' +
      kpi('إجمالي التعرض (مستحق + معلق)', money(totalExp), A.dueList.length + ' عميل', totalExp > 0 ? 'warn' : 'ok') +
      kpi('عملاء بمخاطر مفتوحة', ar(A.dueList.length), 'مرتبون من الأعلى للأقل', '') +
      '</div>';

    h += '<div class="card" style="border-right:4px solid #ef4444"><b>⏳ المستحقات والمعلقات + تذكير واتساب فوري</b>' +
      table(['العميل', 'مستحق', 'معلّق', 'الإجمالي', 'إجراء'], A.dueList.map(function (p) {
        var msg = 'أهلاً ' + p.name + '،\nتذكير ودّي برصيد مستحق ' + money(p.exposure) + ' في حساب خدمات الدفع لدى ' + (S.shop || 'المحل') + '. شكراً لتعاونك.';
        var wa = waHref(p.phone, msg);
        return ['<b>' + esc2(p.name) + '</b>', money(p.net), money(p.pend), '<b class="warn">' + money(p.exposure) + '</b>',
          p.phone ? '<a class="btn sm" href="' + wa + '" target="_blank" rel="noopener" style="text-decoration:none;padding:4px 8px">📲 تذكير</a>' : '<span class="mut">لا يوجد رقم</span>'];
      })) + '</div>';
    return h;
  }

  function renderWallets(A) {
    var h = '<div class="card" style="border-right:4px solid #0f766e"><b>👛 رادار حدود المحافظ اليومية والشهرية</b>' +
      '<div class="mut" style="font-size:11.5px;margin:4px 0 8px">يحسب الوقت المتبقي المتوقع قبل امتلاء الحد اليومي حسب سرعة اليوم.</div>' +
      table(['المحفظة', 'الرصيد', 'استخدام اليوم', 'متوقع للامتلاء', 'استخدام الشهر'], A.walRows.map(function (w) {
        var eta = w.hrsLeft == null ? '—' : (w.hrsLeft < 2 ? '<b class="bad">~' + w.hrsLeft.toFixed(1) + ' ساعة ⚠️</b>' : '~' + w.hrsLeft.toFixed(1) + ' ساعة');
        var dTxt = w.dLim > 0 ? (money(w.usedD) + ' / ' + money(w.dLim) + ' (' + pct(w.pctD) + ')') : money(w.usedD);
        var mTxt = w.mLim > 0 ? (money(w.usedM) + ' / ' + money(w.mLim) + ' (' + pct(w.pctM) + ')') : money(w.usedM);
        return ['<b>' + esc2(w.prov) + '</b>', money(w.bal), dTxt, eta, mTxt];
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

  function build() {
    var A = analyze();
    var subTabs = [
      ['summary', '📊 ملخص ومزودين'],
      ['customers', '👥 ربحية العملاء'],
      ['risk', '⏳ المستحقات والمخاطر'],
      ['wallets', '👛 المحافظ والتسويات']
    ];
    var h = '<div class="card" style="background:linear-gradient(135deg,rgba(15,118,110,.10),rgba(37,99,235,.06));border:1px solid rgba(15,118,110,.16)">' +
      '<div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">' +
      '<div><b style="font-size:18px">📊 مركز CFO الدفع الإلكتروني</b><div class="mut" style="font-size:11.5px;margin-top:2px">صافي بعد العجز · فلاتر وبحث · رادار حدود المحافظ · تذكير واتساب.</div></div>' +
      '<span class="mut" style="font-size:11px">Magd ERP v2.3.0</span></div>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px;align-items:center">' +
      [7, 30, 90, 0].map(function (v) {
        return '<button class="btn ' + (RANGE === v ? '' : 'g') + ' sm" id="epR' + v + '">' + (v === 0 ? 'الكل' : 'آخر ' + v + ' يوم') + '</button>';
      }).join('') +
      '<select id="epProv" style="max-width:150px"><option value="">كل المزودين</option>' +
      A.allProvs.map(function (p) { return '<option value="' + esc2(p) + '" ' + (PROV_F === p ? 'selected' : '') + '>' + esc2(p) + '</option>'; }).join('') +
      '</select>' +
      '<select id="epType" style="max-width:130px"><option value="">كل الأنواع</option>' +
      ['wd', 'dep', 'trf', 'bill', 'topup', 'other'].map(function (t) { return '<option value="' + t + '" ' + (TYPE_F === t ? 'selected' : '') + '>' + esc2(typeLabel(t)) + '</option>'; }).join('') +
      '</select>' +
      '<input id="epQ" type="search" placeholder="🔍 عميل / موبايل" value="' + esc2(Q) + '" style="flex:1;min-width:140px">' +
      '<button class="btn g sm" id="epCsv">⬇️ CSV</button></div>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px;border-top:1px solid var(--bd);padding-top:8px">' +
      subTabs.map(function (t) { return '<button class="btn ' + (SUBTAB === t[0] ? '' : 'g') + ' sm" data-eptab="' + t[0] + '">' + t[1] + '</button>'; }).join('') +
      '</div></div>';

    if (SUBTAB === 'summary') h += renderSummary(A);
    else if (SUBTAB === 'customers') h += renderCustomers(A);
    else if (SUBTAB === 'risk') h += renderRisk(A);
    else h += renderWallets(A);
    return h;
  }

  function exportCsv() {
    var A = analyze();
    var rows = [['العميل', 'الموبايل', 'عدد العمليات', 'حجم الحركة', 'العمولة', 'التكلفة', 'صافي الربح', 'هامش%', 'ربح/1000', 'معلق', 'آجل', 'آخر عملية']];
    A.persons.slice().sort(function (a, b) { return b.profit - a.profit; }).forEach(function (p) {
      rows.push([p.name, p.phone, p.n, r2(p.amt), r2(p.fee), r2(p.cost), r2(p.profit), r2(p.margin), r2(p.per1k), r2(p.pending), r2(p.credit), dt(p.last)]);
    });
    if (window.MDX && window.MDX.downloadCsv) { window.MDX.downloadCsv(rows, 'magd-epay-cfo-' + RANGE + 'd.csv'); return; }
  }

  function bind() {
    [7, 30, 90, 0].forEach(function (v) { var b = g('epR' + v); if (b) b.onclick = function () { RANGE = v; try { render(); } catch (e) {} }; });
    document.querySelectorAll('[data-eptab]').forEach(function (b) {
      b.onclick = function () { SUBTAB = b.getAttribute('data-eptab'); try { render(); } catch (e) {} };
    });
    var pr = g('epProv'); if (pr) pr.onchange = function () { PROV_F = pr.value; try { render(); } catch (e) {} };
    var ty = g('epType'); if (ty) ty.onchange = function () { TYPE_F = ty.value; try { render(); } catch (e) {} };
    var qi = g('epQ'); if (qi) qi.onkeydown = function (e) { if (e.key === 'Enter') { Q = qi.value; try { render(); } catch (err) {} } };
    if (qi) qi.onchange = function () { Q = qi.value; try { render(); } catch (err) {} };
    var csv = g('epCsv'); if (csv) csv.onclick = exportCsv;
    var sv = g('epSaveCfg'); if (sv) sv.onclick = function () {
      var val = n((g('epLowFee') || {}).value);
      saveCfg({ lowFeePct: Math.max(0, Math.min(20, val)) });
      try { if (typeof toast === 'function') toast('تم حفظ العتبة ✅'); } catch (e) {}
      try { render(); } catch (e) {}
    };
  }

  try { if (!TL2.some(function (t) { return t && t[0] === 'epay'; })) TL2.push(['epay', '📊', 'CFO الدفع']); } catch (e) {}
  try {
    var _tb = toolBody;
    toolBody = function (k) { if (k === 'epay') { try { return build(); } catch (e) { return '<div class="card bad">خطأ: ' + esc2(e && e.message || e) + '</div>'; } } return _tb.apply(this, arguments); };
  } catch (e) {}
  try {
    var _tc = toolCtl;
    toolCtl = function (k) { if (k === 'epay') { try { bind(); } catch (e) {} return; } return _tc.apply(this, arguments); };
  } catch (e) {}
})();

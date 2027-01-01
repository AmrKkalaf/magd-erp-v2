/* ============================================================
   Magd ERP v2.3.0 — magd-analytics.js
   مركز التحليلات المتقدمة ومساحات القرار الأربعة:
   1) 📅 اليوم: ملخص أسبوعي واتساب + اسأل بياناتك بالعربي (محلي/Proxy) + روابط سريعة
   2) 💹 الربح والتسعير: سلة الشراء (Market Basket/Bundles) + عائد العروض والخصومات (Promo ROI) + سجل القرارات المغلق (قبل/بعد)
   3) 💰 الفلوس والديون: أعمار الديون (AR/AP) + سكور مخاطر الائتمان + DSO vs DPO + رقابة الكاشير ومنع الخسائر
   4) 📦 المخزون والموردين: رادار تضخم أسعار الشراء + تقييم الموردين + إعادة الطلب الذكية والموسمية
   قراءة فقط لبيانات الأعمال (تحفظ فقط إعدادات التحليل وسجل القرارات المحلي في S.mgdAnalyticsCfg / S.mgdDecisions).
   ============================================================ */
(function () {
  'use strict';

  var DAY = 86400000;
  var TAB = 'today'; // today | profit | money | stock
  var QA_LAST = null;

  function st() { return (typeof S !== 'undefined' && S) || {}; }
  function n(x) { var v = Number(x); return isFinite(v) ? v : 0; }
  function r2(x) { return Math.round(n(x) * 100) / 100; }
  function num(x) { try { return Math.round(n(x)).toLocaleString('en-US'); } catch (e) { return String(Math.round(n(x))); } }
  function num2(x) { try { return r2(x).toLocaleString('en-US', { maximumFractionDigits: 2 }); } catch (e) { return String(r2(x)); } }
  function money(x) { return num2(x) + ' ' + ((typeof window !== 'undefined' && window.__mdxCur) || 'ج'); }
  function pct(x) { return num2(x) + '%'; }
  function esc2(s) {
    try { if (typeof esc === 'function') return esc(s); } catch (e) {}
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function saveSafe() { try { if (typeof save === 'function') save(); } catch (e) {} }
  function renderSafe() { try { if (typeof render === 'function') render(); } catch (e) {} }
  function toastSafe(m) {
    try { if (typeof toast === 'function') { toast(m); return; } } catch (e) {}
    try { alert(m); } catch (e) {}
  }

  function getCfg() {
    var s = st();
    s.mgdAnalyticsCfg = s.mgdAnalyticsCfg || {};
    return Object.assign({ leadDays: 5, safetyDays: 4, minMarginAlert: 15, budget: 0 }, s.mgdAnalyticsCfg);
  }
  function setCfg(patch) {
    var s = st();
    s.mgdAnalyticsCfg = Object.assign(getCfg(), patch || {});
    saveSafe();
  }
  function getDecisions() {
    var s = st();
    if (!Array.isArray(s.mgdDecisions)) s.mgdDecisions = [];
    return s.mgdDecisions;
  }

  /* ============================================================
     1) Market Basket / Cross-Sell Affinity & Bundles
     ============================================================ */
  function calcMarketBasket(data, now) {
    data = data || st();
    now = now || Date.now();
    var sales = (data.sales || []).filter(function (s) { return s && n(s.qty) > 0; });
    var products = data.products || [];
    var pmap = {};
    products.forEach(function (p) { if (p && p.id) pmap[p.id] = p; });

    // Group lines into baskets: prefer s.iv, else same customer + 2-minute bucket
    var baskets = {};
    sales.forEach(function (s) {
      var k = s.iv
        ? ('iv:' + s.iv)
        : ('tb:' + (s.cid || 'walk') + ':' + Math.floor(n(s.date) / 120000));
      if (!baskets[k]) baskets[k] = [];
      baskets[k].push(s);
    });

    var prodCount = {};
    var pairMap = {};
    var totalBaskets = 0;
    var lastSaleByPid = {};

    Object.keys(baskets).forEach(function (bk) {
      var lines = baskets[bk];
      totalBaskets++;
      var uniq = {};
      lines.forEach(function (s) {
        var id = s.pid || s.name;
        if (!id) return;
        uniq[id] = s.name || (pmap[id] && pmap[id].name) || id;
        lastSaleByPid[id] = Math.max(lastSaleByPid[id] || 0, n(s.date));
      });
      var ids = Object.keys(uniq).sort();
      ids.forEach(function (id) { prodCount[id] = (prodCount[id] || 0) + 1; });
      for (var i = 0; i < ids.length; i++) {
        for (var j = i + 1; j < ids.length; j++) {
          var a = ids[i], b = ids[j];
          var pk = a + '||' + b;
          if (!pairMap[pk]) {
            pairMap[pk] = { aId: a, bId: b, aName: uniq[a], bName: uniq[b], count: 0, rev: 0 };
          }
          pairMap[pk].count++;
          var lineRev = lines.reduce(function (acc, l) {
            var lid = l.pid || l.name;
            return (lid === a || lid === b) ? acc + n(l.qty) * n(l.price) : acc;
          }, 0);
          pairMap[pk].rev += lineRev;
        }
      }
    });

    var pairs = Object.keys(pairMap).map(function (k) {
      var p = pairMap[k];
      var base = Math.min(prodCount[p.aId] || 1, prodCount[p.bId] || 1);
      p.confidence = base > 0 ? r2((p.count / base) * 100) : 0;
      p.support = totalBaskets > 0 ? r2((p.count / totalBaskets) * 100) : 0;
      p.rev = r2(p.rev);
      return p;
    }).sort(function (x, y) { return y.count - x.count || y.rev - x.rev; }).slice(0, 10);

    // Bundle suggestions: pair top fast-moving product with slow/dead stock
    var fast = Object.keys(prodCount).map(function (id) {
      return { id: id, name: (pmap[id] && pmap[id].name) || id, count: prodCount[id], price: n(pmap[id] && pmap[id].price) };
    }).sort(function (a, b) { return b.count - a.count; }).slice(0, 3);

    var dead = products.filter(function (p) {
      if (!p || p.unl || n(p.stock) <= 0) return false;
      var ls = lastSaleByPid[p.id] || 0;
      return !ls || (now - ls) > 60 * DAY;
    }).map(function (p) {
      return { id: p.id, name: p.name || p.id, stock: n(p.stock), val: r2(n(p.stock) * n(p.cost)), price: n(p.price), cost: n(p.cost) };
    }).sort(function (a, b) { return b.val - a.val; }).slice(0, 5);

    var bundles = [];
    for (var m = 0; m < Math.min(fast.length, dead.length, 3); m++) {
      var f = fast[m], d = dead[m];
      var regular = f.price + d.price;
      var suggested = regular > 0 ? r2(regular * 0.90) : 0;
      bundles.push({
        fast: f.name,
        dead: d.name,
        deadVal: d.val,
        regular: r2(regular),
        suggested: suggested,
        discountPct: 10
      });
    }

    return { totalBaskets: totalBaskets, pairs: pairs, bundles: bundles, deadCount: dead.length };
  }

  /* ============================================================
     2) Promo & Coupon ROI Analysis
     ============================================================ */
  function calcPromoRoi(data) {
    data = data || st();
    var sales = (data.sales || []).filter(function (s) { return s && n(s.qty) > 0; });
    var promo = [], full = [];
    sales.forEach(function (s) {
      var disc = n(s.disc) + n(s.discount);
      if (disc > 0 || s.coupon || s.promo) promo.push(s); else full.push(s);
    });
    function agg(arr) {
      var rev = 0, cost = 0, qty = 0, disc = 0;
      arr.forEach(function (s) {
        var q = n(s.qty), pr = n(s.price), co = n(s.cost), d = n(s.disc) + n(s.discount);
        rev += q * pr - d;
        cost += q * co;
        qty += q;
        disc += d;
      });
      var profit = rev - cost;
      return {
        count: arr.length,
        qty: r2(qty),
        rev: r2(rev),
        disc: r2(disc),
        profit: r2(profit),
        margin: rev > 0 ? r2((profit / rev) * 100) : 0,
        avgQty: arr.length ? r2(qty / arr.length) : 0,
        avgProfit: arr.length ? r2(profit / arr.length) : 0
      };
    }
    var P = agg(promo), F = agg(full);
    var verdict = 'لا توجد مبيعات بخصم أو كوبون بعد';
    var tone = 'mut';
    if (P.count > 0 && F.count > 0) {
      if (P.avgProfit >= F.avgProfit && P.avgQty >= F.avgQty) {
        verdict = 'العروض ناجحة — رفعت الكمية وحافظت على الربح لكل عملية ✅';
        tone = 'ok';
      } else if (P.avgQty > F.avgQty && P.avgProfit < F.avgProfit) {
        verdict = 'تحذير: الخصم زوّد الكمية لكن أكل من ربح العملية الواحدة ⚠️';
        tone = 'warn';
      } else {
        verdict = 'العروض تستهلك الهامش دون زيادة كافية في المبيعات — راجع نسبة الخصم 🚫';
        tone = 'bad';
      }
    } else if (P.count > 0) {
      verdict = 'كل المبيعات المسجلة تحتوي خصماً (هامش ' + pct(P.margin) + ')';
      tone = 'warn';
    }
    return { promo: P, full: F, verdict: verdict, tone: tone };
  }

  /* ============================================================
     3) Cashier & Loss Prevention Audit
     ============================================================ */
  function calcLossAudit(data) {
    data = data || st();
    var sales = data.sales || [];
    var byUser = {};
    var belowCost = [];
    var highDisc = [];
    var returnsTotal = 0, discTotal = 0;

    function bucket(u) {
      u = String(u || 'غير محدد').trim() || 'غير محدد';
      if (!byUser[u]) byUser[u] = { user: u, salesN: 0, rev: 0, returnsN: 0, returnsAmt: 0, discAmt: 0, belowCostN: 0, editsN: 0 };
      return byUser[u];
    }

    sales.forEach(function (s) {
      if (!s) return;
      var u = bucket(s.u || s.by || s.user || (s.br ? 'فرع:' + s.br : 'المالك/الافتراضي'));
      var q = n(s.qty), pr = n(s.price), co = n(s.cost), d = n(s.disc) + n(s.discount);
      if (s.r || q < 0) {
        var ra = Math.abs(q * pr);
        u.returnsN++;
        u.returnsAmt += ra;
        returnsTotal += ra;
      } else {
        u.salesN++;
        u.rev += q * pr;
        if (d > 0) {
          u.discAmt += d;
          discTotal += d;
          if (q * pr > 0 && (d / (q * pr)) >= 0.15) highDisc.push({ name: s.name || s.pid || 'صنف', pct: r2((d / (q * pr)) * 100), amt: r2(d), user: u.user, date: s.date });
        }
        if (co > 0 && pr > 0 && (pr - (q ? d / q : 0)) < co) {
          u.belowCostN++;
          belowCost.push({ name: s.name || s.pid || 'صنف', price: pr, cost: co, disc: d, user: u.user, date: s.date });
        }
      }
    });

    (data.log || []).forEach(function (l) {
      if (!l) return;
      var txt = String(l.x || l.a || '');
      if (/حذف|تعديل|مرتجع|عجز/.test(txt)) {
        bucket(l.u || 'المالك/الافتراضي').editsN++;
      }
    });

    var rows = Object.keys(byUser).map(function (k) {
      var u = byUser[k];
      u.returnRate = u.salesN > 0 ? r2((u.returnsN / u.salesN) * 100) : (u.returnsN ? 100 : 0);
      u.discRate = u.rev > 0 ? r2((u.discAmt / u.rev) * 100) : 0;
      u.rev = r2(u.rev); u.returnsAmt = r2(u.returnsAmt); u.discAmt = r2(u.discAmt);
      return u;
    }).sort(function (a, b) { return (b.belowCostN * 5 + b.returnsN * 2 + b.discRate) - (a.belowCostN * 5 + a.returnsN * 2 + a.discRate); });

    var avgRetRate = rows.length ? rows.reduce(function (a, r) { return a + r.returnRate; }, 0) / rows.length : 0;
    var flags = [];
    rows.forEach(function (r) {
      if (r.belowCostN > 0) flags.push(r.user + ': ' + r.belowCostN + ' عملية بيع تحت التكلفة');
      if (rows.length > 1 && r.returnRate > Math.max(10, avgRetRate * 2)) flags.push(r.user + ': معدل مرتجعات مرتفع (' + pct(r.returnRate) + ')');
      if (r.discRate > 12) flags.push(r.user + ': خصومات مرتفعة (' + pct(r.discRate) + ' من مبيعاته)');
    });

    return {
      rows: rows,
      belowCost: belowCost.slice(0, 10),
      highDisc: highDisc.slice(0, 10),
      returnsTotal: r2(returnsTotal),
      discTotal: r2(discTotal),
      flags: flags
    };
  }

  /* ============================================================
     4) AR/AP Aging (0-7 / 8-30 / 31-60 / +60) + Credit Risk + DSO/DPO
     ============================================================ */
  function bucketOfAge(days) {
    if (days <= 7) return 'd0_7';
    if (days <= 30) return 'd8_30';
    if (days <= 60) return 'd31_60';
    return 'd60p';
  }

  function calcArApAging(data, now) {
    data = data || st();
    now = now || Date.now();
    var arBuckets = { d0_7: 0, d8_30: 0, d31_60: 0, d60p: 0 };
    var epBuckets = { d0_7: 0, d8_30: 0, d31_60: 0, d60p: 0 };
    var apBuckets = { d0_7: 0, d8_30: 0, d31_60: 0, d60p: 0 };

    // Merchandise customers credit balances & oldest unpaid date
    var cPaid = {}, cRev = {}, cPayN = {}, cDebtRows = {};
    (data.pay || []).forEach(function (p) {
      if (!p || !p.cid) return;
      cPaid[p.cid] = (cPaid[p.cid] || 0) + n(p.amt);
      cPayN[p.cid] = (cPayN[p.cid] || 0) + 1;
    });
    (data.sales || []).forEach(function (s) {
      if (!s || !s.cid) return;
      if (n(s.qty) > 0) cRev[s.cid] = (cRev[s.cid] || 0) + n(s.qty) * n(s.price);
    });
    (data.dbt || []).forEach(function (d) {
      if (!d || !d.cid || n(d.amt) <= 0) return;
      if (!cDebtRows[d.cid]) cDebtRows[d.cid] = [];
      cDebtRows[d.cid].push({ amt: n(d.amt), date: n(d.date) || now });
    });
    // Include credit sales (positive invoices & returns) so AR matches debt(cid) 100%
    (data.sales || []).forEach(function (s) {
      if (!s || !s.cid || !s.credit) return;
      var val = n(s.qty) * n(s.price);
      if (val > 0) {
        if (!cDebtRows[s.cid]) cDebtRows[s.cid] = [];
        cDebtRows[s.cid].push({ amt: val, date: n(s.date) || now });
      } else if (val < 0) {
        cPaid[s.cid] = (cPaid[s.cid] || 0) + Math.abs(val);
      }
    });

    var custScores = [];
    var arTotal = 0, weightedArDays = 0;

    (data.customers || []).forEach(function (c) {
      if (!c || !c.id) return;
      var rawDebt = 0;
      var dRows = (cDebtRows[c.id] || []).slice().sort(function (a, b) { return a.date - b.date; });
      if (dRows.length) {
        rawDebt = dRows.reduce(function (a, x) { return a + x.amt; }, 0);
      } else {
        rawDebt = Math.max(0, n(c.bal));
      }
      var paid = cPaid[c.id] || 0;
      // FIFO apply payments to oldest debt entries
      var remPay = paid;
      var openBal = 0;
      var maxAge = 0;
      if (dRows.length) {
        dRows.forEach(function (row) {
          var take = Math.min(row.amt, remPay);
          remPay -= take;
          var left = row.amt - take;
          if (left > 0.01) {
            var age = Math.max(0, Math.floor((now - row.date) / DAY));
            arBuckets[bucketOfAge(age)] += left;
            openBal += left;
            weightedArDays += left * age;
            if (age > maxAge) maxAge = age;
          }
        });
      } else if (rawDebt > 0.01) {
        var age0 = Math.max(0, Math.floor((now - (n(c.date) || now)) / DAY));
        arBuckets[bucketOfAge(age0)] += rawDebt;
        openBal = rawDebt;
        weightedArDays += rawDebt * age0;
        maxAge = age0;
      }
      arTotal += openBal;

      // Credit Risk Score (100 = lowest risk, 0 = highest risk)
      var rev = cRev[c.id] || 0;
      var payCount = cPayN[c.id] || 0;
      var score = 100;
      if (openBal > 0) {
        if (maxAge > 60) score -= 45;
        else if (maxAge > 30) score -= 28;
        else if (maxAge > 7) score -= 12;
        if (rev > 0 && openBal / rev > 0.6) score -= 25;
        else if (rev === 0 && openBal > 0) score -= 20;
        if (payCount === 0 && maxAge > 14) score -= 15;
      }
      score = Math.max(5, Math.min(100, Math.round(score)));
      var tier = score >= 75 ? 'آمن' : (score >= 45 ? 'متوسط' : 'مخاطرة عالية');
      var suggestedLimit = Math.round((rev > 0 ? rev * (score >= 75 ? 0.5 : (score >= 45 ? 0.25 : 0.1)) : (score >= 75 ? 500 : 0)) / 50) * 50;

      if (openBal > 0 || rev > 0) {
        custScores.push({
          id: c.id, name: c.name || 'عميل', openBal: r2(openBal), maxAge: maxAge,
          rev: r2(rev), payCount: payCount, score: score, tier: tier, suggestedLimit: suggestedLimit
        });
      }
    });
    custScores.sort(function (a, b) { return a.score - b.score || b.openBal - a.openBal; });

    // E-pay debtors aging — matches epInfo(pid) 100% (epd + pt credit/transfer/pendCashOut + epm + epp)
    var epPaid = {}, epOut = {}, epPend = 0, epByP = {}, epPids = {};
    (data.ep || []).forEach(function (p) { if (p && p.id) epPids[p.id] = 1; });
    (data.epp || []).forEach(function (p) { if (p && p.pid) { epPids[p.pid] = 1; epPaid[p.pid] = (epPaid[p.pid] || 0) + n(p.amt); } });
    (data.epm || []).forEach(function (m) {
      if (!m || !m.pid) return;
      epPids[m.pid] = 1;
      if (m.type === 'in' && m.pending) { epPend += n(m.amt); return; }
      if (m.type === 'in' && !m.pending) epPaid[m.pid] = (epPaid[m.pid] || 0) + n(m.amt);
      else if (m.type === 'out') { epOut[m.pid] = (epOut[m.pid] || 0) + n(m.amt); if (!epByP[m.pid]) epByP[m.pid] = []; epByP[m.pid].push({ amt: n(m.amt), date: n(m.date) || now }); }
    });
    (data.epd || []).forEach(function (d) {
      if (!d || !d.pid || n(d.amt) <= 0) return;
      epPids[d.pid] = 1;
      if (d.dir === 'out') { epPaid[d.pid] = (epPaid[d.pid] || 0) + n(d.amt); }
      else { if (!epByP[d.pid]) epByP[d.pid] = []; epByP[d.pid].push({ amt: n(d.amt), date: n(d.date) || now }); }
    });
    (data.pt || []).forEach(function (t) {
      if (!t || !t.pid) return;
      epPids[t.pid] = 1;
      if (t.transfer && !t.credit) {
        // Option 3: customer transferred to our wallet, hasn't taken cash yet -> we owe them -(amt - fee)
        epPaid[t.pid] = (epPaid[t.pid] || 0) + Math.max(0, Math.round((n(t.amt) - n(t.fee)) * 100) / 100);
      } else if (t.pend && t.pendCashOut && !t.credit) {
        // Option 4: we paid cash from drawer, customer hasn't transferred yet -> they owe us (+amt)
        if (!epByP[t.pid]) epByP[t.pid] = [];
        epByP[t.pid].push({ amt: n(t.amt), date: n(t.date) || now });
      } else if (t.credit) {
        // Option 2: credit e-pay -> they owe us (+amt+fee)
        if (!epByP[t.pid]) epByP[t.pid] = [];
        epByP[t.pid].push({ amt: n(t.amt) + n(t.fee), date: n(t.date) || now });
      } else if (t.pend && !t.pendCashOut) {
        epPend += (t.type === 'wd' ? n(t.amt) : n(t.amt) + n(t.fee));
      }
    });
    var epTotal = 0, epPayable = 0;
    Object.keys(epPids).forEach(function (pid) {
      var rows = (epByP[pid] || []).slice().sort(function (a, b) { return a.date - b.date; });
      var rp = epPaid[pid] || 0;
      var owed = 0;
      rows.forEach(function (row) {
        var tk = Math.min(row.amt, rp); rp -= tk;
        var left = row.amt - tk;
        if (left > 0.01) {
          var age = Math.max(0, Math.floor((now - row.date) / DAY));
          epBuckets[bucketOfAge(age)] += left;
          owed += left;
        }
      });
      if (owed > 0.01) epTotal += owed;
      else if (rp > 0.01) epPayable += rp;
    });

    // Suppliers payable aging (AP)
    var apTotal = 0, weightedApDays = 0;
    var spRows = {};
    (data.sl || []).forEach(function (l) {
      if (!l || !l.sid) return;
      if (!spRows[l.sid]) spRows[l.sid] = { plus: [], minus: 0 };
      if (n(l.amt) > 0) spRows[l.sid].plus.push({ amt: n(l.amt), date: n(l.date) || now });
      else spRows[l.sid].minus += Math.abs(n(l.amt));
    });
    Object.keys(spRows).forEach(function (sid) {
      var rows = spRows[sid].plus.sort(function (a, b) { return a.date - b.date; });
      var rp = spRows[sid].minus;
      rows.forEach(function (row) {
        var tk = Math.min(row.amt, rp); rp -= tk;
        var left = row.amt - tk;
        if (left > 0.01) {
          var age = Math.max(0, Math.floor((now - row.date) / DAY));
          apBuckets[bucketOfAge(age)] += left;
          apTotal += left;
          weightedApDays += left * age;
        }
      });
    });

    // DSO vs DPO (30-day revenue / purchases basis with fallback to aging weighted avg)
    var rev30 = (data.sales || []).filter(function (s) { return s && n(s.qty) > 0 && n(s.date) >= now - 30 * DAY; })
      .reduce(function (a, s) { return a + n(s.qty) * n(s.price); }, 0);
    var pur30 = (data.sl || []).filter(function (l) { return l && n(l.amt) > 0 && n(l.date) >= now - 30 * DAY; })
      .reduce(function (a, l) { return a + n(l.amt); }, 0);
    var dso = rev30 > 0 ? r2(((arTotal + epTotal) / rev30) * 30) : (arTotal > 0 ? r2(weightedArDays / arTotal) : 0);
    var dpo = pur30 > 0 ? r2((apTotal / pur30) * 30) : (apTotal > 0 ? r2(weightedApDays / apTotal) : 0);
    var gap = r2(dso - dpo);

    return {
      ar: arBuckets, arTotal: r2(arTotal),
      ep: epBuckets, epTotal: r2(epTotal), epPayable: r2(epPayable), epPending: r2(epPend),
      ap: apBuckets, apTotal: r2(apTotal),
      custScores: custScores,
      dso: dso, dpo: dpo, cashGap: gap
    };
  }

  /* ============================================================
     5) Supplier Scorecard & Purchase Price Inflation Tracker
     ============================================================ */
  function calcSuppliersAndInflation(data, now) {
    data = data || st();
    now = now || Date.now();
    var sp = data.sp || [];
    var spMap = {};
    sp.forEach(function (x) { if (x && x.id) spMap[x.id] = x; });
    var products = data.products || [];
    var pMap = {};
    products.forEach(function (p) { if (p && p.id) pMap[p.id] = p; });

    // Sales last 60d by pid
    var soldByPid = {}, revByPid = {}, profByPid = {};
    (data.sales || []).forEach(function (s) {
      if (!s || n(s.qty) <= 0 || n(s.date) < now - 60 * DAY) return;
      var pid = s.pid; if (!pid) return;
      soldByPid[pid] = (soldByPid[pid] || 0) + n(s.qty);
      revByPid[pid] = (revByPid[pid] || 0) + n(s.qty) * n(s.price);
      profByPid[pid] = (profByPid[pid] || 0) + n(s.qty) * (n(s.price) - n(s.cost));
    });

    // Track unit purchase cost per product from S.pinv
    var historyByPid = {};
    var suppAgg = {};
    function ensureSupp(sid) {
      if (!suppAgg[sid]) suppAgg[sid] = { id: sid, name: (spMap[sid] && spMap[sid].name) || sid, invoices: 0, spent: 0, paid: 0, bal: 0, pids: {}, rev60: 0, profit60: 0, stockVal: 0 };
      return suppAgg[sid];
    }
    sp.forEach(function (s) { if (s && s.id) ensureSupp(s.id); });
    (data.sl || []).forEach(function (l) {
      if (!l || !l.sid) return;
      var o = ensureSupp(l.sid);
      if (n(l.amt) > 0) o.spent += n(l.amt);
      else o.paid += Math.abs(n(l.amt));
      o.bal += n(l.amt);
    });

    var pinvs = (data.pinv || []).slice().sort(function (a, b) { return n(a.date) - n(b.date); });
    pinvs.forEach(function (inv) {
      if (!inv) return;
      var sid = inv.sid || inv.supplierId || 'unknown';
      var o = ensureSupp(sid);
      o.invoices++;
      var items = inv.items || inv.lines || [];
      items.forEach(function (it) {
        if (!it) return;
        var pid = it.pid || it.id || it.name;
        var cost = n(it.cost != null ? it.cost : it.price);
        if (!pid || cost <= 0) return;
        o.pids[pid] = 1;
        if (!historyByPid[pid]) historyByPid[pid] = [];
        historyByPid[pid].push({ date: n(inv.date) || now, cost: cost, sid: sid, name: it.name || (pMap[pid] && pMap[pid].name) || pid });
      });
    });

    var inflation = [];
    Object.keys(historyByPid).forEach(function (pid) {
      var h = historyByPid[pid];
      if (h.length < 2) return;
      var prev = h[h.length - 2], cur = h[h.length - 1];
      if (prev.cost <= 0 || cur.cost <= prev.cost) return;
      var chgPct = r2(((cur.cost - prev.cost) / prev.cost) * 100);
      var sellPrice = n(pMap[pid] && pMap[pid].price);
      var curMargin = sellPrice > 0 ? r2(((sellPrice - cur.cost) / sellPrice) * 100) : 0;
      var oldMargin = sellPrice > 0 ? r2(((sellPrice - prev.cost) / sellPrice) * 100) : 0;
      var targetMargin = Math.max(0.25, oldMargin > 0 ? oldMargin / 100 : 0.30);
      var suggestedPrice = targetMargin < 0.9 ? Math.ceil((cur.cost / (1 - targetMargin)) / 5) * 5 : sellPrice;
      inflation.push({
        pid: pid, name: cur.name, prevCost: r2(prev.cost), curCost: r2(cur.cost),
        chgPct: chgPct, sellPrice: r2(sellPrice), oldMargin: oldMargin, curMargin: curMargin,
        suggestedPrice: suggestedPrice, supplier: (spMap[cur.sid] && spMap[cur.sid].name) || cur.sid
      });
    });
    inflation.sort(function (a, b) { return b.chgPct - a.chgPct; });

    var suppliers = Object.keys(suppAgg).map(function (sid) {
      var o = suppAgg[sid];
      var pidKeys = Object.keys(o.pids);
      pidKeys.forEach(function (pid) {
        o.rev60 += revByPid[pid] || 0;
        o.profit60 += profByPid[pid] || 0;
        if (pMap[pid] && !pMap[pid].unl) o.stockVal += n(pMap[pid].stock) * n(pMap[pid].cost);
      });
      o.spent = r2(o.spent); o.paid = r2(o.paid); o.bal = r2(o.bal);
      o.rev60 = r2(o.rev60); o.profit60 = r2(o.profit60); o.stockVal = r2(o.stockVal);
      o.prodCount = pidKeys.length;
      o.margin = o.rev60 > 0 ? r2((o.profit60 / o.rev60) * 100) : 0;
      return o;
    }).sort(function (a, b) { return b.profit60 - a.profit60 || b.spent - a.spent; });

    return { suppliers: suppliers, inflation: inflation };
  }

  /* ============================================================
     6) Smart Reorder & Seasonality (EOQ-lite)
     ============================================================ */
  function calcSmartReorder(data, cfg, now) {
    data = data || st();
    cfg = cfg || getCfg();
    now = now || Date.now();
    var lead = Math.max(1, n(cfg.leadDays || 5));
    var safety = Math.max(0, n(cfg.safetyDays || 4));
    var sales30 = (data.sales || []).filter(function (s) { return s && n(s.qty) > 0 && n(s.date) >= now - 30 * DAY; });

    // Seasonality by day of week (0=Sun..6=Sat) & start of month (days 1-7 vs rest)
    var dowNames = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
    var dowRev = [0, 0, 0, 0, 0, 0, 0], dowCnt = [0, 0, 0, 0, 0, 0, 0];
    var startMRev = 0, restMRev = 0;
    sales30.forEach(function (s) {
      var d = new Date(n(s.date));
      var w = d.getDay();
      var rev = n(s.qty) * n(s.price);
      dowRev[w] += rev; dowCnt[w]++;
      if (d.getDate() <= 7) startMRev += rev; else restMRev += rev;
    });
    var avgDow = dowRev.reduce(function (a, b) { return a + b; }, 0) / 7;
    var bestDowIdx = 0;
    for (var i = 1; i < 7; i++) if (dowRev[i] > dowRev[bestDowIdx]) bestDowIdx = i;
    var tomorrowDow = (new Date(now + DAY)).getDay();
    var seasonalityMult = avgDow > 0 ? Math.max(0.8, Math.min(1.4, dowRev[tomorrowDow] / avgDow)) : 1;

    var qtyByPid = {};
    sales30.forEach(function (s) {
      if (!s.pid) return;
      qtyByPid[s.pid] = (qtyByPid[s.pid] || 0) + n(s.qty);
    });

    var rows = [];
    var totalBudget = 0;
    (data.products || []).forEach(function (p) {
      if (!p || p.unl) return;
      var q30 = qtyByPid[p.id] || 0;
      var daily = q30 / 30;
      var stock = Math.max(0, n(p.stock));
      var cover = daily > 0 ? r2(stock / daily) : (stock > 0 ? 999 : 0);
      var targetDays = lead + safety + 14; // cover lead + safety + 2 weeks cycle
      var needRaw = daily * targetDays * seasonalityMult - stock;
      var orderQty = Math.max(0, Math.ceil(needRaw));
      if (orderQty === 0 && stock <= n(p.min == null ? 3 : p.min)) {
        orderQty = Math.max(1, n(p.min == null ? 3 : p.min) * 2 - stock);
      }
      if (orderQty > 0 && (daily > 0 || stock <= n(p.min == null ? 3 : p.min))) {
        var estCost = r2(orderQty * n(p.cost));
        totalBudget += estCost;
        rows.push({
          id: p.id, name: p.name || p.id, stock: stock, daily: r2(daily), cover: cover,
          orderQty: orderQty, unitCost: r2(n(p.cost)), estCost: estCost,
          urgency: cover <= lead ? 'عاجل' : (cover <= lead + safety ? 'قريباً' : 'مخطط')
        });
      }
    });
    rows.sort(function (a, b) { return a.cover - b.cover || b.estCost - a.estCost; });

    return {
      rows: rows,
      totalBudget: r2(totalBudget),
      bestDay: avgDow > 0 ? dowNames[bestDowIdx] : '—',
      seasonalityMult: r2(seasonalityMult),
      startMonthShare: (startMRev + restMRev) > 0 ? r2((startMRev / (startMRev + restMRev)) * 100) : 0,
      leadDays: lead,
      safetyDays: safety
    };
  }

  /* ============================================================
     7) Closed-Loop Decision Tracker (Before / After +14/+30d)
     ============================================================ */
  function snapshotFor(targetType, targetId, data, now) {
    data = data || st();
    now = now || Date.now();
    var a14 = now - 14 * DAY;
    var sales = (data.sales || []).filter(function (s) { return s && n(s.qty) > 0 && n(s.date) >= a14; });
    if (targetType === 'product' && targetId) {
      var ps = sales.filter(function (s) { return s.pid === targetId; });
      var prod = (data.products || []).find(function (p) { return p && p.id === targetId; });
      return {
        rev14: r2(ps.reduce(function (a, s) { return a + n(s.qty) * n(s.price); }, 0)),
        qty14: r2(ps.reduce(function (a, s) { return a + n(s.qty); }, 0)),
        profit14: r2(ps.reduce(function (a, s) { return a + n(s.qty) * (n(s.price) - n(s.cost)); }, 0)),
        stock: prod ? n(prod.stock) : 0
      };
    }
    return {
      rev14: r2(sales.reduce(function (a, s) { return a + n(s.qty) * n(s.price); }, 0)),
      qty14: r2(sales.reduce(function (a, s) { return a + n(s.qty); }, 0)),
      profit14: r2(sales.reduce(function (a, s) { return a + n(s.qty) * (n(s.price) - n(s.cost)); }, 0)),
      stock: 0
    };
  }

  function addDecision(text, targetType, targetId) {
    text = String(text || '').trim();
    if (!text) return false;
    var label = 'المحل كله';
    if (targetType === 'product' && targetId) {
      var pr = (st().products || []).find(function (p) { return p && p.id === targetId; });
      label = pr ? ('صنف: ' + pr.name) : targetId;
    }
    getDecisions().unshift({
      id: 'dec_' + Date.now().toString(36),
      text: text,
      targetType: targetType || 'general',
      targetId: targetId || '',
      targetLabel: label,
      at: Date.now(),
      baseline: snapshotFor(targetType, targetId)
    });
    saveSafe();
    return true;
  }

  /* ============================================================
     8) Weekly Executive WhatsApp Brief & Arabic Natural-Language Q&A
     ============================================================ */
  function buildWeeklyBrief(data, now) {
    data = data || st();
    now = now || Date.now();
    var a7 = now - 7 * DAY;
    var s7 = (data.sales || []).filter(function (s) { return s && n(s.qty) > 0 && n(s.date) >= a7; });
    var rev7 = s7.reduce(function (a, s) { return a + n(s.qty) * n(s.price); }, 0);
    var gp7 = s7.reduce(function (a, s) { return a + n(s.qty) * (n(s.price) - n(s.cost)); }, 0);
    var ep7 = (data.pt || []).filter(function (x) { return x && n(x.date) >= a7; })
      .reduce(function (a, x) { return a + n(x.fee) - n(x.cost); }, 0);
    var ex7 = (data.expenses || []).filter(function (x) { return x && n(x.date) >= a7; })
      .reduce(function (a, x) { return a + n(x.amt); }, 0);
    var net7 = gp7 + ep7 - ex7;
    var aging = calcArApAging(data, now);
    var inf = calcSuppliersAndInflation(data, now);
    var reo = calcSmartReorder(data, getCfg(), now);
    var urgent = reo.rows.filter(function (x) { return x.urgency === 'عاجل'; });

    var riskText = aging.ar.d31_60 + aging.ar.d60p > 0
      ? ('ديون متأخرة > 30 يوم: ' + money(aging.ar.d31_60 + aging.ar.d60p))
      : (inf.inflation.length ? ('زيادة سعر شراء: ' + inf.inflation[0].name + ' (+' + pct(inf.inflation[0].chgPct) + ')') : 'لا توجد مخاطر عاجلة ✅');
    var oppText = urgent.length
      ? ('إعادة طلب عاجل لـ ' + urgent.length + ' صنف (ميزانية ~' + money(reo.totalBudget) + ')')
      : ('أفضل يوم بيع: ' + reo.bestDay);

    var lines = [
      '📊 ملخص الأسبوع — ' + (data.shop || 'Magd ERP'),
      '💰 المبيعات (7 أيام): ' + money(rev7) + ' | صافي الربح: ' + money(net7),
      '💳 مستحقات لنا: ' + money(aging.arTotal + aging.epTotal) + ' | للموردين: ' + money(aging.apTotal),
      '⚠️ أهم نقطة تحتاج انتباه: ' + riskText,
      '🚀 أهم فرصة/أكشن: ' + oppText
    ];
    return lines.join('\n');
  }

  function answerArabicQuestion(q, data, now) {
    data = data || st();
    now = now || Date.now();
    var t = String(q || '').toLowerCase().trim();
    if (!t) return 'اكتب سؤالك مثلاً: "مين أكتر صنف بيكسب؟" أو "أشتري بضاعة بكام؟" أو "الديون المتأخرة كام؟"';

    var a30 = now - 30 * DAY;
    var s30 = (data.sales || []).filter(function (s) { return s && n(s.qty) > 0 && n(s.date) >= a30; });

    if (/خسر|خسارة|تحت التكلف|هامش قليل|اضعف|أضعف/.test(t)) {
      var loss = calcLossAudit(data);
      if (loss.belowCost.length) {
        return '⚠️ في ' + loss.belowCost.length + ' عملية بيع تحت التكلفة، أولها: ' +
          loss.belowCost.slice(0, 3).map(function (b) { return b.name + ' (بيع ' + money(b.price) + ' مقابل تكلفة ' + money(b.cost) + ')'; }).join(' · ');
      }
      var byP = {};
      s30.forEach(function (s) { byP[s.name] = (byP[s.name] || 0) + n(s.qty) * (n(s.price) - n(s.cost)); });
      var low = Object.keys(byP).map(function (k) { return [k, byP[k]]; }).sort(function (a, b) { return a[1] - b[1]; })[0];
      return low ? ('أقل صنف ربحية آخر 30 يوم: «' + low[0] + '» بصافي ' + money(low[1]) + ' (مفيش بيع تحت التكلفة ✅).') : 'لا توجد مبيعات كافية آخر 30 يوم.';
    }
    if (/بيكسب|اكثر|أكثر|اعلى|أعلى|مربح|بطل/.test(t)) {
      var byP2 = {};
      s30.forEach(function (s) { byP2[s.name] = (byP2[s.name] || 0) + n(s.qty) * (n(s.price) - n(s.cost)); });
      var top = Object.keys(byP2).map(function (k) { return [k, byP2[k]]; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 3);
      return top.length ? ('🏆 أعلى الأصناف ربحاً آخر 30 يوم: ' + top.map(function (x) { return '«' + x[0] + '» (' + money(x[1]) + ')'; }).join(' · ')) : 'لا توجد مبيعات آخر 30 يوم.';
    }
    if (/شراء|اشتري|أشتري|نواقص|طلب|ميزاني/.test(t)) {
      var reo = calcSmartReorder(data, getCfg(), now);
      var urg = reo.rows.filter(function (x) { return x.urgency === 'عاجل'; });
      return '🛒 الميزانية المقترحة لإعادة الطلب: ' + money(reo.totalBudget) + ' لـ ' + reo.rows.length + ' صنف (' + urg.length + ' عاجل). الأولوية: ' +
        reo.rows.slice(0, 3).map(function (x) { return x.name + ' (اطلب ' + x.orderQty + ')'; }).join(' · ');
    }
    if (/دين|ديون|متأخر|متاخر|عملاء|تحصيل/.test(t)) {
      var ag = calcArApAging(data, now);
      return '💰 مستحقات عملاء البضاعة: ' + money(ag.arTotal) + ' (متأخر +30 يوم: ' + money(ag.ar.d31_60 + ag.ar.d60p) + ') · مدينو الدفع الإلكتروني: ' + money(ag.epTotal) + ' · مستحق للموردين: ' + money(ag.apTotal) + ' · فجوة التحصيل (DSO−DPO): ' + ag.cashGap + ' يوم.';
    }
    if (/مورد|تضخم|زيادة|غلي|سعر/.test(t)) {
      var inf = calcSuppliersAndInflation(data, now);
      return inf.inflation.length
        ? ('📈 في ' + inf.inflation.length + ' صنف زاد سعر شرائه: ' + inf.inflation.slice(0, 3).map(function (x) { return x.name + ' (+' + pct(x.chgPct) + ' → اقترح بيع ' + money(x.suggestedPrice) + ')'; }).join(' · '))
        : 'مفيش زيادات مسجلة بين فواتير الشراء حالياً ✅';
    }
    if (/باقة|باقات|سلة|مع بعض|عرض/.test(t)) {
      var mb = calcMarketBasket(data, now);
      return mb.bundles.length
        ? ('🎁 باقات مقترحة لتسييل الراكد: ' + mb.bundles.map(function (b) { return b.fast + ' + ' + b.dead + ' بسعر ' + money(b.suggested); }).join(' · '))
        : (mb.pairs.length ? ('أقوى ثنائي في نفس الفاتورة: ' + mb.pairs[0].aName + ' + ' + mb.pairs[0].bName + ' (' + mb.pairs[0].count + ' مرة)') : 'محتاج مبيعات أكتر بفواتير متعددة الأصناف لتوليد الباقات.');
    }
    return buildWeeklyBrief(data, now);
  }

  /* ============================================================
     UI Rendering — 4 Decision Spaces
     ============================================================ */
  function statBox(label, val, cls, sub) {
    return '<div class="stat"><small>' + esc2(label) + '</small><b class="' + (cls || '') + '">' + esc2(val) + '</b>' + (sub ? '<div class="mut" style="font-size:10.5px;margin-top:2px">' + esc2(sub) + '</div>' : '') + '</div>';
  }
  function agingBar(title, b, total) {
    var tot = Math.max(total || 0, 1);
    var items = [
      ['0-7 يوم', b.d0_7, '#10b981'],
      ['8-30 يوم', b.d8_30, '#3b82f6'],
      ['31-60 يوم', b.d31_60, '#f59e0b'],
      ['+60 يوم', b.d60p, '#ef4444']
    ];
    return '<div class="card"><b>' + esc2(title) + ' — <span style="color:var(--pri)">' + esc2(money(total)) + '</span></b>' +
      (total <= 0 ? '<div class="mut" style="font-size:12px;margin-top:6px">لا توجد أرصدة مستحقة ✅</div>' :
        '<div style="display:flex;height:14px;border-radius:8px;overflow:hidden;margin:10px 0 8px;background:var(--bg)">' +
        items.map(function (it) { return it[1] > 0 ? '<div title="' + esc2(it[0] + ': ' + money(it[1])) + '" style="width:' + Math.max(3, (it[1] / tot) * 100).toFixed(1) + '%;background:' + it[2] + '"></div>' : ''; }).join('') +
        '</div><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:6px;font-size:11.5px">' +
        items.map(function (it) { return '<div><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:' + it[2] + ';margin-left:4px"></span>' + esc2(it[0]) + ': <b>' + esc2(money(it[1])) + '</b></div>'; }).join('') +
        '</div>') + '</div>';
  }

  function renderToday() {
    var brief = buildWeeklyBrief();
    var ph = String((st().ownerPhone || '')).replace(/\D/g, '').replace(/^0/, '20');
    var waUrl = 'https://wa.me/' + (ph.length >= 11 ? ph : '') + '?text=' + encodeURIComponent(brief);
    var links = [
      ['vision', '📊 لوحة القيادة البصرية'], ['profit', '💹 مركز الربح'], ['flow', '💰 السيولة'],
      ['epay', '📊 CFO الدفع'], ['age', '⏳ أعمار المخزون'], ['growth', '🚀 مركز النمو 50'],
      ['expert', '🧠 العقل المالي 35'], ['intel', '🎯 الذكاء التحليلي'], ['health', '🩺 صحة البيانات'], ['daily60', '⏱️ مراجعة 60 ثانية'], ['cfo23', '🏛️ المكتب المالي']
    ];
    return '<div class="card" style="border-right:4px solid #0f766e">' +
      '<b>📲 ملخص المالك الأسبوعي (جاهز لواتساب)</b>' +
      '<div style="white-space:pre-wrap;background:var(--bg);padding:10px 12px;border-radius:10px;margin:8px 0;font-size:12.5px;line-height:1.8">' + esc2(brief) + '</div>' +
      '<div class="full" style="display:flex;gap:8px;flex-wrap:wrap">' +
      '<a class="btn sm" href="' + waUrl + '" target="_blank" rel="noopener" style="text-decoration:none">📲 إرسال واتساب</a>' +
      '<button class="btn g sm" id="anCopyBrief">📋 نسخ الملخص</button></div></div>' +

      '<div class="card" style="border-right:4px solid #2563eb">' +
      '<b>💬 اسأل بياناتك بالعامية (تحليل فوري أوفلاين)</b>' +
      '<div class="mut" style="font-size:11.5px;margin:4px 0 8px">جرّب: «مين أكتر صنف بيكسب؟» · «أشتري بضاعة بكام؟» · «الديون المتأخرة؟» · «زيادة الأسعار؟» · «اقترح باقات»</div>' +
      '<div class="row" style="gap:6px;flex-wrap:wrap">' +
      '<input id="anQaIn" type="text" placeholder="اكتب سؤالك هنا..." style="flex:1;min-width:190px">' +
      '<button class="btn sm" id="anQaBtn">🔍 اسأل</button></div>' +
      '<div id="anQaChips" style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">' +
      ['أكتر صنف بيكسب؟', 'أشتري بضاعة بكام؟', 'الديون المتأخرة؟', 'مين الموردين زوّدوا السعر؟', 'اقترح باقات'].map(function (q) {
        return '<button class="btn g sm" data-anqa="' + esc2(q) + '" style="font-size:11px;padding:4px 8px">' + esc2(q) + '</button>';
      }).join('') + '</div>' +
      (QA_LAST ? '<div style="margin-top:10px;padding:10px;border-radius:10px;background:var(--bg);font-size:12.5px;line-height:1.7"><b>الإجابة:</b> ' + esc2(QA_LAST) + '</div>' : '') + '</div>' +

      '<div class="card"><b>🧭 اختصار لكل أدوات التحليل في السيستم</b><div class="mut" style="font-size:11.5px;margin:4px 0 10px">بدل التنقّل بين 11 شاشة — افتح أي أداة متخصصة مباشرة من هنا:</div>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
      links.map(function (l) { return '<button class="btn g sm" data-anopen="' + esc2(l[0]) + '">' + esc2(l[1]) + '</button>'; }).join('') +
      '</div></div>';
  }

  function renderProfit() {
    var mb = calcMarketBasket();
    var pr = calcPromoRoi();
    var decs = getDecisions();
    var prods = (st().products || []).slice(0, 80);

    var h = '<div class="card" style="border-right:4px solid #0f766e">' +
      '<b>🛒 تحليل سلة الشراء (Market Basket & Cross-Sell)</b>' +
      '<div class="mut" style="font-size:11.5px;margin:4px 0 8px">تم تحليل <b>' + num(mb.totalBaskets) + '</b> سلة/فاتورة لاكتشاف الأصناف التي يشتريها العميل معاً.</div>' +
      (mb.pairs.length
        ? '<div class="tw"><table><thead><tr><th>الثنائي (صنف + صنف)</th><th>تكرر معاً</th><th>قوة الارتباط</th><th>إجمالي مبيعات السلة</th></tr></thead><tbody>' +
          mb.pairs.map(function (p) {
            return '<tr><td><b>' + esc2(p.aName) + '</b> + ' + esc2(p.bName) + '</td><td>' + num(p.count) + ' مرة</td><td>' + pct(p.confidence) + '</td><td>' + money(p.rev) + '</td></tr>';
          }).join('') + '</tbody></table></div>'
        : '<div class="mut" style="font-size:12px">سجّل فواتير فيها أكتر من صنف لظهور أقوى الثنائيات.</div>') +
      (mb.bundles.length
        ? '<div style="margin-top:12px"><b>🎁 باقات مقترحة (مطلوب × راكد لتسييل الكاش)</b><div class="tw" style="margin-top:6px"><table><thead><tr><th>الباقة</th><th>سعر منفصل</th><th>سعر باقة (−10%)</th><th>كاش راكد يُحرَّر</th></tr></thead><tbody>' +
          mb.bundles.map(function (b) {
            return '<tr><td><b>' + esc2(b.fast) + '</b> + ' + esc2(b.dead) + '</td><td>' + money(b.regular) + '</td><td class="ok"><b>' + money(b.suggested) + '</b></td><td>' + money(b.deadVal) + '</td></tr>';
          }).join('') + '</tbody></table></div></div>'
        : '') + '</div>';

    h += '<div class="card" style="border-right:4px solid #f59e0b">' +
      '<b>🏷️ عائد العروض والخصومات (Promo ROI)</b>' +
      '<div class="grid" style="margin-top:8px">' +
      statBox('مبيعات بخصم/كوبون', money(pr.promo.rev), '', pr.promo.count + ' عملية · هامش ' + pct(pr.promo.margin)) +
      statBox('مبيعات بسعر كامل', money(pr.full.rev), '', pr.full.count + ' عملية · هامش ' + pct(pr.full.margin)) +
      statBox('إجمالي الخصومات', money(pr.promo.disc), 'warn', 'متوسط كمية بخصم: ' + num2(pr.promo.avgQty)) +
      statBox('ربح العملية الواحدة', money(pr.promo.avgProfit), pr.tone, 'مقابل ' + money(pr.full.avgProfit) + ' بدون خصم') +
      '</div><div class="' + pr.tone + '" style="font-size:12px;margin-top:6px"><b>الخلاصة:</b> ' + esc2(pr.verdict) + '</div></div>';

    h += '<div class="card" style="border-right:4px solid #8b5cf6">' +
      '<b>🎯 سجل القرارات المغلق (قياس قبل vs بعد)</b>' +
      '<div class="mut" style="font-size:11.5px;margin:4px 0 8px">سجّل أي قرار (خصم، رفع سعر، باقة) ليحفظ السيستم أرقام الأساس (آخر 14 يوم) ويقارنها تلقائياً بعد التنفيذ!</div>' +
      '<div class="row" style="gap:6px;flex-wrap:wrap">' +
      '<input id="anDecTxt" type="text" placeholder="مثال: خصم 10% على اسكرينة زجاج" style="flex:2;min-width:180px">' +
      '<select id="anDecProd" style="flex:1;min-width:130px"><option value="">المحل كله</option>' +
      prods.map(function (p) { return '<option value="' + esc2(p.id) + '">' + esc2(p.name) + '</option>'; }).join('') + '</select>' +
      '<button class="btn sm" id="anDecAdd">💾 حفظ القرار</button></div>' +
      (decs.length
        ? '<div class="tw" style="margin-top:10px"><table><thead><tr><th>القرار</th><th>النطاق</th><th>أساس الربح (14ي)</th><th>الربح الحالي (14ي)</th><th>النتيجة</th></tr></thead><tbody>' +
          decs.map(function (d) {
            var nowSnap = snapshotFor(d.targetType, d.targetId);
            var delta = r2(nowSnap.profit14 - n(d.baseline && d.baseline.profit14));
            var cls = delta > 0 ? 'ok' : (delta < 0 ? 'bad' : 'mut');
            var days = Math.floor((Date.now() - n(d.at)) / DAY);
            var badge = delta > 0 ? ('تحسّن +' + money(delta)) : (delta < 0 ? ('تراجع ' + money(delta)) : 'ثابت');
            return '<tr><td><b>' + esc2(d.text) + '</b><div class="mut" style="font-size:10px">منذ ' + days + ' يوم</div></td><td>' + esc2(d.targetLabel || 'المحل') + '</td><td>' + money(d.baseline && d.baseline.profit14) + '</td><td>' + money(nowSnap.profit14) + '</td><td class="' + cls + '"><b>' + esc2(badge) + '</b></td></tr>';
          }).join('') + '</tbody></table></div>'
        : '<div class="mut" style="font-size:12px;margin-top:8px">لا توجد قرارات مسجلة بعد.</div>') + '</div>';

    return h;
  }

  function renderMoney() {
    var ag = calcArApAging();
    var la = calcLossAudit();
    var h = '<div class="grid">' +
      statBox('DSO (تحصيل العملاء)', num2(ag.dso) + ' يوم', '', 'متوسط بقاء الدين علينا') +
      statBox('DPO (سداد الموردين)', num2(ag.dpo) + ' يوم', '', 'متوسط مهلة السداد') +
      statBox('فجوة الكاش (DSO−DPO)', num2(ag.cashGap) + ' يوم', ag.cashGap > 15 ? 'bad' : (ag.cashGap > 0 ? 'warn' : 'ok'), ag.cashGap > 0 ? 'تمويل مطلوب من جيبك' : 'وضع نقدي مريح ✅') +
      statBox('إجمالي المرتجعات/الخصم', money(la.returnsTotal + la.discTotal), la.flags.length ? 'warn' : '', 'مرتجع ' + money(la.returnsTotal) + ' · خصم ' + money(la.discTotal)) +
      '</div>';

    h += agingBar('أعمار ديون عملاء البضاعة (AR)', ag.ar, ag.arTotal);
    h += agingBar('أعمار مديني الدفع الإلكتروني', ag.ep, ag.epTotal);
    h += agingBar('أعمار مستحقات الموردين (AP)', ag.ap, ag.apTotal);

    h += '<div class="card"><b>🛡️ تقييم مخاطر الائتمان وسقف الدين المقترح</b>' +
      (ag.custScores.length
        ? '<div class="tw" style="margin-top:8px"><table><thead><tr><th>العميل</th><th>دين مفتوح</th><th>أقدم دين</th><th>السكور</th><th>سقف مقترح</th></tr></thead><tbody>' +
          ag.custScores.slice(0, 15).map(function (c) {
            var cls = c.score >= 75 ? 'ok' : (c.score >= 45 ? 'warn' : 'bad');
            return '<tr><td><b>' + esc2(c.name) + '</b></td><td>' + money(c.openBal) + '</td><td>' + c.maxAge + ' يوم</td><td class="' + cls + '"><b>' + c.score + '/100</b> (' + esc2(c.tier) + ')</td><td>' + money(c.suggestedLimit) + '</td></tr>';
          }).join('') + '</tbody></table></div>'
        : '<div class="mut" style="font-size:12px;margin-top:6px">لا توجد ديون عملاء مسجلة.</div>') + '</div>';

    h += '<div class="card" style="border-right:4px solid #ef4444"><b>🕵️ رقابة الكاشير ومنع الخسائر (Loss Prevention)</b>' +
      (la.flags.length
        ? '<div style="margin:6px 0;padding:8px 10px;border-radius:8px;background:rgba(239,68,68,.08);font-size:12px">' +
          la.flags.map(function (f) { return '<div>⚠️ ' + esc2(f) + '</div>'; }).join('') + '</div>'
        : '<div class="ok" style="font-size:12px;margin:6px 0">لا توجد مؤشرات شاذة أو بيع تحت التكلفة ✅</div>') +
      (la.rows.length
        ? '<div class="tw" style="margin-top:8px"><table><thead><tr><th>المستخدم/الفرع</th><th>مبيعات</th><th>مرتجعات</th><th>خصومات</th><th>تحت التكلفة</th><th>تعديل/حذف</th></tr></thead><tbody>' +
          la.rows.map(function (r) {
            return '<tr><td><b>' + esc2(r.user) + '</b></td><td>' + money(r.rev) + '</td><td class="' + (r.returnRate > 15 ? 'bad' : '') + '">' + r.returnsN + ' (' + pct(r.returnRate) + ')</td><td>' + money(r.discAmt) + ' (' + pct(r.discRate) + ')</td><td class="' + (r.belowCostN ? 'bad' : 'ok') + '">' + r.belowCostN + '</td><td>' + r.editsN + '</td></tr>';
          }).join('') + '</tbody></table></div>'
        : '') + '</div>';

    return h;
  }

  function renderStock() {
    var si = calcSuppliersAndInflation();
    var cfg = getCfg();
    var reo = calcSmartReorder(st(), cfg);

    var h = '<div class="card" style="border-right:4px solid #ef4444">' +
      '<b>📈 رادار تضخم أسعار الشراء وتآكل الهامش</b>' +
      '<div class="mut" style="font-size:11.5px;margin:4px 0 8px">يقارن آخر فاتورتَي شراء لكل صنف وينبّهك فوراً عند ارتفاع التكلفة.</div>' +
      (si.inflation.length
        ? '<div class="tw"><table><thead><tr><th>الصنف</th><th>التكلفة السابقة</th><th>الحالية</th><th>الزيادة</th><th>الهامش الحالي</th><th>سعر بيع مقترح</th></tr></thead><tbody>' +
          si.inflation.map(function (x) {
            return '<tr><td><b>' + esc2(x.name) + '</b><div class="mut" style="font-size:10px">' + esc2(x.supplier) + '</div></td><td>' + money(x.prevCost) + '</td><td>' + money(x.curCost) + '</td><td class="bad"><b>+' + pct(x.chgPct) + '</b></td><td class="' + (x.curMargin < 20 ? 'bad' : 'warn') + '">' + pct(x.curMargin) + '</td><td class="ok"><b>' + money(x.suggestedPrice) + '</b></td></tr>';
          }).join('') + '</tbody></table></div>'
        : '<div class="mut" style="font-size:12px">أضف فاتورتَي شراء لنفس الصنف بأسعار مختلفة لمتابعة تغيّر التكلفة تلقائياً.</div>') + '</div>';

    h += '<div class="card"><b>🤝 تقييم أداء الموردين (آخر 60 يوم)</b>' +
      (si.suppliers.length
        ? '<div class="tw" style="margin-top:8px"><table><thead><tr><th>المورد</th><th>أصناف</th><th>مشتريات</th><th>رصيد مستحق</th><th>مبيعات أصنافه</th><th>الهامش</th></tr></thead><tbody>' +
          si.suppliers.map(function (s) {
            return '<tr><td><b>' + esc2(s.name) + '</b></td><td>' + s.prodCount + '</td><td>' + money(s.spent) + '</td><td class="' + (s.bal > 0 ? 'warn' : 'ok') + '">' + money(s.bal) + '</td><td>' + money(s.rev60) + '</td><td>' + pct(s.margin) + '</td></tr>';
          }).join('') + '</tbody></table></div>'
        : '<div class="mut" style="font-size:12px;margin-top:6px">لا توجد بيانات موردين بعد.</div>') + '</div>';

    h += '<div class="card" style="border-right:4px solid #0f766e">' +
      '<div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px"><b>🛒 إعادة الطلب الذكية والموسمية</b><button class="btn g sm" id="anReoCsv">⬇️ تصدير CSV</button></div>' +
      '<div class="grid" style="margin-top:8px">' +
      statBox('الميزانية المقترحة', money(reo.totalBudget), 'ok', reo.rows.length + ' صنف') +
      statBox('أقوى يوم بيع', reo.bestDay, '', 'معامل غداً: ×' + num2(reo.seasonalityMult)) +
      statBox('ثقل أول 7 أيام بالشهر', pct(reo.startMonthShare), '', 'نسبة مبيعات بداية الشهر') +
      '</div>' +
      '<div class="row" style="gap:8px;flex-wrap:wrap;margin:8px 0;align-items:end">' +
      '<label style="font-size:11.5px">مدة التوريد (أيام)<input id="anLead" type="number" min="1" max="60" value="' + reo.leadDays + '" style="width:80px;margin-right:4px"></label>' +
      '<label style="font-size:11.5px">مخزون أمان (أيام)<input id="anSafe" type="number" min="0" max="60" value="' + reo.safetyDays + '" style="width:80px;margin-right:4px"></label>' +
      '<button class="btn g sm" id="anCfgSave">حفظ الإعدادات</button></div>' +
      (reo.rows.length
        ? '<div class="tw"><table><thead><tr><th>الصنف</th><th>الحالة</th><th>المخزون</th><th>بيع/يوم</th><th>تغطية</th><th>اطلب كمية</th><th>التكلفة</th></tr></thead><tbody>' +
          reo.rows.map(function (r) {
            var cls = r.urgency === 'عاجل' ? 'bad' : (r.urgency === 'قريباً' ? 'warn' : '');
            return '<tr><td><b>' + esc2(r.name) + '</b></td><td class="' + cls + '"><b>' + esc2(r.urgency) + '</b></td><td>' + r.stock + '</td><td>' + num2(r.daily) + '</td><td>' + (r.cover >= 999 ? '∞' : num2(r.cover) + ' ي') + '</td><td><b>' + r.orderQty + '</b></td><td>' + money(r.estCost) + '</td></tr>';
          }).join('') + '</tbody></table></div>'
        : '<div class="ok" style="font-size:12px">كل الأصناف مغطاة ولا توجد نواقص حالياً ✅</div>') + '</div>';

    return h;
  }


  /* ============================================================
     9) Phase 4 (v2.3.0): Variance (PVM), Unified LTV, Churn, GMROI, Lost Sales
     ============================================================ */
  function nPh(p) {
    if (typeof window !== 'undefined' && window.MDX && window.MDX.normPhone) return window.MDX.normPhone(p);
    var d = String(p == null ? '' : p).replace(/\D/g, '');
    return d.length >= 10 ? d.slice(-10) : d;
  }

  function calcPvmVariance(data, now) {
    data = data || st(); now = now || Date.now();
    var a1 = now - 30 * DAY, a0 = now - 60 * DAY;
    var cur = (data.sales || []).filter(function (s) { return s && n(s.qty) > 0 && n(s.date) >= a1 && n(s.date) <= now; });
    var prev = (data.sales || []).filter(function (s) { return s && n(s.qty) > 0 && n(s.date) >= a0 && n(s.date) < a1; });
    function agg(arr) {
      var rev = 0, qty = 0, gp = 0, disc = 0;
      arr.forEach(function (s) {
        var q = n(s.qty), pr = n(s.price), co = n(s.cost), d = n(s.disc) + n(s.discount);
        rev += q * pr - d; qty += q; gp += q * (pr - co) - d; disc += d;
      });
      return { rev: rev, qty: qty, gp: gp, disc: disc, avgPrice: qty ? rev / qty : 0, avgMargin: rev ? gp / rev : 0 };
    }
    var C = agg(cur), P = agg(prev);
    var deltaGp = C.gp - P.gp;
    var volEff = (C.qty - P.qty) * P.avgPrice * P.avgMargin;
    var priceEff = (C.avgPrice - P.avgPrice) * C.qty;
    var mixEff = deltaGp - volEff - priceEff;
    return {
      curGp: r2(C.gp), prevGp: r2(P.gp), deltaGp: r2(deltaGp),
      volEff: r2(volEff), priceEff: r2(priceEff), mixEff: r2(mixEff),
      curQty: r2(C.qty), prevQty: r2(P.qty)
    };
  }

  function calcUnifiedLtv(data) {
    data = data || st();
    var map = {};
    function ensure(key, name, phone) {
      if (!map[key]) map[key] = { key: key, name: name || 'عميل', phone: phone || '', shopProfit: 0, epProfit: 0, debt: 0, visits: 0 };
      return map[key];
    }
    var cIdToKey = {};
    (data.customers || []).forEach(function (c) {
      if (!c || !c.id) return;
      var ph = nPh(c.phone);
      var k = ph ? ('ph:' + ph) : ('c:' + c.id);
      cIdToKey[c.id] = k;
      var o = ensure(k, c.name, c.phone);
      o.debt += Math.max(0, n(c.bal));
    });
    var epIdToKey = {};
    (data.ep || []).forEach(function (e) {
      if (!e || !e.id) return;
      var ph = nPh(e.phone);
      var k = ph ? ('ph:' + ph) : ('e:' + e.id);
      epIdToKey[e.id] = k;
      ensure(k, e.name, e.phone);
    });
    (data.sales || []).forEach(function (s) {
      if (!s || n(s.qty) <= 0 || !s.cid || !cIdToKey[s.cid]) return;
      var o = map[cIdToKey[s.cid]];
      o.shopProfit += n(s.qty) * (n(s.price) - n(s.cost)) - n(s.disc);
      o.visits++;
    });
    (data.pt || []).forEach(function (p) {
      if (!p) return;
      var k = (p.pid && epIdToKey[p.pid]) || (nPh(p.phone) ? ('ph:' + nPh(p.phone)) : null);
      if (!k) return;
      var o = ensure(k, p.pname || 'عميل دفع', p.phone);
      o.epProfit += n(p.fee) - n(p.cost);
      o.visits++;
    });
    return Object.keys(map).map(function (k) {
      var o = map[k];
      o.shopProfit = r2(o.shopProfit); o.epProfit = r2(o.epProfit); o.debt = r2(o.debt);
      o.ltv = r2(o.shopProfit + o.epProfit - o.debt);
      return o;
    }).sort(function (a, b) { return b.ltv - a.ltv; });
  }

  function calcChurnRisk(data, now) {
    data = data || st(); now = now || Date.now();
    var cMap = {};
    (data.customers || []).forEach(function (c) { if (c && c.id) cMap[c.id] = c; });
    var visits = {};
    (data.sales || []).forEach(function (s) {
      if (!s || !s.cid || n(s.qty) <= 0) return;
      if (!visits[s.cid]) visits[s.cid] = [];
      visits[s.cid].push(n(s.date));
    });
    var out = [];
    Object.keys(visits).forEach(function (cid) {
      var ds = visits[cid].slice().sort(function (a, b) { return a - b; });
      var c = cMap[cid] || { name: cid, phone: '' };
      var last = ds[ds.length - 1];
      var daysSince = Math.max(0, Math.floor((now - last) / DAY));
      var avgGap = 15;
      if (ds.length >= 2) {
        var diffs = 0;
        for (var i = 1; i < ds.length; i++) diffs += Math.max(1, (ds[i] - ds[i - 1]) / DAY);
        avgGap = Math.max(5, Math.round(diffs / (ds.length - 1)));
      }
      if (daysSince >= Math.max(14, avgGap * 2)) {
        out.push({ id: cid, name: c.name || cid, phone: c.phone || '', visits: ds.length, avgGap: avgGap, daysSince: daysSince, ratio: r2(daysSince / avgGap) });
      }
    });
    return out.sort(function (a, b) { return b.ratio - a.ratio || b.visits - a.visits; });
  }

  function calcGmroi(data, now) {
    data = data || st(); now = now || Date.now();
    var a30 = now - 30 * DAY;
    var pMap = {};
    var cats = {};
    (data.products || []).forEach(function (p) {
      if (!p || p.unl) return;
      pMap[p.id] = p;
      var c = p.cat || 'أخرى';
      if (!cats[c]) cats[c] = { cat: c, invCost: 0, gp30: 0 };
      cats[c].invCost += Math.max(0, n(p.stock)) * n(p.cost);
    });
    (data.sales || []).forEach(function (s) {
      if (!s || n(s.qty) <= 0 || n(s.date) < a30) return;
      var c = (pMap[s.pid] && pMap[s.pid].cat) || s.cat || 'أخرى';
      if (!cats[c]) cats[c] = { cat: c, invCost: 0, gp30: 0 };
      cats[c].gp30 += n(s.qty) * (n(s.price) - n(s.cost)) - n(s.disc);
    });
    return Object.keys(cats).map(function (k) {
      var o = cats[k];
      o.invCost = r2(o.invCost); o.gp30 = r2(o.gp30);
      o.gmroi = o.invCost > 0 ? r2((o.gp30 * 12) / o.invCost) : 0;
      return o;
    }).sort(function (a, b) { return b.gmroi - a.gmroi; });
  }

  function lostList() {
    var s = st();
    if (!Array.isArray(s.lostSales)) s.lostSales = [];
    return s.lostSales;
  }

  function renderScience() {
    var pvm = calcPvmVariance();
    var ltv = calcUnifiedLtv();
    var churn = calcChurnRisk();
    var gmroi = calcGmroi();
    var lost = lostList();
    var lostSum = lost.reduce(function (a, x) { return a + n(x.estPrice); }, 0);

    var h = '<div class="card" style="border-right:4px solid #2563eb"><b>🔬 تفكيك تغيّر الربح (سعر × كمية × مزيج) — آخر 30 يوم مقابل قبلها</b>' +
      '<div class="grid" style="margin-top:8px">' +
      statBox('التغيّر الكلي بالربح', money(pvm.deltaGp), pvm.deltaGp >= 0 ? 'ok' : 'bad', 'الحالي ' + money(pvm.curGp) + ' vs السابق ' + money(pvm.prevGp)) +
      statBox('أثر الكمية (Volume)', money(pvm.volEff), pvm.volEff >= 0 ? 'ok' : 'bad', pvm.curQty + ' قطعة vs ' + pvm.prevQty) +
      statBox('أثر السعر/الخصم (Price)', money(pvm.priceEff), pvm.priceEff >= 0 ? 'ok' : 'bad', 'ارتفاع/انخفاض متوسط السعر') +
      statBox('أثر المزيج (Mix)', money(pvm.mixEff), pvm.mixEff >= 0 ? 'ok' : 'bad', 'تغيّر نوعية الأصناف المباعة') +
      '</div></div>';

    h += '<div class="card"><b>💎 القيمة الحقيقية الموحّدة للعميل (LTV: متجر + دفع إلكتروني − دين)</b>' +
      (ltv.length ? '<div class="tw" style="margin-top:8px"><table><thead><tr><th>العميل</th><th>ربح المتجر</th><th>ربح الدفع</th><th>دين مفتوح</th><th>صافي LTV</th></tr></thead><tbody>' +
        ltv.slice(0, 12).map(function (c) {
          return '<tr><td><b>' + esc2(c.name) + '</b><div class="mut" style="font-size:10px">' + esc2(c.phone || '—') + '</div></td><td>' + money(c.shopProfit) + '</td><td>' + money(c.epProfit) + '</td><td class="' + (c.debt > 0 ? 'warn' : '') + '">' + money(c.debt) + '</td><td class="' + (c.ltv >= 0 ? 'ok' : 'bad') + '"><b>' + money(c.ltv) + '</b></td></tr>';
        }).join('') + '</tbody></table></div>' : '<div class="mut">لا توجد بيانات كافية.</div>') + '</div>';

    h += '<div class="card" style="border-right:4px solid #f59e0b"><b>📉 عملاء مهددون بالانسحاب (Churn Prediction)</b>' +
      (churn.length ? '<div class="tw" style="margin-top:8px"><table><thead><tr><th>العميل</th><th>معتاد كل</th><th>غائب منذ</th><th>إجراء</th></tr></thead><tbody>' +
        churn.slice(0, 10).map(function (c) {
          var ph = String(c.phone || '').replace(/\D/g, '').replace(/^0/, '20');
          var msg = 'أهلاً ' + c.name + ' 👋 وحشتنا في ' + (st().shop || 'المحل') + '! ليك عرض خاص على زيارتك الجاية 🎁';
          var wa = 'https://wa.me/' + (ph.length >= 11 ? ph : '') + '?text=' + encodeURIComponent(msg);
          return '<tr><td><b>' + esc2(c.name) + '</b></td><td>' + c.avgGap + ' يوم</td><td class="bad"><b>' + c.daysSince + ' يوم</b> (' + c.ratio + '×)</td><td>' + (c.phone ? '<a class="btn sm" href="' + wa + '" target="_blank" rel="noopener" style="text-decoration:none;padding:3px 7px">📲 استعادة</a>' : '—') + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '<div class="ok" style="font-size:12px;margin-top:6px">لا يوجد عملاء متأخرون عن دورتهم المعتادة ✅</div>') + '</div>';

    h += '<div class="card"><b>📦 عائد كل جنيه مستثمر في المخزون (GMROI — سنوي)</b>' +
      (gmroi.length ? '<div class="tw" style="margin-top:8px"><table><thead><tr><th>التصنيف</th><th>قيمة المخزون</th><th>مجمل ربح 30ي</th><th>مؤشر GMROI</th></tr></thead><tbody>' +
        gmroi.map(function (g0) {
          return '<tr><td><b>' + esc2(g0.cat) + '</b></td><td>' + money(g0.invCost) + '</td><td>' + money(g0.gp30) + '</td><td class="' + (g0.gmroi >= 2 ? 'ok' : (g0.gmroi >= 1 ? 'warn' : 'bad')) + '"><b>' + g0.gmroi.toFixed(2) + 'x</b></td></tr>';
        }).join('') + '</tbody></table></div>' : '<div class="mut">لا توجد بيانات مخزون.</div>') + '</div>';

    h += '<div class="card" style="border-right:4px solid #ef4444"><b>🚫 سجل المبيعات الضائعة (Lost Sales) — إجمالي تقريبي: ' + money(lostSum) + '</b>' +
      '<div class="row" style="gap:6px;flex-wrap:wrap;margin:8px 0">' +
      '<input id="anLostName" type="text" placeholder="اسم الصنف اللي سأل عليه العميل ومش موجود..." style="flex:2;min-width:170px">' +
      '<input id="anLostPrice" type="number" min="0" placeholder="سعر تقديري" style="width:110px">' +
      '<button class="btn sm" id="anLostAdd">➕ تسجيل</button></div>' +
      (lost.length ? '<div class="tw"><table><thead><tr><th>التاريخ</th><th>الصنف المطلوب</th><th>قيمة ضائعة</th></tr></thead><tbody>' +
        lost.slice(0, 12).map(function (x) {
          return '<tr><td>' + new Date(n(x.date)).toLocaleDateString('en-GB') + '</td><td><b>' + esc2(x.name) + '</b></td><td class="bad">' + money(x.estPrice) + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '<div class="mut" style="font-size:12px">سجّل أي طلب غير متوفر لتعرف المبيعات التي تضيع بسبب النواقص.</div>') + '</div>';
    return h;
  }

  function build() {
    var tabs = [
      ['today', '📅 اليوم'],
      ['profit', '💹 الربح والتسعير'],
      ['money', '💰 الفلوس والديون'],
      ['stock', '📦 المخزون والموردين'],
      ['science', '🔬 علوم البيانات']
    ];
    var h = '<div class="card" style="background:linear-gradient(135deg,rgba(15,118,110,.10),rgba(37,99,235,.06));border:1px solid rgba(15,118,110,.18)">' +
      '<div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px">' +
      '<div><b style="font-size:17px">🧠 مركز التحليلات والقرارات v2.1</b><div class="mut" style="font-size:11.5px">4 مساحات قرار موحّدة: سلة الشراء · عائد العروض · أعمار الديون والمخاطر · رقابة الكاشير · تضخم الموردين · إعادة الطلب الذكية.</div></div>' +
      '<span class="mut" style="font-size:11px">Magd ERP v2.3.0</span></div>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px">' +
      tabs.map(function (t) {
        return '<button class="btn ' + (TAB === t[0] ? '' : 'g') + ' sm" data-antab="' + t[0] + '">' + esc2(t[1]) + '</button>';
      }).join('') + '</div></div>';

    if (TAB === 'today') h += renderToday();
    else if (TAB === 'profit') h += renderProfit();
    else if (TAB === 'money') h += renderMoney();
    else if (TAB === 'stock') h += renderStock();
    else h += renderScience();
    return h;
  }

  function bind() {
    document.querySelectorAll('[data-antab]').forEach(function (b) {
      b.onclick = function () { TAB = b.getAttribute('data-antab'); renderSafe(); };
    });
    document.querySelectorAll('[data-anopen]').forEach(function (b) {
      b.onclick = function () {
        try { TOOL = b.getAttribute('data-anopen'); renderSafe(); } catch (e) {}
      };
    });
    var cp = document.getElementById('anCopyBrief');
    if (cp) cp.onclick = async function () {
      try { await navigator.clipboard.writeText(buildWeeklyBrief()); toastSafe('تم نسخ ملخص الأسبوع ✅'); }
      catch (e) { toastSafe('انسخ النص يدوياً'); }
    };
    var qBtn = document.getElementById('anQaBtn');
    var qIn = document.getElementById('anQaIn');
    if (qBtn && qIn) {
      qBtn.onclick = function () { QA_LAST = answerArabicQuestion(qIn.value); renderSafe(); };
      qIn.onkeydown = function (e) { if (e.key === 'Enter') { QA_LAST = answerArabicQuestion(qIn.value); renderSafe(); } };
    }
    document.querySelectorAll('[data-anqa]').forEach(function (b) {
      b.onclick = function () { QA_LAST = answerArabicQuestion(b.getAttribute('data-anqa')); renderSafe(); };
    });
    var decAdd = document.getElementById('anDecAdd');
    if (decAdd) decAdd.onclick = function () {
      var txt = (document.getElementById('anDecTxt') || {}).value || '';
      var pid = (document.getElementById('anDecProd') || {}).value || '';
      if (!txt.trim()) { toastSafe('اكتب وصف القرار أولاً'); return; }
      addDecision(txt, pid ? 'product' : 'general', pid);
      toastSafe('تم حفظ القرار مع أرقام الأساس ✅');
      renderSafe();
    };
    var cfgBtn = document.getElementById('anCfgSave');
    if (cfgBtn) cfgBtn.onclick = function () {
      setCfg({
        leadDays: Math.max(1, n((document.getElementById('anLead') || {}).value) || 5),
        safetyDays: Math.max(0, n((document.getElementById('anSafe') || {}).value) || 4)
      });
      toastSafe('تم حفظ إعدادات إعادة الطلب ✅');
      renderSafe();
    };
    var reoCsv = document.getElementById('anReoCsv');
    var lostBtn = document.getElementById('anLostAdd');
    if (lostBtn) lostBtn.onclick = function () {
      var nm = String((document.getElementById('anLostName') || {}).value || '').trim();
      var pr = n((document.getElementById('anLostPrice') || {}).value);
      if (!nm) { toastSafe('اكتب اسم الصنف المطلوب'); return; }
      lostList().unshift({ id: 'ls_' + Date.now().toString(36), name: nm, estPrice: r2(pr), date: Date.now() });
      saveSafe(); toastSafe('تم تسجيل الفرصة الضائعة ✅'); renderSafe();
    };
    if (reoCsv) reoCsv.onclick = function () {
      var reo = calcSmartReorder();
      var rows = [['الصنف', 'الحالة', 'المخزون', 'بيع/يوم', 'تغطية(يوم)', 'الكمية المقترحة', 'تكلفة الوحدة', 'التكلفة الإجمالية']];
      reo.rows.forEach(function (r) { rows.push([r.name, r.urgency, r.stock, r.daily, r.cover >= 999 ? 'inf' : r.cover, r.orderQty, r.unitCost, r.estCost]); });
      if (window.MDX && window.MDX.downloadCsv) window.MDX.downloadCsv(rows, 'magd-smart-reorder.csv');
    };
  }

  // Register tool & hooks cleanly when running inside browser app
  if (typeof TL2 !== 'undefined') {
    try { if (!TL2.some(function (t) { return t && t[0] === 'analytics21'; })) TL2.push(['analytics21', '🧠', 'تحليلات v2.1']); } catch (e) {}
  }
  if (typeof toolBody === 'function') {
    try {
      var _tb = toolBody;
      toolBody = function (k) {
        if (k === 'analytics21') {
          try { return build(); }
          catch (e) { if (window.MDX) window.MDX.logErr('analytics21', e); return '<div class="card bad">خطأ: ' + esc2(e && e.message || e) + '</div>'; }
        }
        return _tb.apply(this, arguments);
      };
    } catch (e) {}
  }
  if (typeof toolCtl === 'function') {
    try {
      var _tc = toolCtl;
      toolCtl = function (k) {
        if (k === 'analytics21') { try { bind(); } catch (e) { if (window.MDX) window.MDX.logErr('analytics21-bind', e); } return; }
        return _tc.apply(this, arguments);
      };
    } catch (e) {}
  }

  if (typeof window !== 'undefined') {
    window.mdxAnalytics = {
      calcMarketBasket: calcMarketBasket,
      calcPromoRoi: calcPromoRoi,
      calcLossAudit: calcLossAudit,
      calcArApAging: calcArApAging,
      calcSuppliersAndInflation: calcSuppliersAndInflation,
      calcSmartReorder: calcSmartReorder,
      buildWeeklyBrief: buildWeeklyBrief,
      answerArabicQuestion: answerArabicQuestion,
      snapshotFor: snapshotFor,
      addDecision: addDecision,
      calcPvmVariance: calcPvmVariance,
      calcUnifiedLtv: calcUnifiedLtv,
      calcChurnRisk: calcChurnRisk,
      calcGmroi: calcGmroi
    };
  }
})();

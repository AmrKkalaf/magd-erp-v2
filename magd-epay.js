/* ============================================================
   Magd ERP v2.0.0 — magd-epay.js
   لوحة CFO لعملاء الدفع الإلكتروني (20 تحليل).
   قراءة فقط — لا يغيّر البيانات.
   ============================================================ */
(function () {
  'use strict';
  if (typeof S === 'undefined' || typeof TL2 === 'undefined') return;

  var DAY = 86400000;
  var RANGE = 30; // 7/30/90/0(all)
  function n(x) { var v = +x; return isFinite(v) ? v : 0; }
  function r2(x) { return Math.round((n(x) + Number.EPSILON) * 100) / 100; }
  function ar(x) { try { return (Math.round(n(x) * 100) / 100).toLocaleString('ar-EG'); } catch (e) { return String(Math.round(n(x))); } }
  function money(x) { try { return fmt(x); } catch (e) { return ar(x) + ' ج'; } }
  function pct(x) { return ar(Math.round(n(x) * 10) / 10) + '%'; }
  function esc2(s) { try { return esc(s); } catch (e) { return String(s == null ? '' : s); } }
  function g(id) { return document.getElementById(id); }
  function sum(a, fn) { var t = 0; (a || []).forEach(function (x) { t += fn(x); }); return t; }
  function sodTs(ts) { try { return typeof sod === 'function' ? sod(ts) : (function(){ var d=new Date(ts); d.setHours(0,0,0,0); return d.getTime(); })(); } catch(e){ var d=new Date(ts); d.setHours(0,0,0,0); return d.getTime(); } }
  function tlType(t) { try { return (typeof TL !== 'undefined' && TL[t]) ? TL[t] : (t || 'عملية'); } catch (e) { return t || 'عملية'; } }
  function sgnOf(x) { try { return typeof sgn === 'function' ? sgn(x) : ((x && (x.type === 'wd' || x.type === 'trin')) ? 1 : -1); } catch (e) { return (x && (x.type === 'wd' || x.type === 'trin')) ? 1 : -1; } }
  function nameOf(pid) { try { return pid && typeof epn === 'function' ? (epn(pid) || pid) : (pid || ''); } catch (e) { return pid || ''; } }
  function infoOf(pid) { try { return typeof epInfo === 'function' ? epInfo(pid) : { bal: 0, credit: 0, net: 0, pending: 0, pendIn: 0, pendOut: 0, due: null, open: [] }; } catch (e) { return { bal: 0, credit: 0, net: 0, pending: 0, pendIn: 0, pendOut: 0, due: null, open: [] }; } }

  function range() { var now = Date.now(); if (RANGE === 0) return { a: 0, b: now + 1, label: 'الكل' }; return { a: now - RANGE * DAY, b: now + 1, label: 'آخر ' + RANGE + ' يوم' }; }
  function inR(x, a, b) { var d = n(x && x.date); return d >= a && d < b; }
  function pts(a, b) { return (S.pt || []).filter(function (x) { return x && inR(x, a, b); }); }
  function profitPT(x) { return n(x.fee) - n(x.cost); }
  function amtPT(x) { return n(x.amt); }
  function isPending(x) { return !!(x && x.pend && !x.credit); }
  function isCredit(x) { return !!(x && x.credit); }
  function isRealized(x) { return !isPending(x) && !isCredit(x) && x.pm !== 'transfer' && x.type !== 'trin' && x.type !== 'tout'; }
  function personKey(x) { if (x && x.pid) return 'p:' + x.pid; var ref = String((x && (x.ref || x.name || x.cust)) || '').trim(); if (ref) return 'r:' + ref.toLowerCase(); return 'u:__unknown__'; }
  function personName(x) { if (x && x.pid) return nameOf(x.pid) || x.pid; var ref = String((x && (x.ref || x.name || x.cust)) || '').trim(); return ref || 'غير محدد'; }

  function aggPersons(list) {
    var map = {};
    list.forEach(function (x) {
      var k = personKey(x);
      if (!map[k]) map[k] = { key: k, pid: x.pid || '', name: personName(x), n: 0, amt: 0, fee: 0, cost: 0, profit: 0, pending: 0, credit: 0, last: 0, types: {} };
      var o = map[k]; o.n++; o.amt += amtPT(x); o.fee += n(x.fee); o.cost += n(x.cost); o.profit += profitPT(x);
      if (isPending(x)) o.pending += amtPT(x) + n(x.fee);
      if (isCredit(x)) o.credit += amtPT(x) + n(x.fee);
      o.last = Math.max(o.last, n(x.date));
      var t = x.type || 'other'; o.types[t] = (o.types[t] || 0) + 1;
      if (x.pid && !o.pid) { o.pid = x.pid; o.name = nameOf(x.pid) || o.name; }
    });
    return Object.keys(map).map(function (k) { var o = map[k]; o.margin = o.amt > 0 ? (o.profit / o.amt * 100) : 0; o.per1k = o.amt > 0 ? (o.profit / o.amt * 1000) : 0; o.kinds = Object.keys(o.types).length; return o; });
  }

  function prevRange(a, b) { var len = b - a; return { a: a - len, b: a }; }
  function kpiCard(title, value, sub, tone, icon) {
    return '<div class="card" style="border-top:3px solid ' + (tone || '#0f766e') + ';min-width:150px">' +
      '<div class="row" style="justify-content:space-between;align-items:center"><small style="color:var(--mut)">' + esc2(title) + '</small><span style="font-size:18px">' + (icon||'') + '</span></div>' +
      '<b style="display:block;font-size:22px;margin-top:6px;color:' + (tone || 'inherit') + '">' + value + '</b>' +
      (sub ? '<div class="mut" style="font-size:11px;margin-top:4px;line-height:1.5">' + sub + '</div>' : '') + '</div>';
  }
  function section(no, title, sub, body) {
    return '<div class="card" style="border-right:4px solid #0f766e">' +
      '<div class="row" style="justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap">' +
      '<div><b style="font-size:15px"><span style="background:#0f766e;color:#fff;border-radius:8px;padding:2px 8px;font-size:11px;margin-left:6px">' + no + '</span>' + esc2(title) + '</b>' +
      (sub ? '<div class="mut" style="font-size:11px;margin-top:4px">' + esc2(sub) + '</div>' : '') + '</div></div>' +
      '<div style="margin-top:10px">' + body + '</div></div>';
  }
  function table(headers, rows, empty) {
    if (!rows.length) return '<div class="mut" style="padding:10px 0">📭 ' + esc2(empty || 'لا توجد بيانات') + '</div>';
    return '<div class="tw"><table><thead><tr>' + headers.map(function (h) { return '<th>' + h + '</th>'; }).join('') + '</tr></thead><tbody>' + rows.join('') + '</tbody></table></div>';
  }
  function barRows(items, valueFn, labelFn, colorFn, fmtFn) {
    var max = 1; items.forEach(function (it) { max = Math.max(max, Math.abs(valueFn(it))); });
    return items.map(function (it) {
      var v = valueFn(it), w = Math.max(3, Math.round(Math.abs(v) / max * 100));
      var col = colorFn ? colorFn(it, v) : (v >= 0 ? '#10b981' : '#ef4444');
      return '<div style="margin:8px 0"><div class="row" style="justify-content:space-between;gap:8px"><span style="font-size:12px">' + labelFn(it) + '</span><b style="font-size:12px;color:' + col + '">' + (fmtFn ? fmtFn(it, v) : money(v)) + '</b></div>' +
        '<div style="background:#e5e7eb;border-radius:999px;height:10px;overflow:hidden"><div style="width:' + w + '%;height:100%;background:linear-gradient(90deg,' + col + ',' + col + 'cc);border-radius:999px"></div></div></div>';
    }).join('');
  }
  function donut(items, labelFn, valueFn, colorFn) {
    var total = sum(items, valueFn); if (total <= 0) return '<div class="mut">لا توجد بيانات</div>';
    var cx=60, cy=60, r=46, sw=16, off=0, circ=2*Math.PI*r;
    var segs = items.map(function(it,i){
      var v=Math.max(0,valueFn(it)); var dash=(v/total)*circ; var seg='<circle cx="'+cx+'" cy="'+cy+'" r="'+r+'" fill="none" stroke="'+(colorFn?colorFn(it,i):COLORS[i%COLORS.length])+'" stroke-width="'+sw+'" stroke-dasharray="'+dash.toFixed(2)+' '+(circ-dash).toFixed(2)+'" stroke-dashoffset="'+(-off).toFixed(2)+'" transform="rotate(-90 '+cx+' '+cy+')"></circle>';
      off+=dash; return seg;
    }).join('');
    var legend = items.slice(0,6).map(function(it,i){
      var v=valueFn(it); var p=total>0?v/total*100:0;
      return '<div class="row" style="gap:6px;align-items:center;margin:4px 0"><span style="width:10px;height:10px;border-radius:3px;background:'+(colorFn?colorFn(it,i):COLORS[i%COLORS.length])+';display:inline-block"></span><span style="font-size:11px;flex:1">'+esc2(labelFn(it))+'</span><b style="font-size:11px">'+pct(p)+'</b></div>';
    }).join('');
    return '<div class="row" style="gap:14px;align-items:center;flex-wrap:wrap"><svg width="120" height="120" viewBox="0 0 120 120">'+segs+'<text x="60" y="58" text-anchor="middle" font-size="10" fill="#6b7280">الإجمالي</text><text x="60" y="74" text-anchor="middle" font-size="11" font-weight="700" fill="#111827">'+ar(total)+'</text></svg><div style="flex:1;min-width:160px">'+legend+'</div></div>';
  }
  function lineChart(points, labelFn, valueFn, color) {
    if (!points.length) return '<div class="mut">لا توجد بيانات</div>';
    var W=520,H=180,pad={l:40,r:12,t:12,b:28}; var iw=W-pad.l-pad.r, ih=H-pad.t-pad.b;
    var vals=points.map(valueFn); var max=Math.max.apply(null,vals.concat([1])); var min=Math.min.apply(null,vals.concat([0]));
    if (max===min){ max=min+1; }
    function x(i){ return pad.l + (points.length===1?iw/2:(i*(iw/(points.length-1)))); }
    function y(v){ return pad.t + ih - ((v-min)/(max-min))*ih; }
    var path=''; var area=''; vals.forEach(function(v,i){ var px=x(i).toFixed(1), py=y(v).toFixed(1); path += (i===0?'M':'L')+px+','+py; area += (i===0?'M':'L')+px+','+py; });
    var last=vals.length-1; area += 'L'+x(last).toFixed(1)+','+(pad.t+ih).toFixed(1)+' L'+x(0).toFixed(1)+','+(pad.t+ih).toFixed(1)+' Z';
    var dots=vals.map(function(v,i){ return '<circle cx="'+x(i).toFixed(1)+'" cy="'+y(v).toFixed(1)+'" r="3" fill="'+(color||'#0f766e')+'"></circle>'; }).join('');
    var labels=points.map(function(p,i){ if(points.length>12 && i%2!==0 && i!==points.length-1) return ''; return '<text x="'+x(i).toFixed(1)+'" y="'+(H-6)+'" text-anchor="middle" font-size="10" fill="#6b7280">'+esc2(labelFn(p))+'</text>'; }).join('');
    var grid=[0,0.25,0.5,0.75,1].map(function(t){ var gv=min+(max-min)*t; var yy=y(gv); return '<line x1="'+pad.l+'" y1="'+yy.toFixed(1)+'" x2="'+(W-pad.r)+'" y2="'+yy.toFixed(1)+'" stroke="#e5e7eb" stroke-dasharray="3 3"/><text x="'+(pad.l-4)+'" y="'+(yy+3).toFixed(1)+'" text-anchor="end" font-size="9" fill="#9ca3af">'+ar(Math.round(gv))+'</text>'; }).join('');
    return '<div style="overflow:auto"><svg width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'" style="max-width:100%;height:auto;display:block">'+grid+'<path d="'+area+'" fill="'+(color||'#0f766e')+'" fill-opacity="0.10"></path><path d="'+path+'" fill="none" stroke="'+(color||'#0f766e')+'" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"></path>'+dots+labels+'</svg></div>';
  }
  function heatGrid(dayNames, hours, getVal) {
    // hours shown 8-23 (typical) but include all present; we'll show 8..23
    var hs=[]; for(var h=8;h<=23;h++) hs.push(h);
    var max=1; dayNames.forEach(function(_,di){ hs.forEach(function(h){ max=Math.max(max, getVal(di,h)); }); });
    var cell=18,gap=2,left=52,top=18,W=left+hs.length*(cell+gap)+4,H=top+dayNames.length*(cell+gap)+4;
    var rects=''; dayNames.forEach(function(name,di){
      rects += '<text x="'+(left-4)+'" y="'+(top+di*(cell+gap)+13)+'" text-anchor="end" font-size="9" fill="#6b7280">'+esc2(name.slice(0,3))+'</text>';
      hs.forEach(function(h,hi){
        var v=getVal(di,h); var alpha = v<=0?0.05:(0.15+0.85*(v/max));
        rects += '<rect x="'+(left+hi*(cell+gap))+'" y="'+(top+di*(cell+gap))+'" width="'+cell+'" height="'+cell+'" rx="4" fill="#0f766e" fill-opacity="'+alpha.toFixed(2)+'"><title>'+esc2(name)+' '+h+':00 = '+ar(v)+'</title></rect>';
        if(v>0) rects += '<text x="'+(left+hi*(cell+gap)+cell/2)+'" y="'+(top+di*(cell+gap)+12)+'" text-anchor="middle" font-size="7" fill="'+(alpha>0.55?'#fff':'#065f46')+'">'+ar(v)+'</text>';
      });
    });
    var xlabels = hs.map(function(h,hi){ return hi%2===0?'<text x="'+(left+hi*(cell+gap)+cell/2)+'" y="10" text-anchor="middle" font-size="8" fill="#9ca3af">'+h+'</text>':''; }).join('');
    return '<div style="overflow:auto"><svg width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'" style="max-width:100%;height:auto;display:block">'+xlabels+rects+'</svg></div>';
  }
  function meter(label, used, limit, tone) {
    if (!(limit>0)) return '<div style="margin:6px 0"><div class="row" style="justify-content:space-between"><span style="font-size:12px">'+esc2(label)+'</span><span class="mut" style="font-size:11px">لا يوجد حد</span></div><div style="background:#e5e7eb;border-radius:999px;height:10px;overflow:hidden"><div style="width:0%;height:100%"></div></div></div>';
    var p = Math.min(100, (used/limit)*100); var col = p>=90?'#ef4444':p>=70?'#f59e0b':'#10b981';
    return '<div style="margin:8px 0"><div class="row" style="justify-content:space-between;gap:8px"><span style="font-size:12px">'+esc2(label)+'</span><b style="font-size:11px;color:'+col+'">'+pct(p)+' ('+money(used)+' / '+money(limit)+')</b></div><div style="background:#e5e7eb;border-radius:999px;height:10px;overflow:hidden"><div style="width:'+Math.max(2,p)+'%;height:100%;background:'+col+';border-radius:999px"></div></div></div>';
  }
  var COLORS = ['#0f766e','#2563eb','#f59e0b','#ef4444','#8b5cf6','#06b6d4','#84cc16','#f97316','#64748b','#ec4899'];

  function personCell(o) {
    var nm = esc2(o.name || 'غير محدد');
    var meta = o.pid ? 'حساب مسجل' : 'من المرجع/بدون حساب';
    return '<div><b>' + nm + '</b><div class="mut" style="font-size:10px">' + meta + '</div></div>';
  }
  function dt(ts) { try { return ts ? new Date(ts).toLocaleDateString('ar-EG') : '—'; } catch(e){ return '—'; } }
  function ageDays(due, now) { return due ? Math.max(0, Math.floor((now - n(due)) / DAY)) : null; }

  function build() {
    var R = range(); var P = prevRange(R.a, R.b); var now = Date.now();
    var cur = pts(R.a, R.b); var prev = pts(P.a, P.b);
    var persons = aggPersons(cur); var prevPersons = aggPersons(prev);
    var byPrev = {}; prevPersons.forEach(function (p) { byPrev[p.key] = p; });

    var totalAmt = sum(cur, amtPT);
    var totalProfit = sum(cur, profitPT);
    var totalFee = sum(cur, function (x) { return n(x.fee); });
    var totalCost = sum(cur, function (x) { return n(x.cost); });
    var prevProfit = sum(prev, profitPT);
    var pendingList = cur.filter(isPending);
    var pendingAmt = sum(pendingList, function (x) { return amtPT(x) + n(x.fee); });
    var creditAmt = sum(cur.filter(isCredit), function (x) { return amtPT(x) + n(x.fee); });

    var top10 = persons.slice().sort(function (a, b) { return b.profit - a.profit; }).slice(0, 10);
    var worst10 = persons.filter(function (p) { return p.n > 0; }).slice().sort(function (a, b) { return a.profit - b.profit; }).slice(0, 10);
    var topTotal = sum(top10, function (p) { return Math.max(0, p.profit); });

    var sortedProfit = persons.filter(function (p) { return p.profit > 0; }).sort(function (a, b) { return b.profit - a.profit; });
    var profitPos = sum(sortedProfit, function (p) { return p.profit; });
    var cum = 0, count80 = 0, found80 = false;
    sortedProfit.forEach(function (p) { if (profitPos <= 0) return; cum += p.profit; if (!found80) { count80++; if (cum / profitPos >= 0.8) found80 = true; } });
    var top1Share = profitPos > 0 && sortedProfit.length ? (sortedProfit[0].profit / profitPos * 100) : 0;

    var beforeSet = {}; (S.pt || []).forEach(function (x) { if (x && n(x.date) < R.a) beforeSet[personKey(x)] = true; });
    var newCount = 0, retCount = 0, newProfit = 0, retProfit = 0;
    persons.forEach(function (p) { if (beforeSet[p.key]) { retCount++; retProfit += p.profit; } else { newCount++; newProfit += p.profit; } });
    var retRate = (newCount + retCount) > 0 ? retCount / (newCount + retCount) * 100 : 0;

    var epAll = (S.ep || []).map(function (x) { var inf = infoOf(x.id); return { id: x.id, name: x.name || '—', phone: x.phone || '', inf: inf }; });
    var dueList = epAll.filter(function (p) { return n(p.inf.net) > 0 || n(p.inf.pendIn) > 0 || n(p.inf.pending) > 0; })
      .sort(function (a, b) { return (n(b.inf.net) + n(b.inf.pendIn) + n(b.inf.pending)) - (n(a.inf.net) + n(a.inf.pendIn) + n(a.inf.pending)); }).slice(0, 10);
    var totalDue = sum(epAll, function (p) { return Math.max(0, n(p.inf.net)); });
    var totalPendEP = sum(epAll, function (p) { return n(p.inf.pending) + n(p.inf.pendIn) + n(p.inf.pendOut); });

    var riskList = epAll.map(function (p) {
      var per = persons.find(function (x) { return x.pid === p.id; });
      return { name: p.name, pid: p.id, profit: per ? per.profit : 0, exposure: Math.max(0, n(p.inf.net)) + n(p.inf.pending) + n(p.inf.pendIn), due: p.inf.due, open: (p.inf.open || []).length };
    }).filter(function (p) { return p.profit > 0 && p.exposure > 0; }).sort(function (a, b) { return (b.exposure + b.profit) - (a.exposure + a.profit); }).slice(0, 10);

    var paidMovs = [];
    (S.epp || []).forEach(function (x) { if (x && x.pid) paidMovs.push({ pid: x.pid, t: n(x.date) }); });
    (S.epm || []).forEach(function (x) { if (x && x.pid && x.type === 'in' && !x.pending) paidMovs.push({ pid: x.pid, t: n(x.date) }); });
    var dsoSamples = [];
    epAll.forEach(function (p) {
      var lastDebt = 0;
      (S.pt || []).forEach(function (x) { if (x && x.pid === p.id && x.credit) lastDebt = Math.max(lastDebt, n(x.date)); });
      (S.epd || []).forEach(function (x) { if (x && x.pid === p.id && n(x.amt) > 0) lastDebt = Math.max(lastDebt, n(x.date)); });
      var lastPay = 0; paidMovs.forEach(function (x) { if (x.pid === p.id) lastPay = Math.max(lastPay, x.t); });
      if (lastDebt && lastPay && lastPay >= lastDebt) dsoSamples.push((lastPay - lastDebt) / DAY);
    });
    var avgDso = dsoSamples.length ? (sum(dsoSamples, function (x) { return x; }) / dsoSamples.length) : null;

    var providers = (typeof PV !== 'undefined' && PV && PV.length) ? PV : Array.from(new Set((S.pt || []).map(function(x){return x && x.prov;}).filter(Boolean)));
    var walRows = providers.map(function (v) {
      var bal = 0; try { bal = typeof wal === 'function' ? n(wal(v)) : 0; } catch (e) { bal = 0; }
      var lim = (S.wlim && S.wlim[v]) || {};
      var usedD = sum((S.pt || []).filter(function (x) { return x && x.prov === v && n(x.date) >= sodTs(now); }), function (x) { return n(x.amt); });
      var d = new Date(); var ms = new Date(d.getFullYear(), d.getMonth(), 1).getTime();
      var usedM = sum((S.pt || []).filter(function (x) { return x && x.prov === v && n(x.date) >= ms; }), function (x) { return n(x.amt); });
      return { v: v, bal: bal, dLim: n(lim.d), mLim: n(lim.m), usedD: usedD, usedM: usedM };
    });

    var byType = {}; cur.forEach(function (x) { var t = x.type || 'other'; if (!byType[t]) byType[t] = { type: t, n: 0, amt: 0, profit: 0, fee: 0, cost: 0 }; var o = byType[t]; o.n++; o.amt += amtPT(x); o.profit += profitPT(x); o.fee += n(x.fee); o.cost += n(x.cost); });
    var typeRows = Object.keys(byType).map(function (k) { var o = byType[k]; o.margin = o.amt > 0 ? o.profit / o.amt * 100 : 0; return o; }).sort(function (a, b) { return b.profit - a.profit; });

    var byProv = {}; cur.forEach(function (x) { var p = x.prov || 'غير محدد'; if (!byProv[p]) byProv[p] = { prov: p, n: 0, amt: 0, profit: 0, fee: 0, cost: 0 }; var o = byProv[p]; o.n++; o.amt += amtPT(x); o.profit += profitPT(x); o.fee += n(x.fee); o.cost += n(x.cost); });
    var provRows = Object.keys(byProv).map(function (k) { var o = byProv[k]; o.margin = o.amt > 0 ? o.profit / o.amt * 100 : 0; return o; }).sort(function (a, b) { return b.profit - a.profit; });

    var months = [];
    for (var i = 5; i >= 0; i--) {
      var dtm = new Date(); dtm.setDate(1); dtm.setHours(0,0,0,0); dtm.setMonth(dtm.getMonth() - i);
      var ma = dtm.getTime(); var mb = new Date(dtm.getFullYear(), dtm.getMonth() + 1, 1).getTime();
      var list = (S.pt || []).filter(function (x) { return x && n(x.date) >= ma && n(x.date) < mb; });
      months.push({ label: dtm.toLocaleDateString('ar-EG', { month: 'short' }), fee: sum(list, function (x) { return n(x.fee); }), cost: sum(list, function (x) { return n(x.cost); }), profit: sum(list, profitPT), amt: sum(list, amtPT), n: list.length });
    }

    var dayNames = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
    var heat = {}; var maxHeat = 0;
    cur.forEach(function (x) { var d = new Date(n(x.date)); var k = d.getDay() + '-' + d.getHours(); heat[k] = (heat[k] || 0) + 1; if (heat[k] > maxHeat) maxHeat = heat[k]; });
    var peak = { day: '—', hour: '—', n: 0 };
    Object.keys(heat).forEach(function (k) { if (heat[k] > peak.n) { var p = k.split('-'); peak = { day: dayNames[+p[0]] || '—', hour: p[1] + ':00', n: heat[k] }; } });
    var dayAgg = dayNames.map(function (nm, di) { var list = cur.filter(function (x) { return new Date(n(x.date)).getDay() === di; }); return { name: nm, n: list.length, profit: sum(list, profitPT), amt: sum(list, amtPT) }; });

    var rateRows = provRows.map(function (p) {
      var actual = p.amt > 0 ? (p.fee / p.amt * 100) : 0;
      var target = 0; try { target = n((S.rt || {})[p.prov]); } catch (e) { target = 0; }
      return { prov: p.prov, actual: actual, target: target, amt: p.amt, fee: p.fee, profit: p.profit };
    }).sort(function (a, b) { return b.amt - a.amt; });

    var pendingOld = pendingList.slice().sort(function (a, b) { return n(a.date) - n(b.date); }).slice(0, 10);

    var wr = (S.wr || []).slice().sort(function (a, b) { return n(b.date) - n(a.date); });
    var wrByProv = {}; wr.filter(function (x) { return inR(x, R.a, R.b) || RANGE === 0; }).forEach(function (x) { var p = x.prov || 'غير محدد'; if (!wrByProv[p]) wrByProv[p] = { prov: p, n: 0, diff: 0, shortage: 0, excess: 0, last: 0 }; var o = wrByProv[p]; o.n++; o.diff += n(x.diff); if (n(x.diff) < 0) o.shortage += n(x.diff); if (n(x.diff) > 0) o.excess += n(x.diff); o.last = Math.max(o.last, n(x.date)); });
    var wrRows = Object.keys(wrByProv).map(function (k) { return wrByProv[k]; }).sort(function (a, b) { return Math.abs(b.shortage) - Math.abs(a.shortage); });

    var one = 0, multi = 0;
    persons.forEach(function (p) { if (p.kinds <= 1) one++; else multi++; });
    var crossRows = [
      { name: 'سحب فقط (wd)', n: persons.filter(function (p) { return p.kinds === 1 && p.types.wd; }).length },
      { name: 'إيداع فقط (dep)', n: persons.filter(function (p) { return p.kinds === 1 && p.types.dep; }).length },
      { name: 'فواتير فقط (bill)', n: persons.filter(function (p) { return p.kinds === 1 && p.types.bill; }).length },
      { name: 'متعدد الخدمات (Cross-sell)', n: multi }
    ];

    var bigToday = (S.pt || []).filter(function (x) { return x && n(x.date) >= sodTs(now); }).sort(function (a, b) { return amtPT(b) - amtPT(a); }).slice(0, 5);
    var lowFee = cur.filter(function (x) { return amtPT(x) > 0 && (n(x.fee) / amtPT(x) * 100) < 0.3; }).sort(function (a, b) { return (n(a.fee) / Math.max(1, amtPT(a))) - (n(b.fee) / Math.max(1, amtPT(b))); }).slice(0, 5);

    var avgFeeRate = totalAmt > 0 ? (totalFee / totalAmt * 100) : 0;
    var avgCostRate = totalAmt > 0 ? (totalCost / totalAmt * 100) : 0;
    var marginRate = totalAmt > 0 ? (totalProfit / totalAmt * 100) : 0;

    var html = '';
    html += '<div class="card" style="background:linear-gradient(135deg,rgba(15,118,110,.10),rgba(37,99,235,.06));border:1px solid rgba(15,118,110,.15)">' +
      '<div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">' +
      '<div><b style="font-size:18px">📊 لوحة CFO لعملاء الدفع الإلكتروني</b><div class="mut" style="font-size:12px;margin-top:4px">20 تحليل بصري — مين بيربحك، مين بيخسرك، ومين ماسك فلوسك (تحويل/سحب/إيداع/فواتير).</div></div>' +
      '<span class="mut" style="font-size:12px">Magd ERP v2.0.0</span></div>' +
      '<div class="full" style="margin-top:10px;display:flex;gap:6px;flex-wrap:wrap">' +
      [7,30,90,0].map(function (v) { var lbl = v === 0 ? 'الكل' : 'آخر ' + v + ' يوم'; return '<button class="btn ' + (RANGE === v ? '' : 'g') + ' sm" id="epR' + v + '">' + lbl + '</button>'; }).join('') +
      '<button class="btn g sm" id="epCsv">⬇️ CSV</button></div></div>';

    // 20 Executive
    html += section(20, 'الملخص التنفيذي CFO', R.label,
      '<div class="kpi2">' +
      kpiCard('صافي ربح الدفع', money(totalProfit), 'عمولة ' + money(totalFee) + ' - تكلفة ' + money(totalCost), totalProfit >= 0 ? '#10b981' : '#ef4444', totalProfit>=0?'📈':'📉') +
      kpiCard('حجم الحركة', money(totalAmt), ar(cur.length) + ' عملية', '#2563eb', '💳') +
      kpiCard('هامش العمولة', pct(marginRate), 'فعلي ' + pct(avgFeeRate) + ' من الحركة', marginRate >= 0.5 ? '#10b981' : '#f59e0b', '⚖️') +
      kpiCard('معلق/آجل بالفترة', money(pendingAmt + creditAmt), 'معلق ' + money(pendingAmt) + ' · آجل ' + money(creditAmt), (pendingAmt + creditAmt) > 0 ? '#f59e0b' : '#10b981', '⏳') +
      kpiCard('مستحقات مفتوحة (كل الوقت)', money(totalDue), 'معلق EP ' + money(totalPendEP), totalDue > 0 ? '#ef4444' : '#10b981', '🧾') +
      kpiCard('تركّز أعلى عميل', pct(top1Share), 'أعلى عميل = ' + (sortedProfit[0] ? esc2(sortedProfit[0].name) : '—'), top1Share > 40 ? '#ef4444' : '#10b981', '🎯') +
      '</div>' +
      '<div class="mut" style="font-size:11px;margin-top:8px;padding:8px;background:#f8fafc;border-radius:8px">مقارنة نفس الفترة السابقة: صافي الربح كان <b>' + money(prevProfit) + '</b> (' + (prevProfit === 0 ? 'لا توجد مقارنة' : ((totalProfit - prevProfit) >= 0 ? '▲ تحسن ' : '▼ تراجع ') + pct(Math.abs((totalProfit - prevProfit) / Math.max(1, Math.abs(prevProfit)) * 100))) + ').</div>');

    // 1 top 10
    html += section(1, 'أفضل 10 عملاء ربحًا', 'صافي = عمولة - تكلفة (الأخضر = مكسب)',
      barRows(top10, function (p) { return p.profit; }, function (p) { return esc2(p.name) + ' <small class="mut">(' + ar(p.n) + ' عملية)</small>'; }, function(p,v){return v>=0?'#10b981':'#ef4444';}, function(p,v){ return money(v) + ' <small class="mut">هامش ' + pct(p.margin) + '</small>'; }) +
      '<div class="mut" style="font-size:11px;margin-top:6px">إجمالي ربح أعلى 10: <b class="ok">' + money(topTotal) + '</b> من ' + money(totalProfit) + '.</div>');

    // 2 worst 10
    html += section(2, 'أسوأ 10 عملاء (خسارة/هامش ضعيف)', 'راجع التسعير أو الحد الأدنى',
      barRows(worst10.slice().reverse(), function(p){return p.profit;}, function(p){return esc2(p.name);}, function(p,v){return v<0?'#ef4444':(p.margin<0.3?'#f59e0b':'#10b981');}, function(p,v){return money(v);}) +
      table(['العميل','عمليات','حركة','صافي','هامش%','قرار'], worst10.map(function (p) {
        var action = p.profit < 0 ? '🔴 خسارة — ارفع العمولة/أوقف' : (p.margin < 0.3 ? '🟡 هامش ضعيف — راجع السعر' : '🟢 مقبول');
        return '<tr><td>' + personCell(p) + '</td><td>' + ar(p.n) + '</td><td>' + money(p.amt) + '</td><td class="' + (p.profit < 0 ? 'bad' : 'warn') + '">' + money(p.profit) + '</td><td>' + pct(p.margin) + '</td><td style="font-size:11px">' + esc2(action) + '</td></tr>';
      }), 'لا توجد بيانات'));

    // 3 matrix
    var matrixRows = persons.slice().sort(function (a,b){ return b.amt-a.amt; }).slice(0,12).map(function (p) {
      var quad = (p.amt >= (totalAmt / Math.max(1,persons.length)) && p.profit >= 0) ? (p.margin >= marginRate ? '⭐ نجم' : '🐄 حجم بلا هامش') : (p.profit >= 0 ? '✅ صغير مربح' : '⚠️ خطر');
      var col = quad.indexOf('خطر')>-1?'#ef4444':quad.indexOf('بلا هامش')>-1?'#f59e0b':'#10b981';
      return '<tr><td>' + personCell(p) + '</td><td>' + money(p.amt) + '</td><td class="' + (p.profit>=0?'ok':'bad') + '">' + money(p.profit) + '</td><td>' + ar(p.n) + '</td><td>' + pct(p.margin) + '</td><td><span style="background:'+col+'22;color:'+col+';padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700">' + quad + '</span></td></tr>';
    });
    html += section(3, 'مصفوفة العميل (حجم × ربح)', 'يكشف “كبير لكن مش مكسب”', table(['العميل','حجم الحركة','صافي الربح','عدد العمليات','هامش%','التصنيف'], matrixRows, 'لا توجد بيانات'));

    // 4 per 1k
    var per1kRows = persons.filter(function(p){return p.amt>0;}).slice().sort(function(a,b){return b.per1k-a.per1k;}).slice(0,10).map(function(p){
      return '<tr><td>' + personCell(p) + '</td><td>' + money(p.amt) + '</td><td class="' + (p.profit>=0?'ok':'bad') + '">' + money(p.profit) + '</td><td><b>' + ar(r2(p.per1k)) + ' ج</b></td></tr>';
    });
    html += section(4, 'ربحية كل 1000 جنيه حركة', 'مقارنة عادلة بين العملاء', table(['العميل','الحركة','صافي الربح','ربح/1000ج'], per1kRows, 'لا توجد بيانات'));

    // 5 Pareto
    var paretoBars = sortedProfit.slice(0, 10).map(function (p) { var share = profitPos > 0 ? p.profit / profitPos * 100 : 0; return { name: p.name, profit: p.profit, share: share }; });
    var paretoSvg = (function(){
      if(!paretoBars.length) return '';
      var W=520,H=180,pad={l:35,r:20,t:10,b:30},iw=W-pad.l-pad.r,ih=H-pad.t-pad.b; var max=Math.max.apply(null,paretoBars.map(function(p){return p.profit;})); if(max<=0) max=1;
      var bw=iw/paretoBars.length*0.65; var gap=iw/paretoBars.length*0.35; var cumP=0; var path=''; var pts2=[];
      paretoBars.forEach(function(p,i){ var x=pad.l+i*(bw+gap)+gap/2; var h=(p.profit/max)*ih; var y=pad.t+ih-h; cumP+=p.share; var cx=x+bw/2; var cy=pad.t+ih-(Math.min(100,cumP)/100)*ih; pts2.push((i===0?'M':'L')+cx.toFixed(1)+','+cy.toFixed(1)); });
      var bars=paretoBars.map(function(p,i){ var x=pad.l+i*(bw+gap)+gap/2; var h=(p.profit/max)*ih; var y=pad.t+ih-h; return '<rect x="'+x.toFixed(1)+'" y="'+y.toFixed(1)+'" width="'+bw.toFixed(1)+'" height="'+Math.max(2,h).toFixed(1)+'" rx="4" fill="#0f766e" fill-opacity="0.8"><title>'+esc2(p.name)+': '+money(p.profit)+'</title></rect><text x="'+(x+bw/2).toFixed(1)+'" y="'+(H-6)+'" text-anchor="middle" font-size="8" fill="#6b7280">'+esc2(p.name.slice(0,6))+'</text>'; }).join('');
      var line='<path d="'+pts2.join(' ')+'" fill="none" stroke="#f59e0b" stroke-width="2.2"/>';
      var dots=(function(){ var cumP2=0; return paretoBars.map(function(p,i){ var x=pad.l+i*(bw+gap)+gap/2; cumP2+=p.share; var cx=x+bw/2; var cy=pad.t+ih-(Math.min(100,cumP2)/100)*ih; return '<circle cx="'+cx.toFixed(1)+'" cy="'+cy.toFixed(1)+'" r="3" fill="#f59e0b"/>'; }).join(''); })();
      return '<div style="overflow:auto"><svg width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'" style="max-width:100%;height:auto;display:block"><line x1="'+pad.l+'" y1="'+(pad.t+ih)+'" x2="'+(W-pad.r)+'" y2="'+(pad.t+ih)+'" stroke="#d1d5db"/>'+bars+line+dots+'</svg></div>';
    })();
    html += section(5, 'تركّز الربح (Pareto 80/20)', 'الأعمدة = الربح، الخط = التراكم %',
      '<div class="kpi2">' + kpiCard('عدد عملاء يحققون ~80% ربح', ar(count80 || 0), 'من أصل ' + ar(sortedProfit.length) + ' عميل مربح', '#2563eb','👥') + kpiCard('حصة أكبر عميل', pct(top1Share), sortedProfit[0] ? esc2(sortedProfit[0].name) : '—', top1Share > 40 ? '#ef4444' : '#10b981','🎯') + '</div>' + paretoSvg +
      barRows(paretoBars, function(p){return p.profit;}, function(p){return esc2(p.name) + ' <small class="mut">(' + pct(p.share) + ')</small>';}, null, function(p,v){return money(v);}));

    // 6 new vs returning
    var totalN = Math.max(1,newCount+retCount);
    html += section(6, 'عملاء جدد vs عائدين (خدمة الدفع)', 'ولاء خدمة التحويل/السحب',
      '<div class="kpi2">' + kpiCard('عملاء عائدون', ar(retCount), 'ربحهم ' + money(retProfit), '#10b981','🔁') + kpiCard('عملاء جدد', ar(newCount), 'ربحهم ' + money(newProfit), '#2563eb','✨') + kpiCard('معدل الاحتفاظ', pct(retRate), 'من عملاء الفترة لديهم عمليات سابقة', retRate >= 40 ? '#10b981' : '#f59e0b','📌') + '</div>' +
      '<div style="margin-top:10px"><div class="row" style="justify-content:space-between;font-size:12px"><span>عائدون '+ar(retCount)+'</span><span>جدد '+ar(newCount)+'</span></div><div style="height:16px;background:#e5e7eb;border-radius:999px;overflow:hidden;display:flex"><div style="width:'+(retCount/totalN*100)+'%;background:#10b981"></div><div style="width:'+(newCount/totalN*100)+'%;background:#2563eb"></div></div></div>' +
      '<div class="mut" style="font-size:11px;margin-top:6px">العميل "عائد" = له عملية قبل بداية الفترة. الاحتفاظ العالي يعني الخدمة بتبني عادة.</div>');

    // 7 due aging
    html += section(7, 'أكبر 10 مستحقات/معلّق', 'مين ماسك فلوسك',
      table(['العميل','صافي مستحق','معلّق','أقدم استحقاق','العمر','حالة'], dueList.map(function (p) {
        var d = ageDays(p.inf.due, now);
        var st = d == null ? '—' : (d > 30 ? 'خطر' : d > 7 ? 'متأخر' : 'قريب');
        var cls = d == null ? '' : (d > 30 ? 'bad' : d > 7 ? 'warn' : 'ok');
        var bg = d == null ? '#9ca3af' : (d > 30 ? '#ef4444' : d > 7 ? '#f59e0b' : '#10b981');
        return '<tr><td><b>' + esc2(p.name) + '</b></td><td class="warn">' + money(Math.max(0,n(p.inf.net))) + '</td><td>' + money(n(p.inf.pending)+n(p.inf.pendIn)+n(p.inf.pendOut)) + '</td><td>' + dt(p.inf.due) + '</td><td>' + (d == null ? '—' : ar(d) + ' يوم') + '</td><td><span style="background:'+bg+'22;color:'+bg+';padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700">' + st + '</span></td></tr>';
      }), 'لا توجد مستحقات مفتوحة 🎉'));

    // 8 risky profitable
    html += section(8, 'العميل المربح لكن خطر سيولة', 'مكسب على الورق / فلوسه محبوسة',
      table(['العميل','ربح الفترة','التعرض (مستحق+معلق)','قرار'], riskList.map(function (p) {
        return '<tr><td>' + esc2(p.name) + '</td><td class="ok">' + money(p.profit) + '</td><td class="bad">' + money(p.exposure) + '</td><td style="font-size:11px">حصّل قبل ما توسّع الحد</td></tr>';
      }), 'لا يوجد عملاء مربحين عليهم مستحقات حالياً'));

    // 9 DSO
    var dsoTone = avgDso != null && avgDso > 7 ? '#f59e0b' : '#10b981';
    html += section(9, 'سرعة السداد (DSO للدفع)', 'متوسط أيام التحصيل',
      '<div class="kpi2">' + kpiCard('متوسط أيام السداد', avgDso == null ? '—' : ar(r2(avgDso)) + ' يوم', dsoSamples.length ? ('محسوب من ' + ar(dsoSamples.length) + ' حالة سداد') : 'لا توجد عينات كافية', dsoTone,'⏱️') +
      kpiCard('إجمالي مستحق مفتوح', money(totalDue), 'كل مدينو الدفع', totalDue>0?'#ef4444':'#10b981','🧾') + kpiCard('معلّق (حركة/عمليات)', money(totalPendEP), 'يحتاج تأكيد/إقفال', totalPendEP>0?'#f59e0b':'#10b981','⏳') + '</div>');

    // 10 wallet limits
    html += section(10, 'حدود المحافظ واستخدامها', 'منع رفض العمليات قبل الذروة',
      (walRows.length ? walRows.map(function(w){
        return '<div style="padding:8px 0;border-bottom:1px dashed #e5e7eb"><div class="row" style="justify-content:space-between;gap:8px;flex-wrap:wrap"><b>'+esc2(w.v)+'</b><span class="mut" style="font-size:12px">الرصيد: '+money(w.bal)+'</span></div>' +
          meter('استخدام اليوم', w.usedD, w.dLim) + meter('استخدام الشهر', w.usedM, w.mLim) + '</div>';
      }).join('') : '<div class="mut">لا توجد محافظ</div>'));

    // 11 type
    html += section(11, 'الربح حسب نوع العملية', 'سحب/إيداع/فواتير/تحويل',
      '<div class="row" style="gap:12px;flex-wrap:wrap;align-items:flex-start"><div style="flex:1;min-width:220px">' + donut(typeRows, function(t){return tlType(t.type);}, function(t){return Math.max(0,t.amt);}, function(t,i){return COLORS[i%COLORS.length];}) + '</div><div style="flex:2;min-width:260px">' + barRows(typeRows, function(t){return t.profit;}, function(t){return esc2(tlType(t.type));}) + '</div></div>' +
      table(['النوع','عدد','حركة','عمولة','تكلفة','صافي','هامش%'], typeRows.map(function (t) {
        return '<tr><td>' + esc2(tlType(t.type)) + '</td><td>' + ar(t.n) + '</td><td>' + money(t.amt) + '</td><td>' + money(t.fee) + '</td><td>' + money(t.cost) + '</td><td class="' + (t.profit>=0?'ok':'bad') + '">' + money(t.profit) + '</td><td>' + pct(t.margin) + '</td></tr>';
      }), 'لا توجد عمليات'));

    // 12 provider
    html += section(12, 'الربح حسب المزود/المحفظة', 'حجم vs صافي',
      '<div class="row" style="gap:12px;flex-wrap:wrap;align-items:flex-start"><div style="flex:1;min-width:220px">' + donut(provRows, function(p){return p.prov;}, function(p){return Math.max(0,p.amt);}, function(p,i){return COLORS[i%COLORS.length];}) + '</div><div style="flex:2;min-width:260px">' + barRows(provRows, function(p){return p.profit;}, function(p){return esc2(p.prov);}) + '</div></div>' +
      table(['المزود','عدد','حركة','عمولة','تكلفة','صافي','هامش%'], provRows.map(function (p) {
        return '<tr><td>' + esc2(p.prov) + '</td><td>' + ar(p.n) + '</td><td>' + money(p.amt) + '</td><td>' + money(p.fee) + '</td><td>' + money(p.cost) + '</td><td class="' + (p.profit>=0?'ok':'bad') + '">' + money(p.profit) + '</td><td>' + pct(p.margin) + '</td></tr>';
      }), 'لا توجد بيانات'));

    // 13 trend
    html += section(13, 'اتجاه خدمة الدفع (آخر 6 أشهر)', 'خط صافي الربح الشهري',
      lineChart(months, function(m){return m.label;}, function(m){return m.profit;}, '#0f766e') +
      table(['الشهر','عمليات','حركة','عمولة','تكلفة','صافي'], months.map(function(m){ return '<tr><td>'+esc2(m.label)+'</td><td>'+ar(m.n)+'</td><td>'+money(m.amt)+'</td><td>'+money(m.fee)+'</td><td>'+money(m.cost)+'</td><td class="'+(m.profit>=0?'ok':'bad')+'">'+money(m.profit)+'</td></tr>'; }), '') +
      '<div class="mut" style="font-size:11px;margin-top:6px">لو الحركة بتكبر والصافي ثابت: راجع تكلفة/عمولة المزود.</div>');

    // 14 peak
    html += section(14, 'ذروة العمليات (ساعة/يوم)', 'تجهيز سيولة وموظف',
      '<div class="kpi2">' + kpiCard('وقت الذروة', peak.hour, peak.day + ' · ' + ar(peak.n) + ' عملية', '#2563eb','🔥') + kpiCard('أقوى يوم ربحًا', (dayAgg.slice().sort(function(a,b){return b.profit-a.profit;})[0]||{}).name || '—', money((dayAgg.slice().sort(function(a,b){return b.profit-a.profit;})[0]||{}).profit || 0), '#10b981','💰') + '</div>' +
      '<div style="margin-top:8px"><b style="font-size:12px">خريطة الذروة (اليوم × الساعة)</b>' + heatGrid(dayNames, null, function(di,h){ return heat[di+'-'+h] || 0; }) + '</div>' +
      table(['اليوم','عدد العمليات','حركة','صافي'], dayAgg.map(function(d){ return '<tr><td>' + esc2(d.name) + '</td><td>' + ar(d.n) + '</td><td>' + money(d.amt) + '</td><td class="' + (d.profit>=0?'ok':'bad') + '">' + money(d.profit) + '</td></tr>'; }), ''));

    // 15 fee rate
    html += section(15, 'معدل العمولة الفعلي vs المستهدف', 'كشف تسعير أقل من المطلوب',
      (rateRows.map(function(r){
        var diff = r.target > 0 ? (r.actual - r.target) : null;
        var maxv = Math.max(r.actual, r.target || 0, 1);
        var aw = Math.max(2, r.actual/maxv*100); var tw = r.target>0?Math.max(2,r.target/maxv*100):0;
        var col = diff==null?'#64748b':(diff < -0.05 ? '#ef4444' : diff > 0.05 ? '#10b981' : '#0f766e');
        return '<div style="margin:10px 0"><div class="row" style="justify-content:space-between;gap:8px"><b style="font-size:12px">'+esc2(r.prov)+'</b><span style="font-size:11px;color:'+col+'">فعلي '+pct(r.actual)+(r.target?' / هدف '+pct(r.target):' / لا هدف')+(diff==null?'':' ('+(diff>0?'+':'')+pct(diff)+')')+'</span></div>' +
          '<div style="background:#e5e7eb;border-radius:999px;height:10px;overflow:hidden;margin-top:4px"><div style="width:'+aw+'%;height:100%;background:'+col+';border-radius:999px"></div></div>' +
          (r.target?'<div style="background:#e5e7eb;border-radius:999px;height:5px;overflow:hidden;margin-top:3px"><div style="width:'+tw+'%;height:100%;background:#94a3b8;border-radius:999px"></div></div><div class="mut" style="font-size:10px">الشريط الرمادي = الهدف</div>':'') + '</div>';
      }).join('') || '<div class="mut">لا توجد بيانات</div>') +
      table(['المزود','فعلي %','مستهدف %','حركة','عمولة','فرق'], rateRows.map(function(r){
        var diff = r.target > 0 ? (r.actual - r.target) : null;
        var cls = diff == null ? '' : (diff < -0.05 ? 'bad' : diff > 0.05 ? 'ok' : '');
        return '<tr><td>' + esc2(r.prov) + '</td><td>' + pct(r.actual) + '</td><td>' + (r.target ? pct(r.target) : '<span class="mut">غير محدد</span>') + '</td><td>' + money(r.amt) + '</td><td>' + money(r.fee) + '</td><td class="' + cls + '">' + (diff == null ? '—' : ((diff>0?'+':'') + pct(diff))) + '</td></tr>';
      }), 'لا توجد بيانات'));

    // 16 pending
    html += section(16, 'العمليات المعلّقة وتأثيرها', 'إقفال يومي يمنع فجوة الدرج',
      '<div class="kpi2">' + kpiCard('معلّق بالفترة', money(pendingAmt), ar(pendingList.length) + ' عملية', pendingAmt>0?'#f59e0b':'#10b981','⏳') + kpiCard('معلّق قديم (+2 يوم)', ar(pendingOld.length), 'راجعها الآن', pendingOld.length?'#ef4444':'#10b981','🚨') + '</div>' +
      table(['التاريخ','العميل/مرجع','مزود','نوع','مبلغ','العمر'], pendingOld.map(function(x){
        var age = Math.floor((now-n(x.date))/DAY);
        return '<tr><td>' + dt(x.date) + '</td><td>' + esc2(personName(x)) + '</td><td>' + esc2(x.prov||'') + '</td><td>' + esc2(tlType(x.type)) + '</td><td>' + money(amtPT(x)+n(x.fee)) + '</td><td class="' + (age>3?'bad':'warn') + '">' + ar(age) + ' يوم</td></tr>';
      }), 'لا توجد عمليات معلّقة قديمة ✅'));

    // 17 reconciliation
    html += section(17, 'فروقات تسوية المحافظ', 'عجز متكرر = مشكلة إجراء',
      barRows(wrRows, function(w){return w.diff;}, function(w){return esc2(w.prov);}, function(w,v){return v<0?'#ef4444':(v>0?'#f59e0b':'#10b981');}, function(w,v){return money(v);}) +
      table(['المحفظة','عدد التسويات','إجمالي الفرق','عجز','زيادة','آخر تسوية'], wrRows.map(function(w){
        return '<tr><td>' + esc2(w.prov) + '</td><td>' + ar(w.n) + '</td><td class="' + (w.diff<0?'bad':w.diff>0?'warn':'ok') + '">' + money(w.diff) + '</td><td class="bad">' + money(w.shortage) + '</td><td class="ok">' + money(w.excess) + '</td><td>' + dt(w.last) + '</td></tr>';
      }), 'لا توجد تسويات في الفترة/السجل'));

    // 18 cross-sell
    html += section(18, 'تشتت خدمات العميل (Cross-sell)', 'مين يستخدم خدمة واحدة فقط',
      '<div class="row" style="gap:12px;flex-wrap:wrap;align-items:flex-start"><div style="flex:1;min-width:220px">' + donut(crossRows, function(x){return x.name;}, function(x){return x.n;}, function(x,i){return ['#2563eb','#0f766e','#f59e0b','#10b981'][i%4];}) + '</div><div style="flex:2;min-width:260px">' + barRows(crossRows, function(x){return x.n;}, function(x){return esc2(x.name);}, function(x,v){ return x.name.indexOf('متعدد')>-1 ? '#10b981':'#2563eb'; }, function(x,v){ return ar(v) + ' عميل'; }) + '</div></div>' +
      '<div class="mut" style="font-size:11px;margin-top:6px">العملاء متعددو الخدمات أعلى ولاءً. اعرض الخدمة الناقصة على عملاء الخدمة الواحدة.</div>');

    // 19 watchlist
    html += section(19, 'قائمة مراقبة سريعة (Watchlist)', 'مراجعة يومية',
      '<div class="row" style="gap:12px;flex-wrap:wrap"><div style="flex:1;min-width:260px"><b style="font-size:13px">أكبر 5 عمليات اليوم</b>' +
      table(['عميل/مرجع','نوع','مبلغ','صافي'], bigToday.map(function(x){ return '<tr><td>' + esc2(personName(x)) + '</td><td>' + esc2(tlType(x.type)) + '</td><td>' + money(amtPT(x)) + '</td><td class="' + (profitPT(x)>=0?'ok':'bad') + '">' + money(profitPT(x)) + '</td></tr>'; }), 'لا عمليات اليوم') + '</div>' +
      '<div style="flex:1;min-width:260px"><b style="font-size:13px">عمليات بعمولة منخفضة (&lt;0.3%)</b>' +
      table(['عميل/مرجع','مبلغ','عمولة','%'], lowFee.map(function(x){ var rate = amtPT(x)>0 ? n(x.fee)/amtPT(x)*100 : 0; return '<tr><td>' + esc2(personName(x)) + '</td><td>' + money(amtPT(x)) + '</td><td>' + money(n(x.fee)) + '</td><td class="warn">' + pct(rate) + '</td></tr>'; }), 'لا يوجد') + '</div></div>');

    return html;
  }

  function exportCsv() {
    var R = range(); var cur = pts(R.a, R.b); var persons = aggPersons(cur).sort(function(a,b){return b.profit-a.profit;});
    var lines = ['العميل,معرف,عدد العمليات,حجم الحركة,العمولة,التكلفة,صافي الربح,هامش%,ربح لكل 1000,معلق,آجل,آخر عملية'];
    persons.forEach(function(p){
      lines.push([p.name,p.pid,p.n,r2(p.amt),r2(p.fee),r2(p.cost),r2(p.profit),r2(p.margin),r2(p.per1k),r2(p.pending),r2(p.credit),dt(p.last)].map(function(v){ var s=String(v==null?'':v); if(/^[=+\-@\t\r]/.test(s)) s="'"+s; return '"'+s.replace(/"/g,'""')+'"'; }).join(','));
    });
    var blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    if (window.MDX && window.MDX.downloadBlob) { window.MDX.downloadBlob(blob, 'magd-epay-cfo-' + RANGE + 'd.csv'); return; }
    var u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = 'magd-epay-cfo-' + RANGE + 'd.csv'; document.body.appendChild(a); a.click(); setTimeout(function(){try{URL.revokeObjectURL(u);a.remove();}catch(e){}},1200);
  }

  function bind() {
    [7,30,90,0].forEach(function(v){ var b=g('epR'+v); if(b) b.onclick=function(){ RANGE=v; try{render();}catch(e){} }; });
    var c=g('epCsv'); if(c) c.onclick=exportCsv;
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
  try { window.mdxEpay = { aggPersons: aggPersons, range: function(){return range();} }; } catch (e) {}
})();

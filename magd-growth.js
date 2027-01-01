/* ============================================================
   Magd ERP v2.1.0 — magd-growth.js
   مركز النمو والتحليل (50 اقتراح/مؤشر تنفيذي).
   قراءة فقط للبيانات + حفظ إعدادات أهداف بسيطة داخل S.mgdGrowthCfg.
   ============================================================ */
(function () {
  'use strict';
  if (typeof S === 'undefined' || typeof TL2 === 'undefined') return;
  var DAY=86400000, RANGE=30;
  function n(x){var v=+x;return isFinite(v)?v:0}
  function r2(x){return Math.round((n(x)+Number.EPSILON)*100)/100}
  function ar(x){try{return (Math.round(n(x)*100)/100).toLocaleString('en-US')}catch(e){return String(Math.round(n(x)))}}
  function money(x){try{return fmt(x)}catch(e){return ar(x)+' ج'}}
  function pct(x){return ar(Math.round(n(x)*10)/10)+'%'}
  function esc2(s){try{return esc(s)}catch(e){return String(s==null?'':s)}}
  function g(id){return document.getElementById(id)}
  function sum(a,fn){var t=0;(a||[]).forEach(function(x){t+=fn(x)});return t}
  function sodTs(ts){try{return typeof sod==='function'?sod(ts):(function(){var d=new Date(ts);d.setHours(0,0,0,0);return d.getTime()})();}catch(e){var d=new Date(ts);d.setHours(0,0,0,0);return d.getTime()}}
  function now(){return Date.now()}
  function cfg(){S.mgdGrowthCfg=S.mgdGrowthCfg&&typeof S.mgdGrowthCfg==='object'?S.mgdGrowthCfg:{}; var c=S.mgdGrowthCfg;
    if(c.dailyProfitTarget==null)c.dailyProfitTarget=500; if(c.minFeePct==null)c.minFeePct=0.3; if(c.maxDueDays==null)c.maxDueDays=7;
    if(c.reorderDays==null)c.reorderDays=14; if(c.dormantDays==null)c.dormantDays=30; if(c.maxExpenseRatio==null)c.maxExpenseRatio=35;
    if(c.creditLimit==null)c.creditLimit=5000; if(c.cashCoverDays==null)c.cashCoverDays=7; if(c.targetMargin==null)c.targetMargin=10;
    return c;
  }
  function saveCfg(patch){var c=cfg(); Object.keys(patch||{}).forEach(function(k){c[k]=n(patch[k])}); S.mgdGrowthCfg=c; try{save()}catch(e){} }
  function range(){if(typeof window!=='undefined'&&window.mdxTime&&typeof window.mdxTime.bounds==='function'){var mt=window.mdxTime.bounds('growth');RANGE=mt.isAll?0:mt.days;return {a:mt.a,b:mt.b,label:mt.label};}var t=now(); if(RANGE===0) return {a:0,b:t+1,label:'الكل'}; return {a:t-RANGE*DAY,b:t+1,label:'آخر '+RANGE+' يوم'} }
  function inR(d,a,b){d=n(d); return d>=a && d<b}
  function inRangeObj(x,a,b){return x&&inR(x.date,a,b)}
  function sales(a,b){return (S.sales||[]).filter(function(x){return inRangeObj(x,a,b)})}
  function expenses(a,b){return (S.expenses||[]).filter(function(x){return inRangeObj(x,a,b)})}
  function pts(a,b){return (S.pt||[]).filter(function(x){return inRangeObj(x,a,b)})}
  function epProfit(x){return n(x.fee)-n(x.cost)}
  function saleProfit(x){return n(x.qty)*(n(x.price)-n(x.cost))}
  function saleRev(x){return n(x.qty)*n(x.price)}
  function nameOf(pid){try{return pid&&typeof epn==='function'?(epn(pid)||pid):(pid||'')}catch(e){return pid||''}}
  function epInfoSafe(pid){try{return typeof epInfo==='function'?epInfo(pid):{net:0,pending:0,pendIn:0,pendOut:0,due:null,open:[]}}catch(e){return {net:0,pending:0,pendIn:0,pendOut:0,due:null,open:[]}}}
  function personKey(x){if(x&&x.pid) return 'p:'+x.pid; var ref=String((x&&(x.ref||x.name||x.cust||x.customer))||'').trim(); return ref?('r:'+ref.toLowerCase()):'u:__unknown__'}
  function personName(x){if(x&&x.pid) return nameOf(x.pid)||x.pid; var ref=String((x&&(x.ref||x.name||x.cust||x.customer))||'').trim(); return ref||'غير محدد'}
  function fmtDate(ts){try{return ts?new Date(ts).toLocaleDateString('en-GB'):'—'}catch(e){return '—'}}
  function daysAgo(ts){return Math.floor((now()-n(ts))/DAY)}
  function status(ok,warn){return ok?'ok':(warn?'warn':'bad')}
  function badge(st,txt){var col=st==='ok'?'#10b981':st==='warn'?'#f59e0b':'#ef4444'; return '<span style="background:'+col+'22;color:'+col+';padding:3px 8px;border-radius:999px;font-size:11px;font-weight:700;white-space:nowrap">'+esc2(txt)+'</span>'}
  function card(no,title,metric,why,action,st,stTxt){return '<div class="card" style="border-right:4px solid '+(st==='ok'?'#10b981':st==='warn'?'#f59e0b':'#ef4444')+'">'
    +'<div class="row" style="justify-content:space-between;gap:8px;align-items:flex-start;flex-wrap:wrap"><div style="flex:1;min-width:220px"><b style="font-size:14px"><span style="background:#111827;color:#fff;border-radius:8px;padding:2px 7px;font-size:10px;margin-left:6px">'+no+'</span>'+esc2(title)+'</b>'
    +'<div style="margin-top:6px;font-size:13px">'+metric+'</div>'
    +'<div class="mut" style="font-size:11px;margin-top:6px;line-height:1.7"><b>ليه:</b> '+esc2(why)+'</div>'
    +'<div style="font-size:11px;margin-top:4px;line-height:1.7"><b>إجراء:</b> '+esc2(action)+'</div></div>'
    +'<div>'+badge(st,stTxt)+'</div></div></div>'}
  function topN(arr,fn,N){return arr.slice().sort(function(a,b){return fn(b)-fn(a)}).slice(0,N)}
  function lowN(arr,fn,N){return arr.slice().sort(function(a,b){return fn(a)-fn(b)}).slice(0,N)}
  function uniq(arr){return Array.from(new Set(arr))}
  function groupBy(arr,keyFn){var m={}; arr.forEach(function(x){var k=keyFn(x); if(!m[k]) m[k]=[]; m[k].push(x)}); return m}
  function avg(arr){return arr.length?sum(arr,function(x){return x})/arr.length:0}

  function build(){
    var R=range(), a=R.a,b=R.b, C=cfg();
    var SLS=sales(a,b), prev=sales(a-(b-a),a);
    var EX=expenses(a,b), prevEX=expenses(a-(b-a),a);
    var PT=pts(a,b), prevPT=pts(a-(b-a),a);
    var today0=sodTs(now());
    var SLS_T=sales(today0, today0+DAY), PT_T=pts(today0,today0+DAY), EX_T=expenses(today0,today0+DAY);

    var rev=sum(SLS,saleRev), cost=sum(SLS,function(x){return n(x.qty)*n(x.cost)});
    var gross=rev-cost; var exSum=sum(EX,function(x){return n(x.amt)});
    var epFee=sum(PT,function(x){return n(x.fee)}), epCost=sum(PT,function(x){return n(x.cost)}), epNet=epFee-epCost;
    var net=gross+epNet-exSum;
    var revPrev=sum(prev,saleRev)-sum(prev,function(x){return n(x.qty)*n(x.cost)}) + sum(prevPT,epProfit) - sum(prevEX,function(x){return n(x.amt)});

    var dayProfit=sum(SLS_T,saleProfit)+sum(PT_T,epProfit)-sum(EX_T,function(x){return n(x.amt)});
    var remTarget=n(C.dailyProfitTarget)-dayProfit;

    // product aggregates
    var pMap={}; SLS.forEach(function(x){var id=x.id||x.pid||x.name||'unknown'; if(!pMap[id]) pMap[id]={id:id,name:x.name||x.id||'منتج',qty:0,rev:0,cost:0,profit:0,last:0}; var p=pMap[id]; p.qty+=n(x.qty); p.rev+=saleRev(x); p.cost+=n(x.qty)*n(x.cost); p.profit+=saleProfit(x); p.last=Math.max(p.last,n(x.date)); if(x.name) p.name=x.name; });
    var pArr=Object.keys(pMap).map(function(k){var p=pMap[k]; p.margin=p.rev>0?p.profit/p.rev*100:0; return p});
    var topProfitProd=topN(pArr,function(p){return p.profit},10);
    var topQtyProd=topN(pArr,function(p){return p.qty},10);
    var weakProd=pArr.filter(function(p){return p.qty>0 && p.margin < n(C.targetMargin)}).sort(function(a,b){return (b.qty-a.qty)||(a.margin-b.margin)}).slice(0,10);

    // inventory
    var prods=(S.products||[]);
    var stockouts=prods.filter(function(p){return n(p.qty)<=0});
    var lowStock=prods.filter(function(p){return n(p.qty)>0 && n(p.qty)<=n(p.min||p.reorder||5)});
    // stock velocity
    var sold30={}; sales(now()-30*DAY,now()+1).forEach(function(x){var id=x.id||x.pid||x.name; if(!id) return; sold30[id]=(sold30[id]||0)+n(x.qty)});
    var daysCover=prods.map(function(p){var id=p.id||p.name; var v=n(sold30[id])/30; return {name:p.name||p.id,qty:n(p.qty),v:v,days:v>0?n(p.qty)/v:9999, value:n(p.qty)*n(p.cost||p.price||0)};});
    var willOut=daysCover.filter(function(x){return x.v>0 && x.days<=7 && x.qty>0}).sort(function(a,b){return a.days-b.days}).slice(0,10);
    var deadStock=prods.filter(function(p){var id=p.id||p.name; return n(p.qty)>0 && !sold30[id]}).slice(0,10);
    var frozenValue=sum(deadStock,function(p){return n(p.qty)*n(p.cost||p.price||0)});

    // customers / EP
    var epMap={}; PT.forEach(function(x){var k=personKey(x); if(!epMap[k]) epMap[k]={key:k,pid:x.pid||'',name:personName(x),n:0,amt:0,profit:0,fee:0,last:0}; var o=epMap[k]; o.n++; o.amt+=n(x.amt); o.profit+=epProfit(x); o.fee+=n(x.fee); o.last=Math.max(o.last,n(x.date)); if(x.pid&&!o.pid){o.pid=x.pid;o.name=nameOf(x.pid)||o.name;}});
    var epArr=Object.keys(epMap).map(function(k){return epMap[k]});
    var topEp=topN(epArr,function(x){return x.profit},5);
    var worstEp=epArr.filter(function(x){return x.profit<0 || (x.amt>0 && (x.profit/x.amt*100)<n(C.minFeePct))}).sort(function(a,b){return a.profit-b.profit}).slice(0,8);
    var lowFeeTx=PT.filter(function(x){return n(x.amt)>0 && (n(x.fee)/n(x.amt)*100)<n(C.minFeePct)}).slice(0,10);

    var epAll=(S.ep||[]).map(function(e){var inf=epInfoSafe(e.id); return {id:e.id,name:e.name||'—',net:n(inf.net),pending:n(inf.pending)+n(inf.pendIn)+n(inf.pendOut),due:inf.due,open:(inf.open||[]).length}});
    var dueTotal=sum(epAll,function(x){return Math.max(0,x.net)});
    var pendingTotal=sum(epAll,function(x){return x.pending});
    var overdue=epAll.filter(function(x){return x.net>0 && x.due && n(x.due) < now()}).sort(function(a,b){return n(a.due)-n(b.due)}).slice(0,10);
    var creditRisk=epAll.filter(function(x){return Math.max(0,x.net)+x.pending>n(C.creditLimit)}).slice(0,10);

    // wallets
    var providers=(typeof PV!=='undefined'&&PV&&PV.length)?PV:uniq((S.pt||[]).map(function(x){return x&&x.prov}).filter(Boolean));
    var walRows=providers.map(function(v){var bal=0; try{bal=typeof wal==='function'?n(wal(v)):0}catch(e){bal=0} var lim=(S.wlim&&S.wlim[v])||{}; var usedD=sum((S.pt||[]).filter(function(x){return x&&x.prov===v&&n(x.date)>=sodTs(now())}),function(x){return n(x.amt)}); var d=new Date(); var ms=new Date(d.getFullYear(),d.getMonth(),1).getTime(); var usedM=sum((S.pt||[]).filter(function(x){return x&&x.prov===v&&n(x.date)>=ms}),function(x){return n(x.amt)}); return {v:v,bal:bal,dLim:n(lim.d||lim.ld),mLim:n(lim.m||lim.lm),usedD:usedD,usedM:usedM}});
    var nearLimit=walRows.filter(function(w){return (w.dLim>0&&w.usedD/w.dLim>=0.8)||(w.mLim>0&&w.usedM/w.mLim>=0.8)});

    // cash/expenses
    var cashIn=rev + sum(PT.filter(function(x){return !x.pend}), function(x){return n(x.fee)}) ; // rough
    var expenseRatio=(gross+epNet)>0 ? (exSum/(gross+epNet)*100) : 0;
    var avgDailyExp = sum(expenses(now()-30*DAY,now()+1),function(x){return n(x.amt)})/30;
    var cashCover = avgDailyExp>0 ? (sum(walRows,function(w){return w.bal})/avgDailyExp) : 999;

    // dormant customers (sales/ep)
    var lastSeen={}; (S.sales||[]).forEach(function(x){var k=String(x.cust||x.customer||x.cname||'').trim(); if(k) lastSeen['s:'+k]=Math.max(lastSeen['s:'+k]||0,n(x.date));});
    (S.pt||[]).forEach(function(x){var k=personKey(x); lastSeen[k]=Math.max(lastSeen[k]||0,n(x.date));});
    var dormant=Object.keys(lastSeen).map(function(k){return {k:k,last:lastSeen[k],days:daysAgo(lastSeen[k])}}).filter(function(x){return x.days>=n(C.dormantDays)}).sort(function(a,b){return b.days-a.days}).slice(0,10);

    // reconciliation
    var wr=(S.wr||[]).filter(function(x){return inR(x.date,a,b)||RANGE===0});
    var wrDiff=sum(wr,function(x){return n(x.diff)}), wrShort=sum(wr.filter(function(x){return n(x.diff)<0}),function(x){return n(x.diff)});

    // peak hour
    var byHour={}; PT_T.forEach(function(x){var h=new Date(n(x.date)).getHours(); byHour[h]=(byHour[h]||0)+n(x.amt)}); var peakH=Object.keys(byHour).sort(function(a,b){return byHour[b]-byHour[a]})[0];

    // alerts summary
    var alerts=[];
    if(remTarget>0) alerts.push('باقي '+money(remTarget)+' لتحقيق هدف ربح اليوم');
    if(nearLimit.length) alerts.push(nearLimit.length+' محفظة قرب الحد');
    if(overdue.length) alerts.push(overdue.length+' عميل متأخر/مستحق');
    if(willOut.length) alerts.push(willOut.length+' صنف قرب النفاد');

    var html='';
    html += '<div class="card" style="background:linear-gradient(135deg,rgba(15,118,110,.10),rgba(37,99,235,.06));border:1px solid rgba(15,118,110,.15)">';
    html += '<div class="row" style="justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><div><b style="font-size:18px">🚀 مركز النمو والتحليل (50 قرار)</b><div class="mut" style="font-size:12px;margin-top:4px">تنفيذي + مالي + مخزون + عملاء + توسع — مبني على بياناتك الحالية.</div></div><span class="mut" style="font-size:12px">Magd ERP v2.1.0</span></div>';
    html += '<div style="margin-top:10px">' + ((typeof window!=='undefined'&&window.mdxTime)?window.mdxTime.barHtml('growth',{compact:true}):'') + '<div class="full" style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap">' + ((typeof window!=='undefined'&&window.mdxTime)?'':[7,30,90,0].map(function(v){var lbl=v===0?'الكل':'آخر '+v+' يوم'; return '<button class="btn '+(RANGE===v?'':'g')+' sm" id="grR'+v+'">'+lbl+'</button>';}).join('')) + '<button class="btn g sm" id="grCsv">⬇️ CSV</button></div></div>';
    html += '<div class="kpi2" style="margin-top:10px">';
    html += kpi('صافي الفترة', money(net), (net>=revPrev?'▲ أفضل من الفترة السابقة':'▼ أقل من الفترة السابقة'), net>=0?'#10b981':'#ef4444');
    html += kpi('ربح اليوم', money(dayProfit), 'الهدف '+money(C.dailyProfitTarget)+' / متبقي '+money(Math.max(0,remTarget)), dayProfit>=n(C.dailyProfitTarget)?'#10b981':'#f59e0b');
    html += kpi('مستحقات مفتوحة', money(dueTotal), 'معلّق '+money(pendingTotal), dueTotal>0?'#ef4444':'#10b981');
    html += kpi('تنبيهات الآن', ar(alerts.length), alerts.slice(0,2).join(' · ')||'لا توجد تنبيهات حرجة', alerts.length?'#f59e0b':'#10b981');
    html += '</div></div>';

    html += '<div class="card"><b>⚙️ أهداف سريعة (تُحفظ محليًا)</b><div class="mut" style="font-size:11px;margin-top:4px">غيّر الأرقام ثم اضغط حفظ لتخصيص التنبيهات.</div>';
    html += '<div class="full" style="margin-top:8px;display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px">';
    html += inp('هدف ربح يومي','g_daily',C.dailyProfitTarget);
    html += inp('أقل هامش/عمولة %','g_fee',C.minFeePct);
    html += inp('حد ائتمان عميل دفع','g_credit',C.creditLimit);
    html += inp('حد مصروف/مجمل ربح %','g_expr',C.maxExpenseRatio);
    html += inp('أيام خطر النفاد','g_reorder',C.reorderDays);
    html += inp('أيام عميل نائم','g_dormant',C.dormantDays);
    html += '</div><div style="margin-top:8px"><button class="btn sm" id="grSaveCfg">حفظ الأهداف</button></div></div>';

    // build 50 cards
    var items=[];
    // A 1-10
    items.push([1,'هدف يومي صافي ربح', '<b>'+money(dayProfit)+'</b> من هدف <b>'+money(C.dailyProfitTarget)+'</b> — المتبقي: <b class="'+(remTarget<=0?'ok':'warn')+'">'+money(Math.max(0,remTarget))+'</b>', 'متابعة الهدف يوميًا ترفع الانضباط وتكشف التراجع مبكرًا.', 'راجع المبيعات/العمولات والمصروف قبل الإغلاق.', remTarget<=0?'ok':'warn', remTarget<=0?'متحقق':'تحت الهدف']);
    var lowMarginSales = SLS.filter(function(x){var r=saleRev(x); var m=r>0?saleProfit(x)/r*100:0; return r>0 && m < n(C.targetMargin)});
    items.push([2,'تنبيه هامش منخفض وقت البيع', 'عدد عمليات البيع بهامش أقل من '+pct(C.targetMargin)+': <b class="'+(lowMarginSales.length?'warn':'ok')+'">'+ar(lowMarginSales.length)+'</b>', 'بيع بحجم مع هامش ضعيف يرفع التعب ولا يرفع الربح.', 'ارفع السعر/راجع التكلفة أو ضع حد أدنى للهامش.', lowMarginSales.length? 'warn':'ok', lowMarginSales.length?'يحتاج مراجعة':'ممتاز']);
    items.push([3,'أفضل 10 منتجات ربحًا', topProfitProd.slice(0,3).map(function(p){return esc2(p.name)+' ('+money(p.profit)+')'}).join('، ') || 'لا بيانات', 'الأكثر مبيعًا ليس دائمًا الأكثر ربحًا.', 'أبرز المنتجات الأعلى ربحًا في الواجهة والعروض.', topProfitProd.length?'ok':'warn', topProfitProd.length?'متاح':'لا بيانات']);
    items.push([4,'منتجات تتباع ومش بتكسب', weakProd.length? ('<b class="warn">'+ar(weakProd.length)+'</b> منتج بهامش ضعيف: '+weakProd.slice(0,3).map(function(p){return esc2(p.name)+' '+pct(p.margin)}).join('، ')) : 'لا يوجد', 'الهامش الضعيف يستنزف وقت ومخزون.', 'أعد التسعير أو استبدل المنتج.', weakProd.length?'warn':'ok', weakProd.length?'راجع':'سليم']);
    var pairMap={}; // simple basket by same day+customer name
    var byCustDay=groupBy(SLS.filter(function(x){return x.customer||x.cust}), function(x){return String(x.customer||x.cust)+'|'+sodTs(x.date)});
    Object.keys(byCustDay).forEach(function(k){var names=uniq(byCustDay[k].map(function(x){return x.name}).filter(Boolean)); names.sort(); for(var i=0;i<names.length;i++) for(var j=i+1;j<names.length;j++){ var kk=names[i]+' + '+names[j]; pairMap[kk]=(pairMap[kk]||0)+1; }});
    var pairs=Object.keys(pairMap).map(function(k){return {k:k,c:pairMap[k]}}).sort(function(a,b){return b.c-a.c}).slice(0,5);
    items.push([5,'سلة مقترحة (Bundling)', pairs.length? pairs.map(function(p){return esc2(p.k)+' ×'+ar(p.c)}).join('<br>') : 'لا توجد بيانات كافية (تحتاج اسم عميل في البيع)', 'المنتجات التي تُشترى معًا ترفع قيمة الفاتورة.', 'اعمل عرض باقة/اقتراح تلقائي.', pairs.length?'ok':'warn', pairs.length?'فرصة جاهزة':'اجمع بيانات']);
    var staleCost=prods.filter(function(p){var d=n(p.costDate||p.lastCostDate||p.updated); return d && daysAgo(d)>30 && sold30[p.id||p.name]});
    items.push([6,'تنبيه سعر تكلفة قديم', staleCost.length? '<b class="warn">'+ar(staleCost.length)+'</b> منتج متحرك بتكلفة قديمة' : 'لا يوجد', 'تكلفة قديمة = حساب ربح وهمي.', 'حدّث تكلفة الأصناف المتحركة.', staleCost.length?'warn':'ok', staleCost.length?'حدّث':'محدث']);
    items.push([7,'حد أدنى للعمولة (دفع إلكتروني)', 'عمليات تحت '+pct(C.minFeePct)+': <b class="'+(lowFeeTx.length?'warn':'ok')+'">'+ar(lowFeeTx.length)+'</b> عملية', 'عمليات برسوم قليلة قد تكون خسارة بعد التكلفة.', 'ضع حد أدنى عمولة أو ارفض التسعير الخاطئ.', lowFeeTx.length?'warn':'ok', lowFeeTx.length?'راجع':'مضبوط']);
    items.push([8,'Watchlist صباحي', 'مستحقات: '+money(dueTotal)+' · معلّق: '+money(pendingTotal)+' · محافظ قرب الحد: '+ar(nearLimit.length)+' · أصناف قرب النفاد: '+ar(willOut.length), 'مراجعة 2 دقيقة صباحًا تمنع مشاكل اليوم.', 'ابدأ اليوم بهذه القائمة قبل التشغيل.', (dueTotal>0||pendingTotal>0||nearLimit.length||willOut.length)?'warn':'ok', (dueTotal>0||pendingTotal.length||nearLimit.length)?'انتباه':'هادئ']);
    items.push([9,'قائمة تحصيل اليوم', overdue.length? overdue.map(function(x){return esc2(x.name)+' ('+money(x.net)+')'}).slice(0,5).join('<br>') : 'لا يوجد متأخرات واضحة', 'التحصيل المتأخر يقتل السيولة.', 'اتصل/واتساب للأقدم أولًا وسجّل وعد سداد.', overdue.length?'bad':'ok', overdue.length?ar(overdue.length)+' متأخر':'تمام']);
    var pendingToday=sum(PT_T.filter(function(x){return !!x.pend && !x.credit}), function(x){return n(x.amt)+n(x.fee)});
    items.push([10,'إغلاق يومي (Daily Close)', 'ربح اليوم '+money(dayProfit)+' · معلّق اليوم '+money(pendingToday)+' · مصروف اليوم '+money(sum(EX_T,function(x){return n(x.amt)})), 'الإغلاق اليومي يكشف الفجوات مبكرًا.', 'سجّل الكاش الفعلي وأقفل المعلق وسوِّ المحافظ.', pendingToday>0?'warn':'ok', pendingToday>0?'معلّق مفتوح':'جاهز']);

    // B 11-20
    items.push([11,'تسعير ذكي حسب شريحة المبلغ', 'متوسط العمولة الفعلية: '+pct(rev? (epFee/sum(PT,function(x){return n(x.amt)||0})*100):0)+' (الفترة)', 'عمولة ثابتة على مبالغ كبيرة تقلل الهامش.', 'ضع شرائح (حتى 1000/5000/أكثر) وحد أدنى.', 'warn','يحتاج جدول شرائح']);
    var byType={}; PT.forEach(function(x){var k=x.type||'other'; if(!byType[k]) byType[k]={n:0,profit:0,amt:0}; byType[k].n++; byType[k].profit+=epProfit(x); byType[k].amt+=n(x.amt);});
    var weakType=Object.keys(byType).map(function(k){return {k:k,v:byType[k]}}).sort(function(a,b){return a.v.profit-b.v.profit})[0];
    items.push([12,'ربحية حسب نوع الخدمة/الموظف', weakType? ('أضعف نوع: <b>'+esc2((typeof TL!=='undefined'&&TL[weakType.k])||weakType.k)+'</b> صافي '+money(weakType.v.profit)) : 'لا بيانات', 'نوع خدمة منخفض الهامش يستهلك وقت الفريق.', 'ارفع سعر النوع الضعيف أو قلل اعتماده.', (weakType&&weakType.v.profit<0)?'bad':'warn', 'راجع التسعير']);
    var abnormal=PT.filter(function(x){return n(x.amt)>0 && (n(x.fee)===0 || (n(x.fee)/n(x.amt)*100)<0.1 || n(x.amt)>50000)});
    items.push([13,'كشف عمليات شاذة', abnormal.length? '<b class="warn">'+ar(abnormal.length)+'</b> عملية تحتاج مراجعة (عمولة صفر/منخفضة/مبلغ كبير)' : 'لا شذوذ واضح', 'الأخطاء/الاستثناءات تسرب الربح.', 'راجع العمليات الكبيرة ومنخفضة العمولة.', abnormal.length?'warn':'ok', abnormal.length?'راجع':'سليم']);
    items.push([14,'حد ائتمان لكل عميل دفع', creditRisk.length? creditRisk.slice(0,5).map(function(x){return esc2(x.name)+' ('+money(Math.max(0,x.net)+x.pending)+')'}).join('<br>') : 'لا تجاوز واضح', 'الائتمان المفتوح يحبس الكاش.', 'فعّل حد '+money(C.creditLimit)+' وأوقف الآجل عند التجاوز.', creditRisk.length?'bad':'ok', creditRisk.length?'تجاوز':'ملتزم']);
    items.push([15,'تقرير كاش مقفول', 'آجل '+money(dueTotal)+' + معلّق '+money(pendingTotal)+' = <b class="bad">'+money(dueTotal+pendingTotal)+'</b>', 'المال المحتجز يمنع تدوير رأس المال.', 'حصّل الآجل وأقفل المعلق يوميًا.', (dueTotal+pendingTotal)>0?'warn':'ok', (dueTotal+pendingTotal)>0?'محبوس':'حر']);
    items.push([16,'تنبيه ذروة السيولة', 'ذروة ساعات الدفع اليوم: '+(peakH!=null?(peakH+':00'):'—')+' · محافظ قرب الحد: '+ar(nearLimit.length), 'نفاد رصيد/حد وقت الذروة يضيع عمليات.', 'جهّز سيولة قبل الذروة ووزّع على المحافظ.', nearLimit.length?'warn':'ok', nearLimit.length?'جهّز':'جاهز']);
    var byProv={}; PT.forEach(function(x){var k=x.prov||'غير محدد'; if(!byProv[k]) byProv[k]={prov:k,amt:0,profit:0,fee:0,cost:0,n:0}; var o=byProv[k]; o.n++; o.amt+=n(x.amt); o.profit+=epProfit(x); o.fee+=n(x.fee); o.cost+=n(x.cost);});
    var provArr=Object.keys(byProv).map(function(k){var o=byProv[k]; o.margin=o.amt>0?o.profit/o.amt*100:0; return o}).sort(function(a,b){return b.profit-a.profit});
    items.push([17,'مقارنة مزودين بديلة', provArr.slice(0,4).map(function(p){return esc2(p.prov)+': صافي '+money(p.profit)+' / هامش '+pct(p.margin)}).join('<br>') || 'لا بيانات', 'نفس الخدمة قد تعطي هامش أفضل عبر مزود آخر.', 'حوّل الحجم تدريجيًا للمزود الأعلى هامشًا.', provArr.length?'ok':'warn', 'قارن']);
    var targetGap=PT.filter(function(x){return n(x.amt)>0 && (n(x.fee)/n(x.amt)*100) < n(C.minFeePct)}); var lost=sum(targetGap,function(x){return (n(C.minFeePct)/100*n(x.amt))-n(x.fee)});
    items.push([18,'هدف هامش لكل نوع خدمة', 'فجوة العمولة تحت الهدف: <b class="warn">'+money(Math.max(0,lost))+'</b> (تقديري)', 'الانحراف البسيط يتراكم شهريًا.', 'اضبط هدف هامش لكل نوع وراجعه أسبوعيًا.', lost>0?'warn':'ok', lost>0?'فجوة':'ضمن الهدف']);
    items.push([19,'تحليل فقد الربح', 'ربح دفع إلكتروني فعلي: '+money(epNet)+' · عمليات منخفضة العمولة: '+ar(targetGap.length), 'معرفة سبب الفقد أهم من معرفة الرقم فقط.', 'راجع التسعير/التكلفة/العمليات المجانية.', targetGap.length?'warn':'ok', targetGap.length?'يوجد فقد':'سليم']);
    items.push([20,'تصنيف عملاء الدفع', 'نجم: '+ar(topEp.length)+' · خطر/ضعيف: '+ar(worstEp.length)+' · متجاوز حد: '+ar(creditRisk.length), 'كل شريحة لها إجراء مختلف.', 'نجم: احتفظ. ضعيف: ارفع السعر. خطر: حصّل.', (worstEp.length||creditRisk.length)?'warn':'ok', 'مصنف']);

    // C 21-30
    items.push([21,'نقطة إعادة طلب تلقائية', willOut.length? willOut.slice(0,5).map(function(x){return esc2(x.name)+' (يكفي '+ar(Math.ceil(x.days))+' يوم)'}).join('<br>') : 'لا أصناف حرجة الآن', 'النفاد = بيع ضائع وعميل ضائع.', 'اطلب الأصناف التي ستنفد خلال '+ar(C.reorderDays)+' يوم.', willOut.length?'bad':'ok', willOut.length?'اطلب':'آمن']);
    items.push([22,'كمية طلب اقتصادية مبسطة', willOut.length? willOut.slice(0,3).map(function(x){var need=Math.ceil(x.v*30 - x.qty); return esc2(x.name)+': اقترح طلب '+ar(Math.max(1,need))}).join('<br>') : 'لا حاجة حالية', 'طلب قليل يسبب نفاد، طلب كثير يجمد كاش.', 'اطلب تغطية 30 يوم للأصناف السريعة.', willOut.length?'warn':'ok', 'محسوب']);
    items.push([23,'تجميد بضاعة راكدة', deadStock.length? '<b class="warn">'+ar(deadStock.length)+'</b> صنف راكد بقيمة تقريبية '+money(frozenValue) : 'لا يوجد راكد واضح', 'الراكد = كاش مجمد.', 'اعمل خصم/باقة أو أوقف إعادة الطلب.', deadStock.length?'warn':'ok', deadStock.length?'مجمد':'سليم']);
    items.push([24,'تنبيه نفاد قبل الوقوع', lowStock.length? ar(lowStock.length)+' صنف تحت الحد الأدنى' : 'لا يوجد', 'تنبيه مبكر أرخص من نفاد مفاجئ.', 'راجع حد إعادة الطلب لكل صنف.', lowStock.length?'warn':'ok', lowStock.length?'منخفض':'جيد']);
    var discSales=SLS.filter(function(x){return n(x.disc||x.discount||0)>0});
    items.push([25,'هامش بعد خصم فعلي', discSales.length? ar(discSales.length)+' عملية بيع عليها خصم — راجع أثرها على الهامش' : 'لا خصومات مسجلة بالفترة', 'الخصم قد يأكل الربح بالكامل.', 'احسب الهامش بعد الخصم لا قبله.', discSales.length?'warn':'ok', discSales.length?'راقب':'OK']);
    var sup=(S.suppliers||S.sups||[]);
    items.push([26,'تحليل موردين', sup.length? ar(sup.length)+' مورد مسجل — قيّم سعر/تأخير/جودة' : 'لا يوجد موردون مسجلون', 'المورد يؤثر على الهامش والتوفر.', 'سجل أسعار الشراء وآخر توريد لكل مورد.', sup.length?'ok':'warn', sup.length?'موجود':'أضف موردين']);
    var abc=prods.map(function(p){return {name:p.name||p.id, value:n(p.qty)*n(p.cost||p.price||0)}}).sort(function(a,b){return b.value-a.value});
    var totalVal=sum(abc,function(x){return x.value}); var cumV=0; var Acount=0; abc.forEach(function(x){cumV+=x.value; if(totalVal>0 && cumV/totalVal<=0.8) Acount++;});
    items.push([27,'خريطة أصناف ABC', 'أصناف A (80% من القيمة): <b>'+ar(Acount||Math.min(5,abc.length))+'</b> من '+ar(abc.length), 'التحكم في A يعطي أكبر أثر.', 'جرد A أسبوعيًا، وراجع أسعارها أولًا.', abc.length?'ok':'warn', 'مصنف']);
    items.push([28,'تنبيه تذبذب تكلفة الشراء', staleCost.length? 'توجد أصناف تحتاج تحديث تكلفة/سعر' : 'لا مؤشرات قوية', 'ارتفاع التكلفة بدون تعديل سعر بيع يقتل الهامش.', 'عند أي شراء جديد حدّث التكلفة وسعر البيع.', staleCost.length?'warn':'ok', staleCost.length?'راجع':'مستقر']);
    items.push([29,'جرد دوري ذكي', 'اقترح جرد '+ar(Math.min(10,Math.max(5,topQtyProd.length)))+' أصناف عالية الحركة اليوم', 'الجرد الصغير المتكرر أدق وأسهل.', 'ابدأ بالأصناف A والأكثر مبيعًا.', 'ok','ابدأ']);
    items.push([30,'تقرير تلف/هالك/مرتجع', 'يتطلب تسجيل نوع حركة (هالك/مرتجع) — إن لم يُسجل فالقيمة غير مرئية', 'الهالك غير المسجل = ربح وهمي.', 'أضف تصنيف حركة مخزون للهالك والمرتجع.', 'warn','أضف تتبع']);

    // D 31-40
    var custSales=groupBy(SLS.filter(function(x){return x.customer||x.cust}), function(x){return String(x.customer||x.cust)});
    var custArr=Object.keys(custSales).map(function(k){var arr=custSales[k]; return {name:k,n:arr.length,rev:sum(arr,saleRev),profit:sum(arr,saleProfit),last:Math.max.apply(null,arr.map(function(x){return n(x.date)}))}});
    var topCust=topN(custArr,function(x){return x.profit},5);
    items.push([31,'شرائح عملاء RFM مبسطة', topCust.length? 'أفضل عملاء بالربح: '+topCust.slice(0,3).map(function(x){return esc2(x.name)}).join('، ') : 'بحاجة لاسم عميل في عمليات البيع', 'العميل المتكرر والمربح يستحق معاملة مختلفة.', 'قسّم العملاء: ذهب/فضي/نائم.', custArr.length?'ok':'warn', custArr.length?'متاح':'اجمع بيانات']);
    items.push([32,'عملاء نائمون', dormant.length? ar(dormant.length)+' عميل/جهة بلا نشاط منذ '+ar(C.dormantDays)+'+ يوم' : 'لا يوجد نائمون حسب المعيار', 'استعادة العميل أرخص من اكتساب جديد.', 'أرسل عرض واتساب مخصص.', dormant.length?'warn':'ok', dormant.length?'فعّل حملة':'نشط']);
    items.push([33,'أفضل 20 عميل قيمة (ربح)', topCust.length? topCust.map(function(x){return esc2(x.name)+' '+money(x.profit)}).slice(0,5).join('<br>') : 'لا بيانات', 'ركز على من يخلق ربحًا لا ضجيجًا.', 'قدّم لهم أولوية وخدمة سريعة.', topCust.length?'ok':'warn', 'تابع']);
    items.push([34,'برنامج ولاء بالشرائح', custArr.length? 'يمكن تقسيم '+ar(custArr.length)+' عميل مسجل اسمهم إلى شرائح' : 'يحتاج تسجيل أسماء العملاء بالبيع', 'الولاء يزيد التكرار.', 'ذهبي/فضي حسب الربح والتكرار.', custArr.length?'ok':'warn', 'صمم']);
    var quotes=(S.quotes||S.offers||[]);
    items.push([35,'استرداد عروض أسعار', quotes.length? ar(quotes.length)+' عرض مسجل — تابع غير المحوّل' : 'لا توجد عروض أسعار مسجلة', 'العرض غير المتابع = فرصة ضائعة.', 'تابع خلال 24 ساعة بعرض محدود.', quotes.length?'ok':'warn', quotes.length?'تابع':'فعّل']);
    items.push([36,'سبب خسارة العميل', 'لا يوجد تتبع أسباب خسارة بعد (ميزة مقترحة)', 'بدون سبب لا يوجد تحسين.', 'أضف وسم: سعر/نفاد/تأخير/جودة.', 'warn','أضف تتبع']);
    items.push([37,'Cross-sell دفع/منتجات', 'عملاء خدمة واحدة فقط: '+ar(epArr.filter(function(x){return x.n>0}).length)+' (راجع تقرير CFO للتفصيل)', 'زيادة الخدمات تزيد الولاء.', 'اعرض خدمة ناقصة/منتج مكمل.', 'ok','نفّذ']);
    items.push([38,'حملة واتساب مستهدفة بالربح', 'الأولوية: العملاء المربحين ثم النائمين', 'رسالة عامة تهدر وقت؛ المستهدفة أفضل.', 'استخدم شريحة “مربح/نائم/متأخر”.', 'ok','ابدأ']);
    items.push([39,'مؤشر رضا مبسط', 'غير مُسجل حاليًا', 'كبار العملاء يحتاجون متابعة جودة.', 'بعد كل خدمة كبيرة: تقييم 1-5.', 'warn','أضف']);
    items.push([40,'تكلفة اكتساب عميل', 'غير مُسجل مصدر/حملة بدقة', 'بدون CAC لا تعرف هل التوسع مربح.', 'سجل مصدر العميل/الحملة.', 'warn','أضف تتبع']);

    // E 41-50
    items.push([41,'توقع سيولة 14 يوم', 'تغطية نقدية تقريبية: <b>'+ar(Math.round(cashCover))+'</b> يوم (حسب متوسط مصروف 30 يوم)', 'السيولة المتوقعة تمنع الصدمة.', 'راجع تقرير السيولة + السيناريو المتشائم.', cashCover>=n(C.cashCoverDays)?'ok':'warn', cashCover>=n(C.cashCoverDays)?'آمن':'خطر']);
    items.push([42,'فلوسك عند الناس', 'مستحق+معلق = '+money(dueTotal+pendingTotal)+' ('+pct((gross+epNet)>0?(dueTotal+pendingTotal)/(gross+epNet+1)*100:0)+' من نشاط الفترة تقريبًا)', 'كلما زادت النسبة زاد الخطر.', 'حصّل وقلل الآجل.', (dueTotal+pendingTotal)>0?'warn':'ok', (dueTotal+pendingTotal)>0?'مقيد':'حر']);
    items.push([43,'سياسة تحصيل آلي', overdue.length? 'يوجد '+ar(overdue.length)+' حالة تحتاج تذكير' : 'لا متأخرات', 'التذكير المنتظم يقلل DSO.', 'تذكير قبل الاستحقاق/يوم الاستحقاق/بعد 3 أيام.', overdue.length?'warn':'ok', overdue.length?'أرسل':'جاهز']);
    items.push([44,'مصروفات كنسبة من مجمل الربح', 'النسبة الحالية: <b class="'+(expenseRatio>n(C.maxExpenseRatio)?'bad':'ok')+'">'+pct(expenseRatio)+'</b> (حد '+pct(C.maxExpenseRatio)+')', 'المصروف يأكل مجمل الربح بصمت.', 'حدد سقف أسبوعي وراجع البنود الأكبر.', expenseRatio>n(C.maxExpenseRatio)?'bad':'ok', expenseRatio>n(C.maxExpenseRatio)?'مرتفع':'مضبوط']);
    var fixedEx=EX.filter(function(x){/ايجار|كهرب|راتب|انترنت|إيجار|مرتبات/i.test(String(x.note||x.cat||x.name||''))}); var fixedSum=sum(fixedEx,function(x){return n(x.amt)});
    items.push([45,'مصروف ثابت/متغير', 'مصروف ثابت مكتشف: '+money(fixedSum)+' من '+money(exSum), 'فصل الثابت عن المتغير يسهل خفض النزيف.', 'وسم المصروفات (ثابت/متغير).', 'ok','صنّف']);
    items.push([46,'حد سحب نقدي يومي', 'راجع مصروفات اليوم: '+money(sum(EX_T,function(x){return n(x.amt)})), 'السحب العشوائي يكسر الكاش.', 'ضع حد يومي وموافقة للكبر.', 'warn','ضع حد']);
    items.push([47,'مؤشر أمان سيولة', 'أيام التغطية: '+ar(Math.round(cashCover))+' يوم (هدف '+ar(C.cashCoverDays)+')', 'قبل التوسع لازم وسادة سيولة.', 'احتفظ بمصروف '+ar(C.cashCoverDays)+' أيام كحد أدنى.', cashCover>=n(C.cashCoverDays)?'ok':'warn', cashCover>=n(C.cashCoverDays)?'آمن':'ضعيف']);
    items.push([48,'تسوية محافظ إلزامية', 'فرق تسويات الفترة: '+money(wrDiff)+' (عجز '+money(wrShort)+')', 'التسوية تمنع فقد غير ملاحظ.', 'سوِّ كل محفظة نهاية اليوم مع سبب.', Math.abs(wrDiff)>0?'warn':'ok', Math.abs(wrDiff)>0?'يوجد فرق':'متزن']);
    items.push([49,'Dashboard تنفيذي صباحي', 'جاهز: صافي '+money(net)+' / مستحق '+money(dueTotal)+' / معلّق '+money(pendingTotal)+' / نقص '+ar(willOut.length), 'قرار سريع يومي أفضل من تقرير شهري متأخر.', 'افتح هذه الشاشة أول اليوم.', 'ok','جاهز']);
    var kpiScore = [net>=0, expenseRatio<=n(C.maxExpenseRatio), dueTotal<=n(C.creditLimit), willOut.length===0, wrDiff===0, dayProfit>=n(C.dailyProfitTarget)].filter(Boolean).length;
    items.push([50,'مراجعة أسبوعية KPI', 'درجة صحة سريعة: <b>'+ar(kpiScore)+'/6</b> مؤشرات ضمن الهدف', 'المراجعة الأسبوعية تثبت التحسن.', 'راجع: ربح، هامش، دوران، DSO، عجز، مصروف.', kpiScore>=4?'ok':'warn', kpiScore>=4?'جيد':'يحتاج خطة']);

    // render grouped
    function group(title,from,to){ var slice=items.filter(function(it){return it[0]>=from&&it[0]<=to}); return '<div class="card" style="background:#f8fafc"><b style="font-size:15px">'+esc2(title)+'</b><div class="mut" style="font-size:11px;margin-top:4px">البنود '+from+'–'+to+'</div></div>'+slice.map(function(it){return card(it[0],it[1],it[2],it[3],it[4],it[5],it[6])}).join(''); }

    html += group('أ) قرارات يومية تزيد الربح فورًا',1,10);
    html += group('ب) الدفع الإلكتروني (CFO)',11,20);
    html += group('ج) المخزون والمشتريات',21,30);
    html += group('د) العملاء والاحتفاظ والتوسع',31,40);
    html += group('هـ) الكاش والسيولة والمخاطر',41,48);
    html += group('و) لوحة قيادة وإدارة تشغيلية',49,50);

    html += '<div class="card"><b>ملخص تنفيذي</b><div style="margin-top:8px;font-size:13px;line-height:1.9">'
      + 'أعلى فرصة الآن: <b>'+esc2((weakProd[0]&&weakProd[0].name)|| (worstEp[0]&&worstEp[0].name) || 'راجع التسعير')+'</b>. '
      + 'أكبر خطر سيولة: <b>'+money(dueTotal+pendingTotal)+'</b> (مستحق+معلق). '
      + 'أكبر نزيف تشغيلي محتمل: <b>'+esc2(willOut.length?('نفاد '+willOut[0].name): (expenseRatio>n(C.maxExpenseRatio)?'المصروفات مرتفعة':'لا يوجد نزيف واضح'))+'</b>.'
      + '</div></div>';

    window.__mgdGrowthLast = {R:R, items:items.map(function(it){return {no:it[0],title:it[1],status:it[6]}})};
    return html;
  }

  function kpi(title,value,sub,tone){ return '<div class="card" style="border-top:3px solid '+(tone||'#0f766e')+'"><small style="color:var(--mut)">'+esc2(title)+'</small><b style="display:block;font-size:20px;margin-top:6px;color:'+(tone||'inherit')+'">'+value+'</b>'+(sub?'<div class="mut" style="font-size:11px;margin-top:4px">'+sub+'</div>':'')+'</div>'; }
  function inp(label,id,val){ return '<label style="font-size:12px">'+esc2(label)+'<input id="'+id+'" type="number" step="any" value="'+esc2(val)+'" style="width:100%"></label>'; }

  function bind(){
    [7,30,90,0].forEach(function(v){var b=g('grR'+v); if(b) b.onclick=function(){RANGE=v; try{render()}catch(e){}}});
    var s=g('grSaveCfg'); if(s) s.onclick=function(){ saveCfg({dailyProfitTarget:n(g('g_daily')&&g('g_daily').value), minFeePct:n(g('g_fee')&&g('g_fee').value), creditLimit:n(g('g_credit')&&g('g_credit').value), maxExpenseRatio:n(g('g_expr')&&g('g_expr').value), reorderDays:n(g('g_reorder')&&g('g_reorder').value), dormantDays:n(g('g_dormant')&&g('g_dormant').value)}); try{render()}catch(e){} };
    var c=g('grCsv'); if(c) c.onclick=exportCsv;
  }

  function exportCsv(){
    var last=window.__mgdGrowthLast; var rows=[['رقم','البند','الحالة']];
    (last&&last.items?last.items:[]).forEach(function(it){rows.push([it.no,it.title,it.status])});
    if(window.MDX&&window.MDX.downloadCsv){window.MDX.downloadCsv(rows,'magd-growth-50.csv');return;}
    var blob=new Blob(['\ufeff'+rows.map(function(r){return r.map(function(v){var s=String(v==null?'':v);if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'}).join(',')}).join('\n')],{type:'text/csv;charset=utf-8;'});
    var u=URL.createObjectURL(blob),a=document.createElement('a'); a.href=u; a.download='magd-growth-50.csv'; document.body.appendChild(a); a.click(); setTimeout(function(){try{URL.revokeObjectURL(u);a.remove();}catch(e){}},1200);
  }

  try{ if(!TL2.some(function(t){return t&&t[0]==='growth'})) TL2.push(['growth','🚀','مركز النمو 50']); }catch(e){}
  try{ var _tb=toolBody; toolBody=function(k){ if(k==='growth'){ try{return build()}catch(e){ return '<div class="card bad">خطأ: '+esc2(e&&e.message||e)+'</div>'; } } return _tb.apply(this,arguments); }; }catch(e){}
  try{ var _tc=toolCtl; toolCtl=function(k){ if(k==='growth'){ try{bind()}catch(e){} return; } return _tc.apply(this,arguments); }; }catch(e){}
  try{ window.mdxGrowth={getCfg:cfg}; }catch(e){}
})();

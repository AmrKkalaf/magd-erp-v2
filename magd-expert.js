/* ============================================================
   Magd ERP v2.1.0 — magd-expert.js
   وحدة "التفكير المالي/Tشغيلي" — 35 فكرة decision-grade.
   قراءة فقط + حفظ افتراضات محلية في S.mgdExpertCfg.
   ============================================================ */
(function(){
'use strict';
if(typeof S==='undefined'||typeof TL2==='undefined') return;
var DAY=86400000,RANGE=30;
function n(x){var v=+x;return isFinite(v)?v:0}
function r2(x){return Math.round((n(x)+Number.EPSILON)*100)/100}
function ar(x){try{return (Math.round(n(x)*100)/100).toLocaleString('en-US')}catch(e){return String(Math.round(n(x)))}}
function money(x){try{return fmt(x)}catch(e){return ar(x)+' ج'}}
function pct(x){return ar(Math.round(n(x)*10)/10)+'%'}
function esc2(s){try{return esc(s)}catch(e){return String(s==null?'':s)}}
function g(id){return document.getElementById(id)}
function sum(a,f){var t=0;(a||[]).forEach(function(x){t+=f(x)});return t}
function sod(ts){try{return typeof window.sod==='function'?window.sod(ts):(function(){var d=new Date(ts);d.setHours(0,0,0,0);return d.getTime()})()}catch(e){var d=new Date(ts);d.setHours(0,0,0,0);return d.getTime()}}
function inR(x,a,b){var d=n(x&&x.date);return d>=a&&d<b}
function cfg(){S.mgdExpertCfg=S.mgdExpertCfg&&typeof S.mgdExpertCfg==='object'?S.mgdExpertCfg:{};var c=S.mgdExpertCfg;
 if(c.capitalPct==null)c.capitalPct=18; if(c.minMargin==null)c.minMargin=10; if(c.survivalDays==null)c.survivalDays=14;
 if(c.concentrationCap==null)c.concentrationCap=25; if(c.convTarget==null)c.convTarget=5; if(c.bulkDiscount==null)c.bulkDiscount=3;
 if(c.minuteCost==null)c.minuteCost=0.5; if(c.payMinutes==null)c.payMinutes=2; if(c.fixedMonthly==null)c.fixedMonthly=12000;
 if(c.newCustSpend==null)c.newCustSpend=3000; if(c.branchReadyDays==null)c.branchReadyDays=30; return c;}
function saveCfg(p){var c=cfg();Object.keys(p||{}).forEach(function(k){c[k]=n(p[k])});S.mgdExpertCfg=c;try{save()}catch(e){}}
function rng(){var t=Date.now(); if(RANGE===0)return{a:0,b:t+1,label:'الكل'}; return{a:t-RANGE*DAY,b:t+1,label:'آخر '+RANGE+' يوم'}}
function personKey(x){if(x&&x.pid)return'p:'+x.pid;var r=String((x&&(x.ref||x.name||x.cust||x.customer||x.cname))||'').trim();return r?('r:'+r.toLowerCase()):'u:__x__'}
function personName(x){if(x&&x.pid){try{return epn(x.pid)||x.pid}catch(e){return x.pid}}var r=String((x&&(x.ref||x.name||x.cust||x.customer||x.cname))||'').trim();return r||'غير محدد'}
function info(pid){try{return typeof epInfo==='function'?epInfo(pid):{net:0,pending:0,pendIn:0,pendOut:0,due:null,open:[]}}catch(e){return{net:0,pending:0,pendIn:0,pendOut:0,due:null,open:[]}}}
function badge(st,txt){var col=st==='ok'?'#10b981':st==='warn'?'#f59e0b':'#ef4444';return '<span style="background:'+col+'22;color:'+col+';padding:3px 8px;border-radius:999px;font-size:11px;font-weight:700;white-space:nowrap">'+esc2(txt)+'</span>'}
function kpi(t,v,s,tone){return '<div class="card" style="border-top:3px solid '+(tone||'#0f766e')+'"><small style="color:var(--mut)">'+esc2(t)+'</small><b style="display:block;font-size:20px;margin-top:6px;color:'+(tone||'inherit')+'">'+v+'</b>'+(s?'<div class="mut" style="font-size:11px;margin-top:4px">'+s+'</div>':'')+'</div>'}
function item(no,title,metric,why,action,st,stTxt){
 return '<div class="card" style="border-right:4px solid '+(st==='ok'?'#10b981':st==='warn'?'#f59e0b':'#ef4444')+'">'
 +'<div class="row" style="justify-content:space-between;gap:8px;align-items:flex-start;flex-wrap:wrap"><div style="flex:1;min-width:220px">'
 +'<b style="font-size:14px"><span style="background:#111827;color:#fff;border-radius:8px;padding:2px 7px;font-size:10px;margin-left:6px">'+no+'</span>'+esc2(title)+'</b>'
 +'<div style="margin-top:6px;font-size:13px;line-height:1.8">'+metric+'</div>'
 +'<div class="mut" style="font-size:11px;margin-top:6px;line-height:1.7"><b>الخلاصة:</b> '+esc2(why)+'</div>'
 +'<div style="font-size:11px;margin-top:4px;line-height:1.7"><b>القرار:</b> '+esc2(action)+'</div></div><div>'+badge(st,stTxt)+'</div></div></div>';}
function grp(title,from,to,items){var s=items.filter(function(x){return x[0]>=from&&x[0]<=to});return '<div class="card" style="background:#f8fafc"><b style="font-size:15px">'+esc2(title)+'</b><div class="mut" style="font-size:11px;margin-top:4px">الأفكار '+from+'–'+to+'</div></div>'+s.map(function(x){return item(x[0],x[1],x[2],x[3],x[4],x[5],x[6])}).join('')}

function build(){
 var R=rng(),a=R.a,b=R.b,C=cfg(),t=Date.now(),t0=sod(t);
 var SLS=(S.sales||[]).filter(function(x){return inR(x,a,b)}),EX=(S.expenses||[]).filter(function(x){return inR(x,a,b)}),PT=(S.pt||[]).filter(function(x){return inR(x,a,b)});
 var SLS30=(S.sales||[]).filter(function(x){return n(x.date)>=t-30*DAY}),PT30=(S.pt||[]).filter(function(x){return n(x.date)>=t-30*DAY});
 var EX30=(S.expenses||[]).filter(function(x){return n(x.date)>=t-30*DAY});
 var rev=sum(SLS,function(x){return n(x.qty)*n(x.price)}),cogs=sum(SLS,function(x){return n(x.qty)*n(x.cost)}),gross=rev-cogs;
 var ex=sum(EX,function(x){return n(x.amt)}),epFee=sum(PT,function(x){return n(x.fee)}),epCost=sum(PT,function(x){return n(x.cost)}),epNet=epFee-epCost;
 var net=gross+epNet-ex;
 var inv=sum(S.products||[],function(p){return n(p.qty)*n(p.cost||p.price||0)});
 var epAll=(S.ep||[]).map(function(e){var q=info(e.id);return{id:e.id,name:e.name||'—',net:Math.max(0,n(q.net)),pend:n(q.pending)+n(q.pendIn)+n(q.pendOut),due:q.due}});
 var recv=sum(epAll,function(x){return x.net}),pend=sum(epAll,function(x){return x.pend});
 var suppliers=(S.suppliers||S.sups||[]);
 var payables=sum(suppliers,function(s){return Math.max(0,n(s.balance||s.amt||0))});
 var wc=inv+recv-payables;
 var days=RANGE===0?Math.max(1,Math.round((t-Math.min.apply(null,(SLS.concat(PT)).map(function(x){return n(x.date)}).concat([t])))/DAY)):RANGE;
 var cogsDay=cogs/Math.max(1,days),revDay=rev/Math.max(1,days),exDay=ex/Math.max(1,days);
 var dio=cogsDay>0?inv/cogsDay:0,dso=revDay>0?recv/revDay:0,dpo=exDay>0?payables/exDay:0,ccc=dio+dso-dpo;
 var cap=n(C.capitalPct)/100;
 var frozenInterest=(recv+pend)*Math.min(90,Math.max(dso,7))*cap/365;
 var cash=0; try{cash=sum((typeof PV!=='undefined'?PV:[]).map(function(v){return typeof wal==='function'?n(wal(v)):0}),function(x){return x})}catch(e){cash=0}
 var survival=exDay>0?cash/exDay:999;
 // products
 var pm={};SLS.forEach(function(x){var id=x.id||x.pid||x.name||'x';if(!pm[id])pm[id]={id:id,name:x.name||id,qty:0,rev:0,cost:0,profit:0,last:0};var o=pm[id];o.qty+=n(x.qty);o.rev+=n(x.qty)*n(x.price);o.cost+=n(x.qty)*n(x.cost);o.profit+=n(x.qty)*(n(x.price)-n(x.cost));o.last=Math.max(o.last,n(x.date))});
 var pArr=Object.keys(pm).map(function(k){var p=pm[k];p.margin=p.rev>0?p.profit/p.rev*100:0;return p});
 var belowFloor=pArr.filter(function(p){return p.rev>0&&p.margin<n(C.minMargin)});
 var uplift1=sum(belowFloor,function(p){return p.rev*0.01*0.3});
 // epay persons
 var em={};PT.forEach(function(x){var k=personKey(x);if(!em[k])em[k]={key:k,pid:x.pid||'',name:personName(x),n:0,amt:0,fee:0,profit:0,types:{},last:0};var o=em[k];o.n++;o.amt+=n(x.amt);o.fee+=n(x.fee);o.profit+=n(x.fee)-n(x.cost);o.last=Math.max(o.last,n(x.date));var ty=x.type||'other';o.types[ty]=1});
 var epArr=Object.keys(em).map(function(k){return em[k]});
 var sorted=epArr.slice().sort(function(x,y){return y.profit-x.profit});
 var top1=sorted.length?Math.max(0,sorted[0].profit)/Math.max(1,sum(sorted,function(x){return Math.max(0,x.profit)}))*100:0;
 var worst=epArr.slice().sort(function(x,y){return x.profit-y.profit}).slice(0,10);
 var wdOnly=epArr.filter(function(p){return p.types.wd&&Object.keys(p.types).length===1&&p.profit<n(C.minMargin)});
 // conversion pay->buy
 var custNames={};(S.sales||[]).forEach(function(x){var k=String(x.cust||x.customer||x.cname||'').trim();if(k)custNames[k.toLowerCase()]=true});
 var epNames={};(S.pt||[]).forEach(function(x){var k=personKey(x);if(k.indexOf('r:')===0)epNames[k.slice(2)]=true});
 var epNamesArr=Object.keys(epNames),matched=epNamesArr.filter(function(k){return custNames[k]});
 var conv=epNamesArr.length?matched.length/epNamesArr.length*100:0;
 // weekly repeat
 function keysBetween(u,v){var m={};(S.pt||[]).forEach(function(x){var d=n(x.date);if(d>=u&&d<v)m[personKey(x)]=true});return m}
 var k1=keysBetween(t-7*DAY,t+1),k0=keysBetween(t-14*DAY,t-7*DAY);
 var repeatKeys=Object.keys(k1).filter(function(k){return k0[k]});var repRate=Object.keys(k1).length?repeatKeys.length/Object.keys(k1).length*100:0;
 // new customers + CAC
 var firstSeen={};(S.pt||[]).concat(S.sales||[]).forEach(function(x){var k=personKey(x)||('s:'+String(x.cust||x.customer||x.cname||''));var d=n(x.date);if(!firstSeen[k]||d<firstSeen[k])firstSeen[k]=d});
 var newCust=Object.keys(firstSeen).filter(function(k){return firstSeen[k]>=a});
 var campaignEx=EX.filter(function(x){return /حمل|اعلان|إعلان|تسويق|واتساب/i.test(String(x.cat||x.note||x.name||''))});
 var cac=campaignEx.length?sum(campaignEx,function(x){return n(x.amt)})/Math.max(1,newCust.length):null;
 // duplicates
 var seen={};var dups=[];(S.pt||[]).concat(S.sales||[]).forEach(function(x){var k=[n(x.date),r2(n(x.amt)||n(x.qty)*n(x.price)),String(x.ref||x.cust||x.customer||x.pid||'')].join('|');if(seen[k])dups.push(x);seen[k]=true});
 // shrink/halk
 var moves=(S.stkMv||S.stockMv||[]);var halk=moves.filter(function(x){return /هال|تلف|مرتجع|loss|damage/i.test(String(x.type||x.note||''))});
 // recon
 var wr=(S.wr||[]).filter(function(x){return inR(x,a,b)||RANGE===0});var shortWr=wr.filter(function(x){return n(x.diff)<0});
 var wrBy={};shortWr.forEach(function(x){wrBy[x.prov||'?']=(wrBy[x.prov||'?']||0)+1});
 // wallet float
 var provs=(typeof PV!=='undefined'&&PV)?PV:[];var walletBal=0;try{walletBal=sum(provs,function(v){return typeof wal==='function'?n(wal(v)):0})}catch(e){walletBal=0}
 var nearLimit=provs.filter(function(v){var l=(S.wlim&&S.wlim[v])||{};var dl=n(l.d||l.ld);var used=sum((S.pt||[]).filter(function(x){return x&&x.prov===v&&n(x.date)>=t0}),function(x){return n(x.amt)});return dl>0&&used/dl>=0.8});
 // month gap
 var fixedSoon=sum(EX30.filter(function(x){return /ايجار|إيجار|راتب|مرتب|كهرب|انترنت/i.test(String(x.cat||x.note||x.name||''))}),function(x){return n(x.amt)});
 // operators
 var ops={};PT.forEach(function(x){var k=String(x.by||x.user||x.op||'غير محدد');if(!ops[k])ops[k]={k:k,n:0,profit:0};ops[k].n++;ops[k].profit+=n(x.fee)-n(x.cost)});
 var opsArr=Object.keys(ops).map(function(k){return ops[k]}).sort(function(x,y){return y.n-x.n});
 // peak
 var hours={};PT.forEach(function(x){var h=new Date(n(x.date)).getHours();hours[h]=(hours[h]||0)+1});var peakH=Object.keys(hours).sort(function(x,y){return hours[y]-hours[x]})[0];var peakShare=hours[peakH]?hours[peakH]/Math.max(1,PT.length)*100:0;
 // price log / restore test
 var priceLog=(S.priceLog||[]);var restoreOk=S.lastRestoreTest&&(t-n(S.lastRestoreTest)<30*DAY);
 // branch readiness proxy
 var ready=(survival>=n(C.survivalDays)&&ccc<=45&&top1<=n(C.concentrationCap)&&dups.length<5)?4:((survival>=7&&ccc<=60)?2:0);
 var breakeven=n(C.fixedMonthly)/Math.max(1,epNet/Math.max(1,PT.length)+gross/Math.max(1,SLS.length));

 var items=[];
 items.push([1,'ربح لكل جنيه رأس مال عامل','صافي الفترة <b>'+money(net)+'</b> ÷ رأس مال عامل <b>'+money(wc)+'</b> = <b class="'+(wc>0&&net/wc>0.1?'ok':'warn')+'">'+(wc>0?ar(r2(net/wc*100))+'%':'—')+'</b>','الربح المطلق بيغريك، بس العائد على الفلوس المحبوسة بيقول حقيقة الحجم.','قارنها بالشهر اللي فات واستهدف تحسينها مش بس تحسين الربح.',wc>0&&net/wc>0.1?'ok':'warn','محسوب']);
 items.push([2,'دورة تحويل الكاش CCC','مخزون '+ar(Math.round(dio))+' يوم + تحصيل '+ar(Math.round(dso))+' يوم − موردين '+ar(Math.round(dpo))+' يوم = <b class="'+(ccc<=45?'ok':'warn')+'">'+ar(Math.round(ccc))+' يوم</b>','كل يوم زيادة = فلوسك مسافرة يوم أكتر قبل ما ترجع.','استهدف تقليل أيام التحصيل أولًا (أسرع رافعة).',ccc<=45?'ok':'warn','تقديري']);
 items.push([3,'الفايدة المفقودة على المستحقات','مستحق '+money(recv)+' + معلّق '+money(pend)+' × '+ar(Math.round(Math.max(dso,7)))+' يوم × '+pct(cap*100)+' سنويًا ≈ <b class="bad">'+money(frozenInterest)+'</b>','دي خسارة حقيقية مش ظاهرة في قائمة الدخل.','حصّل الأقدم أولًا وسعّر كلفة التأخير في العمولة.',frozenInterest>0?'warn':'ok','محسوب']);
 items.push([4,'المعلّق كدين محبوس','معلّق العملاء/المزودين: <b class="warn">'+money(pend)+'</b> (داخل الفترة: '+money(sum(PT.filter(function(x){return !!x.pend&&!x.credit}),function(x){return n(x.amt)+n(x.fee)}))+')','المعلّق بيشبه العميل اللي استلم البضاعة ولسه ما دفعش.','اقفله يوميًا وحدد مسؤول لكل مزود.',pend>0?'warn':'ok',pend>0?'محبوس':'جاهز']);
 items.push([5,'السعر السفلي الحقيقي','منتجات تحت هامش '+pct(C.minMargin)+': <b class="'+(belowFloor.length?'warn':'ok')+'">'+ar(belowFloor.length)+'</b> من '+ar(pArr.length)+' (أمثلة: '+belowFloor.slice(0,3).map(function(p){return esc2(p.name)+' '+pct(p.margin)}).join('، ')+')','البيع تحت التكلفة + المصروف = خسارة مقنّعة.','امنع الحفظ تحت الحد أو اطلب موافقة.',belowFloor.length?'warn':'ok',belowFloor.length?'راجع':'مضبوط']);
 items.push([6,'تجربة رفع 1%','الأثر التقديري على المنتجات الضعيفة: <b class="ok">+'+money(uplift1)+'</b> (بافتراض طلب ثابت 30%)','أرخص ربح بيجي من سعر مش من زيادة دوران.','جرّب على 20 صنف أسبوعين وقِس قبل تعميم.',uplift1>0?'ok':'warn','تجربة مقترحة']);
 items.push([7,'تسعير ثلاثي لخدمات الدفع','متوسط العمولة الحالي: '+pct(epFee>0?epFee/sum(PT,function(x){return n(x.amt)||0})*100:0)+' · أنواع الخدمات: '+ar(Object.keys(PT.reduce(function(m,x){m[x.type||'other']=1;return m},{})).length)+'','العميل يقبل اختلاف السعر مقابل السرعة/الأولوية.','اعمل عادي/سريع/مميز وارفع المتوسط بدون خسارة الحجم.','warn','فرصة']);
 var wdProfit=sum(PT.filter(function(x){return x.type==='wd'}),function(x){return n(x.fee)-n(x.cost)-n(C.minuteCost)*n(C.payMinutes)});
 items.push([8,'ربح السحب بعد وقت الكاشر','صافي السحب بعد خصم '+ar(C.payMinutes)+' دقيقة × '+money(C.minuteCost)+': <b class="'+(wdProfit<0?'bad':'ok')+'">'+money(wdProfit)+'</b>','العمولة الصغيرة قد لا تغطي وقت الموظف والمخاطرة.','ارفع سعر السحب أو اربطه بحد أدنى/باقة.',wdProfit<0?'bad':'ok',wdProfit<0?'بيكلفك':'مربح']);
 items.push([9,'الدعم المخفي للسحب','عملاء سحب فقط بهامش ضعيف: <b class="warn">'+ar(wdOnly.length)+'</b> — عمولتهم '+money(sum(wdOnly,function(x){return x.fee}))+' مقابل وقت/سيولة','بتدفع للعميل عشان ييجي يسحب ويمشي.','وقّف تشجيع السحب المنفرد أو اعرض خدمة تانية إجباريًا.',wdOnly.length?'warn':'ok',wdOnly.length?'خسارة مقنّعة':'سليم']);
 items.push([10,'اصرف أسوأ 10 عملاء','أسوأ عميل: '+esc2(worst[0]?worst[0].name:'—')+' ('+money(worst[0]?worst[0].profit:0)+') — أقل 10 خسارة '+money(sum(worst,function(x){return Math.min(0,x.profit)}))+'','الوقت الضائع معاهم أغلى من ربحهم.','أوقف الآجل/ارفع السعر/احوّلهم لخدمة مدفوعة.',worst.some(function(x){return x.profit<0})?'bad':'ok','قائمة جاهزة']);
 items.push([11,'تحويل ساحب الكاش لمشتري','عملاء دفع بالاسم: '+ar(epNamesArr.length)+' · ظهروا في المبيعات: '+ar(matched.length)+' = <b class="'+(conv>=n(C.convTarget)?'ok':'warn')+'">'+pct(conv)+'</b>','كل سحب فرصة بيع؛ التحويل المنخفض = فرص ضائعة يوميًا.','ضع عرض/كوبون عند كل عملية سحب.',conv>=n(C.convTarget)?'ok':'warn',conv>=n(C.convTarget)?'جيد':'ضعيف']);
 var walletShare=epArr.length?sum(epArr,function(x){return x.amt})/Math.max(1,epArr.length*n(C.newCustSpend)*(RANGE===0?12:Math.min(12,RANGE/30)))*100:0;
 items.push([12,'حصة المحفظة (تقديرية)','متوسط نشاط عميل الدفع مقابل إنفاق مفترض '+money(C.newCustSpend)+'/شهر ≈ <b>'+pct(walletShare)+'</b>','العميل بيصرف في مكان تاني؛ زيادة الحصة أرخص من عميل جديد.','سجّل مصدر/إنفاق العميل لقياس أدق.',walletShare>=20?'ok':'warn','تقديري']);
 items.push([13,'سقف التركيز','أكبر عميل = <b class="'+(top1<=n(C.concentrationCap)?'ok':'bad')+'">'+pct(top1)+'</b> من ربح الدفع (السقف '+pct(C.concentrationCap)+')','الاعتماد على عميل واحد نقطة فشل.','وزّع الحدود/العروض واستهدف عملاء متوسطين.',top1<=n(C.concentrationCap)?'ok':'bad',top1<=n(C.concentrationCap)?'آمن':'خطر']);
 var spendPerNew=n(C.newCustSpend);
 items.push([14,'تكلفة اكتساب العميل CAC',campaignEx.length?('مصروف حملة '+money(sum(campaignEx,function(x){return n(x.amt)}))+' ÷ عملاء جدد '+ar(newCust.length)+' = <b class="'+(cac!=null&&cac<spendPerNew*0.25?'ok':'warn')+'">'+(cac!=null?money(cac):'—')+'</b>'):'لا توجد مصروفات موسومة كحملة — الرقم غير محسوب','CAC بدون مصدر مسجّل تخمين.','وسم مصروفات الحملات وتسجيل مصدر العميل.',campaignEx.length?'ok':'warn',campaignEx.length?'محسوب':'بيانات ناقصة']);
 items.push([15,'التكرار الأسبوعي','عملاء آخر 7 أيام: '+ar(Object.keys(k1).length)+' · رجعوا من الأسبوع اللي قبله: '+ar(repeatKeys.length)+' = <b class="'+(repRate>=40?'ok':'warn')+'">'+pct(repRate)+'</b>','الولاء الحقيقي بالتكرار مش بوجود حساب.','برنامج زيارة أسبوعية/تنبيه تذكير.',repRate>=40?'ok':'warn',repRate>=40?'مرتفع':'منخفض']);
 var dead=[];var seenProd={};(S.products||[]).forEach(function(p){var id=p.id||p.name;var last=0;(S.sales||[]).forEach(function(x){if((x.id||x.pid||x.name)===id)last=Math.max(last,n(x.date))});var d=last?Math.round((t-last)/DAY):999;if(n(p.qty)>0&&d>30)dead.push({p:p,d:d,val:n(p.qty)*n(p.cost||p.price||0)})});
 var deadCost=sum(dead,function(x){return x.val*Math.min(x.d,180)*cap/365});
 items.push([16,'تكلفة تجميد المخزون','أصناف راكدة '+ar(dead.length)+' بقيمة '+money(sum(dead,function(x){return x.val}))+' → تكلفة فرصة ≈ <b class="warn">'+money(deadCost)+'</b>','الراكد مش بضاعة… ده كاش نايم.','خصم/باقة أو إيقاف إعادة الطلب.',dead.length?'warn':'ok',dead.length?'مجمد':'سليم']);
 items.push([17,'فخ خصم الكمية','خصم مفترض '+pct(C.bulkDiscount)+' مقابل تكلفة تجميد راكدة '+money(deadCost)+' — '+(deadCost>sum(dead,function(x){return x.val})*n(C.bulkDiscount)/100?'<b class="bad">الخصم كذبة</b>':'<b class="ok">الخصم مقبول</b>'),'الخصم بيباع كتوفير وهو أحيانًا خسارة بعد الركود.','قارن الخصم بتكلفة التمويل والهالك قبل الشراء.',deadCost>0?'warn':'ok','قاعدة واضحة']);
 var fast=pArr.slice().sort(function(x,y){return (y.qty*y.cost)-(x.qty*x.cost)}).slice(0,5);
 var slowRich=pArr.filter(function(p){return p.margin>=20}).sort(function(x,y){return x.qty-y.qty}).slice(0,5);
 items.push([18,'اشترِ السرعة مش الرخص','أسرع أصناف بالدوران: '+fast.slice(0,3).map(function(p){return esc2(p.name)+' ('+ar(p.qty)+')'}).join('، ')+'<br>مرتفع الهامش/بطيء الحركة: '+slowRich.slice(0,3).map(function(p){return esc2(p.name)+' '+pct(p.margin)}).join('، '),'دوران المخزون أهم من هامش الصنف لوحده.','قدّم السريع في الواجهة وراجع البطيء.',fast.length?'ok':'warn','مصنف']);
 var stockList=(S.products||[]).slice().sort(function(x,y){return n(y.qty)-n(x.qty)}).slice(0,10);
 items.push([19,'جرد 10 أصناف يوميًا','أعلى 10 أصناف من حيث الكمية: '+stockList.slice(0,3).map(function(p){return esc2(p.name||p.id||'')+' ('+ar(n(p.qty))+')'}).join('، '),'جرد صغير متكرر بيكشف النزيف أكتر من جرد سنوي.','اعمل جرد يومي لهذه القائمة.',stockList.length?'ok':'warn','ابدأ اليوم']);
 items.push([20,'سجل الهالك/المرتجع','حركات هالك/مرتجع مسجلة: <b class="'+(halk.length?'ok':'warn')+'">'+ar(halk.length)+'</b>','غير المسجّل = ربح وهمي يقابله هالك حقيقي.','سجّل كل هالك/مرتجع كحركة مخزون.',halk.length?'ok':'warn',halk.length?'مسجل':'ناقص']);
 items.push([21,'أيام البقاء (Cash Runway)','كاش المحافظ '+money(cash)+' ÷ مصروف يومي '+money(exDay)+' = <b class="'+(survival>=n(C.survivalDays)?'ok':'bad')+'">'+ar(Math.round(survival))+' يوم</b>','المحل بيموت بالكاش مش بالخسارة.','لو أقل من '+ar(C.survivalDays)+' يوم، وقّف التوسع.',survival>=n(C.survivalDays)?'ok':'bad',survival>=n(C.survivalDays)?'آمن':'خطر']);
 items.push([22,'الفلووت كتمويل مجاني','معلّق/محصل قبل التسوية ≈ '+money(pend)+' مقابل مخزون '+money(inv)+' = تغطية <b>'+pct(inv>0?pend/inv*100:0)+'</b>','تأخير التسوية بيخلّيك تستخدم فلوس غيرك.','نظّم تسوية يومية واستثمر الفلووت في أصناف سريعة.',pend>0?'warn':'ok','فرصة/خطر']);
 var soon=sum(EX.filter(function(x){var d=n(x.date);return d>=t-30*DAY}),function(x){return n(x.amt)});
 items.push([23,'فجوة نهاية الشهر','التزامات ثابتة شهرية تقريبية '+money(fixedSoon)+' · تحصيل متوقع قبلها غير مؤكد','الإيجار والمرتبات بيجوا قبل التحصيل.','اعرض الفجوة 10 أيام قبلها وخطّطها.',fixedSoon>0?'warn':'ok','راقب']);
 items.push([24,'التسويات كضبط داخلي','مزودين فيه عجز متكرر: '+ar(Object.keys(wrBy).length)+' · إجمالي العجز '+money(sum(shortWr,function(x){return n(x.diff)})),'العجز المتكرر مش خطأ إدخال… ده فشل ضبط.','اجعل إغلاق اليوم إلزامي ومسؤول.',Object.keys(wrBy).length?'bad':'ok',Object.keys(wrBy).length?'خطر':'متزن']);
 items.push([25,'ائتمان بالربح مش بالعلاقة','حد مقترح = ربح العميل × 2 · متجاوزون: '+ar(epAll.filter(function(x){var p=epArr.find(function(q){return q.pid===x.id});return x.net>Math.max(100,2*(p?p.profit:0))}).length),'العميل القديم مش ضمانة سداد.','ربط الحد بالربح المولّد وتجميده عند التجاوز.','warn','سياسة']);
 items.push([26,'تحفيز الفريق على الربح','أعلى موظف بعدد العمليات: '+esc2(opsArr[0]?opsArr[0].k:'—')+' ('+ar(opsArr[0]?opsArr[0].n:0)+') · ربحه '+money(opsArr[0]?opsArr[0].profit:0),'التحفيز بالعدد بيخلّي الموظف يعمل عمليات منخفضة الهامش.','احسب مكافأة على صافي العمولة + الدقة.',opsArr.length?'ok':'warn',opsArr.length?'مقترح':'بيانات ناقصة']);
 items.push([27,'تصميم الذروة','ساعة الذروة: '+(peakH!=null?peakH+':00':'—')+' · تمثل '+pct(peakShare)+' من العمليات','الذروة مش مشكلة موظفين… مشكلة تصميم.','وزّع العروض على الهدوء واجعل الذروة أسرع.',peakShare>15?'warn':'ok',peakShare>15?'مركزة':'موزونة']);
 items.push([28,'وضع الاستثناءات فقط','استثناءات اليوم: مستحقات متأخرة '+ar(epAll.filter(function(x){return x.due&&n(x.due)<t}).length)+' · محافظ قرب الحد '+ar(nearLimit.length)+' · مكررات '+ar(dups.length),'المدير يشوف الاستثناءات مش كل العمليات.','راجع 5 دقائق صباحًا واتخذ 3 قرارات.',(nearLimit.length||dups.length)?'warn':'ok','جاهز']);
 items.push([29,'سجل تغيير الأسعار','تغييرات مسجلة: '+ar(priceLog.length),'بدون تاريخ تغيير الأسعار كل تحليل ربح وهمي.','سجّل من غيّر السعر وإمتى وليه.',priceLog.length?'ok':'warn',priceLog.length?'مسجل':'ناقص']);
 items.push([30,'اختبار استعادة الباك أب','آخر اختبار استعادة: '+(restoreOk?fmtDate(S.lastRestoreTest):'لم يتم خلال 30 يوم'),'الباك أب مش تأمين لحد ما تختبر الرجوع منه.','استعد في نسخة تجريبية مرة كل شهر.',restoreOk?'ok':'warn',restoreOk?'مختبر':'مطلوب']);
 items.push([31,'كاشف العمليات المكررة','عمليات/مبيعات مكررة محتملة: <b class="'+(dups.length?'bad':'ok')+'">'+ar(dups.length)+'</b>','التكرار مش غلط إدخال دايمًا… أحيانًا فقد ربح.','راجعها أسبوعيًا قبل الإغلاق.',dups.length?'bad':'ok',dups.length?'راجع':'سليم']);
 items.push([32,'الهالك غير المسجّل','فرق حركة المخزون مقابل المبيعات غير محسوب بدقة (حركات مسجلة: '+ar(halk.length)+')','الهالك غير المسجّل يخفي نزيف حقيقي.','اربط المخزون بالمبيعات وسجّل الفروق.',halk.length?'ok':'warn',halk.length?'متابع':'ناقص']);
 items.push([33,'جاهزية الفرع الجديد','درجة جاهزية: <b class="'+(ready>=4?'ok':ready>=2?'warn':'bad')+'">'+ar(ready)+'/4</b> (سيولة، CCC، تركيز، مكررات)','فتح فرع وأنت بتكرر نفس الفوضى = نسخ الفوضى.','لا تفتح قبل '+ar(C.branchReadyDays)+' يوم تشغيل بدون حضورك.',ready>=4?'ok':'warn',ready>=4?'جاهز':'ابدأ الإصلاح']);
 items.push([34,'نسخ النظام مش نسخ المحل','قائمة تشغيل: تسعير موحد '+(priceLog.length?'✓':'✗')+' · تدريب '+(opsArr.length?'✓':'✗')+' · تقارير '+(R!==null?'✓':'✗')+' · باك أب '+(restoreOk?'✓':'✗'),'لو النظام مش مكتوب، التوسع هيقع لما تغيب.','اكتب إجراءات التشغيل في صفحة واحدة لكل وردية.',ready>=4?'ok':'warn','قائمة جاهزة']);
 items.push([35,'نقطة التعادل قبل الإطلاق','مصروف ثابت '+money(C.fixedMonthly)+' ÷ متوسط ربح/عملية ≈ <b>'+ar(Math.round(breakeven))+'</b> عملية/شهر','قبل أي خط خدمة جديد اعرف العدد المطلوب.','لو الرقم بعيد عن قدرتك، ما تبدأش.',breakeven>200?'warn':'ok','محسوب']);

 var html='';
 html+='<div class="card" style="background:linear-gradient(135deg,rgba(15,118,110,.10),rgba(37,99,235,.06));border:1px solid rgba(15,118,110,.15)">';
 html+='<div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px"><div><b style="font-size:18px">🧠 العقل المالي والتشغيلي (35 قرار)</b><div class="mut" style="font-size:12px;margin-top:4px">مش عارض بيانات… ده ترتيب أولويات بمنطق CFO/مدير تشغيل.</div></div><span class="mut" style="font-size:12px">Magd ERP v2.1.0</span></div>';
 html+='<div class="full" style="margin-top:10px;display:flex;gap:6px;flex-wrap:wrap">'+[7,30,90,0].map(function(v){var l=v===0?'الكل':'آخر '+v+' يوم';return '<button class="btn '+(RANGE===v?'':'g')+' sm" id="exR'+v+'">'+l+'</button>'}).join('')+'<button class="btn g sm" id="exCsv">⬇️ CSV</button></div>';
 html+='<div class="kpi2" style="margin-top:10px">';
 html+=kpi('العائد على رأس المال',wc>0?pct(net/wc*100):'—','ربح ÷ (مخزون+مستحقات−موردين)',net>0?'#10b981':'#ef4444');
 html+=kpi('دورة الكاش',ar(Math.round(ccc))+' يوم','مخزون + تحصيل − موردين',ccc<=45?'#10b981':'#f59e0b');
 html+=kpi('أيام البقاء',ar(Math.round(survival))+' يوم','كاش ÷ مصروف يومي',survival>=n(C.survivalDays)?'#10b981':'#ef4444');
 html+=kpi('تحويل الدفع→بيع',pct(conv),'أهم رافعة نمو مجانية',conv>=n(C.convTarget)?'#10b981':'#f59e0b');
 html+='</div></div>';
 html+='<div class="card"><b>⚙️ افتراضات قابلة للتعديل (تُحفظ محليًا)</b><div class="mut" style="font-size:11px;margin-top:4px">البيانات غير المسجّلة (تكلفة الفرصة/دقائق الموظف/المصروف الثابت) تُقدَّر من هنا.</div>';
 html+='<div class="full" style="margin-top:8px;display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px">';
 html+=fld('تكلفة الفرصة % سنويًا','x_cap',C.capitalPct)+fld('أقل هامش مقبول %','x_margin',C.minMargin)+fld('سقف التركيز %','x_conc',C.concentrationCap)+fld('هدف تحويل %','x_conv',C.convTarget)+fld('تكلفة الدقيقة','x_min',C.minuteCost)+fld('دقائق عملية الدفع','x_pay',C.payMinutes)+fld('مصروف ثابت شهري','x_fixed',C.fixedMonthly)+fld('إنفاق عميل مفترض','x_spend',C.newCustSpend);
 html+='</div><div style="margin-top:8px"><button class="btn sm" id="exSaveCfg">حفظ الافتراضات</button></div></div>';
 html+=grp('1) وهم الربح / رأس المال',1,4,items);
 html+=grp('2) التسعير مش المبيعات',5,9,items);
 html+=grp('3) العملاء كمحفظة',10,15,items);
 html+=grp('4) المخزون كاش مجمد',16,20,items);
 html+=grp('5) السيولة والموت الصامت',21,25,items);
 html+=grp('6) الفريق والتشغيل',26,32,items);
 html+=grp('7) التوسع بانضباط',33,35,items);
 html+='<div class="card"><b>خلاصة المحترف</b><div style="font-size:13px;line-height:2;margin-top:8px">'
 +'الأولوية الآن: <b>'+esc2(ccc>45?'تقليل دورة الكاش':top1>n(C.concentrationCap)?'تقليل تركيز العميل':conv<n(C.convTarget)?'تحويل ساحبي الكاش لمشترين':'الحفاظ على الانضباط')+'</b>. '
 +'أخطر رقم: <b>'+esc2(survival<n(C.survivalDays)?'أيام البقاء '+ar(Math.round(survival)):'لا خطر سيولة ظاهر')+'</b>. '
 +'أسرع مكسب: <b>'+esc2(belowFloor.length?'تصحيح تسعير '+ar(belowFloor.length)+' صنف':'رفع متوسط عمولة الدفع')+'</b>.</div></div>';
 window.__mgdExpertLast={items:items.map(function(x){return{no:x[0],title:x[1],status:x[6]}})};
 return html;
}
function fld(l,id,v){return '<label style="font-size:12px">'+esc2(l)+'<input id="'+id+'" type="number" step="any" value="'+esc2(v)+'" style="width:100%"></label>'}
function fmtDate(ts){try{return ts?new Date(ts).toLocaleDateString('en-GB'):'—'}catch(e){return'—'}}
function bind(){
 [7,30,90,0].forEach(function(v){var b=g('exR'+v);if(b)b.onclick=function(){RANGE=v;try{render()}catch(e){}}});
 var s=g('exSaveCfg');if(s)s.onclick=function(){saveCfg({capitalPct:g('x_cap').value,minMargin:g('x_margin').value,concentrationCap:g('x_conc').value,convTarget:g('x_conv').value,minuteCost:g('x_min').value,payMinutes:g('x_pay').value,fixedMonthly:g('x_fixed').value,newCustSpend:g('x_spend').value});try{render()}catch(e){}};
 var c=g('exCsv');if(c)c.onclick=function(){var rows=[['رقم','الفكرة','الحالة']];(window.__mgdExpertLast&&window.__mgdExpertLast.items||[]).forEach(function(it){rows.push([it.no,it.title,it.status])});if(window.MDX&&window.MDX.downloadCsv){window.MDX.downloadCsv(rows,'magd-expert-35.csv');return}var blob=new Blob(['\ufeff'+rows.map(function(r){return r.map(function(v){var s=String(v==null?'':v);if(/^[=+\-@\t\r]/.test(s))s="'"+s;return'"'+s.replace(/"/g,'""')+'"'}).join(',')}).join('\n')],{type:'text/csv;charset=utf-8;'});var u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download='magd-expert-35.csv';document.body.appendChild(a);a.click();setTimeout(function(){try{URL.revokeObjectURL(u);a.remove()}catch(e){}},1200)};
}
try{if(!TL2.some(function(t){return t&&t[0]==='expert'}))TL2.push(['expert','🧠','العقل المالي 35'])}catch(e){}
try{var _tb=toolBody;toolBody=function(k){if(k==='expert'){try{return build()}catch(e){return '<div class="card bad">خطأ: '+esc2(e&&e.message||e)+'</div>'}}return _tb.apply(this,arguments)}}catch(e){}
try{var _tc=toolCtl;toolCtl=function(k){if(k==='expert'){try{bind()}catch(e){}return}return _tc.apply(this,arguments)}}catch(e){}
try{window.mdxExpert={getCfg:cfg}}catch(e){}
})();

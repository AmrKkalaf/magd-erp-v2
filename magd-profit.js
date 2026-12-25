/* ============================================================
   Magd ERP v2.0.0 — magd-profit.js
   مجموعة 2: مركز الربح والقرارات (نقطة تعادل + هامش + خصم + خطة تسييل).
   قراءة فقط — لا يغيّر البيانات.
   ============================================================ */
(function () {
  'use strict';
  if (typeof S === 'undefined' || typeof TL2 === 'undefined') return;

  var DAY = 86400000;
  function n(x) { var v = +x; return isFinite(v) ? v : 0; }
  function ar(x) { try { return (Math.round(n(x) * 100) / 100).toLocaleString('ar-EG'); } catch (e) { return String(Math.round(n(x))); } }
  function money(x) { try { return fmt(x); } catch (e) { return ar(x) + ' ج'; } }
  function pct(x) { return ar(Math.round(n(x) * 10) / 10) + '%'; }
  function esc2(s) { try { return esc(s); } catch (e) { return String(s == null ? '' : s); } }
  function g(id) { return document.getElementById(id); }

  function salesIn(a, b) { return (S.sales || []).filter(function (s) { return s && !s.r && n(s.date) >= a && n(s.date) < b; }); }
  function sumExp(a, b) { return (S.expenses || []).filter(function (x) { return n(x.date) >= a && n(x.date) < b; }).reduce(function (s, x) { return s + n(x.amt); }, 0); }

  function monthMetrics() {
    var now = Date.now(); var d = new Date(now); d.setDate(1); d.setHours(0,0,0,0);
    var a = d.getTime(); var b = now + 1;
    var prevA = new Date(d.getFullYear(), d.getMonth() - 1, 1).getTime();
    var ss = salesIn(a, b);
    var rev = 0, cogs = 0, qty = 0, disc = 0, ids = {};
    ss.forEach(function (s) { var q=n(s.qty), pr=n(s.price), co=n(s.cost); rev+=q*pr; cogs+=q*co; qty+=q; disc+=n(s.disc||s.discount); ids[s.iv||s.id]=1; });
    var invN = Object.keys(ids).length;
    var gross = rev - cogs;
    var margin = rev > 0 ? gross / rev * 100 : 0;
    var exp = sumExp(a, b);
    var net = gross - exp;
    var aov = invN ? rev / invN : 0;
    var upt = invN ? qty / invN : 0;
    // last 30 days for stability
    var a30 = now - 30 * DAY;
    var ss30 = salesIn(a30, b); var rev30=0,cogs30=0,ids30={};
    ss30.forEach(function(s){ rev30+=n(s.qty)*n(s.price); cogs30+=n(s.qty)*n(s.cost); ids30[s.iv||s.id]=1; });
    var gross30 = rev30-cogs30; var margin30 = rev30>0?gross30/rev30*100:0; var invN30=Object.keys(ids30).length;
    return { rev:rev,cogs:cogs,gross:gross,margin:margin,exp:exp,net:net,aov:aov,upt:upt,invN:invN,qty:qty,disc:disc,
      rev30:rev30,cogs30:cogs30,gross30:gross30,margin30:margin30,aov30:invN30?rev30/invN30:0,invN30:invN30, monthStart:a };
  }

  function productMarginRows() {
    var map = {};
    var now = Date.now(); var a = now - 30 * DAY;
    (S.products || []).forEach(function (p) { if (!p) return; map[p.id] = { id:p.id, name:p.name||'منتج', cat:p.cat||'', cost:n(p.cost), price:n(p.price), stock:n(p.stock), sold30:0, rev30:0, gross30:0 }; });
    salesIn(a, now + 1).forEach(function (s) {
      var pid = s.pid; if (!pid) return;
      if (!map[pid]) map[pid] = { id:pid, name:s.name||pid, cat:s.cat||'', cost:n(s.cost), price:n(s.price), stock:0, sold30:0, rev30:0, gross30:0 };
      var q=n(s.qty), pr=n(s.price), co=n(s.cost);
      map[pid].sold30 += q; map[pid].rev30 += q*pr; map[pid].gross30 += q*(pr-co);
      if (!map[pid].cost) map[pid].cost = co;
      if (!map[pid].price) map[pid].price = pr;
    });
    return Object.keys(map).map(function (k) { var r=map[k]; r.margin = r.price>0 ? ((r.price-r.cost)/r.price*100) : 0; r.cover = r.sold30>0 ? (r.stock / (r.sold30/30)) : (r.stock>0?Infinity:0); return r; });
  }

  function breakEvenHtml(M) {
    var fixed = M.exp; // تقريب: مصروفات الفترة
    var marginRate = M.rev30 > 0 ? (M.gross30 / M.rev30) : (M.rev > 0 ? M.gross / M.rev : 0);
    var be = marginRate > 0 ? fixed / marginRate : null;
    var dailyNeed = be != null ? be / 30 : null;
    var gap = be != null ? (be - M.rev30) : null;
    var avg = M.aov30 || M.aov || 0;
    var invNeed = (be != null && avg > 0) ? Math.ceil(be / avg) : null;
    return '<div class="card"><b>🧮 نقطة التعادل (تقريب شهري)</b>' +
      '<div class="mut" style="font-size:12px;margin-top:4px">تعتمد على مصروفات الشهر الحالي + هامش آخر 30 يوم.</div>' +
      '<div class="row" style="gap:14px;margin-top:10px;flex-wrap:wrap">' +
      stat('مصروفات الشهر', money(fixed)) +
      stat('هامش آخر 30 يوم', pct(marginRate*100)) +
      stat('نقطة التعادل', be==null?'—':money(be)) +
      stat('مبيعات/يوم مطلوبة', dailyNeed==null?'—':money(dailyNeed)) +
      '</div>' +
      '<div style="margin-top:10px;font-size:13px;line-height:1.7">' +
      (be==null ? '<span class="warn">أضف مصروفات ومبيعات كافية لحساب نقطة التعادل.</span>' :
        (gap <= 0 ? '<span class="ok">✅ مبيعات آخر 30 يوم ('+money(M.rev30)+') تغطي نقطة التعادل. الفائض تقريباً '+money(Math.abs(gap))+'.</span>' :
         '<span class="bad">⚠️ تحتاج تقريباً '+money(gap)+' مبيعات إضافية خلال 30 يوم للوصول للتعادل.</span>')) +
      (invNeed ? '<div class="mut" style="margin-top:4px">يعني حوالي <b>'+ar(invNeed)+'</b> فاتورة/شهر (بمتوسط فاتورة '+money(avg)+').</div>' : '') +
      '</div></div>';
  }

  function stat(label, value) { return '<div style="flex:1;min-width:140px"><div class="mut" style="font-size:12px">'+esc2(label)+'</div><div style="font-size:20px;font-weight:800;margin-top:2px">'+value+'</div></div>'; }

  function discountSim(M) {
    var avg = M.aov30 || M.aov || 250;
    var _costVal = (typeof M.cogs30 === "number" ? M.cogs30 : (typeof M.cost30 === "number" ? M.cost30 : (M.rev30 - (M.gp30 || M.profit30 || 0))));
    var costRate = (M.rev30 > 0 && isFinite(_costVal) && _costVal >= 0) ? Math.min(1, _costVal / M.rev30) : 0.55;
    var marginRate = 1 - costRate;
    function row(disc) {
      var newPriceRate = 1 - disc;
      var newMarginRate = (newPriceRate - costRate) / newPriceRate;
      var profitPer = avg * (1-disc) - avg * costRate; // تقريبي
      var baseProfit = avg * marginRate;
      var needUplift = (baseProfit > 0 && profitPer > 0) ? ((baseProfit / profitPer) - 1) * 100 : null;
      return '<tr><td>'+pct(disc*100)+'</td><td>'+money(avg*(1-disc))+'</td><td class="'+(newMarginRate<0.15?'bad':newMarginRate<0.3?'warn':'ok')+'">'+pct(newMarginRate*100)+'</td><td>'+money(profitPer)+'</td><td>'+(needUplift==null?'—':'+'+pct(needUplift)+' مبيعات')+'</td></tr>';
    }
    return '<div class="card"><b>🏷️ تأثير الخصم على الربح (محاكاة)</b>' +
      '<div class="mut" style="font-size:12px;margin-top:4px">بناءً على متوسط فاتورة '+money(avg)+' ونسبة تكلفة تقريبية '+pct(costRate*100)+'. الخصم يقلل الهامش أسرع مما تتوقع.</div>' +
      '<div class="tw" style="margin-top:8px"><table><thead><tr><th>خصم</th><th>فاتورة بعد الخصم</th><th>الهامش الجديد</th><th>ربح/فاتورة</th><th>حجم مبيعات مطلوب لتعويض</th></tr></thead><tbody>' +
      [0,0.05,0.10,0.15,0.20,0.30].map(row).join('') +
      '</tbody></table></div></div>';
  }

  function actionTable() {
    var rows = productMarginRows();
    var lowMargin = rows.filter(function(r){ return r.price>0 && r.margin < 25 && r.sold30 > 0; }).sort(function(a,b){ return a.margin-b.margin; }).slice(0,8);
    var slow = rows.filter(function(r){ return r.stock>0 && (r.cover===Infinity || r.cover>120); }).sort(function(a,b){ return (b.stock*b.cost)-(a.stock*a.cost); }).slice(0,8);
    var winners = rows.filter(function(r){ return r.sold30>0; }).sort(function(a,b){ return b.gross30-a.gross30; }).slice(0,8);

    function t(head, body) { return '<div class="tw" style="margin-top:8px"><table><thead><tr>'+head+'</tr></thead><tbody>'+body+'</tbody></table></div>'; }

    var lowHtml = lowMargin.length ? t('<th>الصنف</th><th>السعر</th><th>التكلفة</th><th>الهامش</th><th>مباع 30 يوم</th><th>قرار</th>',
      lowMargin.map(function(r){ var action = r.margin < 10 ? 'ارفع السعر/غيّر المورد' : 'راجع السعر أو قلل الخصم'; return '<tr><td>'+esc2(r.name)+'</td><td>'+money(r.price)+'</td><td>'+money(r.cost)+'</td><td class="'+(r.margin<10?'bad':'warn')+'">'+pct(r.margin)+'</td><td>'+ar(r.sold30)+'</td><td>'+action+'</td></tr>'; }).join('')) : '<div class="mut" style="margin-top:8px">لا توجد أصناف مباعة بهامش أقل من 25% (ممتاز).</div>';

    var slowHtml = slow.length ? t('<th>الصنف</th><th>مخزون</th><th>قيمة</th><th>تغطية</th><th>قرار</th>',
      slow.map(function(r){ var action = r.cover===Infinity ? 'عرض/باقة/تصوير' : (r.cover>180 ? 'خصم محدود + وقف شراء' : 'باقة أو عرض خفيف'); return '<tr><td>'+esc2(r.name)+'</td><td>'+ar(r.stock)+'</td><td>'+money(r.stock*r.cost)+'</td><td class="warn">'+(r.cover===Infinity?'لم يُبع':'~'+ar(Math.round(r.cover))+' يوم')+'</td><td>'+action+'</td></tr>'; }).join('')) : '<div class="mut" style="margin-top:8px">لا يوجد مخزون بطيء واضح.</div>';

    var winHtml = winners.length ? t('<th>الصنف</th><th>مباع 30 يوم</th><th>إيراد</th><th>مجمل ربح</th><th>هامش</th>',
      winners.map(function(r){ return '<tr><td>'+esc2(r.name)+'</td><td>'+ar(r.sold30)+'</td><td>'+money(r.rev30)+'</td><td class="ok">'+money(r.gross30)+'</td><td>'+pct(r.margin)+'</td></tr>'; }).join('')) : '<div class="mut" style="margin-top:8px">لا توجد مبيعات خلال 30 يوم.</div>';

    return '<div class="card"><b>🚦 قرارات جاهزة (آخر 30 يوم)</b>' +
      '<details open style="margin-top:8px"><summary><b style="font-size:13px">🏆 الأكثر ربحاً — وفّرها دايمًا</b></summary>'+winHtml+'</details>' +
      '<details style="margin-top:8px"><summary><b style="font-size:13px">⚠️ هامش منخفض (&lt; 25%) — عدّل السعر/التكلفة</b></summary>'+lowHtml+'</details>' +
      '<details style="margin-top:8px"><summary><b style="font-size:13px">🐢 مخزون بطيء (&gt; 120 يوم) — سيّل رأس المال</b></summary>'+slowHtml+'</details>' +
      '</div>';
  }

  function plan30() {
    return '<div class="card"><b>🗓️ خطة 30 يوم لزيادة الربح (ملابس بنات)</b>' +
      '<ol style="font-size:13px;margin:8px 0 0;padding-inline-start:18px;line-height:1.9">' +
      '<li><b>أسبوع 1 — قياس:</b> سجّل AOV وUPT والهامش. تأكد إن كل قطعة عليها باركود وسعر واضح.</li>' +
      '<li><b>أسبوع 2 — رفع السلة:</b> اعرض “قطعة مكملة” لكل فاتورة + جهّز 5 لوكات باقة (خصم بسيط على الباقة فقط).</li>' +
      '<li><b>أسبوع 3 — تسييل الراكد:</b> من تقرير الأعمار اختار أقدم 10 قطع، اعمل لهم عرض 7 أيام أو باقة مع قطعة سريعة البيع.</li>' +
      '<li><b>أسبوع 4 — تكرار الشراء:</b> ابعت حملة واتساب للخاملين + كوبون “زيارة ثانية خلال 14 يوم”.</li>' +
      '</ol>' +
      '<div class="mut" style="font-size:12px;margin-top:8px">مقياس النجاح: AOV +15% أو UPT من 1.2 إلى 1.6 أو خفض الراكد 20%.</div></div>';
  }

  function body() {
    if (typeof UN !== 'undefined' && !UN) {
      return '<div class="card empty">🔒 مركز الربح للمالك/المدير فقط<br><br><button class="btn" id="unl">فتح بكلمة السر</button></div>';
    }
    var M = monthMetrics();
    return '<div class="card"><div class="row" style="justify-content:space-between;align-items:center"><b>💹 مركز الربح والقرارات</b><span class="mut" style="font-size:12px">Magd ERP v2.0.0</span></div>' +
      '<div class="mut" style="font-size:12px;margin-top:4px">أرقام سريعة + قرارات ترفع الربح بدون تخمين.</div></div>' +
      '<div class="kpi2">' +
      mini('مبيعات آخر 30 يوم', money(M.rev30)) +
      mini('مجمل ربح 30 يوم', money(M.gross30)) +
      mini('هامش 30 يوم', pct(M.margin30)) +
      mini('متوسط الفاتورة', money(M.aov30)) +
      mini('قطع/فاتورة', ar(M.upt)) +
      mini('مصاريف الشهر', money(M.exp)) +
      '</div>' +
      breakEvenHtml(M) +
      discountSim(M) +
      actionTable() +
      plan30() +
      '<div class="full" style="margin-top:8px"><button class="btn g" id="profFlow">💰 تقرير السيولة</button><button class="btn g" id="profAge">⏳ أعمار المخزون</button><button class="btn g" id="profHealth">🩺 صحة البيانات</button><button class="btn g" id="profDash">📊 الداشبورد</button></div>';
  }

  function mini(label, value) {
    return '<div class="card"><small style="color:var(--mut)">' + esc2(label) + '</small><b style="display:block;font-size:20px;margin-top:4px">' + value + '</b></div>';
  }

  function ctl() {
    var b0=g('profFlow'), b1=g('profAge'), b2=g('profHealth'), b3=g('profDash');
    if(b0) b0.onclick=function(){ try{go('tools');TOOL='flow';render();}catch(e){} };
    if(b1) b1.onclick=function(){ try{go('tools');TOOL='age';render();}catch(e){} };
    if(b2) b2.onclick=function(){ try{go('tools');TOOL='health';render();}catch(e){} };
    if(b3) b3.onclick=function(){ try{go('dash');}catch(e){} };
  }

  try { if (!TL2.some(function(t){return t&&t[0]==='profit';})) TL2.push(['profit','💹','مركز الربح']); } catch(e){}

  try {
    var _tb = toolBody;
    toolBody = function(k){ if(k==='profit'){ try{return body();}catch(e){return '<div class="card bad">خطأ: '+esc2(e&&e.message||e)+'</div>';} } return _tb.apply(this,arguments); };
  } catch(e){}
  try {
    var _tc = toolCtl;
    toolCtl = function(k){ if(k==='profit'){ try{ctl();}catch(e){} return; } return _tc.apply(this,arguments); };
  } catch(e){}

  try { window.mdxProfit = { monthMetrics: monthMetrics, productMarginRows: productMarginRows }; } catch(e){}
})();

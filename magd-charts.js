/* ============================================================
   Magd ERP v2.1.0 — magd-charts.js
   موجة 2: رسوم تحليلية متقدمة (Pareto/RFM/Run-rate/شذوذ/Small multiples/Sankey/Cohort).
   قراءة فقط — لا يغيّر بيانات الأعمال.
   ============================================================ */
(function () {
  'use strict';
  if (typeof S === 'undefined') return;
  var DAY = 86400000;
  function n(x) { var v = +x; return isFinite(v) ? v : 0; }
  function ar(x) { try { return (Math.round(n(x) * 100) / 100).toLocaleString('en-US'); } catch (e) { return String(Math.round(n(x))); } }
  function money(x) { try { return fmt(x); } catch (e) { return ar(x) + ' ج'; } }
  function pct(x) { return ar(Math.round(n(x) * 10) / 10) + '%'; }
  function esc2(s) { try { return esc(s); } catch (e) { return String(s == null ? '' : s); } }
  function dt(ts) { try { return ts ? new Date(n(ts)).toLocaleDateString('en-GB') : '—'; } catch (e) { return '—'; } }
  function sum(a, f) { var t = 0; (a || []).forEach(function (x) { t += f(x); }); return t; }
  function M() { try { return window.mdxVision && window.mdxVision.getModel ? window.mdxVision.getModel() : null; } catch (e) { return null; } }

  function sec(title, sub, body, wide, vd) {
    var subH = vd ? '<span class="mut" style="font-size:10px;text-decoration:underline dotted;cursor:pointer" data-vd="' + esc2(vd) + '">' + esc2(sub) + ' ❓</span>' : '<span class="mut" style="font-size:10px">' + esc2(sub || '') + '</span>';
    return '<div class="card" style="grid-column:span ' + (wide || 6) + '"><div class="row" style="justify-content:space-between;align-items:center"><b style="font-size:14px">' + esc2(title) + '</b>' + subH + '</div><div style="margin-top:8px">' + body + '</div></div>';
  }

  /* 21/24 Pareto 80/20 */
  function pareto(items, valFn, labelFn, vdFn, title) {
    var arr = (items || []).map(function (x) { return { o: x, v: Math.max(0, n(valFn(x))) }; }).filter(function (x) { return x.v > 0; }).sort(function (a, b) { return b.v - a.v; }).slice(0, 10);
    var tot = sum(arr, function (x) { return x.v; });
    if (!tot) return '<div class="mut">لا بيانات كافية للرسم.</div>';
    var W = 620, H = 220, L = 36, R = 30, T = 12, B = 44, iw = W - L - R, ih = H - T - B, bw = iw / Math.max(1, arr.length) * 0.65;
    var cum = 0, bars = '', line = [], dots = '', labels = '', grid = '';
    [0, 25, 50, 75, 100].forEach(function (p) {
      var y = T + ih - p / 100 * ih;
      grid += '<line x1="' + L + '" y1="' + y.toFixed(1) + '" x2="' + (W - R) + '" y2="' + y.toFixed(1) + '" stroke="#e5e7eb" stroke-dasharray="3 3"/><text x="' + (L - 3) + '" y="' + (y + 3).toFixed(1) + '" text-anchor="end" font-size="8" fill="#9ca3af">' + p + '%</text>';
    });
    arr.forEach(function (it, i) {
      cum += it.v; var cp = cum / tot * 100;
      var x = L + (i + 0.5) * (iw / arr.length) - bw / 2;
      var bh = (it.v / tot) * ih; // نسبة من الإجمالي للعرض البصري
      var y = T + ih - (it.v / arr[0].v) * ih;
      var ly = T + ih - cp / 100 * ih;
      var lx = L + (i + 0.5) * (iw / arr.length);
      bars += '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(2, (T + ih - y)).toFixed(1) + '" rx="4" fill="#0f766e" fill-opacity="0.82" data-vd="' + esc2(vdFn(it.o)) + '" style="cursor:pointer"><title>' + esc2(labelFn(it.o)) + ': ' + esc2(money(it.v)) + ' (' + esc2(pct(cp)) + ' تراكمي)</title></rect>';
      line.push((i ? 'L' : 'M') + lx.toFixed(1) + ',' + ly.toFixed(1));
      dots += '<circle cx="' + lx.toFixed(1) + '" cy="' + ly.toFixed(1) + '" r="3" fill="#f59e0b" data-vd="' + esc2(vdFn(it.o)) + '" style="cursor:pointer"></circle>';
      var lb = String(labelFn(it.o)).slice(0, 8);
      labels += '<text x="' + lx.toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="8" fill="#6b7280">' + esc2(lb) + '</text>';
    });
    var cut = T + ih - 80 / 100 * ih;
    return '<div style="overflow:auto"><svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" style="max-width:100%;height:auto;display:block">' + grid +
      '<line x1="' + L + '" y1="' + cut.toFixed(1) + '" x2="' + (W - R) + '" y2="' + cut.toFixed(1) + '" stroke="#ef4444" stroke-dasharray="5 4"/><text x="' + (W - R + 2) + '" y="' + (cut + 3).toFixed(1) + '" font-size="8" fill="#ef4444">80%</text>' +
      bars + '<path d="' + line.join(' ') + '" fill="none" stroke="#f59e0b" stroke-width="2"/>' + dots + labels + '</svg></div>' +
      '<div class="mut" style="font-size:10px">الأعمدة = القيمة، الخط الذهبي = التراكمي%. اللي قبل خط 80% هم أهم ' + title + '.</div>';
  }

  /* 25 RFM scatter */
  function rfm(Md) {
    var list = (Md.customers || []).filter(function (c) { return n(c.n) > 0; });
    if (!list.length) return '<div class="mut">لا بيانات عملاء كافية.</div>';
    var t = n(Md.t);
    var pts = list.map(function (c) { var rec = Math.max(0, (t - n(c.last)) / DAY); return { c: c, rec: rec, freq: n(c.n), mon: n(c.rev), prof: n(c.profit) }; });
    var maxR = Math.max.apply(null, pts.map(function (p) { return p.rec; }).concat([1]));
    var maxF = Math.max.apply(null, pts.map(function (p) { return p.freq; }).concat([1]));
    var maxM = Math.max.apply(null, pts.map(function (p) { return p.mon; }).concat([1]));
    var W = 620, H = 260, L = 44, R = 16, Tm = 14, B = 34, iw = W - L - R, ih = H - Tm - B;
    var grid = [0, 25, 50, 75, 100].map(function (p) { var y = Tm + ih - p / 100 * ih; return '<line x1="' + L + '" y1="' + y.toFixed(1) + '" x2="' + (W - R) + '" y2="' + y.toFixed(1) + '" stroke="#e5e7eb" stroke-dasharray="3 3"/>'; }).join('');
    var dots = pts.slice(0, 30).map(function (p) {
      // يسار = أحدث، يمين = أقدم (مقلوب عشان الأفضل يبقى يسار فوق)
      var x = L + (1 - p.rec / Math.max(maxR, 1)) * iw;
      var y = Tm + ih - (p.freq / Math.max(maxF, 1)) * ih;
      var r = 4 + (p.mon / Math.max(maxM, 1)) * 14;
      var col = p.prof >= 0 ? '#0f766e' : '#ef4444';
      return '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + r.toFixed(1) + '" fill="' + col + '" fill-opacity="0.45" stroke="' + col + '" data-vd="customer:' + esc2(p.c.key) + '" style="cursor:pointer"><title>' + esc2(p.c.name) + ' — آخر نشاط منذ ' + ar(Math.round(p.rec)) + ' يوم · تكرار ' + ar(p.freq) + ' · إنفاق ' + esc2(money(p.mon)) + '</title></circle>';
    }).join('');
    return '<div style="overflow:auto"><svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" style="max-width:100%;height:auto;display:block">' + grid + dots +
      '<line x1="' + L + '" y1="' + (Tm + ih) + '" x2="' + (W - R) + '" y2="' + (Tm + ih) + '" stroke="#9ca3af"/><line x1="' + L + '" y1="' + Tm + '" x2="' + L + '" y2="' + (Tm + ih) + '" stroke="#9ca3af"/>' +
      '<text x="' + (W / 2) + '" y="' + (H - 4) + '" text-anchor="middle" font-size="9" fill="#6b7280">الأحدث ← القرب (Recency) → الأقدم</text>' +
      '<text x="12" y="' + (Tm + ih / 2) + '" text-anchor="middle" font-size="9" fill="#6b7280" transform="rotate(-90 12 ' + (Tm + ih / 2) + ')">التكرار (Frequency)</text>' +
      '</svg></div><div class="mut" style="font-size:10px">حجم الفقاعة = قيمة الإنفاق. اللون = ربح (أخضر) / خسارة (أحمر). اضغط الفقاعة.</div>';
  }

  /* 22 Run-rate */
  function runRate(Md) {
    var A = Md.series.rev || []; if (!A.length) return '<div class="mut">لا بيانات.</div>';
    var cum = [], s = 0; A.forEach(function (v) { s += n(v); cum.push(s); });
    var avg = cum.length ? (cum[cum.length - 1] / cum.length) : 0;
    var proj = cum.map(function (_, i) { return avg * (i + 1); });
    var W = 620, H = 220, L = 44, R = 12, T = 14, B = 30, iw = W - L - R, ih = H - T - B;
    var mx = Math.max.apply(null, cum.concat(proj, [1]));
    function X(i) { return L + (cum.length === 1 ? iw / 2 : i * iw / (cum.length - 1)); }
    function Y(v) { return T + ih - (v / mx) * ih; }
    function path(arr) { return arr.map(function (v, i) { return (i ? 'L' : 'M') + X(i).toFixed(1) + ',' + Y(v).toFixed(1); }).join(' '); }
    var grid = [0, .25, .5, .75, 1].map(function (f) { var v = mx * f, y = Y(v); return '<line x1="' + L + '" y1="' + y.toFixed(1) + '" x2="' + (W - R) + '" y2="' + y.toFixed(1) + '" stroke="#e5e7eb" stroke-dasharray="3 3"/><text x="' + (L - 3) + '" y="' + (y + 3).toFixed(1) + '" text-anchor="end" font-size="8" fill="#9ca3af">' + ar(Math.round(v)) + '</text>'; }).join('');
    var hits = cum.map(function (_, i) { return '<rect x="' + (X(i) - 10).toFixed(1) + '" y="' + T + '" width="20" height="' + ih + '" fill="transparent" data-vd="day:' + Md.days[i].ts + '" style="cursor:pointer"><title>' + esc2(Md.days[i].label) + ' — فعلي ' + esc2(money(cum[i])) + ' / متوقع ' + esc2(money(proj[i])) + '</title></rect>'; }).join('');
    return '<div style="overflow:auto"><svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" style="max-width:100%;height:auto;display:block">' + grid +
      '<path d="' + path(proj) + '" fill="none" stroke="#94a3b8" stroke-width="2" stroke-dasharray="6 4"/><path d="' + path(cum) + '" fill="none" stroke="#0f766e" stroke-width="2.5"/>' + hits + '</svg></div>' +
      '<div class="mut" style="font-size:10px">تركواز = تراكمي فعلي · رمادي متقطع = مسار متوقع بنفس المتوسط. الفجوة = فرصة أو خطر.</div>';
  }

  /* 30 Anomaly */
  function anomalies(Md) {
    var A = Md.series.profit || []; if (A.length < 5) return { html: '<div class="mut">بيانات قليلة لاكتشاف الشذوذ.</div>', list: [] };
    var mean = sum(A, function (v) { return n(v); }) / A.length;
    var variance = sum(A, function (v) { var d = n(v) - mean; return d * d; }) / A.length;
    var sd = Math.sqrt(variance) || 1;
    var items = [];
    A.forEach(function (v, i) {
      var z = (n(v) - mean) / sd;
      if (Math.abs(z) >= 1.5) items.push({ i: i, day: Md.days[i], v: n(v), z: z, vd: 'day:' + Md.days[i].ts });
    });
    if (!items.length) return { html: '<div class="card" style="background:#f0fdf4;border:1px solid #bbf7d0"><b style="color:#166534">✅ لا شذوذ واضح</b><div class="mut" style="font-size:11px;margin-top:4px">الأيام ضمن الانحراف المعتاد عن المتوسط (' + esc2(money(mean)) + ').</div></div>', list: [] };
    var h = '<div class="tw"><table><thead><tr><th>اليوم</th><th>الربح</th><th>الانحراف</th><th>النوع</th></tr></thead><tbody>' + items.map(function (it) {
      return '<tr data-vd="' + esc2(it.vd) + '" style="cursor:pointer"><td><b>' + esc2(it.day.label) + '</b></td><td>' + esc2(money(it.v)) + '</td><td>' + esc2(ar(Math.round(it.z * 100) / 100)) + 'σ</td><td style="color:' + (it.z < 0 ? '#ef4444' : '#10b981') + '">' + (it.z < 0 ? '🔻 هبوط غير معتاد' : '🔺 قفزة غير معتادة') + '</td></tr>';
    }).join('') + '</tbody></table></div>';
    return { html: h, list: items };
  }

  /* 29 Small multiples */
  function smallMultiples(Md) {
    if (!Md.sc || !Md.sc.all || !(Md.sc.list || []).length) return '<div class="mut">فعّل «كل الشركات» لمقارنة شكل الأداء جنب بعض.</div>';
    var comps = Md.sc.list.map(function (c) {
      var mm = window.mdxVision && window.mdxVision.getModel ? (function () { try { window.mdxVision.setScope(c.id); var m = window.mdxVision.getModel(); window.mdxVision.setScope('__all'); return m; } catch (e) { return null; } })() : null;
      return { c: c, m: mm };
    });
    // fallback simple
    var h = '<div class="mdx-grid">';
    (Md.sc.list || []).forEach(function (c, i) {
      var rev = 0, net = 0; (S.sales || []).forEach(function (x) { var co = (x && x.co) || 'co-main'; if (co === c.id) { rev += n(x.qty) * n(x.price); net += n(x.qty) * (n(x.price) - n(x.cost)); } });
      (S.pt || []).forEach(function (x) { if (((x && x.co) || 'co-main') === c.id) net += n(x.fee) - n(x.cost); });
      (S.expenses || []).forEach(function (x) { if (((x && x.co) || 'co-main') === c.id) net -= n(x.amt); });
      var mx = Math.max(rev, Math.abs(net), 1);
      h += '<div class="card mdx-w" style="--sp:4;cursor:pointer" data-vd="company:' + esc2(c.id) + '"><b style="font-size:12px">' + esc2(c.name) + '</b>' +
        '<div style="margin-top:8px"><div class="mut" style="font-size:10px">مبيعات</div><div style="background:#e5e7eb;border-radius:999px;height:8px"><div style="width:' + (rev / mx * 100).toFixed(1) + '%;height:100%;background:#0f766e;border-radius:999px"></div></div>' +
        '<div class="mut" style="font-size:10px;margin-top:6px">صافي</div><div style="background:#e5e7eb;border-radius:999px;height:8px"><div style="width:' + (Math.abs(net) / mx * 100).toFixed(1) + '%;height:100%;background:' + (net >= 0 ? '#f59e0b' : '#ef4444') + ';border-radius:999px"></div></div>' +
        '<div style="font-size:11px;margin-top:6px">' + esc2(money(net)) + '</div></div></div>';
    });
    h += '</div><div class="mut" style="font-size:10px;margin-top:6px">نفس المقياس لكل شركة — اضغط أي شركة للتفاصيل.</div>';
    return h;
  }

  /* 27 Sankey-lite */
  function sankey(Md) {
    var c = Md.cur;
    var nodes = [
      { l: 'مبيعات', v: c.rev, col: '#0f766e' },
      { l: 'تكلفة بضاعة', v: c.cost, col: '#ef4444' },
      { l: 'مجمل ربح', v: Math.max(0, c.gross), col: '#2563eb' },
      { l: 'دفع إلكتروني (صافي)', v: Math.max(0, c.ep), col: '#06b6d4' },
      { l: 'مصروفات', v: c.ex, col: '#f59e0b' },
      { l: 'صافي نهائي', v: Math.max(0, c.net), col: c.net >= 0 ? '#10b981' : '#ef4444' }
    ];
    var mx = Math.max.apply(null, nodes.map(function (x) { return Math.abs(x.v); }).concat([1]));
    return nodes.map(function (x) {
      var w = Math.max(3, Math.abs(x.v) / mx * 100);
      return '<div style="margin:7px 0"><div class="row" style="justify-content:space-between"><span style="font-size:12px">' + esc2(x.l) + '</span><b style="font-size:12px">' + esc2(money(x.v)) + '</b></div><div style="background:#e5e7eb;border-radius:999px;height:14px;overflow:hidden"><div style="width:' + w.toFixed(1) + '%;height:100%;background:' + x.col + ';border-radius:999px"></div></div></div>';
    }).join('') + '<div class="mut" style="font-size:10px">تبسيط لتدفق الفلوس (Sankey-lite): كل بند بنسبة من الأكبر. اضغط المكوّنات من شجرة KPI للتفاصيل.</div>';
  }

  /* 23 Cohort */
  function cohort(Md) {
    var sales = Md.sales || [];
    var byCust = {};
    sales.forEach(function (s) { var k = (s.cust || s.name || '').trim() || (s.pid || ''); if (!k) return; if (!byCust[k]) byCust[k] = []; byCust[k].push(n(s.date || s.d)); });
    var months = {};
    Object.keys(byCust).forEach(function (k) {
      var arr = byCust[k].sort(function (a, b) { return a - b; });
      var fd = new Date(arr[0]); var m0 = fd.getFullYear() + '-' + ('0' + (fd.getMonth() + 1)).slice(-2);
      if (!months[m0]) months[m0] = { total: 0, ret: {} };
      months[m0].total++;
      var seen = {};
      arr.forEach(function (d) { var dd = new Date(d); var m = dd.getFullYear() + '-' + ('0' + (dd.getMonth() + 1)).slice(-2); if (m !== m0) seen[m] = 1; });
      Object.keys(seen).forEach(function (m) { months[m0].ret[m] = (months[m0].ret[m] || 0) + 1; });
    });
    var keys = Object.keys(months).sort().slice(-6);
    if (!keys.length) return '<div class="mut">لا بيانات كافية لشبكة الولاء (تحتاج عملاء متكررين بأسماء/معرّفات).</div>';
    var head = '<tr><th>دفعة أول شراء</th><th>عملاء</th>' + keys.map(function (_, i) { return '<th>شهر +' + i + '</th>'; }).join('') + '</tr>';
    var body = keys.map(function (m0, ri) {
      var row = months[m0];
      var cells = keys.map(function (mk, ci) {
        if (ci < ri) return '<td class="mut">—</td>';
        if (ci === ri) return '<td style="background:#dbeafe;font-weight:700">100%</td>';
        var v = row.ret[mk] || 0, p = row.total ? v / row.total * 100 : 0;
        var bg = p >= 40 ? '#bbf7d0' : p >= 15 ? '#fef3c7' : '#fee2e2';
        return '<td style="background:' + bg + '">' + (p ? pct(p) : '0%') + '</td>';
      }).join('');
      return '<tr><td><b>' + esc2(m0) + '</b></td><td>' + ar(row.total) + '</td>' + cells + '</tr>';
    }).join('');
    return '<div class="tw"><table><thead>' + head + '</thead><tbody>' + body + '</tbody></table></div><div class="mut" style="font-size:10px;margin-top:6px">قراءة الولاء: كل صف = عملاء بدأوا في شهر، والخلايا = كم % رجعوا يشتروا. يعتمد على اسم/معرّف العميل المسجّل.</div>';
  }

  function buildExtra() {
    var Md = M(); if (!Md) return '';
    var an = anomalies(Md);
    var h = '<div class="mdx-grid" style="margin-top:10px">';
    h += '<div class="card mdx-w" style="--sp:12"><b style="font-size:14px">🔬 تحليلات متقدمة (موجة 2)</b><div class="mut" style="font-size:10px">Pareto 80/20 · RFM · Run-rate · شذوذ · مقارنة شركات · تدفق فلوس · Cohort — كلها قابلة للضغط.</div></div>';
    h += sec('Pareto 80/20 — المنتجات', 'مين بيعمل معظم الربح', pareto(Md.products, function (x) { return x.profit; }, function (x) { return x.name; }, function (x) { return 'product:' + x.key; }, 'المنتجات'), 6, 'chart:pareto');
    h += sec('Pareto 80/20 — العملاء', 'مين بيعمل معظم الربح', pareto(Md.customers, function (x) { return x.profit; }, function (x) { return x.name; }, function (x) { return 'customer:' + x.key; }, 'العملاء'), 6, 'chart:pareto');
    h += sec('RFM العملاء (قرب/تكرار/قيمة)', 'فقاعة = عميل، اضغطها', rfm(Md), 6, 'chart:rfm');
    h += sec('Run-rate — تراكمي فعلي vs متوقع', 'الفجوة عن المسار', runRate(Md), 6, 'chart:runrate');
    h += sec('مقارنة الشركات (Small multiples)', 'نفس المقياس جنب بعض', smallMultiples(Md), 6, 'chart:smallm');
    h += sec('تدفق الفلوس (Sankey-lite)', 'من المبيعات للصافي', sankey(Md), 6, 'chart:sankey');
    h += sec('شذوذ الأيام (Anomaly)', 'أيام خارج المعتاد', an.html, 6, 'chart:anomaly');
    h += sec('Cohort ولاء العملاء', 'مين رجع يشتري', cohort(Md), 6, 'chart:cohort');
    h += '</div>';
    return h;
  }

  function chartExplain(key) {
    var map = {
      pareto: { t: 'Pareto 80/20', how: 'الأعمدة مرتبة من الأكبر للأصغر، والخط الذهبي هو التراكمي. العناصر اللي قبل 80% هي اللي بتصنع معظم النتيجة — ركّز عليها.', kpi: ['kpi:net', 'kpi:rev'] },
      rfm: { t: 'RFM العملاء', how: 'كل فقاعة عميل: المحور الأفقي = القرب (الأحدث يسار)، الرأسي = التكرار، الحجم = الإنفاق. اللي فوق يسار وبحجم كبير = ذهب.', kpi: ['kpi:conv', 'kpi:rev'] },
      runrate: { t: 'Run-rate', how: 'التركواز هو مجموعك التراكمي فعليًا، والرمادي المتقطع هو لو كملت بنفس المتوسط. لو التركي تحت الرمادي فأنت متأخر عن المسار.', kpi: ['kpi:rev', 'kpi:net'] },
      smallm: { t: 'Small multiples', how: 'نفس المقياس يتكرر لكل شركة بنفس الشكل — فتقرأ الفرق بالعين بدون خداع مقاييس مختلفة.', kpi: ['kpi:net', 'kpi:rev'] },
      sankey: { t: 'تدفق الفلوس', how: 'يبين الفلوس دخلت منين (مبيعات/دفع) وراحت فين (تكلفة/مصروف) وإيه اللي فضل صافي.', kpi: ['kpi:rev', 'kpi:cost', 'kpi:exp', 'kpi:net'] },
      anomaly: { t: 'شذوذ الأيام', how: 'نقارن ربح كل يوم بمتوسط الفترة والانحراف المعياري. أي يوم أبعد من 1.5σ بيتعلم — مش حكم، تنبيه تراجع أسبابه.', kpi: ['kpi:net'] },
      cohort: { t: 'Cohort الولاء', how: 'كل صف دفعة عملاء بدأوا في شهر. الأعمدة بتقول كم % منهم رجع يشتري في الشهور التالية. انخفاض سريع = مشكلة ولاء.', kpi: ['kpi:conv'] }
    };
    var d = map[key]; if (!d) return '';
    var h = '<div class="card"><b>📖 ' + esc2(d.t) + '</b><div style="font-size:12px;line-height:1.9;margin-top:6px">' + esc2(d.how) + '</div>';
    h += '<div class="full" style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">' + (d.kpi || []).map(function (k) { var m = (window.mdxVision && window.mdxVision.metricDefs && window.mdxVision.metricDefs[k.slice(4)]) || {}; return '<button class="btn g sm" data-vd="' + esc2(k) + '">' + esc2(m.t || k) + '</button>'; }).join('') + '</div></div>';
    return h;
  }

  window.mdxCharts = { buildExtra: buildExtra, chartExplain: chartExplain, pareto: pareto, rfm: rfm, runRate: runRate, anomalies: anomalies, smallMultiples: smallMultiples, sankey: sankey, cohort: cohort };
})();

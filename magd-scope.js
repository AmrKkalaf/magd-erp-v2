/* ============================================================
   Magd ERP v2.1.0 — magd-scope.js
   طبقة الشركة الموحّدة لكل أدوات التحليل + شريط قراءة سريع.
   قراءة فقط: تُفلتر نسخة مؤقتة من المصفوفات أثناء بناء التقرير ثم تُرجعها.
   ============================================================ */
(function () {
  'use strict';
  if (typeof S === 'undefined' || typeof TL2 === 'undefined') return;

  var KEYS = ['products', 'sales', 'customers', 'expenses', 'pay', 'dbt', 'pinv', 'sp', 'sl',
    'pt', 'ep', 'epd', 'epp', 'epm', 'wr', 'sv', 'sr', 'off', 'trf', 'rrq', 'emps', 'users', 'br'];
  var TOOLCO = {};
  var depth = 0, stack = [];
  var ANALYTICS = ['epay', 'growth', 'expert', 'flow', 'profit', 'age', 'vision'];
  var PAL = ['#0f766e', '#2563eb', '#f59e0b', '#8b5cf6', '#ef4444', '#06b6d4', '#84cc16', '#f97316'];

  function n(x) { var v = +x; return isFinite(v) ? v : 0; }
  function ar(x) { try { return Math.round(n(x)).toLocaleString('en-US'); } catch (e) { return String(Math.round(n(x))); } }
  function money(x) { try { return fmt(x); } catch (e) { return ar(x) + ' ج'; } }
  function esc2(s) { try { return esc(s); } catch (e) { return String(s == null ? '' : s); } }
  function coList() {
    try { return (window.allowedCos ? window.allowedCos() : (S.companies || [])).filter(function (c) { return c && c.active !== false; }); }
    catch (e) { return (S.companies || []).filter(function (c) { return c && c.active !== false; }); }
  }
  function defCo() { var A = coList(); return (A[0] && A[0].id) || 'co-main'; }
  function coOf(x) { return (x && x.co) || defCo(); }
  function coColor(c, i) { var v = String((c && c.color) || ''); return /^#[0-9a-f]{6}$/i.test(v) ? v : PAL[i % PAL.length]; }
  function current(key) {
    var id = key ? TOOLCO[key] : null;
    if (!id) { try { id = window.activeCo ? window.activeCo() : defCo(); } catch (e) { id = defCo(); } }
    var A = coList().map(function (c) { return c.id; });
    if (id !== '__all' && A.length && A.indexOf(id) < 0) id = A[0] || defCo();
    return id;
  }
  function stats() {
    return coList().map(function (c, i) {
      var rev = 0, net = 0, cnt = 0;
      (S.sales || []).forEach(function (x) { if (coOf(x) === c.id) { rev += n(x.qty) * n(x.price); net += n(x.qty) * (n(x.price) - n(x.cost)); cnt++; } });
      (S.pt || []).forEach(function (x) { if (coOf(x) === c.id) net += n(x.fee) - n(x.cost); });
      (S.expenses || []).forEach(function (x) { if (coOf(x) === c.id) net -= n(x.amt); });
      return { id: c.id, name: c.name || 'شركة', color: coColor(c, i), rev: rev, net: net, cnt: cnt };
    });
  }

  /* الفلترة المؤقتة: كل أدوات التحليل تشوف نفس النطاق بدون تعديل بياناتك */
  window.mdxScopeNow = current;
  window.mdxToolCo = function (key, id) {
    if (id === undefined) return TOOLCO[key] || null;
    TOOLCO[key] = id;
    return id;
  };
  window.mdxUnfilteredS = function (k) {
    var src = stack.length ? stack[0] : S;
    if (!k) return src;
    return (src && src[k]) || (S && S[k]) || [];
  };
  window.mdxScopeAll = function (fn, override) {
    var id = override || current(null), A = coList();
    var allowedIds = A.map(function (c) { return c.id; });
    var allCos = (S.companies || []).filter(function (c) { return c && c.active !== false; });
    var restrictAll = (id === '__all' && allowedIds.length > 0 && allowedIds.length < allCos.length);
    if ((!restrictAll && (id === '__all' || A.length <= 1)) || depth > 0) return fn();
    var b = {}, any = false;
    KEYS.forEach(function (k) {
      if (Array.isArray(S[k])) {
        b[k] = S[k];
        S[k] = restrictAll
          ? S[k].filter(function (x) { return allowedIds.indexOf(coOf(x)) >= 0; })
          : S[k].filter(function (x) { return coOf(x) === id; });
        any = true;
      }
    });
    if (!any) return fn();
    depth++; stack.push(b);
    try { return fn(); }
    finally {
      var bb = stack.pop();
      Object.keys(bb).forEach(function (k) { S[k] = bb[k]; });
      depth--;
    }
  };

  function rail(key) {
    var cur = current(key), A = stats();
    var h = '<div class="card" style="background:var(--surf-2,var(--card));color:var(--tx);border-right:4px solid #0f766e">';
    h += '<div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:6px"><div><b style="font-size:13px">🏢 نطاق التحليل</b>' +
      '<div class="mut" style="font-size:10px">اختر شركة… كل الأرقام والرسوم أدناه تتغير معاك. البيانات مفيهاش شركة بتُحسب على الشركة الرئيسية.</div></div>' +
      '<button class="btn g sm" data-railcsv="' + esc2(key) + '">⬇️ مقارنة الشركات</button></div>';
    h += '<div class="full" style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap">';
    h += '<button class="btn ' + (cur === '__all' ? '' : 'g') + ' sm" data-sco="' + esc2(key) + '|__all" title="عرض كل الشركات جنب بعض">🏢 كل الشركات</button>';
    A.forEach(function (o) {
      var on = cur === o.id;
      h += '<button class="btn ' + (on ? '' : 'g') + ' sm" data-sco="' + esc2(key) + '|' + esc2(o.id) + '" title="' + esc2(o.name) + ' · ' + ar(o.cnt) + ' عملية" ' +
        'style="' + (on ? 'border-color:' + o.color + ';box-shadow:0 0 0 2px ' + o.color + '22' : '') + '">' +
        '<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:' + o.color + ';margin-left:5px"></span>' +
        esc2(o.name) + ' <b style="color:' + (o.net >= 0 ? '#10b981' : '#ef4444') + '">' + esc2(money(o.net)) + '</b></button>';
    });
    h += '</div></div>';
    return h;
  }
  function exportCompare() {
    var out = [['الشركة', 'عدد العمليات', 'المبيعات', 'صافي الربح']];
    stats().forEach(function (o) { out.push([o.name, o.cnt, o.rev, o.net]); });
    try {
      if (window.MDX && window.MDX.downloadCsv) { window.MDX.downloadCsv(out, 'magd-companies-compare.csv'); return; }
      var txt = '\ufeff' + out.map(function (r) { return r.map(function (v) { var s = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; }).join(','); }).join('\n');
      var b = new Blob([txt], { type: 'text/csv;charset=utf-8;' }), u = URL.createObjectURL(b), a = document.createElement('a');
      a.href = u; a.download = 'magd-companies-compare.csv'; document.body.appendChild(a); a.click();
      setTimeout(function () { try { URL.revokeObjectURL(u); a.remove(); } catch (e) {} }, 1200);
    } catch (e) { if (window.MDX) window.MDX.logErr('scope-csv', e); }
  }

  /* شريط الشركات فوق كل أداة تحليل + تطبيق النطاق قبل بناء التقرير */
  try {
    var _tb = toolBody;
    toolBody = function (k) {
      if (ANALYTICS.indexOf(k) < 0) return _tb.apply(this, arguments);
      var self = this, args = arguments;
      var html = window.mdxScopeAll(function () { return _tb.apply(self, args); }, current(k));
      return rail(k) + html;
    };
  } catch (e) { }

  try {
    document.addEventListener('click', function (e) {
      var s = e.target && e.target.closest ? e.target.closest('[data-sco]') : null;
      if (s) {
        var p = s.getAttribute('data-sco').split('|'), key = p[0], id = p[1];
        window.mdxToolCo(key, id);
        try { if (key === 'vision' && window.mdxVisionSetScope) window.mdxVisionSetScope(id); } catch (e) { }
        try { render(); } catch (e) { }
        return;
      }
      var c = e.target && e.target.closest ? e.target.closest('[data-railcsv]') : null;
      if (c) exportCompare();
    });
  } catch (e) { }

  try { window.mdxCompanyRail = rail; window.mdxCompanyStats = stats; } catch (e) { }
})();

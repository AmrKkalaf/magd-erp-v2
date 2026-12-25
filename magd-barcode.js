/* ============================================================
   Magd ERP v2.0.0 — magd-barcode.js
   أداة الباركود: توليد تلقائي للأصناف الناقصة (MGD000001…)،
   كشف التكرار، طباعة ملصقات جماعية على A4، وتصدير CSV.
   - لا تغيّر الأسعار أو المخزون أو أي بيانات بيع.
   - تحافظ على أي باركود موجود كما هو.
   ============================================================ */
(function () {
  'use strict';
  if (typeof S === 'undefined' || typeof TL2 === 'undefined') return;

  var PREFIX = 'MGD';

  /* ---------- أدوات ---------- */
  function prods() {
    return (S.products || []).filter(function (p) { return p && typeof p === 'object'; });
  }
  function bcOf(p) { return String(p && p.barcode != null ? p.barcode : '').trim(); }
  function pad6(n) { var s = String(n); while (s.length < 6) s = '0' + s; return s; }
  function isAscii(s) { return /^[\x20-\x7E]+$/.test(String(s || '')); }
  function money(v) { try { return fmt(v); } catch (e) { return String(v) + ' ج'; } }
  function esc2(s) { try { return esc(s); } catch (e) { return String(s == null ? '' : s); } }

  /* ---------- تحليل ---------- */
  function scan() {
    var list = prods(), seen = {}, dups = {}, missing = [], nonAscii = [];
    list.forEach(function (p) {
      var c = bcOf(p);
      if (!c) { missing.push(p); return; }
      seen[c] = (seen[c] || 0) + 1;
      if (!isAscii(c)) nonAscii.push(p);
    });
    Object.keys(seen).forEach(function (c) { if (seen[c] > 1) dups[c] = seen[c]; });
    var maxSeq = 0;
    Object.keys(seen).forEach(function (c) {
      var m = c.match(new RegExp('^' + PREFIX + '(\\d{6})$'));
      if (m) maxSeq = Math.max(maxSeq, parseInt(m[1], 10) || 0);
    });
    return { total: list.length, missing: missing, dups: dups, nonAscii: nonAscii, maxSeq: maxSeq, codes: seen };
  }

  function generateMissing() {
    var A = scan();
    var codes = {};
    Object.keys(A.codes).forEach(function (c) { codes[c] = 1; });
    var seq = A.maxSeq, n = 0;
    A.missing.forEach(function (p) {
      var code;
      do { seq++; code = PREFIX + pad6(seq); } while (codes[code]);
      codes[code] = 1;
      p.barcode = code;
      p.upd = Date.now();
      n++;
    });
    if (n) {
      try { logA('توليد باركود تلقائي: ' + n + ' صنف'); } catch (e) {}
      try { save(); } catch (e) {}
      try { render(); } catch (e) {}
    }
    return n;
  }

  /* ---------- طباعة الملصقات ---------- */
  var PRINT_CSS = '@media print{' +
    'body>*:not(.ov){display:none!important}' +
    '.ov{position:static;background:none;padding:0}' +
    '.ov .card{width:100%!important;max-width:none!important;border:0!important;box-shadow:none!important;margin:0!important}' +
    '.noprint{display:none!important}' +
    '.bcgrid{display:grid!important;grid-template-columns:repeat(3,1fr)!important;gap:3mm!important}' +
    '.bclabel{break-inside:avoid;page-break-inside:avoid;border:1px dashed #aaa;border-radius:4px;padding:2mm;text-align:center;background:#fff;color:#000}' +
    '.bclabel svg{max-width:100%;height:auto}' +
    '}@page{size:A4;margin:8mm}';

  function addPrintCss() {
    try {
      if (document.getElementById('bcPrintStyle')) return;
      var st = document.createElement('style');
      st.id = 'bcPrintStyle';
      st.textContent = PRINT_CSS;
      document.head.appendChild(st);
    } catch (e) {}
  }
  function removePrintCss() {
    try { var el = document.getElementById('bcPrintStyle'); if (el) el.remove(); } catch (e) {}
  }

  function closeOverlay(o) {
    try { o.remove(); } catch (e) {}
    removePrintCss();
  }

  function labelFor(p) {
    var code = bcOf(p);
    var wrap = document.createElement('div');
    wrap.className = 'bclabel';
    var nm = document.createElement('div');
    nm.style.cssText = 'font-weight:800;font-size:12px;line-height:1.25;min-height:30px;overflow:hidden';
    nm.textContent = p.name || 'منتج';
    wrap.appendChild(nm);
    var barBox = document.createElement('div');
    barBox.style.cssText = 'margin:3px auto;min-height:34px';
    wrap.appendChild(barBox);
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    barBox.appendChild(svg);
    try {
      if (typeof JsBarcode !== 'function') throw new Error('no lib');
      JsBarcode(svg, code, {
        format: 'CODE128', width: 1.5, height: 38, displayValue: true,
        font: 'monospace', fontSize: 12, margin: 2, background: '#ffffff', lineColor: '#000000'
      });
    } catch (e) {
      try { svg.remove(); } catch (_) {}
      var t = document.createElement('div');
      t.style.cssText = 'font-family:monospace;font-size:13px;letter-spacing:1px;padding:8px 0';
      t.textContent = code;
      barBox.appendChild(t);
    }
    var pr = document.createElement('div');
    pr.style.cssText = 'font-size:14px;font-weight:900';
    pr.textContent = money(p.price);
    wrap.appendChild(pr);
    return wrap;
  }

  function openPicker(preselectMissing) {
    addPrintCss();
    var old = document.getElementById('bcov');
    if (old) closeOverlay(old);

    var A = scan();
    var cats = {};
    prods().forEach(function (p) { if (p.cat) cats[p.cat] = 1; });
    var catOpts = ['<option value="">كل التصنيفات</option>'].concat(Object.keys(cats).sort().map(function (c) {
      return '<option value="' + esc2(c) + '">' + esc2(c) + '</option>';
    })).join('');

    var o = document.createElement('div');
    o.id = 'bcov';
    o.className = 'ov';
    o.innerHTML =
      '<div class="card wide" style="max-width:1000px;width:96vw;max-height:92vh;overflow:auto">' +
      '<div class="top"><b>🏷️ طباعة ملصقات الباركود</b><button type="button" class="btn g sm noprint" id="bcx">✕</button></div>' +
      '<div class="noprint" id="bcPicker">' +
      '<div class="mut" style="font-size:12px;margin-top:4px">اختار الأصناف اللي عايز تطبع لها ملصق. المقاس A4 (3 ملصقات في الصف).</div>' +
      '<div class="row" style="gap:8px;margin-top:8px;flex-wrap:wrap">' +
      '<input id="bcq" placeholder="🔍 بحث بالاسم أو الباركود" style="flex:2;min-width:170px">' +
      '<select id="bccat" style="flex:1;min-width:130px">' + catOpts + '</select>' +
      '<label class="mut" style="font-size:12px;display:flex;align-items:center;gap:6px">نسخ لكل صنف <input id="bcopies" type="number" min="1" max="5" value="1" style="width:64px"></label>' +
      '<label class="mut" style="font-size:12px;display:flex;align-items:center;gap:6px"><input id="bcgen" type="checkbox" checked> توليد باركود للناقص</label>' +
      '</div>' +
      '<div class="row" style="gap:6px;margin-top:8px;flex-wrap:wrap">' +
      '<button class="btn g sm" type="button" id="bcAll">تحديد الكل</button>' +
      '<button class="btn g sm" type="button" id="bcNone">إلغاء التحديد</button>' +
      '<button class="btn g sm" type="button" id="bcMiss">الناقص فقط</button>' +
      '<span class="mut" style="font-size:12px;align-self:center">محدد: <b id="bcCount">0</b></span>' +
      '</div>' +
      '<div class="tw" style="margin-top:8px;max-height:45vh;overflow:auto"><table><thead><tr><th style="width:34px"></th><th>الصنف</th><th>الباركود</th><th>السعر</th><th style="width:56px">ملصق</th></tr></thead><tbody id="bcRows"></tbody></table></div>' +
      '<div class="full" style="margin-top:10px;flex-wrap:wrap"><button class="btn" type="button" id="bcPrint">🖨️ طباعة المحدد</button><button class="btn g" type="button" id="bcCancel">إغلاق</button></div>' +
      '</div>' +
      '<div id="bcSheet" style="display:none"></div>' +
      '</div>';
    document.body.appendChild(o);

    var q = o.querySelector('#bcq'), cat = o.querySelector('#bccat'), copies = o.querySelector('#bcopies');
    var rowsEl = o.querySelector('#bcRows'), cntEl = o.querySelector('#bcCount');
    var checked = {};
    if (preselectMissing) A.missing.forEach(function (p) { if (p.id) checked[p.id] = 1; });

    function visible() {
      var term = String(q.value || '').trim().toLowerCase();
      var c = cat.value;
      return prods().filter(function (p) {
        if (c && (p.cat || '') !== c) return false;
        if (term) {
          var hay = (String(p.name || '') + ' ' + bcOf(p)).toLowerCase();
          if (hay.indexOf(term) < 0) return false;
        }
        return true;
      });
    }
    function updateCount() { cntEl.textContent = Object.keys(checked).length; }
    function fill() {
      var list = visible();
      rowsEl.innerHTML = list.map(function (p) {
        var has = !!bcOf(p);
        return '<tr>' +
          '<td><input type="checkbox" data-bcp="' + esc2(p.id) + '"' + (checked[p.id] ? ' checked' : '') + '></td>' +
          '<td>' + esc2(p.name || 'منتج') + '<div class="mut" style="font-size:11px">' + esc2(p.cat || '') + '</div></td>' +
          '<td style="font-family:monospace;direction:ltr;text-align:center">' + (has ? esc2(bcOf(p)) : '<span class="warn">بدون</span>') + '</td>' +
          '<td>' + money(p.price) + '</td>' +
          '<td><button class="btn g sm" type="button" data-bcl="' + esc2(p.id) + '">🏷️</button></td>' +
          '</tr>';
      }).join('') || '<tr><td colspan="5" class="empty">لا توجد أصناف مطابقة</td></tr>';
      rowsEl.querySelectorAll('[data-bcp]').forEach(function (cb) {
        cb.onchange = function () { if (cb.checked) checked[cb.dataset.bcp] = 1; else delete checked[cb.dataset.bcp]; updateCount(); };
      });
      rowsEl.querySelectorAll('[data-bcl]').forEach(function (b) {
        b.onclick = function () { try { if (typeof window.showProductLabel === 'function') window.showProductLabel(b.dataset.bcl); } catch (e) {} };
      });
      updateCount();
    }

    q.oninput = fill;
    cat.onchange = fill;
    o.querySelector('#bcAll').onclick = function () { visible().forEach(function (p) { if (p.id) checked[p.id] = 1; }); fill(); };
    o.querySelector('#bcNone').onclick = function () { checked = {}; fill(); };
    o.querySelector('#bcMiss').onclick = function () { checked = {}; visible().forEach(function (p) { if (p.id && !bcOf(p)) checked[p.id] = 1; }); fill(); };
    o.querySelector('#bcx').onclick = function () { closeOverlay(o); };
    o.querySelector('#bcCancel').onclick = function () { closeOverlay(o); };
    o.onclick = function (e) { if (e.target === o) closeOverlay(o); };

    o.querySelector('#bcPrint').onclick = function () {
      try {
        if (o.querySelector('#bcgen').checked) generateMissing();
        var all = {}; prods().forEach(function (p) { if (p.id) all[p.id] = p; });
        var sel = Object.keys(checked).map(function (id) { return all[id]; }).filter(Boolean);
        if (!sel.length) { try { toast('اختار صنف واحد على الأقل'); } catch (e) {} return; }
        var cp = Math.max(1, Math.min(5, parseInt(copies.value, 10) || 1));
        var total = sel.length * cp;
        if (total > 400) { try { toast('العدد كبير (' + total + ') — قلّل التحديد أو النسخ'); } catch (e) {} return; }
        var grid = document.createElement('div');
        grid.className = 'bcgrid';
        grid.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;margin-top:8px';
        sel.forEach(function (p) { for (var i = 0; i < cp; i++) grid.appendChild(labelFor(p)); });
        var sheet = o.querySelector('#bcSheet');
        sheet.innerHTML = '<div class="row noprint" style="justify-content:space-between;align-items:center;margin-bottom:8px"><b>معاينة ' + total + ' ملصق</b><div class="row" style="gap:6px"><button class="btn" type="button" id="bcDoPrint">🖨️ طباعة</button><button class="btn g" type="button" id="bcBack">رجوع</button></div></div>';
        sheet.appendChild(grid);
        sheet.style.display = 'block';
        o.querySelector('#bcPicker').style.display = 'none';
        o.querySelector('#bcDoPrint').onclick = function () {
          try { window.print(); } catch (e) { try { toast('الطباعة غير متاحة هنا'); } catch (_) {} }
        };
        o.querySelector('#bcBack').onclick = function () { sheet.style.display = 'none'; sheet.innerHTML = ''; o.querySelector('#bcPicker').style.display = 'block'; fill(); };
      } catch (e) { try { toast('تعذر تجهيز الملصقات: ' + (e.message || e)); } catch (_) {} }
    };

    fill();
  }

  /* ---------- تصدير ---------- */
  function exportCsv() {
    try {
      var rows = [['الاسم', 'التصنيف', 'الباركود', 'السعر', 'التكلفة', 'المخزون', 'الوحدة', 'الحالة']];
      prods().forEach(function (p) {
        var c = bcOf(p), st = [];
        if (!c) st.push('بدون باركود');
        else if (!isAscii(c)) st.push('باركود غير ASCII');
        rows.push([p.name || '', p.cat || '', c, +p.price || 0, +p.cost || 0, p.unl ? '∞' : (+p.stock || 0), p.unit || 'قطعة', st.join(' · ')]);
      });
      var txt = rows.map(function (r) {
        return r.map(function (c) { c = String(c == null ? '' : c); if (/^[=+\-@\t\r]/.test(c)) c = "'" + c; return /[",\n\r]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(',');
      }).join('\r\n');
      var a = document.createElement('a');
      var u = URL.createObjectURL(new Blob(['\ufeff' + txt], { type: 'text/csv;charset=utf-8' }));
      a.href = u; a.download = 'magd-barcodes-' + new Date().toISOString().slice(0, 10) + '.csv';
      a.style.display = 'none'; document.body.appendChild(a); a.click();
      setTimeout(function () { try { URL.revokeObjectURL(u); a.remove(); } catch (e) {} }, 800);
      try { toast('تم تصدير قائمة الباركود ✅'); } catch (e) {}
    } catch (e) { try { toast('تعذر التصدير: ' + (e.message || e)); } catch (_) {} }
  }

  /* ---------- شاشة الأداة ---------- */
  function body() {
    if (typeof UN !== 'undefined' && !UN) {
      return '<div class="card empty">🔒 أداة الباركود للمالك فقط<br><br><button class="btn" id="unl">فتح بكلمة السر</button></div>';
    }
    var A = scan();
    var dupN = Object.keys(A.dups).length;
    var rows = A.missing.slice(0, 25).map(function (p) {
      return '<tr><td>' + esc2(p.name || 'منتج') + '</td><td>' + esc2(p.cat || '-') + '</td><td>' + money(p.price) + '</td></tr>';
    }).join('');
    var dupRows = Object.keys(A.dups).slice(0, 10).map(function (c) {
      var names = prods().filter(function (p) { return bcOf(p) === c; }).map(function (p) { return p.name; }).join(' · ');
      return '<tr><td style="font-family:monospace;direction:ltr">' + esc2(c) + '</td><td>' + esc2(names) + '</td></tr>';
    }).join('');
    return '<div class="card">' +
      '<div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px"><b>🏷️ الباركود والملصقات</b><span class="mut" style="font-size:12px">Magd ERP v2.0.0</span></div>' +
      '<div class="mut" style="font-size:12px;margin-top:4px">توليد أكواد داخلية فريدة بصيغة MGD000001، وطباعة ملصقات جاهزة للصق على المنتجات. لا تغيّر الأسعار أو المخزون.</div>' +
      '<div class="lr"><span>إجمالي الأصناف</span><b>' + A.total + '</b></div>' +
      '<div class="lr"><span>أصناف بدون باركود</span><b class="' + (A.missing.length ? 'warn' : 'ok') + '">' + A.missing.length + '</b></div>' +
      '<div class="lr"><span>باركود مكرر</span><b class="' + (dupN ? 'bad' : 'ok') + '">' + dupN + '</b></div>' +
      '<div class="lr"><span>باركود برموز غير مدعومة</span><b class="' + (A.nonAscii.length ? 'warn' : 'ok') + '">' + A.nonAscii.length + '</b></div>' +
      '<div class="full" style="margin-top:10px;flex-wrap:wrap">' +
      '<button class="btn" id="bcGen">⚡ توليد باركود للناقص (' + A.missing.length + ')</button>' +
      '<button class="btn g" id="bcSheetBtn">🖨️ طباعة ملصقات</button>' +
      '<button class="btn g" id="bcCsv">⬇️ تصدير CSV</button>' +
      '</div>' +
      (dupN ? '<div class="warn" style="font-size:12px;margin-top:8px">⚠️ عندك باركود مكرر — المسح ممكن يفتح الصنف الغلط. راجع الجدول تحت وعدّل يدوياً من شاشة المنتجات (مش بنغيّره تلقائياً حفاظاً على الملصقات المطبوعة).</div>' : '') +
      (A.nonAscii.length ? '<div class="warn" style="font-size:12px;margin-top:8px">⚠️ بعض الأكواد فيها حروف عربية/رموز غير مدعومة في CODE128 — استبدلها بأرقام إنجليزي.</div>' : '') +
      '</div>' +
      (A.missing.length ? '<div class="card"><b>أصناف بدون باركود</b><div class="tw" style="margin-top:8px"><table><thead><tr><th>الصنف</th><th>التصنيف</th><th>السعر</th></tr></thead><tbody>' + rows + '</tbody></table></div>' + (A.missing.length > 25 ? '<div class="mut" style="font-size:11px;margin-top:6px">و ' + (A.missing.length - 25) + ' صنف آخر…</div>' : '') + '</div>' : '') +
      (dupN ? '<div class="card"><b>باركود مكرر</b><div class="tw" style="margin-top:8px"><table><thead><tr><th>الكود</th><th>الأصناف</th></tr></thead><tbody>' + dupRows + '</tbody></table></div></div>' : '') +
      '<div class="card"><b>💡 نصائح تشغيلية</b><ol style="font-size:13px;margin:8px 0 0;padding-inline-start:18px">' +
      '<li>اطبع ملصقات الأصناف الجديدة أول ما تدخل المخزن — أسرع بيع وأقل أخطاء كاشير.</li>' +
      '<li>استخدم مسح الباركود بالكاميرا من شاشة البيع بدل البحث بالاسم.</li>' +
      '<li>باركود الموردين (EAN) الأصلي أفضل من الداخلي — سيب الموجود كما هو.</li>' +
      '</ol></div>';
  }

  /* ---------- تسجيل الأداة ---------- */
  try {
    var has = TL2.some(function (t) { return t && t[0] === 'bc'; });
    if (!has) TL2.push(['bc', '🏷️', 'باركود وملصقات']);
  } catch (e) {}

  try {
    var _tb = toolBody;
    toolBody = function (k) {
      if (k === 'bc') {
        try { return body(); }
        catch (e) { return '<div class="card bad">خطأ في أداة الباركود: ' + esc2(e && e.message || e) + '</div>'; }
      }
      return _tb.apply(this, arguments);
    };
  } catch (e) {}

  try {
    var _tc = toolCtl;
    toolCtl = function (k) {
      if (k === 'bc') {
        try {
          var g = function (id) { return document.getElementById(id); };
          if (g('bcGen')) g('bcGen').onclick = function () {
            var n = generateMissing();
            if (n) { try { toast('تم توليد ' + n + ' باركود ✅'); } catch (e) {} }
            else { try { toast('كل الأصناف عندها باركود بالفعل 👍'); } catch (e) {} }
            try { render(); } catch (e) {}
          };
          if (g('bcSheetBtn')) g('bcSheetBtn').onclick = function () { openPicker(false); };
          if (g('bcCsv')) g('bcCsv').onclick = exportCsv;
        } catch (e) { try { console.error('bcCtl', e); } catch (_) {} }
        return;
      }
      return _tc.apply(this, arguments);
    };
  } catch (e) {}

  try {
    window.mdxBarcode = { scan: scan, generateMissing: generateMissing, openPicker: openPicker, exportCsv: exportCsv, body: body };
  } catch (e) {}
})();

/* ============================================================
   Magd ERP v3.7.0 — magd-time.js
   Unified Calendar Time Engine across ALL tabs & BI modules:
   - Presets: day | yesterday | week | month | year | all | custom
   - Smart Arrow Navigation (shifts by Day / Week / Month / Year)
   - User-controlled Defaults (global + per-section) saved in S.timeCfg & localStorage
   - 1-Tap "Link All" Sync Toggle (OFF by default — best UX!)
   - Zero day-31 rollover bugs, zero UTC midnight drift, 100% offline
   ============================================================ */
(function () {
  'use strict';

  var VER = '3.8.0';
  var DAY = 86400000;
  var K_CFG = 'magd_time_cfg';
  var K_ST = 'magd_time_st';

  var MODES = [
    ['day', 'اليوم'],
    ['yesterday', 'أمس'],
    ['week', 'الأسبوع'],
    ['month', 'الشهر'],
    ['year', 'السنة'],
    ['all', 'الكل'],
    ['custom', 'مخصص']
  ];
  var DEF_MODES = [
    ['month', 'الشهر (موصى به)'],
    ['day', 'اليوم'],
    ['yesterday', 'أمس'],
    ['week', 'الأسبوع'],
    ['year', 'السنة'],
    ['all', 'الكل']
  ];
  var SECTIONS = [
    ['main', 'الداش بورد / المبيعات / الدفع / التقارير / شخصي'],
    ['wstmt', 'كشف حركة المحافظ'],
    ['epd', 'مدينو الدفع (افتراضي آمن: الكل)'],
    ['bi', 'بوابة المدير التنفيذية BI'],
    ['cbi', 'مركز ذكاء العملاء BI'],
    ['epay', 'CFO الدفع الإلكتروني'],
    ['profit', 'مركز الربح'],
    ['cash', 'مركز السيولة'],
    ['vision', 'لوحة القيادة البصرية'],
    ['growth', 'تحليل النمو 50'],
    ['expert', 'العقل المالي 35'],
    ['intel', 'الذكاء التحليلي (Data Studio)']
  ];

  var DEFAULT_CFG = {
    globalDefault: 'month',
    linkAll: false,
    perSection: {
      epd: 'all'
    }
  };

  var LISTENERS = {};
  var MEM_ST = {};
  var LINKED_ST = null;

  function esc(x) {
    return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function sod(ts) {
    var d = new Date(ts == null ? Date.now() : ts);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }
  function localIso(ts) {
    var d = new Date(ts == null ? Date.now() : ts);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }
  function dmy(ts) {
    try { return new Date(ts).toLocaleDateString('en-GB'); } catch (e) { return '—'; }
  }
  function validMode(m) {
    return MODES.some(function (x) { return x[0] === m; });
  }
  function loadJson(k) {
    try { var r = localStorage.getItem(k); return r ? JSON.parse(r) : null; } catch (e) { return null; }
  }
  function saveJson(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {}
  }

  function getCfg() {
    var fromS = (typeof S !== 'undefined' && S && S.timeCfg && typeof S.timeCfg === 'object') ? S.timeCfg : null;
    var fromL = loadJson(K_CFG);
    var src = fromS || fromL || {};
    var gd = validMode(src.globalDefault) && src.globalDefault !== 'custom' ? src.globalDefault : DEFAULT_CFG.globalDefault;
    var ps = Object.assign({}, DEFAULT_CFG.perSection, (src.perSection && typeof src.perSection === 'object') ? src.perSection : {});
    return { globalDefault: gd, linkAll: !!src.linkAll, perSection: ps };
  }
  function saveCfg(next) {
    var clean = {
      globalDefault: (validMode(next.globalDefault) && next.globalDefault !== 'custom') ? next.globalDefault : 'month',
      linkAll: !!next.linkAll,
      perSection: Object.assign({}, (next.perSection && typeof next.perSection === 'object') ? next.perSection : {})
    };
    if (typeof S !== 'undefined' && S) {
      S.timeCfg = clean;
      try { if (typeof save === 'function') save(); } catch (e) {}
    }
    saveJson(K_CFG, clean);
    return clean;
  }

  function defaultModeFor(key) {
    var cfg = getCfg();
    var ov = cfg.perSection && cfg.perSection[key];
    if (validMode(ov) && ov !== 'custom') return ov;
    return cfg.globalDefault || 'month';
  }

  function makeFreshState(mode) {
    var d = new Date();
    return {
      mode: validMode(mode) ? mode : 'month',
      y: d.getFullYear(),
      m: d.getMonth(),
      off: 0, // offset in days (day/yesterday) or weeks (week)
      from: localIso(new Date(d.getFullYear(), d.getMonth(), 1).getTime()),
      to: localIso(Date.now())
    };
  }

  function loadAllStates() {
    if (!Object.keys(MEM_ST).length) {
      var stored = loadJson(K_ST);
      if (stored && typeof stored === 'object') {
        Object.keys(stored).forEach(function (k) {
          if (k === '__linked') LINKED_ST = stored[k];
          else MEM_ST[k] = stored[k];
        });
      }
    }
  }
  function persistStates() {
    var out = Object.assign({}, MEM_ST);
    if (LINKED_ST) out.__linked = LINKED_ST;
    saveJson(K_ST, out);
  }

  function getState(key) {
    loadAllStates();
    var cfg = getCfg();
    var useKey = cfg.linkAll ? '__linked' : (key || 'main');
    var st = cfg.linkAll ? LINKED_ST : MEM_ST[useKey];
    if (!st || !validMode(st.mode)) {
      st = makeFreshState(defaultModeFor(cfg.linkAll ? 'main' : (key || 'main')));
      if (cfg.linkAll) LINKED_ST = st;
      else MEM_ST[useKey] = st;
    }
    return st;
  }
  function setState(key, patch, silent) {
    loadAllStates();
    var cfg = getCfg();
    var cur = Object.assign({}, getState(key));
    Object.assign(cur, patch || {});
    if (!validMode(cur.mode)) cur.mode = 'month';
    if (cfg.linkAll) {
      LINKED_ST = cur;
      MEM_ST[key || 'main'] = Object.assign({}, cur);
    } else {
      MEM_ST[key || 'main'] = cur;
    }
    persistStates();
    if (!silent) emit(cfg.linkAll ? '__all' : (key || 'main'));
    return cur;
  }
  function resetAllToDefaults() {
    MEM_ST = {};
    LINKED_ST = null;
    persistStates();
    emit('__all');
  }

  function shiftState(key, delta) {
    var st = Object.assign({}, getState(key));
    delta = Number(delta) || 0;
    if (st.mode === 'month') {
      var d = new Date(st.y, st.m + delta, 1);
      st.y = d.getFullYear(); st.m = d.getMonth();
    } else if (st.mode === 'year') {
      st.y = (Number(st.y) || new Date().getFullYear()) + delta;
    } else if (st.mode === 'day' || st.mode === 'yesterday') {
      st.off = (Number(st.off) || 0) + delta;
    } else if (st.mode === 'week') {
      st.off = (Number(st.off) || 0) + delta;
    } else {
      // Switching arrows when on 'all' or 'custom' switches cleanly to month navigation
      var nd = new Date(st.y, st.m + delta, 1);
      st.mode = 'month'; st.y = nd.getFullYear(); st.m = nd.getMonth();
    }
    return setState(key, st);
  }
  function jumpNow(key) {
    var st = getState(key);
    var d = new Date();
    return setState(key, { y: d.getFullYear(), m: d.getMonth(), off: 0, mode: st.mode === 'all' || st.mode === 'custom' ? defaultModeFor(key) : st.mode });
  }

  function bounds(key) {
    var st = getState(key);
    var now = Date.now(), s0 = sod(now), N = new Date();
    var a = 0, b = now + DAY * 365, pa = 0, pb = 0, label = 'الكل', isCur = true;

    if (st.mode === 'day') {
      var offD = Number(st.off) || 0;
      a = s0 + offD * DAY; b = a + DAY; pa = a - DAY; pb = a;
      isCur = offD === 0;
      label = offD === 0 ? ('اليوم · ' + dmy(a)) : offD === -1 ? ('أمس · ' + dmy(a)) : dmy(a);
    } else if (st.mode === 'yesterday') {
      var offY = (Number(st.off) || 0) - 1;
      a = s0 + offY * DAY; b = a + DAY; pa = a - DAY; pb = a;
      isCur = (Number(st.off) || 0) === 0;
      label = offY === -1 ? ('أمس · ' + dmy(a)) : dmy(a);
    } else if (st.mode === 'week') {
      var offW = Number(st.off) || 0;
      b = s0 + (1 + offW * 7) * DAY; a = b - 7 * DAY; pa = a - 7 * DAY; pb = a;
      isCur = offW === 0;
      label = dmy(a) + ' – ' + dmy(b - DAY);
    } else if (st.mode === 'month') {
      var y = Number(st.y) || N.getFullYear(), m = (st.m != null) ? Number(st.m) : N.getMonth();
      a = new Date(y, m, 1).getTime(); b = new Date(y, m + 1, 1).getTime();
      pa = new Date(y, m - 1, 1).getTime(); pb = a;
      isCur = (y === N.getFullYear() && m === N.getMonth());
      try { label = new Date(y, m, 1).toLocaleDateString('ar-EG', { month: 'long', year: 'numeric' }); }
      catch (e) { label = y + '-' + (m + 1); }
    } else if (st.mode === 'year') {
      var yy = Number(st.y) || N.getFullYear();
      a = new Date(yy, 0, 1).getTime(); b = new Date(yy + 1, 0, 1).getTime();
      pa = new Date(yy - 1, 0, 1).getTime(); pb = a;
      isCur = (yy === N.getFullYear());
      label = 'سنة ' + yy;
    } else if (st.mode === 'custom') {
      a = st.from ? new Date(st.from + 'T00:00:00').getTime() : 0;
      b = st.to ? (new Date(st.to + 'T23:59:59.999').getTime() + 1) : (now + 1);
      if (b <= a) b = a + DAY;
      var len = Math.max(DAY, b - a);
      pa = a - len; pb = a; isCur = false;
      label = (st.from || 'البداية') + ' ← ' + (st.to || 'اليوم');
    } else {
      a = 0; b = now + DAY * 365; pa = 0; pb = 0; isCur = true; label = 'كل الوقت';
    }
    var days = Math.max(1, Math.round((Math.min(b, now + DAY) - a) / DAY));
    if (st.mode === 'all') days = 30;
    return {
      a: a, b: b, pa: pa, pb: pb,
      mode: st.mode, label: label,
      isAll: st.mode === 'all',
      isCustom: st.mode === 'custom',
      isCurrent: isCur,
      from: st.from || '', to: st.to || '',
      y: st.y, m: st.m, off: st.off,
      days: days
    };
  }

  function injectCSS() {
    if (typeof document === 'undefined' || !document.head || document.getElementById('mtStyle')) return;
    var s = document.createElement('style');
    s.id = 'mtStyle';
    s.textContent = [
      '.mt-bar{display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:7px 9px;border-radius:12px;background:var(--card);border:1px solid var(--bd);margin:0 0 10px;max-width:100%}',
      '.mt-bar.compact{padding:5px 7px;background:transparent;border:0;margin:0}',
      '.mt-modes{display:flex;gap:4px;flex-wrap:wrap;max-width:100%}',
      '.mt-btn{flex:0 0 auto;border:1px solid var(--bd);background:var(--surf-2,rgba(148,163,184,.08));color:var(--tx);border-radius:999px;padding:5px 10px;font-size:11.5px;font-weight:700;cursor:pointer;min-height:30px;white-space:nowrap;font-family:inherit}',
      '.mt-btn:hover{border-color:var(--pri)}',
      '.mt-btn.on{background:var(--pri);border-color:var(--pri);color:#fff}',
      '.mt-nav{display:inline-flex;align-items:center;gap:2px;border:1px solid var(--bd);border-radius:999px;padding:1px 3px;background:var(--surf-2,rgba(148,163,184,.08));max-width:100%}',
      '.mt-nav button{border:0;background:transparent;color:var(--tx);cursor:pointer;padding:3px 7px;font-weight:900;border-radius:999px;font-size:11.5px;line-height:1}',
      '.mt-nav button:hover{background:rgba(13,148,136,.15)}',
      '.mt-nav span{font-size:11.5px;font-weight:800;min-width:86px;text-align:center;white-space:nowrap;padding:0 3px}',
      '.mt-tools{display:inline-flex;align-items:center;gap:4px;margin-inline-start:auto;flex-wrap:wrap}',
      '.mt-ico{border:1px solid var(--bd);background:transparent;color:var(--tx);border-radius:999px;padding:4px 8px;font-size:11px;font-weight:700;cursor:pointer;min-height:28px;white-space:nowrap;font-family:inherit}',
      '.mt-ico.on{border-color:var(--pri);background:rgba(13,148,136,.14);color:var(--pri)}',
      '.mt-cus{display:flex;gap:5px;align-items:center;flex-wrap:wrap;width:100%;padding-top:4px}',
      '.mt-cus input[type="date"]{max-width:148px;padding:4px 7px;font-size:11.5px;min-height:30px}',
      '@media(max-width:560px){.mt-btn{padding:4px 8px;font-size:11px;min-height:28px}.mt-nav span{min-width:74px;font-size:11px}.mt-tools{margin-inline-start:0}}'
    ].join('\n');
    document.head.appendChild(s);
  }

  function barHtml(key, opts) {
    injectCSS();
    opts = opts || {};
    key = key || 'main';
    var R = bounds(key);
    var cfg = getCfg();
    var showNav = (R.mode !== 'all' && R.mode !== 'custom');
    var h = '<div class="mt-bar' + (opts.compact ? ' compact' : '') + '" data-mt-root="' + esc(key) + '">' +
      '<div class="mt-modes">' +
      MODES.map(function (m) {
        return '<button type="button" class="mt-btn' + (R.mode === m[0] ? ' on' : '') + '" data-mt-key="' + esc(key) + '" data-mt-mode="' + m[0] + '">' + m[1] + '</button>';
      }).join('') +
      '</div>' +
      (showNav ? '<span class="mt-nav">' +
        '<button type="button" data-mt-key="' + esc(key) + '" data-mt-nav="-1" title="السابق" aria-label="الفترة السابقة">▶</button>' +
        '<span>' + esc(R.label) + '</span>' +
        '<button type="button" data-mt-key="' + esc(key) + '" data-mt-nav="1" title="التالي" aria-label="الفترة التالية">◀</button>' +
      '</span>' : '') +
      '<span class="mt-tools">' +
      ((showNav && !R.isCurrent) ? '<button type="button" class="mt-ico" data-mt-key="' + esc(key) + '" data-mt-now="1" title="الرجوع للفترة الحالية">الآن</button>' : '') +
      '<button type="button" class="mt-ico' + (cfg.linkAll ? ' on' : '') + '" data-mt-link="1" title="' + (cfg.linkAll ? 'ربط الفترات مفعّل: تغيير الفترة ينطبق على كل الشاشات' : 'ربط الفترات متوقف: كل شاشة مستقلة') + '">' + (cfg.linkAll ? '🔗 مربوط' : '🔓 مستقل') + '</button>' +
      '<button type="button" class="mt-ico" data-mt-cfg="1" title="إعدادات الوقت الافتراضية">⏱️</button>' +
      '</span>' +
      (R.isCustom ? '<div class="mt-cus">' +
        '<input type="date" data-mt-from="' + esc(key) + '" value="' + esc(R.from) + '">' +
        '<span style="font-size:11px;color:var(--mut)">إلى</span>' +
        '<input type="date" data-mt-to="' + esc(key) + '" value="' + esc(R.to) + '">' +
        '<button type="button" class="btn sm g" data-mt-key="' + esc(key) + '" data-mt-apply="1" style="min-height:30px;padding:3px 10px;font-size:11.5px">تطبيق</button>' +
      '</div>' : '') +
    '</div>';
    return h;
  }

  function openSettings() {
    var cfg = getCfg();
    var ov = document.createElement('div');
    ov.className = 'ux-ov ov';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.innerHTML = '<div class="ux-md" style="width:min(500px,100%);max-height:90vh;overflow:auto">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">' +
      '<h3 style="margin:0">⏱️ إعدادات نظام الوقت الافتراضي</h3>' +
      '<button type="button" class="btn g sm" id="mtCfgX">✕</button></div>' +
      '<p class="mut" style="font-size:12px;margin:0 0 10px">اختار الفترة الافتراضية اللي يفتح عليها كل قسم، وتحكّم في ربط الفترات بين الشاشات. الإعدادات بتتحفظ وتتزامن مع السحابة.</p>' +
      '<label style="display:block;font-size:12px;font-weight:700;margin-bottom:8px">الوضع الافتراضي العام للنظام' +
      '<select id="mtGd" style="margin-top:4px">' + DEF_MODES.map(function (m) {
        return '<option value="' + m[0] + '"' + (cfg.globalDefault === m[0] ? ' selected' : '') + '>' + m[1] + '</option>';
      }).join('') + '</select></label>' +
      '<label style="display:flex;align-items:center;gap:8px;font-size:12.5px;font-weight:700;padding:8px 10px;border-radius:10px;background:var(--surf-2,rgba(148,163,184,.08));margin-bottom:10px;cursor:pointer">' +
      '<input type="checkbox" id="mtLink" style="width:18px;height:18px"' + (cfg.linkAll ? ' checked' : '') + '> 🔗 ربط الفترات بين كل الشاشات (تغيير الفترة يتطبق على الكل تلقائي)</label>' +
      '<div style="font-size:12px;font-weight:800;margin-bottom:6px">تخصيص افتراضي لكل قسم (اختياري):</div>' +
      '<div style="display:grid;gap:6px;margin-bottom:12px">' +
      SECTIONS.map(function (sc) {
        var cur = (cfg.perSection && cfg.perSection[sc[0]]) || '';
        return '<div style="display:grid;grid-template-columns:1fr 140px;gap:8px;align-items:center;font-size:12px">' +
          '<span>' + esc(sc[1]) + '</span>' +
          '<select data-mt-sc="' + sc[0] + '" style="padding:4px 6px;min-height:32px;font-size:11.5px">' +
          '<option value="">حسب العام</option>' +
          DEF_MODES.map(function (m) { return '<option value="' + m[0] + '"' + (cur === m[0] ? ' selected' : '') + '>' + m[1].replace(' (موصى به)', '') + '</option>'; }).join('') +
          '</select></div>';
      }).join('') + '</div>' +
      '<div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap">' +
      '<button type="button" class="btn g sm" id="mtCfgReset">🔄 تطبيق على الفترات الآن</button>' +
      '<button type="button" class="btn g sm" id="mtCfgC">إلغاء</button>' +
      '<button type="button" class="btn sm" id="mtCfgSv">💾 حفظ</button></div></div>';
    document.body.appendChild(ov);
    var close = function () { ov.remove(); };
    ov.querySelector('#mtCfgX').onclick = close;
    ov.querySelector('#mtCfgC').onclick = close;
    ov.onclick = function (e) { if (e.target === ov) close(); };
    function readForm() {
      var ps = {};
      ov.querySelectorAll('[data-mt-sc]').forEach(function (el) {
        if (el.value) ps[el.getAttribute('data-mt-sc')] = el.value;
      });
      return {
        globalDefault: ov.querySelector('#mtGd').value,
        linkAll: !!ov.querySelector('#mtLink').checked,
        perSection: ps
      };
    }
    ov.querySelector('#mtCfgSv').onclick = function () {
      saveCfg(readForm());
      close();
      emit('__all');
      if (typeof window.uxToast === 'function') window.uxToast('تم حفظ إعدادات الوقت ✅', { type: 'ok' });
    };
    ov.querySelector('#mtCfgReset').onclick = function () {
      saveCfg(readForm());
      resetAllToDefaults();
      close();
      if (typeof window.uxToast === 'function') window.uxToast('تم تطبيق الافتراضي على كل الشاشات ✅', { type: 'ok' });
    };
  }

  function onChange(key, fn) {
    if (fn === null) { delete LISTENERS[key]; return; }
    if (typeof fn !== 'function') return;
    LISTENERS[key] = fn;
  }
  function emit(key) {
    if (key === '__all') {
      var handled = false;
      try {
        if (typeof render === 'function') { render(); handled = true; }
      } catch (e) {}
      Object.keys(LISTENERS).forEach(function (k) {
        try { if (!handled || isModuleActive(k)) LISTENERS[k](); } catch (e) {}
      });
      return;
    }
    if (LISTENERS[key]) {
      try { LISTENERS[key](); return; } catch (e) {}
    }
    try { if (typeof render === 'function') render(); } catch (e) {}
  }
  function isModuleActive(k) {
    if (k === 'bi') return !!document.getElementById('biRoot');
    if (k === 'cbi') return !!document.getElementById('cbiRoot');
    if (k === 'wstmt') return !!document.getElementById('wstmtOv');
    if (k === 'intel') return !!document.getElementById('intelRoot');
    return false;
  }

  function bindGlobalClicks() {
    if (typeof document === 'undefined' || window.__mtBound) return;
    window.__mtBound = true;
    document.addEventListener('click', function (e) {
      var t = e.target && e.target.closest ? e.target : null;
      if (!t) return;
      var md = t.closest('[data-mt-mode]');
      if (md) {
        var key = md.getAttribute('data-mt-key') || 'main';
        var mode = md.getAttribute('data-mt-mode');
        var patch = { mode: mode };
        if (mode === 'day' || mode === 'yesterday' || mode === 'week') patch.off = 0;
        if (mode === 'month' || mode === 'year') { var d = new Date(); patch.y = d.getFullYear(); patch.m = d.getMonth(); }
        setState(key, patch);
        return;
      }
      var nv = t.closest('[data-mt-nav]');
      if (nv) {
        shiftState(nv.getAttribute('data-mt-key') || 'main', Number(nv.getAttribute('data-mt-nav')) || 0);
        return;
      }
      var nw = t.closest('[data-mt-now]');
      if (nw) {
        jumpNow(nw.getAttribute('data-mt-key') || 'main');
        return;
      }
      var ln = t.closest('[data-mt-link]');
      if (ln) {
        var cfg = getCfg();
        var nextLink = !cfg.linkAll;
        var root = ln.closest('[data-mt-root]');
        var curKey = root ? root.getAttribute('data-mt-root') : 'main';
        if (nextLink) LINKED_ST = Object.assign({}, getState(curKey));
        cfg.linkAll = nextLink;
        saveCfg(cfg);
        persistStates();
        if (typeof window.uxToast === 'function') {
          window.uxToast(nextLink ? '🔗 تم ربط كل الشاشات بنفس الفترة' : '🔓 كل شاشة رجعت مستقلة', { type: 'ok' });
        }
        emit('__all');
        return;
      }
      var cf = t.closest('[data-mt-cfg]');
      if (cf) { openSettings(); return; }
      var ap = t.closest('[data-mt-apply]');
      if (ap) {
        var ak = ap.getAttribute('data-mt-key') || 'main';
        var rootA = ap.closest('[data-mt-root]') || document;
        var fEl = rootA.querySelector('[data-mt-from="' + ak + '"]');
        var tEl = rootA.querySelector('[data-mt-to="' + ak + '"]');
        setState(ak, { mode: 'custom', from: fEl ? fEl.value : '', to: tEl ? tEl.value : '' });
      }
    });
  }
  bindGlobalClicks();

  window.mdxTime = {
    version: VER,
    MODES: MODES,
    getCfg: getCfg,
    saveCfg: saveCfg,
    getState: getState,
    setState: setState,
    shiftState: shiftState,
    jumpNow: jumpNow,
    bounds: bounds,
    barHtml: barHtml,
    openSettings: openSettings,
    onChange: onChange,
    resetAllToDefaults: resetAllToDefaults
  };
})();

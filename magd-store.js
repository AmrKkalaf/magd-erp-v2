/* ============================================================
   Magd ERP v2.0.0 — magd-store.js
   تخزين هجين: localStorage (سريع/متوافق) + IndexedDB (مساحة أوسع).
   - يحتفظ بالبيانات الكاملة في IndexedDB كنسخة مرآة.
   - لو localStorage اتملى، بيحفظ نسخة «مصغّرة» (بدون صور) فقط
     بعد التأكد إن الصور نفسها متأكدة في IndexedDB — فلا فقدان بيانات.
   - عند التشغيل: لو IndexedDB أحدث أو localStorage مصغّر، بيعيد
     تحميل البيانات الكاملة تلقائياً.
   - لا يغيّر منطق البيع أو التقارير. كل الدوال اختيارية وآمنة.
   ============================================================ */
(function () {
  'use strict';
  if (typeof S === 'undefined') return;

  var DB_NAME = 'magd-erp-store';
  var DB_VER = 1;
  var STORE = 'kv';
  var KEY = 'main';
  var LOCAL_KEY = (typeof K !== 'undefined' ? K : 'shop_data_v1');

  var db = null;
  var dbReady = null;
  var qTimer = null;
  var hydrating = false;
  var lastSig = '';       // بصمة صور آخر كتابة مؤكدة إلى IndexedDB
  var lastAt = 0;         // وقت آخر كتابة إلى IndexedDB
  var lastSavedAt = 0;    // savedAt وقت آخر كتابة
  var lastBytes = 0;
  var lastErr = '';
  var ready = false;

  /* ---------- أدوات ---------- */
  function now() { return Date.now(); }
  function safeToast(m) { try { if (typeof toast === 'function') toast(m); } catch (e) {} }

  function sigOf(str) {
    var s = String(str || '');
    var h = 5381;
    var t = s.slice(0, 512) + '|' + s.slice(Math.max(0, (s.length >> 1) - 128), (s.length >> 1) + 128) + '|' + s.slice(-256) + '|' + s.length;
    for (var i = 0; i < t.length; i++) { h = ((h << 5) + h + t.charCodeAt(i)) | 0; }
    return (h >>> 0).toString(36);
  }

  // بصمة كل صور/شعارات data: في الحالة — مستقلة عن الترتيب.
  function imageSig(obj) {
    var parts = [];
    (function walk(v) {
      if (!v || typeof v !== 'object') return;
      if (Array.isArray(v)) { for (var i = 0; i < v.length; i++) walk(v[i]); return; }
      Object.keys(v).forEach(function (k) {
        var x = v[k];
        if ((k === 'img' || k === 'logo' || k === 'photo' || k === 'icon') && typeof x === 'string' && x.indexOf('data:') === 0) {
          parts.push(sigOf(x));
          return;
        }
        if (x && typeof x === 'object') walk(x);
      });
    })(obj);
    parts.sort();
    return parts.join(',');
  }

  /* ---------- IndexedDB ---------- */
  function openDb() {
    if (dbReady) return dbReady;
    dbReady = new Promise(function (resolve) {
      try {
        if (!window.indexedDB) { lastErr = 'no-indexeddb'; resolve(null); return; }
        var req = indexedDB.open(DB_NAME, DB_VER);
        req.onupgradeneeded = function (e) {
          try {
            var d = e.target.result;
            if (!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE);
          } catch (x) {}
        };
        req.onsuccess = function (e) { db = e.target.result; ready = true; resolve(db); };
        req.onerror = function (e) { lastErr = 'open:' + ((e.target && e.target.error && e.target.error.name) || 'err'); resolve(null); };
        req.onblocked = function () { lastErr = 'blocked'; resolve(null); };
      } catch (e) { lastErr = 'open-ex:' + (e && e.message || e); resolve(null); }
    });
    return dbReady;
  }

  function idbGet(key) {
    return openDb().then(function (d) {
      if (!d) return null;
      return new Promise(function (resolve) {
        try {
          var tx = d.transaction(STORE, 'readonly');
          var r = tx.objectStore(STORE).get(key);
          r.onsuccess = function () { resolve(r.result || null); };
          r.onerror = function () { lastErr = 'get'; resolve(null); };
        } catch (e) { lastErr = 'get-ex'; resolve(null); }
      });
    });
  }

  function idbPut(key, val) {
    return openDb().then(function (d) {
      if (!d) return false;
      return new Promise(function (resolve) {
        try {
          var tx = d.transaction(STORE, 'readwrite');
          var r = tx.objectStore(STORE).put(val, key);
          r.onsuccess = function () { resolve(true); };
          r.onerror = function () { lastErr = 'put'; resolve(false); };
        } catch (e) { lastErr = 'put-ex'; resolve(false); }
      });
    });
  }

  function idbDel(key) {
    return openDb().then(function (d) {
      if (!d) return false;
      return new Promise(function (resolve) {
        try {
          var tx = d.transaction(STORE, 'readwrite');
          var r = tx.objectStore(STORE).delete(key);
          r.onsuccess = function () { resolve(true); };
          r.onerror = function () { resolve(false); };
        } catch (e) { resolve(false); }
      });
    });
  }

  /* ---------- الكتابة ---------- */
  function writeNow(reason) {
    try {
      if (hydrating) return Promise.resolve(false);
      if (!window.indexedDB) return Promise.resolve(false);
      var sig = imageSig(S);
      var json;
      try { var _wasSlim = !!(S && S.__slim); if (_wasSlim) delete S.__slim; json = JSON.stringify(S); if (_wasSlim) S.__slim = true; }
      catch (e) { lastErr = 'stringify'; return Promise.resolve(false); }
      var payload = {
        s: json,
        savedAt: +(S && S.savedAt) || now(),
        at: now(),
        sig: sig,
        ver: 1,
        bytes: json.length,
        reason: reason || 'save',
        shop: (S && S.shop) || ''
      };
      return idbPut(KEY, payload).then(function (ok) {
        if (ok) {
          lastSig = sig;
          lastAt = payload.at;
          lastSavedAt = payload.savedAt;
          lastBytes = payload.bytes;
          lastErr = '';
        }
        return !!ok;
      });
    } catch (e) { lastErr = 'write-ex'; return Promise.resolve(false); }
  }

  var writes = 0, okWrites = 0;
  function doWrite(reason) {
    writes++;
    return writeNow(reason).then(function (ok) { if (ok) okWrites++; return ok; });
  }

  function scheduleWrite() {
    if (hydrating) return;
    if (qTimer) { try { clearTimeout(qTimer); } catch (e) {} }
    qTimer = setTimeout(function () { qTimer = null; doWrite('queue'); }, 1200);
  }

  // Queue: يُستدعى من save() — جدولة كتابة مؤجلة.
  window.__mdxIdbQueue = function () {
    try { scheduleWrite(); } catch (e) {}
  };

  // Flush: كتابة فورية (تُستدعى عند فشل localStorage أو إغلاق الصفحة).
  window.__mdxIdbFlush = function () {
    try {
      if (qTimer) { try { clearTimeout(qTimer); } catch (e) {} qTimer = null; }
      return doWrite('flush');
    } catch (e) { return Promise.resolve(false); }
  };

  /* ---------- النسخة المصغّرة لـ localStorage ---------- */
  window.__mdxSlimSave = function () {
    try {
      if (!window.indexedDB) return false;
      var curSig = imageSig(S);
      // مسموح نحذف الصور من localStorage فقط لو نفس الصور متأكدة في IndexedDB.
      if (!lastSig || curSig !== lastSig) {
        lastErr = 'slim-unsafe';
        return false;
      }
      var clone;
      try { clone = JSON.parse(JSON.stringify(S)); } catch (e) { return false; }
      if (!clone || typeof clone !== 'object') return false;
      (function strip(v) {
        if (!v || typeof v !== 'object') return;
        if (Array.isArray(v)) { for (var i = 0; i < v.length; i++) strip(v[i]); return; }
        Object.keys(v).forEach(function (k) {
          var x = v[k];
          if ((k === 'img' || k === 'logo' || k === 'photo' || k === 'icon') && typeof x === 'string' && x.indexOf('data:') === 0) {
            v[k] = '';
            return;
          }
          if (x && typeof x === 'object') strip(x);
        });
      })(clone);
      clone.__slim = true;
      try { clone.savedAt = +(S && S.savedAt) || now(); } catch (e) {}
      var slimJson = JSON.stringify(clone);
      try {
        localStorage.setItem(LOCAL_KEY, slimJson);
      } catch (e) {
        // حتى النسخة المصغّرة لم تكفي — نحتفظ بالبيانات الكاملة في IndexedDB ونقلّل نسخة localStorage فقط.
        try {
          if (window.MDX) window.MDX.logErr('store-slim-truncate', 'localStorage slim copy truncated (sales=' + (clone.sales || []).length + ') — full copy remains in IndexedDB');
          clone.log = (clone.log || []).slice(-400);
          clone.sm = (clone.sm || []).slice(-800);
          clone.sales = (clone.sales || []).slice(-4000);
          slimJson = JSON.stringify(clone);
          localStorage.setItem(LOCAL_KEY, slimJson);
        } catch (e2) { lastErr = 'slim-quota'; return false; }
      }
      try { S.__slim = true; } catch (e) {}
      lastErr = '';
      return true;
    } catch (e) { lastErr = 'slim-ex'; return false; }
  };

  /* ---------- إعادة التحميل من IndexedDB ---------- */
  function hydrate(silent) {
    return idbGet(KEY).then(function (rec) {
      try {
        if (!rec || !rec.s) return { ok: false, why: 'empty' };
        // تجهيز بصمة الصور المؤكدة حتى لو لم نحتج التحميل.
        if (rec.sig) lastSig = rec.sig;
        if (rec.at) lastAt = +rec.at || 0;
        if (rec.savedAt) lastSavedAt = +rec.savedAt || 0;
        if (rec.bytes) lastBytes = +rec.bytes || 0;

        var syOn = false;
        try { syOn = !!(typeof SY !== 'undefined' && SY && SY.on); } catch (e) {}
        if (syOn) return { ok: false, why: 'sync-active' };

        var localSlim = false;
        try { localSlim = !!(S && S.__slim); } catch (e) {}
        var localSavedAt = +(S && S.savedAt) || 0;
        var idbSavedAt = +rec.savedAt || 0;

        var hasSession = false;
        try { hasSession = !!(typeof CU !== 'undefined' && CU); } catch (e) {}
        // لا نستبدل بيانات جلسة مفتوحة كاملة إلا لو المحلي مصغّر (ناقص).
        if (hasSession && !localSlim) return { ok: false, why: 'session' };

        var take = localSlim || (idbSavedAt > localSavedAt + 1000);
        if (!take) return { ok: false, why: 'not-newer', localSavedAt: localSavedAt, idbSavedAt: idbSavedAt };

        var obj;
        try { obj = JSON.parse(rec.s); } catch (e) { return { ok: false, why: 'bad-json' }; }
        if (!obj || typeof obj !== 'object') return { ok: false, why: 'bad-obj' };

        var applied = false;
        hydrating = true;
        try {
          if (typeof applyState === 'function') applied = applyState(obj) === true;
        } catch (e) { applied = false; }
        if (!applied) {
          try {
            var c = (typeof cleanState === 'function') ? cleanState(obj) : obj;
            if (c) { S = c; applied = true; }
          } catch (e) {}
          try { hydrating = false; } catch (e) {}
          if (applied) {
            try { localStorage.setItem(LOCAL_KEY, JSON.stringify(S)); } catch (e) { try { window.__mdxSlimSave(); } catch (_) {} }
            try { if (typeof render === 'function') render(); } catch (e) {}
          }
        }
        hydrating = false;
        if (!silent && applied) {
          try { safeToast('تم استرجاع النسخة الكاملة من قاعدة البيانات ✅'); } catch (e) {}
        }
        return { ok: applied, from: 'idb', slim: localSlim, localSavedAt: localSavedAt, idbSavedAt: idbSavedAt };
      } catch (e) {
        hydrating = false;
        return { ok: false, why: 'ex', msg: String(e && e.message || e) };
      }
    });
  }

  /* ---------- تصدير/استعادة ---------- */
  function exportBackup() {
    return idbGet(KEY).then(function (rec) {
      try {
        if (!rec || !rec.s) { safeToast('لا توجد نسخة في IndexedDB بعد'); return false; }
        var obj = JSON.parse(rec.s);
        var meta = { _meta: { source: 'indexeddb', at: new Date(rec.at || now()).toISOString(), savedAt: rec.savedAt || 0, bytes: rec.bytes || 0, shop: rec.shop || '' } };
        var out = Object.assign({}, obj, meta);
        var txt = JSON.stringify(out, null, 2);
        var a = document.createElement('a');
        var u = URL.createObjectURL(new Blob([txt], { type: 'application/json;charset=utf-8' }));
        a.href = u; a.download = 'magd-idb-backup-' + new Date().toISOString().slice(0, 10) + '.json';
        a.style.display = 'none'; document.body.appendChild(a); a.click();
        setTimeout(function () { try { URL.revokeObjectURL(u); a.remove(); } catch (e) {} }, 900);
        safeToast('تم تصدير نسخة IndexedDB ✅');
        return true;
      } catch (e) { safeToast('تعذر التصدير: ' + (e && e.message || e)); return false; }
    });
  }

  function restore() {
    return hydrate(false).then(function (r) {
      if (!r || !r.ok) {
        var why = r && r.why;
        if (why === 'not-newer') safeToast('النسخة المحلية محدّثة بالفعل 👍');
        else if (why === 'empty') safeToast('لا توجد نسخة في IndexedDB');
        else if (why === 'sync-active') safeToast('المزامنة مفعّلة — أوقفها قبل الاستعادة');
        else safeToast('تعذر الاستعادة (' + (why || 'خطأ') + ')');
      }
      return r;
    });
  }

  function info() {
    return idbGet(KEY).then(function (rec) {
      return {
        supported: !!window.indexedDB,
        ready: !!ready,
        hasRecord: !!rec,
        lastAt: lastAt || (rec && +rec.at) || 0,
        lastSavedAt: lastSavedAt || (rec && +rec.savedAt) || 0,
        bytes: lastBytes || (rec && +rec.bytes) || 0,
        sig: !!(lastSig || (rec && rec.sig)),
        localSlim: !!(S && S.__slim),
        writes: writes,
        okWrites: okWrites,
        pending: !!qTimer,
        err: lastErr
      };
    });
  }

  /* ---------- تشغيل أولي ---------- */
  try {
    // قراءة قاعدة البيانات واسترجاع النسخة الكاملة عند الحاجة.
    hydrate(true);
  } catch (e) {}

  // كتابة فورية قبل إغلاق الصفحة/إخفائها حتى لا تضيع آخر تغييرات.
  try {
    window.addEventListener('pagehide', function () { try { window.__mdxIdbFlush(); } catch (e) {} });
    window.addEventListener('beforeunload', function () { try { window.__mdxIdbFlush(); } catch (e) {} });
    document.addEventListener('visibilitychange', function () {
      try { if (document.visibilityState === 'hidden') window.__mdxIdbFlush(); } catch (e) {}
    });
  } catch (e) {}

  try {
    window.mdxStore = {
      info: info,
      writeNow: function () { return writeNow('manual'); },
      flush: function () { return window.__mdxIdbFlush(); },
      load: function () { return hydrate(false); },
      restore: restore,
      exportBackup: exportBackup,
      clear: function () { return idbDel(KEY); },
      imageSig: imageSig,
      _db: function () { return db; }
    };
  } catch (e) {}
})();

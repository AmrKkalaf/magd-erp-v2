/* ============================================================
   Magd ERP v2.0.0 — magd-sec.js
   ترقية تخزين كلمات السر إلى PBKDF2 (ملح فريد لكل كلمة سر).
   - متوافق تماماً مع الهاش القديم (SHA-256 / x-fallback) فلا تفقد
     أي حساب أو كلمة سر موجودة.
   - أي كلمة سر قديمة يتم ترقيتها تلقائياً عند أول دخول ناجح.
   - إذا كان المتصفح لا يدعم WebCrypto (http غير آمن) يرجع تلقائياً
     للطريقة القديمة حتى لا يتعطل النظام.
   ============================================================ */
(function () {
  'use strict';

  var ITER = 120000;           // عدد دورات PBKDF2
  var KEYLEN = 32;             // 256-bit
  var enc = new TextEncoder();
  var LEGACY64 = /^[a-f0-9]{64}$/i;
  var LEGACYFB = /^x[0-9a-f]+$/i;

  function hasWebCrypto() {
    try { return !!(window.crypto && window.crypto.subtle && window.crypto.getRandomValues); }
    catch (e) { return false; }
  }

  function b64(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s);
  }

  function unb64(str) {
    var s = atob(str), out = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }

  /* نفس دالة H القديمة بالضبط — للتحقق من الهاشات القديمة فقط. */
  async function legacy(s) {
    try {
      var b = await crypto.subtle.digest('SHA-256', enc.encode('shop|' + s));
      return Array.prototype.map.call(new Uint8Array(b), function (x) {
        return x.toString(16).padStart(2, '0');
      }).join('');
    } catch (e) {
      var h = 5381, raw = 'shop|' + s;
      for (var i = 0; i < raw.length; i++) h = (h * 33) ^ raw.charCodeAt(i);
      return 'x' + (h >>> 0);
    }
  }

  async function derive(pw, salt, iter) {
    var key = await crypto.subtle.importKey(
      'raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']
    );
    var bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt: salt, iterations: iter, hash: 'SHA-256' },
      key, KEYLEN * 8
    );
    return new Uint8Array(bits);
  }

  /* توليد هاش جديد بالصيغة: p2$<iter>$<saltB64>$<hashB64> */
  async function hash(s) {
    s = String(s == null ? '' : s);
    if (!hasWebCrypto()) return legacy(s);
    try {
      var salt = crypto.getRandomValues(new Uint8Array(16));
      var d = await derive(s, salt, ITER);
      return 'p2$' + ITER + '$' + b64(salt) + '$' + b64(d);
    } catch (e) {
      return legacy(s);
    }
  }

  function safeEq(a, b) {
    a = String(a || ''); b = String(b || '');
    if (a.length !== b.length) return false;
    var diff = 0;
    for (var i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diff === 0;
  }

  /* التحقق: يدعم الصيغة الجديدة والقديمة. */
  async function verify(s, stored) {
    s = String(s == null ? '' : s);
    stored = String(stored == null ? '' : stored);
    if (!stored) return false;

    if (stored.indexOf('p2$') === 0) {
      if (!hasWebCrypto()) return false;
      try {
        var p = stored.split('$');
        var iter = parseInt(p[1], 10), salt = unb64(p[2]), want = p[3];
        if (!(iter >= 10000 && iter <= 2000000)) return false;
        var got = b64(await derive(s, salt, iter));
        return safeEq(got, want);
      } catch (e) {
        return false;
      }
    }

    if (LEGACY64.test(stored) || LEGACYFB.test(stored)) {
      return safeEq(await legacy(s), stored);
    }
    return false;
  }

  function needsUpgrade(stored) {
    return !!stored && String(stored).indexOf('p2$') !== 0;
  }

  function isModern(stored) {
    return !!stored && String(stored).indexOf('p2$') === 0;
  }

  window.PW = {
    hash: hash,
    verify: verify,
    needsUpgrade: needsUpgrade,
    isModern: isModern,
    legacy: legacy,
    available: hasWebCrypto
  };
})();

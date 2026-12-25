/* ============================================================
   Magd ERP v2.3.0 — magd-sec.js
   - تشفير كلمات السر بـ PBKDF2-SHA256 (120,000 دورة + ملح فريد).
   - حماية ضد التخمين (Brute-Force Lockout متدرج).
   - تشفير وفك تشفير النسخ الاحتياطية بـ AES-GCM-256 (WebCrypto).
   ============================================================ */
(function () {
  'use strict';

  var ITER = 120000;
  var KEYLEN = 32;
  var GUARD_KEY = 'magd_pw_guard_v1';
  var enc = new TextEncoder();
  var dec = new TextDecoder();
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

  async function deriveAesKey(passphrase, salt, iter) {
    var base = await crypto.subtle.importKey(
      'raw', enc.encode(String(passphrase || '')), 'PBKDF2', false, ['deriveKey']
    );
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: salt, iterations: iter, hash: 'SHA-256' },
      base,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }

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

  function needsUpgrade(stored) { return !!stored && String(stored).indexOf('p2$') !== 0; }
  function isModern(stored) { return !!stored && String(stored).indexOf('p2$') === 0; }

  /* ---------- حماية ضد تخمين كلمة السر / الـ PIN ---------- */
  function readGuard() {
    try { return JSON.parse(localStorage.getItem(GUARD_KEY) || '{}') || {}; }
    catch (e) { return {}; }
  }
  function writeGuard(o) {
    try { localStorage.setItem(GUARD_KEY, JSON.stringify(o || {})); } catch (e) {}
  }
  var guard = {
    remainingSec: function (scope) {
      var o = readGuard()[scope || 'default'];
      if (!o || !o.until) return 0;
      return Math.max(0, Math.ceil((o.until - Date.now()) / 1000));
    },
    check: function (scope) {
      var rem = guard.remainingSec(scope);
      return { ok: rem <= 0, waitSec: rem };
    },
    fail: function (scope) {
      scope = scope || 'default';
      var all = readGuard();
      var o = all[scope] || { count: 0, until: 0 };
      o.count = (o.count || 0) + 1;
      var waitSec = o.count >= 10 ? 600 : (o.count >= 7 ? 120 : (o.count >= 5 ? 30 : 0));
      o.until = waitSec ? (Date.now() + waitSec * 1000) : 0;
      all[scope] = o;
      writeGuard(all);
      if (o.count >= 5 && typeof logA === 'function') {
        try { logA('تنبيه أمان: محاولات دخول خاطئة متكررة (' + scope + ' · ' + o.count + ')'); } catch (e) {}
      }
      return { count: o.count, waitSec: waitSec };
    },
    reset: function (scope) {
      scope = scope || 'default';
      var all = readGuard();
      delete all[scope];
      writeGuard(all);
    }
  };

  /* ---------- نسخ احتياطية مشفّرة AES-GCM-256 ---------- */
  async function encryptJson(obj, passphrase) {
    if (!hasWebCrypto()) throw new Error('المتصفح لا يدعم WebCrypto (استخدم HTTPS)');
    passphrase = String(passphrase || '');
    if (passphrase.length < 6) throw new Error('كلمة سر النسخة المشفّرة يجب أن تكون 6 أحرف على الأقل');
    var salt = crypto.getRandomValues(new Uint8Array(16));
    var iv = crypto.getRandomValues(new Uint8Array(12));
    var key = await deriveAesKey(passphrase, salt, ITER);
    var plain = enc.encode(JSON.stringify(obj));
    var ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, plain));
    return JSON.stringify({
      _magdEnc: 1,
      alg: 'AES-GCM-256',
      kdf: 'PBKDF2-SHA256',
      iter: ITER,
      salt: b64(salt),
      iv: b64(iv),
      ct: b64(ct),
      at: new Date().toISOString()
    }, null, 2);
  }

  async function decryptJson(textOrObj, passphrase) {
    if (!hasWebCrypto()) throw new Error('المتصفح لا يدعم WebCrypto (استخدم HTTPS)');
    var env = typeof textOrObj === 'string' ? JSON.parse(textOrObj) : textOrObj;
    if (!env || env._magdEnc !== 1 || !env.salt || !env.iv || !env.ct) {
      throw new Error('صيغة الملف المشفّر غير صالحة');
    }
    var iter = Math.min(2000000, Math.max(10000, parseInt(env.iter, 10) || ITER));
    var key = await deriveAesKey(passphrase, unb64(env.salt), iter);
    var ptBuf = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: unb64(env.iv) },
      key,
      unb64(env.ct)
    );
    return JSON.parse(dec.decode(new Uint8Array(ptBuf)));
  }

  window.PW = {
    hash: hash,
    verify: verify,
    needsUpgrade: needsUpgrade,
    isModern: isModern,
    legacy: legacy,
    available: hasWebCrypto,
    guard: guard,
    encryptJson: encryptJson,
    decryptJson: decryptJson
  };
})();

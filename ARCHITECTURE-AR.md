# خطة المعمارية والتطوير المستقبلي — Magd ERP v2.0.0

هذا الملف يوضح **الخطوات العملية** للانتقال من معمارية الملف الواحد (`index.html`) والمستند الواحد (`shop/main`) إلى معمارية معيارية قابلة للتوسع مع الحفاظ على التوافق الكامل مع بيانات المحلات الحالية.

---

## 1) ما تم تنفيذه بالفعل في v2.0.0

- **مزامنة آمنة بدون فقدان بيانات**:
  - إصلاح `mergeRecs()` للاحتفاظ بالسجلات المحلية غير الموجودة في السحابة.
  - دمج `trash` قبل `mergeRecs()` + دمج `products`, `wallets`, `emps`, `sm`, `cl`, `wr`, `pe` بالمعرّف بدل الاستبدال الكامل.
  - حماية `fbPush()` بعلَم `FB.needPush` لمنع إسقاط التعديلات أثناء الرفع.
  - استمرارية `fbApply()` في IndexedDB و`__mdxSlimSave()`.
- **تشديد أمني شامل**:
  - `firestore.rules` جديدة بمبدأ Fail-Closed + صلاحيات RBAC من `members/{uid}` + تحقق من كل 50 حقل في `shop/main` وكل الـ 24 مجموعة مزامنة + سجل تدقيق Append-only.
  - `<meta http-equiv="Content-Security-Policy">` و`robots: noindex` و`referrer` داخل `index.html` (تعمل حتى على GitHub Pages الذي يتجاهل `_headers`).
  - SRI hashes (`sha384`) على سكربتات Firebase CDN المثبّتة (`10.14.1`).
  - حماية CSV Formula Injection + تهريب `'` في `escH` + تحرير الذاكرة بعد `URL.createObjectURL`.
  - دعم `Proxy URL` لاستدعاء Gemini بدون كشف مفتاح API في جهاز العميل، واستخدام هيدر `x-goog-api-key` بدل `?key=`.
- **طبقة أدوات موحّدة (`magd-hooks.js`)**:
  - بداية تفكيك الـ monkey-patching عبر `window.MDX.on()` / `window.MDX.emit()`، وسجل تشخيص أخطاء `window.MDX.getErrors()`.
- **إضافات تشغيلية (`magd-demo.js`)**:
  - وضع بيانات تجريبية واقعية مع نسخة احتياطية واسترجاع بضغطة زر.
  - طباعة فواتير حرارية (`58mm` / `80mm`).
  - إقفال وردية سريع مع حساب العجز/الزيادة وتقرير واتساب للمالك.
- **اختبارات تحقق تلقائية (`tests/verify.mjs`)**:
  - قابلة للتشغيل مباشرة بـ `node tests/verify.mjs` بدون أي اعتماديات خارجية.

---

## 2) خارطة التحول إلى Vite + ES Modules (v2.1+)

1. أنشئ مجلد `src/` وقسّم `index.html` تدريجياً:
   - `src/state/store.js` (`S`, `save`, `cleanState`, `IndexedDB`)
   - `src/sync/firebase.js` (`fbPack`, `fbApply`, `mergeRecs`, `fbPush`)
   - `src/utils/format.js` (`fmt`, `esc`, `csvCell`, `downloadCsv`)
   - `src/modules/` (انقل `magd-*.js` كـ ES Modules تستورد الدوال صراحة بدل `toolBody` monkey-patching)
2. استبدل التفاف `toolBody = function(...)` بتسجيل مركزي عبر `window.MDX` / `registerTool({ id, icon, label, render, mount })`.
3. فعّل `npm run build` لإخراج نسخة `dist/` ثابتة وصغيرة ومتحقق منها.

---

## 3) خارطة المزامنة متعددة المحلات (Multi-Tenant)

للتوسع إلى أكثر من محل/عميل على نفس مشروع Firebase:

```text
shops/{shopId}/
  members/{uid}         ← { role: 'owner'|'manager'|'staff', active: true }
  meta/main             ← إعدادات عامة
  products/{id}
  sales/{id}            ← مع updatedAt و deletedAt (Tombstone)
  customers/{id}
  ...
```

- القواعد الجاهزة والمعلّقة في أسفل `firestore.rules` توفر القالب المبدئي لهذا الهيكل.
- انقل `pw`, `users`, `rec` خارج المستندات المشتركة واعتمد كلياً على **Firebase Auth + Custom Claims**.
- انقل استدعاء Gemini إلى **Cloudflare Worker** أو **Firebase Cloud Function** لتأمين المفتاح وإضافة Rate Limiting.

---

## 4) تشغيل الاختبارات

```bash
node tests/verify.mjs
```

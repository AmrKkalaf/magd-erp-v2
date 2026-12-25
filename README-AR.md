# Magd ERP v2.0.0 — دليل التشغيل السريع

نسخة مطوّرة ومحصّنة بالكامل من **Magd ERP** (النسخة الأصلية `v1.9.70` محفوظة كما هي كمرجع).
نظام إدارة محل عربي (RTL) يعمل كتطبيق ويب/PWA أوفلاين بدون حاجة لأي build tools.

---

## 1) التشغيل السريع

### أ) على الكمبيوتر (محلياً)
- على Windows: اضغط مرتين على `تشغيل-على-الكمبيوتر.cmd`.
- أو من الطرفية داخل مجلد المشروع:
```bash
python -m http.server 8080
# أو
npx serve .
```
ثم افتح `http://localhost:8080`.

> لا تفتح `index.html` مباشرة بـ `file://` — Service Worker والكاميرا وكلمات السر PBKDF2 تحتاج `http(s)`.

### ب) على استضافة مجانية
- **الأفضل:** ارفع ملفات المجلد إلى **Cloudflare Pages** أو **Netlify** (تفعّل ملف `_headers` تلقائياً).
- **بديل:** **GitHub Pages** — تم تضمين `<meta>` CSP و`noindex` داخل `index.html` لتوفير حماية حتى لو تجاهلت الاستضافة `_headers`.

---

## 2) أبرز ما تغيّر في v2.0.0

| القسم | أبرز التحسينات |
|---|---|
| **سلامة البيانات والمزامنة** | إصلاح فقدان البيانات في `mergeRecs()`، دمج `trash` مبكراً، دمج آمن لـ `products`/المصفوفات، منع إسقاط التعديلات في `fbPush()` (`FB.needPush`)، حفظ `fbApply()` في IndexedDB، ومنع حفظ `__slim` داخل IndexedDB. |
| **الأمان** | `firestore.rules` جديدة بمبدأ Fail-Closed + RBAC من `members/{uid}` + تحقق من 50 حقل و24 مجموعة + Append-only `lg` + حماية `profiles`. إضافة CSP/noindex/SRI hashes + تهريب `'` في `escH` + حماية CSV Formula Injection + خيار AI Proxy وهيدر `x-goog-api-key`. |
| **إصلاحات تقنية** | إصلاح تصدير CSV وExcel (حذف `window.claude` الميت)، إزالة 9 روابط ثابتة لـ `majd-shop.pages.dev` واستبدالها برابط ديناميكي، إصلاح اختصارات `manifest.webmanifest`، إصلاح تعارض `magd-pro.js` مع `magd-scope.js`، تحرير ذاكرة `URL.revokeObjectURL`، نقل `xlsx.full.min.js` للكاش عند الطلب، وتسمية ملف التشغيل بالعربية الصحيحة. |
| **الواجهة وتجربة المستخدم** | هيدر أنظف ومتجاوب للموبايل، شريط تبويبات بدون scrollbar عريض (8 أساسية + `الكل`)، حذف تكرار زر تحليل العملاء، زر تثبيت PWA قابل للإخفاء ولا يغطي المحتوى، توحيد الأرقام (`0-9`)، وحالة فارغة واضحة لرسم أعمار المخزون. |
| **مميزات جديدة** | وضع **بيانات تجريبية** بضغطة زر (مع نسخة احتياطية واسترجاع)، **طباعة فواتير حرارية 58mm/80mm**، **إقفال وردية سريع مع واتساب للمالك**، سجل تشخيص أخطاء، واختبارات تلقائية `tests/verify.mjs`. |

---

## 3) الملفات الرئيسية

| الملف | الوظيفة |
|---|---|
| `index.html` | التطبيق الأساسي (واجهة + منطق + CSP/SRI) |
| `magd-hooks.js` | طبقة أدوات موحّدة: أمان CSV، تحميل ملفات، سجل أخطاء، Events، طباعة حرارية، إقفال وردية |
| `magd-demo.js` | بيانات تجريبية + أدوات v2.0.0 داخل «أدوات التحكم» + بانر البداية |
| `magd-sec.js` | تشفير كلمات السر PBKDF2-SHA256 |
| `magd-store.js` | تخزين هجين IndexedDB + نسخة مصغّرة آمنة |
| `magd-health.js` | صحة البيانات + حملات واتساب + حالة IndexedDB |
| `magd-barcode.js` | توليد باركود + طباعة ملصقات + CSV |
| `magd-aging.js` | أعمار المخزون + COGS والهامش |
| `magd-dash.js` | مؤشرات + رسوم + تنبيهات داخل «الملخص» |
| `magd-profit.js` | مركز الربح: تعادل/خصم/قرارات/خطة 30 يوم |
| `magd-cash.js` | السيولة والتدفق النقدي + توقع نفاد المخزون |
| `magd-epay.js` | CFO الدفع الإلكتروني (20 تحليل) |
| `magd-growth.js` | مركز النمو 50 قرار |
| `magd-expert.js` | العقل المالي 35 قرار |
| `magd-read.js` | أساس القراءة المالية والقاموس |
| `magd-charts.js` | رسومات تحليلية متقدمة |
| `magd-vision.js` | لوحة القيادة البصرية |
| `magd-pro.js` | غرفة المدير المالي (What-if / مصفوفة الشركات / بحث / قرارات) |
| `magd-scope.js` | نطاق الشركة الموحّد (مع `mdxUnfilteredS` وفلترة `allowedCos`) |
| `firestore.rules` | قواعد أمان Firestore المحصّنة |
| `sw.js` | Service Worker v2.0.0 |
| `tests/verify.mjs` | اختبارات التحقق التلقائية (`node tests/verify.mjs`) |
| `ARCHITECTURE-AR.md` | خطة التطوير إلى Vite/ES Modules وتعدد المحلات |
| `تشغيل-على-الكمبيوتر.cmd` | مشغّل محلي سريع على Windows |

---

## 4) خطوات إعداد Firebase بعد النشر

اقرأ التعليقات في أعلى `firestore.rules`:
1. فعّل **Email/Password** وأوقف إنشاء الحسابات العامة (**Enable create / sign-up**).
2. أنشئ حساب المالك في **Authentication → Users** وانسخ الـ `UID`.
3. أنشئ مستند `members/{UID}` في Firestore بالبيانات:
   ```json
   { "role": "owner", "active": true }
   ```
4. انشر `firestore.rules` واختبرها بـ Rules Playground / Emulator قبل الاستخدام الفعلي.
5. فعّل **App Check** (reCAPTCHA v3) لحماية المشروع.

---

## 5) تشغيل الاختبارات

```bash
node tests/verify.mjs
```

# دفتر المُحترف — Daftar Al-Muhtarif

تطبيق أندرويد أوفلاين لتسجيل الديون والحسابات الشخصية والتجارية في سوريا.

- **الحزمة:** `com.mhtrfsyria.daftar`
- **الإصدار:** 1.0.0 (`versionCode` 1)
- **المطوّر:** باسل الخابور
- **واتساب:** [00963952575089](https://wa.me/963952575089)
- **البريد:** [basel.alkabor@gmail.com](mailto:basel.alkabor@gmail.com)

التطبيق يعمل بدون إنترنت. الاتصال يُستخدم فقط إذا اختار المستخدم النسخ الاحتياطي إلى Google Drive.

## الملفات المهمة

| المسار | الغرض |
|---|---|
| `www/` | مصدر الواجهة والمنطق |
| `android/` | مشروع Capacitor / Android |
| `PRIVACY_POLICY.md` | سياسة الخصوصية (نص) |
| `docs/privacy.html` | صفحة سياسة الخصوصية لمتجر بلاي |
| `docs/play/PLAY_STORE.md` | نصوص ومتطلبات Google Play |
| `README_RELEASE.md` | خطوات البناء والتوقيع والنشر |

## التشغيل المحلي

يتطلب Node.js 20+ و JDK 21 و Android SDK.

```bash
npm install
npm test
npx cap sync android
```

بناء نسخة المتجر (AAB):

```bat
build-android-release.bat
```

الناتج: `android/app/build/outputs/bundle/release/app-release.aab`

## أسرار لا تُرفع

لا تضع في GitHub أبداً:

- `android/keystore.properties`
- ملف `.jks` / `.keystore`
- `www/license-secret.js`
- `tools/license-secret.hex.txt`
- `google-services.json`

انسخ `android/keystore.properties.example` محلياً بعد إنشاء مفتاح التوقيع. احفظ المفتاح في مكانين آمنين؛ بدونه لا يمكن تحديث التطبيق على Google Play.

## الترخيص

المصدر غير مرخّص للاستخدام التجاري من طرف ثالث (`UNLICENSED`). جميع الحقوق محفوظة لباسل الخابور.

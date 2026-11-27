# دفتر محترف سوريا — Daftar Muhtarif Syria
**الإصدار 1.0.0 (versionCode 1)** — النسخة المرجعية للنشر على Google Play
المطوّر: باسل محمد الخابور — 0952575089

---

## 1. بنية المشروع

| المسار | المحتوى |
|---|---|
| `www/` | **مصدر التطبيق** (HTML/CSS/JS). أي تعديل يتم هنا فقط. |
| `www/tests/` | اختبارات آلية للترخيص والقفل والنسخ الاحتياطي (`npm test`). |
| `android/` | مشروع أندرويد (Capacitor). `assets/public` نسخة تلقائية من `www` بعد `npx cap sync`. |
| `android/app/src/main/java/com/mhtrfsyria/daftar/MainActivity.java` | الجسر الأصلي: الطباعة، PDF، البصمة، النسخ الاحتياطي، Google Drive. |
| `android/keystore.properties.example` | قالب إعدادات توقيع نسخة المتجر. |
| `PRIVACY_POLICY.md` | سياسة الخصوصية (مطلوبة في Google Play). |
| `CHANGELOG.md` | سجل التغييرات. |

### ملفات `www` الأساسية (بترتيب التحميل)
`license-core.js` (الترخيص بلا اتصال) ← `license-secret.js` (سر الترخيص، غير موجود في Git) ← `app.js` (منطق التطبيق والواجهة) ← `license-ui.js` (واجهة التفعيل/التجربة) ← `pin-lock.js` (قفل PIN) ← `biometric.js` (البصمة) ← `backup-pro.js` (النسخ الاحتياطي المشفّر وGoogle Drive).

---

## 2. المتطلبات (مرة واحدة)
- Android Studio (أحدث إصدار) مع Android SDK.
- Node.js 20 أو أحدث.
- JDK 21 (يأتي مع Android Studio).

```bash
npm install
```

## 3. التشغيل والتجربة
```bash
npm test                 # الاختبارات الآلية
npx cap sync android     # نسخ www إلى مشروع أندرويد + المكتبات
npx cap open android     # فتح المشروع في Android Studio ثم Run ▶
```

---

## 4. مفتاح التوقيع (مرة واحدة فقط — احفظه للأبد)
Google Play يتطلب أن تُوقَّع كل التحديثات بنفس المفتاح. **إذا ضاع المفتاح لا يمكنك تحديث التطبيق.**

```bash
cd android
keytool -genkeypair -v -keystore ../daftar-muhtarif-release.jks -alias daftarmuhtarif \
  -keyalg RSA -keysize 2048 -validity 10000
cp keystore.properties.example keystore.properties   # ثم عدّل كلمات السر داخله
```
احفظ `daftar-muhtarif-release.jks` وكلمات السر في مكانين آمنين (مثلاً فلاشة + Google Drive مشفّر). الملفان مستبعدان في `.gitignore`.

## 5. بناء نسخة المتجر (AAB)
```bat
build-android-release.bat
:: الناتج: android\app\build\outputs\bundle\release\app-release.aab
```
أو من Android Studio: **Build ▸ Generate Signed App Bundle / APK ▸ Android App Bundle**.
نفس الملف يبني أيضاً APK موقّعاً للتجربة ← `android/app/build/outputs/apk/release/`.

## 6. النشر على Google Play (أول مرة)
1. أنشئ حساب مطوّر في Google Play Console (رسوم لمرة واحدة).
2. **Create app** ← الاسم: «دفتر محترف سوريا» ← اللغة الافتراضية العربية ← تطبيق مجاني/مدفوع.
3. فعّل **Play App Signing** (الافتراضي) وارفع `app-release.aab` في **Internal testing** أولاً.
4. **Store listing**: أيقونة المتجر 512×512، صورة الواجهة 1024×500، ولقطات شاشة من الهاتف (2–8 صور).
5. **App content**:
   - Privacy policy: انشر محتوى `PRIVACY_POLICY.md` على رابط عام (مثلاً Google Sites) وضع الرابط.
   - Data safety: البيانات تُخزَّن على الجهاز فقط؛ النسخ إلى Google Drive اختياري وبحساب المستخدم ومشفّر دائماً؛ لا مشاركة مع أطراف ثالثة؛ لا كاميرا؛ البصمة يتحقق منها النظام ولا يصل إليها التطبيق.
   - Ads: لا يحتوي إعلانات. Target audience: 18+ (تطبيق أعمال).
   - Category: Business / Finance.
6. بعد نجاح الاختبار الداخلي ← **Production** ← Send for review.

## 7. إصدار تحديث لاحقاً
1. عدّل الملفات في `www/` فقط.
2. شغّل `new-version.bat` واكتب الرقم (مثلاً `1.1.0`) — يرفع `versionCode` و `versionName`، ثم اكتب التغييرات في `CHANGELOG.md`.
3. شغّل `build-android-apk.bat` للتجربة، ثم `build-android-release.bat` وارفع `app-release.aab` في Play Console.

## 8. ملاحظات مهمة
- **Google Drive**: يعتمد على Google Sign-In (`play-services-auth`). لكي يعمل في نسخة المتجر سجّل بصمة SHA-1 لمفتاح Play App Signing في Google Cloud Console (OAuth client من نوع Android، الحزمة `com.mhtrfsyria.daftar`) وفعّل Google Drive API.
- **البصمة**: مكتبة `androidx.biometric` مضافة في `build.gradle`؛ اضغط **Sync Project with Gradle Files** بعد فتح المشروع.
- **التشفير**: النسخ المشفّرة AES-256-GCM بكلمة سر المستخدم (PBKDF2-SHA256، 250k تكرار). كلمة السر لا تُرفع ولا تُحفظ داخل النسخة؛ نسيانها يعني عدم إمكانية فتح النسخ المشفّرة.
- **البيانات**: قاعدة البيانات محفوظة في `localStorage` داخل التطبيق، وتُحفظ نسخة «ما قبل آخر استعادة» تلقائياً قبل كل استعادة (زر التراجع في الإعدادات).

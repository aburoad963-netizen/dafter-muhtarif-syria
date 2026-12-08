# تجهيز Google Play — دفتر المُحترف

الحزمة: `com.mhtrfsyria.daftar`  
الإصدار الأول: `1.0.0` / `versionCode` 1

## قبل الرفع

1. حساب مطوّر Google Play Console (رسوم لمرة واحدة).
2. مفتاح توقيع محفوظ: `daftar-muhtarif-release.jks` + `android/keystore.properties` (محلي فقط).
3. بناء AAB: `build-android-release.bat` ← `android/app/build/outputs/bundle/release/app-release.aab`
4. رابط سياسة خصوصية عام: انشر `docs/privacy.html` عبر GitHub Pages (مجلد `docs`) ثم الصق الرابط في Play Console.

## بيانات المتجر (عربي)

- **اسم التطبيق:** دفتر المُحترف
- **اسم مختصر:** دفتر ديون وحسابات
- **الوصف القصير:** دفتر ديون أوفلاين: زبائن، كشوف PDF، قفل PIN، ونسخ احتياطي مشفّر.
- **التصنيف:** Business
- **الجمهور:** 18+ (تطبيق أعمال)
- **مجاني / مدفوع:** حسب قرارك في Console. نسخة المتجر (`-PplayStore=true`) بدون تفعيل يدوي حتى لا تخالف سياسة المدفوعات.
- **إعلانات:** لا
- **البريد:** basel.alkabor@gmail.com

### الوصف الكامل

دفتر المُحترف تطبيق لتسجيل الديون والحسابات على الهاتف بدون إنترنت.

- صندوق مستقل لكل شخص مع الحركات والرصيد
- تصنيفات (افتراضي: عام) وشريط سريع بينها
- كشف حساب للمعاينة ثم المشاركة PDF أو Excel
- قفل برقم PIN وبصمة اختيارية
- نسخ احتياطي مشفّر على الجهاز أو Google Drive (اختياري)
- تذكيرات مواعيد الدفع
- يعمل بالكامل دون اتصال إلا عند طلب النسخ إلى Drive

المطوّر: باسل الخابور  
واتساب: 00963952575089  
البريد: basel.alkabor@gmail.com

## مواد الرسومات (حضّرها قبل الإرسال)

| الأصل | المقاس |
|---|---|
| أيقونة المتجر | 512×512 PNG |
| صورة الميزة | 1024×500 |
| لقطات هاتف | 2 إلى 8 صور (مثلاً 1080×1920) |

يمكن تصدير الأيقونة من `www/app-icon.png` و `www/brand-mark.svg` عبر Android Studio Image Asset.

## Data safety (Play Console)

| السؤال | الإجابة |
|---|---|
| يجمع التطبيق بيانات؟ | لا يجمعها المطوّر. البيانات على الجهاز. Drive اختياري لحساب المستخدم. |
| مشاركة مع أطراف ثالثة | لا |
| تشفير أثناء النقل | نعم (Drive عبر HTTPS + تشفير الملف AES-256) |
| يمكن للمستخدم طلب الحذف | نعم: تصفير البيانات أو إلغاء التثبيت |
| أطفال | لا يستهدف الأطفال |
| بيانات مالية | نعم: مبالغ ديون يدخلها المستخدم، تبقى على جهازه |

## App content

- Privacy policy: رابط `docs/privacy.html` على GitHub Pages
- Ads: No
- Target audience: 18+
- News app: No
- COVID: No
- Data safety: كما في الجدول أعلاه
- Government / political: No

## Google Drive (إن فعّلته في النسخة المنشورة)

1. Google Cloud Console → مشروع جديد → فعّل Google Drive API و Google Sign-In.
2. OAuth client من نوع Android، الحزمة `com.mhtrfsyria.daftar`.
3. أضف SHA-1 لمفتاح **Play App Signing** (من Play Console → App integrity) وليس مفتاح التحميل فقط.
4. ضع `google-services.json` محلياً إن لزم؛ لا ترفعه إلى GitHub إن احتوى أسراراً غير لازمة للمستودع العام.

## مسار النشر المقترح

1. Internal testing: ارفع AAB وجرّب على جهازك.
2. Closed testing إن احتجت مختبرين.
3. Production → Send for review.

لا ترفع APK للمتجر؛ Google Play يتطلب AAB.

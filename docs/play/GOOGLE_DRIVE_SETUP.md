# تفعيل النسخ الاحتياطي على Google Drive

الكود داخل التطبيق جاهز. ما ينقص هو تسجيل التطبيق في Google Cloud حتى يقبل Google طلبات الرفع.

الحزمة: `com.mhtrfsyria.daftar`

## بصمات التوقيع (SHA-1)

انسخها كما هي عند إنشاء OAuth client من نوع Android:

- مفتاح التثبيت المحلي (APK الحالي):
  `D7:96:4C:EB:ED:65:AF:71:0D:74:FE:D6:02:7C:FE:87:68:E9:83:E4`
- مفتاح التطوير (debug):
  `E0:D4:76:9F:EC:6E:5C:18:A7:08:5E:AA:CA:03:4A:E5:F4:D0:5D:01`

عند رفع نسخة بلاي أضف لاحقاً SHA-1 من Play Console → App integrity → App signing key.

## الخطوات في Google Cloud Console

1. افتح https://console.cloud.google.com/projectcreate
2. اسم المشروع: `daftar-muhtarif` ثم **Create**.
3. فعّل واجهة Drive:  
   https://console.cloud.google.com/apis/library/drive.googleapis.com  
   اضغط **Enable**.
4. شاشة الموافقة / Audience (مهم لأي إيميل):  
   https://console.cloud.google.com/auth/audience?project=proaccountant-syria  
   - User type: **External**  
   - Publishing status: **In production** (Publish app)  
   لا تتركها Testing؛ وضع الاختبار يسمح فقط بالإيميلات المضافة يدوياً.  
   أي حساب Google يعمل بعد النشر. حتى اكتمال تحقق Google قد تظهر شاشة «تطبيق غير موثّق» ويضغط المستخدم Advanced → Go to app.
5. بيانات الاعتماد → Create credentials → OAuth client ID → Android  
   - Package name: `com.mhtrfsyria.daftar`  
   - SHA-1: البصمة المحلية أعلاه  
   كرّر لإنشاء عميل ثانٍ ببصمة debug.

بعد دقائق ابنِ APK وثبّته، ثم من الإعدادات: اختيار حساب Google → كلمة سر النسخة → رفع نسخة إلى Drive.

/* يولّد كود تفعيل بنفس السر الموجود داخل التطبيق (www/license-secret.js).
   الاستخدام: node tools/make-activation-code.js ABCD-EFGH
   لا تستخدم tools/license-secret.hex.txt يدوياً إلا بعد التأكد أنه مطابق لـ license-secret.js */
const fs = require('fs');
const path = require('path');
const { webcrypto } = require('crypto');
if (!globalThis.crypto) globalThis.crypto = webcrypto;

const root = path.resolve(__dirname, '..');
require(path.join(root, 'www', 'license-secret.js'));
const LIC = require(path.join(root, 'www', 'license-core.js'));

const did = process.argv[2];
if (!did) {
  console.error('Usage: node tools/make-activation-code.js XXXX-XXXX');
  process.exit(1);
}
if (typeof globalThis.__paLicSecret !== 'function') {
  console.error('www/license-secret.js is missing __paLicSecret');
  process.exit(1);
}

(async () => {
  const secret = globalThis.__paLicSecret();
  const id = LIC.normalizeId(did);
  if (!LIC.isValidDeviceId(id)) {
    console.error('رقم الجهاز غير صالح. انسخه كما يظهر في التطبيق (8 خانات).');
    process.exit(1);
  }
  const code = await LIC.makeCode(secret, id);
  const ok = await LIC.verifyCode(secret, id, code);
  if (!ok) {
    console.error('فشل التحقق الداخلي');
    process.exit(1);
  }
  console.log(code);
})().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});

/* ينشئ سرّ تفعيل جديداً: www/license-secret.js (داخل التطبيق) + tools/license-secret.hex.txt (لـ keygen.html).
   تحذير: تغيير السرّ يُبطل كل أكواد التفعيل الصادرة سابقاً. نفّذه فقط إن فقدت السرّ أو أردت البدء من جديد.
   الاستخدام: node tools/license-init.js [--force] */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.resolve(__dirname, '..');
const js = path.join(root, 'www', 'license-secret.js'), hex = path.join(__dirname, 'license-secret.hex.txt');
if ((fs.existsSync(js) || fs.existsSync(hex)) && !process.argv.includes('--force')) {
    console.error('A license secret already exists. Re-run with --force to replace it (all old activation codes will stop working).');
    process.exit(1);
}
const secret = crypto.randomBytes(32), mask = crypto.randomBytes(32);
const masked = Buffer.from(secret.map((b, i) => b ^ mask[i]));
fs.writeFileSync(js, `/* license-secret.js — سرّ التفعيل (لا يُرفع إلى Git ولا إلى Google Drive). مُولَّد تلقائياً. */
(function (w) {
    var a = [${[...mask].join(',')}];
    var b = [${[...masked].join(',')}];
    w.__paLicSecret = function () { return Uint8Array.from(a.map(function (v, i) { return v ^ b[i]; })); };
})(typeof window !== 'undefined' ? window : globalThis);
`);
fs.writeFileSync(hex, secret.toString('hex') + '\n');
console.log('Done. Save tools\\license-secret.hex.txt somewhere safe (outside the computer too) and paste it once into tools\\keygen.html.');

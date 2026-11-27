/* ===== رفع رقم الإصدار في كل مكان دفعة واحدة (أندرويد فقط — لا يوجد سطح مكتب هنا) =====
   الاستخدام:  node tools/release.js 1.0.0
   يحدّث: package.json، android/app/build.gradle (versionName + versionCode+1)، ويضيف عنواناً جديداً في CHANGELOG.md */
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const version = process.argv[2];

if (!/^\d+\.\d+\.\d+$/.test(version || '')) {
    console.error('Version format must be like:  node tools/release.js 1.0.0');
    process.exit(1);
}
const file = p => path.join(root, p);
const edit = (p, fn) => {
    const f = file(p);
    if (!fs.existsSync(f)) { console.warn('[!] missing:', p); return; }
    const before = fs.readFileSync(f, 'utf8');
    const after = fn(before);
    if (after === before) console.warn('[!] unchanged:', p);
    fs.writeFileSync(f, after, 'utf8');
    console.log('[OK]', p);
};

edit('package.json', s => s.replace(/("version"\s*:\s*")[^"]+(")/, `$1${version}$2`));
let code = 0;
edit('android/app/build.gradle', s => s
    .replace(/versionCode\s+(\d+)/, (_, n) => { code = Number(n) + 1; return `versionCode ${code}`; })
    .replace(/versionName\s+"[^"]*"/, `versionName "${version}"`));
const d = new Date();
const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
edit('CHANGELOG.md', s => s.includes(`## ${version} `) ? s :
    s.replace('# سجل التغييرات\n', `# سجل التغييرات\n\n## ${version} (versionCode ${code}) — ${today}\n- (اكتب هنا ما تغيّر في هذا الإصدار)\n`));

console.log(`\nVersion is now ${version} (versionCode ${code}) for Android.`);
console.log('Next: run build-android-apk.bat to test, then build-android-release.bat for Google Play.');

/* ===== build-helper.js — مساعد سكربت البناء (نسخة أندرويد فقط عن محاسب محترف سوريا) =====
   الأوامر:
     node tools/build-helper.js versions   يتأكد أن رقم الإصدار واحد في package.json و android/app/build.gradle
     node tools/build-helper.js version    يطبع رقم الإصدار فقط
     node tools/build-helper.js signing    يتحقق من إعدادات التوقيع (keystore.properties + ملف .jks + كلمة السر + alias)
     node tools/build-helper.js license    يتحقق من وجود ملف سر الترخيص www/license-secret.js
     node tools/build-helper.js clean      يحذف مخرجات البناء القديمة حتى لا يُنسخ ملف قديم بالخطأ
     node tools/build-helper.js collect    ينسخ APK + AAB إلى releases/v<version>/ بأسماء واضحة
   رموز الخروج: 0 نجاح، 1 فشل (الرسالة بالإنجليزية الواضحة لأن نافذة cmd لا تعرض العربية جيداً). */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const P = (...a) => path.join(root, ...a);
const read = f => fs.readFileSync(f, 'utf8');
const fail = (msg, code = 1) => { console.error('\n[X] ' + msg); process.exit(code); };

/* ---------- الإصدارات ---------- */
function collectVersions() {
    const v = {};
    v['package.json'] = JSON.parse(read(P('package.json'))).version;
    const gradle = read(P('android', 'app', 'build.gradle'));
    const vn = /versionName\s+"([^"]+)"/.exec(gradle), vc = /versionCode\s+(\d+)/.exec(gradle);
    v['android versionName'] = vn ? vn[1] : '(missing)';
    return { v, code: vc ? vc[1] : '(missing)' };
}
function cmdVersions() {
    const { v, code } = collectVersions();
    const vals = Object.values(v);
    const same = vals.every(x => x === vals[0]) && /^\d+\.\d+\.\d+$/.test(vals[0]);
    Object.entries(v).forEach(([k, x]) => console.log('   ' + k.padEnd(22) + x));
    console.log('   ' + 'android versionCode'.padEnd(22) + code);
    if (!same) fail('Version mismatch between files. Run new-version.bat (or: node tools\\release.js X.Y.Z) to fix all of them at once.');
    console.log('[OK] Version ' + vals[0] + ' is consistent everywhere.');
}
function currentVersion() {
    const { v } = collectVersions();
    return v['package.json'];
}

/* ---------- التوقيع ---------- */
function parseProps(text) {
    const o = {};
    text.split(/\r?\n/).forEach(line => {
        const l = line.trim();
        if (!l || l.startsWith('#') || l.startsWith('!')) return;
        const i = l.indexOf('=');
        if (i > 0) o[l.slice(0, i).trim()] = l.slice(i + 1).trim();
    });
    return o;
}
function cmdSigning() {
    const f = P('android', 'keystore.properties');
    if (!fs.existsSync(f)) {
        fail('android\\keystore.properties NOT FOUND.\n    The signed release (AAB for Google Play) needs your signing key.\n' +
            '    1) Copy android\\keystore.properties.example to android\\keystore.properties\n' +
            '    2) Put your real passwords and the key file path inside it\n' +
            '    3) See README_RELEASE.md, section "signing key". If you never created a key, the same section shows how.\n' +
            '    WARNING: never upload keystore.properties or the .jks file anywhere.');
    }
    const p = parseProps(read(f));
    const missing = ['storeFile', 'storePassword', 'keyAlias', 'keyPassword'].filter(k => !p[k]);
    if (missing.length) fail('keystore.properties is missing: ' + missing.join(', '));
    const placeholders = Object.keys(p).filter(k => /CHANGE_ME/i.test(p[k]));
    if (placeholders.length) fail('keystore.properties still has the placeholder CHANGE_ME in: ' + placeholders.join(', ') + '\n    Edit the file and write your real values.');
    /* Gradle يحسب المسار النسبي من مجلد android/app */
    const jks = path.resolve(P('android', 'app'), p.storeFile);
    if (!fs.existsSync(jks)) {
        fail('Signing key file (.jks) NOT FOUND at:\n      ' + jks + '\n' +
            '    storeFile in keystore.properties = "' + p.storeFile + '" (relative paths start from android\\app).\n' +
            '    Put your .jks file there or fix the path. If you lost the key, you can NOT update the Google Play app with a new one.');
    }
    if (fs.statSync(jks).size < 500) fail('The .jks file looks empty or damaged: ' + jks);
    console.log('   key file : ' + jks);
    console.log('   alias    : ' + p.keyAlias);
    /* تحقق فعلي من كلمة السر والـ alias عبر keytool إن وُجد (كلمة السر تمرّ عبر متغير بيئة لا عبر سطر الأوامر) */
    const javaHome = process.env.JAVA_HOME;
    const keytool = javaHome && fs.existsSync(path.join(javaHome, 'bin', process.platform === 'win32' ? 'keytool.exe' : 'keytool'))
        ? path.join(javaHome, 'bin', 'keytool') : 'keytool';
    const r = spawnSync(keytool, ['-list', '-keystore', jks, '-storepass:env', 'DM_KS_PASS', '-alias', p.keyAlias],
        { env: Object.assign({}, process.env, { DM_KS_PASS: p.storePassword }), encoding: 'utf8' });
    if (r.error) {
        console.log('[!] keytool not found - skipped the password/alias check (Gradle will still verify when signing).');
    } else if (r.status !== 0) {
        const out = ((r.stdout || '') + (r.stderr || '')).trim().split(/\r?\n/).filter(l => !/^Picked up /.test(l)).slice(0, 3).join('\n      ');
        fail('keytool could not open the key with the values in keystore.properties:\n      ' + out +
            '\n    Check storePassword and keyAlias (wrong password or wrong alias).');
    } else {
        console.log('   password + alias verified with keytool.');
    }
    console.log('[OK] Signing configuration is valid.');
}

/* ---------- الترخيص ---------- */
function cmdLicense() {
    const f = path.join(root, 'www', 'license-secret.js');
    if (!fs.existsSync(f) || !/__paLicSecret/.test(fs.readFileSync(f, 'utf8'))) {
        fail('www\\license-secret.js is missing - the app cannot verify activation codes without it.\n' +
            '    FIX: copy your saved www\\license-secret.js back (it is NOT in Git/Drive on purpose).\n' +
            '         If it is lost, run: node tools\\license-init.js  (creates a NEW secret: all old codes stop working).');
    }
    console.log('   License secret file found.');
}

/* ---------- المخرجات (أندرويد فقط — لا يوجد سطح مكتب في هذا المشروع) ---------- */
const OUT = {
    apk: () => P('android', 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk'),
    aab: () => P('android', 'app', 'build', 'outputs', 'bundle', 'release', 'app-release.aab')
};
function cmdClean() {
    [OUT.apk(), OUT.aab(),
        P('android', 'app', 'build', 'outputs', 'apk', 'release', 'app-release-unsigned.apk')].forEach(f => {
        try { if (fs.existsSync(f)) { fs.unlinkSync(f); console.log('   removed old: ' + path.relative(root, f)); } } catch (e) { fail('Cannot delete old file (is it open in another program?): ' + f); }
    });
    console.log('[OK] Old build outputs cleaned.');
}
const fmt = n => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : (n / 1024).toFixed(0) + ' KB';
function sha(f) { return crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex'); }
function cmdCollect() {
    const v = currentVersion();
    const outDir = P('releases', 'v' + v);
    fs.mkdirSync(outDir, { recursive: true });
    [
        { src: OUT.apk(), name: `Daftar_Muhtarif_Syria-${v}.apk` },
        { src: OUT.aab(), name: `Daftar_Muhtarif_Syria-${v}.aab` }
    ].forEach(({ src, name }) => {
        if (!fs.existsSync(src)) { console.log('   [!] not found, skipped: ' + path.relative(root, src)); return; }
        const dest = path.join(outDir, name);
        fs.copyFileSync(src, dest);
        console.log(`   ${name}  (${fmt(fs.statSync(dest).size)})  sha256=${sha(dest).slice(0, 16)}...`);
    });
    console.log('[OK] Collected into ' + path.relative(root, outDir));
}

const cmd = process.argv[2];
try {
    ({
        versions: cmdVersions,
        version: () => console.log(currentVersion()),
        signing: cmdSigning,
        license: cmdLicense,
        clean: cmdClean,
        collect: cmdCollect
    }[cmd] || (() => fail('Unknown command. Use: versions | version | signing | license | clean | collect')))();
} catch (e) { fail('Unexpected error: ' + e.message); }

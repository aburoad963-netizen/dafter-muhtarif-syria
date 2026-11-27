/* backup-pro.js — نسخ احتياطي مشفّر (AES-256-GCM + PBKDF2-SHA256، 250000 تكرار) محلياً وعبر Google Drive.
   لا تُحفظ كلمة السر في أي مكان؛ هي الوحيدة القادرة على فتح الملف المصدَّر.
   ملاحظة بنية الملف: دوال التشفير (encryptData/decryptEnvelope/isEnvelope) والتحقق (validateBackup/summaryOf)
   واستعادة appState (applyRestoredDatabase) موضوعة قبل أي استخدام لـ document، فتبقى قابلة لـ require() من
   Node للاختبارات؛ بقية الملف (الأزرار، Google Drive) يعمل فقط داخل متصفح. */
(function (root) {
    'use strict';

    const FORMAT = 'DafterMuhtarif-Encrypted-Backup';
    const PBKDF2_ITERATIONS = 250000;
    const SNAPSHOT_KEY = 'dm_pre_restore_snapshot_v1';

    function subtle() {
        const c = root.crypto || (typeof globalThis !== 'undefined' ? globalThis.crypto : null);
        if (!c || !c.subtle) throw new Error('crypto-unavailable');
        return c;
    }
    function randomBytes(n) { return subtle().getRandomValues(new Uint8Array(n)); }
    function toB64(bytes) {
        if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
        let bin = '';
        for (const b of bytes) bin += String.fromCharCode(b);
        return btoa(bin);
    }
    function fromB64(str) {
        if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(str, 'base64'));
        const bin = atob(str);
        const out = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
        return out;
    }

    async function deriveKey(password, salt) {
        const baseKey = await subtle().subtle.importKey('raw', new TextEncoder().encode(String(password || '')), 'PBKDF2', false, ['deriveKey']);
        return subtle().subtle.deriveKey(
            { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
            baseKey,
            { name: 'AES-GCM', length: 256 },
            false,
            ['encrypt', 'decrypt']
        );
    }

    async function encryptData(obj, password) {
        const salt = randomBytes(16);
        const iv = randomBytes(12);
        const key = await deriveKey(password, salt);
        const plaintext = new TextEncoder().encode(JSON.stringify(obj));
        const cipherBuf = await subtle().subtle.encrypt({ name: 'AES-GCM', iv }, key, plaintext);
        return {
            format: FORMAT,
            v: 1,
            iterations: PBKDF2_ITERATIONS,
            salt: toB64(salt),
            iv: toB64(iv),
            data: toB64(new Uint8Array(cipherBuf))
        };
    }

    function isEnvelope(obj) {
        return !!(obj && obj.format === FORMAT && typeof obj.salt === 'string' && typeof obj.iv === 'string' && typeof obj.data === 'string');
    }

    async function decryptEnvelope(env, password) {
        if (!isEnvelope(env)) throw new Error('ملف النسخة الاحتياطية غير صالح');
        const salt = fromB64(env.salt);
        const iv = fromB64(env.iv);
        const key = await deriveKey(password, salt);
        let plainBuf;
        try {
            plainBuf = await subtle().subtle.decrypt({ name: 'AES-GCM', iv }, key, fromB64(env.data));
        } catch (e) {
            throw new Error('كلمة السر غير صحيحة أو الملف تالف');
        }
        try {
            return JSON.parse(new TextDecoder().decode(plainBuf));
        } catch (e) {
            throw new Error('كلمة السر غير صحيحة أو الملف تالف');
        }
    }

    function summaryOf(d) {
        d = d || {};
        return {
            persons: (d.persons || []).length,
            categories: (d.categories || []).length,
            transactions: (d.transactions || []).length
        };
    }

    function validateBackup(data) {
        if (!data || typeof data !== 'object') return { ok: false, error: 'بيانات غير صالحة' };
        if (!Array.isArray(data.persons) || !Array.isArray(data.categories) || !Array.isArray(data.transactions) || typeof data.settings !== 'object' || !data.settings) {
            return { ok: false, error: 'ملف النسخة الاحتياطية غير مكتمل أو تالف' };
        }
        return { ok: true, data };
    }

    /* يكتب لقطة من appState الحالي قبل أي استبدال، حتى يمكن التراجع عن استعادة سيئة */
    function applyRestoredDatabase(data) {
        try { localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(appState)); } catch (e) {}
        appState.settings = Object.assign({}, appState.settings, data.settings || {});
        appState.categories = data.categories || [];
        appState.persons = data.persons || [];
        appState.transactions = data.transactions || [];
        saveState();
        if (typeof refreshEntireUI === 'function') refreshEntireUI();
    }

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = { encryptData, decryptEnvelope, isEnvelope, summaryOf, validateBackup, applyRestoredDatabase };
    }

    if (typeof document === 'undefined') return; /* بيئة Node (اختبار): لا نربط الواجهة أو Google Drive */

    function pwValue() {
        const el = document.getElementById('backup-password');
        return el ? el.value : '';
    }

    async function exportBackupJSON() {
        const password = pwValue();
        if (!password) { try { showToast('أدخل كلمة سر للنسخة المشفّرة أولاً', true); } catch (e) {} return; }
        try {
            const env = await encryptData(appState, password);
            const text = JSON.stringify(env, null, 2);
            const blob = new Blob([text], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `daftar-muhtarif-syria-encrypted-${todayISO()}.json`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            try { if (root.AndroidNative && typeof AndroidNative.shareBackupFile === 'function') AndroidNative.shareBackupFile(`daftar-muhtarif-syria-encrypted-${todayISO()}.json`, text); } catch (e) {}
            try { showToast('تم تصدير نسخة احتياطية مشفّرة بنجاح'); } catch (e) {}
        } catch (e) {
            try { showToast('تعذر إنشاء النسخة المشفّرة', true); } catch (e2) {}
        }
    }
    root.exportBackupJSON = exportBackupJSON;

    function importBackupJSON(event) {
        const file = event && event.target && event.target.files && event.target.files[0];
        if (!file) return;
        const password = pwValue();
        const reader = new FileReader();
        reader.onload = async (e) => {
            try {
                const env = JSON.parse(e.target.result);
                if (!isEnvelope(env)) { try { showToast('هذا الملف ليس نسخة احتياطية مشفّرة صالحة', true); } catch (e2) {} return; }
                if (!password) { try { showToast('أدخل كلمة السر لفك التشفير', true); } catch (e2) {} return; }
                const data = await decryptEnvelope(env, password);
                const v = validateBackup(data);
                if (!v.ok) { try { showToast(v.error, true); } catch (e2) {} return; }
                applyRestoredDatabase(v.data);
                try { showToast('تمت استعادة النسخة الاحتياطية المشفّرة بنجاح'); } catch (e2) {}
            } catch (err) {
                try { showToast((err && err.message) || 'تعذر استيراد الملف', true); } catch (e2) {}
            }
            event.target.value = '';
        };
        reader.readAsText(file);
    }
    root.importBackupJSON = importBackupJSON;

    root.restoreLastSnapshotBeforeRestore = function restoreLastSnapshotBeforeRestore() {
        try {
            const snap = localStorage.getItem(SNAPSHOT_KEY);
            if (!snap) { showToast('لا توجد نسخة سابقة محفوظة للتراجع إليها', true); return; }
            const parsed = JSON.parse(snap);
            appState.settings = parsed.settings;
            appState.categories = parsed.categories;
            appState.persons = parsed.persons;
            appState.transactions = parsed.transactions;
            saveState();
            if (typeof refreshEntireUI === 'function') refreshEntireUI();
            showToast('تم التراجع إلى ما قبل آخر استعادة');
        } catch (e) {
            try { showToast('تعذر التراجع إلى النسخة السابقة', true); } catch (e2) {}
        }
    };

    /* ---------- Google Drive (عبر الجسر الأصلي للأندرويد، Task 9) ----------
       يتطلب اختيار حساب Google أولاً (pickGoogleAccount)؛ الإيميل المختار
       يُحفظ هنا (driveEmail) ويُمرَّر مع كل استدعاء Drive لاحق، مطابقاً
       لتوقيع AndroidNative الحقيقي: shareBackupFile(fileName, content)،
       listDriveBackupFiles(email)، downloadDriveBackupFile(email, fileId)،
       uploadToDrive(email, fileName, jsonContent). */
    const DRIVE_EMAIL_KEY = 'dm_drive_email_v1';
    let driveEmail = '';
    try { driveEmail = localStorage.getItem(DRIVE_EMAIL_KEY) || ''; } catch (e) {}

    function driveEmailBadge() {
        const el = document.getElementById('drive-account-badge');
        if (el) el.textContent = driveEmail ? driveEmail : 'لم يتم اختيار حساب';
    }

    function pickGoogleAccountForDrive() {
        try {
            if (root.AndroidNative && typeof AndroidNative.pickGoogleAccount === 'function') {
                AndroidNative.pickGoogleAccount();
            } else {
                showToast('اختيار حساب Google متاح داخل تطبيق أندرويد فقط', true);
            }
        } catch (e) {
            try { showToast('تعذر فتح قائمة حسابات Google', true); } catch (e2) {}
        }
    }
    root.pickGoogleAccountForDrive = pickGoogleAccountForDrive;

    /* يستدعيه الجسر الأصلي بعد اختيار المستخدم حساب Google */
    root.onAndroidGoogleAccountSelected = function onAndroidGoogleAccountSelected(email) {
        driveEmail = email || '';
        try { localStorage.setItem(DRIVE_EMAIL_KEY, driveEmail); } catch (e) {}
        driveEmailBadge();
        if (driveEmail) { try { showToast('تم اختيار حساب Google بنجاح'); } catch (e) {} }
    };

    async function backupToDrive() {
        if (!driveEmail) { pickGoogleAccountForDrive(); return; }
        const password = pwValue();
        if (!password) { try { showToast('أدخل كلمة سر للنسخة المشفّرة أولاً', true); } catch (e) {} return; }
        try {
            if (!(root.AndroidNative && typeof AndroidNative.uploadToDrive === 'function')) {
                showToast('رفع النسخة إلى Drive متاح داخل تطبيق أندرويد فقط', true);
                return;
            }
            const env = await encryptData(appState, password);
            const text = JSON.stringify(env);
            AndroidNative.uploadToDrive(driveEmail, `Daftar_Backup_${todayISO()}.json`, text);
        } catch (e) {
            try { showToast('تعذر إنشاء النسخة المشفّرة', true); } catch (e2) {}
        }
    }
    root.backupToDrive = backupToDrive;

    root.onAndroidDriveSyncSuccess = function onAndroidDriveSyncSuccess() {
        try { showToast('تم رفع النسخة الاحتياطية إلى Google Drive بنجاح'); } catch (e) {}
    };
    root.onAndroidDriveSyncError = function onAndroidDriveSyncError(message) {
        try { showToast(message || 'تعذر رفع النسخة إلى Google Drive', true); } catch (e) {}
    };

    document.addEventListener('DOMContentLoaded', driveEmailBadge);

    function restoreFromDrive() {
        if (!driveEmail) { pickGoogleAccountForDrive(); return; }
        try {
            if (root.AndroidNative && typeof AndroidNative.listDriveBackupFiles === 'function') {
                AndroidNative.listDriveBackupFiles(driveEmail);
            } else {
                showToast('ميزة Google Drive متاحة داخل تطبيق أندرويد فقط', true);
            }
        } catch (e) {
            try { showToast('تعذر الاتصال بـ Google Drive', true); } catch (e2) {}
        }
    }
    root.restoreFromDrive = restoreFromDrive;

    /* يستدعيه الجسر الأصلي بعد جلب قائمة ملفات Drive */
    root.onDriveBackupsList = function onDriveBackupsList(json) {
        let files = [];
        try { files = JSON.parse(json) || []; } catch (e) {}
        const host = document.getElementById('drive-backups-list');
        if (!host) return;
        if (!files.length) { host.innerHTML = '<p class="text-xs text-slate-500 dark:text-slate-400">لا توجد نسخ محفوظة على Google Drive</p>'; return; }
        host.innerHTML = files.map(f => `
            <button type="button" class="w-full text-right h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold flex items-center justify-between cursor-pointer" data-file-id="${String(f.id || '').replace(/"/g, '')}">
                <span>${f.name || f.id || ''}</span><span class="text-slate-400">${f.modifiedTime || ''}</span>
            </button>`).join('');
        host.querySelectorAll('[data-file-id]').forEach(btn => {
            btn.onclick = () => {
                try { if (root.AndroidNative && typeof AndroidNative.downloadDriveBackupFile === 'function') AndroidNative.downloadDriveBackupFile(driveEmail, btn.getAttribute('data-file-id')); } catch (e) {}
            };
        });
    };

    /* يستدعيه الجسر الأصلي عند تعذّر جلب قائمة ملفات Drive */
    root.onDriveBackupsError = function onDriveBackupsError(message) {
        try { showToast(message || 'تعذر جلب نسخ Google Drive', true); } catch (e) {}
    };

    /* يستدعيه الجسر الأصلي بعد تنزيل ملف من Drive (نص JSON، قد يكون مشفّراً أو عادياً) */
    root.onAndroidDriveRestoreSuccess = function onAndroidDriveRestoreSuccess(jsonString) {
        (async () => {
            try {
                const raw = JSON.parse(jsonString);
                let data = raw;
                if (isEnvelope(raw)) {
                    const password = pwValue();
                    if (!password) { try { showToast('أدخل كلمة السر لفك تشفير نسخة Drive', true); } catch (e) {} return; }
                    data = await decryptEnvelope(raw, password);
                }
                const v = validateBackup(data);
                if (!v.ok) { try { showToast(v.error, true); } catch (e) {} return; }
                applyRestoredDatabase(v.data);
                try { showToast('تمت استعادة النسخة من Google Drive بنجاح'); } catch (e) {}
            } catch (err) {
                try { showToast((err && err.message) || 'تعذر استعادة النسخة من Drive', true); } catch (e2) {}
            }
        })();
    };
})(typeof window !== 'undefined' ? window : globalThis);

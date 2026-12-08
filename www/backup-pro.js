/* backup-pro.js — نسخ احتياطي مشفّر (AES-256-GCM + PBKDF2-SHA256، 250000 تكرار) محلياً وعبر Google Drive.
   لا تُحفظ كلمة السر في أي مكان؛ هي الوحيدة القادرة على فتح الملف المصدَّر.
   ملاحظة بنية الملف: دوال التشفير (encryptData/decryptEnvelope/isEnvelope) والتحقق (validateBackup/summaryOf)
   واستعادة قاعدة البيانات (applyRestoredDatabase) موضوعة قبل أي استخدام لـ document، فتبقى قابلة لـ require() من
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
        const hasPersons = Array.isArray(data.persons);
        const hasCats = Array.isArray(data.categories);
        const hasTxs = Array.isArray(data.transactions);
        if (!hasPersons || !hasCats || !hasTxs) {
            return { ok: false, error: 'ملف النسخة الاحتياطية غير مكتمل أو تالف' };
        }
        return { ok: true, data };
    }

    /* يكتب لقطة من الحالة الحالية قبل أي استبدال، حتى يمكن التراجع عن استعادة سيئة */
    function applyRestoredDatabase(data) {
        const storage = root.localStorage || (typeof globalThis !== 'undefined' ? globalThis.localStorage : null);
        try {
            if (storage) {
                if (typeof db !== 'undefined' && db) {
                    storage.setItem(SNAPSHOT_KEY, JSON.stringify(db));
                } else if (typeof appState !== 'undefined' && appState) {
                    storage.setItem(SNAPSHOT_KEY, JSON.stringify(appState));
                }
            }
        } catch (e) {}

        try {
            if (typeof document !== 'undefined') {
                const mergeMode = document.getElementById('backup-merge-mode');
                if (mergeMode && mergeMode.checked && typeof mergeBackupData === 'function') {
                    mergeBackupData(data);
                    return;
                }
            }
        } catch (e) {}

        try {
            if (typeof db !== 'undefined' && db) {
                if (Array.isArray(data.categories) && data.categories.length) db.categories = data.categories;
                if (Array.isArray(data.currencies) && data.currencies.length) db.currencies = data.currencies;
                if (Array.isArray(data.persons)) db.persons = data.persons;
                if (Array.isArray(data.transactions)) db.transactions = data.transactions;
                if (Array.isArray(data.reminders)) db.reminders = data.reminders;
                if (data.activeCategory) db.activeCategory = data.activeCategory;
                if (data.currencyFilter) db.currencyFilter = data.currencyFilter;
                if (data.sortMode) db.sortMode = data.sortMode;
                if (data.general) db.general = Object.assign({}, db.general, data.general);
                if (data.messages) db.messages = Object.assign({}, db.messages, data.messages);
                if (data.profile) db.profile = Object.assign({}, db.profile, data.profile);
                if (data.settings) db.general = Object.assign({}, db.general, data.settings);
                if (typeof saveDB === 'function') saveDB();
                if (typeof syncNativeReminders === 'function') syncNativeReminders();
                if (typeof updateDrawerBadges === 'function') updateDrawerBadges();
                if (typeof renderCurrencyFilterBar === 'function') renderCurrencyFilterBar();
                if (typeof renderCategoryStrip === 'function') renderCategoryStrip();
                if (typeof renderAccountsList === 'function') renderAccountsList();
                return;
            }
            if (typeof appState !== 'undefined' && appState) {
                if (data.settings) appState.settings = Object.assign({}, appState.settings, data.settings);
                if (Array.isArray(data.categories)) appState.categories = data.categories;
                if (Array.isArray(data.persons)) appState.persons = data.persons;
                if (Array.isArray(data.transactions)) appState.transactions = data.transactions;
                if (typeof saveState === 'function') saveState();
                if (typeof refreshEntireUI === 'function') refreshEntireUI();
            }
        } catch (e) {
            try { if (typeof showToast === 'function') showToast('تعذر تطبيق النسخة المستعادة: ' + (e.message || ''), true); } catch (e2) {}
        }
    }

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = { encryptData, decryptEnvelope, isEnvelope, summaryOf, validateBackup, applyRestoredDatabase };
    }

    if (typeof document === 'undefined') return; /* بيئة Node (اختبار): لا نربط الواجهة أو Google Drive */

    function pwValue() {
        const a = document.getElementById('backup-password');
        const b = document.getElementById('exit-drive-password');
        return (a && a.value) || (b && b.value) || '';
    }

    async function exportEncryptedBackupJSON() {
        const password = pwValue();
        if (!password) { try { showToast('أدخل كلمة سر للنسخة المشفّرة أولاً', true); } catch (e) {} return; }
        try {
            const dataToExport = typeof db !== 'undefined' ? db : {};
            const env = await encryptData(dataToExport, password);
            const text = JSON.stringify(env, null, 2);
            const fname = `daftar-muhtarif-syria-encrypted-${todayISO()}.json`;
            if (root.AndroidNative && typeof AndroidNative.shareBackupFile === 'function') {
                AndroidNative.shareBackupFile(fname, text);
            } else {
                const blob = new Blob([text], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = fname;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
            }
            try { showToast('تم تصدير نسخة احتياطية مشفّرة بنجاح'); } catch (e) {}
        } catch (e) {
            try { showToast('تعذر إنشاء النسخة المشفّرة: ' + (e.message || ''), true); } catch (e2) {}
        }
    }
    root.exportEncryptedBackupJSON = exportEncryptedBackupJSON;

    async function decryptAndApplyBackupEnvelope(env, password) {
        if (!isEnvelope(env)) { try { showToast('هذا الملف ليس نسخة احتياطية مشفّرة صالحة', true); } catch (e2) {} return false; }
        if (!password) { try { showToast('أدخل كلمة السر لفك التشفير', true); } catch (e2) {} return false; }
        const data = await decryptEnvelope(env, password);
        const v = validateBackup(data);
        if (!v.ok) { try { showToast(v.error, true); } catch (e2) {} return false; }
        applyRestoredDatabase(v.data);
        try { showToast('تمت استعادة النسخة الاحتياطية المشفّرة بنجاح'); } catch (e2) {}
        return true;
    }
    root.decryptAndApplyBackupEnvelope = decryptAndApplyBackupEnvelope;
    root.isEncryptedBackupEnvelope = isEnvelope;

    function importBackupJSON(event) {
        const file = event && event.target && event.target.files && event.target.files[0];
        if (!file) return;
        const password = pwValue();
        const reader = new FileReader();
        reader.onload = async (e) => {
            try {
                const env = JSON.parse(e.target.result);
                if (isEnvelope(env)) {
                    await decryptAndApplyBackupEnvelope(env, password);
                } else {
                    const v = validateBackup(env);
                    if (!v.ok) { try { showToast(v.error, true); } catch (e2) {} return; }
                    applyRestoredDatabase(v.data);
                    try { showToast('تمت استعادة النسخة الاحتياطية بنجاح'); } catch (e2) {}
                }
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
            if (typeof db !== 'undefined') {
                if (parsed.categories) db.categories = parsed.categories;
                if (parsed.currencies) db.currencies = parsed.currencies;
                if (parsed.persons) db.persons = parsed.persons;
                if (parsed.transactions) db.transactions = parsed.transactions;
                if (parsed.reminders) db.reminders = parsed.reminders;
                if (parsed.general) db.general = Object.assign({}, db.general, parsed.general);
                if (parsed.messages) db.messages = Object.assign({}, db.messages, parsed.messages);
                if (parsed.profile) db.profile = Object.assign({}, db.profile, parsed.profile);
                if (typeof saveDB === 'function') saveDB();
                if (typeof syncNativeReminders === 'function') syncNativeReminders();
                if (typeof updateDrawerBadges === 'function') updateDrawerBadges();
                if (typeof renderCurrencyFilterBar === 'function') renderCurrencyFilterBar();
                if (typeof renderCategoryStrip === 'function') renderCategoryStrip();
                if (typeof renderAccountsList === 'function') renderAccountsList();
            }
            showToast('تم التراجع إلى ما قبل آخر استعادة');
        } catch (e) {
            try { showToast('تعذر التراجع إلى النسخة السابقة', true); } catch (e2) {}
        }
    };

    /* ---------- Google Drive (عبر الجسر الأصلي للأندرويد) ---------- */
    const DRIVE_EMAIL_KEY = 'dm_drive_email_v1';
    let driveEmail = '';
    try {
        driveEmail = localStorage.getItem(DRIVE_EMAIL_KEY) || (typeof db !== 'undefined' && db.general && db.general.driveEmail) || '';
    } catch (e) {}

    function driveEmailBadge() {
        const el = document.getElementById('drive-account-badge');
        if (el) el.textContent = driveEmail ? driveEmail : 'لم يتم اختيار حساب';
        const gDrive = document.getElementById('g-drive');
        if (gDrive && driveEmail) gDrive.value = driveEmail;
    }
    root.refreshDriveEmailBadge = driveEmailBadge;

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

    root.onAndroidGoogleAccountSelected = function onAndroidGoogleAccountSelected(email) {
        driveEmail = email || '';
        try { localStorage.setItem(DRIVE_EMAIL_KEY, driveEmail); } catch (e) {}
        if (typeof db !== 'undefined' && db.general && driveEmail) {
            db.general.driveEmail = driveEmail;
            if (typeof saveDB === 'function') saveDB();
        }
        driveEmailBadge();
        if (driveEmail) { try { showToast('تم اختيار حساب Google بنجاح'); } catch (e) {} }
        if (root.__exitDrivePending && driveEmail) {
            root.__exitDrivePending = false;
            backupToDriveFromExit();
        }
    };

    function driveNeedsInternet() {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
            try { showToast('الرفع إلى جوجل درايف يحتاج إنترنت. باقي البرنامج يعمل بدون نت.', true); } catch (e) {}
            return false;
        }
        return true;
    }

    async function backupToDrive() {
        if (!driveNeedsInternet()) return;
        if (!driveEmail) { pickGoogleAccountForDrive(); return; }
        const password = pwValue();
        if (!password) { try { showToast('أدخل كلمة سر للنسخة المشفّرة أولاً', true); } catch (e) {} return; }
        try {
            if (!(root.AndroidNative && typeof AndroidNative.uploadToDrive === 'function')) {
                showToast('رفع النسخة إلى Drive متاح داخل تطبيق أندرويد فقط', true);
                return;
            }
            const dataToExport = typeof db !== 'undefined' ? db : {};
            const env = await encryptData(dataToExport, password);
            const text = JSON.stringify(env);
            AndroidNative.uploadToDrive(driveEmail, `Daftar_Backup_${todayISO()}.json`, text);
            showToast('جاري رفع النسخة إلى Google Drive...');
        } catch (e) {
            try { showToast('تعذر إنشاء النسخة المشفّرة: ' + (e.message || ''), true); } catch (e2) {}
        }
    }
    root.backupToDrive = backupToDrive;

    async function backupToDriveFromExit() {
        if (!driveNeedsInternet()) return;
        if (!driveEmail) {
            root.__exitDrivePending = true;
            pickGoogleAccountForDrive();
            try { showToast('اختر حساب Google ثم تُرفع النسخة تلقائياً'); } catch (e) {}
            return;
        }
        try {
            if (!(root.AndroidNative && typeof AndroidNative.uploadToDrive === 'function')) {
                showToast('رفع النسخة إلى Drive متاح داخل تطبيق أندرويد فقط', true);
                return;
            }
            const dataToExport = typeof db !== 'undefined' ? db : {};
            const password = pwValue();
            const payload = password
                ? JSON.stringify(await encryptData(dataToExport, password))
                : JSON.stringify(dataToExport, null, 2);
            const fname = password
                ? `Daftar_Backup_${todayISO()}.json`
                : `Daftar_Backup_plain_${todayISO()}.json`;
            AndroidNative.uploadToDrive(driveEmail, fname, payload);
            showToast(password ? 'جاري رفع نسخة مشفّرة إلى Google Drive...' : 'جاري رفع نسخة إلى Google Drive...');
        } catch (e) {
            try { showToast('تعذر رفع النسخة إلى Drive: ' + (e.message || ''), true); } catch (e2) {}
        }
    }
    root.backupToDriveFromExit = backupToDriveFromExit;

    root.onAndroidDriveSyncSuccess = function onAndroidDriveSyncSuccess() {
        try { showToast('تم رفع النسخة الاحتياطية إلى Google Drive بنجاح'); } catch (e) {}
    };
    root.onAndroidDriveSyncError = function onAndroidDriveSyncError(message) {
        try { showToast(message || 'تعذر رفع النسخة إلى Google Drive', true); } catch (e) {}
    };

    document.addEventListener('DOMContentLoaded', driveEmailBadge);

    function restoreFromDrive() {
        if (!driveNeedsInternet()) return;
        if (!driveEmail) { pickGoogleAccountForDrive(); return; }
        try {
            if (root.AndroidNative && typeof AndroidNative.listDriveBackupFiles === 'function') {
                AndroidNative.listDriveBackupFiles(driveEmail);
                showToast('جاري جلب قائمة النسخ من Drive...');
            } else {
                showToast('ميزة Google Drive متاحة داخل تطبيق أندرويد فقط', true);
            }
        } catch (e) {
            try { showToast('تعذر الاتصال بـ Google Drive', true); } catch (e2) {}
        }
    }
    root.restoreFromDrive = restoreFromDrive;

    root.onDriveBackupsList = function onDriveBackupsList(json) {
        let files = [];
        try { files = JSON.parse(json) || []; } catch (e) {}
        const host = document.getElementById('drive-backups-list');
        if (!host) return;
        if (!files.length) { host.innerHTML = '<p class="text-xs text-slate-500 dark:text-slate-400">لا توجد نسخ محفوظة على Google Drive</p>'; return; }
        host.innerHTML = files.map(f => `
            <button type="button" class="w-full text-right h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold flex items-center justify-between cursor-pointer" data-file-id="${String(f.id || '').replace(/"/g, '')}">
                <span class="truncate">${String(f.name || f.id || '').replace(/</g, '&lt;')}</span><span class="text-slate-400 shrink-0 mr-2">${String(f.modifiedTime || '').slice(0, 10)}</span>
            </button>`).join('');
        host.querySelectorAll('[data-file-id]').forEach(btn => {
            btn.onclick = () => {
                try {
                    if (root.AndroidNative && typeof AndroidNative.downloadDriveBackupFile === 'function') {
                        AndroidNative.downloadDriveBackupFile(driveEmail, btn.getAttribute('data-file-id'));
                        showToast('جاري تنزيل النسخة الاحتياطية...');
                    }
                } catch (e) {}
            };
        });
    };

    root.onDriveBackupsError = function onDriveBackupsError(message) {
        try { showToast(message || 'تعذر جلب نسخ Google Drive', true); } catch (e) {}
    };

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

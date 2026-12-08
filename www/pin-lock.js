/* pin-lock.js — قفل التطبيق برمز PIN من 4 أرقام (اختياري)، مع تجزئة وملح محليين.
   لا يُخزَّن الرمز نفسه أبداً؛ يُخزَّن فقط SHA-256(ملح + ':' + الرمز) والملح العشوائي.
   يعيد القفل تلقائياً إن بقي التطبيق في الخلفية أو دون لمس أكثر من 60 ثانية.
   ملاحظة بنية الملف: hashPin() وتصدير module.exports موضوعان قبل أي استخدام لـ window/document حتى
   يبقى الملف قابلاً لـ require() من Node للاختبارات، بينما بقية الملف (ربط الواجهة الفعلي) لا يعمل
   إلا داخل متصفح. */
(function (root) {
    'use strict';

    function subtle() {
        const c = root.crypto || (typeof globalThis !== 'undefined' ? globalThis.crypto : null);
        if (!c || !c.subtle) throw new Error('crypto-unavailable');
        return c.subtle;
    }
    function toHex(buf) {
        return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
    }
    async function hashPin(pin, salt) {
        const data = new TextEncoder().encode(String(salt || '') + ':' + String(pin || ''));
        const digest = await subtle().digest('SHA-256', data);
        return toHex(digest);
    }
    if (typeof module !== 'undefined' && module.exports) module.exports = { hashPin };

    if (typeof document === 'undefined') return; /* بيئة Node (اختبار): لا نربط الواجهة */

    const RELOCK_MS = 60000;
    root.isAppUnlockedThisSession = root.isAppUnlockedThisSession || false;
    root.pinFailedAttempts = root.pinFailedAttempts || 0;

    let currentDigits = '';
    let hiddenAt = null;
    let lastActiveAt = Date.now();
    let idleTimer = null;

    function bumpIdle() {
        lastActiveAt = Date.now();
    }

    function tickIdleLock() {
        if (!isPinEnabled()) return;
        if (document.hidden) return;
        const screen = document.getElementById('pin-lock-screen');
        const locked = screen && !screen.classList.contains('hidden');
        if (locked) return;
        if (Date.now() - lastActiveAt >= RELOCK_MS) {
            root.isAppUnlockedThisSession = false;
            showPinLockScreen();
        }
    }

    function getSecStore() {
        if (typeof db !== 'undefined' && db && db.general) return db.general;
        if (typeof appState !== 'undefined' && appState && appState.settings) return appState.settings;
        return null;
    }
    function saveSecStore() {
        if (typeof saveDB === 'function') { saveDB(); return; }
        if (typeof saveState === 'function') { saveState(); }
    }
    function isPinEnabled() {
        const s = getSecStore();
        return !!(s && s.pinHash && (s.passwordLock !== false));
    }

    function randomSaltHex() {
        const c = root.crypto || (typeof globalThis !== 'undefined' ? globalThis.crypto : null);
        if (!c || !c.getRandomValues) throw new Error('crypto-unavailable');
        const bytes = c.getRandomValues(new Uint8Array(16));
        return Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('');
    }

    async function setPin(pin) {
        const s = getSecStore();
        if (!s) return;
        const salt = randomSaltHex();
        const hash = await hashPin(pin, salt);
        s.pinHash = hash;
        s.pinSalt = salt;
        if ('passwordLock' in s || (typeof db !== 'undefined' && s === db.general)) {
            s.passwordLock = true;
            const gPw = document.getElementById('g-pw');
            if (gPw) gPw.checked = true;
        }
        saveSecStore();
    }

    async function verifyPin(pin) {
        const s = getSecStore();
        if (!s || !s.pinHash) return false;
        const hash = await hashPin(pin, s.pinSalt || '');
        return hash === s.pinHash;
    }

    function disablePin() {
        const s = getSecStore();
        if (s) {
            s.pinHash = '';
            s.pinSalt = '';
            if ('passwordLock' in s || (typeof db !== 'undefined' && s === db.general)) {
                s.passwordLock = false;
                const gPw = document.getElementById('g-pw');
                if (gPw) gPw.checked = false;
            }
            saveSecStore();
        }
        root.isAppUnlockedThisSession = true;
        root.pinFailedAttempts = 0;
        renderSettingsCard();
        try { showToast('تم تعطيل قفل PIN'); } catch (e) {}
    }

    function renderDots() {
        const container = document.getElementById('pin-dots-container');
        if (!container) return;
        container.innerHTML = Array.from({ length: 4 }).map((_, i) =>
            `<span class="w-4 h-4 rounded-full transition-colors ${i < currentDigits.length ? 'bg-[#F6E7B8]' : 'bg-slate-700'}"></span>`
        ).join('');
    }

    function setError(msg) {
        const err = document.getElementById('pin-error-msg');
        if (err) err.textContent = msg || '';
    }

    async function submitPin() {
        const pin = currentDigits;
        const ok = await verifyPin(pin);
        currentDigits = '';
        renderDots();
        if (ok) {
            root.isAppUnlockedThisSession = true;
            root.pinFailedAttempts = 0;
            bumpIdle();
            hidePinLockScreen();
            try { showToast('تم فتح القفل بنجاح'); } catch (e) {}
        } else {
            root.pinFailedAttempts = (root.pinFailedAttempts || 0) + 1;
            setError('رمز غير صحيح، حاول مجدداً');
        }
    }

    function appendDigit(d) {
        if (currentDigits.length >= 4) return;
        currentDigits += d;
        renderDots();
        setError('');
        if (currentDigits.length === 4) submitPin();
    }

    function backspaceDigit() {
        currentDigits = currentDigits.slice(0, -1);
        renderDots();
    }

    function renderKeypad() {
        const pad = document.getElementById('pin-keypad');
        if (!pad) return;
        pad.setAttribute('dir', 'ltr');
        const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'];
        pad.innerHTML = keys.map(k => {
            if (k === '') return '<div></div>';
            return `<button type="button" data-key="${k}" class="h-14 rounded-xl bg-slate-800 hover:bg-slate-700 active:bg-slate-600 text-white text-xl font-black transition cursor-pointer">${k}</button>`;
        }).join('');
        pad.querySelectorAll('[data-key]').forEach(btn => {
            btn.onclick = () => {
                const k = btn.getAttribute('data-key');
                if (k === '⌫') backspaceDigit(); else appendDigit(k);
            };
        });
    }

    function showPinLockScreen() {
        const screen = document.getElementById('pin-lock-screen');
        if (!screen) return;
        currentDigits = '';
        setError('');
        renderDots();
        renderKeypad();
        screen.style.display = '';
        screen.classList.remove('hidden');
        screen.classList.add('flex');
    }
    root.showPinLockScreen = showPinLockScreen;

    function hidePinLockScreen() {
        const screen = document.getElementById('pin-lock-screen');
        if (screen) {
            screen.classList.add('hidden');
            screen.classList.remove('flex');
            screen.style.display = 'none';
        }
    }
    root.hidePinLockScreen = hidePinLockScreen;

    function initAppPinSecurity() {
        if (isPinEnabled() && !root.isAppUnlockedThisSession) {
            showPinLockScreen();
        }
        renderSettingsCard();
    }
    root.initAppPinSecurity = initAppPinSecurity;

    function renderSettingsCard() {
        const card = document.getElementById('pa-pin-card');
        if (!card) return;
        const s = getSecStore();
        const hasPin = !!(s && s.pinHash);
        if (!hasPin) {
            card.innerHTML = `
                <h3 class="font-black text-sm text-slate-900 dark:text-white mb-1">🔐 تعيين رمز قفل (PIN)</h3>
                <p class="text-[11px] text-slate-500 dark:text-slate-400 mb-3">عند تفعيله سيُطلب إدخاله عند فتح التطبيق أو بعد دقيقة دون استخدام، أو العودة من الخلفية بعد دقيقة.</p>
                <form id="pin-set-form" class="flex gap-2">
                    <input type="password" inputmode="numeric" maxlength="4" pattern="[0-9]{4}" id="pin-set-input" dir="ltr" placeholder="4 أرقام" class="h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-center tracking-widest w-32 focus:outline-none focus:border-[#16324A]">
                    <button type="submit" class="h-10 px-4 rounded-xl bg-[#16324A] hover:bg-[#0E2233] text-white font-bold text-xs cursor-pointer">تفعيل القفل</button>
                </form>`;
            const form = document.getElementById('pin-set-form');
            if (form) form.onsubmit = async (e) => {
                e.preventDefault();
                const val = document.getElementById('pin-set-input').value.trim();
                if (!/^[0-9]{4}$/.test(val)) { try { showToast('أدخل 4 أرقام بالضبط', true); } catch (e2) {} return; }
                await setPin(val);
                root.isAppUnlockedThisSession = true;
                renderSettingsCard();
                if (typeof root.renderBiometricSettingsCard === 'function') root.renderBiometricSettingsCard();
                try { showToast('تم تفعيل قفل التطبيق'); } catch (e2) {}
            };
        } else {
            card.innerHTML = `
                <h3 class="font-black text-sm text-slate-900 dark:text-white mb-1">🔐 قفل التطبيق (PIN) مُفعَّل</h3>
                <p class="text-[11px] text-slate-500 dark:text-slate-400 mb-3">سيُطلب رمز PIN عند فتح التطبيق، أو بعد دقيقة دون لمس، أو العودة من الخلفية بعد دقيقة.</p>
                <div class="flex flex-wrap gap-2">
                    <button type="button" id="test-pin-lock-btn" class="h-10 px-3.5 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-[#0086B8] dark:text-sky-400 border border-sky-200 dark:border-sky-800 font-bold text-xs cursor-pointer">قفل الآن</button>
                    <button type="button" id="disable-pin-btn" class="h-10 px-3.5 rounded-xl bg-rose-50 dark:bg-rose-950 text-[#b91c1c] dark:text-rose-400 border border-rose-200 dark:border-rose-800 font-bold text-xs cursor-pointer">تعطيل القفل</button>
                </div>`;
            const lockBtn = document.getElementById('test-pin-lock-btn');
            if (lockBtn) lockBtn.onclick = () => { root.isAppUnlockedThisSession = false; showPinLockScreen(); };
            const btn = document.getElementById('disable-pin-btn');
            if (btn) btn.onclick = () => disablePin();
        }
        if (typeof root.renderBiometricSettingsCard === 'function') root.renderBiometricSettingsCard();
    }
    root.renderPinSettingsCard = renderSettingsCard;

    document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
            hiddenAt = Date.now();
            return;
        }
        bumpIdle();
        if (hiddenAt && Date.now() - hiddenAt > RELOCK_MS && isPinEnabled()) {
            root.isAppUnlockedThisSession = false;
            showPinLockScreen();
        }
        hiddenAt = null;
    });
    ['pointerdown', 'keydown', 'touchstart'].forEach((ev) => {
        document.addEventListener(ev, bumpIdle, { passive: true });
    });
    idleTimer = setInterval(tickIdleLock, 4000);

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => { setTimeout(initAppPinSecurity, 0); });
    } else {
        setTimeout(initAppPinSecurity, 0);
    }
})(typeof window !== 'undefined' ? window : globalThis);

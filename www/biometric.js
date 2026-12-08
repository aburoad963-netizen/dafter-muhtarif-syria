/* ===== فتح التطبيق ببصمة الجوال (اختياري) ===== */
(function () {
    const bridge = () => window.AndroidNative;
    const status = () => {
        try {
            return bridge() && typeof bridge().biometricStatus === 'function' ? bridge().biometricStatus() : 'unsupported';
        } catch (e) { return 'unsupported'; }
    };
    const getStore = () => {
        if (typeof db !== 'undefined' && db && db.general) return db.general;
        if (typeof appState !== 'undefined' && appState && appState.settings) return appState.settings;
        return null;
    };
    const saveStore = () => {
        if (typeof saveDB === 'function') { saveDB(); return; }
        if (typeof saveState === 'function') saveState();
    };
    const enabled = () => {
        const s = getStore();
        if (!s) return false;
        return !!(s.biometricLock || s.fingerprint);
    };
    const hasPin = () => {
        const s = getStore();
        return !!(s && s.pinHash && s.passwordLock !== false);
    };

    const styleEl = document.createElement('style');
    styleEl.textContent = `
        .pa-bio-btn { display:inline-flex; align-items:center; justify-content:center; gap:8px; margin-bottom:14px; padding:10px 20px; border-radius:8px; background:#16324A; color:#fff; font-weight:800; font-size:13px; border:0; cursor:pointer; }
        .pa-bio-btn:active { transform:scale(.97); }
    `;
    document.head.appendChild(styleEl);

    function unlock() {
        try { isAppUnlockedThisSession = true; } catch (e) {}
        try { pinFailedAttempts = 0; } catch (e) {}
        if (typeof window.hidePinLockScreen === 'function') {
            window.hidePinLockScreen();
        } else {
            const scr = document.getElementById('pin-lock-screen');
            if (scr) { scr.classList.add('hidden'); scr.classList.remove('flex'); scr.style.display = 'none'; }
        }
        try { showToast('تم فتح القفل بالبصمة ✔'); } catch (e) {}
    }

    function enableFingerprintSetting() {
        const s = getStore();
        if (s) {
            s.fingerprint = true;
            s.biometricLock = true;
            saveStore();
        }
        const gFp = document.getElementById('g-fp');
        if (gFp) gFp.checked = true;
        const bioToggle = document.getElementById('bio-toggle');
        if (bioToggle) bioToggle.checked = true;
    }

    window.onBiometricResult = function (ok, msg) {
        setTimeout(() => { window.__paBioInFlight = false; }, 1200);
        if (ok) {
            if (window.__paBioRestorePending) {
                window.__paBioRestorePending = false;
                enableFingerprintSetting();
                try { showToast('تم استعادة فتح البصمة ✔'); } catch (e) {}
            }
            return unlock();
        }
        window.__paBioRestorePending = false;
        const err = document.getElementById('pin-error-msg');
        if (err) err.textContent = msg ? ('لم يتم التحقق: ' + msg) : 'لم يتم التحقق من البصمة';
    };

    window.restoreFingerprintOnLock = function () {
        const st = status();
        if (st !== 'available') {
            try {
                showToast(st === 'not_enrolled'
                    ? 'لا توجد بصمة مسجلة في الهاتف. أضفها من إعدادات الجهاز ثم اضغط استعادة البصمة.'
                    : 'البصمة غير متاحة على هذا الجهاز. تأكد أنك داخل تطبيق أندرويد.', true);
            } catch (e) {}
            return;
        }
        window.__paBioRestorePending = true;
        window.startBiometricUnlock();
    };

    window.startBiometricUnlock = function () {
        const st = status();
        if (st !== 'available') {
            try {
                showToast(st === 'not_enrolled' ? 'لا توجد بصمة مسجلة في الهاتف. أضفها من إعدادات الهاتف.' : 'البصمة غير متاحة على هذا الجهاز', true);
            } catch (e) {}
            return;
        }
        window.__paBioInFlight = true;
        try { bridge().authenticateBiometric('فتح دفتر محترف سوريا', 'استخدم بصمتك أو قفل الشاشة'); }
        catch (e) { window.__paBioInFlight = false; try { showToast('تعذر تشغيل البصمة', true); } catch (e2) {} }
    };

    function decorateLockScreen() {
        const screen = document.getElementById('pin-lock-screen');
        if (!screen) return false;
        const err = document.getElementById('pin-error-msg');
        let btn = document.getElementById('bio-unlock-btn');
        if (!btn) {
            btn = document.createElement('button');
            btn.type = 'button';
            btn.id = 'bio-unlock-btn';
            btn.className = 'pa-bio-btn';
            btn.innerHTML = '<span>☝️</span> فتح بالبصمة';
            btn.onclick = () => window.startBiometricUnlock();
            if (err) err.insertAdjacentElement('afterend', btn);
        }
        let restoreBtn = document.getElementById('bio-restore-btn');
        if (!restoreBtn) {
            restoreBtn = document.createElement('button');
            restoreBtn.type = 'button';
            restoreBtn.id = 'bio-restore-btn';
            restoreBtn.className = 'pa-bio-btn';
            restoreBtn.style.background = '#1F6F86';
            restoreBtn.innerHTML = '<span>☝️</span> استعادة البصمة';
            restoreBtn.onclick = () => window.restoreFingerprintOnLock();
            if (btn && btn.parentNode) btn.insertAdjacentElement('afterend', restoreBtn);
            else if (err) err.insertAdjacentElement('afterend', restoreBtn);
        }
        const st = status();
        const available = st === 'available';
        const bioOn = enabled() && available;
        btn.classList.toggle('hidden', !available);
        btn.style.display = available ? '' : 'none';
        restoreBtn.classList.remove('hidden');
        restoreBtn.style.display = '';
        restoreBtn.innerHTML = '<span>☝️</span> ' + (bioOn ? 'لم يظهر زر البصمة؟ استعادة' : 'استعادة البصمة');
        const pinOn = hasPin();
        const pad = document.getElementById('pin-keypad');
        const dots = document.getElementById('pin-dots-container');
        if (pad) pad.style.display = pinOn ? '' : 'none';
        if (dots) dots.style.display = pinOn ? '' : 'none';
        const sub = document.getElementById('pin-lock-subtitle');
        if (sub) sub.textContent = pinOn ? (available ? 'استخدم البصمة أو أدخل رمز PIN' : 'أدخل رمز الحماية (PIN) لفتح التطبيق') : 'استخدم البصمة لفتح التطبيق';
        return bioOn;
    }

    const origShow = window.showPinLockScreen;
    if (typeof origShow === 'function') {
        window.showPinLockScreen = function () {
            origShow.apply(this, arguments);
            if (decorateLockScreen() && !window.__paBioInFlight) setTimeout(window.startBiometricUnlock, 350);
        };
    }

    const origInit = window.initAppPinSecurity;
    if (typeof origInit === 'function') {
        window.initAppPinSecurity = function () {
            origInit.apply(this, arguments);
            let unlocked = false;
            try { unlocked = !!window.isAppUnlockedThisSession; } catch (e) {}
            if (enabled() && !hasPin() && !unlocked && status() === 'available') {
                window.showPinLockScreen();
            }
            renderSettingsCard();
        };
    }

    function renderSettingsCard() {
        const pinCard = document.getElementById('pa-pin-card');
        if (!pinCard) return;
        let card = document.getElementById('bio-settings-card');
        if (!card) {
            card = document.createElement('div');
            card.id = 'bio-settings-card';
            card.className = 'bg-white dark:bg-slate-900 p-3.5 rounded-xl shadow-xs space-y-2';
            pinCard.insertAdjacentElement('afterend', card);
        }
        const st = status();
        const txt = st === 'available'
            ? 'متاحة على هذا الجهاز'
            : (st === 'not_enrolled'
                ? 'لا توجد بصمة مسجلة في الهاتف'
                : (st === 'unsupported' ? 'متاحة في تطبيق أندرويد فقط' : 'غير متاحة على هذا الجهاز'));
        const isChecked = enabled() && (st === 'available' || !bridge());
        if (bridge() && st !== 'available') {
            const gFp = document.getElementById('g-fp');
            if (gFp && gFp.checked) gFp.checked = false;
        }
        card.innerHTML = `
            <div class="flex items-center justify-between gap-3">
                <div class="flex-1">
                    <h3 class="font-black text-sm text-slate-900 dark:text-white mb-0.5">☝️ فتح التطبيق بالبصمة</h3>
                    <p class="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">يُطلب التحقق بالبصمة عند فتح التطبيق فقط، دون قفل تلقائي. إن اختفى الزر من شاشة القفل استخدم «استعادة البصمة». الحالة: <b class="text-[#0086B8] dark:text-sky-400">${txt}</b></p>
                </div>
                <label class="sky-switch"><input type="checkbox" id="bio-toggle" ${isChecked ? 'checked' : ''} ${st === 'available' || isChecked ? '' : 'disabled'}><span class="sky-slider"></span></label>
            </div>`;
        const toggle = card.querySelector('#bio-toggle');
        if (toggle) {
            toggle.onchange = e => {
                const on = e.target.checked;
                if (on && status() !== 'available') {
                    e.target.checked = false;
                    try { showToast('البصمة غير متاحة على هذا الجهاز', true); } catch (err) {}
                    return;
                }
                const s = getStore();
                if (s) {
                    if ('fingerprint' in s || (typeof db !== 'undefined' && s === db.general)) s.fingerprint = on;
                    if ('biometricLock' in s || (typeof appState !== 'undefined' && s === appState.settings)) s.biometricLock = on;
                    saveStore();
                }
                const gFp = document.getElementById('g-fp');
                if (gFp) gFp.checked = on;
                try { isAppUnlockedThisSession = true; } catch (err) {}
                try { showToast(on ? 'تم تفعيل الفتح بالبصمة ✔' : 'تم إيقاف الفتح بالبصمة'); } catch (err) {}
            };
        }
    }
    window.renderBiometricSettingsCard = renderSettingsCard;

    function boot() { renderSettingsCard(); decorateLockScreen(); }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
    window.addEventListener('androidnative-ready', () => { renderSettingsCard(); decorateLockScreen(); });
})();

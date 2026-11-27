/* license-ui.js — ربط الترخيص بالتطبيق: بوابة القراءة فقط + نافذة التفعيل + بطاقة الإعدادات.
   لا يغيّر appState ولا app.js مباشرة (الحالة تُحفظ خارج appState، فلا تتأثر بالنسخ الاحتياطي ولا بالاستعادة).
   أوضاع البناء:
     DIRECT      (APK للتوزيع المباشر): تجربة 14 يوماً/50 تدوينة ثم قراءة فقط حتى إدخال كود تفعيل.
     PLAY_STORE  (AAB لمتجر Google): لا يظهر أي تفعيل يدوي (يخالف سياسة المدفوعات). التطبيق كامل افتراضياً حتى يُربط
                 Google Play Billing: عند تنفيذ root.PA_PLAY_BILLING = { isEntitled(), purchase() } وضبط
                 PA_LIC.CONFIG.ENFORCE_IN_PLAY = true في license-core.js يُطبَّق الاشتراك عبر المتجر.
   ملاحظة بنية الملف: describeStatus() وتصدير module.exports موضوعان قبل أي استخدام لـ window/document حتى
   يبقى الملف قابلاً لـ require() من Node (اختبارات) بلا كسر، بينما بقية الملف (ربط الواجهة الفعلي) لا يعمل
   إلا داخل متصفح حيث LIC = root.PA_LIC موجود فعلاً. */
(function (root) {
    'use strict';

    function describeStatus(e) {
        if (!e) return '';
        const trialDocs = (root.PA_LIC && root.PA_LIC.CONFIG && root.PA_LIC.CONFIG.TRIAL_DOCS) || 50;
        if (e.status === 'activated') return '✅ التطبيق مُفعَّل على هذا الجهاز';
        if (e.status === 'play') return 'نسخة Google Play';
        if (e.status === 'trial') return `🕒 فترة تجريبية: باقي ${e.daysLeft} يوم و${e.docsLeft} تدوينة (من ${trialDocs})`;
        if (e.status === 'expired') return e.tampered ? '⛔ حالة الترخيص غير صالحة — وضع القراءة فقط' : '⛔ انتهت الفترة التجريبية — وضع القراءة فقط';
        return '';
    }
    if (typeof module !== 'undefined' && module.exports) module.exports = { describeStatus };

    const LIC = root.PA_LIC;
    if (!LIC) return; /* بيئة Node (اختبار) أو تحميل غير مكتمل: لا نربط الواجهة */

    const KEY = 'dm_lic_v1';
    const DEV_WA = '963952575089';
    const ls = {
        get(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } },
        set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
    };
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    const GATE = root.PA_LIC_GATE = {
        ready: false, mode: 'direct', deviceId: '', state: null, ev: { status: 'trial', canWrite: true },
        canMutate() { return !this.ready || !!(this.ev && this.ev.canWrite); },
        onBlocked() {
            try { showToast('انتهت الفترة التجريبية — التطبيق في وضع القراءة فقط. فعّله لمتابعة العمل.', true); } catch (e) {}
            if (!GATE._lastPrompt || Date.now() - GATE._lastPrompt > 2500) { GATE._lastPrompt = Date.now(); openActivation(); }
        },
        touch() { return touch(); },
        start() { return start(); },
        open() { return openActivation(); }
    };

    /* ---------- بيئة التشغيل ---------- */
    function detectMode() {
        try { if (root.AndroidNative && typeof AndroidNative.isPlayStore === 'function' && AndroidNative.isPlayStore()) return 'play'; } catch (e) {}
        return root.PA_BUILD_IS_PLAY_STORE ? 'play' : 'direct';
    }
    async function getSeed() {
        try { if (root.desktopApi && typeof desktopApi.getDeviceSeed === 'function') { const s = await desktopApi.getDeviceSeed(); if (s) return String(s); } } catch (e) {}
        try { if (root.AndroidNative && typeof AndroidNative.getDeviceSeed === 'function') { const s = AndroidNative.getDeviceSeed(); if (s) return String(s); } } catch (e) {}
        let r = ls.get('dm_lic_seed');
        if (!r) {
            r = 'web:' + (root.crypto && root.crypto.randomUUID ? root.crypto.randomUUID() : String(Date.now()) + Math.random());
            ls.set('dm_lic_seed', r);
        }
        return r;
    }
    const docCount = () => { try { return (appState.transactions || []).length; } catch (e) { return 0; } };

    /* ---------- التخزين في أكثر من مكان ---------- */
    async function readCopies() {
        const out = [ls.get(KEY)];
        try { if (root.AndroidNative && typeof AndroidNative.licenseRead === 'function') out.push(AndroidNative.licenseRead()); } catch (e) {}
        try {
            if (root.desktopApi && typeof desktopApi.licenseRead === 'function') {
                const r = await desktopApi.licenseRead();
                (Array.isArray(r) ? r : [r]).forEach(x => out.push(x));
            }
        } catch (e) {}
        return out.filter(Boolean);
    }
    async function persist(secret, state) {
        const sealed = await LIC.sealState(secret, state);
        ls.set(KEY, sealed);
        try { if (root.AndroidNative && typeof AndroidNative.licenseWrite === 'function') AndroidNative.licenseWrite(sealed); } catch (e) {}
        try { if (root.desktopApi && typeof desktopApi.licenseWrite === 'function') await desktopApi.licenseWrite(sealed); } catch (e) {}
    }

    /* ---------- التشغيل ---------- */
    let secret = null, started = null;
    function start() {
        if (!started) started = init().catch(err => {
            /* تعذّر التحقق (لا crypto / لا سرّ): لا نقفل العميل — لكن نسجّل السبب */
            try { console.error('license init failed', err); } catch (e) {}
            GATE.ready = false; GATE.ev = { status: 'unknown', canWrite: true }; renderAll();
        });
        return started;
    }
    async function init() {
        GATE.mode = detectMode();
        if (GATE.mode === 'play' && !LIC.CONFIG.ENFORCE_IN_PLAY) {
            GATE.ev = { status: 'play', canWrite: true }; GATE.ready = true; renderAll(); return;
        }
        if (typeof root.__paLicSecret !== 'function') throw new Error('license-secret.js غير موجود');
        secret = root.__paLicSecret();
        GATE.deviceId = await LIC.deviceIdFromSeed(await getSeed());
        const now = Date.now(), docs = docCount();
        let state = await LIC.loadMerged(secret, GATE.deviceId, await readCopies(), now, docs);
        state = LIC.advance(state, now, docs);
        GATE.state = state;
        await persist(secret, state);
        evaluate();
        GATE.ready = true;
        renderAll();
        if (GATE.ev.status === 'trial' && (GATE.ev.daysLeft <= 3 || GATE.ev.docsLeft <= 10)) {
            try { showToast(`الفترة التجريبية: باقي ${GATE.ev.daysLeft} يوم و${GATE.ev.docsLeft} تدوينة`); } catch (e) {}
        }
    }
    function evaluate() {
        GATE.ev = LIC.evaluate(GATE.state, { mode: GATE.mode, activated: !!GATE.state.code });
        if (GATE.mode === 'play' && LIC.CONFIG.ENFORCE_IN_PLAY && root.PA_PLAY_BILLING && typeof PA_PLAY_BILLING.isEntitled === 'function') {
            Promise.resolve(PA_PLAY_BILLING.isEntitled()).then(ok => { if (ok) { GATE.ev = { status: 'activated', canWrite: true }; renderAll(); } }).catch(() => {});
        }
    }
    let touching = null;
    function touch() {
        if (!GATE.ready || !secret || !GATE.state) return Promise.resolve();
        touching = (touching || Promise.resolve()).then(async () => {
            const before = GATE.state;
            const next = LIC.advance(before, Date.now(), docCount());
            if (next.maxDocs !== before.maxDocs || next.lastSeen - before.lastSeen > 3600000) await persist(secret, next);
            GATE.state = next;
            const was = GATE.ev.status;
            evaluate();
            if (was !== GATE.ev.status) renderAll(); else { renderChips(); renderCard(); }
        }).catch(() => {});
        return touching;
    }

    /* ---------- التفعيل ---------- */
    async function activate(codeText) {
        if (!secret || !GATE.state) return { ok: false, error: 'التطبيق غير جاهز بعد' };
        if (!LIC.normalizeCode(codeText)) return { ok: false, error: 'أدخل كود التفعيل' };
        if (!(await LIC.verifyCode(secret, GATE.deviceId, codeText))) return { ok: false, error: 'الكود غير صحيح لهذا الجهاز. تأكد من رقم الجهاز المرسل ومن نسخ الكود كاملاً.' };
        GATE.state = Object.assign({}, GATE.state, { code: (LIC.normalizeCode(codeText).match(/.{1,5}/g) || []).join('-') });
        await persist(secret, GATE.state);
        evaluate();
        renderAll();
        return { ok: true };
    }

    /* ---------- الواجهة ---------- */
    const fmtId = () => LIC.formatDeviceId(GATE.deviceId);
    function statusText() { return describeStatus(GATE.ev); }
    function copyText(text, btn) {
        const ok = () => { const o = btn.textContent; btn.textContent = '✔ تم النسخ'; setTimeout(() => { btn.textContent = o; }, 1400); };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, () => {});
        else { const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); ok(); } catch (e) {} t.remove(); }
    }
    function waLink() {
        const msg = `مرحباً، أريد تفعيل تطبيق دفتر محترف سوريا.\nرقم الجهاز: ${fmtId()}`;
        return `https://wa.me/${DEV_WA}?text=${encodeURIComponent(msg)}`;
    }

    let dlg = null;
    function closeDlg() { if (dlg) { dlg.remove(); dlg = null; } }
    function openActivation() {
        closeDlg();
        if (!GATE.ready && GATE.ev.status === 'unknown') return;
        const play = GATE.mode === 'play';
        dlg = document.createElement('div');
        dlg.className = 'pa-modal-backdrop pa-lic-dlg';
        const activated = GATE.ev.status === 'activated';
        let body;
        if (play) {
            const billing = root.PA_PLAY_BILLING && typeof PA_PLAY_BILLING.purchase === 'function';
            body = `<p class="pa-lic-st">${esc(statusText())}</p>${billing ? '<button type="button" class="bk-primary" data-a="buy">الاشتراك عبر Google Play</button>' : ''}`;
        } else if (activated) {
            body = `<p class="pa-lic-st ok">${esc(statusText())}</p><div class="pa-lic-id">${esc(fmtId())}</div>`;
        } else {
            body = `<p class="pa-lic-st ${GATE.ev.status === 'expired' ? 'warn' : ''}">${esc(statusText())}</p>
                <label>رقم جهازك (أرسله للمطوّر)</label>
                <div class="pa-lic-id" dir="ltr">${esc(fmtId())}</div>
                <div class="pa-lic-row"><button type="button" class="bk-secondary" data-a="copyid">📋 نسخ الرقم</button><button type="button" class="bk-secondary" data-a="wa">💬 مراسلة المطوّر عبر واتساب</button></div>
                <label for="pa-lic-code">كود التفعيل</label>
                <input id="pa-lic-code" dir="ltr" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXXX-XXXXX-XXXXX-XXXXX">
                <div class="pa-lic-err" id="pa-lic-err" role="alert"></div>
                <button type="button" class="bk-primary" data-a="activate">تفعيل التطبيق</button>`;
        }
        dlg.innerHTML = `<div class="pa-modal pa-lic-modal" role="dialog" aria-modal="true"><div class="pa-exit-ic">🔑</div><h3>${activated ? 'الترخيص' : 'تفعيل التطبيق'}</h3>${body}
            <div class="pa-lic-foot"><button type="button" class="bk-secondary" data-a="close">${GATE.ev.canWrite ? 'إغلاق' : 'لاحقاً (قراءة فقط)'}</button></div></div>`;
        document.body.appendChild(dlg);
        dlg.addEventListener('click', e => { if (e.target === dlg) closeDlg(); });
        const code = dlg.querySelector('#pa-lic-code');
        if (code) code.addEventListener('keydown', e => { if (e.key === 'Enter') dlg.querySelector('[data-a="activate"]').click(); });
        dlg.querySelectorAll('[data-a]').forEach(b => b.onclick = async () => {
            const a = b.getAttribute('data-a');
            if (a === 'close') return closeDlg();
            if (a === 'copyid') return copyText(fmtId(), b);
            if (a === 'wa') { try { root.open(waLink(), '_blank'); } catch (e) {} return; }
            if (a === 'buy') { try { await PA_PLAY_BILLING.purchase(); await touch(); } catch (e) {} return; }
            if (a === 'activate') {
                b.disabled = true;
                const r = await activate(code.value);
                b.disabled = false;
                if (!r.ok) { dlg.querySelector('#pa-lic-err').textContent = r.error; return; }
                closeDlg();
                try { showToast('تم تفعيل التطبيق بنجاح ✅'); } catch (e) {}
            }
        });
        if (code) setTimeout(() => { try { code.focus(); } catch (e) {} }, 50);
    }

    /* ---------- شارة الحالة (الرئيسية والرأس) ---------- */
    const isEn = () => document.documentElement.dir === 'ltr';
    function plural(n, f) { /* f: [مفرد, مثنى, 3-10, 11+] */ return n === 1 ? f[0] : n === 2 ? f[1] : (n >= 3 && n <= 10) ? f[2] : f[3]; }
    function chipModel(id) {
        const e = GATE.ev, en = isEn();
        if (!GATE.ready) return null;
        if (e.status === 'trial') {
            const d = e.daysLeft, n = e.docsLeft;
            const lvl = (d <= 3 || n <= 5) ? 'bad' : (d <= 7 || n <= 15) ? 'warn' : 'ok';
            let txt = '';
            if (id === 'pa-lic-slot-hdr') {
                txt = en ? `${d}d / ${n}tx` : `تجريبي: ${d}ي و ${n}ت`;
            } else {
                txt = en
                    ? `Trial: ${d} day${d === 1 ? '' : 's'} & ${n} entr${n === 1 ? 'y' : 'ies'} left`
                    : `تجريبي: متبقي ${d} ${plural(d, ['يوم', 'يومان', 'أيام', 'يوماً'])} و ${n} ${plural(n, ['تدوينة', 'تدوينتان', 'تدوينات', 'تدوينة'])}`;
            }
            return { lvl, ico: '🕒', txt, tip: en ? 'Click to activate' : 'اضغط لإدخال كود التفعيل' };
        }
        if (e.status === 'expired') return { lvl: 'bad', ico: '🔒', txt: en ? 'Trial ended — Activate' : 'انتهت التجربة — فعّل الآن', tip: en ? 'Click to activate' : 'اضغط لإدخال كود التفعيل' };
        if (e.status === 'activated' && GATE.mode !== 'play') return { lvl: 'done', ico: '✅', txt: en ? 'Activated' : 'مُفعَّل', tip: en ? 'License details' : 'تفاصيل الترخيص', small: true };
        return null; /* نسخة Google Play: لا شارة */
    }
    function renderChips() {
        const isDismissed = ls.get('dm_dismiss_home_trial') === '1';
        for (const id of ['pa-lic-slot-hdr', 'pa-lic-slot-home']) {
            const host = document.getElementById(id); if (!host) continue;
            const m = chipModel(id);
            if (!m || (m.small && id === 'pa-lic-slot-home') || (id === 'pa-lic-slot-home' && isDismissed)) { host.innerHTML = ''; continue; }
            if (id === 'pa-lic-slot-home') {
                host.innerHTML = `<div class="pa-lic-chip-wrap flex items-center justify-between gap-2 w-full p-2.5 px-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs font-bold transition">
                    <button type="button" class="flex items-center gap-2 flex-1 text-right font-extrabold hover:opacity-80 transition cursor-pointer" onclick="window.paOpenLicense && window.paOpenLicense()">
                        <span class="text-sm">${m.ico}</span>
                        <span>${esc(m.txt)}</span>
                        <span class="text-[11px] underline text-amber-700 dark:text-amber-300 font-bold mr-auto">تفعيل الآن</span>
                    </button>
                    <button type="button" title="إخفاء من الواجهة الرئيسية" onclick="localStorage.setItem('dm_dismiss_home_trial','1'); if(window.PA_LIC_GATE) window.PA_LIC_GATE.touch();" class="w-6 h-6 rounded-full hover:bg-amber-200/60 dark:hover:bg-amber-900/60 flex items-center justify-center text-amber-700 dark:text-amber-300 font-black shrink-0 cursor-pointer">✕</button>
                </div>`;
            } else {
                host.innerHTML = `<button type="button" class="pa-lic-chip lvl-${m.lvl}" title="${esc(m.tip)}"><span aria-hidden="true">${m.ico}</span><span>${esc(m.txt)}</span></button>`;
                host.querySelector('button').onclick = openActivation;
            }
        }
    }
    function renderBanner() {
        /* الشريط الأحمر السفلي فقط عند انتهاء التجربة؛ العدّ التنازلي صار شارة في الرئيسية */
        let bar = document.getElementById('pa-lic-banner');
        const st = GATE.ev.status;
        const show = GATE.ready && st === 'expired';
        document.body.classList.toggle('pa-readonly', GATE.ready && st === 'expired');
        renderChips();
        if (!show) { if (bar) bar.remove(); return; }
        if (!bar) {
            bar = document.createElement('div');
            bar.id = 'pa-lic-banner'; bar.className = 'no-print';
            document.body.appendChild(bar);
        }
        bar.innerHTML = '<span>🔒 وضع القراءة فقط — انتهت الفترة التجريبية</span><button type="button">تفعيل</button>';
        bar.querySelector('button').onclick = openActivation;
    }
    function renderCard() {
        const host = document.getElementById('view-settings');
        if (!host || GATE.ev.status === 'unknown') return;
        let card = document.getElementById('pa-lic-card');
        if (!card) {
            card = document.createElement('div'); card.id = 'pa-lic-card'; card.className = 'pa-lic-card no-print';
            host.appendChild(card);
        }
        const play = GATE.mode === 'play';
        card.innerHTML = `<h3>🔑 الترخيص والتفعيل</h3><p class="pa-lic-st ${GATE.ev.status === 'expired' ? 'warn' : (GATE.ev.status === 'activated' ? 'ok' : '')}">${esc(statusText())}</p>
            ${play ? '' : `<div class="pa-lic-idrow"><span>رقم الجهاز</span><b dir="ltr">${esc(fmtId())}</b><button type="button" class="bk-secondary" data-a="copy">📋 نسخ</button></div>`}
            ${(play && !(root.PA_PLAY_BILLING)) ? '' : `<button type="button" class="bk-primary" data-a="open">${GATE.ev.status === 'activated' ? 'تفاصيل الترخيص' : (play ? 'الاشتراك' : 'إدخال كود التفعيل')}</button>`}`;
        const c = card.querySelector('[data-a="copy"]'); if (c) c.onclick = () => copyText(fmtId(), c);
        const o = card.querySelector('[data-a="open"]'); if (o) o.onclick = openActivation;
    }
    function renderAll() { renderBanner(); renderCard(); }
    try { new MutationObserver(() => { if (GATE.ready) renderChips(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['dir'] }); } catch (e) {}

    /* ---------- أنماط ---------- */
    const css = document.createElement('style');
    css.textContent = `
    .pa-modal-backdrop { position: fixed; inset: 0; z-index: 9999; background: rgba(15,23,42,.6); display: flex; align-items: center; justify-content: center; padding: 16px; }
    .pa-modal { background: var(--pa-card, #fff); color: var(--pa-text, #0f172a); border-radius: 18px; padding: 20px; width: 100%; max-width: 440px; box-shadow: 0 20px 60px rgba(0,0,0,.3); }
    .pa-exit-ic { font-size: 28px; text-align: center; }
    .pa-modal h3 { margin: 4px 0 10px; text-align: center; font-size: 17px; font-weight: 900; }
    .pa-lic-modal { max-width: 420px; }
    .pa-lic-modal label { display: block; margin: 10px 0 4px; font-size: 12px; font-weight: 800; color: var(--pa-muted, #64748b); }
    .pa-lic-modal input { width: 100%; padding: 12px; border: 1px solid var(--pa-line-strong, #cbd5e1); border-radius: 12px; background: var(--pa-field, #fff); color: var(--pa-text, #0f172a); font: 700 16px ui-monospace, Consolas, monospace; letter-spacing: 1.5px; text-align: center; }
    .pa-lic-id { padding: 10px; border: 2px dashed var(--pa-line-strong, #cbd5e1); border-radius: 12px; text-align: center; font: 900 24px ui-monospace, Consolas, monospace; letter-spacing: 3px; user-select: all; direction: ltr; }
    .pa-lic-st { margin: 6px 0 10px; font-size: 13px; font-weight: 800; }
    .pa-lic-st.warn { color: var(--pa-danger, #b91c1c); } .pa-lic-st.ok { color: var(--pa-success, #047857); }
    .pa-lic-row, .pa-lic-foot { display: flex; gap: 8px; margin-top: 8px; } .pa-lic-row > *, .pa-lic-foot > * { flex: 1; }
    .pa-lic-modal .bk-primary { width: 100%; margin-top: 12px; }
    .bk-primary { background: var(--brand-800, #1e3a8a); color: #fff; border: 0; border-radius: 12px; padding: 10px 14px; font-weight: 800; cursor: pointer; }
    .bk-secondary { background: var(--pa-field, #f1f5f9); color: var(--pa-text, #0f172a); border: 1px solid var(--pa-line, #e2e8f0); border-radius: 12px; padding: 10px 14px; font-weight: 800; cursor: pointer; }
    .pa-lic-err { min-height: 18px; margin-top: 6px; color: var(--pa-danger, #b91c1c); font-size: 12px; font-weight: 700; }
    .pa-lic-card { padding: 16px; border: 1px solid var(--pa-line, #e2e8f0); border-radius: 16px; background: var(--pa-card, #fff); }
    .pa-lic-card h3 { margin: 0 0 6px; font-size: 15px; font-weight: 900; }
    .pa-lic-idrow { display: flex; align-items: center; gap: 10px; margin: 8px 0; } .pa-lic-idrow b { font: 900 18px ui-monospace, Consolas, monospace; letter-spacing: 2px; }
    .pa-lic-card .bk-primary, .pa-lic-card .bk-secondary { padding: 10px 14px; border-radius: 12px; font-weight: 800; }
    .pa-lic-chip { display: inline-flex; align-items: center; gap: 6px; max-width: 100%; padding: 6px 12px; border: 1px solid var(--pa-line-strong, #cbd5e1); border-radius: 999px; font-family: inherit; font-size: 12px; font-weight: 800; line-height: 1.3; cursor: pointer; white-space: nowrap; transition: filter .15s, box-shadow .15s; background: transparent; }
    .pa-lic-chip:hover { filter: brightness(.97); box-shadow: 0 2px 8px rgba(15, 35, 60, .12); } .pa-lic-chip:focus-visible { outline: 2px solid var(--pa-primary, #1d4ed8); outline-offset: 2px; }
    .pa-lic-chip.lvl-ok { background: var(--pa-success-soft, #ecfdf5); color: var(--pa-success, #047857); border-color: var(--pa-success, #047857); }
    .pa-lic-chip.lvl-warn { background: var(--pa-warning-soft, #fffbeb); color: var(--pa-warning, #b45309); border-color: var(--pa-warning, #b45309); }
    .pa-lic-chip.lvl-bad { background: var(--pa-danger-soft, #fef2f2); color: var(--pa-danger, #b91c1c); border-color: var(--pa-danger, #b91c1c); }
    .pa-lic-chip.lvl-done { padding: 3px 9px; font-size: 11px; background: var(--pa-success-soft, #ecfdf5); color: var(--pa-success, #047857); border-color: transparent; }
    #pa-lic-slot-hdr:empty, #pa-lic-slot-home:empty { display: none; }
    @media print { .pa-lic-chip { display: none !important; } }
    #pa-lic-banner { position: fixed; z-index: 9990; inset-inline: 12px; bottom: calc(10px + env(safe-area-inset-bottom, 0px)); display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 14px; border: 1px solid var(--pa-danger-bd, #fecaca); border-radius: 14px; background: var(--pa-danger-soft, #fef2f2); color: var(--pa-danger, #b91c1c); font-size: 13px; font-weight: 800; box-shadow: 0 4px 14px rgba(0,0,0,.15); }
    #pa-lic-banner button { padding: 7px 14px; border: 0; border-radius: 10px; background: var(--pa-danger-fill, #dc2626); color: #fff; font-weight: 900; }
    @media (min-width: 1024px) { #pa-lic-banner { inset-inline-start: auto; max-width: 420px; bottom: 16px; } }
    @media print { #pa-lic-banner { display: none !important; } }`;
    document.head.appendChild(css);

    /* ابدأ بعد أول تهيئة كاملة للواجهة (نهاية refreshEntireUI) */
    const origRefresh = root.refreshEntireUI;
    if (typeof origRefresh === 'function') {
        root.refreshEntireUI = function () {
            const r = origRefresh.apply(this, arguments);
            if (!GATE._started) { GATE._started = true; try { start(); } catch (e) {} }
            return r;
        };
    }
    document.addEventListener('visibilitychange', () => { if (!document.hidden) touch(); });
    root.paOpenLicense = openActivation;
})(typeof window !== 'undefined' ? window : globalThis);

/* license-core.js — منطق الترخيص (بدون سيرفر): فترة تجريبية + تفعيل أوفلاين مربوط ببصمة الجهاز.
   دوال نقية قابلة للاختبار؛ لا تمسّ قاعدة البيانات ولا accounting-core.js.
   • رقم الجهاز: 8 خانات = أول 40 بت من SHA-256 لبذرة الجهاز (ANDROID_ID / MachineGuid).
   • كود التفعيل: HMAC-SHA256(السرّ، "PA1|" + رقم الجهاز) ← أول 100 بت بصيغة XXXXX-XXXXX-XXXXX-XXXXX.
   • حالة التجربة: JSON موقّع بـ HMAC (يكشف أي تعديل يدوي) ومحفوظ في أكثر من مكان.
   تنبيه أمني: HMAC متماثل؛ السرّ موجود داخل التطبيق نفسه (license-secret.js) فهو يمنع التخمين والتعديل العارض
   لكنه لا يصمد أمام من يفكّك التطبيق ويستخرج السرّ. */
(function (root) {
    'use strict';

    const CONFIG = {
        TRIAL_DAYS: 14,
        TRIAL_DOCS: 50,
        /* نسخة Google Play: لا يوجد تفعيل يدوي. false = البرنامج كامل حتى يُربط Google Play Billing (انظر license-ui.js) */
        ENFORCE_IN_PLAY: false
    };
    const DAY = 86400000;
    const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; /* بلا I و O و 0 و 1 لتفادي الالتباس */

    function subtle() {
        const c = root.crypto || (typeof globalThis !== 'undefined' ? globalThis.crypto : null);
        if (!c || !c.subtle) throw new Error('crypto-unavailable');
        return c.subtle;
    }
    const enc = s => new TextEncoder().encode(String(s));

    async function sha256(text) {
        return new Uint8Array(await subtle().digest('SHA-256', enc(text)));
    }
    async function hmac(secretBytes, text) {
        const keyBytes = typeof secretBytes === 'string' ? hexToBytes(secretBytes) : secretBytes;
        const key = await subtle().importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
        return new Uint8Array(await subtle().sign('HMAC', key, enc(text)));
    }
    function base32(bytes, chars) {
        let bits = 0, value = 0, out = '';
        for (const b of bytes) {
            value = (value << 8) | b; bits += 8;
            while (bits >= 5) { out += ALPHABET[(value >>> (bits - 5)) & 31]; bits -= 5; }
        }
        if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
        return out.slice(0, chars);
    }
    const group = (s, n) => s.match(new RegExp('.{1,' + n + '}', 'g')).join('-');
    function hexToBytes(hex) {
        const h = String(hex || '').replace(/[^0-9a-f]/gi, '');
        if (h.length < 32 || h.length % 2) throw new Error('bad-secret');
        return Uint8Array.from(h.match(/../g).map(x => parseInt(x, 16)));
    }
    function safeEqual(a, b) {
        a = String(a); b = String(b);
        let d = a.length ^ b.length;
        for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
        return d === 0;
    }

    /* ---------- رقم الجهاز ---------- */
    const normalizeId = v => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const isValidDeviceId = v => new RegExp('^[' + ALPHABET + ']{8}$').test(normalizeId(v));
    async function deviceIdFromSeed(seed) {
        return base32(await sha256('PA-DEVICE|' + String(seed || '')), 8);
    }
    const formatDeviceId = id => { const n = normalizeId(id); return n.length === 8 ? n.slice(0, 4) + '-' + n.slice(4) : n; };

    /* ---------- كود التفعيل ---------- */
    const normalizeCode = v => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    async function makeCode(secret, deviceId) {
        const secretBytes = typeof secret === 'string' ? hexToBytes(secret) : secret;
        const mac = await hmac(secretBytes, 'PA1|' + normalizeId(deviceId));
        return group(base32(mac.slice(0, 13), 20), 5);
    }
    async function verifyCode(secret, deviceId, code) {
        try {
            if (!isValidDeviceId(deviceId)) return false;
            const want = normalizeCode(await makeCode(secret, deviceId));
            return safeEqual(want, normalizeCode(code));
        } catch (e) { return false; }
    }

    /* ---------- حالة التجربة (موقّعة) ---------- */
    const stateText = s => ['ST1', s.did, s.trialStart, s.lastSeen, s.maxDocs, s.docsBase, s.code || ''].join('|');
    async function signState(secret, state) {
        const mac = await hmac(secret, stateText(state));
        return base32(mac.slice(0, 12), 16);
    }
    async function sealState(secret, state) {
        const s = { v: 1, did: state.did, trialStart: state.trialStart, lastSeen: state.lastSeen, maxDocs: state.maxDocs, docsBase: state.docsBase, code: state.code || '' };
        s.mac = await signState(secret, s);
        return JSON.stringify(s);
    }
    async function parseState(secret, deviceId, text) {
        if (!text) return { kind: 'none' };
        let s;
        try { s = JSON.parse(text); } catch (e) { return { kind: 'invalid' }; }
        if (!s || s.v !== 1 || s.did !== deviceId) return { kind: 'invalid' };
        for (const k of ['trialStart', 'lastSeen', 'maxDocs', 'docsBase']) if (!Number.isFinite(s[k]) || s[k] < 0) return { kind: 'invalid' };
        if (!safeEqual(await signState(secret, s), s.mac)) return { kind: 'invalid' };
        return { kind: 'ok', state: s };
    }

    /* دمج النسخ المحفوظة في أماكن مختلفة: الأشدّ تقييداً يفوز */
    async function loadMerged(secret, deviceId, texts, now, currentDocs) {
        const parsed = await Promise.all((texts || []).map(t => parseState(secret, deviceId, t)));
        const valid = parsed.filter(p => p.kind === 'ok').map(p => p.state);
        const tampered = parsed.some(p => p.kind === 'invalid');
        let state;
        if (valid.length) {
            const first = valid.reduce((a, b) => (b.trialStart < a.trialStart ? b : a));
            state = {
                did: deviceId, trialStart: first.trialStart, docsBase: first.docsBase,
                lastSeen: Math.max(...valid.map(s => s.lastSeen)), maxDocs: Math.max(...valid.map(s => s.maxDocs)), code: ''
            };
            for (const s of valid) { if (s.code && await verifyCode(secret, deviceId, s.code)) { state.code = s.code; break; } }
        } else if (tampered) {
            /* وُجد سجلّ معبوث به ولا نسخة سليمة: تجربة منتهية (يُفتح بكود تفعيل صحيح فقط) */
            state = { did: deviceId, trialStart: 1, docsBase: 0, lastSeen: now, maxDocs: CONFIG.TRIAL_DOCS, code: '', tampered: true };
        } else {
            /* تثبيت جديد: تبدأ التجربة، والمستندات الموجودة مسبقاً لا تُحتسب (ترقية من نسخة قديمة) */
            state = { did: deviceId, trialStart: now, docsBase: currentDocs || 0, lastSeen: now, maxDocs: currentDocs || 0, code: '', fresh: true };
        }
        return state;
    }

    /* الوقت لا يرجع للخلف: إرجاع ساعة الجهاز لا يمدّد التجربة */
    function advance(state, now, currentDocs) {
        const next = Object.assign({}, state);
        next.lastSeen = Math.max(state.lastSeen, now);
        next.maxDocs = Math.max(state.maxDocs, currentDocs || 0);
        return next;
    }

    /* التقييم: هل يُسمح بالكتابة؟ */
    function evaluate(state, opts) {
        const o = Object.assign({ mode: 'direct', activated: false }, opts || {});
        if (o.mode === 'play' && !CONFIG.ENFORCE_IN_PLAY) return { status: 'play', canWrite: true, daysLeft: null, docsLeft: null };
        if (o.activated) return { status: 'activated', canWrite: true, daysLeft: null, docsLeft: null };
        const elapsed = Math.floor((state.lastSeen - state.trialStart) / DAY);
        const daysLeft = Math.max(0, CONFIG.TRIAL_DAYS - elapsed);
        const used = Math.max(0, state.maxDocs - state.docsBase);
        const docsLeft = Math.max(0, CONFIG.TRIAL_DOCS - used);
        const active = daysLeft > 0 && docsLeft > 0 && !state.tampered;
        return { status: active ? 'trial' : 'expired', canWrite: active, daysLeft, docsLeft, used, tampered: !!state.tampered };
    }

    const api = {
        CONFIG, ALPHABET, deviceIdFromSeed, formatDeviceId, normalizeId, isValidDeviceId, makeCode, verifyCode, normalizeCode,
        sealState, parseState, loadMerged, advance, evaluate, hexToBytes, sha256, hmac, base32
    };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.PA_LIC = api;
})(typeof window !== 'undefined' ? window : globalThis);

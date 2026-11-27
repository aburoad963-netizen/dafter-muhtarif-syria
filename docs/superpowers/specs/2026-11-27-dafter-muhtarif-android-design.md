# دفتر محترف سوريا — Android App Design (revised, based on ProAccountant Syria reference project)

## Intent & Why

Turn the existing HTML/Tailwind prototype (debt/account-box ledger,
Arabic RTL, dual-currency USD/local without conversion) into an
installable, Play-Store-ready Android app — built the same way as your
existing shipped app **محاسب محترف سوريا** (`ProAccountant_Syria2`),
reusing its proven cross-cutting systems (license, PIN+biometric lock,
encrypted backup, Google Drive) rather than inventing new ones.

## What Changed From the First Draft

My first draft assumed Google Play Billing and SQLite. After you
connected the ProAccountant project folder and I read its actual code
(`license-core.js`, `license-ui.js`, `biometric.js`, `backup-pro.js`,
`README_RELEASE.md`, `MainActivity.java` structure), the real system is
different, and you've confirmed we replicate it exactly:

- **No Play Billing, no server.** Licensing is a fully offline,
  device-locked activation code: an 8-character device ID (derived from
  `ANDROID_ID` via SHA-256) + an activation code you generate yourself
  with `tools/keygen.html` (HMAC-SHA256 keyed by a secret baked into the
  app). Customer sends you their device ID over WhatsApp
  (963952575089), you send back the code, they type it in.
- **Trial:** 14 days **or** 50 "documents" (whichever comes first) of
  full read/write, then the app goes **read-only** (existing data stays
  visible/printable/shareable) until activated. For دفتر محترف سوريا,
  "document" = a transaction/تدوينة (confirmed: cap stays 50).
- **Google Play build specifically ships fully unlocked** right now
  (`ENFORCE_IN_PLAY: false`) — no trial limit, no activation prompt —
  because real Play Billing isn't wired in, and showing a non-Play
  payment flow inside a Play build would violate policy. You confirmed:
  do the same for دفتر محترف سوريا (full/free on Play, offline
  activation only matters for direct/sideloaded APKs you distribute
  yourself).
- **Storage:** plain `localStorage` (via the WebView), exactly like the
  current prototype — no SQLite, matching ProAccountant.
- **Lock:** PIN (mandatory, 4-digit, stored in app state) + biometric as
  an optional, additive unlock layered on top via a native
  `AndroidNative` JS bridge — ported as-is conceptually from
  `biometric.js`.
- **Backup:** local JSON export/import with optional AES-256-GCM
  encryption (PBKDF2-SHA256, 250k iterations, password never leaves the
  device) + **real** Google Drive backup/restore (list/upload/download
  by date, pre-restore safety snapshot) via native Android code in
  `MainActivity.java` — not the browser-only OAuth stub the prototype
  currently has.
- **No desktop/Electron version for now** (confirmed Android-only for
  this round; the shared-`www` structure means a desktop build stays
  possible later without rework, same pattern as ProAccountant).

## Goals

- Ship an installable `.apk` (direct distribution) and `.aab` (Google
  Play) for دفتر محترف سوريا, keeping 100% of the existing ledger UI/UX
  (totals, categories, person boxes, calculator, print, share).
- Port, not reinvent, these ProAccountant systems, adapted to this
  app's branding and data shape:
  - `license-core.js` / `license-ui.js` (unmodified logic; new,
    independent secret so codes aren't cross-valid between the two
    apps; `docCount()` redefined as transaction count; Arabic strings
    say "دفتر محترف سوريا" instead of "محاسب محترف سوريا").
  - `biometric.js` (adapted to this app's PIN/settings state, since the
    prototype doesn't have ProAccountant's PIN system yet — that gets
    built fresh, matching the same UX: `appPin` in settings, a
    full-screen lock on launch/resume, PIN pad + optional biometric
    button).
  - `backup-pro.js`'s encryption + Drive-picker UI (adapted to this
    app's `appState` shape: persons/categories/transactions instead of
    items/accounts/invoices/vouchers).
  - `MainActivity.java`'s native bridge (biometric prompt, device ID
    seed, license read/write, share/export file, Drive list/upload/
    download, PDF print) — ported with package name and app-specific
    strings changed; business logic (cryptography, biometric, Drive)
    reused as-is.
  - Build tooling: `capacitor.config.json`, `package.json` scripts,
    `.bat` build scripts (version bump, test, APK/AAB build), adapted
    paths/app ID — Android-only subset (no desktop scripts).
- Fresh work (not in the reference project, since this app has no
  invoices/items): the PIN-lock screen and settings UI, since
  ProAccountant's core PIN implementation lives inside its giant
  `app.js` which is specific to its own accounting UI — I'll build an
  equivalent lock screen directly for this app's existing modal/card
  patterns.

## Non-Goals / Anti-Goals

- No Play Billing, no backend server, no subscription — explicitly
  ruled out now in favor of matching the existing offline system.
- No Electron/desktop build this round.
- Not pulling in ProAccountant's invoicing/inventory/reports code —
  only the cross-cutting license/lock/backup systems are shared.

## Constraints

- Must produce a signed release keystore the user controls and keeps
  forever (Play requires the same signing key for all future updates).
- The activation secret (`license-secret.js` + `tools/license-secret.hex.txt`)
  **must be newly generated and distinct** from ProAccountant's, so a
  code generated for one app can never activate the other.
- Google Drive backup requires registering the release keystore's SHA-1
  fingerprint in Google Cloud Console (OAuth Android client) and
  enabling the Drive API, same as documented in ProAccountant's
  `README_RELEASE.md` §8 — this is a one-time manual step you (or I,
  walking you through it) do in Google Cloud Console, not something
  built in code.

## Architecture

```
dafter-muhtarif-syria/
├── www/                          ← shared source (adapted from the prototype + ported modules)
│   ├── index.html, app.js        existing ledger UI/logic (from your prototype)
│   ├── license-core.js           ← ported unchanged from ProAccountant
│   ├── license-secret.js         ← NEW secret, generated via tools/license-init.js
│   ├── license-ui.js             ← ported, strings/branding + docCount() adapted
│   ├── biometric.js              ← ported, settings keys adapted
│   ├── pin-lock.js                ← NEW: PIN setup/lock-screen logic (this app has none yet)
│   ├── backup-pro.js             ← ported, data-shape + summary fields adapted
│   └── (existing prototype CSS/JS, Tailwind/Cairo as-is)
├── android/                      ← Capacitor Android project
│   └── .../MainActivity.java     ← ported bridge: biometric, device ID, license
│                                    read/write, share file, Drive list/upload/
│                                    download, PDF print — package renamed
├── tools/
│   ├── keygen.html               ← ported, re-keyed to this app's secret
│   └── license-init.js           ← ported, generates this app's own secret
├── capacitor.config.json         appId: com.mhtrfsyria.daftar (proposed)
├── package.json                  Android-only scripts subset
├── build-android-apk.bat / build-android-release.bat   ← ported
├── PRIVACY_POLICY.md             adapted from ProAccountant's
└── README_RELEASE.md             adapted: signing, Drive SHA-1 registration, Play listing steps
```

## What's Left to the Builder / Open Items

- Exact `appId` (proposed `com.mhtrfsyria.daftar` — confirm or change)
  and app display name on the store listing.
- App icon/store graphics (can reuse the prototype's current icon/logo
  concept, or you supply new ones).
- Whether the PIN's stored form should be hashed on-device (I'll do
  this by default — ProAccountant seems to store the PIN value directly
  in `db.settings.appPin`; I'll add a lightweight hash for this new app
  unless you'd rather match ProAccountant exactly for consistency).
- Signing keystore: generated during build, you keep the `.jks` + passwords
  safe (same as ProAccountant's instructions).
- Google Cloud / Play Console manual steps (OAuth client, SHA-1,
  Drive API, Play Console listing) — I'll write exact step-by-step
  instructions, but these need your Google account access, not code.

---

If this matches what you want, next step is the detailed implementation
plan (file-by-file, in order, with test checkpoints) via the
writing-plans skill.

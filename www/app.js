// =========================================================
// DAFTAR MUHTARIF SYRIA - PRODUCTION ENGINE (OFFLINE)
// =========================================================

const DB_KEY = 'daftar_muhtarif_syria_pro_v2';
const THEME_KEY = 'daftar_muhtarif_syria_pro_theme';
const APP_AUTHOR = {
  name: 'باسل الخابور',
  phone: '00963952575089',
  phoneIntl: '963952575089',
  email: 'basel.alkabor@gmail.com'
};

const CAT_PALETTE = ['#0F2740', '#1F6F86', '#8A5A2B', '#5B4A8A', '#0F6B45', '#B42318', '#3D5A80', '#6A4C2A'];

const APP_IDENTITY = {
  short: 'المُحترف',
  name: 'دفتر المُحترف',
  full: 'دفتر محترف سوريا',
  en: 'AL-MUHTARIF',
  tagline: 'سجل الديون والحسابات',
  mark: 'brand-mark.svg',
  markData: 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="96" fill="#0F2740"/><rect x="118" y="108" width="276" height="296" rx="18" fill="#FFFDF8"/><rect x="118" y="108" width="28" height="296" rx="10" fill="#D7C49A"/><rect x="172" y="168" width="186" height="10" rx="5" fill="#0F2740" opacity="0.88"/><rect x="172" y="204" width="186" height="10" rx="5" fill="#0F2740" opacity="0.55"/><rect x="172" y="240" width="148" height="10" rx="5" fill="#1F6F86"/><rect x="172" y="276" width="186" height="10" rx="5" fill="#0F2740" opacity="0.35"/><rect x="172" y="328" width="92" height="12" rx="6" fill="#D7C49A"/></svg>')
};
const APP_VERSION = '1.0.2';
let accountStatusFilter = 'ALL';
let batchKashfMode = false;
const batchSelected = new Set();
let pendingUndo = null;
let pendingQuickPayId = '';

const DEFAULT_CATEGORY = 'عام';

const DEFAULT_DB = {
  activeCategory: DEFAULT_CATEGORY,
  currencyFilter: 'محلي',
  sortMode: 'DEFAULT',
  categories: [
    { name: DEFAULT_CATEGORY, enabled: true, color: CAT_PALETTE[0] }
  ],
  currencies: [
    { name: 'محلي', symbol: 'محلي' },
    { name: 'أجنبي', symbol: '$' }
  ],
  profile: {
    logo: '',
    nameAr: '',
    nameEn: '',
    addrAr: '',
    addrEn: '',
    phone: '',
    email: '',
    signature: true,
    signatureImage: '',
    stamp: true,
    stampImage: ''
  },
  general: {
    driveEmail: '',
    fingerprint: false,
    passwordLock: false,
    pinHash: '',
    pinSalt: '',
    pinSearchList: false,
    amountInWords: true,
    accountCeiling: false,
    soundAlert: true,
    showTime: true,
    debitLabel: 'عليه',
    creditLabel: 'له',
    defaultOp: 'ALAYNA',
    lastOp: 'ALAYNA',
    txSort: 'DATE_ASC',
    dailyBackupEnabled: false,
    dailyBackupTime: '00:00',
    lastDailyBackup: '',
    nextKashfNo: 1,
    lastBackupRemind: '',
    kashfPaper: 'a4',
    currenciesEnabled: true,
    showInfoBar: true,
    balanceView: 'SUMMARY',
    driveSyncEnabled: false,
    driveSyncMode: 'DAILY',
    hideBalances: false,
    lastOpportunisticBackup: ''
  },
  messages: {
    sendOnClick: true,
    autoSmsBal: false,
    autoSmsDet: false,
    autoWaBal: false,
    autoWaDet: false,
    intro: 'إشعار من',
    brand: 'دفتر المُحترف',
    debitText: 'عليك مبلغ وقدره',
    creditText: 'لك مبلغ وقدره',
    totalDebit: 'الإجمالي عليك',
    totalCredit: 'الإجمالي لك',
    payNoteDebit: '',
    settleNote: '',
    detailsPrefix: 'مقابل',
    showDate: true
  },
  reminders: [],
  persons: [],
  transactions: []
};

let db = loadDB();
let activeSubKind = null;
let activeLedgerPersonId = null;
let activeLedgerCurrency = 'الكل';
let quickInputCb = null;
let deletePersonConfirmUntil = 0;

function loadDB() {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (!raw) return JSON.parse(JSON.stringify(DEFAULT_DB));
    const parsed = JSON.parse(raw);
    const merged = {
      ...JSON.parse(JSON.stringify(DEFAULT_DB)),
      ...parsed,
      profile: { ...DEFAULT_DB.profile, ...(parsed.profile || {}) },
      general: { ...DEFAULT_DB.general, ...(parsed.general || {}) },
      messages: { ...DEFAULT_DB.messages, ...(parsed.messages || {}) }
    };
    if (!Array.isArray(merged.categories) || !merged.categories.length) {
      merged.categories = JSON.parse(JSON.stringify(DEFAULT_DB.categories));
    }
    if (!Array.isArray(merged.currencies) || !merged.currencies.length) {
      merged.currencies = JSON.parse(JSON.stringify(DEFAULT_DB.currencies));
    }
    if (!Array.isArray(merged.persons)) merged.persons = [];
    if (!Array.isArray(merged.transactions)) merged.transactions = [];
    if (!Array.isArray(merged.reminders)) merged.reminders = [];
    if (!merged.profile.signatureImage) merged.profile.signatureImage = '';
    if (!merged.profile.stampImage) merged.profile.stampImage = '';
    if (!['DATE_ASC', 'DATE_DESC', 'AMOUNT_DESC', 'AMOUNT_ASC'].includes(merged.general.txSort)) {
      merged.general.txSort = 'DATE_ASC';
    }
    ensureDefaultCategory(merged);
    pruneDemoSeedCategories(merged);
    return merged;
  } catch (e) {
    return JSON.parse(JSON.stringify(DEFAULT_DB));
  }
}

function ensureDefaultCategory(store) {
  const target = store || (typeof db !== 'undefined' ? db : null);
  if (!target) return DEFAULT_CATEGORY;
  if (!Array.isArray(target.categories)) target.categories = [];
  if (!target.categories.some(c => c.name === DEFAULT_CATEGORY)) {
    target.categories.unshift({ name: DEFAULT_CATEGORY, enabled: true, color: CAT_PALETTE[0] });
  }
  target.categories.forEach((c, i) => {
    if (!c.color) c.color = CAT_PALETTE[i % CAT_PALETTE.length];
  });
  if (!target.activeCategory || target.activeCategory === 'الكل') target.activeCategory = DEFAULT_CATEGORY;
  return DEFAULT_CATEGORY;
}

const DEMO_SEED_CATEGORIES = ['حسابات العالية', 'عبدالله الرأفت', 'حسابات جاسم', 'حسابات نمر', 'شبكات وتوزيع بطاقات'];

function pruneDemoSeedCategories(store) {
  const target = store || (typeof db !== 'undefined' ? db : null);
  if (!target || !Array.isArray(target.categories)) return;
  const used = new Set((target.persons || []).map(p => p.category).filter(Boolean));
  const next = target.categories.filter(c => {
    if (!c || !c.name) return false;
    if (c.name === DEFAULT_CATEGORY) return true;
    if (!DEMO_SEED_CATEGORIES.includes(c.name)) return true;
    return used.has(c.name);
  });
  if (!next.length) next.push({ name: DEFAULT_CATEGORY, enabled: true, color: CAT_PALETTE[0] });
  target.categories = next;
  if (!target.categories.some(c => c.name === target.activeCategory)) {
    target.activeCategory = DEFAULT_CATEGORY;
  }
}

function fillTxCategorySelect(selected) {
  ensureDefaultCategory();
  const sel = document.getElementById('tx-category');
  if (!sel) return;
  const names = db.categories.filter(c => c.enabled !== false || c.name === selected).map(c => c.name);
  if (selected && !names.includes(selected)) names.unshift(selected);
  if (!names.includes(DEFAULT_CATEGORY)) names.unshift(DEFAULT_CATEGORY);
  sel.innerHTML = names.map(n => `<option value="${escHtml(n)}">${escHtml(n)}</option>`).join('');
  let want = selected || '';
  if (!want) {
    want = (db.activeCategory && db.activeCategory !== 'الكل') ? db.activeCategory : DEFAULT_CATEGORY;
  }
  sel.value = names.includes(want) ? want : DEFAULT_CATEGORY;
}

function saveDB() {
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(db));
  } catch (e) {}
}

function escHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function escAttr(s) {
  return String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function safeMediaSrc(s) {
  const v = String(s == null ? '' : s).trim();
  if (!v) return '';
  if (/^data:image\//i.test(v)) return v.replace(/"/g, '');
  return escHtml(v);
}

function parseCleanNumber(val) {
  if (typeof val === 'number') return Number.isFinite(val) ? val : NaN;
  const normalized = String(val == null ? '' : val)
    .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[,\s٬]/g, '')
    .replace(/٫/g, '.')
    .trim();
  if (!normalized || !/^-?\d+(\.\d+)?$/.test(normalized)) return NaN;
  const n = parseFloat(normalized);
  return Number.isFinite(n) ? n : NaN;
}

function currencySymbol(currName) {
  const found = (db.currencies || []).find(c => c.name === currName);
  return found ? (found.symbol || found.name) : (currName === 'أجنبي' ? '$' : (currName || 'محلي'));
}

function fmtNum(n) {
  return Number(n || 0).toLocaleString('ar-SY-u-nu-latn', { maximumFractionDigits: 2 });
}

function normalizeArabic(value) {
  return String(value == null ? '' : value)
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .trim();
}

function formatLedgerListDate(iso, withTime = false, time = '') {
  if (!iso) return '—';
  const t = time && String(time).length >= 5 ? String(time).slice(0, 5) : '';
  if (withTime && t) return `${iso} ${t}`;
  return iso;
}

function ledgerHighlightDetails(text, query) {
  const raw = String(text || '');
  const safe = escHtml(raw);
  if (!query) return safe;
  try {
    const re = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    return safe.replace(re, (m) => `<span class="ledger-highlight">${m}</span>`);
  } catch {
    return safe;
  }
}

function formatArabicDate(iso, withTime = false, time = '') {
  if (!iso) return '—';
  const parts = String(iso).split('-').map(Number);
  if (parts.length !== 3 || parts.some(n => !Number.isFinite(n))) return iso;
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  if (Number.isNaN(date.getTime())) return iso;
  const formatted = new Intl.DateTimeFormat('ar-SY-u-nu-latn', {
    day: 'numeric', month: 'long', year: 'numeric'
  }).format(date);
  if (!withTime || !time) return formatted;
  const timeParts = String(time).split(':').map(Number);
  if (timeParts.length < 2 || timeParts.some(n => !Number.isFinite(n))) return formatted;
  date.setHours(timeParts[0], timeParts[1], 0, 0);
  return `${formatted} — ${new Intl.DateTimeFormat('ar-SY-u-nu-latn', {
    hour: 'numeric', minute: '2-digit'
  }).format(date)}`;
}

function formatArabicMonth(monthKey) {
  if (!/^\d{4}-\d{2}$/.test(monthKey || '')) return monthKey || 'غير محدد';
  const [year, month] = monthKey.split('-').map(Number);
  return new Intl.DateTimeFormat('ar-SY-u-nu-latn', { month: 'long', year: 'numeric' })
    .format(new Date(year, month - 1, 1));
}

function todayISO() {
  return new Date().toISOString().split('T')[0];
}

function nowTime() {
  const d = new Date();
  return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}

function formatPhoneForWhatsApp(phone) {
  if (!phone) return '';
  let digits = String(phone).replace(/[^0-9]/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith('09') && digits.length === 10) {
    digits = '963' + digits.slice(1);
  } else if (digits.startsWith('9') && digits.length === 9) {
    digits = '963' + digits;
  }
  return digits;
}

function openExternal(url) {
  if (!url) return;
  try {
    if (window.AndroidNative && typeof AndroidNative.openExternalUrl === 'function') {
      AndroidNative.openExternalUrl(url);
      return;
    }
  } catch (e) {}
  try {
    window.open(url, '_blank', 'noopener,noreferrer');
  } catch (e) {}
}

function playAlertTone(isWarning = false) {
  if (!db.general || !db.general.soundAlert) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isWarning ? 'triangle' : 'sine';
    osc.frequency.value = isWarning ? 520 : 880;
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (isWarning ? 0.25 : 0.12));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (isWarning ? 0.26 : 0.13));
    setTimeout(() => { try { ctx.close(); } catch (e) {} }, 400);
  } catch (e) {}
}

function showToast(msg, isError = false) {
  const el = document.getElementById('toast');
  const textEl = document.getElementById('toast-text');
  if (!el || !textEl) return;
  textEl.textContent = msg;
  el.className = `fixed top-14 left-1/2 -translate-x-1/2 z-[200] px-4 py-2.5 rounded-xl text-white text-xs font-bold shadow-2xl border no-print transition-all duration-300 ${isError ? 'bg-rose-900 border-rose-700' : 'bg-slate-900 border-slate-700'}`;
  el.classList.remove('hidden');
  clearTimeout(window.__dmToast);
  window.__dmToast = setTimeout(() => el.classList.add('hidden'), 2400);
}

// Simple Arabic Tafqeet (Amount in words)
function numberToArabicWords(num) {
  const n = Math.floor(Math.abs(Number(num) || 0));
  if (n === 0) return 'صفر';
  const ones = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة', 'عشرة', 'أحد عشر', 'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر'];
  const tens = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
  const hundreds = ['', 'مائة', 'مائتان', 'ثلاثمائة', 'أربعمائة', 'خمسمائة', 'ستمائة', 'سبعمائة', 'ثمانمائة', 'تسعمائة'];

  function convertBelow1000(val) {
    const parts = [];
    const h = Math.floor(val / 100);
    const rem = val % 100;
    if (h > 0) parts.push(hundreds[h]);
    if (rem > 0) {
      if (rem < 20) parts.push(ones[rem]);
      else {
        const o = rem % 10;
        const t = Math.floor(rem / 10);
        if (o > 0) parts.push(ones[o] + ' و' + tens[t]);
        else parts.push(tens[t]);
      }
    }
    return parts.join(' و');
  }

  const millions = Math.floor(n / 1000000);
  const thousands = Math.floor((n % 1000000) / 1000);
  const rest = n % 1000;
  const res = [];
  if (millions > 0) res.push(millions === 1 ? 'مليون' : millions === 2 ? 'مليونان' : convertBelow1000(millions) + ' مليون');
  if (thousands > 0) res.push(thousands === 1 ? 'ألف' : thousands === 2 ? 'ألفان' : convertBelow1000(thousands) + ' ألف');
  if (rest > 0) res.push(convertBelow1000(rest));
  return res.join(' و') + ' فقط لا غير';
}

function updateLiveTafqeet() {
  const box = document.getElementById('live-tafqeet');
  const amountEl = document.getElementById('tx-amount');
  if (!box || !amountEl) return;

  if (!db.general.amountInWords) {
    box.classList.add('hidden');
    return;
  }
  const val = parseCleanNumber(amountEl.value);
  if (!Number.isFinite(val) || val <= 0) {
    box.classList.add('hidden');
    return;
  }
  box.classList.remove('hidden');
  box.textContent = numberToArabicWords(val);
}

// Theme
function initTheme() {
  try {
    if (localStorage.getItem(THEME_KEY) === 'dark') document.documentElement.classList.add('dark');
  } catch (e) {}
}

function toggleDarkMode() {
  const isDark = document.documentElement.classList.toggle('dark');
  try { localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light'); } catch (e) {}
  showToast(isDark ? 'تم تفعيل الوضع الليلي' : 'تم تفعيل الوضع النهاري');
}

// Balances
function getPersonBalancesMap(personId) {
  const map = {};
  for (const tx of db.transactions) {
    if (tx.personId !== personId) continue;
    const c = tx.currency || 'محلي';
    if (!map[c]) map[c] = 0;
    map[c] += tx.direction === 'LANA' ? Number(tx.amount || 0) : -Number(tx.amount || 0);
  }
  return map;
}

function getPersonNet(personId, currFilter = 'محلي') {
  let net = 0;
  for (const tx of db.transactions) {
    if (tx.personId === personId && (currFilter === 'الكل' || tx.currency === currFilter)) {
      net += tx.direction === 'LANA' ? Number(tx.amount || 0) : -Number(tx.amount || 0);
    }
  }
  return net;
}

function getPersonSideTotals(personId, currFilter = 'محلي') {
  let debit = 0;
  let credit = 0;
  for (const tx of db.transactions) {
    if (tx.personId !== personId) continue;
    if (currFilter !== 'الكل' && tx.currency !== currFilter) continue;
    const amt = Number(tx.amount || 0);
    if (tx.direction === 'LANA') credit += amt;
    else debit += amt;
  }
  return { debit, credit };
}

function getPersonTxCount(personId) {
  return db.transactions.filter(t => t.personId === personId).length;
}

function getPersonCeilingStatus(person, currency = 'محلي') {
  const net = getPersonNet(person.id, currency);
  const debitCeiling = Number(person.debitCeiling ?? person.ceiling ?? 0);
  const creditCeiling = Number(person.creditCeiling ?? person.ceiling ?? 0);
  const limit = net < 0 ? debitCeiling : net > 0 ? creditCeiling : 0;
  return { net, limit, exceeded: limit > 0 && Math.abs(net) > limit, percent: limit > 0 ? Math.abs(net) / limit * 100 : 0 };
}

// Category Switching
let lastScrolledCategory = null;

function renderCategoryStrip() {
  const strip = document.getElementById('category-strip');
  if (!strip) return;
  const cats = ['الكل', ...db.categories.filter(c => c.enabled).map(c => c.name)];
  strip.innerHTML = cats.map(c => {
    const active = db.activeCategory === c;
    const color = c === 'الكل' ? '#d7c49a' : categoryColor(c);
    const label = c === 'الكل' ? 'كل الحسابات' : c;
    return `<button type="button" id="cat-btn-${escAttr(c)}" onclick="selectCategory('${escAttr(c)}')" class="m3-chip m3-chip-soft ${active ? 'is-on' : ''}" style="--chip-color:${color}">${escHtml(label)}</button>`;
  }).join('');

  if (lastScrolledCategory !== db.activeCategory) {
    lastScrolledCategory = db.activeCategory;
    const activeBtn = document.getElementById(`cat-btn-${db.activeCategory}`);
    if (activeBtn) {
      try { activeBtn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' }); } catch (e) {}
    }
  }
}

function selectCategory(catName) {
  db.activeCategory = catName;
  saveDB();
  renderAccountsList();
}

function openCategoryPickerModal() {
  const list = document.getElementById('cat-picker-list');
  if (!list) return;

  const cats = ['الكل', ...db.categories.map(c => c.name)];
  list.innerHTML = cats.map(c => {
    const cnt = c === 'الكل' ? db.persons.length : db.persons.filter(p => p.category === c).length;
    const active = db.activeCategory === c;
    return `
      <button type="button" onclick="selectCategory('${escAttr(c)}'); closeCategoryPickerModal()" class="w-full px-3.5 py-2.5 flex items-center justify-between cursor-pointer ${active ? 'bg-[#B5D5E1] dark:bg-[#1D4ED8]/30 text-[#0F172A] dark:text-white' : 'dm-row'}">
        <span>${escHtml(c)}</span>
        <span class="dm-counter px-2 py-0.5 text-[11px] tabular-nums">${cnt}</span>
      </button>
    `;
  }).join('');

  const m = document.getElementById('modal-cat-picker');
  if (m) {
    m.classList.remove('hidden');
    m.classList.add('flex');
  }
}

function closeCategoryPickerModal() {
  const m = document.getElementById('modal-cat-picker');
  if (m) {
    m.classList.add('hidden');
    m.classList.remove('flex');
  }
}

function renderCurrencyFilterBar() {
  const bar = document.getElementById('currency-filter-bar');
  if (!bar) return;
  const currLbl = document.getElementById('currency-filter-label');
  if (db.general.currenciesEnabled === false) {
    bar.classList.add('hidden');
    if (currLbl) currLbl.classList.add('hidden');
    return;
  }
  bar.classList.remove('hidden');
  if (currLbl) currLbl.classList.remove('hidden');
  const opts = [...db.currencies.map(c => c.name), 'الكل'];
  if (!opts.includes(db.currencyFilter)) {
    db.currencyFilter = db.currencies[0]?.name || 'محلي';
  }
  bar.innerHTML = opts.map(c => {
    const active = db.currencyFilter === c;
    const label = c === 'محلي' ? 'ل.س SYP' : c === 'أجنبي' ? 'USD' : c;
    return `<button type="button" onclick="setCurrencyFilter('${escAttr(c)}')" class="${active ? 'is-on' : ''}">${escHtml(label)}</button>`;
  }).join('');
}

function setAccountStatusFilter(mode) {
  accountStatusFilter = mode;
  renderAccountsList();
}

function personStatus(personId, viewCurrency) {
  const net = viewCurrency !== 'الكل'
    ? getPersonNet(personId, viewCurrency)
    : Object.values(getPersonBalancesMap(personId)).reduce((s, v) => s + v, 0);
  if (Math.abs(net) < 0.005) return 'SETTLED';
  return net > 0 ? 'CREDIT' : 'DEBIT';
}

function callPerson(personId) {
  const p = db.persons.find(x => x.id === personId);
  if (!p || !p.phone) { showToast('لا يوجد رقم هاتف لهذا الحساب', true); return; }
  window.location.href = `tel:${p.phone}`;
}

function formatAmountField(el) {
  if (!el) return;
  const raw = String(el.value || '').replace(/,/g, '').replace(/[^\d.]/g, '');
  const parts = raw.split('.');
  const intPart = (parts[0] || '').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  el.value = parts.length > 1 ? `${intPart}.${parts[1].slice(0, 2)}` : intPart;
}

function bindAccountSwipes() {
  document.querySelectorAll('.acct-swipe').forEach(root => {
    if (root.dataset.bound) return;
    root.dataset.bound = '1';
    const face = root.querySelector('.acct-face');
    if (!face) return;
    let startX = 0;
    let dx = 0;
    let dragging = false;
    root.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button, a')) return;
      dragging = true;
      startX = e.clientX;
      dx = 0;
      face.style.transition = 'none';
    });
    root.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      dx = Math.max(-110, Math.min(110, e.clientX - startX));
      face.style.transform = `translateX(${dx}px)`;
    });
    const end = () => {
      if (!dragging) return;
      dragging = false;
      face.style.transition = '';
      face.style.transform = '';
      face.classList.remove('swipe-call', 'swipe-add');
      if (dx <= -64) face.classList.add('swipe-call');
      else if (dx >= 64) face.classList.add('swipe-add');
      root.dataset.swiped = Math.abs(dx) > 12 ? '1' : '';
      dx = 0;
    };
    root.addEventListener('pointerup', end);
    root.addEventListener('pointercancel', end);
    face.addEventListener('click', (e) => {
      if (root.dataset.swiped === '1') {
        e.preventDefault();
        e.stopPropagation();
        root.dataset.swiped = '';
        face.classList.remove('swipe-call', 'swipe-add');
      }
    });
  });
}

function setCurrencyFilter(curr) {
  db.currencyFilter = curr;
  saveDB();
  renderCurrencyFilterBar();
  renderAccountsList();
}

function toggleSearchBar() {
  const wrap = document.getElementById('main-search-panel') || document.getElementById('search-bar-wrap');
  if (!wrap) return;
  const opening = wrap.classList.contains('hidden');
  wrap.classList.toggle('hidden');
  if (opening) {
    const input = document.getElementById('main-search-input');
    if (input) setTimeout(() => input.focus(), 100);
  } else if (!db.general.pinSearchList) {
    clearSearchInput();
  }
}

function clearSearchInput() {
  const input = document.getElementById('main-search-input');
  if (input && input.value) {
    input.value = '';
    renderAccountsList();
  }
}

function toggleOverflowMenu() {
  document.getElementById('overflow-backdrop')?.classList.toggle('hidden');
}

function closeOverflowMenu() {
  document.getElementById('overflow-backdrop')?.classList.add('hidden');
}

function syncSortModeLabel() {
  const labels = {
    DEFAULT: 'الافتراضي', NAME: 'الاسم', BALANCE: 'الأعلى رصيداً',
    BALANCE_DESC: 'الأعلى رصيداً', BALANCE_ASC: 'الأقل رصيداً',
    LATEST: 'الأحدث حركة', OLDEST: 'الأقدم حركة'
  };
  const lbl = labels[db.sortMode] || 'الافتراضي';
  const labelEl = document.getElementById('sort-mode-label');
  if (labelEl) labelEl.textContent = lbl;
  return lbl;
}

function syncBalanceViewLabel() {
  const details = db.general.balanceView === 'DETAILS';
  const labelEl = document.getElementById('balance-view-label');
  if (labelEl) labelEl.textContent = details ? 'تفصيلي' : 'ملخص';
  return details ? 'تفصيلي حركة الحسابات' : 'ملخص أرصدة الحسابات';
}

function cycleBalanceView() {
  db.general.balanceView = db.general.balanceView === 'DETAILS' ? 'SUMMARY' : 'DETAILS';
  const lbl = syncBalanceViewLabel();
  saveDB();
  renderAccountsList();
  showToast(`عرض الأرصدة: ${lbl}`);
}

function cycleSortAccounts() {
  const modes = ['DEFAULT', 'NAME', 'BALANCE_DESC', 'BALANCE_ASC', 'LATEST', 'OLDEST'];
  db.sortMode = modes[(modes.indexOf(db.sortMode) + 1 + modes.length) % modes.length];
  const lbl = syncSortModeLabel();
  saveDB();
  renderAccountsList();
  showToast(`ترتيب الحسابات: ${lbl}`);
}

// Render Main Accounts List & Bottom Summary
function renderAccountsList() {
  const titleEl = document.getElementById('header-cat-title');
  if (titleEl) titleEl.textContent = categoryDisplayName(db.activeCategory || 'الكل');
  document.querySelectorAll('[data-status-chip]').forEach(btn => {
    btn.classList.toggle('is-on', btn.dataset.statusChip === accountStatusFilter);
  });
  renderCategoryStrip();
  renderCurrencyFilterBar();

  const currenciesOn = db.general.currenciesEnabled !== false;
  const viewCurrency = currenciesOn ? db.currencyFilter : (db.currencies[0]?.name || 'محلي');
  const detailedBalances = db.general.balanceView === 'DETAILS';
  const infoRow = document.getElementById('main-info-row');
  if (infoRow) infoRow.classList.toggle('hidden', db.general.showInfoBar === false);

  const q = normalizeArabic(document.getElementById('main-search-input')?.value || '');
  const list = db.persons.filter(p => {
    if (db.activeCategory !== 'الكل' && p.category !== db.activeCategory) return false;
    if (!q) return true;
    const nameHit = normalizeArabic(p.name).includes(q);
    const phoneHit = normalizeArabic(p.phone).includes(q);
    const txHit = db.transactions.some(t => t.personId === p.id && normalizeArabic(t.details).includes(q));
    return nameHit || phoneHit || txHit;
  }).filter(p => accountStatusFilter === 'ALL' || personStatus(p.id, viewCurrency) === accountStatusFilter);

  if (db.sortMode === 'NAME') list.sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ar'));
  else if (['BALANCE', 'BALANCE_DESC', 'BALANCE_ASC'].includes(db.sortMode)) {
    const score = (id) => {
      if (viewCurrency !== 'الكل') return Math.abs(getPersonNet(id, viewCurrency));
      const m = getPersonBalancesMap(id);
      return Object.values(m).reduce((s, v) => s + Math.abs(v), 0);
    };
    list.sort((a, b) => db.sortMode === 'BALANCE_ASC' ? score(a.id) - score(b.id) : score(b.id) - score(a.id));
  } else if (db.sortMode === 'LATEST' || db.sortMode === 'OLDEST') {
    const lastMove = (id) => db.transactions.filter(t => t.personId === id).reduce((latest, t) => {
      const key = `${t.date || ''} ${t.time || ''}`;
      return key > latest ? key : latest;
    }, '');
    list.sort((a, b) => db.sortMode === 'LATEST'
      ? lastMove(b.id).localeCompare(lastMove(a.id))
      : lastMove(a.id).localeCompare(lastMove(b.id)));
  }
  list.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0));
  applyBalancesHidden();

  const countBadge = document.getElementById('accounts-count-badge');
  if (countBadge) countBadge.textContent = `(${list.length})`;

  const inCategory = db.persons.filter(p => db.activeCategory === 'الكل' || p.category === db.activeCategory).length;
  const pct = inCategory > 0 ? Math.round((list.length / inCategory) * 100) : 0;
  const pctEl = document.getElementById('filter-percentage');
  if (pctEl) pctEl.textContent = `${pct}%`;
  const pctBar = document.getElementById('filter-progress-bar');
  if (pctBar) pctBar.style.width = `${pct}%`;

  const clearFilterBtn = document.getElementById('clear-filter-btn');
  if (clearFilterBtn) {
    const searchVal = (document.getElementById('main-search-input')?.value || '').trim();
    const filtering = !!searchVal || accountStatusFilter !== 'ALL';
    clearFilterBtn.classList.toggle('hidden', !filtering);
  }

  const container = document.getElementById('accounts-list');
  if (!container) return;

  const debitLbl = db.general.debitLabel || 'عليه';
  const creditLbl = db.general.creditLabel || 'له';

  let totalDebit = 0;
  let totalCredit = 0;
  const totalsByCurrency = {};
  const inCatPeople = db.persons.filter(p => db.activeCategory === 'الكل' || p.category === db.activeCategory);
  inCatPeople.forEach(p => {
    if (viewCurrency !== 'الكل') {
      const net = getPersonNet(p.id, viewCurrency);
      if (net < 0) totalDebit += Math.abs(net);
      if (net > 0) totalCredit += net;
    } else {
      Object.entries(getPersonBalancesMap(p.id)).forEach(([cur, val]) => {
        if (Math.abs(val) < 0.005) return;
        if (!totalsByCurrency[cur]) totalsByCurrency[cur] = { debit: 0, credit: 0 };
        if (val < 0) totalsByCurrency[cur].debit += Math.abs(val);
        if (val > 0) totalsByCurrency[cur].credit += val;
      });
    }
  });

  renderMonthlyStats();
  if (!list.length) {
    container.innerHTML = `<div class="home-list-empty dm-panel p-8 text-center text-sm font-bold text-slate-500 dark:text-slate-400 leading-relaxed">لا توجد حسابات في «${escHtml(db.activeCategory)}».<br><button type="button" class="empty-cta" onclick="openAddTxModal()">إضافة حساب</button></div>`;
  } else {
    container.innerHTML = list.map(p => {
      const cnt = getPersonTxCount(p.id);
      let amountText = '0';
      let isCredit = false;
      let ceilingExceeded = false;

      if (viewCurrency !== 'الكل') {
        const net = getPersonNet(p.id, viewCurrency);
        isCredit = net > 0;
        if (detailedBalances) {
          const sides = getPersonSideTotals(p.id, viewCurrency);
          amountText = `${fmtNum(sides.debit)} / ${fmtNum(sides.credit)}`;
        } else {
          amountText = fmtNum(Math.abs(net));
        }
      } else {
        const balMap = getPersonBalancesMap(p.id);
        const entries = Object.entries(balMap).filter(([, v]) => Math.abs(v) > 0);
        if (!entries.length) {
          amountText = '0';
        } else {
          const primaryNet = entries[0][1];
          isCredit = primaryNet > 0;
          ceilingExceeded = entries.some(([cur]) => getPersonCeilingStatus(p, cur).exceeded);
          amountText = entries.map(([, v]) => fmtNum(Math.abs(v))).join(' · ');
        }
      }

      const statusNow = personStatus(p.id, viewCurrency);
      const rowCls = statusNow === 'CREDIT' ? 'is-credit' : statusNow === 'DEBIT' ? 'is-debit' : 'is-zero';
      const sideLbl = statusNow === 'CREDIT' ? creditLbl : statusNow === 'DEBIT' ? debitLbl : 'متوازن';
      const chevron = statusNow === 'CREDIT' ? 'icons/credit_icon_bg.png' : statusNow === 'DEBIT' ? 'icons/debit_icon_bg.png' : 'icons/credit_icon_bg.png';
      const overdue = personHasOverdue(p.id);
      const catColor = categoryColor(p.category);
      const checked = batchSelected.has(p.id) ? 'checked' : '';
      return `
        <article class="orig-acct ${rowCls}${p.pinned ? ' is-pinned' : ''}" data-id="${escAttr(p.id)}" style="border-inline-start:4px solid ${catColor}">
          ${batchKashfMode ? `<input type="checkbox" ${checked} onclick="event.stopPropagation(); toggleBatchPerson('${escAttr(p.id)}', this.checked)" aria-label="تحديد للكشف" class="check-sky shrink-0" />` : ''}
          <button type="button" class="acct-star ${p.pinned ? 'is-on' : ''}" onclick="event.stopPropagation(); togglePinPerson('${escAttr(p.id)}')" aria-label="تثبيت">★</button>
          <button type="button" class="orig-acct-add" onclick="event.stopPropagation(); openAddTxModal('${escAttr(p.id)}')" aria-label="إضافة حركة">
            <span class="orig-doc" aria-hidden="true">
              <svg fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" d="M7 3h8l5 5v13a1 1 0 01-1 1H7a1 1 0 01-1-1V4a1 1 0 011-1z"/><path stroke-linecap="round" d="M14 3v6h6M12 13v6M9 16h6"/></svg>
            </span>
            <span class="orig-badge">${cnt}</span>
          </button>
          <div class="orig-acct-mid" onclick="openLedgerScreen('${escAttr(p.id)}')">
            <div class="orig-acct-name">${escHtml(p.name)}${overdue ? '<span class="acct-overdue">متأخر</span>' : ''}</div>
            <div class="orig-acct-meta">
              <span class="orig-acct-side ${rowCls}">${escHtml(sideLbl)}</span>
              <span class="orig-acct-amt ${rowCls}" dir="ltr">${escHtml(amountText)}</span>
            </div>
          </div>
          <button type="button" class="acct-pay" onclick="event.stopPropagation(); openQuickPay('${escAttr(p.id)}')" title="دفعة سريعة">↓</button>
          <img class="orig-chevron" src="${chevron}" alt="" />
        </article>
      `;
    }).join('');
    bindAccountLongPress(container);
  }

  const bDebit = document.getElementById('bottom-debit-total');
  const bCredit = document.getElementById('bottom-credit-total');
  const bNet = document.getElementById('bottom-net-total');

  const symOf = (name) => name === 'محلي' ? 'ل.س' : name === 'أجنبي' ? 'USD' : currencySymbol(name);
  const paintTotal = (el, text, multi) => {
    if (!el) return;
    el.textContent = text;
    el.classList.toggle('is-multi', !!multi);
  };
  if (viewCurrency !== 'الكل') {
    const netTotal = totalCredit - totalDebit;
    const curName = viewCurrency === 'محلي' ? 'محلي' : viewCurrency;
    const netSide = netTotal < 0 ? debitLbl : netTotal > 0 ? creditLbl : '';
    paintTotal(bDebit, `${debitLbl}: ${fmtNum(totalDebit)}`, false);
    paintTotal(bCredit, `${creditLbl}: ${fmtNum(totalCredit)}`, false);
    paintTotal(bNet, netSide ? `صافي الرصيد ${netSide} : ${fmtNum(Math.abs(netTotal))} ${curName}` : `صافي الرصيد: 0 ${curName}`, false);
  } else {
    const entries = Object.entries(totalsByCurrency);
    if (!entries.length) {
      paintTotal(bDebit, `${debitLbl}: 0`, false);
      paintTotal(bCredit, `${creditLbl}: 0`, false);
      paintTotal(bNet, 'صافي الرصيد: 0', false);
    } else {
      paintTotal(bDebit, entries.map(([c, v]) => `${debitLbl}: ${fmtNum(v.debit)}`).join(' · '), false);
      paintTotal(bCredit, entries.map(([c, v]) => `${creditLbl}: ${fmtNum(v.credit)}`).join(' · '), false);
      paintTotal(bNet, entries.map(([c, v]) => {
        const n = v.credit - v.debit;
        const s = n < 0 ? debitLbl : n > 0 ? creditLbl : '';
        return s ? `صافي الرصيد ${s} : ${fmtNum(Math.abs(n))} ${c}` : `صافي الرصيد: 0 ${c}`;
      }).join(' · '), false);
    }
  }
}

function renderMonthlyStats() {
  const el = document.getElementById('home-month-stats');
  if (!el) return;
  const ym = todayISO().slice(0, 7);
  const debitLbl = db.general.debitLabel || 'عليه';
  const creditLbl = db.general.creditLabel || 'له';
  let debit = 0;
  let credit = 0;
  let count = 0;
  (db.transactions || []).forEach(t => {
    if (!(t.date || '').startsWith(ym)) return;
    count += 1;
    const amt = Number(t.amount || 0);
    if (t.direction === 'LANA') credit += amt; else debit += amt;
  });
  el.innerHTML = `<span>هذا الشهر: ${count} حركة</span><span class="is-credit">${escHtml(creditLbl)} ${fmtNum(credit)}</span><span class="is-debit">${escHtml(debitLbl)} ${fmtNum(debit)}</span>`;
}

// Main navigation drawer
function updateDrawerBadges() {
  const nameEl = document.getElementById('drawer-profile-name');
  if (nameEl) nameEl.textContent = db.profile.nameAr || 'مدونة الحسابات';
  const countEl = document.getElementById('drawer-reminders-count');
  if (countEl) {
    const due = (db.reminders || []).filter(r => !r.done && `${r.date || ''} ${r.time || ''}` <= `${todayISO()} ${nowTime()}`).length;
    countEl.textContent = due;
    countEl.classList.toggle('hidden', due === 0);
  }
}

function openDriveScreen() {
  openSubScreen('BACKUP');
}

function shareAppText() {
  const text = [
    `جرّب تطبيق «${APP_IDENTITY.name}» — ${APP_IDENTITY.tagline}.`,
    `برمجة وتطوير: ${APP_AUTHOR.name}`,
    `واتساب: ${APP_AUTHOR.phone}`,
    `بريد: ${APP_AUTHOR.email}`
  ].join('\n');
  if (navigator.share) {
    navigator.share({ title: APP_IDENTITY.name, text }).catch(() => {});
    return;
  }
  openExternal(`https://wa.me/?text=${encodeURIComponent(text)}`);
}

function categoryColor(name) {
  const cat = db.categories.find(c => c.name === name);
  if (cat && cat.color) return cat.color;
  let h = 0;
  String(name || '').split('').forEach(ch => { h = (h * 31 + ch.charCodeAt(0)) % 997; });
  return CAT_PALETTE[h % CAT_PALETTE.length];
}

function cycleCategoryColor(idx) {
  const cat = db.categories[idx];
  if (!cat) return;
  const cur = CAT_PALETTE.indexOf(cat.color);
  cat.color = CAT_PALETTE[(cur + 1) % CAT_PALETTE.length];
  saveDB();
  openSubScreen('CATEGORIES');
  renderCategoryStrip();
}

function personHasOverdue(personId) {
  const today = todayISO();
  return db.transactions.some(t => t.personId === personId && t.dueDate && t.dueDate <= today);
}

function normalizePhoneDigits(phone) {
  return String(phone || '').replace(/\D/g, '').replace(/^00/, '').replace(/^0/, '');
}

function applyBalancesHidden() {
  const on = !!db.general.hideBalances;
  document.body.classList.toggle('balances-hidden', on);
  const btn = document.getElementById('btn-hide-balances');
  if (btn) btn.setAttribute('aria-pressed', on ? 'true' : 'false');
}

function toggleHideBalances() {
  db.general.hideBalances = !db.general.hideBalances;
  saveDB();
  applyBalancesHidden();
  showToast(db.general.hideBalances ? 'تم إخفاء الأرصدة' : 'تم إظهار الأرصدة');
}

function togglePinPerson(id) {
  const p = db.persons.find(x => x.id === id);
  if (!p) return;
  p.pinned = !p.pinned;
  saveDB();
  renderAccountsList();
}

function showUndoBar(msg) {
  const bar = document.getElementById('undo-bar');
  const text = document.getElementById('undo-bar-msg');
  if (text) text.textContent = msg || 'تم حفظ الحركة';
  if (bar) bar.classList.remove('hidden');
  clearTimeout(window.__dmUndo);
  window.__dmUndo = setTimeout(() => {
    pendingUndo = null;
    bar?.classList.add('hidden');
  }, 8000);
}

function undoLastSave() {
  if (!pendingUndo) return;
  const u = pendingUndo;
  pendingUndo = null;
  document.getElementById('undo-bar')?.classList.add('hidden');
  if (u.prevTx) {
    const idx = db.transactions.findIndex(t => t.id === u.prevTx.id);
    if (idx !== -1) db.transactions[idx] = u.prevTx;
  } else if (u.txId) {
    db.transactions = db.transactions.filter(t => t.id !== u.txId);
  }
  if (u.createdPersonId) {
    db.persons = db.persons.filter(p => p.id !== u.createdPersonId);
  }
  saveDB();
  renderAccountsList();
  if (activeLedgerPersonId) renderLedgerScreen(activeLedgerPersonId);
  showToast('تم التراجع عن آخر حفظ');
}

let quickPayId = '';
function openQuickPay(personId) {
  const p = db.persons.find(x => x.id === personId);
  if (!p) return;
  quickPayId = personId;
  pendingQuickPayId = personId;
  const title = document.getElementById('quick-pay-title');
  const hint = document.getElementById('quick-pay-hint');
  const amt = document.getElementById('quick-pay-amount');
  if (title) title.textContent = `دفعة — ${p.name}`;
  const net = getPersonNet(p.id, db.currencyFilter !== 'الكل' ? db.currencyFilter : (db.currencies[0]?.name || 'محلي'));
  if (hint) hint.textContent = net < 0 ? 'تُسجَّل كتحصيل (له) لأنها عليه' : 'تُسجَّل كدفعة حسب الرصيد';
  if (amt) amt.value = '';
  const m = document.getElementById('modal-quick-pay');
  if (m) { m.classList.remove('hidden'); m.classList.add('flex'); }
  setTimeout(() => amt?.focus(), 50);
}

function closeQuickPay() {
  const m = document.getElementById('modal-quick-pay');
  if (m) { m.classList.add('hidden'); m.classList.remove('flex'); }
  quickPayId = '';
}

function confirmQuickPay() {
  const p = db.persons.find(x => x.id === quickPayId);
  if (!p) { closeQuickPay(); return; }
  const amount = parseCleanNumber(document.getElementById('quick-pay-amount')?.value);
  if (!Number.isFinite(amount) || amount <= 0) { showToast('أدخل مبلغاً صحيحاً', true); return; }
  const currency = db.currencyFilter !== 'الكل' ? db.currencyFilter : (db.currencies[0]?.name || 'محلي');
  const net = getPersonNet(p.id, currency);
  const direction = net < 0 ? 'LANA' : 'LANA';
  const tx = {
    id: 't-' + Date.now(),
    personId: p.id,
    direction,
    currency,
    amount,
    date: todayISO(),
    time: nowTime(),
    details: `دفعة بتاريخ ${formatArabicDate(todayISO())}`
  };
  db.transactions.push(tx);
  db.general.lastOp = direction;
  pendingUndo = { txId: tx.id };
  saveDB();
  closeQuickPay();
  renderAccountsList();
  if (activeLedgerPersonId === p.id) renderLedgerScreen(p.id);
  showUndoBar('تم تسجيل الدفعة');
}

function toggleBatchKashfMode(on) {
  batchKashfMode = !!on;
  if (!batchKashfMode) batchSelected.clear();
  const bar = document.getElementById('batch-kashf-bar');
  if (bar) bar.classList.toggle('hidden', !batchKashfMode);
  syncBatchCount();
  renderAccountsList();
}

function toggleBatchPerson(id, checked) {
  if (checked) batchSelected.add(id); else batchSelected.delete(id);
  syncBatchCount();
}

function syncBatchCount() {
  const el = document.getElementById('batch-kashf-count');
  if (el) el.textContent = `${batchSelected.size} محدد`;
}

function runBatchKashf() {
  const ids = [...batchSelected];
  if (ids.length < 2) { showToast('حدد حسابين على الأقل', true); return; }
  const keep = activeLedgerPersonId;
  const paper = db.general.kashfPaper || 'a4';
  const chunks = [];
  ids.forEach(id => {
    activeLedgerPersonId = id;
    const n = consumeKashfNumber();
    const doc = buildPersonLedgerDocument(paper, n);
    if (!doc) return;
    const start = doc.html.indexOf('<div class="print-wrapper">');
    const end = doc.html.lastIndexOf('</div>');
    chunks.push(start >= 0 && end > start ? doc.html.slice(start + 26, end) : '');
  });
  activeLedgerPersonId = keep;
  const html = wrapHtmlDocumentForPrint('كشوف مجمّعة', chunks.join('<div style="page-break-before:always;height:12px"></div>'), paper);
  pendingLedgerExport = {
    html,
    fname: `kashf-majmaa-${todayISO()}.pdf`,
    title: 'كشوف مجمّعة',
    plainText: 'كشوف حساب مجمّعة',
    paper,
    kashfNo: '',
    personIds: ids
  };
  toggleBatchKashfMode(false);
  const titleEl = document.getElementById('ledger-preview-title');
  if (titleEl) titleEl.textContent = 'كشوف مجمّعة';
  const frame = document.getElementById('ledger-preview-frame');
  if (frame) {
    const baseHref = String(location.href || '').replace(/[#?].*$/, '');
    frame.srcdoc = html.replace('<head>', `<head><base href="${escAttr(baseHref)}">`);
  }
  const modal = document.getElementById('modal-ledger-preview');
  if (modal) { modal.classList.remove('hidden'); modal.classList.add('flex'); }
}

function openMergeDuplicatesModal() {
  const host = document.getElementById('merge-list');
  const groups = [];
  const byName = {};
  const byPhone = {};
  db.persons.forEach(p => {
    const n = normalizeArabic(p.name || '');
    if (n) { (byName[n] = byName[n] || []).push(p); }
    const ph = normalizePhoneDigits(p.phone);
    if (ph.length >= 8) { (byPhone[ph] = byPhone[ph] || []).push(p); }
  });
  const seen = new Set();
  const addGroup = (arr, why) => {
    if (arr.length < 2) return;
    const key = arr.map(p => p.id).sort().join('|');
    if (seen.has(key)) return;
    seen.add(key);
    groups.push({ why, people: arr });
  };
  Object.values(byName).forEach(a => addGroup(a, 'نفس الاسم'));
  Object.values(byPhone).forEach(a => addGroup(a, 'نفس الرقم'));
  if (host) {
    host.innerHTML = groups.length ? groups.map((g, gi) => `
      <div class="dm-row p-2 space-y-1">
        <p class="text-[11px] text-slate-500">${escHtml(g.why)}</p>
        ${g.people.map(p => `<p class="text-xs font-black">${escHtml(p.name)} <span class="text-slate-400">${escHtml(p.phone || '')}</span></p>`).join('')}
        <button type="button" onclick="mergePersonGroup(${gi})" class="h-9 px-3 dm-btn text-[11px] cursor-pointer">دمج في الحساب الأول</button>
      </div>`).join('') : '<p class="text-xs text-slate-500 text-center py-4">لا توجد حسابات متكررة ظاهرة</p>';
  }
  window.__mergeGroups = groups;
  const el = document.getElementById('modal-merge');
  if (el) { el.classList.remove('hidden'); el.classList.add('flex'); }
}

function closeMergeDuplicatesModal() {
  const el = document.getElementById('modal-merge');
  if (el) { el.classList.add('hidden'); el.classList.remove('flex'); }
}

function mergePersonGroup(gi) {
  const g = (window.__mergeGroups || [])[gi];
  if (!g || g.people.length < 2) return;
  const keep = g.people[0];
  g.people.slice(1).forEach(src => {
    db.transactions.forEach(t => { if (t.personId === src.id) t.personId = keep.id; });
    db.reminders = (db.reminders || []).filter(r => r.personId !== src.id);
    if (!keep.phone && src.phone) keep.phone = src.phone;
    db.persons = db.persons.filter(p => p.id !== src.id);
  });
  saveDB();
  closeMergeDuplicatesModal();
  renderAccountsList();
  showToast(`تم الدمج في «${keep.name}»`);
}

function contactDeveloper(kind) {
  if (kind === 'mail') openExternal(`mailto:${APP_AUTHOR.email}?subject=${encodeURIComponent('دفتر المُحترف')}`);
  else openExternal(`https://wa.me/${APP_AUTHOR.phoneIntl}`);
}

function closeRateModal() {
  const el = document.getElementById('modal-rate');
  if (el) { el.classList.add('hidden'); el.classList.remove('flex'); }
}

function rateOnStore() {
  closeRateModal();
  openExternal(PLAY_STORE_APP_URL);
}

function openDrawer() {
  closeOverflowMenu();
  updateDrawerBadges();
  document.getElementById('nav-backdrop')?.classList.remove('hidden');
  document.getElementById('nav-drawer')?.classList.remove('hidden');
}

function closeDrawer() {
  document.getElementById('nav-backdrop')?.classList.add('hidden');
  document.getElementById('nav-drawer')?.classList.add('hidden');
}

// Add / Edit Transaction Modal
function refreshPersonsDatalist() {
  const dl = document.getElementById('persons-datalist');
  if (!dl) return;
  dl.innerHTML = db.persons.map(p => `<option value="${escHtml(p.name)}"></option>`).join('');
}

// --- Add/Edit Account modal helpers (تطابق نافذة البرنامج الأصلي) ---
let pendingTxImage = { dataUrl: '', rot: 0 };

function hideKeyboard() {
  try {
    const el = document.activeElement;
    if (el && typeof el.blur === 'function') el.blur();
  } catch (e) {}
}

function txCeilingValue(side) {
  const inp = document.getElementById(`tx-ceiling-${side}`);
  return inp ? parseCleanNumber(inp.value) : NaN;
}

function setCeilingField(side, value) {
  const inp = document.getElementById(`tx-ceiling-${side}`);
  const sw = document.getElementById(`tx-ceiling-${side}-sw`);
  const num = Number(value);
  const on = Number.isFinite(num) && num > 0;
  if (inp) {
    inp.value = on ? String(num) : '';
    inp.disabled = !on;
  }
  if (sw) sw.checked = on;
}

function toggleCeilingInput(side, checked) {
  const inp = document.getElementById(`tx-ceiling-${side}`);
  if (!inp) return;
  inp.disabled = !checked;
  if (!checked) inp.value = '';
  else inp.focus();
}

function refreshTxImagePreview() {
  const img = document.getElementById('tx-image-preview');
  const ph = document.getElementById('tx-image-placeholder');
  if (!img || !ph) return;
  if (pendingTxImage.dataUrl) {
    img.src = pendingTxImage.dataUrl;
    img.style.transform = `rotate(${pendingTxImage.rot || 0}deg)`;
    img.classList.remove('hidden');
    ph.classList.add('hidden');
  } else {
    img.removeAttribute('src');
    img.style.transform = '';
    img.classList.add('hidden');
    ph.classList.remove('hidden');
  }
}

function txImageAdd() {
  document.getElementById('tx-image-input')?.click();
}

function txImageRotate() {
  if (!pendingTxImage.dataUrl) { showToast('لا توجد صورة لتدويرها', true); return; }
  pendingTxImage.rot = ((pendingTxImage.rot || 0) + 90) % 360;
  refreshTxImagePreview();
}

function txImageDelete() {
  pendingTxImage = { dataUrl: '', rot: 0 };
  const input = document.getElementById('tx-image-input');
  if (input) input.value = '';
  refreshTxImagePreview();
}

function txImageFilePicked(e) {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const rawUrl = reader.result;
    const image = new Image();
    image.onload = () => {
      const maxSide = 720;
      let width = image.width;
      let height = image.height;
      const scale = Math.min(1, maxSide / Math.max(width, height) || 1);
      width = Math.max(1, Math.round(width * scale));
      height = Math.max(1, Math.round(height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      let dataUrl = rawUrl;
      try {
        canvas.getContext('2d').drawImage(image, 0, 0, width, height);
        dataUrl = canvas.toDataURL('image/jpeg', 0.72);
      } catch (err) {
        dataUrl = rawUrl;
      }
      pendingTxImage = { dataUrl, rot: pendingTxImage.rot || 0 };
      refreshTxImagePreview();
    };
    image.onerror = () => {
      pendingTxImage = { dataUrl: rawUrl, rot: 0 };
      refreshTxImagePreview();
    };
    image.src = rawUrl;
  };
  reader.readAsDataURL(file);
}

async function selectDeviceContact() {
  if (navigator.contacts && typeof navigator.contacts.select === 'function') {
    try {
      const list = await navigator.contacts.select(['name', 'tel'], { multiple: false });
      if (list && list.length) {
        return {
          name: (list[0].name && list[0].name[0]) || '',
          tel: String((list[0].tel && list[0].tel[0]) || '').replace(/[^0-9+]/g, '')
        };
      }
      return null;
    } catch (e) {
      return null;
    }
  }
  showToast('اختيار جهات الاتصال غير متوفر على هذا الجهاز — أدخل البيانات يدوياً');
  return null;
}

async function pickContactForAccount() {
  const contact = await selectDeviceContact();
  if (!contact) return;
  if (contact.name) document.getElementById('tx-name').value = contact.name;
  if (contact.tel) document.getElementById('tx-phone').value = contact.tel;
}

async function pickContactForPhone() {
  const contact = await selectDeviceContact();
  if (!contact) return;
  if (contact.tel) document.getElementById('tx-phone').value = contact.tel;
}

function clearAllFilters() {
  accountStatusFilter = 'ALL';
  db.activeCategory = 'الكل';
  db.currencyFilter = db.currencies[0]?.name || 'محلي';
  const search = document.getElementById('main-search-input');
  if (search) search.value = '';
  saveDB();
  renderAccountsList();
}

function openAddTxModal(personId = '', editTxId = '') {
  const person = personId ? db.persons.find(p => p.id === personId) : null;
  const editTx = editTxId ? db.transactions.find(t => t.id === editTxId) : null;

  refreshPersonsDatalist();

  const titleEl = document.getElementById('add-modal-title');
  if (titleEl) {
    titleEl.textContent = editTx ? 'تعديل حركة' : person ? `تسجيل حركة — ${person.name}` : 'إضافة حساب جديد';
  }
  const txForm = document.getElementById('tx-form');
  if (txForm) txForm.classList.toggle('is-existing', !!person);

  document.getElementById('tx-edit-id').value = editTx ? editTx.id : '';
  const nameInp = document.getElementById('tx-name');
  nameInp.value = person ? person.name : '';
  nameInp.oninput = () => {
    if (personId) return;
    const match = db.persons.find(p => p.name === nameInp.value.trim());
    if (match) {
      const phoneEl = document.getElementById('tx-phone');
      if (phoneEl && !phoneEl.value) phoneEl.value = match.phone || '';
      if (!txCeilingValue('credit') && (match.creditCeiling || match.ceiling)) setCeilingField('credit', match.creditCeiling || match.ceiling);
      if (!txCeilingValue('debit') && (match.debitCeiling || match.ceiling)) setCeilingField('debit', match.debitCeiling || match.ceiling);
      if (!pendingTxImage.dataUrl && match.image) {
        pendingTxImage = { dataUrl: match.image, rot: match.imageRot || 0 };
        refreshTxImagePreview();
      }
      fillTxCategorySelect(match.category || DEFAULT_CATEGORY);
    }
  };

  document.getElementById('tx-amount').value = editTx ? editTx.amount : '';
  document.getElementById('tx-date').value = editTx ? editTx.date : todayISO();
  document.getElementById('tx-details').value = editTx ? editTx.details : '';
  document.getElementById('tx-phone').value = person ? (person.phone || '') : '';
  setCeilingField('credit', person ? (person.creditCeiling || person.ceiling || 0) : 0);
  setCeilingField('debit', person ? (person.debitCeiling || person.ceiling || 0) : 0);
  document.getElementById('tx-ceiling-wrap')?.classList.toggle('hidden', !db.general.accountCeiling);

  pendingTxImage = (editTx && editTx.image)
    ? { dataUrl: editTx.image, rot: editTx.imageRot || 0 }
    : (person && person.image ? { dataUrl: person.image, rot: person.imageRot || 0 } : { dataUrl: '', rot: 0 });
  refreshTxImagePreview();
  const attachEl = document.getElementById('tx-attach-kashf');
  if (attachEl) attachEl.checked = !!(editTx && editTx.image);

  fillTxCategorySelect(person ? person.category : '');
  const dueEl = document.getElementById('tx-due');
  if (dueEl) dueEl.value = editTx && editTx.dueDate ? editTx.dueDate : '';
  const openingEl = document.getElementById('tx-opening');
  const openingWrap = document.getElementById('tx-opening-wrap');
  if (openingEl) openingEl.checked = !!(editTx && /رصيد افتتاحي/.test(editTx.details || ''));
  if (openingWrap) openingWrap.classList.toggle('hidden', !!person && !editTx);

  const currSel = document.getElementById('tx-currency');
  if (currSel) {
    currSel.innerHTML = db.currencies.map(c => `<option value="${escHtml(c.name)}">${escHtml(c.name)}</option>`).join('');
    currSel.value = editTx
      ? editTx.currency
      : (db.currencyFilter !== 'الكل' ? db.currencyFilter : (db.currencies[0]?.name || 'محلي'));
  }

  const dLbl = document.getElementById('tx-dir-debit-lbl');
  const cLbl = document.getElementById('tx-dir-credit-lbl');
  if (dLbl) dLbl.textContent = db.general.debitLabel || 'عليه';
  if (cLbl) cLbl.textContent = db.general.creditLabel || 'له';

  let defaultDir = 'ALAYNA';
  if (editTx) {
    defaultDir = editTx.direction;
  } else if (db.general.defaultOp === 'LANA') {
    defaultDir = 'LANA';
  } else if (db.general.defaultOp === 'LAST') {
    defaultDir = db.general.lastOp === 'LANA' ? 'LANA' : 'ALAYNA';
  }
  const radioTarget = document.getElementById(defaultDir === 'LANA' ? 'tx-dir-credit' : 'tx-dir-debit');
  if (radioTarget) radioTarget.checked = true;
  syncTxDirSwitch();

  closeCalcPad();
  updateLiveTafqeet();

  const m = document.getElementById('modal-add-tx');
  if (m) {
    m.classList.remove('hidden');
    m.classList.add('flex');
  }
}

function syncTxDirSwitch() {
  document.querySelectorAll('.tx-dir-opt').forEach((lab) => {
    const inp = lab.querySelector('input');
    lab.classList.toggle('is-on', !!(inp && inp.checked));
  });
}

function closeAddTxModal() {
  closeCalcPad();
  const m = document.getElementById('modal-add-tx');
  if (m) {
    m.classList.add('hidden');
    m.classList.remove('flex');
  }
}

function openCalcPad() {
  const amt = document.getElementById('tx-amount');
  const disp = document.getElementById('calc-display');
  if (disp) disp.value = amt?.value || '';
  const m = document.getElementById('modal-calc');
  if (m) {
    m.classList.remove('hidden');
    m.classList.add('flex');
  }
  disp?.focus();
}

function closeCalcPad() {
  const m = document.getElementById('modal-calc');
  if (m) {
    m.classList.add('hidden');
    m.classList.remove('flex');
  }
}

function toggleCalcPad() {
  const m = document.getElementById('modal-calc');
  if (m && !m.classList.contains('hidden')) closeCalcPad();
  else openCalcPad();
}

function calcApply() {
  const disp = document.getElementById('calc-display');
  const amt = document.getElementById('tx-amount');
  if (disp && amt) {
    const expr = disp.value;
    const res = evaluateSimpleExpression(expr);
    amt.value = Number.isFinite(res) ? String(res) : expr;
    if (typeof formatAmountField === 'function') formatAmountField(amt);
    updateLiveTafqeet();
  }
  closeCalcPad();
}

function evaluateSimpleExpression(expr) {
  const normalized = String(expr || '')
    .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/[^0-9+\-*/.]/g, '');
  if (!normalized) return NaN;
  const tokens = normalized.match(/(\d+(?:\.\d+)?|\.\d+|[+\-*/])/g);
  if (!tokens || !tokens.length) return NaN;

  // Handle leading unary minus
  const values = [];
  const ops = [];
  let expectValue = true;
  for (let i = 0; i < tokens.length; i++) {
    const tk = tokens[i];
    if (expectValue) {
      if (tk === '-' && i + 1 < tokens.length && !isNaN(parseFloat(tokens[i + 1]))) {
        values.push(-parseFloat(tokens[++i]));
        expectValue = false;
      } else if (!isNaN(parseFloat(tk))) {
        values.push(parseFloat(tk));
        expectValue = false;
      } else {
        return NaN;
      }
    } else {
      if (tk === '+' || tk === '-' || tk === '*' || tk === '/') {
        ops.push(tk);
        expectValue = true;
      } else {
        return NaN;
      }
    }
  }
  if (values.length !== ops.length + 1) return NaN;

  // First pass: * and /
  const passVals = [values[0]];
  const passOps = [];
  for (let i = 0; i < ops.length; i++) {
    const op = ops[i];
    const rhs = values[i + 1];
    if (op === '*' || op === '/') {
      const lhs = passVals.pop();
      if (op === '/' && rhs === 0) return NaN;
      passVals.push(op === '*' ? lhs * rhs : lhs / rhs);
    } else {
      passOps.push(op);
      passVals.push(rhs);
    }
  }
  // Second pass: + and -
  let result = passVals[0];
  for (let i = 0; i < passOps.length; i++) {
    result = passOps[i] === '+' ? result + passVals[i + 1] : result - passVals[i + 1];
  }
  return Number.isFinite(result) ? Math.round(result * 100) / 100 : NaN;
}

function calcKey(k) {
  const inp = document.getElementById('calc-display') || document.getElementById('tx-amount');
  if (!inp) return;
  if (k === 'C') { inp.value = ''; return; }
  if (k === '⌫') { inp.value = String(inp.value || '').slice(0, -1); return; }
  if (k === '=') {
    const res = evaluateSimpleExpression(inp.value);
    if (Number.isFinite(res)) inp.value = String(res);
    return;
  }
  inp.value = (inp.value || '') + k;
}

function buildPersonNotificationText(person, tx, includeDetails) {
  const m = db.messages;
  const balMap = getPersonBalancesMap(person.id);
  const curr = tx ? tx.currency : (db.currencyFilter !== 'الكل' ? db.currencyFilter : (db.currencies[0]?.name || 'محلي'));
  const net = balMap[curr] || 0;
  const sym = currencySymbol(curr);

  const lines = [];
  lines.push(`${m.intro} *${m.brand}* إلى ${person.name}:`);
  if (includeDetails && tx) {
    const opPhrase = tx.direction === 'ALAYNA' ? m.debitText : m.creditText;
    lines.push(`${opPhrase} ${fmtNum(tx.amount)} ${sym}${tx.details ? ` (${m.detailsPrefix ? m.detailsPrefix + ': ' : ''}${tx.details})` : ''}`);
  }
  if (Math.abs(net) === 0 && m.settleNote) {
    lines.push(m.settleNote);
  } else {
    const totalLabel = net < 0 ? (m.totalDebit || db.general.debitLabel || 'عليه') : (m.totalCredit || db.general.creditLabel || 'له');
    lines.push(`${totalLabel}: ${fmtNum(Math.abs(net))} ${sym}`);
    if (net < 0 && m.payNoteDebit) lines.push(m.payNoteDebit);
  }
  if (m.showDate) lines.push(`التاريخ: ${formatArabicDate(todayISO())}`);
  return lines.join('\n');
}

let pendingNotification = null;

function sendPersonNotification(person, tx, includeDetails, channel) {
  if (!person.phone) { showToast('لا يوجد رقم هاتف مسجل لهذا الحساب', true); return; }
  const msg = buildPersonNotificationText(person, tx, includeDetails);
  if (channel === 'SMS') {
    const smsPhone = person.phone.replace(/[^0-9+]/g, '');
    openExternal(`sms:${smsPhone}?body=${encodeURIComponent(msg)}`);
  } else {
    const cleanPhone = formatPhoneForWhatsApp(person.phone);
    openExternal(`https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`);
  }
}

function maybeSendAutomaticNotification(person, tx) {
  if (!person.phone || !tx) return;
  const mode = person.notifyMode || 'DEFAULT';
  if (mode === 'OFF') return;
  let enabled = true;
  let includeDetails = mode === 'DETAILS';
  if (mode === 'DEFAULT') {
    enabled = db.messages.autoWaDet || db.messages.autoWaBal || db.messages.autoSmsDet || db.messages.autoSmsBal;
    includeDetails = db.messages.autoWaDet || db.messages.autoSmsDet;
  }
  if (!enabled) return;
  let channel = person.notifyChannel || 'AUTO';
  if (channel === 'AUTO') {
    channel = (db.messages.autoWaDet || db.messages.autoWaBal) ? 'WHATSAPP' : 'SMS';
  }
  if (channel === 'ASK') {
    pendingNotification = { person, tx, includeDetails };
    const modal = document.getElementById('modal-send-choice');
    modal?.classList.remove('hidden');
    modal?.classList.add('flex');
    return;
  }
  sendPersonNotification(person, tx, includeDetails, channel);
}

function closeSendChoiceModal() {
  pendingNotification = null;
  const modal = document.getElementById('modal-send-choice');
  modal?.classList.add('hidden');
  modal?.classList.remove('flex');
}

function sendPendingNotification(channel) {
  if (!pendingNotification) return;
  sendPersonNotification(pendingNotification.person, pendingNotification.tx, pendingNotification.includeDetails, channel);
  closeSendChoiceModal();
}

function handleSaveTx(e) {
  e.preventDefault();
  if (window.PA_LIC_GATE && !window.PA_LIC_GATE.canMutate()) { window.PA_LIC_GATE.onBlocked(); return; }

  const editId = document.getElementById('tx-edit-id').value;
  const name = document.getElementById('tx-name').value.trim();
  const rawAmtStr = document.getElementById('tx-amount').value;
  let amount = parseCleanNumber(rawAmtStr);
  if (!Number.isFinite(amount)) {
    amount = evaluateSimpleExpression(rawAmtStr);
  }
  const currency = document.getElementById('tx-currency').value || (db.currencies[0]?.name || 'محلي');
  const date = document.getElementById('tx-date').value || todayISO();
  const isOpening = !!document.getElementById('tx-opening')?.checked;
  const dueDate = (document.getElementById('tx-due')?.value || '').trim();
  let details = document.getElementById('tx-details').value.trim() || 'حركة مالية';
  if (isOpening && (!details || details === 'حركة مالية')) details = 'رصيد افتتاحي';
  const phone = document.getElementById('tx-phone').value.trim();
  const creditCeilingParsed = parseCleanNumber(document.getElementById('tx-ceiling-credit').value);
  const debitCeilingParsed = parseCleanNumber(document.getElementById('tx-ceiling-debit').value);
  const creditCeiling = Number.isFinite(creditCeilingParsed) && creditCeilingParsed > 0 ? creditCeilingParsed : 0;
  const debitCeiling = Number.isFinite(debitCeilingParsed) && debitCeilingParsed > 0 ? debitCeilingParsed : 0;
  const direction = document.querySelector('input[name="tx-dir"]:checked')?.value || 'ALAYNA';

  if (!name || !Number.isFinite(amount) || amount <= 0) {
    showToast('يرجى إدخال الاسم والمبلغ بشكل صحيح', true);
    return;
  }

  ensureDefaultCategory();
  const selectedCat = (document.getElementById('tx-category')?.value || '').trim();
  const targetCat = selectedCat || (db.activeCategory === 'الكل' ? DEFAULT_CATEGORY : db.activeCategory) || DEFAULT_CATEGORY;
  const ceilingEnabled = !!db.general.accountCeiling;
  let person = db.persons.find(p => p.name === name);
  const createdPerson = !person;
  if (!person) {
    const ph = normalizePhoneDigits(phone);
    const dup = ph.length >= 8 ? db.persons.find(x => normalizePhoneDigits(x.phone) === ph) : null;
    if (dup) showToast(`تنبيه: الرقم مسجّل مسبقاً لـ ${dup.name}`);
    person = { id: 'p-' + Date.now(), name, category: targetCat, phone };
    if (ceilingEnabled && creditCeiling > 0) person.creditCeiling = creditCeiling;
    if (ceilingEnabled && debitCeiling > 0) person.debitCeiling = debitCeiling;
    if (pendingTxImage.dataUrl) { person.image = pendingTxImage.dataUrl; person.imageRot = pendingTxImage.rot || 0; }
    db.persons.unshift(person);
  } else {
    if (targetCat) person.category = targetCat;
    if (phone) person.phone = phone;
    if (ceilingEnabled) {
      if (creditCeiling > 0) person.creditCeiling = creditCeiling; else delete person.creditCeiling;
      if (debitCeiling > 0) person.debitCeiling = debitCeiling; else delete person.debitCeiling;
      if (creditCeiling === 0 && debitCeiling === 0) delete person.ceiling;
    }
    if (pendingTxImage.dataUrl) { person.image = pendingTxImage.dataUrl; person.imageRot = pendingTxImage.rot || 0; }
    else { delete person.image; delete person.imageRot; }
  }

  let savedTx = null;
  let undoPrevTx = null;
  if (editId) {
    const idx = db.transactions.findIndex(t => t.id === editId);
    if (idx !== -1) {
      undoPrevTx = { ...db.transactions[idx] };
      db.transactions[idx] = { ...db.transactions[idx], personId: person.id, direction, currency, amount, date, time: nowTime(), details };
      savedTx = db.transactions[idx];
    }
    showToast('تم تعديل العملية بنجاح');
  } else {
    savedTx = {
      id: 't-' + Date.now(),
      personId: person.id,
      direction,
      currency,
      amount,
      date,
      time: nowTime(),
      details
    };
    db.transactions.push(savedTx);
    showToast('تم حفظ العملية بنجاح');
  }
  if (savedTx) {
    const attachToKashf = !!document.getElementById('tx-attach-kashf')?.checked;
    if (attachToKashf && pendingTxImage.dataUrl) {
      savedTx.image = pendingTxImage.dataUrl;
      savedTx.imageRot = pendingTxImage.rot || 0;
    } else {
      delete savedTx.image;
      delete savedTx.imageRot;
    }
    if (dueDate) savedTx.dueDate = dueDate; else delete savedTx.dueDate;
  }
  pendingUndo = {
    txId: savedTx ? savedTx.id : '',
    prevTx: undoPrevTx,
    createdPersonId: createdPerson ? person.id : ''
  };
  showUndoBar(editId ? 'تم تعديل الحركة' : 'تم حفظ الحركة');

  db.general.lastOp = direction;
  saveDB();
  if (window.PA_LIC_GATE && typeof window.PA_LIC_GATE.touch === 'function') {
    window.PA_LIC_GATE.touch();
  }

  const ceilingStatus = getPersonCeilingStatus(person, currency);
  const exceeded = ceilingStatus.exceeded;
  playAlertTone(exceeded);
  if (exceeded) {
    setTimeout(() => showToast(`تنبيه: ${person.name} تجاوز سقف الحساب (${fmtNum(ceilingStatus.limit)})`, true), 300);
  }

  closeAddTxModal();
  renderAccountsList();
  if (activeLedgerPersonId === person.id) renderLedgerScreen(person.id);

  if (!editId && person.phone && savedTx) {
    maybeSendAutomaticNotification(person, savedTx);
  }
}

// Exit Backup Modal
function openExitModal() {
  const m = document.getElementById('modal-exit');
  if (m) {
    m.classList.remove('hidden');
    m.classList.add('flex');
  }
}

function closeExitModal() {
  const m = document.getElementById('modal-exit');
  if (m) {
    m.classList.add('hidden');
    m.classList.remove('flex');
  }
}

function confirmExitWithBackup() {
  exportBackupJSON();
  showToast('خذ نسختك الآن. اضغط خروج بعد ذلك إن أردت المغادرة');
}

function confirmExitBackupToDrive() {
  if (typeof window.backupToDriveFromExit === 'function') {
    window.backupToDriveFromExit();
  } else {
    showToast('رفع درايف متاح داخل تطبيق أندرويد', true);
  }
}

function confirmExitOnly() {
  closeExitModal();
  if (window.AndroidNative && typeof AndroidNative.exitApp === 'function') {
    AndroidNative.exitApp();
  } else {
    showToast('تم إغلاق الجلسة بأمان');
  }
}

// Reports Modal
function openReportsModal() {
  const m = document.getElementById('modal-reports');
  if (m) {
    m.classList.remove('hidden');
    m.classList.add('flex');
  }
}

function closeReportsModal() {
  const m = document.getElementById('modal-reports');
  if (m) {
    m.classList.add('hidden');
    m.classList.remove('flex');
  }
}

function toggleReportExtras() {
  document.getElementById('rep-sort-wrap')?.classList.toggle('hidden', !document.getElementById('rep-sort-chk')?.checked);
  document.getElementById('rep-date-wrap')?.classList.toggle('hidden', !document.getElementById('rep-date-chk')?.checked);
}

function buildReportData(repType, fromDate, toDate, sortBy) {
  const catFilter = db.activeCategory;
  const currFilter = db.currencyFilter;
  const debitLbl = db.general.debitLabel || 'عليه';
  const creditLbl = db.general.creditLabel || 'له';

  const persons = db.persons.filter(p => catFilter === 'الكل' || p.category === catFilter);

  const filterTxByDate = (txs) => {
    if (!fromDate && !toDate) return txs;
    return txs.filter(t => {
      if (fromDate && t.date < fromDate) return false;
      if (toDate && t.date > toDate) return false;
      return true;
    });
  };

  if (repType === 'SUMMARY') {
    const rows = [];
    persons.forEach(p => {
      const pTxs = filterTxByDate(db.transactions.filter(t => t.personId === p.id && (currFilter === 'الكل' || t.currency === currFilter)));
      if (currFilter !== 'الكل') {
        let net = 0;
        let lastDate = '';
        pTxs.forEach(t => {
          net += t.direction === 'LANA' ? Number(t.amount || 0) : -Number(t.amount || 0);
          if ((t.date || '') > lastDate) lastDate = t.date || '';
        });
        rows.push({ name: p.name, currency: currFilter, net, cnt: pTxs.length, phone: p.phone || '', lastDate });
      } else {
        const byCur = {};
        pTxs.forEach(t => {
          const c = t.currency || 'محلي';
          if (!byCur[c]) byCur[c] = { net: 0, cnt: 0, lastDate: '' };
          byCur[c].net += t.direction === 'LANA' ? Number(t.amount || 0) : -Number(t.amount || 0);
          byCur[c].cnt++;
          if ((t.date || '') > byCur[c].lastDate) byCur[c].lastDate = t.date || '';
        });
        const entries = Object.entries(byCur);
        if (!entries.length) {
          rows.push({ name: p.name, currency: '—', net: 0, cnt: 0, phone: p.phone || '', lastDate: '' });
        } else {
          entries.forEach(([cur, info]) => {
            rows.push({ name: p.name, currency: cur, net: info.net, cnt: info.cnt, phone: p.phone || '', lastDate: info.lastDate });
          });
        }
      }
    });
    if (sortBy === 'NAME') rows.sort((a, b) => a.name.localeCompare(b.name, 'ar'));
    else if (sortBy === 'BALANCE') rows.sort((a, b) => Math.abs(b.net) - Math.abs(a.net));
    else if (sortBy === 'DATE') rows.sort((a, b) => (b.lastDate || '').localeCompare(a.lastDate || ''));
    return { type: 'SUMMARY', rows, debitLbl, creditLbl, showCurr: currFilter === 'الكل' };
  }

  if (repType === 'DETAILS') {
    const allRows = [];
    persons.forEach(p => {
      const txs = filterTxByDate(db.transactions.filter(t => t.personId === p.id && (currFilter === 'الكل' || t.currency === currFilter)));
      txs.forEach(t => {
        allRows.push({ person: p.name, date: t.date || '', details: t.details || '', direction: t.direction, amount: Number(t.amount || 0), currency: t.currency || 'محلي' });
      });
    });
    if (sortBy === 'NAME') allRows.sort((a, b) => a.person.localeCompare(b.person, 'ar') || a.date.localeCompare(b.date));
    else if (sortBy === 'BALANCE') allRows.sort((a, b) => b.amount - a.amount);
    else if (sortBy === 'DATE') allRows.sort((a, b) => b.date.localeCompare(a.date));
    else allRows.sort((a, b) => a.date.localeCompare(b.date));
    return { type: 'DETAILS', rows: allRows, debitLbl, creditLbl };
  }

  if (repType === 'MONTHLY' || repType === 'CAT_MONTHLY') {
    const monthMap = {};
    persons.forEach(p => {
      const txs = filterTxByDate(db.transactions.filter(t => t.personId === p.id && (currFilter === 'الكل' || t.currency === currFilter)));
      txs.forEach(t => {
        const mon = (t.date || '').substring(0, 7) || 'غير محدد';
        const cur = t.currency || 'محلي';
        const key = currFilter === 'الكل' ? `${mon}|${cur}` : mon;
        if (!monthMap[key]) monthMap[key] = { month: mon, currency: cur, debit: 0, credit: 0, count: 0 };
        const amt = Number(t.amount || 0);
        if (t.direction === 'ALAYNA') monthMap[key].debit += amt;
        else monthMap[key].credit += amt;
        monthMap[key].count++;
      });
    });
    const rows = Object.values(monthMap)
      .sort((a, b) => a.month.localeCompare(b.month) || a.currency.localeCompare(b.currency, 'ar'))
      .map(v => ({ month: v.month, currency: v.currency, debit: v.debit, credit: v.credit, count: v.count, net: v.credit - v.debit }));
    return { type: repType, rows, debitLbl, creditLbl, catName: catFilter, showCurr: currFilter === 'الكل' };
  }

  if (repType === 'CAT_CURR') {
    const result = {};
    db.categories.forEach(c => {
      const catPersons = db.persons.filter(p => p.category === c.name);
      db.currencies.forEach(cur => {
        let debit = 0, credit = 0, count = 0;
        catPersons.forEach(p => {
          const txs = filterTxByDate(db.transactions.filter(t => t.personId === p.id && t.currency === cur.name));
          txs.forEach(t => {
            const amt = Number(t.amount || 0);
            if (t.direction === 'ALAYNA') debit += amt; else credit += amt;
            count++;
          });
        });
        if (count > 0) result[`${c.name} — ${cur.name}`] = { debit, credit, count, net: credit - debit };
      });
    });
    const rows = Object.entries(result).map(([label, v]) => ({ label, ...v }));
    return { type: 'CAT_CURR', rows, debitLbl, creditLbl };
  }

  return { type: 'SUMMARY', rows: [], debitLbl, creditLbl };
}

function wrapHtmlDocumentForPrint(docTitle, contentHtml, paper) {
  const thermal = paper === 'thermal';
  const pageRule = thermal
    ? '@page { size: 80mm auto; margin: 4mm; }'
    : '@page { size: A4 portrait; margin: 10mm 9mm 12mm 9mm; }';
  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escHtml(docTitle)}</title>
  <style>
    @font-face {
      font-family: 'Cairo';
      font-style: normal;
      font-weight: 400;
      src: url('cairo-regular.ttf') format('truetype');
    }
    @font-face {
      font-family: 'Cairo';
      font-style: normal;
      font-weight: 700;
      src: url('cairo-bold.ttf') format('truetype');
    }
    ${pageRule}
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: ${thermal ? '#fff' : '#FFFDF8'} !important;
      color: ${thermal ? '#000' : '#0F2740'};
      font-family: 'Cairo', system-ui, -apple-system, sans-serif;
      font-size: ${thermal ? '11px' : '11px'};
      direction: rtl;
      text-align: right;
      line-height: 1.35;
    }
    ${thermal ? `
    * {
      background: #fff !important;
      color: #000 !important;
      box-shadow: none !important;
      -webkit-print-color-adjust: economy !important;
      print-color-adjust: economy !important;
    }
    html, body { width: 72mm; max-width: 72mm; }
    .print-wrapper { width: 72mm; max-width: 72mm; padding: 0; }
    .brand-logo, .brand-logo-placeholder { height: 28px; width: 28px; border-radius: 0; border: 1px solid #000; filter: grayscale(1) contrast(1.3); }
    .brand-name { font-size: 13px; }
    .brand-en, .brand-sub { font-size: 9px; }
    .header-card { flex-direction: column; align-items: stretch; gap: 6px; border-bottom: 2px solid #000; padding-bottom: 6px; margin-bottom: 8px; }
    .doc-badge { min-width: 0; width: 100%; border: 1px solid #000; border-radius: 0; padding: 6px; }
    .client-bar, .ledger-print-client { border: 1px solid #000; border-radius: 0; padding: 6px; margin-bottom: 8px; }
    table.ledger-print-table th, table.ledger-print-table td, table.pdf-table th, table.pdf-table td {
      font-size: 10px !important;
      padding: 3px 2px !important;
      border: 1px solid #000 !important;
      background: #fff !important;
      color: #000 !important;
    }
    .stamp-circle { border: 1px dashed #000; border-radius: 50%; }
    .footer-note, .summary-box, .net-highlight, .watermark-line { border-color: #000 !important; }
    ` : `
    * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    `}
    .print-wrapper {
      width: 100%;
      max-width: 100%;
      padding: 2px;
    }
    body.is-thermal .print-wrapper { width: 72mm !important; max-width: 72mm !important; padding: 0 !important; }
    .header-card {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 3px solid #0F2740;
      padding-bottom: 12px;
      margin-bottom: 14px;
    }
    .brand-group {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .brand-logo {
      height: 56px;
      width: 56px;
      object-fit: cover;
      border-radius: 12px;
      border: 1.5px solid #D7C49A;
    }
    .brand-logo-placeholder {
      height: 56px;
      width: 56px;
      border-radius: 12px;
      background: #0F2740;
      color: #D7C49A;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 20px;
      font-weight: 900;
    }
    .brand-name {
      font-size: 19px;
      font-weight: 900;
      color: #0F2740;
      margin: 0 0 2px 0;
      line-height: 1.2;
    }
    .brand-en {
      font-size: 11px;
      font-weight: 800;
      color: #1F6F86;
      letter-spacing: 0.5px;
      margin-bottom: 2px;
    }
    .brand-sub {
      font-size: 10.5px;
      color: #475569;
      font-weight: 700;
      margin: 0;
    }
    .doc-badge {
      text-align: left;
      font-size: 11px;
      font-weight: 800;
      min-width: 150px;
      background: #F6F2E9;
      border: 1.5px solid #DDD4C3;
      padding: 8px 12px;
      border-radius: 10px;
    }
    .doc-badge .title {
      font-size: 14px;
      font-weight: 900;
      color: #0F2740;
      margin-bottom: 4px;
      text-align: left;
    }
    .doc-badge .meta-row {
      color: #334155;
      font-size: 10px;
      display: flex;
      justify-content: space-between;
      gap: 8px;
    }
    .client-bar {
      background: #F8FAFC;
      border: 1.5px solid #E2E8F0;
      border-radius: 10px;
      padding: 10px 14px;
      margin-bottom: 12px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-weight: 800;
      font-size: 12px;
    }
    .client-name {
      font-size: 15px;
      font-weight: 900;
      color: #0F2740;
    }
    .client-phone {
      direction: ltr;
      color: #1E293B;
      font-family: inherit;
      font-weight: 800;
    }
    table.pdf-table {
      width: 100%;
      border-collapse: collapse;
      page-break-inside: auto;
      margin-top: 8px;
    }
    table.pdf-table thead {
      display: table-header-group;
    }
    table.pdf-table tr {
      page-break-inside: avoid;
      page-break-after: auto;
    }
    table.pdf-table th {
      background-color: #0F2740 !important;
      color: #FFFFFF !important;
      font-weight: 900;
      font-size: 11px;
      padding: 9px 7px;
      border: 1px solid #0F2740;
      text-align: center;
    }
    table.pdf-table td {
      padding: 7px 7px;
      border: 1px solid #CBD5E1;
      font-size: 10.5px;
      vertical-align: middle;
    }
    table.pdf-table tbody tr:nth-child(even) {
      background-color: #F8FAFC !important;
    }
    .text-center { text-align: center; }
    .text-left { text-align: left; }
    .text-right { text-align: right; }
    .debit-text { color: #B91C1C; font-weight: 800; }
    .credit-text { color: #15803D; font-weight: 800; }
    .num-font { font-variant-numeric: tabular-nums; }
    .summary-box {
      margin-top: 14px;
      background: #F1F5F9;
      border: 1.5px solid #CBD5E1;
      border-radius: 10px;
      padding: 10px 14px;
      display: flex;
      justify-content: space-around;
      align-items: center;
      font-weight: 900;
      font-size: 12px;
      page-break-inside: avoid;
    }
    .net-highlight {
      background: #FFFFFF;
      border: 1.5px solid #0F2740;
      padding: 4px 12px;
      border-radius: 8px;
      font-weight: 900;
    }
    .print-footer-container {
      margin-top: 24px;
      page-break-inside: avoid;
    }
    .footer-note {
      background: #F6F2E9;
      border: 1px solid #D7C49A;
      color: #0F2740;
      padding: 8px 12px;
      border-radius: 8px;
      font-size: 11px;
      font-weight: 700;
      margin-bottom: 16px;
    }
    .print-footer-sigs {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      padding: 10px 20px;
      border-top: 1px dashed #CBD5E1;
    }
    .sig-box, .stamp-box {
      text-align: center;
      min-width: 140px;
      font-size: 11px;
      font-weight: 800;
      color: #475569;
    }
    .sig-title, .stamp-title {
      margin-bottom: 8px;
      color: #0F172A;
      font-weight: 900;
    }
    .sig-line {
      min-height: 24px;
      color: #94A3B8;
    }
    .stamp-circle {
      width: 60px;
      height: 60px;
      border: 2px dashed #0F2740;
      border-radius: 50%;
      margin: 0 auto;
      display: flex;
      align-items: center;
      justify-content: center;
      color: #0F2740;
      font-size: 9px;
      font-weight: 900;
    }
    .watermark-line {
      margin-top: 16px;
      text-align: center;
      font-size: 9.5px;
      color: #6A6258;
      border-top: 1px solid #DDD4C3;
      padding-top: 6px;
    }
  </style>
</head>
<body class="${thermal ? 'is-thermal' : ''}">
  <div class="print-wrapper">
    ${contentHtml}
  </div>
</body>
</html>`;
}

function buildReportHtml(data) {
  const catTitle = db.activeCategory;
  const repTypeLabels = {
    SUMMARY: 'ملخص الحسابات', DETAILS: 'تفاصيل الحركات',
    MONTHLY: 'إجمالي شهري', CAT_CURR: 'تفصيل التصنيفات والعملات',
    CAT_MONTHLY: `تفصيل شهري — ${data.catName || catTitle}`
  };
  const title = repTypeLabels[data.type] || 'تقرير';
  const debitLbl = escHtml(data.debitLbl || 'عليه');
  const creditLbl = escHtml(data.creditLbl || 'له');
  let tableHtml = '';

  if (data.type === 'SUMMARY') {
    const showCurr = !!data.showCurr;
    const totalDebit = data.rows.reduce((s, r) => s + (r.net < 0 ? Math.abs(r.net) : 0), 0);
    const totalCredit = data.rows.reduce((s, r) => s + (r.net > 0 ? r.net : 0), 0);
    const totalNet = totalCredit - totalDebit;
    tableHtml = `<table class="pdf-table">
      <thead>
        <tr>
          <th style="width:36px;">#</th>
          <th>الحساب</th>
          ${showCurr ? '<th style="width:80px;">العملة</th>' : ''}
          <th style="width:80px;">عدد الحركات</th>
          <th style="width:100px;color:#fca5a5;">${debitLbl}</th>
          <th style="width:100px;color:#6ee7b7;">${creditLbl}</th>
        </tr>
      </thead>
      <tbody>` +
      data.rows.map((r, i) => `<tr>
        <td class="text-center" style="color:#64748B;">${i + 1}</td>
        <td style="font-weight:700;">${escHtml(r.name)}</td>
        ${showCurr ? `<td class="text-center" style="font-weight:700;">${escHtml(r.currency)}</td>` : ''}
        <td class="text-center num-font">${r.cnt}</td>
        <td class="text-center num-font debit-text">${r.net < 0 ? fmtNum(Math.abs(r.net)) : '—'}</td>
        <td class="text-center num-font credit-text">${r.net > 0 ? fmtNum(r.net) : '—'}</td>
      </tr>`).join('') +
      `</tbody>
    </table>
    <div class="summary-box">
      <span>إجمالي الحسابات: <b>${data.rows.length}</b></span>
      <span class="debit-text">${debitLbl}: ${fmtNum(totalDebit)}</span>
      <span class="credit-text">${creditLbl}: ${fmtNum(totalCredit)}</span>
      <span class="net-highlight" style="color:${totalNet >= 0 ? '#15803D' : '#B91C1C'};">
        الصافي: ${fmtNum(Math.abs(totalNet))} (${totalNet >= 0 ? creditLbl : debitLbl})
      </span>
    </div>`;
  } else if (data.type === 'DETAILS') {
    tableHtml = `<table class="pdf-table">
      <thead>
        <tr>
          <th style="width:36px;">#</th>
          <th style="width:120px;">الحساب</th>
          <th style="width:100px;">التاريخ</th>
          <th>البيان</th>
          <th style="width:65px;">العملة</th>
          <th style="width:90px;color:#fca5a5;">${debitLbl}</th>
          <th style="width:90px;color:#6ee7b7;">${creditLbl}</th>
        </tr>
      </thead>
      <tbody>` +
      data.rows.map((r, i) => `<tr>
        <td class="text-center" style="color:#64748B;">${i + 1}</td>
        <td style="font-weight:700;">${escHtml(r.person)}</td>
        <td class="text-center num-font">${escHtml(formatArabicDate(r.date))}</td>
        <td>${escHtml(r.details)}</td>
        <td class="text-center">${escHtml(r.currency)}</td>
        <td class="text-center num-font debit-text">${r.direction === 'ALAYNA' ? fmtNum(r.amount) : '—'}</td>
        <td class="text-center num-font credit-text">${r.direction === 'LANA' ? fmtNum(r.amount) : '—'}</td>
      </tr>`).join('') +
      `</tbody>
    </table>`;
  } else if (data.type === 'MONTHLY' || data.type === 'CAT_MONTHLY') {
    const showCurr = !!data.showCurr;
    tableHtml = `<table class="pdf-table">
      <thead>
        <tr>
          <th style="width:36px;">#</th>
          <th>الشهر</th>
          ${showCurr ? '<th style="width:80px;">العملة</th>' : ''}
          <th style="width:80px;">عدد الحركات</th>
          <th style="width:100px;color:#fca5a5;">${debitLbl}</th>
          <th style="width:100px;color:#6ee7b7;">${creditLbl}</th>
          <th style="width:120px;">الصافي</th>
        </tr>
      </thead>
      <tbody>` +
      data.rows.map((r, i) => `<tr>
        <td class="text-center" style="color:#64748B;">${i + 1}</td>
        <td class="num-font" style="font-weight:700;">${escHtml(formatArabicMonth(r.month))}</td>
        ${showCurr ? `<td class="text-center">${escHtml(r.currency)}</td>` : ''}
        <td class="text-center num-font">${r.count}</td>
        <td class="text-center num-font debit-text">${fmtNum(r.debit)}</td>
        <td class="text-center num-font credit-text">${fmtNum(r.credit)}</td>
        <td class="text-center num-font" style="font-weight:800;color:${r.net >= 0 ? '#15803D' : '#B91C1C'};">
          ${fmtNum(Math.abs(r.net))} ${r.net >= 0 ? creditLbl : debitLbl}
        </td>
      </tr>`).join('') +
      `</tbody>
    </table>`;
  } else if (data.type === 'CAT_CURR') {
    tableHtml = `<table class="pdf-table">
      <thead>
        <tr>
          <th style="width:36px;">#</th>
          <th>التصنيف / العملة</th>
          <th style="width:90px;">عدد الحركات</th>
          <th style="width:110px;color:#fca5a5;">${debitLbl}</th>
          <th style="width:110px;color:#6ee7b7;">${creditLbl}</th>
          <th style="width:120px;">الصافي</th>
        </tr>
      </thead>
      <tbody>` +
      data.rows.map((r, i) => `<tr>
        <td class="text-center" style="color:#64748B;">${i + 1}</td>
        <td style="font-weight:700;">${escHtml(r.label)}</td>
        <td class="text-center num-font">${r.count}</td>
        <td class="text-center num-font debit-text">${fmtNum(r.debit)}</td>
        <td class="text-center num-font credit-text">${fmtNum(r.credit)}</td>
        <td class="text-center num-font" style="font-weight:800;color:${(r.credit - r.debit) >= 0 ? '#15803D' : '#B91C1C'};">
          ${fmtNum(Math.abs(r.credit - r.debit))} ${(r.credit - r.debit) >= 0 ? creditLbl : debitLbl}
        </td>
      </tr>`).join('') +
      `</tbody>
    </table>`;
  }

  const innerContent = buildPrintHeader(title) + tableHtml + buildPrintFooter();
  return wrapHtmlDocumentForPrint(title, innerContent);
}

function appendHtmlTransferInChunks(sessId, html) {
  const maxBytes = 80 * 1024;
  let start = 0;
  const text = html || '';
  while (start < text.length) {
    let bytes = 0;
    let end = start;
    while (end < text.length) {
      const c = text.charCodeAt(end);
      let consume = 1;
      let add = 1;
      if (c <= 0x7F) add = 1;
      else if (c <= 0x7FF) add = 2;
      else if (c >= 0xD800 && c <= 0xDBFF) {
        consume = end + 1 < text.length ? 2 : 1;
        add = 4;
      } else add = 3;
      if (bytes + add > maxBytes && end > start) break;
      bytes += add;
      end += consume;
    }
    if (!AndroidNative.appendHtmlTransfer(sessId, text.slice(start, end))) return false;
    start = end;
  }
  return true;
}

function runReport(mode) {
  const repType = document.querySelector('input[name="rep-type"]:checked')?.value || 'SUMMARY';
  const sortBy = document.getElementById('rep-sort-chk')?.checked
    ? (document.getElementById('rep-sort-sel')?.value || 'NAME') : null;
  const fromDate = document.getElementById('rep-date-chk')?.checked
    ? (document.getElementById('rep-from')?.value || '') : '';
  const toDate = document.getElementById('rep-date-chk')?.checked
    ? (document.getElementById('rep-to')?.value || '') : '';

  const reportData = buildReportData(repType, fromDate, toDate, sortBy);
  const debitLbl = db.general.debitLabel || 'عليه';
  const creditLbl = db.general.creditLabel || 'له';

  if (mode === 'EXCEL') {
    const rows = [];
    if (reportData.type === 'SUMMARY') {
      rows.push(['الحساب', 'العملة', 'عدد الحركات', debitLbl, creditLbl]);
      reportData.rows.forEach(r => rows.push([r.name, r.currency, r.cnt, r.net < 0 ? Math.abs(r.net) : 0, r.net > 0 ? r.net : 0]));
    } else if (reportData.type === 'DETAILS') {
      rows.push(['الحساب', 'التاريخ', 'البيان', 'العملة', debitLbl, creditLbl]);
      reportData.rows.forEach(r => rows.push([r.person, formatArabicDate(r.date), r.details, r.currency, r.direction === 'ALAYNA' ? r.amount : 0, r.direction === 'LANA' ? r.amount : 0]));
    } else if (reportData.type === 'MONTHLY' || reportData.type === 'CAT_MONTHLY') {
      rows.push(['الشهر', 'العملة', 'عدد الحركات', debitLbl, creditLbl, 'الصافي']);
      reportData.rows.forEach(r => rows.push([formatArabicMonth(r.month), r.currency, r.count, r.debit, r.credit, r.net]));
    } else if (reportData.type === 'CAT_CURR') {
      rows.push(['التصنيف/العملة', 'عدد الحركات', debitLbl, creditLbl]);
      reportData.rows.forEach(r => rows.push([r.label, r.count, r.debit, r.credit]));
    }
    const xmlEscape = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
    const excelRows = rows.map(row => `<Row>${row.map((value, index) => {
      const type = typeof value === 'number' && Number.isFinite(value) ? 'Number' : 'String';
      return `<Cell ss:Index="${index + 1}"><Data ss:Type="${type}">${xmlEscape(value)}</Data></Cell>`;
    }).join('')}</Row>`).join('');
    const excel = `<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="التقرير"><Table>${excelRows}</Table><WorksheetOptions xmlns="urn:schemas-microsoft-com:office-excel"><DisplayRightToLeft/></WorksheetOptions></Worksheet></Workbook>`;
    const fname = `taqrir-${db.activeCategory}-${todayISO()}.xls`;
    closeReportsModal();
    if (window.AndroidNative && typeof AndroidNative.shareExcelFile === 'function') {
      AndroidNative.shareExcelFile(fname, excel);
      showToast('جاري تجهيز ملف Excel...');
      return;
    }
    const blob = new Blob([excel], { type: 'application/vnd.ms-excel;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = fname;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(a.href);
    showToast('تم تصدير ملف Excel بنجاح');
    return;
  }

  if (mode === 'WHATSAPP') {
    let txt = `*${db.activeCategory}* — ${db.profile.nameAr}\n${formatArabicDate(todayISO())}\n`;
    if (reportData.type === 'SUMMARY') {
      txt += reportData.rows.map(r =>
        `• ${r.name}: ${fmtNum(Math.abs(r.net))} ${r.currency || ''} ${r.net < 0 ? debitLbl : creditLbl}`).join('\n');
    } else if (reportData.type === 'DETAILS') {
      txt += reportData.rows.map(r =>
        `${formatArabicDate(r.date)} | ${r.person} | ${r.details} | ${r.direction === 'ALAYNA' ? debitLbl : creditLbl}: ${fmtNum(r.amount)} ${r.currency}`).join('\n');
    } else if (reportData.type === 'MONTHLY' || reportData.type === 'CAT_MONTHLY') {
      txt += reportData.rows.map(r =>
        `${formatArabicMonth(r.month)} (${r.currency}): ${debitLbl} ${fmtNum(r.debit)} / ${creditLbl} ${fmtNum(r.credit)}`).join('\n');
    } else if (reportData.type === 'CAT_CURR') {
      txt += reportData.rows.map(r =>
        `${r.label}: ${debitLbl} ${fmtNum(r.debit)} / ${creditLbl} ${fmtNum(r.credit)}`).join('\n');
    }
    const htmlContent = buildReportHtml(reportData);
    const fname = `taqrir-${db.activeCategory}-${todayISO()}.pdf`;
    if (!transferHtmlDocument('whatsapp', fname, fname, 'a4', htmlContent, txt)) {
      openExternal(`https://wa.me/?text=${encodeURIComponent(txt)}`);
    }
    closeReportsModal();
    return;
  }

  // PDF عبر Android Native أو طباعة متصفح
  closeReportsModal();
  const htmlContent = buildReportHtml(reportData);
  const repTypeLabels = { SUMMARY: 'ملخص', DETAILS: 'تفاصيل', MONTHLY: 'شهري', CAT_CURR: 'تصنيفات', CAT_MONTHLY: 'شهري-تصنيف' };
  const fname = `taqrir-${repTypeLabels[reportData.type] || ''}-${db.activeCategory}-${todayISO()}.pdf`;
  const plainText = `تقرير ${db.activeCategory}\n` + (reportData.rows || []).map(r => r.name || r.month || r.label || '').join('\n');
  transferHtmlDocument('pdf', fname, fname, 'a4', htmlContent, plainText);
}

function buildPrintHeader(title, extraMeta) {
  const p = db.profile;
  const brandTitle = (p.nameAr || '').trim() || APP_IDENTITY.name;
  const brandSub = [
    (p.addrAr || '').trim(),
    (p.addrEn || '').trim(),
    (p.phone || '').trim() ? `هاتف: ${p.phone.trim()}` : '',
    (p.email || '').trim() ? `${p.email.trim()}` : ''
  ].filter(Boolean).join(' | ');
  const logoSrc = safeMediaSrc(p.logo) || APP_IDENTITY.markData;
  const extra = (extraMeta || []).map(row =>
    `<div class="meta-row"><span>${escHtml(row.label)}:</span> <b>${escHtml(row.value)}</b></div>`
  ).join('');
  return `
    <div class="header-card">
      <div class="brand-group">
        <img src="${logoSrc}" class="brand-logo" alt="${escHtml(brandTitle)}" />
        <div>
          <h2 class="brand-name">${escHtml(brandTitle)}</h2>
          ${p.nameEn ? `<div class="brand-en">${escHtml(p.nameEn)}</div>` : ''}
          ${brandSub ? `<div class="brand-sub">${escHtml(brandSub)}</div>` : ''}
        </div>
      </div>
      <div class="doc-badge">
        <div class="title">${escHtml(title)}</div>
        ${extra}
        <div class="meta-row"><span>التاريخ:</span> <b dir="ltr">${formatArabicDate(todayISO())}</b></div>
        <div class="meta-row"><span>الوقت:</span> <b dir="ltr">${nowTime()}</b></div>
      </div>
    </div>
  `;
}

function buildPrintFooter() {
  const p = db.profile;
  const m = db.messages || {};
  const showSig = !!p.signature;
  const showStamp = !!p.stamp;
  const sigSrc = safeMediaSrc(p.signatureImage);
  const stampSrc = safeMediaSrc(p.stampImage);
  return `
    <div class="print-footer-container">
      ${m.payNoteDebit ? `<div class="footer-note">📌 <b>ملاحظة:</b> ${escHtml(m.payNoteDebit)}</div>` : ''}
      ${(showSig || showStamp) ? `<div class="print-footer-sigs">
        <div class="sig-box">
          <div class="sig-title">توقيع المحاسب / المسؤول</div>
          <div class="sig-line">${showSig ? (sigSrc ? `<img src="${sigSrc}" alt="التوقيع" style="max-width:180px;max-height:70px;object-fit:contain;" />` : '___________________') : ''}</div>
        </div>
        <div class="stamp-box">
          <div class="stamp-title">الختم الرسمي</div>
          <div class="stamp-circle">${showStamp ? (stampSrc ? `<img src="${stampSrc}" alt="الختم الرسمي" style="max-width:100%;max-height:100%;object-fit:contain;" />` : '<span>معتمد</span>') : ''}</div>
        </div>
      </div>` : ''}
      <div class="watermark-line">طُبع بواسطة <b>${escHtml(APP_IDENTITY.name)}</b> — ${escHtml(APP_IDENTITY.full)}</div>
    </div>
  `;
}

// Account Ledger Screen
function openLedgerScreen(personId) {
  activeLedgerPersonId = personId;
  activeLedgerCurrency = db.currencyFilter || 'الكل';
  renderLedgerScreen(personId);
  document.getElementById('screen-ledger')?.classList.remove('hidden');
}

function closeLedgerScreen() {
  activeLedgerPersonId = null;
  document.getElementById('screen-ledger')?.classList.add('hidden');
}

function setLedgerCurrency(curr) {
  activeLedgerCurrency = curr;
  if (activeLedgerPersonId) renderLedgerScreen(activeLedgerPersonId);
}

function sortLedgerTransactions(txs) {
  const mode = db.general.txSort || 'DATE_ASC';
  return [...txs].sort((a, b) => {
    if (mode === 'AMOUNT_DESC') return Number(b.amount || 0) - Number(a.amount || 0);
    if (mode === 'AMOUNT_ASC') return Number(a.amount || 0) - Number(b.amount || 0);
    const aKey = `${a.date || ''} ${a.time || ''}`;
    const bKey = `${b.date || ''} ${b.time || ''}`;
    return mode === 'DATE_DESC' ? bKey.localeCompare(aKey) : aKey.localeCompare(bKey);
  });
}

function toggleLedgerSearch() {
  const el = document.getElementById('ledger-toolbar');
  if (!el) return;
  el.classList.toggle('hidden');
  if (!el.classList.contains('hidden')) document.getElementById('ledger-search')?.focus();
}

function applyTxTemplate(kind) {
  const el = document.getElementById('tx-details');
  if (!el) return;
  const stamp = formatArabicDate(todayISO());
  const map = {
    'دفعة': `دفعة بتاريخ ${stamp}`,
    'بضاعة': `بضاعة بتاريخ ${stamp}`,
    'سلفة': `سلفة بتاريخ ${stamp}`,
    'أجور': `أجور بتاريخ ${stamp}`
  };
  el.value = map[kind] || kind;
  el.focus();
}

function setLedgerPeriod(kind) {
  const from = document.getElementById('ledger-from');
  const to = document.getElementById('ledger-to');
  const today = todayISO();
  if (kind === 'month') {
    const d = new Date();
    const start = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
    if (from) from.value = start;
    if (to) to.value = today;
  } else if (kind === '30') {
    const d = new Date();
    d.setDate(d.getDate() - 29);
    if (from) from.value = d.toISOString().slice(0, 10);
    if (to) to.value = today;
  } else {
    if (from) from.value = '';
    if (to) to.value = '';
    kind = 'all';
  }
  document.querySelectorAll('.ld-period[data-period]').forEach(btn => {
    btn.classList.toggle('is-on', btn.getAttribute('data-period') === kind);
  });
  document.getElementById('ledger-toolbar')?.classList.remove('hidden');
  if (activeLedgerPersonId) renderLedgerScreen(activeLedgerPersonId);
}

function repeatLastLedgerTx() {
  if (!activeLedgerPersonId) return;
  const last = db.transactions
    .filter(t => t.personId === activeLedgerPersonId)
    .sort((a, b) => `${a.date || ''} ${a.time || ''}`.localeCompare(`${b.date || ''} ${b.time || ''}`))
    .pop();
  if (!last) {
    showToast('لا توجد حركة سابقة لتكرارها', true);
    return;
  }
  openAddTxModal(activeLedgerPersonId);
  const amt = document.getElementById('tx-amount');
  const details = document.getElementById('tx-details');
  const curr = document.getElementById('tx-currency');
  const dateEl = document.getElementById('tx-date');
  if (amt) amt.value = last.amount;
  if (details) details.value = last.details || '';
  if (curr && last.currency) curr.value = last.currency;
  if (dateEl) dateEl.value = todayISO();
  const radio = document.getElementById(last.direction === 'LANA' ? 'tx-dir-credit' : 'tx-dir-debit');
  if (radio) radio.checked = true;
  syncTxDirSwitch();
  updateLiveTafqeet();
}

function focusLedgerCurrency() {
  const bar = document.getElementById('ledger-currency-bar');
  if (!bar) return;
  bar.classList.remove('hidden');
  bar.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
  const first = bar.querySelector('button');
  if (first) first.focus();
}

let activeTxDetailId = null;

function toggleLedgerCeiling(side, checked) {
  const p = db.persons.find(x => x.id === activeLedgerPersonId);
  if (!p) return;
  const key = side === 'credit' ? 'creditCeiling' : 'debitCeiling';
  if (checked) {
    if (!Number(p[key])) {
      openEditPersonModal();
      showToast('أدخل قيمة سقف الحساب ثم اضغط حفظ');
      if (activeLedgerPersonId) renderLedgerScreen(activeLedgerPersonId);
    }
  } else {
    p[key] = 0;
    if (!Number(p.creditCeiling) && !Number(p.debitCeiling)) p.ceiling = 0;
    saveDB();
    if (activeLedgerPersonId) renderLedgerScreen(activeLedgerPersonId);
    showToast('تم إلغاء سقف الحساب');
  }
}

function openTxDetail(txId) {
  const tx = db.transactions.find(t => t.id === txId);
  if (!tx) return;
  activeTxDetailId = txId;
  const p = db.persons.find(x => x.id === tx.personId);
  const debitLbl = db.general.debitLabel || 'عليه';
  const creditLbl = db.general.creditLabel || 'له';
  const cur = tx.currency || 'محلي';
  const sym = currencySymbol(cur);
  const amt = Number(tx.amount || 0);
  const net = p ? getPersonNet(p.id, cur) : 0;
  const body = document.getElementById('tx-detail-body');
  if (body) {
    const row = (label, value) => `<div class="flex items-start justify-between gap-2"><span class="text-slate-500 dark:text-slate-400 shrink-0">${escHtml(label)}</span><span class="text-left break-words">${value}</span></div>`;
    body.innerHTML = [
      row('إسم الحساب: ', escHtml(p ? p.name : '—')),
      row('اسم التصنيف: ', escHtml(p && p.category ? p.category : '—')),
      row('مبلغ العملية: ', `${escHtml(tx.direction === 'LANA' ? creditLbl : debitLbl)} — <bdi dir="ltr">${fmtNum(amt)} ${escHtml(sym)}</bdi>`),
      row('الرصيد: ', `${escHtml(net >= 0 ? creditLbl : debitLbl)} — <bdi dir="ltr">${fmtNum(Math.abs(net))} ${escHtml(sym)}</bdi>`),
      row('البيان: ', escHtml(tx.details || '—')),
      row('العملة: ', escHtml(cur)),
      row('تاريخ العملية: ', escHtml(formatArabicDate(tx.date, !!db.general.showTime, tx.time || ''))),
      tx.dueDate ? row('الاستحقاق: ', escHtml(formatArabicDate(tx.dueDate))) : ''
    ].filter(Boolean).join('');
  }
  const modal = document.getElementById('modal-tx-detail');
  if (modal) { modal.classList.remove('hidden'); modal.classList.add('flex'); }
}

function closeTxDetail() {
  const modal = document.getElementById('modal-tx-detail');
  if (modal) { modal.classList.add('hidden'); modal.classList.remove('flex'); }
}

function shareTxDetail() {
  const tx = db.transactions.find(t => t.id === activeTxDetailId);
  if (!tx) return;
  const p = db.persons.find(x => x.id === tx.personId);
  const debitLbl = db.general.debitLabel || 'عليه';
  const creditLbl = db.general.creditLabel || 'له';
  const cur = tx.currency || 'محلي';
  const sym = currencySymbol(cur);
  const amt = Number(tx.amount || 0);
  const net = p ? getPersonNet(p.id, cur) : 0;
  const lines = [
    'تفاصيل العملية',
    `إسم الحساب: ${p ? p.name : '—'}`,
    p && p.category ? `اسم التصنيف: ${p.category}` : null,
    `مبلغ العملية: ${tx.direction === 'LANA' ? creditLbl : debitLbl} ${fmtNum(amt)} ${sym}`,
    `الرصيد: ${net >= 0 ? creditLbl : debitLbl} ${fmtNum(Math.abs(net))} ${sym}`,
    `البيان: ${tx.details || '—'}`,
    `العملة: ${cur}`,
    `تاريخ العملية: ${formatArabicDate(tx.date, !!db.general.showTime, tx.time || '')}`
  ].filter(Boolean);
  const text = lines.join('\n');
  if (navigator.share) { navigator.share({ text }).catch(() => {}); return; }
  openExternal(`https://wa.me/?text=${encodeURIComponent(text)}`);
}

function gotoTxAccount() {
  const tx = db.transactions.find(t => t.id === activeTxDetailId);
  closeTxDetail();
  if (!tx) return;
  if (activeLedgerPersonId !== tx.personId) openLedgerScreen(tx.personId);
}

function renderLedgerScreen(personId) {
  const p = db.persons.find(x => x.id === personId);
  if (!p) return;

  const debitLbl = db.general.debitLabel || 'عليه';
  const creditLbl = db.general.creditLabel || 'له';

  const tEl = document.getElementById('ledger-title');
  const pEl = document.getElementById('ledger-phone');
  const cEl = document.getElementById('ledger-call-a');

  if (tEl) tEl.textContent = p.name;
  if (pEl) pEl.textContent = p.phone || '';
  const contactRow = pEl?.closest('.ld-contact');
  if (contactRow) contactRow.classList.toggle('is-empty', !p.phone);
  const avatarEl = document.getElementById('ledger-avatar');
  if (avatarEl) {
    if (p.image) {
      avatarEl.src = p.image;
      avatarEl.classList.remove('hidden');
    } else {
      avatarEl.removeAttribute('src');
      avatarEl.classList.add('hidden');
    }
  }
  if (cEl) {
    cEl.href = p.phone ? `tel:${p.phone}` : '#';
    cEl.onclick = (ev) => {
      ev.preventDefault();
      if (!p.phone) { showToast('لا يوجد رقم هاتف مسجل لهذا الحساب', true); return; }
      openExternal(`tel:${p.phone}`);
    };
  }

  const allPersonTxs = db.transactions.filter(t => t.personId === p.id);
  const usedCurrencies = Array.from(new Set(allPersonTxs.map(t => t.currency || 'محلي')));

  const currBar = document.getElementById('ledger-currency-bar');
  if (currBar) {
    if (usedCurrencies.length > 1 || db.currencies.length > 1) {
      const opts = ['الكل', ...usedCurrencies];
      if (!opts.includes(activeLedgerCurrency)) activeLedgerCurrency = 'الكل';
      currBar.classList.remove('hidden');
      currBar.innerHTML = opts.map(c => {
        const active = activeLedgerCurrency === c;
        return `<button type="button" onclick="setLedgerCurrency('${escAttr(c)}')" class="ld-chip${active ? ' is-on' : ''}">${escHtml(c)}</button>`;
      }).join('');
    } else {
      currBar.classList.add('hidden');
      activeLedgerCurrency = 'الكل';
    }
  }

  const ledgerQuery = normalizeArabic(document.getElementById('ledger-search')?.value || '');
  const ledgerFrom = document.getElementById('ledger-from')?.value || '';
  const ledgerTo = document.getElementById('ledger-to')?.value || '';
  const txs = sortLedgerTransactions(allPersonTxs.filter(t => {
    if (activeLedgerCurrency !== 'الكل' && (t.currency || 'محلي') !== activeLedgerCurrency) return false;
    if (ledgerFrom && (t.date || '') < ledgerFrom) return false;
    if (ledgerTo && (t.date || '') > ledgerTo) return false;
    if (ledgerQuery && !normalizeArabic(t.details).includes(ledgerQuery)) return false;
    return true;
  }));

  const runningByCurr = {};
  const statsByCurr = {};
  const tbody = document.getElementById('ledger-tbody');
  if (tbody) {
    if (!txs.length) {
      tbody.innerHTML = `<div class="ledger-lv-empty">لا توجد حركات مسجلة<br><button type="button" class="empty-cta" onclick="openAddTxForLedger()">إضافة حركة</button></div>`;
    } else {
      tbody.innerHTML = txs.map(tx => {
        const cur = tx.currency || 'محلي';
        const amt = Number(tx.amount || 0);
        if (!runningByCurr[cur]) runningByCurr[cur] = 0;
        if (!statsByCurr[cur]) statsByCurr[cur] = { debit: 0, credit: 0 };
        if (tx.direction === 'LANA') {
          runningByCurr[cur] += amt;
          statsByCurr[cur].credit += amt;
        } else {
          runningByCurr[cur] -= amt;
          statsByCurr[cur].debit += amt;
        }
        const runVal = runningByCurr[cur];
        const dateDisplay = formatLedgerListDate(tx.date, !!db.general.showTime, tx.time || '');
        const isDebitAmt = tx.direction === 'ALAYNA';
        const imgHtml = tx.image ? `<img class="ld-note-img" src="${escHtml(tx.image)}" alt="" />` : '';
        const dueHtml = tx.dueDate && tx.dueDate <= todayISO() ? '<span class="acct-overdue">متأخر</span>' : (tx.dueDate ? `<span class="acct-overdue" style="color:#1f6f86;background:#e8eef1">حتى ${escHtml(tx.dueDate)}</span>` : '');
        const detailsHtml = ledgerHighlightDetails(tx.details || '—', ledgerQuery) + dueHtml + imgHtml;
        const creditAmt = isDebitAmt ? '' : fmtNum(amt);
        const debitAmt = isDebitAmt ? fmtNum(amt) : '';
        const balClass = runVal < 0 ? 'is-debit' : (runVal > 0 ? 'is-credit' : '');
        return `
          <div class="ld-row" onclick="openTxDetail('${escAttr(tx.id)}')" role="button" tabindex="0">
            <div class="ld-c-date ledger-card-amount" dir="ltr">${escHtml(dateDisplay)}</div>
            <div class="ld-c-note">${detailsHtml}</div>
            <div class="ld-c-credit ledger-card-amount" dir="ltr">${creditAmt}</div>
            <div class="ld-c-debit ledger-card-amount" dir="ltr">${debitAmt}</div>
            <div class="ld-c-bal ${balClass} ledger-card-amount" dir="ltr">${fmtNum(Math.abs(runVal))}</div>
          </div>`;
      }).join('');
    }
  }

  const ceilingCard = document.getElementById('ledger-ceiling-card');
  if (ceilingCard) {
    const debitCeiling = Number(p.debitCeiling || p.ceiling || 0);
    const creditCeiling = Number(p.creditCeiling || p.ceiling || 0);
    const showCeil = !!db.general.accountCeiling || debitCeiling > 0 || creditCeiling > 0;
    ceilingCard.classList.toggle('hidden', !showCeil);
    const ceilCur = activeLedgerCurrency !== 'الكل'
      ? activeLedgerCurrency
      : (usedCurrencies[0] || db.currencies[0]?.name || 'محلي');
    const net = getPersonNet(p.id, ceilCur);
    const creditPercent = creditCeiling ? Math.max(net, 0) / creditCeiling * 100 : 0;
    const debitPercent = debitCeiling ? Math.abs(Math.min(net, 0)) / debitCeiling * 100 : 0;
    const setTxt = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
    setTxt('limit-credit-percent', `${Math.round(creditPercent)}%`);
    setTxt('limit-debit-percent', `${Math.round(debitPercent)}%`);
    setTxt('limit-credit-amount', fmtNum(creditCeiling));
    setTxt('limit-debit-amount', fmtNum(debitCeiling));
    const swC = document.getElementById('switch-acnt-limit-credit');
    const swD = document.getElementById('switch-acnt-limit-debit');
    if (swC) swC.checked = creditCeiling > 0;
    if (swD) swD.checked = debitCeiling > 0;
  }

  const fDebit = document.getElementById('ledger-footer-debit');
  const fCredit = document.getElementById('ledger-footer-credit');
  const fNet = document.getElementById('ledger-footer-net');
  if (fDebit || fCredit || fNet) {
    let sumDebit = 0;
    let sumCredit = 0;
    Object.values(statsByCurr).forEach(st => { sumDebit += st.debit; sumCredit += st.credit; });
    const netAll = sumCredit - sumDebit;
    const footCur = activeLedgerCurrency !== 'الكل'
      ? activeLedgerCurrency
      : (Object.keys(statsByCurr)[0] || usedCurrencies[0] || db.currencies[0]?.name || 'محلي');
    const footSym = currencySymbol(footCur);
    if (fDebit) fDebit.textContent = `${debitLbl}: ${fmtNum(sumDebit)}`;
    if (fCredit) fCredit.textContent = `${creditLbl}: ${fmtNum(sumCredit)}`;
    if (fNet) {
      let netPrefix = 'الرصيد: ';
      if (netAll > 0) netPrefix = `الرصيد ${creditLbl}: `;
      else if (netAll < 0) netPrefix = `الرصيد ${debitLbl}: `;
      fNet.textContent = `${netPrefix}${fmtNum(Math.abs(netAll))} ${footSym}`;
    }
  }

  const waBtn = document.getElementById('ledger-wa-btn');
  if (waBtn) {
    waBtn.onclick = () => {
      if (!db.messages.sendOnClick) {
        showToast('الإرسال عند الضغط معطل من إعدادات الرسائل', true);
        return;
      }
      const m = db.messages;
      const curEntries = Object.entries(statsByCurr);
      const lines = [`${m.intro} *${m.brand}* إلى ${p.name}:`];
      if (!curEntries.length) {
        lines.push('الرصيد الحالي: 0');
      } else {
        curEntries.forEach(([cur, st]) => {
          const net = st.credit - st.debit;
          const phrase = net < 0 ? m.debitText : m.creditText;
          lines.push(`${phrase} ${fmtNum(Math.abs(net))} ${currencySymbol(cur)}`);
        });
      }
      if (m.payNoteDebit && curEntries.some(([, st]) => st.credit - st.debit < 0)) lines.push(m.payNoteDebit);
      if (m.showDate) lines.push(`التاريخ: ${formatArabicDate(todayISO())}`);
      const cleanPhone = formatPhoneForWhatsApp(p.phone);
      if (cleanPhone) {
        openExternal(`https://wa.me/${cleanPhone}?text=${encodeURIComponent(lines.join('\n'))}`);
      } else {
        openExternal(`https://wa.me/?text=${encodeURIComponent(lines.join('\n'))}`);
      }
    };
  }
}

function closePersonActionsMenu() {
  const m = document.getElementById('modal-person-actions');
  if (m) {
    m.classList.add('hidden');
    m.classList.remove('flex');
  }
}

function openPersonActionsMenu(personId) {
  const p = db.persons.find(x => x.id === personId);
  if (!p) return;
  activeLedgerPersonId = personId;
  const title = document.getElementById('person-actions-title');
  if (title) title.textContent = p.name || 'الحساب';
  const m = document.getElementById('modal-person-actions');
  if (m) {
    m.classList.remove('hidden');
    m.classList.add('flex');
  }
}

function editPersonFromList() {
  closePersonActionsMenu();
  openEditPersonModal();
}

function deletePersonFromList() {
  closePersonActionsMenu();
  if (!activeLedgerPersonId) return;
  if (!window.confirm('حذف هذا الحساب وكل حركاته وتذكيراته؟')) return;
  deletePersonConfirmUntil = Date.now() + 8000;
  handleDeleteActivePerson();
}

function bindAccountLongPress(root) {
  if (!root) return;
  root.querySelectorAll('.orig-acct[data-id]').forEach((row) => {
    const id = row.getAttribute('data-id');
    let timer = null;
    let fired = false;
    const start = () => {
      if (batchKashfMode) return;
      fired = false;
      timer = setTimeout(() => {
        fired = true;
        openPersonActionsMenu(id);
        try { if (navigator.vibrate) navigator.vibrate(18); } catch (e) {}
      }, 480);
    };
    const cancel = () => {
      if (timer) { clearTimeout(timer); timer = null; }
    };
    row.addEventListener('touchstart', start, { passive: true });
    row.addEventListener('touchend', cancel);
    row.addEventListener('touchcancel', cancel);
    row.addEventListener('touchmove', cancel, { passive: true });
    row.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      openPersonActionsMenu(id);
    });
    row.addEventListener('click', (e) => {
      if (!fired) return;
      e.preventDefault();
      e.stopPropagation();
      fired = false;
    }, true);
  });
}

function openEditPersonModal() {
  if (!activeLedgerPersonId) return;
  const p = db.persons.find(x => x.id === activeLedgerPersonId);
  if (!p) return;
  deletePersonConfirmUntil = 0;
  const delBtn = document.getElementById('ep-delete-btn');
  if (delBtn) delBtn.textContent = 'حذف';

  document.getElementById('ep-name').value = p.name || '';
  document.getElementById('ep-phone').value = p.phone || '';
  document.getElementById('ep-ceiling').value = p.ceiling ? String(p.ceiling) : '';
  document.getElementById('ep-debit-ceiling').value = p.debitCeiling ?? (p.ceiling ? String(p.ceiling) : '');
  document.getElementById('ep-credit-ceiling').value = p.creditCeiling ?? (p.ceiling ? String(p.ceiling) : '');
  document.getElementById('ep-notify-mode').value = p.notifyMode || 'DEFAULT';
  document.getElementById('ep-notify-channel').value = p.notifyChannel || 'AUTO';

  const catSel = document.getElementById('ep-category');
  if (catSel) {
    catSel.innerHTML = db.categories.map(c => `<option value="${escHtml(c.name)}">${escHtml(c.name)}</option>`).join('');
    if (!db.categories.some(c => c.name === p.category) && p.category) {
      catSel.innerHTML += `<option value="${escHtml(p.category)}">${escHtml(p.category)}</option>`;
    }
    catSel.value = p.category || db.categories[0]?.name || '';
  }

  const m = document.getElementById('modal-edit-person');
  if (m) {
    m.classList.remove('hidden');
    m.classList.add('flex');
  }
}

function closeEditPersonModal() {
  const m = document.getElementById('modal-edit-person');
  if (m) {
    m.classList.add('hidden');
    m.classList.remove('flex');
  }
}

function handleSaveEditPerson(e) {
  e.preventDefault();
  if (window.PA_LIC_GATE && !window.PA_LIC_GATE.canMutate()) { window.PA_LIC_GATE.onBlocked(); return; }
  const p = db.persons.find(x => x.id === activeLedgerPersonId);
  if (!p) return;
  const newName = document.getElementById('ep-name').value.trim();
  if (!newName) { showToast('اسم الحساب مطلوب', true); return; }
  p.name = newName;
  p.phone = document.getElementById('ep-phone').value.trim();
  p.category = document.getElementById('ep-category').value || p.category;
  const ceil = parseCleanNumber(document.getElementById('ep-ceiling').value);
  const debitCeiling = parseCleanNumber(document.getElementById('ep-debit-ceiling').value);
  const creditCeiling = parseCleanNumber(document.getElementById('ep-credit-ceiling').value);
  p.ceiling = Number.isFinite(ceil) && ceil > 0 ? ceil : 0;
  p.debitCeiling = Number.isFinite(debitCeiling) && debitCeiling > 0 ? debitCeiling : 0;
  p.creditCeiling = Number.isFinite(creditCeiling) && creditCeiling > 0 ? creditCeiling : 0;
  p.notifyMode = document.getElementById('ep-notify-mode').value || 'DEFAULT';
  p.notifyChannel = document.getElementById('ep-notify-channel').value || 'AUTO';

  saveDB();
  closeEditPersonModal();
  renderAccountsList();
  renderLedgerScreen(p.id);
  showToast('تم تحديث بيانات الحساب');
}

function handleDeleteActivePerson() {
  if (window.PA_LIC_GATE && !window.PA_LIC_GATE.canMutate()) { window.PA_LIC_GATE.onBlocked(); return; }
  if (!activeLedgerPersonId) return;
  const now = Date.now();
  const delBtn = document.getElementById('ep-delete-btn');
  if (now > deletePersonConfirmUntil) {
    deletePersonConfirmUntil = now + 4000;
    if (delBtn) delBtn.textContent = 'تأكيد الحذف؟';
    showToast('اضغط مرة أخرى لتأكيد حذف الحساب وكل حركاته', true);
    return;
  }
  const pid = activeLedgerPersonId;
  // نحذف حركات الحساب المحذوف فقط، ولا نمس بطرف التحويل الآخر لأنه يخصّ حساباً آخر.
  // نفصل حركة الطرف الآخر عن التحويل حتى تبقى حركة مستقلة لا تتأثر لاحقاً بحذف التحويل.
  const orphanTransferIds = new Set(
    db.transactions.filter(t => t.personId === pid && t.transferId).map(t => t.transferId)
  );
  db.persons = db.persons.filter(x => x.id !== pid);
  db.transactions = db.transactions.filter(t => t.personId !== pid);
  db.transactions.forEach(t => {
    if (t.transferId && orphanTransferIds.has(t.transferId)) delete t.transferId;
  });
  db.reminders = (db.reminders || []).filter(r => r.personId !== pid);
  saveDB();
  syncNativeReminders();
  closeEditPersonModal();
  closeLedgerScreen();
  renderAccountsList();
  updateDrawerBadges();
  showToast('تم حذف الحساب وحركاته وتذكيراته');
}

function openAddTxForLedger(dir) {
  if (!activeLedgerPersonId) return;
  openAddTxModal(activeLedgerPersonId);
  if (activeLedgerCurrency !== 'الكل') {
    const currSel = document.getElementById('tx-currency');
    if (currSel) currSel.value = activeLedgerCurrency;
  }
  const chosen = dir || db.general.lastOp || db.general.defaultOp || 'ALAYNA';
  const targetRadio = document.getElementById(chosen === 'LANA' ? 'tx-dir-credit' : 'tx-dir-debit');
  if (targetRadio) targetRadio.checked = true;
  syncTxDirSwitch();
}

function editLedgerTx(id) {
  const tx = db.transactions.find(t => t.id === id);
  if (!tx) return;
  closeTxDetail();
  if (tx.transferId) {
    openTransferModal('', tx.transferId);
    return;
  }
  openAddTxModal(tx.personId, tx.id);
}

function confirmDeleteLedgerTx(id) {
  const tx = db.transactions.find(t => t.id === id);
  if (!tx) return;
  if (!window.confirm(tx.transferId ? 'حذف هذا التحويل من الحسابين؟' : 'حذف هذه الحركة المالية؟')) return;
  closeTxDetail();
  deleteTx(id);
}

function editActiveTxDetail() {
  if (activeTxDetailId) editLedgerTx(activeTxDetailId);
}

function deleteActiveTxDetail() {
  if (activeTxDetailId) confirmDeleteLedgerTx(activeTxDetailId);
}

function deleteTx(id) {
  if (window.PA_LIC_GATE && !window.PA_LIC_GATE.canMutate()) { window.PA_LIC_GATE.onBlocked(); return; }
  const target = db.transactions.find(t => t.id === id);
  if (target?.transferId) {
    db.transactions = db.transactions.filter(t => t.transferId !== target.transferId);
    showToast('تم حذف التحويل من الجانبين');
  } else {
    db.transactions = db.transactions.filter(t => t.id !== id);
    showToast('تم حذف الحركة');
  }
  saveDB();
  if (window.PA_LIC_GATE && typeof window.PA_LIC_GATE.touch === 'function') {
    window.PA_LIC_GATE.touch();
  }
  renderAccountsList();
  if (activeLedgerPersonId) renderLedgerScreen(activeLedgerPersonId);
}

function printPersonLedger() {
  openLedgerPreview();
}

function buildPersonLedgerDocument(paper, kashfNo) {
  if (!activeLedgerPersonId) return null;
  const p = db.persons.find(x => x.id === activeLedgerPersonId);
  if (!p) return null;
  const paperSize = paper === 'thermal' ? 'thermal' : 'a4';
  const includeImages = !!document.getElementById('kashf-include-images')?.checked;

  const debitLbl = db.general.debitLabel || 'عليه';
  const creditLbl = db.general.creditLabel || 'له';
  const query = normalizeArabic(document.getElementById('ledger-search')?.value || '');
  const fromDate = document.getElementById('ledger-from')?.value || '';
  const toDate = document.getElementById('ledger-to')?.value || '';
  const hideZero = !!document.getElementById('kashf-hide-zero')?.checked;
  const txs = db.transactions
    .filter(t => t.personId === p.id && (activeLedgerCurrency === 'الكل' || (t.currency || 'محلي') === activeLedgerCurrency))
    .filter(t => (!fromDate || (t.date || '') >= fromDate) && (!toDate || (t.date || '') <= toDate))
    .filter(t => !query || normalizeArabic(`${t.details || ''} ${t.date || ''} ${formatArabicDate(t.date || '')}`).includes(query))
    .filter(t => !hideZero || Math.abs(Number(t.amount || 0)) > 0.0001)
    .sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.time || '').localeCompare(b.time || ''));

  const currencies = [...new Set(txs.map(t => t.currency || 'محلي'))];
  if (!currencies.length && !hideZero) currencies.push(activeLedgerCurrency === 'الكل' ? 'محلي' : activeLedgerCurrency);

  const ledgerTables = currencies.map(cur => {
    const currencyTxs = txs.filter(t => (t.currency || 'محلي') === cur);
    if (hideZero && !currencyTxs.length) return '';
    let balance = 0;
    let debitTotal = 0;
    let creditTotal = 0;
    const rows = currencyTxs.map(t => {
      const amount = Math.abs(Number(t.amount || 0));
      const isCredit = t.direction === 'LANA';
      if (isCredit) {
        balance -= amount;
        creditTotal += amount;
      } else {
        balance += amount;
        debitTotal += amount;
      }
      const date = /^\d{4}-\d{2}-\d{2}$/.test(t.date || '') ? t.date : escHtml(t.date || '');
      const img = includeImages && t.image
        ? `<div><img src="${t.image}" alt="" style="max-height:42px;max-width:72px;object-fit:cover;border-radius:4px;margin-top:3px;" /></div>`
        : '';
      return `<tr>
        <td class="ledger-date">${date}</td>
        <td class="ledger-details">${escHtml(t.details || '')}${img}</td>
        <td class="ledger-number">${isCredit ? fmtNum(amount) : ''}</td>
        <td class="ledger-number">${isCredit ? '' : fmtNum(amount)}</td>
        <td class="ledger-balance ${balance < 0 ? 'ledger-balance-credit' : ''}">${fmtNum(Math.abs(balance))}</td>
      </tr>`;
    }).join('');
    const net = debitTotal - creditTotal;
    const tableClass = currencies.length > 1 ? 'ledger-print-table ledger-print-table-multiple' : 'ledger-print-table';
    return `
      ${currencies.length > 1 ? `<div class="ledger-currency-title">${escHtml(cur)}</div>` : ''}
      <table class="${tableClass}">
        <colgroup>
          <col style="width:18%">
          <col style="width:35%">
          <col style="width:16%">
          <col style="width:15%">
          <col style="width:16%">
        </colgroup>
        <thead><tr>
          <th>التاريخ</th>
          <th>البيان</th>
          <th>${escHtml(creditLbl)}</th>
          <th>${escHtml(debitLbl)}</th>
          <th>الرصيد</th>
        </tr></thead>
        <tbody>
          ${rows || '<tr><td colspan="5" class="ledger-empty">لا توجد حركات مسجلة</td></tr>'}
          <tr class="ledger-totals">
            <td colspan="2" class="ledger-total-label">إجمالي العمليات</td>
            <td class="ledger-total-credit">${fmtNum(creditTotal)}</td>
            <td class="ledger-total-debit">${fmtNum(debitTotal)}</td>
            <td></td>
          </tr>
          <tr class="ledger-closing">
            <td colspan="2" class="ledger-closing-label">${net >= 0 ? `الرصيد الإجمالي - ${escHtml(debitLbl)}` : `الرصيد الإجمالي - ${escHtml(creditLbl)}`}</td>
            <td colspan="3" class="ledger-closing-value ${net < 0 ? 'ledger-closing-credit' : ''}">${fmtNum(Math.abs(net))} ${escHtml(cur)}</td>
          </tr>
        </tbody>
      </table>
    `;
  }).join('<div class="ledger-currency-gap"></div>');

  const personTitle = `كشف حساب — ${p.name}`;
  const thermalSheet = paperSize === 'thermal';
  const headerHtml = `
    <style>
      .ledger-print-client { display:flex; justify-content:space-between; align-items:center; background:${thermalSheet ? '#fff' : '#FFFDF8'}; border:1px solid ${thermalSheet ? '#000' : '#DDD4C3'}; border-radius:${thermalSheet ? '0' : '10px'}; padding:${thermalSheet ? '6px 8px' : '10px 14px'}; margin-bottom:${thermalSheet ? '8px' : '12px'}; }
      .ledger-print-client strong { font:900 ${thermalSheet ? '13px' : '16px'} 'Cairo',sans-serif; color:${thermalSheet ? '#000' : '#0F2740'}; }
      .ledger-print-client em { font-style:normal; font:800 12px 'Cairo',sans-serif; color:${thermalSheet ? '#000' : '#6A6258'}; direction:ltr; }
      table.ledger-print-table { width:100%; margin:0; border-collapse:collapse; table-layout:fixed; direction:rtl; page-break-inside:auto; }
      table.ledger-print-table tr { page-break-inside:avoid; }
      table.ledger-print-table th { padding:${thermalSheet ? '4px 2px' : '8px 5px'}; border:1px solid ${thermalSheet ? '#000' : '#0F2740'}; background:${thermalSheet ? '#fff' : '#0F2740'}!important; color:${thermalSheet ? '#000' : '#FFFDF8'}!important; text-align:center; font:800 ${thermalSheet ? '10px' : '12px'} 'Cairo',sans-serif; }
      table.ledger-print-table td { height:${thermalSheet ? '22px' : '32px'}; padding:${thermalSheet ? '3px 2px' : '5px 6px'}; border:1px solid ${thermalSheet ? '#000' : '#DDD4C3'}; background:#fff!important; color:${thermalSheet ? '#000' : '#0F2740'}; text-align:center; font:700 ${thermalSheet ? '10px' : '12px'} 'Cairo',sans-serif; }
      table.ledger-print-table tbody tr:nth-child(even) td { background:${thermalSheet ? '#fff' : '#F6F2E9'}!important; }
      table.ledger-print-table .ledger-details { text-align:right; font-weight:600; }
      table.ledger-print-table .ledger-date { white-space:nowrap; direction:ltr; color:${thermalSheet ? '#000' : '#6A6258'}; }
      table.ledger-print-table .ledger-number, table.ledger-print-table .ledger-balance { font-variant-numeric:tabular-nums; }
      table.ledger-print-table .ledger-balance { color:${thermalSheet ? '#000' : '#B42318'}; font-weight:800; }
      table.ledger-print-table .ledger-balance-credit { color:${thermalSheet ? '#000' : '#0F6B45'}; }
      table.ledger-print-table .ledger-totals td { height:${thermalSheet ? '24px' : '36px'}; background:${thermalSheet ? '#fff' : '#E8E1D3'}!important; font-weight:800; }
      table.ledger-print-table .ledger-total-label, table.ledger-print-table .ledger-closing-label { color:${thermalSheet ? '#000' : '#0F2740'}; text-align:right; font:800 ${thermalSheet ? '11px' : '13px'} 'Cairo',sans-serif; }
      table.ledger-print-table .ledger-total-debit { color:${thermalSheet ? '#000' : '#B42318'}; }
      table.ledger-print-table .ledger-total-credit { color:${thermalSheet ? '#000' : '#0F6B45'}; }
      table.ledger-print-table .ledger-closing td { height:${thermalSheet ? '24px' : '38px'}; font-weight:800; }
      table.ledger-print-table .ledger-closing-label { background:#fff!important; }
      table.ledger-print-table .ledger-closing-value { background:#fff!important; color:${thermalSheet ? '#000' : '#B42318'}; }
      table.ledger-print-table .ledger-closing-credit { background:#fff!important; color:${thermalSheet ? '#000' : '#0F6B45'}; }
      table.ledger-print-table .ledger-empty { height:48px; color:${thermalSheet ? '#000' : '#6A6258'}; }
      .ledger-currency-title { margin:8px 0 4px; color:${thermalSheet ? '#000' : '#0F2740'}; font:800 12px 'Cairo',sans-serif; }
      .ledger-currency-gap { height:${thermalSheet ? '8px' : '16px'}; }
      @media print { .print-wrapper { padding:0; background:#fff!important; } }
    </style>
    ${buildPrintHeader('كشف حساب', [
      { label: 'رقم الكشف', value: String(kashfNo || db.general.nextKashfNo || 1) }
    ])}
    <div class="ledger-print-client">
      <strong>${escHtml(p.name)}</strong>
      <em>${escHtml(p.phone || '')}</em>
    </div>
  `;

  const htmlContent = wrapHtmlDocumentForPrint(personTitle, headerHtml + (ledgerTables || '<p class="ledger-empty">لا توجد حركات مسجلة</p>') + buildPrintFooter(), paperSize);
  const fname = `kashf-hisab-${p.name.replace(/[^\u0600-\u06FF\w]/g, '-')}-${todayISO()}.pdf`;
  const plainText = `كشف حساب: ${p.name}\n${p.phone || ''}\n` +
    txs.map(t => `${t.date} — ${t.details}: ${fmtNum(t.amount)} ${t.currency} (${t.direction === 'LANA' ? creditLbl : debitLbl})`).join('\n');
  return { html: htmlContent, fname, title: personTitle, plainText, phone: p.phone || '', paper: paperSize, kashfNo };
}

let pendingLedgerExport = null;
let activeKashfNo = null;

function consumeKashfNumber() {
  let n = Number(db.general.nextKashfNo || 1);
  if (!Number.isFinite(n) || n < 1) n = 1;
  db.general.nextKashfNo = n + 1;
  saveDB();
  return n;
}

function syncKashfPaperButtons() {
  const paper = db.general.kashfPaper === 'thermal' ? 'thermal' : 'a4';
  const a4 = document.getElementById('kashf-paper-a4');
  const th = document.getElementById('kashf-paper-thermal');
  if (a4) a4.classList.toggle('is-on', paper === 'a4');
  if (th) th.classList.toggle('is-on', paper === 'thermal');
}

function paintLedgerPreview(doc) {
  pendingLedgerExport = doc;
  const titleEl = document.getElementById('ledger-preview-title');
  if (titleEl) titleEl.textContent = doc.title + (doc.kashfNo ? ` — رقم ${doc.kashfNo}` : '');
  const frame = document.getElementById('ledger-preview-frame');
  if (frame) {
    const baseHref = String(location.href || '').replace(/[#?].*$/, '');
    frame.srcdoc = doc.html.replace('<head>', `<head><base href="${escAttr(baseHref)}">`);
  }
}

function openLedgerPreview() {
  if (activeKashfNo == null) activeKashfNo = consumeKashfNumber();
  syncKashfPaperButtons();
  const doc = buildPersonLedgerDocument(db.general.kashfPaper, activeKashfNo);
  if (!doc) return;
  paintLedgerPreview(doc);
  const modal = document.getElementById('modal-ledger-preview');
  if (modal) {
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  }
}

function refreshLedgerPreview() {
  if (activeKashfNo == null) return;
  const doc = buildPersonLedgerDocument(db.general.kashfPaper, activeKashfNo);
  if (doc) paintLedgerPreview(doc);
}

function setKashfPaper(paper) {
  db.general.kashfPaper = paper === 'thermal' ? 'thermal' : 'a4';
  saveDB();
  syncKashfPaperButtons();
  refreshLedgerPreview();
}

function closeLedgerPreview() {
  const modal = document.getElementById('modal-ledger-preview');
  if (modal) {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }
  const frame = document.getElementById('ledger-preview-frame');
  if (frame) frame.srcdoc = '';
  activeKashfNo = null;
  pendingLedgerExport = null;
}

function transferHtmlDocument(action, fname, jobName, paper, html, fallbackText) {
  try {
    if (window.AndroidNative && typeof AndroidNative.beginHtmlTransferWithFallback === 'function') {
      const sessId = AndroidNative.beginHtmlTransferWithFallback(action, fname, jobName, paper || 'a4', fallbackText || '');
      if (!sessId) {
        showToast('تعذر تجهيز ملف PDF', true);
        return false;
      }
      if (!appendHtmlTransferInChunks(sessId, html || '')) {
        if (typeof AndroidNative.abortHtmlTransfer === 'function') AndroidNative.abortHtmlTransfer(sessId);
        showToast('تعذر إرسال مستند PDF', true);
        return false;
      }
      AndroidNative.finishHtmlTransfer(sessId);
      return true;
    }
  } catch (e) {}

  if (action === 'whatsapp') {
    const area = document.getElementById('print-area');
    if (area) area.innerHTML = html;
    const phone = formatPhoneForWhatsApp(pendingLedgerExport?.phone || '');
    const wa = phone
      ? `https://wa.me/${phone}?text=${encodeURIComponent(fallbackText || '')}`
      : `https://wa.me/?text=${encodeURIComponent(fallbackText || '')}`;
    showToast('احفظ الكشف PDF من الطباعة ثم أرسله عبر واتساب');
    window.print();
    openExternal(wa);
    return true;
  }

  const area = document.getElementById('print-area');
  if (area) {
    area.innerHTML = html;
    window.print();
    return true;
  }
  showToast('تعذر فتح الطباعة', true);
  return false;
}

function shareLedgerPreview() {
  if (!pendingLedgerExport) {
    showToast('جهّز المعاينة أولاً', true);
    return;
  }
  const { html, fname, title, plainText, paper } = pendingLedgerExport;
  showToast('جاري تجهيز ملف المشاركة...');
  transferHtmlDocument('pdf', fname, title, paper || db.general.kashfPaper || 'a4', html, plainText);
}

function shareExcelBlob(fname, excel) {
  if (window.AndroidNative && typeof AndroidNative.shareExcelFile === 'function') {
    AndroidNative.shareExcelFile(fname, excel);
    showToast('جاري تجهيز ملف Excel...');
    return;
  }
  const blob = new Blob([excel], { type: 'application/vnd.ms-excel;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = fname;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(a.href);
  showToast('تم تصدير ملف Excel');
}

function exportLedgerExcel() {
  const p = db.persons.find(x => x.id === activeLedgerPersonId);
  const batchIds = pendingLedgerExport && pendingLedgerExport.personIds;
  if (!p && !(batchIds && batchIds.length)) {
    showToast('افتح كشف حساب أولاً', true);
    return;
  }
  const debitLbl = db.general.debitLabel || 'عليه';
  const creditLbl = db.general.creditLabel || 'له';
  const fromDate = document.getElementById('ledger-from')?.value || '';
  const toDate = document.getElementById('ledger-to')?.value || '';
  const people = p ? [p] : db.persons.filter(x => batchIds.includes(x.id));
  const rows = [['الحساب', 'التاريخ', 'البيان', 'العملة', creditLbl, debitLbl, 'الاستحقاق']];
  people.forEach(person => {
    db.transactions.filter(t => t.personId === person.id)
      .filter(t => (!fromDate || (t.date || '') >= fromDate) && (!toDate || (t.date || '') <= toDate))
      .sort((a, b) => (a.date || '').localeCompare(b.date || ''))
      .forEach(t => {
        rows.push([
          person.name,
          t.date || '',
          t.details || '',
          t.currency || 'محلي',
          t.direction === 'LANA' ? Number(t.amount || 0) : '',
          t.direction === 'ALAYNA' ? Number(t.amount || 0) : '',
          t.dueDate || ''
        ]);
      });
  });
  const xmlEscape = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
  const excelRows = rows.map(row => `<Row>${row.map((value, index) => {
    const type = typeof value === 'number' && Number.isFinite(value) ? 'Number' : 'String';
    return `<Cell ss:Index="${index + 1}"><Data ss:Type="${type}">${xmlEscape(value)}</Data></Cell>`;
  }).join('')}</Row>`).join('');
  const excel = `<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="كشف"><Table>${excelRows}</Table><WorksheetOptions xmlns="urn:schemas-microsoft-com:office-excel"><DisplayRightToLeft/></WorksheetOptions></Worksheet></Workbook>`;
  const fname = `kashf-${(p ? p.name : 'majmaa').replace(/[^\u0600-\u06FF\w]/g, '-')}-${todayISO()}.xls`;
  shareExcelBlob(fname, excel);
}

// Linked transfers, reminders, and signature
let activeTransferEditId = null;
let signatureDrawing = false;
let signatureHasInk = false;

function fillPersonSelect(selectId, selectedId = '') {
  const select = document.getElementById(selectId);
  if (!select) return;
  select.innerHTML = db.persons.map(p => `<option value="${escAttr(p.id)}">${escHtml(p.name)}</option>`).join('');
  if (selectedId && db.persons.some(p => p.id === selectedId)) select.value = selectedId;
}

function fillCurrencySelect(selectId, selectedName = '') {
  const select = document.getElementById(selectId);
  if (!select) return;
  select.innerHTML = db.currencies.map(c => `<option value="${escAttr(c.name)}">${escHtml(c.name)}</option>`).join('');
  if (selectedName && db.currencies.some(c => c.name === selectedName)) select.value = selectedName;
}

function openTransferModal(fromPersonId = '', editTransferId = '') {
  if (db.persons.length < 2) {
    showToast('يلزم وجود حسابين على الأقل لتنفيذ التحويل', true);
    return;
  }
  activeTransferEditId = editTransferId || null;
  fillPersonSelect('transfer-from', fromPersonId || activeLedgerPersonId || db.persons[0]?.id);
  const fromValue = document.getElementById('transfer-from')?.value;
  const otherPerson = db.persons.find(p => p.id !== fromValue) || db.persons[0];
  fillPersonSelect('transfer-to', otherPerson?.id);
  fillCurrencySelect('transfer-from-currency', db.currencyFilter !== 'الكل' ? db.currencyFilter : db.currencies[0]?.name);
  fillCurrencySelect('transfer-to-currency', db.currencyFilter !== 'الكل' ? db.currencyFilter : db.currencies[0]?.name);

  const editTx = editTransferId ? db.transactions.find(t => t.transferId === editTransferId && t.direction === 'ALAYNA') : null;
  const editTarget = editTransferId ? db.transactions.find(t => t.transferId === editTransferId && t.direction === 'LANA') : null;
  if (editTx && editTarget) {
    document.getElementById('transfer-from').value = editTx.personId;
    document.getElementById('transfer-to').value = editTarget.personId;
    document.getElementById('transfer-from-currency').value = editTx.currency;
    document.getElementById('transfer-to-currency').value = editTarget.currency;
    document.getElementById('transfer-amount').value = editTx.amount;
    document.getElementById('transfer-rate').value = Number(editTarget.amount || 0) / Number(editTx.amount || 1);
    document.getElementById('transfer-date').value = editTx.date || todayISO();
    document.getElementById('transfer-details').value = editTx.transferNote || '';
  } else {
    document.getElementById('transfer-amount').value = '';
    document.getElementById('transfer-rate').value = '1';
    document.getElementById('transfer-date').value = todayISO();
    document.getElementById('transfer-details').value = '';
  }
  updateTransferRateState();
  const modal = document.getElementById('modal-transfer');
  modal?.classList.remove('hidden');
  modal?.classList.add('flex');
}

function closeTransferModal() {
  activeTransferEditId = null;
  const modal = document.getElementById('modal-transfer');
  modal?.classList.add('hidden');
  modal?.classList.remove('flex');
}

function updateTransferRateState() {
  const from = document.getElementById('transfer-from-currency')?.value;
  const to = document.getElementById('transfer-to-currency')?.value;
  const rate = document.getElementById('transfer-rate');
  if (!rate) return;
  const same = from === to;
  rate.disabled = same;
  if (same) rate.value = '1';
  updateTransferPreview();
}

function updateTransferPreview() {
  const amount = parseCleanNumber(document.getElementById('transfer-amount')?.value);
  const rate = parseCleanNumber(document.getElementById('transfer-rate')?.value);
  const toCur = document.getElementById('transfer-to-currency')?.value || '';
  const preview = document.getElementById('transfer-preview');
  if (!preview) return;
  if (!Number.isFinite(amount) || !Number.isFinite(rate) || amount <= 0 || rate <= 0) {
    preview.textContent = 'أدخل مبلغاً وسعر صرف صحيحين';
    return;
  }
  preview.textContent = `سيُضاف ${fmtNum(amount * rate)} ${toCur} إلى الحساب الوجهة`;
}

function handleSaveTransfer(e) {
  e.preventDefault();
  if (window.PA_LIC_GATE && !window.PA_LIC_GATE.canMutate()) { window.PA_LIC_GATE.onBlocked(); return; }
  const fromId = document.getElementById('transfer-from').value;
  const toId = document.getElementById('transfer-to').value;
  const fromCurrency = document.getElementById('transfer-from-currency').value;
  const toCurrency = document.getElementById('transfer-to-currency').value;
  const amount = parseCleanNumber(document.getElementById('transfer-amount').value);
  const rate = parseCleanNumber(document.getElementById('transfer-rate').value);
  const date = document.getElementById('transfer-date').value || todayISO();
  const note = document.getElementById('transfer-details').value.trim();
  if (fromId === toId) { showToast('اختر حسابين مختلفين للتحويل', true); return; }
  if (!Number.isFinite(amount) || amount <= 0 || !Number.isFinite(rate) || rate <= 0) {
    showToast('المبلغ وسعر الصرف يجب أن يكونا أكبر من صفر', true);
    return;
  }
  const fromPerson = db.persons.find(p => p.id === fromId);
  const toPerson = db.persons.find(p => p.id === toId);
  if (!fromPerson || !toPerson) { showToast('تعذر العثور على الحسابات المحددة', true); return; }

  const transferId = activeTransferEditId || `tr-${Date.now()}`;
  const targetAmount = Math.round(amount * rate * 100) / 100;
  const details = `تحويل من ${fromPerson.name} إلى ${toPerson.name}${note ? ` — ${note}` : ''}`;
  if (activeTransferEditId) {
    const source = db.transactions.find(t => t.transferId === transferId && t.direction === 'ALAYNA');
    const target = db.transactions.find(t => t.transferId === transferId && t.direction === 'LANA');
    if (!source || !target) { showToast('تعذر العثور على طرفي التحويل', true); return; }
    const editTime = nowTime();
    Object.assign(source, { personId: fromId, currency: fromCurrency, amount, date, time: editTime, details, transferNote: note });
    Object.assign(target, { personId: toId, currency: toCurrency, amount: targetAmount, date, time: editTime, details, transferNote: note });
  } else {
    const base = { transferId, date, time: nowTime(), details, transferNote: note };
    db.transactions.push({ ...base, id: `${transferId}-from`, personId: fromId, direction: 'ALAYNA', currency: fromCurrency, amount });
    db.transactions.push({ ...base, id: `${transferId}-to`, personId: toId, direction: 'LANA', currency: toCurrency, amount: targetAmount });
  }
  const wasEdit = !!activeTransferEditId;
  saveDB();
  if (window.PA_LIC_GATE && typeof window.PA_LIC_GATE.touch === 'function') window.PA_LIC_GATE.touch();
  closeTransferModal();
  renderAccountsList();
  if (activeLedgerPersonId) renderLedgerScreen(activeLedgerPersonId);
  showToast(wasEdit ? 'تم تعديل التحويل في الجانبين' : 'تم تنفيذ التحويل وتحديث الحسابين');
}

function openReminderModal(personId = '') {
  if (!db.persons.length) { showToast('أضف حساباً أولاً قبل إنشاء تذكير', true); return; }
  fillPersonSelect('reminder-person', personId || activeLedgerPersonId || db.persons[0]?.id);
  const dateEl = document.getElementById('reminder-date');
  const timeEl = document.getElementById('reminder-time');
  if (dateEl) dateEl.value = todayISO();
  if (timeEl) {
    const d = new Date(Date.now() + 60 * 60 * 1000);
    timeEl.value = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }
  document.getElementById('reminder-note').value = '';
  renderReminderPersonList();
  const modal = document.getElementById('modal-reminder');
  modal?.classList.remove('hidden');
  modal?.classList.add('flex');
}

function closeReminderModal() {
  const modal = document.getElementById('modal-reminder');
  modal?.classList.add('hidden');
  modal?.classList.remove('flex');
}

function renderReminderPersonList() {
  const list = document.getElementById('reminder-person-list');
  const personId = document.getElementById('reminder-person')?.value;
  if (!list) return;
  const reminders = (db.reminders || []).filter(r => r.personId === personId && !r.done)
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`)).slice(0, 4);
  list.innerHTML = reminders.length ? `<div class="pt-1 border-t border-slate-100 dark:border-slate-800"><div class="font-black mb-1.5">تذكيرات قادمة لهذا الحساب</div><div class="space-y-1.5">${reminders.map(r => `<div class="dm-panel p-2 text-[11px] leading-relaxed"><div class="font-bold text-slate-500">${escHtml(formatArabicDate(r.date, true, r.time))}</div><div>${escHtml(r.note)}</div></div>`).join('')}</div></div>` : '';
}

function syncNativeReminders() {
  if (!window.AndroidNative || typeof AndroidNative.syncNativeReminders !== 'function') return;
  const now = Date.now();
  const reminders = (db.reminders || []).filter(r => !r.done).map(r => {
    const person = db.persons.find(p => p.id === r.personId);
    const triggerAt = new Date(`${r.date}T${r.time || '09:00'}:00`).getTime();
    return {
      id: r.id,
      triggerAt,
      title: `تذكير: ${person?.name || 'حساب'}`,
      body: `${r.note} — ${formatArabicDate(r.date, true, r.time)}`
    };
  }).filter(r => Number.isFinite(r.triggerAt) && r.triggerAt > now);
  try { AndroidNative.syncNativeReminders(JSON.stringify(reminders)); } catch (e) {}
}

function handleSaveReminder(e) {
  e.preventDefault();
  if (window.PA_LIC_GATE && !window.PA_LIC_GATE.canMutate()) { window.PA_LIC_GATE.onBlocked(); return; }
  const personId = document.getElementById('reminder-person').value;
  const date = document.getElementById('reminder-date').value;
  const time = document.getElementById('reminder-time').value;
  const note = document.getElementById('reminder-note').value.trim();
  if (!personId || !date || !time || !note) { showToast('أكمل بيانات التذكير', true); return; }
  const reminder = { id: `r-${Date.now()}`, personId, date, time, note, done: false, notifiedDate: '' };
  db.reminders = db.reminders || [];
  db.reminders.push(reminder);
  saveDB();
  syncNativeReminders();
  if (window.PA_LIC_GATE && typeof window.PA_LIC_GATE.touch === 'function') window.PA_LIC_GATE.touch();
  closeReminderModal();
  updateDrawerBadges();
  if (activeSubKind === 'REMINDERS') openSubScreen('REMINDERS');
  showToast('تم حفظ التذكير');
}

function toggleReminderDone(id) {
  const reminder = (db.reminders || []).find(r => r.id === id);
  if (!reminder) return;
  reminder.done = !reminder.done;
  reminder.notifiedDate = reminder.done ? todayISO() : '';
  saveDB();
  syncNativeReminders();
  updateDrawerBadges();
  if (activeSubKind === 'REMINDERS') openSubScreen('REMINDERS');
}

function deleteReminder(id) {
  db.reminders = (db.reminders || []).filter(r => r.id !== id);
  saveDB();
  syncNativeReminders();
  updateDrawerBadges();
  if (activeSubKind === 'REMINDERS') openSubScreen('REMINDERS');
  renderReminderPersonList();
  showToast('تم حذف التذكير');
}

function checkDueReminders() {
  const pin = document.getElementById('pin-lock-screen');
  if (pin && !pin.classList.contains('hidden')) return;
  const nowKey = `${todayISO()} ${nowTime()}`;
  const due = (db.reminders || []).filter(r => !r.done && r.notifiedDate !== todayISO() && `${r.date || ''} ${r.time || ''}` <= nowKey);
  if (!due.length) return;
  due.forEach(r => { r.notifiedDate = todayISO(); });
  saveDB();
  const first = due[0];
  const person = db.persons.find(p => p.id === first.personId);
  showToast(`تذكير: ${person?.name || 'حساب'} — ${first.note}`, true);
  playAlertTone(true);
  updateDrawerBadges();
}

function openSignatureModal() {
  const modal = document.getElementById('modal-signature');
  modal?.classList.remove('hidden');
  modal?.classList.add('flex');
  setTimeout(setupSignaturePad, 60);
}

function closeSignatureModal() {
  signatureDrawing = false;
  const modal = document.getElementById('modal-signature');
  modal?.classList.add('hidden');
  modal?.classList.remove('flex');
}

function setupSignaturePad() {
  const canvas = document.getElementById('signature-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#0F172A';
  signatureHasInk = false;
  if (db.profile.signatureImage) {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(canvas.width / img.width, canvas.height / img.height);
      const w = img.width * scale;
      const h = img.height * scale;
      ctx.drawImage(img, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
      signatureHasInk = true;
    };
    img.src = db.profile.signatureImage;
  }
  const point = (ev) => {
    const rect = canvas.getBoundingClientRect();
    return { x: (ev.clientX - rect.left) * canvas.width / rect.width, y: (ev.clientY - rect.top) * canvas.height / rect.height };
  };
  canvas.onpointerdown = (ev) => {
    ev.preventDefault();
    canvas.setPointerCapture(ev.pointerId);
    signatureDrawing = true;
    const p = point(ev);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + 0.1, p.y + 0.1);
    ctx.stroke();
    signatureHasInk = true;
  };
  canvas.onpointermove = (ev) => {
    if (!signatureDrawing) return;
    ev.preventDefault();
    const p = point(ev);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  };
  canvas.onpointerup = () => { signatureDrawing = false; };
  canvas.onpointercancel = () => { signatureDrawing = false; };
}

function clearSignaturePad() {
  const canvas = document.getElementById('signature-canvas');
  const ctx = canvas?.getContext('2d');
  if (canvas && ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
  signatureHasInk = false;
}

function saveSignaturePad() {
  if (!signatureHasInk) { showToast('وقّع داخل المساحة البيضاء أولاً', true); return; }
  const canvas = document.getElementById('signature-canvas');
  if (!canvas) return;
  db.profile.signatureImage = canvas.toDataURL('image/png');
  db.profile.signature = true;
  saveDB();
  closeSignatureModal();
  if (activeSubKind === 'PROFILE') openSubScreen('PROFILE');
  showToast('تم حفظ التوقيع الإلكتروني');
}

function deleteSignature() {
  db.profile.signatureImage = '';
  saveDB();
  if (activeSubKind === 'PROFILE') openSubScreen('PROFILE');
  showToast('تم حذف التوقيع');
}

// Sub-Screens (General / Messages / Profile / Categories / Currencies / Backup)
let subScreenHistory = [];

function openSubScreen(kind) {
  if (activeSubKind && activeSubKind !== kind) {
    if (!subScreenHistory.includes(activeSubKind)) {
      subScreenHistory.push(activeSubKind);
    }
  } else if (!activeSubKind) {
    subScreenHistory = [];
  }
  activeSubKind = kind;
  const screen = document.getElementById('screen-sub');
  const title = document.getElementById('sub-title');
  const body = document.getElementById('sub-body');
  const fab = document.getElementById('sub-fab');

  if (!screen || !title || !body) return;
  if (fab) fab.classList.add('hidden');

  if (kind === 'CATEGORIES') {
    title.textContent = 'إدارة التصنيفات';
    if (fab) fab.classList.remove('hidden');
    body.innerHTML = db.categories.map((c, idx) => {
      const cnt = db.persons.filter(p => p.category === c.name).length;
      return `
        <div class="orig-cat-row">
          <button type="button" class="cat-color-dot" style="background:${escHtml(c.color || categoryColor(c.name))}" onclick="cycleCategoryColor(${idx})" title="لون التصنيف" aria-label="لون التصنيف"></button>
          <button type="button" onclick="selectCategory('${escAttr(c.name)}'); closeSubScreen()" oncontextmenu="event.preventDefault(); renameCategory(${idx})" class="orig-cat-name truncate">${escHtml(c.name)}</button>
          <span class="orig-cat-count tabular-nums">${cnt}</span>
          <label class="sky-switch" title="إظهار التصنيف"><input type="checkbox" ${c.enabled !== false ? 'checked' : ''} onchange="db.categories[${idx}].enabled=this.checked; saveDB(); renderCategoryStrip();" /><span class="sky-slider"></span></label>
        </div>
      `;
    }).join('');
  } else if (kind === 'CURRENCIES') {
    title.textContent = 'إدارة العملات';
    if (fab) fab.classList.remove('hidden');
    body.innerHTML = db.currencies.map((c, idx) => {
      const cnt = db.transactions.filter(t => t.currency === c.name).length;
      return `<div class="dm-row px-4 py-3 flex items-center justify-between gap-2">
        <span class="font-black flex-1">${escHtml(c.name)} <span class="text-slate-400 text-[11px]">(${escHtml(c.symbol || c.name)})</span></span>
        <span class="tabular-nums font-black w-10 text-center text-[#16324A] dark:text-sky-400">${cnt}</span>
        <button type="button" onclick="renameCurrency(${idx})" title="تعديل" class="w-7 h-7 dm-btn-soft text-[#16324A] font-black cursor-pointer">✎</button>
        <button type="button" onclick="deleteCurrency(${idx})" title="حذف" class="w-7 h-7 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 font-black cursor-pointer">✕</button>
      </div>`;
    }).join('');
  } else if (kind === 'PROFILE') {
    title.textContent = 'البيانات الشخصية وهوية الفاتورة';
    const p = db.profile;
    body.innerHTML = `
      <div class="flex flex-col items-center gap-2.5 dm-panel p-4">
        <div class="w-24 h-24 rounded-md bg-[#F3EFE6] dark:bg-slate-800 border-2 border-[#16324A] overflow-hidden flex items-center justify-center">
          ${p.logo ? `<img src="${safeMediaSrc(p.logo)}" class="w-full h-full object-cover" alt="" />` : `<span class="text-xs font-black text-[#16324A]">الشعار</span>`}
        </div>
        <div class="flex gap-2">
          <button type="button" onclick="document.getElementById('logo-upload-file').click()" class="dm-btn h-9 px-3.5 cursor-pointer text-xs">تغيير الشعار</button>
          <button type="button" onclick="db.profile.logo=''; saveDB(); openSubScreen('PROFILE'); showToast('تم حذف الشعار')" class="h-9 px-3.5 rounded-lg bg-[#DC3545] text-white font-black cursor-pointer text-xs">حذف الشعار</button>
        </div>
      </div>
      <div class="dm-panel p-3.5 space-y-2.5">
        <div class="flex items-center justify-between gap-2">
          <div>
            <div class="font-black">التوقيع الإلكتروني</div>
            <div class="text-[11px] text-slate-500 dark:text-slate-400">يظهر في الكشوفات والفواتير عند تفعيل الخيار.</div>
          </div>
          <button type="button" onclick="openSignatureModal()" class="dm-btn h-11 px-3 cursor-pointer text-xs shrink-0">${p.signatureImage ? 'تعديل' : 'إضافة'}</button>
        </div>
        <div class="h-20 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 flex items-center justify-center overflow-hidden">
          ${p.signatureImage ? `<img src="${safeMediaSrc(p.signatureImage)}" alt="التوقيع الحالي" class="max-w-full max-h-full object-contain" />` : '<span class="text-xs text-slate-400">لا يوجد توقيع محفوظ</span>'}
        </div>
        ${p.signatureImage ? '<button type="button" onclick="deleteSignature()" class="h-11 px-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 font-black cursor-pointer text-xs">حذف التوقيع</button>' : ''}
      </div>
      <div class="dm-panel p-3.5 space-y-2.5">
        <div class="flex items-center justify-between gap-2">
          <div>
            <div class="font-black">الختم الرسمي</div>
            <div class="text-[11px] text-slate-500 dark:text-slate-400">ارفع صورة الختم ليظهر في الكشوفات عند تفعيل الخيار.</div>
          </div>
          <button type="button" onclick="document.getElementById('stamp-upload-file').click()" class="dm-btn h-11 px-3 cursor-pointer text-xs shrink-0">${p.stampImage ? 'تغيير' : 'رفع'}</button>
        </div>
        <div class="h-20 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 flex items-center justify-center overflow-hidden">
          ${p.stampImage ? `<img src="${safeMediaSrc(p.stampImage)}" alt="الختم الحالي" class="max-w-full max-h-full object-contain" />` : '<span class="text-xs text-slate-400">لا يوجد ختم محفوظ</span>'}
        </div>
        ${p.stampImage ? '<button type="button" onclick="deleteStamp()" class="h-11 px-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 font-black cursor-pointer text-xs">حذف الختم</button>' : ''}
      </div>
      <div class="dm-panel p-3.5 space-y-2.5">
        <input id="p-ar" value="${escHtml(p.nameAr || '')}" placeholder="الاسم / التجاري (عربي)" class="dm-field w-full h-10 font-bold" />
        <input id="p-en" dir="ltr" value="${escHtml(p.nameEn || '')}" placeholder="الاسم / التجاري (إنجليزي)" class="dm-field w-full h-10 font-bold" />
        <input id="p-ad-ar" value="${escHtml(p.addrAr || '')}" placeholder="العنوان (عربي)" class="dm-field w-full h-10 font-bold" />
        <input id="p-ad-en" dir="ltr" value="${escHtml(p.addrEn || '')}" placeholder="العنوان (إنجليزي)" class="dm-field w-full h-10 font-bold" />
        <input id="p-ph" dir="ltr" value="${escHtml(p.phone || '')}" placeholder="رقم الهاتف" class="dm-field w-full h-10 font-bold" />
        <input id="p-em" dir="ltr" value="${escHtml(p.email || '')}" placeholder="البريد الإلكتروني" class="dm-field w-full h-10 font-bold" />
        <div class="flex items-center justify-between pt-1"><span>إظهار التوقيع في الفواتير</span><label class="sky-switch"><input type="checkbox" id="p-sig" ${p.signature ? 'checked' : ''} onchange="saveProfile(true)" /><span class="sky-slider"></span></label></div>
        <div class="flex items-center justify-between"><span>إظهار الختم الرسمي في الفواتير</span><label class="sky-switch"><input type="checkbox" id="p-stp" ${p.stamp ? 'checked' : ''} onchange="saveProfile(true)" /><span class="sky-slider"></span></label></div>
        <button type="button" onclick="saveProfile()" class="dm-btn w-full h-10 cursor-pointer">حفظ البيانات الشخصية</button>
      </div>
    `;
  } else if (kind === 'GENERAL') {
    title.textContent = 'مركز التحكم والإعدادات';
    const g = db.general;
    body.innerHTML = `
      <!-- Standalone License / Activation Card (Outside Sections at Top) -->
      <div id="pa-lic-settings-host" class="w-full"></div>

      <details class="set-fold" open>
        <summary>حماية البيانات — Google Drive</summary>
      <div class="dm-panel p-4 space-y-3 border-2 border-emerald-600/40">
        <h3 class="dm-head text-sm mb-1">☁️ النسخ الاحتياطي — Google Drive</h3>
        <p class="text-[11px] font-bold text-emerald-800 dark:text-emerald-300 leading-relaxed">هذا أهم قسم لحماية بياناتك. ارفع نسخة إلى حسابك على جوجل درايف قبل تغيير الجهاز أو حذف التطبيق.</p>
        <div class="rounded-xl bg-emerald-100 dark:bg-emerald-950/50 p-3 flex items-center justify-between gap-2">
          <div class="flex-1 min-w-0">
            <div class="text-[11px] font-black text-emerald-900 dark:text-emerald-300">حساب جوجل درايف</div>
            <input id="g-drive" dir="ltr" value="${escHtml(g.driveEmail)}" placeholder="اضغط لاختيار حساب Google" class="bg-transparent font-bold w-full focus:outline-none text-xs" />
            <div id="drive-account-badge" dir="ltr" class="text-[11px] font-bold text-[#16324A] dark:text-sky-400 truncate">${escHtml(g.driveEmail || 'لم يتم اختيار حساب')}</div>
          </div>
          <button type="button" onclick="if(window.pickGoogleAccountForDrive) pickGoogleAccountForDrive()" class="px-2.5 h-9 rounded-lg bg-emerald-600 text-white text-[11px] font-black shrink-0 cursor-pointer">اختيار الحساب</button>
        </div>
        <input type="password" id="backup-password" placeholder="كلمة سر النسخة المشفّرة (مستحسنة للرفع)" class="dm-field w-full h-10 font-bold text-sm" />
        <button type="button" onclick="if(window.backupToDriveFromExit) backupToDriveFromExit(); else if(window.backupToDrive) backupToDrive()" class="dm-btn w-full h-12 text-sm cursor-pointer">☁️ رفع نسخة احتياطي إلى Google Drive</button>
        <div class="grid grid-cols-2 gap-2">
          <button type="button" onclick="if(window.restoreFromDrive) restoreFromDrive()" class="dm-btn-soft h-11 text-xs cursor-pointer">عرض / استعادة نسخ Drive</button>
          <button type="button" onclick="openSubScreen('BACKUP')" class="dm-btn-soft h-11 text-xs cursor-pointer">المزيد: نسخ محلية</button>
        </div>
        <div id="drive-backups-list" class="space-y-1.5"></div>
        <div class="flex items-center justify-between pt-1 text-xs font-bold"><span>مزامنة دورية على جوجل درايف</span><label class="sky-switch"><input type="checkbox" id="g-sync" ${g.driveSyncEnabled ? 'checked' : ''} /><span class="sky-slider"></span></label></div>
        <div class="flex items-center justify-around text-xs font-bold">
          <label class="flex items-center gap-1.5 cursor-pointer"><input type="radio" name="g-sync-mode" value="DAILY" ${g.driveSyncMode !== 'MONTHLY' ? 'checked' : ''} class="check-sky" /><span>ملف جديد يومياً</span></label>
          <label class="flex items-center gap-1.5 cursor-pointer"><input type="radio" name="g-sync-mode" value="MONTHLY" ${g.driveSyncMode === 'MONTHLY' ? 'checked' : ''} class="check-sky" /><span>ملف جديد شهرياً</span></label>
        </div>
      </div>
      </details>

      <details class="set-fold">
        <summary>الأمان وحماية التطبيق</summary>
      <div class="dm-panel p-3.5 space-y-3">
        <h3 class="dm-head text-xs mb-1">🔐 الأمان وحماية التطبيق</h3>
        <div class="flex items-center justify-between"><span>الحماية بالبصمة الحيوية</span><label class="sky-switch"><input type="checkbox" id="g-fp" ${g.fingerprint ? 'checked' : ''} onchange="syncFingerprintToggle(this.checked)" /><span class="sky-slider"></span></label></div>
        <div class="flex items-center justify-between"><span>الحماية بكلمة مرور / PIN</span><label class="sky-switch"><input type="checkbox" id="g-pw" ${g.passwordLock ? 'checked' : ''} onchange="syncPasswordLockToggle(this.checked)" /><span class="sky-slider"></span></label></div>
        <div id="pa-pin-card"></div>
      </div>
      </details>

      <details class="set-fold">
        <summary>شكل الدفتر والإدخال</summary>
      <!-- Section 1: Accounts, Categories & Identity -->
      <div class="dm-panel p-3.5 space-y-2">
        <h3 class="dm-head text-xs mb-1">📂 إدارة الحسابات والهوية والتصنيفات</h3>
        <div class="grid grid-cols-2 gap-2 pt-1 text-xs font-bold">
          <button type="button" onclick="openSubScreen('PROFILE')" class="dm-btn-soft h-10 px-3 flex items-center justify-between cursor-pointer">
            <span>👤 البيانات الشخصية والهوية</span><span class="text-slate-400">›</span>
          </button>
          <button type="button" onclick="openSubScreen('CATEGORIES')" class="dm-btn-soft h-10 px-3 flex items-center justify-between cursor-pointer">
            <span>📂 التصنيفات</span><span class="text-slate-400">›</span>
          </button>
          <button type="button" onclick="openSubScreen('CURRENCIES')" class="dm-btn-soft h-10 px-3 flex items-center justify-between cursor-pointer">
            <span>💲 إدارة العملات</span><span class="text-slate-400">›</span>
          </button>
          <button type="button" onclick="openSubScreen('MESSAGES')" class="dm-btn-soft h-10 px-3 flex items-center justify-between cursor-pointer">
            <span>💬 الرسائل التلقائية</span><span class="text-slate-400">›</span>
          </button>
        </div>
      </div>

      <!-- Account Tools -->
      <div class="dm-panel p-3.5 space-y-2">
        <h3 class="dm-head text-xs mb-1">🧰 أدوات الحسابات</h3>
        <div class="grid grid-cols-1 gap-2 pt-1 text-xs font-bold">
          <button type="button" onclick="openTransferModal()" class="dm-btn-soft min-h-11 px-3 text-right">🔁 تحويل مبلغ بين الحسابات</button>
          <button type="button" onclick="openSubScreen('REMINDERS')" class="dm-btn-soft min-h-11 px-3 text-right">⏰ إدارة التذكيرات</button>
          <button type="button" onclick="openSubScreen('SORTING')" class="dm-btn-soft min-h-11 px-3 text-right">⇅ طرق ترتيب الحسابات والعمليات</button>
          <button type="button" onclick="openSubScreen('ABOUT')" class="dm-btn-soft min-h-11 px-3 text-right">ℹ️ عن التطبيق</button>
        </div>
      </div>

      <!-- Section 4: Operations & Interface Settings -->
      <div class="dm-panel p-3.5 space-y-3">
        <h3 class="dm-head text-xs mb-1">⚙️ خيارات الإدخال والواجهة</h3>
        <div class="flex items-center justify-between"><span>تثبيت قائمة الحسابات عند البحث</span><label class="sky-switch"><input type="checkbox" id="g-pin" ${g.pinSearchList ? 'checked' : ''} /><span class="sky-slider"></span></label></div>
        <div class="flex items-center justify-between"><span>إظهار المبلغ كتابة (التفقيط)</span><label class="sky-switch"><input type="checkbox" id="g-words" ${g.amountInWords ? 'checked' : ''} /><span class="sky-slider"></span></label></div>
        <div class="flex items-center justify-between"><span>إظهار سقف الحساب عند الإضافة</span><label class="sky-switch"><input type="checkbox" id="g-ceil" ${g.accountCeiling ? 'checked' : ''} /><span class="sky-slider"></span></label></div>
        <div class="flex items-center justify-between"><span>تفعيل التنبيه الصوتي</span><label class="sky-switch"><input type="checkbox" id="g-snd" ${g.soundAlert ? 'checked' : ''} /><span class="sky-slider"></span></label></div>
        <div class="flex items-center justify-between"><span>إظهار الوقت في الحركات</span><label class="sky-switch"><input type="checkbox" id="g-time" ${g.showTime ? 'checked' : ''} /><span class="sky-slider"></span></label></div>
        <div class="flex items-center justify-between"><span>تفعيل العملات</span><label class="sky-switch"><input type="checkbox" id="g-curr" ${g.currenciesEnabled !== false ? 'checked' : ''} /><span class="sky-slider"></span></label></div>
        <div class="flex items-center justify-between"><span>شريط معلومات العملة وعدد الحسابات</span><label class="sky-switch"><input type="checkbox" id="g-info" ${g.showInfoBar !== false ? 'checked' : ''} /><span class="sky-slider"></span></label></div>

        <div class="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
          <div class="flex items-center justify-between gap-2"><span>عبارة (مدين)</span><input id="g-deb" value="${escHtml(g.debitLabel)}" class="dm-field w-36 h-9 text-center font-bold" /></div>
          <div class="flex items-center justify-between gap-2"><span>عبارة (دائن)</span><input id="g-crd" value="${escHtml(g.creditLabel)}" class="dm-field w-36 h-9 text-center font-bold" /></div>
          <div class="pt-1 font-bold text-center text-slate-500 text-[11px]">العملية الافتراضية عند الإضافة</div>
          <div class="flex items-center justify-around text-xs font-bold pt-0.5">
            <label class="flex items-center gap-1.5 cursor-pointer"><input type="radio" name="g-def" value="ALAYNA" ${g.defaultOp === 'ALAYNA' ? 'checked' : ''} class="check-sky" /><span>عليه</span></label>
            <label class="flex items-center gap-1.5 cursor-pointer"><input type="radio" name="g-def" value="LANA" ${g.defaultOp === 'LANA' ? 'checked' : ''} class="check-sky" /><span>له</span></label>
            <label class="flex items-center gap-1.5 cursor-pointer"><input type="radio" name="g-def" value="LAST" ${g.defaultOp === 'LAST' ? 'checked' : ''} class="check-sky" /><span>آخر عملية</span></label>
          </div>
        </div>
      </div>

      <!-- Section 5: Reports & Yearly Archive -->
      <div class="dm-panel p-3.5 space-y-2.5">
        <h3 class="dm-head text-xs mb-1">📊 التقارير والأرشيف السنوي</h3>
        <button type="button" onclick="openReportsModal()" class="dm-btn-soft w-full h-10 text-xs cursor-pointer flex items-center justify-between px-3">
          <span>📊 التقارير والكشوفات المطبوعة (PDF / Excel)</span><span class="text-slate-400">›</span>
        </button>
        <button type="button" onclick="openYearlyArchiveModal()" class="dm-btn-soft w-full h-10 text-xs cursor-pointer flex items-center justify-between px-3">
          <span>📅 الإغلاق السنوي للحسابات وترحيل الأرصدة</span><span class="text-slate-400">›</span>
        </button>
      </div>

      </details>

      <!-- Save Button -->
      <button type="button" onclick="saveGeneral()" class="dm-btn w-full h-12 text-sm cursor-pointer">حفظ جميع الإعدادات 💾</button>
    `;
    if (typeof window.renderPinSettingsCard === 'function') window.renderPinSettingsCard();
    if (typeof window.renderBiometricSettingsCard === 'function') window.renderBiometricSettingsCard();
    if (window.PA_LIC_GATE && typeof window.PA_LIC_GATE.renderCard === 'function') window.PA_LIC_GATE.renderCard();
    if (typeof window.refreshDriveEmailBadge === 'function') window.refreshDriveEmailBadge();
  } else if (kind === 'MESSAGES') {
    title.textContent = 'إعدادات الرسائل التلقائية';
    const m = db.messages;
    body.innerHTML = `
      <div class="dm-panel p-3.5 space-y-2.5">
        <h3 class="dm-head text-xs mb-1">قنوات الإرسال</h3>
        <label class="flex items-center justify-between cursor-pointer"><span>إرسال عند الضغط على زر الإرسال</span><input type="checkbox" id="m-clk" ${m.sendOnClick ? 'checked' : ''} class="check-sky" /></label>
        <label class="flex items-center justify-between cursor-pointer"><span>تلقائي رسائل نصية (الرصيد)</span><input type="checkbox" id="m-sb" ${m.autoSmsBal ? 'checked' : ''} class="check-sky" /></label>
        <label class="flex items-center justify-between cursor-pointer"><span>تلقائي رسائل نصية (مع التفاصيل)</span><input type="checkbox" id="m-sd" ${m.autoSmsDet ? 'checked' : ''} class="check-sky" /></label>
        <label class="flex items-center justify-between cursor-pointer"><span>تلقائي رسائل واتساب (الرصيد)</span><input type="checkbox" id="m-wb" ${m.autoWaBal ? 'checked' : ''} class="check-sky" /></label>
        <label class="flex items-center justify-between cursor-pointer"><span>تلقائي رسائل واتساب (مع التفاصيل)</span><input type="checkbox" id="m-wd" ${m.autoWaDet ? 'checked' : ''} class="check-sky" /></label>
      </div>
      <div class="dm-panel p-3.5 space-y-2">
        <h3 class="dm-head text-xs mb-1">قوالب النصوص</h3>
        <input id="m-intro" oninput="previewMessageTemplate()" value="${escHtml(m.intro)}" placeholder="المقدمة" class="dm-field w-full h-9" />
        <input id="m-brand" oninput="previewMessageTemplate()" value="${escHtml(m.brand)}" placeholder="الإسم التجاري" class="dm-field w-full h-9" />
        <input id="m-deb" oninput="previewMessageTemplate()" value="${escHtml(m.debitText)}" placeholder="مدين" class="dm-field w-full h-9" />
        <input id="m-crd" oninput="previewMessageTemplate()" value="${escHtml(m.creditText)}" placeholder="دائن" class="dm-field w-full h-9" />
        <input id="m-tdeb" value="${escHtml(m.totalDebit)}" placeholder="الإجمالي مدين" class="dm-field w-full h-9" />
        <input id="m-tcrd" value="${escHtml(m.totalCredit)}" placeholder="الإجمالي دائن" class="dm-field w-full h-9" />
        <input id="m-pn" value="${escHtml(m.payNoteDebit)}" placeholder="ملاحظة السداد مدين" class="dm-field w-full h-9" />
        <input id="m-sn" value="${escHtml(m.settleNote)}" placeholder="ملاحظة تصفية الحساب" class="dm-field w-full h-9" />
        <input id="m-dp" value="${escHtml(m.detailsPrefix)}" placeholder="إضافة للتفاصيل" class="dm-field w-full h-9" />
        <label class="flex items-center justify-between pt-1 cursor-pointer"><span>إظهار التاريخ</span><input type="checkbox" id="m-dt" ${m.showDate ? 'checked' : ''} class="check-sky" /></label>
        <div class="rounded-md bg-[#F3EFE6] dark:bg-[#161A18] border border-[#16324A]/25 p-3 text-[12px] leading-6">
          <div class="text-[11px] font-black text-[#16324A] dark:text-[#F6E7B8] mb-1">معاينة الرسالة</div>
          <div id="msg-preview" class="whitespace-pre-wrap"></div>
        </div>
        <button type="button" onclick="saveMessages()" class="dm-btn w-full h-10 cursor-pointer">حفظ إعدادات الرسائل</button>
      </div>
    `;
    previewMessageTemplate();
  } else if (kind === 'SORTING') {
    title.textContent = 'طرق ترتيب الحسابات والعمليات';
    body.innerHTML = `
      <div class="dm-panel p-3.5 space-y-3">
        <h3 class="font-black text-sm">ترتيب الحسابات</h3>
        <select id="sort-accounts" class="dm-field w-full font-bold">
          <option value="DEFAULT" ${db.sortMode === 'DEFAULT' ? 'selected' : ''}>الافتراضي</option>
          <option value="NAME" ${db.sortMode === 'NAME' ? 'selected' : ''}>حسب الاسم أبجدياً</option>
          <option value="BALANCE_DESC" ${db.sortMode === 'BALANCE_DESC' ? 'selected' : ''}>الأعلى رصيداً</option>
          <option value="BALANCE_ASC" ${db.sortMode === 'BALANCE_ASC' ? 'selected' : ''}>الأقل رصيداً</option>
          <option value="LATEST" ${db.sortMode === 'LATEST' ? 'selected' : ''}>الأحدث حركة</option>
          <option value="OLDEST" ${db.sortMode === 'OLDEST' ? 'selected' : ''}>الأقدم حركة</option>
        </select>
        <h3 class="font-black text-sm pt-2">ترتيب العمليات داخل كشف الحساب</h3>
        <select id="sort-transactions" class="dm-field w-full font-bold">
          <option value="DATE_ASC" ${(db.general.txSort || 'DATE_ASC') === 'DATE_ASC' ? 'selected' : ''}>التاريخ تصاعدياً</option>
          <option value="DATE_DESC" ${db.general.txSort === 'DATE_DESC' ? 'selected' : ''}>التاريخ تنازلياً</option>
          <option value="AMOUNT_DESC" ${db.general.txSort === 'AMOUNT_DESC' ? 'selected' : ''}>المبلغ الأكبر أولاً</option>
          <option value="AMOUNT_ASC" ${db.general.txSort === 'AMOUNT_ASC' ? 'selected' : ''}>المبلغ الأصغر أولاً</option>
        </select>
        <button type="button" onclick="saveSortSettings()" class="dm-btn w-full h-11">حفظ طرق الترتيب</button>
      </div>
      <div class="dm-panel p-3.5 space-y-2">
        <h3 class="font-black text-sm">ترتيب التصنيفات</h3>
        ${db.categories.map((c, idx) => `<div class="dm-row flex items-center gap-2 p-2">
          <span class="flex-1 min-w-0 truncate">${escHtml(c.name)}</span>
          <button type="button" onclick="moveCategory(${idx},-1)" ${idx === 0 ? 'disabled' : ''} class="dm-btn-soft w-11 h-11 disabled:opacity-30">↑</button>
          <button type="button" onclick="moveCategory(${idx},1)" ${idx === db.categories.length - 1 ? 'disabled' : ''} class="dm-btn-soft w-11 h-11 disabled:opacity-30">↓</button>
        </div>`).join('')}
      </div>
    `;
  } else if (kind === 'REMINDERS') {
    title.textContent = 'التذكيرات';
    if (fab) fab.classList.remove('hidden');
    const reminders = [...(db.reminders || [])].sort((a, b) => `${a.date || ''} ${a.time || ''}`.localeCompare(`${b.date || ''} ${b.time || ''}`));
    body.innerHTML = reminders.length ? reminders.map(r => {
      const person = db.persons.find(p => p.id === r.personId);
      const due = !r.done && `${r.date || ''} ${r.time || ''}` <= `${todayISO()} ${nowTime()}`;
      return `<article class="dm-panel p-3.5 border ${due ? 'border-amber-300 dark:border-amber-700' : 'border-slate-200 dark:border-slate-800'} space-y-2">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <div class="font-black">${escHtml(person?.name || 'حساب محذوف')}</div>
            <div class="text-[11px] font-bold ${due ? 'text-amber-700 dark:text-amber-300' : 'text-slate-500'}">${escHtml(formatArabicDate(r.date, true, r.time))}${due ? ' — مستحق' : ''}</div>
          </div>
          <span class="px-2 py-1 rounded-full text-[10px] font-black ${r.done ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}">${r.done ? 'مكتمل' : 'قادم'}</span>
        </div>
        <p class="text-xs font-bold leading-relaxed break-words">${escHtml(r.note)}</p>
        <div class="flex gap-2">
          <button type="button" onclick="toggleReminderDone('${escAttr(r.id)}')" class="flex-1 h-11 rounded-lg ${r.done ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'} font-black text-xs">${r.done ? 'إعادة فتح' : 'تم التنفيذ'}</button>
          <button type="button" onclick="deleteReminder('${escAttr(r.id)}')" class="h-11 px-4 rounded-lg bg-rose-100 text-rose-800 font-black text-xs">حذف</button>
        </div>
      </article>`;
    }).join('') : `<div class="dm-row p-6 text-center text-xs font-bold text-slate-400">لا توجد تذكيرات. اضغط + لإضافة تذكير.</div>`;
  } else if (kind === 'ABOUT') {
    title.textContent = 'حول التطبيق';
    body.innerHTML = `
      <div class="dm-panel p-5 text-center space-y-3">
        <img src="${APP_IDENTITY.mark}" alt="" class="w-20 h-20 mx-auto rounded-[18px]" />
        <h3 class="text-lg font-black">${APP_IDENTITY.name}</h3>
        <p class="text-[11px] font-bold text-[#1F6F86]">${APP_IDENTITY.tagline} · ${APP_IDENTITY.en}</p>
        <p class="text-xs font-bold text-slate-500 dark:text-slate-400">الإصدار ${APP_VERSION} — بدون إعلانات</p>
        <div class="border-t border-slate-100 dark:border-slate-800 pt-3 text-xs font-bold leading-7 text-slate-600 dark:text-slate-300">
          حسابات وتصنيفات وعملات متعددة<br>تحويل مرتبط بين الحسابات وتذكيرات<br>تقارير PDF وExcel ومشاركة واتساب<br>توقيع إلكتروني ونسخ احتياطي مشفّر<br>حماية PIN والبصمة ودعم العربية RTL
        </div>
        <p class="text-[11px] text-slate-400 leading-relaxed">تُحفظ بياناتك على جهازك. لا يتم إرسالها إلى أي خادم خارجي إلا عند استخدام المشاركة أو جوجل درايف باختيارك.</p>
        <div class="border-t border-[#16324A]/25 pt-3 leading-7 font-black text-[#16324A] dark:text-[#F6E7B8] space-y-1">
          <div>برمجة وتطوير: ${APP_AUTHOR.name}</div>
          <a href="https://wa.me/${APP_AUTHOR.phoneIntl}">واتساب ${APP_AUTHOR.phone}</a><br>
          <a href="mailto:${APP_AUTHOR.email}">${APP_AUTHOR.email}</a><br>
          <a href="tel:+${APP_AUTHOR.phoneIntl}">اتصال للدعم الفني</a>
        </div>
        <div class="grid grid-cols-2 gap-2 pt-1">
          <button type="button" onclick="shareAppText()" class="dm-btn h-10 text-xs cursor-pointer">شارك التطبيق</button>
          <button type="button" onclick="rateApp()" class="dm-btn-soft h-10 text-xs cursor-pointer">خمس نجوم</button>
        </div>
      </div>
    `;
  } else if (kind === 'BACKUP') {
    title.textContent = 'النسخ الاحتياطي والاستعادة';
    body.innerHTML = `
      <div class="dm-panel p-4 space-y-3 border-2 border-emerald-600/40">
        <h3 class="dm-head text-sm mb-1">☁️ Google Drive — الأهم</h3>
        <p class="text-[11px] text-slate-500 dark:text-slate-400">الحسابات والحركات على الجهاز تعمل بدون إنترنت. الاتصال مطلوب فقط عند الرفع إلى درايف.</p>
        <span id="drive-account-badge" dir="ltr" class="block text-[11px] font-bold text-[#16324A] dark:text-sky-400 truncate">لم يتم اختيار حساب</span>
        <input type="password" id="backup-password" placeholder="كلمة سر النسخة المشفّرة (اختياري للرفع السريع)" class="dm-field w-full h-10 font-bold" />
        <button type="button" onclick="if(window.pickGoogleAccountForDrive) pickGoogleAccountForDrive()" class="dm-btn-soft w-full h-10 cursor-pointer">اختيار / تغيير حساب Google</button>
        <button type="button" onclick="if(window.backupToDriveFromExit) backupToDriveFromExit(); else if(window.backupToDrive) backupToDrive()" class="dm-btn w-full h-12 cursor-pointer">☁️ رفع نسخة احتياطي إلى Google Drive</button>
        <button type="button" onclick="if(window.restoreFromDrive) restoreFromDrive()" class="dm-btn-soft w-full h-10 cursor-pointer">عرض / استعادة نسخ Drive</button>
        <div id="drive-backups-list" class="space-y-1.5 pt-1"></div>
      </div>
      <div class="dm-panel p-4 space-y-3">
        <h3 class="dm-head text-sm mb-1">🔐 النسخ المحلية المشفّرة</h3>
        <p class="text-[11px] text-slate-500 dark:text-slate-400">تُستخدم كلمة السر لتشفير النسخة وفك تشفيرها فقط (لا تُحفظ في التطبيق).</p>
        <label class="flex items-center gap-2 text-xs font-bold cursor-pointer"><input type="checkbox" id="backup-merge-mode" class="check-sky" /><span>دمج بيانات الملف مع البيانات الحالية بدلاً من الاستبدال</span></label>
        <div class="grid grid-cols-2 gap-2">
          <button type="button" onclick="if(window.exportEncryptedBackupJSON) exportEncryptedBackupJSON()" class="dm-btn h-10 cursor-pointer">تصدير نسخة مشفّرة</button>
          <button type="button" onclick="exportBackupJSON()" class="dm-btn-soft h-10 cursor-pointer">تصدير JSON سريع</button>
        </div>
        <div class="grid grid-cols-2 gap-2">
          <button type="button" onclick="triggerImportJSON()" class="dm-btn h-10 cursor-pointer">استيراد من ملف</button>
          <button type="button" onclick="if(window.restoreLastSnapshotBeforeRestore) restoreLastSnapshotBeforeRestore()" class="h-10 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-black cursor-pointer">تراجع لآخر نسخة</button>
        </div>
      </div>
      <div class="dm-panel p-4 space-y-3">
        <h3 class="dm-head text-sm mb-1">🗓️ الحفظ التلقائي اليومي</h3>
        <label class="flex items-center justify-between gap-2 text-xs font-bold cursor-pointer">
          <span>تفعيل الحفظ اليومي التلقائي</span>
          <input type="checkbox" id="daily-backup-toggle" class="check-sky" onchange="toggleDailyBackup(this.checked)" />
        </label>
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-bold text-slate-600 dark:text-slate-300">وقت الحفظ اليومي</span>
          <button type="button" onclick="openDailyTimeModal()" id="daily-backup-time-label" class="dm-btn-soft h-9 px-3 text-xs cursor-pointer">00:00</button>
        </div>
        <div class="grid grid-cols-2 gap-2">
          <button type="button" onclick="createLocalBackup('نسخة يدوية') && (renderBackupFilesList(), showToast('تم إنشاء نسخة احتياطية'))" class="dm-btn-soft h-10 text-xs cursor-pointer">حفظ نسخة الآن</button>
          <button type="button" onclick="openBackupFilesModal()" class="dm-btn-soft h-10 text-xs cursor-pointer">📂 النسخ المحفوظة</button>
        </div>
        <p class="text-[11px] text-slate-500 dark:text-slate-400">النسخة اليومية تُحفظ على الجهاز دائماً. الرفع إلى جوجل درايف يتم فقط إذا كان الإنترنت والحساب متوفرين.</p>
      </div>
    `;
    if (typeof window.refreshDriveEmailBadge === 'function') window.refreshDriveEmailBadge();
    syncDailyBackupUI();
  }

  screen.classList.remove('hidden');
}

function syncFingerprintToggle(checked) {
  const bioToggle = document.getElementById('bio-toggle');
  if (bioToggle) {
    bioToggle.checked = checked;
    bioToggle.dispatchEvent(new Event('change'));
  } else {
    db.general.fingerprint = checked;
    saveDB();
  }
}

function syncPasswordLockToggle(checked) {
  db.general.passwordLock = checked;
  saveDB();
  if (checked && !db.general.pinHash) {
    const pinInput = document.getElementById('pin-set-input');
    if (pinInput) pinInput.focus();
    showToast('عيّن رمز PIN من 4 أرقام بالأسفل لتفعيل القفل');
  } else if (typeof window.renderPinSettingsCard === 'function') {
    window.renderPinSettingsCard();
  }
}

function renameCategory(idx) {
  const cat = db.categories[idx];
  if (!cat) return;
  openQuickInput('تعديل اسم التصنيف', val => {
    if (val === cat.name) return;
    if (db.categories.some((c, i) => i !== idx && c.name === val)) {
      showToast('يوجد تصنيف بهذا الاسم مسبقاً', true);
      return;
    }
    const oldName = cat.name;
    cat.name = val;
    db.persons.forEach(p => { if (p.category === oldName) p.category = val; });
    if (db.activeCategory === oldName) db.activeCategory = val;
    saveDB();
    openSubScreen('CATEGORIES');
    renderAccountsList();
    showToast('تم تعديل اسم التصنيف');
  }, cat.name);
}

function deleteCategory(idx) {
  if (db.categories.length <= 1) {
    showToast('يجب الإبقاء على تصنيف واحد على الأقل', true);
    return;
  }
  const cat = db.categories[idx];
  if (!cat) return;
  const fallback = db.categories.find((_, i) => i !== idx);
  db.persons.forEach(p => { if (p.category === cat.name) p.category = fallback.name; });
  db.categories.splice(idx, 1);
  if (db.activeCategory === cat.name) db.activeCategory = fallback.name;
  saveDB();
  openSubScreen('CATEGORIES');
  renderAccountsList();
  showToast(`تم حذف التصنيف ونقل حساباته إلى «${fallback.name}»`);
}

function renameCurrency(idx) {
  const cur = db.currencies[idx];
  if (!cur) return;
  openQuickInput('تعديل اسم العملة', val => {
    if (val === cur.name) return;
    if (db.currencies.some((c, i) => i !== idx && c.name === val)) {
      showToast('هذه العملة موجودة مسبقاً', true);
      return;
    }
    const oldName = cur.name;
    cur.name = val;
    cur.symbol = val;
    db.transactions.forEach(t => { if (t.currency === oldName) t.currency = val; });
    if (db.currencyFilter === oldName) db.currencyFilter = val;
    saveDB();
    openSubScreen('CURRENCIES');
    renderAccountsList();
    showToast('تم تعديل العملة');
  }, cur.name);
}

function deleteCurrency(idx) {
  if (db.currencies.length <= 1) {
    showToast('يجب الإبقاء على عملة واحدة على الأقل', true);
    return;
  }
  const cur = db.currencies[idx];
  if (!cur) return;
  const used = db.transactions.some(t => t.currency === cur.name);
  if (used) {
    showToast('لا يمكن حذف عملة مرتبطة بعمليات مسجلة', true);
    return;
  }
  db.currencies.splice(idx, 1);
  if (db.currencyFilter === cur.name) db.currencyFilter = db.currencies[0].name;
  saveDB();
  openSubScreen('CURRENCIES');
  renderAccountsList();
  showToast('تم حذف العملة');
}

function closeSubScreen() {
  if (document.getElementById('p-ar')) saveProfile(true);
  if (subScreenHistory.length > 0) {
    const prevKind = subScreenHistory.pop();
    activeSubKind = null;
    openSubScreen(prevKind);
    return true;
  }
  document.getElementById('screen-sub')?.classList.add('hidden');
  activeSubKind = null;
  subScreenHistory = [];
  return false;
}

function saveSortSettings() {
  const accountSort = document.getElementById('sort-accounts')?.value;
  const txSort = document.getElementById('sort-transactions')?.value;
  if (accountSort) db.sortMode = accountSort;
  if (txSort) db.general.txSort = txSort;
  saveDB();
  syncSortModeLabel();
  renderAccountsList();
  if (activeLedgerPersonId) renderLedgerScreen(activeLedgerPersonId);
  showToast('تم حفظ طرق الترتيب');
}

function moveCategory(idx, direction) {
  const target = idx + direction;
  if (target < 0 || target >= db.categories.length) return;
  const [cat] = db.categories.splice(idx, 1);
  db.categories.splice(target, 0, cat);
  saveDB();
  renderCategoryStrip();
  openSubScreen('SORTING');
}

function handleSubFab() {
  if (activeSubKind === 'CATEGORIES') {
    openQuickInput('إضافة تصنيف جديد', val => {
      if (!db.categories.some(c => c.name === val)) {
        db.categories.push({ name: val, enabled: true, color: CAT_PALETTE[db.categories.length % CAT_PALETTE.length] });
        saveDB();
        openSubScreen('CATEGORIES');
        renderCategoryStrip();
        showToast('تمت إضافة التصنيف');
      } else {
        showToast('التصنيف موجود مسبقاً', true);
      }
    });
  } else if (activeSubKind === 'REMINDERS') {
    openReminderModal();
  } else if (activeSubKind === 'CURRENCIES') {
    openQuickInput('إضافة عملة جديدة', val => {
      if (!db.currencies.some(c => c.name === val)) {
        db.currencies.push({ name: val, symbol: val });
        saveDB();
        openSubScreen('CURRENCIES');
        renderCurrencyFilterBar();
        showToast('تمت إضافة العملة');
      } else {
        showToast('العملة موجودة مسبقاً', true);
      }
    });
  }
}

function openQuickInput(title, cb, initialValue = '', isPassword = false) {
  quickInputCb = cb;
  const tEl = document.getElementById('quick-input-title');
  const fEl = document.getElementById('quick-input-field');
  if (tEl) tEl.textContent = title;
  if (fEl) {
    fEl.type = isPassword ? 'password' : 'text';
    fEl.value = initialValue || '';
  }

  const m = document.getElementById('modal-quick-input');
  if (m) {
    m.classList.remove('hidden');
    m.classList.add('flex');
    setTimeout(() => { if (fEl) fEl.focus(); }, 60);
  }
}

function closeQuickInput() {
  const fEl = document.getElementById('quick-input-field');
  if (fEl) fEl.type = 'text';
  const m = document.getElementById('modal-quick-input');
  if (m) {
    m.classList.add('hidden');
    m.classList.remove('flex');
  }
}

function confirmQuickInput() {
  const fEl = document.getElementById('quick-input-field');
  const v = fEl ? fEl.value.trim() : '';
  const cb = quickInputCb;
  closeQuickInput();
  if (v && cb) cb(v);
}

function handleLogoUpload(e) {
  const f = e.target.files?.[0];
  if (!f) return;
  const r = new FileReader();
  r.onload = ev => {
    db.profile.logo = ev.target.result;
    saveDB();
    openSubScreen('PROFILE');
    showToast('تم تحديث الشعار');
  };
  r.readAsDataURL(f);
}

function handleStampUpload(e) {
  const f = e.target.files?.[0];
  if (!f) return;
  const r = new FileReader();
  r.onload = ev => {
    db.profile.stampImage = ev.target.result;
    db.profile.stamp = true;
    saveDB();
    openSubScreen('PROFILE');
    showToast('تم تحديث الختم الرسمي');
  };
  r.readAsDataURL(f);
}

function deleteStamp() {
  db.profile.stampImage = '';
  saveDB();
  openSubScreen('PROFILE');
  showToast('تم حذف الختم الرسمي');
}

function saveProfile(silent) {
  const pAr = document.getElementById('p-ar');
  const pEn = document.getElementById('p-en');
  const pAdAr = document.getElementById('p-ad-ar');
  const pAdEn = document.getElementById('p-ad-en');
  const pPh = document.getElementById('p-ph');
  const pEm = document.getElementById('p-em');
  const pSig = document.getElementById('p-sig');
  const pStp = document.getElementById('p-stp');
  if (!pAr && !pEn && !pAdAr && !pPh) return;

  if (pAr) db.profile.nameAr = pAr.value.trim();
  if (pEn) db.profile.nameEn = pEn.value.trim();
  if (pAdAr) db.profile.addrAr = pAdAr.value.trim();
  if (pAdEn) db.profile.addrEn = pAdEn.value.trim();
  if (pPh) db.profile.phone = pPh.value.trim();
  if (pEm) db.profile.email = pEm.value.trim();
  if (pSig) db.profile.signature = pSig.checked;
  if (pStp) db.profile.stamp = pStp.checked;

  saveDB();
  updateDrawerBadges();
  if (!silent) showToast('تم حفظ البيانات الشخصية');
}

function saveGeneral() {
  const gDrive = document.getElementById('g-drive');
  const gFp = document.getElementById('g-fp');
  const gPw = document.getElementById('g-pw');
  const gPin = document.getElementById('g-pin');
  const gWords = document.getElementById('g-words');
  const gCeil = document.getElementById('g-ceil');
  const gSnd = document.getElementById('g-snd');
  const gTime = document.getElementById('g-time');
  const gCurr = document.getElementById('g-curr');
  const gInfo = document.getElementById('g-info');
  const gSync = document.getElementById('g-sync');
  const gDeb = document.getElementById('g-deb');
  const gCrd = document.getElementById('g-crd');

  if (gDrive) db.general.driveEmail = gDrive.value.trim();
  if (gFp) db.general.fingerprint = gFp.checked;
  if (gPw) db.general.passwordLock = gPw.checked;
  if (gPin) db.general.pinSearchList = gPin.checked;
  if (gWords) db.general.amountInWords = gWords.checked;
  if (gCeil) db.general.accountCeiling = gCeil.checked;
  if (gSnd) db.general.soundAlert = gSnd.checked;
  if (gTime) db.general.showTime = gTime.checked;
  if (gCurr) db.general.currenciesEnabled = gCurr.checked;
  if (gInfo) db.general.showInfoBar = gInfo.checked;
  if (gSync) db.general.driveSyncEnabled = gSync.checked;
  db.general.driveSyncMode = document.querySelector('input[name="g-sync-mode"]:checked')?.value || 'DAILY';
  if (gDeb) db.general.debitLabel = gDeb.value.trim() || 'عليه';
  if (gCrd) db.general.creditLabel = gCrd.value.trim() || 'له';

  db.general.defaultOp = document.querySelector('input[name="g-def"]:checked')?.value || 'ALAYNA';

  saveDB();
  renderAccountsList();
  showToast('تم حفظ الإعدادات العامة');
}

function previewMessageTemplate() {
  const box = document.getElementById('msg-preview');
  if (!box) return;
  const intro = document.getElementById('m-intro')?.value || 'تحية طيبة';
  const brand = document.getElementById('m-brand')?.value || 'دفتر محترف سوريا';
  const debit = document.getElementById('m-deb')?.value || 'عليكم';
  box.textContent = `${intro} *${brand}* إلى أحمد:\n${debit} 16,814,200 ل.س`;
}

function saveMessages() {
  const mClk = document.getElementById('m-clk');
  const mSb = document.getElementById('m-sb');
  const mSd = document.getElementById('m-sd');
  const mWb = document.getElementById('m-wb');
  const mWd = document.getElementById('m-wd');
  const mIntro = document.getElementById('m-intro');
  const mBrand = document.getElementById('m-brand');
  const mDeb = document.getElementById('m-deb');
  const mCrd = document.getElementById('m-crd');
  const mTdeb = document.getElementById('m-tdeb');
  const mTcrd = document.getElementById('m-tcrd');
  const mPn = document.getElementById('m-pn');
  const mSn = document.getElementById('m-sn');
  const mDp = document.getElementById('m-dp');
  const mDt = document.getElementById('m-dt');

  if (mClk) db.messages.sendOnClick = mClk.checked;
  if (mSb) db.messages.autoSmsBal = mSb.checked;
  if (mSd) db.messages.autoSmsDet = mSd.checked;
  if (mWb) db.messages.autoWaBal = mWb.checked;
  if (mWd) db.messages.autoWaDet = mWd.checked;
  if (mIntro) db.messages.intro = mIntro.value.trim();
  if (mBrand) db.messages.brand = mBrand.value.trim();
  if (mDeb) db.messages.debitText = mDeb.value.trim();
  if (mCrd) db.messages.creditText = mCrd.value.trim();
  if (mTdeb) db.messages.totalDebit = mTdeb.value.trim();
  if (mTcrd) db.messages.totalCredit = mTcrd.value.trim();
  if (mPn) db.messages.payNoteDebit = mPn.value.trim();
  if (mSn) db.messages.settleNote = mSn.value.trim();
  if (mDp) db.messages.detailsPrefix = mDp.value.trim();
  if (mDt) db.messages.showDate = mDt.checked;

  saveDB();
  showToast('تم حفظ إعدادات الرسائل');
}

function mergeBackupData(data) {
  const mergeRecords = (current, incoming, keyOf) => {
    const map = new Map();
    (Array.isArray(current) ? current : []).forEach(item => map.set(keyOf(item), item));
    (Array.isArray(incoming) ? incoming : []).forEach(item => map.set(keyOf(item), item));
    return [...map.values()];
  };
  const transactionKey = t => t.id || [t.personId, t.date, t.time, t.direction, t.currency, t.amount, t.details].join('|');
  db.categories = mergeRecords(db.categories, data.categories, c => c.name);
  db.currencies = mergeRecords(db.currencies, data.currencies, c => c.name);
  db.persons = mergeRecords(db.persons, data.persons, p => p.id || `${p.name}|${p.phone || ''}`);
  db.transactions = mergeRecords(db.transactions, data.transactions, transactionKey);
  db.reminders = mergeRecords(db.reminders, data.reminders, r => r.id || `${r.personId}|${r.date}|${r.time}|${r.note}`);
  (data.persons || []).forEach(p => {
    if (p.category && !db.categories.some(c => c.name === p.category)) db.categories.push({ name: p.category, enabled: true });
  });
  if (data.profile) {
    ['logo', 'signatureImage', 'stampImage'].forEach(key => {
      if (!db.profile[key] && data.profile[key]) db.profile[key] = data.profile[key];
    });
  }
  if (!db.categories.some(c => c.name === db.activeCategory)) db.activeCategory = db.categories[0]?.name || 'الكل';
  if (!db.currencies.some(c => c.name === db.currencyFilter)) db.currencyFilter = db.currencies[0]?.name || 'محلي';
  saveDB();
  syncNativeReminders();
  renderCategoryStrip();
  renderCurrencyFilterBar();
  renderAccountsList();
  updateDrawerBadges();
}

// JSON Backup & Restore
function exportBackupJSON() {
  const content = JSON.stringify(db, null, 2);
  const fname = `dafter-muhtarif-syria-${todayISO()}.json`;
  if (window.AndroidNative && typeof AndroidNative.shareBackupFile === 'function') {
    try {
      AndroidNative.shareBackupFile(fname, content);
      showToast('جاري مشاركة النسخة الاحتياطية...');
      return;
    } catch (e) {}
  }
  const blob = new Blob([content], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = fname;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(a.href);
  showToast('تم تصدير النسخة الاحتياطية JSON');
}

function triggerImportJSON() {
  const i = document.getElementById('json-import-file');
  if (i) {
    i.value = '';
    i.click();
  }
}

function handleImportJSON(e) {
  const f = e.target.files?.[0];
  if (!f) return;
  const r = new FileReader();
  r.onload = async ev => {
    try {
      const parsed = JSON.parse(ev.target.result);
      if (!parsed || typeof parsed !== 'object') throw new Error('ملف غير صالح');

      // إذا كان الملف مشفّراً بواسطة backup-pro.js
      if (window.isEncryptedBackupEnvelope && window.isEncryptedBackupEnvelope(parsed)) {
        const pwField = document.getElementById('backup-password');
        const pw = pwField ? pwField.value : '';
        if (pw) {
          await window.decryptAndApplyBackupEnvelope(parsed, pw);
        } else {
          openQuickInput('أدخل كلمة سر النسخة الاحتياطية المشفّرة', async (enteredPw) => {
            try {
              await window.decryptAndApplyBackupEnvelope(parsed, enteredPw);
            } catch (decErr) {
              showToast((decErr && decErr.message) || 'كلمة السر غير صحيحة', true);
            }
          }, '', true);
        }
        e.target.value = '';
        return;
      }

      if (!Array.isArray(parsed.persons) && !Array.isArray(parsed.transactions)) {
        throw new Error('الملف لا يحتوي على بيانات حسابات صالحة');
      }
      try { localStorage.setItem('dm_pre_restore_snapshot_v1', JSON.stringify(db)); } catch (snapErr) {}
      if (document.getElementById('backup-merge-mode')?.checked) {
        mergeBackupData(parsed);
        showToast('تم دمج بيانات الملف مع الحسابات الحالية');
        e.target.value = '';
        return;
      }
      const defaults = JSON.parse(JSON.stringify(DEFAULT_DB));
      db = {
        ...defaults,
        ...parsed,
        profile: { ...defaults.profile, ...(parsed.profile || {}) },
        general: { ...defaults.general, ...(parsed.general || {}) },
        messages: { ...defaults.messages, ...(parsed.messages || {}) }
      };
      if (!Array.isArray(db.categories) || !db.categories.length) db.categories = defaults.categories;
      ensureDefaultCategory(db);
      pruneDemoSeedCategories(db);
      if (!Array.isArray(db.currencies) || !db.currencies.length) db.currencies = defaults.currencies;
      if (!Array.isArray(db.persons)) db.persons = [];
      if (!Array.isArray(db.transactions)) db.transactions = [];
      if (!Array.isArray(db.reminders)) db.reminders = [];
      if (!db.profile.signatureImage) db.profile.signatureImage = '';
      if (!db.profile.stampImage) db.profile.stampImage = '';
      if (!['DATE_ASC', 'DATE_DESC', 'AMOUNT_DESC', 'AMOUNT_ASC'].includes(db.general.txSort)) db.general.txSort = 'DATE_ASC';
      if (!db.activeCategory) db.activeCategory = db.categories[0]?.name || 'الكل';
      if (!db.currencyFilter) db.currencyFilter = db.currencies[0]?.name || 'محلي';
      if (!db.sortMode) db.sortMode = 'DEFAULT';
      saveDB();
      syncNativeReminders();
      renderAccountsList();
      showToast('تم استرجاع النسخة الاحتياطية بنجاح');
    } catch (err) {
      showToast('خطأ في استيراد الملف: ' + (err.message || 'صيغة JSON غير صالحة'), true);
    }
    e.target.value = '';
  };
  r.readAsText(f);
}

// ======================================================
// نوافذ التحديث / التقييم / تطبيقاتنا على المتجر
// ======================================================
const PLAY_STORE_APP_URL = 'https://play.google.com/store/apps/details?id=com.mhtrfsyria.daftar';
const PLAY_STORE_DEV_URL = 'https://play.google.com/store/apps/dev?id=7084046104358887576';

function openUpdateDialog() {
  const m = document.getElementById('modal-app-update');
  if (m) { m.classList.remove('hidden'); m.classList.add('flex'); }
}

function closeUpdateDialog() {
  const m = document.getElementById('modal-app-update');
  if (m) { m.classList.add('hidden'); m.classList.remove('flex'); }
}

function goToPlayStore() {
  closeUpdateDialog();
  openExternal(PLAY_STORE_APP_URL);
}

function rateApp() {
  const el = document.getElementById('modal-rate');
  if (el) { el.classList.remove('hidden'); el.classList.add('flex'); }
  else openExternal(PLAY_STORE_APP_URL);
}

function openOurApps() {
  openExternal(PLAY_STORE_DEV_URL);
}

// ======================================================
// سجل النسخ المحلي (الاسترجاع المتقدّم) + الحفظ اليومي التلقائي
// ======================================================
const BACKUP_HISTORY_KEY = 'dm_backup_history_v1';
const BACKUP_HISTORY_LIMIT = 10;

function readBackupHistory() {
  try {
    const raw = localStorage.getItem(BACKUP_HISTORY_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch (e) { return []; }
}

/* يحفظ القائمة مع تقليص أقدم النسخ عند تجاوز حجم التخزين المتاح */
function writeBackupHistory(list) {
  let items = Array.isArray(list) ? list.slice() : [];
  while (items.length) {
    try {
      localStorage.setItem(BACKUP_HISTORY_KEY, JSON.stringify(items));
      return items.length;
    } catch (e) {
      items.pop();
    }
  }
  try { localStorage.removeItem(BACKUP_HISTORY_KEY); } catch (e) {}
  return 0;
}

function formatBytes(n) {
  const b = Number(n) || 0;
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(2)} MB`;
}

/* ينشئ لقطة من البيانات الحالية ويضيفها إلى سجل النسخ المحلي */
function createLocalBackup(label) {
  const data = JSON.parse(JSON.stringify(db));
  let size = 0;
  try { size = new Blob([JSON.stringify(data)]).size; } catch (e) { size = JSON.stringify(data).length; }
  const now = new Date();
  const entry = {
    id: `bk-${now.getTime()}`,
    name: `${label || 'نسخة احتياطية'} — ${todayISO()}`,
    ts: now.toISOString(),
    size,
    data
  };
  const list = readBackupHistory();
  list.unshift(entry);
  writeBackupHistory(list.slice(0, BACKUP_HISTORY_LIMIT));
  return entry;
}

/* يولّد تاريخ/وقت عربي مقروء من طابع زمني ISO كامل */
function formatBackupStamp(iso) {
  const s = String(iso || '');
  const date = s.slice(0, 10);
  const time = s.slice(11, 16);
  return formatArabicDate(date, true, time) || date;
}

/* يطبّق كائن قاعدة بيانات مسترجع مع إعادة تهيئة الحقول الناقصة */
function applyRestoredDbObject(parsed) {
  const defaults = JSON.parse(JSON.stringify(DEFAULT_DB));
  db = {
    ...defaults,
    ...parsed,
    profile: { ...defaults.profile, ...(parsed.profile || {}) },
    general: { ...defaults.general, ...(parsed.general || {}) },
    messages: { ...defaults.messages, ...(parsed.messages || {}) }
  };
  if (!Array.isArray(db.categories) || !db.categories.length) db.categories = defaults.categories;
  ensureDefaultCategory(db);
  pruneDemoSeedCategories(db);
  if (!Array.isArray(db.currencies) || !db.currencies.length) db.currencies = defaults.currencies;
  if (!Array.isArray(db.persons)) db.persons = [];
  if (!Array.isArray(db.transactions)) db.transactions = [];
  if (!Array.isArray(db.reminders)) db.reminders = [];
  if (!db.profile.signatureImage) db.profile.signatureImage = '';
  if (!db.profile.stampImage) db.profile.stampImage = '';
  if (!['DATE_ASC', 'DATE_DESC', 'AMOUNT_DESC', 'AMOUNT_ASC'].includes(db.general.txSort)) db.general.txSort = 'DATE_ASC';
  if (!db.activeCategory) db.activeCategory = db.categories[0]?.name || 'الكل';
  if (!db.currencyFilter) db.currencyFilter = db.currencies[0]?.name || 'محلي';
  if (!db.sortMode) db.sortMode = 'DEFAULT';
  saveDB();
  syncNativeReminders();
  updateDrawerBadges();
  renderAccountsList();
}

function openBackupFilesModal() {
  const el = document.getElementById('modal-backup-files');
  if (!el) return;
  const search = document.getElementById('backup-files-search');
  if (search) search.value = '';
  renderBackupFilesList();
  el.classList.remove('hidden');
  el.classList.add('flex');
}

function closeBackupFilesModal() {
  const el = document.getElementById('modal-backup-files');
  if (el) { el.classList.add('hidden'); el.classList.remove('flex'); }
}

function renderBackupFilesList() {
  const host = document.getElementById('backup-files-list');
  if (!host) return;
  const q = (document.getElementById('backup-files-search')?.value || '').trim().toLowerCase();
  let items = readBackupHistory();
  if (q) items = items.filter(it => String(it.name || '').toLowerCase().includes(q) || String(it.ts || '').includes(q));
  if (!items.length) {
    host.innerHTML = '<p class="text-xs text-slate-500 dark:text-slate-400 text-center py-4">لا توجد نسخ محفوظة على الجهاز</p>';
    return;
  }
  host.innerHTML = items.map(it => `
    <div class="dm-row flex items-center gap-2 p-2">
      <div class="min-w-0 flex-1">
        <p class="text-xs font-black truncate text-slate-800 dark:text-slate-100">${escHtml(it.name)}</p>
        <p class="text-[11px] text-slate-500 dark:text-slate-400">${escHtml(formatBackupStamp(it.ts))}</p>
      </div>
      <span class="text-[10px] text-slate-400 shrink-0">${escHtml(formatBytes(it.size))}</span>
      <button type="button" onclick="openRestorePersonModal('${escAttr(it.id)}')" title="استعادة حساب" class="h-8 px-2 rounded-lg bg-sky-50 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300 text-[10px] font-black cursor-pointer">حساب</button>
      <button type="button" onclick="restoreBackupById('${escAttr(it.id)}')" title="استرجاع" class="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 font-black cursor-pointer">↺</button>
      <button type="button" onclick="deleteBackupById('${escAttr(it.id)}')" title="حذف" class="w-8 h-8 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400 font-black cursor-pointer">🗑</button>
    </div>`).join('');
}

function restoreBackupById(id) {
  const item = readBackupHistory().find(x => x.id === id);
  if (!item || !item.data) { showToast('لم يتم العثور على النسخة', true); return; }
  try { localStorage.setItem('dm_pre_restore_snapshot_v1', JSON.stringify(db)); } catch (e) {}
  applyRestoredDbObject(item.data);
  closeBackupFilesModal();
  showToast('تم استرجاع النسخة المحفوظة بنجاح');
}

let pendingRestoreBackupId = '';

function openRestorePersonModal(id) {
  const item = readBackupHistory().find(x => x.id === id);
  if (!item || !item.data) { showToast('لم يتم العثور على النسخة', true); return; }
  pendingRestoreBackupId = id;
  const host = document.getElementById('restore-person-list');
  const people = Array.isArray(item.data.persons) ? item.data.persons : [];
  if (host) {
    host.innerHTML = people.length
      ? people.map(p => `
        <button type="button" onclick="restorePersonFromBackup('${escAttr(id)}','${escAttr(p.id)}')" class="dm-row w-full text-right p-2 cursor-pointer">
          <p class="text-xs font-black truncate">${escHtml(p.name || 'بدون اسم')}</p>
          <p class="text-[11px] text-slate-500">${escHtml(p.phone || '')}</p>
        </button>`).join('')
      : '<p class="text-xs text-slate-500 text-center py-3">لا توجد حسابات في هذه النسخة</p>';
  }
  const el = document.getElementById('modal-restore-person');
  if (el) { el.classList.remove('hidden'); el.classList.add('flex'); }
}

function closeRestorePersonModal() {
  const el = document.getElementById('modal-restore-person');
  if (el) { el.classList.add('hidden'); el.classList.remove('flex'); }
  pendingRestoreBackupId = '';
}

function restorePersonFromBackup(backupId, personId) {
  const item = readBackupHistory().find(x => x.id === backupId);
  if (!item || !item.data) { showToast('لم يتم العثور على النسخة', true); return; }
  const srcPerson = (item.data.persons || []).find(p => p.id === personId);
  if (!srcPerson) { showToast('الحساب غير موجود في النسخة', true); return; }
  const srcTxs = (item.data.transactions || []).filter(t => t.personId === personId);
  const existing = db.persons.find(p => p.id === srcPerson.id) || db.persons.find(p => p.name === srcPerson.name);
  if (existing) {
    const keepId = existing.id;
    Object.assign(existing, { ...srcPerson, id: keepId });
    const have = new Set(db.transactions.filter(t => t.personId === keepId).map(t => t.id));
    srcTxs.forEach(t => {
      if (have.has(t.id)) return;
      db.transactions.push({ ...t, personId: keepId });
    });
  } else {
    db.persons.unshift({ ...srcPerson });
    srcTxs.forEach(t => db.transactions.push({ ...t }));
  }
  saveDB();
  renderAccountsList();
  closeRestorePersonModal();
  showToast(`تم استعادة حساب «${srcPerson.name}»`);
}

function deleteBackupById(id) {
  writeBackupHistory(readBackupHistory().filter(x => x.id !== id));
  renderBackupFilesList();
  showToast('تم حذف النسخة');
}

function syncDailyBackupUI() {
  const toggle = document.getElementById('daily-backup-toggle');
  if (toggle) toggle.checked = !!db.general.dailyBackupEnabled;
  const label = document.getElementById('daily-backup-time-label');
  if (label) label.textContent = db.general.dailyBackupTime || '00:00';
}

function toggleDailyBackup(checked) {
  db.general.dailyBackupEnabled = !!checked;
  if (checked && !db.general.dailyBackupTime) db.general.dailyBackupTime = '00:00';
  saveDB();
  syncDailyBackupUI();
  showToast(checked ? 'تم تفعيل الحفظ اليومي التلقائي' : 'تم إيقاف الحفظ اليومي التلقائي');
  if (checked) checkDailyBackup();
}

function openDailyTimeModal() {
  const el = document.getElementById('daily-backup-time-input');
  if (el) el.value = db.general.dailyBackupTime || '00:00';
  const m = document.getElementById('modal-daily-time');
  if (m) { m.classList.remove('hidden'); m.classList.add('flex'); }
}

function closeDailyTimeModal() {
  const m = document.getElementById('modal-daily-time');
  if (m) { m.classList.add('hidden'); m.classList.remove('flex'); }
}

function setDailyBackupTime(v) {
  const el = document.getElementById('daily-backup-time-input');
  if (el) el.value = v;
}

function saveDailyBackupTime() {
  const el = document.getElementById('daily-backup-time-input');
  const v = (el && el.value) || '00:00';
  db.general.dailyBackupTime = v;
  saveDB();
  syncDailyBackupUI();
  closeDailyTimeModal();
  showToast(`تم حفظ وقت الحفظ اليومي: ${v}`);
  checkDailyBackup();
}

/* رفع نسخة غير مشفّرة إلى Drive تلقائياً (إن كان الحساب متصلاً) */
function uploadDailyBackupToDrive() {
  const email = (db.general && db.general.driveEmail) || '';
  if (!email || !db.general.driveSyncEnabled) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  if (!(window.AndroidNative && typeof AndroidNative.uploadToDrive === 'function')) return;
  try {
    const stamp = db.general.driveSyncMode === 'MONTHLY' ? todayISO().slice(0, 7) : todayISO();
    AndroidNative.uploadToDrive(email, `Daftar_Auto_${stamp}.json`, JSON.stringify(db));
  } catch (e) {}
}

/* ينفّذ الحفظ اليومي التلقائي إن حان وقته ولم يُنفَّذ اليوم بعد */
function checkDailyBackup() {
  const g = db.general || {};
  if (!g.dailyBackupEnabled) return;
  const today = todayISO();
  if (g.lastDailyBackup === today) return;
  const time = g.dailyBackupTime || '00:00';
  const parts = String(time).split(':').map(n => parseInt(n, 10));
  const h = Number.isFinite(parts[0]) ? parts[0] : 0;
  const m = Number.isFinite(parts[1]) ? parts[1] : 0;
  const now = new Date();
  const scheduled = new Date(now);
  scheduled.setHours(h, m, 0, 0);
  if (now < scheduled) return;
  const entry = createLocalBackup('نسخة يومية تلقائية');
  g.lastDailyBackup = today;
  saveDB();
  uploadDailyBackupToDrive();
  showToast(`تم إنشاء نسخة الحفظ اليومي (${formatBytes(entry.size)})`);
}

function checkWeeklyBackupRemind() {
  const g = db.general || {};
  const today = todayISO();
  const last = String(g.lastBackupRemind || '');
  if (last === today) return;
  const lastDate = last ? new Date(last + 'T00:00:00') : null;
  const now = new Date();
  const due = !lastDate || ((now - lastDate) / 86400000) >= 7;
  if (!due) return;
  const history = typeof readBackupHistory === 'function' ? readBackupHistory() : [];
  if (history.length) {
    const latest = history[0]?.ts ? new Date(history[0].ts) : null;
    if (latest && ((now - latest) / 86400000) < 7) {
      g.lastBackupRemind = today;
      saveDB();
      return;
    }
  }
  g.lastBackupRemind = today;
  saveDB();
  showToast('مرّ أسبوع بدون نسخة احتياطية — احفظ نسخة من القائمة');
}

function checkOpportunisticBackup() {
  const g = db.general || {};
  const today = todayISO();
  if (g.lastOpportunisticBackup === today) return;
  const online = typeof navigator !== 'undefined' && navigator.onLine;
  const run = () => {
    if (g.lastOpportunisticBackup === todayISO()) return;
    createLocalBackup('نسخة تلقائية — إنترنت');
    g.lastOpportunisticBackup = todayISO();
    g.lastBackupRemind = todayISO();
    saveDB();
  };
  if (navigator.getBattery) {
    navigator.getBattery().then(b => {
      if ((b.charging && online) || online) run();
    }).catch(() => { if (online) run(); });
    return;
  }
  if (online) run();
}

// Hardware Back Button Handler for Android
window.handleAndroidBack = function () {
  const lockScreen = document.getElementById('pin-lock-screen');
  if (lockScreen && !lockScreen.classList.contains('hidden')) {
    return true;
  }
  const calcModal = document.getElementById('modal-calc');
  if (calcModal && !calcModal.classList.contains('hidden')) {
    closeCalcPad(); return true;
  }
  const licDlg = document.querySelector('.pa-lic-dlg');
  if (licDlg) { licDlg.remove(); return true; }

  const drawer = document.getElementById('nav-drawer');
  if (drawer && !drawer.classList.contains('hidden')) { closeDrawer(); return true; }
  const dailyTimeModal = document.getElementById('modal-daily-time');
  if (dailyTimeModal && !dailyTimeModal.classList.contains('hidden')) { closeDailyTimeModal(); return true; }
  const rateModal = document.getElementById('modal-rate');
  if (rateModal && !rateModal.classList.contains('hidden')) { closeRateModal(); return true; }
  const mergeModal = document.getElementById('modal-merge');
  if (mergeModal && !mergeModal.classList.contains('hidden')) { closeMergeDuplicatesModal(); return true; }
  const quickPay = document.getElementById('modal-quick-pay');
  if (quickPay && !quickPay.classList.contains('hidden')) { closeQuickPay(); return true; }
  if (batchKashfMode) { toggleBatchKashfMode(false); return true; }
  const restorePersonModal = document.getElementById('modal-restore-person');
  if (restorePersonModal && !restorePersonModal.classList.contains('hidden')) { closeRestorePersonModal(); return true; }
  const backupFilesModal = document.getElementById('modal-backup-files');
  if (backupFilesModal && !backupFilesModal.classList.contains('hidden')) { closeBackupFilesModal(); return true; }
  const appUpdateModal = document.getElementById('modal-app-update');
  if (appUpdateModal && !appUpdateModal.classList.contains('hidden')) { closeUpdateDialog(); return true; }
  const sendChoice = document.getElementById('modal-send-choice');
  if (sendChoice && !sendChoice.classList.contains('hidden')) { closeSendChoiceModal(); return true; }
  const signatureModal = document.getElementById('modal-signature');
  if (signatureModal && !signatureModal.classList.contains('hidden')) { closeSignatureModal(); return true; }
  const transferModal = document.getElementById('modal-transfer');
  if (transferModal && !transferModal.classList.contains('hidden')) { closeTransferModal(); return true; }
  const reminderModal = document.getElementById('modal-reminder');
  if (reminderModal && !reminderModal.classList.contains('hidden')) { closeReminderModal(); return true; }

  const quickModal = document.getElementById('modal-quick-input');
  if (quickModal && !quickModal.classList.contains('hidden')) {
    closeQuickInput(); return true;
  }
  const personActions = document.getElementById('modal-person-actions');
  if (personActions && !personActions.classList.contains('hidden')) {
    closePersonActionsMenu(); return true;
  }
  const editPersonModal = document.getElementById('modal-edit-person');
  if (editPersonModal && !editPersonModal.classList.contains('hidden')) {
    closeEditPersonModal(); return true;
  }
  const catPicker = document.getElementById('modal-cat-picker');
  if (catPicker && !catPicker.classList.contains('hidden')) {
    closeCategoryPickerModal(); return true;
  }
  const exitModal = document.getElementById('modal-exit');
  if (exitModal && !exitModal.classList.contains('hidden')) {
    closeExitModal(); return true;
  }
  const addModal = document.getElementById('modal-add-tx');
  if (addModal && !addModal.classList.contains('hidden')) {
    closeAddTxModal(); return true;
  }
  const reportsModal = document.getElementById('modal-reports');
  if (reportsModal && !reportsModal.classList.contains('hidden')) {
    closeReportsModal(); return true;
  }
  const overflow = document.getElementById('overflow-backdrop');
  if (overflow && !overflow.classList.contains('hidden')) {
    closeOverflowMenu(); return true;
  }
  const preview = document.getElementById('modal-ledger-preview');
  if (preview && !preview.classList.contains('hidden')) {
    closeLedgerPreview(); return true;
  }
  const ledgerScreen = document.getElementById('screen-ledger');
  if (ledgerScreen && !ledgerScreen.classList.contains('hidden')) {
    closeLedgerScreen(); return true;
  }
  const subScreen = document.getElementById('screen-sub');
  if (subScreen && !subScreen.classList.contains('hidden')) {
    closeSubScreen(); return true;
  }

  openExitModal();
  return true;
};

// ======================================================
// الإغلاق السنوي للحسابات (محافظاً على فصل العملات)
// ======================================================
function openYearlyArchiveModal() {
  if (window.PA_LIC_GATE && !window.PA_LIC_GATE.canMutate()) { window.PA_LIC_GATE.onBlocked(); return; }
  const year = new Date().getFullYear() - 1;
  openQuickInput(`إغلاق سنوي: أدخل السنة للأرشفة (مثل ${year})`, (inputYear) => {
    const y = parseInt(inputYear, 10);
    if (!Number.isInteger(y) || y < 2000 || y > new Date().getFullYear()) {
      showToast('سنة غير صالحة', true);
      return;
    }
    const cutoffDate = `${y}-12-31`;
    let archivedAccountsCount = 0;

    db.persons.forEach(p => {
      const oldTxs = db.transactions.filter(t => t.personId === p.id && t.date <= cutoffDate);
      if (!oldTxs.length) return;

      const byCurrency = {};
      oldTxs.forEach(t => {
        const c = t.currency || 'محلي';
        if (!byCurrency[c]) byCurrency[c] = 0;
        byCurrency[c] += t.direction === 'LANA' ? Number(t.amount || 0) : -Number(t.amount || 0);
      });

      db.transactions = db.transactions.filter(t => !(t.personId === p.id && t.date <= cutoffDate));

      let hadCarry = false;
      Object.entries(byCurrency).forEach(([cur, netBalance], i) => {
        if (Math.abs(netBalance) > 0) {
          hadCarry = true;
          db.transactions.push({
            id: `t-archive-${p.id}-${y}-${i}`,
            personId: p.id,
            direction: netBalance < 0 ? 'ALAYNA' : 'LANA',
            currency: cur,
            amount: Math.abs(netBalance),
            date: `${y + 1}-01-01`,
            time: '00:00',
            details: `رصيد مرحّل من سنة ${y}`
          });
        }
      });
      if (hadCarry) archivedAccountsCount++;
    });

    saveDB();
    renderAccountsList();
    if (activeLedgerPersonId) renderLedgerScreen(activeLedgerPersonId);
    showToast(`تم إغلاق سنة ${y} بنجاح — رُحِّل ${archivedAccountsCount} حساب`);
  });
}

// ======================================================
// Android Native Error Handler
// ======================================================
window.onAndroidNativeError = function (message) {
  showToast(message || 'حدث خطأ في العملية', true);
};

window.onAndroidPdfError = function (message) {
  showToast(message || 'تعذر إنشاء ملف PDF', true);
};

// ======================================================
// Category Swipe Gestures (Smooth Horizontal Swipe Left / Right)
// ======================================================
function enabledCategoryNames() {
  return ['الكل', ...db.categories.filter(c => c.enabled !== false).map(c => c.name)];
}

function categoryDisplayName(name) {
  return name === 'الكل' ? 'كل الحسابات' : (name || '');
}

function paintCatSwipeHint(opts) {
  const hint = document.getElementById('cat-swipe-hint');
  if (!hint) return;
  const kicker = hint.querySelector('.cat-swipe-hint-kicker');
  const nameEl = hint.querySelector('.cat-swipe-hint-name');
  const idxEl = hint.querySelector('.cat-swipe-hint-idx');
  if (kicker) kicker.textContent = opts.edge ? 'نهاية التصنيفات' : (opts.goingNext ? 'التصنيف التالي' : 'التصنيف السابق');
  if (nameEl) nameEl.textContent = opts.label || '';
  if (idxEl) idxEl.textContent = opts.indexText || '';
  hint.classList.toggle('is-on', !!opts.on);
  hint.classList.toggle('is-next', !!opts.goingNext && !opts.edge);
  hint.classList.toggle('is-prev', !opts.goingNext && !opts.edge);
  hint.classList.toggle('is-edge', !!opts.edge);
  hint.classList.toggle('is-commit', !!opts.commit);
}

function hideCatSwipeHint() {
  const hint = document.getElementById('cat-swipe-hint');
  if (!hint) return;
  hint.classList.remove('is-on', 'is-next', 'is-prev', 'is-edge', 'is-commit');
}

function pulseHeaderCategory(name) {
  const title = document.getElementById('header-cat-title');
  if (!title) return;
  title.textContent = categoryDisplayName(name);
  title.classList.remove('cat-title-flip');
  void title.offsetWidth;
  title.classList.add('cat-title-flip');
}

function catSwipeHaptic(ms) {
  try {
    if (navigator.vibrate) navigator.vibrate(ms || 14);
  } catch (e) {}
}

function initCategorySwipeGestures() {
  const el = document.getElementById('accounts-list');
  const wrap = document.getElementById('home-list-wrap') || el;
  if (!el) return;

  let startX = 0, startY = 0;
  let isSwiping = false;
  let isHorizontal = false;
  let currentDeltaX = 0;
  let switching = false;
  let hinted = false;

  const resetList = (animate) => {
    wrap.classList.remove('is-cat-swiping', 'is-next', 'is-prev');
    el.style.transition = animate
      ? 'transform 0.28s cubic-bezier(0.175, 0.885, 0.32, 1.275), opacity 0.22s ease-out'
      : 'none';
    el.style.transform = 'translateX(0) rotate(0deg)';
    el.style.opacity = '1';
  };

  el.addEventListener('touchstart', (e) => {
    if (switching || e.touches.length !== 1) return;
    if (e.target.closest('.acct-swipe .acct-face button, a, input, select, textarea')) return;
    startX = e.touches[0].clientX;
    startY = e.touches[0].clientY;
    isSwiping = true;
    isHorizontal = false;
    currentDeltaX = 0;
    hinted = false;
    el.style.transition = 'none';
  }, { passive: true });

  el.addEventListener('touchmove', (e) => {
    if (!isSwiping || switching || !e.touches.length) return;
    const deltaX = e.touches[0].clientX - startX;
    const deltaY = e.touches[0].clientY - startY;

    if (!isHorizontal) {
      if (Math.abs(deltaX) > 12 && Math.abs(deltaX) > Math.abs(deltaY) * 1.25) {
        isHorizontal = true;
      } else if (Math.abs(deltaY) > 12) {
        isSwiping = false;
        hideCatSwipeHint();
        resetList(false);
        return;
      }
    }

    if (!isHorizontal) return;

    const cats = enabledCategoryNames();
    const currentIdx = Math.max(0, cats.indexOf(db.activeCategory));
    const goingNext = deltaX < 0;
    const atEdge = (goingNext && currentIdx >= cats.length - 1) || (!goingNext && currentIdx <= 0);
    const moveX = atEdge ? deltaX * 0.22 : deltaX * 0.72;
    currentDeltaX = deltaX;

    wrap.classList.add('is-cat-swiping');
    wrap.classList.toggle('is-next', goingNext && !atEdge);
    wrap.classList.toggle('is-prev', !goingNext && !atEdge);

    el.style.transform = `translateX(${moveX}px) rotate(${moveX * 0.012}deg)`;
    el.style.opacity = `${Math.max(0.62, 1 - Math.abs(moveX) / 520)}`;

    const targetIdx = atEdge ? currentIdx : (goingNext ? currentIdx + 1 : currentIdx - 1);
    const progress = Math.min(1, Math.abs(deltaX) / 90);
    paintCatSwipeHint({
      on: progress > 0.12,
      goingNext,
      edge: atEdge,
      label: atEdge
        ? (goingNext ? 'آخر تصنيف' : 'أول تصنيف')
        : categoryDisplayName(cats[targetIdx]),
      indexText: `${targetIdx + 1} / ${cats.length}`,
      commit: Math.abs(deltaX) > 56 && !atEdge
    });
    if (!hinted && progress > 0.35 && !atEdge) {
      hinted = true;
      catSwipeHaptic(10);
    }
  }, { passive: true });

  const finishSwipe = () => {
    if (!isSwiping) return;
    isSwiping = false;
    if (!isHorizontal) {
      hideCatSwipeHint();
      return;
    }

    const cats = enabledCategoryNames();
    const currentIdx = Math.max(0, cats.indexOf(db.activeCategory));
    const goingNext = currentDeltaX < 0;
    const canCommit = Math.abs(currentDeltaX) > 52
      && ((goingNext && currentIdx < cats.length - 1) || (!goingNext && currentIdx > 0));

    if (!canCommit) {
      hideCatSwipeHint();
      resetList(true);
      return;
    }

    const targetIdx = goingNext ? currentIdx + 1 : currentIdx - 1;
    const targetCat = cats[targetIdx];
    switching = true;
    paintCatSwipeHint({
      on: true,
      goingNext,
      label: categoryDisplayName(targetCat),
      indexText: `${targetIdx + 1} / ${cats.length}`,
      commit: true
    });
    catSwipeHaptic(18);
    pulseHeaderCategory(targetCat);

    const exitX = goingNext ? -110 : 110;
    const enterX = goingNext ? 70 : -70;
    el.style.transition = 'transform 0.16s ease-out, opacity 0.16s ease-out';
    el.style.transform = `translateX(${exitX}px) rotate(${goingNext ? -2.4 : 2.4}deg)`;
    el.style.opacity = '0.28';

    setTimeout(() => {
      selectCategory(targetCat);
      el.style.transition = 'none';
      el.style.transform = `translateX(${enterX}px) rotate(${goingNext ? 1.6 : -1.6}deg)`;
      el.style.opacity = '0.35';
      requestAnimationFrame(() => {
        el.style.transition = 'transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.24s ease-out';
        el.style.transform = 'translateX(0) rotate(0deg)';
        el.style.opacity = '1';
      });
      setTimeout(() => {
        hideCatSwipeHint();
        wrap.classList.remove('is-cat-swiping', 'is-next', 'is-prev');
        switching = false;
      }, 280);
    }, 150);
  };

  el.addEventListener('touchend', finishSwipe, { passive: true });
  el.addEventListener('touchcancel', finishSwipe, { passive: true });
}

document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('input[name="tx-dir"]').forEach((el) => {
    el.addEventListener('change', syncTxDirSwitch);
  });
  initTheme();
  syncSortModeLabel();
  syncBalanceViewLabel();
  setCurrencyFilter(db.currencyFilter || 'محلي');
  initCategorySwipeGestures();
  updateDrawerBadges();
  syncNativeReminders();
  if (db.general.pinSearchList) {
    document.getElementById('main-search-panel')?.classList.remove('hidden');
    document.getElementById('search-bar-wrap')?.classList.remove('hidden');
  }
  applyBalancesHidden();
  setTimeout(checkDueReminders, 1200);
  setTimeout(checkDailyBackup, 1500);
  setTimeout(checkWeeklyBackupRemind, 2200);
  setTimeout(checkOpportunisticBackup, 2800);

  const splash = document.getElementById('splash-screen');
  if (splash) {
    setTimeout(() => {
      splash.style.transition = 'opacity .3s ease';
      splash.style.opacity = '0';
      setTimeout(() => { splash.style.display = 'none'; }, 320);
    }, 1100);
  }
});

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    updateDrawerBadges();
    syncNativeReminders();
    checkDueReminders();
    checkDailyBackup();
    checkWeeklyBackupRemind();
    checkOpportunisticBackup();
  }
});

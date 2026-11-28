// =========================================================
// DAFTAR MUHTARIF SYRIA - PRODUCTION ENGINE (OFFLINE)
// =========================================================

const DB_KEY = 'daftar_muhtarif_syria_pro_v2';
const THEME_KEY = 'daftar_muhtarif_syria_pro_theme';

const DEFAULT_DB = {
  activeCategory: 'حسابات العالية',
  currencyFilter: 'محلي',
  sortMode: 'DEFAULT',
  categories: [
    { name: 'حسابات العالية', enabled: true },
    { name: 'عبدالله الرأفت', enabled: true },
    { name: 'حسابات جاسم', enabled: true },
    { name: 'حسابات نمر', enabled: true },
    { name: 'شبكات وتوزيع بطاقات', enabled: true }
  ],
  currencies: [
    { name: 'محلي', symbol: 'محلي' },
    { name: 'أجنبي', symbol: '$' }
  ],
  profile: {
    logo: '',
    nameAr: 'شبكة الزين اللاسلكية — دفتر محترف سوريا',
    nameEn: 'ALZAIN WIFI',
    addrAr: 'جاسم وما حولها',
    addrEn: 'Jasem',
    phone: '0952575089',
    email: 'ALZAIN NET',
    signature: true,
    stamp: true
  },
  general: {
    driveEmail: 'basel.alkabor@gmail.com',
    fingerprint: true,
    passwordLock: true,
    pinSearchList: true,
    amountInWords: true,
    accountCeiling: false,
    soundAlert: true,
    showTime: true,
    debitLabel: 'عليه',
    creditLabel: 'له',
    defaultOp: 'ALAYNA'
  },
  messages: {
    sendOnClick: true,
    autoSmsBal: false,
    autoSmsDet: false,
    autoWaBal: false,
    autoWaDet: false,
    intro: 'إشعار من',
    brand: 'دفتر محترف سوريا',
    debitText: 'عليك مبلغ وقدره',
    creditText: 'لك مبلغ وقدره',
    totalDebit: 'الإجمالي عليك',
    totalCredit: 'الإجمالي لك',
    payNoteDebit: '',
    settleNote: '',
    detailsPrefix: 'مقابل',
    showDate: true
  },
  persons: [
    { id: 'p1', name: 'قاسم حفتل', category: 'حسابات العالية', phone: '0991001122', ceiling: 0 },
    { id: 'p2', name: 'الشبلي', category: 'حسابات العالية', phone: '0991001123', ceiling: 500000 },
    { id: 'p3', name: 'نور جراد', category: 'حسابات العالية', phone: '0991001126', ceiling: 1000000 },
    { id: 'p4', name: 'ايمن شيشاني', category: 'حسابات العالية', phone: '0991001127', ceiling: 0 },
    { id: 'p5', name: 'عبدالله الخلدون', category: 'عبدالله الرأفت', phone: '0991001140', ceiling: 0 },
    { id: 'p6', name: 'ayoop18', category: 'عبدالله الرأفت', phone: '0991001141', ceiling: 0 },
    { id: 'p7', name: 'مؤسسة الشام للطاقة', category: 'حسابات جاسم', phone: '0944223344', ceiling: 0 }
  ],
  transactions: [
    { id: 't1', personId: 'p1', direction: 'ALAYNA', currency: 'محلي', amount: 150000, date: '2026-11-20', time: '10:15', details: 'اشتراك شهري' },
    { id: 't2', personId: 'p2', direction: 'ALAYNA', currency: 'محلي', amount: 300000, date: '2026-11-21', time: '11:30', details: 'تمديد خط شبكة' },
    { id: 't3', personId: 'p3', direction: 'ALAYNA', currency: 'محلي', amount: 1340000, date: '2026-11-25', time: '14:05', details: 'حساب بطاقات متراكم' },
    { id: 't4', personId: 'p4', direction: 'ALAYNA', currency: 'محلي', amount: 1969000, date: '2026-11-26', time: '16:40', details: 'تجهيزات راوترات' },
    { id: 't5', personId: 'p5', direction: 'ALAYNA', currency: 'محلي', amount: 240000, date: '2026-11-27', time: '09:20', details: 'دفعة اشتراك' },
    { id: 't6', personId: 'p6', direction: 'ALAYNA', currency: 'محلي', amount: 360000, date: '2026-11-28', time: '12:10', details: 'بطاقات نت' },
    { id: 't7', personId: 'p7', direction: 'LANA', currency: 'أجنبي', amount: 450, date: '2026-11-28', time: '18:00', details: 'بطارية ليثيوم بالدولار' }
  ]
};

let db = loadDB();
let activeSubKind = null;
let activeLedgerPersonId = null;
let quickInputCb = null;

function loadDB() {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (!raw) return JSON.parse(JSON.stringify(DEFAULT_DB));
    const parsed = JSON.parse(raw);
    return {
      ...JSON.parse(JSON.stringify(DEFAULT_DB)),
      ...parsed,
      profile: { ...DEFAULT_DB.profile, ...(parsed.profile || {}) },
      general: { ...DEFAULT_DB.general, ...(parsed.general || {}) },
      messages: { ...DEFAULT_DB.messages, ...(parsed.messages || {}) }
    };
  } catch (e) {
    return JSON.parse(JSON.stringify(DEFAULT_DB));
  }
}

function saveDB() {
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(db));
  } catch (e) {}
}

function fmtNum(n) {
  return Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });
}

function todayISO() {
  return new Date().toISOString().split('T')[0];
}

function nowTime() {
  const d = new Date();
  return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}

function showToast(msg, isError = false) {
  const el = document.getElementById('toast');
  const textEl = document.getElementById('toast-text');
  if (!el || !textEl) return;
  textEl.textContent = msg;
  el.className = `fixed top-14 left-1/2 -translate-x-1/2 z-[200] px-4 py-2.5 rounded-xl text-white text-xs font-bold shadow-2xl border whitespace-nowrap no-print transition-all duration-300 ${isError ? 'bg-rose-900 border-rose-700' : 'bg-slate-900 border-slate-700'}`;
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
    let parts = [];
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
  let res = [];
  if (millions > 0) res.push(millions === 1 ? 'مليون' : millions === 2 ? 'مليونان' : convertBelow1000(millions) + ' مليون');
  if (thousands > 0) res.push(thousands === 1 ? 'ألف' : thousands === 2 ? 'ألفان' : convertBelow1000(thousands) + ' ألف');
  if (rest > 0) res.push(convertBelow1000(rest));
  return res.join(' و') + ' فقط لا غير';
}

function updateLiveTafqeet() {
  const box = document.getElementById('live-tafqeet');
  const amountEl = document.getElementById('tx-amount');
  if (!box || !amountEl) return;

  const val = parseFloat(amountEl.value || '0');
  if (!db.general.amountInWords || !val || val <= 0) {
    box.classList.add('hidden');
    return;
  }
  box.textContent = numberToArabicWords(val);
  box.classList.remove('hidden');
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
function getPersonNet(personId, currFilter = 'محلي') {
  let net = 0;
  for (const tx of db.transactions) {
    if (tx.personId === personId && (currFilter === 'الكل' || tx.currency === currFilter)) {
      net += tx.direction === 'LANA' ? Number(tx.amount || 0) : -Number(tx.amount || 0);
    }
  }
  return net;
}

function getPersonTxCount(personId) {
  return db.transactions.filter(t => t.personId === personId).length;
}

// Category Switching
function renderCategoryStrip() {
  const strip = document.getElementById('category-strip');
  if (!strip) return;
  const cats = ['الكل', ...db.categories.filter(c => c.enabled).map(c => c.name)];
  strip.innerHTML = cats.map(c => {
    const active = db.activeCategory === c;
    return `<button type="button" onclick="selectCategory('${c.replace(/'/g, "\\'")}')" class="px-3 py-1 rounded-full shrink-0 cursor-pointer transition ${active ? 'bg-white text-[#0284C7] font-black shadow-xs' : 'bg-white/15 text-white hover:bg-white/25'}">${c}</button>`;
  }).join('');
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
      <button type="button" onclick="selectCategory('${c.replace(/'/g, "\\'")}'); closeCategoryPickerModal()" class="w-full px-3.5 py-2.5 rounded-xl flex items-center justify-between cursor-pointer ${active ? 'bg-sky-50 dark:bg-sky-950/60 text-[#0284C7] dark:text-sky-400 border border-sky-200 dark:border-sky-800' : 'bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800'}">
        <span>${c}</span>
        <span class="px-2 py-0.5 rounded-full bg-[#0EA5E9] text-white text-[11px] tabular-nums">${cnt}</span>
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

function setCurrencyFilter(curr) {
  db.currencyFilter = curr;
  saveDB();
  ['محلي', 'أجنبي', 'الكل'].forEach(c => {
    const btn = document.getElementById(`curr-btn-${c}`);
    if (btn) {
      btn.className = c === curr
        ? 'px-2.5 py-1 rounded-md bg-[#0EA5E9] text-white cursor-pointer'
        : 'px-2.5 py-1 rounded-md text-slate-600 dark:text-slate-300 cursor-pointer';
    }
  });
  renderAccountsList();
}

function toggleSearchBar() {
  const wrap = document.getElementById('search-bar-wrap');
  if (!wrap) return;
  wrap.classList.toggle('hidden');
  if (!wrap.classList.contains('hidden')) {
    const input = document.getElementById('main-search-input');
    if (input) setTimeout(() => input.focus(), 100);
  }
}

function toggleOverflowMenu() {
  document.getElementById('overflow-backdrop')?.classList.toggle('hidden');
}

function closeOverflowMenu() {
  document.getElementById('overflow-backdrop')?.classList.add('hidden');
}

function cycleSortAccounts() {
  db.sortMode = db.sortMode === 'DEFAULT' ? 'NAME' : db.sortMode === 'NAME' ? 'BALANCE' : 'DEFAULT';
  const lbl = db.sortMode === 'NAME' ? 'الاسم' : db.sortMode === 'BALANCE' ? 'الأعلى رصيداً' : 'الافتراضي';
  const labelEl = document.getElementById('sort-mode-label');
  if (labelEl) labelEl.textContent = lbl;
  saveDB();
  renderAccountsList();
  showToast(`ترتيب الحسابات: ${lbl}`);
}

// Render Main Accounts List & Bottom Summary
function renderAccountsList() {
  const titleEl = document.getElementById('header-cat-title');
  if (titleEl) titleEl.textContent = db.activeCategory;
  renderCategoryStrip();

  const q = (document.getElementById('main-search-input')?.value || '').trim().toLowerCase();
  let list = db.persons.filter(p => {
    if (db.activeCategory !== 'الكل' && p.category !== db.activeCategory) return false;
    if (!q) return true;
    const nameHit = p.name.toLowerCase().includes(q);
    const phoneHit = (p.phone || '').includes(q);
    const txHit = db.transactions.some(t => t.personId === p.id && (t.details || '').toLowerCase().includes(q));
    return nameHit || phoneHit || txHit;
  });

  if (db.sortMode === 'NAME') list.sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  else if (db.sortMode === 'BALANCE') list.sort((a, b) => Math.abs(getPersonNet(b.id, db.currencyFilter)) - Math.abs(getPersonNet(a.id, db.currencyFilter)));

  const countBadge = document.getElementById('accounts-count-badge');
  if (countBadge) countBadge.textContent = `(${list.length})`;

  const container = document.getElementById('accounts-list');
  if (!container) return;

  let totalDebit = 0;
  let totalCredit = 0;

  if (!list.length) {
    container.innerHTML = `<div class="bg-white dark:bg-slate-900 rounded-xl p-6 text-center text-xs font-bold text-slate-400 shadow-xs">لا توجد حسابات في «${db.activeCategory}»</div>`;
  } else {
    container.innerHTML = list.map(p => {
      const net = getPersonNet(p.id, db.currencyFilter);
      if (net < 0) totalDebit += Math.abs(net);
      if (net > 0) totalCredit += net;

      const isCredit = net > 0;
      const cnt = getPersonTxCount(p.id);
      const ceilingExceeded = p.ceiling > 0 && Math.abs(net) > p.ceiling;
      const currSuffix = db.currencyFilter === 'أجنبي' ? ' $' : '';

      return `
        <div class="bg-white dark:bg-[#0F172A] rounded-xl px-3 py-2.5 shadow-xs border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2.5">
          <!-- Far Right: Blue Document-Plus + Count Badge -->
          <div class="flex flex-col items-center shrink-0">
            <button type="button" onclick="openAddTxModal('${p.id}')" aria-label="إضافة حركة" class="active:scale-95 transition cursor-pointer">
              <svg class="w-7 h-8" viewBox="0 0 32 36" fill="none">
                <path d="M4 3C4 1.89543 4.89543 1 6 1H19L27 9V30C27 31.1046 26.1046 32 25 32H6C4.89543 32 4 31.1046 4 30V3Z" fill="#0284C7"/>
                <path d="M19 1L27 9H21C19.8954 9 19 8.10457 19 7V1Z" fill="#7DD3FC"/>
                <circle cx="25" cy="27" r="6" fill="#0284C7" stroke="#FFFFFF" stroke-width="1.6"/>
                <path d="M25 24.5V29.5M22.5 27H27.5" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round"/>
              </svg>
            </button>
            <span class="mt-0.5 min-w-[20px] h-5 px-1.5 rounded bg-[#0EA5E9] text-white text-[11px] font-black tabular-nums flex items-center justify-center">${cnt}</span>
          </div>

          <!-- Center: Account Name, Balance & Ceiling Alert -->
          <div onclick="openLedgerScreen('${p.id}')" class="flex-1 min-w-0 text-right cursor-pointer">
            <div class="flex items-center gap-1.5">
              <span class="text-[15px] font-bold text-slate-900 dark:text-white truncate">${p.name}</span>
              ${ceilingExceeded ? `<span class="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] font-black shrink-0">تجاوز السقف</span>` : ''}
            </div>
            <div class="mt-1 text-[15px] font-black text-slate-900 dark:text-slate-100 tabular-nums" dir="ltr">${fmtNum(Math.abs(net))}${currSuffix}</div>
          </div>

          <!-- Far Left: Red/Green Chevron Square -->
          <button type="button" onclick="openLedgerScreen('${p.id}')" class="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0 cursor-pointer">
            <span class="w-6 h-6 rounded ${isCredit ? 'bg-[#15803D]' : 'bg-[#B91C1C]'} text-white flex items-center justify-center font-black text-xs">
              ${isCredit ? '⌃' : '⌄'}
            </span>
          </button>
        </div>
      `;
    }).join('');
  }

  const debitLbl = db.general.debitLabel || 'عليه';
  const creditLbl = db.general.creditLabel || 'له';
  const netTotal = totalCredit - totalDebit;
  const sideLbl = netTotal < 0 ? debitLbl : netTotal > 0 ? creditLbl : '';
  const currName = db.currencyFilter === 'أجنبي' ? '$' : 'محلي';

  const bDebit = document.getElementById('bottom-debit-total');
  const bCredit = document.getElementById('bottom-credit-total');
  const bNet = document.getElementById('bottom-net-total');

  if (bDebit) bDebit.textContent = `${debitLbl}: ${fmtNum(totalDebit)}`;
  if (bCredit) bCredit.textContent = `${creditLbl}: ${fmtNum(totalCredit)}`;
  if (bNet) bNet.textContent = `الرصيد ${sideLbl} : ${fmtNum(Math.abs(netTotal))} ${currName}`;
}

// Drawer
function openDrawer() { document.getElementById('drawer-backdrop')?.classList.remove('hidden'); }
function closeDrawer() { document.getElementById('drawer-backdrop')?.classList.add('hidden'); }

// Add / Edit Transaction Modal
function openAddTxModal(personId = '', editTxId = '') {
  const person = personId ? db.persons.find(p => p.id === personId) : null;
  const editTx = editTxId ? db.transactions.find(t => t.id === editTxId) : null;

  const titleEl = document.getElementById('add-modal-title');
  if (titleEl) {
    titleEl.textContent = editTx ? 'تعديل عملية' : person ? `إضافة حركة — ${person.name}` : 'إضافة حساب جديد';
  }

  document.getElementById('tx-edit-id').value = editTx ? editTx.id : '';
  document.getElementById('tx-name').value = person ? person.name : '';
  document.getElementById('tx-amount').value = editTx ? editTx.amount : '';
  document.getElementById('tx-date').value = editTx ? editTx.date : todayISO();
  document.getElementById('tx-details').value = editTx ? editTx.details : '';
  document.getElementById('tx-phone').value = person ? (person.phone || '') : '';
  document.getElementById('tx-ceiling').value = person && person.ceiling ? person.ceiling : '';
  document.getElementById('tx-ceiling-wrap')?.classList.toggle('hidden', !db.general.accountCeiling);

  const currSel = document.getElementById('tx-currency');
  if (currSel) {
    currSel.innerHTML = db.currencies.map(c => `<option value="${c.name}">${c.name}</option>`).join('');
    currSel.value = editTx ? editTx.currency : (db.currencyFilter === 'أجنبي' ? 'أجنبي' : 'محلي');
  }

  const dLbl = document.getElementById('tx-dir-debit-lbl');
  const cLbl = document.getElementById('tx-dir-credit-lbl');
  if (dLbl) dLbl.textContent = db.general.debitLabel || 'عليه';
  if (cLbl) cLbl.textContent = db.general.creditLabel || 'له';

  const defaultDir = editTx ? editTx.direction : (db.general.defaultOp === 'LANA' ? 'LANA' : 'ALAYNA');
  const radioTarget = document.getElementById(defaultDir === 'LANA' ? 'tx-dir-credit' : 'tx-dir-debit');
  if (radioTarget) radioTarget.checked = true;

  document.getElementById('calc-pad')?.classList.add('hidden');
  updateLiveTafqeet();

  const m = document.getElementById('modal-add-tx');
  if (m) {
    m.classList.remove('hidden');
    m.classList.add('flex');
  }
}

function closeAddTxModal() {
  const m = document.getElementById('modal-add-tx');
  if (m) {
    m.classList.add('hidden');
    m.classList.remove('flex');
  }
}

function toggleCalcPad() {
  document.getElementById('calc-pad')?.classList.toggle('hidden');
}

function calcKey(k) {
  const inp = document.getElementById('tx-amount');
  if (!inp) return;
  if (k === 'C') { inp.value = ''; updateLiveTafqeet(); return; }
  if (k === '=') {
    try {
      const clean = String(inp.value || '0').replace(/[^0-9+\-*/.]/g, '');
      const res = Function('"use strict";return(' + clean + ')')();
      if (Number.isFinite(res)) inp.value = res;
    } catch (e) {}
    updateLiveTafqeet();
    return;
  }
  inp.value = (inp.value || '') + k;
  updateLiveTafqeet();
}

function handleSaveTx(e) {
  e.preventDefault();
  if (window.PA_LIC_GATE && !window.PA_LIC_GATE.canMutate()) { window.PA_LIC_GATE.onBlocked(); return; }

  const editId = document.getElementById('tx-edit-id').value;
  const name = document.getElementById('tx-name').value.trim();
  const amount = parseFloat(document.getElementById('tx-amount').value || '0');
  const currency = document.getElementById('tx-currency').value || 'محلي';
  const date = document.getElementById('tx-date').value || todayISO();
  const details = document.getElementById('tx-details').value.trim() || 'حركة مالية';
  const phone = document.getElementById('tx-phone').value.trim();
  const ceiling = parseFloat(document.getElementById('tx-ceiling').value || '0') || 0;
  const direction = document.querySelector('input[name="tx-dir"]:checked')?.value || 'ALAYNA';

  if (!name || !Number.isFinite(amount) || amount <= 0) {
    showToast('يرجى إدخال الاسم والمبلغ بشكل صحيح', true);
    return;
  }

  const targetCat = db.activeCategory === 'الكل' ? (db.categories[0]?.name || 'عام') : db.activeCategory;
  let person = db.persons.find(p => p.name === name);
  if (!person) {
    person = { id: 'p-' + Date.now(), name, category: targetCat, phone, ceiling };
    db.persons.unshift(person);
  } else {
    if (phone) person.phone = phone;
    if (ceiling > 0) person.ceiling = ceiling;
  }

  if (editId) {
    const idx = db.transactions.findIndex(t => t.id === editId);
    if (idx !== -1) {
      db.transactions[idx] = { ...db.transactions[idx], personId: person.id, direction, currency, amount, date, details };
    }
    showToast('تم تعديل العملية بنجاح');
  } else {
    db.transactions.push({
      id: 't-' + Date.now(),
      personId: person.id,
      direction,
      currency,
      amount,
      date,
      time: nowTime(),
      details
    });
    showToast('تم حفظ العملية بنجاح');
  }

  saveDB();
  closeAddTxModal();
  renderAccountsList();
  if (activeLedgerPersonId === person.id) renderLedgerScreen(person.id);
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
  closeExitModal();
  if (window.AndroidNative && typeof AndroidNative.exitApp === 'function') {
    AndroidNative.exitApp();
  } else {
    showToast('تم حفظ النسخة الاحتياطية بنجاح');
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

function runReport(mode) {
  const rows = db.persons
    .filter(p => db.activeCategory === 'الكل' || p.category === db.activeCategory)
    .map(p => ({ name: p.name, net: getPersonNet(p.id, db.currencyFilter), cnt: getPersonTxCount(p.id) }));

  if (mode === 'EXCEL') {
    const csv = '\uFEFFالحساب,عدد الحركات,الرصيد\n' + rows.map(r => `"${r.name}",${r.cnt},${r.net}`).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `report-${todayISO()}.csv`;
    a.click();
    showToast('تم تصدير ملف Excel بنجاح');
    return;
  }

  if (mode === 'WHATSAPP') {
    const txt = `*تقرير ${db.activeCategory}* — ${db.profile.nameAr}\n` +
      rows.map(r => `• ${r.name}: ${fmtNum(Math.abs(r.net))} ${r.net < 0 ? db.general.debitLabel : db.general.creditLabel}`).join('\n');
    window.open(`https://wa.me/?text=${encodeURIComponent(txt)}`, '_blank', 'noopener,noreferrer');
    return;
  }

  closeReportsModal();
  const area = document.getElementById('print-area');
  if (area) {
    area.innerHTML = buildPrintHeader(`تقرير ${db.activeCategory}`) +
      `<table style="width:100%;border-collapse:collapse;font-size:12px;margin-top:12px;"><thead><tr style="background:#0EA5E9;color:#fff;"><th style="padding:8px;border:1px solid #0EA5E9;">الحساب</th><th style="padding:8px;border:1px solid #0EA5E9;">الرصيد</th></tr></thead><tbody>` +
      rows.map(r => `<tr><td style="padding:8px;border:1px solid #CBD5E1;font-weight:700;">${r.name}</td><td style="padding:8px;border:1px solid #CBD5E1;font-weight:800;">${fmtNum(Math.abs(r.net))} ${r.net < 0 ? db.general.debitLabel : db.general.creditLabel}</td></tr>`).join('') +
      `</tbody></table>` + buildPrintFooter();
    window.print();
  }
}

function buildPrintHeader(title) {
  const p = db.profile;
  return `
    <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #0EA5E9;padding-bottom:10px;margin-bottom:12px;">
      <div style="display:flex;align-items:center;gap:10px;">
        ${p.logo ? `<img src="${p.logo}" style="height:56px;border-radius:8px;" />` : ''}
        <div>
          <h2 style="margin:0;color:#0284C7;font-size:18px;font-weight:900;">${p.nameAr}</h2>
          <div style="font-size:11px;color:#475569;">${p.addrAr} | ${p.phone}</div>
        </div>
      </div>
      <div style="text-align:left;font-size:12px;font-weight:800;">
        <div>${title}</div>
        <div>${todayISO()}</div>
      </div>
    </div>
  `;
}

function buildPrintFooter() {
  const p = db.profile;
  if (!p.signature && !p.stamp) return '';
  return `<div style="margin-top:24px;padding-top:12px;border-top:1px dashed #94A3B8;display:flex;justify-content:space-between;font-size:12px;font-weight:800;"><span>${p.signature ? 'التوقيع: _______________' : ''}</span><span>${p.stamp ? 'الختم الرسمي' : ''}</span></div>`;
}

// Account Ledger Screen
function openLedgerScreen(personId) {
  activeLedgerPersonId = personId;
  renderLedgerScreen(personId);
  document.getElementById('screen-ledger')?.classList.remove('hidden');
}

function closeLedgerScreen() {
  activeLedgerPersonId = null;
  document.getElementById('screen-ledger')?.classList.add('hidden');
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
  if (cEl) cEl.href = p.phone ? `tel:${p.phone}` : '#';

  const thD = document.getElementById('th-debit-lbl');
  const thC = document.getElementById('th-credit-lbl');
  const btnD = document.getElementById('btn-ledger-debit');
  const btnC = document.getElementById('btn-ledger-credit');

  if (thD) thD.textContent = debitLbl;
  if (thC) thC.textContent = creditLbl;
  if (btnD) btnD.textContent = `+ إضافة ${debitLbl}`;
  if (btnC) btnC.textContent = `+ إضافة ${creditLbl}`;

  const txs = db.transactions.filter(t => t.personId === p.id).sort((a, b) => a.date.localeCompare(b.date));
  let running = 0;
  const tbody = document.getElementById('ledger-tbody');
  if (tbody) {
    tbody.innerHTML = txs.map(tx => {
      const amt = Number(tx.amount || 0);
      running += tx.direction === 'LANA' ? amt : -amt;
      const dateDisplay = db.general.showTime && tx.time ? `${tx.date} ${tx.time}` : tx.date;
      return `
        <tr>
          <td class="py-2.5 px-2 whitespace-nowrap text-slate-600 dark:text-slate-300">${dateDisplay}</td>
          <td class="py-2.5 px-2 font-bold">${tx.details}</td>
          <td class="py-2.5 px-2 font-black text-rose-600">${tx.direction === 'ALAYNA' ? fmtNum(amt) : '—'}</td>
          <td class="py-2.5 px-2 font-black text-emerald-600">${tx.direction === 'LANA' ? fmtNum(amt) : '—'}</td>
          <td class="py-2.5 px-2 font-black ${running >= 0 ? 'text-emerald-600' : 'text-rose-600'}">${fmtNum(Math.abs(running))} ${running >= 0 ? creditLbl : debitLbl}</td>
          <td class="py-2.5 px-2 text-center whitespace-nowrap">
            <button type="button" onclick="openAddTxModal('${p.id}','${tx.id}')" class="text-[#0284C7] font-black ml-1 cursor-pointer">✎</button>
            <button type="button" onclick="deleteTx('${tx.id}')" class="text-rose-600 font-black cursor-pointer">✕</button>
          </td>
        </tr>
      `;
    }).join('');
  }

  const cardEl = document.getElementById('ledger-summary-card');
  if (cardEl) {
    cardEl.innerHTML = `
      <span class="text-rose-600">${debitLbl}: ${fmtNum(Math.abs(Math.min(0, running)))}</span>
      <span class="text-emerald-600">${creditLbl}: ${fmtNum(Math.max(0, running))}</span>
      <span>الصافي: ${fmtNum(Math.abs(running))} ${running >= 0 ? creditLbl : debitLbl}</span>
    `;
  }

  const waBtn = document.getElementById('ledger-wa-btn');
  if (waBtn) {
    waBtn.onclick = () => {
      const m = db.messages;
      const phrase = running < 0 ? m.debitText : m.creditText;
      const txt = `${m.intro} *${m.brand}* إلى ${p.name}: ${phrase} ${fmtNum(Math.abs(running))}` + (m.showDate ? `\nالتاريخ: ${todayISO()}` : '');
      window.open(`https://wa.me/${(p.phone || '').replace(/[^0-9]/g, '')}?text=${encodeURIComponent(txt)}`, '_blank', 'noopener,noreferrer');
    };
  }
}

function openAddTxForLedger(dir) {
  if (!activeLedgerPersonId) return;
  openAddTxModal(activeLedgerPersonId);
  const targetRadio = document.getElementById(dir === 'LANA' ? 'tx-dir-credit' : 'tx-dir-debit');
  if (targetRadio) targetRadio.checked = true;
}

function deleteTx(id) {
  if (window.PA_LIC_GATE && !window.PA_LIC_GATE.canMutate()) { window.PA_LIC_GATE.onBlocked(); return; }
  db.transactions = db.transactions.filter(t => t.id !== id);
  saveDB();
  renderAccountsList();
  if (activeLedgerPersonId) renderLedgerScreen(activeLedgerPersonId);
  showToast('تم حذف الحركة');
}

function printPersonLedger() {
  if (!activeLedgerPersonId) return;
  const p = db.persons.find(x => x.id === activeLedgerPersonId);
  if (!p) return;
  const txs = db.transactions.filter(t => t.personId === p.id);
  const area = document.getElementById('print-area');
  if (area) {
    area.innerHTML = buildPrintHeader(`كشف حساب: ${p.name}`) +
      txs.map(t => `<p>${t.date} — ${t.details}: <b>${fmtNum(t.amount)}</b> (${t.direction === 'LANA' ? db.general.creditLabel : db.general.debitLabel})</p>`).join('') +
      buildPrintFooter();
    window.print();
  }
}

// Sub-Screens (General / Messages / Profile / Categories / Currencies)
function openSubScreen(kind) {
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
        <div class="bg-white dark:bg-slate-900 rounded-xl px-4 py-3 shadow-xs flex items-center justify-between">
          <button type="button" onclick="selectCategory('${c.name.replace(/'/g, "\\'")}'); closeSubScreen()" class="font-black text-right flex-1 cursor-pointer">${c.name}</button>
          <span class="tabular-nums font-black w-10 text-center">${cnt}</span>
          <label class="sky-switch"><input type="checkbox" ${c.enabled ? 'checked' : ''} onchange="db.categories[${idx}].enabled=this.checked; saveDB(); renderCategoryStrip();" /><span class="sky-slider"></span></label>
        </div>
      `;
    }).join('');
  } else if (kind === 'CURRENCIES') {
    title.textContent = 'إدارة العملات';
    if (fab) fab.classList.remove('hidden');
    body.innerHTML = db.currencies.map(c => {
      const cnt = db.transactions.filter(t => t.currency === c.name).length;
      return `<div class="bg-white dark:bg-slate-900 rounded-xl px-4 py-3 shadow-xs flex items-center justify-between"><span class="font-black">${c.name}</span><span class="tabular-nums font-black">${cnt}</span></div>`;
    }).join('');
  } else if (kind === 'PROFILE') {
    title.textContent = 'البيانات الشخصية';
    const p = db.profile;
    body.innerHTML = `
      <div class="flex flex-col items-center gap-2.5 bg-white dark:bg-slate-900 p-4 rounded-xl shadow-xs">
        <div class="w-24 h-24 rounded-full bg-slate-100 dark:bg-slate-800 border-2 border-[#0EA5E9] overflow-hidden flex items-center justify-center">
          ${p.logo ? `<img src="${p.logo}" class="w-full h-full object-cover" />` : `<span class="text-xs font-black text-[#0EA5E9]">الشعار</span>`}
        </div>
        <div class="flex gap-2">
          <button type="button" onclick="document.getElementById('logo-upload-file').click()" class="h-9 px-3.5 rounded-lg bg-[#0EA5E9] text-white font-black cursor-pointer">تغيير الشعار</button>
          <button type="button" onclick="db.profile.logo=''; saveDB(); openSubScreen('PROFILE'); showToast('تم حذف الشعار')" class="h-9 px-3.5 rounded-lg bg-rose-600 text-white font-black cursor-pointer">حذف الشعار</button>
        </div>
      </div>
      <div class="bg-white dark:bg-slate-900 p-3.5 rounded-xl shadow-xs space-y-2.5">
        <input id="p-ar" value="${p.nameAr}" placeholder="الاسم (عربي)" class="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
        <input id="p-en" dir="ltr" value="${p.nameEn}" placeholder="الاسم (إنجليزي)" class="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
        <input id="p-ad-ar" value="${p.addrAr}" placeholder="العنوان (عربي)" class="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
        <input id="p-ad-en" dir="ltr" value="${p.addrEn}" placeholder="العنوان (إنجليزي)" class="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
        <input id="p-ph" dir="ltr" value="${p.phone}" placeholder="رقم الهاتف" class="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
        <input id="p-em" dir="ltr" value="${p.email}" placeholder="البريد الإلكتروني" class="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
        <div class="flex items-center justify-between pt-1"><span>إضافة توقيع</span><label class="sky-switch"><input type="checkbox" id="p-sig" ${p.signature ? 'checked' : ''} /><span class="sky-slider"></span></label></div>
        <div class="flex items-center justify-between"><span>اختيار الختم</span><label class="sky-switch"><input type="checkbox" id="p-stp" ${p.stamp ? 'checked' : ''} /><span class="sky-slider"></span></label></div>
        <button type="button" onclick="saveProfile()" class="w-full h-10 rounded-xl bg-[#0EA5E9] text-white font-black cursor-pointer">حفظ البيانات الشخصية</button>
      </div>
    `;
  } else if (kind === 'GENERAL') {
    title.textContent = 'الإعدادات العامة';
    const g = db.general;
    body.innerHTML = `
      <div class="bg-white dark:bg-slate-900 p-3 rounded-xl shadow-xs space-y-2">
        <div class="rounded-xl bg-emerald-100 dark:bg-emerald-950/50 p-3 flex items-center justify-between gap-2">
          <div class="flex-1"><div class="text-[11px] font-black text-emerald-900 dark:text-emerald-300">الحساب المتصل بجوجل درايف</div><input id="g-drive" dir="ltr" value="${g.driveEmail}" class="bg-transparent font-bold w-full focus:outline-none" /></div>
          <span>✏️</span>
        </div>
      </div>
      <div class="bg-white dark:bg-slate-900 p-3.5 rounded-xl shadow-xs space-y-3">
        <div class="flex items-center justify-between"><span>الحماية بالبصمة</span><label class="sky-switch"><input type="checkbox" id="g-fp" ${g.fingerprint ? 'checked' : ''} /><span class="sky-slider"></span></label></div>
        <div class="flex items-center justify-between"><span>الحماية بكلمة مرور</span><label class="sky-switch"><input type="checkbox" id="g-pw" ${g.passwordLock ? 'checked' : ''} /><span class="sky-slider"></span></label></div>
        <div class="flex items-center justify-between"><span>تثبيت قائمة الحسابات عند البحث</span><label class="sky-switch"><input type="checkbox" id="g-pin" ${g.pinSearchList ? 'checked' : ''} /><span class="sky-slider"></span></label></div>
        <div class="flex items-center justify-between"><span>إظهار المبلغ كتابة عند الإدخال</span><label class="sky-switch"><input type="checkbox" id="g-words" ${g.amountInWords ? 'checked' : ''} /><span class="sky-slider"></span></label></div>
        <div class="flex items-center justify-between"><span>إظهار/إخفاء سقف الحساب عند إضافة حساب</span><label class="sky-switch"><input type="checkbox" id="g-ceil" ${g.accountCeiling ? 'checked' : ''} /><span class="sky-slider"></span></label></div>
        <div class="flex items-center justify-between"><span>تفعيل التنبيه الصوتي</span><label class="sky-switch"><input type="checkbox" id="g-snd" ${g.soundAlert ? 'checked' : ''} /><span class="sky-slider"></span></label></div>
        <div class="flex items-center justify-between"><span>إظهار/إخفاء الوقت في العمليات</span><label class="sky-switch"><input type="checkbox" id="g-time" ${g.showTime ? 'checked' : ''} /><span class="sky-slider"></span></label></div>
        <button type="button" onclick="showToast('تم تجهيز أرشيف الإغلاق السنوي للحسابات')" class="w-full h-9.5 rounded-lg bg-slate-100 dark:bg-slate-800 font-black cursor-pointer">الإغلاق السنوي للحسابات ✏️</button>
      </div>
      <div class="bg-white dark:bg-slate-900 p-3.5 rounded-xl shadow-xs space-y-2.5">
        <div class="flex items-center justify-between gap-2"><span>تغيير عبارة (مدين)</span><input id="g-deb" value="${g.debitLabel}" class="w-40 h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center" /></div>
        <div class="flex items-center justify-between gap-2"><span>تغيير عبارة (دائن)</span><input id="g-crd" value="${g.creditLabel}" class="w-40 h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center" /></div>
        <div class="pt-1 font-black text-center">تحديد الإفتراضي عند إضافة عملية جديدة</div>
        <label class="flex items-center justify-between"><span>عليه</span><input type="radio" name="g-def" value="ALAYNA" ${g.defaultOp === 'ALAYNA' ? 'checked' : ''} class="check-sky" /></label>
        <label class="flex items-center justify-between"><span>له</span><input type="radio" name="g-def" value="LANA" ${g.defaultOp === 'LANA' ? 'checked' : ''} class="check-sky" /></label>
        <label class="flex items-center justify-between"><span>الإحتفاظ بآخر عملية (افتراضي)</span><input type="radio" name="g-def" value="LAST" ${g.defaultOp === 'LAST' ? 'checked' : ''} class="check-sky" /></label>
        <button type="button" onclick="saveGeneral()" class="w-full h-10 rounded-xl bg-[#0EA5E9] text-white font-black cursor-pointer">حفظ الإعدادات العامة</button>
      </div>
    `;
  } else if (kind === 'MESSAGES') {
    title.textContent = 'إعدادات الرسائل التلقائية';
    const m = db.messages;
    body.innerHTML = `
      <div class="bg-white dark:bg-slate-900 p-3.5 rounded-xl shadow-xs space-y-2.5">
        <label class="flex items-center justify-between"><span>إرسال عند الضغط على زر الإرسال</span><input type="checkbox" id="m-clk" ${m.sendOnClick ? 'checked' : ''} class="check-sky" /></label>
        <label class="flex items-center justify-between"><span>تلقائي رسائل نصية (الرصيد)</span><input type="checkbox" id="m-sb" ${m.autoSmsBal ? 'checked' : ''} class="check-sky" /></label>
        <label class="flex items-center justify-between"><span>تلقائي رسائل نصية (مع التفاصيل)</span><input type="checkbox" id="m-sd" ${m.autoSmsDet ? 'checked' : ''} class="check-sky" /></label>
        <label class="flex items-center justify-between"><span>تلقائي رسائل واتس اب (الرصيد)</span><input type="checkbox" id="m-wb" ${m.autoWaBal ? 'checked' : ''} class="check-sky" /></label>
        <label class="flex items-center justify-between"><span>تلقائي رسائل واتس اب (مع التفاصيل)</span><input type="checkbox" id="m-wd" ${m.autoWaDet ? 'checked' : ''} class="check-sky" /></label>
      </div>
      <div class="bg-white dark:bg-slate-900 p-3.5 rounded-xl shadow-xs space-y-2">
        <input id="m-intro" value="${m.intro}" placeholder="المقدمة" class="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
        <input id="m-brand" value="${m.brand}" placeholder="الإسم التجاري" class="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
        <input id="m-deb" value="${m.debitText}" placeholder="مدين" class="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
        <input id="m-crd" value="${m.creditText}" placeholder="دائن" class="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
        <input id="m-tdeb" value="${m.totalDebit}" placeholder="الإجمالي مدين" class="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
        <input id="m-tcrd" value="${m.totalCredit}" placeholder="الإجمالي دائن" class="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
        <input id="m-pn" value="${m.payNoteDebit}" placeholder="ملاحظة السداد مدين" class="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
        <input id="m-sn" value="${m.settleNote}" placeholder="ملاحظة تصفية الحساب" class="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
        <input id="m-dp" value="${m.detailsPrefix}" placeholder="إضافة للتفاصيل" class="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
        <label class="flex items-center justify-between pt-1"><span>إظهار التاريخ</span><input type="checkbox" id="m-dt" ${m.showDate ? 'checked' : ''} class="check-sky" /></label>
        <button type="button" onclick="saveMessages()" class="w-full h-10 rounded-xl bg-[#0EA5E9] text-white font-black cursor-pointer">حفظ إعدادات الرسائل</button>
      </div>
    `;
  }

  screen.classList.remove('hidden');
}

function closeSubScreen() {
  document.getElementById('screen-sub')?.classList.add('hidden');
  activeSubKind = null;
}

function handleSubFab() {
  if (activeSubKind === 'CATEGORIES') {
    openQuickInput('إضافة تصنيف جديد', val => {
      if (!db.categories.some(c => c.name === val)) {
        db.categories.push({ name: val, enabled: true });
        saveDB();
        openSubScreen('CATEGORIES');
        renderCategoryStrip();
        showToast('تمت إضافة التصنيف');
      }
    });
  } else if (activeSubKind === 'CURRENCIES') {
    openQuickInput('إضافة عملة جديدة', val => {
      if (!db.currencies.some(c => c.name === val)) {
        db.currencies.push({ name: val, symbol: val });
        saveDB();
        openSubScreen('CURRENCIES');
        showToast('تمت إضافة العملة');
      }
    });
  }
}

function openQuickInput(title, cb) {
  quickInputCb = cb;
  const tEl = document.getElementById('quick-input-title');
  const fEl = document.getElementById('quick-input-field');
  if (tEl) tEl.textContent = title;
  if (fEl) fEl.value = '';

  const m = document.getElementById('modal-quick-input');
  if (m) {
    m.classList.remove('hidden');
    m.classList.add('flex');
    setTimeout(() => { if (fEl) fEl.focus(); }, 60);
  }
}

function closeQuickInput() {
  const m = document.getElementById('modal-quick-input');
  if (m) {
    m.classList.add('hidden');
    m.classList.remove('flex');
  }
}

function confirmQuickInput() {
  const fEl = document.getElementById('quick-input-field');
  const v = fEl ? fEl.value.trim() : '';
  if (v && quickInputCb) quickInputCb(v);
  closeQuickInput();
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

function saveProfile() {
  const pAr = document.getElementById('p-ar');
  const pEn = document.getElementById('p-en');
  const pAdAr = document.getElementById('p-ad-ar');
  const pAdEn = document.getElementById('p-ad-en');
  const pPh = document.getElementById('p-ph');
  const pEm = document.getElementById('p-em');
  const pSig = document.getElementById('p-sig');
  const pStp = document.getElementById('p-stp');

  if (pAr) db.profile.nameAr = pAr.value.trim() || db.profile.nameAr;
  if (pEn) db.profile.nameEn = pEn.value.trim();
  if (pAdAr) db.profile.addrAr = pAdAr.value.trim();
  if (pAdEn) db.profile.addrEn = pAdEn.value.trim();
  if (pPh) db.profile.phone = pPh.value.trim();
  if (pEm) db.profile.email = pEm.value.trim();
  if (pSig) db.profile.signature = pSig.checked;
  if (pStp) db.profile.stamp = pStp.checked;

  saveDB();
  showToast('تم حفظ البيانات الشخصية');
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
  if (gDeb) db.general.debitLabel = gDeb.value.trim() || 'عليه';
  if (gCrd) db.general.creditLabel = gCrd.value.trim() || 'له';

  db.general.defaultOp = document.querySelector('input[name="g-def"]:checked')?.value || 'ALAYNA';

  saveDB();
  renderAccountsList();
  showToast('تم حفظ الإعدادات العامة');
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

// JSON Backup & Restore
function exportBackupJSON() {
  const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `dafter-muhtarif-syria-${todayISO()}.json`;
  a.click();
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
  r.onload = ev => {
    try {
      db = { ...JSON.parse(JSON.stringify(DEFAULT_DB)), ...JSON.parse(ev.target.result) };
      saveDB();
      renderAccountsList();
      showToast('تم استرجاع النسخة الاحتياطية بنجاح');
    } catch (err) {
      showToast('ملف JSON غير صالح', true);
    }
  };
  r.readAsText(f);
}

// Hardware Back Button Handler for Android
window.handleAndroidBack = function() {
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
  const ledgerScreen = document.getElementById('screen-ledger');
  if (ledgerScreen && !ledgerScreen.classList.contains('hidden')) {
    closeLedgerScreen(); return true;
  }
  const subScreen = document.getElementById('screen-sub');
  if (subScreen && !subScreen.classList.contains('hidden')) {
    closeSubScreen(); return true;
  }

  // If on main screen, show exit confirmation modal
  openExitModal();
  return true;
};

document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  setCurrencyFilter(db.currencyFilter || 'محلي');
  renderAccountsList();
});

// ==========================================
// 1. STATE, THEME & STORAGE INITIALIZATION
// ==========================================
const STORAGE_KEY = 'daftar_muhtarif_syria_v4';
const THEME_KEY = 'daftar_muhtarif_syria_theme';
const GDRIVE_CLOUD_STORAGE_KEY = 'daftar_muhtarif_syria_gdrive_mirror_v4';

const DEFAULT_STATE = {
  settings: {
    companyName: 'شركة محترف سوريا للتجارة',
    companyAddress: 'دمشق - سوريا',
    companyPhone: '+963 944 000 000',
    companyFooter: 'دمشق - سوريا | نتشرف بخدمتكم دائماً',
    companyLogo: '',
    logoSize: 'md',
    logoPosition: 'side',
    enableStamp: true,
    debitTerm: 'لنا',
    creditTerm: 'علينا',
    enableTafqeet: true,
    enableCreditLimit: true,
    showTimeInDate: false,
    defaultDirection: 'لنا',
    localCurrencySymbol: 'ل.س',
    gdriveEmail: '',
    gdriveClientId: '',
    lastDriveSync: '',
    pinHash: '',
    pinSalt: '',
    biometricLock: false,
    backupEncrypt: false
  },
  categories: [
    { id: 'cat-jasim', name: 'حسابات جاسم' },
    { id: 'cat-inkhil', name: 'حسابات إنخل' }
  ],
  persons: [
    { id: 'p-1', name: 'مؤسسة الشام للطاقة', categoryId: 'cat-jasim', phone: '+963 944 111 222', creditLimit: 2000 },
    { id: 'p-2', name: 'أبو عمر للكهربائيات', categoryId: 'cat-jasim', phone: '+963 933 222 333', creditLimit: 1000 },
    { id: 'p-3', name: 'مطبعة الإتقان الحديثة', categoryId: 'cat-inkhil', phone: '+963 955 444 555', creditLimit: 5000000 },
    { id: 'p-4', name: 'مستودعات البراق', categoryId: '', phone: '+963 911 000 999', creditLimit: 500 }
  ],
  transactions: [
    {
      id: 'tx-101',
      personId: 'p-1',
      direction: 'لنا',
      amount: 1450,
      currency: 'USD',
      details: 'بطاريات ليثيوم + إنفرتر 5KW',
      date: '2026-11-26',
      time: '10:30'
    },
    {
      id: 'tx-102',
      personId: 'p-1',
      direction: 'علينا',
      amount: 450,
      currency: 'USD',
      details: 'دفعة نقدية أولى من الحساب',
      date: '2026-11-27',
      time: '14:15'
    },
    {
      id: 'tx-103',
      personId: 'p-2',
      direction: 'لنا',
      amount: 620,
      currency: 'USD',
      details: 'كابلات نحاس وقواطع رئيسية',
      date: '2026-11-24',
      time: '09:00'
    },
    {
      id: 'tx-104',
      personId: 'p-3',
      direction: 'علينا',
      amount: 3250000,
      currency: 'SYP',
      details: 'طباعة فواتير وسجلات بالليرة السورية',
      date: '2026-11-25',
      time: '11:45'
    },
    {
      id: 'tx-105',
      personId: 'p-4',
      direction: 'علينا',
      amount: 850,
      currency: 'USD',
      details: 'بضاعة أمانة برسم التصريف',
      date: '2026-11-22',
      time: '16:20'
    }
  ]
};

let appState = JSON.parse(localStorage.getItem(STORAGE_KEY)) || DEFAULT_STATE;
if (!appState.settings) appState.settings = { ...DEFAULT_STATE.settings };
if (!appState.settings.companyLogo) appState.settings.companyLogo = '';
if (!appState.settings.debitTerm) appState.settings.debitTerm = 'لنا';
if (!appState.settings.creditTerm) appState.settings.creditTerm = 'علينا';

let selectedCategoryId = 'ALL';  // ALL | NONE | cat-xxx
let balanceFilter = 'ALL';       // ALL | لنا | علينا
let activePersonId = null;
let sortModeIndex = 0;           // 0: default, 1: highest balance, 2: alphabetical

// Calculator State
let calcTargetInputId = null;
let calcCurrentExpr = '';

// Helper Terms
function getDebitTerm() {
  return appState.settings && appState.settings.debitTerm ? appState.settings.debitTerm.trim() : 'لنا';
}

function getCreditTerm() {
  return appState.settings && appState.settings.creditTerm ? appState.settings.creditTerm.trim() : 'علينا';
}

function updateTermBadges() {
  const lanaBadge = document.getElementById('lana-term-badge');
  const alaynaBadge = document.getElementById('alayna-term-badge');
  if (lanaBadge) lanaBadge.textContent = `${getDebitTerm()} (مدين)`;
  if (alaynaBadge) alaynaBadge.textContent = `${getCreditTerm()} (دائن)`;
}

// Tafqeet Helper
function tafqeetArabic(number, currency = 'SYP') {
  if (isNaN(number) || number <= 0) return '';
  const currName = currency === 'USD' ? 'دولار أمريكي' : getLocalCurrencySymbol();

  const ones = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة'];
  const tens = ['', 'عشرة', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
  const teens = ['عشرة', 'أحد عشر', 'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر'];
  const hundreds = ['', 'مائة', 'مائتان', 'ثلاثمائة', 'أربعمائة', 'خمسمائة', 'ستمائة', 'سبعمائة', 'ثمانمائة', 'تسعمائة'];

  function convertGroup(n) {
    let str = '';
    const h = Math.floor(n / 100);
    const t = Math.floor((n % 100) / 10);
    const o = n % 10;

    if (h > 0) str += hundreds[h];
    if (t === 1) {
      if (str) str += ' و';
      str += teens[o];
    } else {
      if (o > 0) {
        if (str) str += ' و';
        str += ones[o];
      }
      if (t > 1) {
        if (str) str += ' و';
        str += tens[t];
      }
    }
    return str;
  }

  const n = Math.floor(number);
  if (n === 0) return `صفر ${currName} فقط لا غير`;

  const millions = Math.floor(n / 1000000);
  const thousands = Math.floor((n % 1000000) / 1000);
  const remainder = n % 1000;

  let result = '';
  if (millions > 0) {
    if (millions === 1) result += 'مليون';
    else if (millions === 2) result += 'مليونان';
    else if (millions >= 3 && millions <= 10) result += convertGroup(millions) + ' ملايين';
    else result += convertGroup(millions) + ' مليون';
  }

  if (thousands > 0) {
    if (result) result += ' و';
    if (thousands === 1) result += 'ألف';
    else if (thousands === 2) result += 'ألفان';
    else if (thousands >= 3 && thousands <= 10) result += convertGroup(thousands) + ' آلاف';
    else result += convertGroup(thousands) + ' ألف';
  }

  if (remainder > 0) {
    if (result) result += ' و';
    result += convertGroup(remainder);
  }

  return `فقط ${result} ${currName} لا غير`;
}

// Theme Initialization
function initTheme() {
  const savedTheme = localStorage.getItem(THEME_KEY);
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const isDark = savedTheme ? savedTheme === 'dark' : prefersDark;
  applyTheme(isDark);
}

function applyTheme(isDark) {
  const html = document.documentElement;
  if (isDark) html.classList.add('dark');
  else html.classList.remove('dark');
  localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light');
}

function toggleTheme() {
  const isCurrentlyDark = document.documentElement.classList.contains('dark');
  applyTheme(!isCurrentlyDark);
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(appState));
}

function todayISO() {
  return new Date().toISOString().split('T')[0];
}

function escapeHTML(str) {
  return String(str == null ? '' : str).replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));
}

function getLocalCurrencySymbol() {
  const sym = appState.settings && appState.settings.localCurrencySymbol
    ? appState.settings.localCurrencySymbol.trim()
    : 'ل.س';
  return sym || 'ل.س';
}

function formatCurrency(val, curr) {
  const num = Math.abs(Number(val) || 0);
  if (curr === 'USD') {
    return '$' + num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  const localSym = getLocalCurrencySymbol();
  return num.toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' ' + localSym;
}

function showToast(message, isError = false) {
  const toast = document.getElementById('toast');
  const text = document.getElementById('toast-text');
  if (!toast || !text) return;
  text.textContent = message;
  toast.className = `fixed top-16 left-1/2 -translate-x-1/2 z-[120] px-4 py-2.5 rounded-xl text-white text-xs font-bold shadow-xl border no-print transition-all duration-300 ${isError ? 'bg-rose-900 border-rose-700' : 'bg-slate-900 border-slate-700'}`;
  toast.classList.remove('hidden');
  setTimeout(() => {
    toast.classList.add('hidden');
  }, 3000);
}

// ==========================================
// 2. STRICT CURRENCY BALANCES & RUNNING BALANCES
// ==========================================
function getPersonNetBalances(personId) {
  let netUSD = 0;
  let netSYP = 0;
  const personTxs = appState.transactions.filter(t => t.personId === personId);

  personTxs.forEach(tx => {
    const amt = Number(tx.amount) || 0;
    const signed = tx.direction === 'لنا' ? amt : -amt;
    if (tx.currency === 'USD') netUSD += signed;
    else if (tx.currency === 'SYP') netSYP += signed;
  });

  return { netUSD, netSYP, count: personTxs.length };
}

function getPersonTransactionsWithRunningBalance(personId) {
  const personTxs = appState.transactions
    .filter(t => t.personId === personId)
    .sort((a, b) => a.date.localeCompare(b.date) || String(a.id).localeCompare(String(b.id)));

  let runningUSD = 0;
  let runningSYP = 0;

  const withBalances = personTxs.map(tx => {
    const amt = Number(tx.amount) || 0;
    const isLana = tx.direction === 'لنا';
    if (tx.currency === 'USD') {
      runningUSD += isLana ? amt : -amt;
    } else {
      runningSYP += isLana ? amt : -amt;
    }
    return {
      ...tx,
      runningUSD,
      runningSYP
    };
  });

  return withBalances.reverse();
}

function updateGrandTotals() {
  let totalLanaUSD = 0;
  let totalLanaSYP = 0;
  let totalAlaynaUSD = 0;
  let totalAlaynaSYP = 0;

  appState.persons.forEach(person => {
    const { netUSD, netSYP } = getPersonNetBalances(person.id);
    if (netUSD > 0) totalLanaUSD += netUSD;
    else if (netUSD < 0) totalAlaynaUSD += Math.abs(netUSD);

    if (netSYP > 0) totalLanaSYP += netSYP;
    else if (netSYP < 0) totalAlaynaSYP += Math.abs(netSYP);
  });

  const lanaUsdEl = document.getElementById('total-lana-usd');
  const lanaSypEl = document.getElementById('total-lana-syp');
  const alaynaUsdEl = document.getElementById('total-alayna-usd');
  const alaynaSypEl = document.getElementById('total-alayna-syp');

  if (lanaUsdEl) lanaUsdEl.textContent = formatCurrency(totalLanaUSD, 'USD');
  if (lanaSypEl) lanaSypEl.textContent = formatCurrency(totalLanaSYP, 'SYP');
  if (alaynaUsdEl) alaynaUsdEl.textContent = formatCurrency(totalAlaynaUSD, 'USD');
  if (alaynaSypEl) alaynaSypEl.textContent = formatCurrency(totalAlaynaSYP, 'SYP');

  updateTermBadges();
}

// ==========================================
// 3. UI CONTROLS, DRAWER, AND OVERFLOW MENU
// ==========================================
function openNavDrawer() {
  document.getElementById('nav-drawer-backdrop')?.classList.remove('hidden');
  document.getElementById('nav-drawer')?.classList.remove('translate-x-full');
}

function closeNavDrawer() {
  document.getElementById('nav-drawer-backdrop')?.classList.add('hidden');
  document.getElementById('nav-drawer')?.classList.add('translate-x-full');
}

function toggleSearchBar() {
  const drawer = document.getElementById('search-drawer');
  if (!drawer) return;
  drawer.classList.toggle('hidden');
  if (!drawer.classList.contains('hidden')) {
    const input = document.getElementById('main-search-input');
    if (input) setTimeout(() => input.focus(), 100);
  }
}

function toggleOverflowMenu() {
  const menu = document.getElementById('overflow-menu');
  if (menu) menu.classList.toggle('hidden');
}

function closeOverflowMenu() {
  const menu = document.getElementById('overflow-menu');
  if (menu) menu.classList.add('hidden');
}

function openCategoryQuickPicker() {
  const modal = document.getElementById('categoryQuickModal');
  const list = document.getElementById('quick-category-picker-list');
  if (!modal || !list) return;

  let html = `
    <button type="button" onclick="setCategoryFilter('ALL'); closeCategoryQuickPicker()" class="w-full p-2 text-right rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 font-bold ${selectedCategoryId === 'ALL' ? 'text-[#0284C7] font-black' : ''}">
      جميع الحسابات
    </button>
    <button type="button" onclick="setCategoryFilter('NONE'); closeCategoryQuickPicker()" class="w-full p-2 text-right rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 font-bold ${selectedCategoryId === 'NONE' ? 'text-[#0284C7] font-black' : ''}">
      بدون تصنيف
    </button>
  `;

  appState.categories.forEach(cat => {
    html += `
      <button type="button" onclick="setCategoryFilter('${cat.id}'); closeCategoryQuickPicker()" class="w-full p-2 text-right rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 font-bold ${selectedCategoryId === cat.id ? 'text-[#0284C7] font-black' : ''}">
        ${escapeHTML(cat.name)}
      </button>
    `;
  });

  list.innerHTML = html;
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeCategoryQuickPicker() {
  const modal = document.getElementById('categoryQuickModal');
  if (modal) {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }
}

function cycleSortMode() {
  sortModeIndex = (sortModeIndex + 1) % 3;
  const labels = ['الافتراضي', 'الأعلى رصيداً', 'أبجدي'];
  const labelEl = document.getElementById('sort-mode-label');
  if (labelEl) labelEl.textContent = labels[sortModeIndex];
  renderAccountsList();
  showToast(`تم تغيير الترتيب إلى: ${labels[sortModeIndex]}`);
}

function openReportsModal() {
  const modal = document.getElementById('reportsModal');
  if (modal) {
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  }
}

function closeReportsModal() {
  const modal = document.getElementById('reportsModal');
  if (modal) {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }
}

function openExitBackupModal() {
  const modal = document.getElementById('exitModal');
  if (modal) {
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  }
}

function closeExitBackupModal() {
  const modal = document.getElementById('exitModal');
  if (modal) {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }
}

function forceExitApp() {
  if (window.AndroidNative && typeof AndroidNative.exitApp === 'function') {
    AndroidNative.exitApp();
  } else {
    showToast('تم إغلاق التطبيق');
  }
}

// ==========================================
// 4. SCREEN NAVIGATION (MAIN, PERSON BOX, SETTINGS)
// ==========================================
function showMainScreen() {
  document.getElementById('main-view').classList.remove('hidden');
  document.getElementById('person-box-screen').classList.add('hidden');
  document.getElementById('settings-screen').classList.add('hidden');
  window.scrollTo(0, 0);
}

function openPersonBoxScreen(personId) {
  const person = appState.persons.find(p => p.id === personId);
  if (!person) return;
  activePersonId = personId;

  document.getElementById('main-view').classList.add('hidden');
  document.getElementById('settings-screen').classList.add('hidden');
  document.getElementById('person-box-screen').classList.remove('hidden');

  renderPersonBoxScreenContent(personId);
  window.scrollTo(0, 0);
}

function closePersonBoxScreen() {
  activePersonId = null;
  showMainScreen();
}

function openSettingsScreen() {
  document.getElementById('main-view').classList.add('hidden');
  document.getElementById('person-box-screen').classList.add('hidden');
  document.getElementById('settings-screen').classList.remove('hidden');

  const currentSym = getLocalCurrencySymbol();
  const symEl = document.getElementById('set-localCurrencySymbol');
  if (symEl) symEl.value = currentSym;

  const nameEl = document.getElementById('set-companyName');
  if (nameEl) nameEl.value = appState.settings.companyName || '';

  const phoneEl = document.getElementById('set-companyPhone');
  if (phoneEl) phoneEl.value = appState.settings.companyPhone || '';

  const footerEl = document.getElementById('set-companyFooter');
  if (footerEl) footerEl.value = appState.settings.companyFooter || '';

  const debitEl = document.getElementById('set-debitTerm');
  if (debitEl) debitEl.value = appState.settings.debitTerm || 'لنا';

  const creditEl = document.getElementById('set-creditTerm');
  if (creditEl) creditEl.value = appState.settings.creditTerm || 'علينا';

  const tafqeetEl = document.getElementById('set-enableTafqeet');
  if (tafqeetEl) tafqeetEl.checked = appState.settings.enableTafqeet !== false;

  const limitEl = document.getElementById('set-enableCreditLimit');
  if (limitEl) limitEl.checked = appState.settings.enableCreditLimit !== false;

  updateLiveInvoicePreview();
  renderCategoryManagementUI();

  window.scrollTo(0, 0);
}

function closeSettingsScreen() {
  showMainScreen();
}

// Hardware Back Button Integration
window.handleAndroidBack = function() {
  const exitModal = document.getElementById('exitModal');
  if (exitModal && !exitModal.classList.contains('hidden')) {
    closeExitBackupModal(); return true;
  }
  const addModal = document.getElementById('addEntryModal');
  if (addModal && !addModal.classList.contains('hidden')) {
    closeAddEntryModal(); return true;
  }
  const editModal = document.getElementById('editTxModal');
  if (editModal && !editModal.classList.contains('hidden')) {
    closeEditTxModal(); return true;
  }
  const calcModal = document.getElementById('calculatorModal');
  if (calcModal && !calcModal.classList.contains('hidden')) {
    closeCalculator(); return true;
  }
  const personScreen = document.getElementById('person-box-screen');
  if (personScreen && !personScreen.classList.contains('hidden')) {
    closePersonBoxScreen(); return true;
  }
  const settingsScreen = document.getElementById('settings-screen');
  if (settingsScreen && !settingsScreen.classList.contains('hidden')) {
    closeSettingsScreen(); return true;
  }

  // Open Exit Protection Modal if on Main Screen
  openExitBackupModal();
  return true;
};

// ==========================================
// 5. RENDERING CATEGORY PILLS & ACCOUNTS LIST
// ==========================================
function setCategoryFilter(catId) {
  selectedCategoryId = catId;
  const category = appState.categories.find(c => c.id === catId);
  const titleEl = document.getElementById('top-bar-title');
  if (titleEl) {
    titleEl.textContent = catId === 'ALL' ? 'جميع الحسابات' : catId === 'NONE' ? 'بدون تصنيف' : (category ? category.name : 'جميع الحسابات');
  }

  renderCategoryPills();
  renderAccountsList();
}

function setBalanceFilter(filter) {
  balanceFilter = filter;
  const mainFilterEl = document.getElementById('main-balance-filter');
  if (mainFilterEl) mainFilterEl.value = filter;
  renderAccountsList();
}

function renderCategoryPills() {
  const container = document.getElementById('category-pill-bar');
  if (!container) return;

  let html = `
    <button type="button" onclick="setCategoryFilter('ALL')" class="px-3 py-1 rounded-full whitespace-nowrap cursor-pointer transition ${selectedCategoryId === 'ALL' ? 'bg-white text-[#0284C7] shadow-xs font-black' : 'bg-white/15 text-white hover:bg-white/25'}">
      الكل
    </button>
    <button type="button" onclick="setCategoryFilter('NONE')" class="px-3 py-1 rounded-full whitespace-nowrap cursor-pointer transition ${selectedCategoryId === 'NONE' ? 'bg-white text-[#0284C7] shadow-xs font-black' : 'bg-white/15 text-white hover:bg-white/25'}">
      بدون تصنيف
    </button>
  `;

  appState.categories.forEach(c => {
    const isActive = selectedCategoryId === c.id;
    html += `
      <button type="button" onclick="setCategoryFilter('${c.id}')" class="px-3 py-1 rounded-full whitespace-nowrap cursor-pointer transition ${isActive ? 'bg-white text-[#0284C7] shadow-xs font-black' : 'bg-white/15 text-white hover:bg-white/25'}">
        ${escapeHTML(c.name)}
      </button>
    `;
  });

  container.innerHTML = html;
}

function renderAccountsList() {
  renderCategoryPills();

  const query = (document.getElementById('main-search-input')?.value || document.getElementById('search-input')?.value || '').trim().toLowerCase();
  const selectedCurr = document.getElementById('main-currency-filter')?.value || 'SYP';

  let filtered = appState.persons.filter(person => {
    if (selectedCategoryId === 'NONE' && person.categoryId) return false;
    if (selectedCategoryId !== 'ALL' && selectedCategoryId !== 'NONE' && person.categoryId !== selectedCategoryId) return false;

    if (query) {
      const nameMatch = person.name.toLowerCase().includes(query);
      const phoneMatch = (person.phone || '').includes(query);
      const txMatch = appState.transactions.some(t => t.personId === person.id && (t.details || '').toLowerCase().includes(query));
      if (!nameMatch && !phoneMatch && !txMatch) return false;
    }

    return true;
  });

  if (sortModeIndex === 1) {
    filtered.sort((a, b) => {
      const bVal = Math.abs(getPersonNetBalances(b.id).netUSD);
      const aVal = Math.abs(getPersonNetBalances(a.id).netUSD);
      return bVal - aVal;
    });
  } else if (sortModeIndex === 2) {
    filtered.sort((a, b) => a.name.localeCompare(b.name));
  }

  const countEl = document.getElementById('accounts-count-num');
  if (countEl) countEl.textContent = `(${filtered.length})`;

  const container = document.getElementById('accounts-list');
  if (!container) return;

  if (filtered.length === 0) {
    container.innerHTML = `<div class="p-4 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-center text-xs font-bold text-slate-400">لا توجد حسابات مسجلة في هذا القسـم</div>`;
    updateBottomSummaryBar(selectedCurr);
    return;
  }

  container.innerHTML = filtered.map(person => {
    const { netUSD, netSYP, count } = getPersonNetBalances(person.id);
    const category = appState.categories.find(c => c.id === person.categoryId);
    const catName = category ? category.name : 'عام';

    const showNet = selectedCurr === 'USD' ? netUSD : netSYP;
    const isLana = showNet > 0;
    const isAlayna = showNet < 0;

    // Credit Limit Warning Check
    let warningBadge = '';
    if (appState.settings.enableCreditLimit && person.creditLimit && Math.abs(showNet) > person.creditLimit) {
      warningBadge = `<span class="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[9px] font-black border border-amber-300">⚠️ تجاوز السقف (${person.creditLimit})</span>`;
    }

    const badgeIcon = isLana ? '⌃' : isAlayna ? '⌄' : '•';
    const badgeBg = isLana ? 'bg-[#15803D] text-white' : isAlayna ? 'bg-[#B91C1C] text-white' : 'bg-slate-400 text-white';

    return `
      <div class="bg-white dark:bg-[#111827] rounded-xl p-3 border border-slate-200 dark:border-slate-800 shadow-xs hover:border-[#0EA5E9] transition flex items-center justify-between gap-2.5">

        <!-- Left Colored Indicator Box -->
        <div onclick="openPersonBoxScreen('${person.id}')" class="w-8 h-8 rounded-lg ${badgeBg} font-black text-sm flex items-center justify-center shrink-0 cursor-pointer shadow-xs">
          ${badgeIcon}
        </div>

        <!-- Person Info -->
        <div onclick="openPersonBoxScreen('${person.id}')" class="min-w-0 flex-1 cursor-pointer">
          <div class="flex items-center gap-1.5 flex-wrap">
            <h4 class="text-xs sm:text-sm font-black text-slate-900 dark:text-white truncate">${escapeHTML(person.name)}</h4>
            ${warningBadge}
          </div>
          <div class="flex items-center gap-2 mt-0.5 text-[10px] font-extrabold text-slate-500">
            <span>الرصيد: <b class="${isLana ? 'text-[#15803D] dark:text-emerald-400' : isAlayna ? 'text-[#B91C1C] dark:text-rose-400' : ''}">${formatCurrency(showNet, selectedCurr)} (${isLana ? getDebitTerm() : isAlayna ? getCreditTerm() : 'متعادل'})</b></span>
            <span>• ${escapeHTML(catName)}</span>
          </div>
        </div>

        <!-- Right Badge & Action -->
        <div class="flex items-center gap-1.5 shrink-0">
          <span class="px-2 py-1 rounded-lg bg-sky-50 dark:bg-sky-950 text-[#0284C7] text-[10px] font-black tabular-nums">
            ${count} حركة
          </span>
          <button type="button" onclick="openAddEntryModal('${person.id}')" title="إضافة حركة سريعة" class="w-8 h-8 rounded-lg bg-[#0EA5E9] text-white flex items-center justify-center font-black text-xs cursor-pointer shadow-xs">
            📄+
          </button>
        </div>

      </div>
    `;
  }).join('');

  updateBottomSummaryBar(selectedCurr);
}

function updateBottomSummaryBar(curr) {
  let totalLana = 0;
  let totalAlayna = 0;

  appState.persons.forEach(person => {
    const { netUSD, netSYP } = getPersonNetBalances(person.id);
    const val = curr === 'USD' ? netUSD : netSYP;
    if (val > 0) totalLana += val;
    else if (val < 0) totalAlayna += Math.abs(val);
  });

  const lanaEl = document.getElementById('bottom-lana-text');
  const alaynaEl = document.getElementById('bottom-alayna-text');

  if (lanaEl) lanaEl.textContent = `${getDebitTerm()} (له): ${formatCurrency(totalLana, curr)}`;
  if (alaynaEl) alaynaEl.textContent = `${getCreditTerm()} (عليه): ${formatCurrency(totalAlayna, curr)}`;
}

// ==========================================
// 6. ADD ACCOUNT / ENTRY MODAL WITH TAFQEET
// ==========================================
function openAddEntryModal(personId = null) {
  const modal = document.getElementById('addEntryModal');
  const personInput = document.getElementById('modal-add-person');
  const amountInput = document.getElementById('modal-add-amount');
  const dateInput = document.getElementById('modal-add-date');

  if (dateInput) dateInput.value = todayISO();
  if (amountInput) amountInput.value = '';

  if (personId) {
    const person = appState.persons.find(p => p.id === personId);
    if (person && personInput) personInput.value = person.name;
  } else if (personInput) {
    personInput.value = '';
  }

  updateModalTafqeetPreview('');
  if (modal) {
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    setTimeout(() => { if (personInput) personInput.focus(); }, 150);
  }
}

function closeAddEntryModal() {
  document.getElementById('addEntryModal')?.classList.add('hidden');
}

function setModalAddDirection(dir) {
  const hiddenInput = document.getElementById('modal-add-direction');
  if (hiddenInput) hiddenInput.value = dir;

  const btnLana = document.getElementById('btn-dir-lana');
  const btnAlayna = document.getElementById('btn-dir-alayna');

  if (dir === 'لنا') {
    if (btnLana) btnLana.className = 'h-10 rounded-xl font-black text-xs border bg-emerald-600 text-white cursor-pointer';
    if (btnAlayna) btnAlayna.className = 'h-10 rounded-xl font-black text-xs border bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 cursor-pointer';
  } else {
    if (btnLana) btnLana.className = 'h-10 rounded-xl font-black text-xs border bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 cursor-pointer';
    if (btnAlayna) btnAlayna.className = 'h-10 rounded-xl font-black text-xs border bg-rose-600 text-white cursor-pointer';
  }
}

function updateModalTafqeetPreview(val) {
  const preview = document.getElementById('modal-tafqeet-preview');
  if (!preview) return;

  const amount = parseFloat(val);
  const curr = document.getElementById('modal-add-currency')?.value || 'SYP';

  if (!isNaN(amount) && amount > 0) {
    preview.textContent = tafqeetArabic(amount, curr);
  } else {
    preview.textContent = 'أدخل المبلغ لمعاينة التفقيط كتابةً...';
  }
}

function handleSaveAddEntryModal(e) {
  e.preventDefault();
  if (window.PA_LIC_GATE && !window.PA_LIC_GATE.canMutate()) { window.PA_LIC_GATE.onBlocked(); return; }

  const personName = document.getElementById('modal-add-person').value.trim();
  const direction = document.getElementById('modal-add-direction').value || 'لنا';
  const categoryId = document.getElementById('modal-add-category').value;
  const amount = parseFloat(document.getElementById('modal-add-amount').value);
  const currency = document.getElementById('modal-add-currency').value;
  const phone = document.getElementById('modal-add-phone').value.trim();
  const creditLimit = parseFloat(document.getElementById('modal-add-creditlimit').value) || 0;
  const details = document.getElementById('modal-add-details').value.trim();
  const date = document.getElementById('modal-add-date').value || todayISO();

  if (!personName) { showToast('أدخل اسم الحساب', true); return; }
  if (isNaN(amount) || amount <= 0) { showToast('أدخل مبلغ صحيح', true); return; }

  let person = appState.persons.find(p => p.name.trim() === personName);
  if (!person) {
    person = {
      id: 'p-' + Date.now(),
      name: personName,
      categoryId: categoryId || '',
      phone: phone,
      creditLimit: creditLimit
    };
    appState.persons.push(person);
  } else {
    if (categoryId) person.categoryId = categoryId;
    if (phone) person.phone = phone;
    if (creditLimit) person.creditLimit = creditLimit;
  }

  appState.transactions.unshift({
    id: 'tx-' + Date.now(),
    personId: person.id,
    direction,
    amount,
    currency,
    details: details || 'بدون تفاصيل',
    date
  });

  saveState();
  closeAddEntryModal();
  updateGrandTotals();
  populateCategoryDropdowns();
  renderAccountsList();
  showToast(`تم حفظ الحركة بنجاح`);
}

// ==========================================
// 7. PHONE & WHATSAPP INTEGRATION
// ==========================================
function callPersonPhone() {
  if (!activePersonId) return;
  const person = appState.persons.find(p => p.id === activePersonId);
  if (!person || !person.phone) {
    showToast('لا يوجد رقم هاتف مسجل لهذا الشخص', true);
    return;
  }
  window.open(`tel:${person.phone}`, '_system');
}

function whatsappPersonPhone() {
  if (!activePersonId) return;
  const person = appState.persons.find(p => p.id === activePersonId);
  if (!person || !person.phone) {
    showToast('لا يوجد رقم هاتف مسجل لهذا الشخص', true);
    return;
  }
  const { netUSD, netSYP } = getPersonNetBalances(person.id);
  const msg = `مرحباً ${person.name}، كشف حسابك المسجل:\nصافي الرصيد بالدولار: ${formatCurrency(netUSD, 'USD')}\nصافي الرصيد بالليرة السورية: ${formatCurrency(netSYP, 'SYP')}\nشُكراً لتعاملكم معنا.`;
  const cleanPhone = person.phone.replace(/[^0-9]/g, '');
  window.open(`https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`, '_system');
}

// ==========================================
// 8. LOGO & SETTINGS
// ==========================================
function handleLogoUpload(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function(e) {
    const img = new Image();
    img.onload = function() {
      const canvas = document.createElement('canvas');
      const maxDim = 300;
      let width = img.width;
      let height = img.height;
      if (width > height) {
        if (width > maxDim) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        }
      } else {
        if (height > maxDim) {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);

      appState.settings.companyLogo = canvas.toDataURL('image/png', 0.85);
      saveState();
      updateLiveInvoicePreview();
      showToast('تم رفع شعار الشركة بنجاح');
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

function deleteCompanyLogo() {
  appState.settings.companyLogo = '';
  saveState();
  updateLiveInvoicePreview();
  showToast('تم حذف الشعار');
}

function updateLiveInvoicePreview() {
  const name = (document.getElementById('set-companyName')?.value || appState.settings.companyName || '').trim() || 'اسم الشركة / المتجر';
  const phone = (document.getElementById('set-companyPhone')?.value || appState.settings.companyPhone || '').trim() || '+963 9XX XXX XXX';
  const footer = (document.getElementById('set-companyFooter')?.value || appState.settings.companyFooter || '').trim() || 'ملاحظة أسفل الفاتورة';
  const logo = appState.settings.companyLogo || '';

  const deleteBtn = document.getElementById('delete-logo-btn');
  if (deleteBtn) {
    if (logo) deleteBtn.classList.remove('hidden');
    else deleteBtn.classList.add('hidden');
  }

  const previewBox = document.getElementById('live-preview-box');
  if (!previewBox) return;

  if (logo) {
    previewBox.innerHTML = `
      <div class="flex items-center justify-between gap-3 text-right">
        <div class="flex items-center gap-2">
          <img src="${logo}" class="h-10 object-contain rounded" />
          <div>
            <div class="font-black text-xs text-slate-900 dark:text-white">${escapeHTML(name)}</div>
            <div class="text-[10px] text-slate-500" dir="ltr">${escapeHTML(phone)}</div>
          </div>
        </div>
        <span class="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800">كشف حساب</span>
      </div>
    `;
  } else {
    previewBox.innerHTML = `
      <div class="flex items-center justify-between text-right">
        <div>
          <div class="font-black text-xs text-slate-900 dark:text-white">${escapeHTML(name)}</div>
          <div class="text-[10px] text-slate-500" dir="ltr">${escapeHTML(phone)}</div>
        </div>
        <span class="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800">كشف حساب</span>
      </div>
    `;
  }
}

function saveProgramSettings() {
  const symbolInput = document.getElementById('set-localCurrencySymbol');
  const newLocalSymbol = (symbolInput && symbolInput.value.trim()) || 'ل.س';
  appState.settings.localCurrencySymbol = newLocalSymbol;

  const nameEl = document.getElementById('set-companyName');
  if (nameEl) appState.settings.companyName = nameEl.value.trim();

  const phoneEl = document.getElementById('set-companyPhone');
  if (phoneEl) appState.settings.companyPhone = phoneEl.value.trim();

  const footerEl = document.getElementById('set-companyFooter');
  if (footerEl) appState.settings.companyFooter = footerEl.value.trim();

  const debitEl = document.getElementById('set-debitTerm');
  if (debitEl) appState.settings.debitTerm = debitEl.value.trim() || 'لنا';

  const creditEl = document.getElementById('set-creditTerm');
  if (creditEl) appState.settings.creditTerm = creditEl.value.trim() || 'علينا';

  const tafqeetEl = document.getElementById('set-enableTafqeet');
  if (tafqeetEl) appState.settings.enableTafqeet = tafqeetEl.checked;

  const limitEl = document.getElementById('set-enableCreditLimit');
  if (limitEl) appState.settings.enableCreditLimit = limitEl.checked;

  saveState();
  updateGrandTotals();
  renderAccountsList();
  closeSettingsScreen();
  showToast('تم حفظ كافة الإعدادات بنجاح');
}

function renderCategoryManagementUI() {
  const container = document.getElementById('settings-categories-list');
  if (!container) return;

  container.innerHTML = appState.categories.map(cat => {
    const memberCount = appState.persons.filter(p => p.categoryId === cat.id).length;
    return `
      <div class="p-2.5 bg-slate-50 dark:bg-slate-900 rounded-lg border flex items-center justify-between gap-2">
        <span class="font-black text-xs">${escapeHTML(cat.name)} (${memberCount} حساب)</span>
        <div class="flex items-center gap-1 text-[10px]">
          <button type="button" onclick="openCategoryModal('${cat.id}')" class="h-7 px-2 rounded bg-white dark:bg-slate-800 font-bold border">تعديل</button>
          <button type="button" onclick="confirmDeleteCategory('${cat.id}')" class="h-7 px-2 rounded bg-rose-50 text-rose-700 font-bold">حذف</button>
        </div>
      </div>
    `;
  }).join('');
}

function openCategoryModal(catId = null) {
  const modal = document.getElementById('categoryModal');
  const title = document.getElementById('cat-modal-title');
  const input = document.getElementById('cat-modal-input');
  const idEl = document.getElementById('cat-modal-id');

  if (catId) {
    const cat = appState.categories.find(c => c.id === catId);
    if (!cat) return;
    idEl.value = cat.id;
    input.value = cat.name;
    title.textContent = 'تعديل اسم التصنيف';
  } else {
    idEl.value = '';
    input.value = '';
    title.textContent = 'إضافة تصنيف جديد';
  }

  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeCategoryModal() {
  document.getElementById('categoryModal')?.classList.add('hidden');
}

function saveCategoryModal() {
  const id = document.getElementById('cat-modal-id').value;
  const name = document.getElementById('cat-modal-input').value.trim();
  if (!name) return;

  if (id) {
    const cat = appState.categories.find(c => c.id === id);
    if (cat) cat.name = name;
  } else {
    appState.categories.push({ id: 'cat-' + Date.now(), name });
  }

  saveState();
  populateCategoryDropdowns();
  renderCategoryManagementUI();
  closeCategoryModal();
  showToast('تم حفظ التصنيف');
}

function confirmDeleteCategory(catId) {
  const cat = appState.categories.find(c => c.id === catId);
  if (!cat) return;

  if (confirm(`حذف تصنيف "${cat.name}"؟`)) {
    appState.categories = appState.categories.filter(c => c.id !== catId);
    appState.persons.forEach(p => { if (p.categoryId === catId) p.categoryId = ''; });
    saveState();
    populateCategoryDropdowns();
    renderCategoryManagementUI();
    renderAccountsList();
    showToast('تم حذف التصنيف');
  }
}

// ==========================================
// 9. PRINT & REPORTS PDF ENGINE
// ==========================================
function buildPersonStatementHTML(personId) {
  const person = appState.persons.find(p => p.id === personId);
  if (!person) return '';

  const logo = appState.settings.companyLogo || '';
  const companyName = appState.settings.companyName || 'دفتر محترف سوريا';
  const companyPhone = appState.settings.companyPhone || '';
  const companyFooter = appState.settings.companyFooter || '';

  const { netUSD, netSYP } = getPersonNetBalances(personId);
  const txsWithRunning = getPersonTransactionsWithRunningBalance(personId);

  const headerHTML = `
    <div style="display: flex; align-items: center; justify-content: space-between; border-bottom: 2px solid #0f172a; padding-bottom: 8px; margin-bottom: 12px;">
      <div style="display: flex; align-items: center; gap: 10px;">
        ${logo ? `<img src="${logo}" style="max-height: 45px; border-radius: 6px;" />` : ''}
        <div>
          <h1 style="font-size: 16px; font-weight: 900; margin: 0;">${escapeHTML(companyName)}</h1>
          ${companyPhone ? `<p style="font-size: 11px; margin: 2px 0; color: #475569;" dir="ltr">${escapeHTML(companyPhone)}</p>` : ''}
        </div>
      </div>
      <div style="font-size: 12px; font-weight: 800; background: #f1f5f9; padding: 4px 8px; border-radius: 6px;">كشف حساب تفصيلي</div>
    </div>
  `;

  const rows = txsWithRunning.map(tx => {
    const runningVal = tx.currency === 'USD' ? tx.runningUSD : tx.runningSYP;
    const runningStatus = runningVal === 0 ? 'متعادل' : runningVal > 0 ? getDebitTerm() : getCreditTerm();

    return `
      <tr style="border-bottom: 1px solid #e2e8f0; font-size: 11px;">
        <td style="padding: 5px; text-align: center;">${tx.date}</td>
        <td style="padding: 5px; font-weight: 800; color: ${tx.direction === 'لنا' ? '#047857' : '#b91c1c'};">${tx.direction}</td>
        <td style="padding: 5px; font-weight: 900; direction: ltr; text-align: right;">${formatCurrency(tx.amount, tx.currency)}</td>
        <td style="padding: 5px;">${escapeHTML(tx.details)}</td>
        <td style="padding: 5px; font-weight: 900; direction: ltr; text-align: right;">${formatCurrency(runningVal, tx.currency)} (${runningStatus})</td>
      </tr>
    `;
  }).join('');

  return `
    <div style="font-family: 'Cairo', sans-serif; direction: rtl; padding: 12px; color: #0f172a; max-width: 800px; margin: 0 auto; background: #fff;">
      ${headerHTML}
      <div style="margin-bottom: 10px; background: #f8fafc; padding: 8px; border-radius: 6px; font-size: 12px; font-weight: 800;">
        الاسم: ${escapeHTML(person.name)} | صافي الدولار: ${formatCurrency(netUSD, 'USD')} | صافي المحلي: ${formatCurrency(netSYP, 'SYP')}
      </div>
      <table style="width: 100%; border-collapse: collapse; margin-bottom: 12px;">
        <thead>
          <tr style="background: #0f172a; color: #fff; font-size: 11px;">
            <th style="padding: 5px;">التاريخ</th>
            <th style="padding: 5px;">النوع</th>
            <th style="padding: 5px;">المبلغ</th>
            <th style="padding: 5px;">التفاصيل</th>
            <th style="padding: 5px;">الرصيد التراكمي</th>
          </tr>
        </thead>
        <tbody>${rows || '<tr><td colspan="5" style="text-align: center; padding: 10px;">لا توجد حركات</td></tr>'}</tbody>
      </table>
      ${companyFooter ? `<div style="text-align: center; font-size: 10px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 6px;">${escapeHTML(companyFooter)}</div>` : ''}
    </div>
  `;
}

function openPrintPersonStatement(personId) {
  const htmlDoc = buildPersonStatementHTML(personId);
  const person = appState.persons.find(p => p.id === personId);
  const name = person ? person.name : 'كشف_حساب';

  if (window.AndroidNative && typeof AndroidNative.printHtml === 'function') {
    AndroidNative.printHtml(htmlDoc, `كشف_حساب_${name}`, 'a4');
  } else {
    const win = window.open('', '_blank');
    if (win) {
      win.document.write(`<html><head><title>كشف حساب ${escapeHTML(name)}</title></head><body>${htmlDoc}<script>window.onload=function(){window.print();}</script></body></html>`);
      win.document.close();
    }
  }
}

function sharePersonStatement(personId) {
  const htmlDoc = buildPersonStatementHTML(personId);
  const person = appState.persons.find(p => p.id === personId);
  const name = person ? person.name : 'كشف_حساب';

  if (window.AndroidNative && typeof AndroidNative.sharePdfToWhatsApp === 'function') {
    AndroidNative.sharePdfToWhatsApp(`كشف_حساب_${name}`, htmlDoc, 'مرفق كشف الحساب التفصيلي');
  } else {
    openPrintPersonStatement(personId);
  }
}

function exportFullSummaryPDF() {
  let html = `<div style="font-family:'Cairo',sans-serif; direction:rtl; padding:15px;"><h2 style="text-align:center;">كشف إجمالي بكل الحسابات — دفتر محترف سوريا</h2><hr/><table style="width:100%; border-collapse:collapse; font-size:12px;"><thead><tr style="background:#0f172a; color:#fff;"><th style="padding:6px;">اسم الحساب</th><th style="padding:6px;">التصنيف</th><th style="padding:6px;">رصيد الدولار</th><th style="padding:6px;">رصيد المحلي</th></tr></thead><tbody>`;

  appState.persons.forEach(p => {
    const { netUSD, netSYP } = getPersonNetBalances(p.id);
    const cat = appState.categories.find(c => c.id === p.categoryId);
    html += `<tr style="border-bottom:1px solid #e2e8f0;"><td style="padding:6px; font-weight:800;">${escapeHTML(p.name)}</td><td style="padding:6px;">${escapeHTML(cat ? cat.name : 'عام')}</td><td style="padding:6px;" dir="ltr">${formatCurrency(netUSD, 'USD')}</td><td style="padding:6px;" dir="ltr">${formatCurrency(netSYP, 'SYP')}</td></tr>`;
  });

  html += `</tbody></table></div>`;

  if (window.AndroidNative && typeof AndroidNative.printHtml === 'function') {
    AndroidNative.printHtml(html, 'تقرير_إجمالي_الحسابات', 'a4');
  } else {
    openPrintPersonStatement(appState.persons[0]?.id || '');
  }
  closeReportsModal();
}

function exportDetailedPDF() {
  exportFullSummaryPDF();
}

function exportCategoryPDF() {
  exportFullSummaryPDF();
}

// EDIT TRANSACTION MODAL
function openEditTxModal(txId) {
  const tx = appState.transactions.find(t => t.id === txId);
  if (!tx) return;

  document.getElementById('edit-tx-id').value = tx.id;
  document.getElementById('edit-tx-direction').value = tx.direction;
  document.getElementById('edit-tx-amount').value = tx.amount;
  document.getElementById('edit-tx-currency').value = tx.currency;
  document.getElementById('edit-tx-details').value = tx.details || '';
  document.getElementById('edit-tx-date').value = tx.date || todayISO();

  const modal = document.getElementById('editTxModal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeEditTxModal() {
  document.getElementById('editTxModal')?.classList.add('hidden');
}

function saveEditedTransaction(e) {
  e.preventDefault();
  if (window.PA_LIC_GATE && !window.PA_LIC_GATE.canMutate()) { window.PA_LIC_GATE.onBlocked(); return; }

  const id = document.getElementById('edit-tx-id').value;
  const tx = appState.transactions.find(t => t.id === id);
  if (!tx) return;

  const direction = document.getElementById('edit-tx-direction').value;
  const amount = parseFloat(document.getElementById('edit-tx-amount').value);
  const currency = document.getElementById('edit-tx-currency').value;
  const details = document.getElementById('edit-tx-details').value.trim();
  const date = document.getElementById('edit-tx-date').value || todayISO();

  if (isNaN(amount) || amount <= 0) { showToast('أدخل مبلغ صحيح', true); return; }

  tx.direction = direction;
  tx.amount = amount;
  tx.currency = currency;
  tx.details = details || 'بدون تفاصيل';
  tx.date = date;

  saveState();
  closeEditTxModal();
  updateGrandTotals();
  renderAccountsList();
  if (activePersonId) renderPersonBoxScreenContent(activePersonId);
  showToast('تم تعديل الحركة بنجاح');
}

function confirmDeleteTransaction(txId) {
  if (window.PA_LIC_GATE && !window.PA_LIC_GATE.canMutate()) { window.PA_LIC_GATE.onBlocked(); return; }

  if (confirm('هل أنت ألكيد من حذف هذه الحركة؟')) {
    appState.transactions = appState.transactions.filter(t => t.id !== txId);
    saveState();
    updateGrandTotals();
    renderAccountsList();
    if (activePersonId) renderPersonBoxScreenContent(activePersonId);
    showToast('تم حذف الحركة');
  }
}

// CALCULATOR LOGIC
function openCalculator(targetInputId) {
  calcTargetInputId = targetInputId;
  const inputEl = document.getElementById(targetInputId);
  calcCurrentExpr = inputEl ? inputEl.value.trim() : '';
  updateCalcDisplay();

  const modal = document.getElementById('calculatorModal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeCalculator() {
  document.getElementById('calculatorModal')?.classList.add('hidden');
}

function calcAppend(val) { calcCurrentExpr += val; updateCalcDisplay(); }
function calcClear() { calcCurrentExpr = ''; updateCalcDisplay(); }
function calcBackspace() { calcCurrentExpr = calcCurrentExpr.slice(0, -1); updateCalcDisplay(); }

function updateCalcDisplay() {
  const valEl = document.getElementById('calc-display-val');
  if (!calcCurrentExpr) { if (valEl) valEl.textContent = '0'; return; }
  try {
    const sanitized = calcCurrentExpr.replace(/[^0-9+\-*/.]/g, '');
    const result = Function('"use strict"; return (' + sanitized + ')')();
    if (valEl) valEl.textContent = isFinite(result) ? result : 'خطأ';
  } catch {
    if (valEl) valEl.textContent = calcCurrentExpr;
  }
}

function calcEvaluate() {
  try {
    const sanitized = calcCurrentExpr.replace(/[^0-9+\-*/.]/g, '');
    const result = Function('"use strict"; return (' + sanitized + ')')();
    if (isFinite(result)) { calcCurrentExpr = String(result); updateCalcDisplay(); }
  } catch {}
}

function applyCalculatorResult() {
  try {
    const sanitized = calcCurrentExpr.replace(/[^0-9+\-*/.]/g, '');
    const result = Function('"use strict"; return (' + sanitized + ')')();
    if (isFinite(result) && calcTargetInputId) {
      const inputEl = document.getElementById(calcTargetInputId);
      if (inputEl) {
        inputEl.value = result;
        if (calcTargetInputId === 'modal-add-amount') updateModalTafqeetPreview(result);
      }
      closeCalculator();
    }
  } catch {}
}

function populateCategoryDropdowns() {
  const datalist = document.getElementById('persons-datalist');
  if (datalist) {
    datalist.innerHTML = appState.persons.map(p => `<option value="${escapeHTML(p.name)}">`).join('');
  }

  const modalCat = document.getElementById('modal-add-category');
  if (modalCat) {
    let html = `<option value="">بدون تصنيف</option>`;
    appState.categories.forEach(c => {
      html += `<option value="${c.id}">${escapeHTML(c.name)}</option>`;
    });
    modalCat.innerHTML = html;
  }

  const mainFilter = document.getElementById('main-cat-filter');
  if (mainFilter) {
    let html = `<option value="ALL">كل التصنيفات</option><option value="NONE">بدون تصنيف</option>`;
    appState.categories.forEach(c => {
      html += `<option value="${c.id}">${escapeHTML(c.name)}</option>`;
    });
    mainFilter.innerHTML = html;
    mainFilter.value = selectedCategoryId;
  }

  const boxScreenCat = document.getElementById('box-screen-category');
  if (boxScreenCat) {
    let html = `<option value="">بدون تصنيف</option>`;
    appState.categories.forEach(c => {
      html += `<option value="${c.id}">${escapeHTML(c.name)}</option>`;
    });
    boxScreenCat.innerHTML = html;
  }
}

function refreshEntireUI() {
  initTheme();
  updateGrandTotals();
  populateCategoryDropdowns();
  renderAccountsList();
  updateLiveInvoicePreview();
}

document.addEventListener('DOMContentLoaded', () => {
  refreshEntireUI();
});

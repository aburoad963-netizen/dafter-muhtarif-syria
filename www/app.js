// ==========================================
// 1. STATE, THEME & STORAGE INITIALIZATION
// ==========================================
const STORAGE_KEY = 'daftar_muhtarif_syria_v4';
const THEME_KEY = 'daftar_muhtarif_syria_theme';
const GDRIVE_CLOUD_STORAGE_KEY = 'daftar_muhtarif_syria_gdrive_mirror_v4';

const DEFAULT_STATE = {
  settings: {
    companyName: 'شركة محترف سوريا للتجارة',
    companyPhone: '+963 944 000 000',
    companyFooter: 'دمشق - سوريا | نتشرف بخدمتكم دائماً',
    companyLogo: '',
    logoSize: 'md',
    logoPosition: 'side',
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
    { id: 'cat-jasim', name: 'مدينة جاسم' },
    { id: 'cat-inkhil', name: 'مدينة إنخل' }
  ],
  persons: [
    { id: 'p-1', name: 'مؤسسة الشام للطاقة', categoryId: 'cat-jasim' },
    { id: 'p-2', name: 'أبو عمر للكهربائيات', categoryId: 'cat-jasim' },
    { id: 'p-3', name: 'مطبعة الإتقان الحديثة', categoryId: 'cat-inkhil' },
    { id: 'p-4', name: 'مستودعات البراق', categoryId: '' }
  ],
  transactions: [
    {
      id: 'tx-101',
      personId: 'p-1',
      direction: 'لنا',
      amount: 1450,
      currency: 'USD',
      details: 'بطاريات ليثيوم + إنفرتر 5KW (تم تثبيت السعر بالدولار لتجنب فرق الصرف)',
      date: '2026-11-26'
    },
    {
      id: 'tx-102',
      personId: 'p-1',
      direction: 'علينا',
      amount: 450,
      currency: 'USD',
      details: 'دفعة نقدية أولى من الحساب',
      date: '2026-11-27'
    },
    {
      id: 'tx-103',
      personId: 'p-2',
      direction: 'لنا',
      amount: 620,
      currency: 'USD',
      details: 'كابلات نحاس وقواطع رئيسية',
      date: '2026-11-24'
    },
    {
      id: 'tx-104',
      personId: 'p-3',
      direction: 'علينا',
      amount: 3250000,
      currency: 'SYP',
      details: 'طباعة فواتير وسجلات وكرتون تغليف بالليرة السورية',
      date: '2026-11-25'
    },
    {
      id: 'tx-105',
      personId: 'p-4',
      direction: 'علينا',
      amount: 850,
      currency: 'USD',
      details: 'بضاعة أمانة برسم التصريف',
      date: '2026-11-22'
    }
  ]
};

let appState = JSON.parse(localStorage.getItem(STORAGE_KEY)) || DEFAULT_STATE;
if (!appState.settings) appState.settings = { ...DEFAULT_STATE.settings };
if (!appState.settings.companyLogo) appState.settings.companyLogo = '';
if (!appState.settings.logoSize) appState.settings.logoSize = 'md';
if (!appState.settings.logoPosition) appState.settings.logoPosition = 'side';

let selectedCategoryId = 'ALL';  // ALL | NONE | cat-xxx
let balanceFilter = 'ALL';       // ALL | لنا | علينا
let activePersonId = null;

// Multi-Select & Move State
let multiSelectMode = false;
let selectedPersonIds = new Set();
let moveContext = { mode: 'SINGLE', personIds: [], sourceCategoryId: '' };

// Calculator State
let calcTargetInputId = null;
let calcCurrentExpr = '';

// Initialize Theme
function initTheme() {
  const savedTheme = localStorage.getItem(THEME_KEY);
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const isDark = savedTheme ? savedTheme === 'dark' : prefersDark;
  applyTheme(isDark);
}

function applyTheme(isDark) {
  const html = document.documentElement;
  const label = document.getElementById('theme-label');
  if (isDark) {
    html.classList.add('dark');
    if (label) label.textContent = 'نهاري';
  } else {
    html.classList.remove('dark');
    if (label) label.textContent = 'ليلي';
  }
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

function updateLocalCurrencyLabels() {
  const sym = getLocalCurrencySymbol();

  const lanaLabel = document.getElementById('total-lana-local-label');
  const alaynaLabel = document.getElementById('total-alayna-local-label');
  if (lanaLabel) lanaLabel.textContent = `بالعملة المحلية (${sym})`;
  if (alaynaLabel) alaynaLabel.textContent = `بالعملة المحلية (${sym})`;

  const optTx = document.getElementById('opt-tx-local-currency');
  const optBox = document.getElementById('opt-box-local-currency');
  const optEdit = document.getElementById('opt-edit-local-currency');
  if (optTx) optTx.textContent = `عملة محلية (${sym})`;
  if (optBox) optBox.textContent = sym;
  if (optEdit) optEdit.textContent = `عملة محلية (${sym})`;

  const boxTitle = document.getElementById('screen-net-local-title');
  if (boxTitle) boxTitle.textContent = `صافي الرصيد بالعملة المحلية (${sym})`;
}

function showToast(message, isError = false) {
  const toast = document.getElementById('toast');
  const text = document.getElementById('toast-text');
  const icon = document.getElementById('toast-icon');
  if (!toast || !text || !icon) return;
  text.textContent = message;
  icon.className = isError ? 'text-rose-400 shrink-0' : 'text-emerald-400 shrink-0';
  toast.classList.remove('translate-y-28', 'opacity-0');
  setTimeout(() => {
    toast.classList.add('translate-y-28', 'opacity-0');
  }, 3000);
}

// ==========================================
// 2. CURRENCY BALANCE & RUNNING BALANCE CALCULATIONS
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
}

// ==========================================
// 3. SCREEN & VIEW NAVIGATION
// ==========================================
function showMainScreen() {
  document.getElementById('main-screen').classList.remove('hidden');
  document.getElementById('person-box-screen').classList.add('hidden');
  document.getElementById('settings-screen').classList.add('hidden');
  window.scrollTo(0, 0);
}

function openPersonBoxScreen(personId) {
  const person = appState.persons.find(p => p.id === personId);
  if (!person) return;
  activePersonId = personId;

  document.getElementById('main-screen').classList.add('hidden');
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
  document.getElementById('main-screen').classList.add('hidden');
  document.getElementById('person-box-screen').classList.add('hidden');
  document.getElementById('settings-screen').classList.remove('hidden');

  const currentSym = getLocalCurrencySymbol();
  const symEl = document.getElementById('set-localCurrencySymbol');
  if (symEl) {
    symEl.value = currentSym;
    syncPresetDropdownWithInput(currentSym);
  }

  const nameEl = document.getElementById('set-companyName');
  if (nameEl) nameEl.value = appState.settings.companyName || '';

  const phoneEl = document.getElementById('set-companyPhone');
  if (phoneEl) phoneEl.value = appState.settings.companyPhone || '';

  const footerEl = document.getElementById('set-companyFooter');
  if (footerEl) footerEl.value = appState.settings.companyFooter || '';

  const sizeEl = document.getElementById('set-logoSize');
  if (sizeEl) sizeEl.value = appState.settings.logoSize || 'md';

  const posEl = document.getElementById('set-logoPosition');
  if (posEl) posEl.value = appState.settings.logoPosition || 'side';

  updateLiveInvoicePreview();
  renderCategoryManagementUI();

  window.scrollTo(0, 0);
}

function closeSettingsScreen() {
  showMainScreen();
}

function scrollToQuickAdd() {
  showMainScreen();
  const section = document.getElementById('quickAddSection');
  if (section) section.scrollIntoView({ behavior: 'smooth' });
  const input = document.getElementById('tx-person');
  if (input) setTimeout(() => input.focus(), 300);
}

function scrollToDebtors() {
  showMainScreen();
  setBalanceFilter('لنا');
  const section = document.getElementById('deptors-section');
  if (section) section.scrollIntoView({ behavior: 'smooth' });
}

function scrollToCreditors() {
  showMainScreen();
  setBalanceFilter('علينا');
  const section = document.getElementById('creditors-section');
  if (section) section.scrollIntoView({ behavior: 'smooth' });
}

function showAllSections() {
  showMainScreen();
  setBalanceFilter('ALL');
  setCategoryFilter('ALL');
  const searchInput = document.getElementById('search-input');
  if (searchInput) searchInput.value = '';
  renderPersonBoxes();
}

// Hardware Back Button Integration
window.handleAndroidBack = function() {
  const editModal = document.getElementById('editTxModal');
  if (editModal && !editModal.classList.contains('hidden')) {
    closeEditTxModal(); return true;
  }
  const calcModal = document.getElementById('calculatorModal');
  if (calcModal && !calcModal.classList.contains('hidden')) {
    closeCalculator(); return true;
  }
  const catModal = document.getElementById('categoryModal');
  if (catModal && !catModal.classList.contains('hidden')) {
    closeCategoryModal(); return true;
  }
  const personScreen = document.getElementById('person-box-screen');
  if (personScreen && !personScreen.classList.contains('hidden')) {
    closePersonBoxScreen(); return true;
  }
  const settingsScreen = document.getElementById('settings-screen');
  if (settingsScreen && !settingsScreen.classList.contains('hidden')) {
    closeSettingsScreen(); return true;
  }
  return false;
};

// ==========================================
// 4. CATEGORIES & PERSONS RENDERING
// ==========================================
function populateCategoryDropdowns() {
  const selects = ['tx-category', 'main-cat-filter', 'box-screen-category'];
  selects.forEach(selectId => {
    const el = document.getElementById(selectId);
    if (!el) return;

    if (selectId === 'main-cat-filter') {
      let html = `<option value="ALL">كل التصنيفات</option>`;
      html += `<option value="NONE">بدون تصنيف</option>`;
      appState.categories.forEach(c => {
        html += `<option value="${c.id}">${escapeHTML(c.name)}</option>`;
      });
      el.innerHTML = html;
      el.value = selectedCategoryId;
    } else {
      let html = selectId === 'box-screen-category' ? '' : `<option value="">بدون تصنيف</option>`;
      if (selectId === 'box-screen-category') html += `<option value="">بدون تصنيف</option>`;
      appState.categories.forEach(c => {
        html += `<option value="${c.id}">${escapeHTML(c.name)}</option>`;
      });
      el.innerHTML = html;
    }
  });

  const datalist = document.getElementById('persons-datalist');
  if (datalist) {
    datalist.innerHTML = appState.persons.map(p => `<option value="${escapeHTML(p.name)}">`).join('');
  }
}

function setCategoryFilter(catId) {
  selectedCategoryId = catId;
  renderPersonBoxes();
}

function setBalanceFilter(filter) {
  balanceFilter = filter;
  ['ALL', 'لنا', 'علينا'].forEach(f => {
    const btn = document.getElementById(`filter-${f}`);
    if (btn) {
      if (f === filter) {
        btn.className = 'h-8 px-2.5 rounded-lg bg-brand-800 dark:bg-brand-600 text-white transition cursor-pointer';
      } else {
        btn.className = 'h-8 px-2.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 transition cursor-pointer';
      }
    }
  });
  renderPersonBoxes();
}

function syncCategoryForExistingPerson(name) {
  const trimmed = name.trim();
  const existing = appState.persons.find(p => p.name.trim() === trimmed);
  const catSelect = document.getElementById('tx-category');
  if (existing && catSelect) {
    catSelect.value = existing.categoryId || '';
  }
}

function renderPersonBoxes() {
  const query = (document.getElementById('search-input')?.value || '').trim().toLowerCase();

  let filtered = appState.persons.filter(person => {
    if (selectedCategoryId === 'NONE' && person.categoryId) return false;
    if (selectedCategoryId !== 'ALL' && selectedCategoryId !== 'NONE' && person.categoryId !== selectedCategoryId) return false;

    if (query) {
      const nameMatch = person.name.toLowerCase().includes(query);
      const txMatch = appState.transactions.some(t => t.personId === person.id && (t.details || '').toLowerCase().includes(query));
      if (!nameMatch && !txMatch) return false;
    }

    return true;
  });

  // Separate persons into Debtors (لنا), Creditors (علينا), and Balanced (0)
  const debtors = [];
  const creditors = [];
  const others = [];

  filtered.forEach(person => {
    const { netUSD, netSYP } = getPersonNetBalances(person.id);
    const isDebtor = netUSD > 0 || netSYP > 0;
    const isCreditor = netUSD < 0 || netSYP < 0;

    if (balanceFilter === 'لنا' && !isDebtor) return;
    if (balanceFilter === 'علينا' && !isCreditor) return;

    if (isDebtor) debtors.push(person);
    else if (isCreditor) creditors.push(person);
    else others.push(person);
  });

  document.getElementById('debtors-count').textContent = debtors.length;
  document.getElementById('creditors-count').textContent = creditors.length;

  renderPersonsListIntoContainer('debtors-list', debtors);
  renderPersonsListIntoContainer('creditors-list', creditors);

  const othersSection = document.getElementById('others-section');
  if (others.length > 0 && balanceFilter === 'ALL') {
    othersSection.classList.remove('hidden');
    renderPersonsListIntoContainer('others-list', others);
  } else {
    othersSection.classList.add('hidden');
  }
}

function renderPersonsListIntoContainer(containerId, personsList) {
  const container = document.getElementById(containerId);
  if (!container) return;

  if (personsList.length === 0) {
    container.innerHTML = `<div class="p-4 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-center text-xs font-bold text-slate-400">لا توجد حسابات مسجلة في هذا القسم</div>`;
    return;
  }

  container.innerHTML = personsList.map(person => {
    const { netUSD, netSYP, count } = getPersonNetBalances(person.id);
    const category = appState.categories.find(c => c.id === person.categoryId);
    const catName = category ? category.name : 'بدون تصنيف';

    const hasUSD = netUSD !== 0;
    const hasSYP = netSYP !== 0;

    let usdHTML = hasUSD ? `
      <div class="text-right">
        <span class="text-[10px] font-bold text-slate-400 block">$ دولار</span>
        <span class="text-xs sm:text-sm font-black tabular-nums ${netUSD > 0 ? 'text-[#15803d] dark:text-emerald-400' : 'text-[#b91c1c] dark:text-rose-400'}">
          ${formatCurrency(netUSD, 'USD')} (${netUSD > 0 ? 'لنا' : 'علينا'})
        </span>
      </div>
    ` : '';

    let sypHTML = hasSYP ? `
      <div class="text-right">
        <span class="text-[10px] font-bold text-slate-400 block">عملة محلية</span>
        <span class="text-xs sm:text-sm font-black tabular-nums ${netSYP > 0 ? 'text-[#15803d] dark:text-emerald-400' : 'text-[#b91c1c] dark:text-rose-400'}">
          ${formatCurrency(netSYP, 'SYP')} (${netSYP > 0 ? 'لنا' : 'علينا'})
        </span>
      </div>
    ` : '';

    let fallbackZeroHTML = (!hasUSD && !hasSYP) ? `
      <span class="text-xs font-black text-slate-400">متعادل (0.00)</span>
    ` : '';

    return `
      <div class="bg-white dark:bg-[#111827] rounded-2xl p-3.5 border border-slate-200 dark:border-slate-800 shadow-xs hover:border-brand-500/50 transition flex flex-col justify-between gap-3">
        <div class="flex items-center justify-between gap-2.5">
          <div onclick="openPersonBoxScreen('${person.id}')" class="flex items-center gap-2.5 min-w-0 cursor-pointer flex-1">
            <div class="w-10 h-10 rounded-xl bg-brand-50 dark:bg-brand-900/50 text-brand-800 dark:text-blue-300 border border-brand-200 dark:border-brand-800 flex items-center justify-center font-black text-sm shrink-0">
              ${escapeHTML(person.name.charAt(0))}
            </div>
            <div class="min-w-0">
              <h4 class="text-xs sm:text-sm font-black text-slate-900 dark:text-white truncate">${escapeHTML(person.name)}</h4>
              <div class="flex items-center gap-1.5 mt-0.5">
                <span class="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  ${escapeHTML(catName)}
                </span>
                <span class="text-[10px] font-bold text-slate-400">(${count} حركة)</span>
              </div>
            </div>
          </div>

          <div onclick="openPersonBoxScreen('${person.id}')" class="cursor-pointer shrink-0">
            ${usdHTML}
            ${sypHTML}
            ${fallbackZeroHTML}
          </div>
        </div>

        <div class="grid grid-cols-3 gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          <button type="button" onclick="openPersonBoxScreen('${person.id}')" class="col-span-1 h-9 px-2 rounded-xl bg-brand-800 dark:bg-brand-600 hover:bg-brand-900 text-white text-[11px] font-black flex items-center justify-center gap-1 transition cursor-pointer">
            <span>فتح الصندوق</span>
          </button>
          <button type="button" onclick="openPrintPersonStatement('${person.id}')" class="h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-extrabold flex items-center justify-center gap-1 transition cursor-pointer">
            <span>طباعة</span>
          </button>
          <button type="button" onclick="sharePersonStatement('${person.id}')" class="h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950 text-[#15803d] dark:text-emerald-400 text-[11px] font-extrabold flex items-center justify-center gap-1 transition cursor-pointer">
            <span>مشاركة</span>
          </button>
        </div>
      </div>
    `;
  }).join('');
}

// ==========================================
// 5. TRANSACTIONS MANAGEMENT & FULL SCREEN BOX
// ==========================================
function handleAddTransaction(e) {
  e.preventDefault();
  if (window.PA_LIC_GATE && !window.PA_LIC_GATE.canMutate()) { window.PA_LIC_GATE.onBlocked(); return; }

  const personName = document.getElementById('tx-person').value.trim();
  const direction = document.getElementById('tx-direction').value;
  const categoryId = document.getElementById('tx-category').value;
  const amount = parseFloat(document.getElementById('tx-amount').value);
  const currency = document.getElementById('tx-currency').value;
  const details = document.getElementById('tx-details').value.trim();
  const date = document.getElementById('tx-date').value || todayISO();

  if (!personName) {
    showToast('يرجى إدخال اسم الشخص أو الجهة', true);
    return;
  }
  if (isNaN(amount) || amount <= 0) {
    showToast('يرجى إدخال مبلغ صحيح أكبر من الصفر', true);
    return;
  }

  let person = appState.persons.find(p => p.name.trim() === personName);
  if (!person) {
    person = {
      id: 'p-' + Date.now(),
      name: personName,
      categoryId: categoryId || ''
    };
    appState.persons.push(person);
  } else if (categoryId && !person.categoryId) {
    person.categoryId = categoryId;
  }

  appState.transactions.unshift({
    id: 'tx-' + Date.now(),
    personId: person.id,
    direction,
    amount,
    currency,
    details: details || 'بدون تفاصيل إضافية',
    date
  });

  saveState();
  document.getElementById('tx-person').value = '';
  document.getElementById('tx-amount').value = '';
  document.getElementById('tx-details').value = '';
  document.getElementById('tx-date').value = todayISO();

  updateGrandTotals();
  populateCategoryDropdowns();
  renderPersonBoxes();
  showToast(`تم حفظ الحركة بنجاح للصندوق "${person.name}"`);
}

function handleAddTransactionInsideBox(e) {
  e.preventDefault();
  if (window.PA_LIC_GATE && !window.PA_LIC_GATE.canMutate()) { window.PA_LIC_GATE.onBlocked(); return; }
  const person = appState.persons.find(p => p.id === activePersonId);
  if (!person) return;

  const direction = document.getElementById('box-add-direction').value;
  const currency = document.getElementById('box-add-currency').value;
  const amount = parseFloat(document.getElementById('box-add-amount').value);
  const details = document.getElementById('box-add-details').value.trim();
  const date = document.getElementById('box-add-date').value || todayISO();

  if (isNaN(amount) || amount <= 0) {
    showToast('يرجى إدخال مبلغ صحيح أكبر من الصفر', true);
    return;
  }

  appState.transactions.unshift({
    id: 'tx-' + Date.now(),
    personId: person.id,
    direction,
    amount,
    currency,
    details: details || 'بدون تفاصيل إضافية',
    date
  });

  saveState();
  document.getElementById('box-add-amount').value = '';
  document.getElementById('box-add-details').value = '';
  document.getElementById('box-add-date').value = todayISO();

  updateGrandTotals();
  renderPersonBoxes();
  renderPersonBoxScreenContent(person.id);
  showToast(`تم إضافة الحركة بنجاح`);
}

function renderPersonBoxScreenContent(personId) {
  const person = appState.persons.find(p => p.id === personId);
  if (!person) return;

  document.getElementById('box-screen-avatar').textContent = person.name.charAt(0);
  document.getElementById('box-screen-name').textContent = person.name;

  const catSelect = document.getElementById('box-screen-category');
  if (catSelect) catSelect.value = person.categoryId || '';

  const { netUSD, netSYP } = getPersonNetBalances(personId);
  const usdAmountEl = document.getElementById('screen-net-usd-amount');
  const usdStatusEl = document.getElementById('screen-net-usd-status');
  const sypAmountEl = document.getElementById('screen-net-syp-amount');
  const sypStatusEl = document.getElementById('screen-net-syp-status');

  if (usdAmountEl) {
    usdAmountEl.textContent = formatCurrency(netUSD, 'USD');
    usdAmountEl.className = 'text-xl sm:text-2xl font-black tabular-nums ' + (netUSD > 0 ? 'text-[#15803d] dark:text-emerald-400' : netUSD < 0 ? 'text-[#b91c1c] dark:text-rose-400' : 'text-slate-900 dark:text-white');
  }
  if (usdStatusEl) usdStatusEl.textContent = netUSD === 0 ? 'متعادل' : netUSD > 0 ? 'لنا (مدين)' : 'علينا (دائن)';

  if (sypAmountEl) {
    sypAmountEl.textContent = formatCurrency(netSYP, 'SYP');
    sypAmountEl.className = 'text-xl sm:text-2xl font-black tabular-nums ' + (netSYP > 0 ? 'text-[#15803d] dark:text-emerald-400' : netSYP < 0 ? 'text-[#b91c1c] dark:text-rose-400' : 'text-slate-900 dark:text-white');
  }
  if (sypStatusEl) sypStatusEl.textContent = netSYP === 0 ? 'متعادل' : netSYP > 0 ? 'لنا (مدين)' : 'علينا (دائن)';

  // Chronological transactions list with RUNNING CUMULATIVE BALANCES
  const txsWithRunning = getPersonTransactionsWithRunningBalance(personId);
  const searchVal = (document.getElementById('box-tx-search')?.value || '').trim().toLowerCase();

  const filteredTxs = txsWithRunning.filter(tx => {
    if (!searchVal) return true;
    return (tx.details || '').toLowerCase().includes(searchVal) || tx.date.includes(searchVal) || String(tx.amount).includes(searchVal);
  });

  const list = document.getElementById('box-transactions-list');
  if (!list) return;

  if (filteredTxs.length === 0) {
    list.innerHTML = `<div class="text-center py-10 text-xs font-bold text-slate-400 bg-white dark:bg-[#111827] rounded-2xl border border-slate-200 dark:border-slate-800">لا توجد حركات مسجلة بعد في هذا الحساب</div>`;
  } else {
    list.innerHTML = filteredTxs.map(tx => {
      const runningVal = tx.currency === 'USD' ? tx.runningUSD : tx.runningSYP;
      const runningStatus = runningVal === 0 ? 'متعادل' : runningVal > 0 ? 'لنا' : 'علينا';

      return `
        <div class="bg-white dark:bg-[#111827] rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div class="space-y-1 min-w-0">
            <div class="flex items-center gap-2">
              <span class="px-2 py-0.5 rounded-md text-[10px] font-black ${tx.direction === 'لنا' ? 'bg-emerald-50 dark:bg-emerald-950 text-[#15803d] dark:text-emerald-400' : 'bg-rose-50 dark:bg-rose-950 text-[#b91c1c] dark:text-rose-400'}">${tx.direction}</span>
              <span class="text-sm font-black tabular-nums text-slate-900 dark:text-white">${formatCurrency(tx.amount, tx.currency)}</span>
              <span class="text-[10px] font-bold text-slate-400">(${tx.date})</span>
            </div>
            <p class="text-xs font-bold text-slate-600 dark:text-slate-300 truncate">${escapeHTML(tx.details)}</p>

            <div class="pt-1 flex items-center gap-2 text-[11px] font-extrabold text-slate-500 dark:text-slate-400">
              <span>الرصيد التراكمي بعد الحركة:</span>
              <span class="tabular-nums ${runningVal > 0 ? 'text-[#15803d] dark:text-emerald-400 font-black' : runningVal < 0 ? 'text-[#b91c1c] dark:text-rose-400 font-black' : 'font-bold'}">
                ${formatCurrency(runningVal, tx.currency)} (${runningStatus})
              </span>
            </div>
          </div>

          <div class="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
            <button type="button" onclick="openEditTxModal('${tx.id}')" title="تعديل" class="h-8.5 px-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-brand-50 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1 cursor-pointer">
              <span>تعديل</span>
            </button>
            <button type="button" onclick="confirmDeleteTransaction('${tx.id}')" title="حذف" class="h-8.5 px-2.5 rounded-lg bg-rose-50 dark:bg-rose-950 hover:bg-rose-100 text-[#b91c1c] dark:text-rose-400 text-xs font-bold flex items-center gap-1 cursor-pointer">
              <span>حذف</span>
            </button>
          </div>
        </div>
      `;
    }).join('');
  }

  const countEl = document.getElementById('box-tx-count');
  if (countEl) countEl.textContent = `عدد الحركات: ${filteredTxs.length}`;
}

function deleteCurrentPersonBox() {
  if (!activePersonId) return;
  const person = appState.persons.find(p => p.id === activePersonId);
  if (!person) return;

  if (confirm(`هل أنت ألكيد من حذف صندوق "${person.name}" وكافة الحركات المسجلة بداخله؟`)) {
    appState.persons = appState.persons.filter(p => p.id !== activePersonId);
    appState.transactions = appState.transactions.filter(t => t.personId !== activePersonId);
    saveState();
    updateGrandTotals();
    populateCategoryDropdowns();
    renderPersonBoxes();
    closePersonBoxScreen();
    showToast(`تم حذف صندوق "${person.name}" بالكامل`);
  }
}

// ==========================================
// 6. LOGO & INVOICE PREVIEW MANAGEMENT
// ==========================================
function handleLogoUpload(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  if (!file.type.startsWith('image/')) {
    showToast('يرجى اختيار ملف صورة صالح', true);
    return;
  }

  const reader = new FileReader();
  reader.onload = function(e) {
    const img = new Image();
    img.onload = function() {
      const canvas = document.createElement('canvas');
      const maxDim = 320;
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
      const compressedBase64 = canvas.toDataURL('image/png', 0.85);

      appState.settings.companyLogo = compressedBase64;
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

function updateLogoSize(val) {
  appState.settings.logoSize = val;
  saveState();
  updateLiveInvoicePreview();
}

function updateLogoPosition(val) {
  appState.settings.logoPosition = val;
  saveState();
  updateLiveInvoicePreview();
}

function updateLiveInvoicePreview() {
  const name = (document.getElementById('set-companyName')?.value || appState.settings.companyName || '').trim() || 'اسم الشركة / المتجر';
  const phone = (document.getElementById('set-companyPhone')?.value || appState.settings.companyPhone || '').trim() || '+963 9XX XXX XXX';
  const footer = (document.getElementById('set-companyFooter')?.value || appState.settings.companyFooter || '').trim() || 'ملاحظة أسفل الفاتورة';
  const logo = appState.settings.companyLogo || '';
  const logoSize = appState.settings.logoSize || 'md';
  const logoPos = appState.settings.logoPosition || 'side';

  const deleteBtn = document.getElementById('delete-logo-btn');
  if (deleteBtn) {
    if (logo) deleteBtn.classList.remove('hidden');
    else deleteBtn.classList.add('hidden');
  }

  let logoHeight = 'h-12';
  if (logoSize === 'sm') logoHeight = 'h-8';
  if (logoSize === 'lg') logoHeight = 'h-16';

  const previewBox = document.getElementById('live-preview-box');
  if (!previewBox) return;

  if (logo && logoPos === 'center') {
    previewBox.innerHTML = `
      <div class="text-center space-y-1">
        <img src="${logo}" class="${logoHeight} mx-auto object-contain mb-1" />
        <div class="text-base font-black text-slate-900 dark:text-white">${escapeHTML(name)}</div>
        <div class="text-xs font-bold text-slate-600 dark:text-slate-300" dir="ltr">${escapeHTML(phone)}</div>
        <div class="text-[11px] text-slate-500 dark:text-slate-400">${escapeHTML(footer)}</div>
      </div>
    `;
  } else if (logo) {
    previewBox.innerHTML = `
      <div class="flex items-center justify-between gap-3">
        <div class="flex items-center gap-3">
          <img src="${logo}" class="${logoHeight} object-contain rounded-lg shrink-0" />
          <div>
            <div class="text-base font-black text-slate-900 dark:text-white">${escapeHTML(name)}</div>
            <div class="text-xs font-bold text-slate-600 dark:text-slate-300" dir="ltr">${escapeHTML(phone)}</div>
            <div class="text-[11px] text-slate-500 dark:text-slate-400">${escapeHTML(footer)}</div>
          </div>
        </div>
        <span class="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-extrabold text-slate-700 dark:text-slate-300 shrink-0">كشف حساب</span>
      </div>
    `;
  } else {
    previewBox.innerHTML = `
      <div class="flex items-center justify-between gap-3 text-center sm:text-right">
        <div>
          <div class="text-base font-black text-slate-900 dark:text-white">${escapeHTML(name)}</div>
          <div class="text-xs font-bold text-slate-600 dark:text-slate-300" dir="ltr">${escapeHTML(phone)}</div>
          <div class="text-[11px] text-slate-500 dark:text-slate-400">${escapeHTML(footer)}</div>
        </div>
        <span class="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-extrabold text-slate-700 dark:text-slate-300 shrink-0">كشف حساب</span>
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

  saveState();
  updateLocalCurrencyLabels();
  updateGrandTotals();
  renderPersonBoxes();
  closeSettingsScreen();
  showToast('تم حفظ كافة إعدادات البرنامج بنجاح');
}

// ==========================================
// 7. CATEGORY MANAGEMENT IN SETTINGS
// ==========================================
function renderCategoryManagementUI() {
  const container = document.getElementById('settings-categories-list');
  if (!container) return;

  if (appState.categories.length === 0) {
    container.innerHTML = `<div class="text-xs text-slate-400 text-center py-4">لا توجد تصنيفات معرفة بعد</div>`;
    return;
  }

  container.innerHTML = appState.categories.map(cat => {
    const memberCount = appState.persons.filter(p => p.categoryId === cat.id).length;
    return `
      <div class="p-3 bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
        <div>
          <span class="font-black text-slate-900 dark:text-white text-xs sm:text-sm">${escapeHTML(cat.name)}</span>
          <span class="text-[11px] font-bold text-slate-500 dark:text-slate-400 block mt-0.5">(${memberCount} شخص)</span>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button type="button" onclick="openCategoryModal('${cat.id}')" class="h-8 px-2.5 rounded-lg bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold border border-slate-300 dark:border-slate-700 cursor-pointer">تعديل الاسم</button>
          <button type="button" onclick="confirmDeleteCategory('${cat.id}')" class="h-8 px-2.5 rounded-lg bg-rose-50 text-[#b91c1c] text-xs font-bold cursor-pointer">حذف</button>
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
  setTimeout(() => input.focus(), 100);
}

function closeCategoryModal() {
  const modal = document.getElementById('categoryModal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function saveCategoryModal() {
  const id = document.getElementById('cat-modal-id').value;
  const name = document.getElementById('cat-modal-input').value.trim();
  if (!name) {
    showToast('يرجى كتابة اسم التصنيف', true);
    return;
  }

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
  showToast('تم حفظ التصنيف بنجاح');
}

function confirmDeleteCategory(catId) {
  const cat = appState.categories.find(c => c.id === catId);
  if (!cat) return;

  if (confirm(`هل أنت ألكيد من حذف تصنيف "${cat.name}"؟ سيتم تحويل جميع الأشخاص في هذا التصنيف إلى "بدون تصنيف".`)) {
    appState.categories = appState.categories.filter(c => c.id !== catId);
    appState.persons.forEach(p => {
      if (p.categoryId === catId) p.categoryId = '';
    });
    saveState();
    populateCategoryDropdowns();
    renderCategoryManagementUI();
    renderPersonBoxes();
    showToast(`تم حذف تصنيف "${cat.name}"`);
  }
}

// ==========================================
// 8. PRINT & STATEMENT GENERATION WITH LOGO
// ==========================================
function buildPersonStatementHTML(personId) {
  const person = appState.persons.find(p => p.id === personId);
  if (!person) return '';

  const logo = appState.settings.companyLogo || '';
  const logoSize = appState.settings.logoSize || 'md';
  const logoPos = appState.settings.logoPosition || 'side';
  const companyName = appState.settings.companyName || 'دفتر محترف سوريا';
  const companyPhone = appState.settings.companyPhone || '';
  const companyFooter = appState.settings.companyFooter || '';

  let logoHeight = '50px';
  if (logoSize === 'sm') logoHeight = '35px';
  if (logoSize === 'lg') logoHeight = '70px';

  const { netUSD, netSYP } = getPersonNetBalances(personId);
  const txsWithRunning = getPersonTransactionsWithRunningBalance(personId);

  let headerHTML = '';
  if (logo && logoPos === 'center') {
    headerHTML = `
      <div style="text-align: center; margin-bottom: 12px; border-bottom: 2px solid #0f172a; padding-bottom: 8px;">
        <img src="${logo}" style="max-height: ${logoHeight}; margin: 0 auto 6px auto; display: block;" />
        <h1 style="font-size: 18px; font-weight: 900; margin: 0; color: #0f172a;">${escapeHTML(companyName)}</h1>
        ${companyPhone ? `<p style="font-size: 12px; margin: 2px 0; color: #475569;" dir="ltr">${escapeHTML(companyPhone)}</p>` : ''}
      </div>
    `;
  } else if (logo) {
    headerHTML = `
      <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 12px; border-bottom: 2px solid #0f172a; padding-bottom: 8px;">
        <div style="display: flex; align-items: center; gap: 12px;">
          <img src="${logo}" style="max-height: ${logoHeight}; border-radius: 6px;" />
          <div>
            <h1 style="font-size: 18px; font-weight: 900; margin: 0; color: #0f172a;">${escapeHTML(companyName)}</h1>
            ${companyPhone ? `<p style="font-size: 12px; margin: 2px 0; color: #475569;" dir="ltr">${escapeHTML(companyPhone)}</p>` : ''}
          </div>
        </div>
        <div style="text-align: left;">
          <span style="font-size: 12px; font-weight: 800; background: #f1f5f9; padding: 4px 8px; border-radius: 6px; color: #0f172a;">كشف حساب مالـي</span>
        </div>
      </div>
    `;
  } else {
    headerHTML = `
      <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; border-bottom: 2px solid #0f172a; padding-bottom: 8px;">
        <div>
          <h1 style="font-size: 18px; font-weight: 900; margin: 0; color: #0f172a;">${escapeHTML(companyName)}</h1>
          ${companyPhone ? `<p style="font-size: 12px; margin: 2px 0; color: #475569;" dir="ltr">${escapeHTML(companyPhone)}</p>` : ''}
        </div>
        <div style="text-align: left;">
          <span style="font-size: 12px; font-weight: 800; background: #f1f5f9; padding: 4px 8px; border-radius: 6px; color: #0f172a;">كشف حساب مالـي</span>
        </div>
      </div>
    `;
  }

  const tableRows = txsWithRunning.map(tx => {
    const runningVal = tx.currency === 'USD' ? tx.runningUSD : tx.runningSYP;
    const runningStatus = runningVal === 0 ? 'متعادل' : runningVal > 0 ? 'لنا' : 'علينا';

    return `
      <tr style="border-bottom: 1px solid #e2e8f0; font-size: 11px;">
        <td style="padding: 6px; text-align: center; font-weight: 800;">${tx.date}</td>
        <td style="padding: 6px; font-weight: 800; color: ${tx.direction === 'لنا' ? '#047857' : '#b91c1c'};">${tx.direction}</td>
        <td style="padding: 6px; font-weight: 900; direction: ltr; text-align: right;">${formatCurrency(tx.amount, tx.currency)}</td>
        <td style="padding: 6px; font-weight: 600; color: #334155;">${escapeHTML(tx.details)}</td>
        <td style="padding: 6px; font-weight: 900; direction: ltr; text-align: right; color: ${runningVal > 0 ? '#047857' : runningVal < 0 ? '#b91c1c' : '#0f172a'};">
          ${formatCurrency(runningVal, tx.currency)} (${runningStatus})
        </td>
      </tr>
    `;
  }).join('');

  return `
    <div style="font-family: 'Cairo', sans-serif; direction: rtl; padding: 15px; color: #0f172a; max-width: 800px; margin: 0 auto; background: #fff;">
      ${headerHTML}

      <div style="margin-bottom: 12px; background: #f8fafc; padding: 10px; border-radius: 8px; border: 1px solid #e2e8f0;">
        <h2 style="font-size: 15px; font-weight: 900; margin: 0 0 4px 0;">العميل / الحساب: ${escapeHTML(person.name)}</h2>
        <div style="display: flex; gap: 20px; font-size: 12px; font-weight: 800; margin-top: 6px;">
          <span>صافي الدولار: <b style="color: ${netUSD > 0 ? '#047857' : netUSD < 0 ? '#b91c1c' : '#0f172a'};">${formatCurrency(netUSD, 'USD')} (${netUSD === 0 ? 'متعادل' : netUSD > 0 ? 'لنا' : 'علينا'})</b></span>
          <span>صافي المحلي: <b style="color: ${netSYP > 0 ? '#047857' : netSYP < 0 ? '#b91c1c' : '#0f172a'};">${formatCurrency(netSYP, 'SYP')} (${netSYP === 0 ? 'متعادل' : netSYP > 0 ? 'لنا' : 'علينا'})</b></span>
        </div>
      </div>

      <table style="width: 100%; border-collapse: collapse; margin-bottom: 15px;">
        <thead>
          <tr style="background: #0f172a; color: #fff; font-size: 11px; font-weight: 900;">
            <th style="padding: 6px; text-align: center;">التاريخ</th>
            <th style="padding: 6px; text-align: right;">النوع</th>
            <th style="padding: 6px; text-align: right;">المبلغ والعملة</th>
            <th style="padding: 6px; text-align: right;">التفاصيل والمادة</th>
            <th style="padding: 6px; text-align: right;">الرصيد التراكمي</th>
          </tr>
        </thead>
        <tbody>
          ${tableRows || '<tr><td colspan="5" style="text-align: center; padding: 15px;">لا توجد حركات</td></tr>'}
        </tbody>
      </table>

      ${companyFooter ? `<div style="text-align: center; font-size: 11px; font-weight: 700; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 8px;">${escapeHTML(companyFooter)}</div>` : ''}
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
      win.document.write(`<html><head><title>كشف حساب ${escapeHTML(name)}</title><style>@media print { body { padding: 0; } }</style></head><body>${htmlDoc}<script>window.onload=function(){window.print();}</script></body></html>`);
      win.document.close();
    } else {
      showToast('يرجى السماح بالنوافذ المنبثقة للطباعة', true);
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
  const modal = document.getElementById('editTxModal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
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

  if (isNaN(amount) || amount <= 0) {
    showToast('يرجى إدخال مبلغ صحيح أكبر من الصفر', true);
    return;
  }

  tx.direction = direction;
  tx.amount = amount;
  tx.currency = currency;
  tx.details = details || 'بدون تفاصيل إضافية';
  tx.date = date;

  saveState();
  closeEditTxModal();
  updateGrandTotals();
  renderPersonBoxes();
  if (activePersonId) renderPersonBoxScreenContent(activePersonId);
  showToast('تم تعديل الحركة بنجاح');
}

function confirmDeleteTransaction(txId) {
  if (window.PA_LIC_GATE && !window.PA_LIC_GATE.canMutate()) { window.PA_LIC_GATE.onBlocked(); return; }

  if (confirm('هل أنت ألكيد من حذف هذه الحركة المالية؟')) {
    appState.transactions = appState.transactions.filter(t => t.id !== txId);
    saveState();
    updateGrandTotals();
    renderPersonBoxes();
    if (activePersonId) renderPersonBoxScreenContent(activePersonId);
    showToast('تم حذف الحركة بنجاح');
  }
}

function confirmDeletePerson(personId) {
  if (window.PA_LIC_GATE && !window.PA_LIC_GATE.canMutate()) { window.PA_LIC_GATE.onBlocked(); return; }
  const person = appState.persons.find(p => p.id === personId);
  if (!person) return;

  if (confirm(`هل أنت ألكيد من حذف حساب "${person.name}" وكافة حركاته المالية المسجلة؟`)) {
    appState.persons = appState.persons.filter(p => p.id !== personId);
    appState.transactions = appState.transactions.filter(t => t.personId !== personId);
    saveState();
    updateGrandTotals();
    populateCategoryDropdowns();
    renderPersonBoxes();
    if (activePersonId === personId) closePersonBoxScreen();
    showToast(`تم حذف حساب "${person.name}" بالكامل`);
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
  const modal = document.getElementById('calculatorModal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function calcAppend(val) {
  calcCurrentExpr += val;
  updateCalcDisplay();
}

function calcClear() {
  calcCurrentExpr = '';
  updateCalcDisplay();
}

function calcBackspace() {
  calcCurrentExpr = calcCurrentExpr.slice(0, -1);
  updateCalcDisplay();
}

function updateCalcDisplay() {
  const exprEl = document.getElementById('calc-display-expr');
  const valEl = document.getElementById('calc-display-val');
  if (exprEl) exprEl.textContent = calcCurrentExpr;

  if (!calcCurrentExpr) {
    if (valEl) valEl.textContent = '0';
    return;
  }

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
    if (isFinite(result)) {
      calcCurrentExpr = String(result);
      updateCalcDisplay();
    }
  } catch {
    showToast('تعبير حاسبة غير صالح', true);
  }
}

function applyCalculatorResult() {
  try {
    const sanitized = calcCurrentExpr.replace(/[^0-9+\-*/.]/g, '');
    const result = Function('"use strict"; return (' + sanitized + ')')();
    if (isFinite(result) && calcTargetInputId) {
      const inputEl = document.getElementById(calcTargetInputId);
      if (inputEl) inputEl.value = result;
      closeCalculator();
      showToast('تم إدراج الناتج');
    }
  } catch {
    showToast('تعذر احتساب الناتج', true);
  }
}

// INITIALIZATION
function refreshEntireUI() {
  initTheme();
  updateLocalCurrencyLabels();
  updateGrandTotals();
  populateCategoryDropdowns();
  renderPersonBoxes();
  updateLiveInvoicePreview();
}

document.addEventListener('DOMContentLoaded', () => {
  const txDate = document.getElementById('tx-date');
  if (txDate) txDate.value = todayISO();
  refreshEntireUI();
});

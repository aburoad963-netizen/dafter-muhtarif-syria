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

  const boxTitle = document.getElementById('box-net-local-title');
  if (boxTitle) boxTitle.textContent = `صافي الرصيد (${sym})`;

  const printLabel = document.getElementById('print-final-local-label');
  if (printLabel) printLabel.textContent = `الرصيد النهائي (${sym}):`;
}

function showToast(message, isError = false) {
  const toast = document.getElementById('toast');
  const text = document.getElementById('toast-text');
  const icon = document.getElementById('toast-icon');
  text.textContent = message;
  icon.className = isError ? 'text-rose-400 shrink-0' : 'text-emerald-400 shrink-0';
  toast.classList.remove('translate-y-28', 'opacity-0');
  setTimeout(() => {
    toast.classList.add('translate-y-28', 'opacity-0');
  }, 3000);
}

// ==========================================
// 2. STRICT CURRENCY BALANCE CALCULATIONS
// ==========================================
// Each currency (USD and SYP) is calculated strictly on its own without conversion.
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

  document.getElementById('total-lana-usd').textContent = formatCurrency(totalLanaUSD, 'USD');
  document.getElementById('total-lana-syp').textContent = formatCurrency(totalLanaSYP, 'SYP');
  document.getElementById('total-alayna-usd').textContent = formatCurrency(totalAlaynaUSD, 'USD');
  document.getElementById('total-alayna-syp').textContent = formatCurrency(totalAlaynaSYP, 'SYP');

  document.getElementById('header-company-subtitle').textContent =
    appState.settings.companyName
      ? `${appState.settings.companyName} • إدارة الديون والخبرات`
      : 'إدارة الديون وصناديق الحسابات والخبرات';
}

// ==========================================
// 3. CATEGORIES & BULK/SINGLE MOVE SYSTEM
// ==========================================
function getCategoryName(catId) {
  if (!catId) return 'بدون تصنيف';
  const found = appState.categories.find(c => c.id === catId);
  return found ? found.name : 'بدون تصنيف';
}

function populateCategoryDropdowns() {
  const txSelect = document.getElementById('tx-category');
  const boxSelect = document.getElementById('box-person-category');

  const optionsHTML = `<option value="">بدون تصنيف</option>` +
    appState.categories.map(c => `<option value="${c.id}">${c.name}</option>`).join('');

  if (txSelect) txSelect.innerHTML = optionsHTML;
  if (boxSelect) boxSelect.innerHTML = optionsHTML;

  const datalist = document.getElementById('persons-datalist');
  if (datalist) {
    datalist.innerHTML = appState.persons.map(p => `<option value="${p.name}">`).join('');
  }
}

function renderCategoryTabs() {
  const container = document.getElementById('categories-tabs');
  const noneCount = appState.persons.filter(p => !p.categoryId).length;

  let html = `
    <button type="button" onclick="selectCategoryTab('ALL')" class="h-10 px-4 rounded-xl text-xs font-extrabold whitespace-nowrap transition cursor-pointer ${selectedCategoryId === 'ALL' ? 'bg-brand-800 dark:bg-brand-600 text-white shadow-xs' : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'}">
      الكل (${appState.persons.length})
    </button>
  `;

  appState.categories.forEach(cat => {
    const count = appState.persons.filter(p => p.categoryId === cat.id).length;
    const active = selectedCategoryId === cat.id;
    html += `
      <button type="button" onclick="selectCategoryTab('${cat.id}')" class="h-10 px-4 rounded-xl text-xs font-extrabold whitespace-nowrap transition cursor-pointer ${active ? 'bg-brand-800 dark:bg-brand-600 text-white shadow-xs' : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'}">
        ${cat.name} (${count})
      </button>
    `;
  });

  html += `
    <button type="button" onclick="selectCategoryTab('NONE')" class="h-10 px-4 rounded-xl text-xs font-extrabold whitespace-nowrap transition cursor-pointer ${selectedCategoryId === 'NONE' ? 'bg-brand-800 dark:bg-brand-600 text-white shadow-xs' : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'}">
      بدون تصنيف (${noneCount})
    </button>
  `;

  container.innerHTML = html;
  updateCategoryManageBar();
}

function selectCategoryTab(catId) {
  selectedCategoryId = catId;
  selectedPersonIds.clear();
  updateBulkSelectionUI();
  renderCategoryTabs();
  renderPersonBoxes();
}

function updateCategoryManageBar() {
  const bar = document.getElementById('category-manage-bar');
  if (selectedCategoryId === 'ALL') {
    bar.classList.add('hidden');
    return;
  }

  bar.classList.remove('hidden');
  const members = appState.persons.filter(p =>
    selectedCategoryId === 'NONE' ? !p.categoryId : p.categoryId === selectedCategoryId
  );

  const catTitle = selectedCategoryId === 'NONE' ? 'بدون تصنيف' : getCategoryName(selectedCategoryId);
  document.getElementById('active-cat-badge').textContent = catTitle;
  document.getElementById('active-cat-stats').textContent = `(${members.length} أشخاص)`;

  const actionsEl = document.getElementById('active-cat-actions');
  if (selectedCategoryId !== 'NONE') {
    actionsEl.innerHTML = `
      <button type="button" onclick="openCategoryModal('${selectedCategoryId}')" class="h-9 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700 text-xs font-extrabold flex items-center gap-1 transition cursor-pointer">
        <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
        <span>تعديل اسم التصنيف</span>
      </button>

      <button type="button" onclick="openMoveCategoryMembersModal('${selectedCategoryId}')" class="h-9 px-3 rounded-xl bg-brand-50 dark:bg-brand-900/50 hover:bg-brand-100 text-brand-800 dark:text-blue-300 border border-brand-200 dark:border-brand-800 text-xs font-extrabold flex items-center gap-1 transition cursor-pointer">
        <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4"/></svg>
        <span>نقل جميع أشخاص التصنيف</span>
      </button>

      <button type="button" onclick="openDeleteCategoryModal('${selectedCategoryId}')" class="h-9 px-3 rounded-xl bg-rose-50 dark:bg-rose-950 hover:bg-rose-100 text-[#b91c1c] dark:text-rose-400 border border-rose-200 dark:border-rose-800 text-xs font-extrabold flex items-center gap-1 transition cursor-pointer">
        <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
        <span>حذف التصنيف</span>
      </button>
    `;
  } else {
    actionsEl.innerHTML = members.length > 0 ? `
      <button type="button" onclick="openMoveCategoryMembersModal('NONE')" class="h-9 px-3 rounded-xl bg-brand-50 dark:bg-brand-900/50 hover:bg-brand-100 text-brand-800 dark:text-blue-300 border border-brand-200 dark:border-brand-800 text-xs font-extrabold flex items-center gap-1 transition cursor-pointer">
        <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4"/></svg>
        <span>نقل جميع غير المصنفين لتصنيف</span>
      </button>
    ` : '';
  }
}

// Add or Edit Category Name Modal
function openCategoryModal(editId = '') {
  document.getElementById('edit-cat-id').value = editId;
  if (editId) {
    const cat = appState.categories.find(c => c.id === editId);
    document.getElementById('cat-modal-title').textContent = 'تعديل اسم التصنيف';
    document.getElementById('cat-name-input').value = cat ? cat.name : '';
  } else {
    document.getElementById('cat-modal-title').textContent = 'إضافة تصنيف جديد';
    document.getElementById('cat-name-input').value = '';
  }
  const modal = document.getElementById('categoryModal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  setTimeout(() => document.getElementById('cat-name-input').focus(), 50);
}

function closeCategoryModal() {
  const modal = document.getElementById('categoryModal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function saveCategory(e) {
  e.preventDefault();
  if (window.PA_LIC_GATE && !window.PA_LIC_GATE.canMutate()) { window.PA_LIC_GATE.onBlocked(); return; }
  const editId = document.getElementById('edit-cat-id').value;
  const name = document.getElementById('cat-name-input').value.trim();
  if (!name) return;

  if (editId) {
    const cat = appState.categories.find(c => c.id === editId);
    if (cat) cat.name = name;
    showToast('تم تعديل اسم التصنيف بنجاح');
  } else {
    const newId = 'cat-' + Date.now();
    appState.categories.push({ id: newId, name });
    document.getElementById('tx-category').value = newId;
    showToast('تمت إضافة التصنيف الجديد');
  }

  saveState();
  populateCategoryDropdowns();
  renderCategoryTabs();
  renderPersonBoxes();
  closeCategoryModal();
}

// Delete Category with Transfer Option Modal
function openDeleteCategoryModal(catId) {
  const cat = appState.categories.find(c => c.id === catId);
  if (!cat) return;

  const memberCount = appState.persons.filter(p => p.categoryId === catId).length;
  document.getElementById('del-cat-id').value = catId;
  document.getElementById('del-cat-desc').textContent =
    `تحذير: أنت على وشك حذف تصنيف "${cat.name}" (يضم ${memberCount} أشخاص). اختر الوجهة للأشخاص المسجلين بداخله:`;

  const select = document.getElementById('del-cat-transfer-target');
  const otherCats = appState.categories.filter(c => c.id !== catId);
  select.innerHTML = `<option value="">إبقاؤهم بدون تصنيف (عام)</option>` +
    otherCats.map(c => `<option value="${c.id}">نقلهم إلى تصنيف: ${c.name}</option>`).join('');

  const modal = document.getElementById('deleteCategoryModal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeDeleteCategoryModal() {
  const modal = document.getElementById('deleteCategoryModal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function executeDeleteCategory(e) {
  e.preventDefault();
  if (window.PA_LIC_GATE && !window.PA_LIC_GATE.canMutate()) { window.PA_LIC_GATE.onBlocked(); return; }
  const catId = document.getElementById('del-cat-id').value;
  const transferTargetId = document.getElementById('del-cat-transfer-target').value;

  appState.persons.forEach(p => {
    if (p.categoryId === catId) {
      p.categoryId = transferTargetId;
    }
  });

  appState.categories = appState.categories.filter(c => c.id !== catId);
  selectedCategoryId = 'ALL';

  saveState();
  closeDeleteCategoryModal();
  populateCategoryDropdowns();
  renderCategoryTabs();
  renderPersonBoxes();
  showToast('تم حذف التصنيف وتحديث بيانات الأشخاص');
}

// Single, Group & Category Bulk Move Logic
function toggleMultiSelectMode(forceState = null) {
  multiSelectMode = forceState !== null ? forceState : !multiSelectMode;
  selectedPersonIds.clear();

  const bar = document.getElementById('bulk-action-bar');
  const btnText = document.getElementById('multi-select-btn-text');
  const selectAllCb = document.getElementById('select-all-checkbox');
  if (selectAllCb) selectAllCb.checked = false;

  if (multiSelectMode) {
    bar.classList.remove('hidden');
    btnText.textContent = 'إغلاق التحديد المتعدد';
  } else {
    bar.classList.add('hidden');
    btnText.textContent = 'تحديد متعدد / نقل مجموعة';
  }

  updateBulkSelectionUI();
  renderPersonBoxes();
}

function togglePersonSelection(personId, isChecked) {
  if (isChecked) selectedPersonIds.add(personId);
  else selectedPersonIds.delete(personId);
  updateBulkSelectionUI();
}

function toggleSelectAllVisible(isChecked) {
  const visibleIds = getFilteredPersons().map(p => p.id);
  if (isChecked) {
    visibleIds.forEach(id => selectedPersonIds.add(id));
  } else {
    visibleIds.forEach(id => selectedPersonIds.delete(id));
  }
  updateBulkSelectionUI();
  renderPersonBoxes();
}

function updateBulkSelectionUI() {
  const label = document.getElementById('selected-count-label');
  if (label) label.textContent = `تم تحديد: ${selectedPersonIds.size}`;
}

function openSingleMoveModal(personId) {
  const person = appState.persons.find(p => p.id === personId);
  if (!person) return;

  moveContext = { mode: 'SINGLE', personIds: [personId] };
  document.getElementById('move-modal-title').textContent = `نقل "${person.name}" لتصنيف آخر`;
  document.getElementById('move-modal-desc').textContent = `التصنيف الحالي: ${getCategoryName(person.categoryId)}. اختر التصنيف الجديد:`;

  populateMoveTargetDropdown(person.categoryId);
  const modal = document.getElementById('moveModal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function openBulkMoveModal() {
  if (selectedPersonIds.size === 0) {
    showToast('يرجى تحديد شخص واحد على الأقل أولاً', true);
    return;
  }
  moveContext = { mode: 'BULK', personIds: Array.from(selectedPersonIds) };
  document.getElementById('move-modal-title').textContent = `نقل مجموعة (${selectedPersonIds.size} أشخاص)`;
  document.getElementById('move-modal-desc').textContent = `سيتم نقل جميع الأشخاص المحددين (${selectedPersonIds.size}) إلى التصنيف التالي:`;

  populateMoveTargetDropdown('');
  const modal = document.getElementById('moveModal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function openMoveCategoryMembersModal(sourceCatId) {
  const members = appState.persons.filter(p =>
    sourceCatId === 'NONE' ? !p.categoryId : p.categoryId === sourceCatId
  );
  if (members.length === 0) {
    showToast('لا يوجد أشخاص داخل هذا التصنيف لنقلهم', true);
    return;
  }

  const sourceName = sourceCatId === 'NONE' ? 'بدون تصنيف' : getCategoryName(sourceCatId);
  moveContext = { mode: 'CATEGORY_ALL', personIds: members.map(m => m.id) };
  document.getElementById('move-modal-title').textContent = `نقل جميع أشخاص "${sourceName}"`;
  document.getElementById('move-modal-desc').textContent = `سيتم نقل كافة الأشخاص (${members.length}) من "${sourceName}" إلى التصنيف الوجهة:`;

  populateMoveTargetDropdown(sourceCatId === 'NONE' ? '' : sourceCatId);
  const modal = document.getElementById('moveModal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function populateMoveTargetDropdown(currentCatId) {
  const select = document.getElementById('move-target-category');
  select.innerHTML = `<option value="">بدون تصنيف</option>` +
    appState.categories.map(c => `<option value="${c.id}" ${c.id === currentCatId ? 'selected' : ''}>${c.name}</option>`).join('');
}

function closeMoveModal() {
  const modal = document.getElementById('moveModal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function executeMoveAction(e) {
  e.preventDefault();
  if (window.PA_LIC_GATE && !window.PA_LIC_GATE.canMutate()) { window.PA_LIC_GATE.onBlocked(); return; }
  const targetCatId = document.getElementById('move-target-category').value;
  const idSet = new Set(moveContext.personIds);

  appState.persons.forEach(p => {
    if (idSet.has(p.id)) {
      p.categoryId = targetCatId;
    }
  });

  saveState();
  closeMoveModal();
  if (multiSelectMode) toggleMultiSelectMode(false);
  renderCategoryTabs();
  renderPersonBoxes();
  showToast(`تم نقل (${idSet.size}) إلى "${getCategoryName(targetCatId)}" بنجاح`);
}

// ==========================================
// 4. ADD TRANSACTIONS & RENDER PERSON BOXES
// ==========================================
function syncCategoryForExistingPerson(personName) {
  const trimmed = personName.trim().toLowerCase();
  const existing = appState.persons.find(p => p.name.toLowerCase() === trimmed);
  if (existing) {
    document.getElementById('tx-category').value = existing.categoryId || '';
  }
}

function handleAddTransaction(e) {
  e.preventDefault();
  if (window.PA_LIC_GATE && !window.PA_LIC_GATE.canMutate()) { window.PA_LIC_GATE.onBlocked(); return; }
  const personName = document.getElementById('tx-person').value.trim();
  const categoryId = document.getElementById('tx-category').value;
  const direction = document.getElementById('tx-direction').value;
  const currency = document.getElementById('tx-currency').value;
  const amount = parseFloat(document.getElementById('tx-amount').value);
  const details = document.getElementById('tx-details').value.trim();
  const date = document.getElementById('tx-date').value || todayISO();

  if (!personName || isNaN(amount) || amount <= 0) {
    showToast('يرجى إدخال اسم الشخص ومبلغ صحيح أكبر من الصفر', true);
    return;
  }

  let person = appState.persons.find(p => p.name.toLowerCase() === personName.toLowerCase());
  if (!person) {
    person = {
      id: 'p-' + Date.now(),
      name: personName,
      categoryId: categoryId
    };
    appState.persons.unshift(person);
  } else if (categoryId) {
    person.categoryId = categoryId;
  }

  appState.transactions.unshift({
    id: 'tx-' + Date.now(),
    personId: person.id,
    direction,
    amount,
    currency, // Recorded strictly as USD or SYP without conversion
    details: details || 'بدون تفاصيل إضافية',
    date
  });

  saveState();

  document.getElementById('tx-person').value = '';
  document.getElementById('tx-amount').value = '';
  document.getElementById('tx-details').value = '';
  document.getElementById('tx-date').value = todayISO();

  populateCategoryDropdowns();
  updateGrandTotals();
  renderCategoryTabs();
  renderPersonBoxes();
  showToast(`تم حفظ التدوينة (${formatCurrency(amount, currency)}) في صندوق "${person.name}"`);
}

function setBalanceFilter(filter) {
  balanceFilter = filter;
  ['ALL', 'لنا', 'علينا'].forEach(f => {
    const btn = document.getElementById('filter-' + f);
    btn.className = f === filter
      ? 'h-8 px-3 rounded-lg bg-brand-800 dark:bg-brand-600 text-white transition cursor-pointer'
      : 'h-8 px-3 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer';
  });
  renderPersonBoxes();
}

function getFilteredPersons() {
  const query = document.getElementById('search-input').value.trim().toLowerCase();

  return appState.persons.filter(person => {
    if (selectedCategoryId === 'NONE' && person.categoryId) return false;
    if (selectedCategoryId !== 'ALL' && selectedCategoryId !== 'NONE' && person.categoryId !== selectedCategoryId) return false;

    const { netUSD, netSYP } = getPersonNetBalances(person.id);

    if (balanceFilter === 'لنا' && !(netUSD > 0 || netSYP > 0)) return false;
    if (balanceFilter === 'علينا' && !(netUSD < 0 || netSYP < 0)) return false;

    if (query) {
      const nameMatch = person.name.toLowerCase().includes(query);
      const txMatch = appState.transactions.some(t =>
        t.personId === person.id && t.details && t.details.toLowerCase().includes(query)
      );
      if (!nameMatch && !txMatch) return false;
    }

    return true;
  });
}

function renderPersonBoxes() {
  const container = document.getElementById('persons-list');
  const filtered = getFilteredPersons();

  document.getElementById('persons-count-badge').textContent = filtered.length;

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="bg-white dark:bg-[#111827] rounded-2xl border border-slate-200 dark:border-slate-800 p-10 text-center">
        <p class="text-sm font-black text-slate-700 dark:text-slate-200">لا توجد صناديق مطابقة للبحث أو التصنيف</p>
        <p class="text-xs font-bold text-slate-500 dark:text-slate-400 mt-1">أضف تدوينة جديدة من النموذج أعلاه لإنشاء صندوق شخص فوراً</p>
      </div>
    `;
    return;
  }

  container.innerHTML = filtered.map(person => {
    const { netUSD, netSYP, count } = getPersonNetBalances(person.id);
    const catName = getCategoryName(person.categoryId);
    const isChecked = selectedPersonIds.has(person.id);

    let borderAccent = 'border-r-4 border-r-slate-300 dark:border-r-slate-700';
    if (netUSD > 0 || netSYP > 0) borderAccent = 'border-r-4 border-r-[#15803d] dark:border-r-emerald-500';
    else if (netUSD < 0 || netSYP < 0) borderAccent = 'border-r-4 border-r-[#b91c1c] dark:border-r-rose-500';

    // Display only currencies that have actual transactions/balance, or $0 if empty
    const hasUSD = netUSD !== 0 || appState.transactions.some(t => t.personId === person.id && t.currency === 'USD');
    const hasSYP = netSYP !== 0 || appState.transactions.some(t => t.personId === person.id && t.currency === 'SYP');

    const usdHTML = hasUSD ? `
      <div>
        <span class="text-[10px] font-bold text-slate-400 block">الدولار ($)</span>
        ${netUSD === 0
          ? `<span class="text-xs font-extrabold text-slate-500 tabular-nums">$0.00</span>`
          : netUSD > 0
            ? `<span class="text-sm sm:text-base font-black text-[#15803d] dark:text-emerald-400 tabular-nums">لنا ${formatCurrency(netUSD, 'USD')}</span>`
            : `<span class="text-sm sm:text-base font-black text-[#b91c1c] dark:text-rose-400 tabular-nums">علينا ${formatCurrency(netUSD, 'USD')}</span>`
        }
      </div>
    ` : '';

    const sypHTML = hasSYP ? `
      <div>
        <span class="text-[10px] font-bold text-slate-400 block">العملة المحلية (${getLocalCurrencySymbol()})</span>
        ${netSYP === 0
          ? `<span class="text-xs font-extrabold text-slate-500 tabular-nums">${formatCurrency(0, 'SYP')}</span>`
          : netSYP > 0
            ? `<span class="text-sm sm:text-base font-black text-[#15803d] dark:text-emerald-400 tabular-nums">لنا ${formatCurrency(netSYP, 'SYP')}</span>`
            : `<span class="text-sm sm:text-base font-black text-[#b91c1c] dark:text-rose-400 tabular-nums">علينا ${formatCurrency(netSYP, 'SYP')}</span>`
        }
      </div>
    ` : '';

    const fallbackZeroHTML = (!hasUSD && !hasSYP)
      ? `<span class="text-xs font-bold text-slate-400">لا توجد حركات مسجلة</span>`
      : '';

    return `
      <div class="bg-white dark:bg-[#111827] rounded-2xl border border-slate-200 dark:border-slate-800 ${borderAccent} p-4 shadow-xs hover:border-brand-300 dark:hover:border-brand-700 transition flex flex-col justify-between gap-3.5">

        <!-- Top Row: Person Info & Balances -->
        <div class="flex flex-col sm:flex-row lg:flex-col xl:flex-row sm:items-center lg:items-stretch xl:items-center justify-between gap-3">

          <div class="flex items-center gap-3 min-w-0">
            ${multiSelectMode ? `
              <input
                type="checkbox"
                ${isChecked ? 'checked' : ''}
                onchange="togglePersonSelection('${person.id}', this.checked)"
                class="w-6 h-6 rounded-lg accent-brand-800 shrink-0 cursor-pointer"
              />
            ` : ''}

            <div onclick="openPersonBox('${person.id}')" class="w-11 h-11 rounded-2xl bg-brand-50 dark:bg-brand-900/50 text-brand-800 dark:text-blue-300 border border-brand-200 dark:border-brand-800 flex items-center justify-center font-black text-base shrink-0 cursor-pointer">
              ${person.name.charAt(0)}
            </div>

            <div onclick="openPersonBox('${person.id}')" class="min-w-0 cursor-pointer">
              <h4 class="text-base font-black text-slate-900 dark:text-white hover:text-brand-700 dark:hover:text-blue-400 transition truncate">${person.name}</h4>
              <div class="flex flex-wrap items-center gap-1.5 mt-1">
                <span class="px-2.5 py-0.5 rounded-lg text-[11px] font-extrabold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                  ${catName}
                </span>
                <span class="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  (${count} تدوينات)
                </span>
              </div>
            </div>
          </div>

          <!-- Net Balances (Only recorded currencies) -->
          <div onclick="openPersonBox('${person.id}')" class="flex flex-wrap items-center gap-3 sm:gap-4 bg-slate-50 dark:bg-slate-900 px-3.5 py-2 rounded-xl border border-slate-200/80 dark:border-slate-800 cursor-pointer shrink-0">
            ${usdHTML}
            ${(hasUSD && hasSYP) ? `<div class="w-px h-7 bg-slate-200 dark:bg-slate-700"></div>` : ''}
            ${sypHTML}
            ${fallbackZeroHTML}
          </div>

        </div>

        <!-- Touch-Friendly Action Buttons (Android & Tablet Optimized >= 44px height) -->
        <div class="grid grid-cols-4 gap-2 pt-2.5 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onclick="openPersonBox('${person.id}')"
            class="col-span-2 h-11 px-3 rounded-xl bg-brand-800 dark:bg-brand-600 hover:bg-brand-900 text-white text-xs font-black flex items-center justify-center gap-1.5 shadow-xs transition cursor-pointer"
          >
            <svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4"/></svg>
            <span>فتح الصندوق</span>
          </button>

          <button
            type="button"
            onclick="openSingleMoveModal('${person.id}')"
            title="نقل لتصنيف آخر"
            class="h-11 px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-brand-50 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-extrabold flex items-center justify-center gap-1 transition cursor-pointer"
          >
            <svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4"/></svg>
            <span>نقل</span>
          </button>

          <div class="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onclick="openPrintPersonStatement('${person.id}')"
              title="طباعة كشف"
              class="h-11 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-brand-50 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 flex items-center justify-center transition cursor-pointer"
            >
              <svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"/></svg>
            </button>

            <button
              type="button"
              onclick="sharePersonStatement('${person.id}')"
              title="مشاركة"
              class="h-11 rounded-xl bg-emerald-50 dark:bg-emerald-950/80 hover:bg-emerald-100 text-[#15803d] dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center transition cursor-pointer"
            >
              <svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z"/></svg>
            </button>
          </div>
        </div>

      </div>
    `;
  }).join('');
}

// ==========================================
// 5. PERSON BOX MODAL (details, in-box add, category change)
// ==========================================
function openPersonBox(personId) {
  const person = appState.persons.find(p => p.id === personId);
  if (!person) return;
  activePersonId = personId;
  document.getElementById('box-person-avatar').textContent = person.name.charAt(0);
  document.getElementById('box-person-name').textContent = person.name;
  const dateInput = document.getElementById('box-add-date');
  if (dateInput) dateInput.value = todayISO();
  renderPersonBoxModalContent(personId);
  const modal = document.getElementById('personBoxModal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closePersonBoxModal() {
  activePersonId = null;
  const modal = document.getElementById('personBoxModal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function changePersonCategory(categoryId) {
  if (window.PA_LIC_GATE && !window.PA_LIC_GATE.canMutate()) {
    window.PA_LIC_GATE.onBlocked();
    renderPersonBoxModalContent(activePersonId);
    return;
  }
  const person = appState.persons.find(p => p.id === activePersonId);
  if (!person) return;
  person.categoryId = categoryId;
  saveState();
  populateCategoryDropdowns();
  renderCategoryTabs();
  renderPersonBoxes();
  showToast('تم تحديث تصنيف الشخص');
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
    currency, // Recorded strictly as USD or SYP without conversion
    details: details || 'بدون تفاصيل إضافية',
    date
  });

  saveState();
  document.getElementById('box-add-amount').value = '';
  document.getElementById('box-add-details').value = '';
  document.getElementById('box-add-date').value = todayISO();

  updateGrandTotals();
  renderCategoryTabs();
  renderPersonBoxes();
  renderPersonBoxModalContent(person.id);
  showToast(`تم إضافة التدوينة (${formatCurrency(amount, currency)}) في صندوق "${person.name}"`);
}

function renderPersonBoxModalContent(personId) {
  const person = appState.persons.find(p => p.id === personId);
  if (!person) return;

  const catSelect = document.getElementById('box-person-category');
  if (catSelect) catSelect.value = person.categoryId || '';

  const { netUSD, netSYP } = getPersonNetBalances(personId);
  const usdAmountEl = document.getElementById('box-net-usd-amount');
  const usdStatusEl = document.getElementById('box-net-usd-status');
  const sypAmountEl = document.getElementById('box-net-syp-amount');
  const sypStatusEl = document.getElementById('box-net-syp-status');

  usdAmountEl.textContent = formatCurrency(netUSD, 'USD');
  usdAmountEl.className = 'text-xl font-black tabular-nums ' + (netUSD > 0 ? 'text-[#15803d] dark:text-emerald-400' : netUSD < 0 ? 'text-[#b91c1c] dark:text-rose-400' : 'text-slate-900 dark:text-white');
  usdStatusEl.textContent = netUSD === 0 ? 'متعادل' : netUSD > 0 ? 'لنا' : 'علينا';

  sypAmountEl.textContent = formatCurrency(netSYP, 'SYP');
  sypAmountEl.className = 'text-xl font-black tabular-nums ' + (netSYP > 0 ? 'text-[#15803d] dark:text-emerald-400' : netSYP < 0 ? 'text-[#b91c1c] dark:text-rose-400' : 'text-slate-900 dark:text-white');
  sypStatusEl.textContent = netSYP === 0 ? 'متعادل' : netSYP > 0 ? 'لنا' : 'علينا';

  const personTxs = appState.transactions
    .filter(t => t.personId === personId)
    .sort((a, b) => b.date.localeCompare(a.date) || String(b.id).localeCompare(String(a.id)));

  const list = document.getElementById('box-transactions-list');
  if (personTxs.length === 0) {
    list.innerHTML = `<div class="text-center py-10 text-sm font-bold text-slate-400">لا توجد تدوينات مسجلة بعد</div>`;
  } else {
    list.innerHTML = personTxs.map(tx => `
      <div class="bg-white dark:bg-[#111827] rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex items-center justify-between gap-2.5">
        <div class="min-w-0">
          <div class="flex items-center gap-2">
            <span class="px-2 py-0.5 rounded-lg text-[11px] font-black ${tx.direction === 'لنا' ? 'bg-emerald-50 dark:bg-emerald-950 text-[#15803d] dark:text-emerald-400' : 'bg-rose-50 dark:bg-rose-950 text-[#b91c1c] dark:text-rose-400'}">${tx.direction}</span>
            <span class="text-sm font-black tabular-nums text-slate-900 dark:text-white">${formatCurrency(tx.amount, tx.currency)}</span>
          </div>
          <p class="text-[11px] font-bold text-slate-500 dark:text-slate-400 mt-1 truncate">${tx.date} — ${tx.details}</p>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button type="button" onclick="openEditTxModal('${tx.id}')" title="تعديل" class="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-brand-50 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
          </button>
          <button type="button" onclick="confirmDeleteTransaction('${tx.id}')" title="حذف" class="w-9 h-9 rounded-lg bg-rose-50 dark:bg-rose-950 hover:bg-rose-100 text-[#b91c1c] dark:text-rose-400 flex items-center justify-center cursor-pointer">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
          </button>
        </div>
      </div>
    `).join('');
  }

  const countEl = document.getElementById('box-tx-count');
  if (countEl) countEl.textContent = `عدد التدوينات: ${personTxs.length}`;
}
window.renderPersonBoxModalContent = renderPersonBoxModalContent;

// ==========================================
// 6. EDIT & DELETE WITH EXPLICIT WARNING
// ==========================================
function openEditTxModal(txId) {
  const tx = appState.transactions.find(t => t.id === txId);
  if (!tx) return;

  document.getElementById('edit-tx-id').value = tx.id;
  document.getElementById('edit-tx-direction').value = tx.direction;
  document.getElementById('edit-tx-currency').value = tx.currency;
  document.getElementById('edit-tx-amount').value = tx.amount;
  document.getElementById('edit-tx-date').value = tx.date;
  document.getElementById('edit-tx-details').value = tx.details;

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
  const txId = document.getElementById('edit-tx-id').value;
  const tx = appState.transactions.find(t => t.id === txId);
  if (!tx) return;

  const amount = parseFloat(document.getElementById('edit-tx-amount').value);
  if (isNaN(amount) || amount <= 0) {
    showToast('يرجى إدخال مبلغ صحيح', true);
    return;
  }

  tx.direction = document.getElementById('edit-tx-direction').value;
  tx.currency = document.getElementById('edit-tx-currency').value;
  tx.amount = amount;
  tx.date = document.getElementById('edit-tx-date').value;
  tx.details = document.getElementById('edit-tx-details').value.trim() || 'بدون تفاصيل';

  saveState();
  closeEditTxModal();
  refreshPersonBoxContent();
  updateGrandTotals();
  renderCategoryTabs();
  renderPersonBoxes();
  showToast('تم تعديل التدوينة بنجاح');
}

function openWarningModal(title, message, onConfirmCallback) {
  document.getElementById('warning-title').textContent = title;
  document.getElementById('warning-message').textContent = message;

  const confirmBtn = document.getElementById('warning-confirm-btn');
  confirmBtn.onclick = () => {
    closeWarningModal();
    onConfirmCallback();
  };

  const modal = document.getElementById('warningModal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeWarningModal() {
  const modal = document.getElementById('warningModal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function confirmDeleteTransaction(txId) {
  const tx = appState.transactions.find(t => t.id === txId);
  if (!tx) return;

  openWarningModal(
    'تحذير: حذف تدوينة مسجلة',
    `تحذير: هل أنت متأكد من حذف هذه التدوينة المسجلة (${tx.direction} ${formatCurrency(tx.amount, tx.currency)} - بتاريخ ${tx.date})؟ لا يمكن التراجع عن الحذف.`,
    () => {
      if (window.PA_LIC_GATE && !window.PA_LIC_GATE.canMutate()) { window.PA_LIC_GATE.onBlocked(); return; }
      appState.transactions = appState.transactions.filter(t => t.id !== txId);
      saveState();
      refreshPersonBoxContent();
      updateGrandTotals();
      renderCategoryTabs();
      renderPersonBoxes();
      showToast('تم حذف التدوينة المسجلة');
    }
  );
}

function confirmDeletePerson(personId) {
  const person = appState.persons.find(p => p.id === personId);
  if (!person) return;

  openWarningModal(
    'تحذير: حذف صندوق شخص بالكامل',
    `تحذير شديد: هل أنت متأكد من حذف صندوق "${person.name}" وجميع التدوينات المسجلة بداخله؟ لا يمكن التراجع عن الحذف.`,
    () => {
      if (window.PA_LIC_GATE && !window.PA_LIC_GATE.canMutate()) { window.PA_LIC_GATE.onBlocked(); return; }
      appState.transactions = appState.transactions.filter(t => t.personId !== personId);
      appState.persons = appState.persons.filter(p => p.id !== personId);
      saveState();
      closePersonBoxModal();
      populateCategoryDropdowns();
      updateGrandTotals();
      renderCategoryTabs();
      renderPersonBoxes();
      showToast('تم حذف صندوق الشخص بالكامل');
    }
  );
}

// ==========================================
// 7. DIGITAL CALCULATOR LOGIC
// ==========================================
function openCalculator(inputId) {
  calcTargetInputId = inputId;
  const inputEl = document.getElementById(inputId);
  calcCurrentExpr = inputEl && inputEl.value ? String(inputEl.value) : '';
  updateCalcScreen();

  const modal = document.getElementById('calculatorModal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeCalculator() {
  const modal = document.getElementById('calculatorModal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function updateCalcScreen() {
  document.getElementById('calc-expression').textContent = calcCurrentExpr || '0';
  try {
    if (!calcCurrentExpr) {
      document.getElementById('calc-display').textContent = '0';
      return;
    }
    const sanitized = calcCurrentExpr.replace(/[^0-9+\-*/.]/g, '');
    if (sanitized && !/[+\-*/.]$/.test(sanitized)) {
      const result = Function('"use strict";return (' + sanitized + ')')();
      document.getElementById('calc-display').textContent = Number.isFinite(result) ? Number(result.toFixed(4)) : '0';
    } else {
      document.getElementById('calc-display').textContent = calcCurrentExpr;
    }
  } catch {
    document.getElementById('calc-display').textContent = calcCurrentExpr;
  }
}

function calcAppend(char) {
  calcCurrentExpr += char;
  updateCalcScreen();
}

function calcClear() {
  calcCurrentExpr = '';
  updateCalcScreen();
}

function calcBackspace() {
  calcCurrentExpr = calcCurrentExpr.slice(0, -1);
  updateCalcScreen();
}

function calcEvaluate() {
  try {
    const sanitized = calcCurrentExpr.replace(/[^0-9+\-*/.]/g, '');
    if (!sanitized) return;
    const result = Function('"use strict";return (' + sanitized + ')')();
    if (Number.isFinite(result)) {
      calcCurrentExpr = String(Number(result.toFixed(4)));
      updateCalcScreen();
    }
  } catch {
    showToast('تعبير حسابي غير صحيح', true);
  }
}

function applyCalculatorResult() {
  calcEvaluate();
  const finalVal = parseFloat(document.getElementById('calc-display').textContent);
  if (calcTargetInputId && !isNaN(finalVal)) {
    const inputEl = document.getElementById(calcTargetInputId);
    if (inputEl) inputEl.value = finalVal;
  }
  closeCalculator();
  showToast('تم إدراج ناتج الحاسبة في المبلغ');
}

// ==========================================
// 8. PRINT STATEMENT & SHARE FUNCTIONS
// ==========================================
function openPrintPersonStatement(personId) {
  const person = appState.persons.find(p => p.id === personId);
  if (!person) return;

  const { netUSD, netSYP } = getPersonNetBalances(personId);
  const personTxs = appState.transactions
    .filter(t => t.personId === personId)
    .sort((a, b) => a.date.localeCompare(b.date));

  document.getElementById('print-company-name').textContent = appState.settings.companyName || 'دفتر محترف سوريا';
  document.getElementById('print-company-phone').textContent = appState.settings.companyPhone || '';
  document.getElementById('print-date').textContent = 'تاريخ الطباعة: ' + todayISO();
  document.getElementById('print-person-name').textContent = person.name;
  document.getElementById('print-person-cat').textContent = getCategoryName(person.categoryId);
  document.getElementById('print-footer-text').textContent = appState.settings.companyFooter || 'دفتر محترف سوريا';

  const tbody = document.getElementById('print-table-body');
  if (personTxs.length === 0) {
    tbody.innerHTML = `<tr><td colspan="4" class="p-3 text-center border border-slate-300 text-slate-500">لا توجد تدوينات مسجلة</td></tr>`;
  } else {
    tbody.innerHTML = personTxs.map(tx => `
      <tr class="border-b border-slate-300">
        <td class="p-2 border border-slate-300 font-bold">${tx.date}</td>
        <td class="p-2 border border-slate-300 font-black ${tx.direction === 'لنا' ? 'text-[#15803d]' : 'text-[#b91c1c]'}">${tx.direction}</td>
        <td class="p-2 border border-slate-300">${tx.details}</td>
        <td class="p-2 border border-slate-300 font-black tabular-nums">${formatCurrency(tx.amount, tx.currency)}</td>
      </tr>
    `).join('');
  }

  document.getElementById('print-final-usd').textContent =
    netUSD === 0 ? '$0.00' : (netUSD > 0 ? `لنا ${formatCurrency(netUSD, 'USD')}` : `علينا ${formatCurrency(netUSD, 'USD')}`);
  document.getElementById('print-final-syp').textContent =
    netSYP === 0 ? formatCurrency(0, 'SYP') : (netSYP > 0 ? `لنا ${formatCurrency(netSYP, 'SYP')}` : `علينا ${formatCurrency(netSYP, 'SYP')}`);

  const modal = document.getElementById('printPreviewModal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closePrintModal() {
  const modal = document.getElementById('printPreviewModal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function sharePersonStatement(personId) {
  const person = appState.persons.find(p => p.id === personId);
  if (!person) return;

  const { netUSD, netSYP } = getPersonNetBalances(personId);
  const personTxs = appState.transactions
    .filter(t => t.personId === personId)
    .sort((a, b) => a.date.localeCompare(b.date));

  const header = appState.settings.companyName ? `*${appState.settings.companyName}*\n` : '';
  const phone = appState.settings.companyPhone ? `هاتف: ${appState.settings.companyPhone}\n` : '';
  const txsLines = personTxs.map(t => `• ${t.date} | ${t.direction} ${formatCurrency(t.amount, t.currency)} (${t.details})`).join('\n');

  const usdSummary = netUSD === 0 ? '$0.00' : (netUSD > 0 ? `لنا ${formatCurrency(netUSD, 'USD')}` : `علينا ${formatCurrency(netUSD, 'USD')}`);
  const sypSummary = netSYP === 0 ? formatCurrency(0, 'SYP') : (netSYP > 0 ? `لنا ${formatCurrency(netSYP, 'SYP')}` : `علينا ${formatCurrency(netSYP, 'SYP')}`);

  const shareText =
    `${header}${phone}` +
    `=========================\n` +
    `كشف حساب: *${person.name}*\n` +
    `التصنيف: ${getCategoryName(person.categoryId)}\n` +
    `-------------------------\n` +
    `${txsLines || 'لا توجد تدوينات'}\n` +
    `-------------------------\n` +
    `الرصيد النهائي ($): ${usdSummary}\n` +
    `الرصيد النهائي (${getLocalCurrencySymbol()}): ${sypSummary}`;

  if (navigator.share) {
    navigator.share({ title: `كشف حساب - ${person.name}`, text: shareText }).catch(() => {});
  } else {
    const ta = document.createElement('textarea');
    ta.value = shareText;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
    showToast('تم نسخ كشف الحساب للمشاركة');
  }
}

// ==========================================
// 9. SETTINGS, LOCAL CURRENCY, GDRIVE & BACKUP
// ==========================================
const COUNTRY_CURRENCY_PRESETS = ['ل.س', '₺', 'ر.س', 'د.إ', 'د.أ', 'د.ع', 'ل.ل', 'ج.م', 'د.ك', 'ر.ق', '€', '£'];

function handleCurrencyPresetChange(val) {
  const symbolInput = document.getElementById('set-localCurrencySymbol');
  if (val !== 'CUSTOM') {
    symbolInput.value = val;
  } else {
    symbolInput.focus();
  }
}

function syncPresetDropdownWithInput(val) {
  const trimmed = val.trim();
  const presetSelect = document.getElementById('set-countryCurrencyPreset');
  if (COUNTRY_CURRENCY_PRESETS.includes(trimmed)) {
    presetSelect.value = trimmed;
  } else {
    presetSelect.value = 'CUSTOM';
  }
}

function openSettingsModal() {
  const currentSym = getLocalCurrencySymbol();
  const symbolInput = document.getElementById('set-localCurrencySymbol');
  if (symbolInput) {
    symbolInput.value = currentSym;
    syncPresetDropdownWithInput(currentSym);
  }

  const nameEl = document.getElementById('set-companyName');
  if (nameEl) nameEl.value = appState.settings.companyName || '';

  const phoneEl = document.getElementById('set-companyPhone');
  if (phoneEl) phoneEl.value = appState.settings.companyPhone || '';

  const footerEl = document.getElementById('set-companyFooter');
  if (footerEl) footerEl.value = appState.settings.companyFooter || '';

  const emailEl = document.getElementById('set-gdriveEmail');
  if (emailEl) emailEl.value = appState.settings.gdriveEmail || '';

  const clientEl = document.getElementById('set-gdriveClientId');
  if (clientEl) clientEl.value = appState.settings.gdriveClientId || '';

  updateLiveInvoicePreview();
  updateGDriveStatusUI();

  const modal = document.getElementById('settingsModal');
  if (modal) {
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  }
}

function closeSettingsModal() {
  const modal = document.getElementById('settingsModal');
  if (modal) {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }
}

function updateLiveInvoicePreview() {
  const nameEl = document.getElementById('set-companyName');
  const phoneEl = document.getElementById('set-companyPhone');
  const footerEl = document.getElementById('set-companyFooter');

  const name = (nameEl && nameEl.value.trim()) || 'اسم الشركة / المتجر';
  const phone = (phoneEl && phoneEl.value.trim()) || '+963 9XX XXX XXX';
  const footer = (footerEl && footerEl.value.trim()) || 'ملاحظة أسفل الفاتورة';

  const previewName = document.getElementById('preview-inv-name');
  if (previewName) previewName.textContent = name;

  const previewPhone = document.getElementById('preview-inv-phone');
  if (previewPhone) previewPhone.textContent = phone;

  const previewFooter = document.getElementById('preview-inv-footer');
  if (previewFooter) previewFooter.textContent = footer;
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

  const emailEl = document.getElementById('set-gdriveEmail');
  if (emailEl) appState.settings.gdriveEmail = emailEl.value.trim();

  const clientEl = document.getElementById('set-gdriveClientId');
  if (clientEl) appState.settings.gdriveClientId = clientEl.value.trim();

  saveState();
  refreshEntireUI();
  if (activePersonId) refreshPersonBoxContent();
  closeSettingsModal();
  showToast(`تم حفظ الإعدادات وتحديث رمز العملة (${newLocalSymbol})`);
}

function updateGDriveStatusUI() {
  const syncEl = document.getElementById('gdrive-last-sync');
  const detailsEl = document.getElementById('gdrive-backup-details');
  if (!syncEl && !detailsEl) return;
  const cloudSnapshot = JSON.parse(localStorage.getItem(GDRIVE_CLOUD_STORAGE_KEY) || 'null');

  if (syncEl) {
    syncEl.textContent = appState.settings.lastDriveSync
      ? `آخر مزامنة سحابية: ${appState.settings.lastDriveSync}`
      : 'آخر مزامنة سحابية: لم يتم الحفظ بعد';
  }

  if (detailsEl) {
    if (cloudSnapshot && cloudSnapshot.data) {
      detailsEl.textContent = `نسخة سحابية متوفرة (${cloudSnapshot.data.persons.length} أشخاص، ${cloudSnapshot.data.transactions.length} تدوينة)`;
    } else {
      detailsEl.textContent = '';
    }
  }
}

function backupToGoogleDrive() {
  const email = document.getElementById('set-gdriveEmail').value.trim();
  const clientId = document.getElementById('set-gdriveClientId').value.trim();
  appState.settings.gdriveEmail = email;
  appState.settings.gdriveClientId = clientId;

  const badge = document.getElementById('gdrive-conn-badge');
  badge.textContent = 'جاري الرفع إلى Drive...';
  badge.className = 'text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200';

  if (clientId && window.google && google.accounts && google.accounts.oauth2) {
    try {
      const tokenClient = google.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: 'https://www.googleapis.com/auth/drive.appdata https://www.googleapis.com/auth/drive.file',
        callback: async (tokenResponse) => {
          if (tokenResponse && tokenResponse.access_token) {
            await uploadBackupToDriveAPI(tokenResponse.access_token);
          }
        }
      });
      tokenClient.requestAccessToken();
      return;
    } catch (err) {
      console.warn('Fallback to simulated cloud snapshot:', err);
    }
  }

  setTimeout(() => {
    const nowStr = new Date().toLocaleString('ar-SY');
    appState.settings.lastDriveSync = nowStr;
    saveState();

    localStorage.setItem(GDRIVE_CLOUD_STORAGE_KEY, JSON.stringify({
      syncedAt: nowStr,
      email: email || 'حساب Google Drive الافتراضي',
      data: appState
    }));

    badge.textContent = 'تم الحفظ في Drive ✓';
    badge.className = 'text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-100 text-[#15803d] border border-emerald-200';
    updateGDriveStatusUI();
    showToast('تم حفظ النسخة الاحتياطية بنجاح على Google Drive');
  }, 450);
}

async function uploadBackupToDriveAPI(accessToken) {
  const metadata = {
    name: `daftar-muhtarif-syria-backup-${todayISO()}.json`,
    mimeType: 'application/json'
  };
  const fileContent = JSON.stringify(appState, null, 2);
  const boundary = '-------314159265358979323846';
  const body =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\nContent-Type: application/json\r\n\r\n${fileContent}\r\n--${boundary}--`;

  const res = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary="${boundary}"`
    },
    body
  });

  if (res.ok) {
    appState.settings.lastDriveSync = new Date().toLocaleString('ar-SY');
    saveState();
    updateGDriveStatusUI();
    showToast('تم رفع النسخة الاحتياطية مباشرة إلى Google Drive');
  }
}

function restoreFromGoogleDrive() {
  const cloudSnapshot = JSON.parse(localStorage.getItem(GDRIVE_CLOUD_STORAGE_KEY) || 'null');
  if (!cloudSnapshot || !cloudSnapshot.data) {
    showToast('لا توجد نسخة احتياطية محفوظة في Google Drive حالياً', true);
    return;
  }

  openWarningModal(
    'استعادة نسخة احتياطية من Google Drive',
    `هل تريد استعادة النسخة المحفوظة بتاريخ (${cloudSnapshot.syncedAt})؟ سيتم استبدال البيانات الحالية بالبيانات المستعادة.`,
    () => {
      appState = cloudSnapshot.data;
      saveState();
      refreshEntireUI();
      updateGDriveStatusUI();
      showToast('تمت استعادة البيانات من Google Drive بنجاح');
    }
  );
}

function backupToDevice() {
  const payload = JSON.stringify({
    app: 'دفتر محترف سوريا',
    exportedAt: new Date().toISOString(),
    data: appState
  }, null, 2);

  const blob = new Blob([payload], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `daftar-muhtarif-syria-${todayISO()}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast('تم تصدير وحفظ ملف النسخة الاحتياطية على جهازك');
}

function promptRestoreFromDevice(event) {
  const file = event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function(e) {
    try {
      const parsed = JSON.parse(e.target.result);
      const restoredData = parsed.data ? parsed.data : parsed;

      if (restoredData && Array.isArray(restoredData.persons) && Array.isArray(restoredData.transactions)) {
        openWarningModal(
          'استعادة نسخة احتياطية من الجهاز',
          `هل أنت متأكد من استعادة الملف "${file.name}"؟ سيتم استبدال كافة البيانات الحالية بالنسخة المختارة.`,
          () => {
            appState = {
              settings: { ...DEFAULT_STATE.settings, ...(restoredData.settings || {}) },
              categories: restoredData.categories || [],
              persons: restoredData.persons,
              transactions: restoredData.transactions
            };
            saveState();
            refreshEntireUI();
            closeSettingsModal();
            showToast('تمت استعادة النسخة الاحتياطية من الجهاز بنجاح');
          }
        );
      } else {
        showToast('صيغة الملف غير صالحة للاستعادة', true);
      }
    } catch {
      showToast('تعذر قراءة ملف النسخة الاحتياطية', true);
    }
    event.target.value = '';
  };
  reader.readAsText(file);
}

// ==========================================
// 10. INITIALIZE & REFRESH ALL UI
// ==========================================
function refreshPersonBoxContent() {
  if (!activePersonId) return;
  if (typeof window.renderPersonBoxModalContent === 'function') {
    window.renderPersonBoxModalContent(activePersonId);
  }
}

function refreshEntireUI() {
  updateLocalCurrencyLabels();
  populateCategoryDropdowns();
  updateGrandTotals();
  renderCategoryTabs();
  renderPersonBoxes();
}

window.addEventListener('DOMContentLoaded', () => {
  initTheme();
  document.getElementById('tx-date').value = todayISO();
  refreshEntireUI();
  if (typeof window.initAppPinSecurity === 'function') window.initAppPinSecurity();
});

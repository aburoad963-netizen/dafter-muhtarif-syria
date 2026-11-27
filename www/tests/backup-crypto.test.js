const test = require('node:test');
const assert = require('node:assert/strict');
const { encryptData, decryptEnvelope, isEnvelope } = require('../backup-pro.js');

test('encrypt then decrypt round-trips the original data', async () => {
  const data = { persons: [{ id: 'p1' }], categories: [], transactions: [], settings: {} };
  const env = await encryptData(data, 'correct horse battery staple');
  assert.equal(isEnvelope(env), true);
  const back = await decryptEnvelope(env, 'correct horse battery staple');
  assert.deepEqual(back, data);
});

test('decrypting with the wrong password throws a clear error', async () => {
  const env = await encryptData({ persons: [], categories: [], transactions: [], settings: {} }, 'rightpass');
  await assert.rejects(() => decryptEnvelope(env, 'wrongpass'), /كلمة السر/);
});

test('a corrupted envelope (tampered ciphertext) throws, does not silently return garbage', async () => {
  const env = await encryptData({ persons: [], categories: [], transactions: [], settings: {} }, 'pw');
  env.data = env.data.slice(0, -4) + 'abcd';
  await assert.rejects(() => decryptEnvelope(env, 'pw'));
});

test('applyRestoredDatabase snapshots current state before overwriting', async () => {
  const store = {};
  globalThis.localStorage = {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = v; },
    removeItem: (k) => { delete store[k]; }
  };
  globalThis.appState = {
    settings: { localCurrencySymbol: 'ل.س' },
    categories: [{ id: 'cat-old', name: 'Old' }],
    persons: [{ id: 'p-old', name: 'Old Person', categoryId: '' }],
    transactions: [{ id: 'tx-old', personId: 'p-old', direction: 'لنا', amount: 1, currency: 'USD', details: '', date: '2026-01-01' }]
  };
  let savedCalls = 0;
  globalThis.saveState = () => { savedCalls++; };
  let refreshed = 0;
  globalThis.refreshEntireUI = () => { refreshed++; };

  const preCallSnapshot = JSON.stringify(globalThis.appState);
  delete require.cache[require.resolve('../backup-pro.js')];
  const { applyRestoredDatabase } = require('../backup-pro.js');

  applyRestoredDatabase({
    settings: { localCurrencySymbol: '₺' },
    categories: [],
    persons: [],
    transactions: []
  });

  assert.equal(globalThis.localStorage.getItem('dm_pre_restore_snapshot_v1'), preCallSnapshot);
  assert.equal(globalThis.appState.settings.localCurrencySymbol, '₺');
  assert.equal(savedCalls, 1);
  assert.equal(refreshed, 1);

  delete globalThis.localStorage;
  delete globalThis.appState;
  delete globalThis.saveState;
  delete globalThis.refreshEntireUI;
});

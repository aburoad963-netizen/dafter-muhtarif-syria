const test = require('node:test');
const assert = require('node:assert/strict');
const { hashPin } = require('../pin-lock.js');

test('hashPin is deterministic for the same pin and salt', async () => {
  const a = await hashPin('1234', 'fixed-salt');
  const b = await hashPin('1234', 'fixed-salt');
  assert.equal(a, b);
});

test('hashPin differs for different salts', async () => {
  const a = await hashPin('1234', 'salt-a');
  const b = await hashPin('1234', 'salt-b');
  assert.notEqual(a, b);
});

test('hashPin differs for different pins', async () => {
  const a = await hashPin('1234', 'same-salt');
  const b = await hashPin('5678', 'same-salt');
  assert.notEqual(a, b);
});

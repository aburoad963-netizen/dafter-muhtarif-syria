const test = require('node:test');
const assert = require('node:assert/strict');
const { describeStatus } = require('../license-ui.js');

test('describeStatus: trial shows days and docs left', () => {
  const msg = describeStatus({ status: 'trial', daysLeft: 3, docsLeft: 10 });
  assert.match(msg, /3/);
  assert.match(msg, /10/);
});

test('describeStatus: expired, not tampered', () => {
  assert.match(describeStatus({ status: 'expired', tampered: false }), /انتهت/);
});

test('describeStatus: expired, tampered', () => {
  assert.match(describeStatus({ status: 'expired', tampered: true }), /غير صالحة/);
});

test('describeStatus: activated', () => {
  assert.match(describeStatus({ status: 'activated' }), /مُفعَّل/);
});

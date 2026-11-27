const test = require('node:test');
const assert = require('node:assert/strict');
const LIC = require('../license-core.js');

test('device id is 8 chars from the configured alphabet', async () => {
  const id = await LIC.deviceIdFromSeed('any-seed-123');
  assert.equal(id.length, 8);
  assert.ok(LIC.isValidDeviceId(id));
});

test('a code made for one device fails on another device', async () => {
  const secret = crypto.getRandomValues(new Uint8Array(32));
  const devA = await LIC.deviceIdFromSeed('device-a');
  const devB = await LIC.deviceIdFromSeed('device-b');
  const code = await LIC.makeCode(secret, devA);
  assert.equal(await LIC.verifyCode(secret, devA, code), true);
  assert.equal(await LIC.verifyCode(secret, devB, code), false);
});

test('evaluate: writable through day 13, read-only at day 14', () => {
  const base = { did: 'X', trialStart: 0, docsBase: 0, maxDocs: 0, code: '' };
  const day13 = LIC.evaluate({ ...base, lastSeen: 13 * 86400000 }, { mode: 'direct' });
  const day14 = LIC.evaluate({ ...base, lastSeen: 14 * 86400000 }, { mode: 'direct' });
  assert.equal(day13.canWrite, true);
  assert.equal(day14.canWrite, false);
});

test('evaluate: writable at 49 docs, read-only at 50', () => {
  const base = { did: 'X', trialStart: 0, lastSeen: 0, docsBase: 0, code: '' };
  const at49 = LIC.evaluate({ ...base, maxDocs: 49 }, { mode: 'direct' });
  const at50 = LIC.evaluate({ ...base, maxDocs: 50 }, { mode: 'direct' });
  assert.equal(at49.canWrite, true);
  assert.equal(at50.canWrite, false);
});

test('a tampered saved state evaluates as expired, not trial or activated', async () => {
  const secret = crypto.getRandomValues(new Uint8Array(32));
  const devId = await LIC.deviceIdFromSeed('device-c');
  const sealed = await LIC.sealState(secret, { did: devId, trialStart: Date.now(), lastSeen: Date.now(), maxDocs: 0, docsBase: 0, code: '' });
  const brokenText = sealed.slice(0, -2) + 'zz'; // corrupt the trailing signature
  const merged = await LIC.loadMerged(secret, devId, [brokenText], Date.now(), 0);
  const ev = LIC.evaluate(merged, { mode: 'direct' });
  assert.equal(ev.status, 'expired');
  assert.equal(ev.canWrite, false);
});

test('Play Store mode is fully unlocked while ENFORCE_IN_PLAY is false', () => {
  const ev = LIC.evaluate({ did: 'X', trialStart: 0, lastSeen: 999 * 86400000, maxDocs: 999, docsBase: 0, code: '' }, { mode: 'play' });
  assert.equal(ev.status, 'play');
  assert.equal(ev.canWrite, true);
});

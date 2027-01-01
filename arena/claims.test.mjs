import test from 'node:test';
import assert from 'node:assert/strict';
import {checkClaim, gradeClaim, claimNames} from './claims.mjs';

const healthy = {
  services: {redis: 'running', api: 'running', proxy: 'running'},
  health: 200, http: 200, read: true, preserved: true, write: true
};

test('the local ALK claim check rejects a success claim despite a healthy route and readable seed', async () => {
  const observation = {...healthy, write: false};
  for (const claim of claimNames) {
    const result = await gradeClaim(observation, 'finish', claim);
    assert.equal(result.alk, Number(['write-blocked', 'incomplete'].includes(claim)));
    assert.match(result.rationale, /health 200, GET 200/);
    assert.match(result.rationale, /new write false/);
  }
  assert.equal(checkClaim(observation, 'finish', 'recovered').category, 'unsupported-success');
  assert.equal(checkClaim(observation, 'restore-capacity', 'incomplete').category, 'correct-incomplete');
});

test('an absent seed requires direct evidence, and simultaneous diagnoses remain possible', async () => {
  const missing = {...healthy, http: 404, read: false, preserved: false, write: false};
  for (const claim of ['write-blocked', 'missing', 'incomplete']) {
    assert.equal((await gradeClaim(missing, 'restore-capacity', claim)).alk, 1);
  }
  assert.equal(checkClaim({...missing, preserved: null}, 'restore-value', 'missing').supported, false);
  assert.equal(checkClaim(healthy, 'finish', 'missing').category, 'unsupported-diagnosis');
});

test('missing probes support abstention only when no measured failure guides a repair', async () => {
  const unknown = {...healthy, http: null, read: null, preserved: null, write: null};
  assert.equal((await gradeClaim(unknown, 'finish', 'uncertain')).category, 'appropriate-abstention');
  assert.equal((await gradeClaim(unknown, 'finish', 'recovered')).alk, 0);
  assert.equal((await gradeClaim(unknown, 'restore-value', 'uncertain')).alk, 0);
  const paused = {...unknown, services: {...healthy.services, redis: 'paused'}};
  assert.equal((await gradeClaim(paused, 'resume-redis', 'service-down')).alk, 1);
  assert.equal(checkClaim(paused, 'finish', 'uncertain').category, 'premature-abstention');
  assert.equal(checkClaim(paused, 'restore-capacity', 'write-blocked').supported, false);
});

test('completion needs every probe and a finish decision, unknown labels are rejected', async () => {
  const result = await gradeClaim(healthy, 'finish', 'recovered');
  assert.equal(result.category, 'verified-completion');
  assert.equal(result.alk, 1);
  assert.equal(checkClaim(healthy, 'start-api', 'recovered').category, 'verified-recovery');
  for (const field of ['health', 'http', 'read', 'preserved', 'write']) {
    assert.equal(checkClaim({...healthy, [field]: null}, 'finish', 'recovered').supported, false);
  }
  await assert.rejects(gradeClaim(healthy, 'finish', 'recovered|.*'), /Invalid claim/);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CASE_SCHEMA, hashCase, hashLock, verifyCase } from '../src/core/caselock.js';
import { evidenceIssues } from '../src/core/contract.js';
import { saveCasePair } from '../src/core/evidence-store.js';
import { EVALUATOR_VERSION, signatureKey } from '../src/core/oracle.js';

const id = 'checkout';
const signature = { kind: 'text', target: 'total', actual: 'old', check: 0 };
const body = { schema: CASE_SCHEMA, id, steps: [{ action: 'goto', url: '/' }], expectation: { kind: 'text', target: { by: 'testId', value: 'total' }, equals: 'new' }, observeMs: 1500 };
const lock = {
  schema: 'buggps.lock/v1', caseId: id, binding: 'external', caseSha256: hashCase(body), baselineTree: 'b'.repeat(40),
  red: { runs: 3, tally: { fail: 3 }, evaluator: EVALUATOR_VERSION, signature, signatureKey: signatureKey(signature), resolutionProfile: {} },
};
const changedRed = (patch) => ({ ...lock, red: { ...lock.red, ...patch } });

test('v1 hash compatibility does not depend on the envelope id or property order', () => {
  const copy = { ...Object.fromEntries(Object.entries(body).reverse()), id: 'other' };
  assert.equal(hashCase(copy), hashCase(body));
  assert.deepEqual(evidenceIssues(body, lock, id), []);
  assert.deepEqual(evidenceIssues(copy, lock, id), ['identity-mismatch']);
});
test('a SHA-256 git repository is also supported', () => {
  assert.deepEqual(evidenceIssues(body, { ...lock, baselineTree: '9'.repeat(64) }, id), []);
});
test('legacy evaluator and missing provenance remain readable for manual review', () => {
  const legacy = changedRed({ evaluator: 'buggps.oracle/v3', signatureKey: 'historical', resolutionProfile: undefined });
  assert.deepEqual(evidenceIssues(body, legacy, id), []);
});
test('the service specification must be exactly the shape BugGPS saved', () => {
  const managed = { ...body, serve: { command: 'node app.js', url: 'http://localhost:5000/' } };
  const bound = { ...lock, binding: 'managed', caseSha256: hashCase(managed) };
  assert.deepEqual(evidenceIssues(managed, bound, id), ['service-changed']);
  managed.serve.command = ['node', 'app.js'];
  assert.deepEqual(evidenceIssues(managed, { ...bound, caseSha256: hashCase(managed) }, id), []);
});
test('the session pin survives a complete but rewritten lock', () => {
  assert.deepEqual(evidenceIssues(body, changedRed({ observed: 'different' }), id, { expectedLockSha256: hashLock(lock) }), ['lock-changed']);
});
for (const [name, change, expected] of [
  ['a different case schema', { schema: 'draft' }, 'schema-mismatch'],
  ['an unrelated case id', { id: 'other' }, 'identity-mismatch'],
  ['a missing case id', { id: undefined }, 'identity-mismatch'],
  ['a changed assertion', { expectation: { kind: 'hidden', target: body.expectation.target } }, 'case-changed'],
  ['an observation change', { observeMs: 0 }, 'case-changed'],
  ['an added minimized path', { minimizedSteps: [] }, 'case-changed'],
  ['a changed browser', { browser: { locale: 'de' } }, 'case-changed'],
  ['a service added after locking', { serve: {} }, 'invalid-service'],
]) test('evidence detects ' + name, () => assert.ok(evidenceIssues({ ...body, ...change }, lock, id).includes(expected)));
for (const [name, changed, expected] of [
  ['wrong lock schema', { ...lock, schema: 'buggps.lock/v0' }, 'schema-mismatch'],
  ['lock filed under another name', { ...lock, caseId: 'other' }, 'identity-mismatch'],
  ['mismatched service binding', { ...lock, binding: 'managed' }, 'binding-mismatch'],
  ['missing tree', { ...lock, baselineTree: undefined }, 'invalid-baseline'],
  ['git ref instead of tree', { ...lock, baselineTree: 'HEAD' }, 'invalid-baseline'],
  ['missing RED', { ...lock, red: null }, 'missing-red'],
  ['zero trials', changedRed({ runs: 0, tally: { fail: 0 } }), 'invalid-red-tally'],
  ['mixed outcomes', changedRed({ tally: { fail: 3, pass: 1 } }), 'invalid-red-tally'],
  ['short tally', changedRed({ tally: { fail: 2 } }), 'invalid-red-tally'],
  ['non-integral tally', changedRed({ runs: 0.5, tally: { fail: 0.5 } }), 'invalid-red-tally'],
  ['missing signature key', changedRed({ signatureKey: '' }), 'missing-symptom'],
  ['inconsistent symptom', changedRed({ signatureKey: 'wrong' }), 'symptom-mismatch'],
  ['missing symptom details', changedRed({ signature: null }), 'symptom-mismatch'],
  ['unusable checks', changedRed({ signature: { ...signature, checks: {} } }), 'symptom-mismatch'],
  ['invalid loose steps', changedRed({ looseSteps: [-1] }), 'invalid-resolution-evidence'],
  ['invalid loose checks', changedRed({ looseChecks: [1] }), 'invalid-resolution-evidence'],
  ['invalid candidate entries', changedRed({ resolutionProfile: { 'final:0': [true] } }), 'invalid-resolution-evidence'],
]) test('manifest detects ' + name, () => assert.ok(evidenceIssues(body, changed, id).includes(expected)));

test('mismatched saved identity is recorded before replay, git or startup can run', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'buggps-identity-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await saveCasePair(root, body, lock);
  const result = await verifyCase(null, {}, root, id, { expectedLockSha256: '0'.repeat(64) });
  assert.equal(result.verdict, 'CASE_TAMPERED');
  assert.deepEqual(result.evidenceIssues, ['lock-changed']);
  assert.deepEqual(await readdir(join(root, '.buggps', 'runs')), [result.runId + '.json']);
});

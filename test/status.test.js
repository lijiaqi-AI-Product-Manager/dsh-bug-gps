import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { verificationGaps, assessRun } from '../src/core/proof.js';
import { projectStatus } from '../src/core/status.js';
import { verifiedPair, verifiedRepo, privateText } from './fixtures/verification.js';

test('a complete local verification has no gaps', () => {
  const { body, lock, record } = verifiedPair();
  assert.deepEqual(verificationGaps(body, lock, record, 'matched'), []);
});
for (const [name, field, value, expected] of [
  ['a different verdict', 'verdict', 'NEEDS_REVIEW', 'not-verified'],
  ['outdated evaluator', 'evaluator', 'buggps.oracle/v10', 'evaluator-changed'],
  ['another lock', 'lockSha256', '0'.repeat(64), 'changed-evidence'],
  ['another case', 'caseSha256', '0'.repeat(64), 'changed-evidence'],
  ['external binding', 'binding.mode', 'external', 'unbound-service'],
  ['changed service URL', 'binding.url', 'http://localhost:9/', 'unbound-service'],
  ['changed service command', 'binding.command', ['other'], 'unbound-service'],
  ['absent tree', 'treeAfter', undefined, 'unbound-code'],
  ['unstable tree', 'treeBefore', 'd'.repeat(40), 'unbound-code'],
  ['different baseline', 'baselineTree', 'c'.repeat(40), 'unbound-code'],
  ['missing origin proof', 'check.navigation', null, 'origin-unconfirmed'],
  ['departed baseline', 'baselineControl.navigation', { sameOrigin: false }, 'origin-unconfirmed'],
  ['missing check', 'check', undefined, 'missing-pass'],
  ['mixed check', 'check.tally', { pass: 3, fail: 1 }, 'missing-pass'],
  ['zero successes', 'check.tally', { pass: 0 }, 'missing-pass'],
  ['missing control', 'baselineControl', undefined, 'missing-control'],
  ['unmatched control', 'baselineControl.matchesLockedFailure', false, 'missing-control'],
  ['incomplete control', 'baselineControl.tally', { fail: 2 }, 'missing-control'],
  ['divergent symptom', 'baselineControl.signatureKey', 'different', 'missing-control'],
  ['changed window', 'observeMs', 10, 'window-changed'],
  ['missing observations', 'check.observation', undefined, 'incomplete-observation'],
  ['incomplete sampling', 'check.observation.runs', [{ samples: 1, elapsedMs: 501 }], 'incomplete-observation'],
  ['short window', 'check.observation.runs.1.elapsedMs', 499, 'incomplete-observation'],
  ['disabled action', 'check.disabledSteps', [1], 'review-flags'],
  ['new loose step', 'check.looseSteps', [0], 'review-flags'],
  ['unchecked review reason', 'reviewReasons', ['negative-only'], 'review-flags'],
  ['missing target profile', 'check.resolutionProfile', undefined, 'locator-provenance'],
  ['unrecognized target', 'check.resolutionProfile', { 'final:0': ['other'] }, 'locator-provenance'],
]) test('status refuses to rely on ' + name, () => {
  const { body, lock, record } = verifiedPair();
  const keys = field.split('.');
  const key = keys.pop();
  const dest = keys.reduce((object, k) => object[k], record);
  dest[key] = value;
  const gaps = verificationGaps(body, lock, record, 'matched');
  assert.ok(gaps.includes(expected), JSON.stringify(gaps));
});

test('a healthy history supports the gate, while patch replacement, removal and changed code do not', async t => {
  const f = await verifiedRepo(t);
  const status = await projectStatus(f.repo);
  assert.equal(status.gate.passed, true, JSON.stringify(status));
  assert.doesNotMatch(JSON.stringify(status), new RegExp(privateText));
  const historical = await assessRun(f.repo, f.body, f.lock, f.record, { historical: true });
  assert.equal(historical.applies, null);
  assert.equal(historical.currentVerified, false);
  assert.equal(historical.supported, true);
  const file = join(f.repo, '.buggps', 'runs', f.record.runId + '.patch');
  await writeFile(file, 'X'.repeat(f.record.patch.bytes));
  assert.equal((await assessRun(f.repo, f.body, f.lock, f.record, { currentTree: f.tree })).patch, 'mismatch');
  await rm(file);
  const missing = await assessRun(f.repo, f.body, f.lock, f.record, { currentTree: f.tree });
  assert.equal(missing.patch, 'missing');
  assert.equal(missing.currentVerified, false);
  await writeFile(join(f.repo, 'change.txt'), 'new');
  const changed = await projectStatus(f.repo);
  assert.equal(changed.gate.passed, false);
  assert.ok(changed.cases[0].latest.reasons.includes('code-changed'));
});

const cli = fileURLToPath(new URL('../bin/buggps.js', import.meta.url));
function run(repo, ...args) {
  return spawnSync(process.execPath, [cli, 'status', '--repo', repo, '--json', '--browser-path', 'missing', ...args], { encoding: 'utf8', windowsHide: true, timeout: 30000 });
}
test('status alone is informational, while --require-verified refuses empty projects', async t => {
  const repo = await mkdtemp(join(tmpdir(), 'buggps-status-'));
  t.after(() => rm(repo, { recursive: true, force: true }));
  assert.equal(run(repo).status, 0);
  const gated = run(repo, '--require-verified');
  assert.equal(gated.status, 1, gated.stderr);
  assert.deepEqual(JSON.parse(gated.stdout).gate.reasons, ['no-cases']);
});
test('the CLI gate accepts a selected supported case and rejects a history gap', async t => {
  const f = await verifiedRepo(t);
  const first = run(f.repo, '--id', f.body.id, '--require-verified');
  assert.equal(first.status, 0, first.stdout + first.stderr);
  assert.equal(JSON.parse(first.stdout).gate.passed, true);
  await writeFile(join(f.repo, '.buggps', 'runs', 'incomplete.json'), '{');
  const again = run(f.repo, '--require-verified');
  assert.equal(again.status, 1, again.stdout + again.stderr);
  assert.ok(JSON.parse(again.stdout).gate.reasons.includes('incomplete-history'));
});

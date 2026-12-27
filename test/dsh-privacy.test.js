import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { writeFile } from 'node:fs/promises';
import { privateText, verifiedRepo, verifiedPair } from './fixtures/verification.js';
import { projectStatus } from '../src/core/status.js';
import { saveCasePair } from '../src/core/evidence-store.js';
import { createToolSpecs } from '../src/dsh/tools.js';

function tool(repo) {
  const spec = createToolSpecs({ resolveCwd: async () => repo, guardActive: () => true }).find(item => item.name === 'buggps_status');
  return { read: args => spec.execute(args, { signal: new AbortController().signal }),
    render: value => spec.output.render({}, value)[0].text };
}
test('DSH lists omit original expectations and observations from structured values and text', async t => {
  const { repo } = await verifiedRepo(t);
  const status = tool(repo);
  const summary = await status.read({});
  assert.equal(summary.status, 'OK');
  assert.ok(!JSON.stringify(summary).includes(privateText));
  assert.ok(!status.render(summary).includes(privateText));
  assert.equal(summary.cases[0].latest.current_verified, true);
  assert.deepEqual(summary.gate, { passed: true, reasons: [] });
});
test('a single named case can be selected without sharing values from another case', async t => {
  const { repo, tree } = await verifiedRepo(t);
  const extra = verifiedPair(tree, 'other');
  await saveCasePair(repo, extra.body, extra.lock);
  const status = tool(repo);
  const all = await status.read({});
  assert.deepEqual(all.gate, (await projectStatus(repo)).gate);
  assert.equal(all.gate.passed, false);
  const one = await status.read({ case_id: 'coupon' });
  assert.deepEqual(one.cases.map(c => c.case_id), ['coupon']);
  assert.equal(one.gate.passed, true);
  assert.equal(one.cases[0].before_fix, undefined);
  const explicit = await status.read({ case_id: 'coupon', include_details: true });
  assert.equal(explicit.cases[0].before_fix, privateText);
  assert.ok(explicit.cases[0].expectation.includes(privateText));
  assert.equal(explicit.cases.length, 1);
});
test('an invalid scope or mistyped flag never expands to all cases or unlocks detailed values', async () => {
  const status = tool(process.cwd());
  for (const args of [{ include_details: true }, { case_id: '../escape' }, { case_id: '' },
    { case_id: 'coupon', include_details: 'false' }, { check_browser: 'yes' }]) {
    const value = await status.read(args);
    assert.equal(value.status, 'TEST_INVALID', JSON.stringify(args));
    assert.equal(value.cases, undefined);
  }
});
test('DSH and CLI both reject incomplete history even if the last visible verdict is VERIFIED', async t => {
  const { repo } = await verifiedRepo(t);
  await writeFile(join(repo, '.buggps', 'runs', 'partial.json'), '{');
  const status = tool(repo);
  const value = await status.read({ case_id: 'coupon' });
  assert.equal(value.history_warning.skipped_runs, 1);
  assert.equal(value.gate.passed, false);
  assert.deepEqual(value.gate, (await projectStatus(repo, { caseId: 'coupon' })).gate);
  assert.match(status.render(value), /incomplete-history/);
});

test('DSH attention_only narrows the list, never the evidence gate or consent boundary', async t => {
  const { repo, tree } = await verifiedRepo(t);
  const extra = verifiedPair(tree, 'waiting');
  await saveCasePair(repo, extra.body, extra.lock);
  const status = tool(repo);
  const filtered = await status.read({ attention_only: true });
  assert.deepEqual(filtered.scope, { total: 2, unresolved: 1, attention_only: true });
  assert.deepEqual(filtered.cases.map(c => c.case_id), ['waiting']);
  assert.match(filtered.cases[0].next, /Verify/);
  assert.deepEqual(filtered.gate, (await projectStatus(repo)).gate);
  assert.ok(!JSON.stringify(filtered).includes(privateText));
  const one = await status.read({ attention_only: true, case_id: 'coupon', include_details: true });
  assert.equal(one.gate.passed, true);
  assert.deepEqual(one.cases, []);
  assert.equal((await status.read({ attention_only: 'true' })).status, 'TEST_INVALID');
});

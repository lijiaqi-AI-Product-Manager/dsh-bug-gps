import test from 'node:test';
import assert from 'node:assert/strict';
import { verifiedPair } from './fixtures/verification.js';
import { verificationGaps } from '../src/core/proof.js';

function gapsWithTrace(trace, control = false) {
  const { body, lock, record } = verifiedPair();
  (control ? record.baselineControl : record.check).trace = trace;
  return verificationGaps(body, lock, record, 'matched');
}
for (const [name, trace, control] of [
  ['failed candidate', { sample: [{ run: 1, outcome: 'fail' }] }],
  ['passing baseline', { sample: [{ run: 1, outcome: 'pass' }] }, true],
  ['excess attempts', { attempts: 4 }],
  ['late candidate failure', { lateFailures: 1 }],
  ['impossible omissions', { omitted: 10 }],
  ['out-of-order sample', { sample: [{ run: 2, outcome: 'pass' }] }],
  ['missing trial row', { attempts: 3, sample: [], omitted: 0 }],
  ['invalid sample', { sample: 'unknown' }],
]) test('proof flags a contradictory trace: ' + name, () => {
  assert.ok(gapsWithTrace(trace, control).includes('inconsistent-trace'));
});
test('old evidence without trial summaries remains readable', () => {
  assert.deepEqual(gapsWithTrace(undefined), []);
  assert.deepEqual(gapsWithTrace({ slowest: [] }), []);
});
test('a complete evidence trace agrees with its phase', () => {
  for (const control of [true, false]) {
    const sample = [1, 2, 3].map(run => ({ run, outcome: control ? 'fail' : 'pass' }));
    assert.deepEqual(gapsWithTrace({ attempts: 3, sample, omitted: 0, lateFailures: 0 }, control), []);
  }
});

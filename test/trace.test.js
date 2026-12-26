import { test } from 'node:test';
import assert from 'node:assert/strict';
import { traceTrials } from '../src/core/trace.js';

const trials = [
  { outcome: 'fail', check: 0, late: true, durationMs: 1119, pageErrors: 1, stepMs: [80, 20, 60], observation: { maxGapMs: 82 } },
  { outcome: 'step-error', stepIndex: 1, durationMs: 504, pageErrors: 2, stepMs: [31, 460] },
  { outcome: 'pass', late: true, durationMs: 1201, pageErrors: 1, stepMs: [23, 50, 51], observation: { maxGapMs: 65 } },
];
const trace = traceTrials({ trials });
for (const [name, actual, expected] of [
  ['all runs', trace.attempts, 3],
  ['no omissions', trace.omitted, 0],
  ['one-based attempt', trace.sample[2].run, 3],
  ['one-based primary check', trace.sample[0].check, 1],
  ['one-based failing step', trace.sample[1].step, 2],
  ['missing index', trace.sample[0].step, null],
  ['late failure count', trace.lateFailures, 1],
  ['largest sampling gap', trace.peakGapMs, 82],
  ['page error counts', trace.pageErrors, 4],
  ['stable ranked steps', trace.slowest.map(t => t.step), [2, 3, 1]],
  ['partial step denominator', trace.slowest[1].samples, 2],
  ['rounded per-completion mean', trace.slowest[1].meanMs, 56],
  ['single largest cost', trace.slowest[0].maxMs, 460],
  ['elapsed run time', trace.sample[1].ms, 504],
]) test('trace preserves ' + name, () => assert.deepEqual(actual, expected));

test('long trial lists and long journeys have bounded projections and exact omission counts', () => {
  const data = traceTrials({ trials: Array.from({ length: 120 }, (_, index) => ({
    outcome: 'fail', late: index > 9, stepMs: Array.from({ length: 180 }, (_, i) => 180 - i),
  })) });
  assert.equal(data.attempts, 120);
  assert.equal(data.sample.length, 12);
  assert.equal(data.omitted, 108);
  assert.equal(data.lateFailures, 110);
  assert.equal(data.slowest.length, 5);
  assert.equal(data.slowest[0].samples, 120);
});
test('a tied mean uses peak cost then step order', () => {
  const data = traceTrials({ trials: [{ stepMs: [100, 20, 20] }, { stepMs: [100, 180, 180] }] });
  assert.deepEqual(data.slowest.map(t => t.step), [2, 3, 1]);
});
test('absent sampling is not represented by a zero-millisecond observation gap', () => {
  assert.equal(traceTrials({}).peakGapMs, null);
  assert.equal(traceTrials({ trials: [{ observation: { maxGapMs: 0 } }] }).peakGapMs, 0);
});
test('diagnostics are projected by allowlist and never retain arbitrary values', () => {
  const secret = 'private-fixture-value';
  const data = traceTrials({ trials: [{ outcome: secret, check: secret, reason: secret, stepIndex: -1, stepMs: [NaN, secret, -1], pageErrors: secret, durationMs: Infinity, observation: { maxGapMs: secret } }] });
  assert.deepEqual(data.slowest, []);
  assert.equal(data.sample[0].outcome, 'unknown');
  assert.equal(data.sample[0].step, null);
  assert.doesNotMatch(JSON.stringify(data), /private-fixture-value/);
});

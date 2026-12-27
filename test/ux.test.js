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

import { nextAction } from '../src/core/advice.js';
import { Verdict } from '../src/core/caselock.js';
for (const verdict of Object.values(Verdict)) test('next action is localized and safe: ' + verdict, () => {
  const run = { verdict, review: ['private-fixture-value'], gaps: [] };
  assert.match(nextAction(run, 'zh-CN'), /[一-龥]/);
  assert.match(nextAction(run), /^[A-Z]/);
  assert.doesNotMatch(nextAction(run), /private-fixture/);
});
for (const [code, expected] of Object.entries({
  'patch-mismatch': /patch/, 'negative-only': /positive/, 'locator-drift': /target/,
  'changed-evidence': /lock/, 'baseline-not-reproduced': /separately/,
  'origin-unconfirmed': /redirects/, 'window-changed': /observation/,
})) test('evidence warning takes precedence over VERIFIED: ' + code, () => {
  assert.match(nextAction({ verdict: 'VERIFIED', supported: false, gaps: [code] }), expected);
});

import { reportText } from '../src/core/report.js';
test('the report locale applies to the terminal and missing evidence advice', () => {
  const data = { contract: { binding: 'external', steps: 2, checks: ['text'], issues: ['invalid-case'] },
    runs: [{ at: '2026', supported: false, verdict: 'FLAKY', gaps: ['not-verified'], review: [] }], skippedFiles: 3, total: 4 };
  const output = reportText(data, 'zh-CN');
  for (const snippet of ['外部服务', '未检查当前代码', '用例需复核', '未能读取', '1 / 4', '3 条项目记录不可读']) {
    assert.ok(output.includes(snippet), snippet);
  }
  assert.match(reportText(data), /Case review · invalid-case/);
  assert.match(reportText({ ...data, runs: [] }, 'zh-CN'), /未能读取/);
  assert.match(reportText({ ...data, skippedFiles: 0, contract: { ...data.contract, issues: [] }, runs: [] }, 'zh-CN'), /修改应用后/);
});

import { statusText } from '../src/core/status.js';
import { parseCommandLine } from '../src/cli/options.js';
test('attention mode narrows human output without changing gate scope', () => {
  const status = { status: 'ATTENTION', gate: { reasons: ['incomplete-history'] }, skippedCases: 1, skippedRuns: 2, orphanRuns: 3,
    cases: [{ id: 'passed', currentVerified: true, latest: { reasons: [], verificationGaps: [] } }, { id: 'waiting' }] };
  const output = statusText(status, parseCommandLine(['status', '--attention', '--lang', 'zh-CN']).values);
  assert.match(output, /1\/2/);
  assert.match(output, /waiting · 尚未验证/);
  assert.match(output, /孤立记录 3/);
  assert.doesNotMatch(output, /passed/);
  assert.equal(status.cases.length, 2);
});
test('attention never silently filters JSON or other commands', () => {
  assert.throws(() => parseCommandLine(['status', '--json', '--attention']));
  assert.throws(() => parseCommandLine(['report', '--id', 'one', '--attention']));
  assert.throws(() => parseCommandLine(['status', '--lang', 'xx']));
});

import { renderReport } from '../src/cli/report-html.js';
function example(overrides = {}) {
  return { contract: { binding: 'managed', steps: 3, checkpoints: 0, observeMs: 500, checks: ['text'], issues: [] },
    total: 1, skippedFiles: 0, evaluator: 'buggps.oracle/v12',
    runs: [{ at: '2026-01-01T10:00:00.000Z', sameContract: true, verdict: 'FLAKY',
      supported: false, patch: 'absent', gaps: ['not-verified'], review: [], ...overrides }] };
}
test('first screen pairs the historical verdict with scoped advice instead of a generic success', () => {
  const html = renderReport(example({ verdict: 'VERIFIED', patch: 'missing', gaps: ['patch-missing'] }), 'zh-CN');
  assert.ok(html.indexOf('核对原始记录') < html.indexOf('最近一次验证'));
  assert.match(html, /补丁缺失/);
  assert.match(html, /Copyright .* Jakub Antalik/);
  assert.doesNotMatch(html, /<script|src=|本次验证通过/);
});

test('an expected RED control is not presented as a broken verification', () => {
  const control = { status: 'REPRODUCED', tally: { fail: 3 } };
  const html = renderReport(example({ control, matchesOriginal: true }));
  assert.match(html, /class="verified"><h3>Original code control<\/h3><span class="phase">Same failure reproduced/);
  assert.match(renderReport(example({ control, matchesOriginal: false })), /Original failure not matched/);
  assert.match(renderReport(example({ control: null })), /No record/);
});
test('a changed contract never borrows RED from another baseline', () => {
  const data = example({ sameContract: false });
  data.original = { status: 'REPRODUCED', tally: { fail: 23 } };
  assert.doesNotMatch(renderReport(data), /23 failed/);
});

test('trial sample shows slow failures, step and check, with explicit omissions', () => {
  const trace = { sample: [{ run: 1, outcome: 'fail', step: 4, check: 7, late: true, ms: 93 }], omitted: 18 };
  const en = renderReport(example({ candidate: { trace } }));
  for (const s of ['Failed · Late', 'Step 4 · Check 7', '93 ms', 'Other trials omitted · 18']) assert.ok(en.includes(s), s);
  assert.match(renderReport(example({ candidate: { trace } }), 'zh-CN'), /失败 · 延迟/);
  assert.doesNotMatch(renderReport(example()), /Trial sample/);
});
test('trial projection never interpolates an untrusted outcome or external markup', () => {
  const trace = { sample: [{ run: '<iframe>', outcome: 'secret-value', step: '<b>' }] };
  const html = renderReport(example({ candidate: { trace } }));
  assert.match(html, /&lt;iframe&gt;/);
  assert.doesNotMatch(html, /secret-value|<iframe>/);
});

test('timing comparison explains denominators and peaks without invented measurements', () => {
  const candidate = { trace: { slowest: [{ step: 2, meanMs: 100, maxMs: 195, samples: 2 }] } };
  assert.match(renderReport(example({ candidate })), /Peak 195 ms · 2 timings/);
  assert.match(renderReport(example({ candidate }), 'zh-CN'), /峰值 195 ms · 2 次计时/);
  candidate.trace.slowest = [];
  assert.match(renderReport(example({ candidate })), /No action timings/);
  assert.doesNotMatch(renderReport(example({ candidate })), /Peak 0/);
});

test('the review filter is useful only for mixed evidence and separates omitted history', () => {
  const data = example();
  assert.doesNotMatch(renderReport(data), /id="attention"/);
  data.runs.push({ ...data.runs[0], supported: true, verdict: 'VERIFIED' });
  data.total = 11;
  data.omitted = 9;
  const html = renderReport(data);
  assert.match(html, /Only show runs needing review · 1/);
  assert.match(html, /Earlier runs outside this export · 9/);
  assert.match(html, /class="supported"/);
});

test('offline palettes respond to system contrast without altering the print export', () => {
  const html = renderReport(example());
  assert.match(html, /@media screen and \(prefers-color-scheme:dark\)/);
  assert.match(html, /@media \(forced-colors:active\)/);
  assert.doesNotMatch(html, /@import|<script|url\(/);
});

test('a skipped record can conceal a newer result and must qualify the headline', () => {
  const data = example({ verdict: 'VERIFIED', supported: true, gaps: [] });
  data.skippedFiles = 1;
  const html = renderReport(data);
  assert.match(html, /Incomplete evidence needs review/);
  assert.match(html, /Latest readable record/);
  assert.doesNotMatch(html, /The fix passed/);
  assert.match(reportText(data), /Check unreadable/);
  data.skippedFiles = 0;
  data.contract.issues.push('invalid-case');
  assert.match(reportText(data), /Check the case and lock/);
});

import { checkHistory } from '../src/core/check-history.js';
const blank = () => ({ expectation: null, expectedFrom: null, capturedChecks: [], also: [] });
test('undo restores the prior expected and observed values as one edit', () => {
  const draft = blank();
  const history = checkHistory(draft);
  const exp = { kind: 'text', target: [{ by: 'testId', value: 'sum' }], equals: '18' };
  history.add(exp, '17');
  const before = structuredClone(draft);
  history.add({ ...exp, equals: '16' }, '14');
  history.add({ kind: 'no-page-error' });
  assert.equal(history.undo(3), true);
  assert.equal(history.undo(3), false);
  assert.equal(history.undo(4), true);
  assert.deepEqual(draft, before);
  assert.equal(history.undo(5), true);
  assert.deepEqual(draft, blank());
  assert.deepEqual(history.view(), { checkRevision: 6, canUndo: false });
});
test('undo depth is bounded, excludes app actions and never exposes history in its view', () => {
  const draft = blank();
  const history = checkHistory(draft);
  for (let i = 0; i < 50; i++) history.add({ kind: 'text', target: [], equals: String(i) }, 'private-fixture');
  draft.captureIssues = [{ code: 'incomplete' }];
  assert.doesNotMatch(JSON.stringify(history.view()), /private|equals/);
  for (let i = 0; i < 10; i++) assert.equal(history.undo(history.view().checkRevision), true);
  assert.equal(history.undo(history.view().checkRevision), false);
  assert.equal(draft.expectation.equals, '39');
  assert.equal(draft.captureIssues.length, 1);
});

import { TOOLBAR_LANGUAGES, TOOLBAR_SCRIPT } from '../src/core/recording-toolbar.js';
test('each toolbar language includes a distinct undo label', () => {
  const labels = Array.from(TOOLBAR_SCRIPT.matchAll(/"undo":"([^"]+)"/g), m => m[1]);
  assert.equal(new Set(labels).size, TOOLBAR_LANGUAGES.length);
});

test('the self-contained toolbar does not rely on host libraries or interpolate expected values as HTML', () => {
  assert.doesNotThrow(() => new Function('window', TOOLBAR_SCRIPT)({ top: {} }));
  assert.match(TOOLBAR_SCRIPT, /document.createTextNode\(entry\)/);
  assert.match(TOOLBAR_SCRIPT, /Copyright \(c\) 2026 Jakub Antalik/);
  assert.doesNotMatch(TOOLBAR_SCRIPT, /<script|@import|src="/);
});

import { leastObscured } from '../src/core/recording-toolbar.js';
for (const [width, target, expected] of [
  [1440, [1300, 710], 'bl'], [320, [120, 750], 'tr'], [320, [150, 20], 'br'],
  [768, [21, 660], 'br'], [768, [700, 690], 'bl'], [320, [75, 400], 'br'],
]) test('temporary focus avoidance at ' + width + ' over ' + target, () => {
  const [left, top] = target;
  const panel = { width: Math.min(width - 24, 360), height: 355 };
  assert.equal(leastObscured('br', panel, { left, top, right: left + 50, bottom: top + 30 }, { width, height: 812 }), expected);
});

test('the localized picker exposes its keyboard path and escape in each language', () => {
  const labels = Array.from(TOOLBAR_SCRIPT.matchAll(/"picking":"([^"]+)"/g), m => m[1]);
  assert.equal(labels.length, 8);
  for (const label of labels) assert.match(label, /Esc|Échap/);
});

test('invalid value picks have actionable help in every locale', () => {
  assert.equal([...TOOLBAR_SCRIPT.matchAll(/"field-required":"([^"]+)"/g)].length, TOOLBAR_LANGUAGES.length);
});

test('the preview overlay is isolated from accessibility and pointer input', () => {
  assert.match(TOOLBAR_SCRIPT, /id="preview" aria-hidden="true" hidden/);
  assert.match(TOOLBAR_SCRIPT, /#preview\{position:fixed;pointer-events:none/);
});

import { recordingToolbarState } from '../src/core/recording-toolbar.js';
for (const [kind, positive] of [['no-page-error', false], ['hidden', false], ['visible', true], ['value', true], ['text', true]]) {
  test('toolbar readiness distinguishes ' + kind, () => {
    const result = { expectation: { kind }, also: [], captureIssues: [] };
    assert.equal(recordingToolbarState([], result, {}, 1).positive, positive);
  });
}
test('every recording language explains the positive check before finishing', () => {
  assert.equal([...TOOLBAR_SCRIPT.matchAll(/"ready":"([^"]+)"/g)].length, 8);
});

test('printing uses a compact sample layout only for rows with no location', () => {
  const html = renderReport(example());
  assert.match(html, /\.trials ol:not\(:has\(span:not\(:empty\)\)\)/);
  assert.match(html, /class="scope"/);
});

test('empty phases and complete trial samples leave no trailing spaces in exported HTML', () => {
  const candidate = { status: 'NOT_REPRODUCED', trace: { sample: [{ run: 1, outcome: 'pass' }], omitted: 0 } };
  for (const lang of ['en', 'zh-CN']) assert.doesNotMatch(renderReport(example({ candidate }), lang), /[ \t]+$/m);
});

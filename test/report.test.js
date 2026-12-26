import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { verifiedPair, privateText, patch } from './fixtures/verification.js';
import { saveCasePair, saveRun } from '../src/core/evidence-store.js';
import { caseReport, reportText } from '../src/core/report.js';

async function fixture(t, { empty = false, edit = () => {} } = {}) {
  const repo = await mkdtemp(join(tmpdir(), 'buggps-report-'));
  t.after(() => rm(repo, { recursive: true, force: true }));
  const pair = verifiedPair(undefined, 'private-case-name');
  const { body, lock, record } = pair;
  record.runId = 'private-run-name';
  edit(pair);
  await saveCasePair(repo, body, lock);
  if (!empty) await saveRun(repo, record, patch);
  return { ...pair, repo, id: body.id, runs: join(repo, '.buggps', 'runs') };
}
const cli = fileURLToPath(new URL('../bin/buggps.js', import.meta.url));
test('historical report does not require git, browser, service or credentials and never claims freshness', async t => {
  const f = await fixture(t);
  const r = await caseReport(f.repo, f.id);
  assert.equal(r.historical, true);
  assert.equal(r.currentCodeChecked, false);
  assert.equal(r.runs[0].supported, true);
  assert.equal(r.runs[0].sameContract, true);
  assert.equal(r.runs[0].patch, 'matched');
  assert.equal(r.runs[0].candidate.minimumSamples, 10);
  assert.deepEqual(r.original.tally, { fail: 3 });
  assert.deepEqual(r.runs[0].candidate.tally, { pass: 3 });
  assert.deepEqual(r.runs[0].control.tally, { fail: 3 });
  assert.doesNotMatch(JSON.stringify(r) + reportText(r), /127\.0|password|private-|serve\.js/);
  assert.match(reportText(r), /current code not checked/);
});
test('a bounded report preserves counts, newest completion first, and reports unrelated corrupt files', async t => {
  const f = await fixture(t);
  for (let i = 2; i <= 5; i++) {
    await saveRun(f.repo, { ...f.record, runId: 'attempt-' + i, finishedAt: '2026-01-01T00:00:0' + i + '.000Z', verdict: 'FLAKY', patch: undefined });
  }
  await writeFile(join(f.runs, 'partial.json'), '{');
  const info = await caseReport(f.repo, f.id, { limit: 2 });
  assert.equal(info.runs.length, 2);
  assert.equal(info.total, 5);
  assert.equal(info.omitted, 3);
  assert.equal(info.skippedFiles, 1);
  assert.equal(info.runs[0].at, '2026-01-01T00:00:05.000Z');
  assert.equal(info.runs[0].supported, false);
});
test('a lock with no attempts can be reviewed without synthesizing a verdict', async t => {
  const f = await fixture(t, { empty: true });
  const r = await caseReport(f.repo, f.id);
  assert.deepEqual(r.runs, []);
  assert.equal(r.total, 0);
  assert.equal(r.original.status, 'REPRODUCED');
});
test('a changed case is visibly detached from previous success', async t => {
  const f = await fixture(t);
  await writeFile(join(f.repo, '.buggps', 'cases', f.id, 'case.json'), JSON.stringify({ ...f.body, observeMs: 0 }));
  const r = await caseReport(f.repo, f.id);
  assert.ok(r.contract.issues.includes('case-changed'));
  assert.equal(r.runs[0].supported, false);
  assert.equal(r.runs[0].sameContract, false);
});
test('a mismatched patch is visible in the report without disclosing its bytes', async t => {
  const f = await fixture(t);
  await writeFile(join(f.runs, f.record.runId + '.patch'), 'private-altered-diff');
  const result = await caseReport(f.repo, f.id);
  assert.equal(result.runs[0].patch, 'mismatch');
  assert.equal(result.runs[0].supported, false);
  assert.doesNotMatch(JSON.stringify(result), /private-/);
});
test('untrusted nested trace fields and unknown labels do not survive projection', async t => {
  const f = await fixture(t, { edit({ record }) {
    const text = '</style><script>' + privateText;
    record.evaluator = text;
    record.check.trace = { attempts: text, peakGapMs: text, sample: [{ run: text, outcome: text, step: text, ms: text }], slowest: [{ meanMs: text }] };
    record.check.tally[text] = 1;
    record.check.status = text;
    record.check.observation.runs[1].samples = text;
    record.patch.stat = text;
    record.reviewReasons = [text, 'locator-drift'];
    record.baselineControl.matchesLockedFailure = text;
    record.baselineControl.status = text;
    record.baselineControl.trialIssues = [{ reason: text }];
    record.minimizedCheck = { agreesWithRecording: text };
  } });
  const result = await caseReport(f.repo, f.id);
  const r = result.runs[0];
  assert.deepEqual(r.review, ['locator-drift']);
  assert.equal(r.candidate.trace.sample[0].outcome, 'unknown');
  assert.equal(r.matchesOriginal, null);
  assert.equal(r.shortAgrees, null);
  assert.doesNotMatch(JSON.stringify(result), /private-|script>|style>/);
});
test('CLI report is read-only, has no browser or git dependency, and enforces the requested window', async t => {
  const f = await fixture(t);
  const file = join(f.runs, f.record.runId + '.json');
  const before = await readFile(file);
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => k.toLowerCase() !== 'path'));
  env.PATH = f.repo;
  for (const [limit, code] of [['1', 0], ['101', 3], ['0', 3], ['1.2', 3]]) {
    const result = spawnSync(process.execPath, [cli, 'report', '--id', f.id, '--limit', limit, '--json', '--browser-path', 'missing'], { cwd: f.repo, encoding: 'utf8', windowsHide: true, timeout: 15000, env });
    assert.equal(result.status, code, result.stdout + result.stderr);
    assert.doesNotMatch(result.stdout, /private-|127\.0|missing-browser/);
    if (!code) assert.equal(JSON.parse(result.stdout).runs[0].verdict, 'VERIFIED');
  }
  assert.deepEqual(await readFile(file), before);
  assert.deepEqual(await readdir(f.repo), ['.buggps']);
});

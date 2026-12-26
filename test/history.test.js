import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, mkdir, rm, writeFile, symlink } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { scanHistory, completedRun, readRun } from '../src/core/history.js';

const base = { schema: 'buggps.run/v1', producer: 'dsh-bug-gps', caseId: 'checkout', runId: 'attempt-01', verdict: 'STILL_FAILING', finishedAt: '2026-01-01T00:00:01.000Z' };
async function fixture(t) {
  const repo = await mkdtemp(join(tmpdir(), 'buggps-index-'));
  t.after(() => rm(repo, { recursive: true, force: true }));
  const cases = join(repo, '.buggps', 'cases');
  const runs = join(repo, '.buggps', 'runs');
  await mkdir(join(cases, base.caseId), { recursive: true });
  await mkdir(runs);
  const save = async (patch, name) => {
    const run = { ...base, ...patch };
    await writeFile(join(runs, name ?? run.runId + '.json'), JSON.stringify(run));
  };
  return { repo, runs, cases, save };
}

test('a missing workspace returns empty history without creating it', async t => {
  const repo = await mkdtemp(join(tmpdir(), 'buggps-empty-'));
  t.after(() => rm(repo, { recursive: true, force: true }));
  assert.equal((await scanHistory(repo)).byCase.size, 0);
  assert.deepEqual(await readdir(repo), []);
});
for (const [name, patch] of [
  ['missing producer', { producer: undefined }],
  ['other product', { producer: 'imported' }],
  ['different schema', { schema: 'buggps.config/v1' }],
  ['unknown verdict', { verdict: 'PENDING' }],
  ['unsafe case name', { caseId: '../checkout' }],
  ['missing case id', { caseId: '' }],
  ['different run id', { runId: 'another' }],
  ['null run id', { runId: null }],
  ['unfinished run', { finishedAt: undefined }],
  ['non-numeric date', { finishedAt: 'invalid' }],
  ['impossible date', { finishedAt: '2026-02-30T00:00:01.000Z' }],
  ['ambiguous local time', { finishedAt: '2026-01-01 00:00:00' }],
]) test('history rejects ' + name, () => assert.equal(completedRun({ ...base, ...patch }, base.runId + '.json'), false));

test('top N by completion time retain deterministic ties and the real count', async t => {
  const f = await fixture(t);
  await f.save({ runId: 'a', finishedAt: '2026-01-01T00:00:05.000Z' });
  for (const runId of ['c', 'b', 'd']) await f.save({ runId });
  const { byCase } = await scanHistory(f.repo, { limit: 3 });
  const row = byCase.get(base.caseId);
  assert.equal(row.count, 4);
  assert.deepEqual(row.runs.map(r => r.runId), ['a', 'd', 'c']);
});
test('the index cannot retain long observations, selector names or uncontrolled payload fields', async t => {
  const f = await fixture(t);
  await f.save({ check: { observed: 'private-fixture-value'.repeat(6000) }, metadata: 'private' });
  const ref = (await scanHistory(f.repo)).byCase.get(base.caseId).runs[0];
  assert.ok(JSON.stringify(ref).length < 500);
  assert.doesNotMatch(JSON.stringify(ref), /private/);
  assert.equal((await readRun(f.repo, ref)).metadata, 'private');
});
test('run replacement between selection and display is detected', async t => {
  const f = await fixture(t);
  await f.save({});
  const ref = (await scanHistory(f.repo)).byCase.get(base.caseId).runs[0];
  await f.save({ verdict: 'VERIFIED' });
  await assert.rejects(readRun(f.repo, ref), /changed/);
});
test('unreadable and orphaned entries are counted separately without masking valid runs', async t => {
  const f = await fixture(t);
  await f.save({});
  await f.save({ runId: 'other', caseId: 'deleted' });
  await f.save({}, 'renamed.json');
  await writeFile(join(f.runs, 'corrupt.json'), '{');
  await writeFile(join(f.runs, 'not-a-run.patch'), 'unrelated');
  await mkdir(join(f.runs, 'folder.json'));
  const r = await scanHistory(f.repo);
  assert.equal(r.skippedRuns, 3);
  assert.equal(r.orphanRuns, 1);
  assert.equal(r.byCase.get(base.caseId).count, 1);
});
test('a link to another directory cannot be read as case history', async t => {
  const f = await fixture(t);
  await symlink(f.runs, join(f.cases, 'linked'), process.platform === 'win32' ? 'junction' : 'dir');
  const result = await scanHistory(f.repo);
  assert.equal(result.skippedCases, 1);
  assert.equal(result.byCase.size, 1);
});
test('case filtering preserves Unicode and property-like case names', async t => {
  const f = await fixture(t);
  for (const id of ['constructor', '筛选']) {
    await mkdir(join(f.cases, id));
    await f.save({ runId: id, caseId: id });
  }
  const { byCase } = await scanHistory(f.repo, { caseId: '筛选' });
  assert.equal(byCase.size, 1);
  assert.equal(byCase.get('筛选').count, 1);
});
test('unknown case filter and non-positive or excessive windows fail clearly', async t => {
  const f = await fixture(t);
  for (const limit of [0, 1.1, 101, Infinity]) await assert.rejects(scanHistory(f.repo, { limit }), /limit/);
  await assert.rejects(scanHistory(f.repo, { caseId: 'absent' }), /No readable case/);
});
test('cancellation is checked before scanning the filesystem', async () => {
  await assert.rejects(scanHistory('.', { signal: AbortSignal.abort() }), { name: 'AbortError' });
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, mkdir, symlink, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { commitLock } from '../src/core/caselock.js';
import { saveCasePair } from '../src/core/evidence-store.js';
import { TestDefinitionError } from '../src/core/errors.js';

async function init(t) {
  const repo = await mkdtemp(join(tmpdir(), 'buggps-commit-'));
  t.after(() => rm(repo, { recursive: true, force: true }));
  return { repo, root: join(repo, '.buggps'), cases: join(repo, '.buggps', 'cases') };
}

const body = { id: '支付表单' };
const lock = { caseId: body.id, binding: 'managed', baselineTree: 'a' };
const prepared = { body, lock };
test('only one complete pair can own a case id across concurrent writers', async (t) => {
  const { repo, root, cases } = await init(t);
  const pending = Array.from({ length: 8 }, (_, writer) => saveCasePair(repo, { ...body, writer }, { ...lock, writer }));
  const results = await Promise.allSettled(pending);
  const winner = results.findIndex(r => r.status === 'fulfilled');
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
  for (const result of results) if (result.status === 'rejected') assert.match(result.reason.message, /already exists/);
  assert.deepEqual(await readdir(root), ['cases']);
  for (const name of ['case.json', 'lock.json']) {
    const file = join(cases, body.id, name);
    assert.equal(JSON.parse(await readFile(file, 'utf8')).writer, winner);
    if (process.platform !== 'win32') assert.equal((await stat(file)).mode & 0o077, 0);
  }
});
test('a second-file encoding failure never exposes the first file and allows retry', async (t) => {
  const { repo, root, cases } = await init(t);
  await assert.rejects(saveCasePair(repo, body, { ...lock, invalid: 1n }), TypeError);
  assert.deepEqual(await readdir(cases), []);
  assert.deepEqual(await readdir(root), ['cases']);
  await saveCasePair(repo, body, lock);
  assert.deepEqual(await readdir(cases), [body.id]);
});
test('an existing empty case directory is preserved', async (t) => {
  const { repo, cases } = await init(t);
  await mkdir(join(cases, body.id), { recursive: true });
  await assert.rejects(saveCasePair(repo, body, lock), /already exists/);
  assert.deepEqual(await readdir(join(cases, body.id)), []);
});
test('a link at the evidence root cannot redirect the transaction', async (t) => {
  const { repo, root } = await init(t);
  const other = join(repo, 'other');
  await mkdir(other);
  await symlink(other, root, process.platform === 'win32' ? 'junction' : 'dir');
  await assert.rejects(saveCasePair(repo, body, lock), TestDefinitionError);
  assert.deepEqual(await readdir(other), []);
});
test('mismatched body and manifest identifiers cannot create a staging directory', async (t) => {
  const { repo } = await init(t);
  await assert.rejects(saveCasePair(repo, body, { ...lock, caseId: 'other' }), TestDefinitionError);
  assert.deepEqual(await readdir(repo), []);
});
for (const [name, bound] of [
  ['missing service snapshots', undefined],
  ['startup drift', { treeBefore: 'b', treeAfter: 'a' }],
  ['shutdown drift', { treeBefore: 'a', treeAfter: 'b' }],
  ['transient change during the service lifetime', { treeBefore: 'b', treeAfter: 'b' }],
]) test('commit refuses ' + name, async (t) => {
  const { repo } = await init(t);
  assert.equal((await commitLock(repo, prepared, { bound })).status, 'STALE');
  assert.deepEqual(await readdir(repo), []);
});
test('cancellation after RED replay cannot publish', async (t) => {
  const { repo } = await init(t);
  const result = await commitLock(repo, prepared, { bound: { treeBefore: 'a', treeAfter: 'a' }, signal: AbortSignal.abort() });
  assert.equal(result.status, 'ABORTED');
  assert.deepEqual(await readdir(repo), []);
});

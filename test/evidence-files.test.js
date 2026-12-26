import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, readdir, rm, mkdir, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { readEvidenceObject, readCasePair, saveRun, writeNewFile } from '../src/core/evidence-store.js';
import { TestDefinitionError } from '../src/core/errors.js';

async function fixture(t) {
  const repo = await mkdtemp(join(tmpdir(), 'buggps-run-files-'));
  t.after(() => rm(repo, { recursive: true, force: true }));
  const root = join(repo, '.buggps');
  return { repo, root, cases: join(root, 'cases'), runs: join(root, 'runs') };
}
test('concurrent outputs cannot overwrite each other or leak temporary files', async t => {
  const { repo } = await fixture(t);
  const file = join(repo, 'shared.json');
  const candidates = ['a', 'b', 'c', 'd'];
  const results = await Promise.allSettled(candidates.map(s => writeNewFile(file, s)));
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
  assert.equal(await readFile(file, 'utf8'), candidates[results.findIndex(r => r.status === 'fulfilled')]);
  assert.deepEqual(await readdir(repo), ['shared.json']);
});
test('failure to write data cleans up exclusively owned temporary files', async t => {
  const { repo } = await fixture(t);
  await assert.rejects(writeNewFile(join(repo, 'test'), {}), TypeError);
  assert.deepEqual(await readdir(repo), []);
});
test('empty patches and complete run documents remain distinguishable', async t => {
  const { repo, runs } = await fixture(t);
  await saveRun(repo, { runId: 'one' }, '');
  await saveRun(repo, { runId: 'two' });
  assert.deepEqual((await readdir(runs)).sort(), ['one.json', 'one.patch', 'two.json']);
  assert.deepEqual(await readEvidenceObject(join(runs, 'one.json')), { runId: 'one' });
});
test('an existing run without a patch also blocks creation of its patch', async t => {
  const { repo, runs } = await fixture(t);
  await saveRun(repo, { runId: 'old' });
  await assert.rejects(saveRun(repo, { runId: 'old' }, 'new'), /already exists/);
  assert.deepEqual(await readdir(runs), ['old.json']);
});
test('a patch conflict cannot publish new metadata or destroy the previous file', async t => {
  const { repo, runs } = await fixture(t);
  await mkdir(runs, { recursive: true });
  const file = join(runs, 'old.patch');
  await writeFile(file, 'previous');
  await assert.rejects(saveRun(repo, { runId: 'old' }, 'new'), /already exists/);
  assert.equal(await readFile(file, 'utf8'), 'previous');
  assert.deepEqual(await readdir(runs), ['old.patch']);
});
test('run identifiers have the same filename safeguards as cases', async t => {
  const { repo } = await fixture(t);
  await assert.rejects(saveRun(repo, { runId: '../escape' }), TestDefinitionError);
  assert.deepEqual(await readdir(repo), []);
});
test('malformed evidence cannot reflect stored contents', async t => {
  const { repo } = await fixture(t);
  const file = join(repo, 'saved.json');
  for (const text of ['private-fixture-value', 'true', '[]', 'null']) {
    await writeFile(file, text);
    await assert.rejects(readEvidenceObject(file), err => err instanceof TestDefinitionError && !err.message.includes('private'));
  }
  await writeFile(file, '{"step":1}');
  await assert.rejects(readEvidenceObject(file, { maxBytes: 3 }), /size limit/);
  await assert.rejects(readEvidenceObject(repo), /regular file/);
});
test('loading a case through a linked case directory is refused', async t => {
  const { repo, cases } = await fixture(t);
  const target = join(repo, 'other');
  await mkdir(target);
  for (const name of ['case.json', 'lock.json']) await writeFile(join(target, name), '{}');
  await mkdir(cases, { recursive: true });
  await symlink(target, join(cases, 'old'), process.platform === 'win32' ? 'junction' : 'dir');
  await assert.rejects(readCasePair(repo, 'old'), /without links/);
});
test('both recording and minimization preserve an existing output before launching a browser', async t => {
  const { repo } = await fixture(t);
  const cli = fileURLToPath(new URL('../bin/buggps.js', import.meta.url));
  const original = join(repo, 'draft.json');
  await writeFile(original, 'fixture');
  for (const cmd of ['record', 'minimize']) {
    const child = spawnSync(process.execPath, [cli, cmd, '--case', original, '--url', 'http://localhost:1/', '--out', original, '--json', '--browser-path', 'missing'], { cwd: repo, windowsHide: true, encoding: 'utf8', timeout: 15000 });
    assert.equal(child.status, 3, child.stdout + child.stderr);
    assert.match(JSON.parse(child.stdout).reason, /--out/);
    assert.equal(await readFile(original, 'utf8'), 'fixture');
  }
});

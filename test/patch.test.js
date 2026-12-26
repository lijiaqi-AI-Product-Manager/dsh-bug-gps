import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tempRepo } from './helpers.js';
import { git, snapshotTree, diffTrees, diffStat } from '../src/core/snapshot.js';

async function setup(t) {
  const repo = await tempRepo();
  t.after(repo.cleanup);
  await writeFile(join(repo.root, '.gitattributes'), '*.raw -text\n*.bin binary\n');
  return repo.root;
}

test('patches round-trip non-UTF8 text and binary files to the exact candidate tree', async t => {
  const root = await setup(t);
  const text = join(root, 'résumé.raw');
  await writeFile(text, Buffer.from([65, 0xe9, 10]));
  await writeFile(join(root, 'old.bin'), Buffer.from([0, 4, 5, 0xee, 0xff]));
  const before = await snapshotTree(root);
  await writeFile(text, Buffer.from([66, 0xf1, 10]));
  await rm(join(root, 'old.bin'));
  await writeFile(join(root, 'new asset.bin'), Buffer.from([8, 9, 0, 0xf3]));
  const after = await snapshotTree(root);
  const index = await readFile(join(root, '.git', 'index'));
  const patch = await diffTrees(root, before, after);
  assert.ok(Buffer.isBuffer(patch));
  assert.ok(patch.includes(Buffer.from([43, 66, 0xf1, 10])));
  assert.ok(patch.includes('GIT binary patch'));
  const env = { GIT_INDEX_FILE: join(root, '.git', 'patch-index') };
  await git(root, ['read-tree', before], { env });
  await git(root, ['apply', '--cached', '--binary', '--whitespace=nowarn', '-'], { env, input: patch });
  assert.equal((await git(root, ['write-tree'], { env })).trim(), after);
  assert.deepEqual(await readFile(join(root, '.git', 'index')), index);
});
test('repository display drivers and local diff prefixes cannot change a saved patch', async t => {
  const root = await setup(t);
  const before = await snapshotTree(root);
  await writeFile(join(root, 'added.txt'), 'new\n');
  const after = await snapshotTree(root);
  await git(root, ['config', '--local', 'diff.external', 'fixture-missing-driver']);
  await git(root, ['config', '--local', 'diff.noprefix', 'true']);
  const patch = await diffTrees(root, before, after);
  assert.ok(patch.includes('diff --git a/added.txt b/added.txt'));
  assert.match(await diffStat(root, before, after), /added\.txt/);
  assert.equal((await diffTrees(root, before, before)).length, 0);
});

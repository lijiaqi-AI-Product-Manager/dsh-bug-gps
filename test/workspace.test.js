import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, writeFile, readFile, realpath, readdir, symlink, unlink } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { git, snapshotTree } from '../src/core/snapshot.js';
import { withBaseline } from '../src/core/baseline.js';
import { tempRepo } from './helpers.js';

async function workspace(t) {
  const { root, cleanup } = await tempRepo();
  t.after(cleanup);
  const app = join(root, 'apps', 'Web 客户端');
  await mkdir(app, { recursive: true });
  await writeFile(join(app, 'app.js'), 'original');
  await writeFile(join(root, '.gitignore'), 'node_modules/\n.env*\n');
  return { root, app };
}

test('a workspace snapshot excludes evidence at any package depth even when explicitly tracked', async t => {
  const { root, app } = await workspace(t);
  await writeFile(join(app, '.buggps-notes'), 'normal source');
  const before = await snapshotTree(app);
  const run = join(app, '.buggps', 'runs');
  await mkdir(run, { recursive: true });
  await writeFile(join(run, 'a.json'), 'private-fixture');
  await mkdir(join(root, 'other', '.buggps'), { recursive: true });
  await writeFile(join(root, 'other', '.buggps', 'draft.json'), 'private-fixture');
  await git(app, ['add', '-f', '--', '.buggps/runs/a.json']);
  const staged = await readFile(join(root, '.git', 'index'));
  assert.equal(await snapshotTree(app), before);
  assert.equal(await snapshotTree(root), before);
  assert.deepEqual(await readFile(join(root, '.git', 'index')), staged);
  assert.equal(await git(root, ['show', before + ':apps/Web 客户端/.buggps-notes']), 'normal source');
});
test('baseline keeps the application cwd, hoisted dependencies and package-only environment', async t => {
  const { root, app } = await workspace(t);
  await writeFile(join(root, 'shared.js'), 'shared-original');
  await mkdir(join(app, 'node_modules'));
  await mkdir(join(root, 'node_modules'));
  await writeFile(join(root, 'node_modules', 'name'), 'root');
  await writeFile(join(app, 'node_modules', 'name'), 'leaf');
  await writeFile(join(root, '.env'), 'OTHER_PROJECT_ONLY=yes');
  await writeFile(join(app, '.env.local'), 'APP_TEST_ONLY=yes');
  const tree = await snapshotTree(app);
  await writeFile(join(app, 'app.js'), 'candidate');
  await writeFile(join(root, 'shared.js'), 'shared-candidate');
  const spec = { command: ['node', join(app, 'app.js'), join(root, 'shared.js'), '--dev'] };
  const { runtimeInputs } = await withBaseline(app, tree, spec, async (dir, serve) => {
    const baseline = resolve(dir, '..', '..');
    assert.equal(dir, join(baseline, 'apps', 'Web 客户端'));
    assert.deepEqual(serve.command, ['node', join(dir, 'app.js'), join(baseline, 'shared.js'), '--dev']);
    assert.equal(await readFile(serve.command[1], 'utf8'), 'original');
    assert.equal(await readFile(serve.command[2], 'utf8'), 'shared-original');
    assert.equal(await readFile(join(dir, '.env.local'), 'utf8'), 'APP_TEST_ONLY=yes');
    assert.ok(!(await readdir(baseline)).includes('.env'));
    for (const [from, to] of [[dir, app], [baseline, root]]) {
      assert.equal(await realpath(join(from, 'node_modules')), await realpath(join(to, 'node_modules')));
    }
  });
  assert.deepEqual(runtimeInputs.map(i => i.path).sort(), ['apps/Web 客户端/.env.local', 'apps/Web 客户端/node_modules', 'node_modules']);
  assert.equal(await readFile(join(app, 'app.js'), 'utf8'), 'candidate');
  assert.equal(await readFile(join(root, 'node_modules', 'name'), 'utf8'), 'root');
  assert.equal(await readFile(join(app, 'node_modules', 'name'), 'utf8'), 'leaf');
});
test('a missing baseline application folder fails closed without creating an empty app', async t => {
  const { root, cleanup } = await tempRepo();
  t.after(cleanup);
  const tree = await snapshotTree(root);
  const app = join(root, 'new-app');
  await mkdir(app);
  let called = false;
  await assert.rejects(withBaseline(app, tree, { command: ['node', 'serve.js'] }, async () => { called = true; }), /application directory/);
  assert.equal(called, false);
});

test('a repository alias relocates sibling scripts even when the candidate deleted them', async t => {
  const { root, app } = await workspace(t);
  const parent = await tempRepo();
  t.after(parent.cleanup);
  const alias = join(parent.root, 'Workspace Alias');
  const sibling = join(root, 'shared.js');
  await writeFile(sibling, 'baseline-only');
  const tree = await snapshotTree(app);
  await unlink(sibling);
  await symlink(await realpath(root), alias, process.platform === 'win32' ? 'junction' : 'dir');
  try {
    const aliasApp = join(alias, 'apps', 'Web 客户端');
    const outside = join(parent.root, 'outside.js');
    const args = ['node', join(alias, 'shared.js'), alias, join(aliasApp, 'app.js'),
      join(await realpath(root), 'shared.js'), outside, alias + '-other', '--dev'];
    const spec = { command: [...args] };
    await withBaseline(aliasApp, tree, spec, async (dir, serve) => {
      const baseline = resolve(dir, '..', '..');
      assert.deepEqual(serve.command, ['node', join(baseline, 'shared.js'), baseline, join(dir, 'app.js'),
        join(baseline, 'shared.js'), outside, alias + '-other', '--dev']);
      assert.equal(await readFile(serve.command[1], 'utf8'), 'baseline-only');
      assert.deepEqual(spec.command, args);
    });
  } finally {
    await unlink(alias);
  }
});

test('a link pointing only at the app must not capture files outside the repository', async t => {
  const { app } = await workspace(t);
  const parent = await tempRepo();
  t.after(parent.cleanup);
  const alias = join(parent.root, 'apps', 'Link');
  await mkdir(join(parent.root, 'apps'));
  const outside = join(parent.root, 'shared.js');
  const spec = { command: ['node', join(alias, 'app.js'), outside] };
  await symlink(await realpath(app), alias, process.platform === 'win32' ? 'junction' : 'dir');
  try {
    await withBaseline(alias, await snapshotTree(app), spec, async (dir, serve) => {
      assert.deepEqual(serve.command, ['node', join(dir, 'app.js'), outside]);
    });
  } finally {
    await unlink(alias);
  }
});

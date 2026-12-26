import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCommandLine } from '../src/cli/options.js';

const cli = fileURLToPath(new URL('../bin/buggps.js', import.meta.url));
async function setup(t) {
  const root = await mkdtemp(join(tmpdir(), 'buggps-demo-check-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const dir = join(root, 'demo project');
  const run = (args, overrides = {}) => {
    const r = spawnSync(process.execPath, [cli, 'demo', dir, '--json', ...args], {
      encoding: 'utf8', windowsHide: true, env: { ...process.env, ...overrides }, timeout: 105_000, cwd: root,
    });
    assert.ifError(r.error);
    assert.ok(r.stdout.trim(), r.stderr);
    return { code: r.status, value: JSON.parse(r.stdout) };
  };
  const git = (...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', windowsHide: true }).trim();
  return { root, dir, run, git };
}

test('guided demo flags do not change the meaning of other commands', () => {
  assert.throws(() => parseCommandLine(['status', '--run']), /demo/);
  assert.throws(() => parseCommandLine(['demo', '--lang', 'en']), /--run/);
  assert.throws(() => parseCommandLine(['demo', '--run', '--lang', 'es']), /zh-CN/);
  assert.equal(parseCommandLine(['demo', '--run', '--lang', 'en']).values.run, true);
});

test('manual demo remains a fresh editable Git project, refusing existing targets even with --run', async t => {
  const { dir, run, git } = await setup(t);
  assert.deepEqual(run([]), { code: 0, value: { status: 'OK', dir } });
  assert.equal(git('status', '--porcelain'), '');
  assert.equal(git('log', '-1', '--format=%ae'), 'demo@buggps.invalid');
  assert.match(await readFile(join(dir, 'app.js'), 'utf8'), /SEEDED BUG 1/);
  const file = join(dir, 'app.js');
  await writeFile(file, 'mine');
  const refused = run(['--run']);
  assert.equal(refused.code, 64);
  assert.match(refused.value.reason, /exists/);
  assert.equal(await readFile(file, 'utf8'), 'mine');
});

test('demo refuses a redirected git work tree before creating any files', async t => {
  const { root, run } = await setup(t);
  const result = run([], { GIT_WORK_TREE: root });
  assert.equal(result.code, 4);
  assert.equal(result.value.status, 'ENV_BLOCKED');
  assert.deepEqual(await readdir(root), []);
});

test('one command records a real failure, applies one seeded correction and verifies it independently', async t => {
  const { dir, run, git } = await setup(t);
  const { code, value } = run(['--run', '--lang', 'zh-CN', '--runs', '2']);
  assert.equal(code, 0, JSON.stringify(value));
  assert.equal(value.status, 'VERIFIED');
  assert.equal(value.caseId, 'coupon');
  assert.equal(value.currentVerified, true);
  assert.deepEqual(value.before, { fail: 2 });
  assert.deepEqual(value.after, { pass: 2 });
  assert.equal(value.controlMatches, true);
  assert.equal(value.expected, '$18.00');
  assert.equal(value.observed, '$17.00');
  assert.equal(git('diff', '--name-only'), 'app.js');
  assert.match(git('diff', '--', 'app.js'), /^\+\s+recompute\(\);/m);
  assert.match(await readFile(join(dir, 'app.js'), 'utf8'), /SEEDED BUG 2/);
  assert.equal(value.report, join(dir, '.buggps', 'reports', 'coupon.html'));
  const html = await readFile(value.report, 'utf8');
  assert.match(html, /lang="zh-CN"/);
  assert.doesNotMatch(html, /SAVE10|127\.0\.0\.1/);
});

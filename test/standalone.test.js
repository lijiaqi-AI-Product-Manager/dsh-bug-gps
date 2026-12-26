import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { writeFile } from 'node:fs/promises';
import { tempRepo } from './helpers.js';
import { parseCommandLine } from '../src/cli/options.js';

const cli = fileURLToPath(new URL('../bin/buggps.js', import.meta.url));
async function setup(t) {
  const { root, cleanup } = await tempRepo();
  t.after(cleanup);
  return { root, doctor: (...flags) => {
    const r = spawnSync(process.execPath, [cli, 'doctor', '--standalone', '--repo', root, '--json', ...flags],
      { cwd: root, encoding: 'utf8', timeout: 25_000, windowsHide: true });
    assert.ifError(r.error);
    return { code: r.status, ...JSON.parse(r.stdout) };
  } };
}

test('a local replay can be ready without DSH, pnpm or a managed server', async t => {
  const { doctor } = await setup(t);
  const result = doctor();
  assert.equal(result.status, 'OK', JSON.stringify(result));
  assert.equal(result.code, 0);
  assert.equal(result.mode, 'standalone');
  assert.equal(result.capabilities.externalReplay, true);
  assert.equal(result.capabilities.managedVerify, false);
  assert.ok(result.checks.every(check => !/^(?:dsh|pnpm)/.test(check.name)));
});

test('standalone diagnostic catches missing browser and never upgrades a broken server config', async t => {
  const { root, doctor } = await setup(t);
  await writeFile(join(root, 'buggps.config.json'), '{"serve":false}');
  const result = doctor('--browser-path', join(root, 'missing-browser'));
  assert.equal(result.code, 1);
  assert.equal(result.status, 'PROBLEMS');
  assert.equal(result.capabilities.externalReplay, false);
  assert.equal(result.capabilities.managedVerify, false);
  assert.ok(result.checks.some(c => c.name.startsWith('serve command') && c.ok === false));
});

test('standalone mode is not silently accepted by non-diagnostic commands', () => {
  assert.throws(() => parseCommandLine(['status', '--standalone']), /doctor/);
});

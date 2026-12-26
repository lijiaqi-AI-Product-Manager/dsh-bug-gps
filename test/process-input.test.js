import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mkdtemp, rm, writeFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { freePort } from './helpers.js';
import { startDevServer } from '../src/core/devserver.js';
import { createToolSpecs } from '../src/dsh/tools.js';

async function endpoint(t, handler) {
  const server = createServer(handler);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }));
  return 'http://127.0.0.1:' + server.address().port;
}

test('the local dev server inherits project configuration without replay-only inputs', async t => {
  const port = await freePort();
  const url = 'http://127.0.0.1:' + port + '/';
  const key = 'BUGGPS_SECRET_TEST_PROCESS_FIXTURE';
  const previous = process.env[key];
  t.after(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous; });
  process.env[key] = 'synthetic-placeholder';
  const script = 'require("node:http").createServer((req,res)=>res.end(JSON.stringify({project: process.env.PROJECT_FIXTURE, inherited: Object.hasOwn(process.env, ' +
    JSON.stringify(key) + '), explicit: Object.hasOwn(process.env, "BUGGPS_SECRET_EXPLICIT")}))).listen(' + port + ',"127.0.0.1")';
  const service = await startDevServer({ cwd: tmpdir(), argv: ['node', '-e', script], url, env: { PROJECT_FIXTURE: 'yes', BUGGPS_SECRET_EXPLICIT: 'synthetic-placeholder' } });
  try {
    assert.deepEqual(await (await fetch(url)).json(), { project: 'yes', inherited: false, explicit: false });
    assert.equal(process.env[key], 'synthetic-placeholder');
  } finally { await service.stop(); }
});
test('the port occupancy check does not follow redirects or echo query values', async t => {
  let requests = 0;
  const target = await endpoint(t, (_, res) => { requests++; res.end('other service'); });
  const url = await endpoint(t, (_, res) => res.writeHead(302, { location: target }).end());
  await assert.rejects(startDevServer({ cwd: tmpdir(), argv: ['node', '--version'], url: url + '/private-fixture-value?token=fixture' }), e => {
    assert.match(e.message, /already serving/);
    assert.doesNotMatch(e.message, /fixture/);
    return true;
  });
  assert.equal(requests, 0);
});
test('missing referenced inputs are reported before DSH or CLI reaches a server or browser', async t => {
  const repo = await mkdtemp(join(tmpdir(), 'buggps-inputs-'));
  t.after(() => rm(repo, { recursive: true, force: true }));
  const draft = { steps: [{ action: 'goto', url: '/' }, { action: 'fill', target: { by: 'testId', value: 'password' }, value: { secret: 'TEST_NONEXISTENT_LOCAL_3B2AC' } }], expectation: { kind: 'no-page-error' } };
  await writeFile(join(repo, 'draft.json'), JSON.stringify(draft));
  const url = 'http://127.0.0.1:9/?private-fixture-value';
  const lock = createToolSpecs({ resolveCwd: async () => repo, guardActive: () => true }).find(v => v.name === 'buggps_lock');
  const result = await lock.execute({ draft: 'draft.json', url }, { signal: new AbortController().signal });
  assert.equal(result.status, 'ENV_BLOCKED');
  assert.match(JSON.stringify(result), /BUGGPS_SECRET_TEST_NONEXISTENT_LOCAL_3B2AC/);
  assert.doesNotMatch(JSON.stringify(result), /private-fixture-value/);
  const cli = fileURLToPath(new URL('../bin/buggps.js', import.meta.url));
  const child = spawnSync(process.execPath, [cli, 'reproduce', '--case', 'draft.json', '--url', url, '--browser-path', 'missing-browser', '--json'], { cwd: repo, windowsHide: true, encoding: 'utf8', timeout: 15000 });
  assert.equal(child.status, 4);
  assert.match(JSON.parse(child.stdout).reason, /BUGGPS_SECRET_TEST_NONEXISTENT_LOCAL_3B2AC/);
  assert.doesNotMatch(child.stdout, /private-fixture-value|missing-browser/);
  assert.deepEqual(await readdir(repo), ['draft.json']);
});

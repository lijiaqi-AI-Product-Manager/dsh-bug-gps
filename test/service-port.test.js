import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer as tcp } from 'node:net';
import { createServer as http } from 'node:http';
import { startDevServer } from '../src/core/devserver.js';
import { EnvBlockedError } from '../src/core/errors.js';
import { EXAMPLE_DIR } from './helpers.js';

async function occupied(t, server) {
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections?.(); }));
  return server.address().port;
}
async function expectOccupied(url) {
  await assert.rejects(
    startDevServer({ cwd: EXAMPLE_DIR, argv: ['node', '--version'], url, readyTimeoutMs: 1200 }),
    error => error instanceof EnvBlockedError && /already serving/.test(error.message),
  );
}

test('a non-HTTP listener is busy and the preflight sends it no requests', async t => {
  let connections = 0;
  const port = await occupied(t, tcp(socket => { connections++; socket.destroy(); }));
  await expectOccupied('http://127.0.0.1:' + port + '/');
  assert.equal(connections, 0);
});

test('an existing service never receives private readiness paths or query parameters', async t => {
  const calls = [];
  const port = await occupied(t, http((req, res) => { calls.push(req.url); res.end('unrelated service'); }));
  await expectOccupied('http://127.0.0.1:' + port + '/internal?marker=synthetic');
  assert.deepEqual(calls, []);
});

test('a loopback service cannot be missed through a localhost alias or HTTPS setting', async t => {
  const port = await occupied(t, tcp(socket => socket.destroy()));
  await expectOccupied('https://localhost:' + port + '/');
});

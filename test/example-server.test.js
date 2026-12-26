import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { request } from 'node:http';
import { startStaticServer } from '../examples/serve.js';
import { tempRepo } from './helpers.js';

async function fixture(t) {
  const { root, cleanup } = await tempRepo();
  const dir = join(root, 'site');
  await mkdir(dir);
  await writeFile(join(dir, 'index.html'), 'Shop');
  const server = await startStaticServer(dir);
  t.after(async () => { await server.close(); await cleanup(); });
  return { dir, root, get: (path, init) => fetch(server.url + path, init), url: server.url };
}

test('example server reads fresh files, accepts queries and sends correct headers on HEAD', async (t) => {
  const { dir, get } = await fixture(t);
  assert.equal(await (await get('?flaky=1')).text(), 'Shop');
  await writeFile(join(dir, 'my cart.css'), 'body {}');
  const head = await get('my%20cart.css', { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(head.headers.get('content-length'), '7');
  assert.match(head.headers.get('content-type'), /^text\/css/);
  assert.equal(head.headers.get('cache-control'), 'no-store');
  assert.equal(await head.text(), '');
  await writeFile(join(dir, 'index.html'), 'new');
  assert.equal(await (await get('index.html')).text(), 'new');
});

test('demo server rejects write methods', async (t) => {
  const { get } = await fixture(t);
  const res = await get('', { method: 'POST', body: 'ignored' });
  assert.equal(res.status, 405);
  assert.equal(res.headers.get('allow'), 'GET, HEAD');
});

test('configuration, dotfiles and case evidence stay off the example server', async (t) => {
  const { dir, get } = await fixture(t);
  for (const name of ['.git', '.buggps', 'nested']) await mkdir(join(dir, name));
  for (const name of ['.git/config', '.buggps/demo.json', '.env.local', 'nested/.env', 'buggps.config.json']) {
    await writeFile(join(dir, name), 'private');
    const response = await get(name.replace('.', '%2e'));
    assert.equal(response.status, 404, name);
    assert.doesNotMatch(await response.text(), /private/);
  }
});

test('a junction cannot expose a file outside the served directory', async (t) => {
  const { root, dir, get } = await fixture(t);
  await symlink(root, join(dir, 'outside'), 'junction');
  assert.equal((await get('outside/app.js')).status, 404);
  assert.equal((await get('outside')).status, 404);
});

test('example server accepts only local host names', async (t) => {
  const { url } = await fixture(t);
  const status = await new Promise((resolve, reject) => {
    request(url, { headers: { host: 'unrelated.invalid' } }, res => { res.resume(); resolve(res.statusCode); }).on('error', reject).end();
  });
  assert.equal(status, 403);
});

test('bad request paths yield a response and the next load still works', async (t) => {
  const { get } = await fixture(t);
  for (const bad of ['%E0%ZZ', 'bad%00name', '%2E%2E%5Capp.js', 'foo%3Abar']) {
    assert.equal((await get(bad)).status, 400, bad);
  }
  assert.equal(await (await get('')).text(), 'Shop');
});

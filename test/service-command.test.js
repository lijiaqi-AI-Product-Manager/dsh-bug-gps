import test from 'node:test';
import assert from 'node:assert/strict';
import { join, basename } from 'node:path';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { normalizeServe } from '../src/core/contract.js';
import { EnvBlockedError, TestDefinitionError } from '../src/core/errors.js';
import * as command from '../src/core/host-command.js';
import { startDevServer } from '../src/core/devserver.js';
import { freePort } from './helpers.js';

const parse = raw => normalizeServe({ command: raw, url: 'http://localhost:5199/' }).command;
test('quoted options retain the name, value, empty strings and Windows path delimiters', () => {
  assert.deepEqual(parse('node "A B\\app.js" --config="cart shop.json" \'\' --tag=one" two"'), ['node', 'A B\\app.js', '--config=cart shop.json', '', '--tag=one two']);
});
test('unfinished quotes stop before launch without echoing private arguments', () => {
  for (const quote of ["'", '"']) assert.throws(() => parse('node ' + quote + 'private-fixture'), error =>
    error instanceof TestDefinitionError && !error.message.includes('private-fixture'));
});
test('literal argv needs no quote parsing', () => {
  const raw = ['node', "O'Brien/test.js", '--title=art "show"'];
  assert.deepEqual(parse(raw), raw);
});
test('the local runner uses the current node for an explicit node service', async () => {
  assert.deepEqual(await command.localCommand(['node', 'server.js', 'two words'], process.cwd(), process.env),
    [process.execPath, 'server.js', 'two words']);
});
test('npm in a project containing Unicode and spaces starts with a separate argument list', async t => {
  const root = await mkdtemp(join(tmpdir(), 'buggps 试用 '));
  t.after(() => rm(root, { recursive: true, force: true }));
  const port = await freePort();
  const url = 'http://127.0.0.1:' + port + '/';
  await writeFile(join(root, 'package.json'), JSON.stringify({ private: true, scripts: { dev: 'node server.cjs' } }));
  await writeFile(join(root, 'server.cjs'), 'require("node:http").createServer((q,r)=>r.end(process.argv[2])).listen(' + port + ',"127.0.0.1");');
  const server = await startDevServer({ cwd: root, argv: ['npm', 'run', 'dev', '--', 'hello world'], url, readyTimeoutMs: 12000 });
  try { assert.equal(await (await fetch(url)).text(), 'hello world'); }
  finally { await server.stop(); }
});
test('package managers resolve known Windows shims to the JS entrypoint', { skip: process.platform !== 'win32' }, async t => {
  const root = await mkdtemp(join(tmpdir(), 'buggps command '));
  t.after(() => rm(root, { recursive: true, force: true }));
  const dir = join(root, 'node_modules', 'pnpm', 'bin');
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'pnpm.mjs'), '// fixture');
  await writeFile(join(root, 'pnpm.cmd'), '@echo off');
  const args = await command.localCommand(['pnpm', 'run', 'start', 'two words'], root, { PATH: root });
  assert.equal(args[0], process.execPath);
  assert.equal(basename(args[1]), 'pnpm.mjs');
  assert.deepEqual(args.slice(2), ['run', 'start', 'two words']);
  await writeFile(join(root, 'unknown.cmd'), '@echo off');
  await assert.rejects(command.localCommand(['unknown'], root, { PATH: root }), EnvBlockedError);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { applyProjectConfig, CONFIG_FILE, readProjectConfig } from '../src/core/config.js';
import { normalizeServe } from '../src/core/caselock.js';
import { parseCaseText } from '../src/core/case-input.js';
import { TestDefinitionError } from '../src/core/errors.js';

const command = ['node', 'server.js'];
const url = 'http://localhost:5180/';
const fixture = { command, url };
test('a draft is data, even when it came from another project with its own serve command', () => {
  const draft = { steps: [], serve: fixture, observeMs: 150 };
  const applied = applyProjectConfig(draft, {});
  assert.deepEqual(applied, { steps: [], observeMs: 150 });
  assert.deepEqual(draft.serve, fixture);
  assert.equal(applyProjectConfig(draft, { serve: fixture }, { observeMs: 0 }).observeMs, 0);
  assert.equal(applyProjectConfig(draft, { observeMs: 42 }).observeMs, 42);
});
for (const [name, patch] of [
  ['missing executable', { command: undefined }],
  ['null command', { command: null }],
  ['blank string', { command: ' ' }],
  ['empty array', { command: [] }],
  ['empty executable', { command: ['', 'server.js'] }],
  ['blank executable', { command: ['   ', 'server.js'] }],
  ['multiline command', { command: 'node\nserver.js' }],
  ['null byte', { command: ['node', 'foo\0bar'] }],
  ['nested arguments', { command: ['node', ['script']] }],
  ['object arguments', { command: ['node', { file: 'script' }] }],
  ['missing URL', { url: undefined }],
  ['invalid URL', { url: 'private-fixture-value' }],
  ['inline password', { url: 'http://user:private-fixture-value@localhost/' }],
  ['non-local server', { url: 'https://example.invalid/' }],
  ['socket path', { url: 'file:///tmp/sock' }],
  ['non-web loopback', { url: 'ftp://localhost/' }],
  ['zero port', { url: 'http://localhost:0/' }],
  ['string timeout', { readyTimeoutMs: '1' }],
  ['null timeout', { readyTimeoutMs: null }],
  ['fractional deadline', { readyTimeoutMs: 0.25 }],
  ['zero timeout', { readyTimeoutMs: 0 }],
  ['negative timeout', { readyTimeoutMs: -1 }],
  ['non-finite timeout', { readyTimeoutMs: Infinity }],
  ['unsafe timeout', { readyTimeoutMs: 2 ** 53 }],
]) {
  test('managed service validation rejects ' + name, () => {
    assert.throws(() => normalizeServe({ ...fixture, ...patch }), (err) => {
      assert.ok(err instanceof TestDefinitionError);
      assert.doesNotMatch(err.message, /private-fixture-value/);
      return true;
    });
  });
}
test('only an absent serve setting selects external replay', () => {
  assert.equal(normalizeServe(undefined), undefined);
  for (const bad of [null, false, 0, '', [], 'npm']) assert.throws(() => normalizeServe(bad), TestDefinitionError);
});
test('explicit argv preserves argument boundaries and intentionally empty values', () => {
  const argv = ['node', 'with spaces.js', '--filter', ''];
  assert.deepEqual(normalizeServe({ command: argv, url }).command, argv);
});
test('a quoted project path survives command normalization', () => {
  assert.deepEqual(normalizeServe({ command: 'node "with spaces.js"', url }).command, ['node', 'with spaces.js']);
});
test('the IPv6 loopback, a startup deadline and a readiness path can be combined', () => {
  const config = { command, url: 'https://[::1]:8443/ready', readyTimeoutMs: 240000 };
  assert.deepEqual(normalizeServe(config), config);
});
test('a UTF-8 byte-order mark is accepted in a case', () => {
  assert.deepEqual(parseCaseText('\ufeff{"steps":[]}'), { steps: [] });
});
test('a UTF-8 byte-order mark is accepted in a project configuration', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'buggps-bom-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(join(root, CONFIG_FILE), '\ufeff' + JSON.stringify({ serve: fixture }));
  assert.deepEqual(await readProjectConfig(root), { serve: fixture });
});
test('configuration syntax errors never copy fragments of commands or values to output', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'buggps-config-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(join(root, CONFIG_FILE), 'private-fixture-value');
  await assert.rejects(readProjectConfig(root), (err) => {
    assert.ok(err instanceof TestDefinitionError);
    assert.match(err.message, /buggps.config.json/);
    assert.doesNotMatch(err.message, /private/);
    return true;
  });
});

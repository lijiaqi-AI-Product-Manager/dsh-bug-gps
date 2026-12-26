import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const cli = fileURLToPath(new URL('../bin/buggps.js', import.meta.url));
const valid = 'http://127.0.0.1:9/';
const credentials = 'http://user:private-fixture-value@localhost/';
const fixture = { steps: [{ action: 'goto', url: '/' }], expectation: { kind: 'no-page-error' } };

test('CLI input errors are machine-readable before browser launch', { timeout: 90000 }, async (t) => {
  const cwd = await mkdtemp(join(tmpdir(), 'buggps-arguments-'));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  await writeFile(join(cwd, 'case.json'), JSON.stringify(fixture));
  const lock = ['lock', '--case', 'case.json'];
  const reproduce = ['reproduce', '--case', 'case.json', '--url', valid];
  const minimize = ['minimize', '--case', 'case.json', '--url', valid];
  for (const [name, args, code] of [
    ['missing command', [], 64],
    ['unknown command', ['bogus'], 64],
    ['unknown option', ['record', '--private-fixture-value'], 64],
    ['option missing value', ['record', '--url'], 64],
    ['extra positional', ['record', valid], 64],
    ['missing verify id', ['verify'], 64],
    ['bad verify id', ['verify', '--id', '..'], 3],
    ['missing file flag', ['reproduce', '--url', valid], 64],
    ['missing recording server', ['record'], 64],
    ['missing reproduction server', ['reproduce', '--case', 'case.json'], 64],
    ['missing minimize server', ['minimize', '--case', 'case.json'], 64],
    ['unbound lock without a server', lock, 64],
    ['unpaired service URL', [...lock, '--serve-url', valid], 64],
    ['unpaired service command', [...lock, '--serve', 'node app.js'], 64],
    ['private URL', ['record', '--url', credentials], 3],
    ['non-web route', ['record', '--url', valid, '--start', 'file:///tmp/fixture'], 3],
    ['invalid runs', [...reproduce, '--runs', 'NaN'], 3],
    ['zero runs', [...reproduce, '--runs', '0'], 3],
    ['empty runs', [...reproduce, '--runs='], 3],
    ['hexadecimal runs', [...reproduce, '--runs', '0x10'], 3],
    ['unsafe runs', [...reproduce, '--runs', '9007199254740992'], 3],
    ['fractional trials', [...minimize, '--max-trials', '1.1'], 3],
    ['negative trials', [...minimize, '--max-trials=-1'], 3],
    ['unsupported strategy', [...minimize, '--strategy', 'unknown'], 3],
    ['invalid lock id', [...lock, '--url', valid, '--id', 'NUL'], 3],
    ['invalid managed server', [...lock, '--serve', 'node app.js', '--serve-url', 'https://example.invalid/'], 3],
    ['missing saved case', ['verify', '--id', 'absent'], 3],
    ['valid input reaches the environment', reproduce, 4],
  ]) {
    await t.test(name, () => {
      const result = spawnSync(process.execPath, [cli, '--json', '--browser-path', 'missing-browser', ...args], { cwd, encoding: 'utf8', windowsHide: true, timeout: 10000 });
      assert.equal(result.status, code, result.stdout + result.stderr);
      const out = JSON.parse(result.stdout);
      assert.equal(out.status, ({ 64: 'USAGE_ERROR', 3: 'TEST_INVALID', 4: 'ENV_BLOCKED' })[code]);
      assert.ok(out.reason);
      assert.equal(result.stderr, '');
      assert.doesNotMatch(result.stdout, /private-fixture-value|SyntaxError|TypeError/);
    });
  }
});

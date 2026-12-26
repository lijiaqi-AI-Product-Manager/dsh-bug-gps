import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lstat } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { launchBrowser } from '../src/core/browser.js';
import { lockCase } from '../src/core/caselock.js';
import { freePort, SERVE_JS, tempRepo } from './helpers.js';

test('managed startup changing tracked inputs returns STALE without consuming the case id', async (t) => {
  const repo = await tempRepo();
  t.after(() => repo.cleanup());
  const env = await launchBrowser();
  t.after(() => env.browser.close());
  const port = await freePort();
  const init = 'require("node:fs").writeFileSync("generated.txt", "startup"); import(' +
    JSON.stringify(pathToFileURL(SERVE_JS).href) + ').then(m => m.startStaticServer(".", ' + port + '))';
  const serve = { command: ['node', '-e', init], url: 'http://127.0.0.1:' + port + '/' };
  const testCase = { steps: [{ action: 'goto', url: '/' }], expectation: { kind: 'text', target: [{ by: 'testId', value: 'total' }], equals: 'not the seeded total' }, observeMs: 0, serve };
  const options = { id: 'unchanged', runs: 1 };
  const result = await lockCase(env.browser, env, repo.root, testCase, options);
  assert.equal(result.status, 'STALE');
  await assert.rejects(lstat(join(repo.root, '.buggps', 'cases', options.id)), { code: 'ENOENT' });
  const retry = await lockCase(env.browser, env, repo.root, testCase, options);
  assert.equal(retry.caseId, options.id);
});

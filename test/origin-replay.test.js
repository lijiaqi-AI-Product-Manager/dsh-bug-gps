import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { writeFile } from 'node:fs/promises';
import { launchBrowser } from '../src/core/browser.js';
import { reproduce } from '../src/core/reproduce.js';
import { lockCase, verifyCase } from '../src/core/caselock.js';
import { serveSpec, tempRepo } from './helpers.js';

async function listen(t, handler) {
  const server = createServer(handler);
  await new Promise((ok, fail) => {
    server.once('error', fail);
    server.listen(0, '127.0.0.1', ok);
  });
  t.after(() => new Promise(resolve => {
    server.close(resolve);
    server.closeAllConnections();
  }));
  return 'http://127.0.0.1:' + server.address().port;
}
const target = [{ by: 'testId', value: 'result' }];
const expectation = { kind: 'text', target, equals: 'correct' };
const first = { action: 'goto', url: '/' };
const output = value => '<!doctype html><output data-testid="result">' + value + '</output>';
test('redirecting the candidate to another local app cannot verify a fix even if both apps contain an identical target', async t => {
  const other = await listen(t, (_, res) => res.end(output('correct')));
  const repo = await tempRepo();
  t.after(() => repo.cleanup());
  const file = join(repo.root, 'index.html');
  await writeFile(file, output('wrong'));
  const env = await launchBrowser();
  t.after(() => env.browser.close());
  const id = 'redirect';
  const spec = { steps: [first], expectation, observeMs: 50, serve: await serveSpec(repo.root) };
  const locked = await lockCase(env.browser, env, repo.root, spec, { id, runs: 1 });
  assert.equal(locked.caseId, id);
  await writeFile(file, '<!doctype html><script>location.replace(' + JSON.stringify(other + '/?q=private-fixture-value') + ')</script>');
  const result = await verifyCase(env.browser, env, repo.root, id, { runs: 1 });
  assert.equal(result.check.status, 'NOT_REPRODUCED', JSON.stringify(result.check));
  assert.equal(result.verdict, 'NEEDS_REVIEW');
  assert.ok(result.reviewReasons.includes('outside-service-origin'));
  assert.equal(result.check.navigation.sameOrigin, false);
  assert.doesNotMatch(JSON.stringify(result.check.navigation), /private-fixture-value|127\.0\.0\.1/);
});

test('a cross-origin redirect chain stays visible after returning to a same-origin document', async t => {
  let home;
  const other = await listen(t, (_, res) => res.writeHead(302, { location: home + '/end' }).end());
  home = await listen(t, (req, res) => {
    if (req.url === '/') return res.writeHead(302, { location: other + '/forward' }).end();
    res.end(output('correct'));
  });
  const env = await launchBrowser();
  t.after(() => env.browser.close());
  const result = await reproduce(env.browser, { steps: [first], expectation, observeMs: 0 }, { baseUrl: home, runs: 1 });
  assert.equal(result.status, 'NOT_REPRODUCED');
  assert.equal(result.navigation.sameOrigin, false);
});

test('a redirected form does not receive a referenced input from another origin', async t => {
  let writes = 0;
  const other = await listen(t, (req, res) => {
    if (req.url === '/event') writes++;
    res.end('<input data-testid="result" oninput="fetch(\'/event\')">');
  });
  const home = await listen(t, (_, res) => res.writeHead(302, { location: other }).end());
  const env = await launchBrowser();
  t.after(() => env.browser.close());
  const key = 'BUGGPS_SECRET_ORIGIN_FIXTURE';
  const before = process.env[key];
  t.after(() => { if (before === undefined) delete process.env[key]; else process.env[key] = before; });
  process.env[key] = 'synthetic-placeholder';
  const steps = [first, { action: 'fill', target, value: { secret: 'ORIGIN_FIXTURE' } }];
  const result = await reproduce(env.browser, { steps, expectation: { kind: 'visible', target }, observeMs: 50 }, { baseUrl: home, runs: 1 });
  assert.equal(writes, 0);
  assert.equal(result.status, 'ENV_BLOCKED');
  assert.doesNotMatch(JSON.stringify(result), /synthetic-placeholder/);
});

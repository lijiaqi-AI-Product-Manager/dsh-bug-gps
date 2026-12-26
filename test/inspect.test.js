import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { mkdtemp, writeFile, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { inspectCase, inspectionText } from '../src/core/inspect.js';

const secret = 'private-fixture-value';
const target = [{ by: 'role', role: 'textbox', name: secret, within: { role: 'dialog', name: secret } }, { by: 'testId', value: secret }];
const expectation = { kind: 'text', target, equals: secret };
const fill = { action: 'fill', target, value: { secret: 'LOGIN' } };
const steps = [{ action: 'goto', url: '/?q=' + secret }, { ...fill, pinned: true, check: { kind: 'visible', target } }, fill];
const draft = { steps, expectation, also: [{ kind: 'no-page-error' }], serve: { command: [secret], url: 'http://localhost:5180/' } };
const supplied = { BUGGPS_SECRET_LOGIN: secret };
const result = inspectCase(draft, {}, { env: supplied });
for (const [name, actual, expected] of [
  ['stable schema', result.schema, 'buggps.inspection/v1'],
  ['does not execute', result.executed, false],
  ['valid draft', result.status, 'VALID'],
  ['counts full steps', result.steps, 3],
  ['counts action frequencies', result.actions, { goto: 1, fill: 2 }],
  ['counts checkpoints', result.checkpoints, 1],
  ['counts pins', result.pinned, 1],
  ['preserves check order', result.checks, ['text', 'no-page-error']],
  ['deduplicates references', result.secrets.required, ['BUGGPS_SECRET_LOGIN']],
  ['recognizes set variables', result.secrets.missing, []],
  ['uses external binding without config', result.binding, 'external'],
  ['ignores an embedded service', result.warnings.includes('draft-service-ignored'), true],
  ['counts assertion targets once', result.locators.targets, 4],
  ['counts fallback chains', result.locators.fallbackChains, 4],
  ['counts scope usage', result.locators.scoped, 4],
  ['retains strict matching', result.match, 'strict'],
  ['positive result required', result.positive, true],
  ['distinguishes absent minimized path', result.minimizedSteps, null],
]) test('inspection ' + name, () => assert.deepEqual(actual, expected));

test('JSON and text omit locator names, command arguments, routes, expected text, literal fills and credential values', () => {
  const info = inspectCase({ ...draft, steps: [...steps, { ...fill, value: secret }] }, { serve: draft.serve }, { env: supplied });
  assert.ok(!JSON.stringify(info).includes(secret));
  assert.ok(!inspectionText(info).includes(secret));
  assert.equal(info.binding, 'managed');
  assert.ok(!info.warnings.includes('no-managed-service'));
});
test('the preflight does not issue a verdict', () => {
  assert.equal('verdict' in result, false);
  assert.notEqual(result.status, 'VERIFIED');
});
test('minimized input dependencies are also checked and sorted', () => {
  const info = inspectCase({ ...draft, minimizedSteps: [{ ...fill, value: { secret: 'ALT' } }] }, {}, { env: {} });
  assert.deepEqual(info.secrets.missing, ['BUGGPS_SECRET_ALT', 'BUGGPS_SECRET_LOGIN']);
  assert.equal(info.status, 'ENV_BLOCKED');
  assert.equal(info.minimizedSteps, 1);
  assert.match(inspectionText(info), /BUGGPS_SECRET_ALT/);
});
test('project observation window overrides a draft, including zero', () => {
  const info = inspectCase({ ...draft, observeMs: 555 }, { observeMs: 0 });
  assert.equal(info.observeMs, 0);
  assert.ok(info.warnings.includes('observation-disabled'));
});
test('recorded provenance is checked before display', () => {
  assert.throws(() => inspectCase({ ...draft, source: 'recorded' }), /capture/);
});
for (const [code, patch] of [
  ['negative-only', { expectation: { kind: 'hidden', target } }],
  ['loose-symptom', { match: 'loose' }],
  ['css-only-targets', { expectation: { kind: 'visible', target: { by: 'css', value: '.target' } } }],
  ['no-navigation', { steps: [fill] }],
  ['outside-service-origin', { steps: [{ action: 'goto', url: '//example.invalid/' }] }],
]) test('inspection warns on ' + code, () => {
  const info = inspectCase({ ...draft, ...patch }, { serve: draft.serve }, { env: supplied });
  assert.ok(info.warnings.includes(code));
  assert.doesNotMatch(inspectionText(info), /undefined/);
});
for (const [name, patch] of [
  ['capture messages', { captureIssues: [{ message: secret }] }],
  ['browser keys', { browser: { [secret]: true } }],
]) test('inspection does not reflect invalid ' + name, () => {
  assert.throws(() => inspectCase({ ...draft, ...patch }), e => !e.message.includes(secret));
});

test('installed-style inspection is read only and requires no browser, server or git', async (t) => {
  const cwd = await mkdtemp(join(tmpdir(), 'buggps-inspect-'));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  await writeFile(join(cwd, 'draft.json'), JSON.stringify(draft));
  await writeFile(join(cwd, 'buggps.config.json'), JSON.stringify({ serve: draft.serve }));
  const cli = fileURLToPath(new URL('../bin/buggps.js', import.meta.url));
  for (const available of [false, true]) {
    const env = { ...process.env };
    delete env.BUGGPS_SECRET_LOGIN;
    if (available) Object.assign(env, supplied);
    const child = spawnSync(process.execPath, [cli, 'inspect', '--case', 'draft.json', '--json', '--browser-path', 'missing'], { cwd, env, windowsHide: true, encoding: 'utf8', timeout: 15000 });
    assert.equal(child.status, available ? 0 : 4, child.stdout + child.stderr);
    const info = JSON.parse(child.stdout);
    assert.equal(info.status, available ? 'VALID' : 'ENV_BLOCKED');
    assert.equal(info.executed, false);
    assert.ok(!child.stdout.includes(secret));
  }
  assert.deepEqual((await readdir(cwd)).sort(), ['buggps.config.json', 'draft.json']);
});

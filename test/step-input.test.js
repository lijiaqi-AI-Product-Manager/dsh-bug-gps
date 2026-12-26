import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateCase } from '../src/core/oracle.js';
import { TestDefinitionError } from '../src/core/errors.js';
import { reproduce } from '../src/core/reproduce.js';

const target = [{ by: 'testId', value: 'toggle' }];
const definition = { steps: [], expectation: { kind: 'visible', target } };
const forStep = (step) => ({ ...definition, steps: [{ target, ...step }] });
const privateText = 'private-fixture-value';
const errors = [
  ['checkbox string false', { action: 'check', value: 'false' }],
  ['checkbox numeric flag', { action: 'check', value: 0 }],
  ['checkbox implicit uncheck', { action: 'check' }],
  ['checkbox reference', { action: 'check', value: { secret: 'FLAG' } }],
  ['missing fill', { action: 'fill' }],
  ['null clear', { action: 'fill', value: null }],
  ['numeric fill', { action: 'fill', value: 5 }],
  ['accidental object fill', { action: 'fill', value: { text: privateText } }],
  ['empty reference', { action: 'fill', value: { secret: '' } }],
  ['reference with embedded value', { action: 'fill', value: { secret: 'KEY', value: privateText } }],
  ['line break in reference', { action: 'fill', value: { secret: 'KEY\nNAME' } }],
  ['invalid paste reference', { action: 'paste', editor: 'monaco', mode: 'replace-all', value: { secret: 'a=b' } }],
  ['missing selection', { action: 'select' }],
  ['array selection', { action: 'select', value: ['a', 'b'] }],
  ['missing key', { action: 'key' }],
  ['empty press', { action: 'press', value: '' }],
  ['key object', { action: 'key', value: { secret: 'KEY' } }],
  ['press number', { action: 'press', value: 13 }],
  ['missing route', { action: 'goto' }],
  ['blank route', { action: 'goto', url: '   ' }],
  ['numeric route', { action: 'goto', url: 12 }],
  ['malformed URL', { action: 'goto', url: 'https://[bad' }],
  ['local file route', { action: 'goto', url: 'file:///tmp/private' }],
  ['non-http payload', { action: 'goto', url: 'data:text/plain,' + privateText }],
  ['embedded credentials', { action: 'goto', url: 'http://user:' + privateText + '@localhost/' }],
  ['multiline route', { action: 'goto', url: '/hello\r\nworld' }],
];
for (const [name, step] of errors) {
  test('reject ' + name + ' before replay', () => {
    assert.throws(() => validateCase(forStep(step)), (err) => {
      assert.ok(err instanceof TestDefinitionError);
      assert.match(err.message, /steps\[0\]/);
      assert.equal(err.message.includes(privateText), false);
      return true;
    });
  });
}
for (const [name, step] of [
  ['explicit uncheck', { action: 'check', value: false }],
  ['explicit check', { action: 'check', value: true }],
  ['explicit clear', { action: 'fill', value: '' }],
  ['empty select option', { action: 'select', value: '' }],
  ['referenced value', { action: 'fill', value: { secret: 'LOGIN_2' } }],
  ['space key', { action: 'press', value: ' ' }],
  ['shortcut', { action: 'key', value: 'Control+End' }],
  ['query and fragment', { action: 'goto', url: '?q=你好#recent' }],
  ['absolute dev URL', { action: 'goto', url: 'http://[::1]:8080/' }],
  ['relative path', { action: 'goto', url: '../view' }],
]) {
  test('preserve ' + name, () => assert.doesNotThrow(() => validateCase(forStep(step))));
}
test('minimized steps include their own location in diagnostics', () => {
  assert.throws(() => validateCase({ ...definition, minimizedSteps: [{ action: 'goto', url: '/' }, { action: 'key' }] }), /minimizedSteps\[1\]/);
});
test('invalid symptom matching mode cannot silently fall back to strict', () => {
  assert.throws(() => validateCase({ ...definition, match: 'relaxed' }), /match/);
});
test('an invalid checkbox does not touch the browser or classify the symptom', async () => {
  let opened = false;
  const result = await reproduce({ newContext() { opened = true; throw Error(); } }, forStep({ action: 'check', value: 'false' }));
  assert.equal(result.status, 'TEST_INVALID');
  assert.equal(result.runs, 0);
  assert.equal(opened, false);
});

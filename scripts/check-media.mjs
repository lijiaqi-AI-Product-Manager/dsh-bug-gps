// Validate published evidence without starting a browser, fetching a URL or
// executing anything from the recorded case. Rebuild with demo:gif / demo:toolbar.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { hashCase } from '../src/core/contract.js';

const bytes = name => readFile(new URL('../' + name, import.meta.url));
const digest = value => createHash('sha256').update(value).digest('hex');
const source = async name => digest((await bytes(name)).toString('utf8').replace(/\r\n/g, '\n'));
const read = async name => {
  const json = (await bytes('docs/media/' + name)).toString('utf8');
  assert.doesNotMatch(json, /\b[a-z]:[\\/]|\/(?:home|Users|tmp)\/|file:\/\/|BUGGPS_SECRET_/i);
  return JSON.parse(json);
};
const demo = await read('demo-run.json');
assert.equal(demo.schema, 'buggps.demo/v1');
assert.equal(demo.kind, 'seeded-scripted-demo');
assert.equal(demo.generatorSha256, await source('docs/demo/make-demo.mjs'));
assert.equal(demo.caseSha256, hashCase(demo.caseDefinition));
assert.equal(demo.caseDefinition.id, 'coupon');
assert.equal(demo.caseDefinition.expectedFrom, '$17.00');
assert.equal(demo.caseDefinition.expectation.equals, '$18.00');
assert.equal(demo.recordedSteps, demo.caseDefinition.steps.length);
assert.equal(demo.minimization.from, demo.recordedSteps);
assert.equal(demo.minimization.to, demo.caseDefinition.minimizedSteps.length);
assert.ok(demo.minimization.to < demo.minimization.from);
assert.equal(demo.minimization.model_calls, 0);
assert.equal(demo.wrongVerdict, 'STILL_FAILING');
assert.equal(demo.correctedVerdict, 'VERIFIED');
assert.deepEqual(demo.runs, { pass: 3 });
assert.equal(demo.baselineControl.status, 'REPRODUCED');
assert.equal(demo.baselineControl.observed, demo.caseDefinition.expectedFrom);
assert.equal(demo.baselineControl.matchesLockedFailure, true);
assert.equal(demo.baselineControl.navigation.sameOrigin, true);
assert.deepEqual(demo.baselineControl.tally, { fail: 3 });
assert.deepEqual(demo.media.map(m => m.name), ['buggps-demo.gif', 'buggps-demo.mp4']);
for (const asset of demo.media) {
  const file = await bytes('docs/media/' + asset.name);
  assert.equal(file.length, asset.bytes);
  assert.equal(digest(file), asset.sha256, asset.name);
  if (asset.name.endsWith('.gif')) {
    assert.equal(file.toString('ascii', 0, 6), 'GIF89a');
    assert.deepEqual([file.readUInt16LE(6), file.readUInt16LE(8)], [1280, 800]);
  } else {
    assert.equal(file.toString('ascii', 4, 8), 'ftyp');
  }
}

const toolbar = await read('toolbar/capture.json');
assert.equal(toolbar.schema, 'buggps.toolbar-capture/v1');
assert.equal(toolbar.producerSha256, await source('docs/demo/capture-toolbar.mjs'));
assert.deepEqual(toolbar.sources.map(s => s.path).sort(), [
  'examples/cart-shop/app.js', 'examples/cart-shop/index.html',
  'src/core/check-history.js', 'src/core/recorder.js', 'src/core/recording-toolbar.js', 'src/core/symbols.js',
]);
for (const input of toolbar.sources) assert.equal(await source(input.path), input.sha256, input.path);
assert.deepEqual(toolbar.captures.map(c => c.language).sort(), ['en', 'zh-CN']);
for (const capture of toolbar.captures) {
  assert.equal(capture.file, capture.language + '.png');
  const png = await bytes('docs/media/toolbar/' + capture.file);
  assert.equal(digest(png), capture.sha256, capture.file);
  assert.equal(png.readUInt32BE(16), capture.viewport.width);
  assert.equal(png.readUInt32BE(20), capture.viewport.height);
}
console.log('Demo evidence, GIF, MP4 and both toolbar captures checked.');

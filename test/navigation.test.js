import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { navigationEvidence, onOrigin, trackNavigation } from '../src/core/navigation.js';

const base = 'https://localhost:443/';
for (const [name, url, same] of [
  ['path', 'https://localhost/form', true],
  ['case and fragments', 'https://LOCALHOST:443/test?query=1#end', true],
  ['alternate local host', 'https://127.0.0.1/', false],
  ['alternate port', 'https://localhost:9001/', false],
  ['different scheme', 'http://localhost:443/', false],
  ['relative path before resolution', '/here', false],
  ['non-http document', 'about:blank', false],
  ['embedded credentials', 'https://test:fixture@localhost/', false],
  ['inherited blob origin', 'blob:https://localhost/fixture', false],
  ['look-alike domain', 'https://localhost.example.invalid/', false],
]) test('navigation origin comparison handles ' + name, () => {
  assert.equal(onOrigin(url, base), same);
});

function fixture() {
  const page = new EventEmitter();
  let url = 'about:blank';
  const main = { url: () => url };
  page.url = main.url;
  page.mainFrame = () => main;
  const tracker = trackNavigation(page, base);
  return {
    tracker,
    navigate(dest) {
      url = dest;
      page.emit('framenavigated', main);
    },
    request(dest, { frame = main, document = true } = {}) {
      page.emit('request', { frame: () => frame, isNavigationRequest: () => document, url: () => dest });
    },
  };
}
test('an empty page cannot bind a trial', () => {
  const f = fixture();
  assert.equal(f.tracker.summary().sameOrigin, false);
});
test('third-party assets and child frames do not alter top-level provenance', () => {
  const f = fixture();
  f.request(base);
  f.navigate(base + 'start');
  f.request('https://example.invalid/embed', { frame: {} });
  f.request('https://example.invalid/logo', { document: false });
  f.navigate(base + 'local');
  assert.deepEqual(f.tracker.summary(), { sameOrigin: true, documents: 2, departures: 0 });
});
test('a previous redirected page is remembered even after a same-origin navigation', () => {
  const f = fixture();
  f.navigate('https://example.invalid/login?token=fixture');
  f.navigate(base);
  assert.equal(f.tracker.current(), true);
  assert.equal(f.tracker.summary().sameOrigin, false);
  assert.doesNotMatch(JSON.stringify(f.tracker.summary()), /example|token|fixture/);
});
test('uncommitted top-level redirect requests also invalidate binding', () => {
  const f = fixture();
  f.request('https://example.invalid/redirect');
  f.navigate(base);
  assert.equal(f.tracker.summary().sameOrigin, false);
});
test('per-trial evidence preserves which attempts were unbound and is conservative when missing', () => {
  assert.deepEqual(navigationEvidence([{}, { navigation: { documents: 2, sameOrigin: true } }, { navigation: { documents: 1, sameOrigin: false } }]),
    { sameOrigin: false, documents: 3, unbound: [0, 2] });
  assert.equal(navigationEvidence([]).sameOrigin, false);
});

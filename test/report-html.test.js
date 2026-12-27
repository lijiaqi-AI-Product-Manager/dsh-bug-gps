import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { caseReport } from '../src/core/report.js';
import { renderReport } from '../src/cli/report-html.js';
import { verifiedPair, patch } from './fixtures/verification.js';
import { saveCasePair, saveRun } from '../src/core/evidence-store.js';
import { launchBrowser } from '../src/core/browser.js';

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'buggps-share-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const { body, lock, record } = verifiedPair();
  record.check.trace = { slowest: [{ step: 2, meanMs: 170, samples: 3, maxMs: 200 }], peakGapMs: 50, pageErrors: 0, lateFailures: 0 };
  await saveCasePair(root, body, lock);
  await saveRun(root, record, patch);
  return { root, id: body.id };
}
test('HTML is self-contained and escapes untrusted strings even after projection', async t => {
  const { root, id } = await fixture(t);
  const data = await caseReport(root, id);
  const input = '</style><script>private()</script>';
  data.runs[0].review.push(input);
  data.runs[0].candidate.trace.slowest[0].step = input;
  const html = renderReport(data);
  assert.match(html, /default-src 'none'/);
  assert.match(html, /&lt;script&gt;/);
  assert.doesNotMatch(html, /<script|<iframe|private-fixture-value|127\.0\.0\.1|file:\/\/|<form/);
  assert.doesNotMatch(html, /src="/);
  assert.doesNotMatch(html, /[ \t]+$/m);
});
test('when no saved verification is available, the report does not invent one', async t => {
  const { root, id } = await fixture(t);
  const data = await caseReport(root, id);
  const html = renderReport({ ...data, runs: [], total: 0 }, 'zh-CN');
  assert.match(html, /尚未执行修复验证/);
  assert.doesNotMatch(html, /候选代码回放|本次验证通过|VERIFIED/);
});
test('a historical success without matching evidence is visibly qualified', async t => {
  const { root, id } = await fixture(t);
  const data = await caseReport(root, id);
  const html = renderReport({ ...data, runs: [{ ...data.runs[0], supported: false, gaps: ['patch-mismatch'] }] });
  assert.match(html, /saved verdict needs review/);
  assert.match(html, /patch-mismatch/);
  assert.doesNotMatch(html, /The fix passed/);
});
test('HTML export is exclusive and its layout and keyboard controls work offline in both languages', async t => {
  const { root, id } = await fixture(t);
  const env = await launchBrowser();
  t.after(() => env.browser.close());
  const context = await env.browser.newContext();
  const errors = [];
  await context.route(/^https?:/, route => { errors.push('unexpected web request'); return route.abort(); });
  const cli = fileURLToPath(new URL('../bin/buggps.js', import.meta.url));
  const run = (filename, lang) => spawnSync(process.execPath, [cli, 'report', '--id', id, '--lang', lang, '--out', filename, '--json'], { cwd: root, encoding: 'utf8', windowsHide: true, timeout: 15000 });
  assert.equal(run('report.html', 'invalid').status, 3);
  assert.equal(run('report.txt', 'en').status, 3);
  for (const lang of ['en', 'zh-CN']) {
    const file = join(root, 'reports', lang + '.html');
    const result = run(file, lang);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.equal(JSON.parse(result.stdout).historical, true);
    const html = await readFile(file, 'utf8');
    assert.equal(run(file, lang).status, 3);
    assert.equal(await readFile(file, 'utf8'), html);
    const page = await context.newPage();
    page.on('pageerror', err => errors.push(err.message));
    await page.goto(pathToFileURL(file).href);
    assert.equal(await page.locator('html').getAttribute('lang'), lang);
    for (const width of [320, 390, 768, 1366]) {
      await page.setViewportSize({ width, height: 800 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    }
    assert.equal(await page.locator('h1').count(), 1);
    assert.equal(await page.locator('.track li').count(), 3);
    assert.equal(await page.locator('.bars li').count(), 1);
    await page.locator('summary').focus();
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('details').getAttribute('open'), null);
    await page.keyboard.press('Space');
    assert.notEqual(await page.locator('details').getAttribute('open'), null);
    await page.close();
  }
  assert.deepEqual(errors, []);
});

test('offline review filter supports keyboard, print and dark mode without scripts', async t => {
  const { root, id } = await fixture(t);
  const data = await caseReport(root, id);
  data.runs.push({ ...data.runs[0], supported: false, gaps: ['patch-missing'] });
  data.total = 2;
  const env = await launchBrowser();
  t.after(() => env.browser.close());
  const page = await env.browser.newPage({ javaScriptEnabled: false, colorScheme: 'dark', viewport: { width: 320, height: 650 } });
  await page.setContent(renderReport(data));
  const filter = page.getByRole('checkbox');
  await filter.press('Space');
  assert.equal(await page.locator('details:visible').count(), 1);
  await page.emulateMedia({ media: 'print' });
  assert.equal(await page.locator('details:visible').count(), 2);
  await page.emulateMedia({ media: 'screen' });
  await filter.press('Space');
  assert.equal(await page.locator('details:visible').count(), 2);
});

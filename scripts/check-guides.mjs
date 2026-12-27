// Offline release gate. Historical evidence is not rewritten when a new tag ships.
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { dirname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EVALUATOR_VERSION } from '../src/core/oracle.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const text = async name => (await readFile(resolve(root, name), 'utf8')).replace(/\r\n/g, '\n');
const { version, name, engines } = JSON.parse(await text('package.json'));
const archive = `${name}-${version}.tgz`;
const download = `https://github.com/lijiaqi-AI-Product-Manager/${name}/releases/download/v${version}/${archive}`;
const guides = ['README.md', ...['en', 'ja', 'ko', 'fr', 'de', 'pt-BR', 'es'].map(l => 'docs/i18n/README.' + l + '.md')];
const docs = ['docs/installation.md', 'docs/release.md', 'docs/host-compatibility.md', 'docs/distribution.md', 'distribution/README.md'];
let links = 0;
for (const name of [...guides, ...docs]) {
  const body = await text(name);
  if (guides.includes(name)) {
    for (const token of [
      'npm install --ignore-scripts ' + download, 'npx --no-install buggps demo cart --run',
      'npx --no-install buggps status --repo cart --id coupon --require-verified',
      'buggps status --repo cart --attention --lang ', 'buggps inspect ', 'buggps report ', 'buggps doctor --standalone', EVALUATOR_VERSION,
      ...engines.dsh.split(' || '),
    ]) assert.ok(body.includes(token), name + ' lacks ' + token);
    assert.doesNotMatch(body, /dsh-bug-gps@1\.|git checkout --detach [a-f\d]{40}/, name);
  }
  for (const [, href] of body.matchAll(/\]\(([^()\s]+)\)/g)) {
    if (/^(?:https?:|#|mailto:)/i.test(href)) continue;
    const part = decodeURIComponent(href.split(/[?#]/)[0]);
    const target = resolve(root, dirname(name), part);
    const path = relative(root, target);
    assert.ok(path && path !== '..' && !path.startsWith('..' + sep), href);
    const entry = await stat(target);
    assert.ok(entry.isFile() || entry.isDirectory(), href);
    links++;
  }
}
for (const lang of ['en', 'zh-CN']) {
  const html = await text('docs/media/verification.' + lang + '.html');
  assert.ok(html.includes('<html lang="' + lang + '">') && html.includes(EVALUATOR_VERSION));
  assert.ok(html.includes('VERIFIED') && html.includes("default-src 'none'"));
  assert.doesNotMatch(html, /[ \t]+$/m);
  assert.ok(html.includes('class="trials"') && html.includes('class="guide"'), 'Outdated report sample');
  assert.ok(html.includes('Copyright (c) 2026 Jakub Antalik'), 'Keep the source notice in standalone HTML');
  assert.doesNotMatch(html, /<script|<iframe|<form|file:\/\/|\/(?:home|Users|tmp)\/|\b[a-z]:[\\/]|localhost|127\.0\.0\.1|BUGGPS_SECRET_|SAVE10/i);
  assert.ok((await stat(resolve(root, 'docs/media/verification.' + lang + '.png'))).size > 1000);
}
const currentNotes = (await text('CHANGELOG.md')).split(/^## /m)[1];
assert.ok(currentNotes?.startsWith(version + '\n'), 'First release heading must match package.json');
for (const [name, body] of [
  ['current changelog', currentNotes], ['release notes', await text('docs/release.md')],
  ['migration guide', await text('docs/installation.md')],
]) {
  assert.ok(body.includes(EVALUATOR_VERSION), name + ' lacks ' + EVALUATOR_VERSION);
}
assert.ok((await text('docs/release.md')).includes(archive));
const workflow = await text('.github/workflows/release.yml');
assert.match(workflow, /npm:\n    if: vars\.BUGGPS_NPM_PUBLISH == 'true'\n    needs: github/);
assert.ok(workflow.includes('cmp ./*.tgz fetched/*.tgz'));
assert.ok(workflow.includes('sha256sum -c SHA256SUMS'));
console.log(`Checked ${guides.length} localized guides, ${links} local links, release notes and two offline reports.`);

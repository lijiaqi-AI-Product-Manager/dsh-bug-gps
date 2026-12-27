// Captures the running toolbar on the seeded shop example. No repair is performed.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { withEnv } from '../../test/helpers.js';
import { startRecording } from '../../src/core/recorder.js';

const source = fileURLToPath(new URL('../..', import.meta.url));
const output = join(source, 'docs/media/toolbar');
const sourceHash = async (path) => createHash('sha256').update((await readFile(path, 'utf8')).replace(/\r\n/g, '\n')).digest('hex');
await mkdir(output, { recursive: true });
const env = await withEnv();
const captures = [];
let rec;
try {
  rec = await startRecording(env.browser, { baseUrl: env.url, toolbar: true });
  const page = rec.page;
  const toolbar = page.locator('#__buggps_toolbar');
  page.on('dialog', (dialog) => dialog.accept('$18.00'));
  await page.setViewportSize({ width: 375, height: 812 });
  await toolbar.locator('#collapse').click();
  for (const name of ['Add Apple', 'Add Banana']) await page.getByRole('button', { name, exact: true }).click();
  await page.getByRole('textbox', { name: 'Coupon', exact: true }).fill('SAVE10');
  await page.getByRole('button', { name: 'Apply coupon', exact: true }).click();
  await page.getByRole('button', { name: 'Remove Apple', exact: true }).click();
  await toolbar.locator('#collapse').click();
  await toolbar.locator('summary').click();
  await toolbar.getByRole('button', { name: '上一步是关键', exact: true }).click();
  await toolbar.getByRole('button', { name: '预期文本', exact: true }).click();
  await page.getByTestId('total').click();
  await toolbar.getByText('已设置 1 项预期', { exact: true }).waitFor();
  for (const language of ['zh-CN', 'en']) {
    await toolbar.locator('select').selectOption(language);
    await page.evaluate(() => document.fonts.ready);
    await page.locator('.coupon').evaluate(node => window.scrollBy(0, node.getBoundingClientRect().top - 20));
    // Focus avoidance may have switched edges during the earlier field edits.
    // Use the same visible control a user would use to restore the lower edge.
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    if ((await toolbar.boundingBox()).y < 20) {
      await toolbar.locator('#collapse').click();
      await toolbar.locator('#move-mini').click();
      await toolbar.locator('#collapse').click();
    }
    const total = await page.getByTestId('total').boundingBox();
    const panel = await toolbar.boundingBox();
    if (total.y < 0 || total.y + total.height > panel.y) throw new Error('Total obstructed in toolbar demo ' + JSON.stringify({ language, total, panel }));
    const path = join(output, language + '.png');
    await page.screenshot({ path });
    captures.push({ file: language + '.png', language, viewport: { width: 375, height: 812 }, sha256: createHash('sha256').update(await readFile(path)).digest('hex') });
  }
  const files = ['src/core/check-history.js', 'src/core/recorder.js', 'src/core/recording-toolbar.js', 'src/core/symbols.js', 'examples/cart-shop/app.js', 'examples/cart-shop/index.html'];
  const sources = await Promise.all(files.map(async (path) => ({ path, sha256: await sourceHash(join(source, path)) })));
  await writeFile(join(output, 'capture.json'), JSON.stringify({ schema: 'buggps.toolbar-capture/v1', source: 'scripted seeded example', scope: 'recording and expectation setup only; no repair or verification result', sourceHashKind: 'sha256 of UTF-8 source with LF line endings', producer: 'docs/demo/capture-toolbar.mjs', producerSha256: await sourceHash(fileURLToPath(import.meta.url)), browserVersion: env.browser.version(), platform: process.platform, captures, sources }, null, 2) + '\n');
  console.log(JSON.stringify({ output: 'docs/media/toolbar', screenshots: captures.length }));
} finally { await rec?.stop(); await env.close(); }

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launchBrowser } from '../src/core/browser.js';
import { startStaticServer } from '../examples/serve.js';
import { startRecording } from '../src/core/recorder.js';

let root; let env; let server;
const fixture = (title) => '<!doctype html><meta charset="utf-8"><h1>' + title + '</h1><button id="add" onclick="document.querySelector(\'#total\').textContent=\'1\'">Add</button><output id="total">0</output><a href="/about.html">About</a><div contenteditable="true" role="textbox" aria-label="Notes"></div>';
before(async () => { root = await mkdtemp(join(tmpdir(), 'buggps-toolbar-')); await writeFile(join(root, 'index.html'), fixture('Demo')); await writeFile(join(root, 'about.html'), fixture('About')); env = await launchBrowser(); server = await startStaticServer(root); });
after(async () => { await env?.browser.close(); await server?.close(); if (root) await rm(root, { recursive: true, force: true }); });
async function begin(t) { const rec = await startRecording(env.browser, { baseUrl: server.url, toolbar: true }); t.after(() => rec.stop()); rec.page.setDefaultTimeout(3000); return { rec, page: rec.page, ui: rec.page.locator('#__buggps_toolbar') }; }

test('toolbar language and recorded state survive a full page navigation', async (t) => {
  const { rec, page, ui } = await begin(t);
  await ui.getByRole('button', { name: '预期文本', exact: true }).waitFor();
  assert.equal(await ui.locator('[role="status"]').getAttribute('aria-live'), 'polite');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await ui.getByRole('button', { name: '应可见', exact: true }).click();
  await page.getByRole('heading', { name: 'Demo', exact: true }).click();
  await ui.getByText('已设置 1 项预期', { exact: true }).waitFor();
  await ui.getByRole('combobox', { name: '界面语言', exact: true }).selectOption('en');
  await ui.getByRole('button', { name: 'Expected text', exact: true }).waitFor();
  await page.getByRole('link', { name: 'About', exact: true }).click();
  await page.getByRole('heading', { name: 'About', exact: true }).waitFor();
  await ui.getByText('1 expectation set', { exact: true }).waitFor();
  await ui.getByRole('button', { name: 'Finish recording', exact: true }).click();
  assert.equal(await rec.finished, 'stop');
  assert.deepEqual((await rec.stop()).map((step) => step.action), ['goto', 'click', 'click']);
});

test('selection has an accessible active state and can be cancelled by button or Escape', async (t) => {
  const { rec, page, ui } = await begin(t);
  const choose = ui.getByRole('button', { name: '应可见', exact: true, includeHidden: true });
  await page.getByRole('button', { name: 'Add', exact: true }).focus();
  await choose.click();
  assert.equal(await choose.getAttribute('aria-pressed'), 'true');
  await ui.getByRole('button', { name: '取消选取', exact: true }).click();
  assert.equal(await choose.getAttribute('aria-pressed'), 'false');
  assert.equal(await page.locator('#add').evaluate((node) => document.activeElement === node), true);
  await choose.focus(); await choose.press('Enter');
  await page.keyboard.press('Escape');
  assert.equal(await choose.getAttribute('aria-pressed'), 'false');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  assert.equal(await page.locator('#total').innerText(), '1');
  assert.deepEqual((await rec.stop()).map((step) => step.action), ['goto', 'click']);
});

test('finishing without a positive expectation requires an explicit incomplete finish', async (t) => {
  const { rec, ui } = await begin(t);
  let ended = false; rec.finished.then(() => { ended = true; });
  await ui.getByRole('button', { name: '结束录制', exact: true }).click();
  await ui.getByText('尚未设置正向预期，当前记录不能确认修复。', { exact: true }).waitFor();
  assert.equal(ended, false);
  await ui.getByRole('button', { name: '继续录制', exact: true }).click();
  await ui.getByRole('button', { name: '结束录制', exact: true }).click();
  await ui.getByRole('button', { name: '保留未完成记录并结束', exact: true }).click();
  assert.equal(await rec.finished, 'stop');
  assert.equal(rec.result.expectation, null);
});

test('warning recovery stays visible and keyboard reachable in all eight languages on a narrow screen', async (t) => {
  const { rec, page, ui } = await begin(t);
  await page.setViewportSize({ width: 320, height: 480 });
  await page.locator('[contenteditable=true]').fill('sample');
  await page.waitForFunction(() => window.__buggpsToolbarState.issueCount === 1);
  await ui.locator('#finish').click();
  for (const language of ['zh-CN', 'en', 'ja', 'ko', 'de', 'fr', 'es', 'pt-BR']) {
    await ui.getByRole('combobox').selectOption(language);
    await page.waitForFunction((value) => window.__buggpsToolbarState.language === value, language);
    const layout = await ui.locator('#incomplete').evaluate((button) => {
      const box = button.getBoundingClientRect();
      const section = button.getRootNode().querySelector('section');
      return { visible: box.width > 0 && box.height >= 44 && box.top >= 0 && box.bottom <= innerHeight,
        noHorizontalOverflow: section.scrollWidth <= section.clientWidth + 1 };
    });
    assert.equal(layout.visible, true, language + ': incomplete recovery is outside the visible viewport');
    assert.equal(layout.noHorizontalOverflow, true, language + ': panel overflows horizontally');
  }
  await ui.locator('#continue').click();
  assert.equal(await ui.locator('#warning').isVisible(), false);
  assert.equal(await ui.locator('#finish').isVisible(), true);
  assert.equal(await ui.locator('button[data-k=text]').isVisible(), true);
  await rec.stop();
});

test('unsupported input remains visible without copying its text into the toolbar', async (t) => {
  const { rec, page, ui } = await begin(t);
  await page.getByRole('textbox', { name: 'Notes', exact: true }).fill('private draft content');
  await ui.getByText('1 项录制问题，当前记录不可用于验证。', { exact: true }).waitFor();
  assert.equal((await ui.innerText()).includes('private draft content'), false);
  assert.equal(rec.result.captureIssues.length, 1);
});

test('toolbar supports eight languages and usable narrow-screen controls without recording its own actions', async (t) => {
  const { rec, page, ui } = await begin(t);
  const language = ui.getByRole('combobox', { name: '界面语言', exact: true });
  assert.equal(await language.locator('option').count(), 8);
  for (const [value, label] of [['en', 'Expected text'], ['ja', '期待するテキスト'], ['ko', '기대 텍스트'], ['de', 'Erwarteter Text'], ['fr', 'Texte attendu'], ['es', 'Texto esperado'], ['pt-BR', 'Texto esperado'], ['zh-CN', '预期文本']]) {
    await ui.locator('select').selectOption(value);
    await ui.getByRole('button', { name: label, exact: true }).waitFor();
  }
  for (const width of [1280, 375, 320]) {
    await page.setViewportSize({ width, height: 812 });
    const bounds = await ui.boundingBox();
    assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= width, JSON.stringify({ width, bounds }));
    for (const box of await ui.getByRole('button').evaluateAll((nodes) => nodes.filter((node) => node.getClientRects().length).map((node) => ({ height: node.getBoundingClientRect().height, width: node.getBoundingClientRect().width })))) assert.ok(box.height >= 44 && box.width >= 44, JSON.stringify(box));
  }
  await ui.getByRole('button', { name: '收起工具栏', exact: true }).click();
  assert.equal(await ui.getByRole('button', { name: '预期文本', exact: true }).isVisible(), false);
  await ui.getByRole('button', { name: '展开工具栏', exact: true }).click();
  await ui.getByRole('button', { name: '预期文本', exact: true }).waitFor();
  assert.equal((await rec.stop()).filter((step) => !['goto', 'viewport'].includes(step.action)).length, 0);
});

test('checkpoint and pinned-step summaries survive navigation and preserve the original action', async (t) => {
  const { rec, page, ui } = await begin(t);
  page.on('dialog', (dialog) => dialog.accept(dialog.defaultValue()));
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await ui.locator('summary').click();
  await ui.getByRole('button', { name: '上一步是关键', exact: true }).click();
  await ui.getByText('0 个检查点 · 1 个关键步骤', { exact: true }).waitFor();
  await ui.locator('summary').click();
  await ui.getByRole('button', { name: '此刻应为', exact: true }).click();
  await page.locator('#total').click();
  await ui.getByText('1 个检查点 · 1 个关键步骤', { exact: true }).waitFor();
  await page.getByRole('link', { name: 'About', exact: true }).click();
  await ui.getByText('1 个检查点 · 1 个关键步骤', { exact: true }).waitFor();
  const steps = await rec.stop();
  assert.deepEqual(steps.map((step) => step.action), ['goto', 'click', 'click']);
  assert.equal(steps[1].pinned, true);
  assert.equal(steps[1].check.equals, '1');
});

test('a delayed language request cannot replace a newer choice after navigation', { timeout: 10000 }, async (t) => {
  const { rec, page, ui } = await begin(t);
  await page.evaluate(() => {
    const record = window.__buggpsRecord;
    window.__toolbarLanguageSettled = new Promise((resolve) => { window.__resolveToolbarLanguage = resolve; });
    window.__buggpsRecord = async (event) => {
      if (event.type === 'toolbar' && event.language === 'en') await new Promise((resolve) => setTimeout(resolve, 300));
      const view = await record(event);
      if (event.type === 'toolbar' && event.language === 'en') window.__resolveToolbarLanguage();
      return view;
    };
  });
  await ui.locator('select').selectOption('en');
  await ui.locator('select').selectOption('ja');
  await page.evaluate(() => window.__toolbarLanguageSettled);
  await ui.getByRole('button', { name: '期待するテキスト', exact: true }).waitFor();
  await page.getByRole('link', { name: 'About', exact: true }).click();
  await ui.getByRole('button', { name: '期待するテキスト', exact: true }).waitFor();
  assert.deepEqual((await rec.stop()).map((step) => step.action), ['goto', 'click']);
});

test('finishing retains a pinned step whose acknowledgement is delayed', { timeout: 10000 }, async (t) => {
  const { rec, page, ui } = await begin(t);
  await ui.getByRole('button', { name: '应可见', exact: true }).click();
  await page.getByRole('heading', { name: 'Demo', exact: true }).click();
  await ui.getByText('已设置 1 项预期', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.evaluate(() => {
    const record = window.__buggpsRecord;
    window.__buggpsRecord = async (event) => {
      if (event.type === 'pin') await new Promise((resolve) => setTimeout(resolve, 500));
      return record(event);
    };
  });
  await ui.locator('summary').click();
  await ui.getByRole('button', { name: '上一步是关键', exact: true }).click();
  await ui.getByRole('button', { name: '结束录制', exact: true }).click();
  assert.equal(await rec.finished, 'stop');
  const steps = await rec.stop();
  assert.equal(steps.at(-1).pinned, true);
  assert.deepEqual(steps.map((step) => step.action), ['goto', 'click']);
});

test('absence of page errors alone cannot bypass the positive-expectation warning', async (t) => {
  const { rec, page, ui } = await begin(t);
  await ui.locator('summary').click();
  await ui.getByRole('button', { name: '不应报错', exact: true }).click();
  await ui.getByRole('button', { name: '结束录制', exact: true }).click();
  await ui.getByText('尚未设置正向预期，当前记录不能确认修复。', { exact: true }).waitFor();
  await ui.getByRole('button', { name: '继续录制', exact: true }).click();
  await ui.getByRole('button', { name: '应可见', exact: true }).click();
  await page.getByRole('heading', { name: 'Demo', exact: true }).click();
  await ui.getByRole('button', { name: '结束录制', exact: true }).click();
  assert.equal(await rec.finished, 'stop');
  assert.equal(rec.result.expectation.kind, 'no-page-error');
  assert.equal(rec.result.also[0].kind, 'visible');
});

test('toolbar position and collapsed state survive navigation without adding page actions', async (t) => {
  const { rec, page, ui } = await begin(t);
  await ui.locator('summary').click();
  await ui.getByRole('button', { name: '移动到其他角落', exact: true }).click();
  await ui.getByRole('button', { name: '收起工具栏', exact: true }).click();
  await page.getByRole('link', { name: 'About', exact: true }).click();
  await ui.getByRole('button', { name: '展开工具栏', exact: true }).waitFor();
  assert.equal(await ui.getByRole('button', { name: '预期文本', exact: true }).isVisible(), false);
  assert.equal(await ui.evaluate((node) => node.style.left), '12px');
  await ui.getByRole('button', { name: '展开工具栏', exact: true }).click();
  assert.deepEqual((await rec.stop()).map((step) => step.action), ['goto', 'click']);
});

test('finishing waits for the last expectation to be acknowledged', { timeout: 10000 }, async (t) => {
  const { rec, page, ui } = await begin(t);
  await page.evaluate(() => {
    const record = window.__buggpsRecord;
    window.__buggpsRecord = (event) => event.type === 'expect'
      ? new Promise((resolve) => setTimeout(() => resolve(record(event)), 500))
      : record(event);
  });
  await ui.getByRole('button', { name: '应可见', exact: true }).click();
  await page.getByRole('heading', { name: 'Demo', exact: true }).click();
  await ui.getByRole('button', { name: '结束录制', exact: true }).click();
  assert.equal(await rec.finished, 'stop');
  assert.equal(rec.result.expectation.kind, 'visible');
});

test('unacknowledged events cannot silently finish a recording', { timeout: 10000 }, async (t) => {
  const { rec, page, ui } = await begin(t);
  let ended = false; rec.finished.then(() => { ended = true; });
  await page.evaluate(() => { window.__buggpsFlushRecording = () => new Promise(() => {}); });
  await ui.getByRole('button', { name: '结束录制', exact: true }).click();
  await ui.getByText('尚未确认全部记录，请检查宿主任务后重试结束。', { exact: true }).waitFor({ timeout: 5000 });
  assert.equal(ended, false);
  assert.equal(await ui.getByRole('button', { name: '结束录制', exact: true }).isEnabled(), true);
});

test('an explicit incomplete finish retains an acknowledgement problem in the draft', { timeout: 10000 }, async (t) => {
  const { rec, page, ui } = await begin(t);
  await ui.getByRole('button', { name: '结束录制', exact: true }).click();
  await ui.getByText('尚未设置正向预期，当前记录不能确认修复。', { exact: true }).waitFor();
  await page.evaluate(() => { window.__buggpsFlushRecording = () => new Promise(() => {}); });
  await ui.getByRole('button', { name: '保留未完成记录并结束', exact: true }).click();
  assert.equal(await rec.finished, 'stop');
  assert.equal(rec.result.captureIssues[0].code, 'recording-connection');
});

test('picking uncovers a page result and restores the acceptance summary afterwards', async (t) => {
  const { rec, page, ui } = await begin(t);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.evaluate(() => {
    const result = document.createElement('button'); result.id = 'page-result'; result.textContent = 'Page result';
    result.style.cssText = 'position:fixed;right:24px;bottom:140px;height:44px';
    result.onclick = () => { result.dataset.activated = 'true'; };
    document.body.appendChild(result);
  });
  const before = await ui.boundingBox(); const target = await page.locator('#page-result').boundingBox();
  assert.ok(target.y >= before.y && target.y + target.height <= before.y + before.height, 'The result starts underneath the expanded toolbar');
  await ui.getByRole('button', { name: '应可见', exact: true }).click();
  await ui.getByRole('button', { name: '展开工具栏', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Page result', exact: true }).click();
  await ui.getByText('已设置 1 项预期', { exact: true }).waitFor();
  assert.equal(await page.locator('#page-result').getAttribute('data-activated'), null, 'Picking must not execute the page action');
  assert.equal(rec.result.expectation.kind, 'visible');
  assert.equal((await rec.stop()).filter((step) => !['goto', 'viewport'].includes(step.action)).length, 0);
});

test('a language input keeps its intent when older state arrives before change', async (t) => {
  const { rec, page, ui } = await begin(t);
  const observed = await page.evaluate(async () => {
    const root = document.getElementById('__buggps_toolbar').shadowRoot;
    const language = root.getElementById('language');
    const record = window.__buggpsRecord;
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    window.__buggpsRecord = async (event) => {
      if (event.type === 'toolbar' && event.language === 'en') await gate;
      return record(event);
    };
    language.value = 'en';
    language.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    const previous = await window.__buggpsGetState();
    window.__buggpsUpdateToolbar(previous);
    const selected = language.value;
    language.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
    release();
    return { selected, previousLanguage: previous.language };
  });
  assert.equal(observed.previousLanguage, 'zh-CN');
  assert.equal(observed.selected, 'en');
  await ui.getByRole('button', { name: 'Expected text', exact: true }).waitFor();
  assert.deepEqual((await rec.stop()).map((step) => step.action), ['goto']);
});

test('the next page keeps the latest language while an older reply is pending', { timeout: 10000 }, async (t) => {
  let releaseEnglish;
  let japaneseApplied;
  let englishSettled;
  const englishGate = new Promise((resolve) => { releaseEnglish = resolve; });
  const japanese = new Promise((resolve) => { japaneseApplied = resolve; });
  const english = new Promise((resolve) => { englishSettled = resolve; });
  const originalNewContext = env.browser.newContext;
  env.browser.newContext = async (...args) => {
    const context = await originalNewContext.apply(env.browser, args);
    const expose = context.exposeBinding.bind(context);
    context.exposeBinding = (name, callback, options) => expose(name, name === '__buggpsRecord' ? async (source, event) => {
      if (event.type === 'toolbar' && event.language === 'en') await englishGate;
      const view = await callback(source, event);
      if (event.type === 'toolbar' && event.language === 'ja') japaneseApplied();
      if (event.type === 'toolbar' && event.language === 'en') englishSettled();
      return view;
    } : callback, options);
    return context;
  };
  let timer;
  try {
    const { rec, page, ui } = await begin(t);
    env.browser.newContext = originalNewContext;
    await ui.locator('select').selectOption('en');
    await ui.locator('select').selectOption('ja');
    await Promise.race([japanese, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Latest language was not delivered while an older reply was pending')), 1800); })]);
    clearTimeout(timer);
    await page.getByRole('link', { name: 'About', exact: true }).click();
    await ui.getByRole('button', { name: '期待するテキスト', exact: true }).waitFor();
    releaseEnglish();
    await english;
    const state = await page.evaluate(() => window.__buggpsGetState());
    assert.equal(state.language, 'ja');
    await ui.getByRole('button', { name: '期待するテキスト', exact: true }).waitFor();
    assert.deepEqual((await rec.stop()).map((step) => step.action), ['goto', 'click']);
  } finally {
    clearTimeout(timer);
    releaseEnglish();
    env.browser.newContext = originalNewContext;
  }
});

test('a delayed language change keeps independent collapse and corner preferences', { timeout: 10000 }, async (t) => {
  const { rec, page, ui } = await begin(t);
  await page.evaluate(() => {
    const record = window.__buggpsRecord;
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    window.__releaseToolbarPreference = release;
    window.__buggpsRecord = async (event) => {
      if (event.type === 'toolbar' && event.language === 'en') await gate;
      return record(event);
    };
  });
  try {
    await ui.locator('select').selectOption('en');
    await ui.locator('summary').click();
    await ui.getByRole('button', { name: 'Move to another corner', exact: true }).click();
    await ui.getByRole('button', { name: 'Collapse toolbar', exact: true }).click();
    await page.waitForFunction(async () => {
      const view = await window.__buggpsGetState();
      return view.collapsed && view.corner === 'bl';
    }, undefined, { timeout: 3000 });
    await page.evaluate(() => window.__releaseToolbarPreference());
    await page.waitForFunction(async () => (await window.__buggpsGetState()).language === 'en', undefined, { timeout: 3000 });
    const state = await page.evaluate(() => window.__buggpsGetState());
    assert.equal(state.collapsed, true);
    assert.equal(state.corner, 'bl');
    await page.getByRole('link', { name: 'About', exact: true }).click();
    await ui.getByRole('button', { name: 'Expand toolbar', exact: true }).waitFor();
    assert.equal(await ui.evaluate((node) => node.style.left), '12px');
    assert.deepEqual((await rec.stop()).map((step) => step.action), ['goto', 'click']);
  } finally {
    await page.evaluate(() => window.__releaseToolbarPreference?.()).catch(() => {});
  }
});

test('preferences wait for their page registration before being acknowledged', { timeout: 10000 }, async (t) => {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  let observedPage;
  const originalNewContext = env.browser.newContext;
  env.browser.newContext = async (...args) => {
    const context = await originalNewContext.apply(env.browser, args);
    const expose = context.exposeBinding.bind(context);
    let held = false;
    context.exposeBinding = (name, callback, options) => expose(name, name === '__buggpsGetState' ? async (source, meta) => {
      if (meta?.documentId && source.frame.url().startsWith('http:') && !held) { held = true; await gate; }
      return callback(source, meta);
    } : callback, options);
    return context;
  };
  try {
    const { rec, page, ui } = await begin(t);
    observedPage = page;
    env.browser.newContext = originalNewContext;
    await ui.locator('select').selectOption('en');
    await ui.locator('select').selectOption('ja');
    assert.equal((await page.evaluate(() => window.__buggpsGetState())).language, 'zh-CN');
    release();
    await page.waitForFunction(async () => (await window.__buggpsGetState()).language === 'ja', undefined, { timeout: 3000 });
    await page.getByRole('link', { name: 'About', exact: true }).click();
    await ui.getByRole('button', { name: '期待するテキスト', exact: true }).waitFor();
    assert.deepEqual((await rec.stop()).map((step) => step.action), ['goto', 'click']);
  } catch (error) {
    if (observedPage) {
      const ui = await observedPage.evaluate(() => { const root=document.getElementById('__buggps_toolbar')?.shadowRoot; return {url:location.pathname,toolbarState:window.__buggpsToolbarState,selected:root?.getElementById('language')?.value,buttons:[...(root?.querySelectorAll('button')??[])].map(x=>({text:x.textContent,hidden:!x.getClientRects().length}))}; }).catch(e=>({error:e.message}));
      const host = await observedPage.evaluate(() => window.__buggpsGetState()).catch(e=>({error:e.message}));
      t.diagnostic(JSON.stringify({ui,host}));
    }
    throw error;
  } finally {
    release();
    env.browser.newContext = originalNewContext;
  }
});

test('an old page registration cannot retire preferences on the next page', { timeout: 10000 }, async (t) => {
  let release; let settled;
  const gate = new Promise((resolve) => { release = resolve; });
  const oldRegistration = new Promise((resolve) => { settled = resolve; });
  let observedPage;
  const originalNewContext = env.browser.newContext;
  env.browser.newContext = async (...args) => {
    const context = await originalNewContext.apply(env.browser, args);
    const expose = context.exposeBinding.bind(context);
    let held = false;
    context.exposeBinding = (name, callback, options) => expose(name, name === '__buggpsGetState' ? async (source, meta) => {
      const delayed = meta?.documentId && source.frame.url().startsWith('http:') && !held;
      if (delayed) { held = true; await gate; }
      const view = await callback(source, meta);
      if (delayed) settled();
      return view;
    } : callback, options);
    return context;
  };
  try {
    const { rec, page, ui } = await begin(t);
    observedPage = page;
    env.browser.newContext = originalNewContext;
    await page.getByRole('link', { name: 'About', exact: true }).click();
    await ui.locator('select').selectOption('ja');
    await page.waitForFunction(async () => (await window.__buggpsGetState()).language === 'ja', undefined, { timeout: 3000 });
    release();
    await oldRegistration;
    await ui.locator('select').selectOption('ko');
    await page.waitForFunction(async () => (await window.__buggpsGetState()).language === 'ko', undefined, { timeout: 3000 });
    await ui.getByRole('button', { name: '기대 텍스트', exact: true }).waitFor();
    assert.deepEqual((await rec.stop()).map((step) => step.action), ['goto', 'click']);
  } catch (error) {
    if (observedPage) {
      const ui = await observedPage.evaluate(() => { const root=document.getElementById('__buggps_toolbar')?.shadowRoot; return {url:location.pathname,toolbarState:window.__buggpsToolbarState,selected:root?.getElementById('language')?.value,buttons:[...(root?.querySelectorAll('button')??[])].map(x=>({text:x.textContent,hidden:!x.getClientRects().length}))}; }).catch(e=>({error:e.message}));
      const host = await observedPage.evaluate(() => window.__buggpsGetState()).catch(e=>({error:e.message}));
      t.diagnostic(JSON.stringify({ui,host}));
    }
    throw error;
  } finally {
    release();
    env.browser.newContext = originalNewContext;
  }
});

test('a collapsed picker can move off a fixed bottom action at 320px without recording the move', async t => {
  const { rec, page, ui } = await begin(t);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.locator('#add').evaluate(button => { button.style.cssText = 'position:fixed;right:18px;bottom:18px;width:52px;height:44px'; });
  await ui.getByRole('button', { name: '应可见', exact: true }).click();
  const move = ui.getByRole('button', { name: '移动到其他角落', exact: true });
  await move.click();
  assert.equal((await ui.boundingBox()).y, 12);
  assert.equal(await ui.locator('section').evaluate(el => el.scrollWidth <= el.clientWidth), true);
  await page.locator('#add').click();
  await ui.getByText('已设置 1 项预期', { exact: true }).waitFor();
  assert.equal(await page.locator('#total').innerText(), '0');
  assert.equal(rec.result.expectation.kind, 'visible');
  assert.equal((await rec.stop()).filter(s => !['goto', 'viewport'].includes(s.action)).length, 0);
});

test('a failed acknowledgement offers an explicit incomplete draft even after a positive check', async t => {
  const { rec, page, ui } = await begin(t);
  await ui.getByRole('button', { name: '应可见', exact: true }).click();
  await page.locator('#total').click();
  await ui.getByText('已设置 1 项预期', { exact: true }).waitFor();
  await page.evaluate(() => { window.__buggpsFlushRecording = async () => { throw new Error('connection unavailable'); }; });
  await ui.locator('#collapse').click();
  await ui.locator('#finish-mini').click();
  const incomplete = ui.getByRole('button', { name: '保留未完成记录并结束', exact: true });
  await incomplete.waitFor();
  assert.equal(await ui.locator('#finish').isEnabled(), true);
  await incomplete.click();
  assert.equal(await rec.finished, 'stop');
  assert.equal(rec.result.captureIssues.at(-1).code, 'recording-connection');
  assert.equal(rec.result.expectation.kind, 'visible');
});

test('undo works by keyboard across navigation without adding an app action', async t => {
  const { page, rec, ui } = await begin(t);
  await ui.locator('[data-k=visible]').click();
  await page.locator('h1').click();
  const undo = ui.locator('#undo');
  await undo.waitFor();
  await page.locator('a').click();
  await page.getByRole('heading', { name: 'About' }).waitFor();
  await undo.press('Enter');
  await ui.getByText('尚未设置预期', { exact: true }).waitFor();
  assert.deepEqual(rec.result.capturedChecks, []);
  assert.equal(rec.result.expectation, null);
  assert.equal(await undo.isVisible(), false);
  await ui.locator('#finish').click();
  await ui.locator('#continue').waitFor();
  assert.deepEqual((await rec.stop()).map(s => s.action), ['goto', 'click']);
});

test('focus avoidance clears a fixed control without rewriting the preferred corner', async t => {
  const { page, ui } = await begin(t);
  await page.setViewportSize({ width: 320, height: 812 });
  await ui.locator('#collapse').click();
  await page.locator('#add').evaluate(button => {
    button.style.cssText = 'position:fixed;bottom:20px;right:20px';
    button.focus();
  });
  await page.waitForFunction(() => document.querySelector('#__buggps_toolbar').getBoundingClientRect().top < 20);
  assert.equal(await page.evaluate(() => window.__buggpsToolbarState.corner), 'br');
  assert.equal(await page.locator('#add').evaluate(button => button === document.activeElement), true);
});

for (const key of ['Enter', 'Space']) test('keyboard picker with ' + key + ' leaves app state untouched', async t => {
  const { page, rec, ui } = await begin(t);
  await ui.locator('[data-k=visible]').click();
  await page.locator('#add').focus();
  await page.keyboard.press(key);
  await ui.locator('#undo').waitFor();
  assert.equal(await page.locator('#total').textContent(), '0');
  assert.equal(rec.result.expectation.kind, 'visible');
  assert.deepEqual((await rec.stop()).map(s => s.action), ['goto']);
});

test('a test-id wrapper cannot promote a secret field or accept an invalid value target', async t => {
  const { rec, page, ui } = await begin(t);
  await page.evaluate(() => document.body.insertAdjacentHTML('afterbegin',
    '<div data-testid="login"><label>PIN<input type="password" id="pin-code" value="private-fixture"></label></div>'));
  let dialogs = 0;
  page.on('dialog', dialog => { dialogs++; void dialog.dismiss(); });
  for (const selector of ['#pin-code', 'h1']) {
    await ui.locator('summary').click();
    await ui.locator('[data-k=value]').click();
    await page.locator(selector).click();
    await ui.locator('#notice').waitFor();
    assert.equal(rec.result.expectation, null);
  }
  assert.equal(dialogs, 0);
  assert.doesNotMatch(await ui.innerText(), /private-fixture/);
  assert.deepEqual((await rec.stop()).map(s => s.action), ['goto']);
});
test('a wrapped input remains the value target instead of its enclosing group', async t => {
  const { rec, page, ui } = await begin(t);
  await page.evaluate(() => document.body.insertAdjacentHTML('afterbegin',
    '<div data-testid="group"><label>Quantity<input id="qty" value="2"></label></div>'));
  page.on('dialog', dialog => dialog.accept('3'));
  await ui.locator('summary').click();
  await ui.locator('[data-k=value]').click();
  await page.locator('#qty').click();
  await ui.locator('#undo').waitFor();
  assert.equal(rec.result.expectedFrom, '2');
  assert.equal(rec.result.expectation.equals, '3');
});

test('the picker previews its actual target without mutating app styles or intercepting clicks', async t => {
  const { rec, page, ui } = await begin(t);
  await ui.locator('[data-k=visible]').click();
  await page.locator('h1').hover();
  const preview = ui.locator('#preview');
  await preview.waitFor();
  assert.equal(await page.locator('h1').getAttribute('style'), null);
  assert.equal(await preview.evaluate(el => getComputedStyle(el).pointerEvents), 'none');
  await page.locator('h1').click();
  await ui.locator('#undo').waitFor();
  assert.equal(await preview.isVisible(), false);
  assert.equal(rec.result.expectation.kind, 'visible');
});

test('adding a negative check after a positive one must not ask for another positive', async t => {
  const { page, ui } = await begin(t);
  await ui.locator('[data-k=visible]').click();
  await page.locator('h1').click();
  await ui.locator('#undo').waitFor();
  await ui.locator('summary').click();
  await ui.locator('[data-k=no-page-error]').click();
  await ui.getByText('已设置 2 项预期', { exact: true }).waitFor();
  assert.match(await ui.locator('#help').innerText(), /已有正向预期/);
  assert.doesNotMatch(await ui.innerText(), /还需标出/);
});

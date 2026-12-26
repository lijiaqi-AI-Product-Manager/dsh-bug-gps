import { createServer } from 'node:net';
import { lstat, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { UsageError } from './options.js';
import { CONFIG_FILE } from '../core/config.js';
import { evidenceDirectory, writeNewFile } from '../core/evidence-store.js';
import { git } from '../core/snapshot.js';
import { EnvBlockedError, TestDefinitionError } from '../core/errors.js';
import { hashLock, lockCase, verifyCase } from '../core/caselock.js';
import { projectStatus } from '../core/status.js';
import { caseReport } from '../core/report.js';
import { renderReport } from './report-html.js';
import { launchBrowser } from '../core/browser.js';

function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      server.close(err => err ? reject(err) : resolve(port));
    });
  });
}

// Never initialize, commit in or patch an existing worktree. Use a neutral
// identity even when the user has a signing key or personal Git config.
async function scaffold(dir, serve) {
  if (Object.keys(process.env).some(k => /^GIT_(DIR|WORK_TREE|INDEX_FILE|COMMON_DIR|OBJECT_DIRECTORY)$/i.test(k))) {
    throw new EnvBlockedError('A Git environment override is active.', 'Run demo from a fresh shell outside Git hooks.');
  }
  await mkdir(dirname(dir), { recursive: true });
  try { await mkdir(dir, { mode: 0o700 }); }
  catch (e) {
    if (e.code === 'EEXIST') throw new UsageError('Demo target already exists. Use a new directory.');
    throw e;
  }
  const copy = async (path, name) => {
    const bytes = await readFile(new URL('../../examples/' + path, import.meta.url));
    await writeNewFile(join(dir, name), bytes);
    return bytes.toString('utf8');
  };
  const app = await copy('cart-shop/app.js', 'app.js');
  const input = JSON.parse(await copy('cart-shop/coupon.json', 'coupon.json'));
  await copy('cart-shop/index.html', 'index.html');
  await copy('serve.js', 'serve.js');
  const pkg = { name: 'buggps-demo', private: true, type: 'module', scripts: { dev: 'node serve.js . 5173' } };
  await writeNewFile(join(dir, 'package.json'), JSON.stringify(pkg, null, 2));
  await writeNewFile(join(dir, CONFIG_FILE), JSON.stringify({ serve }, null, 2));
  await writeNewFile(join(dir, '.gitignore'), '.buggps/\n');
  const identity = {
    GIT_AUTHOR_NAME: 'buggps-demo', GIT_COMMITTER_NAME: 'buggps-demo',
    GIT_AUTHOR_EMAIL: 'demo@buggps.invalid', GIT_COMMITTER_EMAIL: 'demo@buggps.invalid',
  };
  const local = (...args) => git(dir, ['-c', 'core.hooksPath=.git/no-hooks', ...args], { env: identity, timeout: 20_000 });
  try {
    await local('init', '-q');
    await local('add', '-f', '--', '.gitignore', 'app.js', 'coupon.json', 'index.html', 'serve.js', 'package.json', CONFIG_FILE);
    await local('commit', '--no-gpg-sign', '-q', '-m', 'BugGPS demo (seeded bugs)');
  } catch {
    throw new EnvBlockedError('Unable to initialize the demo repository.', 'Check Git, local permissions and free space, then choose a new directory.');
  }
  return { app, input };
}

async function fixSeededCoupon(dir, original) {
  const file = join(dir, 'app.js');
  const info = await lstat(file);
  const fixed = original.replace(/\/\/ SEEDED BUG 1: should call recompute\(\);[^\r\n]*\r?\n\s*renderCart\(\);/, 'recompute();');
  if (!info.isFile() || info.nlink !== 1 || original === fixed || await readFile(file, 'utf8') !== original) {
    throw new TestDefinitionError('The example source changed. Stopped before applying the sample fix.');
  }
  await writeFile(file, fixed);
}

export async function demo(target, options) {
  const dir = resolve(target);
  const port = options.run ? await freePort() : 5180;
  const serve = { command: ['node', 'serve.js', '.', String(port)], url: 'http://127.0.0.1:' + port + '/' };
  const { app, input } = await scaffold(dir, serve);
  if (!options.run) return { status: 'OK', dir };
  const env = await launchBrowser({ executablePath: options['browser-path'], headless: !options.headed });
  const caseId = 'coupon';
  const runs = options.runs;
  try {
    const locked = await lockCase(env.browser, env, dir, { ...input, serve }, { id: caseId, runs });
    if (!locked.caseId) return { dir, stage: 'lock', status: locked.status, reason: locked.reason, hint: locked.hint };
    if (locked.red.observed !== '$17.00') throw new TestDefinitionError('The example did not reproduce the coupon defect. No fix applied.');
    await fixSeededCoupon(dir, app);
    const attempt = await verifyCase(env.browser, env, dir, caseId, { runs, expectedLockSha256: hashLock(locked.lock) });
    const report = join(await evidenceDirectory(dir, 'reports', { create: true }), 'coupon.html');
    await writeNewFile(report, renderReport(await caseReport(dir, caseId), options.lang));
    const current = await projectStatus(dir, { caseId });
    return {
      status: attempt.verdict === 'VERIFIED' && !current.gate.passed ? 'NEEDS_REVIEW' : attempt.verdict,
      stage: 'verify', dir, caseId, before: locked.red.tally, after: attempt.check?.tally,
      expected: input.expectation.equals, observed: locked.red.observed,
      controlMatches: attempt.baselineControl?.matchesLockedFailure ?? false,
      currentVerified: current.gate.passed, reason: attempt.reason, report,
    };
  } finally { await env.browser.close().catch(() => {}); }
}

export function demoText(result, lang) {
  const { dir, status, expected, observed, report, controlMatches } = result;
  if (status === 'OK') return [
    'BugGPS demo ready: ' + dir,
    '1. cd "' + dir + '" and run npm run dev to record at http://127.0.0.1:5173/.',
    '2. Add Apple and Banana, apply SAVE10, remove Apple and set the expected total to $18.00.',
    '3. Or use the included steps with buggps lock --case coupon.json --id coupon.',
    '4. Edit the seeded bug in app.js, then run buggps verify --id coupon.',
    'The managed server uses its own port 5180.',
  ].join('\n');
  if (!report) return [status, result.reason, result.hint, dir].filter(Boolean).join('\n');
  return (lang === 'zh-CN' ? [
    'BugGPS · 示例项目 ' + dir, '删除苹果后显示 ' + observed + '，预期为 ' + expected + '。',
    '已应用示例修复。原代码独立复现' + (controlMatches ? '成功。' : '未确认。'),
    status + ' · 离线报告 ' + report,
  ] : [
    'BugGPS · Seeded project ' + dir, 'After removing Apple: ' + observed + ' instead of ' + expected + '.',
    'Sample fix applied. Independent baseline: ' + (controlMatches ? 'same failure' : 'unconfirmed'),
    status + ' · Offline report ' + report,
  ]).join('\n');
}

#!/usr/bin/env node
// BugGPS CLI: the same core functions the DSH tools call, plus `demo` (a ready-to-run seeded
// project) and `doctor` (environment check).
import { parseCommandLine, requireOption, UsageError } from '../src/cli/options.js';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { evidenceDirectory, writeNewFile } from '../src/core/evidence-store.js';
import { randomUUID } from 'node:crypto';
import { launchBrowser } from '../src/core/browser.js';
import { startRecording } from '../src/core/recorder.js';
import { reproduce } from '../src/core/reproduce.js';
import { minimize } from '../src/core/minimize.js';
import { hashLock, loadCase, lockCase, normalizeServe, verifyCase } from '../src/core/caselock.js';
import { checkReplayInputs, childEnvironment } from '../src/core/secrets.js';
import { originLabel, reachable, serverStatus } from '../src/core/probe.js';
import { caseReport, reportText } from '../src/core/report.js';
import { projectStatus, statusText } from '../src/core/status.js';
import { inspectCase, inspectionText } from '../src/core/inspect.js';
import { validateCase } from '../src/core/oracle.js';
import { parseCaseText } from '../src/core/case-input.js';
import { EnvBlockedError, TestDefinitionError } from '../src/core/errors.js';
import { CONFIG_FILE, readProjectConfig, applyProjectConfig } from '../src/core/config.js';
import { killTree } from '../src/core/devserver.js';

const packageInfo = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const packageIdentity = { name: packageInfo.name, version: packageInfo.version };

const USAGE = `buggps <command> [options]

  demo       [dir]                                                  seeded example project (git repo + ${CONFIG_FILE})
  doctor     [--repo .] [--url <dev server>]                        check node, git, browser, pnpm, dsh, serve config
  report     --id <caseId> [--repo .] [--limit 10] [--json]        historical evidence, no replay or git
             [--out report.html] [--lang en|zh-CN]                  offline HTML export
  status     [--repo .] [--id <caseId>] [--require-verified]        check saved evidence against the current tree
  inspect    --case <case.json> [--repo .] [--json]               offline checks, service and input requirements
  record     --url <dev server> [--start /path] [--out case.json]   headed recording with toolbar
  reproduce  --url <url> --case <case.json> [--runs 3]
  minimize   --url <url> --case <case.json> [--out min.json] [--strategy units|ddmin] [--max-trials 80]
  lock       --case <case.json> [--repo .] [--id id] [--serve "<cmd>" --serve-url <url> | --url <url>]
  verify     --id <caseId> [--repo .] [--url <url>]                 RED->GREEN check on current code

  lock/verify start the app themselves when a serve command is given (or in ${CONFIG_FILE});
  only then can verify say VERIFIED. With --url alone a pass is PASSED_UNBOUND.

  common: --json  --browser-path <chrome/edge exe>  --headed  --version`;

let o = { json: process.argv.slice(2).includes('--json') };
let cmd;
const need = (k) => requireOption(o, k);
const print = (human, data) => console.log(o.json ? JSON.stringify(data, null, 2) : human);

let env;
let preparedCase;
let preparedConfig;
let trustedServe;
let expectedLockSha256;
try {
  const { positionals, values } = parseCommandLine(process.argv.slice(2));
  o = values;
  cmd = positionals[0];
  if (o.version) { console.log(o.json ? JSON.stringify(packageIdentity) : packageIdentity.version); process.exit(0); }
  if (o.help) { console.log(USAGE); process.exit(0); }
  if (cmd === 'demo') process.exitCode = await demo(positionals[1] ?? 'buggps-demo');
  else if (cmd === 'doctor') process.exitCode = await doctor();
  else if (cmd === 'report') {
    const result = await caseReport(resolve(o.repo), o.id, { limit: o.limit });
    let message = reportText(result);
    if (o.out) {
      const { renderReport } = await import('../src/cli/report-html.js');
      const output = resolve(o.out);
      await mkdir(dirname(output), { recursive: true });
      await writeNewFile(output, renderReport(result, o.lang));
      message += '\nOffline report saved: ' + output;
    }
    print(message, result);
    process.exitCode = 0;
  }
  else if (cmd === 'status') {
    const result = await projectStatus(resolve(o.repo), { caseId: o.id });
    print(statusText(result), result);
    process.exitCode = o['require-verified'] && !result.gate.passed ? 1 : 0;
  }
  else if (cmd === 'inspect') {
    const input = await loadCaseFile();
    const repo = resolve(o.repo);
    const config = await readProjectConfig(repo);
    const result = inspectCase(input, config, { serve: await serveFor(repo, config) });
    print(inspectionText(result), result);
    process.exitCode = result.status === 'VALID' ? 0 : 4;
  }
  else {
    if (['record', 'minimize'].includes(cmd) && o.out !== undefined && (!o.out.trim() || existsSync(resolve(o.out)))) {
      throw new TestDefinitionError('Choose an unused --out path. Existing files are preserved.');
    }
    if (['lock', 'reproduce', 'minimize'].includes(cmd)) {
      const input = await loadCaseFile();
      preparedConfig = await readProjectConfig(resolve(o.repo));
      preparedCase = applyProjectConfig(input, preparedConfig);
      validateCase(preparedCase);
      checkReplayInputs(preparedCase);
    }
    if (cmd === 'lock') {
      trustedServe = await serveFor(resolve(o.repo), preparedConfig);
      if (!trustedServe) need('url');
    }
    if (cmd === 'verify') {
      let prior;
      try { prior = await loadCase(resolve(o.repo), o.id); }
      catch { throw new TestDefinitionError('Cannot read the locked case. Check --id, --repo and the saved case and lock files.'); }
      expectedLockSha256 = hashLock(prior.lock);
      if (!prior.body?.serve) need('url');
    }
    env = await launchBrowser({ executablePath: o['browser-path'], headless: !(cmd === 'record' || o.headed) });
    process.exitCode = await run();
  }
} catch (err) {
  if (err instanceof UsageError) {
    if (o.json) print('', { status: 'USAGE_ERROR', reason: err.message });
    else console.error(err.message + '\n\n' + USAGE);
    process.exitCode = 64;
  }
  else if (err instanceof EnvBlockedError) { print(`ENV_BLOCKED: ${err.message}\nnext: ${err.hint}`, { status: 'ENV_BLOCKED', reason: err.message, hint: err.hint }); process.exitCode = 4; }
  else if (err instanceof TestDefinitionError) { print(`TEST_INVALID: ${err.message}`, { status: 'TEST_INVALID', reason: err.message }); process.exitCode = 3; }
  else if (['ENOSPC', 'EACCES', 'EPERM', 'ENOTDIR', 'EISDIR', 'EROFS'].includes(err.code)) {
    const reason = 'Cannot access local files (' + err.code + ').';
    const hint = 'Check the project and output directories, permissions and free disk space.';
    print('ENV_BLOCKED: ' + reason + ' ' + hint, { status: 'ENV_BLOCKED', reason, hint });
    process.exitCode = 4;
  }
  else throw err;
} finally {
  await env?.browser.close().catch(() => {});
}

async function loadCaseFile() {
  const file = need('case');
  let text;
  try { text = await readFile(file, 'utf8'); }
  catch { throw new TestDefinitionError('Cannot read case file; check the path and permissions.'); }
  return parseCaseText(text);
}

async function serveFor(repo, config) {
  if (o.serve) return normalizeServe({ command: o.serve, url: need('serve-url') });
  return (config ?? await readProjectConfig(repo)).serve;
}

async function run() {
  switch (cmd) {
    case 'record': {
      const baseUrl = need('url');
      const rec = await startRecording(env.browser, { baseUrl, startPath: o.start, toolbar: true });
      console.error('Recording. Use the toolbar (bottom right) to set the expectation, then press stop.');
      const how = await rec.finished;
      const steps = await rec.stop();
      const out = o.out ? resolve(o.out) : join(await evidenceDirectory(resolve(o.repo), 'drafts', { create: true }), 'case-' + randomUUID() + '.json');
      const { expectation, also, browser, captureIssues, captureVersion, capturedChecks } = rec.result;
      const body = { schema: 'buggps.draft/v1', source: 'recorded', captureVersion, capturedChecks, baseUrl, steps, expectation, ...(also.length ? { also } : {}), ...(captureIssues.length ? { captureIssues } : {}), browser, expectedFrom: rec.result.expectedFrom, recordedAt: new Date().toISOString(), endedBy: how };
      await mkdir(dirname(out), { recursive: true });
      await writeNewFile(out, JSON.stringify(body, null, 2));
      if (captureIssues.length) {
        print(`TEST_INVALID: recording is incomplete -> ${out}\n${captureIssues.map((issue) => issue.message).join('\n')}`, { status: 'TEST_INVALID', file: out, captureIssues });
        return 3;
      }
      const warn = body.expectation ? '' : '\nWARNING: no expectation set; add one before reproduce/lock.';
      print(`recorded ${steps.length} steps -> ${out}${warn}`, { status: 'RECORDED', steps: steps.length, file: out, expectation: body.expectation, also });
      return body.expectation ? 0 : 2;
    }
    case 'reproduce': {
      const c = preparedCase;
      const r = await reproduce(env.browser, c, { baseUrl: need('url'), runs: o.runs });
      print(`${r.status} ${JSON.stringify(r.tally)} observed=${JSON.stringify(r.observed)}${r.reason ? ` reason=${r.reason} (step ${r.stepIndex})` : ''} ${r.durationMs}ms`, r);
      return r.status === 'REPRODUCED' ? 0 : 1;
    }
    case 'minimize': {
      const c = preparedCase;
      const baseUrl = need('url');
      const red = await reproduce(env.browser, c, { baseUrl, runs: o.runs });
      if (red.status !== 'REPRODUCED') { print(`cannot minimize: ${red.status}`, red); return 1; }
      const m = await minimize(env.browser, c, { baseUrl, signature: red.signature, strategy: o.strategy, maxTrials: o['max-trials'] });
      if (o.out) {
        const output = resolve(o.out);
        await mkdir(dirname(output), { recursive: true });
        await writeNewFile(output, JSON.stringify({ ...m.testCase, minimizedFrom: o.case }, null, 2));
      }
      print(`${m.status} confirmed=${m.confirmed} ${m.originalSteps} -> ${m.minimizedSteps} steps, ${m.stats.trials} trials, ${m.stats.durationMs}ms, model calls 0`, m);
      return m.confirmed ? 0 : 1;
    }
    case 'lock': {
      const repo = resolve(o.repo);
      const c = preparedCase;
      const serve = trustedServe;
      const r = await lockCase(env.browser, env, repo, { ...c, ...(serve ? { serve } : {}) }, { baseUrl: o.url, runs: o.runs, ...(o.id ? { id: o.id } : {}) });
      print(r.caseId ? `LOCKED ${r.caseId} (${r.lock.binding}; RED ${JSON.stringify(r.red.tally)}, observed ${JSON.stringify(r.red.observed)})` : `not locked: ${r.status}${r.reason ? ` (${r.reason})` : ''}`, r);
      return r.caseId ? 0 : 1;
    }
    case 'verify': {
      const r = await verifyCase(env.browser, env, resolve(o.repo), need('id'), { baseUrl: o.url, runs: o.runs, expectedLockSha256 });
      const why = r.reviewReasons ? ` (${r.reviewReasons.join(', ')})` : '';
      print(`${r.verdict}${why}${r.check ? ` ${JSON.stringify(r.check.tally)} observed=${JSON.stringify(r.check.observed)}` : ''}${r.check?.reason ? `\nreason: ${r.check.reason}` : ''}${r.patch ? `\n${r.patch.stat}` : ''}`, r);
      return r.verdict === 'VERIFIED' ? 0 : 1;
    }
    default:
      console.error(USAGE);
      return 64;
  }
}

/** Seeded example as its own git repo, with a serve command so verify can say VERIFIED. */
async function demo(target) {
  const dir = resolve(target);
  if (existsSync(dir)) { console.error(`${dir} already exists; pass another directory`); return 64; }
  const examples = fileURLToPath(new URL('../examples/', import.meta.url));
  await cp(join(examples, 'cart-shop'), dir, { recursive: true });
  await cp(join(examples, 'serve.js'), join(dir, 'serve.js'));
  await writeFile(join(dir, 'package.json'), JSON.stringify({ name: 'buggps-demo', private: true, type: 'module', scripts: { dev: 'node serve.js . 5173' } }, null, 2));
  await writeFile(join(dir, CONFIG_FILE), JSON.stringify({ serve: { command: ['node', 'serve.js', '.', '5180'], url: 'http://127.0.0.1:5180/' } }, null, 2));
  await writeFile(join(dir, '.gitignore'), '.buggps/\n');
  const git = (...args) => execFileSync('git', args, { cwd: dir, env: childEnvironment(process.env), stdio: 'pipe' });
  git('init', '-q');
  git('add', '-A');
  // The demo commit is local scaffolding; fall back to a neutral identity if none is configured.
  try { git('commit', '-q', '-m', 'BugGPS demo (seeded bugs)'); } catch { git('-c', 'user.name=buggps-demo', '-c', 'user.email=demo@buggps.invalid', 'commit', '-q', '-m', 'BugGPS demo (seeded bugs)'); }
  print(`BugGPS demo ready: ${dir}

  1. cd "${dir}" && npm run dev        (app for recording at http://127.0.0.1:5173/)
  2. In DSH, from that folder:  用 BugGPS 修这个 bug：删掉购物车里的商品后，优惠没有重新计算。dev server 在 http://127.0.0.1:5173/
     The agent opens a browser for you: add Apple and Banana, apply coupon SAVE10, remove Apple,
     click 预期文本 on the total and type $18.00, then press stop.
  3. BugGPS locks the case and verifies fixes on its own server (port 5180, from ${CONFIG_FILE}).

  The example contains deliberately planted bugs (marked SEEDED BUG in app.js).`, { status: 'OK', dir });
  return 0;
}

async function doctor() {
  const repo = resolve(o.repo);
  const checks = [];
  const add = (name, ok, detail) => checks.push({ name, ok, detail });
  add('BugGPS', true, `${packageIdentity.name}@${packageIdentity.version}`);
  add('node >= 20', Number(process.versions.node.split('.')[0]) >= 20, process.version);
  const gitV = await probeTool('git', ['--version']);
  const gitFound = gitV.ok && /^git version \d/.test(gitV.text);
  add('git', gitFound, gitFound ? gitV.text : gitV.reason ?? 'unrecognized version output');
  const repositoryProbe = gitFound ? await probeTool('git', ['rev-parse', '--is-inside-work-tree'], repo) : null;
  const inRepo = repositoryProbe?.ok && repositoryProbe.text === 'true';
  add(`project is a git repository (${repo})`, Boolean(inRepo), inRepo ? 'yes' : 'BugGPS snapshots the working tree with git');
  try { const b = await launchBrowser({ executablePath: o['browser-path'] }); add('browser (system Edge/Chrome)', true, `${b.channel} ${b.version}`); await b.browser.close(); } catch (err) { add('browser (system Edge/Chrome)', false, err.message); }
  const pnpm = await probeTool('pnpm', ['--version']);
  const pnpmVersion = exactVersion(pnpm.text);
  add('pnpm >= 10 (dsh plugin add needs it)', pnpm.ok && Boolean(pnpmVersion) && Number(pnpmVersion.split('.')[0]) >= 10, pnpmVersion ?? pnpm.reason ?? 'unrecognized version output');
  const dsh = await probeTool('dsh', ['--version']);
  const dshVersion = exactVersion(dsh.text);
  const compatible = dsh.ok && dshVersion === packageInfo.engines.dsh;
  add(`dsh (required: ${packageInfo.engines.dsh})`, compatible, dshVersion ? `${dshVersion}${compatible ? '' : `; use DSH ${packageInfo.engines.dsh}`}` : dsh.reason ?? 'unrecognized version output');
  let serve;
  try { serve = await serveFor(repo); add(`serve command (${CONFIG_FILE})`, Boolean(serve), serve ? 'configured for ' + originLabel(serve.url) : 'none: verify can say at most PASSED_UNBOUND'); } catch (err) { add(`serve command (${CONFIG_FILE})`, false, err.message); }
  if (serve) {
    const busy = (await serverStatus(serve.url, 1000)) !== null;
    add('serve port is free', !busy, (busy ? 'something already answers at ' : '') + originLabel(serve.url));
  }
  if (o.url) add('dev server for recording', await reachable(o.url, 3000), originLabel(o.url));
  print(checks.map((c) => `${c.ok ? 'ok  ' : 'FAIL'}  ${c.name}: ${c.detail}`).join('\n'), { status: checks.every((c) => c.ok) ? 'OK' : 'PROBLEMS', package: packageIdentity, checks });
  return checks.every((c) => c.ok) ? 0 : 1;
}

function exactVersion(text) {
  return /^v?((?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?)(?:\+[0-9A-Za-z.-]+)?$/.exec(text ?? '')?.[1] ?? null;
}

function probeTool(bin, args, cwd) {
  return new Promise((resolve) => {
    // Only the fixed doctor commands reach this function. Windows resolves their .cmd shims.
    const child = spawn(bin, args, { cwd, env: childEnvironment(process.env), windowsHide: true, shell: process.platform === 'win32', detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = ''; let stderr = ''; let bytes = 0; let done = false; let stopping = false; let timer;
    const finish = (result) => { if (done) return; done = true; clearTimeout(timer); resolve(result); };
    const stop = async (reason) => {
      if (done || stopping) return;
      stopping = true;
      try { await killTree(child); } catch { reason += '; cleanup failed'; }
      if (child.exitCode === null && child.signalCode === null) reason += '; process exit was not confirmed';
      finish({ ok: false, reason });
    };
    const collect = (chunk, target) => {
      if (done || stopping) return;
      bytes += chunk.length;
      if (bytes > 64 * 1024) { void stop('version output exceeded 64 KiB'); return; }
      if (target === 'stdout') stdout += chunk.toString(); else stderr += chunk.toString();
    };
    child.stdout.on('data', (chunk) => collect(chunk, 'stdout'));
    child.stderr.on('data', (chunk) => collect(chunk, 'stderr'));
    child.once('error', () => finish({ ok: false, reason: 'command unavailable; check PATH and the project directory' }));
    child.once('close', (code) => {
      if (done || stopping) return;
      const text = (stdout || stderr).trim().split(/\r?\n/)[0].replace(/\u001b\[[0-9;]*m/g, '').slice(0, 240);
      finish(code === 0 && text ? { ok: true, text } : { ok: false, reason: code === 0 ? 'no version output' : `command exited with code ${code}` });
    });
    timer = setTimeout(() => void stop('timed out after 10000 ms'), 10000);
  });
}

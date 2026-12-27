#!/usr/bin/env node
// BugGPS CLI: the same core functions the DSH tools call, plus `demo` (a ready-to-run seeded
// project) and `doctor` (environment check).
import { parseCommandLine, requireOption, UsageError } from '../src/cli/options.js';
import { existsSync } from 'node:fs';
import { mkdir, readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { evidenceDirectory, writeNewFile } from '../src/core/evidence-store.js';
import { randomUUID } from 'node:crypto';
import { launchBrowser } from '../src/core/browser.js';
import { startRecording } from '../src/core/recorder.js';
import { reproduce } from '../src/core/reproduce.js';
import { minimize } from '../src/core/minimize.js';
import { hashLock, loadCase, lockCase, normalizeServe, verifyCase } from '../src/core/caselock.js';
import { checkReplayInputs } from '../src/core/secrets.js';
import { caseReport, reportText } from '../src/core/report.js';
import { projectStatus, statusText } from '../src/core/status.js';
import { inspectCase, inspectionText } from '../src/core/inspect.js';
import { validateCase } from '../src/core/oracle.js';
import { parseCaseText } from '../src/core/case-input.js';
import { EnvBlockedError, TestDefinitionError } from '../src/core/errors.js';
import { CONFIG_FILE, readProjectConfig, applyProjectConfig } from '../src/core/config.js';

const packageInfo = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const packageIdentity = { name: packageInfo.name, version: packageInfo.version };

const USAGE = `buggps <command> [options]

  demo       [dir] [--run] [--lang en|zh-CN] [--runs 3]              seeded example project (git repo + ${CONFIG_FILE})
  doctor     [--repo .] [--url <dev server>] [--standalone]         check browser and repo, optional DSH checks
  report     --id <caseId> [--repo .] [--limit 10] [--json]        historical evidence, no replay or git
             [--out report.html] [--lang en|zh-CN]                  offline HTML export
  status     [--repo .] [--id <caseId>] [--require-verified]        check saved evidence against the current tree
             [--attention] [--lang en|zh-CN]                        focus on unresolved cases in terminal output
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
  if (cmd === 'demo') {
    const { demo, demoText } = await import('../src/cli/demo.js');
    const result = await demo(positionals[1] ?? 'buggps-demo', o);
    print(demoText(result, o.lang), result);
    process.exitCode = ['OK', 'VERIFIED'].includes(result.status) ? 0 : result.status === 'ENV_BLOCKED' ? 4 : 1;
  }
  else if (cmd === 'doctor') {
    const { doctor, doctorText } = await import('../src/cli/doctor.js');
    const result = await doctor(o, packageIdentity, packageInfo.engines.dsh, serveFor);
    print(doctorText(result), result);
    process.exitCode = result.status === 'OK' ? 0 : 1;
  }
  else if (cmd === 'report') {
    const result = await caseReport(resolve(o.repo), o.id, { limit: o.limit });
    let message = reportText(result, o.lang);
    if (o.out) {
      const { renderReport } = await import('../src/cli/report-html.js');
      const output = resolve(o.out);
      await mkdir(dirname(output), { recursive: true });
      await writeNewFile(output, renderReport(result, o.lang));
      message += (o.lang === 'zh-CN' ? '\n离线报告已保存至 ' : '\nOffline report saved: ') + output;
    }
    print(message, result);
    process.exitCode = 0;
  }
  else if (cmd === 'status') {
    const result = await projectStatus(resolve(o.repo), { caseId: o.id });
    print(statusText(result, o), result);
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

import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { CONFIG_FILE } from '../core/config.js';
import { killTree } from '../core/devserver.js';
import { launchBrowser } from '../core/browser.js';
import { originLabel, reachable, serverStatus } from '../core/probe.js';
import { childEnvironment } from '../core/secrets.js';

export async function doctor(options, identity, dshRange, serveFor) {
  const repo = resolve(options.repo);
  const checks = [];
  const standalone = Boolean(options.standalone);
  const add = (name, ok, detail, required = true) => checks.push({ name, ok, detail, required });
  const nodeOk = Number(process.versions.node.split('.')[0]) >= 20;
  add('BugGPS', true, identity.name + '@' + identity.version);
  add('node >= 20', nodeOk, process.version);
  const git = await probeTool('git', ['--version']);
  const found = git.ok && /^git version \d/.test(git.text);
  add('git', found, found ? git.text : git.reason ?? 'unrecognized version output', !standalone);
  const project = found && await probeTool('git', ['rev-parse', '--is-inside-work-tree'], repo);
  const inRepo = Boolean(project?.ok && project.text === 'true');
  add('project is a git repository (' + repo + ')', inRepo, inRepo ? 'yes' : 'Required to snapshot code for lock and verify', !standalone);
  let browserOk = false;
  try {
    const env = await launchBrowser({ executablePath: options['browser-path'] });
    await env.browser.close();
    browserOk = true;
    add('browser (system Edge/Chrome)', true, env.channel + ' ' + env.version);
  } catch (err) { add('browser (system Edge/Chrome)', false, err.message); }
  if (!standalone) {
    const pnpm = await probeTool('pnpm', ['--version']);
    const pnpmVersion = exactVersion(pnpm.text);
    add('pnpm >= 10 (dsh plugin add needs it)', pnpm.ok && Boolean(pnpmVersion) && Number(pnpmVersion.split('.')[0]) >= 10, pnpmVersion ?? pnpm.reason ?? 'unrecognized version output');
    const dsh = await probeTool('dsh', ['--version']);
    const dshVersion = exactVersion(dsh.text);
    const compatible = dsh.ok && dshRange.split(' || ').includes(dshVersion);
    add('dsh (required: ' + dshRange + ')', compatible, dshVersion ? dshVersion + (compatible ? '' : '. Use DSH ' + dshRange) : dsh.reason ?? 'unrecognized version output');
  }
  let serve;
  let configOk = true;
  try {
    serve = await serveFor(repo);
    add('serve command (' + CONFIG_FILE + ')', Boolean(serve), serve ? 'configured for ' + originLabel(serve.url) : 'none. Managed verification requires a local service.', !standalone);
  } catch (err) {
    configOk = false;
    add('serve command (' + CONFIG_FILE + ')', false, err.message);
  }
  let busy = false;
  if (serve) {
    busy = (await serverStatus(serve.url, 1000)) !== null;
    add('serve port is free', !busy, (busy ? 'something already answers at ' : '') + originLabel(serve.url));
  }
  const external = !options.url || await reachable(options.url, 3000);
  if (options.url) add('dev server for recording', external, originLabel(options.url));
  const canReplay = nodeOk && browserOk && configOk;
  return {
    status: checks.every(c => c.ok || !c.required) ? 'OK' : 'PROBLEMS',
    mode: standalone ? 'standalone' : 'plugin', package: identity,
    capabilities: { externalReplay: canReplay && external, managedVerify: Boolean(canReplay && inRepo && serve && !busy) },
    checks,
  };
}

export function doctorText(result) {
  const lines = result.checks.map(c => (c.ok ? 'ok  ' : c.required ? 'FAIL' : 'info') + '  ' + c.name + ': ' + c.detail);
  if (result.mode === 'standalone') {
    const ready = ok => ok ? 'ready' : 'check prerequisites';
    lines.push('External replay: ' + ready(result.capabilities.externalReplay), 'Managed verification: ' + ready(result.capabilities.managedVerify));
    lines.push('Prerequisites only. No case was run or verified.');
  }
  return lines.join('\n');
}

function exactVersion(text) {
  return /^v?((?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?)(?:\+[0-9A-Za-z.-]+)?$/.exec(text ?? '')?.[1] ?? null;
}

function probeTool(bin, args, cwd) {
  return new Promise((resolve) => {
    // Only the fixed doctor commands reach this function. Windows resolves their .cmd shims.
    const child = spawn(bin, args, { cwd, env: childEnvironment(process.env), windowsHide: true, shell: process.platform === 'win32' && bin !== 'git', detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'] });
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

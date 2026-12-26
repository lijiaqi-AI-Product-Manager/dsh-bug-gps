// Content-addresses the working tree (tracked, modified and untracked-but-not-ignored files)
// as a git tree SHA, using a throwaway index so the user's index and worktree stay untouched.
import { childEnvironment } from './secrets.js';
import { execFile } from 'node:child_process';
import { copyFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

// Filter before adding files, so run artifacts never enter the object database.
const excluded = (file) => /(?:^|\/)\.buggps(?:\/|$)/i.test(file)
  || /(?:^|\/)vite\.config\.[^/]*\.timestamp-[^/]*\.mjs$/.test(file);
const nulList = (files) => Buffer.from(files.join('\0') + '\0');

export function git(cwd, args, { env, input, encoding = 'utf8', maxBuffer = 64 * 1024 * 1024, timeout = 0 } = {}) {
  return new Promise((ok, fail) => {
    const child = execFile('git', args, { cwd, env: childEnvironment(process.env, env), encoding, maxBuffer, timeout, windowsHide: true }, (err, stdout, stderr) => {
      if (err) { err.stderr = stderr; fail(err); } else ok(stdout);
    });
    child.stdin.on('error', fail);
    child.stdin.end(input);
  });
}

/** Bounded diagnostics only; failure to inspect changes never means no changes. */
export async function describeTreeChanges(repoDir, before, after) {
  try {
    const output = await git(repoDir, ['diff', '--no-ext-diff', '--name-only', '-z', before, after, '--'], { maxBuffer: 256 * 1024, timeout: 2000 });
    const files = output.split('\0').filter(Boolean);
    return { before, after, availability: 'available', files: files.slice(0, 50), total: files.length, truncated: files.length > 50 };
  } catch (error) {
    return { before, after, availability: 'unavailable', files: null, total: null, truncated: null, error: String(error.code ?? error.name ?? 'UNKNOWN') };
  }
}

export async function repositoryRoot(repoDir) {
  return (await git(repoDir, ['rev-parse', '--show-toplevel'])).replace(/\r?\n$/, '');
}

export async function snapshotTree(repoDir) {
  const root = await repositoryRoot(repoDir);
  const dir = await mkdtemp(join(tmpdir(), 'buggps-idx-'));
  const env = { GIT_INDEX_FILE: join(dir, 'index') };
  try {
    // Copy the current index so staged tracked files remain tracked even if ignored.
    // Reading the source index never refreshes or rewrites the user's staging area.
    const index = (await git(root, ['rev-parse', '--git-path', 'index'])).trimEnd();
    try { await copyFile(resolve(root, index), env.GIT_INDEX_FILE); } catch (err) {
      if (err.code !== 'ENOENT') throw err;
      await git(root, ['read-tree', '--empty'], { env });
    }
    const [tracked, untracked] = await Promise.all([
      git(root, ['ls-files', '--cached', '-z'], { env }),
      git(root, ['ls-files', '--others', '--exclude-standard', '-z'], { env }),
    ]);
    const trackedNames = [...new Set(tracked.split('\0').filter(Boolean))];
    const names = [...new Set([...trackedNames, ...untracked.split('\0').filter(Boolean)])];
    const removed = names.filter(excluded);
    const included = names.filter((file) => !excluded(file));
    if (removed.length) await git(root, ['update-index', '--force-remove', '-z', '--stdin'], { env, input: nulList(removed) });
    const refresh = trackedNames.filter((file) => !excluded(file));
    if (refresh.length) await git(root, ['update-index', '--no-assume-unchanged', '--no-fsmonitor-valid', '-z', '--stdin'], { env, input: nulList(refresh) });
    // Literal NUL-delimited paths preserve whitespace and pathspec-looking filenames,
    // and avoid both command-line size limits and explicit ignored-directory errors.
    if (included.length) await git(root, ['--literal-pathspecs', 'add', '-A', '--pathspec-from-file=-', '--pathspec-file-nul'], { env, input: nulList(included) });
    return (await git(root, ['write-tree'], { env })).trim();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

// A user's pager, external display driver or local path prefixes must not
// change the artifact. Never decode text hunks: Git accepts non-UTF8 bytes.
const diffOptions = ['diff', '--no-color', '--no-ext-diff', '--no-textconv', '--src-prefix=a/', '--dst-prefix=b/', '--no-relative'];

/** Raw patch bytes. Git fails the operation if the buffer limit is exceeded. */
export async function diffTrees(repoDir, fromTree, toTree) {
  return git(repoDir, [...diffOptions, '--binary', '--full-index', fromTree, toTree, '--'], { encoding: 'buffer' });
}

export async function diffStat(repoDir, fromTree, toTree) {
  return (await git(repoDir, [...diffOptions, '--stat', fromTree, toTree, '--'])).trim();
}

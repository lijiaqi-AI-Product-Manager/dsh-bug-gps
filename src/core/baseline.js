import { createHash } from 'node:crypto';
import { lstat, mkdtemp, readFile, readdir, realpath, rm, symlink, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { git, repositoryRoot } from './snapshot.js';
import { EnvBlockedError } from './errors.js';

const checkSignal = (signal) => { signal?.throwIfAborted(); };

async function relocated(argv, repoDir, source, root, subdir) {
  // Windows may spell TEMP with an 8.3 alias while Git and Node report
  // long paths. Match the caller's spelling at each verified workspace
  // ancestor, including paths to files deleted by the candidate.
  const mappings = [];
  let caller = resolve(repoDir);
  let canonical = join(source, subdir);
  let destination = join(root, subdir);
  while (relative(caller, canonical) !== '') {
    if (relative(await realpath(caller), canonical) !== '') break;
    mappings.push([caller, destination]);
    if (canonical === source || dirname(caller) === caller) break;
    caller = dirname(caller);
    canonical = dirname(canonical);
    destination = dirname(destination);
  }
  mappings.push([source, root]);
  return argv.map((arg) => {
    if (!isAbsolute(arg)) return arg;
    for (const [from, to] of mappings) {
      const rel = relative(from, arg);
      if (rel !== '..' && !rel.startsWith('..' + sep) && !isAbsolute(rel)) return join(to, rel);
    }
    return arg;
  });
}

/** Runs a baseline snapshot without replacing candidate files or the user's index. */
export async function withBaseline(repoDir, tree, serve, run, { signal } = {}) {
  checkSignal(signal);
  const source = await realpath(await repositoryRoot(repoDir));
  const app = await realpath(repoDir);
  const subdir = relative(source, app);
  if (subdir === '..' || subdir.startsWith('..' + sep) || isAbsolute(subdir)) {
    throw new EnvBlockedError('application directory is outside the repository', 'Open a directory inside the project.');
  }
  // Align the application cwd with Node's canonical module paths, including Windows TEMP aliases.
  const container = await realpath(await mkdtemp(join(tmpdir(), 'buggps-baseline-')));
  const root = join(container, 'worktree');
  const links = [];
  const runtimeInputs = [];
  let registered = false;
  try {
    const commit = (await git(repoDir, ['-c', 'user.name=BugGPS', '-c', 'user.email=baseline@buggps.invalid', '-c', 'commit.gpgSign=false', 'commit-tree', tree, '-m', 'BugGPS verification baseline'])).trim();
    checkSignal(signal);
    await git(repoDir, ['worktree', 'add', '--detach', root, commit]);
    registered = true;
    checkSignal(signal);
    // Preserve the actual application directory in monorepos. Do not create
    // missing packages or traverse a symlink from an older checkout.
    const trail = [''];
    if (subdir) {
      for (const segment of subdir.split(sep)) {
        const part = join(trail.at(-1), segment);
        const directory = await lstat(join(root, part)).catch(e => { if (e.code !== 'ENOENT') throw e; });
        if (!directory?.isDirectory()) throw new EnvBlockedError('baseline application directory is missing or linked', 'Verify from the same application directory used for locking.');
        trail.push(part);
      }
    }
    const project = join(root, subdir);
    const pathLabel = file => relative(root, file).split(sep).join('/');
    const exists = file => lstat(file).then(() => true, err => { if (err.code === 'ENOENT') return false; throw err; });
    // A workspace may use both hoisted and package-local dependencies.
    // Keep these shared inputs visible in the verification record.
    for (const part of trail) {
      checkSignal(signal);
      const modules = join(source, part, 'node_modules');
      const link = join(root, part, 'node_modules');
      if (await exists(modules) && !(await exists(link))) {
        await symlink(await realpath(modules), link, process.platform === 'win32' ? 'junction' : 'dir');
        links.push(link);
        runtimeInputs.push({ path: pathLabel(link), mode: 'shared-dependencies' });
      }
    }
    // Only the requested application's environment files are eligible.
    for (const entry of await readdir(repoDir, { withFileTypes: true })) {
      if (!entry.isFile() || !/^\.env(?:\.|$)/.test(entry.name) || await exists(join(project, entry.name))) continue;
      const input = join(app, entry.name);
      const stat = await lstat(input);
      if (stat.size > 1024 * 1024) throw new EnvBlockedError('baseline environment input exceeds 1 MiB', 'Use a small explicit development environment file.');
      const bytes = await readFile(input);
      await writeFile(join(project, entry.name), bytes, { flag: 'wx', mode: 0o600 });
      runtimeInputs.push({ path: pathLabel(join(project, entry.name)), mode: 'copied-environment', sha256: createHash('sha256').update(bytes).digest('hex') });
    }
    checkSignal(signal);
    const command = await relocated(serve.command, repoDir, source, root, subdir);
    checkSignal(signal);
    const result = await run(project, { ...serve, command });
    return { result, runtimeInputs };
  } finally {
    // Unlink owned junctions before removing the worktree; dependency targets remain intact.
    for (const link of links) {
      const stat = await lstat(link).catch((err) => { if (err.code === 'ENOENT') return null; throw err; });
      if (stat?.isSymbolicLink()) await unlink(link);
    }
    if (registered) {
      const actual = await realpath(root);
      if (dirname(actual) !== await realpath(container) || basename(actual) !== 'worktree') throw new EnvBlockedError('baseline worktree path changed during execution', 'Inspect the owned baseline directory before removing it.');
      await git(repoDir, ['worktree', 'remove', '--force', root]);
    }
    const actual = await realpath(container);
    if (dirname(actual) !== await realpath(tmpdir()) || !basename(actual).startsWith('buggps-baseline-')) throw new Error('Unexpected baseline cleanup path');
    await rm(actual, { recursive: true, force: true });
  }
}

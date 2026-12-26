import { stat } from 'node:fs/promises';
import { basename, delimiter, dirname, extname, isAbsolute, join, resolve } from 'node:path';
import { EnvBlockedError } from './errors.js';

const regular = file => stat(file).then(s => s.isFile(), () => false);

// Match Windows launchers by file identity, without invoking a shell. A relative
// command path is resolved against the service's cwd, including in a baseline.
async function windowsExecutable(command, env) {
  const path = Object.entries(env).find(([k]) => k.toUpperCase() === 'PATH')?.[1] ?? '';
  const locations = isAbsolute(command) ? [command] : path.split(delimiter)
    .map(p => p.replace(/^"|"$/g, '')).filter(p => isAbsolute(p)).map(dir => join(dir, command));
  for (const base of locations) {
    const extensions = /\.(?:exe|com|cmd|bat)$/i.test(base) ? [''] : ['.exe', '.com', '.cmd', '.bat'];
    for (const suffix of extensions) if (await regular(base + suffix)) return base + suffix;
  }
  throw new Error('Executable not found');
}

export async function localCommand(argv, cwd, env, signal) {
  if (process.platform !== 'win32') return argv[0] === 'node' ? [process.execPath, ...argv.slice(1)] : argv;
  return hostCommand(argv, cwd, { resolveExecutable: windowsExecutable }, env, signal);
}

/** Resolve executable identity before passing literal argv to the host provider. */
export async function hostCommand(argv, cwd, subprocess, env, signal) {
  const [requested, ...args] = argv;
  let executable;
  try {
    const command = requested === 'node' ? process.execPath
      : !isAbsolute(requested) && /[\\/]/.test(requested) ? resolve(cwd, requested) : requested;
    executable = await subprocess.resolveExecutable(command, env, signal);
  } catch (err) {
    if (signal?.aborted) throw err;
    throw new EnvBlockedError('cannot resolve the configured server executable', 'Check the command and PATH, or use an absolute executable path.');
  }
  if (process.platform !== 'win32' || !/\.(?:cmd|bat)$/i.test(executable)) return [executable, ...args];

  // Package-manager shims are launchers for these JS entrypoints. Running Node
  // directly avoids mixing cmd.exe's quoting rules with literal host argv.
  const name = basename(executable, extname(executable)).toLowerCase();
  const packageName = name === 'npx' ? 'npm' : name;
  const entries = {
    npm: ['npm-cli.js'], npx: ['npx-cli.js'], pnpm: ['pnpm.cjs', 'pnpm.mjs'],
    yarn: ['yarn.js'], corepack: ['corepack.js'],
  };
  if (Object.hasOwn(entries, name)) {
    const dir = dirname(executable);
    const candidates = [];
    for (const entry of entries[name]) {
      candidates.push(join(dir, 'node_modules', packageName, 'bin', entry), join(dir, '..', packageName, 'bin', entry));
      if (name === 'pnpm') candidates.push(join(dir, '..', '..', 'node', 'node_modules', packageName, 'bin', entry));
    }
    candidates.push(join(dir, 'node_modules', 'corepack', 'dist', name + '.js'), join(dir, '..', 'corepack', 'dist', name + '.js'));
    for (const file of candidates) if (await regular(file)) return [process.execPath, file, ...args];
  }
  throw new EnvBlockedError('the configured Windows script has no supported executable entrypoint', 'Use an .exe command, or configure Node plus the package manager or server JS entrypoint as separate arguments.');
}

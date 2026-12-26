import { lstat, mkdir, mkdtemp, rename, rmdir, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { validateCaseId } from './case-id.js';
import { TestDefinitionError } from './errors.js';

export async function evidenceDirectory(repo, part, { create = false } = {}) {
  if (!['cases', 'runs', 'drafts'].includes(part)) throw new TypeError('Invalid evidence directory');
  let dir = repo;
  for (const segment of ['.buggps', part]) {
    dir = join(dir, segment);
    if (create) {
      try { await mkdir(dir, { mode: 0o700 }); }
      catch (error) { if (error.code !== 'EEXIST') throw error; }
    }
    if (!(await lstat(dir)).isDirectory()) throw new TestDefinitionError('Evidence paths must be real directories, without links.');
  }
  return dir;
}

async function exists(file) {
  try { await lstat(file); return true; }
  catch (err) { if (err.code === 'ENOENT') return false; throw err; }
}

// Publish the complete pair in one directory rename. No partial case is visible
// to status, even if encoding or the second write fails. A concurrent winner
// owns a non-empty directory which rename cannot replace.
export async function saveCasePair(repo, body, lock, signal) {
  const id = validateCaseId(body.id);
  if (id !== lock.caseId) throw new TestDefinitionError('Case ids disagree.');
  const conflict = () => new TestDefinitionError('case "' + id + '" already exists; choose a new id to preserve the saved contract');
  signal?.throwIfAborted();
  const cases = await evidenceDirectory(repo, 'cases', { create: true });
  const finalDir = join(cases, id);
  if (await exists(finalDir)) throw conflict();
  const stage = await mkdtemp(join(repo, '.buggps', '.lock-'));
  let published = false;
  const files = [join(stage, 'case.json'), join(stage, 'lock.json')];
  try {
    const options = { flag: 'wx', mode: 0o600, signal };
    await writeFile(files[0], JSON.stringify(body, null, 2), options);
    await writeFile(files[1], JSON.stringify(lock, null, 2), options);
    signal?.throwIfAborted();
    try { await rename(stage, finalDir); }
    catch (err) {
      if (await exists(finalDir)) throw conflict();
      throw err;
    }
    published = true;
  } finally {
    if (!published) {
      for (const file of files) {
        try { await unlink(file); }
        catch (err) { if (err.code !== 'ENOENT') throw err; }
      }
      await rmdir(stage);
    }
  }
}

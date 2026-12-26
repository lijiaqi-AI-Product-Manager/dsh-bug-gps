import { randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { copyFile, link, lstat, mkdir, mkdtemp, open, readFile, rename, rmdir, unlink, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { validateCaseId } from './case-id.js';
import { TestDefinitionError } from './errors.js';

export async function evidenceDirectory(repo, part, { create = false } = {}) {
  if (!['cases', 'runs', 'drafts', 'reports'].includes(part)) throw new TypeError('Invalid evidence directory');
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

export async function readEvidenceObject(file, { maxBytes = Infinity } = {}) {
  const info = await lstat(file);
  if (!info.isFile()) throw new TestDefinitionError('Evidence must be a regular file.');
  if (info.size > maxBytes) throw new TestDefinitionError('Evidence exceeds the size limit for this view.');
  let obj;
  try { obj = JSON.parse(await readFile(file, 'utf8')); }
  catch { throw new TestDefinitionError('Evidence must contain readable JSON.'); }
  if (!obj || Array.isArray(obj) || typeof obj !== 'object') throw new TestDefinitionError('Evidence must contain a JSON object.');
  return obj;
}

export async function readCasePair(repo, id) {
  validateCaseId(id);
  try {
    const dir = join(await evidenceDirectory(repo, 'cases'), id);
    if (!(await lstat(dir)).isDirectory()) throw new TestDefinitionError('A case must be a directory without links.');
    const [body, lock] = await Promise.all(['case.json', 'lock.json'].map(name => readEvidenceObject(join(dir, name))));
    return { body, lock };
  } catch (err) {
    if (err instanceof TestDefinitionError) throw err;
    throw new TestDefinitionError('Cannot read the case. Check the repository, case id and file permissions.');
  }
}

// Make the final name visible only once its bytes are ready on hard-link
// filesystems. On removable media without hard links, preserve no-overwrite.
export async function writeNewFile(file, data) {
  const tmp = join(dirname(file), '.buggps-' + randomUUID() + '.tmp');
  let owned = false;
  try {
    const handle = await open(tmp, 'wx', 0o600);
    owned = true;
    try { await handle.writeFile(data); }
    finally { await handle.close(); }
    try { await link(tmp, file); }
    catch (err) {
      if (!['ENOSYS', 'EPERM', 'EOPNOTSUPP', 'ENOTSUP'].includes(err.code)) throw err;
      await copyFile(tmp, file, constants.COPYFILE_EXCL);
    }
  } catch (error) {
    if (error.code === 'EEXIST') throw new TestDefinitionError('Output already exists. Choose a new file to preserve the previous evidence.');
    throw error;
  } finally {
    if (owned) await unlink(tmp);
  }
}

export async function saveRun(repo, record, patch) {
  const id = validateCaseId(record.runId);
  const dir = await evidenceDirectory(repo, 'runs', { create: true });
  const data = JSON.stringify(record, null, 2);
  const file = join(dir, id + '.json');
  if (await exists(file)) throw new TestDefinitionError('Run already exists.');
  if (patch !== undefined) await writeNewFile(join(dir, id + '.patch'), patch);
  try { await writeNewFile(file, data); }
  catch (err) {
    if (patch !== undefined) await unlink(join(dir, id + '.patch'));
    throw err;
  }
}

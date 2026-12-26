import { createHash } from 'node:crypto';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { Verdict, RUN_SCHEMA, CASE_SCHEMA, hashCase, hashLock } from './caselock.js';
import { evidenceDirectory, readEvidenceObject } from './evidence-store.js';
import { EVALUATOR_VERSION } from './oracle.js';
import { validateCaseId } from './case-id.js';
import { TestDefinitionError } from './errors.js';

const verdicts = new Set(Object.values(Verdict));
const maxBytes = 64 * 1024 * 1024;
const digest = record => createHash('sha256').update(JSON.stringify(record)).digest('hex');

async function contents(repo, part) {
  try {
    const dir = await evidenceDirectory(repo, part);
    return { dir, entries: await readdir(dir, { withFileTypes: true }) };
  } catch (error) {
    if (error.code === 'ENOENT') return { entries: [] };
    if (error instanceof TestDefinitionError) throw error;
    throw new TestDefinitionError('Cannot inspect the evidence directory. Check project permissions.');
  }
}

function isId(id) {
  try { validateCaseId(id); return true; }
  catch { return false; }
}

export function completedRun(record, name) {
  if (record?.schema !== RUN_SCHEMA || record.producer !== 'dsh-bug-gps' || !verdicts.has(record.verdict)
    || !isId(record.caseId) || !isId(record.runId) || name !== record.runId + '.json'
    || typeof record.finishedAt !== 'string') return false;
  const time = Date.parse(record.finishedAt);
  return Number.isFinite(time) && new Date(time).toISOString() === record.finishedAt;
}

// Hold at most "limit" small references per case. A selected run is rechecked
// on demand, so unselected observations, patches and inputs need not remain in RAM.
export async function scanHistory(repo, { caseId, limit = 1, signal } = {}) {
  if (caseId !== undefined) validateCaseId(caseId);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) throw new TestDefinitionError('History limit must be 1 to 100');
  signal?.throwIfAborted();
  const cases = await contents(repo, 'cases');
  let skippedCases = 0;
  const ids = [];
  for (const e of cases.entries) {
    if (caseId !== undefined && caseId !== e.name) continue;
    if (e.isDirectory() && isId(e.name)) ids.push(e.name);
    else skippedCases++;
  }
  if (caseId !== undefined && !ids.length) throw new TestDefinitionError('No readable case for this id. Check --repo and --id.');
  const byCase = new Map(ids.sort().map(id => [id, { count: 0, runs: [] }]));
  let skippedRuns = 0;
  let orphanRuns = 0;
  const files = await contents(repo, 'runs');
  for (const entry of files.entries) {
    signal?.throwIfAborted();
    if (!entry.name.endsWith('.json')) continue;
    if (!entry.isFile()) { skippedRuns++; continue; }
    let record;
    try { record = await readEvidenceObject(join(files.dir, entry.name), { maxBytes }); }
    catch { skippedRuns++; continue; }
    if (!completedRun(record, entry.name)) { skippedRuns++; continue; }
    if (caseId !== undefined && record.caseId !== caseId) continue;
    const value = byCase.get(record.caseId);
    if (!value) { orphanRuns++; continue; }
    value.count++;
    const { runId, finishedAt, verdict } = record;
    // Newest completion first. A descending filename is the v1 tie-breaker.
    let index = value.runs.findIndex(r => r.finishedAt < finishedAt || (r.finishedAt === finishedAt && r.runId < runId));
    if (index < 0) index = value.runs.length;
    if (index >= limit) continue;
    value.runs.splice(index, 0, { runId, finishedAt, verdict, caseId: record.caseId, digest: digest(record) });
    if (value.runs.length > limit) value.runs.pop();
  }
  return { byCase, skippedCases, skippedRuns, orphanRuns };
}

export async function readRun(repo, ref) {
  const dir = await evidenceDirectory(repo, 'runs');
  const name = validateCaseId(ref.runId) + '.json';
  const record = await readEvidenceObject(join(dir, name), { maxBytes });
  if (!completedRun(record, name) || record.caseId !== ref.caseId || digest(record) !== ref.digest) {
    throw new TestDefinitionError('Run changed while reading history. Refresh the list.');
  }
  return record;
}

export function notCurrentReasons(record, body, lock, tree) {
  const reasons = [];
  const boundTree = record.treeAfter ?? (record.verdict === Verdict.NO_CODE_CHANGE ? record.treeBefore : null);
  if (!tree) reasons.push('current-code-unavailable');
  else if (!boundTree) reasons.push('code-unbound');
  else if (boundTree !== tree) reasons.push('code-changed');
  if (body.schema !== CASE_SCHEMA || lock.schema !== 'buggps.lock/v1' || record.caseId !== body.id || lock.caseId !== body.id) reasons.push('identity-mismatch');
  const actual = hashCase(body);
  if (record.caseSha256 !== actual || lock.caseSha256 !== actual) reasons.push('case-changed');
  if (record.lockSha256 !== hashLock(lock)) reasons.push('lock-changed');
  if (record.baselineTree !== lock.baselineTree) reasons.push('baseline-changed');
  if (record.evaluator !== EVALUATOR_VERSION || lock.red?.evaluator !== EVALUATOR_VERSION) reasons.push('evaluator-changed');
  return reasons;
}

// Reconcile a historical claim with the available evidence. This never issues
// a verdict or runs project code. Only verifyCase can produce a new verdict.
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat } from 'node:fs/promises';
import { join } from 'node:path';
import { validateCaseId } from './case-id.js';
import { evidenceDirectory } from './evidence-store.js';
import { evidenceIssues, hashLock } from './contract.js';
import { hasPositiveCheck, EVALUATOR_VERSION, validateCase, DEFAULT_OBSERVE_MS } from './oracle.js';
import { notCurrentReasons } from './history.js';
import { canonicalJson, resolutionChanges } from './canonical.js';

const tree = value => typeof value === 'string' && /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(value);
const single = (tally, key) => tally && Object.keys(tally).length === 1 && Number.isSafeInteger(tally[key]) && tally[key] > 0;
const sameOrigin = n => n?.sameOrigin === true && Number.isSafeInteger(n.documents) && n.documents > 0 && Array.isArray(n.unbound) && !n.unbound.length;

export async function patchStatus(repo, record) {
  if (!record.patch) return 'absent';
  try {
    const dir = await evidenceDirectory(repo, 'runs');
    const file = join(dir, validateCaseId(record.runId) + '.patch');
    const stat = await lstat(file);
    if (!stat.isFile() || stat.size !== record.patch.bytes || stat.size > 64 * 1024 * 1024) return 'mismatch';
    const hash = createHash('sha256');
    for await (const part of createReadStream(file)) hash.update(part);
    return hash.digest('hex') === record.patch.sha256 ? 'matched' : 'mismatch';
  } catch (err) { return err.code === 'ENOENT' ? 'missing' : 'unreadable'; }
}

// A saved trace is optional for older evidence. When present it must not
// contradict the count or outcome of a phase claimed as decisive.
function consistentTrace(trace, count, expected) {
  if (trace === undefined) return true;
  if (!trace || typeof trace !== 'object' || Array.isArray(trace)) return false;
  const { attempts, omitted, sample, lateFailures } = trace;
  if (attempts !== undefined && attempts !== count) return false;
  if (omitted !== undefined && omitted !== Math.max(count - 12, 0)) return false;
  if (lateFailures !== undefined && (!Number.isSafeInteger(lateFailures) || lateFailures < 0
    || lateFailures > (expected === 'pass' ? 0 : count))) return false;
  if (sample === undefined) return true;
  return Array.isArray(sample) && sample.length <= 12 && sample.length <= count
    && (attempts === undefined || sample.length === Math.min(count, 12))
    && sample.every((row, i) => row?.outcome === expected && row.run === i + 1
      && (expected !== 'pass' || !row.late));
}

export function verificationGaps(body, lock, record, patch) {
  if (record.verdict !== 'VERIFIED') return ['not-verified'];
  const gaps = evidenceIssues(body, lock, record.caseId);
  if (record.lockSha256 !== hashLock(lock) || record.caseSha256 !== lock.caseSha256) gaps.push('changed-evidence');
  if (record.evaluator !== EVALUATOR_VERSION || lock.red?.evaluator !== EVALUATOR_VERSION) gaps.push('evaluator-changed');
  try {
    validateCase(body);
    if (!hasPositiveCheck(body)) gaps.push('negative-only');
  } catch { gaps.push('invalid-case'); }
  if (record.binding?.mode !== 'managed' || !body.serve || body.serve.url !== record.binding.url
    || canonicalJson(record.binding.command) !== canonicalJson(body.serve.command)) gaps.push('unbound-service');
  if (!tree(record.treeAfter) || record.treeBefore !== record.treeAfter
    || record.baselineTree !== lock.baselineTree || record.treeAfter === record.baselineTree) gaps.push('unbound-code');
  if (!sameOrigin(lock.red?.navigation) || !sameOrigin(record.check?.navigation)
    || !sameOrigin(record.baselineControl?.navigation)) gaps.push('origin-unconfirmed');
  if (record.check?.status !== 'NOT_REPRODUCED' || !single(record.check?.tally, 'pass')) gaps.push('missing-pass');
  const control = record.baselineControl;
  if (control?.status !== 'REPRODUCED' || !single(control?.tally, 'fail')
    || control.tally.fail !== record.check?.tally?.pass || control.matchesLockedFailure !== true
    || control.signatureKey !== lock.red?.signatureKey) gaps.push('missing-control');
  if (!consistentTrace(record.check?.trace, record.check?.tally?.pass, 'pass')
    || !consistentTrace(control?.trace, control?.tally?.fail, 'fail')
    || !consistentTrace(lock.red?.trace, lock.red?.runs, 'fail')) gaps.push('inconsistent-trace');
  if (record.observeMs !== (body.observeMs ?? DEFAULT_OBSERVE_MS)) gaps.push('window-changed');
  if (record.observeMs > 0) {
    const runs = record.check?.observation?.runs;
    if (!Array.isArray(runs) || runs.length !== record.check?.tally?.pass
      || !runs.every(r => Number.isSafeInteger(r?.samples) && r.samples >= 2
        && Number.isSafeInteger(r.elapsedMs) && r.elapsedMs >= record.observeMs)) gaps.push('incomplete-observation');
  }
  try {
    const source = lock.red?.resolutionProfile;
    if (!source || !record.check?.resolutionProfile || !control?.resolutionProfile
      || resolutionChanges(source, record.check.resolutionProfile).length || resolutionChanges(source, control.resolutionProfile).length) {
      gaps.push('locator-provenance');
    }
  } catch { gaps.push('locator-provenance'); }
  const flags = [record.reviewReasons, record.check?.disabledSteps, record.check?.looseSteps, record.check?.looseChecks,
    record.check?.resolutionChanges, control?.resolutionChanges];
  if (flags.some(list => list !== undefined && (!Array.isArray(list) || list.length)) || record.check?.evaluatorChange) gaps.push('review-flags');
  if (patch !== 'matched') gaps.push('patch-' + patch);
  return gaps;
}

export async function assessRun(repo, body, lock, record, { currentTree, historical = false } = {}) {
  const patch = await patchStatus(repo, record);
  const reasons = historical ? [] : notCurrentReasons(record, body, lock, currentTree);
  const gaps = verificationGaps(body, lock, record, patch);
  return {
    patch, gaps, reasons,
    applies: historical ? null : !reasons.length,
    supported: !gaps.length,
    currentVerified: !historical && !reasons.length && !gaps.length,
  };
}

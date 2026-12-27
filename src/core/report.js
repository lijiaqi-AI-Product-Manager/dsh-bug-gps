import { nextAction } from './advice.js';
import { readCasePair } from './evidence-store.js';
import { scanHistory, readRun } from './history.js';
import { assessRun } from './proof.js';
import { evidenceIssues, hashLock } from './contract.js';
import { ReviewReason } from './caselock.js';
import { EXPECTATION_KINDS, EVALUATOR_VERSION, DEFAULT_OBSERVE_MS, hasPositiveCheck, validateCase } from './oracle.js';
import { Status } from './reproduce.js';
import { OUTCOMES } from './trace.js';
import { TestDefinitionError } from './errors.js';
import { validateCaseId } from './case-id.js';

const kinds = new Set(EXPECTATION_KINDS);
const reasons = new Set(Object.values(ReviewReason));
const integer = n => Number.isSafeInteger(n) && n >= 0 ? n : null;
const previous = v => typeof v === 'string' && /^buggps\.oracle\/v[0-9]{1,4}$/.test(v) ? v : null;
const tree = v => typeof v === 'string' && /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(v) ? v.slice(0, 12) : null;
const list = v => Array.isArray(v) ? v : [];

// Projection is applied again on read, even to data originally produced by us.
// Never serialize raw fields from a recorded step, control, error or clipboard.
function trace(v) {
  if (!v || typeof v !== 'object') return null;
  return {
    attempts: integer(v.attempts), omitted: integer(v.omitted), lateFailures: integer(v.lateFailures),
    peakGapMs: integer(v.peakGapMs), pageErrors: integer(v.pageErrors),
    slowest: list(v.slowest).slice(0, 5).map(s => ({
      step: integer(s?.step), meanMs: integer(s?.meanMs), maxMs: integer(s?.maxMs), samples: integer(s?.samples),
    })),
    sample: list(v.sample).slice(0, 12).map(row => ({
      run: integer(row?.run), outcome: OUTCOMES.includes(row?.outcome) ? row.outcome : 'unknown',
      step: integer(row?.step), check: integer(row?.check), late: row?.late === true, ms: integer(row?.ms),
    })),
  };
}

function phase(raw, status = raw?.status) {
  if (!raw) return null;
  const tally = Object.fromEntries(OUTCOMES.flatMap(key => integer(raw.tally?.[key]) === null ? [] : [[key, raw.tally[key]]]));
  const samples = list(raw.observation?.runs).map(r => integer(r?.samples)).filter(n => n !== null);
  return {
    status: Object.values(Status).includes(status) || status === 'STALE' ? status : null, tally,
    durationMs: integer(raw.durationMs), trace: trace(raw.trace),
    sameOrigin: typeof raw.navigation?.sameOrigin === 'boolean' ? raw.navigation.sameOrigin : null,
    minimumSamples: samples.length ? samples.reduce((a, b) => Math.min(a, b)) : null,
  };
}

/** A read-only historical projection. No Git snapshot, dev service or browser. */
export async function caseReport(repo, id, { limit = 10, signal } = {}) {
  validateCaseId(id);
  const history = await scanHistory(repo, { caseId: id, limit, signal });
  const selected = history.byCase.get(id);
  const { body, lock } = await readCasePair(repo, id);
  if (body.id !== id || lock.caseId !== id) throw new TestDefinitionError('Case identity does not match the selected folder.');
  const issues = evidenceIssues(body, lock, id);
  try { validateCase(body); } catch { issues.push('invalid-case'); }
  const checks = [body.expectation, ...list(body.also)];
  const runs = [];
  const pinned = hashLock(lock);
  for (const ref of selected.runs) {
    signal?.throwIfAborted();
    const r = await readRun(repo, ref);
    const a = await assessRun(repo, body, lock, r, { historical: true });
    const sameContract = r.lockSha256 === pinned && r.caseSha256 === lock.caseSha256 && !issues.length;
    runs.push({
      at: ref.finishedAt, verdict: ref.verdict, evaluator: previous(r.evaluator),
      sameContract, supported: a.supported, gaps: a.gaps, tree: tree(r.treeAfter ?? r.treeBefore),
      candidate: phase(r.check), control: phase(r.baselineControl),
      matchesOriginal: typeof r.baselineControl?.matchesLockedFailure === 'boolean' ? r.baselineControl.matchesLockedFailure : null,
      shortAgrees: typeof r.minimizedCheck?.agreesWithRecording === 'boolean' ? r.minimizedCheck.agreesWithRecording : null,
      review: [...new Set(list(r.reviewReasons).filter(name => reasons.has(name)))],
      patch: a.patch, patchBytes: integer(r.patch?.bytes),
    });
  }
  return {
    schema: 'buggps.report/v1', historical: true, currentCodeChecked: false, evaluator: EVALUATOR_VERSION,
    contract: {
      binding: body.serve ? 'managed' : 'external', steps: list(body.steps).length,
      minimizedSteps: Array.isArray(body.minimizedSteps) ? body.minimizedSteps.length : null,
      checkpoints: list(body.steps).filter(step => step?.check).length,
      checks: checks.slice(0, 32).map(c => kinds.has(c?.kind) ? c.kind : 'unknown'),
      moreChecks: Math.max(0, checks.length - 32), positive: !issues.includes('invalid-case') && hasPositiveCheck(body),
      observeMs: integer(body.observeMs ?? DEFAULT_OBSERVE_MS), baselineTree: tree(lock.baselineTree),
      evaluator: previous(lock.red?.evaluator), issues,
    },
    original: phase(lock.red, issues.length ? null : 'REPRODUCED'), runs,
    total: selected.count, omitted: selected.count - runs.length, skippedFiles: history.skippedRuns,
  };
}

export function reportText(report) {
  return [
    'BugGPS · saved history · current code not checked',
    report.contract.steps + ' steps · ' + report.contract.checks.join(', ') + ' · ' + report.contract.binding,
    'Next: ' + nextAction(report.runs[0]),
    ...report.runs.map(r => [r.at, r.verdict, r.supported ? 'evidence matched' : [...r.gaps, ...r.review].join(', ')].join(' · ')),
    report.runs.length + ' of ' + report.total + ' runs · ' + report.skippedFiles + ' unreadable records in project',
    'Run buggps status --require-verified to check current code or buggps verify to replay.',
  ].join('\n');
}

import { EVALUATOR_VERSION } from './oracle.js';
import { readCasePair } from './evidence-store.js';
import { scanHistory, readRun } from './history.js';
import { assessRun } from './proof.js';
import { snapshotTree } from './snapshot.js';

export async function projectStatus(repo, { caseId, signal, onSelectedCase } = {}) {
  const { byCase, skippedCases, skippedRuns, orphanRuns } = await scanHistory(repo, { caseId, signal });
  const currentTree = byCase.size ? await snapshotTree(repo).catch(() => null) : null;
  const cases = [];
  const reasons = [];
  if (!byCase.size) reasons.push('no-cases');
  if (skippedCases || skippedRuns || orphanRuns) reasons.push('incomplete-history');
  if (byCase.size && !currentTree) reasons.push('current-code-unavailable');
  for (const [id, { runs, count }] of byCase) {
    signal?.throwIfAborted();
    const entry = { id, runs: count, currentVerified: false, latest: null };
    try {
      const { body, lock } = await readCasePair(repo, id);
      if (caseId === id) onSelectedCase?.(body, lock);
      entry.steps = Array.isArray(body.steps) ? body.steps.length : null;
      entry.binding = body.serve ? 'managed' : 'external';
      if (runs.length) {
        const run = await readRun(repo, runs[0]);
        const assessment = await assessRun(repo, body, lock, run, { currentTree });
        entry.latest = {
          evaluator: typeof run.evaluator === 'string' && /^buggps\.oracle\/v\d{1,6}$/.test(run.evaluator) ? run.evaluator : null,
          runId: run.runId, at: run.finishedAt, verdict: run.verdict, appliesToCurrentCode: assessment.applies,
          reasons: assessment.reasons, patch: assessment.patch, verificationGaps: assessment.gaps,
        };
        entry.currentVerified = assessment.currentVerified;
      }
    } catch { entry.error = 'unreadable-evidence'; }
    cases.push(entry);
  }
  if (cases.some(c => !c.currentVerified)) reasons.push('unconfirmed-cases');
  return {
    schema: 'buggps.status/v1', status: reasons.length ? 'ATTENTION' : 'OK',
    evaluator: EVALUATOR_VERSION, currentTreeAvailable: Boolean(currentTree),
    gate: { passed: reasons.length === 0, reasons }, cases, skippedCases, skippedRuns, orphanRuns,
  };
}

export function statusText(status) {
  const passed = status.cases.filter(c => c.currentVerified).length;
  return [
    status.status + ' · ' + passed + '/' + status.cases.length + ' cases with current verification evidence',
    ...status.cases.map(c => {
      const r = c.latest;
      if (!r) return c.id + ' · ' + (c.error ?? 'no runs');
      const reasons = [...r.reasons, ...r.verificationGaps.filter(gap => gap !== 'not-verified')];
      return [c.id, r.verdict, r.at, c.currentVerified ? 'current and supported' : reasons.join(', ') || 'verification needed'].join(' · ');
    }),
    ...(status.gate.reasons.length ? ['Review: ' + status.gate.reasons.join(', ')] : []),
    ...(status.gate.reasons.includes('incomplete-history') ? [
      'Skipped cases: ' + status.skippedCases + ' · skipped runs: ' + status.skippedRuns + ' · orphan runs: ' + status.orphanRuns,
    ] : []),
    'Saved local evidence only. No browser session was run.',
  ].join('\n');
}

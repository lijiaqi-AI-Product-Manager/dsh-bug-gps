import { nextAction } from './advice.js';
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

export function statusText(status, { attention = false, lang = 'en' } = {}) {
  const t = (cn, en) => lang === 'zh-CN' ? cn : en;
  const passed = status.cases.filter(c => c.currentVerified).length;
  const selected = attention ? status.cases.filter(c => !c.currentVerified) : status.cases;
  return [
    status.status + ' · ' + passed + '/' + status.cases.length + t(' 个用例有当前代码的验证证据', ' cases with current verification evidence'),
    ...(attention ? [t('待处理用例 · ', 'Cases needing attention · ') + selected.length] : []),
    ...selected.map(c => {
      const r = c.latest;
      if (!r) return c.id + ' · ' + (c.error ? t('证据不可读，请检查文件权限和完整性', c.error + ' · Check permissions and integrity.')
        : t('尚未验证', 'no runs') + ' · ' + nextAction(null, lang));
      const reasons = [...r.reasons, ...r.verificationGaps.filter(gap => gap !== 'not-verified')];
      const advice = nextAction({ ...r, gaps: r.verificationGaps }, lang);
      return [c.id, r.verdict, r.at, c.currentVerified ? t('当前证据相符', 'current and supported')
        : [reasons.join(', '), advice].filter(Boolean).join(' · ')].join(' · ');
    }),
    ...(status.gate.reasons.length ? [t('需复核 · ', 'Review: ') + status.gate.reasons.join(', ')] : []),
    ...(status.gate.reasons.includes('no-cases') ? [t('请先锁定用例，或确认 --repo 指向正确项目。', 'Lock a case first or check the --repo path.')] : []),
    ...(status.gate.reasons.includes('incomplete-history') ? [
      t('跳过用例 ', 'Skipped cases: ') + status.skippedCases + t(' · 跳过记录 ', ' · skipped runs: ') + status.skippedRuns + t(' · 孤立记录 ', ' · orphan runs: ') + status.orphanRuns,
    ] : []),
    t('仅核对已保存的本地证据，未启动浏览器。', 'Saved local evidence only. No browser session was run.'),
  ].join('\n');
}

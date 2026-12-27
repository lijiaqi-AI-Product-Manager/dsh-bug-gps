// Return one action, in order of evidence risk. Never quote app-controlled
// text or turn a saved command, URL, selector or identifier into an action.
export function nextAction(run, language = 'en') {
  const t = (cn, en) => language === 'zh-CN' ? cn : en;
  if (run?.incomplete) return t('先检查未能读取的证据文件，再判断最新结论。', 'Check unreadable evidence files before relying on a latest result.');
  if (run?.invalidCase) return t('先检查用例和锁文件，确认原始失败后再验证。', 'Check the case and lock, then reproduce the original failure before verifying.');
  if (!run) return t('修改应用后，在受信任的项目中运行验证。', 'Verify the change in the trusted project after editing the application.');
  const reasons = new Set([...(run.gaps ?? []), ...(run.review ?? []), ...(run.reasons ?? [])]);
  const has = (...codes) => codes.some(code => reasons.has(code));
  if (has('inconsistent-trace', 'patch-mismatch', 'patch-missing', 'patch-unreadable', 'patch-absent')) {
    return t('核对原始记录和补丁。证据不完整时，请重新验证。', 'Check the original run and patch. Verify again if the evidence is incomplete.');
  }
  if (run.sameContract === false || run.verdict === 'CASE_TAMPERED' || has('changed-evidence', 'case-changed', 'lock-changed', 'evaluator-changed')) {
    return t('用例、锁或评估器已变。请在原代码上重新复现并锁定。', 'Review the case, lock and evaluator. Reproduce and lock the original failure again.');
  }
  if (has('current-code-unavailable')) return t('检查 Git 工作区及读取权限，再核对当前代码。', 'Check Git and working tree access, then run status again.');
  if (has('code-changed', 'code-unbound') || run.verdict === 'STALE') {
    return t('固定候选代码，停止会改写文件的进程后重新验证。', 'Keep the candidate tree stable and rerun verification.');
  }
  if (has('negative-only', 'disabled-control')) return t('检查控件可用性，并明确预期出现的文本、值或元素。', 'Check that controls are enabled and require a positive text, value or visibility assertion.');
  if (has('locator-drift', 'locator-provenance')) return t('检查操作是否仍指向原来的元素。', 'Check that actions still target the original elements.');
  if (has('baseline-not-reproduced', 'missing-control')) return t('单独运行原代码，核对依赖和原始失败是否一致。', 'Replay the original code separately. Compare dependencies and the failure signature.');
  if (has('outside-service-origin', 'unbound-service', 'origin-unconfirmed') || run.verdict === 'PASSED_UNBOUND') {
    return t('配置本地服务由 BugGPS 启动，并检查是否发生跨站跳转。', 'Let BugGPS start the local service and check for off-origin redirects.');
  }
  if (has('incomplete-observation', 'window-changed')) return t('核对观察窗口，确保每轮都完成采样。', 'Check the observation window and capture every sample interval again.');
  switch (run.verdict) {
    case 'VERIFIED':
      return run.supported
        ? t('合并前用 status 核对当前代码。', 'Check the current tree with status before merging.')
        : t('核对复核原因，再运行完整验证。', 'Review the evidence gaps and rerun full verification.');
    case 'NO_CODE_CHANGE': return t('确认修复代码已保存到此项目。', 'Save the proposed fix in this project first.');
    case 'STILL_FAILING': return t('原问题仍在。请检查首次失败步骤及其预期。', 'Inspect the first failing step and its expected result.');
    case 'DIFFERENT_FAILURE': return t('这次失败与原问题不同。请逐个检查前置步骤和断言。', 'A different failure occurred. Check preceding steps and assertions.');
    case 'TEST_INVALID': return t('用 inspect 检查用例、目标与预期。', 'Check the case, targets and assertions with inspect.');
    case 'ENV_BLOCKED': return t('先用 doctor 检查运行环境和浏览器。', 'Check the environment and browser with doctor.');
    case 'FLAKY': return t('对比各轮差异，检查时间和初始状态。', 'Compare trials, timing and starting state across runs.');
    case 'ABORTED': return t('运行中断。请重新执行完整验证。', 'Restart the interrupted verification and let it finish.');
    case 'BUDGET_EXHAUSTED': return t('检查用例耗时和执行预算，再次运行。', 'Review runtime and the execution budget before retrying.');
    default: return t('检查运行记录并重新验证。', 'Inspect the run details and verify again.');
  }
}

export function reportAction(report, language) {
  return nextAction(report.skippedFiles ? { incomplete: true }
    : report.contract.issues.length ? { invalidCase: true }
      : report.runs[0], language);
}

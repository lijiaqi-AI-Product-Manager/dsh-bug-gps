// A compact summary of the full path. Keep step and check numbers 1-based
// for readers. Do not include logs, selectors, typed text or raw URLs.
export const OUTCOMES = Object.freeze(['pass', 'fail', 'step-error', 'env-error', 'test-invalid', 'precondition-fail', 'aborted', 'budget-exhausted']);
const integer = n => Number.isSafeInteger(n) && n >= 0;
const oneBased = index => integer(index) && integer(index + 1) ? index + 1 : null;

export function traceTrials(result) {
  const trials = result.trials ?? [];
  const sample = [];
  const steps = new Map();
  let lateFailures = 0;
  let peakGapMs = null;
  let pageErrors = 0;
  for (const [index, trial] of trials.entries()) {
    const late = trial.outcome === 'fail' && trial.late === true;
    if (late) lateFailures++;
    if (integer(trial.pageErrors)) pageErrors += trial.pageErrors;
    const gap = trial.observation?.maxGapMs;
    if (integer(gap)) peakGapMs = Math.max(gap, peakGapMs ?? 0);
    if (sample.length < 12) {
      sample.push({
        run: index + 1, outcome: OUTCOMES.includes(trial.outcome) ? trial.outcome : 'unknown',
        step: oneBased(trial.stepIndex), check: oneBased(trial.check), late,
        ms: integer(trial.durationMs) ? trial.durationMs : null,
      });
    }
    for (const [i, ms] of (trial.stepMs ?? []).entries()) {
      if (!integer(ms)) continue;
      const row = steps.get(i) ?? { step: i + 1, maxMs: 0, samples: 0, total: 0 };
      row.samples++;
      row.total += ms;
      row.maxMs = Math.max(row.maxMs, ms);
      steps.set(i, row);
    }
  }
  const slowest = [...steps.values()].map(({ total, ...entry }) => ({
    ...entry, meanMs: Math.round(total / entry.samples),
  })).sort((a, b) => b.meanMs - a.meanMs || b.maxMs - a.maxMs || a.step - b.step).slice(0, 5);
  return {
    attempts: trials.length, sample, omitted: trials.length - sample.length,
    slowest, lateFailures, peakGapMs, pageErrors,
  };
}

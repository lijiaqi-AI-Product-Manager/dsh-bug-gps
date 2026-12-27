import { CAPTURE_STATE_KINDS } from './recording-contract.js';

// The recorder replaces arrays on edits. Keep a bounded stack of references
// to those immutable versions on the host, never in the saved draft or DOM.
export function checkHistory(result) {
  const previous = [];
  let edit = 0;
  return {
    view() { return { checkRevision: edit, canUndo: previous.length !== 0 }; },
    add(expectation, current) {
      const { expectation: primary, also, capturedChecks, expectedFrom } = result;
      previous.push({ expectation: primary, also, capturedChecks, expectedFrom });
      if (previous.length > 10) previous.shift();
      addExpectation(result, expectation, current);
      edit++;
    },
    undo(revision) {
      if (revision !== edit || !previous.length) return false;
      Object.assign(result, previous.pop());
      edit++;
      return true;
    },
  };
}

function addExpectation(result, exp, current) {
  const p = result.expectation;
  const keyOf = (e) => JSON.stringify([e.kind, e.target ?? null]);
  if (CAPTURE_STATE_KINDS.includes(exp.kind)) {
    result.capturedChecks = [...result.capturedChecks.filter((check) => keyOf(check) !== keyOf(exp)), { kind: exp.kind, target: exp.target, observed: current }];
  }
  if (!p || keyOf(p) === keyOf(exp)) {
    result.expectation = exp;
    result.expectedFrom = current ?? null;
    return;
  }
  const key = keyOf(exp);
  result.also = [...result.also.filter((e) => keyOf(e) !== key), exp];
}

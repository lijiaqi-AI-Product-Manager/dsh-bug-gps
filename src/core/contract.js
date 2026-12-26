// Keep the v1 content fingerprints stable. Envelope identity, binding and
// RED evidence are additional checks, independent of the existing case hash.
import { createHash } from 'node:crypto';
import { canonicalJson } from './canonical.js';
import { EVALUATOR_VERSION, signatureKey } from './oracle.js';
import { parseCommand } from './devserver.js';
import { TestDefinitionError } from './errors.js';
import { httpUrl } from './step-input.js';

export const CASE_SCHEMA = 'buggps.case/v1';
export const RUN_SCHEMA = 'buggps.run/v1';

export function hashLock(lock) {
  return createHash('sha256').update(canonicalJson(lock)).digest('hex');
}

export function hashCase(testCase) {
  const { steps, minimizedSteps, expectation, also, observeMs, serve, match, browser, source, captureVersion, capturedChecks, expectedFrom } = testCase;
  return createHash('sha256').update(canonicalJson({ schema: CASE_SCHEMA, steps, minimizedSteps, expectation, also, observeMs, serve, match: match ?? 'strict', browser, ...(source === 'recorded' ? { source, captureVersion, capturedChecks, expectedFrom } : {}) })).digest('hex');
}

export function normalizeServe(serve) {
  if (serve === undefined) return undefined;
  if (!serve || typeof serve !== 'object' || Array.isArray(serve)) throw new TestDefinitionError('serve must be an object with command and url');
  const { command: raw, readyTimeoutMs } = serve;
  const argv = Array.isArray(raw) ? raw : [raw];
  if (argv.some(arg => typeof arg !== 'string' || /[\0\r\n]/.test(arg))) {
    throw new TestDefinitionError('serve.command needs a single line or an array of string arguments');
  }
  const command = parseCommand(raw);
  if (!command[0]?.trim()) throw new TestDefinitionError('serve.command needs a non-empty executable');
  const url = httpUrl(serve.url, 'serve.url');
  if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) || url.port === '0') {
    throw new TestDefinitionError('serve.url must use localhost, 127.0.0.1 or [::1] and a nonzero port');
  }
  if (readyTimeoutMs !== undefined && (!Number.isSafeInteger(readyTimeoutMs) || readyTimeoutMs < 1 || readyTimeoutMs > 2_147_483_647)) {
    throw new TestDefinitionError('serve.readyTimeoutMs must be an integer between 1 and 2147483647');
  }
  return { command, url: url.href, ...(readyTimeoutMs !== undefined ? { readyTimeoutMs } : {}) };
}

const object = v => v && typeof v === 'object' && !Array.isArray(v);
const treeId = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;

export function evidenceIssues(body, lock, id, { expectedLockSha256 } = {}) {
  const issues = [];
  if (body.schema !== CASE_SCHEMA || lock.schema !== 'buggps.lock/v1') issues.push('schema-mismatch');
  if (body.id !== id || lock.caseId !== id) issues.push('identity-mismatch');
  if (hashCase(body) !== lock.caseSha256) issues.push('case-changed');
  if (expectedLockSha256 !== undefined && hashLock(lock) !== expectedLockSha256) issues.push('lock-changed');
  if (typeof lock.baselineTree !== 'string' || !treeId.test(lock.baselineTree)) issues.push('invalid-baseline');
  if (lock.binding !== (body.serve ? 'managed' : 'external')) issues.push('binding-mismatch');
  if (body.serve !== undefined) {
    try {
      if (canonicalJson(normalizeServe(body.serve)) !== canonicalJson(body.serve)) issues.push('service-changed');
    } catch { issues.push('invalid-service'); }
  }
  const red = lock.red;
  if (!object(red)) return [...issues, 'missing-red'];
  if (!Number.isSafeInteger(red.runs) || red.runs < 1 || !object(red.tally)
    || red.tally.fail !== red.runs || Object.keys(red.tally).length !== 1) issues.push('invalid-red-tally');
  if (typeof red.signatureKey !== 'string' || !red.signatureKey) issues.push('missing-symptom');
  else if (red.evaluator === EVALUATOR_VERSION) {
    try {
      if (!object(red.signature) || typeof red.signature.kind !== 'string'
        || signatureKey(red.signature, body.match) !== red.signatureKey) issues.push('symptom-mismatch');
    } catch { issues.push('symptom-mismatch'); }
  }
  if ((red.looseSteps !== undefined && (!Array.isArray(red.looseSteps) || !red.looseSteps.every(n => Number.isInteger(n) && n >= 0)))
    || (red.looseChecks !== undefined && (!Array.isArray(red.looseChecks) || !red.looseChecks.every(x => typeof x === 'string')))
    || (red.resolutionProfile !== undefined && (!object(red.resolutionProfile)
      || !Object.values(red.resolutionProfile).every(v => Array.isArray(v) && v.every(x => typeof x === 'string'))))) {
    issues.push('invalid-resolution-evidence');
  }
  return issues;
}

import { createHash } from 'node:crypto';
import { CASE_SCHEMA, RUN_SCHEMA, hashCase, hashLock } from '../../src/core/contract.js';
import { EVALUATOR_VERSION, signatureKey } from '../../src/core/oracle.js';
import { saveCasePair, saveRun } from '../../src/core/evidence-store.js';
import { snapshotTree } from '../../src/core/snapshot.js';
import { tempRepo } from '../helpers.js';

export const privateText = 'private-fixture-value';
export const patch = 'diff --git a/fixture b/fixture\n' + privateText + '\n';

export function verifiedPair(tree = 'a'.repeat(40), id = 'coupon') {
  const url = 'http://127.0.0.1:5180/';
  const command = ['node', 'serve.js', privateText];
  const target = [{ by: 'testId', value: privateText }];
  const steps = [{ action: 'goto', url: '/?token=' + privateText }, { action: 'fill', target, value: privateText }];
  const body = { schema: CASE_SCHEMA, id, serve: { url, command }, steps, observeMs: 500,
    expectation: { kind: 'text', target, equals: privateText } };
  const signature = { kind: 'text', target: privateText, actual: 'old', check: 0 };
  const navigation = { sameOrigin: true, documents: 3, unbound: [] };
  const resolutionProfile = { 'final:0': ['stable'] };
  const lock = {
    schema: 'buggps.lock/v1', caseId: id, binding: 'managed', caseSha256: hashCase(body), baselineTree: 'b'.repeat(40),
    lockedAt: '2026-01-01T00:00:00.000Z',
    red: { runs: 3, tally: { fail: 3 }, evaluator: EVALUATOR_VERSION, signature, signatureKey: signatureKey(signature), navigation, resolutionProfile, observed: privateText },
  };
  const record = {
    schema: RUN_SCHEMA, producer: 'dsh-bug-gps', caseId: id, runId: 'attempt-01', verdict: 'VERIFIED',
    finishedAt: '2026-01-01T00:00:01.000Z', evaluator: EVALUATOR_VERSION, lockSha256: hashLock(lock), caseSha256: lock.caseSha256,
    treeBefore: tree, treeAfter: tree, baselineTree: lock.baselineTree, binding: { mode: 'managed', command, url }, observeMs: body.observeMs,
    check: { status: 'NOT_REPRODUCED', tally: { pass: 3 }, navigation, resolutionProfile,
      observation: { method: 'poll', intervalMs: 50, runs: Array.from({ length: 3 }, () => ({ elapsedMs: 506, maxGapMs: 63, samples: 10 })) } },
    baselineControl: { status: 'REPRODUCED', signatureKey: lock.red.signatureKey, tally: { fail: 3 }, matchesLockedFailure: true, navigation, resolutionProfile },
    patch: { sha256: createHash('sha256').update(patch).digest('hex'), bytes: Buffer.byteLength(patch), stat: privateText },
  };
  return structuredClone({ body, lock, record });
}

export async function verifiedRepo(t) {
  const repo = await tempRepo();
  t.after(() => repo.cleanup());
  const tree = await snapshotTree(repo.root);
  const { body, lock, record } = verifiedPair(tree);
  await saveCasePair(repo.root, body, lock);
  await saveRun(repo.root, record, patch);
  return { repo: repo.root, tree, body, lock, record };
}

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveTarget } from '../src/core/locator.js';

const generic = { by: 'role', role: 'radio', name: 'Toggle' };
const precise = { ...generic, child: { role: 'img', name: 'Database' } };
const extra = { by: 'testId', value: 'alternative' };

function fixture(count) {
  const locator = (options) => ({
    filter() { return locator({ ...options, child: true }); },
    count() { return count(options); },
  });
  return {
    getByRole(role, { exact }) { return locator({ role, exact }); },
    getByTestId() { return locator({ id: true }); },
    waitForTimeout() { throw new Error('No additional polling delay expected'); },
  };
}

test('crossing the preference deadline mid-scan cannot demote a unique exact child to substring', async t => {
  let now = 0;
  t.mock.method(Date, 'now', () => now);
  const page = fixture(({ id, child }) => {
    if (id) { now = 2000; return 0; }
    return child ? 1 : 4;
  });
  const result = await resolveTarget(page, [generic, precise, extra], { timeoutMs: 2000, preferRecordedOrder: true });
  assert.equal(result.ok, true);
  assert.deepEqual(result.used, precise);
});

test('a name becoming exact during an action fallback is recorded as exact', async () => {
  let ready = false;
  const page = fixture(({ exact }) => {
    if (!exact) ready = true;
    return ready ? 1 : 0;
  });
  const result = await resolveTarget(page, generic, { timeoutMs: 30, preferRecordedOrder: true });
  assert.equal(result.ok, true);
  assert.deepEqual(result.used, generic);
});

test('if only a substring matches it must still be reported as loose', async () => {
  const page = fixture(({ exact }) => exact ? 0 : 1);
  const result = await resolveTarget(page, generic, { timeoutMs: 30, preferRecordedOrder: true });
  assert.deepEqual(result.used, { ...generic, loose: true });
});

test('if the control disappears after matching a substring the action has no target', async t => {
  let now = 0;
  t.mock.method(Date, 'now', () => now);
  let seen = 0;
  const page = fixture(({ exact }) => {
    if (exact) return 0;
    now = 100;
    return seen++ === 0 ? 1 : 0;
  });
  const result = await resolveTarget(page, generic, { timeoutMs: 10, preferRecordedOrder: true });
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'not-found');
});

test('a zero-budget observation remains a single scan, even for a substring', async () => {
  let probes = 0;
  const page = fixture(({ exact }) => { probes++; return exact ? 0 : 1; });
  const result = await resolveTarget(page, generic, { timeoutMs: 0, preferRecordedOrder: true });
  assert.deepEqual(result.used, { ...generic, loose: true });
  assert.equal(probes, 2);
});

test('cancellation during the final exact action check prevents a late fallback', async () => {
  const controller = new AbortController();
  let probes = 0;
  const page = fixture(({ exact }) => {
    if (exact && ++probes > 1) controller.abort();
    return exact ? 0 : 1;
  });
  const result = await resolveTarget(page, generic, { signal: controller.signal, timeoutMs: 30, preferRecordedOrder: true });
  assert.deepEqual(result, { ok: false, reason: 'aborted' });
});

test('different substring matches across two action probes are ambiguous', async () => {
  const page = fixture(() => 0);
  let firstChecks = 0;
  page.getByRole = (role, { exact, name }) => ({
    count() {
      if (exact) return 0;
      if (name === 'Toggle') return Number(++firstChecks === 1);
      return 1;
    },
  });
  const result = await resolveTarget(page, [generic, { ...generic, name: 'Other' }], { timeoutMs: 30, preferRecordedOrder: true });
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'ambiguous');
});

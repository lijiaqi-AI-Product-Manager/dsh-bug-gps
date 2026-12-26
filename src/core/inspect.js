// Project the replay contract into a shareable, value-free preflight. No git,
// process execution, browser, filesystem or network operations belong here.
import { applyProjectConfig } from './config.js';
import { validateCase, hasPositiveCheck, DEFAULT_OBSERVE_MS } from './oracle.js';
import { isSecretRef, secretEnvVar } from './secrets.js';
import { candidatesOf } from './locator.js';
import { TestDefinitionError } from './errors.js';

const requiresValue = new Set(['fill', 'paste', 'select']);
export function referencedInputs(definition, env = process.env) {
  const names = new Set();
  for (const step of [...definition.steps, ...(definition.minimizedSteps ?? [])]) {
    if (requiresValue.has(step.action) && isSecretRef(step.value)) names.add(secretEnvVar(step.value.secret));
  }
  const required = [...names].sort();
  return { required, missing: required.filter(name => !Object.hasOwn(env, name) || env[name] === undefined) };
}

export function inspectCase(input, config = {}, { env = process.env, serve = config.serve } = {}) {
  const definition = applyProjectConfig(input, config);
  // Capture issue text and arbitrary browser keys come from the draft.
  if (Array.isArray(definition.captureIssues) && definition.captureIssues.length) {
    throw new TestDefinitionError('Recording is incomplete. Review the capture issues locally and record again.');
  }
  try { validateCase(definition); }
  catch (error) {
    if (error instanceof TestDefinitionError && error.message.startsWith('unsupported browser setting:')) {
      throw new TestDefinitionError('Unsupported browser setting. Check viewport, locale, timezoneId and deviceScaleFactor.');
    }
    throw error;
  }
  const { steps, expectation, also = [], minimizedSteps } = definition;
  const checks = [expectation, ...also];
  const secrets = referencedInputs(definition, env);
  const actions = {};
  const locators = { targets: 0, fallbackChains: 0, cssOnly: 0, scoped: 0 };
  function target(value) {
    const chain = candidatesOf(value);
    locators.targets++;
    if (chain.length > 1) locators.fallbackChains++;
    if (chain.every(c => c.by === 'css')) locators.cssOnly++;
    if (chain.some(c => c.within)) locators.scoped++;
  }
  for (const step of steps) {
    actions[step.action] = (actions[step.action] ?? 0) + 1;
    if (!['goto', 'key', 'viewport', 'exit-fullscreen'].includes(step.action)) target(step.target);
    if (step.check) target(step.check.target);
  }
  for (const check of checks) {
    if (['text', 'value', 'visible', 'hidden', 'count'].includes(check.kind)) target(check.target);
  }
  const warnings = [];
  if (input.serve !== undefined) warnings.push('draft-service-ignored');
  if (!serve) warnings.push('no-managed-service');
  if (!hasPositiveCheck(definition)) warnings.push('negative-only');
  if (!actions.goto) warnings.push('no-navigation');
  if (definition.match === 'loose') warnings.push('loose-symptom');
  if (definition.observeMs === 0) warnings.push('observation-disabled');
  if (locators.cssOnly) warnings.push('css-only-targets');
  if (secrets.missing.length) warnings.push('missing-inputs');
  if (serve && steps.some(step => step.action === 'goto' && new URL(step.url, serve.url).origin !== new URL(serve.url).origin)) {
    warnings.push('outside-service-origin');
  }
  return {
    schema: 'buggps.inspection/v1', status: secrets.missing.length ? 'ENV_BLOCKED' : 'VALID',
    executed: false,
    source: definition.source === 'recorded' ? 'recorded' : 'authored',
    binding: serve ? 'managed' : 'external',
    steps: steps.length, actions, checkpoints: steps.filter(s => s.check).length,
    pinned: steps.filter(s => s.pinned).length, minimizedSteps: minimizedSteps?.length ?? null,
    checks: checks.map(e => e.kind), positive: hasPositiveCheck(definition),
    match: definition.match ?? 'strict', observeMs: definition.observeMs ?? DEFAULT_OBSERVE_MS,
    locators, secrets, warnings,
    next: secrets.missing.length ? 'Set the missing environment variables in your replay process. Keep values out of the draft.'
      : 'Review any warnings, then reproduce against a trusted development server. This inspection did not run the case.',
  };
}

const advice = {
  'draft-service-ignored': 'Only a project configuration or explicit service is used.',
  'no-managed-service': 'External passes cannot establish VERIFIED. Configure a trusted project service for verification.',
  'negative-only': 'Add a positive check of the intended result. Absence alone requires review.',
  'no-navigation': 'Check that the case reaches the intended page.',
  'loose-symptom': 'Loose matching may group different observed values.',
  'observation-disabled': 'Later changes will not be sampled. Set observeMs for asynchronous behaviour.',
  'css-only-targets': 'Consider a role or test id where possible.',
  'missing-inputs': 'Some referenced environment variables are absent.',
  'outside-service-origin': 'Review navigation outside the managed origin before replay.',
};

export function inspectionText(info) {
  return [
    info.status + ' · offline inspection · ' + info.binding,
    info.steps + ' steps · ' + info.checkpoints + ' checkpoints · ' + info.pinned + ' pinned',
    'Checks: ' + info.checks.join(', ') + ' · ' + info.observeMs + ' ms · ' + info.match,
    ...info.secrets.missing.map(name => 'Missing: ' + name),
    ...info.warnings.map(code => '- ' + advice[code]),
    info.next,
  ].join('\n');
}

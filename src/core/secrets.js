// Recognized sensitive inputs (passwords, tokens, card numbers) use references in a recording. The
// step stores a reference, { secret: 'NAME' }, and replay reads BUGGPS_SECRET_NAME from the
// environment of the process that replays. Nothing that holds the value reaches the model.

import { EnvBlockedError } from './errors.js';
import { createHash } from 'node:crypto';

export const secretEnvVar = (name) => `BUGGPS_SECRET_${name}`;

export function secretName(label) {
  const n = String(label ?? '').normalize('NFKD').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '').toUpperCase().slice(0, 40);
  return n || 'FIELD_' + createHash('sha256').update(String(label ?? '')).digest('hex').slice(0, 10).toUpperCase();
}

export const isSecretRef = (v) => Boolean(v && typeof v === 'object' && typeof v.secret === 'string');

/** Returns { ok: true, value } or { ok: false, reason } when the secret is not provided. */
export function resolveValue(v, env = process.env) {
  if (!isSecretRef(v)) return { ok: true, value: v };
  const value = env[secretEnvVar(v.secret)];
  if (value === undefined) return { ok: false, reason: `secret input "${v.secret}" is not provided: set the environment variable ${secretEnvVar(v.secret)} for the process that replays (it is never stored in the case)` };
  return { ok: true, value };
}

const requiresValue = new Set(['fill', 'paste', 'select']);
export function referencedInputs(definition, env = process.env) {
  const names = new Set();
  for (const step of [...definition.steps, ...(definition.minimizedSteps ?? [])]) {
    if (requiresValue.has(step.action) && isSecretRef(step.value)) names.add(secretEnvVar(step.value.secret));
  }
  const required = [...names].sort();
  return { required, missing: required.filter(name => !Object.hasOwn(env, name) || env[name] === undefined) };
}

export function checkReplayInputs(definition) {
  const { missing } = referencedInputs(definition);
  if (missing.length) throw new EnvBlockedError(
    'Missing replay inputs: ' + missing.join(', '),
    'Set the named variables in the replay process. Keep their values out of drafts and chat.',
  );
}

// Only the replay process resolves BUGGPS_SECRET_* references. Copy unrelated
// project configuration without reading the values of excluded properties.
export function childEnvironment(...sources) {
  const env = Object.create(null);
  for (const src of sources) {
    for (const key of Object.keys(src ?? {})) {
      if (!/^BUGGPS_SECRET_/i.test(key)) env[key] = src[key];
    }
  }
  return env;
}

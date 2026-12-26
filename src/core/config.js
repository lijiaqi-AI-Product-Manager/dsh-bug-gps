import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { normalizeServe } from './caselock.js';
import { TestDefinitionError } from './errors.js';
import { validateObserveMs } from './observation.js';

export const CONFIG_FILE = 'buggps.config.json';

export async function readProjectConfig(repoDir) {
  let config;
  try { config = JSON.parse((await readFile(join(repoDir, CONFIG_FILE), 'utf8')).replace(/^\uFEFF/, '')); } catch (err) {
    if (err.code === 'ENOENT') return {};
    throw new TestDefinitionError(CONFIG_FILE + (err instanceof SyntaxError ? ' must contain valid JSON' : ' cannot be read. Check permissions.'));
  }
  if (!config || typeof config !== 'object' || Array.isArray(config)) throw new TestDefinitionError(`${CONFIG_FILE} must contain an object`);
  validateObserveMs(config.observeMs);
  return { ...config, ...(config.serve !== undefined ? { serve: normalizeServe(config.serve) } : {}) };
}

export function applyProjectConfig(definition, config, { observeMs = config.observeMs } = {}) {
  // A draft may be shared between projects. Its embedded command does not
  // authorize execution. CLI and DSH bind a trusted service explicitly.
  const { serve: ignored, ...draft } = definition;
  return { ...draft, ...(observeMs !== undefined ? { observeMs } : {}) };
}

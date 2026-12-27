import { parseArgs } from 'node:util';
import { TestDefinitionError } from '../core/errors.js';
import { validateCaseId } from '../core/case-id.js';
import { httpUrl } from '../core/step-input.js';
import { integerOption } from '../core/execution-budget.js';

export class UsageError extends Error {}
export function requireOption(values, key) {
  if (!values[key]?.trim()) throw new UsageError('missing --' + key);
  return values[key];
}

const options = {
  url: { type: 'string' }, start: { type: 'string', default: '/' }, out: { type: 'string' },
  case: { type: 'string' }, runs: { type: 'string', default: '3' }, strategy: { type: 'string', default: 'units' },
  'max-trials': { type: 'string', default: '80' }, repo: { type: 'string', default: '.' }, id: { type: 'string' },
  serve: { type: 'string' }, 'serve-url': { type: 'string' },
  json: { type: 'boolean', default: false }, 'browser-path': { type: 'string' }, headed: { type: 'boolean', default: false },
  run: { type: 'boolean' }, limit: { type: 'string' }, lang: { type: 'string' },
  attention: { type: 'boolean' },
  standalone: { type: 'boolean' },
  'require-verified': { type: 'boolean', default: false },
  help: { type: 'boolean', short: 'h', default: false },
  version: { type: 'boolean', short: 'v', default: false },
};

function count(value, name, min) {
  if (!/^[0-9]+$/.test(value)) throw new TestDefinitionError(name + ' needs a decimal integer');
  integerOption(Number(value), name, min);
  return Number(value);
}

export function parseCommandLine(args) {
  let parsed;
  try { parsed = parseArgs({ args, allowPositionals: true, options }); }
  catch { throw new UsageError('Unknown option or missing value. See buggps --help.'); }
  const { positionals, values } = parsed;
  const [cmd] = positionals;
  if (values.version || values.help) return parsed;
  if (!cmd) throw new UsageError('A command is required.');
  if (!['demo', 'doctor', 'inspect', 'status', 'report', 'record', 'reproduce', 'minimize', 'lock', 'verify'].includes(cmd)) throw new UsageError('Unknown command.');
  if (values['require-verified'] && cmd !== 'status') throw new UsageError('--require-verified is for status only.');
  if (positionals.length > (cmd === 'demo' ? 2 : 1)) throw new UsageError('Unexpected positional argument.');
  if (['inspect', 'lock', 'reproduce', 'minimize'].includes(cmd)) requireOption(values, 'case');
  if (['verify', 'report'].includes(cmd)) requireOption(values, 'id');
  if (values.limit !== undefined && cmd !== 'report') throw new UsageError('--limit is for report only.');
  if (values.standalone && cmd !== 'doctor') throw new UsageError('--standalone is for doctor only.');
  if (values.run && cmd !== 'demo') throw new UsageError('--run is for demo only.');
  if (values.attention && (cmd !== 'status' || values.json)) throw new UsageError('--attention is for status text only. JSON always includes the complete scope.');
  if (values.lang !== undefined && !['report', 'status'].includes(cmd) && !values.run) throw new UsageError('--lang is for status, report or demo --run.');
  if (cmd === 'report' || cmd === 'status' || values.run) {
    values.lang ??= Intl.DateTimeFormat().resolvedOptions().locale.startsWith('zh') ? 'zh-CN' : 'en';
    if (!['zh-CN', 'en'].includes(values.lang)) throw new TestDefinitionError('--lang must be zh-CN or en');
  }
  if (cmd === 'report') {
    if (values.out !== undefined && !/\.html?$/i.test(values.out)) throw new TestDefinitionError('Use an .html filename for --out');
    values.limit = count(values.limit ?? '10', '--limit', 1);
    if (values.limit > 100) throw new TestDefinitionError('--limit cannot exceed 100');
  }
  if (values.id !== undefined) validateCaseId(values.id);
  if (['record', 'reproduce', 'minimize'].includes(cmd)) requireOption(values, 'url');
  if (values.url !== undefined) httpUrl(values.url, '--url');
  if (cmd === 'record') httpUrl(values.start, '--start', values.url);
  if (values.serve !== undefined || values['serve-url'] !== undefined) {
    requireOption(values, 'serve');
    requireOption(values, 'serve-url');
  }
  values.runs = count(values.runs, '--runs', 1);
  values['max-trials'] = count(values['max-trials'], '--max-trials', 0);
  if (!['units', 'ddmin'].includes(values.strategy)) throw new TestDefinitionError('--strategy must be units or ddmin');
  return parsed;
}

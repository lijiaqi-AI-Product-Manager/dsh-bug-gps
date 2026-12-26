import { TestDefinitionError } from './errors.js';
import { isSecretRef } from './secrets.js';

// Use WHATWG resolution, just as the browser does. Paths are legal only for
// navigation steps. Do not copy rejected URLs (which can contain tokens) to logs.
export function httpUrl(input, field, base) {
  let url;
  if (typeof input === 'string' && input.trim() && !/[\u0000-\u001f\u007f]/u.test(input)) {
    try { url = new URL(input, base); } catch { /* issue one stable error below */ }
  }
  if (!url || !['https:', 'http:'].includes(url.protocol) || url.username || url.password) {
    throw new TestDefinitionError(field + ' needs ' + (base ? 'a path or ' : '') + 'an HTTP(S) URL without embedded credentials');
  }
  return url;
}

export function validateStepValue({ action, url, value }, field) {
  switch (action) {
    case 'goto':
      httpUrl(url, field + '.url', 'http://localhost/');
      break;
    case 'check':
      if (typeof value !== 'boolean') throw new TestDefinitionError(field + '.value must be true or false (a boolean)');
      break;
    case 'key':
    case 'press':
      if (typeof value !== 'string' || !value.length) throw new TestDefinitionError(field + '.value needs a key or shortcut');
      break;
    case 'fill':
    case 'select':
    case 'paste':
      if (typeof value === 'string') return;
      if (isSecretRef(value) && !Array.isArray(value) && Object.keys(value).length === 1 && /^[a-zA-Z0-9_]{1,128}$/.test(value.secret)) return;
      throw new TestDefinitionError(field + '.value needs text or { "secret": "NAME" } with 1–128 letters (A-Z, a-z), digits or underscores');
  }
}

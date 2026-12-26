import { httpUrl } from './step-input.js';

export function originLabel(url) {
  try { return httpUrl(url, 'url').origin; }
  catch { return '(invalid URL)'; }
}

// Probe the exact endpoint, not a page it redirects to. Occupancy and
// reachability have different semantics, so keep the HTTP status.
export async function serverStatus(url, timeoutMs) {
  const endpoint = httpUrl(url, 'url');
  try {
    const response = await fetch(endpoint, { signal: AbortSignal.timeout(timeoutMs), redirect: 'manual' });
    await response.body?.cancel().catch(() => {});
    return response.status;
  } catch { return null; }
}

export async function reachable(url, timeoutMs = 5000) {
  const status = await serverStatus(url, timeoutMs);
  return status !== null && status < 500;
}

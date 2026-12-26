import { createServer } from 'node:net';
import { httpUrl } from './step-input.js';

export function originLabel(url) {
  try { return httpUrl(url, 'url').origin; }
  catch { return '(invalid URL)'; }
}

// Occupancy is a bind check on the exact loopback port. Sending a GET to
// an unknown listener can disclose the configured path and cannot distinguish
// a free port from one owned by a slow service or a non-HTTP process.
export async function servicePortBusy(url) {
  const endpoint = httpUrl(url, 'serve.url');
  const port = Number(endpoint.port || (endpoint.protocol === 'https:' ? 443 : 80));
  const local = endpoint.hostname === 'localhost';
  const hosts = local ? ['127.0.0.1', '::1'] : [endpoint.hostname.replace(/^\[|\]$/g, '')];
  if (!port || !hosts.every(host => host === '127.0.0.1' || host === '::1')) return true;
  for (const host of hosts) {
    const busy = await new Promise(resolve => {
      const listener = createServer(socket => socket.destroy());
      listener.once('error', err => {
        const noIPv6 = host === '::1' && ['EAFNOSUPPORT', 'EADDRNOTAVAIL'].includes(err.code);
        resolve(!(local && noIPv6));
      });
      listener.listen({ host, port, exclusive: true }, () => listener.close(() => resolve(false)));
    });
    if (busy) return true;
  }
  return false;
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

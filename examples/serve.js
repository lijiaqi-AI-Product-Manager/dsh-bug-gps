#!/usr/bin/env node
// Minimal static file server for the seeded examples. Serves files fresh from disk on
// every request, so edits to the served directory are visible on the next page load.
import { createServer } from 'node:http';
import { readFile, realpath, stat } from 'node:fs/promises';
import { extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon',
};

function hidden(segments) {
  return segments.some(s => s.startsWith('.') || /^buggps\.config\.json$/i.test(s));
}

export async function startStaticServer(dir, port = 0) {
  const root = await realpath(dir);
  const server = createServer(async (req, res) => {
    res.setHeader('cache-control', 'no-store');
    res.setHeader('x-content-type-options', 'nosniff');
    if (!/^(?:127\.0\.0\.1|localhost)(?::\d+)?$/i.test(req.headers.host ?? '')) return res.writeHead(403).end();
    if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405, { allow: 'GET, HEAD' }).end();
    let path;
    try { path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); }
    catch { return res.writeHead(400).end(); }
    if (/[\u0000-\u001f\\:]/.test(path)) return res.writeHead(400).end();
    const parts = path === '/' ? ['index.html'] : path.split('/').filter(Boolean);
    if (!parts.length || hidden(parts)) return res.writeHead(404).end();
    try {
      const file = await realpath(join(root, ...parts));
      const local = relative(root, file);
      if (!local || isAbsolute(local) || hidden(local.split(sep))) return res.writeHead(404).end();
      const info = await stat(file);
      if (!info.isFile()) return res.writeHead(404).end();
      const body = req.method === 'HEAD' ? null : await readFile(file);
      res.writeHead(200, {
        'content-type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
        'content-length': body?.length ?? info.size,
      });
      res.end(body);
    } catch {
      res.writeHead(404).end('not found');
    }
  });
  return new Promise((ok, fail) => {
    server.once('error', fail);
    server.listen(port, '127.0.0.1', () => {
      const { port: p } = server.address();
      ok({ url: `http://127.0.0.1:${p}/`, close: () => new Promise((r) => server.close(r)) });
    });
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2] ?? join(fileURLToPath(new URL('.', import.meta.url)), 'cart-shop');
  const { url } = await startStaticServer(dir, Number(process.argv[3] ?? 5180));
  console.log(`serving ${dir} at ${url}`);
}

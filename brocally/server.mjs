// 노트북에서 돌리기: npm install 후 npm start
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';
import { join, normalize, extname, sep } from 'node:path';
import * as webpush from 'web-push';
import { createApi } from './lib/core.mjs';
import { fileStore } from './lib/file-store.mjs';
const here = fileURLToPath(new URL('.', import.meta.url)), PUB = join(here, 'public'), PORT = Number(process.env.PORT) || 8080;
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml' };
const api = createApi({ store: fileStore(process.env.DB_FILE || join(here, 'data', 'db.json')), env: process.env, webpush });
setInterval(() => api.purge().catch(console.error), 36e5).unref();
createServer(async (q, r) => {
  try {
    const u = new URL(q.url, 'http://' + (q.headers.host || 'localhost'));
    if (u.pathname.startsWith('/api/')) {
      const c = []; let n = 0; for await (const x of q) { n += x.length; if (n > 2e5) { r.writeHead(413).end(); return; } c.push(x); }
      const a = await api.handle(new Request(u, { method: q.method, headers: q.headers, body: ['GET', 'HEAD'].includes(q.method) ? undefined : Buffer.concat(c) }), q.socket.remoteAddress);
      r.writeHead(a.status, Object.fromEntries(a.headers)).end(Buffer.from(await a.arrayBuffer())); return;
    }
    const f = normalize(join(PUB, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)));
    if (!f.startsWith(PUB + sep)) { r.writeHead(404).end(); return; }
    const b = await readFile(f); r.writeHead(200, { 'content-type': TYPE[extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' }).end(b);
  } catch (e) { if (!r.headersSent) r.writeHead(e?.code === 'ENOENT' || e?.code === 'EISDIR' ? 404 : 400); r.end(); }
}).listen(PORT, () => {
  console.log(`브로컬리가 켜졌습니다: http://localhost:${PORT}`);
  for (const a of Object.values(networkInterfaces()).flat()) if (a?.family === 'IPv4' && !a.internal) console.log(`같은 와이파이의 휴대폰에서: http://${a.address}:${PORT}`);
});

// O jogo e as salas neste PC: serve a pasta do projeto e a API, com tudo na memória.
//
//   node tools/servidor.mjs [porta]        padrão 5180
//
// Só escuta em 127.0.0.1: ninguém da rede alcança, e o Windows não pergunta do firewall.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { criaSalas } from '../servidor/salas.js';
import { guardaMemoria } from '../servidor/guardas/memoria.js';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), PORTA = Number(process.argv[2]) || 5180;
const TIPO = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.mp4': 'video/mp4', '.webm': 'video/webm',
};
const atende = criaSalas({ guarda: guardaMemoria() }); // sem servidor de ICE: na mesma máquina não precisa

// O arquivo pedido, ou null se sai da pasta ou é escondido (.git, .claude, .env).
function arquivo(caminho) {
  let rel;
  try { rel = decodeURIComponent(caminho); } catch { return null; }
  if (rel.includes('\0') || rel.split(/[\\/]/).some((p) => p.startsWith('.') || p.includes(':'))) return null;
  const f = path.join(RAIZ, rel.endsWith('/') ? rel + 'index.html' : rel);
  return f.startsWith(RAIZ + path.sep) ? f : null;
}

async function api(q, r) {
  const h = new Headers();
  for (const [k, v] of Object.entries(q.headers)) if (typeof v === 'string') h.set(k, v);
  const temCorpo = q.method !== 'GET' && q.method !== 'HEAD';
  const s = await atende(new Request(`http://127.0.0.1:${PORTA}${q.url}`, { method: q.method, headers: h, body: temCorpo ? q : undefined, duplex: 'half' }));
  r.writeHead(s.status, Object.fromEntries(s.headers));
  r.end(await s.text());
}

http.createServer(async (q, r) => {
  try {
    if (q.url.startsWith('/api/')) return await api(q, r);
    const f = q.method === 'GET' || q.method === 'HEAD' ? arquivo(q.url.split(/[?#]/)[0]) : null;
    const b = f && await readFile(f).catch(() => null);
    if (!b) { r.writeHead(404, { 'Cache-Control': 'no-store' }); return r.end(); }
    r.writeHead(200, { 'Content-Type': TIPO[path.extname(f).toLowerCase()] || 'application/octet-stream', 'Content-Length': b.length, 'Cache-Control': 'no-store' });
    r.end(q.method === 'HEAD' ? undefined : b);
  } catch (e) {
    console.error(e);
    if (!r.headersSent) r.writeHead(500);
    r.end();
  }
}).listen(PORTA, '127.0.0.1', () => console.log(`Jogo e salas em http://127.0.0.1:${PORTA}/`));

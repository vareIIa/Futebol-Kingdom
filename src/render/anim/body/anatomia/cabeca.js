// A cabeça medida (cabeca-dados.js): rosto com pálpebras, lábios, orelhas, globos, dentes e língua numa malha só.
//
// Cada ponto tem o lugar de verdade (P) e o canônico (C), o equivalente na forma-base de head.js. É nele
// que cabelo, barba, sobrancelha e os controles do rosto (FIELDS) são definidos: nada disso mudou.
import { CABECA, GIRO, OLHO } from './cabeca-dados.js';
import { baseGrid } from '../head.js';

export { GIRO, OLHO };
const abre = (s, Tipo) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new Tipo(u.buffer); };
const m5 = (s) => Float32Array.from(abre(s, Int16Array), (v) => v * 1e-5);

// Malha: n pontos; P, C (3 cada); H (4: o que o sombreador lê, headP); U (2); W (3: mandíbula, pálpebra -1 a 1, luz);
// Q quadriláteros; cola: [ponto, dono]... dos pontos repetidos na mesma posição (costuras).
function base() {
  const n = CABECA.n, t = abre(CABECA.t, Uint8Array), h = m5(CABECA.h), C = m5(CABECA.c), w = abre(CABECA.w, Uint8Array), W = new Float32Array(n * 3), H = new Float32Array(n * 4);
  for (let i = 0, k = 0; i < n; i++) {
    const tipo = t[i] / 10; W[i * 3] = w[i * 3] / 255; W[i * 3 + 1] = (w[i * 3 + 1] - 128) / 127; W[i * 3 + 2] = w[i * 3 + 2] / 255;
    if (tipo === 1 || tipo === 7) { H.set([C[i * 3], C[i * 3 + 1], C[i * 3 + 2], tipo + (tipo === 1 ? 0.45 * W[i * 3 + 1] : 0)], i * 4); continue; }
    const e = tipo > 7 ? [10, 0.2, 1 / 0.3] : [1 / 0.3, 1 / 0.3, 1 / 0.3]; H.set([h[k] * e[0], h[k + 1] * e[1], h[k + 2] * e[2], tipo], i * 4); k += 3;
  }
  return { n, P: m5(CABECA.p), C, H, W, U: Float32Array.from(abre(CABECA.u, Uint16Array), (v) => v / 30000), Q: abre(CABECA.q, Uint16Array), cola: abre(CABECA.cola, Uint16Array) };
}

// Uma volta de subdivisão (Catmull-Clark na posição; o resto é a média): a malha da vitrine.
function alisa(M) {
  const nf = M.Q.length / 4, dono = new Int32Array(M.n).map((_, i) => i); for (let i = 0; i < M.cola.length; i += 2) dono[M.cola[i]] = M.cola[i + 1];
  for (let i = 0; i < M.n; i++) while (dono[dono[i]] !== dono[i]) dono[i] = dono[dono[i]];
  const campos = [['P', 3], ['C', 3], ['H', 4], ['W', 3], ['U', 2]], O = {}; let n = M.n; const NN = M.n + nf * 5; for (const [k, d] of campos) { O[k] = new Float32Array(NN * d); O[k].set(M[k]); }
  const media = (ids) => { for (const [k, d] of campos) for (let c = 0; c < d; c++) { let s = 0; for (const i of ids) s += O[k][i * d + c]; O[k][n * d + c] = s / ids.length; } return n++; };
  const E = new Map(), PE = new Map(), cola = Array.from(M.cola), Q = [], cf = new Int32Array(nf), soma = new Float64Array(M.n * 3), graus = new Uint16Array(M.n), bs = new Float64Array(M.n * 3), bn = new Uint8Array(M.n), ch = (a, b) => (a < b ? a * 65536 + b : b * 65536 + a);
  const aresta = (a, b, f) => {
    const k = ch(a, b), da = dono[a], db = dono[b], kp = ch(da, db); let e = E.get(k);
    if (e === undefined) { E.set(k, (e = media([a, b]))); const p = PE.get(kp); if (p) { if (p.v !== e) cola.push(e, p.v); } else PE.set(kp, { v: e, a: da, b: db, f: [] }); }
    PE.get(kp).f.push(f); return e;
  };
  for (let f = 0; f < nf; f++) {
    let q = [M.Q[f * 4], M.Q[f * 4 + 1], M.Q[f * 4 + 2], M.Q[f * 4 + 3]]; if (q[3] === q[2]) q = q.slice(0, 3);
    const c = (cf[f] = media(q)), e = q.map((a, i) => aresta(a, q[(i + 1) % q.length], c));
    q.forEach((a, i) => { Q.push(a, e[i], c, e[(i + q.length - 1) % q.length]); const d = dono[a]; for (let k = 0; k < 3; k++) soma[d * 3 + k] += O.P[c * 3 + k]; graus[d]++; });
  }
  // Arestas: meio puxado para as faces; na borda, só o meio. E a parte delas em cada ponto.
  const P = O.P, ar = new Float64Array(M.n * 3), na = new Uint16Array(M.n), V = M.P;
  for (const p of PE.values()) {
    const { v, a, b, f } = p; for (const [x, y] of [[a, b], [b, a]]) { for (let k = 0; k < 3; k++) { const m = (V[a * 3 + k] + V[b * 3 + k]) / 2; ar[x * 3 + k] += m; if (f.length < 2) bs[x * 3 + k] += V[y * 3 + k]; } na[x]++; if (f.length < 2) bn[x]++; }
    if (f.length > 1) for (let k = 0; k < 3; k++) P[v * 3 + k] = (V[a * 3 + k] + V[b * 3 + k] + P[f[0] * 3 + k] + P[f[1] * 3 + k]) / 4;
  }
  for (let i = 0; i < M.n; i++) if (dono[i] === i && graus[i]) for (let k = 0; k < 3; k++) { const v = V[i * 3 + k], g = graus[i]; P[i * 3 + k] = bn[i] ? (bn[i] === 2 ? v * 0.75 + bs[i * 3 + k] * 0.125 : v) : (soma[i * 3 + k] / g + (2 * ar[i * 3 + k]) / na[i] + (g - 3) * v) / g; }
  for (let i = 0; i < cola.length; i += 2) { let d = cola[i + 1]; if (d < M.n) d = dono[d]; for (let k = 0; k < 3; k++) P[cola[i] * 3 + k] = P[d * 3 + k]; }
  for (const [k, d] of campos) O[k] = O[k].slice(0, n * d);
  return { n, ...O, Q: Uint32Array.from(Q), cola: Uint32Array.from(cola) };
}
// Triângulos: a diagonal mais curta de cada quadrilátero.
function triangulos({ P, Q }) {
  const I = [], d = (a, b) => (P[a * 3] - P[b * 3]) ** 2 + (P[a * 3 + 1] - P[b * 3 + 1]) ** 2 + (P[a * 3 + 2] - P[b * 3 + 2]) ** 2;
  for (let i = 0; i < Q.length; i += 4) { const a = Q[i], b = Q[i + 1], c = Q[i + 2], e = Q[i + 3]; if (c === e) I.push(a, b, c); else if (d(a, c) <= d(b, e)) I.push(a, b, c, a, c, e); else I.push(a, b, e, b, c, e); }
  return Uint32Array.from(I);
}
const prontas = [];
// fina: a da vitrine. O resultado é um só para todos: não escrever nele.
export function malhaCabeca(fina) {
  const q = fina ? 1 : 0; if (prontas[q]) return prontas[q];
  const M = fina ? alisa(malhaCabeca(false)) : base(); M.I = triangulos(M); return (prontas[q] = M);
}

// ---------- do canônico para o de verdade ----------
let DESL = null;
// Quanto o ponto canônico da coordenada (u, t) da textura anda até a pele nova.
export function desloca(u, t, o) {
  if (!DESL) DESL = Float32Array.from(abre(CABECA.desl, Int16Array), (v) => v * 1e-6);
  const m = CABECA.mn, x = Math.min(m - 1e-4, Math.max(0, u) * m), y = Math.min(m - 1e-4, Math.max(0, t) * m), i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, a = (j * (m + 1) + i) * 3, b = a + (m + 1) * 3;
  for (let c = 0; c < 3; c++) o[c] = (DESL[a + c] * (1 - fx) + DESL[a + 3 + c] * fx) * (1 - fy) + (DESL[b + c] * (1 - fx) + DESL[b + 3 + c] * fx) * fy;
  return o;
}
// A grade G (head.js) levada para a pele nova.
export function naPele(G) {
  if (G.pele) return G.pele;
  const P = new Float32Array(G.P), o = [0, 0, 0];
  for (let j = 0; j < G.R; j++) for (let k = 0; k < G.W; k++) { const i = (j * G.W + k) * 3; desloca(k / G.N, G.T[j], o); P[i] += o[0]; P[i + 1] += o[1]; P[i + 2] += o[2]; }
  return (G.pele = P);
}
export { baseGrid };

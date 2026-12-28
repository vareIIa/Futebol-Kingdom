// Lê a malha do MakeHuman (CC0) e monta um corpo com o porte pedido.
// Saída no eixo do jogo: x para a frente, y para cima, z para a direita da pessoa, em metros, com 1,80 m de altura.
import fs from 'node:fs'; import zlib from 'node:zlib'; import path from 'node:path';
export const PASTA = process.env.MH || path.resolve(import.meta.dirname, '../../modelos/corpo-base');
const linhas = (t) => t.split(/\r?\n/);
let OBJ = null;
function obj() {
  if (OBJ) return OBJ; const V = [], F = [], G = {}; let g = '';
  for (const l of linhas(fs.readFileSync(path.join(PASTA, 'base.obj'), 'utf8'))) {
    if (l.startsWith('v ')) { const p = l.split(/\s+/); V.push(+p[1], +p[2], +p[3]); }
    else if (l.startsWith('g ')) g = l.slice(2).trim();
    else if (l.startsWith('f ')) { const f = l.trim().split(/\s+/).slice(1).map((x) => parseInt(x) - 1); (G[g] = G[g] || []).push(f); }
  }
  return (OBJ = { V: Float64Array.from(V), G });
}
const cache = new Map();
function alvo(n) {
  if (cache.has(n)) return cache.get(n); const o = [];
  for (const l of linhas(zlib.gunzipSync(fs.readFileSync(path.join(PASTA, 'alvos', n + '.target.gz'))).toString('utf8'))) { if (!l || l[0] === '#') continue; const p = l.trim().split(/\s+/); if (p.length >= 4) o.push([+p[0], +p[1], +p[2], +p[3]]); }
  cache.set(n, o); return o;
}
// musculo, peso: 0 a 1 (0,5 = médio); ideal: proporções de atleta; extra: { alvo: quanto }.
export function corpo({ musculo = 0.5, peso = 0.5, ideal = 0, extra = {} } = {}) {
  const { V, G } = obj(), P = Float64Array.from(V), soma = (n, k) => { if (k) for (const [i, x, y, z] of alvo(n)) { P[i * 3] += x * k; P[i * 3 + 1] += y * k; P[i * 3 + 2] += z * k; } };
  for (const r of ['african', 'asian', 'caucasian']) soma(`macrodetails/${r}-male-young`, 1 / 3);
  const tri = (v) => ({ min: Math.max(0, 1 - 2 * v), average: 1 - Math.abs(2 * v - 1), max: Math.max(0, 2 * v - 1) }), M = tri(musculo), W = tri(peso);
  for (const m in M) for (const w in W) { const k = M[m] * W[w]; soma(`macrodetails/universal-male-young-${m}muscle-${w}weight`, k); soma(`macrodetails/proportions/male-young-${m}muscle-${w}weight-idealproportions`, k * ideal); }
  for (const n in extra) if (/^(arms|legs|hands)\//.test(n)) for (const s of ['l', 'r']) soma(n.replace('/', `/${s}-`), extra[n]); else soma(n, extra[n]);
  // MakeHuman: x para a esquerda da pessoa, y para cima, z para a frente, em decímetros.
  let y0 = 1e9, y1 = -1e9; const usa = new Set(G.body.flat()); for (const i of usa) { y0 = Math.min(y0, P[i * 3 + 1]); y1 = Math.max(y1, P[i * 3 + 1]); }
  const e = 1.8 / (y1 - y0), Q = new Float64Array(P.length); for (let i = 0; i < P.length; i += 3) { Q[i] = P[i + 2] * e; Q[i + 1] = (P[i + 1] - y0) * e; Q[i + 2] = -P[i] * e; }
  const J = {}; for (const g in G) if (g.startsWith('joint-')) { const s = [...new Set(G[g].flat())], c = [0, 0, 0]; for (const i of s) for (let k = 0; k < 3; k++) c[k] += Q[i * 3 + k] / s.length; J[g.slice(6)] = c; }
  const T = []; for (const f of G.body) { T.push([f[0], f[1], f[2]]); if (f.length > 3) T.push([f[0], f[2], f[3]]); }
  return { P: Q, T, F: G.body, J, usa };
}
export const PORTES = {
  // b do jogo (-1 magro, 0 atleta, 1 forte)
  '-1': { musculo: 0.60, peso: 0.36, ideal: 0.55, extra: { 'torso/torso-vshape-incr': 0.15 } },
  '0': { musculo: 0.78, peso: 0.46, ideal: 0.70, extra: { 'torso/torso-vshape-incr': 0.25 } },
  '1': { musculo: 0.97, peso: 0.58, ideal: 0.75, extra: { 'torso/torso-vshape-incr': 0.30 } },
};

// A roupa de um porte como grade de pontos, pronta para as texturas do tecido (pano.js).
// Cada peça diz a própria forma (gradeCamisa, gradeManga, gradePerna); aqui saem, por ponto:
//   rep: lugar na pose da malha e quanto pode sair dali    nor: normal e quanto pode entrar
//   oss, pes: ossos (índice em OSSOS) e pesos              lad: comprimento do pano até os vizinhos
//   tir: tirante até a linha presa, raio a mais em volta da coxa, 1 = passa por cima dela, e o
//        ponto do calção que fica por baixo (x + 128 y no bloco, mais 1; 0 = nenhum); no
//        calção, quanto cada perna fica do seu lado (-p a esquerda, -2 - p a direita)
import { lado } from './braco.js';
import { gradePerna } from './calcao.js';
import { gradeCamisa, gradeManga } from './camisa.js';
import { BONES } from './geo.js';
import { OSSOS } from './panoglsl.js';
import { BLOCO } from './pecas.js';
import { medidas } from './shape.js';

const OI = new Map(OSSOS.map((n, i) => [BONES.indexOf(n), i]));
const cache = new Map();

export function grades(L) { const S = gradesPassos(L); for (;;) { const r = S.next(); if (r.done) return r.value; } }

// A mesma, aos pedaços (uns 10 ms no total): index.js adianta a de quem está em campo e no banco.
export function* gradesPassos(L) {
  const key = [L.hs, L.W, L.b, !!(L.gk || L.long || L.suit), !!L.suit, !!L.gk, ...(L.rua ? [L.rua.cima, L.rua.baixo, L.rua.pulso] : [])].join('|');
  let G = cache.get(key);
  if (!G) { G = yield* monta(L); cache.set(key, G); if (cache.size > 40) cache.delete(cache.keys().next().value); }
  return G;
}

function* monta(L) {
  const C = medidas({ hs: L.hs, W: L.W, b: L.b, gk: L.gk, long: L.long, suit: L.suit, rua: L.rua, lod: 0, fine: true });
  const [bw, bh] = BLOCO, novo = () => new Float32Array(bw * bh * 4), G = { rep: novo(), nor: novo(), oss: novo(), pes: novo(), lad: novo(), tir: novo(), pecas: [] };
  const pecas = [gradeCamisa(C)]; yield;
  for (const s of [-1, 1]) pecas.push(gradeManga(C, s, lado(C, s)));
  if (!C.comprida) for (const s of [-1, 1]) pecas.push(gradePerna(C, s));
  yield;
  for (const g of pecas) { yield* peca(G, g, bw); G.pecas.push(g.P); yield; }
  if (!C.comprida) yield* sobre(G, pecas[0], pecas.slice(-2), bw);
  return G;
}

// A camisa cobre o calção: para cada ponto dela abaixo do cós, o do calção mais perto.
function* sobre(G, camisa, pernas, bw) {
  const { rep, nor, tir } = G, C = camisa.P;
  for (let j = 0; j < C.l; j++) for (let k = 0; k < C.c; k++) {
    const i = ((C.y + j) * bw + C.x + k) * 4, x = rep[i], y = rep[i + 1], z = rep[i + 2]; let perto = 0.055 * 0.055, qual = 0;
    for (const { P } of pernas) for (let b = 1; b < P.l; b++) for (let a = 0; a < P.c; a++) {
      const q = ((P.y + b) * bw + P.x + a) * 4, dx = rep[q] - x, dy = rep[q + 1] - y, dz = rep[q + 2] - z, d = dx * dx + dy * dy * 2.5 + dz * dz;
      // (O lado de dentro das pernas não conta.)
      if (d < perto && nor[q] * nor[i] + nor[q + 1] * nor[i + 1] + nor[q + 2] * nor[i + 2] > 0.4) { perto = d; qual = P.x + a + (P.y + b) * 128 + 1; }
    }
    tir[i + 3] = qual; if (k === C.c - 1 && j % 6 === 5) yield;
  }
}

function* peca(G, g, bw) {
  const { c, l } = g.P, at = (k, j) => ((g.P.y + j) * bw + g.P.x + ((k % c) + c) % c) * 4, { rep, nor } = G;
  for (let j = 0; j < l; j++) {
    if (j % 12 === 11) yield;
    const p = g.anel(j);
    for (let k = 0; k < c; k++) {
      const i = at(k, j), x = p[k * 3], y = p[k * 3 + 1], z = p[k * 3 + 2], w = g.pesos(j, k, x, y, z), a = [];
      rep[i] = x; rep[i + 1] = y; rep[i + 2] = z; rep[i + 3] = g.sai(j, x, y, z);
      for (let q = 0; q < w.length; q += 2) if (w[q + 1] > 1e-4) a.push([OI.get(w[q]), w[q + 1]]);
      a.sort((m, n) => n[1] - m[1]); a.length = Math.min(4, a.length);
      const t = a.reduce((s, e) => s + e[1], 0);
      for (let q = 0; q < 4; q++) { G.oss[i + q] = q < a.length ? a[q][0] : 0; G.pes[i + q] = q < a.length ? a[q][1] / t : 0; }
    }
  }
  // Normais pela própria grade; o lado de fora é o que se afasta do meio do anel.
  const d = (a, b, o) => { o[0] = rep[b] - rep[a]; o[1] = rep[b + 1] - rep[a + 1]; o[2] = rep[b + 2] - rep[a + 2]; return Math.hypot(o[0], o[1], o[2]); };
  const u = [0, 0, 0], v = [0, 0, 0]; yield;
  for (let j = 0; j < l; j++) {
    let cx = 0, cy = 0, cz = 0, lados = 0; const N = [];
    for (let k = 0; k < c; k++) { const i = at(k, j); cx += rep[i] / c; cy += rep[i + 1] / c; cz += rep[i + 2] / c; }
    for (let k = 0; k < c; k++) {
      const i = at(k, j); d(at(k - 1, j), at(k + 1, j), u); d(at(k, Math.max(0, j - 1)), at(k, Math.min(l - 1, j + 1)), v);
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], m = Math.hypot(...n) || 1;
      for (let q = 0; q < 3; q++) n[q] /= m;
      lados += n[0] * (rep[i] - cx) + n[1] * (rep[i + 1] - cy) + n[2] * (rep[i + 2] - cz); N.push(n);
    }
    for (let k = 0; k < c; k++) { const i = at(k, j), s = lados < 0 ? -1 : 1; for (let q = 0; q < 3; q++) nor[i + q] = N[k][q] * s; nor[i + 3] = g.entra(j, rep[i], rep[i + 1], rep[i + 2]); }
  }
  // Comprimentos do pano: os da forma com a folga do corte (é dela que saem as dobras).
  const solto = new Float32Array(c);
  for (let j = 0; j < l; j++) {
    const [fu, fv] = g.folga(j), n = Math.min(l - 1, j + 1);
    for (let k = 0; k < c; k++) {
      const i = at(k, j), f = (fu + fv) / 2;
      G.lad[i] = d(i, at(k + 1, j), u) * fu; G.lad[i + 1] = d(i, at(k, n), u) * fv; G.lad[i + 2] = d(i, at(k + 1, n), u) * f; G.lad[i + 3] = d(at(k + 1, j), at(k, n), u) * f;
      G.tir[i] = j ? solto[k] * 1.01 : 0; G.tir[i + 1] = g.coxa; G.tir[i + 2] = g.tipo; G.tir[i + 3] = g.meio ? g.meio(j) : 0;
      solto[k] += G.lad[i + 1];
    }
  }
}

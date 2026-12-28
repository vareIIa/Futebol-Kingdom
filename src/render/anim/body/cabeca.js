// Cabeça de cada um: rosto, orelhas, cabelo, barba e faixa colados numa peça.
//
// Em dois passos: headTemplate monta tudo que não depende das medidas do rosto
// (grade, orelhas, cabelo, barba, faixa: textura, pesos, triângulos) e shapeHead
// escreve posição e normal para um rosto. Arrastar um controle refaz só o segundo.
// look: o que makeLook (index.js) devolve. q: 1 vitrine, 0,5 perto, 0 longe.
import { R, uvOf } from './atlas.js';
import { BEARD, beardMask } from './face.js';
import { EYE, HEAD_X, HEAD_Y, baseGrid, deform, deformPt, earMesh, gridIndex, headWeight, jawWeight, skullDist, sobQueixo } from './head.js';
import { GIRO, OLHO, malhaCabeca, naPele } from './anatomia/cabeca.js';
import { RISE, beardSteps, hairSteps, shape as shapeHair } from './hair.js';
import { BI, clamp, faceNormals, smooth } from './geo.js';
import { assenta, naCabeca } from './roupa/chapeu.js';

export function headTemplate(look, q) { const S = templateSteps(look, q); for (;;) { const r = S.next(); if (r.done) return r.value; } }
export function* templateSteps(look, q) { // o mesmo, aos pedaços
  // De perto, a cabeça medida (com orelhas, globos e boca); de longe, a grade simples encostada nela.
  const near = q > 0.4, G = near ? malhaCabeca(q > 0.9) : cabecaLonge(), C = G.C, nG = G.P.length / 3; yield;
  const ears = near ? [] : [-1, 1].map((s) => earMesh({}, s, look.ears, true)), parts = [yield* hairSteps(look.hairStyle, look.seed, q)]; yield;
  if (look.chapeu) assenta(parts[0], look.chapeu);
  parts.push(yield* beardSteps(look.beardStyle, look.seed, q)); yield;
  if (look.band) parts.push(headband(look.bandLift, near));
  if (look.chapeu || look.oculos) parts.push({ ...naCabeca(look), noAtlas: true });
  const nE = near ? 0 : ears[0].P.length / 3; let n = nG + 2 * nE, m = 0, free = 0; const Ig = near ? G.I : gridIndex(G);
  for (const M of parts) { n += M.P.length / 3; free += M.P.length; m += M.I.length; }
  m += Ig.length + (near ? 0 : ears[0].I.length * 2);
  const T = { q, near, G, Ig, nG, nE, n, UV: new Float32Array(n * 2), SI: new Uint8Array(n * 4), SW: new Float32Array(n * 4), FX: new Float32Array(n * 4), HP: new Float32Array(n * 4), I: new Uint32Array(m),
    free: new Float32Array(free), freeN: new Float32Array(free), F: {}, D: new Float32Array(nG * 3), N: new Float32Array(nG * 3), rise: null };
  const head = BI.head, neck = BI.neck, spine = BI.spine, jaw = BI.jaw, uv = [0, 0]; let v = 0, k = 0;
  const w = (i, a, wa, b = 0, wb = 0, c = 0, wc = 0) => { const j = i * 4; T.SI[j] = a; T.SW[j] = wa; T.SI[j + 1] = b; T.SW[j + 1] = wb; T.SI[j + 2] = c; T.SW[j + 2] = wc; };
  const fx = (i, ao, skin, rough) => { const j = i * 4; T.FX[j + 1] = ao; T.FX[j + 2] = skin; T.FX[j + 3] = rough; };
  const at = (i, rect, a, b) => { uvOf(rect, a, b, uv, 0); T.UV[i * 2] = uv[0]; T.UV[i * 2 + 1] = uv[1]; };
  const tri = (I) => { for (let i = 0; i < I.length; i++) T.I[k++] = I[i] + v; };
  // Rosto e pescoço.
  tri(Ig);
  for (let i = 0; i < nG; i++) {
    const x = C[i * 3], y = C[i * 3 + 1], z = C[i * 3 + 2], tipo = near ? Math.round(G.H[i * 4 + 3]) : 1;
    if (near) T.HP.set(G.H.subarray(i * 4, i * 4 + 4), i * 4);
    if (tipo > 1) { // orelha, globo do olho, boca por dentro
      const j = G.W[i * 3]; w(i, head, 1 - j, jaw, j); at(i, R.skin, 0.5, 0.5); fx(i, G.W[i * 3 + 2], tipo === 7 ? 0.6 : 1, 0.55); continue;
    }
    const t = headWeight(x, y), j = near ? G.W[i * 3] : jawWeight(x, y, z);
    if (t >= 1) w(i, head, 1 - j, jaw, j); else if (t > 0.5) w(i, neck, 2 - 2 * t, head, (2 * t - 1) * (1 - j), jaw, (2 * t - 1) * j); else w(i, spine, 1 - 2 * t, neck, 2 * t);
    if (near) at(i, R.head, G.U[i * 2], 1 - G.U[i * 2 + 1]); else at(i, R.head, (i % G.W) / G.N, 1 - G.T[Math.floor(i / G.W)]);
    // Sob o queixo e junto da gola a luz chega menos (a gola da roupa de rua é aberta).
    fx(i, (1 - sobQueixo(x, y) - (look.rua ? 0 : 0.30) * smooth(-0.125, -0.150, y)) * (near ? G.W[i * 3 + 2] : 1), 1, 0.52);
    if (!near) { T.HP[i * 4] = x; T.HP[i * 4 + 1] = y; T.HP[i * 4 + 2] = z; T.HP[i * 4 + 3] = 1; }
  }
  v = nG; yield;
  const bl = BEARD[look.beardStyle][1];
  if (bl) { T.rise = new Float32Array(nG); for (let i = 0; i < nG; i++) { const a = near && G.H[i * 4 + 3] > 1.5 ? 0 : beardMask(look.beardStyle, C[i * 3], C[i * 3 + 1], C[i * 3 + 2]); T.rise[i] = a > 0.02 ? bl * RISE * a : 0; } }
  for (const E of ears) {
    tri(E.I); T.HP.set(E.HP, v * 4);
    for (let i = 0; i < nE; i++) { w(v + i, head, 1); at(v + i, R.skin, 0.5, 0.5); fx(v + i, 1 - 0.45 * E.HP[i * 4], 1, 0.55); }
    v += nE;
  }
  T.ears = ears.map((E) => E.I); T.v1 = v;
  for (const M of parts) {
    const c = M.P.length / 3, o = (v - T.v1) * 3; tri(M.I); T.HP.set(M.HP, v * 4); T.free.set(M.P, o); T.freeN.set(M.N, o);
    for (let i = 0; i < c; i++) {
      // Cabelo comprido: a ponta segue mais o tronco que a cabeça.
      const t = M.UV ? 0 : 0.7 * smooth(-0.09, -0.21, M.P[i * 3 + 1]);
      w(v + i, head, 1 - t, spine, t); fx(v + i, 1, M.UV ? 0 : -1, M.UV ? 0.88 : 0.66);
      if (M.noAtlas) { T.UV[(v + i) * 2] = M.UV[i * 2]; T.UV[(v + i) * 2 + 1] = M.UV[i * 2 + 1]; }
      else if (M.UV) at(v + i, R.band, M.UV[i * 2], M.UV[i * 2 + 1]);
      else if (M.HU.length) at(v + i, R.head, M.HU[i * 2], 1 - M.HU[i * 2 + 1]);
      else at(v + i, R.hair, 0.1 + 0.8 * M.HP[i * 4 + 2], clamp(M.HP[i * 4 + 1], 0, 1));
    }
    v += c;
  }
  return T;
}

// Posição e normal da cabeça T para o rosto de look, a partir do vértice at.
export function shapeHead(T, look, P, N, at = 0) { const S = shapeSteps(T, look, P, N, at); while (!S.next().done); }
export function* shapeSteps(T, look, P, N, at = 0) { // o mesmo, aos pedaços
  const { G, D, nG } = T, w = look.faceW, Yc = 1.03 + (HEAD_Y - 1.03) * look.hs, n = nG * 3, Ng = T.N;
  deform(G, w, D); if (T.near) orelhas(G, D, look.ears); yield;
  const normals = () => {
    Ng.fill(0); faceNormals(D, T.Ig, Ng);
    // Pontos repetidos (nuca, orelha, canto da boca): a normal é a soma das partes.
    if (T.near) { const L = G.cola; for (let i = 0; i < L.length; i += 2) for (let c = 0; c < 3; c++) Ng[L[i + 1] * 3 + c] += Ng[L[i] * 3 + c]; for (let i = 0; i < L.length; i += 2) for (let c = 0; c < 3; c++) Ng[L[i] * 3 + c] = Ng[L[i + 1] * 3 + c]; return; }
    // Costura da nuca e moleira: normal média.
    const W = G.W, avg = (a, b) => { for (let c = 0; c < 3; c++) Ng[a + c] = Ng[b + c] = (Ng[a + c] + Ng[b + c]) / 2; };
    for (let j = 1; j < G.R; j++) avg(j * W * 3, (j * W + G.N) * 3);
    let x = 0, y = 0, z = 0; for (let q = 0; q < W; q++) { x += Ng[q * 3]; y += Ng[q * 3 + 1]; z += Ng[q * 3 + 2]; }
    const m = Math.hypot(x, y, z) || 1; for (let q = 0; q < W; q++) { Ng[q * 3] = x / m; Ng[q * 3 + 1] = y / m; Ng[q * 3 + 2] = z / m; }
  };
  normals(); yield;
  // Barba fechada: a própria pele sobe, sem casca separada e sem borda.
  if (T.rise) { for (let i = 0; i < nG; i++) { const h = T.rise[i]; if (h) { D[i * 3] += Ng[i * 3] * h; D[i * 3 + 1] += Ng[i * 3 + 1] * h; D[i * 3 + 2] += Ng[i * 3 + 2] * h; } } normals(); }
  let o = at * 3;
  const place = (S) => { for (let i = 0; i < S.length; i += 3, o += 3) { P[o] = S[i] + HEAD_X; P[o + 1] = S[i + 1] + Yc; P[o + 2] = S[i + 2]; } };
  N.set(Ng, o); place(D); yield;
  if (!T.near) for (const s of [-1, 1]) {
    const E = earMesh(w, s, look.ears, !T.near), nE = new Float32Array(E.P.length), W = T.near ? 27 : 9; faceNormals(E.P, E.I, nE);
    for (let i = 0; i < T.nE; i += W) { const a = i * 3, b = (i + W - 1) * 3; for (let c = 0; c < 3; c++) nE[a + c] = nE[b + c] = (nE[a + c] + nE[b + c]) / 2; }
    N.set(nE, o); place(E.P);
  }
  yield; if (T.free.length) { N.set(T.freeN, o); place(shapeHair(T.free, w, T.q > 0.9 ? T.F : null)); }
}
export function buildHeadPart(look, q) {
  const T = headTemplate(look, q), P = new Float32Array(T.n * 3), N = new Float32Array(T.n * 3);
  shapeHead(T, look, P, N);
  return { P, N, UV: T.UV, SI: T.SI, SW: T.SW, FX: T.FX, HP: T.HP, I: T.I };
}

// A grade simples, na forma da cabeça medida. C: o lugar canônico de cada ponto.
let LONGE = null;
function cabecaLonge() { if (LONGE) return LONGE; const G = baseGrid(12, 14), P = naPele(G); let n = 0, d = 9;
  for (let i = 0; i < P.length; i += 3) { const e = Math.hypot(G.P[i] - 0.113, G.P[i + 1] + 0.033, G.P[i + 2]); if (e < d) { d = e; n = i; } }
  P[n] = 0.1115; P[n + 1] = -0.0365; P[n + 2] = 0; // (a ponta do nariz tem ponto próprio: some na média de uma grade tão aberta)
  return (LONGE = { ...G, P, C: G.P, fields: null }); }
// Controle da orelha (0 a 1): tamanho e quanto ela abre, em volta de onde se prende ao rosto.
function orelhas(G, D, quanto) {
  const k = 0.12 * (quanto - 0.5) * 2, g = 0.20 * (quanto - 0.5) * 2; if (!k) return;
  for (let i = 0; i < G.n; i++) {
    if (G.H[i * 4 + 3] !== 3) continue; const e = G.H[i * 4 + 1], s = D[i * 3 + 2] < 0 ? -1 : 1, x = D[i * 3] + 0.004, y = D[i * 3 + 1] + 0.018, z = D[i * 3 + 2] * s - 0.072, q = 1 + k * e, a = g * e, c = Math.cos(a), n = Math.sin(a);
    D[i * 3] = -0.004 + (x * c + z * n) * q; D[i * 3 + 1] = -0.018 + y * q; D[i * 3 + 2] = s * (0.072 + (z * c - x * n) * q);
  }
}
// Centro do olho direito na pose de repouso e quanto a pálpebra gira para fechar (uOlho, em face.js).
export function centroOlho(look, o) {
  const w = look.faceW, f = OLHO[0] + 0.015, em = (y) => deformPt(w, f, y, EYE.z, [0, 0, 0])[1], p = deformPt(w, f, OLHO[1], OLHO[2], [0, 0, 0]);
  // (olho maior abre mais: a pálpebra anda na mesma medida)
  return o.set(p[0] - 0.015 + HEAD_X, p[1] + 1.03 + (HEAD_Y - 1.03) * look.hs, p[2], GIRO * 1.04 * (em(EYE.y + 0.0066) - em(EYE.y - 0.0050)) / 0.0116);
}

// Faixa na cabeça: tira elástica em volta do crânio, por cima do cabelo.
function headband(lift, near) {
  const NS = near ? 64 : 14, P = [], HP = [], UV = [], I = [], n = [0, 0, 0], K = [[-0.0095, 0.0006], [-0.0085, 0.0026], [0, 0.0032], [0.0085, 0.0026], [0.0095, 0.0006]];
  for (const [j, [dy, h]] of K.entries()) for (let k = 0; k <= NS; k++) {
    const a = (k / NS) * 2 * Math.PI, y = 0.044 + 0.022 * Math.cos(a) + dy, dx = Math.cos(a), dz = Math.sin(a);
    let r = 0.08; for (let i = 0; i < 6; i++) r -= skullDist(-0.012 + dx * r, y, dz * r, n);
    r += h + lift * smooth(0.95, 0.2, dx);
    P.push(-0.012 + dx * r, y, dz * r); HP.push(1, 0, 0, 0); UV.push(k / NS, j / 4);
  }
  for (let j = 0; j < K.length - 1; j++) for (let k = 0; k < NS; k++) { const a = j * (NS + 1) + k, b = a + 1, c = a + NS + 1, d = c + 1; I.push(a, c, b, b, c, d); }
  const N = new Float32Array(P.length); faceNormals(P, I, N);
  return { P, N, HP, UV, I };
}

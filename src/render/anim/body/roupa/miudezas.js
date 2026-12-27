// O que se prende por cima da roupa: corrente e chave no pescoço, relógio no pulso esquerdo.
import { AX, AY, range, ring, smooth } from '../geo.js';
import { lado } from '../braco.js';
import { cruz, fio, mais, noTronco, norma } from './cima.js';
import { RUA } from './moldes.js';

const METAL = [-1, 0.3];

export function miudezas(g, C) {
  const { pescoco, pulso } = C.L.rua;
  if (pescoco) corrente(g, C, pescoco === 'chave');
  if (pulso) relogio(g, C);
}

// Caída na frente como corrente de verdade e, atrás, deitada na gola. Os elos são o próprio fio,
// ora largo de frente, ora de lado.
function corrente(g, C, chave) {
  const S = noTronco(C), h0 = chave ? 1.350 : 1.392, zl = 0.074, hl = 1.528, meia = [];
  for (const t of range(0, 1, 26)) { const z = zl * t; meia.push([S.em(h0, z) , h0 + (hl - h0) * (0.30 * t * t + 0.70 * Math.pow(t, 1.25)), z]); }
  const caminho = [];
  for (const s of [1, -1]) {
    const L = meia.map(([, h, z]) => [S.em(h, z * s), h]), [uf, hf] = L[L.length - 1], fim = s > 0 ? -0.25 : 0.75;
    for (const t of range(0, 1, 26).slice(1)) L.push([uf + (fim - uf) * t, hf + (1.541 - hf) * smooth(0, 0.5, t)]);
    caminho.push(L);
  }
  const linha = [...caminho[0].reverse(), ...caminho[1].slice(1)].map(([u, h]) => { const v = u < 0 ? u + 1 : u; return { p: S.fora(v, h, 0.0030), n: S.normal(v, h), u: v }; });
  // Pontos a cada 1,4 mm ao comprido.
  const pts = [], us = []; let resto = 0;
  for (let i = 0; i < linha.length - 1; i++) {
    const a = linha[i], b = linha[i + 1], l = Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]);
    for (; resto < l; resto += 0.0014) { const t = resto / l, m = (q, r) => q + (r - q) * t; pts.push([[0, 1, 2].map((c) => m(a.p[c], b.p[c])), norma([0, 1, 2].map((c) => m(a.n[c], b.n[c])))]); us.push(Math.abs(a.u - b.u) > 0.5 ? a.u : m(a.u, b.u)); }
    resto -= l;
  }
  const elo = (t, i) => { const k = i % 10, f = k < 5 ? Math.sin((k + 0.5) / 5 * Math.PI) : Math.sin((k - 4.5) / 5 * Math.PI); return k < 5 ? [0.0010 + 0.0004 * f, 0.0012 + 0.0014 * f] : [0.0010 + 0.0013 * f, 0.0011 + 0.0004 * f]; };
  const noU = (y, z) => { let m = 1e9, r = 0; for (let i = 0; i < pts.length; i += 6) { const q = Math.abs(pts[i][0][1] - y) + Math.abs(pts[i][0][2] - z); if (q < m) { m = q; r = us[i]; } } return r; };
  const o = { rect: RUA.joia, mat: METAL, w: S.w, pn: (u, x, y, z) => S.pn(noU(y, z), x, y, z) };
  fio(g, pts, 6, elo, o);
  if (!chave) return;
  // A chave pende do ponto mais baixo: argola, haste e dentes, deitada no peito.
  const u = S.em(h0, 0), p = S.fora(u, h0, 0.0052), n = S.normal(u, h0), dn = norma(cruz(cruz(n, [0, -1, 0]), n)), x = cruz(dn, n), w = S.w(0, u, ...p), q = S.pn(u, ...p), k = { rect: RUA.joia, mat: METAL, w, pn: () => q };
  const em = (d, l) => mais(mais(p, dn, d), x, l), anel = (c, r, e) => fio(g, range(0, 1, 22).map((t) => { const a = t * 2 * Math.PI; return [mais(mais(c, dn, -Math.cos(a) * r), x, Math.sin(a) * r), n]; }), 6, () => e, k);
  anel(em(0.0035, 0), 0.0042, [0.0008, 0.0008]); anel(em(0.0155, 0), 0.0092, [0.0013, 0.0026]);
  fio(g, [0.0235, 0.024, 0.030, 0.0302, 0.032, 0.0322, 0.056, 0.0565].map((d) => [em(d, 0), n]), 8, (t, i) => [[0, 1.9, 1.9, 2.7, 2.7, 1.7, 1.7, 0][i] * 1e-3 + 1e-5, [0, 1.9, 1.9, 2.7, 2.7, 1.7, 1.7, 0][i] * 1e-3 + 1e-5], k);
  for (const [d, l] of [[0.046, 0.0075], [0.0525, 0.0095]]) fio(g, [0, 0.0001, 1, 1.001].map((t) => [em(d, l * t), n]), 4, (t, i) => (i % 3 ? [0.0011, 0.0024] : [1e-5, 1e-5]), k);
}

// Relógio: pulseira em volta do pulso e caixa redonda no dorso, com o mostrador de frente para fora.
function relogio(g, C) {
  const s = -1, A = lado(C, s), { sh, az, open, armRing, wArm } = A, d0 = 0.521, w = wArm(d0), N = 28;
  g.xf = open;
  const cinta = (d, e) => armRing(d, 0.0325 + e, 0.0310 + e, 0.0268 + e, 0.0262 + e), pul = [];
  for (const [e, h] of [[-0.0085, -0.002], [-0.0088, 0.0012], [-0.0070, 0.0024], [0.0070, 0.0024], [0.0088, 0.0012], [0.0085, -0.002]]) pul.push({ p: cinta(d0 + e, h), v: (e + 0.0088) / 0.0176, rect: RUA.pulseira, mat: METAL, w });
  g.tube(pul, N);
  // Disco de raio r a l metros do eixo do braço, virado para fora.
  const zc = 0.0268 * C.wA, M = 30, disco = (r, l) => { const p = ring(M, [0.0005, sh - d0, az + s * (zc + l)], AX, AY, r, r, r, r); return p; };
  const plano = (k) => { const us = [], vs = []; for (let i = 0; i <= M; i++) { const a = Math.PI / 2 - 2 * Math.PI * i / M; us.push(0.5 - 0.47 * k * Math.sin(a) * s * -1); vs.push(0.5 + 0.47 * k * Math.cos(a)); } return { us, vs }; };
  g.tube([[0.0165, -0.002], [0.0190, 0.0010], [0.0194, 0.0052], [0.0186, 0.0074], [0.0166, 0.0080], [0.0160, 0.0066]].map(([r, l], i) => ({ p: disco(r, l), v: i / 5, rect: RUA.caixa, mat: METAL, w })), M, null, [0, sh - d0, az]);
  g.tube([[0.0162, 0.0068, 1], [0.0110, 0.0069, 0.68], [0.0055, 0.00695, 0.34], [0.00005, 0.0070, 0]].map(([r, l, k]) => ({ p: disco(r, l), ...plano(k), rect: RUA.mostrador, mat: METAL, w })), M, null, [0, sh - d0, az]);
  // Coroa, do lado da mão.
  g.tube([[0.0188, 0.0001], [0.0190, 0.0024], [0.0222, 0.0026], [0.0226, 0.0001]].map(([l, r]) => ({ p: ring(8, [0.0005 + l, sh - d0, az + s * (zc + 0.0040)], AY, [0, 0, 1], r, r, r, r), v: 0.5, rect: RUA.caixa, mat: METAL, w })), 8);
  g.xf = null;
}

// O que os lugares dividem: luz de rua por hora do dia, casas, prédios, plantas e tralha.
import * as THREE from 'three';
import { TIMES } from '../../env/times.js';
import { janelas } from '../pinturas/laje.js';

// Uma hora do lugar: parte de uma do estádio e troca o que for diferente.
export const luz = (base, mais) => ({ ...TIMES[base], ...mais });

// Ao ar livre, com a quadra pequena no meio de casa e muro. O sol vem do lado da câmera, à esquerda:
// rosto e número acesos, sombra caindo para o fundo.
export const FORA = {
  tarde: luz('dusk', {
    sky: { top: 0x3f74b8, mid: 0x86b2dc, horizon: 0xf3cf9f, sun: 0xffd09a, sunSize: 1.4, halo: 0.55, stars: 0 }, fog: { color: 0xe3c7a4, near: 70, far: 420 },
    hemi: { sky: 0xc9dcff, ground: 0x7a6650, intensity: 1.15 }, sun: { color: 0xffd3a0, intensity: 3.5, pos: [-46, 50, 40] }, fill: { color: 0xc4d6ff, intensity: 0.35, pos: [50, 40, 30] }, fill2: { color: 0xffe2c0, intensity: 0.2, pos: [-20, 20, -60] },
    exposure: 0.98, rim: { color: 0xffdcb4, strength: 0.28 }, shade: { color: 0xf1ecff, level: 0.30 }, lamps: 0, stands: 1, contact: { blob: 0.42, spokes: 0 }, bloom: { strength: 0.16, radius: 0.45, threshold: 1.2 }, grade: { sat: 1.08, contrast: 1.07, gain: [1.03, 1.0, 0.96], lift: [0.008, 0.002, 0] },
  }),
  manha: luz('day', {
    sky: { top: 0x3a78c8, mid: 0x86b4e2, horizon: 0xe6e4d2, sun: 0xfff2d8, sunSize: 1.8, halo: 0.3, stars: 0 }, fog: { color: 0xd9dccf, near: 80, far: 460 },
    hemi: { sky: 0xd2e4ff, ground: 0x8a6a4c, intensity: 1.2 }, sun: { color: 0xfff0d6, intensity: 3.4, pos: [44, 56, 38] }, fill: { color: 0xdbe6ff, intensity: 0.35, pos: [-50, 40, 30] }, fill2: { color: 0xffffff, intensity: 0, pos: [0, 30, -60] },
    exposure: 0.95, contact: { blob: 0.40, spokes: 0 },
  }),
  noite: luz('night', {
    sky: { top: 0x04060f, mid: 0x0b1530, horizon: 0x2a2a48, sun: 0x000000, sunSize: 0, halo: 0, stars: 1 }, fog: { color: 0x1a1f33, near: 60, far: 320 },
    hemi: { sky: 0x6f86bd, ground: 0x3a3230, intensity: 0.62 }, sun: { color: 0xffe2b8, intensity: 2.5, pos: [-26, 48, 30] }, fill: { color: 0x9fb8ff, intensity: 0.45, pos: [40, 40, 30] }, fill2: { color: 0xffc58a, intensity: 0.35, pos: [10, 24, -50] },
    exposure: 1.15, rim: { color: 0xffe6c4, strength: 0.34 }, shade: { color: 0xdfe6ff, level: 0.26 }, lamps: 1, stands: 0.85, contact: { blob: 0.42, spokes: 0.22 }, bloom: { strength: 0.30, radius: 0.5, threshold: 1.05 }, grade: { sat: 1.06, contrast: 1.06, gain: [1.02, 1.0, 0.98], lift: [0.004, 0.004, 0.012] },
  }),
};

// Fio que faz barriga, e bola achatada: pão, lâmpada, fruta, focinho.
export const fio = (o, a, b, barriga, r = 0.008, n = 10) => o.tubo(Array.from({ length: n + 1 }, (_, i) => { const u = i / n; return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - 4 * barriga * u * (1 - u), a[2] + (b[2] - a[2]) * u]; }), r, { lados: 4 });
export const bolota = (o, x, y, z, rx, ry = rx, rz = rx, op = {}) => o.em(x, y, z, () => o.torno(Array.from({ length: 8 }, (_, i) => { const a = (i / 7) * Math.PI; return [Math.sin(a), -Math.cos(a)]; }), { lados: op.lados ?? 12, vinco: 80 }), { sx: rx, sy: ry, sz: rz, ...op });

// O muro de cada lado da boca do gol, na parede do fundo. poe(z0, z1): um trecho.
export function doLadoDoGol({ HW, GHW }, poe) { poe(-HW, -GHW); poe(GHW, HW); }

// O lado da câmera: um degrau baixo, inteiro, e a parede de verdade só com a face de dentro. Vista de
// fora ela não aparece, senão cobriria meio metro de quadra e a bola com ele.
export function meiaFrente(K, alto, e = 0.18, degrau = 0.14) {
  const { o, HL, HW } = K; o.caixa(2 * HL + 2 * e, degrau, e, 0, degrau / 2, HW + e / 2, { sem: '-y' }); const p = o.parte; o.parte = 'raso'; o.muro([-HL, HW], [HL, HW], degrau, alto, [0, -1]); o.parte = p;
}

// ---------- casas ----------
// Parede com vãos de verdade: vaos [{ x0, x1, y0, y1 }], com a espessura aparecendo em volta de cada um.
// s: para que lado ela olha (1: +z, a do fundo; -1: a de trás da câmera) · vao: a parte em que entra a espessura.
export function fachada(o, x0, x1, y0, y1, z, vaos = [], { s = 1, esp = 0.16, vao = o.parte } = {}) {
  const n = [0, s], X = [...new Set([x0, x1, ...vaos.flatMap((v) => [v.x0, v.x1])])].filter((x) => x >= x0 && x <= x1).sort((a, b) => a - b);
  for (let i = 0; i + 1 < X.length; i++) { let y = y0; for (const v of vaos.filter((q) => q.x0 < X[i + 1] - 1e-4 && q.x1 > X[i] + 1e-4).sort((a, b) => a.y0 - b.y0)) { if (v.y0 > y) o.muro([X[i], z], [X[i + 1], z], y, v.y0, n); y = v.y1; } if (y < y1) o.muro([X[i], z], [X[i + 1], z], y, y1, n); }
  const d = z - s * esp, parte = o.parte; o.parte = vao; for (const v of vaos) { o.muro([v.x0, z], [v.x0, d], v.y0, v.y1, [1, 0]); o.muro([v.x1, z], [v.x1, d], v.y0, v.y1, [-1, 0]); o.laje(v.x0, Math.min(z, d), v.x1, Math.max(z, d), v.y1, -1); if (v.y0 > y0 + 0.01) o.laje(v.x0, Math.min(z, d), v.x1, Math.max(z, d), v.y0, 1); } o.parte = parte;
}
// Um retângulo de canvas em pé, na parede (cor '@nome'): canto de cima à esquerda de quem olha.
export const quadro = (o, x0, y1, w, h, z, s = 1) => o.adesivo([s > 0 ? x0 : x0 + w, y1, z], [s > 0 ? x0 + w : x0, y1, z], [s > 0 ? x0 + w : x0, y1 - h, z], [s > 0 ? x0 : x0 + w, y1 - h, z]);
// O mesmo na parede das pontas, que olha para sx.
export const quadroPonta = (o, x, y1, w, h, zc, sx) => o.adesivo([x, y1, zc + (sx * w) / 2], [x, y1, zc - (sx * w) / 2], [x, y1 - h, zc - (sx * w) / 2], [x, y1 - h, zc + (sx * w) / 2]);
// Deitado no chão, lido por quem está do lado da câmera.
export const quadroChao = (o, x, z, w, d, y = 0.004) => o.adesivo([x - w / 2, y, z - d / 2], [x + w / 2, y, z - d / 2], [x + w / 2, y, z + d / 2], [x - w / 2, y, z + d / 2]);
// Água de telhado: de (z0, y0), a beira da frente, até (z1, y1), a cumeeira.
export function agua(o, x0, x1, z0, y0, z1, y1) {
  const P = [], N = [], l = Math.hypot(z1 - z0, y1 - y0), n = [0, Math.abs(z1 - z0) / l, ((z1 < z0 ? 1 : -1) * (y1 - y0)) / l], nu = Math.ceil((x1 - x0) / 0.9), nv = Math.ceil(l / 0.9), U = [], pt = (i, j) => [x0 + ((x1 - x0) * i) / nu, y0 + ((y1 - y0) * j) / nv, z0 + ((z1 - z0) * j) / nv], uv = (i, j) => [((x1 - x0) * i) / nu, (l * j) / nv];
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]]; for (const [a, b] of z1 < z0 ? q : [q[0], q[2], q[1], q[3], q[5], q[4]]) { P.push(...pt(a, b)); N.push(...n); U.push(...uv(a, b)); } }
  return o.solta(P, { N, U });
}
// Caixa-d'água azul, antena de telhado, cadeira de plástico, vaso: o que há em toda laje.
export function caixaDagua(o, x, y, z, s = 1, cor = 0x2f6fb0) { o.em(x, y, z, () => { o.tinta(cor, 'liso', { gasto: 0.5 }).torno([[0, 0], [0.50, 0], [0.60, 0.62], [0.63, 0.63], [0.63, 0.68], [0.60, 0.70], [0, 0.80]], { lados: 18 }); o.tinta(0xd8d6cc, 'liso').tubo([[0.5, 0.12, 0], [0.8, 0.12, 0], [0.8, -0.3, 0]], 0.03, { lados: 6 }); }, { s }); }
export function antena(o, x, y, z, ry = 0.5) { o.tinta(0x9da09f, 'ferro', { gasto: 0.5 }); o.em(x, y, z, () => { o.tubo([[0, 0, 0], [0, 1.5, 0]], 0.018, { lados: 6 }); o.tubo([[-0.55, 1.4, 0], [0.55, 1.4, 0]], 0.011, { lados: 5 }); for (let i = 0; i < 7; i++) { const u = -0.5 + i * 0.165, l = 0.34 - i * 0.028; o.tubo([[u, 1.4, -l], [u, 1.4, l]], 0.007, { lados: 4 }); } }, { ry }); }
export function cadeira(o, x, y, z, ry, cor = 0xf0eee6) {
  o.tinta(cor, 'liso', { gasto: 0.35 }); o.em(x, y, z, () => { for (const [a, b] of [[-0.2, 0.2], [0.2, 0.2], [-0.2, -0.2], [0.2, -0.2]]) o.tubo([[a * 1.15, 0, b * 1.15], [a, 0.42, b]], 0.02, { lados: 5 }); o.caixa(0.46, 0.03, 0.44, 0, 0.43, 0); o.caixa(0.44, 0.40, 0.03, 0, 0.66, -0.23, { rx: -0.16 }); for (const s of [-1, 1]) o.tubo([[s * 0.23, 0.44, 0.2], [s * 0.25, 0.63, 0.18], [s * 0.25, 0.64, -0.2]], 0.018, { lados: 5 }); }, { ry });
}
export function vaso(o, folhas, x, y, z, r = 0.13, cor = 0xa9542f, alto = 0.45, op = {}) { o.tinta(cor, 'liso', { gasto: 0.6 }); o.em(x, y, z, () => o.torno([[0, 0], [r * 0.7, 0], [r, r * 1.7], [r * 1.12, r * 1.7], [r * 1.12, r * 2], [r * 0.9, r * 2], [r * 0.85, r * 1.7], [0, r * 1.7]], { lados: 12 })); folhas.planta(x, y + r * 1.7, z, alto, op); }
// Casa vista de longe, com a frente em z virada para a câmera: caixa, laje ou telha em cima e as janelas,
// parte delas acesa à noite. Devolve a altura de cima.
const PAREDES = [0xc77b52, 0xc77b52, 0xd9b98a, 0x7f9fb0, 0xe0c25a, 0xb8604a, 0xe9e2d0, 0x86a889, 0xa87a92];
export function casaLonge(o, R, x, y0, z, w, h, d, { luz = 0.55, telha = 0.3, cores = PAREDES } = {}) {
  const um = (l) => l[Math.floor(R() * l.length)], cor = um(cores), topo = y0 + h, m = x + w / 2; o.tinta(cor, cor === 0xc77b52 ? 'tijolo' : 'reboco', { gasto: 0.55 }); o.caixa(w, h, d, m, y0 + h / 2, z - d / 2, { sem: '-y-z', passo: 3 });
  if (R() < telha) { o.tinta(0xb4603a, 'telha', { gasto: 0.6 }); o.em(0, 0, z, () => { agua(o, x - 0.15, x + w + 0.15, 0.3, topo - 0.05, -d / 2, topo + d * 0.2); }); } else { o.tinta(um([0xa09a90, 0x8f8a82, 0xb0aa9e]), 'cimento', { gasto: 0.7 }); o.caixa(w + 0.2, 0.16, d + 0.2, m, topo + 0.08, z - d / 2, { sem: '-y', passo: 3 }); if (R() < 0.55) caixaDagua(o, x + w * (0.25 + 0.5 * R()), topo + 0.16, z - d * 0.6, 0.9, um([0x2f6fb0, 0x2f6fb0, 0x2ab3aa, 0x8fa6b3])); }
  // Janela de duas folhas, com moldura clara e parapeito; no andar de baixo, também porta.
  for (let y = topo - 1.7; y > y0 + 0.3; y -= 2.6) { const baixo = y - 2.6 <= y0 + 0.3, porta = baixo ? x + 0.5 + R() * (w - 1.6) : -999; if (baixo) { const a = R() < luz * 0.6; o.tinta(a ? 0xf0b860 : um([0x6a3b24, 0x2f6d8f, 0x55585c]), 'liso', { acesa: a ? 0.8 : 0, gasto: 0.3 }); o.muro([porta, z + 0.03], [porta + 0.85, z + 0.03], y0, y0 + 2.05, [0, 1], 3); } for (let q = x + 0.5 + 0.3 * R(); q < x + w - 1.2; q += 1.7 + 0.5 * R()) { if (Math.abs(q - porta) < 1.1 || R() < 0.12) continue; const a = R() < luz; o.tinta(0xd9d2c0, 'liso', { gasto: 0.4 }); o.muro([q - 0.07, z + 0.02], [q + 0.97, z + 0.02], y - 0.08, y + 0.96, [0, 1], 3); o.tinta(a ? um([0xf0b860, 0xe89a4a, 0xf4cf8a, 0x9fd0e8]) : um([0x3d4a55, 0x55483c]), 'liso', { acesa: a ? 0.9 : 0, gasto: 0.2 }); for (const s of [0, 0.47]) o.muro([q + s, z + 0.035], [q + s + 0.43, z + 0.035], y, y + 0.88, [0, 1], 3); } }
  return topo;
}
// Terreno que sobe: h(u, d) dá a altura a u metros ao longo da beira e d metros para trás dela (d = -z).
export function monte(o, u0, u1, d0, d1, passo, h) {
  const nu = Math.ceil((u1 - u0) / passo), nd = Math.ceil((d1 - d0) / passo), P = [], N = [], pt = (i, j) => { const u = u0 + ((u1 - u0) * i) / nu, d = d0 + ((d1 - d0) * j) / nd; return [u, h(u, d), -d]; }, nor = ([u, , z]) => { const e = 0.25, a = (h(u + e, -z) - h(u - e, -z)) / (2 * e), b = (h(u, -z + e) - h(u, -z - e)) / (2 * e), l = Math.hypot(a, 1, b); return [-a / l, 1 / l, b / l]; };
  for (let i = 0; i < nu; i++) for (let j = 0; j < nd; j++) { const A = pt(i, j), B = pt(i + 1, j), C = pt(i + 1, j + 1), D = pt(i, j + 1); for (const q of [A, B, C, A, C, D]) { P.push(...q); N.push(...nor(q)); } }
  return o.solta(P, { N });
}
// Mangueira carregada, com o pé em (x, y, z). s: tamanho.
export function mangueira({ o, folhas, R }, x, y, z, s = 1, frutas = 16) {
  o.tinta(0x6b5543, 'casca', { gasto: 0.5 }); o.em(x, y, z, () => { o.tubo([[0, -0.3, 0], [0.12, 1.5, 0.05], [-0.05, 2.7, 0.1]], (u) => 0.40 - 0.16 * u, { lados: 10 }); for (const [a, b, c] of [[1.9, 4.2, 0.6], [-1.8, 4.4, 0.3], [0.3, 5.0, -1.4], [0.8, 4.4, 1.2]]) o.tubo([[-0.05, 2.4, 0.1], [a * 0.55, 3.4, c * 0.5], [a, b, c]], (u) => 0.2 - 0.13 * u, { lados: 7 }); }, { s });
  for (const [a, b, c, r] of [[0, 4.7, 0, 2.3], [1.9, 4.1, 0.5, 1.7], [-2.0, 4.3, 0.2, 1.8], [0.5, 5.3, -1.4, 1.9], [0.2, 3.9, 1.2, 1.3]]) folhas.copa(x + a * s, y + b * s, z + c * s, r * s, r * 0.72 * s, r * s, Math.round(26 * r * r), { tam: 0.55 * s, cor: [0x2f5a2a, 0x3d6b2e, 0x24481f, 0x4a7a34] });
  o.tinta(0xe0a02c, 'liso', { gasto: 0.3 }); for (let i = 0; i < frutas; i++) { const a = R() * 6.283, r = (1.2 + 1.4 * R()) * s; bolota(o, x + Math.cos(a) * r, y + (3.1 + 0.7 * R()) * s, z + 0.3 + Math.sin(a) * r * 0.8, 0.06, 0.08, 0.055, { lados: 7 }); }
}
// Bicicleta encostada. op.rx: quanto ela pende · cesta: caixote na frente.
export function bicicleta(o, x, y, z, ry, cor = 0xb03a2e, { rx = -0.13, cesta = false } = {}) {
  o.em(x, y, z, () => {
    const aro = (u) => { o.tinta(0x1c1c1e, 'liso').tubo(Array.from({ length: 18 }, (_, k) => { const a = (k / 18) * 6.283; return [u + Math.cos(a) * 0.32, 0.33 + Math.sin(a) * 0.32, 0]; }), 0.019, { lados: 5, fecha: true }); o.tinta(0xb9bdbd, 'ferro'); for (let k = 0; k < 6; k++) { const a = (k / 6) * 6.283; o.tubo([[u, 0.33, 0], [u + Math.cos(a) * 0.31, 0.33 + Math.sin(a) * 0.31, 0]], 0.003, { lados: 3 }); } }; aro(-0.52); aro(0.52);
    o.tinta(cor, 'ferro', { gasto: 0.3 }); for (const p of [[[-0.52, 0.33, 0], [-0.05, 0.31, 0], [-0.2, 0.82, 0], [-0.52, 0.33, 0]], [[-0.05, 0.31, 0], [0.38, 0.72, 0], [-0.17, 0.74, 0]], [[0.52, 0.33, 0], [0.36, 0.86, 0], [0.3, 0.96, 0]]]) o.tubo(p, 0.016, { lados: 5 }); o.tinta(0x222226, 'liso'); o.caixa(0.24, 0.05, 0.13, -0.22, 0.86, 0, { r: 0.02 }); o.tubo([[0.3, 0.96, -0.26], [0.3, 0.98, 0], [0.3, 0.96, 0.26]], 0.014, { lados: 5 });
    if (cesta) { o.tinta(0x9a7348, 'madeira', { gasto: 0.4 }); o.caixa(0.42, 0.24, 0.36, 0.66, 0.86, 0); }
  }, { ry, rx });
}
// Banco de tábua, com as pernas de caibro.
export function tabua(o, x, y, z, w, ry = 0, alto = 0.44, cor = 0xa97c4a) { o.em(x, y, z, () => { o.tinta(cor, 'madeira', { gasto: 0.6 }); o.caixa(w, 0.045, 0.28, 0, alto, 0); o.tinta(0x7c5a38, 'madeira', { gasto: 0.6 }); for (const s of [-1, 1]) { o.caixa(0.07, alto, 0.24, s * (w / 2 - 0.25), alto / 2 - 0.02, 0); } }, { ry }); }
// O horizonte pintado, em três painéis (fundo e pontas), a D metros. A normal é a mesma nos três, senão a
// luz mudaria na quina. u: o pedaço da pintura em cada painel [esquerda, fundo, direita].
export function horizonte(o, D, y1, y0, { zF = -D, frente = D, u = [[0.5, 0], [0, 1], [1, 0.5]] } = {}) {
  [[[-D, frente], [-D, zF]], [[-D, zF], [D, zF]], [[D, zF], [D, frente]]].forEach(([a, b], i) => { const [e, d] = u[i]; o.solta([a[0], y1, a[1], a[0], y0, a[1], b[0], y0, b[1], a[0], y1, a[1], b[0], y0, b[1], b[0], y1, b[1]], { fechada: false, N: Array.from({ length: 18 }, (_, k) => [0, 0.6, 0.8][k % 3]), U: [e, 1, e, 0, d, 0, e, 1, d, 0, d, 1] }); });
}
// Prédio com janela pintada em repetição, frente em z e a face da esquerda à mostra. À noite o lugar
// mostra '@janelas-luz' e escurece '@janelas' (hora). Antes do primeiro: cartazPredio(K).
export function cartazPredio(K) { for (const c of [K.cartaz('janelas', 512, 768, janelas(false), { gasto: 0, base: 'liso', rug: 0.7, solida: true }), K.cartaz('janelas-luz', 512, 768, janelas(true), { gasto: 0, base: 'liso', lume: 1.25 })]) c.t.wrapS = c.t.wrapT = THREE.RepeatWrapping; }
export function predio({ o, R, brilhos }, x, y0, z, w, f, h, cor, { lados = [-1] } = {}) {
  const y1 = y0 + h; for (const [n, q] of [['@janelas', 0], ['@janelas-luz', 0.05]]) {
    o.tinta(n === '@janelas' ? cor : 0xffffff, n, { acesa: 1 }); const u0 = Math.floor(R() * 16) / 16, v0 = Math.floor(R() * 24) / 24, uv = (l) => [u0, v0, u0 + Math.round(l / 1.9) / 16, v0 + Math.round(h / 2.9) / 24]; o.adesivo([x, y1, z + q], [x + w, y1, z + q], [x + w, y0, z + q], [x, y0, z + q], uv(w));
    if (lados.includes(-1)) o.adesivo([x - q, y1, z - f], [x - q, y1, z], [x - q, y0, z], [x - q, y0, z - f], uv(f)); if (lados.includes(1)) o.adesivo([x + w + q, y1, z], [x + w + q, y1, z - f], [x + w + q, y0, z - f], [x + w + q, y0, z], uv(f));
  }
  o.tinta(cor, 'reboco', { gasto: 0.4 }); if (!lados.includes(1)) o.muro([x + w, z], [x + w, z - f], y0, y1, [1, 0], 8); o.tinta(0x8f8a86, 'cimento'); o.laje(x, z - f, x + w, z, y1, 1, 8); o.caixa(w * 0.4, 1.6, f * 0.5, x + w * 0.5, y1 + 0.8, z - f * 0.5, { sem: '-y', passo: 8 });
  if (h > 24) { o.tinta(0x54505c, 'ferro'); o.em(x + w * 0.5, y1 + 1.6, z - f * 0.5, () => o.tubo([[0, 0, 0], [0, 4, 0]], 0.06, { lados: 4 })); brilhos.poe(x + w * 0.5, y1 + 5.6, z - f * 0.5, 1.8, 0xff2a1a, 0.9); }
}
// Ferro do gol com a tinta soltando: tinta, o que há por baixo, e a sujeira do pé.
export function traveGasta(tinta, baixo, pe) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }), cor = (h) => { const c = new THREE.Color(h); return `vec3(${[c.r, c.g, c.b].map((v) => v.toFixed(4)).join(', ')})`; }; m.customProgramCacheKey = () => `trave-${tinta}-${baixo}-${pe}`;
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMad;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMad = (modelMatrix * vec4(position, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vMad;\nfloat ga(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }\nfloat gr(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(ga(i), ga(i + vec3(1, 0, 0)), f.x), mix(ga(i + vec3(0, 1, 0)), ga(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(ga(i + vec3(0, 0, 1)), ga(i + vec3(1, 0, 1)), f.x), mix(ga(i + vec3(0, 1, 1)), ga(i + vec3(1, 1, 1)), f.x), f.y), f.z); }')
      .replace('#include <color_fragment>', `#include <color_fragment>\nvec3 qm = vMad * vec3(16.0, 7.0, 16.0); float gm = 0.6 * gr(qm) + 0.4 * gr(qm * 3.1), cai = smoothstep(0.56, 0.60, gm + 0.10 * smoothstep(0.9, 0.0, vMad.y)); diffuseColor.rgb = mix(${cor(tinta)} * (0.86 + 0.2 * gr(qm * 0.4)), ${cor(baixo)} * (0.7 + 0.6 * gr(qm * vec3(1.0, 0.2, 1.0))), cai); diffuseColor.rgb = mix(diffuseColor.rgb, ${cor(pe)}, 0.7 * smoothstep(0.28, 0.0, vMad.y));`);
  };
  const f = new THREE.MeshStandardMaterial({ color: 0x8d7f70, roughness: 0.7 }); return { traves: m, tras: f, presas: new THREE.MeshStandardMaterial({ color: 0xe4ded0, roughness: 0.9 }) };
}
// Onde fica a beira: a parede, ou, nos modos de linha, o que segura a bola depois dela.
export const beira = (C) => (C.borda === 'parede' ? { X: C.halfLength, Z: C.halfWidth } : { X: C.halfLength + C.volta.fundo, Z: C.halfWidth + C.volta.lado });
// Carro que passa ao longe (movel), com farol e lanterna. sentido: 1 vai para +x, -1 para -x.
export const carro = (K, cor, sentido) => K.movel((o, br) => { o.tinta(cor, 'liso', { gasto: 0.15 }); o.caixa(4, 0.7, 1.7, 0, 0.62, 0, { r: 0.18 }); o.tinta(0x1b2028, 'liso', { gasto: 0 }); o.caixa(2.1, 0.55, 1.45, -0.15 * sentido, 1.2, 0, { r: 0.16 }); for (const z of [-0.55, 0.55]) { br.poe(2.05 * sentido, 0.7, z, 0.9, 0xfff0cc, 1.5); br.poe(-2.05 * sentido, 0.75, z, 0.55, 0xff2a1a, 0.9); } br.facho([2.05 * sentido, 0.7, 0], [11 * sentido, 0.1, 0], 0.7, 2.6, 0xffe9bc, 0.42); });

// Cabelo e barba com volume. Três jeitos de construir:
//   mecha  — fita grossa e afilada que nasce no couro, segue a direção do penteado
//            e se deita sobre as de baixo (lisos, ondulados, cacheados);
//   corda  — tubo com relevo (nagô, tranças soltas, dreads, twists);
//   massa  — casca do couro empurrada para fora, com relevo miúdo (crespos).
// Tudo é montado no espaço canônico da cabeça (head.js) e deformado no fim com o
// rosto. Onde nasce fio é face.js quem diz: a cor do couro e a malha combinam.
import { BEARD, NAGO, GRID, beardMask, hairDensity, hairEdge } from './face.js';
import { baseGrid, deformPt, fieldAt, skullDist } from './head.js';
import { naPele } from './anatomia/cabeca.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const g1 = (v, s) => Math.exp(-(v / s) * (v / s));
const lerp = (a, b, t) => a + (b - a) * t;
function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; v[0] /= l; v[1] /= l; v[2] /= l; return v; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

class Mesh {
  constructor() { this.P = []; this.N = []; this.HP = []; this.I = []; this.HU = []; } // HU: lugar (u, t) na cabeça, só na massa
  v(x, y, z, nx, ny, nz, a, b, c, k) { this.P.push(x, y, z); this.N.push(nx, ny, nz); this.HP.push(a, b, c, k); return this.P.length / 3 - 1; }
}

// Ponto do couro na direção d a partir do meio da cabeça.
const C0 = [-0.012, 0.030, 0];
function scalp(d, n) {
  let r = 0.09;
  for (let i = 0; i < 7; i++) r -= skullDist(C0[0] + d[0] * r, C0[1] + d[1] * r, C0[2] + d[2] * r) * 0.95;
  const p = [C0[0] + d[0] * r, C0[1] + d[1] * r, C0[2] + d[2] * r];
  skullDist(p[0], p[1], p[2], n);
  return p;
}
// Raízes espalhadas por igual onde o estilo tem cabelo.
function roots(style, count, r, ok) {
  const out = [], N = Math.round(count * 1.75), ga = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < N; i++) {
    const y = 1 - ((i + 0.5) / N) * 1.72, q = Math.sqrt(Math.max(0, 1 - y * y)), a = i * ga + (r() - 0.5) * 0.12;
    const n = [0, 0, 0], p = scalp([q * Math.cos(a), y, q * Math.sin(a)], n);
    if (hairDensity(style, p[0], p[1], p[2]) < 0.55 || (ok && !ok(p))) continue;
    out.push({ p, n });
  }
  // De baixo para cima: as de cima ficam por cima.
  return out.sort((a, b) => a.p[1] - b.p[1]);
}

// Caminho de uma mecha. s: { dir, len, n, lift, grav, lay(t), hug, flow(p, t), curl,
// turns, ph }. lay: altura mínima sobre a cabeça; hug: quanto ela volta para essa
// altura a cada passo (cabelo deitado); cap: até onde ela se afasta do couro; long:
// descansa nos ombros.
const nn = [0, 0, 0];
function grow(root, s) {
  const { p, n } = root, seg = s.len / s.n, path = [], q = [p[0] - n[0] * 0.0015, p[1] - n[1] * 0.0015, p[2] - n[2] * 0.0015];
  const d = norm([s.dir[0] + n[0] * s.lift, s.dir[1] + n[1] * s.lift, s.dir[2] + n[2] * s.lift]);
  path.push({ p: q.slice(), n: n.slice() });
  for (let i = 1; i <= s.n; i++) {
    const t = i / s.n;
    if (s.flow) { const f = s.flow(q, t); d[0] += f[0]; d[1] += f[1]; d[2] += f[2]; }
    d[1] -= s.grav * (0.4 + t); norm(d);
    q[0] += d[0] * seg; q[1] += d[1] * seg; q[2] += d[2] * seg;
    const k = skullDist(q[0], q[1], q[2], nn), want = s.lay(t);
    if (k < want) {
      const m = want - k; q[0] += nn[0] * m; q[1] += nn[1] * m; q[2] += nn[2] * m;
      const into = d[0] * nn[0] + d[1] * nn[1] + d[2] * nn[2]; if (into < 0) { d[0] -= nn[0] * into; d[1] -= nn[1] * into; d[2] -= nn[2] * into; norm(d); }
    } else if (s.hug) {
      const m = (k - want) * s.hug * smooth(0, 0.3, t); q[0] -= nn[0] * m; q[1] -= nn[1] * m; q[2] -= nn[2] * m;
      const o = (d[0] * nn[0] + d[1] * nn[1] + d[2] * nn[2]) * s.hug; if (o > 0) { d[0] -= nn[0] * o; d[1] -= nn[1] * o; d[2] -= nn[2] * o; norm(d); }
    }
    if (s.cap && k > s.cap) { // nenhum cacho sai espetado do volume
      const m = (k - s.cap) * 0.7, o = d[0] * nn[0] + d[1] * nn[1] + d[2] * nn[2]; for (let c = 0; c < 3; c++) { q[c] -= nn[c] * m; if (o > 0) d[c] -= nn[c] * o; } norm(d);
    }
    if (s.long && q[1] < -0.125) {
      // Ombro e costas: a ponta escorrega para fora em vez de entrar na camisa.
      const fl = -0.137 - 0.36 * Math.max(0, Math.abs(q[2]) - 0.055) - 0.05 * smooth(-0.05, -0.095, q[0]) + 0.012 * lerp(0, 1, want * 40);
      if (q[1] < fl && q[0] > -0.105) { q[1] = fl; d[1] = Math.max(d[1], -0.15); d[2] += Math.sign(q[2]) * 0.35; d[0] -= 0.3 * (q[0] > 0.02 ? -1 : 1); norm(d); }
    }
    path.push({ p: q.slice(), n: nn.slice() });
  }
  if (s.curl) {
    // Cacho: o caminho vira espiral em volta dele mesmo, abrindo da raiz à ponta.
    const base = path.map((x) => x.p.slice());
    for (let i = 0; i < path.length; i++) {
      const T = norm([0, 1, 2].map((c) => base[Math.min(path.length - 1, i + 1)][c] - base[Math.max(0, i - 1)][c])), N = path[i].n, B = norm(cross(T, N)), t = i / s.n, a = s.ph + t * s.turns * 2 * Math.PI, R = s.curl * smooth(0, 0.25, t);
      for (let c = 0; c < 3; c++) path[i].p[c] = base[i][c] + (B[c] * Math.cos(a) + N[c] * (Math.sin(a) + 0.6)) * R;
    }
  }
  return path;
}

// Fita em lente ao longo do caminho. w: largura; th: espessura; tone: 0 a 1.
const KX = 1100;      // fios por metro de largura, para o desenho do sombreador
function ribbon(M, path, w, th, tone, sides, o = {}) {
  const n = path.length - 1, x0 = tone * 53, puff = o.puff ?? 0.35, kind = o.kind || 2;
  let prev = -1;
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = path[Math.max(0, i - 1)].p, b = path[Math.min(n, i + 1)].p, c = path[i].p;
    const T = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]); let N = path[i].n;
    const dt = T[0] * N[0] + T[1] * N[1] + T[2] * N[2]; N = norm([N[0] - T[0] * dt, N[1] - T[1] * dt, N[2] - T[2] * dt]);
    const B = cross(T, N), k = (o.blunt ? 1 - 0.75 * Math.pow(t, 6) : Math.pow(Math.max(0, 1 - Math.pow(t, 3.4)), 0.8)) * lerp(0.72, 1, smooth(0, 0.3, t)), W = Math.max(2e-4, w * k), H = Math.max(1.5e-4, th * lerp(1, 0.55, t) * Math.max(0.3, k));
    const base = M.P.length / 3;
    for (let j = 0; j <= sides; j++) {
      const g = (2 * Math.PI * j) / sides, cg = Math.cos(g), sg = Math.sin(g);
      const nx = cg * H, ny = sg * W, l = Math.hypot(nx, ny) || 1;
      let X = B[0] * nx / l + N[0] * ny / l, Y = B[1] * nx / l + N[1] * ny / l, Z = B[2] * nx / l + N[2] * ny / l;
      X = lerp(X, path[i].n[0], puff); Y = lerp(Y, path[i].n[1], puff); Z = lerp(Z, path[i].n[2], puff); const m = Math.hypot(X, Y, Z) || 1;
      M.v(c[0] + B[0] * cg * W + N[0] * sg * H, c[1] + B[1] * cg * W + N[1] * sg * H, c[2] + B[2] * cg * W + N[2] * sg * H, X / m, Y / m, Z / m, x0 + cg * w * KX * 0.75, t, tone, kind);
    }
    if (prev >= 0) for (let j = 0; j < sides; j++) { const e = prev + j, f = e + 1, g = base + j, h = g + 1; M.I.push(e, f, g, f, h, g); }
    prev = base;
  }
}

// Corda: tubo com relevo. bump(t, a) multiplica o raio; o fio corre na diagonal.
function rope(M, path, R, tone, sides, bump, twist = 0) {
  const n = path.length - 1; let prev = -1, N = path[0].n.slice(), len = 0;
  for (let i = 0; i <= n; i++) {
    const a = path[Math.max(0, i - 1)].p, b = path[Math.min(n, i + 1)].p, c = path[i].p, T = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
    const dt = T[0] * N[0] + T[1] * N[1] + T[2] * N[2]; N = norm([N[0] - T[0] * dt, N[1] - T[1] * dt, N[2] - T[2] * dt]);
    const B = cross(T, N), base = M.P.length / 3; if (i) len += Math.hypot(c[0] - path[i - 1].p[0], c[1] - path[i - 1].p[1], c[2] - path[i - 1].p[2]);
    for (let j = 0; j <= sides; j++) {
      const g = (2 * Math.PI * j) / sides, r = R * bump(len, g, i / n), X = B[0] * Math.cos(g) + N[0] * Math.sin(g), Y = B[1] * Math.cos(g) + N[1] * Math.sin(g), Z = B[2] * Math.cos(g) + N[2] * Math.sin(g);
      M.v(c[0] + X * r, c[1] + Y * r, c[2] + Z * r, X, Y, Z, tone * 53 + (g * R + len * twist) * KX, 0.35 + 0.5 * (i / n), tone, 2);
    }
    if (prev >= 0) for (let j = 0; j < sides; j++) { const e = prev + j, f = e + 1, g = base + j, h = g + 1; M.I.push(e, f, g, f, h, g); }
    prev = base;
  }
}
// Trança de três: gomos alternados dos dois lados.
const braid = (R) => (l, g) => 0.80 + 0.32 * Math.pow(Math.abs(Math.sin(l / (R * 2.1) * Math.PI * 0.5 + (Math.cos(g) > 0 ? 0 : Math.PI * 0.5))), 0.7);
const coil = (R) => (l, g) => 0.82 + 0.26 * Math.pow(Math.abs(Math.cos(g * 0.5 + l / (R * 1.9))), 0.8);

// ---------- massa ----------
// Altura (m) da casca sobre o couro. É também a silhueta de longe de todo estilo.
const up = (y) => smooth(-0.02, 0.09, y);
const HEIGHT = {
  militar: (x, y) => 0.0022 + 0.0034 * smooth(0.05, 0.10, y),
  degrade: (x, y) => 0.0030 + 0.0095 * smooth(0.030, 0.085, y),
  nevou: (x, y) => 0.0014 + 0.0030 * smooth(0.03, 0.08, y),
  disfarce: (x, y) => 0.0018 + 0.0060 * smooth(0.050, 0.085, y),
  crespo: (x, y) => 0.0070 + 0.0130 * up(y),
  black: (x, y, z) => { const q = Math.hypot((x + 0.016) / 0.140, (y - 0.050) / 0.128, z / 0.132); return Math.max(0.006, (1 / Math.max(q, 0.2) - 1) * Math.hypot(x + 0.016, y - 0.050, z)); },
  quadrado: (x, y, z) => {
    // Caixa de cantos redondos: lados retos e topo chato, a partir do meio da cabeça.
    const Y = y - 0.045, q = Math.pow(Math.pow(Math.abs(x + 0.014) / 0.102, 6) + Math.pow(Math.max(0, Y) / 0.104, 6) + Math.pow(Math.abs(z) / 0.086, 6), 1 / 6);
    return Math.max(0.0035, (1 / Math.max(q, 0.2) - 1) * Math.hypot(x + 0.014, Y, z) * smooth(0.035, 0.075, y));
  },
};
// Meio das massas redondas: nelas a casca sai em linha reta dali, não pela normal do
// couro (a silhueta é a da conta acima, sem dobra na testa).
const HUB = { black: [-0.016, 0.050], quadrado: [-0.014, 0.045] };
// Em quantos metros, da linha do cabelo para dentro, a massa chega à altura cheia.
const RAMP = { black: 0.034, quadrado: 0.012, crespo: 0.016, degrade: 0.010 };
const FAR = { social: 0.012, risca: 0.012, curto: 0.013, topete: 0.012, franja: 0.012, entradas: 0.007, calvo: 0.004, medio: 0.015, comprido: 0.014, coque: 0.007, rabo: 0.007, faixa: 0.011, cacheado: 0.018, cachos: 0.028, nago: 0.006, box: 0.012, twist: 0.022, dreads: 0.015, dreads_presos: 0.012, moicano: 0.002 };
// Folga lateral da faixa de cabeça por cima deste cabelo.
export const bandLift = (style) => (HEIGHT[style] ? HEIGHT[style](0, 0.05, 0.075) : (FAR[style] || 0) * 0.55);
const lump = (x, y, z) => 0.5 * Math.sin(x * 190 + 1.3 * Math.sin(z * 160)) * Math.sin(y * 210 + z * 90) + 0.35 * Math.sin(z * 330 + x * 120) * Math.sin(y * 370 - x * 260) + 0.25 * Math.sin(x * 610 + y * 540) * Math.sin(z * 580 + 1.0);
function* shell(M, style, height, G, kind, rough) {
  const W = G.W, map = new Int32Array(G.R * W).fill(-1), P = G.P, H = new Float32Array(G.R * W), n = [0, 0, 0], V = [];
  let last = 0; const ramp = RAMP[style] || 0.005;
  for (let j = 0; j < G.R; j++) for (let k = 0; k < W; k++) {
    const i = (j * W + k) * 3, x = P[i], y = P[i + 1], z = P[i + 2], m = y < -0.085 ? 0 : smooth(kind === 4 ? 0.03 : 0.15, kind === 4 ? 0.95 : 0.5, hairDensity(style, x, y, z)); // a altura acompanha a máquina
    H[j * W + k] = m; if (m > 0.02) last = j;
  }
  yield;
  for (let j = 0; j <= Math.min(G.R - 1, last + 1); j++) for (let k = 0; k < W; k++) {
    const i = (j * W + k) * 3, x = P[i], y = P[i + 1], z = P[i + 2], m = H[j * W + k], e = m * smooth(-0.002, ramp, y > 0.112 ? 1 : hairEdge(style, x, y, z));
    skullDist(x, y, z, n);
    if (HUB[style]) { const c = HUB[style], a = smooth(0.0, 0.03, y); norm(Object.assign(n, [lerp(n[0], (x - c[0]) / 0.09, a), lerp(n[1], Math.max(y - c[1], -0.02) / 0.09, a), lerp(n[2], z / 0.09, a)])); }
    let h = -0.0012 + (0.0012 + height(x, y, z)) * Math.pow(e, 0.7); if (rough) h += rough * lump(x, y, z) * e;
    map[j * W + k] = V.length / 3; V.push(x + n[0] * h, y + n[1] * h, z + n[2] * h);
    M.v(V[V.length - 3], V[V.length - 2], V[V.length - 1], n[0], n[1], n[2], kind === 4 ? V[V.length - 3] : (k / G.N) * 330, kind === 4 ? V[V.length - 2] : 0.55, kind === 4 ? V[V.length - 1] : 0.3, kind);
    if (kind === 4) M.HU.push(k / G.N, G.T[j]);
  }
  yield;
  const base = M.P.length / 3 - V.length / 3, F = [];
  for (let j = 0; j <= Math.min(G.R - 2, last); j++) for (let k = 0; k < G.N; k++) {
    const a = j * W + k, b = a + 1, c = a + W, d = c + 1;
    if (Math.max(H[a], H[b], H[c], H[d]) <= 0.02) continue;
    if (j > 0) F.push(map[a], map[c], map[b]); F.push(map[b], map[c], map[d]);
  }
  // Normais da própria casca (costura fechada entre a primeira e a última coluna).
  const NN = new Float32Array(V.length);
  for (let i = 0; i < F.length; i += 3) {
    const a = F[i] * 3, b = F[i + 1] * 3, c = F[i + 2] * 3, u = [V[b] - V[a], V[b + 1] - V[a + 1], V[b + 2] - V[a + 2]], v = [V[c] - V[a], V[c + 1] - V[a + 1], V[c + 2] - V[a + 2]], q = cross(u, v);
    for (const t of [a, b, c]) for (let s = 0; s < 3; s++) NN[t + s] += q[s];
  }
  for (let j = 0; j <= Math.min(G.R - 1, last + 1); j++) { const a = map[j * W] * 3, b = map[j * W + G.N] * 3; for (let s = 0; s < 3; s++) NN[a + s] = NN[b + s] = NN[a + s] + NN[b + s]; }
  for (let i = 0; i < NN.length; i += 3) { const l = Math.hypot(NN[i], NN[i + 1], NN[i + 2]); if (l > 1e-12) for (let s = 0; s < 3; s++) M.N[(base + i / 3) * 3 + s] = NN[i + s] / l; }
  for (const f of F) M.I.push(base + f);
}

// ---------- penteados ----------
const WHORL = [-0.050, 0.104, 0.008];
const away = (p, c) => norm([p[0] - c[0], p[1] - c[1], p[2] - c[2]]);
const toward = (p, c) => norm([c[0] - p[0], c[1] - p[1], c[2] - p[2]]);
const isTop = (p) => smooth(0.045, 0.075, p[1] - 0.10 * Math.max(0, Math.abs(p[2]) - 0.05));

// Cada estilo: quantidade, medida da mecha e como ela sai do couro. f(p, n, r)
// devolve os dados de grow() mais { w, th }.
const COMB = {
  social: { n: 400, f(p, n, r) { const t = isTop(p), fr = smooth(0.02, 0.07, p[0]) * t; return { dir: [-0.9, -0.75 * (1 - t), 0.35 * t + Math.sign(p[2]) * 0.1], lift: 0.10 + 0.70 * fr, hug: lerp(0.5, 0.30, t), len: lerp(0.026, 0.066, t), grav: 0.05, lay: (s) => lerp(0.0016, 0.0060 + 0.0045 * r.k + 0.0100 * fr * (1 - 0.5 * s), t) * smooth(0, 0.3, s), w: lerp(0.0050, 0.0094, t), th: 0.0024 }; } },
  risca: { n: 400, ok: (p) => !(Math.abs(p[2] + 0.034) < 0.0024 && p[0] > -0.05 && p[1] > 0.05), f(p, n, r) { const t = isTop(p), L = p[2] < -0.034, fr = smooth(0.0, 0.07, p[0]) * t; return L || t < 0.4 ? { dir: [-0.55, -1, Math.sign(p[2]) * 0.2], lift: 0.10, hug: 0.5, len: 0.028, grav: 0.05, lay: (s) => 0.0026 * smooth(0, 0.4, s), w: 0.0050, th: 0.0018 } : { dir: [-0.50 + 0.35 * fr, 0.15, 1], lift: 0.30 + 0.45 * fr, hug: 0.36, len: 0.070, grav: 0.12, lay: (s) => (0.0065 + 0.0050 * r.k + 0.0085 * fr * (1 - 0.5 * s)) * smooth(0, 0.3, s), w: 0.0096, th: 0.0026 }; } },
  curto: { n: 420, f(p, n, r) { const t = isTop(p), o = away(p, WHORL), j = () => (r() - 0.5) * 0.9; return { dir: [o[0] + 0.45 + j() * t, o[1] * (1 - 0.4 * t) - 0.4 * (1 - t), o[2] + j() * t], lift: 0.12 + 0.55 * t * r(), hug: lerp(0.45, 0.22, t), len: lerp(0.026, 0.042, t) * (0.8 + 0.4 * r()), grav: 0.06, lay: (s) => lerp(0.0022, 0.0055 + 0.0085 * r.k, t) * smooth(0, 0.35, s), w: lerp(0.0052, 0.0080, t), th: 0.0026 }; } },
  topete: { n: 400, f(p, n, r) { const t = isTop(p), fr = smooth(-0.02, 0.065, p[0]) * t; return t < 0.35 ? { dir: [-0.6, -0.9, 0], lift: 0.1, hug: 0.5, len: 0.020, grav: 0.03, lay: (s) => 0.0020 * smooth(0, 0.4, s), w: 0.0048, th: 0.0016 }
    : { dir: [lerp(-0.9, 0.35, fr), 0.30 + 0.8 * fr, 0.14 * (r() - 0.5) - 3 * p[2] * fr], lift: 0.20 + 0.75 * fr, hug: lerp(0.34, 0.05, fr), len: lerp(0.050, 0.076, fr), grav: 0.03, flow: (q, s) => [-0.66 * fr * smooth(0.1, 0.7, s), -0.16 * fr * smooth(0.5, 1, s), 0], lay: (s) => (0.0055 + 0.0045 * r.k + 0.012 * fr) * smooth(0, 0.4, s), w: 0.0094, th: 0.0030 }; } },
  franja: { n: 470, f(p, n, r) { const t = isTop(p), o = away(p, [-0.055, 0.100, 0]), fr = smooth(0.0, 0.05, p[0]); return { dir: [o[0], o[1] * 0.5, o[2] + 0.12 * (r() - 0.5)], lift: 0.16 * t + 0.06, hug: 0.34, len: lerp(0.030, lerp(0.054, 0.046 + 0.006 * r(), fr), Math.max(t, fr * smooth(0.055, 0.065, p[1]))), grav: 0.14, lay: (s) => (0.0030 + 0.0060 * t + 0.0025 * r.k) * smooth(0, 0.3, s), w: lerp(0.0050, 0.0076, t), th: 0.0022, blunt: fr > 0.5 && r.k > 0.6 }; } },
  entradas: { n: 250, f(p, n, r) { const t = isTop(p); return { dir: [-1, -0.7 * (1 - t), 0.15 * (r() - 0.5)], lift: 0.08 + 0.15 * t, hug: 0.42, len: lerp(0.024, 0.044, t), grav: 0.04, lay: (s) => lerp(0.0018, 0.0040 + 0.0025 * r.k, t) * smooth(0, 0.35, s), w: 0.0082, th: 0.0022 }; } },
  calvo: { n: 210, f(p, n, r) { return { dir: [-0.8, -0.7, 0], lift: 0.08, hug: 0.5, len: 0.026, grav: 0.05, lay: (s) => (0.0024 + 0.0015 * r.k) * smooth(0, 0.35, s), w: 0.0074, th: 0.0022 }; } },
  moicano: { n: 620, ok: (p) => Math.abs(p[2]) < 0.0235 && p[1] > -0.045, f(p, n, r) { const e = 1 - Math.abs(p[2]) / 0.026, f0 = smooth(-0.1, 0.05, p[0]); return { dir: [-0.45 + 0.3 * f0, 0.1, -Math.sign(p[2]) * 0.30], lift: 1.5, len: (0.020 + 0.024 * f0) * (0.62 + 0.38 * e) * (0.88 + 0.2 * r()), grav: 0, flow: () => [-0.12, 0, 0], lay: () => 0, w: 0.0100, th: 0.0050 }; } },
  medio: { n: 300, long: true, f(p, n, r) { const t = isTop(p), sd = Math.sign(p[2] + 0.012) || 1, fr = smooth(0.02, 0.07, p[0]) * t; return { dir: [-0.55 + 0.45 * fr, 0.10 * fr, sd * (0.5 + 0.5 * t)], lift: 0.16 + 0.42 * fr, hug: 0.24, long: true, len: lerp(0.075, 0.142, t) * (0.9 + 0.2 * r()), grav: 0.42, flow: (q, s) => [-0.20 * smooth(0.02, 0.06, q[0]) * smooth(0.10, 0.05, q[1]), 0, 0], lay: (s) => (0.0065 + 0.0065 * r.k + 0.0060 * fr) * smooth(0, 0.2, s), w: 0.0142, th: 0.0036, curl: 0.0013, turns: 1.0, segs: 12 }; } },
  comprido: { n: 310, long: true, f(p, n, r) { const t = isTop(p), sd = Math.sign(p[2]) || 1, fr = smooth(0.0, 0.07, p[0]); return { dir: [-0.55 + 0.1 * fr, 0, sd * (0.3 + 0.6 * t)], lift: 0.10 + 0.12 * t, hug: 0.24, long: true, len: lerp(0.150, 0.250, t) * (0.92 + 0.16 * r()), grav: 0.46, flow: (q, s) => [-0.30 * smooth(-0.005, 0.045, q[0]) * smooth(0.10, 0.03, q[1]), 0, 0], lay: (s) => (0.0050 + 0.0065 * r.k + 0.002 * t) * smooth(0, 0.15, s), w: 0.0146, th: 0.0036, curl: 0.0011, turns: 1.2, segs: 17 }; } },
  faixa: { n: 300, long: true, f(p, n, r) { const t = isTop(p); return { dir: [-1, 0.1 * t, Math.sign(p[2]) * 0.10], lift: 0.12 + 0.2 * t * smooth(0.0, 0.06, p[0]), hug: 0.28, long: true, len: lerp(0.110, 0.215, smooth(-0.06, 0.07, p[0])) * (0.92 + 0.16 * r()), grav: 0.22, flow: (q, s) => [-0.34 * smooth(-0.07, -0.02, q[0]), 0, 0], lay: (s) => (0.0040 + 0.0060 * r.k + 0.003 * t) * smooth(0, 0.15, s), w: 0.0140, th: 0.0036, curl: 0.0014, turns: 1.4, segs: 16 }; } },
  cacheado: { n: 300, f(p, n, r) { const t = isTop(p), o = away(p, WHORL); return { dir: [o[0] + 0.3 + (r() - 0.5), o[1] * 0.4, o[2] + (r() - 0.5)], lift: 0.5 + 0.5 * r(), len: lerp(0.030, 0.052, t) * (0.8 + 0.4 * r()), grav: 0.14, lay: (s) => lerp(0.003, 0.006 + 0.008 * r.k, t) * smooth(0, 0.3, s), w: 0.0056, th: 0.0036, cap: 0.022, curl: 0.0042, turns: 1.5 + r(), segs: 12 }; } },
  cachos: { n: 300, long: true, f(p, n, r) { const t = isTop(p), o = away(p, [-0.03, 0.10, 0]), a = r() * 6.28, m = 0.9 * smooth(0.45, 0.95, n[1]); return { dir: [o[0] + 0.15 + 0.7 * (r() - 0.5) + m * Math.cos(a), o[1] * 0.3, o[2] + 0.7 * (r() - 0.5) + m * Math.sin(a)], lift: (0.8 + 0.5 * r()) * (1 - 0.45 * m), len: lerp(0.062, 0.085, t) * (0.8 + 0.4 * r()), grav: 0.27, lay: (s) => (0.008 + 0.016 * r.k * (0.4 + 0.6 * t)) * smooth(0, 0.25, s), w: 0.0066, th: 0.0044, cap: 0.036, curl: 0.0062, turns: 2.0 + r(), segs: 16 }; } },
};

function* tie(M, style, knot, r, q, o) {
  // Puxado para trás até o nó.
  for (const [i, R] of roots(style, o.n * q, r).entries()) {
    if (i % 24 === 23) yield;
    r.k = r();
    const D = Math.hypot(R.p[0] - knot[0], R.p[1] - knot[1], R.p[2] - knot[2]);
    const path = grow(R, { dir: toward(R.p, knot), len: D * 1.10, n: Math.max(5, Math.round(o.segs * (q < 0.9 ? 0.5 : 1))), lift: 0.05, grav: 0, flow: (p, t) => { const f = toward(p, knot); return [f[0] * 1.4, f[1] * 1.4, f[2] * 1.4]; }, lay: (t) => (0.0024 + 0.0034 * r.k) * smooth(0, 0.3, t) + 0.004 * smooth(0.6, 1, t) });
    if (o.rope) rope(M, path, 0.0056, r(), q < 0.4 ? 4 : q < 0.9 ? 5 : 7, (l, g, t) => 0.9 + 0.12 * Math.sin(l * 700 + g * 2)); else ribbon(M, path, 0.0088 / Math.sqrt(q), 0.0022, r(), q < 0.4 ? 3 : q < 0.9 ? 4 : 6, { blunt: true });
  }
}
function tail(M, from, r, q, count, len, w, o = {}) {
  if (q > 0.4 && q < 0.9) { count = Math.round(count * 0.6); w *= 1.3; }
  for (let i = 0; i < count; i++) {
    const a = (i / count) * 6.283 + r(), k = Math.sqrt(r()) * o.spread;
    const R = { p: [from[0] + 0.004 * Math.cos(a), from[1] + k * Math.cos(a), from[2] + k * Math.sin(a)], n: [-0.8, 0.45 * Math.cos(a), 0.7 * Math.sin(a)] };
    norm(R.n); r.k = r();
    const path = grow(R, { dir: [-0.8, o.up ?? 0.2, 0], len: len * (0.85 + 0.3 * r()), n: q < 0.4 ? 5 : q < 0.9 ? 8 : 13, lift: 0.4, grav: 0.34, lay: () => 0.004, curl: o.curl, turns: 1.6, ph: a });
    if (o.rope) rope(M, path, w, r(), q < 0.4 ? 4 : 7, (l, g) => 0.9 + 0.12 * Math.sin(l * 700 + g * 2)); else ribbon(M, path, w, w * 0.45, r(), q < 0.4 ? 4 : 6);
  }
}
function ringTie(M, c, ax, R, th) { // elástico em volta do nó
  const A = norm(cross(ax, [0, 0, 1])), B = [0, 0, 1], path = [];
  for (let i = 0; i <= 14; i++) { const a = (i / 14) * 2 * Math.PI, n = [0, 1, 2].map((k) => A[k] * Math.cos(a) + B[k] * Math.sin(a)); path.push({ p: [0, 1, 2].map((k) => c[k] + n[k] * R), n }); }
  rope(M, path, th, 0.02, 5, () => 1);
}

// Cordas penduradas de uma grade no couro.
function* gridRopes(M, style, r, q, o) {
  const st = GRID * (q < 0.4 ? 1.9 : (o.step || 1) * (q < 0.9 ? 1.18 : 1)), n = [0, 0, 0];
  const ni = Math.ceil(0.082 / (st * 0.9)), nj = Math.ceil((2.3 * 0.088) / st);
  for (let i = -ni; i < ni; i++) for (let j = -nj; j <= nj; j++) {
    if (j === -nj && i & 1) yield;
    const s = (i + 0.5) * st * 0.9, f = ((j + 0.25 * (i & 1 ? 1 : -1)) * st) / 0.088;
    if (Math.abs(s) > 0.082) continue;
    const z = Math.sin(clamp(s / 0.082, -1.4, 1.4)), c = Math.sqrt(Math.max(0, 1 - z * z)), p = scalp([c * Math.sin(f), c * Math.cos(f), z], n);
    if (hairDensity(style, p[0], p[1], p[2]) < 0.2 && hairDensity(style, p[0] - 0.006, p[1] + 0.006, p[2]) < 0.2) continue;
    r.k = r();
    const g = o.f(p, n, r), path = grow({ p, n: n.slice() }, { ...g, n: Math.max(4, Math.round(g.len / (q < 0.4 ? 0.035 : q < 0.9 ? 0.017 : 0.0065))) });
    rope(M, path, g.R * (q < 0.4 ? 1.7 : q < 0.9 ? 1.18 : 1), r(), q < 0.4 ? 4 : q < 0.9 ? 5 : 9, o.bump(g.R), o.twist || 0);
  }
}

// Monta o cabelo. q: 1 vitrine, 0,5 perto na partida, 0 longe.
export function hairMesh(style, seed, q) { const S = hairSteps(style, seed, q); for (;;) { const r = S.next(); if (r.done) return r.value; } }
export function* hairSteps(style, seed, q) { // o mesmo, aos pedaços
  const M = new Mesh(); if (style === 'careca' || style === 'raspado') return M;
  const r = rng(seed ^ 0x9e37), far = q < 0.4, hero = q > 0.9;
  if (HEIGHT[style]) {
    const G = far ? baseGrid(16, 20) : hero ? baseGrid(144, 144) : baseGrid(52, 56);
    yield* shell(M, style, HEIGHT[style], G, 4, far ? 0 : { black: 0.0042, crespo: 0.0030, quadrado: 0.0022, degrade: 0.0013 }[style] || 0.0005);
    return M;
  }
  if (far) yield* shell(M, style, (x, y) => FAR[style] * lerp(0.45, 1, up(y)), baseGrid(16, 20), 2, 0);
  if (style === 'nago') {
    if (far) return M;
    const n = [0, 0, 0];
    for (let k = -5; k < 5; k++) {
      const ph = (k + 0.5) * NAGO, path = [], sp = Math.sin(ph), cp = Math.cos(ph);
      for (let a = 1.62; a > -1.30; a -= hero ? 0.045 : 0.09) {
        const p = scalp([Math.sin(a), Math.cos(a) * cp, Math.cos(a) * sp], n);
        // As de fora passam por cima da orelha e descem para a nuca.
        if (hairDensity('raspado', p[0], p[1], p[2]) < 0.4) { if (path.length) break; continue; }
        const e = 0.0026 + 0.0022 * smooth(0.4, 1.0, Math.abs(ph)); path.push({ p: [p[0] + n[0] * e, p[1] + n[1] * e, p[2] + n[2] * e], n: n.slice() });
      }
      if (path.length < 5) continue;
      const e = path[path.length - 1], T = norm([0, 1, 2].map((c) => e.p[c] - path[path.length - 3].p[c])), g = grow({ p: e.p, n: e.n }, { dir: T, len: 0.045 + 0.02 * r(), n: hero ? 9 : 5, lift: 0.25, grav: 0.35, lay: () => 0.003 });
      path.push(...g.slice(1)); rope(M, path, 0.0066, r(), hero ? 9 : 6, braid(0.0066), 0.7);
    }
    return M;
  }
  if (style === 'box') { yield* gridRopes(M, style, r, q, { step: 0.72, bump: braid, twist: 0.7, f: (p, n, r) => ({ dir: [-0.45, 0, Math.sign(p[2] + (r() - 0.5) * 0.02) * 0.6], lift: 0.35, hug: 0.18, long: true, len: 0.17 + 0.035 * r(), grav: 0.45, flow: (s) => [-0.20 * smooth(0.0, 0.05, s[0]) * smooth(0.11, 0.05, s[1]), 0, 0], lay: () => 0.006 + 0.010 * r.k, R: 0.0044 }) }); return M; }
  if (style === 'dreads') { yield* gridRopes(M, style, r, q, { step: 0.86, bump: () => (l, g) => 0.90 + 0.10 * Math.sin(l * 520 + g * 2 + 1) + 0.06 * Math.sin(l * 1300 - g * 3), twist: 1.2, f: (p, n, r) => ({ dir: [-0.35, 0, Math.sign(p[2] + (r() - 0.5) * 0.03) * 0.6], lift: 0.50, hug: 0.14, long: true, len: 0.125 + 0.04 * r(), grav: 0.42, flow: (s) => [-0.17 * smooth(0.02, 0.06, s[0]) * smooth(0.11, 0.05, s[1]), 0, 0], lay: () => 0.008 + 0.012 * r.k, R: 0.0066 }) }); return M; }
  if (style === 'twist') { yield* gridRopes(M, style, r, q, { step: 0.50, bump: coil, twist: 1.0, f: (p, n, r) => ({ dir: [0.3 * (r() - 0.5) + 0.12, 0.1, 0.4 * (r() - 0.5)], lift: 1.1, len: lerp(0.012, 0.030, isTop(p)) * (0.85 + 0.3 * r()), grav: 0.16, lay: () => 0.004, R: 0.0056 }) }); return M; }
  if (style === 'dreads_presos') { const K = [-0.100, 0.078, 0]; yield* tie(M, style, K, r, q, { n: 120, segs: 13, rope: true }); ringTie(M, [K[0] - 0.012, K[1] + 0.006, 0], [-1, 0.5, 0], 0.0175, 0.0045); tail(M, [K[0] - 0.014, K[1] + 0.008, 0], r, q, far ? 7 : 17, 0.125, 0.0066, { spread: 0.012, up: 0.75, rope: true }); return M; }
  if (style === 'coque') {
    const K = [-0.092, 0.080, 0], c = [-0.112, 0.094, 0]; yield* tie(M, style, K, r, q, { n: 230, segs: 11 }); ringTie(M, [-0.098, 0.084, 0], [-1, 0.7, 0], 0.0165, 0.004);
    // Coque: mechas enroladas numa bola, com miolo.
    rope(M, [-1, -0.92, -0.7, -0.35, 0, 0.35, 0.7, 0.92, 1].map((t) => ({ p: [c[0] - 0.021 * t * 0.75, c[1] + 0.021 * t * 0.66, 0], n: [0, 0, 1] })), 0.021, 0.4, far ? 5 : 12, (l, g, t) => Math.sqrt(Math.max(0.0004, 1 - (2 * t - 1) * (2 * t - 1))));
    for (let i = 0, n = far ? 6 : hero ? 26 : 14; i < n; i++) {
      const tilt = r() * 3.1, a0 = r() * 6.28, R = 0.0235 + 0.004 * r(), path = [], X = norm([Math.cos(tilt), Math.sin(tilt) * 0.6, 0.5 * (r() - 0.5)]), Y = norm(cross(X, [0.2, 0.3, 1])), m = far ? 5 : hero ? 14 : 8;
      for (let j = 0; j <= m; j++) { const a = a0 + (j / m) * 3.6, d = norm([0, 1, 2].map((q0) => X[q0] * Math.cos(a) + Y[q0] * Math.sin(a))); path.push({ p: [c[0] + d[0] * R, c[1] + d[1] * R, c[2] + d[2] * R], n: d }); }
      ribbon(M, path, far ? 0.016 : hero ? 0.0085 : 0.0110, 0.0048, r(), hero ? 6 : 4);
    }
    return M;
  }
  if (style === 'rabo') { const K = [-0.106, 0.052, 0]; yield* tie(M, style, K, r, q, { n: 230, segs: 11 }); ringTie(M, [-0.114, 0.054, 0], [-1, 0.25, 0], 0.0150, 0.004); tail(M, [-0.114, 0.055, 0], r, q, far ? 5 : 30, 0.165, far ? 0.016 : 0.0088, { spread: 0.011, up: 0.35, curl: 0.0025 }); return M; }
  const K = COMB[style]; if (!K || (far && !K.long)) return M;
  const count = far ? 30 : K.n * (hero ? 1 : 0.42), wide = far ? 2.7 : hero ? 1 : 1.55;
  for (const [i, R] of roots(style, count, r, K.ok).entries()) {
    if (i % 24 === 23) yield;
    r.k = r();
    const s = K.f(R.p, R.n, r), segs = far ? 4 : Math.max(4, Math.round((s.segs || 7) * (hero ? 1 : 0.6)));
    const path = grow(R, { ...s, n: segs, ph: r() * 6.28, curl: far ? 0 : s.curl });
    ribbon(M, path, s.w * wide, s.th * (far ? 1.6 : 1), r(), far ? 3 : hero ? 7 : 4, { blunt: s.blunt });
  }
  return M;
}

// Barba com volume: fios curtos por cima da pele já erguida (shape.js) e, na longa,
// até o peito do queixo.
export const RISE = 0.72; // quanto do comprimento a pele sobe
export function* beardSteps(style, seed, q) { // aos pedaços
  const M = new Mesh(), long = BEARD[style] ? BEARD[style][1] : 0; if (q < 0.4 || long < (q > 0.9 ? 0.002 : 0.005)) return M;
  const r = rng(seed ^ 0x51ab), hero = q > 0.9, G = baseGrid(96, 96), Q = naPele(G), list = [], keep = hero ? 0.62 : 0.10, thick = smooth(0.002, 0.007, long);
  for (let j = 30; j < G.R; j++) for (let k = 8; k < G.N - 8; k++) {
    if (r() > keep) continue;
    const i = (j * G.W + k) * 3, p = [Q[i], Q[i + 1], Q[i + 2]], m0 = beardMask(style, G.P[i], G.P[i + 1], G.P[i + 2]);
    if (m0 < (p[0] < 0.03 ? 0.7 : 0.45)) continue; // (na borda de trás, fio solto vira garra)
    // Normal da face de verdade: vizinhos na grade.
    const a = i - 3, b = i + 3, c = i - G.W * 3, d = i + G.W * 3, u = [Q[a] - Q[b], Q[a + 1] - Q[b + 1], Q[a + 2] - Q[b + 2]], v = [Q[c] - Q[d], Q[c + 1] - Q[d + 1], Q[c + 2] - Q[d + 2]], m = norm(cross(u, v));
    if (m[0] * p[0] + m[2] * p[2] < 0) { m[0] *= -1; m[1] *= -1; m[2] *= -1; }
    const h = long * RISE * m0 - 0.0006, w = 0.0012 * (r() - 0.5);
    list.push({ p: [p[0] + m[0] * h, p[1] + m[1] * h + w, p[2] + m[2] * h + w], n: m, m0 });
  }
  yield; list.sort((a, b) => a.p[1] - b.p[1]);
  for (const R of list) {
    const p = R.p, az = Math.abs(p[2]), chin = smooth(-0.070, -0.100, p[1]) * smooth(0.05, 0.02, az), mus = p[1] > -0.064 && p[0] > 0.066 && az < 0.034, sg = Math.sign(p[2]) || 1;
    // Bigode: penteado do meio para fora, rente ao lábio.
    const len = (mus ? 0.0075 : style === 'longa' ? lerp(0.013, 0.042, chin) : lerp(0.0075, 0.0125, chin)) * lerp(0.5, 1, thick) * lerp(0.6, 1, R.m0), dir = mus ? [-0.25 * az / 0.03, -0.20 - 0.9 * smooth(0.018, 0.030, az), sg * lerp(0.7, 0.45, smooth(0.018, 0.030, az))] : [0.25 * chin, -1, -0.25 * p[2] / 0.05 * chin], lift = mus ? 0.10 : 0.30;
    const path = [{ p: p.slice(), n: R.n }], d = norm([dir[0] + R.n[0] * lift, dir[1] + R.n[1] * lift, dir[2] + R.n[2] * lift]), S = hero ? (len > 0.02 ? 6 : 3) : 3, L = len * (0.75 + 0.5 * r()), cur = p.slice();
    for (let i = 1; i <= S; i++) { d[1] -= mus ? 0.05 : 0.25; d[2] -= mus ? 0 : p[2] * 2.2 * (i / S); norm(d); for (let c = 0; c < 3; c++) cur[c] += (d[c] * L) / S; path.push({ p: cur.slice(), n: R.n }); }
    ribbon(M, path, (mus ? 0.0011 : lerp(0.0011, 0.0019, thick)) * (hero ? 1 : 2.8), 0.0007, r(), 3, { puff: 0.75, kind: 5 });
  }
  return M;
}

// Leva pontos do espaço canônico para o rosto w. F: guarda o deslocamento pronto de
// cada campo (vitrine), e mudar um controle vira uma soma.
const WIDE = ['wide', 'fore', 'temple', 'long', 'jaw', 'chin', 'chinW', 'square', 'puff', 'cheek', 'mound', 'neck'];
export function shape(P, w, F) {
  const out = new Float32Array(P), n = P.length, o = [0, 0, 0];
  if (F) {
    for (const id of WIDE) {
      const k = w[id]; if (!k) continue;
      let D = F[id];
      if (!D) { D = F[id] = new Float32Array(n); for (let i = 0; i < n; i += 3) { fieldAt(id, P[i], P[i + 1], P[i + 2], o); D[i] = o[0]; D[i + 1] = o[1]; D[i + 2] = o[2]; } }
      for (let i = 0; i < n; i++) out[i] += D[i] * k;
    }
    return out;
  }
  const W = {}; for (const id of WIDE) if (w[id]) W[id] = w[id];
  for (let i = 0; i < n; i += 3) { deformPt(W, P[i], P[i + 1], P[i + 2], o); out[i] = o[0]; out[i + 1] = o[1]; out[i + 2] = o[2]; }
  return out;
}

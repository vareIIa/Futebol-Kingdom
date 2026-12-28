// Calção inteiriço, do cós às barras, e a calça do agasalho.
//
// Cada metade é um tubo: no quadril é meio corpo, fechado pelo plano do meio (z = 0, onde as
// duas se encontram na costura do gancho), e embaixo do gancho vira a perna. Os anéis são
// deitados; cada ponto é achado andando do meio da perna para fora até a superfície do corte,
// a união suave do quadril com as duas pernas. Assim não há costura entre cilindros.
import { R } from './atlas.js';
import { AX, AZ, BI, CLOTH, blend, chain, clamp, lerp, prof, range, ring, sb, smooth } from './geo.js';
import { PECAS, noPano } from './pecas.js';
import { legWeights } from './perna.js';
import { recuo, vCalca } from './roupa/moldes.js';

// Quadril do calção, já com a folga: y, frente, costas, meia largura.
const QUADRIL = [
  [0.800, 0.093, 0.107, 0.164],
  [0.835, 0.102, 0.119, 0.173],
  [0.880, 0.107, 0.125, 0.174],
  [0.930, 0.107, 0.124, 0.168],
  [0.980, 0.102, 0.113, 0.155],
  [1.015, 0.097, 0.102, 0.144],
  [1.028, 0.095, 0.099, 0.140],
  [1.045, 0.095, 0.099, 0.140],
];
// Perna do calção: d (do quadril), frente, costas, lado.
const PERNA = [
  [0.000, 0.098, 0.112, 0.076],
  [0.100, 0.108, 0.119, 0.080],
  [0.180, 0.113, 0.115, 0.088],
  [0.295, 0.114, 0.110, 0.098],
];
// A coxa que está dentro (a mesma de perna.js, arredondada): d, frente, costas, fora, dentro.
const COXA = [[0.03, 0.074, 0.078, 0.068, 0.062], [0.10, 0.090, 0.084, 0.074, 0.080], [0.16, 0.098, 0.085, 0.081, 0.090], [0.22, 0.099, 0.082, 0.083, 0.090], [0.30, 0.089, 0.073, 0.074, 0.081]];
const CINTURA = 1.045, GANCHO = 0.797, EIXO = 0.102, X0 = 0.003;
export const BARRA_CALCAO = 0.295;
// Calça do agasalho: d, raio frente/trás, raio lado, x.
const PANTS = [
  [0.02, 0.098, 0.092, 0.003],
  [0.12, 0.103, 0.097, 0.004],
  [0.25, 0.093, 0.087, 0.004],
  [0.40, 0.076, 0.070, 0.003],
  [0.48, 0.070, 0.064, 0.000],
  [0.60, 0.071, 0.062, -0.003],
  [0.74, 0.058, 0.054, -0.002],
  [0.835, 0.050, 0.049, 0.002],
  [0.860, 0.047, 0.046, 0.004],
];

const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const bico = (x) => Math.max(0, 1 - Math.abs(x) * 8);

// O corte de um porte: ponto(u, y) na metade direita; a esquerda é o espelho.
export function corte(C) {
  const { wX, wL } = C, q = [], p = [], { quadril: QU, perna: PE } = C.baixo || { quadril: QUADRIL, perna: PERNA };
  const quadril = (x, y, z) => {
    prof(QU, y, q);
    const rx = (x > 0 ? q[0] : q[1]) * wX, rz = q[2] * wL, k = Math.pow(Math.pow(Math.abs(x) / rx, 2.3) + Math.pow(Math.abs(z) / rz, 2.3), 1 / 2.3);
    return (k - 1) * Math.min(rx, rz) + 2.5 * Math.max(0, GANCHO - y);
  };
  const perna = (x, y, z) => {
    prof(PE, 0.93 - y, p);
    const rx = (x > X0 ? p[0] : p[1]) * wL, rz = p[2] * wL;
    return (Math.hypot((x - X0) / rx, (z - EIXO) / rz) - 1) * Math.min(rx, rz) + 1.6 * Math.max(0, y - 0.88);
  };
  const U = (x, y, z) => (y > 1.0 ? quadril(x, y, z) : y < GANCHO - 0.03 ? perna(x, y, z) : smin(quadril(x, y, z), perna(x, y, z), 0.045));
  // Do eixo da perna para fora, na direção (c, e); o plano do meio segura.
  const raio = (c, e, y) => {
    let a = 0.02, b = e < 0 ? Math.min(0.24, EIXO / -e) : 0.24;
    if (U(X0 + c * b, y, EIXO + e * b) <= 0) return b;
    for (let i = 0; i < 11; i++) { const m = (a + b) / 2; if (U(X0 + c * m, y, EIXO + e * m) > 0) b = m; else a = m; }
    return (a + b) / 2;
  };
  // Frente e costas no plano do meio (as quinas de cada metade, onde fica a costura).
  const quina = new Map(), quinas = (y) => {
    let v = quina.get(y); if (v) return v;
    const f = (sg) => { let a = 0, b = 0.24; for (let i = 0; i < 11; i++) { const m = (a + b) / 2; if (U(sg * m, y, 0) > 0) b = m; else a = m; } return (a + b) / 2; };
    v = [f(1), f(-1)]; quina.set(y, v); return v;
  };
  return {
    // u em volta da perna direita: 0 fora, 0,25 frente, 0,5 dentro, 0,75 costas.
    ponto(u, y, ins, o, i, s) {
      if (s < 0) u = 0.5 - u; // espelho
      u -= Math.floor(u);
      let a = Math.PI / 2 - 2 * Math.PI * u;
      const k = smooth(GANCHO + 0.004, GANCHO + 0.03, y);
      if (k > 0) { const [f, b] = quinas(y); a += k * ((Math.atan2(-EIXO, f - X0) + Math.PI / 4) * bico(u - 0.375) + (Math.atan2(-EIXO, -b - X0) + 3 * Math.PI / 4) * bico(u - 0.625)); }
      const c = Math.cos(a), e = Math.sin(a), r = Math.max(0.01, raio(c, e, y) - ins);
      o[i] = X0 + c * r; o[i + 1] = y; o[i + 2] = Math.max(0, EIXO + e * r) * s;
      if (y <= GANCHO) return;
      if (o[i + 2] * s < 2e-4) o[i + 2] = 0;
      if (k > 0.999) for (const [q, m] of [[0.375, 0], [0.625, 1]]) if (Math.abs(u - q) < 1e-4) { const f = quinas(y); o[i] = m ? -f[1] + ins : f[0] - ins; o[i + 2] = 0; }
    },
    anel(N, s, y, ins = 0) { const o = new Float32Array((N + 1) * 3), f = typeof y === 'function' ? y : () => y; for (let k = 0; k <= N; k++) this.ponto(k / N, f(k / N), ins, o, k * 3, s); return o; },
  };
}
// Barra: sobe um pouco no lado de fora, onde o calção tem a abertura.
const fora = (u, s) => { const d = Math.abs((s > 0 ? u : u - 0.5) - Math.round(s > 0 ? u : u - 0.5)); return Math.exp(-((d / 0.055) ** 2)); };
const fimDe = (C) => (C.baixo ? C.baixo.barra : BARRA_CALCAO);
const barra = (s, fim) => (u) => 0.93 - fim + 0.016 * fora(u, s);
const alturas = (s, t, fim) => { const b = barra(s, fim); return (u) => lerp(CINTURA, b(u), t); };

// Pesos pelo lugar: do corpo para a perna; na costura do gancho os dois lados pesam igual.
export function pesosCalcao(x, y, z, s) {
  const d = 0.93 - y, az = Math.max(0, z * s), eu = (t) => { const hip = sb('hip', t), hiph = sb('hiph', t); return chain([[-0.05, [BI.body, 1]], [0.03, [BI.body, 0.5, hiph, 0.5]], [0.10, [hiph, 0.3, hip, 0.7]], [0.16, [hip, 1]]], d); };
  const perto = (1 - smooth(0, 0.07, az)) * smooth(0.185, 0.135, d);
  if (perto <= 0) return eu(s);
  return blend(blend(eu(s), eu(-s), 0.5 * perto), [BI.body, 1], 0.45 * perto);
}

// O calção como pano: preso no cós, solto até a barra.
export function gradePerna(C, s) {
  const P = s < 0 ? PECAS.pernaL : PECAS.pernaR, F = corte(C), n = P.l - 1, tmp = [], fim = fimDe(C), anda = C.baixo ? C.baixo.anda : 1, d = (j) => (fim - 0.93 + CINTURA) * j / n - (CINTURA - 0.93);
  return {
    P, tipo: 0, anel: (j) => F.anel(P.c, s, alturas(s, j / n, fim)), pesos: (j, k, x, y, z) => pesosCalcao(x, y, z, s),
    sai: (j, x, y, z) => { const e = d(j), meio = e < 0.15 ? smooth(0.004, 0.05, Math.abs(z)) : 1; return j < 2 ? 0 : meio * (0.003 + 0.007 * smooth(-0.05, 0.1, e) + 0.080 * anda * Math.pow(clamp((e - 0.08) / 0.215, 0, 1), 1.3)); },
    // Folga até a coxa.
    entra: (j, x, y, z) => { const v = prof(COXA, Math.max(0.03, d(j)), tmp), a = Math.atan2(z * s - 0.1, x), c = Math.cos(a), e = Math.sin(a), r = 1 / Math.hypot(c / (c > 0 ? v[0] : v[1]), e / (e > 0 ? v[2] : v[3])); return clamp(Math.hypot(x, z * s - 0.1) - r * C.wL - 0.005, 0.003, 0.03); },
    folga: (j) => [1 + 0.07 * anda * smooth(0.0, 0.2, d(j)), 1.02],
    coxa: C.baixo ? 0.014 : 0.008,
    // Abaixo do gancho, o quanto cada perna do calção fica do seu lado (e qual é ele).
    meio: (j) => { const p = smooth(GANCHO + 0.005, GANCHO - 0.035, 0.93 - d(j)); return p > 0 ? -p - (s < 0 ? 0 : 2) : 0; },
  };
}

export function* calcao(g, C) {
  const { K, at } = C;
  if (C.comprida) return;
  const F = corte(C), M = K(7, 24), fim = fimDe(C);
  for (const s of [-1, 1]) {
    const N = K(16, 32), P = s < 0 ? PECAS.pernaL : PECAS.pernaR, rect = s < 0 ? at.shortsL : at.shortsR, cls = s < 0 ? 2 : 3, w = (k, u, x, y, z) => pesosCalcao(x, y, z, s);
    const linha = (t) => t * (P.l - 1), costura = (y, z) => (y > GANCHO - 0.03 ? smooth(0, 0.035, Math.abs(z)) : 1), pn = (t, l) => (u, x, y, z) => noPano(P, u, linha(t), l * costura(y, z)), tD = (d) => (d - 0.93 + CINTURA) / (fim - 0.93 + CINTURA);
    // Sombra da camisa em cima, da virilha e de um lado contra o outro.
    const ao = (x, y, z) => 1 - 0.32 * smooth(0.80, 0.86, y) - 0.30 * smooth(0.045, 0.0, Math.abs(z)) * smooth(0.90, 0.80, y) * smooth(0.60, 0.74, y);
    // (N múltiplo de 8: as quinas do meio caem em cima de um ponto do anel.)
    const rings = [], fundo = C.cima ? recuo(C.cima) : (x, y) => 0.020 * smooth(0.835, 0.875, y);
    // Forro: fecha contra a coxa lá dentro; sem ele, a perna erguida mostra o campo pela boca do calção.
    const dentro = tD(fim - 0.033), pinta = (p, v) => (C.baixo ? { vs: Array.from({ length: N + 1 }, (_, k) => vCalca(p[k * 3 + 1])) } : { v });
    rings.push({ p: F.anel(N, s, 0.93 - (fim - 0.115), 0.045), v: 0.95, rect: at.innerS, w, cls, ao: 0.30 });
    rings.push({ p: F.anel(N, s, alturas(s, dentro, fim), 0.007), v: 0.5, rect: at.innerS, w, cls, ao: 0.52, pn: pn(dentro, -1) });
    rings.push({ p: F.anel(N, s, alturas(s, 1, fim), 0.004), v: 0, rect: at.innerS, w, cls, ao: 0.72, pn: pn(1, -1) });
    const boca = F.anel(N, s, alturas(s, 1, fim), 0.004); rings.push({ p: boca, ...pinta(boca, 0), rect, w, brk: true, cls, ao, pn: pn(1, 1) });
    for (let j = 0; j <= M; j++) { const t = 1 - j / M, p = F.anel(N, s, alturas(s, t, fim)); rings.push({ p, ...pinta(p, 1 - t), rect, w, cls, ao, pn: pn(t, 1), fundo }); }
    // (A parede do meio fica, escondida: sem ela a costura mostraria o céu por uma fresta.)
    g.tube(rings, N);
    yield;
  }
}

// Calça do agasalho, por cima da perna (no lugar de calção e meião), com o quadril dela.
export function* calca(g, C) {
  const { K, wX, wL } = C, tmp = [];
  {
    const N = K(12, 28), rings = [], T = [[0.775, 0.0004, 0.0004, 0.0004], [0.780, 0.030, 0.035, 0.035], [0.792, 0.070, 0.085, 0.075], [0.810, 0.092, 0.104, 0.115], [0.840, 0.102, 0.111, 0.155], [0.880, 0.105, 0.113, 0.172], [0.920, 0.106, 0.113, 0.170], [0.980, 0.104, 0.112, 0.160], [1.040, 0.100, 0.104, 0.145]];
    for (const y of range(0.775, 1.04, K(4, 12))) { const v = prof(T, y, tmp); rings.push({ p: ring(N, [0, y, 0], AX, AZ, v[0] * wX, v[1] * wX, v[2] * wL, v[2] * wL, 2.2), v: 0.93, rect: R.legL, mat: CLOTH, w: [BI.body, 1], ao: 1 - 0.35 * smooth(0.83, 0.785, y) }); }
    g.tube(rings, N);
  }
  for (const s of [-1, 1]) {
    const N = K(9, 20), wPant = legWeights(s), cls = (d) => (d < 0.3 ? (s < 0 ? 2 : 3) : d > 0.47 && d < 0.8 ? (s < 0 ? 4 : 5) : 0), rings = [];
    const pr = (d, ins) => { const v = prof(PANTS, d, tmp); return ring(N, [v[2], 0.93 - d, s * lerp(0.104, 0.1, smooth(0.1, 0.4, d))], AX, AZ, (v[0] - ins) * wL, (v[0] - ins) * wL, (v[1] - ins) * wL, (v[1] - ins) * wL); };
    rings.push({ p: pr(0.835, 0.008), v: 0, rect: R.innerS, w: wPant(0.835), ao: 0.5 });
    rings.push({ p: pr(0.858, 0.004), v: 0.02, rect: s < 0 ? R.legL : R.legR, w: wPant(0.858), brk: true, cls: 0 });
    for (const d of range(0.856, 0.02, K(9, 34))) rings.push({ p: pr(d, 0), v: 1 - d / 0.9, rect: s < 0 ? R.legL : R.legR, mat: CLOTH, w: wPant(d), cls: cls(d), ao: (x, y, z) => 1 - 0.24 * clamp(-(z - s * 0.1) * s / 0.09, 0, 1) * smooth(0.25, 0.02, d) });
    g.tube(rings, N);
    yield;
  }
}

// Boné, chapéu, gorro e óculos: peças da cabeça (cabeca.js), no espaço dela (head.js: x frente,
// y cima, z direita, a partir do meio da cabeça). Nascem do mesmo crânio que o cabelo contorna e
// passam pela mesma deformação do rosto, então servem em qualquer cabeça.
import { AX, AZ, BI, Geo, clamp, lerp, range, ring, smooth } from '../geo.js';
import { skullDist } from '../head.js';
import { fio } from './cima.js';
import { RUA } from './moldes.js';

const W = [BI.head, 1], X0 = -0.012, Y0 = 0.030, VOLTA = 72;
// Altura da beirada na testa, em cima da orelha e na nuca.
const LINHA = { bone: [0.055, 0.038, 0.008], aba_reta: [0.057, 0.039, 0.012], bucket: [0.052, 0.041, 0.024], gorro: [0.052, 0.036, -0.004] };
const linha = (tipo, a) => { const [f, l, n] = LINHA[tipo]; return (f + n + 2 * l) / 4 + (f - n) / 2 * Math.cos(a) + (f + n - 2 * l) / 4 * Math.cos(2 * a); };
// Distância do eixo até e metros acima do crânio: na horizontal da altura y, ou do meio da cabeça
// na elevação f. (a: 0 na frente, π/2 à direita.)
const raio = (a, y, e) => { const c = Math.cos(a), s = Math.sin(a); let r = 0.09; for (let i = 0; i < 9; i++) r -= skullDist(X0 + c * r, y, s * r) - e; return r; };
const alem = (a, f, e) => { const q = Math.cos(f), c = q * Math.cos(a), s = q * Math.sin(a), h = Math.sin(f); let r = 0.09; for (let i = 0; i < 9; i++) r -= (skullDist(X0 + c * r, Y0 + h * r, s * r) - e) * 0.95; return [X0 + c * r, Y0 + h * r, s * r]; };
// Emenda na nuca, meio da textura na testa.
const angulo = (k) => Math.PI * (1 - 2 * k / VOLTA);
const anel = (f) => { const p = new Float32Array((VOLTA + 1) * 3); for (let k = 0; k <= VOLTA; k++) p.set(f(angulo(k), k), k * 3); return p; };

// O cabelo debaixo do chapéu deita no couro; da beirada para baixo volta ao volume dele aos poucos
// (na têmpora mais devagar, senão a massa vira uma aba).
export function assenta(M, tipo) {
  const { P, N } = M, n = [0, 0, 0];
  for (let i = 0; i < P.length; i += 3) {
    let foi = 0;
    for (let q = 0; q < 4; q++) {
      const a = Math.atan2(P[i + 2], P[i] - X0), d = skullDist(P[i], P[i + 1], P[i + 2], n), sobra = d - 0.0024 - lerp(0.22, 0.85, smooth(1.1, 2.0, Math.abs(a))) * Math.max(0, linha(tipo, a) - P[i + 1] - 0.004);
      if (sobra <= 1e-5) break;
      for (let c = 0; c < 3; c++) P[i + c] -= n[c] * sobra; foi += sobra;
    }
    if (foi) { const k = smooth(0, 0.006, foi); for (let c = 0; c < 3; c++) N[i + c] = lerp(N[i + c], n[c], k); }
  }
}

// Copa redonda: a beirada dobra para dentro e o pano sobe do crânio. alto(a, t): folga acima dele.
function copa(g, tipo, alto, cai = 0) {
  const f0 = range(0, VOLTA, VOLTA).map((k) => { const a = angulo(k), y = linha(tipo, a); return Math.atan2(y - Y0, raio(a, y, 0.006)); }), rings = [];
  for (const [df, e] of [[0.20, 0.0028], [0.02, 0.0032], [-0.012, 0.0050]]) rings.push({ p: anel((a, k) => alem(a, f0[k] + df, e)), v: 0, rect: RUA.chapeu, w: W, ao: 0.6 });
  for (const t of range(0, 1, 24)) rings.push({ p: anel((a, k) => { const p = alem(a, lerp(f0[k], Math.PI / 2, t), 0.0070 + alto(a, t)), c = cai * smooth(0.35, 1, t); p[0] -= c; p[1] += c * 0.4; return p; }), v: t, rect: RUA.chapeu, w: W });
  g.tube(rings, VOLTA, null, [X0, Y0, 0]);
}
const bojo = (h, frente) => (a, t) => (h + frente * Math.max(0, Math.cos(a)) ** 2 * (1 - smooth(0.5, 1, t))) * smooth(0, 0.6, t);

// Aba da frente. comp: quanto avança; desce: na ponta; curva: quanto os lados caem.
function aba(g, tipo, { comp, desce, curva, meia = 1.12, quina = 0.72 }) {
  const N = 40, T = 9, y0 = linha(tipo, 0), xf = X0 + raio(0, y0, 0.0065), zl = raio(meia, linha(tipo, meia), 0.0060) * Math.sin(meia) + 0.002, xl = X0 + raio(meia, linha(tipo, meia), 0.0060) * Math.cos(meia);
  const em = (s, t, dy, mais) => {
    const a = s * meia, y = linha(tipo, a) + 0.0015, r = raio(a, y, 0.0045), g1 = s * Math.PI / 2, x1 = xl + (xf + comp + mais - xl) * Math.pow(Math.max(0, Math.cos(g1)), quina), z1 = Math.sign(s) * (zl + mais) * Math.pow(Math.abs(Math.sin(g1)), quina);
    return [lerp(X0 + r * Math.cos(a), x1, t), lerp(y, y0 - desce - curva * (z1 / zl) ** 2, t) + dy, lerp(r * Math.sin(a), z1, t)];
  };
  const folha = (L, rect, cy) => g.tube(L.map(([t, dy, mais, v]) => { const p = new Float32Array((N + 1) * 3); for (let k = 0; k <= N; k++) p.set(em(2 * k / N - 1, t, dy, mais), k * 3); return { p, v, rect, w: W, ao: cy > 0 ? 0.72 : 1 }; }), N, null, [xf + comp / 2, cy, 0]);
  const ts = range(0, 1, T);
  folha([...ts.map((t) => [t, 0, 0, t * 0.96]), [1, -0.0007, 0.0009, 0.98], [1, -0.0018, 0.0012, 1]], RUA.aba, -1);
  folha([[1, -0.0018, 0.0012, 1], [1, -0.0030, 0.0007, 0.98], ...ts.reverse().map((t) => [t, -0.0034, 0, t * 0.96])], RUA.abaB, 1);
}
function botaozinho(g, h) { // o do alto do boné
  const y = alem(0, Math.PI / 2, 0.0070 + h)[1];
  g.tube([[0.0078, -0.0015], [0.0078, 0.0010], [0.0055, 0.0030], [0.0001, 0.0036]].map(([r, dy], i) => ({ p: ring(14, [X0, y + dy, 0], AX, AZ, r, r, r, r), v: i / 3 * 0.4 + 0.5, rect: RUA.aba, w: W })), 14);
}

const CHAPEU = {
  bone(g) { copa(g, 'bone', bojo(0.0080, 0.0070)); aba(g, 'bone', { comp: 0.066, desce: 0.012, curva: 0.024 }); botaozinho(g, 0.0080); },
  aba_reta(g) { copa(g, 'aba_reta', bojo(0.0140, 0.0125)); aba(g, 'aba_reta', { comp: 0.070, desce: 0.003, curva: 0.002, meia: 1.16, quina: 0.62 }); botaozinho(g, 0.0140); },
  // Parede quase em pé, tampo chato e aba caída em toda a volta.
  bucket(g) {
    const alto = 0.1235, r0 = range(0, VOLTA, VOLTA).map((k) => raio(angulo(k), linha('bucket', angulo(k)), 0.0068)), rings = [], em = (a, r, y) => [X0 + Math.cos(a) * r, y, Math.sin(a) * r];
    const parede = (t) => (a, k) => { const y = lerp(linha('bucket', a), alto, t), r = r0[k] * lerp(1, 0.87, t); return em(a, y < 0.095 ? Math.max(r, raio(a, y, 0.0060)) : r, y); };
    for (const t of range(0, 1, 12)) rings.push({ p: anel(parede(t)), v: t * 0.60, rect: RUA.chapeu, w: W });
    for (const [q, dy] of [[0.985, 0.0020], [0.95, 0.0032], [0.70, 0.0046], [0.40, 0.0056], [0.001, 0.0060]]) rings.push({ p: anel((a, k) => em(a, r0[k] * 0.87 * q, alto + dy)), v: 1 - 0.38 * q, rect: RUA.chapeu, w: W });
    g.tube(rings, VOLTA, null, [X0, Y0, 0]);
    const folha = (L, rect, cy) => g.tube(L.map(([t, dy, v]) => ({ p: anel((a, k) => em(a, r0[k] - 0.0025 + 0.052 * t, linha('bucket', a) + 0.001 - 0.034 * Math.pow(t, 1.15) + 0.0022 * t * Math.sin(3 * a + 1) + dy)), v, rect, w: W, ao: cy > 0 ? 0.7 : 1 })), VOLTA, null, [X0, cy, 0]), ts = range(0, 1, 8);
    folha([...ts.map((t) => [t, 0, t * 0.96]), [1.02, -0.0014, 1]], RUA.aba, -9); folha([[1.02, -0.0014, 1], ...ts.reverse().map((t) => [t, -0.0028, t * 0.96])], RUA.abaB, 9);
  },
  gorro(g) {
    copa(g, 'gorro', (a, t) => 0.0110 * smooth(0, 0.7, t), 0.010);
    // Dobra: uma faixa mais grossa por cima da beirada.
    g.tube([[0.004, 0.0040, 0], [-0.002, 0.0080, 0], [0.002, 0.0112, 0.05], [0.010, 0.0128, 0.25], [0.022, 0.0132, 0.52], [0.034, 0.0136, 0.80], [0.041, 0.0128, 0.95], [0.043, 0.0100, 1], [0.040, 0.0065, 1]].map(([h, e, v]) => ({ p: anel((a) => { const y = linha('gorro', a) + h, r = raio(a, y, e); return [X0 + Math.cos(a) * r, y, Math.sin(a) * r]; }), v, rect: RUA.dobra, w: W })), VOLTA, null, [X0, Y0, 0]);
  },
};

// Óculos escuros: dois aros num plano que contorna o rosto, ponte e hastes até atrás da orelha.
function oculos(g) {
  const o = { rect: RUA.armacao, w: W }, plano = (z, y) => 0.0992 - 3.2 * z * z + 0.07 * y, N = 40;
  const borda = (s, i, k) => {
    const a = 2 * Math.PI * i / N, c = Math.cos(a), n = Math.sin(a), pt = (v) => Math.sign(v) * Math.pow(Math.abs(v), 0.70);
    const z = 0.0345 + pt(c) * 0.0262 * (1 + 0.10 * n) * (c < 0 && n < 0 ? 1 + 0.16 * n : 1) * k, y = -0.0005 + pt(n) * 0.0205 * k;
    return [plano(z, y) + 0.0016 * (1 - k * k), y, s * z];
  };
  for (const s of [-1, 1]) {
    const frente = [0.985, 0, s * 0.17];
    fio(g, range(0, N, N).map((i) => [borda(s, i, 1), frente]), 8, (t, i) => [0.0019, 0.0016 + 0.0013 * Math.max(0, Math.sin(2 * Math.PI * i / N))], o);
    for (const [recuo, cx] of [[0, -1], [-0.0008, 1]]) g.tube([1, 0.75, 0.5, 0.25, 0.001].map((k) => { const p = new Float32Array((N + 1) * 3), us = [], vs = []; for (let i = 0; i <= N; i++) { const q = borda(s, i, k); q[0] += recuo; p.set(q, i * 3); us.push(clamp((s * q[2] - 0.006) / 0.057, 0, 1)); vs.push(clamp((q[1] + 0.0215) / 0.042, 0, 1)); } return { p, us, vs, rect: RUA.lente, w: W }; }), N, null, [cx, 0, 0]);
    // Haste: rente à têmpora, por cima da orelha e para baixo atrás dela.
    const caminho = [...range(0, 1, 16).map((t) => [lerp(0.0855, -0.010, t), lerp(0.0110, 0.0262, smooth(0.1, 1, t)), 0.0625 + 0.008 * t]), [-0.020, 0.0245, 0.070], [-0.030, 0.0165, 0.070], [-0.038, 0.0040, 0.069]];
    fio(g, caminho.map(([x, y, z]) => { for (let q = 0; q < 6; q++) z += Math.max(0, 0.0030 - skullDist(x, y, z)); return [[x, y, s * z], [0, 0, s]]; }), 8, (t, i) => (i ? [0.0014, lerp(0.0034, 0.0020, t)] : [0.0016, 0.0040]), o);
  }
  fio(g, range(-1, 1, 10).map((t) => [[0.1000, 0.0100 + 0.0030 * (1 - t * t), 0.0100 * t], AX]), 8, () => [0.0017, 0.0021], o);
}

export function naCabeca(look) {
  const g = new Geo();
  if (look.chapeu) CHAPEU[look.chapeu](g);
  if (look.oculos) oculos(g);
  return g.part();
}

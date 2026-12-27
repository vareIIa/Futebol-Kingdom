// O que tem volume na roupa de cima: colarinho, lapela, capuz, bolso, botão. Tudo assenta na
// superfície do tronco (camisa.js), com os mesmos ossos e o mesmo ponto do pano dela, então
// anda junto em qualquer pose. O resto (costura, punho, zíper) é pintura (pintura.js).
import { clamp, lerp, prof, range, ring, smooth } from '../geo.js';
import { lado } from '../braco.js';
import { decote, tronco } from '../camisa.js';
import { HEAD_X, HEAD_Y, noPescoco } from '../head.js';
import { RUA, abre, botaoDe, colo, coluna, fimManga, vTronco } from './moldes.js';

export const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norma = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const mais = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const meio = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

// Uma superfície por (u em volta, h na altura): ponto, normal para fora e o que cada ponto leva.
export function pele(ponto, eixoZ, uv, w, pn) {
  const DU = 0.006, DH = 0.005;
  const normal = (u, h) => {
    const a = ponto(u - DU, h), b = ponto(u + DU, h), c = ponto(u, h - DH), d = ponto(u, h + DH), n = norma(cruz([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [d[0] - c[0], d[1] - c[1], d[2] - c[2]])), p = ponto(u, h);
    return n[0] * p[0] + 0.05 * n[1] + n[2] * (p[2] - eixoZ) < 0 ? [-n[0], -n[1], -n[2]] : n;
  };
  return { ponto, normal, fora: (u, h, e) => mais(ponto(u, h), normal(u, h), e), eixoZ, uv, w, pn };
}
// O tronco. (Do alto da gola para cima vale a última altura.)
export function noTronco(C) {
  const T = tronco(C), p = new Float32Array(3), P = T.pano(1);
  const S = pele((u, h) => { T.ponto(Math.PI / 2 - 2 * Math.PI * u, Math.min(h, 1.545), 0, p, 0); return [p[0], p[1], p[2]]; }, 0, vTronco, (k, u, x, y, z) => T.pesos(k, u, x, y, z), P);
  S.em = (h, z, atras) => coluna(C.cima.T, h, z, atras); S.yOf = T.yOf;
  // Altura a l metros abaixo de h, medidos sobre a superfície (junto do pescoço ela é quase deitada).
  S.desce = (u, h, l) => { let p = S.ponto(u, h), q; for (;;) { if (l < 1e-4) return h; q = S.ponto(u, h - 0.002); const d = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); if (d >= l) return h - 0.002 * l / d; l -= d; h -= 0.002; p = q; } };
  return S;
}

// Retalho sobre a superfície S: em(a, b) → [u, h], com a e b de 0 a 1; e(a, b): altura (m) acima
// dela. As beiradas descem até a superfície. (O pano dele é o ponto de baixo: por isso vai u.)
export function retalho(g, S, na, nb, em, e, rect, uv) {
  const A = [0, ...range(0, 1, na), 1], B = [0, ...range(0, 1, nb), 1], rings = []; let cy = 0;
  B.forEach((b, j) => {
    const us = [], vs = [], uu = [], p = new Float32Array(A.length * 3), borda = j === 0 || j === B.length - 1;
    A.forEach((a, i) => {
      const [u, h] = em(a, b), q = S.fora(u, h, borda || i === 0 || i === A.length - 1 ? -0.0015 : e(a, b));
      p.set(q, i * 3); uu.push(u); const t = uv ? uv(a, b) : [u, S.uv(h)]; us.push(t[0]); vs.push(t[1]); cy += q[1] / A.length / B.length;
    });
    rings.push({ p, us, vs, rect, w: (k, u, x, y, z) => S.w(k, uu[k], x, y, z), pn: S.pn && ((u, x, y, z, k) => S.pn(uu[k], x, y, z)) });
  });
  g.tube(rings, A.length - 1, null, [0, cy, S.eixoZ]);
}

// Fio, corrente ou haste por uma fila de pontos [p, normal]; r(t) → [raio pela normal, raio de lado].
export function fio(g, pts, N, r, o) {
  const n = pts.length, rings = pts.map(([p, m], i) => {
    const a = pts[Math.max(0, i - 1)][0], b = pts[Math.min(n - 1, i + 1)][0], t = norma([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), z = norma(cruz(t, m)), x = cruz(z, t), [rx, rz] = r(i / (n - 1), i);
    return { p: ring(N, p, x, z, rx, rx, rz, rz), v: i / (n - 1), rect: o.rect, w: o.w, pn: o.pn, mat: o.mat };
  });
  g.tube(rings, N);
}

// Botão deitado na superfície, com a beirada mais alta que o meio.
export function botao(g, S, u, h, r, alto, rect = RUA.botao) {
  const N = 12, c = S.ponto(u, h), n = S.normal(u, h), up = norma(cruz(cruz(n, [0, 1, 0]), n)), z = cruz(up, n), w = S.w(0, u, c[0], c[1], c[2]), q = S.pn && S.pn(u, c[0], c[1], c[2]);
  const rings = [[1, -0.001], [1.02, alto * 0.7], [0.86, alto], [0.66, alto * 0.72], [0.001, alto * 0.72]].map(([k, e]) => {
    const p = ring(N, mais(c, n, e), z, up, r * k, r * k, r * k, r * k), us = [], vs = [];
    for (let i = 0; i <= N; i++) { const a = 2 * Math.PI * i / N; us.push(0.5 + 0.49 * k * Math.cos(a)); vs.push(0.5 + 0.49 * k * Math.sin(a)); }
    return { p, us, vs, rect, w, pn: q && (() => q) };
  });
  g.tube(rings, N, null, mais(c, n, -0.02));
}

// Peça varrida em volta do pescoço, da frente esquerda (t = 0), por trás, à frente direita (t = 1).
// secao(u, t) → pontos de controle, do pescoço para fora; m: pontos entre um e outro.
function volta(g, S, u0, nt, m, secao, rect) {
  const ts = range(0, 1, nt), cols = ts.map((t) => {
    const u = lerp(0.25 + u0, 1.25 - u0, t), K = secao(u, t), P = K.map((p, i) => [i, ...p]), out = [], v = [];
    for (let i = 0; i <= (K.length - 1) * m; i++) out.push([...prof(P, i / m, v)]);
    return out;
  });
  // (Um anel por ponto da seção, ao comprido da peça.)
  const n = cols[0].length, rings = [];
  for (let j = 0; j < n; j++) { const p = new Float32Array(ts.length * 3); cols.forEach((c, i) => p.set(c[j], i * 3)); rings.push({ p, us: ts, v: j / (n - 1), rect, w: S.w, pn: (t, x, y, z) => { const u = lerp(0.25 + u0, 1.25 - u0, t); return S.pn(u > 1 ? u - 1 : u, x, y, z); } }); }
  g.tube(rings, nt, null, [-0.01, 1.50, 0]);
}

// Anel do pescoço: ponto no ângulo u, altura y (no corpo parado de tamanho médio) e raios. No
// porte forte o pescoço passa deles: a gola abre com ele e fica a `folga` metros da pele.
const pescoco = (C, u, y, rx, rz, folga = 0.003) => {
  const a = Math.PI / 2 - 2 * Math.PI * u, x = Math.cos(a) * rx * C.wN, z = Math.sin(a) * rz * C.wN, h = C.Y(y);
  const q = noPescoco(h - C.Y(HEAD_Y), Math.atan2(z, x), 0.9 * C.b, -folga), k = Math.max(1, Math.hypot(q[0] + HEAD_X + 0.010, q[2]) / Math.hypot(x, z));
  return [-0.010 + x * k, h, z * k];
};
const atras = (u) => 0.5 - 0.5 * Math.cos(2 * Math.PI * (u - 0.25)); // 0 na frente, 1 na nuca

// Colarinho: pé em volta do pescoço e folha que dobra para fora, com duas pontas na frente.
// alto: do pé; bico: [z, h] da ponta; u0: abertura da frente; folha: largura dela atrás; r: raio do pé;
// bojo: 0 = folha colada, para entrar debaixo de um paletó; deita: sem pé na ponta (gola de lapela).
function colarinho(g, C, S, { alto = 0.034, bico = [0.052, 1.448], u0 = 0.045, folha = 0.030, solto = 0.004, r = 0.066, bojo = 1, deita = 0, rect = RUA.colarinho }) {
  const uB = coluna(C.cima.T, bico[1], bico[0]);
  volta(g, S, u0, 56, 5, (u, t) => {
    const b = atras(u), f = Math.min(t, 1 - t), lado = t < 0.5 ? 0.5 - uB : uB + 1, base = colo(C.L.rua.cima, u);
    // Da ponta (f = 0) a folha encurta depressa até o lado do pescoço.
    const k = smooth(0.0, 0.16, f), h = lerp(bico[1], S.desce(u, 1.545, folha), k), ue = lerp(lado, u, smooth(0, 0.13, f)), top = base + alto * lerp(0.80, 1, b) * lerp(1, smooth(-0.01, 0.12, f), deita), q = lerp(1.0, 1.03, b);
    const pe = S.fora(u, base, 0.0015), cume = pescoco(C, u, top, r * q, (r + 0.004) * q), dobra = pescoco(C, u, top + 0.0015, r * q + 0.0050, (r + 0.004) * q + 0.0050, 0.008);
    const borda = S.fora(ue, h, solto), M = meio(dobra, borda, 0.5), s = S.fora(lerp(ue, u, 0.4), lerp(h, base, 0.45), solto + 0.002), O = meio(M, s, 1 - 0.55 * bojo); O[1] += 0.004 * bojo;
    return [pe, cume, dobra, O, borda, S.fora(ue, h - 0.001, solto * 0.35)];
  }, rect);
}
// Gola de malha: tira canelada em volta do pescoço, deitada no peito e em pé dos lados e atrás.
function gargalo(g, C, S, larg, esp) {
  const D = decote(C), eixo = (p) => Math.hypot(p[0] + 0.010, p[2]);
  volta(g, S, 0, 72, 3, (u) => {
    const h = colo(C.L.rua.cima, u), k = Math.sqrt(clamp((1.545 - h) / 0.030, 0, 1)), em = (l) => S.desce(u, h, l);
    // No porte forte o ombro é alto e a pele passaria por cima da gola: a beirada sobe com ela.
    const col = D(u), perfil = [...range(h, 1.545, 5).map((y) => S.ponto(u, y)), ...range(0.2, 1, 4).map(col)];
    const sobre = (p) => { const r = eixo(p); for (let i = 1; i < perfil.length; i++) { const a = eixo(perfil[i - 1]), b = eixo(perfil[i]); if (a >= r && b <= r) p[1] = Math.max(p[1], lerp(perfil[i - 1][1], perfil[i][1], (a - r) / (a - b || 1)) + esp); } return p; };
    const topo = sobre(meio(pescoco(C, u, 1.562, 0.063, 0.071), S.fora(u, h, esp), k)), dentro = meio(pescoco(C, u, 1.558, 0.059, 0.065, -0.001), S.fora(u, h + 0.002, -0.002), k);
    return [S.fora(u, em(larg), -0.001), S.fora(u, em(larg * 0.94), esp), S.fora(u, em(larg * 0.35), esp * 1.35), topo, dentro];
  }, RUA.gola);
}

// Lapela: do botão ao pescoço, virada para fora. ponta: [z, h] do bico; dali a borda volta para
// dentro (o corte) e segue por baixo da gola.
export const lapelaFora = (tipo, [z1, h1], h) => {
  const h0 = botaoDe(tipo), larg = z1 - abre(tipo, h1), t = clamp((h - h0) / (h1 - h0), 0, 1);
  return abre(tipo, h) + (h <= h1 ? larg * Math.pow(t, 0.78) : larg * lerp(1, 0.62, smooth(h1, h1 + 0.007, h)));
};
function lapela(g, C, S, tipo, { ponta, esp }) {
  const h0 = botaoDe(tipo) + 0.003, b1 = (ponta[1] - h0) / (1.541 - h0), alt = (b) => lerp(h0, 1.541, b); // (anéis juntos no bico)
  const bs = (b) => (b < 0.72 ? b / 0.72 * b1 : b < 0.88 ? lerp(b1, b1 + 0.018, (b - 0.72) / 0.16) : lerp(b1 + 0.018, 1, (b - 0.88) / 0.12));
  for (const s of [-1, 1]) retalho(g, S, 8, 50, (a, b) => { const h = alt(bs(b)), z = lerp(Math.max(0.0008, abre(tipo, h) - 0.002), lapelaFora(tipo, ponta, h), a); return [S.em(h, s * z), h]; },
    (a, b) => esp * (0.60 + 0.55 * Math.sin(Math.PI * (0.15 + a * 0.75))) * smooth(0, 0.12, b), RUA.torso);
}

// Capuz caído: a beirada sobe em volta do pescoço e o saco pende nas costas. Medido sobre o pano,
// a partir da linha da gola, para não derramar no ombro.
function capuz(g, C, S) {
  volta(g, S, 0.010, 72, 5, (u, t) => {
    const b = atras(u), f = Math.min(t, 1 - t), cheio = smooth(-0.03, 0.09, f), sobe = smooth(0.0, 0.45, b), cai = smooth(0.52, 0.96, b), base = colo('moletom', u);
    const comp = lerp(lerp(0.046, 0.062, sobe), 0.205, cai), em = (k) => S.desce(u, base, comp * k), e = (x) => 0.003 + x * cheio, prega = 0.004 * Math.sin(t * 40) * cai * (1 - cai * 0.6);
    return [S.fora(u, base + 0.002, 0.001), pescoco(C, u, base + lerp(0.012, 0.026, sobe), lerp(0.080, 0.072, sobe), 0.078), pescoco(C, u, base + lerp(0.018, 0.056, sobe), 0.092, 0.092 + 0.004 * sobe, 0.012),
      S.fora(u, em(0.22), e(lerp(0.026, 0.056, sobe))), S.fora(u, em(0.50), e(lerp(lerp(0.024, 0.040, sobe), 0.052, cai) + prega)), S.fora(u, em(0.80), e(lerp(0.018, 0.042, cai) + prega)), S.fora(u, em(0.98), e(lerp(0.007, 0.016, cai))), S.fora(u, em(1), -0.002)];
  }, RUA.capuz);
  // Cordões, um de cada lado, com ponteira.
  for (const s of [-1, 1]) {
    const fimC = s < 0 ? 1.300 : 1.318, pts = range(0, 1, 26).map((t) => { const h = lerp(1.476, fimC, t), u = S.em(h, s * (0.026 + 0.012 * t + 0.003 * Math.sin(t * 9 + s))); return [S.fora(u, h, 0.004 + 0.011 * (1 - smooth(0, 0.18, t))), S.normal(u, h)]; });
    const pn = (u, x, y, z) => S.pn(S.em(S.yOf(y), z), x, y, z);
    fio(g, pts.slice(0, 24), 7, () => [0.0027, 0.0027], { rect: RUA.cordao, w: S.w, pn }); fio(g, pts.slice(22), 7, (t, i) => [i ? 0.0034 : 0.0005, i ? 0.0034 : 0.0005], { rect: RUA.metal, w: S.w, pn });
  }
}

// Bolso chapado na frente: z de z0 a z1, h de h0 a h1.
const bolso = (g, S, z0, z1, h0, h1, esp, corte) => retalho(g, S, 8, 7, (a, b) => { const h = lerp(h0, h1, b) + (corte ? corte(a, b) : 0); return [S.em(h, lerp(z0, z1, a)), h]; }, (a, b) => esp * (0.75 + 0.45 * Math.sin(Math.PI * a)), RUA.torso);

export function* detalhes(g, C) {
  const S = noTronco(C), tipo = C.L.rua.cima, fila = (hs, z, r, alto, rect) => { for (const h of hs) botao(g, S, S.em(h, z), h, r, alto, rect); };
  if (tipo === 'camiseta') gargalo(g, C, S, 0.020, 0.0020);
  if (tipo === 'polo') { colarinho(g, C, S, { alto: 0.028, bico: [0.058, 1.446], u0: 0.080 }); fila([1.428, 1.398], 0.001, 0.0052, 0.0028); }
  if (tipo === 'xadrez') { colarinho(g, C, S, { alto: 0.030, bico: [0.076, 1.428], u0: 0.090 }); yield; bolso(g, S, -0.142, -0.050, 1.268, 1.390, 0.0022); fila([1.430, 1.345, 1.260, 1.170, 1.080, 0.990, 0.900], 0.001, 0.0052, 0.0030); }
  if (tipo === 'social') { colarinho(g, C, S, { alto: 0.034, bico: [0.042, 1.436], u0: 0.020 }); fila([1.440, 1.355, 1.270, 1.185, 1.100, 1.014, 0.926], 0.001, 0.0050, 0.0028); }
  if (tipo === 'jeans') {
    colarinho(g, C, S, { alto: 0.032, bico: [0.092, 1.416], u0: 0.098, folha: 0.036, solto: 0.006, r: 0.069 }); yield;
    // Tampa dos bolsos do peito, em bico, com botão.
    for (const s of [-1, 1]) { bolso(g, S, s * 0.050, s * 0.142, 1.338, 1.392, 0.0034, (a, b) => -0.014 * (1 - Math.abs(2 * a - 1)) * (1 - b)); botao(g, S, S.em(1.342, s * 0.096), 1.342, 0.0078, 0.0068, RUA.metal); }
    fila([1.425, 1.335, 1.235, 1.135, 1.035, 0.932], 0.001, 0.0082, 0.0042, RUA.metal);
  }
  if (tipo === 'couro') { lapela(g, C, S, 'couro', { ponta: [0.118, 1.442], esp: 0.0085 }); yield; colarinho(g, C, S, { alto: 0.026, bico: [0.112, 1.468], u0: 0.100, folha: 0.036, solto: 0.0085, r: 0.075, deita: 1 }); botao(g, S, S.em(1.436, 0.100), 1.436, 0.0062, 0.0105, RUA.metal); botao(g, S, S.em(1.436, -0.100), 1.436, 0.0062, 0.0105, RUA.metal); }
  if (tipo === 'blazer') {
    colarinho(g, C, S, { alto: 0.032, bico: [0.032, 1.440], u0: 0.020, folha: 0.003, solto: 0.0012, r: 0.064, bojo: 0, rect: RUA.camisa }); yield;
    lapela(g, C, S, 'blazer', { ponta: [0.108, 1.428], esp: 0.0080 }); yield;
    colarinho(g, C, S, { alto: 0.017, bico: [0.102, 1.456], u0: 0.102, folha: 0.030, solto: 0.0085, r: 0.079, deita: 1 });
    for (const s of [-1, 1]) bolso(g, S, s * 0.066, s * 0.166, 0.942, 0.992, 0.0036);
    bolso(g, S, -0.064, -0.146, 1.318, 1.342, 0.0026, (a) => 0.008 * a); fila([1.112], -0.006, 0.0095, 0.0044);
    punhos(g, C);
  }
  if (tipo === 'moletom') {
    capuz(g, C, S); yield;
    // Bolso canguru: as bocas inclinadas dos lados ficam abertas.
    retalho(g, S, 22, 12, (a, b) => { const h = lerp(0.968, 1.150, b), z = lerp(0.150, 0.092, smooth(0.25, 1, b)); return [S.em(h, lerp(-z, z, a)), h]; }, (a, b) => 0.004 + 0.007 * smooth(0.2, 0.7, b) * Math.pow(Math.abs(2 * a - 1), 3), RUA.torso);
  }
  if (tipo === 'college') { gargalo(g, C, S, 0.030, 0.0030); for (const s of [-1, 1]) retalho(g, S, 3, 10, (a, b) => { const h = lerp(0.990, 1.130, b); return [S.em(h, s * (0.150 - 0.034 * b - 0.017 * a)), h]; }, () => 0.0030, RUA.torso); fila([1.462, 1.390, 1.300, 1.200, 1.095, 0.990, 0.922], 0.001, 0.0072, 0.0045); }
  yield;
}

// Punho da camisa saindo da manga do paletó.
function punhos(g, C) {
  for (const s of [-1, 1]) {
    const d = fimManga(C, s), N = 28, rings = [[-0.02, 0.0365], [0.014, 0.0362], [0.0165, 0.0345], [0.010, 0.0325]].map(([e, r], j) => ({ p: C.SH.ring(N, s, d + e, 0), r, j }));
    for (const q of rings) for (let k = 0; k <= N; k++) { const o = [0, 0, 0]; C.SH.eixo([q.p[k * 3], q.p[k * 3 + 1], q.p[k * 3 + 2]], s, o); const f = q.r / 0.046; for (let c = 0; c < 3; c++) q.p[k * 3 + c] = o[c] + (q.p[k * 3 + c] - o[c]) * f; }
    g.tube(rings.map((q) => ({ p: q.p, v: q.j / 3, rect: RUA.camisa, w: lado(C, s).wArm(d) })), N);
  }
}

// Fôrma da chuteira: a superfície do cabedal e as curvas em que as outras peças
// (sola, língua, cadarço) se apoiam. Pé direito, no referencial do tornozelo:
// x para a frente, y para cima, z para fora (o lado de dentro do pé é −z); o pé
// esquerdo é o espelho (malha.js).
//
// O cabedal é um anel esticado entre duas curvas fechadas: o contorno da sola e a
// borda da abertura (cano, ilhoses e fim da língua). a corre em volta do pé (metros
// ao longo da sola, a partir do calcanhar, primeiro pelo lado de fora) e t sobe da
// sola (0) até a borda (1), por uma curva de Bézier em cada a.
import { lerp, prof, smooth } from '../geo.js';

// Altura do tornozelo em que a perna dobra sobre o pé e as faixas de peso: até AN0 tudo
// segue o pé, de AN2 para cima tudo segue a canela. O meião (perna.js), o cano alto e a
// língua usam as mesmas, então nenhum atravessa o outro.
export const DOBRA = { y: 0.070, an0: 0.027, an2: 0.114 };
export const PONTA_X = 0.115, PONTA_L = 0.040, PONTA_Y = -0.034; // junta dos dedos: meio, comprimento do arco, linha que não estica

// Estação: sola (x, y, z), saída da curva na sola (para fora, para cima), borda (x, y, z)
// e chegada da curva na borda (para onde a superfície desce a partir dela).
const FORA = [
  [-0.0580, -0.0285, 0, 0.004, 0.026, -0.0505, 0.0440, 0, 0.0015, -0.030, 0],
  [-0.0500, -0.0285, 0.0220, 0.004, 0.026, -0.0455, 0.0415, 0.0185, 0, -0.028, 0.001],
  [-0.0280, -0.0280, 0.0325, 0.0035, 0.026, -0.0280, 0.0325, 0.0325, 0, -0.024, 0.003],
  [0.0050, -0.0262, 0.0332, 0.003, 0.025, -0.0010, 0.0270, 0.0372, 0.001, -0.020, 0.003],
  [0.0450, -0.0255, 0.0352, 0.003, 0.026, 0.0230, 0.0330, 0.0345, 0.004, -0.025, 0.006],
  [0.0800, -0.0280, 0.0405, 0.002, 0.030, 0.0400, 0.0420, 0.0255, 0.012, -0.020, 0.0145],
  [0.1120, -0.0300, 0.0440, 0.0015, 0.030, 0.0620, 0.0375, 0.0165, 0.018, -0.011, 0.020],
  [0.1450, -0.0290, 0.0410, 0.001, 0.029, 0.0840, 0.0285, 0.0125, 0.026, -0.007, 0.020],
  [0.1750, -0.0255, 0.0270, 0.001, 0.026, 0.1005, 0.0205, 0.0090, 0.036, -0.007, 0.014],
  [0.1920, -0.0230, 0.0090, 0.001, 0.022, 0.1080, 0.0165, 0.0040, 0.042, -0.008, 0.005],
  [0.1965, -0.0225, -0.0080, 0.001, 0.021, 0.1095, 0.0155, -0.0020, 0.045, -0.008, -0.002],
  [0.1900, -0.0230, -0.0250, 0.001, 0.023, 0.1080, 0.0170, -0.0080, 0.042, -0.006, -0.012],
  [0.1680, -0.0255, -0.0400, 0.001, 0.028, 0.1000, 0.0215, -0.0130, 0.036, -0.004, -0.018],
  [0.1350, -0.0295, -0.0470, 0.001, 0.033, 0.0820, 0.0310, -0.0165, 0.024, -0.005, -0.021],
  [0.1000, -0.0290, -0.0435, 0.0015, 0.034, 0.0600, 0.0410, -0.0200, 0.016, -0.011, -0.018],
  [0.0650, -0.0265, -0.0345, 0.003, 0.034, 0.0400, 0.0460, -0.0275, 0.009, -0.022, -0.010],
  [0.0300, -0.0250, -0.0288, 0.0045, 0.028, 0.0220, 0.0370, -0.0345, 0.003, -0.025, -0.003],
  [-0.0050, -0.0265, -0.0303, 0.004, 0.026, -0.0030, 0.0300, -0.0360, 0, -0.022, -0.002],
  [-0.0340, -0.0280, -0.0312, 0.0035, 0.026, -0.0290, 0.0345, -0.0320, 0, -0.025, -0.002],
  [-0.0510, -0.0285, -0.0205, 0.004, 0.026, -0.0455, 0.0420, -0.0180, 0, -0.028, -0.001],
];
// Cano de malha (modelo Meia): a borda é um anel em volta da canela, sem abertura.
const CANO = [
  [-0.0412, 0.0860, 0, 0.0032, -0.036, 0], [-0.0362, 0.0860, 0.0175, 0.002, -0.037, 0], [-0.0210, 0.0850, 0.0312, -0.001, -0.040, 0],
  [0, 0.0850, 0.0355, 0.001, -0.045, 0], [0.0145, 0.0860, 0.0318, 0.004, -0.052, 0.003], [0.0253, 0.0880, 0.0258, 0.006, -0.062, 0.008],
  [0.0312, 0.0900, 0.0178, 0.011, -0.075, 0.006], [0.0345, 0.0915, 0.0112, 0.012, -0.087, 0.006], [0.0370, 0.0920, 0.0055, 0.013, -0.092, 0.004],
  [0.0376, 0.0920, 0.0020, 0.014, -0.095, 0.001], [0.0377, 0.0920, -0.0010, 0.015, -0.095, 0], [0.0375, 0.0920, -0.0040, 0.014, -0.094, -0.002],
  [0.0362, 0.0918, -0.0085, 0.013, -0.090, -0.005], [0.0332, 0.0910, -0.0142, 0.011, -0.085, -0.008], [0.0286, 0.0895, -0.0216, 0.010, -0.074, -0.008],
  [0.0192, 0.0875, -0.0285, 0.006, -0.058, -0.007], [0.0078, 0.0860, -0.0342, 0.002, -0.045, -0.002], [-0.0076, 0.0850, -0.0348, -0.001, -0.042, 0],
  [-0.0248, 0.0850, -0.0290, -0.002, -0.040, 0], [-0.0367, 0.0860, -0.0160, 0.002, -0.037, 0],
];
const NE = FORA.length, PONTA = 10; // estação do bico: divide lado de fora e de dentro

// O que muda na fôrma de cada modelo (índices de data/looks.js: BOOT_MODELS).
//   bico: quanto o bico afina; baixo: peito do pé mais baixo; lado: abertura deslocada
//   para fora; copo: contraforte rígido que sobe da sola no calcanhar; meia: cano de malha.
export const MODELOS = [
  { bico: 0, baixo: 0, lado: 0, copo: 0, cadarco: 5, aba: true, travas: 'cone' },
  { bico: 0.10, baixo: 0.0025, lado: 0.002, copo: 0.30, cadarco: 6, puxa: true, travas: 'gota' },
  { bico: 0.05, baixo: 0.001, lado: 0.005, copo: 0.42, cadarco: 6, puxa: true, travas: 'lamina' },
  { bico: 0.03, baixo: 0, lado: 0, copo: 0, cadarco: 0, meia: true, travas: 'misto' },
  { bico: -0.04, baixo: 0, lado: 0.003, copo: 0.22, cadarco: 6, travas: 'lua' },
  { bico: 0.02, baixo: 0.0015, lado: 0, copo: 0, cadarco: 6, puxa: true, travas: 'cravo' },
  // Calçado de rua (roupa/moldes.js: CALCADO), sem travas: tênis, corrida, cano alto, sapato.
  //   rua: feitio do solado (malha.js); alto: a borda sobe acima do tornozelo; fino: a frente
  //   desce até a sola fina do sapato, que tem salto.
  { bico: -0.10, baixo: 0, lado: 0, copo: 0.17, cadarco: 5, rua: 'liso' },
  { bico: 0.02, baixo: 0.001, lado: 0, copo: 0.17, cadarco: 6, puxa: true, rua: 'corrida' },
  { bico: -0.08, baixo: 0, lado: 0, copo: 0.17, cadarco: 6, alto: true, rua: 'liso' },
  { bico: 0.20, baixo: 0.002, lado: 0, copo: 0.03, cadarco: 4, fino: true, rua: 'sapato' },
];
// Borda do cano alto, da estação 0 à 5 e da 15 à 19: x, y, z e chegada da curva.
const ALTO = { 0: [-0.0440, 0.0930, 0, 0.002, -0.040, 0], 1: [-0.0385, 0.0925, 0.0190, 0.001, -0.040, 0], 2: [-0.0220, 0.0900, 0.0325, 0, -0.042, 0.002], 3: [0.0010, 0.0890, 0.0362, 0, -0.048, 0.003], 4: [0.0205, 0.0900, 0.0310, 0.002, -0.054, 0.008], 5: [0.0385, 0.0800, 0.0215, 0.007, -0.048, 0.013],
  15: [0.0385, 0.0815, -0.0235, 0.006, -0.050, -0.010], 16: [0.0200, 0.0900, -0.0312, 0.002, -0.054, -0.006], 17: [-0.0020, 0.0890, -0.0352, 0, -0.046, -0.002], 18: [-0.0245, 0.0900, -0.0310, 0, -0.042, -0.001], 19: [-0.0385, 0.0925, -0.0185, 0.001, -0.040, 0] };

// Altura do fundo da placa ao longo do pé: arco no meio e ponta erguida.
const FUNDO = [[-0.062, -0.0333], [-0.03, -0.0337], [0, -0.0318], [0.04, -0.0298], [0.075, -0.0318], [0.115, -0.0345], [0.15, -0.0335], [0.175, -0.0303], [0.2, -0.0268]];
const _f = [0];
export const fundo = (x) => prof(FUNDO, x, _f)[0];

const cruz = (a, b, o) => { const x = a[1] * b[2] - a[2] * b[1], y = a[2] * b[0] - a[0] * b[2], z = a[0] * b[1] - a[1] * b[0], m = Math.hypot(x, y, z) || 1; o[0] = x / m; o[1] = y / m; o[2] = z / m; return o; };
export const soma = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

const cache = [];
// { V: volta inteira (m), B: a do bico, est: a de cada estação, S(a, t) → { p, n, m, c }, sola(a) → { x, z, nx, nz } }
export function forma(m) {
  if (cache[m]) return cache[m];
  const M = MODELOS[m], E = FORA.map((r, i) => {
    const e = r.slice(), fr = smooth(0.13, 0.19, e[0]);
    // Bico mais fino ou mais redondo: as estações da frente se aproximam do eixo do pé.
    e[2] = lerp(e[2], -0.008, M.bico * fr * 1.6); e[0] += (M.bico > 0 ? 0.0010 : -0.0015) * fr;
    if (M.meia) { for (let k = 0; k < 6; k++) e[5 + k] = CANO[i][k]; e[4] += 0.007 * fr; }
    else {
      const ab = smooth(0.030, 0.045, e[5]);
      e[7] += M.lado * ab; e[6] -= M.baixo * ab;
    }
    if (M.alto && ALTO[i]) for (let k = 0; k < 6; k++) e[5 + k] = ALTO[i][k];
    if (M.fino) { const f = smooth(0.02, 0.07, e[0]); e[1] -= 0.0105 * f; e[4] += 0.004 * f; e[0] += 0.006 * fr; }
    return e;
  });
  // Saída para fora: normal do contorno no chão.
  const est = [0];
  for (let i = 1; i <= NE; i++) { const p = E[i - 1], q = E[i % NE]; est.push(est[i - 1] + Math.hypot(q[0] - p[0], q[2] - p[2])); }
  const V = est[NE], keys = [];
  for (let i = -3; i < NE + 3; i++) {
    const e = E[(i + NE) % NE], p = E[(i + NE - 1) % NE], q = E[(i + NE + 1) % NE], tx = q[0] - p[0], tz = q[2] - p[2], l = Math.hypot(tx, tz) || 1;
    keys.push([est[(i + NE) % NE] + (i < 0 ? -V : i >= NE ? V : 0), e[0], e[1], e[2], -tz / l * e[3], e[4], tx / l * e[3], ...e.slice(5)]);
  }
  const v = new Array(12), ponto = (a, t, o) => {
    a = ((a % V) + V) % V; prof(keys, a, v);
    const s = 1 - t, b1 = 3 * s * s * t, b2 = 3 * s * t * t, b3 = t * t * t, b0 = s * s * s;
    for (let k = 0; k < 3; k++) o[k] = b0 * v[k] + b1 * (v[k] + v[3 + k]) + b2 * (v[6 + k] + v[9 + k]) + b3 * v[6 + k];
    return o;
  };
  // Quanto a borda é cano acolchoado (1) ou beira de ilhós, fina (0).
  const cano = (a) => { a = ((a % V) + V) % V; return M.meia ? 1 : 1 - smooth(est[4], est[5] - 0.006, a) * (1 - smooth(est[15] + 0.006, est[16], a)); };
  const pa = [0, 0, 0], pb = [0, 0, 0], H = 0.0008;
  const S = (a, t) => {
    const p = ponto(a, t, [0, 0, 0]), t0 = Math.max(0, t - 0.01), t1 = Math.min(1, t + 0.01);
    ponto(a - H, t, pa); ponto(a + H, t, pb); const da = [pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]];
    ponto(a, t0, pa); ponto(a, t1, pb); const dt = [pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]], l = Math.hypot(...dt) || 1;
    const n = cruz(da, dt, [0, 0, 0]), c = cano(a);
    // Acolchoado perto da borda do cano.
    if (!M.meia && c > 0 && t > 0.6) { const e = 0.0014 * c * smooth(0.72, 0.9, t); for (let k = 0; k < 3; k++) p[k] += n[k] * e; }
    return { p, n, m: [dt[0] / l, dt[1] / l, dt[2] / l], c };
  };
  const sola = (a) => {
    ponto(a - H, 0, pa); ponto(a + H, 0, pb); const tx = pb[0] - pa[0], tz = pb[2] - pa[2], l = Math.hypot(tx, tz) || 1, p = ponto(a, 0, [0, 0, 0]);
    return { x: p[0], z: p[2], nx: -tz / l, nz: tx / l };
  };
  // a (entre a0 e a1) em que a borda passa por x: onde ficam os ilhoses.
  const aBorda = (x, a0, a1) => { let lo = a0, hi = a1; const cresce = ponto(a1, 1, pa)[0] > ponto(a0, 1, pb)[0]; for (let i = 0; i < 26; i++) { const c = (lo + hi) / 2; if ((ponto(c, 1, pa)[0] < x) === cresce) lo = c; else hi = c; } return (lo + hi) / 2; };
  // t a uma distância d (m) abaixo da borda.
  const tBorda = (a, d) => { const e = ponto(a, 1, [0, 0, 0]); let t = 1; while (t > 0.5) { t -= 0.01; ponto(a, t, pa); if (Math.hypot(pa[0] - e[0], pa[1] - e[1], pa[2] - e[2]) >= d) break; } return t; };
  return (cache[m] = { m, M, V, B: est[PONTA], est, S, sola, cano, aBorda, tBorda });
}

// Colunas em volta do pé: o bico e o calcanhar, mais curvos, levam mais. n par.
export function colunas(F, n) {
  const o = [], h = n / 2, f = (u) => u - 0.42 * Math.sin(2 * Math.PI * u) / (2 * Math.PI);
  for (let k = 0; k <= h; k++) o.push(F.B * f(k / h));
  for (let k = 1; k <= h; k++) o.push(F.B + (F.V - F.B) * f(k / h));
  return o;
}

// Língua: do lado de dentro do bico até a frente da canela. q: x, y, meia largura.
const LINGUA = [[0, 0.118, 0.0100, 0.012], [0.12, 0.106, 0.0150, 0.015], [0.32, 0.084, 0.0270, 0.0195], [0.52, 0.0635, 0.0378, 0.0235], [0.70, 0.0500, 0.0475, 0.0262], [0.84, 0.0436, 0.0575, 0.0268], [0.94, 0.0396, 0.0655, 0.0258], [1, 0.0378, 0.0700, 0.0240]];
const LINGUA_ALTA = [...LINGUA.slice(0, 4), [0.66, 0.0535, 0.0500, 0.0262], [0.80, 0.0470, 0.0680, 0.0272], [0.92, 0.0435, 0.0880, 0.0270], [1, 0.0425, 0.1010, 0.0235]];
const _l = [0, 0, 0], _m = [0, 0, 0];
export function lingua(F, q, k, sobe = 0) {
  const T = F.M.alto ? LINGUA_ALTA : LINGUA, c = prof(T, q, _l), x = c[0], y = c[1], w = c[2], a = prof(T, Math.max(0, q - 0.01), _m), ax = a[0], ay = a[1], b = prof(T, Math.min(1, q + 0.01), _m);
  const tx = b[0] - ax, ty = b[1] - ay, l = Math.hypot(tx, ty) || 1, n = [ty / l, -tx / l, 0], z = k * w, baixo = F.M.baixo * (1 - smooth(0.6, 0.85, q));
  const raio = lerp(0.028, 0.036, q) - 0.011 * smooth(0.72, 1, q), cai = z * z / (2 * raio) + (F.M.alto ? 0 : 0.0065 * smooth(0.80, 1, q) * k * k * k * k), // em cima abraça a canela e tem os cantos redondos
     z0 = -0.002 + F.M.lado * smooth(0.05, 0.3, q) * (1 - 0.6 * smooth(0.7, 1, q));
  // A normal acompanha a curva de lado a lado.
  const g = z / raio, m = Math.hypot(1, g);
  const nn = [n[0] / m, n[1] / m, g / m];
  return { p: [x - n[0] * cai + nn[0] * sobe, y - baixo - n[1] * cai + nn[1] * sobe, z0 + z + nn[2] * sobe], n: nn };
}

// Ilhoses dos dois lados: { lado, a, u (0 a 1 no lado), t, p, n, estica (quanto a pintura encolhe ali) }.
export function furos(F) {
  if (F.furos) return F.furos;
  const n = F.M.cadarco, o = [];
  for (let i = 0; i < n; i++) for (let lado = 0; lado < 2; lado++) {
    const x = lerp(0.0455, 0.0955, i / (n - 1)), a = lado ? F.aBorda(x + 0.001, F.est[11], F.est[15]) : F.aBorda(x, F.est[5], F.est[9]), t = F.tBorda(a, x > 0.088 ? 0.0050 : 0.0066);
    const e = F.S(a, t), p = F.S(a - 0.002, t).p, q = F.S(a + 0.002, t).p, L = lado ? F.V - F.B : F.B;
    o.push({ i, lado, a, t, u: lado ? (F.V - a) / L : a / L, p: e.p, n: e.n, estica: Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) / 0.004 });
  }
  return (F.furos = o);
}

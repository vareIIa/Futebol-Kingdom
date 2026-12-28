// Braço de pele, mão com dedos, luva, munhequeira e esparadrapo.
import { R } from './atlas.js';
import { MANGA } from './camisa.js';
import { ARM_Z, AX, AZ, chain, clamp, g1, lerp, prof, range, ring, sb, smooth } from './geo.js';
import { CORTE, MITENE, eixoBraco, poeMao, raioBraco, volta } from './anatomia/index.js';
import { fimManga } from './roupa/moldes.js';

// Braço (pele): a forma é a medida (anatomia/), por porte; GROSSO acerta o tamanho e SUAVE
// segura os últimos centímetros debaixo da manga, onde a medida acaba (axila).
const GROSSO = [1.00, 1.01];
// Mão (luva fechada do nível simples): d, frente, trás, dorso (fora), palma (dentro), x do centro, z do centro (para a palma).
const HAND = [
  [0.545, 0.0285, 0.0265, 0.0225, 0.0215, 0.000, 0.000],
  [0.565, 0.031, 0.028, 0.018, 0.0195, 0.002, 0.000],
  [0.60, 0.042, 0.037, 0.014, 0.017, 0.005, 0.001],
  [0.64, 0.044, 0.040, 0.012, 0.014, 0.006, 0.002],
  [0.68, 0.040, 0.036, 0.011, 0.012, 0.010, 0.004],
  [0.712, 0.033, 0.030, 0.010, 0.010, 0.013, 0.006],
  [0.728, 0.022, 0.020, 0.008, 0.008, 0.015, 0.007],
  [0.736, 0.0003, 0.0003, 0.0003, 0.0003, 0.016, 0.007],
];
// Palma do nível cheio (os dedos saem dela): termina arredondada nos nós dos dedos.
const PALM = [
  [0.545, 0.0285, 0.0265, 0.0225, 0.0215, 0.000, 0.000],
  [0.565, 0.031, 0.028, 0.018, 0.0195, 0.002, 0.000],
  [0.60, 0.042, 0.037, 0.015, 0.0175, 0.005, 0.001],
  [0.64, 0.044, 0.040, 0.013, 0.015, 0.006, 0.002],
  [0.66, 0.043, 0.039, 0.012, 0.014, 0.008, 0.003],
  [0.672, 0.036, 0.032, 0.010, 0.011, 0.009, 0.0035],
  [0.680, 0.020, 0.018, 0.006, 0.007, 0.009, 0.0035],
  [0.683, 0.0003, 0.0003, 0.0003, 0.0003, 0.009, 0.0035],
];
// Dedos: x da base (frente → trás), raio, comprimento.
const FINGERS = [[0.034, 0.0088, 0.071], [0.015, 0.0093, 0.079], [-0.004, 0.0088, 0.074], [-0.021, 0.0077, 0.06]];

// Medidas e pesos do braço do lado s, usados pela pele e pela manga (camisa.js).
export function lado(C, s) {
  const { L, lod, K, wA, longS, SH } = C;
  const N = K(10, 28), sh = SH.sy, az = ARM_Z * s, open = SH.open(s), P0 = [0, 0, 0];
  const shB = sb('sh', s), elh = sb('elh', s), el = sb('el', s), slv = sb('slv', s);
  const ha = sb('ha', s), fg = sb('fg', s), ft = sb('ft', s);
  // Do ombro até a barra da manga valem os pesos do lugar (os mesmos da camisa): o
  // que está dentro da manga anda junto com ela.
  const wArm = (d) => d < 0.1 ? (k, u, x, y, z) => { open(x, y, z, P0); return SH.weights(P0[0], P0[1], P0[2]); } : chain([[0.235, [shB, 1]], [0.28, [elh, 1]], [0.325, [el, 1]], [0.53, [el, 1]], [0.572, [ha, 1]],
    ...(lod ? [[0.645, [ha, 1]], [0.675, [fg, 1]]] : [])], d);
  const armRing = (d, rxF, rxB, rzO, rzI, cx = 0, cz = 0, n = 2) => ring(N, [cx, sh - d, az + s * cz], AX, AZ, rxF * wA, rxB * wA, (s > 0 ? rzO : rzI) * wA, (s > 0 ? rzI : rzO) * wA, n);
  const inner = (z) => clamp(-(z - az) * s / 0.05, 0, 1);
  const len = C.cima ? fimManga(C, s) : longS ? MANGA.longa : MANGA.curta, bend = (a, b) => [...range(a, 0.35, K(0, 6)), ...range(0.35, 0.21, K(0, 10)).slice(1), ...range(0.21, b, K(0, 5)).slice(1)]; // anéis juntos no cotovelo
  return { N, sh, az, open, shB, slv, el, ha, fg, ft, len, bend, wArm, armRing, inner };
}

export function braco(g, C, s, A) {
  const { L, lod, K, wA, longS, SH } = C, { N, sh, az, open, el, ha, fg, ft, wArm, armRing, inner } = A, tmp = [];
  g.xf = open; // daqui em diante as peças são descritas com o braço caído
  const aoA = (d) => (x, y, z) => 1 - 0.22 * inner(z) * smooth(0.3, 0.12, d) - 0.14 * smooth(0.012, 0.034, x) * g1(d - 0.277, 0.018); // (dobra da frente do cotovelo)
  // Pele do braço em d, e a mais para fora. Do alto do bíceps para cima (dentro da manga) ela fecha para o ombro.
  const b = L.b || 0, pele = (d, e = 0) => {
    const alto = lerp(0.84, 1, smooth(0.04, 0.10, d)), k = lerp(GROSSO[0], GROSSO[1], smooth(0.2, 0.4, d)) * (1 + 0.035 * b * smooth(0.5, 0.35, d)), kk = lerp(k, 1, smooth(0.42, 0.52, d)) * alto;
    return volta(N, s, eixoBraco(d, 1), sh - d, az + s * (eixoBraco(d, 2) - SH.drop(d)), (w) => raioBraco(b, d, w) * kk + e);
  };
  // Braço de pele (o goleiro só mostra as luvas: o braço fica dentro da manga).
  if (!L.gk) {
    const rings = [], hr = L.gloves ? R.band : R.skin, gordo = L.gloves ? 0.0016 : 0;
    // (dentro da manga não há pele a mostrar; anéis juntos no cotovelo e no pulso)
    const dsA = longS ? [CORTE, 0.535, 0.51, 0.48, 0.46] : lod ? [CORTE, 0.50, 0.44, 0.37, 0.32, 0.292, 0.268, 0.225, 0.16, 0.09] : [...range(CORTE, 0.50, K(0, 5)), ...range(0.486, 0.36, K(0, 10)), ...range(0.348, 0.226, K(0, 16)), ...range(0.212, 0.09, K(0, 9))];
    if (lod) { // de longe: palma e dedos numa peça
      const [u, ...m] = [...MITENE].reverse(); rings.push({ p: ring(N, [u[3], sh - 0.733, az + s * u[4]], AX, AZ, 3e-4, 3e-4, 3e-4, 3e-4), v: 0.5, rect: hr, w: wArm(0.7) });
      for (const [d, rx, rz, cx, cz] of [[u[0], u[1] * 0.8, u[2], u[3], u[4]], ...m.slice(0, -1)]) rings.push({ p: ring(N, [cx, sh - d, az + s * cz], AX, AZ, rx, rx, rz, rz, 2.4), v: 0.5, rect: hr, w: wArm(d) });
    } else for (const [d, k] of [[CORTE + 0.009, 0.86], [CORTE + 0.004, 0.95]]) { const p = pele(d); for (let i = 0; i <= N; i++) { p[i * 3] *= k; p[i * 3 + 2] = az + (p[i * 3 + 2] - az) * k; } rings.push({ p, v: 0.5, rect: R.skin, w: wArm(d) }); } // (entra na mão)
    // Junto da mão a normal é a da medida, sem o degrau da emenda.
    const nP = (d) => (x, y, z, o) => { const t = Math.atan2((z - az) * s, x), e = 0.02, r = raioBraco(b, d, t), dr = (raioBraco(b, d, t + e) - raioBraco(b, d, t - e)) / (2 * e), dd = (raioBraco(b, d + 0.004, t) - raioBraco(b, d - 0.004, t)) / 0.008; const c = Math.cos(t), q = Math.sin(t), X = c * r + q * dr, Z = q * r - c * dr, l = Math.hypot(X, Z) || 1, n = [X / l, dd, s * Z / l], m = Math.hypot(...n); const a = [0, 0, 0], f = [0, 0, 0]; open(0, 0, 0, a); open(n[0] / m, n[1] / m, n[2] / m, f); for (let i = 0; i < 3; i++) o[i] = f[i] - a[i]; return smooth(0.515, 0.54, d); };
    for (const d of dsA) rings.push({ p: pele(d), v: 0.5, rect: R.skin, w: wArm(d), ao: aoA(d), nrm: lod || d < 0.51 ? undefined : nP(d) });
    g.tube(rings, N);
    if (!lod) {
      const pesoMao = (f1, f2, d) => { const h = Math.max(0, 1 - f1 - f2), p = smooth(0.53, 0.572, d); return [el, h * (1 - p), ha, h * p, fg, f1, ft, f2]; };
      // Esparadrapo: duas falanges do indicador e do médio da esquerda.
      const fita = L.tape === 'dedos' && s < 0 ? (x, d, z, f1, f2) => (d > 0.672 && d < 0.706 && x > -0.008 && f1 + f2 > 0.6 ? R.tape : hr) : null;
      poeMao(g, s, sh, az, 1 + 0.04 * b, pesoMao, hr, { gordo, fita });
    }
    // Munhequeira (direita), esparadrapo no pulso (esquerdo) e punho da luva de frio.
    const cuffs = [];
    if (L.wrist && s > 0) cuffs.push([0.475, 0.535, 0.0042, R.wrist]);
    if (L.tape === 'pulso' && s < 0) cuffs.push([0.505, 0.540, 0.0016, R.tape]);
    if (L.gloves) cuffs.push([0.505, 0.562, 0.0046, R.band]);
    for (const [d0, d1, h, rect] of cuffs) {
      const r = [];
      for (const [d, k] of [[d1, 0], [d1 - 0.002, 0.8], [(d0 + d1) / 2, 1], [d0 + 0.002, 0.8], [d0, 0]]) r.push({ p: pele(d, h * k - 0.0006), v: (d1 - d) / (d1 - d0), rect, w: wArm(d) });
      g.tube(r, N);
    }
  } else if (!L.semMao) {
    // Luva: punho largo por cima da manga e mão bem maior, acolchoada.
    const rings = [], k = 1.24;
    const gl = (d, rxF, rxB, rzO, rzI, cx, cz) => armRing(0.5 + (d - 0.5) * 1.08, rxF * k, rxB * k, rzO * k * 1.55, rzI * k * 1.55, cx * k, cz * k);
    const hand = lod ? HAND : PALM, tip = hand[hand.length - 1][0];
    for (const d of range(tip, 0.56, K(3, 8))) { const v = prof(hand, d, tmp); rings.push({ p: gl(d, v[0], v[1], v[2], v[3], v[4], -v[5]), v: (0.738 - d) / 0.24, rect: R.glove, w: wArm(0.5 + (d - 0.5) * 1.08) }); }
    for (const [d, r] of [[0.56, 0.042], [0.545, 0.053], [0.49, 0.054], [0.475, 0.05], [0.46, 0.036]]) rings.push({ p: armRing(d, r, r, r, r), v: 1 - (d - 0.46) / 0.4, rect: R.glove, w: wArm(d) });
    g.tube(rings, N);
    if (!lod) fingers(g, s, sh, az, wA, 1.24, R.glove, [ha, fg, ft]);
  }
  // Polegar. Também na malha simples (4 lados, 3 anéis): a luva
  // sem polegar lia como pá; com ele a mão vira mão, de longe.
  if (!L.semMao && (lod || L.gk)) {
    const NT = K(4, 7), tr = [], k = L.gk ? 1.26 : 1;
    const TH = [[0.667, 0.0003, 0.046, 0.021], [0.662, 0.0075, 0.045, 0.02], [0.645, 0.0095, 0.041, 0.019], [0.62, 0.0108, 0.035, 0.016], [0.595, 0.0122, 0.029, 0.012], [0.572, 0.0125, 0.022, 0.008]];
    for (const [d, r, cx, cz] of lod ? [TH[0], TH[2], TH[5]] : TH) {
      const dd = L.gk ? 0.5 + (d - 0.5) * 1.08 : d;
      tr.push({ p: ring(NT, [cx * k, sh - dd, az - s * cz * k], AX, AZ, r * k * wA, r * k * wA, r * k * 0.85 * wA, r * k * 0.85 * wA), v: 0.3, rect: L.gk ? R.glove : L.gloves ? R.band : R.skin, w: wArm(Math.min(dd, 0.64)) });
    }
    g.tube(tr, NT);
  }
  g.xf = null;
}

// Dedos (nível cheio): quatro tubos saindo da palma, curvados para ela em três
// falanges. k: escala (luva do goleiro); rect: pele ou luva. w: ossos [mão, base
// dos dedos, ponta] (a primeira falange dobra na base, as outras duas na ponta).
function fingers(g, s, sh, az, wA, k, rect, w, tape) {
  const NF = 7, gk = k > 1.1;
  const curl = gk ? [0.12, 0.22, 0.14] : [0.22, 0.5, 0.34];
  for (let i = 0; i < 4; i++) {
    const [x0, r0, len0] = FINGERS[i];
    const r = r0 * k * wA * (gk ? 1.12 : 1), len = len0 * (gk ? 1.12 : 1);
    const x = gk ? x0 * 1.28 + 0.011 : x0 + 0.007;
    // Base dentro da palma; ponto caminha pela falange, virando para a palma (-s em z).
    let px = x, py = sh - (gk ? 0.5 + (0.652 - 0.5) * 1.08 : 0.652), pz = az - s * 0.003 * k, th = 0;
    const seg = [0.46, 0.3, 0.24], rings = [];
    const push = (t, rr, wt = [w[2], 1]) => {
      const p = [0, s * Math.sin(th), -Math.cos(th)];       // perpendicular ao dedo, no plano y-z
      rings.push({ p: ring(NF, [px, py, pz], AX, p, rr, rr, rr * 0.86, rr * 0.86), v: t, rect: tape && (i === 1 || i === 2) && t > 0.1 && t < 0.62 ? R.tape : rect, w: wt });
    };
    push(0, r, [w[0], 1]);
    for (let j = 0; j < 3; j++) {
      th += curl[j];
      const L = len * seg[j], n = j === 2 ? 3 : 2;
      for (let q = 1; q <= n; q++) {
        px += 0; py -= Math.cos(th) * L / n; pz -= s * Math.sin(th) * L / n;
        const t = (j + q / n) / 3;
        push(t, r * (1 - 0.18 * t) * (j === 2 && q === n ? 0.72 : 1), j ? undefined : q === n ? [w[1], 0.5, w[2], 0.5] : [w[1], 1]);
      }
    }
    // Ponta arredondada.
    const tipR = r * 0.55;
    py -= Math.cos(th) * tipR * 0.6; pz -= s * Math.sin(th) * tipR * 0.6;
    push(1, tipR * 0.75);
    py -= Math.cos(th) * tipR * 0.4; pz -= s * Math.sin(th) * tipR * 0.4;
    push(1, 0.0003);
    g.tube(rings, NF);
  }
}

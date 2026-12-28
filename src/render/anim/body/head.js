// Cabeça e pescoço: uma superfície só, da moleira à gola.
//
// A forma-base é esculpida com volumes que se fundem (campo de distância: crânio,
// arcada, maçã do rosto, mandíbula, nariz, lábios, pescoço). Uma grade alinhada às
// feições (fileiras que passam pela sobrancelha, pela boca, pelo queixo) é
// encostada nesse campo e relaxada. Só se calcula uma vez por densidade; cada
// rosto é a base mais uma soma de deslocamentos prontos (FIELDS), então arrastar
// um controle custa quase nada e a malha nunca se rompe.
//
// Coordenadas "canônicas": o ponto da forma-base, em metros, relativo ao centro da
// cabeça (x frente, y cima, z direita). Olho, boca, sobrancelha, barba e linha do
// cabelo são definidos nelas e acompanham a deformação sozinhos.
import { MOLDS, FACE_SLIDERS } from '../../../data/looks.js';

export const HEAD_Y = 1.69, HEAD_X = 0.012;               // centro da cabeça na pose de repouso
export const EYE = { x: 0.0672, y: 0.002, z: 0.0325, r: 0.0166 };
export const MOUTH = { y: -0.0645, w: 0.0262 };

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const g1 = (v, s) => Math.exp(-(v / s) * (v / s));

// ---------- escultura ----------
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);
function ell(x, y, z, a, b, c) {
  const X = x / a, Y = y / b, Z = z / c, k0 = Math.sqrt(X * X + Y * Y + Z * Z), k1 = Math.sqrt((X / a) ** 2 + (Y / b) ** 2 + (Z / c) ** 2);
  return k1 < 1e-9 ? -Math.min(a, b, c) : (k0 * (k0 - 1)) / k1;
}
// Bastão de A a B com raio que muda de ra para rb.
function rod(x, y, z, ax, ay, az, bx, by, bz, ra, rb) {
  const px = x - ax, py = y - ay, pz = z - az, dx = bx - ax, dy = by - ay, dz = bz - az;
  const t = clamp((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz), 0, 1), u = px - dx * t, v = py - dy * t, w = pz - dz * t;
  return Math.sqrt(u * u + v * v + w * w) - (ra + (rb - ra) * t);
}
// Pescoço: coluna, músculos da frente, trapézio, pomo. EIXO: o x em volta do qual ele é um anel.
const EIXO = -0.022;
function pescoco(x, y, z) {
  let n = rod(x, y, z * 0.95, -0.016, -0.050, 0, -0.026, -0.230, 0, 0.0470, 0.0530);
  n = smin(n, rod(x, y, z, -0.032, -0.040, 0.050, 0.012, -0.215, 0.018, 0.0085, 0.0095), 0.022);
  n = smin(n, rod(x, y, z, -0.050, -0.060, 0.016, -0.050, -0.230, 0.060, 0.022, 0.030), 0.034);
  return smin(n, ell(x - 0.0215, y + 0.1430, z, 0.0095, 0.0135, 0.0090), 0.016);
}
function sculpt(x, y, z) {
  z = Math.abs(z);
  let d = ell(x + 0.014, y - 0.036, z, 0.095, 0.0805, 0.0765);                               // crânio
  d = smin(d, ell(x - 0.030, y - 0.022, z, 0.0605, 0.072, 0.0640), 0.022);                   // testa e face
  d = smin(d, ell(x - 0.032, y + 0.038, z, 0.0575, 0.054, 0.0530), 0.024);                   // maxilar
  d = smin(d, ell(x - 0.034, y + 0.044, z - 0.028, 0.040, 0.040, 0.0300), 0.022);            // bochecha
  d = smin(d, rod(x, y, z, 0.000, -0.063, 0.0480, 0.066, -0.092, 0.015, 0.0150, 0.0165), 0.024); // mandíbula
  d = smin(d, rod(x, y, z, -0.006, -0.010, 0.0600, 0.000, -0.060, 0.0490, 0.012, 0.0145), 0.024); // ramo, até a orelha
  d = smin(d, ell(x - 0.076, y + 0.0940, z, 0.0175, 0.0150, 0.0215), 0.018);                 // queixo
  d = smin(d, ell(x - 0.050, y + 0.0170, z - 0.0430, 0.027, 0.0165, 0.0190), 0.026);         // maçã do rosto
  d = smin(d, rod(x, y, z, 0.0835, 0.0255, 0.010, 0.0660, 0.0300, 0.047, 0.0076, 0.0066), 0.020); // arcada
  d = smax(d, -ell(x - 0.1010, y - 0.0025, z - 0.0345, 0.0225, 0.0135, 0.0200), 0.013);      // órbita
  d = smin(d, Math.hypot(x - EYE.x, y - EYE.y, z - EYE.z) - EYE.r, 0.0050);                  // globo com a pálpebra
  // Nariz: ponte, ponta, asas, base.
  d = smin(d, rod(x, y, z, 0.0835, 0.0150, 0, 0.1010, -0.0310, 0, 0.0066, 0.0086), 0.014);
  d = smin(d, ell(x - 0.1040, y + 0.0350, z, 0.0112, 0.0092, 0.0106), 0.008);
  d = smin(d, ell(x - 0.0935, y + 0.0395, z - 0.0120, 0.0115, 0.0072, 0.0064), 0.0070);
  d = smin(d, rod(x, y, z, 0.0920, -0.0470, 0, 0.1050, -0.0415, 0, 0.0036, 0.0042), 0.006);
  d = smax(d, -ell(x - 0.0985, y + 0.0466, z - 0.0068, 0.0058, 0.0030, 0.0032), 0.0035);     // narina
  // Boca: o monte, os lábios e o filtro.
  d = smin(d, ell(x - 0.0680, y + 0.0625, z, 0.0245, 0.0225, 0.0320), 0.016);
  d = smin(d, rod(x, y, z, 0.0920, -0.0600, 0.0045, 0.0780, -0.0640, 0.0255, 0.0052, 0.0014), 0.0060);
  d = smin(d, rod(x, y, z, 0.0900, -0.0710, 0, 0.0790, -0.0658, 0.0230, 0.0072, 0.0016), 0.0065);
  d = smax(d, -rod(x, y, z, 0.1010, -0.0485, 0, 0.1000, -0.0555, 0, 0.0028, 0.0030), 0.0045);
  d = smax(d, -ell(x - 0.0985, y + 0.0820, z, 0.0085, 0.0040, 0.0190), 0.010);               // vinco sob o lábio
  return smin(d, pescoco(x, y, z), 0.018);
}

// ---------- grade ----------
// Fileiras: [t, frente x, y | lado x, y, z | trás x, y]. t vira a coordenada v da textura.
const ROWS = [
  [0.00, -0.012, 0.1165, -0.012, 0.1165, 0.0000, -0.012, 0.1165],
  [0.08, 0.030, 0.1090, -0.013, 0.1060, 0.0380, -0.055, 0.1060],
  [0.16, 0.062, 0.0880, -0.014, 0.0800, 0.0660, -0.090, 0.0800],
  [0.24, 0.084, 0.0580, -0.012, 0.0500, 0.0770, -0.107, 0.0450],
  [0.31, 0.093, 0.0290, -0.008, 0.0240, 0.0775, -0.108, 0.0180],
  [0.39, 0.0885, 0.0100, -0.002, 0.0040, 0.0750, -0.100, -0.0080],
  [0.47, 0.101, -0.0140, 0.002, -0.0140, 0.0720, -0.092, -0.0280],
  [0.55, 0.1175, -0.0360, 0.002, -0.0290, 0.0680, -0.083, -0.0440],
  [0.60, 0.099, -0.0480, 0.001, -0.0380, 0.0660, -0.078, -0.0530],
  [0.68, 0.0945, -0.0645, 0.000, -0.0500, 0.0630, -0.072, -0.0660],
  [0.74, 0.0895, -0.0790, 0.000, -0.0600, 0.0600, -0.068, -0.0800],
  [0.80, 0.0935, -0.0950, 0.000, -0.0700, 0.0570, -0.066, -0.0950],
  [0.84, 0.080, -0.1100, -0.002, -0.0790, 0.0530, -0.066, -0.1080],
  [0.88, 0.048, -0.1130, -0.008, -0.0930, 0.0500, -0.068, -0.1230],
  [0.92, 0.030, -0.1310, -0.014, -0.1250, 0.0520, -0.070, -0.1430],
  [1.00, 0.030, -0.2150, -0.022, -0.2150, 0.0620, -0.078, -0.2150],
];
const T_MOUTH = 0.68;
function row(t, o) {
  let i = 0; while (i < ROWS.length - 2 && ROWS[i + 1][0] < t) i++;
  const a = ROWS[Math.max(0, i - 1)], b = ROWS[i], c = ROWS[i + 1], d = ROWS[Math.min(ROWS.length - 1, i + 2)];
  const h = c[0] - b[0], s = clamp((t - b[0]) / h, 0, 1), s2 = s * s, s3 = s2 * s;
  for (let j = 1; j < 8; j++) {
    const m1 = ((c[j] - a[j]) / (c[0] - a[0] || 1)) * h, m2 = ((d[j] - b[j]) / (d[0] - b[0] || 1)) * h;
    o[j - 1] = (2 * s3 - 3 * s2 + 1) * b[j] + (s3 - 2 * s2 + s) * m1 + (3 * s2 - 2 * s3) * c[j] + (s3 - s2) * m2;
  }
  return o;
}

// u da textura → volta da cabeça: a frente ganha mais espaço que a nuca.
const HF = 1.2, HU = 0.36;
const angU = (u) => { const o = Math.abs(0.5 - u), b = o <= HU ? (o * HF) / HU : HF + ((o - HU) * (Math.PI - HF)) / (0.5 - HU); return Math.sign(0.5 - u) * b; };

const mouthLine = (z) => MOUTH.y - 0.0010 * g1(z, 0.006) + 0.0012 * Math.pow(Math.min(1, Math.abs(z) / 0.026), 3);

// Grade da forma-base com N colunas (par) e ~M fileiras. Só o lado direito é
// calculado; o outro é o espelho.
const bases = new Map();
export function baseGrid(N, M) {
  const key = N + 'x' + M;
  let G = bases.get(key);
  if (G) return G;
  const lip = M >= 24, T = [];
  for (let j = 0; j <= M; j++) { const t = j / M; if (!lip || Math.abs(t - T_MOUTH) > 0.55 / M + 0.004) T.push(t); }
  if (lip) { T.push(T_MOUTH - 0.004, T_MOUTH, T_MOUTH + 0.004); T.sort((a, b) => a - b); }
  const H = N / 2, R = T.length, W = N + 1, P = new Float32Array(R * W * 3), o = [];
  const at = (j, k) => (j * W + k) * 3;
  // Modelo de partida: elipses entre os perfis da frente, do lado e de trás.
  for (let j = 0; j < R; j++) {
    row(T[j], o);
    for (let k = 0; k <= H; k++) {
      const a = angU(k / N), c = Math.cos(a), s = Math.sin(a), f = c >= 0, i = at(j, k);
      P[i] = o[2] + Math.abs(c) * ((f ? o[0] : o[5]) - o[2]); P[i + 1] = o[3] + c * c * ((f ? o[1] : o[6]) - o[3]); P[i + 2] = s * o[4];
      if (k === 0 || k === H) P[i + 2] = 0;
    }
  }
  const E = 0.0004, n = [0, 0, 0];
  const grad = (x, y, z) => {
    const d = sculpt(x, y, z);
    n[0] = sculpt(x + E, y, z) - d; n[1] = sculpt(x, y + E, z) - d; n[2] = sculpt(x, y, z + E) - d;
    const l = Math.hypot(n[0], n[1], n[2]) || 1; n[0] /= l; n[1] /= l; n[2] /= l;
    return d;
  };
  // No pescoço cada fileira é um anel: o ponto só anda na horizontal, para longe
  // ou para perto do eixo.
  const ring = (j, k) => {
    const i = at(j, k), ax = EIXO, a = angU(k / N);
    let r = Math.hypot(P[i] - ax, P[i + 2]), hx = (P[i] - ax) / (r || 1), hz = P[i + 2] / (r || 1);
    const m = smooth(0.87, 0.95, T[j]); hx += (Math.cos(a) - hx) * m; hz += (Math.sin(a) - hz) * m;
    const l = Math.hypot(hx, hz) || 1; hx /= l; hz /= l;
    for (let q = 0; q < 6; q++) { const d = sculpt(ax + hx * r, P[i + 1], hz * r); if (Math.abs(d) < 5e-5) break; r = clamp(r - d * 0.9, 0.02, 0.14); }
    P[i] = ax + hx * r; P[i + 2] = hz * r;
  };
  // As três fileiras da boca ficam presas à linha dos lábios.
  const jm = lip ? T.indexOf(T_MOUTH) : -9;
  const pinned = (j, i, A) => (Math.abs(j - jm) <= 1 && A[i] > 0 ? smooth(0.032, 0.026, A[i + 2]) : 0);
  const snap = (steps) => {
    for (let j = 1; j < R; j++) for (let k = 0; k <= H; k++) {
      if (T[j] > 0.87) { ring(j, k); continue; }
      const i = at(j, k), edge = k === 0 || k === H, pin = pinned(j, i, P);
      for (let q = 0; q < steps; q++) {
        const d = grad(P[i], P[i + 1], P[i + 2]);
        if (Math.abs(d) < 3e-5) break;
        P[i] -= n[0] * d; P[i + 1] -= n[1] * d * (1 - pin); if (!edge) P[i + 2] -= n[2] * d;
        if (pin) P[i + 1] += (mouthLine(P[i + 2]) + (jm - j) * 0.0007 - P[i + 1]) * pin;
      }
    }
  };
  snap(5);
  const passes = M > 60 ? 6 : 3, Q = new Float32Array(P.length);
  for (let it = 0; it < passes; it++) {
    Q.set(P);
    for (let j = 1; j < R - 1; j++) for (let k = 0; k <= H; k++) {
      const i = at(j, k), edge = k === 0 || k === H, l = edge ? at(j, k === 0 ? 1 : H - 1) : at(j, k - 1), r = edge ? l : at(j, k + 1), u = at(j - 1, k), d = at(j + 1, k);
      const w = 0.45 * (1 - pinned(j, i, Q));
      // Fileiras mantêm a altura das feições: relaxa mais ao longo da volta do que entre elas.
      for (let c = 0; c < 3; c++) P[i + c] += w * (0.3 * (Q[l + c] + Q[r + c]) + 0.2 * (Q[u + c] + Q[d + c]) - Q[i + c]);
      if (edge) P[i + 2] = 0;
    }
    snap(2);
  }
  for (let j = 0; j < R; j++) for (let k = 0; k < H; k++) { const i = at(j, k), m = at(j, N - k); P[m] = P[i]; P[m + 1] = P[i + 1]; P[m + 2] = -P[i + 2]; }
  G = { N, R, W, T, jm, P, fields: null };
  bases.set(key, G);
  return G;
}

// Ponto canônico numa coordenada da textura (u, t), para pintar.
export function canonAt(G, u, t, o) {
  let j = 0, b = G.R - 1; while (b - j > 1) { const m = (j + b) >> 1; if (G.T[m] <= t) j = m; else b = m; }
  const fv = clamp((t - G.T[j]) / (G.T[j + 1] - G.T[j]), 0, 1), fu = clamp(u, 0, 1) * G.N, k = Math.min(G.N - 1, Math.floor(fu)), fx = fu - k;
  const i = (j * G.W + k) * 3, r = i + G.W * 3, P = G.P;
  for (let c = 0; c < 3; c++) o[c] = (P[i + c] * (1 - fx) + P[i + 3 + c] * fx) * (1 - fv) + (P[r + c] * (1 - fx) + P[r + 3 + c] * fx) * fv;
  return o;
}

// ---------- deformações ----------
// Cada campo devolve em o o deslocamento (m) do ponto canônico para o valor 1.
const nose = (x, y, z) => smooth(0.026, 0.012, Math.abs(z)) * smooth(0.080, 0.090, x) * smooth(0.020, 0.004, y) * smooth(-0.054, -0.049, y);
const eyeBall = (y, z, r) => g1(Math.hypot(y - EYE.y, (Math.abs(z) - EYE.z) * 0.9), r);
const front = (x) => smooth(0.0, 0.05, x);
const FIELDS = {
  // Controles do jogador.
  jaw(x, y, z, o) { const m = smooth(-0.012, -0.055, y) * smooth(-0.125, -0.100, y) * smooth(-0.045, -0.012, x); o[2] = z * 0.15 * m * (0.55 + 0.45 * smooth(0.075, 0.03, x)); o[1] = -0.003 * m * smooth(0.06, 0.0, x); },
  cheek(x, y, z, o) {
    const a = Math.abs(z), s = Math.sign(z), up = g1(Math.hypot((y + 0.010) * 1.2, a - 0.052, (x - 0.045) * 0.7), 0.020), lo = g1(Math.hypot(y + 0.045, a - 0.050, (x - 0.045) * 0.6), 0.021);
    o[2] = s * (0.0042 * up - 0.0052 * lo); o[0] = 0.0028 * up - 0.0030 * lo; o[1] = 0.0012 * up;
  },
  chin(x, y, z, o) { const m = g1(Math.hypot((y + 0.098) * 0.9, z * 0.75), 0.022) * front(x); o[0] = 0.0065 * m; o[1] = -0.0060 * m * smooth(-0.075, -0.100, y); },
  brow(x, y, z, o) { const m = g1(y - 0.026, 0.0095) * smooth(0.058, 0.040, Math.abs(z)) * front(x); o[0] = 0.0042 * m; o[1] = -0.0016 * m; },
  noseW(x, y, z, o) { const m = nose(x, y, z); o[2] = z * m * (0.18 + 0.20 * smooth(-0.015, -0.038, y)); },
  noseL(x, y, z, o) { const m = nose(x, y, z) * smooth(0.008, -0.036, y) * smooth(0.088, 0.110, x + 0.002); o[1] = -0.0056 * m; o[0] = 0.0040 * m; },
  mouthW(x, y, z, o) { const m = g1(y - MOUTH.y, 0.018) * smooth(0.048, 0.024, Math.abs(z)) * front(x); o[2] = z * 0.20 * m; o[0] = -0.002 * m * smooth(0.01, 0.026, Math.abs(z)); },
  lips(x, y, z, o) { const m = g1((y - MOUTH.y) / 1.05, 0.0105) * smooth(0.027, 0.014, Math.abs(z)) * front(x); o[1] = (y - MOUTH.y) * 0.34 * m; o[0] = 0.0026 * m * smooth(0.0006, 0.004, Math.abs(y - MOUTH.y)); },
  eyeS(x, y, z, o) { const m = eyeBall(y, z, 0.022) * front(x) * 0.17; o[1] = (y - EYE.y) * m; o[2] = (z - Math.sign(z) * EYE.z) * m; o[0] = 0.0045 * m; },
  eyeGap(x, y, z, o) { const m = eyeBall(y - 0.004, z, 0.024) * front(x) * smooth(0.004, 0.014, Math.abs(z)); o[2] = Math.sign(z) * 0.0038 * m; o[0] = -0.0012 * m; },
  eyeTilt(x, y, z, o) { const m = eyeBall(y, z, 0.021) * front(x) * 0.17, s = Math.sign(z); o[1] = (z - s * EYE.z) * s * m; o[2] = -(y - EYE.y) * s * m; },
  // Só dos formatos-base (e um pouco da semente).
  wide(x, y, z, o) { o[2] = z * 0.075 * smooth(-0.125, -0.085, y); },
  long(x, y, z, o) { const m = smooth(0.010, -0.105, y); o[1] = -0.0105 * m; o[0] = 0.0015 * m * front(x); },
  fore(x, y, z, o) { const m = smooth(0.03, 0.10, y); o[1] = 0.0075 * m; },
  temple(x, y, z, o) { o[2] = Math.sign(z) * 0.0055 * g1(y - 0.032, 0.026) * g1(x - 0.040, 0.034) * smooth(0.02, 0.05, Math.abs(z)); },
  square(x, y, z, o) { const a = Math.abs(z), m = g1(y + 0.064, 0.027) * g1(x - 0.008, 0.040) * smooth(0.02, 0.045, a); o[2] = Math.sign(z) * 0.0050 * m; o[1] = -0.0032 * m; },
  chinW(x, y, z, o) { const m = g1(y + 0.096, 0.016) * front(x) * smooth(0.048, 0.022, Math.abs(z)); o[2] = z * 0.34 * m; },
  puff(x, y, z, o) { const m = g1(Math.hypot(y + 0.044, Math.abs(z) - 0.044, (x - 0.045) * 0.6), 0.026); o[2] = Math.sign(z) * 0.0056 * m; o[0] = 0.0034 * m; o[1] = -0.0015 * m; },
  bridge(x, y, z, o) { const m = g1(z, 0.0085) * smooth(0.026, 0.014, y) * smooth(-0.040, -0.012, y) * smooth(0.075, 0.088, x); o[0] = 0.0052 * m; },
  tip(x, y, z, o) { const m = nose(x, y, z) * smooth(-0.020, -0.040, y) * smooth(0.095, 0.108, x); o[1] = 0.0046 * m; o[0] = -0.0008 * m; },
  deep(x, y, z, o) { o[0] = -0.0034 * eyeBall(y, z, 0.017) * front(x); },
  mound(x, y, z, o) { o[0] = 0.0040 * g1(Math.hypot((y - MOUTH.y) * 0.9, z * 0.7), 0.021) * front(x); },
  neck(x, y, z, o) { const m = smooth(-0.075, -0.130, y); o[2] = z * 0.16 * m; o[0] = (x + 0.018) * 0.12 * m; },
  // Assimetria leve, para ninguém ser um espelho.
  skew(x, y, z, o) { const m = front(x); o[2] = 0.0016 * g1(y + 0.034, 0.018) * g1(z, 0.02) * m; o[1] = (0.0011 * g1(y - 0.026, 0.012) - 0.0009 * g1(y - MOUTH.y, 0.01)) * Math.sign(z) * smooth(0.004, 0.02, Math.abs(z)) * m; },
};
const FIELD_IDS = Object.keys(FIELDS);

// Formatos-base: quanto de cada campo (os doze controles ficam no meio).
const MOLD_MIX = {
  Oval: {},
  Quadrado: { square: 1, wide: 0.35, chinW: 0.9, fore: -0.3, temple: 0.4 },
  Redondo: { wide: 0.7, long: -0.8, puff: 1, square: -0.2, chinW: 0.4, bridge: -0.4, tip: 0.4 },
  Longo: { long: 1, wide: -0.6, fore: 0.6, bridge: 0.5, puff: -0.4, temple: -0.3 },
  Triangular: { square: -0.9, chinW: -0.7, wide: 0.2, temple: 0.8, long: 0.1, puff: -0.3, tip: 0.3 },
  Anguloso: { square: 0.6, puff: -1, temple: -0.5, bridge: 0.4, deep: 0.6, chinW: 0.3, long: 0.2 },
  Largo: { wide: 0.9, square: 0.6, bridge: -0.5, puff: 0.3, chinW: 0.7, neck: 0.4, mound: 0.4 },
  Delicado: { wide: -0.4, square: -0.6, puff: 0.35, chinW: -0.4, tip: 0.7, bridge: -0.2, long: -0.4, deep: -0.3 },
};

// Peso de cada campo para um rosto (o objeto `look` completo).
export function faceWeights(L) {
  const w = {}, F = L.face, mix = MOLD_MIX[MOLDS[F.mold] || MOLDS[0]], s = L.seed >>> 0;
  for (const [k] of FACE_SLIDERS) if (FIELDS[k]) w[k] = (clamp(F[k], 0, 1) - 0.5) * 2;
  for (const k of Object.keys(mix)) w[k] = (w[k] || 0) + mix[k];
  const b = (L.body.build - 0.5) * 2;
  w.neck = (w.neck || 0) + b * 0.9; w.puff = (w.puff || 0) + b * 0.15;
  w.skew = ((s % 101) / 50 - 1) * 0.9;
  return w;
}

// Posições (relativas ao centro) da malha G para os pesos w. Os campos valem no lugar canônico (G.C, na
// cabeça medida; na grade é a própria posição); base: de onde partir, se não for G.P.
export function deform(G, w, out = new Float32Array(G.P.length), base = G.P) {
  const n = G.P.length, C = G.C || G.P;
  if (!G.fields) {
    G.fields = {};
    const o = [0, 0, 0];
    for (const id of FIELD_IDS) {
      const D = new Float32Array(n), f = FIELDS[id];
      for (let i = 0; i < n; i += 3) { o[0] = o[1] = o[2] = 0; f(C[i], C[i + 1], C[i + 2], o); D[i] = o[0]; D[i + 1] = o[1]; D[i + 2] = o[2]; }
      G.fields[id] = D;
    }
  }
  out.set(base);
  for (const id of FIELD_IDS) { const k = w[id]; if (!k) continue; const D = G.fields[id]; for (let i = 0; i < n; i++) out[i] += D[i] * k; }
  return out;
}
// Deslocamento de um campo num ponto, para o valor 1.
export function fieldAt(id, x, y, z, o) { o[0] = o[1] = o[2] = 0; FIELDS[id](x, y, z, o); }
// O mesmo num ponto solto (raízes de cabelo, orelha).
const _o = [0, 0, 0];
export function deformPt(w, x, y, z, out) {
  let X = x, Y = y, Z = z;
  for (const id in w) { const k = w[id]; if (!k) continue; _o[0] = _o[1] = _o[2] = 0; FIELDS[id](x, y, z, _o); X += _o[0] * k; Y += _o[1] * k; Z += _o[2] * k; }
  out[0] = X; out[1] = Y; out[2] = Z;
  return out;
}

// Cabeça simplificada (sem feições miúdas): o que o cabelo contorna. Devolve a
// distância e escreve a normal.
function skull(x, y, z) {
  z = Math.abs(z);
  let d = ell(x + 0.014, y - 0.036, z, 0.095, 0.0805, 0.0765);
  d = smin(d, ell(x - 0.030, y - 0.022, z, 0.0605, 0.072, 0.0640), 0.022);
  d = smin(d, ell(x - 0.030, y + 0.045, z, 0.0600, 0.066, 0.0590), 0.024);
  return smin(d, rod(x, y, z * 0.95, -0.016, -0.050, 0, -0.026, -0.230, 0, 0.0480, 0.0600), 0.030);
}
export function skullDist(x, y, z, nrm) {
  const d = skull(x, y, z), e = 0.0006;
  if (nrm) {
    nrm[0] = skull(x + e, y, z) - d; nrm[1] = skull(x, y + e, z) - d; nrm[2] = skull(x, y, z + e) - d;
    const l = Math.hypot(nrm[0], nrm[1], nrm[2]) || 1; nrm[0] /= l; nrm[1] /= l; nrm[2] /= l;
  }
  return d;
}

// ---------- orelha ----------
// Concha em anéis, do buraco à borda e dali para trás: [raio, altura, fundo]. A
// placa sai do rosto pela frente e abre para trás.
const EAR = [[0, -0.0050, 1], [0.22, -0.0050, 1], [0.40, -0.0022, 0.75], [0.55, 0.0042, 0.05], [0.66, 0.0036, 0.15], [0.76, 0.0010, 0.55], [0.87, 0.0050, 0.05], [0.95, 0.0058, 0], [1.01, 0.0032, 0], [0.97, -0.0014, 0.25], [0.80, -0.0042, 0.55], [0.52, -0.0100, 0.9]];
// Devolve { P, HP, I } no referencial do centro da cabeça. ears: 0 a 1.
export function earMesh(w, side, ears, simple) {
  const rings = simple ? [EAR[0], EAR[3], EAR[7], EAR[10]] : EAR, NS = simple ? 8 : 26, P = [], HP = [], I = [], o = [0, 0, 0];
  const k = 0.90 + 0.22 * ears, flare = 0.34 + 0.42 * ears;
  for (const [r, h, deep] of rings) for (let i = 0; i <= NS; i++) {
    const a = (2 * Math.PI * i) / NS, ca = Math.cos(a), sa = Math.sin(a);     // a = 0: para trás; π/2: para cima
    let t = r * sa * 0.0310, s = r * ca * (ca > 0 ? 0.0192 : 0.0130);
    if (sa < 0) s = s * (1 - 0.38 * Math.pow(-sa * r, 1.5)) - 0.0030 * (-sa) * r;       // lóbulo estreito, mais à frente
    // Na frente a borda se funde com o rosto; o trago tampa um pouco o buraco.
    const fr = smooth(-0.35, -0.95, ca), H = h * (1 - 0.75 * fr) + 0.0035 * g1(a - Math.PI - 0.25, 0.35) * g1(r - 0.62, 0.2);
    const out = (s + 0.0120) * flare + H + 0.0015 * sa * r;
    const x = -0.0100 - (s + 0.20 * t) * k, y = -0.0080 + (t - 0.10 * s) * k, z = 0.0668 + out * k;
    deformPt(w, x, y, side * z, o);
    P.push(o[0], o[1], o[2]); HP.push(deep, 0, 0, 3);
  }
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < NS; i++) {
    const a = j * (NS + 1) + i, b = a + 1, c = a + NS + 1, d = c + 1;
    if (side > 0) I.push(a, b, c, b, d, c); else I.push(a, c, b, b, c, d);
  }
  return { P, HP, I };
}

// Triângulos da grade (normais para fora). keep(j, k): fica com o quadrilátero?
export function gridIndex(G, keep) {
  const I = [];
  for (let j = 0; j < G.R - 1; j++) for (let k = 0; k < G.N; k++) {
    if (keep && !keep(j, k)) continue;
    const a = j * G.W + k, b = a + 1, c = a + G.W, d = c + 1;
    if (j > 0) I.push(a, c, b);
    I.push(b, c, d);
  }
  return I;
}

// Quanto a mandíbula leva de cada ponto: o lábio de baixo e o queixo descem quando a boca abre.
export function jawWeight(x, y, z) {
  const m = y - mouthLine(z), side = smooth(-0.004, 0.045, x);
  // Nos lábios a abertura é uma elipse; dali para baixo o queixo inteiro acompanha.
  const lip = Math.sqrt(Math.max(0, 1 - (z / 0.0262) ** 2));
  const open = smooth(0.0004, -0.0004, m) * (lip + (1 - lip) * smooth(-0.002, -0.032, m));
  return clamp(open, 0, 1) * side * smooth(-0.150, -0.112, y);
}
// Parte do pescoço que ainda é cabeça (o resto segue a coluna).
export const headWeight = (x, y) => smooth(-0.150, -0.098, y + 0.22 * (x - 0.02));
// Quanto o queixo faz sombra na frente do pescoço.
export const sobQueixo = (x, y) => 0.38 * smooth(-0.108, -0.122, y) * smooth(0.075, 0.03, x) * smooth(-0.01, 0.02, x);
// Contorno do pescoço na altura y, para o decote da roupa terminar encostado nele: ponto no ângulo
// a (0 na frente), a `dentro` metros da pele. w: peso do campo neck (faceWeights).
export function noPescoco(y, a, w, dentro) {
  const hx = Math.cos(a), hz = Math.sin(a), o = [0, 0, 0]; let r = 0.055;
  for (let q = 0; q < 8; q++) r -= pescoco(EIXO + hx * r, y, Math.abs(hz * r)) * 0.9;
  r -= dentro; FIELDS.neck(EIXO + hx * r, y, hz * r, o);
  return [EIXO + hx * r + o[0] * w, y, hz * r + o[2] * w];
}
// Para onde a pele do pescoço aponta perto de um ponto.
export function normalPescoco(x, y, z, o) {
  const e = 0.0006, s = z < 0 ? -1 : 1, a = Math.abs(z), d = pescoco(x, y, a);
  o[0] = pescoco(x + e, y, a) - d; o[1] = pescoco(x, y + e, a) - d; o[2] = (pescoco(x, y, a + e) - d) * s;
  const l = Math.hypot(o[0], o[1], o[2]) || 1; o[0] /= l; o[1] /= l; o[2] /= l;
}

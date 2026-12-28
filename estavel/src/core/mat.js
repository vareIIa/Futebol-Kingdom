// Seno, arco, raiz e potência iguais em qualquer navegador.
//
// O JavaScript deixa cada navegador arredondar Math.sin, atan2, exp, pow e hypot do
// jeito dele: a última casa muda. Numa partida online as duas máquinas calculam o jogo
// inteiro, cada uma no seu, e uma casa diferente vira outro lance em poucos segundos
// (docs/multiplayer.md). Soma, multiplicação, divisão e Math.sqrt são exatas em todos;
// aqui o resto sai só delas, com os polinômios da fdlibm.
//
// Tudo que decide o jogo usa este no lugar do global:
//   import { Math } from '../core/mat.js';
// Não tem random de propósito: sorteio é da partida (makeRng).
const G = globalThis.Math, { abs, sqrt, floor, round, trunc } = G;

// ---------- seno e cosseno ----------

const INVPIO2 = 6.36619772367581382433e-01;
const PIO2_1 = 1.57079632673412561417, PIO2_2 = 6.07710050630396597660e-11, PIO2_2T = 2.02226624879595063154e-21;
const S1 = -1.66666666666666324348e-01, S2 = 8.33333333332248946124e-03, S3 = -1.98412698298579493134e-04,
  S4 = 2.75573137070700676789e-06, S5 = -2.50507602534068634195e-08, S6 = 1.58969099521155010221e-10;
const C1 = 4.16666666666666019037e-02, C2 = -1.38888888888741095749e-03, C3 = 2.48015872894767294178e-05,
  C4 = -2.75573143513906633035e-07, C5 = 2.08757232129817482790e-09, C6 = -1.13596475577881948265e-11;

// x entre -π/4 e π/4; y é o resto que não coube em x.
function ks(x, y) {
  const z = x * x, w = z * z, r = S2 + z * (S3 + z * S4) + z * w * (S5 + z * S6), v = z * x;
  return x - ((z * (0.5 * y - v * r) - y) - v * S1);
}
function kc(x, y) {
  const z = x * x, w = z * z, r = z * (C1 + z * (C2 + z * C3)) + w * w * (C4 + z * (C5 + z * C6)), hz = 0.5 * z, u = 1 - hz;
  return u + (((1 - u) - hz) + (z * r - x * y));
}

// Traz x para o primeiro oitavo: devolve o quadrante e deixa em Y0 e Y1 o que sobrou.
let Y0 = 0, Y1 = 0;
function reduz(x) {
  if (abs(x) > 8e5) x %= 6.283185307179586;
  const n = round(x * INVPIO2), t = x - n * PIO2_1;
  let w = n * PIO2_2;
  const r = t - w;
  w = n * PIO2_2T - ((t - r) - w);
  Y0 = r - w; Y1 = (r - Y0) - w;
  return n & 3;
}

function sin(x) {
  if (x > -0.785 && x < 0.785) return x === 0 ? x : ks(x, 0);
  const q = reduz(x);
  return q === 0 ? ks(Y0, Y1) : q === 1 ? kc(Y0, Y1) : q === 2 ? -ks(Y0, Y1) : -kc(Y0, Y1);
}
function cos(x) {
  if (x > -0.785 && x < 0.785) return kc(x, 0);
  const q = reduz(x);
  return q === 0 ? kc(Y0, Y1) : q === 1 ? -ks(Y0, Y1) : q === 2 ? -kc(Y0, Y1) : ks(Y0, Y1);
}
const tan = (x) => sin(x) / cos(x);

// ---------- arcos ----------

const PI = G.PI, PI_LO = 1.2246467991473531772e-16;
const AH = [4.63647609000806093515e-01, 7.85398163397448278999e-01, 9.82793723247329054082e-01, 1.57079632679489655800];
const AL = [2.26987774529616870924e-17, 3.06161699786838301793e-17, 1.39033110312309984516e-17, 6.12323399573676603587e-17];
const T0 = 3.33333333333329318027e-01, T1 = -1.99999999998764832476e-01, T2 = 1.42857142725034663711e-01, T3 = -1.11111104054623557880e-01,
  T4 = 9.09088713343650656196e-02, T5 = -7.69187620504482999495e-02, T6 = 6.66107313738753120669e-02, T7 = -5.83357013379057348645e-02,
  T8 = 4.97687799461593236017e-02, T9 = -3.65315727442169155270e-02, T10 = 1.62858201153657823623e-02;

function atan(x) {
  const neg = x < 0;
  let a = neg ? -x : x, i = -1;
  if (a >= 7.4e19) return neg ? -AH[3] : AH[3];
  if (a < 0.4375) { if (a < 7.45e-9) return x; }
  else if (a < 0.6875) { i = 0; a = (2 * a - 1) / (2 + a); }
  else if (a < 1.1875) { i = 1; a = (a - 1) / (a + 1); }
  else if (a < 2.4375) { i = 2; a = (a - 1.5) / (1 + 1.5 * a); }
  else { i = 3; a = -1 / a; }
  const z = a * a, w = z * z;
  const s = z * (T0 + w * (T2 + w * (T4 + w * (T6 + w * (T8 + w * T10))))) + w * (T1 + w * (T3 + w * (T5 + w * (T7 + w * T9))));
  const r = i < 0 ? a - a * s : AH[i] - ((a * s - AL[i]) - a);
  return neg ? -r : r;
}

const negativo = (v) => v < 0 || (v === 0 && 1 / v < 0);
function atan2(y, x) {
  if (x !== x || y !== y) return NaN;
  const ny = negativo(y), nx = negativo(x);
  if (y === 0) return nx ? (ny ? -PI : PI) : y;
  if (x === 0) return ny ? -PI / 2 : PI / 2;
  const q = abs(y / x);
  const z = q > 1.1e18 ? PI / 2 : nx && q < 8.6e-19 ? 0 : atan(q);
  if (!nx) return ny ? -z : z;
  return ny ? (z - PI_LO) - PI : PI - (z - PI_LO);
}
const asin = (x) => atan2(x, sqrt((1 - x) * (1 + x)));
const acos = (x) => atan2(sqrt((1 - x) * (1 + x)), x);

// ---------- exponencial, logaritmo e potência ----------

const LN2H = 6.93147180369123816490e-01, LN2L = 1.90821492927058770002e-10, INVLN2 = 1.44269504088896338700;
const P1 = 1.66666666666666019037e-01, P2 = -2.77777777770155933842e-03, P3 = 6.61375632143793436117e-05,
  P4 = -1.65339022054652515390e-06, P5 = 4.13813679705723846039e-08;
// 2 elevado a k, de -1022 a 1023, só dobrando e dividindo por dois (sem arredondar).
const POT = new Float64Array(2046);
POT[1022] = 1;
for (let k = 1; k <= 1023; k++) POT[1022 + k] = POT[1021 + k] * 2;
for (let k = 1; k <= 1022; k++) POT[1022 - k] = POT[1023 - k] / 2;

function exp(x) {
  if (x !== x) return NaN;
  if (x > 709.78) return Infinity;
  if (x < -708) return 0;
  let k = 0, hi = x, lo = 0, r = x;
  if (x > 0.34657359027997264 || x < -0.34657359027997264) {
    k = trunc(INVLN2 * x + (x < 0 ? -0.5 : 0.5));
    hi = x - k * LN2H; lo = k * LN2L; r = hi - lo;
  }
  const t = r * r, c = r - t * (P1 + t * (P2 + t * (P3 + t * (P4 + t * P5))));
  if (!k) return 1 - ((r * c) / (c - 2) - r);
  return (1 - ((lo - (r * c) / (2 - c)) - hi)) * POT[1022 + k];
}

const L1 = 6.666666666666735130e-01, L2 = 3.999999999940941908e-01, L3 = 2.857142874366239149e-01, L4 = 2.222219843214978396e-01,
  L5 = 1.818357216161805012e-01, L6 = 1.531383769920937332e-01, L7 = 1.479819860511658591e-01;
const F = new Float64Array(1), W = new Uint32Array(F.buffer);
function log(x) {
  if (x !== x || x < 0) return NaN;
  if (x === 0) return -Infinity;
  if (x === Infinity) return x;
  let k = 0;
  if (x < 2.2250738585072014e-308) { x *= 18014398509481984; k = -54; }
  F[0] = x;
  k += (W[1] >>> 20) - 1023;
  W[1] = (W[1] & 0xfffff) | 0x3ff00000; // a parte entre 1 e 2
  let m = F[0];
  if (m > G.SQRT2) { m /= 2; k++; }
  const f = m - 1, s = f / (2 + f), z = s * s, h = 0.5 * f * f;
  const R = z * (L1 + z * (L2 + z * (L3 + z * (L4 + z * (L5 + z * (L6 + z * L7))))));
  return k * LN2H - ((h - (s * (h + R) + k * LN2L)) - f);
}

function pow(x, y) {
  if (y === 0) return 1;
  if (y === 1) return x;
  if (y === 2) return x * x;
  if (x === 0) return y > 0 ? 0 : Infinity;
  if (x > 0) return exp(y * log(x));
  if (floor(y) !== y) return NaN;
  const r = exp(y * log(-x));
  return y % 2 ? -r : r;
}

const hypot = (a, b = 0, c = 0) => sqrt(a * a + b * b + c * c);

export const Math = Object.freeze({
  PI, E: G.E, SQRT2: G.SQRT2, SQRT1_2: G.SQRT1_2, LN2: G.LN2,
  // Estas são exatas em todo navegador.
  abs, sqrt, floor, round, trunc, ceil: G.ceil, min: G.min, max: G.max, sign: G.sign, imul: G.imul,
  sin, cos, tan, atan, atan2, asin, acos, exp, log, pow, hypot,
});

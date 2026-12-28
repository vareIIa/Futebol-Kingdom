// O traçado do Kartódromo Pneu Careca: 552 metros medidos ao longo do meio da pista, com a
// largura, as barreiras e a linha de corrida de cada ponto. Conta pura; quem desenha é cena.js.
//
// Tudo é guardado de metro em metro, em listas (P.x[i], P.z[i]...):
//   x, z        meio da pista · tx, tz para onde ela vai · k curva (1/raio, + para a direita)
//   w           meia largura do asfalto · me, md até onde se vai à esquerda e à direita (barreira)
//   linha       a linha de corrida, em metros à direita do meio · vl a velocidade dela
// "n" é sempre a distância ao meio da pista, positiva para a direita de quem corre.
import { Math } from '../../core/mat.js';
import { KART } from '../veiculo.js';

const G = 9.81, TAU = Math.PI * 2;
const lim = (v, a, b) => (v < a ? a : v > b ? b : v);

// Pontos por onde a pista passa: [x, z, meia largura]. A reta dos boxes corre para +x.
const TRACO = [
  [-44, -38, 4.7], [-18, -38.6, 4.9], [12, -38.4, 4.9], [38, -37, 4.8], [55, -30, 4.7], [60, -14, 4.3], [55.5, 2, 4.2],
  [42, 4, 4.1], [27, -6, 4.0], [12, -17, 4.1], [-3, -18.6, 4.3], [-9.6, -9.5, 4.4], [-3.5, -0.5, 4.3], [12, 3.5, 4.1], [28, 14, 4.1],
  [44, 18.6, 4.3], [51, 27, 4.5], [46.5, 36.5, 4.5], [32, 39.6, 4.4], [12, 37.6, 4.3], [-6, 31, 4.2], [-20, 28.6, 4.2], [-34, 35, 4.2], [-48, 39.4, 4.2],
  [-61.5, 34, 4.3], [-66.5, 20, 4.2], [-62, 7, 4.1], [-49, 2.4, 4.0], [-36, 2.6, 4.2], [-29.4, -5.5, 4.4], [-35, -14, 4.4], [-49, -13.4, 4.1], [-61, -15.4, 4.4], [-67, -25, 4.7], [-60.5, -35.4, 4.8],
];

// Curva por todos os pontos, com o passo dado pela distância entre eles (não faz laço nem bico).
function ponto(a, b, c, d, u) {
  const out = [0, 0, 0], T = (p, q) => Math.sqrt(Math.hypot(q[0] - p[0], q[1] - p[1])), t1 = T(a, b), t2 = t1 + T(b, c), t3 = t2 + T(c, d), t = t1 + (t2 - t1) * u;
  for (let i = 0; i < 3; i++) {
    const A1 = ((t1 - t) * a[i] + t * b[i]) / t1, A2 = ((t2 - t) * b[i] + (t - t1) * c[i]) / (t2 - t1), A3 = ((t3 - t) * c[i] + (t - t2) * d[i]) / (t3 - t2);
    const B1 = ((t2 - t) * A1 + t * A2) / t2, B2 = ((t3 - t) * A2 + (t - t1) * A3) / (t3 - t1);
    out[i] = ((t2 - t) * B1 + (t - t1) * B2) / (t2 - t1);
  }
  return out;
}
export const volta = (i, n) => ((i % n) + n) % n;
// Média com os vizinhos, r pontos para cada lado, dando a volta.
function alisa(a, r, vezes = 1) {
  const n = a.length; let o = a;
  for (let q = 0; q < vezes; q++) { const s = new Float64Array(n); let soma = 0; for (let j = -r; j <= r; j++) soma += o[volta(j, n)]; for (let i = 0; i < n; i++) { s[i] = soma / (2 * r + 1); soma += o[volta(i + r + 1, n)] - o[volta(i - r, n)]; } o = s; }
  return o;
}

function mede(traco) {
  // Amostra fina, depois de metro em metro.
  const n = traco.length, fino = [];
  for (let i = 0; i < n; i++) for (let k = 0; k < 40; k++) fino.push(ponto(traco[volta(i - 1, n)], traco[i], traco[(i + 1) % n], traco[(i + 2) % n], k / 40));
  const acc = [0]; for (let i = 0; i < fino.length; i++) { const a = fino[i], b = fino[(i + 1) % fino.length]; acc.push(acc[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const total = acc[fino.length], N = Math.round(total); let j = 0;
  let x = new Float64Array(N), z = new Float64Array(N), w = new Float64Array(N);
  for (let i = 0; i < N; i++) { const s = (total * i) / N; while (acc[j + 1] < s) j++; const u = (s - acc[j]) / (acc[j + 1] - acc[j]), a = fino[j], b = fino[(j + 1) % fino.length]; x[i] = a[0] + (b[0] - a[0]) * u; z[i] = a[1] + (b[1] - a[1]) * u; w[i] = a[2] + (b[2] - a[2]) * u; }
  // Alisa: a curva entra e sai aos poucos, como quem vira o volante.
  x = alisa(x, 2, 3); z = alisa(z, 2, 3); w = alisa(w, 6, 2);
  const tx = new Float64Array(N), tz = new Float64Array(N); let k = new Float64Array(N), L = 0;
  for (let i = 0; i < N; i++) { const a = volta(i - 1, N), b = (i + 1) % N, dx = x[b] - x[a], dz = z[b] - z[a], d = Math.hypot(dx, dz); tx[i] = dx / d; tz[i] = dz / d; L += Math.hypot(x[b] - x[i], z[b] - z[i]); }
  for (let i = 0; i < N; i++) { const a = volta(i - 1, N), b = (i + 1) % N; k[i] = Math.atan2(tx[a] * tz[b] - tz[a] * tx[b], tx[a] * tx[b] + tz[a] * tz[b]) / 2 / (L / N); }
  return { n: N, L, ds: L / N, x, z, tx, tz, w, k: alisa(k, 1, 2) };
}

// Até onde dá para ir de cada lado: metade do caminho até o trecho vizinho, sem passar do
// miolo da curva, e nunca mais do que `max` metros além do asfalto.
const GRAMA = [1.5, 5.2];
function barreira(P, lado) {
  const { n, x, z, tx, tz, w, k } = P, m = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let a = w[i] + GRAMA[1]; const nx = -tz[i] * lado, nz = tx[i] * lado;
    if (k[i] * lado > 0.01) a = Math.min(a, 0.74 / Math.abs(k[i]));
    for (let j = 0; j < n; j++) {
      const arco = Math.min(Math.abs(i - j), n - Math.abs(i - j)); if (arco < 9) continue;
      // |C + m·N - Q| >= m + folga: resolve para o maior m.
      const qx = x[j] - x[i], qz = z[j] - z[i], g = 0.75, p = qx * nx + qz * nz + g; if (p > 0) a = Math.min(a, (qx * qx + qz * qz - g * g) / (2 * p));
    }
    m[i] = a;
  }
  const min = m.map((_, i) => { let a = 99; for (let j = -5; j <= 5; j++) a = Math.min(a, m[volta(i + j, n)]); return a; }), s = alisa(min, 4, 2);
  return s.map((v, i) => Math.max(v, w[i] + GRAMA[0]));
}

// ---------- linha de corrida ----------

// A linha que faz cada curva com o maior raio que a largura deixa: cada ponto procura a curva
// média dos vizinhos, primeiro de longe em longe, depois de metro em metro.
function corre(P, beira = 0.92) {
  const { n, x, z, tx, tz, w } = P, o = new Float64Array(n), X = Float64Array.from(x), Z = Float64Array.from(z);
  const poe = (i, v) => { o[i] = v; X[i] = x[i] - tz[i] * v; Z[i] = z[i] + tx[i] * v; };
  const inv = (a, px, pz, c) => { const x1 = X[c] - px, z1 = Z[c] - pz, x2 = X[a] - px, z2 = Z[a] - pz, x3 = X[c] - X[a], z3 = Z[c] - Z[a], q = Math.sqrt((x1 * x1 + z1 * z1) * (x2 * x2 + z2 * z2) * (x3 * x3 + z3 * z3)); return q < 1e-9 ? 0 : (2 * (x1 * z2 - z1 * x2)) / q; };
  for (let passo = 64; passo >= 1; passo >>= 1) {
    const M = Math.floor(n / passo) * passo, id = (i) => volta(i, M);
    for (let v = 60 * Math.ceil(Math.sqrt(passo)); v--;) for (let i = 0; i < M; i += passo) {
      const pp = id(i - 2 * passo), p = id(i - passo), q = id(i + passo), qq = id(i + 2 * passo), a = inv(pp, X[p], Z[p], i), b = inv(i, X[q], Z[q], qq), lp = Math.hypot(X[i] - X[p], Z[i] - Z[p]), lq = Math.hypot(X[i] - X[q], Z[i] - Z[q]), alvo = (lq * a + lp * b) / (lq + lp);
      // Primeiro na reta entre os dois; depois, para fora até a curva pedida.
      const dx = X[q] - X[p], dz = Z[q] - Z[p], den = dx * tx[i] + dz * tz[i]; if (Math.abs(den) < 1e-6) continue;
      const reta = (dz * (x[i] - X[p]) - dx * (z[i] - Z[p])) / den, e = 0.01;
      poe(i, lim(reta, -w[i] * 1.3, w[i] * 1.3));
      const d = inv(p, X[i] - tz[i] * e, Z[i] + tx[i] * e, q); let v2 = o[i]; if (Math.abs(d) > 1e-9) v2 += (e / d) * alvo;
      const teto = w[i] - beira - Math.min(0.5, (lp * lq) / 800); poe(i, lim(v2, -teto, teto));
    }
    if (passo > 1) for (let i = 0; i < M; i += passo) { const q = id(i + passo); for (let j = 1; j < passo; j++) poe(i + j, o[i] + ((o[q] - o[i]) * j) / passo); for (let j = M; j < n; j++) poe(j, o[M - 1] + ((o[0] - o[M - 1]) * (j - M + 1)) / (n - M + 1)); }
  }
  return alisa(o, 1, 2);
}

// Velocidade ao longo de uma linha: o que a curva deixa, a freada antes dela e a retomada.
// ad: aceleração que o pneu dá (m/s²) · freia: a da freada · puxa(v): a do motor.
export function ritmo(P, o, { ad = KART.mu[0] * G * 0.9, freia = ad * 0.68, puxa = (v) => (Math.min(KART.empurra, KART.potencia / Math.max(1, v)) - KART.arrasto * v * v - KART.rola) / KART.massa, topo = 40 } = {}) {
  const { n, x, z, tx, tz } = P, X = x.map((a, i) => a - tz[i] * o[i]), Z = z.map((a, i) => a + tx[i] * o[i]), k = new Float64Array(n), d = new Float64Array(n), v = new Float64Array(n);
  for (let i = 0; i < n; i++) { const a = volta(i - 3, n), b = (i + 3) % n, x1 = X[i] - X[a], z1 = Z[i] - Z[a], x2 = X[b] - X[i], z2 = Z[b] - Z[i], l1 = Math.hypot(x1, z1), l2 = Math.hypot(x2, z2); k[i] = (2 * (x1 * z2 - z1 * x2)) / (l1 * l2 * Math.hypot(x1 + x2, z1 + z2)); d[i] = Math.hypot(X[(i + 1) % n] - X[i], Z[(i + 1) % n] - Z[i]); }
  const kl = alisa(k, 1, 2); for (let i = 0; i < n; i++) v[i] = Math.min(topo, Math.sqrt(ad / Math.max(1e-4, Math.abs(kl[i]))));
  const sobra = (i) => { const q = (v[i] * v[i] * Math.abs(kl[i])) / ad; return Math.sqrt(Math.max(0, 1 - q * q)); };
  for (let q = 2 * n; q--;) { const i = q % n, b = (i + 1) % n; v[i] = Math.min(v[i], Math.sqrt(v[b] * v[b] + 2 * freia * (0.15 + 0.85 * sobra(b)) * d[i])); }
  for (let q = 0; q < 2 * n; q++) { const i = q % n, b = (i + 1) % n; v[b] = Math.min(v[b], Math.sqrt(Math.max(1, v[i] * v[i] + 2 * Math.min(puxa(v[i]), ad * sobra(i)) * d[i]))); }
  let t = 0; for (let i = 0; i < n; i++) t += (2 * d[i]) / (v[i] + v[(i + 1) % n]);
  return { v, k: kl, t };
}

// ---------- a pista pronta ----------

function monta() {
  const P = mede(TRACO); P.me = barreira(P, -1); P.md = barreira(P, 1); P.linha = corre(P); const R = ritmo(P, P.linha); P.vl = R.v; P.kl = R.k; P.tl = R.t;
  // Zebras: onde a linha de corrida encosta na beira, na entrada, no miolo e na saída das curvas.
  const perto = (i) => { for (let j = -11; j <= 11; j++) if (Math.abs(P.k[volta(i + j, P.n)]) > 0.03) return true; return false; };
  P.zebra = [-1, 1].map((lado) => { const q = new Float64Array(P.n); for (let i = 0; i < P.n; i++) if (P.linha[i] * lado > P.w[i] - 1.5 && perto(i)) q[i] = 1; return alisa(q, 3, 1).map((v) => (v > 0.1 ? 1 : 0)); });
  return P;
}
let pronta = null;
export const pista = () => pronta || (pronta = monta());

// Onde um ponto está em relação à pista, procurando perto do metro i: { i, s, n }. s em metros
// desde a linha de chegada (que fica no metro LARGADA) e n a distância ao meio.
export function onde(P, x, z, i, o = {}, raio = 7) {
  let m = 1e9, q = i; for (let j = -raio; j <= raio; j++) { const a = volta(i + j, P.n), dx = P.x[a] - x, dz = P.z[a] - z, d = dx * dx + dz * dz; if (d < m) { m = d; q = a; } }
  const dx = x - P.x[q], dz = z - P.z[q]; o.i = q; o.n = -dx * P.tz[q] + dz * P.tx[q]; o.s = q * P.ds + dx * P.tx[q] + dz * P.tz[q];
  return o;
}
// Valor de uma lista num ponto entre dois metros.
export function entre(P, a, s) { const f = s / P.ds, i = Math.floor(f), u = f - i; return a[volta(i, P.n)] * (1 - u) + a[volta(i + 1, P.n)] * u; }
// Ponto do mundo a s metros da origem e n para o lado; yaw: o rumo da pista ali.
export function lugar(P, s, n, o = {}) {
  const tx = entre(P, P.tx, s), tz = entre(P, P.tz, s), h = Math.hypot(tx, tz); o.x = entre(P, P.x, s) - (tz / h) * n; o.z = entre(P, P.z, s) + (tx / h) * n; o.yaw = Math.atan2(tz, tx);
  return o;
}
// A linha de chegada, em metros a partir do primeiro ponto do traçado: no meio da reta.
export const LARGADA = 38;
export const giro = (a) => a - TAU * Math.round(a / TAU);

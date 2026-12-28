// Anatomia: a forma medida de braço, perna e mão (dados.js), para os três portes de referência
// (-1 magro, 0 atleta, 1 forte). Os anéis do corpo perguntam aqui o raio de cada ponto; o eixo de
// cada membro continua o do esqueleto. Só leitura: quem monta a malha é braco.js e perna.js.
import { BRACO, CORTE, EIXO_B, EIXO_P, LADOS, MAO, MITENE, PERNA, RAIOS_B, RAIOS_P } from './dados.js';
import { clamp, faceNormals, lerp, smooth } from '../geo.js';

export { CORTE, MITENE };
const abre = (s, Tipo) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new Tipo(u.buffer); };
const RB = abre(RAIOS_B, Uint16Array), RP = abre(RAIOS_P, Uint16Array), VOLTA = 2 * Math.PI;
// Catmull-Rom entre p1 e p2.
const cat = (p0, p1, p2, p3, t) => p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
// Raio (m) na altura d e no ângulo w (0 frente, + para fora), no porte b.
function raio(R, T, b, d, w) {
  const v = clamp((d - T.d0) / (T.d1 - T.d0), 0, 1) * (T.n - 1), i = Math.min(T.n - 2, Math.floor(v)), t = v - i;
  let u = w / VOLTA; u = (u - Math.floor(u)) * LADOS; const k = Math.floor(u), f = u - k, q = b < 0 ? 0 : 1, m = b < 0 ? b + 1 : b;
  const linha = (j) => { const o = clamp(j, 0, T.n - 1) * LADOS, at = (z) => { const e = o + ((k + z) % LADOS + LADOS) % LADOS; return lerp(R[q * T.n * LADOS + e], R[(q + 1) * T.n * LADOS + e], m); }; return cat(at(-1), at(0), at(1), at(2), f); };
  return cat(linha(i - 1), linha(i), linha(i + 1), linha(i + 2), t) * 1e-5;
}
export const raioBraco = (b, d, w) => raio(RB, BRACO, b, d, w);
export const raioPerna = (b, d, w) => raio(RP, PERNA, b, d, w);
const eixo = (E) => (d, c) => { if (d <= E[0][0]) return E[0][c]; for (let i = 1; i < E.length; i++) if (d <= E[i][0]) return lerp(E[i - 1][c], E[i][c], smooth(E[i - 1][0], E[i][0], d)); return E[E.length - 1][c]; };
export const eixoBraco = eixo(EIXO_B), eixoPerna = eixo(EIXO_P);

// Anel de N+1 pontos na ordem de ring (geo.js): r(w) é o raio, (cx, y, cz) o meio, s o lado.
export function volta(N, s, cx, y, cz, r) {
  const o = new Float32Array((N + 1) * 3);
  for (let k = 0; k <= N; k++) { const a = Math.PI / 2 - VOLTA * k / N, c = Math.cos(a), e = Math.sin(a), q = r(Math.atan2(e * s, c)); o[k * 3] = cx + c * q; o[k * 3 + 1] = y; o[k * 3 + 2] = cz + e * q; }
  return o;
}

// ---------- mão ----------
let M = null;
// p: [x (frente), d (a partir do ombro), z (para fora)]; q: normal no mesmo referencial; w: [base dos dedos, ponta, luz].
export function mao() {
  if (M) return M;
  const p = abre(MAO.p, Int16Array), q = abre(MAO.q, Int8Array), w = abre(MAO.w, Uint8Array);
  M = { n: MAO.n, p: Float32Array.from(p, (v, i) => v * 1e-5 + (i % 3 === 1 ? 0.6 : 0)), q: Float32Array.from(q, (v) => v / 127), w: Float32Array.from(w, (v) => v / 255), i: abre(MAO.i, Uint16Array) };
  polegar(M); return M;
}
// A mão medida está espalmada, com o polegar aberto. Em repouso ele deita ao lado do indicador: gira em
// torno da base, da direção DE para a direção PARA, e a pele entre os dois acompanha.
const BASE = [0.028, 0.588, -0.006], DE = [0.048, 0.064, -0.050], PARA = [0.021, 0.082, -0.037];
function polegar(M) {
  const un = (a) => { const l = Math.hypot(...a); return a.map((x) => x / l); }, a = un(DE), b = un(PARA), dot = (x, y) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2];
  const e = un([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]), ang = Math.acos(dot(a, b));
  const gira = (v, t) => { const c = Math.cos(t), s = Math.sin(t), k = dot(e, v) * (1 - c); return [v[0] * c + (e[1] * v[2] - e[2] * v[1]) * s + e[0] * k, v[1] * c + (e[2] * v[0] - e[0] * v[2]) * s + e[1] * k, v[2] * c + (e[0] * v[1] - e[1] * v[0]) * s + e[2] * k]; };
  for (let i = 0; i < M.n; i++) {
    const v = [0, 1, 2].map((k) => M.p[i * 3 + k] - BASE[k]), s = dot(v, a), fora = Math.sqrt(Math.max(0, dot(v, v) - s * s));
    const t = ang * smooth(0.004, 0.040, s) * smooth(0.034, 0.019, fora) * (1 - M.w[i * 3]) * (1 - M.w[i * 3 + 1]); if (t <= 0) continue;
    const g = gira(v, t), n = gira([M.q[i * 3], M.q[i * 3 + 1], M.q[i * 3 + 2]], t);
    for (let k = 0; k < 3; k++) { M.p[i * 3 + k] = BASE[k] + g[k]; M.q[i * 3 + k] = n[k]; }
  }
}
// Põe a mão do lado s na malha g (geo.js), no referencial do braço caído. y0: altura do ombro; z0: eixo do braço;
// k: grossura; peso(f1, f2, d): lista de pesos; rect: pele ou luva; fita(p): textura de cada ponto, se mudar.
export function poeMao(g, s, y0, z0, k, peso, rect, { gordo = 0, mat, fita } = {}) {
  const H = mao(), v0 = g.P.length / 3, o = [0, 0, 0], n = [0, 0, 0]; g.gid++;
  for (let i = 0; i < H.n; i++) {
    const x = H.p[i * 3], d = H.p[i * 3 + 1], z = H.p[i * 3 + 2], nx = H.q[i * 3], nd = H.q[i * 3 + 1], nz = H.q[i * 3 + 2], e = gordo * smooth(CORTE, CORTE + 0.02, d), kk = lerp(1, k, smooth(CORTE, CORTE + 0.03, d));
    const a = g.vtx(x * kk + nx * e, y0 - d - nd * e, z0 + s * (z * kk + nz * e), fita ? fita(x, d, z, H.w[i * 3], H.w[i * 3 + 1]) : rect, 0.5, 0.5, peso(H.w[i * 3], H.w[i * 3 + 1], d), 0, H.w[i * 3 + 2], mat);
    g.HP.push(1, 0, 0, 0);
    // (a normal é a da base; g.xf gira o ponto, e a normal gira junto)
    n[0] = nx; n[1] = -nd; n[2] = nz * s;
    if (g.xf) { const b = [0, 0, 0]; g.xf(0, 0, 0, o); g.xf(n[0], n[1], n[2], b); for (let c = 0; c < 3; c++) n[c] = b[c] - o[c]; }
    g.N.set(a, [n[0], n[1], n[2], 1]);
  }
  for (let i = 0; i < H.i.length; i += 3) if (s > 0) g.I.push(v0 + H.i[i], v0 + H.i[i + 2], v0 + H.i[i + 1]); else g.I.push(v0 + H.i[i], v0 + H.i[i + 1], v0 + H.i[i + 2]);
}
export { faceNormals };

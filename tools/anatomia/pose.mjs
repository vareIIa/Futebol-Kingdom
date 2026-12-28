// Leva o corpo do MakeHuman para o repouso do jogo: perna reta no eixo do quadril, braço caído
// com o cotovelo reto e a palma para dentro. Cada membro sai no referencial do próprio eixo:
// [x (frente), d (do ombro ou do quadril para baixo), z (para fora)], sempre do lado direito.
import fs from 'node:fs'; import path from 'node:path';
import { PASTA } from './base.mjs';
let W = null; const pesos = () => W || (W = JSON.parse(fs.readFileSync(path.join(PASTA, 'weights.game_engine.json'), 'utf8')).weights);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = (a) => Math.hypot(...a), un = (a) => { const l = len(a) || 1; return a.map((x) => x / l); };
export const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
// Referencial de um osso: Y desce por ele, Z é o eixo da dobra (ou o lado de fora), X a frente.
const base = (dir, z) => { const y = un(dir), x = un(cr(y, un(z))).map((v) => -v), zz = un(cr(y, x)); return { x, y, z: zz }; };
const naBase = (B, o, p) => { const v = sub(p, o); return [dot(v, B.x), dot(v, B.y), dot(v, B.z)]; };
const gira = (p, a) => { const c = Math.cos(a), s = Math.sin(a); return [p[0] * c - p[2] * s, p[1], p[0] * s + p[2] * c]; };
export const ELB = 0.28, PULSO = 0.555, JOELHO = 0.44, TORNO = 0.88;

export function membros(C) {
  const { P, J, T } = C, w = pesos(), n = P.length / 3, pt = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  const de = (...n1) => { const m = new Float32Array(n); for (const k of n1) for (const [i, v] of w[k + '_r'] || w[k]) m[i] += v; return m; };
  // ---------- braço ----------
  const S = J['r-shoulder'], E = J['r-elbow'], H = J['r-hand'], K3 = J['r-finger-3-1'], K2 = J['r-finger-2-1'], K5 = J['r-finger-5-1'];
  const up = sub(E, S), fo = sub(H, E), ha = sub(K3, H), hin = cr(up, fo); // (a dobra leva o antebraço para a frente: eixo +z)
  const BU = base(up, hin), BF = base(fo, hin), pal = sub(K2, K5); // do mínimo para o indicador: a frente
  // Mão: x na direção do indicador, y pela mão.
  const hy = un(ha), hz = un(cr(hy, pal)), hx = un(cr(hz, hy)), BH = { x: hx, y: hy, z: hz };
  // Torção do antebraço: do referencial do cotovelo ao da mão.
  const px = [dot(BH.x, BF.x), 0, dot(BH.x, BF.z)], torce = Math.atan2(px[2], px[0]);
  const ku = ELB / len(up), kf = (PULSO - ELB) / len(fo);
  const mu = de('upperarm', 'clavicle', 'spine_03'), mf = de('lowerarm'), dedos = ['thumb', 'index', 'middle', 'ring', 'pinky'], mh = de('hand', ...dedos.flatMap((f) => [1, 2, 3].map((k) => `${f}_0${k}`)));
  const md = Object.fromEntries(dedos.map((f) => [f, [1, 2, 3].map((k) => de(`${f}_0${k}`))]));
  const arm = de('upperarm', 'lowerarm', 'hand', ...dedos.flatMap((f) => [1, 2, 3].map((k) => `${f}_0${k}`)));
  const kh = 1; // a mão guarda o tamanho dela
  const braco = (i) => {
    const p = pt(i), a = naBase(BU, S, p), f = naBase(BF, E, p), h = naBase(BH, H, p);
    const A = [a[0], a[1] * ku, a[2]], t = smooth(0.02, 0.95, f[1] / len(fo)), g = gira(f, -torce * t), F = [g[0], ELB + g[1] * kf, g[2]], M = [h[0] * kh, PULSO + h[1] * kh, h[2] * kh];
    let x = mu[i], y = mf[i], z = mh[i]; const s = x + y + z || 1; x /= s; y /= s; z /= s;
    return [0, 1, 2].map((c) => A[c] * x + F[c] * y + M[c] * z);
  };
  // ---------- perna ----------
  const Q = J['r-upper-leg'], N = J['r-knee'], O = J['r-ankle'], co = sub(N, Q), ca = sub(O, N), lado = [0, 0, 1];
  const BC = base(co, lado), BP = base(ca, lado), kc = JOELHO / len(co), kp = (TORNO - JOELHO) / len(ca), mc = de('thigh'), mp = de('calf'), mt = de('foot', 'ball'), mq = de('pelvis', 'spine_01');
  const perna = (i) => {
    const p = pt(i), a = naBase(BC, Q, p), b = naBase(BP, N, p), A = [a[0], a[1] * kc, a[2]], B = [b[0], JOELHO + b[1] * kp, b[2]];
    let x = mc[i] + mq[i], y = mp[i] + mt[i]; const s = x + y || 1; x /= s; y /= s; return [0, 1, 2].map((c) => A[c] * x + B[c] * y);
  };
  const leg = de('thigh', 'calf', 'foot', 'ball');
  const pega = (f, m, lim) => { const V = new Map(), I = []; const v = (i) => { if (!V.has(i)) V.set(i, f(i)); return V.get(i); }; for (const t of T) if (m[t[0]] + m[t[1]] + m[t[2]] > lim * 3) I.push([v(t[0]), v(t[1]), v(t[2]), t]); return I; };
  const junta = (j) => { const h = naBase(BH, H, j); return [h[0], PULSO + h[1], h[2]]; };
  return { junta, braco: pega(braco, arm, 0.25), perna: pega(perna, leg, 0.4), bracoDe: braco, arm, mh, md, torce, tronco: () => { const f = de('upperarm', 'lowerarm', 'hand', 'thigh'), g = new Float32Array(n); for (const k of ['upperarm', 'lowerarm', 'hand', 'thigh', 'calf']) for (const s of ['_l', '_r']) for (const [i, v] of w[k + s]) g[i] += v; const I = []; for (const t of T) if (g[t[0]] + g[t[1]] + g[t[2]] < 1.8) I.push(t.map(pt)); return I; } };
}
// Corte de uma lista de triângulos no plano [eixo = h]: segmentos no plano dos outros dois.
export function corte(I, eixo, h) {
  const [a, b] = [0, 1, 2].filter((k) => k !== eixo), o = [];
  for (const t of I) { const q = []; for (let k = 0; k < 3; k++) { const p = t[k], r = t[(k + 1) % 3], u = p[eixo] - h, v = r[eixo] - h; if ((u < 0) !== (v < 0)) { const m = u / (u - v); q.push([p[a] + (r[a] - p[a]) * m, p[b] + (r[b] - p[b]) * m]); } } if (q.length === 2) o.push(q); }
  return o;
}
// Do centro para fora, no ângulo w (0 frente, + para fora): o raio da superfície.
export function raio(S, cx, cz, w) {
  const dx = Math.cos(w), dz = Math.sin(w); let m = 0;
  for (const [p, q] of S) { const ex = q[0] - p[0], ez = q[1] - p[1], det = ex * dz - ez * dx; if (Math.abs(det) < 1e-12) continue; const ax = p[0] - cx, az = p[1] - cz, r = (ex * az - ez * ax) / det, u = (dx * az - dz * ax) / det; if (u >= -1e-6 && u <= 1 + 1e-6 && r > m) m = r; }
  return m;
}

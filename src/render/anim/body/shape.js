// Malha do jogador: uma geometria só, presa ao esqueleto (SkinnedMesh).
// Cada parte é um tubo de anéis (seções elípticas) ao longo de um osso, montado
// na pose de repouso do esqueleto (em pé, braços caídos), em metros, no
// referencial da raiz: x para a frente, y para cima, z para a direita.
//
// Sem frestas: tronco, cabeça e chuteira são superfícies fechadas; braço, perna,
// pescoço, mangas e calção começam DENTRO de outra superfície e terminam em
// barra com avesso (a barra dobra para dentro), então nenhum ângulo mostra o vazio.
// Nas juntas o peso passa por um osso auxiliar que gira uma fração do ângulo
// (joelho, cotovelo, ombro, quadril, tornozelo, cintura, pescoço): a dobra não
// achata nem quebra. Barra da camisa, mangas, costas e pernas do calção pegam
// peso dos ossos de tecido (cloth.js), que balançam com atraso.
//
// A cabeça (head.js), o cabelo e a barba (hair.js) são de cada jogador; o corpo
// repete entre os de mesmo porte e uniforme. São peças prontas (bodySteps,
// buildHeadPart) coladas numa geometria só por jogador (joinParts).
//
// Cada vértice leva também bodyFx = (classe, oclusão, pele, rugosidade):
//   classe 1 = camisa (a barra sobe por cima da coxa levantada), 2/3 = perna
//   esquerda/direita do calção (sai de dentro da outra coxa), 4/5 = panturrilha
//   esquerda/direita (encosta na própria coxa no joelho muito dobrado). O
//   empurrão é feito no sombreador de vértices (index.js), depois da pele.
//   oclusão: escurece dobras e cantos (axila, virilha, sob o queixo), o que dá
//   volume ao boneco também de longe.
//   pele: 1 = pele, 0 = tecido, -1 = nenhum dos dois (couro, cabelo).
// e, na malha de perto, headP: o que face.js desenha nele (w = 0: nada, é da
// textura; x é então a distância até a costura da manga).
import * as THREE from 'three';
import { R, uvOf } from './atlas.js';
import { BEARD, beardMask } from './face.js';
import { HEAD_X, HEAD_Y, baseGrid, deform, earMesh, gridIndex, headWeight, jawWeight, skullDist } from './head.js';
import { RISE, beardMesh, hairMesh, shape as shapeHair } from './hair.js';

export const BONES = ['body', 'waist', 'spine', 'neck', 'head',
  'clavL', 'clavR', 'shL', 'shR', 'elhL', 'elhR', 'elL', 'elR',
  'hiphL', 'hiphR', 'hipL', 'hipR', 'knhL', 'knhR', 'knL', 'knR', 'anhL', 'anhR', 'anL', 'anR',
  'hem', 'slvL', 'slvR', 'shoL', 'shoR', 'dltL', 'dltR', 'jaw', 'bck',
  'haL', 'haR', 'fgL', 'fgR', 'ftL', 'ftR'];
const BI = Object.fromEntries(BONES.map((n, i) => [n, i]));
const sb = (n, s) => BI[n + (s < 0 ? 'L' : 'R')];

// Eixo da malha do braço (z): 3,5 cm para dentro da junta do ombro de rig.js
// (0,27), para os ombros não ficarem largos demais. Os ossos que a pele do
// braço usa (index.js) têm o pivô aqui, e não na junta: o braço gira em torno
// do próprio eixo e não orbita ao abrir.
export const ARM_Z = 0.222;
// A malha é modelada com o braço aberto neste ângulo (rad) e presa ao esqueleto
// nessa pose (index.js): fica a meio caminho entre o braço caído e o braço para o
// alto, então o ombro deforma metade para cada lado e a axila existe de verdade.
export const BIND_A = 0.85;
// Mão articulada (gestures/reach.js): pulso, base dos dedos e meio dos dedos, a
// partir do ombro (d, como em ARM); os dedos dobram para a palma em duas juntas.
export const WRIST_D = 0.555, KNUCKLE_D = 0.652, FTIP_D = 0.685;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

// ---------- perfis ----------
// keys: [[t, valores...]] com t crescente; devolve os valores em t (Catmull-Rom).
function prof(keys, t, out = []) {
  const n = keys.length;
  if (t <= keys[0][0]) { for (let j = 1; j < keys[0].length; j++) out[j - 1] = keys[0][j]; return out; }
  if (t >= keys[n - 1][0]) { for (let j = 1; j < keys[n - 1].length; j++) out[j - 1] = keys[n - 1][j]; return out; }
  let i = 0;
  while (keys[i + 1][0] < t) i++;
  const k0 = keys[Math.max(0, i - 1)], k1 = keys[i], k2 = keys[i + 1], k3 = keys[Math.min(n - 1, i + 2)];
  const h = k2[0] - k1[0], s = (t - k1[0]) / h, s2 = s * s, s3 = s2 * s;
  const h00 = 2 * s3 - 3 * s2 + 1, h10 = s3 - 2 * s2 + s, h01 = -2 * s3 + 3 * s2, h11 = s3 - s2;
  for (let j = 1; j < k1.length; j++) {
    const m1 = (k2[j] - k0[j]) / (k2[0] - k0[0] || 1) * h, m2 = (k3[j] - k1[j]) / (k3[0] - k1[0] || 1) * h;
    out[j - 1] = h00 * k1[j] + h10 * m1 + h01 * k2[j] + h11 * m2;
  }
  return out;
}

// ---------- pesos ----------
// Lista plana [osso, peso, osso, peso...].
function blend(w1, w2, t) {
  if (t <= 0) return w1;
  if (t >= 1) return w2;
  const m = new Map();
  for (let i = 0; i < w1.length; i += 2) m.set(w1[i], (m.get(w1[i]) || 0) + w1[i + 1] * (1 - t));
  for (let i = 0; i < w2.length; i += 2) m.set(w2[i], (m.get(w2[i]) || 0) + w2[i + 1] * t);
  const o = [];
  for (const [b, w] of m) if (w > 1e-5) o.push(b, w);
  return o;
}
// Pesos ao longo de um osso: [[d, lista], ...], misturando os vizinhos.
function chain(keys, d) {
  if (d <= keys[0][0]) return keys[0][1];
  for (let i = 0; i < keys.length - 1; i++) {
    if (d <= keys[i + 1][0]) return blend(keys[i][1], keys[i + 1][1], smooth(keys[i][0], keys[i + 1][0], d));
  }
  return keys[keys.length - 1][1];
}
// Passa a fração f do peso do osso a para o osso b (tecido).
function move(w, a, b, f) {
  if (f <= 0) return w;
  const o = w.slice();
  for (let i = 0; i < o.length; i += 2) if (o[i] === a) { const x = o[i + 1] * f; o[i + 1] -= x; o.push(b, x); }
  return o;
}

// ---------- construtor ----------
// Pele e rugosidade por região da textura (as pernas dizem as suas, por anel).
const MAT = new Map([[R.skin, [1, 0.55]], [R.head, [1, 0.52]], [R.hair, [-1, 0.66]], [R.boot, [-1, 0.36]], [R.sole, [-1, 0.6]], [R.glove, [0, 0.8]]]);
const CLOTH = [0, 0.84];
class Geo {
  constructor() { this.P = []; this.UV = []; this.SI = []; this.SW = []; this.FX = []; this.I = []; this.G = []; this.gid = 0; this._uv = [0, 0]; this.xf = null; this.N = new Map(); this.HP = []; this.T = []; this._p = [0, 0, 0]; }
  // xf: leva o ponto do braço caído (onde pesos e oclusão são calculados) para a pose da malha.
  vtx(x, y, z, rect, u, v, w, cls, ao, mat = MAT.get(rect) || CLOTH) {
    const n = this.P.length / 3;
    if (this.xf) { this.xf(x, y, z, this._p); this.P.push(this._p[0], this._p[1], this._p[2]); } else this.P.push(x, y, z);
    if (rect === R.skin) uvOf(rect, 0.5, 0.5, this._uv, 0); else uvOf(rect, u, v, this._uv, 0);
    this.UV.push(this._uv[0], this._uv[1]);
    const arr = [];
    for (let i = 0; i < w.length; i += 2) arr.push([w[i], w[i + 1]]);
    arr.sort((a, b) => b[1] - a[1]);
    let tot = 0;
    for (let i = 0; i < Math.min(4, arr.length); i++) tot += arr[i][1];
    for (let i = 0; i < 4; i++) {
      if (i < arr.length && tot > 0) { this.SI.push(arr[i][0]); this.SW.push(arr[i][1] / tot); } else { this.SI.push(0); this.SW.push(i === 0 ? 1 : 0); }
    }
    this.FX.push(cls, ao, mat[0], mat[1]);
    this.G.push(this.gid);
    return n;
  }
  // rings: [{ p: Float32Array (N+1)*3, us?, v, rect, w: lista ou (k, u, x, y, z) => lista, brk?,
  //           cls?: número ou (x, y, z) => número, ao?: número ou (x, y, z, k) => número,
  //           mat?: [pele, rugosidade], seam?: (x, y, z) => distância até a costura (< 0 some),
  //           tuck?: passa por baixo da outra peça depois da costura,
  //           nrm?: (x, y, z, o) => peso da normal dada em o (0 = fica a da malha) }]
  // keep(a, b, c, d): opcional, diz se o quadrilátero entre dois anéis fica (peças abertas).
  tube(rings, N, keep) {
    this.gid++;
    const t0 = this.I.length, v0 = this.P.length / 3;
    let prev = -1;
    for (const r of rings) {
      const base = this.P.length / 3;
      for (let k = 0; k <= N; k++) {
        const u = r.us ? r.us[k] : k / N, x = r.p[k * 3], y = r.p[k * 3 + 1], z = r.p[k * 3 + 2];
        const w = typeof r.w === 'function' ? r.w(k, u, x, y, z) : r.w;
        const cls = typeof r.cls === 'function' ? r.cls(x, y, z) : (r.cls || 0);
        const ao = typeof r.ao === 'function' ? r.ao(x, y, z, k) : (r.ao ?? 1);
        const i = this.vtx(x, y, z, r.rect, u, r.vs ? r.vs[k] : r.v, w, cls, ao, r.mat);
        const d = r.seam ? r.seam(x, y, z) : 1; this.HP.push(d, r.tuck ? 1 : 0, r.seam ? smooth(1.32, 1.42, y) : 0, 0); // (z: força da linha do ponto; na axila ela some na dobra)
        if (r.tuck && d < 0) this.T.push(i, Math.min(0.003, -d * 0.5));
        if (r.nrm) { const o = [0, 0, 0, 0]; o[3] = r.nrm(x, y, z, o); if (o[3] > 0) this.N.set(i, o); }
      }
      if (prev >= 0 && !r.brk) {
        for (let k = 0; k < N; k++) {
          const a = prev + k, b = prev + k + 1, c = base + k, d = base + k + 1;
          if (!keep || keep(a, b, c, d)) this.I.push(a, b, c, b, d, c);
        }
      }
      prev = base;
    }
    // Garante as normais para fora: volume com sinal em relação ao centro da peça.
    const P = this.P, n1 = this.P.length / 3;
    let cx = 0, cy = 0, cz = 0;
    for (let i = v0; i < n1; i++) { cx += P[i * 3]; cy += P[i * 3 + 1]; cz += P[i * 3 + 2]; }
    const nv = Math.max(1, n1 - v0); cx /= nv; cy /= nv; cz /= nv;
    let vol = 0;
    for (let i = t0; i < this.I.length; i += 3) {
      const a = this.I[i] * 3, b = this.I[i + 1] * 3, c = this.I[i + 2] * 3;
      const ax = P[a] - cx, ay = P[a + 1] - cy, az = P[a + 2] - cz;
      const bx = P[b] - cx, by = P[b + 1] - cy, bz = P[b + 2] - cz;
      const qx = P[c] - cx, qy = P[c + 1] - cy, qz = P[c + 2] - cz;
      vol += ax * (by * qz - bz * qy) - ay * (bx * qz - bz * qx) + az * (bx * qy - by * qx);
    }
    if (vol < 0) for (let i = t0; i < this.I.length; i += 3) { const t = this.I[i + 1]; this.I[i + 1] = this.I[i + 2]; this.I[i + 2] = t; }
  }
  part() {
    const P = this.P, nrm = new Float32Array(P.length);
    faceNormals(P, this.I, nrm);
    // Costuras e polos (vértices repetidos na mesma posição da mesma peça): normal média.
    const map = new Map();
    for (let i = 0; i < P.length / 3; i++) {
      const key = this.G[i] + ':' + Math.round(P[i * 3] * 1e4) + ',' + Math.round(P[i * 3 + 1] * 1e4) + ',' + Math.round(P[i * 3 + 2] * 1e4);
      let l = map.get(key);
      if (!l) map.set(key, (l = []));
      l.push(i);
    }
    for (const l of map.values()) {
      if (l.length < 2) continue;
      let x = 0, y = 0, z = 0;
      for (const i of l) { x += nrm[i * 3]; y += nrm[i * 3 + 1]; z += nrm[i * 3 + 2]; }
      const m = Math.hypot(x, y, z) || 1;
      for (const i of l) { nrm[i * 3] = x / m; nrm[i * 3 + 1] = y / m; nrm[i * 3 + 2] = z / m; }
    }
    for (const [i, o] of this.N) {
      const j = i * 3, x = lerp(nrm[j], o[0], o[3]), y = lerp(nrm[j + 1], o[1], o[3]), z = lerp(nrm[j + 2], o[2], o[3]), m = Math.hypot(x, y, z) || 1;
      nrm[j] = x / m; nrm[j + 1] = y / m; nrm[j + 2] = z / m;
    }
    return { P: new Float32Array(P), N: nrm, UV: new Float32Array(this.UV), SI: new Uint8Array(this.SI), SW: new Float32Array(this.SW), FX: new Float32Array(this.FX), HP: new Float32Array(this.HP), I: new Uint32Array(this.I) };
  }
}
function faceNormals(P, I, N) {
  for (let i = 0; i < I.length; i += 3) {
    const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const t of [a, b, c]) { N[t] += x; N[t + 1] += y; N[t + 2] += z; }
  }
  for (let i = 0; i < N.length; i += 3) { const m = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= m; N[i + 1] /= m; N[i + 2] /= m; }
}
// Cola as peças numa geometria. near: leva headP (o sombreador de longe não usa).
export function joinParts(parts, near) {
  let n = 0, m = 0; for (const p of parts) { n += p.P.length / 3; m += p.I.length; }
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), UV = new Float32Array(n * 2), SI = new Uint8Array(n * 4), SW = new Float32Array(n * 4), FX = new Float32Array(n * 4), HP = near ? new Float32Array(n * 4) : null, I = n > 65535 ? new Uint32Array(m) : new Uint16Array(m);
  let v = 0, k = 0;
  for (const p of parts) {
    P.set(p.P, v * 3); N.set(p.N, v * 3); UV.set(p.UV, v * 2); SI.set(p.SI, v * 4); SW.set(p.SW, v * 4); FX.set(p.FX, v * 4); if (near && p.HP) HP.set(p.HP, v * 4);
    for (let i = 0; i < p.I.length; i++) I[k + i] = p.I[i] + v;
    v += p.P.length / 3; k += p.I.length;
  }
  const geo = new THREE.BufferGeometry(), at = (name, a, c) => geo.setAttribute(name, new THREE.BufferAttribute(a, c));
  at('position', P, 3); at('normal', N, 3); at('uv', UV, 2); at('skinIndex', SI, 4); at('skinWeight', SW, 4); at('bodyFx', FX, 4); if (near) at('headP', HP, 4);
  geo.setIndex(new THREE.BufferAttribute(I, 1));
  return geo;
}

// Anel de N+1 pontos (o último repete o primeiro, para a costura da textura).
// c: centro; X: eixo "frente"; Z: eixo "direita"; meios-eixos por quadrante;
// n: expoente da superelipse (2 = elipse, maior = mais quadrado).
// a0: ângulo do primeiro ponto (o ângulo decresce com k; u = k/N).
function ring(N, c, X, Z, rxF, rxB, rzR, rzL, n = 2, a0 = Math.PI / 2) {
  const o = new Float32Array((N + 1) * 3), e = 2 / n;
  for (let k = 0; k <= N; k++) {
    const a = a0 - 2 * Math.PI * k / N, ca = Math.cos(a), sa = Math.sin(a);
    const fx = Math.sign(ca) * Math.pow(Math.abs(ca), e) * (ca >= 0 ? rxF : rxB);
    const fz = Math.sign(sa) * Math.pow(Math.abs(sa), e) * (sa >= 0 ? rzR : rzL);
    o[k * 3] = c[0] + X[0] * fx + Z[0] * fz;
    o[k * 3 + 1] = c[1] + X[1] * fx + Z[1] * fz;
    o[k * 3 + 2] = c[2] + X[2] * fx + Z[2] * fz;
  }
  return o;
}
const AX = [1, 0, 0], AY = [0, 1, 0], AZ = [0, 0, 1], AZn = [0, 0, -1];
const ang = (N, k, a0 = Math.PI / 2) => a0 - 2 * Math.PI * k / N;
const range = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
const g1 = (v, s) => Math.exp(-(v / s) * (v / s));

// ---------- medidas ----------
// Tronco (camisa): y, frente, costas, meia largura, deslocamento x, expoente.
export const TORSO = [
  [0.900, 0.130, 0.135, 0.190, 0.000, 2.2],
  [0.950, 0.123, 0.127, 0.182, 0.000, 2.2],
  [1.000, 0.117, 0.119, 0.172, 0.000, 2.2],
  [1.060, 0.112, 0.112, 0.162, 0.000, 2.2],
  [1.140, 0.117, 0.110, 0.168, 0.002, 2.3],
  [1.230, 0.128, 0.110, 0.182, 0.004, 2.4],
  [1.320, 0.134, 0.112, 0.193, 0.004, 2.5],
  [1.400, 0.126, 0.116, 0.200, 0.000, 2.5],
  [1.450, 0.108, 0.108, 0.191, -0.005, 2.4],
  [1.490, 0.088, 0.094, 0.162, -0.010, 2.3],
  [1.522, 0.072, 0.078, 0.122, -0.012, 2.1],
  [1.545, 0.063, 0.067, 0.084, -0.010, 2.0],
];
// Calção (tronco): y, frente, costas, meia largura.
const TRUNK = [
  [0.775, 0.0004, 0.0004, 0.0004],
  [0.780, 0.030, 0.035, 0.035],
  [0.792, 0.070, 0.085, 0.075],
  [0.810, 0.092, 0.104, 0.115],
  [0.840, 0.102, 0.111, 0.155],
  [0.880, 0.105, 0.113, 0.172],
  [0.920, 0.106, 0.113, 0.170],
  [0.980, 0.104, 0.112, 0.160],
  [1.040, 0.100, 0.104, 0.145],
];
// Perna (pele e meião), a partir do quadril: d, frente, trás, lado de fora, lado de dentro, x, deslocamento para fora.
const LEG = [
  [0.03, 0.074, 0.078, 0.074, 0.070, 0.000, 0.008],
  [0.10, 0.082, 0.084, 0.080, 0.078, 0.003, 0.006],
  [0.16, 0.090, 0.088, 0.084, 0.082, 0.005, 0.003],
  [0.22, 0.086, 0.082, 0.078, 0.080, 0.006, 0.001],
  [0.29, 0.078, 0.071, 0.069, 0.074, 0.006, -0.002],
  [0.36, 0.067, 0.060, 0.058, 0.066, 0.004, -0.004],
  [0.41, 0.057, 0.052, 0.050, 0.057, 0.004, -0.003],
  [0.44, 0.054, 0.046, 0.046, 0.048, 0.006, 0.000],
  [0.48, 0.046, 0.050, 0.045, 0.046, 0.002, 0.000],
  [0.53, 0.047, 0.060, 0.052, 0.054, -0.004, 0.000],
  [0.60, 0.050, 0.067, 0.052, 0.057, -0.006, 0.000],
  [0.68, 0.046, 0.056, 0.046, 0.048, -0.004, 0.000],
  [0.76, 0.038, 0.042, 0.037, 0.039, -0.002, 0.000],
  [0.83, 0.034, 0.034, 0.033, 0.034, 0.000, 0.000],
  [0.88, 0.036, 0.040, 0.035, 0.035, 0.002, 0.000],
  [0.90, 0.037, 0.040, 0.035, 0.035, 0.004, 0.000],
];
// Perna do calção: d, raio frente/trás, raio lado.
const SHORTS = [
  [0.02, 0.096, 0.090],
  [0.10, 0.101, 0.096],
  [0.18, 0.103, 0.099],
  [0.255, 0.104, 0.100],
];
// Braço (pele), a partir do ombro: d, frente, trás, fora, dentro. Bíceps e
// tríceps cheios até a barra da manga (o braço fino perto da manga parecia de criança).
const ARM = [
  [0.02, 0.047, 0.047, 0.048, 0.045],
  [0.10, 0.052, 0.050, 0.052, 0.047],
  [0.16, 0.054, 0.050, 0.051, 0.047],
  [0.22, 0.047, 0.046, 0.047, 0.044],
  [0.27, 0.041, 0.045, 0.045, 0.043],
  [0.32, 0.046, 0.045, 0.049, 0.045],
  [0.40, 0.041, 0.039, 0.047, 0.040],
  [0.50, 0.031, 0.030, 0.036, 0.032],
  [0.545, 0.024, 0.024, 0.031, 0.027],
];
// Mão (luva fechada do nível simples): d, frente, trás, dorso (fora), palma (dentro), x do centro, z do centro (para a palma).
const HAND = [
  [0.545, 0.021, 0.021, 0.028, 0.024, 0.000, 0.000],
  [0.56, 0.030, 0.026, 0.014, 0.016, 0.003, 0.000],
  [0.60, 0.042, 0.038, 0.014, 0.017, 0.005, 0.001],
  [0.64, 0.044, 0.040, 0.012, 0.014, 0.006, 0.002],
  [0.68, 0.040, 0.036, 0.011, 0.012, 0.010, 0.004],
  [0.712, 0.033, 0.030, 0.010, 0.010, 0.013, 0.006],
  [0.728, 0.022, 0.020, 0.008, 0.008, 0.015, 0.007],
  [0.736, 0.0003, 0.0003, 0.0003, 0.0003, 0.016, 0.007],
];
// Palma do nível cheio (os dedos saem dela): termina arredondada nos nós dos dedos.
const PALM = [
  [0.545, 0.021, 0.021, 0.028, 0.024, 0.000, 0.000],
  [0.56, 0.030, 0.026, 0.014, 0.016, 0.003, 0.000],
  [0.60, 0.042, 0.038, 0.015, 0.017, 0.005, 0.001],
  [0.64, 0.044, 0.040, 0.013, 0.015, 0.006, 0.002],
  [0.66, 0.043, 0.039, 0.012, 0.014, 0.008, 0.003],
  [0.672, 0.036, 0.032, 0.010, 0.011, 0.009, 0.0035],
  [0.680, 0.020, 0.018, 0.006, 0.007, 0.009, 0.0035],
  [0.683, 0.0003, 0.0003, 0.0003, 0.0003, 0.009, 0.0035],
];
// Dedos: x da base (frente → trás), raio, comprimento.
const FINGERS = [[0.034, 0.0088, 0.071], [0.015, 0.0093, 0.079], [-0.004, 0.0088, 0.074], [-0.021, 0.0077, 0.06]];
// Manga a partir do ombro: d, raio frente/trás, raio lado. O alto do ombro é a
// união suave dela com o tronco (shoulder, abaixo).
const SLEEVE = [
  [0.000, 0.050, 0.042],
  [0.030, 0.055, 0.047],
  [0.060, 0.058, 0.051],
  [0.110, 0.061, 0.056],
  [0.150, 0.065, 0.061],
];
const LONG = [
  [0.000, 0.050, 0.042],
  [0.030, 0.055, 0.047],
  [0.080, 0.059, 0.053],
  [0.18, 0.060, 0.057],
  [0.25, 0.054, 0.053],
  [0.285, 0.053, 0.054],
  [0.33, 0.055, 0.056],
  [0.43, 0.050, 0.053],
  [0.515, 0.042, 0.045],
];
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
const SKIN = [1, 0.55], SOCK = [0, 0.88];
// Pesos ao longo da perna (pele, meião e calça usam os mesmos).
const legWeights = (s) => {
  const body = BI.body, hip = sb('hip', s), hiph = sb('hiph', s), knh = sb('knh', s), kn = sb('kn', s), anh = sb('anh', s), an = sb('an', s);
  return (d) => chain([[0.02, [body, 0.5, hiph, 0.5]], [0.1, [hiph, 0.3, hip, 0.7]], [0.16, [hip, 1]], [0.38, [hip, 1]], [0.44, [knh, 1]], [0.5, [kn, 1]], [0.8, [kn, 1]], [0.86, [anh, 1]], [0.895, [an, 1]]], d);
};
// Chuteira, ao longo do pé (referencial do tornozelo): x, topo, base, meia largura, desvio para dentro.
const BOOT = [
  [-0.060, 0.020, -0.026, 0.006, 0.000],
  [-0.058, 0.030, -0.029, 0.026, 0.000],
  [-0.050, 0.040, -0.031, 0.035, 0.000],
  [-0.030, 0.045, -0.033, 0.039, 0.000],
  [0.010, 0.044, -0.033, 0.040, 0.000],
  [0.050, 0.034, -0.033, 0.042, 0.002],
  [0.090, 0.018, -0.033, 0.046, 0.004],
  [0.130, 0.004, -0.033, 0.047, 0.006],
  [0.160, -0.004, -0.033, 0.042, 0.008],
  [0.182, -0.010, -0.032, 0.032, 0.010],
  [0.194, -0.016, -0.031, 0.019, 0.011],
  [0.198, -0.021, -0.030, 0.006, 0.011],
];

// ---------- ombro ----------
// Camisa e manga são dois tubos, mas uma superfície só: os vértices perto da
// cava são encostados na união suave de tronco, trapézio e manga, a normal sai
// dessa união e os pesos dependem do LUGAR, não da peça. Os dois lados da costura
// andam juntos em qualquer ângulo do braço. De perto a manga acaba na costura
// (edge) e o tronco segue um dedo por baixo dela; de longe a peça que está do lado
// errado afunda alguns milímetros.
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const CA = Math.cos(BIND_A), SA = Math.sin(BIND_A);
const turn = (N, k) => Math.PI / 2 - 2 * Math.PI * k / N;
function shoulder(hs, wX, wT, wA, K, near, b) {
  const Y = (y) => (y > 1.03 ? 1.03 + (y - 1.03) * hs : y), yOf = (y0) => (y0 > 1.03 ? 1.03 + (y0 - 1.03) / hs : y0), sy = Y(1.49);
  const v = [], q = [], a0 = [-0.014, Y(1.516), 0.066 * wT], a1 = [-0.004, Y(1.466), 0.172], tr0 = 0.037 * (1 + 0.22 * b), tr1 = 0.035 * (1 + 0.10 * b);
  // O deltoide nasce mais baixo e mais para dentro que o eixo do braço: a linha do
  // ombro desce do pescoço até ele sem degrau, e só depois a manga abre.
  const drop = (d) => 0.036 * (1 - smooth(0.02, 0.15, d));
  const back = (x, y, z) => {
    const yy = yOf(y);
    prof(TORSO, Math.min(yy, 1.545), v);
    const rx = (x > v[3] ? v[0] : v[1]) * wX, rz = v[2] * wT, k = Math.pow(Math.pow(Math.abs(x - v[3]) / rx, v[4]) + Math.pow(z / rz, v[4]), 1 / v[4]);
    // (Perto da gola a parede é quase deitada: a distância na horizontal conta menos.)
    let d = (k - 1) * Math.min(rx, rz) * lerp(1, 0.45, smooth(1.45, 1.5, yy));
    if (yy > 1.545) d = Math.max(d, yy - 1.545);
    const dx = a1[0] - a0[0], dy = a1[1] - a0[1], dz = a1[2] - a0[2], t = clamp(((x - a0[0]) * dx + (y - a0[1]) * dy + (z - a0[2]) * dz) / (dx * dx + dy * dy + dz * dz), 0, 1);
    return smin(d, Math.hypot(x - a0[0] - dx * t, y - a0[1] - dy * t, z - a0[2] - dz * t) - lerp(tr0, tr1, t), 0.03);
  };
  // d ao longo do braço e distância até a manga.
  const along = (y, z) => (sy - y) * CA + (z - ARM_Z) * SA;
  const slv = (x, y, z) => {
    const d = along(y, z), l = (y - sy) * SA + (z - ARM_Z) * CA + drop(d);
    prof(K, Math.max(0, d), q);
    // (Contínua em d = 0: os pesos saem daqui, e um salto serrilha a costura.)
    const rf = q[0] * wA, rs = q[1] * wA, r = (rf + rs) / 2;
    return (Math.hypot(x / rf, l / rs, (Math.min(0, d) * 1.1) / r) - 1) * r;
  };
  const U = (x, y, z) => { z = Math.abs(z); return smin(back(x, y, z), slv(x, y, z), 0.036); };
  const e = 0.001, n = [0, 0, 0];
  const grad = (x, y, z) => { const d = U(x, y, z); n[0] = U(x + e, y, z) - d; n[1] = U(x, y + e, z) - d; n[2] = U(x, y, z + e) - d; const l = Math.hypot(n[0], n[1], n[2]) || 1; n[0] /= l; n[1] /= l; n[2] /= l; return d * e / l; };
  const spine = BI.spine, tilt = (0.055 + 0.17 * (wT - 1)) / 0.135;
  // A cava é um plano, do alto do ombro à axila.
  const seam = (sg) => (x, y, z) => sg * (Math.abs(z) - 0.146 - tilt * (1.52 - yOf(y))) / Math.hypot(1, tilt);
  return {
    sy, drop,
    // Distância até a costura: positiva do lado da manga (sg 1) ou do tronco (sg -1).
    seam,
    // Ponto do braço caído → pose da malha.
    open: (s) => (x, y, z, o) => { const dy = y - sy, dz = (z - ARM_Z * s) * s; o[0] = x; o[1] = sy + dy * CA + dz * SA; o[2] = s * (ARM_Z - dy * SA + dz * CA); return o; },
    // Vértice do tronco: sobe até a união e, do lado da manga, some por baixo dela.
    fit(p, i) {
      const x0 = p[i], y0 = p[i + 1], z0 = p[i + 2];
      if (yOf(y0) < 1.24 || Math.abs(z0) < 0.05) return;
      for (let it = 0; it < 4; it++) { const d = grad(p[i], p[i + 1], p[i + 2]); if (d > -2e-4) break; const m = Math.min(0.01, -d); for (let c = 0; c < 3; c++) p[i + c] += n[c] * m; }
      if (near) return;
      const az = Math.abs(z0), own = 0.004 * smooth(0, 0.012, back(x0, y0, az) - slv(x0, y0, az));
      if (own > 0) for (let c = 0; c < 3; c++) p[i + c] -= n[c] * own;
    },
    // Ponto da manga em d (ao longo) e a (em volta), já na pose da malha. Antes do
    // ombro (d < 0) o tubo entra no tronco e o que sobra para fora acompanha o trapézio.
    point(a, s, d, ins, o, i) {
      const sink = Math.min(0, d) * 0.6 - drop(d), cy = sy - d * CA + sink * SA, cz = ARM_Z + d * SA + sink * CA;
      prof(K, Math.max(0, d), q);
      const rf = q[0] * wA - ins, rs = q[1] * wA - ins, ux = Math.cos(a) * rf, ul = Math.sin(a) * rs * s, r0 = Math.hypot(ux, ul), dx = ux / r0, dy = (ul / r0) * SA, dz = (ul / r0) * CA;
      let r = r0;
      if (d < 0.11 && !ins) {
        for (let it = 0; it < 5; it++) { const f = U(dx * r, cy + dy * r, cz + dz * r); if (Math.abs(f) < 1e-4) break; r = clamp(r - f, d < 0 ? r0 * 0.2 : r0 * 0.96, r0 + (near ? 0.045 : 0.02)); }
        const x = dx * r, y = cy + dy * r, z = cz + dz * r;
        if (!near) r -= 0.004 * smooth(0, 0.012, slv(x, y, z) - back(x, y, z));
      }
      o[i] = dx * r; o[i + 1] = cy + dy * r; o[i + 2] = s * (cz + dz * r);
    },
    // Anel da manga; d: um valor, ou um por ponto.
    ring(N, s, d, ins) {
      const o = new Float32Array((N + 1) * 3);
      for (let k = 0; k <= N; k++) this.point(turn(N, k), s, d.length ? d[k] : d, ins, o, k * 3);
      return o;
    },
    // d em que cada ponto do anel chega à cava: a manga acaba ali, com um vértice em cima
    // da costura, e a borda fica lisa mesmo com o braço torcendo o pano.
    edge(N, s) {
      const p = [0, 0, 0], f = (k, d) => { this.point(turn(N, k), s, d, 0, p, 0); return seam(1)(p[0], p[1], p[2]); };
      return Array.from({ length: N + 1 }, (_, k) => {
        let a = -0.09, b = 0.078, fa = f(k, a), fb = f(k, b), m = a;
        if (fa >= 0) return a;
        for (let it = 0; it < 7; it++) { m = (a * fb - b * fa) / (fb - fa); const v = f(k, m); if (Math.abs(v) < 1e-4) break; if (v < 0) { a = m; fa = v; fb /= 2; } else { b = m; fb = v; fa /= 2; } }
        return m;
      });
    },
    normal(x, y, z, o) { grad(x, y, z); o[0] = n[0]; o[1] = n[1]; o[2] = n[2]; },
    // Clavícula, deltoide e braço entram aos poucos do pescoço para fora; da axila
    // para baixo, quem está mais perto da manga vai com ela.
    weights(x, y, z) {
      const s = z < 0 ? -1 : 1, az = Math.abs(z), t = along(y, az);
      if (t < -0.115) return [spine, 1];
      const m = smooth(-0.075, 0.045, back(x, y, az) - slv(x, y, az)), clav = sb('clav', s), dlt = sb('dlt', s), sh = sb('sh', s);
      return chain([[-0.105, [spine, 1]], [-0.05, [spine, 0.35, clav, 0.65]], [0.0, [clav, 0.35, dlt, 0.65]], [0.045, [dlt, 0.85, sh, 0.15]], [0.095, [sh, 1]]], Math.min(t, lerp(-0.11, 0.09, m)));
    },
  };
}

// ---------- montagem ----------
// Corpo do pescoço para baixo. L: { lod, fine (vitrine: malha mais fechada), hs (altura do tronco), W (largura do
// tronco), b (porte, -1 magro a 1 forte: braço, perna, pescoço e trapézio), gk,
// long (manga longa), low (meia baixa), wrist, tape ('pulso' | 'dedos'), gloves
// (luva de frio), suit (agasalho) }. Sai aos pedaços, para caber na folga dos quadros.
export function* bodySteps(L) {
  const g = new Geo(), lod = L.lod | 0, K = (far, fine) => (lod ? far : L.fine ? fine : Math.round(fine * 0.74)), hs = L.hs || 1, W = L.W || 1, b = L.b || 0;
  const Y = (y) => (y > 1.03 ? 1.03 + (y - 1.03) * hs : y);
  const wT = 1 + (W - 1), wX = 1 + (W - 1) * 0.6, wA = 1 + 0.17 * b, wL = 1 + 0.12 * b, wN = 1 + 0.10 * b;
  const tmp = [];
  const body = BI.body, waist = BI.waist, spine = BI.spine;
  const longS = L.gk || L.long || L.suit, SH = shoulder(hs, wX, wT, wA, longS ? LONG : SLEEVE, !lod, b);

  // ---- camisa (tronco) ----
  {
    const N = K(14, 48), yTop = 1.545, yBot = 0.9;
    const tr = (y, inset) => {
      const v = prof(TORSO, y, tmp);
      const p = ring(N, [v[3], Y(y), 0], AX, AZ, Math.max(0.01, v[0] * wX - inset), Math.max(0.01, v[1] * wX - inset), Math.max(0.01, v[2] * wT - inset), Math.max(0.01, v[2] * wT - inset), v[4]);
      for (let i = 0; i < p.length; i += 3) {
        // Peitoral: dois volumes baixos que o pano cobre; embaixo deles a camisa cai reta.
        const az = Math.abs(p[i + 2]) / wT;
        if (p[i] > 0) p[i] += (0.0105 * (1 + 0.6 * b) * g1(y - 1.385, 0.062) * g1(az - 0.074, 0.058) + 0.004 * g1(y - 1.27, 0.05) * g1(az, 0.11)) * smooth(0, 0.05, p[i]) * (inset ? 0 : 1);
        else if (!inset) p[i] -= 0.006 * W * g1(y - 1.40, 0.06) * g1(az - 0.085, 0.045) * smooth(0, -0.05, p[i]); // escápulas
        SH.fit(p, i);
      }
      return p;
    };
    const yOf = (y0) => (y0 > 1.03 ? 1.03 + (y0 - 1.03) / hs : y0);
    const wTorso = (k, u, x, y0, z) => {
      const y = yOf(y0);
      let w = chain([[0.99, [body, 1]], [1.03, [waist, 1]], [1.09, [waist, 0.5, spine, 0.5]], [1.15, [spine, 1]]], y);
      if (y > 1.24 && Math.abs(z) > 0.05) w = SH.weights(x, y0, z);
      // Barra: a frente (e um pouco atrás) sobe junto com a coxa.
      const lift = smooth(1.0, 0.9, y) * (x > 0 ? 0.32 * smooth(0.02, 0.1, x) : 0.18 * smooth(-0.02, -0.1, x));
      if (lift > 0) {
        const r = clamp(0.5 + z / 0.12, 0, 1);
        w = blend(w, [BI.hiphL, 1 - r, BI.hiphR, r], lift);
      }
      w = move(w, body, BI.hem, smooth(1.06, 0.9, y) * 0.85);
      // Costas (número): um painel que atrasa um pouco em relação à coluna.
      const bk = smooth(-0.04, -0.095, x) * smooth(1.05, 1.15, y) * smooth(1.44, 1.32, y) * 0.55;
      if (bk > 0) w = move(w, spine, BI.bck, bk);
      return w;
    };
    const clsT = (x, y0) => (yOf(y0) < 1.16 ? 1 : 0);
    const aoT = (x, y0, z) => {
      const y = yOf(y0), az = Math.abs(z) / wT;
      return 1 - 0.28 * g1(az - 0.185, 0.03) * g1(y - 1.36, 0.06) * smooth(0.05, -0.04, x + 0.02)
        - 0.1 * smooth(0.98, 0.9, y) - 0.06 * g1(y - 1.07, 0.05) * smooth(0.12, 0.17, az);
    };
    // A estampa segue a altura do pano, não a do anel: a listra não entorta no ombro.
    const heights = (p) => Array.from({ length: N + 1 }, (_, k) => (yOf(p[k * 3 + 1]) - yBot) / (yTop - yBot));
    const rings = [];
    rings.push({ p: tr(0.925, 0.007), v: 0.3, rect: R.inner, w: wTorso, cls: clsT, ao: 0.55 });
    rings.push({ p: tr(yBot, 0.006), v: 0, rect: R.inner, w: wTorso, cls: clsT, ao: 0.65 });
    rings.push({ p: tr(yBot, 0.006), v: 0, rect: R.torso, w: wTorso, brk: true, cls: clsT, ao: aoT });
        const nT = (x, y0, z, o) => { const k = smooth(1.25, 1.33, yOf(y0)) * smooth(0.04, 0.09, Math.abs(z)); if (k > 0) SH.normal(x, y0, z, o); return k; };
    const ys = lod ? [...range(yBot, 1.42, 8), 1.46, 1.49, 1.515, yTop] : [...range(yBot, 1.25, K(0, 14)), ...range(1.25, 1.45, K(0, 14)).slice(1), ...range(1.45, yTop, K(0, 22)).slice(1)]; // (o alto do ombro é quase deitado: anéis juntos)
    for (const [i, y] of ys.entries()) { if (i % 12 === 11) yield; const p = tr(y, 0); rings.push({ p, vs: heights(p), rect: R.torso, w: wTorso, cls: clsT, ao: aoT, nrm: nT, seam: SH.seam(-1), tuck: !lod }); }
    // Gola: sobe um pouco e dobra para dentro do pescoço.
    const col = (y, rx, rz, cx = -0.01) => ring(N, [cx, Y(y), 0], AX, AZ, rx * wN, rx * wN, rz * wN, rz * wN);
    rings.push({ p: tr(yTop, 0), v: 0, rect: R.trim, w: [spine, 1], brk: true });
    if (L.suit) for (const [y, rx, rz] of [[1.572, 0.064, 0.069], [1.600, 0.062, 0.064], [1.604, 0.059, 0.061]]) rings.push({ p: col(y, rx, rz, -0.012), v: 0.6, rect: R.trim, w: [spine, 1] }); // gola alta
    else rings.push({ p: col(1.563, 0.061, 0.068), v: 0.6, rect: R.trim, w: [spine, 1] });
    rings.push({ p: col(1.556, 0.046, 0.051), v: 1, rect: R.trim, w: [spine, 1], ao: 0.7 });
    g.tube(rings, N);
  }
  yield;

  // ---- braços ----
  for (const s of [-1, 1]) {
    const N = K(10, 28), sh = SH.sy, az = ARM_Z * s, open = SH.open(s), P0 = [0, 0, 0];
    const shB = sb('sh', s), elh = sb('elh', s), el = sb('el', s), slv = sb('slv', s);
    const ha = sb('ha', s), fg = sb('fg', s), ft = sb('ft', s);
    // Do ombro até a barra da manga valem os pesos do lugar (os mesmos da camisa): o
    // que está dentro da manga anda junto com ela.
    const wArm = (d) => d < 0.1 ? (k, u, x, y, z) => { open(x, y, z, P0); return SH.weights(P0[0], P0[1], P0[2]); } : chain([[0.235, [shB, 1]], [0.28, [elh, 1]], [0.325, [el, 1]], [0.53, [el, 1]], [0.572, [ha, 1]],
      ...(lod ? [[0.645, [ha, 1]], [0.675, [fg, 1]]] : [])], d);
    const wSleeve = (d) => (k, u, x, y, z) => move(d < 0.1 ? SH.weights(x, y, z) : wArm(d), shB, slv, smooth(0.05, 0.15, d) * 0.7);
    const armRing = (d, rxF, rxB, rzO, rzI, cx = 0, cz = 0, n = 2) => ring(N, [cx, sh - d, az + s * cz], AX, AZ, rxF * wA, rxB * wA, (s > 0 ? rzO : rzI) * wA, (s > 0 ? rzI : rzO) * wA, n);
    const inner = (z) => clamp(-(z - az) * s / 0.05, 0, 1);
    const len = longS ? 0.515 : 0.15, bend = (a, b) => [...range(a, 0.35, K(0, 6)), ...range(0.35, 0.21, K(0, 10)).slice(1), ...range(0.21, b, K(0, 5)).slice(1)]; // anéis juntos no cotovelo
    // Manga (com a barra dobrada para dentro).
    {
      const rings = [], sr = (d, ins) => SH.ring(N, s, d, ins), vOf = (d) => (d - len) / (-0.09 - len);
      // Mais escuro no lado de dentro (contra o tronco) e no fundo da axila.
      const aoS = (d) => (x, y, z) => { const l = ((y - sh) * SA + (Math.abs(z) - ARM_Z) * CA) / 0.05; return 1 - 0.24 * clamp(-l, 0, 1) * smooth(0.25, 0.0, d); };
      const nS = (x, y, z, o) => { const k = 1 - smooth(0.07, 0.11, (sh - y) * CA + (Math.abs(z) - ARM_Z) * SA); if (k > 0) SH.normal(x, y, z, o); return k; };
      rings.push({ p: sr(len - 0.016, 0.006), v: 0.5, rect: R.inner, w: wSleeve(len - 0.016), ao: 0.5 });
      rings.push({ p: sr(len, 0.005), v: 0, rect: R.inner, w: wSleeve(len), ao: 0.6 });
      rings.push({ p: sr(len, 0.005), v: 0, rect: s < 0 ? R.sleeveL : R.sleeveR, w: wSleeve(len), brk: true, ao: aoS(len) });
      const ds = [...(longS && !lod ? bend(len, 0.08) : range(len, 0.08, longS ? 7 : K(2, 5))), ...(lod ? range(0.08, -0.09, 4).slice(1) : [])];
      for (const d of ds) rings.push({ p: sr(d, 0), v: vOf(d), rect: s < 0 ? R.sleeveL : R.sleeveR, w: wSleeve(d), ao: aoS(d), nrm: nS });
      if (!lod) {
        const E = SH.edge(N, s), M = K(0, 16);
        for (let j = 1; j <= M; j++) {
          const D = E.map((e) => lerp(0.08, e, j / M));
          rings.push({ p: sr(D, 0), vs: D.map(vOf), rect: s < 0 ? R.sleeveL : R.sleeveR, w: (k, ...a) => wSleeve(D[k])(k, ...a), ao: (x, y, z, k) => aoS(D[k])(x, y, z), nrm: nS, seam: SH.seam(1) });
        }
      }
      g.tube(rings, N);
    }
    g.xf = open; // daqui em diante as peças são descritas com o braço caído
    const aoA = (d) => (x, y, z) => 1 - 0.22 * inner(z) * smooth(0.3, 0.12, d);
    // Braço de pele (o goleiro só mostra as luvas: o braço fica dentro da manga).
    if (!L.gk) {
      const rings = [], hr = L.gloves ? R.band : R.skin, hk = L.gloves ? 1.08 : 1;
      const hand = lod ? HAND : PALM, tip = hand[hand.length - 1][0];
      const dsH = range(tip, 0.545, K(3, 8)), dsA = longS ? [0.52, 0.49, 0.46] : (lod ? range(0.545, 0.09, 5) : bend(0.545, 0.09)).slice(1); // dentro da manga não há pele a mostrar
      for (const d of dsH) { const v = prof(hand, d, tmp); rings.push({ p: armRing(d, v[0] * hk, v[1] * hk, v[2] * hk, v[3] * hk, v[4], -v[5]), v: 0.5, rect: hr, w: wArm(d) }); }
      for (const d of dsA) { const v = prof(ARM, d, tmp); rings.push({ p: armRing(d, v[0], v[1], v[2], v[3], 0, -SH.drop(d)), v: 0.5, rect: R.skin, w: wArm(d), ao: aoA(d) }); }
      g.tube(rings, N);
      if (!lod) fingers(g, s, sh, az, wA, hk, hr, [ha, fg, ft], L.tape === 'dedos' && s < 0);
      // Munhequeira (direita), esparadrapo no pulso (esquerdo) e punho da luva de frio.
      const cuffs = [];
      if (L.wrist && s > 0) cuffs.push([0.475, 0.535, 0.0042, R.wrist]);
      if (L.tape === 'pulso' && s < 0) cuffs.push([0.505, 0.540, 0.0016, R.tape]);
      if (L.gloves) cuffs.push([0.505, 0.556, 0.0040, R.band]);
      for (const [d0, d1, h, rect] of cuffs) {
        const r = [];
        for (const [d, k] of [[d1, 0], [d1 - 0.002, 0.8], [(d0 + d1) / 2, 1], [d0 + 0.002, 0.8], [d0, 0]]) { const v = prof(ARM, d, tmp), e = h * k - 0.0006; r.push({ p: armRing(d, v[0] + e, v[1] + e, v[2] + e, v[3] + e), v: (d1 - d) / (d1 - d0), rect, w: wArm(d) }); }
        g.tube(r, N);
      }
    } else {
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
    {
      const NT = K(4, 7), tr = [], k = L.gk ? 1.26 : 1;
      const TH = [[0.667, 0.0003, 0.046, 0.021], [0.662, 0.0075, 0.045, 0.02], [0.645, 0.0095, 0.041, 0.019], [0.62, 0.0108, 0.035, 0.016], [0.595, 0.0122, 0.029, 0.012], [0.572, 0.0125, 0.022, 0.008]];
      for (const [d, r, cx, cz] of lod ? [TH[0], TH[2], TH[5]] : TH) {
        const dd = L.gk ? 0.5 + (d - 0.5) * 1.08 : d;
        tr.push({ p: ring(NT, [cx * k, sh - dd, az - s * cz * k], AX, AZ, r * k * wA, r * k * wA, r * k * 0.85 * wA, r * k * 0.85 * wA), v: 0.3, rect: L.gk ? R.glove : L.gloves ? R.band : R.skin, w: wArm(Math.min(dd, 0.64)) });
      }
      g.tube(tr, NT);
    }
    g.xf = null;
    yield;
  }

  // ---- calção ----
  {
    const N = K(12, 28), rings = [];
    for (const y of range(0.775, 1.04, K(4, 12))) {
      const v = prof(TRUNK, y, tmp);
      rings.push({ p: ring(N, [0, y, 0], AX, AZ, v[0] * wX, v[1] * wX, v[2] * wL, v[2] * wL, 2.2), v: (y - 0.775) / 0.265, rect: R.trunk, w: [body, 1], ao: 1 - 0.35 * smooth(0.83, 0.785, y) });
    }
    g.tube(rings, N);
  }
  yield;
  if (!L.suit) for (const s of [-1, 1]) {
    const N = K(10, 18), hip = sb('hip', s), hiph = sb('hiph', s), sho = sb('sho', s), rect = s < 0 ? R.shortsL : R.shortsR;
    const wS = (d) => move(chain([[0.02, [body, 0.5, hiph, 0.5]], [0.1, [hiph, 0.3, hip, 0.7]], [0.16, [hip, 1]]], d), hip, sho, smooth(0.08, 0.255, d) * 0.9);
    const sr = (d, ins) => { const v = prof(SHORTS, d, tmp); return ring(N, [0.003, 0.93 - d, s * 0.104], AX, AZ, (v[0] - ins) * wL, (v[0] - ins) * wL, (v[1] - ins) * wL, (v[1] - ins) * wL); };
    const cls = s < 0 ? 2 : 3;
    const aoS = (d) => (x, y, z) => 1 - 0.22 * clamp(-(z - s * 0.104) * s / 0.09, 0, 1) * smooth(0.2, 0.02, d);
    const rings = [];
    // Forro: fecha contra a coxa lá dentro; sem ele, a perna erguida mostra o campo pela boca do calção.
    rings.push({ p: sr(0.14, 0.046), v: 0.95, rect: R.innerS, w: wS(0.14), cls, ao: 0.22 });
    rings.push({ p: sr(0.225, 0.009), v: 0.5, rect: R.innerS, w: wS(0.225), cls, ao: 0.45 });
    rings.push({ p: sr(0.255, 0.006), v: 0, rect: R.innerS, w: wS(0.255), cls, ao: 0.6 });
    rings.push({ p: sr(0.255, 0.006), v: 0, rect, w: wS(0.255), brk: true, cls, ao: aoS(0.255) });
    for (const d of range(0.255, 0.02, K(4, 10))) rings.push({ p: sr(d, 0), v: (0.255 - d) / 0.235, rect, w: wS(d), cls, ao: aoS(d) });
    g.tube(rings, N);
    yield;
  }

  // ---- pernas (pele + meião com caneleira) ----
  if (!L.suit) for (const s of [-1, 1]) {
    const N = K(8, 16);
    const rect = s < 0 ? R.legL : R.legR;
    const wLeg = legWeights(s);
    const rings = [], dn = L.low ? 0.17 : 0; // meia baixa: a dobra desce para a canela
    // Anéis extras na dobra do meião (a borda fica nítida, como tecido dobrado).
    const ds = range(0.9, 0.275, K(7, 28)).concat(0.245, 0.2); // (dentro do calção a coxa afina: nada a furar o pano)
    const top = 0.4905 + dn;
    for (const d of lod ? [0.493, 0.534] : [0.488, 0.4905, 0.496, 0.529, 0.537]) ds.push(d + dn);
    ds.sort((a, b) => b - a);
    const cls = s < 0 ? 4 : 5;
    for (const d of ds) {
      const v = prof(LEG, d, tmp);
      const cuff = 0.0038 * smooth(0.489, 0.497, d - dn) * smooth(0.538, 0.528, d - dn);          // dobra do meião
      const guard = 0.0048 * smooth(0.545 + dn * 0.9, 0.585 + dn * 0.8, d) * smooth(0.765, 0.715, d);          // caneleira
      const k = (d < 0.8 ? wL : 1) * lerp(0.70, 1, smooth(0.20, 0.272, d));
      const rO = (v[2] + cuff + guard * 0.3) * k, rI = (v[3] + cuff + guard * 0.3) * k;
      const cx = v[4], cz = s * (0.1 + v[5]);
      const aoL = (x, y, z) => {
        const inn = clamp(-(z - cz) * s / 0.07, 0, 1), back = clamp(-(x - cx) / 0.05, 0, 1);
        return 1 - 0.24 * inn * smooth(0.22, 0.03, d) - 0.18 * back * g1(d - 0.45, 0.04) - 0.12 * smooth(0.5, 0.488, d - dn) * smooth(0.47, 0.486, d - dn);
      };
      rings.push({ p: ring(N, [cx, 0.93 - d, cz], AX, AZ, (v[0] + cuff + guard) * k, (v[1] + cuff) * k, s > 0 ? rO : rI, s > 0 ? rI : rO, 2 + 0.3 * guard / 0.0048), v: 1 - d / 0.9, rect, mat: d > top ? SOCK : SKIN, w: wLeg(d), cls: d > 0.47 && d < 0.86 ? cls : 0, ao: aoL });
    }
    g.tube(rings, N);
    yield;
  }

  // ---- calça do agasalho ----
  if (L.suit) for (const s of [-1, 1]) {
    const N = K(9, 20), wPant = legWeights(s), cls = (d) => (d < 0.3 ? (s < 0 ? 2 : 3) : d > 0.47 && d < 0.8 ? (s < 0 ? 4 : 5) : 0), rings = [];
    const pr = (d, ins) => { const v = prof(PANTS, d, tmp); return ring(N, [v[2], 0.93 - d, s * lerp(0.104, 0.1, smooth(0.1, 0.4, d))], AX, AZ, (v[0] - ins) * wL, (v[0] - ins) * wL, (v[1] - ins) * wL, (v[1] - ins) * wL); };
    rings.push({ p: pr(0.835, 0.008), v: 0, rect: R.innerS, w: wPant(0.835), ao: 0.5 });
    rings.push({ p: pr(0.858, 0.004), v: 0.02, rect: s < 0 ? R.legL : R.legR, w: wPant(0.858), brk: true, cls: 0 });
    for (const d of range(0.856, 0.02, K(9, 34))) rings.push({ p: pr(d, 0), v: 1 - d / 0.9, rect: s < 0 ? R.legL : R.legR, mat: CLOTH, w: wPant(d), cls: cls(d), ao: (x, y, z) => 1 - 0.24 * clamp(-(z - s * 0.1) * s / 0.09, 0, 1) * smooth(0.25, 0.02, d) });
    g.tube(rings, N);
    yield;
  }

  // ---- chuteiras ----
  for (const s of [-1, 1]) {
    const an = sb('an', s), N = K(8, 16), base = [0, 0.05, 0.1 * s];
    const P = (x, y, z) => [base[0] + x, base[1] + y, base[2] + z];
    // Cabedal: seção (y, z) ao longo de x, do calcanhar à ponta.
    const rings = [];
    const xs = range(-0.06, 0.198, K(6, 22));
    rings.push({ p: ring(N, P(-0.0605, -0.003, 0), AY, AZn, 0.001, 0.001, 0.001, 0.001), v: 0, rect: R.boot, w: [an, 1] });
    for (const x of xs) {
      const v = prof(BOOT, x, tmp), yc = (v[0] + v[1]) / 2, hy = (v[0] - v[1]) / 2, cz = -s * v[3];
      rings.push({ p: ring(N, P(x, yc, cz), AY, AZn, hy, hy, v[2], v[2], 2.6), v: (x + 0.06) / 0.258, rect: R.boot, w: [an, 1], ao: (xx, y) => 1 - 0.15 * smooth(0.06, 0.03, y) });
    }
    g.tube(rings, N);
    // Solado: placa achatada um pouco maior que o cabedal.
    const sr = [];
    sr.push({ p: ring(N, P(-0.0615, -0.034, 0), AY, AZn, 0.001, 0.001, 0.001, 0.001), v: 0, rect: R.sole, w: [an, 1] });
    for (const x of range(-0.061, 0.199, K(4, 16))) {
      const v = prof(BOOT, Math.min(0.196, Math.max(-0.056, x)), tmp), cz = -s * v[3];
      const hw = Math.max(0.004, v[2] + 0.003) * (x > 0.19 ? 0.6 : 1);
      sr.push({ p: ring(N, P(x, -0.0335, cz), AY, AZn, 0.0035, 0.0035, hw, hw, 5), v: (x + 0.061) / 0.26, rect: R.sole, w: [an, 1] });
    }
    sr.push({ p: ring(N, P(0.2, -0.0335, -s * 0.011), AY, AZn, 0.001, 0.001, 0.001, 0.001), v: 1, rect: R.sole, w: [an, 1] });
    g.tube(sr, N);
    // Travas: seis na frente, quatro no calcanhar; a ponta encosta em -0,045 (fundo da caixa de contato).
    if (!lod) {
      const studs = [[0.165, 0.02], [0.165, -0.026], [0.125, 0.03], [0.125, -0.03], [0.085, 0.026], [0.085, -0.024], [-0.012, 0.022], [-0.012, -0.022], [-0.042, 0.02], [-0.042, -0.02]];
      for (const [x, z] of studs) {
        const zz = z - s * 0.004, NS = 6;
        g.tube([
          { p: ring(NS, P(x, -0.045, zz), AX, AZ, 0.0005, 0.0005, 0.0005, 0.0005), v: 0.5, rect: R.sole, w: [an, 1] },
          { p: ring(NS, P(x, -0.045, zz), AX, AZ, 0.0042, 0.0042, 0.0042, 0.0042), v: 0.5, rect: R.sole, w: [an, 1] },
          { p: ring(NS, P(x, -0.0355, zz), AX, AZ, 0.0066, 0.0066, 0.0066, 0.0066), v: 0.5, rect: R.sole, w: [an, 1] },
        ], NS);
      }
    }
    yield;
  }

  return g.part();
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

// ---------- cabeça de cada um ----------
// Em dois passos: headTemplate monta tudo que não depende das medidas do rosto
// (grade, orelhas, cabelo, barba, faixa: textura, pesos, triângulos) e shapeHead
// escreve posição e normal para um rosto. Arrastar um controle refaz só o segundo.
// look: o que makeLook (index.js) devolve. q: 1 vitrine, 0,5 perto, 0 longe.
export function headTemplate(look, q) {
  const near = q > 0.4, G = q > 0.9 ? baseGrid(144, 144) : near ? baseGrid(52, 56) : baseGrid(12, 14), nG = G.P.length / 3;
  const ears = [-1, 1].map((s) => earMesh({}, s, look.ears, !near)), parts = [hairMesh(look.hairStyle, look.seed, q), beardMesh(look.beardStyle, look.seed, q)];
  if (look.band) parts.push(headband(look.bandLift, near));
  const nE = ears[0].P.length / 3; let n = nG + 2 * nE, m = 0, free = 0; const Ig = gridIndex(G);
  for (const M of parts) { n += M.P.length / 3; free += M.P.length; m += M.I.length; }
  m += Ig.length + ears[0].I.length * 2;
  const T = { q, near, G, Ig, nG, nE, n, UV: new Float32Array(n * 2), SI: new Uint8Array(n * 4), SW: new Float32Array(n * 4), FX: new Float32Array(n * 4), HP: new Float32Array(n * 4), I: new Uint32Array(m),
    free: new Float32Array(free), freeN: new Float32Array(free), F: {}, D: new Float32Array(nG * 3), N: new Float32Array(nG * 3), rise: null };
  const head = BI.head, neck = BI.neck, spine = BI.spine, jaw = BI.jaw, uv = [0, 0]; let v = 0, k = 0;
  const w = (i, a, wa, b = 0, wb = 0, c = 0, wc = 0) => { const j = i * 4; T.SI[j] = a; T.SW[j] = wa; T.SI[j + 1] = b; T.SW[j + 1] = wb; T.SI[j + 2] = c; T.SW[j + 2] = wc; };
  const fx = (i, ao, skin, rough) => { const j = i * 4; T.FX[j + 1] = ao; T.FX[j + 2] = skin; T.FX[j + 3] = rough; };
  const at = (i, rect, a, b) => { uvOf(rect, a, b, uv, 0); T.UV[i * 2] = uv[0]; T.UV[i * 2 + 1] = uv[1]; };
  const tri = (I) => { for (let i = 0; i < I.length; i++) T.I[k++] = I[i] + v; };
  // Rosto e pescoço.
  tri(Ig);
  for (let i = 0; i < nG; i++) {
    const x = G.P[i * 3], y = G.P[i * 3 + 1], z = G.P[i * 3 + 2], t = headWeight(x, y), j = jawWeight(x, y, z);
    if (t >= 1) w(i, head, 1 - j, jaw, j); else if (t > 0.5) w(i, neck, 2 - 2 * t, head, (2 * t - 1) * (1 - j), jaw, (2 * t - 1) * j); else w(i, spine, 1 - 2 * t, neck, 2 * t);
    at(i, R.head, (i % G.W) / G.N, 1 - G.T[Math.floor(i / G.W)]);
    // Sob o queixo e junto da gola a luz chega menos.
    fx(i, 1 - 0.38 * smooth(-0.108, -0.122, y) * smooth(0.075, 0.03, x) * smooth(-0.01, 0.02, x) - 0.30 * smooth(-0.125, -0.150, y), 1, 0.52);
    T.HP[i * 4] = x; T.HP[i * 4 + 1] = y; T.HP[i * 4 + 2] = z; T.HP[i * 4 + 3] = 1;
  }
  v = nG;
  const bl = BEARD[look.beardStyle][1];
  if (bl) { T.rise = new Float32Array(nG); for (let i = 0; i < nG; i++) { const a = beardMask(look.beardStyle, G.P[i * 3], G.P[i * 3 + 1], G.P[i * 3 + 2]); T.rise[i] = a > 0.02 ? bl * RISE * a : 0; } }
  for (const E of ears) {
    tri(E.I); T.HP.set(E.HP, v * 4);
    for (let i = 0; i < nE; i++) { w(v + i, head, 1); at(v + i, R.skin, 0.5, 0.5); fx(v + i, 1 - 0.45 * E.HP[i * 4], 1, 0.55); }
    v += nE;
  }
  T.ears = ears.map((E) => E.I); T.v1 = v;
  for (const M of parts) {
    const c = M.P.length / 3, o = (v - T.v1) * 3; tri(M.I); T.HP.set(M.HP, v * 4); T.free.set(M.P, o); T.freeN.set(M.N, o);
    for (let i = 0; i < c; i++) {
      // Cabelo comprido: a ponta segue mais o tronco que a cabeça.
      const t = M.UV ? 0 : 0.7 * smooth(-0.09, -0.21, M.P[i * 3 + 1]);
      w(v + i, head, 1 - t, spine, t); fx(v + i, 1, M.UV ? 0 : -1, M.UV ? 0.88 : 0.66);
      if (M.UV) at(v + i, R.band, M.UV[i * 2], M.UV[i * 2 + 1]);
      else if (M.HU.length) at(v + i, R.head, M.HU[i * 2], 1 - M.HU[i * 2 + 1]);
      else at(v + i, R.hair, 0.1 + 0.8 * M.HP[i * 4 + 2], clamp(M.HP[i * 4 + 1], 0, 1));
    }
    v += c;
  }
  return T;
}

// Posição e normal da cabeça T para o rosto de look, a partir do vértice at.
export function shapeHead(T, look, P, N, at = 0) {
  const { G, D, nG } = T, w = look.faceW, Yc = 1.03 + (HEAD_Y - 1.03) * look.hs, n = nG * 3, Ng = T.N;
  deform(G, w, D);
  const normals = () => {
    Ng.fill(0); faceNormals(D, T.Ig, Ng);
    // Costura da nuca e moleira: normal média.
    const W = G.W, avg = (a, b) => { for (let c = 0; c < 3; c++) Ng[a + c] = Ng[b + c] = (Ng[a + c] + Ng[b + c]) / 2; };
    for (let j = 1; j < G.R; j++) avg(j * W * 3, (j * W + G.N) * 3);
    let x = 0, y = 0, z = 0; for (let q = 0; q < W; q++) { x += Ng[q * 3]; y += Ng[q * 3 + 1]; z += Ng[q * 3 + 2]; }
    const m = Math.hypot(x, y, z) || 1; for (let q = 0; q < W; q++) { Ng[q * 3] = x / m; Ng[q * 3 + 1] = y / m; Ng[q * 3 + 2] = z / m; }
  };
  normals();
  // Barba fechada: a própria pele sobe, sem casca separada e sem borda.
  if (T.rise) { for (let i = 0; i < nG; i++) { const h = T.rise[i]; if (h) { D[i * 3] += Ng[i * 3] * h; D[i * 3 + 1] += Ng[i * 3 + 1] * h; D[i * 3 + 2] += Ng[i * 3 + 2] * h; } } normals(); }
  let o = at * 3;
  const place = (S) => { for (let i = 0; i < S.length; i += 3, o += 3) { P[o] = S[i] + HEAD_X; P[o + 1] = S[i + 1] + Yc; P[o + 2] = S[i + 2]; } };
  N.set(Ng, o); place(D);
  for (const s of [-1, 1]) {
    const E = earMesh(w, s, look.ears, !T.near), nE = new Float32Array(E.P.length), W = T.near ? 27 : 9; faceNormals(E.P, E.I, nE);
    for (let i = 0; i < T.nE; i += W) { const a = i * 3, b = (i + W - 1) * 3; for (let c = 0; c < 3; c++) nE[a + c] = nE[b + c] = (nE[a + c] + nE[b + c]) / 2; }
    N.set(nE, o); place(E.P);
  }
  if (T.free.length) { N.set(T.freeN, o); place(shapeHair(T.free, w, T.q > 0.9 ? T.F : null)); }
}
export function buildHeadPart(look, q) {
  const T = headTemplate(look, q), P = new Float32Array(T.n * 3), N = new Float32Array(T.n * 3);
  shapeHead(T, look, P, N);
  return { P, N, UV: T.UV, SI: T.SI, SW: T.SW, FX: T.FX, HP: T.HP, I: T.I };
}

// Faixa na cabeça: tira elástica em volta do crânio, por cima do cabelo.
function headband(lift, near) {
  const NS = near ? 64 : 14, P = [], HP = [], UV = [], I = [], n = [0, 0, 0], K = [[-0.0095, 0.0006], [-0.0085, 0.0026], [0, 0.0032], [0.0085, 0.0026], [0.0095, 0.0006]];
  for (const [j, [dy, h]] of K.entries()) for (let k = 0; k <= NS; k++) {
    const a = (k / NS) * 2 * Math.PI, y = 0.044 + 0.022 * Math.cos(a) + dy, dx = Math.cos(a), dz = Math.sin(a);
    let r = 0.08; for (let i = 0; i < 6; i++) r -= skullDist(-0.012 + dx * r, y, dz * r, n);
    r += h + lift * smooth(0.95, 0.2, dx);
    P.push(-0.012 + dx * r, y, dz * r); HP.push(1, 0, 0, 0); UV.push(k / NS, j / 4);
  }
  for (let j = 0; j < K.length - 1; j++) for (let k = 0; k < NS; k++) { const a = j * (NS + 1) + k, b = a + 1, c = a + NS + 1, d = c + 1; I.push(a, c, b, b, c, d); }
  const N = new Float32Array(P.length); faceNormals(P, I, N);
  return { P, N, HP, UV, I };
}

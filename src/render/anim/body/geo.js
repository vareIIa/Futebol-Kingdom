// Peças do boneco (shape.js): o que todas usam. Ossos e pesos, perfis ao longo de um
// osso, o construtor de tubos com avesso e a colagem das peças numa geometria só.
import * as THREE from 'three';
import { R, uvOf } from './atlas.js';

export const BONES = ['body', 'waist', 'lomb', 'meio', 'spine', 'neck', 'head',
  'clavL', 'clavR', 'shL', 'shR', 'elhL', 'elhR', 'elL', 'elR',
  'hiphL', 'hiphR', 'hipL', 'hipR', 'knhL', 'knhR', 'knL', 'knR', 'anhL', 'anhR', 'anL', 'anR',
  'hem', 'slvL', 'slvR', 'shoL', 'shoR', 'dltL', 'dltR', 'jaw', 'bck',
  'haL', 'haR', 'fgL', 'fgR', 'ftL', 'ftR', 'cnL', 'cnR'];
export const BI = Object.fromEntries(BONES.map((n, i) => [n, i]));
export const sb = (n, s) => BI[n + (s < 0 ? 'L' : 'R')];

// Eixo da malha do braço (z): 5 cm para dentro da junta do ombro de rig.js
// (JUNTA_Z). Os ossos que a pele do braço usa (index.js) têm o pivô aqui, e não na
// junta: o braço gira em torno do próprio eixo e não orbita ao abrir. De braço a
// braço dá uns 52 cm com a camisa, o de um jogador de 1,82 m.
export const ARM_Z = 0.197, JUNTA_Z = ARM_Z + 0.048;
export const CABECA = 1.06; // tamanho da cabeça desenhada: o osso cresce a partir da nuca (a malha e as medidas dela ficam em 1)
// A malha é modelada com o braço aberto neste ângulo (rad) e presa ao esqueleto
// nessa pose (index.js): fica a meio caminho entre o braço caído e o braço para o
// alto, então o ombro deforma metade para cada lado e a axila existe de verdade.
export const BIND_A = 0.85;
// Mão articulada (gestures/reach.js): pulso, base dos dedos e meio dos dedos, a
// partir do ombro (d, como em ARM); os dedos dobram para a palma em duas juntas.
export const WRIST_D = 0.555, KNUCKLE_D = 0.660, FTIP_D = 0.694;

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;

// ---------- alturas ----------
// As peças do tronco são escritas em alturas de molde (h). Do peito para cima o corpo de
// verdade fica DESCE metros abaixo do molde: o ombro na altura certa e o pescoço à mostra.
// altura(hs): Y leva do molde ao corpo (hs: tronco esticado, só acima da cintura) e yOf volta.
const DESCE = 0.028, C0 = 1.06, C1 = 1.46;
export const baixa = (h) => h - DESCE * smooth(C0, C1, h);
export const OMBRO_Y = baixa(1.49) - 1.03; // a junta do ombro, a partir da base da coluna
export function altura(hs) {
  return {
    Y: (h) => (h > 1.03 ? 1.03 + (baixa(h) - 1.03) * hs : h),
    yOf: (y) => {
      if (y <= 1.03) return y;
      const b = 1.03 + (y - 1.03) / hs; if (b >= C1 - DESCE) return b + DESCE; if (b <= C0) return b;
      let h = b; for (let i = 0; i < 4; i++) h = b + DESCE * smooth(C0, C1, h); return h;
    },
  };
}

// ---------- perfis ----------
// keys: [[t, valores...]] com t crescente; devolve os valores em t (Catmull-Rom).
export function prof(keys, t, out = []) {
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
export function blend(w1, w2, t) {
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
export function chain(keys, d) {
  if (d <= keys[0][0]) return keys[0][1];
  for (let i = 0; i < keys.length - 1; i++) {
    if (d <= keys[i + 1][0]) return blend(keys[i][1], keys[i + 1][1], smooth(keys[i][0], keys[i + 1][0], d));
  }
  return keys[keys.length - 1][1];
}
// Passa a fração f do peso do osso a para o osso b (tecido).
export function move(w, a, b, f) {
  if (f <= 0) return w;
  const o = w.slice();
  for (let i = 0; i < o.length; i += 2) if (o[i] === a) { const x = o[i + 1] * f; o[i + 1] -= x; o.push(b, x); }
  return o;
}

// ---------- construtor ----------
// Pele e rugosidade por região da textura (as pernas dizem as suas, por anel).
const MAT = new Map([[R.skin, [1, 0.55]], [R.head, [1, 0.52]], [R.hair, [-1, 0.66]], [R.glove, [0, 0.8]]]);
export const CLOTH = [0, 0.84];
export class Geo {
  constructor() { this.P = []; this.UV = []; this.SI = []; this.SW = []; this.FX = []; this.I = []; this.G = []; this.gid = 0; this._uv = [0, 0]; this.xf = null; this.N = new Map(); this.HP = []; this.PN = []; this.T = []; this._p = [0, 0, 0]; }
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
    this.FX.push(cls, ao, mat[0], mat[1]); this.PN.push(0, 0, 0, 0);
    this.G.push(this.gid);
    return n;
  }
  // rings: [{ p: Float32Array (N+1)*3, us?, v, rect, w: lista ou (k, u, x, y, z) => lista, brk?,
  //           cls?: número ou (x, y, z) => número, ao?: número ou (x, y, z, k) => número,
  //           mat?: [pele, rugosidade], seam?: (x, y, z) => distância até a costura (< 0 some),
  //           tuck?: passa por baixo da outra peça depois da costura,
  //           ut?: u da pintura em cada ponto, quando ela não segue o anel por igual,
  //           pn?: (u, x, y, z) => ponto na grade do tecido solto (pecas.js),
  //           fundo?: número ou (x, y, z) => número: quanto (m) a peça recua só na profundidade,
  //           para quem está por baixo de outra não aparecer por uma sobra de milímetros,
  //           nrm?: (x, y, z, o) => peso da normal dada em o (0 = fica a da malha) }]
  // keep(a, b, c, d): opcional, diz se o quadrilátero entre dois anéis fica (peças abertas).
  // centro: opcional, ponto por trás da peça (remendo quase plano: o meio dele não diz o lado de fora).
  tube(rings, N, keep, centro) { const S = this.tubo(rings, N, keep, centro); while (!S.next().done); }
  *tubo(rings, N, keep, centro) { // o mesmo, aos pedaços
    this.gid++; let feitos = 0;
    const t0 = this.I.length, v0 = this.P.length / 3;
    let prev = -1;
    for (const r of rings) {
      if (++feitos % 16 === 0) yield;
      const base = this.P.length / 3;
      for (let k = 0; k <= N; k++) {
        const u = r.us ? r.us[k] : k / N, x = r.p[k * 3], y = r.p[k * 3 + 1], z = r.p[k * 3 + 2];
        const w = typeof r.w === 'function' ? r.w(k, u, x, y, z) : r.w;
        const cls = typeof r.cls === 'function' ? r.cls(x, y, z) : (r.cls || 0);
        const ao = typeof r.ao === 'function' ? r.ao(x, y, z, k) : (r.ao ?? 1);
        const i = this.vtx(x, y, z, r.rect, r.ut ? r.ut[k] : u, r.vs ? r.vs[k] : r.v, w, cls, ao, r.mat);
        if (r.pn) { const q = r.pn(r.us ? u : k / N, x, y, z, k); for (let c = 0; c < 3; c++) this.PN[i * 4 + c] = q[c]; }
        if (r.fundo) this.PN[i * 4 + 3] = typeof r.fundo === 'function' ? r.fundo(x, y, z) : r.fundo;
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
    const nv = Math.max(1, n1 - v0); cx /= nv; cy /= nv; cz /= nv; if (centro) [cx, cy, cz] = centro;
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
      // (Peça e décimos de milímetro num número só: cabe até 2,6 m.)
      const key = ((this.G[i] * 32768 + Math.round(P[i * 3] * 1e4) + 16384) * 32768 + Math.round(P[i * 3 + 1] * 1e4) + 6000) * 32768 + Math.round(P[i * 3 + 2] * 1e4) + 16384;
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
    return { P: new Float32Array(P), N: nrm, UV: new Float32Array(this.UV), SI: new Uint8Array(this.SI), SW: new Float32Array(this.SW), FX: new Float32Array(this.FX), HP: new Float32Array(this.HP), PN: new Float32Array(this.PN), I: new Uint32Array(this.I) };
  }
}
export function faceNormals(P, I, N) {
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
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), UV = new Float32Array(n * 2), SI = new Uint8Array(n * 4), SW = new Float32Array(n * 4), FX = new Float32Array(n * 4), HP = near ? new Float32Array(n * 4) : null, PN = new Float32Array(n * 4), I = n > 65535 ? new Uint32Array(m) : new Uint16Array(m);
  let v = 0, k = 0;
  for (const p of parts) {
    P.set(p.P, v * 3); N.set(p.N, v * 3); UV.set(p.UV, v * 2); SI.set(p.SI, v * 4); SW.set(p.SW, v * 4); FX.set(p.FX, v * 4); if (near && p.HP) HP.set(p.HP, v * 4); if (p.PN) PN.set(p.PN, v * 4);
    for (let i = 0; i < p.I.length; i++) I[k + i] = p.I[i] + v;
    v += p.P.length / 3; k += p.I.length;
  }
  const geo = new THREE.BufferGeometry(), at = (name, a, c) => geo.setAttribute(name, new THREE.BufferAttribute(a, c));
  at('position', P, 3); at('normal', N, 3); at('uv', UV, 2); at('skinIndex', SI, 4); at('skinWeight', SW, 4); at('bodyFx', FX, 4); at('pano', PN, 4); if (near) at('headP', HP, 4);
  geo.setIndex(new THREE.BufferAttribute(I, 1));
  return geo;
}

// Anel de N+1 pontos (o último repete o primeiro, para a costura da textura).
// c: centro; X: eixo "frente"; Z: eixo "direita"; meios-eixos por quadrante;
// n: expoente da superelipse (2 = elipse, maior = mais quadrado).
// a0: ângulo do primeiro ponto (o ângulo decresce com k; u = k/N).
export function ring(N, c, X, Z, rxF, rxB, rzR, rzL, n = 2, a0 = Math.PI / 2) {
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
export const AX = [1, 0, 0], AY = [0, 1, 0], AZ = [0, 0, 1], AZn = [0, 0, -1];
export const range = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
export const g1 = (v, s) => Math.exp(-(v / s) * (v / s));

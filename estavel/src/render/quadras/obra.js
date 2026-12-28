// O cenário da quadra: peças feitas por código (as formas de jogos/monta.js) numa malha só por
// parte, cada ponto com a cor, a matéria (materia.js) e quanto do céu ele vê (ceu.js).
//
//   o.tinta(cor, 'reboco', { gasto, acesa, treme, pe })   gasto: quanto aparece a segunda matéria (0 a 1) ·
//        acesa: janela ou lâmpada (some de dia) · treme: anda com a bolada na parede · pe: veio na vertical
//   o.caixa / tubo / torno / loft / em ...                como no Monta, em metros
//   o.muro(a, b, y0, y1, [sx, sz])                        parede em pé de a até b, virada para (sx, sz)
//   o.parte = 'firme'  faz sombra · 'raso' não faz · 'dentro' só aparece com a câmera dentro do lugar
//   o.tinta(0xffffff, '@mural')                           o que leva desenho próprio (cartazes)
import * as THREE from 'three';
import { Monta } from '../../jogos/monta.js';
import { GLSL_MATERIA, camada } from './materia.js';
import { FIM_FRAG, LUZ_FRAG, LUZ_VERT, comuns } from './luz.js';

const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _nm = new THREE.Matrix3(), _c = new THREE.Color();
const COS = (v) => Math.cos((v * Math.PI) / 180);

// Lista de pontos que cresce: lugar 3, normal 3, uv 2 (metros), cor 4, matéria 4.
class Balde {
  constructor(n = 6000) { this.n = 0; this.cabe = n; this.P = new Float32Array(n * 3); this.N = new Int8Array(n * 4); this.U = new Float32Array(n * 2); this.C = new Uint8Array(n * 4); this.M = new Uint8Array(n * 4); }
  folga(m) {
    if (this.n + m <= this.cabe) return;
    this.cabe = Math.max(this.n + m, this.cabe * 2);
    for (const [k, t] of [['P', 3], ['N', 4], ['U', 2], ['C', 4], ['M', 4]]) { const a = new this[k].constructor(this.cabe * t); a.set(this[k]); this[k] = a; }
  }
  geometria() {
    const g = new THREE.BufferGeometry(), poe = (k, A, t, norm) => g.setAttribute(k, new THREE.BufferAttribute(A.slice(0, this.n * t), t, norm));
    poe('position', this.P, 3, false); poe('normal', this.N, 4, true); poe('uv', this.U, 2, false); poe('aCor', this.C, 4, true); poe('aMat', this.M, 4, false); g.computeBoundingSphere(); return g;
  }
}

// Normais com quina viva a partir do vinco: chave numérica por ponto (2.048 por metro, até 32 m).
function normais(P, vinco) {
  const n = P.length / 9, F = new Float32Array(n * 3), N = new Float32Array(P.length), nos = new Map(), cos = COS(vinco), ch = (i) => (Math.round(P[i] * 2048) + 65536) * 17179869184 + (Math.round(P[i + 1] * 2048) + 65536) * 131072 + Math.round(P[i + 2] * 2048) + 65536;
  for (let t = 0; t < n; t++) {
    const i = t * 9, ax = P[i + 3] - P[i], ay = P[i + 4] - P[i + 1], az = P[i + 5] - P[i + 2], bx = P[i + 6] - P[i], by = P[i + 7] - P[i + 1], bz = P[i + 8] - P[i + 2];
    F[t * 3] = ay * bz - az * by; F[t * 3 + 1] = az * bx - ax * bz; F[t * 3 + 2] = ax * by - ay * bx;
    for (let k = 0; k < 3; k++) { const c = ch(i + k * 3), l = nos.get(c); if (l) l.push(t); else nos.set(c, [t]); }
  }
  for (let t = 0; t < n; t++) {
    const fx = F[t * 3], fy = F[t * 3 + 1], fz = F[t * 3 + 2], fl = Math.hypot(fx, fy, fz) || 1;
    for (let k = 0; k < 3; k++) {
      const i = t * 9 + k * 3; let x = 0, y = 0, z = 0;
      for (const o of nos.get(ch(i))) { const gx = F[o * 3], gy = F[o * 3 + 1], gz = F[o * 3 + 2], gl = Math.hypot(gx, gy, gz) || 1; if ((gx * fx + gy * fy + gz * fz) / (gl * fl) >= cos) { x += gx; y += gy; z += gz; } }
      const l = Math.hypot(x, y, z) || 1; N[i] = x / l; N[i + 1] = y / l; N[i + 2] = z / l;
    }
  }
  return N;
}
const volume = (P) => { let v = 0; for (let i = 0; i < P.length; i += 9) v += P[i] * (P[i + 4] * P[i + 8] - P[i + 5] * P[i + 7]) - P[i + 1] * (P[i + 3] * P[i + 8] - P[i + 5] * P[i + 6]) + P[i + 2] * (P[i + 3] * P[i + 7] - P[i + 4] * P[i + 6]); return v; };
const inverte = (P, U) => { for (let i = 0; i < P.length; i += 9) for (let k = 0; k < 3; k++) { const a = P[i + 3 + k]; P[i + 3 + k] = P[i + 6 + k]; P[i + 6 + k] = a; } if (U) for (let i = 0; i < U.length; i += 6) for (let k = 0; k < 2; k++) { const a = U[i + 2 + k]; U[i + 2 + k] = U[i + 4 + k]; U[i + 4 + k] = a; } };

export class Obra extends Monta {
  constructor() { super(); this.partes = new Map(); this.parte = 'firme'; this.nota = 0; this.tinta(0xffffff, 'liso'); }

  tinta(cor, mat = this.mat, o = {}) {
    _c.set(cor); this.rgb = [_c.r, _c.g, _c.b]; const h = _c.getHex(); this.b3 = [(h >> 16) & 255, (h >> 8) & 255, h & 255]; this.mat = mat; this.jeito = o;
    this.nota = (this.nota * 7 + 3.71) % 11; // cada peça pega outro pedaço da matéria
    return this;
  }
  balde(mat) { const k = mat[0] === '@' ? mat : this.parte; let b = this.partes.get(k); if (!b) this.partes.set(k, b = new Balde()); return b; }

  // Triângulos soltos no referencial de agora. N: normais prontas (senão saem do vinco).
  solta(P, { vinco = 40, fechada = true, U = null, por = null, N = null } = {}) {
    if (!N) { if (fechada && volume(P) < 0) inverte(P, U); N = normais(P, vinco); }
    const minha = [this.b3, this.mat, this.jeito], E = this.M.elements, vira = this.M.determinant() < 0, ordem = vira ? [0, 2, 1] : [0, 1, 2], n = P.length / 3; _nm.getNormalMatrix(this.M);
    let b = null, qual = 0, J = this.jeito, dx = this.nota, dz = this.nota * 1.7;
    const troca = () => { b = this.balde(this.mat); b.folga(n); qual = this.mat[0] === '@' ? 0 : camada(this.mat); J = this.jeito; };
    troca();
    for (let t = 0; t < n; t += 3) {
      if (por) { const o = por(t / 3); if (o) this.tinta(o[0], o[1] || minha[1], o[2] || minha[2] || {}); else [this.b3, this.mat, this.jeito] = minha; troca(); }
      const a = t * 3, fx = Math.abs((P[a + 4] - P[a + 1]) * (P[a + 8] - P[a + 2]) - (P[a + 5] - P[a + 2]) * (P[a + 7] - P[a + 1])), fy = Math.abs((P[a + 5] - P[a + 2]) * (P[a + 6] - P[a]) - (P[a + 3] - P[a]) * (P[a + 8] - P[a + 2])), fz = Math.abs((P[a + 3] - P[a]) * (P[a + 7] - P[a + 1]) - (P[a + 4] - P[a + 1]) * (P[a + 6] - P[a]));
      const eixo = fy >= fx && fy >= fz ? 1 : fx > fz ? 0 : 2;
      for (const k of ordem) {
        const i = (t + k) * 3, o = b.n++, x = P[i], y = P[i + 1], z = P[i + 2];
        b.P[o * 3] = E[0] * x + E[4] * y + E[8] * z + E[12]; b.P[o * 3 + 1] = E[1] * x + E[5] * y + E[9] * z + E[13]; b.P[o * 3 + 2] = E[2] * x + E[6] * y + E[10] * z + E[14];
        _n.set(N[i], N[i + 1], N[i + 2]).applyMatrix3(_nm).normalize(); b.N[o * 4] = Math.round(_n.x * 127); b.N[o * 4 + 1] = Math.round(_n.y * 127); b.N[o * 4 + 2] = Math.round(_n.z * 127);
        let u, v; if (U) { u = U[(t + k) * 2]; v = U[(t + k) * 2 + 1]; } else { u = (eixo === 0 ? z : x) + dx; v = (eixo === 1 ? z : y) + dz; if (J.pe) { const q = u; u = v; v = q; } }
        b.U[o * 2] = u; b.U[o * 2 + 1] = v; b.C[o * 4] = this.b3[0]; b.C[o * 4 + 1] = this.b3[1]; b.C[o * 4 + 2] = this.b3[2]; b.C[o * 4 + 3] = Math.round(255 * Math.min(1, J.acesa || 0));
        b.M[o * 4] = qual; b.M[o * 4 + 1] = Math.round(255 * (J.gasto ?? 0.4)); b.M[o * 4 + 2] = Math.round(255 * (J.treme || 0)); b.M[o * 4 + 3] = 255;
      }
    }
    [this.b3, this.mat, this.jeito] = minha; return this;
  }

  // Caixa. Sem raio, as faces saem em quadros de até `passo` metros (a luz do céu é por ponto);
  // sem: faces que ninguém vê, por exemplo '-y+z'.
  caixa(w, h, d, x = 0, y = 0, z = 0, o = {}) {
    if (o.r) return super.caixa(w, h, d, x, y, z, o);
    const { sem = '', passo = 0.9 } = o, H = [w / 2, h / 2, d / 2], P = [], N = [];
    for (let e = 0; e < 3; e++) for (const s of [-1, 1]) {
      if (sem.includes((s < 0 ? '-' : '+') + 'xyz'[e])) continue;
      const a = (e + 1) % 3, b = (e + 2) % 3, na = Math.max(1, Math.ceil((2 * H[a]) / passo - 0.01)), nb = Math.max(1, Math.ceil((2 * H[b]) / passo - 0.01)), pt = (i, j) => { const p = [0, 0, 0]; p[e] = s * H[e]; p[a] = H[a] * (2 * i / na - 1); p[b] = H[b] * (2 * j / nb - 1); return p; }, n = [0, 0, 0]; n[e] = s;
      for (let i = 0; i < na; i++) for (let j = 0; j < nb; j++) { const A = pt(i, j), B = pt(i + 1, j), C = pt(i + 1, j + 1), D = pt(i, j + 1); if (s > 0) P.push(...A, ...B, ...C, ...A, ...C, ...D); else P.push(...A, ...C, ...B, ...A, ...D, ...C); for (let q = 0; q < 6; q++) N.push(...n); }
    }
    return x || y || z || o.rx || o.ry || o.rz ? this.em(x, y, z, () => this.solta(P, { N }), o) : this.solta(P, { N });
  }
  // Parede fina (uma face só) de a [x, z] até b, de y0 a y1, virada para o lado n [x, z].
  muro(a, b, y0, y1, n, passo = 0.8) {
    const P = [], N = [], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nu = Math.max(1, Math.ceil(l / passo)), nv = Math.max(1, Math.ceil((y1 - y0) / passo)), pt = (i, j) => [a[0] + ((b[0] - a[0]) * i) / nu, y0 + ((y1 - y0) * j) / nv, a[1] + ((b[1] - a[1]) * i) / nu];
    const frente = -(b[1] - a[1]) * n[0] + (b[0] - a[0]) * n[1] > 0;
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const A = pt(i, j), B = pt(i + 1, j), C = pt(i + 1, j + 1), D = pt(i, j + 1); if (frente) P.push(...A, ...B, ...C, ...A, ...C, ...D); else P.push(...A, ...C, ...B, ...A, ...D, ...C); for (let q = 0; q < 6; q++) N.push(n[0], 0, n[1]); }
    return this.solta(P, { N });
  }
  // Chão ou forro: retângulo deitado, virado para cima (s = 1) ou para baixo (-1).
  laje(x0, z0, x1, z1, y, s = 1, passo = 1.2) {
    const P = [], N = [], nu = Math.max(1, Math.ceil((x1 - x0) / passo)), nv = Math.max(1, Math.ceil((z1 - z0) / passo)), pt = (i, j) => [x0 + ((x1 - x0) * i) / nu, y, z0 + ((z1 - z0) * j) / nv];
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const A = pt(i, j), B = pt(i + 1, j), C = pt(i + 1, j + 1), D = pt(i, j + 1); if (s < 0) P.push(...A, ...B, ...C, ...A, ...C, ...D); else P.push(...A, ...C, ...B, ...A, ...D, ...C); for (let q = 0; q < 6; q++) N.push(0, s, 0); }
    return this.solta(P, { N });
  }
}

// ---------- materiais ----------
const VERT = /* glsl */`
  ${LUZ_VERT}
  attribute vec4 aCor, aMat; varying vec2 vUv; varying vec3 vNm, vCor; varying vec3 vJeito; flat varying int vQual;
  void main() {
    vec3 transformed = (modelMatrix * vec4(position, 1.0)).xyz, transformedNormal = normalMatrix * normal;
    vNm = mat3(modelMatrix) * normal; vUv = uv; vCor = pow(aCor.rgb, vec3(2.2)); vJeito = vec3(aMat.y / 255.0, aCor.a, aMat.w / 255.0); vQual = int(aMat.x + 0.5);
    if (aMat.z > 0.0) transformed -= normal * (treme(transformed) * aMat.z / 255.0);
    FECHA_VERT
    #include <shadowmap_vertex>
    #include <fog_vertex>
  }`;
const FRAG = /* glsl */`
  ${LUZ_FRAG}
  ${GLSL_MATERIA}
  varying vec2 vUv; varying vec3 vNm, vCor; varying vec3 vJeito; flat varying int vQual;
  void main() {
    int q = vQual; vec3 V = normalize(cameraPosition - vP), N = normalize(vNm); if (!gl_FrontFacing) N = -N;
    vec4 t = texture(tMat, vec3(vUv * ESCALA[q], float(q))); float larga = texture(tMat, vec3(vec2(vP.x + vP.z, vP.y * 0.8 + vP.z * 0.6) * 0.11, ${camada('ruido')}.0)).r;
    float fresta = 1.0 - smoothstep(0.05, 0.75, vJeito.z), suja = clamp(t.g * vJeito.x * 1.6 + 0.35 * fresta * vJeito.x * larga, 0.0, 1.0);
    vec3 cor = vCor * (0.2 + 1.6 * t.r) * (0.90 + 0.20 * larga); cor = mix(cor, SEGUNDA[q] * (0.45 + 1.1 * t.r), suja);
    N = inclina(N, vUv, (t.ba - 0.5) * 2.0);
    cor = acende(cor, N, V, clamp(RUGOSO[q] + 0.25 * (t.r - 0.5) + 0.3 * suja, 0.08, 1.0), METAL[q] * (1.0 - suja), vJeito.z, sombra()) * uTom + vCor * (vJeito.y * uAceso);
    gl_FragColor = vec4(cor, 1.0);
    ${FIM_FRAG}
  }`;
// Desenho próprio (mural, placa, faixa, vidro pintado): canvas com transparência sobre a parede.
const FRAG_CARTAZ = /* glsl */`
  ${LUZ_FRAG}
  ${GLSL_MATERIA}
  uniform sampler2D tCartaz; uniform float uGasto, uRug, uLume, uClaro; uniform int uBase;
  varying vec2 vUv; varying vec3 vNm, vCor; varying vec3 vJeito; flat varying int vQual;
  void main() {
    vec4 c = texture2D(tCartaz, vUv); vec3 V = normalize(cameraPosition - vP), N = normalize(vNm); if (!gl_FrontFacing) N = -N;
    vec2 m = abs(N.y) > 0.7 ? vP.xz : vec2(abs(N.x) > 0.7 ? vP.z : vP.x, vP.y); vec4 t = texture(tMat, vec3(m * ESCALA[uBase], float(uBase))); float larga = texture(tMat, vec3(m * 0.31, ${camada('ruido')}.0)).b;
    c.a *= 1.0 - uGasto * smoothstep(0.45, 0.75, 0.55 * larga + 0.45 * t.g + 0.25 * (0.5 - t.r)); if (c.a < 0.01) discard;
    vec3 cor = c.rgb * vCor * ((0.4 + 1.2 * t.r) * uClaro);
    N = inclina(N, m, (t.ba - 0.5) * 1.6);
    gl_FragColor = vec4(acende(cor, N, V, uRug, 0.0, vJeito.z, sombra()) * uTom + c.rgb * (uLume * mix(1.0, uAceso, vJeito.y)), c.a);
    ${FIM_FRAG}
  }`;

export const materialObra = (U, tMat) => new THREE.ShaderMaterial({ name: 'obra', vertexShader: VERT, fragmentShader: FRAG, uniforms: comuns(U, { tMat: { value: tMat } }), lights: true, fog: true });
// gasto: quanto a tinta caiu · base: a matéria por baixo · lume: luz própria (placar) · uClaro: escurece o desenho (vidraça à noite) · solida: sem transparência
export const materialCartaz = (U, tMat, mapa, { gasto = 0.3, rug = 0.8, base = 'reboco', lume = 0, solida = false } = {}) => new THREE.ShaderMaterial({
  name: 'cartaz', vertexShader: VERT, fragmentShader: FRAG_CARTAZ, lights: true, fog: true, transparent: !solida, depthWrite: solida, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
  uniforms: comuns(U, { tMat: { value: tMat }, tCartaz: { value: mapa }, uGasto: { value: gasto }, uRug: { value: rug }, uLume: { value: lume }, uClaro: { value: 1 }, uBase: { value: camada(base) } }),
});

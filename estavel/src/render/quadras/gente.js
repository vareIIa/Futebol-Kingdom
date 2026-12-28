// Quem assiste da beira da quadra: gente de verdade em 3D (os modelos de assets/modelos), de
// criança no meio-fio a vizinha na janela. A câmera chega a uns 20 m, perto demais para figura
// recortada.
//
// Cada pose é assada uma vez numa textura (um ponto do corpo por pixel); cada pessoa é uma cópia da
// mesma malha que mistura duas poses na placa. A turma toda sai em quatro desenhos, e o
// processador só decide quem faz o quê: senta, conversa, bate palma, pula, lamenta, e a cabeça
// acompanha a bola.
//
//   const G = new Gente(U); G.poe(x, y, z, vira, { jeito, quem, fan, camisa, padrao, calca, tam })
//     y: onde ela senta ou pisa · jeito: um de JEITOS · quem: 0 ou 1 (modelo) · fan: 0, 1 (time) ou null
//   await G.monta(cena, fatia)    G.update(dt, nivel, bola)   G.sente(faz, parte, seg)   G.festeja(time)
import * as THREE from 'three';
import { rng, tagEnv } from '../env/common.js';
import { modelo } from '../modelos/index.js';
import { POSES, boneco, posa } from '../modelos/pose.js';
import { pintura } from '../modelos/pintura.js';
import { FIM_FRAG, LUZ_FRAG, LUZ_VERT, comuns } from './luz.js';

// PERTO: até que distância da câmera vale a malha fina (m); index.js encurta nas qualidades menores.
// LONGE: dali em diante a pessoa tem uns vinte pixels de altura, e vale a malha mínima.
export const PERTO = 21, LONGE = 36, CELA = 0.075;
const NOMES = ['torcedor-01', 'torcedor-02'], FILA = 2048, { smoothstep } = THREE.MathUtils;
const BAIXO = { y: 0.30, coxaE: [0.26, 0.42, 1], pernaE: [0.04, -1, 0.16], quadril: [-0.05, 0, 0] }, ALTO = { y: 0.54, coxaE: [0.16, -0.12, 1], pernaE: [0.05, -1, 0.05], quadril: [-0.08, 0, 0] };
// As da casa: no meio-fio, na mureta, na janela, agachado, encostado.
const MINHAS = {
  fio: { ...BAIXO, coluna: [0.30, 0, 0], peito: [0.22, 0, 0], maoE: [0.10, -0.33, 0.33], cotE: [0.9, -0.4, -0.2], cabeca: [-0.30, 0, 0] },
  fio2: { ...BAIXO, coluna: [0.10, 0, 0.1], peito: [0.05, 0, 0], maoE: [0.30, -0.44, -0.12], cotE: [0.5, -0.2, -1], maoD: [-0.12, -0.32, 0.32], cotD: [-0.9, -0.5, 0], cabeca: [-0.06, 0.05, 0.1] },
  fioFesta: { ...BAIXO, coluna: [-0.06, 0, 0], ombro: [0.38, 0], maoE: [0.30, 0.46, 0.10], cotE: [1, 0, 0.3], cabeca: [-0.2, 0, 0] },
  fioPalma1: { ...BAIXO, coluna: [0.14, 0, 0], peito: [0.06, 0, 0], maoE: [0.035, -0.15, 0.31], cotE: [0.8, -0.7, -0.2], dedoE: [0.05, 0.75, 0.7], cabeca: [-0.12, 0, 0] },
  fioPalma2: { ...BAIXO, coluna: [0.12, 0, 0], peito: [0.05, 0, 0], maoE: [0.16, -0.14, 0.29], cotE: [0.8, -0.7, -0.2], dedoE: [0.25, 0.75, 0.6], cabeca: [-0.12, 0, 0] },
  mureta: { ...ALTO, coluna: [0.14, 0, 0], peito: [0.08, 0, 0], maoE: [0.27, -0.50, 0.06], cotE: [0.6, 0, -1], cabeca: [-0.10, 0, 0] },
  mureta2: { ...ALTO, coluna: [0.26, 0, 0], peito: [0.18, 0, 0], maoE: [0.06, -0.32, 0.34], cotE: [0.9, -0.5, 0], cabeca: [-0.26, 0, 0] },
  sentaFesta: { ...ALTO, coluna: [-0.04, 0, 0], ombro: [0.40, 0], maoE: [0.32, 0.47, 0.08], cotE: [1, 0, 0.3], cabeca: [-0.2, 0, 0] },
  sentaLamenta: { ...ALTO, coluna: [0.10, 0, 0], ombro: [0.3, 0.1], maoE: [0.095, 0.23, 0.05], cotE: [1, 0.1, 0.35], dedoE: [-0.7, 0.4, -0.3], cabeca: [0.16, 0, 0] },
  janela: { coluna: [0.22, 0, 0], peito: [0.20, 0, 0], maoE: [-0.06, -0.40, 0.30], cotE: [1, -0.5, 0.2], maoD: [0.08, -0.38, 0.33], cotD: [-1, -0.5, 0.2], cabeca: [-0.18, 0.04, 0] },
  janela2: { coluna: [0.20, 0, 0.1], peito: [0.16, 0, 0], maoE: [0.05, -0.02, 0.20], cotE: [0.6, -1, 0.5], dedoE: [-0.2, 1, 0], maoD: [0.05, -0.38, 0.33], cotD: [-1, -0.5, 0.2], cabeca: [-0.10, 0.18, 0.05] },
  encosta: { quadril: [-0.10, 0, 0], coluna: [0.02, 0, 0], coxaE: [0.10, -1, 0.14], pernaE: [0.03, -1, 0.05], coxaD: [-0.10, -0.86, 0.52], pernaD: [-0.03, -0.80, -0.62], maoE: [-0.05, -0.27, 0.15], cotE: [0.8, -1, 0], maoD: [0.07, -0.22, 0.22], cotD: [-0.8, -1, 0.1], cabeca: [0.02, 0, 0.05] },
  agacha: { y: 0.36, z: -0.06, coxaE: [0.34, 0.24, 1], pernaE: [0.04, -1, -0.62], quadril: [0.10, 0, 0], coluna: [0.26, 0, 0], peito: [0.14, 0, 0], maoE: [0.16, -0.36, 0.34], cotE: [0.9, -0.4, 0], cabeca: [-0.26, 0, 0] },
};
const TODAS = { ...Object.fromEntries(['sentado', 'atento', 'cruzado', 'palma1', 'palma2', 'parado', 'aplaude1', 'aplaude2', 'festa1', 'festa2', 'punho', 'lamenta', 'bracosCruzados', 'cintura', 'explica'].map((n) => [n, POSES[n]])), ...MINHAS };
const LISTA = Object.keys(TODAS), P = (n) => LISTA.indexOf(n);
// quieto: o que faz enquanto olha · palma: o par que bate · festa, triste: no gol e no quase · senta: quanto abaixo do quadril está o assento
const JEITOS = {
  sentado: { quieto: ['sentado', 'atento', 'cruzado', 'atento'], palma: ['palma1', 'palma2'], festa: ['sentaFesta', 'festa1', 'festa2'], triste: 'sentaLamenta', senta: 0.54, levanta: 0.6 },
  fio: { quieto: ['fio', 'fio2', 'fio'], palma: ['fioPalma1', 'fioPalma2'], festa: ['fioFesta', 'festa1', 'festa2'], triste: 'fio', senta: 0.30, levanta: 0.7 },
  mureta: { quieto: ['mureta', 'mureta2'], palma: ['palma1', 'palma2'], festa: ['sentaFesta'], triste: 'sentaLamenta', senta: 0.54, levanta: 0 },
  pe: { quieto: ['parado', 'bracosCruzados', 'cintura', 'explica'], palma: ['aplaude1', 'aplaude2'], festa: ['festa1', 'festa2', 'punho'], triste: 'lamenta', senta: 0, levanta: 1 },
  encosta: { quieto: ['encosta'], palma: ['aplaude1', 'aplaude2'], festa: ['festa1', 'punho'], triste: 'lamenta', senta: 0, levanta: 1 },
  agacha: { quieto: ['agacha'], palma: ['aplaude1', 'aplaude2'], festa: ['festa1', 'festa2'], triste: 'lamenta', senta: 0, levanta: 1 },
  janela: { quieto: ['janela', 'janela2', 'janela'], palma: ['aplaude1', 'aplaude2'], festa: ['punho', 'aplaude1'], triste: 'janela2', senta: 0, levanta: 0 },
};
const PELE = [0xe6b792, 0xd09a72, 0xb27c52, 0x8f5d3b, 0x6c4229, 0x4d2f20], CABELO = [0x17110e, 0x1d1512, 0x2a1c13, 0x3a2719, 0x5a3a22], CALCA = [0x26324a, 0x3d5175, 0x23242a, 0x54585e, 0x6e5d46, 0x4c678f, 0x2f3b2c], SAPATO = [0xe6e4de, 0x1c1c20, 0x8d2f2c, 0x2c3f66, 0x9a968c];
const CAMISAS = [0xd9d4c4, 0xc7452f, 0x2f6a4a, 0xe0b12f, 0x2f5fa3, 0x7d3a5d, 0x1f2b3d, 0x4f8f9a, 0xd98a4b, 0x7b7f86];
export const PADRAO = { liso: 0, listra: 1, faixa: 2, manga: 3 };

// ---------- poses na textura ----------
const formas = new Map();
// Um modelo com todas as poses assadas, em três detalhes, um depois do outro no mesmo índice: de perto, de longe e mínimo.
function forma(nome, fatia) {
  if (!formas.has(nome)) formas.set(nome, assa(nome, fatia)); return formas.get(nome);
}
function junta([a, b]) {
  const g = new THREE.BufferGeometry(), na = a.attributes.position.count, cola = (x, y) => { const r = new x.constructor(x.length + y.length); r.set(x); r.set(y, x.length); return r; };
  for (const k of ['position', 'normal', 'aMat', 'skinIndex', 'skinWeight']) { const x = a.attributes[k]; g.setAttribute(k, new THREE.BufferAttribute(cola(x.array, b.attributes[k].array), x.itemSize, x.normalized)); }
  // O mínimo usa os vértices da malha de longe, juntados em células: só o índice é novo.
  const I = b.index.array.map((i) => i + na), p = g.attributes.position.array, mat = g.attributes.aMat, celas = new Map(), um = (i) => { const k = `${Math.round(p[i * 3] / CELA)} ${Math.round(p[i * 3 + 1] / CELA)} ${Math.round(p[i * 3 + 2] / CELA)} ${mat.getX(i)}`; if (!celas.has(k)) celas.set(k, i); return celas.get(k); }, minimo = [];
  for (let t = 0; t < I.length; t += 3) { const x = um(I[t]), y = um(I[t + 1]), z = um(I[t + 2]); if (x !== y && y !== z && x !== z) minimo.push(x, y, z); }
  g.setIndex(new THREE.BufferAttribute(cola(cola(a.index.array, I), minimo), 1)); g.cortes = [0, a.index.count, a.index.count + I.length, a.index.count + I.length + minimo.length]; return g;
}
async function assa(nome, fatia) {
  const m = await modelo(nome); if (!m) return null;
  const g = junta(m.niveis.slice(1, 3)), n = g.attributes.position.count, filas = Math.ceil(n / FILA), H = filas * LISTA.length, Q = new Uint16Array(FILA * H * 4), N = new Uint8Array(FILA * H * 4), meio = THREE.DataUtils.toHalfFloat, pescoco = [];
  const b = boneco(g, null, m.ossos), B = b.skeleton.bones, inv = b.skeleton.boneInverses, X = B.map(() => new THREE.Matrix4()), p = g.attributes.position.array, q = g.attributes.normal.array, J = g.attributes.skinIndex.array, W = g.attributes.skinWeight.array, cab = B.findIndex((o) => o.name === 'cabeca'), v = new THREE.Vector3(), M = new Float32Array(12);
  for (let k = 0; k < LISTA.length; k++) {
    posa(b, TODAS[LISTA[k]]); B.forEach((o, i) => X[i].multiplyMatrices(o.matrixWorld, inv[i])); B[cab].getWorldPosition(v); pescoco.push(new THREE.Vector4(v.x, v.y, v.z, b.userData.esq.alto));
    for (let i = 0; i < n; i++) {
      M.fill(0); for (let c = 0; c < 4; c++) { const w = W[i * 4 + c] / 255; if (!w) continue; const e = X[J[i * 4 + c]].elements; for (let r = 0; r < 3; r++) { M[r] += e[r] * w; M[r + 3] += e[r + 4] * w; M[r + 6] += e[r + 8] * w; M[r + 9] += e[r + 12] * w; } }
      const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2], a = q[i * 3], c = q[i * 3 + 1], d = q[i * 3 + 2], o = (k * filas * FILA + i) * 4;
      for (let r = 0; r < 3; r++) { Q[o + r] = meio(M[r] * x + M[r + 3] * y + M[r + 6] * z + M[r + 9]); N[o + r] = Math.round((M[r] * a + M[r + 3] * c + M[r + 6] * d) * 127 + 128); }
    }
    await fatia();
  }
  const tex = (A, tipo) => { const t = new THREE.DataTexture(A, FILA, H, THREE.RGBAFormat, tipo); t.needsUpdate = true; return t; };
  // Peso da cabeça (vira para a bola) e do braço (manga).
  const peso = new Uint8Array(n * 4), braco = B.map((o) => /^(braco|anteb|mao)/.test(o.name)), alto = B.map((o) => o.name === 'cabeca' ? 1 : o.name === 'pescoco' ? 0.4 : 0);
  for (let i = 0; i < n; i++) for (let c = 0; c < 4; c++) { const j = J[i * 4 + c], w = W[i * 4 + c]; peso[i * 4] = Math.min(255, peso[i * 4] + w * alto[j]); if (braco[j]) peso[i * 4 + 1] = Math.min(255, peso[i * 4 + 1] + w); }
  b.skeleton.dispose();
  const papel = m.mats.map((x) => ({ pele: 2, cabelo: 3, camisa: 0, calca: 1, sapato: 4 }[x.nome] ?? 5)); while (papel.length < 8) papel.push(5);
  const F = m.pintura; return { g, cortes: g.cortes, peso: new THREE.BufferAttribute(peso, 4, true), filas, tPos: tex(Q, THREE.HalfFloatType), tNor: tex(N, THREE.UnsignedByteType), pescoco, papel, tRosto: pintura(F), rosto: new THREE.Vector4(...F.centro, 1 / F.tam[0], 1 / F.tam[1]), rostoZ: F.z };
}

const CORPO = /* glsl */`
  attribute vec4 aMat, aPeso, iLugar, iPose, iOlha; uniform highp sampler2D tPos; uniform sampler2D tNor; uniform int uFilas; uniform vec4 uPescoco[${LISTA.length}];
  ivec2 onde(float k) { return ivec2(gl_VertexID & ${FILA - 1}, int(k + 0.5) * uFilas + (gl_VertexID >> ${Math.log2(FILA)})); }
  mat2 gira(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
  // iLugar: x, y, z, rumo · iPose: de, para, quanto, pulo · iOlha: giro e queda da cabeça, tamanho, tamanho da cabeça
  void corpo(out vec3 p, out vec3 n) {
    ivec2 a = onde(iPose.x), b = onde(iPose.y); p = mix(texelFetch(tPos, a, 0).xyz, texelFetch(tPos, b, 0).xyz, iPose.z); n = mix(texelFetch(tNor, a, 0).xyz, texelFetch(tNor, b, 0).xyz, iPose.z) * 2.0 - 1.0;
    vec3 c = mix(uPescoco[int(iPose.x + 0.5)].xyz, uPescoco[int(iPose.y + 0.5)].xyz, iPose.z), q = (p - c) * mix(1.0, iOlha.w, aPeso.x); mat2 G = gira(-iOlha.x * aPeso.x), T = gira(iOlha.y * aPeso.x);
    q.yz = T * q.yz; n.yz = T * n.yz; q.xz = G * q.xz; n.xz = G * n.xz; p = (c + q) * iOlha.z;
    float s = iLugar.x * 3.1 + iLugar.z * 7.7; p.x += sin(uT * 1.1 + s) * 0.006 * p.y; p.z += sin(uT * 0.8 + s * 1.7) * 0.005 * p.y;
    mat2 R = gira(-iLugar.w); p.xz = R * p.xz; n.xz = R * n.xz; p += iLugar.xyz; p.y += iPose.w; n = normalize(n);
  }`;
const VERT = /* glsl */`
  ${LUZ_VERT}
  ${CORPO}
  attribute vec4 iCam, iCam2, iCal, iPel, iCab; uniform int uPapel[8]; flat varying vec3 vC1, vC2; flat varying ivec2 vQ; varying vec3 vNm, vRep; varying vec2 vPeso; varying float vCeu;
  vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
  void main() {
    vec3 transformed, n; corpo(transformed, n); vec3 transformedNormal = (viewMatrix * vec4(n, 0.0)).xyz; vNm = n; vRep = position; vPeso = aPeso.xy; vCeu = aMat.y * iCam2.a;
    int m = uPapel[int(aMat.x * 255.0 + 0.5)]; vQ = ivec2(m, int(iCam.a * 255.0 + 0.5)); vC1 = lin(m == 0 ? iCam.rgb : m == 1 ? iCal.rgb : m == 2 ? iPel.rgb : m == 3 ? iCab.rgb : m == 4 ? vec3(iCal.a, iPel.a, iCab.a) : vec3(0.62)); vC2 = lin(iCam2.rgb);
    FECHA_VERT
    #include <shadowmap_vertex>
    #include <fog_vertex>
  }`;
const FRAG = /* glsl */`
  ${LUZ_FRAG}
  uniform sampler2D tRosto; uniform vec4 uRosto; uniform float uRostoZ;
  flat varying vec3 vC1, vC2; flat varying ivec2 vQ; varying vec3 vNm, vRep; varying vec2 vPeso; varying float vCeu;
  void main() {
    vec3 cor = vC1, N = normalize(vNm), V = normalize(cameraPosition - vP); float rug = vQ.x == 2 ? 0.55 : vQ.x == 3 ? 0.6 : 0.9;
    if (vQ.x == 0) { float k = vQ.y == 1 ? step(0.5, fract(vRep.x * 9.0 + 0.25)) : vQ.y == 2 ? step(abs(vRep.y - 1.24), 0.055) : vQ.y == 3 ? step(0.5, vPeso.y) : 0.0; cor = mix(cor, vC2, k); }
    if (vQ.x == 2 && vRep.z > uRostoZ) { vec2 u = (vRep.xy - uRosto.xy) * uRosto.zw + 0.5; if (abs(u.x - 0.5) < 0.5 && abs(u.y - 0.5) < 0.5) { vec4 r = texture2D(tRosto, u); cor = cor * (1.0 - r.a) + r.rgb; } }
    vec3 c = acende(cor, N, V, rug, 0.0, vCeu, sombra()); float borda = pow(1.0 - max(0.0, dot(N, V)), 3.0); c += cor * borda * 0.25 * vCeu * hemisphereLights[0].skyColor;
    gl_FragColor = vec4(c * uTom, 1.0);
    ${FIM_FRAG}
  }`;
const FUNDO = { vertexShader: `uniform float uT; varying vec2 vZ;\n${CORPO}\nvoid main() { vec3 p, n; corpo(p, n); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); vZ = gl_Position.zw; }`, fragmentShader: '#include <packing>\nvarying vec2 vZ; void main() { gl_FragColor = packDepthToRGBA(0.5 * vZ.x / vZ.y + 0.5); }' };

export class Gente {
  constructor(U) { this.U = U; this.perto = PERTO; this.lista = []; this.malhas = []; this.R = rng(911); this.festa = 0; this.nivel = 0.2; }

  poe(x, y, z, vira, o = {}) {
    const R = this.R, um = (l) => l[Math.floor(R() * l.length)], crianca = o.tam && o.tam < 0.9, q = { x, y, z, vira, jeito: 'pe', quem: R() < 0.55 ? 0 : 1, fan: null, tam: 0.95 + R() * 0.09, camisa: um(CAMISAS), camisa2: null, padrao: R() < 0.2 ? 'listra' : 'liso', calca: um(CALCA), pele: um(PELE), cabelo: um(CABELO), sapato: um(SAPATO), ceu: 1, ...o };
    q.cabeca = o.cabeca ?? (crianca ? 1 + (1 - q.tam) * 0.62 : 1); q.sorte = R(); q.J = JEITOS[q.jeito]; if (q.camisa2 == null) q.camisa2 = 0xf1efe6;
    // de, para, quanto: a mistura de agora · espera: até mudar de ideia · faz: 'olha', 'palma', 'festa', 'triste'
    q.de = q.para = P(q.J.quieto[Math.floor(R() * q.J.quieto.length)]); q.k = 1; q.dura = 0.4; q.espera = R() * 6; q.faz = 'olha'; q.t = R() * 9; q.gira = 0; q.cai = 0; q.pulo = 0; q.atraso = 0;
    this.lista.push(q); return q;
  }

  // Malhas e texturas. Sem os modelos, a quadra fica sem gente, e o resto segue.
  async monta(cena, fatia) {
    const F = await Promise.all(NOMES.map((n) => forma(n, fatia))); if (!F.every(Boolean)) return;
    // Uma malha por modelo e por lado da quadra: quem está do lado de cá pode precisar da malha fina, e o fundo não.
    for (let k = 0; k < NOMES.length * 2; k++) {
      const qual = k >> 1, f = F[qual], L = this.lista.filter((q) => q.quem === qual && (q.z > 0) === (k % 2 > 0)); if (!L.length) continue;
      const g = new THREE.InstancedBufferGeometry(), meu = (a) => new THREE.BufferAttribute(a.array, a.itemSize, a.normalized); // (o mesmo dado em cada quadra, com vaga própria na placa: soltar uma não mexe na outra)
      g.setIndex(meu(f.g.index)); for (const k of ['position', 'aMat']) g.setAttribute(k, meu(f.g.attributes[k])); g.setAttribute('aPeso', meu(f.peso)); g.instanceCount = L.length;
      const vivo = (k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(L.length * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }, cor = (k) => { const a = new THREE.InstancedBufferAttribute(new Uint8Array(L.length * 4), 4, true); g.setAttribute(k, a); return a; };
      const M = { L, lugar: vivo('iLugar'), pose: vivo('iPose'), olha: vivo('iOlha'), cam: cor('iCam'), cam2: cor('iCam2'), cal: cor('iCal'), pel: cor('iPel'), cab: cor('iCab') };
      const uni = { tPos: { value: f.tPos }, tNor: { value: f.tNor }, uFilas: { value: f.filas }, uPescoco: { value: f.pescoco } };
      const mat = new THREE.ShaderMaterial({ name: 'gente', vertexShader: VERT, fragmentShader: FRAG, lights: true, fog: true, uniforms: comuns(this.U, { ...uni, uPapel: { value: f.papel }, tRosto: { value: f.tRosto }, uRosto: { value: f.rosto }, uRostoZ: { value: f.rostoZ } }) });
      const m = M.malha = tagEnv(new THREE.Mesh(g, mat)); m.customDepthMaterial = new THREE.ShaderMaterial({ ...FUNDO, uniforms: { ...uni, uT: this.U.uT } }); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.name = 'gente'; cena.add(m);
      let nivel = 1; const usa = (k) => g.setDrawRange(f.cortes[k], f.cortes[k + 1] - f.cortes[k]); usa(1); m.onBeforeShadow = () => usa(Math.max(1, nivel)); m.onBeforeRender = (r, s, cam) => { const { x, y, z } = cam.position; let d = 1e9; for (const q of L) d = Math.min(d, Math.hypot(q.x - x, q.y + 1 - y, q.z - z)); usa(nivel = d < this.perto ? 0 : d < LONGE ? 1 : 2); };
      // (assento: a altura do quadril sentado, no tamanho do modelo; sentar é descer o corpo até ela)
      L.forEach((q, i) => { q.alto = f.pescoco[0].w; q.M = M; q.i = i; M.lugar.array.set([q.x, q.y - this.assento(q), q.z, q.vira], i * 4); this.veste(q); });
      this.malhas.push(M);
    }
    this.update(0, 0.2, null);
  }
  assento(q) { return q.J.senta ? (q.J.senta * q.alto - 0.105) * q.tam : 0; }

  // De que cor cada um está. Quem torce usa a cor do time.
  veste(q) {
    const T = q.fan != null && this.times ? this.times[q.fan] : null, by = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255], M = q.M, o = q.i * 4, num = (h) => new THREE.Color(h).getHex();
    const c1 = T ? num(T.shirt) : q.camisa, c2 = T ? num(T.accent ?? T.shorts ?? 0xffffff) : q.camisa2;
    M.cam.array.set([...by(c1), PADRAO[q.padrao] || 0], o); M.cam2.array.set([...by(c2), Math.round(255 * q.ceu)], o); const s = by(q.sapato); M.cal.array.set([...by(q.calca), s[0]], o); M.pel.array.set([...by(q.pele), s[1]], o); M.cab.array.set([...by(q.cabelo), s[2]], o);
    for (const a of [M.cam, M.cam2, M.cal, M.pel, M.cab]) a.needsUpdate = true;
  }
  setTeams(a, b) { this.times = [a, b]; for (const q of this.lista) if (q.M && q.fan != null) this.veste(q); }

  // ---------- o que cada um faz ----------
  vai(q, pose, dura = 0.35) { const n = P(pose); if (n === q.para) return; if (q.k > 0.5 || q.de === q.para) { q.de = q.para; } q.para = n; q.k = 0; q.dura = dura; }
  reage(q, faz, tempo, atraso = 0) { q.faz = faz; q.espera = tempo; q.atraso = atraso; q.novo = true; }

  // O gol levanta quase todo mundo; quem torce para o outro põe a mão na cabeça.
  festeja(time, seg = 4.2) { for (const q of this.lista) { const meu = q.fan == null || q.fan === time; if (meu ? q.sorte < 0.94 : q.sorte < 0.6) this.reage(q, meu ? 'festa' : 'triste', seg * (0.7 + 0.5 * q.sorte), 0.05 + 0.45 * q.sorte); } }
  // O quase, a caneta, o chute na parede: só alguns, e por pouco tempo.
  sente(faz, parte, seg) { for (const q of this.lista) if (q.faz !== 'festa' && this.R() < parte) this.reage(q, faz, seg * (0.7 + 0.6 * this.R()), 0.08 + 0.35 * this.R()); }

  update(dt, nivel, bola) {
    this.nivel += (nivel - this.nivel) * Math.min(1, dt * 2);
    for (const M of this.malhas) {
      for (const q of M.L) {
        const J = q.J, R = this.R; q.t += dt;
        if (q.atraso > 0) q.atraso -= dt; else if ((q.espera -= dt) < 0) { // cansou: outra coisa
          q.faz = R() < 0.10 + 0.35 * Math.max(0, this.nivel - 0.35) ? 'palma' : 'olha'; q.espera = q.faz === 'palma' ? 1.6 + 2 * R() : 3 + 7 * R(); q.novo = true;
        }
        if (q.novo && q.atraso <= 0) {
          q.novo = false; const em = (l) => l[Math.floor(R() * l.length)];
          if (q.faz === 'olha') this.vai(q, em(J.quieto), 0.7); else if (q.faz === 'palma') this.vai(q, J.palma[0], 0.3); else if (q.faz === 'triste') this.vai(q, J.triste, 0.25);
          else { q.dePe = R() < J.levanta; this.vai(q, q.dePe && J.senta ? em(['festa1', 'festa2', 'punho']) : J.festa[0], 0.2); }
        }
        if (q.k < 1) q.k = Math.min(1, q.k + dt / q.dura);
        let de = q.de, para = q.para, k = smoothstep(q.k, 0, 1), pulo = 0;
        if (q.faz === 'palma' && q.k >= 1 && q.atraso <= 0) { de = P(J.palma[0]); para = P(J.palma[1]); const c = 0.5 + 0.5 * Math.sin(q.t * (13 + 5 * q.sorte)); k = c * c * (3 - 2 * c); q.de = q.para = de; }
        if (q.faz === 'festa' && q.atraso <= 0) { const f = 6.4 + 1.6 * q.sorte, forca = Math.min(1, q.espera); pulo = (q.dePe || !J.senta ? 0.24 : 0.035) * Math.abs(Math.sin(q.t * f)) * forca; if (J.levanta === 0) pulo *= 0.15; }
        // Quem está de pé na festa pisa no chão, e não no assento.
        const alvo = q.faz === 'festa' && q.dePe && J.senta && q.atraso <= 0 ? 0 : 1; q.senta = q.senta == null ? 1 : q.senta + (alvo - q.senta) * Math.min(1, dt * 7);
        const desce = J.senta ? q.senta * this.assento(q) + (1 - q.senta) * (this.assentoAlto(q)) : 0;
        // A cabeça vai atrás da bola, com atraso e até onde o pescoço deixa.
        let gira = 0.25 * Math.sin(q.t * 0.37 + q.sorte * 9), cai = 0;
        if (bola && !(q.faz === 'triste')) { const dx = bola.x - q.x, dz = bola.z - q.z; let a = Math.atan2(dx, dz) - q.vira; a = Math.atan2(Math.sin(a), Math.cos(a)); gira = Math.max(-1.15, Math.min(1.15, a)); cai = Math.max(-0.1, Math.min(0.45, Math.atan2(q.y + 1.0 - bola.y, Math.hypot(dx, dz)) * 0.8)); }
        const s = 1 - Math.exp(-dt * (4 + 4 * q.sorte)); q.gira += (gira - q.gira) * s; q.cai += (cai - q.cai) * s;
        M.pose.array.set([de, para, k, pulo], q.i * 4); M.olha.array.set([q.gira, q.cai, q.tam, q.cabeca], q.i * 4); M.lugar.array[q.i * 4 + 1] = q.y - desce;
      }
      M.pose.needsUpdate = M.olha.needsUpdate = M.lugar.needsUpdate = true;
    }
  }
  // Levantou do assento: os pés estavam no degrau de baixo.
  assentoAlto(q) { return q.pes ?? (q.J === JEITOS.fio ? 0.16 : 0.42); }

  dispose() { for (const M of this.malhas) { M.malha.removeFromParent(); M.malha.geometry.dispose(); M.malha.material.dispose(); M.malha.customDepthMaterial.dispose(); } this.malhas.length = 0; this.lista.length = 0; }
}

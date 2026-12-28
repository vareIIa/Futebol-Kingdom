// O que mexe com o vento e o que brilha, cada um num desenho só.
//
//   const F = new Folhas()        F.copa(x, y, z, rx, ry, rz, n, { tipo, cor, tam })   folhagem de árvore ou arbusto
//                                 F.varal(a, b, barriga, n, cores)                      bandeirinhas de ponta a ponta
//                                 F.pano(x, y, z, w, h, cor, { ry, rx })                roupa, toalha, cortina presa em cima
//   const B = new Brilhos()       B.poe(x, y, z, tamanho, cor, forca, { sempre })       halo de lâmpada
//                                 (sempre: aceso a qualquer hora · dia: só com as lâmpadas apagadas)
//                                 B.facho(a, b, r0, r1, cor, forca)                     feixe de refletor ou de janela
import * as THREE from 'three';
import { rng, tagEnv } from '../env/common.js';
import { pintada } from '../../jogos/monta.js';
import { FIM_FRAG, LUZ_FRAG, LUZ_VERT, comuns } from './luz.js';

export const FOLHA = { manga: 0, miuda: 1, espada: 2, capim: 3 };
let folhas = null;
// Quatro ramos num mapa: folha comprida de mangueira, folha miúda, planta de vaso, capim.
function mapaDeFolhas() {
  return folhas ||= pintada(1024, 256, (g) => {
    const r = rng(12), lamina = (x, y, a, c, l, t) => { g.save(); g.translate(x, y); g.rotate(a); const v = g.createLinearGradient(0, -l / 2, 0, l / 2); v.addColorStop(0, `rgb(${t * 0.80},${t * 0.86},${t * 0.72})`); v.addColorStop(0.5, `rgb(${t},${t},${t * 0.92})`); v.addColorStop(0.54, `rgb(${t * 0.66},${t * 0.72},${t * 0.6})`); v.addColorStop(1, `rgb(${t * 0.86},${t * 0.9},${t * 0.76})`); g.fillStyle = v; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(c * 0.35, -l, c, 0); g.quadraticCurveTo(c * 0.35, l, 0, 0); g.fill(); g.restore(); };
    for (let i = 0; i < 46; i++) { const a = r() * 6.283, d = r() * 34; lamina(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, a + (r() - 0.5) * 1.1, 58 + r() * 34, 11 + r() * 5, 130 + r() * 125); }
    for (let i = 0; i < 130; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 104; lamina(384 + Math.cos(a) * d, 128 + Math.sin(a) * d, r() * 6.283, 20 + r() * 14, 9 + r() * 4, 120 + r() * 135); }
    for (let i = 0; i < 17; i++) lamina(640 + (r() - 0.5) * 36, 250, -Math.PI / 2 + (r() - 0.5) * 1.5, 150 + r() * 90, 13 + r() * 6, 130 + r() * 120);
    for (let i = 0; i < 70; i++) lamina(896 + (r() - 0.5) * 170, 254, -Math.PI / 2 + (r() - 0.5) * 0.9, 80 + r() * 150, 5 + r() * 3, 130 + r() * 120);
  });
}

const VERT = /* glsl */`
  ${LUZ_VERT}
  attribute vec3 aCor; attribute vec2 aBal; varying vec2 vUv; varying vec3 vNm, vCor;
  // aBal: quanto balança (m) e a fase. A rajada passa pela rua de um lado ao outro.
  void main() {
    float s = uT * 1.7 + aBal.y, r = 0.55 + 0.45 * sin(uT * 0.31 + position.x * 0.12);
    vec3 transformed = position + aBal.x * r * vec3(0.5 * sin(s * 0.83), 0.22 * sin(s * 2.1 + 1.0), 0.8 * sin(s) + 0.3 * sin(s * 2.7)), n = normalize(normal + vec3(0.0, 0.0, aBal.x * r * 1.6 * cos(s))); vec3 transformedNormal = normalMatrix * n;
    vNm = n; vUv = uv; vCor = pow(aCor, vec3(2.2));
    FECHA_VERT
    #include <shadowmap_vertex>
    #include <fog_vertex>
  }`;
const FRAG = /* glsl */`
  ${LUZ_FRAG}
  uniform sampler2D tFolha; varying vec2 vUv; varying vec3 vNm, vCor;
  void main() {
    vec3 cor = vCor, N = normalize(vNm), V = normalize(cameraPosition - vP); bool folha = vUv.x >= 0.0;
    if (folha) { vec4 f = texture2D(tFolha, vUv); if (f.a < 0.45) discard; cor *= f.rgb / max(f.a, 0.3) * 1.3; } else if (dot(N, V) < 0.0) N = -N;
    // Contra a luz, a folha e o pano fino deixam passar um pouco dela.
    float tras = max(0.0, -dot(normalize((viewMatrix * vec4(N, 0.0)).xyz), directionalLights[0].direction)); float s = sombra();
    vec3 c = acende(cor, N, V, 0.8, 0.0, folha ? 0.45 + 0.55 * clamp(0.5 + 0.7 * N.y, 0.0, 1.0) : 0.9, s) + cor * directionalLights[0].color * (tras * s * 0.35 * RECIPROCAL_PI);
    gl_FragColor = vec4(c * uTom, 1.0);
    ${FIM_FRAG}
  }`;

export class Folhas {
  constructor() { this.P = []; this.N = []; this.U = []; this.C = []; this.B = []; this.I = []; this.R = rng(77); this.c = new THREE.Color(); }
  // Quatro cantos (de baixo à esquerda, em roda), normal, balanço de cada um.
  quadro(q, n, cor, uv, bal, fase, claro = 1) {
    const o = this.P.length / 3, h = this.c.set(cor).getHex(); for (let i = 0; i < 4; i++) { this.P.push(...q[i]); this.N.push(...n); this.U.push(...(uv ? uv[i] : [-1, 0])); this.C.push(((h >> 16) & 255) / 255 * claro, ((h >> 8) & 255) / 255 * claro, (h & 255) / 255 * claro); this.B.push(Array.isArray(bal) ? bal[i] : bal, fase); } this.I.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  ramo(x, y, z, n, tam, cor, tipo, bal, claro) {
    const R = this.R, a = R() * 6.283, up = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], t = [up[1] * n[2] - up[2] * n[1], up[2] * n[0] - up[0] * n[2], up[0] * n[1] - up[1] * n[0]], l = Math.hypot(...t) || 1, T = t.map((v) => v / l), S = [n[1] * T[2] - n[2] * T[1], n[2] * T[0] - n[0] * T[2], n[0] * T[1] - n[1] * T[0]], c = Math.cos(a) * tam, s = Math.sin(a) * tam, k = (R() - 0.5) * 0.9 * tam;
    const pt = (u, v) => [0, 1, 2].map((i) => [x, y, z][i] + T[i] * (u * c - v * s) + S[i] * (u * s + v * c) + n[i] * (u * k)), u0 = tipo * 0.25 + 0.004, u1 = tipo * 0.25 + 0.246;
    this.quadro([pt(-1, -1), pt(1, -1), pt(1, 1), pt(-1, 1)], n, cor, [[u0, 0], [u1, 0], [u1, 1], [u0, 1]], bal, R() * 6.283, claro);
  }
  // Bola irregular de folhas; por dentro mais escura.
  copa(x, y, z, rx, ry, rz, n, { tipo = FOLHA.manga, cor = [0x2f5a2a, 0x3d6b2e, 0x24481f], tam = 0.42, bal = 0.05 } = {}) {
    const R = this.R; for (let i = 0; i < n; i++) { const h = 1 - 2 * ((i + 0.5) / n), t = i * 2.39996 + R(), w = Math.sqrt(Math.max(0, 1 - h * h)), d = i % 4 === 0 ? 0.62 : 0.86 + 0.2 * R(), v = [Math.cos(t) * w, h, Math.sin(t) * w]; this.ramo(x + v[0] * rx * d, y + v[1] * ry * d, z + v[2] * rz * d, [v[0], v[1] * 0.8 + 0.2, v[2]].map((q, _, A) => q / Math.hypot(...A)), tam * (0.75 + 0.5 * R()), cor[Math.floor(R() * cor.length)], tipo, bal * (0.6 + 0.8 * R()), (d < 0.7 ? 0.55 : 0.85 + 0.25 * R()) * (0.78 + 0.28 * Math.max(0, h))); }
  }
  // Planta de vaso ou capim: ramos em pé, cruzados.
  planta(x, y, z, alto, { tipo = FOLHA.espada, cor = 0x4d7a3a, larg = alto * 0.7, n = 3 } = {}) { for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI + this.R() * 0.6, c = Math.cos(a) * larg / 2, s = Math.sin(a) * larg / 2, u0 = tipo * 0.25 + 0.004, u1 = tipo * 0.25 + 0.246; this.quadro([[x - c, y, z - s], [x + c, y, z + s], [x + c, y + alto, z + s], [x - c, y + alto, z - s]], [-s * 0.3, 0.9, c * 0.3], cor, [[u0, 0], [u1, 0], [u1, 1], [u0, 1]], [0, 0, 0.05 * alto, 0.05 * alto], this.R() * 6.283); } }
  // Fio com bandeirinhas de papel; devolve os pontos do fio.
  varal(a, b, barriga, n, cores, { tam = 0.2, bal = 0.05 } = {}) {
    const pt = (u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - 4 * barriga * u * (1 - u), a[2] + (b[2] - a[2]) * u], l = Math.hypot(b[0] - a[0], b[2] - a[2]), ux = (b[0] - a[0]) / l, uz = (b[2] - a[2]) / l;
    for (let i = 0; i < n; i++) { const [x, y, z] = pt((i + 0.5) / n), w = tam / 2, h = tam * 1.25, cor = cores[i % cores.length], f = this.R() * 6.283, c = [x, y - h * 0.72, z]; // rabo de andorinha: dois bicos
      for (const s of [-1, 1]) this.quadro([[x + ux * w * s, y - h, z + uz * w * s], c, [x, y, z], [x + ux * w * s, y, z + uz * w * s]], [-uz, 0, ux], cor, null, [bal, bal * 0.7, 0, 0], f); }
    return Array.from({ length: 17 }, (_, i) => pt(i / 16));
  }
  // Pano preso pela beira de cima.
  pano(x, y, z, w, h, cor, { ry = 0, bal = 0.07, faixas = null } = {}) {
    const c = Math.cos(ry), s = Math.sin(ry), nu = Math.max(1, Math.round(w / 0.3)), nv = Math.max(1, Math.round(h / 0.3)), f = this.R() * 6.283, pt = (i, j) => { const u = (i / nu - 0.5) * w, v = (j / nv) * h, q = Math.sin(i * 1.9 + f) * 0.03 * (j / nv); return [x + c * u + s * q, y - v, z - s * u + c * q]; };
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) this.quadro([pt(i, j + 1), pt(i + 1, j + 1), pt(i + 1, j), pt(i, j)], [s + c * 0.25 * Math.cos(i * 1.9 + f), 0, c], faixas ? faixas[(faixas.v ? j : i) % faixas.length] : cor, null, [bal * (j + 1) / nv, bal * (j + 1) / nv, bal * j / nv, bal * j / nv], f + i * 0.35);
  }
  malha(U) {
    if (!this.I.length) return null; const g = new THREE.BufferGeometry(); g.setIndex(this.I); for (const [k, l, t] of [['position', this.P, 3], ['normal', this.N, 3], ['uv', this.U, 2], ['aCor', this.C, 3], ['aBal', this.B, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(l, t)); g.computeBoundingSphere();
    const mapa = mapaDeFolhas(), m = tagEnv(new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'folhas', vertexShader: VERT, fragmentShader: FRAG, uniforms: comuns(U, { tFolha: { value: mapa } }), lights: true, fog: true, side: THREE.DoubleSide })));
    m.customDepthMaterial = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { tFolha: { value: mapa } }, vertexShader: 'varying vec2 vUv, vZ; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); vZ = gl_Position.zw; }', fragmentShader: '#include <packing>\nuniform sampler2D tFolha; varying vec2 vUv, vZ; void main() { if (vUv.x >= 0.0 && texture2D(tFolha, vUv).a < 0.45) discard; gl_FragColor = packDepthToRGBA(0.5 * vZ.x / vZ.y + 0.5); }' });
    m.castShadow = m.receiveShadow = true; m.name = 'folhas'; return m;
  }
}

// Halos e fachos: só somam luz na imagem. sempre: 1 aceso de dia também.
export class Brilhos {
  constructor() { this.A = []; this.B = []; this.D = []; this.c = new THREE.Color(); }
  // A malha é uma só: cada peça tem quatro cantos, e o tipo dela diz como a placa a estica.
  peca(a, b, dado, cor, forca, { sempre = false, dia = false } = {}) { this.c.set(cor); for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { this.A.push(...a, u); this.B.push(...b, v); this.D.push(...dado, this.c.r * forca, this.c.g * forca, this.c.b * forca, dia ? 2 : sempre ? 1 : 0); } }
  poe(x, y, z, tam, cor, forca = 1, op) { this.peca([x, y, z], [x, y, z], [tam, 0], cor, forca, op); }
  facho(a, b, r0, r1, cor, forca = 0.1, op) { this.peca(a, b, [r0, r1], cor, forca, op); }
  malha(U) {
    const n = this.A.length / 4; if (!n) return null; const I = []; for (let i = 0; i < n; i += 4) I.push(i, i + 1, i + 2, i, i + 2, i + 3);
    const g = new THREE.BufferGeometry(); g.setIndex(I); g.setAttribute('position', new THREE.Float32BufferAttribute(this.A.filter((_, i) => i % 4 < 3), 3)); for (const [k, l, t] of [['aA', this.A, 4], ['aB', this.B, 4]]) g.setAttribute(k, new THREE.Float32BufferAttribute(l, t));
    const D = new THREE.InterleavedBuffer(new Float32Array(this.D), 6); g.setAttribute('aR', new THREE.InterleavedBufferAttribute(D, 2, 0)); g.setAttribute('aLuz', new THREE.InterleavedBufferAttribute(D, 4, 2));
    const m = tagEnv(new THREE.Mesh(g, new THREE.ShaderMaterial({
      name: 'brilhos', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uAceso: U.uAceso, uT: U.uT },
      vertexShader: /* glsl */`
        attribute vec4 aA, aB, aLuz; attribute vec2 aR; uniform float uAceso; varying vec2 vQ; varying vec3 vC; varying float vTipo;
        void main() {
          vec3 A = (modelMatrix * vec4(aA.xyz, 1.0)).xyz, B = (modelMatrix * vec4(aB.xyz, 1.0)).xyz; float t = step(0.0, aB.w); vQ = vec2(aA.w, aB.w); vC = aLuz.rgb * (aLuz.w > 1.5 ? 1.0 - min(1.0, uAceso) : mix(uAceso, 1.0, aLuz.w)); bool facho = distance(aA.xyz, aB.xyz) > 0.01; vTipo = facho ? 1.0 : 0.0; vec4 p;
          if (facho) { vec3 c = mix(A, B, t), e = normalize(B - A), l = normalize(cross(e, cameraPosition - c)); p = viewMatrix * vec4(c + l * aA.w * mix(aR.x, aR.y, t), 1.0); vQ.y = t; vC *= smoothstep(0.02, 0.35, length(cross(e, normalize(cameraPosition - c)))); }
          else { p = viewMatrix * vec4(A, 1.0); p.xy += vQ * aR.x; p.xyz *= 1.0 - min(0.5, 0.35 / max(1.0, -p.z)); }
          gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: /* glsl */`
        varying vec2 vQ; varying vec3 vC; varying float vTipo;
        void main() { float a; if (vTipo > 0.5) { a = (1.0 - vQ.x * vQ.x); a *= a * pow(max(0.0, 1.0 - vQ.y), 1.3) * smoothstep(0.0, 0.03, vQ.y); } else { float r = length(vQ); a = max(0.0, 1.0 - r); a = a * a * (0.35 + 2.2 * a * a * a); } if (a < 0.002) discard; gl_FragColor = vec4(vC * a, 1.0);
          #include <tonemapping_fragment>
          // Sem passar para sRGB: no nível baixo a soma cai direto na tela, e a conversão dobraria a luz fraca.
        }`,
    }))); m.renderOrder = 6; m.frustumCulled = false; m.name = 'brilhos'; return m;
  }
}

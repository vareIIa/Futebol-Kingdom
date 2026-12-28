// A beira da quadra: a tela que segura a bola por cima do muro e a resposta da parede à bolada.
//
// A face onde a bola bate fica exatamente em |z| = meia largura e |x| = meio comprimento (sim/rua.js).
// Até a altura do muro de cada lado, quem responde é ele: treme (luz.js, treme), solta pó e fica com a
// marca. Acima, a tela ondula. Do lado da câmera ela só aparece em volta da batida, senão seria uma
// grade na frente do jogo inteiro.
import * as THREE from 'three';
import { tagEnv } from '../env/common.js';
import { GLSL_MATERIA, camada } from './materia.js';
import { BATIDAS, FIM_FRAG, LUZ_FRAG, LUZ_VERT, comuns } from './luz.js';

const MARCAS = 48;
export const TETO = 6; // até onde a bola sobe na quadra de parede (config.js, RUA.teto)

export class Beira {
  // tiras: onde pôr tela, se não for em volta da quadra inteira (o futsal só tem atrás dos gols).
  // muro: altura do que é sólido em cada lado: { fundo (-z), frente (+z), lado (±x) } · tela: { cor, malha (m), fio (m), alfa, ate, amassa: quanto o arame já cedeu para fora (m) }
  constructor(cena, U, tMat, C, solo, { muro, tela = {}, marca = 0x2a2622, tiras = null }) {
    this.U = U; this.C = C; this.solo = solo; this.muro = muro; this.i = 0; this.im = 0;
    const { cor = 0xcfd3d0, malha = 0.11, fio = 0.003, alfa = 0.5, ate = 5.2, amassa = 0 } = tela, HL = C.halfLength, HW = C.halfWidth;
    if (alfa > 0) {
      // Uma tira por lado, em quadros de meio metro para poder ondular. O quarto número diz se ela está sempre à vista.
      const P = [], N = [], T = [], I = [], tira = (a, b, y0, n, base) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), nu = Math.ceil(l / 0.5), nv = Math.ceil((ate - y0) / 0.5), o = P.length / 3; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, y = y0 + ((ate - y0) * j) / nv; P.push(a[0] + (b[0] - a[0]) * u, y, a[1] + (b[1] - a[1]) * u); N.push(n[0], 0, n[1]); T.push(l * u, y, base); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = o + j * (nu + 1) + i; I.push(k, k + 1, k + nu + 2, k, k + nu + 2, k + nu + 1); } };
      for (const t of tiras || [[[-HL, -HW], [HL, -HW], muro.fundo, [0, 1], 1], [[-HL, HW], [HL, HW], muro.frente, [0, -1], 0], ...[-1, 1].map((s) => [[s * HL, -HW], [s * HL, HW], muro.lado, [-s, 0], 1])]) tira(...t);
      const g = new THREE.BufferGeometry(); g.setIndex(I); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aTela', new THREE.Float32BufferAttribute(T, 3));
      this.tela = tagEnv(new THREE.Mesh(g, new THREE.ShaderMaterial({
        name: 'tela', transparent: true, depthWrite: false, side: THREE.DoubleSide, lights: true, fog: true, uniforms: comuns(U, { uCor: { value: new THREE.Color(cor) }, uMalha: { value: new THREE.Vector3(malha, fio, alfa) }, uAmassa: { value: amassa }, uBoca: { value: new THREE.Vector3(HL + 0.3, C.goalHalfWidth, C.goalHeight) } }),
        vertexShader: /* glsl */`
          ${LUZ_VERT}
          attribute vec3 aTela; uniform float uAmassa; varying vec3 vTela; varying float vVe;
          void main() {
            float solta = smoothstep(0.0, 1.2, position.y - 0.8), b = 0.0; vVe = 0.0;
            for (int i = 0; i < ${BATIDAS}; i++) { float t = uT - uBate[i].w; if (t < 0.0 || t > 2.2) continue; float d = distance(position, uBate[i].xyz); b += uForte[i] * exp(-2.4 * t - 0.5 * d * d) * cos(17.0 * t - 3.2 * d) * min(1.0, t * 14.0); vVe += min(1.0, uForte[i] * 30.0) * exp(-0.75 * d * d - 1.6 * t) * min(1.0, t * 20.0); }
            b += 0.35 * uRonco * sin(uT * 71.0 + position.x * 2.6 + position.z * 1.9 + position.y * 3.0);
            float cede = uAmassa * solta * pow(0.5 + 0.5 * sin(aTela.x * 0.83 + position.x * 0.11) * sin(aTela.x * 0.37 + 2.0), 2.0) * sin(min(3.14, aTela.y * 1.05));
            vec3 transformed = position - normal * (b * 9.0 * solta + cede + 0.02 * solta * sin(uT * 0.9 + position.x * 0.8 + position.z * 0.9)), transformedNormal = normalMatrix * normal; vTela = aTela;
            FECHA_VERT
            #include <shadowmap_vertex>
            #include <fog_vertex>
          }`,
        fragmentShader: /* glsl */`
          ${LUZ_FRAG}
          uniform vec3 uCor, uMalha, uBoca; varying vec3 vTela; varying float vVe;
          // Cobertura de um fio de meia largura m num trançado de lado l: fino de longe, não pisca.
          float fio(float x, float l, float m) { float w = max(fwidth(x), 1e-5), d = abs(fract(x / l + 0.5) - 0.5) * l; return clamp(0.5 + (m - d) / w, 0.0, 1.0) - clamp(0.5 - (m + d) / w, 0.0, 1.0); }
          void main() {
            float ve = max(vTela.z * uMalha.z, min(1.0, vVe)); if (ve < 0.01 || (abs(vP.x) < uBoca.x && abs(vP.x) > uBoca.x - 0.6 && abs(vP.z) < uBoca.y && vP.y < uBoca.z)) discard; // (a boca do gol fica livre)
            float a = 1.0 - (1.0 - fio(vTela.x + vTela.y, uMalha.x * 1.414, uMalha.y * 1.414)) * (1.0 - fio(vTela.x - vTela.y, uMalha.x * 1.414, uMalha.y * 1.414));
            gl_FragColor = vec4(uCor * (hemisphereLights[0].skyColor + directionalLights[0].color * 0.35) * RECIPROCAL_PI, a * ve);
            ${FIM_FRAG}
          }`,
      })));
      this.tela.renderOrder = 3; this.tela.name = 'tela'; this.tela.frustumCulled = false; cena.add(this.tela);
    }
    // Marcas da bola no muro.
    const g = new THREE.InstancedBufferGeometry(); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.instanceCount = MARCAS;
    [this.onde, this.jeito] = ['aOnde', 'aJeito'].map((k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MARCAS * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; });
    this.marcas = tagEnv(new THREE.Mesh(g, new THREE.ShaderMaterial({
      name: 'marca-muro', transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, uniforms: { uT: U.uT, tMat: { value: tMat }, uCor: { value: new THREE.Color(marca) } },
      // aOnde: lugar, hora · aJeito: normal (x, z), força, sorte
      vertexShader: 'attribute vec4 aOnde, aJeito; uniform float uT; varying vec2 vQ; varying vec2 vF; void main() { vQ = position.xy; float t = uT - aOnde.w; vF = vec2(aJeito.z * (1.0 - smoothstep(25.0, 60.0, t)), aJeito.w); vec3 p = aOnde.xyz + (vec3(-aJeito.y, 0.0, aJeito.x) * position.x + vec3(0.0, 1.0, 0.0) * position.y) * 0.125 * step(0.01, aJeito.z) + vec3(aJeito.x, 0.0, aJeito.y) * 0.004; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }',
      fragmentShader: /* glsl */`
        ${GLSL_MATERIA} uniform vec3 uCor; varying vec2 vQ; varying vec2 vF;
        void main() { float r = length(vQ), n = texture(tMat, vec3(vQ * 0.2 + vF.y * 7.0, ${camada('ruido')}.0)).b, a = smoothstep(1.0, 0.78, r) * (0.35 + 0.65 * smoothstep(0.35, 0.85, r)) * smoothstep(0.25, 0.7, n); gl_FragColor = vec4(uCor * 0.35, a * vF.x * 0.5);
          ${FIM_FRAG.replace('#include <fog_fragment>', '')} }`,
    }))); this.marcas.frustumCulled = false; this.marcas.renderOrder = 1; this.marcas.name = 'marcas-muro'; cena.add(this.marcas);
  }

  // Evento 'wall' da partida: { speed, x, y, z }.
  bate({ speed, x, y, z }) {
    const { halfLength: HL, halfWidth: HW } = this.C, noLado = HW - Math.abs(z) < HL - Math.abs(x), nx = noLado ? 0 : -Math.sign(x), nz = noLado ? -Math.sign(z) : 0, U = this.U;
    const px = noLado ? x : Math.sign(x) * HL, pz = noLado ? Math.sign(z) * HW : z, alto = noLado ? (z > 0 ? this.muro.frente : this.muro.fundo) : this.muro.lado;
    U.uBate.value[this.i].set(px, y, pz, U.uT.value); U.uForte.value[this.i] = 0.004 + 0.030 * Math.min(1, Math.max(0, (speed - 2.5) / 17)); this.i = (this.i + 1) % BATIDAS;
    if (y > alto) return;
    this.solo.bate(px, y, pz, nx, nz, speed);
    if (speed > 8) { const o = this.im * 4; this.im = (this.im + 1) % MARCAS; this.onde.array.set([px, y, pz, U.uT.value], o); this.jeito.array.set([nx, nz, Math.min(1, speed / 20), Math.random()], o); this.onde.needsUpdate = this.jeito.needsUpdate = true; }
  }
  limpa() { this.jeito.array.fill(0); this.jeito.needsUpdate = true; for (const b of this.U.uBate.value) b.w = -99; }
  dispose() { for (const m of [this.tela, this.marcas]) if (m) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } }
}

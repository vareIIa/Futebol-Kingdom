// Grama com altura, só onde a câmera chega perto e baixa: camadas empilhadas em volta
// dela (cada uma mostra os fios que chegam até ali) e, rente ao chão, onde entre uma
// camada e outra apareceria fatia, fios de verdade. Obedece ao mesmo mapa de dano, às
// mesmas linhas e faixas do chão (chao.js) e some sem estalo com a distância. Da câmera
// de transmissão nada disto é desenhado.
import * as THREE from 'three';
import { tagEnv } from '../common.js';
import { ALTURA, COMUM, LUZ, PISO, comLuz } from './chao.js';
import { LADO } from './texturas.js';

const CAMADAS = { low: 0, medium: 8, high: 12 }, FIOS = { low: 0, medium: 500, high: 1300 };
const RAIO = 13.2;              // até onde vão as camadas (m); somem antes (volume(), chao.js)
const PERTO = 3.8, CANTEIRO = 0.5, MAXC = 96; // até onde vão os fios; lado de cada canteiro deles (m); quantos cabem no quadro
const ALTO = [3.6, 6.2];        // altura da câmera em que o volume começa a sumir e em que já não existe (m)
const f = (v) => Number(v).toFixed(4);

// O que as duas malhas dividem: tom por ponto, luz pronta por vértice (a normal é a do
// chão, igual em todo o campo) e a sombra do sol numa leitura só, tremida pelo fio.
const PARS_V = /* glsl */`
  #include <common>
  #include <fog_pars_vertex>
  #include <lights_pars_begin>
  #ifdef USE_SHADOWMAP
    uniform mat4 directionalShadowMatrix[NUM_DIR_LIGHT_SHADOWS]; varying vec3 vSombra;
  #endif
  flat varying vec3 vSolta, vSol;
  ${COMUM} ${LUZ}
  void luz(vec3 w) {
    vec3 N = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz); vSolta = luzSolta(N); vSol = luzSol(N);
    #ifdef USE_SHADOWMAP
      vSombra = (directionalShadowMatrix[0] * vec4(w, 1.0)).xyz;
    #endif
  }`;
const PARS_F = /* glsl */`
  #include <common>
  #include <packing>
  #include <fog_pars_fragment>
  #ifdef USE_SHADOWMAP
    uniform sampler2D directionalShadowMap[NUM_DIR_LIGHT_SHADOWS]; varying vec3 vSombra;
  #endif
  flat varying vec3 vSolta, vSol;
  // Verde de cada fio: os mesmos do chão visto de cima (texturas.js).
  vec3 folha(float a, float b) { vec3 c = mix(vec3(0.055, 0.102, 0.025), vec3(0.124, 0.170, 0.046), a); return mix(c, vec3(0.215, 0.185, 0.090), step(0.94, b) * 0.7); }
  float sombra(vec2 treme) {
    float r = 1.0;
    #ifdef USE_SHADOWMAP
      vec2 s = vSombra.xy + treme / vec2(textureSize(directionalShadowMap[0], 0));
      if (s.x > 0.0 && s.x < 1.0 && s.y > 0.0 && s.y < 1.0) r = step(vSombra.z - 0.0006, unpackRGBAToDepth(texture2D(directionalShadowMap[0], s)));
    #endif
    return r;
  }`;
const FIM = /* glsl */`
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>`;

const CAMADA = {
  vertexShader: /* glsl */`
    ${PARS_V}
    uniform vec3 uOlho; uniform float uCamadas;
    varying vec3 vP; varying vec3 vTom; varying vec3 vAcima; // altura da camada (0 a 1), quanto do volume aparece aqui e quanto o pé escurece
    void main() {
      float h = 1.0 - (float(gl_InstanceID) + 0.5) / uCamadas; // de cima para baixo: a de cima esconde as outras
      vec3 w = vec3(uOlho.x + position.x, 0.0, uOlho.z + position.y);
      float longe = distance(w, uOlho), v = volume(longe); w.y = 0.001 + (${f(PISO)} + h * ${f(ALTURA)}) * smoothstep(0.0, 0.5, v);
      vec4 rm = textureLod(tRuido, vec2(w.z, -w.x) * 0.043 + 0.37, 1.0), rs = textureLod(tRuido, w.xz * 0.0105 + 0.13, 0.0);
      vP = w; vAcima = vec3(h, v, fundo(longe)); vTom = vec3(rs.r, rm.r, smoothstep(1.3, 3.8, longe)); // de perto as camadas ficam baixas: quem aparece são os fios
      luz(w);
      vec4 mvPosition = viewMatrix * vec4(w, 1.0); gl_Position = v > 0.0 ? projectionMatrix * mvPosition : vec4(0.0, 0.0, 2.0, 1.0);
      #include <fog_vertex>
    }`,
  fragmentShader: /* glsl */`
    ${PARS_F} ${COMUM}
    uniform sampler2D tHaste; uniform float uCamadas;
    varying vec3 vP; varying vec3 vTom; varying vec3 vAcima;
    void main() {
      vec2 p = vP.xz; float h = vAcima.x; vec3 V = normalize(cameraPosition - vP);
      vec4 rt = texture2D(tRuido, p * 0.61), D = dano(texture2D(tDano, p * MAPA + 0.5));
      float amassa = min(1.0, length(D.xy)), ralo = D.w * 1.35 - 0.06; // onde a terra aparece os fios rareiam, um a um
      vec2 deita = corte(p + (rt.br - 0.5) * 0.09, 0.05);
      // O fio sobe torto: para o lado do corte, da marca e um pouco para onde a moita quer.
      const float MAPAS = ${f(ALTURA / LADO.haste)}; // de altura de fio para lado da textura
      vec2 torto = (deita * 0.28 + D.xy * 1.3 + (rt.rg - 0.5) * 0.9) * MAPAS, u = p / ${f(LADO.haste)} - torto * h, ux = dFdx(u), uy = dFdy(u);
      vec4 s = textureGrad(tHaste, u, ux, uy);
      float cresce = (0.72 + 0.42 * rt.b) * (1.0 - 0.92 * smoothstep(0.12, 0.9, amassa + 0.35 * (rt.b - 0.5) * amassa)) * smoothstep(0.0, 0.6, vAcima.y) * mix(0.66, 1.0, vTom.z);
      float alto = s.r * cresce * step(ralo, s.b * 0.999), borda = max(fwidth(alto), 0.02), a = clamp((alto - h) / borda + 0.5, 0.0, 1.0);
      // De perto se veria o degrau de uma camada para a outra: a vista desce por dentro dela, em mais dois passos, até achar um fio.
      if (vTom.z < 0.95) {
        vec2 desce = torto - V.xz / max(V.y, 0.22) * MAPAS; float topo = h;
        for (float k = 1.0; k < 2.5; k++) {
          float d = k / (3.0 * uCamadas), h2 = topo - d; if (a > 0.9 || h2 < 0.01) break;
          vec4 s2 = textureGrad(tHaste, u + desce * d, ux, uy); float alto2 = s2.r * cresce * step(ralo, s2.b * 0.999), a2 = clamp((alto2 - h2) / borda + 0.5, 0.0, 1.0);
          if (a2 > a) { a = a2; s = s2; alto = alto2; h = h2; }
        }
      }
      if (a < 0.1) discard;
      float sobe = clamp(h / max(0.2, alto), 0.0, 1.0);
      vec3 cor = folha(s.g, s.b) * tom(vTom.x, vTom.y, rt.b) * mix(1.0, mix(0.42, mix(1.0, 1.95, vTom.z), sobe * (0.5 + 0.5 * h / mix(0.66, 1.0, vTom.z))), vAcima.z) * brilho(mix(deita, D.xy * 3.6, smoothstep(0.04, 0.8, amassa)), V);
      vec3 L = linhas(p - (rt.rg - 0.5) * 0.02); if (L.x < MEIA + 0.01) cor = mix(cor, vec3(0.70, 0.71, 0.66) * mix(0.45, 1.0, sobe), step(L.x + (s.g - 0.5) * 0.02, MEIA) * 0.94 * (1.0 - 0.55 * smoothstep(0.02, 0.5, D.w)));
      float contra = max(0.0, -dot(V.xz, uSol.xy)); contra *= contra * sobe;
      gl_FragColor = vec4(cor * (vSolta + vSol * sombra((s.gb - 0.5) * 3.0) * (1.0 + contra * vec3(0.9, 0.8, 0.15))), a);
      ${FIM}
    }`,
};

const FIO = {
  vertexShader: /* glsl */`
    ${PARS_V}
    attribute vec4 aFio, aJeito; // raiz no canteiro (xy), altura, largura; rumo, curva, dois sorteios
    attribute vec3 aCanteiro;    // centro no campo e giro
    uniform vec3 uOlho; uniform float uPonto; // metros por ponto da tela a 1 m
    varying vec3 vP; flat varying vec4 vCor; varying vec2 vS; flat varying vec2 vJ;
    void main() {
      float cg = cos(aCanteiro.z), sg = sin(aCanteiro.z); mat2 G = mat2(cg, sg, -sg, cg);
      vec2 raiz = aCanteiro.xy + G * aFio.xy;
      float longe = distance(vec3(raiz.x, 0.0, raiz.y), uOlho);
      vec4 D = dano(textureLod(tDano, raiz * MAPA + 0.5, 0.0)), rt = textureLod(tRuido, raiz * 0.61, 1.0), rm = textureLod(tRuido, vec2(raiz.y, -raiz.x) * 0.043 + 0.37, 1.0), rs = textureLod(tRuido, raiz * 0.0105 + 0.13, 0.0);
      float amassa = min(1.0, length(D.xy)), t = position.y;
      // Some aos poucos, um fio de cada vez; e não nasce onde a terra está à mostra.
      float fica = uVol * clamp((1.0 - smoothstep(${f(PERTO * 0.5)}, ${f(PERTO)}, longe)) * 1.4 - aJeito.z * 0.4, 0.0, 1.0) * step(D.w * 1.35 - 0.06, aJeito.w);
      vec2 deita = corte(raiz, 0.05), e = vec2(cos(aJeito.x), sin(aJeito.x));
      float alt = ${f(ALTURA)} * aFio.z * (0.78 + 0.40 * rt.b) * fica * (1.0 - 0.70 * smoothstep(0.25, 0.9, amassa));
      // Inclina com o corte e com a marca; a curva pesa na ponta.
      vec2 tomba = (deita * 0.25 + e * 0.75 + D.xy * 2.6) * alt * (0.35 * t + 0.65 * t * t);
      vec3 w = vec3(raiz.x + tomba.x, 0.0, raiz.y + tomba.y); w.y = alt * (t - 0.22 * t * t * aJeito.y) + ${f(PISO)} * fica;
      vec3 V = normalize(uOlho - w); vec2 lado = normalize(vec2(-V.z, V.x) + 0.7 * vec2(-e.y, e.x));
      float larg = max(aFio.w, longe * uPonto * 0.55) * step(1e-4, fica) * (1.0 - 0.94 * t * t);
      w.xz += lado * position.x * larg;
      float tinta = step(linhas(raiz).x + (aJeito.w - 0.5) * 0.016, MEIA) * (1.0 - 0.55 * smoothstep(0.02, 0.5, D.w));
      vCor = vec4(tom(rs.r, rm.r, rt.b) * brilho(mix(deita, D.xy * 3.6, smoothstep(0.04, 0.8, amassa)), V), tinta);
      vP = w; vS = vec2(position.x, t); vJ = aJeito.zw; luz(w);
      vec4 mvPosition = viewMatrix * vec4(w, 1.0); gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`,
  fragmentShader: /* glsl */`
    ${PARS_F}
    varying vec3 vP; flat varying vec4 vCor; varying vec2 vS; flat varying vec2 vJ; uniform vec3 uSol;
    void main() {
      // (Fio mais fino que um ponto da tela: o que vem do vértice passa da ponta, e acenderia um ponto branco.)
      vec3 V = normalize(cameraPosition - vP); vec2 S = clamp(vS, vec2(-1.0, 0.0), vec2(1.0));
      vec3 cor = folha(vJ.x, fract(vJ.y * 7.31)) * vCor.rgb * (1.0 + 0.16 * S.x) * (1.0 - 0.14 * smoothstep(0.5, 0.0, abs(S.x)));
      cor = mix(cor, vec3(0.70, 0.71, 0.66), vCor.w * 0.94) * mix(0.38, mix(1.65, 1.2, vCor.w), S.y);
      float contra = max(0.0, -dot(V.xz, uSol.xy)); contra *= contra * S.y;
      gl_FragColor = vec4(cor * (vSolta + vSol * sombra((vJ - 0.5) * 2.5) * (1.0 + contra * vec3(0.9, 0.8, 0.15))), 1.0);
      ${FIM}
    }`,
};

// Disco em volta da câmera, com malha mais fina perto dela.
function disco() {
  const P = [], I = [], A = 40, N = 14;
  for (let r = 0; r <= N; r++) for (let a = 0; a < A; a++) { const d = RAIO * (0.02 + 0.98 * (r / N) ** 1.6), w = a / A * Math.PI * 2; P.push(Math.cos(w) * d, Math.sin(w) * d, 0); }
  for (let r = 0; r < N; r++) for (let a = 0; a < A; a++) { const b = (a + 1) % A, i = r * A; I.push(i + a, i + b, i + A + a, i + A + a, i + b, i + A + b); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.instanceCount = 0;
  return g;
}
// Um canteiro de n fios (três triângulos cada), repetido e girado em volta da câmera.
function canteiro(n) {
  const g = new THREE.InstancedBufferGeometry(), P = [], F = [], J = [], I = []; let s = 7;
  const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < n; i++) {
    const a = [(r() - 0.5) * CANTEIRO, (r() - 0.5) * CANTEIRO, 0.70 + 0.55 * r(), 0.0013 + 0.0010 * r()], j = [r() * 6.283, r(), r(), r()], k = P.length / 3;
    P.push(-1, 0, 0, 1, 0, 0, -1, 0.5, 0, 1, 0.5, 0, 0, 1, 0); I.push(k, k + 1, k + 2, k + 2, k + 1, k + 3, k + 2, k + 3, k + 4);
    for (let q = 0; q < 5; q++) { F.push(...a); J.push(...j); }
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aFio', new THREE.Float32BufferAttribute(F, 4)); g.setAttribute('aJeito', new THREE.Float32BufferAttribute(J, 4)); g.setIndex(I);
  const c = new THREE.InstancedBufferAttribute(new Float32Array(MAXC * 3), 3); c.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aCanteiro', c); g.instanceCount = 0;
  return g;
}

const _d = new THREE.Vector3(), _o = new THREE.Vector3();
export class Volume {
  constructor(scene, U) {
    this.U = U; this.camadas = 0; this.fios = 0; this.aquece = 0;
    this.V = { uOlho: { value: new THREE.Vector3() }, uCamadas: { value: 1 }, uPonto: { value: 0.001 } };
    // A borda do fio sai macia pelo MSAA (alphaToCoverage); a mistura só protege a
    // transparência do quadro, que tem de continuar cheia.
    const mat = (sh, mais) => new THREE.ShaderMaterial({ ...sh, uniforms: comLuz(U, this.V), lights: true, fog: true, side: THREE.DoubleSide, ...mais });
    const cheio = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
    this.disco = new THREE.Mesh(disco(), mat(CAMADA, { alphaToCoverage: true, ...cheio }));
    this.fio = new THREE.Mesh(canteiro(FIOS.high), mat(FIO));
    this.fio.renderOrder = -2; this.disco.renderOrder = -1; // antes do chão, que fica quase todo escondido
    for (const m of [this.fio, this.disco]) { m.frustumCulled = false; m.receiveShadow = true; scene.add(tagEnv(m)); }
  }

  setQuality(q) {
    this.camadas = CAMADAS[q]; this.fios = FIOS[q]; this.V.uCamadas.value = Math.max(1, CAMADAS[q]);
    this.fio.geometry.setDrawRange(0, FIOS[q] * 9);
    this.disco.visible = this.fio.visible = this.camadas > 0;
    this.aquece = 3; // uns quadros com uma cópia que não aparece: o sombreador fica pronto antes da primeira repetição
  }

  // Antes de cada desenho: onde a câmera está. Devolve quanto a grama subiu ali (m).
  view(renderer, cam) {
    if (!this.camadas) { this.U.uVol.value = 0; return 0; }
    const e = cam.matrixWorld.elements, y = e[13], v = 1 - THREE.MathUtils.smoothstep(y, ALTO[0], ALTO[1]);
    this.U.uVol.value = v;
    const D = this.disco.geometry, F = this.fio.geometry;
    if (v <= 0) { D.instanceCount = F.instanceCount = this.aquece > 0 ? 1 : 0; if (this.aquece > 0) this.aquece--; return 0; }
    this.V.uOlho.value.set(e[12], y, e[14]);
    this.V.uPonto.value = 2 * Math.tan(cam.fov * Math.PI / 360) / renderer.domElement.height;
    D.instanceCount = this.camadas;
    // Canteiros à frente da câmera, dos mais perto para fora.
    const C = F.attributes.aCanteiro, A = C.array, R = Math.ceil(PERTO / CANTEIRO), cx = Math.floor(e[12] / CANTEIRO), cz = Math.floor(e[14] / CANTEIRO);
    let n = 0;
    if (y < PERTO) {
      _d.set(-e[8], 0, -e[10]); if (_d.lengthSq() > 1e-6) _d.normalize();
      const abre = Math.cos(Math.min(1.5, Math.atan(Math.tan(cam.fov * Math.PI / 360) * cam.aspect) + 0.12)), cego = e[9] > 0.75; // olhando para baixo, o lado não diz o que está no quadro
      for (let i = -R; i <= R; i++) for (let j = -R; j <= R && n < MAXC; j++) {
        const x = (cx + i + 0.5) * CANTEIRO, z = (cz + j + 0.5) * CANTEIRO; _o.set(x - e[12], 0, z - e[14]);
        const d = _o.length(); if (Math.hypot(d, y) > PERTO + 0.4) continue;
        if (!cego && d > 0.8 && _o.dot(_d) + 0.4 < abre * d) continue;
        A[n * 3] = x; A[n * 3 + 1] = z; A[n * 3 + 2] = ((cx + i) * 7 + (cz + j) * 13 & 3) * Math.PI / 2; n++;
      }
      C.needsUpdate = true;
    }
    F.instanceCount = n;
    return v * (PISO + ALTURA * 0.9);
  }
}

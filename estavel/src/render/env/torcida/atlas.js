// Figuras da torcida: as pessoas dos modelos fotografadas uma vez, ao carregar, em 13 poses e
// 5 ângulos. Cada figura guarda forma (normal e luz ambiente) e de que é cada ponto (camisa, pele,
// calça, cabelo): a cor e a luz entram na hora do desenho, uma por torcedor.
import * as THREE from 'three';
import { modelo } from '../../modelos/index.js';
import { posa, POSES } from '../../modelos/pose.js';

export const GENTE = ['torcedor-01', 'torcedor-02', 'tecnico-01'];
export const SENTADAS = ['sentado', 'atento', 'cruzado', 'palma1', 'palma2'], DEPE = ['parado', 'aplaude1', 'aplaude2', 'festa1', 'festa2', 'punho', 'cachecol', 'lamenta'];
export const ANGULOS = 5, PASSO = (35 * Math.PI) / 180;
const ELEV = 0.14, PXM = 84;                       // câmera um pouco acima; pontos por metro
export const FIG = { w: 96, hs: 120, hp: 192, cols: 21, base: 0.14, W: 2048, H: 0, y0: 0, pxm: PXM };
const linhas = (n) => Math.ceil((GENTE.length * n * ANGULOS) / FIG.cols);
FIG.y0 = linhas(SENTADAS.length) * FIG.hs; FIG.H = FIG.y0 + linhas(DEPE.length) * FIG.hp;

// De que parte do atlas é cada material: camisa, pele, calça, cabelo. O que sobra é claro (tênis, colarinho).
const PARTE = { pele: [0, 1, 0, 0], cabelo: [0, 0, 0, 1], barba: [0, 0, 0, 1], camisa: [1, 0, 0, 0], paleto: [1, 0, 0, 0], calca: [0, 0, 1, 0], cinto: [0, 0, 0, 1] };

function materialFigura() {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, side: THREE.DoubleSide,
    uniforms: { uParte: { value: Array.from({ length: 16 }, () => new THREE.Vector4()) }, uFaixa: { value: 0 } },
    vertexShader: `
      #include <common>
      #include <skinning_pars_vertex>
      attribute vec4 aMat; flat varying int vT; varying vec3 vN; varying float vL; varying vec3 vP;
      void main() {
        vT = int(aMat.x * 255.0 + 0.5); vP = position; vL = aMat.y * (1.0 + 0.55 * (aMat.w * 2.0 - 1.0));
        #include <skinbase_vertex>
        #include <begin_vertex>
        #include <beginnormal_vertex>
        #include <skinnormal_vertex>
        #include <skinning_vertex>
        vN = normalMatrix * objectNormal; gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.0);
      }`,
    fragmentShader: `
      flat in int vT; in vec3 vN; in float vL; in vec3 vP; uniform vec4 uParte[16]; uniform float uFaixa;
      layout(location = 0) out vec4 oForma; layout(location = 1) out vec4 oParte;
      void main() {
        vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0); vec4 p = uParte[vT];
        if (uFaixa > 0.5) p = vec4(step(0.5, fract(vP.x * 5.0)), 0.0, 0.0, 0.0); // cachecol listrado
        oForma = vec4(n.xy * 0.5 + 0.5, clamp(vL, 0.0, 1.0), 1.0); oParte = p;
      }`,
  });
}

// Cachecol esticado entre as mãos, com a barriga do pano.
function cachecol(a, b) {
  const g = new THREE.PlaneGeometry(1, 0.17, 16, 1), P = g.attributes.position, d = new THREE.Vector3().subVectors(b, a), n = P.count, M = new Float32Array(n * 4), J = new Uint16Array(n * 4), W = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const t = P.getX(i) + 0.5, y = P.getY(i), q = Math.sin(t * Math.PI); P.setXYZ(i, a.x + d.x * t, a.y + d.y * t + y - 0.05 * q + 0.05, a.z + d.z * t + 0.03 + 0.03 * q); M[i * 4 + 1] = 0.95; M[i * 4 + 2] = M[i * 4 + 3] = 0.5; W[i * 4] = 1; }
  g.setAttribute('aMat', new THREE.BufferAttribute(M, 4)); g.computeVertexNormals(); return new THREE.Mesh(g, null);
}

// Devolve { forma, parte }: duas texturas. Sem os modelos, null (o estádio fica só com as cadeiras).
// A foto é uma só: o estádio e a arquibancada do kart usam a mesma.
const fotos = new WeakMap();
export function fotografa(renderer) { let f = fotos.get(renderer); if (!f) fotos.set(renderer, f = tira(renderer)); return f; }
async function tira(renderer) {
  const T = await Promise.all(GENTE.map(modelo)); if (T.some((m) => !m)) return null;
  const alvo = new THREE.WebGLRenderTarget(FIG.W, FIG.H, { count: 2, samples: 4, type: THREE.UnsignedByteType, format: THREE.RGBAFormat, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true });
  const cena = new THREE.Scene(), cam = new THREE.OrthographicCamera(-FIG.w / PXM / 2, FIG.w / PXM / 2, 1, 0, 0.1, 20);
  const antes = { alvo: renderer.getRenderTarget(), auto: renderer.autoClear, cor: renderer.getClearColor(new THREE.Color()), a: renderer.getClearAlpha(), sombra: renderer.shadowMap.autoUpdate };
  renderer.shadowMap.autoUpdate = false; renderer.autoClear = false; renderer.setRenderTarget(alvo); renderer.setClearColor(0, 0); alvo.scissorTest = false; alvo.viewport.set(0, 0, FIG.W, FIG.H); renderer.setRenderTarget(alvo); renderer.clear();
  const faixaMat = materialFigura(); faixaMat.uniforms.uFaixa.value = 1; const usados = [faixaMat];
  T.forEach((m, g) => {
    const mat = materialFigura(); usados.push(mat); m.mats.forEach((q, i) => mat.uniforms.uParte.value[i].set(...(q.nome === 'camisa' && m.mats.some((x) => x.nome === 'paleto') ? [0, 0, 0, 0] : PARTE[q.nome] || [0, 0, 0, 0])));
    const b = m.boneco(1, mat); cena.add(b);
    for (const [lista, h, y0] of [[SENTADAS, FIG.hs, 0], [DEPE, FIG.hp, FIG.y0]]) lista.forEach((nome, p) => {
      posa(b, POSES[nome]); let faixa = null;
      if (nome === 'cachecol') { const { B } = b.userData.esq; faixa = cachecol(B.maoD.getWorldPosition(new THREE.Vector3()), B.maoE.getWorldPosition(new THREE.Vector3())); faixa.material = faixaMat; cena.add(faixa); }
      for (let a = 0; a < ANGULOS; a++) {
        const i = (g * lista.length + p) * ANGULOS + a, az = (a - (ANGULOS - 1) / 2) * PASSO, x = (i % FIG.cols) * FIG.w, y = y0 + Math.floor(i / FIG.cols) * h;
        cam.top = h / PXM - FIG.base; cam.bottom = -FIG.base; cam.position.set(Math.sin(az) * Math.cos(ELEV) * 8, Math.sin(ELEV) * 8, Math.cos(az) * Math.cos(ELEV) * 8); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix();
        alvo.viewport.set(x, y, FIG.w, h); renderer.setRenderTarget(alvo); renderer.render(cena, cam);
      }
      if (faixa) { cena.remove(faixa); faixa.geometry.dispose(); }
    });
    cena.remove(b); b.skeleton.dispose();
  });
  alvo.viewport.set(0, 0, FIG.W, FIG.H); renderer.setRenderTarget(antes.alvo); renderer.autoClear = antes.auto; renderer.setClearColor(antes.cor, antes.a); renderer.shadowMap.autoUpdate = antes.sombra; for (const m of usados) m.dispose();
  for (const t of alvo.textures) t.anisotropy = 4;
  return { forma: alvo.textures[0], parte: alvo.textures[1], alvo };
}

// Luz ambiente por ponto: de cada ponto da malha, quanto do céu (e do chão, mais fraco) ele vê.
// A placa desenha a malha de muitas direções, só a profundidade, e cada ponto confere se está
// à mostra. Devolve Float32Array(n), 0 = fresta fechada, 1 = aberto.
import * as THREE from 'three';

let cena = null;
export function luzAmbiente(renderer, { P, I }, N, { direcoes = 320, chao = 0.45, piso = true, tam = 1024, extra = [] } = {}) {
  const n = P.length / 3, W = 1024, H = Math.ceil(n / W);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setIndex(new THREE.BufferAttribute(I, 1)); geo.computeBoundingBox();
  const caixa = geo.boundingBox.clone(); for (const g of extra) { g.computeBoundingBox(); caixa.union(g.boundingBox); }
  const c = caixa.getCenter(new THREE.Vector3()), raio = caixa.getSize(new THREE.Vector3()).length() / 2 * 1.02;
  const cheio = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false }), mundo = new THREE.Scene(); mundo.add(new THREE.Mesh(geo, cheio)); for (const g of extra) mundo.add(new THREE.Mesh(g, cheio));
  const prof = new THREE.DepthTexture(tam, tam, THREE.FloatType); prof.minFilter = prof.magFilter = THREE.NearestFilter;
  const alvo = new THREE.WebGLRenderTarget(tam, tam, { depthTexture: prof, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const soma = new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
  const pts = new THREE.BufferGeometry(); pts.setAttribute('position', new THREE.BufferAttribute(P, 3)); pts.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  const lugar = new Float32Array(n * 2); for (let i = 0; i < n; i++) { lugar[i * 2] = ((i % W) + 0.5) / W * 2 - 1; lugar[i * 2 + 1] = (Math.floor(i / W) + 0.5) / H * 2 - 1; }
  pts.setAttribute('lugar', new THREE.BufferAttribute(lugar, 2));
  const mat = new THREE.ShaderMaterial({
    uniforms: { tProf: { value: prof }, uM: { value: new THREE.Matrix4() }, uD: { value: new THREE.Vector3() }, uE: { value: raio * 0.004 }, uChao: { value: chao }, uPiso: { value: piso ? 1 : 0 } },
    vertexShader: 'attribute vec2 lugar; uniform mat4 uM; uniform vec3 uD; uniform float uE; varying vec3 vP; varying float vW, vA; void main() { vec4 p = uM * vec4(position + normal * uE, 1.0); vP = p.xyz * 0.5 + 0.5; vW = max(dot(normal, uD), 0.0); vA = position.y; gl_Position = vec4(lugar, 0.0, 1.0); gl_PointSize = 1.0; }',
    // Para baixo a luz é a que volta do chão: some para quem está colado nele.
    fragmentShader: 'uniform sampler2D tProf; uniform vec3 uD; uniform float uE, uChao, uPiso; varying vec3 vP; varying float vW, vA; void main() { if (vW <= 0.0) discard; float v = step(vP.z - 0.0008, texture2D(tProf, vP.xy).r); float k = uD.y >= 0.0 ? 1.0 : uChao * (uPiso > 0.5 ? smoothstep(0.0, 0.25, vA) * 0.7 + 0.3 : 1.0); gl_FragColor = vec4(v * vW * k, vW * (uD.y >= 0.0 ? 1.0 : uChao), 0.0, 1.0); }',
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthTest: false, depthWrite: false, transparent: true,
  });
  const nuvem = new THREE.Points(pts, mat); nuvem.frustumCulled = false; const s2 = new THREE.Scene(); s2.add(nuvem);
  const cam = new THREE.OrthographicCamera(-raio, raio, raio, -raio, 0.01, raio * 2.2), nada = new THREE.Camera(), auto = renderer.autoClear, velho = renderer.getRenderTarget();
  renderer.autoClear = false; renderer.setRenderTarget(soma); renderer.setClearColor(0, 0); renderer.clear();
  for (let k = 0; k < direcoes; k++) {
    const y = 1 - (2 * (k + 0.5)) / direcoes, r = Math.sqrt(1 - y * y), a = k * 2.399963229728653, d = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
    cam.up.set(Math.abs(y) > 0.9 ? 1 : 0, Math.abs(y) > 0.9 ? 0 : 1, 0); cam.position.copy(c).addScaledVector(d, raio * 1.1); cam.lookAt(c); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    renderer.setRenderTarget(alvo); renderer.clear(); renderer.render(mundo, cam);
    mat.uniforms.uM.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); mat.uniforms.uD.value.copy(d);
    renderer.setRenderTarget(soma); renderer.render(s2, nada);
  }
  const px = new Float32Array(W * H * 4); renderer.readRenderTargetPixels(soma, 0, 0, W, H, px); renderer.setRenderTarget(velho); renderer.autoClear = auto;
  const A = new Float32Array(n); for (let i = 0; i < n; i++) A[i] = px[i * 4 + 1] > 0 ? px[i * 4] / px[i * 4 + 1] : 1;
  for (const o of [geo, cheio, prof, alvo, soma, pts, mat]) o.dispose();
  return A;
}

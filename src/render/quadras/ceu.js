// Quanto do céu cada ponto do cenário vê: é o que escurece o pé do muro, debaixo do degrau e atrás
// do portão, e assenta as coisas no chão. Calculado uma vez, na placa, ao montar a quadra: a cena é
// olhada de longe, de vários pontos do céu, e cada ponto dela (e do chão) anota de quantos foi visto.
import * as THREE from 'three';
import { compilaEm } from '../compila.js';

const RUMOS = 72, LADO = 1024, FILA = 1024;
const TELA = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
// Do lugar e da normal do ponto: visto (R) e quanto valia ser visto (G).
const VE = /* glsl */`
  precision highp float; uniform highp sampler2D tFundo; uniform mat4 uDe; uniform vec3 uRumo; varying vec3 vL, vN;
  void main() { float w = dot(normalize(vN), uRumo); if (w <= 0.0) discard; vec3 q = (uDe * vec4(vL + vN * 0.03 + uRumo * 0.05, 1.0)).xyz * 0.5 + 0.5; float v = any(lessThan(q.xy, vec2(0.0))) || any(greaterThan(q.xy, vec2(1.0))) ? 1.0 : step(q.z - 0.0006, texture2D(tFundo, q.xy).r); gl_FragColor = vec4(v * w, w, 0.0, 1.0); }`;
const JUNTA = { depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation };

// alvos: geometrias com position, normal e aMat (o quarto número recebe a conta).
// tapam: [{ geo, material? }] quem faz sombra no céu. area: [x0, z0, x1, z1] do chão que ganha mapa.
// fatia: await fatia() devolve a vez ao jogo. Devolve o alvo com o mapa do chão (R/G) para o piso.
export async function mede(renderer, { alvos, tapam, area, fatia }) {
  const [x0, z0, x1, z1] = area, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, raio = Math.hypot(x1 - x0, z1 - z0) / 2 + 3;
  const fundo = new THREE.WebGLRenderTarget(LADO, LADO, { depthTexture: new THREE.DepthTexture(LADO, LADO, THREE.UnsignedIntType), minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const uni = { tFundo: { value: fundo.depthTexture }, uDe: { value: new THREE.Matrix4() }, uRumo: { value: new THREE.Vector3() } };
  // Cada ponto do cenário cai num pixel do alvo.
  const pontos = new THREE.ShaderMaterial({ ...JUNTA, uniforms: { ...uni, uAlto: { value: 1 } }, fragmentShader: VE, vertexShader: `uniform float uAlto; varying vec3 vL, vN; void main() { vL = position; vN = normal; int i = gl_VertexID; gl_PointSize = 1.0; gl_Position = vec4((vec2(float(i % ${FILA}), float(i / ${FILA})) + 0.5) / vec2(${FILA}.0, uAlto) * 2.0 - 1.0, 0.0, 1.0); }` });
  const plano = new THREE.ShaderMaterial({ ...JUNTA, uniforms: { ...uni, uArea: { value: new THREE.Vector4(x0, z0, x1 - x0, z1 - z0) } }, fragmentShader: VE, vertexShader: 'uniform vec4 uArea; varying vec3 vL, vN; void main() { vec2 p = position.xy * 0.5 + 0.5; vL = vec3(uArea.x + p.x * uArea.z, 0.0, uArea.y + p.y * uArea.w); vN = vec3(0.0, 1.0, 0.0); gl_Position = vec4(position.xy, 0.0, 1.0); }' });
  const so = new THREE.ShaderMaterial({ side: THREE.DoubleSide, colorWrite: false, vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }' });
  const quadro = new THREE.PlaneGeometry(2, 2), cenaF = new THREE.Scene(), cenaC = new THREE.Scene(), cam = new THREE.OrthographicCamera(-raio, raio, raio, -raio, 1, 200), nada = new THREE.Camera(), meia = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
  for (const { geo, material } of tapam) { const m = new THREE.Mesh(geo, material || so); m.frustumCulled = false; cenaF.add(m); }
  const contas = alvos.map((geo) => { const n = geo.attributes.position.count, alto = Math.ceil(n / FILA), p = new THREE.Points(geo, pontos), cena = new THREE.Scene(); p.frustumCulled = false; cena.add(p); return { geo, n, alto, cena, rt: new THREE.WebGLRenderTarget(FILA, alto, meia) }; });
  const chao = new THREE.WebGLRenderTarget(512, Math.round((512 * (z1 - z0)) / (x1 - x0)), { ...meia, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }), tela = new THREE.Mesh(quadro, plano); tela.frustumCulled = false; cenaC.add(tela);

  const pinta = (alvo, cena, camera, limpa) => { const r = renderer, antes = r.getRenderTarget(), auto = r.autoClear, cor = r.getClearColor(new THREE.Color()), a = r.getClearAlpha(); r.autoClear = false; r.setRenderTarget(alvo); if (limpa) { r.setClearColor(0, 0); r.clear(); } if (cena) r.render(cena, camera); r.setRenderTarget(antes); r.autoClear = auto; r.setClearColor(cor, a); };
  for (const c of contas) pinta(c.rt, null, null, true); pinta(chao, null, null, true);
  await Promise.all([cenaF, cenaC, ...contas.slice(0, 1).map((c) => c.cena)].map((c) => compilaEm(renderer, fundo, c, cam))); fatia.zera();
  // Primeira passada de cada malha sozinha: é nela que os vértices sobem para a placa.
  for (const m of cenaF.children) m.visible = false; for (const m of cenaF.children) { m.visible = true; pinta(fundo, cenaF, cam, true); m.visible = false; await fatia(); } for (const m of cenaF.children) m.visible = true;
  for (let i = 0; i < RUMOS; i++) {
    // Espiral que cobre o meio céu por igual; perto do horizonte quase nada chega, então para antes.
    const h = 0.06 + 0.93 * (1 - (i + 0.5) / RUMOS), t = i * 2.39996, w = Math.sqrt(1 - h * h), d = uni.uRumo.value.set(Math.cos(t) * w, h, Math.sin(t) * w);
    cam.position.set(cx, 0, cz).addScaledVector(d, 100); cam.up.set(0, w < 0.2 ? 0 : 1, w < 0.2 ? 1 : 0); cam.lookAt(cx, 0, cz); cam.updateMatrixWorld(); uni.uDe.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse.copy(cam.matrixWorld).invert());
    pinta(fundo, cenaF, cam, true); pinta(chao, cenaC, nada, false);
    for (const c of contas) { pontos.uniforms.uAlto.value = c.alto; pontos.uniformsNeedUpdate = true; pinta(c.rt, c.cena, nada, false); }
    await fatia();
  }
  // De volta para os pontos, sem parar a placa: a leitura chega quando ela termina.
  for (const c of contas) {
    const F = new Uint16Array(FILA * c.alto * 4); await renderer.readRenderTargetPixelsAsync(c.rt, 0, 0, FILA, c.alto, F); fatia.zera();
    const A = c.geo.attributes.aMat, le = THREE.DataUtils.fromHalfFloat; for (let i = 0; i < c.n; i++) { const v = le(F[i * 4]), w = le(F[i * 4 + 1]); A.array[i * 4 + 3] = Math.round(255 * Math.min(1, (v + 0.6) / (w + 1.2))); if ((i & 16383) === 16383) await fatia(); }
    A.needsUpdate = true; c.rt.dispose();
  }
  for (const m of [pontos, plano, so]) m.dispose(); fundo.depthTexture.dispose(); fundo.dispose(); quadro.dispose();
  return chao;
}

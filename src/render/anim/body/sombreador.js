// Sombreador do boneco: o mesmo programa para todos, com os valores de cada um no material.
//  - vértices: a barra da camisa sobe por cima da coxa levantada, a perna do
//    calção sai de dentro da outra coxa e a panturrilha encosta na própria coxa
//    no joelho muito dobrado (cápsulas das coxas, atualizadas a cada quadro);
//  - fragmentos: de perto, a cabeça inteira (face.js); sujeira de grama
//    depois de carrinho; suor (pele mais lisa) com cansaço e à noite; dobras
//    mais escuras (oclusão na malha) e luz de recorte que cresce com a distância.
import * as THREE from 'three';
import { MARGIN, R, SIZE } from './atlas.js';
import { HEAD_FRAG_PARS, HEAD_VERT, HEAD_VERT_N, HEAD_VERT_PARS } from './face.js';
import { PREGAS_ESC } from './dobras.js';
import { PANO_LE, PANO_VERT, PANO_VERT_PARS } from './panoglsl.js';

// Região da cabeça no atlas: canto e escala, em pontos da textura.
const HEADM = [R.head[0], R.head[1], 1 / (R.head[2] - 2 * MARGIN), 1 / (R.head[3] - 2 * MARGIN)];

const VERT_HEAD = /* glsl */`
attribute vec4 bodyFx;
varying vec3 vBodyFx; // oclusão, pele, rugosidade
uniform vec3 uThA[2]; uniform vec3 uThB[2]; uniform vec3 uUp;
float bodySmax(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return max(a, b) + h * h * k * 0.25; }
// Barra da camisa por cima da coxa: o ponto que cai dentro da cápsula da coxa
// sobe (na direção "para cima do corpo" perpendicular à coxa) até a superfície de cima dela.
vec3 bodyLift(vec3 p, vec3 A, vec3 B) {
  vec3 ab = B - A; float L = length(ab);
  if (L < 0.05) return p;
  vec3 a = ab / L, rel = p - A;
  float t = dot(rel, a);
  float wt = smoothstep(0.03, 0.11, t) * (1.0 - smoothstep(0.3, 0.42, t));
  vec3 u = uUp - dot(uUp, a) * a; float lu = length(u);
  if (wt <= 0.0 || lu < 0.12) return p;
  u /= lu;
  vec3 s = cross(a, u);
  float pu = dot(rel, u), ps = dot(rel, s), r = 0.118;
  float b2 = r * r - ps * ps;
  if (b2 <= 0.0) return p;
  float np = bodySmax(pu, sqrt(b2), 0.03);
  return p + u * (np - pu) * wt * smoothstep(0.12, 0.35, lu);
}
// Ponto que entrou na cápsula (perna do calção na outra coxa, panturrilha na
// própria coxa): sai pela normal até a superfície. Raio: calção até 0,26 m da
// junta, coxa afinando até o joelho depois. tk: até onde vale (perto do joelho some).
vec3 bodyOut(vec3 p, vec3 A, vec3 B, float rs, float t0, float tk) {
  vec3 ab = B - A; float L = length(ab);
  if (L < 0.05) return p;
  vec3 a = ab / L, rel = p - A;
  float t = dot(rel, a);
  float wt = smoothstep(t0, t0 + 0.07, t) * (1.0 - smoothstep(L - tk, L - tk * 0.3, t));
  if (wt <= 0.0) return p;
  vec3 q = rel - a * t; float d = length(q);
  float r = mix(rs, mix(0.088, 0.056, clamp((t - 0.15) / 0.29, 0.0, 1.0)), smoothstep(0.24, 0.31, t)) + 0.004;
  if (d >= r || d < 1e-4) return p;
  return p + q / d * (bodySmax(d, r, 0.012) - d) * wt;
}
`;
const VERT_BODY = PANO_VERT + /* glsl */`
  vBodyFx = bodyFx.yzw;
  {
    float c = bodyFx.x;
    if (c > 0.5 && (c > 3.5 || uPanoB.z < 0.5)) { // (com o tecido calculado, camisa e calção já desviam da coxa)
      if (c < 1.5) { transformed = bodyLift(transformed, uThA[0], uThB[0]); transformed = bodyLift(transformed, uThA[1], uThB[1]); }
      else if (c < 2.5) transformed = bodyOut(transformed, uThA[1], uThB[1], 0.1, 0.0, 0.12);
      else if (c < 3.5) transformed = bodyOut(transformed, uThA[0], uThB[0], 0.1, 0.0, 0.12);
      else if (c < 4.5) transformed = bodyOut(transformed, uThA[0], uThB[0], 0.106, 0.08, 0.1);
      else transformed = bodyOut(transformed, uThA[1], uThB[1], 0.106, 0.08, 0.1);
    }
  }
`;
// Quem está por baixo (pele dentro da manga e do calção, calção dentro da camisa) perde na
// profundidade: uma sobra de milímetros não fura o pano de cima.
const VERT_FUNDO = /* glsl */`
  float fundo = pano.w;
  #ifndef BODY_LEVE
    fundo += tuckNear();
  #endif
  if (fundo > 0.0) { vec4 q = projectionMatrix * (mvPosition - vec4(0.0, 0.0, fundo, 0.0)); gl_Position.z = q.z / q.w * gl_Position.w; }
`;
// De perto também: debaixo da manga, a camisa (a costura fica com uma borda só) e o pescoço
// dentro da gola (com a cabeça virada, a pele não fura o pano).
const VERT_TUCK = /* glsl */`
#ifdef BODY_RUA
  #define PESCOCO 0.010 // (gola aberta: a pele do decote, em camisa.js, recua igual)
#else
  #define PESCOCO 0.02
#endif
float tuckNear() { return headP.w < 0.5 ? (headP.y > 0.5 ? clamp((0.005 - headP.x) * 4.0, 0.0, 0.025) : 0.0) : headP.w < 1.5 ? PESCOCO * smoothstep(-0.076, -0.090, headP.y) * smoothstep(0.066, 0.050, headP.x) : 0.0; }
`;
const FRAG_HEAD = /* glsl */`
varying vec3 vBodyFx;
varying vec3 vPano; varying vec2 vSobra; uniform highp sampler2D uPanoE; uniform sampler2D uPregas; uniform vec2 uPanoT;
vec4 gPano = vec4(0.0); // normal que o pano mudou (no mundo) e o fundo da dobra
#ifdef BODY_RUA
vec4 gRua = vec4(0.5, 0.5, -1.0, 0.5); // roupa de rua (roupa/pintura.js): normal, aspereza (< 0: não é dela), material
#endif
${PANO_LE}
// Normal do pano solto, ponto a ponto (na vista): a dobra aparece mesmo na malha simples.
vec3 panoN() { return mat3(viewMatrix) * gPano.xyz * vPano.z; }
uniform vec4 uBody;
vec3 gSkin = vec3(0.0);     // quanto a luz entra na pele (por canal)
vec3 gT = vec3(0.0);        // direção do fio, na vista
vec3 gHairTint = vec3(0.0); float gHairK = 1.0; // cor e força do brilho do fio
float bodyHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float bodyNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(bodyHash(i), bodyHash(i + vec2(1, 0)), f.x), mix(bodyHash(i + vec2(0, 1)), bodyHash(i + vec2(1, 1)), f.x), f.y);
}
// Grama e barro onde o corpo tocou o chão: o lado em que caiu (calção, perna, barra e manga da
// camisa) e os joelhos. uBody: suor, quanto já foi ao chão, lado esquerdo, lado direito.
vec3 sujo(vec3 cor, vec2 b) {
  bool tr = b.y > 0.5, mg = !tr && b.y > 0.375, cal = !tr && !mg && b.y > 0.25;
  // u, v dentro da peça (frente em 0,25; o lado esquerdo do jogador em 0,5, o direito em 0) e o tamanho dela em metros.
  float um = b.x * (tr ? 1.0 : mg || cal ? 2.66667 : 5.33333), u = fract(um), v = tr ? b.y * 2.0 - 1.0 : mg ? (b.y - 0.375) * 8.0 : cal ? (b.y - 0.25) * 8.0 : b.y * 4.0, d = step(1.0, um);
  vec2 tam = tr ? vec2(1.05, 0.62) : mg ? vec2(0.36, 0.55) : cal ? vec2(0.62, 0.32) : vec2(0.42, 0.90);
  float esq = 0.5 - 0.5 * cos(6.28318 * u), toca; // 1 no lado esquerdo, 0 no direito
  if (tr) toca = max(uBody.z * smoothstep(0.72, 1.0, esq), uBody.w * smoothstep(0.28, 0.0, esq)) * smoothstep(0.62, 0.05, v) * 0.72;
  else { toca = mix(uBody.z * smoothstep(0.45, 0.98, esq), uBody.w * smoothstep(0.55, 0.02, esq), d); if (mg) toca = 0.6 * mix(uBody.z, uBody.w, d) * smoothstep(0.75, 0.1, v); }
  if (!tr && !mg && !cal) { float k = (v - 0.525) * 10.0; toca = max(toca * (0.5 + 0.5 * v), uBody.y * 0.85 * exp(-k * k) * smoothstep(0.25, 0.95, 0.5 + 0.5 * cos(6.28318 * (u - 0.25)))); } // joelho
  if (toca < 0.02) return cor;
  // Mancha (4 cm), risco de quem escorregou (ao comprido) e grão.
  vec2 q = vec2(u, v) * tam + vec2(d * 3.1 + (tr ? 7.0 : 0.0), 0.0);
  float n = bodyNoise(q * 26.0) * 0.5 + bodyNoise(q * vec2(170.0, 17.0)) * 0.31 + bodyNoise(q * 330.0) * 0.19, t = 1.0 - 0.72 * toca, m = smoothstep(t, t + 0.40, n);
  vec3 grama = cor * vec3(0.33, 0.42, 0.15) + vec3(0.010, 0.016, 0.002), barro = cor * 0.24 + vec3(0.155, 0.095, 0.050);
  return mix(cor, mix(grama, barro, smoothstep(0.40, 0.66, bodyNoise(q * 11.0 + 31.0))), m * 0.82);
}
#ifndef BODY_LEVE
${HEAD_FRAG_PARS}
// Contorno (ActorFX): no fio a normal é toda mexida, e ele acenderia o cabelo inteiro
// (preto virava grisalho). Ali vale só um resto, maior no cabelo claro.
#define RIM_K (vHP.w > 5.5 ? 0.0 : vHP.w > 1.5 && (vHP.w < 2.5 || vHP.w > 3.5) ? mix(0.08, 0.5, clamp(dot(diffuseColor.rgb, vec3(0.9, 1.8, 0.3)), 0.0, 1.0)) : 1.0)
vec3 bodyBump(vec3 N, float dx, float dy) {
  vec3 p = -vViewPosition, sx = dFdx(p), sy = dFdy(p), r1 = cross(sy, N), r2 = cross(N, sx);
  float d = dot(sx, r1) * (gl_FrontFacing ? 1.0 : -1.0);
  return normalize(max(abs(d), 1e-9) * N - sign(d) * (dx * r1 + dy * r2)); // (na borda da malha d pode ser zero)
}
#endif
`;
const FRAG_MAP = /* glsl */`
  #ifdef USE_MAP
  {
    vec2 buv = vMapUv;
    #ifndef BODY_LEVE
      gFw = fwidth(vHP.xyz);
      vec2 huv = vec2(buv.x * ${SIZE.toFixed(1)} - ${(HEADM[0] + MARGIN).toFixed(2)}, (1.0 - buv.y) * ${SIZE.toFixed(1)} - ${(HEADM[1] + MARGIN).toFixed(2)}) * vec2(${HEADM[2].toFixed(7)}, ${HEADM[3].toFixed(7)});
      gMask = texture2D(uMask, huv);
      vec2 tw = fwidth(buv);
      if (vHP.w > 0.5) {
        vec3 V = normalize((normalize(vViewPosition) * mat3(viewMatrix)) * uHeadR);
        diffuseColor.rgb = vHP.w < 1.5 ? headSkin(V) : vHP.w < 2.5 ? hairStrand(uHair) : vHP.w < 3.5 ? earSkin() : vHP.w < 4.5 ? hairCurl() : vHP.w < 5.5 ? hairStrand(uBeard) : vHP.w < 6.7 ? globo(V) : bocaDentro();
        if (gStrand > 0.5) {
          vec3 p = -vViewPosition; gT = normalize(dFdx(p) * dFdy(vHP.x) - dFdy(p) * dFdx(vHP.x) + 1e-7); gHairTint = diffuseColor.rgb; if (vHP.w > 4.5) { gHairTint *= 0.4; gHairK = 0.15; }
        }
      } else {
        // Trama do tecido e poros da pele do corpo, só de perto.
        if (vBodyFx.y > 0.5) diffuseColor.rgb = uSkin;
        #ifdef BODY_RUA
          else { gRua = texture2D(normalMap, vNormalMapUv); diffuseColor.rgb *= mix(vec3(1.0), uSkin, smoothstep(0.65, 0.9, gRua.a)); }
        #endif
        // Costura da manga: o tronco passa um dedo por baixo dela; a linha do ponto é da manga.
        if (vHP.y > 0.5 && vHP.x < -0.035) discard;
        float seam = (1.0 - smoothstep(0.0008, 0.0030, vHP.x)) * vHP.z * step(vHP.y, 0.5);
        diffuseColor.rgb *= 1.0 - 0.38 * seam;
        float cloth = clamp(1.0 - abs(vBodyFx.y), 0.0, 1.0);
        // (Malha de uns 2 mm; cada peça ocupa um tanto do atlas: camisa, mangas, calção, meião.)
        vec2 esc = buv.y > 0.5 ? vec2(3000.0, 4000.0) : buv.y > 0.375 ? vec2(3200.0, 5700.0) : buv.y > 0.25 ? vec2(4950.0, 9600.0) : vec2(5300.0, 5100.0), q = buv * esc;
        #ifdef BODY_RUA
          esc = vec2(4700.0); q = buv * esc; cloth *= smoothstep(0.55, 0.8, gRua.b) * smoothstep(0.8, 0.6, gRua.a);
        #endif
        gH = 0.00005 * cloth * step(-0.01, vPano.z) * sin(q.x) * sin(q.y) * (1.0 - smoothstep(0.7, 2.2, max(tw.x * esc.x, tw.y * esc.y)));
      }
    #endif
    if (uBody.y > 0.0 && (buv.y > 0.5 || (buv.x < 0.75 && buv.y > 0.25) || buv.x < 0.375)) diffuseColor.rgb = sujo(diffuseColor.rgb, buv);
  }
  #endif
  // Pano branco devolve uns 80% da luz, não tudo: no sol a camisa clara mantém as dobras.
  diffuseColor.rgb *= 1.0 - 0.2 * clamp(1.0 - abs(vBodyFx.y), 0.0, 1.0) * smoothstep(0.35, 1.0, dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)));
  diffuseColor.rgb *= mix(1.0, vBodyFx.x, 0.85);
  if (vPano.z != 0.0) { gPano = panoLe(uPanoE, vPano.xy); diffuseColor.rgb *= 1.0 - clamp(gPano.w * sign(vPano.z) * 1.6, -0.10, 0.42); }
`;
// Luz na pele (passa do limite da sombra, mais no vermelho) e no fio (faixa de
// brilho atravessada, não um ponto), no lugar das de fábrica.
const LIGHTS = THREE.ShaderChunk.lights_physical_pars_fragment
  .replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );', /* glsl */`
	vec3 bodyLuz = directLight.color * (vPano.z < -0.5 ? 0.3 : 1.0); // avesso: o sol quase não entra (e a sombra do próprio pano riscaria tudo)
	float bodyNL = dot(geometryNormal, directLight.direction);
	vec3 bodyWrap = mix(vec3(dotNL), clamp((vec3(bodyNL) + vec3(0.34, 0.14, 0.08)) / vec3(1.34, 1.14, 1.08), 0.0, 1.0), gSkin);
	reflectedLight.directDiffuse += bodyWrap * bodyLuz * BRDF_Lambert(material.diffuseColor);
	if (dot(gHairTint, gHairTint) > 0.0) {
		vec3 bodyHv = normalize(directLight.direction + geometryViewDir);
		float bodyTh = dot(gT, bodyHv), bodyT2 = dot(normalize(gT + geometryNormal * 0.16), bodyHv), bodyOn = smoothstep(-0.25, 0.45, bodyNL);
		reflectedLight.directSpecular += directLight.color * bodyOn * (vec3(0.030 * gHairK) * pow(max(1.0 - bodyTh * bodyTh, 0.0), 42.0) + (gHairTint * 0.42 + 0.004) * pow(max(1.0 - bodyT2 * bodyT2, 0.0), 11.0));
	}`);

// Pele, tecido e fio num material só (bodyFx diz o que é cada ponto). Encadeia
// com o contorno de ActorFX.
export function onCompile(sh) {
  Object.assign(sh.uniforms, this.userData.U);
  const near = !('BODY_LEVE' in (this.defines || {}));
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\n' + VERT_HEAD + PANO_VERT_PARS + (near ? HEAD_VERT_PARS + VERT_TUCK : ''))
    .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + (near ? HEAD_VERT_N : ''))
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (near ? HEAD_VERT : ''))
    .replace('#include <skinning_vertex>', '#include <skinning_vertex>\n' + VERT_BODY)
    .replace('#include <project_vertex>', '#include <project_vertex>\n' + VERT_FUNDO);
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\n' + FRAG_HEAD)
    .replace('#include <map_fragment>', '#include <map_fragment>\n' + FRAG_MAP)
    .replace('#include <lights_physical_pars_fragment>', LIGHTS)
    .replace('#include <roughnessmap_fragment>', `
      float bodySkin = clamp(vBodyFx.y, 0.0, 1.0), bodyFabric = clamp(1.0 - abs(vBodyFx.y), 0.0, 1.0), roughnessFactor = vBodyFx.z;
      #ifdef BODY_RUA
        if (gRua.b >= 0.0) { bodySkin = smoothstep(0.65, 0.9, gRua.a); bodyFabric *= smoothstep(0.45, 0.75, gRua.b) * (1.0 - bodySkin); roughnessFactor = gRua.b; }
      #endif
      gSkin = vec3(bodySkin);
      #ifndef BODY_LEVE
        if (gRough >= 0.0) roughnessFactor = gRough;
        gSkin *= 1.0 - gEye;
        roughnessFactor = mix(roughnessFactor, roughnessFactor * 0.62, bodySkin * uBody.x);
        roughnessFactor = mix(roughnessFactor, 0.10, gEye);
      #else
        roughnessFactor = mix(roughnessFactor, 0.3, bodySkin * uBody.x);
      #endif`)
    .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normalize( vNormal )', 'normalize( normalize( vNormal ) + panoN() + 1e-5 )'))
    .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
      #ifdef BODY_RUA
        metalnessFactor = gRua.b >= 0.0 ? 1.0 - smoothstep(0.1, 0.35, gRua.a) : 0.0;
      #endif`)
    .replace('#include <normal_fragment_maps>', `
      #ifdef BODY_RUA
        if (gRua.b >= 0.0) { vec3 r = vec3(gRua.xy * 255.0 / 127.0 - 128.0 / 127.0, 0.0); r.z = sqrt(max(0.05, 1.0 - dot(r.xy, r.xy))); normal = normalize(tbn * r); }
      #else
        #include <normal_fragment_maps>
      #endif
      #ifndef BODY_LEVE
        if (vPano.z != 0.0) { // pregas finas, onde o pano sobra
          mat3 tp = getTangentFrame(-vViewPosition, normal, vPano.xy);
          vec2 pr = texture2D(uPregas, vPano.xy * vec2(${PREGAS_ESC.map((v) => v.toFixed(5)).join(', ')})).xy * 2.0 - 1.0;
          normal = normalize(tp * vec3(pr * (0.30 + 1.6 * smoothstep(0.02, 0.22, vSobra.x)) * vSobra.y * sign(vPano.z), 1.0));
        }
        { float hx = dFdx(gH), hy = dFdy(gH); normal = bodyBump(normal, hx, hy); }
        if (gEye > 0.0) normal = normalize(mix(normal, mat3(viewMatrix) * (uHeadR * gEyeN), gEye));
      #endif`)
    .replace('#include <opaque_fragment>', `{
        vec3 dif = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
        float fr = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
        outgoingLight += dif * bodyFabric * 0.55 * pow(fr, 2.5);
        #if !defined(USE_ENVMAP) && NUM_HEMI_LIGHTS > 0
        { // Céu e gramado refletidos (não há mapa de ambiente): é o que dá forma à pele escura na sombra.
          vec3 V = normalize(vViewPosition); float r = material.roughness, u = dot(reflect(-V, normal), hemisphereLights[0].direction);
          vec3 ceu = mix(hemisphereLights[0].groundColor * 0.5, hemisphereLights[0].skyColor * (0.65 + 0.7 * (1.0 - smoothstep(0.1, 0.7, u))), smoothstep(-0.10 - 0.6 * r, 0.12 + 0.6 * r, u));
          outgoingLight += ceu * EnvironmentBRDF(normal, V, material.specularColor, material.specularF90, r) * vBodyFx.x * mix(0.35, 1.0, bodySkin);
        }
        #endif
        #ifndef BODY_LEVE
          outgoingLight = outgoingLight * gFora + gGlow;
          // Penugem: a pele clareia de leve no contorno.
          outgoingLight += dif * gSkin * 0.28 * pow(fr, 3.0);
        #endif
        // Longe (câmera do jogo): recorte claro na borda de cima, para o boneco
        // não se perder no gramado.
        float far = smoothstep(20.0, 60.0, length(vViewPosition));
        outgoingLight += (dif + 0.05) * far * 0.5 * pow(fr, 2.2) * saturate(normal.y * 0.6 + 0.6);
      }
      outgoingLight = max(outgoingLight, vec3(0.0)); // (um ponto inválido vira um borrão preto no brilho da tela)
      #include <opaque_fragment>`);
}
export function cacheKey() { return 'corpo-jogador-15'; }

// Sombra do boneco: a mesma pele e o mesmo pano, só com a profundidade.
export function sombra(U) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = (sh) => {
    for (const k of ['uPanoD', 'uPanoB', 'uPanoT']) sh.uniforms[k] = U[k];
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + PANO_VERT_PARS).replace('#include <skinning_vertex>', '#include <skinning_vertex>\n' + PANO_VERT);
  };
  m.customProgramCacheKey = () => 'corpo-sombra-4';
  return m;
}

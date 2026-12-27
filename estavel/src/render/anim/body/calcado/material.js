// Sombreador da chuteira. O vértice leva cada pé do seu lugar no boneco para o mundo
// (duas matrizes por instância), com a ponta dobrada e o cano acompanhando a canela; o
// fragmento junta a folha do modelo (zonas e relevo) com as cores do jogador.
import * as THREE from 'three';
import { DOBRA, PONTA_L, PONTA_X, PONTA_Y } from './forma.js';

const f = (x) => x.toFixed(5);
const POSE = /* glsl */`
attribute vec4 calc;                                   // pé, tinta de base, oclusão, cano
attribute vec4 iE0; attribute vec4 iE1; attribute vec4 iE2; attribute vec4 iD0; attribute vec4 iD1; attribute vec4 iD2; // pés no mundo, por linhas
attribute vec4 iGE; attribute vec4 iGD;                // meio giro da canela sobre o pé (quatérnio sem w), dobra da ponta
attribute vec4 iC0; attribute vec4 iC1; attribute vec4 iC2; // cabedal e sujeira, destaque e modelo, solado e contraste
vec3 calcaGira(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void calcaPose(inout vec3 p, inout vec3 n) {
  bool dir = calc.x > 0.5; vec4 G = dir ? iGD : iGE;
  p.y += calc.w * step(abs(iC1.w - 3.0), 0.5);
  float s = p.x - ${f(PONTA_X - PONTA_L / 2)};
  if (s > 0.0 && abs(G.w) > 0.001) { // a ponta dobra num arco; a linha da sola não estica
    float u = min(s, ${f(PONTA_L)}), t = G.w * u / ${f(PONTA_L)}, c = cos(t), e = sin(t), h = p.y - ${f(PONTA_Y)}, r = s - u;
    p.x = ${f(PONTA_X - PONTA_L / 2)} + u * e / t + r * c - h * e; p.y = ${f(PONTA_Y)} + u * (1.0 - c) / t + r * e + h * c;
    n = vec3(n.x * c - n.y * e, n.x * e + n.y * c, n.z);
  }
  if (p.y > ${f(DOBRA.an0)}) { // mesmas faixas de peso do meião (perna.js)
    float a = smoothstep(${f(DOBRA.an0)}, ${f(DOBRA.y)}, p.y), b = smoothstep(${f(DOBRA.y)}, ${f(DOBRA.an2)}, p.y);
    vec4 h = vec4(G.xyz, sqrt(max(0.0, 1.0 - dot(G.xyz, G.xyz)))); vec3 o = vec3(0.0, ${f(DOBRA.y)}, 0.0), q = p - o, q1 = calcaGira(h, q), n1 = calcaGira(h, n);
    p = o + mix(mix(q, q1, a), calcaGira(h, q1), b); n = mix(mix(n, n1, a), calcaGira(h, n1), b);
  }
  vec4 x = dir ? iD0 : iE0, y = dir ? iD1 : iE1, z = dir ? iD2 : iE2, w = vec4(p, 1.0);
  p = vec3(dot(x, w), dot(y, w), dot(z, w)); n = vec3(dot(x.xyz, n), dot(y.xyz, n), dot(z.xyz, n)); n = dot(n, n) > 1e-12 ? normalize(n) : vec3(0.0, 1.0, 0.0);
}`;
const VARY = /* glsl */`
varying vec3 vTinta; varying vec3 vDest; varying vec4 vCal; // (vCal: oclusão, sujeira, contraste, dobra)
varying vec3 vLoc;                                      // ponto no pé parado, com o lado de fora em +z
varying float vModelo;`;
const VERT = /* glsl */`
  vec3 objectNormal = normal, calcaP = position;
  vLoc = vec3(position.xy, calc.x > 0.5 ? position.z : -position.z);
  vDest = iC1.rgb; vModelo = iC1.w; vCal = vec4(calc.z, iC0.w, iC2.w, calc.x > 0.5 ? iGD.w : iGE.w);
  vTinta = calc.y < 0.5 ? iC0.rgb : calc.y < 1.5 ? iC2.rgb : calc.y < 2.5 ? vec3(iC2.w) : calc.y < 3.5 ? mix(iC0.rgb, iC1.rgb, 0.7) * 0.5 + 0.004 : iC1.rgb;
  calcaPose(calcaP, objectNormal);`;

const FRAG = /* glsl */`
#ifdef CALCA_LONGE
  uniform mediump sampler2DArray uZonas; varying vec2 vFolha;
#endif
float calcaR = 0.5;
float calcaHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float calcaRuido(vec2 p) { vec2 i = floor(p), g = fract(p); g = g * g * (3.0 - 2.0 * g); return mix(mix(calcaHash(i), calcaHash(i + vec2(1, 0)), g.x), mix(calcaHash(i + vec2(0, 1)), calcaHash(i + vec2(1, 1)), g.x), g.y); }`;
const COR = /* glsl */`
  {
    #ifdef CALCA_LONGE
      vec3 z = texture(uZonas, vec3(vFolha, floor(vModelo + 0.5))).rgb;
    #else
      vec3 z = texture2D(map, vMapUv).rgb; calcaR = texture2D(normalMap, vNormalMapUv).b;
    #endif
    vec3 c = mix(mix(vTinta, vDest, z.r), vec3(vCal.z), z.g) * z.b * 1.992;
    // Barro e grama: sobem da sola, em manchas.
    if (vCal.y > 0.01) {
      float n = calcaRuido(vLoc.xy * vec2(260.0, 300.0) + vLoc.z * 170.0) * 0.6 + calcaRuido(vLoc.xz * 90.0 + vLoc.y * 60.0) * 0.4;
      float m = (1.0 - smoothstep(0.30, 0.62, n + (vLoc.y + 0.030) * 11.0 / (0.35 + vCal.y) - vCal.y * 0.35)) * min(1.0, vCal.y * 1.6);
      c = mix(c, mix(vec3(0.062, 0.046, 0.024), vec3(0.050, 0.075, 0.020), n), m * 0.85); calcaR = mix(calcaR, 0.95, m);
    }
    diffuseColor.rgb = c * vCal.x;
  }`;
// Vincos de couro onde a ponta dobra, e o relevo da folha.
const NORMAL = /* glsl */`
  #ifndef CALCA_LONGE
    vec3 mapN; mapN.xy = texture2D(normalMap, vNormalMapUv).xy * 2.0 - 1.0; mapN.z = sqrt(max(0.01, 1.0 - dot(mapN.xy, mapN.xy)));
    normal = normalize(tbn * mapN);
    {
      float d = vLoc.x + 0.16 * vLoc.z + 0.0035 * sin(vLoc.z * 90.0); vec3 g = (d - vec3(0.1055, 0.1165, 0.1285)) / vec3(0.0026, 0.0028, 0.0030);
      float h = -0.0013 * vCal.w * smoothstep(-0.026, -0.004, vLoc.y) * dot(exp(-g * g), vec3(1.0, 1.0, 0.7));
      vec3 p = -vViewPosition, sx = dFdx(p), sy = dFdy(p), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1) * faceDirection;
      normal = normalize(max(abs(det), 1e-9) * normal - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2)); // (na beirada da malha a derivada pode ser nula)
    }
  #endif
  // Um ponto sem número vira um retângulo preto na tela com o brilho da imagem: na dúvida, de frente para a câmera.
  if (!(dot(normal, normal) > 0.25)) normal = normalize(vViewPosition);`;
// Céu e gramado refletidos: a partida não tem mapa de ambiente, e couro sem reflexo vira plástico fosco.
const BRILHO = /* glsl */`
  #if !defined(USE_ENVMAP) && NUM_HEMI_LIGHTS > 0
  {
    vec3 V = normalize(vViewPosition), R = reflect(-V, normal); float r = material.roughness, u = dot(R, hemisphereLights[0].direction);
    vec3 ceu = mix(hemisphereLights[0].groundColor * 0.5, hemisphereLights[0].skyColor * (0.65 + 0.7 * (1.0 - smoothstep(0.1, 0.7, u))), smoothstep(-0.10 - 0.6 * r, 0.12 + 0.6 * r, u));
    outgoingLight += ceu * EnvironmentBRDF(normal, V, material.specularColor, material.specularF90, r) * vCal.x;
  }
  #endif
  outgoingLight = max(vec3(0.0), outgoingLight); // (nesta ordem o ponto sem número também vira zero)
  #include <opaque_fragment>`;

function monta(sh) {
  const longe = this.defines && 'CALCA_LONGE' in this.defines;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${POSE}${VARY}${longe ? '\nvarying vec2 vFolha;' : ''}`)
    .replace('#include <beginnormal_vertex>', VERT + (longe ? 'vFolha = uv;' : '')).replace('#include <begin_vertex>', 'vec3 transformed = calcaP;');
  if (longe) sh.uniforms.uZonas = this.userData.zonas;
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${VARY}${FRAG}`).replace('#include <map_fragment>', COR)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = calcaR;').replace('#include <normal_fragment_maps>', NORMAL).replace('#include <opaque_fragment>', BRILHO);
}
export function material(folha) {
  const m = new THREE.MeshStandardMaterial({ map: folha.zonas, normalMap: folha.relevo, metalness: 0 });
  m.onBeforeCompile = monta; m.customProgramCacheKey = () => 'chuteira-perto-1'; return m;
}
export function materialLonge(zonas) {
  const m = new THREE.MeshStandardMaterial({ metalness: 0 }); m.defines.CALCA_LONGE = ''; m.userData.zonas = { value: zonas };
  m.onBeforeCompile = monta; m.customProgramCacheKey = () => 'chuteira-longe-1'; return m;
}
export function materialSombra() {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${POSE}`).replace('#include <begin_vertex>', 'vec3 transformed = position, calcaN = normal; calcaPose(transformed, calcaN);'); };
  m.customProgramCacheKey = () => 'chuteira-sombra-1'; return m;
}

// A luz das coisas da quadra: a mesma conta para o chão, o cenário, as folhas e as pessoas.
//
//   U = uniformes()          os números que todos dividem (hora, lâmpadas, batidas na parede)
//   comuns(U, mais)          junto dos uniformes de luz e névoa do three
//   LUZ_VERT, LUZ_FRAG       pedaços de GLSL: ambiente (com o céu que cada ponto vê), a luz que faz
//                            sombra, as duas de apoio e até quatro lâmpadas do lugar, que clareiam o
//                            que está perto delas sem criar luz nova na cena (os bonecos recompilariam)
//   poe(U, luz)              a hora (formato de times.js, e lampadas: [{ p, cor, forca, raio }])
import * as THREE from 'three';

export const LAMPADAS = 4, BATIDAS = 3;

export const uniformes = () => ({
  uT: { value: 0 }, uNivel: { value: 2 }, uAceso: { value: 0 }, uTom: { value: 1 }, uRonco: { value: 0 },
  uLampP: { value: Array.from({ length: LAMPADAS }, () => new THREE.Vector4(0, 99, 0, 1)) }, uLampC: { value: Array.from({ length: LAMPADAS }, () => new THREE.Color(0)) },
  uBate: { value: Array.from({ length: BATIDAS }, () => new THREE.Vector4(0, -99, 0, -99)) }, uForte: { value: new Float32Array(BATIDAS) },
});
export const comuns = (U, mais = {}) => Object.assign(THREE.UniformsUtils.merge([THREE.UniformsLib.lights, THREE.UniformsLib.fog]), U, mais);

// uAceso: janela e lâmpada acesas (0 de dia) · uTom: claridade geral do que está em volta da quadra.
export function poe(U, p) {
  U.uAceso.value = p.lamps; U.uTom.value = p.stands ?? 1;
  for (let i = 0; i < LAMPADAS; i++) { const l = p.lampadas?.[i]; if (!l) { U.uLampC.value[i].setRGB(0, 0, 0); continue; } U.uLampP.value[i].set(...l.p, 1 / (l.raio * l.raio)); U.uLampC.value[i].setHex(l.cor).multiplyScalar(l.forca); }
}

export const LUZ_VERT = /* glsl */`
  #include <common>
  #include <fog_pars_vertex>
  #include <shadowmap_pars_vertex>
  uniform float uT, uRonco; uniform vec4 uBate[${BATIDAS}]; uniform float uForte[${BATIDAS}];
  varying vec3 vP;
  // Quanto a parede anda para fora no ponto p, pelas últimas boladas (m). uRonco: tremor por igual, do ônibus que passa.
  float treme(vec3 p) {
    float a = uRonco * sin(uT * 88.0 + p.x * 2.1 + p.y * 4.3);
    for (int i = 0; i < ${BATIDAS}; i++) { float t = uT - uBate[i].w; if (t < 0.0 || t > 1.6) continue; float d = distance(p, uBate[i].xyz); a += uForte[i] * exp(-3.6 * t - 0.42 * d * d) * sin(46.0 * t - 7.0 * d) ; }
    return a;
  }
  // Depois de transformed (no mundo) e transformedNormal (na vista).
  #define FECHA_VERT vec4 worldPosition = vec4(transformed, 1.0), mvPosition = viewMatrix * worldPosition; vP = transformed; gl_Position = projectionMatrix * mvPosition;`;

export const LUZ_FRAG = /* glsl */`
  #include <common>
  #include <packing>
  #include <fog_pars_fragment>
  #include <lights_pars_begin>
  #include <shadowmap_pars_fragment>
  uniform float uNivel, uT, uAceso, uTom; uniform vec4 uLampP[${LAMPADAS}]; uniform vec3 uLampC[${LAMPADAS}];
  varying vec3 vP;
  float sombra() {
    #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
      vec3 c = vDirectionalShadowCoord[0].xyz; c.z += directionalLightShadows[0].shadowBias; if (c.x < 0.0 || c.x > 1.0 || c.y < 0.0 || c.y > 1.0 || c.z > 1.0) return 1.0;
      const ivec2 u = ivec2(1, 0);
      #define LE(o) step(c.z, unpackRGBAToDepth(texelFetch(directionalShadowMap[0], i + o, 0)))
      if (uNivel < 0.5) { // no nível baixo, quatro leituras
        vec2 t = c.xy * directionalLightShadows[0].shadowMapSize - 0.5, f = fract(t); ivec2 i = ivec2(floor(t));
        return mix(mix(LE(u.yy), LE(u.xy), f.x), mix(LE(u.yx), LE(u.xx), f.x), f.y);
      }
      // A mesma borda macia do three (bloco de 4 × 4), mas só onde há borda: os cantos e o meio iguais já respondem.
      vec2 t = c.xy * directionalLightShadows[0].shadowMapSize - 0.5, f = fract(t); ivec2 i = ivec2(floor(t)); float q = LE(u.yy) + LE(u.xx) + LE(ivec2(-1)) + LE(ivec2(2)) + LE(ivec2(2, -1)) + LE(ivec2(-1, 2)); if (q < 0.5) return 0.0; if (q > 5.5) return 1.0;
      vec4 wx = vec4(1.0 - f.x, 1.0, 1.0, f.x), wy = vec4(1.0 - f.y, 1.0, 1.0, f.y); float s = 0.0; for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) s += wx[x] * wy[y] * LE(ivec2(x - 1, y - 1)); return s / 9.0;
    #else
      return 1.0;
    #endif
  }
  // Um lampejo da luz L numa superfície de rugosidade r (N e V no mundo ou na vista, tanto faz).
  float lampejo(vec3 N, vec3 V, vec3 L, float r) {
    vec3 H = normalize(L + V); float nh = max(0.0, dot(N, H)), nl = max(0.0, dot(N, L)), a = max(0.03, r * r), d = nh * nh * (a * a - 1.0) + 1.0;
    return nl * min(a * a / (3.1416 * d * d), 60.0) * 0.25 / max(0.1, mix(max(0.05, dot(N, V)), 1.0, 0.5 * a));
  }
  // Nm: normal no mundo · ceu: quanto do céu o ponto vê (0 a 1) · sol: sombra · met: metal.
  vec3 acende(vec3 cor, vec3 Nm, vec3 V, float rug, float met, float ceu, float sol) {
    vec3 N = normalize((viewMatrix * vec4(Nm, 0.0)).xyz), Vv = normalize((viewMatrix * vec4(V, 0.0)).xyz), F0 = mix(vec3(0.04), cor, met), base = cor * (1.0 - 0.75 * met);
    vec3 L = ambientLightColor, B = vec3(0.0);
    #if NUM_HEMI_LIGHTS > 0
      L += getHemisphereLightIrradiance(hemisphereLights[0], N) * ceu; B += hemisphereLights[0].skyColor * (0.25 * ceu);
    #endif
    #if NUM_DIR_LIGHTS > 0
      vec3 s = directionalLights[0].color * sol; float n0 = max(0.0, dot(N, directionalLights[0].direction)); L += s * n0; if (n0 > 0.0) B += s * lampejo(N, Vv, directionalLights[0].direction, rug);
      for (int i = 1; i < NUM_DIR_LIGHTS; i++) { float n1 = max(0.0, dot(N, directionalLights[i].direction)); L += directionalLights[i].color * n1 * (0.35 + 0.65 * ceu); B += directionalLights[i].color * lampejo(N, Vv, directionalLights[i].direction, rug) * ceu; }
    #endif
    if (uAceso > 0.0) for (int i = 0; i < ${LAMPADAS}; i++) { vec3 d = uLampP[i].xyz - vP; float q = dot(d, d) * uLampP[i].w; if (q > 4.0) continue; float c = max(0.0, 1.0 - q * 0.25); d = normalize(d); L += uLampC[i] * (c * c / (0.25 + q) * (0.35 * ceu + 0.65 * max(0.0, dot(Nm, d)))); }
    float fr = pow(1.0 - max(0.0, dot(N, Vv)), 5.0);
    return base * L * RECIPROCAL_PI + (F0 + (1.0 - F0) * fr * (1.0 - rug)) * B;
  }
  // Relevo da camada (textura de matérias): inclina a normal pela variação de uv na tela.
  vec3 inclina(vec3 N, vec2 uv, vec2 s) {
    vec3 a = dFdx(vP), b = dFdy(vP); vec2 ua = dFdx(uv), ub = dFdy(uv); vec3 r1 = cross(b, N), r2 = cross(N, a), T = r1 * ua.x + r2 * ub.x, Bt = r1 * ua.y + r2 * ub.y; float d = max(dot(T, T), dot(Bt, Bt));
    return d > 0.0 ? normalize(N - (T * s.x + Bt * s.y) * inversesqrt(d)) : N;
  }
`;
export const FIM_FRAG = /* glsl */`
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>`;

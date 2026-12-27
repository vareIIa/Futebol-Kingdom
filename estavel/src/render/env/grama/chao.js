// O chão do campo: o que todo desenho da grama divide (medidas, linhas, sentido do
// corte, tom do verde, luz) e o material do chão em si. As camadas do volume
// (volume.js) usam as mesmas contas, senão a grama mudaria de cor ao ganhar altura.
import * as THREE from 'three';
import { PITCH } from '../../../config.js';
import { HL, HW, STAND } from '../common.js';
import { LADO } from './texturas.js';

export const ALTURA = 0.036;   // o fio mais alto (m)
export const PISO = 0.009;     // e de onde ele sai: a sola dos bonecos assenta 1 cm acima do chão
export const LINHA = 0.12;     // largura das linhas (m)
const MARCA = 0.17;            // raio das marcas do pênalti e do centro (m)
// Meio tamanho do chão com grama (até o pé da arquibancada) e do mapa de dano.
export const CHAO = [HL + STAND.gapEnd, HW + STAND.gapSide], MAPA = [HL + 5, HW + 5];
// Faixas do corte: na largura das linhas, para a borda delas cair na da área.
const FAIXA_AREA = PITCH.boxDepth / 3, MEIO = HL - PITCH.boxDepth, FAIXA_MEIO = MEIO / 6, FAIXA_CRUZ = HW / 4;

const f = (v) => Number(v).toFixed(4);

// O que muda por horário, nível e quadro. Um objeto só, dividido por todos os materiais.
export function uniformes(T) {
  const intacto = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); intacto.needsUpdate = true;
  return {
    tFio: { value: T.tFio }, tHaste: { value: T.tHaste }, tTerra: { value: T.tTerra }, tRuido: { value: T.tRuido },
    tDano: { value: intacto },
    uFaixa: { value: 0.09 },                        // contraste das faixas (times.js: sheen)
    uSol: { value: new THREE.Vector3(-0.6, 0.6, 1) }, // rumo do sol no chão (x, z) e quanto a sombra dele se alonga
    uNivel: { value: 2 },                           // 0 baixo, 1 médio, 2 alto
    uVol: { value: 0 },                             // a grama em volume está à mostra (0 a 1)
  };
}

// Luzes e névoa da cena, mais o que é da grama.
export const comLuz = (U, mais = {}) => Object.assign(THREE.UniformsUtils.merge([THREE.UniformsLib.lights, THREE.UniformsLib.fog]), U, mais);

export const COMUM = /* glsl */`
  uniform sampler2D tRuido, tDano; uniform float uFaixa, uNivel, uVol; uniform vec3 uSol;
  const vec2 CAMPO = vec2(${f(HL)}, ${f(HW)}), MAPA = vec2(${f(1 / (2 * MAPA[0]))}, ${f(1 / (2 * MAPA[1]))});
  const float MEIA = ${f(LINHA / 2)};

  // ---- linhas: distância ao eixo da mais próxima (x) e para que lado ela cresce (yz) ----
  void traco(inout vec3 L, float d, vec2 n) { if (d < L.x) L = vec3(d, n); }
  vec3 linhas(vec2 p) {
    vec2 a = abs(p); vec3 L = vec3(9.0, 1.0, 0.0); const vec2 X = vec2(1, 0), Z = vec2(0, 1);
    if (a.y < CAMPO.y + MEIA) { traco(L, abs(a.x - CAMPO.x), X); traco(L, a.x, X); }
    if (a.x < CAMPO.x + MEIA) traco(L, abs(a.y - CAMPO.y), Z);
    float r = max(length(a), 1e-4); traco(L, abs(r - ${f(PITCH.centerRadius)}), a / r); traco(L, max(0.0, r - ${f(MARCA)} + MEIA), a / r);
    float g = CAMPO.x - a.x; // da linha do gol para dentro
    if (g > -MEIA && g < ${f(PITCH.penaltySpot + PITCH.centerRadius + 1)}) {
      if (a.y < ${f(PITCH.boxHalfWidth)} + MEIA) traco(L, abs(g - ${f(PITCH.boxDepth)}), X);
      if (g < ${f(PITCH.boxDepth)} + MEIA) traco(L, abs(a.y - ${f(PITCH.boxHalfWidth)}), Z);
      if (a.y < ${f(PITCH.sixHalfWidth)} + MEIA) traco(L, abs(g - ${f(PITCH.sixDepth)}), X);
      if (g < ${f(PITCH.sixDepth)} + MEIA) traco(L, abs(a.y - ${f(PITCH.sixHalfWidth)}), Z);
      vec2 q = vec2(g - ${f(PITCH.penaltySpot)}, a.y); r = max(length(q), 1e-4);
      traco(L, max(0.0, r - ${f(MARCA)} + MEIA), q / r); if (g > ${f(PITCH.boxDepth)}) traco(L, abs(r - ${f(PITCH.centerRadius)}), q / r);
      q = vec2(g, CAMPO.y - a.y); r = max(length(q), 1e-4); if (q.y > 0.0) traco(L, abs(r - 1.0), q / r);
    }
    L.yz *= sign(p + 1e-6);
    return L;
  }
  // Quanto da largura w (m) em volta da distância d cai dentro da tinta: fina de longe, não falha.
  float dentro(float d, float w) { return clamp(0.5 + (MEIA - d) / w, 0.0, 1.0) - clamp(0.5 - (MEIA + d) / w, 0.0, 1.0); }

  // ---- sentido do corte: para onde o fio deita (x, z) ----
  // De ponta a ponta na largura do campo, indo e voltando, e um segundo corte cruzado,
  // mais fraco; em volta do campo a máquina deu a volta. borda: largura da passagem (m).
  vec2 corte(vec2 p, float borda) {
    vec2 a = abs(p);
    if (a.x > CAMPO.x || a.y > CAMPO.y) return a.x - CAMPO.x > a.y - CAMPO.y ? vec2(0.0, -sign(p.x)) : vec2(sign(p.y), 0.0);
    float meio = step(a.x, ${f(MEIO)}), larg = mix(${f(FAIXA_AREA)}, ${f(FAIXA_MEIO)}, meio), u = mix(6.0 + (a.x - ${f(MEIO)}) / ${f(FAIXA_AREA)}, a.x / ${f(FAIXA_MEIO)}, meio);
    float s = (mod(floor(u), 2.0) < 0.5 ? 1.0 : -1.0) * sign(p.x) * smoothstep(0.0, borda, min(fract(u), 1.0 - fract(u)) * larg);
    float v = (p.y + CAMPO.y) / ${f(FAIXA_CRUZ)}, c = (mod(floor(v), 2.0) < 0.5 ? 1.0 : -1.0) * smoothstep(0.0, borda, min(fract(v), 1.0 - fract(v)) * ${f(FAIXA_CRUZ)});
    return vec2(0.42 * c, s);
  }
  // Fio deitado para longe de quem olha mostra o dorso, claro; deitado para quem olha, a
  // ponta e a sombra. A luz soma um pouco: o dorso de frente para o sol acende.
  float brilho(vec2 deita, vec3 V) { return max(0.35, 1.0 - uFaixa * (1.5 * dot(deita, V.xz) + 0.4 * dot(deita, uSol.xy))); }

  // ---- tom do verde: setor (uns 15 m), mancha (2 a 5 m) e tufo (10 a 30 cm) ----
  vec3 tom(float setor, float mancha, float tufo) {
    float seco = clamp(0.62 * mancha + 0.5 * setor - 0.12 + 0.30 * (tufo - 0.5), 0.0, 1.0);
    vec3 c = mix(vec3(1.26, 1.82, 2.05), vec3(1.78, 1.97, 2.20), seco);
    return c * (0.80 + 0.24 * tufo + 0.10 * mancha + 0.07 * setor);
  }

  // Quanto da grama em volume aparece a esta distância do olho.
  float volume(float longe) { return uVol * (1.0 - smoothstep(6.5, 13.0, longe)); }
  // E quanto o pé dos fios escurece: ao longe, numa vista rente, o contraste desenharia as camadas.
  float fundo(float longe) { return smoothstep(0.15, 0.9, volume(longe)) * (1.0 - 0.7 * smoothstep(2.5, 7.5, longe)); }

  // ---- mapa de dano (dano.js): grama deitada (xy), relevo da terra (z), terra à mostra (w) ----
  vec4 dano(vec4 D) { return vec4((D.rgb * 255.0 - 128.0) / 127.0, 1.0 - D.a); }`;

// Luz da cena numa superfície de normal N (na vista): o que vem de todo lado e o que vem
// do sol, separados, porque só o sol faz sombra.
export const LUZ = /* glsl */`
  vec3 luzSolta(vec3 N) {
    vec3 L = ambientLightColor;
    #if NUM_HEMI_LIGHTS > 0
      L += getHemisphereLightIrradiance(hemisphereLights[0], N);
    #endif
    #if NUM_DIR_LIGHTS > 1
      L += directionalLights[1].color * max(0.0, dot(N, directionalLights[1].direction));
    #endif
    #if NUM_DIR_LIGHTS > 2
      L += directionalLights[2].color * max(0.0, dot(N, directionalLights[2].direction));
    #endif
    return L * RECIPROCAL_PI;
  }
  vec3 luzSol(vec3 N) {
    #if NUM_DIR_LIGHTS > 0
      return directionalLights[0].color * max(0.0, dot(N, directionalLights[0].direction)) * RECIPROCAL_PI;
    #else
      return vec3(0.0);
    #endif
  }`;

const VERT = /* glsl */`
  #include <common>
  #include <fog_pars_vertex>
  #include <lights_pars_begin>
  #include <shadowmap_pars_vertex>
  varying vec3 vP; flat varying vec3 vSolta, vSol;
  ${LUZ}
  void main() {
    vec4 worldPosition = modelMatrix * vec4(position, 1.0), mvPosition = viewMatrix * worldPosition;
    vec3 transformedNormal = normalMatrix * normal;
    vP = worldPosition.xyz; gl_Position = projectionMatrix * mvPosition;
    // O campo é plano: a luz é a mesma em todo ele, e só a sombra muda de ponto a ponto.
    vec3 N = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz); vSolta = luzSolta(N); vSol = luzSol(N);
    #include <shadowmap_vertex>
    #include <fog_vertex>
  }`;

const FRAG = /* glsl */`
  #include <common>
  #include <packing>
  #include <fog_pars_fragment>
  #include <shadowmap_pars_fragment>
  varying vec3 vP; flat varying vec3 vSolta, vSol;
  uniform sampler2D tFio, tTerra;
  ${COMUM}
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
    // Sombra do nível baixo: quatro leituras (a do three são 25), com a borda de um ponto do mapa.
    float sombraCurta() {
      vec3 c = vDirectionalShadowCoord[0].xyz; c.z += directionalLightShadows[0].shadowBias; if (c.x < 0.0 || c.x > 1.0 || c.y < 0.0 || c.y > 1.0 || c.z > 1.0) return 1.0;
      vec2 t = c.xy * directionalLightShadows[0].shadowMapSize - 0.5, f = fract(t); ivec2 i = ivec2(floor(t)); const ivec2 u = ivec2(1, 0);
      #define LE(o) step(c.z, unpackRGBAToDepth(texelFetch(directionalShadowMap[0], i + o, 0)))
      return mix(mix(LE(u.yy), LE(u.xy), f.x), mix(LE(u.yx), LE(u.xx), f.x), f.y);
    }
  #endif

  void main() {
    vec2 p = vP.xz, px = dFdx(p), py = dFdy(p);
    vec3 V = cameraPosition - vP; float longe = length(V); V /= longe;
    float passo = max(length(px), length(py)), curto = min(length(px), length(py)); // metros de campo por ponto da tela

    // Tom. No nível baixo, metade das leituras.
    vec4 rm = texture2D(tRuido, vec2(p.y, -p.x) * 0.043 + 0.37), rt = texture2D(tRuido, p * 0.61);
    float setor = rm.g, tufo = rt.b, moita = rt.r;
    if (uNivel > 0.5) {
      vec4 rs = texture2D(tRuido, p * 0.0105 + 0.13), ro = texture2D(tRuido, mat2(0.8, 0.6, -0.6, 0.8) * p * 0.37);
      setor = rs.r; tufo = 0.55 * tufo + 0.45 * ro.b; moita = ro.r;
    }
    vec3 verde = tom(setor, rm.r, tufo);

    // Fios: duas leituras com giro e tamanho diferentes, trocadas por moitas na altura do
    // fio, para o desenho não se repetir à vista. De longe vale a cor média.
    vec2 torto = p + (vec2(tufo, moita) - 0.5) * 0.09, deita = corte(torto, 0.05 + curto);
    float lado = deita.y == 0.0 ? 1.0 : sign(deita.y), fino = 1.0 - smoothstep(0.012, 0.032, passo);
    vec4 fio = textureLod(tFio, vec2(0.5), 12.0);
    if (fino > 0.0) {
      const mat2 A = mat2(0.208, 0.978, 0.978, -0.208) / ${f(LADO.fio)}, B = mat2(-0.309, 0.951, 0.951, 0.309) / ${f(LADO.fio * 1.17)};
      vec4 a = textureGrad(tFio, A * p * lado, A * px, A * py);
      if (uNivel > 0.5) {
        vec4 b = textureGrad(tFio, B * p * lado + 0.31, B * px, B * py);
        a = mix(a, b, clamp((moita - 0.5) * 4.0 + (b.a - a.a) * 1.6 + 0.5, 0.0, 1.0));
      }
      fio = mix(fio, a, fino);
    }

    // Tinta das linhas: pintada nos fios, então a borda acompanha a ponta deles.
    vec3 L = linhas(p); float w = max(0.004, abs(dot(L.yz, px)) + abs(dot(L.yz, py)));
    float tinta = 0.0;
    if (L.x < MEIA + 0.05 + w) tinta = dentro(max(0.0, L.x + ((0.5 - fio.a) * 0.030 + (tufo - 0.5) * 0.016) * fino), w * 0.9 + 0.004 * fino) * mix(0.90, 0.72 + 0.34 * smoothstep(0.12, 0.5, fio.a), fino);

    // Dano.
    vec2 uv = p * MAPA + 0.5; vec4 D = dano(texture2D(tDano, uv));
    float amassa = min(1.0, length(D.xy)), terra = 0.0, sombra = 1.0; vec3 solo = vec3(0.0);
    if (D.w > 0.012 || amassa > 0.05) {
      vec2 rumo = amassa > 0.02 ? D.xy / length(D.xy) : vec2(0.0, lado);
      // O risco e o fio deitado seguem o rumo da marca (em 24 rumos: girar aos poucos torceria o desenho).
      float g = floor(atan(rumo.y, rumo.x) * 3.8197 + 0.5) / 3.8197; mat2 R = mat2(cos(g), -sin(g), sin(g), cos(g));
      float risco = textureGrad(tRuido, R * p * 0.8, R * px * 0.8, R * py * 0.8).a;
      if (fino > 0.0 && amassa > 0.12) {
        mat2 E = mat2(0.72, 0.0, 0.0, 1.25) * R / ${f(LADO.fio)}; vec4 c = textureGrad(tFio, E * p, E * px, E * py);
        fio = mix(fio, vec4(c.rgb * 1.06, c.a * 0.55), smoothstep(0.12, 0.55, amassa) * fino);
      }
      deita = mix(deita, rumo * mix(2.0, 3.6, fino), smoothstep(0.04, 0.8, amassa)); // (de longe, menos: uma marca pequena não pode brilhar feito papel)
      // Deitado, o fio mostra o dorso, liso e claro; na borda, a grama de pé faz sombra.
      verde *= 1.0 + 0.16 * smoothstep(0.35, 0.9, amassa) - 0.08 * smoothstep(0.08, 0.25, amassa) * smoothstep(0.6, 0.35, amassa);
      // Mistura por altura: a terra aparece primeiro entre os fios e a borda sai no tamanho deles.
      // (O desgaste das passadas falha em moitas; a marca de um lance, em riscos no rumo dela.)
      float x = clamp(D.w + mix((moita - 0.5) * 1.2, (risco - 0.5) * 2.6, smoothstep(0.3, 0.7, amassa)) * D.w * (1.0 - D.w), 0.0, 1.0), nitido = mix(0.30, 0.9, smoothstep(0.004, 0.045, passo));
      float acima = x * (1.0 + nitido) - mix(0.5, 0.06 + 0.9 * fio.a, fino); terra = clamp(acima / nitido, 0.0, 1.0);
      if (terra > 0.0) {
        const mat2 S = mat2(0.94, 0.34, -0.34, 0.94) / ${f(LADO.terra)};
        vec4 s = textureGrad(tTerra, S * p, S * px, S * py);
        // Relevo pela diferença de altura na direção do sol; e a sombra que a grama de pé joga no sulco.
        vec2 q = p + uSol.xy * 0.008; float alto = textureGrad(tTerra, S * q, S * px, S * py).a;
        vec4 D2 = dano(texture2D(tDano, uv + uSol.xy * min(0.09, 0.035 * uSol.z) * MAPA));
        solo = s.rgb * (1.0 + clamp((s.a - alto) * 2.2, -0.5, 0.7) * (1.0 - smoothstep(0.004, 0.02, passo)));
        solo *= mix(1.0, 0.62, smoothstep(0.0, -0.7, D.z)) * mix(1.0, 1.3, smoothstep(0.05, 0.7, D.z)); // fundo úmido, solta seca
        solo *= mix(0.55, 1.0, smoothstep(0.0, 0.35, acima)) * mix(1.0, 0.7 + 0.6 * risco, min(1.0, 1.4 * amassa));
        sombra = 1.0 - 0.6 * clamp((D.w - D2.w) * 1.7 + (D2.z - D.z) * 0.6, 0.0, 1.0) * terra;
      }
      verde *= mix(vec3(1.0), vec3(1.20, 0.97, 0.74), 0.85 * smoothstep(0.03, 0.42, D.w)); // o que sobrou em volta está ralo e seco
    }

    vec3 cor = fio.rgb * verde * brilho(deita, V);
    cor = mix(cor, vec3(0.70, 0.71, 0.66) * mix(1.0, brilho(deita, V), 0.35), tinta * (1.0 - 0.55 * smoothstep(0.02, 0.5, D.w)));
    cor = mix(cor, solo, terra);
    // Debaixo da grama em volume o chão fica na sombra dos fios (menos onde ela está rala ou deitada).
    cor *= 1.0 - 0.5 * fundo(longe) * (1.0 - max(max(terra, smoothstep(0.2, 0.85, amassa)), 0.9 * smoothstep(0.04, 0.35, D.w)));

    vec3 sol = vSol;
    #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
      sol *= uNivel < 0.5 ? sombraCurta() : getShadow(directionalShadowMap[0], directionalLightShadows[0].shadowMapSize, directionalLightShadows[0].shadowIntensity, directionalLightShadows[0].shadowBias, directionalLightShadows[0].shadowRadius, vDirectionalShadowCoord[0]);
    #endif
    // Contra o sol, a folha deixa passar luz.
    float contra = max(0.0, -dot(V.xz, uSol.xy)); contra *= contra * (1.0 - V.y) * (1.0 - terra) * (1.0 - tinta);
    gl_FragColor = vec4(cor * (vSolta + sol * sombra * (1.0 + contra * vec3(0.55, 0.5, 0.1))), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;

export function materialDoChao(U) {
  return new THREE.ShaderMaterial({ name: 'Gramado', vertexShader: VERT, fragmentShader: FRAG, uniforms: comLuz(U), lights: true, fog: true });
}

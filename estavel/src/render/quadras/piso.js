// O chão da quadra: taco, asfalto, cimento ou terra, com as linhas do modo pintadas por cima. Tudo
// sai das medidas do campo (data/campos.js), então o mesmo lugar recebe qualquer modo.
//
//   const P = piso(U, tMat, campo, area, receita)      P.malha · P.mat.uniforms (tCeu: ceu.js; tCubo: o reflexo do taco)
//
// receita (lugares/*.js): { a, b: as duas cores do chão · linha, gastoL: cor da tinta e quanto ela caiu ·
//   zona, banho: cor da área que vale e quanto ela tinge o chão · remendos: [[x, z, larg, fundo, tom]] (asfalto: piche; terra: poça seca; cimento: umidade) · pintura: 0..1 (cimento pintado) · casca: 0..1 (quanto dela já soltou) ·
//   junta: m entre as juntas do cimento · reflexo: força do reflexo no taco · velhas: linhas de outros esportes }
import * as THREE from 'three';
import { tagEnv } from '../env/common.js';
import { GLSL_MATERIA, camada } from './materia.js';
import { FIM_FRAG, LUZ_FRAG, LUZ_VERT, comuns } from './luz.js';

const REMENDOS = 6;
const VERT = /* glsl */`
  ${LUZ_VERT}
  void main() {
    vec3 transformed = (modelMatrix * vec4(position, 1.0)).xyz, transformedNormal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
    FECHA_VERT
    #include <shadowmap_vertex>
    #include <fog_vertex>
  }`;

const FRAG = /* glsl */`
  ${LUZ_FRAG}
  ${GLSL_MATERIA}
  uniform vec4 uMed, uRegra, uArea; uniform sampler2D tCeu; uniform vec3 uCorA, uCorB, uLinha, uZona; uniform float uGastoL, uBanho, uPintura, uCasca, uJunta, uVelhas; uniform vec4 uRemendo[${REMENDOS}]; uniform float uTomR[${REMENDOS}];
  
  #ifdef CAMPAO
    const float MEIA = 0.06;
  #else
    const float MEIA = 0.04;
  #endif
   const mat2 GIRO = mat2(0.829, 0.559, -0.559, 0.829);
  vec4 ruido(vec2 q) { return texture(tMat, vec3(q, ${camada('ruido')}.0)); }
  vec4 le(int q, vec2 m) { return texture(tMat, vec3(m * ESCALA[q], float(q))); }
  float h1(float n) { return fract(sin(n * 91.3458) * 47453.5453); }
  // Quanto da largura w em volta da distância d cai dentro de uma tinta de meia largura m.
  float dentro(float d, float m, float w) { return clamp(0.5 + (m - d) / w, 0.0, 1.0) - clamp(0.5 - (m + d) / w, 0.0, 1.0); }
  float ret(vec2 a, vec2 h) { vec2 d = a - h; return abs(max(d.x, d.y) > 0.0 && min(d.x, d.y) > 0.0 ? length(max(d, 0.0)) : max(d.x, d.y)); }
  // Distância à linha mais próxima do modo. uMed: meio comprimento, meia largura, meia boca, raio · uRegra: área, zona, linha em volta, goleiro.
  float linhas(vec2 p) {
    vec2 a = abs(p); float g = uMed.x - a.x, r = length(p), d = 9.0;
    if (a.y < uMed.y + MEIA && g > -MEIA) { d = min(d, a.x); if (uRegra.z > 0.5 || a.y < uMed.z) d = min(d, abs(g)); }
    if (uRegra.z > 0.5 && g > -MEIA) d = min(d, abs(a.y - uMed.y));
    d = min(d, min(abs(r - uMed.w), max(0.0, r - 0.06)));
    #ifdef CAMPAO // onze contra onze: áreas retas, meia-lua e cantos
      if (g > 0.0) { vec2 b = vec2(g, a.y); float m = length(b - vec2(11.0, 0.0)); d = min(d, min(ret(b, vec2(uRegra.x, uMed.z + uRegra.x)), ret(b, vec2(5.5, uMed.z + 5.5)))); d = min(d, max(0.0, m - 0.1)); if (g > uRegra.x) d = min(d, abs(m - uMed.w)); if (a.y < uMed.y) d = min(d, abs(length(b - vec2(0.0, uMed.y)) - 1.0)); }
      return d;
    #endif
    if (uRegra.w > 0.5 && g > 0.0) { d = min(d, a.y < uMed.z ? abs(g - uRegra.x) : abs(length(vec2(g, a.y - uMed.z)) - uRegra.x)); d = min(d, max(0.0, length(vec2(g - uRegra.x, a.y)) - 0.05)); }
    return d;
  }
  #ifdef TACO
    uniform samplerCube tCubo; uniform vec3 uSala0, uSala1, uOlho; uniform float uReflexo;
    // Reflexo de uma sala reta: o raio vai até a parede dela, e a foto tirada do meio responde.
    vec3 espelho(vec3 R, float lod) { vec3 t = max((uSala0 - vP) / R, (uSala1 - vP) / R); float k = min(t.x, min(t.y, t.z)); return textureLod(tCubo, vP + R * k - uOlho, lod).rgb; }
  #endif
  void main() {
    vec2 p = vP.xz, px = dFdx(p), py = dFdy(p); vec3 V = cameraPosition - vP; float longe = length(V); V /= longe;
    float fx = length(vec2(px.x, py.x)), fz = length(vec2(px.y, py.y)), passo = max(fx, fz), w0 = max(0.004, 0.5 * (fx + fz) * 1.5);
    vec4 m1 = ruido(p * 0.047 + 0.31), m2 = ruido(GIRO * p * 0.19); float setor = m1.r, mancha = m2.g, tufo = m2.b;
    vec2 a = abs(p); float g = uMed.x - a.x, dentroQ = step(a.x, uMed.x) * step(a.y, uMed.y);
    // Onde mais se pisa: na frente dos gols e no meio.
    float uso = dentroQ * clamp(exp(-dot(vec2(g - 1.6, p.y), vec2(g - 1.6, p.y)) * 0.10) + 0.6 * exp(-dot(p, p) * 0.09) + 0.35 * (1.0 - smoothstep(0.55, 1.0, a.y / uMed.y)), 0.0, 1.0);
    vec3 cor; vec3 N = vec3(0.0, 1.0, 0.0); float rug, alto, tintaCai;

    #ifdef TACO
      // Régua de 7,5 cm, com comprimento e tom próprios: nenhuma igual à vizinha.
      const float LARG = 0.075, COMP = 1.35; float fila = floor(p.y / LARG), rx = p.x + h1(fila) * COMP, col = floor(rx / COMP), id = h1(fila * 1.37 + col * 7.13), id2 = h1(id * 91.0 + 3.0); vec2 e = vec2(fract(rx / COMP) * COMP, fract(p.y / LARG) * LARG);
      const int QM = ${camada('madeira')}; vec4 t = textureGrad(tMat, vec3(vec2(p.x + id * 7.0, p.y + id2 * 5.0) * ESCALA[QM], float(QM)), px * ESCALA[QM], py * ESCALA[QM]);
      float junta = max(dentro(min(e.y, LARG - e.y), 0.0006, max(fz, 0.0008)), dentro(min(e.x, COMP - e.x), 0.0006, max(fx, 0.0008))), visto = 1.0 - smoothstep(0.020, 0.05, fz);
      cor = mix(uCorA, uCorB, clamp(0.5 + (id - 0.5) * mix(0.35, 0.80, visto) + (setor - 0.5) * 0.5, 0.0, 1.0)) * (0.62 + 0.76 * t.r); cor = mix(cor, cor * vec3(0.66, 0.54, 0.42), t.g * 0.45); cor *= 1.0 - 0.75 * junta;
      // Cera: lisa nos cantos, fosca onde se corre, com arcos de pano.
      float arco = ruido(vec2(length(p - vec2(3.0, 9.0)) * 0.55, atan(p.y - 9.0, p.x - 3.0) * 0.6)).a; rug = clamp(0.17 + 0.08 * mancha + 0.08 * uso * (0.5 + tufo) + 0.05 * arco + 0.08 * (id2 - 0.5), 0.10, 0.7);
      cor *= 1.0 + 0.10 * uso * (tufo - 0.35); N = normalize(vec3((id - 0.5) * 0.010 + (t.b - 0.5) * 0.10, 1.0, (id2 - 0.5) * 0.012 + (t.a - 0.5) * 0.10)); alto = t.r; tintaCai = 0.55 * tufo + 0.45 * t.r;
      // Linhas de outros esportes, da época em que a quadra era só uma: gastas, por baixo das do jogo.
      if (uVelhas > 0.0) {
        float gv = 0.35 + 0.5 * smoothstep(0.35, 0.65, mancha) * (1.0 - 0.4 * uso), v = min(ret(a, vec2(9.0, 4.5)), max(abs(a.x - 3.0), a.y - 4.5)); cor = mix(cor, vec3(0.045, 0.13, 0.30), dentro(v, 0.025, w0) * gv * uVelhas);
        float b = min(ret(a, vec2(14.0, 7.5)), min(max(abs(a.y - 2.45), 8.2 - a.x), max(abs(a.x - 8.2), a.y - 2.45))); b = a.x > 14.0 + 0.05 ? 9.0 : b; b = min(b, a.x < 14.0 ? abs(length(vec2(a.x - 12.42, a.y)) - 6.75) : 9.0); b = min(b, abs(length(vec2(a.x - 8.2, a.y)) - 1.8)); cor = mix(cor, vec3(0.36, 0.10, 0.045), dentro(b, 0.025, w0) * gv * uVelhas);
      }
    #endif

    #ifdef ASFALTO
      const int QA = ${camada('asfalto')}; vec4 t = le(QA, p), t2 = le(QA, GIRO * p * 0.83 + 0.4); float fino = 1.0 - smoothstep(0.006, 0.02, passo); t = mix(t, t2, smoothstep(0.4, 0.6, tufo));
      cor = mix(uCorA, uCorB, clamp(0.5 + 0.9 * (setor - 0.5) + 0.5 * (mancha - 0.5), 0.0, 1.0)) * (0.35 + 1.55 * t.r); cor = mix(cor, SEGUNDA[QA] * 0.42, t.g * (0.25 + 0.4 * uso));
      rug = 0.88 - 0.18 * uso; N = normalize(vec3((t.b - 0.5) * 1.6, 1.0, (t.a - 0.5) * 1.6)); alto = t.r; tintaCai = 0.5 * tufo + 0.5 * t.r;
      // Remendos: piche mais novo (tom < 1) ou mais velho, de beira irregular e risco de emenda.
      for (int i = 0; i < ${REMENDOS}; i++) { vec4 r = uRemendo[i]; if (r.z <= 0.0) continue; vec2 d = abs(p - r.xy) - r.zw + (vec2(tufo, mancha) - 0.5) * 0.10; float q = max(d.x, d.y), k = smoothstep(0.012, -0.012, q); cor = mix(cor, cor * uTomR[i] * (0.86 + 0.28 * m2.r), k); cor *= 1.0 - 0.45 * dentro(abs(q), 0.018, w0) * smoothstep(0.25, 0.5, mancha); N = normalize(mix(N, vec3(0.0, 1.0, 0.0), 0.35 * k)); }
      // Trincas: a curva de nível de uma mancha grande, com largura em metros.
      float cn = ruido(GIRO * p * 0.105 + 0.7).r, gn = max(length(vec2(dFdx(cn), dFdy(cn))), 1e-5), dt = abs(cn - 0.5) * passo / gn, onde = smoothstep(0.50, 0.62, ruido(p * 0.063 + 0.11).g); cor *= 1.0 - 0.72 * onde * dentro(dt + 0.02 * (tufo - 0.5), 0.006 + 0.006 * mancha, max(w0, 0.006));
      // Mancha de óleo e de pneu.
      cor *= 1.0 - 0.20 * smoothstep(0.62, 0.86, ruido(p * 0.041 + 0.55).b * 0.5 + 0.5 * m1.b);
    #endif

    #ifdef CIMENTO
      const int QC = ${camada('cimento')}; vec4 t = le(QC, p), t2 = le(QC, GIRO * p * 0.71 + 0.3); t = mix(t, t2, 0.5);
      cor = uCorA * (0.35 + 1.3 * t.r) * (0.86 + 0.28 * setor); cor = mix(cor, SEGUNDA[QC] * 0.5, 0.7 * t.g); float cai = smoothstep(0.50, 0.86, 0.5 * tufo + 0.3 * mancha + 0.35 * uso + 0.2 * (0.5 - t.r)) * uCasca, tinta0 = uPintura * dentroQ * (1.0 - cai); cor = mix(cor, uCorB * (0.6 + 0.8 * t.r) * (0.9 + 0.2 * setor), tinta0);
      rug = mix(0.8, 0.55, tinta0) - 0.12 * uso; N = normalize(vec3((t.b - 0.5) * 0.9, 1.0, (t.a - 0.5) * 0.9)); alto = t.r; tintaCai = 0.6 * tufo + 0.4 * t.r;
      if (uJunta > 0.0) { vec2 j = abs(fract(p / uJunta) - 0.5) * uJunta; float dj = min(uJunta * 0.5 - max(j.x, j.y), 9.0); cor *= 1.0 - 0.6 * dentro(dj, 0.006, max(w0, 0.004)); cor *= 1.0 - 0.18 * exp(-dj * 14.0) * mancha; }
      cor *= 1.0 - 0.18 * smoothstep(0.52, 0.88, ruido(p * 0.047 + 0.21).g) * (1.0 - tinta0 * 0.5);
      // Umidade: a goteira escurece o cimento, deixa ele liso e com uma beira esbranquiçada de sal.
      for (int i = 0; i < ${REMENDOS}; i++) { vec4 r = uRemendo[i]; if (r.z <= 0.0) continue; float q = length((p - r.xy) / r.zw) + (mancha - 0.5) * 0.7 + (tufo - 0.5) * 0.3, k = smoothstep(1.0, 0.55, q); if (q > 1.3) continue; cor = mix(cor * (1.0 + 0.16 * smoothstep(0.16, 0.0, abs(q - 1.04))), cor * uTomR[i], k); rug = mix(rug, 0.24, k * k); N = normalize(mix(N, vec3(0.0, 1.0, 0.0), 0.7 * k)); }
    #endif

    #ifdef TERRA
      const int QT = ${camada('terra')}; vec4 t = le(QT, p), t2 = le(QT, GIRO * p * 0.77 + 0.2); t = mix(t, t2, smoothstep(0.35, 0.65, mancha));
      cor = mix(uCorA, uCorB, clamp(0.35 + 0.9 * (setor - 0.5) + 0.5 * (mancha - 0.5) + 0.55 * uso, 0.0, 1.0)) * (0.40 + 1.2 * t.r); cor = mix(cor, uCorB * 1.25, 0.35 * t.g);
      rug = 0.97; N = normalize(vec3((t.b - 0.5) * 1.8, 1.0, (t.a - 0.5) * 1.8)); alto = t.r; tintaCai = 0.7 * tufo + 0.3 * mancha;
      cor *= 1.0 - 0.10 * smoothstep(0.4, 0.8, ruido(vec2(p.y, p.x) * 0.16).a);
      // Poça que secou: barro fino e claro, beira escura e, de perto, a casca rachada em placas.
      for (int i = 0; i < ${REMENDOS}; i++) {
        vec4 r = uRemendo[i]; if (r.z <= 0.0) continue; float q = length((p - r.xy) / r.zw) + (mancha - 0.5) * 0.5 + (tufo - 0.5) * 0.16; if (q > 1.35) continue;
        float k = smoothstep(1.0, 0.82, q), fino = 1.0 - smoothstep(0.012, 0.035, passo); vec3 barro = uCorB * uTomR[i] * (0.80 + 0.35 * t.r) * (0.92 + 0.12 * smoothstep(0.9, 0.2, q));
        if (fino > 0.0) { vec2 c = p / 0.19, b = floor(c); float a1 = 9.0, a2 = 9.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 v = b + vec2(x, y); float h = h1(v.x * 1.31 + v.y * 37.7), e = distance(c, v + vec2(h, h1(h * 53.0 + 1.0))); if (e < a1) { a2 = a1; a1 = e; } else a2 = min(a2, e); } barro *= 1.0 - 0.45 * fino * smoothstep(0.10, 0.02, a2 - a1); }
        cor = mix(cor, barro, 0.85 * k); cor *= 1.0 - 0.22 * smoothstep(0.20, 0.0, abs(q - 1.0)); N = normalize(mix(N, vec3(0.0, 1.0, 0.0), 0.6 * k)); tintaCai = max(tintaCai, 0.75 * k);
      }
      // Pisadas velhas, cada uma para um lado: o chão de quem joga ali todo dia.
      float pe = 1.0 - smoothstep(0.022, 0.045, passo);
      if (pe > 0.0) for (int i = 0; i < 2; i++) {
        vec2 c = p / 0.52 + float(i) * 0.5, b = floor(c); float h = h1(b.x * 1.7 + b.y * 57.3 + float(i) * 9.1), an = h1(h * 77.0 + 2.0) * 6.283; if (h > 0.12 + 0.42 * uso) continue;
        vec2 l = (fract(c) - 0.5) * 0.52; l = mat2(cos(an), sin(an), -sin(an), cos(an)) * l; float s = min(length((l - vec2(0.045, 0.0)) / vec2(0.082, 0.046)), length((l + vec2(0.075, 0.0)) / vec2(0.042, 0.036))); cor *= 1.0 + pe * (0.09 * smoothstep(0.5, 0.0, abs(s - 1.25)) - 0.20 * smoothstep(1.1, 0.75, s));
      }
    #endif

    // A área de onde o gol vale: um banho de tinta bem ralo, e o risco forte na entrada.
    if (uRegra.y > 0.0) {
      float cai = 0.55 + 0.45 * smoothstep(0.7, 0.35, tintaCai), k = dentroQ * smoothstep(w0, -w0, g - uRegra.y); cor = mix(cor, uZona * (dot(cor, vec3(0.3, 0.5, 0.2)) / dot(uZona, vec3(0.3, 0.5, 0.2)) * 1.25 + 0.10), k * uBanho * cai);
      float d = abs(g - uRegra.y); cor = mix(cor, uZona * (0.8 + 0.4 * alto), dentroQ * dentro(d + (0.5 - alto) * 0.02, 0.055, w0) * mix(1.0, cai, uGastoL)); rug = mix(rug, 0.6, k * 0.2);
    }
    // As linhas do jogo: a tinta mora no relevo, some primeiro onde se pisa mais.
    vec2 pl = p;
    #ifdef TERRA // a cal foi jogada a olho: a linha entorta de leve, e o pó dela sobra dos lados
      pl += (ruido(p * 0.021 + 0.6).rg - 0.5) * 0.34;
    #endif
    float L = linhas(pl);
    #ifdef TERRA
      cor = mix(cor, uLinha * 0.8, 0.20 * exp(-L * 9.0) * smoothstep(0.35, 0.65, tufo));
    #endif
    float tinta = dentro(L + (0.5 - alto) * 0.012 + (tufo - 0.5) * 0.010, MEIA, w0) * (1.0 - uGastoL * smoothstep(0.52 - 0.18 * uso, 0.80, tintaCai)); cor = mix(cor, uLinha * (0.80 + 0.35 * alto), tinta); rug = mix(rug, 0.55, 0.5 * tinta);

    vec4 q = texture2D(tCeu, (p - uArea.xy) / uArea.zw); float ceu = clamp((q.r + 0.3) / (q.g + 0.3), 0.0, 1.0);
    // Pé de parede junta sujeira.
    cor *= mix(vec3(0.70, 0.66, 0.60), vec3(1.0), smoothstep(0.25, 0.75, ceu + 0.25 * (mancha - 0.5)));
    float sol = sombra(); vec3 luz = acende(cor, N, V, rug, 0.0, ceu, sol);
    #ifdef TACO
      float fr = 0.04 + 0.96 * pow(1.0 - max(0.0, dot(V, N)), 5.0); vec3 R = reflect(-V, N); R.y = max(R.y, 0.02); float lod = 1.0 + 6.0 * rug;
      // A cera espalha o reflexo na vertical: três leituras em alturas diferentes (uma, no nível baixo).
      vec3 E = espelho(R, lod); if (uNivel > 0.5) { vec3 R1 = R, R2 = R; R1.y *= 1.0 + 0.9 * rug; R2.y *= 1.0 - 0.6 * rug; E = E * 0.5 + (espelho(normalize(R1), lod + 0.6) + espelho(normalize(R2), lod + 0.6)) * 0.25; }
      luz += E * fr * uReflexo * (1.0 - 0.45 * rug) * (0.45 + 0.55 * ceu) * (1.0 - 0.5 * junta);
    #endif
    gl_FragColor = vec4(luz, 1.0);
    ${FIM_FRAG}
  }`;

const cor = (h) => new THREE.Color(h);
export function piso(U, tMat, C, area, r) {
  const [x0, z0, x1, z1] = area, R = r.remendos || [];
  const uni = comuns(U, {
    tMat: { value: tMat }, tCeu: { value: null }, uArea: { value: new THREE.Vector4(x0, z0, x1 - x0, z1 - z0) },
    uMed: { value: new THREE.Vector4(C.halfLength, C.halfWidth, C.goalHalfWidth, C.centerRadius) }, uRegra: { value: new THREE.Vector4(C.boxDepth, C.zona, C.borda === 'linha' ? 1 : 0, C.goleiro ? 1 : 0) },
    uCorA: { value: cor(r.a) }, uCorB: { value: cor(r.b) }, uLinha: { value: cor(r.linha ?? 0xf1efe6) }, uZona: { value: cor(r.zona ?? 0xf2b61c) }, uGastoL: { value: r.gastoL ?? 0.5 }, uBanho: { value: r.banho ?? 0.22 }, uPintura: { value: r.pintura ?? 0 }, uCasca: { value: r.casca ?? 0.8 }, uJunta: { value: r.junta ?? 0 }, uVelhas: { value: r.velhas ?? 0 },
    uRemendo: { value: Array.from({ length: REMENDOS }, (_, i) => new THREE.Vector4(...(R[i] || [0, 0, 0, 0]).slice(0, 4))) }, uTomR: { value: new Float32Array(REMENDOS).map((_, i) => R[i]?.[4] ?? 1) },
    tCubo: { value: null }, uSala0: { value: new THREE.Vector3() }, uSala1: { value: new THREE.Vector3() }, uOlho: { value: new THREE.Vector3() }, uReflexo: { value: r.reflexo ?? 2 },
  });
  const mat = new THREE.ShaderMaterial({ name: 'piso-' + C.piso, vertexShader: VERT, fragmentShader: FRAG, uniforms: uni, lights: true, fog: true, defines: { [C.piso.toUpperCase()]: '', ...(C.halfLength > 30 ? { CAMPAO: '' } : {}) } });
  const geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0); geo.rotateX(-Math.PI / 2); geo.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
  const malha = tagEnv(new THREE.Mesh(geo, mat)); malha.receiveShadow = true; malha.name = 'piso';
  return { malha, mat };
}

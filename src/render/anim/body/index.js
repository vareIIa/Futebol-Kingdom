// Corpo novo do jogador: uma malha contínua com pele presa às juntas do
// esqueleto de rig.js (SkinnedMesh), uniforme pintado em canvas e tecido solto.
//
//   shape.js — malha: corpo em tubos ao longo dos ossos e a cabeça de cada um
//   head.js  — cabeça esculpida, deformações do rosto, orelha
//   hair.js  — cabelo e barba com volume
//   face.js  — onde nasce pelo, e o sombreador de pele, olho, boca e fio
//   atlas.js — textura (uniforme, chuteira) e relevo do tecido
//   cloth.js — barra da camisa, costas, mangas e calção com atraso (molas)
//
// O esqueleto da animação não muda: os ossos da pele são as próprias juntas de
// rig.js mais alguns auxiliares (fração do ângulo nas dobras, cabeça com pivô no
// pescoço, braço com pivô no eixo da malha, mandíbula, tecido), atualizados aqui
// depois da pose (updateBody).
//
// No sombreador (o mesmo programa para todos; valores por jogador no material):
//  - vértices: a barra da camisa sobe por cima da coxa levantada, a perna do
//    calção sai de dentro da outra coxa e a panturrilha encosta na própria coxa
//    no joelho muito dobrado (cápsulas das coxas, atualizadas a cada quadro);
//  - fragmentos: de perto, a cabeça inteira (face.js); sujeira de grama
//    depois de carrinho; suor (pele mais lisa) com cansaço e à noite; dobras
//    mais escuras (oclusão na malha) e luz de recorte que cresce com a distância.
import * as THREE from 'three';
import { BONES, ARM_Z, BIND_A, WRIST_D, KNUCKLE_D, FTIP_D, bodySteps, buildHeadPart, headTemplate, joinParts, shapeHead } from './shape.js';
import { MARGIN, R, SIZE, paintPlayer, sharedNormal } from './atlas.js';
import { HEAD_FRAG_PARS, HEAD_VERT, HEAD_VERT_PARS, bakeMask, makeMask } from './face.js';
import { faceWeights } from './head.js';
import { bandLift } from './hair.js';
import { Swing } from './cloth.js';
import { TEAM_DB } from '../../../data/teams.js';
import { BOOT_COLORS, DYED, EYE_COLORS, HAIR_COLORS, SKINS, completeLook } from '../../../data/looks.js';
import { attackDir } from '../../../sim/sides.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// ---------- aparência por jogador ----------
function hashStr(s) { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h >>> 0; }
function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }

// Aparência estável: player.look (docs/contrato.md) manda; sem ele, a semente sai
// do nome do time e da posição no elenco (mesmo jogador = mesma cara entre partidas).
function makeLook(player, teamName, isGK) {
  const p = player || {};
  const L = completeLook(p.look, hashStr((teamName || '') + ':' + (p.slot ?? p.id ?? 0) + ':' + (p.id ?? 0)));
  const seed = L.seed >>> 0, r = rng(seed);
  const style = L.hair.style, bleached = style === 'nevou' && L.hair.color < DYED;
  const hair = HAIR_COLORS[bleached ? DYED : L.hair.color][1], boot = BOOT_COLORS[L.boots.color], X = L.extras, on = (k) => (X[k] === 'nao' ? null : X[k]);
  // Altura (1,68–1,98): o tronco estica ±5% (as pernas da animação não mudam).
  const h = Number.isFinite(p.height) ? p.height : 1.8 + (r() - 0.5) * 0.12;
  const str = p.look || !p.attrs || !Number.isFinite(p.attrs.strength) ? L.body.build : p.attrs.strength;
  const hs = +clamp(1 + (h - 1.82) * 0.32, 0.95, 1.05).toFixed(2);
  const b = Math.round(clamp((str - 0.5) * 2 + (isGK ? 0.1 : 0), -1, 1) * 4) / 4, W = +(1 + 0.105 * b).toFixed(3);
  const num = Number.isFinite(p.number) ? p.number : Number.isFinite(p.shirt) ? p.shirt : isGK ? 1 : (p.slot ?? (p.id % 11)) + 1;
  // Sobrancelha acompanha o cabelo natural; tinta não pega nela.
  const brow = L.hair.color >= DYED || bleached ? HAIR_COLORS[L.beard.color >= DYED ? (L.skin >= 5 ? 0 : 1) : L.beard.color][1] : hair;
  return {
    seed, src: JSON.stringify(L), skin: SKINS[L.skin], hair, brow, beardColor: HAIR_COLORS[L.beard.color][1], eyes: EYE_COLORS[L.eyes][1],
    hairStyle: style, beardStyle: L.beard.style, browStyle: L.brows.style, browW: L.brows.w,
    faceW: faceWeights({ ...L, body: { build: str } }), ears: L.face.ears, freckles: L.skin <= 2 && (L.hair.color === 7 || r() < 0.12) ? 0.5 + 0.4 * r() : 0, flush: r(),
    boot: boot[1], bootAccent: boot[2], bootDesign: L.boots.model, sole: r() < 0.5 ? 0x1b1d22 : r() < 0.6 ? 0xe8e8e8 : boot[2],
    glove: [0xf0f0f0, 0x22262c, 0xf2e23a, 0x2f8ef0][Math.floor(r() * 4)],
    long: X.sleeves === 'longa', low: X.socks === 'baixa', band: on('band'), bandLift: bandLift(style), wrist: on('wrist'), tape: on('tape'), gloves: isGK ? null : on('gloves'), suit: L.outfit === 'agasalho',
    hs, W, b, num, name: typeof p.name === 'string' ? p.name : null, gk: !!isGK, captain: false,
  };
}

// Dados do time no banco (nomes nas costas, capitão), achados pelo uniforme ou pelo nome.
function teamOf(kit) {
  if (!kit) return null;
  return TEAM_DB.find((t) => t.kit === kit || t.alt === kit) || TEAM_DB.find((t) => t.name === kit.name) || null;
}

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
const VERT_BODY = /* glsl */`
  vBodyFx = bodyFx.yzw;
  {
    float c = bodyFx.x;
    if (c > 0.5) {
      if (c < 1.5) { transformed = bodyLift(transformed, uThA[0], uThB[0]); transformed = bodyLift(transformed, uThA[1], uThB[1]); }
      else if (c < 2.5) transformed = bodyOut(transformed, uThA[1], uThB[1], 0.1, 0.0, 0.12);
      else if (c < 3.5) transformed = bodyOut(transformed, uThA[0], uThB[0], 0.1, 0.0, 0.12);
      else if (c < 4.5) transformed = bodyOut(transformed, uThA[0], uThB[0], 0.106, 0.08, 0.1);
      else transformed = bodyOut(transformed, uThA[1], uThB[1], 0.106, 0.08, 0.1);
    }
  }
`;
// Debaixo da manga, a camisa perde na profundidade: a costura fica com uma borda só.
// O pescoço perde da gola: com a cabeça virada, a pele não fura o pano.
const VERT_TUCK = /* glsl */`
  float tuck = headP.w < 0.5 ? (headP.y > 0.5 ? clamp((0.005 - headP.x) * 4.0, 0.0, 0.025) : 0.0) : headP.w < 1.5 ? 0.02 * smoothstep(-0.076, -0.090, headP.y) * smoothstep(0.066, 0.050, headP.x) : 0.0;
  if (tuck > 0.0) { vec4 q = projectionMatrix * (mvPosition - vec4(0.0, 0.0, tuck, 0.0)); gl_Position.z = q.z / q.w * gl_Position.w; }
`;
const FRAG_HEAD = /* glsl */`
varying vec3 vBodyFx;
uniform vec4 uBody;
vec3 gSkin = vec3(0.0);     // quanto a luz entra na pele (por canal)
vec3 gT = vec3(0.0);        // direção do fio, na vista
vec3 gHairTint = vec3(0.0); float gHairK = 1.0; // cor e força do brilho do fio
float bodyHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float bodyNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(bodyHash(i), bodyHash(i + vec2(1, 0)), f.x), mix(bodyHash(i + vec2(0, 1)), bodyHash(i + vec2(1, 1)), f.x), f.y);
}
#ifndef BODY_LEVE
${HEAD_FRAG_PARS}
// Contorno (ActorFX): no fio a normal é toda mexida, e ele acenderia o cabelo inteiro
// (preto virava grisalho). Ali vale só um resto, maior no cabelo claro.
#define RIM_K (vHP.w > 1.5 && (vHP.w < 2.5 || vHP.w > 3.5) ? mix(0.08, 0.5, clamp(dot(diffuseColor.rgb, vec3(0.9, 1.8, 0.3)), 0.0, 1.0)) : 1.0)
vec3 bodyBump(vec3 N, float dx, float dy) {
  vec3 p = -vViewPosition, sx = dFdx(p), sy = dFdy(p), r1 = cross(sy, N), r2 = cross(N, sx);
  float d = dot(sx, r1) * (gl_FrontFacing ? 1.0 : -1.0);
  return normalize(abs(d) * N - sign(d) * (dx * r1 + dy * r2));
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
        diffuseColor.rgb = vHP.w < 1.5 ? headSkin(V) : vHP.w < 2.5 ? hairStrand(uHair) : vHP.w < 3.5 ? earSkin() : vHP.w < 4.5 ? hairCurl() : hairStrand(uBeard);
        if (gStrand > 0.5) {
          vec3 p = -vViewPosition; gT = normalize(dFdx(p) * dFdy(vHP.x) - dFdy(p) * dFdx(vHP.x) + 1e-7); gHairTint = diffuseColor.rgb; if (vHP.w > 4.5) { gHairTint *= 0.4; gHairK = 0.15; }
        }
      } else {
        // Trama do tecido e poros da pele do corpo, só de perto.
        if (vBodyFx.y > 0.5) diffuseColor.rgb = uSkin;
        // Costura da manga: o tronco passa um dedo por baixo dela; a linha do ponto é da manga.
        if (vHP.y > 0.5 && vHP.x < -0.012) discard;
        float seam = (1.0 - smoothstep(0.0008, 0.0030, vHP.x)) * vHP.z * step(vHP.y, 0.5);
        diffuseColor.rgb *= 1.0 - 0.38 * seam;
        float cloth = clamp(1.0 - abs(vBodyFx.y), 0.0, 1.0);
        vec2 q = buv * vec2(1500.0, 1150.0);
        gH = 0.00010 * cloth * sin(q.x) * sin(q.y) * (1.0 - smoothstep(0.7, 2.2, max(tw.x * 1500.0, tw.y * 1150.0)));
      }
    #endif
    if (uBody.y > 0.0 && buv.y < 0.375 && buv.x < 0.75 && (buv.y > 0.25 || buv.x < 0.375)) {
      // Sujeira de grama (calção, coxas, meião) depois do carrinho.
      float n = bodyNoise(buv * vec2(420.0, 300.0)) * 0.55 + bodyNoise(buv * vec2(90.0, 70.0)) * 0.45;
      float m = smoothstep(0.42, 0.78, n) * uBody.y;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.19, 0.23, 0.1), m * 0.65);
    }
  }
  #endif
  diffuseColor.rgb *= mix(1.0, vBodyFx.x, 0.85);
`;
// Luz na pele (passa do limite da sombra, mais no vermelho) e no fio (faixa de
// brilho atravessada, não um ponto), no lugar das de fábrica.
const LIGHTS = THREE.ShaderChunk.lights_physical_pars_fragment
  .replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );', /* glsl */`
	float bodyNL = dot(geometryNormal, directLight.direction);
	vec3 bodyWrap = mix(vec3(dotNL), clamp((vec3(bodyNL) + vec3(0.34, 0.14, 0.08)) / vec3(1.34, 1.14, 1.08), 0.0, 1.0), gSkin);
	reflectedLight.directDiffuse += bodyWrap * directLight.color * BRDF_Lambert(material.diffuseColor);
	if (dot(gHairTint, gHairTint) > 0.0) {
		vec3 bodyHv = normalize(directLight.direction + geometryViewDir);
		float bodyTh = dot(gT, bodyHv), bodyT2 = dot(normalize(gT + geometryNormal * 0.16), bodyHv), bodyOn = smoothstep(-0.25, 0.45, bodyNL);
		reflectedLight.directSpecular += directLight.color * bodyOn * (vec3(0.030 * gHairK) * pow(max(1.0 - bodyTh * bodyTh, 0.0), 42.0) + (gHairTint * 0.42 + 0.004) * pow(max(1.0 - bodyT2 * bodyT2, 0.0), 11.0));
	}`);

// Pele, tecido e fio num material só (bodyFx diz o que é cada ponto). Encadeia
// com o contorno de ActorFX.
function onCompile(sh) {
  Object.assign(sh.uniforms, this.userData.U);
  const near = !('BODY_LEVE' in (this.defines || {}));
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\n' + VERT_HEAD + (near ? HEAD_VERT_PARS : ''))
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (near ? HEAD_VERT : ''))
    .replace('#include <skinning_vertex>', '#include <skinning_vertex>\n' + VERT_BODY)
    .replace('#include <project_vertex>', '#include <project_vertex>\n' + (near ? VERT_TUCK : ''));
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\n' + FRAG_HEAD)
    .replace('#include <map_fragment>', '#include <map_fragment>\n' + FRAG_MAP)
    .replace('#include <lights_physical_pars_fragment>', LIGHTS)
    .replace('#include <roughnessmap_fragment>', `
      float bodySkin = clamp(vBodyFx.y, 0.0, 1.0), bodyFabric = clamp(1.0 - abs(vBodyFx.y), 0.0, 1.0), roughnessFactor = vBodyFx.z;
      gSkin = vec3(bodySkin);
      #ifndef BODY_LEVE
        if (gRough >= 0.0) roughnessFactor = gRough;
        gSkin *= 1.0 - gEye;
        roughnessFactor = mix(roughnessFactor, roughnessFactor * 0.62, bodySkin * uBody.x);
        roughnessFactor = mix(roughnessFactor, 0.10, gEye);
      #else
        roughnessFactor = mix(roughnessFactor, 0.3, bodySkin * uBody.x);
      #endif`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      #ifndef BODY_LEVE
        { float hx = dFdx(gH), hy = dFdy(gH); normal = bodyBump(normal, hx, hy); }
        if (gEye > 0.0) normal = normalize(mix(normal, mat3(viewMatrix) * (uHeadR * gEyeN), gEye));
      #endif`)
    .replace('#include <opaque_fragment>', `{
        vec3 dif = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
        float fr = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
        outgoingLight += dif * bodyFabric * 0.55 * pow(fr, 2.5);
        #ifndef BODY_LEVE
          outgoingLight += gGlow;
          // Penugem: a pele clareia de leve no contorno.
          outgoingLight += dif * gSkin * 0.28 * pow(fr, 3.0);
        #endif
        // Longe (câmera do jogo): recorte claro na borda de cima, para o boneco
        // não se perder no gramado.
        float far = smoothstep(20.0, 60.0, length(vViewPosition));
        outgoingLight += (dif + 0.05) * far * 0.5 * pow(fr, 2.2) * saturate(normal.y * 0.6 + 0.6);
      }
      #include <opaque_fragment>`);
}
function cacheKey() { return 'corpo-jogador-5'; }

// Texturas e materiais por jogador (id): reaproveitados entre partidas, para não
// acumular texturas na placa a cada partida nova.
const pool = new Map();
// hero: ampliação da textura de quem só existe na vitrine (0 = partida).
function slotFor(key, hero) {
  let s = pool.get(key);
  if (s) return s;
  const cv = document.createElement('canvas');
  cv.width = cv.height = SIZE * (hero || 1);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = hero ? 8 : 4;
  const mat = new THREE.MeshStandardMaterial({
    map: tex, normalMap: sharedNormal(), normalScale: new THREE.Vector2(0.7, 0.7), roughness: 1, metalness: 0,
  });
  mat.userData.U = {
    uThA: { value: [new THREE.Vector3(), new THREE.Vector3()] }, uThB: { value: [new THREE.Vector3(), new THREE.Vector3()] },
    uUp: { value: new THREE.Vector3(0, 1, 0) },
    uFace: { value: new THREE.Vector4() },   // olhar x (para a direita do jogador), olhar y, piscada, boca aberta
    uFace2: { value: new THREE.Vector4() },  // sobrancelha sobe, franze, sorriso
    uHeadR: { value: new THREE.Matrix3() }, uMask: { value: null },
    uSkin: { value: new THREE.Color() }, uHair: { value: new THREE.Color() }, uBeard: { value: new THREE.Color() }, uBrow: { value: new THREE.Color() }, uIris: { value: new THREE.Color() },
    uTraits: { value: new THREE.Vector4() }, // corado, sardas, sombra de barba feita
    uBody: { value: new THREE.Vector4() },   // suor, sujeira
  };
  mat.onBeforeCompile = onCompile;
  mat.customProgramCacheKey = cacheKey;
  s = { cv, g: cv.getContext('2d'), tex, mat, scale: hero || 1, paintKey: '', maskKey: [] };
  pool.set(key, s);
  return s;
}

// Malhas: o corpo repete entre jogadores de mesmo porte e uniforme; a cabeça é de
// cada um. A de perto só é montada quando alguém chega perto, uma por quadro, e as
// mais antigas são devolvidas.
const partCache = new Map(), nearGeo = [], NEAR_KEEP = 10;
function* partSteps(look, lod, fine) {
  const o = { lod, fine, hs: look.hs, W: look.W, b: look.b, gk: look.gk, long: look.long, low: look.low, wrist: !!look.wrist, tape: look.tape, gloves: !!look.gloves, suit: look.suit }, key = JSON.stringify(o);
  let p = partCache.get(key);
  if (!p) { p = yield* bodySteps(o); p.fine = fine; partCache.set(key, p); if (partCache.size > 48) partCache.delete(partCache.keys().next().value); }
  return p;
}
function bodyPart(look, lod, fine) { const S = partSteps(look, lod, fine); for (;;) { const r = S.next(); if (r.done) return r.value; } }
const bodyKey = (L) => [L.hs, L.W, L.b, L.gk, L.long, L.low, !!L.wrist, L.tape, !!L.gloves, L.suit].join('|');
const headKey = (L) => [L.seed, L.hairStyle, L.beardStyle, !!L.band].join('|');
const faceKey = (L) => JSON.stringify([L.faceW, L.ears]);
// Moldes de cabeça da vitrine: mudar só o rosto reescreve posição e normal no lugar.
const heads = new Map();
function headMold(L, q) {
  const key = headKey(L) + q; let T = heads.get(key);
  if (!T) { T = headTemplate(L, q); heads.set(key, T); if (heads.size > 4) heads.delete(heads.keys().next().value); }
  return T;
}
// st.geo[lod] = { g, body, head, face, at, T }
function geometry(st, lod) {
  const L = st.look, q = lod ? 0 : st.hero > 1 ? 1 : 0.5, body = bodyKey(L), head = headKey(L), face = faceKey(L), old = st.geo[lod];
  if (old && old.body === body && old.head === head) {
    if (old.face === face) return old.g;
    if (old.T) {
      const A = old.g.attributes.position, B = old.g.attributes.normal;
      shapeHead(old.T, L, A.array, B.array, old.at); old.face = face;
      for (const a of [A, B]) { a.clearUpdateRanges(); a.addUpdateRange(old.at * 3, old.T.n * 3); a.needsUpdate = true; }
      return old.g;
    }
  }
  if (old) old.g.dispose();
  const b = bodyPart(L, lod, st.hero > 1); let T = null, H;
  if (st.hero) { T = headMold(L, q); H = { ...T, P: new Float32Array(T.n * 3), N: new Float32Array(T.n * 3) }; shapeHead(T, L, H.P, H.N); } else H = buildHeadPart(L, q);
  st.geo[lod] = { g: joinParts([b, H], !lod), body, head, face, at: b.P.length / 3, T };
  if (!lod && !st.hero) {
    nearGeo.push(st);
    for (let i = 0; nearGeo.length > NEAR_KEEP && i < nearGeo.length; i++) { const o = nearGeo[i]; if (o === st || o.lod === 0) continue; if (o.geo[0]) { o.geo[0].g.dispose(); o.geo[0] = null; } nearGeo.splice(i--, 1); }
  }
  return st.geo[lod].g;
}

// ActorFX (render/env/actorfx.js) reconhece um boneco por ter 5 ou mais malhas
// com sombra; o corpo novo é uma malha só. Marcadores invisíveis mantêm o
// reconhecimento (sombra de contato e contorno) sem custo de desenho.
const EMPTY = new THREE.BufferGeometry();
const MARK_MAT = new THREE.MeshBasicMaterial({ visible: false });

// Distância de troca para a malha simples, por qualidade (m da câmera). Na
// câmera normal do jogo (36 a 84 m) todos ficam na simples, sem troca no meio do
// lance; repetição e closes (até ~30 m) usam a cheia.
// Exportado para medir pelo console (ex.: LOD_DIST.high = 999 força a malha cheia).
export const LOD_DIST = { low: 16, medium: 24, high: 31 };

// Alturas do esqueleto de cima pelo tronco (ombros, cabeça) e inversas dos ossos, na
// pose em que a malha foi modelada: braços abertos, com a mesma fração de ângulo que
// updateBody dá a cada auxiliar. Pode ser chamado com o boneco em cena (mudar a
// altura não interrompe a pose).
function bindBones(v, st, skeleton) {
  const B = st.B, hs = st.look.hs, now = st.rest.map(([o]) => [o.position.clone(), o.quaternion.clone()]);
  for (const [o, p, q] of st.rest) { o.position.copy(p); o.quaternion.copy(q); }
  const tall = [[v.armL.shoulder, 0.46], [v.armR.shoulder, 0.46], [v.head, 0.72], [B.neck, 0.605], [B.head, 0.605], [B.shL, 0.46], [B.shR, 0.46], [B.clavL, 0.46], [B.clavR, 0.46], [B.dltL, 0.46], [B.dltR, 0.46], [B.bck, 0.4]];
  const up = () => { for (const [o, y] of tall) o.position.y = y * hs; B.jaw.position.y = 0.055 * hs - 0.025; };
  up();
  for (const [s, sg] of [['L', 1], ['R', -1]]) for (const [n, f] of [['sh', 1], ['dlt', 0.75], ['clav', 0.5]]) B[n + s].rotation.set(sg * BIND_A * f, 0, 0);
  v.root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(v.root.matrixWorld).invert();
  skeleton.bones.forEach((b, i) => skeleton.boneInverses[i].multiplyMatrices(inv, b.matrixWorld).invert());
  st.rest.forEach(([o], i) => { o.position.copy(now[i][0]); o.quaternion.copy(now[i][1]); });
  up();
}

// Monta o corpo sobre o esqueleto já criado em v (rig.js: body, spine, head, braços, pernas).
// dims: { THIGH, SHIN }. player: opcional (atributos, número, nome).
export function buildBody(v, kit, isGK, id, player, dims) {
  const look = makeLook(player || { id, slot: id % 11 }, kit && kit.name, isGK);
  const st = v.bodyState = {
    look, kit, gk: !!isGK, dirty: true, lod: 1, geo: [null, null], hero: (player && player.hero) || 0, swings: [], helpers: [], copies: [], player: player || null, THIGH: dims.THIGH,
    // rosto: olhar, piscada, expressão (valores suavizados) e sorteio próprio
    gaze: [0, 0], sac: [0, 0], sacT: 1, blinkT: 1 + (look.seed % 300) / 100, blink: 0, face: [0, 0, 0, 0], rnd: rng(look.seed ^ 0x5bd1e995),
    dirt: 0, sweat: 0, t: 0,
  };

  const hs = look.hs;

  const bone = (parent, x, y, z) => { const b = new THREE.Bone(); b.position.set(x, y, z); parent.add(b); return b; };
  const B = {};
  B.body = v.body; B.spine = v.spine;
  B.waist = bone(v.body, 0, 0.1, 0);
  B.neck = bone(v.spine, -0.01, 0.605 * hs, 0);
  B.head = bone(v.spine, -0.01, 0.605 * hs, 0);
  // Mandíbula: pivô perto da orelha (a boca abre sem mexer o resto da cabeça).
  B.jaw = bone(B.head, 0.012, 0.055 * hs - 0.025, 0);
  for (const [s, arm, leg] of [['L', v.armL, v.legL], ['R', v.armR, v.legR]]) {
    const sg = s === 'L' ? -1 : 1;
    // Braço da pele: cópia do ombro e do cotovelo com o pivô no eixo da malha (ARM_Z).
    const sh = B['sh' + s] = bone(v.spine, 0, 0.46 * hs, sg * ARM_Z);
    B['el' + s] = bone(sh, 0, -0.28, 0);
    B['clav' + s] = bone(v.spine, 0, 0.46 * hs, sg * ARM_Z);
    B['dlt' + s] = bone(v.spine, 0, 0.46 * hs, sg * ARM_Z);
    B['elh' + s] = bone(sh, 0, -0.28, 0);
    B['hip' + s] = leg.hip; B['kn' + s] = leg.knee; B['an' + s] = leg.ankle;
    B['hiph' + s] = bone(v.body, 0, 0, sg * 0.1);
    B['knh' + s] = bone(leg.hip, 0, -dims.THIGH, 0);
    B['anh' + s] = bone(leg.knee, 0, -dims.SHIN, 0);
    B['slv' + s] = bone(sh, 0, 0, 0);
    B['sho' + s] = bone(leg.hip, 0, 0, 0);
    st.copies.push([sh, arm.shoulder], [B['el' + s], arm.elbow]);
    // Pulso e dedos (escritos direto pela animação, gestures/reach.js): arm.hand = [mão, base, ponta].
    B['ha' + s] = bone(B['el' + s], 0, 0.28 - WRIST_D, 0);
    B['fg' + s] = bone(B['ha' + s], 0, WRIST_D - KNUCKLE_D, -0.003 * sg);
    B['ft' + s] = bone(B['fg' + s], 0, KNUCKLE_D - FTIP_D, -0.007 * sg);
    arm.hand = [B['ha' + s], B['fg' + s], B['ft' + s]];
    arm.skin = [sh, B['el' + s]]; // braço da malha (o eixo dela fica em ARM_Z, para dentro da junta)
  }
  B.hem = bone(v.body, 0, 0.33, 0);
  B.bck = bone(v.spine, -0.05, 0.4 * hs, 0);
  const bones = BONES.map((n) => B[n]);

  // Fração do ângulo: [auxiliar, junta, fração].
  st.helpers = [[B.waist, v.spine, 0.5], [B.neck, v.head, 0.5],
    [B.clavL, v.armL.shoulder, 0.5], [B.clavR, v.armR.shoulder, 0.5], [B.dltL, v.armL.shoulder, 0.75], [B.dltR, v.armR.shoulder, 0.75],
    [B.elhL, v.armL.elbow, 0.5], [B.elhR, v.armR.elbow, 0.5], [B.hiphL, v.legL.hip, 0.5], [B.hiphR, v.legR.hip, 0.5],
    [B.knhL, v.legL.knee, 0.5], [B.knhR, v.legR.knee, 0.5], [B.anhL, v.legL.ankle, 0.5], [B.anhR, v.legR.ankle, 0.5]];
  st.headB = B.head; st.jaw = B.jaw;
  st.lift = [[v.armL.shoulder, B.clavL, B.dltL, -1], [v.armR.shoulder, B.clavR, B.dltR, 1]];

  // Tudo que a animação gira ou desloca, parado: é nessa pose que os ossos são presos.
  st.B = B; st.rest = [];
  v.root.traverse((o) => { if (o !== v.root) st.rest.push([o, o.position.clone(), o.quaternion.clone()]); });
  const skeleton = new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4()));
  bindBones(v, st, skeleton);

  const slot = slotFor(player && Number.isFinite(player.id) ? player.id : id, st.hero);
  st.slot = slot;
  // Valores do rosto e do corpo deste jogador (o material é reaproveitado entre partidas).
  const U = slot.mat.userData.U;
  st.U = U;
  faceColors(st);
  U.uFace.value.set(0, 0, 0, 0); U.uFace2.value.set(0, 0, 0, 0); U.uBody.value.set(0, 0, 0, 0);
  // Na partida nasce na malha simples; a de perto vem quando a câmera chega.
  const mesh = new THREE.SkinnedMesh(geometry(st, st.hero ? 0 : 1), slot.mat);
  mesh.castShadow = true;
  mesh.userData.kit = 'corpo';
  mesh.bind(skeleton, new THREE.Matrix4());
  v.bodyMesh = mesh;
  setLod(v, st, st.hero ? 0 : 1);
  // Esfera de recorte folgada: a pose pode levar o corpo longe da raiz (mergulho, carrinho).
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 2.0);
  mesh.onBeforeRender = (r, s, cam) => {
    (s.userData.cam || (s.userData.cam = new THREE.Vector3())).setFromMatrixPosition(cam.matrixWorld);
    if (st.dirty) paint(st);
  };
  v.root.add(mesh);
  v.bodyMesh = mesh;
  for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(EMPTY, MARK_MAT); m.castShadow = true; m.visible = false; v.root.add(m); }

  // Tecido: barra (pivô no peito), costas (pivô na nuca), mangas e pernas do calção (pivô na junta).
  const ph = (look.seed % 628) / 100;
  st.swings = [
    new Swing(B.hem, new THREE.Vector3(0, 0.33 - 0.36, 0), { hz: 1.7, zeta: 0.3, maxAng: 0.05, grav: 0.45, flutter: 0.06, billow: 0.08, phase: ph }),
    new Swing(B.slvL, new THREE.Vector3(0, -0.15, 0), { hz: 2.6, zeta: 0.32, maxAng: 0.07, grav: 0.22, flutter: 0.07, billow: 0.04, phase: ph + 1 }),
    new Swing(B.slvR, new THREE.Vector3(0, -0.15, 0), { hz: 2.6, zeta: 0.32, maxAng: 0.07, grav: 0.22, flutter: 0.07, billow: 0.04, phase: ph + 2 }),
    new Swing(B.shoL, new THREE.Vector3(0, -0.26, 0), { hz: 2.3, zeta: 0.34, maxAng: 0.08, grav: 0.3, flutter: 0.05, billow: 0.07, phase: ph + 3 }),
    new Swing(B.shoR, new THREE.Vector3(0, -0.26, 0), { hz: 2.3, zeta: 0.34, maxAng: 0.08, grav: 0.3, flutter: 0.05, billow: 0.07, phase: ph + 4 }),
    new Swing(B.bck, new THREE.Vector3(-0.12, 0.4 * hs - 0.25, 0), { hz: 2.0, zeta: 0.32, maxAng: 0.04, grav: 0.12, flutter: 0.04, phase: ph + 5 }),
  ];
}

function faceColors(st) {
  const L = st.look, U = st.U, lin = (u, c) => U[u].value.setHex(c);
  lin('uIris', L.eyes); lin('uSkin', L.skin); lin('uHair', L.hair); lin('uBeard', L.beardColor); lin('uBrow', L.brow); U.uBrow.value.multiplyScalar(0.8);
  U.uTraits.value.set(L.flush, L.freckles, L.beardStyle === 'nada' ? 0.35 : 0.8, 0);
  U.uMask.value = st.slot.mask || null;
}
// Máscara de pelos do rosto: só quem é visto de perto tem.
const maskKey = (L) => [L.hairStyle, L.beardStyle, L.browStyle + L.browW];
function mask(st) {
  const L = st.look, S = st.slot, key = maskKey(L);
  if (!S.mask) { S.mask = makeMask(); S.maskKey = []; }
  if (key.some((k, i) => k !== S.maskKey[i])) { bakeMask(S.mask, L, key.map((k, i) => k !== S.maskKey[i])); S.maskKey = key; }
  st.U.uMask.value = S.mask;
}

function paint(st) {
  const L = st.look, k = st.kit || {};
  // Nome nas costas e braçadeira de capitão, se o time tiver os dados.
  const team = teamOf(k), slotN = st.player && Number.isFinite(st.player.slot) ? st.player.slot : -1;
  L.name = st.player && typeof st.player.name === 'string' ? st.player.name : team && team.names && slotN >= 0 ? team.names[slotN] || null : null;
  L.captain = !!(team && slotN >= 0 && team.captain === slotN && !st.gk);
  const key = JSON.stringify([k.shirt, k.shorts, k.socks, k.gk, k.gkShorts, k.p2, k.trim, k.num, k.pattern, k.crest, st.gk, st.hero ? [L.boot, L.bootDesign, L.sole, L.band, L.wrist, L.tape, L.gloves, L.long, L.low, L.suit] : L.src, L.num, L.name, L.captain]);
  st.dirty = false;
  if (st.slot.paintKey === key) return;
  L.gk = st.gk;
  paintPlayer(st.slot.g, k, L, st.slot.scale);
  st.slot.paintKey = key;
  st.slot.tex.needsUpdate = true;
}

// Troca o uniforme em tempo real (repinta a textura do jogador no próximo quadro).
export function setBodyKit(v, kit, isGK) {
  const st = v.bodyState;
  if (!st || !kit) return;
  const gkChanged = st.gk !== !!isGK;
  st.kit = kit; st.gk = !!isGK; st.dirty = true;
  if (gkChanged) {
    // Goleiro tem manga longa e luvas: outra geometria.
    st.look.gk = st.gk;
    v.bodyMesh.geometry = geometry(st, st.lod);
  }
}

// Prepara aos pedaços o que setBodyLook vai usar, para a troca caber na folga de
// vários quadros. masks: também os pelos, só para boneco que não está na tela.
export function* warmBody(v, player, masks) {
  const st = v.bodyState, L = makeLook(player, st.kit && st.kit.name, st.gk), S = st.slot;
  yield* partSteps(L, 0, st.hero > 1);
  headMold(L, st.hero > 1 ? 1 : 0.5); yield;
  if (!masks) return;
  const key = maskKey(L); if (!S.mask) { S.mask = makeMask(); S.maskKey = []; }
  for (let i = 0; i < 3; i++) if (S.maskKey[i] !== key[i]) { bakeMask(S.mask, L, key.map((k, j) => j === i)); S.maskKey[i] = key[i]; yield; }
}

// Troca a aparência (e a altura) sem refazer o boneco: a pose continua de onde estava.
export function setBodyLook(v, player) {
  const st = v.bodyState, hs = st.look.hs;
  st.player = player;
  st.look = makeLook(player, st.kit && st.kit.name, st.gk);
  if (st.look.hs !== hs) bindBones(v, st, v.bodyMesh.skeleton);
  v.bodyMesh.geometry = geometry(st, st.lod);
  faceColors(st);
  if (st.lod === 0) mask(st);
  st.dirty = true;
}

// Devolve à placa a malha, a textura e o material de um boneco que não volta mais.
export function disposeBody(v) {
  const st = v.bodyState;
  for (const [k, s] of pool) if (s === st.slot) { s.tex.dispose(); s.mat.dispose(); if (s.mask) s.mask.dispose(); pool.delete(k); }
  for (const G of st.geo) if (G) G.g.dispose();
  if (st.hero) { heads.clear(); for (const [k, p] of partCache) if (p.fine) partCache.delete(k); }
  v.bodyMesh.skeleton.dispose();
}

const QI = new THREE.Quaternion(), CB = Math.cos(BIND_A);
const now = () => performance.now(); let lastNear = 0;
// Giro da cabeça no mundo, para o olho e a pele do sombreador.
const U0 = (v, st) => { v.root.updateMatrixWorld(); st.U.uHeadR.value.setFromMatrix4(st.headB.matrixWorld); };

// Troca o nível de detalhe: malha e variante do sombreador (longe: sem rosto,
// menos uniformes por jogador para enviar a cada quadro).
function setLod(v, st, lod) {
  st.lod = lod;
  v.bodyMesh.geometry = geometry(st, lod);
  if (lod === 0) mask(st);
  const m = st.slot.mat, leve = lod === 1;
  if (!m.defines) m.defines = {};
  if (('BODY_LEVE' in m.defines) !== leve) {
    if (leve) m.defines.BODY_LEVE = ''; else delete m.defines.BODY_LEVE; // mantém STANDARD
    m.needsUpdate = true;
  }
}
const _m = new THREE.Matrix4(), _v = new THREE.Vector3();

// Cápsulas das coxas (quadril → joelho) e o "para cima" do corpo, no referencial
// da raiz (o mesmo dos vértices depois da pele): o sombreador empurra o tecido para fora delas.
function thighs(v, st) {
  const U = st.U, legs = v.legs || (v.legs = [v.legL, v.legR]);
  for (let i = 0; i < 2; i++) {
    _m.multiplyMatrices(v.body.matrix, legs[i].hip.matrix);
    U.uThA.value[i].setFromMatrixPosition(_m);
    U.uThB.value[i].set(0, -st.THIGH, 0).applyMatrix4(_m);
  }
  const e = v.body.matrix.elements;
  U.uUp.value.set(e[4], e[5], e[6]).normalize();
}

// Rosto: olhar na bola (com pequenas sacadas), piscada e expressão pelo momento do jogo.
// A animação pode mandar no rosto (poses de menu, reações): v.lookAt = {x, y, z}
// no mundo troca o alvo do olhar; v.expr = { open, raise, frown, smile } (0 a 1)
// troca a expressão (campo ausente continua com a do jogo).
function face(v, st, dt, ball) {
  const U = st.U, p = v.p || {}, r = st.rnd, k = 1 - Math.exp(-dt * 9);
  st.t += dt;
  // Olhar: bola no referencial da cabeça (x frente, y cima, z direita).
  let gx = 0, gy = 0;
  const eye = v.lookAt || ball;
  if (eye && Number.isFinite(eye.x)) {
    _m.copy(v.head.matrixWorld).invert();
    _v.set(eye.x, (eye.y || 0.11), eye.z).applyMatrix4(_m);
    const lx = _v.x - 0.09, ly = _v.y - 0.07, lz = _v.z;
    const yaw = Math.atan2(lz, Math.max(1e-3, lx)), hz = Math.hypot(lx, lz);
    gx = lx > 0 ? clamp(yaw / 0.65, -1, 1) : Math.sign(lz) * 0.9;
    gy = clamp(Math.atan2(ly, Math.max(0.05, hz)) / 0.5, -1, 0.8);
  }
  // Sacadas: o olho não fica cravado; de tempos em tempos dá uma olhada curta ao lado.
  if ((st.sacT -= dt) <= 0) { st.sacT = 0.6 + r() * 1.8; st.sac[0] = (r() - 0.5) * 0.35; st.sac[1] = (r() - 0.5) * 0.25; }
  const ks = 1 - Math.exp(-dt * 30);
  st.gaze[0] += (clamp(gx + st.sac[0], -1, 1) - st.gaze[0]) * ks;
  st.gaze[1] += (clamp(gy + st.sac[1], -1, 1) - st.gaze[1]) * ks;
  // Piscada: 0,15 s a cada 2–6 s.
  if ((st.blinkT -= dt) <= 0) { st.blinkT = 2 + r() * 4; st.blink = 0.15; }
  let bl = 0;
  if (st.blink > 0) { st.blink = Math.max(0, st.blink - dt); bl = Math.sin(Math.PI * (1 - st.blink / 0.15)); }
  // Expressão: [boca aberta, sobrancelha sobe, franze, sorriso].
  let open = 0, raise = 0, frown = 0, smile = 0;
  const sp = Number.isFinite(p.speed) ? p.speed : Math.hypot(p.vx || 0, p.vz || 0);
  if (sp > 5.5) { open = 0.18 + 0.1 * Math.sin(st.t * 9); frown = 0.3; }
  const tired = p.stamina == null ? 0 : clamp(0.55 - p.stamina, 0, 0.55);
  if (tired > 0) { open = Math.max(open, tired * (0.7 + 0.35 * Math.sin(st.t * 5))); raise = Math.max(raise, tired * 0.5); }
  if (p.kickT > 0) { frown = 0.75; open = Math.max(open, 0.08); }
  if (p.action === 'slide' || p.action === 'tackle') { frown = 0.85; open = Math.max(open, 0.45); }
  if (p.action === 'header') { frown = 0.6; open = Math.max(open, 0.3); }
  if (p.action === 'dive') { frown = 0.7; open = Math.max(open, 0.55); }
  if (p.action === 'stun') { raise = 0.7; frown = 0; open = 0.5; }
  if (v.goalT > 0 && ball) {
    if (attackDir(p.team) === Math.sign(ball.x)) { open = 0.75 + 0.25 * Math.sin(st.t * 6); raise = 0.8; frown = 0; smile = 0.7; }
    else { open = 0; raise = 0.2; frown = -0.6; smile = -0.6; }
  }
  if (v.expr) { const e = v.expr; open = e.open ?? open; raise = e.raise ?? raise; frown = e.frown ?? frown; smile = e.smile ?? smile; }
  const F = st.face;
  F[0] += (open - F[0]) * k; F[1] += (raise - F[1]) * k; F[2] += (frown - F[2]) * k; F[3] += (smile - F[3]) * k;
  U.uFace.value.set(st.gaze[0], st.gaze[1], bl, F[0]);
  U.uFace2.value.set(F[1], F[2], F[3], 0);
  st.jaw.rotation.z = -0.19 * F[0];
}

// Sombra de contato de cada chuteira: mancha pequena e alongada sob o pé, que
// some quando ele sobe. A mancha geral do boneco (render/env/contact.js) fica
// no meio das pernas; esta é a que "assenta" o pé de apoio no gramado. Uma
// malha instanciada por cena (uma chamada de desenho para os 22): cada boneco
// tem duas instâncias fixas e as reescreve em updateBody; quem saiu da cena ou
// está escondido tem as suas zeradas no desenho (e a vaga volta a ficar livre).
const FS_MAX = 64;
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
let fsTex = null;
const _fm = new THREE.Matrix4(), _fq = new THREE.Quaternion(), _fp = new THREE.Vector3(), _fs = new THREE.Vector3(), _fe = new THREE.Euler();
function footShadows(scene) {
  let S = scene.userData.footShadows;
  if (S) return S;
  if (!fsTex) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 32;
    const g = cv.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(0,0,0,0.9)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
    fsTex = new THREE.CanvasTexture(cv);
  }
  const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({ map: fsTex, color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false });
  const m = new THREE.InstancedMesh(geo, mat, FS_MAX);
  m.count = 0; m.frustumCulled = false; m.renderOrder = 1;
  m.userData.env = true; // não é ator (ActorFX não mexe)
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  S = { mesh: m, owners: [] };
  m.onBeforeRender = () => {
    const O = S.owners;
    for (let j = 0; j < O.length; j++) {
      const o = O[j];
      if (o && (o.root.parent !== scene || !o.root.visible)) { m.setMatrixAt(2 * j, ZERO); m.setMatrixAt(2 * j + 1, ZERO); O[j] = null; }
    }
    m.count = 2 * O.length; m.instanceMatrix.needsUpdate = true;
  };
  scene.add(m);
  scene.userData.footShadows = S;
  return S;
}
function footShadowWrite(v) {
  const sc = v.root.parent;
  if (!sc || !sc.isScene || !v.root.visible) return;
  const S = footShadows(sc), O = S.owners;
  let j = v.fsSlot;
  if (j === undefined || O[j] !== v) {
    j = O.findIndex((o) => !o || o.root.parent !== sc);
    if (j < 0) { if (O.length * 2 >= FS_MAX) return; j = O.length; }
    O[j] = v; v.fsSlot = j;
  }
  const legs = v.legs || (v.legs = [v.legL, v.legR]);
  for (let i = 0; i < 2; i++) {
    const e = legs[i].ankle.matrixWorld.elements;
    // Planta do pé: um pouco à frente do tornozelo, ao longo da chuteira.
    const fx = e[0], fz = e[2], fl = Math.hypot(fx, fz) || 1;
    const h = Math.max(0, e[13] - 0.07), k = Math.max(0, 1 - h / 0.25);
    if (k <= 0) { S.mesh.setMatrixAt(2 * j + i, ZERO); continue; }
    _fe.set(0, Math.atan2(-fz, fx), 0); _fq.setFromEuler(_fe);
    _fp.set(e[12] + fx / fl * 0.05, 0.014, e[14] + fz / fl * 0.05);
    _fs.set(0.3 * (0.6 + 0.4 * k), 1, 0.13 * (0.6 + 0.4 * k) * k);
    S.mesh.setMatrixAt(2 * j + i, _fm.compose(_fp, _fq, _fs));
  }
}

// Depois da pose (poseRig + groundBoots): ossos auxiliares, tecido, rosto e nível de detalhe.
// ball (opcional): para onde os olhos olham.
export function updateBody(v, dt, ball) {
  const st = v.bodyState;
  if (!st) return;
  st.headB.quaternion.copy(v.head.quaternion);
  for (const [b, j] of st.copies) b.quaternion.copy(j.quaternion);
  for (const [h, j, f] of st.helpers) h.quaternion.slerpQuaternions(QI, j.quaternion, f);
  // Braço acima da horizontal: clavícula e deltoide sobem e entram, como o ombro de
  // verdade; sem isso a axila vira um degrau. Braço caído (dn): o deltoide assenta,
  // senão o alto do ombro fica com um calombo.
  for (const [arm, clav, dlt, sg] of st.lift) {
    const q = arm.quaternion, c = 1 - 2 * (q.x * q.x + q.z * q.z), up = clamp(0.1 - c, 0, 1), dn = clamp((c - CB) / (1 - CB), 0, 1), y = 0.46 * st.look.hs;
    clav.position.set(0, y + 0.03 * up - 0.010 * dn, sg * (ARM_Z - 0.036 * up)); dlt.position.set(0, y + 0.016 * up - 0.021 * dn, sg * (ARM_Z - 0.02 * up - 0.004 * dn));
  }
  if (st.dirty) paint(st);

  // Nível de detalhe pela distância à câmera do último quadro desenhado.
  const stage = v.root.parent && v.root.parent.userData && v.root.parent.userData.stage;
  const q = stage && typeof stage.quality === 'function' ? stage.quality() : 'high';
  const D = LOD_DIST[q] || LOD_DIST.high;
  let dCam = 0;
  const cam = v.root.parent && v.root.parent.userData.cam; // onde a câmera desta cena estava
  if (st.hero) U0(v, st); else if (cam) {
    dCam = cam.distanceTo(v.root.position);
    const lod = st.lod ? (dCam < D - 2 ? 0 : 1) : (dCam > D + 2 ? 1 : 0);
    // Montar a malha de perto custa: no máximo uma por quadro.
    if (lod !== st.lod && (lod || st.geo[0] || now() - lastNear > 12)) { if (!lod && !st.geo[0]) lastNear = now(); setLod(v, st, lod); }
    if (st.lod === 0) U0(v, st);
  }

  thighs(v, st);
  footShadowWrite(v);
  const p = v.p || {}, U = st.U;
  // Sujeira: carrinho e goleiro no chão; suor: cansaço e refletor à noite.
  if (dt > 0 && (p.action === 'slide' || (st.gk && (p.action === 'dive' || p.downT > 0)))) st.dirt = Math.min(1, st.dirt + dt * 0.9);
  const night = stage && typeof stage.timeOfDay === 'function' && stage.timeOfDay() === 'night';
  const sweat = clamp((night ? 0.45 : 0.15) + (p.stamina == null ? 0 : (1 - p.stamina) * 0.7), 0, 0.9);
  U.uBody.value.set(sweat, st.dirt, 0, 0);
  // Rosto: só de perto (a variante de longe do sombreador nem desenha os olhos).
  if (dt > 0 && st.lod === 0) face(v, st, dt, ball);

  // Tecido: longe (malha simples) não precisa balançar; a simulação para e
  // recomeça do repouso quando o jogador volta para perto.
  if (st.lod === 1 && q === 'low') { for (const s of st.swings) { s.reset(); s.bone.quaternion.identity(); s.bone.scale.set(1, 1, 1); } return; }
  for (const s of st.swings) s.step(dt);
}

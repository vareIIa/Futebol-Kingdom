// O que é pintado na cabeça: onde nasce cabelo, barba e sobrancelha, e o
// sombreador que desenha pele, olho, boca e fio de perto.
//
// Tudo é função do ponto canônico (head.js): a mesma conta serve para a textura
// de máscaras (perto), para a pintura simples (longe) e para saber de onde sai
// cada mecha (hair.js). Assim a cor e a malha nunca discordam, e nada desce pela
// testa ou pelas têmporas a não ser fio de verdade.
import * as THREE from 'three';
import { EYE, MOUTH, baseGrid, canonAt } from './head.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const g1 = (v, s) => Math.exp(-(v / s) * (v / s));

// Ruído suave barato no espaço, −1 a 1 (irregularidade da borda dos pelos).
const wob = (x, y, z) => (Math.sin(x * 420 + y * 310) + Math.sin(y * 530 - z * 390 + 1.7) + Math.sin(z * 610 + x * 270 + 4.1)) / 3;

// ---------- linha do cabelo ----------
// Altura da linha (m) por ângulo em volta da cabeça (0 = testa, π = nuca).
const LINE = [[0, 0.0800], [0.34, 0.0790], [0.62, 0.0820], [0.82, 0.0740], [0.98, 0.0480], [1.10, 0.0180], [1.20, -0.0080], [1.34, -0.0120], [1.50, 0.0060], [1.72, 0.0170], [1.98, 0.0060], [2.18, -0.0260], [2.42, -0.0560], [2.75, -0.0680], [Math.PI, -0.0720]];
function hairLine(style, b) {
  let i = 0; while (i < LINE.length - 2 && LINE[i + 1][0] < b) i++;
  const p = LINE[i], q = LINE[i + 1], t = clamp((b - p[0]) / (q[0] - p[0]), 0, 1);
  let y = p[1] + (q[1] - p[1]) * (t * t * (3 - 2 * t) * 0.6 + t * 0.4);
  if (style === 'entradas') y += 0.020 * g1(b - 0.60, 0.26) + 0.004 * g1(b, 0.3);
  if (style === 'calvo') y += 0.035 * smooth(0.9, 0.3, b);
  return y;
}
// Distância (m) da linha do cabelo para dentro do couro.
export function hairEdge(style, x, y, z) {
  const b = Math.atan2(Math.abs(z), x + 0.004), sl = (hairLine(style, b + 0.04) - hairLine(style, b - 0.04)) / (0.08 * 0.078);
  return (y - hairLine(style, b)) / Math.sqrt(1 + sl * sl);
}
// Quanto cabelo há no couro neste ponto (0 = pele, 1 = fechado).
export function hairDensity(style, x, y, z) {
  if (style === 'careca') return 0;
  const az = Math.abs(z), b = Math.atan2(az, x + 0.004);
  if (y > 0.112) return style === 'calvo' ? 0 : 1;
  const d = hairEdge(style, x, y, z) + 0.0011 * wob(x, y, z);
  let m = smooth(-0.0012, 0.0052, d);
  const side = smooth(0.80, 1.05, b);
  // Laterais e nuca: a máquina sobe a densidade aos poucos.
  const fade = (lo, hi, min) => { const t = smooth(lo, hi, y - 0.012 * smooth(1.9, 2.8, b)); m *= 1 + side * (min + (1 - min) * t - 1); };
  switch (style) {
    case 'raspado': m *= 0.62; break;
    case 'militar': fade(0.005, 0.060, 0.30); break;
    case 'degrade': fade(-0.004, 0.050, 0.0); break;
    case 'nevou': fade(0.004, 0.052, 0.0); break;
    case 'quadrado': fade(0.000, 0.040, 0.12); break;
    case 'disfarce': {
      fade(0.002, 0.050, 0.12);
      // Risco aberto a máquina, da têmpora para trás.
      const yl = 0.049 + 0.010 * smooth(1.0, 1.9, b);
      m *= 1 - smooth(0.0021, 0.0011, Math.abs(y - yl)) * smooth(0.86, 0.92, b) * smooth(1.95, 1.85, b);
      break;
    }
    case 'crespo': case 'twist': fade(-0.004, 0.040, 0.15); break;
    case 'topete': case 'risca': fade(-0.010, 0.030, 0.45); break;
    case 'moicano': { const w = smooth(0.030, 0.021, az) * smooth(-0.075, -0.05, y); m *= 0.34 + 0.66 * w; break; }
    case 'entradas': m *= 1 - 0.45 * smooth(0.055, 0.095, y) * smooth(-0.05, 0.02, x); break;
    case 'calvo': { const top = smooth(0.030, 0.052, y - 0.018 * smooth(1.2, 2.6, b)); m *= 1 - top * 0.97; break; }
    default: break;
  }
  if (style === 'nago') m *= 1 - 0.85 * nagoPart(x, y, z);
  if (style === 'box' || style === 'dreads' || style === 'dreads_presos' || style === 'twist') m *= 1 - (style === 'box' ? 0.6 : 0.38) * gridPart(x, y, z);
  return clamp(m, 0, 1);
}
// Riscas entre as tranças coladas: fileiras da testa para a nuca.
export const NAGO = 0.262; // passo entre fileiras (rad, em volta do eixo frente-trás)
const nagoPart = (x, y, z) => { const f = Math.atan2(z, y - 0.030) / NAGO, d = Math.abs(f - Math.floor(f) - 0.5); return smooth(0.34, 0.46, d); };
// Quadriculado do couro entre dreads, tranças soltas e twists.
export const GRID = 0.024;
const gridPart = (x, y, z) => {
  const s = Math.asin(clamp(z / 0.082, -1, 1)) * 0.082, f = Math.atan2(x + 0.014, y - 0.02) * 0.088, a = s / GRID, b = f / GRID + 0.5 * (Math.floor(a) & 1);
  return Math.max(smooth(0.42, 0.50, Math.abs(a - Math.floor(a) - 0.5)), smooth(0.42, 0.50, Math.abs(b - Math.floor(b) - 0.5)));
};

// ---------- barba ----------
export const BEARD = {        // densidade, comprimento (m)
  nada: [0, 0], por_fazer: [0.40, 0], curta: [0.86, 0.0028], cheia: [1, 0.0075], longa: [1, 0.0100], desenhada: [0.80, 0.0012],
  cavanhaque: [0.95, 0.0055], circulo: [0.92, 0.0040], bigode: [1, 0.0055], bigodinho: [0.55, 0.0006], ancora: [0.92, 0.0035], costeleta: [0.85, 0.0030],
};
export function beardMask(style, x, y, z) {
  const B = BEARD[style];
  if (!B || !B[0] || x < -0.006 || y > 0.02) return 0;
  const az = Math.abs(z), w = 0.0010 * wob(x, y, z), side = smooth(-0.004, 0.006, x + w), neck = smooth(style === 'por_fazer' ? -0.134 : -0.1215, style === 'por_fazer' ? -0.110 : -0.1165, y - 0.10 * Math.min(0, x - 0.05) + w);
  // Linha da bochecha: da costeleta ao canto da boca.
  const t = clamp((x - 0.012) / 0.068, 0, 1), cheekY = -0.012 - 0.043 * Math.pow(t, 0.8) + 0.005 * Math.sin(t * Math.PI);
  // Boca livre: rente ao contorno dos lábios (as mesmas curvas do sombreador).
  const bw = Math.sqrt(Math.max(0, 1 - (az / 0.0268) * (az / 0.0268))), dy = y - MOUTH.y, lip = Math.max(smooth(-0.0006, 0.0012, dy - 0.0068 * Math.pow(bw, 0.72)), smooth(-0.0006, 0.0012, -dy - 0.0092 * Math.pow(bw, 0.8)), smooth(0.0265, 0.0285, az));
  const patch = 1 - 0.30 * g1(y + 0.0815, 0.0040) * smooth(0.0050, 0.0085, az) * smooth(0.021, 0.015, az);        // falhas ao lado da mosca
  const soft = style === 'desenhada' || style === 'cheia' || style === 'longa' ? 0.0050 : style === 'por_fazer' ? 0.0220 : 0.0120;
  const full = smooth(cheekY + 0.0035, cheekY - soft, y + w * 1.6) * side * neck * lip * patch;
  const mTop = -0.0475 - 0.0075 * Math.pow(az / 0.032, 2), mus = smooth(mTop + 0.001, mTop - 0.0025, y + w) * smooth(0.0350, 0.0310, az + w) * smooth(-0.0700, -0.0660, y) * lip * smooth(0.06, 0.07, x);
  const chin = smooth(-0.0800, -0.0850, y + w) * smooth(0.0270, 0.0225, az + w) * neck * smooth(0.02, 0.04, x);
  const soul = smooth(0.0065, 0.0045, az) * smooth(-0.0765, -0.0790, y) * smooth(-0.090, -0.085, y) * lip * smooth(0.06, 0.07, x);
  const ring = smooth(0.0355, 0.0325, az + w) * smooth(0.0235, 0.0265, az) * smooth(-0.0560, -0.0600, y) * smooth(-0.1000, -0.0920, y) * lip * smooth(0.05, 0.06, x);
  // Distância até a borda de baixo do maxilar, para a barba em faixa.
  const jawY = -0.112 + 0.052 * smooth(0.060, -0.005, x), strip = smooth(jawY + 0.0170, jawY + 0.0140, y + w) * side * neck;
  let m;
  switch (style) {
    case 'desenhada': m = Math.max(strip, mus, chin, soul, ring * 0.9); break;
    case 'cavanhaque': m = Math.max(chin, soul, mus); break;
    case 'circulo': m = Math.max(chin, soul, mus, ring); break;
    case 'bigode': m = mus; break;
    case 'bigodinho': m = mus * smooth(-0.0505, -0.0530, y + 0.20 * az); break;
    case 'ancora': m = Math.max(strip * smooth(0.0, 0.05, x), chin, soul, mus); break;
    case 'costeleta': { // desce até o maxilar e acaba em canto redondo
      const u = 0.051 - x - 0.35 * (y + 0.05), v = y + 0.086, r = 0.020, d = u < r && v < r ? r - Math.hypot(r - u, r - v) : Math.min(u, v);
      m = full * smooth(-0.004, 0.005, d + 2 * w); break;
    }
    default: m = Math.max(full, mus, soul);
  }
  return clamp(m * B[0], 0, 1);
}
// ---------- sobrancelha ----------
function browMask(style, w, x, y, z) {
  if (x < 0.05 || y < 0.010 || y > 0.045) return 0;
  const az = Math.abs(z), in0 = style === 'junta' ? 0.0045 : 0.0115, t = (az - in0) / (0.0525 - in0);
  if (t < -0.06 || t > 1.05) return 0;
  const tc = clamp(t, 0, 1), arch = { natural: 0.0034, reta: 0.0008, arqueada: 0.0062, cheia: 0.0030, caida: 0.0036, falha: 0.0034, junta: 0.0030 }[style] ?? 0.0034;
  const yc = 0.0218 + arch * Math.sin(Math.pow(tc, 1.25) * Math.PI) * 1.05 + (style === 'caida' ? -0.0056 : -0.0010) * tc * tc + 0.0012 * tc;
  const th = (0.0031 + 0.0040 * w) * (style === 'cheia' ? 1.35 : 1) * (0.80 + 0.45 * Math.sin(Math.min(1, tc * 1.5) * Math.PI * 0.5) - 0.95 * tc * tc * tc);
  const d = Math.abs(y - yc + 0.00035 * wob(x * 2, y * 3, z * 2)) / Math.max(0.0006, th);
  let m = smooth(1.12, 0.30, d) * smooth(-0.06, 0.16, t) * smooth(1.05, 0.86, t);
  if (style === 'falha' && z < 0) m *= smooth(0.0010, 0.0020, Math.abs(az - 0.0400 - (y - yc) * 0.5));
  if (style === 'junta') m *= 0.55 + 0.45 * smooth(0.10, 0.28, t);
  return m;
}

// ---------- textura de máscaras ----------
// R cabelo no couro, G barba, B sobrancelha, A sombra de barba feita.
const MW = 256, MH = 256;
let CANON = null, SHAVE = null; // SHAVE: sombra de quem fez a barba hoje, na área da barba cheia
function canonGrid() {
  if (CANON) return CANON;
  baseGrid(52, 56); // (a malha de perto parte desta: sai já aqui, que é quadro de carregamento)
  const G = baseGrid(96, 96), o = [0, 0, 0], C = new Float32Array(MW * MH * 3);
  for (let j = 0; j < MH; j++) for (let i = 0; i < MW; i++) { canonAt(G, (i + 0.5) / MW, (j + 0.5) / MH, o); C.set(o, (j * MW + i) * 3); }
  return (CANON = C);
}
export function makeMask() {
  const t = new THREE.DataTexture(new Uint8Array(MW * MH * 4), MW, MH, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}
// L: { hairStyle, beardStyle, browStyle, browW }. what: [cabelo, barba, sobrancelha],
// o que mudou.
export function bakeMask(tex, L, [hair, beard, brow], de = 0, ate = 1) { // de, ate: só uma faixa
  const C = canonGrid(), D = tex.image.data;
  if (!SHAVE) SHAVE = new Int16Array(MW * MH).fill(-1);
  for (let i = Math.round(MH * de) * MW, n = Math.round(MH * ate) * MW; i < n; i++) {
    const x = C[i * 3], y = C[i * 3 + 1], z = C[i * 3 + 2], k = i * 4;
    if (y < -0.13) { D[k] = D[k + 1] = D[k + 2] = D[k + 3] = 0; continue; }
    if (hair) D[k] = y > -0.085 ? hairDensity(L.hairStyle, x, y, z) * 255 : 0;
    if (beard) D[k + 1] = beardMask(L.beardStyle, x, y, z) * 255;
    if (brow) D[k + 2] = browMask(L.browStyle, L.browW, x, y, z) * 255;
    if (SHAVE[i] < 0) SHAVE[i] = beardMask('cheia', x, y, z) * 255;
    D[k + 3] = SHAVE[i];
  }
  tex.needsUpdate = true;
}

// ---------- pintura de longe ----------
// O rosto na textura do uniforme, para a malha simples: pele, cabelo, barba e a
// sombra dos olhos, da boca e do nariz, em poucos pontos. São uns 10 ms de conta: a fila de
// index.js adianta, aos pedaços, a de quem ainda vai entrar.
const px = [0, 0, 0], prontas = new Map();
export function paintHead(g, rect, L, margin) {
  const S = headSteps(rect, L, margin); let r; do r = S.next(); while (!r.done);
  g.putImageData(r.value, rect[0], rect[1]);
}
export function* headSteps([, , w, h], L, margin) {
  const key = [w, h, margin, L.skin, L.hair, L.beardColor, L.hairStyle, L.beardStyle, L.browStyle, L.browW].join('|'), ja = prontas.get(key); if (ja) return ja;
  const img = new ImageData(w, h), D = img.data, C = canonGrid();
  const c = (v) => [(v >> 16) & 255, (v >> 8) & 255, v & 255], sk = c(L.skin), hc = c(L.hair), bc = c(L.beardColor);
  const cover = L.hairStyle === 'raspado' ? 0.75 : 1;
  for (let j = 0; j < h; j++) {
    const v = clamp((j + 0.5 - margin) / (h - 2 * margin), 0, 0.9999), mj = Math.floor(v * MH);
    for (let i = 0; i < w; i++) {
      const u = clamp((i + 0.5 - margin) / (w - 2 * margin), 0, 0.9999), k = (mj * MW + Math.floor(u * MW)) * 3, x = C[k], y = C[k + 1], z = C[k + 2], az = Math.abs(z);
      const eye = g1(Math.hypot((y - EYE.y) / 0.0075, (az - EYE.z) / 0.0125), 1) * smooth(0.05, 0.06, x), lip = g1(Math.hypot((y - MOUTH.y) / 0.007, z / 0.022), 1) * smooth(0.05, 0.06, x);
      const nose = 0.35 * g1(Math.hypot((y + 0.047) / 0.004, z / 0.013), 1) * smooth(0.08, 0.09, x);
      const s = 1 - 0.55 * eye - 0.30 * lip - nose - 0.10 * smooth(-0.095, -0.115, y);
      px[0] = sk[0] * s * (1 + 0.05 * lip); px[1] = sk[1] * s * (1 - 0.10 * lip); px[2] = sk[2] * s * (1 - 0.10 * lip);
      const hd = y > -0.08 ? hairDensity(L.hairStyle, x, y, z) * cover : 0, bd = beardMask(L.beardStyle, x, y, z) * 0.9, br = browMask(L.browStyle, L.browW, x, y, z) * 0.8;
      const q = (j * w + i) * 4;
      for (let n = 0; n < 3; n++) { let p = px[n]; p += (hc[n] * 0.85 - p) * hd; p += (bc[n] * 0.85 - p) * Math.max(bd, br); D[q + n] = p; }
      D[q + 3] = 255;
    }
    if (j % 32 === 31) yield;
  }
  prontas.set(key, img); if (prontas.size > 48) prontas.delete(prontas.keys().next().value);
  return img;
}

// ---------- sombreador ----------
const f = (v) => v.toFixed(5);
// Vértices: expressão (sobrancelha, sorriso) move a malha no lugar canônico.
// Quanto cada pálpebra está fechada (0 repouso, 1 fechada): piscada, olhar para baixo ou para cima, expressão.
const PALP = /* glsl */`
float palpCima() { return mix(clamp(-0.55 * uFace.y, -0.20, 0.50) - 0.20 - 0.22 * max(uFace2.x, 0.0) + 0.26 * max(uFace2.y, 0.0), 1.0, uFace.z); }
float palpBaixo() { return mix(clamp(0.9 * uFace.y, -0.60, 0.20) + 0.9 * max(uFace2.z, 0.0) + 0.5 * max(uFace2.y, 0.0), 1.0, uFace.z); }
`;
export const HEAD_VERT_PARS = /* glsl */`
attribute vec4 headP; varying vec4 vHP; uniform vec4 uFace; uniform vec4 uFace2; uniform vec4 uOlho;
${PALP}
// Giro da pálpebra em volta do globo (headP.w = 1 + 0,45 × peso; de cima > 1, de baixo < 1).
vec2 palpGiro() { float l = (headP.w - 1.0) / 0.45, a = -l * uOlho.w * (l > 0.0 ? palpCima() : palpBaixo()); return vec2(cos(a), sin(a)); }
float hG(float v, float s) { v /= s; return exp(-v * v); }
vec3 headExpr(vec3 p) {
  float az = abs(p.z), sg = sign(p.z), fr = smoothstep(0.03, 0.06, p.x);
  float brow = hG(p.y - 0.026, 0.011) * smoothstep(0.060, 0.045, az) * fr, inner = smoothstep(0.034, 0.010, az);
  vec3 d = vec3(0.0, brow * (0.0052 * uFace2.x - 0.0036 * uFace2.y * inner), -sg * 0.0016 * uFace2.y * brow * inner);
  float c = hG(length(vec2((az - 0.027) * (az < 0.027 ? 0.80 : 1.0), (p.y + 0.0645) * 0.95)), 0.0175) * fr, k = uFace2.z + 0.08; // (em repouso, o canto da boca quase reto)
  d += c * k * vec3(-0.0046, 0.0082, sg * 0.0062);
  float ck = hG(length(vec2(az - 0.043, p.y + 0.020)), 0.017) * fr * max(k, 0.0);
  d += ck * vec3(0.0022, 0.0026, sg * 0.0010);
  // Boca aberta: o lábio de cima sobe e deixa ver os dentes.
  d.y += min(uFace.w * 4.0, 1.0) * (0.0036 * uFace.w + 0.0030 * max(k, 0.0)) * smoothstep(-0.0648, -0.0641, p.y + 0.0014 * hG(az, 0.006) - 0.0006 * smoothstep(0.018, 0.026, az)) * hG(p.y + 0.0620, 0.0085) * smoothstep(0.026, 0.008, az) * fr;
  return d;
}
`;
export const HEAD_VERT = /* glsl */`
  vHP = headP;
  if (headP.w > 0.5 && headP.w < 1.5) {
    if (abs(headP.w - 1.0) > 0.004) { vec2 r = palpGiro(), d = transformed.xy - uOlho.xy; transformed.xy = uOlho.xy + vec2(d.x * r.x - d.y * r.y, d.x * r.y + d.y * r.x); }
    transformed += headExpr(headP.xyz);
  } else if (headP.w > 6.7 && headP.w < 7.2) transformed += headExpr(headP.xyz);
`;
export const HEAD_VERT_N = /* glsl */`
  if (headP.w > 0.5 && headP.w < 1.5 && abs(headP.w - 1.0) > 0.004) { vec2 r = palpGiro(); objectNormal.xy = vec2(objectNormal.x * r.x - objectNormal.y * r.y, objectNormal.x * r.y + objectNormal.y * r.x); }
`;
// Fragmentos. kind = vHP.w: 0 roupa e corpo (textura), 1 pele da cabeça, 2 mecha
// (xyz = através do fio, ao longo dele, tom), 3 orelha, 4 crespo (xyz = lugar),
// 5 fio de barba (como a mecha), 6 globo do olho (6,4 o esquerdo), 7 boca por dentro (7,4 dentes e língua).
export const HEAD_FRAG_PARS = /* glsl */`
varying vec4 vHP;
uniform mat3 uHeadR; uniform sampler2D uMask;
uniform vec3 uSkin; uniform vec3 uHair; uniform vec3 uBeard; uniform vec3 uBrow; uniform vec3 uIris;
uniform vec4 uFace; uniform vec4 uFace2; uniform vec4 uTraits;
${PALP}
float gH = 0.0;            // relevo miúdo (m), vira normal depois
float gRough = -1.0;       // brilho próprio desta parte (< 0: o da peça)
float gStrand = 0.0;       // 1 = fio: brilho em faixa
vec3 gFw = vec3(0.0); vec4 gMask = vec4(0.0); // derivadas e máscara, lidas antes dos desvios
float gFora = 1.0;         // quanto da luz de fora chega (boca por dentro)
float gEye = 0.0; vec3 gEyeN = vec3(0.0); vec3 gGlow = vec3(0.0);
float n3(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  vec4 a = vec4(i.xy, i.xy + 1.0); vec2 z = vec2(i.z, i.z + 1.0);
  #define H3(X, Y, Z) fract(sin(dot(vec3(X, Y, Z), vec3(127.1, 311.7, 74.7))) * 43758.5453)
  return mix(mix(mix(H3(a.x, a.y, z.x), H3(a.z, a.y, z.x), f.x), mix(H3(a.x, a.w, z.x), H3(a.z, a.w, z.x), f.x), f.y),
             mix(mix(H3(a.x, a.y, z.y), H3(a.z, a.y, z.y), f.x), mix(H3(a.x, a.w, z.y), H3(a.z, a.w, z.y), f.x), f.y), f.z);
}
float gs(float v, float s) { v /= s; return exp(-v * v); }
// Quanto do ruído desta frequência ainda cabe no pixel (longe vira a média).
float fits(float w) { return 1.0 - smoothstep(0.35, 1.1, w); }

const vec3 EYE = vec3(${f(EYE.x)}, ${f(EYE.y)}, ${f(EYE.z)});
float mouthLine(float z) { float a = min(1.0, abs(z) / 0.026); return ${f(MOUTH.y)} - 0.0010 * gs(z, 0.006) + 0.0012 * a * a * a; }

// Abertura do olho no lugar canônico: x ao longo dela (-1 a 1), altura da borda de cima e da de baixo.
vec2 abertura(float t) { float tt = max(0.0, 1.0 - t * t), k = 0.0009 * t; return vec2(k + 0.0066 * pow(tt, 0.60) * (1.0 - 0.10 * t), k - 0.0050 * pow(tt, 0.78)); }

// Pálpebras: dobra, linha dos cílios e a borda úmida. A malha é que abre e fecha.
vec3 lidSkin(vec3 col, vec3 P) {
  vec2 q = vec2(abs(P.z) - EYE.z, P.y - EYE.y);
  if (P.x < 0.050 || abs(q.x) > 0.024 || abs(q.y) > 0.018) return col;
  float hw = 0.0136, t = clamp(q.x / hw, -1.0, 1.0), k = q.x / hw, aa = gFw.y * 0.75 + 1e-5; vec2 b = abertura(t);
  col *= 1.0 - 0.22 * gs(q.y - (b.x + 0.0034 + 0.0008 * t), 0.0010) * smoothstep(1.32, 0.75, abs(k));
  float wing = smoothstep(-1.1, 0.9, k), lt = 0.0005 + 0.0007 * wing, edge = b.x + 0.0072 * max(0.0, k - 0.92);
  float lash = smoothstep(lt + aa, lt * 0.35, abs(q.y - edge - lt * 0.30)) * smoothstep(-1.02, -0.72, k) * smoothstep(1.14, 1.0, k);
  float low = smoothstep(0.0006 + aa, 0.0, abs(q.y - b.y + 0.0004)) * smoothstep(1.02, 0.8, abs(k));
  float umida = smoothstep(0.0001, 0.0008, min(b.x - q.y, q.y - b.y)) * step(abs(q.x), hw);
  col = mix(col, uSkin * vec3(0.92, 0.55, 0.50), umida * 0.8); if (umida > 0.5) gRough = 0.32;
  col = mix(col, vec3(0.012, 0.008, 0.007), lash * 0.90);
  return mix(col, col * vec3(0.55, 0.42, 0.40), low * 0.50);
}

// Globo do olho: vHP.xyz é a direção a partir do centro dele, no referencial da cabeça.
vec3 globo(vec3 V) {
  float sd = vHP.w > 6.2 ? -1.0 : 1.0, lum = dot(uSkin, vec3(0.25, 0.65, 0.10)); vec3 n = normalize(vHP.xyz);
  float qx = sd * n.z * 0.0163, t = clamp(qx / 0.0136, -1.0, 1.0), rr = sqrt(max(1e-6, 0.0163 * 0.0163 - qx * qx)); vec2 b = abertura(t) - 0.0025;
  float Au = asin(clamp(b.x / rr, -1.0, 1.0)), Al = asin(clamp(b.y / rr, -1.0, 1.0)), vao = max(0.0, Au - Al), an0 = atan(n.y, n.x);
  Au -= 0.84 * vao * palpCima(); Al += 0.16 * vao * palpBaixo();
  float yaw = uFace.x * 0.42 - sd * 0.015, pit = uFace.y * 0.26;
  vec3 g = normalize(vec3(cos(yaw) * cos(pit), sin(pit), sin(yaw) * cos(pit)));
  float an = acos(clamp(dot(n, g), -1.0, 1.0)), ri = 0.400, r = an / ri;
  vec3 e1 = normalize(cross(vec3(0.0, 1.0, 0.0), g)), e2 = cross(g, e1); float ph = atan(dot(n, e2), dot(n, e1));
  float corner = smoothstep(0.55, 1.0, abs(t));
  vec3 scl = mix(vec3(0.80, 0.78, 0.76), vec3(0.62, 0.42, 0.38), corner * (t < 0.0 ? 0.75 : 0.45)) * mix(1.0, 0.80, smoothstep(0.35, 0.05, lum));
  float fib = n3(vec3(ph * 7.0, r * 2.0, 3.0 + sd)) * 0.6 + n3(vec3(ph * 17.0, r * 3.0, 9.0)) * 0.4;
  vec3 ir = uIris * (0.55 + 0.95 * fib) * (0.75 + 0.75 * smoothstep(1.0, 0.45, r)) * (1.25 - 0.55 * dot(n - g, vec3(0.0, 1.0, 0.0)) / ri);
  ir = mix(ir, uIris * 0.16, smoothstep(0.76, 1.0, r));
  ir = mix(vec3(0.004), ir, smoothstep(0.36, 0.42, r));
  vec3 e = mix(ir, scl, smoothstep(0.94, 1.07, r));
  float sh = smoothstep(-0.02, 0.24, Au - an0);
  e *= mix(0.25, 1.0, sh) * mix(0.70, 1.0, smoothstep(0.0, 0.10, an0 - Al));
  // Ponto de luz: fixo no espaço da cabeça, para o olho ter vida em qualquer luz.
  vec3 rf = reflect(-V, normalize(n + 0.25 * g));
  gGlow += vec3(1.0, 0.98, 0.95) * (0.62 * smoothstep(0.972, 0.984, dot(rf, normalize(vec3(0.86, 0.36, -0.30)))) + 0.10 * smoothstep(0.93, 0.99, dot(rf, normalize(vec3(0.85, -0.30, 0.42))))) * mix(0.45, 1.0, sh) * (1.0 - 0.9 * uFace.z);
  gEye = 1.0; gEyeN = n; return e;
}

// Boca por dentro: 7 é a parede; 7,4 língua (x = 1) e dentes (2 em cima, 3 embaixo; y ao longo da arcada, z altura).
vec3 bocaDentro() {
  float op = smoothstep(0.02, 0.45, uFace.w); gRough = 0.55; gFora = mix(0.10, 0.45, op);
  if (vHP.w < 7.2) { gRough = 0.9; float labio = smoothstep(0.076, 0.092, vHP.x); gFora = mix(0.04, 0.30, op) * smoothstep(0.020, 0.085, vHP.x) + 0.55 * labio; return mix(vec3(0.30, 0.050, 0.045), mix(uSkin * vec3(0.85, 0.52, 0.48), vec3(0.42, 0.13, 0.12), 0.4), labio); }
  if (vHP.x < 1.5) return vec3(0.36, 0.095, 0.085) * (0.85 + 0.3 * n3(vHP.yzz * 900.0));
  float cima = step(vHP.x, 2.5), tw = mix(0.0056, 0.0080 - 0.0014 * step(0.0080, abs(vHP.y)), cima), h = mix(1.0 - vHP.z, vHP.z, cima); // h: 0 na ponta do dente, 1 na gengiva
  float f = fract(vHP.y / tw + 0.5 * (1.0 - cima)), vinco = 1.0 - 0.40 * smoothstep(0.0009, 0.0002, min(f, 1.0 - f) * tw);
  vec3 m = mix(vec3(0.74, 0.71, 0.64) * vinco, vec3(0.42, 0.13, 0.12), smoothstep(0.62, 0.70, h - 0.10 * (vinco - 0.6)));
  gRough = 0.28; gFora = mix(0.12, 0.90, op) * smoothstep(0.040, 0.010, abs(vHP.y)) * mix(1.0, 0.70, h); return m;
}

// Cobertura do couro. O olho lê a máquina zero já como cabelo: a conta escurece
// cedo, para o degradê subir por igual.
float scalpAt(float m, float dots, float k) {
  m = 1.0 - pow(1.0 - m, 1.8);
  return clamp(mix(m, smoothstep(0.82 - m, 1.12 - m, dots) * smoothstep(0.02, 0.16, m), 0.7 * k), 0.0, 1.0) * 0.96;
}

vec3 headSkin(vec3 V) {
  vec3 P = vHP.xyz; float az = abs(P.z), fr = smoothstep(0.02, 0.05, P.x);
  vec4 M = gMask;
  float lum = dot(uSkin, vec3(0.25, 0.65, 0.10)), fair = smoothstep(0.10, 0.45, lum);
  vec3 col = uSkin * (0.955 + 0.09 * n3(P * 42.0));
  // Sangue perto da pele: bochecha, ponta do nariz, orelha e queixo.
  float red = 0.75 * gs(length(P - vec3(0.066, -0.026, sign(P.z) * 0.044)), 0.021) + 0.9 * gs(length(P - vec3(0.108, -0.036, 0.0)), 0.012) + 0.35 * gs(length(P - vec3(0.088, -0.098, 0.0)), 0.014);
  red *= 0.8 + 0.5 * n3(P * 130.0);
  col *= mix(vec3(1.0), mix(vec3(1.0, 0.90, 0.88), vec3(1.06, 0.80, 0.76), fair), clamp(red, 0.0, 1.0) * (0.55 + 0.6 * uTraits.x));
  // Ao redor dos olhos, lado do nariz e canto da boca: mais fundo e mais quente.
  vec3 deep = mix(vec3(0.66, 0.56, 0.54), vec3(0.72, 0.58, 0.54), fair);
  float so = gs(length(vec2((az - 0.0310) / 1.30, P.y - 0.0045)), 0.0135) * fr;
  col *= mix(vec3(1.0), deep, 0.28 * so);
  col *= mix(vec3(1.0), deep, 0.26 * gs(length(vec2(az - 0.0115, P.y - 0.0070)), 0.0065) * fr);
  col *= mix(vec3(1.0), deep, 0.24 * gs(length(vec2(az - 0.0195 - 0.25 * (P.y + 0.040), (P.y + 0.0410) * 0.55)), 0.0034) * smoothstep(0.070, 0.085, P.x));
  col *= mix(vec3(1.0), deep, 0.55 * gs(length(vec2((az - 0.0070) * 0.75, P.y + 0.0478)), 0.0031) * smoothstep(0.085, 0.095, P.x));
  col *= mix(vec3(1.0), deep, 0.12 * gs(P.y + 0.0835, 0.0040) * gs(P.z, 0.016) * fr);
  // Sardas (só em quem tem).
  if (uTraits.y > 0.0) { float s = smoothstep(0.70, 0.82, n3(P * 520.0)) * gs(length(vec2(P.y + 0.018, az * 0.45)), 0.022) * fr; col *= mix(vec3(1.0), vec3(0.72, 0.52, 0.42), s * uTraits.y); }
  // Barba feita: um tom mais frio e mais escuro.
  col *= mix(vec3(1.0), mix(vec3(0.90, 0.88, 0.88), vec3(0.80, 0.83, 0.87), fair), M.a * uTraits.z);
  // Lábios.
  float ml = mouthLine(P.z), dy = P.y - ml, wz = az / 0.0268, body_ = sqrt(max(0.0, 1.0 - wz * wz));
  float upL = (0.0066 - 0.0016 * gs(P.z, 0.0035)) * pow(body_, 0.72), loL = 0.0088 * pow(body_, 0.80);
  float la = 0.0007 + gFw.y * 0.5, lip = smoothstep(-la, la, upL - dy) * smoothstep(-la, la, dy + loL) * step(wz, 1.0) * fr;
  vec3 lipC = uSkin * mix(vec3(0.66, 0.44, 0.42), vec3(0.80, 0.42, 0.40), fair); lipC = mix(lipC, uSkin * vec3(0.95, 0.66, 0.62), 0.30 * smoothstep(0.0, -loL, dy));
  col = mix(col, lipC * (0.92 + 0.16 * n3(vec3(P.z * 900.0, P.y * 160.0, 0.0))), lip * 0.72);
  gH += lip * 0.00008 * n3(vec3(P.z * 1100.0, P.y * 220.0, 0.0));
  // Encontro dos lábios: a malha abre; aqui só o vinco, que some quando ela abre.
  float fechada = 1.0 - smoothstep(0.02, 0.15, uFace.w);
  col *= 1.0 - (0.15 + 0.25 * fechada) * gs(dy, 0.00080) * smoothstep(1.06, 0.86, wz) * fr;
  col *= 1.0 - 0.18 * gs(length(vec2(az - 0.0272, dy)), 0.0026) * fr;
  // Fios curtos: no couro, na barba e na sobrancelha. O desenho do fio some com a
  // distância e fica só a cobertura média.
  float w1 = max(gFw.x, max(gFw.y, gFw.z)) * 900.0, k1 = fits(w1);
  float dots = clamp((n3(P * 1500.0) - 0.5) * 1.5 + 0.5, 0.0, 1.0), scalp = M.r;
  col = mix(col, uHair * (0.75 + 0.5 * dots), scalpAt(scalp, dots, k1)); dots = mix(0.5, dots, k1);
  // Barba rala é fio curto: ponto menor e mais junto que o da barba cheia.
  float bd = M.g, rala = smoothstep(0.70, 0.35, bd), bz = n3(mix(vec3(P.z * 1300.0, P.y * 420.0, P.x * 700.0), vec3(P.z * 2300.0, P.y * 1500.0, P.x * 2300.0), step(0.5, rala)));
  float k2 = mix(k1, fits(w1 * 2.2), step(0.5, rala));
  bz = clamp((bz - 0.5) * 1.5 + 0.5, 0.0, 1.0);
  float bc = mix(bd, smoothstep(0.84 - bd, 1.14 - bd, bz) * smoothstep(0.02, 0.14, bd), mix(0.7, 0.42, rala) * k2);
  col = mix(col, uBeard * (0.50 + 0.6 * mix(0.5, bz, k2)), clamp(bc, 0.0, 1.0) * 0.95);
  float hz = n3(vec3((az * 0.75 - P.y * 1.1) * 1700.0, (az + P.y * 0.6) * 210.0, 4.0)), br = M.b;
  col = mix(col, uBrow * (0.55 + 0.9 * hz), smoothstep(0.98 - br, 1.34 - br, mix(0.5, hz, fits(w1)) * 0.80 + 0.22) * smoothstep(0.02, 0.30, br) * 0.94);
  float fur = max(max(scalp, bd), br);
  gH += 0.00022 * fur * (max(dots * scalp, max(bz * bd, hz * br)) - 0.5) * k1;
  gH += 0.00005 * (1.0 - fur) * n3(P * 1150.0) * k1 + 0.00010 * (1.0 - fur) * n3(P * 330.0) * fits(w1 * 0.3);
  // Testa, nariz e maçã brilham mais; a barba e o couro com cabelo, menos.
  float oil = 0.5 * gs(length(P - vec3(0.105, -0.028, 0.0)), 0.016) + 0.35 * gs(length(P - vec3(0.088, 0.050, 0.0)), 0.034) + 0.30 * gs(length(P - vec3(0.070, -0.004, sign(P.z) * 0.050)), 0.013);
  if (gRough < 0.0) gRough = mix(mix(0.60, 0.44, clamp(oil, 0.0, 1.0)), 0.78, fur);
  gRough = mix(gRough, 0.40, lip * 0.8);
  return lidSkin(col, P);
}

// Mecha: x corre através do fio, y da raiz (0) à ponta (1), z é o tom da mecha.
vec3 hairStrand(vec3 base) {
  float w = gFw.x, a = n3(vec3(vHP.x * 1.0, vHP.y * 2.5, vHP.z * 31.0)), b = n3(vec3(vHP.x * 2.7, vHP.y * 4.0, vHP.z * 17.0));
  float s = mix(0.5, mix(a, b, 0.45), fits(w));
  gH += 0.00055 * (s - 0.5); gStrand = 1.0; gRough = 0.52;
  vec3 c = base * mix(0.52, 1.34, s) * mix(0.80, 1.18, fract(vHP.z * 7.31));
  return c * mix(0.42, 1.0, smoothstep(0.0, 0.32, vHP.y)) * mix(1.0, 1.10, smoothstep(0.6, 1.0, vHP.y));
}
vec3 hairCurl() {
  vec3 P = vHP.xyz; float w = max(gFw.x, max(gFw.y, gFw.z));
  float a = n3(P * 300.0 + 3.0 * n3(P * 120.0)), b = n3(P * 760.0), s = mix(0.5, a, fits(w * 260.0)) * 0.65 + mix(0.5, b, fits(w * 700.0)) * 0.35;
  // Onde a máquina passou, a pele aparece entre os fios.
  float sc = scalpAt(gMask.r, clamp((n3(P * 1500.0) - 0.5) * 1.5 + 0.5, 0.0, 1.0), fits(w * 900.0));
  gH += 0.0018 * (s - 0.5) * smoothstep(0.5, 1.0, gMask.r); gRough = 0.86;
  return mix(uSkin, uHair * mix(0.35, 1.55, smoothstep(0.25, 0.78, s)), sc);
}
vec3 earSkin() {
  float fair = smoothstep(0.10, 0.45, dot(uSkin, vec3(0.25, 0.65, 0.10))); gRough = 0.55;
  return uSkin * mix(vec3(0.94, 0.86, 0.84), vec3(1.0, 0.80, 0.76), fair * 0.8) * mix(1.0, 0.45, vHP.x);
}
`;

// Textura do jogador, pintada em canvas (nada é baixado). Um mapa por jogador com
// todas as partes lado a lado (camisa, mangas, calção, meião, pele, cabelo, luvas e,
// para longe, o rosto) e o relevo do tecido, um só para todos. A chuteira tem a dela
// (calcado/pintura.js).
// As medidas são em 512; na vitrine a mesma pintura sai ampliada (scale).
//
// Convenção de u nos tubos: 0,25 = frente, 0,75 = costas, crescendo para a
// direita de quem olha de fora (texto pintado da esquerda para a direita sai legível).
import { contrast, drawCrest, hex, kitColors, lum, numberInk, shade } from '../../../data/crests.js';
import * as THREE from 'three';
import { headSteps, paintHead } from './face.js';

export const SIZE = 512;

// Luva do goleiro: dorso na cor dela, palma de espuma clara, punho escuro (ou na cor da camisa, se a luva já é escura).
export function coresLuva(L, kit) { const escura = lum(L.glove) < 0.2; return { dorso: L.glove, palma: L.glove === 0xf0f0f0 ? 0xd4d9dd : 0xeceae4, punho: escura ? kitColors(kit || {}, true).shirt : 0x1b1d22 }; }

// Retângulos [x, y, largura, altura] em pixels do canvas (y para baixo).
export const R = {
  torso: [0, 0, 512, 256],
  sleeveL: [0, 256, 192, 64], sleeveR: [192, 256, 192, 64],
  shortsL: [0, 320, 192, 64], shortsR: [192, 320, 192, 64],
  legL: [0, 384, 96, 128], legR: [96, 384, 96, 128],
  glove: [192, 448, 64, 64],
  skin: [256, 384, 32, 32], band: [288, 384, 32, 32], wrist: [256, 416, 32, 32], tape: [288, 416, 32, 32],
  hair: [320, 384, 64, 64],
  trim: [256, 448, 64, 64], inner: [320, 448, 32, 64], innerS: [352, 448, 32, 64],
  head: [384, 256, 128, 256],
};

// Ponto (u, v) de um retângulo → coordenada de textura (com margem contra vazamento).
export const MARGIN = 1.5;
export function uvOf(rect, u, v, out, k) {
  const m = MARGIN;
  out[k] = (rect[0] + m + u * (rect[2] - 2 * m)) / SIZE;
  out[k + 1] = 1 - (rect[1] + m + (1 - v) * (rect[3] - 2 * m)) / SIZE;
}

// Pseudoaleatório determinístico (as texturas compartilhadas não mudam entre recargas).
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

// ---------- relevo compartilhado ----------
let shared = null;
export const sharedNormal = () => shared || (shared = makeNormalMap());

// Gaussiana: exp(-(x/s)²).
const gs = (x, s) => Math.exp(-(x / s) * (x / s));

// Relevo do tecido: altura procedural por região → mapa de normais.
function makeNormalMap() {
  const N = SIZE, H = new Float32Array(N * N), rnd = rng(1234567);
  const add = (rect, fn) => {
    const [x0, y0, w, h] = rect;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const u = (x + 0.5) / w, v = 1 - (y + 0.5) / h;
      H[(y0 + y) * N + x0 + x] += fn(u, v, x, y);
    }
  };
  // Ruído suave barato: soma de senos com fases sorteadas.
  const waves = (n, f0, f1) => Array.from({ length: n }, () => [f0 + rnd() * (f1 - f0), rnd() * 6.283, rnd() * 6.283, rnd() * 2 - 1]);
  const W1 = waves(7, 3, 9), W2 = waves(5, 10, 22);
  const noise = (u, v, W) => { let s = 0; for (const [f, p, q, d] of W) s += Math.sin((u * 2 + d * v) * f + p) * Math.sin((v * 1.5 - d * u) * f + q); return s / W.length; };
  // Camisa: diagonais das axilas para o peito e um ruído leve; as dobras de verdade são do
  // tecido (pano.js). Uma linha de costura perto de cada barra.
  add(R.torso, (u, v) => {
    const side = Math.min(Math.abs(u - 0), Math.abs(u - 0.5), Math.abs(u - 1));
    const pit = gs(side, 0.07) * gs(v - 0.76, 0.10) * Math.sin((v * 1.0 + side * 2.2) * 60) * 0.5;
    return pit + noise(u, v, W1) * 0.35 + noise(u, v, W2) * 0.12 - 0.8 * gs(v - 0.024, 0.004);
  });
  for (const r of [R.sleeveL, R.sleeveR]) add(r, (u, v) => noise(u, v, W1) * 0.4 - 0.8 * gs(v - 0.10, 0.014));
  // Calção: costura da barra e do meio, cós franzido.
  for (const r of [R.shortsL, R.shortsR]) add(r, (u, v) => noise(u, v, W2) * 0.2 - 0.9 * gs(v - 0.065, 0.012) + (v > 0.915 ? Math.sin(u * 6.283 * 32) * 0.7 : 0));
  // Meião: nervuras verticais finas; pele lisa em cima (some onde a meia baixa deixa a canela de fora).
  for (const r of [R.legL, R.legR]) add(r, (u, v) => (v < 0.27 ? Math.sin(u * 6.283 * 24) * 0.45 : v < 0.455 ? Math.sin(u * 6.283 * 24) * 0.12 : 0));
  // (A gola fica sem relevo: o desenho dela vai e volta, e o relevo riscaria cada dobra. O canelado é tinta.)
  add(R.glove, (u, v) => Math.sin(v * 50) * 0.3);
  // Altura → normal (escala diferente por região: tecido marcado, pele lisa).
  const data = new Uint8ClampedArray(N * N * 4);
  const s = 0.9;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x;
    const hx = H[y * N + Math.min(N - 1, x + 1)] - H[y * N + Math.max(0, x - 1)];
    const hy = H[Math.min(N - 1, y + 1) * N + x] - H[Math.max(0, y - 1) * N + x];
    // Canvas: y cresce para baixo = v decresce.
    let nx = -hx * s, ny = hy * s, nz = 1;
    const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    data[i * 4] = (nx * 0.5 + 0.5) * 255; data[i * 4 + 1] = (ny * 0.5 + 0.5) * 255; data[i * 4 + 2] = (nz * 0.5 + 0.5) * 255; data[i * 4 + 3] = 255;
  }
  const cv = document.createElement('canvas');
  cv.width = cv.height = N;
  cv.getContext('2d').putImageData(new ImageData(data, N, N), 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 4;
  return t;
}

// ---------- pintura do jogador ----------

// Desenha texto ajustado a uma caixa (centro cx, cy; altura h; esticado sx na horizontal).
function text(g, s, cx, cy, h, sx, fill, stroke, lw, weight = 900) {
  if (!s) return;
  g.save();
  g.translate(cx, cy);
  g.scale(sx, 1);
  g.font = `${weight} ${h}px "Arial Black", "Segoe UI Black", Impact, sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  if (stroke != null && lw > 0) { g.lineJoin = 'round'; g.lineWidth = lw; g.strokeStyle = hex(stroke); g.strokeText(s, 0, 0); }
  g.fillStyle = hex(fill); g.fillText(s, 0, 0);
  g.restore();
}

// Desenha uma faixa de x0 a x1 repetida em ±largura (para padrões que cruzam a costura).
function wrapRect(g, rect, fn) {
  g.save();
  g.beginPath(); g.rect(rect[0], rect[1], rect[2], rect[3]); g.clip();
  for (const off of [-rect[2], 0, rect[2]]) { g.save(); g.translate(rect[0] + off, rect[1]); fn(rect[2], rect[3]); g.restore(); }
  g.restore();
}

// Tecido: trama fina e leve escurecimento lateral (dá volume mesmo na sombra).
function fabric(g, rect, base, seed) {
  const r = rng(seed);
  g.save();
  g.globalAlpha = 0.06;
  for (let i = 0; i < 160; i++) {
    g.fillStyle = r() < 0.5 ? '#000' : '#fff';
    g.fillRect(rect[0] + r() * rect[2], rect[1] + r() * rect[3], 1 + r() * 2, 1);
  }
  g.restore();
}

// look: o de index.js (makeLook). scale: ampliação da vitrine (1 = partida); nela o
// rosto é todo do sombreador e não precisa ser pintado.
export function paintPlayer(g, kit, look, scale = 1) {
  const C = kitColors(kit, look.gk);
  g.setTransform(scale, 0, 0, scale, 0, 0);
  const fillR = (rect, c) => { g.fillStyle = hex(c); g.fillRect(rect[0], rect[1], rect[2], rect[3]); };
  g.clearRect(0, 0, SIZE, SIZE);

  // ---- camisa (tronco) ----
  const T = R.torso, [tx, ty, tw, th] = T;
  fillR(T, C.shirt);
  const pat = C.pattern;
  // u (0..1) e v (0..1, de baixo para cima) → pixel do tronco
  const PX = (u) => u * tw, PY = (v) => (1 - v) * th;
  wrapRect(g, T, (w, h) => {
    g.fillStyle = hex(C.p2);
    if (pat === 'listras') {
      const n = 14;
      for (let k = 0; k < n; k++) { const u0 = (k + 0.5) / n; g.fillRect(PX(u0) - w / n * 0.22, 0, w / n * 0.44, h); }
    } else if (pat === 'aros') {
      for (const v0 of [0.12, 0.36, 0.6, 0.84]) g.fillRect(0, PY(v0 + 0.07), w, h * 0.12);
    } else if (pat === 'faixa') {
      // Faixa diagonal: do ombro esquerdo ao quadril direito, na frente e nas costas.
      const band = (ua, va, ub, vb) => { const d = 0.056; g.beginPath(); g.moveTo(PX(ua - d), PY(va)); g.lineTo(PX(ua + d), PY(va)); g.lineTo(PX(ub + d), PY(vb)); g.lineTo(PX(ub - d), PY(vb)); g.closePath(); g.fill(); };
      band(0.377, 1.05, 0.093, -0.05);   // frente: ombro esquerdo (u maior) → quadril direito
      band(0.623, 1.05, 0.907, -0.05);   // costas
    } else if (pat === 'ombros') {
      g.beginPath(); g.moveTo(0, PY(0.80)); g.lineTo(PX(0.25), PY(0.71)); g.lineTo(PX(0.5), PY(0.80)); g.lineTo(PX(0.75), PY(0.75)); g.lineTo(w, PY(0.80)); g.lineTo(w, 0); g.lineTo(0, 0); g.closePath(); g.fill();
    } else if (pat === 'metade') {
      g.fillRect(PX(0.25), 0, w * 0.5, h);
    } else if (pat === 'goleiro') {
      // Painéis laterais e ombros mais escuros (camisa de goleiro).
      for (const u0 of [0, 0.5, 1]) g.fillRect(PX(u0) - w * 0.06, 0, w * 0.12, h);
      g.fillRect(0, 0, w, PY(0.874));
    } else {
      // Liso: só painéis laterais discretos.
      g.globalAlpha = 0.35;
      for (const u0 of [0, 0.5, 1]) g.fillRect(PX(u0) - w * 0.035, PY(0.8), w * 0.07, h * 0.8);
      g.globalAlpha = 1;
    }
  });
  if (look.suit) {
    // Agasalho: jaqueta lisa com zíper e faixa no peito.
    fillR(T, C.shirt);
    g.fillStyle = hex(C.p2); g.fillRect(tx, ty + PY(0.80), tw, 9);
    g.fillStyle = hex(shade(C.shirt, 0.55)); g.fillRect(tx + PX(0.25) - 2, ty, 4, th);
    g.fillStyle = hex(0xc9ced3); g.fillRect(tx + PX(0.25) - 0.7, ty, 1.4, th);
    g.strokeStyle = hex(shade(C.shirt, 0.7)); g.lineWidth = 1.4;
    for (const m of [1, -1]) { g.beginPath(); g.moveTo(tx + PX(0.25 + m * 0.085), ty + PY(0.30)); g.lineTo(tx + PX(0.25 + m * 0.125), ty + PY(0.12)); g.stroke(); }
  }
  // Barra e gola: frisos na cor de acabamento.
  g.fillStyle = hex(C.trim);
  g.fillRect(tx, ty + th - 5, tw, 5);
  // Número nas costas (com nome acima, se houver), número pequeno na frente, escudo no peito esquerdo.
  const numS = look.suit ? '' : String(look.num);
  const back = numberInk(C, 'costas'), chest = numberInk(C, 'peito'), label = numberInk(C, 'nome');
  // Número grande (≈ 30 cm) e de traço grosso: é o que se lê de longe.
  text(g, numS, tx + PX(0.75), ty + PY(0.57), 108, numS.length > 1 ? 0.98 : 1.25, back.fill, back.line, back.wide ? 12 : 7);
  if (look.name && !look.suit) {
    const nm = look.name.toUpperCase();
    g.save(); g.font = '800 21px "Arial Black", Impact, sans-serif';
    const wN = g.measureText(nm).width; g.restore();
    const sx = Math.min(1.2, 124 / Math.max(1, wN));
    text(g, nm, tx + PX(0.75), ty + PY(0.87), 19, sx * 1.08, label.fill, label.wide ? label.line : null, 4, 800);
  }
  text(g, numS, tx + PX(0.25), ty + PY(0.645), 36, 1.2, chest.fill, chest.line, chest.wide ? 5.5 : 3);
  // (Na pintura do tronco 1 cm mede 5,2 px de lado e 3,9 de altura: o escudo entra esticado para sair certo.)
  g.save(); g.translate(tx + PX(0.334), ty + PY(0.822)); g.scale(1.3, 1); drawCrest(g, 0, 0, 12.5, C.crest, C.shirt, C.p2); g.restore();
  if (scale === 1) fabric(g, T, C.shirt, 11); // (ampliada, a trama é a do sombreador)

  // ---- mangas ----
  for (const [rect, s] of [[R.sleeveL, -1], [R.sleeveR, 1]]) {
    const sl = pat === 'mangas' ? C.p2 : C.shirt;
    fillR(rect, sl);
    const [x, y, w, h] = rect;
    if (pat === 'listras' && !look.gk) { g.fillStyle = hex(C.p2); for (let k = 0; k < 6; k++) g.fillRect(x + (k + 0.5) * w / 6 - w / 30, y, w / 15, h); }
    if (pat === 'ombros') { g.fillStyle = hex(C.p2); g.fillRect(x, y, w, h * 0.45); }
    if (look.gk || look.long || look.suit) {
      // Manga longa: punho e, no goleiro, cotoveleira acolchoada.
      if (look.gk) { g.fillStyle = hex(shade(sl, 0.62)); g.fillRect(x + w * 0.15, y + h * 0.42, w * 0.25, h * 0.14); }
      if (look.suit) { g.fillStyle = hex(C.trim); for (const u0 of s < 0 ? [0.5] : [0, 1]) g.fillRect(x + u0 * w - 5, y, 10, h); }
      g.fillStyle = hex(C.trim); g.fillRect(x, y + h - 6, w, 6);
    } else {
      g.fillStyle = hex(C.trim); g.fillRect(x, y + h - 9, w, 9);
      g.fillStyle = hex(C.shirt === C.trim ? C.p2 : C.shirt); g.fillRect(x, y + h - 6, w, 2);
    }
    if (scale === 1) fabric(g, rect, sl, 20 + s);
    // Braçadeira de capitão no braço esquerdo, com o "C" do lado de fora (u = 0,5).
    if (look.captain && s < 0 && !look.gk) {
      const bc = Math.abs(lum(sl) - lum(0xf2d230)) > 0.25 ? 0xf2d230 : 0x1a2340;
      g.fillStyle = hex(bc); g.fillRect(x, y + h * 0.36, w, h * 0.27);
      g.fillStyle = hex(shade(bc, 0.75)); g.fillRect(x, y + h * 0.36, w, 1.5); g.fillRect(x, y + h * 0.63 - 1.5, w, 1.5);
      text(g, 'C', x + w * 0.5, y + h * 0.5, h * 0.22, 1.1, contrast(bc), null, 0);
    }
  }

  // ---- calção ----
  // Uma metade em cada retângulo, do cós (em cima) à barra; 41 cm de altura.
  for (const rect of [R.shortsL, R.shortsR]) fillR(rect, C.shorts);
  const stripe = Math.abs(lum(C.shirt) - lum(C.shorts)) > 0.15 ? C.shirt : C.trim;
  for (const [rect, side] of [[R.shortsL, -1], [R.shortsR, 1]]) {
    const [x, y, w, h] = rect;
    g.fillStyle = hex(stripe);
    const uo = side < 0 ? 0.5 : 0; // lado de fora da perna
    for (const u0 of uo ? [uo] : [0, 1]) g.fillRect(x + u0 * w - 5, y, 10, h);
    g.fillRect(x, y + h - 2.6, w, 2.6); // barra
    g.fillStyle = hex(shade(C.shorts, 0.78)); g.fillRect(x, y, w, 5.5); // cós franzido
    g.fillStyle = hex(shade(C.shorts, 0.6)); for (let k = 0; k < 32; k++) g.fillRect(x + (k + 0.5) * w / 32, y, 0.9, 5.5);
    if (side < 0) text(g, numS, x + 0.285 * w, y + h * 0.74, 17, numS.length > 1 ? 1.45 : 1.7, numberInk(C, 'calcao').fill, null, 0); // (de frente se lê inteiro)
  }

  // ---- pernas: pele em cima, meião embaixo ----
  for (const [rect, side] of [[R.legL, -1], [R.legR, 1]]) {
    const [x, y, w, h] = rect, dn = look.low ? 0.17 / 0.9 : 0, top = h * (0.545 + dn);
    if (look.suit) { // calça do agasalho, com faixa do lado de fora
      fillR(rect, C.shorts);
      g.fillStyle = hex(stripe); for (const u0 of side < 0 ? [0.5] : [0, 1]) g.fillRect(x + u0 * w - 3, y, 6, h);
      g.fillStyle = hex(shade(C.shorts, 0.75)); g.fillRect(x, y + h * 0.935, w, h * 0.065);
      continue;
    }
    fillR(rect, look.skin);
    g.fillStyle = hex(shade(look.skin, 0.93)); g.fillRect(x, y + top - 20, w, 20); // sombra da canela
    g.fillStyle = hex(C.socks); g.fillRect(x, y + top, w, h - top);
    // Dobra do meião (punho, d ≈ 0,49–0,535): faixa com friso e sombra embaixo da dobra.
    const cuffH = 6;
    g.fillStyle = hex(shade(C.socks, 1.06)); g.fillRect(x, y + top, w, cuffH);
    g.fillStyle = hex(look.gk ? shade(C.socks, 0.7) : C.trim);
    g.fillRect(x, y + top, w, 2);
    if (!look.gk) g.fillRect(x, y + top + 3, w, 1.5);
    g.fillStyle = hex(shade(C.socks, 0.62)); g.fillRect(x, y + top + cuffH, w, 1.5);
    if (!look.gk) { g.fillStyle = hex(C.trim); g.fillRect(x, y + top + 10, w, 2); }
    // Caneleira por baixo do meião (d ≈ 0,545–0,765): a frente estica e fica mais clara.
    // Some devagar para os lados e para baixo, e começa depois do friso do meião.
    const gy0 = y + Math.round(top) + 14, gy1 = y + Math.round(h * 0.85), luz = shade(C.socks, 1.12), gr = g.createLinearGradient(x + w * 0.09, 0, x + w * 0.41, 0);
    for (const [q, a] of [[0, 0], [0.28, 1], [0.72, 1], [1, 0]]) gr.addColorStop(q, `rgba(${luz >> 16 & 255},${luz >> 8 & 255},${luz & 255},${a})`);
    g.fillStyle = gr;
    for (let k = gy0; k < gy1; k++) { g.globalAlpha = 0.5 * Math.min(1, (k - gy0 + 1) / 5, (gy1 - k) / 9); g.fillRect(x + w * 0.09, k, w * 0.32, 1); }
    g.globalAlpha = 1;
  }

  // ---- luvas (goleiro) ----
  {
    const [x, y, w, h] = R.glove, cor = coresLuva(look, kit); // (as mesmas da luva de perto, luva.js)
    fillR(R.glove, cor.dorso);
    g.fillStyle = hex(shade(cor.palma, 0.9)); g.fillRect(x + w * 0.5, y, w * 0.5, h);
    g.fillStyle = hex(cor.punho); g.fillRect(x, y + h * 0.82, w, h * 0.18);
  }

  // ---- pele, cabelo, acabamento, avesso, adereços ----
  fillR(R.skin, look.skin);
  const extra = (rect, kind) => {
    const c = kind === 'branca' ? 0xf1f2f2 : kind === 'preta' ? 0x17191d : C.shirt, [x, y, w, h] = rect;
    fillR(rect, c); g.fillStyle = hex(shade(c, lum(c) > 0.5 ? 0.9 : 1.12)); for (let k = 0; k < 16; k++) g.fillRect(x + k * 2, y, 0.8, h);
  };
  extra(R.band, look.gloves || look.band); extra(R.wrist, look.wrist);
  fillR(R.tape, 0xe9e3d6); g.fillStyle = '#d3ccbd'; for (let k = 0; k < 5; k++) g.fillRect(R.tape[0], R.tape[1] + 4 + k * 6, R.tape[2], 0.7);
  paintHair(g, look);
  fillR(R.trim, C.trim);
  { // Canelado (8 fios, repetidos em volta: camisa.js) e o ponto da costura.
    const [x, y, w, h] = R.trim; g.fillStyle = hex(shade(C.trim, lum(C.trim) < 0.12 ? 1.35 : 0.84)); for (let k = 0; k < 8; k++) g.fillRect(x + (k + 0.62) * w / 8, y, w / 21, h);
    g.fillStyle = hex(shade(C.trim, 0.7)); g.fillRect(x, y + h * 0.885, w, h * 0.035); }
  // Avesso: na sombra, mas o pano deixa passar luz (o branco não fica preto por dentro).
  fillR(R.inner, shade(C.shirt, 0.72));
  fillR(R.innerS, shade(C.shorts, 0.76));
  if (scale === 1) paintHead(g, R.head, look, MARGIN);
}

// A parte demorada da pintura, aos pedaços: quem for pintado depois já a encontra pronta.
export const adiantaPintura = (look) => headSteps(R.head, look, MARGIN);

// Cabelo visto de longe: a cor, com mechas claras e escuras (o fio de perto é do
// sombreador, face.js).
function paintHair(g, look) {
  const [x, y, w, h] = R.hair, r = rng(look.seed || 5), hc = look.hair;
  g.fillStyle = hex(shade(hc, 0.9)); g.fillRect(x, y, w, h);
  g.globalAlpha = 0.5;
  for (let i = 0; i < 90; i++) { g.fillStyle = hex(shade(hc, r() < 0.5 ? 0.6 : lum(hc) < 0.15 ? 1.25 : 1.15)); g.fillRect(x + r() * w, y, 1 + r() * 2, h); }
  g.globalAlpha = 1;
}

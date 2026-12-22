// Textura do jogador, pintada em canvas (nada é baixado). Um mapa por jogador com
// todas as partes lado a lado (camisa, mangas, calção, meião, chuteira, pele,
// cabelo, luvas e, para longe, o rosto) e o relevo do tecido, um só para todos.
// As medidas são em 512; na vitrine a mesma pintura sai ampliada (scale).
//
// Convenção de u nos tubos: 0,25 = frente, 0,75 = costas, crescendo para a
// direita de quem olha de fora (texto pintado da esquerda para a direita sai legível).
import { contrast, drawCrest, hex, kitColors, lum, numberInk, shade } from '../../../data/crests.js';
import * as THREE from 'three';
import { paintHead } from './face.js';

export const SIZE = 512;

// Retângulos [x, y, largura, altura] em pixels do canvas (y para baixo).
export const R = {
  torso: [0, 0, 512, 256],
  sleeveL: [0, 256, 192, 64], sleeveR: [192, 256, 192, 64],
  trunk: [0, 320, 192, 64], shortsL: [192, 320, 96, 64], shortsR: [288, 320, 96, 64],
  legL: [0, 384, 96, 128], legR: [96, 384, 96, 128],
  boot: [192, 384, 64, 48], sole: [192, 432, 64, 16],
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
  // Camisa: dobras na cintura (horizontais), diagonais das axilas para o peito e um ruído leve.
  add(R.torso, (u, v) => {
    const waist = gs(v - 0.2, 0.13) * Math.sin(v * 70 + Math.sin(u * 25) * 1.5) * 0.9;
    const side = Math.min(Math.abs(u - 0), Math.abs(u - 0.5), Math.abs(u - 1));
    const pit = gs(side, 0.07) * gs(v - 0.72, 0.12) * Math.sin((v * 1.0 + side * 2.2) * 60) * 0.8;
    const back = gs(u - 0.75, 0.12) * gs(v - 0.88, 0.08) * Math.sin(u * 90) * 0.4;
    return waist + pit + back + noise(u, v, W1) * 0.7 + noise(u, v, W2) * 0.25;
  });
  for (const r of [R.sleeveL, R.sleeveR]) add(r, (u, v) => Math.sin(v * 38 + Math.sin(u * 12.566) * 1.2) * 0.6 * (1 - v) + noise(u, v, W1) * 0.5);
  add(R.trunk, (u, v) => {
    const crotch = gs(v - 0.1, 0.2) * Math.sin((u * 6.283 * 3) + v * 20) * 0.8;
    return crotch + noise(u, v, W1) * 0.7;
  });
  for (const r of [R.shortsL, R.shortsR]) add(r, (u, v) => Math.sin(u * 6.283 * 5 + v * 9 + Math.sin(v * 7) * 2) * 0.55 + noise(u, v, W2) * 0.3);
  // Meião: nervuras verticais finas; pele lisa em cima (some onde a meia baixa deixa a canela de fora).
  for (const r of [R.legL, R.legR]) add(r, (u, v) => (v < 0.27 ? Math.sin(u * 6.283 * 24) * 0.45 : v < 0.455 ? Math.sin(u * 6.283 * 24) * 0.12 : 0));
  add(R.trim, (u) => Math.sin(u * 6.283 * 40) * 0.6);
  add(R.glove, (u, v) => Math.sin(v * 50) * 0.3);
  add(R.boot, (u, v) => Math.sin(v * 40) * gs(u - 0.25, 0.12) * 0.25);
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
      const band = (ua, va, ub, vb) => { const d = 0.075; g.beginPath(); g.moveTo(PX(ua - d), PY(va)); g.lineTo(PX(ua + d), PY(va)); g.lineTo(PX(ub + d), PY(vb)); g.lineTo(PX(ub - d), PY(vb)); g.closePath(); g.fill(); };
      band(0.43, 1.05, 0.08, -0.05);   // frente: ombro esquerdo (u maior) → quadril direito
      band(0.57, 1.05, 0.92, -0.05);   // costas
    } else if (pat === 'ombros') {
      g.beginPath(); g.moveTo(0, PY(0.78)); g.lineTo(PX(0.25), PY(0.68)); g.lineTo(PX(0.5), PY(0.78)); g.lineTo(PX(0.75), PY(0.72)); g.lineTo(w, PY(0.78)); g.lineTo(w, 0); g.lineTo(0, 0); g.closePath(); g.fill();
    } else if (pat === 'metade') {
      g.fillRect(PX(0.25), 0, w * 0.5, h);
    } else if (pat === 'goleiro') {
      // Painéis laterais e ombros mais escuros (camisa de goleiro).
      for (const u0 of [0, 0.5, 1]) g.fillRect(PX(u0) - w * 0.06, 0, w * 0.12, h);
      g.fillRect(0, 0, w, PY(0.86));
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
  text(g, numS, tx + PX(0.75), ty + PY(0.5), 118, numS.length > 1 ? 0.92 : 1.15, back.fill, back.line, back.wide ? 12 : 7);
  if (look.name && !look.suit) {
    const nm = look.name.toUpperCase();
    g.save(); g.font = '800 21px "Arial Black", Impact, sans-serif';
    const wN = g.measureText(nm).width; g.restore();
    const sx = Math.min(1.2, 120 / Math.max(1, wN));
    text(g, nm, tx + PX(0.75), ty + PY(0.855), 21, sx, label.fill, label.wide ? label.line : null, 4, 800);
  }
  text(g, numS, tx + PX(0.25), ty + PY(0.6), 40, 1.15, chest.fill, chest.line, chest.wide ? 5.5 : 3);
  drawCrest(g, tx + PX(0.315), ty + PY(0.8), 13, C.crest, C.shirt, C.p2);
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
  fillR(R.trunk, C.shorts);
  for (const rect of [R.shortsL, R.shortsR]) fillR(rect, C.shorts);
  const stripe = Math.abs(lum(C.shirt) - lum(C.shorts)) > 0.15 ? C.shirt : C.trim;
  {
    const [x, y, w, h] = R.trunk;
    g.fillStyle = hex(shade(C.shorts, 0.75)); g.fillRect(x, y, w, h * 0.1); // cós
    g.fillStyle = hex(stripe);
    for (const u0 of [0, 0.5, 1]) g.fillRect(x + u0 * w - 3, y, 6, h);
  }
  for (const [rect, side] of [[R.shortsL, -1], [R.shortsR, 1]]) {
    const [x, y, w, h] = rect;
    g.fillStyle = hex(stripe);
    const uo = side < 0 ? 0.5 : 0; // lado de fora da perna
    for (const u0 of uo ? [uo] : [0, 1]) g.fillRect(x + u0 * w - 3, y, 6, h);
    g.fillRect(x, y + h - 4, w, 4); // barra
    if (side < 0) text(g, numS, x + 0.33 * w, y + h * 0.58, 22, 0.75, numberInk(C, 'calcao').fill, null, 0);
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
    // Caneleira por baixo do meião (d ≈ 0,545–0,765): frente mais clara, borda marcada.
    const gy0 = y + Math.round(h * (0.605 + dn * 0.85)), gy1 = y + Math.round(h * 0.85);
    g.fillStyle = hex(shade(C.socks, 1.12)); g.globalAlpha = 0.55; g.fillRect(x + w * 0.13, gy0, w * 0.24, gy1 - gy0); g.globalAlpha = 1;
    g.fillStyle = hex(shade(C.socks, 0.8)); g.globalAlpha = 0.5;
    g.fillRect(x + w * 0.13, gy0, 1, gy1 - gy0); g.fillRect(x + w * 0.37, gy0, 1, gy1 - gy0); g.fillRect(x + w * 0.13, gy1, w * 0.24, 1);
    g.globalAlpha = 1;
  }

  // ---- chuteira ----
  // u: 0,25 = peito do pé (em cima), 0 e 0,5 = lados, 0,75 = sola; v: 0 = calcanhar
  // (embaixo no retângulo), 1 = ponta (em cima). Desenhos próprios, simétricos nos dois lados.
  paintBoot(g, look);

  // ---- luvas (goleiro) ----
  {
    const [x, y, w, h] = R.glove, gc = look.glove;
    fillR(R.glove, gc);
    g.fillStyle = hex(shade(gc, 0.72)); g.fillRect(x + w * 0.5, y, w * 0.5, h); // palma
    g.fillStyle = hex(C.shirt); g.fillRect(x, y + h * 0.82, w, h * 0.18);       // punho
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
  { const [x, y, w, h] = R.trim; g.fillStyle = hex(shade(C.trim, 0.8)); for (let k = 0; k < 16; k++) g.fillRect(x + k * w / 16, y, 1, h); }
  fillR(R.inner, shade(C.shirt, 0.55));
  fillR(R.innerS, shade(C.shorts, 0.55));
  if (scale === 1) paintHead(g, R.head, look, MARGIN);
}

// Chuteira: seis modelos inventados, simétricos dos dois lados do pé.
function paintBoot(g, look) {
  const [x, y, w, h] = R.boot, bc = look.boot, ac = look.bootAccent, d = look.bootDesign | 0, sock = d === 3;
  const X = (u) => x + u * w, Yv = (v) => y + (1 - v) * h;
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = hex(bc); g.fillRect(x, y, w, h);
  // Bico um pouco mais escuro (couro mais grosso) e reflexo no peito do pé.
  const gr = g.createLinearGradient(0, Yv(1), 0, Yv(0.6));
  gr.addColorStop(0, hex(shade(bc, 0.82))); gr.addColorStop(1, hex(bc));
  g.fillStyle = gr; g.fillRect(x, Yv(1), w, Yv(0.6) - Yv(1));
  g.fillStyle = hex(ac);
  for (const m of [1, -1]) {
    // Lado (espelhado em torno do peito do pé, u = 0,25 ± ...).
    const U = (du) => X(0.25 + m * du);
    const poly = (...p) => { g.beginPath(); p.forEach(([du, v], k) => (k ? g.lineTo(U(du), Yv(v)) : g.moveTo(U(du), Yv(v)))); g.closePath(); g.fill(); };
    if (d === 0) {
      // Clássica: duas faixas diagonais e bico costurado.
      for (const o of [0.14, 0.185]) poly([o, 0.74], [o + 0.028, 0.74], [o + 0.105, 0.34], [o + 0.077, 0.34]);
      g.strokeStyle = hex(shade(bc, lum(bc) > 0.5 ? 0.72 : 1.35)); g.lineWidth = 0.6;
      for (const v of [0.80, 0.86, 0.92]) { g.beginPath(); g.moveTo(U(0), Yv(v)); g.quadraticCurveTo(U(0.12), Yv(v), U(0.22), Yv(v - 0.10)); g.stroke(); }
    } else if (d === 1) {
      // Rajada: raio que corre do calcanhar ao bico.
      poly([0.235, 0.10], [0.13, 0.46], [0.185, 0.46], [0.07, 0.86], [0.225, 0.56], [0.165, 0.55], [0.25, 0.26]);
    } else if (d === 2) {
      // Lâmina: a frente em outra cor, com corte em diagonal e um filete.
      poly([0, 1], [0.25, 1], [0.25, 0.46], [0, 0.66]);
      g.fillStyle = hex(shade(ac, lum(ac) > 0.5 ? 0.8 : 1.4)); poly([0.25, 0.43], [0.25, 0.40], [0, 0.60], [0, 0.63]); g.fillStyle = hex(ac);
    } else if (d === 3) {
      // Meia: malha sem cadarço, com faixas que abraçam o pé.
      for (let k = 0; k < 7; k++) { const v = 0.86 - k * 0.085; g.globalAlpha = 0.95 - k * 0.11; poly([0, v], [0.25, v - 0.13], [0.25, v - 0.155], [0, v - 0.035]); }
      g.globalAlpha = 1;
    } else if (d === 4) {
      // Onda: três ondas do meio do pé para trás.
      g.strokeStyle = hex(ac);
      for (let k = 0; k < 3; k++) { g.lineWidth = 2.4 - k * 0.6; g.beginPath(); g.moveTo(U(0.05 + k * 0.045), Yv(0.92)); g.bezierCurveTo(U(0.25 + k * 0.01), Yv(0.74), U(0.05 + k * 0.05), Yv(0.48), U(0.22 + k * 0.012), Yv(0.20)); g.stroke(); }
    } else {
      // Pontilhada: pontos que diminuem do bico para o calcanhar.
      for (let a = 0; a < 5; a++) for (let b = 0; b < 12; b++) { const v = 0.95 - b * 0.066, q = 1.5 * (1 - b / 14); g.beginPath(); g.ellipse(U(0.03 + a * 0.05 + (b & 1) * 0.025), Yv(v), q * 0.8, q * 0.62, 0, 0, 6.283); g.fill(); }
    }
  }
  // Contraforte do calcanhar e colarinho de malha (em volta do tornozelo).
  g.fillStyle = hex(ac); g.fillRect(x, Yv(0.1), w, Yv(0) - Yv(0.1));
  g.fillStyle = hex(shade(bc, 0.45)); g.fillRect(X(0.12), Yv(0.28), X(0.38) - X(0.12), Yv(0.06) - Yv(0.28));
  // Lingueta e cadarço no peito do pé (o modelo Meia não tem).
  if (!sock) { g.fillStyle = hex(shade(bc, 0.85)); g.fillRect(X(0.205), Yv(0.66), X(0.295) - X(0.205), Yv(0.3) - Yv(0.66)); }
  const lace = lum(bc) > 0.6 ? 0x2a2d33 : 0xf0f0f0;
  g.fillStyle = hex(lace);
  if (!sock) for (let k = 0; k < 6; k++) { const v = 0.33 + k * 0.055; g.fillRect(X(0.2), Yv(v) - 0.6, X(0.3) - X(0.2), 1.2); }
  // Costura pespontada perto da sola, nos dois lados.
  g.fillStyle = hex(shade(bc, lum(bc) > 0.5 ? 0.6 : 1.8)); g.globalAlpha = 0.7;
  for (const u0 of [0.03, 0.47]) for (let k = 0; k < 14; k++) g.fillRect(X(u0), Yv(0.07 + k * 0.065), 1, 1.6);
  g.globalAlpha = 1;
  g.restore();
  // Solado com travas na cor do solado.
  const [sx, sy, sw, sh] = R.sole;
  g.fillStyle = hex(look.sole); g.fillRect(sx, sy, sw, sh);
  g.fillStyle = hex(shade(look.sole, 0.7)); g.fillRect(sx, sy + sh * 0.45, sw, sh * 0.1);
}

// Cabelo visto de longe: a cor, com mechas claras e escuras (o fio de perto é do
// sombreador, face.js).
function paintHair(g, look) {
  const [x, y, w, h] = R.hair, r = rng(look.seed || 5), hc = look.hair;
  g.fillStyle = hex(shade(hc, 0.9)); g.fillRect(x, y, w, h);
  g.globalAlpha = 0.5;
  for (let i = 0; i < 90; i++) { g.fillStyle = hex(shade(hc, r() < 0.5 ? 0.6 : lum(hc) < 0.15 ? 1.25 : 1.15)); g.fillRect(x + r() * w, y, 1 + r() * 2, h); }
  g.globalAlpha = 1;
}

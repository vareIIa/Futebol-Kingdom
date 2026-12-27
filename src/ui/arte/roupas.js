// A roupa estendida, de frente, numa caixa de 400 × 400: só para miniatura.
//   peca(T, parte, { tipo, cor, cor2, arte })
// As cores fazem o mesmo papel que no corpo (src/render/anim/body/roupa/pintura.js).
// Nesse tamanho vale a silhueta e uma marca forte por peça: gola, zíper, vinco, bolso.
import { luminance } from '../theme.js';

const TAU = Math.PI * 2, PRETO = 0x15181c, CREME = 0xf4efe2;

const tintas = (T, cor, cor2) => { const escuro = luminance(cor) < 0.05; return { cor, cor2, escuro, esc: T.mistura(cor, PRETO, escuro ? 0.5 : 0.32), cla: T.mistura(cor, 0xfff6e6, escuro ? 0.2 : 0.4), fio: escuro ? T.mistura(cor, CREME, 0.34) : T.mistura(cor, PRETO, 0.42) }; };
const linha = (T, d, cor, esp = 4, a = 1) => T.caminho(d, cor, { traco: esp, a });
const pesponto = (T, d, cor, esp = 3.6) => { T.g.setLineDash([9, 7]); linha(T, d, cor, esp); T.g.setLineDash([]); };
// Desenha a metade da esquerda e repete espelhada.
const par = (T, f) => { const { g } = T; f(1); g.save(); g.translate(400, 0); g.scale(-1, 1); f(-1); g.restore(); };
// Pano: cor chapada com o lado direito na sombra (no escuro, o esquerdo na luz).
function pano(T, d, k, cor = k.cor) {
  const p = T.caminho(d, cor), e = luminance(cor) < 0.05;
  T.reticula(0, 0, 400, 400, T.mistura(cor, e ? CREME : PRETO, e ? 0.2 : 0.3), e ? (u, v) => 0.5 * (0.5 - u) + 0.12 * (0.5 - v) : (u, v) => (u - 0.5) * 0.95 + (v - 0.6) * 0.25, { passo: 10, dentro: p });
  return p;
}
const botao = (T, x, y, r, cor, k) => { T.circ(x, y, r + 1.6, k.esc); T.circ(x, y, r, cor); };

// ---------- a parte de cima ----------

const TRONCO = 'M142 66 Q200 104 258 66 L302 82 Q292 130 296 184 Q300 270 302 350 Q200 362 98 350 Q100 270 104 184 Q108 130 98 82 Z';
const MANGA = 'M100 82 L88 86 Q70 94 60 112 L16 186 L78 222 L106 180 Z', LONGA = 'M102 82 L88 86 Q64 94 56 122 L18 328 L68 342 L106 186 Z';
const punho = (T, cor, friso) => { const p = T.caminho('M21 312 L15 336 Q14 346 24 349 L62 358 Q70 358 72 350 L77 324 Z', cor); T.dentro(p, () => { for (const y of [322, 334]) linha(T, `M10 ${y} L84 ${y + 15}`, friso, 5); }); };
// Colarinho dobrado em duas pontas, com o avesso no fundo.
const gola = (T, k, cor, { ponta = 142, borda = null } = {}) => { T.caminho('M144 62 Q200 34 256 62 L200 112 Z', k.esc); par(T, () => { T.caminho(`M146 52 Q138 58 134 72 L150 ${ponta} L200 108 L200 98 Q164 84 146 52 Z`, cor); linha(T, `M134 72 L150 ${ponta} L200 108`, borda ?? k.fio, borda === null ? 3.4 : 6); }); };

const ESTAMPA = {
  raio: (T, c) => T.caminho('M226 128 L156 240 H196 L172 326 L252 208 H210 Z', c),
  bola: (T, c, fundo) => { T.circ(212, 218, 56, c); const v = (r, i, g = 0) => { const a = (i / 5) * TAU - Math.PI / 2 + g; return [212 + Math.cos(a) * r, 218 + Math.sin(a) * r]; }; T.forma([0, 1, 2, 3, 4].map((i) => v(21, i)), fundo); for (let i = 0; i < 5; i++) { T.risco([v(21, i), v(41, i)], fundo, 5); T.forma([v(41, i), v(50, i, 0.26), v(60, i, 0.2), v(60, i, -0.2), v(50, i, -0.26)], fundo); } for (const [y, l] of [[190, 30], [218, 22], [246, 34]]) T.ret(148 - l, y - 4, l, 8, c); },
  onda: (T, c) => { T.circ(226, 164, 30, c); for (let i = 0; i < 4; i++) linha(T, `M124 ${222 + i * 28} q19 -22 38 0 t38 0 t38 0 t38 0`, c, 10); },
  listras: (T, c) => { for (let y = 104; y < 360; y += 40) T.ret(80, y, 240, 18, c); },
  faixa: (T, c) => { T.ret(80, 140, 240, 62, c); T.ret(80, 214, 240, 10, c); },
};

const CIMA = {
  camiseta(T, k, arte) {
    const gola2 = arte === 'listras' || arte === 'faixa' ? k.cor2 : k.fio;
    par(T, () => {
      const m = pano(T, MANGA, k); T.dentro(m, () => { if (arte === 'listras') for (const q of [0.1, 0.42, 0.74]) linha(T, `M${10 + 46 * q} ${196 - 80 * q} L${84 + 26 * q} ${238 - 80 * q}`, k.cor2, 14); if (arte === 'faixa') linha(T, 'M20 178 L84 215', k.cor2, 11); });
      linha(T, arte ? 'M24 173 L82 206' : 'M22 176 L82 210', arte === 'listras' || arte === 'faixa' ? k.cor : k.fio, 3);
    });
    const p = pano(T, TRONCO, k); if (arte) T.dentro(p, () => ESTAMPA[arte](T, k.cor2, k.cor));
    par(T, () => linha(T, 'M100 86 Q110 130 105 184', k.fio, 3.4)); linha(T, 'M99 340 Q200 352 301 340', k.fio, 3);
    linha(T, 'M140 68 Q200 108 260 68', gola2, 13); if (!arte) linha(T, 'M136 77 Q200 118 264 77', k.fio, 2.6);
    T.caminho('M146 64 Q200 98 254 64 Q200 78 146 64 Z', k.esc);
  },
  polo(T, k) {
    par(T, () => { pano(T, 'M100 82 L88 86 Q70 94 62 110 L26 178 L84 212 L106 180 Z', k); linha(T, 'M30 176 L86 208', k.cor2, 11); linha(T, 'M100 86 Q110 130 105 184', k.fio, 3.4); });
    pano(T, 'M142 66 L258 66 L302 82 Q292 130 296 184 L302 352 H98 L104 184 Q108 130 98 82 Z', k); T.forma([[92, 330], [108, 330], [98, 354]], k.esc); T.forma([[308, 330], [292, 330], [302, 354]], k.esc);
    T.ret(184, 100, 32, 92, k.cla); linha(T, 'M184 106 V192 H216 V106', k.fio, 3); botao(T, 200, 142, 6.5, k.cor2, k); botao(T, 200, 172, 6.5, k.cor2, k);
    gola(T, k, k.cor, { ponta: 146, borda: k.cor2 }); T.caminho('M250 150 l5 11 12 1 -9 8 3 12 -11 -6 -11 6 3 -12 -9 -8 12 -1 Z', k.cor2);
  },
  xadrez(T, k) {
    const claro = luminance(k.cor2) > luminance(k.cor) ? k.esc : CREME;
    const trama = (dx) => { for (let x = dx; x < 420; x += 60) { T.ret(x, 40, 24, 340, k.cor2, 0.6); T.ret(x + 40, 40, 4, 340, claro); } for (let y = 60; y < 390; y += 54) { T.ret(-20, y, 440, 22, k.cor2, 0.6); T.ret(-20, y + 36, 440, 4, claro); } };
    par(T, () => { const m = pano(T, LONGA, k); T.dentro(m, () => { T.g.save(); T.g.translate(60, 200); T.g.rotate(0.2); T.g.translate(-60, -200); trama(28); T.g.restore(); }); T.caminho('M24 296 L15 338 L66 352 L76 310 Z', k.cor2); botao(T, 58, 334, 5, CREME, k); });
    const p = pano(T, 'M142 66 L258 66 L302 82 Q292 130 296 184 L300 322 Q282 366 200 366 Q118 366 100 322 L104 184 Q108 130 98 82 Z', k); T.dentro(p, () => trama(38));
    par(T, () => linha(T, 'M100 86 Q110 130 105 184', k.esc, 3.6)); T.ret(188, 100, 26, 264, k.cor); linha(T, 'M188 104 V364 M214 104 V364', k.esc, 3); for (let i = 0; i < 5; i++) botao(T, 201, 142 + i * 46, 6, CREME, k);
    T.caminho('M234 160 h48 v44 l-24 14 l-24 -14 Z', k.cor); linha(T, 'M234 160 h48 v44 l-24 14 l-24 -14 Z M234 174 h48', k.esc, 3.4); gola(T, k, k.cor2, { ponta: 146 });
  },
  moletom(T, k) {
    T.caminho('M122 104 Q96 18 200 12 Q304 18 278 104 Q200 150 122 104 Z', k.cor); T.reticula(100, 10, 200, 110, k.esc, (u) => (u - 0.45) * 0.9, { passo: 10, dentro: new Path2D('M122 104 Q96 18 200 12 Q304 18 278 104 Q200 150 122 104 Z') }); T.caminho('M146 92 Q136 40 200 36 Q264 40 254 92 Q200 128 146 92 Z', T.mistura(k.cor2, PRETO, 0.35)); linha(T, 'M146 92 Q136 40 200 36 Q264 40 254 92', k.fio, 3.4);
    const L = 'M100 84 L84 90 Q56 100 48 130 L16 316 L74 332 L108 190 Z'; par(T, () => { pano(T, L, k); const c = T.caminho('M19 298 L12 332 Q12 342 22 345 L62 355 Q72 356 74 346 L81 314 Z', k.esc); T.dentro(c, () => { for (let i = 0; i < 6; i++) linha(T, `M${24 + i * 11} 296 l-8 60`, k.fio, 3, 0.8); }); });
    pano(T, 'M128 74 Q200 128 272 74 L306 86 Q296 130 300 190 L306 330 H94 L100 190 Q104 130 94 86 Z', k); par(T, () => linha(T, 'M98 90 Q108 130 101 190', k.fio, 3.4));
    const b = T.caminho('M98 328 H302 L298 354 Q296 360 288 360 H112 Q104 360 102 354 Z', k.esc); T.dentro(b, () => { for (let x = 104; x < 300; x += 12) linha(T, `M${x} 326 v36`, k.fio, 3, 0.8); });
    T.caminho('M160 226 H240 L268 282 V326 H132 V282 Z', k.escuro ? k.cla : T.mistura(k.cor, PRETO, 0.12)); linha(T, 'M160 226 H240 L268 282 M160 226 L132 282', k.fio, 4.5);
    par(T, () => { linha(T, 'M172 112 Q168 150 174 184', CREME, 6); T.ret(170, 182, 9, 15, k.cor2); });
  },
  college(T, k) {
    const m = tintas(T, k.cor2, k.cor);
    par(T, () => { pano(T, LONGA, m); punho(T, k.cor, k.cor2); });
    pano(T, 'M142 66 Q200 90 258 66 L302 82 Q292 130 296 184 L302 334 H98 L104 184 Q108 130 98 82 Z', k); par(T, () => linha(T, 'M100 86 Q110 130 105 184', k.esc, 4));
    const b = T.caminho('M96 322 H304 V352 Q304 360 296 360 H104 Q96 360 96 352 Z', k.cor); T.dentro(b, () => { T.ret(90, 330, 220, 7, k.cor2); T.ret(90, 344, 220, 7, k.cor2); }); linha(T, 'M96 322 H304', k.esc, 3);
    linha(T, 'M200 92 V360', k.esc, 5); for (let i = 0; i < 5; i++) botao(T, 212, 126 + i * 46, 8, k.cor2, k); par(T, () => linha(T, 'M150 238 L128 300', k.cor2, 13));
    linha(T, 'M138 72 Q200 100 262 72', k.cor, 24); linha(T, 'M136 78 Q200 107 264 78', k.cor2, 6); linha(T, 'M140 66 Q200 90 260 66', k.cor2, 5);
    T.escrito('J', 126, 130, 50, 74, T.mistura(k.cor2, 0xffffff, 0.2));
  },
  jeans(T, k) {
    const l = k.cor2; par(T, () => { const m = pano(T, LONGA, k); T.reticula(30, 130, 60, 150, k.cla, (u, v) => 0.6 - Math.hypot(u - 0.5, v - 0.5) * 1.3, { passo: 10, dentro: m }); pesponto(T, 'M84 104 L46 312', l, 3); T.caminho('M24 300 L15 338 L66 352 L76 312 Z', k.cor); linha(T, 'M24 300 L76 312', k.fio, 4); pesponto(T, 'M20 332 L68 344', l, 3); botao(T, 60, 330, 5, l, k); });
    const p = pano(T, 'M142 66 L258 66 L302 82 Q292 130 296 184 L294 306 H106 L104 184 Q108 130 98 82 Z', k); T.dentro(p, () => T.reticula(112, 180, 176, 110, k.cla, (u, v) => 0.55 - Math.hypot(Math.abs(u - 0.5) - 0.28, v - 0.5) * 1.5, { passo: 10 }));
    par(T, () => { linha(T, 'M100 86 Q110 130 105 184', k.fio, 3.6); pesponto(T, 'M104 148 H184', l); linha(T, 'M112 156 L128 300 M178 156 L160 300', k.fio, 3.6); pesponto(T, 'M120 162 L136 300 M170 162 L152 300', l, 3); T.caminho('M108 154 H180 V174 L144 192 L108 174 Z', k.cla); linha(T, 'M108 174 L144 192 L180 174', k.fio, 3.6); botao(T, 144, 176, 5.5, l, k); });
    T.ret(187, 96, 26, 212, k.cor); linha(T, 'M187 100 V306 M213 100 V306', k.fio, 3.2); T.ret(100, 304, 200, 30, k.cor); linha(T, 'M100 304 H300', k.fio, 4); pesponto(T, 'M106 326 H294', l); for (let i = 0; i < 5; i++) botao(T, 200, 132 + i * 42 + (i === 4 ? 18 : 0), 6.5, l, k); gola(T, k, k.cor, { ponta: 150 }); par(T, () => pesponto(T, 'M144 80 L156 132 L192 108', l, 3));
  },
  couro(T, k) {
    const brilho = T.mistura(k.cor, 0xffffff, k.escuro ? 0.42 : 0.5), z = k.cor2;
    par(T, () => { pano(T, LONGA, k); T.caminho('M70 118 Q50 200 40 286 L52 290 Q62 200 84 124 Z', brilho, { a: 0.8 }); T.caminho('M24 300 L15 338 L66 352 L76 312 Z', k.cor); linha(T, 'M24 300 L76 312', k.fio, 4); T.g.setLineDash([5, 4]); linha(T, 'M40 344 L50 306', z, 7); T.g.setLineDash([]); });
    pano(T, 'M142 66 L258 66 L302 82 Q292 130 296 184 L298 318 H102 L104 184 Q108 130 98 82 Z', k); par(T, () => { linha(T, 'M100 86 Q110 130 105 184', k.fio, 3.8); T.caminho('M96 84 L142 70 L144 82 L98 98 Z', k.cla); });
    T.caminho('M118 214 Q112 250 118 290 L132 290 Q128 250 134 214 Z', brilho, { a: 0.7 });
    // Zíper atravessado: é ele que diz "couro" de longe.
    linha(T, 'M170 116 L236 206 V314', k.fio, 17); T.g.setLineDash([6, 5]); linha(T, 'M170 116 L236 206 V314', z, 11); T.g.setLineDash([]); T.ret(229, 214, 14, 26, z);
    T.g.setLineDash([5, 4]); linha(T, 'M126 246 L164 224 M262 266 L286 234', z, 9); T.g.setLineDash([]);
    T.caminho('M146 56 Q140 60 132 76 L108 138 L146 140 L140 160 L196 178 L206 108 Z', k.cla); linha(T, 'M132 76 L108 138 L146 140 L140 160 L196 178', k.fio, 4); T.caminho('M254 56 Q260 60 268 76 L292 138 L256 142 L262 166 L238 204 L204 108 Z', k.cla); linha(T, 'M268 76 L292 138 L256 142 L262 166 L238 204', k.fio, 4); T.caminho('M146 58 Q200 30 254 58 L204 112 Z', T.mistura(k.cor, PRETO, 0.6)); botao(T, 126, 128, 4.5, z, k); botao(T, 276, 128, 4.5, z, k);
    T.ret(98, 312, 204, 30, k.cor); linha(T, 'M98 312 H302', k.fio, 4); T.g.lineWidth = 6; T.g.strokeStyle = T.tom(z); T.g.strokeRect(182, 314, 36, 26); T.ret(196, 322, 26, 7, z);
  },
  social(T, k) {
    const seda = luminance(k.cor) < 0.55 && luminance(k.cor) > 0.2;
    par(T, () => { const m = pano(T, LONGA, k); if (seda) T.dentro(m, () => { T.caminho('M74 110 Q54 200 44 290 L58 292 Q70 200 90 118 Z', k.cla); }); linha(T, 'M60 160 Q72 170 96 172 M42 238 Q56 246 74 246', k.fio, 3, 0.7); T.caminho('M25 292 L15 338 L66 352 L78 306 Z', k.escuro ? k.cla : T.mistura(k.cor, 0xffffff, 0.5)); linha(T, 'M25 292 L78 306', k.fio, 4); botao(T, 62, 332, 5.5, k.escuro ? CREME : k.cor2, k); });
    const p = pano(T, 'M142 66 L258 66 L302 82 Q292 130 296 184 L300 318 Q290 368 200 368 Q110 368 100 318 L104 184 Q108 130 98 82 Z', k);
    if (seda) T.dentro(p, () => { T.caminho('M124 110 Q116 240 130 360 L158 364 Q140 240 150 120 Z', k.cla); T.caminho('M252 130 Q262 240 250 360 L262 360 Q278 240 266 130 Z', k.cla); });
    par(T, () => { linha(T, 'M100 86 Q110 130 105 184', k.fio, 3.4); linha(T, 'M112 210 Q130 226 158 226', k.fio, 3, 0.7); });
    T.ret(185, 100, 30, 264, k.escuro ? T.mistura(k.cor, CREME, 0.12) : T.mistura(k.cor, 0xffffff, 0.45)); linha(T, 'M185 104 V366 M215 104 V366', k.fio, 3); for (let i = 0; i < 5; i++) botao(T, 200, 146 + i * 46, 6, k.escuro ? CREME : k.cor2, k);
    gola(T, k, k.escuro ? k.cla : T.mistura(k.cor, 0xffffff, 0.5), { ponta: 156 });
  },
  blazer(T, k) {
    const b = T.mistura(k.cor, k.escuro ? CREME : PRETO, k.escuro ? 0.55 : 0.5);
    par(T, () => { T.caminho('M17 330 L12 350 L62 364 L68 344 Z', k.cor2); pano(T, LONGA, k); for (let i = 0; i < 3; i++) T.circ(58 + i * 2.6, 332 - i * 15, 4.6, b); });
    pano(T, 'M142 60 L258 60 L302 80 Q290 130 294 190 Q300 280 312 366 Q256 384 226 372 L204 262 L196 262 L174 372 Q144 384 88 366 Q100 280 106 190 Q110 130 98 80 Z', k); par(T, () => linha(T, 'M100 84 Q112 130 107 190', k.fio, 3.4));
    // Camisa por baixo e a lapela com o bico.
    T.caminho('M154 54 Q200 34 246 54 L200 252 Z', k.cor2); T.caminho('M156 54 L200 92 L244 54 L232 118 L200 92 L168 118 Z', T.mistura(k.cor2, luminance(k.cor2) < 0.05 ? CREME : PRETO, 0.16)); linha(T, 'M200 94 V240', T.mistura(k.cor2, luminance(k.cor2) < 0.05 ? CREME : PRETO, 0.4), 3);
    par(T, () => { T.caminho('M150 46 Q140 52 132 66 L112 122 L142 128 L130 148 L198 268 L202 246 Q168 170 158 60 Z', k.cla); linha(T, 'M132 66 L112 122 L142 128 L130 148 L198 268', k.fio, 4); linha(T, 'M118 286 L170 280', k.fio, 9); });
    botao(T, 206, 276, 8, b, k); T.caminho('M250 172 l10 -20 l10 12 l12 -16 l8 24 Z', luminance(k.cor2) < 0.05 ? CREME : k.cor2); linha(T, 'M246 174 L294 168', k.fio, 5);
  },
};

// ---------- a parte de baixo ----------

const RETA = 'M122 24 H278 Q286 24 287 34 L314 372 Q282 382 230 376 L207 172 Q200 158 193 172 L170 376 Q118 382 86 372 L113 34 Q114 24 122 24 Z';
function jeans(T, k, d) {
  const p = pano(T, d, k), l = k.cor2; T.dentro(p, () => par(T, () => T.reticula(98, 90, 80, 200, k.cla, (u, v) => 0.62 - Math.hypot(u - 0.5, v - 0.5) * 1.3, { passo: 10 })));
  return [p, l];
}
const cos = (T, k, y, x0 = 112, x1 = 288) => { linha(T, `M${x0} ${y} H${x1}`, k.fio, 4); for (const x of [136, 256]) T.ret(x, y - 32, 8, 38, k.fio); };
const elastico = (T, k, y, h, cor) => { for (let x = 116; x < 288; x += 11) linha(T, `M${x} ${y} v${h}`, k.fio, 3, 0.8); linha(T, `M110 ${y + h} H290`, k.fio, 3.4); linha(T, `M192 ${y + h * 0.6} Q176 ${y + h + 26} 182 ${y + h + 50} M208 ${y + h * 0.6} Q226 ${y + h + 22} 216 ${y + h + 44}`, cor, 6); };

const BAIXO = {
  jeans(T, k) {
    const [p, l] = jeans(T, k, RETA); cos(T, k, 56);
    T.dentro(p, () => par(T, (l2) => { linha(T, 'M170 58 Q166 100 112 104', k.fio, 4); pesponto(T, 'M160 60 Q156 92 112 95', l, 3); pesponto(T, 'M124 110 L100 366', l, 3); T.ret(80, 350, 110, 30, k.cla); linha(T, 'M80 350 H180', k.fio, 4); if (l2 < 0) return; pesponto(T, 'M222 60 V120 Q222 140 202 148', l); }));
    linha(T, 'M200 58 V164', k.fio, 4); botao(T, 200, 42, 7, l, k);
  },
  rasgado(T, k) {
    const [p] = jeans(T, k, 'M126 24 H274 Q282 24 283 34 L300 366 H232 L207 172 Q200 158 193 172 L168 366 H100 L117 34 Q118 24 126 24 Z'); cos(T, k, 56);
    T.dentro(p, () => par(T, () => linha(T, 'M170 58 Q166 100 112 104', k.fio, 4))); linha(T, 'M200 58 V164', k.fio, 4); botao(T, 200, 42, 7, k.cor2, k);
    // Rasgo: o buraco escuro e os fios da trama atravessados.
    const rasgo = (x, y, w, h) => { const r = T.caminho(`M${x} ${y + h * 0.4} L${x + w * 0.2} ${y} L${x + w * 0.5} ${y + h * 0.12} L${x + w * 0.84} ${y - 2} L${x + w} ${y + h * 0.5} L${x + w * 0.8} ${y + h} L${x + w * 0.46} ${y + h * 0.88} L${x + w * 0.14} ${y + h} Z`, T.mistura(k.cor, PRETO, 0.72)); T.dentro(r, () => { for (let i = 0; i < 4; i++) linha(T, `M${x - 4} ${y + h * (0.2 + i * 0.22)} q${w * 0.5} ${i % 2 ? 7 : -5} ${w + 8} 0`, k.cor2, 4); }); linha(T, `M${x} ${y + h * 0.4} L${x + w * 0.2} ${y} L${x + w * 0.5} ${y + h * 0.12} L${x + w * 0.84} ${y - 2} L${x + w} ${y + h * 0.5}`, k.cla, 4); };
    rasgo(110, 214, 58, 52); rasgo(236, 236, 54, 44); rasgo(228, 130, 46, 26);
    for (const x0 of [102, 233]) for (let i = 0; i < 9; i++) linha(T, `M${x0 + i * 8} 362 v${10 + (i * 7) % 12}`, k.cor2, 4);
  },
  moletom(T, k) {
    pano(T, 'M112 26 H288 Q306 120 300 190 Q294 280 270 344 H224 Q220 240 206 164 Q200 152 194 164 Q180 240 176 344 H130 Q106 280 100 190 Q94 120 112 26 Z', k);
    par(T, () => { const c = T.caminho('M126 338 H180 L176 374 Q176 380 168 380 H138 Q130 380 130 374 Z', k.escuro ? k.cla : k.cor2); T.dentro(c, () => { for (let x = 130; x < 180; x += 9) linha(T, `M${x} 338 v44`, k.fio, 3); }); linha(T, 'M112 76 L128 146', k.fio, 6); linha(T, 'M118 220 Q140 232 166 226 M122 290 Q142 300 170 292', k.fio, 3, 0.7); });
    elastico(T, k, 28, 26, CREME); linha(T, 'M200 92 V156', k.fio, 3);
  },
  cargo(T, k) {
    const p = pano(T, 'M116 24 H284 L330 372 H228 L208 176 Q200 162 192 176 L172 372 H70 Z', k); cos(T, k, 54);
    T.dentro(p, () => par(T, () => { linha(T, 'M164 56 L118 104', k.fio, 4.5); linha(T, 'M88 296 L180 296', k.fio, 3.4); })); linha(T, 'M200 56 V168', k.fio, 4); botao(T, 200, 40, 7, k.cor2, k);
    // O bolso que sai da silhueta é a peça inteira.
    par(T, () => { T.caminho('M84 172 L152 180 L144 266 L70 256 Z', k.escuro ? T.mistura(k.cor, CREME, 0.12) : k.cla); T.caminho('M80 166 L156 175 L154 206 L77 197 Z', k.cor2); linha(T, 'M84 172 L70 256 L144 266 L152 180 M108 204 L102 258', k.fio, 4); botao(T, 96, 188, 5, CREME, k); botao(T, 136, 192, 5, CREME, k); linha(T, 'M76 352 L174 356', k.fio, 4); });
  },
  alfaiataria(T, k) {
    const p = pano(T, 'M124 24 H276 Q284 24 285 34 L292 376 H232 L207 172 Q200 158 193 172 L168 376 H108 L115 34 Q116 24 124 24 Z', k); cos(T, k, 54);
    // Vinco: cada perna dobra em luz e sombra bem no meio.
    T.dentro(p, () => { T.forma([[148, 74], [196, 74], [193, 172], [170, 380], [139, 380]], k.esc, 0.75); T.forma([[252, 74], [300, 74], [296, 380], [262, 380]], k.esc, 0.75); linha(T, 'M148 60 L139 378 M252 60 L262 378', k.cla, 5); par(T, () => { linha(T, 'M158 56 L122 116', k.fio, 5); linha(T, 'M102 356 H172', k.fio, 4); }); });
    linha(T, 'M200 56 V164', k.fio, 3.4); T.ret(196, 34, 22, 9, k.cla);
  },
  bermuda(T, k) {
    const [p, l] = jeans(T, k, 'M106 60 H294 Q302 60 304 70 L338 296 L222 312 L206 206 Q200 192 194 206 L178 312 L62 296 L96 70 Q98 60 106 60 Z'); cos(T, k, 94, 94, 306);
    T.dentro(p, () => par(T, (d) => { linha(T, 'M164 96 Q158 142 90 146', k.fio, 4); pesponto(T, 'M152 98 Q146 130 90 135', l, 3); if (d > 0) pesponto(T, 'M224 98 V160 Q222 180 204 186', l); })); linha(T, 'M200 96 V198', k.fio, 4); botao(T, 200, 78, 7, l, k);
    par(T, () => { for (let i = 0; i < 15; i++) linha(T, `M${66 + i * 8} ${297 + i * 1.1} l${(i % 3) - 1} ${14 + (i * 7) % 15}`, i % 3 ? 0xe6e4da : k.cla, 3.6); });      // cortada na tesoura
    T.g.save(); T.g.translate(262, 226); T.g.rotate(0.1); T.ret(-22, -20, 44, 40, k.cla); pesponto(T, 'M-22 -20 H22 V20 H-22 Z', l, 3.4); T.g.restore();
  },
  tactel(T, k) {
    const p = pano(T, 'M108 66 H292 Q318 150 346 300 Q284 322 220 310 L206 218 Q200 204 194 218 L180 310 Q116 322 54 300 Q82 150 108 66 Z', k);
    T.dentro(p, () => par(T, () => { T.caminho('M108 60 Q84 160 50 320 L104 322 Q112 180 134 60 Z', k.cor2); linha(T, 'M134 60 Q112 180 104 322', k.cla, 4); T.caminho('M150 130 Q138 220 142 310 L156 310 Q152 220 164 130 Z', k.cla, { a: 0.55 }); linha(T, 'M50 296 Q120 312 190 298', k.fio, 3.4); }));
    elastico(T, k, 68, 28, CREME);
  },
};

// ---------- pé, cabeça e miudezas ----------

// Tênis de lado, bico para a direita, sola em y 0: um atrás, um na frente.
const doPar = (f) => (T, k) => { const { g } = T; for (const [x, y, s] of [[14, 218, 0.94], [44, 348, 1]]) { g.save(); g.translate(x, y); g.scale(s, s); f(T, k, s < 1); g.restore(); } };
const cadarco = (T, pts, cor) => { for (const [x, y] of pts) linha(T, `M${x - 11} ${y + 3} L${x + 15} ${y - 7}`, cor, 7); };
const PE = {
  tenis: doPar((T, k) => {
    const sola = luminance(k.cor) > 0.5 ? T.mistura(k.cor, 0xffffff, 0.4) : CREME; T.caminho('M120 -128 Q108 -146 86 -142 L92 -112 Z', k.esc);
    pano(T, 'M20 -24 L14 -108 Q14 -124 32 -124 L108 -128 Q124 -128 132 -116 Q160 -84 214 -74 Q290 -64 316 -40 L318 -22 Z', k);
    T.caminho('M14 -108 Q14 -124 32 -124 L52 -125 Q44 -80 52 -24 H20 Z', k.cor2); T.caminho('M92 -24 L120 -78 L148 -74 L126 -24 Z', k.cor2); linha(T, 'M250 -66 Q232 -46 238 -24', k.fio, 4); linha(T, 'M112 -122 Q136 -78 206 -66', k.fio, 3.4);
    cadarco(T, [[140, -104], [162, -89], [188, -79]], sola); T.caminho('M10 -30 H322 Q332 -28 330 -14 Q326 0 310 0 H24 Q8 0 8 -16 Z', sola); linha(T, 'M12 -14 H328', T.mistura(sola, PRETO, 0.3), 3.4);
  }),
  corrida: doPar((T, k) => {
    const p = pano(T, 'M26 -44 Q24 -96 8 -132 Q28 -146 52 -128 L112 -134 Q130 -134 140 -116 Q172 -80 244 -68 Q312 -56 328 -34 Z', k); T.dentro(p, () => T.reticula(170, -90, 150, 60, k.fio, () => 0.22, { passo: 10 }));
    T.caminho('M66 -44 L104 -84 L112 -62 L150 -92 L136 -44 L122 -44 L126 -62 L98 -40 L94 -58 L82 -44 Z', k.cor2); T.caminho('M26 -44 Q24 -96 8 -132 Q18 -138 28 -138 Q46 -90 50 -44 Z', k.cor2); cadarco(T, [[150, -106], [174, -92], [200, -82]], CREME);
    T.caminho('M16 -52 Q80 -34 160 -44 Q250 -54 330 -40 Q346 -34 342 -16 Q332 2 300 2 Q250 -10 196 0 Q110 12 36 2 Q4 -6 4 -30 Z', CREME); T.caminho('M5 -24 Q90 -8 170 -20 Q260 -32 343 -20 Q334 2 300 2 Q250 -10 196 0 Q110 12 36 2 Q6 -6 5 -24 Z', k.cor2);
  }),
  cano_alto: (T, k) => {
    const { g } = T, um = () => {
      T.caminho('M132 -236 Q118 -258 92 -250 L96 -214 Z', k.esc); pano(T, 'M24 -24 L16 -216 Q16 -232 34 -232 L120 -236 Q136 -236 138 -220 L146 -132 Q162 -94 218 -80 Q292 -68 316 -42 L318 -22 Z', k);
      T.caminho('M242 -76 Q292 -68 316 -42 L318 -22 H230 Q224 -56 242 -76 Z', CREME); linha(T, 'M242 -76 Q224 -56 230 -22', k.fio, 3.4); T.caminho('M18 -196 L140 -204 L143 -168 L20 -160 Z', k.cor2); T.ret(30, -190, 30, 24, k.cor); T.caminho('M18 -120 L24 -24 H70 Q74 -90 50 -122 Z', k.cor2); linha(T, 'M112 -236 L122 -132 Q138 -88 208 -70', k.fio, 3.4); cadarco(T, [[130, -150], [140, -124], [160, -103], [190, -88]], CREME);
      T.caminho('M10 -30 H322 Q332 -28 330 -14 Q326 0 310 0 H24 Q8 0 8 -16 Z', CREME); linha(T, 'M10 -13 H328', k.cor2, 6);
    };
    for (const [x, y, s] of [[92, 288, 0.86], [24, 368, 1]]) { g.save(); g.translate(x, y); g.scale(s, s); um(); g.restore(); }
  },
  sapato: doPar((T, k) => {
    T.caminho('M112 -108 Q100 -130 76 -122 L84 -96 Z', k.esc); pano(T, 'M20 -26 Q14 -70 22 -104 Q46 -118 78 -112 L128 -108 Q150 -80 206 -70 Q300 -60 328 -30 Z', k);
    T.caminho('M214 -60 Q276 -54 306 -36 Q266 -44 222 -42 Q206 -46 214 -60 Z', T.mistura(k.cor, 0xffffff, 0.55)); T.caminho('M34 -92 Q30 -60 36 -40 L46 -40 Q42 -66 48 -92 Z', T.mistura(k.cor, 0xffffff, 0.4)); linha(T, 'M196 -70 Q178 -50 184 -28 M128 -108 Q112 -84 92 -76 L84 -28', k.fio, 4); cadarco(T, [[132, -92], [148, -80], [168, -72]], k.escuro ? k.cla : k.esc);
    T.caminho('M14 -30 H330 Q338 -24 332 -14 H94 V2 H20 Q14 -10 14 -30 Z', k.escuro ? 0x4a3324 : k.cor2); linha(T, 'M14 -28 H330', k.fio, 3.4);
  }),
};

const CABECA = {
  bone(T, k) {
    T.caminho('M58 250 Q46 262 62 272 L104 274 L100 246 Z', k.esc); pano(T, 'M60 252 Q46 110 176 104 Q296 102 308 234 Q190 266 60 252 Z', k);
    linha(T, 'M178 106 Q120 160 128 256 M180 106 Q252 150 262 244', k.fio, 4); T.oval(178, 104, 17, 8, k.cor2); T.circ(100, 168, 5, k.fio); T.circ(214, 146, 5, k.fio);
    // Aba curva: o alto claro, o avesso na sombra.
    T.caminho('M184 262 Q240 214 308 224 Q376 240 392 292 Q394 312 376 304 Q318 268 254 280 Q216 288 200 296 Q180 292 184 262 Z', k.cla); T.caminho('M392 292 Q394 312 376 304 Q318 268 254 280 Q216 288 200 296 Q186 292 184 278 Q232 252 290 254 Q352 262 392 292 Z', k.esc); pesponto(T, 'M206 256 Q250 226 308 236 Q350 246 370 268', k.fio, 3);
    T.caminho('M176 158 l-22 42 h18 l-8 34 l34 -48 h-18 l12 -28 Z', k.cor2);
  },
  aba_reta(T, k) {
    T.caminho('M52 254 Q40 268 58 276 L98 280 L96 250 Z', k.esc); pano(T, 'M52 256 Q34 74 172 70 Q300 70 306 236 Q180 274 52 256 Z', k);
    linha(T, 'M176 72 Q112 140 122 262 M178 72 Q256 130 264 252', k.fio, 4); T.oval(174, 70, 18, 8, k.cor2);
    T.caminho('M152 132 Q196 122 240 126 Q250 176 246 222 Q200 232 156 232 Q146 184 152 132 Z', k.cor2); T.meio('BN', 164, 146, 70, 64, k.cor);
    // Aba reta como tábua, com o adesivo que ninguém tira.
    T.forma([[150, 262], [308, 232], [394, 262], [226, 304]], k.cla); T.forma([[150, 262], [226, 304], [394, 262], [394, 278], [226, 322], [150, 278]], k.esc); pesponto(T, 'M176 264 L308 240 L372 262', k.fio, 3);
    T.oval(286, 268, 27, 13, 0xe0a92e, 1, -0.12); T.oval(286, 268, 16, 7, 0xf7dc84, 1, -0.12);
  },
  bucket(T, k) {
    pano(T, 'M122 98 Q200 74 278 98 L306 220 Q200 244 94 220 Z', k); linha(T, 'M124 100 Q200 124 276 100', k.fio, 4); T.caminho('M99 196 Q200 220 301 196 L306 222 Q200 246 94 222 Z', k.cor2);
    const p = T.caminho('M94 220 Q200 246 306 220 Q374 262 386 300 Q200 356 14 300 Q26 262 94 220 Z', k.cor); T.reticula(14, 220, 372, 130, k.escuro ? k.cla : k.esc, (u, v) => (k.escuro ? 0.5 - u : u - 0.42) * 0.9, { passo: 10, dentro: p }); for (const [y, c] of [[250, 0], [270, 12], [290, 24]]) pesponto(T, `M${68 - c * 1.6} ${y} Q200 ${y + 34 + c} ${332 + c * 1.6} ${y}`, k.fio, 3.4);
    for (const x of [140, 166]) { T.circ(x, 160, 7, k.fio); T.circ(x, 160, 3, k.esc); }
  },
  gorro(T, k) {
    const p = pano(T, 'M88 260 Q76 92 200 76 Q324 92 312 260 Z', k); T.dentro(p, () => { for (let i = -5; i <= 5; i++) linha(T, `M${200 + i * 5} 74 Q${200 + i * 24} 130 ${200 + i * 23} 262`, k.fio, 4.5, 0.85); });
    const b = T.caminho('M78 236 Q200 214 322 236 Q328 270 322 306 Q200 330 78 306 Q72 270 78 236 Z', k.cor); T.dentro(b, () => { T.reticula(74, 214, 252, 110, k.fio, (u) => (u - 0.5) * 0.7, { passo: 10 }); for (let x = 90; x < 320; x += 17) linha(T, `M${x} 214 v112`, k.fio, 4.5); }); linha(T, 'M78 236 Q200 214 322 236', k.cla, 6); T.ret(226, 256, 50, 32, CREME); T.ret(234, 268, 34, 7, k.cor2);
  },
};

const metal = (T, cor) => ({ cor, esc: T.mistura(cor, 0x3a2a12, 0.45), cla: T.mistura(cor, 0xffffff, 0.62) });
const RESTO = {
  oculos(T, k) {
    const lente = k.cor2 === k.cor ? T.mistura(k.cor, 0x7b8a99, 0.32) : k.cor2, d = 'M40 158 H180 Q190 226 166 252 Q122 284 74 254 Q38 224 40 158 Z', arm = k.escuro ? T.mistura(k.cor, CREME, 0.05) : k.cor;
    par(T, () => { linha(T, 'M34 160 Q14 158 14 176 Q30 122 86 118 L150 116', k.escuro ? T.mistura(k.cor, CREME, 0.3) : k.esc, 9); const p = T.caminho(d, lente); T.dentro(p, () => { T.reticula(30, 150, 170, 130, PRETO, (u, v) => v * 0.7 - 0.12, { passo: 10, a: 0.7 }); T.forma([[92, 150], [130, 150], [84, 280], [46, 280]], CREME, 0.62); T.forma([[142, 150], [152, 150], [106, 280], [96, 280]], CREME, 0.62); }); linha(T, d, arm, 15); T.ret(28, 146, 26, 24, arm); T.circ(40, 158, 4, CREME); });
    linha(T, 'M176 176 Q200 156 224 176', arm, 15); linha(T, 'M34 152 H366', arm, 17); linha(T, 'M52 148 H168', T.mistura(k.cor, CREME, 0.45), 4);
  },
  corrente(T, k) {
    const m = metal(T, k.cor), n = 25, P = (q) => { const a = Math.PI * q; return [200 - Math.cos(a) * 142, 52 + Math.sin(a) ** 0.8 * 272]; };
    for (let i = 0; i <= n; i++) { const [x, y] = P(i / n), [a, b] = P(Math.min(1, i / n + 0.01)), [c, d] = P(Math.max(0, i / n - 0.01)), g = Math.atan2(b - d, a - c); T.g.save(); T.g.translate(x, y); T.g.rotate(g); if (i % 2) { T.g.lineWidth = 11; T.g.strokeStyle = T.tom(m.cor); T.g.beginPath(); T.g.ellipse(0, 0, 21, 14, 0, 0, TAU); T.g.stroke(); T.g.lineWidth = 3.4; T.g.strokeStyle = T.tom(m.cla); T.g.beginPath(); T.g.ellipse(-1, -2, 21, 14, 0, Math.PI * 1.05, Math.PI * 1.75); T.g.stroke(); T.g.strokeStyle = T.tom(m.esc); T.g.beginPath(); T.g.ellipse(0, 2, 23, 17, 0, 0.3, 2); T.g.stroke(); } else { T.g.lineCap = 'round'; linha(T, 'M-15 0 H15', m.esc, 13); linha(T, 'M-13 -2 H13', m.cla, 5); } T.g.restore(); }
  },
  chave(T, k) {
    const m = metal(T, k.cor), { g } = T; linha(T, 'M70 26 C74 150 150 186 196 190 M330 26 C326 150 250 186 204 190', k.cor2, 9); pesponto(T, 'M70 26 C74 150 150 186 196 190 M330 26 C326 150 250 186 204 190', T.mistura(k.cor2, CREME, 0.45), 3.4);
    g.save(); g.translate(200, 178); g.rotate(0.16); g.lineWidth = 24; g.strokeStyle = T.tom(m.esc); g.beginPath(); g.arc(3, 43, 36, 0, TAU); g.stroke(); g.strokeStyle = T.tom(m.cor); g.beginPath(); g.arc(0, 40, 36, 0, TAU); g.stroke();
    T.ret(-12, 76, 24, 134, m.cor); T.ret(5, 88, 7, 122, m.esc); T.ret(-20, 88, 40, 14, m.cor); T.forma([[10, 142], [66, 142], [66, 162], [46, 162], [46, 172], [66, 172], [66, 206], [10, 206]], m.cor); T.forma([[10, 198], [66, 198], [66, 206], [10, 206]], m.esc); linha(T, 'M-34 24 Q-28 8 -10 4 M-6 108 V198', m.cla, 6); g.restore();
  },
  relogio(T, k) {
    const elo = luminance(k.cor) > 0.1, m = metal(T, k.cor), fio2 = elo ? m.esc : k.fio, claro = luminance(k.cor2) > 0.3 ? PRETO : CREME, { g } = T;
    for (const s of [1, -1]) { g.save(); if (s < 0) { g.translate(0, 400); g.scale(1, -1); } const p = pano(T, 'M158 8 H242 Q250 8 251 18 L266 136 H134 L149 18 Q150 8 158 8 Z', elo ? { ...k, esc: m.esc } : k); T.dentro(p, () => { if (elo) for (let i = 0; i < 6; i++) { linha(T, `M130 ${20 + i * 21} H270`, fio2, 4.5); T.ret(178, 23 + i * 21, 44, 15, m.cla, 0.9); } else { linha(T, 'M166 10 L156 130 M234 10 L244 130', fio2, 3.6); if (s < 0) for (let i = 0; i < 4; i++) T.oval(200, 26 + i * 22, 7, 5, k.esc); } }); g.restore(); }
    T.ret(286, 188, 24, 24, elo ? m.esc : k.fio); T.circ(200, 200, 96, elo ? m.esc : k.fio); T.circ(200, 200, 90, elo ? m.cor : T.mistura(k.cor, CREME, 0.14)); T.circ(200, 200, 70, k.cor2);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, r = i % 3 ? 58 : 52; linha(T, `M${200 + Math.cos(a) * r} ${200 + Math.sin(a) * r} L${200 + Math.cos(a) * 63} ${200 + Math.sin(a) * 63}`, claro, i % 3 ? 4 : 7); }
    linha(T, 'M200 200 L170 172', claro, 9); linha(T, 'M200 200 L238 168', claro, 6.5); T.circ(200, 200, 8, 0xd8392c); T.reticula(130, 130, 140, 140, 0xffffff, (u, v) => 0.5 - u - v * 0.4 + 0.1, { passo: 10, a: 0.5 }); linha(T, 'M122 166 A84 84 0 0 1 172 120', elo ? m.cla : T.mistura(k.cor, CREME, 0.5), 7);
  },
};

const PARTES = { cima: CIMA, baixo: BAIXO, pe: PE, cabeca: CABECA, rosto: RESTO, pescoco: RESTO, pulso: RESTO };
export function peca(T, parte, { tipo, cor, cor2, arte }) { PARTES[parte][tipo](T, tintas(T, cor, cor2), arte); }

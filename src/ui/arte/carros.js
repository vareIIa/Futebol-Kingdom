// Os carros da Assombro Motores, de perfil e andando para a direita.
//   carro(T, id, cor, cor2)   só o carro: chão em y 0, de x 0 a CAIXA[id][0], subindo até -CAIXA[id][1]
//   cena(T, id)               o que fica atrás e embaixo, na folha de 1600 × 900, com o chão em y 720
// Cada modelo brinca com a assombração do nome num detalhe só; o resto é carro de verdade.
import { LARG } from './traco.js';

const TAU = Math.PI * 2;
export const CHAO = 720;
export const CAIXA = { magrela: [780, 490], saci: [740, 470], caipora: [770, 420], boto: [840, 290], lobisomem: [862, 262], curupira: [800, 372], mula: [830, 372], boitata: [856, 236] };

// ---------- peças que se repetem ----------

// O emblema da fábrica: um lençol com dois olhos.
export function fantasma(T, x, y, h, cor = 'papel', olho = 'tinta') {
  const q = h / 2;
  T.caminho(`M${x - q * 0.78} ${y + q} V${y - q * 0.1} C${x - q * 0.78} ${y - q * 1.3} ${x + q * 0.78} ${y - q * 1.3} ${x + q * 0.78} ${y - q * 0.1} V${y + q} l${-q * 0.39} ${-q * 0.34} l${-q * 0.39} ${q * 0.34} l${-q * 0.39} ${-q * 0.34} Z`, cor);
  for (const l of [-1, 1]) T.oval(x + l * q * 0.28, y - q * 0.2, q * 0.13, q * 0.22, olho);
}
// Fatia de coroa: o vão entre dois raios da roda.
const fatia = (x, y, r0, r1, a0, a1) => { const p = new Path2D(); p.arc(x, y, r1, a0, a1); p.arc(x, y, r0, a1 - 0.12, a0 + 0.12, true); p.closePath(); return p; };

// Roda no chão, com o centro em (x, -R). aro: 'estrela' (n braços), 'aco' (estampada, com calota) ou 'prato' (lisa).
function roda(T, x, R, { aro = 'estrela', n = 5, cor = 0xc6cad0, miolo = 0.66, faixa = null, emblema = 'tinta', vao = 0.56 } = {}) {
  const y = -R, m = R * miolo, borracha = T.mistura('tinta', 0x101114, 0.6), fundo = T.mistura('tinta', cor, 0.12);
  T.circ(x, y, R, borracha);
  T.g.strokeStyle = T.tom(T.mistura(borracha, 'papel', 0.22)); T.g.lineWidth = R * 0.03; T.g.beginPath(); T.g.arc(x, y, R * 0.86, 0, TAU); T.g.stroke();
  if (faixa !== null) { T.g.strokeStyle = T.tom(faixa); T.g.lineWidth = R * 0.09; T.g.beginPath(); T.g.arc(x, y, m + R * 0.08, 0, TAU); T.g.stroke(); }
  T.circ(x, y, m, cor);
  if (aro === 'estrela') for (let i = 0; i < n; i++) { const a = (i / n) * TAU - Math.PI / 2 + (TAU / n) * (0.5 - vao / 2); T.caminho(fatia(x, y, m * 0.34, m * 0.88, a, a + (TAU / n) * vao), fundo); }
  if (aro === 'aco') for (let i = 0; i < n; i++) { const a = (i / n) * TAU; T.circ(x + Math.cos(a) * m * 0.74, y + Math.sin(a) * m * 0.74, m * 0.1, fundo); }
  // A caixa de roda faz sombra na metade de cima.
  const topo = new Path2D(); topo.arc(x, y, m, Math.PI, 0); T.reticula(x - m, y - m, m * 2, m, 'tinta', (u, v) => 0.75 * (1 - v) ** 1.2, { passo: Math.max(5, R * 0.09), dentro: topo, a: 0.7 });
  if (aro === 'aco') { T.circ(x, y, m * 0.52, T.mistura(cor, 'papel', 0.65)); fantasma(T, x, y + m * 0.02, m * 0.62, emblema, T.mistura(cor, 'papel', 0.65)); }
  else { T.circ(x, y, m * 0.24, T.mistura(cor, 'papel', 0.4)); T.circ(x, y, m * 0.1, fundo); }
}
// Vão do para-lama: some para dentro da lataria.
const vao = (T, p, x, R, folga = 12) => T.dentro(p, () => { T.circ(x, -R, R + folga, 'tinta'); T.ret(x - R - folga, -R, (R + folga) * 2, R, 'tinta'); });

// Vidro: tinta escura, um pedaço de céu no alto e o reflexo cortado na diagonal.
function vidro(T, d, x0, x1, y0, y1, { corte = 0.42, larg = 0.13 } = {}) {
  const p = new Path2D(d), w = x1 - x0, h = y1 - y0, base = T.mistura('tinta', T.c.ceu[1], 0.3);
  T.caminho(p, base);
  T.dentro(p, () => {
    T.reticula(x0, y0, w, h, T.mistura(base, T.mistura(T.c.ceu[1], 'papel', 0.25), 0.42), (u, v) => 0.8 * (1 - v * 1.3), { passo: 8 });
    const f = (x, l, a) => T.forma([[x + h * 0.55, y0 - 4], [x + h * 0.55 + l, y0 - 4], [x + l, y1 + 4], [x, y1 + 4]], T.mistura(T.c.ceu[1], 'papel', 0.62), a);
    f(x0 + w * corte, w * larg, 0.9); f(x0 + w * (corte + larg * 1.45), w * larg * 0.26, 0.9);
  });
  return p;
}
// Tintas da lataria. O carro preto ganha luz; o claro, sombra.
const tintas = (T, cor, cor2) => ({ cor, cor2, esc: T.mistura(cor, 'tinta', 0.34), cla: T.mistura(cor, 0xfff6e6, 0.42), corte: T.mistura(cor, 'tinta', 0.62) });
// Lataria: silhueta chapada, barriga escura em retícula e a luz do ombro, tudo dentro do recorte.
function lataria(T, d, k, { larg, alto, barriga, ombro }) {
  const p = T.caminho(d, k.cor);
  T.dentro(p, () => {
    T.reticula(0, -alto, larg, alto, k.esc, (u, v) => (v - 0.5) * 1.1, { passo: 8 });
    if (barriga) T.caminho(barriga, k.esc);
    if (ombro) T.caminho(ombro, k.cla);
  });
  return p;
}
const linha = (T, d, cor, esp = 2.6, a = 1) => T.caminho(d, cor, { traco: esp, a });
const macaneta = (T, x, y, w, k) => { T.caminho(`M${x} ${y} h${w} q4 0 4 4 t-4 4 h${-w} q-4 0 -4 -4 t4 -4 Z`, k.cla); T.caminho(`M${x + 2} ${y + 8} h${w - 4}`, k.corte, { traco: 2 }); };

// ---------- os modelos ----------

const MODELOS = {
  // Bicicleta de carteiro: quadro duplo, cesto na frente e bolsa de lona atrás.
  magrela(T, k) {
    const { g } = T, R = 150, tr = 154, fr = 626, metal = T.mistura('papel', 'medio', 0.25), lona = k.cor2, couro = T.mistura(0x8a5327, 'tinta', 0.2);
    const roda2 = (x) => {
      g.strokeStyle = T.tom(metal); g.lineWidth = 1.8; g.beginPath();
      for (let i = 0; i < 28; i++) { const a = (i / 28) * TAU, b = a + (i % 2 ? 1.1 : -1.1); g.moveTo(x + Math.cos(b) * 13, -R + Math.sin(b) * 13); g.lineTo(x + Math.cos(a) * (R - 16), -R + Math.sin(a) * (R - 16)); }
      g.stroke();
      for (const [r, e, c] of [[R - 7, 14, T.mistura('tinta', 0x101114, 0.6)], [R - 16, 5, metal]]) { g.strokeStyle = T.tom(c); g.lineWidth = e; g.beginPath(); g.arc(x, -R, r, 0, TAU); g.stroke(); }
      T.circ(x, -R, 15, metal); T.circ(x, -R, 6, 'tinta');
    };
    const cano = (d, e, c = k.cor) => linha(T, d, c, e);
    linha(T, `M388 -126 L352 -4 M340 -2 h30`, metal, 8);                       // descanso
    cano(`M${tr} ${-R} L330 -350`, 9, k.esc);
    roda2(tr); roda2(fr);
    // Bolsas de carta no bagageiro.
    cano(`M66 -334 H318 M${tr} ${-R} L92 -334 M${tr} ${-R} L236 -334`, 7, metal);
    const bolsa = T.caminho('M62 -342 H262 Q272 -342 270 -330 L256 -196 Q254 -182 240 -182 H86 Q72 -182 70 -196 L54 -330 Q52 -342 62 -342 Z', lona);
    T.dentro(bolsa, () => T.reticula(50, -342, 224, 160, T.mistura(lona, lona > 0x888888 ? 'tinta' : 'papel', 0.4), (u, v) => v * 0.7 - 0.12, { passo: 9 }));
    T.caminho('M54 -348 H270 V-296 Q162 -262 54 -296 Z', T.mistura(lona, 'papel', lona > 0x888888 ? 0 : 0.16)); linha(T, 'M54 -296 Q162 -262 270 -296', T.mistura(lona, 'tinta', 0.55), 3);
    for (const x of [104, 214]) { T.ret(x, -316, 13, 62, couro); T.ret(x - 3, -272, 19, 15, 'luz'); }
    // Para-lamas e quadro.
    g.strokeStyle = T.tom(k.cor); g.lineWidth = 13; g.lineCap = 'butt'; for (const [x, a, b] of [[tr, Math.PI * 0.94, Math.PI * 1.92], [fr, Math.PI * 1.02, Math.PI * 1.86]]) { g.beginPath(); g.arc(x, -R, R + 13, a, b); g.stroke(); } g.lineCap = 'round';
    cano('M374 -128 L588 -346', 17); cano('M340 -312 Q460 -330 574 -384', 13); cano('M332 -344 Q450 -372 566 -410', 13);
    cano('M374 -128 L318 -396', 17); cano(`M374 -128 L${tr} ${-R}`, 11); cano(`M560 -436 L588 -336 Q604 -268 ${fr} ${-R}`, 15);
    linha(T, 'M336 -350 Q452 -378 562 -415 M382 -144 L584 -350', k.cla, 3.5);
    // Coroa, corrente protegida e pedais.
    T.caminho(`M374 -166 Q408 -164 410 -128 Q408 -90 374 -90 L170 -130 Q150 -140 154 -152 Z`, k.cor); T.caminho('M374 -152 Q396 -150 396 -128 Q394 -106 374 -106 L190 -138 Z', k.esc);
    T.circ(374, -128, 15, metal); linha(T, 'M374 -128 L420 -72 M374 -128 L330 -186', metal, 9); T.ret(402, -72, 42, 12, 'tinta'); T.ret(308, -198, 42, 12, 'tinta');
    // Selim com mola, guidão, farol e campainha.
    linha(T, 'M318 -396 L312 -432', metal, 10); linha(T, 'M286 -412 q10 8 0 14 q-10 8 2 14 M306 -412 q10 8 0 14', metal, 4);
    T.caminho('M252 -446 Q246 -470 276 -466 Q330 -456 376 -452 Q392 -448 380 -440 Q340 -434 326 -418 Q300 -404 268 -412 Q252 -420 252 -446 Z', couro); T.caminho('M262 -452 Q272 -462 300 -456 L350 -448 Q300 -446 262 -440 Z', T.mistura(couro, 'papel', 0.35));
    linha(T, 'M560 -436 L552 -474 Q528 -494 486 -480 L462 -468', metal, 9); linha(T, 'M494 -483 L456 -466', 'tinta', 17); T.oval(534, -500, 13, 11, metal); T.ret(530, -492, 8, 10, metal);
    // Cesto de vime com as cartas de hoje.
    for (const [x, y, w, h, a, c] of [[612, -500, 84, 60, -0.16, 'papel'], [664, -494, 80, 60, 0.12, 0xe9d7a8]]) { g.save(); g.translate(x + w / 2, y + h / 2); g.rotate(a); T.ret(-w / 2, -h / 2, w, h, c); linha(T, `M${-w / 2 + 4} ${-h / 2 + 4} L0 6 L${w / 2 - 4} ${-h / 2 + 4}`, T.mistura(c, 'tinta', 0.55), 2.6); T.ret(w / 2 - 20, -h / 2 + 7, 13, 15, 'viva'); g.restore(); }
    const vime = T.mistura(0xc98f4a, 'tinta', 0.08), cesto = T.caminho('M590 -456 H770 L748 -346 Q746 -338 738 -338 H622 Q614 -338 612 -346 Z', vime);
    T.dentro(cesto, () => { g.strokeStyle = T.tom(T.mistura(vime, 'tinta', 0.5)); g.lineWidth = 4; g.beginPath(); for (let i = 0; i < 6; i++) for (let j = 0; j < 12; j++) { const x = 586 + j * 17 + (i % 2) * 8, y = -434 + i * 17; g.moveTo(x, y); g.lineTo(x + 9, y); } g.stroke(); T.reticula(590, -456, 180, 120, 'tinta', (u) => (u - 0.55) * 0.9, { passo: 8, a: 0.6 }); });
    linha(T, 'M588 -455 H772', T.mistura(vime, 'papel', 0.3), 11);
    linha(T, `M${fr} ${-R} L640 -338 M${fr} ${-R} L720 -338`, metal, 6);
    T.caminho('M752 -410 h22 q12 12 0 30 h-22 Z', metal); T.oval(776, -395, 6, 15, 'luz');
  },

  // Microcarro: duas rodas na frente, por fora, e uma só atrás. Capota de gorro, escapamento de cachimbo.
  saci(T, k) {
    const gorro = 0xc92b22, sombra = T.mistura(gorro, 'tinta', 0.5), barro = T.mistura(0x7a4a2a, 'tinta', 0.1), { g } = T;
    const paralama = (x, y, r, c) => { g.lineCap = 'butt'; for (const [e, cc] of [[24, c], [5, T.mistura(c, 'papel', 0.45)]]) { g.strokeStyle = T.tom(cc); g.lineWidth = e; g.beginPath(); g.arc(x, y, r + (e < 10 ? 6 : 0), Math.PI * 1.02, Math.PI * 1.88); g.stroke(); } g.lineCap = 'round'; };
    // A roda de lá, inteira para fora do focinho: é ela que conta três.
    linha(T, 'M560 -90 L672 -84', 'tinta', 12); g.save(); g.translate(0, -12); roda(T, 668, 66, { aro: 'aco', n: 8, cor: T.mistura(k.cor2, 'tinta', 0.3), emblema: 'tinta' }); g.restore(); paralama(668, -78, 82, T.mistura(k.cor2, 'tinta', 0.3));
    linha(T, 'M126 -50 H58 Q30 -50 26 -78', barro, 14); T.caminho('M-2 -130 H52 L46 -84 Q26 -68 6 -84 Z', barro); T.oval(25, -130, 27, 8, T.mistura(barro, 'tinta', 0.6)); T.oval(25, -131, 19, 4.5, 'viva');
    for (const [x, y, r] of [[34, -160, 13], [18, -190, 19], [40, -226, 25]]) T.circ(x, y, r, 'papel', 0.85);
    roda(T, 168, 70, { aro: 'aco', n: 8, cor: k.cor2, emblema: k.esc });
    // Cabine de bolha: uma porta e um vidro só.
    T.caminho('M124 -240 C124 -330 176 -398 268 -418 C376 -436 470 -404 524 -346 C552 -314 574 -282 586 -240 Z', k.cor);
    vidro(T, 'M312 -386 C398 -396 456 -370 494 -326 C518 -298 534 -272 544 -250 Q428 -240 312 -246 Z', 312, 544, -394, -244, { corte: 0.18, larg: 0.16 }); vidro(T, 'M156 -252 C160 -310 190 -360 242 -380 Q270 -388 290 -388 V-246 Q214 -246 156 -252 Z', 156, 290, -390, -246, { corte: 0.24, larg: 0.18 });
    // Gorro: a barra enrolada na testa e a ponta caída para trás.
    const cap = T.caminho('M526 -344 C470 -432 372 -470 280 -462 C214 -456 172 -436 138 -416 C100 -400 58 -396 30 -372 C6 -350 -2 -314 14 -276 C24 -306 46 -326 76 -332 C102 -338 124 -336 142 -326 C196 -398 296 -414 376 -404 C438 -396 490 -374 526 -344 Z', gorro);
    T.dentro(cap, () => { T.reticula(0, -466, 530, 176, sombra, (u, v) => (u < 0.3 ? 0.62 - u * 1.1 : 0) + v * 0.75 - 0.24, { passo: 9 }); T.caminho('M168 -420 C250 -464 390 -458 478 -392 C390 -434 262 -440 168 -420 Z', T.mistura(gorro, 'papel', 0.38)); linha(T, 'M146 -412 C126 -392 122 -362 136 -334', sombra, 5); });
    linha(T, 'M142 -324 C196 -398 296 -414 376 -404 C438 -396 490 -374 530 -340', sombra, 25); linha(T, 'M146 -330 C200 -402 298 -418 378 -409 C438 -401 488 -381 524 -352', gorro, 13);
    const p = lataria(T, 'M112 -84 C62 -104 40 -160 62 -208 C80 -246 124 -262 180 -264 L566 -258 C650 -252 706 -214 716 -160 C722 -118 706 -88 672 -82 Z', k, { larg: 740, alto: 264, barriga: 'M0 -116 C200 -98 560 -98 740 -122 V0 H0 Z', ombro: 'M82 -222 C108 -246 150 -250 190 -250 L560 -245 C620 -238 664 -218 686 -190 C644 -218 604 -228 552 -232 L186 -236 C146 -236 112 -234 82 -222 Z' });
    vao(T, p, 168, 70, 10); roda(T, 168, 70, { aro: 'aco', n: 8, cor: k.cor2, emblema: k.esc });
    linha(T, 'M302 -250 V-150 Q302 -108 330 -104 H470 Q486 -180 546 -248', k.corte, 3); macaneta(T, 322, -214, 46, k);
    T.caminho('M58 -164 C200 -152 500 -152 718 -170 L718 -156 C500 -138 200 -138 58 -150 Z', k.cor2);
    // Um farol só, no meio da testa.
    T.caminho('M690 -218 h22 q14 0 14 14 v26 q0 14 -14 14 h-22 Z', 0xc6cad0); T.oval(728, -191, 14, 31, 0xc6cad0); T.oval(732, -191, 10, 24, 'luz'); T.caminho('M58 -206 q-10 20 -8 42 l20 2 v-46 Z', 'viva');
    linha(T, 'M556 -100 H600', 'tinta', 14); roda(T, 566, 78, { aro: 'aco', n: 8, cor: k.cor2, emblema: k.esc }); paralama(566, -78, 94, k.cor2);
    linha(T, 'M560 -256 L580 -286', 'tinta', 5); T.oval(584, -296, 12, 17, k.cor2); T.oval(588, -296, 7, 12, 0xc6cad0);
  },

  // Jipinho: caixa de sapato com roda grande, bagageiro e snorkel.
  caipora(T, k) {
    const plast = T.mistura('tinta', 0x2a2d30, 0.5), teto = k.cor2;
    T.ret(110, -112, 560, 44, 'tinta');
    // Estepe na tampa.
    T.caminho('M6 -300 q0 -14 14 -14 h22 q12 0 12 14 v150 q0 14 -12 14 h-22 q-14 0 -14 -14 Z', T.mistura('tinta', 0x101114, 0.6)); for (let i = 0; i < 7; i++) T.ret(6, -296 + i * 22, 14, 7, T.mistura('tinta', 'papel', 0.22));
    const p = lataria(T, 'M60 -92 Q52 -92 52 -102 L48 -222 L62 -356 Q64 -372 82 -372 L446 -372 Q464 -372 470 -356 L514 -228 L690 -218 Q716 -216 720 -196 L726 -112 Q726 -92 708 -92 Z', k, { larg: 770, alto: 372, barriga: 'M40 -136 H770 V-60 H40 Z', ombro: 'M50 -222 H512 L692 -212 Q706 -210 708 -200 L512 -212 H50 Z' });
    T.dentro(p, () => { T.ret(40, -390, 460, 46, teto); T.ret(40, -350, 460, 6, k.corte); });
    vidro(T, 'M218 -334 H274 Q282 -334 282 -326 V-246 Q282 -238 274 -238 H218 Q210 -238 210 -246 V-326 Q210 -334 218 -334 Z', 210, 282, -334, -238, { corte: 0.05, larg: 0.3 }); T.circ(140, -286, 51, k.corte); vidro(T, 'M94 -286 a46 46 0 1 1 92 0 a46 46 0 1 1 -92 0 Z', 94, 186, -332, -240, { corte: 0.24, larg: 0.2 }); vidro(T, 'M318 -334 H438 Q446 -334 449 -326 L476 -248 Q478 -238 468 -238 H318 Q310 -238 310 -246 V-326 Q310 -334 318 -334 Z', 310, 478, -334, -238, { corte: 0.2, larg: 0.18 });
    linha(T, 'M296 -340 V-140 M296 -340 M494 -232 L486 -140', k.corte, 3); macaneta(T, 320, -206, 46, k);
    linha(T, 'M514 -228 L470 -356', plast, 9);
    for (const [x, y] of [[66, -196], [66, -178], [66, -160]]) T.ret(x, y, 46, 6, k.corte);   // respiro
    // Para-lamas de plástico, estribo e para-choques.
    vao(T, p, 172, 88, 8); vao(T, p, 604, 88, 8);
    for (const x of [172, 604]) T.caminho(`M${x - 122} -74 L${x - 88} -176 Q${x - 84} -188 ${x - 72} -188 H${x + 72} Q${x + 84} -188 ${x + 88} -176 L${x + 122} -74 H${x + 104} L${x + 74} -166 H${x - 74} L${x - 104} -74 Z`, plast);
    T.caminho('M284 -92 H494 v16 q0 8 -8 8 H292 q-8 0 -8 -8 Z', plast); T.caminho('M690 -128 H750 Q766 -126 766 -110 V-92 Q764 -80 750 -80 H716 L690 -96 Z M26 -122 H62 V-86 H40 Q26 -86 26 -98 Z', plast); T.caminho('M736 -80 q0 16 12 16 t12 -14', 'viva', { traco: 6 });
    roda(T, 172, 88, { n: 6, miolo: 0.58, cor: T.mistura(teto, 0xc6cad0, 0.4), vao: 0.44 }); roda(T, 604, 88, { n: 6, miolo: 0.58, cor: T.mistura(teto, 0xc6cad0, 0.4), vao: 0.44 });
    for (const x of [172, 604]) { const { g } = T; g.strokeStyle = T.tom(T.mistura('tinta', 0x101114, 0.6)); g.lineWidth = 9; g.setLineDash([13, 9.4]); g.beginPath(); g.arc(x, -88, 87, 0, TAU); g.stroke(); g.setLineDash([]); }
    // Olho aceso e a lama da última trilha.
    T.caminho('M692 -196 h22 q10 2 10 14 v20 q0 12 -10 12 h-22 Z', plast); T.circ(708, -174, 17, 'luz'); T.ret(694, -146, 26, 9, 'viva');
    T.dentro(p, () => T.reticula(40, -170, 700, 90, T.mistura(0x8a5a34, 'tinta', 0.2), (u, v) => (v - 0.35) * (0.8 + 0.5 * Math.sin(u * 23)), { passo: 8 }));
    linha(T, 'M560 -214 V-262 L506 -372 V-398', plast, 13); T.caminho('M494 -420 h34 q6 0 6 6 v18 h-40 Z', plast);
    // Bagageiro: colchonete, galão e um galho que ainda não percebeu que saiu do mato.
    linha(T, 'M84 -384 H444 M92 -384 V-372 M210 -384 V-372 M330 -384 V-372 M436 -384 V-372', plast, 7);
    T.caminho('M108 -390 h118 q20 0 20 -18 t-20 -18 h-118 q-20 0 -20 18 t20 18 Z', 'viva2'); T.circ(226, -408, 18, T.mistura('viva2', 'tinta', 0.35)); T.circ(226, -408, 9, 'viva2'); T.ret(140, -427, 9, 38, 'papel');
    T.ret(262, -430, 54, 40, 'viva'); linha(T, 'M270 -424 L308 -396 M308 -424 L270 -396', T.mistura('viva', 'tinta', 0.4), 4); T.ret(268, -440, 16, 12, plast);
    galho(T, 330, -394, 150);
  },

  // Sedã liso: a linha do focinho sorri, a antena é barbatana e tem um chapéu no vidro de trás.
  boto(T, k) {
    T.ret(70, -58, 700, 34, 'tinta');
    const p = lataria(T, 'M30 -40 C10 -54 2 -96 10 -132 C16 -156 30 -166 54 -170 C96 -176 128 -180 164 -188 C232 -236 300 -260 396 -260 C492 -260 552 -224 612 -174 C700 -168 766 -156 794 -128 C806 -114 824 -110 838 -98 C850 -84 846 -54 830 -42 L800 -34 H50 Z', k, { larg: 840, alto: 260, barriga: 'M0 -74 C220 -56 600 -54 840 -82 V0 H0 Z', ombro: 'M14 -140 C40 -160 100 -162 170 -164 C330 -172 520 -170 640 -158 C712 -150 766 -142 790 -118 C756 -132 700 -142 630 -148 C480 -158 300 -158 170 -152 C110 -150 50 -146 14 -140 Z' });
    const janela = 'M208 -190 C260 -228 322 -245 394 -245 C474 -245 530 -214 580 -174 C460 -182 330 -186 208 -190 Z';
    vidro(T, janela, 208, 580, -245, -174, { corte: 0.52, larg: 0.12 });
    // Chapéu esquecido no vidro de trás.
    T.dentro(janela, () => { T.oval(268, -194, 34, 6, 'papel'); T.caminho('M250 -194 q0 -24 18 -24 t18 24 Z', 'papel'); T.ret(250, -202, 36, 6, 'viva'); });
    T.forma([[392, -248], [404, -248], [414, -178], [398, -178]], 'tinta'); linha(T, 'M308 -240 L302 -186', 'tinta', 5);
    linha(T, janela, k.cor2, 4);
    linha(T, 'M400 -178 C406 -130 404 -90 396 -60 M578 -172 C590 -130 584 -84 566 -60 M252 -182 C268 -160 262 -146 250 -134 M400 -60 H560 M396 -60 H270', k.corte, 2.6);
    macaneta(T, 350, -152, 34, k); macaneta(T, 514, -150, 34, k);
    // Barbatana, espelho, lanterna e farol puxados.
    T.caminho('M262 -250 C272 -268 288 -278 304 -280 C300 -266 304 -258 316 -254 Z', k.esc); T.caminho('M562 -180 l-6 -10 q-2 -20 20 -20 q20 2 20 20 q0 8 -8 8 Z', k.cla); T.caminho('M558 -189 h37 q-1 8 -9 7 h-22 Z', k.corte);
    T.caminho('M12 -136 C30 -148 60 -150 96 -148 C80 -134 46 -124 12 -120 Z', 'viva'); T.caminho('M796 -124 C770 -136 744 -138 712 -138 C730 -116 764 -106 812 -106 Z', 'luz'); T.caminho('M796 -124 C770 -136 744 -138 712 -138 C744 -130 776 -122 806 -112 Z', 0xffffff);
    linha(T, 'M843 -78 C812 -64 778 -66 750 -88', k.corte, 5); T.caminho('M768 -54 H830 L812 -38 H774 Z', 'tinta');
    linha(T, 'M240 -46 H598', k.cor2, 5);
    vao(T, p, 168, 66); vao(T, p, 672, 66);
    for (const x of [168, 672]) roda(T, x, 66, { n: 10, miolo: 0.72, vao: 0.6 });
  },

  // Cupê antigo: frente comprida, dentes na grade, teto de pelo e a marca das garras no quadril.
  lobisomem(T, k) {
    const cromo = 0xcfd3d8;
    T.ret(90, -64, 680, 34, 'tinta');
    const p = lataria(T, 'M40 -46 C24 -58 16 -92 18 -122 L20 -176 C40 -188 72 -186 104 -186 C176 -214 246 -248 340 -250 C410 -252 456 -244 486 -226 C516 -208 532 -192 550 -178 C650 -178 770 -172 846 -156 L858 -146 C862 -116 858 -96 844 -84 L838 -54 L800 -46 Z', k, { larg: 862, alto: 250, barriga: 'M0 -82 C250 -66 600 -66 862 -86 V0 H0 Z', ombro: 'M20 -160 C90 -190 230 -192 310 -164 C420 -160 700 -166 850 -146 L850 -138 C700 -156 440 -150 306 -152 C240 -176 110 -176 20 -146 Z' });
    // Teto de vinil: pelo em retícula.
    const teto = new Path2D('M104 -186 C176 -214 246 -248 340 -250 C410 -252 456 -244 486 -226 L470 -220 C436 -236 400 -236 360 -234 C330 -232 306 -212 292 -186 Z');
    T.caminho(teto, T.mistura(k.cor, 'tinta', 0.5)); T.dentro(teto, () => T.reticula(100, -254, 390, 70, T.mistura(k.cor, 'papel', 0.4), (u, v) => 0.34 * (1 - v), { passo: 7 }));
    vidro(T, 'M310 -186 C322 -214 346 -226 384 -227 C440 -228 476 -210 508 -180 Z', 310, 508, -227, -180, { corte: 0.4, larg: 0.16 });
    linha(T, 'M300 -184 C314 -222 342 -234 384 -235 C444 -236 486 -214 518 -180 Z', cromo, 4);
    linha(T, 'M548 -178 C562 -140 560 -90 548 -66 M314 -184 C312 -140 318 -96 330 -64 M330 -64 H548', k.corte, 3); macaneta(T, 334, -150, 38, k);
    T.caminho('M596 -180 C620 -200 680 -200 716 -176 Z', k.esc); T.ret(700, -190, 12, 12, 'tinta');                 // tomada de ar no capô
    // Garras: três riscos no quadril.
    for (const [i, x] of [250, 282, 314].entries()) T.caminho(`M${x + 24} ${-168 + i * 4} C${x + 4} -140 ${x - 14} -108 ${x - 20} -76 C${x - 2} -104 ${x + 20} -134 ${x + 34} ${-166 + i * 4} Z`, k.cor2);
    // Boca: a grade dobra a quina e os dentes são de cromo.
    T.caminho('M764 -134 C790 -138 830 -140 858 -138 C860 -112 856 -96 846 -84 H782 C768 -96 762 -116 764 -134 Z', 'tinta');
    for (let i = 0; i < 6; i++) { const x = 772 + i * 14; T.forma([[x, -137 - i * 0.3], [x + 12, -137 - i * 0.3], [x + 6, -114]], cromo); T.forma([[x + 5, -84], [x + 17, -84], [x + 11, -103]], cromo); }
    T.caminho('M770 -158 C800 -160 836 -156 856 -148 L856 -140 C830 -144 800 -142 782 -140 Z', 'luz');              // olho fundo, de sobrancelha baixa
    linha(T, 'M764 -161 C800 -164 836 -160 860 -150', k.corte, 6);
    T.caminho('M756 -84 H852 q12 0 12 11 t-12 11 H756 q-8 0 -8 -11 t8 -11 Z M12 -96 H92 q8 0 8 10 t-8 10 H16 q-10 0 -10 -10 Z', cromo); T.ret(18, -152, 40, 18, 'viva'); T.ret(18, -156, 40, 5, cromo); T.ret(724, -128, 26, 12, 'viva');
    linha(T, 'M264 -44 H596', cromo, 9); linha(T, 'M264 -47 H596', 0xffffff, 2.5);
    vao(T, p, 178, 70); vao(T, p, 668, 66);
    roda(T, 178, 70, { n: 5, miolo: 0.68, vao: 0.5, faixa: k.cor2 }); roda(T, 668, 66, { n: 5, miolo: 0.68, vao: 0.5, faixa: k.cor2 });
    linha(T, 'M520 -180 L532 -194', cromo, 5); T.caminho('M520 -214 l28 4 q4 14 -4 24 l-24 -4 Z', cromo); T.caminho('M526 -208 l16 2 q2 8 -2 14 l-14 -2 Z', 'tinta');
  },

  // Utilitário elétrico simétrico: só o volante e o aviso na porta dizem para onde ele vai.
  curupira(T, k) {
    T.ret(100, -66, 600, 36, 'tinta');
    const p = lataria(T, 'M44 -48 C22 -56 8 -92 10 -146 C12 -182 28 -200 54 -210 C96 -300 150 -340 240 -342 H560 C650 -340 704 -300 746 -210 C772 -200 788 -182 790 -146 C792 -92 778 -56 756 -48 Z', k, { larg: 800, alto: 342, barriga: 'M0 -92 H800 V0 H0 Z', ombro: 'M22 -184 C40 -204 60 -204 90 -204 H710 C740 -204 760 -204 778 -184 C750 -194 730 -192 700 -192 H100 C70 -192 50 -194 22 -184 Z' });
    const janela = 'M92 -216 C128 -288 168 -318 244 -319 H556 C632 -318 672 -288 708 -216 Z';
    vidro(T, janela, 92, 708, -319, -216, { corte: 0.3, larg: 0.09 });
    T.dentro(janela, () => { linha(T, 'M640 -210 L616 -240 M602 -262 L630 -222', 'papel', 8); });
    for (const x of [224, 394, 564]) T.forma([[x, -322], [x + 12, -322], [x + 12, -214], [x, -214]], 'tinta');
    // Cabelo de fogo: o teto laranja espeta igual para os dois lados.
    const mecha = (x) => `L${x(196)} -331 C${x(158)} -326 ${x(128)} -304 ${x(100)} -262 C${x(98)} -286 ${x(102)} -302 ${x(112)} -318 C${x(92)} -314 ${x(74)} -304 ${x(56)} -288 C${x(66)} -322 ${x(90)} -344 ${x(122)} -354 C${x(108)} -362 ${x(94)} -364 ${x(76)} -362 C${x(110)} -384 ${x(150)} -386 ${x(180)} -374 C${x(178)} -384 ${x(172)} -392 ${x(162)} -400 C${x(204)} -398 ${x(236)} -386 ${x(254)} -370`;
    const lados = [(v) => v, (v) => 800 - v].map((x) => T.caminho(`M400 -331 ${mecha(x)} L400 -368 Z`, k.cor2));
    for (const [i, l] of lados.entries()) T.dentro(l, () => { const x = (v) => (i ? 800 - v : v); T.reticula(0, -402, 800, 142, T.mistura(k.cor2, 'tinta', 0.6), (u, v) => v * 0.9 - 0.24, { passo: 8 }); T.caminho(`M400 -362 H${x(250)} C${x(216)} -374 ${x(180)} -372 ${x(150)} -358 C${x(190)} -362 ${x(220)} -356 ${x(250)} -352 H400 Z`, T.mistura(k.cor2, 'papel', 0.5)); });
    linha(T, 'M400 -214 V-70 M224 -214 C226 -150 240 -130 246 -110 M576 -214 C574 -150 560 -130 554 -110 M250 -70 H550', k.corte, 3); macaneta(T, 346, -180, 34, k); macaneta(T, 420, -180, 34, k);
    // Os dois lados com a mesma cara.
    for (const l of [0, 1]) { const x = (v) => (l ? 800 - v : v); T.caminho(`M${x(12)} -166 C${x(30)} -176 ${x(52)} -176 ${x(66)} -170 C${x(64)} -146 ${x(48)} -132 ${x(10)} -132 Z`, 'luz'); T.caminho(`M${x(11)} -126 C${x(30)} -126 ${x(48)} -124 ${x(58)} -118 L${x(56)} -110 C${x(40)} -114 ${x(26)} -114 ${x(11)} -114 Z`, 'viva'); T.caminho(`M${x(14)} -82 H${x(84)} V-58 H${x(28)} Q${x(16)} -64 ${x(14)} -82 Z`, 'tinta'); }
    T.caminho('M250 -98 H550 V-78 H250 Z', k.cor2);
    T.ret(424, -152, 104, 27, 'papel'); T.escrito('FRENTE', 429, -147, 68, 17, 'tinta'); T.caminho('M500 -142 h10 v-6 l13 10 l-13 10 v-6 h-10 Z', 'tinta');
    vao(T, p, 152, 72); vao(T, p, 648, 72);
    for (const x of [152, 648]) roda(T, x, 72, { n: 3, miolo: 0.7, vao: 0.42, cor: 0xc6cad0 });
    T.circ(330, -132, 15, 'tinta'); T.circ(330, -132, 8, 'viva2');
  },

  // Conversível: onde ficaria a capota, fogo. Arreio no friso e ferradura no miolo da roda.
  mula(T, k) {
    const cromo = 0xcfd3d8;
    // A crina de fogo sai do banco e vai para trás.
    T.caminho('M452 -170 C474 -232 442 -268 396 -300 C404 -272 392 -258 370 -254 C366 -310 300 -352 222 -372 C254 -342 262 -318 250 -300 C196 -326 126 -326 60 -300 C120 -294 150 -274 158 -250 C124 -252 92 -240 66 -218 C126 -222 170 -202 206 -168 Z', 0xe2401f);
    T.caminho('M430 -170 C444 -220 420 -246 386 -262 C388 -242 374 -230 352 -230 C346 -276 306 -300 260 -318 C280 -290 282 -272 268 -260 C224 -280 176 -282 132 -270 C178 -260 200 -244 204 -222 C180 -224 156 -216 138 -204 C186 -204 220 -190 246 -168 Z', 0xf7962a);
    T.caminho('M404 -170 C412 -204 396 -218 374 -226 C374 -212 362 -204 344 -206 C338 -236 314 -252 290 -262 C300 -240 298 -230 286 -224 C258 -236 230 -238 206 -232 C240 -224 262 -206 278 -168 Z', 0xffd65a);
    T.ret(90, -62, 660, 34, 'tinta');
    // Bancos e volante por trás da porta.
    const couro = T.mistura(0x8a5327, 'tinta', 0.25); for (const [x, c] of [[286, T.mistura(couro, 'tinta', 0.35)], [352, couro]]) { linha(T, `M${x + 22} -206 l6 22`, cromo, 5); T.caminho(`M${x} -160 l-12 -34 q-2 -14 12 -15 l28 0 q12 1 15 13 l13 36 Z M${x - 8} -216 l-5 -15 q-1 -9 8 -10 l26 -1 q9 1 11 9 l4 15 q0 8 -8 8 h-26 q-8 0 -10 -6 Z`, c); }
    linha(T, 'M512 -164 L474 -196', 'tinta', 7); linha(T, 'M460 -218 L490 -176', 'tinta', 8);
    T.caminho('M560 -176 L486 -250 L476 -244 L516 -170 Z', T.mistura(T.c.ceu[1], 'papel', 0.6), { a: 0.75 }); linha(T, 'M564 -178 L484 -254', cromo, 7);
    const p = lataria(T, 'M44 -46 C20 -56 6 -92 14 -128 C28 -160 78 -178 142 -184 C210 -188 262 -178 300 -164 L486 -164 C504 -172 524 -178 548 -180 C650 -188 750 -172 804 -132 C830 -112 836 -80 826 -60 L800 -46 Z', k, { larg: 830, alto: 200, barriga: 'M0 -78 C250 -60 580 -60 830 -84 V0 H0 Z', ombro: 'M22 -132 C60 -170 200 -180 296 -150 L488 -150 C560 -172 720 -168 796 -124 C720 -152 580 -154 492 -138 L292 -138 C200 -160 80 -152 22 -132 Z' });
    // Porta e o friso de chicote.
    linha(T, 'M340 -162 C334 -120 338 -90 350 -64 M518 -172 C530 -130 526 -90 512 -64 M350 -64 H512', k.corte, 3); macaneta(T, 366, -134, 36, k);
    T.caminho('M258 -110 C340 -96 520 -98 640 -122 C560 -88 420 -76 300 -86 C274 -90 262 -98 258 -110 Z', k.cor2);
    linha(T, 'M296 -166 H490', cromo, 6);
    // Farol, lanterna, para-choque e escapamento com faísca.
    T.oval(790, -124, 22, 17, cromo, 1, 0.5); T.oval(795, -123, 16, 13, 'luz', 1, 0.5); T.caminho('M14 -126 C24 -140 40 -146 56 -148 C54 -134 40 -118 14 -112 Z', 'viva');
    T.caminho('M764 -78 H826 q10 0 10 9 t-10 9 H764 q-8 0 -8 -9 t8 -9 Z M8 -82 H76 q8 0 8 9 t-8 9 H14 q-10 0 -10 -9 Z', cromo); T.caminho('M804 -104 h22 v18 h-22 q-8 -8 0 -18 Z', 'tinta');
    linha(T, 'M34 -42 H92', cromo, 11); T.caminho('M28 -48 C8 -54 -8 -48 -22 -52 C-14 -42 -20 -36 -30 -32 C-8 -30 10 -34 28 -36 Z', 0xf7962a);
    vao(T, p, 166, 68); vao(T, p, 664, 68);
    for (const x of [166, 664]) { roda(T, x, 68, { n: 12, miolo: 0.72, vao: 0.66, faixa: 'papel' }); T.circ(x, -68, 19, T.mistura(cromo, 'papel', 0.4)); T.caminho(`M${x - 8} -60 q-6 -20 8 -20 t8 20`, 'tinta', { traco: 5 }); }
  },

  // Superesportivo: cunha baixa, escama no flanco, olho de cobra e brasa embaixo.
  boitata(T, k) {
    const { g } = T;
    T.ret(90, -56, 680, 30, 'tinta');
    T.forma([[70, -190], [92, -190], [118, -158], [84, -158]], k.corte); T.caminho('M2 -206 Q70 -196 138 -196 L130 -180 Q60 -182 0 -186 Z', k.cor); T.caminho('M2 -206 Q70 -196 138 -196 L136 -191 Q70 -191 2 -199 Z', k.cla);         // aerofólio
    const p = lataria(T, 'M40 -40 C20 -62 16 -112 28 -150 C36 -164 56 -168 84 -168 C130 -178 172 -184 214 -190 C300 -218 376 -230 440 -222 C520 -208 570 -184 614 -160 C656 -170 724 -166 768 -136 C806 -110 838 -84 852 -58 C856 -46 848 -38 830 -36 Z', k, { larg: 856, alto: 226, barriga: 'M230 -36 L300 -74 C420 -84 560 -78 600 -60 L620 -36 Z', ombro: 'M614 -160 C656 -170 724 -166 768 -136 C800 -114 826 -94 844 -72 C800 -112 740 -146 614 -150 Z' });
    // Escama: fileiras que encolhem do rabo para a porta.
    T.dentro(p, () => {
      const escama = k.cor2 > 0x808080 || k.cor < 0x303030 ? k.cor2 : k.esc, L = 30, A = 19;
      for (let j = 11; j >= 0; j--) for (let i = 0; i < 13; i++) {
        const x = 14 + i * L + (j % 2) * L * 0.5, y = -214 + j * A, q = Math.min(1, 1.18 - i / 11 - Math.max(0, -170 - y) / 200); if (q < 0.16) continue;
        const w = L * 0.94 * q, h = A * 1.5 * q; T.caminho(`M${x - w / 2} ${y} V${y + h * 0.35} Q${x - w / 2} ${y + h} ${x} ${y + h} Q${x + w / 2} ${y + h} ${x + w / 2} ${y + h * 0.35} V${y} Z`, (i + j * 2) % 5 ? escama : k.corte);
        linha(T, `M${x - w / 2} ${y + h * 0.3} Q${x - w / 2} ${y + h} ${x} ${y + h} Q${x + w / 2} ${y + h} ${x + w / 2} ${y + h * 0.3}`, k.cor, 2.4);
      }
    });
    // Vidro em gota e entrada de ar de boca aberta, com presa.
    vidro(T, 'M306 -204 C372 -220 420 -218 452 -210 C512 -196 556 -176 592 -158 C500 -152 420 -152 372 -158 C340 -164 316 -182 306 -204 Z', 306, 592, -216, -152, { corte: 0.36, larg: 0.13 });
    linha(T, 'M446 -210 C444 -190 450 -170 462 -154', 'tinta', 7);
    T.caminho('M256 -146 C310 -148 380 -136 424 -116 C380 -112 330 -100 292 -78 C276 -100 262 -122 256 -146 Z', 'tinta'); T.forma([[296, -143], [314, -141], [300, -116]], 'papel'); T.forma([[334, -139], [350, -136], [338, -114]], 'papel');
    linha(T, 'M462 -152 C440 -110 446 -80 470 -58 M596 -156 C600 -116 594 -84 574 -58', k.corte, 2.8);
    // Olho aceso, com a pupila em fenda.
    T.caminho('M700 -132 C738 -142 780 -122 808 -88 C770 -90 726 -100 700 -132 Z', 'tinta'); T.caminho('M712 -128 C744 -132 774 -118 796 -94 C764 -98 734 -106 712 -128 Z', 'luz'); T.caminho('M752 -128 q14 14 2 28 q-14 -14 -2 -28 Z', 'tinta');
    T.caminho('M26 -148 C50 -152 84 -150 110 -146 C90 -136 56 -132 24 -134 Z', 'viva'); linha(T, 'M240 -40 H606', k.cor2, 6);
    T.caminho('M764 -58 L852 -58 L842 -36 H784 Z', 'tinta');
    vao(T, p, 170, 76, 10); vao(T, p, 690, 72, 10);
    roda(T, 170, 76, { n: 7, miolo: 0.78, vao: 0.68, cor: 0xc6cad0 }); roda(T, 690, 72, { n: 7, miolo: 0.78, vao: 0.68, cor: 0xc6cad0 });
    T.caminho('M572 -164 q0 -20 24 -22 q12 2 6 18 Z', k.cor); g.globalAlpha = 1;
  },
};

function galho(T, x, y, l) {
  const mato = T.mistura(0x3f7a3a, 'tinta', 0.12); linha(T, `M${x} ${y} q${l * 0.4} ${-l * 0.1} ${l} ${-l * 0.02}`, T.mistura(0x7a4a2a, 'tinta', 0.2), 5);
  for (let i = 0; i < 7; i++) { const q = 0.12 + i * 0.14, bx = x + l * q, by = y - l * 0.08 * Math.sin(q * 3), s = i % 2 ? 1 : -1, t = l * 0.22; T.caminho(`M${bx} ${by} q${t * 0.2} ${-s * t * 0.7} ${t} ${-s * t * 0.62} q${-t * 0.2} ${s * t * 0.62} ${-t} ${s * t * 0.62} Z`, i % 3 ? mato : T.mistura(mato, 'luz', 0.3)); }
}

export function carro(T, id, cor, cor2) { MODELOS[id](T, tintas(T, cor, cor2)); }

// ---------- as cenas ----------

// Chão da frente do cartaz, com a sombra do carro em retícula e o apoio chapado das rodas.
function piso(T, y, cor, x0, larg, { passo = 11 } = {}) {
  T.forma([[-20, y], [LARG + 20, y], [LARG + 20, 920], [-20, 920]], cor);
  T.reticula(0, y, LARG, 900 - y, 'tinta', (u, v) => 0.03 + v * 0.26, { passo });
  T.reticula(x0 - 90, CHAO - 44, larg + 180, 116, 'tinta', (u, v) => 1.25 * (1 - Math.hypot((u - 0.5) * 2, (v - 0.4) * 2.1)), { passo: 9 });
  T.oval(x0 + larg / 2, CHAO + 2, larg * 0.47, 13, 'tinta');
}

const noite = (T) => T.c.hora === 'noite' || T.c.hora === 'madrugada';
// Sai do degradê sem sumir nele: a cor da camada, puxada para a tinta.
const camada = (T, qual, q = 0.2) => T.mistura(qual, 'tinta', q);

const CENAS = {
  // A calçada do Bairro Novo: muro caiado, portão com aviso e caixa de carta.
  magrela(T, x, w) {
    T.morro(-60, 1700, 470, 250, { cor: 'medio', perfil: (u) => 0.5 + 0.5 * Math.sin(u * 5 + 1) ** 2, fileiras: 5, acesas: noite(T) ? 0.6 : 0.2 });
    const muro = T.mistura('papel', noite(T) ? 'medio' : 'longe', noite(T) ? 0.62 : 0.5), barra = T.mistura('viva2', 'tinta', noite(T) ? 0.55 : 0.3);
    T.ret(-20, 330, 1640, 320, muro); T.reticula(0, 330, 1600, 220, T.mistura(muro, 'tinta', 0.28), (u, v) => 0.34 * (1 - v) + 0.05 * Math.sin(u * 40), { passo: 12 });
    T.ret(-20, 318, 1640, 22, 'perto'); T.ret(-20, 548, 1640, 100, barra);
    for (let i = 0; i < 34; i++) T.forma([[i * 50 - 10, 320], [i * 50 + T.entre(2, 8), 298 - T.entre(0, 14)], [i * 50 + 20, 320]], 'viva2', 0.8);      // caco de vidro
    T.ret(26, 372, 62, 78, 'viva'); T.ret(36, 390, 42, 8, 'tinta'); T.caminho('M18 374 q38 -34 78 0 Z', 'viva'); T.escrito('CARTAS', 34, 412, 46, 16);
    T.ret(1080, 270, 210, 380, 'tinta'); for (let i = 0; i < 7; i++) T.ret(1094 + i * 27, 284, 15, 366, T.mistura('viva', 'tinta', 0.35));
    T.placa(['CUIDADO', 'COM O', 'GALO'], 938, 366, 90, 112, 'papel', 'tinta'); for (const px of [945, 1021]) T.circ(px, 373, 3, 'tinta');
    piso(T, 640, 'chao', x, w); T.forma([[-20, 800], [1620, 800], [1620, 818], [-20, 818]], 'tinta', 0.55);
  },
  // Bambuzal: o Saci nasce no bambu e estaciona numa vaga onde só ele cabe.
  saci(T, x, w) {
    T.astro(860, 300, 74); T.serra(640, 150, 'longe', { n: 8 });
    for (const [cor, n, e] of [[T.mistura('longe', T.c.ceu[1], 0.35), 17, 14], [camada(T, 'longe', 0.3), 9, 24], ['perto', 11, 40]]) for (let i = 0; i < n; i++) {
      const bx = (i + T.entre(0.2, 0.8)) * (LARG / n), cai = T.entre(-50, 50); if (e > 25 && bx > 130 && bx < 950) continue;
      T.g.lineCap = 'butt'; T.caminho(`M${bx} 660 Q${bx + cai * 0.1} 300 ${bx + cai} -20`, cor, { traco: e }); T.g.lineCap = 'round';
      for (let j = 1; j < 8; j++) { const q = (j + (i % 3) * 0.3) / 8, px = bx + cai * q * q; T.ret(px - e * 0.6, 660 - 680 * q, e * 1.2, 5, T.mistura(cor, 'papel', 0.25)); }
      for (let j = 0; j < 3; j++) { const q = T.entre(0.55, 0.95), lx = bx + cai * q * q, ly = 660 - 680 * q, d = j % 2 ? -1 : 1, l = e * 2.4 + 24; T.caminho(`M${lx} ${ly} q${d * l * 0.45} ${-l * 0.3} ${d * l} ${l * 0.16} q${-d * l * 0.6} ${l * 0.12} ${-d * l} ${-l * 0.16} Z`, cor); }
    }
    piso(T, 640, 'chao', x, w);
    // A vaga: risca apertada, com um para-choque de cada lado.
    for (const v of [x - 62, x + w + 36]) T.forma([[v + (v < 500 ? 34 : -34), 650], [v + (v < 500 ? 48 : -18), 650], [v + 18, 800], [v - 4, 800]], 'papel', 0.85);
    // Redemoinho de folha seca.
    for (let i = 0; i < 6; i++) { const l = 22 + i * 13, cx = 82 + (i % 2 ? 7 : -7), y = 704 - i * 42; T.caminho(`M${cx - l} ${y - 8} Q${cx - l * 0.4} ${y + 24 + i * 2} ${cx + l} ${y - 12} Q${cx + l * 1.1} ${y - 30} ${cx + l * 0.3} ${y - 28} Q${cx + l * 0.86} ${y - 22} ${cx + l * 0.7} ${y - 12} Q${cx - l * 0.2} ${y + 8 + i} ${cx - l} ${y - 8} Z`, 'papel', { a: 0.85 }); }
    for (let i = 0; i < 8; i++) { const lx = 24 + (i % 4) * 30, ly = 660 - i * 34; T.caminho(`M${lx} ${ly} q14 -14 28 -4 q-10 14 -28 4 Z`, i % 2 ? 'viva' : 'viva2'); }
  },
  // Trilha no mato, com alguém olhando.
  caipora(T, x, w) {
    T.serra(645, 380, 'longe', { n: 5 });
    for (const [cor, n, h, y] of [[camada(T, 'medio', 0.1), 10, 420, 640], ['perto', 7, 560, 650]]) for (let i = 0; i < n; i++) { const ax = (i + T.entre(0.1, 0.9)) * (LARG / n), a = h * T.entre(0.8, 1.15); if (h > 500 && ax > 190 && ax < 940) continue; T.forma([[ax - a * 0.05, y], [ax - a * 0.024, y - a * 0.7], [ax + a * 0.024, y - a * 0.7], [ax + a * 0.06, y]], cor); for (let j = 0; j < 6; j++) T.circ(ax + T.entre(-0.26, 0.26) * a, y - a * T.entre(0.62, 1), a * T.entre(0.12, 0.2), cor); }
    for (let i = 0; i < 26; i++) { const mx = i * 66 - 20, h = T.entre(50, 120); T.caminho(`M${mx - 70} 660 C${mx - 60} ${640 - h} ${mx + 60} ${640 - h} ${mx + 80} 660 Z`, 'perto'); }
    for (const [ox, oy] of [[60, 566], [1000, 580]]) for (const l of [-15, 15]) { T.oval(ox + l, oy, 9, 6, 'viva', 1, l * 0.02); T.circ(ox + l, oy, 2.6, 'tinta'); }
    piso(T, 640, T.mistura('chao', 0x8a5a34, 0.4), x, w);
    T.caminho('M-20 790 C300 770 800 800 1620 776 L1620 800 C900 826 400 796 -20 816 Z', 'tinta', { a: 0.5 });
    for (let i = 0; i < 22; i++) tufo(T, i * 76 + T.entre(-20, 20), i % 2 ? 852 : 892, T.entre(34, 60), 'perto');
  },
  // Beira do rio em noite de festa: bandeirinha, trapiche e o rabo de alguém que mergulhou.
  boto(T, x, w) {
    T.astro(800, 306, 66); T.serra(566, 90, 'longe', { n: 9 }); for (let i = 0; i < 34; i++) T.circ(i * 50 + T.entre(-10, 10), 560, T.entre(18, 40), 'medio');
    const agua = T.mistura(T.c.ceu[1], 'tinta', 0.42); T.ret(-20, 562, 1640, 130, agua);
    for (let i = 0; i < 12; i++) { const l = T.entre(30, 110) * (1 - i / 18); T.ret(800 - l + T.entre(-10, 10), 574 + i * 9, l * 2, 4.5, 'luz'); }
    for (let i = 0; i < 26; i++) { const ax = T.entre(0, 1600); T.ret(ax, T.entre(574, 676), T.entre(30, 90), 3, T.mistura(agua, 'papel', 0.3)); }
    T.caminho('M50 610 C46 572 32 550 0 538 C30 530 52 536 64 556 C76 532 104 526 134 532 C102 544 84 570 80 610 Z', T.mistura(0xd98f94, 'tinta', 0.35)); T.oval(65, 611, 42, 6, T.mistura(agua, 'papel', 0.45));
    // Cordão de luz e bandeirinha.
    for (const [ax, ay, bx, by, cai] of [[-20, 150, 985, 136, 62], [985, 136, 1620, 190, 60]]) { T.fio(ax, ay, bx, by, cai); const n = Math.round((bx - ax) / 58); for (let i = 1; i < n; i++) { const q = i / n, px = ax + (bx - ax) * q, py = ay + (by - ay) * q + cai * 4 * q * (1 - q); if (i % 4 === 2) { T.circ(px, py + 15, 9, 'luz'); T.ret(px - 4, py, 8, 8, 'tinta'); } else T.forma([[px - 14, py + 1], [px + 14, py + 1], [px + 14, py + 38], [px, py + 27], [px - 14, py + 38]], ['viva', 'papel', 'viva2'][i % 3]); } }
    T.poste(985, 690, 560);
    piso(T, 676, T.mistura('chao', 'papel', 0.12), x, w); T.ret(-20, 672, 1640, 12, 'tinta');
    for (let i = 0; i < 20; i++) T.risco([[i * 86 - 20, 684], [(i * 86 - 20 - 800) * 1.5 + 800, 910]], 'tinta', 3, 0.7);
  },
  // Alto do morro e a lua cheia, seja que hora for.
  lobisomem(T, x, w) {
    T.reticula(400, 20, 660, 660, 'luz', (u, v) => 0.55 * (1.5 - Math.hypot(u - 0.5, v - 0.5) * 3.2), { passo: 14 }); T.circ(730, 350, 206, 'luz');
    T.dentro(new Path2D('M524 350 a206 206 0 1 0 412 0 a206 206 0 1 0 -412 0 Z'), () => { const cr = T.mistura('luz', 'longe', 0.3); T.reticula(524, 144, 412, 412, cr, (u, v) => (u - 0.42) * 0.7 + (v - 0.5) * 0.4, { passo: 11 }); for (const [a, b, r] of [[640, 262, 34], [780, 214, 20], [690, 396, 26], [600, 350, 14]]) T.oval(a, b, r, r * 0.86, cr); });
    T.serra(660, 130, 'medio', { n: 9 }); T.caminho('M430 660 C560 640 660 560 760 510 C830 478 890 474 960 486 C1080 506 1300 560 1620 580 V660 Z', 'perto');
    T.g.save(); T.g.translate(824, 366); T.g.scale(0.86, 0.86);          // quem uiva
    T.caminho('M-4 144 C0 128 10 120 20 116 C12 92 18 70 34 54 C40 46 42 38 40 30 L26 22 L44 18 C50 12 58 6 68 -2 L74 2 L64 16 L74 12 L64 28 C58 36 60 46 62 56 C68 72 68 90 64 106 L68 132 L78 140 L56 142 L52 112 C50 126 48 134 48 144 Z', 'tinta'); T.g.restore();
    seca(T, 64, 664, 430);
    for (let i = 0; i < 16; i++) T.ret(590 + i * 66, 612, 9, 56, 'tinta'); T.risco([[560, 628], [1620, 624]], 'tinta', 4); T.risco([[560, 646], [1620, 644]], 'tinta', 4);
    piso(T, 656, 'chao', x, w); for (let i = 0; i < 9; i++) T.forma([[i * 190 - 60, 790], [i * 190 + 50, 790], [i * 190 + 40, 804], [i * 190 - 76, 804]], 'papel', 0.75);
  },
  // Clareira com tomada: o poste de recarga é um toco, e as pegadas vão para o lado errado.
  curupira(T, x, w) {
    T.reticula(0, 120, 1600, 520, 'papel', (u, v) => 0.4 * (1 - Math.abs(u - 0.4) * 1.6) * v, { passo: 14, a: 0.6 });
    for (const [cor, n, e] of [[camada(T, 'longe', 0.25), 15, 40], ['medio', 9, 66], ['perto', 5, 110]]) for (let i = 0; i < n; i++) { const ax = (i + T.entre(0.15, 0.85)) * (LARG / n), l = e * T.entre(0.7, 1.1); if (e > 100 && ax > 150 && ax < 1010) continue; T.caminho(`M${ax - l * 0.9} 660 C${ax - l * 0.4} 610 ${ax - l * 0.5} 500 ${ax - l * 0.44} -20 H${ax + l * 0.44} C${ax + l * 0.5} 500 ${ax + l * 0.4} 610 ${ax + l * 0.9} 660 Z`, cor); if (e > 60) T.reticula(ax, -20, l * 0.5, 640, 'tinta', (u) => u * 0.6, { passo: 10, a: 0.6 }); }
    for (let i = 0; i < 24; i++) { const mx = i * 72 - 20, h = T.entre(20, 70); T.caminho(`M${mx - 60} 660 C${mx - 50} ${640 - h} ${mx + 50} ${640 - h} ${mx + 70} 660 Z`, 'perto'); }
    piso(T, 646, T.mistura('chao', 'viva2', 0.22), x, w);
    for (let i = 0; i < 9; i++) pegada(T, 90 + i * 122, 790 + (i % 2) * 36, 54);
    // Toco com tomada; o cabo sai por trás do carro.
    T.caminho('M18 730 C36 700 40 640 36 560 L30 500 L56 516 L74 488 L98 512 L122 492 L118 566 C116 640 122 700 142 730 Z', T.mistura(0x7a4a2a, 'tinta', 0.25)); T.ret(50, 560, 56, 66, 'papel'); T.caminho('M82 566 L62 598 H76 L70 620 L94 586 H80 Z', 'viva'); T.circ(78, 650, 10, 'viva2');
    T.caminho('M106 612 C170 640 120 740 190 742 C260 744 240 690 300 690', 'viva', { traco: 8 });
  },
  // Estrada à beira do nada, com o vento desenhado.
  mula(T, x, w) {
    T.astro(880, 330, 96); T.serra(600, 210, 'longe', { n: 6 }); T.serra(630, 120, 'medio', { n: 8 });
    for (const [cx, h] of [[1000, 210], [80, 150], [1240, 170], [1420, 230]]) T.cacto(cx, 648, h);
    T.ret(-20, 626, 1640, 30, 'perto'); for (let i = 0; i < 12; i++) T.ret(i * 150 - 30, 590, 14, 70, 'tinta'); T.ret(-20, 592, 1640, 22, 'papel'); T.ret(-20, 606, 1640, 8, T.mistura('papel', 'tinta', 0.45));
    for (const [vx, vy, l] of [[-20, 372, 170], [-20, 470, 90], [-20, 520, 130], [640, 250, 150], [820, 480, 200]]) T.ret(vx, vy, l, 6, 'papel', 0.8);
    piso(T, 652, 'chao', x, w); for (let i = 0; i < 6; i++) T.forma([[i * 300 - 80, 792], [i * 300 + 120, 792], [i * 300 + 106, 808], [i * 300 - 104, 808]], 'papel', 0.85);
  },
  // A estrada serpenteia pelo campo e brilha: também é cobra.
  boitata(T, x, w) {
    T.serra(330, 130, 'longe', { n: 7 }); T.ret(-20, 326, 1640, 350, 'medio'); T.reticula(0, 326, 1600, 330, 'tinta', (u, v) => 0.06 + v * 0.4, { passo: 11 });
    // Do horizonte para cá a pista alarga, como o corpo da cobra.
    T.caminho('M760 326 C700 332 560 334 566 348 C574 364 840 352 836 380 C832 414 240 384 232 436 C226 492 700 470 1010 520 C1160 546 1230 600 1260 670 H900 C880 600 780 566 620 552 C400 534 110 520 118 438 C126 366 740 396 744 378 C746 366 520 372 520 350 C520 332 690 330 740 326 Z', 'tinta');
    for (const [cc, a] of [['viva', 11], ['luz', 4.5]]) T.caminho('M752 326 C696 332 540 332 543 349 C547 368 792 360 790 380 C786 404 182 372 176 438 C172 508 560 498 815 534 C970 556 1050 600 1080 670', cc, { traco: a });
    for (let i = 0; i < 70; i++) { const px = T.entre(-10, 1600), h = T.entre(26, 60); T.caminho(`M${px - 9} 664 Q${px - 4} ${664 - h * 0.6} ${px + T.entre(-16, 16)} ${664 - h} Q${px + 5} ${664 - h * 0.5} ${px + 9} 664 Z`, 'perto'); }
    piso(T, 656, 'chao', x, w); T.reticula(x + 60, 690, w - 120, 60, 'viva', (u, v) => 1.1 - Math.hypot((u - 0.5) * 2, (v - 0.5) * 2), { passo: 9 });
    // O olho ilumina a estrada.
    const f = new Path2D(`M${x + w - 50} 614 L1620 560 V740 L${x + w - 50} 634 Z`); T.reticula(x + w - 50, 560, 700, 180, 'luz', (u) => 0.42 * (1 - u * 0.8), { passo: 10, dentro: f });
    T.ret(-20, 800, 1640, 8, 'papel', 0.8); T.ret(-20, 816, 1640, 8, 'papel', 0.8);
  },
};
// Pé com os dedos para trás de quem anda.
function pegada(T, x, y, h) { T.caminho(`M${x + h * 0.6} ${y} q0 ${-h * 0.28} ${-h * 0.5} ${-h * 0.24} q${-h * 0.5} ${h * 0.02} ${-h * 0.54} ${h * 0.24} q${h * 0.02} ${h * 0.26} ${h * 0.5} ${h * 0.2} q${h * 0.54} ${h * 0.06} ${h * 0.54} ${-h * 0.2} Z`, 'tinta'); for (let i = 0; i < 4; i++) T.oval(x - h * (0.6 + 0.04 * (i === 1)), y - h * 0.2 + i * h * 0.13, h * 0.09, h * 0.055, 'tinta'); }
function tufo(T, x, y, h, cor) { for (const [d, q] of [[-0.6, 0.62], [-0.24, 0.95], [0.12, 1], [0.5, 0.7]]) T.caminho(`M${x - h * 0.1} ${y} Q${x + d * h * 0.3} ${y - h * q * 0.7} ${x + d * h} ${y - h * q} Q${x + d * h * 0.5 + h * 0.08} ${y - h * q * 0.4} ${x + h * 0.12} ${y} Z`, cor); }
function seca(T, x, y, h) {
  const { g } = T; g.strokeStyle = T.tom('tinta');
  const galhos = (x0, y0, a, l, e) => { const x1 = x0 + Math.cos(a) * l, y1 = y0 + Math.sin(a) * l; g.lineWidth = e; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2 + T.entre(-0.1, 0.1) * l, (y0 + y1) / 2 + T.entre(-0.1, 0.1) * l, x1, y1); g.stroke(); if (e > 2.4) for (const d of [-0.5, 0.38]) galhos(x1, y1, a + d * T.entre(0.7, 1.3), l * T.entre(0.62, 0.78), e * 0.6); };
  galhos(x, y, -Math.PI / 2 - 0.08, h * 0.38, 24);
}

export function cena(T, id, x, w) { CENAS[id](T, x, w); }

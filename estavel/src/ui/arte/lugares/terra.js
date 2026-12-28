// Terra batida: o muro da padaria, o ginásio do colégio e o terrão, mais a taça da Copa do
// Bairro e a bicicleta da entrega. p.jogo: tem partida rolando (é o desenho do cartaz do
// mural); p.torcida: só a arquibancada cheia, com o meio calmo para os bonecos da cena.
import { bola, trofeu } from './pecas.js';
import { carro } from '../carros.js';

// Cartaz de muro: papel de uma cor, a palavra e uma mancha de desenho.
function lambe(T, palavra, x, y, w, h, giro, cor, letra) {
  const { g } = T; g.save(); g.translate(x + w / 2, y + h / 2); g.rotate(giro);
  T.ret(-w / 2 + 6, -h / 2 + 8, w, h, 'tinta', 0.35); T.ret(-w / 2, -h / 2, w, h, cor); T.meio(palavra, -w * 0.42, -h * 0.4, w * 0.84, h * 0.28, letra);
  T.reticula(-w * 0.42, -h * 0.02, w * 0.84, h * 0.32, letra, (u, v) => 0.75 * Math.max(0, 1 - Math.hypot((u - 0.5) * 2, (v - 0.5) * 2)), { passo: 9 }); T.ret(-w * 0.42, h * 0.38, w * 0.5, h * 0.05, letra);
  g.restore();
}
// Poeira: retícula de papel que some para a borda.
const poeira = (T, x, y, w, h, q = 0.85) => T.reticula(x, y, w, h, 'papel', (u, v) => q * Math.max(0, 1 - Math.hypot((u - 0.5) * 2, (v - 0.55) * 2)), { passo: 13 });

// Figura que tem de caber inteira: em cartaz deitado, encolhe em volta de x, com o pé na beira
// de baixo. Devolve quanto encolheu.
function inteiro(T, x, altura) {
  const e = Math.min(1, (T.meia * 2) / altura); T.g.translate(x, 450 + T.meia); T.g.scale(e, e); T.g.translate(-x, -900);
  return e;
}

export const TERRA = {
  // A esquina da padaria: de um lado o balcão e o telefone de parede, do outro o muro onde é
  // proibido colar cartaz. p.festa: véspera de final, com a taça na vitrine.
  padaria(T, c, p) {
    const parede = T.mistura('papel', 'longe', T.escuro ? 0.62 : 0.28), muro = T.mistura('papel', 'longe', T.escuro ? 0.7 : 0.45), rua = T.mistura('chao', 'tinta', 0.35);
    T.astro(806, 236, 50); T.serra(500, 150, 'longe', { n: 6 }); T.morro(380, 1240, 560, 250, { cor: 'medio', acesas: T.escuro ? 0.5 : 0.08, fileiras: 6, perfil: (u) => 0.5 + 0.4 * Math.sin(u * 5 + 0.8) ** 2 });
    for (const [x, w, h, t] of [[430, 150, 118, 'viva2'], [600, 130, 96, 'viva'], [750, 160, 126, 'tinta'], [930, 140, 104, 'viva2'], [1080, 130, 122, 'viva']]) T.casinha(x, 608, w, h, T.mistura('papel', 'longe', 0.6), { telhado: t });
    T.ret(-10, 604, 1620, 40, T.mistura('papel', 'longe', 0.6)); T.ret(-10, 640, 1620, 14, 'papel'); T.ret(-10, 654, 1620, 260, rua); T.reticula(0, 654, 1600, 250, 'tinta', (u, v) => 0.12 + v * 0.3, { passo: 13 });
    // A padaria: vitrine, porta e toldo.
    T.ret(-10, 120, 436, 494, parede); T.sombreado(250, 120, 176, 494, 0.3); T.ret(-10, 104, 446, 26, 'viva'); T.placa('PADARIA', 20, 150, 372, 86, 'viva');
    T.ret(24, 330, 220, 190, 'tinta'); T.ret(34, 340, 200, 170, T.escuro ? 'luz' : T.mistura('luz', 'longe', 0.35));
    for (let j = 0; j < 2; j++) { T.ret(34, 420 + j * 80, 200, 9, 'tinta'); for (let i = 0; i < 5; i++) if (!(p.festa && j === 0 && i > 0 && i < 4)) T.oval(56 + i * 39, 410 + j * 80, 17, 10, T.mistura('viva', 'luz', 0.45)); }
    if (p.festa) trofeu(T, 134, 420, 78, T.mistura('luz', 'viva', 0.25));
    T.ret(272, 330, 118, 284, 'tinta'); T.ret(282, 340, 98, 274, T.escuro ? 'luz' : T.mistura('longe', 'tinta', 0.55)); for (let i = 0; i < 6; i++) T.ret(282 + i * 17, 340, 6, 150, i % 2 ? 'viva' : 'viva2', 0.85); // cortina de fita
    T.toldo(4, 262, 412, 72);
    // O telefone de parede, com o fio que chega à calçada.
    T.ret(402, 386, 54, 92, 'tinta'); T.ret(409, 393, 40, 36, 'viva'); for (let i = 0; i < 6; i++) T.circ(417 + (i % 3) * 12, 442 + Math.floor(i / 3) * 13, 4, 'papel');
    T.caminho('M398 392 q-16 20 0 72', 'tinta', { traco: 13 }); T.caminho('M430 478 q-8 70 26 96 q38 26 60 -6 q18 -26 34 0', 'tinta', { traco: 4 });
    // O muro do mural.
    T.ret(1180, 262, 440, 346, muro); T.ret(1168, 246, 452, 24, T.mistura(muro, 'tinta', 0.35)); T.sombreado(1180, 270, 440, 338, 0.22, 'baixo', { passo: 12 }); T.meio('PROIBIDO COLAR CARTAZ', 1204, 286, 372, 34, 'viva');
    lambe(T, 'FUTSAL', 1200, 338, 118, 150, -0.03, 'viva2', 'papel'); lambe(T, 'VÁRZEA', 1330, 330, 124, 158, 0.03, 'viva', 'papel'); lambe(T, 'COPA', 1466, 340, 108, 148, -0.02, 'luz', 'tinta'); lambe(T, 'BICO', 1236, 502, 108, 90, 0.04, 'papel', 'tinta'); lambe(T, 'TREINO', 1370, 504, 126, 88, -0.03, T.mistura('longe', 'papel', 0.3), 'tinta');
    const a = T.poste(1152, 652, 560), b = [0, 1, 2, 3, 4].map((i) => [-60 + i * 8, 60 + i * 20]); T.fiacao(b, a, 30); T.fiacao(a, b.map(([x, y]) => [x + 1760, y - 10]), 14);
    if (p.festa) { for (const [y, q] of [[96, 60], [168, 74]]) { T.bandeirolas(420, y, 1156, y + 24, q, { t: 30 }); } T.lampadas(420, 262, 1150, 250, 46, { t: 9 }); }
    if (!T.escuro) bola(T, 1108, 662, 25);
  },

  // O ginásio: tesouras do telhado, refletor, arquibancada, taco no chão e a trave de futsal.
  ginasio(T, c, p) {
    const cheio = p.jogo || p.torcida;
    T.ret(-10, -10, 1620, 920, T.mistura('medio', 'tinta', 0.25)); T.reticula(0, 0, 1600, 560, 'tinta', (u, v) => 0.5 - v * 0.42, { passo: 12 });
    for (let i = 0; i < 6; i++) { const x = -120 + i * 330; T.risco([[x, 190], [x + 165, 60], [x + 330, 190], [x, 190]], 'tinta', 12); T.risco([[x + 165, 60], [x + 165, 190]], 'tinta', 7); }
    for (const x of [470, 800, 1130]) { T.facho(x, 214, 300, 480, 'luz', cheio ? 0.5 : 0.34, 11); T.ret(x - 62, 190, 124, 26, 'tinta'); T.ret(x - 50, 212, 100, 12, 'luz'); }
    for (let i = 0; i < 4; i++) T.ret(-10, 430 + i * 34, 1620, 24, i % 2 ? 'medio' : T.mistura('medio', 'longe', 0.4));
    for (let i = 0; i < 26; i++) if (cheio || i % 3 === 0) T.figura(30 + i * 62, 462 + (i % 3) * 34, 62, 'para', { cor: i % 5 ? 'tinta' : 'papel' });
    T.forma([[-10, 566], [1610, 566], [1610, 910], [-10, 910]], T.mistura('longe', 'luz', 0.42)); T.reticula(0, 566, 1600, 340, 'viva', (u, v) => 0.1 + v * 0.3, { passo: 12 });
    for (let x = -900; x < 2600; x += 130) T.risco([[800 + (x - 800) * 0.42, 566], [x, 910]], T.mistura('longe', 'tinta', 0.3), 3, 0.6);
    T.risco([[-10, 640], [1610, 640]], 'papel', 9); T.caminho('M560 640 a240 74 0 0 0 480 0', 'papel', { traco: 9 });
    if (p.jogo) {
      T.trave(1120, 652, 300, 200, { cor: 'papel', esp: 15 }); T.risco([[1120, 652], [1120, 452], [1420, 452], [1420, 652]], 'viva', 6);
      T.figura(420, 836, 330, 'corre'); T.figura(830, 800, 300, 'chuta', { lado: 1 }); T.figura(1240, 660, 190, 'para', { cor: 'viva2' }); bola(T, 1010, 760, 40);
    } else { // o placar de pano e a trave no canto
      T.ret(70, 236, 300, 150, 'papel'); T.ret(70, 236, 300, 34, 'viva'); T.meio('COLÉGIO DO BAIRRO', 90, 242, 260, 20, 'papel'); T.escrito('0 X 0', 100, 284, 240, 86, 'tinta'); for (const x of [94, 346]) T.risco([[x, 190], [x, 236]], 'tinta', 4);
      T.trave(1216, 676, 340, 224, { cor: 'papel', esp: 16 }); T.risco([[1216, 676], [1216, 452], [1556, 452], [1556, 676]], 'viva', 6); bola(T, 1190, 712, 24);
    }
  },

  // Domingo no terrão: a torcida em cima da corda, a trave torta e a poeira do lance.
  terrao(T, c, p) {
    const terra = T.mistura('chao', 'longe', 0.75);
    T.astro(330, 190, 74); T.serra(480, 190, 'longe', { n: 6 }); T.morro(500, 1700, 520, 260, { cor: 'medio', acesas: 0.08, fileiras: 5, perfil: (u) => 0.15 + u * 0.85 });
    T.forma([[-10, 500], [1610, 492], [1610, 910], [-10, 910]], terra); T.reticula(0, 500, 1600, 400, 'tinta', (u, v) => 0.05 + v * 0.26, { passo: 13 });
    for (const x of [60, 560, 1060, 1560]) T.risco([[x, 560], [x, 330]], 'tinta', 9);
    for (const x of [60, 560, 1060]) T.bandeirolas(x, 334, x + 500, 334, 40, { t: 32 });
    if (p.jogo || p.torcida) {
      for (let i = 0; i < 30; i++) T.figura(16 + i * 54, 560 + (i % 3) * 5, 118 + (i % 4) * 9, 'para', { cor: i % 6 === 2 ? 'papel' : i % 7 === 4 ? 'viva' : 'tinta' });
      for (const [x, cor] of [[214, 'viva'], [742, 'viva2'], [1330, 'papel']]) { T.risco([[x, 560], [x, 420]], 'tinta', 6); T.caminho(`M${x - 96} 432 Q${x} 330 ${x + 96} 432 Z`, cor); }
    } else { for (const [x, cor] of [[196, 'viva'], [1420, 'viva2']]) { T.risco([[x, 566], [x, 420]], 'tinta', 6); T.caminho(`M${x - 96} 432 Q${x} 330 ${x + 96} 432 Z`, cor); T.ret(x - 46, 540, 40, 30, 'papel'); T.ret(x + 14, 532, 34, 38, 'tinta'); } }
    T.risco([[-10, 520], [1610, 512]], 'papel', 5); T.risco([[-10, 596], [1610, 588]], 'papel', 9, 0.8);
    if (p.jogo) {
      T.trave(1090, 742, 420, 268, { torta: -34, esp: 17 }); T.figura(1300, 752, 230, 'corre', { cor: 'viva2', lado: -1 }); poeira(T, 300, 740, 620, 150); poeira(T, 760, 760, 420, 110);
      T.figura(400, 862, 380, 'corre'); T.figura(700, 838, 370, 'chuta', { cor: 'viva' }); T.figura(170, 800, 270, 'corre', { cor: 'viva' }); bola(T, 930, 640, 42);
    } else { // a trave torta no canto, o balde de cal e a bola esquecida
      T.trave(1176, 716, 400, 268, { torta: -34, esp: 17 }); T.forma([[250, 640], [322, 640], [312, 716], [260, 716]], 'papel'); T.caminho('M252 642 q34 -56 68 0', 'tinta', { traco: 5 }); T.risco([[340, 712], [430, 706]], 'papel', 9, 0.8); bola(T, 1128, 716, 27); poeira(T, 60, 640, 300, 80, 0.4);
    }
  },

  // A taça da Copa do Bairro, maior que quem carrega.
  taca(T) {
    T.morro(-60, 1660, 900, 300, { cor: 'medio', fileiras: 4, acesas: 0.1, perfil: () => 0.8 });
    T.bandeirolas(-40, 90, 820, 40, 90, { t: 44, n: 13 }); T.bandeirolas(780, 40, 1660, 110, 90, { t: 44, n: 13 });
    T.g.save(); inteiro(T, 800, 760);
    T.reticula(300, 60, 1000, 840, 'luz', (u, v) => Math.max(0, 0.9 - Math.hypot(u - 0.5, v - 0.5) * 1.9), { passo: 15 });
    for (const l of [-1, 1]) T.caminho(`M${800 + l * 176} 236 q${l * 190} -30 ${l * 150} 130 q${l * -34} 120 ${l * -196} 134`, 'luz', { traco: 34 });
    const copo = T.caminho('M604 176 H996 Q1000 520 858 590 Q850 640 872 690 H728 Q750 640 742 590 Q600 520 604 176 Z', 'luz'); T.ret(588, 156, 424, 30, 'luz');
    T.reticula(800, 176, 210, 520, 'viva', (u, v) => u * 0.8 - 0.1, { passo: 13, dentro: copo }); T.risco([[650, 220], [664, 420]], 'papel', 16, 0.9); bola(T, 800, 356, 92);
    T.forma([[700, 690], [900, 690], [930, 760], [670, 760]], 'viva'); T.ret(640, 756, 320, 100, 'tinta'); T.placa('COPA DO BAIRRO', 668, 776, 264, 60, 'papel', 'tinta');
    for (const [x, h] of [[300, 250], [470, 300], [1130, 300], [1300, 250]]) T.figura(x, 890, h, x === 470 ? 'corre' : 'para');
    T.g.restore();
  },

  // A bicicleta da entrega, com o caixote na garupa.
  entrega(T) {
    T.serra(560, 170, 'longe', { n: 6 }); if (T.meia > 300) T.morro(-40, 1660, 600, 200, { cor: 'longe', acesas: 0, fileiras: 3 }); // em cartaz deitado as casas escondem a bicicleta
    T.g.save(); const L = 900 / inteiro(T, 800, 560); // o chão vai de beira a beira, por mais que a cena encolha
    T.forma([[800 - L, 652], [800 + L, 610], [800 + L, 910], [800 - L, 910]], 'chao'); T.reticula(800 - L, 620, L * 2, 290, 'tinta', (u, v) => 0.1 + v * 0.3, { passo: 13 });
    T.g.translate(410, 840); carro(T, 'magrela', 0x1f6fd0, 0x1d2025); T.g.restore();
  },

  // O muro de perto: o fundo da tela do mural.
  muro(T) {
    const muro = T.mistura('papel', 'longe', 0.36);
    T.ret(-10, -10, 1620, 890, muro);
    for (const [x, y, w, h] of [[250, 330, 260, 90], [1080, 560, 300, 120], [640, 720, 230, 60]]) T.oval(x, y, w, h, T.mistura(muro, 'papel', 0.35), 0.7);
    T.reticula(0, 0, 1600, 880, T.mistura(muro, 'tinta', 0.24), (u, v) => 0.04 + v * 0.3, { passo: 13 });
    for (const [x, y, r] of [[262, 540, 26], [1330, 500, 28], [1370, 300, 24], [560, 470, 26], [980, 452, 24]]) { T.circ(x, y, r, 'tinta', 0.26); T.g.save(); T.g.globalAlpha = 0.4; bola(T, x, y, r * 0.8, muro); T.g.restore(); }
    T.ret(-10, 868, 1620, 50, T.mistura('chao', 'tinta', 0.3));
  },
};

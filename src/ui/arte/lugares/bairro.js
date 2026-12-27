// O Bairro Novo: a casa da mãe, o campinho, a rua, a laje e a oficina.
import { bilhete, bola, cachorro, cadeira, camisa, costura, galo, maquina, parede, pendente, quadro, trofeu, vaso } from './pecas.js';

export const BAIRRO = {
  // O quartinho dos fundos: janela para os telhados e a máquina de costura da mãe.
  quarto(T) {
    const { g } = T, cor = T.mistura('medio', 'longe', 0.35), sombra = T.mistura(cor, 'tinta', 0.42);
    T.ret(-10, -10, 1620, 920, cor);
    T.reticula(0, 0, 1600, 640, sombra, (u, v) => Math.max(0, 0.75 - Math.hypot((u - 0.24) * 1.2, v - 0.42) * 1.15 + u * 0.5) * 0.85, { passo: 11 });
    T.ret(-10, 640, 1620, 270, sombra);                       // chão
    for (let x = -60; x < 1660; x += 150) T.risco([[x + (x - 800) * 0.02, 640], [x + (x - 800) * 0.5, 910]], T.mistura(sombra, 'tinta', 0.4), 3);
    // Janela: o céu de verdade aparece pelo buraco.
    g.clearRect(150, 120, 420, 330);
    g.save(); g.beginPath(); g.rect(150, 120, 420, 330); g.clip();
    T.astro(455, 372, 46);
    T.ret(140, 398, 440, 60, 'perto');
    for (const [x, w, h] of [[132, 120, 62], [246, 96, 90], [352, 132, 54], [478, 110, 78]]) T.casinha(x, 450, w, h, 'perto', { telhado: 'tinta', porta: false });
    galo(T, 296, 352, 44);
    g.restore();
    const madeira = T.mistura('papel', 'longe', 0.35);
    for (const [x, y, w, h] of [[134, 104, 452, 18], [134, 448, 452, 22], [134, 104, 18, 362], [568, 104, 18, 362], [352, 112, 12, 345], [140, 276, 440, 10]]) T.ret(x, y, w, h, madeira);
    // Cortina de retalho, puxada para o lado.
    for (let i = 0; i < 5; i++) T.caminho(`M${98 + i * 22} 92 q14 180 ${-6 - i * 3} 396 h24 q${10 + i * 3} -200 0 -396 Z`, i % 2 ? 'viva' : 'papel');
    T.risco([[70, 92], [640, 92]], 'tinta', 6);
    // Parede: flâmula do bairro, prateleira com troféu de plástico.
    T.forma([[660, 150], [830, 172], [660, 226]], 'viva'); T.escrito('BNFC', 672, 172, 92, 30);
    T.ret(664, 330, 190, 10, 'tinta');
    trofeu(T, 696, 330, 58, 'luz'); trofeu(T, 752, 330, 42, 'viva2'); T.circ(818, 310, 20, 'papel'); T.circ(818, 310, 6, 'tinta');
    // Cama com cobertor listrado.
    T.ret(-10, 560, 470, 90, 'papel'); T.caminho('M-10 548 q120 -34 236 -4 q120 24 236 2 v84 h-472 Z', 'viva2');
    for (let i = 0; i < 6; i++) T.caminho(`M${20 + i * 78} 540 q10 50 -4 90`, 'papel', { traco: 9 });
    // Porta aberta para o corredor aceso: é onde a mãe para.
    T.ret(1312, 96, 236, 560, 'tinta'); T.ret(1330, 114, 200, 542, 'luz');
    T.reticula(1330, 114, 200, 542, 'viva', (u, v) => u * 0.5 + v * 0.16, { passo: 9 });
    T.forma([[1330, 656], [1530, 656], [1420, 910], [1120, 910]], 'luz', 0.3);
    costura(T, 930, 566, 300);
  },

  // O portão do campinho, antes de o bairro acordar.
  portao(T) {
    const { g } = T;
    T.astro(1180, 420, 58);
    T.serra(560, 170, 'longe', { n: 7 });
    T.morro(-60, 760, 590, 330, { cor: 'medio', acesas: 0.42, perfil: (u) => (1 - u) ** 0.8 * 0.95 + 0.05 });
    T.morro(1250, 1680, 575, 190, { cor: 'medio', acesas: 0.35, perfil: (u) => u ** 0.7, fileiras: 5 });
    // Campo de terra, com a trave sem rede e a marca da área já apagada.
    T.forma([[-10, 560], [1610, 548], [1610, 910], [-10, 910]], 'chao');
    T.reticula(0, 556, 1600, 344, 'tinta', (u, v) => 0.1 + v * 0.34, { passo: 13 });
    T.risco([[760, 596], [1340, 592]], 'papel', 5, 0.7); T.risco([[760, 596], [690, 660]], 'papel', 5, 0.5); T.risco([[1340, 592], [1420, 652]], 'papel', 5, 0.5);
    for (const [x, y] of [[930, 594], [1180, 591]]) T.ret(x - 5, y - 122, 10, 122, 'papel'); T.ret(925, 470, 260, 10, 'papel');
    const refletor = T.poste(560, 600, 400), casa = T.poste(1500, 590, 330);
    T.ret(520, 196, 80, 34, 'tinta'); for (let i = 0; i < 4; i++) T.circ(533 + i * 18, 213, 6, 'luz');
    T.fiacao(refletor, casa, 34);
    // Alambrado: tela de arame, estacas e a placa pintada à mão.
    const y0 = 380, y1 = 700, tela = new Path2D(); tela.rect(-10, y0, 480, y1 - y0); tela.rect(1130, y0, 490, y1 - y0);
    g.save(); g.clip(tela); g.strokeStyle = T.tom('tinta', 0.62); g.lineWidth = 2; g.beginPath();
    for (let x = -400; x < 2000; x += 27) { g.moveTo(x, y0); g.lineTo(x + 320, y1); g.moveTo(x + 320, y0); g.lineTo(x, y1); }
    g.stroke(); g.restore();
    for (const x of [30, 250, 470, 1130, 1350, 1570]) T.ret(x - 8, y0 - 26, 16, y1 - y0 + 40, 'tinta');
    T.risco([[-10, y0], [470, y0]], 'tinta', 6); T.risco([[1130, y0], [1610, y0]], 'tinta', 6);
    T.placa(['CAMPO DO', 'BAIRRO NOVO'], 62, 418, 372, 168, 'viva');
    for (const [x, y] of [[80, 436], [416, 436], [80, 568], [416, 568]]) T.circ(x, y, 5, 'tinta');
    // Folha do portão aberta, com a corrente e o cadeado pendurados.
    T.ret(470, 344, 14, 372, 'tinta'); T.ret(1116, 344, 14, 372, 'tinta');
    T.forma([[1116, 356], [1010, 332], [1010, 742], [1116, 712]], 'tinta', 0.22);
    g.strokeStyle = T.tom('tinta'); g.lineWidth = 9; g.strokeRect(1010, 340, 104, 386); T.risco([[1010, 726], [1114, 340]], 'tinta', 5);
    T.fio(1118, 520, 1150, 560, 26, 'papel', 5); T.ret(1140, 566, 30, 27, 'luz'); T.caminho('M1147 567 v-9 a8 8 0 0 1 16 0 v9', 'luz', { traco: 5 });
  },

  // O campo de terra por dentro. p.placa: a prefeitura já esteve aqui.
  campinho(T, c, p) {
    const terra = T.mistura('chao', 'longe', 0.8), folha = T.mistura(T.mato, 'tinta', 0.45);
    T.astro(1010, 236, 52); T.serra(570, 190, 'longe', { n: 5 });
    T.morro(420, 1700, 575, 210, { cor: 'medio', acesas: T.escuro ? 0.5 : 0.1, perfil: (u) => 0.12 + u ** 1.3 * 0.88, fileiras: 5 });
    for (const [x, w, h, t] of [[-30, 170, 120, 'viva'], [150, 130, 96, 'viva2'], [300, 150, 112, 'viva'], [1090, 140, 100, 'tinta'], [1250, 170, 128, 'viva'], [1440, 190, 104, 'viva2']]) T.casinha(x, 584, w, h, T.mistura('papel', 'longe', 0.5), { telhado: t });
    T.ret(450, 536, 640, 48, T.mistura('papel', 'longe', 0.75)); T.ret(446, 530, 648, 10, 'tinta');
    T.forma([[-10, 580], [1610, 574], [1610, 910], [-10, 910]], terra);
    T.reticula(0, 580, 1600, 320, 'tinta', (u, v) => Math.max(0, Math.abs(u - 0.52) * 0.55 + v * 0.22 - 0.06), { passo: 13 });
    T.risco([[1080, 618], [1610, 612]], 'papel', 5, 0.6); T.risco([[1080, 618], [960, 700]], 'papel', 5, 0.45);
    // Pelada ao longe, com a poeira que ela levanta.
    T.reticula(690, 570, 240, 46, 'papel', (u, v) => 0.55 * (1 - Math.hypot((u - 0.5) * 2, (v - 0.6) * 2)), { passo: 7 });
    T.figura(724, 612, 70, 'corre'); T.figura(786, 606, 64, 'corre', { lado: 1 }); T.figura(884, 616, 72, 'chuta', { lado: -1 }); T.circ(838, 610, 6, 'papel');
    // Trave torta, com o que sobrou da rede e o dono da pequena área.
    T.trave(1200, 640, 330, 250, { torta: -26, esp: 14, rede: false });
    const { g } = T; g.strokeStyle = T.tom('papel', 0.6); g.lineWidth = 2.5; g.beginPath();
    for (let i = 0; i < 7; i++) { g.moveTo(1186 + i * 17, 392); g.quadraticCurveTo(1200 + i * 12, 470, 1206 + i * 6, 560 - i * 26); } for (let j = 0; j < 4; j++) { g.moveTo(1184, 424 + j * 34); g.quadraticCurveTo(1220, 440 + j * 34, 1262 - j * 18, 418 + j * 30); } g.stroke();
    cachorro(T, 1316, 648, 122, 'papel', 'viva');
    // Mangueira: copa em círculos, sombra em retícula e a safra.
    T.oval(222, 660, 250, 30, T.mistura(terra, 'tinta', 0.5));
    T.caminho('M168 660 q26 -150 -10 -330 h84 q-18 190 40 330 q-56 -20 -114 0 Z', 'tinta'); T.caminho('M212 400 q70 -60 118 -130', 'tinta', { traco: 24 }); T.caminho('M190 400 q-60 -50 -100 -130', 'tinta', { traco: 24 });
    const copa = new Path2D(); for (const [x, y, r] of [[40, 210, 120], [170, 130, 140], [310, 170, 128], [400, 256, 92], [230, 260, 120], [90, 290, 96], [-20, 110, 110]]) { copa.moveTo(x + r, y); copa.arc(x, y, r, 0, 7); }
    T.caminho(copa, folha); T.reticula(-140, -20, 640, 420, 'tinta', (u, v) => Math.max(0, v * 0.7 + u * 0.25 - 0.18), { passo: 12, dentro: copa });
    for (const [x, y] of [[70, 268], [150, 214], [204, 330], [286, 268], [352, 190], [414, 296], [116, 128], [252, 118]]) { T.risco([[x, y - 26], [x, y]], 'tinta', 2.5); T.caminho(`M${x} ${y - 6} q17 6 11 24 q-8 16 -20 6 q-10 -18 9 -30 Z`, T.r() < 0.6 ? T.flor : T.mistura(T.flor, 'luz', 0.45)); }
    if (p.placa) {
      for (const x of [96, 398]) T.ret(x, 402, 16, 270, 'tinta');
      T.ret(48, 412, 416, 196, 'papel'); T.ret(48, 412, 416, 40, 'viva'); T.meio('PREFEITURA MUNICIPAL', 80, 421, 352, 22, 'papel');
      T.escrito(['FUTURO', 'ESTACIONAMENTO'], 72, 466, 368, 98, 'tinta'); T.meio('PREVISÃO: JÁ JÁ', 150, 576, 212, 20, 'viva');
    } else {                                                   // balanço de pneu no galho
      T.risco([[330, 334], [330, 516]], 'papel', 5); g.strokeStyle = T.tom('tinta'); g.lineWidth = 22; g.beginPath(); g.ellipse(330, 556, 40, 44, 0, 0, 7); g.stroke();
    }
  },

  // A rua do Bairro Novo: a proibição e o que a rua acha dela.
  rua(T) {
    T.astro(700, 190, 44); T.morro(-40, 1640, 470, 210, { cor: T.mistura('medio', 'longe', 0.4), acesas: T.escuro ? 0.4 : 0.08, fileiras: 4, perfil: (u) => 0.45 + 0.5 * Math.sin(u * 7 + 1) ** 2 });
    // Casas geminadas: platibanda, porta e janela de cada uma. As do meio são mais quietas.
    const calmo = T.mistura('medio', 'longe', 0.5);
    [[-30, 206, 330, 'viva', 'papel'], [176, 214, 292, 'papel', 'viva2'], [390, 210, 316, T.mistura('viva2', 'tinta', 0.15), 'papel'], [600, 226, 286, calmo, 'papel'], [826, 214, 310, T.mistura(calmo, 'tinta', 0.2), 'papel']].forEach(([x, w, h, cor, enfeite], i) => {
      const y = 604, t = y - h; T.ret(x, t, w, h, cor); T.ret(x - 4, t - 14, w + 8, 20, i > 2 ? T.mistura(cor, 'tinta', 0.25) : enfeite);
      if (i % 2) T.forma([[x + w * 0.2, t - 12], [x + w * 0.5, t - 50], [x + w * 0.8, t - 12]], cor); else for (let k = 0; k < 4; k++) T.ret(x + 14 + k * (w - 28) / 4, t + 20, (w - 28) / 4 - 12, 16, enfeite, i > 2 ? 0.3 : 1);
      T.sombreado(x + w * 0.4, t + 6, w * 0.6, h, 0.34);
      const px = x + w * (i % 2 ? 0.14 : 0.6), jx = x + w * (i % 2 ? 0.52 : 0.14), esc = i > 2 ? 'tinta' : enfeite;
      T.ret(px - 7, y - 172, w * 0.26 + 14, 172, esc); T.ret(px, y - 164, w * 0.26, 164, T.mistura(cor === 'papel' ? 'viva' : cor, 'tinta', 0.55));
      T.ret(jx - 7, y - 172, w * 0.32 + 14, 100, esc); T.ret(jx, y - 164, w * 0.32, 84, T.escuro && i !== 1 ? 'luz' : 'tinta'); T.risco([[jx + w * 0.16, y - 164], [jx + w * 0.16, y - 80]], esc, 5);
    });
    vaso(T, 276, 608, 84);
    // O muro da esquina: tinta oficial, giz por cima, marca de bola em tudo.
    const muro = T.mistura('papel', 'longe', 0.42);
    T.ret(1040, 318, 580, 288, muro); T.ret(1030, 304, 590, 22, T.mistura(muro, 'tinta', 0.35)); T.sombreado(1040, 330, 580, 276, 0.24, 'baixo', { passo: 12 });
    T.meio('PROIBIDO JOGAR BOLA', 1120, 344, 420, 54, 'viva');
    T.trave(1160, 600, 330, 172, { cor: 'tinta', esp: 9, fundo: 0 });
    for (const [x, y, r] of [[1096, 470, 22], [1236, 446, 24], [1318, 500, 21], [1532, 352, 22], [1412, 536, 24], [1546, 440, 23], [1214, 548, 19]]) { T.circ(x, y, r, 'tinta', 0.34); T.g.save(); T.g.globalAlpha = 0.5; bola(T, x + 2, y + 1, r * 0.8, muro); T.g.restore(); }
    for (let i = 0; i < 9; i++) { const x = 1514 + (i % 5) * 11; if (i % 5 === 4) T.risco([[1508, 592 - (i > 4 ? 0 : 36)], [1554, 570 - (i > 4 ? 0 : 36)]], 'tinta', 3); else T.risco([[x, 594 - (i > 4 ? 0 : 36)], [x - 2, 568 - (i > 4 ? 0 : 36)]], 'tinta', 3); }
    // Calçada, meio-fio e asfalto com a amarelinha.
    T.ret(-10, 602, 1620, 34, T.mistura('papel', 'longe', 0.6)); T.ret(-10, 634, 1620, 14, 'papel'); T.ret(-10, 648, 1620, 262, T.mistura('chao', 'tinta', 0.35));
    T.reticula(0, 648, 1600, 252, 'tinta', (u, v) => 0.12 + v * 0.3, { passo: 13 });
    bola(T, 1090, 652, 26);
    // Fios, e o tênis que ninguém foi buscar.
    const a = T.poste(1024, 640, 560), b = [-60, -20, 20, -50, 30].map((d, i) => [d - 40, 150 + i * 22]), d = b.map(([x, y]) => [x + 1720, y - 20]); T.fiacao(b, a, 30); T.fiacao(a, d, 18);
    tenis(T, 800, 186, 1); tenis(T, 822, 214, -1);
  },

  // A laje do Binho: lâmpada, cadeira de plástico e a caixa de som do bairro.
  laje(T) {
    const cimento = T.mistura('medio', 'longe', 0.6), claro = T.mistura(cimento, 'papel', 0.22);
    T.astro(1150, 190, 46, T.escuro ? 'papel' : 'luz', 1.9);
    T.serra(520, 250, 'longe', { n: 4 });
    T.morro(-60, 1660, 560, 330, { cor: 'medio', acesas: T.escuro ? 0.62 : 0.12, fileiras: 8, casa: 54, perfil: (u) => 0.34 + 0.62 * Math.abs(Math.cos(u * 3.3 + 0.25)) ** 1.4 });
    // Caixa-d'água na laje de cima, com a escada encostada.
    T.ret(-10, 392, 300, 160, T.mistura(cimento, 'tinta', 0.3)); T.ret(-10, 382, 312, 16, claro);
    const caixa = T.caminho('M60 382 l-14 -112 h-12 q104 -44 208 0 h-12 l-14 112 Z', 'viva2'); T.sombreado(110, 240, 130, 142, 0.5, 'dir', { passo: 8, dentro: caixa }); T.ret(34, 266, 208, 10, T.mistura('viva2', 'tinta', 0.4));
    for (const x of [296, 344]) T.risco([[x, 372], [x + 26, 606]], 'papel', 7); for (let i = 0; i < 6; i++) T.risco([[299 + i * 4, 400 + i * 36], [347 + i * 4, 400 + i * 36]], 'papel', 6);
    // Mureta e laje.
    T.ret(-10, 536, 1620, 76, cimento); T.ret(-10, 526, 1620, 16, claro); T.sombreado(-10, 542, 1620, 70, 0.4, 'baixo', { passo: 10 });
    for (let x = 90; x < 1600; x += 190) T.risco([[x, 536], [x, 500], [x + 4, 482]], 'tinta', 3);
    T.piso(610, T.mistura(cimento, 'tinta', 0.35), { passo: 320, fy: 380 });
    if (T.escuro) T.reticula(200, 604, 1200, 300, 'luz', (u, v) => 0.26 * Math.max(0, 1 - Math.hypot((u - 0.5) * 2, (v - 0.35) * 1.8)), { passo: 12 });
    // Som: duas caixas e o aviso do dono.
    som(T, 1296, 660, 190, 176); som(T, 1310, 484, 164, 150); bilhete(T, ['NÃO MEXER.', 'ASS.: BINHO'], 1326, 432, 136, 50, { torto: 0.04, fita: 'viva2' });
    T.fio(1486, 640, 1620, 560, 40, 'tinta', 5);
    cadeira(T, 120, 684, 176, 'papel'); cadeira(T, 1210, 676, 160, 'viva', -1); cadeira(T, 384, 672, 150, 'viva');
    // Dois mastros e o cordão de lâmpadas atravessando a laje.
    for (const [x, y] of [[96, 560], [1536, 560]]) T.ret(x - 5, 92, 10, y - 92, 'tinta');
    T.lampadas(96, 100, 830, 96, 44); T.lampadas(830, 96, 1536, 100, 44); T.lampadas(-40, 210, 96, 104, 6, { n: 2 }); T.lampadas(1536, 104, 1660, 190, 6, { n: 2 }); T.ret(825, 60, 10, 476, 'tinta', 0.55);
  },

  // A sala da mãe. A moldura vazia tem dono: o diploma. p.goteira: balde e pingo.
  sala(T, c, p) {
    const { g } = T, papel = parede(T, 0.4), faixa = T.mistura(papel, 'viva', 0.28), madeira = T.mistura('longe', 'tinta', 0.62);
    T.ret(-10, -10, 1620, 700, papel); for (let x = 20; x < 1600; x += 92) T.ret(x, -10, 30, 660, faixa, 0.5);
    T.reticula(0, 0, 1600, 640, 'tinta', (u, v) => 0.34 * Math.max(0, Math.hypot((u - 0.5) * 1.5, (v - 0.55) * 0.9) - 0.32), { passo: 12 });
    T.piso(640, madeira, { passo: 170 }); T.ret(-10, 622, 1620, 20, 'papel');
    pendente(T, 1056, 84, 96, { cor: 'viva2', abre: 330, desce: 550 });
    // Tapete de retalho, quieto no meio.
    g.fillStyle = T.tom(T.mistura('viva2', 'tinta', 0.35)); g.beginPath(); g.ellipse(800, 720, 420, 56, 0, 0, 7); g.fill(); g.strokeStyle = T.tom('papel', 0.5); g.lineWidth = 6; for (const q of [0.88, 0.66]) { g.beginPath(); g.ellipse(800, 720, 420 * q, 56 * q, 0, 0, 7); g.stroke(); }
    // Retratos: o filho aos seis, com a camisa do irmão mais velho de alguém.
    quadro(T, 106, 142, 176, 220, { moldura: 'viva', pinta: (w, h) => { T.ret(0, 0, w, h, T.mistura('viva2', 'papel', 0.5)); camisa(T, w / 2, h * 0.5, 120, 'luz', { numero: 10, detalhe: 'viva', cabide: false, sombra: 0 }); T.circ(w / 2, h * 0.36, 30, T.mistura('longe', 'tinta', 0.35)); T.caminho(`M${w / 2 - 31} ${h * 0.35} q4 -40 34 -34 q32 0 28 36 q-26 -20 -62 -2 Z`, 'tinta'); } });
    quadro(T, 318, 190, 108, 132, { moldura: 'tinta', torto: 0.03, pinta: (w, h) => { T.ret(0, 0, w, h, 'viva2'); T.circ(w * 0.5, h * 0.42, 20, 'papel'); T.caminho(`M${w * 0.14} ${h} q${w * 0.36} ${-h * 0.62} ${w * 0.72} 0 Z`, 'papel'); } });
    quadro(T, 656, 116, 200, 150, { moldura: T.escuro ? 'luz' : 'viva2', esp: 15, fundo: T.mistura(papel, 'tinta', 0.18), pinta: (w, h) => bilhete(T, ['RESERVADO:', 'DIPLOMA'], w * 0.18, h * 0.26, w * 0.64, h * 0.5, { torto: -0.03 }) });
    // Sofá com capa de crochê.
    const sofa = T.caminho('M14 644 v-154 q0 -34 28 -34 v-24 h418 v24 q26 0 26 34 v154 Z', 'viva'); T.sombreado(14, 440, 472, 204, 0.4, 'baixo', { passo: 10, dentro: sofa });
    T.ret(88, 548, 324, 60, T.mistura('viva', 'papel', 0.18)); T.risco([[250, 548], [250, 608]], T.mistura('viva', 'tinta', 0.4), 4); for (const x of [40, 436]) T.ret(x, 638, 18, 22, 'tinta');
    T.forma([[70, 424], [430, 424], [430, 500], [250, 536], [70, 500]], 'papel'); g.fillStyle = T.tom('viva'); g.beginPath(); for (let j = 0; j < 4; j++) for (let i = 0; i < 17; i++) { const x = 86 + i * 20.5, y = 440 + j * 17; if (y < 496 - Math.abs(x - 250) * 0.02) { g.moveTo(x + 5, y); g.arc(x, y, 5, 0, 7); } } g.fill();
    // Televisão de tubo, antena com esponja de aço.
    g.save(); g.translate(34, 0);
    T.ret(1130, 500, 250, 20, 'papel'); for (const x of [1146, 1350]) T.ret(x, 520, 14, 130, 'tinta'); T.ret(1146, 588, 218, 10, 'tinta');
    T.risco([[1250, 340], [1196, 232]], 'tinta', 5); T.risco([[1250, 340], [1330, 216]], 'tinta', 5); T.circ(1331, 214, 15, 'papel');
    T.caminho('M1142 356 q0 -18 18 -18 h196 q18 0 18 18 v130 q0 16 -18 16 h-196 q-18 0 -18 -16 Z', 'tinta'); T.caminho('M1160 366 q70 -10 136 0 q8 56 0 114 q-66 10 -136 0 q-8 -56 0 -114 Z', T.escuro ? 'luz' : 'viva2');
    T.reticula(1156, 360, 146, 126, T.escuro ? 'viva' : 'papel', (u, v) => 0.5 * (1 - v) * u, { passo: 7 }); T.circ(1336, 380, 13, 'papel'); T.circ(1336, 416, 9, 'papel'); for (let i = 0; i < 4; i++) T.ret(1322, 440 + i * 10, 28, 4, 'papel');
    g.restore();
    // Porta do quartinho, com o risco de lápis da altura dele.
    T.ret(1420, 168, 168, 480, 'papel'); T.ret(1436, 184, 136, 464, T.escuro ? 'luz' : 'viva2'); T.sombreado(1436, 184, 136, 464, 0.6, 'dir', { cor: T.escuro ? 'viva' : 'tinta', passo: 9 }); T.forma([[1436, 184], [1492, 206], [1492, 668], [1436, 648]], 'tinta', 0.5); T.circ(1482, 440, 7, 'luz');
    for (let i = 0; i < 6; i++) T.risco([[1424, 560 - i * 34 - i * i * 2], [1433, 560 - i * 34 - i * i * 2]], 'viva', 3);
    if (p.goteira) {
      g.save(); g.translate(28, 0);
      T.reticula(690, -8, 300, 84, 'tinta', (u, v) => 0.95 * (1 - Math.hypot((u - 0.5) * 2, v)), { passo: 7 });
      for (const [y, r] of [[330, 7], [430, 8], [540, 9]]) T.caminho(`M842 ${y - r * 2.4} q${r * 1.5} ${r * 2.2} 0 ${r * 3.2} q${-r * 1.5} ${-r} 0 ${-r * 3.2} Z`, 'papel');
      T.forma([[782, 596], [902, 596], [886, 688], [798, 688]], 'viva2'); T.ret(774, 588, 136, 14, 'papel'); T.sombreado(842, 602, 56, 86, 0.5, 'dir', { passo: 7 }); T.caminho('M786 592 q56 -74 112 0', 'papel', { traco: 5 });
      for (const [dx, dy] of [[-20, -16], [22, -20], [4, -30]]) T.circ(842 + dx, 588 + dy, 4, 'papel');
      g.restore();
    }
  },

  // Dona Nair Uniformes: o prazo é sempre ontem.
  oficina(T) {
    const cor = parede(T, 0.42), barra = T.mistura(cor, 'viva2', 0.55);
    T.ret(-10, -10, 1620, 700, cor); T.ret(-10, 470, 1620, 180, barra); T.ret(-10, 462, 1620, 10, 'papel');
    T.sombreado(0, 0, 1600, 440, 0.34, 'cima', { passo: 12 }); T.piso(640, T.mistura('longe', 'tinta', 0.5), { passo: 210 });
    T.placa('DONA NAIR UNIFORMES', 520, 96, 560, 84, 'viva'); for (const x of [548, 1052]) T.risco([[x, -10], [x, 98]], 'tinta', 4);
    // Rolos de tecido na estante.
    T.ret(36, 176, 400, 14, 'tinta'); T.ret(36, 306, 400, 14, 'tinta'); for (const x of [36, 424]) T.ret(x, 130, 14, 330, 'tinta'); T.ret(36, 446, 400, 14, 'tinta');
    const tec = ['viva', 'papel', 'viva2', 'luz']; for (let j = 0; j < 2; j++) for (let i = 0; i < 6; i++) { const x = 82 + i * 62, y = 276 + j * 140, cor = tec[(i + j * 3) % 4]; T.circ(x, y, 30, cor); T.g.strokeStyle = T.tom('tinta', 0.55); T.g.lineWidth = 3; for (const r of [21, 13]) { T.g.beginPath(); T.g.arc(x, y, r, 0.4, 5.6); T.g.stroke(); } T.circ(x, y, 6, 'tinta'); }
    for (let i = 0; i < 4; i++) T.ret(70 + i * 88, 146 - i % 2 * 10, 70, 30 + i % 2 * 10, tec[(i + 2) % 4]);
    // A encomenda pronta, no arame.
    T.risco([[1140, 214], [1620, 214]], 'tinta', 7); for (const x of [1160, 1580]) T.ret(x - 5, 0, 10, 216, 'tinta');
    ['viva2', 'papel', 'viva2', 'papel'].forEach((cor, i) => camisa(T, 1206 + i * 108, 240, 168, cor, { numero: [7, 10, 9, 41][i], detalhe: cor === 'papel' ? 'viva' : 'papel' }));
    // Uma mesa só, com as máquinas em fila e o uniforme passando de mão em mão.
    T.ret(-10, 566, 1620, 18, 'papel'); T.ret(-10, 584, 1620, 12, T.mistura('papel', 'tinta', 0.4)); for (const x of [60, 420, 800, 1180, 1540]) T.ret(x - 7, 596, 14, 100, 'tinta');
    maquina(T, -10, 566, 270, 'viva'); maquina(T, 214, 566, 270); maquina(T, 1130, 566, 270, 'viva'); maquina(T, 1360, 566, 270);
    for (const [x, cor] of [[58, 'viva2'], [1200, 'viva2'], [1430, 'viva']]) { const pano = T.caminho(`M${x - 46} 562 q40 -16 82 0 l6 6 q-24 44 -26 104 q-30 12 -60 -2 q14 -60 -2 -108 Z`, cor); T.sombreado(x - 46, 584, 88, 100, 0.4, 'baixo', { passo: 8, dentro: pano }); }
    for (let i = 0; i < 5; i++) { T.ret(724 + i * 34, 540, 22, 26, tec[i % 4]); T.ret(721 + i * 34, 536, 28, 6, 'tinta'); T.ret(721 + i * 34, 561, 28, 6, 'tinta'); }
    for (const x of [250, 1340]) pendente(T, x, 78, 100, { cor: 'viva2', abre: 210, desce: 470 });
    // Calendário da casa.
    T.ret(744, 236, 124, 146, 'papel'); T.ret(744, 236, 124, 34, 'viva'); T.meio('ENTREGA', 756, 244, 100, 18); T.meio('ONTEM', 756, 290, 100, 60, 'tinta');
  },
};

// Par de tênis pendurado no fio.
function tenis(T, x, y, lado) { T.risco([[x, y - 60], [x, y - 8]], 'papel', 2.5); T.caminho(`M${x - 12 * lado} ${y - 14} l${18 * lado} 0 q${6 * lado} 12 ${26 * lado} 14 v12 h${-44 * lado} Z`, 'viva'); T.ret(lado > 0 ? x - 13 : x - 33, y + 10, 46, 6, 'papel'); }
// Caixa de som; (x, y) é o canto de baixo.
function som(T, x, y, w, h) {
  T.ret(x, y - h, w, h, 'tinta'); T.g.strokeStyle = T.tom('papel', 0.85); T.g.lineWidth = 4; T.g.strokeRect(x + 7, y - h + 7, w - 14, h - 14);
  T.circ(x + w * 0.5, y - h * 0.38, h * 0.27, 'viva2'); T.circ(x + w * 0.5, y - h * 0.38, h * 0.21, 'tinta'); T.reticula(x + w * 0.5 - h * 0.21, y - h * 0.59, h * 0.42, h * 0.42, 'papel', (u, v) => 0.5 - Math.hypot(u - 0.5, v - 0.5), { passo: 8 }); T.circ(x + w * 0.5, y - h * 0.38, h * 0.07, 'viva');
  T.circ(x + w * 0.24, y - h * 0.8, h * 0.08, 'papel'); T.circ(x + w * 0.76, y - h * 0.8, h * 0.08, 'papel');
}

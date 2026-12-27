// Quem vende alguma coisa: galeria, rádio, escritório, estúdio, pátio de carros, imobiliária e barbearia.
import { bilhete, camisa, carro, parede, pendente, quadro, vaso } from './pecas.js';
import { fundo } from './paisagens.js';

export const COMERCIO = {
  // Galeria comercial: a escada rolante está descansando.
  galeria(T) {
    const { g } = T, P = T.fuga(800, 410), F = 2.6, q = (pts, cor, a) => T.forma(pts.map((p) => P(...p)), cor, a), cor = parede(T, 0.5), chao = T.mistura('papel', 'longe', T.escuro ? 0.62 : 0.3), miolo = T.escuro ? 'luz' : T.mistura('viva2', 'papel', 0.55);
    T.ret(-10, -10, 1620, 920, T.mistura(cor, 'tinta', 0.25));
    q([[-60, 920, 1], [1660, 920, 1], [1660, 920, F], [-60, 920, F]], chao); g.save(); g.fillStyle = T.tom(T.mistura(chao, 'tinta', 0.16)); g.beginPath();
    for (let j = 0, z = 1; z < F; j++, z += 0.2) for (let i = -5; i < 5; i++) if ((i + j) & 1) [[i, z], [i + 1, z], [i + 1, Math.min(F, z + 0.2)], [i, Math.min(F, z + 0.2)]].forEach(([a, b], k) => { const s = P(800 + a * 172, 920, b); if (k) g.lineTo(...s); else g.moveTo(...s); }); g.fill(); g.restore();
    // Claraboia: o céu entra por cima.
    const teto = new Path2D(); [[260, -120, 1], [1340, -120, 1], [1340, -120, F], [260, -120, F]].forEach((p, i) => (i ? teto.lineTo(...P(...p)) : teto.moveTo(...P(...p)))); T.vao(teto); for (const x of [260, 530, 800, 1070, 1340]) T.risco([P(x, -120, 1), P(x, -120, F)], 'tinta', 7); for (const z of [1.28, 1.7, F]) T.risco([P(260, -120, z), P(1340, -120, z)], 'tinta', 9 / z);
    // Fundo: parede com a escada de frente, degrau por degrau.
    const [x0, y0] = P(-60, -120, F), [x1, y1] = P(1660, 920, F); T.ret(x0, y0, x1 - x0, y1 - y0, T.mistura(cor, 'papel', 0.15)); T.ret(690, 262, 220, y1 - 262, T.mistura(cor, 'tinta', 0.4));
    for (let i = 0; i < 15; i++) { const w = 156 + i * 4, y = 282 + i * 21.6; T.ret(800 - w / 2, y, w, 21.6, i % 2 ? T.mistura('papel', 'tinta', 0.45) : T.mistura('papel', 'tinta', 0.25)); T.ret(800 - w / 2, y, w, 4, 'papel'); } for (const s of [-1, 1]) T.forma([[800 + s * 80, 262], [800 + s * 100, 262], [800 + s * 142, y1], [800 + s * 112, y1]], 'tinta');
    T.ret(x0, 250, x1 - x0, 14, 'viva');
    // Lojas nas duas paredes: vitrine acesa, toldo e o que cada uma vende.
    for (const s of [-1, 1]) {
      const X = (a) => 800 + s * a; q([[X(860), -120, 1], [X(860), 920, 1], [X(860), 920, F], [X(860), -120, F]], cor); q([[X(860), 800, 1], [X(860), 920, 1], [X(860), 920, F], [X(860), 800, F]], T.mistura(cor, 'tinta', 0.4));
      [[1.06, 1.42, 'viva'], [1.5, 1.92, 'viva2'], [2.02, 2.5, 'viva']].forEach(([a, b, tom], k) => {
        q([[X(858), 330, a], [X(858), 800, a], [X(858), 800, b], [X(858), 330, b]], 'tinta'); q([[X(858), 346, a + 0.015], [X(858), 784, a + 0.015], [X(858), 784, b - 0.015], [X(858), 346, b - 0.015]], miolo);
        const m = (a + b) / 2, [cx, cy] = P(X(856), 470, m); if (s < 0) { camisa(T, cx - 22 / m, cy, 190 / m, k % 2 ? 'papel' : 'viva2', { numero: [9, 11, 7][k], detalhe: k % 2 ? 'viva' : 'papel' }); camisa(T, cx + 40 / m * (k ? 0.4 : 1), cy + 90 / m, 150 / m, 'viva', { sombra: 0 }); } else for (let j = 0; j < 3; j++) { const [ex, ey] = P(X(856), 480 + j * 118, a + (b - a) * (0.25 + 0.25 * j)); T.ret(ex - 42 / m, ey + 30 / m, 84 / m, 6 / m, 'tinta'); sapato(T, ex, ey + 30 / m, 66 / m, ['viva', 'papel', 'viva2'][(j + k) % 3], s); }
        // Toldo em perspectiva: gomos entre a parede e a barra.
        const n = 6; for (let i = 0; i < n; i++) { const za = a + ((b - a) * i) / n, zb = a + ((b - a) * (i + 1)) / n; q([[X(858), 240, za], [X(858), 240, zb], [X(700), 340, zb], [X(700), 340, za]], i % 2 ? 'papel' : tom); q([[X(700), 340, za], [X(700), 340, zb], [X(700), 376, zb], [X(700), 376, za]], i % 2 ? T.mistura('papel', 'tinta', 0.2) : T.mistura(tom, 'tinta', 0.25)); }
      });
    }
    // O aviso, pendurado onde todo mundo vê.
    for (const x of [580, 1020]) T.ret(x - 3, -10, 6, 120, 'tinta'); T.ret(520, 104, 560, 104, 'papel'); T.ret(520, 104, 560, 12, 'viva'); T.meio('ESCADA ROLANTE EM REPOUSO', 548, 126, 504, 40, 'tinta'); T.meio('USE COMO ESCADA', 670, 176, 260, 22, 'viva');
    vaso(T, 250, 700, 190); vaso(T, 1350, 700, 190);
  },

  // Rádio Barranco: caixa de ovo na parede e uma luz que manda calar.
  radio(T) {
    const { g } = T, cor = T.mistura('medio', 'viva', T.escuro ? 0.12 : 0.22), ovo = T.mistura(cor, 'papel', 0.17), funda = T.mistura(cor, 'tinta', 0.3);
    T.ret(-10, -10, 1620, 920, cor);
    // Bandejas de ovo: cova escura e bico claro.
    g.fillStyle = T.tom(funda); g.beginPath(); for (let y = 24; y < 620; y += 46) for (let x = -4; x < 1620; x += 46) { g.moveTo(x + 19, y); g.arc(x, y, 19, 0, 7); } g.fill(); g.fillStyle = T.tom(ovo); g.beginPath(); for (let y = 24; y < 620; y += 46) for (let x = -4; x < 1620; x += 46) { g.moveTo(x + 6, y - 6); g.arc(x - 5, y - 6, 9, 0, 7); } g.fill();
    for (let x = 249; x < 1600; x += 276) T.ret(x - 2, -10, 4, 640, funda); for (let y = 185; y < 600; y += 184) T.ret(-10, y - 2, 1620, 4, funda);
    // Vidro da técnica: do outro lado, botão aceso e alguém que nunca responde.
    T.ret(452, 176, 696, 296, 'tinta'); T.ret(470, 194, 660, 260, T.mistura('medio', 'viva2', 0.3));
    g.save(); g.beginPath(); g.rect(470, 194, 660, 260); g.clip(); T.circ(816, 300, 40, 'tinta'); T.caminho('M720 454 q0 -94 60 -100 h72 q60 6 60 100 Z', 'tinta'); T.caminho('M772 306 q-2 -52 44 -52 q46 0 44 52', 'viva', { traco: 10 }); for (const x of [762, 852]) T.ret(x, 296, 18, 34, 'viva'); g.restore();
    T.ret(470, 404, 660, 50, 'tinta'); for (let i = 0; i < 26; i++) T.ret(486 + i * 25, 416 + (i * 7) % 3 * 5, 12, 12, ['viva', 'luz', 'viva2', 'papel'][(i * 5) % 4]); T.forma([[520, 194], [610, 194], [500, 454], [470, 454], [470, 330]], 'papel', 0.12); T.forma([[640, 194], [668, 194], [560, 454], [532, 454]], 'papel', 0.12);
    // NO AR.
    const X = 800; T.reticula(X - 330, 10, 660, 250, 'viva', (u, v) => 0.75 * Math.max(0, 1 - Math.hypot((u - 0.5) * 2, (v - 0.42) * 2.1)), { passo: 10 }); T.ret(X - 158, 58, 316, 106, 'tinta'); T.ret(X - 148, 68, 296, 86, 'viva'); T.meio('NO AR', X - 124, 82, 248, 58, 'papel');
    // Esquerda: o nome da casa e o lembrete da Marlene.
    T.ret(62, 150, 330, 150, 'papel'); T.ret(62, 150, 330, 14, 'viva2'); T.escrito(['RÁDIO', 'BARRANCO'], 86, 178, 282, 106, 'viva'); bilhete(T, ['SORRIA:', 'É RÁDIO'], 108, 336, 190, 104, { torto: -0.06 });
    // Bancada com toalha de feltro.
    T.ret(-10, 588, 1620, 30, T.mistura('papel', 'longe', 0.3)); T.ret(-10, 616, 1620, 300, T.mistura('longe', 'tinta', 0.55)); T.sombreado(-10, 616, 1620, 294, 0.4, 'baixo', { passo: 11 });
    // Microfone grande no braço de mola.
    T.risco([[1600, 330], [1430, 200], [1300, 330]], 'tinta', 13); T.risco([[1590, 350], [1424, 222]], 'papel', 4); T.circ(1430, 200, 14, 'viva'); T.ret(1270, 318, 60, 26, 'tinta');
    const mic = new Path2D(); mic.roundRect(1232, 340, 136, 214, 66); T.caminho(mic, 'papel'); T.sombreado(1232, 340, 136, 214, 0.55, 'dir', { passo: 9, dentro: mic }); for (let i = 0; i < 5; i++) T.ret(1250, 372 + i * 17, 100, 7, 'tinta'); T.ret(1220, 464, 160, 46, 'viva'); T.meio('BARRANCO', 1236, 475, 128, 24, 'papel');
    // Fone, caneca e o roteiro com o nome riscado de novo.
    T.caminho('M66 588 q-10 -92 62 -92 q72 0 62 92', 'tinta', { traco: 13 }); for (const x of [46, 166]) T.caminho(`M${x} 590 v-34 q0 -12 14 -12 h16 q14 0 14 12 v34 Z`, 'viva');
    T.ret(262, 530, 62, 58, 'viva2'); T.caminho('M324 542 q28 0 24 20 q-4 14 -24 14', 'viva2', { traco: 8 }); for (const x of [280, 304]) T.caminho(`M${x} 520 q-12 -16 0 -30 q10 -12 0 -26`, 'papel', { traco: 4 });
    T.ret(1412, 410, 176, 180, 'papel'); T.meio('O CRAQUE:', 1428, 424, 100, 18, 'viva'); for (const [i, t] of ['CLÁUDIO', 'CLEITON', 'CLODOALDO'].entries()) { T.meio(t, 1430, 456 + i * 43, 140, 28, 'tinta'); T.risco([[1424, 473 + i * 43], [1578, 467 + i * 43]], 'viva', 4); }
  },

  // O empresário: mesa grande, planta de plástico e a porcentagem emoldurada.
  escritorio(T, c, p) {
    const cor = parede(T, 0.3), madeira = T.mistura('viva', 'tinta', 0.55);
    T.ret(-10, -10, 1620, 700, cor); for (let x = 0; x < 1620; x += 86) T.ret(x, -10, 5, 660, T.mistura(cor, 'tinta', 0.2)); T.reticula(0, 0, 1600, 640, 'tinta', (u, v) => 0.42 * Math.max(0, Math.abs(u - 0.5) * 1.7 - 0.36 + (0.4 - v) * 0.3), { passo: 12 }); T.piso(640, T.mistura('viva2', 'tinta', 0.6), { passo: 900 });
    // Janelão: a cidade toda, para o cliente se sentir grande.
    T.janela(452, 112, 696, 372, { cols: 4, esp: 14, moldura: 'tinta', pinta: () => { T.astro(930, 220, 40, T.escuro ? 'papel' : 'luz', 2.2); fundo(T, p.paisagem, 420, { alto: 170, x0: 440, x1: 1160 }); for (let x = 446; x < 1150;) { const w = T.entre(46, 96); T.predio(x, 494, w, T.entre(60, 190), T.r() < 0.5 ? 'perto' : 'medio', { acesas: T.escuro ? 0.45 : 0.08, coluna: 18, andar: 24 }); x += w + 3; } } });
    for (let i = 0; i < 5; i++) T.ret(446, 112 + i * 15, 708, 8, 'papel');
    // Quadro torto: a filosofia da empresa.
    quadro(T, 118, 128, 234, 210, { moldura: 'luz', torto: -0.09, esp: 16, fundo: T.escuro ? 'papel' : 'tinta', pinta: (w, h) => { T.meio('10%', w * 0.1, h * 0.16, w * 0.8, h * 0.44, 'viva'); T.meio('COM CARINHO', w * 0.14, h * 0.7, w * 0.72, h * 0.12, T.escuro ? 'tinta' : 'papel'); } });
    // Diploma de curso nenhum e a planta que nunca precisou de água.
    quadro(T, 1226, 150, 180, 128, { moldura: 'tinta', torto: 0.03, pinta: (w, h) => { T.meio(['CURSO DE', 'OTIMISMO'], w * 0.12, h * 0.16, w * 0.76, h * 0.42, 'tinta'); T.ret(w * 0.18, h * 0.72, w * 0.36, 4, 'tinta'); T.circ(w * 0.78, h * 0.74, 12, 'viva'); } });
    vaso(T, 1490, 668, 330); T.risco([[1424, 470], [1408, 508]], 'papel', 3); T.ret(1366, 506, 84, 44, 'papel'); T.meio(['100%', 'PLÁSTICO'], 1374, 511, 68, 34, 'viva');
    // A mesa: vai de uma parede à outra.
    T.ret(140, 566, 1150, 26, 'papel'); T.ret(140, 588, 1150, 8, 'luz'); T.ret(168, 596, 1094, 320, madeira); T.sombreado(168, 596, 1094, 314, 0.4, 'baixo', { passo: 11 }); T.ret(600, 620, 400, 60, T.mistura(madeira, 'tinta', 0.3));
    fone(T, 214, 566, 128, 'viva', true); fone(T, 1120, 566, 128, 'viva2', false);
    T.ret(720, 548, 170, 18, 'papel'); T.ret(730, 532, 150, 16, T.mistura('papel', 'longe', 0.4)); T.ret(716, 516, 160, 16, 'papel'); T.risco([[900, 566], [930, 508]], 'tinta', 7);
  },

  // Estúdio de foto: papel infinito, luz de mentira e a quadragésima sétima tentativa.
  estudio(T) {
    const { g } = T, cor = T.mistura('medio', 'longe', 0.55), fundoInf = T.mistura('viva2', 'papel', T.escuro ? 0.22 : 0.34);
    T.ret(-10, -10, 1620, 920, cor); T.sombreado(-10, 0, 1620, 640, 0.4, 'cima', { passo: 16 }); T.ret(-10, 640, 1620, 270, T.mistura(cor, 'tinta', 0.45));
    // Rolo de papel: desce da barra, faz a curva e vira chão.
    T.ret(330, 74, 940, 34, 'tinta'); T.ret(372, 78, 856, 26, 'papel'); const papel = T.caminho('M392 100 H1208 V560 Q1212 640 1420 920 H180 Q388 640 392 560 Z', fundoInf);
    T.reticula(180, 100, 1240, 820, 'papel', (u, v) => 0.8 * Math.max(0, 1 - Math.hypot((u - 0.5) * 2.3, (v - 0.42) * 1.9)) * (1 - 0.9 * Math.max(0, 1 - Math.abs(v - 0.62) * 11)), { passo: 13, dentro: papel });      // a dobra é onde a luz falha
    for (const x of [322, 1262]) { T.ret(x, 60, 14, 600, 'tinta'); T.risco([[x + 7, 610], [x - 34, 672]], 'tinta', 8); T.risco([[x + 7, 610], [x + 48, 672]], 'tinta', 8); }
    // Marca no chão: fique aqui.
    T.risco([[772, 664], [828, 690]], 'viva', 11); T.risco([[828, 664], [772, 690]], 'viva', 11);
    // Refletores dos dois lados.
    for (const s of [-1, 1]) { const X = (a) => 800 + s * a, f = new Path2D(); f.moveTo(X(560), 190); f.lineTo(X(560), 410); f.lineTo(X(408), 476); f.lineTo(X(408), 166); f.closePath(); T.reticula(Math.min(X(560), X(408)), 160, 152, 320, 'luz', (u) => 0.3 + 0.35 * (s < 0 ? 1 - u : u), { passo: 13, dentro: f });      // só até o papel: duas retículas cruzadas viram xadrez
      T.ret(X(648) - 5, 300, 10, 380, 'tinta'); T.risco([[X(648), 600], [X(700), 694]], 'tinta', 8); T.risco([[X(648), 600], [X(596), 694]], 'tinta', 8); T.forma([[X(560), 180], [X(560), 420], [X(690), 356], [X(690), 244]], 'tinta'); T.forma([[X(552), 172], [X(572), 172], [X(572), 428], [X(552), 428]], T.escuro ? 'luz' : 'papel'); }
    // Câmera no tripé e o sapo de borracha que faz o cliente sorrir.
    T.risco([[196, 520], [120, 700]], 'tinta', 11); T.risco([[196, 520], [272, 700]], 'tinta', 11); T.risco([[196, 520], [196, 700]], 'tinta', 11); T.ret(122, 420, 150, 104, 'tinta'); T.ret(154, 396, 62, 28, 'tinta'); T.ret(268, 440, 54, 64, 'tinta'); T.ret(318, 432, 16, 80, 'viva'); T.circ(154, 452, 12, 'viva'); T.ret(134, 492, 80, 14, 'papel');
    T.caminho('M180 396 q-8 -40 14 -44 q4 -14 14 -6 q10 -8 14 6 q24 4 12 44 Z', T.mato); T.circ(202, 352, 5, 'papel'); T.circ(222, 352, 5, 'papel'); T.caminho('M196 374 q14 12 30 0', 'tinta', { traco: 3 });
    // Claquete no caixote.
    T.ret(1300, 606, 250, 90, T.mistura('longe', 'tinta', 0.15)); for (const y of [630, 664]) T.ret(1300, y, 250, 5, 'tinta', 0.5); g.save(); g.translate(1330, 470); g.rotate(-0.05); T.ret(0, 0, 196, 136, 'tinta'); T.meio(['CENA 1', 'TOMADA 47'], 16, 44, 164, 78, 'papel');
    g.save(); g.rotate(-0.24); T.ret(0, -34, 196, 30, 'papel'); g.beginPath(); g.rect(0, -34, 196, 30); g.clip(); for (let i = 0; i < 6; i++) T.forma([[i * 40, -4], [i * 40 + 20, -34], [i * 40 + 40, -34], [i * 40 + 20, -4]], 'tinta'); g.restore(); T.ret(0, 2, 196, 26, 'papel'); g.beginPath(); g.rect(0, 2, 196, 26); g.clip(); for (let i = 0; i < 6; i++) T.forma([[i * 40, 2], [i * 40 + 20, 28], [i * 40 + 40, 28], [i * 40 + 20, 2]], 'tinta'); g.restore();
  },

  // Assombro Motores: carro com nome de assombração e preço que combina.
  patio(T) {
    const loja = T.mistura('papel', 'longe', T.escuro ? 0.6 : 0.25);
    T.astro(1010, 250, 50, T.escuro ? 'papel' : 'luz', 2.3); T.serra(520, 150, 'longe', { n: 5 }); for (let x = -20; x < 1620;) { const w = T.entre(80, 130); T.predio(x, 540, w, T.entre(50, 190), 'medio', { acesas: T.escuro ? 0.4 : 0.05 }); x += w + 6; }
    T.ret(-10, 530, 1620, 390, T.mistura('chao', 'tinta', 0.3)); T.reticula(0, 530, 1600, 370, 'tinta', (u, v) => 0.1 + v * 0.32, { passo: 13 }); for (let i = -6; i < 7; i++) T.risco([[800 + i * 170, 566], [800 + i * 300, 700]], 'papel', 6, 0.7);
    // Escritório de vidro à direita.
    T.ret(1220, 330, 390, 246, loja); T.ret(1200, 306, 420, 34, 'viva'); T.sombreado(1200, 306, 420, 34, 0.4, 'baixo'); T.ret(1240, 366, 360, 150, 'tinta'); T.ret(1250, 376, 340, 130, T.escuro ? 'luz' : 'viva2'); for (const x of [1332, 1420, 1508]) T.ret(x, 370, 8, 146, 'tinta'); T.meio('SAÍDA PELO SUSTO', 1262, 528, 316, 28, 'viva');
    for (const x of [92, 380]) T.ret(x, 60, 18, 520, 'tinta');
    // Fila de carros, só o vulto; os dois da ponta com a placa que explica.
    [[30, 'jipe', 'viva2', 236], [286, 'triciclo', 'viva', 190], [486, 'cupe', T.mistura('perto', 'tinta', 0.3), 250], [754, 'seda', T.mistura('papel', 'longe', 0.4), 256], [1026, 'aberto', 'viva', 240]].forEach(([x, tipo, cor, w], i) => { T.reticula(x, 586, w, 26, 'tinta', () => 0.6, { passo: 6 }); carro(T, x, 604, w, tipo, i === 2 || i === 3 ? cor : T.mistura(cor, 'tinta', 0.18), T.escuro ? 'medio' : T.mistura('medio', 'papel', 0.35)); });
    [[130, 'SOBE TUDO'], [340, '3 RODAS, 0 MEDO']].forEach(([x, t]) => { const w = 150; for (const s of [-1, 1]) T.risco([[x + s * 50, 632], [x + s * 60, 690]], 'tinta', 6); T.ret(x - w / 2, 622, w, 46, 'papel'); T.meio(t, x - w / 2 + 10, 633, w - 20, 24, 'viva'); });
    // Letreiro no poste, com o fantasma da casa.
    T.ret(48, 84, 396, 214, 'tinta'); T.ret(60, 96, 372, 190, 'viva'); T.sombreado(60, 96, 372, 190, 0.3, 'cima'); T.ret(60, 238, 372, 48, 'tinta'); T.escrito(['ASSOMBRO', 'MOTORES'], 84, 118, 324, 116, 'papel'); T.meio('PREÇOS DE ARREPIAR', 110, 246, 272, 28, 'luz'); if (T.escuro) for (let i = 0; i < 12; i++) { T.circ(66 + i * 32.6, 90, 5, 'luz'); T.circ(66 + i * 32.6, 292, 5, 'luz'); }
    // Boneco de ar em forma de assombração.
    const [fx, fy] = [1150, 596]; const corpo = T.caminho(`M${fx - 34} ${fy} C${fx - 70} ${fy - 120} ${fx + 6} ${fy - 170} ${fx - 40} ${fy - 270} C${fx - 66} ${fy - 360} ${fx - 10} ${fy - 412} ${fx + 40} ${fy - 384} C${fx + 86} ${fy - 356} ${fx + 40} ${fy - 280} ${fx + 56} ${fy - 210} C${fx + 72} ${fy - 130} ${fx + 14} ${fy - 100} ${fx + 34} ${fy} Z`, 'papel'); T.caminho(`M${fx - 34} ${fy - 236} q-60 -10 -70 -76 M${fx + 50} ${fy - 236} q60 -30 64 -96`, 'papel', { traco: 30 }); T.sombreado(fx - 20, fy - 400, 100, 400, 0.45, 'dir', { passo: 10, dentro: corpo });
    T.circ(fx - 6, fy - 340, 11, 'tinta'); T.circ(fx + 34, fy - 344, 11, 'tinta'); T.caminho(`M${fx - 4} ${fy - 306} q22 34 40 -2 Z`, 'tinta'); T.ret(fx - 48, fy - 12, 96, 34, 'tinta');
    T.bandeirolas(440, 96, 1010, 70, 40, { t: 26 }); T.bandeirolas(1010, 70, 1640, 180, 46, { t: 26 }); T.ret(1005, 60, 10, 470, 'tinta', 0.6);
  },

  // Imobiliária Chave Virada: a chave está de cabeça para baixo, e é por querer.
  imobiliaria(T) {
    const { g } = T, cor = T.mistura(T.mistura('viva2', 'papel', T.escuro ? 0.12 : 0.3), 'tinta', T.escuro ? 0.3 : 0.05), escura = T.mistura(cor, 'tinta', 0.45), vidro = T.escuro ? 'luz' : T.mistura('papel', 'viva2', 0.22);
    for (let x = -20; x < 1620;) { const w = T.entre(110, 200); T.predio(x, 300, w, T.entre(180, 280), 'medio', { acesas: T.escuro ? 0.4 : 0.05 }); x += w + 4; }
    T.ret(-10, 84, 1620, 560, cor); T.ret(-10, 70, 1620, 24, escura); T.sombreado(-10, 94, 1620, 540, 0.22, 'baixo', { passo: 12 });
    T.ret(330, 100, 940, 104, 'tinta'); T.meio('IMOBILIÁRIA CHAVE VIRADA', 366, 120, 868, 64, 'papel');
    // Porta no meio, quieta.
    T.ret(662, 250, 276, 394, escura); T.ret(680, 268, 114, 376, T.mistura(cor, 'tinta', 0.66)); T.ret(806, 268, 114, 376, T.mistura(cor, 'tinta', 0.66)); T.ret(776, 440, 10, 70, 'luz'); T.ret(814, 440, 10, 70, 'luz'); bilhete(T, '*TUDO É LONGE', 690, 318, 92, 34, { torto: 0.06, fita: 'viva' });
    // Vitrines com as fotos; a legenda não mente, só escolhe o ângulo.
    const fichas = [['VISTA PARA O MURO', 'mar'], ['SOL, QUANDO TEM', 'campo'], ['SILÊNCIO DE DIA', 'cidade'], ['CABE UM SOFÁ', 'rio'], ['ARES DE MAR', 'sertao'], ['PERTO DE TUDO*', 'serra']];
    [[56, 508, 2, 0], [1010, 278, 1, 4]].forEach(([x, w, cols, k]) => {
      T.ret(x, 236, w, 332, 'tinta'); T.ret(x + 14, 250, w - 28, 304, vidro); T.ret(x - 12, 566, w + 24, 22, 'papel');
      for (let i = 0; i < cols * 2; i++) { const fx = x + 30 + (i % cols) * 230, fy = 262 + (i >= cols) * 145, [t, pais] = fichas[k + i]; T.ret(fx + 5, fy + 6, 218, 134, 'tinta', 0.35); T.ret(fx, fy, 218, 134, 'papel'); g.save(); g.beginPath(); g.rect(fx + 8, fy + 8, 202, 86); g.clip(); T.ret(fx + 8, fy + 8, 202, 86, T.mistura(T.c.ceu[i % 2 ? 2 : 1], 'papel', 0.25)); fundo(T, pais, fy + 86, { alto: 62, x0: fx, x1: fx + 218 }); T.casinha(fx + 66 + (i * 17) % 40, fy + 94, 62, 40, 'papel', { telhado: i % 2 ? 'viva2' : 'viva', acesa: false }); g.restore(); T.meio(t, fx + 12, fy + 102, 194, 22, 'tinta'); }
    });
    // O molho de chaves pendurado de ponta-cabeça, do tamanho da promessa.
    T.ret(1300, 92, 320, 22, 'tinta'); T.risco([[1448, 110], [1448, 160]], 'tinta', 9);
    for (const [gi, s, cr] of [[24, 2.2, 'viva'], [-20, 2.4, T.mistura('viva2', 'tinta', 0.5)], [3, 3.2, T.escuro ? 'luz' : 'papel']]) { const ch = T.molde('M-8 -8 h16 v24 h17 v13 h-17 v9 h12 v13 h-12 v30 a31 31 0 1 1 -16 0 Z', 1448, 172, s, cr, { gira: gi }); T.sombreado(1448 - s * 34, 170, s * 80, s * 150, 0.42, 'dir', { passo: 9, dentro: ch }); const a = (gi * Math.PI) / 180; T.circ(1448 - Math.sin(a) * 110 * s, 172 + Math.cos(a) * 110 * s, 13 * s, gi === 3 ? cor : 'tinta'); }
    g.strokeStyle = T.tom('tinta'); g.lineWidth = 8; g.beginPath(); g.arc(1448, 168, 26, 0, 7); g.stroke();
    // Calçada, e a placa de vende-se que também está à venda.
    T.ret(-10, 640, 1620, 270, T.mistura('longe', 'papel', T.escuro ? 0.05 : 0.28)); T.ret(-10, 640, 1620, 10, 'papel'); T.reticula(0, 650, 1600, 250, 'tinta', (u, v) => 0.06 + v * 0.3, { passo: 12 });
    T.toldo(56, 206, 508, 62, { cores: ['viva', 'papel'], abre: 16 }); T.toldo(1010, 206, 278, 62, { cores: ['viva', 'papel'], abre: 16 }); vaso(T, 610, 652, 130); vaso(T, 990, 652, 130);
  },

  // Barbearia: quatro cortes no cartaz, e o quarto depende de fé.
  barbearia(T) {
    const { g } = T, cor = parede(T, 0.55), barra = T.mistura('viva2', 'tinta', 0.25), couro = 'viva';
    T.ret(-10, -10, 1620, 700, cor); T.sombreado(0, 0, 1600, 470, 0.28, 'cima', { passo: 12 }); T.ret(-10, 480, 1620, 170, barra); for (let x = 0; x < 1620; x += 54) T.ret(x, 480, 3, 170, T.mistura(barra, 'tinta', 0.3)); T.ret(-10, 470, 1620, 13, 'papel');
    T.piso(640, T.mistura('papel', 'longe', T.escuro ? 0.45 : 0.2), { xadrez: true, passo: 170, linha: 'tinta' });
    pendente(T, 510, 80, 104, { cor: 'viva', abre: 240, desce: 540 }); pendente(T, 1016, 80, 104, { cor: 'viva', abre: 240, desce: 540 });
    // Espelhos com lâmpadas; o do meio reflete só a parede.
    for (const [x, w] of [[86, 320], [640, 320]]) { T.ret(x - 18, 124, w + 36, 300, 'tinta'); T.ret(x, 142, w, 264, T.mistura('papel', 'viva2', T.escuro ? 0.62 : 0.3)); T.forma([[x + w * 0.2, 142], [x + w * 0.42, 142], [x + w * 0.16, 406], [x, 406], [x, 390]], 'papel', 0.35); T.forma([[x + w * 0.52, 142], [x + w * 0.6, 142], [x + w * 0.34, 406], [x + w * 0.26, 406]], 'papel', 0.35); for (let i = 0; i < 5; i++) for (const sx of [x - 9, x + w + 9]) { const y = 162 + i * 56; if (T.escuro) T.astro(sx, y, 9, 'luz', 2.8); else T.circ(sx, y, 9, 'papel'); } }
    T.ret(60, 442, 372, 16, 'papel'); T.ret(614, 442, 372, 16, 'papel'); for (const [x, h, cr] of [[96, 52, 'viva2'], [128, 40, 'viva'], [350, 60, 'papel'], [384, 44, 'viva'], [690, 48, 'viva2'], [872, 56, 'viva'], [904, 40, 'papel']]) { T.ret(x - 11, 442 - h * 0.7, 22, h * 0.7, cr); T.ret(x - 5, 442 - h, 10, h * 0.34, 'tinta'); } T.caminho('M200 442 l44 -30 M206 442 l40 -18', 'tinta', { traco: 6 });
    // Cartaz de cortes.
    T.ret(1068, 122, 336, 330, 'papel'); T.ret(1068, 122, 336, 48, 'viva'); T.meio('ESCOLHA COM CALMA', 1088, 134, 296, 26, 'papel');
    [['SOCIAL', 0], ['TOPETE', 1], ['O DO PAI', 2], ['NA FÉ', 3]].forEach(([t, k]) => { const x = 1152 + (k % 2) * 168, y = 240 + (k > 1) * 138; T.circ(x, y, 34, T.mistura('longe', 'tinta', 0.2)); T.ret(x - 12, y + 26, 24, 22, T.mistura('longe', 'tinta', 0.2)); corte(T, x, y, k); T.meio(t, x - 62, y + 50, 124, 20, 'tinta'); });
    // Poste listrado, de vidro, girando devagar.
    const poste = new Path2D(); poste.rect(1476, 160, 74, 330); T.ret(1462, 130, 102, 34, 'tinta'); T.circ(1513, 124, 26, 'luz'); T.ret(1462, 486, 102, 30, 'tinta'); T.ret(1476, 160, 74, 330, 'papel'); g.save(); g.clip(poste); for (let i = -1; i < 7; i++) { T.forma([[1470, 200 + i * 66], [1560, 150 + i * 66], [1560, 172 + i * 66], [1470, 222 + i * 66]], 'viva'); T.forma([[1470, 233 + i * 66], [1560, 183 + i * 66], [1560, 205 + i * 66], [1470, 255 + i * 66]], 'viva2'); } g.restore(); T.sombreado(1476, 160, 74, 330, 0.5, 'dir', { passo: 7, dentro: poste });
    // A cadeira: maior que qualquer freguês.
    T.ret(216, 640, 26, 40, 'tinta'); T.forma([[140, 700], [320, 700], [290, 672], [168, 672]], 'tinta'); T.ret(150, 566, 170, 40, couro); const enc = new Path2D(); enc.roundRect(134, 356, 92, 226, 26); T.caminho(enc, couro); T.sombreado(134, 356, 92, 226, 0.45, 'baixo', { passo: 9, dentro: enc }); const cab = new Path2D(); cab.roundRect(142, 300, 74, 48, 16); T.caminho(cab, couro); T.ret(170, 344, 16, 16, 'papel'); T.ret(130, 604, 200, 16, 'papel'); T.ret(210, 616, 38, 34, 'papel'); T.risco([[190, 500], [316, 500], [316, 566]], 'papel', 15); T.risco([[316, 606], [366, 668], [408, 668]], 'papel', 11);

  },
};

// Telefone de mesa. fora: o gancho caiu e ninguém percebeu.
function fone(T, x, y, w, cor, fora) {
  const q = (a) => (a * w) / 100, corpo = T.caminho(`M${x + q(6)} ${y} l${q(16)} ${-q(46)} h${q(56)} l${q(16)} ${q(46)} Z`, cor); T.sombreado(x, y - q(46), w, q(46), 0.45, 'baixo', { passo: 7, dentro: corpo }); T.circ(x + q(50), y - q(22), q(17), 'papel'); for (let i = 0; i < 8; i++) T.circ(x + q(50) + Math.cos(i * 0.785) * q(11), y - q(22) + Math.sin(i * 0.785) * q(11), q(2.6), 'tinta');
  const h = (cx, cy, a) => { T.g.save(); T.g.translate(cx, cy); T.g.rotate(a); T.caminho(`M${-q(46)} ${q(12)} q${-q(2)} ${-q(26)} ${q(18)} ${-q(26)} h${q(56)} q${q(20)} 0 ${q(18)} ${q(26)} h${-q(22)} v${-q(10)} h${-q(48)} v${q(10)} Z`, cor); T.g.restore(); };
  if (fora) { h(x + q(146), y - q(14), 0.1); T.caminho(`M${x + q(88)} ${y - q(6)} q${q(10)} ${-q(14)} ${q(18)} ${q(2)}`, 'tinta', { traco: 4 }); } else h(x + q(50), y - q(54), 0);
}
function sapato(T, x, y, w, cor, lado) { T.molde('M-46 0 V-34 Q-30 -26 -18 -36 L10 -16 Q40 -14 46 0 Z', x, y, w / 92, cor, { espelho: lado > 0 }); T.ret(x - w * 0.5, y - w * 0.06, w, w * 0.07, 'papel'); }
// Os quatro cabelos do cartaz.
function corte(T, x, y, k) {
  const c = 'tinta'; T.risco([[x - 13, y + 2], [x - 6, y + 2]], c, 4); T.risco([[x + 6, y + 2], [x + 13, y + 2]], c, 4);
  if (k === 0) { T.caminho(`M${x - 36} ${y} q-2 -40 36 -40 q38 0 36 40 q-10 -20 -30 -22 q-28 2 -42 22 Z`, c); T.risco([[x - 8, y + 16], [x + 8, y + 16]], c, 3.5); }
  if (k === 1) { T.caminho(`M${x - 34} ${y - 6} q-10 -34 20 -40 q40 -18 60 -4 q-14 4 -14 12 q8 14 2 30 q-20 -20 -68 2 Z`, c); T.caminho(`M${x - 8} ${y + 14} q8 6 16 0`, c, { traco: 3.5 }); }
  if (k === 2) { for (const s of [-1, 1]) T.circ(x + s * 33, y - 4, 11, c); T.caminho(`M${x - 13} ${y + 11} q13 -8 26 0 q-13 8 -26 0 Z`, c); }
  if (k === 3) { for (let i = 0; i < 7; i++) { const a = -2.7 + i * 0.38; T.risco([[x + Math.cos(a) * 30, y + Math.sin(a) * 30], [x + Math.cos(a) * 52, y + Math.sin(a) * 50]], c, 7); } T.circ(x, y + 16, 5, c); }
}

// O lugar de passear da cidade. Muda com p.paisagem: cada uma tem o seu fundo, o seu chão e a sua placa.
import { casarao, viola } from './pecas.js';
import { barco, chamine, fundo } from './paisagens.js';

const PASSEIOS = {
  // Calçadão, coqueiro e um quiosque sincero.
  mar(T) {
    const { g } = T, agua = T.mistura(T.agua, 'tinta', T.escuro ? 0.4 : 0.1), areia = T.mistura('longe', 'papel', T.escuro ? 0.2 : 0.5);
    T.astro(1010, 330, 62, T.escuro ? 'papel' : 'luz'); T.caminho('M470 424 q70 -150 150 -96 q44 -60 130 96 Z', 'longe'); T.ret(-10, 420, 1620, 130, agua); T.ret(-10, 414, 1620, 6, 'papel', 0.6);
    for (let i = 0; i < 26; i++) { const w = T.entre(30, 150), y = T.entre(428, 520); T.ret(1010 - w / 2 + (i < 14 ? T.entre(-60, 60) : T.entre(-1000, 560)), y, w, 4, i < 14 ? 'luz' : 'papel', 0.75); } barco(T, 700, 462, 74); barco(T, 330, 446, 46, 'viva2');
    T.caminho('M-10 536 q200 -22 420 0 t420 -4 t420 6 t380 -8 V600 H-10 Z', 'papel'); T.caminho('M-10 546 q200 -20 420 2 t420 -4 t420 6 t380 -8 V610 H-10 Z', areia);
    // Calçada de pedra em dente de serra: preto e branco que foge para o mar.
    T.ret(-10, 606, 1620, 310, 'papel'); g.fillStyle = T.tom(T.mistura('tinta', 'medio', 0.2)); for (const [y, h, w] of [[622, 14, 60], [652, 24, 92], [700, 40, 140], [778, 66, 210]]) { g.beginPath(); g.moveTo(-20, y + h); for (let x = -20, k = 0; x < 1640; x += w / 2, k++) g.lineTo(x, y + (k % 2 ? 0 : h)); for (let x = 1640, k = 0; x > -20 - w; x -= w / 2, k++) g.lineTo(x, y + h * 0.9 + (k % 2 ? 0 : h * 0.9)); g.fill(); }
    T.ret(-10, 590, 1620, 18, T.mistura('papel', 'longe', 0.5)); for (let x = 30; x < 1600; x += 170) { T.ret(x - 9, 552, 18, 50, 'papel'); T.ret(x - 14, 546, 28, 10, 'papel'); } T.fio(30, 566, 1560, 566, 0, 'papel', 4);
    T.palmeira(104, 640, 520, T.mistura(T.mato, 'tinta', 0.55)); T.palmeira(262, 630, 390, T.mistura(T.mato, 'tinta', 0.65)); T.palmeira(1560, 640, 470, T.mistura(T.mato, 'tinta', 0.55));
    quiosque(T, 1160, 640, 330, ['COCO GELADO', 'MAR MORNO']);
  },

  // Mirante: serra atrás de serra e uma luneta que cobra.
  serra(T) {
    T.astro(980, 250, 58); T.serra(600, 330, T.mistura('longe', T.c.ceu[2], 0.45), { n: 5 }); T.reticula(-10, 420, 1620, 130, 'papel', (u, v) => 0.4 * Math.sin(Math.PI * v), { passo: 11 }); T.serra(610, 230, 'longe', { n: 7 }); T.serra(620, 140, 'medio', { n: 9 });
    for (const [x, h] of [[330, 210], [560, 170], [800, 240], [880, 180], [1120, 220]]) T.araucaria(x, 612, h, T.mistura('medio', 'tinta', 0.45)); T.reticula(-10, 500, 1620, 110, 'papel', (u, v) => 0.5 * (0.6 + 0.4 * Math.sin(u * 9)) * Math.sin(Math.PI * v), { passo: 11 });
    const pau = T.mistura('longe', 'tinta', 0.35), claro = T.mistura('longe', 'papel', 0.3);
    for (const [x, h] of [[66, 600], [1552, 560]]) { const cor = T.mistura(T.mato, 'tinta', 0.62); T.araucaria(x, 660, h, cor); T.ret(x - h * 0.018, 660 - h * 0.96, h * 0.036, h * 0.12, cor); } T.piso(616, claro, { passo: 130, fy: 380, linha: pau });
    for (let x = -20; x < 1640; x += 206) { T.risco([[x, 520], [x + 206, 612]], pau, 11); T.risco([[x + 206, 520], [x, 612]], pau, 11); } for (let x = -20; x < 1640; x += 206) T.ret(x - 11, 478, 22, 152, pau); T.ret(-10, 494, 1620, 20, claro); T.ret(-10, 604, 1620, 18, claro);
    // A luneta e a placa de quem subiu.
    T.risco([[1326, 520], [1276, 694]], 'tinta', 11); T.risco([[1326, 520], [1376, 694]], 'tinta', 11); T.risco([[1326, 520], [1326, 684]], 'tinta', 11); T.g.save(); T.g.translate(1326, 470); T.g.rotate(0.16); T.ret(-92, -34, 150, 62, 'viva'); T.sombreado(-92, -34, 150, 62, 0.45, 'baixo', { passo: 8 }); T.ret(52, -44, 26, 82, 'papel'); T.ret(-116, -20, 28, 36, 'tinta'); T.g.restore(); T.ret(1300, 496, 52, 44, 'tinta'); T.ret(1318, 508, 16, 5, 'luz');
    T.ret(1236, 560, 180, 54, 'papel'); T.meio(['1 MOEDA =', '1 SERRA'], 1250, 567, 152, 40, 'tinta');
    placaDePau(T, 120, 330, 290, 146, ['1.200 DEGRAUS.', 'PARABÉNS.'], pau);
  },

  // Praça do sertão em dia de feira: sombra é mercadoria de graça.
  sertao(T) {
    const chao = T.mistura('longe', 'papel', T.escuro ? 0.05 : 0.28);
    T.astro(800, 250, 92, 'luz', 2.3); fundo(T, 'sertao', 560, { alto: 260 }); T.ret(-10, 552, 1620, 360, chao); T.reticula(0, 552, 1600, 350, 'tinta', (u, v) => 0.04 + v * 0.3 + Math.abs(u - 0.5) * 0.1, { passo: 13 });
    // Igrejinha caiada lá atrás.
    const cal = T.mistura('papel', 'longe', T.escuro ? 0.45 : 0.1); T.ret(566, 442, 116, 124, cal); T.forma([[554, 446], [624, 384], [694, 446]], 'viva'); T.ret(604, 356, 40, 60, cal); T.forma([[596, 360], [624, 322], [652, 360]], 'viva'); T.circ(624, 384, 8, 'tinta'); T.ret(608, 508, 32, 58, 'tinta'); T.sombreado(624, 446, 58, 120, 0.35);
    for (const [x, y, h] of [[1090, 600, 210], [1160, 610, 130], [40, 620, 300]]) T.cacto(x, y, h, T.mistura(T.mato, 'tinta', 0.4)); for (const [x, y] of [[40, 318], [1090, 388]]) { T.circ(x, y, 9, T.flor); T.circ(x - 8, y + 6, 6, T.flor); }
    for (const x of [110, 1500]) T.ret(x - 6, 84, 12, 560, 'tinta');
    barraca(T, 110, 660, 330, ['viva', 'papel'], 'SOMBRA GRÁTIS'); barraca(T, 1200, 660, 330, ['viva2', 'papel'], 'SOL TAMBÉM');
    T.bandeirolas(110, 98, 1500, 98, 52, { t: 28, n: 42 }); T.bandeirolas(-40, 180, 110, 98, 8, { t: 28, n: 5 }); T.bandeirolas(1500, 98, 1650, 180, 8, { t: 28, n: 5 });
  },

  // Cais do rio: a gaiola com rede armada e o peixe do dia.
  rio(T) {
    const { g } = T, agua = T.mistura(T.agua, 'tinta', T.escuro ? 0.4 : 0.1), mata = T.mistura(T.mato, 'tinta', 0.55);
    T.astro(900, 330, 66); for (let i = 0; i < 22; i++) T.circ(-20 + i * 78, 440, 34 + (i * 29) % 34, mata); T.ret(-10, 436, 1620, 34, mata); T.ret(-10, 462, 1620, 180, agua); for (let i = 0; i < 34; i++) { const w = T.entre(40, 190), perto = i < 16; T.ret((perto ? 900 + T.entre(-90, 90) : T.entre(0, 1600)) - w / 2, T.entre(472, 604), w, 5, perto ? 'luz' : 'papel', 0.6); }
    for (const [x, w, cor] of [[610, 150, 'viva'], [1080, 190, 'tinta']]) T.caminho(`M${x} 540 q${w / 2} 40 ${w} 0 q${-w * 0.1} 34 ${-w * 0.3} 34 h${-w * 0.4} q${-w * 0.2} 0 ${-w * 0.3} -34 Z`, cor);
    // Gaiola: dois andares, rede em cada vão.
    T.caminho('M-20 540 H470 L432 616 H-20 Z', 'viva'); T.ret(-20, 540, 492, 12, 'papel'); T.ret(-20, 300, 440, 18, 'viva2'); T.ret(-20, 414, 450, 16, 'papel'); T.ret(-20, 318, 430, 96, T.mistura('tinta', 'medio', 0.4)); T.ret(-20, 430, 440, 110, T.mistura('tinta', 'medio', 0.4)); T.ret(60, 252, 130, 50, 'papel'); T.ret(76, 264, 98, 24, T.escuro ? 'luz' : 'tinta'); T.ret(330, 220, 26, 82, 'tinta');
    for (const [y, h] of [[318, 96], [430, 110]]) { for (let x = 20; x < 440; x += 98) T.ret(x - 5, y, 10, h, 'papel'); for (let x = 20, k = 0; x < 330; x += 98, k++) T.caminho(`M${x} ${y + 20} q49 ${h * 0.8} 98 0 q-49 ${h * 0.36} -98 0 Z`, ['viva', 'luz', 'viva2', 'papel'][(k + (y > 400 ? 2 : 0)) % 4]); } T.meio('VAGAROSA II', 210, 562, 200, 30, 'papel');
    // Trapiche com estacas e corda.
    T.piso(624, T.mistura('longe', T.escuro ? 'tinta' : 'papel', 0.22), { passo: 110, fy: 420 }); T.ret(-10, 616, 1620, 16, T.mistura('longe', 'tinta', 0.45)); for (const x of [510, 800, 1100, 1390]) { T.ret(x - 17, 560, 34, 116, T.mistura('longe', 'tinta', 0.55)); T.ret(x - 21, 552, 42, 16, 'papel'); } for (const [a, b] of [[510, 800], [800, 1100], [1100, 1390]]) T.fio(a, 590, b, 590, 20, 'papel', 7);
    // Banca do peixe.
    for (const x of [1226, 1530]) T.ret(x - 6, 330, 12, 340, 'tinta'); T.toldo(1220, 300, 316, 92, { abre: 24 }); T.ret(1210, 548, 340, 20, 'papel'); T.ret(1226, 568, 308, 110, 'viva2'); T.sombreado(1226, 568, 308, 110, 0.4, 'baixo', { passo: 9 }); T.meio(['PEIXE DE HOJE.', 'O DE ONTEM JÁ FOI.'], 1246, 584, 268, 62, 'papel');
    for (let i = 0; i < 4; i++) { const x = 1262 + i * 82; T.risco([[x, 400], [x, 432]], 'papel', 3); T.g.save(); g.translate(x, 432); g.rotate(1.57); T.molde('M0 0 q34 -26 74 -2 l18 -14 v32 l-18 -14 q-40 24 -74 -2 Z', 0, 0, 1, i % 2 ? 'papel' : T.mistura('papel', 'viva2', 0.4)); T.circ(16, -3, 3.5, 'tinta'); g.restore(); }
  },

  // Praça do interior: coreto, banco e a viola encostada.
  campo(T) {
    const { g } = T, grama = T.mistura(T.mato, 'tinta', T.escuro ? 0.5 : 0.2), cal = T.mistura('papel', 'longe', T.escuro ? 0.4 : 0.06);
    T.astro(760, 280, 62); fundo(T, 'campo', 556, { alto: 270 }); T.ret(-10, 550, 1620, 100, grama); T.piso(622, T.mistura('longe', 'papel', T.escuro ? 0.06 : 0.36), { passo: 320, fy: 400 }); T.reticula(0, 622, 1600, 280, 'tinta', (u, v) => 0.04 + v * 0.22, { passo: 13 }); T.ret(-10, 616, 1620, 10, 'papel');
    // Coreto.
    T.ret(1176, 560, 360, 82, cal); T.meio(['HOJE: VIOLA.', 'AMANHÃ: VIOLA.'], 1238, 576, 276, 56, 'viva'); T.ret(1160, 550, 392, 16, 'papel'); for (const x of [1192, 1284, 1420, 1512]) T.ret(x - 7, 330, 14, 222, cal); for (let x = 1200; x < 1510; x += 22) if (x < 1290 || x > 1412) T.ret(x, 492, 5, 60, cal); T.ret(1186, 484, 106, 10, cal); T.ret(1414, 484, 106, 10, cal);
    const teto = T.caminho('M1140 336 Q1250 300 1310 226 Q1330 196 1356 178 Q1382 196 1402 226 Q1462 300 1572 336 Z', 'viva'); T.sombreado(1356, 176, 220, 160, 0.45, 'dir', { dentro: teto }); T.ret(1150, 330, 412, 16, 'papel'); T.ret(1352, 140, 8, 42, 'tinta'); T.caminho('M1360 146 h30 l-8 10 l8 10 h-30 Z', 'viva2'); for (let i = 0; i < 9; i++) T.caminho(`M${1150 + i * 45.7} 346 h45.7 q-23 26 -45.7 0 Z`, 'papel');
    T.lampadas(1160, 356, 1552, 356, 6, { n: 7, t: 7 });
    // Árvore, banco e viola.
    const copa = new Path2D(); for (const [x, y, r] of [[60, 260, 120], [190, 190, 130], [310, 270, 104], [180, 320, 110]]) { copa.moveTo(x + r, y); copa.arc(x, y, r, 0, 7); } T.caminho('M150 640 q18 -120 0 -300 h64 q-16 170 22 300 Z', 'tinta'); T.caminho(copa, T.mistura(T.mato, 'tinta', 0.42)); T.reticula(-60, 60, 480, 370, 'tinta', (u, v) => Math.max(0, v * 0.7 + u * 0.3 - 0.25), { passo: 12, dentro: copa }); for (const [x, y] of [[90, 230], [190, 140], [270, 260], [150, 320], [330, 240], [30, 320]]) { T.circ(x, y, 9, T.flor); T.circ(x + 11, y + 6, 7, T.flor); }
    banco(T, 80, 668, 250); viola(T, 372, 684, 220);
  },

  // Ladeira da cidade das minas: casario subindo e o vagonete descansando.
  minas(T) {
    const chao = T.mistura('chao', 'longe', 0.3), pedra = T.mistura('medio', 'tinta', 0.35);
    T.astro(900, 260, 56); fundo(T, 'minas', 606, { alto: 350 }); chamine(T, 1050, 570, 330, T.mistura('perto', 'tinta', 0.2)); chamine(T, 1128, 570, 250, T.mistura('perto', 'tinta', 0.2));
    // Casario que sobe a ladeira: cada porta um degrau acima.
    [[-40, 470, 'viva2'], [84, 508, 'viva'], [212, 546, T.mistura('viva2', 'papel', 0.45)], [340, 584, 'viva']].forEach(([x, y, cor], i) => casarao(T, x, y, 132, 210 - i * 6, cor)); T.forma([[-10, 466], [90, 470], [480, 590], [620, 622], [620, 660], [-10, 660]], T.mistura('longe', 'papel', T.escuro ? 0.05 : 0.25)); for (let i = 0; i < 8; i++) T.risco([[20 + i * 70, 486 + i * 20], [-10 + i * 76, 640]], chao, 4);
    T.ret(-10, 606, 1620, 310, chao); T.reticula(0, 606, 1600, 300, 'tinta', (u, v) => 0.1 + v * 0.32, { passo: 13 });
    // Boca da mina, escorada.
    const morro = T.caminho('M1130 640 Q1210 380 1400 330 Q1520 300 1620 330 V640 Z', pedra); T.reticula(1130, 300, 500, 340, 'tinta', (u, v) => 0.12 + 0.5 * v * u, { passo: 11, dentro: morro }); T.caminho('M1340 640 V500 Q1440 400 1540 500 V640 Z', 'tinta'); const pau = T.mistura('longe', 'papel', 0.25); T.ret(1322, 486, 24, 156, pau); T.ret(1534, 486, 24, 156, pau); T.ret(1306, 470, 268, 24, pau); T.lampadas(1340, 500, 1540, 500, 10, { n: 3, t: 8, acesas: true }); T.ret(1340, 392, 200, 66, 'papel'); T.meio(['OURO: ACABOU', 'CAFÉ: TEM'], 1354, 401, 172, 48, 'tinta');
    // Trilho e vagonete.
    for (let x = -10; x < 1620; x += 58) T.ret(x, 660, 34, 12, T.mistura('longe', 'tinta', 0.55)); T.ret(-10, 652, 1620, 8, 'papel'); T.ret(-10, 676, 1620, 9, 'papel');
    T.caminho('M1172 556 h160 l-22 74 h-116 Z', 'viva'); T.ret(1164, 548, 176, 14, 'papel'); for (const [x, y, r] of [[1204, 540, 20], [1238, 528, 26], [1276, 534, 24], [1306, 542, 16]]) T.circ(x, y, r, T.mistura('tinta', 'longe', 0.3)); T.circ(1240, 522, 7, 'luz'); T.circ(1284, 536, 6, 'luz'); T.ret(1164, 548, 176, 14, 'papel'); for (const x of [1212, 1290]) { T.circ(x, 638, 19, 'tinta'); T.circ(x, 638, 7, 'papel'); }
    placaDePau(T, 74, 536, 240, 98, ['LADEIRA DO', 'SEM FÔLEGO'], 'tinta', 684);
  },

  // Parque no meio dos prédios: lago, pedalinho e pato bem alimentado.
  cidade(T) {
    const grama = T.mistura(T.mato, 'tinta', T.escuro ? 0.45 : 0.15);
    T.astro(980, 230, 54, T.escuro ? 'papel' : 'luz'); fundo(T, 'cidade', 500, { alto: 380 }); for (let i = 0; i < 18; i++) T.circ(-20 + i * 96, 500, 38 + (i * 23) % 26, T.mistura(T.mato, 'tinta', 0.6)); T.ret(-10, 494, 1620, 420, grama);
    T.caminho('M250 566 Q330 510 800 512 T1360 560 Q1390 618 1100 626 T430 622 Q220 612 250 566 Z', T.agua); T.caminho('M250 566 Q330 510 800 512 T1360 560', 'papel', { traco: 5, a: 0.8 }); for (let i = 0; i < 16; i++) { const w = T.entre(30, 110); T.ret(T.entre(380, 1180), T.entre(532, 606), w, 4, i % 3 ? 'papel' : 'luz', 0.6); }
    pedalinho(T, 660, 580, 1, 'papel'); pedalinho(T, 1010, 560, 0.7, 'viva');
    T.piso(652, T.mistura('longe', 'papel', T.escuro ? 0.1 : 0.42), { passo: 400, fy: 460 }); T.ret(-10, 646, 1620, 10, 'papel');
    T.arvore(110, 660, 470, T.mistura(T.mato, 'tinta', 0.42)); T.arvore(1510, 650, 430, T.mistura(T.mato, 'tinta', 0.42)); banco(T, 190, 690, 250); for (const x of [470, 1190]) { T.ret(x - 6, 330, 12, 330, 'tinta'); if (T.escuro) T.astro(x, 316, 22, 'luz', 3); else T.circ(x, 316, 22, 'papel'); T.ret(x - 14, 336, 28, 10, 'tinta'); }
    placaDePau(T, 1244, 430, 290, 140, ['NÃO ALIMENTE', 'OS PATOS.', 'JÁ JANTARAM.'], 'tinta', 670); for (const [x, y, s] of [[1236, 690, 1], [1300, 700, 0.85], [1356, 696, 0.7]]) pato(T, x, y, s);
  },
};

export const PASSEIO = { passeio(T, c, p) { (PASSEIOS[p.paisagem] || PASSEIOS.cidade)(T, c, p); } };

// ---------- mobília de praça ----------
function placaDePau(T, x, y, w, h, texto, pau, pe = 660) { for (const a of [0.16, 0.8]) T.ret(x + w * a, y - 14, 13, pe - y + 14, pau); T.ret(x, y, w, h, 'papel'); T.ret(x, y, w, 9, 'viva'); T.meio(texto, x + 18, y + 22, w - 36, h - 36, 'tinta'); }
function banco(T, x, y, w) { for (const q of [0.1, 0.86]) { T.ret(x + w * q, y - 96, 11, 96, 'tinta'); T.ret(x + w * q - 14, y - 42, 38, 9, 'tinta'); } for (const d of [92, 70, 46]) T.ret(x, y - d, w, 15, T.mistura('longe', 'papel', T.escuro ? 0.15 : 0.4)); }
function quiosque(T, x, y, w, texto) {
  T.ret(x + 14, y - 236, w - 28, 120, T.mistura('tinta', 'medio', 0.3)); if (T.escuro) T.reticula(x + 14, y - 236, w - 28, 120, 'luz', (u, v) => 0.8 * (1 - v), { passo: 8 }); for (const q of [0.04, 0.92]) T.ret(x + w * q, y - 250, 12, 250, 'papel'); T.ret(x, y - 124, w, 18, 'papel'); T.ret(x + 12, y - 106, w - 24, 112, 'viva2'); T.sombreado(x + 12, y - 106, w - 24, 112, 0.4, 'baixo'); T.meio(texto, x + 40, y - 92, w - 80, 72, 'papel');
  for (let i = 0; i < 5; i++) T.circ(x + 52 + i * 27, y - 140, 18, T.mistura(T.mato, i % 2 ? 'tinta' : 'papel', 0.2)); for (let i = 0; i < 2; i++) T.circ(x + 80 + i * 54, y - 166, 18, T.mistura(T.mato, 'tinta', 0.1)); T.risco([[x + 246, y - 128], [x + 262, y - 190]], 'papel', 5); T.circ(x + 240, y - 142, 20, T.mato); T.toldo(x - 6, y - 330, w + 12, 100, { abre: 28 });
}
function barraca(T, x, y, w, cores, texto) {
  for (const q of [0.03, 0.94]) T.ret(x + w * q, y - 280, 11, 280, 'tinta'); T.ret(x - 6, y - 112, w + 12, 16, 'papel'); T.ret(x + 6, y - 96, w - 12, 96, cores[0]); T.sombreado(x + 6, y - 96, w - 12, 96, 0.42, 'baixo'); T.meio(texto, x + 30, y - 80, w - 60, 50, 'papel');
  [[0.18, T.flor], [0.5, T.mato], [0.82, 'luz']].forEach(([q, cor]) => { const monte = new Path2D(); for (const [dx, dy] of [[-28, 0], [0, 0], [28, 0], [-14, -22], [14, -22], [0, -44]]) { const f = new Path2D(); f.arc(x + w * q + dx, y - 128 + dy, 15, 0, 7); monte.addPath(f); } T.caminho(monte, cor); T.sombreado(x + w * q - 44, y - 190, 88, 76, 0.3, 'baixo', { passo: 7, dentro: monte }); }); T.toldo(x - 4, y - 350, w + 8, 112, { cores, abre: 30 });
}
function pedalinho(T, x, y, s, cor) { T.molde('M-60 0 Q-70 -34 -30 -38 H26 Q40 -40 36 -70 Q30 -100 52 -104 Q76 -104 74 -82 L92 -76 L72 -70 Q62 -66 66 -34 Q66 -4 40 0 Z', x, y, s, cor); T.molde('M72 -82 L96 -75 L72 -70 Z', x, y, s, T.flor); T.circ(x + 60 * s, y - 88 * s, 3.5 * s, 'tinta'); T.molde('M-44 -18 Q-30 -46 14 -30 Q-10 -8 -44 -18 Z', x, y, s, T.mistura(cor, 'tinta', 0.25)); }
function pato(T, x, y, s) { T.molde('M-30 -6 Q-34 -30 -4 -28 Q8 -28 8 -42 Q8 -60 24 -60 Q38 -58 36 -44 Q34 -34 30 -26 Q32 0 4 0 H-14 Q-26 0 -30 -6 Z', x, y, s, 'papel'); T.molde('M36 -50 L54 -45 L36 -40 Z', x, y, s, T.flor); T.circ(x + 26 * s, y - 49 * s, 2.6 * s, 'tinta'); T.risco([[x - 4 * s, y], [x - 4 * s, y + 9 * s]], T.flor, 3); T.risco([[x + 8 * s, y], [x + 8 * s, y + 9 * s]], T.flor, 3); }

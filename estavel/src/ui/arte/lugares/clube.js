// O trabalho: peneira, centro de treinamento, vestiário, túnel, clínica e hotel.
import { bola, camisa, parede, pendente, quadro, relogio } from './pecas.js';
import { fundo } from './paisagens.js';

// Cor do clube, quando a cena manda uma.
const doClube = (p) => p.cor ?? 'viva';

export const CLUBE = {
  // A arquibancadinha depois da peneira. p.numero: o papel que ficou para trás.
  arquibancada(T, c, p) {
    const cimento = T.mistura('longe', 'papel', 0.32), piso = T.mistura(cimento, 'papel', 0.5), { g } = T;
    T.astro(560, 262, 62); T.serra(420, 150, 'longe', { n: 6 });
    for (const [x, h] of [[-10, 260], [96, 200], [1260, 220], [1380, 290], [1500, 230], [1590, 270]]) T.arvore(x, 420, h, T.mistura(T.mato, 'tinta', 0.55));
    const alto = T.poste(1160, 420, 350); T.ret(1112, 58, 96, 40, 'tinta'); for (let i = 0; i < 4; i++) T.circ(1127 + i * 22, 78, 8, T.escuro ? 'luz' : 'papel'); T.fiacao(alto, alto.map(([x, y]) => [x + 560, y + 40]), 20);
    // Parapeito de trás e a faixa que já soltou de um lado.
    T.ret(-10, 330, 1620, 74, 'medio'); T.ret(-10, 322, 1620, 12, piso); T.sombreado(-10, 334, 1620, 70, 0.4, 'baixo');
    // Cinco degraus e acabou: é pequena mesmo. Pisada clara, espelho escuro, um lado na sombra.
    T.ret(-10, 402, 1620, 246, T.mistura(T.mato, 'tinta', 0.5)); T.sombreado(-10, 402, 1620, 246, 0.4, 'baixo', { passo: 11 });
    for (let i = 0; i < 5; i++) {
      const y = 384 + i * 52, x = 150 - i * 12, w = 1300 + i * 24; T.ret(x, y, w, 54, T.mistura(cimento, 'tinta', 0.14)); T.sombreado(x, y + 16, w, 38, 0.24, 'baixo', { passo: 8 }); T.ret(x, y, w, 17, piso);
      T.ret(1112, y - 4, 96, 30, T.mistura(piso, 'tinta', 0.2)); T.ret(1112, y - 4, 96, 9, 'papel'); T.ret(1112, y + 24, 96, 9, 'papel');
    }
    for (const x of [170, 420, 1000, 1250, 1430]) T.ret(x - 5, 262, 10, 124, 'tinta'); T.ret(166, 262, 1268, 9, 'tinta');
    g.save(); g.translate(168, 268); g.rotate(0.19); T.ret(0, 0, 372, 92, 'viva'); T.sombreado(0, 0, 372, 92, 0.3, 'baixo'); T.meio('PENEIRA HOJE', 26, 16, 320, 60); g.restore(); T.risco([[532, 342], [520, 268]], 'tinta', 4);
    T.ret(-10, 644, 1620, 270, T.mistura('longe', 'tinta', 0.25)); T.reticula(0, 650, 1600, 250, 'tinta', (u, v) => 0.08 + v * 0.4, { passo: 13 }); T.risco([[-10, 672], [1610, 666]], 'papel', 7, 0.85);
    // O número de papel, com um alfinete só.
    g.save(); g.translate(1326, 552); g.rotate(-0.13); T.ret(-68, -44, 150, 112, 'tinta', 0.45); T.forma([[-78, -56], [72, -56], [72, 34], [50, 56], [-78, 56]], 'papel'); T.forma([[72, 34], [50, 56], [48, 32]], T.mistura('papel', 'tinta', 0.35)); T.meio(String(p.numero ?? 41), -52, -38, 96, 76, 'viva'); T.risco([[-70, -46], [-52, -52]], 'tinta', 4); g.restore();
  },

  // O centro de treinamento, cedo demais para todo mundo menos um.
  ct(T, c, p) {
    const cor = doClube(p), grama = T.mistura(T.mato, 'tinta', T.escuro ? 0.5 : 0.22), faixa = T.mistura(grama, 'tinta', 0.16), P = T.fuga(800, 470), { g } = T;
    T.astro(1010, 330, 56); T.serra(560, 200, 'longe', { n: 6 }); for (let i = 0; i < 15; i++) T.circ(540 + i * 78, 556, 40 + (i * 37) % 26, T.mistura(T.mato, 'tinta', 0.62));
    // Gramado em faixas, linha de fundo e a trave lá longe.
    T.ret(-10, 560, 1620, 350, grama); for (let i = -9; i < 9; i += 2) T.forma([P(800 + i * 300, 910, 4.9), P(1100 + i * 300, 910, 4.9), P(1100 + i * 300, 910), P(800 + i * 300, 910)], faixa);
    T.risco([[-10, 584], [1610, 584]], 'papel', 4, 0.9); T.risco([[640, 584], [560, 640], [1040, 640], [960, 584]], 'papel', 5, 0.9); T.trave(726, 584, 148, 62, { esp: 6 });
    for (const x of [620, 1130]) { T.forma([[x - 8, 566], [x - 4, 170], [x + 4, 170], [x + 8, 566]], 'tinta'); T.ret(x - 46, 134, 92, 46, 'tinta'); for (let i = 0; i < 6; i++) { const lx = x - 30 + (i % 3) * 30, ly = 146 + (i > 2) * 22; if (T.escuro) T.astro(lx, ly, 8, 'luz', 3.2); else T.circ(lx, ly, 8, 'papel'); } }
    // Prédio baixo, com a torre do relógio.
    const predio = T.mistura('papel', 'longe', T.escuro ? 0.62 : 0.2);
    T.ret(-10, 372, 420, 196, predio); T.ret(-10, 352, 470, 26, 'tinta'); T.ret(-10, 420, 400, 72, 'tinta'); for (let i = 0; i < 6; i++) T.ret(2 + i * 64, 428, 54, 56, T.escuro ? (i % 3 === 1 ? 'luz' : 'medio') : 'viva2'); T.sombreado(-10, 378, 420, 190, 0.3, 'baixo'); T.ret(-10, 540, 420, 28, cor);
    T.ret(392, 214, 122, 354, cor); T.sombreado(392, 214, 122, 354, 0.42); T.meio('CT', 410, 354, 86, 70); relogio(T, 453, 288, 44, ...{ madrugada: [5, 12], manha: [9, 0], tarde: [16, 30], noite: [20, 0] }[c.hora]);
    // Cones do treino e a bola esquecida.
    [[96, 664, 58], [212, 652, 50], [312, 642, 44], [398, 634, 38]].forEach(([x, y, h]) => { T.forma([[x - h * 0.36, y], [x - h * 0.07, y - h], [x + h * 0.07, y - h], [x + h * 0.36, y]], T.flor); T.forma([[x - h * 0.25, y - h * 0.32], [x - h * 0.16, y - h * 0.58], [x + h * 0.16, y - h * 0.58], [x + h * 0.25, y - h * 0.32]], 'papel'); T.ret(x - h * 0.46, y - 4, h * 0.92, 8, T.flor); });
    if (c.hora === 'madrugada') neblina(T, 0.58); else if (c.hora === 'manha') neblina(T, 0.16);
    bola(T, 830, 654, 20);
    // Portão de ferro e a placa de horário.
    for (const x of [1196, 1588]) { T.ret(x - 24, 262, 48, 444, T.mistura(cor, 'tinta', 0.15)); T.ret(x - 32, 246, 64, 20, 'papel'); }
    for (let x = 1240; x < 1570; x += 34) { T.ret(x - 4, 296, 8, 400, 'tinta'); T.forma([[x - 9, 300], [x, 272], [x + 9, 300]], 'tinta'); } T.ret(1216, 330, 352, 10, 'tinta'); T.ret(1216, 610, 352, 12, 'tinta');
    T.ret(1244, 382, 296, 142, 'papel'); T.ret(1244, 382, 296, 12, cor); T.escrito(['O CT ABRE ÀS 6H.', 'O CAPITÃO, ÀS 5H.'], 1266, 412, 252, 92, 'tinta');
  },

  // Vestiário. p.cor: a camisa do clube.
  vestiario(T, c, p) {
    const cor = doClube(p), par = parede(T, 0.55), movel = T.mistura('longe', 'tinta', 0.45), dentro = T.mistura(movel, 'tinta', 0.5);
    T.ret(-10, -10, 1620, 700, par); T.ret(-10, 104, 1620, 26, cor); T.sombreado(0, 0, 1600, 440, 0.24, 'cima', { passo: 14 });
    T.piso(640, T.mistura('papel', 'longe', T.escuro ? 0.7 : 0.35), { xadrez: true, passo: 150, linha: T.mistura('longe', 'tinta', T.escuro ? 0.6 : 0.25) });
    // Nichos: prateleira, gancho e a camisa de quem senta ali.
    [[-24, 5], [146, 10], [316, 8], [1114, 7], [1284, 9], [1454, 1]].forEach(([x, n], i) => {
      T.ret(x, 158, 170, 470, movel); T.ret(x + 12, 170, 146, 62, dentro); T.ret(x + 12, 246, 146, 322, dentro); T.sombreado(x + 12, 246, 146, 322, 0.5, 'cima', { passo: 9 });
      if (i === 1) T.ret(x + 30, 206, 70, 26, 'papel'); if (i === 4) bola(T, x + 60, 206, 26); if (i === 5 || i === 0) T.caminho(`M${x + 36} 232 v-34 q36 -20 72 0 v34 Z`, 'viva2');
      camisa(T, x + 85, 290, 178, cor, { numero: n }); T.ret(x + 40, 540, 40, 24, 'papel'); T.ret(x + 88, 540, 40, 24, 'papel'); T.ret(x + 40, 558, 88, 8, 'viva2');
    });
    T.ret(-10, 588, 500, 22, 'papel'); T.ret(1110, 588, 500, 22, 'papel'); for (const x of [20, 236, 452, 1140, 1360, 1570]) T.ret(x, 610, 16, 70, 'tinta');
    // O quadro tático: muita seta para uma instrução só.
    const lousa = T.mistura(T.mato, 'tinta', 0.5); T.ret(560, 142, 480, 316, 'papel'); T.ret(574, 156, 452, 288, lousa); T.sombreado(574, 156, 452, 288, 0.35, 'baixo', { passo: 11 });
    const { g } = T; g.strokeStyle = T.tom('papel', 0.6); g.lineWidth = 3; g.strokeRect(592, 172, 416, 210); g.beginPath(); g.moveTo(800, 172); g.lineTo(800, 382); g.moveTo(838, 277); g.arc(800, 277, 38, 0, 7); g.stroke(); g.strokeRect(592, 226, 52, 102); g.strokeRect(956, 226, 52, 102);
    for (const [d, x, y, an] of [['M640 340 C700 180 760 420 850 236', 850, 236, -1.1], ['M700 210 C820 160 760 350 930 330', 930, 330, -0.15], ['M752 356 q-40 -100 60 -120 t80 -34', 892, 202, -0.4]]) { T.caminho(d, 'luz', { traco: 5 }); T.forma([[x + Math.cos(an) * 16, y + Math.sin(an) * 16], [x + Math.cos(an + 2.3) * 14, y + Math.sin(an + 2.3) * 14], [x + Math.cos(an - 2.3) * 14, y + Math.sin(an - 2.3) * 14]], 'luz'); }
    for (const [x, y] of [[640, 340], [700, 210], [752, 356], [690, 280]]) T.circ(x, y, 9, cor); for (const [x, y] of [[880, 270], [836, 340], [940, 220]]) { T.risco([[x - 8, y - 8], [x + 8, y + 8]], 'papel', 4); T.risco([[x + 8, y - 8], [x - 8, y + 8]], 'papel', 4); }
    T.meio('OU SEJA: TOCA E SAI', 640, 396, 320, 32, 'papel');
    T.ret(540, 40, 520, 16, T.escuro ? 'luz' : 'papel'); for (const x of [580, 1020]) T.risco([[x, -10], [x, 42]], 'tinta', 3); if (T.escuro) T.reticula(420, 56, 760, 200, 'luz', (u, v) => 0.5 * (1 - v) * (1 - Math.abs(u - 0.5) * 1.8), { passo: 9, a: 0.6 });
  },

  // Túnel: tudo escuro, e o campo estourando de luz no fim. p.cor: a faixa da parede.
  tunel(T, c, p) {
    const cor = doClube(p), { g } = T, P = T.fuga(800, 400), F = 2.4, q = (a, b, z0, z1, cr, al) => T.forma([P(...a, z0), P(...b, z0), P(...b, z1), P(...a, z1)], cr, al);
    const [x0, y0] = P(-60, -90, F), [x1, y1] = P(1660, 900, F), boca = new Path2D(); boca.rect(x0, y0, x1 - x0, y1 - y0);
    T.ret(-10, -10, 1620, 920, 'tinta');
    q([-60, -90], [-60, 900], 1, F, T.mistura('tinta', 'medio', 0.4)); q([1660, -90], [1660, 900], 1, F, T.mistura('tinta', 'medio', 0.6)); q([-60, 900], [1660, 900], 1, F, T.mistura('tinta', 'chao', 0.5));
    for (const x of [-60, 1660]) { q([x, 560], [x, 640], 1, F, cor); q([x, 660], [x, 674], 1, F, 'papel'); }
    for (const z of [1.14, 1.4, 1.8]) { T.risco([P(-60, 900, z), P(-60, -90, z), P(1660, -90, z), P(1660, 900, z)], 'tinta', 26 / z); }
    // Lá fora: céu, arquibancada cheia, gramado e refletor.
    T.vao(boca, () => {
      const W = x1 - x0; T.caminho(`M${x0} 350 Q800 300 ${x1} 350 V500 H${x0} Z`, T.mistura('medio', 'tinta', 0.4));
      for (let j = 0; j < 7; j++) for (let i = 0; i < 46; i++) if (T.r() < 0.9) { const u = (i + 0.5 + (j % 2) * 0.5) / 46; T.circ(x0 + W * u, 356 + j * 19 - Math.sin(u * Math.PI) * (24 - j * 3) + T.entre(-3, 3), 6.4, T.r() < 0.55 ? T.mistura(cor, 'tinta', 0.25) : T.um(['papel', 'viva2', T.mistura('longe', 'papel', 0.3)])); }
      T.ret(x0, 486, W, 16, 'papel'); T.ret(x0, 502, W, 120, T.mistura(T.mato, 'luz', 0.18)); T.risco([[x0, 540], [x1, 540]], 'papel', 5); T.risco([[800, 540], [800, 620]], 'papel', 6);
      T.reticula(x0, y0, W, y1 - y0, 'luz', (u, v) => 0.6 * Math.max(0, 1 - Math.abs(v - 0.2) * 5.4), { passo: 14 });
      for (const x of [556, 1044]) { T.ret(x - 5, 300, 10, 70, 'tinta'); T.astro(x, 272, 40, 'luz', 2.6); T.ret(x - 54, 242, 108, 60, 'tinta'); for (let i = 0; i < 6; i++) T.circ(x - 34 + (i % 3) * 34, 258 + (i > 2) * 28, 12, 'luz'); }
    });

    // A luz entra pela boca: chão riscado de claro e bolinha em volta.
    T.forma([[x0 + 30, y1], [x1 - 30, y1], [1420, 910], [180, 910]], 'luz', 0.2);
    const W = x1 - x0, H = y1 - y0; g.save(); g.beginPath(); g.rect(-10, -10, 1620, 920); g.rect(x1, y0, -W, H); g.clip('evenodd');
    T.reticula(x0 - 420, y0 - 260, W + 840, H + 620, 'luz', (u, v) => { const x = x0 - 420 + u * (W + 840), y = y0 - 260 + v * (H + 620), d = Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, (y - y1) * 0.7)); return 0.8 * Math.max(0, 1 - d / 250) ** 1.6; }, { passo: 14 }); g.restore(); T.risco([[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]], 'luz', 9);
    // A viga baixa e o aviso.
    const [bx, by] = P(-60, -90, 1.42), larg = (800 - bx) * 2; T.ret(bx, by - 6, larg, 92, T.escuro ? 'luz' : cor);
    for (let i = 0; i < 7; i++) for (const s of [-1, 1]) { const x = 800 + s * (292 + i * 84); if (Math.abs(x - 800) + 60 < larg / 2) T.forma([[x, by + 86], [x + s * 26, by + 86], [x + s * 60, by - 6], [x + s * 34, by - 6]], 'tinta'); }
    T.ret(520, by - 6, 560, 92, 'papel'); T.meio('ABAIXE A CABEÇA', 548, by + 6, 504, 44, 'tinta'); T.meio('(SÓ AQUI)', 720, by + 56, 160, 20, 'viva');
  },

  // Fisioterapia: o joelho aceso manda na sala.
  clinica(T, c) {
    const par = parede(T, 0.8), azul = T.mistura('viva2', 'tinta', 0.35), { g } = T;
    T.ret(-10, -10, 1620, 700, par); T.ret(-10, 470, 1620, 180, T.mistura(par, 'viva2', 0.4)); T.ret(-10, 460, 1620, 10, 'papel'); T.reticula(0, 0, 1600, 460, 'tinta', (u, v) => 0.24 * Math.max(0, Math.hypot((u - 0.5) * 1.3, v - 0.7) - 0.3), { passo: 12 });
    T.piso(640, T.mistura('papel', 'longe', T.escuro ? 0.72 : 0.5), { xadrez: true, passo: 200, linha: T.mistura('longe', 'papel', T.escuro ? 0.1 : 0.3) });
    // Espaldar no meio, quieto.
    const pau = T.mistura('longe', 'papel', 0.35); for (let i = 0; i < 8; i++) T.ret(642, 196 + i * 48, 316, 13, pau); for (const x of [632, 792, 946]) T.ret(x, 166, 22, 474, T.mistura(pau, 'tinta', 0.2));
    // Janela com persiana sobre a maca.
    T.janela(96, 140, 280, 214, { cols: 1, pinta: () => { fundo(T, 'cidade', 360, { alto: 130, x0: 90, x1: 390 }); } }); for (let i = 0; i < 6; i++) T.ret(90, 140 + i * 17, 292, 9, 'papel');
    T.ret(20, 516, 400, 40, azul); T.ret(20, 506, 400, 14, 'papel'); T.forma([[20, 516], [96, 516], [70, 424], [20, 416]], azul); T.ret(20, 408, 58, 16, 'papel'); T.risco([[76, 556], [120, 690]], 'tinta', 12); T.risco([[364, 556], [320, 690]], 'tinta', 12); T.ret(96, 628, 250, 9, 'tinta');
    ['viva', 'papel', 'viva2'].forEach((cor, i) => T.ret(264 + i * 5, 486 - i * 18, 96 - i * 8, 18, cor));   // toalhas dobradas
    // Negatoscópio: joelho de frente e de lado.
    T.reticula(1130, 70, 460, 430, 'luz', (u, v) => 0.7 * Math.max(0, 1 - Math.hypot((u - 0.5) * 2, (v - 0.5) * 2)), { passo: 10 });
    T.ret(1186, 128, 350, 300, 'tinta'); T.ret(1200, 142, 322, 272, T.mistura('viva2', 'tinta', 0.62)); T.ret(1357, 142, 8, 272, 'tinta');
    const osso = (d) => { const o = T.caminho(d, 'papel'); T.reticula(1200, 142, 322, 272, azul, (u, v) => 0.34 + 0.2 * Math.sin(u * 40), { passo: 7, dentro: o }); };
    osso('M1258 142 h42 q-2 60 8 88 q18 20 6 36 q-14 14 -34 4 q-22 10 -36 -4 q-10 -18 8 -36 q8 -30 6 -88 Z'); osso('M1244 288 q34 10 72 0 q8 22 -14 38 l-4 88 h-36 l-4 -88 q-22 -16 -14 -38 Z'); T.circ(1280, 246, 17, 'papel');
    osso('M1424 142 h40 q-4 50 4 84 q14 26 -10 42 q-28 8 -38 -16 q6 -50 4 -110 Z'); osso('M1416 290 q30 -8 52 2 q2 24 -14 38 l-6 84 h-32 l4 -84 q-10 -16 -4 -40 Z'); T.caminho('M1408 226 q-18 18 -4 42 q14 -10 12 -40 Z', 'viva');
    T.ret(1244, 440, 236, 42, 'papel'); T.meio('VOLTA QUANDO ELE QUISER', 1256, 450, 212, 22, 'tinta');
    // A bola de pilates, com o humor da casa.
    const X = 1360, Y = 596, R = 88; T.circ(X, Y, R, 'viva'); const disco = new Path2D(); disco.arc(X, Y, R, 0, 7); T.reticula(X - R, Y - R, R * 2, R * 2, 'tinta', (u, v) => Math.max(0, Math.hypot(u - 0.36, v - 0.3) - 0.36) * 0.9, { passo: 9, dentro: disco });
    T.circ(X - 30, Y - 20, 9, 'tinta'); T.circ(X + 24, Y - 20, 9, 'tinta'); T.caminho(`M${X - 40} ${Y + 16} q36 40 74 0`, 'tinta', { traco: 7 }); g.save(); g.translate(X + 44, Y - 54); g.rotate(0.7); T.ret(-24, -9, 48, 18, 'papel'); T.ret(-8, -9, 16, 18, T.mistura('papel', 'viva', 0.35)); g.restore();
    pendente(T, 800, 66, 120, { cor: 'viva2', abre: 380, desce: 560 });
  },

  // Concentração: duas camas, um que dorme abraçado na bola e outro que não dorme.
  hotel(T, c, p) {
    const par = parede(T, 0.5), manta = T.mistura('viva2', 'tinta', 0.25);
    T.ret(-10, -10, 1620, 700, par); T.reticula(0, 0, 1600, 640, 'tinta', (u, v) => 0.44 * Math.max(0, Math.abs(u - 0.5) * 1.5 - 0.2 + (0.4 - v) * 0.3), { passo: 12 }); T.piso(640, T.mistura('viva', 'tinta', 0.66), { passo: 400 });
    T.janela(560, 128, 480, 334, { esp: 18, cols: 3, pinta: () => { T.astro(700, 210, 34, T.escuro ? 'papel' : 'luz', 2); fundo(T, p.paisagem, 420, { alto: 180, x0: 550, x1: 1050 }); for (let x = 556; x < 1040;) { const w = T.entre(50, 90); T.predio(x, 470, w, T.entre(50, 130), 'perto', { acesas: T.escuro ? 0.5 : 0.1 }); x += w + 4; } } });
    for (const s of [-1, 1]) { const x = 800 + s * 262; for (let i = 0; i < 3; i++) T.caminho(`M${x + s * i * 26} 104 q${s * -8} 200 ${s * 4} 410 h${s * 24} v-410 Z`, i % 2 ? T.mistura('viva', 'tinta', 0.25) : 'viva'); } T.ret(500, 92, 600, 14, 'tinta');
    // Mesinha com o rádio-relógio: a hora não ajuda.
    T.ret(728, 560, 150, 14, 'papel'); T.ret(742, 574, 122, 80, T.mistura('longe', 'tinta', 0.5)); T.ret(796, 606, 14, 8, 'papel'); T.ret(756, 514, 94, 46, 'tinta'); T.meio({ madrugada: '03:12', noite: '23:48', manha: '06:59', tarde: '14:05' }[c.hora], 765, 523, 76, 28, 'viva');
    for (const s of [-1, 1]) {
      const X = (a) => 800 + s * a, cama = (a, y, w, h, cor) => T.ret(s < 0 ? X(a + w) : X(a), y, w, h, cor);
      cama(770, 366, 40, 300, T.mistura('longe', 'tinta', 0.5)); cama(340, 540, 440, 70, 'papel'); cama(340, 600, 440, 50, T.mistura('longe', 'tinta', 0.35)); cama(352, 646, 16, 34, 'tinta');
      T.caminho(`M${X(770)} 540 v-24 q${-s * 8} -30 ${-s * 50} -28 q${-s * 70} -4 ${-s * 74} 30 q0 22 ${s * 10} 22 Z`, 'papel'); T.sombreado(s < 0 ? X(770) : X(646), 490, 124, 50, 0.3, 'baixo', { passo: 7 });
      // Arandela.
      T.ret(X(690) - 5, 276, 10, 50, 'tinta'); T.forma([[X(690) - 22, 246], [X(690) + 22, 246], [X(690) + 36, 290], [X(690) - 36, 290]], T.escuro ? 'luz' : 'papel'); if (T.escuro) T.facho(X(690), 290, 120, 230);
    }
    // Esquerda: a bola debaixo da coberta. Direita: lençol de quartel e máscara de dormir.
    bola(T, 140, 486, 42); const colcha = T.caminho('M196 548 q-10 -48 60 -52 q90 -8 208 34 q12 40 0 92 h-268 Z', manta); T.sombreado(190, 490, 290, 134, 0.42, 'baixo', { passo: 10, dentro: colcha }); T.caminho('M196 548 q-10 -48 60 -52 q14 -2 30 0 q-46 14 -44 54 v72 h-46 Z', 'papel');
    T.ret(1132, 532, 330, 76, manta); T.ret(1430, 532, 34, 76, 'papel'); T.sombreado(1132, 532, 330, 76, 0.42, 'baixo', { passo: 10 }); T.caminho('M1490 486 q26 -10 52 0 q4 24 -16 24 q-8 0 -10 -8 q-2 8 -10 8 q-20 0 -16 -24 Z', 'tinta');
    quadro(T, 266, 176, 150, 106, { moldura: 'papel', torto: -0.07, esp: 10, fundo: T.mistura('viva2', 'papel', 0.35), pinta: (w, h) => { T.ret(0, h * 0.62, w, h, 'viva2'); T.forma([[w * 0.3, h * 0.6], [w * 0.75, h * 0.6], [w * 0.64, h * 0.78], [w * 0.4, h * 0.78]], 'tinta'); T.forma([[w * 0.52, h * 0.12], [w * 0.52, h * 0.55], [w * 0.74, h * 0.55]], 'viva'); } });
    T.ret(1140, 186, 156, 84, 'papel'); T.meio(['CAFÉ ATÉ', 'AS 9H. SÉRIO.'], 1154, 198, 128, 60, 'tinta');
  },
};

// Neblina impressa: faixas de bolinha que engordam e somem.
function neblina(T, q) {
  for (const [y, h, f] of [[430, 130, 0], [520, 110, 2.2], [600, 130, 4.1]]) T.reticula(-10, y, 1620, h, 'papel', (u, v) => q * (0.55 + 0.45 * Math.sin(u * 7 + f)) * Math.sin(Math.PI * v) ** 1.5, { passo: 11, a: 0.9 });
}

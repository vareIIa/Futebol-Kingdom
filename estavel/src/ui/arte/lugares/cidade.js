// Pela cidade: ônibus, rodoviária, pensão e pista de kart.
import { bilhete, bola, camisa, gato, onibus, relogio, vaso } from './pecas.js';
import { fundo } from './paisagens.js';

export const CIDADE = {
  // Dentro do ônibus, com o bairro ficando para trás na janela.
  onibus(T) {
    const { g } = T, forro = T.mistura('papel', 'longe', T.escuro ? 0.55 : 0.3), lata = T.mistura('viva2', 'tinta', T.escuro ? 0.45 : 0.2);
    T.ret(-10, -10, 1620, 920, forro); T.ret(-10, 60, 1620, 14, T.mistura(forro, 'tinta', 0.25)); for (const x of [90, 560, 1030]) T.ret(x, 20, 330, 24, T.escuro ? 'luz' : 'papel');
    const vidro = new Path2D(); for (const x of [-46, 354, 754]) vidro.roundRect(x, 176, 364, 282, 26);
    T.vao(vidro, () => {
      T.astro(250, 268, 36, T.escuro ? 'papel' : 'luz', 2.2); T.morro(-60, 1160, 452, 190, { cor: 'medio', acesas: T.escuro ? 0.5 : 0.1, fileiras: 5, perfil: (u) => 0.3 + 0.7 * Math.sin(u * 5.2 + 0.6) ** 2 });
      for (const [x, w, h, t] of [[-20, 130, 84, 'viva'], [150, 150, 100, 'viva2'], [420, 170, 92, 'viva'], [640, 120, 104, 'tinta'], [800, 160, 86, 'viva'], [980, 150, 98, 'viva2']]) T.casinha(x, 462, w, h, T.mistura('papel', 'longe', 0.55), { telhado: t });
      const a = T.poste(560, 470, 260), b = T.poste(1010, 470, 260), d = T.poste(110, 470, 260); T.fiacao(d, a, 14); T.fiacao(a, b, 14);
      for (let i = 0; i < 15; i++) { const w = T.entre(90, 260); T.ret(T.entre(-60, 1000), T.entre(300, 450), w, 3.5, 'papel', 0.6); }   // risco de velocidade
    });
    g.strokeStyle = T.tom('tinta'); g.lineWidth = 13; g.stroke(vidro); for (const x of [-46, 354, 754]) T.ret(x, 256, 364, 8, 'tinta');
    T.ret(-10, 486, 1620, 190, lata); T.ret(-10, 516, 1620, 12, 'papel'); T.sombreado(-10, 528, 1620, 150, 0.4, 'baixo', { passo: 11 }); T.piso(672, T.mistura('longe', 'tinta', 0.55), { passo: 260, fy: 440 });
    // Barra de cima, alças balançando para o mesmo lado, barras de pé.
    T.ret(-10, 112, 1280, 14, 'luz'); for (let x = 60; x < 1240; x += 108) { T.forma([[x - 5, 114], [x + 5, 114], [x - 8, 176], [x - 16, 176]], 'tinta'); g.strokeStyle = T.tom('papel'); g.lineWidth = 7; g.strokeRect(x - 30, 176, 34, 30); }
    for (const x of [440, 816]) { T.ret(x - 7, 118, 14, 580, T.escuro ? 'luz' : 'viva'); T.ret(x - 12, 392, 24, 22, 'tinta'); }
    // Bancos de lado e o pastel que sobrou para a volta.
    for (const x of [30, 226]) {
      T.ret(x + 60, 620, 20, 80, 'tinta'); const enc = T.caminho(`M${x} 616 q-12 -150 6 -196 q10 -22 34 -18 q18 6 16 30 l-4 126 h98 q22 4 20 30 q-4 26 -30 28 Z`, 'viva'); T.sombreado(x - 10, 400, 190, 220, 0.42, 'baixo', { passo: 9, dentro: enc });
      T.caminho(`M${x + 12} 412 q12 -26 34 -8`, 'luz', { traco: 9 }); T.ret(x + 46, 552, 118, 12, T.mistura('viva', 'papel', 0.3));
    }
    const saco = T.forma([[306, 556], [312, 470], [320, 478], [330, 468], [342, 478], [354, 468], [366, 478], [376, 470], [384, 556]], 'papel'); T.meio('PASTEL', 318, 496, 54, 22, 'viva'); T.reticula(318, 520, 56, 36, 'longe', (u, v) => 0.8 * (1 - Math.hypot((u - 0.4) * 2, (v - 0.6) * 2)), { passo: 5 });
    // Divisória do motorista: a placa oficial e a resposta dele.
    T.ret(1236, -10, 380, 920, T.mistura(lata, 'tinta', 0.35)); T.ret(1236, -10, 16, 920, 'luz'); T.sombreado(1252, 0, 360, 700, 0.35, 'dir', { passo: 11 });
    T.ret(1282, 150, 290, 210, 'papel'); T.escrito(['FALE AO MOTORISTA', 'SOMENTE O', 'INDISPENSÁVEL'], 1302, 170, 250, 170, 'tinta'); for (const [x, y] of [[1292, 160], [1562, 160], [1292, 350], [1562, 350]]) T.circ(x, y, 4, 'viva');
    bilhete(T, ['BOM DIA', 'É INDISPENSÁVEL.'], 1310, 400, 222, 92, { torto: 0.05 });
    T.ret(1300, 560, 250, 150, 'tinta'); T.ret(1312, 572, 226, 20, 'viva'); T.meio('TROCO MÁXIMO: PACIÊNCIA', 1322, 608, 206, 24, 'luz');
  },

  // A chegada. p.cidade: o nome no painel (comprido quebra em duas linhas) · p.paisagem: o que há atrás.
  rodoviaria(T, c, p) {
    const laje = T.mistura('perto', 'tinta', 0.35), nome = (p.cidade || 'CIDADE').toLocaleUpperCase('pt-BR');
    T.astro(1010, 300, 50); fundo(T, p.paisagem, 560, { alto: 250 });
    T.ret(-10, 552, 1620, 60, T.mistura('chao', 'tinta', 0.2)); onibus(T, -170, 640, 590, { cor: 'viva', letreiro: 'BAIRRO NOVO' });
    T.piso(606, T.mistura('longe', 'papel', T.escuro ? 0.05 : 0.22), { passo: 260, fy: 360 }); T.ret(-10, 604, 1620, 18, 'viva');
    // Cobertura de concreto em ondas, com pilares em V.
    for (const x of [470, 1170]) { T.forma([[x - 14, 640], [x - 78, 80], [x - 34, 80], [x + 6, 560]], laje); T.forma([[x + 14, 640], [x + 78, 80], [x + 34, 80], [x - 6, 560]], laje); T.ret(x - 40, 630, 80, 24, 'tinta'); }
    T.ret(-10, -10, 1620, 74, laje); for (let i = 0; i < 6; i++) T.caminho(`M${-10 + i * 270} 60 h270 q-135 78 -270 0 Z`, laje); T.ret(-10, 58, 1620, 8, T.mistura(laje, 'papel', 0.3)); if (T.escuro) for (const x of [125, 395, 1205, 1475]) { T.ret(x - 44, 96, 88, 9, 'luz'); T.facho(x, 106, 170, 400, 'luz', 0.32); }
    // Painel com o nome da cidade.
    for (const x of [560, 1040]) T.ret(x - 4, 60, 8, 60, 'tinta'); T.ret(510, 100, 580, 124, 'tinta'); T.ret(518, 108, 564, 108, 'viva2'); T.meio('BEM-VINDO A', 700, 116, 200, 18, 'papel');
    T.meio(nome.length > 15 && nome.includes(' ') ? emDuas(nome) : nome, 536, 142, 528, 66, 'papel');
    // Quadro de chegadas, honesto.
    for (const x of [1270, 1540]) T.ret(x - 5, 60, 10, 160, 'tinta'); T.ret(1236, 214, 340, 236, 'tinta'); T.ret(1236, 214, 340, 44, 'viva'); T.meio('CHEGADAS', 1256, 224, 180, 24, 'papel'); relogio(T, 1546, 236, 17, 7, 20);
    [['7H10', 'QUASE'], ['8H30', 'VEM VINDO'], ['9H15', 'JÁ FOI'], ['12H', 'QUEM SABE']].forEach(([h, s], i) => { const y = 274 + i * 43; T.meio(h, 1252, y, 90, 26, 'papel'); T.meio(s, 1372, y, 186, 26, i % 2 ? T.mistura('viva2', 'papel', 0.5) : 'luz'); T.ret(1250, y + 34, 312, 2, 'papel', 0.35); });
    // A mala dele: barbante, e a bola do lado de fora.
    T.ret(1300, 566, 176, 122, T.mistura('longe', 'viva', 0.35)); T.sombreado(1300, 566, 176, 122, 0.45, 'baixo', { passo: 9 }); T.caminho('M1362 566 v-20 q0 -8 8 -8 h36 q8 0 8 8 v20', 'tinta', { traco: 8 }); for (const x of [1300, 1452]) T.ret(x, 566, 24, 122, 'tinta', 0.55);
    T.risco([[1300, 616], [1476, 632]], 'papel', 5); T.risco([[1390, 566], [1380, 688]], 'papel', 5); T.caminho('M1386 624 q-26 -26 -30 -2 q2 18 30 2 q28 -20 32 2 q-4 18 -32 -2 l-14 34 M1386 624 l20 32', 'papel', { traco: 4 }); bola(T, 1522, 656, 32);
  },

  // Pensão da Dona Ivone, atrás do estádio.
  pensao(T) {
    const cal = T.mistura(T.mistura(T.flor, 'papel', 0.62), 'tinta', T.escuro ? 0.32 : 0), barra = T.mistura(T.flor, 'tinta', T.escuro ? 0.4 : 0.1), veneziana = T.mistura(T.mato, 'tinta', T.escuro ? 0.3 : 0.1);
    // O estádio espiando por cima do telhado.
    T.caminho('M-60 270 Q180 40 480 190 V340 H-60 Z', 'medio'); T.caminho('M-60 290 Q180 70 480 210', 'papel', { traco: 5, a: 0.5 }); for (const x of [60, 330]) { T.ret(x - 4, 60, 8, x < 99 ? 160 : 110, 'tinta'); T.ret(x - 40, 30, 80, 40, 'tinta'); for (let i = 0; i < 6; i++) { const lx = x - 26 + (i % 3) * 26, ly = 41 + (i > 2) * 18; if (T.escuro) T.astro(lx, ly, 7, 'luz', 3); else T.circ(lx, ly, 7, 'papel'); } }
    T.ret(-10, 250, 130, 400, T.mistura('medio', 'tinta', 0.2)); T.arvore(1530, 330, 240, T.mistura(T.mato, 'tinta', 0.5));
    // Fachada com platibanda: é ela que carrega o nome.
    T.ret(96, 176, 1524, 470, cal); T.sombreado(96, 200, 1524, 440, 0.26, 'dir', { passo: 12 }); T.ret(78, 160, 1540, 26, barra); T.ret(440, 84, 720, 100, barra); T.forma([[440, 88], [480, 88], [800, 46], [1120, 88], [1160, 88], [1160, 96], [440, 96]], barra); T.circ(800, 74, 11, 'papel');
    T.meio('PENSÃO DA DONA IVONE', 474, 104, 652, 62, 'papel'); T.ret(96, 566, 1524, 82, barra); T.ret(96, 560, 1524, 9, 'papel');
    for (const [x, luz] of [[196, 0], [736, 1], [1196, 1]]) {
      T.ret(x - 9, 224, 146, 154, 'papel'); T.ret(x, 232, 128, 138, T.escuro && luz ? 'luz' : 'tinta'); T.ret(x + 60, 232, 8, 138, 'papel'); T.ret(x - 20, 374, 168, 13, 'papel');
      for (const sx of [x - 72, x + 138]) { T.ret(sx, 228, 62, 144, veneziana); for (let i = 0; i < 9; i++) T.ret(sx + 7, 238 + i * 15, 48, 5, T.mistura(veneziana, 'tinta', 0.35)); }
    }
    gato(T, 236, 376, 92, 'papel');
    // Varal com o uniforme da casa: um pé de meia de cada.
    T.fio(112, 424, 474, 430, 10, 'tinta', 3); T.ret(470, 416, 10, 232, 'tinta');
    camisa(T, 170, 440, 108, 'viva2', { numero: 8, cabide: false }); T.caminho('M242 440 h70 v96 h-26 l-9 -58 l-9 58 h-26 Z', 'tinta'); for (const [x, cor] of [[334, 'papel'], [366, 'viva'], [398, 'viva2']]) { T.caminho(`M${x} 440 h20 v42 q0 8 8 10 l12 4 q8 10 -4 12 h-24 q-12 -2 -12 -14 Z`, cor); T.ret(x, 446, 20, 6, cor === 'papel' ? 'viva' : 'papel'); } for (const x of [140, 200, 250, 304, 344, 376, 408]) T.ret(x - 3, 430, 6, 15, T.flor);
    // Porta aberta, a luz da entrada e o regulamento.
    T.ret(1246, 420, 152, 228, 'papel'); T.ret(1260, 434, 124, 214, 'luz'); T.sombreado(1260, 434, 124, 214, 0.55, 'dir', { cor: 'viva', passo: 8 }); T.forma([[1260, 434], [1308, 450], [1308, 660], [1260, 648]], veneziana); T.circ(1300, 552, 5, 'luz');
    if (T.escuro) { T.forma([[1308, 662], [1384, 662], [1470, 910], [1200, 910]], 'luz', 0.3); T.reticula(1150, 330, 344, 320, 'luz', (u, v) => 0.6 * Math.max(0, 1 - Math.hypot((u - 0.5) * 2, (v - 0.22) * 1.6)), { passo: 9 }); } T.ret(1306, 392, 32, 10, 'tinta'); T.circ(1322, 408, 10, T.escuro ? 'luz' : 'papel');
    T.ret(1416, 446, 176, 100, 'papel'); T.escrito(['SILÊNCIO APÓS', 'AS 22H.', 'ANTES TAMBÉM.'], 1430, 458, 148, 76, 'tinta');
    // Calçada de pedra e os vasos da dona.
    T.ret(-10, 646, 1620, 270, T.mistura('longe', 'papel', T.escuro ? 0.08 : 0.3)); T.ret(-10, 646, 1620, 10, 'papel'); T.reticula(0, 656, 1600, 250, 'tinta', (u, v) => 0.06 + v * 0.3, { passo: 12 }); T.ret(1236, 642, 172, 20, 'papel');
    vaso(T, 1204, 656, 120); vaso(T, 1446, 656, 96, T.mato, barra); vaso(T, 540, 652, 104);
  },

  // Kart à noite: a largada prometida e a chegada por conta de cada um.
  kart(T) {
    const { g } = T, mato = T.mistura(T.mato, 'tinta', 0.58), asfalto = T.mistura('medio', 'tinta', T.escuro ? 0.25 : 0.45);
    T.serra(560, 170, 'longe', { n: 6 }); for (let i = 0; i < 12; i++) T.circ(-20 + i * 150, 560, 44 + (i * 31) % 30, T.mistura(mato, 'tinta', 0.35)); T.ret(-10, 552, 1620, 360, mato); T.reticula(0, 552, 1600, 350, 'tinta', (u, v) => 0.1 + v * 0.3, { passo: 13 });
    // Arquibancadinha coberta.
    T.ret(1190, 356, 400, 206, 'perto'); for (let j = 0; j < 4; j++) { T.ret(1196, 422 + j * 34, 388, 12, T.mistura('longe', 'papel', 0.3)); for (let i = 0; i < 13; i++) if (T.r() < 0.62) { const x = 1212 + i * 29, y = 420 + j * 34; T.ret(x - 8, y - 14, 16, 16, T.um(['viva', 'viva2', 'papel', 'longe'])); T.circ(x, y - 21, 7, 'tinta'); } }
    T.forma([[1166, 366], [1186, 316], [1610, 300], [1610, 346]], 'viva'); T.sombreado(1166, 300, 450, 66, 0.4, 'baixo'); for (const x of [1200, 1390, 1576]) T.ret(x - 4, 350, 8, 210, 'tinta');
    // A pista volta sobre si mesma; zebra dos dois lados.
    const fora = 'M1640 566 C1100 560 330 556 270 606 C220 660 760 640 560 910', dentro = 'M1640 604 C1200 596 640 596 620 622 C600 660 1240 660 1330 910';
    const pista = new Path2D('M1640 566 C1100 560 330 556 270 606 C220 660 760 640 560 910 H1330 C1240 660 600 660 620 622 C640 596 1200 596 1640 604 Z'); T.caminho(pista, asfalto);
    T.reticula(200, 560, 1420, 350, 'tinta', (u, v) => 0.12 + 0.24 * v, { passo: 11, dentro: pista });
    for (const d of [fora, dentro]) { T.caminho(d, 'papel', { traco: 13 }); g.save(); g.setLineDash([26, 26]); g.lineCap = 'butt'; T.caminho(d, 'viva', { traco: 13 }); g.restore(); }
    g.save(); g.clip(pista); for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2) T.ret(796 + j * 9, 560 + i * 4, 9, 4, 'papel'); g.restore();
    kart(T, 960, 596, 74, 'viva2', 8); kart(T, 700, 594, 66, 'viva', 41); kart(T, 1150, 592, 60, 'luz', 3);
    // Refletores e o pórtico.
    for (const [x, y, h] of [[434, 560, 420], [1160, 560, 440]]) { T.forma([[x - 7, y], [x - 4, y - h], [x + 4, y - h], [x + 7, y]], 'tinta'); T.ret(x - 50, y - h - 22, 100, 46, 'tinta'); for (let i = 0; i < 6; i++) { const lx = x - 32 + (i % 3) * 32, ly = y - h - 10 + (i > 2) * 22; if (T.escuro) T.astro(lx, ly, 9, 'luz', 3.4); else T.circ(lx, ly, 8, 'papel'); } }
    if (T.escuro) for (const [x, y] of [[434, 150], [1160, 130]]) T.facho(x, y, 330, 440, 'luz', 0.34, 14);
    for (const x of [508, 1078]) T.ret(x - 8, 100, 16, 470, 'tinta'); T.ret(490, 92, 606, 92, 'tinta'); T.meio('LARGADA', 514, 106, 270, 62, 'papel'); T.ret(796, 104, 288, 68, 'viva'); T.meio(['E CHEGADA,', 'COM SORTE'], 810, 112, 260, 52, 'papel');
    // Pneus empilhados na beira.
    for (const [x, y, n, w] of [[-34, 694, 4, 104], [66, 700, 3, 104], [166, 706, 2, 104], [1366, 706, 2, 108], [1470, 700, 4, 108], [1574, 694, 3, 108]]) for (let i = 0; i < n; i++) { const yy = y - i * 37, cor = i % 2 ? 'viva' : 'papel', p = new Path2D(); p.roundRect(x, yy - 37, w, 36, 15); T.caminho(p, cor); T.sombreado(x, yy - 37, w, 37, 0.5, 'dir', { passo: 7, dentro: p }); for (let k = 0; k < 5; k++) T.ret(x + 14 + k * (w - 28) / 4 - 2, yy - 34, 5, 30, 'tinta', 0.5); }
    // Bandeira quadriculada, ao vento.
    T.risco([[110, 620], [134, 116]], 'papel', 9); const pano = (u, v) => [134 + u * 234, 122 + v * 156 + Math.sin(u * 5.4) * 16 - u * 12]; const q = 6, m = 4; for (let i = 0; i < q; i++) for (let j = 0; j < m; j++) T.forma([pano(i / q, j / m), pano((i + 1) / q, j / m), pano((i + 1) / q, (j + 1) / m), pano(i / q, (j + 1) / m)], (i + j) % 2 ? 'tinta' : 'papel');
  },
};

// Nome comprido em duas linhas, quebrado no espaço mais perto do meio.
function emDuas(s) { const e = [...s].map((l, i) => (l === ' ' ? i : -1)).filter((i) => i > 0), i = e.reduce((a, b) => (Math.abs(b - s.length / 2) < Math.abs(a - s.length / 2) ? b : a)); return [s.slice(0, i), s.slice(i + 1)]; }
// Kart de lado com piloto; (x, y) é o chão, no meio.
function kart(T, x, y, w, cor, n) {
  const s = w / 100; T.molde('M-50 -8 L-46 -22 L-18 -24 L-8 -14 H18 L26 -34 H36 L40 -10 L50 -8 V-4 H-50 Z', x, y, s, cor); T.molde('M-2 -16 L8 -46 H26 L30 -16 Z', x, y, s, 'tinta'); T.circ(x + 14 * s, y - 56 * s, 15 * s, cor); T.ret(x + 0 * s, y - 60 * s, 16 * s, 9 * s, 'papel'); T.risco([[x + 8 * s, y - 38 * s], [x - 16 * s, y - 26 * s]], 'tinta', 7 * s);
  for (const a of [-32, 34]) { T.circ(x + a * s, y - 9 * s, 11 * s, 'tinta'); T.circ(x + a * s, y - 9 * s, 4 * s, 'papel'); }
}

// O mapa da cidade, como cartaz turístico de parede: chão visto de cima, prédio visto de lado.
//   pintaCidade(g, W, H, { paisagem, hora, semente, cor })   cor: a do clube, nas bandeiras
//   PONTOS   onde fica cada lugar que se visita: { x, y, h } na folha de 1600 × 900; (x, y) é o
//            meio da base do marco, h a altura dele. Igual em toda paisagem: a etiqueta não anda.
//
// Ordem do cartaz: horizonte, chão, água, ruas, casario (de trás para a frente, com os marcos
// no meio dele). Uma folha branca cobre x > 1050 e uma faixa cobre y < 90: ali só continua a cidade.
import { LARG, folha, paletaDe } from './traco.js';
import { barco, chamine, fundo, silo } from './lugares/paisagens.js';
import { carro, onibus } from './lugares/pecas.js';

const ESTADIO = { x: 936, y: 588 };                        // o do clube: enfeite, sem etiqueta
export const PONTOS = {
  bairro: { x: 160, y: 262, h: 124 }, radio: { x: 480, y: 250, h: 138 }, ct: { x: 850, y: 268, h: 118 },
  laje: { x: 290, y: 422, h: 116 }, escritorio: { x: 610, y: 430, h: 150 }, kart: { x: 930, y: 442, h: 108 },
  casa: { x: 130, y: 598, h: 112 }, galeria: { x: 420, y: 592, h: 104 }, patio: { x: 760, y: 608, h: 112 },
  imobiliaria: { x: 290, y: 770, h: 120 }, passeio: { x: 640, y: 786, h: 124 },
};

// Cada rua passa rente à base dos marcos que ela serve. [desenho, largura, 1 se à beira-mar vira praia]
const RUAS = [
  ['M300 336 C360 284 420 266 480 268 C600 272 720 292 850 288 S1300 270 1620 300', 25],
  ['M-20 466 C100 444 200 438 290 440 S520 450 610 448 S840 462 930 460 S1400 430 1620 450', 28],
  ['M-20 610 C40 614 80 616 130 616 S320 608 420 610 S660 628 760 626 S1000 652 1180 630 S1480 612 1620 620', 28],
  ['M-20 772 C80 782 180 788 290 788 S520 808 640 805 S860 774 930 706 S1000 646 1040 640', 28],
  ['M300 336 C370 372 410 400 420 444', 20], ['M604 274 C566 330 508 370 482 446', 20], ['M184 442 C206 500 256 550 262 610', 20], ['M520 448 C500 500 536 560 530 616', 20], ['M850 460 C874 520 902 580 912 640', 20],
  ['M200 614 C180 670 170 720 176 784', 20], ['M470 612 C440 680 450 740 460 800', 20], ['M1180 288 C1200 420 1160 520 1180 630', 22], ['M1410 298 C1390 400 1430 520 1410 616', 22], ['M1180 630 C1200 740 1190 820 1180 920', 22, 1], ['M1410 616 C1390 720 1430 820 1400 920', 22, 1], ['M1190 752 C1290 762 1420 740 1620 770', 22, 1], ['M460 800 C470 850 440 880 450 920', 20, 1], ['M176 784 C170 840 190 880 180 920', 20, 1],
];
const ESTRADA = 'M160 276 C52 292 28 330 112 354 S196 402 150 446';

// O que cada paisagem manda: cor do chão, quanto prédio, quanto mato, e a água ou o trilho.
const JEITO = {
  mar: { solo: (T) => T.mistura('longe', 'papel', 0.3), mato: 0.2, alto: 1, agua: 'M-20 842 C140 848 300 846 440 850 S760 858 880 800 S1000 700 1120 700 S1400 730 1620 700 V920 H-20 Z' },
  serra: { solo: (T) => T.mistura(T.mato, 'longe', 0.45), mato: 0.5, alto: 0.8 },
  sertao: { solo: (T) => T.mistura('longe', 'papel', 0.42), mato: 0.16, alto: 0.62, acude: 'M1204 690 a92 26 0 1 0 184 0 a92 26 0 1 0 -184 0 Z' },
  rio: { solo: (T) => T.mistura(T.mato, 'longe', 0.5), mato: 0.42, alto: 0.85, rio: 'M664 160 C628 240 774 340 738 432 C712 516 598 540 568 634 C548 716 512 760 508 920 H600 C590 780 606 730 626 650 C646 566 752 540 788 446 C820 330 664 240 692 160 Z' },
  campo: { solo: (T) => T.mistura(T.mato, 'papel', 0.18), mato: 0.3, alto: 0.66,          // [x, y, largura, altura, quanto entorta, 1 se é terra]
    talhoes: [[700, 660, 210, 100, 40, 1], [-20, 830, 180, 80, 20, 1], [206, 826, 220, 80, 30, 0], [486, 838, 300, 70, 40, 1], [980, 178, 150, 82, -30, 0], [1060, 660, 100, 90, 10, 1], [570, 186, 130, 62, -20, 1], [10, 482, 120, 70, 14, 0], [1210, 484, 170, 110, 16, 1], [1450, 330, 160, 90, -20, 0], [240, 640, 180, 42, 14, 0]] },
  minas: { solo: (T) => T.mistura('longe', 'medio', 0.35), mato: 0.24, alto: 0.8, trilho: 'M1080 880 C900 880 800 850 700 700 S640 540 700 520 S800 400 720 330 S740 200 1100 200' },
  cidade: { solo: (T) => T.mistura('medio', 'longe', 0.45), mato: 0.1, alto: 1.8 },
};

// Na tela mais quadrada (4:3) a folha do lugar fica embaixo, cobrindo o pé do mapa, e ele encosta
// no alto, à esquerda. A mesma conta está em vida.css (.cidade-mapa), para a etiqueta cair no marco.
const quadro = (W, H) => (W / H < 1.5 ? { k: Math.max(W / LARG, H / 1040), x: 0, y: 0 } : null);

export function pintaCidade(g, W, H, { paisagem = 'cidade', hora = 'manha', semente = 1, cor = null } = {}) {
  const c = paletaDe(hora), T = folha(g, W, H, c, semente, quadro(W, H)), J = JEITO[paisagem] || JEITO.cidade, clube = cor ?? 'viva';
  const noite = (v, q = 0.42) => (T.escuro ? T.mistura(v, 'tinta', q) : v), solo = noite(J.solo(T)), rua = T.escuro ? T.mistura('papel', 'longe', 0.5) : 'papel';
  const { agua } = T, K = { T, J, solo, rua, agua, clube, verde: noite(T.mistura(T.mato, 'tinta', 0.25), 0.3), paisagem };

  // Horizonte e chão.
  if (paisagem === 'mar') T.serra(176, 86, 'longe', { n: 9 }); else fundo(T, paisagem, 172, { alto: 92 }); const chao = T.caminho('M-20 172 Q400 152 800 168 T1620 164 V920 H-20 Z', solo);
  T.reticula(-10, 160, 1620, 750, 'tinta', (u, v) => 0.03 + 0.07 * v + 0.2 * Math.max(0, Math.abs(u - 0.34) * 1.4 - 0.36), { passo: 13, a: 0.38 });
  terreno(K);

  // Água por baixo da rua: onde cruza, a rua vira ponte.
  if (J.agua) { T.caminho(J.agua, T.mistura('longe', 'papel', T.escuro ? 0.3 : 0.62), { traco: 40 }); T.caminho(J.agua, agua); T.caminho(J.agua, 'papel', { traco: 5, a: 0.7 }); }
  if (J.rio) { g.save(); g.clip(chao); T.caminho(J.rio, T.mistura(solo, 'papel', 0.4), { traco: 13 }); T.caminho(J.rio, agua); g.restore(); }
  const larga = RUAS.filter((q) => !q[2] || !J.agua).map(([d, l]) => [new Path2D(d), l]), estrada = new Path2D(ESTRADA);
  if (J.rio) for (const [x, y, w] of [[700, 281, 70], [760, 456, 88], [602, 622, 92], [560, 805, 104]]) for (const dy of [-18, 18]) T.ret(x - w / 2, y + dy - 3, w, 6, 'tinta');
  for (const [p, l] of larga) T.caminho(p, T.mistura(solo, 'tinta', 0.28), { traco: l + 7 }); for (const [p, l] of larga) T.caminho(p, rua, { traco: l });
  T.caminho(estrada, T.mistura(solo, 'tinta', 0.28), { traco: 23 }); T.caminho(estrada, rua, { traco: 17 });
  g.save(); g.lineCap = 'butt'; g.setLineDash([13, 13]); for (const [p, l] of larga) if (l > 24) T.caminho(p, solo, { traco: 2.6 }); T.caminho(estrada, 'viva', { traco: 2.6 }); g.restore();
  if (J.acude) T.caminho(J.acude, agua); if (J.trilho) { const p = T.caminho(J.trilho, 'tinta', { traco: 5 }); g.save(); g.lineCap = 'butt'; g.setLineDash([4, 9]); T.caminho(p, 'tinta', { traco: 16 }); g.restore(); T.caminho(p, T.mistura(solo, 'papel', 0.3), { traco: 2 }); trem(T); }
  for (const { x, y } of Object.values(PONTOS)) { g.fillStyle = T.tom(rua); g.beginPath(); g.ellipse(x, y + 6, 92, 20, 0, 0, 7); g.fill(); }

  // Casario: onde não há rua, água nem marco. Os marcos entram na fila pela linha do chão.
  const livre = terrenos(larga, estrada, J), fila = [];
  for (let y = 194; y < 930; y += 25) for (let x = -30 + ((y * 7) % 23); x < 1630;) {
    const s = 0.62 + ((y - 190) / 700) * 0.5, w = T.entre(26, 48) * s; if (livre(x, y, w)) fila.push([y + T.entre(-3, 3), x, w, s]); x += w + T.entre(3, 10) * s;
  }
  const marcos = [...Object.entries(PONTOS).map(([id, p]) => [p.y, () => MARCOS[id](K, p.x, p.y)]), [ESTADIO.y, () => estadio(K, ESTADIO.x, ESTADIO.y)]];
  for (const [y, x, w, s] of [...fila, ...marcos].sort((a, b) => a[0] - b[0])) { if (typeof x === 'function') x(); else { const teto = Math.min(400, ...Object.values(PONTOS).filter((p) => y > p.y && Math.abs(x + w / 2 - p.x) < 118).map((p) => y - p.y - 14)); if (teto < 12) continue; if (T.r() < J.mato) mato(K, x + w / 2, y, w, s, teto); else predinho(K, x, y, w, s, teto); } }
  detalhes(K, larga);
  T.gasto(0.26);
}

// Onde dá para construir: rua, água, trilho e a vizinhança de cada marco, pintados numa planta
// pequena (um quarto do tamanho); o lote é livre se a planta estiver em branco ali.
function terrenos(ruas, estrada, J) {
  const W = 410, H = 235, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); g.scale(0.25, 0.25); g.lineCap = 'round';
  const risca = (p, l) => { g.lineWidth = l; g.stroke(p); }; for (const [p, l] of ruas) risca(p, l + 12); risca(estrada, 28);
  for (const [d, l] of [[J.agua, 44], [J.rio, 24]]) if (d) { const p = new Path2D(d); g.fill(p); risca(p, l); } if (J.trilho) risca(new Path2D(J.trilho), 28); if (J.acude) g.fill(new Path2D(J.acude)); for (const [x, y, w, h, inc] of J.talhoes || []) g.fillRect(x + inc / 2, y, w, h + 20);
  for (const { x, y } of [...Object.values(PONTOS), ESTADIO]) g.fillRect(x - 94, y - 122, 188, 164); g.beginPath(); g.arc(966, 806, 66, 0, 7); g.fill();
  const px = g.getImageData(0, 0, W, H).data, cheio = (x, y) => { const i = Math.round(x / 4), j = Math.round(y / 4); return i >= 0 && j >= 0 && i < W && j < H && px[(j * W + i) * 4 + 3] > 60; };
  return (x, y, w) => ![x - 2, x + w / 2, x + w + 6].some((a) => cheio(a, y) || cheio(a, y - 12) || cheio(a, y + 14));
}

// ---------- casario ----------
// Bloco em cavaleira: frente, lado na sombra e a laje de cima. (x, y): canto de baixo, à esquerda.
function bloco(T, x, y, w, h, d, cor, laje) {
  const k = d * 0.62; T.forma([[x + w, y], [x + w, y - h], [x + w + d, y - h - k], [x + w + d, y - k]], T.mistura(cor, 'tinta', 0.42));
  T.forma([[x, y - h], [x + w, y - h], [x + w + d, y - h - k], [x + d, y - h - k]], laje ?? T.mistura(cor, 'papel', T.escuro ? 0.12 : 0.4)); T.ret(x, y - h, w, h, cor);
}
// `teto`: quanto pode subir sem tampar o marco que está atrás.
function predinho(K, x, y, w, s, teto) {
  const { T, J, solo } = K, alto = T.r() < 0.3 * J.alto && teto > 40, h = Math.min(teto - w * 0.15, (alto ? T.entre(34, 58) * Math.min(1.5, J.alto) : T.entre(14, 24)) * s), cor = T.um([T.mistura(solo, 'papel', T.escuro ? 0.12 : 0.34), T.mistura(solo, 'tinta', 0.22), T.mistura(solo, 'viva', 0.24), T.mistura(solo, 'papel', T.escuro ? 0.2 : 0.55)]);
  if (alto || T.r() < 0.35) { bloco(T, x, y, w * 0.8, h, w * 0.24, cor); const n = Math.max(2, Math.round((w * 0.8) / (9 * s))), m = Math.max(1, Math.floor(h / (12 * s))); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) if (T.r() < 0.7) T.ret(x + ((i + 0.28) * w * 0.8) / n, y - h + (j + 0.3) * 12 * s, (w * 0.8 * 0.46) / n, 5.5 * s, T.escuro ? (T.r() < 0.62 ? 'luz' : 'tinta') : T.mistura(cor, 'tinta', 0.5)); return; }
  const telha = T.um(['viva', 'viva', 'viva2']); T.ret(x, y - h, w, h, cor);
  T.forma([[x - 2 * s, y - h + 1], [x + w * 0.16, y - h - 11 * s], [x + w * 0.9, y - h - 11 * s], [x + w + 2 * s, y - h + 1]], T.mistura(telha, 'tinta', T.escuro ? 0.5 : 0.2));
  T.ret(x + w * 0.2, y - h * 0.7, w * 0.2, h * 0.36, T.escuro ? 'luz' : 'tinta'); T.ret(x + w * 0.6, y - h * 0.62, w * 0.18, h * 0.62, 'tinta');
}
function mato(K, x, y, w, s, teto) {
  const { T, verde, paisagem } = K, h = Math.min(teto * 0.75, T.entre(30, 46) * s), cor = T.mistura(verde, 'tinta', T.entre(0, 0.25));
  if (paisagem === 'serra') T.araucaria(x, y, h * 1.35, cor); else if (paisagem === 'sertao') T.cacto(x, y, h * 0.85, cor); else if (paisagem === 'mar' && T.r() < 0.7) T.palmeira(x, y, h * 1.3, cor);
  else { T.ret(x - 1.5, y - h * 0.4, 3, h * 0.4, 'tinta'); T.circ(x, y - h * 0.62, h * 0.36, cor); T.circ(x + h * 0.24, y - h * 0.44, h * 0.26, cor); }
}

// ---------- o que só aquela terra tem ----------
function terreno(K) {
  const { T, J, paisagem, verde, solo } = K, { g } = T, base = T.mistura(solo, 'tinta', 0.16);
  if (paisagem === 'campo') {                                    // talhões arados, cada um para um lado
    for (const [x, y, w, h, inc, terra] of J.talhoes) {
      const cor = terra ? 'longe' : verde, q = new Path2D(); [[x + inc, y], [x + w + inc, y], [x + w, y + h], [x, y + h]].forEach((p, i) => (i ? q.lineTo(...p) : q.moveTo(...p))); q.closePath();
      const t = T.escuro && terra ? T.mistura(cor, 'tinta', 0.4) : cor; T.caminho(q, t); g.save(); g.clip(q); for (let i = -2; i < w / 13 + 4; i++) T.risco([[x + inc + i * 13, y], [x + i * 13, y + h]], T.mistura(t, 'tinta', 0.35), 4); g.restore();
    }
  } else if (paisagem === 'serra') for (const [x, y, w, h] of [[-60, 380, 300, 110], [700, 400, 220, 80], [640, 740, 420, 150], [980, 560, 300, 120], [1240, 420, 360, 130], [-80, 900, 330, 130], [360, 920, 420, 110]]) { const m = T.caminho(`M${x} ${y} Q${x + w * 0.3} ${y - h * 1.15} ${x + w * 0.52} ${y - h} T${x + w} ${y} Q${x + w * 0.5} ${y + h * 0.3} ${x} ${y} Z`, T.mistura(verde, solo, 0.35));
  T.sombreado(x + w * 0.4, y - h * 1.1, w * 0.6, h * 1.1, 0.4, 'dir', { passo: 9, dentro: m }); }
  else if (paisagem === 'sertao') {
    for (const [x, y, w, h] of [[770, 748, 190, 74], [-40, 890, 200, 60], [1060, 540, 260, 110], [380, 910, 240, 56]]) { const m = T.forma([[x, y], [x + w * 0.1, y - h * 0.5], [x + w * 0.18, y - h], [x + w * 0.8, y - h], [x + w * 0.9, y - h * 0.45], [x + w, y]], T.escuro ? T.mistura('longe', 'tinta', 0.35) : 'longe'); T.sombreado(x + w * 0.5, y - h, w * 0.4, h, 0.5, 'dir', { passo: 8, dentro: m }); }
    for (let i = 0; i < 46; i++) { const x = T.entre(-10, 1600), y = T.entre(200, 890); T.risco([[x, y], [x + T.entre(10, 26), y + T.entre(-6, 6)], [x + T.entre(28, 44), y + T.entre(-4, 12)]], base, 3); }

  } else if (paisagem === 'minas') { for (const [x, y, w, h, cor] of [[760, 770, 330, 130, 'medio'], [-80, 560, 200, 90, 'medio'], [1020, 460, 360, 150, 'medio'], [300, 930, 380, 90, 'medio']]) { const m = T.caminho(`M${x} ${y} q${w * 0.22} ${-h * 1.3} ${w * 0.5} ${-h} t${w * 0.5} ${h} q${-w * 0.5} ${h * 0.3} ${-w} 0 Z`, T.mistura(cor, solo, 0.25)); T.sombreado(x + w * 0.3, y - h * 1.2, w * 0.7, h * 1.2, 0.45, 'dir', { passo: 9, dentro: m }); } }
}
// O trem segue o pedaço do trilho que passa entre o escritório e o kart.
function trem(T) {
  const B = [[700, 520], [760, 500], [800, 400], [720, 330]], p = (t) => [0, 1].map((k) => (1 - t) ** 3 * B[0][k] + 3 * t * (1 - t) ** 2 * B[1][k] + 3 * t * t * (1 - t) * B[2][k] + t ** 3 * B[3][k]);
  ['viva2', 'viva2', 'viva'].forEach((cor, i) => { const [x, y] = p(0.5 + i * 0.16), [a, b] = p(0.52 + i * 0.16); T.g.save(); T.g.translate(x, y); T.g.rotate(Math.atan2(b - y, a - x)); T.ret(-15, -8, 30, 17, 'tinta'); T.ret(-15, -9, 30, 14, cor); T.ret(-11, -5, i === 2 ? 14 : 22, 5, 'papel'); if (i === 2) T.circ(9, -2, 4, 'tinta'); T.g.restore(); });
}

function detalhes(K) {
  const { T, paisagem, clube, J } = K;
  if (paisagem === 'mar') { for (let i = 0; i < 34; i++) { const x = T.entre(20, 1580), y = x < 820 ? T.entre(870, 896) : T.entre(812, 892), w = T.entre(12, 24); T.caminho(`M${x} ${y} q${w / 2} -8 ${w} 0 q${w / 2} 8 ${w} 0`, 'papel', { traco: 3, a: 0.75 }); } barco(T, 860, 866, 54); barco(T, 760, 896, 40, 'viva2'); barco(T, 1200, 800, 60); }
  if (paisagem === 'rio') { barco(T, 742, 372, 30); T.caminho('M588 690 q16 10 34 0 q-4 12 -17 12 q-13 0 -17 -12 Z', 'viva'); barco(T, 548, 876, 40, 'viva2'); }
  if (paisagem === 'campo') { silo(T, 830, 760, 74); silo(T, 1010, 250, 60); T.ret(742, 716, 26, 14, 'viva'); T.ret(750, 702, 12, 16, 'viva'); T.circ(748, 732, 9, 'tinta'); T.circ(767, 734, 6, 'tinta'); }
  if (paisagem === 'minas') { chamine(T, 950, 716, 92); chamine(T, 1000, 730, 72); }
  if (paisagem === 'cidade') for (const [x, y, w, h] of [[800, 742, 34, 120], [846, 756, 40, 88], [742, 748, 32, 74]]) { bloco(T, x, y, w, h, 14, T.mistura(K.solo, 'papel', T.escuro ? 0.1 : 0.45)); for (let j = 0; j < h / 13 - 1; j++) for (let i = 0; i < 3; i++) if (T.r() < 0.75) T.ret(x + 5 + i * (w / 3.2), y - h + 8 + j * 13, w * 0.16, 6, T.escuro ? 'luz' : 'tinta'); }
  if (T.escuro) for (const [x, y] of [[606, 262], [984, 276], [112, 436], [440, 430], [740, 442], [30, 598], [300, 594], [640, 610], [1000, 630], [60, 768], [486, 786], [880, 736]]) { T.ret(x - 1.5, y - 26, 3, 30, 'tinta'); T.astro(x, y - 28, 4.5, 'luz', 4); }
  // Trânsito do dia a dia: o ônibus do bairro e quem ficou atrás dele.
  onibus(T, 34, 334, 50, { cor: 'viva' });
  [[356, 446, 'seda', 'viva2'], [706, 458, 'triciclo', 'viva'], [206, 624, 'jipe', 'papel'], [590, 630, 'cupe', 'viva'], [404, 802, 'seda', 'viva'], [900, 740, 'aberto', 'viva2'], [556, 276, 'jipe', 'viva2']].forEach(([x, y, tipo, cor]) => { if (!(J.rio && (x === 706 || x === 590))) carro(T, x, y, 27, tipo, cor === 'papel' ? T.mistura('papel', 'tinta', 0.3) : cor, 'tinta'); });
  for (const [x, y] of [[366, 272], [712, 276], [1024, 448], [44, 446], [232, 600], [570, 604], [866, 628], [396, 780], [770, 780]]) bandeira(T, x, y, 40, clube);
  // Rosa dos ventos do cartazista, que não garante nada.
  const X = 966, Y = 800; T.circ(X, Y, 50, 'papel'); T.circ(X, Y, 44, T.mistura('viva2', 'tinta', 0.3));
  for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, l = i % 2 ? 22 : 40, p = (d, q) => [X + Math.sin(a + d) * q, Y - Math.cos(a + d) * q]; T.forma([p(0, l), p(0.4, 11), [X, Y]], 'papel'); T.forma([p(0, l), p(-0.4, 11), [X, Y]], i ? T.mistura('papel', 'tinta', 0.4) : 'viva'); } T.ret(X - 52, Y + 38, 104, 24, 'papel');
  T.meio('NORTE, ACHO', X - 45, Y + 43, 90, 14, 'tinta');
}
// O estádio visto do morro: anel de arquibancada na cor do clube e o verde no meio.
function estadio({ T, clube, verde }, x, y) {
  const { g } = T, e = (dy, a, b, cor) => { g.fillStyle = T.tom(cor); g.beginPath(); g.ellipse(x, y + dy, a, b, 0, 0, 7); g.fill(); };
  e(-20, 74, 30, T.mistura(clube, 'tinta', 0.4)); T.ret(x - 74, y - 44, 148, 24, T.mistura(clube, 'tinta', 0.4)); e(-44, 74, 30, 'papel'); e(-43, 66, 25, clube); e(-39, 48, 17, T.mistura(clube, 'tinta', 0.35));
  e(-37, 40, 13, T.mistura(verde, T.mato, 0.7)); T.risco([[x, y - 49], [x, y - 25]], 'papel', 2); for (let i = 0; i < 9; i++) T.ret(x - 62 + i * 14.6, y - 20 + Math.sin((i / 8) * Math.PI) * 14, 6, 14, T.escuro ? 'luz' : 'papel');
  for (const s of [-1, 1]) { T.ret(x + s * 60 - 2, y - 96, 4, 40, 'tinta'); T.ret(x + s * 60 - 13, y - 104, 26, 13, 'tinta'); for (const d of [-7, 0, 7]) T.circ(x + s * 60 + d, y - 97.5, 3, T.escuro ? 'luz' : 'papel'); }
}
function bandeira(T, x, y, h, cor) { T.ret(x - 1.5, y - h, 3, h, 'tinta'); T.caminho(`M${x + 1} ${y - h} q8 -5 14 0 t13 0 v14 q-7 5 -13 0 t-14 0 Z`, cor); }

// ---------- marcos: reconhecidos sem legenda ----------
const MARCOS = {
  // Morro de casinhas, com a estrada do ônibus subindo até ele.
  bairro({ T, verde }, x, y) {
    T.caminho(`M${x - 98} ${y + 4} q20 -66 62 -92 q34 -26 66 0 q46 32 66 92 Z`, T.mistura('medio', verde, 0.4)); const muros = ['papel', 'viva', 'longe', 'viva2', T.mistura('viva', 'papel', 0.5), 'papel', T.mistura('viva2', 'papel', 0.5)].map((m) => (T.escuro ? T.mistura(m, 'tinta', 0.36) : m));
    for (let j = 5; j >= 0; j--) { const b = y - 6 - j * 17, n = 9 - Math.round(j * 1.3), w = 19; for (let i = 0; i < n; i++) { const a = x - (n * w) / 2 + i * w + T.entre(-2, 2), h = T.entre(17, 25); T.ret(a, b - h, w - 1.5, h + 5, muros[(i * 3 + j * 2) % 7]); T.ret(a, b - h, w - 1.5, 3.4, 'tinta'); T.ret(a + 3, b - h + 7, 5, 6, T.escuro ? (T.r() < 0.75 ? 'luz' : 'tinta') : 'tinta'); if (i % 2) T.ret(a + 11, b - h + 7, 5, h, 'tinta'); if (T.r() < 0.2) T.ret(a + 4, b - h - 7, 9, 7, T.flor); } }
    for (const [traco, cor] of [[12, 'tinta'], [6.5, T.escuro ? 'luz' : 'papel']]) T.caminho(`M${x + 10} ${y + 2} q-34 -16 -14 -34 t-4 -34 t8 -24`, cor, { traco });
  },
  // Antena com ondas e o estúdio embaixo.
  radio({ T }, x, y) {
    bloco(T, x - 58, y, 70, 38, 16, 'viva2'); T.ret(x - 50, y - 28, 24, 14, T.escuro ? 'luz' : 'tinta'); T.ret(x - 16, y - 28, 18, 28, 'tinta'); T.risco([[x + 20, y], [x + 38, y - 116], [x + 56, y]], 'viva', 5.5); for (let i = 0; i < 5; i++) {
      const q = i / 5, r = (i + 1) / 5, a = 18 * (1 - q), b = 18 * (1 - r), s = i % 2 ? 1 : -1; T.risco([[x + 38 - a * s, y - 116 * q], [x + 38 + b * s, y - 116 * r]], 'viva', 3);
      T.risco([[x + 38 - a, y - 116 * q], [x + 38 + a, y - 116 * q]], 'viva', 3);
    }
    T.circ(x + 38, y - 120, 7, T.escuro ? 'luz' : 'tinta'); T.g.strokeStyle = T.tom(T.escuro ? 'luz' : 'tinta'); T.g.lineWidth = 4.5; for (const r of [17, 29]) for (const a of [-0.7, Math.PI - 0.7]) { T.g.beginPath(); T.g.arc(x + 38, y - 120, r, a, a + 1.4); T.g.stroke(); }
  },
  // Campo com trave, refletor e bandeira do clube.
  ct({ T, clube, verde }, x, y) {
    const f = (u, v) => [x - 92 + u * 184 + (0.5 - u) * 44 * v, y - v * 68], gr = T.mistura(verde, T.mato, 0.7); T.forma([f(-0.04, -0.06), f(1.04, -0.06), f(1.04, 1.06), f(-0.04, 1.06)], 'papel'); T.forma([f(0, 0), f(1, 0), f(1, 1), f(0, 1)], gr);
    for (let i = 0; i < 6; i += 2) T.forma([f(i / 6, 0), f((i + 1) / 6, 0), f((i + 1) / 6, 1), f(i / 6, 1)], T.mistura(gr, 'tinta', 0.16));
    T.risco([f(0.5, 0), f(0.5, 1)], 'papel', 3); T.g.strokeStyle = T.tom('papel'); T.g.lineWidth = 3; T.g.beginPath(); T.g.ellipse(x, y - 34, 24, 13, 0, 0, 7); T.g.stroke(); for (const s of [0, 1]) T.risco([f(s, 0.24), f(s ? 0.86 : 0.14, 0.24), f(s ? 0.86 : 0.14, 0.76), f(s, 0.76)], 'papel', 3);
    T.trave(x - 30, y - 66, 60, 32, { esp: 5 });
    for (const s of [-1, 1]) { T.ret(x + s * 74 - 2.5, y - 108, 5, 46, 'tinta'); T.ret(x + s * 74 - 14, y - 118, 28, 14, 'tinta'); for (const d of [-7, 0, 7]) T.circ(x + s * 74 + d, y - 111, 3, T.escuro ? 'luz' : 'papel'); if (T.escuro) T.facho(x + s * 74, y - 104, 40, 80); } bandeira(T, x - 48, y - 66, 40, clube);
  },
  // Laje com cordão de lâmpadas, cadeira e caixa de som.
  laje({ T }, x, y) {
    bloco(T, x - 62, y, 104, 56, 26, T.mistura('viva', 'papel', T.escuro ? 0.15 : 0.35), T.mistura('longe', 'tinta', 0.35)); for (const d of [-50, -14, 18]) T.ret(x + d, y - 42, 18, 16, T.escuro ? 'luz' : 'tinta');
    T.ret(x - 24, y - 22, 14, 22, 'tinta'); for (const [a, b] of [[-60, 0], [42, 0], [66, -14]]) T.ret(x + a - 2, y - 56 + b - 52, 4, 54, 'tinta');
    T.lampadas(x - 60, y - 106, x + 42, y - 106, 9, { n: 6, t: 4.5, apagada: 'viva2' }); T.lampadas(x + 42, y - 106, x + 66, y - 120, 3, { n: 2, t: 4.5, apagada: 'viva2' }); T.ret(x + 18, y - 92, 24, 34, 'tinta');
    T.circ(x + 30, y - 70, 7.5, 'viva2'); T.circ(x + 30, y - 84, 3.6, 'papel');
    for (const d of [-44, -14]) { T.ret(x + d, y - 72, 15, 4, 'papel'); T.ret(x + d, y - 86, 4, 16, 'papel'); T.ret(x + d + 1, y - 70, 3, 13, 'papel'); T.ret(x + d + 11, y - 70, 3, 13, 'papel'); }
  },
  // Torre de escritório com o telefone na antena.
  escritorio({ T }, x, y) {
    const cor = T.mistura('viva2', 'tinta', T.escuro ? 0.35 : 0.1); bloco(T, x - 40, y, 62, 100, 22, cor); for (let j = 0; j < 7; j++) T.ret(x - 33, y - 92 + j * 12.4, 48, 6.6, T.escuro ? (T.r() < 0.75 ? 'luz' : 'tinta') : 'papel');
    T.ret(x - 16, y - 12, 14, 12, 'tinta'); T.ret(x - 4, y - 122, 6, 18, 'tinta');
    T.g.save(); T.g.translate(x - 1, y - 130); T.g.rotate(-0.3); T.caminho('M-37 17 q-4 -30 18 -30 h38 q22 0 18 30 h-20 v-12 h-34 v12 Z', 'viva'); T.g.restore(); T.g.strokeStyle = T.tom(T.escuro ? 'luz' : 'tinta'); T.g.lineWidth = 4;
    for (const r of [46, 57]) { T.g.beginPath(); T.g.arc(x, y - 124, r, -0.78, -0.12); T.g.stroke(); }
  },
  // Pista de kart: o oito de sempre, zebra e bandeira.
  kart({ T }, x, y) {
    const p = `M${x - 62} ${y - 6} h118 q26 -2 24 -24 q-4 -24 -34 -22 q-28 2 -34 10 q-14 12 -32 0 q-12 -14 -38 -12 q-30 2 -32 24 q0 22 28 24 Z`; T.caminho(p, 'papel', { traco: 31 }); T.g.save(); T.g.setLineDash([9, 9]); T.g.lineCap = 'butt';
    T.caminho(p, 'viva', { traco: 31 }); T.g.restore(); T.caminho(p, T.mistura('tinta', 'medio', 0.3), { traco: 22 });
    for (const [a, b, cor] of [[-30, -4, 'viva'], [22, -8, 'viva2'], [46, -50, 'luz']]) { T.ret(x + a, y + b - 6, 18, 7, cor); T.circ(x + a + 9, y + b - 9, 4.5, 'papel'); T.circ(x + a + 3, y + b + 1, 3.4, 'tinta'); T.circ(x + a + 15, y + b + 1, 3.4, 'tinta'); }
    T.ret(x - 6, y - 106, 5, 76, 'tinta'); for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) T.ret(x - 1 + i * 9, y - 104 + j * 8 + Math.sin(i * 1.1) * 3, 9.4, 8.4, (i + j) % 2 ? 'tinta' : 'papel');
  },
  // Casa com telhado, quintal e fumaça de café.
  casa({ T, verde }, x, y) {
    T.circ(x + 66, y - 46, 26, verde); T.circ(x + 50, y - 30, 20, verde); T.ret(x + 60, y - 26, 6, 28, 'tinta'); T.ret(x - 58, y - 52, 96, 54, T.mistura('papel', 'longe', T.escuro ? 0.35 : 0));
    T.sombreado(x - 10, y - 52, 48, 54, 0.4, 'dir', { passo: 6 }); T.ret(x + 8, y - 104, 14, 26, 'tinta'); T.forma([[x - 72, y - 48], [x - 42, y - 94], [x + 24, y - 94], [x + 52, y - 48]], 'viva');
    for (let i = 0; i < 3; i++) T.circ(x + 18 + i * 8, y - 112 - i * 7, 5 + i * 2.4, 'papel', 0.9);
    T.ret(x - 46, y - 38, 26, 20, T.escuro ? 'luz' : 'tinta'); T.ret(x - 34.5, y - 38, 3, 20, 'papel'); T.ret(x + 4, y - 38, 20, 40, 'viva2'); T.circ(x + 19, y - 18, 2, 'papel'); for (let i = 0; i < 8; i++) T.ret(x - 88 + i * 9, y - 10, 5, 15, 'papel'); T.ret(x - 88, y - 5, 68, 3, 'papel');
  },
  // Galeria: três toldos e a sacola do tamanho do prédio.
  galeria({ T }, x, y) {
    bloco(T, x - 82, y, 142, 64, 22, T.mistura('papel', 'longe', T.escuro ? 0.4 : 0.15)); T.ret(x - 82, y - 64, 142, 10, 'tinta'); for (let i = 0; i < 3; i++) {
      const a = x - 76 + i * 46; T.ret(a, y - 34, 38, 34, T.escuro ? 'luz' : 'tinta'); T.toldo(a, y - 50, 38, 22, { cores: [['viva', 'viva2', 'viva'][i], 'papel'], n: 5, abre: 3 });
    }
    T.ret(x - 32, y - 96, 40, 34, 'viva'); T.caminho(`M${x - 22} ${y - 94} v-6 q0 -10 10 -10 q10 0 10 10 v6`, 'tinta', { traco: 4 }); T.circ(x - 12, y - 78, 7, 'papel');
  },
  // Pátio de carros: bandeirolas, três modelos e o fantasma da placa.
  patio({ T }, x, y) {
    T.ret(x - 88, y - 26, 176, 30, T.mistura('medio', 'tinta', 0.3)); for (const s of [-1, 1]) T.ret(x + s * 84 - 2.5, y - 92, 5, 94, 'tinta'); T.ret(x - 2, y - 86, 4, 62, 'tinta'); T.bandeirolas(x - 84, y - 90, x, y - 84, 9, { n: 8, t: 12 });
    T.bandeirolas(x, y - 84, x + 84, y - 90, 9, { n: 8, t: 12 });
    const f = `M${x - 21} ${y - 62} v-28 q2 -22 21 -22 q19 0 21 22 v28 l-7 -7 l-7 7 l-7 -7 l-7 7 l-7 -7 Z`; T.caminho(f, 'papel'); T.circ(x - 7, y - 90, 4, 'tinta'); T.circ(x + 7, y - 90, 4, 'tinta'); T.circ(x, y - 78, 4.5, 'tinta');
    [['jipe', 'viva2', -86], ['cupe', 'viva', -28], ['triciclo', T.mistura('viva', 'luz', 0.6), 32]].forEach(([t, cor, d]) => carro(T, x + d, y + 2, 54, t, cor, 'tinta'));
  },
  // Imobiliária: a casinha é pequena; a chave, não.
  imobiliaria({ T }, x, y) {
    T.ret(x - 72, y - 44, 76, 46, T.mistura('papel', 'longe', T.escuro ? 0.35 : 0)); T.forma([[x - 82, y - 42], [x - 58, y - 74], [x - 10, y - 74], [x + 14, y - 42]], 'viva2'); T.ret(x - 62, y - 32, 22, 18, T.escuro ? 'luz' : 'tinta');
    T.ret(x - 26, y - 32, 18, 34, 'viva'); T.sombreado(x - 40, y - 44, 44, 46, 0.35, 'dir', { passo: 6 });
    const cor = T.escuro ? 'luz' : 'viva'; T.molde('M-6 34 V-20 A25 25 0 1 1 6 -20 V34 Z M6 8 h13 v9 h-13 Z M6 22 h17 v10 h-17 Z', x + 44, y - 34, 1.06, cor); T.circ(x + 44, y - 82, 10, 'papel');
  },
  passeio(K, x, y) { (PASSEIOS[K.paisagem] || PASSEIOS.cidade)(K, x, y); },
};

// O passeio é o cartão-postal: muda com a paisagem, no mesmo ponto.
const PASSEIOS = {
  mar({ T, verde }, x, y) {
    T.palmeira(x - 66, y, 122, verde); T.palmeira(x + 62, y, 96, verde); T.ret(x - 34, y - 26, 64, 28, 'viva2'); T.meio('COCO', x - 26, y - 20, 48, 14, 'papel'); T.ret(x - 32, y - 58, 4, 34, 'tinta'); T.ret(x + 24, y - 58, 4, 34, 'tinta');
    T.toldo(x - 36, y - 78, 68, 32, { n: 7, abre: 8 });
  },
  serra({ T, verde }, x, y) {
    T.araucaria(x + 58, y, 124, verde); T.araucaria(x - 74, y, 92, verde); for (const d of [-34, 20]) T.risco([[x + d * 1.2, y], [x + d * 0.8, y - 62]], 'tinta', 6); T.risco([[x - 38, y - 8], [x + 18, y - 54]], 'tinta', 4);
    T.ret(x - 46, y - 68, 84, 9, 'papel'); for (let i = 0; i < 6; i++) T.ret(x - 44 + i * 15.4, y - 88, 4, 22, 'papel'); T.ret(x - 46, y - 90, 84, 5, 'papel'); T.forma([[x - 56, y - 104], [x - 4, y - 128], [x + 48, y - 104]], 'viva');
    for (const d of [-42, 30]) T.ret(x + d, y - 106, 4, 40, 'tinta');
  },
  sertao({ T, verde }, x, y) {
    T.cacto(x + 68, y, 92, verde); T.ret(x - 32, y - 52, 52, 54, 'papel'); T.sombreado(x - 6, y - 52, 26, 54, 0.4, 'dir', { passo: 6 }); T.forma([[x - 40, y - 50], [x - 6, y - 82], [x + 28, y - 50]], 'viva'); T.ret(x - 17, y - 102, 22, 28, 'papel');
    T.forma([[x - 22, y - 100], [x - 6, y - 122], [x + 10, y - 100]], 'viva'); T.ret(x - 14, y - 26, 16, 28, 'tinta'); T.ret(x - 84, y - 16, 44, 16, 'viva2'); T.ret(x - 82, y - 46, 3, 32, 'tinta'); T.ret(x - 45, y - 46, 3, 32, 'tinta');
    T.toldo(x - 84, y - 58, 44, 24, { cores: ['viva2', 'papel'], n: 5, abre: 4 });
  },
  rio({ T, agua }, x, y) {
    T.g.fillStyle = T.tom(agua); T.g.beginPath(); T.g.ellipse(x - 14, y + 2, 84, 22, 0, 0, 7); T.g.fill(); T.caminho(`M${x - 84} ${y - 22} h118 l-14 24 h-96 Z`, 'viva'); T.ret(x - 76, y - 70, 92, 7, 'viva2'); T.ret(x - 76, y - 45, 98, 5, 'papel');
    T.ret(x - 74, y - 64, 90, 42, T.mistura('tinta', 'medio', 0.4));
    for (let i = 0; i < 4; i++) { T.ret(x - 76 + i * 30, y - 64, 4, 44, 'papel'); if (i < 3) for (const d of [-60, -38]) T.caminho(`M${x - 72 + i * 30} ${y + d} q13 16 26 0 q-13 8 -26 0 Z`, ['viva', 'luz', 'papel'][i]); } T.ret(x - 76, y - 45, 98, 5, 'papel');
    T.ret(x - 30, y - 92, 34, 23, 'papel'); T.ret(x - 24, y - 86, 22, 9, T.escuro ? 'luz' : 'tinta'); T.ret(x - 58, y - 100, 8, 32, 'tinta'); T.ret(x + 40, y - 14, 48, 8, 'papel'); for (const d of [46, 64, 80]) T.ret(x + d, y - 24, 5, 30, 'tinta');
  },
  campo({ T, verde }, x, y) {
    T.circ(x + 72, y - 56, 28, verde); T.circ(x + 58, y - 36, 20, verde); T.ret(x + 66, y - 34, 6, 36, 'tinta'); T.ret(x - 58, y - 18, 102, 20, 'papel'); for (const d of [-54, -24, 6, 34]) T.ret(x + d, y - 62, 6, 46, 'papel');
    for (let i = 0; i < 12; i++) if (i < 5 || i > 7) T.ret(x - 54 + i * 8, y - 34, 2.6, 18, 'papel'); T.caminho(`M${x - 72} ${y - 60} q44 -10 65 -50 q22 40 66 50 Z`, 'viva');
    T.sombreado(x - 7, y - 110, 66, 50, 0.45, 'dir', { passo: 6, dentro: new Path2D(`M${x - 72} ${y - 60} q44 -10 65 -50 q22 40 66 50 Z`) }); T.ret(x - 9, y - 124, 4, 16, 'tinta');
  },
  minas({ T }, x, y) {
    T.caminho(`M${x - 88} ${y + 2} q30 -92 88 -100 q56 0 84 100 Z`, T.mistura('medio', 'tinta', 0.25)); T.caminho(`M${x - 40} ${y + 2} v-38 q36 -32 72 0 v38 Z`, 'tinta');
    for (const [a, b, w, h] of [[-50, -44, 10, 46], [32, -44, 10, 46], [-58, -52, 108, 10]]) T.ret(x + a, y + b, w, h, 'papel'); T.caminho(`M${x - 30} ${y - 26} h48 l-7 20 h-34 Z`, 'viva');
    for (const d of [-18, -6, 6]) T.circ(x + d, y - 29, 7, T.escuro ? 'luz' : T.mistura('viva', 'luz', 0.6)); T.circ(x - 18, y - 3, 6, 'papel'); T.circ(x + 6, y - 3, 6, 'papel'); chamine(T, x + 72, y, 84);
  },
  cidade({ T, agua, verde }, x, y) {
    T.g.fillStyle = T.tom(verde); T.g.beginPath(); T.g.ellipse(x, y - 12, 92, 32, 0, 0, 7); T.g.fill(); T.g.fillStyle = T.tom(agua); T.g.beginPath(); T.g.ellipse(x + 6, y - 6, 70, 18, 0, 0, 7); T.g.fill();
    T.arvore(x - 60, y - 12, 104, T.mistura(verde, 'tinta', 0.2)); T.arvore(x + 74, y - 16, 78, T.mistura(verde, 'tinta', 0.2));
    T.molde('M-30 0 Q-35 -17 -15 -19 H13 Q20 -20 18 -35 Q15 -50 26 -52 Q38 -52 37 -41 L46 -38 L36 -35 Q31 -33 33 -17 Q33 -2 20 0 Z', x + 6, y - 6, 1.15, 'papel'); T.molde('M36 -41 L48 -37 L36 -35 Z', x + 6, y - 6, 1.15, 'viva');
  },
};

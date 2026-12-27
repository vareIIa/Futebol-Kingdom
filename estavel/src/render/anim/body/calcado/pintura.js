// Pintura da chuteira: por modelo, uma folha de 1024 px com as zonas (quanto de destaque,
// quanto de tinta de contraste, claro ou escuro) e outra com o relevo e o brilho. A cor não
// está aqui: vem por jogador, então 22 pares usam no máximo seis folhas. Desenhos próprios.
// Os quatro calçados de rua têm a deles, só na vitrine.
//
// O cabedal é pintado em milímetros sobre cada lado do pé: s do calcanhar (0) ao bico (300),
// h da sola (0) à borda (88). 0,3 mm por pixel.
import * as THREE from 'three';
import { F, FOLHA } from './malha.js';
import { forma, furos } from './forma.js';

const LS = 300, LH = 88; // lado do pé, em mm
// Tinta: d = destaque, c = contraste (cadarço, costura), l = luz (1 = a cor como é). Relevo:
// h = altura (mm, 1 = superfície), b = aspereza, t = material (0 liso, 1 couro, 2 malha, 3 tela).
const Z = (d = 0, c = 0, l = 1) => `rgb(${d * 255},${c * 255},${l * 128})`;
const Q = (h = 1, b = 0.4, t = 0) => `rgb(${h * 100},${b * 255},${t * 80})`;

class Pincel {
  constructor(px, relevo) {
    this.k = px / FOLHA;
    const tela = () => { const c = document.createElement('canvas'); c.width = c.height = px; return c.getContext('2d', { willReadFrequently: true }); };
    this.z = tela(); this.r = relevo ? tela() : null;
    this.g = relevo ? [this.z, this.r] : [this.z];
  }
  // Desenha dentro de um retângulo da folha, em mm: (0, 0) embaixo à esquerda, L×A.
  em(ret, L, A, f) {
    const k = this.k;
    for (const g of this.g) { g.save(); g.setTransform(k, 0, 0, k, 0, 0); g.beginPath(); g.rect(...ret); g.clip(); g.translate(ret[0] + 3, ret[1] + ret[3] - 3); g.scale((ret[2] - 6) / L, -(ret[3] - 6) / A); }
    f(); for (const g of this.g) g.restore();
  }
  pinta(z, q) { this.z.fillStyle = this.z.strokeStyle = z || 'transparent'; if (this.r) this.r.fillStyle = this.r.strokeStyle = q || 'transparent'; }
  traca(P, fecha, curva) {
    for (const g of this.g) {
      g.beginPath(); g.moveTo(P[0][0], P[0][1]);
      if (curva) for (let i = 1; i < P.length; i++) { const a = P[i], b = P[i + 1]; if (b) g.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); else g.lineTo(a[0], a[1]); }
      else for (let i = 1; i < P.length; i++) g.lineTo(P[i][0], P[i][1]);
      if (fecha) g.closePath();
    }
  }
  area(P, z, q, curva) { this.pinta(z, q); this.traca(P, true, curva); for (const g of this.g) g.fill(); }
  risco(P, w, z, q, curva = true, traco) { this.pinta(z, q); this.traca(P, false, curva); for (const g of this.g) { g.lineWidth = w; g.lineCap = traco ? 'butt' : 'round'; g.lineJoin = 'round'; g.setLineDash(traco || []); g.stroke(); g.setLineDash([]); } }
  ponto(x, y, a, b, z, q, giro = 0) { this.pinta(z, q); for (const g of this.g) { g.beginPath(); g.ellipse(x, y, a, b, giro, 0, 6.2832); g.fill(); } }
  // Peça costurada por cima: sombra na beirada, a peça, e o pesponto por dentro da borda.
  peca(P, z, q, curva, linha) { this.risco([...P, P[0]], 2.4, Z(0, 0, 0.72), null, curva); this.area(P, z, q, curva); if (linha) this.costura(linha, true); }
  // c: quanto a linha contrasta com o couro (0 = tom sobre tom).
  costura(P, curva = true, c = 0.5) { this.risco(P, 1.5, Z(0, 0, 0.8), Q(0.86, 0.5), curva); this.risco(P, 0.75, Z(0, c, 1.15), Q(1.16, 0.6), curva, [2.1, 0.9]); }
}

// Lados do pé: f(lado) desenha em mm; lado 0 = fora, 1 = dentro.
function lados(p, f) { for (const [i, r] of [F.fora, F.dentro].entries()) p.em(r, LS, LH, () => f(i)); }

// Gola do cano, gáspea dos ilhoses e costura de trás: comuns aos modelos com cadarço.
function acabamento(p, m, lado, { gola = Q(1.1, 0.9, 2), tira = Z(), brilho = 0.36 } = {}) {
  p.area([[0, 80], [96, 78], [132, 81], [146, 90], [0, 90]], Z(0, 0, 0.62), gola, true);
  p.risco([[0, 79], [96, 77], [132, 80], [147, 89]], 1.2, Z(0, 0, 0.55), Q(0.8, 0.7), true);
  const T = [[146, 90], [150, 76], [162, 71], [240, 70], [276, 71], [301, 71], [301, 90]];
  p.peca(T, tira, Q(1.42, brilho, 0), true, [[152, 88], [155, 78], [166, 74], [240, 73], [276, 74], [300, 74]]);
  for (const e of furos(forma(m))) if (e.lado === lado) {
    const x = e.u * LS, y = e.t * LH, k = 1 / e.estica;
    p.ponto(x, y, 2.9 * k, 2.9, Z(0, 0.55, 0.9), Q(1.75, 0.3)); p.ponto(x, y, 1.7 * k, 1.7, Z(0, 0, 0.12), Q(0.4, 0.9));
  }
  p.risco([[0, 0], [0, 80]], 2.6, Z(0, 0, 0.85), Q(1.3, 0.45), false);
}

// ---------- os seis desenhos ----------
const CABEDAL = [
  // Clássica: couro, bico acolchoado em gomos, contraforte e uma faixa larga cruzada.
  (p, lado) => {
    p.area([[0, 0], [LS, 0], [LS, LH], [0, LH]], Z(), Q(1, 0.40, 1));
    // Gomos: sulcos largos e rasos que acompanham o bico, com linha da cor do couro.
    for (const h of [17, 31, 45, 58]) { const P = [[190, h * 0.8], [235, h], [300, h]]; p.risco(P, 7, Z(0, 0, 0.95), Q(0.84, 0.42, 1)); p.risco(P, 3.4, Z(0, 0, 0.9), Q(0.66, 0.44, 1)); p.costura(P, true, 0.10); }
    p.peca([[70, -2], [196, -2], [203, 24], [214, 52], [226, 74], [150, 92], [60, 92], [58, 40]], Z(0, 0, 1), Q(1.35, 0.38, 1), true);
    p.costura([[193, 0], [200, 25], [211, 53], [222, 72]]); p.costura([[189, 0], [196, 26], [207, 54], [218, 73]]);
    p.peca([[92, -2], [126, -2], [172, 72], [146, 84]], Z(1), Q(1.62, 0.34, 1), false); p.costura([[95.5, 0], [147, 80]], false); p.costura([[123, 0], [167.5, 71]], false);
    p.peca([[-2, -2], [62, -2], [58, 26], [40, 52], [16, 66], [-2, 68]], Z(1), Q(1.55, 0.34, 1), true, [[58, 0], [54, 25], [37, 49], [14, 62], [0, 64]]);
  },
  // Rajada: sintético liso, um raio que rasga do calcanhar ao bico e estilhaços na frente.
  (p) => {
    p.area([[0, 0], [LS, 0], [LS, LH], [0, LH]], Z(), Q(1, 0.27));
    for (let s = -60; s < 320; s += 4.2) p.risco([[s, 0], [s + 60, 88]], 0.8, Z(0, 0, 0.94), Q(1.07, 0.32), false);
    p.area([[-2, -2], [80, -2], [60, 34], [36, 90], [-2, 90]], Z(0, 0, 0.78), Q(1.2, 0.5, 3), false);
    const raio = [[6, 12], [92, 40], [80, 24], [168, 52], [156, 31], [282, 47], [198, 14], [212, 27], [118, 5], [130, 18], [34, 3]];
    p.risco([...raio, raio[0]], 4.6, Z(0, 0, 0.55), Q(1.15, 0.3), false); p.area(raio, Z(1), Q(1.62, 0.22), false); p.risco([[40, 9], [140, 26], [134, 16], [222, 37], [214, 30]], 1.0, Z(1, 0, 0.72), Q(1.4, 0.3), false);
    for (const [s, h, L, w] of [[232, 60, 34, 5], [262, 64, 26, 4], [246, 12, 40, 5], [214, 66, 20, 3.4], [280, 26, 18, 4], [274, 54, 20, 3]]) p.area([[s - L / 2, h - w * 0.8], [s - L * 0.1, h + w / 2], [s + L / 2, h + w * 0.4], [s + L * 0.1, h - w / 2]], Z(1), Q(1.55, 0.22), false);
  },
  // Lâmina: a frente em outra cor, cortada em diagonal, com aletas em relevo na área do chute.
  (p) => {
    p.area([[0, 0], [LS, 0], [LS, LH], [0, LH]], Z(0, 0, 0.92), Q(1, 0.62, 3));
    p.peca([[128, -2], [302, -2], [302, 92], [232, 92], [196, 52]], Z(1), Q(1.35, 0.26), false);
    p.area([[120, -2], [128, -2], [196, 52], [232, 92], [224, 92], [188, 54]], Z(0, 1, 0.95), Q(1.6, 0.25), false);
    for (let k = 0; k < 13; k++) { const s = 158 + k * 11.2, a = 5 + k * 0.4; p.risco([[s, a], [s + 16, 26 + k * 0.8], [s + 22, 50 + k]], 3.6, Z(1, 0, 0.78), Q(1.42, 0.3)); p.risco([[s + 0.7, a], [s + 16.8, 26 + k * 0.8], [s + 22.6, 49 + k]], 1.9, Z(1, 0, 1.12), Q(2.05, 0.2)); }
    p.peca([[52, 8], [104, 8], [138, 44], [120, 60], [66, 48]], Z(), Q(1.4, 0.24), false); p.area([[62, 14], [101, 14], [126, 43], [115, 53], [72, 43]], Z(0, 0, 0.8), Q(1.15, 0.5), false);
  },
  // Meia: malha sem cadarço; o desenho é tecido, em faixas que se desfazem.
  (p) => {
    p.area([[0, 0], [LS, 0], [LS, LH], [0, LH]], Z(), Q(1, 0.86, 2));
    for (let k = 0; k < 8; k++) {
      const s0 = 262 - k * 27, w = 15 - k * 1.5;
      for (let j = 0; j < 30; j++) { const t = j / 29, s = s0 - 66 * t + 16 * Math.sin(t * 3.1), h = 4 + 60 * t; if ((j * 7 + k * 5) % 11 < 11 - k * 1.05 - (t > 0.75 ? (t - 0.75) * 30 : 0)) p.area([[s, h], [s + w, h], [s + w - 1.2, h + 2.0], [s - 1.2, h + 2.0]], Z(1), Q(1.12, 0.84, 2), false); }
    }
    for (let s = 0; s < 304; s += 3.1) p.risco([[s, 71], [s, 90]], 1.25, Z(0, 0, 0.8), Q(0.72, 0.9, 0), false);
    p.risco([[0, 86.9], [300, 86.9]], 2.4, Z(1), Q(1.3, 0.85, 2), false);
    p.area([[-2, -2], [302, -2], [302, 11], [250, 8], [150, 4], [60, 8], [-2, 15]], Z(0, 0, 0.82), Q(1.4, 0.3), true);
  },
  // Onda: linhas em relevo que correm pelo pé todo, juntas no bico e abertas atrás.
  (p) => {
    p.area([[0, 0], [LS, 0], [LS, LH], [0, LH]], Z(), Q(1, 0.33));
    for (let k = 0; k < 11; k++) {
      const P = []; for (let s = 300; s >= 18 + k * 6; s -= 8) { const u = 1 - s / 300; P.push([s, 6 + k * 6.6 + Math.sin(u * 9 + k * 0.34) * (2.5 + 9 * u) - 6 * u]); }
      const w = 3.9 - Math.abs(k - 4) * 0.36;
      p.risco(P, w + 1.6, Z(0, 0, 0.72), Q(1.1, 0.4)); p.risco(P, w, Z(k % 2 ? 0.25 : 1, 0, 1), Q(1.72, 0.24));
    }
    p.peca([[-2, -2], [56, -2], [46, 30], [20, 56], [-2, 60]], Z(0, 0, 0.9), Q(1.5, 0.3), true, [[52, 0], [42, 29], [18, 52], [0, 56]]);
  },
  // Pontilhada: pontos de borracha que diminuem do bico para o calcanhar.
  (p) => {
    p.area([[0, 0], [LS, 0], [LS, LH], [0, LH]], Z(), Q(1, 0.46));
    p.peca([[-2, -2], [104, -2], [120, 30], [128, 62], [138, 92], [-2, 92]], Z(0, 0, 0.88), Q(1.32, 0.55, 3), true, [[100, 0], [116, 30], [124, 62], [133, 88]]);
    for (let b = 0; b < 27; b++) for (let a = 0; a < 9; a++) {
      const s = 294 - b * 7.2, h = 6 + a * 7.6 + (b & 1) * 3.8, r = 2.7 * (1 - b / 34) * (h > 60 ? 0.8 : 1); if (h > 69) continue;
      p.ponto(s, h, r + 0.8, r + 0.8, Z(0, 0, 0.75), Q(1.05, 0.5)); p.ponto(s, h, r, r, Z(1), Q(1.95, 0.42)); p.ponto(s, h, r * 0.45, r * 0.45, Z(1, 0, 0.8), Q(1.65, 0.42));
    }
    p.area([[18, 20], [86, 20], [98, 34], [22, 34]], Z(1), Q(1.5, 0.3), false); p.area([[23, 40], [100, 40], [105, 47], [26, 47]], Z(1, 0, 0.9), Q(1.5, 0.3), false);
  },
];
// Os de rua (forma.js, do modelo 6 em diante).
const RUA = [
  // Tênis: couro liso em recortes, com o contraforte na cor de destaque e furinhos no bico.
  (p) => {
    p.area([[0, 0], [LS, 0], [LS, LH], [0, LH]], Z(), Q(1, 0.46, 1));
    p.peca([[196, -2], [302, -2], [302, 92], [262, 92], [238, 60], [214, 34]], Z(0, 0, 0.98), Q(1.3, 0.44, 1), true, [[202, 0], [218, 33], [242, 59], [264, 88]]);
    for (let i = 0; i < 5; i++) for (let j = 0; j < 4 - (i >> 1); j++) p.ponto(258 + i * 9, 40 + j * 9 + i * 2, 1.5, 1.5, Z(0, 0, 0.25), Q(0.5, 0.8));
    p.peca([[84, -2], [150, -2], [186, 40], [176, 74], [120, 74], [96, 40]], Z(0, 0, 0.96), Q(1.35, 0.44, 1), true, [[89, 0], [100, 38], [123, 70], [173, 70], [181, 41], [148, 1]]);
    for (const s of [0, 13]) p.risco([[112 + s, 8], [132 + s, 34], [150 + s, 62]], 5, Z(1), Q(1.6, 0.4), true);
    p.peca([[-2, -2], [52, -2], [50, 34], [34, 62], [-2, 70]], Z(1), Q(1.5, 0.42, 1), true, [[48, 0], [46, 33], [31, 58], [0, 66]]);
  },
  // Corrida: tela com tiras finas coladas, que abrem do solado para os ilhoses.
  (p) => {
    p.area([[0, 0], [LS, 0], [LS, LH], [0, LH]], Z(), Q(1, 0.78, 3)); p.area([[-2, -2], [302, -2], [302, 13], [200, 9], [90, 9], [-2, 18]], Z(0, 0, 0.8), Q(1.3, 0.5), true);
    for (let k = 0; k < 5; k++) p.risco([[96 + k * 25, -2], [120 + k * 23, 34], [158 + k * 21, 76]], 5.2 - k * 0.4, Z(1), Q(1.55, 0.34), true);
    p.peca([[-2, -2], [70, -2], [58, 22], [40, 46], [30, 78], [-2, 82]], Z(1, 0, 0.92), Q(1.45, 0.4), true); p.risco([[8, 30], [34, 32]], 6, Z(0, 1, 1), Q(1.55, 0.3), false);
    p.peca([[262, -2], [302, -2], [302, 40], [286, 34]], Z(1, 0, 0.92), Q(1.35, 0.4), true);
  },
  // Cano alto: bico e contraforte em outra cor, cano acolchoado em gomos.
  (p) => {
    p.area([[0, 0], [LS, 0], [LS, LH], [0, LH]], Z(), Q(1, 0.42, 1));
    p.peca([[214, -2], [302, -2], [302, 30], [258, 27], [228, 15]], Z(1), Q(1.4, 0.4, 1), true, [[220, 0], [232, 12], [260, 23], [300, 26]]);
    for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) p.ponto(252 + i * 8, 42 + j * 9 + (i & 1) * 4, 1.5, 1.5, Z(0, 0, 0.25), Q(0.5, 0.8));
    p.peca([[70, -2], [190, -2], [206, 30], [172, 44], [128, 34], [84, 30]], Z(0, 0, 0.94), Q(1.35, 0.42, 1), true, [[76, 1], [88, 26], [128, 30], [171, 39], [200, 28], [187, 1]]);
    p.peca([[60, 40], [150, 48], [140, 68], [58, 62]], Z(1), Q(1.5, 0.4, 1), true, [[64, 44], [145, 52], [137, 64], [62, 58]]);
    p.peca([[-2, -2], [60, -2], [56, 34], [40, 70], [-2, 72]], Z(1), Q(1.5, 0.42, 1), true, [[56, 0], [52, 33], [37, 66], [0, 68]]);
    for (const h of [70, 75]) p.risco([[42, h], [146, h + 3]], 1.6, Z(0, 0, 0.6), Q(0.6, 0.6), true);
  },
  // Sapato: couro engraxado, biqueira costurada e furinhos na emenda.
  (p) => {
    p.area([[0, 0], [LS, 0], [LS, LH], [0, LH]], Z(), Q(1, 0.20));
    p.peca([[222, -2], [302, -2], [302, 92], [252, 92], [236, 46]], Z(0, 0, 1.04), Q(1.3, 0.15), true, [[226, 0], [240, 46], [255, 88]]); p.costura([[229, 0], [243, 46], [258, 88]], true, 0.12);
    for (let i = 0; i < 17; i++) { const t = i / 16; p.ponto(233 + 31 * t * t - 0.5 + 14 * t * (1 - t), 4 + 84 * t, 1.1, 1.1, Z(0, 0, 0.3), Q(0.5, 0.7)); }
    p.peca([[-2, -2], [120, -2], [138, 34], [162, 62], [150, 92], [-2, 92]], Z(0, 0, 0.98), Q(1.28, 0.19), true, [[115, 0], [133, 35], [156, 62]]); p.costura([[0, 60], [40, 56], [62, 30], [66, 0]], true, 0.12);
  },
];
const ACAB_RUA = [{ brilho: 0.44 }, { tira: Z(1, 0, 0.92), brilho: 0.4 }, { tira: Z(0, 0, 0.96), brilho: 0.42 }, { gola: Q(1.1, 0.4), brilho: 0.18 }];
const ACAB = [{ brilho: 0.38 }, { tira: Z(0, 0, 0.85) }, { tira: Z(1, 0, 0.88), brilho: 0.24 }, null, { tira: Z(0, 0, 0.9) }, {}];

function sola(p, m) {
  p.em(F.sola, 264, 112, () => {
    const X = (x) => x + 62, Y = (z) => z + 56;
    p.area([[0, 0], [264, 0], [264, 112], [0, 112]], Z(0, 0, 0.94), Q(1, 0.38));
    // Alma da placa no meio do pé e sulcos onde a ponta dobra.
    p.area([[X(-20), Y(-9)], [X(30), Y(-15)], [X(84), Y(-22)], [X(84), Y(18)], [X(30), Y(13)], [X(-20), Y(9)]], Z(1), Q(1.6, 0.26), true);
    p.area([[X(-4), Y(-4)], [X(74), Y(-12)], [X(74), Y(8)], [X(-4), Y(4)]], Z(1, 0, 0.72), Q(1.25, 0.5), true);
    for (let k = 0; k < 6; k++) { const x = 92 + k * 8.5; p.risco([[X(x - 5), Y(-44)], [X(x + 4), Y(-3)], [X(x - 5), Y(40)]], 2.6, Z(0, 0, 0.7), Q(0.55, 0.5)); }
    for (const [x, z] of [[169, 10], [166.5, -23.5], [139, 32.5], [142.5, -36.5], [106, 36.5], [109, -37.5], [-13, 24.5], [-14, -22.5], [-42, 17.5], [-42, -16.5]]) { p.ponto(X(x), Y(z), 11, 11, Z(0, 0, 0.72), Q(1.3, 0.4)); p.ponto(X(x), Y(z), 9.6, 9.6, Z(m === 5 || m === 1 ? 1 : 0, 0, 0.9), Q(1.55, 0.36)); }
  });
  p.em(F.borda, 600, 10, () => {
    p.area([[0, 0], [600, 0], [600, 10], [0, 10]], Z(0, 0, 1), Q(1, 0.34));
    p.risco([[0, 6.4], [600, 6.4]], 0.9, Z(0, 0, 0.6), Q(0.7, 0.6), false);
    if (m === 0 || m === 4) p.area([[0, 7], [600, 7], [600, 10], [0, 10]], Z(1), Q(1.1, 0.34), false);
  });
}
// Solado de rua: ranhuras no fundo e a parede com friso.
function solaRua(p, k) {
  p.em(F.sola, 264, 112, () => {
    p.area([[0, 0], [264, 0], [264, 112], [0, 112]], Z(0, 0, k === 3 ? 0.9 : 0.86), Q(1, 0.7));
    if (k < 3) for (let x = -40; x < 300; x += 7.5) p.risco([[x, 0], [x + 9, 28], [x, 56], [x + 9, 84], [x, 112]], 2.2, Z(0, 0, 0.62), Q(0.45, 0.8), false);
  });
  p.em(F.borda, 600, 26, () => {
    p.area([[0, 0], [600, 0], [600, 26], [0, 26]], Z(0, 0, 1), Q(1, k === 3 ? 0.3 : 0.55));
    if (k === 0) { p.risco([[0, 20], [600, 20]], 1, Z(0, 0, 0.72), Q(0.6, 0.7), false); p.costura([[0, 22.6], [600, 22.6]], false, 0); p.risco([[0, 4], [600, 4]], 1, Z(0, 0, 0.75), Q(0.6, 0.7), false); }
    if (k === 1) { p.area([[0, 0], [600, 0], [600, 5], [0, 5]], Z(0, 0, 0.14), Q(1.1, 0.7), false); const P = Array.from({ length: 61 }, (_, i) => [i * 10, 13 + 3.4 * Math.sin(i * 0.63)]); p.risco(P, 2.6, Z(1), Q(0.7, 0.5)); }
    if (k === 2) { p.risco([[0, 17.5], [600, 17.5]], 2.8, Z(1), Q(1.05, 0.55), false); for (let x = 0; x < 600; x += 3) p.risco([[x, 1], [x, 9]], 1, Z(0, 0, 0.8), Q(0.6, 0.7), false); }
    if (k === 3) { p.risco([[0, 13], [600, 13]], 1.2, Z(0, 0, 0.6), Q(0.7, 0.5), false); p.risco([[0, 23], [600, 23]], 1.1, Z(0, 0.6, 1), Q(1.2, 0.6), false, [2.4, 1.6]); }
  });
}
function miudezas(p, m, longe) {
  p.em(F.lingua, 52, 95, () => {
    p.area([[0, 0], [52, 0], [52, 95], [0, 95]], Z(0, 0, m ? 0.86 : 0.96), Q(1, m ? 0.72 : 0.4, m ? 3 : 1));
    if (m === 0) { p.costura([[4, 95], [4, 22], [9, 8], [26, 4], [43, 8], [48, 22], [48, 95]], true, 0.35); p.risco([[26, 22], [37, 38], [26, 54], [15, 38], [26, 22]], 1.8, Z(0, 0, 0.62), Q(0.7, 0.5), false); p.area([[26, 29], [32, 38], [26, 47], [20, 38]], Z(0, 0, 0.72), Q(1.35, 0.3), false); }
    else {
      for (let h = 10; h < 66; h += 9) p.risco([[8, h], [44, h]], 2.2, Z(0, 0, 0.8), Q(0.7, 0.8), false);
      p.peca([[13, 76], [39, 76], [39, 91], [13, 91]], Z(1), Q(1.4, 0.4), false); p.area([[26, 78.5], [31, 83.5], [26, 88.5], [21, 83.5]], Z(1, 0, 0.55), Q(1.7, 0.3), false);
    }
    if (longe && m) for (let h = 12; h < 74; h += 12) p.risco([[0, h], [52, h + 5]], 5, Z(0, 1, 1), null, false);
  });
  p.em(F.forro, 60, 40, () => { p.area([[0, 0], [60, 0], [60, 40], [0, 40]], Z(0, 0, 1), Q(1, 0.95, 2)); });
  p.em(F.fio, 50, 9, () => {
    p.area([[0, 0], [50, 0], [50, 9], [0, 9]], Z(0, 1, 1), Q(1, 0.85));
    for (let x = -9; x < 52; x += 1.55) { p.risco([[x, 0], [x + 4.5, 4.5], [x, 9]], 0.55, Z(0, 1, 0.8), Q(0.78, 0.9), false); }
  });
  p.em(F.liso, 10, 10, () => p.area([[0, 0], [10, 0], [10, 10], [0, 10]], Z(0, 0, 1), Q(1, 0.34)));
  p.em(F.ponta, 10, 10, () => p.area([[0, 0], [10, 0], [10, 10], [0, 10]], [0, 3].includes(m) ? Z(0, 0, 0.88) : Z(1), Q(1, 0.42)));
}

function pinta(m, px, relevo, longe) {
  const p = new Pincel(px, relevo);
  p.pinta(Z(), Q()); for (const g of p.g) g.fillRect(0, 0, px, px);
  const k = m - CABEDAL.length, D = k < 0 ? CABEDAL[m] : RUA[k], A = k < 0 ? ACAB[m] : ACAB_RUA[k];
  lados(p, (l) => { D(p, l); if (A) acabamento(p, m, l, A); });
  if (k < 0) sola(p, m); else solaRua(p, k); miudezas(p, m === 9 ? 0 : m, longe);
  return p;
}

// ---------- relevo → normal ----------
// Grão miúdo por material (alturas em centésimos de mm), em ladrilhos de 128 px.
let graos = null;
function fazGraos() {
  const n = 128, o = [1, 2, 3].map(() => new Float32Array(n * n)); let s = 77; const rnd = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
  // Couro: células irregulares, como poros.
  const c = 4.6, g = Math.round(n / c), P = Array.from({ length: g * g }, () => [rnd(), rnd()]), q = n / g;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let a = 99, b = 99; const gx = Math.floor(x / q), gy = Math.floor(y / q);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const p = P[((gy + j + g) % g) * g + (gx + i + g) % g], d = Math.hypot((gx + i + p[0]) * q - x, (gy + j + p[1]) * q - y); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
    o[0][y * n + x] = -7 * Math.exp(-(b - a) * 0.9);
    // Malha: pontos em V. Tela: furos em colmeia.
    const u = x % 8, v = (y + (u < 4 ? u : 8 - u) * 1.1) % 6.4; o[1][y * n + x] = 8 * Math.cos((v / 6.4) * 6.2832) + 7 * Math.cos((u / 4) * 6.2832);
    const l = Math.floor(y / 8), hx = ((x + (l & 1) * 4) % 8) - 3.5, hy = (y % 8) - 3.5; o[2][y * n + x] = -17 * Math.exp(-(hx * hx + hy * hy) / 3.4);
  }
  return o;
}
// Milímetros por pixel (ao comprido, na altura) de cada peça da folha.
const ESCALA = [[F.fora, 0.29, 0.25], [F.dentro, 0.29, 0.25], [F.sola, 0.42, 0.42], [F.borda, 0.58, 0.16], [F.lingua, 0.28, 0.36], [F.forro, 0.3, 0.3], [F.fio, 0.27, 0.16], [F.liso, 0.3, 0.3], [F.ponta, 0.3, 0.3]];
function normais(ctx) {
  graos ||= fazGraos();
  const n = FOLHA, D = ctx.getImageData(0, 0, n, n).data, o = new Uint8Array(n * n * 4);
  for (const [[x0, y0, w, h], mx, my] of ESCALA) {
    const A = new Float32Array(w * h), B = new Float32Array(w * h);
    // Um borrão curto arredonda as beiradas; o grão entra depois dele.
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y0 + y) * n + x0, l = Math.max(0, x - 1), r = Math.min(w - 1, x + 1); B[y * w + x] = (D[(i + l) * 4] + 2 * D[(i + x) * 4] + D[(i + r) * 4]) * 0.25; }
    for (let y = 0; y < h; y++) {
      const a = Math.max(0, y - 1) * w, b = y * w, c = Math.min(h - 1, y + 1) * w;
      for (let x = 0; x < w; x++) { const t = Math.round(D[((y0 + y) * n + x0 + x) * 4 + 2] / 80), i = b + x; A[i] = (B[a + x] + 2 * B[i] + B[c + x]) * 0.25 + (t ? graos[t - 1][(y & 127) * 128 + (x & 127)] : 0); }
    }
    const kx = 0.01 / (2 * mx), ky = 0.01 / (2 * my);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, nx = -(A[y * w + Math.min(w - 1, x + 1)] - A[y * w + Math.max(0, x - 1)]) * kx, ny = -(A[Math.min(h - 1, y + 1) * w + x] - A[Math.max(0, y - 1) * w + x]) * ky, l = 1 / Math.sqrt(nx * nx + ny * ny + 1), j = ((y0 + y) * n + x0 + x) * 4;
      o[j] = (nx * l * 0.5 + 0.5) * 255; o[j + 1] = (ny * l * 0.5 + 0.5) * 255; o[j + 2] = D[j + 1]; o[j + 3] = 255;
    }
  }
  return o;
}

const folhas = [];
function textura(t) { t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t; }
// Folha do modelo m: { zonas, relevo }. Fica guardada: os seis modelos servem todas as cenas.
export function* folha(m) {
  if (folhas[m]) return folhas[m];
  const p = pinta(m, FOLHA, true); yield;
  const N = normais(p.r); yield;
  return (folhas[m] = { zonas: textura(new THREE.CanvasTexture(p.z.canvas)), relevo: textura(new THREE.DataTexture(N, FOLHA, FOLHA)) });
}
// Os seis modelos pequenos, um por camada, para a malha de longe.
let miuda = null;
export function folhaLonge() {
  if (miuda) return miuda;
  const n = 128, D = new Uint8Array(n * n * 4 * CABEDAL.length);
  for (let m = 0; m < CABEDAL.length; m++) D.set(pinta(m, n, false, true).z.getImageData(0, 0, n, n).data, m * n * n * 4);
  return (miuda = textura(new THREE.DataArrayTexture(D, n, n, CABEDAL.length)));
}

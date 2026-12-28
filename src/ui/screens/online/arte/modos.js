// Os cartazes dos jogos: em um olhar, quantos de cada lado, o tamanho do gol e se tem parede.
//   pintaModo(g, W, H, id)   id: os de campos.js, ou 'tanto' (a carta de quem não escolhe)
// Cada cartaz tem as suas três tintas, como se cada um tivesse saído de uma gráfica. O assunto
// fica nos 700 do meio da folha: em pé corta os lados, deitado mostra o resto do muro.
import { folha } from '../../../arte/traco.js';
import { mixLab } from '../../../theme.js';
import { modoDe } from '../../../../data/campos.js';
import { bola } from '../../../arte/lugares/pecas.js';
import { atleta, sombraDe } from './gente.js';

const tintas = (fundo, tinta, luz, papel, viva, viva2, chao) => ({ ceu: [fundo, fundo, fundo], tinta, luz, papel, viva, viva2, chao, longe: mixLab(fundo, papel, 0.22), medio: mixLab(fundo, tinta, 0.3), perto: mixLab(fundo, tinta, 0.6), hora: 'manha' });
export const TINTAS = {
  futsal: tintas(0x2456b8, 0x0f1a3a, 0xffd23c, 0xf8f0dc, 0xffd23c, 0xf8f0dc, 0xe08a3a),
  gaiola: tintas(0x2a2440, 0x120e20, 0xffb03a, 0xf6ead2, 0xff6a2e, 0x3fd0c0, 0x4a3f63),
  golzinho: tintas(0xf6c325, 0x33200f, 0xfff3c4, 0xfdf4dc, 0x17805a, 0xd93a26, 0x7d6a58),
  dupla: tintas(0xe2472c, 0x3a0f16, 0xffd86b, 0xfdf0d9, 0xfdf0d9, 0x1d3f86, 0x9c2f24),
  mano: tintas(0x127a52, 0x062b20, 0xffd23c, 0xf7efd8, 0xffd23c, 0xf7efd8, 0x0c5a3d),
  tanto: tintas(0xf1e6cc, 0x17191d, 0xffd23c, 0xfffaf0, 0xe2472c, 0x2456b8, 0xe0d2b2),
};

const CHAO = 556, M = 96; // onde a parede encontra o chão, e um metro ali
// Um ponto do chão: x em pixels na linha de trás, z de 1 (lá) para a frente.
const P = (x, z) => [800 + (x - 800) * z, 300 + (CHAO - 300) * z];

function chao(T, cor) {
  T.ret(-10, CHAO, 1620, 910 - CHAO, cor); T.reticula(0, CHAO, 1600, 900 - CHAO, 'tinta', (u, v) => 0.05 + v * 0.42, { passo: 15 });
}
// O número de cada lado, enorme, impresso atrás de todo mundo.
// Em folha estreita ele encolhe até caber.
const numero = (T, id, cor) => { const w = Math.min(684, T.larga * 0.95); T.meio(modoDe(id).curto.replace('x', '×'), 800 - w / 2, 44, w, 300, cor); };

// O gol na medida de verdade do modo, com a rede.
function gol(T, id, cor = 'papel', listra = null) {
  const [w, h] = modoDe(id).gol, L = w * M, A = h * M, x = 800 - L / 2, y = CHAO + 4, g = T.g, f = Math.min(34, L * 0.14);
  T.forma([[x, y], [x, y - A], [x + L, y - A], [x + L, y]], 'tinta', 0.32);
  g.strokeStyle = T.tom(cor, 0.72); g.lineWidth = 2.2; g.beginPath();
  for (let i = 0; i <= Math.round(w * 6); i++) { const q = i / Math.round(w * 6); g.moveTo(x + L * q, y - A); g.lineTo(x + f + (L - 2 * f) * q, y - A + f * 0.6); g.lineTo(x + f * 0.7 + (L - 1.4 * f) * q, y - 9); }
  for (let i = 1; i <= Math.round(h * 6); i++) { const q = i / Math.round(h * 6); g.moveTo(x, y - A * q); g.lineTo(x + f, y - 9 - (A - f * 0.6 - 9) * q); g.lineTo(x + L - f, y - 9 - (A - f * 0.6 - 9) * q); g.lineTo(x + L, y - A * q); }
  g.stroke(); T.risco([[x, y], [x, y - A], [x + L, y - A], [x + L, y]], cor, 11);
  if (listra) for (let i = 0; i < Math.round(h * 2.4); i++) { const b = A / Math.round(h * 2.4); for (const q of [x, x + L]) if (i % 2) T.ret(q - 6, y - b * (i + 1), 12, b, listra); }
  return { x, y, L, A };
}
// Mureta em volta: a do fundo e as duas dos lados, que vêm na nossa direção.
function mureta(T, cor, alto = 1.05) {
  const a = alto * M, claro = T.mistura(cor, 'papel', 0.42), lado = T.mistura(cor, 'tinta', 0.3);
  T.ret(330, CHAO - a, 940, a + 2, cor); T.ret(330, CHAO - a - 8, 940, 12, claro);
  for (const s of [-1, 1]) { const x = 800 + s * 470, [fx, fy] = P(x, 2.5); T.forma([[x, CHAO + 2], [x, CHAO - a], [fx, fy - a * 2.5], [fx, fy]], lado); T.forma([[x, CHAO - a - 8], [x, CHAO - a + 4], [fx, fy - a * 2.5 + 14], [fx, fy - a * 2.5 - 14]], claro); }
  T.sombreado(330, CHAO - a, 940, a, 0.45, 'baixo', { passo: 10 });
}
// Caminho da bola que bateu na parede: a tabela, em traços.
function tabela(T, pts, cor = 'papel') { T.g.save(); T.g.setLineDash([22, 16]); T.risco(pts, cor, 7); T.g.restore(); for (const [x, y] of pts.slice(1, -1)) for (let i = 0; i < 5; i++) { const a = -0.4 + i * 0.95; T.risco([[x + Math.cos(a) * 16, y + Math.sin(a) * 16], [x + Math.cos(a) * 34, y + Math.sin(a) * 34]], cor, 6); } }
// lista: [pose, x, y, altura, time (0 ou 1), lado, número, pele]
function time(T, lista, a, b) {
  for (const [pose, x, y, h, t, lado, n = '', pele = 0] of [...lista].sort((p, q) => p[2] - q[2])) { sombraDe(T, x, y + 2, h * 0.24, 0.34); atleta(T, x, y, h, pose, { ...(t ? b : a), lado, numero: h > 210 ? n : '', pele }); }
}
// Risco da zona: de fora não vale.
function zona(T, z, cor, w = 9) { const pts = []; for (let i = 0; i <= 24; i++) { const a = (i / 24) * Math.PI; pts.push(P(800 - Math.cos(a) * 270, 1 + Math.sin(a) * z)); } T.risco(pts, cor, w, 0.9); }

const CARTAZ = {
  futsal(T, c) {
    T.reticula(0, 0, 1600, CHAO, 'tinta', (u, v) => 0.42 * (1 - v), { passo: 15 }); numero(T, 'futsal', T.mistura(c.ceu[0], 'papel', 0.46));
    chao(T, 'chao'); T.risco([P(300, 1.03), P(1300, 1.03)], 'papel', 7); T.risco([P(478, 1.03), P(478, 2.6)], 'papel', 9); T.risco([P(1122, 1.03), P(1122, 2.6)], 'papel', 9); zona(T, 0.34, 'papel', 6);
    gol(T, 'futsal', 'papel', 0xe2472c); atleta(T, 800, CHAO + 12, 172, 'goleiro', { camisa: 0x3fb87a, calcao: 'tinta', meia: 0x3fb87a, chuteira: 'papel', pele: 2 });
    const A = { camisa: 'viva', calcao: 'tinta', meia: 'viva', chuteira: 'papel', detalhe: 'tinta' }, B = { camisa: 'papel', calcao: 0xe2472c, meia: 'papel', chuteira: 'tinta', detalhe: 'tinta' };
    time(T, [['marca', 662, 600, 176, 1, -1, '', 1], ['marca', 946, 606, 178, 1, -1, '', 3], ['corre', 548, 626, 190, 0, 1, '', 1], ['toca', 1072, 634, 194, 0, -1, '', 4], ['dribla', 1000, 690, 220, 0, -1, 7, 2], ['marca', 850, 690, 214, 1, 1, 3, 0], ['corre', 520, 736, 236, 1, 1, 8, 2]], A, B);
    time(T, [['arma', 712, 822, 400, 0, 1, 10, 0]], A, B); bola(T, 872, 806, 26);
  },
  gaiola(T, c) {
    T.reticula(0, 0, 1600, 900, 'viva', (u, v) => 0.62 * Math.max(0, 1 - Math.hypot((u - 0.5) * 2.4, (v - 0.36) * 1.9)), { passo: 16 });
    chao(T, 'chao'); mureta(T, 'perto', 0.8);
    // A grade cobre o fundo e os lados inteiros: ninguém sai, nem a bola.
    const g = T.g, malha = (d, a) => T.dentro(d, () => { g.strokeStyle = T.tom('papel', a); g.lineWidth = 3; g.beginPath(); for (let x = -900; x < 2500; x += 44) { g.moveTo(x, 0); g.lineTo(x + 900, 900); g.moveTo(x + 900, 0); g.lineTo(x, 900); } g.stroke(); });
    malha(`M330 0 H1270 V${CHAO - 80} H330 Z`, 0.3); for (const x of [330, 565, 800, 1035, 1270]) T.ret(x - 7, -10, 14, CHAO - 70, 'papel'); T.ret(330, 30, 940, 12, 'papel'); T.ret(330, CHAO - 92, 940, 12, 'papel'); numero(T, 'gaiola', 'luz');
    gol(T, 'gaiola', 'luz'); atleta(T, 770, CHAO + 14, 170, 'goleiro', { camisa: 'papel', calcao: 'tinta', meia: 'papel', chuteira: 'luz', pele: 1 });
    const A = { camisa: 'viva', calcao: 'tinta', meia: 'viva', chuteira: 'luz' }, B = { camisa: 'viva2', calcao: 'papel', meia: 'viva2', chuteira: 'papel', detalhe: 'tinta' };
    tabela(T, [[620, 700], [1010, 380], [1086, 640]], 'luz');
    time(T, [['marca', 662, 616, 186, 1, 1, '', 2], ['corre', 1012, 628, 192, 0, -1, '', 3], ['marca', 906, 668, 206, 1, -1, '', 0], ['corre', 508, 668, 210, 0, 1, '', 4], ['marca', 1080, 768, 272, 1, -1, 4, 1]], A, B);
    time(T, [['chuta', 640, 838, 390, 0, 1, 9, 0]], A, B); bola(T, 896, 742, 27);
  },
  golzinho(T, c) {
    T.reticula(0, 0, 1600, CHAO, 'viva2', (u, v) => 0.5 * v ** 1.6, { passo: 15 }); numero(T, 'golzinho', T.mistura(c.ceu[0], 'viva2', 0.62));
    // O muro da rua: tijolo aparente onde o reboco caiu.
    T.ret(330, CHAO - 118, 940, 120, 'papel'); T.ret(330, CHAO - 128, 940, 14, 'viva2'); for (const [x, y, w] of [[380, 24, 150], [986, 40, 190], [560, 66, 96]]) for (let j = 0; j < 3; j++) for (let i = 0; i < w / 34; i++) T.ret(x + i * 34 + (j % 2) * 15, CHAO - 110 + y * 0.6 + j * 17, 30, 13, T.mistura('viva2', 'papel', 0.25)); T.sombreado(330, CHAO - 118, 940, 118, 0.3, 'baixo', { passo: 10 });
    chao(T, 'chao'); zona(T, 0.62, 'papel');
    gol(T, 'golzinho', 'papel'); // e um par de chinelos marcando o outro gol, aqui na frente
    for (const [x, r] of [[520, -0.5], [1078, 0.4]]) { const g = T.g; g.save(); g.translate(x, 846); g.rotate(r); T.oval(0, 6, 46, 20, 'tinta', 0.4); T.oval(0, 0, 44, 18, 'viva2'); T.oval(-3, -4, 38, 13, 'luz'); T.risco([[-8, -6], [14, -20], [22, -2]], 'viva2', 7); g.restore(); }
    const A = { camisa: 'viva', calcao: 'papel', meia: 'viva', chuteira: 'tinta' }, B = { camisa: 'viva2', calcao: 'tinta', meia: 'viva2', chuteira: 'papel' };
    time(T, [['marca', 910, 634, 214, 1, -1, '', 3], ['corre', 548, 664, 228, 0, 1, 7, 1], ['marca', 648, 700, 246, 1, 1, 5, 4], ['toca', 1050, 730, 268, 0, -1, 11, 2], ['marca', 902, 806, 316, 1, -1, 2, 1]], A, B);
    time(T, [['dribla', 700, 844, 372, 0, 1, 8, 0]], A, B); bola(T, 850, 838, 27);
  },
  dupla(T, c) {
    T.reticula(0, 0, 1600, CHAO, 'tinta', (u, v) => 0.5 * (1 - v) ** 1.4, { passo: 15 }); numero(T, 'dupla', T.mistura(c.ceu[0], 'luz', 0.55));
    chao(T, 'chao'); mureta(T, T.mistura('viva2', c.ceu[0], 0.12), 1.1); zona(T, 0.52, 'luz'); gol(T, 'dupla', 'papel');
    const A = { camisa: 'papel', calcao: 'viva2', meia: 'papel', chuteira: 'luz', detalhe: 'viva2' }, B = { camisa: 'viva2', calcao: 'papel', meia: 'viva2', chuteira: 'papel' };
    tabela(T, [[676, 724], [1066, 486], [1016, 676]], 'luz');
    time(T, [['marca', 700, 648, 238, 1, 1, 4, 1], ['corre', 1036, 742, 300, 0, -1, 7, 3], ['marca', 850, 738, 288, 1, -1, 6, 4]], A, B);
    time(T, [['toca', 592, 846, 420, 0, 1, 10, 0]], A, B); bola(T, 770, 806, 27);
  },
  mano(T, c) {
    T.reticula(0, 0, 1600, 900, 'luz', (u, v) => 0.5 * Math.max(0, 1 - Math.hypot((u - 0.5) * 2.7, (v - 0.55) * 1.8)), { passo: 16 }); numero(T, 'mano', T.mistura(c.ceu[0], 'luz', 0.8));
    chao(T, 'chao'); mureta(T, 'perto', 0.9); zona(T, 0.44, 'papel', 7); gol(T, 'mano', 'papel');
    const A = { camisa: 'viva', calcao: 'tinta', meia: 'viva', chuteira: 'papel', detalhe: 'tinta' }, B = { camisa: 0xe2472c, calcao: 'papel', meia: 0xe2472c, chuteira: 'tinta' };
    time(T, [['dribla', 622, 836, 500, 0, 1, 10, 0], ['marca', 1012, 826, 484, 1, -1, 3, 3]], A, B); bola(T, 818, 822, 32);
  },
  tanto(T) {
    T.reticula(0, 0, 1600, 900, 'luz', (u, v) => 0.75 * Math.max(0, 1 - Math.hypot((u - 0.5) * 2.4, (v - 0.44) * 1.5)), { passo: 17 });
    // Uma interrogação cujo ponto é a bola: quem prega aqui deixa o outro (ou a sorte) decidir.
    T.caminho('M632 300 C632 150 720 78 822 78 C940 78 1010 158 1010 258 C1010 384 872 404 866 540', 'viva', { traco: 96 }); T.caminho('M652 320 C652 190 730 120 822 120', 'papel', { traco: 12, a: 0.7 });
    T.oval(860, 772, 92, 18, 'tinta', 0.35); bola(T, 860, 686, 82, 'papel');
    for (const [x, y, r] of [[520, 180, 0.3], [1086, 470, -0.4], [560, 620, -0.2], [1098, 170, 0.2]]) { const g = T.g; g.save(); g.translate(x, y); g.rotate(r); T.risco([[-26, 0], [26, 0]], 'viva2', 13); T.risco([[0, -26], [0, 26]], 'viva2', 13); g.restore(); }
  },
};

export function pintaModo(g, W, H, id) {
  const c = TINTAS[id], T = folha(g, W, H, c, 9); T.larga = W / Math.max(W / 1600, H / 900);
  T.ret(-10, -10, 1620, 920, c.ceu[0]); CARTAZ[id](T, c); T.gasto(0.3);
}

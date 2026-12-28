// As quadras do jogo online e do jogo rápido, no traço de arte/traco.js. A mesma pintura é o
// cartaz do lugar e o fundo da sala: dois bonecos ficam em pé no meio, com o gol entre eles.
//   pintaQuadra(g, W, H, { id, hora, bola, duelo, sobe })   bola: uma esperando no meio · duelo:
//   dois recortes frente a frente, [{ camisa, calcao, meia, pele, numero, detalhe }] de cada lado ·
//   sobe: quanto o desenho sobe (fração da tela), para o gol aparecer acima do que cobre o pé
// Todas usam a mesma perspectiva, a da câmera da vitrine: P(x, z, y) leva metros para a folha
// (z 1 é a borda de baixo, FUNDO é a parede de trás), então gol, muro e gente têm o tamanho certo.
import { folha, paletaDe } from '../../../arte/traco.js';
import { bola, camisa, gato, onibus } from '../../../arte/lugares/pecas.js';
import { atleta, sombraDe } from './gente.js';

const HORIZ = 470, BASE = 430, METRO = 328, FUNDO = 2.8;
const P = (x, z = FUNDO, y = 0) => [800 + (x * METRO) / z, HORIZ + (BASE - y * METRO) / z];
const CHAO = P(0)[1];
// A hora do campo (campos.js) na paleta do desenho.
export const horaDaArte = (h) => ({ dusk: 'tarde', day: 'manha', night: 'noite' }[h] || h);

// ---------- o que se repete ----------

// Chão que foge, com a retícula escurecendo para a frente.
function chao(T, cor, q = 0.3) { T.ret(-10, CHAO, 1620, 910 - CHAO, cor); T.reticula(0, CHAO, 1600, 900 - CHAO, 'tinta', (u, v) => 0.04 + v * q, { passo: 13 }); }
const poli = (T, pts, cor, a) => T.forma(pts.map((q) => P(...q)), cor, a);
// Faixa pintada no chão entre dois pontos; a grossura também foge.
function faixa(T, [x0, z0], [x1, z1], cor, w = 0.07, a = 0.9) {
  const dx = x1 - x0, dz = z1 - z0, n = Math.hypot(dx, dz * 4) || 1, ex = (-dz * 4 / n) * w, ez = (dx / n) * w * 0.32;
  poli(T, [[x0 - ex, z0 - ez], [x1 - ex, z1 - ez], [x1 + ex, z1 + ez], [x0 + ex, z0 + ez]], cor, a);
}
function arco(T, x, z, rx, rz, a0, a1, cor, w = 0.07, a = 0.9) {
  const n = 40, fora = [], dentro = [];
  for (let i = 0; i <= n; i++) { const q = a0 + ((a1 - a0) * i) / n, c = Math.cos(q), s = Math.sin(q); fora.push([x + c * (rx + w), z + s * (rz + w * 0.35)]); dentro.unshift([x + c * (rx - w), z + s * (rz - w * 0.35)]); }
  const g = T.g; g.fillStyle = T.tom(cor, a); g.beginPath(); [...fora, ...dentro].forEach((q, i) => { const p = P(...q); if (i) g.lineTo(...p); else g.moveTo(...p); }); g.closePath(); g.fill();
}
// Riscos da quadra: a linha do gol, as laterais, a meia-lua da área e a roda do meio.
function riscos(T, cor = 'papel', { meia = 2.6, larg = 4.4, a = 0.85, w = 0.06 } = {}) {
  faixa(T, [-larg, 2.6], [larg, 2.6], cor, w, a); faixa(T, [-larg, 2.6], [-larg, 0.9], cor, w, a); faixa(T, [larg, 2.6], [larg, 0.9], cor, w, a);
  arco(T, 0, 2.6, meia, 0.72, Math.PI, 2 * Math.PI, cor, w, a); arco(T, 0, 0.92, 1.7, 0.27, 0, Math.PI, cor, w, a);
}
// O gol do fundo, em metros. fundo: quanto a rede entra.
function gol(T, w = 2.4, h = 1.55, { cor = 'papel', z = 2.55, esp = 0.07, malha = 'papel', torto = 0 } = {}) {
  const e = P(-w / 2, z), d = P(w / 2, z), m = METRO / z, alto = h * m, g = T.g;
  const t = [[-w / 2 + 0.16, z + 0.22, h * 0.86], [w / 2 - 0.16, z + 0.22, h * 0.86]].map((q) => P(...q)), b = [[-w / 2 + 0.05, z + 0.3], [w / 2 - 0.05, z + 0.3]].map((q) => P(...q));
  sombraDe(T, 800, e[1] + 3, (w / 2) * m * 1.1, 0.26);
  g.strokeStyle = T.tom(malha, 0.55); g.lineWidth = 1.6; g.beginPath(); // rede: fundo e teto
  const n = Math.round(w * 7), k = Math.round(h * 7);
  for (let i = 0; i <= n; i++) { const q = i / n, x0 = t[0][0] + (t[1][0] - t[0][0]) * q, x1 = b[0][0] + (b[1][0] - b[0][0]) * q; g.moveTo(e[0] + (d[0] - e[0]) * q + torto, e[1] - alto); g.lineTo(x0 + torto, t[0][1]); g.lineTo(x1, b[0][1]); }
  for (let i = 0; i <= k; i++) { const q = i / k, y = t[0][1] + (b[0][1] - t[0][1]) * q, l = t[0][0] + (b[0][0] - t[0][0]) * q, r = t[1][0] + (b[1][0] - t[1][0]) * q; g.moveTo(e[0], e[1] - alto * (1 - q)); g.lineTo(l, y); g.lineTo(r, y); g.lineTo(d[0], d[1] - alto * (1 - q)); }
  g.stroke();
  T.risco([e, [e[0] + torto, e[1] - alto], [d[0] + torto, d[1] - alto], d], cor, esp * m * 1.5);
}
// Tela de losangos dentro de um caminho.
function tela(T, d, { passo = 26, a = 0.5, cor = 'tinta', esp = 1.8 } = {}) {
  const g = T.g, p = d instanceof Path2D ? d : new Path2D(d); g.save(); g.clip(p); g.strokeStyle = T.tom(cor, a); g.lineWidth = esp; g.beginPath();
  for (let x = -900; x < 2500; x += passo) { g.moveTo(x, -20); g.lineTo(x + 900, 880); g.moveTo(x + 900, -20); g.lineTo(x, 880); }
  g.stroke(); g.restore();
}
const poca = (T, x, y, w, h, q = 0.5) => T.reticula(x - w, y - h, w * 2, h * 2, 'luz', (u, v) => q * Math.max(0, 1 - Math.hypot((u - 0.5) * 2, (v - 0.5) * 2)), { passo: 12 });
// Os dois que se enfrentam, grandes, na frente de tudo: o cartaz do confronto.
function duelo(T, [a, b]) {
  sombraDe(T, 500, 884, 170, 0.4); sombraDe(T, 1108, 880, 160, 0.4);
  atleta(T, 1108, 876, 640, 'marca', { ...b, lado: -1 }); atleta(T, 500, 882, 660, 'dribla', a); bola(T, 742, 858, 42);
}

// ---------- os seis ----------

export const QUADRAS = {
  // Rua de Cima: a fachada das casas é a parede do jogo, e o portão da garagem é quem apita.
  rua(T, c) {
    const asfalto = T.mistura('chao', 'tinta', 0.42), calmo = T.mistura('medio', 'longe', 0.45), g = T.g, topo = 226, noite = T.escuro;
    T.astro(1180, 128, 46, noite ? 'papel' : 'luz', 2.4); T.morro(-40, 1640, 330, 170, { cor: T.mistura('medio', 'longe', 0.35), acesas: noite ? 0.5 : 0.08, fileiras: 4, casa: 52, perfil: (u) => 0.45 + 0.5 * Math.sin(u * 6 + 0.6) ** 2 });
    // Cinco fachadas; a do meio é a do portão.
    const casas = [[-30, 262, 214, 'viva2', 'papel'], [232, 238, 176, 'papel', 'viva'], [470, 660, 250, calmo, 'papel'], [1130, 236, 190, 'viva', 'papel'], [1366, 264, 222, T.mistura('luz', 'viva', 0.35), 'tinta']];
    for (const [i, [x, w, t, cor, det]] of casas.entries()) {
      T.ret(x, t, w, CHAO - t, cor); T.ret(x - 5, t - 16, w + 10, 22, det === 'tinta' ? 'papel' : det);
      if (i % 2) T.forma([[x + w * 0.16, t - 14], [x + w * 0.5, t - 58], [x + w * 0.84, t - 14]], cor); else if (i !== 2) for (let k = 0; k < 5; k++) T.ret(x + 16 + k * (w - 32) / 5, t + 22, (w - 32) / 5 - 12, 18, det);
      T.sombreado(x + w * 0.45, t + 6, w * 0.55, CHAO - t, 0.32); T.ret(x, CHAO - 44, w, 44, T.mistura(cor === 'papel' ? 'longe' : cor, 'tinta', 0.42));
    }
    // Janelas: a da vizinha tem dona; as outras, lâmpada ou breu.
    const jan = (x, y, w, h, on, det = 'papel') => { T.ret(x - 9, y - 9, w + 18, h + 22, det); T.ret(x, y, w, h, on ? 'luz' : 'tinta'); T.ret(x + w / 2 - 3, y, 6, h, det); };
    jan(66, 316, 108, 116, noite, 'papel'); T.ret(274, 262, 134, 132, 'viva'); T.ret(284, 272, 114, 112, noite ? 'luz' : T.mistura('tinta', 'viva2', 0.18)); jan(1186, 306, 112, 112, noite, 'papel'); jan(1440, 330, 108, 112, false, 'papel');
    T.circ(340, 326, 25, 0x8a5636); T.caminho('M312 326 q-6 -40 28 -40 q36 0 30 42 q-8 -18 -28 -20 q-20 0 -30 18 Z', 'tinta'); T.circ(352, 284, 15, 'tinta'); T.caminho('M292 386 q8 -36 48 -36 q42 0 50 36 Z', 'viva2'); T.risco([[298, 382], [340, 372], [384, 382]], 0x8a5636, 13); T.ret(268, 384, 146, 15, 'papel');
    T.ret(302, 452, 76, CHAO - 452, 'tinta'); T.ret(310, 460, 60, CHAO - 460, T.mistura('viva', 'tinta', 0.35)); T.circ(360, 540, 4, 'luz');
    // O portão de aço: régua por régua, amassado de bola, com o aviso que ninguém leu.
    T.ret(560, 306, 480, CHAO - 306, T.mistura(calmo, 'tinta', 0.55)); const aco = T.mistura('papel', 'longe', noite ? 0.72 : 0.42);
    for (let y = 316; y < CHAO - 6; y += 19) { T.ret(572, y, 456, 14, aco); T.ret(572, y + 11, 456, 4, T.mistura(aco, 'tinta', 0.35)); }
    for (const [x, y, r] of [[650, 372, 24], [952, 420, 27], [716, 520, 22], [908, 348, 20], [972, 556, 23], [620, 566, 20]]) { g.save(); g.globalAlpha = 0.34; bola(T, x, y, r, T.mistura(aco, 'tinta', 0.18)); g.restore(); }
    if (!T.fundo) T.placa(['GARAGEM.', 'NÃO ESTACIONE'], 718, 328, 164, 62, 'papel', 'viva'); // de fundo, as telas escrevem ali
    // Calçada, meio-fio, asfalto e o risco de giz.
    T.ret(-10, CHAO - 8, 1620, 14, T.mistura('papel', 'longe', 0.55)); chao(T, asfalto, 0.34); T.ret(-10, CHAO + 4, 1620, 9, 'papel', 0.9);
    riscos(T, 'papel', { a: 0.75, w: 0.045 }); if (noite) { poca(T, 420, 760, 560, 130, 0.42); poca(T, 1330, 740, 420, 110, 0.42); }
    gol(T, 1.9, 1.15, { cor: 'papel', torto: 3 });
    gato(T, 1180, 188, 66);
    // Postes, fiação e as bandeirinhas de um lado ao outro.
    const a = T.poste(196, CHAO + 14, 590, noite ? { luz: 1 } : {}), b = T.poste(1424, CHAO + 14, 590, noite ? { luz: -1 } : {}); T.fiacao(a, b, 12); T.fiacao([0, 1, 2, 3, 4].map((i) => [-40, 60 + i * 16]), a, 14); T.fiacao(b, [0, 1, 2, 3, 4].map((i) => [1640, 52 + i * 16]), 14);
    for (const [y, q] of [[104, 44], [168, 58]]) T.bandeirolas(196, y, 1424, y + 8, q, { t: 27 });
  },

  // Laje da pensão: quatro andares, cordão de lâmpada, varal e a cidade inteira olhando.
  laje(T, c) {
    const cimento = T.mistura('medio', 'longe', 0.55), claro = T.mistura(cimento, 'papel', 0.3), noite = T.escuro, g = T.g;
    T.astro(1120, 150, 58, noite ? 'papel' : 'luz', 2.1); T.serra(470, 200, 'longe', { n: 5 });
    for (const [x, w, h] of [[-20, 120, 250], [130, 96, 330], [250, 150, 210], [430, 110, 300], [566, 92, 236], [930, 120, 270], [1080, 100, 350], [1206, 150, 240], [1380, 96, 320], [1490, 130, 230]]) T.predio(x, 560, w, h, T.mistura('medio', 'longe', 0.2 + (x % 3) * 0.12), { acesas: noite ? 0.52 : 0.1, coluna: 24, andar: 28 });
    T.morro(-60, 1660, 590, 170, { cor: 'medio', acesas: noite ? 0.6 : 0.1, fileiras: 5, casa: 50, perfil: (u) => 0.5 + 0.42 * Math.abs(Math.cos(u * 3.4)) });
    // Tela esticada em volta e a mureta.
    const cerca = new Path2D(); cerca.rect(250, 236, 1100, 300); tela(T, cerca, { passo: 27, a: noite ? 0.75 : 0.5, cor: noite ? 'longe' : 'tinta' });
    for (const x of [250, 525, 800, 1075, 1350]) T.ret(x - 5, 226, 10, 310, 'tinta'); T.risco([[250, 234], [1350, 234]], 'tinta', 7);
    T.ret(-10, 526, 1620, CHAO - 522, cimento); T.ret(-10, 516, 1620, 17, claro); T.sombreado(-10, 533, 1620, 92, 0.42, 'baixo', { passo: 10 });
    for (const [t, x] of [['CAIU NA RUA,', 330], ['VOCÊ BUSCA', 1010]]) T.meio(t, x, 548, 260, 34, T.mistura('papel', cimento, 0.25));
    // Casa da escada com a caixa-d'água em cima, e o letreiro de pé.
    T.ret(-10, 268, 214, CHAO - 262, T.mistura(cimento, 'tinta', 0.3)); T.ret(-10, 254, 230, 20, claro); T.sombreado(90, 274, 114, 350, 0.4); T.ret(44, 412, 104, CHAO - 408, 'tinta'); T.ret(54, 422, 84, CHAO - 418, noite ? 'luz' : 'viva'); T.circ(126, 526, 5, 'tinta');
    const cx = T.caminho('M18 254 l-10 -96 h-10 q88 -40 178 0 h-10 l-10 96 Z', 'viva2'); T.sombreado(60, 130, 110, 124, 0.5, 'dir', { passo: 8, dentro: cx }); T.ret(-6, 152, 178, 10, T.mistura('viva2', 'tinta', 0.4));
    T.ret(206, 286, 66, 268, 'tinta'); if (noite) T.reticula(150, 236, 178, 368, 'viva', (u, v) => 0.55 * Math.max(0, 1 - Math.hypot((u - 0.5) * 2, (v - 0.5) * 2)), { passo: 10 }); T.ret(206, 286, 66, 268, 'tinta'); [...'PENSÃO'].forEach((l, i) => T.meio(l, 218, 298 + i * 42, 42, 32, noite ? 'viva' : 'papel'));
    // Varal do outro lado: as camisas dos hóspedes.
    T.ret(1392, 300, 10, CHAO - 300, 'tinta'); T.fio(1397, 312, 1640, 296, 14, 'papel', 3); [['viva', 7], ['viva2', 10], ['luz', 5]].forEach(([cor, n], i) => camisa(T, 1446 + i * 74, 330 + (i % 2) * 5, 104, cor, { numero: n, cabide: false, detalhe: cor === 'luz' ? 'tinta' : 'papel' }));
    chao(T, T.mistura(cimento, 'tinta', 0.32), 0.3); for (const z of [2.2, 1.6, 1.2, 0.98]) faixa(T, [-9, z], [9, z], 'tinta', 0.025, 0.35);
    if (noite) poca(T, 800, 740, 760, 150, 0.4); riscos(T, noite ? 'viva2' : 'papel', { a: 0.85 }); gol(T, 1.9, 1.15, { cor: noite ? 'papel' : 'papel' });
    T.lampadas(-30, 150, 525, 226, 40, { t: 8 }); T.lampadas(525, 226, 1075, 226, 62, { t: 8 }); T.lampadas(1075, 226, 1630, 140, 40, { t: 8 });
  },

  // Ginásio do Colégio: taco encerado, tabela de madeira, três degraus e a cesta recolhida.
  ginasio(T, c) {
    const noite = T.escuro, parede = T.mistura('medio', 'longe', noite ? 0.22 : 0.5), madeira = T.mistura('luz', 'viva', 0.32), taco = T.mistura(madeira, 'tinta', noite ? 0.22 : 0.08), g = T.g;
    T.ret(-10, -10, 1620, 700, parede); T.reticula(0, 0, 1600, 420, 'tinta', (u, v) => 0.5 - v * 0.45, { passo: 12 });
    // Vitrôs lá em cima: de tarde entra o sol, de noite só o reflexo.
    for (let i = 0; i < 7; i++) { const x = 40 + i * 222; T.ret(x, 148, 186, 78, 'tinta'); for (let k = 0; k < 4; k++) T.ret(x + 8 + k * 44, 156, 38, 62, noite ? T.mistura('medio', 'viva2', 0.2) : 'luz'); }
    if (!noite) for (const x of [150, 594, 1038]) { const f = new Path2D(`M${x} 226 h180 l330 420 h-300 Z`); T.reticula(x, 226, 520, 420, 'luz', (u, v) => 0.5 * (1 - v * 0.8), { passo: 11, dentro: f }); }
    for (let i = -1; i < 6; i++) { const x = i * 320; T.risco([[x, 132], [x + 160, 30], [x + 320, 132], [x, 132]], 'tinta', 11); T.risco([[x + 160, 30], [x + 160, 132]], 'tinta', 6); }
    if (noite) for (const x of [330, 800, 1270]) { T.facho(x, 158, 330, 520, 'luz', 0.42, 11); T.ret(x - 66, 134, 132, 28, 'tinta'); T.ret(x - 54, 156, 108, 12, 'luz'); }
    // Três degraus com a turma, e a faixa da torcida.
    for (let i = 0; i < 3; i++) { const y = 356 + i * 56; T.ret(-10, y, 1620, 60, T.mistura('viva2', 'tinta', 0.5 - i * 0.12)); T.ret(-10, y, 1620, 9, T.mistura('viva2', 'papel', 0.3)); }
    const cor = ['viva', 'papel', 'luz', 'tinta', 'viva2']; for (let i = 0; i < 34; i++) { const j = i % 3, x = 20 + i * 48 + (i % 5) * 4, y = 398 + j * 56; if (x > 640 && x < 960) continue; T.circ(x, y - 42, 11, [0x8a5636, 0xc4875a, 0x4a2c1e][(i * 7) % 3]); T.caminho(`M${x - 17} ${y + 6} v-20 q0 -16 17 -16 q17 0 17 16 v20 Z`, cor[(i * 3 + j) % 5]); }
    T.g.save(); T.g.translate(330, 268); T.g.rotate(-0.012); T.ret(-196, 0, 392, 62, 'papel'); T.meio('TERCEIRO ANO', -178, 10, 356, 42, 'viva'); T.g.restore();
    T.ret(1108, 244, 236, 98, 'tinta'); T.meio('CASA', 1124, 254, 88, 18, 'papel'); T.meio('VISITA', 1240, 254, 88, 18, 'papel'); T.meio('2', 1140, 280, 56, 52, 'luz'); T.meio('2', 1256, 280, 56, 52, 'luz'); T.circ(1226, 300, 5, 'luz'); T.circ(1226, 320, 5, 'luz');
    // Cesta dobrada para cima, só o contorno do que o ginásio faz nos outros dias.
    T.risco([[800, 132], [800, 214]], 'tinta', 12); T.ret(716, 206, 168, 104, 'papel'); T.ret(724, 214, 152, 88, T.mistura('papel', parede, 0.3)); T.g.strokeStyle = T.tom('viva'); T.g.lineWidth = 6; T.g.strokeRect(764, 240, 72, 46); T.risco([[764, 304], [836, 304]], 'viva', 9);
    // Tabela de madeira em volta.
    T.ret(-10, CHAO - 104, 1620, 104, madeira); T.ret(-10, CHAO - 112, 1620, 13, T.mistura(madeira, 'papel', 0.45)); for (let x = 20; x < 1600; x += 132) T.ret(x, CHAO - 100, 4, 100, T.mistura(madeira, 'tinta', 0.35)); T.sombreado(-10, CHAO - 98, 1620, 98, 0.32, 'baixo', { passo: 9 });
    chao(T, taco, 0.2); for (let i = -14; i <= 14; i++) T.risco([P(i * 0.8, FUNDO), P(i * 0.8, 0.98)], T.mistura(taco, 'tinta', 0.22), 2.4, 0.6);
    for (const [x, q] of [[330, 0.34], [800, 0.4], [1270, 0.34]]) T.reticula(x - 150, CHAO + 6, 300, 250, 'papel', (u, v) => q * Math.max(0, 1 - Math.abs(u - 0.5) * 2) * (1 - v), { passo: 11 });
    riscos(T, 'papel', { a: 0.95 }); arco(T, 0, 2.6, 1.7, 0.45, Math.PI, 2 * Math.PI, 'viva', 0.05, 0.9); gol(T, 2.7, 1.8, { cor: 'papel', esp: 0.08 }); const e = P(-1.35, 2.55), m = METRO / 2.55; for (let i = 0; i < 5; i++) for (const x of [e[0], e[0] + 2.7 * m]) T.ret(x - 7, e[1] - (i + 0.5) * 0.36 * m, 14, 0.18 * m, 'viva');
  },

  // Quadra do Viaduto: dois pilares pintados, refletor, grade e o ônibus passando por cima.
  viaduto(T, c) {
    const noite = T.escuro, concreto = T.mistura('longe', 'papel', noite ? 0.12 : 0.36), som = T.mistura(concreto, 'tinta', 0.45), g = T.g;
    T.astro(806, 330, 60, noite ? 'papel' : 'luz', 2.3);
    for (const [x, w, h] of [[-10, 130, 300], [130, 100, 210], [430, 120, 250], [560, 90, 330], [660, 130, 220], [900, 110, 290], [1016, 104, 210], [1370, 120, 280], [1500, 120, 220]]) T.predio(x, 590, w, h, T.mistura('medio', 'longe', 0.25), { acesas: noite ? 0.55 : 0.1, coluna: 25, andar: 29 });
    // O viaduto: beiral, fundo na sombra e quem passa em cima.
    onibus(T, 940, 60, 320, { cor: 'viva', letreiro: '' }); T.caminho('M160 60 v-20 q4 -26 40 -28 l26 -24 h84 l30 26 q38 4 40 30 v16 Z', 'viva2'); for (const x of [212, 326]) T.circ(x, 58, 15, 'tinta');
    T.ret(-10, 52, 1620, 76, concreto); T.ret(-10, 44, 1620, 13, T.mistura(concreto, 'papel', 0.4)); for (let x = 30; x < 1600; x += 150) T.ret(x, 60, 5, 60, som, 0.6); T.forma([[-10, 128], [1610, 128], [1400, 236], [200, 236]], som); T.reticula(0, 128, 1600, 108, 'tinta', (u, v) => 0.6 - v * 0.3, { passo: 11 });
    // Grade do fundo.
    const grade = new Path2D(); grade.rect(-10, 300, 1620, CHAO - 300); tela(T, grade, { passo: 30, a: 0.6, cor: noite ? 'longe' : 'tinta', esp: 2 }); for (let x = 60; x < 1600; x += 185) T.ret(x - 4, 292, 9, CHAO - 292, 'tinta'); T.risco([[-10, 300], [1610, 300]], 'tinta', 7);
    // Pilares: mais largos em cima, cada um com o seu painel.
    for (const [x, l] of [[300, 1], [1300, -1]]) {
      T.forma([[x - 82, CHAO + 40], [x - 78, 262], [x - 150, 196], [x + 150, 196], [x + 78, 262], [x + 82, CHAO + 40]], concreto);
      const d = new Path2D(`M${x - 78} 270 h156 v${CHAO + 40 - 270} h-156 Z`); g.save(); g.clip(d); T.ret(x - 90, 330, 180, 420, l > 0 ? 'viva' : 'viva2');
      if (l > 0) { T.forma([[x - 90, 330], [x + 90, 330], [x + 90, 420], [x - 90, 520]], 'luz'); bola(T, x + 6, 440, 58); T.meio('JOGA', x - 66, 512, 132, 56, 'papel'); } else { for (let i = 0; i < 6; i++) T.forma([[x - 90, 360 + i * 60], [x + 90, 320 + i * 60], [x + 90, 346 + i * 60], [x - 90, 386 + i * 60]], i % 2 ? 'papel' : 'luz'); T.circ(x, 470, 62, 'tinta'); T.meio('10', x - 38, 436, 76, 68, 'papel'); }
      g.restore(); T.sombreado(l > 0 ? x : x - 82, 262, 82, CHAO - 222, 0.45, l > 0 ? 'dir' : 'esq', { passo: 9 });
      T.ret(x + l * 88 - 34, 236, 68, 30, 'tinta'); T.ret(x + l * 88 - 28, 260, 56, 10, 'luz'); if (noite) T.facho(x + l * 120, 268, 330, 480, 'luz', 0.42, 11);
    }
    T.ret(-10, CHAO - 34, 1620, 40, som); T.ret(-10, CHAO - 42, 1620, 11, concreto);
    const quadra = T.mistura(noite ? 'viva2' : T.mato, 'tinta', noite ? 0.56 : 0.34); chao(T, T.mistura('chao', 'tinta', 0.3), 0.2); poli(T, [[-4.4, 2.6], [4.4, 2.6], [4.4, 0.9], [-4.4, 0.9]], quadra); T.reticula(0, CHAO, 1600, 290, 'tinta', (u, v) => 0.05 + v * 0.26, { passo: 13 });
    if (noite) { poca(T, 520, 760, 460, 120, 0.4); poca(T, 1100, 760, 460, 120, 0.4); } riscos(T, 'papel'); gol(T, 2.3, 1.5, { cor: 'luz' });
    for (const [x, l] of [[300, 1], [1300, -1]]) T.forma([[x - 82, CHAO + 40], [x - 82, CHAO - 44], [x + 82, CHAO - 44], [x + 82, CHAO + 40]], l > 0 ? 'viva2' : T.mistura('viva2', 'tinta', 0.3));
  },

  // Terrão do Poeira: pneu enterrado na beira, trave de pau e o pé de manga com a torcida embaixo.
  terrao(T, c) {
    const terra = T.mistura('viva', 'longe', 0.35), barro = c.hora === 'manha' ? T.mistura(0xc8552e, 'longe', 0.2) : T.mistura(0xa83c24, 'chao', 0.35), g = T.g;
    T.astro(c.hora === 'manha' ? 1180 : 420, 176, 78, 'luz', 2.5); T.serra(500, 210, 'longe', { n: 6 }); T.morro(700, 1700, 530, 230, { cor: 'medio', acesas: 0.06, fileiras: 5, perfil: (u) => 0.12 + u * 0.88 }); T.morro(-80, 560, 540, 120, { cor: T.mistura('medio', 'longe', 0.3), acesas: 0.05, fileiras: 3, perfil: (u) => 1 - u * 0.9 });
    T.ret(-10, 522, 1620, CHAO - 516, T.mistura(barro, 'tinta', 0.16)); T.reticula(-10, 522, 1620, 100, 'tinta', (u, v) => 0.12 + v * 0.2, { passo: 11 });
    // A mangueira e quem veio ver.
    T.forma([[1236, CHAO - 8], [1256, 380], [1312, 380], [1346, CHAO - 8]], 'tinta'); for (const [x, y, r] of [[1180, 300, 92], [1300, 226, 124], [1424, 308, 100], [1290, 340, 96], [1380, 220, 84], [1210, 220, 74]]) T.circ(x, y, r, T.mistura(T.mato, 'tinta', 0.32)); for (const [x, y, r] of [[1200, 270, 50], [1330, 188, 66], [1430, 280, 48]]) T.circ(x, y, r, T.mistura(T.mato, 'luz', 0.12)); T.reticula(1090, 120, 440, 330, 'tinta', (u, v) => 0.1 + v * 0.55, { passo: 12, dentro: (() => { const d = new Path2D(); for (const [x, y, r] of [[1180, 300, 92], [1300, 226, 124], [1424, 308, 100], [1290, 340, 96]]) { d.moveTo(x + r, y); d.arc(x, y, r, 0, 7); } return d; })() });
    for (const [x, y] of [[1160, 330], [1260, 280], [1372, 300], [1440, 350], [1310, 370]]) T.oval(x, y, 9, 12, 'luz');
    for (let i = 0; i < 7; i++) T.figura(1130 + i * 52, 592 + (i % 2) * 8, 116 + (i % 3) * 10, 'para', { cor: ['tinta', 'viva2', 'tinta', 'papel', 'tinta', 'viva', 'tinta'][i] });
    // Alambrado que cansou de ficar em pé.
    const cerca = new Path2D('M-10 330 L560 316 L560 610 L-10 610 Z'); tela(T, cerca, { passo: 28, a: 0.5 }); for (const [x, q] of [[20, 0], [200, -8], [380, 6], [560, -4]]) T.risco([[x, CHAO], [x + q, 312]], 'tinta', 9); T.risco([[-10, 326], [560, 314]], 'tinta', 6);
    T.g.save(); T.g.translate(290, 420); T.g.rotate(-0.03); T.ret(-104, -34, 208, 72, 'papel'); T.meio(['TERRÃO', 'DO POEIRA'], -90, -26, 180, 56, 'viva'); T.g.restore();
    T.bandeirolas(560, 312, 1240, 250, 60, { t: 28 });
    chao(T, barro, 0.26); for (const [x, y, w] of [[380, 700, 210], [1180, 690, 240], [720, 850, 330]]) T.oval(x, y, w, w * 0.14, T.mistura(barro, 'luz', 0.18), 0.6);
    // Pneus: um sim, um não.
    for (let i = 0; i < 22; i++) { const x = 30 + i * 74, cor = i % 2 ? 'papel' : 'tinta'; if (Math.abs(x - 800) < 170) continue; g.fillStyle = T.tom(cor); g.beginPath(); g.arc(x, CHAO + 12, 35, Math.PI, 0); g.arc(x, CHAO + 12, 15, 0, Math.PI, true); g.closePath(); g.fill(); if (cor === 'papel') T.sombreado(x - 35, CHAO - 24, 70, 36, 0.4, 'dir', { passo: 7 }); }
    riscos(T, 'papel', { a: 0.6, w: 0.05 }); gol(T, 2.3, 1.45, { cor: T.mistura('papel', 0x8a5a34, 0.28), torto: -13, esp: 0.09 });
    T.reticula(0, 640, 1600, 230, 'papel', (u, v) => 0.55 * Math.max(0, 1 - Math.hypot((u - 0.24) * 3.4, (v - 0.4) * 2.4)) + 0.4 * Math.max(0, 1 - Math.hypot((u - 0.8) * 3.6, (v - 0.3) * 2.6)), { passo: 14 });
  },

  // Estádio: o jogo grande, com os dois lados cheios e as torres.
  estadio(T, c) {
    const noite = T.escuro, mato = T.mistura(c.hora === 'manha' ? 0x2f9e4f : 0x2a8a45, 'tinta', noite ? 0.3 : 0.1), g = T.g;
    if (!noite) T.astro(800, 250, 60, 'luz', 2.8);
    const arq = [[-10, 250], [420, 330], [1180, 330], [1610, 250], [1610, CHAO], [-10, CHAO]], d = new Path2D(); arq.forEach(([x, y], i) => (i ? d.lineTo(x, y) : d.moveTo(x, y))); d.closePath();
    T.forma([[-10, 196], [430, 296], [1170, 296], [1610, 196], [1610, 268], [1170, 344], [430, 344], [-10, 268]], T.mistura('perto', 'medio', 0.4)); T.caminho(d, T.mistura('medio', 'tinta', 0.2));
    T.dentro(d, () => { const cor = ['viva', 'papel', 'luz', 'viva2', 'tinta']; for (let j = 0; j < 17; j++) for (let i = 0; i < 74; i++) { const u = (i + (j % 2) * 0.5) / 73, x = u * 1640 - 20, b = Math.abs(u - 0.5) * 2, topo = 336 - 86 * Math.max(0, (b - 0.47) / 0.53), y = topo + 12 + ((CHAO - 60 - topo) * j) / 16; if (T.r() < 0.9) { const q = u < 0.5 ? (T.r() < 0.62 ? 0 : 1) : T.r() < 0.62 ? 3 : 1; T.circ(x + T.entre(-3, 3), y, 6.4 + j * 0.12, cor[T.r() < 0.12 ? 4 : q]); } } });
    for (const x of [150, 420, 660, 940, 1180, 1450]) T.forma([[x - 14, 340 - Math.abs(x - 800) * 0.09], [x + 14, 340 - Math.abs(x - 800) * 0.09], [x + 26 + (x - 800) * 0.03, CHAO - 50], [x - 26 + (x - 800) * 0.03, CHAO - 50]], T.mistura('medio', 'tinta', 0.45));
    for (const [x, l] of [[70, 1], [470, 1], [1130, -1], [1530, -1]]) { const h = Math.abs(x - 800) > 500 ? 226 : 180, y = Math.abs(x - 800) > 500 ? 262 : 330; T.forma([[x - 9, y], [x - 5, y - h], [x + 5, y - h], [x + 9, y]], 'tinta'); T.ret(x - 54, y - h - 46, 108, 50, 'tinta'); for (let i = 0; i < 8; i++) { const lx = x - 40 + (i % 4) * 27, ly = y - h - 32 + Math.floor(i / 4) * 22; if (c.hora !== 'manha') T.astro(lx, ly, 7, 'luz', 2.6); else T.circ(lx, ly, 7, 'papel'); } if (noite) T.facho(x + l * 20, y - h, 300, 300, 'luz', 0.3, 11); }
    T.ret(-10, CHAO - 56, 1620, 58, 'tinta'); ['FUTEBOL ARCADE', 'BOLA DE MEIA', 'FUTEBOL ARCADE', 'BOLA DE MEIA'].forEach((t, i) => { T.ret(8 + i * 398, CHAO - 50, 388, 46, i % 2 ? 'viva' : 'papel'); T.meio(t, 40 + i * 398, CHAO - 42, 324, 30, i % 2 ? 'papel' : 'tinta'); });
    chao(T, mato, 0.16); for (let i = 0; i < 7; i += 2) { const z = (k) => 2.8 / (1 + k * 0.29); poli(T, [[-12, z(i)], [12, z(i)], [12, z(i + 1)], [-12, z(i + 1)]], T.mistura(mato, 'luz', noite ? 0.1 : 0.16), 0.75); }
    faixa(T, [-9, 2.6], [9, 2.6], 'papel', 0.05); faixa(T, [-3.6, 2.6], [-3.6, 1.5], 'papel', 0.05); faixa(T, [3.6, 2.6], [3.6, 1.5], 'papel', 0.05); faixa(T, [-3.6, 1.5], [3.6, 1.5], 'papel', 0.05); arco(T, 0, 1.5, 1.4, 0.2, Math.PI, 2 * Math.PI, 'papel', 0.05);
    gol(T, 3.6, 1.5, { cor: 'papel', esp: 0.07 });
  },
};

export function pintaQuadra(g, W, H, { id, hora, bola: comBola = false, duelo: dois = null, sobe = 0 }) {
  const k = Math.max(W / 1600, H / 900) * (1 + sobe), quadro = sobe ? { k, x: (W - 1600 * k) / 2, y: H - 900 * k } : null;
  const c = paletaDe(horaDaArte(hora)), T = folha(g, W, H, c, 5, quadro);
  T.fundo = !!sobe; QUADRAS[id](T, c);
  if (comBola) { sombraDe(T, 800, 800, 46); bola(T, 800, 762, 40); }
  if (dois) duelo(T, dois);
  T.gasto(0.26);
}

// As casas da carreira, de fachada, na folha de 1600 × 900 com o chão em y 738.
//   casa(T, id, grande)          a casa; sem `grande`, só o que cabe na miniatura
//   paisagemDe(T, id, paisagem)  o céu, a cidade lá longe e o terreno
//   QUADRO[id]                   caixa [x0, y0, x1, y1] que a miniatura enquadra
import { fundo } from './lugares/paisagens.js';
import { bola, camisa, galo, gato, maquina, vaso } from './lugares/pecas.js';

const Y = 738;
export const QUADRO = {
  fundos: [90, 262, 690, 746], pensao: [120, 170, 930, 746], quitinete: [280, 96, 800, 746], apartamento: [236, 84, 800, 746], vila: [40, 196, 1016, 746],
  loft: [84, 96, 990, 746], piscina: [70, 262, 1040, 838], cobertura: [222, 96, 858, 580], sitio: [30, 270, 1030, 760],
};

// ---------- tintas e peças ----------

// Cor de parede na hora: de noite a cidade engole um pouco dela, de tarde o sol também.
const cal = (T, cor, q = 0.42) => (T.escuro ? T.mistura(cor, T.mistura('medio', 'perto', 0.35), q) : T.c.hora === 'tarde' ? T.mistura(cor, T.c.ceu[1], 0.15) : cor);
const esc = (T, cor, q = 0.3) => T.mistura(cor, 'tinta', q);
const cla = (T, cor, q = 0.4) => T.mistura(cor, 'papel', q);
// Luz de dentro: de dia é quente e pouca, de noite é a cor da casa.
const aceso = (T) => (T.escuro ? 'luz' : T.mistura('luz', 0xffbf55, 0.55));
const calor = (T) => T.mistura(aceso(T), T.escuro ? 'viva' : 0xf08a35, 0.72);
const vidraca = (T) => T.mistura('tinta', T.c.ceu[0], T.escuro ? 0.2 : 0.42);

// Lado na sombra, na tinta da própria parede: volume sem sujar a cor.
const som = (T, cor, x, y, w, h, q, lado, dentro = null) => T.sombreado(x, y, w, h, q, lado, { cor: esc(T, cor, 0.42), dentro });

// Janela de fachada. acesa: de noite, por padrão · cena(x, y, w, h): silhueta de quem está dentro.
function jan(T, x, y, w, h, { acesa = T.escuro, cols = 2, lins = 1, moldura = 'papel', esp = 7, arco = 0, folha = null, cena = null, peitoril = true } = {}) {
  const p = new Path2D(arco ? `M${x} ${y + h} V${y + arco} Q${x} ${y} ${x + w / 2} ${y} Q${x + w} ${y} ${x + w} ${y + arco} V${y + h} Z` : `M${x} ${y} H${x + w} V${y + h} H${x} Z`);
  T.caminho(p, moldura, { traco: esp * 2 }); T.caminho(p, acesa ? aceso(T) : vidraca(T));
  T.dentro(p, () => {
    if (acesa) T.reticula(x, y, w, h, calor(T), (u, v) => 0.6 * (v - 0.25), { passo: 7 });
    else T.forma([[x + w * 0.5, y - 2], [x + w * 0.78, y - 2], [x + w * 0.4, y + h + 2], [x + w * 0.12, y + h + 2]], T.mistura(vidraca(T), 'papel', 0.4));
    if (cena) cena(x, y, w, h);
    for (let i = 1; i < cols; i++) T.ret(x + (w * i) / cols - esp * 0.32, y, esp * 0.64, h, moldura);
    for (let i = 1; i < lins; i++) T.ret(x, y + (h * i) / lins - esp * 0.32, w, esp * 0.64, moldura);
  });
  if (folha !== null) for (const l of [-1, 1]) { const fw = w * 0.46, fx = l < 0 ? x - esp - fw : x + w + esp; T.ret(fx, y - 2, fw, h + 4, folha); for (let i = 1; i < h / 11; i++) T.ret(fx + 5, y + i * 11 - 4, fw - 10, 3.4, esc(T, folha, 0.4)); }
  if (peitoril) T.ret(x - esp * 2, y + h + esp * 0.6, w + esp * 4, esp * 1.3, moldura);
}
function porta(T, x, y, w, h, cor, { acesa = false, almofadas = 2, maca = 1 } = {}) {
  T.ret(x - 9, y - 9, w + 18, h + 9, 'papel'); T.ret(x, y, w, h, acesa ? 'luz' : cor); if (acesa) return;
  for (let i = 0; i < almofadas; i++) for (const c of [0, 1]) T.ret(x + w * (0.12 + c * 0.42), y + h * (0.08 + i * (0.86 / almofadas)), w * 0.34, h * (0.86 / almofadas) - h * 0.06, esc(T, cor, 0.28));
  T.circ(x + (maca > 0 ? w * 0.9 : w * 0.1), y + h * 0.54, 4.5, 'luz');
}
// Telhado de barro: a água, as canaletas e a sombra embaixo do beiral. pts: do canto esquerdo de baixo, por cima.
function telha(T, [x0, y0, x1, y1, x2, y2, x3, y3], cor, { fila = 24, beiral = 12 } = {}) {
  const p = new Path2D(`M${x0} ${y0} L${x1} ${y1} L${x2} ${y2} L${x3} ${y3} Z`), e = esc(T, cor, 0.34); T.caminho(p, cor);
  T.dentro(p, () => {
    const n = Math.round((x3 - x0) / fila), { g } = T; g.strokeStyle = T.tom(e); g.lineWidth = 3; g.beginPath(); for (let i = 1; i < n; i++) { const q = i / n; g.moveTo(x0 + (x3 - x0) * q, y0 + (y3 - y0) * q); g.lineTo(x1 + (x2 - x1) * q, y1 + (y2 - y1) * q); } g.stroke();
    T.reticula(Math.min(x0, x1), Math.min(y1, y2), Math.max(x3, x2) - Math.min(x0, x1), y0 - Math.min(y1, y2), e, (u, v) => 0.5 * (v - 0.3), { passo: 9 }); T.risco([[x1, y1 + 3], [x2, y2 + 3]], cla(T, cor, 0.45), 8);
  });
  if (beiral) T.forma([[x0, y0 - 2], [x3, y3 - 2], [x3, y3 + beiral], [x0, y0 + beiral]], esc(T, cor, 0.5));
}
// Tijolo à vista: rejunte claro, fiada desencontrada, um tijolo mais queimado aqui e ali.
function tijolo(T, x, y, w, h, cor, { a = 16, l = 42 } = {}) {
  const { g } = T; if (T.miudo) { a *= 2; l *= 1.7; } T.ret(x, y, w, h, cor); const cx = new Path2D(); cx.rect(x, y, w, h);
  T.dentro(cx, () => {
    for (let i = 0; i < (w * h) / 5200; i++) { const j = Math.floor(T.r() * (h / a)), k = Math.floor(T.r() * (w / l)); T.ret(x + k * l + (j % 2) * l * 0.5, y + j * a, l, a, T.r() < 0.6 ? esc(T, cor, 0.2) : cla(T, cor, 0.16)); }
    g.strokeStyle = T.tom(cla(T, cor, 0.32)); g.lineWidth = 1.8; g.beginPath();
    for (let j = 0; j * a < h; j++) { g.moveTo(x, y + j * a); g.lineTo(x + w, y + j * a); for (let k = 0; k * l < w + l; k++) { const px = x + k * l + (j % 2) * l * 0.5; g.moveTo(px, y + j * a); g.lineTo(px, y + (j + 1) * a); } }
    g.stroke();
  });
}
const grade = (T, x, y, w, h, cor, passo = 14, esp = 3.4) => { const { g } = T; g.strokeStyle = T.tom(cor); g.lineWidth = esp; g.beginPath(); for (let i = 0; i <= w / passo; i++) { g.moveTo(x + i * passo, y); g.lineTo(x + i * passo, y + h); } g.stroke(); T.ret(x - 4, y - 4, w + 8, 8, cor); T.ret(x - 4, y + h - 4, w + 8, 7, cor); };
const copa = (T, bolas, cor, sombra = 0.4) => { const p = new Path2D(); for (const [x, y, r] of bolas) { p.moveTo(x + r, y); p.arc(x, y, r, 0, Math.PI * 2); } T.caminho(p, cor); const xs = bolas.flatMap(([x, , r]) => [x - r, x + r]), ys = bolas.flatMap(([, y, r]) => [y - r, y + r]), x0 = Math.min(...xs), y0 = Math.min(...ys); T.reticula(x0, y0, Math.max(...xs) - x0, Math.max(...ys) - y0, esc(T, typeof cor === 'string' ? T.c[cor] : cor, 0.5), (u, v) => sombra * 1.7 * (u * 0.7 + v * 0.8 - 0.35), { passo: 10, dentro: p }); return p; };
const arbusto = (T, x, y, w, h, cor = T.mistura(T.mato, 'tinta', 0.35)) => copa(T, [[x + w * 0.2, y - h * 0.35, h * 0.42], [x + w * 0.5, y - h * 0.5, h * 0.52], [x + w * 0.8, y - h * 0.34, h * 0.42]], cor) && T.ret(x, y - h * 0.3, w, h * 0.3, cor);

// ---------- as casas ----------

const CASAS = {
  // Puxadinho no quintal da mãe: tijolo até onde o reboco deu, caixa d'água e máquina de costura na janela.
  fundos(T, grande) {
    const barro = cal(T, 0xc7683d), reboco = cal(T, 0xe9d3b0), zinco = cal(T, 0x9fb0b5), azul = cal(T, 0x2f79b5, 0.3);
    if (grande) {        // a casa da mãe, acesa, e o muro do quintal
      const casa = cal(T, 0x8cc0ae); T.ret(-20, 566, 1640, 180, esc(T, barro, 0.42)); T.ret(-20, 556, 1640, 14, esc(T, barro, 0.6));
      T.ret(872, 350, 760, Y - 350, casa); som(T, casa, 872, 350, 300, Y - 350, 0.5, 'baixo'); telha(T, [836, 358, 900, 262, 1640, 262, 1640, 358], cal(T, 0xb5512f));
      jan(T, 906, 446, 112, 104, { acesa: true, cena: (x, y, w, h) => vaso(T, x + 34, y + h + 4, 60) }); porta(T, 1070, 446, 110, Y - 446, azul);
    }
    // Caixa d'água, antena e telhado de zinco de uma água só.
    T.ret(424, 338, 12, 60, 'tinta'); T.ret(520, 338, 12, 70, 'tinta'); T.ret(410, 334, 136, 10, 'tinta'); som(T, azul, 420, 272, 116, 62, 0.8, 'dir', T.caminho('M420 334 L430 272 H526 L536 334 Z', azul)); T.ret(422, 264, 112, 11, cla(T, azul, 0.3));
    T.risco([[196, 380], [196, 286]], 'tinta', 4); T.risco([[166, 296], [226, 290]], 'tinta', 3); for (let i = 0; i < 5; i++) T.risco([[172 + i * 12, 286], [172 + i * 12, 304]], 'tinta', 2.6);
    galo(T, 300, 370, 50);          // antes da parede: o mastro fica atrás
    tijolo(T, 146, 404, 430, Y - 404, barro);
    // O reboco parou no meio da parede.
    T.caminho(`M146 ${Y} V596 L186 584 L210 602 L262 590 L300 604 L334 560 L372 566 L404 548 L446 562 L494 540 L530 552 L576 534 V${Y} Z`, reboco); som(T, reboco, 146, 540, 430, 198, 0.5, 'dir', new Path2D(`M146 ${Y} V596 L186 584 L210 602 L262 590 L300 604 L334 560 L372 566 L404 548 L446 562 L494 540 L530 552 L576 534 V${Y} Z`));
    const zp = new Path2D('M118 412 L130 368 L604 396 L604 428 Z'); T.caminho(zp, zinco); T.dentro(zp, () => { for (let i = 0; i < 32; i++) T.ret(118 + i * 16, 360, 5, 80, esc(T, zinco, 0.28)); }); T.forma([[118, 410], [604, 426], [604, 440], [118, 424]], esc(T, zinco, 0.6));
    // Porta aberta, com a luz de dentro, e a janela da costura.
    T.ret(184, 494, 116, Y - 494, 'tinta'); T.ret(192, 502, 100, Y - 502, aceso(T)); T.reticula(192, 502, 100, Y - 502, calor(T), (u) => u * 0.7, { passo: 8 }); T.forma([[192, 502], [150, 488], [150, Y + 12], [192, Y]], azul); T.circ(158, 630, 5, 'luz');
    jan(T, 366, 500, 164, 116, { acesa: true, cols: 1, cena: (x, y, w, h) => { maquina(T, x - 12, y + h, 210); T.caminho(`M${x} ${y} h44 q-6 60 -36 ${h} h-8 Z`, 'papel'); } });
    vaso(T, 336, Y + 2, 70); vaso(T, 540, Y + 2, 84, T.mato, zinco);
    // Varal da mãe.
    if (!grande) { T.risco([[676, Y], [676, 440]], 'tinta', 8); T.fio(576, 460, 676, 450, 6, 'tinta', 3); camisa(T, 626, 466, 96, 0xf2662b, { numero: 47, cabide: false }); return; }
    T.fio(576, 462, 872, 440, 16, 'tinta', 3); const v = (x) => 462 - (x - 576) * 0.074 + 64 * ((x - 576) / 296) * (1 - (x - 576) / 296);
    camisa(T, 634, v(634), 104, 0xf2662b, { numero: 47, cabide: false }); som(T, T.c.papel, 694, v(746), 106, 134, 0.5, 'dir', T.caminho(`M694 ${v(694)} L800 ${v(800)} L796 ${v(800) + 126} Q746 ${v(746) + 142} 698 ${v(694) + 128} Z`, 'papel')); T.ret(816, v(816), 20, 54, 'viva2'); T.ret(842, v(842), 20, 50, 'viva2');
    for (const x of [700, 794, 826, 852]) T.ret(x, v(x) - 9, 5, 15, 'viva');
    bola(T, 704, 772, 24);
  },

  // Sobrado antigo atrás do estádio.
  pensao(T, grande) {
    const cor = cal(T, 0xe38b6d), azul = cal(T, 0x2b6484, 0.3), x0 = 150, x1 = 860, { g } = T;
    if (grande) {        // o estádio, tão perto que a torcida entra pela janela
      T.caminho('M-40 620 C-20 470 200 400 620 392 C1080 384 1500 430 1640 520 V740 H-40 Z', 'medio'); T.reticula(-40, 390, 1680, 240, 'tinta', (u, v) => v * 0.5, { passo: 11, dentro: new Path2D('M-40 620 C-20 470 200 400 620 392 C1080 384 1500 430 1640 520 V740 H-40 Z') });
      for (const x of [66, 966]) { T.forma([[x - 12, 640], [x - 5, 200], [x + 5, 200], [x + 12, 640]], 'tinta'); T.ret(x - 58, 138, 116, 66, 'tinta'); for (let i = 0; i < 12; i++) T.circ(x - 43 + (i % 4) * 29, 153 + Math.floor(i / 4) * 18, 6.5, T.escuro ? 'luz' : 'papel'); }
    }
    // Corpo com a lateral na sombra.
    T.forma([[x1, 262], [914, 286], [914, Y], [x1, Y]], esc(T, cor, 0.45)); T.ret(x0, 250, x1 - x0, Y - 250, cor); som(T, cor, x0, 250, x1 - x0, Y - 250, 0.5, 'dir');
    // Platibanda com o ano.
    T.caminho(`M${x0 - 14} 262 V226 H380 Q400 226 404 208 Q420 178 505 178 Q590 178 606 208 Q610 226 630 226 H${x1 + 14} V262 Z`, 'papel'); som(T, T.c.papel, x0 - 14, 178, x1 - x0 + 28, 84, 0.5, 'baixo', new Path2D(`M${x0 - 14} 262 V226 H380 Q400 226 404 208 Q420 178 505 178 Q590 178 606 208 Q610 226 630 226 H${x1 + 14} V262 Z`)); T.meio('1938', 462, 202, 86, 34, azul); T.ret(x0 - 22, 258, x1 - x0 + 44, 13, 'papel'); T.ret(x0, 271, x1 - x0, 10, esc(T, cor, 0.5));
    for (const x of [x0 - 10, x1 - 8]) T.caminho(`M${x} 226 q-4 -22 9 -30 q13 8 9 30 Z`, 'papel');
    // Andar de cima: portas-janela com sacada de ferro.
    for (const [i, x] of [204, 376, 548, 720].entries()) {
      jan(T, x + 14, 316, 62, 132, { arco: 24, folha: azul, lins: 3, peitoril: false, acesa: T.escuro ? i !== 2 : i === 1 }); T.ret(x - 26, 448, 142, 12, 'papel'); grade(T, x - 20, 402, 130, 46, 'tinta', 13, 3); T.caminho(`M${x - 14} 460 q4 18 22 18 v-18 Z M${x + 104} 460 q-4 18 -22 18 v-18 Z`, 'papel');
    }
    vaso(T, 404, 404, 40); T.caminho('M560 404 h74 l4 62 q-40 14 -82 0 Z', 'viva'); T.caminho('M576 404 v66 M604 404 v70 M622 404 v67', 'papel', { traco: 6 });
    // Letreiro e térreo.
    T.placa('PENSÃO DA DONA IVONE', 186, 486, 640, 58, azul); g.lineWidth = 3; g.strokeStyle = T.tom('papel'); g.strokeRect(193, 493, 626, 44);
    porta(T, 454, 578, 100, Y - 590, cal(T, 0x6d3a24), { acesa: T.escuro }); if (T.escuro) { T.ret(454, 578, 46, Y - 590, cal(T, 0x6d3a24)); T.facho(504, 590, 130, 150, 'luz', 0.4); } T.ret(430, Y - 12, 148, 14, 'papel');
    for (const x of [214, 334, 622, 744]) jan(T, x, 588, 70, 88, { folha: x < 300 || x > 700 ? azul : null, lins: 2 });
    T.ret(x0, Y - 34, 290, 36, azul); T.ret(570, Y - 34, x1 - 570, 36, azul); vaso(T, 424, Y, 66); vaso(T, 590, Y, 66); gato(T, 378, 684, 44);
    T.ret(850, 262, 9, Y - 262, esc(T, cor, 0.55));
  },

  // Prediozinho do centro: uma janela é a sua.
  quitinete(T, grande) {
    const cor = cal(T, 0xd9b26a), x0 = 312, x1 = 736;
    if (grande) {
      T.predio(-30, Y, 330, 452, 'medio', { acesas: T.escuro ? 0.3 : 0.06, vidro: esc(T, T.c.medio, 0.35), coluna: 54, andar: 62 }); T.predio(790, Y, 420, 372, 'medio', { acesas: T.escuro ? 0.3 : 0.06, vidro: esc(T, T.c.medio, 0.35), coluna: 54, andar: 62 });
      T.poste(1000, 760, 480, { luz: T.escuro ? -1 : 0 });
    }
    T.forma([[x1, 176], [782, 200], [782, Y], [x1, Y]], esc(T, cor, 0.5)); T.ret(x0, 160, x1 - x0, Y - 160, cor); som(T, cor, x0, 160, x1 - x0, 440, 0.6, 'dir');
    T.ret(x0 - 10, 150, x1 - x0 + 20, 20, 'papel'); T.ret(x0, 170, x1 - x0, 9, esc(T, cor, 0.5));
    T.ret(352, 112, 74, 40, esc(T, cor, 0.35)); T.risco([[640, 150], [640, 100]], 'tinta', 4); T.risco([[612, 106], [668, 102]], 'tinta', 3); T.risco([[620, 116], [660, 114]], 'tinta', 3);
    // Vizinhança apagada, para a sua janela gritar.
    const meia = T.mistura(cor, 'luz', 0.35);
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
      const x = 342 + i * 98, y = 200 + j * 98; if (i === 2 && j === 1) continue; const on = T.escuro && (i * 7 + j * 5) % 3 === 0;
      T.ret(x - 6, y - 6, 72, 68, cla(T, cor, 0.35)); T.ret(x, y, 60, 56, on ? meia : vidraca(T)); if (!on) T.forma([[x + 30, y], [x + 44, y], [x + 22, y + 56], [x + 8, y + 56]], T.mistura(vidraca(T), 'papel', 0.3)); T.ret(x + 28, y, 5, 56, cla(T, cor, 0.35)); T.ret(x - 10, y + 60, 80, 7, 'papel');
      if ((i + j * 3) % 5 === 1) { T.ret(x + 4, y + 70, 46, 25, 'papel'); T.circ(x + 20, y + 82, 8, esc(T, T.c.papel, 0.35)); } else if ((i * 3 + j) % 7 === 2) { T.fio(x - 6, y + 74, x + 66, y + 74, 2, 'tinta', 2); T.ret(x + 4, y + 75, 16, 20, 'viva2'); T.ret(x + 26, y + 75, 22, 16, 'papel'); }
    }
    { const x = 538, y = 298; if (T.escuro) T.reticula(x - 70, y - 70, 200, 196, 'luz', (u, v) => 0.8 - Math.hypot(u - 0.5, v - 0.5) * 1.7, { passo: 9 }); T.ret(x - 12, y - 12, 84, 80, 'viva'); T.ret(x, y, 60, 56, 'luz'); T.circ(x + 20, y + 26, 10, 'tinta'); T.caminho(`M${x + 2} ${y + 56} q2 -20 18 -20 q16 0 18 20 Z`, 'tinta'); T.ret(x + 45, y, 5, 56, 'viva'); T.ret(x - 16, y + 66, 92, 9, 'papel'); camisa(T, x + 46, y + 76, 58, 0xf2662b, { numero: '', cabide: false }); }
    // Loja embaixo.
    T.ret(x0 - 6, 590, x1 - x0 + 12, Y - 590, esc(T, cor, 0.55)); T.placa('CHAVE E PASTEL', x0 + 4, 594, x1 - x0 - 8, 42, 'viva');
    T.ret(334, 656, 250, 74, T.escuro ? 'luz' : vidraca(T));
    for (let i = 0; i < 6; i++) { const x = 354 + i * 41; if (i % 2) T.caminho(`M${x - 15} 720 q0 -26 15 -26 t15 26 q-15 6 -30 0 Z`, 0xe0942f); else T.caminho(`M${x} 700 a8 8 0 1 1 .1 0 v22 h9 M${x} 712 h8`, T.escuro ? 'tinta' : 'papel', { traco: 5 }); }
    T.toldo(330, 636, 260, 34); porta(T, 632, 652, 66, Y - 652, T.mistura('viva2', 'tinta', 0.3), { almofadas: 2 });
  },

  // Prédio médio: a sua varanda, e a do vizinho do trombone logo em cima.
  apartamento(T, grande) {
    const cor = cal(T, 0xefe2c4), faixa = cal(T, 0x3f7f8c), x0 = 268, x1 = 744, A = 116, topo = 150;
    if (grande) { for (const [x, w, h] of [[-40, 210, 360], [186, 90, 250], [850, 170, 320], [1010, 220, 450]]) T.predio(x, Y, w, h, 'medio', { acesas: T.escuro ? 0.35 : 0.05, coluna: 40, andar: 50, vidro: esc(T, T.c.medio, 0.3) }); }
    T.forma([[x1, 160], [786, 182], [786, Y], [x1, Y]], esc(T, cor, 0.5)); T.ret(x0, topo - 6, x1 - x0, Y - topo + 6, cor); T.ret(x0 + 200, topo - 6, x1 - x0 - 200, Y - topo + 6, faixa); som(T, cor, x0, topo, 200, 588, 0.5, 'dir');
    T.ret(x0 - 10, topo - 18, x1 - x0 + 20, 18, 'papel'); T.ret(330, 96, 110, 40, esc(T, cor, 0.25)); T.risco([[700, 134], [700, 92]], 'tinta', 4);
    for (let j = 0; j < 5; j++) {
      const y = topo + 14 + j * A, meu = j === 2, on = j === 1 || (T.escuro && (meu || j === 4));
      jan(T, 296, y + 18, 56, 58, { acesa: T.escuro && j % 2 === 0, esp: 5 }); jan(T, 384, y + 18, 56, 58, { acesa: T.escuro && meu, esp: 5 });
      if (j < 4) {      // porta de vidro, laje e guarda-corpo
        T.ret(492, y + 4, 228, 84, on || meu ? aceso(T) : vidraca(T)); if (on || meu) T.reticula(492, y + 4, 228, 84, calor(T), (u, v) => 0.5 * (1 - v), { passo: 8 }); else T.forma([[590, y + 4], [640, y + 4], [600, y + 88], [550, y + 88]], T.mistura(vidraca(T), 'papel', 0.3));
        T.ret(603, y + 4, 7, 84, 'papel');
      }
    }
    // O vizinho ensaia contra a luz da sala, com a vara toda para fora, e o prédio inteiro ouve.
    { const y = topo + 14 + A; T.figura(556, y + 92, 82, 'para'); T.caminho(`M568 ${y + 24} L694 ${y + 14} q8 0 8 6 q0 6 -8 7 L574 ${y + 37} M556 ${y + 14} q-20 4 -10 12 L574 ${y + 24} M556 ${y + 14} L616 ${y + 8}`, 'tinta', { traco: 4 }); T.caminho(`M606 ${y + 6} Q640 ${y + 4} 656 ${y - 4} L662 ${y + 26} Q640 ${y + 14} 608 ${y + 13} Z`, 'tinta'); T.risco([[553, y + 38], [580, y + 50], [600, y + 34]], 'tinta', 7);
      for (const [nx, ny, s] of [[812, y - 6, 1.25], [858, y - 44, 1], [828, y - 84, 0.85]]) { T.oval(nx, ny, 11 * s, 8 * s, 'viva', 1, -0.4); T.caminho(`M${nx + 9 * s} ${ny - 2} v${-34 * s} q${4 * s} ${12 * s} ${16 * s} ${16 * s}`, 'viva', { traco: 4.5 * s }); } }
    for (let j = 0; j < 4; j++) { const y = topo + 14 + j * A, meu = j === 2, c = meu ? 'viva' : 'papel'; T.ret(476, y + 88, 262, 13, c); if (meu) { vaso(T, 516, y + 90, 74, T.mistura(T.mato, 'tinta', 0.3)); vaso(T, 690, y + 90, 60, T.mistura(T.mato, 'tinta', 0.3)); } grade(T, 484, y + 50, 246, 38, 'papel', 14, 3.2); }
    { const y = topo + 14 + 2 * A; T.toldo(480, y - 6, 252, 32, { n: 9 }); }
    // Térreo com portaria e canteiro.
    T.ret(x0 - 4, 640, x1 - x0 + 8, 12, 'papel'); T.ret(496, 662, 100, Y - 662, T.escuro ? 'luz' : vidraca(T)); T.ret(543, 662, 6, Y - 662, 'papel'); T.ret(478, 650, 138, 12, 'viva2'); arbusto(T, 262, Y, 190, 50); arbusto(T, 624, Y, 170, 46);
    if (grande) { copa(T, [[150, 610, 62], [110, 654, 50], [196, 660, 50]], T.mistura(T.mato, 'tinta', 0.3)); T.ret(143, 640, 14, 100, 'tinta'); }
  },

  // Casa de vila: varanda, mangueira carregada e o portão que só fecha com jeito.
  vila(T, grande) {
    const cor = cal(T, 0x4ea5a0), barro = cal(T, 0xbf5630), branco = cal(T, 0xf4ead4, 0.3), { g } = T;
    // Mangueira atrás do muro.
    T.caminho(`M806 ${Y} C816 640 800 600 770 540 L796 530 C812 560 824 566 832 580 L838 500 L866 502 L862 590 C880 566 900 556 916 530 L936 546 C900 600 876 640 884 ${Y} Z`, T.mistura(0x5b3420, 'tinta', 0.35));
    copa(T, [[750, 440, 92], [840, 352, 116], [930, 432, 88], [842, 470, 96], [690, 482, 52], [968, 486, 46], [770, 340, 74], [914, 338, 68]], T.mistura(T.mato, 'tinta', T.escuro ? 0.45 : 0.24), 0.5);
    for (const [x, y] of [[726, 500], [772, 420], [812, 512], [868, 440], [906, 510], [842, 330], [952, 440], [742, 380], [902, 372], [694, 462], [866, 540]]) { T.risco([[x, y - 26], [x, y - 12]], 'tinta', 2.6); T.oval(x, y, 11, 15, 0xf0a02c, 1, 0.3); T.oval(x + 4, y + 2, 5, 9, 0xe2542c, 1, 0.3); }
    // Corpo: empena na frente, varanda à direita.
    T.ret(392, 440, 270, Y - 440, esc(T, cor, 0.3)); jan(T, 548, 508, 76, 92, { lins: 2 }); porta(T, 436, 500, 78, Y - 500, cal(T, 0x8a3b2a));
    telha(T, [372, 452, 392, 362, 660, 362, 704, 452], barro); for (const x of [540, 676]) { T.ret(x, 462, 15, Y - 462, branco); T.ret(x - 6, 462, 27, 12, branco); }
    if (T.escuro) { T.facho(500, 468, 90, 220, 'luz', 0.5); T.circ(500, 468, 10, 'luz'); } else T.circ(500, 470, 9, 'papel');
    T.ret(118, 430, 288, Y - 430, cor); T.forma([[118, 432], [262, 318], [406, 432]], cor); som(T, cor, 118, 330, 288, 408, 0.6, 'dir', new Path2D(`M118 ${Y} V432 L262 318 L406 432 V${Y} Z`));
    T.caminho('M88 452 L262 312 L436 452', barro, { traco: 27 }); T.caminho('M92 440 L262 303 L432 440', cla(T, barro, 0.35), { traco: 6 }); T.circ(262, 402, 20, branco); T.circ(262, 402, 13, T.escuro ? 'luz' : vidraca(T));
    jan(T, 214, 482, 96, 104, { lins: 2, folha: branco, moldura: branco, cena: (x, y, w, h) => gato(T, x + 24, y + h + 2, 46) }); T.ret(178, 602, 168, 24, 'viva'); for (let i = 0; i < 7; i++) T.circ(190 + i * 24, 598, 12, i % 2 ? T.mato : 'papel');
    // Muro baixo e o portão pendurado numa dobradiça só.
    const muro = (x, w) => { T.ret(x, 648, w, Y - 648, branco); som(T, branco, x, 648, w, Y - 648, 0.45, 'baixo'); T.ret(x - 4, 638, w + 8, 14, barro); };
    muro(grande ? -20 : 48, (grande ? -20 : 48) < 0 ? 438 : 370); muro(566, grande ? 1080 : 444); for (const x of [406, 552]) { T.ret(x, 606, 26, Y - 606, branco); T.ret(x - 5, 598, 36, 13, barro); }
    g.save(); g.translate(436, 744); g.rotate(-0.055); grade(T, 0, -112, 108, 100, 'viva', 15, 5); T.caminho('M0 -12 L108 -112', 'viva', { traco: 5 }); T.caminho('M0 -112 Q54 -146 108 -112', 'viva', { traco: 7 }); g.restore();
    vaso(T, 716, 640, 54); if (grande) bola(T, 640, 772, 22);
  },

  // Fábrica velha de parafuso: dente de serra, chaminé e um janelão que acende a rua.
  loft(T, grande) {
    const cor = cal(T, 0xb0512f), ferro = T.mistura('tinta', 0x20262c, 0.5), dentro = aceso(T);
    if (grande) { T.predio(-40, Y, 130, 250, 'medio', { acesas: T.escuro ? 0.3 : 0 }); T.predio(985, Y, 260, 320, 'medio', { acesas: T.escuro ? 0.3 : 0.05, coluna: 44, andar: 54 }); }
    // Chaminé com o anel branco.
    T.forma([[196, 360], [208, 118], [262, 118], [274, 360]], esc(T, cor, 0.25)); som(T, cor, 196, 118, 78, 242, 0.7, 'dir', new Path2D('M196 360 L208 118 H262 L274 360 Z')); T.ret(200, 104, 70, 20, cor); T.forma([[205, 170], [265, 170], [267, 196], [204, 196]], 'papel');
    for (let i = 0; i < 4; i++) { const x = 104 + i * 214; T.forma([[x, 344], [x, 262], [x + 214, 344]], cor); T.forma([[x + 8, 336], [x + 8, 280], [x + 26, 287], [x + 26, 336]], T.escuro ? 'luz' : vidraca(T)); T.risco([[x - 4, 256], [x + 218, 342]], ferro, 11); }
    tijolo(T, 104, 340, 856, Y - 340, cor, { a: 15, l: 40 }); som(T, cor, 104, 340, 856, Y - 340, 0.45, 'dir'); T.ret(96, 336, 872, 13, ferro);
    // Letreiro da firma, gasto pelo tempo.
    T.ret(330, 358, 410, 46, 'papel', 0.22); T.g.globalAlpha = 0.82; T.meio('PARAFUSOS SÃO JORGE', 342, 364, 386, 34, 'papel'); T.g.globalAlpha = 1;
    // Janelão em arco, com a casa inteira à mostra.
    const jd = `M334 ${Y - 46} V500 C334 440 420 424 536 424 C652 424 738 440 738 500 V${Y - 46} Z`, jp = new Path2D(jd); T.caminho(jp, esc(T, cor, 0.45), { traco: 30 }); T.caminho(jp, dentro);
    T.dentro(jp, () => {
      T.reticula(334, 424, 404, 270, calor(T), (u, v) => 0.6 * (1 - v) - 0.08, { passo: 9 });
      T.ret(560, 560, 200, 10, 'tinta'); T.risco([[572, 566], [532, 700]], 'tinta', 6); T.risco([[592, 566], [552, 700]], 'tinta', 6); for (let i = 0; i < 6; i++) T.risco([[568 - i * 6, 584 + i * 20], [588 - i * 6, 584 + i * 20]], 'tinta', 4);       // mezanino e escada
      T.ret(620, 528, 100, 22, 'viva2'); T.ret(610, 548, 118, 14, 'tinta'); T.circ(642, 520, 12, 'papel');
      for (const x of [408, 482]) { T.risco([[x, 420], [x, 506]], 'tinta', 3); T.caminho(`M${x - 24} 530 q4 -26 24 -26 t24 26 Z`, 'viva'); }
      T.caminho('M368 692 v-46 q0 -14 14 -14 h8 v28 h84 v-28 h8 q14 0 14 14 v46 Z', 'viva2'); vaso(T, 640, 692, 88, T.mistura(T.mato, 'tinta', 0.3), 'papel');
      T.g.strokeStyle = T.tom(ferro); T.g.lineWidth = 5; T.g.beginPath(); for (let i = 1; i < 6; i++) { T.g.moveTo(334 + i * 67.3, 420); T.g.lineTo(334 + i * 67.3, 700); } for (let i = 1; i < 5; i++) { T.g.moveTo(330, 440 + i * 52); T.g.lineTo(742, 440 + i * 52); } T.g.stroke();
    });
    T.caminho(jp, ferro, { traco: 9 }); T.ret(318, Y - 46, 436, 14, 'papel');
    // Porta de gente e porta de caminhão.
    T.ret(158, 540, 96, Y - 540, ferro); T.ret(166, 548, 80, Y - 548, 'viva'); T.ret(178, 562, 56, 60, T.escuro ? 'luz' : vidraca(T)); T.circ(236, 654, 5, 'papel'); T.ret(192, 494, 28, 9, ferro); if (T.escuro) T.facho(206, 502, 74, 210, 'luz', 0.5);
    T.ret(790, 520, 144, Y - 520, ferro); for (let i = 0; i < 12; i++) T.ret(798, 528 + i * 18, 128, 13, cal(T, 0x7f8a92)); T.meio('7', 838, 566, 48, 74, 'papel');
    if (T.escuro) T.forma([[330, Y + 2], [742, Y + 2], [860, 900], [212, 900]], 'luz', grande ? 0.2 : 0);
    if (grande) { vaso(T, 286, Y + 4, 78); T.poste(66, Y + 10, 420); }
  },

  // Casa de revista: caixa branca em balanço, ripado, piscina na frente.
  piscina(T, grande) {
    const branco = cal(T, 0xf7f2e6, 0.24), madeira = cal(T, 0xb9743c), pedra = cal(T, 0x8d8a84), agua = cal(T, 0x35b6cf, 0.16), azul = T.escuro ? cla(T, agua, 0.12) : agua;
    if (grande) { T.ret(-20, 486, 1640, 150, esc(T, branco, 0.3)); T.ret(-20, 476, 1640, 14, esc(T, branco, 0.12)); for (let i = 0; i < 9; i++) T.ret(i * 190 - 30, 490, 6, 146, esc(T, branco, 0.45)); T.palmeira(1000, 640, 400, T.mistura(T.mato, 'tinta', 0.5)); }
    T.palmeira(grande ? 930 : 896, 636, 330, T.mistura(T.mato, 'tinta', 0.4));
    // Térreo de vidro, recuado, com a sala acesa.
    T.ret(196, 446, 560, 176, pedra); T.sombreado(196, 446, 560, 60, 0.7, 'cima');
    T.ret(330, 462, 420, 158, T.escuro ? 'luz' : vidraca(T)); if (T.escuro) T.reticula(330, 462, 420, 158, calor(T), (u, v) => 0.55 * (1 - v), { passo: 8 }); else T.forma([[470, 462], [560, 462], [500, 620], [410, 620]], T.mistura(vidraca(T), 'papel', 0.35));
    T.caminho('M380 620 v-34 q0 -12 12 -12 h100 q12 0 12 12 v34 Z', T.escuro ? 'tinta' : 'papel'); T.risco([[570, 462], [570, 500]], 'tinta', 3); T.caminho('M546 520 q2 -22 24 -22 t24 22 Z', 'viva'); vaso(T, 690, 620, 74, 'tinta', 'tinta'); for (const x of [435, 540, 645]) T.ret(x, 462, 6, 158, T.mistura('tinta', 0x20262c, 0.5));
    for (let i = 0; i < 9; i++) T.ret(200 + i * 14, 450, 7, 172, esc(T, pedra, 0.35));
    // Caixa de cima, em balanço dos dois lados.
    T.ret(92, 290, 640, 158, branco); T.forma([[732, 290], [776, 304], [776, 440], [732, 448]], esc(T, branco, 0.4)); T.ret(84, 278, 700, 16, esc(T, branco, 0.12)); T.ret(92, 440, 640, 10, esc(T, branco, 0.35));
    T.ret(110, 308, 190, 122, madeira); for (let i = 0; i < 12; i++) T.ret(118 + i * 16, 308, 5, 122, esc(T, madeira, 0.4));
    jan(T, 330, 316, 372, 104, { cols: 4, moldura: T.mistura('tinta', 0x20262c, 0.5), esp: 5, peitoril: false, cena: (x, y, w, h) => { if (T.escuro) { T.ret(x + 30, y + h - 34, 110, 34, 'viva2'); T.risco([[x + 236, y], [x + 236, y + 30]], 'tinta', 3); T.circ(x + 236, y + 38, 11, 'papel'); } T.caminho(`M${x + w} ${y} h-46 q4 60 16 ${h} h30 Z`, 'papel'); } });
    // Deque e piscina em perspectiva: a borda clara, a água e a luz de fundo.
    T.forma([[grande ? -20 : 80, 620], [grande ? 1620 : 1000, 620], [grande ? 1620 : 1000, grande ? 912 : 838], [grande ? -20 : 80, grande ? 912 : 838]], cal(T, 0xd9b98a)); for (let i = 0; i < (grande ? 9 : 7); i++) T.ret(grande ? -20 : 80, 634 + i * 26 + i * i, grande ? 1640 : 920, 3, esc(T, cal(T, 0xd9b98a), 0.25));
    T.forma([[250, 660], [900, 660], [984, 818], [150, 818]], branco); const ap = new Path2D('M274 672 L878 672 L952 806 L182 806 Z'); T.caminho(ap, azul); T.caminho('M274 672 L878 672 L884 684 L267 684 Z', esc(T, azul, 0.35));
    T.reticula(182, 672, 770, 134, esc(T, azul, 0.4), (u, v) => 0.5 * v, { passo: 10, dentro: ap }); T.dentro(ap, () => { for (let i = 0; i < 13; i++) { const x = T.entre(200, 860), y = 694 + i * 8.6, l = T.entre(18, 46); T.caminho(`M${x} ${y} q${l * 0.5} -7 ${l} 0 t${l} 0`, 'papel', { traco: 4, a: 0.85 }); } for (const x of T.escuro ? [380, 580, 780] : []) T.reticula(x - 70, 676, 140, 90, 'luz', (u, v) => 0.9 - Math.hypot(u - 0.5, v - 0.1) * 1.8, { passo: 9 }); });
    T.caminho('M838 700 V648 q0 -14 12 -14 t12 14 M872 712 V656 q0 -14 12 -14 t12 14', 'papel', { traco: 6 }); T.oval(420, 744, 48, 20, 'viva'); T.oval(420, 741, 24, 9, azul); for (const a of [-1, 1]) T.oval(420 + a * 36, 744, 9, 11, 'papel');
    // Guarda-sol e espreguiçadeira.
    T.risco([[178, 700], [178, 560]], 'papel', 7); T.caminho('M96 580 Q178 506 260 580 Z', 'viva'); T.caminho('M150 580 Q170 530 178 543 Q186 530 206 580 Z', 'papel'); T.caminho('M96 700 l26 -30 h84 M112 700 v18 M200 672 v46', 'papel', { traco: 9 });
  },

  // A torre mais alta: jardim no topo, nuvem no meio e a cidade miúda.
  cobertura(T, grande) {
    const cor = cal(T, 0xe8dcc6), vid = T.mistura(vidraca(T), T.c.ceu[1], 0.2), x0 = 330, x1 = 690, fim = grande ? 910 : 576;
    T.forma([[x1, 330], [752, 352], [752, fim], [x1, fim]], esc(T, cor, 0.55)); T.ret(x0, 316, x1 - x0, fim - 316, cor); som(T, cor, x0, 316, x1 - x0, fim - 316, 0.5, 'dir');
    for (let j = 0; 344 + j * 62 < fim; j++) { const y = 344 + j * 62; T.ret(x0 + 22, y, x1 - x0 - 44, 34, vid); for (let i = 0; i < 6; i++) { if (T.escuro && T.r() < 0.45) T.ret(x0 + 22 + i * 52.7, y, 52.7, 34, 'luz'); T.ret(x0 + 20 + i * 52.7, y, 5, 34, cor); } T.ret(x0 - 8, y + 38, x1 - x0 + 16, 7, 'papel'); T.forma([[x1 + 10, y + 12], [748, y + 24], [748, y + 50], [x1 + 10, y + 40]], esc(T, vid, 0.3)); }
    // Laje do jardim, com a piscina de borda de vidro.
    T.ret(x0 - 66, 292, 540, 26, 'papel'); som(T, T.c.papel, x0 - 66, 292, 540, 26, 0.6, 'baixo'); T.ret(x0 - 66, 318, 540, 8, esc(T, cor, 0.6)); T.ret(x0 + 340, 262, 128, 32, cal(T, 0x35b6cf, 0.16)); T.ret(x0 + 340, 262, 128, 6, 'papel'); T.caminho(`M${x0 + 352} 280 q12 -6 24 0 t24 0 t24 0 t24 0`, 'papel', { traco: 3.4 });
    // A casa de vidro lá em cima.
    T.ret(x0 + 40, 190, 268, 102, aceso(T)); T.reticula(x0 + 40, 190, 268, 102, calor(T), (u, v) => 0.6 * (1 - v), { passo: 8 }); T.ret(x0 + 20, 176, 312, 16, 'papel'); for (let i = 0; i < 5; i++) T.ret(x0 + 40 + i * 65.5, 190, 6, 102, T.mistura('tinta', 0x20262c, 0.5)); T.caminho(`M${x0 + 62} 292 v-22 q0 -9 9 -9 h40 q9 0 9 9 v22 Z`, 'tinta'); T.risco([[x0 + 206, 190], [x0 + 206, 214]], 'tinta', 3); T.circ(x0 + 206, 222, 9, 'viva');
    T.figura(x0 + 258, 292, 62, 'para');
    // Jardim: árvore de verdade a duzentos metros do chão.
    const v = T.mistura(T.mato, 'tinta', T.escuro ? 0.35 : 0.2); T.risco([[x0 - 26, 292], [x0 - 26, 214]], 'tinta', 8); copa(T, [[x0 - 26, 196, 44], [x0 - 54, 224, 28], [x0 + 6, 224, 30]], v); arbusto(T, x0 - 62, 294, 92, 34, v); T.palmeira(x0 + 322, 294, 150, v); arbusto(T, x0 + 300, 294, 50, 26, v); T.risco([[x0 + 460, 264], [x0 + 460, 208]], 'tinta', 6); copa(T, [[x0 + 460, 196, 28], [x0 + 442, 214, 18], [x0 + 480, 212, 18]], v); T.risco([[x0 + 100, 176], [x0 + 100, 112]], 'tinta', 4); T.circ(x0 + 100, 110, 6, 'viva');
  },

  // Sítio: varanda comprida, rede e um campo de grama só seu.
  sitio(T, grande) {
    const branco = cal(T, 0xf6eedb, 0.26), azul = cal(T, 0x2c69a3, 0.3), barro = cal(T, 0xb9512d), chao = 704, x0 = 92, x1 = 668;
    // Ipê florido atrás da casa.
    T.caminho(`M724 ${chao + 6} C732 620 724 560 700 500 L716 494 C734 530 742 540 748 556 L764 480 L780 486 C770 560 764 640 774 ${chao + 6} Z`, T.mistura(0x5b3420, 'tinta', 0.35)); copa(T, [[690, 452, 58], [752, 408, 72], [812, 456, 56], [754, 478, 58]], 0xf2c12e, 0.24);
    // Varanda: fundo na sombra, portas azuis, poste branco e a rede.
    T.ret(x0 + 22, 470, x1 - x0 - 44, chao - 470, branco); som(T, branco, x0 + 22, 470, x1 - x0 - 44, 190, 1, 'cima');
    jan(T, 160, 540, 72, 84, { folha: azul, lins: 2 }); porta(T, 330, 526, 82, chao - 526, azul, { acesa: T.escuro }); jan(T, 520, 540, 72, 84, { folha: azul, lins: 2 });
    telha(T, [46, 484, 186, 332, 574, 332, 714, 484], barro, { fila: 26 }); T.ret(470, 296, 46, 60, branco); T.ret(464, 288, 58, 12, barro); if (T.escuro) for (const [a, b, r] of [[498, 270, 11], [514, 244, 16], [540, 214, 22]]) T.circ(a, b, r, 'papel', 0.7);
    for (const x of [98, 280, 440, 644]) { T.ret(x, 494, 16, chao - 494, branco); T.forma([[x - 16, 494], [x + 32, 494], [x + 16, 516], [x, 516]], branco); }
    T.caminho('M296 566 C330 640 410 640 440 566 C424 676 312 676 296 566 Z', 'viva'); T.caminho('M304 590 C334 650 406 650 432 590', 'papel', { traco: 5 }); T.risco([[290, 552], [298, 570]], 'tinta', 4); T.risco([[446, 552], [438, 570]], 'tinta', 4); T.oval(338, 610, 18, 9, 'tinta', 1, 0.5); T.circ(318, 594, 11, 'tinta');
    T.ret(x0 - 8, chao, x1 - x0 + 16, 16, cal(T, 0xc98f5a)); T.ret(x0 - 8, chao + 16, x1 - x0 + 16, 12, esc(T, cal(T, 0xc98f5a), 0.5)); T.ret(310, chao + 16, 122, 22, cal(T, 0xc98f5a)); if (T.escuro) { T.circ(371, 508, 9, 'luz'); T.facho(371, 512, 110, 190, 'luz', 0.5); }
    vaso(T, 132, chao, 62); vaso(T, 620, chao, 62);
    // O campo: trave com rede e a bola esperando.
    if (!grande) T.forma([[20, 726], [1036, 712], [1036, 760], [20, 760]], cal(T, 0x3f9a4b)); T.trave(806, 742, 204, 128, { esp: 8 }); bola(T, 846, grande ? 812 : 742, grande ? 22 : 16);
  },
};

export function casa(T, id, grande = true) { CASAS[id](T, grande); }

// ---------- o que fica atrás e embaixo ----------

const CHAO = {
  rua(T) { T.ret(-20, Y, 1640, 40, T.mistura('chao', 'papel', T.escuro ? 0.18 : 0.5)); for (let i = 0; i < 18; i++) T.risco([[i * 96 - 20, Y], [i * 96 - 44, Y + 40]], T.mistura('chao', 'tinta', 0.3), 2.4); T.ret(-20, Y + 38, 1640, 14, T.mistura('chao', 'papel', 0.3)); T.ret(-20, Y + 52, 1640, 130, T.mistura('chao', 'tinta', 0.35)); T.reticula(0, Y + 52, 1600, 112, 'tinta', (u, v) => 0.08 + v * 0.28, { passo: 11 }); },
  quintal(T) { const c = T.mistura('chao', 0xa4663c, T.escuro ? 0.3 : 0.5); T.ret(-20, Y, 1640, 180, c); T.reticula(0, Y, 1600, 162, 'tinta', (u, v) => 0.04 + v * 0.26, { passo: 11 }); for (let i = 0; i < 9; i++) T.oval(60 + i * 180 + T.entre(-40, 40), T.entre(770, 860), T.entre(20, 50), 5, T.mistura(c, 'papel', 0.25)); },
  grama(T) { const c = T.mistura(cal(T, 0x3f9a4b), 'tinta', 0.08); T.forma([[-20, 700], [1620, 690], [1620, 912], [-20, 912]], c); for (let i = 0; i < 7; i++) T.forma([[i * 330 - 560, 912], [i * 330 - 395, 912], [i * 210 - 90, 696], [i * 210 - 195, 698]], T.mistura(c, 'tinta', 0.16)); T.reticula(0, 760, 1600, 140, T.mistura(c, 'tinta', 0.5), (u, v) => v * 0.4, { passo: 11 }); T.risco([[760, 744], [1620, 738]], 'papel', 5, 0.85); T.risco([[760, 744], [690, 860], [1620, 852]], 'papel', 5, 0.75); },
  deque() {},
  alto(T) {       // só telhado e antena, vistos de cima: a cidade ficou pequena
    for (const [cor, y, h, w, a] of [['longe', 700, 110, 46, 0], [T.mistura('longe', 'medio', 0.55), 780, 130, 58, 0.25], ['medio', 860, 150, 74, 0.35], ['perto', 930, 150, 92, 0.4]]) for (let x = -30; x < 1620;) { const l = w * T.entre(0.7, 1.4); T.predio(x, y + 20, l, h * T.entre(0.5, 1.15), cor, { acesas: T.escuro ? a : 0.05, coluna: w * 0.24, andar: w * 0.3, topo: T.r() < 0.4 }); x += l * T.entre(1, 1.25); }
  },
};
const TERRENO = { fundos: 'quintal', pensao: 'rua', quitinete: 'rua', apartamento: 'rua', vila: 'rua', loft: 'rua', piscina: 'deque', cobertura: 'alto', sitio: 'grama' };

export function paisagemDe(T, id, paisagem) {
  const alto = id === 'cobertura', campo = id === 'sitio', y = alto ? 650 : campo ? 706 : 640;
  T.astro(alto ? 900 : campo ? 330 : 930, alto ? 250 : campo ? 250 : 240, alto ? 58 : 52);
  if (!T.escuro) { T.nuvem(80, 230, 170, 'papel', 0.9); T.nuvem(alto ? 60 : 700, alto ? 470 : 170, 130, 'papel', 0.9); } else for (let i = 0; i < 34; i++) T.circ(T.entre(0, 1600), T.entre(90, 330), T.entre(1.2, 2.8), 'papel', 0.8);
  fundo(T, paisagem, y, { alto: alto ? 150 : campo ? 300 : 260 });
  if (campo) arbusto(T, 700, y + 6, 460, 116);          // cerca viva atrás do gol: a rede precisa de fundo liso
  CHAO[TERRENO[id]](T);
  if (alto) { T.nuvem(40, 640, 330, 'papel', 0.92); T.nuvem(820, 560, 260, 'papel', 0.92); }
}

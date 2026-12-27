// O que o craque compra, desenhado: porta de carros.js, casas.js, roupas.js e retratos.js.
//   pintaVitrine(g, W, H, { tipo: 'carro' | 'casa', id, cor, hora, paisagem, semente })
//     cartaz de tela inteira; o objeto fica à esquerda de x 1040, entre y 90 e 850
//   miniatura(tipo, id, opcoes) → '<img class="mini" ...>' para as listas, com cache
//     'carro' { cor } · 'casa' { hora } · 'roupa' { tipo, cor, cor2, arte } · 'gente'
//     'onibus' (quem não tem carro) · 'planta' (os projetos), sem id
//     (jaqueta e calça são as duas 'jeans': quem diz a parte do corpo é o id da peça)
import { CARROS } from '../../data/bens.js';
import { roupa } from '../../data/roupas.js';
import { fontLoaded } from '../type.js';
import { LARG, folha, paletaDe } from './traco.js';
import { CAIXA, CHAO, carro, cena } from './carros.js';
import { QUADRO, casa, paisagemDe } from './casas.js';
import { peca } from './roupas.js';
import { retrato } from './retratos.js';
import { onibus } from './lugares/pecas.js';

const corDe = (id, n = 0) => { const m = CARROS.find((x) => x.id === id); return m.cores[n] || m.cores[0]; };

export function pintaVitrine(g, W, H, { tipo, id, cor = 0, hora = 'manha', paisagem = 'cidade', semente = 1 }) {
  // Em 4:3 a folha da loja fica embaixo: o desenho encosta no alto, na largura da tela.
  const T = folha(g, W, H, paletaDe(hora), semente, W / H < 1.5 ? { k: W / LARG, x: 0, y: 0 } : null);
  if (tipo === 'carro') {
    const [, c1, c2] = corDe(id, cor), w = CAIXA[id][0], x = 545 - w / 2;
    cena(T, id, x, w);
    g.save(); g.translate(x, CHAO); carro(T, id, c1, c2); g.restore();
  } else { paisagemDe(T, id, paisagem); casa(T, id, true); }
  T.gasto();
}

// ---------- miniaturas ----------

const PX = 2;            // a tela pode ser 4K: o dobro do tamanho em CSS
const TAMANHO = { carro: [176, 104], casa: [176, 104], roupa: [112, 112], gente: [96, 96], onibus: [176, 104], planta: [176, 104] };
// Papel azul de obra, com a casa a traço.
const planta = (T) => { T.ret(0, 0, 150, 92, 0x2456b8); T.sombreado(84, 0, 66, 92, 0.3); for (const p of [[[22, 76], [22, 42], [60, 16], [98, 42], [98, 76], [22, 76]], [[50, 76], [50, 52], [70, 52], [70, 76]], [[114, 76], [136, 76]], [[114, 62], [136, 62]]]) T.risco(p, 'papel', 5); };
const guardadas = new Map();
// Lidas uma vez e viradas em texto: ficam melhor na memória do que na placa de vídeo.
const tela = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; };

// Desenha com a unidade que a peça usa (caixa [x0, y0, x1, y1] encaixada no canvas).
function encaixa(g, W, H, hora, [x0, y0, x1, y1], folga, pinta, desgaste = 0.2) {
  const T = folha(g, W, H, paletaDe(hora), 3), k = Math.min((W - folga * 2) / (x1 - x0), (H - folga * 2) / (y1 - y0)), ret = T.reticula;
  g.setTransform(k, 0, 0, k, (W - (x1 - x0) * k) / 2 - x0 * k, (H - (y1 - y0) * k) / 2 - y0 * k);
  // Bolinha de cartaz some no tamanho de selo: aqui ela tem tamanho certo em pixel.
  T.miudo = true;
  T.reticula = (x, y, w, h, cor, f, o = {}) => ret(x, y, w, h, cor, f, { ...o, passo: Math.max(o.passo || 10, 5.4 / k) });
  pinta(T); T.gasto(desgaste);
}
// Borda de recorte: uma margem de papel e, em volta, um fio cinza. O fio separa a peça clara da
// linha branca; a margem separa a escura da linha invertida, em tinta. Os passos são de pixel
// inteiro: com fração o navegador reamostra a imagem, e cada carimbo custa o triplo.
const MARGEM = [[3, 0], [2, 2], [0, 3], [-2, 2], [-3, 0], [-2, -2], [0, -3], [2, -2]], FIO = [[1, 0], [0, 1], [-1, 0], [0, -1]];
function engorda(de, W, H, passos, cor) {
  const [c, g] = tela(W, H);
  for (const [x, y] of passos) g.drawImage(de, x, y);
  g.globalCompositeOperation = 'source-in'; g.fillStyle = cor; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'source-over';
  return [c, g];
}
function recorta(c, W, H) {
  const [margem] = engorda(c, W, H, MARGEM, '#f6ead2'), [b, g] = engorda(margem, W, H, FIO, '#b9b5a9');
  g.drawImage(margem, 0, 0); g.drawImage(c, 0, 0);
  return b;
}

export function miniatura(tipo, id, op = {}) {
  const chave = [tipo, id, op.tipo, op.cor, op.cor2, op.arte, op.hora].join('|');
  if (guardadas.has(chave)) return guardadas.get(chave);
  const [w, h] = TAMANHO[tipo], W = w * PX, H = h * PX;
  let [c, g] = tela(W, H);
  if (tipo === 'carro') {
    const [, c1, c2] = corDe(id, op.cor), [cw, ch] = CAIXA[id];
    encaixa(g, W, H, 'manha', [0, -ch, cw, 0], 5, (T) => carro(T, id, c1, c2)); c = recorta(c, W, H);
  } else if (tipo === 'casa') { encaixa(g, W, H, op.hora || 'manha', QUADRO[id], 5, (T) => casa(T, id, false)); c = recorta(c, W, H); }
  else if (tipo === 'roupa') { encaixa(g, W, H, 'manha', [0, 0, 400, 400], 5, (T) => peca(T, op.parte || roupa(id).parte, op)); c = recorta(c, W, H); }
  else if (tipo === 'onibus') { encaixa(g, W, H, 'manha', [0, -38, 100, 1], 5, (T) => onibus(T, 0, 0, 100)); c = recorta(c, W, H); }
  else if (tipo === 'planta') { encaixa(g, W, H, 'manha', [0, 0, 150, 92], 8, planta); c = recorta(c, W, H); }
  else encaixa(g, W, H, 'manha', [0, 0, 400, 400], 0, (T) => retrato(T, id), 0.28);
  const html = `<img class="mini" src="${c.toDataURL()}" alt="" width="${w}" height="${h}">`;
  if (fontLoaded) guardadas.set(chave, html);          // antes da fonte, o letreiro sai errado: não guarda
  return html;
}

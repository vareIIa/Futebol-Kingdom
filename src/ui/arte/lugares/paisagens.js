// A paisagem da cidade vista de longe: pela janela, atrás da plataforma, no fim da rua.
//   fundo(T, paisagem, y, { alto, x0, x1 })   y: a linha do chão lá longe
const PAISAGENS = {
  mar(T, y, h, x0, x1) {
    const l = x1 - x0, agua = T.mistura(T.agua, 'tinta', T.escuro ? 0.4 : 0.1);
    T.caminho(`M${x0 + l * 0.6} ${y - h * 0.3} q${l * 0.06} ${-h * 0.6} ${l * 0.13} ${-h * 0.34} q${l * 0.05} ${-h * 0.3} ${l * 0.12} ${h * 0.34} Z`, 'longe');
    T.ret(x0, y - h * 0.3, l, h * 0.3 + 4, agua);
    for (let i = 0; i < 9; i++) { const w = l * T.entre(0.03, 0.09); T.ret(x0 + T.entre(0, l - w), y - h * (0.04 + 0.028 * i), w, 3, 'papel', 0.7); }
    barco(T, x0 + l * 0.32, y - h * 0.18, h * 0.32);
  },
  serra(T, y, h, x0, x1) { T.serra(y, h, 'longe', { n: 5, x0, x1 }); T.serra(y + 2, h * 0.58, 'medio', { n: 7, x0, x1 }); for (let i = 0; i < 6; i++) T.araucaria(x0 + (x1 - x0) * ((i + T.entre(0.2, 0.8)) / 6), y + 4, h * T.entre(0.4, 0.62)); },
  sertao(T, y, h, x0, x1) {
    const l = x1 - x0; for (const [u, w, q] of [[0.04, 0.3, 0.62], [0.58, 0.26, 0.78], [0.36, 0.16, 0.34]]) T.forma([[x0 + l * u, y], [x0 + l * (u + w * 0.12), y - h * q * 0.4], [x0 + l * (u + w * 0.18), y - h * q], [x0 + l * (u + w * 0.8), y - h * q], [x0 + l * (u + w * 0.9), y - h * q * 0.4], [x0 + l * (u + w), y]], 'longe');
    T.ret(x0, y - h * 0.08, l, h * 0.08 + 4, 'medio'); for (const u of [0.14, 0.47, 0.88]) T.cacto(x0 + l * u, y, h * T.entre(0.36, 0.5));
  },
  rio(T, y, h, x0, x1) {
    const l = x1 - x0, mata = T.mistura(T.mato, 'tinta', 0.5);
    for (let i = 0; i < 16; i++) T.circ(x0 + l * (i + 0.5) / 16, y - h * 0.34, h * T.entre(0.12, 0.24), mata);
    T.ret(x0, y - h * 0.34, l, h * 0.1, mata); T.ret(x0, y - h * 0.26, l, h * 0.26 + 4, T.mistura(T.agua, 'tinta', T.escuro ? 0.4 : 0.1));
    for (let i = 0; i < 8; i++) { const w = l * T.entre(0.04, 0.1); T.ret(x0 + T.entre(0, l - w), y - h * T.entre(0.03, 0.22), w, 3, 'papel', 0.6); } barco(T, x0 + l * 0.7, y - h * 0.1, h * 0.24);
  },
  campo(T, y, h, x0, x1) {
    const l = x1 - x0, m = (d, cor) => T.caminho(`M${x0} ${y + 4} ${d} V${y + 4} Z`, cor);
    m(`V${y - h * 0.3} q${l * 0.25} ${-h * 0.34} ${l * 0.5} ${-h * 0.08} t${l * 0.5} ${-h * 0.1}`, 'longe'); m(`V${y - h * 0.16} q${l * 0.2} ${h * 0.02} ${l * 0.42} ${-h * 0.1} t${l * 0.58} ${h * 0.06}`, T.mistura(T.mato, 'tinta', 0.35));
    for (let i = 0; i < 9; i++) T.risco([[x0 + l * (0.52 + i * 0.05), y], [x0 + l * (0.6 + i * 0.026), y - h * 0.24]], 'longe', 3); silo(T, x0 + l * 0.24, y - h * 0.18, h * 0.5);
  },
  minas(T, y, h, x0, x1) {
    const l = x1 - x0; for (const [u, w, q, cor] of [[-0.1, 0.5, 0.8, 'longe'], [0.36, 0.42, 1, 'longe'], [0.72, 0.42, 0.72, 'longe'], [0.1, 0.5, 0.46, 'medio'], [0.55, 0.5, 0.4, 'medio']]) T.caminho(`M${x0 + l * u} ${y + 4} q${l * w * 0.24} ${-h * q * 1.3} ${l * w * 0.5} ${-h * q} t${l * w * 0.5} ${h * q} Z`, cor);
    for (const [u, q] of [[0.3, 0.7], [0.36, 0.56]]) chamine(T, x0 + l * u, y, h * q);
  },
  cidade(T, y, h, x0, x1) { for (const [cor, q, a] of [['longe', 1, 0], ['medio', 0.7, 0.4]]) for (let x = x0 - 10; x < x1;) { const w = h * T.entre(0.2, 0.36); T.predio(x, y + 4, w, h * q * T.entre(0.45, 1), cor, { acesas: T.escuro ? a : 0.08, coluna: h * 0.075, andar: h * 0.1 }); x += w * T.entre(0.95, 1.15); } },
};
export function fundo(T, paisagem, y, { alto = 220, x0 = -20, x1 = 1620 } = {}) { (PAISAGENS[paisagem] || PAISAGENS.cidade)(T, y, alto, x0, x1); }

// ---------- marcos que a cidade e o mapa também usam ----------
export function barco(T, x, y, h, vela = 'papel') { T.caminho(`M${x - h * 0.42} ${y - h * 0.18} h${h * 0.9} l${-h * 0.18} ${h * 0.22} h${-h * 0.52} Z`, 'tinta'); T.forma([[x, y - h], [x, y - h * 0.24], [x - h * 0.34, y - h * 0.24]], 'viva'); T.forma([[x + h * 0.04, y - h * 0.9], [x + h * 0.4, y - h * 0.24], [x + h * 0.04, y - h * 0.24]], vela); }
export function silo(T, x, y, h, cor = 'papel') { for (const [d, q] of [[0, 1], [0.44, 0.8]]) { const w = h * 0.38, p = T.caminho(`M${x + h * d} ${y} v${-h * q * 0.8} q${w / 2} ${-h * 0.24} ${w} 0 v${h * q * 0.8} Z`, cor); T.sombreado(x + h * d, y - h, w, h, 0.5, 'dir', { passo: Math.max(5, h * 0.05), dentro: p }); } }
export function chamine(T, x, y, h, cor = 'perto', fumo = 'papel') {
  T.forma([[x - h * 0.09, y], [x - h * 0.05, y - h], [x + h * 0.05, y - h], [x + h * 0.09, y]], cor); T.ret(x - h * 0.054, y - h * 0.9, h * 0.108, h * 0.07, 'viva');
  for (let i = 0; i < 4; i++) T.circ(x + h * (0.05 + i * 0.12), y - h * (1.07 + i * 0.07), h * (0.05 + i * 0.022), fumo, 0.85);
}

// Botões por dispositivo: nomes, desenho deles na tela e a lista de comandos.
// No controle a ação segue a POSIÇÃO do botão (baixo = passe, direita = chute...),
// então no Switch o passe fica no B.

// Símbolos do PlayStation em traço, para ficarem iguais em qualquer sistema.
const ps = (title, d) => `<svg class="ps" viewBox="0 0 24 24" role="img" aria-label="${title}">${d}</svg>`;
const CROSS = ps('Cruz', '<path d="M6 6l12 12M18 6L6 18"/>');
const CIRCLE = ps('Círculo', '<circle cx="12" cy="12" r="7"/>');
const SQUARE = ps('Quadrado', '<path d="M6 6h12v12H6z"/>');
const TRIANGLE = ps('Triângulo', '<path d="M12 5l8 13H4z"/>');

export const LABELS = {
  keyboard: {
    move: 'WASD', sprint: 'Shift', pass: 'J', through: 'I', shoot: 'K', lob: 'L',
    skill: 'U', close: 'H', switch: 'L', start: 'Enter', finesse: 'O', chip: 'P', pause: 'Esc',
    // Menus.
    ok: 'Enter', back: 'Esc', north: 'R', west: 'F', prev: 'Q', next: 'E', pageUp: 'PgUp', pageDown: 'PgDn', turn: 'Z X', zoom: 'T', nav: '↑ ↓ ← →', horiz: '← →',
    // Dirigindo.
    steer: 'A D', gas: 'W', brake: 'S', look: 'C',
    // Altinha: para quem vai a bola.
    mira: 'W S', cima: 'W', baixo: 'S',
  },
  xbox: {
    move: 'Analógico esquerdo', sprint: 'RT', pass: 'A', through: 'Y', shoot: 'B', lob: 'X',
    skill: 'Analógico direito', close: 'LT', switch: 'LB', start: 'Menu', finesse: 'RB', chip: 'LB', pause: 'View',
    ok: 'A', back: 'B', north: 'Y', west: 'X', prev: 'LB', next: 'RB', pageUp: 'LT', pageDown: 'RT', turn: 'RS', zoom: 'R3', nav: 'LS', horiz: '← →',
    steer: 'LS', gas: 'RT', brake: 'LT', look: 'B', mira: 'LS', cima: '↑', baixo: '↓',
  },
  ps: {
    move: 'Analógico esquerdo', sprint: 'R2', pass: CROSS, through: TRIANGLE, shoot: CIRCLE, lob: SQUARE,
    skill: 'Analógico direito', close: 'L2', switch: 'L1', start: 'Options', finesse: 'R1', chip: 'L1', pause: 'Share',
    ok: CROSS, back: CIRCLE, north: TRIANGLE, west: SQUARE, prev: 'L1', next: 'R1', pageUp: 'L2', pageDown: 'R2', turn: 'RS', zoom: 'R3', nav: 'LS', horiz: '← →',
    steer: 'LS', gas: 'R2', brake: 'L2', look: CIRCLE, mira: 'LS', cima: '↑', baixo: '↓',
  },
  nintendo: {
    move: 'Analógico esquerdo', sprint: 'ZR', pass: 'B', through: 'X', shoot: 'A', lob: 'Y',
    skill: 'Analógico direito', close: 'ZL', switch: 'L', start: '+', finesse: 'R', chip: 'L', pause: '−',
    // Botão pela posição: o de baixo (B) confirma, o da direita (A) volta.
    ok: 'B', back: 'A', north: 'X', west: 'Y', prev: 'L', next: 'R', pageUp: 'ZL', pageDown: 'ZR', turn: 'RS', zoom: 'R3', nav: 'LS', horiz: '← →',
    steer: 'LS', gas: 'ZR', brake: 'ZL', look: 'A', mira: 'LS', cima: '↑', baixo: '↓',
  },
};
export const DEVICE_NAMES = { keyboard: 'Teclado', xbox: 'Xbox', ps: 'PlayStation', nintendo: 'Nintendo' };

const ROUND = new Set(['pass', 'through', 'shoot', 'lob', 'ok', 'back', 'north', 'west', 'look']);

// Um botão desenhado: tecla quadrada no teclado, redondo os quatro da frente do
// controle, comprido os de ombro. Duas teclas no mesmo rótulo viram duas teclas.
export function glyph(name, family = 'keyboard') {
  const L = LABELS[family] || LABELS.keyboard, t = L[name] ?? name;
  if (family === 'keyboard') return t.split(' ').map((k) => `<kbd class="tecla">${k}</kbd>`).join('');
  if (ROUND.has(name)) return `<kbd class="tecla tecla-redonda">${t}</kbd>`;
  if (t === 'LS' || t === 'RS' || /^Analógico/.test(t)) {
    const side = t === 'LS' || /esquerdo/.test(t) ? 'E' : 'D';
    return `<kbd class="tecla tecla-analogico" aria-label="Analógico ${side === 'E' ? 'esquerdo' : 'direito'}">${side}</kbd>`;
  }
  return t.split(' ').map((k) => `<kbd class="tecla tecla-ombro">${k}</kbd>`).join('');
}

// Controles completos por dispositivo: [seção, [[botões, o que faz], ...]]. A primeira
// é a mais longa: na tela divide a coluna só com a última. Cada texto cabe em uma linha.
export function controlSections(family = 'keyboard') {
  const g = (n) => glyph(n, family), kb = family === 'keyboard';
  const plus = (...n) => n.map(g).join('<i class="mais">+</i>');
  return [
    ['Com a bola', [
      [g('pass'), 'Passe (segure para mais força)'],
      [plus('finesse', 'pass'), 'Passe forte fatiado; da ponta, rasteiro'],
      [plus('chip', 'pass'), 'Tabela: toca, aponta e corre'],
      [plus('close', 'pass'), 'Passe no espaço apontado'],
      [g('through'), 'Profundidade, na corrida do companheiro'],
      [plus('chip', 'through'), 'Profundidade por cima da defesa'],
      [g('lob'), 'Lançamento; da ponta, cruzamento alto'],
      [plus('chip', 'lob'), 'Lançamento tenso; da ponta, primeiro pau'],
      [g('shoot'), 'Chute (segure para mais força)'],
      [plus('finesse', 'shoot'), 'Chute colocado'],
      [plus('chip', 'shoot'), 'Cavadinha'],
      [kb ? plus('skill', 'move') : g('skill'), 'Drible: frente, diagonal, lado ou trás'],
      [[kb ? 'skill' : 'close', kb ? 'close' : 'skill'].map(g).join('<i class="mais">+</i>'), 'Outros dribles'],
      [g('close'), 'Segure: conduzir curto e proteger a bola'],
      [g('chip'), 'Toque: mandar o companheiro correr'],
      [g('finesse'), 'Toque: chamar o companheiro para perto'],
    ]],
    ['Bola chegando', [
      [g('pass') + g('shoot'), 'De primeira; no alto, de cabeça'],
      [plus('close', 'pass') + g('shoot'), 'No alto: bicicleta, voleio ou peixinho'],
    ]],
    ['Movimento', [
      [g('move'), 'Mover'],
      [g('sprint'), 'Correr (segure)'],
    ]],
    ['Sem a bola', [
      [g('pass'), 'Bote'],
      [g('shoot'), 'Carrinho'],
      [g('close'), 'Segure: cercar o atacante'],
      [g('finesse'), 'Segure: companheiro pressiona'],
      [g('switch'), 'Trocar de jogador'],
    ]],
    ['Bola parada', [
      [g('move'), 'Mirar'],
      [g('shoot'), 'Falta e pênalti (segure para mais força)'],
      [g('lob'), 'Escanteio alto, lateral longo'],
      [g('pass'), 'Cobrança curta'],
    ]],
    ['Carreira de jogador, bola com um companheiro', [
      [g('pass') + g('through') + g('lob'), 'Pedir no pé, na frente ou pelo alto'],
      [g('shoot'), 'Mandar chutar'],
    ]],
    ['Partida', [
      [kb ? g('start') + g('pause') : g('start'), 'Pausa'],
      ...(kb ? [['<kbd class="tecla">M</kbd>', 'Ligar e desligar o som']] : []),
    ]],
  ];
}

// Ajuda curta da partida, conforme a situação: [[botão, ação], ...].
export const TIPS = {
  ball: [['pass', 'Passe'], ['through', 'Profundidade'], ['lob', 'Lançamento'], ['shoot', 'Chute'], ['skill', 'Drible'], ['sprint', 'Correr']],
  // Carreira de jogador, com a bola num companheiro: os botões pedem.
  ask: [['pass', 'Pedir no pé'], ['through', 'Pedir na frente'], ['lob', 'Pedir pelo alto'], ['shoot', 'Mandar chutar']],
  noball: [['pass', 'Bote'], ['shoot', 'Carrinho'], ['close', 'Cercar'], ['finesse', 'Pressão'], ['switch', 'Trocar']],
  corner: [['move', 'Mirar'], ['lob', 'Cruzamento'], ['pass', 'Curto']],
  freekick: [['move', 'Mirar'], ['shoot', 'Chute'], ['pass', 'Passe'], ['lob', 'Cruzamento']],
  penalty: [['move', 'Mirar'], ['shoot', 'Bater (segure)'], ['finesse', 'Colocado']],
  throwin: [['move', 'Mirar'], ['pass', 'Curto'], ['lob', 'Longo']],
};

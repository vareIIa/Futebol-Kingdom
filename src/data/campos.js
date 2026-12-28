// Onde e como se joga. MODOS: quantos de cada lado, medidas, gol, o que há na beira.
// LUGARES: chão, hora e o que o jogo tem de cada canto. Um jogo é um modo num lugar:
// campoDe(modo, lugar) junta os dois no que a simulação, o cenário e as telas leem.
//
// Medidas em metros. `borda`: 'linha' (a bola sai: lateral com o pé, escanteio, arremesso do
// goleiro) ou 'parede' (a bola volta: ninguém para). `zona`: sem goleiro, o gol só vale
// chutado até esta distância da linha de fundo (há um risco no chão). `ritmo`: segundos entre um
// gol e outro num jogo parelho, medido (dá o tamanho do jogo para a nota: sim/ledger.js).

// Bola em cada chão: só o que muda de config.js (BALL). torto: quanto o quique desvia (rad).
export const PISOS = {
  grama: { nome: 'Grama', bola: {} },
  taco: { nome: 'Taco', bola: { restitution: 0.4, minBounce: 1.2, rollDecel: 1.5, curl: 0.004, bounceFriction: 0.9 } },
  asfalto: { nome: 'Asfalto', bola: { restitution: 0.56, rollDecel: 1.7, curl: 0.004, bounceFriction: 0.86 } },
  cimento: { nome: 'Cimento', bola: { restitution: 0.54, rollDecel: 1.6, curl: 0.004, bounceFriction: 0.88 } },
  terra: { nome: 'Terra batida', bola: { restitution: 0.46, rollDecel: 2.4, curl: 0.006, bounceFriction: 0.76, torto: 0.06 } },
};

export const MODOS = [
  {
    id: 'futsal', nome: 'Futsal', curto: '5x5', lados: 5, goleiro: true, borda: 'linha',
    medida: [40, 20], gol: [3, 2, 1], area: [6, 7.5], raio: 3, penalti: 6, distancia: 4,
    frase: 'Quadra inteira, goleiro no gol e lateral com o pé.', minutos: 4, ritmo: 45,
    lugares: ['ginasio', 'viaduto', 'terrao'],
  },
  {
    id: 'gaiola', nome: 'Gaiola', curto: '4x4', lados: 4, goleiro: true, borda: 'parede',
    medida: [30, 17], gol: [2.8, 1.9, 0.9], area: [5, 6.4], raio: 2.6, penalti: 6, distancia: 3,
    frase: 'Grade em volta: a bola bate, volta e o jogo não para.', minutos: 4, ritmo: 35,
    lugares: ['viaduto', 'ginasio', 'laje'],
  },
  {
    id: 'golzinho', nome: 'Golzinho', curto: '3x3', lados: 3, goleiro: false, borda: 'parede',
    medida: [24, 14], gol: [1.6, 1, 0.6], area: [3, 3], raio: 2.2, penalti: 6, distancia: 2.5, zona: 9,
    frase: 'Gol pequeno, sem goleiro. De longe não vale: passe a linha e bata.', minutos: 3, ritmo: 17,
    lugares: ['rua', 'laje', 'viaduto', 'terrao', 'ginasio'],
  },
  {
    id: 'dupla', nome: 'Dupla', curto: '2x2', lados: 2, goleiro: false, borda: 'parede',
    medida: [22, 13], gol: [1.2, 0.9, 0.6], area: [3, 3], raio: 2, penalti: 6, distancia: 2.5, zona: 7,
    frase: 'Você e mais um. Tocou, saiu; saiu, recebeu.', minutos: 3, ritmo: 10,
    lugares: ['rua', 'laje', 'viaduto', 'terrao', 'ginasio'],
  },
  {
    id: 'mano', nome: 'Mano a mano', curto: '1x1', lados: 1, goleiro: false, borda: 'parede',
    medida: [22, 13], gol: [1.1, 0.85, 0.6], area: [2.5, 3], raio: 1.8, penalti: 6, distancia: 2.5, zona: 6.5,
    frase: 'Um contra um. Quem não dribla, corre atrás.', minutos: 3, ritmo: 8,
    lugares: ['rua', 'laje', 'viaduto', 'terrao', 'ginasio'],
  },
  {
    id: 'onze', nome: 'Onze contra onze', curto: '11x11', lados: 11, goleiro: true, borda: 'linha',
    medida: [105, 68], gol: [7.32, 2.44, 2.2], area: [16.5, 20.16], raio: 9.15, penalti: 11, distancia: 9.15,
    frase: 'O jogo grande, com dois tempos e as regras todas.', minutos: 6, ritmo: 165,
    lugares: ['estadio', 'terrao'],
  },
];

// horas: as que o lugar tem, a primeira é a de sempre. beira: o que segura a bola nos modos de parede.
export const LUGARES = [
  { id: 'rua', nome: 'Rua de Cima', piso: 'asfalto', horas: ['tarde', 'noite'], beira: 'muro das casas', frase: 'Fio de bandeirinha, portão que faz barulho e a vizinha na janela.' },
  { id: 'laje', nome: 'Laje da pensão', piso: 'cimento', horas: ['noite', 'tarde'], beira: 'mureta e tela', frase: 'Quatro andares até a rua, cordão de lâmpada e a cidade inteira olhando.' },
  { id: 'ginasio', nome: 'Ginásio do Colégio', piso: 'taco', horas: ['noite', 'tarde'], beira: 'tabela de madeira', frase: 'Taco encerado, tênis cantando e arquibancada de três degraus.' },
  { id: 'viaduto', nome: 'Quadra do Viaduto', piso: 'cimento', horas: ['noite', 'tarde'], beira: 'mureta e grade', frase: 'Pilar grafitado, refletor e o ônibus passando por cima.' },
  { id: 'terrao', nome: 'Terrão do Poeira', piso: 'terra', horas: ['tarde', 'manha'], beira: 'pneu e alambrado', frase: 'Terra vermelha, quique torto e poeira até o joelho.' },
  { id: 'estadio', nome: 'Estádio', piso: 'grama', horas: ['dusk', 'day', 'night'], beira: '', frase: 'Gramado, refletor e torcida dos dois lados.' },
];

export const modoDe = (id) => MODOS.find((m) => m.id === id) || null;
export const lugarDe = (id) => LUGARES.find((l) => l.id === id) || null;
export const cabe = (modo, lugar) => modoDe(modo).lugares.includes(lugar);
export const horaDe = (lugar, hora) => { const { horas } = lugarDe(lugar); return horas.includes(hora) ? hora : horas[0]; };

// O que segura a bola que saiu (m, além das linhas): placas de `altura`, com um vão atrás do
// gol, e o primeiro degrau da arquibancada. Na quadra é a tela, alta e sem vão.
const PLACAS = { lado: 3.9, fundo: 5.4, altura: 0.9, vao: 6.5, degrauL: 7.4, degrauF: 8.4 };
const CERCA = { lado: 2.4, fundo: 2.8, altura: 30, vao: 0, degrauL: 2.4, degrauF: 2.8 };

// Na quadra tudo é mais perto. chute: força (×) · alcance: distâncias que o passe procura (×) ·
// mao: alcance do goleiro quando ele reage (×), que num gol de 3 m cobriria a boca inteira; dali
// ele vai abrindo até o inteiro (abriu, em keeper.js).
const ESCALA = { chute: 0.72, alcance: 0.45, mao: 0.5 }, INTEIRA = { chute: 1, alcance: 1, mao: 1 };

const feitos = new Map();
// Do modo e do lugar, ou do id 'modo@lugar' (o que viaja na sala e fica salvo).
export function campoDe(modo, lugar) {
  const id = lugar ? `${modo}@${lugar}` : modo;
  let c = feitos.get(id);
  if (c) return c;
  [modo, lugar] = id.split('@');
  const m = modoDe(modo), l = lugarDe(lugar), [comp, larg] = m.medida, [boca, alto, fundo] = m.gol;
  c = Object.freeze({
    id, modo: m.id, lugar: l.id, piso: l.piso,
    lados: m.lados, goleiro: m.goleiro, borda: m.borda, pequeno: m.lados < 11,
    halfLength: comp / 2, halfWidth: larg / 2,
    goalHalfWidth: boca / 2, goalHeight: alto, goalDepth: fundo,
    boxDepth: m.area[0], boxHalfWidth: m.area[1],
    sixDepth: m.lados < 11 ? 1.2 : 5.5, sixHalfWidth: m.lados < 11 ? boca / 2 + 0.5 : 9.16,
    centerRadius: m.raio, penaltySpot: m.penalti, distancia: m.distancia, zona: m.zona || 0, ritmo: m.ritmo,
    bola: PISOS[l.piso].bola, volta: m.lados < 11 ? CERCA : PLACAS, escala: m.lados < 11 ? ESCALA : INTEIRA,
  });
  feitos.set(id, c);
  return c;
}

export const ESTADIO = campoDe('onze', 'estadio');

// Como cada modo acaba se ninguém mexer. Sem goleiro saem muitos gols: primeiro a tantos.
const PADRAO = { futsal: [0, 240], gaiola: [0, 240], golzinho: [5, 240], dupla: [7, 0], mano: [7, 0] };
export const regraDe = (modo) => ({ gols: PADRAO[modo][0], tempo: PADRAO[modo][1], moral: true });

// Como o jogo rápido acaba, e o que mais vale.
export const FINS = [
  { id: 'tempo', nome: 'Tempo', valores: [2, 3, 4, 6, 10], texto: (v) => `${v} minutos` },
  { id: 'gols', nome: 'Primeiro a', valores: [3, 5, 7, 10], texto: (v) => `${v} gols` },
];

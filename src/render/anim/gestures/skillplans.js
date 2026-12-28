// Planos dos dribles para o gerador de gestures/skill.js: só o que os dados de
// src/sim/skills.js não dizem — que pé está no chão e quando, por onde passa a perna que
// contorna a bola e os acentos do corpo de cada técnica (docs/dribles.md, seção 4).
// Os toques (instante, pé e parte do pé), o caminho da bola e o do corpo vêm
// dos dados; o lugar dos apoios, o tronco, os braços e as fintas são gerados por lá.
//
// Tudo na versão canônica (pé principal direito, 'R'); o espelho é automático.
// Tempos em segundos da ficha (o gerador estica com o tempo do jogador).
//  pisa(pé, a, b, {k, f, s, at, yaw, yaw1}): o pé fica plantado no mundo de a até b, onde
//    a força que o corpo faz nesse tempo pede (longe do quadril, do lado contrário).
//    k: quanto da abertura; f, s: ajuste (m, à frente e à direita do tronco); at: a hora
//    em que o lugar é tirado (padrão: o meio do apoio); yaw/yaw1: rumo da ponta do pé no
//    começo e no fim (o pé gira sobre a ponta nos giros).
//  junto(pé, a, b, f, s, at, {yaw, yaw1}): plantado num ponto em relação à bola no instante at.
//  ap(pé, a, b, ref, f, s, o): plantado em relação a outra coisa. ref: 'corpo' (eixos de
//    entrada), 'passo' (à frente no rumo do movimento, na faixa do pé) ou 'giro' (idem, no
//    rumo do tronco).
//  via(pé, t, ref, f, s, h): ponto de passagem do tornozelo (altura h).
//  toques: { índice: { ate, pitch, yaw } } ajustes de um toque dos dados.
//  fim: quando as pernas voltam para a corrida (padrão: o fim do drible). O plano segue um
//    passo além dele: é para lá que o pé que está no ar vai.
//  acentos: trilhas somadas ao corpo gerado ([t, valor]). drop é a descida do quadril (m).
//  depois: o mesmo, mas continua por cima da corrida quando as pernas já voltaram.
//  alt: o plano do mesmo drible quando o toque é do outro pé.
//  modo 'sobre': as pernas seguem a corrida; só o pé do toque vai à bola.
import { planosNovos } from './skillplans-novos.js';

const ap = (pe, a, b, ref, f, s, o = {}) => ({ tipo: 'apoio', pe, a, b, ref, f, s, ...o });
const pisa = (pe, a, b, o = {}) => ({ tipo: 'apoio', pe, a, b, ref: 'forca', f: 0, s: 0, ...o });
const junto = (pe, a, b, f, s, at, o = {}) => ap(pe, a, b, 'bola', f, s, { at, ...o });
const via = (pe, t, ref, f, s, h, o = {}) => ({ tipo: 'via', pe, t, ref, f, s, h, ...o });
// O quadril desce na preparação (até a), chega ao fundo na hora do gesto (b), empurra (c)
// e ainda sai baixo (T): a corrida continua dali.
const desce = (a, b, c, T, fundo = 0.12) => [[0, 0], [a, 0.6 * fundo], [b, fundo], [c, 0.8 * fundo], [T, 0.35 * fundo]];

// Perna que contorna a bola. Pedalada: de dentro para fora, o joelho alto na frente dela e
// o pé bem por fora antes de pisar largo (na câmera do jogo o círculo em volta da bola
// precisa ser visto, não só a perna subindo). Emenda: a segunda volta, mais baixa. Tesoura:
// de fora para dentro.
function contorno(pe, t0, t1, tipo) {
  const sd = pe === 'R' ? 1 : -1, dt = t1 - t0, P = {
    pedalada: [[0.18, -0.07, -0.12, 0.15], [0.45, 0.17, -0.03, 0.33], [0.76, 0.12, 0.27, 0.25]],
    emenda: [[0.2, -0.13, -0.1, 0.13], [0.5, 0.14, -0.03, 0.3], [0.78, 0.14, 0.21, 0.2]],
    tesoura: [[0.2, -0.05, 0.19, 0.12], [0.5, 0.11, 0.05, 0.28], [0.78, 0.09, -0.14, 0.16]],
  }[tipo];
  return P.map(([u, f, s, h]) => via(pe, t0 + u * dt, 'bola', f, sd * s, h));
}
// Sola na bola: braços abertos para equilibrar, enquanto ela está presa.
const abre = (a, b, v = 0.3) => [[a - 0.08, 0], [a, v], [b, 0.7 * v], [b + 0.12, 0]];

export const PLANOS = {
  // ======================= 1 estrela =======================
  // Freia no esquerdo, o direito envolve a bola e já desce aberto, do lado de fora: é ele
  // que empurra para o rumo novo.
  corte: {
    pes: [
      junto('L', 0.02, 0.215, -0.2, -0.26, 0.14, { yaw1: -0.9 }),
      pisa('R', 0.215, 0.365), pisa('L', 0.345, 0.5), pisa('R', 0.51, 0.64),
    ],
    acentos: { drop: desce(0.08, 0.2, 0.32, 0.46, 0.13), head: [[0, 0], [0.09, -0.35], [0.2, -0.25], [0.3, 0]] },
    // Com a parte de fora do esquerdo: o direito já é o pé de fora, planta uma vez só e empurra.
    alt: {
      pes: [pisa('R', 0.03, 0.255, { at: 0.17 }), pisa('L', 0.24, 0.375), pisa('R', 0.365, 0.51), pisa('L', 0.52, 0.65)],
      acentos: { drop: desce(0.08, 0.18, 0.3, 0.46, 0.13), head: [[0, 0], [0.09, -0.35], [0.2, -0.25], [0.3, 0]] },
    },
  },
  // Passo largo para o lado da finta; a perna que vendeu é a que arranca.
  finta_corpo: {
    pes: [pisa('L', 0.06, 0.285, { at: 0.22, s: -0.05 }), pisa('R', 0.29, 0.415), pisa('L', 0.4, 0.54), pisa('R', 0.53, 0.66)],
    acentos: { drop: desce(0.1, 0.2, 0.32, 0.46, 0.09), shL: [[0.05, 0], [0.16, 0.25], [0.28, 0]] },
  },
  puxada: {
    pes: [
      pisa('L', 0.05, 0.47, { at: 0.3, k: 0.8, s: -0.03, yaw: 0.05, yaw1: 2 }),
      pisa('R', 0.42, 0.56, { yaw: 2.7 }), pisa('L', 0.52, 0.665), pisa('R', 0.69, 0.82), pisa('L', 0.83, 0.96),
    ],
    acentos: { drop: desce(0.1, 0.34, 0.5, 0.76, 0.13), abd: abre(0.14, 0.36, 0.35), lean: [[0.1, 0], [0.2, 0.06], [0.36, -0.08], [0.6, 0]] },
  },
  // Freia de verdade, mola armada com a sola na bola e a cabeça alta; daí explode.
  para_arranca: {
    pes: [pisa('L', 0.05, 0.51, { at: 0.36, k: 0.3, s: -0.05 }), pisa('R', 0.51, 0.63), pisa('L', 0.655, 0.775), pisa('R', 0.765, 0.88)],
    acentos: { drop: [[0, 0], [0.1, 0.08], [0.2, 0.12], [0.3, 0.08], [0.39, 0.13], [0.5, 0.1], [0.8, 0.03]], abd: abre(0.14, 0.38, 0.3),
      nod: [[0.16, 0], [0.24, 0.25], [0.36, 0.25], [0.44, 0]], lean: [[0.34, 0], [0.42, -0.14], [0.56, -0.1], [0.8, 0]] },
  },
  // (O apoio fica por dentro do arco da bola, atrás dela: o gancho a traz para a esquerda
  // por onde ele estaria, ao lado dela.) O braço de fora sente o marcador.
  meia_volta: {
    pes: [junto('L', 0.03, 0.35, -0.24, -0.11, 0.12, { yaw1: -1.9 }), pisa('R', 0.28, 0.42), pisa('L', 0.41, 0.55), pisa('R', 0.55, 0.68)],
    acentos: { drop: desce(0.08, 0.22, 0.38, 0.54, 0.13), abA: [[0.08, 0], [0.18, -0.4], [0.34, -0.25], [0.5, 0]], shR: [[0.08, 0], [0.18, 0.4], [0.48, 0]] },
  },

  // ======================= 2 estrelas =======================
  // Tronco por cima da bola, a perna dá a volta e pisa aberta: o peso cai todo nela, para
  // um instante, e é dali que sai o empurrão.
  pedalada: {
    pes: [pisa('L', 0, 0.185, { k: 0.6, s: -0.04 }), ...contorno('R', 0.08, 0.3, 'pedalada'), pisa('R', 0.3, 0.46, { at: 0.4 }), pisa('L', 0.445, 0.585), pisa('R', 0.57, 0.7)],
    acentos: { drop: desce(0.1, 0.3, 0.42, 0.55, 0.12), lean: [[0, 0], [0.1, -0.08], [0.32, -0.06], [0.42, 0]] },
  },
  // Armação de chute de verdade (perna bem atrás e alta, braço do apoio aberto, tronco por
  // cima da bola): o corte por trás só engana se o chute convence.
  cruyff: {
    pes: [
      junto('L', 0.06, 0.4, 0.02, -0.25, 0.22, { yaw1: -1.6 }),
      via('R', 0.125, 'corpo', -0.4, 0.17, 0.38), via('R', 0.19, 'bola', 0.15, 0.06, 0.16),
      pisa('R', 0.345, 0.475), pisa('L', 0.46, 0.6), pisa('R', 0.6, 0.73),
    ],
    acentos: { drop: desce(0.12, 0.27, 0.42, 0.58, 0.12), lean: [[0.03, 0], [0.13, -0.08], [0.22, -0.14], [0.36, 0]], twist: [[0.03, 0], [0.13, -0.2], [0.24, 0.12], [0.4, 0]] },
  },
  // Base larga e baixa, quase sem virar o corpo: só a bola troca de pé.
  troca_pe: {
    pes: [pisa('L', 0, 0.175, { s: -0.04 }), pisa('R', 0.195, 0.34, { at: 0.3 }), pisa('L', 0.325, 0.46), pisa('R', 0.455, 0.58)],
    acentos: { drop: desce(0.06, 0.18, 0.3, 0.44, 0.12), abd: [[0, 0], [0.1, 0.3], [0.26, 0.2], [0.4, 0]] },
  },
  // O pé vai à bola por dentro, passa sem encostar e volta: o corpo inteiro vai com ele.
  garrincha: {
    pes: [
      pisa('L', 0.06, 0.31, { at: 0.24, s: -0.07 }), via('R', 0.1, 'bola', -0.1, 0.07, 0.1), via('R', 0.16, 'bola', -0.03, -0.21, 0.08),
      pisa('R', 0.31, 0.43), pisa('L', 0.42, 0.55), pisa('R', 0.55, 0.67),
    ],
    acentos: { drop: desce(0.1, 0.2, 0.33, 0.5, 0.1), shift: [[0.04, 0], [0.14, -0.05], [0.24, 0]], abd: [[0.02, 0], [0.14, 0.2], [0.28, 0]] },
  },
  finta_chute: {
    pes: [
      junto('L', 0.07, 0.34, -0.16, -0.26, 0.26, { yaw1: -1 }), via('R', 0.16, 'corpo', -0.42, 0.15, 0.44),
      pisa('R', 0.345, 0.485), pisa('L', 0.47, 0.61), pisa('R', 0.61, 0.74),
    ],
    acentos: { drop: desce(0.12, 0.3, 0.42, 0.58, 0.12), lean: [[0.03, 0], [0.16, -0.06], [0.27, -0.14], [0.4, 0]], shL: [[0.03, 0], [0.15, 0.5], [0.3, 0]] },
  },

  // ======================= 3 estrelas =======================
  pedalada_dupla: {
    pes: [
      pisa('L', 0, 0.185, { k: 0.6, s: -0.04 }), ...contorno('R', 0.08, 0.3, 'pedalada'), pisa('R', 0.3, 0.475, { at: 0.4 }),
      ...contorno('L', 0.35, 0.55, 'emenda'), pisa('L', 0.55, 0.705, { at: 0.65 }), pisa('R', 0.69, 0.825), pisa('L', 0.81, 0.94),
    ],
    acentos: { drop: desce(0.1, 0.32, 0.62, 0.79, 0.12), lean: [[0, 0], [0.1, -0.08], [0.56, -0.08], [0.68, 0]] },
  },
  // Volta inteira sobre a bola, baixa e de braços abertos.
  roleta: {
    pes: [
      junto('L', 0.05, 0.33, -0.2, -0.19, 0.15, { yaw: 0, yaw1: 0.9 }),
      ap('R', 0.4, 0.575, 'giro', 0.02, 0.03, { at: 0.46, yaw: 1.9, yaw1: 4.7 }),
      ap('L', 0.585, 0.72, 'giro', 0.06, 0, { at: 0.63, yaw: 5.2, yaw1: 6.4 }),
      pisa('R', 0.71, 0.85), pisa('L', 0.84, 0.98),
    ],
    acentos: { drop: desce(0.1, 0.36, 0.62, 0.84, 0.13), abd: [[0.04, 0], [0.16, 0.4], [0.5, 0.45], [0.66, 0.15], [0.8, 0]] },
  },
  caneta: {
    pes: [pisa('L', 0.02, 0.215, { s: -0.03 }), pisa('R', 0.23, 0.365, { at: 0.34 }), pisa('L', 0.355, 0.49), pisa('R', 0.49, 0.62)],
    fim: 0.37,
    acentos: { drop: desce(0.08, 0.18, 0.28, 0.4, 0.1), lean: [[0.1, 0], [0.2, -0.08], [0.4, 0]] },
  },
  rolinho: {
    pes: [pisa('L', 0, 0.16, { s: -0.04 }), pisa('R', 0.255, 0.39), pisa('L', 0.355, 0.5), pisa('R', 0.5, 0.63)],
    acentos: { drop: desce(0.07, 0.18, 0.32, 0.51, 0.11), abd: abre(0.1, 0.2, 0.3) },
  },
  // (O pé direito pisa à esquerda e à frente da bola, longe o bastante para ela rolar ao
  // lado dele, e sai logo; depois do toque o esquerdo pisa à direita dele, e as pernas se
  // descruzam na passada seguinte, não uma por cima da outra.)
  tesoura: {
    pes: [
      pisa('L', 0.07, 0.24, { k: 0.6, s: -0.04 }), via('R', 0.09, 'corpo', 0.12, 0.16, 0.13), ...contorno('R', 0.16, 0.36, 'tesoura'), junto('R', 0.36, 0.48, 0.08, -0.24, 0.36),
      ap('L', 0.5, 0.64, 'passo', 0.2, 0.1, { at: 0.5 }), pisa('R', 0.59, 0.74), pisa('L', 0.74, 0.86),
    ],
    acentos: { drop: desce(0.12, 0.34, 0.48, 0.62, 0.07), lean: [[0, 0], [0.13, -0.04], [0.34, 0.05], [0.48, 0]] },
  },
  // (Apoio bem à frente da bola: ela passa por trás do calcanhar.)
  corte_atras: {
    pes: [
      junto('L', 0.03, 0.265, 0.22, -0.2, 0.16, { yaw1: -1 }), via('R', 0.105, 'bola', -0.18, 0.14, 0.12),
      pisa('R', 0.27, 0.405), pisa('L', 0.39, 0.53), pisa('R', 0.54, 0.67),
    ],
    acentos: { drop: desce(0.1, 0.22, 0.36, 0.52, 0.13) },
  },
  puxada_v: {
    pes: [
      junto('L', 0.05, 0.43, -0.2, -0.22, 0.18, { yaw: 0, yaw1: -1 }), via('R', 0.1, 'corpo', -0.18, 0.13, 0.22),
      pisa('R', 0.42, 0.55), pisa('L', 0.53, 0.67), pisa('R', 0.68, 0.8),
    ],
    acentos: { drop: desce(0.1, 0.3, 0.46, 0.65, 0.12), abd: abre(0.18, 0.32, 0.25) },
  },

  // ======================= 4 estrelas =======================
  // Tudo num pé só: o corpo cai para a direita com a bola, para um nada, e estala para a
  // esquerda no toque de dentro. O apoio salta junto.
  elastico: {
    pes: [pisa('L', 0, 0.18, { s: -0.03 }), pisa('L', 0.225, 0.36, { s: -0.03 }), pisa('R', 0.34, 0.48), pisa('L', 0.465, 0.6), pisa('R', 0.6, 0.72)],
    acentos: { drop: desce(0.08, 0.22, 0.38, 0.54, 0.12), roll: [[0.22, 0], [0.28, -0.12], [0.4, 0]], sway: [[0.22, 0], [0.29, -0.14], [0.42, 0]], head: [[0.2, 0], [0.27, -0.4], [0.38, 0]] },
  },
  chapeu: {
    pes: [junto('L', 0.02, 0.275, -0.22, -0.2, 0.14), pisa('L', 0.32, 0.445), pisa('R', 0.38, 0.51), pisa('L', 0.53, 0.66)],
    toques: { 0: { ate: 0.21 } },
    fim: 0.4,
    // Agacha sobre a bola no puxar com a sola e joga o tronco para trás no bico que levanta.
    acentos: { lean: [[0, 0], [0.12, -0.1], [0.25, 0.12], [0.42, 0]], drop: [[0, 0], [0.12, 0.1], [0.24, 0.07], [0.42, 0]],
      abd: [[0, 0], [0.14, 0.15], [0.32, 0.4], [0.65, 0]] },
  },
  // A bola vai por um lado e o corpo sai pelo outro.
  drible_vaca: {
    pes: [pisa('L', 0, 0.17), pisa('R', 0.21, 0.34), pisa('L', 0.34, 0.46)],
    fim: 0.23,
    acentos: { drop: [[0, 0], [0.1, 0.07], [0.24, 0.04], [0.4, 0]], lean: [[0, 0], [0.16, -0.08], [0.4, 0]], roll: [[0.04, 0], [0.17, -0.12], [0.42, 0]] },
  },
  rolinho_pedalada: {
    pes: [
      pisa('L', 0, 0.16, { s: -0.04 }), pisa('R', 0.25, 0.415, { at: 0.32 }), ...contorno('L', 0.23, 0.41, 'emenda'),
      pisa('L', 0.41, 0.57, { at: 0.5 }), pisa('R', 0.56, 0.69), pisa('L', 0.69, 0.82),
    ],
    acentos: { drop: desce(0.07, 0.3, 0.5, 0.67, 0.11), abd: abre(0.1, 0.2, 0.3) },
  },

  // ======================= 5 estrelas =======================
  // Armação alta atrás e à direita, depois a perna passa por trás da de apoio, que dobra e
  // leva a bacia para o lado da bola: é o que a deixa alcançar o outro lado.
  letra: {
    pes: [
      junto('L', 0.04, 0.325, 0.07, 0.23, 0.26, { yaw1: -0.6 }), via('R', 0.13, 'corpo', -0.34, 0.2, 0.34), via('R', 0.205, 'corpo', -0.26, -0.02, 0.18),
      pisa('R', 0.345, 0.47), pisa('L', 0.455, 0.59), pisa('R', 0.59, 0.72),
    ],
    acentos: { drop: desce(0.1, 0.26, 0.38, 0.52, 0.12), shL: [[0.05, 0], [0.18, 0.5], [0.36, 0.1]], shift: [[0.1, 0], [0.24, -0.07], [0.34, -0.03], [0.46, 0]] },
  },
  elastico_invertido: {
    pes: [pisa('L', 0, 0.18, { s: -0.03 }), pisa('L', 0.225, 0.375, { at: 0.33, s: -0.03 }), pisa('R', 0.35, 0.48), pisa('L', 0.47, 0.61), pisa('R', 0.61, 0.73)],
    acentos: { drop: desce(0.08, 0.22, 0.38, 0.54, 0.12), roll: [[0.22, 0], [0.28, 0.12], [0.4, 0]], sway: [[0.22, 0], [0.29, 0.14], [0.42, 0]], head: [[0.2, 0], [0.27, 0.4], [0.38, 0]] },
  },
  chapeu_costas: {
    pes: [
      junto('L', 0, 0.05, -0.2, -0.18, 0), junto('L', 0.125, 0.37, -0.18, -0.18, 0.125),
      ap('R', 0.35, 0.54, 'corpo', 0.04, 0.16, { at: 0.35 }), ap('L', 0.5, 0.63, 'giro', 0.12, 0, { at: 0.5 }), pisa('R', 0.62, 0.75),
    ],
    fim: 0.52,
    // Curva sobre a bola no toque e abre o tronco para trás quando ela sobe rente ao peito
    // (inclinado para a frente, a bola passava por dentro do tronco).
    acentos: { lean: [[0.09, 0], [0.17, -0.06], [0.27, 0.2], [0.4, 0.1], [0.56, 0]], drop: [[0, 0], [0.1, 0.08], [0.28, 0.04], [0.42, 0.08], [0.58, 0]],
      abd: [[0, 0], [0.14, 0.15], [0.44, 0.4], [0.75, 0]] },
  },
  lambreta: {
    pes: [
      junto('L', 0, 0.2, -0.2, -0.19, 0.07), junto('L', 0.335, 0.49, 0.17, 0, 0.42),
      ap('R', 0.53, 0.69, 'corpo', 0, 0.13, { at: 0.53 }), pisa('L', 0.67, 0.8), pisa('R', 0.8, 0.93),
    ],
    // O peito do pé direito sobe a bola pela panturrilha e larga; o calcanhar
    // esquerdo, com a ponta para a frente e para baixo (yaw desfaz a meia-volta do
    // toque de calcanhar), a joga por trás das costas.
    toques: { 2: { ate: 0.45 }, 3: { yaw: Math.PI, pitch: -0.9 } },
    fim: 0.68,
    // Tronco dobrado à frente até a bola passar por cima da cabeça.
    depois: { lean: [[0.35, 0], [0.53, -0.36], [0.68, -0.5], [0.87, -0.5], [1.14, 0]], nod: [[0.58, 0], [0.84, 0.2], [1.04, 0]] },
    acentos: { drop: [[0, 0], [0.12, 0.08], [0.46, 0.08], [0.66, 0]], abd: [[0, 0], [0.14, 0.15], [0.6, 0.4], [0.95, 0]] },
  },

  // ======================= movimentos de base =======================
  conducao: { modo: 'sobre', fim: 0.3, acentos: { abd: [[0, 0.06], [0.3, 0.06]] } },
  conducao_curta: { modo: 'sobre', fim: 0.22, acentos: { drop: [[0, 0.04], [0.22, 0.04]], abd: [[0, 0.22], [0.22, 0.22]] } },
  toque_longo: { modo: 'sobre', fim: 0.98, acentos: { lean: [[0, 0], [0.1, -0.06], [0.98, -0.08]] } },
  mudanca_ritmo: { modo: 'sobre', fim: 0.5, acentos: { lean: [[0, 0], [0.15, 0.08], [0.25, 0.06], [0.35, -0.14], [0.5, -0.06]], nod: [[0.05, 0], [0.15, 0.2], [0.3, 0]] } },
  parada: {
    pes: [junto('L', 0.03, 0.5, -0.24, -0.18, 0.1), junto('R', 0.3, 0.6, -0.08, 0.2, 0.3)],
    toques: { 0: { ate: 0.24 } },
    acentos: { drop: [[0, 0], [0.1, 0.07], [0.22, 0.06], [0.36, 0]], abd: abre(0.12, 0.26, 0.25) },
  },
  protecao: {
    pes: [junto('L', 0.03, 0.62, -0.12, -0.4, 0.2)],
    acentos: { drop: [[0, 0], [0.12, 0.08], [0.6, 0.08]], abA: [[0.05, 0], [0.2, 0.4], [0.6, 0.4]], shL: [[0.05, 0], [0.2, 0.3], [0.6, 0.3]], head: [[0.1, 0], [0.25, -0.6], [0.6, -0.6]] },
  },
  arrasto: { modo: 'sobre', fim: 0.3, acentos: { drop: [[0, 0], [0.08, 0.04], [0.25, 0.04], [0.3, 0]] } },
  // Os de src/sim/skills-novos.js.
  ...planosNovos({ ap, pisa, junto, via, desce, contorno, abre }),
};

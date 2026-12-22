// Planos dos dribles para o gerador de gestures/skill.js: só o que os dados de
// src/sim/skills.js não dizem — onde cada pé pisa, por onde passa a perna que
// contorna a bola e os acentos do corpo de cada técnica (docs/dribles.md, seção 4).
// Os toques (instante, pé e parte do pé), o caminho da bola e o do corpo vêm
// dos dados; o tronco, os braços e as fintas são gerados por lá.
//
// Tudo na versão canônica (pé principal direito, 'R'); o espelho é automático.
// Tempos em segundos dos dados (o gerador estica com o tempo do jogador).
//  apoio(pé, a, b, ref, f, s, {at, yaw, yaw1}): o pé fica plantado no mundo de a
//    até b. ref: 'bola' (em relação à bola no instante at), 'corpo' (em relação
//    ao corpo, eixos de entrada), 'passo' (à frente no rumo do movimento, o pé
//    na sua faixa) ou 'giro' (idem, no rumo do tronco). yaw/yaw1: rumo da ponta
//    do pé no começo e no fim do apoio (o pé gira sobre a ponta nos giros).
//  via(pé, t, ref, f, s, h): ponto de passagem do tornozelo (altura h).
//  toques: { índice: { ate, pitch, yaw } } ajustes de um toque dos dados.
//  fim: quando o drible devolve as pernas à corrida (em fase com o último apoio).
//  acentos: trilhas somadas ao corpo gerado ([t, valor], tempo canônico).
//  depois: o mesmo, mas continua por cima da corrida quando as pernas já voltaram.
//  modo 'sobre': as pernas seguem a corrida; só o pé do toque vai à bola.
//
// Famílias (cada uma é um gerador com poucos parâmetros):
//  corte · fintaCorpo · pedalada (pedalada/tesoura) · sola (puxadas, parada,
//  proteção) · giro (roleta) · elastico · atras (toque por trás da perna de
//  apoio) · chapeu (bola no ar) · toqueCorre (caneta, vaca) · conducao (base).

const ap = (pe, a, b, ref, f, s, o = {}) => ({ tipo: 'apoio', pe, a, b, ref, f, s, ...o });
const via = (pe, t, ref, f, s, h, o = {}) => ({ tipo: 'via', pe, t, ref, f, s, h, ...o });

// ---- famílias ----
// Corte com a parte de dentro (ou de fora, na variante): apoio ao lado da bola,
// o pé envolve a bola e pousa já no rumo novo; o apoio gira sobre a ponta e sai.
function corte({ tq, apoio = [-0.04, -0.24], antes = 0.04, depois = 0.1, giroApoio = -0.9, passo1 = 0.1, passo2 = 0.14, fim, vias = [], drop = 0.05, acentos = {}, toques }) {
  const tL = tq - antes;
  return {
    toques,
    pes: [
      ap('L', tL, tq + depois, 'bola', apoio[0], apoio[1], { at: tq, yaw1: giroApoio }),
      ...vias,
      ap('R', tq + depois - 0.005, tq + depois + 0.14, 'passo', passo1, 0, { at: tq + depois }),
      ap('L', fim, fim + 0.16, 'passo', passo2, 0, { at: fim }),
    ],
    fim,
    acentos: { drop: [[0, 0], [tL, drop * 0.8], [tq + 0.03, drop], [fim, drop * 0.4], [fim + 0.06, 0]], ...acentos },
  };
}
// Finta de corpo: passo largo para o lado da finta, a perna da finta empurra o
// chão para o outro lado e o pé leva a bola com a parte de fora.
function fintaCorpo({ tq, passoFinta = 0.1, largo = -0.12, vias = [], fim, acentos = {} }) {
  return {
    pes: [
      ap('L', 0.04, tq + 0.05, 'passo', passoFinta, largo, { at: 0.04 }),
      ...vias,
      ap('R', tq + 0.08, tq + 0.2, 'passo', 0.13, 0, { at: tq + 0.08 }),
      ap('L', fim, fim + 0.16, 'passo', 0.16, 0, { at: fim }),
    ],
    fim,
    acentos: { drop: [[0, 0], [0.08, 0.03], [tq, 0.035], [fim, 0.01], [fim + 0.08, 0]], lean: [[tq, 0], [tq + 0.08, -0.08], [fim + 0.06, -0.04]], ...acentos },
  };
}
// Perna que contorna a bola (pedalada: de dentro para fora; tesoura: de fora
// para dentro, pela frente). Pé baixo, poucos centímetros acima da bola.
function contorno(pe, t0, t1, tipo) {
  const sd = pe === 'R' ? 1 : -1, dt = t1 - t0;
  if (tipo === 'tesoura') {
    return [via(pe, t0 + 0.2 * dt, 'bola', -0.05, sd * 0.19, 0.12), via(pe, t0 + 0.5 * dt, 'bola', 0.15, sd * 0.05, 0.27), via(pe, t0 + 0.78 * dt, 'bola', 0.14, -sd * 0.13, 0.16)];
  }
  // (Arco mais à frente e mais aberto para fora: na câmera do jogo o círculo
  // da perna em volta da bola precisa ser visto, não só a perna subindo.)
  // Joelho alto na frente da bola e o pé bem por fora antes de pousar largo.
  // (A segunda volta da dupla vem emendada na primeira: arco mais baixo.)
  if (tipo === 'emenda') {
    return [via(pe, t0 + 0.2 * dt, 'bola', -0.13, -sd * 0.1, 0.13), via(pe, t0 + 0.5 * dt, 'bola', 0.14, -sd * 0.03, 0.3), via(pe, t0 + 0.78 * dt, 'bola', 0.14, sd * 0.21, 0.2)];
  }
  return [via(pe, t0 + 0.18 * dt, 'bola', -0.07, -sd * 0.12, 0.15), via(pe, t0 + 0.45 * dt, 'bola', 0.17, -sd * 0.03, 0.33), via(pe, t0 + 0.76 * dt, 'bola', 0.12, sd * 0.27, 0.25)];
}
// Venda da pedalada (canônico: para o lado da perna que contorna, +1 = direita):
// o quadril vai junto com a perna, o ombro desse lado cai e o peso pousa na perna
// de fora; a cabeça acompanha. Soma com a finta da ficha.
function vendaPedalada(t0, t1, fim, lado = 1) {
  return {
    shift: [[t0, 0], [t1 - 0.02, 0.07 * lado], [t1 + 0.05, 0.06 * lado], [fim, 0.01 * lado], [fim + 0.08, 0]],
    roll: [[t0, 0], [t1 - 0.02, 0.16 * lado], [t1 + 0.05, 0.12 * lado], [fim + 0.06, 0]],
    sway: [[t0, 0], [t1, 0.1 * lado], [fim + 0.06, 0]],
    head: [[t0, 0], [t1 - 0.04, 0.3 * lado], [fim, 0]],
  };
}
function pedalada({ tPed = 0.08, dPed = 0.2, tipo = 'pedalada', pousa, fica = 0.08, fim, extra = [], acentos = {} }) {
  const t1 = tPed + dPed;
  return {
    pes: [
      ap('L', 0.02, t1 - 0.03, 'bola', -0.12, -0.2, { at: 0.06 }),
      ...contorno('R', tPed, t1, tipo),
      ap('R', t1 - 0.03, t1 + fica, 'bola', pousa[0], pousa[1], { at: t1 - 0.03 }),
      ...extra,
    ],
    fim,
    acentos: { lean: [[0, 0], [tPed, -0.08], [t1, -0.08], [fim + 0.05, -0.04]], drop: [[0, 0], [tPed, 0.03], [t1, 0.045], [fim + 0.05, 0]],
      ...(tipo === 'pedalada' ? vendaPedalada(tPed, t1, fim) : {}), ...acentos },
  };
}
// Sola em cima da bola: apoio atrás e ao lado dela, joelho de apoio dobrado,
// tronco recua (a freada sai da cinemática), braços abertos.
function sola({ pes, fim, drop = 0.045, abd = 0.22, acentos = {}, toques, agacha = false }) {
  return { pes, fim, toques, agacha, acentos: { drop: [[0, 0], [0.1, drop * 0.8], [Math.max(0.12, fim - 0.12), drop], [fim + 0.06, 0]], abd: [[0, 0], [0.1, abd], [fim, abd * 0.6], [fim + 0.1, 0]], ...acentos } };
}
// Bola no ar: pulinho no apoio, braços sobem; depois corre olhando a bola.
function chapeu({ pes, fim, acentos = {}, toques, depois }) {
  return { pes, fim, toques, depois, acentos: { abd: [[0, 0], [0.12, 0.15], [fim - 0.08, 0.4], [fim + 0.25, 0]], ...acentos } };
}

export const PLANOS = {
  // ======================= 1 estrela =======================
  // (Apoio atrás da bola: ela cruza pela frente do pé.)
  corte: corte({ tq: 0.10, apoio: [-0.2, -0.24], antes: 0.04, depois: 0.1, giroApoio: -1.0, passo1: 0.08, fim: 0.29, drop: 0.06 }),
  finta_corpo: fintaCorpo({ tq: 0.18, fim: 0.37 }),
  puxada: sola({
    pes: [
      ap('L', 0.05, 0.36, 'bola', -0.22, -0.2, { at: 0.1, yaw: 0.1, yaw1: 1.8 }),
      ap('R', 0.32, 0.40, 'corpo', -0.06, 0.16, { at: 0.32, yaw: 2.5 }),
      ap('L', 0.45, 0.6, 'passo', 0.1, 0, { at: 0.45 }),
      ap('R', 0.54, 0.7, 'passo', 0.14, 0, { at: 0.54 }),
    ],
    fim: 0.54, drop: 0.05,
  }),
  para_arranca: sola({
    pes: [
      ap('L', 0.05, 0.47, 'bola', -0.24, -0.18, { at: 0.1 }),
      ap('R', 0.52, 0.66, 'passo', 0.16, 0, { at: 0.52 }),
      ap('L', 0.58, 0.74, 'passo', 0.2, 0, { at: 0.58 }),
    ],
    fim: 0.58, drop: 0.045,
    acentos: { nod: [[0.14, 0], [0.2, 0.22], [0.42, 0.22], [0.5, 0]] },
  }),
  // (O apoio fica por dentro do arco da bola, atrás dela: o gancho a traz para a
  // esquerda por onde o pé de apoio estaria, ao lado dela.)
  meia_volta: corte({ tq: 0.10, apoio: [-0.24, -0.11], antes: 0.06, depois: 0.14, giroApoio: -1.9, passo1: 0.06, passo2: 0.12, fim: 0.36, drop: 0.05,
    acentos: { abA: [[0.08, 0], [0.16, -0.35], [0.3, -0.2], [0.42, 0]], shR: [[0.08, 0], [0.16, 0.3], [0.42, 0]] } }),

  // ======================= 2 estrelas =======================
  pedalada: pedalada({ pousa: [0, 0.32], fim: 0.36, extra: [ap('L', 0.36, 0.5, 'passo', 0.14, 0, { at: 0.36 })] }),
  cruyff: corte({ tq: 0.16, apoio: [0.04, -0.24], antes: 0.09, depois: 0.11, giroApoio: -1.6, passo1: 0.06, fim: 0.38, drop: 0.04,
    // Armação de chute de verdade (perna bem atrás e alta, braço do apoio abre,
    // tronco por cima da bola): o corte por trás só engana se o chute convence.
    vias: [via('R', 0.09, 'corpo', -0.36, 0.17, 0.34), via('R', 0.14, 'bola', 0.15, 0.06, 0.14)],
    acentos: { abA: [[0.03, 0], [0.1, 0.4], [0.18, 0.2], [0.34, 0]], lean: [[0.03, 0], [0.1, -0.08], [0.16, -0.12], [0.3, 0]],
      twist: [[0.03, 0], [0.1, 0.18], [0.17, -0.1], [0.34, 0]] } }),
  troca_pe: {
    pes: [
      ap('L', 0.0, 0.13, 'passo', 0.06, -0.06, { at: 0.0 }),
      ap('R', 0.13, 0.24, 'passo', 0.06, 0.03, { at: 0.13 }),
      ap('L', 0.26, 0.4, 'passo', 0.14, 0, { at: 0.26 }),
    ],
    fim: 0.27,
    acentos: { drop: [[0, 0], [0.06, 0.04], [0.24, 0.04], [0.32, 0]], abd: [[0, 0], [0.08, 0.2], [0.32, 0]] },
  },
  garrincha: fintaCorpo({ tq: 0.16, passoFinta: 0.08, largo: -0.12, fim: 0.35,
    vias: [via('R', 0.08, 'bola', -0.1, 0.07, 0.1), via('R', 0.12, 'bola', -0.03, -0.21, 0.08)] }),
  finta_chute: corte({ tq: 0.20, apoio: [-0.2, -0.24], antes: 0.1, depois: 0.08, giroApoio: -1.0, passo1: 0.08, fim: 0.39, drop: 0.04,
    vias: [via('R', 0.13, 'corpo', -0.3, 0.13, 0.36)] }),

  // ======================= 3 estrelas =======================
  pedalada_dupla: pedalada({ pousa: [-0.02, 0.27], fim: 0.56,
    extra: [...contorno('L', 0.28, 0.46, 'emenda'), ap('L', 0.53, 0.68, 'passo', 0.12, 0, { at: 0.53 }), ap('R', 0.59, 0.74, 'passo', 0.14, 0, { at: 0.59 })],
    acentos: { lean: [[0, 0], [0.08, -0.08], [0.5, -0.08], [0.62, -0.04]], drop: [[0, 0], [0.08, 0.03], [0.48, 0.035], [0.62, 0]] } }),
  roleta: sola({
    pes: [
      ap('L', 0.04, 0.27, 'bola', -0.2, -0.17, { at: 0.1, yaw: 0, yaw1: 0.6 }),
      ap('R', 0.27, 0.42, 'giro', 0.0, 0.02, { at: 0.27, yaw: 1.6, yaw1: 3.4 }),
      ap('L', 0.40, 0.56, 'giro', 0.04, 0, { at: 0.40, yaw: 3.6, yaw1: 5.6 }),
      ap('R', 0.52, 0.66, 'passo', 0.12, 0, { at: 0.52 }),
    ],
    fim: 0.52, drop: 0.07, abd: 0.4, agacha: true,
  }),
  caneta: {
    pes: [ap('L', 0.03, 0.17, 'bola', -0.06, -0.22, { at: 0.1 }), ap('R', 0.2, 0.32, 'passo', 0.14, 0, { at: 0.2 })],
    fim: 0.21,
    acentos: { drop: [[0, 0], [0.08, 0.03], [0.22, 0]], lean: [[0.1, 0], [0.2, -0.08], [0.4, 0]] },
  },
  rolinho: sola({
    pes: [
      ap('L', 0.0, 0.08, 'bola', -0.12, -0.24, { at: 0.03 }),
      ap('R', 0.155, 0.28, 'bola', -0.02, 0.18, { at: 0.155 }),
      ap('L', 0.23, 0.36, 'passo', 0.12, 0, { at: 0.23 }),
      ap('R', 0.34, 0.48, 'passo', 0.14, 0, { at: 0.34 }),
    ],
    fim: 0.34, drop: 0.03, abd: 0.25,
    acentos: { lean: [[0, 0], [0.05, 0.05], [0.16, 0.04], [0.26, -0.05], [0.38, -0.05]] },
  }),
  // (O pé direito pousa à esquerda e à frente da bola, longe o bastante para ela
  // rolar ao lado dele, e sai logo: a perna esquerda passa atrás dela até o toque.)
  // Depois do toque o esquerdo pisa à direita do direito (as pernas descruzam
  // na passada seguinte, não por cima uma da outra).
  tesoura: pedalada({ tipo: 'tesoura', pousa: [0.16, -0.22], fica: 0.05, fim: 0.44,
    extra: [ap('L', 0.36, 0.5, 'passo', 0.16, 0.14, { at: 0.36 }), ap('R', 0.44, 0.58, 'passo', 0.14, -0.03, { at: 0.44 })] }),
  // (Apoio bem à frente da bola: ela passa por trás do calcanhar.)
  corte_atras: corte({ tq: 0.12, apoio: [0.25, -0.2], antes: 0.05, depois: 0.1, giroApoio: -1.2, passo1: 0.06, fim: 0.33, drop: 0.04,
    vias: [via('R', 0.09, 'bola', -0.16, 0.14, 0.1)] }),
  puxada_v: sola({
    pes: [
      ap('L', 0.03, 0.34, 'bola', -0.2, -0.2, { at: 0.08, yaw: 0, yaw1: -1.0 }),
      via('R', 0.08, 'corpo', -0.12, 0.13, 0.16),
      ap('R', 0.33, 0.45, 'passo', 0.06, 0, { at: 0.33 }),
      ap('L', 0.43, 0.58, 'passo', 0.14, 0, { at: 0.43 }),
    ],
    fim: 0.43, drop: 0.04,
  }),

  // ======================= 4 estrelas =======================
  elastico: {
    pes: [
      ap('L', 0.0, 0.15, 'bola', -0.12, -0.26, { at: 0.04 }),
      via('R', 0.12, 'bola', 0.15, 0.04, 0.1),
      ap('L', 0.21, 0.34, 'passo', 0.08, -0.05, { at: 0.21 }),
      ap('R', 0.29, 0.42, 'passo', 0.14, 0, { at: 0.29 }),
    ],
    fim: 0.29,
    // Venda grande para a direita com a parte de fora (bacia, ombro e cabeça vão
    // junto) e a virada de uma vez para a esquerda no toque de dentro: é o "estalo"
    // que se lê na câmera do jogo. (Adiantado: a finta dos dados já leva o corpo
    // para a direita até 0,22 s e o tronco chega atrasado pela mola.)
    acentos: { drop: [[0, 0], [0.06, 0.04], [0.2, 0.045], [0.38, 0]],
      shift: [[0, 0], [0.06, 0.03], [0.11, -0.04], [0.16, -0.1], [0.26, -0.05], [0.4, 0]],
      roll: [[0, 0], [0.06, 0.24], [0.11, -0.05], [0.16, -0.42], [0.24, -0.25], [0.36, -0.08], [0.44, 0]],
      twist: [[0.02, 0], [0.07, 0.2], [0.12, 0], [0.16, -0.35], [0.3, -0.12], [0.42, 0]],
      head: [[0.02, 0], [0.07, 0.3], [0.12, 0], [0.16, -0.45], [0.36, 0]] },
  },
  chapeu: chapeu({
    pes: [
      ap('L', 0.0, 0.20, 'bola', -0.2, -0.19, { at: 0.06 }),
      via('R', 0.18, 'bola', -0.24, 0.0, 0.08),
      ap('L', 0.26, 0.38, 'passo', 0.06, 0, { at: 0.26 }),
      ap('R', 0.32, 0.44, 'passo', 0.14, 0, { at: 0.32 }),
    ],
    toques: { 0: { ate: 0.175 } },
    fim: 0.33,
    // Agacha sobre a bola no puxar com a sola e joga o tronco para trás no bico
    // que levanta (antes o tronco ficava duro, de pé).
    acentos: { lean: [[0, 0], [0.1, -0.1], [0.2, 0.1], [0.34, 0]], drop: [[0, 0], [0.1, 0.04], [0.2, 0.025], [0.34, 0]] },
  }),
  drible_vaca: {
    pes: [ap('L', -0.02, 0.10, 'bola', -0.1, -0.22, { at: 0.05 }), ap('R', 0.16, 0.27, 'passo', 0.16, 0, { at: 0.16 })],
    fim: 0.17,
    // A bola vai pela direita e o corpo sai pela esquerda: tronco inclinado e
    // girado para o lado da corrida (antes ia reto e duro, só a bola mudava de lado).
    acentos: { lean: [[0, 0], [0.14, -0.12], [0.4, 0]], roll: [[0, 0], [0.06, 0.08], [0.17, -0.25], [0.42, 0]],
      shift: [[0, 0], [0.16, -0.06], [0.4, 0]], twist: [[0.04, 0], [0.14, -0.2], [0.4, 0]] },
  },
  rolinho_pedalada: sola({
    pes: [
      ap('L', 0.0, 0.08, 'bola', -0.12, -0.24, { at: 0.03 }),
      ap('R', 0.155, 0.33, 'bola', -0.02, 0.18, { at: 0.155 }),
      via('L', 0.21, 'bola', -0.13, 0.1, 0.12), via('L', 0.26, 'bola', 0.1, 0.04, 0.3), via('L', 0.31, 'bola', 0.08, -0.17, 0.18),
      ap('L', 0.34, 0.46, 'bola', -0.02, -0.26, { at: 0.34 }),
      ap('R', 0.44, 0.58, 'passo', 0.14, 0, { at: 0.44 }),
    ],
    fim: 0.44, drop: 0.03, abd: 0.25,
  }),

  // ======================= 5 estrelas =======================
  letra: corte({ tq: 0.20, apoio: [0.07, 0.23], antes: 0.12, depois: 0.07, giroApoio: -0.6, passo1: 0.1, fim: 0.36, drop: 0.065,
    // Armação alta atrás e à direita, depois a perna passa por trás da de apoio (a "letra").
    vias: [via('R', 0.10, 'corpo', -0.3, 0.2, 0.3), via('R', 0.155, 'corpo', -0.24, -0.02, 0.17)],
    // Joelho de apoio dobrado (drop) e bacia indo para o lado da bola: a perna que
    // passa por trás alcança a bola do outro lado do apoio.
    acentos: { abA: [[0.05, 0], [0.14, 0.45], [0.25, 0.3], [0.38, 0]], shL: [[0.05, 0], [0.14, 0.5], [0.3, 0.1]],
      shift: [[0.08, 0], [0.17, -0.07], [0.26, -0.03], [0.38, 0]] } }),
  elastico_invertido: {
    pes: [
      ap('L', 0.0, 0.20, 'bola', -0.14, -0.3, { at: 0.04 }),
      via('R', 0.12, 'bola', 0.02, 0.0, 0.33),
      ap('R', 0.23, 0.36, 'passo', 0.08, 0, { at: 0.23 }),
      ap('L', 0.30, 0.44, 'passo', 0.14, 0, { at: 0.30 }),
    ],
    fim: 0.30,
    // O elástico espelhado: vende para a esquerda no toque de dentro e o tronco
    // vira para a direita no de fora (antes o corpo ficava parado, só o pé ia e vinha).
    acentos: { drop: [[0, 0], [0.06, 0.035], [0.2, 0.035], [0.38, 0]],
      shift: [[0, 0], [0.07, -0.06], [0.11, -0.02], [0.17, 0.1], [0.27, 0.05], [0.4, 0]],
      roll: [[0, 0], [0.07, -0.28], [0.11, -0.05], [0.17, 0.42], [0.25, 0.24], [0.37, 0.07], [0.45, 0]],
      twist: [[0.02, 0], [0.08, -0.24], [0.12, -0.05], [0.17, 0.35], [0.31, 0.12], [0.42, 0]],
      head: [[0.02, 0], [0.07, -0.25], [0.12, 0], [0.16, 0.35], [0.36, 0]] },
  },
  chapeu_costas: chapeu({
    pes: [
      ap('L', 0.0, 0.05, 'bola', -0.2, -0.18, { at: 0.0 }),
      ap('L', 0.11, 0.32, 'bola', -0.18, -0.18, { at: 0.11 }),
      ap('R', 0.30, 0.48, 'corpo', 0.04, 0.16, { at: 0.30 }),
      // (Acaba quando a corrida assume: mais longo, ela pegava o pé no chão e o arrastava.)
      ap('L', 0.44, 0.555, 'giro', 0.12, 0, { at: 0.44 }),
    ],
    fim: 0.45,
    // Curva sobre a bola no toque e abre o tronco para trás quando ela sobe rente
    // ao peito (inclinado para a frente, a bola passava por dentro do tronco).
    acentos: { lean: [[0.08, 0], [0.15, -0.08], [0.24, 0.12], [0.36, 0.05], [0.5, 0]] },
  }),
  lambreta: chapeu({
    pes: [
      ap('L', 0.0, 0.17, 'bola', -0.2, -0.19, { at: 0.06 }),
      ap('L', 0.29, 0.42, 'bola', 0.17, 0.0, { at: 0.36 }),
      ap('R', 0.46, 0.60, 'corpo', 0.0, 0.13, { at: 0.46 }),
      // (Apoio curto, que acaba quando a corrida assume: mais longo, ela pegava o
      // pé ainda no chão e o arrastava.)
      ap('L', 0.58, 0.68, 'passo', 0.2, 0, { at: 0.58 }),
    ],
    // O peito do pé direito sobe a bola pela panturrilha e larga; o calcanhar
    // esquerdo, com a ponta para a frente e para baixo (yaw desfaz a meia-volta do
    // toque de calcanhar), a joga por trás das costas.
    toques: { 2: { ate: 0.39 }, 3: { yaw: Math.PI, pitch: -0.9 } },
    fim: 0.58,
    // Tronco dobrado à frente até a bola passar por cima da cabeça.
    depois: { lean: [[0.3, 0], [0.46, -0.36], [0.6, -0.5], [0.78, -0.5], [1.05, 0]], nod: [[0.5, 0], [0.75, 0.2], [0.95, 0]] },
    acentos: { drop: [[0, 0], [0.2, 0.04], [0.42, 0.04], [0.56, 0]] },
  }),

  // ======================= movimentos de base =======================
  conducao: { modo: 'sobre', fim: 0.3, acentos: { abd: [[0, 0.06], [0.3, 0.06]] } },
  conducao_curta: { modo: 'sobre', fim: 0.22, agacha: true, acentos: { drop: [[0, 0.04], [0.22, 0.04]], abd: [[0, 0.22], [0.22, 0.22]] } },
  toque_longo: { modo: 'sobre', fim: 0.98, acentos: { lean: [[0, 0], [0.1, -0.06], [0.98, -0.08]] } },
  mudanca_ritmo: { modo: 'sobre', fim: 0.5, acentos: { lean: [[0, 0], [0.15, 0.08], [0.25, 0.06], [0.35, -0.14], [0.5, -0.06]], nod: [[0.05, 0], [0.15, 0.2], [0.3, 0]] } },
  parada: sola({
    pes: [ap('L', 0.03, 0.5, 'bola', -0.24, -0.18, { at: 0.1 }), ap('R', 0.3, 0.6, 'bola', -0.08, 0.2, { at: 0.3 })],
    toques: { 0: { ate: 0.24 } },
    fim: 0.3, drop: 0.035,
  }),
  protecao: sola({
    pes: [ap('L', 0.03, 0.62, 'bola', -0.12, -0.4, { at: 0.2 })],
    fim: 0.6, drop: 0.06,
    acentos: { abA: [[0.05, 0], [0.2, 0.4], [0.6, 0.4]], shL: [[0.05, 0], [0.2, 0.3], [0.6, 0.3]], head: [[0.1, 0], [0.25, -0.6], [0.6, -0.6]] },
  }),
  arrasto: { modo: 'sobre', fim: 0.3, acentos: { drop: [[0, 0], [0.08, 0.04], [0.25, 0.04], [0.3, 0]] } },
};

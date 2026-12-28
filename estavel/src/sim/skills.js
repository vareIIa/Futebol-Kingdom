// Catálogo de dribles como dados, mais funções puras para usá-lo.
// Não depende de three.js nem da partida: é a especificação executável de
// docs/dribles.md, lida pela simulação (carry.js) e pela animação (gestures/skill.js).
//
// CONVENÇÕES
// - Unidades: metros, segundos, radianos.
// - Referencial de entrada: origem no corpo (o ponto do chão sob a bacia), que
//   anda junto com o jogador; eixos FIXOS no rumo em que ele estava quando o
//   drible começou. f = à frente, s = ao lado (positivo = direita, como em
//   carry.js), h = altura do centro da bola (0,11 = bola no chão).
//   Eixos fixos (e não girando com o corpo) porque nos giros a bola fica quase
//   parada enquanto o corpo dá a volta: assim o caminho fica simples de ler.
// - Todo drible é escrito na versão canônica, com o pé DIREITO como pé
//   principal. O outro lado é o espelho (s, rumo, giro e lado da finta trocam
//   de sinal; pé direito vira esquerdo).
// - Cada fase tem pontos [u, f, s, h], com u de 0 a 1 dentro da fase. A bola vai
//   em linha reta entre pontos (velocidade constante por trecho, que é o que a
//   bola faz entre dois toques); nas fases "arco" a altura segue a gravidade.
// - Todo drible começa com a bola no ponto de condução (0,35 m à frente) e
//   termina com ela a ~0,4 m do corpo no rumo de saída: assim emenda na
//   condução (carryBall) sem salto.
// - A simulação nunca põe a bola nesses pontos: em cada toque ela a manda, só por
//   velocidade, para onde o próximo toque vai ser (carry.js, skillBate).

import { Math } from '../core/mat.js';
import { PLAYER, SIM_DT } from '../config.js';
import { avanca, gira } from './motion.js';

export const G = 9.81;
export const BOLA_CHAO = 0.11;
export const PONTO_CONDUCAO = [0.35, 0, BOLA_CHAO];
export const ALCANCE_PERNA = 0.9; // bola mais longe que isso do corpo: o pé não chega

// Partes do pé (e do corpo) que tocam a bola.
export const PARTES = ['dentro', 'fora', 'sola', 'peito', 'bico', 'calcanhar'];

// Vocabulário dos comandos (detalhe em docs/dribles.md, "Comandos").
//  gesto: toque (um empurrão do analógico direito) · duplo (dois empurrões na
//         mesma direção) · segurar (empurra e mantém) · meiaLua (começa numa
//         direção e varre 180° pelo lado) · botao (comando que já existe)
//  dir:   em relação ao corpo: frente, diagFrente, lado, diagTras, tras;
//         ladoForte/ladoFraco = lado do pé bom / do pé ruim do jogador
//  mod:   null, LT (condução curta), RB, LB, chute (chute carregando)
export const GESTOS = ['toque', 'duplo', 'segurar', 'meiaLua', 'botao'];
export const DIRECOES = ['frente', 'diagFrente', 'lado', 'diagTras', 'tras', 'ladoForte', 'ladoFraco'];
export const MODS = [null, 'LT', 'RB', 'LB', 'chute'];

// Ponto de saída: r metros no rumo pedido (helper só para ler os dados).
const PI = Math.PI;

// ---------------------------------------------------------------------------
// DRIBLES
// ---------------------------------------------------------------------------
// Campos de cada drible:
//  id, nome, estrelas (1..5), serve (situação que resolve), contra (marcação)
//  comando {gesto, dir, mod}; compostos têm prefixo (drible cujo começo é igual)
//    e decisao (até quando o gesto pode virar o composto, em s)
//  vRef (velocidade de entrada para a qual os números foram escritos),
//  entrada [mín, máx] m/s, saida {rumo, vel}
//  fases: [{ nome, dur, bola: [[u,f,s,h]...], toques: [{u, pe, parte, dur?}],
//           corpo: {v, rumo, giro} o que o corpo PEDE durante a fase (ele chega lá
//             com a força que tem: andaNoDrible), pose: texto,
//           livre? (bola fora do alcance, não conduzida), arco? (bola no ar),
//           segura? {min, max} (fase dura enquanto o analógico está segurado) }]
//  protegido / vulneravel: janelas em s (bote nessas horas: passa / ganha mais)
//  fintas: [{ tipo, lado, t, janela, forca }] o que engana o defensor da IA
//  contraBote: o drible ganha de quem já se jogou no bote (corte, giro)
//  pePrincipal: pé do toque que decide a saída, na versão canônica (padrão 'R');
//    é ele que a resolução tenta pôr no pé bom
//  alt: toques usados quando a versão espelhada cairia no pé ruim
//  emendas: [{ para, janela }] dribles que podem sair em seguida
//  reserva: o que sai se o jogador tem 2+ estrelas a menos que o drible
//  ia: { quando, dist, vel, peso, gol? } quando a IA escolhe este drible
//  erro: { bola: [f, s], txt } onde a bola para quando o drible sai errado

export const SKILLS = {
  // ======================= 1 ESTRELA =======================
  corte: {
    id: 'corte', nome: 'Corte', estrelas: 1,
    serve: 'Mudar de direção seco quando o marcador vem de frente ou já se jogou no bote.',
    contra: 'Marcador de frente que avança ou dá o bote; ruim contra quem espera cercando de longe.',
    comando: { gesto: 'toque', dir: 'lado', mod: null },
    vRef: 5.5, entrada: [2, 8.3], saida: { rumo: -1.3, vel: 6.4 },
    fases: [
      { nome: 'freio', dur: 0.14,
        bola: [[0, 0.35, 0, 0.11], [1, 0.40, 0.02, 0.11]],
        corpo: { v: 4.3, rumo: 0.1, giro: 0.12 },
        pose: 'Passada de freio mais longa, joelhos dobram e a bacia baixa uns 6 cm; tronco recua um pouco; cabeça e olhos já viram para o lado da saída; braço de fora da curva começa a cruzar.' },
      { nome: 'toque', dur: 0.13,
        bola: [[0, 0.40, 0.02, 0.11], [1, 0.26, -0.22, 0.11]],
        toques: [{ u: 0, pe: 'R', parte: 'dentro' }],
        corpo: { v: 3.4, rumo: -0.9, giro: -0.9 },
        pose: 'Apoio no pé esquerdo, plantado à esquerda e à frente da bola; a parte de dentro do pé direito envolve a bola e a leva cruzando à frente do corpo; ombros giram antes da bacia; tronco deita para dentro da curva.' },
      { nome: 'saida', dur: 0.19,
        bola: [[0, 0.26, -0.22, 0.11], [1, 0.11, -0.39, 0.11]],
        corpo: { v: 6.4, rumo: -1.3, giro: -1.3 },
        pose: 'O pé direito desce já empurrando o chão para o lado novo; bacia alinha com o rumo; tronco inclinado à frente na arrancada; braços em 90° alternando forte.' },
    ],
    alt: [{ fase: 1, u: 0, pe: 'L', parte: 'fora' }],
    protegido: [[0.11, 0.30]], vulneravel: [[0, 0.09], [0.36, 0.46]],
    fintas: [], contraBote: true,
    emendas: [{ para: 'corte', janela: [0.34, 0.60] }, { para: 'pedalada', janela: [0.34, 0.60] },
      { para: 'finta_corpo', janela: [0.34, 0.60] }, { para: 'elastico', janela: [0.34, 0.60] }, { para: 'puxada', janela: [0.34, 0.60] }],
    reserva: null,
    ia: { quando: ['frente', 'colado', 'vindo'], dist: [0.8, 3], vel: [2, 9], peso: 0.8 },
    erro: { bola: [0.2, -1.4], txt: 'Toque forte demais: a bola corre 1,4 m para o lado e fica longe do pé.' },
  },

  finta_corpo: {
    id: 'finta_corpo', nome: 'Finta de corpo', estrelas: 1,
    serve: 'Ganhar meio metro em velocidade sem tocar na bola: o corpo vende um lado e a bola sai pelo outro.',
    contra: 'Marcador de frente a 1,5–4 m, recuando ou parado; inútil contra quem já está colado.',
    comando: { gesto: 'toque', dir: 'diagFrente', mod: null },
    vRef: 5.5, entrada: [3, 8.3], saida: { rumo: 0.75, vel: 7 },
    fases: [
      { nome: 'ginga', dur: 0.20,
        bola: [[0, 0.35, 0, 0.11], [1, 0.42, 0.10, 0.11]],
        corpo: { v: 4.3, rumo: -0.3, giro: -0.22 },
        pose: 'Passo largo do pé esquerdo para a esquerda; ombro esquerdo cai, bacia desliza 8 cm para a esquerda; cabeça e olhar vão para a esquerda; braço esquerdo abre. A bola segue rolando sozinha.' },
      { nome: 'toque', dur: 0.10,
        bola: [[0, 0.42, 0.10, 0.11], [1, 0.35, 0.22, 0.11]],
        toques: [{ u: 0, pe: 'R', parte: 'fora' }],
        corpo: { v: 5.4, rumo: 0.6, giro: 0.45 },
        pose: 'O pé esquerdo empurra o chão para a direita (é a perna da finta que dá a arrancada); a parte de fora do pé direito leva a bola na diagonal; ombros voltam primeiro, cabeça já olha a saída.' },
      { nome: 'arrancada', dur: 0.16,
        bola: [[0, 0.35, 0.22, 0.11], [1, 0.29, 0.28, 0.11]],
        corpo: { v: 7, rumo: 0.75, giro: 0.72 },
        pose: 'Tronco baixo e projetado, passos curtos e rápidos; braços em 90°.' },
    ],
    protegido: [[0.14, 0.30]], vulneravel: [[0, 0.10], [0.38, 0.46]],
    fintas: [{ tipo: 'lado', lado: -1, t: 0.15, janela: [0.05, 0.25], forca: 0.6 }], contraBote: false,
    emendas: [{ para: 'corte', janela: [0.34, 0.60] }, { para: 'pedalada', janela: [0.34, 0.60] }, { para: 'garrincha', janela: [0.34, 0.60] }],
    reserva: null,
    ia: { quando: ['frente', 'vindo'], dist: [1.2, 4], vel: [2, 9], peso: 1.2 },
    erro: { bola: [0.9, 0.3], txt: 'A finta não convence e o toque sai longo: bola a ~1 m, à frente do marcador.' },
  },

  puxada: {
    id: 'puxada', nome: 'Puxada para trás', estrelas: 1,
    serve: 'Fugir do bote e voltar: pisa na bola, puxa com a sola e sai para trás.',
    contra: 'Marcador colado ou chegando rápido de frente; perto da linha lateral.',
    comando: { gesto: 'toque', dir: 'tras', mod: null },
    vRef: 4, entrada: [0, 6], saida: { rumo: PI, vel: 4.6 },
    fases: [
      { nome: 'pisa', dur: 0.18,
        bola: [[0, 0.35, 0, 0.11], [1, 0.30, 0, 0.11]],
        toques: [{ u: 0.7, pe: 'R', parte: 'sola' }],
        corpo: { v: 1.4, rumo: 0, giro: 0.1 },
        pose: 'Freada forte: tronco recua, joelho de apoio (esquerdo) dobra; o pé direito sobe e a sola pousa em cima da bola, calcanhar baixo; braços abrem para equilibrar.' },
      { nome: 'arrasta', dur: 0.18,
        bola: [[0, 0.30, 0, 0.11], [1, -0.05, 0.10, 0.11]],
        toques: [{ u: 0, pe: 'R', parte: 'sola', dur: 0.16 }],
        corpo: { v: 0.3, rumo: 0, giro: 1.2 },
        pose: 'A sola rola a bola para trás passando ao lado do pé de apoio; o corpo gira para a direita sobre o pé esquerdo, ombro direito abrindo para trás; cabeça acompanha a bola.' },
      { nome: 'vira', dur: 0.24,
        bola: [[0, -0.05, 0.10, 0.11], [1, -0.30, 0.04, 0.11]],
        corpo: { v: 2.8, rumo: PI, giro: PI },
        pose: 'Termina a meia-volta; o pé direito pousa já apontando para trás; tronco à frente no novo rumo; braços trocam.' },
      { nome: 'saida', dur: 0.16,
        bola: [[0, -0.30, 0.04, 0.11], [1, -0.38, 0, 0.11]],
        toques: [{ u: 0, pe: 'R', parte: 'peito' }],
        corpo: { v: 4.6, rumo: PI, giro: PI },
        pose: 'Primeiro toque de condução no novo rumo; passos curtos de arrancada.' },
    ],
    protegido: [[0.16, 0.46]], vulneravel: [[0, 0.14], [0.60, 0.76]],
    fintas: [{ tipo: 'freio', lado: 0, t: 0.18, janela: [0.08, 0.30], forca: 0.35 }], contraBote: true,
    emendas: [{ para: 'corte', janela: [0.58, 0.90] }, { para: 'pedalada', janela: [0.58, 0.90] }, { para: 'cruyff', janela: [0.58, 0.90] }],
    reserva: null,
    ia: { quando: ['colado', 'vindo'], dist: [0.6, 2], vel: [0, 5], peso: 0.6 },
    erro: { bola: [-1.0, 0.3], txt: 'A sola escorrega na bola: ela passa por baixo do corpo e para 1 m atrás.' },
  },

  para_arranca: {
    id: 'para_arranca', nome: 'Para e arranca', estrelas: 1,
    serve: 'Frear com o pé sobre a bola, fazer o marcador frear junto e arrancar antes dele.',
    contra: 'Marcador correndo ao lado ou recuando de frente.',
    comando: { gesto: 'segurar', dir: 'tras', mod: null }, prefixo: 'puxada', decisao: 0.18,
    vRef: 5, entrada: [2, 8], saida: { rumo: 0, vel: 7.4 },
    fases: [
      { nome: 'pisa', dur: 0.18,
        bola: [[0, 0.35, 0, 0.11], [1, 0.30, 0, 0.11]],
        toques: [{ u: 0.7, pe: 'R', parte: 'sola' }],
        corpo: { v: 1.4, rumo: 0, giro: 0.1 },
        pose: 'Igual à puxada: freada, sola direita em cima da bola, braços abertos.' },
      { nome: 'espera', dur: 0.24, segura: { min: 0.15, max: 1.0 },
        bola: [[0, 0.30, 0, 0.11], [1, 0.30, 0, 0.11]],
        toques: [{ u: 0, pe: 'R', parte: 'sola', dur: 0.24 }],
        corpo: { v: 0, rumo: 0, giro: 0.1 },
        pose: 'Parado com a sola na bola; peso na perna de apoio, joelho dobrado (mola armada); tronco ereto, cabeça levantada olhando o marcador.' },
      { nome: 'arranca', dur: 0.20,
        bola: [[0, 0.30, 0, 0.11], [1, 0.40, -0.05, 0.11]],
        toques: [{ u: 0, pe: 'R', parte: 'sola' }],
        corpo: { v: 7.6, rumo: 0, giro: 0 },
        pose: 'A sola empurra a bola à frente e a perna de apoio estende com força; tronco cai para a frente.' },
      { nome: 'pique', dur: 0.18,
        bola: [[0, 0.40, -0.05, 0.11], [1, 0.42, 0, 0.11]],
        toques: [{ u: 0, pe: 'L', parte: 'peito' }],
        corpo: { v: 7.6, rumo: 0, giro: 0 },
        pose: 'O peito do pé esquerdo leva a bola na primeira passada; passos curtos e rápidos, tronco ainda baixo.' },
    ],
    protegido: [[0.16, 0.32]], vulneravel: [[0.34, 0.56]],
    fintas: [{ tipo: 'freio', lado: 0, t: 0.28, janela: [0.16, 0.44], forca: 0.55 }], contraBote: false,
    saidaLivre: [-0.8, 0.8],
    emendas: [{ para: 'pedalada', janela: [0.64, 0.92] }, { para: 'corte', janela: [0.64, 0.92] }, { para: 'elastico', janela: [0.64, 0.92] }],
    reserva: null,
    ia: { quando: ['lado', 'frente'], dist: [0.8, 3], vel: [3, 9], peso: 0.5 },
    erro: { bola: [0.9, 0], txt: 'Empurra a bola longe na arrancada: fica 0,9 m à frente.' },
  },

  meia_volta: {
    id: 'meia_volta', nome: 'Meia-volta', estrelas: 1,
    serve: 'Voltar com a bola colada, girando o corpo entre o marcador e a bola.',
    contra: 'Marcador colado de frente ou chegando pelo lado.',
    comando: { gesto: 'toque', dir: 'tras', mod: 'LT' },
    vRef: 3.5, entrada: [0, 5.5], saida: { rumo: -2.9, vel: 4.4 },
    fases: [
      { nome: 'freio', dur: 0.12,
        bola: [[0, 0.35, 0, 0.11], [1, 0.36, 0.06, 0.11]],
        corpo: { v: 2.2, rumo: 0, giro: 0.1 },
        pose: 'Passos curtos, bacia baixa, peso no pé esquerdo.' },
      { nome: 'gancho', dur: 0.18,
        bola: [[0, 0.36, 0.06, 0.11], [1, 0.05, -0.20, 0.11]],
        toques: [{ u: 0, pe: 'R', parte: 'dentro' }],
        corpo: { v: 0.8, rumo: -1.2, giro: -1.7 },
        pose: 'A parte de dentro do pé direito engancha a bola por trás e a puxa cruzando o corpo; giro sobre o pé esquerdo para a esquerda; ombro direito fecha protegendo; braço direito estica para sentir o marcador.' },
      { nome: 'saida', dur: 0.24,
        bola: [[0, 0.05, -0.20, 0.11], [1, -0.39, -0.10, 0.11]],
        corpo: { v: 4.4, rumo: -2.9, giro: -2.9 },
        pose: 'Completa a volta, costas para onde estava o marcador, cabeça levanta procurando o jogo; sai com passos curtos.' },
    ],
    protegido: [[0.11, 0.36]], vulneravel: [[0, 0.10], [0.42, 0.54]],
    fintas: [], contraBote: true,
    emendas: [{ para: 'corte', janela: [0.42, 0.68] }, { para: 'troca_pe', janela: [0.42, 0.68] }],
    reserva: null,
    ia: { quando: ['colado', 'frente'], dist: [0.6, 2.2], vel: [0, 5], peso: 0.6 },
    erro: { bola: [-0.4, -1.0], txt: 'O gancho sai aberto: a bola rola 1 m para o lado, fora do corpo.' },
  },

  // ======================= 2 ESTRELAS =======================
  pedalada: {
    id: 'pedalada', nome: 'Pedalada', estrelas: 2,
    serve: 'Fazer o marcador dar um passo para o lado errado e sair pelo outro, sem perder o embalo.',
    contra: 'Marcador de frente a 1,5–3,5 m, parado ou recuando.',
    comando: { gesto: 'toque', dir: 'frente', mod: null },
    // Pé principal = o do toque que decide a saída (a perna direita só finge).
    pePrincipal: 'L',
    vRef: 5, entrada: [0, 7.5], saida: { rumo: -0.55, vel: 7 },
    fases: [
      { nome: 'adianta', dur: 0.10,
        bola: [[0, 0.35, 0, 0.11], [1, 0.42, 0.01, 0.11]],
        corpo: { v: 4.3, rumo: -0.18, giro: -0.12 },
        pose: 'Último passo curto com o pé esquerdo ao lado da bola; tronco inclinado à frente (pedalada boa é baixa e rápida).' },
      { nome: 'pedala', dur: 0.26,
        bola: [[0, 0.42, 0.01, 0.11], [1, 0.44, -0.14, 0.11]],
        corpo: { v: 4.1, rumo: 0.34, giro: 0.32 },
        pose: 'A perna direita passa por cima da bola de dentro para fora, pé baixo (poucos centímetros acima dela) e pousa à direita; bacia desliza para a direita, ombro direito cai, cabeça vai junto; braço direito abre.' },
      { nome: 'saida', dur: 0.19,
        bola: [[0, 0.44, -0.14, 0.11], [1, 0.34, -0.21, 0.11]],
        toques: [{ u: 0, pe: 'L', parte: 'fora' }],
        corpo: { v: 7, rumo: -0.55, giro: -0.52 },
        pose: 'O pé direito que pousou empurra o chão para a esquerda; a parte de fora do pé esquerdo leva a bola na diagonal; ombros voltam primeiro, tronco baixo na arrancada.' },
    ],
    protegido: [[0.16, 0.38]], vulneravel: [[0, 0.12], [0.44, 0.55]],
    fintas: [{ tipo: 'lado', lado: 1, t: 0.27, janela: [0.12, 0.38], forca: 0.7 }], contraBote: false,
    emendas: [{ para: 'corte', janela: [0.42, 0.69] }, { para: 'elastico', janela: [0.42, 0.69] },
      { para: 'finta_corpo', janela: [0.42, 0.69] }, { para: 'pedalada', janela: [0.42, 0.69] }],
    reserva: 'finta_corpo',
    ia: { quando: ['frente', 'vindo'], dist: [1.2, 3.5], vel: [2, 8], peso: 1.0 },
    erro: { bola: [1.0, -0.2], txt: 'A perna bate na bola ao passar: ela rola 1 m à frente, para o marcador.' },
  },

  cruyff: {
    id: 'cruyff', nome: 'Virada de Cruyff', estrelas: 2,
    serve: 'Fingir o passe ou o cruzamento e virar por trás da perna de apoio.',
    contra: 'Marcador que vem fechar o passe ou o cruzamento, pelo lado ou de frente.',
    comando: { gesto: 'toque', dir: 'diagTras', mod: null },
    vRef: 4.5, entrada: [1, 7], saida: { rumo: -2.4, vel: 4.8 },
    fases: [
      { nome: 'finta', dur: 0.22,
        bola: [[0, 0.35, 0, 0.11], [1, 0.18, 0.08, 0.11]],
        corpo: { v: 2.4, rumo: 0.12, giro: 0.18 },
        pose: 'Pé esquerdo plantado ao lado e à esquerda da bola, como num passe; perna direita vai para trás armando; braço esquerdo abre, tronco sobre a bola, cabeça olha para onde iria o passe.' },
      { nome: 'toque', dur: 0.12,
        bola: [[0, 0.18, 0.08, 0.11], [1, -0.15, -0.18, 0.11]],
        toques: [{ u: 0, pe: 'R', parte: 'dentro' }],
        corpo: { v: 1, rumo: -1.2, giro: -1.4 },
        pose: 'Em vez de chutar, o pé direito passa por cima da bola e a parte de dentro a empurra para trás, por trás da perna de apoio; o corpo gira para a esquerda sobre o pé esquerdo, ombros puxando.' },
      { nome: 'vira', dur: 0.24,
        bola: [[0, -0.15, -0.18, 0.11], [1, -0.29, -0.27, 0.11]],
        corpo: { v: 4.8, rumo: -2.4, giro: -2.4 },
        pose: 'Completa a virada, tronco à frente no rumo novo, cabeça levanta; braços trocam forte para acelerar.' },
    ],
    protegido: [[0.18, 0.40]], vulneravel: [[0, 0.12], [0.46, 0.58]],
    fintas: [{ tipo: 'chute', lado: 0, t: 0.18, janela: [0.08, 0.28], forca: 0.55 }], contraBote: false,
    emendas: [{ para: 'corte', janela: [0.46, 0.72] }, { para: 'pedalada', janela: [0.46, 0.72] }],
    reserva: 'puxada',
    ia: { quando: ['lado', 'vindo'], dist: [0.8, 2.5], vel: [2, 7], peso: 0.5 },
    erro: { bola: [-0.9, -0.6], txt: 'O toque por trás sai forte: a bola passa do corpo e para longe.' },
  },

  troca_pe: {
    id: 'troca_pe', nome: 'Troca de pé', estrelas: 2,
    serve: 'Tirar a bola do pé do marcador no instante do bote, passando-a de um pé para o outro.',
    contra: 'Marcador que se joga no bote de frente, em espaço curto (meio-campo congestionado).',
    comando: { gesto: 'toque', dir: 'lado', mod: 'LT' },
    vRef: 3.5, entrada: [0, 5.5], saida: { rumo: -0.6, vel: 5.2 },
    fases: [
      { nome: 'prepara', dur: 0.12,
        bola: [[0, 0.35, 0, 0.11], [1, 0.31, 0.08, 0.11]],
        corpo: { v: 3.2, rumo: 0.2, giro: 0.1 },
        pose: 'Pés afastados na largura dos ombros, bola um pouco para o lado direito; bacia baixa, braços abertos; olhar nos pés do marcador.' },
      { nome: 'passa', dur: 0.14,
        bola: [[0, 0.31, 0.08, 0.11], [1, 0.28, -0.18, 0.11]],
        toques: [{ u: 0, pe: 'R', parte: 'dentro' }],
        corpo: { v: 3.2, rumo: -0.5, giro: -0.1 },
        pose: 'A parte de dentro do pé direito passa a bola cruzando à frente do corpo até o pé esquerdo; o corpo já dá um passo na diagonal esquerda; ombros quase não giram.' },
      { nome: 'leva', dur: 0.18,
        bola: [[0, 0.28, -0.18, 0.11], [1, 0.33, -0.22, 0.11]],
        toques: [{ u: 0, pe: 'L', parte: 'dentro' }],
        corpo: { v: 5.2, rumo: -0.6, giro: -0.55 },
        pose: 'A parte de dentro do pé esquerdo empurra a bola à frente na diagonal (os dois toques formam um L); arrancada curta passando pelo lado do marcador.' },
    ],
    protegido: [[0.10, 0.30]], vulneravel: [[0.34, 0.44]],
    fintas: [{ tipo: 'lado', lado: 1, t: 0.10, janela: [0.02, 0.18], forca: 0.35 }], contraBote: true,
    emendas: [{ para: 'troca_pe', janela: [0.32, 0.58] }, { para: 'corte', janela: [0.32, 0.58] }],
    reserva: 'corte',
    ia: { quando: ['vindo', 'colado'], dist: [0.8, 2], vel: [0, 5], peso: 0.8 },
    erro: { bola: [0.4, -0.9], txt: 'O primeiro toque passa do pé esquerdo: a bola foge 0,9 m para o lado.' },
  },

  garrincha: {
    id: 'garrincha', nome: 'Drible do Garrincha', estrelas: 2,
    serve: 'Na ponta, ginga para dentro e explode por fora com a parte de fora do pé.',
    contra: 'Lateral parado de frente, esperando; melhor com o jogador quase parado.',
    comando: { gesto: 'toque', dir: 'diagFrente', mod: 'RB' },
    vRef: 4, entrada: [0, 7], saida: { rumo: 0.58, vel: 7.6 },
    fases: [
      { nome: 'ginga', dur: 0.22,
        bola: [[0, 0.35, 0, 0.11], [1, 0.38, 0.12, 0.11]],
        corpo: { v: 3.4, rumo: -0.45, giro: -0.3 },
        pose: 'Passo para dentro (esquerda), ombro esquerdo cai, bacia vai junto; o pé direito finge tocar a bola para dentro e passa ao lado dela sem encostar; cabeça e olhar para dentro.' },
      { nome: 'empurra', dur: 0.10,
        bola: [[0, 0.38, 0.12, 0.11], [1, 0.44, 0.27, 0.11]],
        toques: [{ u: 0, pe: 'R', parte: 'fora' }],
        corpo: { v: 5.4, rumo: 0.6, giro: 0.4 },
        pose: 'O mesmo pé direito volta e empurra a bola com a parte de fora para a diagonal de fora; a perna esquerda estende com força (joelho dobra e estica); tronco baixo.' },
      { nome: 'arranca', dur: 0.18,
        bola: [[0, 0.44, 0.27, 0.11], [1, 0.37, 0.24, 0.11]],
        corpo: { v: 7.6, rumo: 0.58, giro: 0.56 },
        pose: 'Arrancada: passos curtos, tronco projetado, braços fortes.' },
    ],
    protegido: [[0.16, 0.32]], vulneravel: [[0, 0.11], [0.40, 0.50]],
    fintas: [{ tipo: 'lado', lado: -1, t: 0.16, janela: [0.05, 0.27], forca: 0.75 }], contraBote: false,
    emendas: [{ para: 'corte', janela: [0.38, 0.64] }],
    reserva: 'finta_corpo',
    ia: { quando: ['frente', 'vindo'], dist: [1.1, 3], vel: [0, 6], peso: 0.8 },
    erro: { bola: [1.1, 0.5], txt: 'O empurrão sai longo: bola a 1,2 m, na corrida do marcador.' },
  },

  finta_chute: {
    id: 'finta_chute', nome: 'Finta de chute', estrelas: 2,
    serve: 'Armar o chute ou o cruzamento, fazer o marcador se jogar para bloquear e cortar para dentro.',
    contra: 'Marcador que vem bloquear o chute de frente ou de lado, perto da área.',
    comando: { gesto: 'toque', dir: 'lado', mod: 'chute' },
    vRef: 5, entrada: [2, 8], saida: { rumo: -1.4, vel: 5.2 },
    fases: [
      { nome: 'armada', dur: 0.24,
        bola: [[0, 0.35, 0, 0.11], [1, 0.25, 0.10, 0.11]],
        corpo: { v: 2.8, rumo: 0.05, giro: 0.18 },
        pose: 'Igual ao chute: pé esquerdo plantado ao lado da bola, perna direita vai bem para trás, braço esquerdo abre, tronco sobre a bola, cabeça baixa nela.' },
      { nome: 'corte', dur: 0.14,
        bola: [[0, 0.25, 0.10, 0.11], [1, 0.15, -0.20, 0.11]],
        toques: [{ u: 0.15, pe: 'R', parte: 'dentro' }],
        corpo: { v: 2, rumo: -1, giro: -1 },
        pose: 'A perna vem como no chute mas freia antes; a parte de dentro do pé direito puxa a bola cruzando o corpo; ombros giram para dentro.' },
      { nome: 'saida', dur: 0.20,
        bola: [[0, 0.15, -0.20, 0.11], [1, 0.07, -0.39, 0.11]],
        corpo: { v: 5.2, rumo: -1.4, giro: -1.4 },
        pose: 'Sai para dentro com passos curtos, cabeça levantando para chutar de novo.' },
    ],
    protegido: [[0.20, 0.42]], vulneravel: [[0, 0.14], [0.46, 0.58]],
    fintas: [{ tipo: 'chute', lado: 0, t: 0.21, janela: [0.10, 0.32], forca: 0.8 }], contraBote: false,
    emendas: [{ para: 'finta_chute', janela: [0.46, 0.72] }, { para: 'corte', janela: [0.46, 0.72] }, { para: 'pedalada', janela: [0.46, 0.72] }],
    reserva: 'corte',
    ia: { quando: ['vindo', 'frente'], dist: [1, 3], vel: [2, 8], peso: 0.8, gol: true },
    erro: { bola: [0.1, -1.2], txt: 'O corte sai forte: bola 1,2 m para dentro, longe do pé.' },
  },

  // ======================= 3 ESTRELAS =======================
  pedalada_dupla: {
    id: 'pedalada_dupla', nome: 'Pedalada dupla', estrelas: 3,
    serve: 'Duas pedaladas seguidas: quando o marcador não caiu na primeira, a segunda o tira do pé.',
    contra: 'Marcador de frente que espera a 2–4 m.',
    comando: { gesto: 'duplo', dir: 'frente', mod: null }, prefixo: 'pedalada', decisao: 0.34,
    // (O lado do espelho é o da pedalada simples, de quem ela herda o começo.)
    pePrincipal: 'L',
    vRef: 5, entrada: [0, 6.5], saida: { rumo: 0.52, vel: 7 },
    fases: [
      { nome: 'adianta', dur: 0.10,
        bola: [[0, 0.35, 0, 0.11], [1, 0.42, 0.01, 0.11]],
        corpo: { v: 4.3, rumo: -0.18, giro: -0.12 },
        pose: 'Igual à pedalada.' },
      { nome: 'pedala', dur: 0.26,
        bola: [[0, 0.42, 0.01, 0.11], [1, 0.44, -0.14, 0.11]],
        corpo: { v: 4.1, rumo: 0.34, giro: 0.32 },
        pose: 'Igual à pedalada: perna direita por cima, de dentro para fora; ombro e bacia para a direita.' },
      { nome: 'pedala2', dur: 0.24,
        bola: [[0, 0.44, -0.14, 0.11], [1, 0.48, 0.02, 0.11]],
        corpo: { v: 3.8, rumo: -0.34, giro: -0.32 },
        pose: 'A perna esquerda passa por cima da bola de dentro para fora; o peso vai para a esquerda; ombro esquerdo cai, cabeça acompanha.' },
      { nome: 'saida', dur: 0.19,
        bola: [[0, 0.48, 0.02, 0.11], [1, 0.35, 0.20, 0.11]],
        toques: [{ u: 0, pe: 'R', parte: 'fora' }],
        corpo: { v: 7, rumo: 0.52, giro: 0.5 },
        pose: 'O pé esquerdo, que acabou de pedalar, pisa aberto e empurra o chão para a direita; a parte de fora do pé direito leva a bola na diagonal; arrancada baixa.' },
    ],
    protegido: [[0.16, 0.34], [0.44, 0.62]], vulneravel: [[0, 0.12], [0.35, 0.43], [0.68, 0.79]],
    fintas: [{ tipo: 'lado', lado: 1, t: 0.27, janela: [0.12, 0.38], forca: 0.65 },
      { tipo: 'lado', lado: -1, t: 0.50, janela: [0.38, 0.62], forca: 0.75 }], contraBote: false,
    emendas: [{ para: 'corte', janela: [0.66, 0.93] }, { para: 'elastico', janela: [0.66, 0.93] }],
    reserva: 'pedalada',
    ia: { quando: ['frente', 'vindo'], dist: [1.6, 4], vel: [1, 7], peso: 0.7 },
    erro: { bola: [1.1, 0], txt: 'A bola rola demais durante as pedaladas: fica 1,1 m à frente.' },
  },

  roleta: {
    id: 'roleta', nome: 'Roleta', estrelas: 3,
    serve: 'Passar pelo marcador que chega de frente girando o corpo inteiro entre ele e a bola.',
    contra: 'Marcador que vem rápido no bote de frente ou na diagonal.',
    comando: { gesto: 'meiaLua', dir: 'tras', mod: null }, prefixo: 'puxada', decisao: 0.18,
    vRef: 4, entrada: [1, 6], saida: { rumo: 0.5, vel: 5.4 },
    fases: [
      { nome: 'pisa', dur: 0.18,
        bola: [[0, 0.35, 0, 0.11], [1, 0.30, 0, 0.11]],
        toques: [{ u: 0.7, pe: 'R', parte: 'sola' }],
        corpo: { v: 1.4, rumo: 0, giro: 0.1 },
        pose: 'Igual à puxada: sola direita em cima da bola.' },
      { nome: 'arrasta', dur: 0.18,
        bola: [[0, 0.30, 0, 0.11], [1, 0.10, 0.12, 0.11]],
        toques: [{ u: 0, pe: 'R', parte: 'sola', dur: 0.16 }],
        corpo: { v: 1.8, rumo: 0.9, giro: 1.7 },
        pose: 'A sola direita puxa a bola enquanto o pé direito pousa e o corpo gira para a direita; braços abertos de contrapeso, cabeça puxa o giro, centro de gravidade baixo.' },
      { nome: 'troca', dur: 0.20,
        bola: [[0, 0.10, 0.12, 0.11], [1, 0.15, 0.12, 0.11]],
        toques: [{ u: 0.3, pe: 'L', parte: 'sola', dur: 0.12 }],
        corpo: { v: 2.4, rumo: 0.9, giro: 4 },
        pose: 'De costas para o marcador, a sola esquerda pega a bola e a puxa junto com o giro; ombros e cabeça já viram para a saída.' },
      { nome: 'saida', dur: 0.28,
        bola: [[0, 0.15, 0.12, 0.11], [1, 0.35, 0.20, 0.11]],
        // (No fim da volta: antes disso a bola ainda está atrás dele, fora do alcance do peito do pé.)
        toques: [{ u: 0.75, pe: 'R', parte: 'peito' }],
        corpo: { v: 5.4, rumo: 0.5, giro: 6.78 },
        pose: 'Fecha a volta de frente para o jogo, deslocado para o lado do giro; tronco à frente, arrancada.' },
    ],
    protegido: [[0.16, 0.56]], vulneravel: [[0, 0.14], [0.68, 0.84]],
    fintas: [], contraBote: true,
    emendas: [{ para: 'corte', janela: [0.66, 0.98] }, { para: 'pedalada', janela: [0.66, 0.98] }],
    reserva: 'puxada',
    ia: { quando: ['colado', 'vindo'], dist: [0.6, 1.8], vel: [1, 6], peso: 0.7 },
    erro: { bola: [0.3, 1.0], txt: 'A segunda sola não pega: a bola escapa 1 m para o lado no meio do giro.' },
  },

  caneta: {
    id: 'caneta', nome: 'Caneta', estrelas: 3,
    serve: 'Passar a bola entre as pernas do marcador que abriu o passo e buscá-la do outro lado.',
    contra: 'Marcador colado de frente que abre as pernas (bote, passo lateral largo).',
    comando: { gesto: 'toque', dir: 'frente', mod: 'LT' },
    vRef: 3.5, entrada: [0, 6], saida: { rumo: 0, vel: 5.6 },
    fases: [
      { nome: 'prepara', dur: 0.14,
        bola: [[0, 0.35, 0, 0.11], [1, 0.34, 0.06, 0.11]],
        corpo: { v: 2.6, rumo: -0.15, giro: -0.1 },
        pose: 'Olhar nos pés do marcador; ombro sugere um lado; bacia baixa.' },
      { nome: 'toque', dur: 0.10,
        bola: [[0, 0.34, 0.06, 0.11], [1, 0.75, 0.03, 0.11]],
        toques: [{ u: 0, pe: 'R', parte: 'dentro' }],
        corpo: { v: 3.6, rumo: 0.5, giro: 0.35 },
        pose: 'Toque curto e firme com a parte de dentro (ou o bico) por baixo do marcador; o corpo já sai para o lado dele.' },
      { nome: 'contorna', dur: 0.50, livre: true,
        bola: [[0, 0.75, 0.03, 0.11], [0.5, 1.25, -0.45, 0.11], [1, 0.40, 0, 0.11]],
        corpo: { v: 5.6, rumo: 0, giro: 0 },
        pose: 'Contorna o marcador pelo lado, ombro à frente para ganhar a posição; reencontra a bola atrás dele.' },
    ],
    protegido: [[0.12, 0.26]], vulneravel: [[0, 0.11]],
    fintas: [], contraBote: true, soltaBola: true,
    emendas: [{ para: 'corte', janela: [0.66, 0.88] }],
    reserva: 'finta_corpo',
    ia: { quando: ['colado', 'vindo'], dist: [0.6, 1.6], vel: [0, 5], peso: 0.4 },
    erro: { bola: [0.9, 0], txt: 'A bola bate na perna do marcador (a simulação resolve pelo choque com o corpo).' },
  },

  rolinho: {
    id: 'rolinho', nome: 'Rolinho', estrelas: 3,
    serve: 'Rolar a bola com a sola cruzando à frente do corpo e sair pelo lado com a parte de fora do outro pé.',
    contra: 'Marcador de frente, perto, em espaço curto.',
    comando: { gesto: 'toque', dir: 'diagFrente', mod: 'LT' },
    vRef: 3, entrada: [0, 5], saida: { rumo: -0.65, vel: 5.6 },
    fases: [
      { nome: 'rola', dur: 0.22,
        // A sola pousa na bola depois de 0,07 s (antes: 0,03 s, sem tempo de o pé chegar).
        bola: [[0, 0.35, 0, 0.11], [0.45, 0.32, 0.02, 0.11], [1, 0.30, -0.20, 0.11]],
        toques: [{ u: 0.45, pe: 'R', parte: 'sola', dur: 0.11 }],
        corpo: { v: 2.4, rumo: -0.35, giro: -0.1 },
        pose: 'A sola direita pousa na bola e a rola da direita para a esquerda à frente do corpo; peso no pé esquerdo, que dá um pulinho para sair do caminho; braços abertos, tronco ereto sobre a bola.' },
      { nome: 'leva', dur: 0.13,
        bola: [[0, 0.30, -0.20, 0.11], [1, 0.40, -0.30, 0.11]],
        toques: [{ u: 0, pe: 'L', parte: 'fora' }],
        corpo: { v: 3.6, rumo: -0.7, giro: -0.5 },
        pose: 'A parte de fora do pé esquerdo leva a bola na diagonal; o pé direito pousa e empurra o chão.' },
      { nome: 'saida', dur: 0.16,
        bola: [[0, 0.40, -0.30, 0.11], [1, 0.33, -0.24, 0.11]],
        corpo: { v: 5.6, rumo: -0.65, giro: -0.65 },
        pose: 'Arrancada curta, tronco à frente.' },
    ],
    protegido: [[0.08, 0.28]], vulneravel: [[0.34, 0.51]],
    fintas: [], contraBote: true,
    emendas: [{ para: 'corte', janela: [0.36, 0.64] }, { para: 'pedalada', janela: [0.36, 0.64] }],
    reserva: 'troca_pe',
    ia: { quando: ['frente', 'colado'], dist: [1, 2.5], vel: [0, 5], peso: 0.6 },
    erro: { bola: [0.3, -1.0], txt: 'A sola rola demais: a bola passa do pé esquerdo e para 1 m ao lado.' },
  },

  tesoura: {
    id: 'tesoura', nome: 'Tesoura', estrelas: 3,
    serve: 'Como a pedalada, mas a perna passa por fora e pela frente da bola: vende a saída com a parte de fora.',
    contra: 'Marcador de frente que já conhece a pedalada; a 1,5–3,5 m.',
    comando: { gesto: 'toque', dir: 'frente', mod: 'RB' },
    pePrincipal: 'L',
    vRef: 5, entrada: [1, 7.5], saida: { rumo: -0.62, vel: 7 },
    fases: [
      { nome: 'adianta', dur: 0.13,
        bola: [[0, 0.35, 0, 0.11], [1, 0.36, 0.01, 0.11]],
        corpo: { v: 5.8, rumo: -0.15, giro: -0.1 },
        pose: 'O pé esquerdo pisa atrás e ao lado da bola e a perna direita se recolhe, como quem vai tocar com a parte de fora do direito.' },
      { nome: 'tesoura', dur: 0.30,
        bola: [[0, 0.36, 0.01, 0.11], [1, 0.34, -0.12, 0.11]],
        corpo: { v: 5.5, rumo: 0.3, giro: 0.34 },
        pose: 'A perna direita sai pela direita da bola e passa pela frente dela, de fora para dentro, pousando à esquerda; quadril e ombros abrem para a direita na primeira metade; cabeça vende a direita.' },
      { nome: 'saida', dur: 0.19,
        bola: [[0, 0.34, -0.12, 0.11], [1, 0.34, -0.23, 0.11]],
        toques: [{ u: 0, pe: 'L', parte: 'fora' }],
        corpo: { v: 7, rumo: -0.62, giro: -0.6 },
        pose: 'Parte de fora do pé esquerdo leva a bola; arrancada com a perna direita.' },
    ],
    protegido: [[0.20, 0.45]], vulneravel: [[0, 0.15], [0.51, 0.62]],
    fintas: [{ tipo: 'lado', lado: 1, t: 0.30, janela: [0.16, 0.42], forca: 0.65 }], contraBote: false,
    emendas: [{ para: 'corte', janela: [0.49, 0.76] }, { para: 'elastico', janela: [0.49, 0.76] }],
    reserva: 'pedalada',
    ia: { quando: ['frente', 'vindo'], dist: [1.2, 3.5], vel: [2, 8], peso: 0.7 },
    erro: { bola: [1.0, 0.1], txt: 'A perna esbarra na bola: rola 1 m à frente.' },
  },

  corte_atras: {
    id: 'corte_atras', nome: 'Corte por trás da perna', estrelas: 3,
    serve: 'Em velocidade, passar o pé de apoio da bola e cortá-la por trás dele, deixando o marcador embalado.',
    contra: 'Marcador correndo junto, ao lado ou recuando rápido.',
    comando: { gesto: 'toque', dir: 'diagTras', mod: 'RB' },
    vRef: 6.5, entrada: [4, 8.3], saida: { rumo: -1.9, vel: 6.4 },
    fases: [
      { nome: 'passada', dur: 0.16,
        bola: [[0, 0.35, 0, 0.11], [1, 0.10, 0.02, 0.11]],
        corpo: { v: 4.8, rumo: 0.05, giro: 0.1 },
        pose: 'O pé esquerdo pousa à frente e à esquerda da bola (o corpo passa da bola); tronco baixa e começa a recuar para frear.' },
      { nome: 'corte', dur: 0.12,
        bola: [[0, 0.10, 0.02, 0.11], [1, -0.05, -0.30, 0.11]],
        toques: [{ u: 0, pe: 'R', parte: 'dentro' }],
        corpo: { v: 2.6, rumo: -1.3, giro: -1.2 },
        pose: 'A parte de dentro do pé direito bate na bola por trás da perna esquerda, mandando-a para a esquerda e um pouco para trás; ombros giram para a esquerda, braço direito cruza.' },
      { nome: 'saida', dur: 0.32,
        bola: [[0, -0.05, -0.30, 0.11], [1, -0.13, -0.38, 0.11]],
        corpo: { v: 6.4, rumo: -1.9, giro: -1.9 },
        pose: 'Gira sobre o pé esquerdo e sai atrás da bola, tronco baixo.' },
    ],
    protegido: [[0.14, 0.34]], vulneravel: [[0, 0.12], [0.44, 0.58]],
    fintas: [{ tipo: 'velocidade', lado: 0, t: 0.15, janela: [0.04, 0.24], forca: 0.65 }], contraBote: true,
    emendas: [{ para: 'corte', janela: [0.46, 0.74] }, { para: 'pedalada', janela: [0.46, 0.74] }],
    reserva: 'corte',
    ia: { quando: ['lado', 'vindo'], dist: [0.8, 2.5], vel: [4, 9], peso: 0.7 },
    erro: { bola: [-0.8, -1.0], txt: 'O corte sai forte e para trás: bola a 1,2 m.' },
  },

  puxada_v: {
    id: 'puxada_v', nome: 'Puxada em V', estrelas: 3,
    serve: 'Fingir o passe à frente, puxar com a sola e levar a bola para o outro lado com a parte de dentro.',
    contra: 'Marcador que vem fechar o passe; espaço curto.',
    comando: { gesto: 'toque', dir: 'diagTras', mod: 'LT' },
    vRef: 3, entrada: [0, 5], saida: { rumo: -1.8, vel: 4.6 },
    fases: [
      { nome: 'finta', dur: 0.18,
        bola: [[0, 0.35, 0, 0.11], [1, 0.33, 0.02, 0.11]],
        corpo: { v: 1.6, rumo: 0, giro: 0.15 },
        pose: 'O pé direito vem como num passe e para em cima da bola; ombros abrem para o passe, cabeça olha o alvo falso.' },
      { nome: 'puxa', dur: 0.15,
        bola: [[0, 0.33, 0.02, 0.11], [1, 0.12, 0.06, 0.11]],
        toques: [{ u: 0, pe: 'R', parte: 'sola', dur: 0.13 }],
        corpo: { v: 0.6, rumo: 0, giro: -0.3 },
        pose: 'A sola puxa a bola para perto; joelho de apoio dobrado, tronco ereto.' },
      { nome: 'leva', dur: 0.13,
        bola: [[0, 0.12, 0.06, 0.11], [1, 0.02, -0.25, 0.11]],
        toques: [{ u: 0, pe: 'R', parte: 'dentro' }],
        corpo: { v: 2.2, rumo: -1.3, giro: -1.2 },
        pose: 'A parte de dentro do mesmo pé leva a bola cruzando à frente da perna esquerda; o corpo vira para a esquerda.' },
      { nome: 'saida', dur: 0.19,
        bola: [[0, 0.02, -0.25, 0.11], [1, -0.09, -0.39, 0.11]],
        corpo: { v: 4.6, rumo: -1.8, giro: -1.8 },
        pose: 'Sai pelo lado, tronco à frente.' },
    ],
    protegido: [[0.16, 0.42]], vulneravel: [[0, 0.14], [0.50, 0.65]],
    fintas: [{ tipo: 'chute', lado: 0, t: 0.15, janela: [0.05, 0.24], forca: 0.5 }], contraBote: false,
    emendas: [{ para: 'corte', janela: [0.50, 0.79] }, { para: 'pedalada', janela: [0.50, 0.79] }],
    reserva: 'cruyff',
    ia: { quando: ['vindo', 'colado'], dist: [0.8, 2.2], vel: [0, 4], peso: 0.5 },
    erro: { bola: [-0.2, -1.1], txt: 'O último toque sai forte: a bola foge para o lado.' },
  },

  // ======================= 4 ESTRELAS =======================
  elastico: {
    id: 'elastico', nome: 'Elástico', estrelas: 4,
    serve: 'Dois toques do mesmo pé num instante: a parte de fora mostra um lado, a de dentro leva para o outro.',
    contra: 'Marcador de frente a 1–2,5 m, parado; melhor saindo de pouca velocidade.',
    comando: { gesto: 'toque', dir: 'lado', mod: 'RB' },
    vRef: 3, entrada: [0, 6], saida: { rumo: -0.95, vel: 6.2 },
    fases: [
      { nome: 'prepara', dur: 0.12,
        bola: [[0, 0.35, 0, 0.11], [1, 0.34, 0.06, 0.11]],
        corpo: { v: 2.4, rumo: 0, giro: 0.05 },
        pose: 'Bola um pouco à direita do pé direito, joelhos dobrados, peso no esquerdo.' },
      { nome: 'fora', dur: 0.14,
        bola: [[0, 0.34, 0.06, 0.11], [1, 0.37, 0.22, 0.11]],
        toques: [{ u: 0, pe: 'R', parte: 'fora' }],
        corpo: { v: 2.4, rumo: 0.5, giro: 0.3 },
        pose: 'A parte de fora do pé direito empurra a bola para a direita; tornozelo solto; bacia e ombros inclinam para a direita, cabeça junto.' },
      { nome: 'dentro', dur: 0.10,
        bola: [[0, 0.37, 0.22, 0.11], [1, 0.36, -0.12, 0.11]],
        toques: [{ u: 0, pe: 'R', parte: 'dentro' }],
        corpo: { v: 2.6, rumo: -0.7, giro: -0.55 },
        pose: 'Sem pousar, o pé contorna a bola e a parte de dentro a traz para a esquerda; a perna esquerda dá o passo para a esquerda; ombros viram de uma vez.' },
      { nome: 'saida', dur: 0.18,
        bola: [[0, 0.36, -0.12, 0.11], [1, 0.23, -0.32, 0.11]],
        corpo: { v: 6.2, rumo: -0.95, giro: -0.95 },
        pose: 'Arrancada explosiva para a esquerda, tronco baixo.' },
    ],
    protegido: [[0.16, 0.36]], vulneravel: [[0, 0.11], [0.42, 0.54]],
    fintas: [{ tipo: 'lado', lado: 1, t: 0.22, janela: [0.12, 0.32], forca: 0.85 }], contraBote: false,
    emendas: [{ para: 'corte', janela: [0.42, 0.68] }, { para: 'pedalada', janela: [0.42, 0.68] }, { para: 'finta_corpo', janela: [0.42, 0.68] }],
    reserva: 'corte',
    ia: { quando: ['frente', 'vindo'], dist: [1, 2.5], vel: [0, 6], peso: 0.8 },
    erro: { bola: [0.3, 0.8], txt: 'O segundo toque não pega: a bola fica do lado do primeiro, 0,8 m fora.' },
  },

  chapeu: {
    id: 'chapeu', nome: 'Chapéu', estrelas: 4,
    serve: 'Levantar a bola por cima do marcador que vem para cima e buscá-la atrás dele.',
    contra: 'Marcador chegando rápido de frente, a 1–2 m. Ruim com ele longe: a bola cai no pé dele.',
    comando: { gesto: 'toque', dir: 'frente', mod: 'LB' },
    vRef: 3, entrada: [0, 5.5], saida: { rumo: 0, vel: 5 },
    fases: [
      { nome: 'puxa', dur: 0.24,
        bola: [[0, 0.35, 0, 0.11], [1, 0.22, 0.06, 0.11]],
        toques: [{ u: 0.3, pe: 'R', parte: 'sola', dur: 0.15 }],
        corpo: { v: 2, rumo: 0, giro: 0 },
        pose: 'A sola direita puxa a bola um palmo para trás; peso no pé esquerdo, bacia baixa, olhar no marcador.' },
      { nome: 'cava', dur: 0.10,
        bola: [[0, 0.22, 0.06, 0.11], [1, 0.40, 0.06, 0.42]],
        toques: [{ u: 0, pe: 'R', parte: 'bico' }],
        corpo: { v: 2.6, rumo: 0, giro: 0 },
        pose: 'Enquanto a bola rola de volta, o bico do pé direito entra por baixo dela e sobe (cavadinha); pulinho no pé esquerdo, braços sobem para equilibrar.' },
      { nome: 'voo', dur: 1.15, livre: true, arco: true,
        bola: [[0, 0.40, 0.06, 0.42], [1, 0.55, 0, 0.11]],
        corpo: { v: 5, rumo: 0, giro: 0 },
        pose: 'Corre por um lado do marcador olhando a bola no ar; ombro à frente para passar.' },
      { nome: 'domina', dur: 0.12,
        bola: [[0, 0.55, 0, 0.11], [1, 0.40, 0, 0.11]],
        toques: [{ u: 0, pe: 'R', parte: 'peito' }],
        corpo: { v: 5, rumo: 0, giro: 0 },
        pose: 'Amortece a bola que quica e segue conduzindo.' },
    ],
    protegido: [[0.32, 1.06]], vulneravel: [[0, 0.22], [1.35, 1.61]],
    fintas: [{ tipo: 'altura', lado: 0, t: 0.34, janela: [0.24, 0.48], forca: 0.7 }], contraBote: true, soltaBola: true,
    emendas: [{ para: 'corte', janela: [1.50, 1.72] }],
    reserva: 'caneta',
    ia: { quando: ['vindo', 'colado'], dist: [0.8, 2], vel: [0, 5], peso: 0.35 },
    erro: { bola: [1.2, 0], txt: 'A bola sobe pouco e bate no marcador (resolvido pelo choque com o corpo).' },
  },

  drible_vaca: {
    id: 'drible_vaca', nome: 'Drible da vaca', estrelas: 4,
    serve: 'Em velocidade, tocar a bola por um lado do marcador e passar correndo pelo outro.',
    contra: 'Marcador de frente a 2–4,5 m, com espaço atrás dele; atacante embalado.',
    comando: { gesto: 'toque', dir: 'diagFrente', mod: 'LB' },
    vRef: 6.5, entrada: [5, 8.3], saida: { rumo: 0.7, vel: 7.8 },
    fases: [
      { nome: 'toque', dur: 0.16,
        bola: [[0, 0.35, 0, 0.11], [0.65, 0.36, 0.05, 0.11], [1, 0.60, 0.18, 0.11]],
        toques: [{ u: 0.65, pe: 'R', parte: 'fora' }],
        corpo: { v: 6.8, rumo: -0.4, giro: -0.3 },
        pose: 'Toque com a parte de fora do pé direito na diagonal; o corpo já abre para o lado oposto; cabeça levanta para ver o espaço.' },
      { nome: 'contorna', dur: 0.80, livre: true,
        bola: [[0, 0.60, 0.18, 0.11], [0.4, 1.40, 1.20, 0.11], [1, 0.32, 0.23, 0.11]],
        corpo: { v: 7.8, rumo: 0.7, giro: 0.65 },
        pose: 'Pique pelo outro lado do marcador, ombro à frente para não ser travado, e curva de volta para a bola.' },
    ],
    protegido: [], vulneravel: [[0, 0.14]],
    fintas: [{ tipo: 'velocidade', lado: 0, t: 0.16, janela: [0.08, 0.28], forca: 0.6 }], contraBote: false, soltaBola: true,
    emendas: [{ para: 'corte', janela: [0.86, 1.08] }],
    reserva: 'finta_corpo',
    ia: { quando: ['frente'], dist: [2, 4.5], vel: [5, 9], peso: 0.4 },
    erro: { bola: [2.0, 0.4], txt: 'O toque sai na direção do marcador ou forte demais: bola a 2 m, de ninguém.' },
  },

  rolinho_pedalada: {
    id: 'rolinho_pedalada', nome: 'Rolinho com pedalada', estrelas: 4,
    serve: 'Rola a bola para um lado, pedala para o mesmo lado e sai para o outro: duas mentiras seguidas.',
    contra: 'Marcador de frente que acompanha bem o primeiro movimento.',
    comando: { gesto: 'duplo', dir: 'diagFrente', mod: 'LT' }, prefixo: 'rolinho', decisao: 0.20,
    vRef: 3, entrada: [0, 5], saida: { rumo: 0.52, vel: 6 },
    fases: [
      { nome: 'rola', dur: 0.22,
        bola: [[0, 0.35, 0, 0.11], [0.45, 0.32, 0.02, 0.11], [1, 0.30, -0.20, 0.11]],
        toques: [{ u: 0.45, pe: 'R', parte: 'sola', dur: 0.11 }],
        corpo: { v: 2.4, rumo: -0.35, giro: -0.1 },
        pose: 'Igual ao rolinho: sola direita rola a bola para a esquerda.' },
      { nome: 'pedala', dur: 0.26,
        bola: [[0, 0.30, -0.20, 0.11], [1, 0.34, -0.12, 0.11]],
        corpo: { v: 2.6, rumo: -0.35, giro: -0.3 },
        pose: 'A perna esquerda passa por cima da bola de dentro para fora; ombro esquerdo cai, bacia vai para a esquerda: parece que vai sair por ali.' },
      { nome: 'saida', dur: 0.19,
        bola: [[0, 0.34, -0.12, 0.11], [1, 0.35, 0.20, 0.11]],
        toques: [{ u: 0, pe: 'R', parte: 'dentro' }],
        corpo: { v: 6, rumo: 0.52, giro: 0.5 },
        pose: 'O pé esquerdo empurra o chão para a direita e a parte de dentro do pé direito leva a bola na diagonal direita.' },
    ],
    protegido: [[0.08, 0.20], [0.28, 0.48]], vulneravel: [[0.54, 0.67]],
    fintas: [{ tipo: 'lado', lado: -1, t: 0.14, janela: [0.04, 0.22], forca: 0.5 },
      { tipo: 'lado', lado: -1, t: 0.39, janela: [0.26, 0.50], forca: 0.75 }], contraBote: false,
    emendas: [{ para: 'corte', janela: [0.54, 0.80] }, { para: 'elastico', janela: [0.54, 0.80] }],
    reserva: 'rolinho',
    ia: { quando: ['frente'], dist: [1.2, 3], vel: [0, 5], peso: 0.5 },
    erro: { bola: [0.2, 0.9], txt: 'O toque de saída cruza demais: a bola foge 0,9 m para a direita.' },
  },

  // ======================= 5 ESTRELAS =======================
  letra: {
    id: 'letra', nome: 'Corte de letra', estrelas: 5,
    serve: 'Com a bola do lado do pé ruim, cortar com o pé bom passando a perna por trás da perna de apoio.',
    contra: 'Marcador que fecha o lado do pé bom ou espera o cruzamento.',
    comando: { gesto: 'toque', dir: 'ladoFraco', mod: 'LB' },
    vRef: 4, entrada: [1, 7], saida: { rumo: -1.2, vel: 5.2 },
    fases: [
      { nome: 'ajeita', dur: 0.20,
        bola: [[0, 0.35, 0, 0.11], [1, 0.30, -0.25, 0.11]],
        corpo: { v: 3, rumo: 0.15, giro: 0.25 },
        pose: 'A bola vai para a esquerda do corpo; o pé esquerdo pousa à direita dela; o corpo abre como para cruzar com o direito; braço esquerdo abre alto.' },
      { nome: 'cruza', dur: 0.12,
        bola: [[0, 0.30, -0.25, 0.11], [1, 0.32, -0.42, 0.11]],
        toques: [{ u: 0.5, pe: 'R', parte: 'dentro' }],
        corpo: { v: 2.6, rumo: -0.7, giro: -0.35 },
        pose: 'A perna direita passa por trás da esquerda, joelhos levemente dobrados, e a parte de dentro do pé direito empurra a bola mais para a esquerda; tronco inclina sobre a perna de apoio.' },
      { nome: 'saida', dur: 0.20,
        bola: [[0, 0.32, -0.42, 0.11], [1, 0.15, -0.39, 0.11]],
        corpo: { v: 5.2, rumo: -1.2, giro: -1.2 },
        pose: 'Desenrosca as pernas pousando o pé direito à frente e sai pela esquerda.' },
    ],
    protegido: [[0.18, 0.36]], vulneravel: [[0, 0.14], [0.40, 0.52]],
    fintas: [{ tipo: 'chute', lado: 0, t: 0.20, janela: [0.09, 0.30], forca: 0.55 }], contraBote: false,
    emendas: [{ para: 'corte', janela: [0.40, 0.66] }, { para: 'pedalada', janela: [0.40, 0.66] }],
    reserva: 'corte_atras',
    ia: { quando: ['lado', 'frente'], dist: [1, 3], vel: [2, 7], peso: 0.3 },
    erro: { bola: [0.2, -1.0], txt: 'O pé pega mal por trás da perna: a bola sai fraca para o lado e o jogador se enrosca.' },
  },

  elastico_invertido: {
    id: 'elastico_invertido', nome: 'Elástico invertido', estrelas: 5,
    serve: 'O elástico ao contrário: a parte de dentro mostra o lado do pé ruim, a de fora leva para o lado do pé bom.',
    contra: 'Marcador que já espera o elástico normal.',
    comando: { gesto: 'toque', dir: 'ladoForte', mod: 'LB' },
    vRef: 3, entrada: [0, 6], saida: { rumo: 0.95, vel: 6.2 },
    fases: [
      { nome: 'prepara', dur: 0.12,
        bola: [[0, 0.35, 0, 0.11], [1, 0.34, -0.02, 0.11]],
        corpo: { v: 2.4, rumo: 0, giro: -0.05 },
        pose: 'Bola à frente do pé direito, joelhos dobrados.' },
      { nome: 'dentro', dur: 0.14,
        bola: [[0, 0.34, -0.02, 0.11], [1, 0.36, -0.22, 0.11]],
        toques: [{ u: 0, pe: 'R', parte: 'dentro' }],
        corpo: { v: 2.4, rumo: -0.5, giro: -0.3 },
        pose: 'A parte de dentro do pé direito leva a bola para a esquerda; ombros e bacia vendem a esquerda.' },
      { nome: 'fora', dur: 0.10,
        bola: [[0, 0.36, -0.22, 0.11], [1, 0.36, 0.16, 0.11]],
        toques: [{ u: 0, pe: 'R', parte: 'fora' }],
        corpo: { v: 2.6, rumo: 0.7, giro: 0.55 },
        pose: 'O pé contorna a bola por cima e a parte de fora a traz para a direita; o pé esquerdo empurra o chão.' },
      { nome: 'saida', dur: 0.18,
        bola: [[0, 0.36, 0.16, 0.11], [1, 0.23, 0.32, 0.11]],
        corpo: { v: 6.2, rumo: 0.95, giro: 0.95 },
        pose: 'Arrancada para a direita, tronco baixo.' },
    ],
    protegido: [[0.16, 0.36]], vulneravel: [[0, 0.11], [0.42, 0.54]],
    fintas: [{ tipo: 'lado', lado: -1, t: 0.22, janela: [0.12, 0.32], forca: 0.85 }], contraBote: false,
    emendas: [{ para: 'corte', janela: [0.42, 0.68] }, { para: 'pedalada', janela: [0.42, 0.68] }],
    reserva: 'elastico',
    ia: { quando: ['frente', 'vindo'], dist: [1, 2.5], vel: [0, 6], peso: 0.6 },
    erro: { bola: [0.3, -0.8], txt: 'O toque de fora não pega: a bola fica do lado do primeiro toque.' },
  },

  chapeu_costas: {
    id: 'chapeu_costas', nome: 'Chapéu de costas', estrelas: 5,
    serve: 'De costas para o marcador colado, levantar a bola e jogá-la por cima da própria cabeça e da dele, e girar.',
    contra: 'Marcador colado nas costas (pivô recebendo de costas).',
    comando: { gesto: 'toque', dir: 'tras', mod: 'LB' },
    vRef: 1.5, entrada: [0, 3.5], saida: { rumo: PI, vel: 4.5 },
    fases: [
      { nome: 'levanta', dur: 0.18,
        bola: [[0, 0.35, 0, 0.11], [0.5, 0.34, 0.06, 0.11], [1, 0.30, 0.20, 0.40]], // (sobe ao lado do ombro: pelo meio, passava por dentro do peito)
        toques: [{ u: 0.5, pe: 'R', parte: 'bico' }],
        corpo: { v: 1, rumo: 0, giro: 0 },
        pose: 'O bico do pé direito entra por baixo da bola e a levanta enquanto o pé esquerdo dá um pulinho; braços abrem, costas contra o marcador.' },
      { nome: 'toca', dur: 0.10,
        bola: [[0, 0.30, 0.20, 0.40], [1, 0.20, 0.28, 0.85]],
        toques: [{ u: 0, pe: 'R', parte: 'peito' }],
        corpo: { v: 1, rumo: 0, giro: 0.3 },
        pose: 'Sem deixar cair, o peito do pé direito sobe e joga a bola para trás por cima da cabeça; tronco inclina à frente para abrir o arco.' },
      { nome: 'voo', dur: 1.10, livre: true, arco: true,
        bola: [[0, 0.20, 0.28, 0.85], [1, -0.45, 0, 0.11]],
        corpo: { v: 4.5, rumo: PI, giro: PI },
        pose: 'Gira para a direita por fora do marcador e corre para onde a bola vai cair.' },
      { nome: 'domina', dur: 0.12,
        bola: [[0, -0.45, 0, 0.11], [1, -0.40, 0, 0.11]],
        toques: [{ u: 0, pe: 'R', parte: 'peito' }],
        corpo: { v: 4.5, rumo: PI, giro: PI },
        pose: 'Amortece e segue.' },
    ],
    protegido: [[0.28, 0.94]], vulneravel: [[0, 0.18], [1.24, 1.50]],
    fintas: [{ tipo: 'altura', lado: 0, t: 0.26, janela: [0.16, 0.38], forca: 0.8 }], contraBote: true, soltaBola: true,
    emendas: [{ para: 'corte', janela: [1.40, 1.60] }],
    reserva: 'roleta',
    ia: { quando: ['costas'], dist: [0.4, 1.4], vel: [0, 3], peso: 0.4 },
    erro: { bola: [-0.6, 0], txt: 'A bola não passa por cima: bate na cabeça ou no ombro do marcador (choque com o corpo).' },
  },

  lambreta: {
    id: 'lambreta', nome: 'Lambreta', estrelas: 5,
    serve: 'Prender a bola entre os pés, rolá-la pela panturrilha e jogá-la com o calcanhar por cima da própria cabeça e do marcador.',
    contra: 'Marcador de frente a 1,5–3,5 m, vindo ou esperando; atacante em corrida moderada.',
    comando: { gesto: 'duplo', dir: 'frente', mod: 'LB' }, prefixo: 'chapeu', decisao: 0.22,
    vRef: 5, entrada: [3, 8], saida: { rumo: 0, vel: 4 },
    fases: [
      { nome: 'puxa', dur: 0.24,
        bola: [[0, 0.35, 0, 0.11], [1, 0.22, 0.06, 0.11]],
        toques: [{ u: 0.3, pe: 'R', parte: 'sola', dur: 0.15 }],
        corpo: { v: 2, rumo: 0, giro: 0 },
        pose: 'Igual ao chapéu: a sola direita puxa a bola para trás.' },
      { nome: 'prende', dur: 0.18,
        bola: [[0, 0.22, 0.06, 0.11], [1, -0.14, -0.06, 0.11]],
        toques: [{ u: 0, pe: 'R', parte: 'sola', dur: 0.16 }],
        corpo: { v: 2, rumo: 0, giro: 0 },
        pose: 'A sola continua e deixa a bola entre os pés, encostada no calcanhar do pé esquerdo, que está à frente; joelhos dobrados.' },
      { nome: 'sobe', dur: 0.14,
        bola: [[0, -0.14, -0.06, 0.11], [1, -0.36, -0.08, 0.36]],
        toques: [{ u: 0, pe: 'R', parte: 'peito' }],
        corpo: { v: 2, rumo: 0, giro: 0 },
        pose: 'O peito do pé direito rola a bola subindo pela parte de trás da perna esquerda; braços abertos.' },
      { nome: 'calcanhar', dur: 0.07,
        bola: [[0, -0.36, -0.08, 0.36], [1, -0.29, -0.07, 0.72]],
        toques: [{ u: 0, pe: 'L', parte: 'calcanhar' }],
        corpo: { v: 2, rumo: 0, giro: 0 },
        pose: 'O calcanhar esquerdo chuta para cima e para trás num pulinho, a bola sobe pelas costas; tronco inclina à frente.' },
      // (O corpo segue devagar: a bola sobe por trás das costas e só passa à frente
      // acima da cabeça; arrancando já, ela atravessava o quadril.)
      { nome: 'voo', dur: 1.27, livre: true, arco: true,
        bola: [[0, -0.29, -0.07, 0.72], [1, 0.50, 0, 0.11]],
        corpo: { v: 4, rumo: 0, giro: 0 },
        pose: 'Corre por um lado do marcador olhando a bola que passa por cima.' },
      { nome: 'domina', dur: 0.12,
        bola: [[0, 0.50, 0, 0.11], [1, 0.40, 0, 0.11]],
        toques: [{ u: 0, pe: 'R', parte: 'peito' }],
        corpo: { v: 4, rumo: 0, giro: 0 },
        pose: 'Amortece e segue.' },
    ],
    protegido: [[0.62, 1.50]], vulneravel: [[0, 0.42], [1.76, 2.02]],
    fintas: [{ tipo: 'altura', lado: 0, t: 0.63, janela: [0.50, 0.76], forca: 0.8 }], contraBote: true, soltaBola: true,
    emendas: [{ para: 'corte', janela: [1.90, 2.14] }],
    reserva: 'chapeu',
    ia: { quando: ['frente', 'vindo'], dist: [1.5, 3.5], vel: [3, 8], peso: 0.25 },
    erro: { bola: [-0.5, 0], txt: 'O calcanhar pega mal: a bola cai nas costas do próprio jogador.' },
  },
};

// ---------------------------------------------------------------------------
// MOVIMENTOS DE BASE (não são dribles, mas o drible vive deles)
// ---------------------------------------------------------------------------
// Já existem na simulação (carry.js, match.js). Estão aqui no mesmo formato
// para a animação e para servirem de referência de números.
export const BASE = {
  conducao: {
    id: 'conducao', nome: 'Toque de condução', estrelas: 0, base: true,
    serve: 'Levar a bola correndo: um toque por passada no trote, a cada duas no pique.',
    comando: { gesto: 'botao', botao: 'analogicoEsquerdo' },
    vRef: 5.6, entrada: [0, 8.3], saida: { rumo: 0, vel: 5.6 },
    fases: [{ nome: 'ciclo', dur: 0.30,
      bola: [[0, 0.35, 0, 0.11], [0.45, 0.47, 0, 0.11], [1, 0.35, 0, 0.11]],
      toques: [{ u: 0, pe: 'R', parte: 'peito' }],
      corpo: { v: 5.6, rumo: 0, giro: 0 },
      pose: 'Toque com o peito ou a parte de fora do pé no meio da passada; braços um pouco abertos; cabeça levanta a cada dois ou três toques.' }],
    protegido: [], vulneravel: [[0.10, 0.24]], fintas: [], emendas: [], reserva: null,
  },
  conducao_curta: {
    id: 'conducao_curta', nome: 'Condução curta', estrelas: 0, base: true,
    serve: 'Bola colada, passos curtos, para marcação em cima (LT segurado).',
    comando: { gesto: 'botao', botao: 'LT' },
    vRef: 3.9, entrada: [0, 4], saida: { rumo: 0, vel: 3.9 },
    // O toque fica no meio do ciclo (antes em u 0, com o pé ainda longe da
    // bola): o corpo alcança a bola, o pé a empurra e ela volta ao ponto.
    fases: [{ nome: 'ciclo', dur: 0.22,
      bola: [[0, 0.33, 0, 0.11], [0.45, 0.30, 0, 0.11], [0.75, 0.37, 0, 0.11], [1, 0.33, 0, 0.11]],
      toques: [{ u: 0.45, pe: 'R', parte: 'dentro' }],
      corpo: { v: 3.9, rumo: 0, giro: 0 },
      pose: 'Centro de gravidade baixo, braços abertos, toques com a parte de dentro e de fora alternando.' }],
    protegido: [], vulneravel: [[0.12, 0.20]], fintas: [], emendas: [], reserva: null,
  },
  toque_longo: {
    id: 'toque_longo', nome: 'Toque longo (espetar a bola)', estrelas: 0, base: true,
    serve: 'Espaço livre à frente: empurra a bola 3–5 m e corre atrás no pique.',
    comando: { gesto: 'botao', botao: 'RT-duas-vezes' },
    vRef: 7, entrada: [3, 8.3], saida: { rumo: 0, vel: 8.3 },
    fases: [
      // O toque vem no meio da fase (antes em u 0, com o pé longe da bola); a
      // duração total segue 0,98 s (a fase de corrida encolheu o que esta cresceu).
      { nome: 'toque', dur: 0.14,
        bola: [[0, 0.35, 0, 0.11], [0.55, 0.31, 0, 0.11], [1, 0.60, 0, 0.11]],
        toques: [{ u: 0.55, pe: 'R', parte: 'peito' }],
        corpo: { v: 7.5, rumo: 0, giro: 0 },
        pose: 'Toque firme com o peito do pé no meio da passada, sem quebrar o ritmo.' },
      { nome: 'corre', dur: 0.84, livre: true,
        bola: [[0, 0.60, 0, 0.11], [0.5, 1.90, 0, 0.11], [1, 0.40, 0, 0.11]],
        corpo: { v: 8.3, rumo: 0, giro: 0 },
        pose: 'Pique: joelho alto, tronco projetado, braços a 90°.' },
    ],
    protegido: [], vulneravel: [[0.10, 0.90]], fintas: [], emendas: [], reserva: null,
  },
  mudanca_ritmo: {
    id: 'mudanca_ritmo', nome: 'Mudança de ritmo', estrelas: 0, base: true,
    serve: 'Frear até o trote e explodir: o marcador acompanha a freada e perde a arrancada.',
    comando: { gesto: 'botao', botao: 'RT-solta-aperta' },
    vRef: 7, entrada: [4, 8.3], saida: { rumo: 0, vel: 8 },
    fases: [
      { nome: 'freia', dur: 0.25,
        bola: [[0, 0.35, 0, 0.11], [1, 0.30, 0, 0.11]],
        corpo: { v: 4, rumo: 0, giro: 0 },
        pose: 'Passos curtos, tronco recua um pouco, cabeça levanta.' },
      { nome: 'acelera', dur: 0.25,
        bola: [[0, 0.30, 0, 0.11], [1, 0.42, 0, 0.11]],
        toques: [{ u: 0, pe: 'R', parte: 'peito' }],
        corpo: { v: 8, rumo: 0, giro: 0 },
        pose: 'Joelho de apoio dobra e estende com força; tronco cai para a frente.' },
    ],
    protegido: [], vulneravel: [[0.30, 0.45]], fintas: [{ tipo: 'freio', lado: 0, t: 0.22, janela: [0.10, 0.30], forca: 0.35 }],
    emendas: [], reserva: null,
  },
  parada: {
    id: 'parada', nome: 'Parada com a sola', estrelas: 0, base: true,
    serve: 'Soltou o direcional: pisa na bola e para.',
    comando: { gesto: 'botao', botao: 'soltaAnalogicoEsquerdo' },
    vRef: 5, entrada: [0, 8.3], saida: { rumo: 0, vel: 0 },
    fases: [{ nome: 'pisa', dur: 0.18,
      bola: [[0, 0.35, 0, 0.11], [1, 0.30, 0.05, 0.11]],
      toques: [{ u: 0.6, pe: 'R', parte: 'sola' }],
      corpo: { v: 0, rumo: 0, giro: 0 },
      pose: 'Freada em dois passos, tronco recua, sola pousa na bola.' }],
    protegido: [], vulneravel: [[0, 0.10]], fintas: [], emendas: [], reserva: null,
  },
  protecao: {
    id: 'protecao', nome: 'Proteção de bola', estrelas: 0, base: true,
    serve: 'Marcador perto (LT): o corpo entre ele e a bola, bola no pé de longe.',
    comando: { gesto: 'botao', botao: 'LT-marcador-perto' },
    vRef: 2, entrada: [0, 3], saida: { rumo: 0.9, vel: 2.8 },
    fases: [
      { nome: 'vira', dur: 0.20,
        bola: [[0, 0.35, 0, 0.11], [1, 0.20, 0.25, 0.11]],
        toques: [{ u: 0.3, pe: 'R', parte: 'sola' }],
        corpo: { v: 1.5, rumo: 0.5, giro: 0.9 },
        pose: 'Vira de lado ou de costas para o marcador; base larga, joelhos dobrados.' },
      { nome: 'segura', dur: 0.40, segura: { min: 0.2, max: 3 },
        bola: [[0, 0.20, 0.25, 0.11], [1, 0.20, 0.25, 0.11]],
        toques: [{ u: 0, pe: 'R', parte: 'sola', dur: 0.4 }],
        corpo: { v: 2.8, rumo: 0.9, giro: 0.9 },
        pose: 'Braço do lado do marcador estendido e baixo (sente sem empurrar), ombro contra ele, bola na sola do pé de longe, cabeça olhando por cima do ombro.' },
    ],
    protegido: [[0.20, 0.50]], vulneravel: [[0, 0.12]], fintas: [], emendas: [], reserva: null,
  },
  arrasto: {
    id: 'arrasto', nome: 'Arrasto na virada', estrelas: 0, base: true,
    serve: 'Virada fechada: a bola vai presa ao pé e acompanha a curva.',
    comando: { gesto: 'botao', botao: 'viradaFechada' },
    vRef: 4, entrada: [0, 7], saida: { rumo: 1.4, vel: 4 },
    fases: [{ nome: 'virada', dur: 0.30,
      // O pé chega na bola em 0,06 s (antes em 0 s, longe dela) e a leva até o fim.
      bola: [[0, 0.35, 0, 0.11], [0.2, 0.34, 0.04, 0.11], [0.55, 0.29, 0.22, 0.11], [1, 0.07, 0.41, 0.11]],
      toques: [{ u: 0.2, pe: 'R', parte: 'dentro', dur: 0.22 }],
      corpo: { v: 4, rumo: 1.4, giro: 1.4 },
      pose: 'Corpo baixo e inclinado para dentro da curva, braço de dentro baixo, de fora alto.' }],
    protegido: [], vulneravel: [[0.10, 0.25]], fintas: [], emendas: [], reserva: null,
  },
};

// ---------------------------------------------------------------------------
// FUNÇÕES PURAS
// ---------------------------------------------------------------------------
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);

export const todos = () => ({ ...SKILLS, ...BASE });
export const skillPorId = (id) => SKILLS[id] || BASE[id] || null;

// Estrelas a partir do atributo dribbling (0..1). Com a distribuição de
// attributes.js num time médio: zagueiro ~1–2, meia ~2–3, atacante ~3–4, e o
// 5 só para o craque (talento bem acima) ou time forte. Usar o atributo SEM
// cansaço (p.attrs.dribbling), para a estrela não mudar no meio do jogo.
export const LIMIARES = [0.36, 0.48, 0.60, 0.74];
export function estrelasDe(dribbling) {
  let n = 1;
  for (const l of LIMIARES) if (dribbling >= l) n++;
  return n;
}

// Dribles que um jogador de N estrelas faz bem (estrelas ≤ N), do mais simples ao mais difícil.
export function dribblesPara(n) {
  return Object.values(SKILLS).filter((s) => s.estrelas <= n).sort((a, b) => a.estrelas - b.estrelas).map((s) => s.id);
}

// Duração de cada fase com o multiplicador de tempo e a espera das fases "segura".
function duracoes(sk, tempo = 1, segura = null) {
  return sk.fases.map((f) => (f.segura ? clamp(segura == null ? f.dur : segura, f.segura.min, f.segura.max) : f.dur * tempo));
}
export function duracao(sk, opts = {}) {
  return duracoes(sk, opts.tempo, opts.segura).reduce((a, b) => a + b, 0);
}

// Fase e fração u num instante t (s desde o começo do drible).
function faseEm(sk, t, opts) {
  const ds = duracoes(sk, opts.tempo, opts.segura);
  let t0 = 0;
  for (let i = 0; i < ds.length; i++) {
    if (t < t0 + ds[i] || i === ds.length - 1) return { i, u: clamp((t - t0) / ds[i], 0, 1), t0, dur: ds[i] };
    t0 += ds[i];
  }
  return { i: 0, u: 0, t0: 0, dur: ds[0] };
}

// Ponto da bola dentro de uma fase (u de 0 a 1), sem espelho.
function pontoNaFase(fase, u, dur) {
  const p = fase.bola;
  let k = 0;
  while (k < p.length - 2 && u > p[k + 1][0]) k++;
  const a = p[k], b = p[k + 1];
  const w = b[0] > a[0] ? clamp((u - a[0]) / (b[0] - a[0]), 0, 1) : 1;
  let h;
  if (fase.arco) {
    // Bola no ar: entre o primeiro e o último ponto ela segue a gravidade
    // (a curva exata de um lançamento que sai de h0 e chega em h1 em "dur").
    const h0 = p[0][3], h1 = p[p.length - 1][3];
    h = lerp(h0, h1, u) + (G / 2) * (u * dur) * ((1 - u) * dur);
  } else h = lerp(a[3], b[3], w);
  return [lerp(a[1], b[1], w), lerp(a[2], b[2], w), h];
}

// Posição da bola pedida pelo drible no instante t, no referencial de entrada.
// opts: { espelho (lado esquerdo), tempo (multiplica as durações), segura (s) }.
// A simulação NÃO usa isto para pôr a bola no lugar: só como mira dos toques.
export function bolaNoInstante(sk, t, opts = {}) {
  const { i, u, dur } = faseEm(sk, t, opts);
  const f = sk.fases[i];
  const [x, s, h] = pontoNaFase(f, u, dur);
  return { f: x, s: opts.espelho ? -s : s, h, fase: i, nome: f.nome, livre: !!f.livre, arco: !!f.arco };
}

// Velocidade da bola em relação ao corpo (m/s) no referencial de entrada: a
// derivada do caminho. Serve às conferências das fichas (tools/dribles.html).
export function velocidadeDaBola(sk, t, opts = {}, dt = 1 / 240) {
  const T = duracao(sk, opts);
  const t1 = Math.min(T, t + dt), t0 = t1 - dt;
  const a = bolaNoInstante(sk, Math.max(0, t0), opts), b = bolaNoInstante(sk, t1, opts);
  return { vf: (b.f - a.f) / dt, vs: (b.s - a.s) / dt, vh: (b.h - a.h) / dt };
}

// O que o corpo pede no instante t: velocidade, rumo do movimento e giro do tronco
// da fase, em relação ao rumo de entrada.
export function corpoNoInstante(sk, t, opts = {}) {
  const { i } = faseEm(sk, t, opts), c = sk.fases[i].corpo, sg = opts.espelho ? -1 : 1;
  return { v: c.v, rumo: sg * c.rumo, giro: sg * c.giro, fase: i };
}

// ---- o corpo que obedece à ficha ----
// O drible anda com a mesma conta da corrida (motion.js), com a força e o giro de
// um gesto: a ficha pede, o corpo leva o tempo dele para chegar. Daqui saem o
// passo da simulação, a previsão dos toques e os pés da animação: um caminho só.

// Corpo de um drible que começa com vIn m/s no rumo h0. top: velocidade máxima;
// forca: 1 = a de um jogador médio. ex, ez: velocidade a mais pedida pela partida
// (m/s); guina: quanto a saída se inclina (rad) a partir da fase guinaF.
export function corpoDoDrible(def, opts, h0, vIn, top = PLAYER.sprintSpeed, forca = 1) {
  const F = PLAYER.sklForca * forca, L = toquesDe(def, opts);
  return {
    def, opts, h0, vIn, top, k: Math.min(vIn, def.entrada[1]) / def.vRef, f1: L.length ? L[0].fase : 0, ex: 0, ez: 0, guina: 0, guinaF: 0,
    K: { go: 1.12 * F, brake: F, lat: 1.06 * F, passo: PLAYER.sklPasso, livre: true },
    teto: def.fases.some((f) => Math.abs(f.corpo.giro) > 3.3) ? PLAYER.sklGiroVolta : PLAYER.sklGiro, tx: 0, tz: 0,
  };
}

// Um passo do corpo o (x, z, vx, vz, ax, az, facing, w), o que termina no instante t.
export function andaNoDrible(o, S, t) {
  const c = corpoNoInstante(S.def, t - SIM_DT / 2, S.opts), g = c.fase >= S.guinaF ? S.guina : 0, a = S.h0 + c.rumo + g;
  // Os números da ficha são para vRef: valem na proporção da entrada. O ganho tem
  // teto; vindo devagar, do primeiro toque em diante a arrancada ainda é arrancada.
  const k = c.fase >= S.f1 ? Math.max(S.k, PLAYER.sklKMin) : S.k;
  // Na última fase ele arranca: até a velocidade da ficha, se ela é a da entrada mais o ganho.
  const sai = c.fase === S.def.fases.length - 1 ? Math.min(c.v, S.vIn + PLAYER.sklGanho) : 0;
  const v = Math.min(Math.max(sai, Math.min(c.v * k, Math.max(c.v, S.vIn + Math.min(PLAYER.sklGanho, Math.max(0, c.v - S.def.vRef))))), S.top);
  S.tx = Math.cos(a) * v + S.ex; S.tz = Math.sin(a) * v + S.ez;
  avanca(o, S.tx, S.tz, S.K, SIM_DT);
  // (O rumo não dá a volta em ±π durante o drible: a roleta gira sempre para o mesmo lado.)
  gira(o, o.facing + clamp(S.h0 + c.giro + g - o.facing, -2.5, 2.5), 1, SIM_DT, S.teto, PLAYER.sklGiroPasso);
}

// O caminho do corpo do instante t ao fim do drible, passo a passo, em C (índice 0 = agora).
const EC = { x: 0, z: 0, vx: 0, vz: 0, ax: 0, az: 0, facing: 0, w: 0 }, CAMPOS = Object.keys(EC);
export function caminhoDoDrible(o, S, t, C = {}) {
  const n = Math.max(1, Math.ceil((duracao(S.def, S.opts) - t) / SIM_DT) + 1);
  if (!C.x || C.x.length <= n) for (const c of CAMPOS) C[c] = new Float64Array(n + 24);
  for (const c of CAMPOS) C[c][0] = EC[c] = o[c];
  C.t0 = t; C.n = n;
  for (let i = 1; i <= n; i++) { andaNoDrible(EC, S, t + i * SIM_DT); for (const c of CAMPOS) C[c][i] = EC[c]; }
  return C;
}

// Toques com o tempo absoluto (já com espelho e tempo).
export function toquesDe(sk, opts = {}) {
  const ds = duracoes(sk, opts.tempo, opts.segura);
  const out = [];
  let t0 = 0, ant = null;
  sk.fases.forEach((f, i) => {
    for (const c0 of f.toques || []) {
      // alt: o mesmo toque com o outro pé (para não cair no pé ruim).
      const c = (opts.alt && sk.alt && sk.alt.find((x) => x.fase === i && x.u === c0.u)) || c0;
      const pe = opts.espelho ? (c.pe === 'R' ? 'L' : 'R') : c.pe;
      const t = t0 + c0.u * ds[i], e = { t, fase: i, pe, parte: c.parte, dur: c0.dur || 0 };
      // fim: quando o pé larga a bola (a sola fica nela até o toque de sola seguinte
      // do mesmo pé e, na fase "segura", até ela acabar).
      e.fim = c0.dur ? (f.segura ? t0 + ds[i] : t + c0.dur * (opts.tempo ?? 1)) : t;
      if (ant && ant.parte === 'sola' && c.parte === 'sola' && ant.pe === pe && t - ant.fim < 0.07 * (opts.tempo ?? 1)) ant.fim = t;
      out.push(e); ant = e;
    }
    t0 += ds[i];
  });
  return out;
}

// Em que janela o drible está no instante t (para o bote).
export function janelaEm(sk, t, opts = {}) {
  const k = opts.tempo || 1, prot = opts.protecao == null ? 1 : opts.protecao;
  // Protegido encolhe em volta do centro quando a proteção é menor (cercado, acima do nível).
  for (const [a, b] of sk.protegido || []) {
    const c = (a + b) / 2, h = (b - a) / 2 * prot;
    if (t >= (c - h) * k && t <= (c + h) * k) return 'protegido';
  }
  for (const [a, b] of sk.vulneravel || []) if (t >= a * k && t <= b * k) return 'vulneravel';
  return null;
}

// Efeito no bote de quem acerta a bola no instante t do drible. Mantém a regra
// do jogo: o bote no tempo certo tem chance real. 'passa' = o defensor passa
// direto (janela protegida); nas janelas vulneráveis a chance do bote sobe.
export function efeitoNoBote(sk, t, opts = {}) {
  const j = janelaEm(sk, t, opts);
  if (j === 'protegido') return { estado: 'passa', bonus: 0 };
  if (j === 'vulneravel') return { estado: 'normal', bonus: 0.12 };
  return { estado: 'normal', bonus: 0 };
}

// O que cada tipo de finta faz com o defensor da IA que cai nela.
//  desloc: quanto ele é empurrado (por velocidade) para o lado/à frente (m)
//  trava: quanto tempo fica sem poder dar o bote nem mudar de rumo (s)
// O deslize de lado e o recuo do chute vão em sino (match.js, updateAction):
// começam e terminam parados. O de lado era 0,9 m em 0,35 s de velocidade
// constante, um tranco que a passada não acompanhava.
export const EFEITO_FINTA = {
  lado: { desloc: 0.65, trava: 0.35 },
  freio: { desloc: 0, trava: 0.30, freia: 0.3 },
  chute: { desloc: 0.2, trava: 0.45 },
  altura: { desloc: 0, trava: 0.50 },
  velocidade: { desloc: 0.6, trava: 0.30 },
};

// Chance de um defensor da IA cair numa finta, avaliada no pico dela.
//  ang: ângulo entre o rumo do atacante e a direção até o defensor (0 = bem na frente)
//  dist: distância (m) · leitura: 0..1 (desarme e nível) · cercando: está cercando
//  engana: multiplicador da execução (execucao().engana) · t: instante em que o
//  defensor começou a reagir (quanto mais perto do pico, mais ele cai)
export function chanceFinta(finta, { ang = 0, dist = 2, leitura = 0.5, cercando = false, engana = 1, t = null } = {}) {
  const angF = clamp(Math.cos(ang) * 1.25, 0, 1);
  const distF = dist < 0.6 ? 0.4 : dist < 1.2 ? lerp(0.4, 1, (dist - 0.6) / 0.6) : dist <= 3.2 ? 1 : dist < 5 ? lerp(1, 0, (dist - 3.2) / 1.8) : 0;
  let tempoF = 1;
  if (t != null) {
    const [a, b] = finta.janela;
    tempoF = t < a || t > b ? 0 : 1 - Math.abs(t - finta.t) / Math.max(1e-3, (b - a));
  }
  const p = finta.forca * engana * angF * distF * tempoF * (1 - 0.6 * leitura) * (cercando ? 0.5 : 1);
  return clamp(p, 0, 0.95);
}

// Como o drible sai, dado o jogador.
//  estrelas: do jogador · dribbling: atributo com cansaço · fraco: usando o pé ruim
//  weakFoot: qualidade do pé ruim (attributes.js) · pressao: 0..1 (execution.js)
//  cercado: marcador cercando de frente
// Devolve: tempo (multiplica durações), chanceErro, engana (multiplica a força
// das fintas) e protecao (multiplica as janelas protegidas).
export function execucao(sk, { estrelas = 3, dribbling = 0.5, fraco = false, weakFoot = 0.6, pressao = 0, cercado = false } = {}) {
  const q = clamp((dribbling - 0.3) / 0.5, 0, 1);
  const acima = Math.max(0, sk.estrelas - estrelas);
  const ruim = fraco ? 1 - weakFoot : 0;
  const tempo = (1.08 - 0.14 * q) * (1 + 0.25 * acima) * (1 + 0.2 * ruim);
  const chanceErro = clamp(0.03 + 0.06 * (sk.estrelas / 5) * (1 - q) + 0.3 * acima + 0.35 * ruim + 0.12 * pressao * (sk.estrelas / 5), 0, 0.9);
  const engana = (0.7 + 0.5 * q) * (acima ? 0.5 : 1) * (fraco ? 0.85 : 1) * (cercado ? 0.6 : 1);
  const protecao = (cercado ? 0.5 : 1) * (acima ? 0.6 : 1);
  return { tempo, chanceErro, engana, protecao, acima };
}

// Direção do empurrão em relação ao corpo. ang em radianos (0 = frente,
// positivo = direita). Cinco setores de 45°, espelhados.
export function setorDe(ang) {
  const a = Math.abs(ang), lado = ang >= 0 ? 1 : -1;
  const d = 22.5 * PI / 180;
  if (a < d) return { dir: 'frente', lado };
  if (a < 3 * d) return { dir: 'diagFrente', lado };
  if (a < 5 * d) return { dir: 'lado', lado };
  if (a < 7 * d) return { dir: 'diagTras', lado };
  return { dir: 'tras', lado };
}

// Ângulo do empurrão em relação ao corpo, a partir do vetor no mundo (x, z) e
// do rumo do corpo (facing, como em player.js). Mesmo sinal de lado de carry.js.
export function anguloRelativo(x, z, facing) {
  const fx = Math.cos(facing), fz = Math.sin(facing);
  return Math.atan2(fx * z - fz * x, fx * x + fz * z);
}

const chaveComando = (c) => [c.gesto, c.dir || '', c.mod || '', c.botao || ''].join('|');
export { chaveComando };

// Resolve um comando para um drible.
//  gesto: 'toque' | 'duplo' | 'segurar' | 'meiaLua'
//  ang: direção do (primeiro) empurrão em relação ao corpo; ou x, z, facing
//  ladoGiro: na meia-lua, o lado por onde o analógico passou (+1 direita)
//  mods: { LT, RB, LB, chute } · estrelas · peBom: 'R' | 'L'
// Devolve { id, pedido, espelho, pe, fraco, alt, acimaDoNivel, lado } ou null.
export function resolverComando({ gesto = 'toque', ang, x, z, facing, ladoGiro, mods = {}, estrelas = 3, peBom = 'R' } = {}) {
  const a = ang != null ? ang : anguloRelativo(x, z, facing);
  const { dir, lado: ladoSetor } = setorDe(a);
  // Precedência dos modificadores: chute carregando > LB > RB > LT.
  const mod = mods.chute ? 'chute' : mods.LB ? 'LB' : mods.RB ? 'RB' : mods.LT ? 'LT' : null;
  let lado = gesto === 'meiaLua' && ladoGiro ? Math.sign(ladoGiro) : ladoSetor;
  // Lado do pé forte/fraco: só faz sentido nas direções laterais.
  const forte = peBom === 'R' ? 1 : -1;
  const procura = (m) => {
    for (const sk of Object.values(SKILLS)) {
      const c = sk.comando;
      if (c.gesto !== gesto || (c.mod || null) !== m) continue;
      if (c.dir === dir) return sk;
      if (dir === 'lado' && c.dir === (lado === forte ? 'ladoForte' : 'ladoFraco')) return sk;
    }
    return null;
  };
  // Combinação sem drible (casa vazia): vale o mesmo gesto sem modificador.
  let sk = procura(mod) || (mod ? procura(null) : null);
  if (!sk) return null;
  const pedido = sk.id;
  // Duas estrelas ou mais acima do nível: sai a reserva (o que ele sabe fazer
  // para o mesmo lado). Uma acima: tenta, pior (ver execucao).
  while (sk.estrelas > estrelas + 1 && sk.reserva) sk = SKILLS[sk.reserva];
  while (sk.estrelas > estrelas && sk.id !== pedido && sk.reserva) sk = SKILLS[sk.reserva];
  // Lado da saída. Nas direções laterais, o do empurrão. Para a frente ou para
  // trás sem puxar de lado (e nos dribles de saída reta), o que põe o toque
  // decisivo no pé bom. ladoForte/ladoFraco: definido pelo pé bom.
  const canon = Math.sign(sk.saida.rumo) || 0;
  const peCanon = sk.pePrincipal || 'R';
  const reto = (dir === 'frente' || dir === 'tras') && gesto !== 'meiaLua' && Math.abs(Math.sin(a)) < 0.12;
  let espelho;
  if (sk.comando.dir === 'ladoForte' || sk.comando.dir === 'ladoFraco') espelho = peBom === 'L';
  else if (canon === 0 || reto) espelho = peCanon !== peBom;
  else espelho = lado !== canon;
  let pe = espelho ? (peCanon === 'R' ? 'L' : 'R') : peCanon;
  let fraco = pe !== peBom, alt = false;
  if (fraco && sk.alt) { alt = true; pe = peBom; fraco = false; }
  return { id: sk.id, pedido, espelho, pe, fraco, alt, acimaDoNivel: sk.estrelas > estrelas, lado: espelho ? -1 : 1 };
}

// Compostos: um drible em andamento vira outro quando chega o resto do gesto
// antes do ponto de decisão (o começo dos dois é igual, então não há salto).
//  evento: 'duplo' (segundo empurrão na mesma direção) | 'segurar' | 'meiaLua'
export function promover(idAtual, t, evento, estrelas = 5) {
  for (const sk of Object.values(SKILLS)) {
    if (sk.prefixo !== idAtual || sk.comando.gesto !== evento) continue;
    if (t > sk.decisao + 1e-9) return null;
    if (sk.estrelas > estrelas + 1) return null; // não sabe: segue o drible simples
    return sk.id;
  }
  return null;
}

// Emenda: pode sair "para" agora (t s desde o começo do drible atual)?
export function podeEmendar(idAtual, para, t) {
  const sk = SKILLS[idAtual];
  if (!sk) return false;
  return sk.emendas.some((e) => e.para === para && t >= e.janela[0] && t <= e.janela[1]);
}

// Escolha da IA. sit: { marcador: 'frente'|'colado'|'costas'|'lado'|'vindo'|null,
// dist, vel, ladoLivre (-1, 0, 1), perto do gol: gol }. Teto de estrelas por
// nível: o fácil só usa o simples; o difícil usa tudo o que o jogador sabe.
export const TETO_IA = { easy: 2, normal: 4, hard: 5 };
export function escolherDribleIA(sit, estrelas, dificuldade = 'normal', rng, ultimo = null) {
  if (!sit || !sit.marcador) return null;
  const teto = Math.min(estrelas, TETO_IA[dificuldade] || 4);
  const cands = [];
  for (const sk of Object.values(SKILLS)) {
    const ia = sk.ia;
    if (!ia || sk.estrelas > teto || !ia.quando.includes(sit.marcador)) continue;
    if (sit.dist < ia.dist[0] || sit.dist > ia.dist[1] || sit.vel < ia.vel[0] || sit.vel > ia.vel[1]) continue;
    if (ia.gol && !sit.gol) continue;
    let w = ia.peso;
    // Fácil prefere o simples; difícil gosta do drible mais caro que domina.
    w *= dificuldade === 'easy' ? 1.4 - 0.2 * sk.estrelas : dificuldade === 'hard' ? 1 + 0.12 * sk.estrelas : 1;
    if (sk.id === ultimo) w *= 0.3; // variedade: não repete o mesmo seguido
    if (w > 0) cands.push([sk, w]);
  }
  if (!cands.length) return null;
  let r = rng() * cands.reduce((a, c) => a + c[1], 0);
  let pick = cands[cands.length - 1][0];
  for (const [sk, w] of cands) { if ((r -= w) <= 0) { pick = sk; break; } }
  // Lado: para onde há espaço; sem preferência, o do pé bom sair bem.
  const lado = sit.ladoLivre ? sit.ladoLivre : (rng() < 0.5 ? 1 : -1);
  return { id: pick.id, lado };
}

// Chance de a IA tentar um drible numa decisão com marcador perto.
export function vontadeDeDriblar(estrelas, dificuldade = 'normal') {
  const base = { easy: 0.15, normal: 0.3, hard: 0.38 }[dificuldade] || 0.3;
  return clamp(base * (0.55 + 0.15 * estrelas), 0, 0.6);
}

// Texto do comando para a legenda.
const NOME_DIR = { frente: 'para a frente', diagFrente: 'na diagonal à frente', lado: 'para o lado', diagTras: 'na diagonal para trás',
  tras: 'para trás', ladoForte: 'para o lado do pé bom', ladoFraco: 'para o lado do pé ruim' };
const MOD_PAD = { LT: 'LT + ', RB: 'RB + ', LB: 'LB + ', chute: 'chute segurado + ' };
const MOD_TEC = { LT: 'H + ', RB: 'O + ', LB: 'P + ', chute: 'K segurado + ' };
export function textoComando(c, aparelho = 'pad') {
  if (c.gesto === 'botao') return c.botao;
  const m = (aparelho === 'pad' ? MOD_PAD : MOD_TEC)[c.mod] || '';
  const d = NOME_DIR[c.dir] || '';
  if (aparelho === 'pad') {
    if (c.gesto === 'toque') return `${m}analógico direito ${d}`;
    if (c.gesto === 'duplo') return `${m}dois empurrões ${d}`;
    if (c.gesto === 'segurar') return `${m}segure o analógico direito ${d}`;
    if (c.gesto === 'meiaLua') return `${m}meia-lua de trás para a frente, pelo lado da saída`;
  } else {
    const dirTec = { frente: 'frente', diagFrente: 'diagonal à frente', lado: 'lado', diagTras: 'diagonal para trás', tras: 'trás', ladoForte: 'lado do pé bom', ladoFraco: 'lado do pé ruim' }[c.dir];
    if (c.gesto === 'toque') return `${m}U + ${dirTec}`;
    if (c.gesto === 'duplo') return `${m}U + ${dirTec}, duas vezes`;
    if (c.gesto === 'segurar') return `${m}U + ${dirTec}, segurando`;
    if (c.gesto === 'meiaLua') return `${m}U segurado, rolar trás → lado → frente`;
  }
  return '';
}

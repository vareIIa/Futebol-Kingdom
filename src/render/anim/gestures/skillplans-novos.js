// Planos dos pés dos dribles de src/sim/skills-novos.js. O vocabulário (pisa, junto, via...), a
// versão canônica e o que o gerador faz sozinho estão em skillplans.js, que chama planosNovos com
// ele e junta estes planos aos outros.

export function planosNovos({ ap, pisa, junto, via, desce, contorno, abre }) {
  // Começos em comum, os mesmos das fichas.
  // Rolinho: a sola direita passa por cima da bola e a leva para a esquerda.
  const rola = () => pisa('L', 0, 0.155, { s: -0.04 });
  // Puxada com a sola antes de levantar a bola: o esquerdo ao lado dela.
  const puxa = (b = 0.275) => junto('L', 0.02, b, -0.22, -0.2, 0.14);
  // Pé que faz embaixada parado: o outro fica no chão debaixo do corpo.
  const fica = (pe, a, b, o = {}) => ap(pe, a, b, 'corpo', -0.03, pe === 'R' ? 0.12 : -0.12, { at: a, ...o });
  const agacha = [[0, 0], [0.12, 0.1], [0.24, 0.07], [0.42, 0]];
  const parado = { abd: [[0, 0.12], [2, 0.12]], drop: [[0, 0.02], [2, 0.02]] };

  return {
    // ======================= 1 estrela =======================
    // O pé vai por cima da bola, abre para fora sem encostar e volta: é o outro que toca.
    finta_pe: {
      pes: [
        pisa('L', 0, 0.23, { at: 0.16, s: -0.05 }), via('R', 0.08, 'bola', -0.12, -0.04, 0.15), via('R', 0.14, 'bola', 0.08, 0, 0.27), via('R', 0.19, 'bola', 0.04, 0.2, 0.15),
        pisa('R', 0.24, 0.385), pisa('L', 0.42, 0.55), pisa('R', 0.55, 0.68),
      ],
      acentos: { drop: desce(0.1, 0.22, 0.32, 0.5, 0.08), shL: [[0.04, 0], [0.15, 0.25], [0.28, 0]] },
    },
    // Abre o corpo e a perna como quem vai bater de chapa, e a parte de dentro só ajeita para o outro lado.
    abre_finta: {
      pes: [
        junto('L', 0.02, 0.29, -0.14, -0.25, 0.21, { yaw1: -0.5 }), via('R', 0.12, 'corpo', -0.34, 0.24, 0.3),
        pisa('R', 0.3, 0.43), pisa('L', 0.41, 0.55), pisa('R', 0.55, 0.68),
      ],
      acentos: { drop: desce(0.1, 0.24, 0.36, 0.52, 0.11), lean: [[0.02, 0], [0.12, -0.04], [0.22, -0.12], [0.36, 0]], shL: [[0.02, 0], [0.12, 0.45], [0.26, 0]], abA: [[0.02, 0], [0.12, -0.2], [0.26, 0]] },
    },
    // Puxa com a sola, enfia o bico embaixo e segue com a bola no peito do pé até a altura do joelho.
    levantada: {
      pes: [junto('L', 0, 0.185, -0.2, -0.2, 0.07), junto('L', 0.25, 0.43, -0.2, -0.2, 0.3), pisa('R', 0.43, 0.56), pisa('L', 0.55, 0.68)],
      toques: { 0: { ate: 0.21 } },
      acentos: { lean: [[0, 0], [0.12, -0.1], [0.26, 0.08], [0.44, 0]], drop: agacha, abd: [[0, 0], [0.14, 0.15], [0.32, 0.3], [0.5, 0]] },
    },
    // Cavadinha para si mesmo: o bico entra embaixo e ele já corre para onde ela cai.
    toquinho: {
      pes: [pisa('L', 0, 0.165, { s: -0.03 }), pisa('R', 0.2, 0.335), pisa('L', 0.37, 0.49)],
      fim: 0.36,
      acentos: { drop: desce(0.06, 0.12, 0.24, 0.4, 0.09), lean: [[0, 0], [0.12, 0.04], [0.24, -0.05], [0.4, 0]] },
    },
    toquinho_lado: {
      pes: [pisa('L', 0, 0.2, { s: -0.04, yaw1: -0.6 }), pisa('R', 0.21, 0.345), pisa('L', 0.35, 0.48)],
      fim: 0.35,
      acentos: { drop: desce(0.06, 0.16, 0.28, 0.42, 0.1), roll: [[0.04, 0], [0.16, -0.08], [0.32, 0]] },
    },
    // Um pé em cima da bola, o peito aberto e a mão chamando.
    provoca: {
      pes: [junto('L', 0.04, 0.98, -0.3, -0.24, 0.2, { yaw: -0.25 }), pisa('R', 1.0, 1.12), pisa('L', 1.12, 1.25)],
      acentos: {
        lean: [[0.08, 0], [0.26, 0.09], [0.84, 0.09], [1, 0]], twist: [[0.1, 0], [0.28, 0.12], [0.84, 0.12], [1, 0]], abd: [[0.1, 0], [0.3, 0.25], [0.84, 0.25], [1, 0]],
        shR: [[0.18, 0], [0.32, 1.05], [0.42, 0.85], [0.52, 1.1], [0.62, 0.85], [0.72, 1.05], [0.9, 0]], elR: [[0.18, 0], [0.32, 0.25], [0.42, 1], [0.52, 0.25], [0.62, 1], [0.72, 0.25], [0.9, 0]],
        head: [[0.1, 0], [0.26, -0.15], [0.84, -0.15], [1, 0]], nod: [[0.1, 0], [0.26, 0.4], [0.84, 0.4], [1, 0]], shift: [[0.1, 0], [0.28, -0.05], [0.84, -0.05], [1, 0]],
      },
    },
    // Freia inteiro com a sola em cima da bola e levanta a cabeça.
    pisada: {
      pes: [pisa('L', 0.03, 0.49, { at: 0.26, k: 0.5, s: -0.05 }), pisa('R', 0.48, 0.62)],
      acentos: { drop: [[0, 0], [0.1, 0.09], [0.2, 0.1], [0.32, 0.03], [0.5, 0]], abd: abre(0.12, 0.34, 0.08), nod: [[0.16, 0], [0.28, 0.3], [0.38, 0.3], [0.5, 0]] },
    },
    // Embaixadas: a bola sobe até a coxa e cai no outro pé.
    embaixadinha: {
      pes: [junto('L', 0, 0.735, -0.3, -0.19, 0.14), fica('R', 0.5, 1.1)],
      toques: { 0: { ate: 0.21 } },
      acentos: { lean: [[0, 0], [0.12, -0.08], [0.3, 0.04], [0.5, 0]], drop: agacha, abd: [[0, 0], [0.14, 0.12], [0.4, 0.22], [1, 0.12]] },
    },
    embaixada: { pes: [fica('R', 0, 0.415), fica('L', 0.16, 0.95)], acentos: parado },
    embaixada_fim: { pes: [fica('R', 0, 0.27), pisa('L', 0.14, 0.42), pisa('R', 0.43, 0.56), pisa('L', 0.56, 0.69)], acentos: { abd: [[0, 0.12], [0.5, 0]] } },
    levanta_voleio: { pes: [fica('L', 0, 0.24), pisa('R', 0.16, 0.32)], acentos: { abd: [[0, 0.12], [0.14, 0.25]] } },

    // ======================= 2 estrelas =======================
    // Ameaça ir por cima da bola, a sola cai nela e a traz por baixo do corpo, que gira junto.
    finta_frente_vira: {
      pes: [
        pisa('R', 0, 0.09), via('R', 0.17, 'bola', 0.1, 0.05, 0.34), pisa('L', 0.13, 0.5, { at: 0.36, k: 0.8, s: -0.05, yaw: 0.05, yaw1: 1.1 }),
        pisa('R', 0.465, 0.575, { yaw: 2.7 }), pisa('L', 0.57, 0.715), pisa('R', 0.735, 0.87), pisa('L', 0.87, 1),
      ],
      acentos: { drop: desce(0.1, 0.38, 0.55, 0.8, 0.13), abd: abre(0.2, 0.42, 0.18), lean: [[0.02, 0], [0.13, -0.12], [0.24, 0.05], [0.4, -0.08], [0.64, 0]] },
    },
    // Bica alto e espera embaixo dela, olhando para cima.
    chute_alto: {
      pes: [fica('L', 0, 1.7), fica('R', 0.18, 1.09)],
      acentos: { abd: [[0, 0.2], [0.3, 0.35], [1, 0.3], [1.25, 0.12]], lean: [[0, 0], [0.12, 0.1], [0.4, 0.06], [1.1, 0]], drop: [[0, 0.02], [0.8, 0.02], [1.1, 0.06], [1.25, 0.02]] },
    },

    // ======================= 3 estrelas =======================
    // Passa da bola; o calcanhar direito a devolve e o esquerdo, que vem atrás, a empurra por dentro.
    calcanhar_frente: {
      pes: [pisa('L', 0, 0.135), pisa('R', 0.235, 0.355), pisa('L', 0.36, 0.48), pisa('R', 0.48, 0.6), pisa('L', 0.61, 0.73)],
      acentos: { drop: desce(0.08, 0.2, 0.32, 0.5, 0.09), lean: [[0.02, 0], [0.14, 0.04], [0.3, -0.1], [0.5, 0]] },
    },
    // Matada no peito parado: tronco para trás, braços abertos, e ela desce para o pé.
    peito_ar: {
      pes: [fica('L', 0, 1.9), fica('R', 0.18, 1.27)],
      acentos: {
        lean: [[0.1, 0], [0.5, 0.06], [0.68, 0.34], [0.8, 0.3], [1.05, 0]], abd: [[0, 0.15], [0.45, 0.3], [0.7, 0.75], [0.95, 0.3], [1.3, 0.12]],
        drop: [[0, 0.02], [0.55, 0.02], [0.7, 0.05], [0.82, 0.09], [1.1, 0.02]], fwdS: [[0.5, 0], [0.7, 0.05], [1, 0]], shL: [[0.45, 0], [0.7, 0.3], [1, 0]], shR: [[0.45, 0], [0.7, 0.3], [1, 0]],
      },
    },

    // ======================= 4 estrelas =======================
    // Calcanhar com calcanhar em pleno pique: a bola volta e já é jogada longe à frente.
    calcanhar_duplo: {
      pes: [pisa('L', 0, 0.125), pisa('R', 0.205, 0.325), via('L', 0.283, 'bola', -0.12, -0.21, 0.16), pisa('L', 0.33, 0.45, { s: -0.17 })],
      fim: 0.345,
      acentos: { drop: desce(0.06, 0.18, 0.3, 0.44, 0.08), lean: [[0.02, 0], [0.12, 0.04], [0.28, -0.12], [0.5, 0]] },
    },
    // Meia roleta e um pouco mais: gira por cima da bola para um lado e sai pelo outro.
    giro: {
      pes: [
        junto('L', 0.05, 0.33, -0.2, -0.19, 0.15, { yaw: 0, yaw1: 0.9 }), ap('R', 0.4, 0.56, 'giro', 0.02, 0.03, { at: 0.46, yaw: 1.9, yaw1: 4.1 }),
        ap('L', 0.585, 0.785, 'giro', 0.06, 0, { at: 0.66, yaw: 4, yaw1: 4.8 }), pisa('R', 0.825, 0.955), pisa('L', 0.95, 1.08),
      ],
      acentos: { drop: desce(0.1, 0.36, 0.62, 0.84, 0.13), abd: [[0.04, 0], [0.16, 0.4], [0.48, 0.45], [0.64, 0.15], [0.8, 0]] },
    },
    // A sola direita mata a bola no pique e a parte de dentro do esquerdo a leva para o lado.
    para_e_vira: {
      pes: [
        pisa('L', 0.02, 0.215, { at: 0.15 }), junto('R', 0.255, 0.44, -0.36, 0.12, 0.29, { yaw: 0.3, yaw1: 1.2 }),
        pisa('L', 0.38, 0.52), pisa('R', 0.505, 0.64), pisa('L', 0.64, 0.77),
      ],
      acentos: { drop: desce(0.1, 0.26, 0.42, 0.6, 0.13), abd: abre(0.12, 0.22, 0.3), lean: [[0.04, 0], [0.16, 0.05], [0.34, -0.05], [0.5, 0]] },
    },
    // Rola para a esquerda com a sola, o esquerdo devolve e a parte de fora do direito leva.
    rolinho_corte: {
      pes: [rola(), pisa('R', 0.235, 0.275, { at: 0.25 }), pisa('L', 0.295, 0.43), pisa('R', 0.42, 0.56), pisa('L', 0.55, 0.68), pisa('R', 0.68, 0.8)],
      acentos: { drop: desce(0.07, 0.24, 0.42, 0.6, 0.12), abd: abre(0.1, 0.2, 0.12), roll: [[0.12, 0], [0.22, -0.08], [0.34, 0.04], [0.46, 0]] },
    },
    // O passe inteiro, só que o pé passa por cima da bola; e volta para pisar nela.
    finta_passe: {
      pes: [
        junto('L', 0, 0.56, -0.1, -0.25, 0.2), via('R', 0.12, 'corpo', -0.32, 0.2, 0.3), via('R', 0.2, 'bola', -0.12, 0.16, 0.18), via('R', 0.26, 'bola', 0.06, 0.05, 0.3), via('R', 0.33, 'bola', 0.1, -0.02, 0.38),
        pisa('R', 0.51, 0.65),
      ],
      acentos: { drop: desce(0.08, 0.2, 0.32, 0.5, 0.08), lean: [[0.02, 0], [0.14, -0.04], [0.25, -0.12], [0.4, 0]], shL: [[0.02, 0], [0.13, 0.45], [0.3, 0]], twist: [[0.02, 0], [0.13, -0.15], [0.26, 0.12], [0.42, 0]] },
    },
    finta_passe_sai: {
      pes: [
        junto('L', 0, 0.42, -0.1, -0.25, 0.22, { yaw1: -0.5 }), via('R', 0.11, 'corpo', -0.32, 0.2, 0.3), via('R', 0.19, 'bola', -0.12, 0.16, 0.18), via('R', 0.25, 'bola', 0.07, 0.06, 0.3), via('R', 0.3, 'bola', 0.04, 0.22, 0.2),
        pisa('R', 0.435, 0.565), pisa('L', 0.55, 0.69), pisa('R', 0.69, 0.82),
      ],
      acentos: { drop: desce(0.08, 0.3, 0.44, 0.62, 0.12), lean: [[0.02, 0], [0.13, -0.04], [0.24, -0.12], [0.38, 0]], shL: [[0.02, 0], [0.12, 0.45], [0.28, 0]], twist: [[0.02, 0], [0.12, -0.15], [0.24, 0.12], [0.4, 0]] },
    },
    // Dança em cima da bola: uma sola, a outra, sempre um pé no chão debaixo do corpo.
    rolinhos_rapidos: {
      pes: [rola(), pisa('R', 0.24, 0.345), pisa('L', 0.41, 0.54), pisa('R', 0.51, 0.64), pisa('L', 0.64, 0.77)],
      acentos: { drop: desce(0.07, 0.2, 0.4, 0.56, 0.1), abd: [[0, 0], [0.1, 0.35], [0.4, 0.35], [0.55, 0]] },
    },
    rolo: {
      pes: [pisa('L', 0, 0.145), pisa('R', 0.17, 0.295), pisa('L', 0.36, 0.49), pisa('R', 0.46, 0.59), pisa('L', 0.59, 0.72)],
      acentos: { drop: [[0, 0.09], [0.36, 0.09], [0.52, 0.03]], abd: [[0, 0.35], [0.36, 0.35], [0.5, 0]] },
    },
    // Puxa com a sola e, sem baixar o pé, o calcanhar joga a bola por trás da perna de apoio.
    puxada_calcanhar: {
      pes: [junto('L', 0.07, 0.465, 0.19, -0.22, 0.34, { yaw: 0, yaw1: -1.1 }), via('R', 0.3, 'bola', 0.06, 0.2, 0.22, { yaw: 0.8 }), pisa('R', 0.43, 0.565), pisa('L', 0.55, 0.69), pisa('R', 0.69, 0.82)],
      acentos: { drop: desce(0.1, 0.32, 0.48, 0.7, 0.13), abd: abre(0.16, 0.36, 0.15), roll: [[0.24, 0], [0.34, 0.08], [0.48, 0]] },
    },
    // Muda de corredor sem frear: a sola arrasta e a parte de dentro do outro pé segura.
    troca_faixa: {
      pes: [pisa('L', 0, 0.145), pisa('R', 0.29, 0.41), pisa('L', 0.415, 0.54), pisa('R', 0.54, 0.66)],
      acentos: { drop: desce(0.07, 0.2, 0.34, 0.5, 0.1), abd: abre(0.1, 0.24, 0.25), roll: [[0.05, 0], [0.16, -0.1], [0.32, 0]] },
    },
    // Roleta completa que sai para o lado, no toque de fora do mesmo pé que começou.
    roleta_tres: {
      pes: [
        junto('L', 0.05, 0.33, -0.2, -0.19, 0.15, { yaw: 0, yaw1: 0.9 }), ap('R', 0.4, 0.575, 'giro', 0.02, 0.03, { at: 0.46, yaw: 1.9, yaw1: 4.7 }),
        ap('L', 0.59, 0.86, 'passo', 0.24, 0, { at: 0.6, yaw: 5, yaw1: 7 }), pisa('R', 0.92, 1.05), pisa('L', 1.04, 1.17),
      ],
      acentos: { drop: desce(0.1, 0.36, 0.7, 0.98, 0.13), abd: [[0.04, 0], [0.16, 0.4], [0.6, 0.45], [0.8, 0.15], [0.95, 0]] },
    },
    // Puxa a bola já virando por dentro dela, e o mesmo pé a leva para trás.
    puxada_giro: {
      pes: [junto('L', 0.05, 0.47, -0.03, -0.23, 0.18, { yaw: 0, yaw1: -1.3 }), pisa('R', 0.445, 0.575), pisa('L', 0.56, 0.7), pisa('R', 0.7, 0.83)],
      acentos: { drop: desce(0.1, 0.32, 0.5, 0.74, 0.13), abd: abre(0.16, 0.36, 0.2) },
    },
    // Prende a bola entre os pés e pula com ela.
    pulinho: {
      pes: [
        pisa('L', 0, 0.205, { s: -0.02 }), via('L', 0.27, 'bola', -0.05, -0.17, 0.16, { yaw: 0 }), via('R', 0.31, 'bola', -0.05, 0.17, 0.22, { yaw: 0 }), via('L', 0.42, 'bola', -0.07, -0.18, 0.36), via('R', 0.42, 'bola', -0.07, 0.18, 0.36),
        via('L', 0.55, 'bola', -0.08, -0.18, 0.24), via('R', 0.6, 'bola', -0.04, 0.2, 0.3), fica('L', 0.655, 0.86), pisa('R', 0.86, 1),
      ],
      toques: { 1: { yaw: -1.4 } }, // (a parte de dentro aperta a bola de lado, com a ponta para a frente)
      acentos: {
        drop: [[0, 0], [0.12, 0.1], [0.2, 0.12], [0.3, -0.06], [0.42, -0.17], [0.55, -0.08], [0.66, 0.03], [0.74, 0.12], [0.88, 0.03]],
        shL: [[0.1, 0], [0.2, -0.4], [0.36, 0.6], [0.6, 0.2], [0.8, 0]], shR: [[0.1, 0], [0.2, -0.4], [0.36, 0.6], [0.6, 0.2], [0.8, 0]], abd: [[0, 0], [0.2, 0.2], [0.42, 0.55], [0.7, 0.4], [0.88, 0]],
      },
    },
    // De dentro para dentro, e no terceiro toque a sola a puxa para trás com a volta.
    quatro_toques: {
      pes: [
        pisa('L', 0, 0.15), pisa('R', 0.165, 0.27), pisa('L', 0.285, 0.6, { at: 0.42, k: 0.8, s: -0.03, yaw: 0.05, yaw1: 2 }),
        pisa('R', 0.56, 0.665, { yaw: 2.7 }), pisa('L', 0.66, 0.805), pisa('R', 0.825, 0.96), pisa('L', 0.96, 1.09),
      ],
      acentos: { drop: desce(0.08, 0.4, 0.62, 0.88, 0.13), abd: abre(0.32, 0.5, 0.35), lean: [[0.3, 0], [0.4, 0.04], [0.52, -0.08], [0.74, 0]] },
    },
    // Um toque de lado e ele passa pelo outro: a corrida leva o resto.
    ponte: {
      pes: [pisa('L', 0, 0.175), pisa('R', 0.23, 0.355), pisa('L', 0.36, 0.48)],
      fim: 0.25,
      acentos: { drop: [[0, 0], [0.13, 0.08], [0.28, 0.04], [0.44, 0]], lean: [[0, 0], [0.2, -0.08], [0.44, 0]], roll: [[0.04, 0], [0.17, 0.1], [0.42, 0]] },
    },
    // Deixa a bola passar pela frente do pé e gira com ela para trás.
    giro_primeira: {
      pes: [
        pisa('L', 0, 0.225, { k: 0.6, s: -0.03, yaw: 0.2, yaw1: 1.3 }), ap('R', 0.205, 0.425, 'giro', 0.02, 0.02, { at: 0.3, yaw: 1.7, yaw1: 3 }),
        pisa('L', 0.46, 0.59), pisa('R', 0.58, 0.71),
      ],
      acentos: { drop: desce(0.06, 0.2, 0.36, 0.52, 0.12), abd: [[0, 0], [0.12, 0.35], [0.3, 0.25], [0.44, 0]] },
    },

    // ======================= 5 estrelas =======================
    // O pé leva a bola por trás da perna de apoio e, sem descer, a traz de volta com a parte de fora.
    abracadabra: {
      pes: [pisa('L', 0, 0.09), junto('L', 0.15, 0.36, 0.2, -0.09, 0.27, { yaw1: 0.4 }), pisa('R', 0.36, 0.49), pisa('L', 0.48, 0.61), pisa('R', 0.61, 0.74)],
      acentos: { drop: desce(0.08, 0.26, 0.4, 0.58, 0.13), roll: [[0.1, 0], [0.22, -0.12], [0.34, 0.06], [0.48, 0]], sway: [[0.1, 0], [0.22, -0.14], [0.36, 0]], head: [[0.1, 0], [0.2, -0.35], [0.32, 0]], abd: [[0, 0], [0.16, 0.05], [0.36, 0.1], [0.5, 0]] },
    },
    elastico_triplo: {
      pes: [pisa('L', 0, 0.1, { s: -0.03 }), ap('L', 0.195, 0.44, 'corpo', 0.28, -0.34, { at: 0.195 }), pisa('R', 0.445, 0.58), pisa('L', 0.565, 0.7), pisa('R', 0.7, 0.83)],
      acentos: {
        drop: desce(0.08, 0.3, 0.48, 0.64, 0.12), roll: [[0.1, 0], [0.16, 0.1], [0.27, -0.12], [0.36, 0.04], [0.5, 0]], sway: [[0.1, 0], [0.17, 0.12], [0.28, -0.14], [0.42, 0]],
        head: [[0.08, 0], [0.16, -0.3], [0.28, 0.4], [0.4, 0]], abd: [[0, 0], [0.12, 0.12], [0.36, 0.15], [0.5, 0]],
      },
    },
    // Rola e, na passada, o bico do outro pé a levanta por cima do bote.
    rolinho_toque: {
      pes: [rola(), pisa('R', 0.255, 0.39), pisa('L', 0.4, 0.53)],
      fim: 0.38,
      acentos: { drop: desce(0.07, 0.2, 0.34, 0.5, 0.1), abd: abre(0.1, 0.24, 0.3), lean: [[0.14, 0], [0.24, 0.04], [0.36, -0.06], [0.5, 0]] },
    },
    // Rola, a outra perna dá a volta na bola como se fosse sair por ali, e a traz de volta.
    rolinho_finta: {
      pes: [
        rola(), pisa('R', 0.25, 0.465, { at: 0.36 }), ...contorno('L', 0.2, 0.38, 'emenda'),
        pisa('L', 0.485, 0.62), pisa('R', 0.62, 0.755), pisa('L', 0.75, 0.88), pisa('R', 0.88, 1),
      ],
      acentos: { drop: desce(0.07, 0.36, 0.56, 0.78, 0.12), abd: abre(0.1, 0.24, 0.3), shift: [[0.24, 0], [0.36, -0.05], [0.48, 0]] },
    },
    rolinho_finta_vira: {
      pes: [
        rola(), pisa('R', 0.245, 0.33), ...contorno('L', 0.17, 0.325, 'emenda'), pisa('L', 0.325, 0.68, { at: 0.48, k: 0.8, s: -0.03, yaw: 0, yaw1: 1.8 }),
        pisa('R', 0.62, 0.73, { yaw: 2.4 }), pisa('L', 0.715, 0.865), pisa('R', 0.885, 1.02), pisa('L', 1.02, 1.15),
      ],
      acentos: { drop: desce(0.07, 0.46, 0.68, 0.94, 0.13), abd: abre(0.38, 0.56, 0.18), lean: [[0.36, 0], [0.46, 0.05], [0.58, -0.08], [0.78, 0]] },
    },
    // O calcanhar manda a bola para trás e ele freia do outro lado dela, já se virando.
    calcanhar_vira: {
      pes: [
        junto('L', 0.02, 0.2, 0.05, -0.2, 0.18, { yaw1: 0.4 }), pisa('R', 0.265, 0.42, { yaw: 1, yaw1: 2.6 }), pisa('L', 0.42, 0.645), pisa('R', 0.685, 0.82), pisa('L', 0.82, 0.95),
      ],
      acentos: { drop: desce(0.1, 0.34, 0.56, 0.78, 0.13), abd: [[0.06, 0], [0.2, 0.18], [0.4, 0.15], [0.58, 0]] },
    },
    // Toca para um lado e dá a volta inteira pelo outro, em passos curtos.
    vira_e_gira: {
      pes: [
        junto('L', 0, 0.255, -0.24, -0.24, 0.16, { yaw1: -1.2 }), pisa('R', 0.265, 0.375), pisa('L', 0.38, 0.485), pisa('R', 0.495, 0.6), pisa('L', 0.61, 0.71), pisa('R', 0.72, 0.83), pisa('L', 0.835, 0.95),
      ],
      acentos: { drop: desce(0.1, 0.34, 0.6, 0.88, 0.1), abd: [[0.04, 0], [0.2, 0.4], [0.6, 0.35], [0.8, 0]] },
    },
    // Elástico que não sai: a volta passa a bola por trás da perna de apoio.
    elastico_corte: {
      pes: [pisa('L', 0, 0.16, { s: -0.03 }), junto('L', 0.225, 0.43, 0.18, -0.06, 0.4, { yaw1: -1.2 }), pisa('R', 0.37, 0.5), pisa('L', 0.51, 0.64), pisa('R', 0.64, 0.77)],
      acentos: { drop: desce(0.08, 0.26, 0.44, 0.66, 0.13), roll: [[0.12, 0], [0.22, 0.12], [0.34, -0.04], [0.46, 0]], sway: [[0.12, 0], [0.22, 0.14], [0.36, 0]], head: [[0.1, 0], [0.2, 0.35], [0.34, 0]], abd: [[0, 0], [0.14, 0.12], [0.34, 0.12], [0.5, 0]] },
    },
    // O calcanhar passa a bola pela frente e o corpo gira por trás dela até reencontrá-la.
    giro_toque: {
      pes: [
        junto('L', 0, 0.24, -0.32, -0.2, 0.17, { yaw: 0.1, yaw1: 1.4 }), pisa('R', 0.265, 0.375), pisa('L', 0.375, 0.485), pisa('R', 0.49, 0.59), pisa('L', 0.6, 0.73), pisa('R', 0.755, 0.885), pisa('L', 0.88, 1.01),
      ],
      acentos: { drop: desce(0.08, 0.3, 0.6, 0.84, 0.11), abd: [[0.04, 0], [0.18, 0.4], [0.52, 0.4], [0.68, 0.1], [0.8, 0]] },
    },
    // Levanta a bola, salta e dá a volta no ar enquanto ela passa.
    tornado: {
      pes: [
        puxa(0.3), via('L', 0.42, 'corpo', -0.12, -0.1, 0.34), via('R', 0.4, 'corpo', 0.1, 0.18, 0.4), via('R', 0.5, 'corpo', 0.05, 0.1, 0.26),
        pisa('R', 0.6, 0.74), pisa('L', 0.8, 0.97), pisa('R', 1.02, 1.15), pisa('L', 1.15, 1.27),
      ],
      toques: { 0: { ate: 0.21 } },
      acentos: {
        drop: [[0, 0], [0.12, 0.1], [0.24, 0.1], [0.34, -0.04], [0.46, -0.18], [0.59, -0.02], [0.69, 0.1], [0.88, 0.05], [1.1, 0]],
        lean: [[0, 0], [0.12, -0.1], [0.26, 0.08], [0.5, 0]], abd: [[0, 0], [0.14, 0.15], [0.28, 0.6], [0.5, 0.1], [0.66, 0.4], [0.9, 0]], shL: [[0.14, 0], [0.28, 0.5], [0.5, 0]], shR: [[0.14, 0], [0.28, 0.5], [0.5, 0]],
      },
    },
    // Levanta à frente, deixa a bola passar ao lado do corpo e o calcanhar a joga por cima de tudo.
    lambreta_alta: {
      pes: [puxa(), pisa('R', 0.33, 0.45), pisa('L', 0.53, 0.7), pisa('R', 0.77, 0.89)],
      toques: { 0: { ate: 0.21 }, 2: { yaw: Math.PI, pitch: -0.9 } },
      fim: 0.72,
      depois: { lean: [[0.42, 0], [0.62, -0.32], [0.76, -0.46], [0.94, -0.46], [1.2, 0]], nod: [[0.68, 0], [0.92, 0.2], [1.12, 0]] },
      acentos: { drop: [[0, 0], [0.12, 0.1], [0.24, 0.07], [0.4, 0.02], [0.56, 0.08], [0.72, 0]], abd: [[0, 0], [0.14, 0.15], [0.5, 0.3], [0.68, 0.45], [1, 0]] },
    },
    // Volta ao mundo: a perna dá a volta na bola, por fora e por cima, enquanto ela sobe e desce.
    // (Ponta para a frente a volta inteira: com o pé à altura do quadril, a perna girada não tem por onde dobrar.)
    volta_ao_mundo: {
      pes: [
        fica('L', 0, 1), via('R', 0.075, 'bola', -0.07, 0.19, 0.4, { yaw: 0 }), via('R', 0.145, 'bola', -0.07, 0.13, 0.73, { yaw: 0 }), via('R', 0.215, 'bola', -0.07, 0, 0.8, { yaw: 0 }),
        via('R', 0.285, 'bola', -0.07, -0.15, 0.72, { yaw: 0 }), via('R', 0.35, 'bola', -0.09, -0.2, 0.47, { yaw: 0 }),
      ],
      acentos: { abd: [[0, 0.15], [0.12, 0.5], [0.34, 0.5], [0.5, 0.15]], lean: [[0, 0], [0.16, 0.12], [0.32, 0.1], [0.48, 0]], fwdS: [[0, 0], [0.16, -0.07], [0.3, -0.07], [0.46, 0]], drop: [[0, 0.02], [0.2, -0.02], [0.46, 0.02]] },
    },
    // A volta por dentro e, no mesmo salto, a perna de apoio passa por cima dela; cai nela mesma.
    volta_alta: {
      pes: [
        fica('L', 0, 0.135), via('R', 0.075, 'bola', -0.07, -0.19, 0.42, { yaw: 0 }), via('R', 0.14, 'bola', -0.07, -0.13, 0.78, { yaw: 0 }), via('R', 0.205, 'bola', -0.07, 0.02, 0.9, { yaw: 0 }),
        via('R', 0.26, 'bola', -0.07, 0.2, 0.8, { yaw: 0 }), via('R', 0.32, 'bola', -0.09, 0.24, 0.55, { yaw: 0 }), via('R', 0.42, 'bola', -0.18, 0.15, 0.28, { yaw: 0 }),
        via('L', 0.24, 'bola', -0.1, -0.26, 0.5, { yaw: 0 }), via('L', 0.31, 'bola', -0.07, -0.13, 0.91, { yaw: 0 }), via('L', 0.37, 'bola', -0.07, 0.04, 0.92, { yaw: 0 }), via('L', 0.43, 'bola', -0.33, -0.05, 0.72, { yaw: 0 }),
        fica('L', 0.55, 1.2),
      ],
      acentos: {
        abd: [[0, 0.15], [0.14, 0.45], [0.34, 0.7], [0.54, 0.45], [0.7, 0.15]], lean: [[0, 0], [0.2, 0.08], [0.4, 0.06], [0.58, 0]], drop: [[0, 0.02], [0.07, 0.05], [0.13, -0.04], [0.21, -0.14], [0.32, -0.185], [0.44, -0.12], [0.54, 0.02], [0.62, 0.08], [0.78, 0.02]],
        shL: [[0.08, 0], [0.24, 0.5], [0.44, 0.4], [0.6, 0]], shR: [[0.08, 0], [0.24, 0.5], [0.44, 0.4], [0.6, 0]],
      },
    },
    // Elástico com a bola a meia altura: o pé pega por fora, dobra por cima e estala para dentro.
    elastico_ar: {
      pes: [fica('L', 0, 0.595, { yaw1: -0.4 }), fica('R', 0.13, 0.255), pisa('R', 0.555, 0.7), pisa('L', 0.765, 0.89), pisa('R', 0.88, 1)],
      acentos: { drop: [[0, 0.02], [0.3, 0.06], [0.5, 0.11], [0.78, 0.03]], roll: [[0.32, 0], [0.42, 0.1], [0.52, -0.08], [0.66, 0]], abd: [[0, 0.12], [0.36, 0.45], [0.56, 0.3], [0.78, 0]] },
    },
    elastico_ar_invertido: {
      pes: [fica('L', 0, 0.505, { yaw1: 0.4 }), fica('R', 0.13, 0.255), pisa('R', 0.545, 0.61), pisa('L', 0.6, 0.745), pisa('R', 0.76, 0.89), pisa('L', 0.89, 1.01)],
      acentos: { drop: [[0, 0.02], [0.3, 0.06], [0.5, 0.11], [0.78, 0.03]], roll: [[0.32, 0], [0.42, -0.1], [0.52, 0.08], [0.66, 0]], abd: [[0, 0.12], [0.36, 0.45], [0.56, 0.3], [0.78, 0]] },
    },
    // Chapéus que saem da embaixada: ele já corre para onde a bola vai cair.
    chapeu_lado: {
      pes: [fica('L', 0, 0.19, { yaw1: -0.8 }), pisa('R', 0.17, 0.32), pisa('L', 0.33, 0.46)],
      fim: 0.33,
      acentos: { drop: [[0, 0.02], [0.14, 0.09], [0.36, 0.03]], abd: [[0, 0.3], [0.2, 0.3], [0.5, 0]], lean: [[0, 0.06], [0.2, 0]] },
    },
    chapeu_tras: {
      pes: [fica('L', 0, 0.27, { yaw1: 1.4 }), pisa('R', 0.2, 0.4, { yaw: 1.4, yaw1: 2.8 }), pisa('L', 0.4, 0.54), pisa('R', 0.55, 0.68)],
      fim: 0.54,
      acentos: { drop: [[0, 0.02], [0.2, 0.1], [0.56, 0.03]], abd: [[0, 0.3], [0.3, 0.3], [0.6, 0]], lean: [[0, 0.08], [0.2, 0.02], [0.4, 0]] },
    },
  };
}

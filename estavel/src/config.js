// Todos os números de "sensação" do jogo ficam aqui. Unidades: metros, segundos.

export const SIM_DT = 1 / 60;

export const PITCH = {
  halfLength: 52.5,
  halfWidth: 34,
  goalHalfWidth: 3.66,
  goalHeight: 2.44,
  goalDepth: 2.2,
  boxDepth: 16.5,
  boxHalfWidth: 20.16,
  sixDepth: 5.5,
  sixHalfWidth: 9.16,
  centerRadius: 9.15,
  penaltySpot: 11,
};

export const BALL = {
  radius: 0.11,
  gravity: 9.81,
  airDrag: 0.013,      // a = -k·|v|·v  (Cd≈0.25, bola oficial)
  magnus: 0.009,       // curva por efeito lateral (chute colocado curva ~1,5 m da entrada da área)
  curl: 0.008,         // e rolando na grama: o passe enroscado abre ~0,9 m em 20 m
  restitution: 0.58,   // quique na grama
  bounceFriction: 0.82,
  graze: 0.8,          // no quique rasante a bola desliza: perde isto por m/s de queda, e não a fração de cima
  minBounce: 0.9,      // abaixo disso a bola para de quicar e rola
  rollDecel: 2.2,      // desaceleração rolando na grama (com 3,0 o passe morria cedo)
  dribbleDecel: 6.5,   // toque de condução: a bola "morde" a grama e espera o jogador
  spinDecay: 0.6,
  torto: 0,            // quanto o quique desvia (rad): só no chão ruim (data/campos.js)
};

// Peso do corpo (sim/motion.js): acelerações em m/s², giro em rad/s.
export const MOVE = {
  go: 15.5,              // arrancada de quem está parado...
  goTop: 10,             // ...que some conforme ele embala, até esta velocidade (m/s)
  goPow: 1.15,
  goMin: 0.12,
  side: 0.68,            // fração dela com o corpo de lado para o rumo...
  back: 0.42,            // ...e de costas para ele
  brake: 17,             // freada
  lat: 16,               // curva: quanto a velocidade muda de lado
  tau: 0.085,            // chega à velocidade pedida sem tranco (s)
  resp: 0.035,           // tempo de a aceleração mudar: o pé precisa pisar (s)
  cadence: 19,           // passos curtos de quem muda de velocidade sem a bola (rad/s de fase; π = um passo)
  arrive: 9.5,           // freada de quem chega a um lugar andando (sem pressa)
  sobra: 0.8,            // perdeu o lance, de pé: quanto do embalo ele ainda leva adiante
  reach: 18,             // para prever até onde alguém chega em t segundos (alcance)
  // Giro do corpo: teto devagar e em pique, força com que busca o rumo (1/s) e
  // tempo de o giro acelerar (s).
  yaw: 8.4, yawTop: 4.4, yawK: 9, yawT: 0.05,
  yawStep: 1.4,          // e o quanto o giro muda num passo (rad/s): começa e para sem estalo
  // Quanto o corpo se adianta ao embalo (rad), pela velocidade (m/s).
  lead: [[0, 3.2], [1.4, 3.2], [3.4, 1.5], [5.6, 0.75], [8.3, 0.38]],
  // O que muda em cada situação (multiplica o de cima).
  ball: { go: 0.92, brake: 0.95, lat: 0.92, yaw: 0.95 },              // conduzindo
  close: { go: 1.12, brake: 1.12, lat: 1.2, yaw: 1.15 },              // condução curta, protegendo
  jockey: { go: 1.25, brake: 1.25, lat: 1.35, yaw: 1.2, livre: true }, // cercando: base baixa, passos curtos
  keeper: { go: 1.45, brake: 1.4, lat: 1.5, yaw: 1.1, livre: true },
};

export const PLAYER = {
  radius: 0.38,
  walkSpeed: 2.6,
  jogSpeed: 5.6,
  sprintSpeed: 8.3,
  dribbleFactor: 0.92,   // velocidade com a bola
  turnRate: 7,           // giro em gestos parados (cobranças, comemoração), rad/s; correndo, MOVE
  controlRadius: 0.85,   // alcance para dominar a bola
  maxControlSpeed: 18,   // acima disso a bola não é dominada: só muda de rumo se bater no corpo
  legStretch: 0.15,   // quanto quem está livre estica a perna para bloquear bola rasteira (m)
  chargeTime: 0.42,      // segundos para carregar o chute todo (toque rápido = chute fraco)
  // Chutes: wind = preparação até o pé bater na bola; follow = continuação do movimento.
  kicks: {
    // (windIA: quem não está no controle não tem botão para esperar: prepara no tempo de um chute de verdade.)
    pass: { wind: 0.06, windIA: 0.1, follow: 0.26 },
    through: { wind: 0.06, windIA: 0.117, follow: 0.28 },
    lob: { wind: 0.08, windIA: 0.167, follow: 0.32 },
    shot: { wind: 0.1, windIA: 0.217, follow: 0.38 },
    finesse: { wind: 0.11, windIA: 0.217, follow: 0.42 }, // colocado: parte de dentro do pé, corpo abrindo
    chip: { wind: 0.09, windIA: 0.15, follow: 0.3 },     // cavadinha: pé por baixo da bola, sem continuação longa
  },
  // Resposta do botão do humano: o corpo arma desde o aperto e, solto o botão, a
  // bola sai em kickRelease (3 passos, 50 ms), no toque de passe e no chute. O passe
  // segurado além de kickTapTime ganha um balanço novo, de kickHoldSwing (s).
  kickRelease: 0.0666,
  kickTapTime: 0.15,
  kickHoldSwing: 0.1,
  // Quantos passos a mais o humano espera pelo pé certo na passada (passe: contam
  // do aperto; chute: da soltura). A resposta vale mais que o pé perfeito.
  kickFootPass: 3,
  kickFootStrong: 6,        // passe fatiado: a perna tem de voltar atrás antes de vir
  kickFootShot: 1,
  // Chute parado (ou bola parada): a continuação dura mais (multiplica follow) e
  // quem chutou fica no lugar até kickStillLock dela (fração) antes de sair.
  // O corpo não vem embalado: o preparo é de pelo menos kickStillWind, senão a
  // perna não tem tempo de armar e o passe parecia sair sozinho.
  kickStillWind: 0.1166,
  kickStillFollow: 1.45,
  kickStillLock: 0.65,
  passOverRun: 2.5,         // m/s a mais que a corrida com que o passe rasteiro sai do pé, no mínimo
  kickStillSpeed: 1.6,      // abaixo disso (m/s) o chute é "parado"
  // Bola adiantada no armar: a preparação espera o pé alcançá-la (no máximo isso a mais, s).
  kickReachWait: 0.12,
  primMin: 4, primMax: 8,   // passe de primeira: a perna arma entre tantos passos antes de a bola chegar ao pé
  kickReachGiveUp: 0.4,     // bola ainda fora do alcance do pé (touchReach) depois disso: o chute é desfeito sem tocar nela (s)
  volleyWind: 0.2, volleyWindMin: 0.1, // voleio: o balanço começa isso antes de a bola chegar ao pé (s); no rebote, no mínimo isso
  // Goleiro
  diveTime: 0.5,
  diveSpeed: 4.8,         // impulso lateral máximo do mergulho (com o alcance dos braços, ~3 m em meio segundo)
  diveUpMax: 1.3,         // quem fica caído mais tempo (vencido no gol) só levanta no fim, neste tempo
  diveRecover: 0.85,       // tempo no chão até levantar (vira de frente, ajoelha, sobe)
  gkJumpTime: 0.55,        // salto na saída do gol para a bola alta (pico na metade)
  gkJumpFrom: 1.9,         // bola acima disso no ponto da saída: ele salta
  gkDiveReach: 1.35,
  // Bote por tempo: a bola só anda quando o pé encosta, então ganha quem chega
  // nela enquanto está longe do pé do adversário. tackleWindow é a distância
  // bola–adversário acima da qual o pé do defensor chega primeiro.
  tackleTime: 0.28,         // 'poke' (esticar o pé): rápido, bola sai espirrada
  tackleSpeed: 8.6,         // teto do corpo no bote (m/s); o impulso é só o que falta para o pé chegar
  pokeReach: 1.15,
  pokeWind: 0.03,           // prepara: antes disso o pé não encosta (s); a perna sai de
  pokeShort: 0.88,          // pokeShort (m) e chega a pokeReach em pokeFull
  pokeFull: 0.11,
  blockWind: 0.12,          // 'block' (entrar com o corpo): demora a armar, mais forte
  blockTime: 0.38,
  blockSpeed: 7.4,
  blockReach: 0.95,
  // Corpo de quem se joga (lunge.js): aceleração (m/s²) e quanto ela muda num passo;
  // giro (rad/s) e quanto ele muda num passo.
  lungeAcc: 27.5, lungeJerk: 11,
  lungeYaw: 9.4, lungeYawStep: 1.8,
  // Janelas na escala da condução atual: a bola fica de 0,30 a 0,37 m do corpo no
  // trote e de 0,26 a 0,49 m no pique (antes ficava de 0,46 a 0,75 m, e as janelas
  // eram maiores). Sem cercar, o bote só ganha no fim do toque longo do pique;
  // cercando, ganha em boa parte do ciclo.
  tackleWindow: 0.47,       // distância bola–adversário em que o bote tem 50% de chance
  attrSway: 1.8,            // quanto pesam as notas de quem a IA controla (1: como as do jogador do humano)
  duelSway: 0.35,           // e no bote entre dois da IA: chance por ponto de desarme menos drible
  tackleSlope: 2.2,         // quanto a chance muda por metro de margem
  tackleHoming: 5,          // bote do humano: quanto o pé acompanha a bola (rad/s)
  jockeyWindow: 0.09,       // cercando, a janela aumenta (precisa da bola menos longe)
  blockWindow: 0.07,
  closeWindow: 0.05,        // condução curta: bola mais colada
  shieldWindow: 0.18,       // protegendo a bola com o corpo
  heldWindow: 0.25,         // parado com a bola há tempo demais: quanto a janela encolhe
  behindWindow: 0.2,        // por trás, com o corpo do adversário no caminho
  touchGuard: 0.07,         // logo depois de um toque o pé está na bola: perde
  missRecoverPoke: 0.55,    // bote errado: fica para trás
  missRecoverBlock: 0.8,
  foulChanceBehind: 0.35,   // bote errado por trás vira falta
  foulChanceBlockBehind: 0.5,
  foulChanceLate: 0.25,     // bote atrasado (pé chega depois do toque) pega o jogador
  foulChanceBlockMiss: 0.32, // entrada com o corpo fora de hora derruba
  foulHuman: 0.55,          // o bote do jogador humano: a chance de falta cai a isto
  // Quanto cada falta derruba: caiu, o juiz apita; ficou de pé e com campo à frente, vantagem.
  foulFall: { behind: 0.5, block: 0.7, late: 0.45, slide: 0.8, slideBehind: 0.9 },
  foulChanceSlide: 0.12,    // carrinho de frente que pega o jogador
  // Cercar (sem a bola): de frente para quem tem a bola, passos laterais rápidos
  jockeySpeed: 5.0,
  jockeyDist: 1.7,          // distância que a ajuda tenta manter, do lado do gol
  jockeyGain: 2.4,          // força da ajuda (1/s) e teto dela (m/s)
  jockeyAssist: 2.0,
  jockeyIntercept: 1.25,    // alcance a mais para cortar passe
  jockeyedRange: 3.2,       // quem tem a bola está "cercado" com o marcador a essa distância, de frente
  // Proteção de bola (cercar com a bola e marcador perto) e disputa de ombro
  shieldRange: 1.9,
  shieldFactor: 0.5,        // fração do trote protegendo
  duelTake: 0.25, duelTakeStr: 0.25, // ganhou o corpo e chegou na bola: chance de sair com ela, e quanto a força a mais soma
  duelPush: 0.9,            // empurrão lateral máximo no ombro a ombro (m/s)
  staminaDrain: 0.085,      // por segundo correndo (≈12 s de pique)
  staminaJog: 0.04,         // recuperação trotando
  staminaRest: 0.1,         // recuperação parado
  // Condução: a bola só anda quando o pé encosta
  touchReach: 0.95,         // até onde o pé alcança a bola para tocar
  kickReach: 1.05,          // até onde dá para passar ou chutar
  gkPunchArm: 0.8,         // soco: distância do ombro (1,8 m, no salto) à bola na hora do contato
  gkArmReach: 0.8,         // goleiro mergulhando ou caído: quanto a mão alcança acima/abaixo da altura do corpo
  gkThrowWind: 0.42,       // goleiro repondo com a mão: a bola vai atrás e volta com ela (s) e continuação
  gkThrowFollow: 0.45,
  gkThrowOver: 0.36,       // força (0 a 1) acima da qual ele lança por cima do ombro em vez de rolar
  gkPuntFootY: 0.3,        // chutão do goleiro: a bola cai das mãos até esta altura e aí o pé bate
  reage: 0.12,              // bola que acabou de sair de um pé: ninguém além do destino do passe a domina antes disso (s; no corpo ela bate)
  footReach: 0.7,          // alcance real da perna, do quadril: todo toque da condução, o domínio e o bote limpo acontecem com a bola até aqui
  looseDist: 2.0,           // bola que escapou além disso do dono (IA ou humano) vira bola solta (carry.js)
  touchAnim: 0.16,          // duração do movimento da perna no toque
  directedTouch: true,      // primeiro toque direcionado com o direcional apertado
  touchLead: 0.3,         // a que distância do corpo (à frente) a bola vai estar na hora do próximo toque
  // Dribles
  closeFactor: 0.7,         // condução curta: fração do trote
  skillCooldown: 0.12,      // curto: dá para emendar um drible no outro
  skillStamina: 0.04,
  // Dribles de skills.js (motor em carry.js). A bola segue o caminho do drible
  // só por velocidade; o erro até o caminho é corrigido por um ganho com teto.
  sklForca: 1.6,            // corpo no drible: quanto ele freia, vira e arranca a mais que correndo (MOVE)
  sklPasso: 11.5,           // e o máximo que a aceleração muda num passo (m/s²)
  sklGiro: 9.5,             // giro máximo do corpo (rad/s)...
  sklGiroVolta: 13,         // ...nos de volta inteira (roleta)...
  sklGiroPasso: 1.85,       // ...e o quanto ele muda num passo
  sklGanho: 1.5,            // o drible sai no máximo tanto acima da velocidade de entrada (m/s)
  sklKMin: 0.7,             // parado, a saída ainda é esta fração da arrancada da ficha
  sklRola: 0.2,             // o último toque do drible manda a bola para onde ela encontra o pé tanto tempo depois do fim (s)
  sklGuina: 0.5,            // no último toque a saída se inclina até tanto (rad) para o rumo do analógico
  sklGain: 18,              // sola em cima da bola: correção até o caminho do drible (1/s)
  sklCorrMax: 4,            // teto dessa correção (m/s): nunca vira salto
  sklWait: 24,              // bola longe do pé no comando: o drible espera por ela até tantos passos
  sklSlackF: 0.28,          // o drible sai na hora se a bola vai estar a menos disso (m) do ponto do primeiro toque, para a frente
  sklSlackS: 0.2,           // e para os lados
  sklBusca: 2.5,            // bola solta de propósito: quanto o corpo desvia para reencontrá-la (m/s)
  sklVacaLado: 0.85,        // drible da vaca: a que distância do marcador a bola passa (m)
  sklHoldExit: 0.35,        // depois do drible, segura a velocidade de saída (sem acelerar)
  sklChainErr: 0.05,        // chance de erro a mais por drible emendado sem toque normal no meio
  sklDuploAng: 0.52,        // segundo empurrão a menos de 30° do primeiro = duplo
  sklHoldAng: 0.61,         // segurar: analógico a menos de 35° do empurrão no ponto de decisão
  sklSweepAng: 1.05,        // meia-lua: o analógico varreu 60° ou mais até o ponto de decisão
  sklQueue: 0.5,            // empurrão fora da janela de emenda fica guardado (s)
  sklLooseReach: 0.7,       // bola solta de propósito (caneta, chapéu...): adversário a essa distância fica com ela
  sklFeintDist: 5,          // fintas avaliadas para defensores da IA até essa distância (m)
  sklFeintGain: 2.6,        // multiplica a chance de a IA cair na finta (com 1 quase ninguém caía)
  slideTime: 0.6,
  slideReach: 1.25,
  slideWind: 0.12,          // carrinho: o impulso (s), quanto ele soma ao embalo (m/s) e entre que velocidades fica...
  slidePush: 2.2, slideMin: 6.5, slideTop: 10.2,
  slideDecel: 13,           // ...e quanto a grama freia (m/s²)
  gkReach: 1.0,
  // Encaixe: a bola agarrada segue voando até esse ponto do corpo (alcance dos
  // braços, m; no mergulho os braços vão esticados) e só ali para nas mãos.
  gkCatchArm: 0.5,
  gkCatchArmDive: 0.95,
  gkSpeed: 5.4,
  gkReaction: 0.2,
  // Jogo aéreo
  headTop: 1.95,            // altura da bola que um salto pequeno já alcança com a testa
  headMax: 2.45,            // e a mais alta, no maior salto
  headLow: 1.15,            // abaixo disso a bola é de peito, coxa ou pé
  headReach: 0.62,          // o goleiro conta que alguém cabeceia a bola a essa distância horizontal (m)
  // Cabeceio para o gol: força parado e no embalo (m/s); erro (m) e quanto cresce por metro até o
  // gol; com alguém disputando; e quanto o humano erra menos.
  head: { still: 8.5, run: 12.8, err: 0.7, errPerM: 0.17, duel: 1.4, human: 0.75 },
  // Afastar pela linha de fundo (IA): até quantos m da linha, e a chance de frente para o
  // próprio gol (back) ou de lado com o atacante colado (side).
  cornerOut: { line: 16, back: 0.8, side: 0.4 },
  volleyChance: 0.55,       // IA: chance de bater de primeira numa bola que cai na área
  // Passe pela duração do botão (kicks.js, match.js). Toque mais curto que
  // pasTapTime é o passe automático (força certa para chegar); segurando, a
  // força cresce até pasChargeTime depois disso e o passe sai sozinho no máximo.
  pasTapTime: 0.08,
  pasChargeTime: 0.5,
  // Passe rasteiro: velocidade com que a bola chega no companheiro (m/s):
  // pasArriveMax até pasArriveNear metros e depois cai pasArrivePerM por metro,
  // até pasArriveMin. Passe que chegava mais firme de longe tirava ~0,7 gol
  // por partida da IA (docs/bateria.js, partidas).
  pasArriveMin: 6,
  pasArriveMax: 10,
  pasArriveNear: 10,
  pasArrivePerM: 0.17,
  pasHoldExtra: 5,         // segurando tudo, chega isso a mais (passe firme)
  pasDriven: 4.5,           // passe forte rasteiro: chega isso a mais que o normal
  pasDrivenMin: 12.5,
  pasPrefNear: 6,           // distância preferida do alvo: toque curto...
  pasPrefFar: 30,           // ...e segurando tudo
  pasPrefWeight: 0.035,     // quanto essa preferência pesa contra a direção (por metro)
  pasFreeMin: 8,            // mira livre (passe rasteiro): distância do ponto, toque curto...
  pasFreeMax: 34,           // ...e segurando tudo
  pasFreeArrive: 3.5,       // velocidade com que a bola passa pelo ponto mirado
  pasThroughArrive: 5,      // profundidade: chega devagar no espaço, para o companheiro alcançar
  pasThroughDriven: 9.5,
  pasThroughLeadMax: 22,    // quanto à frente do companheiro a bola pode ir (m)
  pasLobFreeMin: 16,        // mira livre no lançamento
  pasLobFreeMax: 50,
  pasLobElev: 32,           // elevação do lançamento (graus) e do lançamento tenso (LB)
  pasLobElevLow: 17,
  spCornerVMax: 26.5,       // teto da saída do escanteio (m/s)
  // Bola parada (restarts.js). Lateral com as mãos: alcance e altura de saída.
  spThrowMin: 6,
  spThrowMax: 24,
  spThrowHeight: 2.05,      // bola sobre a cabeça, nas mãos
  spThrowElev: 30,
  spThrowWind: 0.45,        // arremesso: bola atrás da cabeça, arco e soltura (s) e continuação
  spThrowFollow: 0.4,
  // IA cobrando: espera no máximo isso (s) antes de cobrar sozinha.
  spAiWait: { throwin: 1.1, corner: 2.6, freekick: 1.8, kickoff: 0.45, penalty: 1.2, goalkick: 3.5, kickin: 0.8 },
  spHumanWait: 30,          // humano: a barreira desfaz depois disso sem cobrar
};

// Níveis da IA. think: intervalo entre decisões com a bola (s) · read: chance
// de enxergar a hora certa do bote quando ela aparece (por passo) · rash: bote
// fora de hora (por passo, com a bola ao alcance) · margin: folga exigida na
// leitura do bote (m) · tackleCd: espera entre botes · passErr: erro de mira do
// passe (rad) · gkReact: atraso a mais do goleiro (s) · press: velocidade da
// pressão · cut: vontade de sair para cortar passe · shotRange: alcance do chute ·
// block: gosto pela entrada com o corpo · lag: atraso para reagir ao drible (s) ·
// jockeyDist: distância do cerco · assist: quanto a IA se ajeita no cerco ·
// attr: soma em todos os atributos do time (o fácil corre, passa e chuta pior).
// Chaves ai* (src/sim/ai.js): aiRecv: quanto demora a primeira decisão de quem
// recebe com marcador perto (s) · aiDribRead: leitura do drible do adversário
// (soma no desarme: espera a finta passar e entra na janela vulnerável) ·
// aiBite: chance de quem lê mal ir no primeiro movimento do drible · aiDrib:
// vontade de driblar (multiplica vontadeDeDriblar de skills.js).
// Chaves hu* (src/sim/defense.js), contra o jogador humano: huTackle: ajuda na
// chance do bote dele · huMiss: tempo a mais que ele fica para trás ao errar o
// bote (s) · huBurst: arrancada de quem escapou do bote dele (s) · huRead:
// a cada toque dele na bola, chance de a IA enxergar a hora do bote · huKeep: quanto cai a chance desse bote · huGk: ajuste
// na reação do goleiro que enfrenta o humano (s; o chute mirado dele entra mais) ·
// huOwnGk: atraso a mais (s) do goleiro do próprio humano (IA, sempre 'normal').
// Calibrado com ia.bot nas sementes 3100–3111, 3300–3309 e 3400–3411 (o 'normal' fora das chaves hu*
// também vale na demo IA×IA; 'easy' e 'hard' só valem contra o humano).
export const DIFFICULTY = {
  easy:   { think: 0.36, read: 0.08, rash: 0.012, margin: -0.05, tackleCd: 1.5, passErr: 0.05, gkReact: 0.18, press: 0.82, cut: 0.6, shotRange: 1, block: 0.15, lag: 0.5, jockeyDist: 2.3, assist: 0.4, attr: -0.1,
    aiRecv: 0.3, aiDribRead: 0, aiBite: 0.6, aiDrib: 0.8, huTackle: 0.14, huMiss: 0.05, huBurst: 0, huRead: 0.3, huKeep: 0.25, huGk: 0, huOwnGk: 0.14 },
  normal: { think: 0.22, read: 0.22, rash: 0.004, margin: 0.03, tackleCd: 1.0, passErr: 0.01, gkReact: 0.14, press: 1, cut: 1, shotRange: 1, block: 0.3, lag: 0.36, jockeyDist: 1.8, assist: 0.7, attr: 0,
    aiRecv: 0.12, aiDribRead: 0.2, aiBite: 0.45, aiDrib: 1, huTackle: -0.04, huMiss: 0.4, huBurst: 0.3, huRead: 0.3, huKeep: 0.22, huGk: -0.13, huOwnGk: 0.3 },
  hard:   { think: 0.15, read: 0.34, rash: 0.001, margin: 0.06, tackleCd: 0.85, passErr: 0, gkReact: 0.04, press: 1.04, cut: 1.25, shotRange: 1.1, block: 0.45, lag: 0.32, jockeyDist: 1.7, assist: 1, attr: 0.1,
    aiRecv: 0.06, aiDribRead: 0.35, aiBite: 0.35, aiDrib: 1.1, huTackle: -0.15, huMiss: 0.7, huBurst: 0.45, huRead: 0.4, huKeep: 0.16, huGk: -0.22, huOwnGk: 0.38 },
};

// IA com a bola e na defesa (src/sim/ai.js), fora do que muda por nível.
export const AI_PLAY = {
  aiDribStars: [0, 0.2, 0.4, 0.8, 1.05, 1.2], // vontade de driblar por estrelas (1★ quase não arrisca)
  aiDribZone: [0.08, 0.6, 1, 1.3],  // por zona: terço de defesa, meio, terço de ataque, perto da área
  aiDribEscape: 0.5,      // pressionado e sem passe: a zona pesa no mínimo isso (o drible é a saída)
  aiDribPress: 2,         // e a vontade multiplica por isso (o bote em quem só conduz quase sempre ganha)
  aiShotPow: [0.3, 0.5, 0.65, 0.25], // força do chute normal: perto (<9 m), médio (<19 m), longe; mais até o último ao acaso
  passForward: 0.4,       // passe: quanto vale cada metro à frente (era 0,3)
  passLine: 0.35,         // e cada adversário que ele deixa para trás
  passOut: 0.6,           // lado cheio: quanto vale sair dele, por adversário a mais na volta
  passBack: 1.5,          // devolver logo a quem acabou de tocar, sem ninguém correndo
  drivenFrom: 22,         // daí em diante (m) prefere o passe rasteiro forte
  // Soltar ou seguir: o passe tem de valer mais que carryWorth (mais o campo livre à
  // frente); o que ele pede cai carryTire por segundo com a bola, e readBonus se já
  // sabia o que ia fazer antes de receber (chance readAhead × leitura do nível).
  carryWorth: 5.5, carryTire: 1.6, readAhead: 0.6, readBonus: 2.5,
  passTurn: 2.2,           // passe para quem está às costas de quem tem a bola: quanto ele vale menos
  // Passe de primeira: chance por bola com alguém em cima e livre (com nota média de passe), e quanto ele tem de valer.
  primTight: 0.36, primFree: 0.18, primWorth: 4,
  carryAim: 3, carryFree: 0.28, carryBend: 0.55, // rumo da condução: objetivo, campo livre e embalo
  carryTurn: [5, 2.8],    // quanto o rumo pedido gira por segundo, no trote e no pique (rad/s)
  cutIn: 0.35,            // na ponta: chance de cortar para o meio em vez de ir ao fundo
  passWait: 0.8,          // segura a bola até tanto (s) por uma corrida que ainda vai ficar pronta
  // Inversão: com tantos adversários em volta (16 m), procura alguém sozinho do outro lado.
  switchCrowd: 4, switchRate: 0.12, switchMin: 24, switchFree: 7, switchCd: 10, // adversários, chance, largura (m), folga dele (m), espera (s)
  // Sem a bola (ai-defense.js, ai-duel.js).
  chaseHold: 0.45,        // quem vai na bola só troca se outro chega isso antes (s)
  chaseBehind: 0.35,      // quem ficou para trás do lance conta isso a mais (s)
  chaseCB: 0.3,           // zagueiro longe da área conta isso a mais: quem sai é o meio (s)
  cutLead: 0.22,          // corta o passe se chega isso antes de quem o espera (s, dividido pela vontade do nível)
  coverDist: 7,           // cobertura: atrás de quem pressiona, na diagonal (m)
  exits: 2, exitRange: 17, // na pressão: quantas saídas fecham junto, e até onde (m)
  markRange: 21, markMax: 2, markCross: 4, // marcação individual perto do gol: até essa distância (m) e quantos; com a bola na ponta, para o cruzamento
  shade: 0.45,            // cerco: quanto fecha por dentro, para o atacante ir para fora (m)
  chaseLead: 1.4,         // passado: corre para onde o outro vai estar em até isso (s)
  sideOn: 0.42,           // corpo de lado no cerco (rad)
  helpMargin: 0.04,       // bote com a cobertura perto: folga a menos exigida (m)
  heldFrom: { easy: 3.2, normal: 2.2, hard: 1.5 }, heldRate: 0.06, // humano parado com a bola há tanto (s): entram nele, com esta chance por passo
  aiKickBite: 0.12,       // bote com o passe ou o chute do outro já armado: fração das vezes
  passShot: 2,            // e quanto vale achar alguém em posição de chute na entrada da área
  shotFrom: 1.1,          // alcance do chute de todos os níveis (× 13, 19 e 27 m, ver decide)
  shotMid: 0.75, shotFar: 0.22, // chance por decisão de chutar da entrada da área e de fora dela, com espaço
  crossFrom: 11, crossPress: 4, crossEarly: 0.03, // cruzamento: a que distância da linha de fundo sai sempre (m); antes, só com marcador a tanto (m) ou por esta chance
  crossAir: 2.3,         // pelo ar: quanto vale a chegada média
  crossMin: 4.4,         // e quanto o melhor alvo tem de valer (ai-pass.js, crossFor); senão a bola volta e a jogada recomeça
  crossWait: 0.45,       // e quanto espera os companheiros atacarem a área, se dá tempo (s)
  runRate: 0.006,        // corrida nas costas: chance por passo de alguém arrancar
  runPrep: 0.45,         // antes de ir, vem para a bola por tanto (s)
  runHold: 0.45,         // chega à linha em tanto (s): o resto da velocidade corre ao longo dela, daí a curva
  runRest: 4.5,          // descanso médio depois de uma corrida (s)
  thirdRate: 0.22,       // terceiro homem: chance de alguém arrancar quando um passe sai
  overRate: 0.02, overCd: 7, overTime: 3, // ultrapassagem: chance por passo com o ponta prendendo o marcador, espera e duração (s)
  oppRate: 0.6,          // um vem buscar: chance de outro ir, no movimento contrário
  supportDist: 10,       // apoio: distância de quem tem a bola (m)
  legsLow: 0.25, legsFull: 0.55, // abaixo desse fôlego só trota até o lugar dele, até recuperar este outro
  openBody: 0.7,         // parado sem a bola, quanto abre o corpo dela para o gol (rad)
  settleAtt: 0.2, settleDef: 0.42, // quanto o lugar pedido demora a valer, com e sem a bola (s): tira a corrida que vai e volta
  space: 7, spaceOwner: 8.5, // com a bola: folga que cada um guarda de um companheiro e de quem tem a bola (m)
  aiThrough: 0.35,        // corrida de companheiro: chance de alguém a ver e lançar nele (× leitura do nível)
  throughOver: 6,         // por cima da defesa, só com tanto campo livre em volta de onde a bola cai (m)
  throughMargin: 0.15,    // e a vantagem que ele precisa ter no ponto do passe (s)
  aiShotIn: 0.7, aiShotErr: 2, // chute da IA: até quanto do canto ela abre mão, e erro de mira a mais (×)
  acroTenta: 0.22, acroMin: -0.2, // finalização no ar: com que frequência ela tenta, e o quanto a bola tem de pedir (acrobatics.js)
  aiShotBlocked: 0.7,    // defensor fechando a linha do chute: chance de não chutar (drible ou passe antes)
  aiShotFacing: 0.2,      // só chuta virado para o gol (cosseno entre o corpo e o gol); de costas, gira antes
  aiTurnT: 0.1,           // ...e decide de novo depois disso (s)
  aiHeadOnSpeed: 5.5,     // quem conduz acima disso (m/s) vindo de frente para o marcador...
  aiHeadOn: 1,            // ...leva o bote de corpo com essa fração da leitura do nível (por passo)
  aiSideMargin: 0.2,      // ombro a ombro com quem conduz embalado: folga a menos exigida para o bote (m)
  aiCoverFront: 0.5,      // o segundo homem na pressão dá o bote se está isso (m) à frente de quem tem a bola e o primeiro ficou para trás
  aiGkGap: 7,             // goleiro adversário com a bola na mão: quem ia na bola espera a essa distância
  aiHumanReach: 1,        // passe: folga a mais (m) na linha perto do jogador humano (× leitura do nível)
  aiDribCd: 1.6,          // espera mínima entre dois dribles do mesmo jogador (s); craque espera menos
  aiDribCrowd: 0.45,      // saída do drible com mais adversários perto: a vontade cai a isso
  aiDribExit: 0.6,        // depois do drible certo, quanto tempo segue embalado na saída (s)
  aiMateCd: 3.5,          // companheiro do humano: espera entre dois botes dele no time (s)
  aiMateRead: 0.5,        // fração da leitura do nível que o companheiro usa (bote com parcimônia)
  aiMateMargin: 0.06,     // folga a mais que ele exige
  aiMateHuman: 2.2,       // com o humano a essa distância de quem tem a bola, o bote é do humano (m)
  // Comandos de companheiro (ai.js): LB no toque com a bola pede a corrida em
  // profundidade (runCue), RB no toque chama para vir buscar (callShort). A IA
  // usa os dois entre os próprios jogadores.
  cueRunTime: 3.2,        // duração da corrida pedida pelo humano (s)
  aiRunTime: 1.9,         // duração do desmarque da IA (s)
  runOnside: 0.8,         // até o passe sair, quem corre fica isso (m) atrás da linha de impedimento
  runMateRate: 0.85,       // companheiros do humano pedem a corrida sozinhos com essa fração da frequência da IA
  // Tabela (tabela.js): quem tocou corre para receber de volta.
  tabRate: 0.5, tabMin: 1.6, // a IA vai com esta chance, se o melhor lugar vale isto
  tabTime: 2.4, tabEvery: 0.25, tabStick: 0.7, // dura (s); refaz a conta a cada tanto (s) e só troca de lugar com esta folga
  tabSide: 4.4,           // de lado, de frente para a bola (m/s)
  tabLook: 0.3,           // quem o marcava fica olhando a bola por tanto (s)
  tabBack: 1.6,           // quanto a mais vale, para quem recebeu, devolver nele
  cueShortTime: 2.6,      // quanto tempo quem veio buscar fica oferecendo (s)
  cueShortDist: 8,        // a que distância de quem tem a bola ele para (m)
  cueShortLane: 1.8,      // folga mínima da linha do passe até o adversário mais perto (m)
  aiShortPress: 3.4,      // IA: adversário a essa distância de quem tem a bola faz um companheiro vir buscar
  aiShortCd: 2.5,         // espera entre dois "vem buscar" da IA no time (s)
  mateShortCd: 6,         // companheiros do humano, por conta própria: espera maior...
  mateShortChance: 0.8,   // ...e quase sempre alguém vem
  recoverDist: 5,         // sem a bola, longe isso (m) do lugar e com a bola atrás dele: volta no pique
};

// Cruzamento (src/sim/crosses.js). v0 + vd por metro: velocidade de saída, até vMax (m/s); y:
// altura em que a bola chega ao ponto (m); t0 + td por metro: tempo de voo que isso dá (s; medido);
// giro e top: efeito (rad/s). x: os lugares, a tantos metros da linha de fundo; z: de lado, + é o
// lado de quem cruza.
export const CROSS = {
  high: { v0: 13.5, vd: 0.36, vMax: 23.5, y: 2.2, t0: 0.2, td: 0.05, giro: 32, top: -4, x: [5, 6.5, 8, 9.5, 11], z: [-8, -6.5, -5, -3.5, -2, -0.5, 1, 2.5, 4, 5.5] },
  near: { v0: 16, vd: 0.36, vMax: 26, y: 1.5, t0: 0.16, td: 0.0445, giro: 20, top: -2, x: [4.5, 5.5, 6.5, 8], z: [0, 1.5, 3, 4.5, 6] },
  vTopo: 27,              // de longe, a bola pode sair a até isto para chegar na altura (m/s)
  erroRumo: 0.045, erroAlcance: 1.8, // erro para nota de passe 0,4 (± rad, ± m)
};

// Goleiro com leitura (src/sim/keeper.js). Atributos do goleiro (p.attrs:
// reflexes, reach, handling, positioning, rushing, kicking; 0,5 = média) mexem
// em cima destes números.
export const KEEPER_AI = {
  gkAngleMin: 1.1,      // fechando o ângulo: distância mínima da linha do gol (m)
  gkAngleMax: 3.3,      // máxima com o atacante de frente (mais que isso e a cavadinha da IA entra)
  gkSweepMax: 8,        // líbero: quanto sai com a bola longe, atrás da própria zaga
  gkRushDist: 24,       // um contra um: atacante sozinho a menos disso do gol
  gkSmotherReach: 1.8,  // alcance do abafa (mãos e corpo no chão)
  gkSmotherFoot: 0.2,   // bola a até isso do pé do atacante está colada (abafa mal)
  gkSmotherWait: 1.5,   // colada: espera o toque longo enquanto o atacante está mais longe que isso
  gkAbre: 0.24,         // na quadra: da reação até o braço todo aberto (s)
  gkSpread: 1.15,       // saindo no atacante, chute de perto: abre braços e pernas e alcança isso a mais
  gkSmotherDown: { win: 0.8, block: 0.75, beaten: 0.85 }, // tempo no chão (s): cai, assenta e levanta
  gkSmotherFoul: 0.15,  // chegou tarde no pé: chance de derrubar (pênalti)
  gkSmotherRun: 0.3,    // atacante em pique (bola à frente do pé): a mais na chance do abafa limpo
  gkCatch: 0.9,         // chance base de segurar a bola que chega nele (menos a dificuldade do lance)
  gkBodyLat: 0.75,      // sem segurar, bola que vem a menos disso do alcance (de lado) bate no corpo
  gkClaimDepth: 8.5,    // cruzamento: até onde sai do gol para buscar (mais com rushing)
  gkClaimPass: 6.5,     // e com que velocidade (m/s) passa pelo ponto: ataca a bola, não para para esperá-la
  gkPunchCrowd: 2,      // atacantes disputando perto do ponto: soca em vez de agarrar
  gkPunchNear: 2.2,     // perto quer dizer isto, na hora em que a bola chega (m)
  gkPunchLow: 2.1,      // com um só por perto: agarra acima dessa altura (m), abaixo disputa e soca
  gkTurnLag: 0.12,      // cabeçada e voleio de perto: a bola muda de rumo e ele demora isto a mais (s)
  gkHeadRun: 5,         // cruzamento: velocidade (m/s) com que conta que o atacante chega para cabecear antes dele
  gkHeadMargin: 0.55,   // e quanto antes (s) o atacante tem de chegar para ele desistir de sair
  gkQuickThink: 0.45,   // reposição rápida: segura pelo menos isso antes de soltar
  gkWait: 1.1,          // reposição normal
  gkHoldMax: 4.2,       // ganhando no fim: segura até isso
  gkThrowMax: 24,       // até aqui lança com a mão; mais longe, chuta
  gkClearLane: 7,       // reposição: adversário na frente até isso (m), na linha da bola, faz esperar
  gkBeat: 7,        // chance de a bola forte no limite do alcance passar pelos dedos
  gkTip: 0.45,          // mergulhando: dessas, quantas a ponta dos dedos ainda tira para escanteio (reflexo muda)
  gkTipV: 13,           // e o maior desvio que ela consegue (m/s)
};

// Time que pensa junto (src/sim/tactics.js). Distâncias em metros, no sentido
// do ataque do time.
export const TACTICS = {
  tacSense: { easy: 0.4, normal: 0.75, hard: 1 }, // quanto o nível lê o jogo (gatilhos, postura)
  // Linha da zaga: [distância da bola ao nosso gol, altura da linha] (m).
  tacLine: [[0, 4], [10, 7.5], [18, 11], [26, 15], [36, 19], [52, 24.5], [70, 30], [105, 40]],
  tacGapDM: 10.5,        // sem a bola: meio a isso da linha da zaga
  tacGapMF: 10.5,        // e ataque a isso do meio
  tacShiftBack: 0.31,    // quanto a zaga e o meio deslizam para o lado da bola (fração do z dela)
  tacShiftMid: 0.42,
  zoneBack: 0.35,        // quanto o zagueiro encosta em quem está na zona dele, longe do gol
  tacLineUp: 4.5,        // velocidade da linha subindo e descendo (m/s)
  tacLineDown: 7,
  tacLineStep: 5,        // bola saindo da nossa área: a linha sobe
  tacLineDrop: 6,        // lançamento possível nas costas: a linha recua
  tacLineCross: 4,       // cruzamento saindo: quanto ela corre para o próprio gol (m)
  tacLinePress: 2,       // pressionando: a linha acompanha
  tacPressTime: 1.8,     // quanto dura a pressão depois de um gatilho (s)
  tacContraFrom: 8,      // perdeu a bola daqui para a frente: pressão imediata, por tacContraTime (s), uma vez a cada tacContraCd
  tacContraTime: 2.6,
  tacContraCd: 7,
  tacLateFrom: 0.62,     // fração da partida em que a postura pelo placar começa a pesar
  tacLateFull: 0.9,      // e em que pesa toda
  tacBlockLosing: 7,     // perdendo no fim: o bloco sobe (m)
  tacBlockWinning: 5,    // ganhando no fim: o bloco recua (m)
  // Tática escolhida pelo técnico (time.tactics, docs/contrato.md): quanto cada
  // ajuste mexe no extremo. No meio (0 e 0,5) nada muda.
  tacMental: 0.7,        // mentalidade: soma na postura (bloco, corridas, chute de longe, pressa)
  tacPressTimeK: 0.6,    // pressão: duração a mais (fração) e leitura dos gatilhos (somada)
  tacPressSense: 0.3,
  tacPressHigh: 30,      // pressão alta: também pressiona a saída de bola até isso do gol deles (m)
  tacPressOff: 5,        // pressão baixa: no campo deles, quem vai na bola só cerca, a até isso (m)
  tacLineShift: 7,       // linha alta ou recuada (m)
  tacWidth: 0.17,        // largura do time, com e sem a bola (fração)
  // Desenho com a posse (tactics-attack.js): refeito a cada shapeEvery s; quem está
  // longe segue a bola com o atraso shapeCalm (s). Repartir os lugares: quanto pesa cada
  // segundo até lá, o lado trocado, a folga de quem já estava nele e a vez de cada centroavante (m).
  shapeEvery: 0.2, shapeCalm: 0.9,
  slotTime: 4, slotSide: 6, slotStick: 5, slotSwap: 6,
  flankIn: 0.42, flankTime: 11, // cada lado: chance de o ponta jogar por dentro (o lateral abre), e de quanto em quanto tempo muda (s)
  breakMax: 6, breakTime: 6,    // contra-ataque: com até tantos adversários atrás da bola, o time acelera por tanto (s)
  // Espaço livre com a bola (meias, pontas, centroavante que vem buscar): a
  // cada posEvery s (±20%, cada um no seu tempo) procura em volta do ponto da
  // função o lugar com linha de passe e longe de marcador e de companheiro;
  // só troca se o novo for melhor por posStick, e arranca (pique) por posBurst s.
  posEvery: 0.6,
  posStick: 0.6,
  posBurst: 0.45,
  posRadius: 5,
  seeRate: [4, 8],       // a bola que cada um "vê" chega com atraso (1/s): ninguém vira no mesmo passo
  stSwap: [4, 7],        // centroavante: alterna pivô (vem buscar) e profundidade a cada tanto (s)
  laneCut: 0.4,          // sem a bola, quanto o meio puxa para a linha do passe de quem está na zona dele
};

export const MATCH = {
  duration: 360,        // segundos reais de jogo
  displayMinutes: 90,   // o relógio mostra 90 minutos
  stoppage: 6,          // acréscimo máximo de cada tempo (s): espera o lance perigoso acabar
  advantageTime: 2.5,   // quanto dura a vantagem antes de o juiz deixar seguir
  advantageRoom: 6,     // campo livre à frente de quem sofreu para haver vantagem (m)
  // Parada antes da cobrança (parada.js): quanto o lance ainda corre até o corte (s);
  // depois de beatSkip um botão adianta. beatAfter: do corte até a bola valer.
  beat: { throwin: 0.7, corner: 0.9, goalkick: 0.9, foul: 1.3, offside: 0.9, penalty: 1.6, end: 1.9 }, // end: apito do intervalo e do fim
  beatSkip: 0.35, beatAfter: 0.5,
  // Gol: quanto dura a fase (s) até a saída de bola. golSeco: sem comemoração (o padrão), o tempo
  // de a bola morrer na rede. goalPhase: com ela (Match, comemora), quem marcou
  // corre para a lateral ou o escanteio mais perto (celebRun: tempo de corrida de
  // cada comemoração, s), os companheiros perto vão até ele, quem sofreu para.
  golSeco: 1.9, goalPhase: 4.8,
  celebRun: { aviao: 2.8, joelho: 1.5, soco: 1.4, ceu: 1.4, abraco: 1.2, escudo: 1.5, ouvido: 1.3, arqueiro: 1.0, maestro: 1.0, pipa: 1.0, remada: 0.9, danca: 1.0 },
  celebSpeed: 7,        // pique de quem marcou (m/s)
  celebDecel: 5,        // freada no fim da corrida (m/s²); deslizando de joelhos, celebSlide
  celebSlide: 4.5,
  // Acréscimos: tempo perdido em segundos do relógio do jogo (não reais), por
  // lance; no fim de cada tempo vira minutos inteiros a mais (spLostMax no máximo).
  spLostBase: [30, 100], // por tempo: trocas, atendimento (não simulados)
  spLostGoal: 45,
  spLostPenalty: 40,
  spLostFoul: 12,
  spLostCard: 20,
  spLostCorner: 10,
  spLostGoalkick: 8,
  spLostThrowin: 5,
  spLostMax: 8,
};

// Elenco da carreira em campo (src/sim/bench.js): trocas, desgaste e lesão leve.
export const BENCH = {
  size: 7, subs: 5, perStop: 2, // reservas, limite de trocas e quantas por parada a IA faz
  from: 57, gap: 7,     // minuto em que o técnico da IA começa a trocar (antes, só por lesão) e espera entre uma leva e outra
  wait: 12, waitMax: 30, far: 18, // troca pedida há mais que isso (s): vale também com a bola na mão de um goleiro; e com o lance a mais de far (m) de quem sai
  tired: 0.85,          // fôlego a partir do qual o cansaço começa a pesar (a 0,6 a vaga já pede troca)
  lockGrace: 1.6,       // o jogador da carreira tem de estar bem pior que os outros para sair
  wear: 0.3,            // quanto o teto do fôlego cai em 90 min no ritmo médio (paceRef, m/s)
  paceRef: 3.2,
  halfRest: 0.06,       // e quanto volta no intervalo
  hurtFit: 0.6,         // lesão leve: o fôlego cai a essa fração
  hurtFoul: 0.012,      // chance por falta sofrida
  hurtStrain: 0.0009,   // e por minuto do relógio, num jogador qualquer (× 1,6 menos o fôlego)
};

// Nota do jogador (src/sim/ledger.js): começa em base e cada lance soma. Quatro
// números = peso por função [goleiro, defesa, meio, ataque].
export const RATING = {
  base: 6.05, soft: 8, softK: 0.55, // acima de soft cada lance vale softK
  // Os pesos valem numa partida de ref segundos. Em outra duração os lances comuns pesam
  // v = ref/duração vezes isso, e os raros (gols) v^rareK: a nota diz o mesmo em qualquer uma.
  // solo: o jogador da carreira procura a bola e participa bem mais que os outros.
  ref: 360, rareK: 0.6, rare: ['goal', 'assist', 'conceded'], fixed: ['yellow', 'red', 'ownGoal'], solo: 0.6,
  keyTime: 12,          // passe para finalização: até quanto depois do domínio o chute ainda conta (s)
  goal: [1.4, 1.3, 1.2, 1.05], assist: [0.8, 0.8, 0.75, 0.7], keyPass: 0.2, shot: -0.08, onTarget: 0.16,
  pass: [0.05, 0.06, 0.045, 0.04], passLost: [-0.07, -0.1, -0.09, -0.09],
  tackle: [0.2, 0.32, 0.24, 0.17], interception: [0.1, 0.26, 0.18, 0.13], dribble: [0, 0.13, 0.17, 0.17],
  lost: -0.09, beaten: [-0.18, -0.16, -0.09, -0.04],
  foul: -0.17, yellow: -0.3, red: -1.5, ownGoal: -0.9, badAsk: -0.05,
  fade: { pass: 25, tackle: 5, interception: 5, dribble: 5, save: 6 }, // a enésima repetição vale fade/(fade+n-1)
  save: [0.55, 0, 0, 0], conceded: [-0.3, -0.17, -0.1, -0.07],
  cleanSheet: [0.6, 0.4, 0.15, 0], win: 0.25, loss: -0.2,
  // Na quadra cada um aparece muito mais e saem muitos gols. lance: peso dos comuns por jogador de
  // cada lado e por segundo de jogo previsto · gol: o dos raros, dividido pelos gols que se
  // espera de cada time.
  quadra: { lance: 16, gol: 1.65 },
};

// Carreira de jogador, controlando uma vaga só (src/sim/solo.js e ai.js).
export const SOLO = {
  askTime: 1.6, askMax: 4,  // pedido: quanto vale com a bola no pé de um companheiro, e no total (s)
  hear: 0.1,                // reação de quem tem a bola (s)
  askOpen: 1.9,             // folga pedida na linha do passe (m), menos askTrust × confiança
  askTrust: 1.1,
  askRace: -0.5,            // e quanto o adversário pode chegar antes da bola (s)
  shootMax: 30,             // "chuta": até essa distância do gol (m)
  offerFar: 20, offerOpen: 2.2, // lugar indicado: mais longe que isso de quem tem a bola (m), ou com menos folga na linha do passe (m), chama para vir buscar...
  offerDist: 13, offerTime: 4.5, offerRest: 4, // ...a esta distância dele (m), por tanto tempo, e tanto depois pode chamar de novo (s)
  idleFrom: 4, idleFull: 18, // sem tocar na bola há tanto: os companheiros começam a procurá-lo, e procuram de vez (s)
  idleBonus: 3,             // peso disso na escolha do passe
  idleRate: 0.35,           // chance por decisão de tocar para ele só por isso
  takeWait: 8,                // bola parada com ele, sem comando há tanto (s): cobra sozinho
  awayFrom: 4, awayFull: 9,   // sem comando nenhum há tanto (s): o time passa a jogar sem contar com ele, e de vez
  slackEvery: 12, slackTime: 4.5, // a marcação se distrai a cada tanto, por tanto (s)...
  slack: { easy: 3.5, normal: 2.6, hard: 1.7 }, // ...e abre isso a mais (m)
  taker: 0.08,              // bola parada: a preferência dele na escolha do batedor
};

// Saída de bola (src/sim/saida.js), em s. campo e quadra: de todos no lugar até o apito, no começo de
// cada tempo e depois de um gol · ultima: com o tempo já esgotado · pronto: quanto antes do apito todos
// param de se aquecer · pressa: depois de tanto, um botão de passe ou chute adianta o apito · pique:
// chance de cada um dar uma corridinha · solta: na quadra, a bola está em jogo quando quem a tem andou
// tanto (m).
export const SAIDA = { campo: [5.6, 2.9], quadra: [3.4, 1.4], ultima: 1, pronto: 0.8, pressa: 0.9, pique: 0.25, solta: 0.35 };

// Jogo de quadra (src/sim/rua.js): tempos em s, forças em m/s.
export const RUA = {
  repoe: 0.35, cobra: 0.35, // da bola parada até ela valer: meta, lateral e falta (a saída: SAIDA)
  gol: 3.4, golSeco: 1.5, // fase de gol (s), com e sem a comemoração
  pausa: 0.6,           // as paradas (MATCH.beat) são mais curtas (×)
  espera: 4,            // regra dos quatro segundos: passou disso, a cobrança sai sozinha
  volta: 0.74, raspa: 0.93, // o que a parede devolve: contra ela e ao longo dela (×)
  batida: 2.5,          // a partir daqui a batida na parede faz barulho
  teto: 6,              // rede por cima da quadra (m)
  quente: 12, calor: 1.12, // bola quente: quanto dura e quanto soma no chute (×)
  raca: [2.6, 1.13],    // sem goleiro: quem perdeu a bola volta mais rápido, por quanto tempo (s) e quanto (×)
  pique: 0.65,          // e quem a leva em pique passa menos do trote (×): dá tempo de voltar e de driblar
  // Chute armado: até que distância (m) e a quanto da linha dele dá para jogar a perna, a que
  // distância da perna a bola bate, e quanto a IA tenta (× o block do nível).
  tapa: { longe: 3.4, lado: 1.25, pega: 0.2, tenta: 1.7 },
  // Na quadra a finta é o jogo (× a do campo): quanto erra, engana e protege a bola, quanto a IA
  // morde no primeiro movimento, quantos leem o drible inteiro (os outros não acertam a hora fraca
  // dele), quanto fica para trás quem foi driblado; e o embalo de quem passou (s).
  finta: { erro: 0.5, engana: 1.5, protege: 1.45, morde: 1.7, le: 0.45, fica: 1.3, embala: 0.9 },
  // Moral (0 a 1) que cada lance rende ao time.
  moral: { drible: 0.2, caneta: 0.34, finta: 0.07, bote: 0.1, defesa: 0.09, parede: 0.12, primeira: 0.05, sofreu: 0.18 },
};

// Cabeça do time de quadra (src/sim/quadra.js). Distâncias em m.
export const QUADRA_IA = {
  pensa: [0.2, 0.36],   // sem a bola, escolhe de novo o lugar a cada tanto (s)
  roda: [0.9, 2],       // e quanto espera nele sem receber até mudar de jeito (s)
  perto: 3, entre: 4,   // distância mínima boa até a bola e entre companheiros
  puxa: 0.16, viagem: 0.05, fica: 0.3, // peso da vaga dele e do caminho (por metro); vantagem do lugar de agora
  vai: 1.3,             // tocou e saiu: quanto tempo corre para receber de volta (s)
  chuta: 0.21, cansa: 0.03, // chance mínima do chute; e quanto ela cai por segundo com a bola
  alcance: [19, 11],    // de onde o chute já não vale: com goleiro, sem
  sobe: 0.9, vertical: 1.5, // quanto vale adiantar a bola: no passe e na condução
  toca: 0.16,           // quanto o passe tem de valer a mais que ficar com ela
  folga: 0.06,          // quanto antes de quem a cortaria a bola tem de passar (s)
  muro: 0.45,           // chance de tabelar com a parede quando não há passe direto
  dribla: 1.9, dribla1: 3, // vontade de driblar (× a do campo); no um contra um
  calma: 0.14,          // sem ninguém atrás, só dá o bote com esta folga a mais (m)
  marca: 1.1, solta: 0.13, // distância de quem marca; mais isto por metro que o homem está da bola
  ultimo: [1.7, 3.6],   // sem goleiro, o último fica a esta distância do gol
  // Sem goleiro, quem vai na bola sem ninguém atrás: até onde sai do gol para esperar (m), a que
  // distância da bola fica (mais isto por m/s de quem vem), quanto adianta o lugar dela (s) menos o
  // atraso do nível (×); e quanto morde a finta e entra em quem vem embalado (× a do campo).
  guarda: 7, cola: 1.15, recua: 0.4, adianta: 0.15, atrasa: 0.5, morde: 0.5, encara: 0.15,
  passa: 1, trave: 3,   // ficou para trás da bola: quanto passa à frente dela; e a que distância do gol já não dá tempo
};

export const TEAMS = [
  { name: 'Azul', short: 'AZU', shirt: 0x2f6fe4, shorts: 0xf4f6fa, gk: 0xf2c230 },
  { name: 'Laranja', short: 'LAR', shirt: 0xf07a1a, shorts: 0x20242c, gk: 0x35c46a },
];

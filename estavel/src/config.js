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
  restitution: 0.58,   // quique na grama
  bounceFriction: 0.82,
  minBounce: 0.9,      // abaixo disso a bola para de quicar e rola
  rollDecel: 2.2,      // desaceleração rolando na grama (com 3,0 o passe morria cedo)
  dribbleDecel: 6.5,   // toque de condução: a bola "morde" a grama e espera o jogador
  spinDecay: 0.6,
};

export const PLAYER = {
  radius: 0.38,
  walkSpeed: 2.6,
  jogSpeed: 5.6,
  sprintSpeed: 8.3,
  dribbleFactor: 0.92,   // velocidade com a bola
  accel: 30,
  decel: 34,
  turnRate: 14,          // rad/s
  controlRadius: 0.85,   // alcance para dominar a bola
  maxControlSpeed: 18,   // acima disso a bola não é dominada: só muda de rumo se bater no corpo
  legStretch: 0.15,   // quanto quem está livre estica a perna para bloquear bola rasteira (m)
  chargeTime: 0.42,      // segundos para carregar o chute todo (toque rápido = chute fraco)
  // Chutes: wind = preparação até o pé bater na bola; follow = continuação do movimento.
  kicks: {
    pass: { wind: 0.06, follow: 0.26 },
    through: { wind: 0.06, follow: 0.28 },
    lob: { wind: 0.08, follow: 0.32 },
    shot: { wind: 0.1, follow: 0.38 },
    finesse: { wind: 0.11, follow: 0.42 }, // colocado: parte de dentro do pé, corpo abrindo
    chip: { wind: 0.09, follow: 0.3 },     // cavadinha: pé por baixo da bola, sem continuação longa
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
  kickReachGiveUp: 0.4,     // bola ainda fora do alcance do pé (touchReach) depois disso: o chute é desfeito sem tocar nela (s)
  volleyWind: 0.1, volleyWindMin: 0.05, // voleio: o balanço começa isso antes de a bola chegar ao pé (s); no rebote, no mínimo isso
  // Goleiro
  diveTime: 0.5,
  diveSpeed: 4.8,         // impulso lateral máximo do mergulho (com o alcance dos braços, ~3 m em meio segundo)
  diveRecover: 0.85,       // tempo no chão até levantar (vira de frente, ajoelha, sobe)
  gkJumpTime: 0.55,        // salto na saída do gol para a bola alta (pico na metade)
  gkJumpFrom: 1.9,         // bola acima disso no ponto da saída: ele salta
  gkDiveReach: 1.35,
  // Bote por tempo: a bola só anda quando o pé encosta, então ganha quem chega
  // nela enquanto está longe do pé do adversário. tackleWindow é a distância
  // bola–adversário acima da qual o pé do defensor chega primeiro.
  tackleTime: 0.22,         // 'poke' (esticar o pé): rápido, bola sai espirrada
  tackleSpeed: 9.5,
  pokeReach: 1.15,
  blockWind: 0.12,          // 'block' (entrar com o corpo): demora a armar, mais forte
  blockTime: 0.36,
  blockSpeed: 7.4,
  blockReach: 0.95,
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
  foulChanceBehind: 0.1,    // bote errado por trás vira falta (com marcação colada há mais botes por trás)
  foulChanceBlockBehind: 0.3,
  foulChanceLate: 0.1,      // bote atrasado (pé chega depois do toque) pega o jogador
  foulChanceBlockMiss: 0.22, // entrada com o corpo fora de hora derruba
  foulChanceSlide: 0.12,    // carrinho de frente que pega o jogador
  // Cercar (sem a bola): de frente para quem tem a bola, passos laterais rápidos
  jockeySpeed: 5.0,
  jockeyAccel: 42,
  jockeyDist: 1.7,          // distância que a ajuda tenta manter, do lado do gol
  jockeyGain: 2.4,          // força da ajuda (1/s) e teto dela (m/s)
  jockeyAssist: 2.0,
  jockeyIntercept: 1.25,    // alcance a mais para cortar passe
  jockeyedRange: 3.2,       // quem tem a bola está "cercado" com o marcador a essa distância, de frente
  // Proteção de bola (cercar com a bola e marcador perto) e disputa de ombro
  shieldRange: 1.9,
  shieldFactor: 0.5,        // fração do trote protegendo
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
  footReach: 0.7,          // alcance real da perna, do quadril: todo toque da condução, o domínio e o bote limpo acontecem com a bola até aqui
  looseDist: 2.0,           // bola que escapou além disso do dono (IA ou humano) vira bola solta (carry.js)
  touchAnim: 0.16,          // duração do movimento da perna no toque
  directedTouch: true,      // primeiro toque direcionado com o direcional apertado
  accelBall: 26,            // aceleração conduzindo (sem bola: accel)
  accelClose: 36,           // aceleração na condução curta
  touchLead: 0.3,         // a que distância do corpo (à frente) a bola vai estar na hora do próximo toque
  // Dribles
  closeFactor: 0.7,         // condução curta: fração do trote
  skillCooldown: 0.12,      // curto: dá para emendar um drible no outro
  skillStamina: 0.04,
  // Dribles de skills.js (motor em carry.js). A bola segue o caminho do drible
  // só por velocidade; o erro até o caminho é corrigido por um ganho com teto.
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
  slideTime: 0.55,
  slideReach: 1.25,
  gkReach: 1.0,
  // Encaixe: a bola agarrada segue voando até esse ponto do corpo (alcance dos
  // braços, m; no mergulho os braços vão esticados) e só ali para nas mãos.
  gkCatchArm: 0.5,
  gkCatchArmDive: 0.95,
  gkSpeed: 5.4,
  gkReaction: 0.28,
  // Jogo aéreo
  headTop: 1.95,            // altura máxima que a cabeça alcança sem saltar
  headLow: 1.15,            // abaixo disso a bola é de peito, coxa ou pé
  headReach: 0.62,          // distância horizontal da bola à cabeça para o contato
  headerTime: 0.55,         // duração do salto (pico na metade)
  jumpHeight: 0.5,         // quanto o salto acrescenta ao alcance
  headSpeed: 16,          // força típica de um cabeceio para o gol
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
  pasDriven: 5.5,           // passe forte rasteiro: chega isso a mais que o normal
  pasDrivenMin: 14,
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
  pasCrossSpeedMax: 23.5,   // cruzamento alto: teto da velocidade de saída (escanteio realista)
  pasCrossHead: 1.7,        // altura em que o cruzamento alto chega no ponto
  pasCrossNearHead: 1.15,   // cruzamento tenso no primeiro pau
  pasCrossNearSpeed: 24,
  pasCrossVMax: 27,         // teto da saída do cruzamento de longe (m/s)
  spCornerVMax: 24,         // teto da saída do escanteio (m/s)
  pasCrossRangeErr: 3.5,    // erro de alcance do cruzamento (m, ± para nota de passe 0,4)
  // Bola parada (restarts.js). Lateral com as mãos: alcance e altura de saída.
  spThrowMin: 6,
  spThrowMax: 24,
  spThrowHeight: 2.05,      // bola sobre a cabeça, nas mãos
  spThrowElev: 30,
  spThrowWind: 0.45,        // arremesso: bola atrás da cabeça, arco e soltura (s) e continuação
  spThrowFollow: 0.4,
  // IA cobrando: espera no máximo isso (s) antes de cobrar sozinha.
  spAiWait: { throwin: 1.1, corner: 2.6, freekick: 1.8, kickoff: 0.7, penalty: 1.2, goalkick: 3.5 },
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
// bote (s) · huBurst: arrancada de quem escapou do bote dele (s) · huGk: ajuste
// na reação do goleiro que enfrenta o humano (s; o chute mirado dele entra mais) ·
// huOwnGk: atraso a mais (s) do goleiro do próprio humano (IA, sempre 'normal').
// Calibrado com ia.bot nas sementes 3100–3111, 3300–3309 e 3400–3411 (o 'normal' fora das chaves hu*
// também vale na demo IA×IA; 'easy' e 'hard' só valem contra o humano).
export const DIFFICULTY = {
  easy:   { think: 0.36, read: 0.08, rash: 0.012, margin: -0.05, tackleCd: 1.5, passErr: 0.05, gkReact: 0.18, press: 0.82, cut: 0.6, shotRange: 1, block: 0.15, lag: 0.5, jockeyDist: 2.3, assist: 0.4, attr: -0.1,
    aiRecv: 0.3, aiDribRead: 0, aiBite: 0.6, aiDrib: 0.8, huTackle: 0.14, huMiss: 0.05, huBurst: 0, huGk: -0.08, huOwnGk: 0.14 },
  normal: { think: 0.22, read: 0.22, rash: 0.004, margin: 0.03, tackleCd: 1.0, passErr: 0.01, gkReact: 0.14, press: 1, cut: 1, shotRange: 1, block: 0.3, lag: 0.36, jockeyDist: 1.8, assist: 0.7, attr: 0,
    aiRecv: 0.12, aiDribRead: 0.2, aiBite: 0.45, aiDrib: 1, huTackle: -0.04, huMiss: 0.4, huBurst: 0.3, huGk: -0.21, huOwnGk: 0.3 },
  hard:   { think: 0.15, read: 0.34, rash: 0.001, margin: 0.06, tackleCd: 0.85, passErr: 0, gkReact: 0.04, press: 1.04, cut: 1.25, shotRange: 1.1, block: 0.45, lag: 0.32, jockeyDist: 1.7, assist: 1, attr: 0.1,
    aiRecv: 0.06, aiDribRead: 0.35, aiBite: 0.35, aiDrib: 1.1, huTackle: -0.15, huMiss: 0.7, huBurst: 0.45, huGk: -0.3, huOwnGk: 0.38 },
};

// IA com a bola e na defesa (src/sim/ai.js), fora do que muda por nível.
export const AI_PLAY = {
  aiDribStars: [0, 0.2, 0.4, 0.8, 1.05, 1.2], // vontade de driblar por estrelas (1★ quase não arrisca)
  aiDribZone: [0.08, 0.6, 1, 1.3],  // por zona: terço de defesa, meio, terço de ataque, perto da área
  aiDribEscape: 0.5,      // pressionado e sem passe: a zona pesa no mínimo isso (o drible é a saída)
  aiDribPress: 2,         // e a vontade multiplica por isso (o bote em quem só conduz quase sempre ganha)
  aiShotPow: [0.3, 0.5, 0.65, 0.25], // força do chute normal: perto (<9 m), médio (<19 m), longe; mais até o último ao acaso
  passForward: 0.4,       // passe: quanto vale cada metro à frente (era 0,3)
  passFree: 0.1,          // e chance por decisão de passar sem ninguém apertando (era 0,06)
  markRange: 22, markMax: 2, // marcação individual perto do gol: até essa distância (m) e quantos (eram 32 e 4: ninguém recebia de frente)
  heldFrom: { easy: 3.2, normal: 2.2, hard: 1.5 }, heldRate: 0.06, // humano parado com a bola há tanto (s): entram nele, com esta chance por passo
  aiKickBite: 0.12,       // bote com o passe ou o chute do outro já armado: fração das vezes
  passShot: 4,            // e quanto vale achar alguém em posição de chute na entrada da área
  passFinal: 3,           // no último terço procura esse passe com mais frequência (×)
  shotFrom: 1.1,          // alcance do chute de todos os níveis (× 16, 24 e 29 m, ver onBall)
  crossFrom: 17, crossPress: 4, crossEarly: 0.2, // cruzamento: a que distância da linha de fundo sai sempre (m); antes, só com marcador a tanto (m) ou por esta chance
  runRate: 0.012,        // desmarque em profundidade: chance por passo de alguém arrancar (era 0,01)
  settleAtt: 0.2, settleDef: 0.32, // quanto o lugar pedido demora a valer, com e sem a bola (s): tira a corrida que vai e volta
  space: 7, spaceOwner: 8.5, // com a bola: folga que cada um guarda de um companheiro e de quem tem a bola (m)
  aiThrough: 0.5,         // companheiro em desmarque nas costas da zaga: chance de lançar nele (era 0,8; com o desmarque segurando na linha o lançamento sai o dobro de vezes)
  aiShotBlocked: 0.5,    // defensor fechando a linha do chute: chance de não chutar (drible ou passe antes)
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
  runFresh: 0.9,          // passe em profundidade da IA: só nos primeiros segundos da corrida
  runMateRate: 0.5,       // companheiros do humano pedem a corrida sozinhos com essa fração da frequência da IA
  cueShortTime: 2.6,      // quanto tempo quem veio buscar fica oferecendo (s)
  cueShortDist: 8,        // a que distância de quem tem a bola ele para (m)
  cueShortLane: 1.8,      // folga mínima da linha do passe até o adversário mais perto (m)
  aiShortPress: 3.4,      // IA: adversário a essa distância de quem tem a bola faz um companheiro vir buscar
  aiShortCd: 2.5,         // espera entre dois "vem buscar" da IA no time (s)
  mateShortCd: 7,         // companheiros do humano, por conta própria: espera maior...
  mateShortChance: 0.35,  // ...e só às vezes
  recoverDist: 5,         // sem a bola, longe isso (m) do lugar e com a bola atrás dele: volta no pique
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
  gkSpread: 1.15,       // saindo no atacante, chute de perto: abre braços e pernas e alcança isso a mais
  gkSmotherFoul: 0.15,  // chegou tarde no pé: chance de derrubar (pênalti)
  gkSmotherRun: 0.3,    // atacante em pique (bola à frente do pé): a mais na chance do abafa limpo
  gkCatch: 0.9,         // chance base de segurar a bola que chega nele (menos a dificuldade do lance)
  gkBodyLat: 0.75,      // sem segurar, bola que vem a menos disso do alcance (de lado) bate no corpo
  gkClaimDepth: 8.5,    // cruzamento: até onde sai do gol para buscar (mais com rushing)
  gkPunchCrowd: 2,      // atacantes disputando perto do ponto: soca em vez de agarrar
  gkPunchLow: 2.1,      // com um só por perto: agarra acima dessa altura (m), abaixo disputa e soca
  gkHeadRun: 5,         // cruzamento: velocidade (m/s) com que conta que o atacante chega para cabecear antes dele
  gkHeadMargin: 0.55,   // e quanto antes (s) o atacante tem de chegar para ele desistir de sair
  gkQuickThink: 0.45,   // reposição rápida: segura pelo menos isso antes de soltar
  gkWait: 1.1,          // reposição normal
  gkHoldMax: 4.2,       // ganhando no fim: segura até isso
  gkThrowMax: 24,       // até aqui lança com a mão; mais longe, chuta
  gkClearLane: 7,       // reposição: adversário na frente até isso (m), na linha da bola, faz esperar
  gkBeat: 7,        // chance de a bola forte no limite do alcance passar pelos dedos
};

// Time que pensa junto (src/sim/tactics.js). Distâncias em metros, no sentido
// do ataque do time.
export const TACTICS = {
  tacSense: { easy: 0.4, normal: 0.75, hard: 1 }, // quanto o nível lê o jogo (gatilhos, postura)
  tacGapDM: 13,          // sem a bola: meio no máximo a isso da linha da zaga
  tacGapMF: 13,          // e ataque a isso do meio
  tacWidthDef: 0.8,      // largura sem a bola (fração da de base) e quanto desliza para o lado da bola
  tacShiftDef: 0.32,
  tacWidthPoss: 1.08,    // com a bola o time se abre
  tacLineUp: 4.5,        // velocidade da linha subindo e descendo (m/s)
  tacLineDown: 7,
  tacLineStep: 5,        // bola saindo da nossa área: a linha sobe
  tacLineDrop: 6,        // lançamento possível nas costas: a linha recua
  tacLinePress: 2,       // pressionando: a linha acompanha
  tacPressTime: 1.6,     // quanto dura a pressão depois de um gatilho (s)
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
  // Posição por função (tactics.js, anchorOf). Sem a bola, distância à linha da zaga:
  tacGapHold: 7,         // volante protegendo a frente da zaga
  tacGapWide: 16,        // pontas recompondo (máximo)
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
  laneCut: 0.3,          // sem a bola, quanto o meio puxa para a linha do passe do adversário mais perto
};

export const MATCH = {
  duration: 360,        // segundos reais de jogo
  displayMinutes: 90,   // o relógio mostra 90 minutos
  stoppage: 6,          // acréscimo máximo de cada tempo (s): espera o lance perigoso acabar
  advantageTime: 2.5,   // quanto dura a vantagem antes de o juiz deixar seguir
  // Gol: quanto dura a fase de comemoração (s) até a saída de bola. Quem marcou
  // corre para a lateral ou o escanteio mais perto (celebRun: tempo de corrida de
  // cada comemoração, s), os companheiros perto vão até ele, quem sofreu para.
  goalPhase: 4.8,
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
};

// Carreira de jogador, controlando uma vaga só (src/sim/solo.js e ai.js).
export const SOLO = {
  askTime: 1.6, askMax: 4,  // pedido: quanto vale com a bola no pé de um companheiro, e no total (s)
  hear: 0.1,                // reação de quem tem a bola (s)
  askOpen: 1.9,             // folga pedida na linha do passe (m), menos askTrust × confiança
  askTrust: 1.1,
  askRace: -0.5,            // e quanto o adversário pode chegar antes da bola (s)
  shootMax: 30,             // "chuta": até essa distância do gol (m)
  idleFrom: 12, idleFull: 45, // sem tocar na bola há tanto: os companheiros começam a procurá-lo, e procuram de vez (s)
  idleBonus: 3,             // peso disso na escolha do passe
  idleRate: 0.35,           // chance por decisão de tocar para ele só por isso
  takeWait: 8,                // bola parada com ele, sem comando há tanto (s): cobra sozinho
  awayFrom: 4, awayFull: 9,   // sem comando nenhum há tanto (s): o time passa a jogar sem contar com ele, e de vez
  slackEvery: 16, slackTime: 4.5, // a marcação se distrai a cada tanto, por tanto (s)...
  slack: { easy: 3.5, normal: 2.6, hard: 1.7 }, // ...e abre isso a mais (m)
  taker: 0.08,              // bola parada: a preferência dele na escolha do batedor
};

export const TEAMS = [
  { name: 'Azul', short: 'AZU', shirt: 0x2f6fe4, shorts: 0xf4f6fa, gk: 0xf2c230 },
  { name: 'Laranja', short: 'LAR', shirt: 0xf07a1a, shorts: 0x20242c, gk: 0x35c46a },
];

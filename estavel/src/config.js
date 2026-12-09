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
    pass: { wind: 0.05, follow: 0.26 },
    through: { wind: 0.06, follow: 0.28 },
    lob: { wind: 0.08, follow: 0.32 },
    shot: { wind: 0.1, follow: 0.38 },
    finesse: { wind: 0.11, follow: 0.42 }, // colocado: parte de dentro do pé, corpo abrindo
    chip: { wind: 0.09, follow: 0.3 },     // cavadinha: pé por baixo da bola, sem continuação longa
  },
  // Goleiro
  diveTime: 0.5,
  diveSpeed: 4.8,         // impulso lateral máximo do mergulho (com o alcance dos braços, ~3 m em meio segundo)
  diveRecover: 0.4,        // tempo no chão até levantar
  gkDiveReach: 1.35,
  // Bote por tempo: a bola só anda quando o pé encosta, então ganha quem chega
  // nela enquanto está longe do pé do adversário. tackleWindow é a distância
  // bola–adversário acima da qual o pé do defensor chega primeiro.
  tackleTime: 0.22,         // 'poke' (esticar o pé): rápido, bola sai espirrada
  tackleSpeed: 9.5,
  tackleReach: 1.05,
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
  tackleSlope: 2.2,         // quanto a chance muda por metro de margem
  tackleHumanBonus: 0.25,   // ajuda para o jogador humano (a bola colada ao pé deixava a chance em ~20%)
  tackleHoming: 5,          // bote do humano: quanto o pé acompanha a bola (rad/s)
  jockeyWindow: 0.09,       // cercando, a janela aumenta (precisa da bola menos longe)
  blockWindow: 0.07,
  closeWindow: 0.05,        // condução curta: bola mais colada
  shieldWindow: 0.18,       // protegendo a bola com o corpo
  behindWindow: 0.2,        // por trás, com o corpo do adversário no caminho
  touchGuard: 0.07,         // logo depois de um toque o pé está na bola: perde
  tackleLuck: 0.06,         // sorte só como tempero (± metade disso na margem)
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
  leash: 1.2,               // distância máxima da bola ao pé por movimento próprio
  loseDist: 2.6,          // bola mais longe que isso: perdeu o controle
  touchAnim: 0.16,          // duração do movimento da perna no toque
  directedTouch: true,      // primeiro toque direcionado com o direcional apertado
  accelBall: 26,            // aceleração conduzindo (sem bola: accel)
  accelClose: 36,           // aceleração na condução curta
  touchLead: 0.3,         // distância à frente em que o toque procura deixar a bola
  // Dribles
  closeFactor: 0.7,         // condução curta: fração do trote
  cutTime: 0.3,
  stepoverTime: 0.4,
  spinTime: 0.52,
  skillCooldown: 0.12,      // curto: dá para emendar um drible no outro
  skillStamina: 0.04,
  stepoverFool: 0.65,       // chance de o marcador da IA cair na pedalada
  // Dribles de skills.js (motor em carry.js). A bola segue o caminho do drible
  // só por velocidade; o erro até o caminho é corrigido por um ganho com teto.
  sklGain: 18,              // correção da bola até o caminho pedido (1/s)
  sklCorrMax: 4,            // teto dessa correção (m/s): nunca vira salto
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
export const DIFFICULTY = {
  easy:   { think: 0.4, read: 0.08, rash: 0.012, margin: -0.05, tackleCd: 1.5, passErr: 0.08, gkReact: 0.09, press: 0.82, cut: 0.6, shotRange: 0.92, block: 0.15, lag: 0.5, jockeyDist: 2.3, assist: 0.4, attr: -0.2 },
  normal: { think: 0.22, read: 0.22, rash: 0.004, margin: 0.03, tackleCd: 1.0, passErr: 0.01, gkReact: 0, press: 1, cut: 1, shotRange: 1, block: 0.3, lag: 0.36, jockeyDist: 1.8, assist: 0.7, attr: 0 },
  hard:   { think: 0.15, read: 0.28, rash: 0.001, margin: 0.06, tackleCd: 0.85, passErr: 0, gkReact: -0.04, press: 1.04, cut: 1.25, shotRange: 1.04, block: 0.35, lag: 0.32, jockeyDist: 1.7, assist: 1, attr: 0.05 },
};

// Goleiro com leitura (src/sim/keeper.js). Atributos do goleiro (p.attrs:
// reflexes, reach, handling, positioning, rushing, kicking; 0,5 = média) mexem
// em cima destes números.
export const KEEPER_AI = {
  gkAngleMin: 1.1,      // fechando o ângulo: distância mínima da linha do gol (m)
  gkAngleMax: 3.3,      // máxima com o atacante de frente (mais que isso e a cavadinha da IA entra)
  gkSweepMax: 8,        // líbero: quanto sai com a bola longe, atrás da própria zaga
  gkRushDist: 24,       // um contra um: atacante sozinho a menos disso do gol
  gkSmotherReach: 1.3,  // alcance do abafa (mãos e corpo no chão)
  gkClaimDepth: 6.5,    // cruzamento: até onde sai do gol para buscar (mais com rushing)
  gkPunchCrowd: 2,      // atacantes disputando perto do ponto: soca em vez de agarrar
  gkQuickThink: 0.45,   // reposição rápida: segura pelo menos isso antes de soltar
  gkWait: 1.1,          // reposição normal
  gkHoldMax: 4.2,       // ganhando no fim: segura até isso
  gkThrowMax: 24,       // até aqui lança com a mão; mais longe, chuta
  gkBeat: 5,        // chance de a bola forte no limite do alcance passar pelos dedos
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
};

export const MATCH = {
  duration: 360,        // segundos reais de jogo
  displayMinutes: 90,   // o relógio mostra 90 minutos
  stoppage: 6,          // acréscimo máximo de cada tempo (s): espera o lance perigoso acabar
  advantageTime: 2.5,   // quanto dura a vantagem antes de o juiz deixar seguir
};

export const TEAMS = [
  { name: 'Azul', short: 'AZU', shirt: 0x2f6fe4, shorts: 0xf4f6fa, gk: 0xf2c230 },
  { name: 'Laranja', short: 'LAR', shirt: 0xf07a1a, shorts: 0x20242c, gk: 0x35c46a },
];

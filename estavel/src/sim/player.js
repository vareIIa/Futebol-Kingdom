// Posições-base em coordenadas do próprio time: x de -1 (gol próprio) a 1, z de -1 a 1.
export const FORMATION_442 = [
  { role: 'GK', x: -0.96, z: 0 },
  { role: 'DF', x: -0.62, z: -0.62 }, { role: 'DF', x: -0.7, z: -0.2 },
  { role: 'DF', x: -0.7, z: 0.2 }, { role: 'DF', x: -0.62, z: 0.62 },
  { role: 'MF', x: -0.22, z: -0.7 }, { role: 'MF', x: -0.3, z: -0.22 },
  { role: 'MF', x: -0.3, z: 0.22 }, { role: 'MF', x: -0.22, z: 0.7 },
  { role: 'FW', x: 0.18, z: -0.16 }, { role: 'FW', x: 0.18, z: 0.16 },
];

export class Player {
  constructor(id, team, slot, role, homeX, homeZ) {
    this.id = id; this.team = team; this.slot = slot; this.role = role;
    this.homeX = homeX; this.homeZ = homeZ;
    // Lugar na formação (índice de squad.js). Nasce igual a slot, que é a vaga na
    // escalação e não muda; seat, home* e role mudam se o técnico mexe no time.
    this.seat = slot;
    // Quem está na vaga (bench.js): pid identifica a pessoa e muda na troca; o id
    // é da vaga e não muda. Sem elenco da carreira, nome e número saem do time.
    this.pid = `t${team}-${slot + 1}`; this.name = null; this.number = null; this.pos = null; this.look = null;
    this.x = 0; this.z = 0; this.vx = 0; this.vz = 0; this.facing = 0;
    this.px = 0; this.pz = 0; this.pFacing = 0;
    this.stamina = 1; // fôlego: 0 (exausto) a 1
    this.fit = 1;     // teto do fôlego, que cai com o desgaste da partida
    this.hurt = false; // sentiu: segue em campo, mais lento, até sair
    this.dribPhase = 0;
    // Fase da passada (avança com a distância percorrida). A simulação usa para
    // saber quando um pé chega na bola; o desenho usa para mexer as pernas.
    this.stride = id * 1.7; this.pStride = this.stride;
    // Cartões: amarelos recebidos (0 ou 1) e expulso (sai do campo e não volta).
    this.yellow = 0; this.sentOff = false;
    this.resetState();
  }

  resetState() {
    this.vx = 0; this.vz = 0;
    // ação em curso: 'none' | 'tackle' | 'slide' | 'recover' | 'stun' | 'skill'
    this.action = 'none'; this.actionT = 0; this.adx = 0; this.adz = 0; this.hit = false;
    // Drible em curso (carry.js, dados em skills.js). Lidos pela animação:
    // skill = id do drible em skills.js · skillT = s desde o começo · skillDur =
    // duração total · skillDir = +1 versão canônica, -1 espelhada (o "lado" de
    // skills.js) · skillFoot = pé do toque decisivo (0 esquerdo, 1 direito) ·
    // skillQ = qualidade 0..1 · skillH0 = rumo de entrada (eixos do drible).
    // sk = estado interno do motor (só a simulação usa).
    this.skill = null; this.skillDir = 1; this.skillDur = 1; this.skillSpeed = 0; this.skillCd = 0;
    this.skillT = 0; this.skillFoot = 1; this.skillQ = 1; this.skillH0 = 0; this.skillChain = 0; this.sk = null; this.sklEsp = null;
    this.foolT = 0; this.foolVX = 0; this.foolVZ = 0; // caiu numa finta: deslizando (só velocidade)
    // Perfil do deslize: duração, velocidade de quando caiu e se é em sino (de lado).
    this.foolDur = 0; this.foolV0X = 0; this.foolV0Z = 0; this.foolBell = false;
    this.boostT = 0; this.close = false;
    this.feintT = 0; this.feintDur = 1;       // pedalada em curso (não trava o movimento)
    this.wishX = 0; this.wishZ = 0;           // direção pedida no direcional
    this.fromX = 0; this.fromZ = 0;
    // Condução (carry.js, touch.js): tp = o próximo toque combinado { n: passos até
    // ele, foot, kind: parte do pé, f e s: onde a bola estará em relação ao corpo,
    // b: direção do empurrão }; touchKind e touchAng: parte do pé e direção (mundo)
    // do último toque; tvAng e tvTurn: rumo do comando e quanto ele vem girando;
    // pertoD, pertoP, pertoEm: distância da bola no último passo da condução, a prevista
    // para o seguinte, e quando foi.
    this.tp = null; this.touchKind = ''; this.touchAng = 0; this.tvAng = null; this.tvTurn = 0; this.pertoD = 0; this.pertoP = 0; this.pertoEm = -9;
    // chute ou passe armado (kick) e a animação dele
    // (armT: há quanto tempo o humano arma o chute, com o botão apertado; armAt: em que passo)
    this.armT = 0; this.armAt = -1;
    this.kick = null; this.kickKind = 'pass'; this.kickDur = 1; this.kickWind = 0; this.kickFoot = 1; this.kickAng = 0;
    this.diveSpeed = 0; this.diveH = 1; this.downT = 0; // mergulho do goleiro
    this.tvx = 0; this.tvz = 0; // velocidade que o jogador quer atingir
    this.touchT = 0; this.touchCd = 0; this.touchSide = 0;
    this.kickT = 0; this.tackleCd = 0;
    this.diveT = 0; this.diveDir = 0; this.threatT = 0; this.holdT = 0;
    this.aiT = 0; this.aiDx = 0; this.aiDz = 0; this.aiSprint = false; this.aiMove = false; this.aiShield = 0; this.aiShieldFrom = null;
    // Jogo aéreo: action 'header' é o salto/cabeceio; headKind diz o que saiu dele
    // ('goal' | 'clear' | 'pass' | 'flick'); kickStyle 'volley' marca o chute de primeira no ar.
    this.headCd = 0; this.headKind = ''; this.kickStyle = '';
    // Movimentação sem bola: runT > 0 é um desmarque em curso (para runX, runZ);
    // call = está pedindo a bola; mark = adversário que ele marca.
    this.runT = 0; this.runX = 0; this.runZ = 0; this.runCd = 0; this.call = false; this.mark = null;
    // Comandos de companheiro (ai.js), para o desenho ler:
    // runCue: está fazendo a corrida em profundidade pedida (LB do humano no
    //   toque, ou a IA pedindo); runDur: duração dela (s).
    // callShort: veio buscar (RB do humano no toque, ou a IA): para numa linha
    //   de passe livre perto de quem tem a bola (callX, callZ), por callT s.
    // cueHuman: o pedido foi do humano (indicators.js marca esse companheiro).
    // burstT: arrancada do desmarque recém-escolhido (tactics.js, s).
    this.runCue = false; this.runDur = 0; this.callShort = false; this.callT = 0; this.callX = 0; this.callZ = 0;
    this.cueHuman = false; this.burstT = 0;
    // Defesa. jockey: cercando (de frente para quem tem a bola, passos laterais);
    // shield: protegendo a bola com o corpo; tackleKind: forma do bote em curso
    // ('poke' esticar o pé | 'block' entrar com o corpo | '' nenhum); tackleWon:
    // desfecho do último bote (vale durante o 'recover' que vem depois);
    // duel/duelSide: ombro a ombro correndo, com o adversário à direita (+1) ou à
    // esquerda (-1) do corpo; helpPress: companheiro mandado pressionar.
    this.jockey = false; this.jockeyT = 0; this.shield = false; this.shieldX = 0; this.shieldZ = 0;
    this.tackleKind = ''; this.tackleWon = false;
    this.duel = false; this.duelSide = 0; this.duelWin = 0; this.helpPress = false;
    // Reação ao lance (moods.js): nome, s desde o começo, duração, versão do gesto e ponto de interesse.
    this.mood = ''; this.moodT = 0; this.moodDur = 0; this.moodK = 0; this.moodX = 0; this.moodZ = 0;
    this.gkRushAt = -9; // goleiro: última vez (m.time) em que saía no atacante (keeper.js)
    this.gkHand = '';     // goleiro repondo com a mão: 'roll' (rolando) | 'over' (por cima do ombro)
    // Sem a bola (offball.js): lado (±1) para onde o corpo está aberto em relação ao rumo; recuando de costas.
    this.openS = 0; this.back = false;
    // Para a animação: goleiro recuando de costas, duração total da ação em curso
    // (action/actionT) e força do chute ou passe já no armar (0 a 1).
    this.backpedal = false; this.actionDur = 0; this.kickPower = 0;
    this.prevAction = 'none'; this.prevActionT = 0;
    // Bola parada: fica na barreira até a cobrança sair.
    this.wall = false;
    // Para a animação (passe e bola parada):
    // setPiece: '' ou o tipo da cobrança que ele vai bater e ainda não bateu
    //   ('throwin' | 'corner' | 'freekick' | 'penalty' | 'kickoff' | 'goalkick');
    //   no 'throwin' a bola está nas mãos, sobre a cabeça (y ≈ PLAYER.spThrowHeight).
    // kickKind 'throw': lateral com as mãos (kickT/kickWind/kickDur como no chute;
    //   a bola sai das mãos no fim do kickWind).
    // kickVariant: detalhe do passe ('' | 'driven' forte rasteiro | 'free' mira
    //   livre | 'lofted' profundidade por cima | 'high' / 'near' / 'low'
    //   cruzamento alto, tenso no primeiro pau, rasteiro | 'throw').
    // kickHold: 0 a 1 enquanto o humano segura o botão do passe (perna armada,
    //   esperando soltar); 0 no resto do tempo.
    this.setPiece = ''; this.kickVariant = ''; this.kickHold = 0;
    // kickLock: depois de um chute parado (ou de bola parada), tempo que ele
    //   ainda fica no lugar terminando o gesto (s).
    // gkJumpT: goleiro saltando na bola alta (s que faltam; o salto dura PLAYER.gkJumpTime).
    // gkCatchFly: encaixe em curso — a bola já é dele, mas ainda voa até as mãos (s).
    // celeb: na fase de gol, o papel na comemoração ('' | 'scorer' | 'mate' |
    //   'down' do time que sofreu); celebKind: a comemoração de quem marcou
    //   (id em CELEBRATIONS, celebration.js); celebT: s desde o gol; celebS: s desde
    //   que parou; celebRole/celebQ: jeito do companheiro e quem ele procura.
    // volleyQ: voleio armado esperando a bola chegar ({ t, clear, seq }, aerial.js);
    // volleySeq: a bola (kickSeq) sobre a qual ele já decidiu se vai de voleio.
    // volleyArmed: para o desenho — voleio armado, a bola ainda vem pelo ar
    //   (kickWind é o tempo até o contato, como num chute).
    this.volleyArmed = false;
    this.kickLock = 0; this.gkJumpT = 0; this.gkCatchFly = 0; this.volleyQ = null; this.volleySeq = -1;
    this.gkCatchX = 0; this.gkCatchY = 1; this.gkCatchZ = 0; this.gkCatchV = 6; // ponto do encaixe (relativo ao corpo) e velocidade da bola até ele
    this.celeb = ''; this.celebKind = ''; this.celebT = 0; this.celebPhase = ''; this.celebX = 0; this.celebZ = 0; this.celebS = 0; this.celebRole = ''; this.celebQ = -1;
  }

  savePrev() { this.px = this.x; this.pz = this.z; this.pFacing = this.facing; this.pStride = this.stride; }

  get speed() { return Math.hypot(this.vx, this.vz); }
  get busy() { return this.action !== 'none'; }
}

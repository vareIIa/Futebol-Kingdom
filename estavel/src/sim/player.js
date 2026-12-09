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
    this.x = 0; this.z = 0; this.vx = 0; this.vz = 0; this.facing = 0;
    this.px = 0; this.pz = 0; this.pFacing = 0;
    this.stamina = 1; // fôlego: 0 (exausto) a 1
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
    this.skillT = 0; this.skillFoot = 1; this.skillQ = 1; this.skillH0 = 0; this.skillChain = 0; this.sk = null;
    this.foolT = 0; this.foolVX = 0; this.foolVZ = 0; // caiu numa finta: deslizando (só velocidade)
    this.boostT = 0; this.close = false;
    this.feintT = 0; this.feintDur = 1;       // pedalada em curso (não trava o movimento)
    this.wishX = 0; this.wishZ = 0;           // direção pedida no direcional
    this.fromX = 0; this.fromZ = 0;
    this.drag = false; this.dragSide = 0;     // arrastando a bola numa virada
    // chute ou passe armado (kick) e a animação dele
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
    // Defesa. jockey: cercando (de frente para quem tem a bola, passos laterais);
    // shield: protegendo a bola com o corpo; tackleKind: forma do bote em curso
    // ('poke' esticar o pé | 'block' entrar com o corpo | '' nenhum); tackleWon:
    // desfecho do último bote (vale durante o 'recover' que vem depois);
    // duel/duelSide: ombro a ombro correndo, com o adversário à direita (+1) ou à
    // esquerda (-1) do corpo; helpPress: companheiro mandado pressionar.
    this.jockey = false; this.jockeyT = 0; this.shield = false; this.shieldX = 0; this.shieldZ = 0;
    this.tackleKind = ''; this.tackleWon = false;
    this.duel = false; this.duelSide = 0; this.duelWin = 0; this.helpPress = false;
    // Para a animação: goleiro recuando de costas, duração total da ação em curso
    // (action/actionT) e força do chute ou passe já no armar (0 a 1).
    this.backpedal = false; this.actionDur = 0; this.kickPower = 0;
    this.prevAction = 'none'; this.prevActionT = 0;
    // Bola parada: fica na barreira até a cobrança sair.
    this.wall = false;
  }

  savePrev() { this.px = this.x; this.pz = this.z; this.pFacing = this.facing; this.pStride = this.stride; }

  get speed() { return Math.hypot(this.vx, this.vz); }
  get busy() { return this.action !== 'none'; }
}

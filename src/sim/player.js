import { Math } from '../core/mat.js';
import { SIM_DT } from '../config.js';
import { angleDiff, clamp } from './util.js';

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
    this.hum = null; // o humano que o controla agora (humanos.js)
    this.x = 0; this.z = 0; this.vx = 0; this.vz = 0; this.facing = 0;
    this.px = 0; this.pz = 0; this.pFacing = 0;
    // Embalo (motion.js): aceleração (m/s²) e giro do corpo (rad/s) agora, e o giro no
    // começo do passo. Saem do movimento de verdade, venha de onde vier (savePrev).
    this.ax = 0; this.az = 0; this.w = 0; this.pw = 0; this.pvx = 0; this.pvz = 0;
    this.stamina = 1; // fôlego: 0 (exausto) a 1
    this.fit = 1;     // teto do fôlego, que cai com o desgaste da partida
    this.hurt = false; // sentiu: segue em campo, mais lento, até sair
    this.dribPhase = 0;
    // Fase da passada (avança com a distância percorrida). A simulação usa para
    // saber quando um pé chega na bola; o desenho usa para mexer as pernas.
    this.stride = id * 1.7; this.pStride = this.stride;
    this.passada = 1; // quanto o passo dele é mais longo que o comum (attributes.js, passadaDe)
    // Cartões: amarelos recebidos (0 ou 1) e expulso (sai do campo e não volta).
    this.yellow = 0; this.sentOff = false;
    this.resetState();
  }

  resetState() {
    // ax, az: aceleração do último passo (m/s², no mundo, até 20); w: giro do corpo
    // (rad/s). Medidos em savePrev, venham de onde vierem; a animação lê o peso daqui.
    this.vx = 0; this.vz = 0; this.pvx = 0; this.pvz = 0; this.ax = 0; this.az = 0; this.w = 0; this.pw = 0;
    // ação em curso: 'none' | 'tackle' | 'slide' | 'recover' | 'stun' | 'skill' | 'queda' (queda.js) | 'acro' (acrobatics.js) | 'header' (heading.js)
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
    // O caminho entre o analógico e o corpo de quem joga (direcional.js explica cada um; gF: o que o ritmo tira da
    // velocidade pedida; gEm: em que passo foi a última vez). toqueEm: em que passo foi o último toque na bola.
    this.gModo = 0; this.gPara = 0; this.gT = 0; this.gA = 0; this.gW = 0; this.gE = 0; this.gS = 0; this.gR = 0; this.gC = 0; this.gX = 0; this.gZ = 0; this.gL = 0; this.gK = 1; this.gF = 1; this.gEm = -9; this.gV = 0; this.gRoda = false;
    this.adiCmd = 0; this.adiA = 0; this.adiEm = -99; this.adiN = 0; this.adiK = 0; // adiantou a bola, ou vai adiantar (adianta.js)
    this.miraZ = NaN; this.tempoG = 0; this.tempoAte = -1; // o canto que mirou no chute, e o tempo dele (tempo.js)
    this.largouEm = -999; // levantou a bola para o voleio neste passo (embaixada.js)
    this.travado = false; this.rosto = 0; this.disfarce = false; // anda sem virar o corpo, que fica no rumo rosto; vai disfarçar o domínio (modos.js)
    this.toqueEm = -99; this.retos = 0; // retos: quantos toques seguidos ele deu correndo reto, com espaço (carry.js, nextTouch)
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
    // Mergulho do goleiro; caído por downT s, de um total de downT0 (downDive: caiu do mergulho,
    // não do abafa); última defesa e quando foi (m.time).
    // (diveCurta: caiu na bola ao lado, sem voar; diveTc, diveA: em quantos s do impulso a mão chega nela e a que
    // distância do corpo; diveVai, diveLat, diveSeq: se chega, o quanto se estica (0 a 1) e para que chute; keeper.js, mergulha.)
    this.diveCurta = false; this.diveTc = 0.3; this.diveA = 1; this.diveV0 = 0; this.diveVai = false; this.diveLat = 0; this.diveSeq = -1;
    this.gkPega = 9; // s desde que a bola chegou às mãos (carry.js, attachBall)
    this.diveSpeed = 0; this.diveH = 1; this.downT = 0; this.downT0 = 0; this.downDive = false; this.gkSave = ''; this.gkSaveAt = -9;
    this.noChao = false; // se levantando de um carrinho
    this.tvx = 0; this.tvz = 0; // velocidade que o jogador quer atingir
    this.pressa = 1; // 0 (só se ajeitando) a 1 (no lance): com quanta força ele muda de velocidade (match.js, apressa)
    this.touchT = 0; this.touchCd = 0; this.touchSide = 0;
    // Domínio combinado (carry.js, preparaPe): em quantos passos a bola chega (-1: não vem),
    // onde vai estar (frente, lado, altura), o rumo do pé, com que pé e com que parte dele.
    this.gkMode = ''; this.gkClaim = ''; this.kickWeak = false; // (o desenho lê: declarados aqui, a repetição os grava)
    this.rcvN = -1; this.rcvF = 0; this.rcvS = 0; this.rcvY = 0; this.rcvB = 0; this.rcvFoot = 0; this.rcvK = 'dentro'; this.rcvTick = -9; this.rcvJa = 0;
    // Domínio (dominio.js): a parte do corpo em que a bola bateu ('chao': o pé, no chão), por quantos
    // passos ainda cede com ela (cedeN) e há quanto tempo foi (cedeT, contando para trás); a pancada
    // (m/s), onde foi (frente, lado, altura) e em que rumo ela vinha (mundo); o pé ou a coxa que a
    // recebeu; e o erro.
    this.cedeK = ''; this.cedeN = 0; this.cedeT = 0; this.cedeV = 0; this.cedeF = 0; this.cedeS = 0; this.cedeY = 0; this.cedePe = 1;
    this.cedeUX = 0; this.cedeUZ = 0; this.cedeErra = 0; this.cedeAng = 0; this.cedeSeq = -1;
    this.kickT = 0; this.tackleCd = 0;
    this.diveT = 0; this.diveDir = 0; this.threatT = 0; this.holdT = 0;
    this.aiT = 0; this.aiDx = 0; this.aiDz = 0; this.aiSprint = false; this.aiMove = false; this.aiShield = 0; this.aiShieldFrom = null;
    // Jogo aéreo: action 'header' é o cabeceio, com ou sem salto (heading.js, com os campos dele);
    // kickStyle 'volley' marca o chute de primeira no ar.
    this.headCd = 0; this.headKind = ''; this.headOpp = -1; this.kickStyle = '';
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
    this.qVaga = ''; this.qJeito = 0; this.qAte = 0; this.qx = 0; this.qz = 0; this.qT = 0; this.qVai = 0; this.qVem = 0; this.qVolta = false; this.aiTapaK = null; this.aiTapa = false; this.raca = 0; // na quadra (quadra.js; raca: rua.js)
    this.tabJ = ''; this.tabCom = -1; this.tabX = 0; this.tabEm = 0; this.olhaAte = 0; // tabela (tabela.js)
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
    this.aquece = ''; this.aqLado = 0; // o gesto do mood 'aquece' (saida.js) e de que lado: 0 esquerdo, 1 direito
    this.gkRushAt = -9; // goleiro: última vez (m.time) em que saía no atacante (keeper.js)
    this.gkHand = '';     // goleiro repondo com a mão: 'roll' (rolando) | 'over' (por cima do ombro)
    // Sem a bola (offball.js): lado (±1) para onde o corpo está aberto em relação ao rumo; recuando de costas.
    this.openS = 0; this.back = false;
    // Para onde o corpo está virando (rad; miraV 1: em relação ao rumo da corrida) e com que ganho (0: só segue a corrida). A passada prevê o giro com isto.
    this.mira = this.miraV = this.miraK = 0;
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
    // kickFam: que passe é (passes.js: 'chapa', 'trivela'...; '' = não é passe); kickPrim:
    // passe de primeira armado, com a bola ainda a caminho (kicks.js, armaPrimeira); primSeq: em
    // que bola a IA já decidiu isso; kickErra: furou (kicks.js, desarma), a perna passa por onde
    // a bola estaria.
    // Goleiro na mão do jogador (goleiro-controle.js): bola no chão, gesto de pô-la lá (s que faltam), botão guardado.
    this.gkPes = false; this.gkSolta = 0; this.gkBt = ''; this.gkBtT = 0; this.gkAndou = false;
    this.setPiece = ''; this.kickVariant = ''; this.kickFam = ''; this.kickPrim = false; this.kickErra = false; this.primSeq = -1; this.kickHold = 0;
    // kickLock: depois de um chute parado (ou de bola parada), tempo que ele
    //   ainda fica no lugar terminando o gesto (s).
    // gkJumpT: goleiro saltando na bola alta (s que faltam; o salto dura PLAYER.gkJumpTime).
    // gkCatchFly: encaixe em curso — a bola já é dele, mas ainda voa até as mãos (s).
    // celeb*: a comemoração do gol (celebration.js explica cada um).
    // volleyQ: voleio armado esperando a bola chegar ({ t, clear, seq, x, z, F }: quanto falta, e
    //   onde e virado para onde ele tem de estar; acrobatics.js);
    // volleySeq, volleyVai: a bola (kickSeq) sobre a qual ele já decidiu, e o quê (volleyChoice).
    // volleyLado, volleyX, volleyZ, volleyF: para o desenho — a perna passa por fora (bola alta), e
    //   onde e virado para onde o corpo vai estar no contato.
    // volleyArmed: para o desenho — voleio armado, a bola ainda vem pelo ar
    //   (kickWind é o tempo até o contato, como num chute).
    this.volleyArmed = false;
    this.baque = 0; this.baqueS = 0; this.baqueF = 0; // trombada deste passo (bodies.js), para o desenho e o som
    this.kickLock = 0; this.gkJumpT = 0; this.gkCatchFly = 0; this.volleyQ = null; this.volleySeq = -1; this.volleyVai = null; this.volleyLado = false; this.volleyX = 0; this.volleyZ = 0; this.volleyF = 0;
    this.gkCatchX = 0; this.gkCatchY = 1; this.gkCatchZ = 0; this.gkCatchV = 6; // ponto do encaixe (relativo ao corpo) e velocidade da bola até ele
    // Depois da bola (after.js) e a queda de quem bateu desequilibrado (queda.js).
    this.depT = -1; this.depD = 0; this.depK = ''; this.depJ = ''; this.depM = 0; this.depP = 0; this.depA = 0; this.depF = 1; this.depV = 0; this.depV0 = 0; this.depH = 0; this.depB = 0; this.depR = 0;
    this.quedaK = ''; this.quedaL = 1; this.quedaT = 0; this.quedaS = 0; this.quedaF = 0;
    // Finalização no ar (acrobatics.js) e cabeceio (heading.js). acro: o plano dela (de onde e em que passo bate); acroSeq: em que bola a IA já decidiu.
    this.acro = null; this.acroSeq = -1; this.acroVai = false; this.acroK = ''; this.acroL = 1; this.acroT = 0; this.acroO = 0; this.acroC = 0; this.acroG = 0; this.acroOk = 0;
    this.acroX = 0; this.acroY = 0; this.acroZ = 0; this.acroA = 0; this.acroH = 0; this.acroV = 0; this.acroF = 0; this.acroF0 = 0; this.acroW0 = 0;
    this.acroE = 0; this.acroPX = 0; this.acroPZ = 0; this.acroV0X = 0; this.acroV0Z = 0; this.acroV1X = 0; this.acroV1Z = 0;
    this.celeb = ''; this.celebKind = ''; this.celebT = 0; this.celebPhase = ''; this.celebX = 0; this.celebZ = 0; this.celebS = 0; this.celebRole = ''; this.celebQ = -1;
    this.celebF = 0; this.celebN = 0; this.celebD = 0; this.celebY = 0;
  }

  savePrev() {
    const ax = (this.vx - this.pvx) / SIM_DT, az = (this.vz - this.pvz) / SIM_DT, k = Math.min(1, 20 / Math.max(1e-6, Math.hypot(ax, az)));
    this.ax = ax * k; this.az = az * k; this.pvx = this.vx; this.pvz = this.vz;
    this.w = this.pw = clamp(angleDiff(this.pFacing, this.facing) / SIM_DT, -10, 10);
    this.px = this.x; this.pz = this.z; this.pFacing = this.facing; this.pStride = this.stride;
  }

  get speed() { return Math.hypot(this.vx, this.vz); }
  get busy() { return this.action !== 'none'; }
}

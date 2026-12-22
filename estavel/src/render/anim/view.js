// Um jogador desenhado: junta as camadas da animação.
//  1. locomotion.js — passada com pés plantados (com o estilo do jogador, style.js),
//                     preenche a pose alvo inteira;
//  2. gestures/*    — gestos por cima, como diferença em relação à locomoção
//                     (dribles, chutes e botes descritos por dados, timeline.js);
//  3. layers.js     — mistura (a diferença é que se suaviza) e inércia (peso);
//  4. contact.js    — pés na bola, pés travados, altura do quadril, nenhum pé abaixo do chão;
//  5. rig.js        — escreve a pose nas articulações (e assenta a chuteira no gramado).
// Só lê o estado da simulação — nunca altera.
import * as THREE from 'three';
import { BALL, SIM_DT, TEAMS } from '../../config.js';
import { angleDiff, clamp, lerpAngle } from '../../sim/util.js';
import { FOOT, HIP, POSE_KEYS, buildRig, groundBoots, poseRig, setKit, smooth, updateBody } from './rig.js';
import { locomotion, stanceFix } from './locomotion.js';
import { Inertia, blendPose } from './layers.js';
import { makeStyle } from './style.js';
import { ballGuard, feetAndHeight } from './contact.js';
import { chooseFoot } from '../../sim/attributes.js';
import { kickPose } from './gestures/kick.js';
import { setPiecePose } from './gestures/throwin.js';
import { carryPose } from './gestures/dribble.js';
import { handFeetToLoco, skillPose } from './gestures/skill.js';
import { defensePose, guardPose } from './gestures/defense.js';
import { offBallPose } from './gestures/offball.js';
import { fallPose } from './gestures/react.js';
import { gkThrow, keeperAir, keeperBall, keeperStance } from './gestures/keeper.js';
import { controlPose, headerPose } from './gestures/aerial.js';
import { applyHands, gripBall, makeHands } from './gestures/reach.js';
import { menuUpdate, mixSnap, takeSnap } from './gestures/menu.js';
import { REG, VIEWS, celebrate } from './gestures/celebrate.js';

const v0 = (x) => (Number.isFinite(x) ? x : 0);
const HAND_A = new THREE.Vector3(), HAND_B = new THREE.Vector3();

// Quem está fora do quadro (câmera do último desenho; folga para a sombra comprida)
// refaz a pose só a cada OFF_DT s. Só na cena do jogo: vitrine e páginas de teste, sempre.
const OFF_DT = 0.045, OFF_R = 3.5;
const FR = new THREE.Frustum(), FM = new THREE.Matrix4(), FS = new THREE.Sphere(new THREE.Vector3(), OFF_R);
let frFrame = -1;
function offScreen(v) {
  const scene = v.root.parent, S = scene && scene.userData.stage;
  if (!S || S.scene !== scene) return false;
  const n = S.renderer.info.render.frame;
  if (n !== frFrame) { frFrame = n; FR.setFromProjectionMatrix(FM.multiplyMatrices(S.camera.projectionMatrix, S.camera.matrixWorldInverse)); }
  FS.center.copy(v.root.position); FS.center.y = 1;
  return !FR.intersectsSphere(FS);
}

export class PlayerView {
  // Partida em jogo (opcional): quem monta a cena pode ligar PlayerView.match =
  // match para o jogador controlado mostrar a preparação enquanto carrega o chute.
  static match = null;

  constructor(scene, player) {
    this.p = player;
    REG.set(player.id, player); VIEWS.set(player.id, this);
    buildRig(this, TEAMS[player.team] || TEAMS[0], player.role === 'GK', player.id, player);
    this.style = makeStyle(player.id);
    this.inr = new Inertia(this.style);
    // Mãos presas à bola (goleiro com ela, lateral): escrito pelos gestos a cada
    // quadro, aplicado na pose final (gestures/reach.js gripBall).
    // (l: quanto a mão esquerda ainda está nela; na reposição a direita leva sozinha.)
    this.hl = { w: 0, x: 0, y: 0, z: 0, l: 1 };
    // Pés que um gesto quer num ponto do gramado (locomotion.js, stanceFix).
    this.footAt = [{ x: 0, y: 0, z: 0, w: 0 }, { x: 0, y: 0, z: 0, w: 0 }];
    // Mãos com destino (cintura, cabeça, outro braço...) e dobra dos dedos: aim() e applyHands().
    this.hands = makeHands();
    this.exprS = { open: 0, raise: 0, frown: 0, smile: 0, on: 0 }; // rosto pedido por um gesto (body/index.js)

    this.clock = player.id; this.restT = 0; this.off = false;
    this.target = {}; this.loco = {}; this.cur = null; this.d = null;
    // Estado da locomoção
    this.sp = 0; this.uF = 1; this.uS = 0; this.intent = 0;
    this.lph = player.stride; this.lastPh = player.stride;
    this.wg = 0; this.standing = true; this.locoH = HIP - 0.03; this.hRef = HIP - 0.05; this.actW = 0;
    // Pés plantados (no mundo) quando parado, e o passinho de ajuste em curso.
    this.plant = [{ x: 0, z: 0 }, { x: 0, z: 0 }]; this.planted = false;
    this.stepI = -1; this.stepA = 0; this.stepSX = 0; this.stepSZ = 0;
    this.feet = [{ f: 0, s: 0, y: FOOT, pitch: 0, mix: 0, wc: 1 }, { f: 0, s: 0, y: FOOT, pitch: 0, mix: 0, wc: 1 }];
    // Espera: cada jogador tem o seu ritmo (semente pelo id) para não ficarem iguais.
    this.seed = (player.id * 2654435761) >>> 0;
    this.idleT = 1 + this.rand() * 3; this.idleMode = 0; this.idleShift = 0;
    this.stagger = (this.rand() - 0.5) * 0.14;
    this.reachW = [0, 0];
    // Pesos das posturas contínuas (entram e saem suavizados).
    this.jockW = 0; this.duelW = 0; this.shieldW = 0; this.callW = 0; this.idleW = 0; this.backW = 0;
    this.lockW = 0; this.lastActT = 0; this.idleName = ''; this.chargeW = 0; this.controlled = false;
    scene.add(this.root);
  }

  rand() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  // Troca as cores do uniforme (kit = { shirt, shorts, socks, gk }).
  setKit(kit, goleiro) { setKit(this, kit, !!goleiro); }

  // Da pose de menu para o jogo (fim da entrada em campo): o corpo sai de onde estava
  // e os pés ficam onde estão plantados.
  leaveMenu() {
    takeSnap(this, 0.45);
    const x = this.root.position.x, z = this.root.position.z, a = -this.root.rotation.y, c = Math.cos(a), s = Math.sin(a);
    this.menu.foot.forEach((F, i) => { this.plant[i].x = x + F.x.f * c - F.x.s * s; this.plant[i].z = z + F.x.f * s + F.x.s * c; });
    this.planted = true; this.plantYaw = [a, a];
    this.menu = null; this.cur = null; this.lookAt = null; this.expr = null;
    this.inr.reset();
  }

  // Fim de um gesto que tinha os pés: a corrida segue de onde eles estão. (A passada deste
  // quadro já foi feita sem isso: nele os pés ficam parados, senão davam um salto.)
  releaseFeet() {
    handFeetToLoco(this);
    this.stepI = -1; // (passinho de ajuste que vinha de antes do gesto: levaria o pé de volta)
    this.plantYaw[0] = this.plantYaw[1] = lerpAngle(this.p.pFacing, this.p.facing, this.alpha);
    this.airborne = false; // (no ar a trava dos pés não vale: agachando logo depois, eles patinavam)
    if (this.ankW) this.ankW.forEach((a, i) => Object.assign(this.footAt[i], { x: a.x, y: a.y, z: a.z, w: 1 }));
  }

  // Calcula a pose alvo a partir do estado do jogador.
  solve(dt, alpha, hasBall, ball) {
    const p = this.p, t = this.target;
    this.clock += dt;
    this.alpha = alpha;

    // A fase da passada vem da simulação: é a mesma que decide quando o pé
    // encosta na bola, então o toque e a perna batem.
    const ph = p.pStride + (p.stride - p.pStride) * alpha;
    this.ballRef = ball; // a passada desvia os pés da bola (locomotion.js)
    const m = locomotion(this, dt, alpha, ph, hasBall), gk0 = p.role === 'GK';
    // Mão solta vira um pouco para dentro (a palma olha para a coxa); correndo, menos.
    t.twL = t.twR = 0.42 - 0.2 * m.run;
    this.hands.fist[0] = this.hands.fist[1] = gk0 ? 0.05 : 0.12 + 0.3 * m.run;
    this.lookYaw = null; this.lookAt = null; this.exprS.on = 0;
    this.footAt[0].w = this.footAt[1].w = 0;
    for (const key of POSE_KEYS) this.loco[key] = t[key];
    this.spinYaw = 0;

    // Curva: o corpo inteiro deita para dentro.
    // (O giro da simulação vem aos trancos de um tick para o outro: suavizado,
    // senão a deitada saltava junto.)
    const yawRate = angleDiff(p.pFacing, p.facing) / SIM_DT;
    const rc = clamp(yawRate * p.speed * 0.006, -0.3, 0.3);
    this.rollC = this.rollC === undefined ? rc : this.rollC + (rc - this.rollC) * (1 - Math.exp(-10 * dt));
    t.roll += this.rollC;

    // Cabeça acompanha a bola. Com a bola atrás, continua virada para o lado de
    // onde vinha (passando de um lado para o outro pelas costas, a cabeça
    // girava 2 rad de uma vez).
    let toBall = angleDiff(p.facing, Math.atan2(ball.z - p.z, ball.x - p.x));
    if (Math.abs(toBall) > 2 && this.headSide && Math.sign(toBall) !== this.headSide) toBall = this.headSide * Math.PI;
    this.headSide = toBall >= 0 ? 1 : -1;
    this.toBall = toBall;
    // O olhar vai até lá com atraso próprio (mola no rumo do mundo, no máximo
    // ~7 rad/s): de um lado para o outro ele varre pela frente em vez de saltar, e
    // o giro brusco do corpo (a simulação vira o rumo aos trancos) não passa direto
    // para a cabeça.
    const yawR = lerpAngle(p.pFacing, p.facing, alpha), hw = this.lookY0 != null ? this.lookY0 : yawR + clamp(toBall, -1.1, 1.1);
    if (this.hdW === undefined || !(dt > 0) || Math.abs(angleDiff(this.hdW, hw)) > 2.6) { this.hdW = hw; this.hdV = 0; }
    else {
      // Sem a bola, a cabeça vai mais solta (a olhada rápida é dos olhos).
      const w = 14 - 5 * (this.offW || 0), top = 7 - 2 * (this.offW || 0);
      this.hdV += (w * w * angleDiff(this.hdW, hw) - 2 * w * this.hdV) * dt;
      this.hdV = clamp(this.hdV, -top, top);
      this.hdW += this.hdV * dt;
    }
    t.head = clamp(angleDiff(yawR, this.hdW), -1.25, 1.25);

    // ---- gestos, por cima da locomoção ----
    const gk = p.role === 'GK';
    if (gk) keeperStance(this, t, hasBall, dt, ball);
    // Jogo parado (bola parada sem dono e jogador quase parado): as esperas aparecem mais.
    const stopped = Math.hypot(ball.vx, ball.vz) < 0.05 && v0(p.speed) < 1;
    let lock = offBallPose(this, t, dt, hasBall, ball, stopped);
    lock = Math.max(lock, guardPose(this, t, dt, hasBall));
    carryPose(this, t, hasBall, dt);
    // Dribles do catálogo (src/sim/skills.js): corpo inteiro gerado (skill.js).
    skillPose(this, t, hasBall, ball, dt);
    this.gestureOn = !!this.drib || !!(this.sk && this.sk.on);
    if (this.drib) lock = Math.max(lock, this.drib.G.lock || 0);
    this.lockW = lock;
    // Início de cada ação: guarda a duração (a simulação só conta para baixo, ou
    // diz em p.actionDur) e de onde veio.
    if (p.action !== this.prevAction || p.actionT > this.lastActT + 0.02) {
      // actionDur só vale se for desta ação (coerente com o tempo que falta).
      const dur = p.actionDur >= p.actionT - 1e-6 && p.actionDur < p.actionT + 0.05 ? p.actionDur : p.actionT;
      this.actT0 = Math.max(0.05, dur);
      if (p.action !== this.prevAction) this.actFrom = this.prevAction || 'none';
      // Fim do salto ou da levantada: a corrida segue de onde os pés pousaram.
      if (p.action === 'none' && this.airborne) this.releaseFeet();
      this.prevAction = p.action;
      this.actStart = (this.actStart || 0) + 1;
      // Choques que passam pelo corpo (camada de inércia).
      if (p.action === 'stun') { this.inr.hit('lean', -1.6); this.inr.hit('roll', (p.id & 1 ? 1 : -1) * 1.2); this.inr.hit('nod', 1.2); }
      else if (p.action === 'recover' && this.actFrom === 'tackle') { this.inr.hit('lean', -1.0); this.inr.hit('armF', 1.0); }
    }
    this.lastActT = p.actionT;
    const ka = clamp(1 - Math.max(0, p.actionT) / (this.actT0 || 1), 0, 1); // 0 → 1 ao longo da ação
    if (p.kickT <= 0) { if (this.throwing) this.releaseFeet(); this.throwing = false; }
    else if (gk && hasBall && p.gkMode !== 'goalkick') this.throwing = true; // mão ou pé (bola nas mãos); tiro de meta é chute
    // Carregando o chute (match.charge, se quem monta a cena ligar PlayerView.match):
    // o jogador controlado se prepara — abaixa um pouco, abre o braço, olha a bola.
    const M = PlayerView.match;
    const charge = this.controlled && hasBall && !(p.kickT > 0) && M && M.charge > 0 ? clamp(M.charge, 0, 1) : 0;
    this.chargeW += (charge - this.chargeW) * (1 - Math.exp(-14 * dt));
    if (this.chargeW > 0.01) {
      const w = this.chargeW;
      t.drop += 0.03 * w; t.lean -= 0.08 * w; t.nod -= 0.25 * w; t.abd += 0.12 * w;
      // O pé que vai chutar (o mesmo critério da simulação) já arma: quando ele
      // passa atrás do corpo na passada, o calcanhar sobe mais e o quadril estende
      // mais (o recuo começa na corrida, sem travá-la), e o braço oposto abre.
      const side = Math.cos(p.facing) * (ball.z - p.z) - Math.sin(p.facing) * (ball.x - p.x);
      const kf = chooseFoot(p, side).foot === 1 ? 1 : 0, K = kf ? 'R' : 'L', F = this.feet[kf];
      const cock = w * (1 - F.wc) * smooth(0.15, -0.25, F.f);
      t['th' + K] -= 0.3 * cock; t['kn' + K] -= 0.55 * cock;
      t.abA += (kf ? 0.25 : -0.25) * w;
      t.twist += (kf ? -0.06 : 0.06) * w;
    }
    if (this.throwing) {
      gkThrow(this, t);
      this.kickOn = false;
    } else if (p.kickT > 0) kickPose(this, t, hasBall, ball);
    else this.kickOn = false;
    if (!this.kickOn && this.kk) this.kk.on = false;
    // Quem vai cobrar a bola parada (lateral com a bola nas mãos, falta, escanteio).
    setPiecePose(this, t, hasBall, ball, dt);
    defensePose(this, t, ka, hasBall, ball);
    controlPose(this, t, dt, hasBall, ball);
    t.fly = -1; // >= 0: um gesto fixou a altura do quadril
    celebrate(this, t, ball, dt);
    // Goleiro no ar e caído, e o salto do cabeceio.
    if (!(gk && keeperAir(this, t, ball)) && p.action === 'header') headerPose(this, t);
    fallPose(this, t); // sofreu a falta: cai sentado e levanta
    return m;
  }

  // Onde a bola do goleiro é desenhada (no mundo): entre as palmas, na mão do
  // lançamento ou caindo até o pé na reposição (gestures/keeper.js). A simulação
  // só sabe que ele a tem; sem isso ela ficava flutuando na frente dele.
  handsPos(out) { keeperBall(this, out); }

  update(alpha, dt, controlled, hasBall, ball) {
    const p = this.p;
    this.root.position.set(p.px + (p.x - p.px) * alpha, 0, p.pz + (p.z - p.pz) * alpha);
    this.root.rotation.y = -lerpAngle(p.pFacing, p.facing, alpha);
    this.ring.visible = controlled;
    this.controlled = controlled;
    // Pose de menu (vitrine, entrada em campo): corpo parado, sem corrida nem gestos (gestures/menu.js).
    if (p.menuPose) { menuUpdate(this, dt); return; }
    if (this.menu) this.leaveMenu();

    this.restT += dt;
    if (dt > 0 && !hasBall && !controlled && offScreen(this)) {
      // (A primeira espera é escalonada, para eles não caírem todos no mesmo quadro.)
      if (this.restT < (this.off ? OFF_DT : OFF_DT - (p.id % 3) * SIM_DT)) return;
      this.off = true;
    } else this.off = false;
    dt = this.restT; this.restT = 0;

    this.hl.w = 0;
    this.solve(dt, alpha, hasBall, ball);
    this.lookY0 = this.lookYaw; // (a mola da cabeça usa no quadro seguinte)
    this.expr = this.exprS.on > 0.02 ? this.exprS : null;
    this.root.rotation.y -= this.spinYaw;

    const c = blendPose(this, dt, hasBall);
    // Velocidade das pernas (o chute parte do movimento em curso, não do repouso).
    const cv = this.curV || (this.curV = {}), pc = this.prevC || (this.prevC = {});
    for (const k of ['thL', 'knL', 'thR', 'knR']) {
      if (dt > 0 && pc[k] !== undefined) cv[k] += ((c[k] - pc[k]) / dt - (cv[k] || 0)) * 0.6;
      else cv[k] = 0;
      pc[k] = c[k];
    }
    const K = feetAndHeight(this, alpha, dt, hasBall, ball);
    stanceFix(this, K); // pernas livres de gesto: pés onde a locomoção os pôs, com a pose final
    ballGuard(this, K, ball, alpha, hasBall); // chuteira não entra na bola
    const o = this.inr.update(this, dt, alpha);
    poseRig(this, c, K, this.reachW, p.kickT > 0, o);
    gripBall(this, this.hl);
    applyHands(this, dt);
    mixSnap(this, dt);
    groundBoots(this);
    updateBody(this, dt, ball); // corpo: dobras, tecido, rosto (olhar na bola), nível de detalhe
  }
}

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
import { FOOT, HIP, POSE_KEYS, buildRig, groundBoots, poseRig, setKit, smooth } from './rig.js';
import { locomotion } from './locomotion.js';
import { Inertia, blendPose } from './layers.js';
import { makeStyle } from './style.js';
import { feetAndHeight } from './contact.js';
import { chooseFoot } from '../../sim/attributes.js';
import { kickPose } from './gestures/kick.js';
import { carryPose } from './gestures/dribble.js';
import { skillPose } from './gestures/skill.js';
import { defensePose, guardPose } from './gestures/defense.js';
import { offBallPose } from './gestures/offball.js';
import { gkThrow, keeperAir, keeperStance } from './gestures/keeper.js';
import { controlPose, headerPose } from './gestures/aerial.js';
import { REG, celebrate } from './gestures/celebrate.js';

const v0 = (x) => (Number.isFinite(x) ? x : 0);
const HAND_A = new THREE.Vector3(), HAND_B = new THREE.Vector3();

export class PlayerView {
  // Partida em jogo (opcional): quem monta a cena pode ligar PlayerView.match =
  // match para o jogador controlado mostrar a preparação enquanto carrega o chute.
  static match = null;

  constructor(scene, player) {
    this.p = player;
    REG.set(player.id, player);
    buildRig(this, TEAMS[player.team] || TEAMS[0], player.role === 'GK', player.id);
    this.style = makeStyle(player.id);
    this.inr = new Inertia(this.style);

    this.clock = player.id;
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

  // Calcula a pose alvo a partir do estado do jogador.
  solve(dt, alpha, hasBall, ball) {
    const p = this.p, t = this.target;
    this.clock += dt;
    this.alpha = alpha;

    // A fase da passada vem da simulação: é a mesma que decide quando o pé
    // encosta na bola, então o toque e a perna batem.
    const ph = p.pStride + (p.stride - p.pStride) * alpha;
    const m = locomotion(this, dt, alpha, ph, hasBall);
    for (const key of POSE_KEYS) this.loco[key] = t[key];
    this.spinYaw = 0;

    // Curva: o corpo inteiro deita para dentro.
    const yawRate = angleDiff(p.pFacing, p.facing) / SIM_DT;
    t.roll += clamp(yawRate * p.speed * 0.006, -0.3, 0.3);

    // Cabeça acompanha a bola.
    const toBall = angleDiff(p.facing, Math.atan2(ball.z - p.z, ball.x - p.x));
    t.head = clamp(toBall, -1.1, 1.1);

    // ---- gestos, por cima da locomoção ----
    const gk = p.role === 'GK';
    if (gk) keeperStance(this, t, hasBall, dt);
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
      this.prevAction = p.action;
      this.actStart = (this.actStart || 0) + 1;
      // Choques que passam pelo corpo (camada de inércia).
      if (p.action === 'stun') { this.inr.hit('lean', -1.6); this.inr.hit('roll', (p.id & 1 ? 1 : -1) * 1.2); this.inr.hit('nod', 1.2); }
      else if (p.action === 'recover' && this.actFrom === 'tackle') { this.inr.hit('lean', -1.0); this.inr.hit('armF', 1.0); }
    }
    this.lastActT = p.actionT;
    const ka = clamp(1 - Math.max(0, p.actionT) / (this.actT0 || 1), 0, 1); // 0 → 1 ao longo da ação
    if (p.kickT <= 0) this.throwing = false;
    else if (gk && hasBall && p.kickKind !== 'lob') this.throwing = true;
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
    defensePose(this, t, ka, hasBall, ball);
    controlPose(this, t, dt, hasBall, ball);
    celebrate(this, t, ball);
    // Goleiro no ar e caído, e o salto do cabeceio. fly >= 0 fixa a altura do quadril.
    t.fly = -1;
    if (!keeperAir(this, t) && p.action === 'header') headerPose(this, t);
    return m;
  }

  // Ponto entre as duas mãos, no mundo. A bola do goleiro é desenhada aqui: a
  // simulação só sabe que ele a tem, e sem isso ela ficava flutuando na frente dele.
  handsPos(out) {
    this.root.updateMatrixWorld(true);
    const a = HAND_A.set(0.06, -0.3, 0).applyMatrix4(this.armL.elbow.matrixWorld);
    const b = HAND_B.set(0.06, -0.3, 0).applyMatrix4(this.armR.elbow.matrixWorld);
    out.set((a.x + b.x) / 2, Math.max(BALL.radius, (a.y + b.y) / 2), (a.z + b.z) / 2);
  }

  update(alpha, dt, controlled, hasBall, ball) {
    const p = this.p;
    this.root.position.set(p.px + (p.x - p.px) * alpha, 0, p.pz + (p.z - p.pz) * alpha);
    this.root.rotation.y = -lerpAngle(p.pFacing, p.facing, alpha);
    this.ring.visible = controlled;
    this.controlled = controlled;

    this.solve(dt, alpha, hasBall, ball);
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
    const o = this.inr.update(this, dt, alpha);
    poseRig(this, c, K, this.reachW, p.kickT > 0, o);
    groundBoots(this);
  }
}

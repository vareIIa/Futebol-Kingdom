// Mistura das camadas e inércia.
//
// Mistura: a pose alvo (locomoção + gestos) converge para a pose desenhada. O
// que se suaviza é a diferença entre a pose alvo e a locomoção: a passada segue
// a fase sem atraso, e entrar ou sair de um gesto (chute, drible, queda)
// acontece sem "estalo".
//
// Inércia ("peso"): tronco, cabeça e braços presos ao quadril por molas com
// massa. Quando o quadril acelera, freia, faz curva, gira ou bate no chão, a
// parte de cima atrasa, passa do ponto e volta. Atua só da coluna para cima: as
// pernas e os pés na bola não mudam.
import { angleDiff, clamp, lerpAngle } from '../../sim/util.js';
import { POSE_KEYS, chutando } from './rig.js';
import { KICK_KEYS } from './gestures/kick.js';
import { SKILL_KEYS, SKILL_UPPER } from './gestures/skill.js';

export function blendPose(v, dt, hasBall) {
  const p = v.p, t = v.target, L = v.loco;
  if (!v.cur) {
    v.cur = {}; v.d = {};
    for (const key of POSE_KEYS) { v.d[key] = t[key] - L[key]; v.cur[key] = t[key]; }
  }
  // Chute, mergulho e salto são gestos rápidos: a diferença converge mais depressa.
  const rate = p.action === 'dive' || p.action === 'header' ? 48 : chutando(v) ? 32 : v.fastBlend ? 36 : 24;
  const c = v.cur, d = v.d, k = 1 - Math.exp(-rate * dt);
  // Saída do drible: a partir do quadro seguinte a passada já conta com os pés onde ele
  // os deixou (handFeetToLoco); a diferença das pernas, somada de novo, os tirava do lugar.
  if (v.pesDados > 0 && --v.pesDados === 0) d.thL = d.knL = d.hxL = d.thR = d.knR = d.hxR = 0;
  for (const key of POSE_KEYS) {
    d[key] += (t[key] - L[key] - d[key]) * k;
    // Um NaN vindo de um gesto ficaria preso aqui para sempre (o corpo some):
    // recomeça da pose atual.
    if (!Number.isFinite(d[key])) d[key] = Number.isFinite(t[key] - L[key]) ? t[key] - L[key] : 0;
    c[key] = L[key] + d[key];
  }
  if (p.kickT > 0 && v.kickOn) {
    // O chute gerado (kick.js) já parte da pose em que o corpo estava e devolve
    // à corrida no fim: suavizar de novo só atrasaria o chicote e tiraria o pé
    // da bola no contato. (No voleio, só a perna do chute.)
    const keys = v.kk && v.kk.on ? KICK_KEYS : [p.kickFoot === 1 ? 'thR' : 'thL', p.kickFoot === 1 ? 'knR' : 'knL'];
    for (const key of keys) { c[key] = t[key]; d[key] = t[key] - L[key]; }
  } else if (v.sk && v.sk.on) {
    // Drible gerado (skill.js): idem — ele parte da pose em que o corpo estava e
    // devolve à corrida; as pernas (modo cheio) são resolvidas em contact.js.
    for (const key of v.sk.cheio ? SKILL_KEYS : SKILL_UPPER) { c[key] = t[key]; d[key] = t[key] - L[key]; }
  }
  // Quadril atrasado no giro (locomotion.js, yawP): a cabeça desconta o atraso
  // e continua olhando para onde o gesto/a bola pedem.
  if (v.lagP) c.head += v.lagP;
  const acting = chutando(v) || p.action !== 'none' || p.downT > 0 || p.feintT > 0 || v.gestureOn;
  v.actW += ((acting ? 1 : 0) - v.actW) * (1 - Math.exp(-12 * dt));
  return c;
}

// Molas: w = frequência natural (rad/s, maior = mais rígida), z = amortecimento
// (1 = sem passar do ponto), max = limite do desvio (rad).
const SPRINGS = {
  lean: { w: 9, z: 0.5, max: 0.3 },    // tronco para a frente/trás
  roll: { w: 10, z: 0.5, max: 0.24 },  // tronco para os lados
  twist: { w: 11, z: 0.45, max: 0.4 }, // ombros atrasando o giro do quadril
  nod: { w: 7, z: 0.42, max: 0.32 },   // cabeça (mais solta, atrasa mais)
  armF: { w: 7, z: 0.32, max: 0.7 },   // braços para a frente/trás
  armS: { w: 7.5, z: 0.32, max: 0.5 }, // braços para os lados
  comp: { w: 12, z: 0.45, max: 0.14 }, // compressão: o corpo cede ao pisar e ao aterrissar
};
// Ganhos: quanto cada variação de velocidade (m/s, rad/s) empurra cada mola.
const GAIN = { lean: 0.32, roll: 0.24, twist: 0.13, nod: 0.3, armF: 0.55, armS: 0.4, comp: 0.9 };
const SUB = 1 / 120; // passo máximo da integração (estável com qualquer dt)

export class Inertia {
  constructor(style) {
    this.s = {};
    for (const k in SPRINGS) {
      const S = SPRINGS[k];
      this.s[k] = { x: 0, v: 0, w: S.w * style.stiff, z: S.z * style.damp, max: S.max };
    }
    this.o = { lean: 0, roll: 0, twist: 0, nod: 0, headRoll: 0, armF: 0, armS: 0, comp: 0 };
    this.init = false;
  }

  reset() { for (const k in this.s) { this.s[k].x = 0; this.s[k].v = 0; } this.init = false; }

  // Empurrão vindo de um gesto (contato do chute, choque do bote...): muda a
  // velocidade da mola k em dv.
  hit(k, dv) { const s = this.s[k]; if (s) s.v += dv; }

  update(v, dt, alpha) {
    const p = v.p, o = this.o;
    if (!(dt > 0)) return o;
    const x = v.root.position.x, z = v.root.position.z, y = v.body.position.y;
    const yaw = lerpAngle(p.pFacing, p.facing, alpha) + v.spinYaw;
    if (!this.init || Math.hypot(x - this.x, z - this.z) > 3) {
      // Primeiro quadro ou jogador reposicionado pela simulação: sem empurrão.
      this.init = true; this.vx = p.vx; this.vz = p.vz; this.vy = 0; this.yaw = yaw; this.w = 0; this.biasS = 0;
      this.x = x; this.z = z; this.y = y;
      return o;
    }
    // Variação da velocidade do quadril no referencial do corpo (frente, direita).
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    let dvx = p.vx - this.vx, dvz = p.vz - this.vz;
    const dl = Math.hypot(dvx, dvz);
    if (dl > 4) { dvx *= 4 / dl; dvz *= 4 / dl; } // salto de estado (reinício, repetição): limitado
    this.vx = p.vx; this.vz = p.vz;
    const dvF = dvx * cy + dvz * sy, dvS0 = cy * dvz - sy * dvx;
    // De lado, só o transitório conta: numa curva longa o corpo já deita para
    // dentro (locomoção) e a mola não deve desfazer isso.
    this.biasS += (dvS0 / dt - this.biasS) * (1 - Math.exp(-2.5 * dt));
    const dvS = dvS0 - this.biasS * dt;
    // Aceleração do giro (rad/s): de onde vem o atraso dos ombros.
    const w = clamp(angleDiff(this.yaw, yaw) / dt, -25, 25);
    this.yaw = yaw;
    const dw = clamp(w - this.w, -20, 20);
    this.w = w;
    // Vertical: o quadril batendo no chão (passada, aterrissagem).
    const vy = clamp((y - this.y) / dt, -4, 4);
    this.y = y; this.x = x; this.z = z;
    const dvy = clamp(vy - this.vy, -4, 4);
    this.vy = vy;

    const s = this.s;
    // Acelerando, o tronco fica para trás (lean > 0); freando, vai para a frente.
    s.lean.v += GAIN.lean * dvF;
    s.nod.v += GAIN.nod * dvF;
    s.armF.v -= GAIN.armF * dvF;
    // Puxão para a direita: tronco e braços ficam para a esquerda.
    s.roll.v -= GAIN.roll * dvS;
    s.armS.v -= GAIN.armS * dvS;
    s.twist.v += GAIN.twist * dw;
    s.comp.v -= GAIN.comp * dvy * 0.25;

    const n = Math.ceil(dt / SUB), h = dt / n;
    for (const k in s) {
      const q = s[k];
      for (let i = 0; i < n; i++) {
        q.v += (-q.w * q.w * q.x - 2 * q.z * q.w * q.v) * h;
        q.x += q.v * h;
      }
      // Limite macio: perto do limite a mola perde velocidade em vez de bater.
      if (Math.abs(q.x) > q.max) { q.x = Math.sign(q.x) * q.max; if (q.v * q.x > 0) q.v *= 0.3; }
      if (!Number.isFinite(q.x)) { q.x = 0; q.v = 0; }
    }
    // A cabeça estabiliza o olhar: desfaz parte da inclinação do tronco.
    o.lean = s.lean.x + 0.6 * s.comp.x;
    o.roll = s.roll.x;
    o.twist = s.twist.x;
    o.nod = s.nod.x - 0.55 * s.lean.x + 0.8 * s.comp.x;
    o.headRoll = -0.6 * s.roll.x;
    o.armF = s.armF.x;
    o.armS = s.armS.x;
    o.comp = s.comp.x;
    return o;
  }
}

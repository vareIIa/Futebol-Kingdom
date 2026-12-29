// Mistura das camadas e inércia.
//
// Mistura: a pose alvo (locomoção + gestos) converge para a pose desenhada. O
// que se suaviza é a diferença entre a pose alvo e a locomoção, por uma mola que
// guarda a velocidade: a passada segue a fase sem atraso, e entrar ou sair de um
// gesto (chute, drible, queda) continua o movimento em que o corpo vinha.
//
// Inércia ("peso"): a coluna, a cabeça e os braços presos ao quadril por molas com
// massa. A coluna vai atrás da inclinação do quadril, em curva, e passa um pouco do
// ponto; os braços e a cabeça sentem a aceleração, o giro e a pisada. Atua só da
// coluna para cima: as pernas e os pés na bola não mudam.
import { angleDiff, clamp, lerpAngle } from '../../sim/util.js';
import { voando } from '../../sim/acrobatics.js';
import { POSE_KEYS, chutando } from './rig.js';
import { KICK_KEYS } from './gestures/kick.js';
import { SKILL_KEYS, SKILL_UPPER } from './gestures/skill.js';

const PERNA_E = ['thL', 'knL'], PERNA_D = ['thR', 'knR'], PERNAS = ['thL', 'knL', 'hxL', 'thR', 'knR', 'hxR'];

// (Cabeceio sem salto: o corpo é do gesto, e as pernas, da passada.)
const CABECA = ['lean', 'nod', 'head', 'twist', 'yawP', 'roll', 'sway', 'pitch', 'fwdS', 'shift', 'drop', 'shL', 'shR', 'elL', 'elR', 'twL', 'twR', 'abd', 'abA'];

const PERNA_TODA = [...PERNAS, 'hyL', 'hyR', 'anL', 'anR', 'amL', 'amR'];
const EXATO = new Set([...PERNAS, 'hyL', 'hyR', 'anL', 'anR', 'amL', 'amR', 'lean', 'roll', 'twist', 'yawP', 'drop', 'shift', 'fwdS']);
const CIMA = new Set(['lean', 'arco', 'twist', 'yawP', 'sway', 'roll', 'head', 'nod', 'shL', 'shR', 'elL', 'elR', 'twL', 'twR', 'abd', 'abA']);

export function blendPose(v, dt, hasBall) {
  const p = v.p, t = v.target, L = v.loco;
  if (!v.cur) {
    v.cur = {}; v.d = {}; v.dv = {};
    for (const key of POSE_KEYS) { v.d[key] = t[key] - L[key]; v.dv[key] = 0; v.cur[key] = t[key]; }
  }
  // Chute, mergulho e salto são gestos rápidos: a diferença converge mais depressa.
  const w = p.action === 'dive' ? 96 : chutando(v) ? 64 : v.fastBlend ? 72 : 48;
  // Acabou o gesto: da cintura para cima ele se desfaz com calma, já dentro da corrida
  // (o braço que ia para um lado leva uns 0,2 s para entrar no balanço).
  // (Drible que já devolveu as pernas, à espera da bola que ele soltou: idem.)
  const sk = v.sk && v.sk.on ? v.sk : null, sai = !!sk && sk.cheio && sk.hand;
  const livre = (p.action === 'none' && !(p.kickT > 0) && !v.gestureOn) || (sai && !(p.kickT > 0));
  v.solto = livre ? Math.min(1, (v.solto ?? 1) + dt / 0.4) : 0;
  const wS = v.festeja ? 36 : 12 + 12 * v.solto, eS = Math.exp(-wS * dt), e0 = Math.exp(-w * dt);
  const c = v.cur, d = v.d, dv = v.dv;
  // Saída do drible: a partir do quadro seguinte a passada já conta com os pés onde ele
  // os deixou (handFeetToLoco); a diferença das pernas, somada de novo, os tirava do lugar.
  if (v.pesDados > 0 && --v.pesDados === 0) for (const key of PERNAS) d[key] = dv[key] = 0;
  // (Chute desfeito no meio: a passada deste quadro já parte da perna desenhada.)
  if (v.soltou) { v.soltou = false; for (const key of PERNA_TODA) d[key] = dv[key] = 0; }
  // Gesto que já parte da pose em que o corpo estava e devolve à corrida no fim (chute,
  // kick.js; drible, skill.js): suavizar de novo só atrasaria o chicote e tiraria o pé da
  // bola. (No voleio, só a perna do chute; no drible, as pernas do modo cheio são de contact.js.)
  // (Caindo depois do chute e finalizando no ar, idem: queda.js e acro.js partem da pose
  // desenhada e mandam no corpo todo.)
  const direto = p.action === 'queda' || voando(p) || v.chao ? POSE_KEYS : p.action === 'header' ? CABECA : p.kickT > 0 && v.kickOn ? (v.kk && v.kk.on ? KICK_KEYS : p.kickFoot === 1 ? PERNA_D : PERNA_E)
    : sk && !sai ? (sk.cheio ? SKILL_KEYS : SKILL_UPPER) : null;
  // Gesto da comemoração que tem as pernas (celebrate.js): o que mexe nos pés sai sem atraso, entrando em 0,12 s.
  const ex = v.exatoK = v.exato ? Math.min(1, (v.exatoK || 0) + dt / 0.12) : 0;
  for (const key of POSE_KEYS) {
    const calmo = livre && CIMA.has(key), wk = calmo ? wS : w, e = calmo ? eS : e0;
    const D = t[key] - L[key], x = d[key] - D, q = dv[key] + wk * x;
    let n = D + (x + q * dt) * e, u = (dv[key] - wk * q * dt) * e;
    // Um NaN vindo de um gesto ficaria preso aqui para sempre (o corpo some):
    // recomeça da pose atual.
    if (!Number.isFinite(n) || !Number.isFinite(u)) { n = Number.isFinite(D) ? D : 0; u = 0; }
    if (ex > 0 && EXATO.has(key)) { const m = D + (n - D) * (1 - ex); u = dt > 0 ? clamp((m - d[key]) / dt, -20, 20) : 0; n = m; }
    if (direto && direto.includes(key)) {
      // (Guarda a velocidade: quando o gesto acabar, a mola sai dela.)
      n = D; u = dt > 0 ? clamp((D - d[key]) / dt, -20, 20) : 0;
      if (!Number.isFinite(n)) { n = 0; u = 0; }
    }
    d[key] = n; dv[key] = u; c[key] = L[key] + n;
  }
  // Quadril atrasado no giro (locomotion.js, yawP): a cabeça desconta o atraso
  // e continua olhando para onde o gesto/a bola pedem. (Quem parte da pose desenhada já o tem.)
  if (v.lagP && direto !== POSE_KEYS && direto !== CABECA) c.head += v.lagP;
  // O pescoço tem limite: em relação aos ombros, até uns 75 graus, chegando macio.
  const ombro = 0.5 * c.twist, pesc = c.head + ombro, m = Math.abs(pesc) - 0.95;
  if (m > 0) c.head = Math.sign(pesc) * (0.95 + 0.36 * Math.tanh(m / 0.36)) - ombro;
  const acting = chutando(v) || p.action !== 'none' || p.downT > 0 || p.feintT > 0 || v.gestureOn;
  v.actW += ((acting ? 1 : 0) - v.actW) * (1 - Math.exp(-12 * dt));
  return c;
}

// Molas: w = frequência natural (rad/s, maior = mais rígida), z = amortecimento
// (1 = sem passar do ponto), max = limite do desvio (rad).
const SPRINGS = {
  lean: { w: 13, z: 0.55, max: 0.3 },   // coluna indo atrás do quadril, frente e trás
  roll: { w: 13, z: 0.55, max: 0.26 },  // idem, de lado
  twist: { w: 11, z: 0.5, max: 0.35 },  // ombros atrasando o giro do quadril
  nod: { w: 8, z: 0.45, max: 0.3 },     // cabeça (atrasa mais)
  armF: { w: 7.5, z: 0.5, max: 0.34 },  // braços para a frente/trás
  armS: { w: 8, z: 0.5, max: 0.26 },    // braços para os lados
  comp: { w: 12, z: 0.45, max: 0.14 },  // compressão: o corpo cede ao pisar e ao aterrissar
};
// Quanto cada coisa empurra cada mola: aceleração (por m/s²) na cabeça e nos braços,
// giro (por rad/s) nos ombros, batida do quadril (por m/s) na compressão.
const GAIN = { twist: 0.08, nod: 0.45, armF: 0.26, armS: 0.28, comp: 0.22 };
const COLUNA = 0.45; // quanto da curva da coluna aparece (0: tábua)
const SUB = 1 / 120; // passo máximo da integração (estável com qualquer dt)

export class Inertia {
  constructor(style) {
    this.s = {};
    for (const k in SPRINGS) this.s[k] = { x: 0, v: 0, w: 0, z: 0, max: SPRINGS[k].max, a: 0 };
    this.ajusta(style);
    this.o = { lean: 0, roll: 0, twist: 0, nod: 0, headRoll: 0, armF: 0, armS: 0, comp: 0 };
    this.init = false;
  }

  // As molas do corpo de quem joga (o estilo muda quando outro entra no lugar dele).
  ajusta(style) { for (const k in SPRINGS) { this.s[k].w = SPRINGS[k].w * style.stiff; this.s[k].z = SPRINGS[k].z * style.damp; } }

  reset() { for (const k in this.s) { this.s[k].x = 0; this.s[k].v = 0; } this.init = false; }

  // Empurrão vindo de um gesto (contato do chute, choque do bote...): muda a
  // velocidade da mola k em dv.
  hit(k, dv) { const s = this.s[k]; if (s) s.v += dv; }

  update(v, dt, alpha) {
    const p = v.p, o = this.o, s = this.s, c = v.cur, U = v.up;
    if (!(dt > 0)) return o;
    const x = v.root.position.x, z = v.root.position.z, y = v.body.position.y;
    const yaw = lerpAngle(p.pFacing, p.facing, alpha) + v.spinYaw;
    if (!this.init || Math.hypot(x - this.x, z - this.z) > 3) {
      // Primeiro quadro ou jogador reposicionado pela simulação: sem empurrão.
      this.init = true; this.ax = p.ax; this.az = p.az; this.vy = 0; this.yaw = yaw; this.w = 0;
      this.x = x; this.z = z; this.y = y; this.L = U.colF; this.R = U.colS;
      return o;
    }
    // Aceleração do quadril no referencial do corpo (frente, direita). A da simulação
    // muda de passo em passo: alisada entre eles.
    const ka = 1 - Math.exp(-28 * dt), cy = Math.cos(yaw), sy = Math.sin(yaw);
    this.ax += (p.ax - this.ax) * ka; this.az += (p.az - this.az) * ka;
    const aF = this.ax * cy + this.az * sy, aS = cy * this.az - sy * this.ax;
    // Giro: a variação dele é o que deixa os ombros para trás.
    const w = clamp(angleDiff(this.yaw, yaw) / dt, -25, 25), dw = clamp(w - this.w, -20, 20);
    this.yaw = yaw; this.w = w;
    // Vertical: o quadril batendo no chão (passada, aterrissagem).
    const vy = clamp((y - this.y) / dt, -4, 4), dvy = clamp(vy - this.vy, -4, 4);
    this.y = y; this.x = x; this.z = z; this.vy = vy;

    // A coluna fica onde estava quando o quadril se inclina, e vai atrás dele.
    s.lean.x += this.L - U.colF; this.L = U.colF;
    s.roll.x += this.R - U.colS; this.R = U.colS;
    // Acelerando, cabeça e braços ficam; freando, seguem em frente. De lado, igual.
    s.nod.a = GAIN.nod * aF; s.armF.a = -GAIN.armF * aF; s.armS.a = -GAIN.armS * aS;
    s.twist.v += GAIN.twist * dw;
    s.comp.v -= GAIN.comp * dvy;

    const n = Math.ceil(dt / SUB), h = dt / n;
    for (const k in s) {
      const q = s[k];
      for (let i = 0; i < n; i++) {
        q.v += (q.a - q.w * q.w * q.x - 2 * q.z * q.w * q.v) * h;
        q.x += q.v * h;
      }
      // Limite macio: perto do limite a mola perde velocidade em vez de bater.
      if (Math.abs(q.x) > q.max) { q.x = Math.sign(q.x) * q.max; if (q.v * q.x > 0) q.v *= 0.3; }
      if (!Number.isFinite(q.x)) { q.x = 0; q.v = 0; }
    }
    o.lean = COLUNA * s.lean.x + 0.6 * s.comp.x;
    o.roll = COLUNA * s.roll.x;
    o.twist = s.twist.x;
    // A cabeça fica no nível do campo: desfaz a maior parte do que o tronco faz por baixo dela.
    o.nod = s.nod.x - 0.75 * COLUNA * s.lean.x + 0.8 * s.comp.x;
    o.headRoll = -0.6 * clamp(c.roll + 0.5 * c.sway + o.roll, -0.6, 0.6);
    o.armF = s.armF.x;
    o.armS = s.armS.x;
    o.comp = s.comp.x;
    // Batendo com a cabeça o corpo se firma: a testa vai aonde o gesto a pôs.
    if (v.firme > 0) { const k = 1 - v.firme; o.lean *= k; o.roll *= k; o.twist *= k; o.nod *= k; }
    return o;
  }
}

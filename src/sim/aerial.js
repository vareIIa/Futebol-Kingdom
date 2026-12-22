// Jogo aéreo: salto e cabeceio (com disputa), voleio e a intenção do humano
// para o lance de primeira. Métodos da partida.
import { PITCH, BALL, PLAYER } from '../config.js';
import { clamp, angleDiff } from './util.js';
import { attackDir } from './sides.js';

const HL = PITCH.halfLength, GHW = PITCH.goalHalfWidth;

// Bola solta e alta a caminho do corpo de p (vindo pela frente dele): em quanto
// tempo t (s) e a que altura y encosta na coxa ou no peito. null: não vai encostar.
// O domínio espera por isso (checkPickup, carry.js) e o corpo se prepara (gestures/aerial.js).
const BODY_R = 0.34, BM = { t: 0, y: 0 };
export function bodyMeet(p, b) {
  const dx = b.x - p.x, dz = b.z - p.z, d = Math.hypot(dx, dz);
  if (d > 4 || b.y < 0.5 || dx * Math.cos(p.facing) + dz * Math.sin(p.facing) < 0.35 * d) return null;
  const rx = b.vx - p.vx, rz = b.vz - p.vz, v = Math.hypot(rx, rz);
  if (v < 1.5) return null;
  const along = -(dx * rx + dz * rz) / v, miss = Math.abs(dx * rz - dz * rx) / v;
  if (along <= 0 || miss > 0.26) return null;
  const t = Math.max(0, (along - Math.sqrt(BODY_R * BODY_R - miss * miss)) / v), y = b.y + b.vy * t - 0.5 * BALL.gravity * t * t;
  if (y < 0.55 || y > PLAYER.headLow + 0.1) return null;
  BM.t = t; BM.y = y;
  return BM;
}

export const aerialMethods = {
  // Quanto o salto acrescenta ao alcance da cabeça agora (pico no meio do salto).
  jumpOf(p) {
    if (p.action !== 'header') return 0;
    const k = 1 - Math.max(0, p.actionT) / PLAYER.headerTime;
    return PLAYER.jumpHeight * Math.sin(Math.PI * clamp(k, 0, 1));
  },

  // No ar o jogador segue com o embalo da corrida e perde um pouco de velocidade.
  updateHeaderMove(p, dt) {
    const k = Math.max(0, 1 - 2.5 * dt);
    p.vx *= k; p.vz *= k;
    p.x += p.vx * dt; p.z += p.vz * dt;
    if (p.actionT <= 0) p.action = 'none';
  },

  // Bola alta: quem está debaixo dela salta na hora certa e cabeceia. Se gente dos
  // dois times alcança, é disputa: ganha quem está mais bem colocado, com sorte.
  // O goleiro na área usa as mãos (checkPickup roda antes e tem prioridade).
  checkAerial() {
    const b = this.ball;
    if (b.y < PLAYER.headLow || b.y > PLAYER.headTop + PLAYER.jumpHeight + 0.4) return;
    const hv2 = b.vx * b.vx + b.vz * b.vz;
    let best = null, bs = -Infinity;
    const teams = [false, false];
    for (const p of this.players) {
      if (p.action !== 'none' && p.action !== 'header') continue;
      if (this.owner === p || p.headCd > 0) continue;
      if (p.kickT > 0) continue; // com a perna ainda no chute (ou armada para o voleio) ninguém salta
      if (p.id === this.noPickupId && this.noPickupT > 0) continue;
      if (p.role === 'GK' && this.inOwnBox(p)) continue;
      if (this.prefersControl(p)) continue;
      const rx = b.x - p.x, rz = b.z - p.z;
      const dh = Math.hypot(rx, rz);
      if (dh > 2) continue;
      // Salto: começa quando a bola está a uns 0,25 s de passar por ele, alta.
      if (p.action === 'none' && hv2 > 1) {
        const tc = -(rx * b.vx + rz * b.vz) / hv2;
        const yc = b.y + b.vy * tc - 0.5 * BALL.gravity * tc * tc;
        const miss = Math.hypot(rx + b.vx * tc, rz + b.vz * tc);
        if (tc > 0 && tc < 0.3 && miss < 0.9 && yc > PLAYER.headTop - 0.15 && yc < PLAYER.headTop + PLAYER.jumpHeight + 0.1) {
          p.action = 'header'; p.actionT = PLAYER.headerTime; p.headKind = '';
        }
      }
      const top = PLAYER.headTop + this.jumpOf(p);
      const reach = PLAYER.headReach + (p.action === 'header' ? 0.12 : 0);
      if (dh > reach || b.y > top + 0.12) continue;
      teams[p.team] = true;
      const s = (1 - dh / reach) * 0.6 + this.rng() * 0.5 + (p.action === 'header' ? 0.15 : 0) + this.attr(p, 'heading') * 0.3;
      if (s > bs) { bs = s; best = p; }
    }
    if (best) this.header(best, teams[0] && teams[1]);
  },

  // Quem recebe um lançamento sem ninguém em cima, longe do gol, deixa a bola
  // descer e domina no peito em vez de cabecear para qualquer lado.
  prefersControl(p) {
    if (this.passTarget !== p || this.crossAim) return false;
    if (this.humanIntent(p)) return false;
    const dir = attackDir(p.team);
    if (Math.hypot(dir * HL - p.x, p.z) < 13) return false;
    for (const q of this.players) if (q.team !== p.team && Math.hypot(q.x - p.x, q.z - p.z) < 2.5) return false;
    return true;
  },

  // Intenção do humano para um lance de primeira (cabeceio ou voleio):
  // 'shoot', 'pass' ou null (sem comando, a IA decide por ele).
  humanIntent(p) {
    if (p !== this.controlled || this.demo) return null;
    const i = this.input, buf = this.buf ? this.buf.kind : null;
    if (buf === 'shoot' || i.shootHeld || i.shootPressed || i.shootReleased || this.charge > 0) return 'shoot';
    if (buf || i.passPressed || i.throughPressed || i.lobPressed) return 'pass';
    return null;
  },

  header(p, duel) {
    const b = this.ball, dir = attackDir(p.team);
    const rx = p.x * dir;
    const dGoal = Math.hypot(dir * HL - p.x, p.z);
    const human = p === this.controlled && !this.demo;
    const want = this.humanIntent(p);
    let kind, v, mate = null;
    if (want === 'shoot' || (!want && dGoal < 16 && Math.abs(p.z) < 11)) {
      kind = 'goal';
      v = this.headAtGoal(p);
    } else if (!want && rx < -HL * 0.35 && !(human && Math.hypot(this.input.moveX, this.input.moveZ) > 0.3)) {
      // Afastar: para longe do gol e para o lado, alto.
      kind = 'clear';
      const sz = Math.sign(p.z || this.rng() - 0.5);
      const ux = dir, uz = sz * (0.5 + this.rng() * 0.4), l = Math.hypot(ux, uz);
      const h = 12 + this.rng() * 4;
      v = [ux / l * h, 5 + this.rng() * 2.5, uz / l * h];
    } else {
      // Cabeceio de passe (ou escorada) para um companheiro na direção pedida.
      let ax = dir, az = -p.z * 0.02;
      if (human && Math.hypot(this.input.moveX, this.input.moveZ) > 0.3) { ax = this.input.moveX; az = this.input.moveZ; }
      const al = Math.hypot(ax, az) || 1; ax /= al; az /= al;
      mate = this.pickPassTarget(p, ax, az, 4, 24);
      if (mate && mate.x * dir > this.offLine[p.team] + 0.3 && !human) mate = null; // não escora para impedido
      kind = mate ? 'pass' : 'flick';
      const tx = mate ? mate.x + mate.vx * 0.7 : b.x + ax * 9, tz = mate ? mate.z + mate.vz * 0.7 : b.z + az * 9;
      const d = Math.hypot(tx - b.x, tz - b.z) || 1;
      const T = clamp(d / 13, 0.45, 1.4);
      const h = d / T * (1 + 0.006 * d);
      v = [(tx - b.x) / d * h, (0.3 - b.y) / T + 0.5 * BALL.gravity * T, (tz - b.z) / d * h];
    }
    this.kick(p, v[0], v[1], v[2], 0);
    this.lastHow = 'header'; this.crossAim = null;
    this.noPickupT = 0.25;
    if (mate) this.afterPass(p, mate);
    if (p.action !== 'header') { p.action = 'header'; p.actionT = 0.32; } // cabeceio sem salto
    p.headKind = kind; p.headCd = 0.5;
    this.events.push({ type: 'header', aim: kind, team: p.team, id: p.id, duel });
    if (kind === 'goal') this.events.push({ type: 'shot', team: p.team, header: true, id: p.id });
  },

  // Cabeçada para o gol: para baixo, no canto longe do goleiro, sem a força de um chute.
  headAtGoal(p) {
    const b = this.ball, gx = attackDir(p.team) * HL;
    const k = this.keeper(1 - p.team);
    // Canto oposto ao lado em que o goleiro está (às vezes o do goleiro, para variar).
    let tz = this.farSide(k) * (GHW - 0.6) * (0.7 + 0.3 * this.rng());
    const D = Math.hypot(gx - b.x, tz - b.z);
    tz += (this.rng() - 0.5) * 2 * (0.25 + D / 20) * (1.1 - 0.4 * this.attr(p, 'heading'));
    const d = Math.hypot(gx - b.x, tz - b.z) || 1;
    // Parte da força vem da própria bola (cruzamento tenso sai mais forte).
    const h = PLAYER.headSpeed * (0.85 + 0.3 * this.rng()) + Math.min(4, b.speed * 0.15);
    const T = d / h * (1 + 0.0065 * d); // o arrasto atrasa a chegada
    // Altura ao cruzar a linha: cabeçada boa é para baixo. Negativo = quica antes
    // da linha (a física do quique leva a bola para dentro).
    const ty = -1 + this.rng() * (2.2 + d / 12);
    return [(gx - b.x) / d * h, (ty - b.y) / T + 0.5 * BALL.gravity * T, (tz - b.z) / d * h];
  },

  // Vai de voleio nesta bola? false: chute ao gol; true: afastar (defesa na
  // própria área, com atacante em cima); null: não (domina). Sorteia: a IA
  // decide uma vez por bola (volleySeq), não a cada passo.
  volleyChoice(p) {
    const dir = attackDir(p.team);
    const human = p === this.controlled && !this.demo;
    const ga = Math.atan2(-p.z, dir * HL - p.x);
    const dGoal = Math.hypot(dir * HL - p.x, p.z);
    if (dGoal < 22 && Math.abs(p.z) < 15 && Math.cos(p.facing - ga) > -0.2
      && (human ? this.humanIntent(p) === 'shoot' : this.rng() < PLAYER.volleyChance)) return false;
    if (!human && this.inOwnBox(p) && this.rng() < 0.7
      && this.players.some((q) => q.team !== p.team && Math.hypot(q.x - p.x, q.z - p.z) < 3)) return true;
    return null;
  },

  // Voleio previsto: a bola que cai vai passar ao alcance do pé daqui a
  // volleyWind s. Decide agora e arma a perna (p.volleyQ); a bola segue voando e
  // o contato é quando ela chega. Bola que mudou de rumo perto dele (rebote) dá
  // menos aviso: arma mais curto, até volleyWindMin; menos que isso, não há
  // voleio (a perna estalava): ele domina.
  // Roda antes do checkPickup; true se bateu neste passo.
  planVolleys(dt) {
    const b = this.ball, ks = this.kickSeq || 0, steps = (t) => Math.max(1, Math.ceil(t * 60 - 1e-6));
    if (!this.owner && this.phase === 'play' && !(this.noVolleyT > 0) && b.y > 0.25) {
      for (let n = steps(PLAYER.volleyWind), last = steps(PLAYER.volleyWindMin); n >= last; n--) if (this.armVolley(n / 60, (n - 1) / 60, ks)) break;
    }
    for (const p of this.players) {
      const q = p.volleyQ;
      if (!q) continue;
      // Desistiu (alguém pegou, a bola desviou, quicou alto): o gesto acaba.
      const drop = () => { p.volleyQ = null; p.volleyArmed = false; p.kickT = 0; p.kickStyle = ''; };
      if (this.owner || ks !== q.seq || this.phase !== 'play' || p.busy || p.sentOff) { drop(); continue; }
      if ((q.t -= dt) > 1e-9) continue;
      if (Math.hypot(b.x - p.x, b.z - p.z) > PLAYER.controlRadius * 1.4 || b.y < 0.15 || b.y > PLAYER.headLow + 0.25) { drop(); continue; }
      p.volleyQ = null; p.volleyArmed = false;
      this.volley(p, q.clear);
      return true;
    }
    return false;
  },

  // Arma o voleio de quem vai ter a bola ao alcance do pé daqui a tW s (preparo W).
  // Um por vez; true se alguém armou.
  armVolley(W, tW, ks) {
    const b = this.ball, bx = b.x + b.vx * tW, bz = b.z + b.vz * tW, by = b.y + b.vy * tW - 0.5 * BALL.gravity * tW * tW;
    if (by <= 0.3 || by >= PLAYER.headLow) return false;
    for (const p of this.players) {
      if (p.volleyQ || p.volleySeq === ks || p.role === 'GK' || p.busy || p.sentOff || p.kickT > 0) continue;
      if (p.id === this.noPickupId && this.noPickupT > tW) continue;
      const eager = p === this.controlled || p === this.passTarget;
      const px = p.x + p.vx * tW, pz = p.z + p.vz * tW;
      if (Math.hypot(bx - px, bz - pz) > PLAYER.controlRadius * (eager ? 1.25 : 1) * 0.9) continue;
      const human = p === this.controlled && !this.demo;
      const clear = this.volleyChoice(p);
      if (!human || clear !== null) p.volleySeq = ks; // o humano pode apertar o chute depois
      if (clear === null) continue;
      p.volleyQ = { t: W, clear, seq: ks }; p.volleyArmed = true;
      p.kickKind = 'shot'; p.kickStyle = 'volley'; p.kickPower = clear ? 0.7 : 0.85;
      p.kickWind = W; p.kickDur = W + PLAYER.kicks.shot.follow; p.kickT = p.kickDur;
      const side = Math.cos(p.facing) * (bz - pz) - Math.sin(p.facing) * (bx - px);
      p.kickFoot = side < -0.05 ? 0 : 1;
      const dir = attackDir(p.team);
      p.kickAng = angleDiff(p.facing, clear ? Math.atan2(Math.sign(p.z || 1) * 0.5, dir) : Math.atan2(-pz, dir * HL - px));
      return true;
    }
    return false;
  },

  // Voleio: bola que cai e é batida de primeira, sem dominar; só a velocidade da
  // bola muda. Vem de planVolleys (perna já armada, preparo e pé mantidos).
  volley(p, clear) {
    const b = this.ball, dir = attackDir(p.team);
    let v;
    if (clear) {
      const sz = Math.sign(p.z || this.rng() - 0.5), h = 15 + this.rng() * 5;
      const ux = dir, uz = sz * 0.5, l = Math.hypot(ux, uz);
      v = [ux / l * h, 4 + this.rng() * 4, uz / l * h];
    } else {
      const gx = dir * HL, k = this.keeper(1 - p.team);
      let tz = this.farSide(k) * (GHW - 0.5) * (0.4 + 0.6 * this.rng());
      const D = Math.hypot(gx - b.x, tz - b.z);
      tz += (this.rng() - 0.5) * 2 * (0.7 + D / 9) * (1.2 - 0.5 * this.attr(p, 'shooting'));
      const d = Math.hypot(gx - b.x, tz - b.z) || 1;
      const h = 20 + this.rng() * 8;
      const T = d / h;
      // Bola que cai é difícil de manter baixa: erro grande na altura.
      const ty = 0.4 + this.rng() * 2.6 + (b.y > 0.8 ? this.rng() * 1.2 : 0);
      v = [(gx - b.x) / d * h, (ty - b.y) / T + 0.5 * BALL.gravity * T, (tz - b.z) / d * h];
    }
    p.kickAng = angleDiff(p.facing, Math.atan2(v[2], v[0]));
    this.kick(p, v[0], v[1], v[2], 0);
    this.lastHow = 'volley'; this.crossAim = null;
    this.events.push({ type: 'volley', team: p.team, id: p.id, clear });
    if (!clear) this.events.push({ type: 'shot', team: p.team, volley: true, id: p.id });
  },
};

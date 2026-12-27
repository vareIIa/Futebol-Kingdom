// Jogo aéreo: para onde a cabeçada sai (quem sobe, quando e onde: heading.js), o voleio e a
// intenção do humano para o lance de primeira. Métodos da partida.
import { PITCH, BALL, PLAYER } from '../config.js';
import { clamp, angleDiff } from './util.js';
import { attackDir } from './sides.js';
import { bateu } from './after.js';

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

  // O que p faz com a cabeça numa bola em (x, z): { kind, mate, ax, az }. kind 'goal' (para o gol),
  // 'clear' (afasta), 'pass' (para mate) ou 'flick' (à frente, na direção ax, az).
  querCabeca(p, x, z) {
    const dir = attackDir(p.team), dGoal = Math.hypot(dir * HL - x, z), want = this.humanIntent(p);
    const pede = p === this.controlled && !this.demo && Math.hypot(this.input.moveX, this.input.moveZ) > 0.3;
    // Sem comando, só arrisca de onde a cabeça faz gol; de mais longe, escora para quem vem livre.
    const escora = !want && dGoal < 20 && (dGoal > 12 || Math.abs(z) > 8) ? this.paraEscorar(p) : null;
    if (want === 'shoot' || (!want && !escora && dGoal < 16 && Math.abs(z) < 11)) return { kind: 'goal' };
    if (!want && x * dir < -HL * 0.35 && !pede) return { kind: 'clear' };
    let ax = pede ? this.input.moveX : dir, az = pede ? this.input.moveZ : -z * 0.02;
    const l = Math.hypot(ax, az) || 1; ax /= l; az /= l;
    let mate = escora || this.pickPassTarget(p, ax, az, 4, 24);
    if (mate && mate.x * dir > this.offLine[p.team] + 0.3 && !(p === this.controlled && !this.demo)) mate = null; // não escora para impedido
    return { kind: mate ? 'pass' : 'flick', mate, ax, az };
  },

  // A testa encostou na bola (heading.js levou o corpo até ela): para onde ela sai.
  header(p) {
    const b = this.ball, dir = attackDir(p.team), duel = p.headOpp >= 0, { kind, mate, ax, az } = this.querCabeca(p, b.x, b.z);
    let v;
    if (kind === 'goal') v = this.headAtGoal(p, duel);
    else if (p.headKind === 'raspa') {
      // Casquinha: ela segue o rumo que trazia, um pouco mais para onde ele quer.
      const a0 = Math.atan2(b.vz, b.vx), a = a0 + clamp(angleDiff(a0, kind === 'clear' ? Math.atan2(b.z, dir * 8) : Math.atan2(az, ax)), -0.4, 0.4);
      const h = clamp(0.7 * Math.hypot(b.vx, b.vz) + 1.5, 6, 13);
      v = [Math.cos(a) * h, 2.5 + this.rng() * 2, Math.sin(a) * h];
    } else if (kind === 'clear') {
      // Afastar: para longe do gol e para o lado, alto.
      v = this.cedeEscanteio(p, 9 + this.rng() * 4);
      if (!v) {
        const ux = dir, uz = Math.sign(b.z || this.rng() - 0.5) * (0.5 + this.rng() * 0.4), l = Math.hypot(ux, uz), h = 12 + this.rng() * 4;
        v = [ux / l * h, 5 + this.rng() * 2.5, uz / l * h];
      }
    } else {
      const dx = mate ? mate.x + mate.vx * 0.7 - b.x : ax * 9, dz = mate ? mate.z + mate.vz * 0.7 - b.z : az * 9, d = Math.hypot(dx, dz) || 1;
      const T = clamp(d / 13, 0.45, 1.4), h = d / T * (1 + 0.006 * d);
      v = [dx / d * h, (0.3 - b.y) / T + 0.5 * BALL.gravity * T, dz / d * h];
    }
    this.kick(p, v[0], v[1], v[2], 0);
    this.lastHow = 'header'; this.crossAim = null;
    this.noPickupT = 0.25;
    if (mate && p.headKind !== 'raspa') this.afterPass(p, mate);
    if (p === this.controlled) this.buf = null; // (o pedido já foi atendido)
    p.headKind = kind; p.headCd = 0.5;
    this.events.push({ type: 'header', aim: kind, team: p.team, id: p.id, duel });
    if (kind === 'goal') { this.tiroAte = this.time + 0.8; this.events.push({ type: 'shot', team: p.team, header: true, id: p.id }); }
  },

  // Companheiro perto do gol, livre e em condição, para quem ajeitar a bola de cabeça.
  paraEscorar(p) {
    const dir = attackDir(p.team);
    let best = null, bs = -Infinity;
    for (const q of this.players) {
      const d = q.team !== p.team || q === p || q.role === 'GK' || q.busy || q.sentOff ? 0 : Math.hypot(q.x - p.x, q.z - p.z);
      if (d < 3.5 || d > 13 || Math.abs(q.z) > 13 || q.x * dir > Math.max(this.offLine[p.team], p.x * dir) + 0.2) continue;
      let livre = 5;
      for (const o of this.players) if (o.team !== p.team && !o.sentOff) livre = Math.min(livre, Math.hypot(o.x - q.x, o.z - q.z));
      const s = livre - 0.12 * Math.hypot(dir * HL - q.x, q.z);
      if (livre > 1.8 && s > bs) { bs = s; best = q; }
    }
    return best;
  },

  // Afastar sem ângulo para a frente: perto da linha, de frente para o próprio gol (ou de
  // lado, com o atacante colado), a bola sai pela linha de fundo, ao lado do gol. Só a IA.
  // h: velocidade. Devolve a velocidade da bola, ou null (afasta para a frente).
  cedeEscanteio(p, h) {
    if (p === this.controlled && !this.demo) return null;
    const b = this.ball, dir = attackDir(p.team), C = PLAYER.cornerOut;
    if (HL + p.x * dir > C.line) return null;
    const olha = Math.cos(p.facing) * dir;
    const chance = olha < -0.2 ? C.back : olha < 0.5 && this.players.some((q) => q.team !== p.team && !q.sentOff && Math.hypot(q.x - p.x, q.z - p.z) < 1.4) ? C.side : 0;
    if (!chance || this.rng() > chance) return null;
    const lado = Math.sign(Math.abs(b.z) > 1.5 ? b.z : Math.sin(p.facing)) || 1;
    const dx = -dir * (HL + 1) - b.x, dz = lado * (Math.max(Math.abs(b.z), GHW) + 2.5 + this.rng() * 5) - b.z, l = Math.hypot(dx, dz);
    return [dx / l * h, 2.5 + this.rng() * 2.5, dz / l * h];
  },

  // Cabeçada para o gol: para baixo e no canto. O humano escolhe o canto com o direcional; sem
  // ele, e na IA, é o longe do goleiro. Sai forte e certa de quem chegou no embalo e livre;
  // parado, de longe ou com alguém no corpo, mais fraca e espalhada (às vezes por cima).
  headAtGoal(p, duel = false) {
    const b = this.ball, gx = attackDir(p.team) * HL, human = p === this.controlled && !this.demo, H = PLAYER.head;
    const mz = human ? this.input.moveZ : 0, sorte = () => this.rng() + this.rng() - 1; // (-1 a 1, mais no meio)
    let tz = (Math.abs(mz) > 0.35 ? Math.sign(mz) : this.farSide(this.keeper(1 - p.team))) * (GHW - 0.6) * (0.6 + 0.4 * this.rng());
    const err = (H.err + Math.hypot(gx - b.x, tz - b.z) * H.errPerM) * (1.4 - 0.7 * this.attr(p, 'heading')) * (duel ? H.duel : 1) * (human ? H.human : 1);
    tz += err * sorte();
    const d = Math.hypot(gx - b.x, tz - b.z) || 1;
    // Parte da força vem da própria bola (cruzamento tenso sai mais forte).
    const h = (H.still + (H.run - H.still) * Math.min(1, p.speed / 6)) * (duel ? 0.9 : 1) * (0.92 + 0.16 * this.rng()) + Math.min(2.5, b.speed * 0.1);
    const T = d / h * (1 + 0.0065 * d); // o arrasto atrasa a chegada
    // Altura ao cruzar a linha. Negativo = quica antes dela (a física do quique leva a bola para dentro).
    const ty = Math.min(-0.8 + 1.6 * this.rng() + 1.1 * err * Math.max(-0.4, sorte()), 4);
    return [(gx - b.x) / d * h, (ty - b.y) / T + 0.5 * BALL.gravity * T, (tz - b.z) / d * h];
  },

  // Vai de voleio nesta bola? false: chute ao gol; true: afastar (defesa na
  // própria área, com atacante em cima); null: não (domina).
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

  // Voleio previsto: a bola vai passar ao alcance do pé daqui a volleyWind s.
  // Decide agora e arma a perna (p.volleyQ); a bola segue voando e o contato é
  // quando ela chega. Bola que mudou de rumo perto dele (rebote) dá menos aviso:
  // arma mais curto, até volleyWindMin; menos que isso, não há voleio (a perna
  // estalava): ele domina.
  // Roda antes do checkPickup; true se bateu neste passo.
  planVolleys(dt) {
    const b = this.ball, ks = this.kickSeq || 0;
    if (!this.owner && this.phase === 'play' && !(this.noVolleyT > 0) && (b.y > 0.25 || b.vy > 1.5)) this.armVolley(ks);
    for (const p of this.players) {
      const q = p.volleyQ;
      if (!q) continue;
      // Desistiu (alguém pegou, a bola desviou, quicou alto): o gesto acaba, ou ele fura.
      const drop = () => { p.volleyQ = null; p.volleyArmed = false; this.desarma(p); if (!p.kickErra) p.kickStyle = ''; };
      if (this.owner || ks !== q.seq || this.phase !== 'play' || p.busy || p.sentOff) { drop(); continue; }
      if ((q.t -= dt) > 1e-9) continue;
      if (Math.hypot(b.x - p.x, b.z - p.z) > PLAYER.controlRadius * 1.4 || b.y < 0.15 || b.y > PLAYER.headLow + 0.25) { drop(); continue; }
      p.volleyQ = null; p.volleyArmed = false;
      this.volley(p, q.clear);
      return true;
    }
    return false;
  },

  // Arma o voleio de quem vai ter a bola ao alcance do pé, um por vez. Dos próximos pontos do
  // caminho dela, o melhor de bater: se ele ainda está longe no tempo, espera. (Colada no corpo ou
  // às costas a perna não tem espaço em nenhum: domina.)
  armVolley(ks) {
    const P = this.bolaNoAr(), lo = Math.round(PLAYER.volleyWindMin * 60), hi = Math.round(PLAYER.volleyWind * 60), n = Math.min(P.n, hi + 8);
    for (const p of this.players) {
      if (p.volleyQ || p.role === 'GK' || p.busy || p.sentOff || p.kickT > 0 || this.vaiNoAr(p.team)) continue;
      const dir = attackDir(p.team);
      let A = null, W = 0, mira = 0;
      for (let i = lo - 2; i < n; i++) {
        const t = (i + 1) / 60, x = P.x[i], y = P.y[i], z = P.z[i];
        if (y > PLAYER.headLow || Math.hypot(x - p.x - p.vx * t, z - p.z - p.vz * t) > 1.3 || (p.id === this.noPickupId && this.noPickupT > t)) continue;
        // A IA decide uma vez por bola; o humano pode apertar o chute depois.
        if (p.volleySeq !== ks || (!A && p === this.controlled && !this.demo)) { p.volleySeq = ks; p.volleyVai = this.volleyChoice(p); }
        if (p.volleyVai === null) break;
        const ang = p.volleyVai ? Math.atan2(Math.sign(p.z || 1) * 0.5, dir) : Math.atan2(-z, dir * HL - x), C = this.poseVoleio(p, x, y, z, t, ang);
        if (C && (!A || C.nota < A.nota)) { A = C; W = i + 2; mira = ang; }
      }
      if (!A || W > hi) continue;
      return this.armaVoleio(p, W / 60, A, mira, p.volleyVai, p.volleyVai ? 0.7 : 0.85);
    }
  },

  // Voleio: bola que cai e é batida de primeira, sem dominar; só a velocidade da
  // bola muda. Vem de planVolleys (perna já armada, preparo e pé mantidos).
  volley(p, clear) {
    const b = this.ball, dir = attackDir(p.team);
    let v;
    if (clear) {
      const sz = Math.sign(p.z || this.rng() - 0.5), h = 15 + this.rng() * 5;
      const ux = dir, uz = sz * 0.5, l = Math.hypot(ux, uz), fora = this.cedeEscanteio(p, h * 0.8);
      v = fora || [ux / l * h, 4 + this.rng() * 4, uz / l * h];
    } else v = this.tiroNoAr(p, 'voleio');
    p.kickAng = angleDiff(p.facing, Math.atan2(v[2], v[0]));
    this.kick(p, v[0], v[1], v[2], 0);
    this.lastHow = 'volley'; this.crossAim = null;
    bateu(this, p, { kind: 'shot' }, v); // o corpo depois da bola (after.js)
    const style = p.volleyLado ? 'voleiolado' : 'voleio';
    this.events.push({ type: 'volley', team: p.team, id: p.id, clear, style });
    if (!clear) { this.tiroAte = this.time + 0.8; this.lastShot = style; this.events.push({ type: 'shot', team: p.team, volley: true, id: p.id, style }); }
  },
};

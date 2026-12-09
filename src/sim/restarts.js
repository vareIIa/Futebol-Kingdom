// Regras e bola parada: saída de bola, reinícios (lateral, escanteio, tiro de
// meta, falta, pênalti), faltas, impedimento e bola fora/gol/trave. Métodos da partida.
import { PITCH, BALL, MATCH } from '../config.js';
import { clamp, distPointSeg } from './util.js';
import { attackDir } from './sides.js';

const HL = PITCH.halfLength, HW = PITCH.halfWidth;
const GHW = PITCH.goalHalfWidth, GH = PITCH.goalHeight;

export const restartMethods = {
  // Linha de impedimento do time que ataca, em coordenadas do próprio time
  // (x cresce em direção ao gol adversário): penúltimo defensor, bola ou meio-campo.
  offsideLineFor(team) {
    const dir = attackDir(team);
    let last = -Infinity, second = -Infinity;
    for (const q of this.players) {
      if (q.team === team || q.sentOff) continue;
      const rx = q.x * dir;
      if (rx > last) { second = last; last = rx; } else if (rx > second) second = rx;
    }
    return Math.max(second, this.ball.x * dir, 0);
  },

  kickoff(team) {
    this.owner = null; this.lastTouch = null; this.passTarget = null;
    this.noPickupId = -1; this.noPickupT = 0; this.protectT = 0;
    this.buf = null; this.skillQueued = 0; this.offside = null; this.offsideTeam = -1;
    this.switchPair = null; this.switchAt = -9; this.manualSwitchAt = -9; this.autoSwitchPending = false; this.flickArmed = true;
    this.deadBall = null; this.deadBallT = 0; this.advantage = null;
    this.ball.place(0, 0);
    let taker = null, helper = null;
    for (const p of this.players) {
      const dir = attackDir(p.team);
      const kicking = p.team === team;
      let rx = Math.min(p.homeX * HL * 0.9, kicking ? -1.5 : -10);
      let rz = p.homeZ * HW * 0.85;
      // Saída: o camisa 9 toca (sem ele, o 10); o outro fica ao lado.
      const take = kicking && !p.sentOff && !taker && (p.slot === 9 || (p.slot === 10 && this.players[p.team * 11 + 9].sentOff));
      if (take) { rx = -0.45; rz = 0; taker = p; }
      else if (kicking && !p.sentOff && !helper && p.slot === 10) { rx = -1.2; rz = 5; helper = p; }
      p.resetState();
      p.x = rx * dir; p.z = rz * dir;
      p.facing = dir === 1 ? 0 : Math.PI;
      p.savePrev();
    }
    if (!taker) { taker = this.nearestOutfield(team, 0, 0, null) || this.keeper(team); taker.x = -0.45 * attackDir(team); taker.z = 0; taker.savePrev(); }
    this.benchSentOff();
    this.controlled = null;
    this.setOwner(taker);
    if (!this.demo && !this.controlled) this.controlled = this.nearestOutfield(0, this.ball.x, this.ball.z, null);
    this.attachBall(1);
    this.ball.savePrev();
    this.phase = 'kickoff'; this.phaseT = 1.0;
  },

  // kind: 'throwin' | 'corner' | 'goalkick' | 'freekick' | 'penalty'
  restart(team, x, z, kind = 'throwin', taker = null) {
    const b = this.ball;
    const dir = attackDir(team);
    b.place(x, z);
    this.advantage = null;
    if (!taker || taker.sentOff) taker = this.nearestOutfield(team, x, z, null);
    const d = Math.hypot(x, z) || 1;
    taker.resetState();
    if (kind === 'freekick' || kind === 'penalty') {
      const a = Math.atan2(-z, dir * HL - x); // de frente para o gol adversário
      taker.x = x - Math.cos(a) * 0.5; taker.z = z - Math.sin(a) * 0.5;
      taker.facing = a;
    } else {
      taker.x = x + (x / d) * 0.5; taker.z = z + (z / d) * 0.5;
      taker.facing = Math.atan2(-z, -x);
    }
    const wall = PITCH.centerRadius;
    for (const p of this.players) {
      if (p === taker) continue;
      if (kind === 'penalty') {
        if (p === this.keeper(1 - team)) { p.resetState(); p.x = dir * (HL - 0.5); p.z = 0; continue; }
        const inBox = p.x * dir > HL - PITCH.boxDepth - 1 && Math.abs(p.z) < PITCH.boxHalfWidth + 1;
        if (inBox || Math.hypot(p.x - x, p.z - z) < wall) {
          p.resetState();
          p.x = dir * (HL - PITCH.boxDepth - 2 - (p.id % 3) * 1.2);
          p.z = clamp(p.z, -PITCH.boxHalfWidth, PITCH.boxHalfWidth) + ((p.id % 5) - 2) * 0.3;
        }
        continue;
      }
      if (p.team === team) continue;
      const dx = p.x - x, dz = p.z - z;
      const dist = Math.hypot(dx, dz);
      if (dist < wall) {
        const ux = dist > 0.01 ? dx / dist : -x / d, uz = dist > 0.01 ? dz / dist : -z / d;
        p.x = clamp(x + ux * wall, -HL + 1, HL - 1); p.z = clamp(z + uz * wall, -HW + 1, HW - 1);
        p.resetState();
      }
    }
    if (kind === 'freekick') this.buildWall(team, x, z);
    else if (kind === 'corner') this.setCorner(team, x, z, taker);
    this.benchSentOff();
    this.setOwner(taker);
    this.attachBall(1);
    this.buf = null;
    this.deadBall = kind; this.deadBallT = kind === 'corner' || kind === 'freekick' ? 4 : 2.5;
    this.phase = 'restart'; this.phaseT = kind === 'penalty' ? 1.4 : 0.9;
  },

  // Falta. kind diz como foi ('behind' | 'block' | 'late' | 'slide' |
  // 'slideBehind'), o que pesa no cartão. Fora da área, no campo de ataque e
  // com a bola ainda com quem sofreu, o juiz dá vantagem: o jogo segue e a
  // falta só volta se o time perder a bola logo em seguida (updateAdvantage).
  foul(offender, victim, kind = 'tackle') {
    offender.action = 'recover'; offender.actionT = 0.5;
    const team = victim.team, dir = attackDir(team);
    const x = clamp(this.ball.x, -HL + 1, HL - 1), z = clamp(this.ball.z, -HW + 1, HW - 1);
    const inBox = x * dir > HL - PITCH.boxDepth && Math.abs(z) < PITCH.boxHalfWidth;
    const card = this.cardFor(offender, victim, kind, inBox);
    this.events.push({ type: 'foul', team: offender.team, id: offender.id, victim: victim.id, kind, card: card || null });
    if (!inBox && this.owner === victim && x * dir > -12 && !this.advantage) {
      this.advantage = { team, x, z, t: MATCH.advantageTime, victim: victim.id };
      this.events.push({ type: 'advantage', team, id: victim.id });
      if (card) this.giveCard(offender, card);
      return;
    }
    if (card) this.giveCard(offender, card);
    this.callFoul(team, x, z, victim);
  },

  callFoul(team, x, z, victim = null) {
    const dir = attackDir(team);
    const taker = victim && victim.role !== 'GK' && !victim.sentOff ? victim : null;
    if (x * dir > HL - PITCH.boxDepth && Math.abs(z) < PITCH.boxHalfWidth) {
      this.restart(team, dir * (HL - PITCH.penaltySpot), 0, 'penalty', taker);
      this.events.push({ type: 'out', kind: 'penalty', team });
    } else {
      this.restart(team, x, z, 'freekick', taker);
      this.events.push({ type: 'out', kind: 'foul', team });
    }
  },

  // Vantagem em curso: se o time que sofreu a falta perde a bola antes do fim
  // do tempo, volta para a falta; senão, segue o jogo.
  updateAdvantage(dt) {
    const a = this.advantage;
    if (!a) return;
    const o = this.owner;
    if (o && o.team !== a.team) {
      this.advantage = null;
      this.events.push({ type: 'advantageOver', team: a.team, called: true });
      this.callFoul(a.team, a.x, a.z, this.players[a.victim]);
      return;
    }
    if ((a.t -= dt) <= 0) {
      this.advantage = null;
      this.events.push({ type: 'advantageOver', team: a.team, called: false });
    }
  },

  // Cartão pela falta: vermelho para quem impede uma chance clara de gol fora
  // da área (dentro, pênalti e amarelo); amarelo com chance pela forma da falta.
  cardFor(off, vic, kind, inBox) {
    if (off.role === 'GK') return null;
    const dir = attackDir(vic.team), gx = dir * HL;
    let chance = false;
    if (this.owner === vic && vic.x * dir > HL - 32 && Math.abs(vic.z) < 18) {
      chance = !this.players.some((q) => q.team !== vic.team && q !== off && q.role !== 'GK' && !q.sentOff
        && (q.x - vic.x) * dir > -0.5 && distPointSeg(q.x, q.z, vic.x, vic.z, gx, 0) < 3);
    }
    if (chance) return inBox ? 'yellow' : 'red';
    const pY = { behind: 0.28, block: 0.15, late: 0.12, slide: 0.2, slideBehind: 0.55 }[kind] ?? 0.15;
    return this.rng() < pY ? 'yellow' : null;
  },

  // color: 'yellow' | 'red'. Segundo amarelo vira vermelho.
  giveCard(p, color) {
    if (p.sentOff) return;
    let second = false;
    if (color === 'yellow' && ++p.yellow >= 2) { color = 'red'; second = true; }
    this.cards.push({ team: p.team, id: p.id, color, second, time: this.time });
    this.events.push({ type: 'card', color, second, team: p.team, id: p.id });
    if (color === 'red') {
      p.sentOff = true;
      if (this.controlled === p) this.controlled = this.nearestOutfield(p.team, p.x, p.z, p);
      if (this.owner === p) this.owner = null;
      this.benchSentOff();
    }
  },

  // Expulsos ficam fora do campo, atrás da linha lateral, parados (action 'off').
  benchSentOff() {
    let k = 0;
    for (const p of this.players) {
      if (!p.sentOff) continue;
      p.resetState();
      p.action = 'off'; p.actionT = 0;
      p.x = (p.team === 0 ? -6 : 6) - k * 1.2; p.z = -(HW + 4.5);
      p.facing = Math.PI / 2;
      p.savePrev();
      k++;
    }
  },

  // Barreira: falta perto da área, de frente para o gol. Três ou quatro
  // defensores a 9,15 m da bola, cobrindo o lado da trave mais perto; ficam ali
  // até a cobrança sair (p.wall) e bloqueiam até a altura de um salto.
  buildWall(team, x, z) {
    const dir = attackDir(team), gx = dir * HL;
    const dGoal = Math.hypot(gx - x, z);
    if (dGoal > 32 || (x - gx) * dir > 0 || Math.abs(z) > 24) return;
    const n = dGoal < 22 ? 4 : 3, wall = PITCH.centerRadius;
    // Centro da barreira entre a linha para o centro do gol e a da trave perto.
    const nz = Math.abs(z) > 0.5 ? Math.sign(z) * GHW : GHW;
    const ax = gx - x, az = nz * 0.5 - z, al = Math.hypot(ax, az) || 1;
    const ux = ax / al, uz = az / al;
    const cx = x + ux * wall, cz = z + uz * wall;
    const def = this.players.filter((q) => q.team !== team && q.role !== 'GK' && !q.sentOff)
      .sort((a, c) => Math.hypot(a.x - cx, a.z - cz) - Math.hypot(c.x - cx, c.z - cz)).slice(0, n);
    def.forEach((q, i) => {
      const o = (i - (n - 1) / 2) * 0.72;
      q.resetState();
      q.x = cx - uz * o; q.z = cz + ux * o;
      q.facing = Math.atan2(-uz, -ux);
      q.wall = true;
      q.savePrev();
    });
  },

  // Escanteio: atacantes na área (primeiro pau, segundo pau, marca do pênalti,
  // entrada da área) e um defensor colado em cada um, do lado do gol.
  setCorner(team, x, z, taker) {
    const dir = attackDir(team), s = Math.sign(z) || 1;
    const spots = [[HL - 4.5, s * 2.5], [HL - 6.5, -s * 2.8], [HL - 10.5, s * 0.5], [HL - 14, -s * 5]];
    const pri = (q) => (q.role === 'FW' ? 0 : q.role === 'DF' && (q.slot === 2 || q.slot === 3) ? 1 : q.role === 'MF' ? 2 : 3);
    const att = this.players.filter((q) => q.team === team && q !== taker && q.role !== 'GK' && !q.sentOff)
      .sort((a, c) => pri(a) - pri(c) || a.id - c.id).slice(0, spots.length);
    const used = new Set();
    att.forEach((q, i) => {
      q.resetState();
      q.x = spots[i][0] * dir; q.z = spots[i][1]; q.facing = Math.atan2(z - q.z, x - q.x); q.savePrev();
      let best = null, bd = Infinity;
      for (const d of this.players) {
        if (d.team === team || d.role === 'GK' || d.sentOff || used.has(d)) continue;
        const dd = Math.hypot(d.x - q.x, d.z - q.z);
        if (dd < bd) { bd = dd; best = d; }
      }
      if (best) {
        used.add(best);
        best.resetState(); best.x = q.x + dir * 0.9; best.z = q.z * 0.92;
        best.facing = Math.atan2(z - best.z, x - best.x); best.savePrev();
      }
    });
  },

  // Pênalti batido: o goleiro escolhe um canto na hora do chute (ou fica no meio).
  penaltyDive(team) {
    const k = this.keeper(team);
    if (k.sentOff) return;
    const r = this.rng();
    if (r < 0.16) return; // fica no meio
    const side = r < 0.58 ? -1 : 1;
    k.action = 'none';
    // Adivinha o canto, mas não a altura nem o quanto abrir: bola no canto bem
    // batida passa mesmo com o goleiro indo para o lado certo.
    this.startDive(k, side * (1.2 + this.rng() * 1.3), 0.42, 0.5 + this.rng() * 0.9);
    this.events.push({ type: 'penaltyDive', team, side });
  },

  nearestOutfield(team, x, z, except) {
    let best = null, bd = Infinity;
    for (const p of this.players) {
      if (p.team !== team || p.role === 'GK' || p === except || p.sentOff) continue;
      const d = Math.hypot(p.x - x, p.z - z);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  },

  checkBounds() {
    const b = this.ball;
    if (Math.abs(b.x) > HL) {
      const side = Math.sign(b.x);
      if (Math.abs(b.z) < GHW && b.y < GH) {
        const team = attackDir(0) === side ? 0 : 1; // quem ataca este gol
        this.score[team]++;
        this.owner = null; this.passTarget = null;
        this.phase = 'goal'; this.phaseT = 2.8;
        this.kickoffTeam = 1 - team;
        // how: último contato antes do gol ('foot' | 'header' | 'volley' | 'other').
        const lt = this.lastTouch;
        this.events.push({ type: 'goal', team, scorer: lt ? lt.id : -1, how: this.lastHow || 'other', style: this.lastShot || null, own: !!lt && lt.team !== team });
        return;
      }
      // (Trave e travessão são resolvidos antes, no passo da bola: collide.js.)
      if (Math.abs(b.x) > HL + BALL.radius) {
        const defTeam = attackDir(0) === side ? 1 : 0; // quem defende este gol
        const last = this.lastTouch ? this.lastTouch.team : 1 - defTeam;
        if (last === defTeam) {
          this.restart(1 - defTeam, side * (HL - 0.4), (b.z >= 0 ? 1 : -1) * (HW - 0.4), 'corner');
          this.events.push({ type: 'out', kind: 'corner', team: 1 - defTeam });
        } else {
          this.restart(defTeam, side * (HL - PITCH.sixDepth), 0, 'goalkick', this.keeper(defTeam));
          this.events.push({ type: 'out', kind: 'goalkick', team: defTeam });
        }
      }
    } else if (Math.abs(b.z) > HW + BALL.radius) {
      const team = this.lastTouch ? 1 - this.lastTouch.team : 0;
      this.restart(team, clamp(b.x, -HL + 1, HL - 1), Math.sign(b.z) * (HW - 0.3), 'throwin');
      this.events.push({ type: 'out', kind: 'throwin', team });
    }
  },
};

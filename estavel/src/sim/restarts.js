// Regras e bola parada: saída de bola, reinícios (lateral, escanteio, tiro de
// meta, falta, pênalti), faltas, impedimento e bola fora/gol/trave. Métodos da partida.
//
// Bola parada (spState): da saída de bola à cobrança, a bola fica na marca (no
// lateral, nas mãos de quem cobra, sobre a cabeça) e quem cobra não sai do
// lugar: o direcional só mira. A IA cobra sozinha se não decidir a tempo
// (PLAYER.spAiWait). O tempo perdido em gols, faltas e bola fora vira acréscimo.
import { Math } from '../core/mat.js';
import { BALL, MATCH, PLAYER, BENCH, SOLO, RUA } from '../config.js';
import { CAMPO, HL, HW, GHW, GH, BOX, BOXW, SIX, MARCA, DIST, QUADRA, ALCANCE, naArea } from './campo.js';
import { clamp, distPointSeg } from './util.js';
import { attackDir } from './sides.js';


export const restartMethods = {
  // Linha de impedimento do time que ataca, em coordenadas do próprio time
  // (x cresce em direção ao gol adversário): penúltimo defensor, bola ou meio-campo.
  offsideLineFor(team) {
    if (QUADRA) return HL + 5; // na quadra não há impedimento
    const dir = attackDir(team);
    let last = -Infinity, second = -Infinity;
    for (const q of this.players) {
      if (q.team === team || q.sentOff) continue;
      const rx = q.x * dir;
      if (rx > last) { second = last; last = rx; } else if (rx > second) second = rx;
    }
    return Math.max(second, this.ball.x * dir, 0);
  },

  // Saída nova: nada do lance de antes vale mais.
  limpaLance() {
    this.owner = null; this.lastTouch = null; this.passTarget = null;
    this.noPickupId = -1; this.noPickupT = 0; this.protectT = 0;
    for (const u of this.users) u.saida();
    this.offside = null; this.offsideTeam = -1;
    this.deadBall = null; this.deadBallT = 0; this.advantage = null;
    while (this.cardsDue.length) this.giveCard(...this.cardsDue.shift());
  },

  // curta: recomeço depois de um gol (saida.js).
  kickoff(team, curta = false) {
    if (QUADRA) return this.saidaNaQuadra(team, curta);
    this.limpaLance();
    this.ball.place(0, 0);
    let taker = null, helper = null;
    for (const p of this.players) {
      const dir = attackDir(p.team);
      const kicking = p.team === team;
      // Quem espera fica fora do círculo. Os adiantados se espremem entre 14 e 10 m
      // sem perder a ordem: com um teto só, o centroavante e o meia atrás dele
      // (4-3-3, 4-2-3-1, 4-5-1) começavam no mesmo ponto.
      const hx = p.homeX * HL * 0.9;
      let rx = kicking ? Math.min(hx, -1.5) : hx <= -14 ? hx : -10 - 4 * (HL * 0.2 - hx) / (HL * 0.2 + 14);
      let rz = p.homeZ * HW * 0.85;
      // Saída: o camisa 9 toca (sem ele, o 10); o outro fica ao lado.
      const take = kicking && !this.absent(p) && !taker && (p.seat === 9 || (p.seat === 10 && !this.players.some((q) => q.team === team && q.seat === 9 && !this.absent(q))));
      if (take) { rx = -0.45; rz = 0; taker = p; }
      else if (kicking && !this.absent(p) && !helper && p.seat === 10) { rx = -1.2; rz = 5; helper = p; }
      p.resetState();
      p.x = rx * dir; p.z = rz * dir;
      p.facing = dir === 1 ? 0 : Math.PI;
      p.savePrev();
    }
    if (!taker) { taker = this.nearestOutfield(team, 0, 0, null) || this.keeper(team); taker.x = -0.45 * attackDir(team); taker.z = 0; taker.savePrev(); }
    this.benchSentOff();
    for (const u of this.users) u.controlled = this.soloPlayer(u); // sem vaga fixa, null: setOwner escolhe
    this.setOwner(taker);
    this.beginSetPiece(taker, 'kickoff');
    for (const u of this.users) if (!u.lock && !u.controlled) u.controlled = this.livrePerto(u.team, this.ball.x, this.ball.z);
    this.attachBall(1);
    this.ball.savePrev();
    this.preparaSaida(taker, curta);
    this.benchDue = true;
  },

  // Bola parada começa: sem primeiro toque direcionado (a bola não sai da marca
  // pelo direcional), quem cobra fica no lugar até a bola sair.
  beginSetPiece(taker, kind) {
    this.firstTouch = false; this.touchIn = null; this.forceTouch = false;
    this.deadBall = kind;
    this.deadBallT = taker.hum ? PLAYER.spHumanWait : (PLAYER.spAiWait[kind] ?? 1.5) + 2.5;
    this.spState = { kind, taker, px: taker.x, pz: taker.z, t: 0 };
    for (const p of this.players) p.setPiece = '';
    taker.setPiece = kind;
  },

  // Antes da cobrança a bola é de quem cobra. A falta é marcada no meio de um
  // passo e o resto dele (desarme, domínio) podia dar a bola a outro: devolve.
  repairSetPiece() {
    const s = this.spState;
    if (!s || s.taker.sentOff) return;
    if (this.owner === s.taker && this.deadBall === s.kind) return;
    for (const p of this.players) if (p.kick) this.desarma(p, false);
    this.owner = s.taker; this.lastTouch = s.taker; this.passTarget = null; this.crossAim = null;
    this.firstTouch = false; this.forceTouch = false; this.touchIn = null;
    this.deadBall = s.kind;
    s.taker.setPiece = s.kind;
    this.takeControl(s.taker);
  },

  endSetPiece() {
    if (this.spState) this.spState.taker.setPiece = '';
    this.spState = null;
  },

  // Bola parada travada: quem cobra está com ela, ainda sem cobrar (o goleiro
  // no tiro de meta segura a bola do jeito dele, em keeper.js).
  setPieceLock(p) {
    const s = this.spState;
    return !!s && s.taker === p && this.owner === p && !!this.deadBall && p.role !== 'GK';
  },

  // A cada passo de jogo: encerra se a bola mudou de dono e, para a IA, cobra
  // sozinha passado o tempo de espera.
  updateSetPiece(dt) {
    const s = this.spState;
    if (!s) return;
    // A bola saiu de quem cobra (por um caminho que não passa por kick(), como a
    // reposição do goleiro): a bola parada acabou para todos, não só para ele.
    if (!this.deadBall || this.owner !== s.taker || s.taker.sentOff) { this.deadBall = null; this.deadBallT = 0; this.endSetPiece(); return; }
    s.t += dt;
    if (s.taker.kick || s.taker.role === 'GK') return;
    const u = s.taker.hum;
    // Largou o controle (ou faz o outro esperar): cobra sozinho. Na quadra são quatro segundos para todos;
    // na saída, em que o relógio espera a bola, também não se fica para sempre.
    if (u && !(QUADRA ? s.t > RUA.espera : (u.lock || this.users.length > 1 || s.kind === 'kickoff') && s.t > SOLO.takeWait)) return;
    if (s.t >= (PLAYER.spAiWait[s.kind] ?? 1.5)) this.autoSetPiece(s.taker, s.kind);
  },

  // Quem cobra não anda: o direcional só vira o corpo. A IA espera virada para quem
  // pensa em servir (no lateral) ou do jeito que parou na bola; na hora, o chute vira
  // o que faltar (kicks.js). Sem isto ela olhava para um lado e arremessava para o outro.
  holdSetPieceTaker(dt) {
    const s = this.spState;
    if (!s) return;
    const p = s.taker;
    // Tiro de meta: o goleiro também não sai do lugar (a bola vai com ele, attachBall).
    if (!this.setPieceLock(p) && !(s.kind === 'goalkick' && this.owner === p && this.deadBall === 'goalkick')) return;
    p.x = s.px; p.z = s.pz; p.vx = 0; p.vz = 0; p.tvx = 0; p.tvz = 0;
    if (p.kick || p.role === 'GK' || p.hum) return;
    if (s.kind === 'throwin' && s.t >= (s.olhaT || 0)) { s.olha = this.throwTarget(p); s.olhaT = s.t + 1.1; }
    this.faceAng(p, s.olha ? Math.atan2(s.olha.z - p.z, s.olha.x - p.x) : null, dt, 0.6);
  },

  // Cobrança da IA quando ela não decidiu: lateral para o mais livre, escanteio
  // na área, saída e falta para o companheiro mais bem colocado.
  autoSetPiece(p, kind) {
    const dir = attackDir(p.team);
    if (kind === 'penalty') { this.shoot(p, 0.6 + this.rng() * 0.2, this.rng() < 0.5 ? -1 : 1); return; }
    if (kind === 'corner') {
      const power = this.rng(), L = this.alvosDoCruzamento(p, this.ball.x, this.ball.z, { power, falta: 0.2 });
      if (L.length) this.crossTo(p, L[0].mate, 'cross', { livre: true, power });
      else this.crossToPoint(p, dir * (HL - 9), (this.rng() - 0.5) * 6, 'high');
      return;
    }
    if (kind === 'throwin') {
      const m = this.throwTarget(p);
      if (m) this.throwTo(p, m);
      else this.throwToPoint(p, p.x + dir * 14, p.z - Math.sign(p.z) * 4);
      return;
    }
    const m = this.openMate(p, kind === 'kickoff' ? 25 : 38);
    if (m) this.passTo(p, m);
    else if (QUADRA) { this.deadBall = null; this.endSetPiece(); } // ninguém livre: sai jogando
    else this.pass(p, kind === 'kickoff' ? 0 : dir, kind === 'kickoff' ? 1 : 0);
  },

  // Companheiro livre por perto, em condição de jogo, de preferência à frente.
  openMate(p, maxD) {
    const dir = attackDir(p.team), line = this.offLine ? this.offLine[p.team] : 0;
    let best = null, bs = -Infinity;
    for (const m of this.players) {
      if (m.team !== p.team || m === p || m.role === 'GK' || m.sentOff) continue;
      const d = Math.hypot(m.x - p.x, m.z - p.z);
      if (d < 5 * ALCANCE || d > maxD || m.x * dir > line + 0.3) continue;
      let open = 8, lane = Infinity;
      for (const q of this.players) {
        if (q.team === p.team || q.sentOff) continue;
        open = Math.min(open, Math.hypot(q.x - m.x, q.z - m.z));
        lane = Math.min(lane, distPointSeg(q.x, q.z, p.x, p.z, m.x, m.z));
      }
      const s = open * 0.5 + (m.x - p.x) * dir * 0.05 - d * 0.03 - (lane < 1.5 ? 3 : 0);
      if (s > bs) { bs = s; best = m; }
    }
    return best;
  },

  // Alvo do lateral: no alcance do arremesso, livre, de preferência à frente.
  throwTarget(p) {
    const dir = attackDir(p.team), R = this.throwRange(p) * 0.9;
    let best = null, bs = -Infinity;
    for (const m of this.players) {
      if (m.team !== p.team || m === p || m.role === 'GK' || m.sentOff) continue;
      const d = Math.hypot(m.x - p.x, m.z - p.z);
      if (d < PLAYER.spThrowMin || d > R) continue;
      let open = 8;
      for (const q of this.players) if (q.team !== p.team && !q.sentOff) open = Math.min(open, Math.hypot(q.x - m.x, q.z - m.z));
      const s = open * 0.6 + (m.x - p.x) * dir * 0.04 - Math.abs(d - 12) * 0.05 + this.rng() * 0.6 + (this.spState && this.spState.olha === m ? 0.8 : 0);
      if (s > bs) { bs = s; best = m; }
    }
    return best;
  },

  // O melhor em campo para a cobrança: cruzamento no escanteio, chute e passe
  // na falta perto do gol, chute e sangue frio no pênalti.
  specialist(team, kind) {
    let best = null, bs = -Infinity;
    for (const q of this.players) {
      if (q.team !== team || q.role === 'GK' || this.absent(q)) continue;
      let s = kind === 'corner' ? this.attr(q, 'passing') + 0.4 * this.attr(q, 'vision')
        : kind === 'penalty' ? this.attr(q, 'shooting') + 0.5 * this.attr(q, 'composure')
          : this.attr(q, 'shooting') + 0.6 * this.attr(q, 'passing');
      if (q.hum && q.hum.lock) s += SOLO.taker;
      if (s > bs) { bs = s; best = q; }
    }
    return best;
  },

  // Tempo perdido (segundos do relógio do jogo), que vira acréscimo no fim do tempo.
  addLost(sec) { this.lost = (this.lost || 0) + sec; },

  // Fim do tempo chegando: anuncia o acréscimo em minutos inteiros.
  announceAdded() {
    const h = this.half - 1;
    const base = (MATCH.spLostBase && MATCH.spLostBase[h]) || 0;
    const min = clamp(Math.ceil(((this.lost || 0) + base) / 60), h === 1 ? 1 : 0, MATCH.spLostMax || 8);
    this.added[h] = min; this.addedShown = true;
    this.events.push({ type: 'stoppage', half: this.half, minutes: min });
  },

  // kind: 'throwin' | 'corner' | 'goalkick' | 'freekick' | 'penalty'
  restart(team, x, z, kind = 'throwin', taker = null) {
    if (QUADRA) return this.cobraNaQuadra(team, x, z, kind, taker);
    const b = this.ball;
    const dir = attackDir(team);
    b.place(x, z);
    this.advantage = null;
    this.addLost({ throwin: MATCH.spLostThrowin, corner: MATCH.spLostCorner, goalkick: MATCH.spLostGoalkick,
      freekick: MATCH.spLostFoul, penalty: MATCH.spLostPenalty }[kind] || 0);
    // Batedor: escanteio, pênalti e falta perto do gol são do especialista (não
    // de quem estiver mais perto, que podia ser um zagueiro).
    const dGoal = Math.hypot(dir * HL - x, z);
    if (kind === 'corner' || kind === 'penalty' || (kind === 'freekick' && dGoal < 36 && x * dir > 0)) taker = this.specialist(team, kind) || taker;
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
    const wall = DIST;
    for (const p of this.players) {
      if (p === taker) continue;
      if (kind === 'penalty') {
        if (p === this.keeper(1 - team)) { p.resetState(); p.x = dir * (HL - 0.5); p.z = 0; continue; }
        const inBox = p.x * dir > HL - BOX - 1 && Math.abs(p.z) < BOXW + 1;
        if (inBox || Math.hypot(p.x - x, p.z - z) < wall) {
          p.resetState();
          p.x = dir * (HL - BOX - 2 - (p.id % 3) * 1.2);
          p.z = clamp(p.z, -BOXW, BOXW) + ((p.id % 5) - 2) * 0.3;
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
    // Sem toque direcionado: em bola parada o direcional mira (auditoria R1).
    this.beginSetPiece(taker, kind);
    this.attachBall(1);
    for (const u of this.users) u.buf = null;
    this.phase = 'restart'; this.phaseT = kind === 'penalty' ? 1.4 : 0.9;
    this.benchDue = true;
  },

  // Falta. kind diz como foi ('behind' | 'block' | 'late' | 'slide' |
  // 'slideBehind'), o que pesa no cartão e em quem sofreu cair (falls). De pé,
  // fora da área, no campo de ataque, ainda com a bola e com campo à frente, o juiz
  // dá vantagem: o jogo segue e a falta só volta se o time perder a bola logo em
  // seguida (updateAdvantage).
  foul(offender, victim, kind = 'tackle', falls = this.rng() < (PLAYER.foulFall[kind] ?? 0.6)) {
    offender.action = 'recover'; offender.actionT = 0.5;
    const team = victim.team, dir = attackDir(team);
    const x = clamp(this.ball.x, -HL + 1, HL - 1), z = clamp(this.ball.z, -HW + 1, HW - 1);
    const inBox = CAMPO.goleiro && naArea(x, z, dir);
    const card = this.cardFor(offender, victim, kind, inBox);
    this.events.push({ type: 'foul', team: offender.team, id: offender.id, victim: victim.id, kind, card: card || null });
    if (this.real[team] && this.rng() < BENCH.hurtFoul) this.injure(victim);
    if (!inBox && !falls && this.owner === victim && x * dir > -12 && !this.advantage && this.openAhead(victim, offender)) {
      this.advantage = { team, x, z, t: MATCH.advantageTime, victim: victim.id };
      this.events.push({ type: 'advantage', team, id: victim.id });
      if (card) this.cardsDue.push([offender, card]); // sai na próxima parada
      return;
    }
    this.callFoul(team, x, z, victim);
    if (card) this.giveCard(offender, card);
  },

  // Ninguém logo à frente de quem sofreu a falta: vale deixar seguir.
  openAhead(v, off) {
    const dir = attackDir(v.team);
    return !this.players.some((q) => q.team !== v.team && q !== off && q.role !== 'GK' && !q.sentOff
      && (q.x - v.x) * dir > 0 && Math.hypot(q.x - v.x, q.z - v.z) < MATCH.advantageRoom);
  },

  callFoul(team, x, z, victim = null) {
    const dir = attackDir(team);
    // Quem sofreu cai (moods.js); cobra o companheiro mais perto.
    if (CAMPO.goleiro && naArea(x, z, dir)) {
      this.stopPlay({ team, x: dir * (HL - MARCA), z: 0, kind: 'penalty', victim });
      this.events.push({ type: 'out', kind: 'penalty', team });
    } else {
      this.stopPlay({ team, x, z, kind: 'freekick', victim }, 'foul');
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
    if (off.role === 'GK' || QUADRA) return null; // (na quadra ninguém anota cartão)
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
    this.addLost(MATCH.spLostCard || 0);
    this.events.push({ type: 'card', color, second, team: p.team, id: p.id });
    if (color === 'red') {
      p.sentOff = true;
      const u = p.hum;
      if (u && u.lock) this.leaveLock('red', u);
      else if (u) u.controlled = this.livrePerto(p.team, p.x, p.z, p);
      if (this.owner === p) this.owner = null;
      if (!this.parada) this.benchSentOff(); // (na parada, sai no corte)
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
    const n = dGoal < 22 ? 4 : 3, wall = DIST;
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
    const pri = (q) => (q.role === 'FW' ? 0 : q.role === 'DF' && (q.seat === 2 || q.seat === 3) ? 1 : q.role === 'MF' ? 2 : 3);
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
    this.startDive(k, side * (1.2 + this.rng() * 1.3) * (QUADRA ? 0.55 : 1), 0.42, 0.5 + this.rng() * 0.9);
    this.events.push({ type: 'penaltyDive', team, side });
  },

  nearestOutfield(team, x, z, except) {
    let best = null, bd = Infinity;
    for (const p of this.players) {
      if (p.team !== team || p.role === 'GK' || p === except || this.absent(p)) continue;
      const d = Math.hypot(p.x - x, p.z - z);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  },

  // Autor do gol: o último a tocar. Se foi um defensor (ou o goleiro) no caminho
  // de uma finalização, o gol é de quem finalizou; contra, só sem chute antes.
  goalBy(team) {
    const lt = this.lastTouch, s = this.ledger.shot;
    return lt && lt.team !== team && s && s.team === team && this.time - s.t < 3 ? s.p : lt;
  },

  checkBounds() {
    const b = this.ball;
    if (this.parada) return;
    if (Math.abs(b.x) > HL) {
      const side = Math.sign(b.x);
      if (Math.abs(b.z) < GHW && b.y < GH) {
        const team = attackDir(0) === side ? 0 : 1; // quem ataca este gol
        if (this.rua && !this.valeGol(team)) return;
        const vale = this.rua ? this.pesoDoGol(team) : 1;
        this.score[team] += vale;
        this.addLost(MATCH.spLostGoal || 0);
        this.endSetPiece();
        this.owner = null; this.passTarget = null;
        this.phase = 'goal'; this.phaseT = this.comemora ? (QUADRA ? RUA.gol : MATCH.goalPhase) : (QUADRA ? RUA.golSeco : MATCH.golSeco);
        this.kickoffTeam = 1 - team;
        // how: último contato antes do gol ('foot' | 'header' | 'volley' | 'other').
        const lt = this.goalBy(team);
        this.startCelebration(team, lt);
        this.events.push({ type: 'goal', team, scorer: lt ? lt.id : -1, how: this.lastHow || 'other', style: this.lastShot || null, own: !!lt && lt.team !== team, vale });
        return;
      }
      // (Trave e travessão são resolvidos antes, no passo da bola: collide.js.)
      if (Math.abs(b.x) > HL + BALL.radius) {
        const defTeam = attackDir(0) === side ? 1 : 0; // quem defende este gol
        const last = this.lastTouch ? this.lastTouch.team : 1 - defTeam;
        if (last === defTeam) {
          const f = QUADRA ? 0.15 : 0.4;
          this.stopPlay({ team: 1 - defTeam, x: side * (HL - f), z: (b.z >= 0 ? 1 : -1) * (HW - f), kind: QUADRA ? 'kickin' : 'corner' });
          this.events.push({ type: 'out', kind: 'corner', team: 1 - defTeam });
        } else {
          this.stopPlay({ team: defTeam, x: side * (HL - SIX), z: 0, kind: 'goalkick', taker: this.keeper(defTeam) });
          this.events.push({ type: 'out', kind: 'goalkick', team: defTeam });
        }
      }
    } else if (Math.abs(b.z) > HW + BALL.radius && !(this.owner && (this.deadBall === 'throwin' || this.deadBall === 'kickin'))) { // (no lateral, ela vai atrás da cabeça de quem cobra)
      const team = this.lastTouch ? 1 - this.lastTouch.team : 0;
      this.stopPlay({ team, x: clamp(b.x, -HL + 1, HL - 1), z: Math.sign(b.z) * (HW - (QUADRA ? 0.1 : 0.3)), kind: QUADRA ? 'kickin' : 'throwin' });
      this.events.push({ type: 'out', kind: 'throwin', team });
    }
  },
};

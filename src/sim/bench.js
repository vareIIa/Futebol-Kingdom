// Elenco em campo e no banco: quem ocupa cada vaga, trocas, lesão e o técnico
// da IA. Métodos da partida.
//
// Trocar é mudar a PESSOA da vaga: o objeto Player, o id e a vaga continuam os
// mesmos (muita coisa guarda o jogador pelo id), só a identidade muda (pid,
// nome, número, atributos, aparência). O desenho refaz o boneco no evento 'sub'.
import { Math } from '../core/mat.js';
import { MATCH, BENCH } from '../config.js';
import { HL, HW } from './campo.js';
import { dropFns, fnOf } from './tactics.js';
import { FORMATIONS, formationOf } from './squad.js';
import { GROUP } from './ledger.js';
import { passadaDe } from './attributes.js';
import { estrelasDe } from './skills.js';

// Posição do elenco (docs/contrato.md) → linha do time.
const LINE = { GOL: 'GK', ZAG: 'DF', LD: 'DF', LE: 'DF', VOL: 'MF', MC: 'MF', MEI: 'MF', PD: 'FW', PE: 'FW', ATA: 'FW' };
// Função da vaga (squad.js, functionsOf) → posição do elenco; os de lado, por lado.
const POS = { GK: 'GOL', CB: 'ZAG', FB: ['LE', 'LD'], WB: ['LE', 'LD'], DM: 'VOL', CM: 'MC', AM: 'MEI', WM: ['PE', 'PD'], W: ['PE', 'PD'], ST: 'ATA' };

export const benchMethods = {
  // Minuto do relógio do jogo, com fração (0 a 90; o acréscimo para em 45 e 90). Na quadra, o de verdade.
  clock() { return this.rua ? this.time / 60 : Math.min(this.half === 1 ? 45 : 90, (this.time / this.duration) * MATCH.displayMinutes); },
  // Minuto de um lance como se fala: 1 a 90.
  minute() { return this.rua ? Math.floor(this.time / 60) + 1 : Math.min(this.half === 1 ? 45 : 90, Math.floor(this.clock()) + 1); },

  nameOf(p) { return p.name || (this.teams[p.team].names || [])[p.slot] || ''; },
  // Posição da vaga, no código do elenco (não a natural de quem está nela).
  posOf(p) {
    const T = this.teams[p.team], c = POS[fnOf(this, p)], same = p.seat === p.slot && T.formation === this.plan[p.team].formation;
    return (same && T.squad && T.squad[p.slot] && T.squad[p.slot].pos) || (Array.isArray(c) ? c[p.homeZ > 0 ? 1 : 0] : c);
  },

  // Veste a vaga com alguém do elenco (formato em docs/contrato.md).
  assume(p, who) {
    p.pid = who.id; p.name = who.name || null; p.number = who.number ?? null; p.pos = who.pos || null; p.look = who.look || null;
    if (who.attrs) p.attrs = { ...who.attrs };
    p.height = who.height || p.height; p.foot = who.foot || p.foot; p.weakFoot = who.weakFoot ?? p.weakFoot;
    p.passada = passadaDe(p);
    p.celebration = who.celebration || null; // comemoração dele (celebration.js)
    p.stars = who.stars || estrelasDe(p.attrs ? p.attrs.dribbling : 0.5);
    p.fit = Math.max(0.2, Math.min(1, who.stamina ?? 1));
  },

  // Escalação do começo: elenco da carreira, ou o sorteado na criação da partida.
  // real: time com elenco; só ele tem banco, desgaste e lesão.
  lineUp() {
    this.plan.forEach((P, i) => { Object.assign(this.teams[i], P); });
    this.real = this.teams.map((T) => !!T.squad);
    for (const p of this.players) this.sit(p, p.slot);
    dropFns(this);
    this.bench = this.teams.map((T, i) => (this.real[i] ? (T.bench || []).slice(0, BENCH.size).map((who) => ({ who, used: false })) : []));
    this.subsMade = [0, 0]; this.subQueue = []; this.subWaitT = 0; this.benchDue = false; this.hurtMin = 0; this.coachAt = [0, 0];
    for (const p of this.players) {
      const T = this.teams[p.team], who = T.squad && T.squad[p.slot];
      p.fit = 1; p.hurt = false;
      if (who) this.assume(p, who);
      p.stamina = p.fit;
    }
  },

  // ---------- mudar o time com a partida em curso ----------

  // Põe p no lugar seat da formação do time.
  sit(p, seat) {
    const slots = formationOf(this.teams[p.team].formation), s = slots[seat];
    p.seat = seat; p.homeX = s.x; p.homeZ = s.z; p.role = s.role;
    // Linha de três: os abertos do meio (lugares 5 e 8) recompõem como alas.
    p.wingBack = s.role === 'MF' && (seat === 5 || seat === 8) && slots.filter((f) => f.role === 'DF').length === 3;
    if (this.ledger) this.ledger.now[p.id].group = GROUP[s.role] ?? 2;
  },

  // Troca a formação: cada um vai para o lugar mais parecido com o que tinha
  // (os expulsos ficam com os que sobram). false: não dá.
  setFormation(team, name) {
    if (!FORMATIONS[name] || this.phase === 'fulltime') return false;
    if (this.teams[team].formation === name) return true;
    const slots = FORMATIONS[name], who = this.players.filter((p) => p.team === team && p.role !== 'GK'), seat = who.map((p) => p.seat);
    const cost = (p, s) => (p.sentOff ? (s >= 9 ? 0 : 2) : Math.hypot((slots[s].x - p.homeX) * HL, (slots[s].z - p.homeZ) * HW) + (slots[s].role === p.role ? 0 : 9));
    // Trocas de dois em dois enquanto alguma melhora o todo.
    for (let again = true, n = 0; again && n < 20; n++) {
      again = false;
      for (let a = 0; a < who.length; a++) for (let b = a + 1; b < who.length; b++) {
        if (cost(who[a], seat[b]) + cost(who[b], seat[a]) < cost(who[a], seat[a]) + cost(who[b], seat[b]) - 1e-6) { [seat[a], seat[b]] = [seat[b], seat[a]]; again = true; }
      }
    }
    this.teams[team].formation = name;
    who.forEach((p, i) => this.sit(p, seat[i]));
    dropFns(this);
    return true;
  },

  // Dois do mesmo time trocam de lugar em campo (não gasta substituição).
  swapSlots(team, a, b) {
    const p = this.vaga(team, a), q = this.vaga(team, b);
    if (!p || !q || p === q || p.role === 'GK' || q.role === 'GK' || p.sentOff || q.sentOff || this.phase === 'fulltime') return false;
    const s = p.seat;
    this.sit(p, q.seat); this.sit(q, s);
    dropFns(this);
    return true;
  },

  // Ajustes do técnico (docs/contrato.md, tactics); os que não vierem ficam como estão.
  setTactics(team, t) { this.teams[team].tactics = { mentality: 0, press: 0.5, line: 0.5, width: 0.5, ...this.teams[team].tactics, ...t }; },

  // Bola parada: a hora em que a troca pode ser feita (a comemoração não conta).
  ballStopped() { return !this.parada && (this.phase === 'kickoff' || this.phase === 'restart' || !!this.deadBall); },

  subsLeft(team) { return BENCH.subs - this.subsMade[team] - this.subQueue.filter((s) => s.team === team).length; },

  // Troca pedida: vale na hora com a bola parada; com ela rolando, espera a
  // próxima parada. bi: índice em bench. Devolve false se não pode.
  substitute(team, slot, bi) {
    const p = this.vaga(team, slot), b = this.bench[team][bi];
    if (!p || !b || b.used || p.sentOff || this.phase === 'fulltime' || this.subsLeft(team) <= 0) return false;
    if (this.subQueue.some((s) => s.team === team && (s.slot === slot || s.bi === bi))) return false;
    this.subQueue.push({ team, slot, bi });
    if (this.ballStopped()) this.makeSubs();
    return true;
  },

  // Desiste de uma troca que ainda espera a bola parar.
  cancelSub(team, slot) {
    const i = this.subQueue.findIndex((s) => s.team === team && s.slot === slot);
    if (i >= 0) this.subQueue.splice(i, 1);
    return i >= 0;
  },

  makeSubs() {
    for (const s of this.subQueue.splice(0)) {
      const p = this.vaga(s.team, s.slot), b = this.bench[s.team][s.bi];
      if (p.sentOff) continue; // expulso antes de a bola parar: a vaga acabou
      const out = { id: p.pid, name: this.nameOf(p), number: p.number };
      b.used = true; this.subsMade[s.team]++;
      this.assume(p, b.who);
      p.stamina = p.fit; p.yellow = 0; p.hurt = false;
      // Entra pela lateral, no meio do campo. Quem vai cobrar, o goleiro e a saída
      // de bola ficam no lugar: a jogada não espera a corrida.
      if (p.role !== 'GK' && this.phase !== 'kickoff' && !(this.spState && this.spState.taker === p)) {
        p.resetState();
        p.x = p.team === 0 ? -1.5 : 1.5; p.z = -(HW + 0.6); p.facing = Math.PI / 2;
        p.savePrev();
      }
      this.ledger.change(p, out.id);
      this.events.push({ type: 'sub', team: p.team, id: p.id, out, in: { id: p.pid, name: this.nameOf(p), number: p.number } });
      const u = this.hum[p.team].find((q) => this.soloPlayer(q) === p);
      if (u) this.leaveLock('sub', u);
    }
  },

  // Bola rolando há muito tempo com troca na fila: também vale com ela na mão de
  // um goleiro e, passado mais tempo, com o lance longe de quem sai (a bola para
  // pouco neste jogo, e um pedido chegava a esperar 30 minutos do relógio).
  benchWait(dt) {
    if (!this.subQueue.length) { this.subWaitT = 0; return; }
    this.subWaitT += dt;
    const o = this.owner, b = this.ball, held = this.subWaitT > BENCH.wait && o && o.role === 'GK' && !this.deadBall && !(o.gkCatchFly > 0);
    const far = ({ team, slot }) => { const p = this.vaga(team, slot); return p !== o && p !== this.passTarget && Math.hypot(p.x - b.x, p.z - b.z) > BENCH.far; };
    if (held || (this.subWaitT > BENCH.waitMax && this.subQueue.every(far))) this.makeSubs();
  },

  // Uma vez por parada (match.js, fases kickoff e restart).
  benchStop() {
    this.benchDue = false;
    for (const T of [0, 1]) if (!this.mando[T]) this.coach(T);
    if (this.subQueue.length) this.makeSubs();
  },

  // Técnico da IA: tira o mais desgastado, machucado, pendurado ou apagado, e
  // abre o time quando perde no fim. No máximo BENCH.perStop por parada.
  coach(T) {
    const min = this.clock();
    for (let n = 0; n < BENCH.perStop && this.subsLeft(T) > 0; n++) {
      let best = null, bw = 1; // 1 = precisa trocar
      for (const p of this.players) {
        if (p.team !== T || p.sentOff || this.subQueue.some((s) => s.team === T && s.slot === p.slot)) continue;
        if (!p.hurt && min < this.coachAt[T]) continue;
        const w = this.subNeed(p, min);
        if (w < bw) continue;
        const bi = this.benchFor(p);
        if (bi >= 0) { bw = w; best = { slot: p.slot, bi }; }
      }
      if (!best) break;
      this.subQueue.push({ team: T, ...best });
    }
    if (this.subQueue.some((s) => s.team === T)) this.coachAt[T] = min + BENCH.gap;
  },

  // Quanto a vaga pede troca. Cedo só por lesão; do minuto BENCH.from em diante o
  // cansaço pesa cada vez mais. Quem acabou de entrar está inteiro e não pede.
  subNeed(p, min) {
    if (p.hurt) return 5;
    if (p.role === 'GK' || min < BENCH.from || (p.hum && p.hum.lock && p.hum.lock.stay)) return 0;
    const late = (min - BENCH.from) / (90 - BENCH.from); // 0 a 1
    let w = (BENCH.tired - p.fit) * 5 + 0.5 * late;
    if (p.yellow && p.role !== 'FW') w += 0.35;
    w += Math.max(-0.6, (6.2 - this.ledger.rating(p)) * 0.45);
    if (this.score[p.team] < this.score[1 - p.team] && p.role === 'DF') w -= 0.25;
    // O jogador da carreira só sai se estiver mesmo mal ou no limite.
    if (p.hum && p.hum.lock) w -= BENCH.lockGrace;
    return w;
  },

  // Reserva para a vaga (índice, ou -1): a mesma posição, senão a mesma linha.
  // Perdendo no fim, um atacante serve para o meio; ganhando, um defensor.
  benchFor(p) {
    const pos = this.posOf(p), line = LINE[pos] || p.role;
    const diff = this.score[p.team] - this.score[1 - p.team], late = this.clock() > 68;
    let best = -1, bs = 0;
    this.bench[p.team].forEach((b, i) => {
      if (b.used || this.subQueue.some((s) => s.team === p.team && s.bi === i)) return;
      const l = LINE[b.who.pos] || 'MF';
      if ((l === 'GK') !== (p.role === 'GK')) return;
      let s = b.who.pos === pos ? 3 : l === line ? 2 : 0;
      if (late && line === 'MF' && l === (diff < 0 ? 'FW' : diff > 0 ? 'DF' : '')) s = Math.max(s, 2.2);
      if (!s && p.hurt) s = 0.5; // machucado sai mesmo sem reserva da posição
      if (!s) return;
      const a = b.who.attrs || {}, k = line === 'FW' ? 'shooting' : line === 'DF' ? 'tackling' : 'passing';
      s += (a[k] ?? 0.5) * 0.8 + (b.who.stamina ?? 1) * 0.4;
      if (s > bs) { bs = s; best = i; }
    });
    return best;
  },

  // ---------- desgaste e lesão (só com elenco da carreira) ----------

  // Teto do fôlego: cai com o que ele corre e só volta um pouco no intervalo. O
  // fôlego do pique (stamina) sobe e desce debaixo desse teto.
  tire(p, dt) {
    if (!this.real[p.team]) return;
    p.fit = Math.max(0.2, p.fit - (p.speed / BENCH.paceRef) * (dt / this.duration) * BENCH.wear * this.nota(p, 'cansa'));
    if (p.stamina > p.fit) p.stamina = p.fit;
  },

  // Desgaste de quem já jogou a fração f da partida antes de ela ser mostrada.
  wearFrom(p, f) {
    if (!this.real[p.team]) return;
    p.fit = Math.max(0.2, p.fit - f * BENCH.wear * this.nota(p, 'cansa')); p.stamina = p.fit;
  },

  restFit(p) { return this.real[p.team] ? Math.min(1, p.fit + BENCH.halfRest) : 1; },

  injure(p) {
    if (p.hurt || p.sentOff || p.role === 'GK' || !this.real[p.team]) return;
    p.hurt = true;
    p.fit = Math.max(0.2, p.fit * BENCH.hurtFit); p.stamina = Math.min(p.stamina, p.fit);
    this.events.push({ type: 'injury', team: p.team, id: p.id });
  },

  // Dor muscular: um sorteio por minuto do relógio; cansado sente mais.
  strain() {
    const min = Math.floor(this.clock());
    if (min <= this.hurtMin) return;
    this.hurtMin = min;
    if (this.rua || (!this.real[0] && !this.real[1])) return;
    const p = this.players[Math.floor(this.rng() * this.players.length)];
    if (this.rng() < BENCH.hurtStrain * (1.6 - p.fit)) this.injure(p);
  },
};

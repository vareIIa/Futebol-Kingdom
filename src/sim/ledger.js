// Súmula da partida: o que cada jogador fez, a nota de cada um e a lista de
// lances. É a única conta do jogo: a tela de estatísticas, a nota ao vivo e o
// relatório da carreira leem daqui, então nunca discordam entre si.
//
// Só observa (não sorteia nem muda a simulação). A partida chama tick() no fim
// de cada passo; os nomes dos lances são os eventos que a simulação já emite.
import { Math } from '../core/mat.js';
import { RATING as RT } from '../config.js';

// Grupo da função para o peso de cada lance na nota: goleiro, defesa, meio, ataque.
export const GROUP = { GK: 0, DF: 1, MF: 2, FW: 3 };
const ON = ['shots', 'onTarget', 'passes', 'passesOk', 'keyPasses', 'tackles', 'interceptions', 'dribbles', 'saves', 'goals', 'assists'];

// Na quadra: o peso de um lance comum e o de um raro (gol), pelo que o jogo deve durar. O jogo da
// carreira que sai na conta usa o mesmo (career/quadra.js).
export function pesosDaQuadra({ ritmo, lados }, gols, tempo) {
  const T = gols ? Math.min(tempo, gols * ritmo * 1.6) : tempo;
  return [RT.quadra.lance * lados / T, Math.min(1, RT.quadra.gol / (T / ritmo / 2))];
}

export class Ledger {
  constructor(m) {
    this.m = m;
    this.people = [[], []];                       // todos que jogaram, na ordem em que entraram
    this.now = m.players.map((p) => this.open(p)); // ficha de quem está em cada vaga
    this.events = [];
    this.poss = [0, 0];      // passos de jogo com a bola
    this.pass = null;        // passe em viagem: { p, team }
    this.fed = null;         // último passe certo: { from, to, t } (passe para finalização, assistência)
    this.shot = null;        // finalização em aberto: { p, team, t, by }
    this.kickSeq = m.kickSeq || 0;
    this.owner = null;
    this.duelKey = ''; this.duelT = -9;
    // Peso dos lances comuns e dos raros (gols) nesta partida.
    this.v = RT.ref / m.duration; this.raro = Math.pow(this.v, RT.rareK);
    if (m.rua) [this.v, this.raro] = pesosDaQuadra(m.campo, m.regra.gols, m.duration);
  }

  open(p) {
    const r = {
      id: p.pid, slot: p.slot, team: p.team, group: GROUP[p.role] ?? 2, gk: p.role === 'GK', in: this.m.clock(), out: null,
      score: RT.base, last: null, times: {}, goals: 0, assists: 0, shots: 0, onTarget: 0, passes: 0, passesOk: 0, keyPasses: 0,
      tackles: 0, interceptions: 0, dribbles: 0, fouls: 0, yellow: 0, red: 0, saves: 0, conceded: 0, distance: 0, touches: 0,
    };
    this.people[p.team].push(r);
    return r;
  }

  // Troca: fecha a ficha de quem saiu e abre a de quem entrou (p já é o novo).
  change(p, outId) {
    this.now[p.id].out = this.m.clock();
    this.now[p.id] = this.open(p);
    this.log('sub', p.team, outId, { inId: p.pid });
  }

  // Na quadra vai também o segundo do lance (s), porque o minuto diz pouco num jogo de três.
  log(type, team, id, more = {}) { this.events.push({ min: this.m.minute(), ...(this.m.rua ? { s: this.m.time } : null), type, team, id, ...more }); }

  // Soma (ou tira) na nota pelo lance, com o peso da função. text: o motivo, para a tela.
  rate(p, kind, k = 1) {
    if (!p) return;
    const r = this.now[p.id], w = RT[kind];
    const v = RT.fixed.includes(kind) ? 1 : RT.rare.includes(kind) ? this.raro : p.hum && p.hum.lock ? this.v * RT.solo : this.v;
    let d = (Array.isArray(w) ? w[r.group] : w) * k * v;
    // Repetir o mesmo lance vale cada vez menos (vinte desarmes não fazem um dez).
    if (d > 0 && RT.fade[kind]) { const n = r.times[kind] = (r.times[kind] || 0) + 1, f = RT.fade[kind] / v; d *= f / (f + n - 1); }
    r.score += d;
    if (kind !== 'pass' && Math.abs(d) >= 0.05) r.last = { kind, delta: d, t: this.m.time };
  }

  // Nota de 3 a 10. Acima de 8 cada lance vale menos: nota 9 e 10 são raras.
  ratingOf(r) {
    const s = r.score > RT.soft ? RT.soft + (r.score - RT.soft) * RT.softK : r.score;
    return Math.round(Math.max(3, Math.min(10, s)) * 10) / 10;
  }
  rating(p) { return this.ratingOf(this.now[p.id]); }

  minutesOf(r) { return Math.round((r.out ?? this.m.clock()) - r.in); }

  // ---------- a cada passo ----------

  // from: primeiro evento deste passo em m.events.
  tick(dt, from) {
    const m = this.m;
    if (m.phase === 'play' && !m.saida) {
      const t = m.possessionTeam();
      if (t >= 0) this.poss[t]++;
      for (const p of m.players) if (!p.sentOff) this.now[p.id].distance += p.speed * dt;
    }
    const evs = m.events;
    // O chute e o cabeceio a gol não são passe: o contato precisa saber antes.
    let shooter = null;
    for (let i = from; i < evs.length; i++) if (evs[i].type === 'shot') shooter = m.players[evs[i].id];
    if ((m.kickSeq || 0) !== this.kickSeq) {
      this.kickSeq = m.kickSeq || 0;
      this.onKick(m.lastTouch, shooter);
    }
    // Lances antes da posse: com a bola fora, quem vai cobrar já é o dono dela
    // no mesmo passo, e o passe que saiu não pode contar como recebido por ele.
    for (let i = from; i < evs.length; i++) this.onEvent(evs[i]);
    if (m.owner !== this.owner) this.onOwner(m.owner);
    this.owner = m.owner;
  }

  // A bola saiu do pé (ou da cabeça, ou das mãos) de p.
  onKick(p, shooter) {
    if (!p) return;
    this.now[p.id].touches++;
    if (this.pass && this.pass.p !== p) this.endPass(p); // de primeira: o passe anterior chegou (ou foi cortado)
    this.pass = null;
    if (shooter) {
      const r = this.now[shooter.id], f = this.fed;
      r.shots++;
      const by = f && f.to === shooter && this.m.time - f.t < RT.keyTime ? f.from : null;
      if (by) { this.now[by.id].keyPasses++; this.rate(by, 'keyPass'); }
      this.shot = { p: shooter, r, team: shooter.team, t: this.m.time, by, byR: by ? this.now[by.id] : null, on: false };
      this.rate(shooter, 'shot');
      return;
    }
    // Chutão para afastar (cabeça ou voleio sem alvo) não é passe.
    if (this.m.lastHow !== 'foot' && this.m.lastHow !== 'throw' && !this.m.passTarget) return;
    this.now[p.id].passes++;
    this.pass = { p, r: this.now[p.id], team: p.team };
  }

  // Alguém ficou com a bola.
  onOwner(p) {
    if (!p) return;
    this.now[p.id].touches++;
    if (this.pass && this.pass.p !== p) this.endPass(p);
    this.pass = null;
    if (this.fed && this.fed.to !== p) this.fed = null;
    // Chute fraco que o goleiro só recolhe: a simulação não anuncia, mas foi no gol.
    if (this.shot && p.role === 'GK') this.saved(p, 0.4);
    this.shot = null;
  }

  // Defesa: vale para quem chutou (no gol) e para o goleiro, uma vez por finalização.
  saved(p, k = 1) {
    const s = this.shot;
    if (!s || s.on || s.team === p.team) return; // cruzamento agarrado não é defesa
    s.on = true; s.r.onTarget++; this.rate(s.p, 'onTarget');
    this.now[p.id].saves++; this.rate(p, 'save', k);
  }

  // Fim do passe em viagem: q tocou nele.
  endPass(q) {
    const { p, r, team } = this.pass;
    if (q.team === team) {
      r.passesOk++;
      this.fed = { from: p, to: q, t: this.m.time };
      if (this.now[p.id] === r) this.rate(p, 'pass');
    } else {
      if (this.now[p.id] === r) this.rate(p, 'passLost');
      if (q.role !== 'GK') { this.now[q.id].interceptions++; this.rate(q, 'interception'); }
    }
    this.pass = null;
  }

  onEvent(e) {
    const m = this.m, p = e.id >= 0 ? m.players[e.id] : null;
    switch (e.type) {
      case 'save': return this.saved(p);
      case 'punch': if (this.pass) { this.rate(this.pass.p, 'passLost'); this.pass = null; } return;
      case 'goal': return this.onGoal(e);
      case 'tackle': {
        if (!p) return;
        this.now[p.id].tackles++; this.rate(p, 'tackle');
        if (this.owner && this.owner.team !== p.team) this.rate(this.owner, 'lost');
        return;
      }
      case 'beaten': case 'fooled': {
        // Marcador que ficou para trás: um drible, mesmo que o motor avise duas vezes.
        const by = e.type === 'fooled' ? m.players[e.by] : m.owner || this.owner;
        if (!by || by.team === p.team || by.role === 'GK') return;
        const key = `${by.id}-${p.id}`;
        if (key === this.duelKey && m.time - this.duelT < 1.5) return;
        this.duelKey = key; this.duelT = m.time;
        this.now[by.id].dribbles++; this.rate(by, 'dribble'); this.rate(p, 'beaten');
        return;
      }
      case 'foul': this.now[p.id].fouls++; this.rate(p, 'foul'); return;
      case 'card':
        if (e.color === 'yellow') { this.now[p.id].yellow++; this.rate(p, 'yellow'); this.log('yellow', e.team, p.pid); }
        else {
          if (e.second) this.now[p.id].yellow++;
          const r = this.now[p.id];
          r.red = 1; r.out = m.clock(); this.rate(p, 'red'); this.log('red', e.team, p.pid);
        }
        return;
      case 'injury': this.log('injury', e.team, p.pid); return;
      case 'ask': if (!e.ok && e.bad) this.rate(p, 'badAsk'); return;
      case 'out':
        if (this.pass && this.now[this.pass.p.id] === this.pass.r) this.rate(this.pass.p, 'passLost');
        this.pass = null; this.fed = null; this.shot = null;
        return;
      case 'fulltime': return this.close();
      default:
    }
  }

  onGoal(e) {
    const m = this.m, p = e.scorer >= 0 ? m.players[e.scorer] : null, s = this.shot;
    for (const q of m.players) {
      if (q.team === e.team || q.sentOff) continue;
      this.now[q.id].conceded++; this.rate(q, 'conceded');
    }
    if (p && !e.own) {
      const r = this.now[p.id];
      r.goals++; this.rate(p, 'goal');
      // Gol sem finalização registrada (rebatida que entrou): conta como uma.
      if (!s || s.p !== p) { r.shots++; r.onTarget++; } else if (!s.on) { r.onTarget++; }
      const by = s && s.p === p ? s.by : this.fed && this.fed.to === p ? this.fed.from : null;
      if (by) { this.now[by.id].assists++; this.rate(by, 'assist'); }
      this.log('goal', e.team, p.pid, { assist: by ? by.pid : null, ...(e.vale > 1 ? { vale: e.vale } : null) });
    } else {
      if (p) this.rate(p, 'ownGoal');
      this.log('own', e.team, p ? p.pid : null, e.vale > 1 ? { vale: e.vale } : {});
    }
    this.pass = null; this.fed = null; this.shot = null;
  }

  // Apito final: jogo sem sofrer gol e resultado entram na nota de quem jogou meia partida (na
  // quadra não há troca: todos).
  close() {
    const m = this.m;
    for (const T of [0, 1]) {
      const diff = Math.sign(m.score[T] - m.score[1 - T]);
      for (const r of this.people[T]) {
        if (!m.rua && this.minutesOf(r) < 45) continue;
        if (!r.conceded) r.score += RT.cleanSheet[r.group];
        r.score += diff > 0 ? RT.win : diff < 0 ? RT.loss : 0;
      }
    }
  }

  // ---------- leitura ----------

  total(team, key) { let n = 0; for (const r of this.people[team]) n += r[key]; return n; }

  sheet(team) {
    return this.people[team].map((r) => {
      const o = { id: r.id, slot: r.slot, minutes: this.minutesOf(r), rating: this.ratingOf(r) };
      for (const k of ON) o[k] = r[k];
      return Object.assign(o, { fouls: r.fouls, yellow: r.yellow, red: r.red, conceded: r.conceded, distance: Math.round(r.distance) });
    });
  }
}

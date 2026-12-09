// Estatísticas da partida para as telas de intervalo e fim de jogo.
// Tudo é contado na apresentação, a partir dos eventos e do Watch: a simulação
// não precisa saber que existem estatísticas.

export class Stats {
  constructor() { this.reset(); }

  reset() {
    this.poss = [0, 0];       // ticks com a posse
    this.shots = [0, 0];
    this.onTarget = [0, 0];   // defesas do goleiro adversário + gols
    this.passes = [0, 0];     // tentados
    this.passOk = [0, 0];     // recebidos por um companheiro
    this.tackles = [0, 0];
    this.pending = null;      // passe em viagem: { team, from }
  }

  // Chamado a cada tick de jogo jogado.
  tick(match, derived) {
    if (match.phase === 'play') {
      const t = match.possessionTeam();
      if (t === 0 || t === 1) this.poss[t]++;
    }
    for (const d of derived) {
      if (d.type === 'kick' && d.kind !== 'shot') {
        this.passes[d.team]++;
        this.pending = { team: d.team, from: d.p };
      } else if (d.type === 'kick') {
        this.pending = null;
      } else if (d.type === 'owner' && d.p && this.pending) {
        if (d.p.team === this.pending.team && d.p !== this.pending.from) this.passOk[d.p.team]++;
        this.pending = null;
      }
    }
  }

  onEvent(e) {
    if (e.type === 'shot') this.shots[e.team]++;
    else if (e.type === 'save') this.onTarget[1 - e.team]++;
    else if (e.type === 'goal') this.onTarget[e.team]++;
    else if (e.type === 'tackle') this.tackles[e.team]++;
    else if (e.type === 'out') this.pending = null; // bola parada: passe não chegou
  }

  summary() {
    const tot = this.poss[0] + this.poss[1];
    const p0 = tot ? Math.round((this.poss[0] / tot) * 100) : 50;
    const pct = (t) => (this.passes[t] ? Math.round((this.passOk[t] / this.passes[t]) * 100) : 0);
    return [
      ['Posse de bola', `${p0}%`, `${100 - p0}%`],
      ['Finalizações', this.shots[0], this.shots[1]],
      ['No gol', this.onTarget[0], this.onTarget[1]],
      ['Passes certos', `${this.passOk[0]}/${this.passes[0]} (${pct(0)}%)`, `${this.passOk[1]}/${this.passes[1]} (${pct(1)}%)`],
      ['Desarmes', this.tackles[0], this.tackles[1]],
    ];
  }
}

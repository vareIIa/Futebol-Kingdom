// Estatísticas da partida para as telas de intervalo e fim de jogo: só monta as
// linhas. A conta é a súmula da simulação (sim/ledger.js), a mesma do relatório.
export class Stats {
  constructor() { this.ledger = null; }

  bind(match) { this.ledger = match.ledger; }

  summary() {
    const L = this.ledger, n = (k) => [L.total(0, k), L.total(1, k)];
    const tot = L.poss[0] + L.poss[1], p0 = tot ? Math.round((L.poss[0] / tot) * 100) : 50;
    const ok = n('passesOk'), all = n('passes');
    const pass = (t) => `${ok[t]}/${all[t]} (${all[t] ? Math.round((ok[t] / all[t]) * 100) : 0}%)`;
    return [
      ['Posse de bola', `${p0}%`, `${100 - p0}%`],
      ['Finalizações', ...n('shots')],
      ['No gol', ...n('onTarget')],
      ['Passes certos', pass(0), pass(1)],
      ['Desarmes', ...n('tackles')],
      ['Faltas', ...n('fouls')],
    ];
  }
}

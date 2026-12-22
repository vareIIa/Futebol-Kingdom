// A copa em chave. As fases são sorteadas uma a uma, então a ordem dos jogos se
// arruma de trás para a frente: cada confronto fica na altura de quem ele revelou.
import { crest, esc, nav } from '../../../kit.js';
import { teamOf } from '../pecas.js';

const TIES = [4, 8, 4, 2, 1]; // jogos de cada fase

// Altura de cada confronto (0 a 1), por fase, sem dois na mesma linha.
export function layout(stages) {
  const at = stages.map((s, k) => s.games.map((_, i) => (i + 0.5) / TIES[k]));
  const order = stages.map((s) => s.games.slice());
  let last = stages.length - 1;
  while (last > 0 && !stages[last].games.length) last--;
  at[last] = order[last].map((_, i) => (i + 0.5) / order[last].length);
  for (let k = last - 1; k >= 0; k--) {
    const next = order[k + 1], goal = (g) => {
      const w = g.winner, j = w ? next.findIndex((n) => n.home.id === w || n.away.id === w) : -1;
      return j < 0 ? 2 : at[k + 1][j] + (next[j].away.id === w ? 0.001 : -0.001);
    };
    order[k].sort((a, b) => goal(a) - goal(b));
    const n = order[k].length, gap = 1 / Math.max(8, TIES[k]);
    // Perto do confronto seguinte, mas sem encostar no vizinho nem sair da folha.
    if (k === 0) {
      let y = -1;
      at[k] = order[k].map((g) => (y = Math.max(y + gap, Math.min(goal(g), 1 - gap / 2))));
      for (let i = n - 1, top = 1 - gap / 2; i >= 0; i--, top -= gap) at[k][i] = Math.min(at[k][i], top);
    } else at[k] = order[k].map((_, i) => (i + 0.5) / n);
  }
  return stages.map((s, k) => ({ ...s, ties: order[k].map((g, i) => ({ g, y: at[k][i] })), blank: order[k].length ? 0 : TIES[k] }));
}

const side = (g, i, me) => {
  const s = i ? g.away : g.home, out = g.winner && g.winner !== s.id;
  return `<span class="chave-lado${out ? ' fora' : ''}${s.id === me ? ' meu' : ''}">${crest(teamOf(s.id), 26)}<span>${esc(s.name)}</span><b class="num">${g.played ? g.score[i] : ''}${g.pens ? `<small>(${g.pens[i]})</small>` : ''}</b></span>`;
};

export function bracket(run, p) {
  const C = run.K.cup(run.c), L = layout(C.stages), n = L.length, me = run.c.clubId;
  // Linhas de quem passou: do confronto até o seguinte.
  const wires = L.slice(0, -1).flatMap((s, k) => s.ties.map(({ g, y }) => {
    const to = g.winner && L[k + 1].ties.find((t) => t.g.home.id === g.winner || t.g.away.id === g.winner);
    return to ? `<path class="${g.winner === me ? 'meu' : ''}" d="M${k + 0.85} ${y}C${k + 0.97} ${y} ${k + 0.93} ${to.y} ${k + 1.05} ${to.y}"/>` : '';
  })).join('');
  const champ = C.champion && teamOf(C.champion);
  const cols = L.map((s, k) => `<div class="chave-fase"><h3><b>${esc(s.label)}</b><span class="num">${esc(s.date.short)}</span></h3><div class="chave-jogos">
      ${s.ties.map(({ g, y }) => `<button type="button" class="chave-jogo${g.mine != null ? ' meu' : ''}${g.played ? '' : ' aberto'}" style="top:${(y * 100).toFixed(2)}%"${nav({ id: `chave:${g.id}`, act: 'game', ok: g.played ? 'Ver a súmula' : 'Ver o clube', data: { game: g.id } })}>${side(g, 0, me)}${side(g, 1, me)}</button>`).join('')}
      ${Array.from({ length: s.blank }, (_, i) => `<span class="chave-jogo vago" style="top:${(((i + 0.5) / s.blank) * 100).toFixed(2)}%"><span></span><span></span></span>`).join('')}
      ${k === n - 1 && champ ? `<p class="chave-campeao">${crest(champ, 120)}<b>${esc(champ.name)}</b><span>Campeão</span></p>` : ''}</div></div>`).join('');
  return `<section class="tela tela-chave"><div class="folha papel"><!--abas-->
    <div class="chave" data-group="chave" data-geo><svg viewBox="0 0 ${n} 1" preserveAspectRatio="none" aria-hidden="true">${wires}</svg>${cols}</div></div></section>`;
}

// O calendário do ano como a folhinha da parede: sete meses em colunas e, à esquerda,
// a folha do dia em foco, em número grande.
import { crest, esc, nav } from '../../../kit.js';
import { teamOf } from '../pecas.js';
import { repaint, startAt, mark, resultOf, scoreText, letters, MONTHS } from './comum.js';
import { openGame } from './tabela.js';

// O dia que representa a semana: o do jogo de fim de semana ou o domingo.
function sundayOf(w) {
  const g = w.games[w.games.length - 1];
  if (g) return g.date;
  const d = new Date(Date.UTC(w.start.y, w.start.m - 1, w.start.d + 6));
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), weekday: 'domingo' };
}

export function registerCalendario(flow, app, run) {
  const { K } = run;
  const clubOf = (p) => p.id || run.c.clubId;
  const weekOf = (p) => p.weeks.find((w) => w.week === p.week) || p.weeks[0];

  const rival = (g, id) => (g.home.id === id || (g.mine === 0 && g.comp.id === 'NAT') ? { ...g.away, where: g.neutral ? 'campo neutro' : 'em casa' } : { ...g.home, where: g.neutral ? 'campo neutro' : 'fora' });

  function leaf(p) {
    const w = weekOf(p), id = clubOf(p), d = sundayOf(w), games = w.games;
    const notes = [w.current && 'Você está aqui', w.window && 'Janela de transferências aberta', w.national && 'Data da seleção'].filter(Boolean);
    return `<div class="folhinha papel"><header><b>${esc(MONTHS[d.m - 1])}</b><span class="num">${d.y}</span></header>
      <strong class="num">${d.d}</strong><p class="folhinha-dia">${esc(d.weekday)}</p>
      <div class="folhinha-jogos">${games.map((g) => {
        const r = rival(g, id);
        return `<div>${crest(teamOf(r.id), 64)}<p><b>${esc(r.name)}</b><span>${esc(g.comp.short)}, ${esc(g.stage.toLocaleLowerCase('pt-BR'))}, ${r.where}</span></p>${g.played ? `<em class="num">${scoreText(g)}</em>${mark(resultOf(g, id))}` : `<em class="num">${esc(g.kick)}</em>`}</div>`;
      }).join('') || `<p class="folhinha-folga">Sem jogo. ${esc(w.label)}.</p>`}</div>
      ${notes.length ? `<footer>${notes.map(esc).join(' · ')}</footer>` : ''}</div>`;
  }

  const cell = (w, id) => `<button type="button" class="cal-semana${w.past ? ' passou' : ''}${w.current ? ' agora' : ''}${w.window ? ' janela' : ''}"${nav({ id: `sem:${w.week}`, act: 'open', off: null, ok: w.games.length ? (w.games[w.games.length - 1].played ? 'Ver a súmula' : 'Ver o adversário') : 'Escolher', first: w.current, data: { week: w.week } })}>
      <span class="cal-dia num">${sundayOf(w).d}</span>${w.games.length ? w.games.map((g) => {
        const r = rival(g, id);
        return `<span class="cal-jogo">${crest(teamOf(r.id), w.games.length > 1 ? 34 : 46)}<span>${g.played ? `<b class="num">${g.score[0]}×${g.score[1]}</b>${mark(resultOf(g, id))}` : `<b>${r.where === 'em casa' ? 'casa' : r.where === 'fora' ? 'fora' : 'neutro'}</b>`}${g.comp.id === 'CUP' ? '<i>copa</i>' : g.comp.id === 'FRI' ? '<i>amistoso</i>' : g.comp.id === 'NAT' ? '<i>seleção</i>' : ''}</span></span>`;
      }).join('') : `<span class="cal-nada">${w.national ? 'seleção' : w.week <= 1 ? 'treinos' : 'sem jogo'}</span>`}</button>`;

  run.screen('car-calendario', {
    enter: (p) => { p.weeks = K.calendar(run.c, clubOf(p)); p.week = p.week || run.c.week || 1; },
    render: (p) => {
      const id = clubOf(p), months = [];
      for (const w of p.weeks) { const m = sundayOf(w).m; let col = months.find((x) => x.m === m); if (!col) months.push((col = { m, list: [] })); col.list.push(w); }
      return `<section class="tela tela-folha tela-calendario"><div class="lambe">${leaf(p)}<div class="calendario-clube">${letters([teamOf(id).name], 4, 4.6)}</div></div>
        <div class="folha papel"><h3 class="secao">Temporada ${p.weeks[0].start.y}<span class="cal-janela">janela de transferências</span></h3>
        <div class="meses" data-group="meses" data-geo style="--n:${months.length}">${months.map((x) => `<div class="mes"><h4>${esc(MONTHS[x.m - 1])}</h4>${x.list.map((w) => cell(w, id)).join('')}</div>`).join('')}</div></div></section>`;
    },
    mount: (p) => startAt(flow, p, `sem:${p.week}`),
    focus: (id, p) => { const w = Number(id.split(':')[1]); if (w && w !== p.week) { p.week = w; repaint(flow, '.lambe', `${leaf(p)}<div class="calendario-clube">${letters([teamOf(clubOf(p)).name], 4, 4.6)}</div>`); } },
    act: { open: (el, p) => { const g = weekOf(p).games.slice(-1)[0]; if (g) openGame(flow, g, clubOf(p)); } },
    theme: (p) => teamOf(clubOf(p)) || run.team,
  });
}

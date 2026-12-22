// Abas Campeonato e Notícias: o resumo, com porta para as consultas completas.
import { esc, nav, button, crest, photo } from '../../../kit.js';
import { me, teamOf, gameLine, narrow } from '../pecas.js';
import { lastFive } from '../consultas/comum.js';

export const leagueTab = ({ flow, run, K }) => {
  // A rodada que interessa: a próxima da liga ou, se o ano acabou, a última.
  function round() {
    const c = run.c, div = c.clubs[c.clubId].div;
    for (let r = 1; r <= 18; r++) { const g = K.roundGames(c, div, r); if (g.some((x) => !x.played)) return { r, games: g }; }
    return { r: 18, games: K.roundGames(c, div, 18) };
  }
  const row = (t) => `<button type="button" class="liga-linha${t.mine ? ' meu' : ''}"${nav({ id: `liga:${t.id}`, act: 'club', ok: 'Ver o clube', first: t.mine, data: { id: t.id } })}>
    <b class="num">${t.pos}</b>${crest(teamOf(t.id), 30)}<span>${esc(t.name)}</span>${lastFive(t.last)}<i class="num">${t.p}</i><i class="num">${t.gd > 0 ? '+' : ''}${t.gd}</i><b class="num">${t.pts}</b></button>`;
  return {
    html: () => {
      const c = run.c, T = K.table(c, c.clubs[c.clubId].div), cup = K.cup(c), R = round();
      const cupText = cup.champion ? `Copa: ${teamOf(cup.champion).name} levou.` : cup.mine && cup.mine.alive ? 'Seu clube segue vivo na copa.' : 'Seu clube já caiu na copa.';
      return `<div class="liga-folha papel"><section><header class="liga-cab"><h2 class="secao">${esc(T.name)}</h2><span>últimos cinco</span><i>J</i><i>SG</i><i>Pts</i></header>
          <div data-group="liga">${T.rows.map(row).join('')}</div>
          <p class="legenda">${T.promoted ? 'Os dois primeiros sobem de divisão.' : 'O primeiro é campeão. Os dois últimos caem.'}</p></section>
        <section class="liga-lado"><h3 class="secao">${R.r}ª rodada</h3><div class="liga-rodada">${R.games.map((g) => gameLine(g, { date: false })).join('')}</div><p class="aparte">${esc(cupText)}</p>
          <div class="liga-portas" data-group="portas" data-geo>${button({ id: 'cal', act: 'open', label: 'Calendário', data: { to: 'car-calendario' }, ok: 'Abrir' })}${button({ id: 'gols', act: 'open', label: 'Artilharia', data: { to: 'car-tabela', tab: 'gols' }, ok: 'Abrir' })}${button({ id: 'copa', act: 'open', label: 'Copa', data: { to: 'car-tabela', tab: 'CUP' }, ok: 'Abrir' })}${button({ id: 'hist', act: 'open', label: 'Outros anos', data: { to: 'car-historico' }, off: c.history.length ? null : 'O primeiro ano ainda não acabou.', ok: 'Abrir' })}</div></section></div>`;
    },
    act: {
      club: (el) => flow.go('car-clube', { id: el.dataset.id }),
      open: (el) => flow.go(el.dataset.to, el.dataset.tab ? { tab: el.dataset.tab } : {}),
    },
    scene: () => null,
  };
};

export const newsTab = ({ flow, run, K }) => ({
  html: () => {
    const [top, ...rest] = K.news(run.c, 7);
    if (!top) return '<div class="primeira papel"><p class="aparte">A primeira edição sai na semana que vem.</p></div>';
    const p = top.player && run.c.players[top.player], club = teamOf((p && p.club) || (top.clubs && top.clubs[0]) || run.c.clubId);
    const face = p ? photo({ look: p.look, kit: club.kit, number: p.num, gk: p.pos === 'GOL' }, { w: 15 }) : crest(club, 210);
    const note = (n, i) => `<button type="button" class="primeira-nota"${nav({ id: `nota:${i + 1}`, act: 'read', ok: 'Ler', data: { at: i + 1 } })}><small class="num">${esc(n.date)}</small><b>${esc(n.title)}</b><span>${esc(n.text)}</span></button>`;
    return `<div class="primeira papel"><header><b>O Alambrado</b><span>${esc(K.hub(run.c).date.label)} de ${run.c.year}</span></header>
      <button type="button" class="primeira-capa"${nav({ id: 'nota:0', act: 'read', ok: 'Abrir o jornal', first: true, data: { at: 0 } })}><span class="primeira-foto">${face}</span><span><b>${esc(top.title)}</b><span>${esc(top.text)}</span></span></button>
      <div class="primeira-notas" data-group="notas" data-geo>${rest.map(note).join('')}</div></div>`;
  },
  act: { read: (el) => flow.go('car-noticias', { at: Number(el.dataset.at) }) },
  scene: () => (narrow() ? null : { models: [me(run, { pose: 'bracos_cruzados' })], view: 'corpo', side: -0.36, cut: false }),
});

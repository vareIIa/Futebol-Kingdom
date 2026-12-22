// O livro de atas: um ano por folha, com campeões, prêmios, tabelas e o que coube ao
// usuário em cada temporada.
import { crest, esc, nav } from '../../../kit.js';
import { teamOf, the } from '../pecas.js';
import { letters, repaint, startAt, plural, dec } from './comum.js';

export function registerHistorico(flow, app, run) {
  const { K } = run;
  const mineIn = (year) => {
    const c = run.c;
    if (c.boss) { const l = c.boss.past.filter((x) => x.year === year); return l.map((x) => `${x.clubName}: ${x.pos ? `${x.pos}º lugar na ${K.COMPS[`D${x.div}`].name}` : 'sem jogos'}${x.fired ? ', demitido' : ''}${x.titles.length ? `. ${x.titles.map((t) => K.COMPS[t].trophy).join(', ')}` : ''}.`); }
    if (c.me) { const l = c.me.past.filter((x) => x.year === year); return l.map((x) => `${x.clubName}: ${plural(x.apps, 'jogo', 'jogos')}, ${plural(x.goals, 'gol', 'gols')}, ${plural(x.assists, 'passe', 'passes')} para gol, média ${dec(x.avg, 2)}.`); }
    return [];
  };
  const sheet = (h) => {
    const cup = [['Campeão da Liga Pindorama', h.champion, `${h.champion.pts} pontos`], ['Campeão da Copa Bola de Meia', h.cup, `final contra ${h.cup.final}`], ['Campeão da Liga do Acesso', h.second, '']];
    const prize = (d) => [['Craque', d.best, (x) => `nota ${dec(x.value, 2)}`], ['Artilheiro', d.scorer, (x) => plural(x.value, 'gol', 'gols')], ['Revelação', d.rookie, () => '']].map(([n, x, f]) => (x ? `<li><span>${n}</span><b>${esc(x.name)}</b><i>${esc(teamOf(x.club) ? teamOf(x.club).short : '')}${f(x) ? `, ${f(x)}` : ''}</i></li>` : '')).join('');
    const tbl = (rows, name) => `<div><h3 class="secao">${name}</h3><ol class="ata-tabela">${rows.map((r) => `<li class="${r.id === run.c.clubId ? 'meu' : ''}"><b class="num">${r.pos}</b>${crest(teamOf(r.id), 24)}<span>${esc(r.name)}</span><i class="num">${r.pts}</i></li>`).join('')}</ol></div>`;
    const me = mineIn(h.year);
    return `<div class="ata-campeoes">${cup.map(([n, x, s]) => `<div>${crest(teamOf(x.id), 84)}<p><span>${n}</span><b>${esc(x.name)}</b><i>${esc(s)}</i></p></div>`).join('')}</div>
      ${me.length ? `<p class="ata-voce"><b>Você</b>${me.map(esc).join(' ')}</p>` : ''}
      <div class="ata-colunas">${tbl(h.tables.D1, 'Liga Pindorama')}${tbl(h.tables.D2, 'Liga do Acesso')}<div><h3 class="secao">Prêmios da Liga</h3><ul class="ata-premios">${prize(h.awards.D1)}</ul><h3 class="secao">Prêmios do Acesso</h3><ul class="ata-premios">${prize(h.awards.D2)}</ul></div></div>`;
  };

  // Primeiro ano: a ata ainda em branco, com quem está mais perto de assinar cada linha.
  function blank() {
    const c = run.c, lead = (d) => { const r = K.table(c, d).rows[0]; return r && r.p ? `hoje lidera ${the(r.id)}` : 'ninguém jogou ainda'; };
    const cup = K.cup(c).stages.find((s) => s.games.some((g) => !g.played)) || null, top = K.goalScorers(c, 1, 1).goals[0];
    const rows = [[`Campeão da ${K.COMPS.D1.name}`, lead(1)], [`Campeão da ${K.COMPS.CUP.name}`, cup ? `a copa está em: ${cup.label.toLocaleLowerCase('pt-BR')}` : 'sorteio em breve'], [`Campeão da ${K.COMPS.D2.name}`, lead(2)], ['Artilheiro da Liga', top ? `por enquanto, ${top.name}, com ${plural(top.value, 'gol', 'gols')}` : 'nenhum gol ainda']];
    return `<h2 class="titulo">Ata de ${c.year}</h2><p class="ata-vazia">As linhas são preenchidas em setembro, quando cada taça tiver dono.</p><dl class="ata-branco">${rows.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>`;
  }

  run.screen('car-historico', {
    enter: (p) => { p.list = K.history(run.c); p.year = p.year || (p.list[0] && p.list[0].year); },
    render: (p) => {
      if (!p.list.length) return `<section class="tela tela-folha tela-ata"><div class="lambe"><div>${letters(['Livro', 'de atas'], 10)}</div></div><div class="folha papel">${blank()}</div></section>`;
      return `<section class="tela tela-folha tela-ata"><div class="lambe"><div>${letters(['Livro', 'de atas'], 7, 9)}</div><div class="ata-anos" data-group="anos" data-scroll="anos">${p.list.map((h) => `<button type="button" class="ata-ano"${nav({ id: `ano:${h.year}`, act: 'year', ok: 'Ver o campeão', first: h.year === p.year, data: { year: h.year } })}><b class="num">${h.year}</b>${crest(teamOf(h.champion.id), 40)}<span>${esc(h.champion.name)}</span></button>`).join('')}</div></div>
        <div class="folha papel ata">${sheet(p.list.find((h) => h.year === p.year))}</div></section>`;
    },
    mount: (p) => startAt(flow, p, `ano:${p.year}`),
    focus: (id, p) => { const y = Number(id.split(':')[1]); if (y && y !== p.year) { p.year = y; repaint(flow, '.ata', sheet(p.list.find((h) => h.year === y))); } },
    act: { year: (el, p) => flow.go('car-clube', { id: p.list.find((h) => h.year === Number(el.dataset.year)).champion.id }) },
    theme: (p) => { const h = p.list.find((x) => x.year === p.year); return h ? teamOf(h.champion.id) : run.team; },
  });
}

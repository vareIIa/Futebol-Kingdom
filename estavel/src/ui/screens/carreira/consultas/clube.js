// A ficha de um clube: quem é, como vai e quem joga lá.
import { table, button, esc, nav } from '../../../kit.js';
import { teamOf, narrow } from '../pecas.js';
import { clubPoster, mark, resultOf, scoreText, shown, dec, plural, thousands, tight } from './comum.js';

const TROPHY = [['D1', 'Liga Pindorama'], ['CUP', 'Copa Bola de Meia'], ['D2', 'Liga do Acesso']];

export function registerClube(flow, app, run) {
  const { K } = run;

  const about = (k) => {
    const won = TROPHY.filter(([id]) => k.titles[id]), last = k.results.slice().reverse();
    return `<div class="clube-quem"><p class="clube-frase">${esc(k.intro)}</p>
      <dl class="dados">${[['Cidade', k.city], ['Estádio', `${k.stadium.name}, ${thousands(k.stadium.capacity)} lugares`], ['Fundação', k.founded], ['Presidente', k.president], ['Técnico', k.coach], ['Jeito de jogar', `${k.style}, no ${k.formation}`], ['Rival', `${k.rival.name} (${k.rival.derby})`], ['Meta esperada', `${k.expected}º na ${k.divName}`]].map(([a, b]) => `<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>
      <div class="clube-baixo"><section><h3 class="secao">Taças</h3>${won.length ? `<ul class="tacas">${won.map(([id, n]) => `<li><b class="num">${k.titles[id]}</b>${esc(n)}</li>`).join('')}</ul>` : '<p class="nada">A prateleira está limpa, esperando a primeira.</p>'}</section>
      <section data-group="jogos"><h3 class="secao">Últimos jogos</h3>${last.map((g) => `<button type="button" class="jogo-curto"${nav({ id: `jogo:${g.id}`, act: 'game', ok: 'Ver a súmula', data: { game: g.id } })}>${mark(resultOf(g, k.id))}<span>${esc(g.home.name)}</span><b class="num">${scoreText(g)}</b><span>${esc(g.away.name)}</span></button>`).join('') || '<p class="nada">Nenhum jogo oficial ainda.</p>'}</section></div></div>`;
  };
  const people = (p) => {
    const own = p.id === run.c.clubId;
    return table({
      id: 'elenco', act: 'player', rows: K.squad(run.c, p.id), cls: 'elenco-clube', current: run.c.me ? run.c.me.id : null,
      cols: [
        { key: 'number', label: 'Nº', w: '2.6rem', align: 'right', cls: 'cam-num' }, { key: 'name', label: 'Jogador', w: 'minmax(0, 1fr)', html: (r) => `<b>${esc(r.name)}</b>` },
        { key: 'pos', label: 'Posição', w: '4.6rem', html: (r) => `<b title="${esc(r.posLabel)}">${r.pos}</b>` }, { key: 'age', label: 'Idade', w: '3.6rem', align: 'right' }, { key: 'ovr', label: 'Nota', w: '5rem', align: 'right', html: (r) => `<b>${shown(r)}</b>` },
        { key: 'apps', label: 'Jogos', w: '3.8rem', align: 'right', html: (r) => r.season.apps }, { key: 'goals', label: 'Gols', w: '3.4rem', align: 'right', html: (r) => r.season.goals }, ...(tight() ? [] : [{ key: 'avg', label: 'Média', w: '4rem', align: 'right', html: (r) => (r.season.avg ? dec(r.season.avg) : '–') }]),
        ...(narrow() ? [] : [{ key: 'until', label: 'Contrato', w: '5.4rem', align: 'right' }]), ...(own || tight() ? [] : [{ key: 'value', label: 'Valor', w: '7rem', align: 'right', html: (r) => esc(K.money(r.value)) }]),
      ],
    });
  };

  run.screen('car-clube', {
    enter: (p) => { p.tab = p.tab || 'clube'; p.id = p.id || run.c.clubId; },
    tabs: (p) => ({ items: [{ id: 'clube', label: 'O clube' }, { id: 'elenco', label: 'Elenco' }], current: p.tab }),
    render: (p) => {
      const k = K.clubCard(run.c, p.id);
      const foot = `<p class="cartaz-nota">${k.pos ? `${k.pos}º lugar na ${esc(k.divName)}` : esc(k.divName)}<br>Nota do time: ${k.level}. ${plural(k.squad, 'jogador', 'jogadores')}, ${dec(k.age)} anos em média.</p>`;
      return `<section class="tela tela-folha tela-clube"><div class="lambe">${clubPoster(p.id, foot)}</div>
        <div class="folha papel"><!--abas-->${p.tab === 'elenco' ? people(p) : `<div class="conteudo" data-scroll="clube">${about(k)}</div>
        <div class="folha-acoes" data-group="acoes">${button({ id: 'agenda', act: 'agenda', label: 'Ver o calendário', small: true, first: true })}${button({ id: 'time', act: 'people', label: 'Ver o elenco', small: true })}${button({ id: 'rival', act: 'rival', label: `Ver ${k.rival.name}`, small: true })}</div>`}</div></section>`;
    },
    act: {
      player: (el) => flow.go('car-jogador', { id: el.dataset.row }),
      agenda: (_, p) => flow.go('car-calendario', { id: p.id }),
      people: (_, p) => { p.tab = 'elenco'; flow.refresh(); },
      rival: (_, p) => flow.go('car-clube', { id: teamOf(p.id).rival }),
      game: (el, p) => flow.go('car-sumula', { fixture: K.clubCard(run.c, p.id).results.find((g) => String(g.id) === el.dataset.game) }),
    },
    theme: (p) => teamOf(p.id),
  });
}

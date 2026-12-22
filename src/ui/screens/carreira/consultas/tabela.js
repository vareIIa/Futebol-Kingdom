// A tabela: as duas divisões, a copa em chave e os artilheiros. O cartaz da esquerda é
// de quem está em foco, e a tela toda troca de tinta junto.
import { table, crest, photo, selector, sumula, button, esc } from '../../../kit.js';
import { teamOf, narrow } from '../pecas.js';
import { bracket } from './chave.js';
import { clubPoster, repaint, startAt, letters, lastFive, dec, signed, plural, goalsOf, resultOf, tight } from './comum.js';

const TABS = [['D1', 'Liga Pindorama'], ['D2', 'Liga do Acesso'], ['CUP', 'Copa Bola de Meia'], ['gols', 'Artilheiros']];
// Listas dos artilheiros: chave do motor, nome da lista, da coluna e do valor.
const LISTS = [['goals', 'Gols', 'gol', 'gols'], ['assists', 'Passes para gol', 'passe para gol', 'passes para gol'], ['rating', 'Nota média', 'de média', 'de média'], ['clean', 'Jogos sem sofrer gol', 'jogo sem sofrer gol', 'jogos sem sofrer gol']];

const ZONE = {
  titulo: '<svg viewBox="0 0 20 20" class="zona" aria-label="Campeão"><path d="M10 1l2.7 6 6.3.7-4.7 4.3 1.3 6.4L10 15.200l-5.600 3.200 1.300-6.400L1 7.700 7.300 7z"/></svg>',
  acesso: '<svg viewBox="0 0 20 20" class="zona" aria-label="Sobe"><path d="M10 2l8 8h-5v8H7v-8H2z"/></svg>',
  queda: '<svg viewBox="0 0 20 20" class="zona zona-vazada" aria-label="Cai"><path d="M10 18l8-8h-5V2H7v8H2z"/></svg>',
};

export function registerTabela(flow, app, run) {
  const { K } = run;
  const myDiv = () => (run.c.clubId ? `D${run.c.clubs[run.c.clubId].div}` : 'D1');

  // ---------- liga ----------

  function clubSide(id) {
    const k = K.clubCard(run.c, id);
    return clubPoster(id, `<p class="cartaz-nota">${k.pos ? `${k.pos}º lugar` : 'Ainda não jogou'}. ${esc(k.coach)} no banco.<br>${esc(k.stadium.name)}, ${esc(k.city)}</p>`);
  }
  function league(p) {
    const T = K.table(run.c, Number(p.tab[1])), rows = T.rows, mine = rows.find((r) => r.mine);
    if (!rows.some((r) => r.id === p.club)) p.club = (mine || rows[0]).id;
    const up = rows.findIndex((r) => r.zone !== 'acesso' && r.zone !== 'titulo'), down = rows.findIndex((r) => r.zone === 'queda');
    const legend = [T.div === 1 && `${ZONE.titulo} Campeão`, T.promoted && `${ZONE.acesso} Sobem para a ${esc(K.COMPS.D1.name)}`, T.relegated && `${ZONE.queda} Caem para a ${esc(K.COMPS.D2.name)}`].filter(Boolean);
    return `<section class="tela tela-folha tela-liga"><div class="lambe">${clubSide(p.club)}</div>
      <div class="folha papel"><!--abas-->${table({
        id: 'liga', act: 'club', rows, current: mine && mine.id, cls: 'liga',
        mark: (r, i) => `${i === up - 1 ? 'corte-baixo' : ''}${i === down ? ' corte-alto' : ''}`,
        cols: [
          { key: 'pos', label: '', w: '4.6rem', html: (r) => `<b class="liga-pos">${r.pos}</b>${ZONE[r.zone] || ''}` },
          { key: 'name', label: 'Clube', w: 'minmax(0, 1fr)', cls: 'liga-clube', html: (r) => `${crest(teamOf(r.id), 40)}<b>${esc(r.name)}</b>` },
          { key: 'pts', label: 'Pontos', w: '5.2rem', align: 'right', cls: 'liga-pts' },
          ...(narrow() ? [] : [{ key: 'p', label: 'J', w: '2.6rem', align: 'right' }]), ...(tight() ? [] : [{ key: 'w', label: 'V', w: '2.6rem', align: 'right' }, { key: 'd', label: 'E', w: '2.6rem', align: 'right' }, { key: 'l', label: 'D', w: '2.6rem', align: 'right' }]),
          { key: 'gd', label: 'Saldo', w: '4rem', align: 'right', html: (r) => signed(r.gd) },
          { key: 'last', label: 'Últimos cinco', w: '10.6rem', align: 'right', html: (r) => lastFive(r.last) },
        ],
      })}<p class="zonas">${legend.map((l) => `<span>${l}</span>`).join('')}</p></div></section>`;
  }

  // ---------- artilheiros ----------

  const listOf = (p) => LISTS[p.list || 0];
  const board = (p) => K.goalScorers(run.c, p.div || Number(myDiv()[1]), 10)[listOf(p)[0]];
  const val = (p, v) => (listOf(p)[0] === 'rating' ? dec(v, 2) : v);
  function scorerSide(p, x) {
    if (!x) return `${letters(['Sem', 'lista'], 10)}<p class="cartaz-nota">Os números aparecem depois da primeira rodada.</p>`;
    const L = listOf(p), t = teamOf(x.club), who = run.c.players[x.id];
    return `<div class="artilheiro-foto">${photo({ look: who.look, kit: t.kit, number: who.num, gk: who.pos === 'GOL', height: who.height }, { w: 17 })}<b class="num">${val(p, x.value)}</b><span>${x.value === 1 ? L[2] : L[3]}</span></div>
      ${letters([x.name], 8.4, 9.5)}<p class="cartaz-nota">${esc(x.clubName)}. ${esc(K.POS[x.pos].label)}, ${plural(x.age, 'ano', 'anos')}.</p>`;
  }
  function scorers(p) {
    const div = (p.div = p.div || Number(myDiv()[1])), rows = board(p);
    if (!rows.some((r) => r.id === p.who)) p.who = rows.length ? rows[0].id : null;
    return `<section class="tela tela-folha tela-artilheiros"><div class="lambe">${scorerSide(p, rows.find((r) => r.id === p.who))}</div>
      <div class="folha papel"><!--abas--><div class="filtros" data-group="filtros" data-geo>
        ${selector({ id: 'list', label: 'Lista', value: listOf(p)[1], at: p.list || 0, count: LISTS.length })}
        ${selector({ id: 'div', label: 'Divisão', value: K.COMPS[`D${div}`].name, at: div - 1, count: 2 })}</div>
      ${table({
        id: 'gols', act: 'player', rows, current: run.c.me ? run.c.me.id : null, cls: 'liga', empty: 'Ninguém ainda. Volte depois da primeira rodada.',
        cols: [
          { key: 'pos', label: '', w: '3.4rem', html: (r, i) => `<b class="liga-pos">${i + 1}</b>` },
          { key: 'name', label: 'Jogador', w: 'minmax(0, 1fr)', html: (r) => `<b>${esc(r.name)}</b>` },
          ...(narrow() ? [{ key: 'club', label: '', w: '2.6rem', html: (r) => crest(teamOf(r.club), 34) }] : [{ key: 'club', label: 'Clube', w: 'minmax(0, 1fr)', cls: 'clube-cel', html: (r) => `${crest(teamOf(r.club), 34)}${esc(r.clubName)}` }, { key: 'age', label: 'Idade', w: '4rem', align: 'right' }]),
          { key: 'apps', label: 'Jogos', w: '4.4rem', align: 'right' },
          { key: 'value', label: listOf(p)[1].split(' ')[0], w: '6rem', align: 'right', cls: 'liga-pts', html: (r) => val(p, r.value) },
        ],
      })}</div></section>`;
  }

  // ---------- a tela ----------

  run.screen('car-tabela', {
    enter: (p) => { p.tab = p.tab || myDiv(); },
    tabs: (p) => ({ items: TABS.map(([id, label]) => ({ id, label })), current: p.tab }),
    render: (p) => (p.tab === 'CUP' ? bracket(run, p) : p.tab === 'gols' ? scorers(p) : league(p)),
    mount: (p) => {
      if (p.tab === 'CUP') { const C = K.cup(run.c), g = C.stages.flatMap((s) => s.games).filter((x) => x.mine != null).pop(); startAt(flow, p, g && `chave:${g.id}`); }
      else if (p.tab === 'gols') startAt(flow, p, p.who && `gols:${p.who}`);
      else startAt(flow, p, `liga:${p.club}`);
    },
    focus: (id, p) => {
      const [g, who] = id.split(':');
      if (g === 'liga' && who !== p.club) { p.club = who; repaint(flow, '.lambe', clubSide(who)); }
      if (g === 'gols' && who !== p.who) { p.who = who; repaint(flow, '.lambe', scorerSide(p, board(p).find((r) => r.id === who))); }
    },
    act: {
      club: (el) => flow.go('car-clube', { id: el.dataset.row }),
      player: (el) => flow.go('car-jogador', { id: el.dataset.row }),
      game: (el) => { const g = K.cup(run.c).stages.flatMap((s) => s.games).find((x) => String(x.id) === el.dataset.game); openGame(flow, g); },
    },
    adjust: (key, dir, p) => { if (key === 'list') p.list = ((p.list || 0) + dir + LISTS.length) % LISTS.length; if (key === 'div') p.div = 3 - p.div; },
    theme: (p) => {
      if (p.tab === 'CUP') return run.team;
      if (p.tab !== 'gols') return teamOf(p.club) || run.team;
      const x = board(p).find((r) => r.id === p.who);
      return x ? teamOf(x.club) : run.team;
    },
  });

  // ---------- súmula de um jogo já disputado ----------

  run.screen('car-sumula', {
    render: ({ fixture: g }) => {
      const r = g.mine == null ? '' : resultOf(g, run.c.clubId), word = { V: 'Vitória', E: 'Empate', D: 'Derrota' }[r] || 'Resultado';
      const extra = [g.pens && `<p class="sumula-linha"><b>${g.pens[0]} × ${g.pens[1]}</b> nos pênaltis</p>`, g.people && `<p class="sumula-linha"><b>${String(g.people).replace(/\B(?=(\d{3})+$)/g, '.')}</b> pessoas ${g.neutral ? 'em campo neutro' : 'no estádio'}</p>`].filter(Boolean).join('');
      return `<section class="tela tela-folha tela-sumula"><div class="lambe"><div>${letters([word], 9, 12)}</div><p class="cartaz-nota">${esc(g.comp.name)}<br>${esc(g.stage)}</p><div class="lambe-acoes" data-group="acoes" data-wrap>
        ${button({ id: 'home', act: 'club', label: g.home.name, ok: 'Ver clube', data: { club: g.home.id }, first: true })}${button({ id: 'away', act: 'club', label: g.away.name, ok: 'Ver clube', data: { club: g.away.id } })}</div></div>
        ${sumula({ left: { team: teamOf(g.home.id), name: g.home.name, score: g.score[0] }, right: { team: teamOf(g.away.id), name: g.away.name, score: g.score[1] }, info: [g.derby, g.date.label, g.venue].filter(Boolean).map(esc).join(' · '), goals: goalsOf(g), extra, result: 'Encerrada' })}</section>`;
    },
    act: { club: (el) => flow.go('car-clube', { id: el.dataset.club }) },
    theme: ({ fixture: g }) => teamOf(g.mine === 1 ? g.away.id : g.home.id) || run.team,
  });
}

// Jogo disputado abre a súmula; o que ainda vem, a ficha de quem se vai enfrentar.
export function openGame(flow, g, clubId = null) {
  if (g.played) flow.go('car-sumula', { fixture: g });
  else flow.go('car-clube', { id: g.home.id === clubId ? g.away.id : g.home.id });
}

// Aba Semana: o cartaz do próximo jogo na parede, o técnico ao lado e, no papel, só o
// que pede decisão. Seguir é um botão só.
import { button, item, crest, kitArt, nav, nameLines, esc } from '../../../kit.js';
import { themeOf, themeVars } from '../../../theme.js';
import { careerSource } from '../../team.js';
import { teamOf, tableCut, gauge, me, plural, goLabel } from '../pecas.js';
import { letters, mark, resultOf, scoreText } from '../consultas/comum.js';

export function abaSemana(flow, app, run) {
  const { K } = run;

  // O que pede decisão agora, do mais urgente ao que pode esperar. go: o que o item faz.
  function notices(H) {
    const c = run.c, B = H.boss, issues = K.lineupView(c).issues, out = [], next = K.WEEKS[c.week + 1], names = (l) => l.map((x) => x.name).join(', ');
    const swap = issues.filter((x) => x.level === 'troca'), tired = issues.filter((x) => x.level !== 'troca'), bids = K.bidsView(c), hurt = K.squad(c).filter((p) => p.injury), last = H.window && !(next && next.win);
    const add = (id, title, sub, ok, go, strong = true) => out.push({ id, title, sub, ok, go, strong });
    if (swap.length) add('troca', swap.length === 1 ? 'Um escolhido não pode jogar' : `${swap.length} escolhidos não podem jogar`, swap[0].text, 'Mexer no time', 'time');
    if (bids.length) add('ofertas', bids.length === 1 ? `Proposta por ${bids[0].player.name}` : `${bids.length} propostas na mesa`, bids.length === 1 ? `${bids[0].club.name}: ${bids[0].fee ? K.money(bids[0].fee) : 'empréstimo'}` : names(bids.map((b) => b.player)), 'Responder', 'bids');
    if (B.warned) add('diretoria', 'Seu cargo está em risco', 'A diretoria quer resultado já.', 'Ver as metas', 'clube');
    if (tired.length) add('cansaco', tired.length === 1 ? 'Um titular pede atenção' : `${tired.length} titulares pedem atenção`, tired[0].text, 'Mexer no time', 'time');
    if (last) add('janela', 'Última semana da janela', 'Depois dela, só jogador sem clube.', 'Abrir o mercado', 'mercado');
    if (B.expiring.length && (c.week >= 8 || c.week <= 2)) add('contratos', plural(B.expiring.length, 'contrato acaba este ano', 'contratos acabam este ano'), names(B.expiring.slice().sort((a, b) => b.ovr - a.ovr)), 'Ver os contratos', 'contratos', false);
    if (hurt.length) add('machucados', plural(hurt.length, 'jogador machucado', 'jogadores machucados'), hurt.map((p) => `${p.name} (${plural(p.injury.weeks, 'semana', 'semanas')})`).join(', '), 'Ver o elenco', 'elenco', false);
    if (H.window && !last) add('mercado', 'Janela de transferências aberta', `A diretoria libera ${K.money(B.budget.transfer)}.`, 'Abrir o mercado', 'mercado', false);
    const up = B.report && B.report.changes.find((x) => x.to > x.from);
    if (up) add('treino', `${up.name} subiu para ${up.to}`, 'Resultado do treino da semana.', 'Ver o jogador', `j:${up.id}`, false);
    if (B.academy && c.week <= 3) add('base', plural(B.academy, 'garoto na base', 'garotos na base'), 'O treinador deles deixou um bilhete sobre cada um.', 'Ver a base', 'base', false);
    return out.slice(0, 4);
  }

  function poster(H) {
    const g = H.next;
    if (!g) return `<div class="proximo"><span class="proximo-letra">${letters(['Férias'], 10, 14)}</span><span class="proximo-pe"><b>A temporada acabou</b>Falta a ata do ano.</span></div>`;
    const id = g.mine === 1 ? g.home.id : g.away.id, t = teamOf(id), now = g.week === run.c.week, name = nameLines(t.name);
    const place = g.neutral ? `campo neutro, ${g.venue}` : g.mine === 0 ? `em casa, ${g.venue}` : `fora, ${g.venue}`;
    return `<button type="button" class="proximo" style="${themeVars(themeOf(t))}"${nav({ id: 'proximo', act: 'rival', ok: 'Ver o adversário', data: { club: id } })}>
      <span class="proximo-topo"><b>${now ? '' : 'Próximo jogo: '}${esc(g.date.weekday)}, ${esc(g.date.short)}</b><b>${esc(g.kick)}</b></span>
      <span class="proximo-letra">${letters(name, ...(name.length > 2 ? [6.6, 8] : [9.5, 12]))}</span>
      <span class="proximo-figura">${crest(t, 176)}${kitArt(t.kit, { h: 15.5 })}</span>
      <span class="proximo-pe"><b>${esc(g.derby || g.comp.name)}</b>${esc([g.derby && g.comp.name, g.stage !== g.comp.name && g.stage, place].filter(Boolean).join(', '))}</span></button>`;
  }

  const lastLine = (g) => (g ? `<p class="tec-ultimo">${mark(resultOf(g, run.c.clubId))}<b class="num">${scoreText(g)}</b><span>${g.mine === 0 ? 'contra' : 'na casa de'} ${esc((g.mine === 0 ? g.away : g.home).name)}</span></p>` : '<p class="tec-ultimo"><span>O ano ainda não começou.</span></p>');
  const open = {
    time: () => flow.go('time', { source: careerSource(K, run.c, { team: run.team, saved: () => run.save() }) }),
    clube: () => run.goTab('clube', { sec: 'diretoria' }), base: () => run.goTab('clube', { sec: 'base' }), contratos: () => run.goTab('clube', { sec: 'contratos' }),
    mercado: () => run.goTab('mercado'), elenco: () => run.goTab('elenco'), bids: () => flow.go('car-ofertas', {}),
  };

  return {
    id: 'semana', label: 'Semana',
    render: (p) => {
      const H = p.hub, B = H.boss, list = (p.notices = notices(H)), goal = B.goals[0];
      return `<div class="tec-parede">${poster(H)}</div>
        <div class="folha papel tec-papel"><section data-group="avisos"><h3 class="secao">Para resolver</h3>${list.map((n) => item({ id: `av:${n.id}`, act: 'notice', ok: n.ok, title: n.title, sub: n.sub, media: `<i class="sinal${n.strong ? ' sinal-forte' : ''}">${n.strong ? '!' : ''}</i>`, data: { notice: n.id } })).join('') || '<p class="nada">Nada pendente. Aproveite, isso não dura.</p>'}</section>
        <div class="tec-pe"><button type="button" class="tec-tabela"${nav({ id: 'tabela', act: 'standings', ok: 'Ver a tabela' })}>${tableCut(H.table, 5)}</button>
          <section><h3 class="secao">Diretoria</h3>${gauge({ label: goal.haveLabel, value: B.board, note: B.boardLabel, low: B.board < 24 })}<p class="tec-meta">${esc(goal.label)}</p><h3 class="secao">Último jogo</h3>${lastLine(H.last)}</section></div>
        ${button({ id: 'seguir', act: 'advance', label: goLabel(H), strong: true, first: true, ok: goLabel(H) })}</div>`;
    },
    act: {
      advance: () => run.advance(),
      rival: (el) => flow.go('car-clube', { id: el.dataset.club }),
      standings: () => flow.go('car-tabela', {}),
      notice: (el, p) => { const n = p.notices.find((x) => x.id === el.dataset.notice); if (n.go.startsWith('j:')) flow.go('car-jogador', { id: n.go.slice(2) }); else open[n.go](); },
    },
    scene: (p) => ({ models: [me(run, { pose: p.hub && p.hub.boss.board < 40 ? 'maos_cintura' : 'bracos_cruzados' })], view: 'corpo', side: -0.375 }),
  };
}

// Dia de jogo (nos dois modos) e a peneira, que é um dia de jogo com olheiro. O cartaz
// do confronto em cima, o usuário na frente dele e, embaixo, a papeleta do dia: a
// situação, os objetivos e três jeitos de resolver a partida.
import { esc, button } from '../../../kit.js';
import { careerSource } from '../../team.js';
import { teamOf, me, tip, gauge, plural, phaseOf } from '../pecas.js';

const STATUS = { titular: 'Titular', banco: 'Banco', lesionado: 'Machucado', suspenso: 'Suspenso', fora: 'Fora do jogo' };
const WAYS = { jogar: 'Jogar', aovivo: 'Acompanhar', simular: 'Só o resultado' };
const slim = (t) => ({ id: t.id, name: t.name, kit: t.kit });

export function registerDay(flow, app, run) {
  const { K } = run;
  let way = 'jogar'; // o último jeito escolhido abre com o foco: a pressa manda

  const situation = (s) => {
    const r = s.role, hint = tip(run, `dia.${run.mode}`, r ? 'Quem escala é o técnico. Jogue bem, cumpra os objetivos e a vaga vem.' : 'Confira os avisos da escalação antes de entrar.');
    if (!r) {
      const L = K.lineupView(run.c), issues = L.issues.slice(0, 3);
      return `<section class="dia-voce"><b class="dia-situacao">${esc(L.formation)}</b><p>${issues.length ? issues.map((x) => esc(x.text)).join('<br>') : 'Time escalado e sem pendência.'}</p>${hint}</section>`;
    }
    const late = r.status === 'banco' ? (r.minute ? `Entra aos ${r.minute} minutos. ` : 'Hoje não entra. ') : '', p = run.c.players[run.c.me.id];
    return `<section class="dia-voce"><b class="dia-situacao">${STATUS[r.status]}</b><p>${late}${esc(r.why)}</p>${s.type === 'match' ? gauge({ label: 'Fôlego', value: p.energy, note: `${Math.round(p.energy)}%`, low: p.energy < 60 }) : ''}${hint}</section>`;
  };
  const goalsOf = (s) => {
    if (!s.role) return `<section class="dia-metas"><h3 class="secao">O adversário</h3>${rivalNotes(s)}</section>`;
    return `<section class="dia-metas"><h3 class="secao">${s.objectives.length ? 'Seus objetivos' : 'Sem objetivos hoje'}</h3><ul class="metas">${s.objectives.map((o) => `<li><span class="caixa"></span><p><b>${esc(o.label)}</b></p></li>`).join('')}</ul>${s.objectives.length ? '<p class="aparte">Cada um cumprido vale confiança do técnico e moral.</p>' : '<p class="aparte">Descanse. A semana que vem tem mais.</p>'}</section>`;
  };
  function rivalNotes(s) {
    const f = s.fixture, id = f.mine === 0 ? f.away.id : f.home.id;
    if (!run.c.clubs[id]) return '<p>Data de seleção.</p>';
    const k = K.clubCard(run.c, id);
    return `<p><b>${esc(k.coach)}</b>, ${esc(k.style.toLowerCase())}, ${esc(k.formation)}.</p><p>${k.pos ? `${k.pos}º na ${esc(k.divName)}` : esc(k.divName)}. Últimos jogos: ${k.last.length ? k.last.join(' ') : 'nenhum'}.</p>`;
  }

  const actions = (s) => {
    const off = s.playable ? null : 'Você não entra em campo hoje: acompanhe ou veja o resultado.', at = off && way === 'jogar' ? 'simular' : way, minute = s.role && s.role.minute;
    const sub = { jogar: minute ? `A partir dos ${minute} minutos` : `${Math.round(run.c.options.duration / 60)} minutos`, aovivo: 'Lance a lance, em texto', simular: 'Na hora' };
    return `<section class="dia-acoes" data-group="acoes" data-wrap>${Object.keys(WAYS).filter((id) => id !== 'aovivo' || flow.has('car-aovivo')).map((id) => button({ id, act: id, label: WAYS[id], sub: sub[id], strong: id === at, first: id === at, off: id === 'jogar' ? off : null, ok: WAYS[id] })).join('')}
      ${s.role ? '' : button({ id: 'time', act: 'time', label: 'Mexer no time', ok: 'Abrir' })}</section>`;
  };

  const strip = (f) => `<p class="tira papel dia-topo"><b>${esc(f.derby || f.comp.name)}</b> ${esc([f.derby ? f.comp.name : '', phaseOf(f), `${f.date.weekday}, ${f.kick}`, f.venue].filter(Boolean).join(' · '))}</p>`;

  const act = {
    jogar: () => { way = 'jogar'; run.play(); },
    aovivo: () => { way = 'aovivo'; flow.go('car-aovivo', { onEnd: (out) => run.result(out) }); },
    simular: () => { way = 'simular'; run.result(K.simulateMatch(run.c)); },
    time: () => flow.go('time', { source: careerSource(K, run.c, { team: run.team, saved: () => run.save() }) }),
  };

  run.stop('match', 'car-jogo', {
    music: 'meio',
    // Quem mexe no time e volta precisa ver a escalação nova.
    enter: (p) => { p.s = run.s = K.now(run.c); },
    render: ({ s }) => `<section class="tela tela-dia">${strip(s.fixture)}<div class="dia-folha papel">${situation(s)}${goalsOf(s)}${actions(s)}</div></section>`,
    act,
    theme: ({ s }) => teamOf(s.fixture.mine === 1 ? s.fixture.away.id : s.fixture.home.id),
    scene: ({ s }) => {
      const f = s.fixture, own = f.mine === 1 ? f.away.id : f.home.id, bad = s.role && (s.role.status === 'lesionado' || s.role.status === 'suspenso' || s.role.status === 'fora');
      return {
        print: { kind: 'duelo', a: slim(teamOf(f.home.id)), b: slim(teamOf(f.away.id)), box: [0.13, 0.56], w: 0.34 },
        models: [me(run, { club: own, pose: bad ? 'espera' : 'perfilado' })], view: 'corpo', side: 'center', zoom: 1.2, cut: false,
      };
    },
  });

  // ---------- peneira ----------

  run.stop('tryout', 'car-peneira', {
    music: 'meio',
    render: ({ s }) => `<section class="tela tela-peneira"><div class="peneira-lado"></div><aside class="folha papel peneira-folha">
      <header><h2>Peneira</h2><span>${esc(s.fixture.date.label)}, ${esc(s.fixture.kick)}, ${esc(s.fixture.venue)}</span></header>
      <p class="fala">Quarenta garotos, um colete cada e um olheiro na beirada com um caderno. Ele não vai decorar seu nome. Vai decorar o que você fizer.</p>
      <h3 class="secao">O que ele procura</h3><ul class="metas">${s.objectives.map((o) => `<li><span class="caixa"></span><p><b>${esc(o.label)}</b></p></li>`).join('')}</ul>
      <p class="aparte">Quanto melhor a peneira, mais clubes ligam e maior o salário do primeiro contrato.</p>
      <div class="peneira-acoes" data-group="acoes">${button({ id: 'jogar', act: 'jogar', label: 'Entrar em campo', sub: `${Math.round(run.c.options.duration / 60)} minutos`, strong: true, first: true, ok: 'Jogar' })}${button({ id: 'simular', act: 'simular', label: 'Pular a peneira', sub: 'O resultado é simulado', ok: 'Pular' })}</div></aside></section>`,
    act: { jogar: act.jogar, simular: () => run.result(K.simulateMatch(run.c)) },
    theme: () => teamOf('coletes'),
    scene: () => ({ print: { kind: 'letras', lines: ['HOJE TEM', 'PENEIRA'], box: [0.042, 0.07, 0.445, 0.9] }, models: [me(run, { club: 'coletes', pose: 'bola_no_braco' })], view: 'corpo', side: -0.24, cut: false }),
  });

  // O caderno do olheiro: o que ele anotou, à caneta.
  const cross = (o) => `<li class="${o.done ? 'feito' : 'nao'}"><span class="caixa"></span><p><b>${esc(o.label)}</b></p></li>`;
  run.screen('car-peneira-resultado', {
    render: ({ out }) => {
      const t = out.tryout, l = out.me.line, n = K.now(run.c).offers.length, notes = [`nota ${String(t.rating.toFixed(1)).replace('.', ',')}`, t.goals ? plural(t.goals, 'gol', 'gols') : '', t.assists ? plural(t.assists, 'passe para gol', 'passes para gol') : '', l && l.dribbles ? plural(l.dribbles, 'drible certo', 'dribles certos') : '', l && l.tackles + l.interceptions ? plural(l.tackles + l.interceptions, 'bola recuperada', 'bolas recuperadas') : ''].filter(Boolean);
      return `<section class="tela tela-peneira"><div class="peneira-lado"></div><aside class="folha papel peneira-folha caderno">
        <header><h2>Caderno do olheiro</h2><span>${esc(out.fixture.date.short)}, ${esc(out.fixture.venue)}</span></header>
        <p class="caneta caneta-grande">${esc(t.label)}</p><p class="caneta">${esc(notes.join(', '))}</p>
        <ul class="metas">${out.me.objectives.map(cross).join('')}</ul><p class="fala">${esc(t.text)}</p>
        <p class="aparte">${n === 1 ? 'Um clube ligou' : `${n} clubes ligaram`} no mesmo dia.</p>
        ${button({ id: 'next', act: 'next', label: 'Ver as propostas', strong: true, first: true, ok: 'Ver' })}</aside></section>`;
    },
    act: { next: () => run.step() }, back: () => run.step(), start: () => run.step(),
    theme: () => teamOf('coletes'),
    scene: ({ out }) => ({ print: { kind: 'letras', lines: [`${out.fixture.score[0]} A ${out.fixture.score[1]}`, ...(out.tryout.points >= 50 ? ['APROVADO'] : ['PASSOU'])], box: [0.042, 0.07, 0.445, 0.9] }, models: [me(run, { club: 'coletes', pose: out.tryout.rating >= 6.5 ? 'comemora' : 'maos_cintura' })], view: 'corpo', side: -0.24, cut: false }),
  });
}

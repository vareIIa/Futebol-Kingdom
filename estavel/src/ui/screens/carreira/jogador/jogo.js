// Dia de jogo (nos dois modos) e o dia de teste, que é um dia de jogo com olheiro: a peneira
// aberta do bairro ou, para quem vem da rua, o teste no clube do homem do boné. O cartaz
// do confronto em cima, o usuário na frente dele e, embaixo, a papeleta do dia: a
// situação, os objetivos e três jeitos de resolver a partida.
import { esc, button } from '../../../kit.js';
import { careerSource } from '../../team.js';
import { teamOf, me, doll, tip, gauge, plural, phaseOf, the } from '../pecas.js';
import { caderno } from '../rua/pecas.js';
import { comVotos, eleNaSumula, eleNoJogo, recado, semMim } from '../dupla/pecas.js';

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
    return `<section class="dia-voce"><b class="dia-situacao">${STATUS[r.status]}</b><p>${late}${esc(r.why)}</p>${s.type === 'match' ? gauge({ label: 'Fôlego', value: p.energy, note: `${Math.round(p.energy)}%`, low: p.energy < 60 }) : ''}${eleNoJogo(run, s)}${hint}</section>`;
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

  // Quando ele entra em campo: 0 desde o começo, null se não entra. Em dupla vale quem entra antes.
  const entra = (r) => (r.status === 'titular' ? 0 : r.minute || null);
  const actions = (s) => {
    const fora = semMim(run); if (fora) return `<section class="dia-acoes">${fora}</section>`;
    const D = run.dupla, papeis = s.roles || (s.role ? [s.role] : []), minute = Math.min(...papeis.map(entra).filter((m) => m != null)), assisto = D && entra(s.role) == null;
    const off = s.playable ? null : `${D ? 'Nenhum dos dois entra em campo hoje: acompanhem ou vejam' : 'Você não entra em campo hoje: acompanhe ou veja'} o resultado.`, voto = D && (D.votos()[0] || D.votos()[1]), at = voto || (off && way === 'jogar' ? 'simular' : way);
    const sub = { jogar: assisto && !off ? `${D.nome} joga, você assiste` : minute > 0 && minute < 99 ? `A partir dos ${minute} minutos` : `${Math.round(run.c.options.duration / 60)} minutos`, aovivo: 'Lance a lance, em texto', simular: 'Na hora' };
    return `<section class="dia-acoes" data-group="acoes" data-wrap>${Object.keys(WAYS).filter((id) => id !== 'aovivo' || flow.has('car-aovivo')).map((id) => comVotos(run, id, button({ id, act: id, label: WAYS[id], sub: sub[id], strong: id === at, first: id === at, off: id === 'jogar' ? off : null, ok: WAYS[id] }))).join('')}
      ${s.role ? recado(run) : button({ id: 'time', act: 'time', label: 'Mexer no time', ok: 'Abrir' })}</section>`;
  };

  const strip = (f) => `<p class="tira papel dia-topo"><b>${esc(f.derby || f.comp.name)}</b> ${esc([f.derby ? f.comp.name : '', phaseOf(f), `${f.date.weekday}, ${f.kick}`, f.venue].filter(Boolean).join(' · '))}</p>`;

  const act = {
    jogar: () => { way = 'jogar'; run.resolve('jogar'); },
    aovivo: () => { way = 'aovivo'; run.resolve('aovivo'); },
    simular: () => { way = 'simular'; run.resolve('simular'); },
    time: () => flow.go('time', { source: careerSource(K, run.c, { team: run.team, saved: () => run.save() }) }),
  };

  run.stop('match', 'car-jogo', {
    music: 'meio',
    // Quem mexe no time e volta precisa ver a escalação nova.
    enter: (p) => { p.s = run.s = K.now(run.c); }, releia: () => {},
    render: ({ s }) => `<section class="tela tela-dia">${strip(s.fixture)}<div class="dia-folha papel">${situation(s)}${goalsOf(s)}${actions(s)}</div></section>`,
    act,
    theme: ({ s }) => teamOf(s.fixture.mine === 1 ? s.fixture.away.id : s.fixture.home.id),
    scene: ({ s }) => {
      const f = s.fixture, own = f.mine === 1 ? f.away.id : f.home.id, pose = (r) => (r && ['lesionado', 'suspenso', 'fora'].includes(r.status) ? 'espera' : 'perfilado'), D = run.dupla;
      return {
        print: { kind: 'duelo', a: slim(teamOf(f.home.id)), b: slim(teamOf(f.away.id)), box: [0.13, 0.56], w: 0.34 },
        models: D ? [me(run, { club: own, pose: pose(s.role), x: -0.36 }), doll(run, D.P.dele.me.id, { club: own, pose: pose(s.roles[1 - D.eu]), x: 0.36 })] : [me(run, { club: own, pose: pose(s.role) })],
        view: D ? 'duelo' : 'corpo', side: 'center', zoom: D ? 1.12 : 1.2, cut: false,
      };
    },
  });

  // ---------- o teste ----------

  const procura = (s) => `<h3 class="secao">O que ele procura</h3><ul class="metas">${s.objectives.map((o) => `<li><span class="caixa"></span><p><b>${esc(o.label)}</b></p></li>`).join('')}</ul>`;
  const aberta = (s) => `<p class="fala">Quarenta garotos, um colete cada e um olheiro na beirada com um caderno. Ele não vai decorar seu nome. Vai decorar o que você fizer.</p>${procura(s)}
      <p class="aparte">Quanto melhor a peneira, mais clubes ligam e maior o salário do primeiro contrato.</p>`;
  const noClube = (s) => `<p class="fala">Colete emprestado, grama de verdade e ${esc(the(s.fixture.away.id))} do outro lado. O homem do boné já escreveu três linhas sobre você.</p>
      <h3 class="secao">O caderno, que já vale ${s.caderno} pontos</h3>${caderno(s)}${procura(s)}<p class="aparte">Com ${s.precisa} pontos, ${esc(the(s.teste))} põe um contrato na mesa.</p>`;
  run.stop('tryout', 'car-peneira', {
    music: 'meio', releia: () => {},
    render: ({ s }) => `<section class="tela tela-peneira"><div class="peneira-lado"></div><aside class="folha papel peneira-folha">
      <header><h2>${s.teste ? 'O teste' : 'Peneira'}</h2><span>${esc(s.fixture.date.label)}, ${esc(s.fixture.kick)}, ${esc(s.fixture.venue)}</span></header>${s.teste ? noClube(s) : aberta(s)}
      ${semMim(run) || `<div class="peneira-acoes" data-group="acoes">${comVotos(run, 'jogar', button({ id: 'jogar', act: 'jogar', label: 'Entrar em campo', sub: `${Math.round(run.c.options.duration / 60)} minutos`, strong: true, first: true, ok: 'Jogar' }))}${comVotos(run, 'simular', button({ id: 'simular', act: 'simular', label: s.teste ? 'Pular o teste' : 'Pular a peneira', sub: 'O resultado é simulado', ok: 'Pular' }))}</div>${recado(run)}`}</aside></section>`,
    act: { jogar: act.jogar, simular: act.simular },
    theme: ({ s }) => teamOf(s.teste || 'coletes'),
    scene: ({ s }) => ({ print: { kind: 'letras', lines: s.teste ? ['HOJE É', 'O TESTE'] : ['HOJE TEM', 'PENEIRA'], box: [0.042, 0.07, 0.445, 0.9] }, models: [me(run, { club: 'coletes', pose: 'bola_no_braco', x: run.dupla ? -0.36 : 0 }), run.dupla && doll(run, run.dupla.P.dele.me.id, { club: 'coletes', pose: 'maos_cintura', x: 0.36, z: -0.25, yaw: -0.2 })].filter(Boolean), view: 'corpo', side: -0.24, cut: false }),
  });

  // O caderno do olheiro: o que ele anotou, à caneta.
  const cross = (o) => `<li class="${o.done ? 'feito' : 'nao'}"><span class="caixa"></span><p><b>${esc(o.label)}</b></p></li>`;
  // Quem ligou. No clube do coração, a primeira notícia é se ele está entre os que ligaram.
  function ligaram(t) {
    const L = K.myOffers(run.c), n = L.length, ele = t.club && the(t.club), outros = (m) => (m === 1 ? 'um clube ligou' : `${m} clubes ligaram`);
    if (!t.club) return `${n === 1 ? 'Um clube ligou' : `${n} clubes ligaram`} no mesmo dia.`;
    return L.some((o) => o.club.id === t.club) ? `${ele[0].toUpperCase()}${ele.slice(1)} quer você, e mais ${outros(n - 1)}.` : `Desta vez, ${ele} não fez proposta. No mesmo dia, ${outros(n)}.`;
  }
  const passou = (t) => (t.club ? t.level >= 2 : t.points >= 50);
  run.screen('car-peneira-resultado', {
    render: ({ out }) => {
      const t = out.tryout, l = out.me.line, notes = [`nota ${String(t.rating.toFixed(1)).replace('.', ',')}`, t.goals ? plural(t.goals, 'gol', 'gols') : '', t.assists ? plural(t.assists, 'passe para gol', 'passes para gol') : '', l && l.dribbles ? plural(l.dribbles, 'drible certo', 'dribles certos') : '', l && l.tackles + l.interceptions ? plural(l.tackles + l.interceptions, 'bola recuperada', 'bolas recuperadas') : ''].filter(Boolean);
      return `<section class="tela tela-peneira"><div class="peneira-lado"></div><aside class="folha papel peneira-folha caderno">
        <header><h2>Caderno do olheiro</h2><span>${esc(out.fixture.date.short)}, ${esc(out.fixture.venue)}</span></header>
        <p class="caneta caneta-grande">${esc(t.label)}</p><p class="caneta">${esc(notes.join(', '))}</p>
        <ul class="metas">${out.me.objectives.map(cross).join('')}</ul><p class="fala">${esc(t.text)}</p>
        ${t.club ? `<p class="caneta">${esc(`${t.points} pontos, ${t.caderno} deles do caderno`)}</p>` : ''}${eleNaSumula(run, out)}<p class="aparte">${esc(ligaram(t))}</p>
        ${button({ id: 'next', act: 'next', label: 'Ver as propostas', strong: true, first: true, ok: 'Ver' })}</aside></section>`;
    },
    act: { next: () => run.step() }, back: () => run.step(), start: () => run.step(),
    theme: ({ out }) => teamOf(out.tryout.club || 'coletes'),
    scene: ({ out }) => ({ print: { kind: 'letras', lines: [`${out.fixture.score[0]} A ${out.fixture.score[1]}`, passou(out.tryout) ? 'APROVADO' : out.tryout.club ? 'QUASE' : 'PASSOU'], box: [0.042, 0.07, 0.445, 0.9] }, models: [me(run, { club: 'coletes', pose: out.tryout.rating >= 6.5 ? 'comemora' : 'maos_cintura' })], view: 'corpo', side: -0.24, cut: false }),
  });
}

// Os momentos de festa: convocação, fim de temporada, a decisão de parar e a
// retrospectiva da carreira.
import { esc, button, crest, photo, fact, trend, kitArt, nameLines } from '../../../kit.js';
import { teamOf, me, doll, beats, change, money, comma, plural, upper } from '../pecas.js';
import { erguida, vestiario } from '../cenario.js';
import { miniatura } from '../../../arte/objetos.js';

const LINES = [['Goleiros', ['GOL']], ['Defesa', ['ZAG', 'LD', 'LE']], ['Meio', ['VOL', 'MC', 'MEI']], ['Ataque', ['PD', 'PE', 'ATA']]]; // duas por coluna da lista
const PAPER = { D1: 'Liga Pindorama', D2: 'Liga do Acesso', CUP: 'Copa Bola de Meia' };
// Lugar de cada vaga do 4-3-3 no campo em pé, em % (x, y a partir de cima). O meio é um
// triângulo preenchido do mais recuado ao mais avançado.
const SPOT = { GOL: [[50, 87]], LD: [[86, 66]], ZAG: [[63, 71], [37, 71]], LE: [[14, 66]], MEIO: [[50, 53], [74, 41], [26, 41]], PD: [[82, 19]], PE: [[18, 19]], ATA: [[50, 11]] };
const MID = LINES[2][1];

// Papel picado: cai uma vez e fica no chão. Contas fixas, para a queda ser sempre a mesma.
const PICADO = Array.from({ length: 54 }, (_, i) => {
  const r = (k) => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
  return `<i style="--x:${(r(1) * 100).toFixed(1)}%;--y:${(79 + r(2) * 14).toFixed(1)}vh;--dx:${(r(3) * 8 - 4).toFixed(1)}rem;--g:${Math.round(500 + r(4) * 900)}deg;--r:${Math.round(r(5) * 180)}deg;--a:${(0.2 + r(6) * 1.5).toFixed(2)}s;--t:${(1.7 + r(7) * 1.5).toFixed(2)}s"></i>`;
}).join('');
// Anos seguidos em cada clube: [primeiro, último]. Quem voltou tem mais de uma passagem.
const passagens = (past, id) => past.filter((l) => l.club === id).reduce((a, { year }) => { const u = a[a.length - 1]; if (u && year === u[1] + 1) u[1] = year; else a.push([year, year]); return a; }, []);
const caminho = (clubs, past, first, span) => `<ol class="caminho ${clubs.length > 6 ? 'em-colunas' : ''}" style="--linhas:${Math.ceil(clubs.length / 2)}">${clubs.slice().sort((a, b) => a.from - b.from).map((k) => {
  const anos = passagens(past, k.id);
  return `<li>${crest(teamOf(k.id), 34)}<p><b>${esc(k.name)}</b><span>${anos.map(([a, b]) => (a === b ? a : `${a} a ${b}`)).join(', ')}: ${plural(k.apps, 'jogo', 'jogos')}, ${plural(k.goals, 'gol', 'gols')}</span></p><i>${anos.map(([a, b]) => `<u style="--de:${((a - first) / span).toFixed(3)};--ate:${((b - first + 1) / span).toFixed(3)}"></u>`).join('')}</i></li>`;
}).join('')}</ol>`;
// Onde ele mora, o que dirige, quem segue e quanto da história foi vivido.
const foraDeCampo = ({ home, car, cars, fol, scenes }) => `<h3 class="secao">Fora de campo</h3><div class="fim-vida"><p>${miniatura('casa', home.id)}<b>${esc(home.nome)}</b></p>
  <p>${car ? miniatura('carro', car.id, { cor: car.cor }) : miniatura('onibus')}<b>${esc(car ? car.nome : 'A pé e de ônibus')}${cars > 1 ? ` <small>e mais ${cars - 1}</small>` : ''}</b></p>${fact('seguidores', fol)}${fact('cenas vividas', scenes.join(' de '))}</div>`;
const picado = (on) => (on ? `<div class="picado" aria-hidden="true">${PICADO}</div>` : '');

export function registerParty(flow, app, run) {
  const { K } = run;
  const next = () => { K.advance(run.c); run.step(); };

  // ---------- convocação ----------

  run.stop('callup', 'car-convocacao', {
    music: 'cheio',
    render: ({ s }) => {
      const f = s.fixture, foe = f.home.id === 'sel' ? f.away : f.home;
      const line = ([label, pos]) => `<h3 class="secao">${label}</h3><ul>${s.list.filter((p) => pos.includes(p.pos)).map((p) => `<li class="${p.me ? 'eu' : ''}"><b>${esc(p.name)}</b><span>${esc(p.clubName)}</span></li>`).join('')}</ul>`;
      return `<section class="tela tela-convocacao">${picado(s.first)}<div></div><article class="folha papel lista-23">
        <header><h2>Convocados</h2><span>${esc(foe.name)}, ${esc(f.date.weekday)}, ${esc(f.kick)}</span></header>
        <p class="fala">${s.first ? 'Seu nome está na lista. Pela primeira vez.' : 'Seu nome está na lista de novo.'}</p>
        <div class="lista-nomes"><section>${LINES.slice(0, 2).map(line).join('')}</section><section>${LINES.slice(2).map(line).join('')}</section></div>
        ${button({ id: 'go', act: 'go', label: 'Apresentar-se', strong: true, first: true, ok: 'Seguir', cls: 'botao-cheio' })}</article></section>`;
    },
    act: { go: next }, start: next, startLabel: 'Apresentar-se',
    theme: () => teamOf('sel'),
    scene: ({ s }) => ({ print: { kind: 'letras', lines: s.first ? ['É DA', 'SELEÇÃO'] : ['DE NOVO', 'NA SELEÇÃO'], box: [0.042, 0.07, 0.45, 0.9] }, models: [me(run, { club: 'sel', pose: s.first ? 'apresenta' : 'perfilado' })], view: 'corpo', side: -0.24, up: -0.09, zoom: 0.8, cut: false }),
  });

  // ---------- fim de temporada ----------

  const PAGES = ['ano', 'campeoes', 'selecao'];
  const myDiv = () => run.c.clubs[run.c.clubId].div;
  const ledTitle = (S) => (S.me ? S.me.titles : S.boss.titles);

  const goalsList = (list) => `<ul class="metas">${list.map((g, i) => `<li class="${g.done ? 'feito' : 'nao'}" data-em="${(0.5 + i * 0.25).toFixed(2)}"${g.done ? ' data-som="stamp"' : ''}><span class="caixa"></span><p><b>${esc(g.label)}</b>${g.haveLabel ? `<small>${esc(g.haveLabel)}</small>` : ''}</p>${g.done ? '<em class="cumprido">Cumprido</em>' : '<em class="falhou">Não deu</em>'}</li>`).join('')}</ul>`;

  function yearSheet(S) {
    if (S.boss) {
      const b = S.boss, moved = b.moved === 'acesso' ? 'O time subiu de divisão.' : b.moved === 'queda' ? 'O time caiu de divisão.' : '';
      return `<header><h2>O ano do time</h2><span>${S.year}</span></header><div class="linha-fatos">${fact(PAPER[`D${myDiv()}`], `${b.pos}º`)}${fact('diretoria', b.board)}</div>
        ${moved ? `<p class="fala">${moved}</p>` : ''}<h3 class="secao">O que a diretoria pediu</h3>${goalsList(b.goals)}
        ${b.expiring.length ? `<p class="alerta">Contratos no fim: ${b.expiring.slice(0, 5).map((p) => esc(p.name)).join(', ')}${b.expiring.length > 5 ? ` e mais ${b.expiring.length - 5}` : ''}. Renove antes que saiam de graça.</p>` : ''}`;
    }
    const m = S.me, l = m.line, prizes = [...m.titles.map((x) => x.label), ...m.awards.map((x) => x.label)], money$ = m.goalsPay + m.awardsPay;
    return `<header><h2>Seu ano</h2><span>${S.year}, ${esc(l.clubName)}</span></header><p class="fala">${esc(m.text)}</p>
      <div class="linha-fatos">${fact('jogos', l.apps)}${fact('gols', l.goals)}${fact('passes para gol', l.assists)}${fact('média', l.apps ? comma(l.avg, 2) : '–')}</div>
      <div class="estados">${change({ label: 'Sua nota', from: m.evolution[0], to: m.evolution[1], max: 99, at: 0.3 })}</div>
      ${prizes.length ? `<div class="faixas-premio">${prizes.map((x, i) => `<b data-em="${(0.7 + i * 0.3).toFixed(2)}" data-som="stamp">${esc(x)}</b>`).join('')}</div>` : ''}
      <h3 class="secao">Objetivos da temporada</h3>${goalsList(m.goals)}${money$ ? `<p class="aparte">Entrou ${money(money$)} de prêmio na sua conta.</p>` : ''}`;
  }
  function champsSheet(S) {
    const line = (k) => { const t = teamOf(S.champs[k].id); return `<li>${crest(t, 72)}<p><span>${PAPER[k]}</span><b>${esc(t.name)}</b></p></li>`; };
    const aw = S.awards[`D${myDiv()}`], one = (k) => { const p = aw[k]; if (!p) return ''; const q = run.c.players[p.id]; return `<li class="${p.me ? 'eu' : ''}">${q ? photo({ look: q.look, kit: p.club ? teamOf(p.club).kit : undefined, number: q.num, gk: q.pos === 'GOL' }, { w: 5.4 }) : ''}<p><span>${esc(K.AWARD_LABEL[k])}</span><b>${esc(p.name)}</b><small>${esc(p.clubName)}, ${k === 'scorer' ? plural(p.value, 'gol', 'gols') : k === 'keeper' ? `${plural(p.value, 'jogo', 'jogos')} sem sofrer gol` : `média ${comma(p.value, 2)}`}</small></p></li>`; };
    return `<header><h2>Campeões</h2><span>${S.year}</span></header><ul class="campeoes">${['D1', 'D2', 'CUP'].map(line).join('')}</ul>
      <p class="aparte">Sobem ${S.up.map((x) => esc(x.name)).join(' e ')}. Caem ${S.down.map((x) => esc(x.name)).join(' e ')}.</p>
      <h3 class="secao">Os melhores da ${esc(PAPER[`D${myDiv()}`])}</h3><ul class="premiados">${['best', 'scorer', 'rookie', 'keeper'].map(one).join('')}</ul>`;
  }
  function teamSheet(S) {
    const used = {}, list = S.awards[`D${myDiv()}`].team.slice().sort((a, b) => MID.indexOf(a.pos) - MID.indexOf(b.pos));
    return `<header><h2>Seleção do campeonato</h2><span>${esc(PAPER[`D${myDiv()}`])}, ${S.year}</span></header>
      <div class="onze"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M2 2H98V98H2ZM2 50H98M30 2V15H70V2M30 98V85H70V98"/><ellipse cx="50" cy="50" rx="11" ry="13"/></svg>${list.map((p) => {
    const k = MID.includes(p.pos) ? 'MEIO' : p.pos, n = (used[k] = (used[k] || 0) + 1), [x, y] = SPOT[k][n - 1], q = run.c.players[p.id];
    return `<div class="onze-peca${p.me ? ' eu' : ''}" style="left:${x}%;top:${y}%">${kitArt(teamOf(p.club).kit, { h: 3.6, number: q ? q.num : '', gk: p.pos === 'GOL', shirt: true })}<b>${esc(p.name)}</b></div>`;
  }).join('')}</div>`;
  }

  const turn = (p) => { if (p.page < PAGES.length - 1) { p.page++; p.t = 0; flow.draw(null); flow.dress(); flow.arrive(); } else next(); };
  run.stop('season', 'car-temporada', {
    music: (p) => (ledTitle(p.s.summary).length ? 'cheio' : 'meio'),
    enter: (p) => { p.page = 0; p.t = 0; },
    render: (p) => {
      const S = p.s.summary, id = PAGES[p.page], last = p.page === PAGES.length - 1;
      return `<section class="tela tela-temporada temporada-${id}">${picado(id === 'ano' && ledTitle(S).length)}<div></div><article class="folha papel">${id === 'ano' ? yearSheet(S) : id === 'campeoes' ? champsSheet(S) : teamSheet(S)}
        ${button({ id: 'next', act: 'next', label: last ? `Começar ${S.year + 1}` : 'Virar a página', strong: true, first: true, ok: 'Seguir', cls: 'botao-cheio' })}</article></section>`;
    },
    mount: (p, el) => beats(p, 0, el),
    tick: (dt, p) => { if (p.t < 4 && (!flow.wipe || flow.wipe.done)) beats(p, dt, flow.box, (s) => flow.play(s)); },
    act: { next: (_, p) => turn(p) }, start: turn, startLabel: 'Seguir',
    theme: (p) => { const S = p.s.summary, id = PAGES[p.page], best = S.awards[`D${myDiv()}`].best; return id === 'ano' ? run.team : teamOf(id === 'selecao' && best ? best.club : S.champs.D1.id); },
    scene: (p) => {
      const S = p.s.summary, id = PAGES[p.page], won = ledTitle(S);
      // Ano de taça: ele ergue a do último título. Na página dos campeões, quem ergue é o craque do campeão.
      if (id === 'ano' && won.length) return { print: { kind: 'letras', lines: ['CAMPEÃO', String(S.year)], box: [0.042, 0.08, 0.45, 0.9] }, ...erguida(me(run), won[won.length - 1].id, S.year), side: -0.24, cut: false };
      if (id === 'ano') return { print: { kind: 'letras', lines: [String(S.year)], box: [0.042, 0.08, 0.45, 0.9] }, models: [me(run, { pose: S.me && S.me.awards.length ? 'comemora' : 'maos_cintura' })], view: 'corpo', side: -0.24, cut: false };
      const best = S.awards[`D${myDiv()}`].best, star = id === 'selecao' && best && run.c.players[best.id] ? doll(run, best.id, { pose: 'bola_no_braco' }) : null;
      if (star) return { print: { kind: 'letras', lines: nameLines(best.name, 2), box: [0.042, 0.08, 0.45, 0.9] }, models: [star], view: 'corpo', side: -0.24, up: -0.06, zoom: 0.88, cut: false };
      const club = S.champs.D1.id, cap = Object.values(run.c.players).filter((q) => q.club === club).sort((a, b) => b.ovr - a.ovr)[0];
      return { print: { kind: 'letras', lines: nameLines(S.champs.D1.name), box: [0.042, 0.08, 0.45, 0.9] }, ...(cap ? erguida(doll(run, cap.id), 'D1', S.year) : { models: [] }), side: -0.24, cut: false };
    },
  });

  // ---------- parar ou seguir ----------

  run.stop('retire', 'car-aposentar', {
    render: ({ s }) => {
      const tot = K.meView(run.c).past.reduce((a, l) => ({ apps: a.apps + l.apps, goals: a.goals + l.goals }), { apps: 0, goals: 0 });
      return `<section class="tela tela-parar"><div></div><article class="folha papel"><header><h2>${s.forced ? 'Fim da linha' : 'Mais um ano?'}</h2><span>${plural(s.age, 'ano', 'anos')}</span></header>
        <p class="fala">${esc(s.text)}</p><div class="linha-fatos">${fact('jogos', tot.apps)}${fact('gols', tot.goals)}${fact('sua nota', s.player.ovr)}</div>
        <div class="diretor-acoes" data-group="acoes" data-wrap>${s.forced ? '' : button({ id: 'stay', act: 'stay', label: 'Jogar mais um ano', strong: true, first: true, ok: 'Seguir' })}${button({ id: 'stop', act: 'stop', label: 'Pendurar as chuteiras', strong: s.forced, first: s.forced, ok: 'Parar' })}</div></article></section>`;
    },
    act: {
      stay: () => { K.answerRetire(run.c, false); run.step(); },
      stop: async (_, p) => { if (p.s.forced || (await flow.confirm({ title: 'Pendurar as chuteiras?', text: 'Sua carreira de jogador termina aqui. Não tem volta.', ok: 'Parar', cancel: 'Pensar melhor', danger: true }))) { K.answerRetire(run.c, true); run.step(); } },
    },
    scene: ({ s }) => ({ ...vestiario(me(run, { pose: 'maos_cintura' }), run.team, K.meView(run.c).titles, `${s.age} ANOS`), cut: false }),
  });

  // ---------- retrospectiva: o que ele fez e, virando a página, por onde passou ----------

  const openPath = (p) => { p.path = true; flow.draw(null); flow.dress(); flow.arrive(); };
  run.stop('over', 'car-fim', {
    music: 'cheio',
    render: ({ s, path }) => {
      const T = s.totals, tops = [...s.titles, ...s.awards], group = {}, first = Math.min(...s.clubs.map((k) => k.from)), span = s.year - first + 1;
      for (const x of tops) (group[x.label] ||= []).push(x.year);
      if (!path) return `<section class="tela tela-fim">${picado(true)}<div></div><article class="folha papel"><header><h2>Jogo de despedida</h2><span>${first} a ${s.year}</span></header>
        <p class="fala">${esc(s.text)}</p><div class="linha-fatos">${fact('jogos', T.apps)}${fact('gols', T.goals)}${fact('passes para gol', T.assists)}${fact('melhor nota', s.peak)}${fact('pela seleção', s.caps.apps)}</div>
        ${trend({ points: run.c.me.curve.map((x) => x[2]), from: String(first), to: String(s.year), height: 6 })}
        <h3 class="secao">No armário</h3>${tops.length ? `<div class="faixas-premio">${Object.entries(group).map(([k, y]) => `<b>${esc(k)} <small>${y.length > 1 ? `${y.length} vezes` : y[0]}</small></b>`).join('')}</div>` : '<p class="aparte">Nenhuma taça. Só histórias, que pesam menos na mudança.</p>'}
        ${button({ id: 'path', act: 'path', label: 'Virar a página', strong: true, first: true, ok: 'Seguir', cls: 'botao-cheio' })}</article></section>`;
      return `<section class="tela tela-fim"><div></div><article class="folha papel"><header><h2>Por onde passou</h2><span>${plural(span, 'temporada', 'temporadas')}</span></header>${caminho(s.clubs, run.c.me.past, first, span)}${foraDeCampo(s.life)}
        <p class="aparte">Dá para continuar neste mundo do outro lado da linha.</p>
        <div class="diretor-acoes lado" data-group="acoes" data-geo data-wrap>${button({ id: 'boss', act: 'boss', label: 'Virar técnico', sub: 'No mesmo mundo, com o mesmo nome', strong: true, first: true, ok: 'Seguir' })}${button({ id: 'menu', act: 'menu', label: 'Voltar ao menu', ok: 'Voltar' })}</div></article></section>`;
    },
    act: { path: (_, p) => openPath(p), boss: () => { const r = K.becomeManager(run.c); if (!r.ok) flow.toast(r.message, { type: 'erro' }); run.step(); }, menu: () => run.leave() },
    scene: ({ s, path }) => {
      const club = s.clubs[0] && s.clubs[0].id;
      if (!path) return { ...vestiario(me(run, { club, pose: 'bracos_cruzados' }), club && teamOf(club), s.titles, upper(s.name)), cut: false };
      return { print: { kind: 'letras', lines: ['VALEU,', ...nameLines(s.name, 2)], box: [0.042, 0.08, 0.45, 0.9] }, models: [me(run, { club, pose: 'apresenta' })], view: 'corpo', side: -0.24, cut: false };
    },
  });
}

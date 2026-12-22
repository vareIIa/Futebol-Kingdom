// Pausa, intervalo e fim: a súmula do jogo com o campo atrás.
import { button, crest, sumula } from '../kit.js';
import { fixture } from './quick.js';

// Gols do relatório da partida com o nome de quem marcou, na ordem da tela. Quem
// marcou mais de um aparece uma vez só, com todos os minutos.
export function goalList(app) {
  const { match, order, teams } = app.session, rep = app.report();
  const nameOf = (team, id) => {
    const p = match.players.find((q) => q.pid === id);
    if (p && match.nameOf) return match.nameOf(p);
    const T = teams[team], who = [...(T.squad || []), ...(T.bench || [])].find((q) => q && q.id === id);
    return who ? who.name : '';
  };
  const list = (rep.events || []).filter((e) => e.type === 'goal' || e.type === 'own').map((e) => ({
    min: e.min, side: order.indexOf(e.team),
    name: nameOf(e.type === 'own' ? 1 - e.team : e.team, e.id) || teams[e.team].name,
    note: e.type === 'own' ? 'contra' : e.assist != null ? `passe de ${nameOf(e.team, e.assist)}` : '',
    own: e.type === 'own',
  }));
  const out = [];
  for (const g of list) {
    const same = out.find((o) => o.side === g.side && o.name === g.name && o.own === g.own);
    if (!same) { out.push(g); continue; }
    same.more = `${same.more ? `${same.more}, ` : ''}${g.min}’`;
    same.note = `${same.own ? 'contra, ' : ''}também aos ${same.more}`;
  }
  return out;
}

export function registerMatch(flow, app) {
  const sheet = (info, result = '') => {
    const b = app.board(), f = fixture(app.session.teams[app.session.order[0]], app.session.teams[app.session.order[1]]);
    return sumula({ left: { team: b.left, score: b.a }, right: { team: b.right, score: b.b }, info: [info, f.derby, f.place].filter(Boolean).join(' · '), goals: goalList(app), rows: b.rows, result });
  };
  const screen = (title, buttons, paper) => `<section class="tela tela-folha tela-sumula"><div class="lambe"><span class="caber" data-fit="10">${title}</span><div class="lambe-acoes" data-group="acoes" data-wrap>${buttons.map((o, i) => button({ ...o, act: o.id, first: i === 0, strong: i === 0 })).join('')}</div>${crest(app.session.teams[0], 150)}</div>${paper}</section>`;
  // As tintas são as do time do jogador.
  const theme = () => app.session.teams[0];
  const leaving = async (title, text, ok, run) => { if (await flow.confirm({ title, text, ok, cancel: 'Continuar jogando', danger: true })) run(); };

  // Partida pedida por outra parte do jogo (spec.context, a carreira): não dá para
  // recomeçar, e spec.quit = { label, title, text, ok, run() } diz o que é sair dela.
  const own = () => app.session.spec.context != null;
  const quitting = () => ({ label: 'Sair da partida', title: 'Sair da partida?', text: 'Ela não fica salva.', ok: 'Sair', run: app.quitToMenu, ...app.session.spec.quit });

  // Na carreira de jogador quem escala é o treinador: dá para ver, não para mudar.
  const team = () => ({ id: 'team', label: app.session.spec.lock ? 'Ver o time' : 'Mudar o time' });

  flow.add('pause', {
    render: () => screen('Pausa', [
      { id: 'resume', label: 'Continuar' }, team(), { id: 'options', label: 'Opções' }, ...(own() ? [] : [{ id: 'restart', label: 'Recomeçar partida' }]), { id: 'quit', label: quitting().label },
    ], sheet(`${app.session.live().minute} minutos jogados`)),
    act: {
      resume: () => app.resume(), team: () => flow.go('time'), options: () => flow.go('options'),
      restart: () => leaving('Recomeçar do zero?', 'O placar e os lances desta partida se perdem.', 'Recomeçar', app.restart),
      quit: () => { const q = quitting(); leaving(q.title, q.text, q.ok, q.run); },
    },
    back: () => app.resume(), start: () => app.resume(), theme,
  });

  // Carreira de jogador: ele saiu (troca ou cartão vermelho) e o jogo continua sem ele.
  flow.add('lockout', {
    render: ({ how }) => screen(how === 'red' ? 'Expulso' : 'Substituído', [
      { id: 'finish', label: 'Ir para o resultado', sub: 'O resto do jogo passa na hora' }, { id: 'resume', label: 'Assistir até o fim' },
    ], sheet(`${app.session.live().minute} minutos jogados`)),
    act: { finish: () => app.session.finishEarly(), resume: () => app.resume() },
    back: false, start: () => app.resume(), theme,
  });

  flow.add('halftime', {
    render: () => screen('Intervalo', [{ id: 'resume', label: 'Começar o segundo tempo' }, team(), { id: 'options', label: 'Opções' }], sheet('Fim do primeiro tempo')),
    act: { resume: () => app.resume(), team: () => flow.go('time'), options: () => flow.go('options') },
    back: false, start: () => app.resume(), theme,
  });

  flow.add('fulltime', {
    render: () => {
      const [a, b] = app.session.match.score;
      return screen(a > b ? 'Vitória' : a < b ? 'Derrota' : 'Empate', [{ id: 'again', label: 'Revanche' }, { id: 'teams', label: 'Trocar os times' }, { id: 'menu', label: 'Menu principal' }], sheet('Fim de jogo', 'Encerrada'));
    },
    act: { again: () => app.rematch(), teams: () => app.changeTeams(), menu: () => app.quitToMenu() },
    back: false, start: () => app.rematch(), theme,
  });
}

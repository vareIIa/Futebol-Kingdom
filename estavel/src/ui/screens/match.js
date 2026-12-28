// Pausa, intervalo e fim: a súmula do jogo com o campo atrás.
import { button, crest, esc, sumula } from '../kit.js';
import { fixture } from './quick.js';
import { modoDe, lugarDe } from '../../data/campos.js';
import { cabeca, sinal } from './online/pecas.js';
import { abrePainel } from './online/painel.js';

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
  const jogados = () => { const n = app.session.live().minute; return n === 1 ? '1 minuto jogado' : `${n} minutos jogados`; };
  const sheet = (info, result = '') => {
    const b = app.board(), C = app.session.match.campo, f = fixture(app.session.teams[app.session.order[0]], app.session.teams[app.session.order[1]]);
    const onde = C.pequeno ? [modoDe(C.modo).nome, lugarDe(C.lugar).nome] : [f.derby, f.place];
    return sumula({ left: { team: b.left, score: b.a }, right: { team: b.right, score: b.b }, info: [info, ...onde].filter(Boolean).join(' · '), goals: goalList(app), rows: b.rows, result });
  };
  // diz: uma frase entre o título e os botões, quando algo pede explicação. Online, no pé da
  // coluna vai a sala: quem está, o que cada um espera e a ligação.
  const screen = (title, buttons, paper, diz = '') => `<section class="tela tela-folha tela-sumula"><div class="lambe"><span class="caber" data-fit="10">${title}</span>${diz ? `<p class="lambe-diz">${esc(diz)}</p>` : ''}<div class="lambe-acoes" data-group="acoes" data-wrap>${buttons.map((o, i) => button({ ...o, act: o.id, first: i === 0, strong: i === 0 })).join('')}</div>${online() ? sala() : crest(app.session.teams[meu()], 150)}</div>${paper}</section>`;
  // As tintas são as do time do jogador.
  const meu = () => app.session.match.U.team, theme = () => app.session.teams[meu()];
  const leaving = async (title, text, ok, run) => { if (await flow.confirm({ title, text, ok, cancel: 'Continuar jogando', danger: true })) run(); };

  // Partida pedida por outra parte do jogo (spec.context, a carreira): não dá para
  // recomeçar, e spec.quit = { label, title, text, ok, run() } diz o que é sair dela.
  const own = () => app.session.spec.context != null;
  const quitting = () => ({ label: 'Sair da partida', title: 'Sair da partida?', text: 'Ela não fica salva.', ok: 'Sair', run: app.quitToMenu, ...app.session.spec.quit });

  // Na carreira de jogador quem escala é o treinador: dá para ver, não para mudar. Na quadra vão
  // todos, sem reserva: não há o que mudar.
  const team = () => (app.session.match.campo.pequeno ? [] : [{ id: 'team', label: app.session.spec.lock ? 'Ver o time' : 'Mudar o time' }]);

  // Online (app/online.js) ninguém recomeça nem escala no meio, e a bola só volta quando os dois quiserem.
  const online = () => app.online.atual;
  const segue = (label) => {
    const J = online();
    return { id: 'resume', label: J && J.quero ? `Esperando ${J.nome}` : label };
  };
  const sala = () => {
    const J = online(), pausa = J.parou && (J.parou.onde === 'pausa' || J.parou.onde === 'intervalo');
    const linha = (i) => {
      const eu = i === J.eu, quer = eu ? J.quero : J.eleQuer, longe = !eu && (J.so || (J.parou && J.parou.onde === 'sozinho') ? 'Saiu da partida' : !J.ligado ? 'Sem ligação' : J.fora ? 'Em outra janela' : '');
      return `<li class="${pausa && quer && !longe ? 'quer' : ''}">${cabeca(i)}<b>${esc(app.session.spec.gente[i].nome)}</b><small>${longe || (pausa ? (quer ? 'Pronto para voltar' : 'Na pausa') : eu ? 'Você' : 'Na partida')}</small></li>`;
    };
    return `<div class="lambe-sala"><ul>${linha(0)}${linha(1)}</ul>${sinal(J.sala)}</div>`;
  };
  // A sala inteira, com o código e o convite. Quem sai dela larga a partida.
  const verSala = () => abrePainel(flow, online().sala, { S: () => online().S, aoSair: () => online().deixaSala() });
  const botaoDaSala = () => (online() ? [{ id: 'sala', label: 'Sala', sub: `Código ${online().sala.codigo}` }] : []);
  const dizDoOutro = () => {
    const J = online();
    if (!J || J.so) return '';
    if (J.fora) return `${J.nome} está em outra aba ou janela.`;
    return J.quero ? 'A bola volta quando os dois quiserem.' : J.eleQuer ? `${J.nome} já quer voltar.` : J.parou && J.parou.quem === 1 - J.eu ? `Pausa pedida por ${J.nome}.` : 'A bola volta quando os dois quiserem.';
  };

  flow.add('pause', {
    render: () => {
      const J = online();
      return screen('Pausa', [
        segue('Continuar'), ...(J ? [] : team()), ...botaoDaSala(), { id: 'options', label: 'Opções' }, ...(own() || J ? [] : [{ id: 'restart', label: 'Recomeçar partida' }]), { id: 'quit', label: quitting().label },
      ], sheet(jogados()), dizDoOutro());
    },
    act: {
      resume: () => app.resume(), team: () => flow.go('time'), options: () => flow.go('options'), sala: verSala,
      restart: () => leaving('Recomeçar do zero?', 'O placar e os lances desta partida se perdem.', 'Recomeçar', app.restart),
      quit: () => { const q = quitting(); leaving(q.title, q.text, q.ok, q.run); },
    },
    back: () => app.resume(), start: () => app.resume(), theme,
  });

  // Carreira de jogador: ele saiu (troca ou cartão vermelho) e o jogo continua sem ele.
  flow.add('lockout', {
    render: ({ how }) => screen(how === 'red' ? 'Expulso' : 'Substituído', [
      { id: 'finish', label: online() && online().quero ? `Esperando ${online().nome}` : 'Ir para o resultado', sub: 'O resto do jogo passa na hora' }, { id: 'assiste', label: 'Assistir até o fim' },
    ], sheet(jogados()), online() ? 'Nenhum dos dois está mais em campo.' : ''),
    act: {
      finish: () => { if (online()) online().quer(); else app.session.finishEarly(); },
      assiste: () => { if (online()) online().assiste(); else app.resume(); },
    },
    back: false, start: () => { if (online()) online().assiste(); else app.resume(); }, theme,
  });

  flow.add('halftime', {
    render: () => screen('Intervalo', [segue('Começar o segundo tempo'), ...(online() ? [] : team()), ...botaoDaSala(), { id: 'options', label: 'Opções' }], sheet('Fim do primeiro tempo'), dizDoOutro()),
    act: { resume: () => app.resume(), team: () => flow.go('time'), options: () => flow.go('options'), sala: verSala },
    back: false, start: () => app.resume(), theme,
  });

  // Partida online parada por causa do outro: caiu, demora ou escondeu a aba. Volta sozinha.
  flow.add('espera', {
    render: () => {
      const J = online(), { ms, falta, caiu, fora, voltando } = J.espera, s = Math.floor(ms / 1000), { nome } = J;
      const diz = voltando ? `${nome} voltou e está alcançando a partida.` : caiu ? `A ligação com ${nome} caiu. Tentando de novo há ${s} s.` : fora ? `${nome} está em outra aba ou janela.` : `${nome} parou de responder há ${s} s.`;
      return screen('Esperando', [
        { id: 'so', label: `Seguir sem ${nome}`, sub: falta ? `Dá para escolher em ${falta} s` : 'A máquina joga no lugar, até o fim', off: falta ? 'Espere mais um pouco: a partida volta sozinha assim que der.' : '' },
        { id: 'quit', label: 'Sair da partida' },
      ], sheet(jogados()), diz);
    },
    act: { so: () => online().segueSo(), quit: () => { const q = quitting(); leaving(q.title, q.text, q.ok, q.run); } },
    back: false, start: () => {}, theme,
  });

  // O outro largou a partida (ou a sala).
  flow.add('sozinho', {
    render: () => screen('Ficou só', [{ id: 'so', label: `Seguir sem ${online().nome}`, sub: 'A máquina joga no lugar, e o placar continua' }, { id: 'fim', label: 'Encerrar a partida' }], sheet(jogados()), `${online().nome} saiu da partida.`),
    act: { so: () => online().segueSo(), fim: () => online()?.acaba('saiu') },
    back: false, start: () => online().segueSo(), theme,
  });

  flow.add('fulltime', {
    render: () => {
      const S = app.session.match.score, a = S[meu()], b = S[1 - meu()];
      return screen(a > b ? 'Vitória' : a < b ? 'Derrota' : 'Empate', [{ id: 'again', label: 'Revanche' }, { id: 'teams', label: 'Trocar os times' }, { id: 'menu', label: 'Menu principal' }], sheet('Fim de jogo', 'Encerrada'));
    },
    act: { again: () => app.rematch(), teams: () => app.changeTeams(), menu: () => app.quitToMenu() },
    back: false, start: () => app.rematch(), theme,
  });
}

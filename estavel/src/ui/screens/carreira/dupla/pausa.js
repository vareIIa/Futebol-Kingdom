// A sala por cima da carreira: os dois, o entrosamento, o código para voltar, e as saídas. E o
// convite para um programa da cidade. São diálogos: ligacao.js abre um, a tela de baixo continua.
import { button, dialog, esc } from '../../../kit.js';
import { plural, gauge, custas, money } from '../pecas.js';
import { vales } from '../vida/comum.js';
import { codigo, sinal } from '../../online/pecas.js';
import { atosDaSala } from '../../online/painel.js';
import { dizOnde, rosto } from './pecas.js';

// Por que o outro não está, por extenso (a espera também usa).
export const FALTA = { caiu: 'A ligação caiu e está voltando.', saiu: 'Saiu da sala. O código continua valendo.', fechou: 'A sala fechou.', mesa: 'Voltou para a sala.', campo: 'Segue em campo. O resultado chega quando o jogo acabar.' };

export function criaPausa(flow, app, run) {
  const { K } = run;

  function pessoa(D, ele) {
    const c = ele ? D.P.dele : run.c, p = c.players[c.me.id];
    return `<li>${rosto(run, ele, 6)}<span><b>${esc(p.name)}</b><small>${esc(K.POS[p.pos].label)}, geral ${p.ovr}</small><em>${ele ? esc(D.falta ? FALTA[D.falta] : dizOnde(D.presenca)) : 'Você'}</em></span></li>`;
  }
  // O que os dois já fizeram um pelo outro.
  function juntos() {
    const d = K.duplaView(run.c), n = d.passes, nome = esc(run.dupla.nome), passes = [n.meus && `${plural(n.meus, 'gol', 'gols')} de ${nome} com passe seu`, n.dele && `${plural(n.dele, 'gol seu', 'gols seus')} com passe de ${nome}`].filter(Boolean).join(' · ');
    return `${gauge({ label: 'Entrosamento', value: d.entrosa, note: d.label })}<p class="aparte">${d.jogos ? `${plural(d.jogos, 'jogo juntos', 'jogos juntos')}. ${passes || 'Nenhum passe virou gol ainda.'}` : 'O primeiro jogo juntos ainda não aconteceu.'}</p>`;
  }
  const saidas = (D) => (D.falta === 'fechou'
    ? button({ id: 'copia', act: 'copia', label: 'Seguir numa cópia só minha', sub: 'A de vocês fica guardada', ok: 'Seguir' })
    : button({ id: 'sala', act: 'sala', label: 'Voltar para a sala', sub: 'A carreira fica salva', ok: 'Voltar' }) + button({ id: 'conversa', act: 'conversa', label: 'Conversar', ok: 'Abrir' }));

  const telaPausa = {
    render: ({ D }) => `<div class="dialogo dialogo-largo dupla-pausa" role="dialog" aria-modal="true"><header><h2>Carreira em dupla</h2>${D.falta === 'fechou' ? '' : sinal(D.sala)}</header>
      <ul class="dupla-gente">${pessoa(D, false)}${pessoa(D, true)}</ul><div class="dupla-juntos">${juntos()}</div>
      ${D.falta === 'fechou' ? '<p class="aparte">Para continuar os dois, criem outra sala: a carreira aparece na mesa.</p>' : `<div class="dupla-codigo">${codigo(D.sala.codigo)}<div data-group="convite" data-geo>${button({ id: 'convida', act: 'painelConvida', label: 'Copiar convite', small: true, ok: 'Copiar' })}${button({ id: 'copiaCodigo', act: 'painelCopia', label: 'Copiar código', small: true, ok: 'Copiar' })}</div></div>`}
      <div class="dialogo-botoes" data-group="saidas" data-geo>${button({ id: 'segue', act: 'segue', label: 'Continuar', strong: true, first: true, ok: 'Continuar' })}${saidas(D)}${button({ id: 'menu', act: 'menu', label: 'Salvar e sair', ok: 'Sair' })}</div></div>`,
    act: {
      painelConvida: (el, { D }) => atosDaSala(D.sala, flow).painelConvida(), painelCopia: (el, { D }) => atosDaSala(D.sala, flow).painelCopia(),
      segue: () => flow.done(null), sala: (_, { D }) => D.sai('sala'), menu: (_, { D }) => D.sai('saiu'), copia: (_, { D }) => { flow.done(null); app.dupla.copia(D); },
      conversa: (_, { D }) => app.dupla.conversa(D),
    },
    backLabel: 'Continuar',
  };

  // Ele chamou para um programa: o que é, quanto custa e o que muda.
  const telaConvite = {
    render: ({ D, a, m }) => dialog({
      title: `${D.nome} chamou você`, wide: true,
      body: `<div class="dupla-convite">${rosto(run, true, 6)}<div><b>${esc(a.t)}${m ? `: ${esc(m.t.toLowerCase())}` : ''}</b><p>${esc(a.d)}</p><p class="num">${[a.cost ? money(a.cost) : '', a.folga ? `${vales(a.folga)} ${plural(a.folga, 'folga', 'folgas')}` : 'sem gastar folga'].filter(Boolean).join(' · ')}</p><p class="efeitos">${custas(m ? m.hints : a.hints)}</p></div></div>`,
      buttons: button({ id: 'vou', act: 'vou', label: 'Ir junto', strong: true, first: true, ok: 'Ir junto' }) + button({ id: 'nao', act: 'nao', label: 'Agora não', ok: 'Agora não' }),
    }),
    act: { vou: () => flow.done(true), nao: () => flow.done(false) }, back: () => flow.done(false), backLabel: 'Agora não',
  };
  return { telaPausa, telaConvite };
}

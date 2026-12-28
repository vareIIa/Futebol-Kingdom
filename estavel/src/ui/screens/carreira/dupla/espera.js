// As paradas que só existem em dupla: a espera pelo outro, e o dia em que um dos dois para.
import { button, esc, nameLines } from '../../../kit.js';
import { doll, me, narrow, plural, the } from '../pecas.js';
import { vales } from '../vida/comum.js';
import { copiaConvite } from '../../online/painel.js';
import { FALTA } from './pausa.js';
import { dizOnde, rosto } from './pecas.js';

// O que esta pessoa já decidiu, e o que falta para andar.
const QUIS = {
  toca: ['Semana marcada', 'Você quer jogar a semana do jeito que está no mural.'], resolve: ['Semana marcada', 'Você quer só o resultado da semana.'], vira: ['Semana fechada', 'Você já viu o resumo e quer seguir.'],
  larga: ['Adeus, mural', 'Você quer largar o mural e ir à peneira.'], espera: ['Esperar no bairro', 'Você quer recusar o que está na mesa.'], segue: ['Sem assinar', 'Você quer deixar as propostas para lá.'],
  assina: ['Você assinou', 'O clube só leva os dois: falta a outra assinatura.'],
};
const PRONTO = ['Sua semana está pronta', 'Quando os dois terminarem, a semana anda.'];
const VOLTAR = { assina: 'Rasgar a minha assinatura', larga: 'Ficar no mural', undefined: 'Ainda não terminei' };

export function registerEspera(flow, app, run) {
  const { K } = run;

  function dele(D) {
    const v = D.P.dele, n = v.me.life.free, na = v.queue[0], semana = na && na.type === 'week' && !na.pronto;
    if (D.falta) return `<p class="alerta"><b>${esc(D.nome)} não está aqui.</b> ${FALTA[D.falta]}</p>`;
    return `<div class="dupla-dele">${rosto(run, true, 6)}<div><b>${esc(D.nome)}</b><p>${esc(dizOnde(D.presenca))}</p>${semana ? `<small>${vales(n)} ${n ? plural(n, 'folga por gastar', 'folgas por gastar') : 'sem folgas'}</small>` : ''}</div></div>`;
  }
  const enquanto = () => (run.c.clubId ? `<div class="dupla-enquanto" data-group="enquanto" data-geo>${[['tabela', 'Campeonato'], ['calendario', 'Calendário'], ['noticias', 'Notícias']].map(([id, label]) => button({ id, act: 'consulta', label, small: true, ok: 'Abrir', data: { tela: `car-${id}` } })).join('')}</div>` : '');
  function acoes(s, D) {
    const volta = s.volta ? button({ id: 'volta', act: 'volta', label: VOLTAR[s.quer] || 'Voltar atrás', first: true, ok: 'Voltar atrás' }) : '';
    if (!D.falta) return volta + button({ id: 'conversa', act: 'conversa', label: 'Conversar', first: !s.volta, ok: 'Abrir' });
    return volta + (D.falta === 'fechou' ? '' : button({ id: 'convida', act: 'convida', label: 'Copiar convite', strong: true, first: !s.volta, ok: 'Copiar' }))
      + button({ id: 'copia', act: 'copia', label: 'Seguir numa cópia só minha', sub: 'A de vocês fica guardada', ok: 'Seguir' });
  }

  run.stop('espera', 'car-espera', {
    music: 'meio',
    releia: () => {},
    render: ({ s }) => {
      const D = run.dupla, [t, d] = s.quer ? QUIS[s.quer] : PRONTO;
      return `<section class="tela tela-espera"><div></div><article class="folha papel"><header><h2>${esc(t)}</h2><span>${esc(s.date.label)}</span></header><p class="dupla-porque">${esc(d)}</p>
        ${dele(D)}${enquanto()}<div class="dupla-acoes" data-group="acoes">${acoes(s, D)}</div></article></section>`;
    },
    act: {
      volta: () => { const r = K.naoTerminei(run.c); if (!r.ok) flow.toast(r.message, { type: 'info' }); run.step(); },
      consulta: (el) => flow.go(el.dataset.tela), conversa: () => app.dupla.conversa(run.dupla), convida: () => copiaConvite(flow, run.dupla.sala), copia: () => app.dupla.copia(run.dupla),
    },
    backLabel: 'Sala',
    scene: ({ s }) => {
      const D = run.dupla, eles = [me(run, { pose: s.quer === 'assina' ? 'apresenta' : 'bracos_cruzados', x: D.falta ? 0 : -0.3, yaw: D.falta ? 0 : 0.18 })];
      if (!D.falta) eles.push(doll(run, D.P.dele.me.id, { pose: 'maos_cintura', x: 0.32, z: -0.3, yaw: -0.25 }));
      return { print: { kind: 'letras', lines: ['FALTA', ...nameLines(D.nome, 1)], box: [0.042, 0.07, 0.6, 0.9] }, models: eles, view: 'corpo', side: narrow() ? -0.34 : -0.27, zoom: narrow() ? 0.72 : 0.94, cut: false };
    },
  }, 'player');

  // ---------- um dos dois parou ----------

  run.stop('sozinho', 'car-sozinho', {
    music: 'meio',
    render: ({ s }) => {
      const d = K.duplaView(run.c), clube = run.c.clubId;
      return `<section class="tela tela-espera"><div></div><article class="folha papel"><header><h2>${esc(s.por)} parou</h2><span>${esc(s.date.label)}</span></header>
        <p class="dupla-porque">${d.jogos ? `Foram ${plural(d.jogos, 'jogo', 'jogos')} lado a lado. ` : ''}A chuteira ficou no gancho${clube ? `, e ${esc(the(clube))} ainda conta com você` : ''}. Daqui em diante, a carreira é só sua.</p>
        <div class="dupla-acoes" data-group="acoes">${button({ id: 'segue', act: 'segue', label: 'Seguir sozinho', strong: true, first: true, ok: 'Seguir' })}</div></article></section>`;
    },
    act: { segue: () => app.dupla.copia(run.dupla, run.slot) }, start: () => app.dupla.copia(run.dupla, run.slot), startLabel: 'Seguir sozinho', backLabel: 'Sala',
    scene: ({ s }) => ({ print: { kind: 'letras', lines: ['OBRIGADO', ...nameLines(s.por, 1)], box: [0.042, 0.07, 0.6, 0.9] }, models: [me(run, { pose: 'bola_no_braco', x: -0.4 }), doll(run, run.dupla.P.dele.me.id, { pose: 'maos_cintura', x: 0.42, z: -0.2 })].filter(Boolean), view: 'corpo', side: -0.19, cut: false }),
  }, 'player');

  // O relatório da partida está a caminho.
  flow.add('car-fecha-sumula', { back: false, render: () => '<section class="tela tela-fecha"><p class="tira papel"><b>Fechando a súmula</b></p></section>', theme: () => run.team });
}

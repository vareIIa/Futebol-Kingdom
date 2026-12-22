// Central da semana: uma tela com seis abas. Cada aba é um módulo com
//   html(p) · act · adjust(chave, dir, p) · focus(id, p) · extra(p, el) · mount, tick
//   theme(p) · scene(p)
// e a central junta as ações, põe a faixa de cima e segue a semana no Start.
import { topo, money, goLabel } from '../pecas.js';
import { button, dialog } from '../../../kit.js';
import { weekTab } from './semana.js';
import { trainTab } from './treino.js';
import { selfTab } from './voce.js';
import { dealTab } from './contrato.js';
import { leagueTab, newsTab } from './campeonato.js';

const LABELS = { semana: 'Semana', treino: 'Treino', voce: 'Você', contrato: 'Contrato', campeonato: 'Campeonato', noticias: 'Notícias' };

export function registerCentral(flow, app, run) {
  const { K } = run;
  const go = () => { K.advance(run.c); run.step(); };
  const ctx = { flow, app, run, K, go, skip };
  const tabs = { semana: weekTab(ctx), treino: trainTab(ctx), voce: selfTab(ctx), contrato: dealTab(ctx), campeonato: leagueTab(ctx), noticias: newsTab(ctx) };
  const at = (p) => tabs[p.tab];
  const call = (name) => (...a) => { const t = at(a[a.length - 1]); return t[name] ? t[name](...a) : undefined; };

  // Pular adiante sem jogar: escolhas sensatas e parada no que só o usuário decide.
  async function skip() {
    const to = await flow.modal({
      render: () => dialog({ title: 'Pular até', text: 'As semanas passam sozinhas: treino mantido, jogos simulados e escolhas de bom senso. Para antes se chegar algo que só você decide.',
        buttons: button({ id: 'temporada', act: 'to', label: 'Fim da temporada', first: false }) + button({ id: 'jogo', act: 'to', label: 'Dia do próximo jogo', first: true }) }),
      act: { to: (el) => flow.done(el.dataset.nav) },
    });
    if (to) run.skip(to);
  }

  run.stop('week', 'car-semana', {
    enter: (p) => { p.tab = p.tab || 'semana'; p.t = 0; },
    tabs: (p) => {
      const n = { contrato: run.c.me.offers.length, voce: K.marksView(run.c).filter((m) => m.ready).length };
      return { items: Object.keys(LABELS).map((id) => ({ id, label: LABELS[id] + (n[id] ? ` (${n[id]})` : '') })), current: p.tab };
    },
    tab: (id, p) => { p.tab = id; p.t = 0; },
    render: (p) => `<section class="tela tela-central central-${p.tab}">${topo(run, { money: money(run.c.me.cash), date: p.s.date.label })}${at(p).html(p)}</section>`,
    act: Object.assign({ go, skip }, ...Object.values(tabs).map((t) => t.act || {})),
    adjust: (key, dir, p) => at(p).adjust(key, dir, p),
    focus: (id, p, el) => { if (at(p).focus) at(p).focus(id, p, el); },
    mount: (p, el) => { if (at(p).mount) at(p).mount(p, el); },
    tick: (dt, p) => { if (at(p).tick && !(flow.wipe && !flow.wipe.done)) at(p).tick(dt, p); },
    // No teclado o Start é o próprio Enter: fora da aba Semana, seguir tem tecla à parte.
    extra: (p, el) => ({ west: { label: 'Pular semanas', run: skip }, ...(flow.family === 'keyboard' && p.tab !== 'semana' && !flow.idle ? { north: { label: goLabel(p.hub), run: go } } : {}), ...(at(p).extra ? at(p).extra(p, el) : {}) }),
    start: go, startLabel: (p) => goLabel(p.hub),
    // Voltar numa aba leva à semana; na semana, salva e sai.
    back: (p) => { if (p.tab === 'semana') { run.leave(); return; } flow.setTab('semana'); },
    backLabel: (p) => (p.tab === 'semana' ? 'Salvar e sair' : 'Semana'),
    theme: (p) => (at(p).theme ? at(p).theme(p) : run.team),
    scene: call('scene'),
  }, 'player');
}

// Central da semana: uma tela com sete abas. Cada aba é um módulo com
//   html(p) · act · adjust(chave, dir, p) · focus(id, p) · extra(p, el) · mount, tick
//   back(p): true se voltou um passo dentro dela · voltar: o nome disso na barra
//   theme(p) · scene(p)
// e a central junta as ações, põe a faixa de cima e segue a semana no Start.
import { topo, money, goLabel } from '../pecas.js';
import { button, dialog } from '../../../kit.js';
import { weekTab } from './semana.js';
import { trainTab } from './treino.js';
import { selfTab } from './voce.js';
import { dealTab } from './contrato.js';
import { leagueTab } from './campeonato.js';
import { cityTab } from '../vida/cidade.js';
import { phoneTab } from '../vida/celular.js';

const LABELS = { semana: 'Semana', cidade: 'Cidade', celular: 'Celular', treino: 'Treino', voce: 'Você', contrato: 'Contrato', campeonato: 'Campeonato' };

export function registerCentral(flow, app, run) {
  const { K } = run;
  const go = () => { K.advance(run.c); run.step(); };
  const ctx = { flow, app, run, K, go, skip };
  const tabs = { semana: weekTab(ctx), cidade: cityTab(ctx), celular: phoneTab(ctx), treino: trainTab(ctx), voce: selfTab(ctx), contrato: dealTab(ctx), campeonato: leagueTab(ctx) };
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
    chama: true,
    // run.aba: onde a central reabre depois de uma cena que começou na cidade ou no celular.
    enter: (p) => { p.tab = p.tab || run.aba || 'semana'; run.aba = null; p.hub = K.hub(run.c); p.t = 0; if (run.semana !== p.s.week) { run.semana = p.s.week; run.lugar = null; } },
    releia: (p) => p.tab === 'cidade', // em dupla, o mapa mostra onde o outro anda; o resto da semana é de cada um
    tabs: (p) => {
      const L = K.lifeView(run.c), n = { cidade: L.free && L.waiting.length, celular: L.unread, contrato: run.c.me.offers.length, voce: K.marksView(run.c).filter((m) => m.ready).length };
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
    // Em dupla não se pula: quase tudo que vem é dos dois.
    extra: (p, el) => ({ ...(run.dupla ? null : { west: { label: 'Pular semanas', run: skip } }), ...(flow.family === 'keyboard' && !['semana', 'celular'].includes(p.tab) && !flow.idle ? { north: { label: goLabel(p.hub), run: go } } : {}), ...(at(p).extra ? at(p).extra(p, el) : {}) }),
    // No celular, confirmar é só ler e responder: a semana não anda dali.
    start: (p) => { if (p.tab !== 'celular') go(); }, startLabel: (p) => (p.tab === 'celular' ? '' : goLabel(p.hub)),
    // Voltar numa aba leva à semana; na semana, salva e sai.
    back: (p) => { if (at(p).back && at(p).back(p)) return; if (p.tab === 'semana') run.leave(); else flow.setTab('semana'); },
    backLabel: (p) => (at(p).voltar && at(p).voltar(p)) || (p.tab === 'semana' ? 'Salvar e sair' : 'Semana'),
    theme: (p) => (at(p).theme ? at(p).theme(p) : run.team),
    scene: call('scene'),
  }, 'player');
}

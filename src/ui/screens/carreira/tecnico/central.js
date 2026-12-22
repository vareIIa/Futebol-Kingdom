// A central do técnico: uma tela só, com uma aba para cada parte do trabalho. Cada aba
// é um objeto com o formato de flow.add (menos tabs e back) e mora num arquivo próprio;
// aqui fica o que é igual em todas: a faixa de cima, seguir a semana e o voltar.
// Os nomes em act não podem se repetir entre abas.
import { topo, goLabel } from '../pecas.js';
import { abaSemana } from './semana.js';
import { abaTime } from './time.js';
import { abaElenco } from './elenco.js';
import { abaMercado } from './mercado.js';
import { abaClube } from './clube.js';
import { abaCampeonato } from './campeonato.js';

export function registerCentral(flow, app, run) {
  const { K } = run;
  const abas = [abaSemana, abaTime, abaElenco, abaMercado, abaClube, abaCampeonato].map((f) => f(flow, app, run));
  const at = (p) => abas.find((a) => a.id === p.tab) || abas[0];
  const pass = (name, none) => (...a) => { const t = at(a.find((x) => x && x.central)); return t[name] ? t[name](...a) : none; };

  run.advance = () => {
    const r = K.advance(run.c);
    if (r && r.ok === false) flow.toast(r.message, { type: 'erro' }); else run.step();
  };
  const change = (id, p) => { const t = at(p); if (t.leave) t.leave(p); p.tab = id; if (at(p).enter) at(p).enter(p); };
  // Um aviso da central leva direto à aba (e ao ponto dela) que resolve o assunto.
  run.goTab = (id, more = {}) => { const p = flow.params; if (!p.central) return; Object.assign(p, more); change(id, p); flow.refresh(); if (at(p).start) flow.panel.focusId(at(p).start(p)); };

  run.stop('week', 'car-tecnico', {
    enter: (p, back) => { p.central = true; p.tab = p.tab || 'semana'; if (at(p).enter) at(p).enter(p, back); },
    leave: (p) => { if (at(p).leave) at(p).leave(p); },
    tabs: (p) => ({ items: abas.map(({ id, label }) => ({ id, label })), current: p.tab }),
    tab: change,
    render: (p) => {
      const H = (p.hub = K.hub(run.c));
      return `<section class="tela tela-central tecnico tecnico-${p.tab}">${topo(run, { money: K.money(H.boss.club.money), date: H.date.label })}${at(p).render(p)}</section>`;
    },
    mount: pass('mount'), tick: pass('tick'), focus: pass('focus'), adjust: pass('adjust'), page: pass('page', false),
    extra: pass('extra', {}), theme: (p) => (at(p).theme ? at(p).theme(p) : run.team), scene: pass('scene', null),
    act: Object.assign({}, ...abas.map((a) => a.act)),
    start: run.advance, startLabel: (p) => goLabel(p.hub),
    // Voltar numa aba leva à semana; na semana, salva e sai.
    back: (p) => { if (p.tab === 'semana') { run.leave(); return; } flow.setTab('semana'); },
    backLabel: (p) => (p.tab === 'semana' ? 'Salvar e sair' : 'Semana'),
  }, 'manager');
}

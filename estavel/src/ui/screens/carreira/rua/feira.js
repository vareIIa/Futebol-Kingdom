// A feira de sábado: o pouco que se compra antes do contrato, e o que cada coisa muda.
import { item, describe } from '../../../kit.js';
import { temaDaHora } from '../../../palco.js';
import { money } from '../pecas.js';
import { eu } from '../vida/elenco.js';

export function registerFeira(flow, app, run) {
  const { K } = run;
  const linha = (q, i, l) => item({
    id: `f:${q.id}`, first: q === l.find((x) => x.can), act: 'compra', title: q.nome, sub: q.efeito, off: q.can ? null : `${q.why}.`, ok: q.id === 'casa' ? 'Ajudar' : 'Comprar', data: { id: q.id, desc: q.desc },
    end: q.tem ? '<em class="selo-meu">Seu</em>' : `<span class="num">${money(q.preco)}</span>`,
  });

  run.screen('car-feira', {
    music: 'meio',
    render: () => `<section class="tela tela-feira"><div></div><article class="folha papel"><header><h2>Feira de sábado</h2><span>Você tem<br>${money(run.c.me.cash)}</span></header>
      <div data-group="feira" data-wrap>${K.feiraView(run.c).map(linha).join('')}</div>${describe()}</article></section>`,
    act: {
      compra: (el) => {
        const r = K.compraNaFeira(run.c, el.dataset.id);
        flow.toast(r.message, { type: r.ok ? 'ok' : 'erro' });
        if (r.ok) { run.save(); flow.refresh(); flow.dress(); }
      },
    },
    sons: { compra: 'stamp' },
    theme: () => temaDaHora('manha'),
    scene: () => ({ print: { kind: 'lugar', id: 'padaria', hora: 'manha', paisagem: 'cidade', semente: 4 }, models: [eu(run, { pose: 'bracos_cruzados' })], view: 'corpo', side: -0.29, cut: false }),
  });
}

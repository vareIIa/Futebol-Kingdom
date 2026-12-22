// O que o técnico pode fazer com um jogador, do seu elenco ou dos outros. A ficha
// (consultas/ficha.js) mostra a lista; o mercado usa as mesmas funções.
import { button, dialog, selector, describe } from '../../../kit.js';
import { plural } from '../pecas.js';

// Passo redondo para mexer em dinheiro: perto de 5% do valor, em 1, 2 ou 5.
export function moneyStep(v) {
  const raw = Math.max(500, v * 0.05), e = 10 ** Math.floor(Math.log10(raw)), k = raw / e;
  return (k < 1.5 ? 1 : k < 3.5 ? 2 : k < 7.5 ? 5 : 10) * e;
}
export const stepMoney = (v, dir, n = 1) => { for (let i = 0; i < n; i++) { const s = moneyStep(dir > 0 ? v : v * 0.96); v = Math.max(0, Math.round((v + dir * s) / s) * s); } return v; };

export function registerActions(flow, app, run) {
  const { K } = run;
  const told = (r) => { flow.toast(r.message, { type: r.ok ? 'ok' : 'erro' }); if (r.ok) run.save(); flow.refresh(); };

  // Vender por quanto, ou emprestar.
  async function list(p) {
    const st = { kind: 0, price: p.value };
    const go = await flow.modal({
      render: () => dialog({ title: `${p.name} à venda`, text: 'As propostas chegam nas semanas de janela. Quem não é reserva costuma não gostar da notícia.',
        body: `<div class="venda" data-group="venda">${selector({ id: 'kind', label: 'Negócio', value: ['Vender', 'Emprestar'][st.kind], at: st.kind, count: 2, first: true })}${st.kind ? '' : selector({ id: 'price', label: 'Pedir', value: K.money(st.price), desc: `Valor de mercado: ${K.money(p.value)}.` })}</div>${describe()}`,
        buttons: button({ id: 'ok', act: 'ok', label: 'Pôr na lista', strong: true }) + button({ id: 'no', act: 'no', label: 'Cancelar' }) }),
      adjust: (key, dir) => { if (key === 'kind') st.kind = 1 - st.kind; else st.price = stepMoney(st.price, dir); },
      act: { ok: () => flow.done(true), no: () => flow.done(false) },
    });
    if (go) told(K.setListed(run.c, p.id, st.kind ? { loan: true } : { price: st.price }));
  }
  async function letGo(p) {
    const cost = K.releaseCost(run.c, p.id);
    if (await flow.confirm({ title: `Dispensar ${p.name}?`, text: `A rescisão custa ${K.money(cost)}, e ele vai embora na hora. Não dá para desfazer.`, ok: 'Dispensar', cancel: 'Ficar com ele', danger: true })) {
      const r = K.release(run.c, p.id);
      if (r.ok) { run.save(); flow.toast(r.message, { type: 'ok' }); flow.back(); } else told(r);
    }
  }
  run.scoutPlayer = (id) => told(K.scout(run.c, id));
  run.wishPlayer = (id, on) => { K.wish(run.c, id, on); run.save(); flow.refresh(); };

  // Lista de ações para a ficha. off: o motivo de não dar agora.
  run.playerActions = (p) => {
    const c = run.c;
    if (run.mode !== 'manager' || !c.clubId || !c.players[p.id]) return [];
    if (p.clubId === c.clubId) {
      const loan = p.loanFrom ? 'Ele está emprestado: o contrato é com o outro clube.' : null;
      return [
        { id: 'renovar', label: 'Renovar o contrato', sub: `acaba em ${p.until}`, off: loan, act: () => flow.go('car-mesa', { id: p.id, renew: true }) },
        p.listed ? { id: 'lista', label: 'Tirar da lista', act: () => told(K.setListed(c, p.id, null)) } : { id: 'lista', label: 'Pôr à venda', off: loan, act: () => list(p) },
        { id: 'dispensar', label: 'Dispensar', off: loan, act: () => letGo(p) },
      ];
    }
    const S = K.scoutView(c), job = S.jobs.find((j) => j.id === p.id), D = K.dealView(c, p.id), shut = D.blocked && D.blockedLoan ? D.blocked : null;
    return [
      { id: 'proposta', label: 'Fazer proposta', sub: shut ? '' : p.clubId ? `pedem perto de ${K.money(p.price)}` : 'está sem clube', off: shut, act: () => flow.go('car-mesa', { id: p.id }) },
      { id: 'observar', label: job ? 'Em observação' : 'Mandar observador', sub: job ? plural(job.left, 'relatório a caminho', 'relatórios a caminho') : plural(S.free, 'observador livre', 'observadores livres'), off: p.known >= 3 ? 'A ficha dele já está completa.' : job ? 'Já tem um observador nesse caso.' : S.free ? null : 'Os três observadores estão na estrada.', act: () => run.scoutPlayer(p.id) },
      { id: 'interesse', label: p.wish ? 'Tirar da caderneta' : 'Anotar na caderneta', act: () => run.wishPlayer(p.id, !p.wish) },
    ];
  };
}

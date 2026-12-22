// Aba Contrato: o papel em vigor à vista e o que dá para pedir ao clube e ao técnico.
import { esc, item, crest } from '../../../kit.js';
import { me, teamOf, money, ofThe } from '../pecas.js';
import { clauses, clauseList, contractPaper } from './papel.js';

export const dealTab = ({ flow, run, K }) => {
  const say = (r) => { flow.toast(r.message, { type: r.ok ? 'ok' : 'erro', seconds: 5 }); run.save(); flow.refresh(); };
  const request = (kind, title, text, ok) => async () => { if (await flow.confirm({ title, text, ok, danger: true })) say(K.askOut(run.c, kind)); };

  const ask = (id, label, sub, off = null, first = false) => item({ id, act: id, title: label, sub, off, first, ok: 'Pedir', cls: 'pedido' });

  return {
    html: () => {
      const c = run.c, m = K.meView(c), p = m.player, k = m.contract, loan = !!p.loanFrom, ch = K.chanceView(c), coach = K.clubCard(c, c.clubId).coach;
      const paper = contractPaper({
        clubId: loan ? p.loanFrom.id || p.loanFrom : c.clubId, kind: `Contrato de ${p.fullName || p.name}`, sign: p.fullName || p.name, seal: true,
        body: clauseList(clauses({ ...k, kind: 'vigor', years: k.until - c.year + 1, luvas: 0, bonusLabel: 'por participação em gol' }, K).filter(([id]) => id !== 'luvas' && id !== 'years').concat([['until', 'Vai até', `o fim de ${k.until}`, '']])),
      });
      const offers = K.myOffers(c);
      return `<div class="acordo">${paper}</div>
        <aside class="folha papel acordo-lado">
          ${offers.length ? `<section data-group="mesa"><h2 class="secao">Na mesa</h2>${offers.map((o) => item({ id: `of:${o.id}`, act: 'offer', data: { offer: o.id }, media: crest(teamOf(o.club.id), 44), title: o.club.name, sub: `${o.kindLabel}, ${o.roleLabel.toLowerCase()}`, end: money(o.wage), ok: 'Ler a proposta' })).join('')}</section>` : ''}
          <section data-group="pedidos"><h2 class="secao">Com o técnico</h2>
            ${ask('chance', 'Cobrar uma chance', ch.can ? `${ch.odds}. ${ch.desc}` : ch.why, ch.can ? null : ch.why)}
            <h2 class="secao">Com a diretoria</h2>
            ${ask('renew', 'Pedir renovação', `Seu contrato vai até ${k.until}`, null, !ch.can && !offers.length)}
            ${m.wantOut ? ask('stay', 'Retirar o pedido de saída', m.wantOut === 'transferencia' ? 'Você pediu para ser vendido' : 'Você pediu para ser emprestado')
              : ask('leave', 'Pedir para ser vendido', `Técnico e torcida ${ofThe(c.clubId)} não vão gostar`) + ask('loan', 'Pedir empréstimo', 'Para jogar mais em outro clube por um tempo')}</section>
          <p class="aparte">Quem treina e escala: <b>${esc(coach)}</b>. Para ele você é ${esc(K.ROLES[k.role].label.toLowerCase())}.</p></aside>`;
    },
    act: {
      offer: (el) => flow.go('car-negocio', { id: el.dataset.offer }),
      chance: () => say(K.askChance(run.c)),
      renew: () => say(K.askRenewal(run.c)),
      stay: () => say(K.askOut(run.c, null)),
      leave: request('transferencia', 'Pedir para sair?', 'Aumenta a chance de propostas na próxima janela, mas a confiança do técnico e a torcida caem na hora.', 'Pedir'),
      loan: request('emprestimo', 'Pedir empréstimo?', 'Se aparecer um clube onde você jogue mais, a proposta chega na próxima janela.', 'Pedir'),
    },
    scene: () => ({ models: [me(run, { pose: 'bracos_cruzados' })], view: 'corpo', side: -0.385, cut: false }),
  };
};

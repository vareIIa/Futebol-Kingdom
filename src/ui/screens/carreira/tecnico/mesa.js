// A mesa de negociação: do outro lado, primeiro o diretor do clube e depois o jogador;
// na mesa, os cafezinhos que a paciência deles ainda aguenta. Serve à compra, ao
// empréstimo, a quem está sem clube e à renovação.
//
//   flow.go('car-mesa', { id })               contratar
//   flow.go('car-mesa', { id, renew: true })  renovar com quem já é do clube
import { button, selector, describe, crest, photo, nameLines, esc } from '../../../kit.js';
import { Signing } from '../../../assinar.js';
import { teamOf, doll, the, ofThe, plural } from '../pecas.js';
import { terno } from '../cenario.js';
import { shown } from '../consultas/comum.js';
import { playerCarta } from '../consultas/ficha.js';
import { stepMoney } from './acoes.js';

const CUP = '<svg viewBox="0 0 44 40" aria-hidden="true"><path class="xicara" d="M6 14h26v10a10 10 0 0 1-10 10h-6A10 10 0 0 1 6 24zM32 17h4a4.5 4.5 0 0 1 0 9h-4.5M2 38h34"/><path class="vapor" d="M14 10c-3-3 3-4 0-8M23 10c-3-3 3-4 0-8"/></svg>';
export const cups = (left, max = 3) => `<div class="cafes" title="Paciência: ${left} de ${max}">${Array.from({ length: max }, (_, i) => `<span class="${i < left ? 'cheia' : 'vazia'}">${CUP}</span>`).join('')}<small>${left > 1 ? `${left} cafezinhos de paciência` : left === 1 ? 'último cafezinho' : 'a paciência acabou'}</small></div>`;

const OPEN = ['Puxe uma cadeira. Café?', 'O preço dele subiu desde que você ligou.', 'Meu presidente disse para eu nem abrir a porta. Entre.', 'Não está à venda. Mas pode falar.'];

export function registerMesa(flow, app, run) {
  const { K } = run;
  const budget = () => K.finances(run.c);

  // Condições iniciais: as que ele aceitaria, no papel mais importante que topa.
  function terms(p) {
    const P = p.P, D = p.demand = K.demandOf(run.c, p.id), open = D.roles.filter((r) => r.wage);
    if (p.renew) { const R = K.renewDemand(run.c, p.id); p.T = { role: P.role, years: D.years, wage: R.wage || P.wage, luvas: 0 }; return; }
    const r = open.find((x) => x.role === 'titular') || open[0] || { role: 'titular', wage: D.fair };
    p.T = { role: r.role, years: D.years, wage: p.kind === 'emprestimo' ? P.wage : r.wage, luvas: 0 };
  }
  const say = (p, text, mood = '') => { p.line = text; p.mood = mood; };

  function toPlayer(p, text) {
    p.step = 'jogador'; p.left = 3; p.ask = 0; terms(p);
    say(p, text, 'bom');
  }

  // ---------- o papel ----------

  // Régua da conversa: a minha oferta e o pedido deles na mesma linha.
  function ruler(mine, ask, theirs = 'Eles pedem') {
    const max = Math.max(mine, ask) * 1.18 || 1, at = (v) => `${((v / max) * 100).toFixed(1)}%`;
    return `<div class="regua-preco"><i class="minha" style="left:${at(mine)}"><b>${esc(K.money(mine))}</b>você</i>${ask ? `<i class="deles" style="left:${at(ask)}"><b>${esc(K.money(ask))}</b>${theirs}</i>` : ''}<em style="width:${at(mine)}"></em></div>`;
  }
  const facts = (list) => `<dl class="dados">${list.filter(Boolean).map(([a, b]) => `<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>`;

  function withClub(p) {
    const P = p.P, B = budget(), loan = p.kind === 'emprestimo', off = loan ? p.D.blockedLoan : p.D.blocked, warn = loan ? p.D.warnLoan : p.D.warn, ask = p.ask || P.price;
    return `<div data-group="termos">${selector({ id: 'kind', label: 'Negócio', value: loan ? 'Empréstimo até o fim do ano' : 'Compra', at: loan ? 1 : 0, count: 2, desc: off || (loan ? `Sem passe. Você paga o salário: ${K.money(P.wage)} por mês.` : 'Eles liberam o jogador e você acerta o contrato com ele.') })}
        ${loan ? '' : selector({ id: 'fee', label: 'Sua oferta', value: K.money(p.fee), first: true, desc: flow.family === 'keyboard' ? 'PgUp e PgDn pulam de cinco em cinco passos.' : 'Os gatilhos pulam de cinco em cinco passos.' })}</div>
      ${loan ? '' : ruler(p.fee, ask, p.ask ? 'eles pedem' : 'valor estimado')}
      ${facts([['Para contratações', K.money(B.transfer)], !loan && ['Sobraria', K.money(B.transfer - p.fee)], P.until && ['Contrato dele', `até ${P.until}`], P.release && ['Multa', K.money(P.release)]])}
      <div class="mesa-acoes" data-group="acoes">${button({ id: 'offer', act: 'offer', label: loan ? 'Pedir emprestado' : 'Fazer a proposta', strong: true, off, first: loan })}${p.ask && !loan ? button({ id: 'pay', act: 'pay', label: `Pagar ${K.money(p.ask)}`, off: p.ask > B.transfer ? `A diretoria só libera ${K.money(B.transfer)}.` : null }) : ''}</div>${off || warn ? `<p class="mesa-porque">${esc(off || warn)}</p>` : ''}`;
  }
  function withPlayer(p) {
    const P = p.P, T = p.T, B = budget(), loan = p.kind === 'emprestimo', roles = p.demand.roles, ri = roles.findIndex((r) => r.role === T.role), role = roles[ri], room = K.wageRoom(run.c, p.renew ? p.id : null);
    const no = !p.renew && !loan && role && !role.wage;
    return `<div data-group="termos">${selector({ id: 'role', label: 'Papel no time', value: K.ROLES[T.role].label, at: ri, count: roles.length, desc: no ? 'Ele não aceita vir para isso.' : K.ROLES[T.role].desc })}
        ${loan ? '' : `${selector({ id: 'years', label: 'Duração', value: plural(T.years, 'ano', 'anos'), at: T.years - 1, count: 5, desc: `Até dezembro de ${run.c.year + T.years}.` })}
        ${selector({ id: 'wage', label: 'Salário por mês', value: K.money(T.wage), first: true, desc: `Quem joga o que ele joga ganha perto de ${K.money(p.demand.fair)}.` })}
        ${selector({ id: 'luvas', label: 'Luvas', value: T.luvas ? K.money(T.luvas) : 'Sem luvas', desc: 'Um cheque na assinatura faz aceitar um salário menor.' })}`}</div>
      ${loan ? '' : ruler(T.wage, p.ask || (p.renew ? P.wage : 0), p.ask ? 'ele pede' : 'ganha hoje')}
      ${facts([['Cabe na folha', `${K.money(room)} por mês`], !loan && ['Para luvas', K.money(Math.max(0, B.transfer - (p.D.fee || 0)))], p.renew && ['Contrato atual', `até ${P.until}`], p.fee && !p.renew && !loan && ['Acertado com o clube', K.money(p.fee)]])}
      <div class="mesa-acoes" data-group="acoes">${button({ id: 'sign', act: 'sign', label: loan ? 'Fechar o empréstimo' : p.renew ? 'Oferecer a renovação' : 'Oferecer o contrato', strong: true, first: loan })}${p.ask ? button({ id: 'accept', act: 'accept', label: `Dar ${K.money(p.ask)}` }) : ''}</div>`;
  }
  const signed = (p) => `<div class="mesa-assinado">${playerCarta(p.P, { w: 38, seal: { center: p.renew ? 'RENOVADO' : 'REGISTRADO' } })}<p class="mesa-numero">${esc(p.line)}</p>
      <div class="mesa-acoes" data-group="acoes">${button({ id: 'leave', act: 'leave', label: 'Voltar ao trabalho', strong: true, first: true })}${button({ id: 'card', act: 'card', label: 'Ver a ficha' })}</div></div>`;
  const over = (p) => `<div class="mesa-fim"><p>Dá para tentar de novo daqui a umas semanas, ou procurar outro nome.</p><div class="mesa-acoes" data-group="acoes">${button({ id: 'leave', act: 'leave', label: 'Levantar da mesa', strong: true, first: true })}</div></div>`;

  // ---------- respostas ----------

  function offer(p, fee) {
    const r = K.offerClub(run.c, p.id, { kind: p.kind, fee });
    if (r.status === 'aceito') { p.fee = p.kind === 'emprestimo' ? 0 : fee; p.D = K.dealView(run.c, p.id); toPlayer(p, r.message); run.save(); } else if (r.status === 'contraproposta') { p.ask = r.ask; p.left = r.patience; say(p, r.message, 'duro'); run.save(); } else if (r.status === 'recusado') { p.step = 'fim'; p.left = 0; say(p, r.message, 'ruim'); run.save(); } else { flow.panel.onBlocked(r.message); return; }
    flow.refresh();
  }
  function sign(p, wage) {
    const T = { ...p.T, wage }, r = p.renew ? K.renew(run.c, p.id, T) : K.offerPlayer(run.c, p.id, T);
    if (r.status === 'assinado') {
      p.step = 'assinado'; p.P = K.playerCard(run.c, p.id); say(p, r.message, 'bom'); run.save();
      p.t = 0; p.signing = new Signing({ sign: [0.35, 1.15], hit: 1.4, flow, shake: [flow.box], onHit: () => app.input.rumble(180, 0.9, 0.4) });
    } else if (r.status === 'contraproposta') { p.ask = r.wage || p.ask; p.left = r.patience ?? p.left - 1; say(p, r.message, 'duro'); run.save(); } else if (r.status === 'recusado') { p.step = 'fim'; p.left = 0; say(p, r.message, 'ruim'); run.save(); } else { flow.panel.onBlocked(r.message); return; }
    flow.refresh();
  }

  const change = (p, key, dir, n = 1) => {
    if (key === 'kind') p.kind = p.kind === 'compra' ? 'emprestimo' : 'compra';
    else if (key === 'fee') p.fee = stepMoney(p.fee, dir, n);
    else if (key === 'role') {
      const L = p.demand.roles, i = (L.findIndex((r) => r.role === p.T.role) + dir + L.length) % L.length;
      p.T.role = L[i].role;
      // Mudou o papel, muda o que ele pede: o salário sugerido acompanha.
      if (!p.renew && p.kind === 'compra' && L[i].wage) p.T.wage = L[i].wage;
    } else if (key === 'years') p.T.years = Math.min(5, Math.max(1, p.T.years + dir));
    else if (key === 'luvas') p.T.luvas = p.T.luvas ? stepMoney(p.T.luvas, dir, n) * (p.T.luvas <= 5000 && dir < 0 ? 0 : 1) : dir > 0 ? Math.max(5000, stepMoney(p.T.wage, 0)) : 0;
    else if (key === 'wage') p.T.wage = stepMoney(p.T.wage, dir, n);
  };

  run.screen('car-mesa', {
    enter: (p, back) => {
      if (back) return;
      const P = p.P = K.playerCard(run.c, p.id), D = p.D = p.renew ? { fee: 0 } : K.dealView(run.c, p.id);
      p.kind = D.kind === 'emprestimo' || (D.blocked && !D.blockedLoan) ? 'emprestimo' : 'compra';
      p.from = P.clubId; p.ask = D.ask || 0; p.left = D.patience ?? 3; p.fee = D.fee || stepMoney((D.ask || P.price || 0) * 0.92, 0);
      if (p.renew) { toPlayer(p, `Ganha ${K.money(P.wage)} por mês, até ${P.until}. Quer ouvir o que você tem.`); p.mood = ''; } else if (!P.clubId) { K.offerClub(run.c, p.id, { fee: 0 }); toPlayer(p, 'Está sem clube e com a mala pronta.'); } else if (D.stage === 'jogador') { toPlayer(p, 'O clube dele já liberou. Falta ele.'); p.left = D.talk; } else { p.step = 'clube'; say(p, OPEN[P.id.length + P.number * 7 & 3]); }
    },
    render: (p) => {
      const P = p.P, club = p.step === 'clube', t = teamOf(p.from), done = p.step === 'assinado';
      const who = p.step === 'fim' ? 'Conversa encerrada' : club ? `Com ${esc(the(p.from))}` : done ? (p.renew ? 'Renovou' : 'Reforço apresentado') : `Com ${esc(P.name)}`;
      return `<section class="tela tela-mesa mesa-${p.step}"><div class="mesa-lado"><div class="fala fala-${p.mood || 'calma'}"><p>${esc(done ? `${P.name} é ${p.renew ? `nosso até ${P.until}` : `jogador ${ofThe(run.c.clubId)}`}.` : p.line)}</p></div></div>
        <div class="folha papel"><header class="mesa-topo"><h2 class="titulo">${who}</h2>${done || p.step === 'fim' ? '' : cups(p.left)}</header>
        ${done ? signed(p) : `<div class="mesa-quem">${photo({ look: P.look, kit: t ? t.kit : undefined, number: P.number, gk: P.pos === 'GOL', height: P.height }, { w: 5.4 })}<p><b>${esc(P.name)}</b><span>${esc(P.posLabel)}, ${plural(P.age, 'ano', 'anos')}, nota ${shown(P)}</span></p>${t ? crest(t, 52) : ''}</div>
        ${p.step === 'fim' ? over(p) : club ? withClub(p) : withPlayer(p)}${describe()}`}</div></section>`;
    },
    mount: (p, el) => { if (p.signing) p.signing.bind(el); },
    tick: (dt, p) => { if (p.signing) p.signing.at(p.t += Math.min(dt, 0.05)); },
    leave: (p) => { if (p.signing) p.signing.rest(); },
    adjust: (key, dir, p) => change(p, key, dir),
    page: (dir, p) => { const el = flow.panel.focused, key = el && el.dataset.adj; if (!['fee', 'wage', 'luvas'].includes(key)) return false; change(p, key, dir, 5); flow.refresh(); return true; },
    act: {
      offer: (_, p) => offer(p, p.fee), pay: (_, p) => { p.fee = p.ask; offer(p, p.ask); },
      sign: (_, p) => sign(p, p.T.wage), accept: (_, p) => { p.T.wage = p.ask; sign(p, p.ask); },
      leave: () => flow.pop(), card: (_, p) => flow.replace('car-jogador', { id: p.id }),
    },
    hints: (p, el, base) => base.map((h) => (h.btn === 'back' ? { ...h, label: p.step === 'assinado' ? 'Voltar' : 'Levantar da mesa' } : h)),
    theme: (p) => (p.step === 'assinado' || p.renew || !p.from ? run.team : teamOf(p.from)),
    scene: (p) => {
      const done = p.step === 'assinado', club = p.step === 'clube' || (p.step === 'fim' && p.from && !p.T);
      const model = club ? terno(K.clubCard(run.c, p.from).president, { pose: p.mood === 'ruim' ? 'maos_cintura' : 'bracos_cruzados' }) : doll(run, p.id, { pose: done ? 'apresenta' : p.mood === 'duro' ? 'maos_cintura' : 'espera' });
      return { print: done ? { kind: 'letras', lines: nameLines(p.P.name), box: [0.042, 0.06, 0.42, 0.5] } : undefined, models: [model], view: 'corpo', side: -0.29 };
    },
  });
}

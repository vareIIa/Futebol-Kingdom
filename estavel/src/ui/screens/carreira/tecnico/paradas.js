// Paradas do técnico: propostas pelos jogadores dele, demissão e convites.
import { button, selector, describe, crest, stamp, nameLines, esc } from '../../../kit.js';
import { themeOf, themeVars } from '../../../theme.js';
import { teamOf, doll, me, plural, ofThe } from '../pecas.js';
import { armario } from '../cenario.js';
import { letters } from '../consultas/comum.js';
import { clubPaper } from './clubes.js';
import { stepMoney } from './acoes.js';

export function registerParadas(flow, app, run) {
  const { K } = run;
  const go = () => { const r = K.advance(run.c); if (r && r.ok === false) flow.toast(r.message, { type: 'erro' }); else run.step(); };

  // ---------- propostas pelos nossos ----------

  const bidOf = (p) => p.list.find((b) => b.id === p.tab) || p.list[0];
  // Abre na parada "bids" ou pelo aviso da central (sem p.s: voltar fecha).
  const leaveBids = (p) => { if (p.s) go(); else flow.pop(); };
  function answer(p, what) {
    const b = bidOf(p), r = K.answerBid(run.c, b.id, what);
    if (r.status === 'bloqueado') { flow.panel.onBlocked(r.message); return; }
    run.save(); p.want = null;
    p.said = { id: b.id, text: r.message };
    flow.toast(r.message, { type: r.status === 'vendido' ? 'ok' : 'info', title: r.status === 'vendido' ? 'Negócio fechado' : '' });
    p.list = K.bidsView(run.c);
    if (!p.list.length) leaveBids(p); else flow.refresh();
  }
  run.stop('bids', 'car-ofertas', {
    enter: (p) => { p.list = K.bidsView(run.c); p.want = null; },
    tabs: (p) => (p.list.length > 1 ? { items: p.list.map((b) => ({ id: b.id, label: b.player.name })), current: bidOf(p).id } : null),
    tab: (id, p) => { p.tab = id; p.want = null; },
    render: (p) => {
      const b = bidOf(p);
      if (!b) return `<section class="tela tela-oferta"><div class="oferta-lado"></div><div class="carta papel"><p>Nenhuma proposta de pé.</p>${button({ id: 'go', act: 'later', label: 'Voltar', first: true })}</div></section>`;
      const P = b.player, t = teamOf(b.club.id), loan = b.kind === 'emprestimo', squad = K.squad(run.c), role = (squad.find((x) => x.id === P.id) || {}).roleLabel, same = squad.filter((x) => x.pos === P.pos && x.id !== P.id).sort((x, y) => y.ovr - x.ovr)[0];
      p.want = p.want ?? stepMoney(Math.max(b.fee * 1.2, b.value), 0);
      // O foco abre em "Responder depois": Enter apertado com pressa não vende ninguém.
      const k = b.fee / Math.max(1, b.value), how = loan ? 'Ele volta no fim da temporada.' : k >= 1.25 ? 'Bem acima do que ele vale.' : k >= 0.95 ? 'O que ele vale.' : 'Abaixo do que ele vale.';
      return `<section class="tela tela-oferta"><div class="oferta-lado"></div><div class="carta papel"><!--abas--><header>${crest(t, 76)}<p><b>${esc(t.name)}</b><span>Ofício ao departamento de futebol ${esc(ofThe(run.c.clubId))}</span></p></header>
        <p class="carta-texto">Prezado professor, ${loan ? `queremos levar <b>${esc(P.name)}</b> por empréstimo até o fim da temporada` : `oferecemos, à vista, por <b>${esc(P.name)}</b>`}${loan ? '.' : ':'}</p>${loan ? '' : `<p class="carta-valor num">${esc(K.money(b.fee))}</p>`}
        <p class="carta-juizo">${esc(p.said && p.said.id === b.id ? p.said.text : how)}</p>
        <dl class="dados">${[['Valor de mercado', K.money(b.value)], ['Nota e idade', `${P.ovr}, ${plural(P.age, 'ano', 'anos')}`], ['Contrato', `até ${P.until}`], ['Papel', role || ''], ['Quem fica na posição', same ? `${same.name}, nota ${same.ovr}` : 'ninguém']].map(([a, v]) => `<div><dt>${a}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
        <div class="carta-acoes" data-group="acoes">${button({ id: 'yes', act: 'accept', label: loan ? 'Emprestar' : `Vender por ${K.money(b.fee)}`, strong: true })}
          ${loan ? '' : `<div class="carta-mais" data-group="mais">${selector({ id: 'want', label: 'Pedir', value: K.money(p.want), act: 'ask', ok: 'Pedir', desc: b.patience > 1 ? 'Eles ainda conversam.' : 'É a última conversa: se não gostarem, vão embora.' })}</div>`}
          ${button({ id: 'no', act: 'refuse', label: 'Recusar' })}${button({ id: 'later', act: 'later', label: 'Responder depois', first: true })}</div>${describe()}</div></section>`;
    },
    adjust: (_, dir, p) => { p.want = stepMoney(p.want, dir); },
    page: (dir, p) => { const el = flow.panel.focused; if (!el || el.dataset.adj !== 'want') return false; p.want = stepMoney(p.want, dir, 5); flow.refresh(); return true; },
    act: { accept: (_, p) => answer(p, 'aceitar'), refuse: (_, p) => answer(p, 'recusar'), ask: (_, p) => answer(p, p.want), later: (_, p) => leaveBids(p) },
    start: leaveBids, startLabel: 'Responder depois',
    back: (p) => { if (p.s) run.leave(); else flow.pop(); },
    theme: (p) => { const b = bidOf(p); return b ? teamOf(b.club.id) : run.team; },
    scene: (p) => { const b = bidOf(p); return b ? { print: { kind: 'letras', lines: nameLines(b.player.name), box: [0.042, 0.06, 0.42, 0.44] }, models: [doll(run, b.player.id, { club: run.c.clubId, pose: 'maos_cintura' })], view: 'corpo', side: -0.28 } : null; },
  }, 'manager');

  // ---------- demissão ----------

  run.stop('fired', 'car-demitido', {
    render: (p) => {
      const t = teamOf(p.s.club.id);
      return `<section class="tela tela-demitido"><div class="demitido-cartaz" style="${themeVars(themeOf(t))}">${letters(['Demitido'], 14, 20)}</div>
        <div class="folha papel"><header>${crest(t, 58)}<b>${esc(t.name)}</b></header><p class="carta-texto">${esc(p.s.text)}</p>${stamp({ around: `${t.name.toLocaleUpperCase('pt-BR')} · DIRETORIA · `, center: 'RESCINDIDO', r: 5 })}${button({ id: 'go', act: 'go', label: 'Esvaziar o armário', strong: true, first: true })}</div></section>`;
    },
    act: { go }, start: go, startLabel: 'Seguir', theme: (p) => teamOf(p.s.club.id),
    // O armário dele, já sem nada dentro.
    scene: () => { const id = run.s && run.s.club ? run.s.club.id : undefined; return { models: [me(run, { club: id, pose: 'maos_cintura' })], props: armario(teamOf(id), [], { x: -0.62, z: -0.72, yaw: 0.16 }), view: 'corpo', side: -0.02 }; },
  }, 'manager');

  // ---------- convites ----------

  const jobOf = (p) => p.s.jobs.find((j) => j.id === p.at) || p.s.jobs[0];
  run.stop('jobs', 'car-convites', {
    render: (p) => {
      const j = jobOf(p), n = p.s.jobs.length;
      p.at = j.id;
      return `<section class="tela tela-convites"><div class="convites" data-group="convites" data-geo style="--n:${n}">${p.s.jobs.map((x) => { const t = teamOf(x.id); return `<button type="button" class="convite" data-nav="job:${x.id}" data-act="sign" data-ok="Assinar" data-id="${x.id}"${x.id === j.id ? ' data-default' : ''} style="${themeVars(themeOf(t))}">${crest(t, 110)}<span class="convite-letra">${letters(nameLines(t.name), 4.6, 5.4)}</span><small>${esc(x.pitch)}</small></button>`; }).join('')}</div>
        <div class="folha papel">${clubPaper(K, j)}${p.s.must ? '' : button({ id: 'stay', act: 'stay', label: `Ficar ${run.team ? `com ${run.team.name}` : 'onde estou'}` })}</div></section>`;
    },
    focus: (id, p) => { const [g, at] = id.split(':'); if (g === 'job' && at !== p.at) { p.at = at; flow.refresh(); } },
    act: {
      sign: async (el) => { const t = teamOf(el.dataset.id); if (await flow.confirm({ title: `Assinar com ${t.name}?`, text: run.team ? `Você deixa ${run.team.name} hoje.` : 'O trabalho começa hoje.', ok: 'Assinar' })) { flow.play('pen', 0.5); const r = K.takeJob(run.c, el.dataset.id); if (r && r.ok === false) flow.toast(r.message, { type: 'erro' }); else { flow.play('stamp'); run.step(); } } },
      stay: go,
    },
    theme: (p) => teamOf(jobOf(p).id),
  }, 'manager');
}

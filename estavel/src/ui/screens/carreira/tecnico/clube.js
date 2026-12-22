// Aba Clube: diretoria, caixa, base e contratos. À esquerda as quatro portas em letra de
// cartaz; à direita, o papel da que está em foco.
import { letterList, item, button, photo, dialog, esc } from '../../../kit.js';
import { gauge, ofThe, plural } from '../pecas.js';
import { repaint } from '../consultas/comum.js';

const SECS = [['diretoria', 'Diretoria'], ['caixa', 'Caixa'], ['base', 'Base'], ['contratos', 'Contratos']];

export function abaClube(flow, app, run) {
  const { K } = run;

  const paper = {
    diretoria(p) {
      const B = p.hub.boss, g = B.record, games = g.w + g.d + g.l;
      const word = B.warned ? 'Mais dois tropeços e o senhor arruma as malas.' : B.board >= 80 ? 'Se dependesse de mim, o contrato era vitalício.' : B.board >= 60 ? 'Estamos satisfeitos. Continue assim.' : B.board >= 40 ? 'Estamos acompanhando de perto.' : 'O senhor tem lido os jornais?';
      return `<p class="tec-frase">“${word}”<span>${esc(B.club.president)}, presidente</span></p>${gauge({ label: 'Paciência', value: B.board, note: B.boardLabel, low: B.board < 24 })}${gauge({ label: 'Torcida', value: B.club.fans, note: `${B.club.fans}%` })}${gauge({ label: 'Seu nome na praça', value: B.rep })}
        <h3 class="secao">Metas do ano</h3><ul class="tec-metas">${B.goals.map((x) => `<li class="${x.done ? 'feita' : ''}"><i class="caixinha">${x.done ? '✓' : ''}</i><p><b>${esc(x.label)}</b><span>${esc(x.haveLabel)}</span></p>${x.weight > 1 ? '<em>a que vale</em>' : ''}</li>`).join('')}</ul>
        <p class="tec-rodape">${games ? `${plural(g.w, 'vitória', 'vitórias')}, ${plural(g.d, 'empate', 'empates')} e ${plural(g.l, 'derrota', 'derrotas')} na carreira.` : 'Nenhum jogo oficial ainda.'}${B.titles.length ? ` ${plural(B.titles.length, 'taça', 'taças')} na estante.` : ''}</p>`;
    },
    caixa() {
      const F = K.finances(run.c), rows = F.rows.filter((r) => r.value).sort((a, b) => b.value - a.value), max = Math.max(1, ...rows.map((r) => Math.abs(r.value)));
      return `<div class="fatos tec-caixa"><div class="fato"><b>${esc(K.money(F.money))}</b><span>em caixa</span></div><div class="fato"><b>${esc(K.money(F.transfer))}</b><span>liberado para contratar</span></div></div>
        ${gauge({ label: 'Folha', value: F.payroll, max: F.payrollCap, note: `${K.money(F.payroll)} de ${K.money(F.payrollCap)}`, low: F.payroll > F.payrollCap })}
        <h3 class="secao">Extrato do ano</h3><div class="extrato">${rows.map((r) => `<div class="${r.value < 0 ? 'sai' : 'entra'}"><span>${esc(r.label)}</span><i style="--k:${(Math.abs(r.value) / max).toFixed(3)}"></i><b class="num">${r.value < 0 ? '−' : '+'} ${esc(K.money(Math.abs(r.value)))}</b></div>`).join('') || '<p class="nada">O ano fiscal começa com a primeira rodada.</p>'}
        <div class="extrato-total"><span>Saldo do ano</span><i></i><b class="num">${F.total < 0 ? '−' : '+'} ${esc(K.money(Math.abs(F.total)))}</b></div></div>
        <p class="tec-rodape">O título da liga paga ${esc(K.money(F.prizes.liga))}. A ${esc(F.prizes.copaNome)}, ${esc(K.money(F.prizes.copa))}.</p>`;
    },
    base() {
      const L = K.academyView(run.c);
      return `<p class="tec-rodape">Quem faz 20 anos sem subir vai embora. Todo ano chega gente nova.</p><div data-group="base">${L.map((b) => item({
        id: `base:${b.id}`, act: 'boy', ok: 'Decidir', cls: 'garoto', data: { id: b.id }, media: photo({ look: b.look, kit: run.team.kit, number: '', gk: b.pos === 'GOL', height: b.height }, { w: 4.6 }),
        title: `${b.name}, ${plural(b.age, 'ano', 'anos')}`, sub: `${b.posLabel}. “${b.report}”`, end: `<span class="garoto-nota"><b class="num">${b.ovr}</b><small>pode chegar a ${b.potRange[0]}–${b.potRange[1]}</small></span>`,
      })).join('') || '<p class="nada">A base está vazia. A próxima peneira é na virada do ano.</p>'}</div>`;
    },
    contratos(p) {
      const L = p.hub.boss.expiring.slice().sort((a, b) => b.ovr - a.ovr), all = K.squad(run.c), by = (y) => all.filter((x) => x.until === y).length, c = run.c;
      return `<p class="tec-rodape">Em dezembro, quem está nesta lista vai embora de graça.</p><div data-group="contratos">${L.map((x) => { const q = all.find((r) => r.id === x.id); return item({ id: `ctr:${x.id}`, act: 'renewNow', ok: 'Negociar', data: { id: x.id }, title: x.name, sub: `${q.posLabel}, ${plural(x.age, 'ano', 'anos')}, ${q.roleLabel.toLocaleLowerCase('pt-BR')}. ${K.money(q.wage)} por mês`, end: `<b class="num">${x.ovr}</b>` }); }).join('') || '<p class="nada">Ninguém com contrato no fim. Pode dormir.</p>'}</div>
        <h3 class="secao">Os próximos anos</h3><p class="tec-rodape">Acabam em ${c.year + 1}: ${by(c.year + 1)}. Em ${c.year + 2}: ${by(c.year + 2)}. Depois disso: ${all.filter((x) => x.until > c.year + 2).length}.</p>`;
    },
  };
  const title = (p) => { const B = p.hub.boss; return { diretoria: `Diretoria ${ofThe(run.c.clubId)}`, caixa: `Caixa de ${run.c.year}`, base: 'Categorias de base', contratos: 'Contratos no fim' }[p.sec]; };
  const body = (p) => `<h2 class="titulo">${esc(title(p))}</h2><div class="conteudo" data-scroll="clube-${p.sec}">${paper[p.sec](p)}</div>`;

  async function boy(id) {
    const b = K.academyView(run.c).find((x) => x.id === id);
    const what = await flow.modal({
      render: () => dialog({ title: b.name, text: `${b.posLabel}, ${plural(b.age, 'ano', 'anos')}. Nota ${b.ovr}, pode chegar a ${b.potRange[0]}–${b.potRange[1]}. “${b.report}”`,
        buttons: button({ id: 'up', act: 'pick', label: 'Subir para o time', strong: true, first: true, data: { v: 'up' } }) + button({ id: 'out', act: 'pick', label: 'Dispensar', data: { v: 'out' } }) + button({ id: 'no', act: 'pick', label: 'Deixar na base', data: { v: '' } }) }),
      act: { pick: (el) => flow.done(el.dataset.v) },
    });
    if (what === 'up') {
      const r = K.promote(run.c, id);
      flow.toast(r.message, { type: r.ok ? 'ok' : 'erro' });
      if (r.ok) { run.save(); flow.go('car-jogador', { id }); return; }
    } else if (what === 'out') { K.dropYouth(run.c, id); run.save(); flow.toast(`${b.name} foi dispensado.`); }
    flow.refresh();
  }

  return {
    id: 'clube', label: 'Clube',
    enter: (p) => { p.sec = p.sec || 'diretoria'; },
    start: (p) => `sec:${p.sec}`,
    render: (p) => {
      const B = p.hub.boss, desc = { diretoria: B.boardLabel, caixa: K.money(B.club.money), base: plural(B.academy, 'garoto', 'garotos'), contratos: B.expiring.length ? `${B.expiring.length} no fim` : 'em dia' };
      return `<div class="lambe tec-portas">${letterList(SECS.map(([id, label]) => ({ id: `sec:${id}`, act: 'enterSec', label, size: 7, ok: 'Abrir', first: id === p.sec })), { group: 'portas' })}<ul class="tec-portas-nota">${SECS.map(([id, label]) => `<li><span>${label}</span><b>${esc(desc[id])}</b></li>`).join('')}</ul></div><div class="folha papel tec-sec">${body(p)}</div>`;
    },
    focus: (id, p) => { const [g, sec] = id.split(':'); if (g === 'sec' && sec !== p.sec) { p.sec = sec; repaint(flow, '.tec-sec', body(p)); } },
    act: {
      // Entrar no papel: o foco vai para o primeiro item dele, se houver algo a decidir.
      enterSec: () => { const el = flow.box.querySelector('.tec-sec [data-nav]'); if (el) flow.panel.focusId(el.dataset.nav); },
      boy: (el) => boy(el.dataset.id), renewNow: (el) => flow.go('car-mesa', { id: el.dataset.id, renew: true }),
    },
  };
}

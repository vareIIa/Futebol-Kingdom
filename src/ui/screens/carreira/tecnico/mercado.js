// Aba Mercado: um bilhete para os observadores ("Procuro um zagueiro de até 23 anos...")
// cujas lacunas são os filtros, e a lista de quem serve.
import { table, crest, nav, esc } from '../../../kit.js';
import { teamOf, plural, narrow } from '../pecas.js';
import { shown, tight } from '../consultas/comum.js';

const GROUPS = [['DF', 'um defensor'], ['MF', 'alguém de meio-campo'], ['FW', 'um atacante']];
const A = { GOL: 'um goleiro', ZAG: 'um zagueiro', LD: 'um lateral-direito', LE: 'um lateral-esquerdo', VOL: 'um volante', MC: 'um meia', MEI: 'um meia-atacante', PD: 'um ponta-direita', PE: 'um ponta-esquerda', ATA: 'um centroavante' };
// Cada lacuna: as opções [valor, texto] na ordem em que o controle passa.
const BLANKS = {
  pos: [[null, 'qualquer jogador'], ...Object.entries(A), ...GROUPS],
  age: [[null, 'de qualquer idade'], [19, 'de até 19 anos'], [21, 'de até 21 anos'], [23, 'de até 23 anos'], [26, 'de até 26 anos'], [30, 'de até 30 anos']],
  ovr: [[null, 'qualquer nota'], ...[50, 55, 60, 65, 70, 75, 80, 85].map((v) => [v, `nota ${v} ou mais`])],
  price: [[null, 'qualquer preço'], ['caixa', 'quanto o caixa aguentar'], ...[3e5, 1e6, 3e6, 8e6, 2e7].map((v) => [v, null])],
  status: [[null, 'todo o mercado'], ['lista', 'quem está à venda'], ['livre', 'quem está sem clube'], ['emprestimo', 'quem pode vir emprestado'], ['interesse', 'os nomes da minha caderneta']],
  sort: [['nota', 'o melhor primeiro'], ['potencial', 'o mais promissor primeiro'], ['preco', 'o mais barato primeiro'], ['idade', 'o mais novo primeiro']],
};
const START = { pos: 0, age: 0, ovr: 0, price: 1, status: 0, sort: 0 };

export function abaMercado(flow, app, run) {
  const { K } = run;
  const text = (key, i) => { const [v, t] = BLANKS[key][i]; return t || `até ${K.money(v)}`; };
  // data-adjust no próprio item: o clique troca o valor; Enter, que já tem as setas, procura.
  const blank = (p, key) => `<button type="button" class="lacuna" data-adjust="1"${nav({ id: `q:${key}`, adj: `q:${key}`, act: 'search', ok: 'Procurar' })}>${esc(text(key, p.q[key]))}</button>`;

  function find(p) {
    const v = (key) => BLANKS[key][p.q[key]][0], pos = v('pos'), price = v('price');
    return K.searchMarket(run.c, { text: p.text || null, ...(GROUPS.some(([g]) => g === pos) ? { line: pos } : { pos }), ageMax: v('age'), ovrMin: v('ovr'), priceMax: price === 'caixa' ? K.finances(run.c).transfer : price, status: v('status'), sort: v('sort'), limit: 120 });
  }
  function note(p) {
    const S = K.scoutView(run.c), W = K.hub(run.c).window;
    const line = (j) => (j ? `<li><b>${esc(j.name)}</b><span>${esc(j.clubId ? teamOf(j.clubId).name : 'sem clube')}, ${plural(j.left, 'relatório a caminho', 'relatórios a caminho')}</span></li>` : '<li class="livre"><b>Livre</b><span>mande olhar alguém da lista</span></li>');
    return `<div class="bilhete papel" data-group="bilhete"><p class="bilhete-texto">Procuro ${blank(p, 'pos')} ${blank(p, 'age')}, com ${blank(p, 'ovr')}, por ${blank(p, 'price')}. Olhe ${blank(p, 'status')} e me traga ${blank(p, 'sort')}.</p>
        ${p.text ? `<p class="bilhete-nome">Só quem tem “${esc(p.text)}” no nome.</p>` : ''}</div>
      <div class="observadores"><h3 class="secao">Observadores</h3><ul>${[0, 1, 2].map((i) => line(S.jobs[i])).join('')}</ul><p>${W ? 'A janela está aberta.' : 'A janela está fechada: por ora, só chega quem está sem clube.'}</p></div>`;
  }
  const know = (r) => `<i class="olho olho-${r.known}" title="${esc(r.knownLabel)}">${[0, 1, 2].map((i) => `<i${i < r.known ? ' class="on"' : ''}></i>`).join('')}</i>`;

  return {
    id: 'mercado', label: 'Mercado',
    enter: (p) => { p.q = p.q || { ...START }; p.found = null; },
    render: (p) => {
      const R = (p.found = p.found || find(p)), S = K.scoutView(run.c);
      return `<div class="lambe tec-bilhete">${note(p)}</div><div class="folha papel"><h3 class="secao">${R.total ? plural(R.total, 'jogador', 'jogadores') : 'Ninguém'}<span>${R.total > R.list.length ? `os ${R.list.length} primeiros` : ''}</span></h3>
        ${table({ id: 'mk', act: 'openMarket', rows: R.list, cls: 'tec-mercado', empty: 'Ninguém assim no mercado. Afrouxe uma das lacunas do bilhete.', mark: (r) => (r.wish ? 'tec-marcado' : ''),
          cols: [
            { key: 'name', label: 'Jogador', w: `minmax(0, ${tight() ? 1.08 : 1}fr)`, html: (r) => `<b>${esc(r.name)}</b>` }, { key: 'pos', label: 'Posição', w: '4.4rem', html: (r) => `<b title="${esc(r.posLabel)}">${r.pos}</b>` }, { key: 'age', label: 'Idade', w: '3.4rem', align: 'right' },
            narrow() ? { key: 'club', label: '', w: '2.6rem', html: (r) => (r.clubId ? crest(teamOf(r.clubId), 28) : '') } : { key: 'club', label: 'Clube', w: 'minmax(0, 1.2fr)', cls: 'clube-cel', html: (r) => (r.clubId ? `${crest(teamOf(r.clubId), 28)}${esc(r.clubName)}` : 'sem clube') },
            ...(tight() ? [] : [{ key: 'known', label: 'Visto', w: '3.8rem', align: 'center', html: (r) => (S.jobs.some((j) => j.id === r.id) ? '<b title="Em observação">olhando</b>' : know(r)) }]),
            { key: 'ovr', label: 'Nota', w: '5.2rem', align: 'right', html: (r) => `<b>${shown(r)}</b>` }, ...(narrow() ? [] : [{ key: 'pot', label: 'Teto', w: '5.2rem', align: 'right', html: (r) => shown(r, 'pot') }]),
            { key: 'price', label: 'Preço', w: '7.4rem', align: 'right', html: (r) => (r.clubId ? esc(K.money(r.price)) : 'só salário') },
          ] })}</div>`;
    },
    mount: (p) => { if (!p.seenMarket) { p.seenMarket = true; const r = p.found.list[0]; if (r) flow.panel.focusId(`mk:${r.id}`); } },
    adjust: (key, dir, p) => { const k = key.slice(2), n = BLANKS[k].length; p.q[k] = (p.q[k] + dir + n) % n; p.found = null; },
    act: {
      // Lacuna preenchida: confirmar leva para o primeiro da lista.
      search: (_, p) => { const r = p.found && p.found.list[0]; if (r) flow.panel.focusId(`mk:${r.id}`); },
      openMarket: (el) => flow.go('car-jogador', { id: el.dataset.row }),
    },
    extra: (p, el) => {
      const r = el && el.dataset.row && p.found && p.found.list.find((x) => x.id === el.dataset.row);
      if (r) return { west: { label: r.wish ? 'Tirar da caderneta' : 'Anotar na caderneta', run: () => { p.found = null; run.wishPlayer(r.id, !r.wish); } }, north: { label: 'Mandar observador', off: r.known >= 3 ? 'A ficha dele já está completa.' : null, run: () => run.scoutPlayer(r.id) } };
      const clean = !p.text && Object.keys(START).every((k) => p.q[k] === START[k]);
      return { west: { label: 'Procurar por nome', run: async () => { const t = await flow.prompt({ title: 'Procurar por nome', label: 'Nome ou parte dele', value: p.text || '', ok: 'Procurar', check: () => '' }); if (t != null) { p.text = t; p.found = null; flow.refresh(); } } }, ...(clean ? {} : { north: { label: 'Limpar o bilhete', run: () => { p.q = { ...START }; p.text = ''; p.found = null; } } }) };
    },
  };
}

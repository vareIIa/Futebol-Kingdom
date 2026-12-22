// Aba Elenco: a lista de quem está no clube, vista de quatro jeitos, com o jogador em
// foco de corpo inteiro ao lado. Na vista de treino, esquerda e direita trocam o treino
// de cada um sem sair da linha.
import { table, selector, button, duelBar, radar, photo, esc } from '../../../kit.js';
import { teamOf, doll, comma, plural, narrow } from '../pecas.js';
import { axes, repaint, tight } from '../consultas/comum.js';
import { nameLines } from '../../../palco.js';
import { playerCarta } from '../consultas/ficha.js';

const VIEWS = ['Geral', 'Treino', 'Contrato', 'Números'];
const MOOD = (v) => (v >= 75 ? 'feliz' : v >= 50 ? 'tranquilo' : v >= 30 ? 'chateado' : 'quer sair');
const low = (s) => s.toLocaleLowerCase('pt-BR');

// Colunas: nome (também no "Ordenar por"), valor de ordem (up: começa do menor) e célula.
const COLS = {
  name: { label: 'Jogador', w: 'minmax(0, 1fr)', by: (r) => r.name, up: true, html: (r) => `<b>${esc(r.name)}</b>` },
  pos: { label: 'Posição', w: '5.6rem', by: (r) => r.order, up: true, html: (r) => `<b title="${esc(r.posLabel)}">${r.pos}</b>` },
  ovr: { label: 'Nota', w: '3.8rem', align: 'right', by: (r) => r.ovr, html: (r) => `<b>${r.ovr}</b>` },
  age: { label: 'Idade', w: '3.8rem', align: 'right', by: (r) => r.age, up: true },
  energy: { label: 'Fôlego', w: '6.4rem', by: (r) => r.energy, html: (r) => `<i class="folego${r.energy < 58 ? ' folego-baixo' : ''}" style="--k:${(r.energy / 100).toFixed(2)}"><i></i></i>` },
  state: { label: 'Situação', w: '9.4rem', by: (r) => (r.injury ? 3 : r.suspended ? 2 : r.listed ? 1 : 0), html: (r) => (r.injury ? `<b>fora ${plural(r.injury.weeks, 'semana', 'semanas')}</b>` : r.suspended ? '<b>suspenso</b>' : r.listed ? 'à venda' : r.loan ? 'emprestado' : r.captain ? 'capitão' : MOOD(r.morale)) },
  form: { label: 'Forma', w: '4rem', align: 'right', by: (r) => r.form, html: (r) => comma(r.form) },
  role: { label: 'Papel', w: '9.8rem', by: (r) => ['estrela', 'titular', 'rodizio', 'promessa', 'reserva'].indexOf(r.role), up: true, html: (r) => esc(r.roleLabel) },
  until: { label: 'Até', w: '4rem', align: 'right', by: (r) => r.until, up: true },
  wage: { label: 'Salário', w: '7rem', align: 'right', by: (r) => r.wage },
  value: { label: 'Valor', w: '7rem', align: 'right', by: (r) => r.value },
  apps: { label: 'Jogos', w: '4.2rem', align: 'right', by: (r) => r.season.apps, html: (r) => r.season.apps },
  goals: { label: 'Gols', w: '3.6rem', align: 'right', by: (r) => r.season.goals, html: (r) => r.season.goals },
  assists: { label: 'Passes', w: '4.4rem', align: 'right', by: (r) => r.season.assists, html: (r) => r.season.assists },
  avg: { label: 'Média', w: '4.4rem', align: 'right', by: (r) => r.season.avg || 0, html: (r) => (r.season.avg ? comma(r.season.avg, 2) : '–') },
  focus: { label: 'Treino', w: 'minmax(0, 1.25fr)', by: (r) => r.train.focusLabel, up: true, html: (r) => (r.train.rests ? '<span class="tec-troca">descansa esta semana</span>' : `<span class="tec-troca"><b>${esc(r.train.focusLabel)}</b></span>`) },
  risk: { label: 'Risco', w: '4.4rem', align: 'right', by: (r) => r.train.risk, html: (r) => (r.train.rests ? '' : r.train.risk > 0.03 ? '<b>alto</b>' : r.train.risk > 0.012 ? 'médio' : 'baixo') },
};
const SETS = [['name', 'pos', 'ovr', 'age', 'form', 'energy', 'state'], ['name', 'pos', 'ovr', 'age', 'energy', 'focus', 'risk'], ['name', 'pos', 'ovr', 'age', 'role', 'until', 'wage', 'value'], ['name', 'pos', 'ovr', 'apps', 'goals', 'assists', 'avg']];

// Em tela quadrada sobra menos papel: ficam as colunas que decidem.
const NARROW = [['name', 'pos', 'ovr', 'energy', 'state'], ['name', 'pos', 'energy', 'focus', 'risk'], ['name', 'pos', 'until', 'wage', 'value'], ['name', 'pos', 'apps', 'goals', 'assists', 'avg']];
const setOf = (p) => (narrow() ? NARROW : SETS)[p.view];

export function abaElenco(flow, app, run) {
  const { K } = run, ORDER = Object.keys(K.POS);
  const cell = { wage: (r) => esc(K.money(r.wage)), value: (r) => esc(K.money(r.value)) };

  function rowsOf(p) {
    const T = new Map(K.squadTraining(run.c).players.map((x) => [x.id, x])), col = COLS[p.sort.key];
    const rows = K.squad(run.c).map((r) => ({ ...r, order: ORDER.indexOf(r.pos), train: T.get(r.id) }));
    return rows.sort((a, b) => { const x = col.by(a), y = col.by(b); return (x < y ? -1 : x > y ? 1 : 0) * p.sort.dir || a.order - b.order || b.ovr - a.ovr; });
  }
  function side(p) {
    const r = p.rows.find((x) => x.id === p.who), T = K.squadTraining(run.c);
    const why = r.injury ? `${r.injury.name}. Volta em ${plural(r.injury.weeks, 'semana', 'semanas')}.` : r.suspended ? 'Suspenso no próximo jogo.'
      : p.view !== 1 ? `${r.roleLabel}, ${MOOD(r.morale)}.` : r.train.rests ? 'Está cansado: descansa sozinho até recuperar.' : `Treina ${low(r.train.focusLabel)}, ${low(T.options.find((o) => o.id === T.intensity).label)}.`;
    return `<p class="tec-etiqueta papel"><b>${esc(r.posLabel)}, ${plural(r.age, 'ano', 'anos')}</b>${esc(why)}</p>`;
  }

  return {
    id: 'elenco', label: 'Elenco',
    enter: (p) => { p.view = p.view || 0; p.sort = p.sort || { key: 'pos', dir: 1 }; p.mark = null; p.idle = 0; },
    start: (p) => `el:${p.who}`,
    render: (p) => {
      const set = setOf(p);
      if (!set.includes(p.sort.key)) p.sort = { key: 'pos', dir: 1 };
      p.rows = rowsOf(p);
      if (!p.rows.some((r) => r.id === p.who)) p.who = p.rows[0].id;
      const T = K.squadTraining(run.c), at = T.options.findIndex((o) => o.id === T.intensity);
      return `<div class="lambe tec-lado">${side(p)}</div><div class="folha papel"><div class="filtros" data-group="filtros" data-geo>${selector({ id: 'view', label: 'Mostrar', value: VIEWS[p.view], at: p.view, count: VIEWS.length })}
        ${p.view === 1 ? selector({ id: 'intensity', label: 'Intensidade', value: T.options[at].label, at, count: T.options.length }) : selector({ id: 'order', label: 'Ordem', value: COLS[p.sort.key].label, at: set.indexOf(p.sort.key), count: set.length })}</div>
        ${table({ id: 'el', act: 'open', rows: p.rows, sort: p.sort, cls: 'tec-elenco', mark: (r) => `${r.id === p.mark ? 'tec-marcado' : ''}${r.injury || r.suspended ? ' tec-fora' : ''}`, adj: p.view === 1 ? (r) => (r.train.rests ? null : `foco:${r.id}`) : null,
          cols: set.map((key) => ({ key, ...COLS[key], sort: true, html: COLS[key].html || cell[key] })) })}</div>`;
    },
    mount: (p) => { if (!p.seen) { p.seen = true; flow.panel.focusId(`el:${p.who}`); } },
    focus: (id, p) => { const [g, who] = id.split(':'); if (g === 'el' && who !== p.who) { p.who = who; p.idle = 0; repaint(flow, '.tec-lado', side(p)); } },
    // O boneco só troca quando o foco para: descer a lista não monta trinta jogadores.
    tick: (dt, p) => { if (p.model !== p.who && (p.idle += dt) > 0.18) { p.model = p.who; flow.dress(); } },
    adjust: (key, dir, p) => {
      if (key === 'view') p.view = (p.view + dir + VIEWS.length) % VIEWS.length;
      else if (key === 'order') { const set = setOf(p), k = set[(set.indexOf(p.sort.key) + dir + set.length) % set.length]; p.sort = { key: k, dir: COLS[k].up ? 1 : -1 }; }
      else if (key === 'intensity') { const T = K.squadTraining(run.c), i = T.options.findIndex((o) => o.id === T.intensity); K.setSquadTraining(run.c, { intensity: T.options[(i + dir + T.options.length) % T.options.length].id }); run.save(); }
      else { const id = key.slice(5), t = p.rows.find((r) => r.id === id).train, n = t.choices.length; K.setSquadTraining(run.c, { player: id, focus: t.choices[(t.choices.indexOf(t.focus) + dir + n) % n] }); run.save(); }
    },
    act: {
      sort: (el, p) => { const key = el.dataset.col; p.sort = { key, dir: p.sort.key === key ? -p.sort.dir : COLS[key].up ? 1 : -1 }; flow.refresh(); },
      open: (el) => flow.go('car-jogador', { id: el.dataset.row }),
    },
    extra: (p, el) => {
      const id = el && el.dataset.row;
      if (!id) return {};
      return { north: { label: !p.mark ? 'Comparar' : p.mark === id ? 'Desistir' : 'Comparar com este', run: () => { const a = p.mark; p.mark = a ? null : id; if (a && a !== id) flow.go('car-comparar', { a, b: id }); } } };
    },
    scene: (p) => { p.model = p.model || p.who; const r = p.rows.find((x) => x.id === p.model) || p.rows[0]; return { print: { kind: 'letras', lines: nameLines(r.name), box: [0.042, 0.11, 0.315, 0.4] }, models: [doll(run, r.id)], view: 'corpo', side: -0.33, up: 0.03 }; },
  };
}

// Dois jogadores lado a lado: carteirinhas, radar sobreposto e as medidas em cabo de guerra.
export function registerComparar(flow, app, run) {
  const { K } = run;
  run.screen('car-comparar', {
    render: ({ a, b }) => {
      const A = K.playerCard(run.c, a), B = K.playerCard(run.c, b), xa = axes(A), xb = axes(B), other = new Map(B.attrs.map((x) => [x.id, x]));
      const both = A.attrs.filter((x) => other.has(x.id)).sort((x, y) => y.main - x.main), same = (A.pos === 'GOL') === (B.pos === 'GOL');
      const one = (P, id) => `<div class="comparar-lado">${tight() ? `<div class="comparar-nome papel">${photo({ look: P.look, kit: P.clubId ? teamOf(P.clubId).kit : undefined, number: P.number, gk: P.pos === 'GOL', height: P.height }, { w: 11 })}<b>${esc(P.name)}</b><span>${esc(P.posLabel)}, ${plural(P.age, 'ano', 'anos')}</span></div>` : playerCarta(P, { w: 30 })}${button({ id, act: 'open', label: 'Abrir a ficha', small: true, first: id === 'a', data: { id: P.id } })}</div>`;
      return `<section class="tela tela-comparar">${one(A, 'a')}
        <div class="folha papel"><div class="comparar-topo"><b class="num">${A.ovr}</b><span>nota geral</span><b class="num">${B.ovr}</b></div>
          ${same ? `<div class="comparar-radar">${radar({ values: xa.map((v, i) => ({ ...v, compare: xb[i].value })), size: 300 })}<p>cheio: ${esc(A.name)}<br>tracejado: ${esc(B.name)}</p></div>` : ''}
          <div class="comparar-dados">${both.slice(0, 9).map((x) => duelBar({ label: x.label, a: String(x.value), b: String(other.get(x.id).value) })).join('')}</div></div>${one(B, 'b')}</section>`;
    },
    act: { open: (el) => flow.go('car-jogador', { id: el.dataset.id }) },
  });
}

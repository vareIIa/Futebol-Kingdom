// Aba Campeonato: as portas das consultas em letra de cartaz e, no papel, o que cada
// uma tem de novo.
import { letterList, crest, esc } from '../../../kit.js';
import { teamOf, tableCut, gameLine, newsItem, plural } from '../pecas.js';
import { repaint } from '../consultas/comum.js';

const SECS = [['tabela', 'Tabela', 'car-tabela', {}], ['copa', 'Copa', 'car-tabela', { tab: 'CUP' }], ['gols', 'Artilheiros', 'car-tabela', { tab: 'gols' }], ['agenda', 'Calendário', 'car-calendario', {}], ['jornal', 'Jornal', 'car-noticias', {}], ['atas', 'História', 'car-historico', {}]];

export function abaCampeonato(flow, app, run) {
  const { K } = run, div = () => run.c.clubs[run.c.clubId].div;
  const paper = {
    tabela: (p) => tableCut(p.hub.table, 10),
    copa: () => {
      const C = K.cup(run.c), mine = C.stages.flatMap((s) => s.games).filter((g) => g.mine != null);
      const now = C.champion ? `${teamOf(C.champion).name} levou a taça.` : C.mine.alive ? 'Seguimos vivos.' : 'Caímos fora. Ano que vem tem mais.';
      return `<p class="tec-frase">${esc(now)}</p>${mine.map((g) => gameLine(g)).join('') || '<p class="nada">O primeiro sorteio ainda não saiu.</p>'}<p class="tec-rodape">${C.champion ? '' : `Ainda na disputa: ${plural(C.alive.length, 'clube', 'clubes')}.`}</p>`;
    },
    gols: () => {
      const L = K.goalScorers(run.c, div(), 6).goals;
      return `<ol class="tec-gols">${L.map((x, i) => `<li><b class="num">${i + 1}</b>${crest(teamOf(x.club), 34)}<p>${esc(x.name)}<span>${esc(x.clubName)}</span></p><i class="num">${x.value}</i></li>`).join('')}</ol>${L.length ? '' : '<p class="nada">Ninguém marcou ainda.</p>'}`;
    },
    agenda: () => `<h3 class="secao">Vem aí</h3>${K.calendar(run.c).flatMap((w) => w.games).filter((g) => !g.played).slice(0, 6).map((g) => gameLine(g)).join('') || '<p class="nada">Não há mais jogos este ano.</p>'}`,
    jornal: () => K.news(run.c, 5).map((n) => newsItem(n)).join('') || '<p class="nada">A primeira edição sai na semana que vem.</p>',
    atas: () => { const H = K.history(run.c); return H.length ? H.slice(-5).reverse().map((h) => `<div class="tec-ano"><b class="num">${h.year}</b>${crest(teamOf(h.champs.D1), 40)}<span>${esc(teamOf(h.champs.D1).name)}</span></div>`).join('') : '<p class="nada">Este é o seu primeiro ano. A primeira ata sai em setembro.</p>'; },
  };
  const names = { tabela: () => K.COMPS[`D${div()}`].name, copa: () => K.COMPS.CUP.name, gols: () => 'Artilheiros', agenda: () => `Agenda de ${run.c.year}`, jornal: () => 'Gazeta do Alambrado', atas: () => 'Campeões da liga' };
  const body = (p) => `<h2 class="titulo">${esc(names[p.look]())}</h2><div class="conteudo">${paper[p.look](p)}</div>`;

  return {
    id: 'campeonato', label: 'Campeonato',
    enter: (p) => { p.look = p.look || 'tabela'; },
    start: (p) => `ver:${p.look}`,
    render: (p) => `<div class="lambe tec-portas">${letterList(SECS.map(([id, label]) => ({ id: `ver:${id}`, act: 'consult', label, size: 5.6, ok: 'Abrir', first: id === p.look, data: { sec: id } })), { group: 'portas' })}</div><div class="folha papel tec-sec">${body(p)}</div>`,
    focus: (id, p) => { const [g, sec] = id.split(':'); if (g === 'ver' && sec !== p.look) { p.look = sec; repaint(flow, '.tec-sec', body(p)); } },
    act: { consult: (el) => { const [, , name, params] = SECS.find(([id]) => id === el.dataset.sec); flow.go(name, { ...params }); } },
  };
}

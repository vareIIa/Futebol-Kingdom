// Peças das consultas (tabela, calendário, fichas) e da carreira de técnico. Só HTML.
//
//   clubPoster(id, pé)      o nome do clube em letra de cartaz, com escudo e uniforme
//   repaint(flow, sel, html) troca um pedaço da tela sem refazer o resto (foco anda rápido)
//   startAt(flow, p, id)    primeiro foco de uma tela que abre no meio da lista
//   mark('V'|'E'|'D')       resultado por forma: cheio, vazado, riscado
//   resultOf(jogo, clube)   'V' | 'E' | 'D' | '' (não jogado); pênaltis contam
//   band({ label, value, range })  medida; o que não se sabe aparece como faixa
//   shown(p, 'ovr')         nota em texto: "74" ou "68–77"
//   axes(p)                 os seis eixos do radar a partir dos atributos
import { esc, crest, kitArt, nameLines, mountPhotos } from '../../../kit.js';
import { fitAll } from '../../../type.js';
import { teamOf, narrow } from '../pecas.js';

export const dec = (v, n = 1) => v.toFixed(n).replace('.', ',');
export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
export const thousands = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '.');
export const signed = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
export const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const cap = (s) => s[0].toLocaleUpperCase('pt-BR') + s.slice(1);

// Folha apertada (4:3 ou baixa): as tabelas largas deixam de fora as colunas de apoio.
export const tight = () => narrow() || innerHeight < 800;

// Letra de cartaz com o tamanho limitado: nome curto não vira uma parede.
export const letters = (lines, size, max = size * 1.5) => lines.map((l) => `<div class="letra-linha"><span class="caber" data-fit="${size}" data-fit-max="${max}">${esc(l)}</span></div>`).join('');

export function clubPoster(id, foot = '') {
  const t = teamOf(id);
  return `<div class="clube-letra">${letters(nameLines(t.name), 7.4, 9.5)}</div>${foot}<div class="clube-figuras">${crest(t, 176)}${kitArt(t.kit, { h: 14 })}</div>`;
}

export function repaint(flow, sel, html) {
  const el = flow.box.querySelector(sel);
  if (!el) return;
  el.innerHTML = html; fitAll(el); mountPhotos(el);
}

// Chamar em mount(): vale só na primeira vez de cada aba.
export function startAt(flow, p, id) {
  const key = `${flow.cur}/${p.tab || ''}`;
  p.opened = p.opened || {};
  if (p.opened[key]) return;
  p.opened[key] = true;
  if (id) flow.panel.focusId(id);
}

const WORD = { V: 'vitória', E: 'empate', D: 'derrota' };
export const mark = (r) => `<i class="res res-${r}" title="${WORD[r]}">${r}</i>`;
export const lastFive = (list) => `<span class="cinco">${Array.from({ length: 5 - list.length }, () => '<i class="res res-nada"></i>').join('')}${list.map(mark).join('')}</span>`;

export function resultOf(g, id) {
  if (!g.played) return '';
  const i = g.home.id === id ? 0 : 1, d = g.score[i] - g.score[1 - i] || (g.pens ? g.pens[i] - g.pens[1 - i] : 0);
  return d > 0 ? 'V' : d < 0 ? 'D' : 'E';
}
export const scoreText = (g) => `${g.score[0]} × ${g.score[1]}`;

// Gols de um jogo no formato de kit.sumula; quem marcou mais de um aparece uma vez só.
export function goalsOf(g) {
  const out = [];
  for (const x of g.goals) {
    const same = out.find((o) => o.side === x.team && o.pid === x.id && o.own === x.own);
    if (same) { same.more = `${same.more ? `${same.more}, ` : ''}${x.min}’`; same.note = `${x.own ? 'contra, ' : ''}também aos ${same.more}`; continue; }
    out.push({ min: x.min, side: x.team, name: x.name || 'Gol', pid: x.id, own: x.own, note: x.own ? 'contra' : x.assist ? `passe de ${x.assist}` : '' });
  }
  return out;
}

// ---------- medidas ----------

const pct = (v, max) => `${((Math.max(0, Math.min(max, v)) / max) * 100).toFixed(1)}%`;
// value conhecido: barra cheia. range [a, b]: certeza até a, hachura de a a b. Nem um
// nem outro: "sem informação".
export function band({ label, value = null, range = null, max = 99, main = false, delta = 0 }) {
  const known = value != null, text = known ? Math.round(value) : range ? `${range[0]}–${range[1]}` : '?';
  const bar = known ? `<i style="width:${pct(value, max)}"></i>` : range ? `<i style="width:${pct(range[0], max)}"></i><u style="left:${pct(range[0], max)};width:${pct(range[1] - range[0], max)}"></u>` : '';
  return `<div class="faixa${main ? ' faixa-forte' : ''}${known ? '' : range ? ' faixa-vaga' : ' faixa-cega'}"><span>${esc(label)}</span><em>${bar}</em><b class="num">${text}</b>${delta ? `<small class="${delta > 0 ? 'sobe' : 'cai'}">${delta > 0 ? '▲' : '▼'}${Math.abs(delta)}</small>` : ''}</div>`;
}
export const shown = (p, key = 'ovr') => (p[key] != null ? String(p[key]) : p[`${key}Range`] ? (p[`${key}Range`][0] === p[`${key}Range`][1] ? String(p[`${key}Range`][0]) : `${p[`${key}Range`][0]}–${p[`${key}Range`][1]}`) : '?');

const AXES = [['Velocidade', ['pace', 'accel']], ['Finalização', ['shooting', 'composure']], ['Passe', ['passing', 'vision']], ['Drible', ['dribbling', 'firstTouch']], ['Marcação', ['tackling', 'heading']], ['Físico', ['strength', 'stamina']]];
const GK_AXES = [['Reflexo', ['reflexes']], ['Envergadura', ['reach']], ['Firmeza', ['handling']], ['Colocação', ['positioning']], ['Saída', ['rushing']], ['Reposição', ['kicking']]];
// value é o alto da faixa e compare o baixo, quando ainda não se conhece o jogador.
// null: nada observado.
export function axes(p) {
  const at = Object.fromEntries(p.attrs.map((a) => [a.id, a])), list = p.pos === 'GOL' ? GK_AXES : AXES;
  const out = list.map(([label, ids]) => {
    const A = ids.map((k) => at[k]).filter(Boolean), avg = (f) => A.reduce((s, a) => s + f(a), 0) / A.length;
    if (A.some((a) => a.value == null && !a.range)) return null;
    return A[0].value != null ? { label, value: avg((a) => a.value) } : { label, value: avg((a) => a.range[1]), compare: avg((a) => a.range[0]) };
  });
  return out.includes(null) ? null : out;
}

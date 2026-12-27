// Peças que os dois modos da carreira usam. Devolvem HTML, ou bonecos da vitrine.
//
//   teamOf(id)                    time (cores, escudo) de clube, seleção ou peneira
//   doll(run, id, mais)           boneco de um jogador do mundo · me(run, mais): o usuário
//   stranger(nome, mais)          boneco de quem não joga (técnico, médico, jornalista)
//   topo(run, { money, date })    faixa de cima da central: abas, clube, dinheiro e data
//   gameLine(g, o)                linha de jogo: data, casa, placar ou hora, visitante
//   tableCut(rows, n)             trecho da tabela em volta do clube do usuário
//   newsItem(n, o)                notícia curta
//   gauge({ label, value, note }) medida de 0 a 100 com nome do estado
//   change({ label, from, to })   a mesma, enchendo do valor antigo ao novo
//   custas(hints)                 o que uma resposta muda, em setas · efeito(x, i): o que mudou
//   tip(run, id, texto)           dica que só aparece na primeira vez
//   narrow()                      a tela é das mais quadradas (4:3)?
//   beats(p, dt, raiz, som)       entrada em tempos: [data-em="1.2"] ganha a classe `ja`
//                                 1,2 s depois de a tela abrir
import * as K from '../../../career/index.js';
import { lookFromSeed } from '../../../data/looks.js';
import { esc, nav, crest } from '../../kit.js';

export const teamOf = (id) => K.teamOf(id) || null;
export const { money } = K;
export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
export const comma = (v, d = 1) => Number(v).toFixed(d).replace('.', ',');
export const upper = (s) => String(s).toLocaleUpperCase('pt-BR');
// "o Farol da Barra Nova", "do Farol...": o artigo vem com o time.
const ART = { a: ['a', 'da', 'na', 'à'], o: ['o', 'do', 'no', 'ao'], as: ['as', 'das', 'nas', 'às'], os: ['os', 'dos', 'nos', 'aos'] };
export const the = (id) => { const t = teamOf(id); return `${ART[t.art || 'o'][0]} ${t.name}`; };
export const ofThe = (id) => { const t = teamOf(id); return `${ART[t.art || 'o'][1]} ${t.name}`; };

// ---------- bonecos ----------

// club: de que clube é a camisa (sem ele, o do jogador).
export function doll(run, id, { club, ...more } = {}) {
  const p = run.c.players[id];
  if (!p) return null;
  const t = teamOf(club || p.club || run.c.clubId);
  return { look: p.look, kit: t ? t.kit : undefined, gk: p.pos === 'GOL', number: p.num || 10, name: p.name, height: p.height, foot: p.foot, pose: 'bracos_cruzados', ...more };
}
export function me(run, more = {}) {
  const c = run.c;
  if (c.me) return doll(run, c.me.id, { celebration: c.players[c.me.id].celebration, ...more });
  const { club, ...rest } = more, t = teamOf(club || c.clubId);
  return { look: { ...c.boss.look, outfit: 'agasalho' }, kit: t ? t.kit : undefined, name: c.boss.name, height: 1.8, pose: 'bracos_cruzados', ...rest };
}
export const seedOf = (s) => { let h = 2166136261; for (const x of String(s)) h = Math.imul(h ^ x.charCodeAt(0), 16777619) >>> 0; return h; };
// O mesmo nome tem sempre a mesma cara.
export const stranger = (name, more = {}) => ({ look: { ...lookFromSeed(seedOf(name)), outfit: 'agasalho' }, height: 1.7 + (seedOf(name) % 17) / 100, name, pose: 'espera', ...more });

// Classe da carteirinha quando o nome não cabe numa linha.
export const longName = (s) => (s.length > 14 ? 'nome-longo' : '');

// Tela mais quadrada (4:3): a folha ocupa mais, e a letra do cartaz tem de caber no resto.
export const narrow = () => innerWidth / innerHeight < 1.5;

// ---------- faixa de cima ----------

export function topo(run, { money: cash, date }) {
  return `<header class="car-topo"><!--abas--><p>${run.team ? crest(run.team, 36) : ''}<b class="num">${esc(cash)}</b><span>${esc(date)}</span></p></header>`;
}

// ---------- jogo, tabela e notícia ----------

// O jogo desta semana, aquele que "seguir a semana" alcança; null se não há.
export const soon = (h) => (h && h.next && h.next.week === h.week ? h.next : null);
// O nome do Start na central, igual no botão da folha e na barra de comandos.
export const goLabel = (h) => (soon(h) ? 'Ir para o jogo' : 'Seguir a semana');
// Fase do jogo em texto; amistoso não tem fase, tem época.
export const phaseOf = (g) => (g.comp.id === 'FRI' ? 'pré-temporada' : g.stage === g.comp.name ? '' : g.stage);
const goals = (g) => (g.played ? `<b class="num">${g.score[0]} × ${g.score[1]}</b>${g.pens ? `<small class="num">${g.pens[0]} a ${g.pens[1]} nos pênaltis</small>` : ''}` : `<b class="hora">${esc(g.kick)}</b>`);
// g: jogo do motor. o: { id, act, ok, data } se a linha recebe foco. date: false, sem a data.
export function gameLine(g, { date = true, ...o } = {}) {
  const side = (s, i) => `<span class="jogo-time${g.mine === i ? ' meu' : ''}">${crest(teamOf(s.id), 28)}<span>${esc(s.name)}</span></span>`;
  const body = `${date ? `<span class="jogo-data num">${esc(g.date.short)}</span>` : ''}${side(g.home, 0)}<span class="jogo-meio">${goals(g)}</span>${side(g.away, 1)}`, cls = `jogo-linha${date ? '' : ' sem-data'}${g.mine != null ? ' minha' : ''}`;
  return o.id ? `<button type="button" class="${cls}"${nav(o)}>${body}</button>` : `<div class="${cls}">${body}</div>`;
}

// Pedaço da tabela (rows: hub.table) com o clube do usuário o mais perto do meio possível.
const cutAt = (rows, n, at = rows.findIndex((r) => r.mine)) => Math.max(0, Math.min(rows.length - n, Math.max(0, at) - Math.floor(n / 2)));
export function tableCut(rows, n = 5) {
  const from = cutAt(rows, n);
  return `<ol class="trecho">${rows.slice(from, from + n).map((r) => `<li class="${r.mine ? 'meu' : ''}"><b class="num">${r.pos}</b>${crest(teamOf(r.id), 26)}<span>${esc(r.name)}</span><i class="num">${r.pts}</i></li>`).join('')}</ol>`;
}

export const newsItem = (n, { text = true } = {}) => `<article class="noticia"><b>${esc(n.title)}</b>${text ? `<p>${esc(n.text)}</p>` : ''}</article>`;

// ---------- medidas ----------

const bar = (cls, k, from = null) => `<span class="medida-barra ${cls}" style="--k:${k.toFixed(3)}${from == null ? '' : `;--de:${from.toFixed(3)}`}"><i></i></span>`;
const k01 = (v, max) => Math.min(1, Math.max(0, v / max));
// note: o estado em palavra ("Em observação"); sem ela, o número.
export const gauge = ({ label, value, max = 100, note, low = false }) => `<div class="estado${low ? ' estado-baixo' : ''}"><span>${esc(label)}</span>${bar('', k01(value, max))}<b class="num">${esc(note ?? Math.round(value))}</b></div>`;
// A barra parte de `from` e vai a `to` quando a linha ganha a classe `ja` (beats).
export function change({ label, from, to, max = 100, at = 0, unit = '' }) {
  const d = Math.round(to) - Math.round(from);
  return `<div class="estado muda" data-em="${at}"><span>${esc(label)}</span>${bar('', k01(to, max), k01(from, max))}<b class="num">${Math.round(to)}${unit}</b><em class="${d > 0 ? 'sobe' : d < 0 ? 'cai' : ''}">${d > 0 ? `▲ ${d}` : d < 0 ? `▼ ${-d}` : '='}</em></div>`;
}

const custa = (h) => `<span class="custa ${h.dir > 0 ? 'sobe' : 'cai'}">${(h.dir > 0 ? '▲' : '▼').repeat(h.size)} ${esc(h.label)}</span>`;
export const custas = (hs) => hs.map(custa).join('') || '<span class="custa">não muda nada</span>';
export const quanto = (x) => x.text || (Math.abs(x.delta) >= 1 ? `${x.delta > 0 ? '+' : '−'}${Math.round(Math.abs(x.delta))}` : 'um pouco');
export const efeito = (x, i) => `<li data-em="${(0.35 + i * 0.22).toFixed(2)}" class="${x.delta > 0 ? 'sobe' : 'cai'}"><b>${x.delta > 0 ? '▲' : '▼'} ${esc(x.label)}</b><span class="num">${esc(quanto(x))}</span></li>`;

export const tip = (run, id, text) => (run.firstTime(id) ? `<p class="dica-nova">${esc(text)}</p>` : '');

// ---------- entrada em tempos ----------

// O relógio fica nos parâmetros da tela (p.t): redesenhar não recomeça a entrada. Chame
// em mount com dt 0 e em tick. som: { classe: nome do som de flow.play } tocado na vez.
export function beats(p, dt, root, play = null) {
  p.t = (p.t || 0) + Math.min(dt, 0.05);
  for (const el of root.querySelectorAll('[data-em]:not(.ja)')) {
    if (p.t < Number(el.dataset.em)) continue;
    el.classList.add('ja');
    if (play && dt && el.dataset.som) play(el.dataset.som);
  }
}

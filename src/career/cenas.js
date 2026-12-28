// Cenas da história: qual entra agora, o que a tela recebe e o que a resposta muda. Os textos
// estão em historia.js (linha principal) e fios.js (visitas); o formato, em docs/vida.md.
import { PRINCIPAL, capitulosDe } from './historia.js';
import { CENAS_DOS_FIOS, FIOS } from './fios.js';
import { cityOf, lifeContext, voices, sumFx } from './vida.js';
import { applyFx, hints, absWeek } from './events.js';
import { rngOf } from './rng.js';
import { weekOf } from './calendar.js';
import { money } from './players.js';
import { fill } from './text.js';

const TODAS = [...PRINCIPAL, ...CENAS_DOS_FIOS];
export const sceneById = (id) => TODAS.find((s) => s.id === id);
// Parada da fila, com os nomes já sorteados: a cena lê igual toda vez que a tela abrir.
export const sceneStop = (c, id) => ({ type: 'scene', id, v: voices(c) });

// A cena da linha principal que cabe neste gancho, ou null. No máximo uma por semana, fora
// os ganchos que quase não aparecem (fim do ano e convocação).
const RAROS = ['ano', 'convoca'];
export function storyStop(c, em) {
  const L = c.me.life, now = absWeek(c);
  if (L.shown === now && !RAROS.includes(em)) return null;
  const x = lifeContext(c), s = PRINCIPAL.find((q) => q.em && [].concat(q.em).includes(em) && !(q.id in L.seen) && (!q.quando || q.quando(x)));
  if (!s) return null;
  L.shown = now;
  return sceneStop(c, s.id);
}

const NOMES = { mae: 'Mãe', duda: 'Duda', binho: 'Binho', nonato: 'Seu Nonato', marlene: 'Marlene Couto', instrutor: 'Instrutor', medica: 'Doutora', olheiro: 'Homem do boné' };
const nomeDe = (v, quem) => NOMES[quem] || v[quem === 'agente' ? 'agent' : quem];
// Uma linha do roteiro no formato da tela: enquadramento, fala ou narração.
function linha(v, q) {
  if (!Array.isArray(q)) return { lugar: q.lugar, hora: q.hora, gente: q.gente, p: q.p ? Object.fromEntries(Object.entries(q.p).map(([k, w]) => [k, typeof w === 'string' ? fill(w, v) : w])) : {} };
  const [quem, t, de] = q;
  return quem ? { quem, nome: nomeDe(v, quem), t: fill(t, v), de: de || null } : { t: fill(t, v) };
}
const roteiro = (s, x) => (typeof s.falas === 'function' ? s.falas(x) : s.falas);
const resumoDe = (s, x, v) => fill(typeof s.resumo === 'function' ? s.resumo(x) : s.resumo, v);
const custo = (o) => Math.max(0, -((o.fx && o.fx.cash) || 0));

export function sceneView(c, stop) {
  const s = sceneById(stop.id), L = c.me.life, x = lifeContext(c), v = stop.v, all = roteiro(s, x), at = all.findIndex((q) => q.pergunta);
  return {
    type: 'scene', id: s.id, titulo: s.titulo, sub: fill(s.sub, v), resumo: resumoDe(s, x, v), breve: c.options.scenes === 'resumo', paisagem: cityOf(c).paisagem, gente: v.ids, nomes: { agente: v.agent, coach: v.coach },
    capitulo: s.abre && !L.story.some((q) => q.cap === s.cap) ? { n: s.cap, ...capitulosDe(c)[s.cap] } : null, fio: s.fio ? { id: s.fio, nome: FIOS[s.fio].nome, titulo: FIOS[s.fio].titulo, passo: s.passo } : null,
    falas: all.slice(0, at).map((q) => linha(v, q)), depois: all.slice(at + 1).map((q) => linha(v, q)),
    opcoes: all[at].pergunta.map((o, index) => ({ o, index })).filter(({ o }) => !o.se || o.se(x)).map(({ o, index }) => ({ index, label: fill(o.t, v), can: c.me.cash >= custo(o), why: c.me.cash >= custo(o) ? null : `Faltam ${money(custo(o) - c.me.cash)}`, hints: hints(c, o.fx, v) })),
  };
}
// Aplica a resposta e guarda a cena na história. Devolve as falas que ela destrava.
export function runScene(c, stop, index) {
  const s = sceneById(stop.id), L = c.me.life, x = lifeContext(c), v = stop.v, o = roteiro(s, x).find((q) => q.pergunta).pergunta[index], now = absWeek(c);
  if (!o || (o.se && !o.se(x))) return { ok: false, message: 'Essa resposta não existe mais.' };
  if (c.me.cash < custo(o)) return { ok: false, message: `Faltam ${money(custo(o) - c.me.cash)}.` };
  if (s.cap != null) L.chapter = s.cap;
  L.seen[s.id] = now;
  if (s.fio) { L.thread[s.fio] = s.passo; L.since[s.fio] = now; }
  L.story.push({ id: s.id, cap: L.chapter, y: c.year, w: weekOf(c), t: resumoDe(s, x, v), esc: fill(o.t, v) });
  return { ok: true, jogo: s.jogo || null, falas: o.entao.map((q) => linha(v, q)), changes: applyFx(c, rngOf(c), sumFx(s.fx, o.fx), v, s.titulo) };
}

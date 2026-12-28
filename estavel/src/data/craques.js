// Personagens criados pelo jogador: até oito, guardados no navegador, e a entrada
// deles na partida rápida. O formato é o que newCareer({ player }) recebe:
//   { id, kind: 'jogador' | 'tecnico', first, last, nick, number, pos, style, foot: 'R' | 'L',
//     height, celebration, club, look, createdAt }
// club: id do clube cuja camisa ele veste nos menus e na foto (não prende ninguém:
// na partida ele joga pelo time que você escolher).
import { store } from '../core/store.js';
import { previewPlayer, creationOptions, nameAllowed } from '../career/index.js';
import { POS, slotsOf, toSim, overallExact } from '../career/positions.js';
import { fitOverall, starsFor } from '../career/players.js';
import { rollName } from '../career/names.js';

const KEY = 'futebol.craques.v1';
export const MAX_CRAQUES = 8;

// ---------- guardados ----------

const read = () => { const d = store.get(KEY, null); return { list: d && Array.isArray(d.list) ? d.list.filter((c) => c && c.id && c.look) : [], last: (d && d.last) || null }; };
const write = (d) => store.set(KEY, d);

export const listCraques = () => read().list;
export const craqueById = (id) => read().list.find((c) => c.id === id) || null;
export const isFull = () => read().list.length >= MAX_CRAQUES;
// O último usado (o que aparece no menu e entra na partida rápida).
export function lastCraque() { const d = read(); return d.list.find((c) => c.id === d.last) || d.list[0] || null; }
export function useCraque(id) { const d = read(); if (d.list.some((c) => c.id === id)) { d.last = id; write(d); } }

const newId = () => `craque-${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;

// Grava (novo ou editado) e passa a ser o último usado. Devolve o que ficou salvo, ou
// null se não coube (oito já guardados, ou navegador sem espaço).
export function saveCraque(c) {
  const d = read(), at = d.list.findIndex((x) => x.id === c.id);
  if (at < 0 && d.list.length >= MAX_CRAQUES) return null;
  const out = { ...c, id: c.id || newId(), createdAt: c.createdAt || Date.now() };
  if (at < 0) d.list.push(out); else d.list[at] = out;
  d.last = out.id;
  return write(d) ? out : null;
}
export function duplicateCraque(id) { const c = craqueById(id); return c ? saveCraque({ ...c, id: '', createdAt: 0 }) : null; }
export function deleteCraque(id) {
  const d = read();
  d.list = d.list.filter((c) => c.id !== id);
  if (d.last === id) d.last = d.list.length ? d.list[d.list.length - 1].id : null;
  write(d);
}

// ---------- quem ele é ----------

// O nome que vai na camisa: apelido, senão sobrenome, senão nome.
export const shirtName = (c) => (c.nick || c.last || c.first || '').trim();
export const fullName = (c) => [c.first, c.last].filter(Boolean).join(' ').trim();

const opts = creationOptions();
export const NUMBERS = opts.numbers, NICK_MAX = opts.nameMax;
export const POSITIONS = opts.positions; // [{ id, label, height: [min, max], foot, styles }]
export const positionOf = (id) => POSITIONS.find((p) => p.id === id) || null;
export const styleOf = (pos, id) => { const P = positionOf(pos); return (P && P.styles.find((s) => s.id === id)) || null; };

// O que há de errado num nome, em uma frase; '' se está bom. Nome sozinho ainda não é
// julgado contra gente conhecida: "Pedro" só vira problema se ficar sem sobrenome.
export function nameProblem({ first = '', last = '', nick = '' }, done = false) {
  for (const s of [first, last, nick]) if (s && !/^\p{L}[\p{L}\s'.-]*$/u.test(s)) return 'Use só letras, espaço, hífen e apóstrofo.';
  if (done && !first) return 'Falta o nome.';
  if (nick && !nameAllowed('', '', nick)) return 'Esse apelido já é de um jogador conhecido. Invente outro.';
  if ((done || last) && first && !nameAllowed(first, last, '')) {
    return last ? 'Já existe um jogador conhecido com esse nome. Mude o nome ou o sobrenome.' : 'Só com esse nome ele se confunde com um jogador conhecido. Ponha um sobrenome.';
  }
  return '';
}

export function randomName() {
  for (;;) {
    const n = rollName(Math.random), o = { first: n.first, last: n.last, nick: n.nick || '' };
    if (o.nick.length <= NICK_MAX && !nameProblem(o, true)) return o;
  }
}

// ---------- na partida rápida ----------

// Vaga da formação que é dele: a da posição ou, se o time não a usa, a vizinha em que
// ele rende mais.
export function slotFor(formation, pos) {
  const fit = (s) => (s.pos === pos ? 2 : POS[pos].near[s.pos] || 0);
  return slotsOf(formation).filter((s) => s.slot > 0).sort((a, b) => fit(b) - fit(a) || a.slot - b.slot)[0];
}

const LINE = { DF: 'defense', MF: 'midfield', FW: 'attack' };
const EDGE = 4; // quanto ele fica acima da linha do time: aparece, sem carregar os outros

// Ele no formato da partida, com os próprios atributos (estilo, altura) levados à nota `nivel`.
export function naPartida(c, nivel) {
  const q = previewPlayer(c), a = Object.fromEntries(q.attrs.map((x) => [x.id, x.value]));
  fitOverall(a, q.pos, nivel);
  return {
    id: c.id, name: shirtName(c), number: c.number, pos: q.pos, ovr: Math.round(overallExact(a, q.pos)), attrs: toSim(a), height: c.height, foot: c.foot, weakFoot: 0.65,
    stars: starsFor(a.dribbling, q.pos), look: c.look, celebration: c.celebration,
  };
}

// Partida rápida com o craque no time do jogador. mode: 'nao' | 'time' | 'solo'. Ele
// entra na vaga dele, no nível do time; o titular que perde a vaga vai para o banco, no
// lugar do reserva de linha mais fraco.
export function withCraque(spec, mode, c = lastCraque()) {
  if (!c || (mode !== 'time' && mode !== 'solo')) return spec;
  const [T, other] = spec.teams, { slot, pos } = slotFor(T.formation, c.pos);
  const out = T.squad[slot], weak = T.bench.filter((p) => p.pos !== 'GOL').reduce((x, y) => (y.ovr < x.ovr ? y : x));
  const squad = T.squad.slice(), bench = T.bench.map((p) => (p === weak ? out : p));
  squad[slot] = { ...naPartida(c, Math.min(92, T.ratings[LINE[POS[c.pos].role]] + EDGE)), pos };
  // A camisa é dele: quem usava o número pega o primeiro livre.
  const used = new Set([...squad, ...bench].map((p) => p.number));
  let free = NUMBERS[0];
  while (used.has(free)) free++;
  const renumber = (p) => (p.id !== c.id && p.number === c.number ? { ...p, number: free } : p);
  return { ...spec, teams: [{ ...T, squad: squad.map(renumber), bench: bench.map(renumber) }, other], lock: mode === 'solo' ? { slot, stay: true } : null };
}

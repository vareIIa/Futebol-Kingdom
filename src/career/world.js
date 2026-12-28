// O mundo da carreira: os vinte clubes, os elencos do primeiro dia e a safra anual.
import { TEAM_DB, teamById } from '../data/teams.js';
import { POS, POS_KEYS, slotsOf } from './positions.js';
import { int, real, chance, pick, weighted, gauss, clamp, rngFrom } from './rng.js';
import { makePlayer, fitOverall, refresh, fairWage, nice, valueOf } from './players.js';
import { rollStaff } from './names.js';
import { STYLES } from './lineup.js';
import { setCaps } from './finance.js';
import { ehGente } from './duo.js';

export const START_YEAR = 2027;

export const newId = (c, prefix = 'j') => `${prefix}${c.nextId++}`;
export const teamOf = (clubId) => teamById(clubId);
export const clubOf = (c, p) => (p.club ? c.clubs[p.club] : null);
export const squadOf = (c, clubId) => c.clubs[clubId].squad.map((id) => c.players[id]);
export const takenNames = (c) => new Set(Object.values(c.players).map((p) => p.name));

// ---------- entrar e sair de clube ----------

const FAV = { GOL: [1, 12, 22], ZAG: [3, 4, 13, 14], LD: [2, 22, 32], LE: [6, 16, 26], VOL: [5, 15, 25], MC: [8, 18, 28], MEI: [10, 20, 30], PD: [7, 17, 27], PE: [11, 21, 31], ATA: [9, 19, 29, 99] };
export function giveNumber(c, p, wish = 0) {
  const used = new Set(squadOf(c, p.club).filter((q) => q !== p).map((q) => q.num));
  const list = [wish, ...FAV[p.pos]].filter((n) => n > 0 && n < 100 && !used.has(n));
  p.num = list.length ? list[0] : 0;
  for (let n = 23; !p.num; n++) if (!used.has(n)) p.num = n;
}
// Tira do clube atual (ou da lista de livres) e põe no novo; null = fica sem clube.
export function moveTo(c, p, clubId, number = 0) {
  if (p.club) {
    const k = c.clubs[p.club];
    k.squad = k.squad.filter((id) => id !== p.id);
    if (k.captain === p.id) k.captain = null;
  } else c.free = c.free.filter((id) => id !== p.id);
  p.club = clubId; p.listed = null;
  if (clubId) { c.clubs[clubId].squad.push(p.id); giveNumber(c, p, number); }
  else { p.num = 0; p.wage = 0; p.rel = 0; p.loan = null; c.free.push(p.id); }
}
// Some do mundo (aposentadoria, desistência).
export function removePlayer(c, p) {
  if (p.club) { const k = c.clubs[p.club]; k.squad = k.squad.filter((id) => id !== p.id); if (k.captain === p.id) k.captain = null; }
  else c.free = c.free.filter((id) => id !== p.id);
  delete c.players[p.id];
}

// ---------- contrato padrão ----------

export function signDefault(c, r, p, years = int(r, 1, 3)) {
  p.wage = nice(fairWage(p, c.year) * real(r, 0.9, 1.1));
  p.until = c.year + years;
  p.rel = nice(valueOf(p, c.year) * real(r, 1.6, 2.6));
}
// Papel no elenco pela ordem de nota: é o que a máquina promete a cada um.
export function setRoles(c, clubId) {
  const list = squadOf(c, clubId).sort((a, b) => b.ovr - a.ovr);
  list.forEach((p, i) => { if (!ehGente(c, p.id)) p.role = c.year - p.born <= 20 && i > 10 ? 'promessa' : i < 3 ? 'estrela' : i < 11 ? 'titular' : i < 18 ? 'rodizio' : 'reserva'; });
  const k = c.clubs[clubId];
  if (!k.captain || !c.players[k.captain] || c.players[k.captain].club !== clubId) {
    const best = list.filter((p) => p.pos !== 'GOL' && !ehGente(c, p.id)).slice(0, 14)
      .sort((a, b) => (b.per === 'lider') * 6 + (c.year - b.born) - (a.per === 'lider') * 6 - (c.year - a.born) || (a.id < b.id ? -1 : 1))[0];
    k.captain = best ? best.id : null;
  }
}

// ---------- elenco do primeiro dia ----------

// Titulares e reservas saem sempre desta semente: os craques de um clube são os mesmos
// em toda carreira e na partida rápida (squads.js). O resto (garotada, livres, contratos,
// técnicos) muda com a semente da carreira.
const CAST_SEED = 2027;

const lineRating = (R, pos) => (POS[pos].role === 'FW' ? R.attack : POS[pos].role === 'MF' ? R.midfield : R.defense);

function castClub(c, r, T, taken) {
  const club = c.clubs[T.id], R = T.ratings, slots = slotsOf(T.formation);
  // Titulares: a média de cada setor bate com a nota do time naquele setor.
  const target = slots.map((s) => lineRating(R, s.pos) + gauss(r) * 2.6);
  for (const role of ['DF', 'MF', 'FW']) {
    const g = slots.map((s, i) => i).filter((i) => { const q = POS[slots[i].pos].role; return q === role || (role === 'DF' && q === 'GK'); });
    if (!g.length) continue;
    const d = lineRating(R, role === 'DF' ? 'ZAG' : role === 'MF' ? 'MC' : 'ATA') - g.reduce((s, i) => s + target[i], 0) / g.length;
    for (const i of g) target[i] += d;
  }
  const add = (o) => { const p = makePlayer(r, { id: newId(c), year: c.year, club: T.id, taken, ...o }); c.players[p.id] = p; club.squad.push(p.id); return p; };
  const first = slots.map((s, i) => add({ pos: s.pos, ovr: target[i], age: Math.round(clamp(26.5 + gauss(r) * 3.4, 19, 35)), last: T.names[i], pace: R.pace }));
  // Velocidade: acerta a média dos dez de linha sem mexer na nota de ninguém.
  const line = first.filter((p) => p.pos !== 'GOL');
  for (let k = 0; k < 4; k++) {
    const d = R.pace - line.reduce((s, p) => s + p.attrs.pace, 0) / line.length;
    if (Math.abs(d) < 0.05) break;
    for (const p of line) { const o = p.ovr; p.attrs.pace = clamp(p.attrs.pace + d, 5, 98); p.attrs.accel = clamp(p.attrs.accel + d * 0.6, 5, 98); fitOverall(p.attrs, p.pos, o); refresh(p); }
  }
  first.forEach((p, i) => { p.num = i + 1; });
  club.captain = first[T.captain].id;
  // Reservas: um por vaga, abaixo do titular.
  for (const s of slots) giveNumber(c, add({ pos: s.pos, ovr: lineRating(R, s.pos) - real(r, 4, 9), age: Math.round(clamp(25 + gauss(r) * 5, 18, 36)), pace: R.pace }));
}
// Os 22 de cada clube, num mundo que já tem os clubes. Devolve os nomes usados.
export function castClubs(c) {
  const r = rngFrom(CAST_SEED), taken = new Set();
  for (const T of TEAM_DB) castClub(c, r, T, taken);
  return taken;
}
// A garotada que fecha o elenco, e o contrato de todo mundo.
function fillSquad(c, r, T, taken) {
  const club = c.clubs[T.id], R = T.ratings;
  const total = int(r, 23, 26);
  const jewel = T.division === 2 ? int(r, 1, 2) : int(r, 0, 2);
  for (let i = club.squad.length; i < total; i++) {
    const star = i - 22 < jewel;
    const pos = i === 22 && !star ? 'GOL' : pick(r, POS_KEYS.slice(star ? 1 : 0));
    const p = makePlayer(r, { id: newId(c), year: c.year, club: T.id, taken, pos, ovr: lineRating(R, pos) - real(r, 7, 13), age: int(r, 17, 20), talent: star ? real(r, 0.75, 1) : real(r, 0.15, 0.6), pace: R.pace });
    c.players[p.id] = p; club.squad.push(p.id); giveNumber(c, p);
  }
  for (const p of squadOf(c, T.id)) signDefault(c, r, p, int(r, 0, 3));
  setRoles(c, T.id);
}

export function createClubs(c, r) {
  c.clubs = {};
  for (const T of TEAM_DB) {
    c.clubs[T.id] = {
      id: T.id, name: T.name, short: T.short, div: T.division, rep: T.reputation, money: T.money, fans: 55,
      coach: { name: rollStaff(r), style: T.style, since: c.year }, president: rollStaff(r), formation: T.formation, tac: { ...STYLES[T.style].tactics },
      squad: [], captain: null, plan: null, led: {}, lastPos: 0, titles: { D1: 0, D2: 0, CUP: 0 },
    };
  }
  const taken = castClubs(c);
  for (const T of TEAM_DB) fillSquad(c, r, T, taken);
  setCaps(c);
  makeFree(c, r, 26);
}
// Completa a lista de jogadores sem clube até n.
export function makeFree(c, r, n) {
  const taken = takenNames(c);
  while (c.free.length < n) {
    const gk = c.free.filter((id) => c.players[id].pos === 'GOL').length < 3;
    const p = makePlayer(r, { id: newId(c), year: c.year, pos: gk ? 'GOL' : pick(r, POS_KEYS), ovr: real(r, 50, 67), age: int(r, 20, 33), taken });
    c.players[p.id] = p; c.free.push(p.id);
  }
}

// ---------- base ----------

// Nível médio que o mundo tinha no primeiro dia, por divisão. A safra puxa o
// nível de volta para cá: sem isso trinta temporadas inflam ou esvaziam as notas.
const TARGET = { 1: 71, 2: 60 };
export function levelOf(c, div) {
  let s = 0, n = 0;
  for (const k of Object.values(c.clubs)) if (k.div === div) for (const p of squadOf(c, k.id)) { s += p.ovr; n++; }
  return n ? s / n : TARGET[div];
}

// Um garoto da base. A estrutura do clube (reputação) pesa, mas joia nasce em qualquer lugar.
export function youth(c, r, clubId, taken, pos = null) {
  const club = c.clubs[clubId];
  const drift = clamp((TARGET[1] + TARGET[2]) / 2 - (levelOf(c, 1) + levelOf(c, 2)) / 2, -5, 5);
  const age = int(r, 16, 18), gem = chance(r, 0.07 + club.rep / 1600);
  const ovr = clamp(43 + (club.rep - 50) * 0.18 + gauss(r) * 3.4 + (age - 16) * 1.6 + (gem ? 4 : 0) + drift * 0.6, 34, 66);
  const talent = clamp((gem ? real(r, 0.8, 1.05) : real(r, 0.2, 0.78)) + drift * 0.035, 0.05, 1.1);
  return makePlayer(r, { id: newId(c), year: c.year, pos: pos || pick(r, POS_KEYS), ovr, age, club: null, taken, talent });
}

// Posição em que o elenco está mais curto.
export function thinnest(c, r, clubId) {
  const slots = slotsOf(c.clubs[clubId].formation), sq = squadOf(c, clubId);
  const need = {};
  for (const s of slots) need[s.pos] = (need[s.pos] || 0) + 2;
  need.GOL = 3;
  return weighted(r, Object.keys(need), (k) => Math.max(0, need[k] - sq.filter((p) => p.pos === k).length) + 0.02) || 'MC';
}

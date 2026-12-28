// Mercado: transferências entre os clubes da máquina, renovações, dispensas e a
// manutenção dos elencos. As negociações do usuário ficam em deals.js.
import { POS, slotsOf } from './positions.js';
import { clamp, chance, int, real, weighted } from './rng.js';
import { ageOf, valueOf, fairWage, nice, money } from './players.js';
import { moveTo, removePlayer, signDefault, setRoles, squadOf, youth, thinnest, takenNames } from './world.js';
import { book, budgetOf } from './finance.js';
import { tell } from './news.js';
import { the, toThe, byThe } from './text.js';
import { ehGente } from './duo.js';

export const MIN_SQUAD = 18, MAX_SQUAD = 28, MIN_GK = 2;
const userClub = (c) => (c.mode === 'manager' ? c.clubId : null);
const isMe = (c, p) => ehGente(c, p.id);
export const keepersOf = (c, clubId) => squadOf(c, clubId).filter((p) => p.pos === 'GOL').length;

// Pode perder esse jogador sem ficar abaixo do mínimo?
export const canLose = (c, p, floor = MIN_SQUAD + 2) => !!p.club && c.clubs[p.club].squad.length > floor && (p.pos !== 'GOL' || keepersOf(c, p.club) > MIN_GK);

// Importância no elenco (0 = o melhor) e o preço que o clube pede.
export const rankIn = (c, p) => squadOf(c, p.club).filter((q) => q.ovr > p.ovr || (q.ovr === p.ovr && q.id < p.id)).length;
export function askingPrice(c, p) {
  const rank = rankIn(c, p), young = ageOf(p, c.year) <= 21 && p.pot - p.ovr >= 10;
  let k = 1.05 + (rank < 3 ? 0.55 : rank < 11 ? 0.28 : rank < 17 ? 0.05 : -0.12) + (young ? 0.2 : 0);
  if (p.listed) k = p.listed.price ? p.listed.price / Math.max(1, valueOf(p, c.year)) : 0.85;
  if (c.clubs[p.club].money < 0) k *= 0.85;
  const ask = valueOf(p, c.year) * k;
  return nice(p.rel ? Math.min(ask, p.rel) : ask);
}
// Quanto ele quer ir para esse clube (0 a 1). papel: ROLES prometido.
const ROLE_PULL = { estrela: 16, titular: 9, rodizio: 0, promessa: -2, reserva: -9 };
export function appeal(c, p, clubId, role = 'rodizio', wage = null) {
  const to = c.clubs[clubId], from = p.club ? c.clubs[p.club] : null;
  const need = p.ovr + (ageOf(p, c.year) <= 22 ? (p.pot - p.ovr) * 0.25 : 0);
  let v = (to.rep - (from ? from.rep : 52)) * 1.1 + ROLE_PULL[role] + (to.rep + 3 - need) * 0.35 + (from ? (45 - p.morale) * 0.35 : 14);
  if (from) v += p.per === 'fiel' ? -10 : p.per === 'ambicioso' ? (to.rep > from.rep ? 8 : -8) : 0;
  if (wage) v += clamp((wage / Math.max(1, p.wage || fairWage(p, c.year)) - 1) * 34, -30, 40);
  return clamp(0.5 + v / 60, 0, 1);
}

// Executa a transferência. loan: ele volta no fim da temporada.
export function transfer(c, p, to, { fee = 0, wage = null, years = null, role = null, release = null, loan = false, number = 0, quiet = false } = {}) {
  const from = p.club;
  if (from && fee) book(c, from, 'vendas', fee);
  if (fee) book(c, to, 'compras', -fee);
  const keep = { wage: p.wage, until: p.until, rel: p.rel };
  moveTo(c, p, to, number);
  if (loan) { p.loan = from; Object.assign(p, keep); }
  else {
    p.loan = null;
    p.wage = wage != null ? wage : nice(fairWage(p, c.year) * 1.05);
    p.until = c.year + (years != null ? years : 2);
    p.rel = release != null ? release : nice(valueOf(p, c.year) * 2);
  }
  p.morale = clamp(p.morale + 10, 40, 95);
  if (from) setRoles(c, from);
  setRoles(c, to);
  if (role) p.role = role;
  if (!quiet) announce(c, p, from, to, fee, loan);
}
function announce(c, p, from, to, fee, loan) {
  const big = fee >= 4e6 || p.ovr >= 76 || from === c.clubId || to === c.clubId;
  if (!big) return;
  if (loan) tell(c, 'mercado', `${p.name} é emprestado ${toThe(to)}`, `${POS[p.pos].label} joga até o fim da temporada e depois volta ${toThe(from)}.`, null, { player: p.id, clubs: [from, to] });
  else if (!from) tell(c, 'mercado', `${p.name} assina com ${the(to)}`, `${POS[p.pos].label} estava sem clube e chega sem custo de passe.`, null, { player: p.id, clubs: [to] });
  else tell(c, 'mercado', `${p.name} troca ${the(from)} ${byThe(to)}`, `Negócio de ${money(fee)}. ${POS[p.pos].label}, ${ageOf(p, c.year)} anos, nota ${p.ovr}.`, null, { player: p.id, clubs: [from, to] });
}

// ---------- janela da máquina ----------

// Vaga mais fraca do time em relação ao nível do elenco.
function weakSpot(c, r, clubId) {
  const slots = slotsOf(c.clubs[clubId].formation), sq = squadOf(c, clubId);
  const level = sq.map((p) => p.ovr).sort((a, b) => b - a).slice(0, 14).reduce((s, v, i, a) => s + v / a.length, 0);
  const need = {};
  for (const s of slots) (need[s.pos] ||= []).push(1);
  const list = Object.keys(need).map((pos) => {
    const best = sq.filter((p) => p.pos === pos).map((p) => p.ovr).sort((a, b) => b - a), n = need[pos].length;
    const starter = best[n - 1] || 40, cover = best[n * 2 - 1] || 40;
    return { pos, starter, lack: Math.max(0, level - starter) + Math.max(0, level - 9 - cover) * 0.6 };
  });
  return { level, ...weighted(r, list, (x) => 0.4 + x.lack) };
}

export function aiWindow(c, r) {
  const mine = userClub(c);
  const all = Object.values(c.players);
  for (const id of Object.keys(c.clubs)) {
    if (id === mine || !chance(r, 0.42)) continue;
    const k = c.clubs[id], B = budgetOf(c, id), w = weakSpot(c, r, id);
    let best = null, top = 0;
    for (const p of all) {
      if (p.pos !== w.pos || p.club === id || p.loan || isMe(c, p) || (mine && p.club === mine) || p.moved === c.year) continue;
      const age = ageOf(p, c.year), wage = fairWage(p, c.year) * 1.06;
      if (wage > B.wageRoom || (age > 31 && p.ovr < w.level + 2)) continue;
      const future = age <= 22 ? (p.pot - p.ovr) * 0.35 : 0;
      const gain = p.ovr + future - w.starter;
      if (gain < 1.5) continue;
      let fee = 0;
      if (p.club) {
        if (!canLose(c, p)) continue;
        fee = askingPrice(c, p);
        if (fee > B.transfer) continue;
      }
      const role = p.ovr >= w.level + 3 ? 'estrela' : p.ovr >= w.starter ? 'titular' : 'rodizio';
      if (appeal(c, p, id, role) < 0.42) continue;
      const score = gain * 1.5 - (fee / Math.max(1, B.transfer)) * 5 - Math.max(0, age - 28) * 0.6 + r() * 4;
      if (score > top) { top = score; best = { p, fee, role }; }
    }
    if (!best) { if (k.squad.length < 22) hire(c, r, id); continue; }
    best.p.moved = c.year;
    transfer(c, best.p, id, { fee: best.fee, wage: nice(fairWage(best.p, c.year) * real(r, 1.02, 1.14)), years: int(r, 2, 4), role: best.role });
    trim(c, r, id);
  }
  // Empréstimo: garoto de clube grande que não joga vai ganhar minuto embaixo.
  for (const k of Object.values(c.clubs)) {
    if (k.id === mine || k.div !== 1 || k.squad.length <= 23 || !chance(r, 0.16)) continue;
    const kid = squadOf(c, k.id).filter((p) => ageOf(p, c.year) <= 21 && p.until > c.year && !p.loan && !isMe(c, p) && rankIn(c, p) > 14 && canLose(c, p)).sort((a, b) => b.pot - a.pot || (a.id < b.id ? -1 : 1))[0];
    if (!kid) continue;
    const to = weighted(r, Object.values(c.clubs).filter((q) => q.div === 2 && q.id !== mine && q.squad.length < 26), (q) => 1 + q.rep / 60);
    if (to) transfer(c, kid, to.id, { loan: true, role: 'rodizio' });
  }
}
// Contrata um livre para a posição mais curta.
export function hire(c, r, clubId, pos = null) {
  const want = pos || thinnest(c, r, clubId), k = c.clubs[clubId];
  const lim = 52 + (k.rep - 50) * 0.75;
  const p = c.free.map((id) => c.players[id]).filter((q) => q.pos === want && !isMe(c, q)).sort((a, b) => Math.abs(lim - a.ovr) - Math.abs(lim - b.ovr) || (a.id < b.id ? -1 : 1))[0];
  if (!p) return null;
  moveTo(c, p, clubId); signDefault(c, r, p, int(r, 1, 2)); setRoles(c, clubId);
  return p;
}
// Elenco inchado: sai quem menos serve (nunca o usuário nem emprestado).
export function trim(c, r, clubId, max = 26) {
  while (c.clubs[clubId].squad.length > max) {
    const p = squadOf(c, clubId).filter((q) => !q.loan && !isMe(c, q) && (q.pos !== 'GOL' || keepersOf(c, clubId) > 3))
      .sort((a, b) => a.ovr + (ageOf(a, c.year) <= 20 ? (a.pot - a.ovr) * 0.6 : 0) - b.ovr - (ageOf(b, c.year) <= 20 ? (b.pot - b.ovr) * 0.6 : 0) || (a.id < b.id ? -1 : 1))[0];
    if (!p) return;
    moveTo(c, p, null); p.until = c.year;
  }
}
// Garante gente para jogar: primeiro os livres, depois a base.
export function fill(c, r, clubId, min = 21) {
  const add = (pos) => {
    if (hire(c, r, clubId, pos)) return;
    const taken = takenNames(c), p = youth(c, r, clubId, taken, pos);
    c.players[p.id] = p; c.free.push(p.id);
    moveTo(c, p, clubId); signDefault(c, r, p, 3); setRoles(c, clubId);
  };
  while (keepersOf(c, clubId) < (min > MIN_SQUAD ? 3 : MIN_GK)) add('GOL');
  while (c.clubs[clubId].squad.length < min) add(thinnest(c, r, clubId));
}

// ---------- virada do ano ----------

// Emprestados voltam para casa.
export function endLoans(c) {
  for (const p of Object.values(c.players)) if (p.loan) {
    const home = p.loan, keep = { wage: p.wage, until: p.until, rel: p.rel };
    moveTo(c, p, home); p.loan = null; Object.assign(p, keep);
  }
}
// Contratos vencidos: a máquina renova quem interessa e libera o resto.
// skip: identidades resolvidas em outro lugar (o personagem do usuário).
export function expire(c, r, skip = new Set()) {
  const left = [], mine = userClub(c);
  for (const id of Object.keys(c.clubs)) {
    const sq = squadOf(c, id);
    for (const p of sq) {
      if (p.until > c.year || skip.has(p.id)) continue;
      const rank = rankIn(c, p), age = ageOf(p, c.year);
      const keep = id !== mine && age < 36 && (rank < 11 ? chance(r, p.per === 'ambicioso' ? 0.72 : 0.86) : rank < 19 ? chance(r, age < 32 ? 0.7 : 0.4) : age <= 21 && p.pot - p.ovr > 8 ? true : chance(r, 0.3));
      if (keep) { signDefault(c, r, p, age > 31 ? 1 : int(r, 2, 4)); if (p.per === 'fiel') p.wage = nice(p.wage * 0.92); }
      else { moveTo(c, p, null); left.push({ id: p.id, name: p.name, from: id }); }
    }
  }
  return left;
}
// Aposentadorias e gente que some do futebol. Devolve quem parou.
export function retireAll(c, r) {
  const gone = [];
  for (const p of Object.values(c.players)) {
    if (isMe(c, p)) continue;
    const age = ageOf(p, c.year), old = age - (p.pos === 'GOL' ? 3 : 0);
    const odds = old < 33 ? 0 : [0.1, 0.22, 0.38, 0.58, 0.8, 1][Math.min(5, old - 33)];
    const lost = !p.club && (p.ovr < 47 || age >= 34 || chance(r, 0.3));
    if (chance(r, odds) || lost) { gone.push({ id: p.id, name: p.name, age, pos: p.pos, club: p.club, apps: p.tot[0], goals: p.tot[1], stop: !lost }); removePlayer(c, p); }
  }
  // Livres demais: os piores largam a bola.
  const pool = c.free.map((id) => c.players[id]).filter((p) => !isMe(c, p)).sort((a, b) => b.ovr - a.ovr || (a.id < b.id ? -1 : 1));
  for (const p of pool.slice(34)) removePlayer(c, p);
  return gone;
}
// Safra: de um a três garotos por clube da máquina; o técnico humano escolhe os dele.
export function intake(c, r) {
  const taken = takenNames(c), mine = userClub(c);
  for (const k of Object.values(c.clubs)) {
    if (k.id === mine) continue;
    const n = k.squad.length >= 26 ? 1 : int(r, 2, 3);
    for (let i = 0; i < n; i++) {
      const p = youth(c, r, k.id, taken, i === 0 ? thinnest(c, r, k.id) : null);
      c.players[p.id] = p; c.free.push(p.id); moveTo(c, p, k.id); signDefault(c, r, p, 3);
    }
  }
}

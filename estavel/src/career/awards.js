// Prêmios da temporada e a seleção de Pindorama.
import { slotsOf } from './positions.js';
import { clamp, rngOf, pick } from './rng.js';
import { ageOf, STAT, avgOf } from './players.js';
import { addFixture, WEEKS } from './calendar.js';
import { available } from './lineup.js';
import { RIVAL_NATIONS } from './nations.js';
import { tell } from './news.js';
import { teamName, listOf } from './text.js';
import { cada, ehGente, meDe } from './duo.js';

const card = (c, p, extra = {}) => ({ id: p.id, name: p.name, club: p.club, clubName: p.club ? c.clubs[p.club].name : '', pos: p.pos, age: ageOf(p, c.year), ovr: p.ovr, me: !!(c.me && c.me.id === p.id), ...extra });
const inDiv = (c, div) => Object.values(c.players).filter((p) => p.club && c.clubs[p.club].div === div);
const by = (f) => (a, b) => f(b) - f(a) || (a.id < b.id ? -1 : 1);

// Artilharia e outras listas da liga, a qualquer momento da temporada.
export function leaders(c, div, what = 'goals', n = 10) {
  const k = STAT[what];
  const val = what === 'rating' ? (p) => (p.lg[0] >= 5 ? avgOf(p.lg) : 0) : (p) => p.lg[k];
  return inDiv(c, div).filter((p) => val(p) > 0).sort(by((p) => val(p) * 1000 - p.lg[2] / 10)).slice(0, n).map((p) => card(c, p, { value: val(p), apps: p.lg[0] }));
}

// Nota de premiação: média, com um pouco de números e presença.
const merit = (p) => (p.lg[0] < 9 ? 0 : avgOf(p.lg) * 10 + p.lg[3] * 0.32 + p.lg[4] * 0.22 + p.lg[8] * 0.12 + p.lg[9] * 0.35 + clamp(p.lg[0] / 18, 0, 1) * 3);

export function seasonAwards(c) {
  const out = {};
  for (const div of [1, 2]) {
    const list = inDiv(c, div).filter((p) => p.lg[0] >= 9), top = list.slice().sort(by(merit));
    const goals = inDiv(c, div).sort(by((p) => p.lg[3] * 100 + p.lg[4] - p.lg[2] / 1e5))[0], kids = top.filter((p) => ageOf(p, c.year) <= 21), used = new Set();
    const team = slotsOf('4-3-3').map((s) => {
      const p = top.find((q) => !used.has(q.id) && q.pos === s.pos) || top.find((q) => !used.has(q.id) && q.alt.includes(s.pos)) || top.find((q) => !used.has(q.id) && q.pos !== 'GOL');
      if (!p) return null;
      used.add(p.id); return card(c, p, { slot: s.slot, pos: s.pos, avg: avgOf(p.lg) });
    }).filter(Boolean);
    out[`D${div}`] = {
      scorer: goals && goals.lg[3] ? card(c, goals, { value: goals.lg[3] }) : null,
      best: top[0] ? card(c, top[0], { value: avgOf(top[0].lg) }) : null,
      rookie: kids[0] ? card(c, kids[0], { value: avgOf(kids[0].lg) }) : null,
      keeper: top.find((p) => p.pos === 'GOL') ? card(c, top.find((p) => p.pos === 'GOL'), { value: top.find((p) => p.pos === 'GOL').lg[8] }) : null,
      team,
    };
  }
  return out;
}
export const AWARD_LABEL = { scorer: 'Artilheiro', best: 'Melhor do campeonato', rookie: 'Revelação', keeper: 'Melhor goleiro', team: 'Seleção do campeonato', league: 'Campeão', cup: 'Campeão da copa', up: 'Acesso' };
// Prêmios que um jogador ganhou, a partir do resumo da temporada.
export function awardsOf(aw, div, id) {
  const a = aw[`D${div}`], out = [];
  for (const k of ['best', 'scorer', 'rookie', 'keeper']) if (a[k] && a[k].id === id) out.push(k);
  if (a.team.some((x) => x.id === id)) out.push('team');
  return out;
}

// ---------- seleção ----------

const QUOTA = { GOL: 3, ZAG: 4, LD: 2, LE: 2, VOL: 2, MC: 3, MEI: 2, PD: 1, PE: 1, ATA: 3 };
const natMark = (c) => (p) => { const me = meDe(c, p.id); return p.ovr + (p.form - 6.5) * 2.4 + (me ? me.fans / 40 : 0); };
// Convoca os 23 e marca o jogo da data. Devolve a lista de nomes do clube do usuário.
export function callUp(c, week) {
  const r = rngOf(c), n = WEEKS[week].nat, ids = [], mark = natMark(c);
  const pool = Object.values(c.players).filter((p) => p.club && available(p));
  for (const pos in QUOTA) ids.push(...pool.filter((p) => p.pos === pos).sort(by(mark)).slice(0, QUOTA[pos]).map((p) => p.id));
  const foe = pick(r, RIVAL_NATIONS.filter((x) => x.id !== (c.season.nat && c.season.nat.foe)));
  const me = ids.some((id) => ehGente(c, id)); // em dupla, basta um: o outro vai junto para assistir
  c.season.nat = { n, ids, foe: foe.id, me };
  addFixture(c, { k: 'NAT', rd: n, w: week, d: 6, h: 'sel', a: foe.id, n: 1 });
  const mine = ids.map((id) => c.players[id]).filter((p) => p.club === c.clubId);
  cada(c, (c) => { if (c.me && ids.includes(c.me.id)) tell(c, 'selecao', 'Você foi convocado', `A seleção de Pindorama enfrenta ${teamName(foe.id)} no domingo. Leve o documento e a chuteira.`);
  else if (mine.length) tell(c, 'selecao', 'Convocados do seu time', `${listOf(mine.map((p) => p.name))} ${mine.length > 1 ? 'estão' : 'está'} na lista da seleção contra ${teamName(foe.id)}.`); });
  return { me, foe: foe.id, mine: mine.map((p) => p.id) };
}
// Distância do personagem até a seleção: quantos da posição estão na frente.
export function natQueue(c, p) {
  const mark = natMark(c), list = Object.values(c.players).filter((q) => q.club && q.pos === p.pos).sort(by(mark));
  return { place: list.indexOf(p) + 1, spots: QUOTA[p.pos] || 0 };
}

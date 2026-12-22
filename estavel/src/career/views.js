// Consultas prontas para as telas: central, tabela, copa, calendário, elencos e
// fichas. Nada aqui muda a carreira.
import { teamById } from '../data/teams.js';
import { WEEKS, COMPS, CUP_STAGES, dateOf, standings, windowOf, fixturesOf, winnerOf, positionOf, roundsPlayed } from './calendar.js';
import { playerView, ageOf, valueOf, statView, avgOf, money } from './players.js';
import { POS } from './positions.js';
import { squadOf } from './world.js';
import { fixtureView, ROLES } from './match.js';
import { nextFixture, lastFixture } from './agenda.js';
import { leaders, natQueue } from './awards.js';
import { meView } from './player-mode.js';
import { bossView } from './manager-mode.js';
import { knownView } from './deals.js';
import { STYLES, styleOfTactics } from './lineup.js';
import { ledgerView } from './finance.js';
import { expectedPos, cupReach } from './objectives.js';
import { summaryOf } from './save.js';

export const table = (c, div) => ({ div, name: COMPS[`D${div}`].name, rows: standings(c, div).map((t) => ({ ...t, mine: t.id === c.clubId })), promoted: div === 2 ? 2 : 0, relegated: div === 1 ? 2 : 0 });

// Copa fase a fase, com quem passou.
export function cup(c) {
  const stages = CUP_STAGES.map((label, n) => n && { stage: n, label, date: dateOf(c.year, WEEKS.findIndex((w) => w && w.cup === n), n === 5 ? 6 : 2), games: c.season.fx.filter((f) => f.k === 'CUP' && f.rd === n).map((f) => ({ ...fixtureView(c, f), winner: winnerOf(f) })) }).filter(Boolean);
  return { name: COMPS.CUP.name, stages, alive: c.season.cupIn.slice(), champion: c.season.champs.CUP || null, mine: c.clubId ? { alive: c.season.cupIn.includes(c.clubId), reach: cupReach(c, c.clubId) } : null };
}
// Calendário do ano para o clube do usuário (ou outro): uma linha por semana.
export function calendar(c, clubId = c.clubId) {
  return WEEKS.map((w, week) => w && {
    week, label: w.label, window: windowOf(week), national: !!w.nat, start: dateOf(c.year, week, 0), current: week === c.week, past: week < c.week,
    games: c.season.fx.filter((f) => f.w === week && (f.h === clubId || f.a === clubId || (f.k === 'NAT' && clubId === c.clubId && c.season.nat && c.season.nat.me))).map((f) => fixtureView(c, f)),
  }).filter(Boolean);
}
export const weekGames = (c, week = c.week, comp = null) => fixturesOf(c, week).filter((f) => !comp || f.k === comp).map((f) => fixtureView(c, f));
export const roundGames = (c, div, round) => c.season.fx.filter((f) => f.k === `D${div}` && f.rd === round).map((f) => fixtureView(c, f));

export function clubCard(c, id) {
  const k = c.clubs[id], T = teamById(id), sq = squadOf(c, id), t = standings(c, k.div).find((x) => x.id === id);
  return {
    id, name: k.name, short: k.short, city: T.city, stadium: { ...T.stadium }, founded: T.founded, intro: T.intro, rival: { id: T.rival, name: teamById(T.rival).name, derby: T.derby }, div: k.div, divName: COMPS[`D${k.div}`].name,
    rep: k.rep, fans: Math.round(k.fans), coach: k.coach.name, president: k.president, style: STYLES[styleOfTactics(k.tac) || k.coach.style].label, formation: k.formation, titles: { ...k.titles },
    pos: t && t.p ? t.pos : null, last: t ? t.last : [], level: Math.round(sq.map((p) => p.ovr).sort((a, b) => b - a).slice(0, 11).reduce((s, v) => s + v / 11, 0)), age: Math.round((sq.reduce((s, p) => s + ageOf(p, c.year), 0) / sq.length) * 10) / 10, squad: sq.length, mine: id === c.clubId, expected: expectedPos(c, id), results: c.season.fx.filter((f) => f.s && f.k !== 'FRI' && (f.h === id || f.a === id)).slice(-5).map((f) => fixtureView(c, f)),
  };
}
// Elenco em linhas leves, na ordem goleiro, defesa, meio e ataque.
const ORDER = Object.keys(POS);
export function squad(c, clubId = c.clubId) {
  const known = c.mode === 'manager' && clubId !== c.clubId;
  return squadOf(c, clubId).slice().sort((a, b) => ORDER.indexOf(a.pos) - ORDER.indexOf(b.pos) || b.ovr - a.ovr).map((p) => {
    const v = known ? knownView(c, p) : null;
    return {
      id: p.id, name: p.name, number: p.num, pos: p.pos, posLabel: POS[p.pos].label, alt: p.alt.slice(), age: ageOf(p, c.year), ovr: known ? v.ovr : p.ovr, ovrRange: known ? v.ovrRange : [p.ovr, p.ovr], role: p.role, roleLabel: ROLES[p.role].label, morale: Math.round(p.morale), form: Math.round(p.form * 10) / 10, energy: Math.round(p.energy),
      injury: p.inj ? { ...p.inj } : null, suspended: p.ban, wage: p.wage, until: p.until, value: known ? v.value : valueOf(p, c.year), loan: !!p.loan, listed: !!p.listed, captain: c.clubs[clubId].captain === p.id, me: !!(c.me && c.me.id === p.id),
      season: statView(p.lg.map((x, i) => x + p.cp[i])), look: { ...p.look }, height: p.height, foot: p.foot,
    };
  });
}
export function playerCard(c, id) {
  const p = c.players[id];
  if (!p) return null;
  const v = c.mode === 'manager' ? knownView(c, p) : playerView(c, p);
  if (c.mode === 'player' && !v.isMe) v.pot = null; // potencial dos outros não se vê
  if (v.isMe) { v.pot = null; v.national = natQueue(c, p); v.promise = p.pot - p.ovr >= 20 ? 'Teto altíssimo' : p.pot - p.ovr >= 10 ? 'Muito a crescer' : p.pot - p.ovr >= 4 ? 'Ainda tem margem' : 'Perto do auge'; }
  v.roleLabel = ROLES[p.role].label;
  v.avg = avgOf(p.lg);
  return v;
}
export const goalScorers = (c, div, n = 10) => ({ goals: leaders(c, div, 'goals', n), assists: leaders(c, div, 'assists', n), rating: leaders(c, div, 'rating', n), clean: leaders(c, div, 'clean', n) });

// Tudo que a tela central mostra de uma vez.
export function hub(c) {
  const n = nextFixture(c), l = lastFixture(c), k = c.clubId ? c.clubs[c.clubId] : null, w = WEEKS[c.week];
  return {
    summary: summaryOf(c), date: dateOf(c.year, Math.max(1, c.week), 0), week: c.week, weekLabel: w ? w.label : '', window: windowOf(c.week), next: n ? fixtureView(c, n) : null, last: l ? fixtureView(c, l) : null, pos: k && roundsPlayed(c, k.id) ? positionOf(c, k.id) : null,
    table: k ? standings(c, k.div).map((t) => ({ pos: t.pos, id: t.id, name: t.name, p: t.p, pts: t.pts, gd: t.gd, zone: t.zone, mine: t.id === c.clubId })) : [], me: c.me && !c.over ? meView(c) : null, boss: c.boss ? bossView(c) : null, news: c.news.slice(0, 8),
  };
}
export const news = (c, n = 40) => c.news.slice(0, n).map((x) => ({ ...x, date: x.w ? dateOf(x.y, x.w, 0).short : '' }));
// Anos anteriores, do mais novo para o mais velho.
export const history = (c) => c.history.slice().reverse().map((h) => ({
  year: h.year, champion: { id: h.D1[0][0], name: c.clubs[h.D1[0][0]].name, pts: h.D1[0][1] }, second: { id: h.D2[0][0], name: c.clubs[h.D2[0][0]].name }, cup: { id: h.cup[0], name: c.clubs[h.cup[0]].name, final: c.clubs[h.cup[1]].name },
  tables: { D1: h.D1.map(([id, pts], i) => ({ pos: i + 1, id, name: c.clubs[id].name, pts })), D2: h.D2.map(([id, pts], i) => ({ pos: i + 1, id, name: c.clubs[id].name, pts })) }, awards: h.awards,
}));
export const finances = (c) => ledgerView(c, c.clubId);
export { money };

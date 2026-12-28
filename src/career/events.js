// Motor dos acontecimentos: sorteia o da semana, monta o texto e aplica a escolha.
import { PLAYER_EVENTS } from './events-player.js';
import { MANAGER_EVENTS } from './events-manager.js';
import { POS } from './positions.js';
import { rngOf, weighted, pick, clamp, chance, round, ease } from './rng.js';
import { ageOf, cent, refresh, nice, marketWage, money } from './players.js';
import { PRESS, SPONSORS, rollStaff } from './names.js';
import { windowOf, LAST_WEEK, weekOf } from './calendar.js';
import { fill } from './text.js';
import { squadOf, giveNumber } from './world.js';
import { nextFixture } from './agenda.js';
import { derbyOf, hurtCap } from './match.js';
import { payroll, book } from './finance.js';
import { injure } from './growth.js';
import { lifeFx, nameOf } from './vida.js';
import { lanca } from './conta.js';
import { ehGente } from './duo.js';

const poolOf = (c) => (c.mode === 'player' ? PLAYER_EVENTS : MANAGER_EVENTS);
export const eventById = (id) => PLAYER_EVENTS.find((e) => e.id === id) || MANAGER_EVENTS.find((e) => e.id === id);
export const absWeek = (c) => (c.year - c.startYear) * LAST_WEEK + weekOf(c);
const meOf = (c) => (c.mode === 'player' ? c.players[c.me.id] : null);

// O que as condições dos modelos enxergam.
export function contextOf(c) {
  const p = meOf(c), who = c.mode === 'player' ? c.me : c.boss, next = nextFixture(c);
  const x = { c, p, next, me: c.me, boss: c.boss, club: c.clubs[c.clubId], last: who.last || null, win: windowOf(c.week), derby: !!next && next.w === c.week && !!derbyOf(next), home: !!next && next.h === c.clubId };
  x.since = (flag) => absWeek(c) - (who.flags[flag] || absWeek(c));
  if (p) {
    x.age = ageOf(p, c.year); x.ovr = p.ovr; x.role = POS[p.pos].role; x.near = Object.keys(POS[p.pos].near)[0]; x.fresh = who.newClub;
  } else {
    x.fresh = who.fresh; x.tired = squadOf(c, c.clubId).filter((q) => q.energy < 65).length >= 3;
  }
  return x;
}
// Quem é o {mate} do texto.
const PICKS = {
  any: () => 1, star: (p) => (p.role === 'estrela' ? 3 : p.role === 'titular' ? 1 : 0), bench: (p) => (p.role === 'rodizio' || p.role === 'reserva' ? 1 : 0),
  kid: (p, c) => (ageOf(p, c.year) <= 20 ? 1 + Math.max(0, p.pot - 70) : 0), old: (p, c) => (ageOf(p, c.year) >= 33 ? 1 : 0), tired: (p) => (p.energy < 70 ? 100 - p.energy : 0), hot: (p) => (p.form >= 7 ? p.form - 6.5 : 0),
};

// Sorteia o acontecimento da semana (ou nenhum). Não repete modelo por um ano
// e meio (um ano para o técnico) nem assunto dos dois últimos.
export function rollEvent(c, odds = 0.62) {
  const r = rngOf(c), x = contextOf(c), who = c.mode === 'player' ? c.me : c.boss, now = absWeek(c);
  if (!chance(r, x.derby || x.fresh ? 0.95 : odds)) return null;
  const mates = squadOf(c, c.clubId).filter((p) => !p.inj && !ehGente(c, p.id));
  const ok = (e) => {
    const seen = who.seen[e.id];
    if ((seen && now - seen < (c.me ? 40 : 26)) || (who.cats.includes(e.cat) && e.w < 8)) return 0;
    if (e.when && !e.when(x)) return 0;
    if (e.pick && !mates.some((p) => PICKS[e.pick](p, c) > 0)) return 0;
    return e.w;
  };
  const e = weighted(r, poolOf(c), ok);
  if (!e) return null;
  const mate = weighted(r, mates, (p) => PICKS[e.pick || 'any'](p, c)) || mates[0], next = nextFixture(c);
  who.seen[e.id] = now; who.cats = [e.cat, ...who.cats].slice(0, 2);
  const v = {
    eu: x.p ? x.p.name : c.boss.name, mate: mate ? mate.name : 'o capitão', mateId: mate ? mate.id : null, coach: c.clubs[c.clubId].coach.name, press: pick(r, PRESS), sponsor: pick(r, SPONSORS),
    agent: c.me ? c.me.agent.name : 'Empresário', pres: c.clubs[c.clubId].president, t: c.clubId, u: next ? (next.h === c.clubId ? next.a : next.h) : c.clubId, near: x.near ? POS[x.near].label.toLowerCase() : '',
  };
  v.rival = x.derby ? v.u : c.clubId;
  return { type: 'event', ev: e.id, v };
}

// ---------- tela ----------

const FX_LABEL = {
  trust: 'Confiança do técnico', morale: 'Moral', fans: 'Torcida', energy: 'Fôlego', squad: 'Clima do elenco', wage: 'Dinheiro', cash: 'Dinheiro', agent: 'Empresário',
  board: 'Paciência da diretoria', rest: 'Fôlego do elenco', pay: 'Caixa do clube', gem: 'Base', hurt: 'Risco de lesão', attr: 'Atributos', star: 'Jogador', alt: 'Posição nova', captain: 'Faixa de capitão', number: 'Camisa nova',
  fol: 'Seguidores', foco: 'Treino', cache: 'Cachê', cura: 'Recuperação', fama: 'Fama no bairro',
};
const SIZE = { trust: 4, morale: 6, fans: 5, energy: 7, squad: 4, wage: 1.5, agent: 2, board: 5, rest: 8, pay: 0.4, gem: 1, hurt: 0.1, fol: 5, bond: 7, fama: 4 };
// Efeito no jogador citado, num número só: moral e fôlego valem um; fase e atributo, dez.
const starSum = (s) => (s.morale || 0) + (s.energy || 0) + (s.form || 0) * 10 + (s.attr || 0) * 10;
// Resumo do efeito para a tela mostrar antes da escolha: [{ key, label, dir, size 1..2 }].
export function hints(c, fx, who) {
  const out = [];
  for (const k in (fx && fx.bond) || {}) if (fx.bond[k]) out.push({ key: 'bond', label: nameOf(c, k), dir: Math.sign(fx.bond[k]), size: Math.abs(fx.bond[k]) >= SIZE.bond ? 2 : 1 });
  for (const k in fx || {}) {
    if (!FX_LABEL[k] || k === 'agent') continue;
    const v = typeof fx[k] === 'number' ? fx[k] : k === 'attr' ? Object.values(fx[k]).reduce((s, n) => s + n, 0) : k === 'star' ? starSum(fx[k]) : 1;
    out.push({ key: k, label: k === 'star' ? who.mate : FX_LABEL[k], dir: v < 0 || k === 'hurt' ? -1 : 1, size: Math.abs(v) >= (SIZE[k] || 1) ? 2 : 1 });
  }
  return out;
}
const oddsOf = (ch, x) => (typeof ch.odds === 'function' ? ch.odds(x) : ch.odds);
export function eventView(c, stop) {
  const e = eventById(stop.ev), x = contextOf(c), mate = stop.v.mateId && c.players[stop.v.mateId];
  return {
    type: 'event', id: e.id, cat: e.cat, who: e.who, speaker: { mate: stop.v.mate, coach: stop.v.coach, press: stop.v.press, sponsor: stop.v.sponsor, agent: stop.v.agent, board: stop.v.pres, family: 'Família', fans: 'Torcida', doctor: 'Departamento médico', scout: 'Olheiro' }[e.who],
    playerId: mate ? mate.id : null, title: fill(e.title, stop.v), text: fill(e.text, stop.v),
    choices: e.ch.map((ch, i) => {
      const o = ch.odds == null ? null : clamp(oddsOf(ch, x), 0.02, 0.98);
      return { index: i, label: fill(ch.t, stop.v), gamble: o != null, odds: o == null ? null : o >= 0.75 ? 'Quase certo' : o >= 0.55 ? 'Boa chance' : o >= 0.4 ? 'Meio a meio' : o >= 0.2 ? 'Arriscado' : 'Loucura', hints: hints(c, o == null ? ch.fx : ch.ok.fx, stop.v), badHints: o == null ? [] : hints(c, ch.no.fx, stop.v) };
    }),
  };
}

// Aplica a escolha. Devolve { text, good, changes: [{ label, delta, text }] }.
export function applyChoice(c, stop, index) {
  const e = eventById(stop.ev), ch = e.ch[index] || e.ch[0], r = rngOf(c);
  let side = ch, good = null;
  if (ch.odds != null) { good = chance(r, clamp(oddsOf(ch, contextOf(c)), 0.02, 0.98)); side = good ? ch.ok : ch.no; }
  const changes = applyFx(c, r, side.fx || {}, stop.v, fill(e.title, stop.v));
  return { text: fill(side.r, stop.v), good, changes };
}

const step = (o, k, d, a = 0, b = 100) => { const v = o[k]; o[k] = round(clamp(v + d, a, b), 1); return round(o[k] - v, 1); };
// label: o nome da linha no extrato, quando há dinheiro no meio.
export function applyFx(c, r, fx, v, label) {
  const out = [], me = c.me, boss = c.boss, p = meOf(c), who = me || boss, club = c.clubs[c.clubId];
  const note = (key, delta, text = null) => { if (delta) out.push({ key, label: FX_LABEL[key], delta, text }); };
  if (fx.trust && me) note('trust', step(me, 'trust', fx.trust * (fx.trust > 0 ? ease(me.trust) * (me.persona.humilde >= 8 ? 1.15 : 1) : 1)));
  if (fx.morale && p) note('morale', step(p, 'morale', fx.morale, 5, 99));
  if (fx.energy && p) note('energy', step(p, 'energy', fx.energy, 5, 100));
  if (fx.fans) note('fans', me ? step(me, 'fans', fx.fans * (fx.fans > 0 ? ease(me.fans) : 1) * (me.persona.provocador >= 8 ? 1.25 : 1)) : step(club, 'fans', fx.fans, 5, 98));
  if (fx.squad) { for (const q of squadOf(c, c.clubId)) if (q !== p) q.morale = clamp(q.morale + fx.squad * 0.8, 5, 99); note('squad', fx.squad); }
  const cash = (fx.cash || 0) + (fx.wage ? nice(Math.max(p ? p.wage : 0, p ? marketWage(p.ovr) * 0.6 : 0) * Math.abs(fx.wage)) * Math.sign(fx.wage) : 0);
  if (cash && me) { const real = lanca(c, label, cash); note('cash', real, money(real)); }
  if (me) lifeFx(c, fx, (key, name, delta, text) => out.push({ key, label: name, delta, text }));
  if (fx.attr && p) for (const k in fx.attr) { p.attrs[k] = cent(clamp(p.attrs[k] + fx.attr[k], 1, 99)); }
  if (fx.attr && p) { refresh(p); out.push({ key: 'attr', label: 'Atributos', delta: 1, attrs: fx.attr }); }
  if (fx.agent && me) { me.agent.xp = Math.max(0, me.agent.xp + fx.agent * 0.34); note('agent', fx.agent); }
  if (fx.persona && me) for (const k in fx.persona) me.persona[k] += fx.persona[k];
  if (fx.newAgent) { me.agent.name = rollStaff(r); me.agent.level = Math.min(5, me.agent.level + 2); me.agent.xp = 0; note('agent', 2, `${me.agent.name} assume sua carreira.`); }
  if (fx.alt && p) { const k = Object.keys(POS[p.pos].near)[0]; if (!p.alt.includes(k)) p.alt.push(k); out.push({ key: 'alt', label: 'Posição nova', delta: 1, text: POS[k].label }); }
  if (fx.captain && p) { club.captain = p.id; note('captain', 1, 'Você é o capitão.'); }
  if (fx.number && p) { const q = squadOf(c, c.clubId).find((z) => z !== p && z.num === fx.number); p.num = fx.number; if (q) giveNumber(c, q); note('number', 1, `Camisa ${fx.number}`); }
  if (fx.hurt && p && chance(r, fx.hurt)) { const h = injure(r, p, hurtCap(c, p)); out.push({ key: 'hurt', label: 'Lesão', delta: -1, text: `${h.name}: ${h.weeks} ${h.weeks === 1 ? 'semana' : 'semanas'} fora.` }); }
  if (boss) {
    if (fx.board) note('board', step(boss, 'board', fx.board));
    if (fx.rest) { for (const q of squadOf(c, c.clubId)) q.energy = clamp(q.energy + fx.rest, 5, 100); note('rest', fx.rest); }
    if (fx.pay) { const m = nice(payroll(c, c.clubId) * Math.abs(fx.pay)) * Math.sign(fx.pay); book(c, c.clubId, fx.pay > 0 ? 'patrocinio' : 'estrutura', m); note('pay', m, money(m)); }
    if (fx.gem) { boss.gem += fx.gem; note('gem', fx.gem, 'A próxima safra da base promete.'); }
    const q = c.players[v.mateId];
    if (fx.star && q) {
      if (fx.star.morale) q.morale = clamp(q.morale + fx.star.morale, 5, 99);
      if (fx.star.energy) q.energy = clamp(q.energy + fx.star.energy, 5, 100);
      if (fx.star.form) q.form = clamp(q.form + fx.star.form, 3, 10);
      if (fx.star.role) q.role = fx.star.role;
      if (fx.star.attr) { for (const k in POS[q.pos].w) q.attrs[k] = cent(clamp(q.attrs[k] + fx.star.attr * 0.5, 1, 99)); refresh(q); }
      const said = [fx.star.morale && (fx.star.morale > 0 ? 'mais animado' : 'de cara fechada'), fx.star.energy && (fx.star.energy > 0 ? 'mais inteiro' : 'mais cansado'), fx.star.attr && 'evoluiu', fx.star.form > 0 && 'em alta', fx.star.role && 'ganha espaço'].filter(Boolean);
      out.push({ key: 'star', label: q.name, delta: starSum(fx.star), text: said.join(' e ') });
    }
  }
  if (fx.flag) who.flags[fx.flag] = Math.max(1, absWeek(c)); // o prólogo é a semana zero
  if (fx.unflag) delete who.flags[fx.unflag];
  return out;
}

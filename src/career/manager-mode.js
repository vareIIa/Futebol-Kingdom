// Carreira de técnico: clube, diretoria, treino do elenco, base, demissão e convites.
import { Math } from '../core/mat.js'; // (a conta é igual em qualquer navegador: a carreira em dupla precisa)
import { teamById } from '../data/teams.js';
import { slotsOf, POS, overallExact } from './positions.js';
import { rngOf, clamp, round, int, weighted, chance, sq } from './rng.js';
import { playerView, ageOf, cent } from './players.js';
import { squadOf, moveTo, signDefault, setRoles, youth, takenNames, thinnest } from './world.js';
import { standings } from './calendar.js';
import { FOCUS, INTENSITY, DEFAULT_FOCUS, focusFor, trainWeek, deedsOf, trainRisk, rollTrainInjury, injure } from './growth.js';
import { lineupFor, lineupIssues, autoLineup, STYLES, validTactics, validFormation, styleOfTactics, available } from './lineup.js';
import { boardGoals, boardGoalViews, expectedPos } from './objectives.js';
import { rollStaff } from './names.js';
import { budgetOf } from './finance.js';
import { MAX_SQUAD } from './market.js';
import { derbyOf } from './match.js';
import { tell } from './news.js';
import { does, cap } from './text.js';

const myClub = (c) => c.clubs[c.clubId];

// Clubes para escolher, do mais fácil de agradar ao mais difícil.
export function clubChoices(c) {
  return Object.values(c.clubs).map((k) => {
    const sq = squadOf(c, k.id), best = sq.slice().sort((a, b) => b.ovr - a.ovr), T = teamById(k.id), e = expectedPos(c, k.id);
    const goal = boardGoals(c, k.id)[0];
    return {
      id: k.id, name: k.name, div: k.div, city: T.city, stadium: { ...T.stadium }, founded: T.founded, intro: T.intro, style: STYLES[k.coach.style].label, rep: k.rep, money: k.money, budget: budgetOf(c, k.id).transfer,
      level: Math.round(best.slice(0, 11).reduce((s, p) => s + p.ovr, 0) / 11), age: round(sq.reduce((s, p) => s + ageOf(p, c.year), 0) / sq.length, 1), star: { id: best[0].id, name: best[0].name, ovr: best[0].ovr, pos: best[0].pos },
      gem: (() => { const g = sq.filter((p) => ageOf(p, c.year) <= 20).sort((a, b) => b.pot - a.pot)[0]; return g ? { id: g.id, name: g.name, age: ageOf(g, c.year), pos: g.pos } : null; })(),
      goal: goal.text, expected: e, patience: k.rep >= 80 ? 'Curta' : k.rep >= 68 ? 'Média' : 'Longa',
    };
  }).sort((a, b) => a.div - b.div || b.rep - a.rep);
}

export function createBoss(c, r, o) {
  c.boss = {
    name: (o.nick || `${o.first || ''} ${o.last || ''}`.trim() || 'Professor').trim().slice(0, 24), look: o.look ? JSON.parse(JSON.stringify(o.look)) : { seed: int(r, 1, 999999), outfit: 'agasalho' }, rep: 48, board: 60, goals: [], fresh: true, since: c.year,
    last: null, flags: {}, seen: {}, cats: [], deals: {}, bids: [], signed: [], focus: {}, intensity: 'normal', academy: [], gem: 0, scout: { know: {}, jobs: [], wish: [] }, report: null, jobs: [], past: [], titles: [], warned: 0, games: [0, 0, 0],
  };
}
export function takeClub(c, clubId) {
  const B = c.boss, k = c.clubs[clubId];
  k.coach = { name: B.name, style: k.coach.style, since: c.year, user: true };
  c.clubId = clubId; k.plan = { auto: true, slots: [], bench: [] };
  Object.assign(B, { board: 60, fresh: true, since: c.year, last: null, deals: {}, bids: [], signed: [], focus: {}, academy: [], gem: 0, jobs: [], warned: 0 });
  B.scout = { know: B.scout.know, jobs: [], wish: [] };
  B.goals = boardGoals(c, clubId);
  freshAcademy(c, rngOf(c), 4);
}
export function leaveClub(c) {
  const k = myClub(c), r = rngOf(c);
  k.coach = { name: rollStaff(r), style: k.coach.style, since: c.year }; k.plan = null;
  for (const p of squadOf(c, k.id)) p.listed = null;
}

// ---------- escalação e tática ----------

export function lineupView(c) {
  const k = myClub(c), L = lineupFor(c, k.id), slots = slotsOf(k.formation), plan = k.plan;
  return {
    auto: !plan || plan.auto, formation: k.formation, tactics: { ...k.tac }, style: styleOfTactics(k.tac), captain: k.captain,
    slots: slots.map((s, i) => ({ slot: i, pos: s.pos, label: POS[s.pos].label, x: s.x, z: s.z, player: L.slots[i] })), bench: L.bench.slice(),
    out: k.squad.filter((id) => !L.slots.includes(id) && !L.bench.includes(id)), issues: lineupIssues(c, k.id),
  };
}
// o: { auto, formation, slots, bench, captain }. slots e bench são identidades.
export function setLineup(c, o) {
  const k = myClub(c), plan = k.plan;
  const has = (id) => k.squad.includes(id);
  if (o.formation) {
    if (!validFormation(o.formation)) return { ok: false, message: 'Formação desconhecida.' };
    if (o.formation !== k.formation) { k.formation = o.formation; if (!plan.auto && !o.slots) Object.assign(plan, autoLineup(c, k.id)); }
  }
  if (o.captain && has(o.captain)) k.captain = o.captain;
  if (o.slots) {
    if (o.slots.length !== 11 || new Set(o.slots).size !== 11 || !o.slots.every(has)) return { ok: false, message: 'A escalação precisa de onze jogadores diferentes do seu elenco.' };
    const bad = o.slots.map((id) => c.players[id]).find((p) => !available(p));
    if (bad) return { ok: false, message: `${bad.name} está ${bad.inj ? 'machucado' : 'suspenso'}.` };
    plan.slots = o.slots.slice(); plan.bench = (o.bench || plan.bench).filter((id) => has(id) && !o.slots.includes(id)).slice(0, 7); plan.auto = false;
  } else if (o.bench) plan.bench = o.bench.filter((id) => has(id) && !plan.slots.includes(id)).slice(0, 7);
  if (o.auto != null) { plan.auto = !!o.auto; if (!plan.auto && plan.slots.length !== 11) Object.assign(plan, autoLineup(c, k.id)); }
  return { ok: true, lineup: lineupView(c) };
}
export function setTactics(c, t) {
  const k = myClub(c);
  k.tac = typeof t === 'string' && STYLES[t] ? { ...STYLES[t].tactics } : validTactics({ ...k.tac, ...t });
  return { ...k.tac, style: styleOfTactics(k.tac) };
}

// ---------- treino ----------

// Plano do elenco: intensidade geral e foco por jogador (null = o da posição).
// auto: quem está cansado descansa sozinho.
export function setSquadTraining(c, { intensity = null, player = null, focus = null } = {}) {
  const B = c.boss;
  if (intensity && INTENSITY[intensity]) B.intensity = intensity;
  if (player && c.players[player] && c.players[player].club === c.clubId) { if (focus && focusFor(c.players[player].pos).includes(focus)) B.focus[player] = focus; else delete B.focus[player]; }
  return squadTraining(c);
}
const focusOf = (c, p) => c.boss.focus[p.id] || DEFAULT_FOCUS[p.pos];
export function squadTraining(c) {
  return {
    intensity: c.boss.intensity, options: Object.keys(INTENSITY).map((id) => ({ id, label: INTENSITY[id].label, energy: INTENSITY[id].energy, gain: INTENSITY[id].gain })),
    players: squadOf(c, c.clubId).map((p) => ({ id: p.id, name: p.name, pos: p.pos, ovr: p.ovr, energy: Math.round(p.energy), focus: focusOf(c, p), focusLabel: FOCUS[focusOf(c, p)].label, custom: !!c.boss.focus[p.id], choices: focusFor(p.pos), rests: p.energy < 58, risk: round(trainRisk(p, { focus: focusOf(c, p), intensity: c.boss.intensity }), 4) })),
  };
}
export function trainSquad(c) {
  const r = rngOf(c), B = c.boss, k = myClub(c), up = [], hurt = [];
  for (const p of squadOf(c, c.clubId)) {
    const rest = p.inj || p.energy < 58, plan = { focus: rest ? 'descanso' : focusOf(c, p), intensity: B.intensity }, w = c.wk[p.id];
    const share = c.week <= 4 ? 0.6 : w ? clamp(w[0] / 90, 0, 1) : 0, o0 = p.ovr;
    const t = trainWeek(r, p, c.year, { plan, share, deeds: w ? w[1] : null, k: 0.86 + (k.rep - 50) / 400 });
    p.energy = clamp(p.energy + (rest ? 8 : -INTENSITY[B.intensity].energy * (FOCUS[plan.focus].half ? 0.45 : 1)), 5, 100);
    if (!rest && rollTrainInjury(r, p, plan)) { const h = injure(r, p); hurt.push({ id: p.id, name: p.name, injury: { ...h } }); }
    if (p.ovr !== o0 || t.ovr >= 0.15) up.push({ id: p.id, name: p.name, pos: p.pos, from: o0, to: p.ovr, delta: t.ovr, top: t.changes[0] ? { label: t.changes[0].label, delta: t.changes[0].delta } : null });
    if (ageOf(p, c.year) >= 30) p.pot = Math.max(p.ovr, Math.min(p.pot, p.ovr + 1));
  }
  for (const h of hurt) tell(c, 'clube', `${h.name} se machuca no treino`, `${h.injury.name}: ${h.injury.weeks} ${h.injury.weeks === 1 ? 'semana' : 'semanas'}.`, null, { player: h.id });
  B.report = { year: c.year, week: c.week, changes: up.sort((a, b) => b.delta - a.delta || (a.id < b.id ? -1 : 1)).slice(0, 8), hurt };
  c.wk = {};
}
// Guarda minutos e lances de cada jogador do clube, para o próximo treino.
export function noteWeek(c, rep) {
  for (const list of rep.players) for (const q of list) {
    const p = c.players[q.id];
    if (!p || p.club !== c.clubId) continue;
    const w = (c.wk[p.id] ||= [0, null]), d = deedsOf(q);
    w[0] += q.minutes;
    if (d) { w[1] ||= {}; for (const k in d) w[1][k] = cent((w[1][k] || 0) + d[k]); }
  }
}

// ---------- base ----------

// Garotos esperando decisão. Ficam fora do mundo até subirem.
export function freshAcademy(c, r, n) {
  const B = c.boss, taken = takenNames(c);
  for (const p of B.academy) taken.add(p.name);
  for (let i = 0; i < n; i++) {
    const p = youth(c, r, c.clubId, taken, i === 0 ? thinnest(c, r, c.clubId) : null);
    if (B.gem > 0 && chance(r, Math.min(1, B.gem))) { p.pot = Math.min(94, p.pot + int(r, 5, 11)); B.gem = Math.max(0, B.gem - 1); }
    p.since = c.year; B.academy.push(p);
  }
}
export function academyView(c) {
  const lvl = (p) => { const w = 10, a = Math.round((p.pot * 7) % w); return [Math.max(p.ovr, p.pot - a), Math.min(97, p.pot - a + w)]; };
  return c.boss.academy.map((p) => ({ ...playerView(c, p), pot: null, potRange: lvl(p), report: p.pot - p.ovr >= 26 ? 'O treinador da base fala baixo para ninguém ouvir.' : p.pot - p.ovr >= 18 ? 'Tem futuro, se tiver minutos.' : p.pot - p.ovr >= 11 ? 'Pode virar jogador de elenco.' : 'Bom menino. Futebol, nem tanto.' }));
}
export function promote(c, id) {
  const B = c.boss, p = B.academy.find((x) => x.id === id);
  if (!p) return { ok: false, message: 'Esse garoto não está na base.' };
  if (myClub(c).squad.length >= MAX_SQUAD) return { ok: false, message: `O elenco está no limite de ${MAX_SQUAD}.` };
  B.academy = B.academy.filter((x) => x !== p); delete p.since;
  c.players[p.id] = p; c.free.push(p.id); moveTo(c, p, c.clubId); signDefault(c, rngOf(c), p, 3); setRoles(c, c.clubId); p.role = 'promessa'; p.morale = 88;
  tell(c, 'clube', `${p.name} sobe da base`, `${POS[p.pos].label}, ${ageOf(p, c.year)} anos.`, null, { player: p.id });
  return { ok: true, message: `${p.name} assinou o primeiro contrato e veste a ${p.num}.` };
}
export function dropYouth(c, id) { const n = c.boss.academy.length; c.boss.academy = c.boss.academy.filter((p) => p.id !== id); return { ok: c.boss.academy.length < n }; }
// Um ano na base: cresce um pouco; com 19, sobe ou vai embora.
export function academyYear(c, r) {
  const B = c.boss;
  for (const p of B.academy) { const d = (p.pot - overallExact(p.attrs, p.pos)) * 0.13; for (const k in p.attrs) p.attrs[k] = cent(clamp(p.attrs[k] + d * (0.8 + r() * 0.4), 1, 99)); p.ovr = Math.round(overallExact(p.attrs, p.pos)); }
  B.academy = B.academy.filter((p) => ageOf(p, c.year) <= 19);
  freshAcademy(c, r, int(r, 4, 6));
}

// ---------- diretoria ----------

export function boardAfter(c, f, rep, mine) {
  const B = c.boss, k = myClub(c), diff = rep.score[mine] - rep.score[1 - mine], res = diff > 0 ? 'V' : diff < 0 ? 'D' : 'E', from = B.board, derby = !!derbyOf(f);
  const other = c.clubs[mine === 0 ? f.a : f.h];
  B.last = { result: res, diff, derby, k: f.k };
  if (f.k === 'FRI') return { result: res, board: [Math.round(from), Math.round(B.board)] };
  B.games[res === 'V' ? 0 : res === 'E' ? 1 : 2]++;
  // Pontos que a diretoria esperava, pela diferença de nome e o mando.
  const hope = clamp(1.38 + (k.rep - other.rep) * 0.045 + (f.n ? 0 : mine === 0 ? 0.3 : -0.3), 0.35, 2.6), pts = res === 'V' ? 3 : res === 'E' ? 1 : 0;
  let d = (pts - hope) * 2.1 * (B.board > 75 && pts > hope ? 0.6 : 1) + (derby ? (diff > 0 ? 3 : diff < 0 ? -3 : 0) : 0);
  if (Math.abs(diff) >= 4) d += Math.sign(diff) * 2;
  B.board = round(clamp(B.board + d, 0, 100), 1);
  B.rep = round(clamp(B.rep + (pts - hope) * 0.18, 5, 99), 2);
  return { result: res, board: [Math.round(from), Math.round(B.board)] };
}
// A diretoria perdeu a paciência? Uma vez por semana.
export function boardWeek(c) {
  const B = c.boss, k = myClub(c), t = standings(c, k.div).find((x) => x.id === c.clubId), goal = B.goals.find((g) => g.id === 'liga');
  if (t && t.p >= 4 && goal) B.board = round(clamp(B.board + clamp((goal.need - t.pos) * 0.28, -1.3, 0.8), 0, 100), 1);
  if (k.fans < 25) B.board = round(Math.max(0, B.board - 0.6), 1);
  if (B.board < 24 && !B.warned && c.week > 5) { B.warned = c.week; tell(c, 'clube', 'Diretoria reunida', `${k.president} disse à imprensa que o técnico "tem total respaldo". Todo mundo sabe o que isso quer dizer.`); }
  if (B.board > 40) B.warned = 0;
  return B.board <= 10 && c.week >= 7 && B.warned && c.week > B.warned + 1;
}
// Metas do ano: mexe na paciência, na reputação e no bolso. Devolve a lista.
export function closeBoardGoals(c) {
  const B = c.boss, list = boardGoalViews(c), k = myClub(c);
  for (const g of list) { B.board = clamp(B.board + (g.done ? 4 : -4.5) * g.weight, 0, 100); B.rep = clamp(B.rep + (g.done ? 1.1 : -0.9) * g.weight, 5, 99); }
  B.board = round(B.board, 1); B.rep = round(B.rep, 1);
  const main = list.find((g) => g.id === 'liga');
  return { list, fired: B.board < 22 && !main.done, president: k.president };
}
export const boardLabel = (v) => (v >= 80 ? 'Encantada' : v >= 60 ? 'Satisfeita' : v >= 40 ? 'Observando' : v >= 22 ? 'Impaciente' : 'Por um fio');

// Convites: clubes que topariam esse técnico. forced: ele está sem emprego e sempre aparece alguém.
export function jobOffers(c, r, forced) {
  const B = c.boss, cur = c.clubs[c.clubId], out = [];
  const list = Object.values(c.clubs).filter((k) => k.id !== c.clubId && (forced ? k.rep <= Math.max(60, B.rep + 14) : k.rep > cur.rep + 3 && k.rep <= B.rep + 16));
  for (let i = 0; i < (forced ? 3 : 1); i++) {
    const k = weighted(r, list.filter((q) => !out.includes(q.id)), (q) => Math.exp(-sq((q.rep - B.rep - (forced ? 4 : 10)) / 12)) + 0.02);
    if (k) out.push(k.id);
  }
  B.jobs = out;
  return out;
}
export function jobView(c, id) {
  const v = clubChoices(c).find((x) => x.id === id), t = standings(c, c.clubs[id].div).find((x) => x.id === id);
  return { ...v, pos: t && t.p ? t.pos : null, pitch: t && t.p && t.pos > v.expected + 2 ? `${cap(does(id, 'está', 'estão'))} em ${t.pos}º, e o técnico caiu. Querem alguém para apagar o incêndio.` : `${c.clubs[id].president} acompanha seu trabalho e quer conversar.` };
}

export function bossView(c) {
  const B = c.boss, k = myClub(c);
  return {
    name: B.name, look: B.look, rep: Math.round(B.rep), club: { id: k.id, name: k.name, div: k.div, rep: k.rep, president: k.president, fans: Math.round(k.fans), money: k.money }, board: Math.round(B.board), boardLabel: boardLabel(B.board), warned: !!B.warned,
    goals: boardGoalViews(c), budget: budgetOf(c, c.clubId), report: B.report, last: B.last, academy: B.academy.length, bids: B.bids.length, jobs: B.jobs.slice(), signed: B.signed.slice(), past: B.past.slice(), titles: B.titles.slice(),
    record: { w: B.games[0], d: B.games[1], l: B.games[2] }, squad: k.squad.length, expiring: squadOf(c, k.id).filter((p) => p.until <= c.year && !p.loan).map((p) => ({ id: p.id, name: p.name, ovr: p.ovr, age: ageOf(p, c.year) })),
  };
}

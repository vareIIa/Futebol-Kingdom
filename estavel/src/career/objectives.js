// Objetivos: os três de cada partida, os da temporada, os do empresário e as metas
// da diretoria.
import { Math } from '../core/mat.js'; // (a conta é igual em qualquer navegador: a carreira em dupla precisa)
import { POS } from './positions.js';
import { hash, clamp, weighted, rngFrom } from './rng.js';
import { ageOf, marketWage, nice, money } from './players.js';
import { standings, CUP_STAGES } from './calendar.js';
import { squadOf } from './world.js';
import { ROLES, derbyOf, isSolo } from './match.js';
import { usualOf } from './volume.js';
import { quem } from './duo.js';

// ---------- da partida ----------
// ok(q, r, n): q = linha do jogador no report · r = { diff, conceded } do time dele · n = a meta.
// kind: 'oficio' | 'time' | 'postura'. on: setores. w: valor (vira confiança e moral).
// bench: serve a quem sai do banco · late: só a ele.
// n(u): a meta para o tempo de jogo; u(conta) é o normal da função numa partida da duração
// escolhida (volume.js). Zero tira o objetivo da lista: não há jogo para tanto.
const pct = (q) => (q.passes ? q.passesOk / q.passes : 0);
const took = (u) => u('tackles') + u('interceptions');
const once = (v, min) => (v >= min ? 1 : 0), many = (v, min) => { const n = Math.round(v); return n >= min ? n : 0; };
const N = ['', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez'], NA = N.map((w) => ({ um: 'uma', dois: 'duas' }[w] || w));
const word = (n, list = N) => list[n] || String(n);
const MATCH_GOALS = {
  gol: { kind: 'oficio', on: ['FW', 'MF'], w: 4, text: () => 'Marque um gol', ok: (q) => q.goals >= 1 },
  dois: { kind: 'oficio', on: ['FW'], w: 6, hard: true, text: () => 'Marque dois gols', ok: (q) => q.goals >= 2 },
  participe: { kind: 'oficio', on: ['FW', 'MF', 'DF'], w: 4, text: () => 'Participe de um gol (gol ou passe)', ok: (q) => q.goals + q.assists >= 1 },
  alvo: { kind: 'oficio', on: ['FW'], w: 2, bench: true, n: (u) => once(u('onTarget'), 0.5), text: () => 'Acerte uma finalização no gol', ok: (q) => q.onTarget >= 1 },
  alvo2: { kind: 'oficio', on: ['FW'], w: 3, n: (u) => many(u('onTarget') * 1.1, 2), text: (n) => `Acerte ${word(n, NA)} finalizações no gol`, ok: (q, r, n) => q.onTarget >= n },
  dribles: { kind: 'oficio', on: ['FW', 'MF'], w: 3, n: (u) => many(u('dribbles') * 0.9, 1), text: (n) => `Acerte ${word(n)} ${n === 1 ? 'drible' : 'dribles'}`, ok: (q, r, n) => q.dribbles >= n },
  certos: { kind: 'oficio', on: ['MF', 'FW', 'DF'], w: 2, bench: true, late: true, n: (u) => many(u('passesOk') * 0.9, 1), text: (n) => `Acerte ${word(n)} ${n === 1 ? 'passe' : 'passes'}`, ok: (q, r, n) => q.passesOk >= n },
  chave: { kind: 'oficio', on: ['MF', 'FW', 'DF'], w: 3, bench: true, n: (u) => once(u('keyPasses'), 0.4), text: () => 'Deixe um companheiro em condição de finalizar', ok: (q) => q.keyPasses >= 1 },
  passes: { kind: 'oficio', on: ['MF', 'DF'], w: 3, n: (u) => many(u('passes') * 0.6, 3), text: (n) => `Acerte 80% dos passes (pelo menos ${word(n)})`, ok: (q, r, n) => q.passes >= n && pct(q) >= 0.8 },
  roubadas: { kind: 'oficio', on: ['DF', 'MF'], w: 3, n: (u) => many(took(u) * 0.8, 2), text: (n) => `Recupere ${word(n, NA)} bolas (desarme ou interceptação)`, ok: (q, r, n) => q.tackles + q.interceptions >= n },
  roubada: { kind: 'oficio', on: ['DF', 'MF'], w: 2, bench: true, n: (u) => once(took(u), 0.6), text: () => 'Recupere uma bola', ok: (q) => q.tackles + q.interceptions >= 1 },
  // Partida longa tem mais gols: a meta deixa passar um ou dois.
  zero: { kind: 'oficio', on: ['DF'], w: 4, n: (u) => (u.duration > 750 ? 3 : u.duration > 480 ? 2 : 1), text: (n) => (n === 1 ? 'Não sofra gol enquanto estiver em campo' : `Sofra no máximo ${n === 2 ? 'um gol' : 'dois gols'} com você em campo`), ok: (q, r, n) => q.minutes >= 20 && q.conceded < n },
  vitoria: { kind: 'time', w: 3, text: () => 'Vença o jogo', ok: (q, r) => r.diff > 0 },
  classico: { kind: 'time', w: 5, derby: true, text: () => 'Vença o clássico', ok: (q, r) => r.diff > 0 },
  naoperca: { kind: 'time', w: 2, away: true, text: () => 'Não perca fora de casa', ok: (q, r) => r.diff >= 0 },
  nota7: { kind: 'postura', w: 3, text: () => 'Termine com nota 7,0 ou mais', ok: (q) => q.rating >= 7 },
  nota65: { kind: 'postura', w: 2, bench: true, text: () => 'Termine com nota 6,5 ou mais', ok: (q) => q.rating >= 6.5 },
  limpo: { kind: 'postura', w: 1, bench: true, text: () => 'Termine sem levar cartão', ok: (q) => !q.yellow && !q.red },
  inteiro: { kind: 'postura', w: 2, text: () => 'Fique em campo até o fim', ok: (q) => q.minutes >= 88 },
};

// Os três do jogo: um do ofício, um do time e um de postura. Sai da semente do
// jogo, então a tela pode pedir quantas vezes quiser.
export function matchObjectives(c, day) {
  const p = c.players[c.me.id], f = day.f, role = POS[p.pos].role, bench = day.role.status === 'banco';
  if (day.role.status !== 'titular' && day.role.minute == null) return [];
  const r = rngFrom(hash(c.seed, c.year, f.i, quem(c) === 1 ? 'os do outro' : 'objetivos')), derby = !!derbyOf(f), away = !f.n && day.mine === 1;
  const u = (key) => usualOf(key, p.pos, c.options.duration, isSolo(c)) * (1 - day.role.minute / 90);
  u.duration = c.options.duration;
  const need = (id) => (MATCH_GOALS[id].n ? MATCH_GOALS[id].n(u) : 1);
  const one = (kind) => weighted(r, Object.keys(MATCH_GOALS), (id) => {
    const g = MATCH_GOALS[id];
    if (g.kind !== kind || (g.on && !g.on.includes(role)) || (g.derby && !derby) || (g.away && !away) || (bench && kind !== 'time' && !g.bench) || (g.late && !bench) || !need(id)) return 0;
    if (g.hard) return p.ovr >= 70 ? 0.35 : 0;
    return g.derby ? 6 : g.away ? 2 : id === 'participe' && role === 'DF' ? 0.4 : 1.5;
  });
  return ['oficio', 'time', 'postura'].map(one).filter(Boolean).map((id) => {
    const { w, text } = MATCH_GOALS[id], n = need(id);
    return { id, need: n, label: text(n), reward: { trust: Math.round(w * 0.6 * 10) / 10, morale: w } };
  });
}
export function checkObjectives(list, q, r) {
  return list.map((o) => ({ ...o, done: !!q && q.minutes > 0 && MATCH_GOALS[o.id].ok(q, r, o.need) }));
}

// ---------- da temporada (jogador) ----------

const sum = (p, i) => p.lg[i] + p.cp[i];
// have(c, p): quanto já fez; need: a meta. Guardado no estado só { id, need }.
const SEASON = {
  titular: { text: (n) => `Comece ${n} jogos como titular`, have: (c, p) => sum(p, 1) },
  jogos: { text: (n) => `Entre em campo ${n} vezes`, have: (c, p) => sum(p, 0) },
  gols: { text: (n) => `Marque ${n} gols`, have: (c, p) => sum(p, 3) },
  partic: { text: (n) => `Some ${n} gols e passes para gol`, have: (c, p) => sum(p, 3) + sum(p, 4) },
  zeros: { text: (n) => `Termine ${n} jogos sem sofrer gol`, have: (c, p) => sum(p, 8) },
  media: { text: (n) => `Feche o ano com média ${String(n).replace('.', ',')} (dez jogos ou mais)`, have: (c, p) => (sum(p, 0) >= 10 ? Math.round(((p.lg[5] + p.cp[5]) / Math.max(1, sum(p, 0))) * 100) / 100 : 0) },
  nota: { text: (n) => `Chegue a ${n} de nota geral`, have: (c, p) => p.ovr },
  torcida: { text: (n) => `Leve a torcida a ${n}`, have: (c) => Math.round(c.me.fans) },
};
export function seasonGoals(c, r) {
  const p = c.players[c.me.id], share = ROLES[p.role].share, games = 21, role = POS[p.pos].role;
  const list = [share >= 0.6 ? { id: 'titular', need: Math.round(games * share * 0.85) } : { id: 'jogos', need: Math.max(6, Math.round(games * (share + 0.25))) }];
  const level = clamp((p.ovr - (c.clubs[p.club].div === 1 ? 66 : 55)) / 15, 0, 1.2);
  // Mais gols por partida quanto maior a duração: as metas acompanham, a meio caminho entre
  // quem joga tudo e quem simula tudo.
  const long = c.options.duration / 360, rain = clamp(Math.sqrt(long), 0.75, 1.5);
  if (role === 'DF') list.push(r() < 0.5 && long < 1.4 ? { id: 'zeros', need: Math.max(2, Math.round((games * share * 0.33) / rain)) } : { id: 'media', need: 6.6 });
  else if (p.pos === 'ATA') list.push({ id: 'gols', need: Math.max(2, Math.round(games * share * (0.24 + level * 0.3) * rain)) });
  else list.push({ id: 'partic', need: Math.max(2, Math.round(games * share * (0.22 + level * 0.3) * rain)) });
  const grow = Math.max(0, p.pot - p.ovr);
  list.push(ageOf(p, c.year) <= 26 && grow >= 4 ? { id: 'nota', need: p.ovr + clamp(Math.round(grow * 0.17), 2, 5) } : { id: 'torcida', need: clamp(Math.round(c.me.fans + 12), 55, 85) });
  return list;
}
export const seasonGoalViews = (c) => c.me.goals.map((g) => {
  const have = SEASON[g.id].have(c, c.players[c.me.id]);
  return { id: g.id, label: SEASON[g.id].text(g.need), have, need: g.need, done: have >= g.need, progress: clamp(have / g.need, 0, 1) };
});

// ---------- do empresário ----------

const AGENT = {
  jogos: { text: (n) => `Jogue mais ${n} partidas`, have: (c, p) => p.tot[0], step: (r) => 5 + Math.floor(r() * 4) },
  gols: { text: (n) => `Some mais ${n} gols e passes para gol`, have: (c, p) => p.tot[1] + p.tot[2], step: (r, c, p) => (POS[p.pos].role === 'DF' ? 2 : 4) + Math.floor(r() * 3) },
  nota: { text: (n) => `Suba mais ${n} pontos de nota geral`, have: (c, p) => p.ovr, step: () => 2, when: (c, p) => p.pot - p.ovr > 5 },
  melhor: { text: (n) => (n === 1 ? 'Seja o melhor em campo uma vez' : `Seja o melhor em campo ${n} vezes`), have: (c) => c.me.count.mvp, step: () => 1 },
  torcida: { text: (n) => `Ganhe mais ${n} pontos com a torcida`, have: (c) => Math.round(c.me.fans), step: () => 8, when: (c) => c.me.fans < 75 },
  objetivos: { text: (n) => `Cumpra mais ${n} objetivos de partida`, have: (c) => c.me.count.objectives, step: () => 8 },
  contrato: { text: () => 'Assine um contrato maior', have: (c) => c.me.count.deals, step: () => 1, when: (c, p) => p.until - c.year <= 1 },
  marco: { text: () => 'Libere uma característica', have: (c) => c.me.count.marks, step: () => 1 },
};
export function agentGoal(c, r) {
  const p = c.players[c.me.id], now = c.me.agent.goals.map((g) => g.id);
  const id = weighted(r, Object.keys(AGENT), (k) => (now.includes(k) || (AGENT[k].when && !AGENT[k].when(c, p)) ? 0 : 1)) || 'jogos';
  const base = AGENT[id].have(c, p), step = AGENT[id].step(r, c, p);
  return { id, base, step, pay: nice(marketWage(p.ovr) * (0.25 + step * 0.03)) };
}
export const agentGoalViews = (c) => c.me.agent.goals.map((g) => {
  const have = clamp(AGENT[g.id].have(c, c.players[c.me.id]) - g.base, 0, g.step);
  return { id: g.id, label: AGENT[g.id].text(g.step), have, need: g.step, done: have >= g.step, reward: `${money(g.pay)} e mais prestígio com ele` };
});

// ---------- da diretoria (técnico) ----------

// Posição esperada do clube na divisão: metade elenco, metade nome.
export function expectedPos(c, clubId) {
  const k = c.clubs[clubId];
  const power = (q) => squadOf(c, q.id).map((p) => p.ovr).sort((a, b) => b - a).slice(0, 14).reduce((s, v) => s + v / 14, 0) * 0.6 + q.rep * 0.4;
  return Object.values(c.clubs).filter((q) => q.div === k.div).sort((a, b) => power(b) - power(a) || (a.id < b.id ? -1 : 1)).findIndex((q) => q.id === clubId) + 1;
}
export function boardGoals(c, clubId) {
  const k = c.clubs[clubId], e = expectedPos(c, clubId), out = [];
  const need = k.div === 1 ? [1, 2, 4, 5, 6, 7, 8, 8, 8, 8][e - 1] : [2, 2, 3, 4, 5, 6, 7, 8, 9, 9][e - 1];
  const text = k.div === 1 ? (need === 1 ? 'Seja campeão da liga' : need === 8 ? 'Escape do rebaixamento' : `Termine entre os ${need} primeiros da liga`) : need === 2 ? 'Suba de divisão (dois primeiros)' : `Termine entre os ${need} primeiros do acesso`;
  out.push({ id: 'liga', need, weight: 3, text });
  const stage = k.div === 1 ? (e <= 2 ? 4 : e <= 6 ? 3 : 2) : e <= 3 ? 2 : 1;
  out.push({ id: 'copa', need: stage, weight: 1, text: stage === 1 ? 'Passe da primeira fase da copa' : `Chegue ${stage === 4 ? 'à semifinal' : stage === 3 ? 'às quartas de final' : 'às oitavas de final'} da copa` });
  out.push({ id: 'base', need: 12, weight: 1, text: 'Dê 12 jogos a garotos de até 20 anos' });
  out.push({ id: 'caixa', need: Math.round(Math.max(1e6, k.money * 0.6)), weight: 1, text: `Termine o ano com pelo menos ${money(Math.round(Math.max(1e6, k.money * 0.6)))} em caixa` });
  return out;
}
// Fase mais longe que o clube alcançou na copa deste ano.
export function cupReach(c, clubId) {
  if (c.season.champs.CUP === clubId) return 6;
  const fs = c.season.fx.filter((f) => f.k === 'CUP' && (f.h === clubId || f.a === clubId));
  if (!fs.length) return c.season.fx.some((f) => f.k === 'CUP' && f.rd === 1 && f.s) ? 2 : 1;
  const last = fs[fs.length - 1];
  return last.s && c.season.cupIn.includes(clubId) ? last.rd + 1 : last.rd;
}
export function boardGoalViews(c) {
  const id = c.clubId, k = c.clubs[id];
  return c.boss.goals.map((g) => {
    if (g.id === 'liga') { const t = standings(c, k.div).find((x) => x.id === id), pos = t ? t.pos : 10; return { ...g, label: g.text, have: pos, haveLabel: t && t.p ? `${pos}º lugar` : 'Não começou', done: !!t && t.p > 0 && pos <= g.need, progress: clamp((11 - pos) / (11 - g.need), 0, 1) }; }
    if (g.id === 'copa') { const s = cupReach(c, id), alive = c.season.cupIn.includes(id), ok = g.need === 1 ? s >= 2 : s >= g.need; return { ...g, label: g.text, have: s, haveLabel: s >= 6 ? 'Campeão' : `${CUP_STAGES[Math.min(5, s)]}${alive ? '' : ' (eliminado)'}`, done: ok, progress: clamp(s / Math.max(2, g.need), 0, 1) }; }
    if (g.id === 'base') { const n = squadOf(c, id).filter((p) => ageOf(p, c.year) <= 20).reduce((s, p) => s + p.lg[0] + p.cp[0], 0); return { ...g, label: g.text, have: n, haveLabel: `${n} de ${g.need}`, done: n >= g.need, progress: clamp(n / g.need, 0, 1) }; }
    return { ...g, label: g.text, have: k.money, haveLabel: money(k.money), done: k.money >= g.need, progress: clamp(k.money / g.need, 0, 1) };
  });
}

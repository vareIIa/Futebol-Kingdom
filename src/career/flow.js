// O andamento da carreira: a fila de paradas da semana, a passagem dos dias e a
// virada do ano. Uma "parada" é o que a tela precisa mostrar ou perguntar agora;
// o que não depende do usuário (treino, outros jogos, contas) roda sozinho entre
// uma parada e outra.
import { Math } from '../core/mat.js'; // (a conta é igual em qualquer navegador: a carreira em dupla precisa)
import { rngOf, hash, clamp, round, chance, weighted, sq } from './rng.js';
import { WEEKS, LAST_WEEK, buildSeason, standings, windowOf, weekOf, weekLabel, DIV_NAME, COMPS, dateOf, fixtureById } from './calendar.js';
import { START_YEAR, createClubs, squadOf, setRoles, makeFree, moveTo } from './world.js';
import { ageOf, emptyStat, fitOverall, playerView, refresh } from './players.js';
import { weekMoney, yearEndMoney, setCaps, book, leaguePrize } from './finance.js';
import { aiWindow, endLoans, expire, retireAll, intake, fill, trim, MIN_SQUAD } from './market.js';
import { offersWeek, propostasDaDupla, mesaDosDois, emPacote, parDe, offerView, acceptOffer, refuseOffer, makeOffer, bidsWeek, bidView, scoutWeek } from './deals.js';
import { growQuiet, recovery, heal, INTENSITY } from './growth.js';
import { matchday, diaDe, record, anota, noClube, runSim, playOthers, fixtureView, buildSpec, settleReport, competitive, simOf } from './match.js';
import { rollEvent, eventView, applyChoice } from './events.js';
import { matchObjectives, seasonGoalViews, boardGoals, expectedPos } from './objectives.js';
import { callUp, seasonAwards, awardsOf, AWARD_LABEL } from './awards.js';
import { openLife, restLife, closeLife, lifeRecap, doAct, porQueNao, SO_UM } from './vida.js';
import { sceneStop, storyStop, sceneView, runScene } from './cenas.js';
import { gameStop, gameView, runGame, mesmoJogo } from './jogos.js';
import * as rua from './rua.js';
import { lanca } from './conta.js';
import { mine, recoveryK, createMe, finishTryout, CONVENCE, trainMe, payMe, afterMatch, startSeasonMe, closeSeasonGoals, pastLine, ASSETS } from './player-mode.js';
import { createBoss, takeClub, leaveClub, trainSquad, noteWeek, boardAfter, boardWeek, closeBoardGoals, jobOffers, jobView, academyYear } from './manager-mode.js';
import { myFixture } from './agenda.js';
import { rollStaff } from './names.js';
import { STYLES } from './lineup.js';
import { slotsOf } from './positions.js';
import { playTo, reportOf, subIn, retactic } from './matchsim.js';
import { tell } from './news.js';
import { the, ofThe, toThe, fill as phrase, dec } from './text.js';
import { cada, clubesDaqui, combina, copiaDe, eDupla, ehGente, esfria, esperaDe, eVista, gente, jogaramJuntos, levaClubes, marcoZero, mundo, naFrente, nomes, outro, parou, poeFila, quem, saiuJunto, vistaDe, vistas } from './duo.js';

export const VERSION = 6;
// scenes: 'completas' ou 'resumo' (só o resumo e a escolha de cada cena).
export const DEFAULT_OPTIONS = { difficulty: 'normal', duration: 360, control: 'jogador', scenes: 'completas' };

// ---------- começo ----------

export function newWorld(seed) {
  const c = { v: VERSION, mode: null, seed: seed >>> 0, rng: hash(seed, 'mundo'), startYear: START_YEAR, year: START_YEAR, week: 0, options: { ...DEFAULT_OPTIONS }, nextId: 1, clubId: null, queue: [], clubs: {}, players: {}, free: [], season: null, news: [], history: [], wk: {}, me: null, boss: null, over: null };
  const r = rngOf(c);
  createClubs(c, r);
  buildSeason(c, r);
  return c;
}
export function startPlayer(seed, player, options = {}) {
  const c = newWorld(seed);
  c.mode = 'player'; Object.assign(c.options, options);
  createMe(c, rngOf(c), player);
  if (player.comeco === 'rua') { rua.entraNaRua(c); pump(c); } else rua.vaiAPeneira(c);
  return c;
}
// Carreira em dupla (duo.js): jogadores são as duas fichas da criação; o começo é o do primeiro.
// Devolve o mundo M. Quem o entrega às telas é a Parceria.
export function startDuo(seed, jogadores, options = {}) {
  const c = newWorld(seed), { scenes, ...regras } = options, comeco = jogadores[0].comeco;
  c.mode = 'player'; Object.assign(c.options, regras, { control: 'jogador' }); delete c.options.scenes;
  c.gente = jogadores.map((j, i) => ({ me: null, rng: hash(c.seed, 'pessoa', i), scenes: j.scenes || scenes || DEFAULT_OPTIONS.scenes, over: null }));
  c.duo = marcoZero(c.seed);
  levaClubes(c, clubesDaqui());
  vistas(c).forEach((v, i) => createMe(v, rngOf(v), { ...jogadores[i], comeco, coracao: comeco === 'rua' && i ? c.gente[0].me.coracao : jogadores[i].coracao }));
  if (comeco === 'rua') rua.entraNaRua(c); else rua.vaiAPeneira(c);
  pump(c);
  return c;
}
// Chamar alguém para uma carreira que já existe: só na página da semana (no bairro, no mural), com nada pelo meio.
export function podeChamar(c) {
  const s = c.queue[0], motivo = eDupla(c) ? 'Vocês já são dois.' : c.mode !== 'player' ? 'Só carreira de jogador se joga em dois.' : c.over ? 'Essa carreira já terminou.'
    : !s || (s.type !== 'week' && s.type !== 'mural') ? 'Termine o que está aberto e chame da página da semana.' : mine(c).loan ? 'Emprestado não leva ninguém. Espere a volta ao seu clube.' : null;
  return { ok: !motivo, motivo };
}
// Devolve o mundo da dupla (M), numa cópia: a pessoa 0 como estava, e a nova chegando hoje. No clube, com
// contrato e no nível de quem fica no banco de lá; no bairro, no mesmo mural. null se não pode agora.
export function chama(c, jogador, semente) {
  if (!podeChamar(c).ok) return null;
  const M = JSON.parse(JSON.stringify(c)), s = M.queue[0], { scenes, ...regras } = M.options, noBairro = s.type === 'mural';
  M.gente = [{ me: M.me, rng: M.rng, scenes, over: null }, { me: null, rng: hash(semente, 'pessoa'), scenes: jogador.scenes || DEFAULT_OPTIONS.scenes, over: null }];
  Object.assign(M, { me: null, rng: hash(semente, 'mundo'), options: { ...regras, control: 'jogador' }, duo: marcoZero(semente >>> 0) });
  for (const n of M.news) if (n.kind === 'voce' || n.kind === 'selecao') n.de = 0;
  levaClubes(M, clubesDaqui());
  const [a, b] = vistas(M), r = rngOf(b), p = createMe(b, r, { ...jogador, comeco: noBairro ? 'rua' : 'peneira', coracao: noBairro ? a.me.coracao : jogador.coracao });
  if (noBairro) {
    rua.juntaNaRua(b, a.me.rua);
    M.queue.unshift({ cada: [[], [{ auto: 'story', em: 'rua' }]] });
    tell(M, 'geral', `${p.name} aparece no terrão`, `Veio com ${mine(a).name} e trouxe a própria garrafa d'água. O Binho já conta com os dois.`);
  } else {
    M.season.fx = M.season.fx.filter((f) => f.k !== 'TRY' || f.s); // peneira, só a de quem fez
    const banco = squadOf(M, M.clubId).map((q) => q.ovr).sort((x, y) => y - x).slice(11), nivel = clamp(Math.round(banco.reduce((t, v) => t + v, 0) / Math.max(1, banco.length)), p.ovr, 80);
    fitOverall(p.attrs, p.pos, nivel); refresh(p); b.me.curve = [[M.year, M.week, p.ovr]];
    const o = makeOffer(b, r, M.clubId, 'primeiro'); b.me.offers = [o]; acceptOffer(b, o.id);
    // O que está na mesa vira pacote; empréstimo separa a dupla, e sai.
    a.me.offers = a.me.offers.filter((q) => q.kind !== 'emprestimo'); emPacote(a, r, a.me.offers.filter((q) => q.kind !== 'renovacao'));
    startSeasonMe(b); openLife(b);
    M.queue[0] = { cada: [[s], [sceneStop(b, 'pensao'), { type: 'week' }]] };
    tell(M, 'clube', `${p.name} chega ${toThe(M.clubId)}`, `Pediu o armário ao lado do de ${mine(a).name}. O roupeiro já tinha separado.`);
  }
  pump(M);
  return M;
}
export function startManager(seed, manager, clubId, options = {}) {
  const c = newWorld(seed);
  c.mode = 'manager'; Object.assign(c.options, options);
  createBoss(c, rngOf(c), manager);
  takeClub(c, clubId);
  c.week = 1; openWeek(c); pump(c);
  return c;
}

// ---------- semana ----------

function openWeek(c) {
  const w = WEEKS[c.week], q = [], nat = w.nat && callUp(c, c.week).me;
  q.push({ auto: 'train' }, { auto: 'event' });
  if (w.cup && w.cup !== 5) q.push({ auto: 'day', d: 2 });
  q.push({ auto: 'rest' }, { auto: 'day', d: 6 }, { auto: 'close' });
  poeFila(c, (c) => {
    const chamado = nat && c.season.nat.ids.includes(c.me.id);
    if (c.me) openLife(c);
    return [...(chamado ? [{ type: 'callup' }, { auto: 'story', em: 'convoca' }] : []), { type: 'week' }];
  }, ...q);
}
// Roda o que é automático até a próxima parada do usuário.
function pump(quemPediu) {
  const c = mundo(quemPediu);
  for (let guard = 0; guard < 400; guard++) {
    if (c.over) return;
    const s = c.queue[0];
    if (s && s.cada) { if (!andaCada(c, s)) return; c.queue.shift(); continue; }
    if (parou(c)) return;
    if (!s) { c.week++; openWeek(c); continue; }
    if (!s.auto) return;
    c.queue.shift();
    AUTO[s.auto](c, s);
  }
  throw new Error('carreira: a semana não termina');
}
// O trecho de cada um (duo.js): os dois andam ao mesmo tempo, cada um na sua fila. Devolve true
// quando as duas acabaram. pronto: quem disse que terminou a semana e espera o outro.
function andaCada(c, s) {
  for (;;) {
    vistas(c).forEach((v, i) => { while (s.cada[i].length && s.cada[i][0].auto) { const a = s.cada[i].shift(); AUTO[a.auto](v, a); } });
    if (s.cada.some((q) => q.length && !q[0].pronto)) return false;
    if (s.cada.every((q) => !q.length)) return true;
    for (const q of s.cada) q.shift();
  }
}
const first = (c, ...stops) => c.queue.unshift(...stops.filter(Boolean));
const vez = (c) => Math.max(0, quem(c)); // posição desta pessoa nas listas de cada()
const recover = (c, days) => { for (const p of Object.values(c.players)) p.energy = clamp(p.energy + recovery(p) * days * (ehGente(c, p.id) ? recoveryK(vistaDe(c, p.id)) : 1), 5, 100); };

const AUTO = {
  train(c) {
    recover(c, 3);
    // Quem não é acompanhado gasta o treino normal; a evolução dele vem no fechamento.
    const own = c.mode === 'manager' ? c.clubId : null;
    for (const p of Object.values(c.players)) if (p.club && p.club !== own && !ehGente(c, p.id) && !p.inj && p.energy > 60) p.energy = clamp(p.energy - INTENSITY.normal.energy, 5, 100);
    if (c.mode === 'player') cada(c, (c) => { restLife(c); trainMe(c); }); else trainSquad(c);
  },
  // Uma cena da história toma o lugar do acontecimento sorteado.
  event(c) { naFrente(c, (c) => [(c.me && storyStop(c, 'semana')) || rollEvent(c)]); if (c.mode === 'player') cada(c, (c) => { c.me.newClub = false; }); else c.boss.fresh = false; },
  rest(c) { recover(c, 4); },
  day(c, s) {
    const f = myFixture(c, c.week, s.d);
    if (f && !f.s) first(c, { type: 'match', f: f.i }, { auto: 'others', d: s.d }, c.mode === 'player' && { auto: 'story', em: 'jogo' }); else first(c, { auto: 'others', d: s.d });
  },
  others(c, s) { playOthers(c, c.week, s.d); },
  close(c) { closeWeek(c); },
  story(c, s) { naFrente(c, (c) => [storyStop(c, s.em)]); },
  turn(c) { turnYear(c); },
  // Terra batida: o turno sem jogo e o fim da semana.
  turno(c, s) { cada(c, (c) => rua.turnoSozinho(c, s.t)); },
  fechaRua(c) { cada(c, (c) => rua.fechaSemana(c)); first(c, { type: 'placar' }); },
  end(c) { c.over = retrospect(c); c.queue = []; },
};

function closeWeek(c) {
  const r = rngOf(c), w = c.week;
  weekMoney(c);
  if (c.mode === 'player') cada(c, (c) => { payMe(c); closeLife(c); });
  if (eDupla(c)) esfria(c);
  // Euforia e tristeza passam: a moral volta aos poucos para o normal.
  for (const p of Object.values(c.players)) p.morale = round(p.morale + (62 - p.morale) * 0.16, 1);
  for (const p of Object.values(c.players)) if (heal(p) && p.club === c.clubId) tell(c, 'clube', `${p.name} está recuperado`, 'Voltou a treinar com o grupo.', null, { player: p.id });
  if (w % 4 === 0) quietGrowth(c, r);
  if (windowOf(w)) aiWindow(c, r);
  if ([9, 14, 20].includes(w)) sackings(c, r);
  if (w === 19) contractNotice(c);
  const stops = [];
  if (c.mode === 'player') {
    if (!windowOf(w + 1)) for (const me of gente(c)) me.offers = me.offers.filter((o) => o.kind === 'renovacao' && (c.year - o.year) * LAST_WEEK + c.week - o.week < 6);
    const next = !windowOf(w) || w === LAST_WEEK ? [] : eDupla(c) ? propostasDaDupla(c) : offersWeek(c, r);
    if (next.length) stops.push({ type: 'offer', ids: next.map((o) => o.id) });
    cada(c, (c) => { if (!c.me.goals.length) startSeasonMe(c); });
  } else {
    const B = c.boss;
    scoutWeek(c);
    B.bids = windowOf(w + 1) ? B.bids.filter((b) => c.week - b.week < 2 && c.players[b.player] && c.players[b.player].club === c.clubId) : [];
    if (windowOf(w + 1) && bidsWeek(c, r).length) stops.push({ type: 'bids' });
    fill(c, r, c.clubId, MIN_SQUAD);
    // Na última semana quem decide é o balanço do ano (closeSeason).
    if (boardWeek(c) && w < LAST_WEEK) { fire(c, r); return; }
    if (w === 14 && B.rep > c.clubs[c.clubId].rep - 6 && chance(r, 0.55) && jobOffers(c, r, false).length) stops.push({ type: 'jobs', must: false });
  }
  first(c, ...stops);
  if (w === LAST_WEEK) { c.queue = [...stops]; closeSeason(c); }
}
function quietGrowth(c, r) {
  const games = {};
  for (const f of c.season.fx) if (f.s && competitive(f)) { games[f.h] = (games[f.h] || 0) + 1; games[f.a] = (games[f.a] || 0) + 1; }
  const own = c.mode === 'manager' ? c.clubId : null;
  for (const p of Object.values(c.players)) {
    if (p.club === own && own) continue;
    if (ehGente(c, p.id)) continue;
    const n = p.club ? games[p.club] || 0 : 0;
    growQuiet(r, p, c.year, 4, n ? clamp((p.lg[2] + p.cp[2]) / (n * 90), 0, 1) : p.club ? 0.4 : 0, p.club ? 0.94 + (c.clubs[p.club].rep - 60) / 400 : 0.7);
  }
}
// Técnicos da máquina caem quando a campanha fica muito abaixo do esperado.
function sackings(c, r) {
  for (const div of [1, 2]) for (const t of standings(c, div)) {
    const k = c.clubs[t.id];
    if (k.coach.user || t.pos - expectedPos(c, k.id) < 3 || !chance(r, 0.4)) continue;
    const old = k.coach.name;
    k.coach = { name: rollStaff(r), style: weighted(r, Object.keys(STYLES), () => 1), since: c.year };
    k.tac = { ...STYLES[k.coach.style].tactics };
    if (k.id === c.clubId) for (const me of gente(c)) { me.flags.tecnicoNovo = 1; me.trust = round(50 + (me.trust - 50) * 0.35, 1); }
    if (div === 1 || k.id === c.clubId) tell(c, 'clube', `${old} deixa o comando ${ofThe(k.id)}`, `${k.coach.name} assume em ${t.pos}º lugar. Promete ${STYLES[k.coach.style].label.toLowerCase()}.`, null, { clubs: [k.id] });
  }
}
function contractNotice(c) {
  if (c.mode === 'player') { cada(c, (c) => { const p = mine(c); if (p.until <= c.year && !p.loan) tell(c, 'voce', 'Contrato no fim', `Seu contrato com ${the(p.club)} acaba nesta temporada. Peça a renovação ou espere as propostas.`); }); return; }
  const list = squadOf(c, c.clubId).filter((p) => p.until <= c.year && !p.loan);
  if (list.length) tell(c, 'clube', `${list.length} contratos no fim`, `Acabam nesta temporada: ${list.map((p) => p.name).join(', ')}. Quem não renovar sai de graça.`);
}
function fire(c, r) {
  const k = c.clubs[c.clubId], B = c.boss;
  tell(c, 'clube', `${B.name} é demitido`, `${k.president} agradeceu "os serviços prestados" numa nota de duas linhas.`);
  B.past.push({ year: c.year, club: k.id, clubName: k.name, div: k.div, pos: (standings(c, k.div).find((t) => t.id === k.id) || {}).pos, fired: true, titles: [] });
  B.rep = round(clamp(B.rep - 5, 5, 99), 1);
  jobOffers(c, r, true);
  c.queue = [{ type: 'fired', club: k.id, week: c.week }, { type: 'jobs', must: true }];
}

// ---------- o que mostrar agora ----------

const stopDay = { week: 0, event: 1, match: 6, placar: 6 };
// A parada atual, pronta para a tela. Só leitura.
export function now(c) {
  if (c.over) return { type: 'over', ...c.over };
  const espera = eVista(c) && esperaDe(c);
  const s = espera || c.queue[0], base = { year: c.year, week: weekOf(c), weekLabel: weekLabel(c), window: windowOf(c.week), date: dateOf(c.year, weekOf(c), stopDay[s.type] || 0) };
  if (eVista(c) && s.quer && !espera) base.dele = s.quer[1 - quem(c)]; // o que o outro já escolheu numa parada dos dois
  switch (s.type) {
    case 'espera': case 'sozinho': return { ...base, ...s };
    case 'mural': return { ...base, type: 'mural', ...rua.muralView(c) };
    case 'placar': return { ...base, type: 'placar', ...rua.placarView(c) };
    case 'tryout': case 'match': case 'rua-jogo': {
      const f = fixtureById(c, s.f), day = dayOf(c, f);
      return { ...base, type: s.type, date: dateOf(c.year, f.w, f.d), fixture: fixtureView(c, f), role: day.role ? { ...day.role } : null, ...(day.roles ? { roles: day.roles.map((q) => ({ ...q })) } : null), objectives: c.me && !day.rua ? matchObjectives(c, day) : [], playable: canPlay(c, day), ...(day.rua ? rua.jogoView(c, day) : noClube(f) ? { teste: c.me.coracao, caderno: rua.pontosDoCaderno(c), notas: c.me.rua.notas.slice(0, 3), precisa: CONVENCE } : null), sides: day.sides.map((x) => sideView(x)) };
    }
    case 'offers': return { ...base, type: 'offers', must: true, reason: s.reason, espera: rua.podeEsperar(c, s.reason), tryout: c.me.tryout, offers: c.me.offers.map((o) => offerView(c, o)) };
    case 'offer': return { ...base, type: 'offer', must: false, offers: c.me.offers.filter((o) => s.ids.includes(o.id)).map((o) => offerView(c, o)) };
    case 'event': return { ...base, ...eventView(c, s) };
    case 'scene': return { ...base, ...sceneView(c, s) };
    case 'jogo': return { ...base, ...gameView(c, s) };
    case 'callup': { const N = c.season.nat, f = c.season.fx.find((x) => x.k === 'NAT' && x.w === c.week); return { ...base, type: 'callup', first: c.me.caps[0] === 0, fixture: fixtureView(c, f), list: N.ids.map((id) => c.players[id]).map((p) => ({ id: p.id, name: p.name, pos: p.pos, ovr: p.ovr, clubName: c.clubs[p.club].name, me: p.id === c.me.id })) }; }
    case 'bids': return { ...base, type: 'bids', bids: c.boss.bids.map((b) => bidView(c, b)) };
    case 'fired': return { ...base, type: 'fired', club: { id: s.club, name: c.clubs[s.club].name }, text: `${c.clubs[s.club].president} chamou você na sala e nem ofereceu cadeira.` };
    case 'jobs': return { ...base, type: 'jobs', must: s.must, jobs: c.boss.jobs.map((id) => jobView(c, id)) };
    case 'season': return { ...base, type: 'season', summary: eVista(c) ? resumoDele(c) : c.season.summary };
    case 'retire': return { ...base, type: 'retire', forced: s.forced, age: ageOf(mine(c), c.year), player: playerView(c, mine(c)), text: s.forced ? 'O joelho pediu a conta. É hora de pendurar as chuteiras.' : 'Mais um ano ou uma última volta no gramado?' };
    default: return { ...base, type: 'week' };
  }
}
const sideView = (x) => ({ id: x.id, formation: x.formation, tactics: { ...x.tactics }, slots: x.slots.map((p) => p && { id: p.id, name: p.name, number: p.num, pos: p.pos, ovr: p.ovr }), bench: x.bench.map((p) => ({ id: p.id, name: p.name, number: p.num, pos: p.pos, ovr: p.ovr })), captain: x.captain });
// O jogo da vez, com os dois lados montados. Os do bairro têm times e regras próprias.
const dayOf = (c, f) => (COMPS[f.k].bairro ? rua.ruaDay(c, f) : matchday(c, f));
// Dá para jogar no campo? No modo "só o meu jogador", só se ele entrar.
const canPlay = (c, day) => !day.role || c.options.control === 'time' || (day.roles || [day.role]).some((q) => q.status === 'titular' || q.minute != null);
// O resumo do ano na mão de um da dupla: a parte dele, e o nome dele marcado nos prêmios.
function resumoDele(c) {
  const { cada: partes, ...sum } = c.season.summary, marca = (q) => (Array.isArray(q) ? q.map(marca) : q && { ...q, me: q.id === c.me.id });
  return { ...sum, me: partes[quem(c)], awards: Object.fromEntries(Object.entries(sum.awards).map(([d, a]) => [d, Object.fromEntries(Object.entries(a).map(([k, q]) => [k, marca(q)]))])) };
}
const current = (c, ...types) => { const s = c.queue[0]; return !c.over && s && types.includes(s.type) && !(eVista(c) && parou(c) && s === mundo(c).queue[0]) ? s : null; };
const refuse = (c, need) => ({ ok: false, message: `Agora a carreira está em outra etapa (${c.over ? 'encerrada' : (c.queue[0] || { type: 'espera' }).type}); isto é para ${need}.` });

// Segue em frente nas paradas que só informam.
export function advance(c) {
  const s = current(c, 'week', 'callup', 'offer', 'bids', 'fired', 'season', 'jobs');
  if (!s) return refuse(c, 'semana, aviso ou resumo');
  if (s.type === 'jobs') { if (s.must) return { ok: false, message: 'Você está sem clube: escolha um convite.' }; c.boss.jobs = []; }
  if (eVista(c)) {
    // A semana e a mesa de propostas esperam os dois. O resto é de cada um.
    if (s.type === 'week') { s.pronto = true; pump(c); return { ok: true, espera: !!esperaDe(c) }; }
    if (s.type === 'offer') { for (const v of vistas(c)) desassina(v); if (!combina(c, s, 'segue')) return { ok: true, espera: true }; }
  }
  c.queue.shift(); pump(c);
  return { ok: true };
}
const desassina = (c) => { for (const o of c.me.offers) delete o.sim; };
// Em dupla: volta atrás enquanto o outro não terminou, ou não escolheu o mesmo.
export function naoTerminei(c) {
  if (!eVista(c) || !(esperaDe(c) || {}).volta) return { ok: false, message: 'Já andou: os dois terminaram.' };
  const s = c.queue[0];
  if (s.pronto) { delete s.pronto; return { ok: true }; }
  if (s.quer) s.quer[quem(c)] = null;
  desassina(c);
  return { ok: true };
}
// Programa junto: uma ordem só, que vale para os dois. Cada um paga a sua folga e o seu custo.
export function junto(c, id, modo = 0) {
  if (!eVista(c)) return { ok: false, message: 'Isso é para quem joga em dupla.' };
  const ele = outro(c), no = SO_UM.has(id) ? 'Esse programa é de um só.' : porQueNao(c, id), dele = no ? null : porQueNao(ele, id);
  if (no || dele) return { ok: false, message: no || `${mine(ele).name} não pode agora. ${dele}` };
  const V = vistas(c), outs = V.map((v) => doAct(v, id, modo));
  if (outs[0].jogo) mesmoJogo(V[0].queue[0], V[1].queue[0]);
  return { ...outs[quem(c)], cada: outs, entrosa: saiuJunto(mundo(c)) };
}
// A carreira de um jogador da pessoa i, tirada do mundo da dupla, que fica como estava. O outro
// segue no elenco como os demais; se parou de jogar, sai do futebol na virada do ano.
export function separa(c, i = vez(c)) {
  const { out, ele } = copiaDe(c, i), p = out.players[ele.id];
  if (ele.parou) { tell(out, 'geral', `${p.name} se aposenta`, `Vocês jogaram juntos ${mundo(c).duo.jogos} vezes. A camisa ${p.num} fica no gancho até alguém ter coragem.`); moveTo(out, p, null); }
  if (!out.over) pump(out);
  return out;
}
export function choose(c, index) {
  const s = current(c, 'event');
  if (!s) return refuse(c, 'acontecimento');
  const out = applyChoice(c, s, index);
  c.queue.shift(); pump(c);
  return { ok: true, ...out };
}

// Responde a cena e segue. Devolve { falas, changes }: o que se ouve depois da escolha.
export function playScene(c, index) {
  const s = current(c, 'scene');
  if (!s) return refuse(c, 'cena');
  const out = runScene(c, s, index);
  if (out.ok) { c.queue.shift(); if (out.jogo) c.queue.unshift(gameStop(c, out.jogo, { modo: index })); pump(c); }
  return out;
}
// Programa da cidade que se joga. placar: o que a tela mediu (jogos.js); sem ele, vai no sorteio.
export function playGame(c, placar = null) {
  const s = current(c, 'jogo');
  if (!s) return refuse(c, 'um programa da cidade');
  const out = runGame(c, s, placar);
  c.queue.shift(); pump(c);
  return out;
}

// ---------- jogo ----------

const dayNow = (c) => { const s = current(c, 'match', 'tryout', 'rua-jogo'); return s ? dayOf(c, fixtureById(c, s.f)) : null; };
// Partida no formato do contrato, para app.startMatch. null se não há o que jogar.
export function matchSpec(c) {
  const day = dayNow(c);
  return day && canPlay(c, day) ? buildSpec(c, day) : null;
}
export function applyMatch(c, report) {
  const day = dayNow(c);
  if (!day) return refuse(c, 'jogo');
  if ((report.context && report.context.fixture !== day.f.i) || (day.curto && !(report.segundos >= 0))) return { ok: false, message: 'Esse resultado é de outro jogo.' };
  return settle(c, day, day.curto ? rua.resultadoCurto(c, day, report) : settleReport(c, day, report));
}
// Resultado estatístico do jogo da vez, com lances. Aplica e devolve o mesmo que applyMatch.
// f: o número do jogo que se quer resolver; em dupla, o outro pode já ter resolvido este.
export function simulateMatch(c, f = null) {
  const day = dayNow(c);
  return day && (f == null || day.f.i === f) ? settle(c, day, day.curto ? rua.resultadoCurto(c, day) : runSim(c, day, true)) : refuse(c, 'jogo');
}

// Simulação ao vivo, em partes. live.S fica só na memória.
export function openLive(c) {
  const day = dayNow(c);
  if (!day || day.curto) return refuse(c, 'jogo');
  const live = { ok: true, day, S: simOf(c, day, true), shown: 0, done: false };
  if (c.mode === 'manager') live.S.sides[day.mine].auto = false;
  return live;
}
export function playLive(live, minute) {
  playTo(live.S, clamp(Math.round(minute), live.S.min, 90));
  const fresh = live.S.lances.slice(live.shown); live.shown = live.S.lances.length;
  return { ...liveView(live), fresh };
}
export function liveView(live) {
  const S = live.S, m = live.day.mine;
  const row = (at) => (x) => ({ id: x.id, name: x.p.name, number: x.p.num, pos: x.pos, slot: x.slot, x: at[x.slot].x, z: at[x.slot].z, ovr: x.p.ovr, energy: Math.round(x.e), goals: x.st.goals, yellow: x.st.yellow > 0, off: x.off });
  return { minute: S.min, score: S.score.slice(), pens: S.pens, mine: m, subs: S.sides[m].subs, tactics: { ...S.sides[m].tac }, on: S.sides.map((T) => T.on.map(row(slotsOf(T.form)))), bench: S.sides[m].bench.map((p) => ({ id: p.id, name: p.name, pos: p.pos, ovr: p.ovr, energy: Math.round(p.energy) })), over: S.min >= 90 };
}
export function subLive(live, outId, inId) { const e = subIn(live.S, live.day.mine, outId, inId); return e ? { ok: false, message: e } : { ok: true, ...liveView(live) }; }
export function tacticsLive(live, t) { retactic(live.S, live.day.mine, { ...live.S.sides[live.day.mine].tac, ...t }); return liveView(live); }
export function closeLive(c, live) {
  const day = dayNow(c);
  if (!day || live.done || day.f !== live.day.f) return refuse(c, 'jogo');
  live.done = true;
  return settle(c, live.day, reportOf(playTo(live.S, 90)));
}

function settle(c, day, rep) {
  if (day.rua) {
    const best = anota(c, day.f, rep), out = { ok: true, kind: day.f.k, report: rep, lances: rep.lances, best: best && { id: best.id, name: best.name, rating: best.rating }, fixture: fixtureView(c, day.f) }, eles = cada(c, (c) => ({ rua: rua.fechaJogo(c, day, rep) }));
    out.rua = eles[vez(c)].rua;
    if (eDupla(c)) { out.cada = eles; out.dupla = jogaramJuntos(mundo(c), day.f, rep, day.mine); }
    c.queue.shift(); pump(c);
    return out;
  }
  const M = mundo(c), f = day.f, k = f.k, pos0 = tablePos(c), goals0 = cada(c, (c) => (c.me ? matchObjectives(c, diaDe(day, c)) : [])), before = c.news.length ? c.news[0] : null;
  const world = record(M, f, rep), out = { ok: true, kind: k, report: rep, lances: rep.lances };
  const eles = c.mode === 'player' ? cada(c, (c) => ({ me: afterMatch(c, diaDe(day, c), rep, goals0[vez(c)]) })) : null; // o que o jogo fez com cada um
  if (eDupla(c)) { out.dupla = jogaramJuntos(M, f, rep, day.mine); out.cada = eles; }
  if (eles) out.me = eles[vez(c)].me;
  else { noteWeek(c, rep); out.board = boardAfter(c, f, rep, day.mine); }
  out.best = world.best || null;
  out.hurt = world.hurt.filter((h) => h.club === c.clubId);
  out.suspended = world.suspended.filter((s) => c.players[s.id].club === c.clubId).map((s) => ({ ...s, name: c.players[s.id].name }));
  headlineOf(M, f, rep, day.mine);
  M.queue.shift();
  if (k === 'TRY') {
    const fim = noClube(f) ? rua.fimDoTeste : finishTryout;
    cada(c, (c) => { const e = eles[vez(c)]; e.tryout = fim(c, rep.players[day.mine].find((q) => q.id === c.me.id), e.me.objectives); });
    out.tryout = eles[vez(c)].tryout;
    if (eDupla(c)) mesaDosDois(vistas(c)[eles[1].tryout.points > eles[0].tryout.points ? 1 : 0]); // a mesa é a de quem convenceu mais
    c.season.fx = c.season.fx.filter((x) => x !== f);
    poeFila(c, (c) => ('numero' in c.me.life.seen ? [] : [sceneStop(c, 'numero')]), { type: 'offers', reason: noClube(f) ? 'teste' : 'primeiro' });
    out.fixture = fixtureView(c, f);
    return out;
  }
  // Os outros jogos do dia saem agora, para a tela já mostrar a rodada e a tabela.
  if (c.queue[0] && c.queue[0].auto === 'others') { const s = c.queue.shift(); playOthers(c, c.week, s.d); }
  out.fixture = fixtureView(c, f);
  out.round = c.season.fx.filter((x) => x.w === f.w && x.d === f.d && x !== f && x.k === f.k).map((x) => fixtureView(c, x));
  out.table = pos0 ? { from: pos0, to: tablePos(c) } : null;
  out.news = before ? c.news.slice(0, c.news.indexOf(before)) : c.news.slice();
  pump(c);
  return out;
}
const tablePos = (c) => { if (!c.clubId) return 0; const t = standings(c, c.clubs[c.clubId].div).find((x) => x.id === c.clubId); return t && t.p ? t.pos : 0; };
function headlineOf(c, f, rep, i) {
  if (f.k === 'TRY') return;
  const [a, b] = [rep.score[i], rep.score[1 - i]], d = a - b, us = i === 0 ? f.h : f.a, v = { t: us, u: i === 0 ? f.a : f.h }, sc = `${Math.max(a, b)} a ${Math.min(a, b)}`, one = (l) => l[hash(c.seed, c.year, f.i, 'manchete') % l.length];
  const title = d >= 3 ? `Goleada: ${sc}` : d > 0 ? `Vitória por ${sc}` : d <= -3 ? `Noite dura: ${sc}` : d < 0 ? `Derrota por ${sc}` : rep.pens ? `Empate e pênaltis: ${sc}` : `Empate em ${sc}`;
  const text = d >= 3 ? ['{o t} {t:atropela|atropelam} {o u}.', '{o t} {t:passeia|passeiam}. {o u} {u:pediu|pediram} para acabar logo.'] : d > 0 ? ['{o t} {t:faz|fazem} o suficiente contra {o u}.', '{o t} {t:sofre, mas leva|sofrem, mas levam} a melhor sobre {o u}.', '{o u} {u:apertou|apertaram} no fim, e {o t} {t:segurou|seguraram}.']
    : d <= -3 ? ['{o t} {t:tomou|tomaram} um passeio {do u}.', 'Dia para {o t} esquecer. {o u} não {u:teve|tiveram} culpa.'] : d < 0 ? ['{o t} {t:cai|caem} diante {do u}.', '{o u} {u:foi melhor|foram melhores} onde importa: na área.', '{o t} {t:jogou|jogaram}, {o u} {u:ganhou|ganharam}.'] : ['{o t} e {o u} dividem os pontos e a frustração.', 'Ninguém saiu feliz: {o t} e {o u} ficam no empate.'];
  tell(c, 'jogo', title, `${phrase(one(rep.pens ? ['{o t} e {o u} levaram a decisão para a marca da cal.'] : text), v)}${f.k === 'FRI' ? ' Era amistoso.' : f.k === 'CUP' ? ' Jogo de copa.' : ''}`);
}

// ---------- terra batida (rua.js) ----------

// Marca (ou desmarca, com k nulo) um cartaz num turno: { t, foco }.
export const marcaNoMural = (c, k, o) => (current(c, 'mural') ? mudaPlano(c, rua.marcaTurno(c, k, o)) : refuse(c, 'o mural'));
export const sugereNoMural = (c) => (current(c, 'mural') ? mudaPlano(c, rua.sugereSemana(c)) : refuse(c, 'o mural'));
const mudaPlano = (c, out) => { if (out.ok) delete c.queue[0].quer; return out; }; // em dupla, plano novo pede acordo de novo
// Tira o plano da parede e joga a semana até a próxima parada.
export function tocaSemana(c) {
  const s = current(c, 'mural');
  if (!s) return refuse(c, 'o mural');
  if (!combina(c, s, 'toca')) return { ok: true, espera: true };
  rua.comecaSemana(c); pump(c);
  return { ok: true };
}
// Resolve de uma vez os jogos que faltam na semana. Para no resumo dela ou numa cena.
// Só o resultado, sem jogar: em dupla é outro acordo, para ninguém perder os jogos que queria jogar.
export function resolveSemana(c) {
  const s = current(c, 'mural', 'rua-jogo');
  if (s && !combina(c, s, 'resolve')) return { ok: true, espera: true };
  if (current(c, 'mural')) { rua.comecaSemana(c); pump(c); }
  while (current(c, 'rua-jogo')) simulateMatch(c);
  return { ok: true };
}
export function viraSemana(c) {
  const s = current(c, 'placar');
  if (!s) return refuse(c, 'o resumo da semana');
  if (!combina(c, s, 'vira')) return { ok: true, espera: true };
  rua.proximaSemana(c); pump(c);
  return { ok: true };
}
// Largar o mural e ir à peneira aberta.
export function largaMural(c) {
  const s = current(c, 'mural');
  if (!s) return refuse(c, 'o mural');
  if (!combina(c, s, 'larga')) return { ok: true, espera: true };
  rua.vaiAPeneira(c); pump(c);
  return { ok: true };
}
// Recusar tudo que está na mesa e voltar para o bairro, enquanto há semana.
export function esperaProposta(c) {
  const s = current(c, 'offers');
  if (!s || !rua.podeEsperar(c, s.reason)) return refuse(c, 'proposta que pode esperar');
  if (!combina(c, s, 'espera')) { cada(c, desassina); return { ok: true, espera: true }; }
  rua.espera(c); pump(c);
  return { ok: true, message: 'Você agradeceu e pediu um tempo. O mural continua lá.' };
}

// ---------- propostas e convites ----------

// Pacote: só vale com as duas assinaturas. A primeira fica guardada na proposta (sim); quem
// tinha escolhido outra coisa volta a escolher.
function assinaJuntos(c, s, o) {
  const M = mundo(c), par = parDe(c, o), first0 = !mine(c).club;
  if (!par) return { ok: false, message: 'Essa proposta não existe mais.' };
  if (o.kind === 'compra' && !windowOf(c.week)) return { ok: false, message: 'A janela fechou. Esse negócio só na próxima.' };
  desassina(c); o.sim = true;
  if (!par.sim) {
    desassina(outro(c)); if (s) delete s.quer;
    return { ok: true, espera: true, message: `Assinado. Falta ${mine(outro(c)).name}: o clube só leva os dois.` };
  }
  const outs = vistas(c).map((v) => { const p = mine(v), w0 = p.wage, out = acceptOffer(v, (v === c ? o : par).id); if (p.wage > w0) v.me.count.deals++; return out; });
  if (first0) setRoles(M, c.clubId);
  if (s) {
    M.queue.shift();
    if (s.type === 'offers' && s.reason !== 'livre') {
      cada(c, (c) => { if (c.me.rua) rua.largaRua(c); });
      M.week = 1; cada(c, (c) => startSeasonMe(c)); openWeek(M); naFrente(M, (c) => [sceneStop(c, 'pensao')]);
    }
    pump(c);
  }
  return { ...outs[vez(c)], cada: outs };
}
export function signOffer(c, id) {
  const o = c.me.offers.find((x) => x.id === id), daVez = current(c, 'offers', 'offer');
  if (eVista(c) && o && (o.kind !== 'renovacao' || (daVez && !daVez.so))) return assinaJuntos(c, daVez, o);
  const s = current(c, 'offers'), p = mine(c), w0 = p.wage, first0 = !p.club;
  const out = acceptOffer(c, id);
  if (!out.ok) return out;
  if (p.wage > w0) c.me.count.deals++;
  if (s) {
    c.queue.shift();
    if (s.reason !== 'livre') { if (c.me.rua) rua.largaRua(c); c.week = 1; c.clubId = p.club; startSeasonMe(c); openWeek(c); first(c, sceneStop(c, 'pensao')); }
    pump(c);
  } else if (current(c, 'offer') && !c.me.offers.length) { c.queue.shift(); pump(c); }
  if (first0) setRoles(c, p.club);
  return out;
}
export function declineOffer(c, id) {
  const s = current(c, 'offers'), o = c.me.offers.find((x) => x.id === id), par = eVista(c) && o ? parDe(c, o) : null;
  if (par && s) return { ok: false, message: 'A mesa é dos dois: assinem a que servir e deixem as outras aí.' };
  if (par && o.kind !== 'renovacao') {
    // O clube queria os dois: sem um, a proposta some para o outro também.
    const ele = outro(c), out = refuseOffer(c, id), na = current(c, 'offer');
    ele.me.offers = ele.me.offers.filter((x) => x !== par);
    tell(ele, 'voce', `${mine(c).name} não quis`, `A proposta era para a dupla ir ${toThe(o.club)}. Sem um, o clube guardou a pasta.`);
    if (na && !c.me.offers.concat(ele.me.offers).some((x) => na.ids.includes(x.id))) { c.queue.shift(); pump(c); }
    return out;
  }
  if (s && c.me.offers.length <= 1) return { ok: false, message: rua.podeEsperar(c, s.reason) ? 'É a única proposta na mesa. Se não é esta, espere no bairro.' : 'É a única proposta na mesa. Sem clube não tem carreira.' };
  return refuseOffer(c, id);
}
export function takeJob(c, id) {
  const s = current(c, 'jobs');
  if (!s) return refuse(c, 'convite');
  if (!c.boss.jobs.includes(id)) return { ok: false, message: 'Esse convite não existe.' };
  const from = c.clubId;
  if (!s.must) { c.boss.past.push({ year: c.year, club: from, clubName: c.clubs[from].name, div: c.clubs[from].div, pos: tablePos(c), fired: false, titles: [] }); }
  leaveClub(c); takeClub(c, id);
  tell(c, 'clube', `${c.boss.name} assume ${the(id)}`, `Contrato assinado. O treino de amanhã já é dele.`);
  c.queue.shift(); pump(c);
  return { ok: true, message: `Você é o novo técnico ${ofThe(id)}.` };
}

// ---------- fim de temporada ----------

function closeSeason(c) {
  const S = c.season, r = rngOf(c), tables = { D1: standings(c, 1), D2: standings(c, 2) }, aw = seasonAwards(c);
  S.champs.D1 = tables.D1[0].id; S.champs.D2 = tables.D2[0].id;
  c.clubs[S.champs.D1].titles.D1++; c.clubs[S.champs.D2].titles.D2++;
  for (const div of [1, 2]) for (const t of tables[`D${div}`]) { const k = c.clubs[t.id]; k.lastPos = t.pos; k.nextDiv = div === 1 ? (t.pos >= 9 ? 2 : 1) : t.pos <= 2 ? 1 : 2; book(c, t.id, 'premios', leaguePrize(div, t.pos)); }
  const up = tables.D2.slice(0, 2).map((t) => t.id), down = tables.D1.slice(8).map((t) => t.id);
  const name = (id) => ({ id, name: c.clubs[id].name });
  const sum = {
    year: c.year, champs: { D1: name(S.champs.D1), D2: name(S.champs.D2), CUP: name(S.champs.CUP), CUP2: name(S.champs.CUP2) }, up: up.map(name), down: down.map(name), awards: aw,
    tables: { D1: tables.D1.map((t) => ({ ...t })), D2: tables.D2.map((t) => ({ ...t })) }, me: null, boss: null,
  };
  tell(c, 'premio', `${c.clubs[S.champs.D1].name}: campeão da ${DIV_NAME[1]}`, `Fechou com ${tables.D1[0].pts} pontos. ${up.map((id) => c.clubs[id].name).join(' e ')} sobem; ${down.map((id) => c.clubs[id].name).join(' e ')} caem.`);
  const club = c.clubs[c.clubId], titles = ['D1', 'D2', 'CUP'].filter((k) => S.champs[k] === c.clubId);
  const honours = titles.map((k) => ({ year: c.year, id: k, label: COMPS[k].trophy, club: club.name }));
  if (c.mode === 'player') cada(c, (c) => {
    const me = c.me, p = mine(c), got = awardsOf(aw, club.div, p.id), goals = closeSeasonGoals(c);
    const played = p.lg[0] + p.cp[0] > 0;
    if (played) me.titles.push(...honours);
    me.awards.push(...got.map((id) => ({ year: c.year, id, label: AWARD_LABEL[id], div: club.div })));
    const cash = got.reduce((s, id) => s + p.wage * ({ best: 3, scorer: 2, rookie: 1.5, team: 1, keeper: 1 }[id] || 0), 0);
    lanca(c, 'Prêmios da temporada', cash); me.fans = clamp(me.fans + got.length * 3 + (played ? titles.length * 5 : 0), 0, 100);
    // Ano muito bom ainda jovem empurra o teto para cima.
    const line = pastLine(c, played ? titles : [], got);
    if (line.apps >= 14 && line.avg >= 7.2 && line.age <= 23) p.pot = Math.min(95, p.pot + 1);
    me.past.push(line);
    sum.me = { line, goals: goals.list, goalsPay: goals.pay, awards: got.map((id) => ({ id, label: AWARD_LABEL[id] })), awardsPay: Math.round(cash), titles: played ? honours : [], evolution: [me.curve.filter((x) => x[0] === c.year).map((x) => x[2])[0] ?? p.ovr, p.ovr], text: yearText(line, got, played ? titles : [], goals.list.every((g) => g.done)) };
    if (eVista(c)) { (sum.cada ||= []).push(sum.me); sum.me = null; } // em dupla, a parte de cada um fica separada
    if (got.length) tell(c, 'premio', `${p.name}: ${AWARD_LABEL[got[0]].toLowerCase()}`, `Prêmio da temporada ${c.year}.`);
  }); else {
    const B = c.boss, g = closeBoardGoals(c), t = tables[`D${club.div}`].find((x) => x.id === c.clubId);
    B.titles.push(...honours); B.rep = round(clamp(B.rep + titles.length * 4 + (up.includes(c.clubId) ? 3 : 0), 5, 99), 1);
    B.past.push({ year: c.year, club: c.clubId, clubName: club.name, div: club.div, pos: t.pos, fired: g.fired, titles });
    sum.boss = { pos: t.pos, goals: g.list, board: Math.round(B.board), fired: g.fired, titles: honours, ledger: { ...club.led }, moved: up.includes(c.clubId) ? 'acesso' : down.includes(c.clubId) ? 'queda' : null, expiring: squadOf(c, c.clubId).filter((p) => p.until <= c.year && !p.loan).map((p) => ({ id: p.id, name: p.name, ovr: p.ovr })) };
  }
  S.summary = sum;
  if (eDupla(c)) { fimDoAnoDosDois(c, r); return; }
  c.queue.push({ type: 'season' });
  if (c.mode === 'player') {
    c.queue.push({ auto: 'story', em: 'ano' });
    const p = mine(c), age = ageOf(p, c.year) + 1, forced = age >= 41 || (age >= 37 && p.ovr < 58);
    if (age >= 34 || forced) c.queue.push({ type: 'retire', forced });
    if (!p.loan && p.until <= c.year) freeAgent(c, r);
  } else if (sum.boss.fired) { c.boss.rep = round(clamp(c.boss.rep - 4, 5, 99), 1); jobOffers(c, r, true); c.queue.push({ type: 'fired', club: c.clubId, week: c.week }, { type: 'jobs', must: true }); }
  else if (c.boss.rep > club.rep - 4 && chance(r, 0.6) && jobOffers(c, r, false).length) c.queue.push({ type: 'jobs', must: false });
  c.queue.push({ auto: 'turn' });
}
function yearText(l, got, titles, all) {
  if (titles.length && got.includes('best')) return 'Ano para emoldurar: taça no armário e o melhor do campeonato na camisa.';
  if (titles.length) return 'Ano de taça. O resto é detalhe.';
  if (got.includes('best')) return 'O melhor do campeonato. Só faltou a taça.';
  if (l.apps < 8) return 'Ano de banco e paciência. O próximo precisa de minutos.';
  if (l.avg >= 7) return 'Temporada forte. Tem gente grande olhando.';
  if (l.avg >= 6.5) return 'Ano regular, com cara de quem pode mais.';
  return all ? 'Sem brilho nas notas, mas com a lista de objetivos toda riscada.' : 'Temporada difícil. Férias curtas e trabalho dobrado.';
}
// Resumo e aposentadoria são de cada um. O clube atual sempre renova com quem é da dupla; com os
// dois contratos no fim, outros clubes chamam os dois. Com um só, é renovar e pronto.
function fimDoAnoDosDois(c, r) {
  const V = vistas(c), livres = V.filter((v) => mine(v).until <= c.year), cur = c.clubs[c.clubId];
  for (const v of livres) v.me.offers = [makeOffer(v, rngOf(v), cur.id, 'renovacao', { sweet: 0.92 + v.me.trust / 500 })];
  c.queue.push({ cada: V.map((v) => {
    const p = mine(v), age = ageOf(p, c.year) + 1, forced = age >= 41 || (age >= 37 && p.ovr < 58);
    return [{ type: 'season' }, { auto: 'story', em: 'ano' }, ...(age >= 34 || forced ? [{ type: 'retire', forced }] : []), ...(livres.length === 1 && livres[0] === v ? [{ type: 'offers', reason: 'livre', so: true }] : [])];
  }) });
  if (livres.length === 2) {
    const quer = V.map((v) => { const p = mine(v); return p.ovr + (ageOf(p, c.year) <= 22 ? (p.pot - p.ovr) * 0.2 : 0); }), usados = [cur.id];
    while (usados.length < 4) {
      const k = weighted(r, Object.values(c.clubs).filter((q) => !usados.includes(q.id)), (q) => { const lvl = squadOf(c, q.id).reduce((s, x) => s + x.ovr, 0) / q.squad.length; return quer.reduce((s, w) => s * (Math.exp(-sq((lvl + 4 - w) / 8)) + 0.05), 1); });
      usados.push(k.id);
      for (const v of V) v.me.offers.push(makeOffer(v, rngOf(v), k.id, 'livre'));
    }
    c.queue.push({ type: 'offers', reason: 'livre' });
  }
  c.queue.push({ auto: 'turn' });
}
// Contrato acabou: o clube atual (se quiser) e até três interessados.
function freeAgent(c, r) {
  const p = mine(c), me = c.me, cur = c.clubs[p.club], out = [];
  me.offers = [];
  if (me.trust >= 32 && me.wantOut !== 'transferencia') out.push(makeOffer(c, r, cur.id, 'renovacao', { sweet: 0.92 + me.trust / 500 }));
  const want = p.ovr + (ageOf(p, c.year) <= 22 ? (p.pot - p.ovr) * 0.2 : 0);
  const list = Object.values(c.clubs).filter((k) => k.id !== cur.id);
  while (out.length < 4) {
    const k = weighted(r, list.filter((q) => !out.some((o) => o.club === q.id)), (q) => { const lvl = squadOf(c, q.id).reduce((s, x) => s + x.ovr, 0) / q.squad.length; return Math.exp(-sq((lvl + 4 - want) / 6)) + 0.01; });
    out.push(makeOffer(c, r, k.id, 'livre'));
  }
  me.offers = out;
  c.queue.push({ type: 'offers', reason: 'livre' });
}
// Pendura as chuteiras (yes) ou joga mais um ano.
export function answerRetire(c, yes) {
  const s = current(c, 'retire');
  if (!s) return refuse(c, 'a decisão de parar');
  if (yes || s.forced) { c.queue = [sceneStop(c, 'chave'), { auto: 'end' }]; return { ok: true, over: true }; }
  c.queue.shift(); pump(c);
  return { ok: true, over: false };
}
// Balanço da carreira inteira do personagem.
export function retrospect(c) {
  const p = mine(c), me = c.me, past = me.past, tot = past.reduce((s, l) => ({ apps: s.apps + l.apps, goals: s.goals + l.goals, assists: s.assists + l.assists }), { apps: 0, goals: 0, assists: 0 });
  const clubs = {};
  for (const l of past) { const k = (clubs[l.club] ||= { id: l.club, name: l.clubName, from: l.year, to: l.year, apps: 0, goals: 0, assists: 0 }); k.to = l.year; k.apps += l.apps; k.goals += l.goals; k.assists += l.assists; }
  const best = past.slice().sort((a, b) => b.avg * Math.min(1, b.apps / 12) - a.avg * Math.min(1, a.apps / 12))[0] || null, peak = past.reduce((m, l) => Math.max(m, l.ovr), p.ovr);
  const n = me.titles.length, homes = Object.values(clubs).sort((a, b) => b.apps - a.apps);
  const text = [
    `${p.name} parou aos ${ageOf(p, c.year)} anos, depois de ${tot.apps} jogos e ${tot.goals} gols.`,
    homes[0] ? `Foi ${homes[0].apps >= 120 ? 'ídolo' : 'lembrado'} ${homes[0].apps >= 120 ? ofThe(homes[0].id) : `na torcida ${ofThe(homes[0].id)}`}, com ${homes[0].apps} partidas.` : '',
    n ? `Levantou ${n} ${n === 1 ? 'taça' : 'taças'}.` : 'Nunca levantou uma taça, e a torcida gosta dele assim mesmo.',
    me.caps[0] ? `Vestiu a camisa de Pindorama ${me.caps[0]} ${me.caps[0] === 1 ? 'vez' : 'vezes'}.` : 'A seleção ficou devendo uma ligação.',
    best && best.apps ? `O grande ano foi ${best.year}: média ${dec(best.avg, 2)} ${best.goals ? `e ${best.goals} gols` : ''}.`.replace(/ \./, '.') : '',
  ].filter(Boolean).join(' ');
  return { year: c.year, name: p.name, age: ageOf(p, c.year), pos: p.pos, totals: tot, clubs: homes, titles: me.titles.slice(), awards: me.awards.slice(), assets: me.assets.map((id) => ASSETS[id].label), life: lifeRecap(c), caps: { apps: me.caps[0], goals: me.caps[1] }, best, peak, cash: me.cash, text, past: past.slice() };
}
// Depois de parar: o mesmo mundo, agora no banco de reservas.
export function becomeManager(c, clubId = null) {
  if (eVista(c)) return { ok: false, message: 'O banco de reservas é para um só. Antes, separe a carreira.' };
  if (!c.over || c.mode !== 'player') return { ok: false, message: 'Só depois de pendurar as chuteiras.' };
  const r = rngOf(c), p = mine(c), k = c.clubs[p.club];
  const legend = c.over, name = p.name, look = p.look;
  if (p.loan) { endLoans(c); }
  c.mode = 'manager';
  createBoss(c, r, { nick: name, look: { ...look, outfit: 'agasalho' } });
  c.boss.rep = clamp(44 + legend.titles.length * 2 + legend.awards.length, 44, 66); c.boss.legend = { name: legend.name, totals: legend.totals, titles: legend.titles.length };
  c.over = null; c.me = null;
  delete c.players[p.id]; if (k) k.squad = k.squad.filter((id) => id !== p.id);
  c.clubId = clubId && c.clubs[clubId] ? clubId : k.id;
  jobOffers(c, r, true);
  c.queue = [{ type: 'jobs', must: true }, { auto: 'turn' }];
  return { ok: true };
}

function turnYear(c) {
  const r = rngOf(c), S = c.season, sum = S.summary, short = (a) => a && { id: a.id, name: a.name, club: a.club, value: a.value };
  // Arquivo do ano: só o que o histórico mostra.
  c.history.push({
    year: c.year, D1: sum.tables.D1.map((t) => [t.id, t.pts]), D2: sum.tables.D2.map((t) => [t.id, t.pts]), cup: [S.champs.CUP, S.champs.CUP2],
    awards: Object.fromEntries(['D1', 'D2'].map((k) => [k, { scorer: short(sum.awards[k].scorer), best: short(sum.awards[k].best), rookie: short(sum.awards[k].rookie) }])),
  });
  endLoans(c);
  if (c.mode === 'player') c.clubId = mine(cada(c, (c) => c)[0]).club;
  yearEndMoney(c);
  const left = expire(c, r, new Set(gente(c).map((me) => me.id)));
  if (c.mode === 'manager') { const l = left.filter((x) => x.from === c.clubId); if (l.length) tell(c, 'clube', 'Fim de contrato', `Deixaram o clube: ${l.map((x) => x.name).join(', ')}.`); }
  // Reputação segue a campanha: o topo atrai, a queda cobra.
  for (const div of [1, 2]) for (const t of sum.tables[`D${div}`]) {
    const k = c.clubs[t.id], goal = div === 1 ? [90, 85, 81, 78, 76, 74, 72, 70, 66, 64][t.pos - 1] : [70, 68, 65, 63, 61, 60, 58, 57, 55, 53][t.pos - 1];
    k.rep = Math.round(clamp(k.rep + clamp((goal - k.rep) * 0.16, -4, 4) + (S.champs.CUP === t.id ? 2 : 0), 45, 95));
    k.div = k.nextDiv; delete k.nextDiv; k.led = {}; k.fans = clamp(55 + (k.fans - 55) * 0.5, 20, 85);
  }
  c.year++; c.week = 1;
  for (const p of Object.values(c.players)) Object.assign(p, { lg: emptyStat(), cp: emptyStat(), energy: 100, yel: 0, ban: 0, form: round(6.5 + (p.form - 6.5) * 0.3, 2), morale: round(62 + (p.morale - 62) * 0.5, 1), inj: p.inj && p.inj.weeks > 20 ? { ...p.inj, weeks: p.inj.weeks - 20 } : null, listed: null });
  const gone = retireAll(c, r).filter((x) => x.stop && x.apps >= 60);
  if (gone.length) { const g = gone.sort((a, b) => b.apps - a.apps)[0]; tell(c, 'geral', `${g.name} se aposenta`, `Pendura as chuteiras aos ${g.age}, com ${g.apps} jogos na carreira.`); }
  intake(c, r);
  makeFree(c, r, 24);
  const own = c.mode === 'manager' ? c.clubId : null;
  for (const id of Object.keys(c.clubs)) { fill(c, r, id, id === own ? MIN_SQUAD : 22); if (id !== own) trim(c, r, id, 26); setRoles(c, id); }
  setCaps(c);
  if (c.mode === 'player') cada(c, (c) => retouchRole(c));
  buildSeason(c, r);
  c.wk = {};
  if (c.mode === 'player') cada(c, (c) => { c.me.wantOut = c.me.wantOut === 'emprestimo' ? null : c.me.wantOut; c.me.offers = []; c.me.said = []; startSeasonMe(c); c.me.curve.push([c.year, 0, mine(c).ovr]); });
  else { const B = c.boss; academyYear(c, r); B.goals = boardGoals(c, c.clubId); B.board = round(clamp(52 + (B.board - 52) * 0.6, 30, 88), 1); B.warned = 0; B.signed = []; B.deals = {}; B.bids = []; B.focus = Object.fromEntries(Object.entries(B.focus).filter(([id]) => c.players[id] && c.players[id].club === c.clubId)); }
  tell(c, 'geral', `Começa a temporada ${c.year}`, c.mode === 'manager' ? `Meta principal: ${c.boss.goals[0].text.toLowerCase()}.` : eDupla(c) ? `${nomes(c).join(' e ')} no mesmo vestiário, por mais um ano.` : `${seasonGoalViews(c)[0].label}. É o primeiro objetivo do ano.`);
  openWeek(c);
}
// O papel prometido vale para o contrato; um ano muito acima dele sobe um degrau.
function retouchRole(c) {
  const p = mine(c), l = c.me.past[c.me.past.length - 1], up = { reserva: 'rodizio', promessa: 'rodizio', rodizio: 'titular', titular: 'estrela' };
  if (l && l.club === p.club && l.apps >= 14 && c.me.trust >= 68 && up[p.role]) { p.role = up[p.role]; tell(c, 'voce', 'Papel novo no elenco', `${c.clubs[p.club].coach.name} conta com você em outro patamar neste ano.`); }
}

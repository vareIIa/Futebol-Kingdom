// Dia de jogo: quem vai a campo, a partida no formato do contrato, a simulação e o
// registro do resultado no mundo (tabela, estatística, fôlego, cartão, lesão, renda).
import { matchKits, teamById } from '../data/teams.js';
import { COMPS, CUP_STAGES, dateOf, drawCup, fixturesOf, winnerOf } from './calendar.js';
import { slotsOf, POS } from './positions.js';
import { rngOf, rngFrom, hash, clamp, round, chance, int } from './rng.js';
import { openSim, playTo, absorb, reportOf } from './matchsim.js';
import { lineupFor, pickEleven, pickBench, available, STYLES } from './lineup.js';
import { matchPlayer, makePlayer, STAT } from './players.js';
import { injure } from './growth.js';
import { captainSlot } from './squads.js';
import { guestById } from './nations.js';
import { rollForeign } from './names.js';
import { book, gateOf, cupPrize } from './finance.js';
import { CARTAZES, FASES } from '../data/bairro.js';
import { CURTO } from './quadra.js';
import { cada, eDupla, gente, meDe, nomes, quem } from './duo.js';

export const isClub = (c, id) => !!c.clubs[id];
export const infoOf = (id) => teamById(id) || guestById(id);
export const competitive = (f) => f.k === 'D1' || f.k === 'D2' || f.k === 'CUP';
export const derbyOf = (f) => { const T = teamById(f.h); return T && T.rival === f.a ? T.derby : null; };
// Quem é gente nesta carreira: a vista (a própria carreira, se é de um) e a ficha de cada um.
const pessoas = (c) => (c.mode === 'player' ? cada(c, (v) => ({ c: v, me: v.players[v.me.id] })) : []);

// ---------- ficha do jogo para as telas ----------

// Meio de semana é sempre à noite; domingo tem três horários.
function clockOf(c, f) {
  const { time, kick } = COMPS[f.k];
  if (kick) return { time, kick };
  if (f.d === 2) return { time: 'night', kick: '21h30' };
  if (f.h === 'poente') return { time: 'dusk', kick: '17h' };
  if (f.h === 'lua') return { time: 'night', kick: '20h' };
  return [{ time: 'day', kick: '16h' }, { time: 'day', kick: '16h' }, { time: 'dusk', kick: '18h30' }, { time: 'night', kick: '20h' }][hash(c.seed, c.year, f.i, 'hora') % 4];
}
// Teste no clube do olheiro (rua.js): o adversário é o time B dele.
export const noClube = (f) => f.k === 'TRY' && f.a.startsWith('base:');
export function venueOf(c, f) {
  if (COMPS[f.k].venue) return noClube(f) ? 'Campo da base' : COMPS[f.k].venue;
  if (f.k === 'NAT') return 'Estádio Nacional de Pindorama';
  if (!f.n) return teamById(f.h).stadium.name;
  // Final em campo neutro: o maior estádio que não é de nenhum dos dois.
  return Object.keys(c.clubs).map((id) => teamById(id)).filter((t) => t.id !== f.h && t.id !== f.a).sort((a, b) => b.stadium.capacity - a.stadium.capacity)[0].stadium.name;
}
const ETAPA = { FUT: CARTAZES.futsal.etapa, VAR: CARTAZES.varzea.etapa, PEL: CARTAZES.pelada.etapa };
export const stageLabel = (f) => (f.k === 'CUP' ? CUP_STAGES[f.rd] : f.k === 'D1' || f.k === 'D2' ? `${f.rd}ª rodada` : f.k === 'FRI' ? 'Amistoso' : f.k === 'NAT' ? 'Data da seleção' : f.k === 'CBR' ? FASES[f.rd].nome : f.k === 'TRY' ? (noClube(f) ? 'Teste no clube' : 'Partida de teste') : ETAPA[f.k]);
export function fixtureView(c, f) {
  const side = (id) => ({ id, name: infoOf(id).name, short: infoOf(id).short });
  const mine = c.clubId === f.h ? 0 : c.clubId === f.a ? 1 : isClub(c, f.h) ? null : 0; // sem clube em campo, o jogo é do usuário
  const who = (id) => (c.players[id] ? c.players[id].name : (f.nm && f.nm[id]) || '');
  return {
    id: f.i, comp: { id: f.k, name: COMPS[f.k].name, short: COMPS[f.k].short }, round: f.rd, stage: stageLabel(f), week: f.w, date: dateOf(c.year, f.w, f.d), ...clockOf(c, f),
    home: side(f.h), away: side(f.a), neutral: !!f.n, venue: venueOf(c, f), derby: derbyOf(f), mine, played: !!f.s, score: f.s ? f.s.slice() : null, pens: f.pk || null, people: f.pub || 0,
    goals: f.g.map(([min, team, id, as, own, vale]) => ({ min, team, id, name: who(id), assist: as ? who(as) : null, own: !!own, vale: vale || 1 })), // vale: 2 no gol de bola quente
  };
}

// ---------- quem vai a campo ----------

// A confiança do técnico pesa na escalação do personagem do usuário; a promessa do
// contrato também, enquanto a confiança não cai demais.
export const ROLES = {
  estrela: { label: 'Estrela do time', bias: 4.5, share: 0.85, desc: 'O time joga para você. Se render pouco, a cobrança vem na mesma altura.' },
  titular: { label: 'Titular', bias: 2.5, share: 0.7, desc: 'Começa jogando quando está bem.' },
  rodizio: { label: 'Rodízio', bias: 0.5, share: 0.45, desc: 'Entra e sai do time conforme a semana.' },
  promessa: { label: 'Promessa', bias: 0, share: 0.25, desc: 'Treina com os grandes e ganha minutos aos poucos.' },
  reserva: { label: 'Reserva', bias: -1.5, share: 0.12, desc: 'Espera a vez no banco.' },
};
// me.wait conta os jogos seguidos sem começar: no rodízio, a vez chega. me.chance é o
// pedido de oportunidade aceito pelo técnico.
export const trustBias = (c, p) => clamp((c.me.trust - 50) * 0.085, -4.5, 4.5) + ROLES[p.role].bias * clamp(c.me.trust / 45, 0, 1)
  + (c.me.trust < 25 ? 0 : Math.min(6, c.me.wait * { rodizio: 1.7, promessa: 0.9, titular: 2 }[p.role] || 0)) + (c.me.chance ? 9 : 0);
// Dois meses de maca no começo da carreira não têm graça: até doze jogos, só lesão curta.
export const hurtCap = (c, p) => { const me = meDe(c, p.id); return me && me.count.games < 12 ? 2 : 0; };

function natPool(c) { return (c.season.nat ? c.season.nat.ids : []).map((id) => c.players[id]).filter((p) => p && available(p)); }
// Elenco de quem não é clube: sorteado da semente do jogo, sempre igual.
function guestSquad(c, id, f, formation, level, spread, ages) {
  const r = rngFrom(hash(c.seed, c.year, f.i, id)), out = [], taken = new Set();
  const poss = [...slotsOf(formation).map((s) => s.pos), 'GOL', 'ZAG', 'LD', 'VOL', 'MEI', 'PE', 'ATA'];
  poss.forEach((pos, i) => {
    const p = makePlayer(r, { id: `${id}${i}`, year: c.year, pos, ovr: level + (r() - 0.5) * spread - (i > 10 ? 3 : 0), age: int(r, ...ages), taken, talent: 0.4 });
    if (f.k === 'NAT') { p.name = rollForeign(r); p.first = ''; p.last = p.name; p.nick = null; }
    p.num = i + 1; out.push(p);
  });
  return out;
}

// Quem é da dupla entra junto: vale o melhor dos dois casos. escala(empurra) devolve { slots, bench }
// com esses jogadores empurrados para dentro. Machucado e suspenso ficam de fora da regra.
const EMPURRAO = 60;
function juntos(L, eles, escala) {
  const ids = eles.filter(({ me }) => available(me)).map(({ me }) => me.id);
  if (ids.length < 2) return L;
  const falta = ids.filter((id) => !L.slots.includes(id));
  if (falta.length === 1) return { ...escala(ids), puxa: falta };
  const fora = ids.filter((id) => !L.bench.includes(id));
  if (falta.length === 2 && fora.length === 1) noBanco(L.bench, fora[0], ids);
  return L;
}
// A última vaga do banco, sem tirar dele quem não pode sair.
function noBanco(bench, id, ficam = []) {
  let k = Math.min(6, bench.length);
  while (k > 0 && ficam.includes(bench[k])) k--;
  bench.splice(k, 1, id);
}

// Um lado do jogo, pronto para a simulação.
export function sideOf(c, f, i) {
  const id = i === 0 ? f.h : f.a, T = infoOf(id), eles = pessoas(c);
  if (isClub(c, id)) {
    // Primeiras fases da copa são hora de rodar o elenco.
    const meus = eles.filter(({ me }) => me.club === id), peso = (mais = []) => (meus.length ? Object.fromEntries(meus.map(({ c, me }) => [me.id, trustBias(c, me) + (f.k === 'CUP' && f.rd <= 2 ? 2.5 : 0) + (mais.includes(me.id) ? EMPURRAO : 0)])) : null);
    const escala = (mais) => lineupFor(c, id, { friendly: f.k === 'FRI', bias: peso(mais) }), L0 = escala();
    // Fora do grupo, só quem perdeu a confiança do técnico.
    for (const { c, me } of meus) if (available(me) && c.me.trust >= 25 && !L0.slots.includes(me.id) && !L0.bench.includes(me.id)) noBanco(L0.bench, me.id, meus.map((q) => q.me.id));
    const L = juntos(L0, meus, escala);
    const get = (q) => c.players[q];
    // hold: quem tem a confiança do técnico não é sempre o primeiro a sair.
    return { id, tactics: L.tactics, formation: L.formation, slots: L.slots.map(get), bench: L.bench.map(get), captain: L.captain, hold: meus.filter((q) => q.c.me.trust >= 45).map((q) => q.me.id), puxa: L.puxa };
  }
  const tactics = { ...STYLES.equilibrado.tactics };
  if (id === 'sel') {
    const pool = natPool(c), escala = (mais = []) => { const eleven = pickEleven(pool, T.formation, { bias: eles.length ? Object.fromEntries(eles.map(({ me }) => [me.id, mais.includes(me.id) ? EMPURRAO : 1.5])) : null }), nome = (p) => p && p.id; return { slots: eleven.map(nome), bench: pickBench(pool, eleven).map(nome) }; };
    const L = juntos(escala(), eles.filter(({ me }) => pool.includes(me)), escala), get = (q) => q && c.players[q];
    return { id, tactics, formation: T.formation, slots: L.slots.map(get), bench: L.bench.map(get), captain: null, puxa: L.puxa };
  }
  const level = T.level || 57, tryout = f.k === 'TRY';
  let squad = guestSquad(c, id, f, T.formation, level, tryout ? 9 : 6, tryout ? [16, 18] : [20, 33]);
  if (tryout && id === 'coletes') for (const { me } of eles) {
    const k = slotsOf(T.formation).findIndex((s, n) => s.pos === me.pos && !gente(c).some((g) => squad[n].id === g.id)), at = k >= 0 ? k : nearestSlot(T.formation, me, (n) => gente(c).some((g) => squad[n].id === g.id));
    squad[at] = me;
  }
  return { id, tactics, formation: T.formation, slots: squad.slice(0, 11), bench: squad.slice(11), captain: null };
}
// Vaga que mais combina com quem não tem a posição exata na formação. tem(i): essa já é do outro da dupla.
export function nearestSlot(formation, p, tem = () => false) {
  const s = slotsOf(formation);
  let best = 1, v = -1;
  s.forEach((x, i) => { if (tem(i)) return; const k = x.pos === 'GOL' ? 0 : x.pos === p.pos ? 1 : POS[p.pos].near[x.pos] || 0.5; if (k > v) { v = k; best = i; } });
  return best;
}

// O jogo do usuário hoje: os dois lados, o papel do personagem e, no banco, o
// minuto em que ele entra. Não sorteia nada do estado: pode chamar à vontade.
// Em dupla, role é o papel de quem pergunta e roles, os dois.
export function matchday(c, f) {
  const sides = [sideOf(c, f, 0), sideOf(c, f, 1)], eles = pessoas(c);
  const mine = eles.length ? (eles.some(({ me }) => sides[0].slots.includes(me) || sides[0].bench.includes(me) || sides[0].id === me.club) || (eDupla(c) && f.k === 'NAT') ? 0 : 1) : c.clubId === f.h ? 0 : 1;
  const day = { f, sides, mine, role: null };
  if (!eles.length) return day;
  const S = sides[mine], roles = eles.map(({ c, me }) => papelDe(c, day, S, me));
  if (eDupla(c)) {
    // Do banco, os dois entram no mesmo minuto: o do que entraria primeiro.
    const banco = roles.filter((q) => q.status === 'banco'), hora = banco.filter((q) => q.minute != null).map((q) => q.minute);
    if (hora.length) for (const q of banco) q.minute = Math.min(...hora);
    day.roles = roles;
  }
  S.enter = eles.map(({ me }, k) => ({ id: me.id, min: roles[k].minute })).filter((e, k) => roles[k].status === 'banco' && e.min != null);
  for (const [k, { c, me }] of eles.entries()) roles[k].why = porQue(c, f, S, me, roles[k]);
  day.role = roles[Math.max(0, quem(c))];
  return day;
}
// O dia como cada um o vê: na carreira de um, o próprio.
export const diaDe = (day, v) => (day.roles ? { ...day, role: day.roles[quem(v)] } : day);
// O minuto em que a partida começa para quem joga: o primeiro dos dois que entra.
export const desde = (day) => { const m = (day.roles || [day.role]).filter((q) => q && q.minute != null).map((q) => q.minute); return m.length ? Math.min(...m) : 0; };
function papelDe(c, day, S, me) {
  const f = day.f, slot = S.slots.indexOf(me);
  if (slot >= 0) return { status: 'titular', slot, minute: 0 };
  if (S.bench.includes(me)) {
    const k = (hash(c.seed, c.year, f.i, 'entra') % 1000) / 1000, k2 = (hash(c.seed, c.year, f.i, 'minuto') % 1000) / 1000;
    const odds = f.k === 'FRI' ? 0.97 : clamp(0.56 + (c.me.trust - 40) / 95 + (me.role === 'promessa' ? 0.1 : 0) + (me.energy - 80) / 200, 0.12, 0.96);
    const late = clamp(c.me.trust / 100, 0.1, 0.95);
    return k < odds ? { status: 'banco', slot: -1, minute: f.k === 'FRI' ? 46 : Math.round(82 - late * 26 - k2 * 12) } : { status: 'banco', slot: -1, minute: null };
  }
  return { status: me.inj ? 'lesionado' : me.ban > 0 ? 'suspenso' : 'fora', slot: -1, minute: null };
}
function porQue(c, f, S, me, role) {
  if (f.k === 'TRY') return noClube(f) ? 'Colete emprestado, grama cortada e o homem do boné na lateral.' : 'Quarenta garotos, um colete cada e um olheiro na beirada.';
  if (f.k === 'NAT' && role.status !== 'lesionado') return eDupla(c) && !c.season.nat.ids.includes(me.id) ? 'Desta vez a lista só tem um nome da dupla. Você foi de torcida.' : role.slot >= 0 ? 'Camisa da seleção e nome na escalação.' : 'Convocado, no banco e com o hino decorado.';
  if (S.puxa && S.puxa.includes(me.id)) { const ele = nomes(c)[1 - quem(c)]; return [`O nome de ${ele} foi para o quadro, e o técnico não separa a dupla.`, `Onde vai ${ele}, vai você. O técnico já desistiu de discutir.`, `${ele} abriu a porta. Você entrou atrás.`][c.week % 3]; }
  return whyText(c, me, S, role, isClub(c, S.id) ? c.clubs[S.id] : null);
}
function whyText(c, me, S, role, club) {
  if (role.status === 'lesionado') return `${me.inj.name}. Volta em ${me.inj.weeks === 1 ? 'uma semana' : `${me.inj.weeks} semanas`}.`;
  if (role.status === 'suspenso') return 'Cumpre suspensão. Assiste da tribuna.';
  const one = (...l) => l[c.week % l.length];
  const rivals = S.slots.filter((p) => p && p !== me && (p.pos === me.pos || p.alt.includes(me.pos))).sort((a, b) => b.ovr - a.ovr)[0];
  if (role.status === 'titular') return c.me.chance ? 'Você pediu a chance. Ela veio.' : c.me.wait >= 2 && me.role !== 'titular' ? 'Chegou a sua vez no rodízio.' : me.energy < 60 ? 'Começa jogando, mesmo sem perna.' : c.me.trust >= 70 ? one('O técnico nem precisou pensar.', 'Seu nome foi o primeiro da lista.', 'A camisa já estava pendurada no seu armário.') : one('Ganhou a vaga na semana.', 'O técnico gostou do coletivo.', 'Nome na escalação, frio na barriga.');
  const boss = club ? club.coach.name : 'O técnico';
  if (me.energy < 55) return `${boss} achou você cansado: ${Math.round(me.energy)}% de fôlego.`;
  if (c.me.trust < 35) return `${boss} ainda não confia em você.`;
  if (rivals && rivals.ovr > me.ovr) return `${rivals.name} está na frente na posição (${rivals.ovr} contra ${me.ovr}).`;
  return role.status === 'banco' ? `${boss} quer você descansado para mudar o jogo no segundo tempo.` : `${boss} preferiu outra formação hoje.`;
}

// Carreira de jogador controlando só o personagem (a outra opção é o time todo).
export const isSolo = (c) => c.mode === 'player' && (eDupla(c) || c.options.control !== 'time');
export const simOf = (c, day, talk = false) => openSim({
  seed: hash(c.seed, c.year, day.f.i, 'jogo'), sides: day.sides, user: day.mine == null ? null : { duration: c.options.duration, me: gente(c).map((me) => me.id), solo: isSolo(c) }, neutral: !!day.f.n || day.f.k === 'TRY', talk, derby: !!derbyOf(day.f), knockout: day.f.k === 'CUP' || day.f.k === 'CBR',
  place: `${/^Arena/.test(venueOf(c, day.f)) ? 'na' : 'no'} ${venueOf(c, day.f)}`,
});

// ---------- a partida para jogar ----------

// Um lado de S no formato do contrato. captain vira a vaga, para a braçadeira.
function contractTeam(T0, S, captain, kit) {
  const n = slotsOf(S.form).length, squad = Array(n).fill(null);
  for (const x of S.on) squad[x.slot] = { ...matchPlayer(x.p, x.pos), stamina: round(0.55 + clamp(x.e, 0, 100) * 0.0045, 2) };
  return { ...T0, kit, formation: S.form, squad, bench: S.bench.map((p) => matchPlayer(p)), tactics: { ...S.tac }, names: squad.map((q) => (q ? q.name : '')), captain: captainSlot(squad, captain) };
}
// Chão que não é o do estádio (data/campos.js): vem no jogo do dia.
const chaoDe = ({ campo: C }) => (C ? { campo: `${C.modo}@${C.lugar}`, hora: C.hora } : null);
// Na quadra jogam os escalados, sem banco, do primeiro ao último apito. O capitão de cada time é
// o rosto do cartaz: no dele, o personagem.
function buildCurto(c, day) {
  const { f, sides, regra } = day, papeis = day.roles || [day.role], lugar = CURTO[day.curto].gente, infos = [infoOf(f.h), infoOf(f.a)], kits = matchKits(...infos);
  const teams = sides.map((S, i) => {
    const squad = S.slots.map((p, slot) => matchPlayer(p, lugar[slot]));
    return { ...infos[i], kit: i ? kits.away : kits.home, squad, bench: [], tactics: { ...S.tactics }, captain: i ? squad.reduce((m, p, k) => (p.ovr > squad[m].ovr ? k : m), 0) : papeis[0].slot };
  });
  return {
    teams, order: [0, 1], difficulty: c.options.difficulty, duration: regra.tempo, seed: hash(c.seed, c.year, f.i, 'campo'), regra: { ...regra },
    ...(eDupla(c) ? { users: papeis.map((q) => ({ team: 0, lock: { slot: q.slot } })), gente: nomes(c).map((nome) => ({ nome })) } : { lock: isSolo(c) ? { slot: papeis[0].slot } : null }),
    context: { kind: 'career', fixture: f.i, minuteFrom: 0 }, ...chaoDe(day),
  };
}
export function buildSpec(c, day) {
  if (day.curto) return buildCurto(c, day);
  const { f, sides, mine } = day, from = desde(day);
  const S = simOf(c, day);
  if (from) playTo(S, from);
  const [H, A] = [infoOf(f.h), infoOf(f.a)], kits = matchKits(H, A);
  const T = [contractTeam(H, S.sides[0], sides[0].captain, kits.home), contractTeam(A, S.sides[1], sides[1].captain, kits.away)];
  const vaga = (me) => { const x = S.sides[mine].on.find((q) => q.id === me.id); return x ? { slot: x.slot } : null; };
  return {
    teams: mine === 0 ? T : [T[1], T[0]], order: mine === 0 ? [0, 1] : [1, 0],
    difficulty: c.options.difficulty, duration: c.options.duration, time: clockOf(c, f).time, seed: hash(c.seed, c.year, f.i, 'campo'),
    ...(eDupla(c) ? { users: gente(c).map((me, i) => ({ team: 0, lock: vaga(me), ...foraDe(c, f, day.roles[i]) })), gente: nomes(c).map((nome) => ({ nome })) } : { lock: isSolo(c) ? vaga(c.me) : null }),
    startMinute: from, startScore: mine === 0 ? S.score.slice() : [S.score[1], S.score[0]],
    context: { kind: 'career', fixture: f.i, minuteFrom: from }, ...chaoDe(day),
  };
}

// Quem da dupla não entra em campo, e por quê: assiste.
const foraDe = (c, f, role) => (role.minute != null ? null : { fora: role.status === 'lesionado' || role.status === 'suspenso' ? role.status : f.k === 'NAT' ? 'convocado' : 'reserva' });

// Junta a partida jogada com o começo simulado e, se ela parou antes, com o resto.
export function settleReport(c, day, report) {
  const S = simOf(c, day), from = desde(day);
  if (from) playTo(S, from);
  absorb(S, report, day.mine === 0 ? [0, 1] : [1, 0]);
  playTo(S, 90);
  const rep = reportOf(S);
  // Jogado do começo ao fim, valem as estatísticas do campo (a posse medida de verdade).
  if (!from && (report.minute == null || report.minute >= 88)) rep.stats = orderStats(report.stats, day.mine) || rep.stats;
  return rep;
}
const orderStats = (s, mine) => (s && s.length ? s.map(([k, a, b]) => (mine === 0 ? [k, a, b] : [k, b, a])) : null);

export function runSim(c, day, talk = false) { return reportOf(playTo(simOf(c, day, talk), 90)); }

// ---------- registro ----------

const GROUP = { CUP: 'cp', D1: 'lg', D2: 'lg' };
// Placar, gols e nomes na ficha do jogo. Devolve o melhor em campo.
export function anota(c, f, rep) {
  f.s = rep.score.slice(); if (rep.pens) f.pk = rep.pens.slice();
  f.g = rep.events.filter((e) => e.type === 'goal' || e.type === 'own').map((e) => (e.type === 'own' || e.vale ? [e.min, e.team, e.id, e.assist || 0, e.type === 'own' ? 1 : 0, ...(e.vale ? [e.vale] : [])] : e.assist ? [e.min, e.team, e.id, e.assist] : [e.min, e.team, e.id]));
  const all = [...rep.players[0], ...rep.players[1]];
  // Quem não existe no mundo (peneira, bairro e seleção adversária) deixa só o nome.
  for (const g of f.g) for (const id of [g[2], g[3]]) if (id && !c.players[id]) (f.nm ||= {})[id] = all.find((q) => q.id === id).name;
  return all.reduce((a, q) => (q.minutes >= Math.min(30, rep.minute * 0.6) && (!a || q.rating > a.rating) ? q : a), null);
}
// Grava o resultado no mundo. Devolve { best, hurt: [{ id, name, club, injury }], suspended: [...] }.
export function record(c, f, rep) {
  const r = rngOf(c), out = { hurt: [], suspended: [] }, best = anota(c, f, rep), real_ = competitive(f), grp = GROUP[f.k];
  if (best) out.best = { id: best.id, name: best.name, rating: best.rating };
  if (best && c.players[best.id]) f.m = best.id;
  if (real_) for (const id of [f.h, f.a]) for (const pid of c.clubs[id].squad) { const p = c.players[pid]; if (p.ban > 0) p.ban--; }
  rep.players.forEach((list, i) => {
    const id = i === 0 ? f.h : f.a, res = Math.sign(rep.score[i] - rep.score[1 - i]);
    const played = new Set();
    for (const q of list) {
      const p = c.players[q.id];
      if (!p) continue;
      played.add(p.id);
      if (grp) stat(p, grp, q, best);
      if (real_) { p.tot[0]++; p.tot[1] += q.goals; p.tot[2] += q.assists; }
      p.energy = clamp(rep.energy[i][q.id] ?? p.energy - 20, 5, 100);
      const w = clamp(q.minutes / 60, 0.15, 1) * (real_ ? 0.3 : 0.12);
      p.form = round(p.form * (1 - w) + q.rating * w, 2);
      p.morale = clamp(p.morale + res * 2 + (q.rating - 6.4) * 1.2 + (q.minutes >= 60 ? 0.6 : 0), 5, 99);
      if (!real_) continue;
      p.yel += q.yellow;
      if (q.red) { p.ban = chance(r, 0.7) ? 1 : 2; out.suspended.push({ id: p.id, games: p.ban }); }
      else if (p.yel >= 3) { p.yel = 0; p.ban = 1; out.suspended.push({ id: p.id, games: 1 }); }
    }
    if (!isClub(c, id) || !real_) return;
    const club = c.clubs[id];
    for (const pid of club.squad) if (!played.has(pid)) {
      const p = c.players[pid];
      if (!p.inj) p.morale = clamp(p.morale - (p.role === 'estrela' || p.role === 'titular' ? 1.6 : 0.25) * (p.per === 'estrela' ? 1.6 : 1) + 0.2 + res * 0.6, 5, 99);
    }
    const other = c.clubs[i === 0 ? f.a : f.h], gap = clamp((other.rep - club.rep) / 12, -1.5, 1.5);
    club.fans = clamp(club.fans + res * 2.2 + gap * (res >= 0 ? 1.4 : 0.6) * (res === 0 ? 0.6 : 1) + (derbyOf(f) ? res * 2.5 : 0) + (55 - club.fans) * 0.02, 5, 98);
  });
  for (const id of rep.hurt) { const p = c.players[id]; if (p && !p.inj) out.hurt.push({ id, name: p.name, club: p.club, injury: { ...injure(r, p, hurtCap(c, p)) } }); }
  if (f.k !== 'NAT' && f.k !== 'TRY') {
    const g = gateOf(c, f); f.pub = g.people;
    if (f.n) { book(c, f.h, 'bilheteria', g.money / 2); book(c, f.a, 'bilheteria', g.money / 2); } else book(c, f.h, 'bilheteria', g.money);
  }
  if (f.k === 'CUP') cupAfter(c, f);
  return out;
}
function stat(p, grp, q, best) {
  const s = p[grp];
  s[STAT.apps]++; if (q.start) s[STAT.starts]++;
  s[STAT.minutes] += q.minutes; s[STAT.goals] += q.goals; s[STAT.assists] += q.assists; s[STAT.rating] = round(s[STAT.rating] + q.rating, 1);
  s[STAT.yellow] += q.yellow; s[STAT.red] += q.red;
  if (q.minutes >= 60 && !q.conceded && (p.pos === 'GOL' || POS[p.pos].role === 'DF')) s[STAT.clean]++;
  if (best && best.id === p.id) s[STAT.mvp]++;
}
// Copa: tira o eliminado, paga a fase e, fechada a fase, sorteia a próxima.
function cupAfter(c, f) {
  const win = winnerOf(f), lose = win === f.h ? f.a : f.h;
  c.season.cupIn = c.season.cupIn.filter((id) => id !== lose);
  if (f.rd === 5) {
    book(c, win, 'premios', cupPrize(5, true)); book(c, lose, 'premios', cupPrize(5, false));
    c.season.champs.CUP = win; c.season.champs.CUP2 = lose; c.clubs[win].titles.CUP++;
    return;
  }
  book(c, lose, 'premios', cupPrize(f.rd)); book(c, win, 'premios', cupPrize(f.rd));
  if (c.season.fx.every((x) => x.k !== 'CUP' || x.rd !== f.rd || x.s)) drawCup(c, rngOf(c), f.rd + 1);
}

// Todos os jogos de um dia que não são do usuário.
export function playOthers(c, week, d, skip = null) {
  const done = [];
  for (const f of fixturesOf(c, week, d)) if (!f.s && f !== skip) { record(c, f, runSim(c, { f, sides: [sideOf(c, f, 0), sideOf(c, f, 1)] })); done.push(f); }
  return done;
}

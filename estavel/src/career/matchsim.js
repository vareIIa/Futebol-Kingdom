// Partida simulada, minuto a minuto. Dá para rodar até um ponto, trocar gente ou
// tática e continuar: serve para os outros jogos da rodada, para a simulação ao
// vivo, para o começo de quem entra do banco e para completar um jogo abandonado.
//
// S (só na memória, nunca salvo): { min, score, sides: [lado, lado], events, lances }
// lado: { id, home, tac, auto, on: [ficha], bench: [jogador], gone: [ficha], subs }
// ficha (rec): { p, id, slot, pos, from, to, e, day, st, sim, off }
import { Math } from '../core/mat.js'; // (a conta é igual em qualquer navegador: a carreira em dupla precisa)
import { ovrAt, slotsOf } from './positions.js';
import { rngFrom, clamp, round, gauss, weighted, chance, int } from './rng.js';
import { traitBonus } from './players.js';
import { say } from './commentary.js';
import { fromField, toField } from './volume.js';

// Peso de cada função no ataque, no meio e na defesa do time.
const ATT = { GOL: 0, ZAG: 0.08, LD: 0.35, LE: 0.35, VOL: 0.2, MC: 0.5, MEI: 0.95, PD: 0.95, PE: 0.95, ATA: 1.15 };
const MID = { GOL: 0, ZAG: 0.2, LD: 0.4, LE: 0.4, VOL: 1, MC: 1.1, MEI: 0.9, PD: 0.45, PE: 0.45, ATA: 0.2 };
const DEF = { GOL: 1.7, ZAG: 1.1, LD: 0.75, LE: 0.75, VOL: 0.75, MC: 0.35, MEI: 0.12, PD: 0.15, PE: 0.15, ATA: 0.05 };
const SHOOT = { GOL: 0, ZAG: 0.36, LD: 0.35, LE: 0.35, VOL: 0.55, MC: 1, MEI: 1.6, PD: 1.8, PE: 1.8, ATA: 2.7 };
const PASS = { GOL: 0.04, ZAG: 0.2, LD: 1.1, LE: 1.1, VOL: 0.8, MC: 1.6, MEI: 2.5, PD: 2.1, PE: 2.1, ATA: 1 };
const FOUL = { GOL: 0.05, ZAG: 1.4, LD: 1.1, LE: 1.1, VOL: 1.6, MC: 0.9, MEI: 0.6, PD: 0.5, PE: 0.5, ATA: 0.7 };

const SHOTS = 12.3;      // finalizações por time em 90 minutos, entre iguais
const QUALITY = 0.106;   // chance de gol de uma finalização média
const HOME = 1.165;      // mando: multiplica as do mandante e divide as do visitante
const K_MID = 0.235, K_ATT = 0.285, K_QUAL = 0.22; // quanto dez pontos de diferença pesam

const blank = () => ({ goals: 0, assists: 0, shots: 0, onTarget: 0, keyPasses: 0, saves: 0, conceded: 0, yellow: 0, red: 0, own: 0, penMiss: 0 });
const rec = (S, p, slot, pos, from) => ({ p, id: p.id, slot, pos, from, to: null, e: p.energy, day: gauss(S.r) * 1.7, st: blank(), sim: 0, off: false, pl: null });

// sides: [{ id, tactics, formation, slots: [jogador], bench: [jogador], auto }]
// auto false: ninguém troca por ele (técnico humano ao vivo).
// hold e enter (de um lado): quem o técnico segura em campo, [id], e quem tem hora para entrar, [{ id, min }].
// user (só no jogo do usuário): { duration, me: [id de cada personagem], solo: cada um controla só o seu }.
export function openSim({ seed, sides, neutral = false, talk = false, derby = false, knockout = false, place = 'no estádio', user = null }) {
  const S = { user, place, r: rngFrom(seed), tr: rngFrom(seed ^ 0x5a17), min: 0, score: [0, 0], events: [], lances: talk ? [] : null, said: {}, neutral, derby, knockout, pens: null, shots: [0, 0] };
  S.sides = sides.map((s) => ({
    id: s.id, tac: s.tactics, form: s.formation, auto: s.auto !== false, bench: s.bench.slice(), gone: [], subs: 5, windows: [],
    on: s.slots.map((p, i) => (p ? rec(S, p, i, slotsOf(s.formation)[i].pos, 0) : null)).filter(Boolean), hold: s.hold || [], enter: [].concat(s.enter || []),
  }));
  for (const T of S.sides) T.windows = [int(S.r, 54, 62), int(S.r, 65, 73), int(S.r, 76, 85)];
  power(S);
  if (S.lances) lance(S, 'inicio', 0, { });
  return S;
}

function lance(S, type, side, { a = null, b = null, z = null, kind = type } = {}) {
  if (!S.lances) return;
  const T = S.sides[side], U = S.sides[1 - side], gk = U.on.find((x) => x.pos === 'GOL') || U.on[0];
  const mark = z || anyOf(S.tr, U.on, FOUL) || U.on[0], who = a || anyOf(S.tr, T.on, PASS) || T.on[0];
  const mate = b || anyOf(S.tr, T.on.filter((x) => x !== who), PASS) || T.on[0];
  S.lances.push({
    min: S.min, type: kind, team: side, id: a ? a.id : null, assist: b ? b.id : null, score: S.score.slice(),
    text: say(S, type, { a: who.p.name, b: mate.p.name, g: gk.p.name, z: mark.p.name, t: T.id, u: U.id, e: S.place }),
  });
}
const anyOf = (r, list, W) => weighted(r, list.filter((x) => !x.off), (x) => W[x.pos]);

// Nota de um jogador agora: posição, cansaço, fase e o dia dele.
function effOf(x) {
  const p = x.p, t = traitBonus(p) ? p.traits.length * 1.2 : 0;
  return (ovrAt(p, x.pos) + t + (p.form - 6.5) * 0.9 + (p.morale - 60) * 0.03 + x.day) * (0.8 + 0.2 * clamp(x.e / 62, 0, 1));
}
function power(S) {
  for (const T of S.sides) {
    let a = 0, m = 0, d = 0, wa = 0, wm = 0, wd = 0, fast = 0, slow = 0, nf = 0, ns = 0;
    for (const x of T.on) {
      const v = x.off ? 32 : effOf(x);
      const wide = x.pos === 'PD' || x.pos === 'PE' || x.pos === 'LD' || x.pos === 'LE' ? 0.8 + T.tac.width * 0.4 : 1.2 - T.tac.width * 0.4;
      a += v * ATT[x.pos] * wide; wa += ATT[x.pos] * wide; m += v * MID[x.pos]; wm += MID[x.pos]; d += v * DEF[x.pos]; wd += DEF[x.pos];
      if (x.off) continue;
      if (x.pos === 'ATA' || x.pos === 'PD' || x.pos === 'PE') { fast += x.p.attrs.pace; nf++; }
      if (x.pos === 'ZAG' || x.pos === 'LD' || x.pos === 'LE') { slow += x.p.attrs.pace; ns++; }
    }
    // Quem ficou com menos gente em campo (lesão sem troca) sente o buraco.
    const hole = Math.max(0, 11 - T.on.length) * 2.5;
    T.att = a / wa - hole; T.mid = m / wm - hole; T.def = d / wd - hole;
    T.fast = nf ? fast / nf : 60; T.slow = ns ? slow / ns : 60;
  }
  for (const i of [0, 1]) {
    const A = S.sides[i], B = S.sides[1 - i], t = A.tac, o = B.tac;
    const home = S.neutral ? 1 : i === 0 ? HOME : 1 / HOME;
    A.rate = SHOTS * home * Math.exp((K_MID * (A.mid + (t.press - 0.5) * 4 - B.mid - (o.press - 0.5) * 4) + K_ATT * (A.att - B.def)) / 10)
      * (1 + 0.15 * t.mentality) * (1 + 0.1 * o.mentality) * (0.95 + 0.1 * t.line);
    // Linha alta sofre com atacante rápido; quem se abre leva contra-ataque.
    const behind = (o.line - 0.5) * clamp((A.fast - B.slow) / 25, -0.6, 1) * 0.35;
    const counter = Math.max(0, o.mentality) * (0.06 + Math.max(0, -t.mentality) * 0.16);
    A.qual = QUALITY * Math.exp((K_QUAL * (A.att - B.def)) / 10) * (1 + behind + counter);
  }
}

// Avança até o minuto dado.
export function playTo(S, to) {
  const r = S.r;
  while (S.min < to) {
    S.min++;
    if (S.min % 8 === 0) power(S);
    // O minuto conta antes dos lances: quem marca e sai no mesmo minuto jogou.
    for (const T of S.sides) for (const x of T.on) if (!x.off) x.sim++;
    for (const i of [0, 1]) {
      const T = S.sides[i], late = S.min > 70 ? (S.score[i] < S.score[1 - i] ? 1.14 : S.score[i] > S.score[1 - i] ? 0.9 : 1) : 1;
      if (chance(r, (T.rate * late) / 90)) shot(S, i, late > 1 ? 1.02 : 1);
      if (chance(r, 0.115 / 90)) penalty(S, i);
      const heat = (S.derby ? 1.35 : 1) * (0.8 + T.tac.press * 0.4);
      if (chance(r, (1.85 * heat) / 90)) card(S, i, false);
      if (chance(r, (0.035 * heat) / 90)) card(S, i, true);
      if (chance(r, 0.17 / 90)) hurt(S, i);
      const drain = 0.31 * (1 + (T.tac.press - 0.5) * 0.4);
      for (const x of T.on) if (!x.off) x.e = Math.max(5, x.e - drain * (x.pos === 'GOL' ? 0.35 : 1.42 - x.p.attrs.stamina * 0.006));
      if (T.enter.length && S.min >= T.enter[0].min) { const L = T.enter; T.enter = []; for (const e of L) bringOn(S, i, e.id, L); }
      if (T.auto && T.windows.includes(S.min)) autoSubs(S, i);
    }
    if (S.lances) {
      if (chance(S.tr, 0.2)) lance(S, 'clima', chance(S.tr, 0.5) ? 0 : 1);
      if (S.min === 45) lance(S, 'intervalo', 0);
      if (S.min === 90) lance(S, 'fim', 0);
    }
  }
  if (S.min >= 90 && S.knockout && !S.pens && S.score[0] === S.score[1]) shootout(S);
  return S;
}

function shot(S, i, push) {
  const r = S.r, T = S.sides[i], U = S.sides[1 - i];
  const a = weighted(r, T.on.filter((x) => !x.off), (x) => SHOOT[x.pos] * Math.pow(x.p.attrs.shooting / 60, 1.2));
  const gk = U.on.find((x) => x.pos === 'GOL' && !x.off);
  if (!a) return;
  S.shots[i]++; a.st.shots++;
  const b = chance(r, 0.74) ? weighted(r, T.on.filter((x) => x !== a && !x.off), (x) => PASS[x.pos] * Math.pow((x.p.attrs.passing + x.p.attrs.vision) / 125, 1.4)) : null;
  if (b) b.st.keyPasses++;
  const skill = Math.exp((a.p.attrs.shooting * 0.7 + a.p.attrs.composure * 0.3 - T.att - 4) / 55);
  const wall = gk ? Math.exp(-(gk.p.attrs.reflexes - U.def) / 70) : 2.2;
  const g = clamp(T.qual * skill * wall * push, 0.01, 0.6);
  const k = r();
  if (k < g) {
    if (chance(r, 0.025)) { ownGoal(S, i); return; }
    a.st.onTarget++;
    goal(S, i, a, b, b && (a.pos === 'ZAG' || (a.pos === 'ATA' && a.p.attrs.heading > 70)) && chance(r, 0.5) ? 'golCabeca' : b ? 'gol' : 'golSolo');
  } else if (k < g + 0.255) {
    a.st.onTarget++; if (gk) gk.st.saves++;
    if (chance(S.tr, 0.62)) lance(S, 'defesa', i, { a, b });
  } else if (k < g + 0.275) lance(S, 'trave', i, { a, b });
  else if (chance(S.tr, 0.42)) lance(S, 'fora', i, { a, b });
}

function goal(S, i, a, b, text) {
  S.score[i]++;
  a.st.goals++; if (b) b.st.assists++;
  for (const x of S.sides[1 - i].on) if (!x.off) x.st.conceded++;
  S.events.push({ min: S.min, type: 'goal', team: i, id: a.id, assist: b ? b.id : null });
  lance(S, text, i, { a, b, kind: 'gol' });
}
function ownGoal(S, i) {
  const U = S.sides[1 - i], z = anyOf(S.r, U.on, DEF);
  S.score[i]++; z.st.own++;
  for (const x of U.on) if (!x.off) x.st.conceded++;
  S.events.push({ min: S.min, type: 'own', team: i, id: z.id, assist: null });
  lance(S, 'contra', i, { z, kind: 'gol' });
}
const takerOf = (T) => T.on.filter((x) => !x.off && x.pos !== 'GOL').sort((x, y) => y.p.attrs.shooting + y.p.attrs.composure - x.p.attrs.shooting - x.p.attrs.composure || x.slot - y.slot)[0];
function penalty(S, i) {
  const a = takerOf(S.sides[i]);
  if (!a) return;
  lance(S, 'penalti', i, {});
  S.shots[i]++; a.st.shots++;
  if (chance(S.r, clamp(0.62 + a.p.attrs.composure / 500, 0.6, 0.85))) { a.st.onTarget++; goal(S, i, a, null, 'penGol'); }
  else { a.st.penMiss++; const gk = S.sides[1 - i].on.find((x) => x.pos === 'GOL' && !x.off); if (gk) gk.st.saves++; lance(S, 'penPerde', i, { a }); }
}

function card(S, i, straight) {
  const T = S.sides[i];
  const x = weighted(S.r, T.on.filter((q) => !q.off), (q) => FOUL[q.pos] * (1.5 - q.p.attrs.composure / 130) * (q.p.per === 'esquentado' ? 1.9 : 1) * (q.st.yellow ? 0.35 : 1));
  if (!x) return;
  const second = !straight && x.st.yellow > 0;
  if (!straight) { x.st.yellow++; if (!second) { S.events.push({ min: S.min, type: 'yellow', team: i, id: x.id }); lance(S, 'amarelo', i, { a: x }); return; } }
  x.st.red = 1; x.off = true; x.to = S.min;
  S.events.push({ min: S.min, type: 'red', team: i, id: x.id });
  lance(S, second ? 'segundo' : 'vermelho', i, { a: x, kind: 'vermelho' });
  power(S);
}

function hurt(S, i) {
  const T = S.sides[i];
  const x = weighted(S.r, T.on.filter((q) => !q.off && q.pos !== 'GOL'), (q) => 0.3 + (100 - q.e) / 60);
  if (!x) return;
  S.events.push({ min: S.min, type: 'injury', team: i, id: x.id });
  x.hurt = true;
  lance(S, 'lesao', i, { a: x });
  if (!T.subs || !doSub(S, i, x, bestFor(T, x.pos))) { x.to = S.min; T.on = T.on.filter((q) => q !== x); T.gone.push(x); power(S); }
}

// ---------- trocas ----------

const bestFor = (T, pos) => T.bench.filter((p) => (p.pos === 'GOL') === (pos === 'GOL')).sort((a, b) => ovrAt(b, pos) + b.energy * 0.03 - ovrAt(a, pos) - a.energy * 0.03 || (a.id < b.id ? -1 : 1))[0] || null;
function doSub(S, i, x, p) {
  const T = S.sides[i];
  if (!p || T.subs <= 0 || x.off) return false;
  const n = rec(S, p, x.slot, x.pos, S.min);
  x.to = S.min; T.on[T.on.indexOf(x)] = n; T.gone.push(x); T.bench = T.bench.filter((q) => q !== p); T.subs--;
  S.events.push({ min: S.min, type: 'sub', team: i, id: x.id, inId: p.id });
  lance(S, 'troca', i, { a: n, b: x });
  power(S);
  return true;
}
// Troca pedida de fora: devolve o motivo se não der.
export function subIn(S, i, outId, inId) {
  const T = S.sides[i], x = T.on.find((q) => q.id === outId), p = T.bench.find((q) => q.id === inId);
  if (T.subs <= 0) return 'As cinco trocas já foram usadas.';
  if (!x || x.off) return 'Esse jogador não está mais em campo.';
  if (!p) return 'Esse jogador não está no banco.';
  doSub(S, i, x, p);
  return null;
}
export function retactic(S, i, tactics) { S.sides[i].tac = tactics; power(S); }

// Entrada combinada (o personagem do usuário saindo do banco): sai alguém do setor dele.
function bringOn(S, i, id, juntos) {
  const T = S.sides[i], p = T.bench.find((q) => q.id === id);
  if (!p) return;
  const x = T.on.filter((q) => !q.off && q.pos !== 'GOL' && !juntos.some((e) => e.id === q.id)).sort((a, b) => ovrAt(p, b.pos) - ovrAt(p, a.pos) || a.e - b.e)[0];
  if (x) doSub(S, i, x, p);
}
function autoSubs(S, i) {
  const T = S.sides[i];
  for (let n = 0; n < 2 && T.subs > 0; n++) {
    let best = null, gain = 1.5;
    for (const x of T.on) {
      if (x.off || x.pos === 'GOL' || x.from > S.min - 15) continue;
      const p = bestFor(T, x.pos);
      if (!p || T.enter.some((e) => e.id === p.id)) continue;
      const fresh = ovrAt(p, x.pos) * (0.8 + 0.2 * clamp(p.energy / 62, 0, 1));
      const g = fresh - effOf(x) + (62 - x.e) * 0.16 + (x.st.yellow ? 1.6 : 0) + gauss(S.r) * 1.5 + 2 - (T.hold.includes(x.id) ? 2.6 + x.st.goals * 2 : 0);
      if (g > gain) { gain = g; best = [x, p]; }
    }
    if (best) doSub(S, i, best[0], best[1]);
  }
}

function shootout(S) {
  const r = S.r, k = [0, 0];
  lance(S, 'penaltis', 0);
  const takers = S.sides.map((T) => T.on.filter((x) => !x.off).sort((a, b) => b.p.attrs.shooting + b.p.attrs.composure - a.p.attrs.shooting - a.p.attrs.composure));
  const hit = (i, n) => { const x = takers[i][n % takers[i].length]; return chance(r, clamp(0.5 + x.p.attrs.composure / 300, 0.55, 0.85)); };
  for (let n = 0; n < 5; n++) for (const i of [0, 1]) if (hit(i, n)) k[i]++;
  for (let n = 5; k[0] === k[1]; n++) for (const i of [0, 1]) if (hit(i, n)) k[i]++;
  S.pens = k;
  if (S.lances) S.lances.push({ min: 90, type: 'penaltis', team: k[0] > k[1] ? 0 : 1, id: null, assist: null, score: S.score.slice(), text: `${k[0]} a ${k[1]} nos pênaltis.` });
}

// ---------- juntar com a partida jogada ----------

// Põe em S o que aconteceu na partida jogada (report da sessão, times na ordem
// de S). Quem foi simulado antes fica somado; o relógio vai para report.minute.
export function absorb(S, report, order) {
  const upTo = clamp(Math.round(report.minute == null ? 90 : report.minute), S.min, 90);
  S.score = [report.score[order[0]], report.score[order[1]]];
  S.sides.forEach((T, i) => {
    const list = report.players[order[i]] || [];
    for (const q of list) {
      let x = T.on.find((k) => k.id === q.id);
      if (!x) {
        const p = T.bench.find((k) => k.id === q.id);
        if (!p) continue;
        const ev = (report.events || []).find((e) => e.type === 'sub' && e.inId === q.id);
        const out = ev && T.on.find((k) => k.id === ev.id);
        x = rec(S, p, out ? out.slot : 10, out ? out.pos : p.pos, ev ? ev.min : S.min);
        T.bench = T.bench.filter((k) => k !== p); T.subs = Math.max(0, T.subs - 1);
        if (out) { out.to = ev.min; T.on[T.on.indexOf(out)] = x; T.gone.push(out); } else T.on.push(x);
      }
      x.pl = q;
      x.e = Math.max(5, x.e - (q.minutes || 0) * 0.31 * (x.pos === 'GOL' ? 0.35 : 1.42 - x.p.attrs.stamina * 0.006));
      if (q.red) { x.off = true; x.to = x.to || upTo; }
    }
  });
  for (const e of report.events || []) {
    if (e.type === 'injury') for (const T of S.sides) for (const x of [...T.on, ...T.gone]) if (x.id === e.id) x.hurt = true;
    S.events.push({ ...e, team: order.indexOf(e.team) });
  }
  S.min = upTo; S.played = true;
  power(S);
  return S;
}

// ---------- relatório ----------

// Resultado no formato de session.report(), com [lado 0, lado 1] = [casa, fora].
export function reportOf(S) {
  const r = S.r;
  const poss = clamp(50 + (S.sides[0].mid - S.sides[1].mid) * 1.1 + (S.neutral ? 0 : 2) + gauss(r) * 3, 24, 76);
  const mean = (S.sides[0].att + S.sides[1].att + S.sides[0].def + S.sides[1].def) / 4;
  const tot = [0, 1].map(() => ({ sh: 0, ot: 0, ps: 0, ok: 0, tk: 0 }));
  const players = S.sides.map((T, i) => {
    const res = Math.sign(S.score[i] - S.score[1 - i]), share = (i === 0 ? poss : 100 - poss) / 50;
    return [...T.on, ...T.gone].map((x) => {
      const q = finish(S, x, share, res, mean), t = tot[i];
      t.sh += q.shots; t.ot += q.onTarget; t.ps += q.passes; t.ok += q.passesOk; t.tk += q.tackles;
      return q;
    }).filter((q) => q.minutes > 0).sort((a, b) => a.slot - b.slot || b.minutes - a.minutes);
  });
  const pct = (t) => `${t.ok}/${t.ps} (${t.ps ? Math.round((t.ok / t.ps) * 100) : 0}%)`;
  const p0 = Math.round(poss);
  return {
    score: S.score.slice(), minute: S.min, players, pens: S.pens ? S.pens.slice() : null,
    events: S.events.slice().sort((a, b) => a.min - b.min),
    stats: [['Posse de bola', `${p0}%`, `${100 - p0}%`], ['Finalizações', tot[0].sh, tot[1].sh], ['No gol', tot[0].ot, tot[1].ot], ['Passes certos', pct(tot[0]), pct(tot[1])], ['Desarmes', tot[0].tk, tot[1].tk]],
    lances: S.lances ? S.lances.slice() : [], energy: S.sides.map((T) => Object.fromEntries([...T.on, ...T.gone].map((x) => [x.id, round(x.e, 1)]))),
    hurt: S.sides.flatMap((T) => [...T.on, ...T.gone].filter((x) => x.hurt).map((x) => x.id)),
  };
}

// Números que o minuto a minuto não conta, tirados da função e dos atributos.
const TOUCH = { GOL: 22, ZAG: 40, LD: 42, LE: 42, VOL: 50, MC: 50, MEI: 40, PD: 29, PE: 29, ATA: 21 };
const TACK = { GOL: 0, ZAG: 2, LD: 2.1, LE: 2.1, VOL: 2.6, MC: 1.4, MEI: 0.8, PD: 0.7, PE: 0.7, ATA: 0.4 };
const INTER = { GOL: 0, ZAG: 1.8, LD: 1.3, LE: 1.3, VOL: 1.7, MC: 1, MEI: 0.5, PD: 0.4, PE: 0.4, ATA: 0.2 };
const DRIB = { GOL: 0, ZAG: 0.2, LD: 0.9, LE: 0.9, VOL: 0.5, MC: 0.9, MEI: 1.7, PD: 2.4, PE: 2.4, ATA: 1.1 };
const around = (r, v) => Math.max(0, Math.round(v * (0.7 + r() * 0.6) + (r() - 0.5) * 0.9));

function finish(S, x, share, res, mean) {
  const r = S.r, a = x.p.attrs, s = x.st, k = x.sim / 90;
  const passes = Math.round(TOUCH[x.pos] * share * k * (0.8 + r() * 0.4));
  const q = {
    id: x.id, name: x.p.name, slot: x.slot, pos: x.pos, start: x.from === 0, minutes: x.sim, rating: 6, goals: s.goals, assists: s.assists, shots: s.shots, onTarget: s.onTarget, passes,
    passesOk: Math.round(passes * clamp(0.6 + a.passing / 330 + (r() - 0.5) * 0.12, 0.5, 0.97)), keyPasses: s.keyPasses,
    tackles: around(r, TACK[x.pos] * k * (0.5 + a.tackling / 130)), interceptions: around(r, INTER[x.pos] * k), dribbles: around(r, DRIB[x.pos] * k * (a.dribbling / 70)),
    fouls: Math.max(s.yellow, around(r, FOUL[x.pos] * k)), yellow: s.yellow > 1 ? 1 : s.yellow, red: s.red, saves: s.saves, conceded: s.conceded, own: s.own,
    distance: round(x.pos === 'GOL' ? 4.6 * k : (9.2 + a.stamina / 55 + (r() - 0.5)) * k, 1),
  };
  if (x.sim > 0) q.rating = rate(q, x, r, res, mean, s.penMiss);
  const U = S.user;
  if (!U) return q;
  // full: o que ele fez na medida de noventa minutos (volume.js), para treino e prática.
  const own = U.me.includes(x.id), solo = own && U.solo, { minutes, goals, assists, shots, onTarget, passesOk, keyPasses, tackles, interceptions, dribbles, distance } = q;
  q.full = { minutes, goals, assists, shots, onTarget, passes, passesOk, keyPasses, tackles, interceptions, dribbles, distance };
  // Jogo do personagem, ou com um trecho jogado: a tabela inteira sai na medida do campo.
  if (U.me.length || S.played) Object.assign(q, toField(q, x.pos, U.duration, solo, r));
  if (!x.pl) return q;
  // Parte jogada de verdade: soma as contagens e pondera a nota pelos minutos.
  const f = fromField(x.pl, x.pos, U.duration, solo);
  for (const key in f) q.full[key] = round(q.full[key] + f[key], 2);
  const y = x.pl, m = (q.minutes + (y.minutes || 0)) || 1;
  const rating = round(((q.minutes ? q.rating * q.minutes : 0) + (y.rating || 6) * (y.minutes || 0)) / m, 1);
  for (const key of ['minutes', 'goals', 'assists', 'shots', 'onTarget', 'passes', 'passesOk', 'keyPasses', 'tackles', 'interceptions', 'dribbles', 'fouls', 'saves', 'conceded']) q[key] = q[key] + (y[key] || 0);
  for (const o of [q, q.full]) o.minutes = Math.min(90, o.minutes); // cada parte arredonda o seu minuto
  q.distance = round(q.full.distance, 1); q.rating = rating;
  q.yellow = Math.min(1, q.yellow + (y.yellow || 0)); q.red = Math.min(1, q.red + (y.red || 0));
  return q;
}

// Nota de 3 a 10: sai de 6 e vai pelo que ele fez, pelo resultado e pela função. A média e
// o espalhamento são os da nota do campo (sim/ledger.js): mexeu num lado, confira o outro.
function rate(q, x, r, res, mean, penMiss) {
  const back = x.pos === 'GOL' || x.pos === 'ZAG' || x.pos === 'LD' || x.pos === 'LE', keeper = x.pos === 'GOL';
  let v = 6.25 + gauss(r) * 0.34 + (effOf(x) - mean) / 36 + res * 0.22;
  v += Math.min(2.7, q.goals * 0.95) + q.assists * 0.7 + Math.min(0.6, (q.keyPasses - q.assists) * 0.09) + Math.min(0.5, (q.onTarget - q.goals) * 0.1);
  v += (q.tackles + q.interceptions) * 0.045 + q.dribbles * 0.03 + (q.passes > 12 ? (q.passesOk / q.passes - 0.8) * 1.6 : 0);
  if (keeper) v += q.saves * 0.14 - 0.3;
  if (back) v += (q.conceded === 0 ? 0.4 : -0.17 * q.conceded) * Math.min(1, x.sim / 60);
  v -= q.yellow * 0.25 + q.red * 1.3 + q.own * 0.9 + penMiss * 0.8;
  // Quem jogou pouco fica perto do seis, a não ser que decida.
  if (x.sim < 30) v = 6 + (v - 6) * (q.goals || q.assists || q.red ? 0.9 : 0.45);
  return round(clamp(v, 3, 10), 1);
}

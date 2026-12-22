// Escalação: os onze, o banco e a tática. Automática (boa) para a máquina e para
// quem não quiser mexer; manual para o técnico.
import { slotsOf, ovrAt, fitOf, POS, FORMATION_NAMES } from './positions.js';
import { clamp } from './rng.js';

// Jeito de jogar de cada clube, virado na tática da partida (docs/contrato.md).
export const STYLES = {
  equilibrado: { label: 'Equilibrado', tactics: { mentality: 0, press: 0.5, line: 0.5, width: 0.5 } },
  posse: { label: 'Posse de bola', tactics: { mentality: 0.1, press: 0.55, line: 0.6, width: 0.5 } },
  contra: { label: 'Contra-ataque', tactics: { mentality: -0.25, press: 0.4, line: 0.35, width: 0.6 } },
  pressao: { label: 'Pressão alta', tactics: { mentality: 0.25, press: 0.85, line: 0.7, width: 0.5 } },
  retranca: { label: 'Retranca', tactics: { mentality: -0.5, press: 0.35, line: 0.25, width: 0.4 } },
  pontas: { label: 'Pelas pontas', tactics: { mentality: 0.25, press: 0.55, line: 0.55, width: 0.85 } },
  bolaaerea: { label: 'Bola aérea', tactics: { mentality: 0, press: 0.5, line: 0.45, width: 0.65 } },
};
export const styleOfTactics = (t) => Object.keys(STYLES).find((k) => ['mentality', 'press', 'line', 'width'].every((q) => STYLES[k].tactics[q] === t[q])) || null;

export const available = (p) => !p.inj && !(p.ban > 0);

// Quanto o técnico quer ver esse jogador em campo hoje. bias: ajuste por jogador
// (confiança do técnico no personagem do usuário).
function worth(p, pos, { friendly = false, bias = null } = {}) {
  const tired = p.energy < 75 ? (75 - p.energy) * 0.22 : 0;
  let v = ovrAt(p, pos) - tired + (p.form - 6.5) * 1.1 + (p.morale - 60) * 0.02;
  if (friendly) v += (p.pot - p.ovr) * 0.25; // amistoso é hora de ver a garotada
  if (bias && bias[p.id]) v += bias[p.id];
  return v;
}

// Escolhe os onze de uma lista: pares vaga-jogador do melhor para o pior e, depois,
// trocas que melhoram a soma. Devolve os jogadores na ordem das vagas.
export function pickEleven(pool, formation, opt = {}) {
  const slots = slotsOf(formation);
  const val = pool.map((p) => slots.map((s) => worth(p, s.pos, opt)));
  const pairs = [];
  pool.forEach((p, i) => slots.forEach((s, j) => pairs.push([val[i][j], i, j])));
  pairs.sort((a, b) => b[0] - a[0] || a[1] - b[1] || a[2] - b[2]);
  const at = Array(slots.length).fill(-1), used = new Set();
  for (const [, i, j] of pairs) if (at[j] < 0 && !used.has(i)) { at[j] = i; used.add(i); }
  for (let pass = 0; pass < 4; pass++) {
    let moved = false;
    for (let a = 0; a < 11; a++) for (let b = a + 1; b < 11; b++) {
      if (at[a] < 0 || at[b] < 0) continue;
      if (val[at[a]][b] + val[at[b]][a] > val[at[a]][a] + val[at[b]][b] + 0.01) { [at[a], at[b]] = [at[b], at[a]]; moved = true; }
    }
    for (let i = 0; i < pool.length; i++) {
      if (used.has(i)) continue;
      for (let j = 0; j < 11; j++) if (at[j] >= 0 && val[i][j] > val[at[j]][j] + 0.01) { used.delete(at[j]); used.add(i); at[j] = i; moved = true; break; }
    }
    if (!moved) break;
  }
  return at.map((i) => (i < 0 ? null : pool[i]));
}
// Banco de sete: um goleiro e os melhores que sobraram, cobrindo os três setores.
export function pickBench(pool, picked, opt = {}) {
  const rest = pool.filter((p) => !picked.includes(p)).sort((a, b) => worth(b, b.pos, opt) - worth(a, a.pos, opt) || (a.id < b.id ? -1 : 1));
  const bench = [];
  const take = (p) => { if (p && bench.length < 7 && !bench.includes(p)) bench.push(p); };
  take(rest.find((p) => p.pos === 'GOL'));
  for (const role of ['DF', 'MF', 'FW']) take(rest.find((p) => POS[p.pos].role === role));
  for (const p of rest) if (p.pos !== 'GOL') take(p);
  return bench;
}

// Os dois acima para um clube, em identidades: { slots: [id x 11], bench: [id até 7] }.
export function autoLineup(c, clubId, opt = {}) {
  const club = c.clubs[clubId], squad = club.squad.map((id) => c.players[id]);
  let pool = squad.filter(available);
  // Desfalque demais: machucado e suspenso ficam fora, mas o time entra completo com quem houver.
  if (pool.length < 11) pool = pool.concat(squad.filter((p) => !pool.includes(p)).slice(0, 11 - pool.length));
  const eleven = pickEleven(pool, opt.formation || club.formation, opt);
  return { slots: eleven.map((p) => p && p.id), bench: pickBench(pool, eleven, opt).map((p) => p.id) };
}

// Escalação que vai a campo: a do técnico humano, com os buracos preenchidos, ou
// a automática. Devolve { formation, tactics, slots, bench, captain }.
export function lineupFor(c, clubId, opt = {}) {
  const club = c.clubs[clubId], plan = club.plan;
  const base = { formation: club.formation, tactics: { ...club.tac }, captain: club.captain };
  if (!plan || plan.auto) return { ...base, ...autoLineup(c, clubId, opt) };
  const auto = autoLineup(c, clubId, opt), slots = [];
  const ok = (id) => id && c.players[id] && c.players[id].club === clubId && available(c.players[id]);
  const used = new Set(plan.slots.filter(ok));
  plan.slots.forEach((id, i) => {
    if (ok(id)) { slots.push(id); return; }
    const pos = slotsOf(club.formation)[i].pos;
    const best = club.squad.map((q) => c.players[q]).filter((p) => available(p) && !used.has(p.id)).sort((a, b) => ovrAt(b, pos) - ovrAt(a, pos))[0];
    if (best) used.add(best.id);
    slots.push(best ? best.id : null);
  });
  if (slots.includes(null)) return { ...base, ...auto };
  const bench = plan.bench.filter((id) => ok(id) && !used.has(id));
  const pool = club.squad.map((q) => c.players[q]).filter((p) => available(p) && !bench.includes(p.id));
  for (const p of pickBench(pool, slots.map((id) => c.players[id]), opt)) if (bench.length < 7) bench.push(p.id);
  return { ...base, slots, bench };
}

// O que está errado ou é perigoso na escalação, em frases prontas.
export function lineupIssues(c, clubId) {
  const club = c.clubs[clubId], slots = slotsOf(club.formation), out = [];
  const L = lineupFor(c, clubId);
  L.slots.forEach((id, i) => {
    const p = c.players[id];
    if (!p) return;
    if (fitOf(p, slots[i].pos) < 0.8) out.push({ slot: i, id, level: 'alerta', text: `${p.name} é ${POS[p.pos].label.toLowerCase()} e vai jogar improvisado de ${POS[slots[i].pos].label.toLowerCase()}.` });
    if (p.energy < 55) out.push({ slot: i, id, level: 'alerta', text: `${p.name} está com ${Math.round(p.energy)}% de fôlego. Risco de lesão.` });
  });
  if (club.plan && !club.plan.auto) for (const id of [...club.plan.slots, ...club.plan.bench]) {
    const p = c.players[id];
    if (p && p.club === clubId && !available(p)) out.push({ slot: club.plan.slots.indexOf(id), id, level: 'troca', text: `${p.name} está ${p.inj ? 'machucado' : 'suspenso'} e foi trocado.` });
  }
  return out;
}

export const validTactics = (t) => ({ mentality: clamp(+t.mentality || 0, -1, 1), press: clamp(t.press ?? 0.5, 0, 1), line: clamp(t.line ?? 0.5, 0, 1), width: clamp(t.width ?? 0.5, 0, 1) });
export const validFormation = (f) => FORMATION_NAMES.includes(f);

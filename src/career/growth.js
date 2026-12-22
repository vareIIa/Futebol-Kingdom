// Evolução: treino, minutos em campo, idade, fôlego e lesão.
//
// A conta de base: cada um fecha, por ano, uma parte da distância entre a nota e o
// potencial. A parte depende da idade (AGE_RATE) e de treinar e jogar. Depois dos
// 30, as pernas caem primeiro e a técnica depois.
import { POS, ATTR_LABELS, overallExact } from './positions.js';
import { clamp, chance, weighted, int, round } from './rng.js';
import { ageOf, cent, refresh, starsFor } from './players.js';
import { LAST_WEEK } from './calendar.js';

const AGE_RATE = { 16: 0.26, 17: 0.26, 18: 0.25, 19: 0.24, 20: 0.23, 21: 0.22, 22: 0.2, 23: 0.18, 24: 0.17, 25: 0.15, 26: 0.13, 27: 0.11, 28: 0.08, 29: 0.05 };
export const rateOf = (age) => (age < 16 ? 0.26 : AGE_RATE[age] || 0);
// Pontos perdidos por ano: pernas (velocidade, arranque, fôlego) e resto.
const legs = (age) => (age < 30 ? 0 : [0.8, 1.6, 2.4, 3.1, 3.8, 4.4][Math.min(5, age - 30)]);
const craft = (age) => (age < 31 ? 0 : [0.6, 1.1, 1.7, 2.3, 2.9, 3.5][Math.min(5, age - 31)]);
const LEGS = new Set(['pace', 'accel', 'stamina']);

// Dois décimos bastam para a barra; o que sobra do arredondamento vira sorteio,
// senão o ganho pequeno de toda semana sumiria.
const nudge = (r, v, d) => clamp(Math.floor((v + d) * 100 + r()) / 100, 1, 99);

// Goleiro envelhece três anos depois.
const oldAge = (p, year) => ageOf(p, year) - (p.pos === 'GOL' ? 3 : 0);
function decline(r, p, year, weeks) {
  const a = oldAge(p, year), l = legs(a), t = craft(a);
  if (!l && !t) return;
  for (const k in p.attrs) { const d = LEGS.has(k) ? l : t; if (d) p.attrs[k] = nudge(r, p.attrs[k], (-d * weeks) / LAST_WEEK); }
}

// Evolução de quem ninguém acompanha de perto: de quatro em quatro semanas.
// share: parte dos minutos possíveis que ele jogou.
export function growQuiet(r, p, year, weeks, share, staff = 1) {
  const age = ageOf(p, year), gap = p.pot - overallExact(p.attrs, p.pos), rate = rateOf(oldAge(p, year));
  if (rate && gap > 0.05) {
    const mind = p.per === 'profissional' ? 1.12 : p.per === 'ambicioso' ? 1.06 : p.per === 'brincalhao' ? 0.94 : 1;
    const d = (rate * gap * weeks * (0.42 + 0.78 * share) * mind * staff) / LAST_WEEK, w = POS[p.pos].w;
    for (const k in p.attrs) p.attrs[k] = nudge(r, p.attrs[k], d * (w[k] ? 0.7 + r() * 0.6 : 0.45));
    if (age <= 24) p.stars = Math.max(p.stars, starsFor(p.attrs.dribbling, p.pos));
  }
  decline(r, p, year, weeks);
  refresh(p);
  if (age >= 30) p.pot = Math.max(p.ovr, Math.min(p.pot, p.ovr + 1));
}

// ---------- treino acompanhado ----------

export const FOCUS = {
  finalizacao: { label: 'Finalização', attrs: ['shooting', 'composure'], desc: 'Bola parada, bola rolando, bola quicando: tudo no gol.' },
  criacao: { label: 'Passe e visão', attrs: ['passing', 'vision'], desc: 'Roda de bobo, virada de jogo e passe de primeira.' },
  drible: { label: 'Drible e domínio', attrs: ['dribbling', 'firstTouch'], desc: 'Um contra um até o marcador pedir água.' },
  velocidade: { label: 'Velocidade', attrs: ['pace', 'accel'], desc: 'Tiro curto com o preparador apitando no ouvido.' },
  fisico: { label: 'Força e fôlego', attrs: ['strength', 'stamina'], desc: 'Academia cedo, subida de arquibancada depois.' },
  marcacao: { label: 'Desarme e bola aérea', attrs: ['tackling', 'heading'], desc: 'Tempo de bote e tempo de bola.' },
  pernaruim: { label: 'Pé ruim', attrs: ['firstTouch', 'passing'], half: true, weak: true, desc: 'Uma hora só com a outra perna. Sobe a estrela do pé ruim com o tempo.' },
  tatico: { label: 'Vídeo e tática', attrs: ['vision', 'composure'], half: true, trust: 2, desc: 'Quase não cansa. O técnico repara em quem fica até o fim do vídeo.' },
  goleiro: { label: 'Treino de goleiro', attrs: ['reflexes', 'handling', 'positioning', 'reach'], gk: true, desc: 'Bola de todo lado, sem dó.' },
  saida: { label: 'Saída e reposição', attrs: ['rushing', 'kicking', 'composure'], gk: true, desc: 'Sair na hora certa e jogar com os pés.' },
  descanso: { label: 'Descanso', attrs: [], rest: true, desc: 'Gelo, sono e almoço da mãe. Recupera o fôlego e não evolui nada.' },
};
export const INTENSITY = {
  leve: { label: 'Leve', gain: 0.6, energy: 3, risk: 0.35 },
  normal: { label: 'Normal', gain: 1, energy: 9, risk: 1 },
  forte: { label: 'Forte', gain: 1.4, energy: 18, risk: 2.3 },
};
export const focusFor = (pos) => Object.keys(FOCUS).filter((k) => (pos === 'GOL') === !!FOCUS[k].gk || FOCUS[k].rest || (pos === 'GOL' && k === 'fisico'));
export const DEFAULT_FOCUS = { GOL: 'goleiro', ZAG: 'marcacao', LD: 'velocidade', LE: 'velocidade', VOL: 'marcacao', MC: 'criacao', MEI: 'criacao', PD: 'drible', PE: 'drible', ATA: 'finalizacao' };

export const recovery = (p) => 4.9 + p.attrs.stamina * 0.008; // fôlego recuperado por dia
// Risco de se machucar treinando nesta semana (0 a 1).
export function trainRisk(p, plan) {
  if (FOCUS[plan.focus].rest) return 0;
  const tired = Math.max(0, 70 - p.energy) / 18;
  return clamp(0.0045 * INTENSITY[plan.intensity].risk * (1 + tired) * (p.born && p.attrs.strength < 45 ? 1.2 : 1), 0, 0.2);
}

// Quantos pontos de atributo a semana rende. k: ajustes de fora (preparador, estrutura).
function weekPoints(p, year, share, plan, k) {
  const rate = rateOf(oldAge(p, year)), f = FOCUS[plan.focus];
  const gap = Math.max(p.pot - overallExact(p.attrs, p.pos), rate ? 1.6 : 0);
  const mind = p.per === 'profissional' ? 1.1 : p.per === 'brincalhao' ? 0.95 : 1;
  const legsOk = p.energy < 45 ? 0.55 : p.energy < 60 ? 0.8 : 1;
  const base = rate ? (rate * gap) / LAST_WEEK / 0.115 : 0.12;
  return base * (f.rest ? 0.12 : INTENSITY[plan.intensity].gain * (f.half ? 0.7 : 1)) * (0.38 + 0.72 * share) * mind * legsOk * k;
}
// Perto do teto do atributo o ganho seca: obriga a variar o treino.
const soften = (p, k) => clamp((Math.min(99, p.pot + (POS[p.pos].w[k] ? 9 : 2)) - p.attrs[k]) / 14, 0, 1.15);

// Uma semana de treino acompanhado. deeds: pontos por atributo do que fez em
// campo (deedsOf). Devolve [{ id, label, from, to, delta }] do que mexeu.
export function trainWeek(r, p, year, { plan, share = 0, deeds = null, k = 1 }) {
  const before = { ...p.attrs }, ovr0 = overallExact(p.attrs, p.pos);
  const G = weekPoints(p, year, share, plan, k), f = FOCUS[plan.focus], w = POS[p.pos].w, add = {};
  const put = (key, v) => { add[key] = (add[key] || 0) + v; };
  f.attrs.forEach((key) => put(key, (G * 0.56) / f.attrs.length));
  for (const key in w) put(key, G * 0.18 * w[key]);
  const tot = deeds ? Object.values(deeds).reduce((s, v) => s + v, 0) : 0;
  if (tot > 0) for (const key in deeds) put(key, (G * 0.34 * Math.min(1.4, tot) * deeds[key]) / tot);
  for (const key in add) if (p.attrs[key] != null) p.attrs[key] = nudge(r, p.attrs[key], add[key] * soften(p, key) * (0.85 + r() * 0.3));
  decline(r, p, year, 1);
  refresh(p);
  return { changes: diffAttrs(before, p.attrs), ovr: round(overallExact(p.attrs, p.pos) - ovr0, 2) };
}
export const diffAttrs = (a, b) => Object.keys(b).filter((k) => Math.abs(b[k] - a[k]) >= 0.01)
  .map((k) => ({ id: k, label: ATTR_LABELS[k], from: cent(a[k]), to: cent(b[k]), delta: cent(b[k] - a[k]), up: Math.floor(b[k]) - Math.floor(a[k]) }))
  .sort((x, y) => y.delta - x.delta);

// O que a partida ensina: cada ação puxa os atributos que usou. line: a linha dele no
// report do jogo do usuário; valem as contas de noventa minutos (full).
export function deedsOf(line) {
  if (!line || !line.minutes) return null;
  const q = line.full, k = clamp(q.minutes / 90, 0, 1) * clamp((line.rating - 4.6) / 2, 0.3, 1.8);
  const d = {
    shooting: q.goals * 0.5 + q.onTarget * 0.12 + q.shots * 0.05, composure: q.goals * 0.3 + 0.06, passing: q.passesOk * 0.007 + q.assists * 0.2, vision: q.keyPasses * 0.12 + q.assists * 0.35,
    dribbling: q.dribbles * 0.13, firstTouch: q.passesOk * 0.005 + 0.05, tackling: q.tackles * 0.12 + q.interceptions * 0.05, heading: q.interceptions * 0.03 + q.goals * 0.05, stamina: q.distance * 0.014, pace: 0.05, accel: q.dribbles * 0.03 + 0.03, strength: q.tackles * 0.04 + 0.04,
  };
  for (const key in d) d[key] *= k;
  return d;
}

// ---------- lesão ----------

const HURT = [
  { w: 60, level: 'leve', weeks: [1, 1], names: ['Pancada no tornozelo', 'Contusão na coxa', 'Pisão no pé', 'Dor nas costas'] },
  { w: 29, level: 'média', weeks: [2, 4], names: ['Estiramento na coxa', 'Torção no tornozelo', 'Lesão na panturrilha', 'Entorse no joelho'] },
  { w: 9, level: 'grave', weeks: [5, 10], names: ['Lesão muscular séria', 'Fratura no pé', 'Lesão no ombro', 'Fratura na mão'] },
  { w: 2, level: 'gravíssima', weeks: [16, 24], names: ['Ligamento do joelho', 'Fratura na perna'] },
];
// max: teto de semanas (0 = sem teto).
export function injure(r, p, max = 0) {
  const h = weighted(r, HURT, (x) => (max && x.weeks[0] > max ? 0 : x.w)), weeks = int(r, ...h.weeks);
  p.inj = { name: h.names[int(r, 0, h.names.length - 1)], level: h.level, weeks: max ? Math.min(max, weeks) : weeks };
  if (h.level === 'gravíssima') for (const k of ['pace', 'accel']) p.attrs[k] = Math.max(1, cent(p.attrs[k] - 1 - r() * 1.5));
  refresh(p);
  return p.inj;
}
// Fim de semana de recuperação: a lesão anda e, no fim, ele volta sem ritmo.
export function heal(p) {
  if (!p.inj) return false;
  if (--p.inj.weeks > 0) return false;
  p.inj = null; p.energy = Math.min(p.energy, 80);
  return true;
}
export const rollTrainInjury = (r, p, plan) => chance(r, trainRisk(p, plan));

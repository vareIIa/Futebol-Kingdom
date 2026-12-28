// Jogadores diferentes entre si: atributos individuais, altura, força e pé.
//
// Todo atributo vai de 0 a 1, com 0,5 = o comportamento que o jogo tinha quando
// os 22 eram iguais. Assim, ligar os atributos não muda o equilíbrio médio; só
// espalha os jogadores em volta dele.
import { Math } from '../core/mat.js';
import { gauss } from './collide.js';

export const ATTR_KEYS = ['pace', 'accel', 'stamina', 'strength', 'passing', 'shooting',
  'dribbling', 'firstTouch', 'tackling', 'heading', 'composure', 'vision'];
export const GK_KEYS = ['reflexes', 'reach', 'handling', 'positioning', 'rushing', 'kicking'];

// O que cada posição tem a mais e a menos que a média do time.
const ROLE_BIAS = {
  GK: { pace: -0.12, dribbling: -0.2, shooting: -0.25, tackling: -0.15, strength: 0.06, passing: -0.05 },
  DF: { tackling: 0.13, strength: 0.09, heading: 0.1, shooting: -0.16, dribbling: -0.1, pace: -0.03, composure: 0.03 },
  MF: { passing: 0.1, vision: 0.11, stamina: 0.09, firstTouch: 0.06, tackling: 0.02, heading: -0.05 },
  FW: { shooting: 0.13, pace: 0.07, dribbling: 0.09, accel: 0.06, tackling: -0.2, composure: 0.05, stamina: -0.03 },
};
// O jeito de cada um: bem acima da média em duas ou três coisas e abaixo noutras. A soma é zero:
// o time não fica mais forte, os jogadores é que ficam diferentes entre si. vem: a chance de cada
// jeito em quem joga pelo meio e pelos lados; alto: quanto ele é mais alto que os da posição (m).
const JEITOS = {
  DF: [
    { vem: [4, 1], alto: 0.03, strength: 0.15, heading: 0.13, tackling: 0.05, pace: -0.12, accel: -0.1, dribbling: -0.06, firstTouch: -0.05 }, // zagueirão
    { vem: [1, 4], alto: -0.05, pace: 0.15, accel: 0.12, stamina: 0.05, strength: -0.12, heading: -0.12, tackling: -0.03, composure: -0.05 }, // veloz
    { vem: [2, 1], alto: 0, passing: 0.15, vision: 0.12, composure: 0.07, firstTouch: 0.06, strength: -0.12, pace: -0.1, tackling: -0.05, accel: -0.05, heading: -0.08 }, // sai jogando
    { vem: [2, 2], alto: -0.02, tackling: 0.13, stamina: 0.13, accel: 0.04, passing: -0.11, vision: -0.1, shooting: -0.04, heading: -0.05 }, // ladrão de bola
  ],
  MF: [
    { vem: [4, 1], alto: 0, passing: 0.15, vision: 0.15, composure: 0.05, pace: -0.12, accel: -0.08, strength: -0.07, tackling: -0.08 }, // maestro
    { vem: [3, 1], alto: 0.01, stamina: 0.18, tackling: 0.13, strength: 0.05, vision: -0.12, dribbling: -0.12, shooting: -0.08, firstTouch: -0.04 }, // motorzinho
    { vem: [1, 4], alto: -0.05, dribbling: 0.17, accel: 0.11, firstTouch: 0.07, strength: -0.13, heading: -0.1, tackling: -0.12 }, // driblador
    { vem: [1, 3], alto: -0.03, pace: 0.16, accel: 0.12, stamina: 0.06, passing: -0.08, vision: -0.12, strength: -0.09, composure: -0.05 }, // veloz
    { vem: [2, 1], alto: 0.03, shooting: 0.17, strength: 0.09, heading: 0.06, dribbling: -0.1, accel: -0.08, stamina: -0.08, vision: -0.06 }, // bate de longe
  ],
  FW: [
    { vem: [3, 1], alto: 0, shooting: 0.14, composure: 0.14, heading: 0.03, pace: -0.07, dribbling: -0.09, stamina: -0.08, passing: -0.07 }, // artilheiro
    { vem: [2, 3], alto: -0.05, pace: 0.16, accel: 0.13, heading: -0.12, strength: -0.1, composure: -0.07 }, // veloz
    { vem: [3, 0], alto: 0.05, strength: 0.17, heading: 0.16, firstTouch: 0.05, pace: -0.14, accel: -0.13, dribbling: -0.11 }, // pivô
    { vem: [2, 4], alto: -0.05, dribbling: 0.16, firstTouch: 0.1, accel: 0.07, strength: -0.13, heading: -0.13, shooting: -0.04, stamina: -0.03 }, // driblador
  ],
  GK: [
    { vem: [2, 2], alto: 0.02, reach: 0.09, reflexes: 0.09, handling: -0.09, positioning: -0.09 }, // paredão
    { vem: [2, 2], alto: 0, handling: 0.09, positioning: 0.1, reflexes: -0.1, reach: -0.09 }, // seguro
    { vem: [2, 2], alto: -0.02, rushing: 0.14, kicking: 0.12, passing: 0.1, reach: -0.1, handling: -0.08, positioning: -0.04, reflexes: -0.14 }, // joga adiantado
  ],
};
const COMUM = 2; // e a de não ter jeito nenhum: faz de tudo um pouco

// Sorteia o jeito de quem joga na posição role, do lado side (0: pelo meio).
export function sorteiaJeito(rng, role, side = 0) {
  const L = JEITOS[role] || JEITOS.MF, i = side ? 1 : 0;
  let u = rng() * (COMUM + L.reduce((s, j) => s + j.vem[i], 0));
  for (const j of L) if ((u -= j.vem[i]) < 0) return j;
  return null;
}
export const somaJeito = (a, j, k = 1) => { if (j) for (const q in j) if (a[q] !== undefined) a[q] += k * j[q]; return a; };

// O nome do que ele tem de melhor, perto de quem joga na mesma posição (nenhum: de tudo um pouco), e a
// nota da tela que o mostra.
const NOMES = [['Velocista', 'VEL', 'pace', 'accel'], ['Muralha', 'MAR', 'strength', 'heading'], ['Maestro', 'PAS', 'passing', 'vision'], ['Driblador', 'DRI', 'dribbling', 'firstTouch'],
  ['Artilheiro', 'FIN', 'shooting', 'composure'], ['Ladrão de bola', 'MAR', 'tackling'], ['Motorzinho', 'FÍS', 'stamina']];
const NOMES_GK = [['Paredão', 'REF', 'reflexes', 'reach'], ['Seguro', 'FIR', 'handling', 'positioning'], ['Joga adiantado', 'SAÍ', 'rushing', 'kicking']];
function jeitoDe(p) {
  const a = p.attrs, gk = p.role === 'GK', B = ROLE_BIAS[p.role] || {}, L = gk ? NOMES_GK : NOMES;
  if (!a) return null;
  const ks = L.flatMap((n) => n.slice(2)).filter((k) => a[k] !== undefined), f = (k) => a[k] - (gk ? 0 : B[k] || 0), media = ks.reduce((s, k) => s + f(k), 0) / Math.max(1, ks.length);
  let J = null, melhor = 0.07;
  for (const n of L) {
    const q = n.slice(2).filter((k) => a[k] !== undefined), s = q.reduce((t, k) => t + f(k), 0) / Math.max(1, q.length) - media;
    if (q.length && s > melhor) { melhor = s; J = n; }
  }
  return J && J[0] === 'Muralha' && p.role === 'FW' ? ['Pivô', 'FÍS'] : J;
}
export const perfilDe = (p) => (jeitoDe(p) || [''])[0];

// As notas como aparecem na tela da partida, de 1 a 99 na escala da carreira (career/positions.js, toSim):
// as seis de quem joga na linha ou as do goleiro. Primeiro a do jeito dele, depois da melhor para a pior.
const TELA = [['VEL', 'pace', 'accel'], ['FIN', 'shooting', 'composure'], ['PAS', 'passing', 'vision'], ['DRI', 'dribbling', 'firstTouch'], ['MAR', 'tackling', 'heading'], ['FÍS', 'strength', 'stamina']];
const TELA_GK = [['REF', 'reflexes'], ['ENV', 'reach'], ['FIR', 'handling'], ['COL', 'positioning'], ['SAÍ', 'rushing'], ['REP', 'kicking']];
export function notasDe(p) {
  const a = p.attrs || {}, J = jeitoDe(p), sua = (n) => (J && n.nome === J[1] ? 1 : 0), v = (ks) => ks.reduce((s, k) => s + (a[k] ?? 0.5), 0) / ks.length;
  return (p.role === 'GK' ? TELA_GK : TELA).map(([nome, ...ks]) => ({ nome, nota: Math.round(Math.max(1, Math.min(99, 64 + (v(ks) - 0.5) * 100))) })).sort((x, y) => sua(y) - sua(x) || y.nota - x.nota);
}

// O tamanho do passo dele, perto do comum (util.js, passoDe): perna longa, passada longa; arisco, passos curtos e rápidos.
export const passadaDe = (p) => Math.max(0.9, Math.min(1.1, 1 + ((p.height || 1.82) - 1.82) * 0.55 - ((p.attrs && p.attrs.accel !== undefined ? p.attrs.accel : 0.5) - 0.5) * 0.12));

// Altura em metros: [mínima, máxima] por posição.
const HEIGHT = { GK: [1.86, 1.98], DF: [1.78, 1.94], MF: [1.68, 1.86], FW: [1.7, 1.92] };

const clamp01 = (v) => Math.max(0.05, Math.min(0.98, v));

// Nota de time (0 a 100) para a escala do jogo: 70 é a média (0,5).
export const fromRating = (r) => clamp01(0.5 + ((r == null ? 70 : r) - 70) / 100);

// Base da posição a partir das notas do time { attack, midfield, defense, pace }.
export function roleBase(ratings, role) {
  const r = ratings || {};
  const line = role === 'FW' ? r.attack : role === 'MF' ? r.midfield : r.defense;
  return { skill: fromRating(line), pace: fromRating(r.pace) };
}

// Sorteia um jogador. side: -1 (joga pela esquerda), 0 (meio) ou 1 (direita),
// para a maioria dos que jogam na esquerda ser canhota, como na vida real.
export function rollPlayer(rng, role, side = 0, ratings = null) {
  const base = roleBase(ratings, role);
  const bias = ROLE_BIAS[role] || {};
  const talent = gauss(rng) * 0.05; // o craque e o perna de pau do elenco
  const a = {};
  for (const k of ATTR_KEYS) {
    const from = k === 'pace' || k === 'accel' ? base.pace * 0.6 + base.skill * 0.4 : base.skill;
    a[k] = clamp01(from + (bias[k] || 0) + talent + gauss(rng) * 0.07);
  }
  if (role === 'GK') for (const k of GK_KEYS) a[k] = clamp01(base.skill + talent + gauss(rng) * 0.06);

  const [h0, h1] = HEIGHT[role] || HEIGHT.MF, u = rng(), j = sorteiaJeito(rng, role, side);
  somaJeito(a, j);
  const height = +Math.max(h0, Math.min(h1, h0 + (h1 - h0) * u + (j ? j.alto : 0))).toFixed(2);
  for (const k in a) a[k] = clamp01(a[k]);
  // Alto pesa na força e na bola aérea, e tira um pouco de agilidade.
  const tall = (height - 1.8) / 0.2;
  a.strength = clamp01(a.strength + tall * 0.08);
  a.heading = clamp01(a.heading + tall * 0.1);
  a.accel = clamp01(a.accel - tall * 0.05);
  if (role === 'GK') a.reach = clamp01(a.reach + tall * 0.1);

  const leftChance = side < 0 ? 0.65 : side > 0 ? 0.08 : 0.22;
  const foot = rng() < leftChance ? 'L' : 'R';
  // Qualidade do pé ruim, como fração do pé bom: de quase inútil a ambidestro.
  const weakFoot = +Math.max(0.3, Math.min(0.97, 0.6 + gauss(rng) * 0.15)).toFixed(2);
  return { attrs: a, height, foot, weakFoot };
}

// Sorteia o elenco e grava em cada jogador: p.attrs, p.height, p.foot, p.weakFoot.
// players: os 11 de um time (precisam de role e homeZ). Determinístico por rng.
export function rollSquad(rng, players, ratings = null) {
  for (const p of players) {
    const side = p.homeZ < -0.4 ? -1 : p.homeZ > 0.4 ? 1 : 0;
    const r = rollPlayer(rng, p.role, side, ratings);
    p.attrs = r.attrs; p.height = r.height; p.foot = r.foot; p.weakFoot = r.weakFoot; p.passada = passadaDe(p);
  }
}

// Valor do atributo já contando o cansaço (p.stamina: 1 descansado, 0 exausto).
// O cansaço pesa nas pernas e, um pouco, na cabeça.
// Peso das notas (p.sway, escrito a cada passo por match.js: PLAYER.attrSway): afasta de
// 0,5 as de técnica, disputa e goleiro. Sem isso a diferença entre um elenco forte e um
// fraco quase não aparecia no placar. Velocidade, arranque e fôlego ficam de fora: o que
// eles pesam está todo em NOTAS (config.js).
const SWAYED = new Set(['strength', 'passing', 'shooting', 'dribbling', 'firstTouch', 'tackling', 'heading', 'composure', 'vision',
  'reflexes', 'reach', 'handling', 'positioning', 'rushing', 'kicking']);
export const swayed = (p, key, v) => (p.sway > 1 && SWAYED.has(key) ? Math.max(0.02, Math.min(0.98, 0.5 + (v - 0.5) * p.sway)) : v);

const TIRING = { pace: 0.2, accel: 0.25, strength: 0.12, tackling: 0.1, dribbling: 0.1, composure: 0.12, firstTouch: 0.08, shooting: 0.08 };
export function attrOf(p, key) {
  const v = swayed(p, key, p.attrs && p.attrs[key] != null ? p.attrs[key] : 0.5);
  const tire = TIRING[key];
  if (!tire || p.stamina == null) return v;
  return v * (1 - tire * (1 - p.stamina));
}

// Com que pé o jogador bate. ballSide: de que lado do corpo a bola está
// (> 0 direita, < 0 esquerda, em metros). Ele prefere o pé bom e só usa o ruim
// quando a bola está claramente do outro lado; quanto pior o pé ruim, mais ele
// se contorce para evitar. Devolve { foot: 0 esquerdo | 1 direito, weak }.
export function chooseFoot(p, ballSide) {
  const good = p.foot === 'L' ? 0 : 1;
  const onGoodSide = good === 1 ? ballSide >= 0 : ballSide <= 0;
  if (onGoodSide) return { foot: good, weak: false };
  const reluctance = 0.08 + (1 - (p.weakFoot == null ? 0.6 : p.weakFoot)) * 0.3;
  if (Math.abs(ballSide) < reluctance) return { foot: good, weak: false }; // ajeita o corpo
  return { foot: 1 - good, weak: true };
}

// Multiplicadores sobre os números de base da simulação, a partir dos atributos.
// 0,5 devolve 1 em todos: é o jogo de hoje.
export function physical(p) {
  const f = (k, span) => 1 + (attrOf(p, k) - 0.5) * span;
  return {
    sprint: f('pace', 0.22),       // velocidade máxima: de -11% a +11%
    accel: f('accel', 0.3),
    staminaDrain: 1 / f('stamina', 0.5),
    push: f('strength', 0.6),      // disputa de ombro e dividida
  };
}

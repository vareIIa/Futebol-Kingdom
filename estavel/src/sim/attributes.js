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

  const [h0, h1] = HEIGHT[role] || HEIGHT.MF;
  const height = +(h0 + (h1 - h0) * rng()).toFixed(2);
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
    p.attrs = r.attrs; p.height = r.height; p.foot = r.foot; p.weakFoot = r.weakFoot;
  }
}

// Valor do atributo já contando o cansaço (p.stamina: 1 descansado, 0 exausto).
// O cansaço pesa nas pernas e, um pouco, na cabeça.
// Peso dos atributos de quem a IA controla (p.sway, escrito a cada passo por
// match.js; 1 no jogador do humano, que fica como sempre foi): afasta de 0,5 os
// de técnica, disputa e goleiro. Sem isso a diferença entre um elenco forte e um
// fraco quase não aparecia no placar. Velocidade e fôlego ficam de fora.
const SWAYED = new Set(['strength', 'passing', 'shooting', 'dribbling', 'firstTouch', 'tackling', 'heading', 'composure', 'vision',
  'reflexes', 'reach', 'handling', 'positioning', 'rushing']);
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

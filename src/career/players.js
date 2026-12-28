// O jogador da carreira: criação, atributos, valor, salário, especialidades e a
// ficha que as telas leem.
import { eVista, outro } from './duo.js';
import { Math } from '../core/mat.js'; // (a conta é igual em qualquer navegador: a carreira em dupla precisa)
import { POS, ATTR_KEYS, GK_KEYS, ATTR_LABELS, overallExact, toSim } from './positions.js';
import { sorteiaJeito } from '../sim/attributes.js';
import { clamp, round, int, chance, pick, gauss, hash } from './rng.js';
import { rollName } from './names.js';

// Quanto cada atributo fora do ofício fica abaixo da nota geral.
const OFF = {
  GOL: { pace: 26, accel: 22, stamina: 14, strength: 6, passing: 20, shooting: 42, dribbling: 38, firstTouch: 22, tackling: 40, heading: 34, vision: 18 },
  ZAG: { shooting: 30, dribbling: 20, firstTouch: 9 },
  LD: { shooting: 20, heading: 12 }, LE: { shooting: 20, heading: 12 },
  VOL: { shooting: 13, dribbling: 8, accel: 6 },
  MC: { strength: 8, heading: 14, accel: 3 },
  MEI: { tackling: 27, strength: 13, heading: 18, stamina: 5 },
  PD: { tackling: 28, strength: 13, heading: 18, composure: 4 }, PE: { tackling: 28, strength: 13, heading: 18, composure: 4 },
  ATA: { tackling: 34, passing: 8, vision: 9, stamina: 5 },
};
// Dentro do ofício também há mais forte e mais fraco: o ponta é mais rápido do que passador.
const LEAN = {
  ZAG: { tackling: 3, heading: 3, strength: 4, pace: -6, accel: -6, passing: -5, vision: -6 },
  LD: { pace: 4, accel: 4, stamina: 4, vision: -4, strength: -5 }, LE: { pace: 4, accel: 4, stamina: 4, vision: -4, strength: -5 },
  VOL: { tackling: 3, stamina: 4, pace: -5, vision: -1 }, MC: { passing: 3, vision: 2, stamina: 3, shooting: -5, tackling: -6 },
  MEI: { vision: 3, dribbling: 2, passing: 2, shooting: -2, pace: -2 },
  PD: { pace: 4, accel: 4, dribbling: 3, passing: -4, vision: -5, shooting: -2 }, PE: { pace: 4, accel: 4, dribbling: 3, passing: -4, vision: -5, shooting: -2 },
  ATA: { shooting: 4, composure: 1, heading: -1, dribbling: -4, firstTouch: -1 },
  GOL: { reflexes: 2, positioning: 1, kicking: -8, composure: -3 },
};

export const cent = (v) => Math.round(v * 100) / 100;

// Empurra os atributos do ofício até a nota geral dar exatamente target.
export function fitOverall(attrs, pos, target) {
  const w = POS[pos].w;
  for (let i = 0; i < 6; i++) {
    const d = target - overallExact(attrs, pos);
    if (Math.abs(d) < 0.02) break;
    for (const k in w) attrs[k] = cent(clamp(attrs[k] + d, 1, 99));
  }
  return attrs;
}

// Atributos para uma nota geral. pace: tendência de velocidade do elenco.
export function rollAttrs(r, pos, ovr, { pace = null, spread = 3.2 } = {}) {
  const a = {}, w = POS[pos].w, off = OFF[pos], lean = LEAN[pos];
  for (const k of pos === 'GOL' ? [...ATTR_KEYS, ...GK_KEYS] : ATTR_KEYS) {
    const base = w[k] ? ovr + (lean[k] || 0) : ovr - (off[k] || 10);
    a[k] = cent(clamp(base + gauss(r) * (w[k] ? spread : 4.5), 5, 97));
  }
  if (pace != null && pos !== 'GOL') for (const k of ['pace', 'accel']) a[k] = cent(clamp(a[k] * 0.35 + (pace + (lean[k] || 0)) * 0.65, 5, 97));
  return fitOverall(a, pos, ovr);
}

// O jeito dele em campo (sim/attributes.js): veloz, maestro, pivô... A nota geral fica a mesma. Sai dos números
// já sorteados, e não de r, para o resto do mundo nascer igual. Devolve quanto ele é mais alto que os da posição (m).
const JEITO = 62; // pontos da carreira por 1 do jeito
function comJeito(attrs, pos, ovr) {
  let u = 0;
  for (const k in attrs) u += attrs[k] * 7.31;
  const j = sorteiaJeito(() => u % 1, POS[pos].role, POS[pos].side);
  if (!j) return 0;
  for (const k in j) if (attrs[k] !== undefined) attrs[k] = cent(clamp(attrs[k] + j[k] * JEITO, 5, 97));
  fitOverall(attrs, pos, ovr);
  return j.alto;
}

export const PERSONALITIES = {
  profissional: { label: 'Profissional', desc: 'Chega antes, sai depois. Evolui mais rápido e não faz drama.' },
  lider: { label: 'Líder', desc: 'Segura o vestiário quando a fase é ruim.' },
  estrela: { label: 'Estrela', desc: 'Decide jogo grande e detesta banco.' },
  timido: { label: 'Tímido', desc: 'Fala pouco e sente os jogos de estádio cheio.' },
  esquentado: { label: 'Esquentado', desc: 'Divide todas. O cartão vem junto.' },
  brincalhao: { label: 'Brincalhão', desc: 'Alegra o grupo e atrasa o treino.' },
  fiel: { label: 'Fiel', desc: 'Prefere ficar. Renova por menos.' },
  ambicioso: { label: 'Ambicioso', desc: 'Quer clube maior e corre atrás disso.' },
};
const PER_KEYS = Object.keys(PERSONALITIES);

// Especialidades: somam pontos nos atributos quando ele entra em campo.
export const TRAITS = {
  finalizador: { label: 'Finalizador', desc: 'Bate na bola limpo, mesmo apertado.', bonus: { shooting: 5, composure: 2 } },
  garcom: { label: 'Garçom', desc: 'Enxerga o passe antes de o atacante pedir.', bonus: { passing: 4, vision: 5 } },
  motorzinho: { label: 'Motorzinho', desc: 'Aos noventa ainda está correndo.', bonus: { stamina: 9 } },
  altura: { label: 'Dono da bola alta', desc: 'Sobe no tempo certo, nas duas áreas.', bonus: { heading: 7, strength: 2 } },
  ladrao: { label: 'Ladrão de bola', desc: 'Toma a bola e sai de perto.', bonus: { tackling: 6 } },
  foguete: { label: 'Foguete', desc: 'Em campo aberto, tchau.', bonus: { pace: 4, accel: 4 } },
  gelado: { label: 'Sangue-frio', desc: 'Pênalti no último minuto é com ele.', bonus: { composure: 8 } },
  grudada: { label: 'Bola grudada', desc: 'Domina no alto e sai driblando.', bonus: { dribbling: 4, firstTouch: 4 } },
  muralha: { label: 'Muralha', desc: 'Goleiro que cresce na frente do atacante.', bonus: { reflexes: 4, positioning: 4 } },
};
const TRAIT_BY_POS = {
  GOL: ['muralha', 'gelado'], ZAG: ['altura', 'ladrao', 'gelado'], LD: ['motorzinho', 'foguete', 'ladrao'], LE: ['motorzinho', 'foguete', 'ladrao'],
  VOL: ['ladrao', 'motorzinho', 'garcom'], MC: ['garcom', 'motorzinho', 'grudada'], MEI: ['garcom', 'grudada', 'gelado'],
  PD: ['foguete', 'grudada', 'finalizador'], PE: ['foguete', 'grudada', 'finalizador'], ATA: ['finalizador', 'altura', 'gelado'],
};

// Soma das especialidades, para a partida.
export function traitBonus(p) {
  if (!p.traits || !p.traits.length) return null;
  const b = {};
  for (const t of p.traits) for (const k in TRAITS[t].bonus) b[k] = (b[k] || 0) + TRAITS[t].bonus[k];
  return b;
}

// Pé ruim de 1 a 5 na tela; na simulação é a fração do pé bom.
export const weakToSim = (n) => [0.35, 0.5, 0.65, 0.8, 0.95][clamp(n, 1, 5) - 1];
export const footLabel = (f) => (f === 'L' ? 'Canhoto' : 'Destro');

// Quanto ainda pode crescer quem tem essa idade (teto do sorteio de potencial).
const roomFor = (age) => clamp((29 - age) * 2.6, 0, 32);

export const ageOf = (p, year) => year - p.born;

// Estatística em vetor curto, porque são centenas de jogadores salvos.
export const STAT = { apps: 0, starts: 1, minutes: 2, goals: 3, assists: 4, rating: 5, yellow: 6, red: 7, clean: 8, mvp: 9 };
export const emptyStat = () => [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
export const avgOf = (s) => (s[0] ? round(s[5] / s[0], 2) : 0);
export function statView(s) {
  const o = {};
  for (const k in STAT) if (k !== 'rating') o[k] = s[STAT[k]];
  o.avg = avgOf(s);
  return o;
}

export const starsFor = (drib, pos) => (pos === 'GOL' ? 1 : drib < 52 ? 1 : drib < 63 ? 2 : drib < 76 ? 3 : drib < 86 ? 4 : 5);
export const refresh = (p) => { p.ovr = Math.round(overallExact(p.attrs, p.pos)); return p; };

// Cria um jogador. talent: 0 a 1, quanto do espaço que resta ele pode ocupar.
export function makePlayer(r, { id, year, pos, ovr, age, club = null, last = null, taken = null, pace = null, talent = null }) {
  const P = POS[pos];
  const n = rollName(r, { last, taken });
  if (taken) taken.add(n.name);
  const attrs = rollAttrs(r, pos, ovr, { pace }), alto = comJeito(attrs, pos, ovr);
  const left = P.side < 0 ? 0.68 : P.side > 0 ? 0.08 : 0.2;
  const t = talent == null ? r() * r() : talent; // a maioria fica longe do teto; poucos são joia
  const near = Object.keys(P.near);
  const p = {
    id, first: n.first, last: n.last, nick: n.nick, name: n.name, born: year - age,
    pos, alt: near.length && chance(r, 0.35) ? [near[int(r, 0, Math.min(1, near.length - 1))]] : [],
    foot: r() < left ? 'L' : 'R', weak: clamp(Math.round(2.6 + gauss(r) * 0.9), 1, 5), height: round(clamp(P.h[0] + (P.h[1] - P.h[0]) * (r() + r()) / 2 + alto, P.h[0], P.h[1]), 2),
    stars: starsFor(attrs.dribbling, pos), look: { seed: hash(id, n.name) % 1000000 },
    per: pick(r, PER_KEYS), traits: [], attrs, ovr: Math.round(overallExact(attrs, pos)),
    pot: clamp(Math.round(ovr + roomFor(age) * t + r() * 2), Math.round(ovr), 96),
    club, num: 0, wage: 0, until: year, rel: 0, role: 'rodizio',
    morale: 60 + int(r, 0, 15), form: 6.5, energy: 100, inj: null, ban: 0, yel: 0,
    lg: emptyStat(), cp: emptyStat(), tot: [0, 0, 0],
  };
  if (p.ovr >= 74) for (const t2 of TRAIT_BY_POS[pos]) if (p.traits.length < 2 && chance(r, (p.ovr - 66) / 45)) p.traits.push(t2);
  return p;
}

// ---------- dinheiro do jogador ----------

// Arredonda como gente: 47.310 vira 47.500.
export function nice(v) {
  let k = 1;
  while (v >= k * 100) k *= 10;
  return Math.round(v / (k / 2)) * (k / 2);
}
// Salário por mês que o mercado paga por essa nota.
export const marketWage = (ovr) => nice(3600 * Math.exp((ovr - 55) * 0.158));
export function fairWage(p, year) {
  const age = ageOf(p, year);
  const promise = age <= 23 ? 1 + clamp(p.pot - p.ovr, 0, 20) * 0.012 : 1;
  return nice(marketWage(p.ovr) * promise * (age >= 33 ? 0.8 : 1));
}
// Valor de mercado: anos de salário, com desconto da idade e prêmio do que ainda cresce.
export function valueOf(p, year) {
  const age = ageOf(p, year), gap = Math.max(0, p.pot - p.ovr);
  const years = age <= 21 ? 7 : age <= 25 ? 7.5 : age <= 28 ? 6.5 : age <= 30 ? 4.6 : age <= 32 ? 2.8 : age <= 34 ? 1.4 : 0.6;
  const base = marketWage(p.ovr + (age <= 25 ? gap * 0.42 : gap * 0.15)) * 12 * years;
  const formK = 0.92 + clamp((p.form - 6) * 0.08, -0.08, 0.16);
  return nice(base * [0.55, 0.8, 0.95, 1][clamp(p.until - year, 0, 3)] * formK);
}
// "R$ 1,2 mi", "R$ 48 mil": o jeito que toda tela mostra dinheiro.
export function money(v) {
  const s = v < 0 ? '-' : '', a = Math.abs(v);
  const f = (x, d) => { const t = x.toFixed(d); return (d ? t.replace(/\.?0+$/, '') : t).replace('.', ','); };
  if (a >= 999500) return `${s}R$ ${f(a / 1e6, a >= 1e7 ? 1 : 2)} mi`;
  if (a >= 1e3) return `${s}R$ ${f(a / 1e3, a >= 1e4 ? 0 : 1)} mil`;
  return `${s}R$ ${Math.round(a)}`;
}

// ---------- ficha para as telas e para a partida ----------

export const moraleLabel = (m) => (m >= 80 ? 'Voando' : m >= 62 ? 'Bem' : m >= 45 ? 'Normal' : m >= 28 ? 'Abatido' : 'No chão');

// Ficha completa e já com rótulos. É uma cópia: mexer nela não mexe na carreira.
export function playerView(c, p) {
  const keys = p.pos === 'GOL' ? [...GK_KEYS, 'composure', 'strength', 'passing'] : ATTR_KEYS;
  const year = c.year, club = p.club ? c.clubs[p.club] : null;
  return {
    id: p.id, name: p.name, first: p.first, last: p.last, nick: p.nick, fullName: `${p.first} ${p.last}`,
    age: ageOf(p, year), pos: p.pos, posLabel: POS[p.pos].label, alt: p.alt.slice(), number: p.num,
    foot: p.foot, footLabel: footLabel(p.foot), weakFoot: p.weak, height: p.height, stars: p.stars, look: { ...p.look },
    ovr: p.ovr, pot: p.pot, personality: { id: p.per, ...PERSONALITIES[p.per] },
    traits: p.traits.map((id) => ({ id, label: TRAITS[id].label, desc: TRAITS[id].desc })),
    attrs: keys.map((k) => ({ id: k, label: ATTR_LABELS[k], value: Math.floor(p.attrs[k]), bar: round(p.attrs[k] % 1, 2), main: !!POS[p.pos].w[k] })),
    clubId: p.club, clubName: club ? club.name : 'Sem clube', loanFrom: p.loan || null,
    wage: p.wage, until: p.until, release: p.rel, value: valueOf(p, year), role: p.role,
    morale: Math.round(p.morale), moraleLabel: moraleLabel(p.morale), form: round(p.form, 1), energy: Math.round(p.energy),
    injury: p.inj ? { ...p.inj } : null, suspended: p.ban, yellows: p.yel, listed: p.listed || null,
    league: statView(p.lg), cup: statView(p.cp), career: { apps: p.tot[0], goals: p.tot[1], assists: p.tot[2] },
    isMe: !!(c.me && c.me.id === p.id), ...(eVista(c) ? { parceiro: outro(c).me.id === p.id } : null),
  };
}

// Jogador no formato da partida (docs/contrato.md, "Time e elenco na partida").
export function matchPlayer(p, pos = p.pos) {
  return {
    id: p.id, name: p.name, number: p.num, pos, ovr: p.ovr, attrs: toSim(p.attrs, traitBonus(p)), height: p.height,
    foot: p.foot, weakFoot: weakToSim(p.weak), stars: p.stars, stamina: round(0.55 + clamp(p.energy, 0, 100) * 0.0045, 2), look: { ...p.look },
    ...(p.celebration ? { celebration: p.celebration } : null),
  };
}

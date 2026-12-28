// Times na simulação: formação (posições-base) e notas do time viradas em
// atributos 0..1 por jogador (0,5 = o jogo de quando os 22 eram iguais).
//
// Convenção das vagas, que a IA usa: 0 goleiro; 9 e 10 os dois mais adiantados
// (o 9 dá a saída); 5 e 8 os abertos (pontas, alas ou meias abertos, que fazem
// o desmarque pelos lados); 6 e 7 o meio central.
import { Math } from '../core/mat.js';
import { TEAMS } from '../config.js';
import { FORMATION_442 } from './player.js';
import { notasDe, perfilDe, rollSquad } from './attributes.js';
import { makeRng } from './util.js';

const S = (role, x, z) => ({ role, x, z });
const GK = S('GK', -0.96, 0);
const BACK4 = [S('DF', -0.62, -0.62), S('DF', -0.7, -0.2), S('DF', -0.7, 0.2), S('DF', -0.62, 0.62)];

export const FORMATIONS = {
  '4-4-2': FORMATION_442,
  '4-3-3': [GK, ...BACK4,
    S('FW', 0.08, -0.66), S('MF', -0.32, -0.26), S('MF', -0.32, 0.26), S('FW', 0.08, 0.66),
    S('FW', 0.2, 0), S('MF', -0.12, 0)],
  '3-5-2': [GK, S('DF', -0.68, -0.42), S('DF', -0.72, 0), S('DF', -0.68, 0.42),
    S('MF', -0.46, 0),
    S('MF', -0.18, -0.76), S('MF', -0.28, -0.26), S('MF', -0.28, 0.26), S('MF', -0.18, 0.76),
    S('FW', 0.18, -0.16), S('FW', 0.18, 0.16)],
  '4-2-3-1': [GK, ...BACK4,
    S('MF', -0.06, -0.64), S('MF', -0.4, -0.2), S('MF', -0.4, 0.2), S('MF', -0.06, 0.64),
    S('FW', 0.22, 0), S('MF', -0.06, 0)],
  '4-5-1': [GK, ...BACK4,
    S('MF', -0.16, -0.7), S('MF', -0.34, -0.22), S('MF', -0.34, 0.22), S('MF', -0.16, 0.7),
    S('FW', 0.2, 0), S('MF', -0.12, 0)],
  '5-3-2': [GK, S('DF', -0.72, -0.32), S('DF', -0.74, 0), S('DF', -0.72, 0.32),
    S('MF', -0.36, 0),
    S('DF', -0.5, -0.78), S('MF', -0.3, -0.3), S('MF', -0.3, 0.3), S('DF', -0.5, 0.78),
    S('FW', 0.18, -0.16), S('FW', 0.18, 0.16)],
  '3-4-3': [GK, S('DF', -0.68, -0.42), S('DF', -0.72, 0), S('DF', -0.68, 0.42),
    S('MF', -0.32, -0.2),
    S('FW', 0.1, -0.62), S('MF', -0.2, -0.72), S('MF', -0.2, 0.72), S('FW', 0.1, 0.62),
    S('FW', 0.2, 0), S('MF', -0.32, 0.2)],
};

// Quadra (campos.js, lados): o lugar de cada um pelo tamanho do time. Quem defende por último
// vem primeiro; sem goleiro, é ele que fica entre a bola e o gol.
export const QUADRA = {
  q5: [GK, S('DF', -0.55, 0), S('MF', -0.14, -0.6), S('MF', -0.14, 0.6), S('FW', 0.3, 0)],
  q4: [GK, S('DF', -0.5, 0), S('MF', -0.05, -0.5), S('FW', 0.2, 0.45)],
  q3: [S('DF', -0.55, 0), S('MF', -0.08, -0.5), S('FW', 0.14, 0.5)],
  q2: [S('MF', -0.5, 0), S('FW', 0.05, 0.1)],
  q1: [S('FW', -0.35, 0)],
};
// Dos onze do clube, quem vai para a quadra (vagas da formação, na ordem de QUADRA).
const VAO = { q5: [0, 3, 5, 8, 9], q4: [0, 3, 6, 9], q3: [3, 6, 9], q2: [6, 9], q1: [9] };

export const formationOf = (name) => { const n = String(name || '').trim(); return FORMATIONS[n] || QUADRA[n] || FORMATION_442; };

// O time que joga na quadra: a formação dela e, de quem o clube tem, os que vão. Quem já chega
// com o elenco do tamanho certo (a tela escolheu) fica como está.
export function paraQuadra(T, lados) {
  const formation = `q${lados}`, vao = VAO[formation], so = (L) => (L && L.length > lados ? vao.map((i) => L[i]) : L);
  return { ...T, formation, de: T.formation, vao, names: so(T.names), squad: so(T.squad), bench: [] };
}

// Função de cada vaga em campo, que a IA sem a bola usa (tactics.js):
//   GK goleiro · CB zagueiro · FB lateral (linha de quatro, ou ala da linha de cinco)
//   WB ala da linha de três · DM volante · CM meia central · AM meia ofensivo
//   WM meia aberto · W ponta · ST centroavante.
// O volante é o meia central mais recuado (com dois ou mais no meio); entre
// os da mesma altura, o de vaga menor.
export function functionsOf(slots) {
  const nDF = slots.filter((s) => s.role === 'DF').length;
  const central = slots.map((s, i) => ({ s, i })).filter(({ s }) => s.role === 'MF' && Math.abs(s.z) < 0.55)
    .sort((a, b) => a.s.x - b.s.x || a.i - b.i);
  const dm = central.length >= 2 || (central[0] && central[0].s.x <= -0.3) ? central[0].i : -1;
  return slots.map((s, i) => {
    const az = Math.abs(s.z);
    if (s.role === 'GK') return 'GK';
    if (s.role === 'DF') return nDF >= 4 && az >= 0.45 ? 'FB' : 'CB';
    if (s.role === 'FW') return az >= 0.45 ? 'W' : 'ST';
    if (az >= 0.55) return nDF === 3 ? 'WB' : s.x > -0.12 ? 'W' : 'WM';
    if (i === dm) return 'DM';
    return s.x >= -0.15 ? 'AM' : 'CM';
  });
}

// Nota de time (0 a 100) para a escala do jogo: 70 é a média (0,5).
const R = (v) => Math.max(0.05, Math.min(0.95, 0.5 + ((v == null ? 70 : v) - 70) / 100));

// Atributos de um jogador a partir das notas do time e da posição.
// Notas iguais nos dois times dão atributos iguais: jogo equilibrado.
export function teamAttrs(ratings, role) {
  if (!ratings) return null;
  const { attack: a = 70, midfield: m = 70, defense: d = 70, pace: v = 70 } = ratings;
  const line = role === 'FW' ? a : role === 'MF' ? m : d;
  const t = {
    pace: R(v), accel: R(v), stamina: R((m + v) / 2),
    strength: R(role === 'DF' || role === 'GK' ? d : (d + m) / 2),
    passing: R(role === 'FW' ? (a + m) / 2 : role === 'DF' ? (m + d) / 2 : m),
    vision: R(role === 'DF' ? (m + d) / 2 : m),
    firstTouch: R((line + m) / 2),
    shooting: R(role === 'FW' ? a : role === 'MF' ? (a + m) / 2 : (a + d) / 2 - 8),
    composure: R((a + line) / 2),
    dribbling: R(role === 'DF' ? (m + d) / 2 - 5 : (a + m) / 2),
    tackling: R(role === 'DF' ? d : role === 'MF' ? (d + m) / 2 : (d + a) / 2 - 8),
    heading: R(line),
  };
  if (role === 'GK') {
    for (const k of ['reflexes', 'reach', 'handling', 'positioning', 'rushing']) t[k] = R(d);
    t.kicking = R((d + m) / 2);
  }
  return t;
}

// Semente do elenco: vem do time, não da partida. O mesmo time tem os mesmos
// jogadores (atributos, altura, pé) em todo jogo, em casa ou fora.
export function sementeDe(T, i = 0) {
  let h = 2166136261;
  for (const c of String(T.id || T.name || i)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return h;
}

// Os onze de um clube como vão entrar em campo, para as telas: vaga, setor, nome, notas e altura.
export function elencoDe(T) {
  const P = formationOf(T.formation).map((s, slot) => ({ slot, role: s.role, homeZ: s.z, name: (T.names || [])[slot] || '' }));
  rollSquad(makeRng(sementeDe(T)), P, T.ratings);
  return P;
}

// Os n de quem se vai falar: os melhores no que cada um faz de melhor, cada um de um jeito.
export function destaquesDe(T, n = 3) {
  const L = elencoDe(T).map((p) => { const N = notasDe(p); return { ...p, jeito: perfilDe(p), nota: N[0], peso: N[0].nota + 0.5 * N[1].nota }; }).filter((p) => p.jeito && p.name).sort((a, b) => b.peso - a.peso), out = [];
  for (const p of L) if (out.length < n && !out.some((q) => q.jeito === p.jeito)) out.push(p);
  return out;
}

// Time completo, com os campos que faltarem preenchidos. Sem time, o padrão de
// sempre (cores de config.TEAMS, 4-4-2 e sem notas: todos os atributos em 0,5).
export function normalizeTeam(t, i) {
  const base = TEAMS[i] || TEAMS[0];
  if (!t) {
    return { id: i === 0 ? 'casa' : 'fora', name: base.name, short: base.short,
      kit: { shirt: base.shirt, shorts: base.shorts, socks: base.socks ?? base.shirt, gk: base.gk },
      formation: '4-4-2', ratings: null };
  }
  return { ...t, formation: FORMATIONS[t.formation] ? t.formation : '4-4-2', ratings: t.ratings || null };
}

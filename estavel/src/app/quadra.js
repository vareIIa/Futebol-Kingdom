// A partida de quadra a partir do que se escolheu: quem joga, com que camisa e por quem. A
// mesma contra a IA e online: quem cria a sala descreve a partida inteira e manda pronta
// (docs/multiplayer.md, seções 5 e 7).
//
//   E = { modo, lugar, hora, regra: { gols, tempo, moral }, nivel, juntos, rival,
//         gente: [{ nome, craque, time, uniforme, clube }] }
//   gente    um ou dois humanos. Dois e `juntos`: os dois no time do primeiro, contra `rival`
//   craque   o personagem criado (data/craques.js) ou null: joga a estrela do time
//   uniforme 'auto' | 'kit' | 'alt' · clube: os dados do time que vieram da outra máquina
//   rival    id do time da IA, quando não há humano do outro lado · rivalClube: os dados dele na máquina do dono
import { QUADRA } from '../sim/squad.js';
import { modoDe } from '../data/campos.js';
import { teamById, colorDistance } from '../data/teams.js';
import { clubSquad } from '../career/index.js';
import { POS } from '../career/positions.js';
import { naPartida } from '../data/craques.js';
import { newSeed } from './session.js';

// A cor de cada humano, no lobby e em cima do boneco.
export const CORES = ['#ffd23f', '#3fc8ff'];

const LINE = { DF: 'defense', MF: 'midfield', FW: 'attack' };
const ACIMA = 5;    // quanto o personagem fica acima da linha do time: aparece, sem carregar os outros
const DUELO = 84;   // no mano a mano só há ele: a nota é a mesma para os dois
const CLASH = 200;  // camisas mais parecidas que isto se confundem de longe

// Quem vai: o melhor de cada função, pelas vagas da quadra. Os personagens entram na vaga da
// função deles (ou na que sobrar) e tiram o número de quem o usava.
function escala(T, lados, craques) {
  const vagas = QUADRA[`q${lados}`].map((s) => s.role), usados = new Set(), fora = clubSquad(T.id).squad.slice();
  const papel = (p) => (p.pos === 'GOL' ? 'GK' : POS[p.pos].role);
  const melhor = (role) => fora.filter((p) => !usados.has(p) && (role === 'GK') === (p.pos === 'GOL')).sort((a, b) => (papel(b) === role) - (papel(a) === role) || b.ovr - a.ovr)[0];
  const time = vagas.map((role) => { const p = melhor(role); usados.add(p); return p; }), donos = new Set();
  for (const c of craques) {
    const role = POS[c.pos].role, livre = (i) => vagas[i] !== 'GK' && !donos.has(i);
    let i = vagas.findIndex((r, k) => r === role && livre(k));
    if (i < 0) i = vagas.findIndex((r, k) => livre(k));
    donos.add(i);
    time[i] = naPartida(c, lados === 1 ? DUELO : Math.min(92, T.ratings[LINE[role]] + ACIMA));
  }
  // Número repetido: os personagens escolhem primeiro; quem chega depois pega o primeiro livre.
  const tomados = new Set();
  for (const i of new Set([...donos, ...time.keys()])) {
    let n = time[i].number;
    if (tomados.has(n)) for (n = 1; tomados.has(n) || time.some((p) => p.number === n); n++);
    tomados.add(n);
    if (n !== time[i].number) time[i] = { ...time[i], number: n };
  }
  return time;
}

// As duas camisas, sem se confundirem: quem visita troca primeiro.
export function camisas(a, b) {
  const quer = (g) => (g.uniforme === 'alt' && g.T.alt ? g.T.alt : g.T.kit), outra = (g) => (quer(g) === g.T.kit ? g.T.alt : g.T.kit) || g.T.kit;
  const d = (x, y) => colorDistance(x.shirt, y.shirt), pares = [[quer(a), quer(b)], [quer(a), outra(b)], [outra(a), quer(b)], [outra(a), outra(b)]];
  return pares.find(([x, y]) => d(x, y) >= CLASH) || pares.sort((p, q) => d(...q) - d(...p))[0];
}

export function descreve(E, seed = newSeed()) {
  const { lados } = modoDe(E.modo), dois = E.gente.length > 1, contra = dois && !E.juntos;
  const time = (g) => ({ T: g.clube || teamById(g.time), uniforme: g.uniforme || 'auto' });
  const A = time(E.gente[0]), B = contra ? time(E.gente[1]) : { T: E.rivalClube || teamById(E.rival), uniforme: 'auto' }, kits = camisas(A, B);
  const teams = [A, B].map(({ T }, i) => {
    const craques = E.gente.filter((g, n) => g.craque && (contra ? n === i : i === 0)).map((g) => g.craque);
    const squad = escala(T, lados, craques), { paisagem, stadium, intro, money, names, ...clube } = T;
    return { ...clube, kit: kits[i], squad, bench: [], captain: squad.reduce((m, p, k) => (p.ovr > squad[m].ovr ? k : m), 0) };
  });
  // O mesmo clube, ou o mesmo personagem, dos dois lados: a súmula conta pela identidade.
  const la = new Set(teams[0].squad.map((p) => p.id));
  teams[1].squad = teams[1].squad.map((p) => (la.has(p.id) ? { ...p, id: `${p.id}-b` } : p));
  return {
    seed, campo: `${E.modo}@${E.lugar}`, hora: E.hora, regra: { ...E.regra }, duration: E.regra.tempo || 240, difficulty: E.nivel || 'normal',
    teams, order: [0, 1], users: E.gente.map((g, n) => ({ team: contra ? n : 0, lock: null })),
    gente: E.gente.map((g, n) => ({ nome: g.nome, cor: CORES[n] })),
  };
}

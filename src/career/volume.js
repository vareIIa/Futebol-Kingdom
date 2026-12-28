// Jogado e simulado na mesma medida. Uma partida em campo dura de 3 a 15 minutos de
// verdade e a simulada conta noventa: um desarme no jogo curto vale por vários. Aqui se
// passa de uma medida para a outra; quem lê as contas de um jogo (treino, prática,
// objetivos) usa sempre o número de noventa minutos (linha.full).
//
// Médias por função a cada 90 minutos do relógio. Para medir de novo depois de mexer na
// simulação do campo: medir(360) e medir(360, { bot: true }) em tools/carreira.html.
import { Math } from '../core/mat.js';

const GROUP = { GOL: 0, ZAG: 1, LD: 2, LE: 2, VOL: 3, MC: 3, MEI: 4, PD: 5, PE: 5, ATA: 6 };
//                 GOL ZAG  LAT  MEIO MEI  PON  ATA
const SIM = {
  passes:        [21, 40, 41, 50, 41, 29, 21],
  passesOk:      [16, 32, 34, 41, 34, 24, 17],
  tackles:       [0, 2.1, 2.1, 2, 0.8, 0.65, 0.3],
  interceptions: [0, 1.8, 1.3, 1.3, 0.55, 0.4, 0.2],
  dribbles:      [0, 0.1, 1, 0.75, 1.9, 2.6, 1.1],
  shots:         [0, 0.3, 0.4, 0.9, 1.9, 2.1, 4],
  onTarget:      [0, 0.1, 0.12, 0.35, 0.8, 0.8, 1.7],
  keyPasses:     [0, 0.2, 1.05, 1.25, 2.5, 1.5, 0.7],
};
// Em campo, numa partida de seis minutos: companheiros e adversários da máquina...
const FIELD = {
  passes:        [1.9, 1.7, 11, 13, 11.6, 10, 9.7],
  passesOk:      [1.4, 1.6, 9.1, 12, 10.3, 9, 8.9],
  tackles:       [0, 0.1, 0.23, 0.45, 0.6, 0.7, 0.2],
  interceptions: [0, 0.3, 0.8, 0.95, 1.3, 1.5, 1.4],
  dribbles:      [0, 0, 0.05, 0.05, 0.05, 0.1, 0.1],
  shots:         [0, 0, 0.02, 0.22, 0.6, 0.32, 2.1],
  onTarget:      [0, 0, 0.02, 0.12, 0.3, 0.14, 1.05],
  keyPasses:     [0, 0.01, 0.7, 0.23, 0.5, 0.42, 0.5],
};
// ...e quem é controlado, que procura a bola e participa muito mais.
const MINE = {
  passes:        [1.9, 38, 30, 30, 25, 23, 18],
  passesOk:      [1.4, 30, 23, 23, 19, 18, 14],
  tackles:       [0, 5, 3, 4, 2.5, 2.5, 2],
  interceptions: [0, 1.5, 1, 1.8, 1, 0.7, 0.3],
  dribbles:      [0, 0.3, 0.8, 0.8, 1.5, 2, 1.2],
  shots:         [0, 0.2, 0.3, 0.8, 1.6, 1.5, 3],
  onTarget:      [0, 0.1, 0.1, 0.4, 0.9, 0.9, 1.7],
  keyPasses:     [0, 0.1, 0.3, 0.8, 1.2, 0.9, 0.9],
};
const REF = 360, KM = 10.5 / 1.65, KM_GK = 4.6 / 0.44; // metros em seis minutos → km em noventa

// Quanto se espera de uma função numa partida em campo inteira, já na duração escolhida.
export const usualOf = (key, pos, duration, mine) => (mine ? MINE : FIELD)[key][GROUP[pos]] * (duration / REF);

// Gols por partida crescem com a duração: no jogo longo cada um vale um pouco menos.
export const goalWorth = (duration) => Math.pow(REF / duration, 0.6);

// Contas de campo viradas em noventa minutos. A folga (+1) segura o exagero de quem fez um
// lance num jogo em que o normal é nenhum; o teto é o dobro da média da função.
export function fromField(q, pos, duration, mine) {
  const g = GROUP[pos], k = q.minutes / 90, out = { minutes: q.minutes };
  for (const key in SIM) {
    const usual = usualOf(key, pos, duration, mine) * k, full = SIM[key][g] * k;
    out[key] = full * Math.min(2, (q[key] + 1) / (usual + 1));
  }
  out.goals = q.goals * goalWorth(duration); out.assists = q.assists * goalWorth(duration);
  out.distance = (q.distance / 1000) * (REF / duration) * (g ? KM : KM_GK);
  return out;
}

// O caminho de volta: o jogo simulado do personagem mostra os números que uma partida em
// campo daquela duração costuma ter, e o objetivo vale o mesmo nos dois.
export function toField(q, pos, duration, mine, r) {
  const g = GROUP[pos], out = {};
  for (const key in SIM) out[key] = SIM[key][g] ? Math.floor(q[key] * (usualOf(key, pos, duration, mine) / SIM[key][g]) + r()) : 0;
  out.onTarget = Math.max(q.goals, out.onTarget); out.shots = Math.max(out.onTarget, out.shots);
  out.passesOk = Math.min(out.passes, out.passesOk); out.keyPasses = Math.max(q.assists, out.keyPasses);
  return out;
}

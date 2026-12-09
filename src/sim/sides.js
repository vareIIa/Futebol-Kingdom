// Lado de ataque de cada time. Fica num módulo próprio porque desenho, câmera e
// IA chamam attackDir(team) sem ter a partida em mãos. A partida acerta o lado a
// cada passo (troca de campo no intervalo); fora dela vale o primeiro tempo.
let swapped = false;

// +1: o time ataca o gol de +x; -1: o de -x.
export const attackDir = (team) => ((team === 0) !== swapped ? 1 : -1);

export function setSidesSwapped(v) { swapped = !!v; }

// Quem aparece na vitrine: monta o boneco de showcase.show() a partir de um time.
import { clubSquad } from '../career/index.js';

// O capitão, o mesmo que entra em campo: o do elenco que o time já traz ou o do clube.
export function captain(team, more = {}) {
  const T = team.squad ? team : clubSquad(team.id), who = T.squad[T.captain];
  return { look: who.look, kit: team.kit, number: who.number, name: who.name, height: who.height, ...more };
}

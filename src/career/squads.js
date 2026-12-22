// Elencos da partida rápida: os titulares e reservas com que toda carreira começa, já
// no formato da partida (docs/contrato.md, "Time e elenco na partida").
import { TEAM_DB, teamById } from '../data/teams.js';
import { slotsOf } from './positions.js';
import { START_YEAR, castClubs } from './world.js';
import { autoLineup, validFormation, STYLES } from './lineup.js';
import { matchPlayer } from './players.js';

let world = null;
const ready = new Map();

// Um mundo só com os elencos: sem tabela, contratos nem livres, sai em poucos milissegundos.
function castWorld() {
  const c = { year: START_YEAR, nextId: 1, clubs: Object.fromEntries(TEAM_DB.map((T) => [T.id, { formation: T.formation, squad: [], captain: null }])), players: {} };
  castClubs(c);
  return c;
}

// Vaga de quem leva a braçadeira; sem ele em campo, o zagueiro da vaga 2.
export const captainSlot = (squad, id) => { const i = squad.findIndex((p) => p && p.id === id); return i > 0 ? i : 2; };

// { squad, bench, tactics, captain } do clube na formação pedida (a do clube, se não vier).
// Montado uma vez por clube e formação: quem for mudar alguém copia antes.
export function clubSquad(clubId, { formation = '' } = {}) {
  const T = teamById(clubId), F = validFormation(formation) ? formation : T.formation, key = `${clubId} ${F}`;
  if (!ready.has(key)) {
    const c = (world ||= castWorld()), L = autoLineup(c, clubId, { formation: F });
    const squad = slotsOf(F).map((s, i) => matchPlayer(c.players[L.slots[i]], s.pos));
    ready.set(key, { squad, bench: L.bench.map((id) => matchPlayer(c.players[id])), tactics: { ...STYLES[T.style].tactics }, captain: captainSlot(squad, c.clubs[clubId].captain) });
  }
  return ready.get(key);
}

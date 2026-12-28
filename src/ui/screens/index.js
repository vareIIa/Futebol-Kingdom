// Telas gerais do jogo. Cada arquivo registra as suas no flow; as da carreira e da
// criação entram do mesmo jeito, e o menu principal as mostra se flow.has(nome).
// app é o que as telas podem pedir ao jogo (main.js).
import { registerHome } from './home.js';
import { registerQuick } from './quick.js';
import { registerOptions } from './options.js';
import { registerMatch } from './match.js';
import { registerTeam } from './team.js';
import { registerCraque } from './craque/index.js';
import { registerClube } from './clube/index.js';
import { registerOnline } from './online/index.js';
import { registerCarreira } from './carreira/index.js';

export function registerScreens(flow, app) {
  registerHome(flow, app);
  registerQuick(flow, app);
  registerOptions(flow, app);
  registerMatch(flow, app);
  registerTeam(flow, app);
  registerCraque(flow, app);
  registerClube(flow, app);
  registerOnline(flow, app);
  registerCarreira(flow, app);
}

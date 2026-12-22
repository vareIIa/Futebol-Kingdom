// Carreira de técnico, e a simulação ao vivo que os dois modos usam.
//   central.js   a semana, em seis abas (semana, time, elenco, mercado, clube, campeonato)
//   mesa.js      negociação: contratar, emprestar, renovar · acoes.js: o resto, pela ficha
//   paradas.js   propostas pelos nossos, demissão e convites · clubes.js: escolher o clube
//   aovivo.js    a partida em texto
import { registerActions } from './acoes.js';
import { registerCentral } from './central.js';
import { registerComparar } from './elenco.js';
import { registerMesa } from './mesa.js';
import { registerParadas } from './paradas.js';
import { registerClubes } from './clubes.js';
import { registerLive } from './aovivo.js';

export function registerTecnico(flow, app, run) {
  registerActions(flow, app, run);
  registerCentral(flow, app, run);
  registerComparar(flow, app, run);
  registerMesa(flow, app, run);
  registerParadas(flow, app, run);
  registerClubes(flow, app, run);
  registerLive(flow, app, run);
}

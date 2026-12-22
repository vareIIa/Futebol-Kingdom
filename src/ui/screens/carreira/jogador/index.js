// Telas das paradas da carreira: as do jogador e as que os dois modos dividem (dia de
// jogo, pós-jogo, acontecimento e fim de temporada).
//   central.js   a semana, com uma aba por arquivo (semana, treino, voce, contrato, campeonato)
//   propostas.js ofertas, negociação e assinatura · papel.js o desenho do contrato
//   jogo.js      dia de jogo e peneira · posjogo.js · evento.js
//   festa.js     convocação, fim de temporada, aposentadoria e retrospectiva
import { registerCentral } from './central.js';
import { registerOffers } from './propostas.js';
import { registerDay } from './jogo.js';
import { registerAfter } from './posjogo.js';
import { registerEvent } from './evento.js';
import { registerParty } from './festa.js';

export function registerJogador(flow, app, run) {
  for (const register of [registerCentral, registerOffers, registerDay, registerAfter, registerEvent, registerParty]) register(flow, app, run);
}

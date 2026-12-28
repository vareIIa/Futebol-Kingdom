// Quadra contra a IA e jogo online: escolher modo e lugar, criar e achar sala, convidar.
// O caminho e os formatos estão em docs/multiplayer.md, seções 4 e 5.
//   abre.js     o cartaz do confronto enquanto a quadra monta      quadra.js   contra a máquina
//   entrada.js  criar, código, lista                               sala.js     o lobby
//   sessao.js   o estado da sala e o que viaja (sem tela)          regras.js   o que é válido nele
//   placar.js   súmula e revanche     carreira.js  a mesa da carreira em dupla
//   painel.js   quem está, convite e conversa, para a pausa e a carreira
//   fundo.js    a quadra e os bonecos atrás das telas              pecas.js, arte/   os cartazes
import { registerAbre } from './abre.js';
import { registerEntrada } from './entrada.js';
import { registerQuadra } from './quadra.js';
import { registerSala } from './sala.js';

export { abreCarreira } from './entrada.js';
export { abreConversa } from './painel.js';

export function registerOnline(flow, app) {
  registerAbre(flow, app);
  registerQuadra(flow, app);
  registerEntrada(flow, app);
  registerSala(flow, app);
}

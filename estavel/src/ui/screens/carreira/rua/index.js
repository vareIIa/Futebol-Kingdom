// Terra batida (docs/terra-batida.md): as telas da fase antes do contrato.
//   mural.js   a semana: o que jogar, treinar e descansar
//   dia.js     o jogo no bairro, antes e depois, e a taça
//   placar.js  o resumo da semana e os pontos de nível
//   feira.js   o que se compra no sábado · pecas.js  o que elas dividem
import { registerMural } from './mural.js';
import { registerDiaDeRua } from './dia.js';
import { registerPlacar } from './placar.js';
import { registerFeira } from './feira.js';

export function registerRua(flow, app, run) {
  registerMural(flow, app, run);
  registerDiaDeRua(flow, app, run);
  registerPlacar(flow, app, run);
  registerFeira(flow, app, run);
}

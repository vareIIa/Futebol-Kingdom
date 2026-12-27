// Carreira: a porta de entrada e o registro das telas. O andamento fica em nucleo.js e
// as peças comuns em pecas.js.
//   entrada.js     as seis vagas e o começo de uma carreira nova
//   jogador/       paradas da carreira de jogador e as que os dois modos dividem
//   vida/          a vida fora de campo: cenas da história, cidade, celular, lojas e a casa
//   tecnico/       paradas da carreira de técnico · consultas/ tabela, calendário, fichas
import { createRun } from './nucleo.js';
import { registerEntrada } from './entrada.js';
import { registerJogador } from './jogador/index.js';
import { registerVida } from './vida/index.js';
import { registerTecnico } from './tecnico/index.js';
import { registerConsultas } from './consultas/index.js';

export function registerCarreira(flow, app) {
  const run = createRun(flow, app);
  app.career = run; // para depurar: __game.app.career
  registerEntrada(flow, app, run);
  registerJogador(flow, app, run);
  registerVida(flow, app, run);
  registerTecnico(flow, app, run);
  registerConsultas(flow, app, run);
}

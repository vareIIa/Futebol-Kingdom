// Carreira: a porta de entrada e o registro das telas. O andamento fica em nucleo.js e
// as peças comuns em pecas.js.
//   entrada.js     as seis vagas e o começo de uma carreira nova
//   jogador/       paradas da carreira de jogador e as que os dois modos dividem
//   rua/           a fase antes do contrato: o mural da semana, o jogo no bairro, a feira
//   vida/          a vida fora de campo: cenas da história, cidade, celular, lojas e a casa
//   tecnico/       paradas da carreira de técnico · consultas/ tabela, calendário, fichas
//   dupla/         o que muda quando a carreira é de dois, pela rede
import { createRun } from './nucleo.js';
import { registerEntrada } from './entrada.js';
import { registerJogador } from './jogador/index.js';
import { registerRua } from './rua/index.js';
import { registerVida } from './vida/index.js';
import { registerTecnico } from './tecnico/index.js';
import { registerConsultas } from './consultas/index.js';
import { registerDupla } from './dupla/index.js';

export function registerCarreira(flow, app) {
  const run = createRun(flow, app);
  app.career = run; // para depurar: __game.app.career
  registerEntrada(flow, app, run);
  registerJogador(flow, app, run);
  registerRua(flow, app, run);
  registerVida(flow, app, run);
  registerTecnico(flow, app, run);
  registerConsultas(flow, app, run);
  registerDupla(flow, app, run);
}

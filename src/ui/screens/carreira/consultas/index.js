// Consultas da carreira, iguais para jogador e técnico. Cada uma abre com flow.go e
// volta para onde estava:
//   car-tabela { tab: 'D1' | 'D2' | 'CUP' | 'gols' } · car-calendario { id } · car-clube { id }
//   car-jogador { id } · car-noticias { at } · car-historico · car-sumula { fixture }
import { registerTabela } from './tabela.js';
import { registerCalendario } from './calendario.js';
import { registerClube } from './clube.js';
import { registerFicha } from './ficha.js';
import { registerJornal } from './jornal.js';
import { registerHistorico } from './historico.js';

export function registerConsultas(flow, app, run) {
  registerTabela(flow, app, run);
  registerCalendario(flow, app, run);
  registerClube(flow, app, run);
  registerFicha(flow, app, run);
  registerJornal(flow, app, run);
  registerHistorico(flow, app, run);
}

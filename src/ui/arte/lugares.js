// Os lugares da história e da cidade, desenhados por código no traço de traco.js.
//   pintaLugar(g, W, H, { id, hora, paisagem, semente, ...o que o lugar pedir })
// Cada lugar é uma função (T, c, p) → nada. Regras de composição:
//   · os bonecos ficam no meio, de x 450 a 1150: ali só fundo calmo, sem objeto importante;
//   · a faixa de fala cobre de y 690 para baixo;
//   · três planos (longe, meio, perto) e uma coisa só que conta de quem é o lugar.
// O desenho mora em lugares/, por assunto; o que se repete, em lugares/pecas.js.
import { folha, paletaDe } from './traco.js';
import { BAIRRO } from './lugares/bairro.js';
import { CIDADE } from './lugares/cidade.js';
import { CLUBE } from './lugares/clube.js';
import { COMERCIO } from './lugares/comercio.js';
import { PASSEIO } from './lugares/passeio.js';
import { TERRA } from './lugares/terra.js';

export const LUGARES = { ...BAIRRO, ...CIDADE, ...CLUBE, ...COMERCIO, ...PASSEIO, ...TERRA };

export function pintaLugar(g, W, H, p) {
  const c = paletaDe(p.hora || 'manha'), T = folha(g, W, H, c, p.semente || 1);
  LUGARES[p.id](T, c, p);
  T.gasto();
}

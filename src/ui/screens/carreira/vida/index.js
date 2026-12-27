// A vida fora de campo da carreira de jogador.
//   cena.js     as cenas da história · elenco.js quem aparece nelas
//   cidade.js   a aba do mapa, na central · lugar.js o que se faz em cada lugar dele
//   jogo.js     os programas que se jogam · jogo-kart.js... a ficha de cada um
//   celular.js  a aba do aparelho, na central
//   loja.js     casa, carro, celular e projetos · armario.js roupa (loja e guarda-roupa)
//   barbearia.js corte, cor e barba
//   comum.js    as peças que essas telas dividem
import { registerCena } from './cena.js';
import { registerLugar } from './lugar.js';
import { registerJogo } from './jogo.js';
import { registerLoja } from './loja.js';
import { registerArmario } from './armario.js';
import { registerBarbearia } from './barbearia.js';

export function registerVida(flow, app, run) {
  for (const register of [registerCena, registerLugar, registerJogo, registerLoja, registerArmario, registerBarbearia]) register(flow, app, run);
}

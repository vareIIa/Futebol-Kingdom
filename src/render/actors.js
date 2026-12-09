// Visual dos jogadores e da bola (fachada). Só lê o estado da simulação — nunca altera.
//
// O conteúdo está em src/render/anim/:
//   view.js        PlayerView: junta as camadas
//   rig.js         esqueleto, uniforme, cinemática das pernas
//   locomotion.js  passada com pés plantados, espera parada
//   layers.js      mistura das camadas e inércia (peso)
//   contact.js     pés na bola, altura do quadril, pé de apoio
//   gestures/      chute, drible, defesa, goleiro, jogo aéreo, comemoração
//   ball.js        BallView
// Trocar por modelos com captura de movimento significa reescrever só anim/,
// sem tocar na simulação.
export { PlayerView } from './anim/view.js';
export { BallView } from './anim/ball.js';

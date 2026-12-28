// Catálogo da comemoração do gol: os gestos, o botão de cada um e de que lado a câmera
// está. Só dados e contas puras, lidos pela simulação (celebration.js), pelo desenho
// (render/anim/gestures/celebrate.js), pela câmera (app/festa-cam.js) e pela tela de criação do
// personagem. Os botões estão escritos em ui/controls.js (Opções, Controles); na tela do jogo, nunca.
import { Math } from '../core/mat.js';
import { HW, QUADRA } from './campo.js';
import { clamp } from './util.js';

// modo:  'solto'   da cintura para cima: vale correndo, andando ou parado
//        'parado'  freia, vira para a câmera e faz
//        'desliza' embala, cai de joelhos e escorrega
//        'salta'   sobe girando e pousa de frente para a câmera
//        'junto'   com um companheiro ou com a turma (celebration-mates.js)
// dura:  quanto leva (s). solta: a partir de quando o direcional já o interrompe (s).
// chao:  termina no gramado (de joelhos, sentado): para sair dele é preciso levantar.
export const GESTOS = {
  aviao: { nome: 'Avião', modo: 'solto', dura: 4.5 },
  soco: { nome: 'Soco no ar', modo: 'solto', dura: 1.7 },
  ceu: { nome: 'Aponta para o céu', modo: 'solto', dura: 3 },
  abraco: { nome: 'Chama a galera', modo: 'solto', dura: 2.6 },
  escudo: { nome: 'Bate no escudo', modo: 'solto', dura: 2.8 },
  ouvido: { nome: 'Ouve a torcida', modo: 'solto', dura: 3 },
  silencio: { nome: 'Pede silêncio', modo: 'solto', dura: 2.6 },
  coracao: { nome: 'Coração', modo: 'solto', dura: 2.8 },
  joelho: { nome: 'Deslize de joelhos', modo: 'desliza', dura: 99, solta: 0.5, chao: true },
  salto: { nome: 'Salto com giro', modo: 'salta', dura: 2.4, solta: 0.5 },
  arqueiro: { nome: 'Arco e flecha', modo: 'parado', dura: 2.5, solta: 0.6 },
  maestro: { nome: 'Maestro', modo: 'parado', dura: 3.6, solta: 0.5 },
  pipa: { nome: 'Empina pipa', modo: 'parado', dura: 3.4, solta: 0.5 },
  danca: { nome: 'Dancinha', modo: 'parado', dura: 9, solta: 0.5 },
  remada: { nome: 'Remada', modo: 'parado', dura: 7, solta: 0.9, chao: true },
  grupo: { nome: 'Abraço em grupo', modo: 'junto', dura: 3.6, solta: 0.6 },
  peitada: { nome: 'Peitada', modo: 'junto', dura: 1.25 },
  toca: { nome: 'Toca aqui', modo: 'junto', dura: 1.3 },
  cavalinho: { nome: 'Nas costas', modo: 'junto', dura: 5 },
};
export const nomeDoGesto = (k) => (GESTOS[k] ? GESTOS[k].nome : '');

// As que um personagem pode ter como dele (player.celebration), na ordem da tela de criação.
export const CELEBRATIONS = ['aviao', 'joelho', 'salto', 'soco', 'ceu', 'coracao', 'abraco', 'escudo', 'ouvido', 'silencio', 'arqueiro', 'maestro', 'pipa', 'remada', 'danca']
  .map((id) => ({ id, label: GESTOS[id].nome }));
const IDS = CELEBRATIONS.map((c) => c.id);

// A comemoração de cada um: a escolhida no personagem ou, sem ela, uma que sai de quem ele é
// (pid) e não muda de gol para gol.
export function marcaDe(p) {
  if (IDS.includes(p.celebration)) return p.celebration;
  let h = 2166136261;
  for (const c of String(p.pid)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return IDS[((h ^ (h >>> 13)) >>> 0) % IDS.length];
}

// Os botões: sozinhos ou com um dos de cima segurado. Ordem: passe, chute, lançamento, profundidade.
// 'marca' é a comemoração do próprio jogador.
export const BOTOES = [
  { com: '', nome: '', tem: ['marca', 'joelho', 'aviao', 'salto'] },
  { com: 'chip', nome: 'Torcida', tem: ['ouvido', 'silencio', 'escudo', 'maestro'] },
  { com: 'finesse', nome: 'Com o time', tem: ['grupo', 'peitada', 'toca', 'cavalinho'] },
  { com: 'close', nome: 'Farra', tem: ['danca', 'arqueiro', 'pipa', 'remada'] },
];
// Analógico direito (no teclado, WASD com U), na direção da tela.
export const ANALOGICO = { cima: 'ceu', direita: 'coracao', baixo: 'soco', esquerda: 'abraco' };
// O gesto do botão i no nível n para o jogador p.
export function gestoDoBotao(p, n, i) {
  const k = BOTOES[n].tem[i];
  if (k !== 'marca') return k;
  const m = marcaDe(p);
  return BOTOES[0].tem.includes(m) ? 'soco' : m; // (a dele já está em outro botão)
}

// Os dois passos da máquina: mudar de fase e trocar de gesto (k: '' solta o que havia). m: a partida
// (null: sem avisar, para o parceiro de quem já avisou).
export const fase = (p, f) => { p.celebPhase = f; p.celebF = 0; };
export function gesto(m, p, k, s = 0) {
  p.celebKind = k; p.celebS = s; p.celebD = k ? GESTOS[k].dura : 0; p.celebN++;
  if (k && m) m.events.push({ type: 'celebra', kind: k, fase: 'comeca', id: p.id, team: p.team });
}

// De que lado de quem comemora em (x, z) a câmera fica: o ângulo, no campo, dele para ela. A
// da transmissão é do lado +z, um pouco para o meio do campo; perto daquela lateral não cabe
// ninguém do lado de fora, e ela dá a volta para dentro. lado: a ponta do campo em que foi o gol.
// (Os gestos parados e a meia roda dos companheiros usam o mesmo ângulo.)
export const CAM_D = 8.2;
export function ladoDaCamera(x, z, lado) {
  const cabe = (HW + (QUADRA ? 1.8 : 3.4) - z) / CAM_D, s = cabe / Math.pow(1 + Math.pow(Math.max(0, cabe) / 0.95, 6), 1 / 6);
  const a = Math.asin(clamp(s, 0.12, 0.95));
  return Math.atan2(Math.sin(a), -lado * Math.cos(a));
}

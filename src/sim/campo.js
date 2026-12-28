// As medidas do campo em jogo, para a simulação inteira. São ligações vivas: quem importa
// HL, HW... lê sempre o campo em uso, e usaCampo() troca todos de uma vez. A partida chama no
// começo de cada passo (match.js): duas partidas em campos diferentes não se atrapalham.
//
// HL, HW: meio comprimento e meia largura · GHW, GH, GD: gol (meia boca, altura, fundo) ·
// BOX, BOXW: área (fundo, meia largura) · SIX, SIXW: a pequena · RAIO: círculo central ·
// MARCA: pênalti · DIST: distância na cobrança · PAREDE: a bola volta na beira, não sai ·
// QUADRA: time pequeno · CHUTE, ALCANCE, MAO: escala da quadra (campos.js).
import { Math } from '../core/mat.js';
import { BALL } from '../config.js';
import { ESTADIO } from '../data/campos.js';

const GRAMA = { ...BALL };
export let CAMPO = null, HL, HW, GHW, GH, GD, BOX, BOXW, SIX, SIXW, RAIO, MARCA, DIST, PAREDE, QUADRA, CHUTE, ALCANCE, MAO;

export function usaCampo(c) {
  if (c === CAMPO) return;
  CAMPO = c;
  HL = c.halfLength; HW = c.halfWidth;
  GHW = c.goalHalfWidth; GH = c.goalHeight; GD = c.goalDepth;
  BOX = c.boxDepth; BOXW = c.boxHalfWidth; SIX = c.sixDepth; SIXW = c.sixHalfWidth;
  RAIO = c.centerRadius; MARCA = c.penaltySpot; DIST = c.distancia;
  PAREDE = c.borda === 'parede'; QUADRA = c.pequeno;
  CHUTE = c.escala.chute; ALCANCE = c.escala.alcance; MAO = c.escala.mao;
  Object.assign(BALL, GRAMA, c.bola);
}

// (x, z) está dentro da área do gol que fica do lado `s` (-1 ou 1)? No campo ela é o retângulo;
// na quadra, o "D" pintado no chão: BOX metros em volta da boca do gol.
export function naArea(x, z, s) {
  if (!QUADRA) return x * s > HL - BOX && Math.abs(z) < BOXW;
  return Math.hypot(Math.max(0, HL - x * s), Math.max(0, Math.abs(z) - GHW)) < BOX;
}
usaCampo(ESTADIO);

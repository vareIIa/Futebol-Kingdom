// Que passe é este. Cada um sai de uma parte do pé, com um efeito e num tempo: a chapa de
// sempre, a chapa enroscada, os três dedos, o tapa de quem toca de primeira, o calcanhar, a
// fatiada forte, o peito de pé tenso, o lançamento fatiado, a cavada por cima da defesa e os
// cruzamentos (enroscado, tenso, virando a bola da linha de fundo, de três dedos e parado). A
// escolha vem da situação (para que lado do corpo e a que distância vai a bola, com que pé,
// quem está no meio da linha, se ela acabou de chegar) e de um acaso do próprio lance: aqui
// não se sorteia, então o gerador da partida não muda. A mira conta com o efeito (kicks.js,
// rollFor); o desenho lê o nome em p.kickFam (render/anim/gestures/kick.js).
import { Math } from '../core/mat.js';
import { acaso } from './after.js';
import { angleDiff, clamp } from './util.js';

// wind: preparo do humano, que já corre com o botão apertado (s); windIA: o de quem está livre
// e fora do controle; follow: continuação. giro: efeito (rad/s; + sai da parte de fora do pé, −
// da de dentro). sobe: velocidade para cima com que ela sai (m/s). top: giro para a frente (−
// para trás). erro: quanto o gesto é mais difícil que a chapa. arma: a perna vem lá de trás; mesmo
// no toque curto do botão o balanço sai inteiro, e espera a passada levá-la até lá.
export const FAMILIAS = {
  chapa: { wind: 0.1, windIA: 0.15, follow: 0.28, giro: -6, sobe: 0, top: 0, erro: 1 },
  tapa: { wind: 0.06, windIA: 0.083, follow: 0.22, giro: 0, sobe: 0, top: 0, erro: 1 },
  curva: { wind: 0.12, windIA: 0.183, follow: 0.34, giro: -44, sobe: 0.4, top: 0, erro: 1.12 },
  trivela: { wind: 0.1, windIA: 0.15, follow: 0.3, giro: 44, sobe: 0.4, top: 0, erro: 1.3 },
  calcanhar: { wind: 0.15, windIA: 0.2, follow: 0.3, giro: 0, sobe: 0, top: 0, erro: 1.6 },
  fatiado: { wind: 0.14, windIA: 0.2, follow: 0.38, giro: -28, sobe: 1.5, top: -4, erro: 1.2, arma: true },
  tenso: { wind: 0.12, windIA: 0.183, follow: 0.32, giro: -5, sobe: 0.6, top: 0, erro: 1.1 },
  longa: { wind: 0.12, windIA: 0.217, follow: 0.4, giro: -32, sobe: 0, top: -12, erro: 1, arma: true },
  cavada: { wind: 0.1, windIA: 0.167, follow: 0.32, giro: 0, sobe: 0, top: -9, erro: 1 },
  // (O giro dos cruzamentos é o do voo pedido, CROSS; daqui só sai o lado.)
  cruzada: { wind: 0.13, windIA: 0.217, follow: 0.44, giro: -32, sobe: 0, top: 0, erro: 1, arma: true },
  cruztensa: { wind: 0.12, windIA: 0.2, follow: 0.38, giro: -20, sobe: 0, top: 0, erro: 1, arma: true },
  cruzvirada: { wind: 0.13, windIA: 0.217, follow: 0.44, giro: -32, sobe: 0, top: 0, erro: 1.1, arma: true },
  cruzfora: { wind: 0.11, windIA: 0.183, follow: 0.36, giro: 32, sobe: 0, top: 0, erro: 1.2, arma: true },
  cruzparada: { wind: 0.14, windIA: 0.25, follow: 0.42, giro: -32, sobe: 0, top: 0, erro: 1, arma: true },
};
export const RETO = { giro: 0, sobe: 0, top: 0 };
const EF = { giro: 0, sobe: 0, top: 0 };

// O efeito do passe de p, já com o lado do pé.
export function efeitoDe(p) {
  const F = FAMILIAS[p.kickFam];
  if (!F) return RETO;
  EF.giro = F.giro * (p.kickFoot === 1 ? 1 : -1); EF.sobe = F.sobe; EF.top = F.top;
  return EF;
}

const LONGE = 27;         // lançamento daqui em diante (m) é fatiado
const CALC = 2.1;         // alvo mais para trás que isto (rad) sai de calcanhar...
const CALC_D = 13;        // ...até esta distância (m)
const DE_PRIMEIRA = 0.3;  // dominou há menos que isto (s): o passe é um tapa
// Até onde a perna alcança o alvo sem o corpo se virar (rad): cruzando o corpo, para fora do
// pé, de três dedos e numa batida que pede o corpo atrás da bola.
const ALCANCA = { cruza: 1.5, fora: 1.15, trivela: 1.5, batida: 1.05, cruzada: 1.4 };

// Quem está no meio da linha do passe: para que lado a bola tem de girar para passar por fora
// dele (+1 curva para a direita, saindo pela esquerda; −1 o contrário; 0 linha livre).
function contorna(m, p, ox, oz, dx, dz, d) {
  let e0 = 9, pior = 0;
  for (const q of m.players) {
    if (q.team === p.team || q.sentOff) continue;
    const rx = q.x + q.vx * 0.3 - ox, rz = q.z + q.vz * 0.3 - oz, u = (rx * dx + rz * dz) / (d * d);
    if (u < 0.2 || u > 0.85) continue;
    const e = (rz * dx - rx * dz) / d;
    if (Math.abs(e) < e0) { e0 = Math.abs(e); pior = e; }
  }
  return e0 < 1.7 ? (pior >= 0 ? 1 : -1) : 0;
}

// Quanto custa passar com o pé foot: o ruim, a bola do outro lado do corpo, o alvo para fora
// dele (o outro cruza com a parte de dentro) ou cruzado demais. No cruzamento o último passo é
// largo e alcança a bola do outro lado, e bater de três dedos é a exceção.
function custoDoPe(p, foot, ang, lado, cruza) {
  const sg = foot ? 1 : -1, para = ang * sg, bom = p.foot === 'L' ? 0 : 1;
  return (foot === bom ? 0 : 0.15 + 0.9 * (1 - (p.weakFoot == null ? 0.6 : p.weakFoot))) + 4 * Math.max(0, -sg * lado - (cruza ? 0.18 : 0.06))
    + (cruza ? 1.3 : 1) * Math.max(0, para - (cruza ? 0.3 : 0.5)) + 0.9 * Math.max(0, -para - 1.6);
}

// A parte do pé, dado o pé. o: { alto, cava, forte, ang (alvo em relação ao corpo), d, f (bola à
// frente), v (velocidade dele), lado (contorna), morta (bola parada), humano, tec, desde, tab (tabela),
// cruza ('' | 'high' | 'near') }
function familia(m, p, foot, o) {
  const sg = foot ? 1 : -1, para = o.ang * sg, a = Math.abs(o.ang), r = (k) => acaso(m, p, k);
  if (o.cruza) return o.morta || o.v < 2 ? 'cruzparada' : para > 0.3 ? 'cruzfora' : a > 1.45 ? 'cruzvirada' : o.cruza === 'near' ? 'cruztensa' : 'cruzada';
  if (o.alto) return o.d > LONGE ? 'longa' : o.cava ? 'cavada' : '';
  if (o.forte) return o.humano || r(11) < 0.6 ? 'fatiado' : 'tenso';
  if (a > CALC && o.d < CALC_D && o.f > 0 && o.f < 0.48 && o.v < 6.8 && !o.morta && (o.humano || r(12) < 0.6 * o.tec - 0.05)) return 'calcanhar';
  const g = o.lado * sg, longe = o.d > 10;
  if (g < 0 && longe && a < 1.5) return 'curva';
  if (g > 0 && longe && para > -0.5 && para < 1.4 && r(13) < 0.2 + o.tec) return 'trivela';
  if (para > 0.55 && para < ALCANCA.trivela && o.d > 4.5 && o.d < 26 && !o.morta && r(13) < 0.25 + 0.7 * o.tec) return 'trivela';
  if ((o.tab || o.desde < DE_PRIMEIRA) && o.d < 16 && a < 1.5) return 'tapa';
  if (o.d > 14 && para < -0.2 && a < 1.3 && r(14) < 0.15 + 0.5 * o.tec) return 'curva';
  return 'chapa';
}

// Escolhe pé e família para o passe que sai de onde a bola está, para a última mira feita
// (kicks.js, mirou), e preenche p.kickFoot, p.kickWeak e p.kickFam. opt: { driven, alto }. T: o
// toque que a condução já combinou (null: qualquer pé). vem: a bola ainda a caminho, onde ela
// vai estar no toque ({ x, z } no mundo; f, s em relação ao corpo). Devolve quanto o corpo ainda
// tem de se virar para a perna alcançar o alvo (rad; 0 = já dá).
export function escolhePasse(m, p, kind, opt, T = null, vem = null) {
  const b = vem || m.ball, { f, s: lado } = vem || m.noContato(p);
  const dx = m.miraX - b.x, dz = m.miraZ - b.z, d = Math.hypot(dx, dz) || 1, bom = p.foot === 'L' ? 0 : 1;
  const o = {
    alto: kind === 'lob' || !!opt.alto, cava: !!opt.alto, forte: !!opt.driven, d, ang: angleDiff(p.facing, Math.atan2(dz, dx)), f, v: p.speed,
    morta: !!m.deadBall, desde: vem ? 0 : m.time - (m.ownSince || 0), lado: d > 10 && !vem ? contorna(m, p, b.x, b.z, dx, dz, d) : 0,
    humano: !!p.hum, tec: m.attr(p, 'passing'), tab: kind === 'pass' && !!opt.loft,
    cruza: kind === 'lob' && opt.tag === 'cross' ? opt.variant || 'high' : '',
  };
  const cE = custoDoPe(p, 0, o.ang, lado, o.cruza), cD = custoDoPe(p, 1, o.ang, lado, o.cruza), simples = (f) => f === 'chapa' || f === 'tapa';
  let foot = cD < cE || (cD === cE && bom === 1) ? 1 : 0, fam = familia(m, p, foot, o);
  // O pé que já vem para o toque serve, se o gesto não pede justo o outro.
  if (T && T.foot !== foot && Math.abs(cD - cE) < 0.5) {
    const outra = familia(m, p, T.foot, o);
    if (simples(fam) || outra === fam) { foot = T.foot; fam = outra; }
  }
  p.kickFoot = foot; p.kickFam = fam;
  p.kickWeak = foot !== bom && !simples(fam); // (um toque simples não conta como pé ruim)
  if (fam === 'calcanhar') return 0;
  const lim = o.cruza ? ALCANCA.cruzada : o.alto || o.forte ? ALCANCA.batida : o.ang * (foot ? 1 : -1) < 0 ? ALCANCA.cruza : fam === 'trivela' ? ALCANCA.trivela : ALCANCA.fora;
  return Math.max(0, Math.abs(o.ang) - lim);
}

// Quanto tempo ele aceita se virando antes de passar, se faltam falta rad (s). O humano espera menos.
export const tempoDeVirar = (falta, humano) => clamp(0.12 + 0.3 * falta, 0.15, humano ? 0.3 : 0.55);

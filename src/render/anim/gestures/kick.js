// Chute e passe gerados pela mecânica do gesto (não por poses fixas).
//
// Cada chute sai de parâmetros da situação — tipo, força, ângulo do alvo, pé,
// pé ruim, corrida, de onde a bola vem, estilo do jogador e um pouco de acaso —
// e é resolvido em três partes:
//  1. Contato. Onde a bola vai estar no instante em que sai (kickWind), qual
//     face do pé encosta (peito, parte de dentro, de fora, ponta) e em que ponto
//     da bola: a perna inteira é resolvida por cinemática inversa para essa face
//     ficar tangente à bola nesse instante. A pelve (e o giro da perna) miram a
//     face no alvo; no chute colocado a face fica torta em relação ao caminho do
//     pé, e é isso que dá o efeito.
//  2. Perna. Coxa e joelho seguem curvas com a sequência de dentro para fora
//     (chicote): a pelve gira primeiro, a coxa acelera e já está freando no
//     contato, o joelho estica cada vez mais rápido até logo antes do contato e
//     o pé ainda dá o último estalo. Depois a perna sobe, perde velocidade e
//     desce para pousar como o passo seguinte da corrida.
//  3. Corpo. O pé de apoio planta ao lado da bola (se já está no chão, o passo
//     em curso vira o apoio), a pelve gira em torno do quadril de apoio, o
//     tronco e os ombros giram ao contrário dela (o braço oposto abre no recuo e
//     vem para a frente e para dentro no contato), a cabeça fica na bola até
//     depois do contato. A altura do quadril sai do alcance da perna de apoio
//     (contact.js, com supportAt daqui).
import * as THREE from 'three';
import { BALL, MOVE, PLAYER, SIM_DT } from '../../../config.js';
import { angleDiff, clamp } from '../../../sim/util.js';
import { andaNoPasso } from '../../../sim/after.js';
import { FOOT, FS, IKO, LMAX, LegKin, SHIN, THIGH, TOE, inclina, lerp, smooth } from '../rig.js';
import { mola } from '../upper.js';
import { throwInPose } from './throwin.js';
import { BALL_VIS } from '../ball.js';

const R = BALL.radius;

// Chaves da pose que o chute controla por inteiro enquanto dura: a mistura de
// camadas (layers.js) não as suaviza de novo — o gerador já parte da pose em
// que o corpo estava e devolve à corrida no fim.
export const KICK_KEYS = ['thL', 'knL', 'thR', 'knR', 'hxL', 'hxR', 'hyL', 'hyR', 'anL', 'anR', 'amL', 'amR',
  'shL', 'elL', 'shR', 'elR', 'abd', 'abA', 'lean', 'roll', 'twist', 'yawP', 'sway', 'nod', 'fwdS', 'shift'];
const UPPER = ['shL', 'elL', 'shR', 'elR', 'abd', 'abA', 'lean', 'roll', 'twist', 'yawP', 'sway', 'nod', 'fwdS', 'shift'];

// Faces do pé, no referencial do tornozelo (x para a ponta, y para cima, z para
// a direita do pé direito): ponto da face e normal para fora. z é multiplicado
// pelo lado do pé (a parte de dentro do pé direito é -z, do esquerdo é +z). reta: encosta na
// altura do centro da bola.
export const FACES = {
  instep: { p: [0.13, 0.045, 0], n: [0, 1, 0] },   // peito do pé (cadarço)
  inside: { p: [0.06, 0, -0.055], n: [0, 0, -1], reta: true }, // parte de dentro
  outside: { p: [0.1, 0, 0.055], n: [0, 0, 1], reta: true },   // parte de fora
  toe: { p: [0.2, -0.012, 0], n: [1, 0, 0] },      // ponta, rente ao chão (cavadinha)
  dentro: { p: [0.1, 0.028, -0.045], n: [0, 0.62, -0.785] },   // entre o cadarço e a chapa (fatiada)
  fora: { p: [0.11, 0.028, 0.045], n: [0, 0.62, 0.785] },      // entre o cadarço e a parte de fora (três dedos)
  calcanhar: { p: [-0.06, 0, 0], n: [-1, 0, 0], reta: true },
};

// Arquétipos por tipo (força média). Ângulos em rad, distâncias em m.
//  face/pitch: face do pé e inclinação do pé no contato (null = tornozelo pela face);
//  thB/knB: coxa e joelho no recuo; thF: coxa no alto da continuação; knX: joelho
//  esticado depois do contato; rise: tempo até a perna parar de subir;
//  aj*: tornozelo (em relação à canela) no recuo, contato e continuação;
//  hy: giro da perna para fora (chapa); hxB/hxF: perna abrindo no recuo e
//  cruzando (ou abrindo) na continuação; pb/ps: pé de apoio atrás e ao lado da
//  bola; fs: quanto o pé de apoio fica à frente do quadril no contato; ks:
//  joelho de apoio cedendo; turnB/turnF: pelve recuando e girando depois;
//  lean*/roll: tronco; armS/armK: braço oposto e do lado do chute; headUp: cabeça
//  depois; salta: quanto o passo seguinte atrasa, parado e no pique (s, na força toda): a perna
//  passa e o corpo dá um salto curto atrás dela; tras: a bola sai para trás do corpo.
export const ARCH = {
  // Chute forte de peito de pé: recuo grande, chicote, corpo segue por cima da bola.
  shot: { face: 'instep', pitch: -1.4, thB: -0.85, knB: -2.0, thF: 1.4, knX: -0.12, rise: 0.16, ajB: -0.6, ajF: -0.55,
    hy: 0.1, hxB: 0.08, hxF: -0.1, pb: 0.14, ps: 0.27, fs: 0.3, ks: 0.45, turnB: 0.38, turnF: 0.4,
    leanB: 0.08, leanC: -0.14, leanF: -0.42, roll: 0.12, armS: 1.0, armK: 0.8, headUp: 0.12, whip: 1, salta: [0.03, 0.16] },
  // Colocado: parte de dentro, perna girada para fora sem chegar à chapa (a face
  // fica de lado em relação ao caminho do pé: efeito), corpo aberto e deitado
  // para longe da bola, a perna cruza o corpo na continuação.
  finesse: { face: 'inside', pitch: null, thB: -0.55, knB: -1.5, thF: 0.72, knX: -0.25, rise: 0.17, ajB: -0.1, ajC: 0.08, ajF: 0.02,
    hy: 0.9, hxB: 0.18, hxF: -0.5, pb: 0.16, ps: 0.3, fs: 0.18, ks: 0.3, turnB: 0.34, turnF: 0.45,
    leanB: 0.05, leanC: 0.06, leanF: 0.06, roll: 0.34, armS: 1.3, armK: 0.6, headUp: 0.18, whip: 0.85 },
  // Cavadinha: passo curto, pé por baixo, tornozelo travado, quase sem continuação,
  // corpo para trás no contato.
  chip: { face: 'toe', pitch: 0.1, thB: -0.45, knB: -1.45, thF: 0.55, knX: -0.4, rise: 0.07, ajB: -0.2, ajF: 0.1,
    hy: 0.12, hxB: 0.05, hxF: 0, pb: 0.2, ps: 0.24, fs: 0.18, ks: 0.3, turnB: 0.22, turnF: 0.12,
    leanB: 0.04, leanC: 0.12, leanF: 0.2, roll: 0.05, armS: 0.75, armK: 0.5, headUp: 0.45, whip: 0.8, stop: true },
  // Passe de chapa: pêndulo curto, perna bem girada para fora, pé travado.
  pass: { face: 'inside', pitch: null, thB: -0.38, knB: -1.1, thF: 0.55, knX: -0.3, rise: 0.11, ajB: 0, ajC: 0.12, ajF: 0.1,
    hy: 1.25, hxB: 0.08, hxF: 0.05, pb: 0.12, ps: 0.23, fs: 0.15, ks: 0.25, turnB: 0.2, turnF: 0.18,
    leanB: 0.03, leanC: -0.08, leanF: -0.08, roll: 0.07, armS: 0.5, armK: 0.35, headUp: 0.2, whip: 0.55 },
  through: { face: 'inside', pitch: null, thB: -0.45, knB: -1.2, thF: 0.65, knX: -0.28, rise: 0.12, ajB: 0, ajC: 0.1, ajF: 0.06,
    hy: 1.15, hxB: 0.08, hxF: 0.05, pb: 0.12, ps: 0.24, fs: 0.16, ks: 0.27, turnB: 0.24, turnF: 0.24,
    leanB: 0.03, leanC: -0.1, leanF: -0.1, roll: 0.08, armS: 0.58, armK: 0.4, headUp: 0.2, whip: 0.65 },
  // Lançamento: peito do pé, corpo um pouco para trás, perna sobe alto.
  lob: { face: 'instep', pitch: -1.38, thB: -0.65, knB: -1.75, thF: 1.05, knX: -0.15, rise: 0.15, ajB: -0.55, ajF: -0.45,
    hy: 0.2, hxB: 0.06, hxF: 0.05, pb: 0.15, ps: 0.26, fs: 0.3, ks: 0.45, turnB: 0.32, turnF: 0.32,
    leanB: 0.06, leanC: 0.06, leanF: 0.16, roll: 0.1, armS: 0.85, armK: 0.6, headUp: 0.4, whip: 0.9 },
};
// Famílias de passe e de cruzamento (sim/passes.js), as que não são a chapa de sempre.
const FAM = {
  // Tapa de quem toca de primeira: o pé já vem aberto, o corpo em pé e solto, e a perna quase
  // não passa da bola.
  tapa: { ...ARCH.pass, thB: -0.2, knB: -0.8, thF: 0.36, knX: -0.36, rise: 0.09, hy: 1.2, hxB: 0.1, hxF: 0.1, ps: 0.24, ks: 0.2,
    turnB: 0.1, turnF: 0.12, leanB: 0.01, leanC: -0.01, leanF: 0.03, roll: 0.05, armS: 0.42, armK: 0.3, headUp: 0.36, whip: 0.4 },
  // Chapa enroscada: a perna vem de fora, passa por trás da bola e cruza o corpo.
  curva: { ...ARCH.pass, thB: -0.46, knB: -1.3, thF: 0.68, knX: -0.28, rise: 0.14, ajB: -0.08, ajC: 0.1, ajF: 0.03,
    hy: 1.05, hxB: 0.22, hxF: -0.42, pb: 0.14, ps: 0.29, fs: 0.17, ks: 0.3, turnB: 0.3, turnF: 0.4,
    leanB: 0.04, leanC: 0, leanF: 0.02, roll: 0.2, armS: 1.0, armK: 0.5, headUp: 0.24, whip: 0.75, salta: [0.02, 0.27] },
  // Três dedos: a ponta vira para dentro, o corpo segue de frente e a perna cruza por baixo dele.
  trivela: { ...ARCH.pass, face: 'fora', pitch: -0.85, thB: -0.5, knB: -1.45, thF: 0.6, knX: -0.35, rise: 0.12, ajB: -0.4, ajF: -0.3,
    hy: -0.4, hxB: 0.06, hxF: -0.3, pb: 0.14, ps: 0.25, fs: 0.2, ks: 0.3, turnB: 0.22, turnF: 0.22,
    leanB: 0.04, leanC: 0.02, leanF: 0.05, roll: 0.06, armS: 0.9, armK: 0.6, headUp: 0.3, whip: 0.75, salta: [0.02, 0.27] },
  // Calcanhar: o pé passa por cima da bola, pisa o ar à frente dela e volta.
  calcanhar: { ...ARCH.pass, face: 'calcanhar', pitch: -0.2, tras: true, hy: 0, hxF: 0, pb: -0.04, ps: 0.24, fs: 0.02, ks: 0.32,
    turnB: 0, turnF: -0.3, leanB: -0.04, leanC: -0.1, leanF: -0.16, roll: 0.08, armS: 0.7, armK: 0.6, headUp: 0.2, whip: 0.6 },
  // Fatiado forte: chega aberto e deitado para fora, a perna vem de longe e corta a bola por
  // baixo, passando rente à frente do pé de apoio; o corpo gira atrás dela num salto curto.
  fatiado: { ...ARCH.pass, face: 'dentro', pitch: -0.75, thB: -0.66, knB: -1.65, thF: 0.62, knX: -0.2, rise: 0.15, ajB: -0.4, ajF: -0.35,
    hy: 0.95, hxB: 0.4, hxF: -0.56, pb: 0.16, ps: 0.35, fs: 0.24, ks: 0.44, turnB: 0.44, turnF: 0.55,
    leanB: 0.06, leanC: 0.03, leanF: 0.08, roll: 0.3, armS: 1.3, armK: 0.8, headUp: 0.14, whip: 0.95, salta: [0.03, 0.19] },
  // Forte de peito do pé: joelho por cima da bola, tronco sobre ela, continuação baixa.
  tenso: { ...ARCH.pass, face: 'instep', pitch: -1.3, thB: -0.6, knB: -1.75, thF: 0.75, knX: -0.2, rise: 0.12, ajB: -0.5, ajF: -0.45,
    hy: 0.25, hxB: 0.06, hxF: -0.02, pb: 0.13, ps: 0.26, fs: 0.26, ks: 0.4, turnB: 0.3, turnF: 0.26,
    leanB: 0.05, leanC: -0.16, leanF: -0.22, roll: 0.1, armS: 0.85, armK: 0.55, headUp: 0.04, whip: 0.85, salta: [0.02, 0.12] },
  // Lançamento fatiado: o mesmo corte, mais por baixo, com o corpo para trás e a perna alta.
  longa: { ...ARCH.lob, face: 'dentro', pitch: -1.0, thB: -0.8, knB: -1.95, thF: 0.98, knX: -0.14, rise: 0.17, ajB: -0.5, ajF: -0.45,
    hy: 0.85, hxB: 0.36, hxF: -0.46, pb: 0.18, ps: 0.35, fs: 0.3, ks: 0.5, turnB: 0.46, turnF: 0.6,
    leanB: 0.06, leanC: 0.12, leanF: 0.22, roll: 0.3, armS: 1.4, armK: 0.85, headUp: 0.4, whip: 1, salta: [0.04, 0.18] },
  // Cavada por cima da defesa: ponta por baixo, joelho sobe dobrado atrás da bola.
  cavada: { ...ARCH.chip, thB: -0.42, knB: -1.4, thF: 0.86, knX: -0.75, rise: 0.13, ajB: -0.2, ajF: 0.12,
    turnB: 0.24, turnF: 0.18, leanB: 0.04, leanC: 0.1, leanF: 0.2, armS: 0.9, armK: 0.6, headUp: 0.45, stop: false, salta: [0.03, 0.12] },
  // Cruzamento: chega aberto, planta ao lado da bola e a perna vem de longe, corta a bola por
  // baixo e se enrola na frente do corpo; o quadril gira atrás dela e ele cai de frente para a área.
  cruzada: { ...ARCH.lob, face: 'dentro', pitch: -0.95, thB: -0.72, knB: -1.85, thF: 0.92, knX: -0.22, rise: 0.17, ajB: -0.45, ajF: -0.35,
    hy: 0.95, hxB: 0.42, hxF: -0.62, pb: 0.15, ps: 0.36, fs: 0.26, ks: 0.46, turnB: 0.46, turnF: 0.8,
    leanB: 0.05, leanC: 0.1, leanF: 0.14, roll: 0.34, armS: 1.45, armK: 0.8, headUp: 0.36, whip: 0.95, salta: [0.05, 0.34] },
  // Tenso: o mesmo corte com o peito em cima da bola, a perna passa baixa e o corpo sai atrás dela.
  cruztensa: { ...ARCH.lob, face: 'dentro', pitch: -0.95, thB: -0.66, knB: -1.75, thF: 0.66, knX: -0.28, rise: 0.14, ajB: -0.42, ajF: -0.35,
    hy: 0.9, hxB: 0.36, hxF: -0.6, pb: 0.13, ps: 0.33, fs: 0.24, ks: 0.42, turnB: 0.42, turnF: 0.66,
    leanB: 0.05, leanC: -0.04, leanF: -0.04, roll: 0.26, armS: 1.2, armK: 0.75, headUp: 0.18, whip: 0.95, salta: [0.04, 0.24] },
  // Da linha de fundo: pisa à frente da bola, dá a volta nela com o pé e cai para fora do campo.
  cruzvirada: { ...ARCH.lob, face: 'dentro', pitch: -0.9, thB: -0.6, knB: -1.8, thF: 0.66, knX: -0.5, rise: 0.15, ajB: -0.4, ajF: -0.3,
    hy: 1.05, hxB: 0.46, hxF: -0.74, pb: 0.03, ps: 0.36, fs: 0.16, ks: 0.5, turnB: 0.4, turnF: 1,
    leanB: 0.05, leanC: 0.12, leanF: 0.18, roll: 0.42, armS: 1.5, armK: 0.7, headUp: 0.34, whip: 0.9, salta: [0.05, 0.28] },
  // De três dedos: o corpo segue de frente e a perna sobe reta, com a ponta virada para dentro.
  cruzfora: { ...ARCH.lob, face: 'fora', pitch: -0.95, thB: -0.62, knB: -1.7, thF: 0.95, knX: -0.25, rise: 0.15, ajB: -0.45, ajF: -0.35,
    hy: -0.4, hxB: 0.04, hxF: -0.34, pb: 0.15, ps: 0.26, fs: 0.24, ks: 0.38, turnB: 0.28, turnF: 0.3,
    leanB: 0.05, leanC: 0.1, leanF: 0.18, roll: 0.1, armS: 1.2, armK: 0.85, headUp: 0.4, whip: 0.9, salta: [0.04, 0.3] },
  // Parado ou bola parada: passada comprida, recuo inteiro, corpo bem deitado, como numa falta.
  cruzparada: { ...ARCH.lob, face: 'dentro', pitch: -0.98, thB: -0.92, knB: -2, thF: 1.1, knX: -0.16, rise: 0.19, ajB: -0.5, ajF: -0.42,
    hy: 0.92, hxB: 0.42, hxF: -0.6, pb: 0.17, ps: 0.38, fs: 0.3, ks: 0.5, turnB: 0.5, turnF: 0.85,
    leanB: 0.06, leanC: 0.12, leanF: 0.2, roll: 0.36, armS: 1.55, armK: 0.9, headUp: 0.4, whip: 1, salta: [0.04, 0.18] },
};
// Variantes pela situação: só o que muda em relação ao tipo.
const TRIVELA = { face: 'outside', hy: -0.3, hxB: 0.02, hxF: 0.22, roll: 0.06, turnF: 0.2, aimSide: 1 };
const PASS_OUT = { face: 'outside', hy: -0.25, hxF: 0.18, thF: 0.45, roll: 0.04, turnF: 0.08, aimSide: 1 };
// Voleio (solveVolley). De frente, a perna segue para o alto.
const VOLLEY = { ...ARCH.shot, pitch: -0.95, thB: -0.75, knB: -1.9, thF: 1.85, knX: -0.15, rise: 0.17, ajB: -0.5, ajF: -0.6,
  hy: 0, hxB: 0.1, hxF: -0.12, pb: 0.52, ps: 0.26, fs: 0.2, ks: 0.34, turnB: 0.36, turnF: 0.4,
  leanB: 0.05, leanC: 0.14, leanF: -0.12, roll: 0.16, armS: 1.2, armK: 0.9, headUp: 0.14 };
// De lado (bola alta: p.volleyLado, sim/acrobatics.js): o tronco deita para longe da bola, a perna abre
// e vem por fora, quase na horizontal, e a pelve gira muito atrás dela.
const VOLLEY_SIDE = { ...VOLLEY, thB: -0.6, knB: -1.8, thF: 0.95, ajF: -0.5,
  hxB: 0.75, hxF: -0.45, pb: 0.37, ps: 0.7, fs: 0.1, ks: 0.4, turnB: 0.45, turnF: 0.55,
  leanB: 0.04, leanC: 0.02, leanF: -0.06, roll: 0.62, armS: 1.25, armK: 0.95, headUp: 0.1 };
const cache = new Map();
function archOf(kind, side, ballSide, voleio, fam) {
  if (voleio) return { name: voleio, A: voleio === 'voleio' ? VOLLEY : VOLLEY_SIDE };
  if (FAM[fam]) return { name: fam, A: FAM[fam] };
  const base = ARCH[kind] || ARCH.shot;
  let name = ARCH[kind] ? kind : 'shot', mod = null;
  if (kind === 'finesse' && side > 0.45 && ballSide > -0.05) { name = 'trivela'; mod = TRIVELA; }
  else if ((kind === 'pass' || kind === 'through') && side > 0.6 && ballSide > -0.05) { name = kind + '-fora'; mod = PASS_OUT; }
  if (!mod) return { name, A: base };
  if (!cache.has(name)) cache.set(name, { ...base, ...mod });
  return { name, A: cache.get(name) };
}

// ---------- geometria ----------
const _M = new THREE.Matrix4(), _M2 = new THREE.Matrix4(), _E = new THREE.Euler();
const _V = new THREE.Vector3(), _F = new THREE.Vector3(), _N = new THREE.Vector3();
export function bodyM(P, H) {
  _E.set(P.roll, -P.twist * 0.5 + P.yawP, inclina(P), 'XYZ');
  _M.makeRotationFromEuler(_E);
  return _M.setPosition(P.fwdS, H, P.shift);
}
// Ponto (x, y, z) do referencial do tornozelo da perna i, no referencial do
// jogador, com a mesma ordem de rotações do esqueleto (rig.js). (Usado também
// pelos dribles, gestures/skill.js.)
export function footPt(P, H, i, L, x, y, z, out) {
  bodyM(P, H);
  _E.set(i ? -L.hx : L.hx, i ? -L.hy : L.hy, L.th, 'XZY');
  _M2.makeRotationFromEuler(_E).setPosition(0, 0, i ? 0.1 : -0.1); _M.multiply(_M2);
  _M2.makeRotationZ(L.kn).setPosition(0, -THIGH, 0); _M.multiply(_M2);
  _E.set(L.ar || 0, 0, clamp(L.aj, -1.2, 0.5), 'XYZ');
  _M2.makeRotationFromEuler(_E).setPosition(0, -SHIN, 0); _M.multiply(_M2);
  return out.set(x, y, z).applyMatrix4(_M);
}
// Cinemática inversa com o giro da perna (hy) contado: mira, confere com a direta, corrige.
const KIN = new LegKin();
export function legTo(P, H, i, L, ax, ay, az) {
  KIN.set(P);
  let tx = ax, ty = ay, tz = az;
  for (let it = 0; it < 4; it++) {
    KIN.plantIK(i, tx, tz, ty, H);
    L.th = IKO.th; L.kn = IKO.kn; L.hx = IKO.hx;
    footPt(P, H, i, L, 0, 0, 0, _V);
    const ex = ax - _V.x, ey = ay - _V.y, ez = az - _V.z;
    if (ex * ex + ey * ey + ez * ez < 1e-7) break;
    tx += ex; ty += ey; tz += ez;
  }
  return L;
}
// Cinemática inversa exata (fechada) da perna com o giro hy: a de cima mira por
// uma perna plana e corrige, e com a perna bem girada (chapa) o joelho dobra
// de lado — quatro voltas não bastavam e o pé chegava até 30 cm fora do alvo
// (atravessava a bola no passe). Aqui: o joelho sai da distância quadril →
// tornozelo; a abertura (rotação em x) e a coxa (em z) levam o vetor da perna,
// já girado por hy, até o alvo. Mesma ordem de rotações do esqueleto (XZY).
const _Mi = new THREE.Matrix4();
export function legExact(P, H, i, L, ax, ay, az, macio = 0) {
  bodyM(P, H);
  _Mi.copy(_M).invert();
  _V.set(ax, ay, az).applyMatrix4(_Mi);
  _V.z -= i ? 0.1 : -0.1; // quadril da perna
  let d = _V.length();
  // macio (m): perto do alcance máximo a perna estica aos poucos, sem o joelho
  // estalar (nos últimos 2 cm ele abre quase 20 graus); o pé fica um pouco curto.
  if (macio > 0 && d > LMAX - macio) d = LMAX - macio + macio * (1 - Math.exp((LMAX - macio - d) / macio));
  d = clamp(d, 0.2, LMAX);
  _V.setLength(d);
  // Joelho (negativo = dobrado).
  const ck = clamp((d * d - THIGH * THIGH - SHIN * SHIN) / (2 * THIGH * SHIN), -1, 1);
  L.kn = -Math.acos(ck);
  // Vetor quadril → tornozelo no referencial da coxa girada por hy (rig: y = ±hy).
  const h = i ? -L.hy : L.hy, sk = SHIN * Math.sin(L.kn);
  const ux = sk * Math.cos(h), uy = -THIGH - SHIN * Math.cos(L.kn), uz = -sk * Math.sin(h);
  // Rx(a)·Rz(th)·u = V: a componente z de Rx(-a)·V tem de ser uz.
  const r = Math.hypot(_V.y, _V.z);
  const ph = Math.atan2(_V.y, _V.z), q = Math.acos(clamp(uz / Math.max(1e-6, r), -1, 1));
  // Duas soluções (a = ±q − φ): a mais perto da perna caída (a ≈ 0).
  const w = (x) => Math.atan2(Math.sin(x), Math.cos(x));
  const a1 = w(q - ph), a2 = w(-q - ph);
  // Dos dois ramos, o de perna menos aberta e mais perto do anterior (sem o
  // segundo critério, com a bola alta a solução pulava de um ramo ao outro).
  const pa = Number.isFinite(L.hx) ? (i ? -L.hx : L.hx) : 0;
  const cost = (x) => Math.abs(x) + Math.abs(w(x - pa));
  const a = cost(a1) <= cost(a2) ? a1 : a2;
  const yy = _V.y * Math.cos(a) + _V.z * Math.sin(a);
  L.th = Math.atan2(yy, _V.x) - Math.atan2(uy, ux);
  L.th = w(L.th);
  L.hx = i ? -a : a;
  return L;
}
// Usado por contact.js: ângulos da perna i para o tornozelo em (ax, ay, az), na pose c.
const LT = { th: 0, kn: 0, hx: 0, hy: 0, aj: 0 };
export function ankleIK(c, H, i, ax, ay, az) {
  LT.hy = i ? c.hyR : c.hyL; LT.aj = 0;
  return legExact(c, H, i, LT, ax, ay, az);
}

// Curva por nós [t, valor, velocidade] (Hermite cúbica entre nós). Velocidade
// null = pelos vizinhos (curva suave que passa pelos pontos).
export function trk(N, t) {
  if (t <= N[0][0]) return N[0][1];
  for (let k = 0; k < N.length - 1; k++) {
    const a = N[k], b = N[k + 1];
    if (t > b[0]) continue;
    const T = b[0] - a[0];
    if (T < 1e-6) return b[1];
    const u = (t - a[0]) / T, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * a[1] + (u3 - 2 * u2 + u) * a[2] * T + (-2 * u3 + 3 * u2) * b[1] + (u3 - u2) * b[2] * T;
  }
  return N[N.length - 1][1];
}
// Arruma os nós: tempos crescentes e velocidades que faltam.
export function fix(N) {
  for (let k = 1; k < N.length; k++) if (N[k][0] < N[k - 1][0] + 0.004) N[k][0] = N[k - 1][0] + 0.004;
  for (let k = 0; k < N.length; k++) {
    if (N[k][2] !== null) continue;
    if (k === 0 || k === N.length - 1) { N[k][2] = 0; continue; }
    N[k][2] = (N[k + 1][1] - N[k - 1][1]) / (N[k + 1][0] - N[k - 1][0]);
  }
  return N;
}

// ---------- apoio ----------
// Pé de apoio no instante tt (s desde o início): onde está (referencial do
// jogador, com a raiz em rx, rz e o rumo cy, sy), inclinação, peso da
// cinemática e a altura do quadril que o sustenta com o joelho cedendo.
export function supportAt(kk, tt, rx, rz, cy, sy, P, Hbase, o) {
  let wx, wz, y = FOOT, pitch = 0;
  if (tt < kk.tLand) {
    // Último passo: o pé vai do lugar em que estava até o lado da bola, num arco.
    const T = kk.tLand, u = clamp(tt / T, 0, 1), u2 = u * u, u3 = u2 * u;
    const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2;
    wx = h00 * kk.s0x + h10 * kk.s0vx * T + h01 * kk.Px;
    wz = h00 * kk.s0z + h10 * kk.s0vz * T + h01 * kk.Pz;
    y = lerp(kk.s0y, FOOT, smooth(0, 1, u)) + kk.lift * Math.sin(Math.PI * u) * (1 - 0.6 * u);
    pitch = lerp(kk.s0p, 0.12, smooth(0, 1, u));
  } else {
    wx = kk.Px; wz = kk.Pz;
    // Pisa de calcanhar, assenta, e o calcanhar sobe quando o corpo passa por cima.
    const toe = smooth(Math.min(kk.T + 0.02, kk.tOff - 0.03), kk.tOff + 0.03, tt);
    pitch = 0.12 * (1 - smooth(kk.tLand, kk.tLand + 0.05, tt)) - 0.55 * toe;
    y = FOOT + TOE * Math.sin(Math.max(0, -pitch));
  }
  const dx = wx - rx, dz = wz - rz;
  o.f = dx * cy + dz * sy; o.s = cy * dz - sy * dx; o.y = y; o.pitch = pitch;
  // Correndo o pé de apoio sai depressa do chão (o corpo já passou por cima dele).
  o.w = kk.solto ? 0 : 1 - smooth(kk.tOff, kk.tOff + lerp(0.1, 0.05, kk.run), tt);
  const wP = kk.solto ? 0 : smooth(kk.tLand - 0.07, kk.tLand, tt) * (1 - smooth(kk.tOff - 0.02, kk.tOff + lerp(0.08, 0.015, kk.run), tt));
  const ks = tt < kk.T ? lerp(0.18, kk.ks, smooth(kk.tLand, kk.T, tt)) : lerp(kk.ks, 0.2, smooth(kk.T, Math.max(kk.T + 0.03, kk.tOff), tt));
  const Ls = Math.sqrt(THIGH * THIGH + SHIN * SHIN + 2 * THIGH * SHIN * Math.cos(ks));
  bodyM(P, 0); _V.set(0, 0, kk.sup ? 0.1 : -0.1).applyMatrix4(_M); // quadril de apoio
  const df = o.f - _V.x, ds = o.s - _V.z;
  const Hr = Math.sqrt(Math.max(0.09, Ls * Ls - df * df - ds * ds)) + y - _V.y;
  // O passo longo baixa o quadril, mas só até certo ponto (senão vira afundo).
  // Correndo, o apoio empurra e o corpo sai do chão atrás da perna que subiu: sobe e desce
  // pela gravidade; no pouso do pé do chute os joelhos cedem com a velocidade da queda e devolvem.
  const ar = tt - kk.tOff, voo = Math.max(0.02, kk.tLandK - kk.tOff), v0 = 0.5 * BALL.gravity * voo * kk.voa, q = tt - kk.tLandK;
  const salto = ar <= 0 ? 0 : q < 0 ? v0 * ar * (1 - ar / voo) : -v0 * q * Math.exp(-q / 0.065);
  o.H = Math.max(Hbase - 0.14, Hbase - Math.max(0, Hbase - Hr) * wP) + salto;
  return o;
}

// ---------- o gesto ----------
// Velocidade de saída da bola por tipo, fraca e o que a força soma (m/s).
const VBOLA = { shot: [21, 9], finesse: [19, 6], lob: [15, 7], chip: [13, 3], pass: [9, 9], through: [10, 9] };
const PT = { thL: 0, knL: 0, thR: 0, knR: 0, hxL: 0, hxR: 0, hyL: 0, hyR: 0, lean: 0, roll: 0, twist: 0, yawP: 0, fwdS: 0, shift: 0 };
const UP = {};
const SUP = { f: 0, s: 0, y: 0, pitch: 0, w: 0, H: 0 };
const LC = { th: 0, kn: 0, hx: 0, hy: 0, aj: 0 };
const ENTRY = {};

// Pose do tronco, braços e pelve no instante tt, já com os pesos de entrada e
// saída (base: valores da corrida no começo do gesto, que vão se apagando).
function upperAt(kk, tt, out) {
  const T = kk.T, sgK = kk.sgK, A = kk.A, a = kk.amp;
  const wIn = smooth(0, kk.tin, tt), rel = smooth(kk.tRel0, kk.D, tt), w = wIn * (1 - rel);
  // Ombros e braços vêm atrás da pelve: no passe curto chegam só depois do contato.
  // Correndo, voltam ao balanço da corrida logo que a perna desce: o braço que cruzou já
  // é o da frente na passada seguinte.
  const wA = smooth(0, Math.max(kk.tin, 0.11), tt) * (1 - Math.max(rel, kk.run < 0.15 ? 0 : smooth(T + 0.12, Math.min(kk.D, T + 0.36), tt)));
  const dec = Math.exp(-tt / 0.06);
  const dSync = kk.synced ? Math.exp(-Math.max(0, tt - T) / 0.09) : 0;
  const base = (k) => ENTRY[k] + kk.d0[k] * dec + kk.d1[k] * dSync;
  // Pelve (lado do chute: positivo = quadril do chute à frente) e ombros, ao contrário dela.
  const Pk = trk(kk.nP, tt), Sk = trk(kk.nS, tt);
  const y0 = base('yawP'), t0 = base('twist');
  // (O caminho da pelve já sai de onde ela está: entra logo, senão ela girava tudo no
  // último passo antes do contato.)
  const wP = smooth(0, Math.min(kk.tin, 0.022), tt) * (1 - rel);
  const P = lerp(y0 - 0.5 * t0, sgK * Pk, wP), S = lerp(y0 + 0.5 * t0, sgK * Sk, wA);
  out.yawP = 0.5 * (P + S);
  out.twist = S - P;
  // A pelve gira em torno do quadril de apoio: o centro dela anda junto.
  const sgS = -sgK, hx = trk(kk.nHx, tt), hz = trk(kk.nHz, tt);
  out.fwdS = lerp(base('fwdS'), hx - sgS * 0.1 * Math.sin(P), w);
  out.shift = lerp(base('shift'), clamp(hz - sgS * 0.1 * Math.cos(P), kk.vol ? -0.3 : -0.15, kk.vol ? 0.3 : 0.15), w);
  const lean = trk(kk.nLean, tt), roll = trk(kk.nRoll, tt);
  out.lean = lerp(base('lean'), lean, w);
  out.roll = lerp(base('roll'), roll, w);
  out.sway = lerp(base('sway'), -0.45 * roll, w);
  // Braços (atrasados: vêm por último). abd é a abertura comum, abA a diferença.
  const K = kk.i ? 'R' : 'L', Sd = kk.i ? 'L' : 'R';
  const abS = trk(kk.nAbS, tt), abK = trk(kk.nAbK, tt);
  const abL = kk.i ? abS : abK, abR = kk.i ? abK : abS;
  out['sh' + Sd] = lerp(base('sh' + Sd), trk(kk.nShS, tt), wA);
  out['sh' + K] = lerp(base('sh' + K), trk(kk.nShK, tt), wA);
  out['el' + Sd] = lerp(base('el' + Sd), trk(kk.nElS, tt), wA);
  out['el' + K] = lerp(base('el' + K), trk(kk.nElK, tt), wA);
  out.abd = lerp(base('abd'), 0.5 * (abL + abR), wA);
  out.abA = lerp(base('abA'), 0.5 * (abL - abR), wA);
  // Cabeça: na bola até depois do contato, depois acompanha o chute.
  const look = smooth(T + kk.headWait, T + kk.headWait + 0.18, tt);
  out.nod = lerp(base('nod'), -0.45 - out.lean * 0.6 + (A.headUp + 0.45) * look, w);
  out.w = w; out.rel = rel;
  return out;
}

// Monta os nós do tronco e da pelve (dependem do giro da pelve no contato, Pc).
function upperNodes(kk) {
  const T = kk.T, D = kk.D, A = kk.A, a = kk.amp, tB = kk.tB, lagA = 0.03 * kk.lag;
  // Recuo da pelve só se houver tempo (no passe a preparação é curtíssima), e só o
  // que falta: quem segurou o botão já está torcido.
  const cg = 1 + 0.45 * kk.cg, tb = A.turnB * a * clamp((T - 0.05) / 0.05, 0, 1) * kk.wTurn * cg;
  const P0 = kk.P0k, Pb = Math.min(P0, Math.max(P0 - tb, -tb)), Sb = Math.max(kk.S0k, Math.min(kk.S0k + 0.5 * tb, 0.2 + 0.7 * tb));
  const vai0 = tb > 0.03; // (sem tempo para recuar, a pelve vai direto ao contato, sem ida e volta)
  // Velocidade da pelve no contato: ainda girando, mas já freando (ela lidera a sequência).
  const vP = vai0 ? 0.35 * (kk.Pc - Pb) / Math.max(0.02, T - tB) : 0.7 * (kk.Pc - P0) / Math.max(0.03, T);
  kk.nP = [[0, P0, 0], [T, kk.Pc, vP], [T + 0.16, kk.Pc + A.turnF * kk.wTurn, 0], [D, (kk.Pc + A.turnF * kk.wTurn) * 0.6, 0]];
  if (vai0) kk.nP.splice(1, 0, [tB, Pb, 0]);
  // Ombros: passam pelo contato atrás da pelve; com pouco tempo, chegam depois dele.
  const sC = kk.Pc * 0.45 - 0.1 * a, tS = Math.max(T + 0.03, Math.min(T + 0.1, tB + 0.02 + Math.abs(sC - Sb) / 5));
  kk.nS = fix([[0, kk.S0k, 0], [tB + 0.02, Sb, 0], [tS, sC, null], [Math.max(T + 0.22, tS + 0.14), kk.Pc + A.turnF * 0.8, 0], [D, (kk.Pc + A.turnF) * 0.5, 0]]);
  kk.nLean = fix([[0, kk.lean0, 0], [tB, kk.lean0 + A.leanB, null], [T, kk.leanC, null], [T + 0.2, kk.leanF, 0], [D, kk.leanF * 0.4, 0]]);
  kk.nRoll = fix([[0, kk.roll0, 0], [T * 0.6, kk.rollC * 0.7, null], [T, kk.rollC, null], [T + 0.2, kk.rollC * 0.45, 0], [D, 0, 0]]);
  const aS = A.armS * kk.armK, aK = A.armK * kk.armK;
  // O braço oposto abre para trás, vem com a perna e cruza na frente do peito; o do lado
  // do chute vai para trás e para fora. Os dois ainda andam enquanto a perna sobe.
  // (Preparo curto: levam ao menos 0,1 s até o contato e chegam depois dele. Quem segurou o
  // botão já está com eles atrás, m = 1, e sai dali direto para a frente.)
  const m = kk.arm0, z = aS * cg, e = kk.e0, vai = (x, k) => lerp(x, e[k], m);
  const cA = Math.max(T, 0.1 - 0.04 * m), bA = tB * cA / Math.max(1e-3, T) * (1 - 0.6 * m) + lagA, tX = cA + 0.14, tV = cA + 0.36;
  kk.nShS = fix([[0, e.shS, 0], [bA, vai(-0.5 * z, 'shS'), 0], [cA + lagA + 0.02, 0.35 * aS, null], [tX, 0.9 * aS, 0], [tV, 0.2, 0], [D, 0.1, 0]]);
  kk.nAbS = fix([[0, e.abS, 0], [bA, vai(0.18 + 0.86 * z, 'abS'), 0], [cA + lagA + 0.02, 0.24 + 0.5 * aS, null], [tX, 0.18 + 0.14 * aS, 0], [tV, 0.16, 0], [D, 0.12, 0]]);
  kk.nElS = fix([[0, e.elS, 0], [bA, vai(0.45, 'elS'), 0], [cA + lagA + 0.02, 0.75, null], [tX, 1.1, 0], [D, 0.8, 0]]);
  kk.nShK = fix([[0, e.shK, 0], [bA, vai(0.3 * aK * cg, 'shK'), 0], [cA + lagA, -0.4 * aK, null], [tX, -0.85 * aK, 0], [tV, -0.05, 0], [D, 0.05, 0]]);
  kk.nAbK = fix([[0, e.abK, 0], [bA, vai(0.2, 'abK'), 0], [cA + lagA + 0.03, 0.2 + 0.25 * aK, null], [tX, 0.18 + 0.42 * aK, 0], [tV, 0.17, 0], [D, 0.12, 0]]);
  kk.nElK = fix([[0, e.elK, 0], [bA, vai(0.85, 'elK'), 0], [cA + lagA + 0.04, 0.65, null], [tX, 0.5, 0], [D, 0.6, 0]]);
}

// Nós do quadril de apoio (para onde vai o corpo): sai de onde está, chega no
// contato uns fs atrás do pé de apoio e passa por cima do pé até soltar.
// O quadril fica perto de onde a perna alcança a bola (com pouco tempo o pé de
// apoio não chega ao lugar e, sem isso, a bola ficava fora de alcance e o pé a
// atravessava).
const HIP_BACK = { instep: 0.48, toe: 0.46, inside: 0.45, outside: 0.45, dentro: 0.47, fora: 0.46, calcanhar: 0.14 }; // centro da bola → quadril
function hipNodes(kk, PlT, PlOff, B) {
  const sgS = -kk.sgK;
  const hb = HIP_BACK[kk.A.face], f = PlT.f - kk.A.fs;
  // (Voleio: em cima do pé de apoio, mais o que solveVolley pediu.)
  const xT = kk.vol ? clamp(f, -0.2, 0.2) + kk.difX : clamp(clamp(f, B.x - hb - 0.03, B.x - hb + 0.08) + kk.avanca, -0.3, 0.45);
  const xOff = clamp(Math.max(xT - 0.05, PlOff.f + 0.12), -0.3, 0.6), tOff = Math.max(kk.tOff, kk.T + 0.03);
  kk.nHx = fix([[0, kk.hx0, 0], [kk.T, xT, null], [tOff, xOff, null], [kk.D, 0, 0]]);
  const zT = clamp(PlT.s - sgS * 0.05, -0.32, 0.32) + (kk.vol ? kk.difZ : 0);
  kk.nHz = fix([[0, kk.hz0, 0], [kk.T, zT, 0], [tOff, zT, null], [kk.D, sgS * 0.1, 0]]);
}

// Chuteira perto do chão: o esqueleto nivela a sola de lado (rig.js
// groundBoots), o que gira a face do pé. A solução do contato conta com isso
// (L.ar, o mesmo giro do tornozelo que ele vai aplicar).
const BOOT = [[0.2, -0.045, 0.055], [0.2, -0.045, -0.055], [-0.06, -0.045, 0.055], [-0.06, -0.045, -0.055]];
const BY = [0, 0, 0, 0];
function bootY(P, H, i, L) {
  for (let k = 0; k < 4; k++) BY[k] = footPt(P, H, i, L, BOOT[k][0], BOOT[k][1], BOOT[k][2], _V).y;
  return BY;
}
function levelRoll(P, H, i, L) {
  L.ar = 0;
  let y = bootY(P, H, i, L);
  const lo = Math.min(y[0], y[1], y[2], y[3]);
  if (lo > 0.05) return;
  const dy = (y[0] + y[2] - y[1] - y[3]) / 2;
  const r = Math.asin(clamp(dy / 0.11, -0.8, 0.8)) * smooth(0.05, 0.015, lo);
  if (Math.abs(r) < 1e-4) return;
  L.ar = r;
  y = bootY(P, H, i, L);
  if (Math.abs((y[0] + y[2] - y[1] - y[3]) / 2) > Math.abs(dy)) L.ar = -r;
}

// Resolve a perna do chute no contato: tornozelo e ângulos para a face do pé
// encostar tangente na bola (centro B, referencial do jogador). Também diz para
// onde a face aponta (rumo φ), para a mira.
function solveContact(kk, P, H, B, L) {
  const F = FACES[kk.A.face], sgK = kk.sgK, i = kk.i;
  const fz = F.p[2] * sgK, nz = F.n[2] * sgK;
  const ca = Math.cos(kk.dirAim), sa = Math.sin(kk.dirAim);
  // Começa da solução do quadro anterior; se ela não fechar (a perna presa
  // esticada, longe da bola), tenta de novo a partir de atrás da bola.
  const starts = [[B.x - (R + 0.12) * ca, Math.max(FOOT + 0.03, B.y + 0.05), B.z - (R + 0.12) * sa]];
  if (kk.Ax !== undefined) starts.unshift([kk.Ax, kk.Ay, kk.Az]);
  let best = null;
  for (const s0 of starts) {
    let [ax, ay, az] = s0, err = 9, nx = 0, nzz = 0;
    for (let it = 0; it < 8; it++) {
      legExact(P, H, i, L, ax, ay, az);
      // Inclinação pedida para o pé (peito do pé quase em pé, ponta rente) → tornozelo.
      if (kk.A.pitch !== null) L.aj = clamp(kk.A.pitch - (P.lean * 0.4 + L.th + L.kn), -1.15, 0.45);
      levelRoll(P, H, i, L);
      footPt(P, H, i, L, F.p[0], F.p[1], fz, _F);
      footPt(P, H, i, L, F.p[0] + F.n[0] * 0.05, F.p[1] + F.n[1] * 0.05, fz + nz * 0.05, _N);
      nx = (_N.x - _F.x) / 0.05; const ny = (_N.y - _F.y) / 0.05; nzz = (_N.z - _F.z) / 0.05;
      // Ponto de contato: na superfície da bola, do lado de onde vem a face (a
      // parte de dentro/fora encosta na altura do centro: sem isso, com a face um
      // pouco deitada, o tornozelo era levado ao chão e a perna esticava).
      let cx, cyy, cz;
      if (F.reta) { const h = Math.hypot(nx, nzz) || 1; cx = B.x - nx / h * R; cz = B.z - nzz / h * R; cyy = B.y; }
      else { cx = B.x - nx * R; cyy = B.y - ny * R; cz = B.z - nzz * R; }
      const ex = cx - _F.x, ey = cyy - _F.y, ez = cz - _F.z;
      err = Math.hypot(ex, ey, ez);
      ax += 0.9 * ex; ay = Math.max(FOOT, ay + 0.9 * ey); az += 0.9 * ez;
    }
    if (!best || err < best.err) best = { ax, ay, az, err, nx, nzz };
    if (err < 0.01) break;
  }
  let { ax, ay, az } = best;
  kk.falta = best.err;
  legExact(P, H, i, L, ax, ay, az);
  if (kk.A.pitch !== null) L.aj = clamp(kk.A.pitch - (P.lean * 0.4 + L.th + L.kn), -1.15, 0.45);
  levelRoll(P, H, i, L);
  // A ponta não entra no gramado: se entraria, o tornozelo sobe o que falta (a
  // chuteira é uma caixa; corrigida depois pelo chão, a face sairia da bola).
  const toe = Math.min(footPt(P, H, i, L, 0.2, -0.045, 0.055, _V).y, footPt(P, H, i, L, 0.2, -0.045, -0.055, _V).y);
  if (toe < 0.004) { ay += 0.004 - toe; legExact(P, H, i, L, ax, ay, az); levelRoll(P, H, i, L); }
  kk.Ax = ax; kk.Ay = ay; kk.Az = az;
  kk.phiN = Math.atan2(best.nzz, best.nx);
}

// Coxa e joelho que põem o peito do pé na bola com o tornozelo em L.aj: bola x à frente e y acima
// da articulação do quadril, no plano da perna. reta: com o joelho mais esticado, se der.
export function pernaNaBola(L, x, y, reta) {
  const F = FACES.instep, bx = F.p[0] + F.n[0] * R, by = F.p[1] + F.n[1] * R, D = Math.hypot(x, y);
  // A bola a partir do joelho: a que distância (r) e quanto à frente da canela (b).
  const c = Math.cos(L.aj), s = Math.sin(L.aj), kx = bx * c - by * s, ky = bx * s + by * c - SHIN, r = Math.hypot(kx, ky), b = Math.atan2(kx, -ky);
  const q = Math.acos(clamp((D * D - THIGH * THIGH - r * r) / (2 * THIGH * r), -1, 1));
  L.kn = reta && q - b <= -0.03 ? q - b : Math.max(-2.4, -q - b);
  L.th = Math.atan2(y, x) - Math.atan2(-THIGH - r * Math.cos(b + L.kn), r * Math.sin(b + L.kn));
  if (L.th > Math.PI) L.th -= 2 * Math.PI; else if (L.th < -Math.PI) L.th += 2 * Math.PI;
}

// Voleio: a bola está no ar e a perna vai quase esticada até ela. Colado nela não cabe (a coxa
// dava meia-volta na batida): o quadril se afasta ou se aproxima até a distância certa (DV). A
// perna abre no plano que passa pela bola; de lado, o que passaria de ABERTA o corpo deita.
const DV = [0.86, 0.912], ABERTA = 1;
function solveVolley(kk, P, H, B, L) {
  const i = kk.i, g = kk.sgK, lado = kk.A === VOLLEY_SIDE;
  let x, y, l, a;
  // A bola a partir da articulação do quadril, no referencial da pelve (l: para fora).
  const ve = () => { _V.set(B.x, B.y, B.z).applyMatrix4(_Mi.copy(bodyM(P, H)).invert()); x = _V.x; y = _V.y; l = g * _V.z - 0.1; a = lado ? Math.atan2(l, -y) : y < -0.15 ? clamp(Math.atan2(l, -y), -0.3, 0.5) : 0; };
  for (let it = 0; it < 4; it++) {
    ve();
    if (lado && (a > ABERTA || a < 0.1)) { const r = clamp(P.roll - g * (a - clamp(a, 0.1, ABERTA)), -0.95, 0.95); kk.rollC += r - P.roll; P.roll = r; ve(); a = clamp(a, -0.2, 1.4); }
    const e = l * Math.cos(a) + y * Math.sin(a), D = Math.hypot(x, y, l), quer = clamp(D, DV[0], DV[1]);
    _F.set(0, 0, g * 0.1).applyMatrix4(bodyM(P, H));
    const dx = B.x - _F.x, dz = B.z - _F.z, h = Math.hypot(dx, dz) || 1, k = 1 - Math.sqrt(Math.max(0, quer * quer - (B.y - _F.y) ** 2)) / h;
    const X = clamp(kk.difX + dx * k, -0.3, 0.3), Z = clamp(kk.difZ + dz * k + (lado ? 0 : g * e), -0.2, 0.2);
    P.fwdS += X - kk.difX; P.shift += Z - kk.difZ; kk.difX = X; kk.difZ = Z;
  }
  ve();
  L.hx = a; L.hy = 0; L.aj = -0.85; L.ar = 0;
  pernaNaBola(L, x, y * Math.cos(a) - l * Math.sin(a), false);
  const F = FACES.instep;
  kk.falta = footPt(P, H, i, L, F.p[0] + F.n[0] * R, F.p[1] + F.n[1] * R, 0, _V).distanceTo(_F.set(B.x, B.y, B.z));
}

// Para onde a face do pé tem de apontar (o que a perna alcança sem o corpo virar).
const miraDe = (A, ang) => (A.tras ? Math.PI + clamp(angleDiff(Math.PI, ang), -1.05, 1.05) : clamp(ang, -1.3, 1.3));

function start(v, p, t, ball, el, hasBall, wind, pre, arm0 = 0) {
  const kk = v.kk || (v.kk = { d0: {}, e0: {}, d1: {}, e1: {} });
  const i = p.kickFoot === 1 ? 1 : 0, sgK = i ? 1 : -1, s = 1 - i;
  const K = i ? 'R' : 'L', S = i ? 'L' : 'R';
  const st = v.style, cur = v.cur || t;
  kk.on = true; kk.released = false; kk.off = 0; kk.el = 0; kk.hit = false; kk.synced = false; kk.anda = false;
  kk.early = false; kk.holding = false; kk.frozen = false; kk.erra = false; kk.landEl = undefined;
  kk.arm0 = arm0; // quanto o corpo já vinha armado (0 a 1)
  kk.hs = 0; kk.cg = 0; // tempo de botão apertado e carga (parado, segurando)
  kk.i = i; kk.sgK = sgK; kk.sup = s;
  kk.avanca = 0; kk.difX = kk.difZ = 0; // (o que o quadril anda a mais para a perna caber)
  kk.Ax = kk.Ay = kk.Az = undefined; kk.Lx = kk.Lz = undefined;
  const side = clamp(sgK * (p.kickAng || 0), -1.3, 1.3); // > 0: alvo para o lado do pé que chuta
  // Bola do lado do pé que chuta (> 0) ou do outro: o passe de fora só serve com ela do lado certo.
  const bs = sgK * (Math.cos(p.facing) * (ball.z - p.z) - Math.sin(p.facing) * (ball.x - p.x));
  const AN = archOf(p.kickKind, side, bs, kk.vol ? (p.volleyLado ? 'voleio-lado' : 'voleio') : '', p.kickStyle ? '' : p.kickFam);
  kk.A = AN.A; kk.name = AN.name;
  const A = kk.A;
  // Situação → parâmetros.
  const pow = clamp(Number.isFinite(p.kickPower) ? p.kickPower : 0.5, 0, 1);
  const weak = !!p.kickWeak;
  // (No voleio vale o embalo que sobra no contato: os últimos passos são o ajuste até o ponto.)
  const run = clamp((kk.vol ? Math.hypot(p.volleyX - p.x, p.volleyZ - p.z) / Math.max(0.05, wind) : v.sp) / PLAYER.sprintSpeed, 0, 1);
  const j = () => v.rand() - 0.5; // acaso: dois chutes nunca iguais
  kk.pow = pow; kk.run = run; kk.weak = weak; kk.side = A.tras ? 0 : side;
  // Amplitude: força, estilo, pé ruim (mais travado e menos amplo) e acaso.
  kk.amp = (0.78 + 0.42 * pow) * (weak ? 0.8 : 1) * (st.kickAmp || 1) * (1 + 0.1 * j());
  kk.wTurn = (weak ? 0.75 : 1) * (1 + 0.15 * Math.max(0, -kk.side)); // alvo cruzado: a pelve gira mais
  kk.armK = (weak ? 1.25 : 1) * (st.kickArm || 1) * (1 + 0.15 * j()); // pé ruim: braços abrem mais (equilíbrio)
  kk.lag = st.lag || 1;
  // Velocidade do pé (m/s, em relação ao corpo) que serve para esta bola: a perna
  // recua só o que consegue devolver nela, e depois do contato não passa da bola.
  const vb = VBOLA[p.kickKind] || VBOLA.shot, vRel = vb[0] + vb[1] * pow - v.sp * Math.max(0, Math.cos(p.kickAng || 0));
  kk.vPe = Math.max(8, vRel);
  kk.seg = clamp(vRel / 9, 0.15, 1); // continuação: bola que sai quase no ritmo da corrida, perna que mal passa dela
  kk.headWait = 0.05 + 0.05 * (1 - pow) + 0.03 * j();
  kk.leanC = A.leanC - 0.04 * run + (st.kickLean || 0) + 0.04 * j();
  kk.leanF = A.leanF - 0.08 * run * pow + 0.05 * j();
  kk.rollC = -sgK * A.roll * (1 + 0.4 * Math.max(0, -kk.side)) * (1 + 0.2 * j());
  // Tempo: o contato é quando a bola sai. A simulação desconta a preparação já no
  // tick em que arma e solta a bola no tick em que ela zera; no desenho
  // interpolado a bola começa a andar no início desse tick. Mesma conta, tick a
  // tick (com o mesmo arredondamento), desde o começo do tick do comando.
  // (Recomeço depois do botão segurado: o balanço tem o tempo pedido, wind, e o
  // gesto acaba com a simulação, kk.t0 depois do começo do relógio dela.)
  // O contato desenhado é sempre o da simulação: a bola sai do pé quando ela a
  // solta e não pode ser segurada no desenho (ball.js, OFF_MAX). Com o preparo
  // curto (PLAYER.kickRelease) o balanço é curto: a perna sai de onde está.
  kk.T = wind !== undefined ? wind : simContact(p.kickWind);
  kk.D = Math.max(kk.T + 0.15, p.kickDur - kk.t0);
  const T = kk.T, D = kk.D;
  // Recuo: quanto mais tempo até o contato, mais cedo ele chega no máximo.
  kk.tB = T * (0.42 + 0.08 * (A.whip || 1));
  // Apoio: solta quando o corpo passa por cima (correndo, logo; parado, fica).
  const standing = run < 0.15;
  kk.tOff = standing ? D - 0.04 : T + lerp(0.15, 0.075, run) * (1 + 0.15 * j());
  kk.tin = clamp(T * 0.9, 0.03, 0.07);
  // Ponto de partida da perna do chute (ângulo e velocidade: o gesto continua o movimento).
  const cv = v.curV || {};
  kk.th0 = cur['th' + K]; kk.kn0 = cur['kn' + K];
  kk.vth0 = clamp(cv['th' + K] || 0, -14, 14); kk.vkn0 = clamp(cv['kn' + K] || 0, -20, 20);
  kk.hx0k = cur['hx' + K]; kk.hy0 = cur['hy' + K]; kk.hyS0 = cur['hy' + S]; kk.recuo = 0;
  const shin0 = cur.lean * 0.4 + kk.th0 + kk.kn0;
  const pitch0 = cur['an' + K] + (shin0 - 0.3 - cur['an' + K]) * clamp(cur['am' + K], 0, 1);
  kk.aj0 = clamp(pitch0 - shin0, -1.1, 0.4);
  // A perna sai de onde estava desenhada (com o toque do drible e os pés
  // plantados, que entram depois da pose, em contact.js): sem salto no começo.
  const Lg = i ? v.legR : v.legL;
  if (Lg && Number.isFinite(Lg.hip.rotation.z + Lg.knee.rotation.z)) {
    kk.th0 = Lg.hip.rotation.z; kk.kn0 = Lg.knee.rotation.z;
    kk.hx0k = i ? -Lg.hip.rotation.x : Lg.hip.rotation.x;
    kk.aj0 = clamp(Lg.ankle.rotation.z, -1.1, 0.4);
    // Pé ainda na bola (o toque do drible): sai dela dobrando o joelho, sem
    // continuar o movimento que a empurrava.
    _V.setFromMatrixPosition(Lg.ankle.matrixWorld);
    if (Math.hypot(_V.x - ball.x, _V.y - ball.y, _V.z - ball.z) < R + 0.1) {
      kk.vth0 = Math.min(kk.vth0, 0); kk.vkn0 = Math.min(kk.vkn0, -8);
    }
  }
  // Base do resto do corpo: o que a corrida pede agora, mais a diferença que já havia.
  for (const k of UPPER) kk.d0[k] = (cur[k] ?? t[k]) - t[k];
  kk.d0.abA = (cur.abA || 0) - (t.abA || 0);
  for (const k of UPPER) kk.d1[k] = 0;
  kk.pulo = false;
  // Pelve e ombros no começo (em termos do lado do chute).
  const P0 = (cur.yawP || 0) - 0.5 * (cur.twist || 0), S0 = (cur.yawP || 0) + 0.5 * (cur.twist || 0);
  kk.P0k = sgK * P0; kk.S0k = sgK * S0;
  kk.lean0 = cur.lean; kk.roll0 = cur.roll;
  // Quadril de apoio (a pelve gira em torno dele).
  kk.hx0 = (cur.fwdS || 0) + (-sgK) * 0.1 * Math.sin(P0);
  kk.hz0 = (cur.shift || 0) + (-sgK) * 0.1 * Math.cos(P0);
  const abL0 = (cur.abd || 0) + (cur.abA || 0), abR0 = (cur.abd || 0) - (cur.abA || 0);
  kk.e0.shS = cur['sh' + S]; kk.e0.shK = cur['sh' + K]; kk.e0.elS = cur['el' + S]; kk.e0.elK = cur['el' + K];
  kk.e0.abS = i ? abL0 : abR0; kk.e0.abK = i ? abR0 : abL0;
  // Mira: rumo do alvo no referencial do jogador; na trivela e no passe de fora a
  // face aponta um pouco para dentro do alvo (a bola sai de lado do pé).
  kk.dirAim = miraDe(A, p.kickAng || 0);
  kk.Pc = A.tras ? 0.2 : clamp(-sgK * kk.dirAim * 0.85, -0.5, 0.9);
  kk.hyC = A.hy;
  kk.hyA = kk.hyC;
  // Pé de apoio: onde a bola vai estar no contato, recuado e ao lado (em
  // relação a um rumo entre a corrida e o alvo).
  const fac = kk.vol ? p.volleyF : -v.root.rotation.y; // rumo do corpo (o giro do drible ainda não foi descontado aqui)
  kk.fac = fac;
  if (pre) {
    // A bola já saiu na simulação (recomeço depois do botão segurado): ela é
    // desenhada chegando até o pé (kickPose, BALL_VIS).
    const al = v.alpha ?? 1;
    kk.released = true; kk.early = T > 0.012; kk.relEl = 0; kk.off = 0;
    kk.Bx = pre.px; kk.By = pre.py; kk.Bz = pre.pz;
    kk.rxT = v.root.position.x + p.vx * (T - al * SIM_DT); kk.rzT = v.root.position.z + p.vz * (T - al * SIM_DT);
    kk.vx = p.vx; kk.vy = 0; kk.vz = p.vz; // (a bola ia no pé, com o jogador)
    roomAhead(kk, T);
  }
  const Bw = ballWorld(kk, p, ball, el, v.alpha ?? 1, hasBall);
  const da = fac + (A.tras ? 0 : 0.6 * kk.dirAim), dcx = Math.cos(da), dcz = Math.sin(da), sgS = -sgK;
  const pb = A.pb * (1 + 0.15 * j()), ps = A.ps * (1 + 0.1 * j()) + (st.width || 0);
  let Px = Bw.x - dcx * pb - sgS * dcz * ps, Pz = Bw.z - dcz * pb + sgS * dcx * ps;
  // Onde o pé de apoio está agora (no mundo) e se já está no chão.
  const aw = v.ankW && v.ankW[s], av = v.ankV && v.ankV[s];
  const rx = v.root.position.x, rz = v.root.position.z;
  const s0x = aw ? aw.x : Px, s0z = aw ? aw.z : Pz, s0y = aw ? aw.y : FOOT;
  const F = v.feet[s];
  const onGround = s0y < FOOT + 0.025 && F.wc > 0.5;
  const dist = Math.hypot(Px - s0x, Pz - s0z);
  kk.s0x = s0x; kk.s0z = s0z; kk.s0y = s0y; kk.s0p = F.pitch || 0;
  kk.s0vx = av ? clamp(av.x, -12, 12) : 0; kk.s0vz = av ? clamp(av.z, -12, 12) : 0;
  // Correndo, sem tempo de voltar a pisar: o pé que acabou de sair do chão segue a passada e
  // a bola é batida no meio dela, como num toque da condução (levá-lo de volta ao chão era um
  // pisão atrás do corpo).
  const atras0 = (s0x - rx) * Math.cos(fac) + (s0z - rz) * Math.sin(fac);
  kk.solto = !standing && !onGround && atras0 < -0.1 && dist > 1.2 * (5 + v.sp) * Math.max(0.035, T - 0.02);
  if (kk.solto) { kk.tLand = 0; Px = s0x; Pz = s0z; } else if (onGround && (dist < 0.22 || T < 0.03)) {
    // O passo em curso vira o apoio: o pé fica onde já está.
    kk.tLand = 0; Px = s0x; Pz = s0z;
  } else {
    // Último passo até o lado da bola (mais longo, chega pouco antes do contato).
    const lead = clamp(0.12 / Math.max(0.8, v.sp), 0.02, 0.07);
    kk.tLand = clamp(T - lead, Math.min(0.035, T * 0.6), Math.max(0.035, T));
    // Sem tempo para um passo grande: o pé planta no caminho.
    const reach = (5 + v.sp) * kk.tLand;
    if (dist > reach) { const k = reach / dist; Px = s0x + (Px - s0x) * k; Pz = s0z + (Pz - s0z) * k; }
    if (onGround) { kk.s0vx = 0; kk.s0vz = 0; }
    // Encurtado, o passo não pode acabar dentro da bola: pisa ao lado dela.
    const ex = Bw.x - Px, ez = Bw.z - Pz, bf = ex * dcx + ez * dcz, bl = sgS * (dcx * ez - dcz * ex);
    if (bf > -0.18 && bf < 0.32 && bl > -0.18) { const k = bl + 0.18; Px -= sgS * dcz * k; Pz += sgS * dcx * k; }
  }
  kk.Px = Px; kk.Pz = Pz;
  if (kk.solto) kk.tOff = T;
  else if (!standing) {
    // Correndo, o apoio solta antes de ficar longe atrás do quadril (o corpo
    // afundava esperando por ele), mesmo antes do contato: aí a bola é batida com
    // o corpo no ar, no meio da passada, como na corrida.
    const atras = (Px - rx) * Math.cos(fac) + (Pz - rz) * Math.sin(fac);
    kk.tOff = Math.min(kk.tOff, Math.max(kk.tLand + 0.04, el + (atras + 0.42) / Math.max(1, v.sp)));
  }
  // (No chute forte a perna sobe mais, o corpo voa atrás dela e o passo seguinte vem depois.)
  kk.tLandK = standing ? T + (D - T) * 0.72 : Math.min(D - 0.08, Math.max(kk.tOff + 0.05, T + 0.1) + (A.salta ? A.salta[0] + A.salta[1] * run : 0.07 * run) * pow);
  kk.tRel0 = standing ? D - 0.13 : Math.max(T + 0.08, kk.tLandK - 0.04);
  // Rumo do pé de apoio plantado (no mundo): o passo em curso fica como está; o
  // último passo pisa apontando entre a corrida e o alvo.
  if (kk.tLand === 0) {
    _V.set(1, 0, 0).transformDirection((s ? v.legR : v.legL).ankle.matrixWorld);
    kk.psi = Math.hypot(_V.x, _V.z) > 0.2 ? Math.atan2(_V.z, _V.x) : fac;
  } else kk.psi = da;
  // (Pé que já vem no ar quase não sobe mais: subia 6 cm e descia em 40 ms.)
  kk.lift = clamp(dist * 0.3 + FOOT - s0y, 0.04 - 0.02 * smooth(0.02, 0.04, s0y - FOOT), clamp(1.3 * kk.tLand, 0.04, 0.1));
  kk.voa = standing || A.stop ? 0 : A.face === 'instep' || A.salta ? 1 : 0.5; // quanto do voo entre os dois apoios é salto
  kk.ks = A.ks * (0.85 + 0.3 * pow) * (weak ? 0.9 : 1);
  // Primeira solução do contato (algumas voltas para a mira da pelve assentar).
  for (let it = 0; it < 4; it++) frameSolve(v, p, kk, t, ball, el, hasBall, true);
}

// Bola no mundo no instante do contato (prevista enquanto está com o jogador;
// depois, onde ela estava quando saiu).
const BW = { x: 0, y: 0, z: 0 };
function ballWorld(kk, p, ball, el, alpha, hasBall) {
  // Saiu e o contato ainda não foi desenhado (o quadro do contato cai um pouco
  // depois do instante em que a bola saiu): o pé vai à bola onde ela está
  // desenhada neste quadro, não onde ela estava.
  const now = kk.released && !kk.early && !kk.hit && !kk.vol && !kk.erra;
  if (kk.released && !now) return incoming(kk, kk.early ? Math.max(0, kk.T - kk.relEl) : 0, BW);
  const dt = now ? 0 : Math.max(0, kk.T - el);
  const bx = ball.px + (ball.x - ball.px) * alpha, bz = ball.pz + (ball.z - ball.pz) * alpha;
  const by = ball.py + (ball.y - ball.py) * alpha;
  // (No ar, a bola cai: o voleio armado é batido na descida.)
  const air = by > R + 0.02 || ball.vy > 0.05;
  BW.x = bx + ball.vx * dt; BW.z = bz + ball.vz * dt; BW.y = Math.max(R, by + ball.vy * dt - (air ? 0.5 * BALL.gravity * dt * dt : 0));
  return BW;
}

// Bola que saiu antes de o pé chegar (passe segurado): no desenho ela
// continua vindo por onde vinha (vx, vy, vz da chegada) até o pé encostar.
function incoming(kk, dt, o) {
  o.x = kk.Bx + kk.vx * dt; o.z = kk.Bz + kk.vz * dt;
  o.y = Math.max(R, kk.By + kk.vy * dt - 0.5 * BALL.gravity * dt * dt);
  return o;
}

// Recalcula o contato (com a bola prevista) e os nós das curvas. aim: corrige a
// mira da pelve e do giro da perna pela face do pé.
function frameSolve(v, p, kk, t, ball, el, hasBall, aim) {
  const T = kk.T, A = kk.A;
  const rx = v.root.position.x, rz = v.root.position.z;
  if (!kk.released) {
    // Virando durante o preparo: o rumo do corpo e o do alvo são os do contato
    // (com os do começo o pé ia para o lado da bola).
    // (No voleio a simulação já diz onde ele para e para onde fica virado.)
    const f0 = -v.root.rotation.y, falta = Math.max(0, T - el), g = MOVE.yaw * falta;
    kk.fac = f0 + (kk.vol ? clamp(angleDiff(f0, p.volleyF), -g, g) : clamp(angleDiff(p.pFacing, p.facing) / SIM_DT * falta, -0.4, 0.4));
    kk.dirAim = miraDe(A, angleDiff(kk.fac, (kk.vol ? p.volleyF : p.facing) + (p.kickAng || 0)));
  }
  const cy = Math.cos(kk.fac), sy = Math.sin(kk.fac);
  // Raiz no contato (a simulação segue com a mesma velocidade).
  const dtc = Math.max(0, T - el);
  const fixed = kk.released && !kk.early; // depois do contato: a raiz de quando a bola saiu
  let rxT = fixed ? kk.rxT : rx + p.vx * dtc, rzT = fixed ? kk.rzT : rz + p.vz * dtc;
  if (kk.vol && !fixed) { const g = 8 * dtc * dtc; rxT += clamp(p.volleyX - rxT, -g, g); rzT += clamp(p.volleyZ - rzT, -g, g); }
  const Bw = ballWorld(kk, p, ball, el, v.alpha ?? 1, hasBall);
  if (!kk.released) { kk.Wx = Bw.x; kk.Wy = Bw.y; kk.Wz = Bw.z; }
  const dx = Bw.x - rxT, dz = Bw.z - rzT;
  const B = { x: dx * cy + dz * sy, y: Bw.y, z: cy * dz - sy * dx };
  // Bola fora do alcance (escapou com o chute armado): a perna vai só até onde alcança.
  const lon = Math.hypot(B.x, B.z);
  const vai = kk.vol ? 1.15 : 0.95;
  if (lon > vai) { B.x *= vai / lon; B.z *= vai / lon; }
  kk.B = B;
  // Pé de apoio no contato e na soltura (para onde vai o quadril).
  const PlT = { f: (kk.Px - rxT) * cy + (kk.Pz - rzT) * sy, s: cy * (kk.Pz - rzT) - sy * (kk.Px - rxT) };
  const dOff = Math.max(0.03, kk.tOff - T);
  const PlOff = { f: PlT.f - v.sp * dOff, s: PlT.s };
  hipNodes(kk, PlT, PlOff, B);
  upperNodes(kk);
  // Pose do corpo no contato.
  upperAt(kk, T, UP);
  for (const k of ['lean', 'roll', 'twist', 'yawP', 'fwdS', 'shift']) PT[k] = UP[k];
  const Hbase = v.hRef - 0.01;
  supportAt(kk, T, rxT, rzT, cy, sy, PT, Hbase, SUP);
  const wH = smooth(0, 0.05, T);
  const H = lerp(Hbase, SUP.H, wH);
  LC.hy = kk.hyC; LC.aj = A.ajC ?? 0;
  if (kk.vol) {
    solveVolley(kk, PT, H, B, LC);
    hipNodes(kk, PlT, PlOff, B); upperNodes(kk); // (com o quadril e o tronco que ela pediu)
  } else solveContact(kk, PT, H, B, LC);
  // Perna que não alcança a bola: o quadril avança o que falta (até 16 cm).
  if (!kk.hit && !kk.vol && kk.falta > 0.006) kk.avanca = Math.min(0.16, kk.avanca + 0.7 * kk.falta);
  kk.thC = LC.th; kk.knC = LC.kn; kk.hxC = LC.hx; kk.ajC = LC.aj; kk.HT = H;
  if (aim && !kk.vol) {
    // A face tem de apontar para o alvo: a pelve gira o que der (no passe ela
    // tem pouco tempo), o resto vem do giro da perna.
    // (pelve para a esquerda tira a face da direita: Δφ = -Δyaw; giro da perna: Δφ = lado·Δhy)
    const err = angleDiff(kk.dirAim, kk.phiN);
    const gP = 5 * Math.max(0.03, T); // o que a pelve gira nesse tempo, para um lado ou outro
    const Pn = clamp(kk.Pc + kk.sgK * err * 0.6, Math.max(-0.5, kk.P0k - gP), Math.min(0.95, kk.P0k + gP));
    const rest = err * 0.6 - kk.sgK * (Pn - kk.Pc); // o que a pelve não cobriu
    kk.Pc = Pn;
    kk.hyC = clamp(kk.hyC - kk.sgK * rest, kk.hyA - 0.35, kk.hyA + 0.35);
  }
  legNodes(kk);
}

// Curvas da perna do chute. A sequência de dentro para fora sai daqui: a coxa
// chega no contato já freando (vC pequena), o joelho tem o pico de velocidade
// logo antes do contato e o tornozelo dá o estalo final logo depois.
const DOBRA = 22; // (rad/s)

// Calcanhar: a coxa sobe com o joelho dobrado (o pé passa por cima da bola), a perna estica à
// frente dela e volta de uma vez pelo joelho; o pé segue para trás e desce para a passada.
function legCalcanhar(kk) {
  const T = kk.T, tL = kk.tLandK, thL = 0.3 + 0.2 * kk.run, tU = 0.5 * T, up = Math.max(kk.thC + 0.3, 0.95);
  kk.nTh = fix([[0, kk.th0, clamp(kk.vth0, -4, 12)], [tU, up, 0], [T, kk.thC, -5], [T + 0.09, kk.thC - 0.5, 0], [tL, thL, 0], [tL + 0.2, thL, 0]]);
  kk.nKn = fix([[0, kk.kn0, clamp(kk.vkn0, -14, 6)], [tU * 0.9, Math.min(kk.kn0, -1.45), 0], [T * 0.86, kk.knC + 0.06, null], [T, kk.knC, -12], [T + 0.09, -1.5, 0], [tL, -0.3, 0], [tL + 0.2, -0.28, 0]]);
  kk.nHxK = fix([[0, kk.hx0k, 0], [tU, kk.hxC * 0.5 + 0.06, null], [T, kk.hxC, 0], [T + 0.09, kk.hxC * 0.6, null], [tL, 0.03, 0]]);
  kk.nHy = fix([[0, kk.hy0, 0], [T, kk.hyC, 0], [T + 0.09, kk.hyC * 0.8, null], [tL, 0.08, 0]]);
  kk.nAj = fix([[0, kk.aj0, 0], [tU, 0.1, 0], [T, kk.ajC, null], [T + 0.06, kk.ajC - 0.3, 0], [tL, 0.12, 0]]);
}

function legNodes(kk) {
  if (kk.A.tras) return legCalcanhar(kk);
  const T = kk.T, A = kk.A, a = kk.amp, tB = kk.tB;
  // Recuo possível no tempo que há (até ~12 rad/s de média) e conforme a perna já está.
  const th0 = kk.th0, v0 = kk.vth0;
  let thB = Math.min(A.thB * a, th0 + Math.min(0, v0) * tB * 0.5);
  thB = Math.max(thB * (1 + 0.2 * kk.cg), th0 - 12 * (kk.frozen ? Math.max(tB, kk.hs) : tB) + Math.min(0, v0) * tB * 0.5, kk.thC - 1.4 * kk.vPe * (T - tB));
  const back = th0 - thB > 0.06 && tB > 0.012;
  const tb = back ? tB : 0;
  const thBv = back ? thB : th0;
  const thC = kk.thC;
  const vC = 0.3 * Math.max(0.3, thC - thBv) / Math.max(0.02, T - tb);
  const tL = kk.tLandK, thL = 0.32 + 0.22 * kk.run;
  // A coxa chega no alto e já começa a descer (correndo, o pouso vem logo): sem
  // isso o pico caía em cima do pouso e a perna ficava parada no ar, esticada.
  const rise = Math.min(A.rise * (0.85 + 0.3 * kk.pow), Math.max(0.05, (tL - T) * 0.45));
  const thF = A.stop ? thC + 0.12 : thC + Math.max(0.1, A.thF * a * (1 + 0.2 * kk.run) - thC) * kk.seg;
  const N = [[0, th0, back ? clamp(v0, -10, 4) : v0]];
  if (back) N.push([tB, thB, 0]);
  N.push([T, thC, vC], [T + rise, thF, 0], [tL, thL, -1.5], [tL + 0.2, thL, 0]);
  kk.nTh = fix(N);
  // Joelho: dobra mais com a coxa já indo à frente (o atraso que faz o chicote).
  const knB = Math.min(kk.kn0, A.knB * (0.85 + 0.15 * a) * (kk.weak ? 0.88 : 1));
  const dk = Math.min(0.012, T * 0.2);
  const tKB = Math.min(back ? tB + (0.3 + 0.1 * (A.whip || 1)) * (T - tB) : T * 0.35, T * 0.55);
  const vkM = clamp(kk.vPe / 0.42, 12, 50);
  // (E não dobra mais depressa do que uma perna consegue: com 50 ms o pé pulava meio metro para trás.)
  const knBv = Math.min(Math.max(knB, kk.knC - vkM * Math.max(0.012, T - dk - tKB) / 1.6, kk.kn0 - DOBRA * (kk.frozen ? 9 : tKB)), kk.kn0);
  // (Perna que já vem mais dobrada que o recuo pede começa logo a abrir.)
  const abre = kk.kn0 < A.knB && !kk.frozen, knR = abre ? Math.min(A.knB, kk.kn0 + 12 * tKB) : knBv;
  const knX = kk.knC + Math.max(0.03, (A.knX - kk.knC) * kk.seg);
  // Pico do joelho em T - dk; no contato ele já começa a frear para não passar do ponto.
  // (ponto fixo amortecido: vk depende de kP e kP do trecho seguinte, que depende de vk)
  let kP = kk.knC, vk = 0, tau = 0.05;
  for (let it = 0; it < 10; it++) {
    vk = clamp(2.2 * (kP - knR) / Math.max(0.012, T - dk - tKB), 3, vkM);
    tau = clamp(2 * (knX - kP) / vk, 0.025, 0.09);
    const u = clamp(dk / tau, 0, 1), u2 = u * u, u3 = u2 * u;
    const kN = (kk.knC - (u3 - 2 * u2 + u) * vk * tau - (-2 * u3 + 3 * u2) * knX) / (2 * u3 - 3 * u2 + 1);
    kP += (kN - kP) * 0.5;
  }
  const knL = -0.28;
  // Na descida o joelho dobra (a canela recolhe, como na passada) e estica de novo
  // para pousar: a perna não desce como um pêndulo duro.
  const tKt = Math.max(T - dk + tau + 0.02, T + rise), tKm = Math.max(tKt + 0.03, (tKt + tL) * 0.5);
  // (Sem recuo e com o joelho já dobrado, ele abre direto até a bola: parado
  // até a metade do preparo, dava o caminho todo num passo só.)
  const direto = !back && knBv > kk.kn0 - 0.05;
  if (direto) vk = Math.min(vk, 1.5 * Math.max(0, kP - kk.kn0) / Math.max(0.012, T - dk));
  // (A conta acima pode não fechar no preparo curto: com vk e tau dados, este é o kP
  // com que o joelho passa exatamente por knC no contato.)
  { const u = clamp(dk / tau, 0, 1), u2 = u * u, u3 = u2 * u; kP = clamp((kk.knC - (u3 - 2 * u2 + u) * vk * tau - (-2 * u3 + 3 * u2) * knX) / Math.max(0.2, 2 * u3 - 3 * u2 + 1), kk.knC - 0.6, kk.knC); }
  const NK = [[0, kk.kn0, direto ? clamp(kk.vkn0, 0, 15) : kk.vkn0]];
  if (!direto) NK.push([tKB, knR, abre ? null : 0]);
  NK.push([T - dk, kP, vk], [T - dk + tau, knX, 0], [tKt, knX - 0.15, null]);
  if (tKm < tL - 0.03) NK.push([tKm, Math.min(knX - 0.3, -0.45 - 0.55 * kk.run), 0]);
  NK.push([tL, knL, 0], [tL + 0.2, knL, 0]);
  kk.nKn = fix(NK);
  // Abertura da perna: abre um pouco no recuo, passa pelo contato e cruza (colocado) ou abre.
  const hxF = kk.hxC + A.hxF - 0.2 * Math.max(0, -kk.side) * (A.face === 'instep' ? 1 : 0.5) + 0.15 * Math.max(0, kk.side) * (A.face === 'inside' ? 0 : 1);
  kk.nHxK = fix([[0, kk.hx0k, 0], [tB, kk.hx0k * 0.5 + (kk.vol ? lerp(kk.hxC, A.hxB, clamp((T - 0.1) / 0.1, 0, 1)) : A.hxB), null], [T, kk.hxC, null], [T + rise, hxF, 0], [tL, 0.03, 0]]);
  // Giro da perna (chapa): vem desde o começo, devagar — girado de uma vez o pé
  // rodava mais rápido que a própria perna. (O pé que raspar o chão é tratado em contact.js.)
  // (E não para de uma vez no contato: passa um pouco e volta.)
  kk.nHy = fix([[0, kk.hy0, 0], [T * 0.55, lerp(kk.hy0, kk.hyC, 0.5), null], [T, kk.hyC, clamp(0.5 * (kk.hyC - kk.hy0) / Math.max(0.03, T), -10, 10)], [T + rise, kk.hyC * 0.75, 0], [tL, 0.08, 0]]);
  // Tornozelo: relaxado no recuo, travado no contato, com o estalo do pé.
  const ajC = kk.ajC, adj = 0.04 - 0.12 * 0.216; // (para o tornozelo valer ajC exatamente no contato)
  // O tornozelo estende enquanto a canela ainda vai para trás (a coxa já vem e o
  // joelho ainda dobra) e trava antes do contato; o estalo vem só no fim.
  const NA = [[0, kk.aj0, 0]];
  if (T - 0.015 > tB + 0.01) NA.push([tB, lerp(kk.aj0, A.ajB, 0.6), null]);
  NA.push([Math.max(tKB, T - 0.03), ajC - 0.05, 0], [T - 0.015, ajC - 0.04 + adj, 0], [T + 0.035, ajC + 0.08 + adj, 0], [T + rise, A.ajF, 0], [tL, 0.12, 0]);
  kk.nAj = fix(NA);
}

const VB = { x: 0, y: 0, z: 0 };

export function kickPose(v, t, hasBall, ball) {
  const p = v.p;
  if (p.kickKind === 'throw') { if (v.kk) v.kk.on = false; return throwInPose(v, t, hasBall, ball); }
  // Voleio (p.kickStyle 'volley'): armado antes (p.volleyArmed, aerial.js
  // planVolleys), a bola ainda vem pelo ar e o contato é no tempo da simulação,
  // como num chute com a bola no pé (hasBall faz as vezes de "a bola vem"). O passe de
  // primeira (p.kickPrim, kicks.js armaPrimeira) é igual, com ela rolando.
  const volley = p.kickStyle === 'volley';
  const coming = (volley && !!p.volleyArmed) || p.kickPrim;
  if (coming) hasBall = true; else if (p.kickErra) hasBall = false;
  const alpha = v.alpha ?? 1;
  // Tempo da simulação interpolado entre os ticks (ela só conta de tick em tick, e
  // a partir do seguinte ao do comando): o corpo já se mexe no próprio tick do comando.
  const simEl = clamp(p.kickDur - p.kickT + SIM_DT * alpha, 0, p.kickDur);
  // A passada foi acertada no quadro anterior (syncStride): a corrida de baixo
  // pulou de fase, e tronco e braços levam a diferença em vez de saltar com ela.
  if (v.kk && v.kk.pulo) { v.kk.pulo = false; for (const k of UPPER) v.kk.d1[k] = v.kk.e1[k] - (t[k] ?? 0); }
  for (const k of KICK_KEYS) ENTRY[k] = t[k] ?? 0;
  const hold = p.kickHold > 0 && hasBall;
  let kk = v.kk;
  // Botão do passe segurado correndo: a corrida segue, com o corpo armando por
  // cima dela (holdOverlay); o chute de verdade começa quando o botão é solto.
  if (kk && kk.holding) {
    if (hold) { holdOverlay(v, t, kk); v.kickOn = false; kk.on = false; return; }
    restart(v, p, t, ball, simEl, hasBall);
    kk = v.kk;
  } else if (kk && kk.on && v.kickOn && kk.frozen && !hold) {
    // Parado, segurando: a perna ficou armada; soltou, o balanço sai daqui.
    restart(v, p, t, ball, simEl, hasBall);
    kk = v.kk;
  }
  // (Um chute armado que virou voleio no meio, aerial.js, recomeça o gesto: o
  // tempo da simulação volta ao começo.)
  // Outro chute armado antes de este acabar (dominou de novo na continuação): também.
  const first = !v.kickOn || !kk || !kk.on || kk.vol !== volley || (!kk.frozen && p.kickT > kk.kT + 0.01);
  if (first) {
    kk = v.kk || (v.kk = { d0: {}, e0: {}, d1: {}, e1: {} });
    kk.frozen = false; v.kickOn = true; kk.vol = volley;
    // (Conta desde a última pose desenhada: o relógio da simulação já andou um ou dois passos, e
    // a perna dava todos eles num quadro só.)
    const solta = simContact(p.kickWind) + (volley ? SIM_DT : 0), dq = Math.min(simEl, v.dtQ || 0);
    kk.t0 = hasBall && solta > 0 ? Math.min(simEl - dq, Math.max(0, solta - 0.03)) : 0;
    start(v, p, t, ball, simEl - kk.t0, hasBall, solta - kk.t0, hasBall ? null : ball);
  }
  const dtv = first ? 0 : clamp(v.clock - kk.ck, 0, 0.1);
  kk.kT = p.kickT; kk.ck = v.clock;
  const T = kk.T;
  let el = simEl - kk.t0;
  if (!kk.released) {
    if (hasBall) el = Math.min(el, T); // esperando a bola chegar no pé: segura no contato
    else releaseAt(v, p, kk, ball, el, alpha);
  }
  if (kk.released) el -= kk.off;
  el = Math.max(kk.el, el); // nunca volta no tempo
  if (hold && !kk.released && T > 0) {
    if (kk.run < 0.15) {
      // Parado: a perna vai armando enquanto o botão fica apertado, depressa no começo
      // e cada vez mais devagar, e a carga torce mais o corpo (o pé de apoio já plantado).
      // Solto o botão, o balanço sai de onde ela estiver.
      kk.frozen = true; kk.hs += dtv;
      kk.cg += (p.kickHold - kk.cg) * (1 - Math.exp(-9 * dtv));
      el = Math.max(kk.el, kk.tB * (1 - (1 - Math.min(1, kk.hs / 0.26)) ** 2.2));
    } else {
      kk.holding = true; kk.on = false; v.kickOn = false;
      kk.arma = { x: 0, v: 0 };
      holdOverlay(v, t, kk);
      return;
    }
  }
  // Quadro do contato: o primeiro que passa do contato mostra o pé na bola (a
  // 120 quadros/s o pé anda 15 a 20 cm por quadro no chute; sem isso o contato
  // quase nunca aparece desenhado).
  // (Com folga de arredondamento: sem ela o contato saía repetido em dois quadros.)
  if (!kk.hit && (Math.abs(el - T) < 1e-4 || (el > T && kk.el < T))) el = T;
  kk.el = el;
  if (!first && (!kk.released || kk.early || !kk.hit)) frameSolve(v, p, kk, t, ball, el, hasBall, !kk.released || kk.early);
  if (kk.early) {
    // A bola já saiu na simulação e o pé ainda não chegou: ela é desenhada
    // chegando até o contato e sai do pé dali (ball.js).
    incoming(kk, Math.min(el, T) - kk.relEl, VB);
    BALL_VIS.hold = true; BALL_VIS.x = VB.x; BALL_VIS.y = VB.y; BALL_VIS.z = VB.z;
    if (el >= T) {
      // Contato desenhado: daqui em diante a bola de referência é a do contato.
      kk.early = false; BALL_VIS.lag = 1;
      kk.Bx = VB.x; kk.By = VB.y; kk.Bz = VB.z; kk.vx = kk.vy = kk.vz = 0;
      kk.rxT = v.root.position.x; kk.rzT = v.root.position.z;
    }
  }
  if (el >= T && (T > 0 || el > 0) && !kk.hit) {
    // Contato: o impacto passa pelo corpo (tronco e cabeça vão à frente, braços abrem).
    kk.hit = true;
    const imp = (0.5 + 0.7 * kk.pow) * (kk.A.stop ? 0.5 : 1) * (kk.A.face === 'instep' ? 1.2 : 0.7);
    if (!kk.erra) { v.inr.hit('lean', -0.6 * imp); v.inr.hit('nod', -0.4 * imp); v.inr.hit('armF', 0.3 * imp); }
    syncStride(v, kk);
  }
  // Onde o pé do chute pousa (no mundo): à frente da raiz no instante do pouso, na faixa do
  // próprio pé — o mesmo lugar em que a corrida o poria no chão. Até ele começar a descer
  // (contact.js), o ponto acompanha o corpo, que perde embalo ou vira depois da batida.
  if (kk.hit && (kk.Lx === undefined || (kk.run >= 0.15 && kk.landEl === undefined && el < kk.tLandK - 0.09))) {
    const dl = kk.tLandK - el, f = kk.run < 0.15 ? 0.22 : 0.22 + 0.12 * kk.run;
    const cy = Math.cos(kk.fac), sy = Math.sin(kk.fac), sd = kk.sgK * 0.1;
    kk.Lx = v.root.position.x + p.vx * dl + cy * f - sy * sd;
    kk.Lz = v.root.position.z + p.vz * dl + sy * f + cy * sd;
  }

  if (kk.hit && !kk.anda && kk.run < 0.15 && p.depT >= 0 && p.depJ === 'passo') passaPorCima(v, p, kk, el);

  // ---- tronco, pelve, braços, cabeça ----
  upperAt(kk, el, UP);
  for (const k of UPPER) t[k] = UP[k];
  const rel = UP.rel;
  // ---- perna do chute ----
  const K = kk.i ? 'R' : 'L';
  const th = trk(kk.nTh, el), kn = trk(kk.nKn, el), aj = trk(kk.nAj, el);
  const back = (k, val) => { t[k] = val + (ENTRY[k] - val) * rel; };
  back('th' + K, th); back('kn' + K, kn);
  back('hx' + K, trk(kk.nHxK, el)); back('hy' + K, trk(kk.nHy, el));
  // Pé: inclinação no mundo = canela + tornozelo (am 0: segue só o ângulo pedido).
  back('an' + K, UP.lean * 0.4 + th + kn + aj); back('am' + K, 0);
  // ---- perna de apoio: a corrida por baixo; contact.js a planta (cinemática
  // inversa). Plantado, o pé não gira junto com a pelve: a perna gira no quadril
  // (hy) o quanto a pelve e o corpo giram, e o pé fica apontado para onde pisou.
  const S = kk.i ? 'L' : 'R';
  const wY = kk.solto ? 0 : smooth(kk.tLand - 0.06, kk.tLand, el) * (1 - smooth(kk.tOff, kk.tOff + 0.1, el)) * (1 - rel);
  if (wY > 0) {
    const legY = -angleDiff(-v.root.rotation.y, kk.psi) - (-UP.twist * 0.5 + UP.yawP);
    const hyS = clamp(kk.i ? legY : -legY, -0.9, 0.9);
    t['hy' + S] = lerp(t['hy' + S], hyS, wY);
  }
  // (Se ela vinha de um toque na bola, a ponta virada volta aos poucos.)
  t['hy' + S] += (kk.hyS0 - t['hy' + S]) * (1 - smooth(0, Math.max(0.07, kk.tLand), el));
  // Parado: os pés plantados da espera (locomotion.js) passam a ser onde o
  // chute os deixou; no fim, a espera segue daqui (passinho de ajuste) em vez de
  // puxar o pé de volta de uma vez.
  if (kk.run < 0.15 && v.standing && v.ankW) {
    v.stepI = -1;
    if (el > kk.D - 0.05) for (let k2 = 0; k2 < 2; k2++) { v.plant[k2].x = v.ankW[k2].x; v.plant[k2].z = v.ankW[k2].z; }
  }
  v.kickOn = true;
}

// A bola saiu (tick em que a simulação a soltou). Antes do contato desenhado
// (balanço depois do botão segurado): ela segue vindo até o pé. Depois
// (a simulação esperou a bola chegar): o gesto anda o atraso para a frente.
function releaseAt(v, p, kk, ball, el, alpha) {
  kk.released = true;
  if (p.kickErra) { // furou: a perna passa por onde a bola estaria
    const falta = Math.max(0, kk.T - el);
    kk.erra = true; kk.early = false; kk.off = 0; kk.vx = kk.vy = kk.vz = 0;
    kk.Bx = kk.Wx; kk.By = kk.Wy; kk.Bz = kk.Wz; kk.rxT = v.root.position.x + p.vx * falta; kk.rzT = v.root.position.z + p.vz * falta;
    return;
  }
  const rx0 = v.root.position.x - p.vx * alpha * SIM_DT, rz0 = v.root.position.z - p.vz * alpha * SIM_DT;
  if (kk.vol) { // (no ar, ela ainda anda o passo inteiro antes de ser batida: o contato é no fim dele)
    kk.Bx = ball.x; kk.By = ball.y; kk.Bz = ball.z; kk.vx = kk.vy = kk.vz = 0;
    kk.early = false; kk.off = 0; kk.rxT = rx0 + p.vx * SIM_DT; kk.rzT = rz0 + p.vz * SIM_DT;
    return;
  }
  kk.Bx = ball.px; kk.By = ball.py; kk.Bz = ball.pz;
  const e0 = Math.max(0, el - alpha * SIM_DT);
  if (kk.T - e0 > 0.012) {
    kk.early = true; kk.relEl = e0; kk.off = 0;
    kk.vx = p.vx; kk.vy = 0; kk.vz = p.vz; // (a bola ia no pé, com o jogador)
    kk.rxT = rx0 + p.vx * (kk.T - e0); kk.rzT = rz0 + p.vz * (kk.T - e0);
    roomAhead(kk, kk.T - e0);
  } else {
    kk.early = false; kk.vx = kk.vy = kk.vz = 0;
    kk.off = Math.max(0, el - (kk.T + alpha * SIM_DT));
    kk.rxT = rx0; kk.rzT = rz0;
  }
}

// Bola colada no corpo quando a simulação a solta (o drible a deixa entre os
// pés): no desenho ela rola um pouco à frente até o contato, para o pé ter
// espaço de ir nela (pelo menos 0,3 m à frente no contato).
function roomAhead(kk, dt) {
  if (dt < 0.02) return;
  const cy = Math.cos(kk.fac), sy = Math.sin(kk.fac);
  const fT = (kk.Bx + kk.vx * dt - kk.rxT) * cy + (kk.Bz + kk.vz * dt - kk.rzT) * sy;
  const need = 0.3 - fT;
  if (need > 0) { kk.vx += cy * need / dt; kk.vz += sy * need / dt; }
}

// Instante do contato desenhado para um preparo da simulação (s): a mesma conta
// de start.
function simContact(wind) {
  let q = wind, n = 0;
  while (q > 1e-6 && n < 120) { q -= SIM_DT; n++; }
  return Math.max(0, (n - 1) * SIM_DT);
}

// Recomeça o chute a partir da pose atual (perna armada, ou a corrida): o contato
// é o da simulação, no que falta do relógio dela (que recomeça no passe segurado;
// no toque curto, parou com a perna armada). Se a bola já saiu, é já.
function restart(v, p, t, ball, simEl, hasBall) {
  const kk = v.kk;
  // (O gesto conta desde o quadro anterior, o da última pose desenhada: contado
  // deste, o corpo andava um quadro e a perna não, e o pé no chão era arrastado.)
  const dq = clamp(v.clock - (kk.ck ?? v.clock), 0, Math.min(SIM_DT, simEl));
  kk.t0 = simEl - dq; v.kickOn = true;
  // Passos que faltam até a bola sair, pelo relógio da simulação (que ficou parado
  // com o botão apertado, em qualquer ponto do passo).
  const falta = Math.ceil((p.kickT - p.kickDur + p.kickWind) / SIM_DT - 1 - 1e-4) - (v.alpha ?? 1);
  const arm0 = kk.frozen ? clamp(kk.el / Math.max(0.01, kk.tB), 0, 1) : kk.arma ? clamp(kk.arma.x / (0.8 * arma(p)), 0, 1) : 0;
  start(v, p, t, ball, dq, hasBall, hasBall ? Math.max(0, dq + falta * SIM_DT) : 0, hasBall ? null : ball, arm0);
}

// Corpo armando por cima da corrida enquanto o botão (do chute ou do passe) está
// segurado, sem travar a passada: o quadril do lado do chute fica para trás e os ombros
// giram ao contrário (é essa torção que o chute solta), o braço oposto abre para trás, o
// corpo baixa, e a perna do chute recua mais quando passa atrás dele. Cresce com a carga.
// Cada tipo a seu modo: o fatiado e o lançamento longo já vêm de corpo aberto, deitado para o
// lado do apoio e com o braço oposto bem alto (ABRE): dá para ver que vem pancada.
const ARMA = { shot: 1, finesse: 0.95, lob: 0.85, through: 0.6, chip: 0.55, pass: 0.5, fatiado: 1, longa: 1, tenso: 0.9, curva: 0.7, trivela: 0.6, cavada: 0.6,
  cruzada: 1, cruztensa: 0.95, cruzvirada: 0.9, cruzfora: 0.8, cruzparada: 1 };
const ABRE = { fatiado: 1, longa: 1, curva: 0.6, finesse: 0.6, cruzada: 1, cruztensa: 0.8, cruzvirada: 1, cruzparada: 1 };
const arma = (p) => (ARMA[p.kickFam] || ARMA[p.kickKind] || 0.6) * (0.7 + 0.3 * p.kickHold);
function holdOverlay(v, t, kk) {
  const p = v.p, i = kk.i, sg = kk.sgK, K = i ? 'R' : 'L', S = i ? 'L' : 'R', F = v.feet[i];
  const abre = ABRE[p.kickFam || p.kickKind] || 0;
  const w = mola(kk.arma, arma(p), 17 + 9 * abre, 1, clamp(v.clock - kk.ck, 0, 0.1)), ab = abre * w;
  kk.ck = v.clock;
  t.yawP += sg * (0.06 * w - 0.12 * ab); t.twist += sg * 0.8 * w; // (quadril 0,34 rad para trás, ombros 0,46 para a frente)
  t.lean += 0.07 * w + 0.04 * ab; t.roll -= sg * (0.06 * w + 0.13 * ab); t.sway += sg * 0.06 * ab; t.nod -= 0.22 * w; t.drop += 0.04 * w;
  const a = 0.8 * w, b = 0.55 * w, puxa = (k, x, q) => { t[k] += (x - t[k]) * q; };
  puxa('sh' + S, -0.5 - 0.3 * ab, a); puxa('el' + S, 0.45, a);
  puxa('sh' + K, 0.35, b); puxa('el' + K, 1.05, b);
  let abS = t.abd + sg * t.abA, abK = t.abd - sg * t.abA;
  abS += (0.9 + 0.45 * ab - abS) * a; abK += (0.2 + 0.2 * ab - abK) * b;
  t.abd = 0.5 * (abS + abK); t.abA = 0.5 * sg * (abS - abK);
  const cock = w * (1 - F.wc) * smooth(0.15, -0.25, F.f);
  t['th' + K] -= 0.4 * cock; t['kn' + K] -= 0.8 * cock;
}

// Bateu parado e a simulação leva o corpo à frente (after.js, 'passo'): dali em diante é um
// passo de andar. O pé do chute pisa à frente de onde o corpo vai estar, o de apoio fica
// para trás e só sai quando o outro pisou.
const AN = { x: 0, z: 0, fase: 0, rumo: 0 };
function passaPorCima(v, p, kk, el) {
  const rx = v.root.position.x, rz = v.root.position.z, cy = Math.cos(kk.fac), sy = Math.sin(kk.fac);
  const t0 = Math.max(0, p.depT - (1 - (v.alpha ?? 1)) * SIM_DT), sd = kk.sgK * 0.1, f = 0.2 + 0.08 * kk.pow;
  andaNoPasso(p, t0, t0 + kk.tLandK - el, AN);
  const c = Math.cos(AN.rumo), s = Math.sin(AN.rumo);
  kk.anda = true; v.standing = false;
  kk.Lx = rx + AN.x + f * c - sd * s; kk.Lz = rz + AN.z + f * s + sd * c;
  kk.tOff = kk.tLandK + 0.02; kk.tRel0 = kk.tLandK - 0.04;
  const px = kk.Px - rx, pz = kk.Pz - rz, P = { f: px * cy + pz * sy, s: cy * pz - sy * px };
  hipNodes(kk, P, { f: P.f - AN.x * cy - AN.z * sy, s: P.s }, kk.B);
  acertaPasso(v, kk, AN.fase);
}

// Depois do contato, a fase da passada (locomotion.js) é deslocada para o pé
// do chute pousar exatamente quando a corrida o põe no chão de novo: a volta à
// corrida sai no passo certo, sem trocar de pé.
function syncStride(v, kk) {
  if (kk.run < 0.15) return;
  const s = v.sp;
  acertaPasso(v, kk, Math.PI * s / (0.6 + 0.15 * Math.max(1, s)) * (kk.tLandK - kk.T)); // (fase por segundo sem a bola)
}
// avanco: quanto a passada ainda anda até o pouso (rad).
function acertaPasso(v, kk, avanco) {
  if (kk.synced) return;
  kk.synced = true;
  const want = FS - kk.i * Math.PI; // pé do chute começando o apoio
  v.kickPh = (v.kickPh || 0) + angleDiff(v.lph + (v.kickPh || 0) + avanco, want);
  kk.pulo = true;
  for (const k of UPPER) kk.e1[k] = ENTRY[k];
}

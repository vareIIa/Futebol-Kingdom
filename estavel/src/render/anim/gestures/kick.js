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
// O voleio continua com as trilhas antigas (volley.js).
import * as THREE from 'three';
import { BALL, PLAYER, SIM_DT } from '../../../config.js';
import { angleDiff, clamp } from '../../../sim/util.js';
import { FOOT, FS, IKO, LegKin, SHIN, THIGH, TOE, lerp, smooth } from '../rig.js';
import { volleyPose } from './volley.js';

const R = BALL.radius;

// Chaves da pose que o chute controla por inteiro enquanto dura: a mistura de
// camadas (layers.js) não as suaviza de novo — o gerador já parte da pose em
// que o corpo estava e devolve à corrida no fim.
export const KICK_KEYS = ['thL', 'knL', 'thR', 'knR', 'hxL', 'hxR', 'hyL', 'hyR', 'anL', 'anR', 'amL', 'amR',
  'shL', 'elL', 'shR', 'elR', 'abd', 'abA', 'lean', 'roll', 'twist', 'yawP', 'sway', 'nod', 'fwdS', 'shift'];
const UPPER = ['shL', 'elL', 'shR', 'elR', 'abd', 'abA', 'lean', 'roll', 'twist', 'yawP', 'sway', 'nod', 'fwdS', 'shift'];

// Faces do pé, no referencial do tornozelo (x para a ponta, y para cima, z para
// a direita do pé direito): ponto da face e normal para fora. z é multiplicado
// pelo lado do pé (a parte de dentro do pé direito é -z, do esquerdo é +z).
const FACES = {
  instep: { p: [0.13, 0.045, 0], n: [0, 1, 0] },   // peito do pé (cadarço)
  inside: { p: [0.06, 0, -0.055], n: [0, 0, -1] }, // parte de dentro
  outside: { p: [0.1, 0, 0.055], n: [0, 0, 1] },   // parte de fora (trivela)
  toe: { p: [0.2, -0.012, 0], n: [1, 0, 0] },      // ponta, rente ao chão (cavadinha)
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
//  depois; aimOff: face mirando ao lado do alvo (efeito).
export const ARCH = {
  // Chute forte de peito de pé: recuo grande, chicote, corpo segue por cima da bola.
  shot: { face: 'instep', pitch: -1.4, thB: -0.85, knB: -2.0, thF: 1.2, knX: -0.12, rise: 0.15, ajB: -0.6, ajF: -0.55,
    hy: 0.1, hxB: 0.08, hxF: -0.1, pb: 0.14, ps: 0.27, fs: 0.3, ks: 0.45, turnB: 0.38, turnF: 0.4,
    leanB: 0.06, leanC: -0.12, leanF: -0.36, roll: 0.13, armS: 1.0, armK: 0.8, headUp: 0.12, whip: 1 },
  // Colocado: parte de dentro, perna girada para fora sem chegar à chapa (a face
  // fica de lado em relação ao caminho do pé: efeito), corpo aberto e deitado
  // para longe da bola, a perna cruza o corpo na continuação.
  finesse: { face: 'inside', pitch: null, thB: -0.6, knB: -1.6, thF: 0.85, knX: -0.25, rise: 0.16, ajB: -0.1, ajC: 0.08, ajF: 0.02,
    hy: 0.9, hxB: 0.14, hxF: -0.38, pb: 0.16, ps: 0.3, fs: 0.18, ks: 0.3, turnB: 0.34, turnF: 0.45,
    leanB: 0.05, leanC: -0.04, leanF: -0.12, roll: 0.28, armS: 1.1, armK: 0.6, headUp: 0.18, whip: 0.85 },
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
// Variantes pela situação: só o que muda em relação ao tipo.
const TRIVELA = { face: 'outside', hy: -0.3, hxB: 0.02, hxF: 0.22, roll: 0.06, turnF: 0.2, aimSide: 1 };
const PASS_OUT = { face: 'outside', hy: -0.25, hxF: 0.18, thF: 0.45, roll: 0.04, turnF: 0.08, aimSide: 1 };
const cache = new Map();
function archOf(kind, side, ballSide) {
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
function bodyM(P, H) {
  _E.set(P.roll, -P.twist * 0.5 + P.yawP, P.lean * 0.4, 'XYZ');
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
  _M2.makeRotationZ(clamp(L.aj, -1.2, 0.5)).setPosition(0, -SHIN, 0); _M.multiply(_M2);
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
// Usado por contact.js: ângulos da perna i para o tornozelo em (ax, ay, az), na pose c.
const LT = { th: 0, kn: 0, hx: 0, hy: 0, aj: 0 };
export function ankleIK(c, H, i, ax, ay, az) {
  LT.hy = i ? c.hyR : c.hyL; LT.aj = 0;
  return legTo(c, H, i, LT, ax, ay, az);
}

// Curva por nós [t, valor, velocidade] (Hermite cúbica entre nós). Velocidade
// null = pelos vizinhos (curva suave que passa pelos pontos).
function trk(N, t) {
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
function fix(N) {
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
    y = lerp(kk.s0y, FOOT, smooth(0, 1, u)) + kk.lift * Math.sin(Math.PI * u) * (1 - u);
    pitch = lerp(kk.s0p, 0.12, smooth(0, 1, u));
  } else {
    wx = kk.Px; wz = kk.Pz;
    // Pisa de calcanhar, assenta, e o calcanhar sobe quando o corpo passa por cima.
    const toe = smooth(kk.T + 0.02, kk.tOff + 0.03, tt);
    pitch = 0.12 * (1 - smooth(kk.tLand, kk.tLand + 0.05, tt)) - 0.55 * toe;
    y = FOOT + TOE * Math.sin(Math.max(0, -pitch));
  }
  const dx = wx - rx, dz = wz - rz;
  o.f = dx * cy + dz * sy; o.s = cy * dz - sy * dx; o.y = y; o.pitch = pitch;
  // Correndo o pé de apoio sai depressa do chão (o corpo já passou por cima dele).
  o.w = 1 - smooth(kk.tOff, kk.tOff + lerp(0.1, 0.05, kk.run), tt);
  const wP = smooth(kk.tLand - 0.07, kk.tLand, tt) * (1 - smooth(kk.tOff - 0.02, kk.tOff + 0.08, tt));
  const ks = tt < kk.T ? lerp(0.18, kk.ks, smooth(kk.tLand, kk.T, tt)) : lerp(kk.ks, 0.2, smooth(kk.T, kk.tOff, tt));
  const Ls = Math.sqrt(THIGH * THIGH + SHIN * SHIN + 2 * THIGH * SHIN * Math.cos(ks));
  bodyM(P, 0); _V.set(0, 0, kk.sup ? 0.1 : -0.1).applyMatrix4(_M); // quadril de apoio
  const df = o.f - _V.x, ds = o.s - _V.z;
  const Hr = Math.sqrt(Math.max(0.09, Ls * Ls - df * df - ds * ds)) + y - _V.y;
  // O passo longo baixa o quadril, mas só até certo ponto (senão vira afundo).
  o.H = Math.max(Hbase - 0.14, Hbase - Math.max(0, Hbase - Hr) * wP);
  return o;
}

// ---------- o gesto ----------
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
  const dec = Math.exp(-tt / 0.06);
  const base = (k) => ENTRY[k] + kk.d0[k] * dec;
  // Pelve (lado do chute: positivo = quadril do chute à frente) e ombros, ao contrário dela.
  const Pk = trk(kk.nP, tt), Sk = trk(kk.nS, tt);
  const P = sgK * Pk, S = sgK * Sk;
  out.yawP = lerp(base('yawP'), 0.5 * (P + S), w);
  out.twist = lerp(base('twist'), S - P, w);
  // A pelve gira em torno do quadril de apoio: o centro dela anda junto.
  const sgS = -sgK, hx = trk(kk.nHx, tt), hz = trk(kk.nHz, tt);
  out.fwdS = lerp(base('fwdS'), hx - sgS * 0.1 * Math.sin(P), w);
  out.shift = lerp(base('shift'), clamp(hz - sgS * 0.1 * Math.cos(P), -0.15, 0.15), w);
  const lean = trk(kk.nLean, tt), roll = trk(kk.nRoll, tt);
  out.lean = lerp(base('lean'), lean, w);
  out.roll = lerp(base('roll'), roll, w);
  out.sway = lerp(base('sway'), -0.45 * roll, w);
  // Braços (atrasados: vêm por último). abd é a abertura comum, abA a diferença.
  const K = kk.i ? 'R' : 'L', Sd = kk.i ? 'L' : 'R';
  const abS = trk(kk.nAbS, tt), abK = trk(kk.nAbK, tt);
  const abL = kk.i ? abS : abK, abR = kk.i ? abK : abS;
  out['sh' + Sd] = lerp(base('sh' + Sd), trk(kk.nShS, tt), w);
  out['sh' + K] = lerp(base('sh' + K), trk(kk.nShK, tt), w);
  out['el' + Sd] = lerp(base('el' + Sd), trk(kk.nElS, tt), w);
  out['el' + K] = lerp(base('el' + K), trk(kk.nElK, tt), w);
  out.abd = lerp(base('abd'), 0.5 * (abL + abR), w);
  out.abA = lerp(base('abA'), 0.5 * (abL - abR), w);
  // Cabeça: na bola até depois do contato, depois acompanha o chute.
  const look = smooth(T + kk.headWait, T + kk.headWait + 0.18, tt);
  out.nod = lerp(base('nod'), -0.45 - out.lean * 0.6 + (A.headUp + 0.45) * look, w);
  out.w = w; out.rel = rel;
  return out;
}

// Monta os nós do tronco e da pelve (dependem do giro da pelve no contato, Pc).
function upperNodes(kk) {
  const T = kk.T, D = kk.D, A = kk.A, a = kk.amp, tB = kk.tB, lagA = 0.03 * kk.lag;
  // Recuo da pelve só se houver tempo (no passe a preparação é curtíssima).
  const tb = A.turnB * a * clamp((T - 0.02) / 0.06, 0, 1) * kk.wTurn;
  const P0 = kk.P0k;
  kk.nP = fix([[0, P0, 0], [tB, P0 - tb, 0], [T, kk.Pc, null], [T + 0.16, kk.Pc + A.turnF * kk.wTurn, 0], [D, (kk.Pc + A.turnF * kk.wTurn) * 0.6, 0]]);
  // Velocidade da pelve no contato: ainda girando, mas já freando (ela lidera a sequência).
  kk.nP[2][2] = 0.35 * (kk.Pc - (P0 - tb)) / Math.max(0.02, T - tB);
  kk.nS = fix([[0, kk.S0k, 0], [tB + 0.02, kk.S0k + 0.5 * tb, 0], [T + 0.03, kk.Pc * 0.45 - 0.1 * a, null], [T + 0.22, kk.Pc + A.turnF * 0.8, 0], [D, (kk.Pc + A.turnF) * 0.5, 0]]);
  kk.nLean = fix([[0, kk.lean0, 0], [tB, kk.lean0 + A.leanB, null], [T, kk.leanC, null], [T + 0.2, kk.leanF, 0], [D, kk.leanF * 0.7, 0]]);
  kk.nRoll = fix([[0, kk.roll0, 0], [T * 0.6, kk.rollC * 0.7, null], [T, kk.rollC, null], [T + 0.2, kk.rollC * 0.45, 0], [D, 0, 0]]);
  const aS = A.armS * kk.armK, aK = A.armK * kk.armK;
  kk.nShS = fix([[0, kk.e0.shS, 0], [tB + lagA, -0.35 * aS, 0], [T + lagA + 0.03, 0.6 * aS, null], [T + 0.26, 0.15, 0], [D, 0.1, 0]]);
  kk.nAbS = fix([[0, kk.e0.abS, 0], [tB + lagA, 0.35 + 0.8 * aS, 0], [T + lagA + 0.04, 0.45 + 0.1 * aS, null], [T + 0.26, 0.28, 0], [D, 0.2, 0]]);
  kk.nElS = fix([[0, kk.e0.elS, 0], [tB + lagA, 0.35, 0], [T + lagA + 0.05, 0.95, 0], [D, 0.7, 0]]);
  kk.nShK = fix([[0, kk.e0.shK, 0], [tB + lagA, 0.25 * aK, 0], [T + lagA, -0.5 * aK, null], [T + 0.26, -0.05, 0], [D, 0.05, 0]]);
  kk.nAbK = fix([[0, kk.e0.abK, 0], [tB + lagA, 0.3, 0], [T + lagA + 0.05, 0.3 + 0.35 * aK, null], [T + 0.26, 0.25, 0], [D, 0.2, 0]]);
  kk.nElK = fix([[0, kk.e0.elK, 0], [tB + lagA, 0.6, 0], [T + lagA + 0.05, 0.85, 0], [D, 0.6, 0]]);
}

// Nós do quadril de apoio (para onde vai o corpo): sai de onde está, chega no
// contato uns fs atrás do pé de apoio e passa por cima do pé até soltar.
// Peito do pé e ponta: a perna vai quase esticada à bola, então o quadril fica
// perto de onde ela alcança (com pouco tempo o pé de apoio não chega ao lugar
// e, sem isso, a bola ficava fora de alcance e o pé a atravessava).
const HIP_BACK = { instep: 0.48, toe: 0.46 }; // centro da bola → quadril
function hipNodes(kk, PlT, PlOff, B) {
  const sgS = -kk.sgK;
  let xT = PlT.f - kk.A.fs;
  const hb = HIP_BACK[kk.A.face];
  if (hb) xT = clamp(xT, B.x - hb - 0.03, B.x - hb + 0.08);
  xT = clamp(xT, -0.3, 0.45);
  const xOff = clamp(Math.max(xT - 0.05, PlOff.f + 0.12), -0.3, 0.6);
  kk.nHx = fix([[0, kk.hx0, 0], [kk.T, xT, null], [kk.tOff, xOff, null], [kk.D, 0, 0]]);
  const zT = clamp(PlT.s - sgS * 0.05, -0.32, 0.32);
  kk.nHz = fix([[0, kk.hz0, 0], [kk.T, zT, 0], [kk.tOff, zT, null], [kk.D, sgS * 0.1, 0]]);
}

// Resolve a perna do chute no contato: tornozelo e ângulos para a face do pé
// encostar tangente na bola (centro B, referencial do jogador). Também diz para
// onde a face aponta (rumo φ), para a mira.
function solveContact(kk, P, H, B, L) {
  const F = FACES[kk.A.face], sgK = kk.sgK, i = kk.i;
  const fz = F.p[2] * sgK, nz = F.n[2] * sgK;
  const ca = Math.cos(kk.dirAim), sa = Math.sin(kk.dirAim);
  let ax = kk.Ax === undefined ? B.x - (R + 0.12) * ca : kk.Ax;
  let az = kk.Az === undefined ? B.z - (R + 0.12) * sa : kk.Az;
  let ay = kk.Ay === undefined ? Math.max(FOOT + 0.03, B.y + 0.05) : kk.Ay;
  let nx = 0, ny = 0, nzz = 0;
  for (let it = 0; it < 4; it++) {
    legTo(P, H, i, L, ax, ay, az);
    // Inclinação pedida para o pé (peito do pé quase em pé, ponta rente) → tornozelo.
    if (kk.A.pitch !== null) L.aj = clamp(kk.A.pitch - (P.lean * 0.4 + L.th + L.kn), -1.15, 0.45);
    footPt(P, H, i, L, F.p[0], F.p[1], fz, _F);
    footPt(P, H, i, L, F.p[0] + F.n[0] * 0.05, F.p[1] + F.n[1] * 0.05, fz + nz * 0.05, _N);
    nx = (_N.x - _F.x) / 0.05; ny = (_N.y - _F.y) / 0.05; nzz = (_N.z - _F.z) / 0.05;
    // Ponto de contato: na superfície da bola, do lado de onde vem a face.
    const cx = B.x - nx * R, cyy = B.y - ny * R, cz = B.z - nzz * R;
    ax += cx - _F.x; ay += cyy - _F.y; az += cz - _F.z;
    ay = Math.max(FOOT, ay);
  }
  legTo(P, H, i, L, ax, ay, az);
  // A ponta não entra no gramado: se entraria, o tornozelo sobe o que falta (a
  // chuteira é uma caixa; corrigida depois pelo chão, a face sairia da bola).
  const toe = Math.min(footPt(P, H, i, L, 0.2, -0.045, 0.055, _V).y, footPt(P, H, i, L, 0.2, -0.045, -0.055, _V).y);
  if (toe < 0.004) { ay += 0.004 - toe; legTo(P, H, i, L, ax, ay, az); }
  kk.Ax = ax; kk.Ay = ay; kk.Az = az;
  kk.phiN = Math.atan2(nzz, nx);
}

function start(v, p, t, ball, el, hasBall) {
  const kk = v.kk || (v.kk = { d0: {}, e0: {} });
  const i = p.kickFoot === 1 ? 1 : 0, sgK = i ? 1 : -1, s = 1 - i;
  const K = i ? 'R' : 'L', S = i ? 'L' : 'R';
  const st = v.style, cur = v.cur || t;
  kk.on = true; kk.released = false; kk.off = 0; kk.el = 0; kk.hit = false; kk.synced = false;
  kk.i = i; kk.sgK = sgK; kk.sup = s;
  kk.Ax = kk.Ay = kk.Az = undefined; kk.Lx = kk.Lz = undefined;
  const side = clamp(sgK * (p.kickAng || 0), -1.3, 1.3); // > 0: alvo para o lado do pé que chuta
  // Bola do lado do pé que chuta (> 0) ou do outro: o passe de fora só serve com ela do lado certo.
  const bs = sgK * (Math.cos(p.facing) * (ball.z - p.z) - Math.sin(p.facing) * (ball.x - p.x));
  const AN = archOf(p.kickKind, side, bs);
  kk.A = AN.A; kk.name = AN.name;
  const A = kk.A;
  // Situação → parâmetros.
  const pow = clamp(Number.isFinite(p.kickPower) ? p.kickPower : 0.5, 0, 1);
  const weak = !!p.kickWeak;
  const run = clamp(v.sp / PLAYER.sprintSpeed, 0, 1);
  const j = () => v.rand() - 0.5; // acaso: dois chutes nunca iguais
  kk.pow = pow; kk.run = run; kk.weak = weak; kk.side = side;
  // Amplitude: força, estilo, pé ruim (mais travado e menos amplo) e acaso.
  kk.amp = (0.78 + 0.42 * pow) * (weak ? 0.8 : 1) * (st.kickAmp || 1) * (1 + 0.1 * j());
  kk.wTurn = (weak ? 0.75 : 1) * (1 + 0.15 * Math.max(0, -side)); // alvo cruzado: a pelve gira mais
  kk.armK = (weak ? 1.25 : 1) * (st.kickArm || 1) * (1 + 0.15 * j()); // pé ruim: braços abrem mais (equilíbrio)
  kk.lag = st.lag || 1;
  kk.headWait = 0.05 + 0.05 * (1 - pow) + 0.03 * j();
  kk.leanC = A.leanC - 0.04 * run + (st.kickLean || 0) + 0.04 * j();
  kk.leanF = A.leanF - 0.08 * run * pow + 0.05 * j();
  kk.rollC = -sgK * A.roll * (1 + 0.4 * Math.max(0, -side)) * (1 + 0.2 * j());
  // Tempo: o contato é quando a bola sai. A simulação desconta a preparação já no
  // tick em que arma (e o relógio do gesto só anda no seguinte) e solta a bola no
  // tick em que ela zera; no desenho interpolado a bola começa a andar no início
  // desse tick. Mesma conta, tick a tick (com o mesmo arredondamento).
  let q = p.kickWind, n = 0;
  while (q > 0 && n < 120) { q -= SIM_DT; n++; }
  kk.T = Math.max(0, (n - 2) * SIM_DT);
  kk.D = Math.max(kk.T + 0.15, p.kickDur);
  const T = kk.T, D = kk.D;
  // Recuo: quanto mais tempo até o contato, mais cedo ele chega no máximo.
  kk.tB = T * (0.42 + 0.08 * (A.whip || 1));
  // Apoio: solta quando o corpo passa por cima (correndo, logo; parado, fica).
  const standing = run < 0.15;
  kk.tOff = standing ? D - 0.04 : T + lerp(0.15, 0.075, run) * (1 + 0.15 * j());
  kk.tLandK = standing ? T + (D - T) * 0.72 : Math.min(D - 0.08, kk.tOff + 0.05 + 0.07 * run * pow);
  kk.tRel0 = standing ? D - 0.13 : Math.max(T + 0.08, kk.tLandK - 0.04);
  kk.tin = clamp(T * 0.9, 0.03, 0.07);
  // Ponto de partida da perna do chute (ângulo e velocidade: o gesto continua o movimento).
  const cv = v.curV || {};
  kk.th0 = cur['th' + K]; kk.kn0 = cur['kn' + K];
  kk.vth0 = clamp(cv['th' + K] || 0, -14, 14); kk.vkn0 = clamp(cv['kn' + K] || 0, -20, 20);
  kk.hx0k = cur['hx' + K]; kk.hy0 = cur['hy' + K];
  const shin0 = cur.lean * 0.4 + kk.th0 + kk.kn0;
  const pitch0 = cur['an' + K] + (shin0 - 0.3 - cur['an' + K]) * clamp(cur['am' + K], 0, 1);
  kk.aj0 = clamp(pitch0 - shin0, -1.1, 0.4);
  // Base do resto do corpo: o que a corrida pede agora, mais a diferença que já havia.
  for (const k of UPPER) kk.d0[k] = (cur[k] ?? t[k]) - t[k];
  kk.d0.abA = (cur.abA || 0) - (t.abA || 0);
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
  kk.dirAim = clamp(p.kickAng || 0, -1.3, 1.3);
  kk.Pc = clamp(-sgK * kk.dirAim * 0.85, -0.5, 0.9);
  kk.hyC = A.hy;
  // Pé de apoio: onde a bola vai estar no contato, recuado e ao lado (em
  // relação a um rumo entre a corrida e o alvo).
  const fac = -v.root.rotation.y; // rumo do corpo (o giro do drible ainda não foi descontado aqui)
  kk.fac = fac;
  const Bw = ballWorld(kk, p, ball, el, v.alpha ?? 1, hasBall);
  const da = fac + 0.6 * kk.dirAim, dcx = Math.cos(da), dcz = Math.sin(da), sgS = -sgK;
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
  if (onGround && (dist < 0.22 || T < 0.03)) {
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
  }
  kk.Px = Px; kk.Pz = Pz;
  kk.lift = clamp(dist * 0.25, 0.03, 0.09);
  kk.ks = A.ks * (0.85 + 0.3 * pow) * (weak ? 0.9 : 1);
  // Primeira solução do contato (algumas voltas para a mira da pelve assentar).
  for (let it = 0; it < 4; it++) frameSolve(v, p, kk, t, ball, el, hasBall, true);
}

// Bola no mundo no instante do contato (prevista enquanto está com o jogador;
// depois, onde ela estava quando saiu).
const BW = { x: 0, y: 0, z: 0 };
function ballWorld(kk, p, ball, el, alpha, hasBall) {
  if (kk.released) { BW.x = kk.Bx; BW.y = kk.By; BW.z = kk.Bz; return BW; }
  const dt = Math.max(0, kk.T - el);
  const bx = ball.px + (ball.x - ball.px) * alpha, bz = ball.pz + (ball.z - ball.pz) * alpha;
  const by = ball.py + (ball.y - ball.py) * alpha;
  BW.x = bx + ball.vx * dt; BW.z = bz + ball.vz * dt; BW.y = Math.max(R, by + ball.vy * dt);
  return BW;
}

// Recalcula o contato (com a bola prevista) e os nós das curvas. aim: corrige a
// mira da pelve e do giro da perna pela face do pé.
function frameSolve(v, p, kk, t, ball, el, hasBall, aim) {
  const T = kk.T, A = kk.A;
  const rx = v.root.position.x, rz = v.root.position.z;
  const cy = Math.cos(kk.fac), sy = Math.sin(kk.fac);
  // Raiz no contato (a simulação segue com a mesma velocidade).
  const dtc = Math.max(0, T - el);
  const rxT = kk.released ? kk.rxT : rx + p.vx * dtc, rzT = kk.released ? kk.rzT : rz + p.vz * dtc;
  const Bw = ballWorld(kk, p, ball, el, v.alpha ?? 1, hasBall);
  const dx = Bw.x - rxT, dz = Bw.z - rzT;
  const B = { x: dx * cy + dz * sy, y: Bw.y, z: cy * dz - sy * dx };
  // Pé de apoio no contato e na soltura (para onde vai o quadril).
  const PlT = { f: (kk.Px - rxT) * cy + (kk.Pz - rzT) * sy, s: cy * (kk.Pz - rzT) - sy * (kk.Px - rxT) };
  const dOff = kk.tOff - T;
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
  solveContact(kk, PT, H, B, LC);
  kk.thC = LC.th; kk.knC = LC.kn; kk.hxC = LC.hx; kk.ajC = LC.aj; kk.HT = H;
  if (aim) {
    // A face tem de apontar para o alvo: a pelve gira o que der (no passe ela
    // tem pouco tempo), o resto vem do giro da perna.
    // (pelve para a esquerda tira a face da direita: Δφ = -Δyaw; giro da perna: Δφ = lado·Δhy)
    const err = angleDiff(kk.dirAim, kk.phiN);
    const maxP = kk.P0k + 7 * Math.max(0.03, T) + 0.25;
    const Pn = clamp(kk.Pc + kk.sgK * err * 0.6, -0.5, Math.min(0.95, maxP));
    const rest = err * 0.6 - kk.sgK * (Pn - kk.Pc); // o que a pelve não cobriu
    kk.Pc = Pn;
    kk.hyC = clamp(kk.hyC - kk.sgK * rest, A.hy - 0.35, A.hy + 0.35);
  }
  legNodes(kk);
}

// Curvas da perna do chute. A sequência de dentro para fora sai daqui: a coxa
// chega no contato já freando (vC pequena), o joelho tem o pico de velocidade
// logo antes do contato e o tornozelo dá o estalo final logo depois.
function legNodes(kk) {
  const T = kk.T, A = kk.A, a = kk.amp, tB = kk.tB;
  // Recuo possível no tempo que há (até ~12 rad/s de média) e conforme a perna já está.
  const th0 = kk.th0, v0 = kk.vth0;
  let thB = Math.min(A.thB * a, th0 + Math.min(0, v0) * tB * 0.5);
  thB = Math.max(thB, th0 - 12 * tB + Math.min(0, v0) * tB * 0.5);
  const back = th0 - thB > 0.06 && tB > 0.012;
  const tb = back ? tB : 0;
  const thBv = back ? thB : th0;
  const thC = kk.thC;
  const vC = 0.3 * Math.max(0.3, thC - thBv) / Math.max(0.02, T - tb);
  const tL = kk.tLandK, thL = 0.32 + 0.1 * kk.run;
  // A coxa chega no alto e já começa a descer (correndo, o pouso vem logo): sem
  // isso o pico caía em cima do pouso e a perna ficava parada no ar, esticada.
  const rise = Math.min(A.rise * (0.85 + 0.3 * kk.pow), Math.max(0.05, (tL - T) * 0.45));
  const thF = A.stop ? thC + 0.12 : Math.max(thC + 0.1, A.thF * a * (1 + 0.2 * kk.run));
  const N = [[0, th0, back ? clamp(v0, -10, 4) : v0]];
  if (back) N.push([tB, thB, 0]);
  N.push([T, thC, vC], [T + rise, thF, 0], [tL, thL, -1.5], [tL + 0.2, thL, 0]);
  kk.nTh = fix(N);
  // Joelho: dobra mais com a coxa já indo à frente (o atraso que faz o chicote).
  const knB = Math.min(kk.kn0, A.knB * (0.85 + 0.15 * a) * (kk.weak ? 0.88 : 1));
  const tKB = back ? tB + (0.3 + 0.1 * (A.whip || 1)) * (T - tB) : T * 0.35;
  const knBv = Math.min(knB, kk.kn0 - 0.05);
  const dk = 0.012, knX = Math.max(kk.knC + 0.03, A.knX);
  // Pico do joelho em T - dk; no contato ele já começa a frear para não passar do ponto.
  // (ponto fixo amortecido: vk depende de kP e kP do trecho seguinte, que depende de vk)
  let kP = kk.knC, vk = 0, tau = 0.05;
  for (let it = 0; it < 10; it++) {
    vk = clamp(2.2 * (kP - knBv) / Math.max(0.012, T - dk - tKB), 3, 50);
    tau = clamp(2 * (knX - kP) / vk, 0.025, 0.09);
    const u = clamp(dk / tau, 0, 1), u2 = u * u, u3 = u2 * u;
    const kN = (kk.knC - (u3 - 2 * u2 + u) * vk * tau - (-2 * u3 + 3 * u2) * knX) / (2 * u3 - 3 * u2 + 1);
    kP += (kN - kP) * 0.5;
  }
  const knL = -0.28;
  // Na descida o joelho dobra (a canela recolhe, como na passada) e estica de novo
  // para pousar: a perna não desce como um pêndulo duro.
  const tKt = Math.max(T - dk + tau + 0.02, T + rise), tKm = Math.max(tKt + 0.03, (tKt + tL) * 0.5);
  const NK = [[0, kk.kn0, kk.vkn0], [tKB, knBv, 0], [T - dk, kP, vk], [T - dk + tau, knX, 0], [tKt, knX - 0.15, null]];
  if (tKm < tL - 0.03) NK.push([tKm, Math.min(knX - 0.3, -0.45 - 0.55 * kk.run), 0]);
  NK.push([tL, knL, 0], [tL + 0.2, knL, 0]);
  kk.nKn = fix(NK);
  // Abertura da perna: abre um pouco no recuo, passa pelo contato e cruza (colocado) ou abre.
  const hxF = kk.hxC + A.hxF - 0.2 * Math.max(0, -kk.side) * (A.face === 'instep' ? 1 : 0.5) + 0.15 * Math.max(0, kk.side) * (A.face === 'inside' ? 0 : 1);
  kk.nHxK = fix([[0, kk.hx0k, 0], [tB, kk.hx0k * 0.5 + A.hxB, null], [T, kk.hxC, null], [T + rise, hxF, 0], [tL, 0.03, 0]]);
  // Giro da perna (chapa): vem desde o começo, devagar — girado de uma vez o pé
  // rodava mais rápido que a própria perna. (O pé que raspar o chão é tratado em contact.js.)
  kk.nHy = fix([[0, kk.hy0, 0], [T * 0.55, lerp(kk.hy0, kk.hyC, 0.5), null], [T, kk.hyC, 0], [T + rise, kk.hyC * 0.75, 0], [tL, 0.08, 0]]);
  // Tornozelo: relaxado no recuo, travado no contato, com o estalo do pé.
  const ajC = kk.ajC, adj = 0.04 - 0.12 * 0.216; // (para o tornozelo valer ajC exatamente no contato)
  // O tornozelo estende enquanto a canela ainda vai para trás (a coxa já vem e o
  // joelho ainda dobra) e trava antes do contato; o estalo vem só no fim.
  const NA = [[0, kk.aj0, 0]];
  if (T - 0.015 > tB + 0.01) NA.push([tB, lerp(kk.aj0, A.ajB, 0.6), null]);
  NA.push([Math.max(tKB, T - 0.03), ajC - 0.05, 0], [T - 0.015, ajC - 0.04 + adj, 0], [T + 0.035, ajC + 0.08 + adj, 0], [T + rise, A.ajF, 0], [tL, 0.12, 0]);
  kk.nAj = fix(NA);
}

export function kickPose(v, t, hasBall, ball) {
  const p = v.p;
  if (p.kickStyle === 'volley') {
    // Voleio: trilhas antigas.
    if (v.kk) v.kk.on = false;
    v.kickLegacy = true;
    return volleyPose(v, t, hasBall, ball);
  }
  if (v.kickLegacy) { v.kickLegacy = false; v.kickOn = false; }
  const alpha = v.alpha ?? 1;
  // Tempo do gesto interpolado entre os ticks (a simulação só conta de tick em tick).
  let el = clamp(p.kickDur - p.kickT - SIM_DT * (1 - alpha), 0, p.kickDur);
  const first = !v.kickOn || !v.kk || !v.kk.on;
  for (const k of KICK_KEYS) ENTRY[k] = t[k] ?? 0;
  if (first) { v.kickOn = true; start(v, p, t, ball, el, hasBall); }
  const kk = v.kk, T = kk.T;
  if (!kk.released) {
    if (hasBall) el = Math.min(el, T); // esperando a bola chegar no pé: segura no contato
    else {
      // A bola saiu: guarda onde ela estava (é ali que o pé encosta).
      kk.released = true;
      kk.off = Math.max(0, el - (T + alpha * SIM_DT));
      kk.Bx = ball.px; kk.By = ball.py; kk.Bz = ball.pz;
      kk.rxT = v.root.position.x - p.vx * alpha * SIM_DT; kk.rzT = v.root.position.z - p.vz * alpha * SIM_DT;
    }
  }
  if (kk.released) el -= kk.off;
  el = Math.max(kk.el, el); // nunca volta no tempo
  kk.el = el;
  if (!first && !kk.released) frameSolve(v, p, kk, t, ball, el, hasBall, true);
  if (el > T && !kk.hit) {
    // Contato: o impacto passa pelo corpo (tronco e cabeça vão à frente, braços abrem).
    kk.hit = true;
    const imp = (0.5 + 0.7 * kk.pow) * (kk.A.stop ? 0.5 : 1) * (kk.A.face === 'instep' ? 1.2 : 0.7);
    v.inr.hit('lean', -0.6 * imp); v.inr.hit('nod', -0.4 * imp); v.inr.hit('armF', 0.3 * imp);
    syncStride(v, kk);
    // Onde o pé do chute pousa (no mundo): à frente da raiz no instante do pouso,
    // na faixa do próprio pé — o mesmo lugar em que a corrida o poria no chão.
    const dl = kk.tLandK - el, f = kk.run < 0.15 ? 0.22 : 0.22 + 0.12 * kk.run;
    const cy = Math.cos(kk.fac), sy = Math.sin(kk.fac), sd = kk.sgK * 0.1;
    kk.Lx = v.root.position.x + p.vx * dl + cy * f - sy * sd;
    kk.Lz = v.root.position.z + p.vz * dl + sy * f + cy * sd;
  }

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
  // Perna de apoio: a corrida por baixo; contact.js a planta (cinemática inversa).
  v.kickOn = true;
}

// Depois do contato, a fase da passada (locomotion.js) é deslocada para o pé
// do chute pousar exatamente quando a corrida o põe no chão de novo: a volta à
// corrida sai no passo certo, sem trocar de pé.
function syncStride(v, kk) {
  if (kk.run < 0.15 || kk.synced) return;
  kk.synced = true;
  const s = v.sp, w = Math.PI * s / (0.6 + 0.15 * Math.max(1, s)); // fase por segundo sem a bola
  const lp = v.lph + (v.kickPh || 0);
  const want = FS - kk.i * Math.PI; // pé do chute começando o apoio
  const d = angleDiff(lp + w * (kk.tLandK - kk.T), want);
  v.kickPh = (v.kickPh || 0) + d;
}

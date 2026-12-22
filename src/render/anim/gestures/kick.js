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
import { BALL, PLAYER, SIM_DT } from '../../../config.js';
import { angleDiff, clamp } from '../../../sim/util.js';
import { FOOT, FS, IKO, LMAX, LegKin, SHIN, THIGH, TOE, lerp, smooth } from '../rig.js';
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
  shot: { face: 'instep', pitch: -1.4, thB: -0.85, knB: -2.0, thF: 1.4, knX: -0.12, rise: 0.16, ajB: -0.6, ajF: -0.55,
    hy: 0.1, hxB: 0.08, hxF: -0.1, pb: 0.14, ps: 0.27, fs: 0.3, ks: 0.45, turnB: 0.38, turnF: 0.4,
    leanB: 0.08, leanC: -0.14, leanF: -0.42, roll: 0.12, armS: 1.0, armK: 0.8, headUp: 0.12, whip: 1 },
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
// Variantes pela situação: só o que muda em relação ao tipo.
const TRIVELA = { face: 'outside', hy: -0.3, hxB: 0.02, hxF: 0.22, roll: 0.06, turnF: 0.2, aimSide: 1 };
const PASS_OUT = { face: 'outside', hy: -0.25, hxF: 0.18, thF: 0.45, roll: 0.04, turnF: 0.08, aimSide: 1 };
// Passe tenso (kickVariant 'driven') e cruzamento rasteiro ('low'): peito do pé
// com o joelho por cima da bola, tronco sobre ela, continuação baixa.
const DRIVEN = { face: 'instep', pitch: -1.3, thB: -0.6, knB: -1.75, thF: 0.75, knX: -0.2, rise: 0.12, ajB: -0.5, ajF: -0.45,
  hy: 0.25, hxB: 0.06, hxF: -0.02, pb: 0.13, ps: 0.26, fs: 0.26, ks: 0.4, turnB: 0.3, turnF: 0.26,
  leanB: 0.05, leanC: -0.16, leanF: -0.22, roll: 0.1, armS: 0.85, armK: 0.55, headUp: 0.04, whip: 0.85 };
// Cruzamento alto ('high'): parte de dentro do peito do pé, chegada aberta, corpo
// deitado para trás e para o lado, a perna enrola cruzando o corpo.
const CROSS_HIGH = { face: 'instep', pitch: -1.2, hy: 0.55, thF: 1.15, hxF: -0.3, pb: 0.17, ps: 0.32,
  leanC: 0.1, leanF: 0.22, roll: 0.24, turnF: 0.42, armS: 1.2, headUp: 0.3 };
// Cruzamento tenso no primeiro pau ('near'): o mesmo, mais por cima da bola.
const CROSS_NEAR = { face: 'instep', pitch: -1.25, hy: 0.45, thF: 0.95, hxF: -0.2, pb: 0.15, ps: 0.3,
  leanC: -0.02, leanF: 0.05, roll: 0.18, turnF: 0.36, armS: 1.0, headUp: 0.15 };
// Voleio de lado (bola acima de ~0,85 m no contato): de frente a perna não
// chega lá em cima. O tronco deita para o lado de fora (longe da bola), a perna
// abre e vem por fora, quase na horizontal, com o peito do pé; o pé de apoio
// planta longe da bola, de lado, e a pelve gira muito.
const VOLLEY_SIDE = { face: 'instep', pitch: -0.9, thB: -0.35, knB: -1.7, thF: 0.75, knX: -0.15, rise: 0.12, ajB: -0.5, ajF: -0.5,
  hy: 0, hxB: 0.45, hxF: 0.2, pb: 0.06, ps: 0.5, fs: 0.12, ks: 0.4, turnB: 0.45, turnF: 0.55,
  leanB: 0.04, leanC: 0.02, leanF: -0.06, roll: 0.62, armS: 1.25, armK: 0.95, headUp: 0.1, whip: 1 };
export const VOLLEY_SIDE_FROM = 0.85;
const cache = new Map();
function archOf(kind, side, ballSide, variant) {
  if (variant === 'voleio-lado') return { name: variant, A: VOLLEY_SIDE };
  const base = ARCH[kind] || ARCH.shot;
  let name = ARCH[kind] ? kind : 'shot', mod = null;
  if (kind === 'finesse' && side > 0.45 && ballSide > -0.05) { name = 'trivela'; mod = TRIVELA; }
  else if ((kind === 'pass' || kind === 'through') && (variant === 'driven' || variant === 'low')) { name = variant === 'low' ? 'cruz-rasteiro' : 'passe-tenso'; mod = DRIVEN; }
  else if (kind === 'lob' && variant === 'high') { name = 'cruz-alto'; mod = CROSS_HIGH; }
  else if (kind === 'lob' && variant === 'near') { name = 'cruz-tenso'; mod = CROSS_NEAR; }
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
  o.w = 1 - smooth(kk.tOff, kk.tOff + lerp(0.1, 0.05, kk.run), tt);
  const wP = smooth(kk.tLand - 0.07, kk.tLand, tt) * (1 - smooth(kk.tOff - 0.02, kk.tOff + 0.08, tt));
  const ks = tt < kk.T ? lerp(0.18, kk.ks, smooth(kk.tLand, kk.T, tt)) : lerp(kk.ks, 0.2, smooth(kk.T, Math.max(kk.T + 0.03, kk.tOff), tt));
  const Ls = Math.sqrt(THIGH * THIGH + SHIN * SHIN + 2 * THIGH * SHIN * Math.cos(ks));
  bodyM(P, 0); _V.set(0, 0, kk.sup ? 0.1 : -0.1).applyMatrix4(_M); // quadril de apoio
  const df = o.f - _V.x, ds = o.s - _V.z;
  const Hr = Math.sqrt(Math.max(0.09, Ls * Ls - df * df - ds * ds)) + y - _V.y;
  // O passo longo baixa o quadril, mas só até certo ponto (senão vira afundo).
  o.H = Math.max(Hbase - 0.14, Hbase - Math.max(0, Hbase - Hr) * wP);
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
  const wA = smooth(0, Math.max(kk.tin, 0.11), tt) * (1 - rel);
  const dec = Math.exp(-tt / 0.06);
  const dSync = kk.synced ? Math.exp(-Math.max(0, tt - T) / 0.09) : 0;
  const base = (k) => ENTRY[k] + kk.d0[k] * dec + kk.d1[k] * dSync;
  // Pelve (lado do chute: positivo = quadril do chute à frente) e ombros, ao contrário dela.
  const Pk = trk(kk.nP, tt), Sk = trk(kk.nS, tt);
  const y0 = base('yawP'), t0 = base('twist');
  const P = lerp(y0 - 0.5 * t0, sgK * Pk, w), S = lerp(y0 + 0.5 * t0, sgK * Sk, wA);
  out.yawP = 0.5 * (P + S);
  out.twist = S - P;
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
  // (Preparo curto: os braços levam ao menos 0,1 s até o contato; chegam depois dele.)
  const cA = Math.max(T, 0.1), bA = tB * cA / Math.max(1e-3, T) + lagA;
  kk.nShS = fix([[0, kk.e0.shS, 0], [bA, -0.35 * aS, 0], [cA + lagA + 0.03, 0.6 * aS, null], [cA + 0.26, 0.15, 0], [D, 0.1, 0]]);
  kk.nAbS = fix([[0, kk.e0.abS, 0], [bA, 0.35 + 0.8 * aS, 0], [cA + lagA + 0.04, 0.45 + 0.1 * aS, null], [cA + 0.26, 0.28, 0], [D, 0.2, 0]]);
  kk.nElS = fix([[0, kk.e0.elS, 0], [bA, 0.35, 0], [cA + lagA + 0.05, 0.95, 0], [D, 0.7, 0]]);
  kk.nShK = fix([[0, kk.e0.shK, 0], [bA, 0.25 * aK, 0], [cA + lagA, -0.5 * aK, null], [cA + 0.26, -0.05, 0], [D, 0.05, 0]]);
  kk.nAbK = fix([[0, kk.e0.abK, 0], [bA, 0.3, 0], [cA + lagA + 0.05, 0.3 + 0.35 * aK, null], [cA + 0.26, 0.25, 0], [D, 0.2, 0]]);
  kk.nElK = fix([[0, kk.e0.elK, 0], [bA, 0.6, 0], [cA + lagA + 0.05, 0.85, 0], [D, 0.6, 0]]);
}

// Nós do quadril de apoio (para onde vai o corpo): sai de onde está, chega no
// contato uns fs atrás do pé de apoio e passa por cima do pé até soltar.
// O quadril fica perto de onde a perna alcança a bola (com pouco tempo o pé de
// apoio não chega ao lugar e, sem isso, a bola ficava fora de alcance e o pé a
// atravessava).
const HIP_BACK = { instep: 0.48, toe: 0.46, inside: 0.45, outside: 0.45 }; // centro da bola → quadril
function hipNodes(kk, PlT, PlOff, B) {
  const sgS = -kk.sgK;
  const hb = HIP_BACK[kk.A.face], xT = clamp(clamp(PlT.f - kk.A.fs, B.x - hb - 0.03, B.x - hb + 0.08) + kk.avanca, -0.3, 0.45);
  const xOff = clamp(Math.max(xT - 0.05, PlOff.f + 0.12), -0.3, 0.6), tOff = Math.max(kk.tOff, kk.T + 0.03);
  kk.nHx = fix([[0, kk.hx0, 0], [kk.T, xT, null], [tOff, xOff, null], [kk.D, 0, 0]]);
  const zT = clamp(PlT.s - sgS * 0.05, -0.32, 0.32);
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
  const sideFace = F.n[0] === 0 && F.n[1] === 0; // parte de dentro ou de fora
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
      if (sideFace) { const h = Math.hypot(nx, nzz) || 1; cx = B.x - nx / h * R; cz = B.z - nzz / h * R; cyy = B.y; }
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

function start(v, p, t, ball, el, hasBall, wind, pre) {
  const kk = v.kk || (v.kk = { d0: {}, e0: {}, d1: {}, e1: {} });
  const i = p.kickFoot === 1 ? 1 : 0, sgK = i ? 1 : -1, s = 1 - i;
  const K = i ? 'R' : 'L', S = i ? 'L' : 'R';
  const st = v.style, cur = v.cur || t;
  kk.on = true; kk.released = false; kk.off = 0; kk.el = 0; kk.hit = false; kk.synced = false;
  kk.early = false; kk.holding = false; kk.frozen = false; kk.landEl = kk.offK = undefined;
  kk.i = i; kk.sgK = sgK; kk.sup = s;
  kk.avanca = 0;
  kk.Ax = kk.Ay = kk.Az = undefined; kk.Lx = kk.Lz = undefined;
  const side = clamp(sgK * (p.kickAng || 0), -1.3, 1.3); // > 0: alvo para o lado do pé que chuta
  // Bola do lado do pé que chuta (> 0) ou do outro: o passe de fora só serve com ela do lado certo.
  const bs = sgK * (Math.cos(p.facing) * (ball.z - p.z) - Math.sin(p.facing) * (ball.x - p.x));
  // Voleio: a altura da bola no contato escolhe de frente ou de lado.
  let vr = p.kickVariant || '';
  if (p.kickStyle === 'volley') {
    const dtc = Math.max(0, (wind ?? 0) - el);
    const yC = pre ? pre.py : ball.y + ball.vy * dtc - 0.5 * BALL.gravity * dtc * dtc;
    if (yC > VOLLEY_SIDE_FROM) vr = 'voleio-lado';
  }
  const AN = archOf(p.kickKind, side, bs, vr);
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
  // Velocidade do pé (m/s, em relação ao corpo) que serve para esta bola: a perna
  // recua só o que consegue devolver nela, e depois do contato não passa da bola.
  const vb = VBOLA[p.kickKind] || VBOLA.shot, vRel = vb[0] + vb[1] * pow - v.sp * Math.max(0, Math.cos(p.kickAng || 0));
  kk.vPe = Math.max(8, vRel);
  kk.seg = clamp(vRel / 9, 0.15, 1); // continuação: bola que sai quase no ritmo da corrida, perna que mal passa dela
  kk.headWait = 0.05 + 0.05 * (1 - pow) + 0.03 * j();
  kk.leanC = A.leanC - 0.04 * run + (st.kickLean || 0) + 0.04 * j();
  kk.leanF = A.leanF - 0.08 * run * pow + 0.05 * j();
  kk.rollC = -sgK * A.roll * (1 + 0.4 * Math.max(0, -side)) * (1 + 0.2 * j());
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
  kk.hx0k = cur['hx' + K]; kk.hy0 = cur['hy' + K];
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
  kk.dirAim = clamp(p.kickAng || 0, -1.3, 1.3);
  kk.Pc = clamp(-sgK * kk.dirAim * 0.85, -0.5, 0.9);
  kk.hyC = A.hy;
  // Voleio com a bola alta: peito do pé, perna sem giro (com o giro e o pé na
  // altura do quadril a perna não tem solução e a coxa dava meia-volta).
  if (p.kickStyle === 'volley') kk.hyC *= clamp((0.62 - (pre ? pre.py : ball.y)) / 0.25, 0, 1);
  kk.hyA = kk.hyC;
  // Pé de apoio: onde a bola vai estar no contato, recuado e ao lado (em
  // relação a um rumo entre a corrida e o alvo).
  const fac = -v.root.rotation.y; // rumo do corpo (o giro do drible ainda não foi descontado aqui)
  kk.fac = fac;
  if (pre) {
    // A bola já saiu na simulação (recomeço depois do botão segurado): ela é
    // desenhada chegando até o pé (kickPose, BALL_VIS).
    const al = v.alpha ?? 1;
    kk.released = true; kk.early = T > 0.012; kk.relEl = 0; kk.off = 0;
    kk.Bx = pre.px; kk.By = pre.py; kk.Bz = pre.pz;
    kk.rxT = v.root.position.x + p.vx * (T - al * SIM_DT); kk.rzT = v.root.position.z + p.vz * (T - al * SIM_DT);
    if (p.kickStyle === 'volley') {
      // Voleio: a simulação chuta quando a bola está no ponto certo em relação ao
      // corpo; seguir vindo no ritmo dela a levaria para trás do jogador durante
      // o balanço. Ela é desenhada quase parada em relação a ele (um quarto da
      // velocidade com que vinha, ball.js vin) até o pé chegar.
      const k = 0.25, V = BALL_VIS.vin;
      kk.vx = p.vx + k * (V.x - p.vx); kk.vy = k * V.y; kk.vz = p.vz + k * (V.z - p.vz);
    } else {
      kk.vx = p.vx; kk.vy = 0; kk.vz = p.vz; // (a bola ia no pé, com o jogador)
      roomAhead(kk, T);
    }
  }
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
    // Encurtado, o passo não pode acabar dentro da bola: pisa ao lado dela.
    const ex = Bw.x - Px, ez = Bw.z - Pz, bf = ex * dcx + ez * dcz, bl = sgS * (dcx * ez - dcz * ex);
    if (bf > -0.18 && bf < 0.32 && bl > -0.18) { const k = bl + 0.18; Px -= sgS * dcz * k; Pz += sgS * dcx * k; }
  }
  kk.Px = Px; kk.Pz = Pz;
  if (!standing) {
    // Correndo, o apoio solta antes de ficar longe atrás do quadril (o corpo
    // afundava esperando por ele), mesmo antes do contato: aí a bola é batida com
    // o corpo no ar, no meio da passada, como na corrida.
    const atras = (Px - rx) * Math.cos(fac) + (Pz - rz) * Math.sin(fac);
    kk.tOff = Math.min(kk.tOff, Math.max(kk.tLand + 0.04, el + (atras + 0.42) / Math.max(1, v.sp)));
  }
  // (No chute forte a perna sobe mais e o passo seguinte vem depois.)
  kk.tLandK = standing ? T + (D - T) * 0.72 : Math.min(D - 0.08, Math.max(kk.tOff + 0.05, T + 0.1) + (A.thF > 1.3 ? 0.03 + 0.1 * run : 0.07 * run) * pow);
  kk.tRel0 = standing ? D - 0.13 : Math.max(T + 0.08, kk.tLandK - 0.04);
  // Rumo do pé de apoio plantado (no mundo): o passo em curso fica como está; o
  // último passo pisa apontando entre a corrida e o alvo.
  if (kk.tLand === 0) {
    _V.set(1, 0, 0).transformDirection((s ? v.legR : v.legL).ankle.matrixWorld);
    kk.psi = Math.hypot(_V.x, _V.z) > 0.2 ? Math.atan2(_V.z, _V.x) : fac;
  } else kk.psi = da;
  kk.lift = clamp(dist * 0.3, 0.04, 0.1);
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
  const now = kk.released && !kk.early && !kk.hit;
  if (kk.released && !now) return incoming(kk, kk.early ? Math.max(0, kk.T - kk.relEl) : 0, BW);
  const dt = now ? 0 : Math.max(0, kk.T - el);
  const bx = ball.px + (ball.x - ball.px) * alpha, bz = ball.pz + (ball.z - ball.pz) * alpha;
  const by = ball.py + (ball.y - ball.py) * alpha;
  // (No ar, a bola cai: o voleio armado é batido na descida.)
  const air = by > R + 0.02 || ball.vy > 0.05;
  BW.x = bx + ball.vx * dt; BW.z = bz + ball.vz * dt; BW.y = Math.max(R, by + ball.vy * dt - (air ? 0.5 * BALL.gravity * dt * dt : 0));
  return BW;
}

// Bola que saiu antes de o pé chegar (passe segurado, voleio): no desenho ela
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
    kk.fac = -v.root.rotation.y + clamp(angleDiff(p.pFacing, p.facing) / SIM_DT * Math.max(0, T - el), -0.4, 0.4);
    kk.dirAim = clamp(angleDiff(kk.fac, p.facing + (p.kickAng || 0)), -1.3, 1.3);
  }
  const cy = Math.cos(kk.fac), sy = Math.sin(kk.fac);
  // Raiz no contato (a simulação segue com a mesma velocidade).
  const dtc = Math.max(0, T - el);
  const fixed = kk.released && !kk.early; // depois do contato: a raiz de quando a bola saiu
  const rxT = fixed ? kk.rxT : rx + p.vx * dtc, rzT = fixed ? kk.rzT : rz + p.vz * dtc;
  const Bw = ballWorld(kk, p, ball, el, v.alpha ?? 1, hasBall);
  const dx = Bw.x - rxT, dz = Bw.z - rzT;
  const B = { x: dx * cy + dz * sy, y: Bw.y, z: cy * dz - sy * dx };
  // Bola fora do alcance (escapou com o chute armado): a perna vai só até onde alcança.
  const lon = Math.hypot(B.x, B.z);
  if (lon > 0.95) { B.x *= 0.95 / lon; B.z *= 0.95 / lon; }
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
  solveContact(kk, PT, H, B, LC);
  // Perna que não alcança a bola: o quadril avança o que falta (até 16 cm).
  if (!kk.hit && kk.falta > 0.006) kk.avanca = Math.min(0.16, kk.avanca + 0.7 * kk.falta);
  kk.thC = LC.th; kk.knC = LC.kn; kk.hxC = LC.hx; kk.ajC = LC.aj; kk.HT = H;
  if (aim) {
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
function legNodes(kk) {
  const T = kk.T, A = kk.A, a = kk.amp, tB = kk.tB;
  // Recuo possível no tempo que há (até ~12 rad/s de média) e conforme a perna já está.
  const th0 = kk.th0, v0 = kk.vth0;
  let thB = Math.min(A.thB * a, th0 + Math.min(0, v0) * tB * 0.5);
  thB = Math.max(thB, th0 - 12 * tB + Math.min(0, v0) * tB * 0.5, kk.thC - 1.4 * kk.vPe * (T - tB));
  const back = th0 - thB > 0.06 && tB > 0.012;
  const tb = back ? tB : 0;
  const thBv = back ? thB : th0;
  const thC = kk.thC;
  const vC = 0.3 * Math.max(0.3, thC - thBv) / Math.max(0.02, T - tb);
  const tL = kk.tLandK, thL = 0.32 + 0.1 * kk.run;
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
  const knBv = Math.min(Math.max(knB, kk.knC - vkM * Math.max(0.012, T - dk - tKB) / 1.6), kk.kn0);
  const knX = kk.knC + Math.max(0.03, (A.knX - kk.knC) * kk.seg);
  // Pico do joelho em T - dk; no contato ele já começa a frear para não passar do ponto.
  // (ponto fixo amortecido: vk depende de kP e kP do trecho seguinte, que depende de vk)
  let kP = kk.knC, vk = 0, tau = 0.05;
  for (let it = 0; it < 10; it++) {
    vk = clamp(2.2 * (kP - knBv) / Math.max(0.012, T - dk - tKB), 3, vkM);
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
  if (!direto) NK.push([tKB, knBv, 0]);
  NK.push([T - dk, kP, vk], [T - dk + tau, knX, 0], [tKt, knX - 0.15, null]);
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

const VB = { x: 0, y: 0, z: 0 };

export function kickPose(v, t, hasBall, ball) {
  const p = v.p;
  if (p.kickKind === 'throw') { if (v.kk) v.kk.on = false; return throwInPose(v, t, hasBall, ball); }
  // Voleio (p.kickStyle 'volley'): armado antes (p.volleyArmed, aerial.js
  // planVolleys), a bola ainda vem pelo ar e o contato é no tempo da simulação,
  // como num chute com a bola no pé (hasBall faz as vezes de "a bola vem").
  // Sem aviso (kickWind 0), a simulação soltou a bola no começo do gesto: o
  // contato desenhado é já (a perna vai à bola de onde está; a bola não pode
  // esperar o pé no desenho).
  const volley = p.kickStyle === 'volley';
  const coming = volley && !!p.volleyArmed;
  if (coming) hasBall = true;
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
    if (hold) { kk.ck = v.clock; holdOverlay(v, t, kk, ball); v.kickOn = false; kk.on = false; return; }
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
    kk.t0 = 0; kk.frozen = false; v.kickOn = true; kk.vol = volley;
    const wv = coming ? simContact(p.kickWind) : volley && !(p.kickWind > 0) ? 0 : undefined;
    start(v, p, t, ball, simEl, hasBall, wv, hasBall ? null : ball);
  }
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
      // Parado: a perna arma até o recuo e fica ali (o pé de apoio já plantado).
      // A simulação para o relógio do chute na metade do preparo; o desenho anda
      // pelo tempo do botão segurado (kickHold vai de 0 a 1 em pasChargeTime).
      kk.frozen = true;
      el = Math.max(kk.el, Math.min(kk.tB, simEl - kk.t0 + p.kickHold * PLAYER.pasChargeTime));
    } else {
      kk.holding = true; kk.on = false; v.kickOn = false;
      holdOverlay(v, t, kk, ball);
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
  // ---- perna de apoio: a corrida por baixo; contact.js a planta (cinemática
  // inversa). Plantado, o pé não gira junto com a pelve: a perna gira no quadril
  // (hy) o quanto a pelve e o corpo giram, e o pé fica apontado para onde pisou.
  const S = kk.i ? 'L' : 'R';
  const wY = smooth(kk.tLand - 0.06, kk.tLand, el) * (1 - smooth(kk.tOff, kk.tOff + 0.1, el)) * (1 - rel);
  if (wY > 0) {
    const legY = -angleDiff(-v.root.rotation.y, kk.psi) - (-UP.twist * 0.5 + UP.yawP);
    const hyS = clamp(kk.i ? legY : -legY, -0.9, 0.9);
    t['hy' + S] = lerp(t['hy' + S], hyS, wY);
  }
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
// (balanço depois do botão segurado, voleio): ela segue vindo até o pé. Depois
// (a simulação esperou a bola chegar): o gesto anda o atraso para a frente.
function releaseAt(v, p, kk, ball, el, alpha) {
  kk.released = true;
  kk.Bx = ball.px; kk.By = ball.py; kk.Bz = ball.pz;
  const rx0 = v.root.position.x - p.vx * alpha * SIM_DT, rz0 = v.root.position.z - p.vz * alpha * SIM_DT;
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
  start(v, p, t, ball, dq, hasBall, hasBall ? Math.max(0, dq + falta * SIM_DT) : 0, hasBall ? null : ball);
}

// Corpo armando por cima da corrida enquanto o botão do passe está segurado:
// abaixa um pouco, o braço oposto abre, a cabeça fica na bola e a perna do
// passe recua mais quando passa atrás do corpo (sem travar a passada).
function holdOverlay(v, t, kk, ball) {
  const p = v.p, w = clamp(0.5 + 0.5 * p.kickHold, 0, 1);
  const i = kk.i, K = i ? 'R' : 'L', F = v.feet[i];
  t.drop += 0.025 * w; t.lean -= 0.06 * w; t.nod -= 0.22 * w;
  t.abA += (i ? 0.3 : -0.3) * w; t.abd += 0.06 * w;
  t.twist += (i ? -0.08 : 0.08) * w;
  const cock = w * (1 - F.wc) * smooth(0.15, -0.25, F.f);
  t['th' + K] -= 0.25 * cock; t['kn' + K] -= 0.5 * cock;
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
  kk.pulo = true;
  for (const k of UPPER) kk.e1[k] = ENTRY[k];
}

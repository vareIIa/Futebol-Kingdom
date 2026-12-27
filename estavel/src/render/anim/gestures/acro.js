// O corpo no ar: bicicleta, tesoura, peixinho e o salto do cabeceio (src/sim/acrobatics.js e
// heading.js dizem quando ele sobe, quando e onde encontra a bola, a altura do quadril no ar e a
// hora em que volta ao chão).
//
// O gesto é escrito em fases, u: 0 começo · 1 sai do chão · 2 encontra a bola · 3 chega ao
// gramado. Pedido em cima da hora, as mesmas fases só passam mais depressa. Cada junta sai de
// onde estava, com a velocidade que tinha, e passa pelos pontos da tabela. O que é exato se
// calcula: o pé de impulso fica plantado onde pisou, o quadril no ar só obedece à gravidade e,
// no contato, a perna (ou a testa) é resolvida para encostar na bola onde ela vai estar.
//
// Escrito para o pé direito (no esquerdo, espelhado). K: o lado do pé que bate; S: o outro.
import * as THREE from 'three';
import { BALL, SIM_DT } from '../../../config.js';
import { angleDiff, clamp } from '../../../sim/util.js';
import { voando } from '../../../sim/acrobatics.js';
import { FOOT, LMAX, SHIN, TOE, inclina, lerp, smooth } from '../rig.js';
import { FACES, bodyM, fix, footPt, legExact, pernaNaBola, trk } from './kick.js';
import { toSpine } from './reach.js';
import { noGramado } from './hands.js';
import { abre } from './after.js';

const G = BALL.gravity, R = BALL.radius;

// inc: o quadril inteiro virando (positivo: de costas para o chão) · lean: a coluna, além dele ·
// roll, sway, twist: positivos para o lado S · frente: quadril à frente da raiz · ab: braço aberto
// para o lado · nod: sem ela, os olhos vão na bola.
// impulso: de que pé sai do chão e onde ele pisa (à frente, para fora) · bate: velocidade da
// coxa e do joelho no contato (rad/s), quanto a coxa ainda anda depois e a perna aberta ·
// mao: onde as palmas chegam ao gramado (quais, à frente, para o lado, cotovelo). No cabeceio, K é a
// perna que sobe no impulso e a que pisa primeiro na volta.
const GESTO = {
  bicicleta: {
    impulso: ['K', 0.1, 0.02], bate: [9, 13, 0.55, 0], mao: ['KS', -0.62, 0.6, [-0.6, -0.1, 1]],
    inc: [[0.6, 0.1], [1, 0.5], [1.6, 1.12], [2, 1.42], [2.4, 1.56], [3, 1.6]],
    lean: [[0.6, 0.08], [1, 0.25], [1.6, 0], [2, -0.42], [2.5, -0.5], [3, -0.3]],
    roll: [[1, 0], [2, 0.22], [2.6, 0.12], [3, 0]], sway: [[1, 0], [2, -0.1], [3, 0]], twist: [[1, 0.1], [1.6, 0.2], [2, -0.1], [2.4, -0.25], [3, 0]],
    frente: [2, 0.02, -0.24],
    thK: [[1.35, 0.3], [1.7, 1], [2.62, 1.6], [3, 1]], knK: [[1.35, -1.6], [1.7, -1.85], [2.62, -0.6], [3, -1.3]], hxK: [[1.6, 0.05], [2.5, 0.05], [3, 0.1]],
    thS: [[0.4, 0.3], [1, 1.35], [1.5, 1.65], [2, 0.6], [2.5, 0.5], [3, 0.9]], knS: [[0.4, -1.1], [1, -1.5], [1.5, -0.95], [2, -1.05], [2.5, -1.25], [3, -1.6]], hxS: [[1, 0.05], [2, 0.12], [3, 0.15]],
    shK: [[0.5, -0.4], [1, 0.6], [1.5, 0.35], [2, -0.5], [3, -0.55]], elK: [[0.5, 0.7], [1, 0.9], [2, 0.35], [3, 0.4]], abK: [[0.5, 0.4], [1, 1], [2, 1.15], [3, 0.95]],
    shS: [[0.5, -0.2], [1, 0.95], [1.5, 0.6], [2, -0.3], [3, -0.55]], elS: [[0.5, 0.7], [1, 0.8], [2, 0.35], [3, 0.4]], abS: [[0.5, 0.4], [1, 0.8], [2, 1.05], [3, 0.95]],
  },
  tesoura: {
    impulso: ['S', 0.02, 0.05], bate: [10, 11, 0.5, 0.22], mao: ['S', 0.16, 0.68, [-0.4, 1, 0]],
    inc: [[0.6, 0.05], [1, 0.12], [1.5, 0.25], [2, 0.36], [2.5, 0.15], [3, -0.03]],
    lean: [[0.6, 0.05], [1, 0.12], [1.5, 0.05], [2, -0.22], [2.5, -0.2], [3, -0.08]],
    roll: [[0.5, 0.12], [1, 0.5], [1.5, 1.02], [2, 1.35], [2.5, 1.4], [3, 1.32]], sway: [[1, 0.05], [2, 0.05], [2.5, -0.2], [3, -0.34]], twist: [[1, 0.35], [1.5, 0.35], [2, -0.1], [2.4, -0.3], [3, 0]],
    frente: [2, 0, 0],
    thK: [[0.5, -0.3], [1, -0.5], [1.5, -0.3], [2.65, 1.05], [3, 0.8]], knK: [[0.5, -1.1], [1, -1.7], [1.5, -1.95], [2.65, -0.5], [3, -0.55]], hxK: [[1, 0.35], [1.5, 0.45], [2.65, 0.35], [3, 0.42]],
    thS: [[1.45, 0.75], [2, 0], [2.5, 0.25], [3, 0.55]], knS: [[1.45, -1.25], [2, -1.05], [3, -1.2]], hxS: [[2, 0], [3, -0.22]],
    shK: [[0.5, 0.2], [1, 0.8], [1.5, 0.3], [2, -0.65], [2.4, -0.3], [3, 0.35]], elK: [[0.5, 0.7], [1, 0.8], [2, 0.6], [3, 0.45]], abK: [[0.5, 0.5], [1, 0.9], [1.8, 1.1], [2.4, 0.8], [3, 1.1]],
    shS: [[0.5, -0.2], [1, 0.4], [2, 0.6], [2.5, 0.4], [3, 0.3]], elS: [[0.5, 0.7], [1, 0.7], [2, 0.4], [3, 0.35]], abS: [[0.5, 0.6], [1, 1.2], [2, 1.3], [3, 0.8]],
  },
  peixinho: {
    impulso: ['K', -0.05, 0], bate: null, mao: ['KS', 0.8, 0.32, [-1, -0.4, 0.7]],
    inc: [[0.5, -0.25], [1, -0.75], [1.5, -1.1], [2.5, -1.42], [3, -1.5]],
    lean: [[0.5, -0.12], [1, 0], [1.5, 0.4], [2, -0.1], [2.3, -0.2], [3, 0.35]],
    roll: [[1, 0], [3, 0]], sway: [[1, 0], [3, 0]], twist: [[1, 0], [3, 0]], frente: [2, 0.05, 0.05],
    thK: [[1.5, -0.15], [2, -0.1], [2.5, -0.2], [3, -0.25]], knK: [[1.5, -0.3], [2, -0.45], [2.5, -0.7], [3, -0.95]], hxK: [[2, 0.08], [3, 0.12]],
    thS: [[0.5, 0.5], [1, 0.45], [1.5, 0.05], [2, -0.05], [3, -0.15]], knS: [[0.5, -1.1], [1, -1.3], [1.5, -0.8], [2, -0.35], [2.5, -0.55], [3, -0.7]], hxS: [[2, 0.1], [3, 0.15]],
    shK: [[0.5, -0.5], [1, 1.2], [1.5, 1.5], [2, 0.5], [2.5, 1.5], [3, 1.9]], elK: [[0.5, 0.8], [1, 0.9], [2, 1], [2.6, 0.5], [3, 0.7]], abK: [[0.5, 0.3], [1, 0.5], [2, 1.1], [2.6, 0.6], [3, 0.35]],
    shS: [[0.5, -0.3], [1, 1.3], [1.5, 1.6], [2, 0.6], [2.5, 1.5], [3, 1.9]], elS: [[0.5, 0.8], [1, 0.9], [2, 1.1], [2.6, 0.5], [3, 0.7]], abS: [[0.5, 0.3], [1, 0.5], [2, 1], [2.6, 0.6], [3, 0.35]],
    nod: [[0.5, 0.2], [1, 0.5], [1.6, 0.55], [2, 0.7], [2.5, 0.6], [3, 0.65]],
  },
  // Sobe com o joelho e os braços, arqueia as costas com os calcanhares para trás e chicoteia: o
  // tronco vai à bola, as pernas vêm à frente dele.
  cabeca: {
    impulso: ['S', 0.02, 0.02], bate: null, mao: null,
    inc: [[0.55, -0.12], [1, 0.02], [1.6, 0.16], [2, -0.1], [2.35, -0.3], [3, -0.16]],
    lean: [[0.55, -0.08], [1, 0.1], [1.62, 0.3], [2, -0.14], [2.3, -0.38], [3, -0.2]],
    roll: [[1, 0], [3, 0]], sway: [[1, 0], [3, 0]], twist: [[1, 0.12], [3, 0]], frente: [2, 0, 0],
    thK: [[0.5, 0.35], [1, 1.05], [1.55, 0.05], [2, 0.3], [2.35, 0.75], [3, 0.5]], knK: [[0.5, -1.15], [1, -1.5], [1.55, -1.35], [2, -0.95], [2.4, -0.7], [3, -0.42]], hxK: [[1, 0.04], [3, 0.03]],
    thS: [[1.5, -0.5], [2, 0], [2.35, 0.45], [3, 0.1]], knS: [[1.5, -1.2], [2, -1], [2.4, -0.75], [3, -0.55]], hxS: [[1.5, 0.08], [3, 0.03]],
    shK: [[0.5, -0.75], [1, 0.75], [1.5, 0.95], [2, -0.1], [2.4, -0.35], [3, 0]], elK: [[0.5, 0.6], [1, 1.35], [1.5, 1.6], [2, 1.35], [3, 0.9]], abK: [[0.5, 0.35], [1, 0.75], [1.5, 1.05], [2, 0.95], [3, 0.6]],
    shS: [[0.5, -0.6], [1, 0.95], [1.5, 0.8], [2, -0.25], [2.4, -0.45], [3, -0.1]], elS: [[0.5, 0.7], [1, 1.45], [1.5, 1.7], [2, 1.4], [3, 0.95]], abS: [[0.5, 0.4], [1, 0.85], [1.5, 1.15], [2, 1], [3, 0.6]],
    nod: [[0.6, 0.15]],
  },
};
// Cabeceio, depois da bola: quanto a mais o tronco vai e a cabeça desce (-) ou sobe, conforme o que
// ele fez com ela (p.headKind). Para o gol a testa desce; afastando, o corpo estala inteiro e ela
// termina alta; no passe, golpe curto; na casquinha, ela passa e a cabeça vai para trás.
export const GOLPE = { goal: [-0.22, -0.42], clear: [-0.26, 0.05], pass: [-0.06, -0.12], flick: [-0.02, 0.08], raspa: [0.1, 0.3] };
const RETA = [[1.2, 0], [3, 0]]; // (perna sem giro próprio)
// Tornozelo em relação à canela, fora do contato: [saída, no ar, depois da bola, no chão].
const SOLTO = [-0.6, -0.45, -0.8, -0.3];

const PERNA = ['th', 'kn', 'hx', 'hy'];
const P = {}, LG = { th: 0, kn: 0, hx: 0, hy: 0, aj: 0, ar: 0 };
const _a = new THREE.Vector3(), _B = new THREE.Vector3(), _E = new THREE.Euler(), _M = new THREE.Matrix4(), _M2 = new THREE.Matrix4();

// Tempo do gesto no quadro desenhado: entre um passo da simulação e outro.
export const tempo = (v) => Math.max(0, v.p.acroT - (1 - (v.alpha ?? 1)) * SIM_DT);

// Chamada no fim do solve (view.js): manda no corpo inteiro e fixa a altura do quadril (t.fly).
export function acroPose(v, t, dt, ball) {
  const p = v.p, Z = v.ac || (v.ac = { on: false, N: {}, pe: {} });
  if (!voando(p) || !v.cur) { Z.on = false; return; }
  const T = tempo(v);
  if (!Z.on) comeca(v, Z, p);
  const N = Z.N, M = GESTO[p.acroK], g = (k) => trk(N[k], T), L = p.acroL, u = fase(p, T);
  quadril(N, T, L, t); t.drop = 0;
  for (let i = 0; i < 2; i++) {
    const Q = i ? 'R' : 'L', X = (i === 1) === (L > 0) ? 'K' : 'S';
    for (const k of PERNA) t[k + Q] = g(k + X);
    t['sh' + Q] = g('sh' + X); t['el' + Q] = g('el' + X); t['tw' + Q] = Z.tw[i] * (1 - smooth(0, 0.8, u)); abre(t, i, 1, g('ab' + X));
    t['am' + Q] = 0; t['an' + Q] = inclina(t) + t['th' + Q] + t['kn' + Q] + g('aj' + X);
    if (M.mao && M.mao[0].includes(X)) noGramado(v, i, smooth(2.68, 2.97, u), M.mao[1], (i ? 1 : -1) * M.mao[2], M.mao[3]);
    v.hands.fist[i] = lerp(v.hands.fist[i], -0.35, smooth(0.8, 1.4, u)); // (mãos abertas)
  }
  const s = T - p.acroO; // no ar, só a gravidade
  t.fly = s < 0 ? trk(Z.h, T) : p.acroH + p.acroV * s - 0.5 * G * s * s;
  if (u > 2.2 && p.acroK !== 'cabeca') t.fly = Math.max(t.fly, rente(t)); // (quem salta para cabecear cai em pé)
  impulso(v, t, Z.pe, T, p.acroO);
  if (p.acroK === 'cabeca') pousaEmPe(v, t, Z, p, T);
  noPonto(t, Z, p, T);
  if (N.nod) { v.firme = smooth(1.2, 1.8, u) * (1 - smooth(2.1, 2.6, u)); t.nod = g('nod'); t.head = g('cab'); } else olha(v, t, dt, ball, u);
  const X = v.exprS, f = smooth(1.3, 1.9, u) * (1 - smooth(2.2, 2.8, u));
  if (f > X.on) { X.on = f; X.open = 0.45 * f; X.raise = 0; X.frown = 0.9 * f; X.smile = 0; }
}

// Fase u do instante T, e o contrário.
const fase = (p, T) => (T < p.acroO ? T / p.acroO : T < p.acroC ? 1 + (T - p.acroO) / (p.acroC - p.acroO) : 2 + (T - p.acroC) / (p.acroG - p.acroC));
const hora = (p, u) => (u <= 1 ? u * p.acroO : u <= 2 ? p.acroO + (u - 1) * (p.acroC - p.acroO) : p.acroC + (u - 2) * (p.acroG - p.acroC));
// Onde a raiz vai estar no instante b (a simulação muda a velocidade por igual até sair do chão).
const _r = { x: 0, z: 0 };
function raiz(p, b) {
  const o = Math.max(0, p.acroO - p.acroT), s = b - p.acroT - o;
  _r.x = p.x + (p.acroV0X + p.acroV1X) * o / 2 + p.acroV1X * s; _r.z = p.z + (p.acroV0Z + p.acroV1Z) * o / 2 + p.acroV1Z * s;
  return _r;
}
function quadril(N, T, L, o) {
  o.lean = trk(N.lean, T); o.pitch = trk(N.inc, T) - 0.4 * o.lean;
  o.roll = -L * trk(N.roll, T); o.sway = -L * trk(N.sway, T); o.twist = L * trk(N.twist, T);
  o.yawP = trk(N.yaw, T); o.fwdS = trk(N.frente, T); o.shift = trk(N.lado, T);
}

function comeca(v, Z, p) {
  const M = GESTO[p.acroK], N = Z.N = {}, c = v.cur, L = p.acroL, ik = L > 0 ? 1 : 0, s0 = {};
  Z.on = true; Z.po = null; Z.ex = Z.ez = 0; Z.tw = [c.twL, c.twR];
  Z.h = [[0, v.body.position.y, 0], [p.acroO, p.acroH, p.acroV]];
  // De onde cada trilha parte: da pose desenhada, com a velocidade que ela tinha. (As pernas, das
  // articulações: com o pé plantado, contact.js as mexe depois da pose.)
  s0.inc = [inclina(c), 0]; s0.lean = [c.lean, 0]; s0.roll = [-L * c.roll, 0]; s0.sway = [-L * c.sway, 0]; s0.twist = [L * c.twist, 0]; s0.nod = [c.nod, 0];
  for (let i = 0; i < 2; i++) {
    const Q = i ? 'R' : 'L', X = i === ik ? 'K' : 'S', pe = i ? v.legR : v.legL, h = pe.hip.rotation;
    const de = { th: h.z, kn: pe.knee.rotation.z, hx: i ? -h.x : h.x, hy: c['hy' + Q] };
    for (const k of PERNA) s0[k + X] = [de[k], clamp(v.curV[k + Q] || 0, -9, 9)];
    s0['sh' + X] = [c['sh' + Q], clamp(v.curV['sh' + Q] || 0, -6, 6)]; s0['el' + X] = [c['el' + Q], 0];
    s0['ab' + X] = [i ? c.abd - c.abA : c.abd + c.abA, 0]; s0['aj' + X] = [pe.ankle.rotation.z, 0];
  }
  // (Um ponto calculado vale mais que o da tabela na mesma hora.)
  const nos = (k, mais = [], m = 1) => fix([[0, ...s0[k]], ...(M[k] || RETA).map(([u, x]) => [hora(p, u), x * m, null]).filter((n) => !mais.some((m) => Math.abs(m[0] - n[0]) < 0.004)), ...mais].sort((a, b) => a[0] - b[0]));
  const O = p.acroO, C = p.acroC, F = p.acroG, cf = Math.cos(p.acroF), sf = Math.sin(p.acroF);
  for (const k of ['inc', 'lean', 'roll', 'sway', 'twist']) N[k] = nos(k);

  // O contato: onde a bola está para o corpo nessa hora (se ele for parar em outro lugar, noPonto), e o corpo alinhado com o gol.
  const dx = p.acroX - p.acroPX, dz = p.acroZ - p.acroPZ;
  _B.set(dx * cf + dz * sf, p.acroY, cf * dz - sf * dx);
  const sC = C - O, H = p.acroH + p.acroV * sC - 0.5 * G * sC * sC;
  const rumo = p.acroK === 'bicicleta' ? -clamp(angleDiff(p.acroF, p.acroA + Math.PI), -0.6, 0.6) : 0;
  N.yaw = fix([[0, c.yawP, 0], [hora(p, 1.6), rumo, null], [F, rumo, 0]]);
  N.frente = [[0, M.frente[1], 0]]; N.lado = [[0, 0, 0]];
  quadril(N, C, L, P);
  if (M.bate) { LG.hx = M.bate[3]; Z.falta = encosta(H, ik, LG, p.acroK === 'tesoura'); N.roll = nos('roll', [[C, -L * P.roll, null]]); } else if (p.acroK === 'peixinho') {
    N.nod = nos('nod'); N.cab = fix([[0, c.head, 0], [hora(p, 0.9), 0, 0]]);
    Z.falta = testa(H, trk(N.nod, C), 0, -1.85, -0.5); N.inc = nos('inc', [[C, inclina(P), null]]);
  } else {
    // A cabeça, com os ombros, vira para o rumo da testa; o pescoço dá a inclinação dela.
    const vira = angleDiff(p.acroF, p.acroA), [mais, desce] = GOLPE[p.headKind] || GOLPE.pass, lean = trk(N.lean, C);
    P.twist = -0.45 * vira;
    let nod = 0;
    for (let it = 0; it < 4; it++) { nod = clamp(p.acroE - inclina(P) - 0.6 * lean, -0.8, 0.85); Z.falta = testa(H, nod, vira, -0.7, 0.25); }
    const a = inclina(P), segue = hora(p, 2.35);
    N.inc = nos('inc', [[C, a, null], [segue, a + mais, null]]); N.twist = nos('twist', [[C, L * P.twist, null]]);
    N.nod = nos('nod', [[C, nod, null], [segue, clamp(nod + desce, -0.7, 0.6), null], [F, -0.05, 0]]);
    N.cab = fix([[0, c.head, 0], [hora(p, 1), 0.8 * vira, null], [C, vira, null], [hora(p, 2.4), 0.8 * vira, null], [F, 0.2 * vira, 0]]);
  }
  N.frente = fix([[0, c.fwdS, 0], [O, 0, null], [C, P.fwdS, null], [F, M.frente[2], 0]]);
  N.lado = fix([[0, c.shift, 0], [O, 0, null], [C, P.shift, null], [F, 0, 0]]);

  const pe = pisa(v, Z.pe, p, M, N, cf, sf, H), dobra = p.acroK === 'cabeca' ? lerp(0.5, 1, clamp((F - O - 0.28) / 0.24, 0, 1)) : 1; // (num salto baixo as pernas mal se dobram)
  const bate = M.bate ? { th: [[C, LG.th, M.bate[0]], [hora(p, 2.25), LG.th + M.bate[2], null]], kn: [[C, LG.kn, M.bate[1]], [hora(p, 2.25), -0.12, null]], hx: [[C, LG.hx, null]], hy: [] } : null;
  for (const X of ['K', 'S']) {
    for (const k of PERNA) N[k + X] = nos(k + X, [...(X === 'K' && bate ? bate[k] : []), ...(pe && M.impulso[0] === X ? pe[k] : [])], dobra);
    N['aj' + X] = fix([[0, ...s0['aj' + X]], [O, SOLTO[0], null], [hora(p, 1.6), SOLTO[1], null], ...(X === 'K' && M.bate ? [[C, LG.aj, 0], [hora(p, 2.3), SOLTO[2], null]] : []), [F, SOLTO[3], 0]]);
    for (const k of ['sh', 'el', 'ab']) N[k + X] = nos(k + X);
  }
}

// Peito do pé na bola (_B), com o quadril a H do chão. A perna fica no plano que passa por ela:
// para isso o quadril anda para o lado (bicicleta) ou o corpo deita um pouco mais ou menos
// (tesoura, com a perna aberta de L.hx). A distância decide o tornozelo (mais esticado, alcança
// mais) e o joelho. Devolve quanto faltou (m).
const PERTO = 0.8, LONGE = 0.94; // do quadril à bola, com a perna quase esticada (m)
function encosta(H, i, L, deita) {
  const z = i ? 0.1 : -0.1, f0 = P.fwdS, s0 = P.shift, r0 = P.roll, a = i ? -L.hx : L.hx;
  // A bola a partir da articulação do quadril, no plano da perna; devolve quanto ela está fora dele.
  const naPerna = () => { _a.copy(_B).applyMatrix4(_M.copy(bodyM(P, H)).invert()); const fora = _a.z - z - _a.y * Math.tan(a); _a.y /= Math.cos(a); return fora; };
  for (let it = 0; it < 6; it++) {
    const dz = naPerna();
    if (deita) { P.roll += 0.01; const k = (naPerna() - dz) / 0.01; P.roll = clamp(P.roll - 0.01 - dz / k, r0 - 0.5, r0 + 0.5); }
    else { const e = bodyM(P, H).elements, k = dz / (e[8] * e[8] + e[10] * e[10]); P.fwdS += e[8] * k; P.shift = clamp(P.shift + e[10] * k, s0 - 0.22, s0 + 0.22); }
    naPerna();
    const D = Math.hypot(_a.x, _a.y), quer = clamp(D, PERTO, LONGE);
    if (Math.abs(D - quer) < 1e-3) continue;
    _a.set(0, 0, z).applyMatrix4(bodyM(P, H)); // o quadril se aproxima ou se afasta dela, na horizontal
    const hx = _B.x - _a.x, hz = _B.z - _a.z, l = Math.hypot(hx, hz) || 1, k = 1 - Math.sqrt(Math.max(0, quer * quer - (_B.y - _a.y) ** 2)) / l;
    P.fwdS = clamp(P.fwdS + hx * k, f0 - 0.25, f0 + 0.25); P.shift = clamp(P.shift + hz * k, s0 - 0.22, s0 + 0.22);
  }
  naPerna();
  L.aj = clamp(-0.75 - 5.1 * (Math.hypot(_a.x, _a.y) - 0.894), -1.15, -0.35); L.hy = 0;
  pernaNaBola(L, _a.x, _a.y, true);
  const F = FACES.instep;
  return footPt(P, H, i, L, F.p[0] + F.n[0] * R, F.p[1] + F.n[1] * R, 0, _a).distanceTo(_B);
}
// O centro da bola encostada na testa, no referencial do corpo na pose q, com o quadril a H do chão,
// a cabeça inclinada de nod e virada de vira (+ para a direita). (Como em rig.js.)
const TESTA = [0.213, 0.037]; // a partir da cabeça (à frente, acima)
export function naTesta(q, H, nod, vira) {
  _M.copy(bodyM(q, H)).multiply(_M2.makeRotationFromEuler(_E.set(q.sway, q.twist, q.lean * 0.6)).setPosition(0, 0.1, 0));
  _M.multiply(_M2.makeRotationFromEuler(_E.set(-q.sway * 0.5 - 0.6 * clamp(q.roll + 0.5 * q.sway, -0.6, 0.6), -vira - q.twist * 0.5, nod)).setPosition(0, 0.72, 0));
  return _a.set(TESTA[0], TESTA[1], 0).applyMatrix4(_M);
}
// Testa na bola (_B): o corpo inclina, entre a e b, até ela ficar na altura dela, e o quadril vai atrás.
function testa(H, nod, vira, a, b) {
  const ponto = (inc) => { P.pitch = inc - 0.4 * P.lean; return naTesta(P, H, nod, vira); };
  for (let it = 0; it < 24; it++) { const m = (a + b) / 2; if (ponto(m).y < _B.y) a = m; else b = m; } // (quanto mais deitado, mais baixa)
  ponto((a + b) / 2);
  P.fwdS = clamp(P.fwdS + _B.x - _a.x, -0.3, 0.35); P.shift = clamp(P.shift + _B.z - _a.z, -0.25, 0.25);
  return ponto((a + b) / 2).distanceTo(_B);
}

// Um encontrão no ar tira o corpo do caminho: no contato ele se estica o que falta, e depois volta.
function noPonto(t, Z, p, T) {
  if (T > p.acroO && p.acroT <= p.acroC + 1e-6) { const R = raiz(p, p.acroC); Z.ex = p.acroPX - R.x; Z.ez = p.acroPZ - R.z; }
  if (!Z.ex && !Z.ez) return;
  const w = T < p.acroC ? smooth(p.acroO, p.acroC, T) : 1 - smooth(p.acroC, p.acroC + 0.22, T), c = Math.cos(p.acroF), s = Math.sin(p.acroF);
  t.fwdS += w * clamp(Z.ex * c + Z.ez * s, -0.2, 0.2); t.shift += w * clamp(c * Z.ez - s * Z.ex, -0.2, 0.2);
}

// Volta ao chão em pé: a perna da frente pisa onde o corpo vai passar por cima dela, e, no embalo, a
// outra já vem para o passo seguinte; parado, pisam as duas.
function pousaEmPe(v, t, Z, p, T) {
  const falta = p.acroG - T, w = smooth(0.11, 0.012, falta);
  if (!w) return;
  const L = p.acroL, s = Math.hypot(p.vx, p.vz), corre = smooth(1.5, 3.2, s);
  if (!Z.po) {
    const R = raiz(p, p.acroG), a = s > 0.8 ? Math.atan2(p.vz, p.vx) : p.facing, c = Math.cos(a), n = Math.sin(a), f = 0.1 + 0.035 * s;
    // (Até onde a perna vai, com o quadril nessa altura: correndo de lado, o pé cruzado alcança menos.)
    const ar = p.acroG - p.acroO, h = p.acroH + p.acroV * ar - 0.5 * G * ar * ar - FOOT, vai = Math.sqrt(Math.max(0.01, (LMAX - 0.015) ** 2 - h * h));
    const q = (d, l, lado) => {
      const hx = -0.1 * lado * Math.sin(p.facing), hz = 0.1 * lado * Math.cos(p.facing), x = d * c - l * n - hx, z = d * n + l * c - hz, k = Math.min(1, vai / (Math.hypot(x, z) || 1));
      return { x: R.x + hx + x * k, z: R.z + hz + z * k };
    };
    Z.po = [q(f, 0.09 * L, L), q(-0.1, -0.1 * L, -L)];
  }
  for (let k = 0; k < 2; k++) {
    const i = (L > 0) === (k === 0) ? 1 : 0, F = v.footAt[i], W = w * (k ? 1 - corre : 1), S = i ? 'R' : 'L';
    F.x = Z.po[k].x; F.z = Z.po[k].z; F.y = FOOT; F.w = W; t['an' + S] = lerp(t['an' + S], 0, W);
  }
  // (O joelho que vai dar o passo seguinte vem dobrado.)
  const S = L > 0 ? 'L' : 'R', k = corre * w;
  t['th' + S] += 0.12 * k; t['kn' + S] -= 0.6 * k;
}

// Pé de impulso: se já está no chão perto do lugar, fica; senão dá o último passo até ele.
// Devolve os ângulos dessa perna na hora de sair do chão (de onde ela segue pelo ar).
function pisa(v, Q, p, M, N, cf, sf) {
  const O = p.acroO, [X, f, o] = M.impulso, i = (X === 'K') === (p.acroL > 0) ? 1 : 0, A = v.ankW[i], V = v.ankV[i], s = (i ? 1 : -1) * (0.1 + o);
  const { x: rx, z: rz } = raiz(p, O);
  const x = rx + f * cf - s * sf, z = rz + f * sf + s * cf, dist = Math.hypot(A.x - x, A.z - z), fica = A.y < 0.1 && (O < 0.12 || dist < 0.2), tp = fica ? 0 : Math.min(0.55 * O, 0.14);
  const kv = tp ? Math.min(1, 3 * dist / tp / (Math.hypot(V.x, V.z) || 1)) : 0; // (o embalo que ele traz não o faz passar do ponto e voltar)
  Object.assign(Q, { i, on: fica || O >= 0.12, x0: A.x, y0: A.y, z0: A.z, vx: V.x * kv, vz: V.z * kv, x: fica ? A.x : x, z: fica ? A.z : z, tp, cf, sf });
  if (!Q.on) return null;
  ondePisa(Q, O, O);
  quadril(N, O, p.acroL, P);
  const dx = Q.px - rx, dz = Q.pz - rz;
  const J = legExact(P, p.acroH, i, { th: 0, kn: 0, hx: 0, hy: 0, aj: 0, ar: 0 }, dx * cf + dz * sf, Q.py, cf * dz - sf * dx);
  return { th: [[O, J.th, null]], kn: [[O, J.kn, null]], hx: [[O, J.hx, null]], hy: [] };
}
// O tornozelo dele no instante T (Q.px, py, pz) e quanto o calcanhar já subiu (Q.q).
function ondePisa(Q, T, O) {
  if (T < Q.tp) {
    const u = T / Q.tp, u2 = u * u, u3 = u2 * u, a = 2 * u3 - 3 * u2 + 1, b = (u3 - 2 * u2 + u) * Q.tp;
    Q.px = a * Q.x0 + b * Q.vx + (1 - a) * Q.x; Q.pz = a * Q.z0 + b * Q.vz + (1 - a) * Q.z;
    Q.py = lerp(Q.y0, FOOT, smooth(0, 1, u)) + 0.05 * Math.sin(Math.PI * u) * (1 - 0.6 * u); Q.q = 0;
    return;
  }
  Q.q = 0.95 * smooth(O - 0.11, O + 0.02, T); // empurra o chão: o calcanhar sobe em volta da ponta
  const d = TOE * (1 - Math.cos(Q.q));
  Q.px = Q.x + d * Q.cf; Q.pz = Q.z + d * Q.sf; Q.py = FOOT + TOE * Math.sin(Q.q);
}
function impulso(v, t, Q, T, O) {
  if (!Q.on || T > O + 0.07) return;
  ondePisa(Q, T, O);
  const F = v.footAt[Q.i], S = Q.i ? 'R' : 'L', w = 1 - smooth(O, O + 0.07, T);
  F.x = Q.px; F.y = Q.py; F.z = Q.pz; F.w = w;
  t['an' + S] = lerp(t['an' + S], -Q.q, w);
}

// Olhos na bola (até onde o pescoço vai); caindo de costas, o queixo desce para o peito.
const O3 = [0, 0, 0];
function olha(v, t, dt, b, u) {
  const a = v.alpha ?? 1;
  toSpine(v, b.px + (b.x - b.px) * a, b.py + (b.y - b.py) * a, b.pz + (b.z - b.pz) * a, O3);
  const x = Math.max(O3[0], 0.12), k = 1 - Math.exp(-15 * dt), cai = smooth(2.45, 2.9, u);
  const nod = clamp(Math.atan2(O3[1] - 0.72, Math.hypot(x, O3[2])), -0.8, lerp(0.6, -0.35, cai)), vira = clamp(Math.atan2(O3[2], x), -1.1, 1.1) * (1 - 0.6 * cai);
  t.nod = v.cur.nod + (nod - v.cur.nod) * k; t.head = v.cur.head + (vira - t.twist * 0.5 - v.cur.head) * k;
}

// O mais baixo que o quadril pode ficar na pose c sem nada entrar no gramado, com o corpo virado
// para qualquer lado: [quadril (0) ou coluna (1), à frente, acima, para o lado, grossura].
const CORPO = [[0, -0.02, -0.03, 0.08, 0.12], [1, -0.01, 0.2, 0.05, 0.115], [1, 0, 0.37, 0.09, 0.115], [1, 0, 0.44, 0.2, 0.06], [1, 0.02, 0.68, 0, 0.115]];
export function rente(c) {
  let m = 9;
  const B = bodyM(c, 0);
  _M.copy(B).multiply(_M2.makeRotationFromEuler(_E.set(c.sway, c.twist, c.lean * 0.6)).setPosition(0, 0.1, 0));
  _M2.copy(B);
  for (const [o, x, y, z, r] of CORPO) for (let s = -1; s <= 1; s += 2) m = Math.min(m, _a.set(x, y, s * z).applyMatrix4(o ? _M : _M2).y - r);
  for (let i = 0; i < 2; i++) {
    const S = i ? 'R' : 'L', an = c['an' + S], canela = inclina(c) + c['th' + S] + c['kn' + S], pw = an + (canela - 0.3 - an) * clamp(c['am' + S], 0, 1);
    LG.th = c['th' + S]; LG.kn = c['kn' + S]; LG.hx = c['hx' + S]; LG.hy = c['hy' + S]; LG.aj = clamp(pw - canela, -1.2, 0.5); LG.ar = 0;
    m = Math.min(m, footPt(c, 0, i, LG, SHIN * Math.sin(LG.aj), SHIN * Math.cos(LG.aj), 0, _a).y - 0.06, footPt(c, 0, i, LG, 0, 0, 0, _a).y - FOOT, footPt(c, 0, i, LG, TOE, 0, 0, _a).y - 0.035);
  }
  return -m;
}

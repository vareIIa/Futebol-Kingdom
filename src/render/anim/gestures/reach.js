// Mão até um ponto: cinemática inversa do braço (ombro com dois eixos e
// cotovelo de dobradiça, como em poseRig). Serve para o goleiro pôr as mãos na
// bola (encaixe, mergulho, soco, bola segura), para empurrar o chão ao levantar
// e para os abraços da comemoração.
//
// Referencial da coluna (v.spine): x à frente, y para cima, z para a direita.
// O ombro fica em (0, OMBRO_Y, ±ARM_Z). O braço é: ombro → cotovelo (0,28 m) →
// centro da mão (HAND, no referencial do cotovelo; a palma fica para dentro).
import * as THREE from 'three';
import { clamp } from '../../../sim/util.js';
import { ARM_Z, CABECA, OMBRO_Y, TORSO, baixa } from '../body/shape.js';
import { BALL } from '../../../config.js';

export const UPPER = 0.28;
export const HAND = [0.005, -0.36, 0];
export const SH_Y = OMBRO_Y, SH_Z = ARM_Z;
const FORE = Math.hypot(HAND[0], HAND[1]), PHI = Math.atan2(HAND[0], -HAND[1]);
const MAXD = UPPER + FORE - 0.004;

// Ângulos do braço para o centro da mão chegar a (x, y, z), relativo ao ombro.
// o.sh: braço para a frente · o.el: cotovelo · o.rx: rotação x do ombro (a de
// poseRig: abd + abA no esquerdo, -(abd - abA) no direito). mem (opcional)
// guarda de que lado do ombro o braço trabalha (por baixo ou por cima), para não
// trocar de solução a cada quadro quando o alvo passa na altura do ombro.
export function armIK(o, x, y, z, mem) {
  const h = Math.hypot(y, z);
  let up = y >= 0;
  if (mem) {
    // Só troca com folga (o alvo bem acima ou bem abaixo do ombro).
    if (mem.up !== undefined && Math.abs(y) < 0.35 * h + 0.03) up = mem.up;
    mem.up = up;
  }
  const py = up ? h : -h;
  o.rx = h > 1e-4 ? Math.atan2(z / py, y / py) : 0;
  const D = clamp(Math.hypot(x, py), 0.12, MAXD);
  const g = Math.acos(clamp((D * D - UPPER * UPPER - FORE * FORE) / (2 * UPPER * FORE), -1, 1));
  const b = Math.atan2(FORE * Math.sin(g), UPPER + FORE * Math.cos(g));
  o.sh = Math.atan2(x, -py) - b;
  o.el = Math.max(0, g - PHI);
  return o;
}

const AL = { sh: 0, el: 0, rx: 0 }, AR = { sh: 0, el: 0, rx: 0 };
// Leva as mãos a pontos no referencial da coluna (L e R: [x, y, z] ou null), com
// pesos wL e wR sobre a pose que já está em t. m (opcional): memória por braço.
export function reachArms(t, L, R, wL, wR = wL, m = null) {
  let xL = t.abd + (t.abA || 0), xR = -(t.abd - (t.abA || 0));
  if (L && wL > 0) {
    armIK(AL, L[0], L[1] - SH_Y, L[2] + SH_Z, m && (m.L || (m.L = {})));
    t.shL += (AL.sh - t.shL) * wL; t.elL += (AL.el - t.elL) * wL; xL += (AL.rx - xL) * wL;
  }
  if (R && wR > 0) {
    armIK(AR, R[0], R[1] - SH_Y, R[2] - SH_Z, m && (m.R || (m.R = {})));
    t.shR += (AR.sh - t.shR) * wR; t.elR += (AR.el - t.elR) * wR; xR += (AR.rx - xR) * wR;
  }
  t.abd = (xL - xR) / 2; t.abA = (xL + xR) / 2;
  // (A conta é com o braço sem giro próprio.)
  if (L) t.twL *= 1 - wL; if (R) t.twR *= 1 - wR;
}

// Ponto do mundo → referencial da coluna (com as matrizes do último quadro e a
// raiz já no lugar deste: chame v.root.updateMatrixWorld antes).
const _m = new THREE.Matrix4(), _v = new THREE.Vector3();
export function toSpine(v, x, y, z, out) {
  _m.copy(v.spine.matrixWorld).invert();
  _v.set(x, y, z).applyMatrix4(_m);
  out[0] = _v.x; out[1] = _v.y; out[2] = _v.z;
  return out;
}
// Mãos na bola na pose final (view.js chama depois de poseRig): a mistura de camadas
// e a inércia ainda mexem no corpo depois dos gestos, e a bola desenhada não sai de
// perto da simulação (OFF_MAX). As palmas encostam na bola dos dois lados e um pouco
// atrás dela (entre ela e o corpo), dedos no rumo do braço: goleiro e lateral.
// H: { w (peso), x, y, z (centro da bola no mundo), l, r (quanto de cada mão vai: a que
// fica sozinha espalma por trás da bola) }.
const LS = [0, 0, 0], CP = [0, 0, 0], CF = [0, 0, 0], CN = [0, 0, 0], CE = [0, 0, 0];
export function gripBall(v, H) {
  if (!(H.w > 0)) return;
  v.root.updateMatrixWorld(true);
  toSpine(v, H.x, H.y, H.z, LS);
  let ux = LS[0], uy = LS[1] - SH_Y, uz = LS[2]; const l = Math.hypot(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l;
  for (let i = 0; i < 2; i++) {
    const sg = i ? 1 : -1, one = 1 - (i ? H.l : H.r); // one: sozinha, por trás e por baixo
    // q: do centro da bola à palma. Dedos: para longe do ombro e para cima, tangentes à bola.
    let qx = -0.5 * ux - 0.9 * one, qy = -0.5 * uy - 0.4 * one, qz = -0.5 * uz + sg * (1 - 0.7 * one); const q = Math.hypot(qx, qy, qz); qx /= q; qy /= q; qz /= q;
    const fx = 0.9 * ux, fy = 0.9 * uy + 0.5, fz = 0.9 * uz, d = fx * qx + fy * qy + fz * qz;
    CP[0] = LS[0] + qx * BALL.radius; CP[1] = LS[1] + qy * BALL.radius; CP[2] = LS[2] + qz * BALL.radius;
    CF[0] = fx - d * qx; CF[1] = fy - d * qy; CF[2] = fz - d * qz; CN[0] = -qx; CN[1] = -qy; CN[2] = -qz;
    // Cotovelo para fora; deitado de lado, o de baixo vem para a frente do corpo (não entra no chão).
    const chao = Math.max(0, -sg * v.spine.matrixWorld.elements[9]);
    CE[0] = -0.3 + 1.1 * chao; CE[1] = -0.7; CE[2] = sg * (1 - 1.4 * chao);
    aim(v, i, H.w * (i ? H.r : H.l), v.spine, CP, CF, CN, CE, 0.3, 0.35, 1);
  }
}
// ---------------------------------------------------------------------------
// Mão com destino, na pose final: a palma encosta num ponto do corpo, da bola ou
// do mundo, com os dedos e o cotovelo apontados para onde o gesto pede. É o que
// permite mão na cintura, braço cruzado e mão na cabeça de verdade: os ângulos da
// pose (POSE_KEYS) não dobram o pulso, e aqui o alvo é medido na malha (ombro em
// ARM_Z, body/shape.js), depois de tudo o que ainda mexe no tronco (mistura, inércia).
//
// Os gestos pedem com aim() durante o solve, a cada quadro; view.js aplica em
// applyHands() depois de poseRig. Há camadas, cada uma por cima da de baixo com o peso
// dela: a mão sai de onde está (0, na cintura), faz outra coisa (1) e volta, sem que um
// destino tome de uma vez o lugar do outro. A comemoração usa as cinco (celebrate.js).
const WR = 0.275, PALM = 0.085; // cotovelo ao pulso, pulso ao meio da palma
const mkGoal = () => ({ w: 0, on: null, p: new THREE.Vector3(), f: new THREE.Vector3(), n: new THREE.Vector3(), e: new THREE.Vector3(), c0: 0.1, c1: 0.1 });
const CAMADAS = 5;
export const makeHands = () => ({ goal: [0, 1].map(() => Array.from({ length: CAMADAS }, mkGoal)), fist: [0, 0], c: [[0, 0], [0, 0]], err: [0, 0], pr: [0, 0], last: [0, 1].map(() => [0, 1, 2].map(() => new THREE.Quaternion())), had: false, late: [false, false], tinha: [false, false], sobra: [0, 1].map(() => [0, 1, 2].map(() => ({ q: new THREE.Quaternion(), a: new THREE.Quaternion(), p: 0, k: 0, u: 0, t: -9 }))) });

// Pede a mão i (0 esquerda, 1 direita) com peso w. on: peça do esqueleto que dá o
// referencial (v.body, v.spine, v.head, um osso) ou null (mundo). p: ponto da
// superfície onde a palma encosta; f: direção dos dedos; n: para onde a palma
// olha; e: para onde o cotovelo aponta (sempre no referencial da coluna).
// c0, c1: dobra dos dedos (base e ponta; 0 = mão solta, 1,2 = punho).
// (v.hands.sobe: a camada de quem está sendo desenhado por cima de outro, celebrate.js; layer conta a partir dela.)
export function aim(v, i, w, on, p, f, n, e, c0 = 0.1, c1 = 0.1, layer = 0) {
  const G = v.hands.goal[i][Math.min(CAMADAS - 1, layer + (v.hands.sobe || 0))];
  if (!(w > 0.002)) return;
  G.w = Math.max(G.w, Math.min(1, w)); G.on = on;
  G.p.set(p[0], p[1], p[2]); if (on === v.head) G.p.multiplyScalar(CABECA); G.f.set(f[0], f[1], f[2]); G.n.set(n[0], n[1], n[2]); G.e.set(e[0], e[1], e[2]);
  G.c0 = c0; G.c1 = c1;
}

const _inv = new THREE.Matrix4(), _rel = new THREE.Matrix4(), _R = new THREE.Matrix4();
const _P = new THREE.Vector3(), _F = new THREE.Vector3(), _N = new THREE.Vector3(), _E = new THREE.Vector3(), _S = new THREE.Vector3();
const _d = new THREE.Vector3(), _u = new THREE.Vector3(), _f = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
const _qs = new THREE.Quaternion(), _qe = new THREE.Quaternion(), _qh = new THREE.Quaternion(), _qt = new THREE.Quaternion(), _qi = new THREE.Quaternion();
const AXZ = new THREE.Vector3(0, 0, 1);

function solveArm(v, i, G) {
  const arm = i ? v.armR : v.armL, sg = i ? 1 : -1, gl = v.bodyState && v.bodyState.gk;
  // Alvo no referencial da coluna.
  if (G.on === v.spine) { _P.copy(G.p); _F.copy(G.f); _N.copy(G.n); }
  else {
    if (G.on) _rel.multiplyMatrices(_inv, G.on.matrixWorld); else _rel.copy(_inv);
    _P.copy(G.p).applyMatrix4(_rel); _F.copy(G.f).transformDirection(_rel); _N.copy(G.n).transformDirection(_rel);
  }
  _F.normalize(); _N.addScaledVector(_F, -_N.dot(_F)).normalize();
  _S.set(arm.shoulder.position.x, arm.shoulder.position.y, sg * ARM_Z);
  // O pulso tem limite: passando dele, os dedos apontam para onde dá e o braço se
  // resolve de novo, para a palma continuar encostada no ponto.
  let miss = 0;
  for (let it = 0; it < 4; it++) {
    // Do ponto da superfície ao pulso: a meia espessura da mão (mais grossa na luva) e o comprimento da palma.
    _d.copy(_P).addScaledVector(_N, gl ? -0.020 : -0.015).addScaledVector(_F, -PALM).sub(_S);
    const D0 = _d.length(), D = clamp(D0, 0.16, UPPER + WR - 0.003);
    _d.multiplyScalar(1 / (D0 || 1));
    _E.copy(G.e).addScaledVector(_d, -G.e.dot(_d));
    if (_E.lengthSq() < 1e-6) _E.set(-1, 0, 0).addScaledVector(_d, _d.x);
    _E.normalize();
    const ca = clamp((UPPER * UPPER + D * D - WR * WR) / (2 * UPPER * D), -1, 1), sa = Math.sqrt(1 - ca * ca);
    _u.copy(_d).multiplyScalar(ca).addScaledVector(_E, sa);                                       // braço
    _f.copy(_d).multiplyScalar(D).addScaledVector(_u, -UPPER).multiplyScalar(1 / WR).normalize(); // antebraço
    // Ombro: y contra o braço, x no plano em que o cotovelo dobra.
    _y.copy(_u).negate();
    _x.copy(_f).addScaledVector(_u, -_f.dot(_u));
    if (_x.lengthSq() < 1e-6) _x.copy(_E).negate();
    _x.normalize(); _z.crossVectors(_x, _y);
    _qs.setFromRotationMatrix(_R.makeBasis(_x, _y, _z));
    _qe.setFromAxisAngle(AXZ, Math.acos(clamp(_u.dot(_f), -1, 1)));
    // Mão pedida → no referencial do antebraço; o giro em torno dele é a palma
    // virando (antebraço), o resto é o pulso.
    _y.copy(_F).negate(); _z.copy(_N).multiplyScalar(-sg); _x.crossVectors(_y, _z);
    _qh.setFromRotationMatrix(_R.makeBasis(_x, _y, _z));
    _qi.copy(_qs).multiply(_qe).invert(); _qh.premultiply(_qi);
    // (Contado a partir do giro do quadro anterior: perto de ±180° ele não troca de lado.)
    const pr0 = v.hands.pr[i], dp = 2 * Math.atan2(_qh.y, _qh.w) - pr0, pr = clamp(pr0 + Math.atan2(Math.sin(dp), Math.cos(dp)), -1.6, 1.6);
    _qt.set(0, Math.sin(pr / 2), 0, Math.cos(pr / 2));
    _qh.premultiply(_qi.copy(_qt).invert());
    if (_qh.w < 0) _qh.set(-_qh.x, -_qh.y, -_qh.z, -_qh.w);
    const an = 2 * Math.acos(clamp(_qh.w, -1, 1));
    _qe.multiply(_qt);
    miss = Math.abs(D0 - D) + Math.max(0, an - WMAX) * PALM;
    if (an <= WMAX || it === 3) { v.hands.pr[i] = pr; if (an <= WMAX) break; }
    _qh.slerp(_qi.identity(), 1 - WMAX / an);
    _qi.copy(_qs).multiply(_qe).multiply(_qh);
    _F.set(0, -1, 0).applyQuaternion(_qi); _N.set(0, 0, -sg).applyQuaternion(_qi);
  }
  const w = G.w;
  if (w > 0.98) v.hands.err[i] = miss; // quanto faltou para encostar (m)
  if (w >= 0.999) { arm.shoulder.quaternion.copy(_qs); arm.elbow.quaternion.copy(_qe); arm.hand[0].quaternion.copy(_qh); }
  else { arm.shoulder.quaternion.slerp(_qs, w); arm.elbow.quaternion.slerp(_qe, w); arm.hand[0].quaternion.slerp(_qh, w); }
}
const WMAX = 1.3; // até onde o pulso dobra (rad)
const TURN = 22;  // o mais depressa que uma junta do braço gira indo a um destino (rad/s)
const mix1 = (a, b, t) => a + (b - a) * t;

// Um gesto toma o braço do outro a qualquer hora. O salto do destino de um quadro para o outro vira
// uma sobra, que some como numa mola (uns 0,2 s, saindo e chegando devagar): o braço faz o gesto novo
// desde já, com o resto do antigo por cima. (Mãos na bola, do goleiro e do lateral, têm hora marcada:
// só o limite de velocidade.)
const SALTO = 13, MOLA = 17; // o que conta como salto (rad/s a mais que no quadro anterior) e a rapidez com que a sobra some (rad/s)
function semSalto(S, o, foi, agora, dt) {
  // (foi: como a junta foi desenhada no quadro anterior. Sem destino até ali, ela seguia a pose.)
  if (!(agora - S.t < 1.5 * dt)) { S.a.copy(foi); S.k = S.p = 0; }
  S.t = agora;
  const alvo = _qe.copy(o.quaternion), passo = S.a.angleTo(alvo);
  if (passo > S.p * 1.3 + SALTO * dt) { S.q.copy(foi).multiply(_qt.copy(alvo).invert()); S.k = 1; S.u = S.p = 0; } else S.p = passo;
  S.a.copy(alvo);
  if (S.k <= 0) return;
  const q = S.u + MOLA * S.k, e = Math.exp(-MOLA * dt);
  S.k = (S.k + q * dt) * e; S.u = (S.u - MOLA * q * dt) * e;
  if (S.k < 0.004) { S.k = 0; return; }
  o.quaternion.premultiply(_qt.identity().slerp(S.q, S.k));
}

// Depois de poseRig: pulso e dedos soltos (fist: 0 solta, 1 punho, -1 aberta) e
// as mãos com destino. A esquerda primeiro (a direita pode encostar nela).
export function applyHands(v, dt) {
  const H = v.hands, k = dt > 0 ? 1 - Math.exp(-14 * dt) : 1, macio = H.had && dt > 0 && !(v.hl.w > 0) && (!!v.p.celeb || v.p.role !== 'GK');
  let any = false;
  for (let i = 0; i < 2; i++) {
    const arm = i ? v.armR : v.armL, h = arm.hand, L = H.goal[i], sg = i ? 1 : -1, C = H.c[i];
    // (Sem isto o antebraço ficava virado como a última mão com destino o deixou.)
    arm.elbow.rotation.x = arm.elbow.rotation.y = 0;
    const fi = H.fist[i], gl = v.bodyState && v.bodyState.gk ? 1.3 : 1; // (dedo de luva é mais comprido: fecha mais)
    const f0 = fi >= 0 ? 0.08 + 1.15 * gl * fi : 0.25 * fi, f1 = fi >= 0 ? 0.1 + gl * fi : 0.75 * fi;
    let c0 = f0, c1 = f1, tem = false, de = 0; // (de: a mais alta com peso inteiro; as de baixo dela não aparecem)
    for (let j = 0; j < CAMADAS; j++) { const G = L[j]; if (!(G.w > 0.002)) continue; tem = true; c0 = mix1(c0, G.c0, G.w); c1 = mix1(c1, G.c1, G.w); if (G.w >= 0.999) de = j; }
    C[0] += (c0 - C[0]) * k; C[1] += (c1 - C[1]) * k;
    h[0].rotation.set(sg * 0.08, 0, 0.06);
    h[1].rotation.x = sg * C[0]; h[2].rotation.x = sg * C[1];
    H.err[i] = 0;
    // (late: soltou o destino ainda atrasado pelo limite de velocidade; segue limitado até alcançar a pose.
    // tinha: acabou de soltar; se ele sumiu de uma vez, o braço também não salta.)
    const tinha = H.tinha[i];
    H.tinha[i] = tem;
    const sobra = H.sobra[i];
    if (!tem && !tinha && !H.late[i] && !(macio && (sobra[0].k > 0 || sobra[1].k > 0 || sobra[2].k > 0))) continue;
    if (!any) { any = true; v.root.updateMatrixWorld(true); _inv.copy(v.spine.matrixWorld).invert(); }
    if (tem) for (let j = de; j < CAMADAS; j++) if (L[j].w > 0.002) solveArm(v, i, L[j]);
    H.late[i] = false;
    if (macio) for (let j = 0; j < 3; j++) semSalto(sobra[j], j === 0 ? arm.shoulder : j === 1 ? arm.elbow : h[0], H.last[i][j], v.clock, dt);
    else if (H.had && dt > 0) {
      [arm.shoulder, arm.elbow, h[0]].forEach((o, j) => {
        const Q = H.last[i][j], an = Q.angleTo(o.quaternion), top = TURN * dt;
        if (an > top) { o.quaternion.copy(_qi.copy(Q).slerp(o.quaternion, top / an)); H.late[i] = true; }
      });
    }
    // Braço da malha já no lugar, para a outra mão poder encostar nele.
    arm.skin[0].quaternion.copy(arm.shoulder.quaternion); arm.skin[1].quaternion.copy(arm.elbow.quaternion);
    arm.skin[0].updateMatrixWorld(true);
    for (let j = 0; j < CAMADAS; j++) L[j].w = 0;
  }
  for (let i = 0; i < 2; i++) {
    const arm = i ? v.armR : v.armL, L = H.last[i];
    L[0].copy(arm.shoulder.quaternion); L[1].copy(arm.elbow.quaternion); L[2].copy(arm.hand[0].quaternion);
  }
  H.had = true;
}

// Ponto da camisa: altura y (m do chão, em pé), ângulo a da frente (0) ao lado
// (π/2) e às costas (π), lado sg. o.p e o.n (normal para fora) no referencial do
// quadril (y ≤ 1,04: v.body) ou da coluna (v.spine), conforme o.on.
export function torsoPt(v, y, a, sg, o) {
  const L = v.bodyState ? v.bodyState.look : { hs: 1, W: 1 };
  let j = 0; while (j < TORSO.length - 2 && TORSO[j + 1][0] < y) j++;
  const A = TORSO[j], B = TORSO[j + 1], u = clamp((y - A[0]) / (B[0] - A[0]), 0, 1), m = (q) => A[q] + (B[q] - A[q]) * u;
  const c = Math.cos(a), s = Math.sin(a), rx = m(c >= 0 ? 1 : 2) * (1 + (L.W - 1) * 0.6), rz = m(3) * L.W, e = 2 / m(5);
  const x = Math.sign(c) * Math.pow(Math.abs(c), e) * rx, z = Math.pow(Math.abs(s), e) * rz;
  const low = y <= 1.04;
  o.on = low ? v.body : v.spine;
  o.p[0] = x + m(4); o.p[1] = low ? y - 0.93 : (baixa(y) - 1.03) * L.hs; o.p[2] = sg * z;
  const nx = c / rx, nz = s / rz, l = Math.hypot(nx, nz) || 1;
  o.n[0] = nx / l; o.n[1] = 0; o.n[2] = sg * nz / l;
  return o;
}
// Centro da palma i no mundo, medido na malha (com o pulso).
export function palmWorld(v, i, out) {
  return out.set(0.005, -PALM, 0).applyMatrix4((i ? v.armR : v.armL).hand[0].matrixWorld);
}

// Lateral com as mãos e a espera de quem vai cobrar uma bola parada.
//
// Lateral (p.kickKind === 'throw'; a simulação dá kickWind de preparação e o
// resto de kickDur de acompanhamento, e solta a bola no fim do kickWind, de
// cima da cabeça): a bola vai das mãos, na frente do rosto, para trás da
// cabeça com as costas arqueando e os joelhos cedendo; o corpo chicoteia para a
// frente (quadril, tronco, braços por último) e a bola sai das duas mãos acima
// da cabeça; as mãos acompanham para a frente e para baixo, o tronco se dobra
// sobre a bola e volta. Os dois pés ficam plantados o tempo todo (regra).
// As mãos seguram a bola da simulação, que faz esse caminho (carry.js,
// attachBall), até a soltura: os braços são resolvidos por cinemática inversa até
// ela e presos a ela na pose final (reach.js gripBall). Na soltura ela sai das
// mãos sem salto; depois, as mãos seguem o caminho do acompanhamento.
//
// Espera (p.setPiece, ainda sem cobrar): no lateral, a bola nas mãos na frente
// do peito, olhando o campo; na falta e no pênalti, mãos na cintura e depois os
// passinhos no lugar, o peso indo de um pé ao outro; no escanteio, o braço
// levantado (sinal) e as mãos na cintura.
import * as THREE from 'three';
import { SAIDA } from '../../../config.js';
import { clamp } from '../../../sim/util.js';
import { colunaM, lerp, smooth } from '../rig.js';
import { JUNTA_Z, OMBRO_Y } from '../body/shape.js';
import { sample } from '../timeline.js';
import { onHip, raised } from './hands.js';

// ---------- braço ----------
// Cinemática inversa do braço (fechada): mão (0,06; -0,3; 0 no cotovelo) no
// ponto T (referencial da coluna, a partir do ombro). O cotovelo sai da
// distância; a abertura (rotação em x) e o balanço (em z) levam o braço até lá
// (mesma ordem de rotações do esqueleto, rig.js poseRig).
const ARM = { sh: 0, a: 0, el: 0 };
function armIK(tx, ty, tz, o = ARM) {
  const d = Math.min(0.58, Math.max(0.2, Math.hypot(tx, ty, tz)));
  const R = 0.1713, PH = 0.1974; // |u|² = 0,172 + 0,168·cos(el) − 0,0336·sen(el)
  o.el = clamp(Math.acos(clamp((d * d - 0.172) / R, -1, 1)) - PH, 0, 2.5);
  const ux = 0.06 * Math.cos(o.el) + 0.3 * Math.sin(o.el), uy = -0.28 + 0.06 * Math.sin(o.el) - 0.3 * Math.cos(o.el);
  // Duas aberturas possíveis (a e a + π): a menor. Com a mão acima do ombro é a
  // do braço levantado (cotovelo à frente, antebraço para trás da cabeça); abaixo
  // dele, a do braço caído (antebraço para a frente). O caminho da bola do lateral
  // não cruza a altura do ombro com o cotovelo dobrado (a troca giraria o braço).
  let a = Math.atan2(tz, ty);
  const a2 = Math.atan2(-tz, -ty);
  if (Math.abs(a2) < Math.abs(a)) a = a2;
  const yy = ty * Math.cos(a) + tz * Math.sin(a);
  o.sh = Math.atan2(yy, tx) - Math.atan2(uy, ux);
  o.sh = Math.atan2(Math.sin(o.sh), Math.cos(o.sh));
  if (o.sh < -1.2) o.sh += Math.PI * 2; // braço acima da cabeça: o balanço passa de π, não volta pelo outro lado
  o.a = a;
  return o;
}

// Mãos nos pontos (referencial do jogador: f à frente, y altura, s à direita) com
// o corpo na pose t: escreve shL, shR, elL, elR, abd, abA com peso w.
const _B = new THREE.Matrix4(), _S = new THREE.Matrix4(), _E = new THREE.Euler(), _P = new THREE.Vector3();
function handsTo(t, hipY, L, Rr, w) {
  // Coluna no referencial do jogador (sem a camada de inércia).
  _E.set(t.roll, -t.twist * 0.5 + t.yawP, t.lean * 0.4, 'XYZ');
  _B.makeRotationFromEuler(_E).setPosition(t.fwdS || 0, hipY, t.shift || 0);
  _B.multiply(colunaM(t, _S)).invert();
  _P.set(L[0], L[1], L[2]).applyMatrix4(_B);
  const l = armIK(_P.x, _P.y - OMBRO_Y, _P.z + JUNTA_Z, {});
  _P.set(Rr[0], Rr[1], Rr[2]).applyMatrix4(_B);
  const r = armIK(_P.x, _P.y - OMBRO_Y, _P.z - JUNTA_Z, {});
  // Esquerdo: x = abd + abA; direito: x = −(abd − abA).
  const abd = 0.5 * (l.a - r.a), abA = 0.5 * (l.a + r.a);
  t.shL = lerp(t.shL, l.sh, w); t.shR = lerp(t.shR, r.sh, w);
  t.elL = lerp(t.elL, l.el, w); t.elR = lerp(t.elR, r.el, w);
  t.abd = lerp(t.abd, abd, w); t.abA = lerp(t.abA || 0, abA, w);
}

// ---------- lateral ----------
// Caminho da bola (centro, referencial do jogador: [s, à frente, altura]) e do
// corpo, por instantes do gesto em frações do preparo (0 → 1 = soltura) e,
// depois, do acompanhamento (1 → 2 = fim).
const HOLD = [0.27, 1.68];                      // esperando: na frente do rosto
// Meia largura entre as mãos (pontos da palma do esqueleto). O braço da malha
// gira em torno do seu eixo (body/shape.js ARM_Z), mais perto do meio que o
// ombro do esqueleto: as mãos desenhadas ficam mais juntas que estes pontos.
const HW = 0.18;
const BALLP = {
  f: [[0, HOLD[0]], [0.3, 0.02], [0.62, -0.21], [0.8, -0.15], [1, 0.1], [1.2, 0.36], [1.45, 0.5]],
  y: [[0, HOLD[1]], [0.3, 1.85], [0.62, 1.88], [0.8, 1.94], [1, 2.03], [1.2, 1.92], [1.45, 1.76]],
};
// Peso das mãos levadas pela cinemática: depois da soltura os braços, esticados,
// descem para a frente pela mistura com a pose da corrida (passando pela frente).
const ARMW = [[0, 1], [1.15, 1], [1.6, 0], [2, 0]];
const BODY = {
  // Arco das costas (lean > 0 para trás), joelhos cedendo, cabeça (nod > 0 para cima).
  lean: [[0, -0.04], [0.3, 0.1], [0.65, 0.25], [0.82, 0.17], [1, 0.0], [1.3, -0.34], [1.65, -0.28], [2, -0.06]],
  drop: [[0, 0.0], [0.35, 0.03], [0.65, 0.05], [1, 0.0], [1.35, 0.05], [2, 0.01]],
  fwdS: [[0, 0], [0.7, -0.02], [1, 0.03], [1.4, 0.07], [2, 0.02]],
  nod: [[0, -0.1], [0.6, 0.12], [1, 0.08], [1.3, -0.12], [2, -0.12]],
  // Mãos se abrindo depois da soltura (largura de cada mão em relação ao centro).
  hw: [[0, HW], [1, HW], [1.2, HW + 0.04], [2, HW + 0.07]],
};

// Mãos na bola (centro bf, by, bs) com a largura hw.
function holdBall(t, hipY, bf, by, hw, w, bs = 0) {
  handsTo(t, hipY, [bf, by, bs - hw], [bf, by, bs + hw], w);
}

// Bola da simulação (interpolada) no mundo e no referencial do jogador (f à
// frente, s à direita, y altura).
const SBL = { x: 0, y: 0, z: 0, f: 0, s: 0 };
function simBall(v, ball) {
  const al = v.alpha ?? 1, r = v.root.position, yaw = -v.root.rotation.y;
  SBL.x = ball.px + (ball.x - ball.px) * al; SBL.y = ball.py + (ball.y - ball.py) * al; SBL.z = ball.pz + (ball.z - ball.pz) * al;
  const dx = SBL.x - r.x, dz = SBL.z - r.z, c = Math.cos(yaw), sn = Math.sin(yaw);
  SBL.f = dx * c + dz * sn; SBL.s = c * dz - sn * dx;
  return SBL;
}
// Meia distância entre os centros das mãos presas à bola (reach.js HAND: a mão
// da malha fica um pouco para dentro do ponto do esqueleto).
const GRIP = 0.17;
// Prende as mãos à bola (w) na pose final; depois da soltura, um instante onde ela saiu.
function lock(v, w) {
  const H = v.hl, L = v.thrL || (v.thrL = { x: 0, y: 0, z: 0, f: 0, s: 0 });
  if (!(w > 0)) return;
  H.w = w; H.x = L.x; H.y = L.y; H.z = L.z;
}
function keep(v, B) {
  const L = v.thrL || (v.thrL = { x: 0, y: 0, z: 0, f: 0, s: 0 });
  L.x = B.x; L.y = B.y; L.z = B.z; L.f = B.f; L.s = B.s;
  return L;
}

export function throwInPose(v, t, hasBall, ball) {
  const p = v.p;
  v.kickOn = false; // os dois pés no chão: nenhuma perna é a do chute (contact.js)
  const Tw = Math.max(0.05, p.kickWind), D = Math.max(Tw + 0.1, p.kickDur);
  const alpha = v.alpha ?? 1;
  const el = clamp(p.kickDur - p.kickT - (1 / 60) * (1 - alpha), 0, D);
  // Fração do gesto: 0 → 1 até soltar, 1 → 2 no acompanhamento.
  const u = el < Tw ? el / Tw : 1 + (el - Tw) / (D - Tw);
  const out = smooth(1.55, 2, u); // volta para a pose da espera/corrida no fim
  const w = 1 - out;
  const hipY = v.body.position.y || 0.9;
  // Rumo do arremesso: o tronco vira um pouco para o alvo.
  const aim = clamp(p.kickAng || 0, -0.8, 0.8);
  for (const k of ['lean', 'drop', 'fwdS']) t[k] = lerp(t[k], sample(BODY[k], u), w);
  t.nod = lerp(t.nod, sample(BODY.nod, u) - 0.3 * t.lean, w);
  t.twist = lerp(t.twist, -aim * 0.35, w); t.yawP = lerp(t.yawP, -aim * 0.2, w);
  t.head = lerp(t.head, -aim * 0.4, w);
  // Com a bola: as mãos nela (onde a simulação a tem). Depois da soltura: saem
  // de onde ela saiu para o caminho do acompanhamento.
  const wa = Math.max(0, Math.min(1, sample(ARMW, u)));
  let bf, by, bs = 0;
  if (hasBall) {
    const B = keep(v, simBall(v, ball));
    bf = B.f; by = B.y; bs = B.s;
  } else {
    const L = v.thrL || keep(v, simBall(v, ball)), k = smooth(1, 1.25, u);
    bf = lerp(L.f, sample(BALLP.f, u), k); by = lerp(L.y, sample(BALLP.y, u), k); bs = L.s * (1 - k);
  }
  holdBall(t, hipY, bf, by, sample(BODY.hw, u), w * wa * (v.thrW ?? 1), bs);
  lock(v, hasBall ? (v.thrW ?? 1) : 1 - smooth(0, 0.1, el - Tw));
  // Braços descendo à frente no acompanhamento (com o tronco dobrado sobre a bola).
  const dn = smooth(1.15, 1.6, u) * (1 - smooth(1.6, 2, u));
  t.shL += 0.9 * dn; t.shR += 0.9 * dn;
  v.lockW = Math.max(v.lockW || 0, 1); // pés plantados (contact.js)
  stayPut(v);
  v.thrW = 1;
}

// Pés onde estão: a espera parada (locomotion.js, ajusta) não começa passinho de ajuste
// enquanto o corpo arremessa ou gira para o alvo. (O que já ia no ar termina: cancelado a
// cada quadro, o pé recomeçava o passo e ficava boiando, com a perna levantada.)
function stayPut(v) {
  v.fica = true;
}

// ---------- espera de quem cobra ----------
// Mãos na cintura: a palma encosta por hands.js; os ângulos são o caminho até lá.
function hips(v, t, w) {
  t.shL = lerp(t.shL, -0.3, w); t.shR = lerp(t.shR, -0.3, w); t.elL = lerp(t.elL, 1.3, w); t.elR = lerp(t.elR, 1.3, w); t.twL = lerp(t.twL, 1, w); t.twR = lerp(t.twR, 1, w);
  t.abd = lerp(t.abd, 0.6, w); t.abA *= 1 - w;
  onHip(v, 0, w, Math.sin(v.clock * 1.7)); onHip(v, 1, w, Math.sin(v.clock * 1.7));
}

export function setPiecePose(v, t, hasBall, ball, dt) {
  const p = v.p;
  // (Na saída de bola, só depois do aquecimento, e já nos passinhos: sim/saida.js.)
  const S = v.constructor.match && v.constructor.match.saida, cedo = p.setPiece === 'kickoff' && (!!v.aq || !!S && S.t < S.dur - SAIDA.pronto);
  const kind = p.setPiece && hasBall && !(p.kickT > 0) && p.role !== 'GK' && !cedo ? p.setPiece : '';
  if (kind !== v.spKind) { v.spKind = kind; v.spT = kind === 'kickoff' ? 2 : 0; }
  v.spW = (v.spW || 0) + ((kind ? 1 : 0) - (v.spW || 0)) * (1 - Math.exp(-8 * dt));
  if (kind) v.spT += dt;
  // Mãos que seguram a bola do lateral: chegam a ela aos poucos (ela sobe até as mãos).
  v.thrW = kind === 'throwin' ? Math.min(1, (v.thrW || 0) + dt / 0.25) : p.kickKind === 'throw' && p.kickT > 0 ? v.thrW : 0;
  const w = v.spW;
  if (!(w > 0.01)) { if (!kind) v.spKind = ''; return; }
  const hipY = v.body.position.y || 0.9, T = v.spT;
  if (kind === 'throwin' || (!kind && v.spLast === 'throwin')) {
    // Bola nas mãos na frente do peito; respira, olha o campo de um lado ao outro.
    const br = Math.sin(T * 2.1) * 0.012;
    t.lean = lerp(t.lean, -0.04, w); t.nod = lerp(t.nod, -0.1 + 0.05 * Math.sin(T * 0.9), w);
    t.head = lerp(t.head, 0.5 * Math.sin(T * 0.8), w);
    // Mãos na bola da simulação (ela sobe até sobre a cabeça); chegam a ela aos poucos.
    if (kind && hasBall) {
      const B = keep(v, simBall(v, ball));
      holdBall(t, hipY, B.f, B.y, HW, w * v.thrW, B.s);
      lock(v, w * smooth(0, 1, v.thrW));
    } else holdBall(t, hipY, HOLD[0], HOLD[1] + br, HW, w * v.thrW);
    v.lockW = Math.max(v.lockW || 0, w);
    if (kind) stayPut(v);
  } else if (kind === 'freekick' || kind === 'penalty' || kind === 'kickoff' || (!kind && v.spLast !== 'corner')) {
    // Mãos na cintura olhando o gol; depois braços soltos e o peso de um pé ao
    // outro (passinhos no lugar, calcanhar subindo) até a cobrança.
    const h = 1 - smooth(1.4, 1.9, T);
    if (h > 0.01) hips(v, t, w * h);
    const step = smooth(1.2, 1.8, T) * w, ph = T * 5.2;
    if (step > 0) {
      const sw = Math.sin(ph);
      t.shift += 0.035 * sw * step; t.roll -= 0.05 * sw * step;
      t.drop += (0.015 + 0.012 * Math.abs(Math.cos(ph))) * step;
      // O pé sem peso sobe o calcanhar.
      const free = sw > 0 ? 'L' : 'R', a = Math.abs(sw) * step;
      t['an' + free] -= 0.45 * a; t['kn' + free] -= 0.25 * a; t['th' + free] += 0.08 * a;
      t.shL += 0.12 * sw * step; t.shR -= 0.12 * sw * step;
    }
    t.nod = lerp(t.nod, 0.05 * Math.sin(T * 0.7), w * 0.6);
    v.lockW = Math.max(v.lockW || 0, w * (1 - 0.7 * step));
  } else if (kind === 'corner' || (!kind && v.spLast === 'corner')) {
    // Escanteio: levanta o braço (combinação com a área) e depois mãos na cintura.
    const up = smooth(0.1, 0.4, T) * (1 - smooth(1.3, 1.7, T));
    const A = v.style.hand > 0 ? 'R' : 'L';
    t['sh' + A] = lerp(t['sh' + A], 2.7, w * up);
    t['el' + A] = lerp(t['el' + A], 0.25, w * up);
    raised(v, A === 'R' ? 1 : 0, w * up, 1.02, 0.1 + 0.03 * Math.sin(T * 6), 0.32);
    const h = smooth(1.4, 1.9, T);
    if (h > 0.01) hips(v, t, w * h);
    t.head = lerp(t.head, 0.6 * Math.sin(T * 0.6), w);
    v.lockW = Math.max(v.lockW || 0, w);
  }
  if (kind) v.spLast = kind;
}

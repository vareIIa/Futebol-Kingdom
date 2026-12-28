// Goleiro: espera viva, deslocamento, bola segura e encaixe, reposição com a mão
// e com o pé, mergulho e queda ao lado, soco, abafa, defesa com o corpo, a queda
// e a levantada (docs/goleiro.md).
//
// A simulação diz o que aconteceu (src/sim/keeper.js): p.action 'dive' |
// 'recover', p.downT, p.diveDir, p.diveH, p.diveTc (quando a mão chega na bola),
// p.diveA (a que distância do corpo), p.diveCurta (caiu ao lado, sem voar),
// p.gkMode ('goalkick' = bola no chão), p.gkClaim (saída na bola alta) e
// p.gkSave/p.gkSaveAt (última defesa). Aqui sai o corpo.
//
// As mãos vão ao lugar por onde a bola vai passar, e não atrás dela: é isso que faz
// a defesa parecer lida. O ponto (no mundo) vai em v.hl, que gripBall (reach.js)
// aplica na pose final; com a bola segura, é onde a simulação a tem.
import * as THREE from 'three';
import { BALL, PLAYER } from '../../../config.js';
import { HL as FUNDO } from '../../../sim/campo.js';
import { clamp, lerpAngle } from '../../../sim/util.js';
import { attackDir } from '../../../sim/sides.js';
import { AGACHADO, FOLD, LYING, diveBody } from '../../../sim/keeper.js';
import { sample } from '../timeline.js';
import { FOOT, IKO, THIGH, footDrop, legIK, lerp, smooth } from '../rig.js';
import { SH_Y, SH_Z, aim, reachArms, toSpine } from './reach.js';
import { REG } from './outros.js';
import { placeFeet } from './feet.js';
import { onKnee } from './hands.js';

const bell = (x) => Math.sin(Math.PI * clamp(x, 0, 1));
const R = BALL.radius;
// Mãos dos dois lados da bola, com a palma encostada (centro da mão a um raio
// + meia luva do centro).
const GRIP = R + 0.016;
const P3 = [0, 0, 0], Q3 = [0, 0, 0], SB = [0, 0, 0];
// Braços da pose na bola da simulação (interpolada, G.bw) com peso w. (A mão exata é de gripBall.)
function handsOnBall(v, t, G, w) {
  if (!(w > 0)) return;
  toSpine(v, G.bw[0], G.bw[1], G.bw[2], SB);
  G.hb[0] = SB[0]; G.hb[1] = SB[1]; G.hb[2] = SB[2];
  P3[0] = SB[0]; P3[1] = SB[1]; P3[2] = SB[2] - GRIP;
  Q3[0] = SB[0]; Q3[1] = SB[1]; Q3[2] = SB[2] + GRIP;
  reachArms(t, P3, Q3, w, w, G.mem);
}

function state(v) {
  return v.gk || (v.gk = {
    seen: 'init', save: '', saveT: 9, sb: [0, 0, 0], sw: [0, 0, 0], sd: [0, 0, 0], prevAct: 'none',
    had: false, meet: 0, catchT: 9, catchK: 'mid', h0: AGACHADO, pf: { x: 0, z: 0 }, ff: { x: 0, z: 0 }, landed: false, landT: 9,
    alvo: { f: 0.4, s: 0, y: 1, t: -9 }, la: [0, 0, 0], ag: 0, tomba: 0, c0: { lean: -0.3, roll: 0, nod: 0.2, sway: 0, shift: 0, fwdS: 0, twist: 0 },
    jumpT: 9, splitT: 9, splitSeq: '', mem: {}, hold: 0, al: 0, hb: [0.31, 0.2, 0], outT: 9, lp: [0, 0, 0],
  });
}

// Bola do adversário saindo num chute: o goleiro dá o passinho de prontidão.
function shotNear(p) {
  for (const q of REG.values()) {
    if (q.team === p.team || !(q.kickT > 0) || q.kickKind !== 'shot') continue;
    if (Math.hypot(q.x - p.x, q.z - p.z) < 38) return q;
  }
  return null;
}

// Por onde a bola passa, a X m à frente dele (o plano das mãos): o ponto do mundo em o; devolve
// daqui a quantos segundos (negativo: já passou ou não vem).
function passaEm(v, ball, bw, X, o) {
  const a = -v.root.rotation.y, c = Math.cos(a), s = Math.sin(a), vn = ball.vx * c + ball.vz * s;
  if (!(vn < -1)) return -1;
  const T = ((bw[0] - v.root.position.x) * c + (bw[2] - v.root.position.z) * s - X) / -vn;
  o[0] = bw[0] + ball.vx * T; o[1] = Math.max(R, bw[1] + ball.vy * T - 0.5 * BALL.gravity * T * T); o[2] = bw[2] + ball.vz * T;
  return T;
}
// Mãos em volta do ponto (x, y, z) do mundo, com peso w; l e r: quanto de cada uma vai.
function maosEm(v, w, x, y, z, l = 1, r = 1) {
  const H = v.hl;
  if (!(w > 0.002) || w < H.w) return;
  H.w = w; H.x = x; H.y = y; H.z = z; H.l = l; H.r = r;
}
const CP = [0, 0, 0];

// Mãos prontas: à frente do corpo, palmas para a bola, cotovelos dobrados e um pouco abertos.
const RP = [0, 0, 0], RD = [0, 0, 0], RN = [0, 0, 0], RE = [0, 0, 0];
function maosProntas(v, w, al, br) {
  if (!(w > 0.002)) return;
  for (let i = 0; i < 2; i++) {
    const sg = i ? 1 : -1;
    RP[0] = 0.34 + 0.05 * al; RP[1] = 0.02 + 0.16 * al + sg * br; RP[2] = sg * (0.27 + 0.05 * al);
    RD[0] = 0.75; RD[1] = 0.3 + 0.35 * al; RD[2] = sg * 0.12;
    RN[0] = 0.55; RN[1] = -0.6; RN[2] = -sg * 0.35;
    RE[0] = -0.45; RE[1] = -0.7; RE[2] = sg * 0.85;
    aim(v, i, w, v.spine, RP, RD, RN, RE, 0.16, 0.2);
  }
}

// ---------------------------------------------------------------------------
// Antes dos outros gestos: estado, eventos e as posturas em pé.
export function keeperStance(v, t, hasBall, dt, ball) {
  const p = v.p, G = state(v), k = (r) => 1 - Math.exp(-r * dt);
  v.root.updateMatrixWorld(true);
  const al0 = v.alpha ?? 1;
  const bx = ball.px + (ball.x - ball.px) * al0, by = (ball.py ?? ball.y) + (ball.y - (ball.py ?? ball.y)) * al0, bz = ball.pz + (ball.z - ball.pz) * al0;
  G.bw = [bx, by, bz];
  const pes = hasBall && p.gkPes && !(p.gkSolta > 0); // jogando com a bola no pé (goleiro-controle.js)
  const floorBall = p.gkMode === 'goalkick' || pes;
  // Encaixe em curso (p.gkCatchFly): a bola já é dele, mas ainda voa até o ponto
  // em que os braços a alcançam; as mãos esperam lá.
  const flying = hasBall && p.gkCatchFly > 0;
  const inHands = hasBall && !floorBall && !flying;
  G.hasBall = inHands; v.ballRef = ball; v.dtLast = dt;

  // ---- eventos ----
  if (G.seen === 'init') G.seen = p.gkSaveAt;
  else if (p.gkSaveAt !== G.seen) {
    G.seen = p.gkSaveAt; G.save = p.gkSave || ''; G.saveT = 0; G.saveMode = p.gkSaveAt - p.gkRushAt < 0.6 ? 'rush' : '';
    toSpine(v, bx, by, bz, G.sb);
    // Onde foi, e para onde a bola saiu: a mão segue um pouco com ela.
    const l = Math.hypot(ball.vx, ball.vy, ball.vz) || 1;
    G.sw[0] = bx; G.sw[1] = by; G.sw[2] = bz; G.sd[0] = ball.vx / l; G.sd[1] = ball.vy / l; G.sd[2] = ball.vz / l;
    if (G.save === 'body') { v.inr.hit('lean', 1.6); v.inr.hit('nod', -1.2); }
    if (G.save === 'punch') v.inr.hit('lean', 0.6);
  }
  G.saveT += dt; G.landT += dt;
  if (p.action !== G.prevAct) {
    if (p.action === 'dive') {
      G.h0 = v.body.position.y; G.landed = false; G.off = [-1, -1]; G.alvo.t = -9;
      if (v.cur) for (const q of ['lean', 'roll', 'nod', 'sway', 'shift', 'fwdS', 'twist']) G.c0[q] = v.cur[q];
      // Pés no gramado, de onde ele empurra (posição desenhada, no mundo).
      const near = sideOf(p) > 0 ? 1 : 0, F = v.ankW || v.footW;
      for (const [q, i] of [[G.pf, near], [G.ff, 1 - near]]) { const a = F ? F[i] : null; q.x = a ? a.x : p.x; q.z = a ? a.z : p.z; q.y = a && a.y ? Math.max(FOOT, a.y) : FOOT; }
    } else if (p.action === 'recover' && p.downT > 0 && !p.downDive) G.landed = false; // abafa
    G.prevAct = p.action;
  }
  // Encaixe: a bola chegou nas mãos (em pé). Guarda em que altura.
  if (inHands && !G.had && p.action === 'none' && !(p.downT > 0)) {
    const d = Math.hypot(bx - p.x, bz - p.z);
    if (d < 2.5) {
      G.catchT = 0; G.catchK = by > 1.65 ? 'high' : by < 0.6 ? 'low' : 'mid';
      v.inr.hit('lean', by > 1.65 ? 0.5 : 0.9);
    }
  }
  G.had = inHands;
  G.catchT += dt;

  // ---- prontidão ----
  // Atenção: bola perto do gol e com o adversário; chute saindo, alerta total.
  const own = -attackDir(p.team) * FUNDO; // (na quadra o gol é mais perto)
  const dG = Math.hypot(bx - own, bz);
  const shooter = !hasBall ? shotNear(p) : null;
  let al = pes ? 0 : smooth(48, 18, dG);
  if (shooter) al = 1;
  G.al += (al - G.al) * k(al > G.al ? 6 : pes ? 5 : 1.5);
  al = G.al;
  // Passinho de prontidão (split step) quando sai o chute.
  if (shooter) {
    const id = shooter.id + ':' + Math.round(shooter.kickDur * 1000);
    if (id !== G.splitSeq) { G.splitSeq = id; G.splitT = 0; }
  }
  G.splitT += dt;

  const backing = !hasBall && p.action === 'none' && (p.backpedal || (v.uF < -0.5 && v.sp > 1));
  v.backW += ((backing ? 1 : 0) - v.backW) * k(8);
  const lat = smooth(0.35, 0.8, Math.abs(v.uS));
  const run = smooth(2.4, 4.5, v.sp) * (1 - lat);
  const free = p.action === 'none' && !(p.kickT > 0) && !(p.downT > 0);
  const W = free && !hasBall ? (1 - run) * (1 - v.backW) : 0;
  G.w = (G.w ?? W) + (W - (G.w ?? W)) * k(14);
  G.ready = W;
  if (G.w > 0.01) {
    const w = G.w, still = 1 - v.wg;
    // Base: joelhos dobrados, tronco à frente, cabeça erguida, peso na ponta dos pés.
    t.drop += (0.02 + 0.055 * al) * w;
    t.lean -= (0.07 + 0.27 * al) * w;
    t.nod += (0.05 + 0.24 * al) * w;
    // Vivo: o corpo cede e volta, ora por uma perna, ora pela outra (cada um no seu ritmo), e o
    // calcanhar quase sai do chão.
    const ph = v.clock * (5.2 + (p.id % 5) * 0.25) + p.id, q = al * w * still;
    t.drop += 0.022 * q * (0.5 + 0.5 * Math.sin(ph));
    t.shift += 0.03 * q * Math.sin(ph * 0.5); t.roll += 0.03 * q * Math.sin(ph * 0.5);
    t.twist *= 1 - 0.7 * w;
    maosProntas(v, w * smooth(0.08, 0.55, al), al, 0.014 * Math.sin(ph * 0.5 + 0.6));
  }
  // Split step: um salto curtinho e o pouso com a base aberta e os joelhos cedendo.
  if (G.splitT < 0.42 && free && !hasBall) {
    const s = G.splitT;
    t.drop += -0.06 * bell(s / 0.16) + 0.085 * bell((s - 0.13) / 0.29);
    t.lean -= 0.08 * bell((s - 0.1) / 0.32);
  }
  // Bola vindo no corpo ou ao alcance do braço: as mãos já esperam onde ela vai chegar.
  const T = !hasBall && free && p.gkClaim !== 'punch' ? passaEm(v, ball, G.bw, 0.42, CP) : -1;
  let vem = 0, baixa = 0, lado = 0;
  if (flying && p.action === 'none') { CP[0] = v.root.position.x + p.gkCatchX; CP[1] = p.gkCatchY; CP[2] = v.root.position.z + p.gkCatchZ; vem = 1; }
  else if (T > 0 && T < 0.6 && CP[1] < 2.75) {
    const a = -v.root.rotation.y, l = Math.cos(a) * (CP[2] - v.root.position.z) - Math.sin(a) * (CP[0] - v.root.position.x);
    vem = smooth(1.5, 1.05, Math.abs(l)) * smooth(lerp(0.3, 0.46, smooth(1.4, 1.9, CP[1])), 0.08, T);
    lado = clamp(l / 0.9, -1, 1) * vem;
  }
  G.meet += (vem - G.meet) * k(vem > G.meet ? 40 : 9);
  if (vem > 0) { G.la[0] = CP[0]; G.la[1] = CP[1]; G.la[2] = CP[2]; }
  baixa = vem * smooth(0.85, 0.25, CP[1]);
  G.tomba += (lado - G.tomba) * k(14);
  t.roll += 0.3 * G.tomba; t.shift += 0.09 * G.tomba;
  if (v.backW > 0.01) {
    // Recuando de costas: tronco em pé, olhar no jogo, mãos na cintura prontas.
    const w = v.backW;
    t.lean = lerp(t.lean, -0.06, w); t.nod = lerp(t.nod, 0.08, w);
    t.shL = lerp(t.shL, 0.35, w); t.shR = lerp(t.shR, 0.35, w);
    t.elL = lerp(t.elL, 0.95, w); t.elR = lerp(t.elR, 0.95, w); t.abd = lerp(t.abd, 0.5, w); t.abA *= 1 - w;
    t.twist *= 1 - 0.8 * w;
  }

  // ---- bola segura (e o encaixe) ----
  const holding = inHands && !v.throwing && p.action === 'none' && !(p.downT > 0);
  G.hold = holding ? 1 : G.hold * (1 - k(10));
  // Bola baixa nas mãos (colhida do chão, ou indo para ele: gkSolta): o corpo desce com ela.
  if (holding && (G.catchT < 1 || p.gkSolta > 0)) baixa = Math.max(baixa, smooth(0.95, 0.3, by));
  G.ag += (baixa - G.ag) * k(baixa > G.ag ? 17 : 9);
  if (G.ag > 0.005) {
    const w = G.ag;
    t.drop += 0.17 * w; t.lean -= 1.1 * w; t.nod += 0.75 * w; t.twist *= 1 - w; t.sway *= 1 - w;
  }
  if (G.hold > 0.01) {
    const h = G.hold, ct = G.catchT;
    if (holding) handsOnBall(v, t, G, 1);
    else {
      P3[0] = G.hb[0]; P3[1] = G.hb[1]; P3[2] = G.hb[2] - GRIP; Q3[0] = G.hb[0]; Q3[1] = G.hb[1]; Q3[2] = G.hb[2] + GRIP;
      reachArms(t, P3, Q3, h, h, G.mem);
    }
    // O corpo amortece: cede na bola média e acompanha a alta que desce para o peito.
    if (ct < 0.5) {
      const b = bell(ct / 0.5);
      if (G.catchK === 'high') { t.lean += 0.1 * b; t.drop += 0.07 * bell((ct - 0.12) / 0.38); t.nod += 0.35 * (1 - smooth(0.04, 0.32, ct)); }
      else if (G.catchK === 'mid') { t.lean -= 0.22 * b; t.drop += 0.08 * b; t.nod += 0.2 * b; }
    }
    // Segurando: tronco por cima da bola, olhar à frente (o jogo).
    t.lean -= 0.08 * h; t.nod += 0.05 * h; t.twist *= 1 - 0.6 * h;
  }
  // Reposição: tempo desde que a bola saiu das mãos.
  G.outT = v.throwing && !inHands ? G.outT + dt : v.throwing ? 0 : 9;
  // Mãos na pose final (view.js, reach.js gripBall): na bola da simulação quando é dele (em pé, no
  // mergulho, no chão, na reposição até ela sair); no ponto de encontro enquanto ela vem; e, depois
  // de soltar, um instante onde ela saiu.
  if (inHands) {
    G.lp[0] = bx; G.lp[1] = by; G.lp[2] = bz;
    maosEm(v, 1, bx, by, bz, v.throwing && p.gkHand ? 1 - smooth(0.1, 0.4, (1 - p.kickT / p.kickDur) * p.kickDur / p.kickWind) : 1);
  } else if (flying) maosEm(v, 1, v.root.position.x + p.gkCatchX, p.gkCatchY, v.root.position.z + p.gkCatchZ);
  else if (v.throwing && G.outT < 0.1) maosEm(v, 1 - smooth(0, 0.1, G.outT), G.lp[0], G.lp[1], G.lp[2], p.gkHand ? 0 : 1);
  else if (G.meet > 0.01 && G.saveT > 0.3 && free) maosEm(v, G.meet, G.la[0], G.la[1], G.la[2]);
}

const sideOf = (p) => p.diveDir * (Math.cos(p.facing) >= 0 ? 1 : -1); // lado no referencial do corpo
// ---------------------------------------------------------------------------
// Os passos da saída com a mão: [começa, acaba, à frente, para fora, altura] de cada pé. O tempo vai de
// 0 a 1 até soltar a bola e de 1 a 2 depois; com o botão seguro ele para em 0,5, com os dois pés no chão.
// O pé sai de onde estava, no mundo, e fica onde pisou.
const PASSO_ALTO = [[[0.5, 0.86, 0.34, 0.1, 0.09], [1.6, 2, 0.02, 0.13, 0.05]], [[0, 0.34, -0.28, 0.14, 0.06], [1.12, 1.62, -0.02, 0.13, 0.08]]];
const PASSO_ROLA = [[[0.5, 0.84, 0.4, 0.08, 0.08], [1.62, 2, 0.02, 0.13, 0.05]], [[0, 0.32, -0.36, 0.14, 0.06], [1.15, 1.62, -0.02, 0.13, 0.08]]];
function guardaPes(v, G) {
  if (!(v.p.kickT <= G.pkT)) G.pa = v.ankW ? v.ankW.map((a) => ({ x: a.x, z: a.z, x0: a.x, z0: a.z, n: 0 })) : null;
  G.pkT = v.p.kickT;
}
function passosDaMao(v, G, P, tt) {
  guardaPes(v, G);
  if (!G.pa) return;
  const X = v.root.position, a = -v.root.rotation.y, c = Math.cos(a), s = Math.sin(a);
  for (let i = 0; i < 2; i++) {
    const q = G.pa[i], E = P[i][q.n]; let y = 0;
    if (E && tt >= E[0]) {
      const e = clamp((tt - E[0]) / (E[1] - E[0]), 0, 1), w = smooth(0, 1, e), o = (i ? 1 : -1) * E[3];
      q.x = lerp(q.x0, X.x + E[2] * c - o * s, w); q.z = lerp(q.z0, X.z + E[2] * s + o * c, w);
      y = E[4] * Math.sin(Math.PI * e);
      if (e >= 1) { q.n++; q.x0 = q.x; q.z0 = q.z; }
    }
    const F = v.footAt[i]; F.x = q.x; F.z = q.z; F.y = FOOT + y; F.w = 1;
  }
}

// Reposição com a bola nas mãos. Mão (p.gkHand): rola rente ao chão (curta) ou
// lança por cima do ombro. Pé (kickKind 'lob'): solta a bola e bate nela no ar.
// Até a simulação soltar a bola a mão fica nela (gripBall), e a bola faz o
// caminho do arremesso (carry.js, handPath): aqui vão o corpo e o outro braço.
const LF = [0, 0, 0, 0], RF = [0, 0, 0, 0];
export function gkThrow(v, t) {
  const p = v.p, G = state(v);
  const u = 1 - p.kickT / p.kickDur, c0 = clamp(p.kickWind / p.kickDur, 0.15, 0.85);
  if (p.kickKind === 'lob') return gkPunt(v, t, u, c0);
  const s = clamp(u / c0, 0, 1), f = clamp((u - c0) / (1 - c0), 0, 1); // armar e continuação
  const back = smooth(0, 0.5, s) * (1 - smooth(0.55, 1, s)), whip = smooth(0.5, 1, s), fol = smooth(0, 0.45, f), out = 1 - smooth(0.4, 1, f);
  if (p.gkHand === 'over') {
    // Passo com a esquerda, o tronco gira e chicoteia; a esquerda aponta o alvo e recolhe.
    const st = smooth(0.1, 0.6, s) * out;
    t.shR = lerp(2.6, 0.5, fol) * out; t.elR = 0.25 + 0.3 * fol;
    t.shL = lerp(0.5, 1.55, smooth(0, 0.45, s)) * (1 - 0.85 * whip) * out; t.elL = 0.25 + 0.9 * whip * out; t.abd = 0.2;
    t.twist = -0.5 * back + 0.4 * whip * out; t.lean = 0.14 * back - (0.28 * whip + 0.12 * fol) * out; t.nod = -t.lean * 0.7;
    LF[0] = 0.34; LF[1] = -0.1; LF[2] = 0.1 * bell(s / 0.6) + 0.05 * bell((f - 0.4) / 0.6); LF[3] = 0;
    RF[0] = -0.3; RF[1] = 0.12; RF[2] = 0.05 * whip; RF[3] = -0.6 * whip;
    placeFeet(v, t, st, 0.82, 0, 0, LF, RF);
    passosDaMao(v, G, PASSO_ALTO, s + f);
  } else {
    // Avança a esquerda e desce até a mão chegar perto do gramado; a outra mão equilibra atrás.
    const down = smooth(0, 0.75, s) * out;
    t.shR = lerp(0.3, 1.7, fol) * out; t.elR = 0.2;
    t.shL = lerp(0.6, -0.55, smooth(0.15, 0.6, s) * out); t.elL = lerp(1.1, 0.35, smooth(0.1, 0.5, s)); t.abd = 0.3 * down;
    t.twist = -0.35 * back + 0.25 * whip * out; t.lean = -1.0 * down; t.nod = 0.6 * down;
    LF[0] = 0.4; LF[1] = -0.1; LF[2] = 0.09 * bell(s / 0.65) + 0.05 * bell((f - 0.4) / 0.6); LF[3] = 0;
    RF[0] = -0.42; RF[1] = 0.12; RF[2] = 0.09 * smooth(0.2, 0.8, s); RF[3] = -0.9 * smooth(0.2, 0.8, s);
    placeFeet(v, t, down, 0.6, 0, 0, LF, RF);
    passosDaMao(v, G, PASSO_ROLA, s + f);
  }
}

// Reposição com o pé: segura à frente, a perna direita sobe para bater na bola
// e os braços abrem para equilibrar. (A simulação solta a bola das mãos, na
// altura do peito, no contato: as mãos ficam nela até lá, gripBall.)
function gkPunt(v, t, u, c0) {
  const p = v.p, G = state(v);
  const D = v.p.kickDur || 1;
  const rel = c0 - 0.2 * Math.min(1, 0.9 / D);       // as mãos começam a abrir
  const arm = smooth(0, rel, u), go = smooth(rel - 0.1, c0, u), fol = smooth(c0, Math.min(1, c0 + 0.35), u);
  // Mãos: seguram à frente da cintura e abrem ao soltar.
  const hold = 1 - smooth(rel - 0.04, rel + 0.08, u);
  P3[0] = 0.34; P3[1] = 0.12; P3[2] = -GRIP; Q3[0] = 0.34; Q3[1] = 0.12; Q3[2] = GRIP;
  reachArms(t, P3, Q3, hold, hold, G.mem);
  const open = 1 - hold;
  t.shL = lerp(t.shL, 0.9 + 0.5 * fol, open); t.elL = lerp(t.elL, 0.4, open);
  t.shR = lerp(t.shR, -0.5 + 0.3 * fol, open); t.elR = lerp(t.elR, 0.5, open);
  t.abd = lerp(t.abd, 0.55, open); t.abA = lerp(t.abA, 0.15, open);
  // Pés no gramado: o de apoio fica onde estava; o que chuta sobe antes de recuar
  // (indo junto com a coxa, ele se arrastava uns 30 cm).
  guardaPes(v, G);
  if (G.pa) {
    const [A, B] = v.footAt, cf = Math.cos(p.facing), sf = Math.sin(p.facing), e = smooth(0.1, 1, arm);
    A.x = G.pa[0].x; A.z = G.pa[0].z; A.y = FOOT; A.w = 1;
    B.x = lerp(G.pa[1].x, v.root.position.x - 0.4 * cf - 0.12 * sf, e); B.z = lerp(G.pa[1].z, v.root.position.z - 0.4 * sf + 0.12 * cf, e);
    B.y = FOOT + 0.36 * Math.sin(arm * Math.PI / 2); B.w = 1 - smooth(0, 0.5, go);
  }
  // Perna direita: recua (joelho dobrado), chicoteia até a bola e segue alta.
  const x = clamp((u - c0) / (1 - c0), 0, 1), alto = smooth(0, 0.4, x) * (1 - 0.6 * smooth(0.6, 1, x)); // o pé segue até a altura do quadril
  t.thR = lerp(t.thR, -0.5 * arm, 1) + 1.6 * go + 0.8 * alto;
  t.knR = -0.3 - 1.1 * arm * (1 - go) - 0.15 * go;
  t.amR = 0.8 * go; t.anR = -0.4 * arm * (1 - go) - 0.6 * go;
  t.anL = -0.5 * alto; t.thL -= 0.1 * go; t.knL -= 0.25 * arm * (1 - fol);
  t.lean = -0.1 * arm + 0.34 * go * (1 - 0.4 * fol); t.nod = -t.lean * 0.8 - 0.2 * hold;
  t.twist = 0.12 * go; t.drop = 0.03 * arm;
}

// Onde a bola segura é desenhada (no mundo): entre as palmas (main.js a põe a no
// máximo 2 cm de onde a simulação a tem; as mãos já estão nela, gripBall).
export function keeperBall(v, out) {
  const H = v.hl;
  return out.set(H.x, Math.max(R, H.y), H.z);
}

// Pernas: pé plantado num ponto do mundo (x, z), a y do chão, com o quadril a hipH. Devolve quanto a
// perna precisa esticar para isso (m, do quadril ao tornozelo).
function plantLeg(v, t, i, wx, wz, hipH, w, y = FOOT) {
  const p = v.p, yaw = lerpAngle(p.pFacing, p.facing, v.alpha ?? 1);
  const cy = Math.cos(yaw), sy = Math.sin(yaw), dx = wx - v.root.position.x, dz = wz - v.root.position.z;
  const f = clamp(dx * cy + dz * sy, -0.5, 0.6), s = cy * dz - sy * dx, sg = i ? 1 : -1, K = i ? 'R' : 'L';
  const o = sg * (s - sg * 0.1 * Math.cos(t.roll)), h = hipH - sg * 0.1 * Math.sin(t.roll);
  if (w > 0) {
    legIK(IKO, f, o, y, h, t.lean * 0.4, t.roll, i === 1);
    t['th' + K] = lerp(t['th' + K], IKO.th, w); t['kn' + K] = lerp(t['kn' + K], IKO.kn, w); t['hx' + K] = lerp(t['hx' + K], IKO.hx, w);
  }
  return Math.hypot(f, o, h - y);
}

// Altura mínima do quadril para nada do corpo entrar no gramado com o corpo
// deitado de lado (roll), curvado (lean) e as pernas na pose t: pés, joelhos,
// ombro de baixo e cabeça.
export function folga(t) {
  const r = Math.abs(t.roll), cr = Math.cos(r), sr = Math.sin(r), tl = t.lean * 0.4;
  let h = 0;
  for (let i = 0; i < 2; i++) {
    const K = i ? 'R' : 'L', low = (i ? 1 : -1) * Math.sign(t.roll || 1) > 0; // perna do lado de baixo
    const knee = THIGH * Math.cos(t['th' + K] + tl) * Math.cos(r + (low ? -1 : 1) * t['hx' + K]) + (low ? 0.1 * sr : -0.1 * sr); // (a perna de cima aberta sobe; a de baixo, desce)
    // Pé: deitado de lado, a ponta da chuteira aponta para a frente, não para o chão.
    const am = t['am' + K], an = t['an' + K], tip = footDrop(t, i);
    t['am' + K] = t['an' + K] = 0;
    const flat = footDrop(t, i);
    t['am' + K] = am; t['an' + K] = an;
    h = Math.max(h, knee + 0.065, lerp(flat, tip, cr));
  }
  // Tronco e cabeça: dobrado para cima (sway contra o lado do chão), sai do gramado.
  const rs = r + t.sway * Math.sign(t.roll || 1), cs = Math.cos(rs), ss = Math.sin(rs);
  h = Math.max(h, 0.085 - 0.1 * cr - SH_Y * Math.cos(t.lean) * cs + 0.24 * ss);
  h = Math.max(h, 0.13 - 0.1 * cr - 0.72 * Math.cos(t.lean) * cs + 0.05 * ss);
  return Math.max(h, 0.1 * sr + 0.1);
}

// ---------------------------------------------------------------------------
// No fim do solve: mergulho, chão, abafa, salto na bola alta e as reações de
// defesa em pé. Devolve true se cuidou da altura do quadril (t.fly >= 0).
export function keeperAir(v, t, ball) {
  const p = v.p, G = state(v), dt = v.dtLast || 1 / 60;
  const s = sideOf(p) || 1, near = s > 0 ? 'R' : 'L', far = s > 0 ? 'L' : 'R', ni = s > 0 ? 1 : 0;
  const bw = G.bw || [ball.x, ball.y, ball.z];
  let r;
  if (p.action === 'dive' || (p.downT > 0 && p.action === 'recover')) {
    const D = diveBody(p, DV), queda = p.action === 'dive' || p.downDive ? dive : smother;
    r = D.t < D.tl ? queda(v, t, G, D, s, near, far, ni, bw) : getUp(v, t, G, D, s, near, far, ni);
    if (p.action === 'dive' || p.downDive) maosNoMergulho(v, G, D, ni, bw, ball);
  }
  if (r !== undefined) {
    // Guarda a pose do chão: quando a simulação o devolve em pé, ela se desfaz
    // aos poucos em vez de trocar num quadro.
    const S = G.snap || (G.snap = {});
    for (const key of SNAP) S[key] = t[key];
    S.hip = v.body.position.y; G.relT = 0;
    return r;
  }
  r = standingSaves(v, t, G, bw, dt);
  G.relT = (G.relT ?? 9) + dt;
  if (G.snap && G.relT < REL) {
    const w = 1 - smooth(0, REL, G.relT), S = G.snap;
    for (const key of SNAP) t[key] = lerp(t[key], S[key], w);
    return r;
  }
  return r;
}
const REL = 0.22, DV = {};
const SNAP = ['thL', 'knL', 'hxL', 'thR', 'knR', 'hxR', 'anL', 'anR', 'amL', 'amR', 'shL', 'elL', 'shR', 'elR', 'abd', 'abA', 'lean', 'roll', 'twist', 'sway', 'nod', 'drop'];

// Mergulho (diveBody, src/sim/keeper.js: onde o quadril está e quando ele cai). A perna de perto
// empurra até esticar; a de longe sobe com o joelho dobrado e puxa o corpo; ele se estica todo e a
// mão chega na bola em D.ta; dali cai de lado. Ao lado e baixo (diveCurta) não há voo: a perna de
// perto dobra e sai da frente, a de longe empurra, e ele cai por cima da bola.
function dive(v, t, G, D, s, near, far, ni, bw) {
  const p = v.p, y = p.diveH, e = clamp(D.t / D.ta, 0, 1), vai = smooth(0, 1, e), deita = 0.45 * vai + 0.55 * e, fall = D.fall, cai = smooth(0, 0.9, fall);
  const rente = smooth(1.05, 0.3, y), dobra = p.diveCurta ? rente : 0, u0 = p.diveCurta ? FOLD : 0, S = (n) => sample(UP[n], u0);
  // O corpo aponta do quadril para a bola: deitado na rasteira, na diagonal na alta.
  const rC = clamp(Math.atan2(clamp(p.diveA, 0.4, 1.1), y - D.apex), 0.5, p.diveCurta ? 1.15 : 1.42);
  // (Parte da pose em que o corpo estava: já abaixado para a bola, não se ergue antes de cair.)
  const c0 = G.c0, sai = smooth(0, 0.45, e);
  t.roll = lerp(lerp(c0.roll, s * rC, deita), s * S('roll'), cai);
  const fly = lerp(lerp(G.h0, D.apex, D.lift) - 0.11 * bell(e / 0.55) * (1 - dobra) * smooth(0.5, 0.75, G.h0), LYING, fall); // (cede na perna antes de empurrar)
  // Tronco: enrolado no impulso, esticado (e um pouco arqueado) no ar; na rasteira fica por cima da bola.
  t.lean = lerp(lerp(lerp(c0.lean, -0.42, sai), lerp(0.12, -0.3, rente), vai), S('lean'), cai);
  t.sway = c0.sway * (1 - sai) + s * lerp(0.16 * bell(e / 0.7) - 0.1 * smooth(0.4, 1, e) * (1 - rente), S('sway'), cai);
  t.nod = lerp(lerp(c0.nod, 0.3 - 0.15 * (1 - rente) * vai, sai), S('nod'), cai); t.head = clamp(t.head, -0.6, 0.6);
  t.twist = c0.twist * (1 - sai); t.shift = c0.shift * (1 - sai); t.fwdS = c0.fwdS * (1 - sai); t.yawP = 0; t.drop = 0;
  // Pernas no ar.
  const nTh = lerp(lerp(0.15, -0.16, vai), lerp(0.25, 0.8, dobra), Math.max(dobra, rente * 0.5)), nKn = lerp(-0.22, -1.7, Math.max(dobra, rente * 0.2));
  t['th' + near] = lerp(nTh, S('thN'), cai); t['kn' + near] = lerp(nKn, S('knN'), cai); t['hx' + near] = lerp(0.06, 0, cai);
  const jo = (1 - 0.45 * rente) * (1 - 0.5 * dobra); // joelho de longe
  t['th' + far] = lerp(lerp(0.15, 0.35, vai) + 1.05 * jo * bell(e / 1.25), S('thF'), cai);
  t['kn' + far] = lerp(-0.45 - 1.25 * jo * bell(e / 1.2) - 0.25 * vai, S('knF'), cai);
  t['hx' + far] = 0.3 * bell(e / 1.4) * (1 - cai);
  t.anL = t.anR = 0; t.amL = t.amR = 0.8;
  // Pés no gramado: cada um fica onde está até a perna esticar, e aí sai.
  const h = Math.min(fly, v.body.position.y + 0.02);
  for (let j = 0; j < 2; j++) {
    const perto = j === ni, q = perto ? G.pf : G.ff, K = j ? 'R' : 'L', cedo = perto ? (dobra ? 0.3 : 0.85) : (dobra ? 0.85 : 0.22);
    const estica = plantLeg(v, t, j, q.x, q.z, h, 0);
    if (G.off[j] < 0 && (estica > 0.872 || e > cedo)) G.off[j] = D.t;
    const w = G.off[j] < 0 ? 1 : 1 - smooth(0, 0.08, D.t - G.off[j]);
    if (w > 0) {
      plantLeg(v, t, j, q.x, q.z, h, w, lerp(q.y, FOOT + 0.07 * smooth(0.72, 0.87, estica), smooth(0, 0.3, e)));
      t['am' + K] *= 1 - w; t['an' + K] = lerp(t['an' + K], -0.75 * smooth(0.72, 0.87, estica), w);
    }
  }
  // Braços: sobem pela frente do corpo para o rumo da bola; o ponto exato é de maosNoMergulho.
  const br = smooth(0, 0.55, e);
  for (const K of ['L', 'R']) { t['sh' + K] = lerp(t['sh' + K], 2.75 - 0.5 * rente, br); t['el' + K] = lerp(t['el' + K], 0.3, br); t['tw' + K] *= 1 - br; }
  t.abd = lerp(t.abd, 0.16, br); t.abA *= 1 - br;
  if (G.hasBall) handsOnBall(v, t, G, 1);
  t.fly = Math.max(fly, folga(t));
  return true;
}

// Mãos no mergulho: no ponto por onde a bola vai passar, desde o impulso. Bola no limite do braço
// ele busca com uma só (a de baixo na rasteira, a de cima na alta). Espalmou: a mão segue com ela.
function maosNoMergulho(v, G, D, ni, bw, ball) {
  const p = v.p, A = G.alvo, X = v.root.position, a = -v.root.rotation.y, c = Math.cos(a), s = Math.sin(a);
  if (G.hasBall || p.gkCatchFly > 0) return; // (é dele: keeperStance)
  const uma = p.diveCurta || p.diveSeq < 0 ? 0 : smooth(0.55, 0.8, p.diveLat), mao = p.diveH > 1.5 ? 1 - ni : ni;
  const l = mao === 0 ? 1 : 1 - uma, r = mao === 1 ? 1 : 1 - uma;
  if (G.saveT < 0.24 && G.saveT <= D.t) {
    const w = 1 - smooth(0.1, 0.24, G.saveT), o = 0.16 * smooth(0, 0.12, G.saveT);
    maosEm(v, w, G.sw[0] + G.sd[0] * o, G.sw[1] + G.sd[1] * o, G.sw[2] + G.sd[2] * o, l, r); A.t = -9;
    return;
  }
  const T = passaEm(v, ball, bw, 0.25, CP);
  if (T > 0 && T < 0.9 && D.t < D.tl) {
    const dx = CP[0] - X.x, dz = CP[2] - X.z;
    A.f = dx * c + dz * s; A.s = c * dz - s * dx; A.y = CP[1]; A.t = v.clock;
  }
  const w = smooth(0, 0.65, D.t / D.ta) * (1 - smooth(0.02, 0.2, v.clock - A.t));
  if (w > 0 && A.t > 0) maosEm(v, w, X.x + A.f * c - A.s * s, Math.max(R, A.y), X.z + A.f * s + A.s * c, l, r);
}

// No chão depois do mergulho, em fração do tempo de levantar: assenta de lado, recolhe os
// joelhos, a mão de baixo empurra o gramado e o tronco sobe de lado; ajoelha na perna de
// baixo com o pé da outra plantado à frente, e sobe por ele.
// N: perna de baixo · F: de cima · hip: altura do quadril · roll, sway: para o lado da queda.
const UP = {
  roll: [[0, 1.48], [0.28, 1.42], [0.44, 0.82], [0.6, 0.14], [0.74, 0]],
  sway: [[0, -0.22], [0.16, -0.12], [0.32, -0.3], [0.46, -0.32], [0.62, -0.08], [0.8, 0]],
  lean: [[0, -0.12], [0.18, -0.25], [0.42, -0.6], [0.6, -0.82], [0.82, -0.45], [1, -0.14]],
  nod: [[0, 0.3], [0.2, 0.25], [0.5, 0.5], [0.8, 0.35], [1, 0.1]],
  hip: [[0, LYING], [0.38, LYING], [0.44, 0.33], [0.5, 0.43], [0.55, 0.5], [0.6, 0.53], [0.7, 0.57], [1, 0.83]],
  thN: [[0, 0.12], [0.14, 0.5], [0.3, 1.15], [0.44, 1.15], [0.6, 0.38]], knN: [[0, -0.25], [0.14, -1.2], [0.3, -2.35], [0.44, -2.4], [0.6, -2.0]],
  thF: [[0, 0.55], [0.14, 0.85], [0.3, 1.5], [0.6, 1.75]], knF: [[0, -1.05], [0.14, -1.5], [0.3, -2.2], [0.6, -1.85]],
  // Dos dois pés no gramado em diante: [à frente, acima do chão, ponta para baixo].
  nF: [[0.55, -0.4], [0.7, -0.36], [0.88, -0.05], [1, -0.02]], nY: [[0.55, 0.12], [0.64, 0.13], [0.73, 0.16], [0.82, 0.11], [0.92, 0]], nA: [[0.55, -2.3], [0.64, -2.2], [0.74, -1.3], [0.9, 0]],
  fF: [[0.55, 0.28], [0.8, 0.28], [0.98, 0.06]], fY: [[0.78, 0], [0.88, 0.05], [0.98, 0]],
};
function getUp(v, t, G, D, s, near, far, ni) {
  const p = v.p, u = D.up, S = (n) => sample(UP[n], u);
  if (!G.landed) {
    // Bateu no chão: o corpo cede e a cabeça e os braços seguem.
    G.landed = true; G.landT = 0; v.inr.hit('nod', 1.4); v.inr.hit('roll', -s * 0.9); v.inr.hit('armF', 1.0); v.inr.hit('comp', -0.8);
  }
  t.roll = s * S('roll'); t.sway = s * S('sway'); t.lean = S('lean') * (G.hasBall ? 0.62 : 1); t.nod = S('nod'); // (com a bola, o tronco mais em pé: ela fica à frente do peito)
  t.twist = 0; t.yawP = 0; t.shift = 0; t.fwdS = 0; t.drop = 0; t.abA *= 0.3;
  t['th' + near] = S('thN'); t['kn' + near] = S('knN'); t['th' + far] = S('thF'); t['kn' + far] = S('knF');
  // As pernas ainda vêm no embalo da queda e assentam.
  const q = G.landT < 0.7 ? 0.3 * Math.exp(-6 * G.landT) * Math.sin(13 * G.landT) : 0;
  t['th' + far] += q; t['kn' + far] -= 0.8 * Math.abs(q); t['th' + near] += 0.6 * q; t['kn' + near] -= 0.5 * Math.abs(q);
  // O pé de baixo deita no gramado, esticado no rumo da canela.
  t.hxL = t.hxR = 0; t.anL = t.anR = 0; t.amL = t.amR = 0.7;
  t['am' + near] = 0; t['an' + near] = t.lean * 0.4 + t['th' + near] + t['kn' + near] - 0.9 * smooth(0, 0.2, u);
  const pe = smooth(0.46, 0.6, u), hip = S('hip');
  // (A folga do chão é a da pose desenhada, que segue esta com um pouco de atraso.)
  t.fly = Math.max(lerp(hip, v.locoH, smooth(0.8, 1, u)), folga(v.cur || t) * (1 - pe));
  if (pe > 0) {
    for (let i = 0; i < 2; i++) {
      const K = i ? 'R' : 'L', n = i === ni;
      legIK(IKO, S(n ? 'nF' : 'fF'), 0.03, FOOT + Math.max(0, S(n ? 'nY' : 'fY')), t.fly, t.lean * 0.4, t.roll, i === 1);
      t['th' + K] = lerp(t['th' + K], IKO.th, pe); t['kn' + K] = lerp(t['kn' + K], IKO.kn, pe); t['hx' + K] = lerp(t['hx' + K], IKO.hx, pe);
      t['am' + K] *= 1 - pe; t['an' + K] = lerp(t['an' + K], n ? S('nA') : 0, pe);
    }
  }
  if (G.hasBall) { handsOnBall(v, t, G, 1); return true; } // com a bola, fica com ela no peito
  // Braços: soltam-se no chão; o de baixo empurra o gramado; no joelho, a outra mão ajuda.
  const solta = smooth(0.08, 0.32, u), emp = smooth(p.downDive ? 0 : FOLD, p.downDive ? 0.1 : 0.3, u) * (1 - smooth(0.5, 0.64, u)), jo = smooth(0.46, 0.62, u) * (1 - smooth(0.84, 0.98, u));
  const N = ni ? 'R' : 'L', Fa = ni ? 'L' : 'R', loco = smooth(0.62, 1, u);
  t['sh' + N] = lerp(lerp(2.9, 1.2, solta), t['sh' + N], loco); t['el' + N] = lerp(lerp(0.15, 0.5, solta), t['el' + N], loco);
  t['sh' + Fa] = lerp(lerp(2.7, 0.9, solta), t['sh' + Fa], loco); t['el' + Fa] = lerp(lerp(0.3, 1.0, solta), t['el' + Fa], loco);
  t.abd = lerp(0.2, t.abd, loco);
  if (emp > 0) {
    // Esticada no gramado, a mão vem rente a ele até o lado do peito, onde apoia.
    const c = Math.cos(p.facing), sn = Math.sin(p.facing), e = smooth(0.06, 0.32, u), f = lerp(0.1, 0.24, e), l = s * lerp(0.96, 0.58, e);
    P3[0] = v.root.position.x + f * c - l * sn; P3[1] = 0.03; P3[2] = v.root.position.z + f * sn + l * c;
    aim(v, ni, emp, null, P3, [c * 0.7 - s * 0.7 * sn, 0, sn * 0.7 + s * 0.7 * c], [0, -1, 0], [-0.4 * c, 1, -0.4 * sn], 0.05, 0.1); // (cotovelo para cima: não entra no gramado)
  }
  if (jo > 0) onKnee(v, 1 - ni, jo);
  return true;
}

// O mesmo levantar para o jogador de linha que caiu de lado (queda.js), do ponto u.
const LINHA = { landed: true, landT: 9, hasBall: false }, LU = { up: 0 };
export function levanta(v, t, u, s) { LU.up = u; getUp(v, t, LINHA, LU, s, s > 0 ? 'R' : 'L', s > 0 ? 'L' : 'R', s > 0 ? 1 : 0); }

// Abafa: desaba de lado nos pés do atacante, dobrando a perna de baixo, com os braços na
// bola. No chão, e para levantar, é o mesmo do mergulho (getUp).
function smother(v, t, G, D, s, near, far, ni, bw) {
  const k = D.t / D.tl, w = smooth(0, 1, k), S = (n) => sample(UP[n], FOLD), dob = bell(k);
  t.roll = lerp(t.roll, s * S('roll'), w); t.sway = lerp(t.sway, s * S('sway'), w);
  t.lean = lerp(t.lean, S('lean'), w) - 0.2 * dob; t.nod = lerp(t.nod, S('nod'), w);
  for (const key of ['twist', 'drop', 'shift', 'yawP', 'fwdS', 'hxL', 'hxR', 'anL', 'anR']) t[key] *= 1 - w;
  t['th' + near] = lerp(t['th' + near], S('thN'), w) + 0.5 * dob; t['kn' + near] = lerp(t['kn' + near], S('knN'), w) - 0.9 * dob;
  t['th' + far] = lerp(t['th' + far], S('thF'), w); t['kn' + far] = lerp(t['kn' + far], S('knF'), w) - 0.3 * dob;
  t.amL = t.amR = 0.7 * w;
  if (G.hasBall) handsOnBall(v, t, G, 1);
  else {
    // Braços esticados para a bola (ou à frente e para baixo, se ela já saiu).
    const a = smooth(0, 0.5, k), d = Math.hypot(bw[0] - v.root.position.x, bw[2] - v.root.position.z);
    P3[0] = 0.5; P3[1] = 0.3; P3[2] = -0.15; Q3[0] = 0.5; Q3[1] = 0.3; Q3[2] = 0.15;
    reachArms(t, P3, Q3, a, a, G.mem);
    maosEm(v, a * smooth(2.2, 1.2, d), bw[0], bw[1], bw[2]);
  }
  t.fly = Math.max(lerp(v.locoH, LYING, D.fall), folga(v.cur || t));
  return true;
}

// Soco a duas mãos: punhos fechados e juntos. q: centro da bola na coluna; ex: 0
// armados na altura do queixo, 1 encostados nela; over (m): quanto passam dela.
const FP = [0, 0, 0], FF = [0, 0, 0], FN = [0, 0, 0], FE = [0, 0, 0];
function fists(v, w, q, ex, over = 0) {
  const n = Math.hypot(q[0], q[1] - SH_Y, q[2]) || 1, ux = q[0] / n, uy = (q[1] - SH_Y) / n, uz = q[2] / n, s = n - R - 0.03 + over;
  for (let i = 0; i < 2; i++) {
    const sg = i ? 1 : -1;
    FP[0] = lerp(0.2, ux * s, ex); FP[1] = lerp(0.6, SH_Y + uy * s, ex); FP[2] = lerp(0, uz * s, ex) + sg * 0.05;
    FF[0] = lerp(0.25, ux, ex); FF[1] = lerp(1, uy, ex); FF[2] = uz * ex;
    FN[0] = FN[1] = 0; FN[2] = -sg; FE[0] = 0.1; FE[1] = -1; FE[2] = sg * 0.8;
    aim(v, i, w, v.spine, FP, FF, FN, FE, 1.45, 1.3);
  }
}
// Em pé: salto na bola alta (agarrar ou socar), soco, rebote com o corpo,
// espalmada e desvio de pé. Só o salto mexe na altura do quadril.
function standingSaves(v, t, G, bw, dt) {
  const p = v.p;
  let fly = false;
  // Saída na bola alta: arma os braços chegando e salta com o joelho alto.
  const dx = bw[0] - p.x, dz = bw[2] - p.z, d = Math.hypot(dx, dz);
  const b = v.ballRef;
  if (p.gkClaim && p.action === 'none') {
    const wA = smooth(4.5, 1.2, d) * smooth(1.2, 1.6, bw[1]);
    if (wA > 0) {
      toSpine(v, bw[0], bw[1], bw[2], P3);
      if (p.gkClaim === 'punch') {
        // Punhos armados no queixo; esticam para chegar junto com a bola.
        const dy = bw[1] - 1.8, D = Math.hypot(d, dy) || 1, vc = b ? -(dx * b.vx + dy * b.vy + dz * b.vz) / D : 0;
        const ex = vc > 1 ? smooth(0.13, 0.02, (D - PLAYER.gkPunchArm) / vc) : 0;
        fists(v, wA, P3, ex);
        t.lean += 0.1 * wA * (1 - 2 * ex); t.nod += 0.25 * wA;
      } else {
        const L = [P3[0] - 0.05, P3[1], P3[2] - GRIP], Rr = [P3[0] - 0.05, P3[1], P3[2] + GRIP];
        reachArms(t, L, Rr, wA, wA, G.mem);
        maosEm(v, wA * smooth(1.6, 1, d), bw[0], bw[1], bw[2]);
      }
    }
  }
  // Salto: a simulação decide quando (p.gkJumpT, pico na metade de
  // PLAYER.gkJumpTime) e segue com ele no ar; aqui só a altura e o corpo.
  const JT = PLAYER.gkJumpTime;
  if (p.gkJumpT > 0) {
    const e = JT - p.gkJumpT;
    if (G.jumpT >= JT || e < G.jumpT - 0.05) {
      // Começo do salto: a altura vem de onde a bola vai estar no pico.
      const tp = Math.max(0, p.gkJumpT - JT * 0.5), yb = bw[1] + (b ? b.vy * tp : 0) - 0.5 * BALL.gravity * tp * tp;
      G.jumpH = clamp((yb - 1.9) * 0.6 + 0.2, 0.15, 0.42);
      G.jf = v.ankW ? v.ankW.map((a) => ({ x: a.x, z: a.z })) : null;
    }
    G.jumpT = e;
  } else G.jumpT += dt;
  if (G.jumpT < JT) {
    const k = G.jumpT / JT, air = bell(k), on = smooth(0.12, 0.3, k) * (1 - smooth(0.75, 0.95, k));
    const crouch = 0.07 * (1 - smooth(0, 0.16, k)) + 0.06 * smooth(0.84, 1, k);
    const H = v.locoH - crouch + G.jumpH * air;
    // Joelho alto (o de fora, protegendo) e a outra perna esticada.
    const lead = p.id & 1 ? 'R' : 'L';
    t['th' + lead] = lerp(t['th' + lead], 1.15, on); t['kn' + lead] = lerp(t['kn' + lead], -1.4, on);
    const other = lead === 'R' ? 'L' : 'R';
    t['kn' + other] = lerp(t['kn' + other], -0.15, on); t['th' + other] = lerp(t['th' + other], -0.05, on);
    t.amL = t.amR = 0.5 * on;
    // Saída e chegada no chão: os pés plantados (joelhos dobram).
    // (Só na saída: no ar ele segue o embalo, a chegada é onde o corpo estiver.)
    const g = k < 0.5 ? 1 - on : 0;
    for (let i = 0; i < 2; i++) if (G.jf && g > 0) plantLeg(v, t, i, G.jf[i].x, G.jf[i].z, H, g);
    t.fly = H;
    fly = true;
  }
  // Reações às defesas em pé, no instante do evento.
  const e = G.saveT, S = G.save;
  if (e < 0.5 && p.action === 'none') {
    const L = [0, 0, 0], Rr = [0, 0, 0];
    if (S === 'punch') {
      // Soco: os punhos, já esticados, passam de onde a bola estava e voltam.
      const w = 1 - smooth(0.16, 0.5, e);
      fists(v, w, G.sb, 1, 0.14 * smooth(0, 0.08, e));
      t.lean -= 0.2 * w; t.nod += 0.3 * w;
    } else if (S === 'body' && G.saveMode === 'rush') {
      // Um contra um: fecha o ângulo em X, joelhos cedendo, braços e pernas abertos.
      const w = e < 0.08 ? smooth(0, 0.08, e) : 1 - smooth(0.28, 0.5, e);
      t.lean = lerp(t.lean, -0.12, w); t.nod = lerp(t.nod, 0.1, w); t.twist *= 1 - w; t.sway *= 1 - w;
      placeFeet(v, t, w, v.locoH - 0.2, 0, 0, [0.12, 0.5, 0, 0.1], [0.12, 0.5, 0, 0.1]);
      for (let i = 0; i < 2; i++) aim(v, i, w, v.spine, [0.22, 0.06, (i ? 1 : -1) * 0.56], [0.1, -0.9, (i ? 1 : -1) * 0.5], [1, 0, 0], [-0.4, 0.3, i ? 1 : -1], 0.02, 0.02);
      fly = true;
    } else if (S === 'foot') {
      // Rasteira ao lado: a perna desse lado estica com a sola para fora, a outra dobra.
      const w = e < 0.06 ? smooth(0, 0.06, e) : 1 - smooth(0.2, 0.5, e), i = G.sb[2] >= 0 ? 1 : 0, sg = i ? 1 : -1;
      const out = [0.14, 0.8, 0.02, 0.5], hold = [0, 0.1, 0, 0];
      t.lean = lerp(t.lean, -0.2, w); t.sway = lerp(t.sway, -sg * 0.12, w); t.twist *= 1 - w; t.nod -= 0.2 * w;
      placeFeet(v, t, w, v.locoH - 0.24, 0, sg * 0.1, i ? hold : out, i ? out : hold);
      t.abd = lerp(t.abd, 0.85, w); t.shL = lerp(t.shL, 0.3, w); t.shR = lerp(t.shR, 0.3, w); t.elL = lerp(t.elL, 0.5, w); t.elR = lerp(t.elR, 0.5, w);
      fly = true;
    } else if (S === 'body') {
      // No corpo: o tronco recua (a mola já levou o choque), antebraços na frente.
      const w = bell(e / 0.45);
      t.lean += 0.22 * w; t.drop += 0.05 * w; t.nod -= 0.2 * w;
      L[0] = 0.3; L[1] = 0.32; L[2] = -0.12; Rr[0] = 0.3; Rr[1] = 0.32; Rr[2] = 0.12;
      reachArms(t, L, Rr, w, w, G.mem);
    } else if (S === 'parry' || S === 'tip' || S === 'spill') {
      // Espalmada de pé: a mão do lado da bola vai nela e empurra para fora.
      const w = 1 - smooth(0.12, 0.42, e), o = 0.18 * smooth(0, 0.12, e), dir = G.sb[2] >= 0 ? 1 : 0, so = S === 'spill' ? 1 : 0;
      maosEm(v, w, G.sw[0] + G.sd[0] * o, G.sw[1] + G.sd[1] * o, G.sw[2] + G.sd[2] * o, dir ? so : 1, dir ? 1 : so);
      t.lean += 0.05 * w; t.roll += (dir ? 0.2 : -0.2) * w * (1 - so);
    }
  }
  return fly;
}

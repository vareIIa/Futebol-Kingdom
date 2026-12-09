// Locomoção: andar, trotar, correr, parar, arrancar, passo lateral, de costas e
// a espera parada. Preenche a pose alvo inteira (v.target); os gestos entram por cima.
//
// Em vez de balançar ângulos, cada pé segue uma trajetória no chão (apoio:
// parado no chão enquanto o corpo passa; balanço: sobe e vai à frente) e a
// perna é resolvida por cinemática inversa. É isso que faz o pé "plantar" sem
// patinar e o quadril subir e descer como numa passada de verdade. A fase da
// passada vem da simulação (p.stride), a mesma que decide o toque na bola.
import { angleDiff, clamp, lerpAngle, stepLength } from '../../sim/util.js';
import { FOOT, FS, IKO, LMAX, TAU, TOE, legIK, lerp, mod1, smooth } from './rig.js';

export function locomotion(v, dt, alpha, ph, hasBall) {
  const p = v.p, t = v.target, st = v.style;
  const k = (r) => 1 - Math.exp(-r * dt);
  const gk = p.role === 'GK';
  // Base baixa: condução curta, marcação de frente, cercar, proteger a bola.
  // (Campos novos da simulação: ausentes contam como falso.)
  const low = !!(p.close || p.jockey || p.shield);
  const yaw = lerpAngle(p.pFacing, p.facing, alpha);
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const rx = v.root.position.x, rz = v.root.position.z;

  // Velocidade no referencial do corpo (frente, direita), suavizada.
  const vf = p.vx * cy + p.vz * sy, vs = cy * p.vz - sy * p.vx;
  const sr = Math.hypot(vf, vs);
  v.sp += (sr - v.sp) * k(12);
  const s = v.sp;
  if (sr > 0.3) { v.uF += (vf / sr - v.uF) * k(10); v.uS += (vs / sr - v.uS) * k(10); }
  const ul = Math.hypot(v.uF, v.uS) || 1, uF = v.uF / ul, uS = v.uS / ul;
  const lat = Math.abs(uS) * smooth(0.3, 0.9, Math.abs(uS)), back = smooth(0.2, 0.8, -uF);
  const run = smooth(1.9, 3.4, s), spr = smooth(5.8, 8.2, s);

  // Intenção de acelerar (>0) ou frear (<0): velocidade pedida pela simulação
  // (tvx/tvz) contra a atual. Sobe rápido e se desfaz devagar, para o gesto
  // durar mais que os poucos quadros que a freada leva na simulação.
  const tvs = Math.hypot(p.tvx, p.tvz);
  let ix = 0;
  if (!p.busy) {
    const cosA = sr > 0.5 && tvs > 0.1 ? (p.tvx * p.vx + p.tvz * p.vz) / (sr * tvs) : 1;
    ix = tvs * (0.5 + 0.5 * cosA) - sr;
  }
  v.intent += (ix - v.intent) * k(Math.abs(ix) > Math.abs(v.intent) ? 14 : 3.5);
  const go = clamp(v.intent / 5, 0, 1) * (1 - spr), brake = clamp(-v.intent / 6, 0, 1);

  // Fase própria das pernas: a da simulação, mais rápida no passo lateral e de
  // costas (passos curtos). Volta a coincidir com ela correndo de frente e com a bola.
  const dSim = clamp(ph - v.lastPh, 0, 1.5);
  v.lastPh = ph;
  const cad = 1 + (1.1 * lat + 0.5 * back) * (1 - 0.3 * run);
  v.lph += dSim * cad;
  v.lph += angleDiff(v.lph, ph) * (hasBall ? k(14) : k(2.5) * (1 - clamp(lat + back, 0, 1)));
  // Depois do chute a passada fica deslocada (kick.js: o pé do chute pousa no
  // passo certo) e volta aos poucos para a fase da simulação.
  if (!(p.kickT > 0)) v.kickPh = (v.kickPh || 0) * (1 - k(hasBall ? 14 : 2.5));
  // Saída de um drible (skill.js): a passada foi posta em fase com o pé que
  // ficou plantado. A diferença para a fase da simulação se desfaz só com os
  // dois pés no ar (senão o pé de apoio patinaria).
  if (v.skPh && !(v.sk && v.sk.on && v.sk.w > 0.5)) {
    const air = v.feet[0].wc + v.feet[1].wc < 0.6 || !(s > 1);
    if (air) v.skPh -= Math.sign(v.skPh) * Math.min(Math.abs(v.skPh), (s > 1 ? 9 : 3) * dt);
  }
  const lp = v.lph + (v.kickPh || 0) + (v.skPh || 0);

  // Parado ou em movimento (com folga para não ficar trocando).
  if (v.standing) { if (s > 1.0 || (tvs > 1 && v.intent > 0.8)) v.standing = false; }
  else if (s < 0.6 && tvs < 0.5) v.standing = true;
  v.wg += ((v.standing ? 0 : 1) - v.wg) * k(9);
  const wg = v.wg;

  // ---- passada ----
  // Base baixa e de costas: passos curtos e rápidos, mais tempo com o pé no chão.
  const duty = 0.6 - 0.22 * run - 0.05 * spr + st.duty + 0.08 * back * run; // fração do ciclo com o pé no chão
  const sl = stepLength(Math.max(s, 1), hasBall) / cad;
  // Comprimento do apoio que não patina: 2·duty·passo. Limitado pelo alcance da perna.
  // De lado e de costas o passo é curto (é a fase própria que dá o ritmo).
  const L = Math.min(2 * duty * sl, 0.78 + 0.2 * run) * (1 - 0.35 * brake) * (1 - 0.2 * go);
  const rs = Math.min(1, run * st.heel) * (1 - back) * (1 - lat); // forma de corrida do balanço (calcanhar alto atrás)
  // Freando, o pé pisa mais à frente; arrancando, empurra lá atrás.
  const front = L * (0.5 - 0.1 * run) + 0.12 * brake - 0.14 * go, backX = front - L;
  const toeOff = (0.4 + 0.2 * run) * (1 - 0.5 * back); // ponta do pé empurrando no fim do apoio (de costas, quase nada)
  // De costas o pé vai rente ao chão (subir o calcanhar atrás é coisa de corrida de frente).
  const lift = (0.05 + 0.21 * run + 0.22 * spr) * st.lift * (hasBall ? 0.85 : 1) * (1 - 0.55 * lat) * (1 - 0.7 * back) * (1 - 0.3 * brake) * (low ? 0.75 : 1);
  const peak = Math.log(0.5) / Math.log(0.5 - 0.12 * rs); // correndo, o calcanhar sobe cedo
  // (De lado os pés já se afastam a cada passo: a base larga ali só baixaria o quadril.)
  const halfW = lerp(0.085, 0.07, run) + st.width + (low ? 0.02 * (1 - lat) : 0);
  // Para a saída dos dribles (skill.js): onde o pé pisa e sai, e a fase.
  const gi = v.gait || (v.gait = {});
  gi.front = front; gi.backX = backX; gi.duty = duty; gi.FS = FS; gi.lp = lp; gi.halfW = halfW;
  const G = v.gaitTmp || (v.gaitTmp = [{}, {}]);
  for (let i = 0; i < 2; i++) {
    const o = G[i];
    const vv = mod1((lp + i * Math.PI - FS) / TAU);
    let x;
    if (vv < duty) {
      // Apoio: o pé fica no chão e o corpo passa por cima. Andando, pisa de
      // calcanhar; no fim, o calcanhar sobe e a ponta empurra.
      const a = vv / duty;
      x = front + (backX - front) * a;
      o.pitch = 0.22 * (1 - run) * (1 - smooth(0, 0.2, a)) - toeOff * smooth(0.55, 1, a);
      o.y = FOOT + TOE * Math.sin(Math.max(0, -o.pitch));
      o.mix = 0; o.wc = 1 - smooth(0.65, 1, a);
    } else {
      // Balanço: o pé sobe e volta à frente. Correndo, ele fica atrás subindo
      // (calcanhar ao glúteo) e depois chicoteia para a frente com o joelho alto.
      const a = (vv - duty) / (1 - duty);
      const e0 = smooth(0, 1, a);
      // Andando, o pé sai logo para a frente (rente ao chão); correndo, demora atrás.
      const walkE = Math.sin(a * Math.PI / 2) * (1 - a) + e0 * a;
      x = backX + (front - backX) * (walkE + (smooth(0.18, 0.95, a) - walkE) * rs);
      o.y = FOOT + TOE * Math.sin(toeOff) * (1 - e0) + lift * Math.sin(Math.PI * Math.pow(a, peak));
      o.pitch = -toeOff + (0.22 * (1 - run) - 0.05 * run + toeOff) * e0;
      o.mix = Math.sin(Math.PI * a) * (0.4 + 0.5 * run);
      o.wc = smooth(0.7, 1, a);
    }
    const sg = i ? 1 : -1;
    o.f = x * uF;
    // De lado, os pés não se cruzam: cada um anda na sua faixa (o da frente
    // entre halfW e halfW+L para fora, o de trás o mesmo do outro lado).
    o.s = sg * (halfW + lat * (sg * uS > 0 ? -backX : front)) + x * uS;
  }

  // ---- parado: pés plantados no mundo e passinhos de ajuste ----
  v.idleT -= dt;
  if (v.idleT <= 0) {
    // Espera: apoia o peso numa perna, na outra, ou fica neutro; cada um no seu tempo.
    v.idleT = 2.2 + v.rand() * 3.5;
    v.idleMode = gk ? 0 : Math.floor(v.rand() * 3);
  }
  const wantShift = v.standing && !low ? (v.idleMode === 1 ? -0.045 : v.idleMode === 2 ? 0.045 : 0) : 0;
  v.idleShift += (wantShift - v.idleShift) * k(2.2);
  const free = v.idleShift < -0.015 ? 1 : v.idleShift > 0.015 ? 0 : -1; // perna sem peso
  const freeW = clamp(Math.abs(v.idleShift) / 0.045, 0, 1);
  const wide = (gk ? 0.2 : p.shield ? 0.2 : low ? 0.17 : 0.13) + st.width;
  const I = v.idleTmp || (v.idleTmp = [{}, {}]);
  for (let i = 0; i < 2; i++) {
    const sg = i ? 1 : -1, fr = free === i ? freeW : 0;
    I[i].f = sg * v.stagger + 0.06 * fr;
    I[i].s = sg * (wide - 0.03 * fr);
  }
  const toBody = (wx, wz, o) => { const dx = wx - rx, dz = wz - rz; o.f = dx * cy + dz * sy; o.s = cy * dz - sy * dx; return o; };
  const P = v.plantTmp || (v.plantTmp = [{}, {}]);
  // Reposicionado pela simulação (saída de bola, reinício): os pés plantados
  // ficaram no lugar antigo e esticariam as pernas pelo campo. Replanta.
  if (v.planted && Math.hypot(v.plant[0].x - rx, v.plant[0].z - rz) + Math.hypot(v.plant[1].x - rx, v.plant[1].z - rz) > 2.4) {
    v.planted = false; v.stepI = -1;
  }
  if (!v.planted) {
    for (let i = 0; i < 2; i++) { v.plant[i].x = rx + I[i].f * cy - I[i].s * sy; v.plant[i].z = rz + I[i].f * sy + I[i].s * cy; }
    v.planted = true;
  }
  let stepY = 0;
  if (v.standing) {
    if (v.stepI < 0) {
      // Pé longe de onde deveria estar (virou o corpo, chegou correndo): passinho.
      let best = -1, bd = 0.1;
      for (let i = 0; i < 2; i++) {
        toBody(v.plant[i].x, v.plant[i].z, P[i]);
        const dd = Math.hypot(P[i].f - I[i].f, P[i].s - I[i].s) + (i === v.lastStep ? -0.02 : 0);
        if (dd > bd) { bd = dd; best = i; }
      }
      if (best >= 0) { v.stepI = best; v.stepA = 0; v.stepSX = v.plant[best].x; v.stepSZ = v.plant[best].z; }
    }
    if (v.stepI >= 0) {
      const i = v.stepI;
      v.stepA = Math.min(1, v.stepA + dt / 0.2);
      const e = smooth(0, 1, v.stepA);
      const gx = rx + I[i].f * cy - I[i].s * sy, gz = rz + I[i].f * sy + I[i].s * cy;
      v.plant[i].x = v.stepSX + (gx - v.stepSX) * e;
      v.plant[i].z = v.stepSZ + (gz - v.stepSZ) * e;
      stepY = 0.07 * Math.sin(Math.PI * v.stepA);
      if (v.stepA >= 1) { v.lastStep = i; v.stepI = -1; }
    }
  } else v.stepI = -1;

  // Pé final: mistura do pé plantado com o da passada.
  const F = v.feet;
  for (let i = 0; i < 2; i++) {
    toBody(v.plant[i].x, v.plant[i].z, P[i]);
    const st = v.stepI === i ? stepY : 0, fr = free === i ? freeW : 0;
    const sy0 = FOOT + st + 0.03 * fr, sp0 = -0.25 * fr, sw = st > 0 ? 0.3 : 1 - 0.7 * fr;
    F[i].f = lerp(P[i].f, G[i].f, wg); F[i].s = lerp(P[i].s, G[i].s, wg);
    F[i].y = lerp(sy0, G[i].y, wg); F[i].pitch = lerp(sp0, G[i].pitch, wg);
    F[i].mix = G[i].mix * wg; F[i].wc = lerp(sw, G[i].wc, wg);
  }
  // Em movimento, os pés plantados acompanham o pé final: ao parar, eles ficam onde estavam.
  if (!v.standing) {
    for (let i = 0; i < 2; i++) { v.plant[i].x = rx + F[i].f * cy - F[i].s * sy; v.plant[i].z = rz + F[i].f * sy + F[i].s * cy; }
  }

  // ---- quadril ----
  const msL = FS + Math.PI * duty; // meio do apoio da perna esquerda
  const gShift = -(0.025 * (1 - run) + 0.008 * run) * Math.cos(lp - msL);
  t.shift = lerp(v.idleShift, gShift, wg);
  t.roll = -t.shift * 1.6; // o quadril cai do lado da perna sem peso
  const lowH = p.shield ? 0.06 : low ? 0.04 : 0;
  const Hs = (gk ? 0.83 : 0.9) - lowH - st.crouch;
  // Correndo, o quadril é mais baixo no meio do apoio e sobe na fase aérea.
  // De costas o corpo fica alto (agachar de costas parecia um sapo); a base
  // baixa conta menos quando ele recua.
  const Hg = lerp(0.9, 0.865, run) - 0.03 * spr - 0.05 * brake - 0.05 * go - 0.04 * lat - 0.01 * back
    - (lowH + (low ? 0.01 : 0)) * (1 - 0.5 * back) - st.crouch
    - 0.022 * run * st.bounce * (1 - 0.6 * back) * Math.cos(2 * (lp - msL));
  let H = lerp(Hs, Hg, wg);

  // ---- tronco (antes das pernas: a inclinação entra na cinemática) ----
  // De costas o tronco fica em pé (levemente à frente só para equilibrar).
  t.lean = -(0.03 + 0.07 * run * (1 - 0.7 * back) + 0.16 * spr) * wg - 0.32 * go + 0.26 * brake + 0.01 * back * wg
    + st.lean * (0.4 + 0.6 * wg)
    + Math.sin(v.clock * 1.7) * 0.012 * (1 - wg); // respiração parado
  const tilt = t.lean * 0.4;

  // O pé de apoio não atravessa o chão nem fica no ar: o quadril desce até ele alcançar.
  for (let i = 0; i < 2; i++) {
    const sg = i ? 1 : -1;
    const out = sg * (F[i].s - (sg * 0.1 + t.shift));
    const c = Math.sqrt(Math.max(0, LMAX * LMAX - F[i].f * F[i].f - out * out)) + F[i].y;
    if (c < H) H -= (H - c) * F[i].wc;
  }
  v.locoH = H;
  for (let i = 0; i < 2; i++) {
    const sg = i ? 1 : -1, K = i ? 'R' : 'L';
    legIK(IKO, F[i].f, sg * (F[i].s - (sg * 0.1 + t.shift)), F[i].y, H, tilt, t.roll, i === 1);
    t['th' + K] = IKO.th; t['kn' + K] = IKO.kn; t['hx' + K] = IKO.hx;
    t['hy' + K] = st.toeOut; // ponta do pé levemente para fora, como em pé de gente (cada um a sua)
    t['an' + K] = F[i].pitch; t['am' + K] = F[i].mix;
  }

  // ---- braços ----
  // Opostos às pernas e um pouco atrasados. Andando, soltos e quase esticados;
  // trotando, cotovelo a uns 70°; no pique, a 90° e com amplitude grande.
  // De costas o balanço é curto e os braços ficam à frente, prontos.
  const aph = lp - 0.3;
  const swing = ((0.3 + 0.3 * run + 0.42 * spr) * (1 - 0.65 * lat) * (1 - 0.5 * back) + 0.4 * go) * wg * st.swing;
  const bias = (0.04 + 0.12 * spr) * wg + 0.3 * brake + st.carry + 0.12 * back * wg;
  t.shL = bias - swing * Math.sin(aph); t.shR = bias + swing * Math.sin(aph);
  const elB = lerp(0.2, 1.15, run * wg) + 0.3 * spr + 0.25 * go + st.elbow * (0.4 + 0.6 * run);
  t.elL = elB + (0.2 + 0.35 * run) * Math.max(0, t.shL);
  t.elR = elB + (0.2 + 0.35 * run) * Math.max(0, t.shR);
  t.abd = 0.1 + 0.05 * run + 0.32 * lat * wg + 0.15 * brake + st.abd;
  t.abA = 0;

  // Quadril e ombros giram em sentidos contrários a cada passo; a coluna
  // compensa a queda do quadril; a cabeça fica estável apesar da inclinação.
  t.twist = (0.1 + 0.08 * run) * wg * (1 - lat) * (1 - 0.5 * back) * Math.sin(lp) * st.twist;
  t.sway = -t.roll * 0.7;
  t.nod = -t.lean * 0.85 - st.headF * 0.5;
  t.head = 0; t.drop = 0; t.yawP = 0; t.fwdS = 0;
  return { run, spr, wg, go, brake, lat, back };
}

// Locomoção: andar, trotar, correr, parar, arrancar, passo lateral, de costas e
// a espera parada. Preenche a pose alvo inteira (v.target); os gestos entram por cima.
//
// Em vez de balançar ângulos, cada pé segue uma trajetória no chão (apoio:
// parado no chão enquanto o corpo passa; balanço: sobe e vai à frente) e a
// perna é resolvida por cinemática inversa. É isso que faz o pé "plantar" sem
// patinar e o quadril subir e descer como numa passada de verdade. A fase da
// passada vem da simulação (p.stride), a mesma que decide o toque na bola.
import { angleDiff, clamp, lerpAngle, stepLength } from '../../sim/util.js';
import { FOOT, FS, IKO, LMAX, TAU, TOE, chutando, legIK, lerp, mod1, smooth } from './rig.js';

export function locomotion(v, dt, alpha, ph, hasBall) {
  const p = v.p, t = v.target, st = v.style;
  const k = (r) => 1 - Math.exp(-r * dt);
  const gk = p.role === 'GK';
  // Base baixa: condução curta, marcação de frente, cercar, proteger a bola.
  // (Campos novos da simulação: ausentes contam como falso.)
  const low = !!(p.close || p.jockey || p.shield);
  // A base baixa entra e sai aos poucos: a simulação liga a condução curta no
  // toque e o quadril caía 5 cm num quadro.
  v.lowW = (v.lowW ?? (low ? 1 : 0)) + ((low ? 1 : 0) - (v.lowW ?? (low ? 1 : 0))) * k(7);
  const lowT = p.shield ? 0.06 : low ? 0.04 : 0;
  v.lowH = (v.lowH ?? lowT) + (lowT - (v.lowH ?? lowT)) * k(7);
  const lowW = v.lowW;
  const yawS = lerpAngle(p.pFacing, p.facing, alpha);
  const rx = v.root.position.x, rz = v.root.position.z;
  // Rumo visual do quadril: segue o da simulação com um pequeno atraso e um
  // limite. A simulação chega a virar o corpo 2,3 rad em 0,2 s, rápido demais
  // para dois passos: o quadril (e o tronco, que vem junto) gira um pouco depois,
  // os pés dão o passo de reposicionamento no referencial dele e nada arrasta.
  // A passada inteira é feita nesse referencial; os pés saem no da raiz (v.feet).
  const busy = chutando(v) || p.action !== 'none' || !!(v.sk && v.sk.on) || p.feintT > 0 || p.downT > 0;
  if (v.hipYaw === undefined || Math.hypot(rx - (v.hipX ?? rx), rz - (v.hipZ ?? rz)) > 3) v.hipYaw = yawS;
  v.hipX = rx; v.hipZ = rz;
  v.lagMax = (v.lagMax ?? 0.6) + ((busy ? 0.05 : 0.6) - (v.lagMax ?? 0.6)) * k(8);
  const lag = clamp(angleDiff(yawS, v.hipYaw) * Math.exp(-(busy ? 30 : 15) * dt), -v.lagMax, v.lagMax);
  v.hipYaw = yawS + lag;
  const yaw = v.hipYaw;
  const cy = Math.cos(yaw), sy = Math.sin(yaw);

  // Velocidade no referencial do corpo (frente, direita), suavizada.
  const vf = p.vx * cy + p.vz * sy, vs = cy * p.vz - sy * p.vx;
  const sr = Math.hypot(vf, vs);
  v.sp += (sr - v.sp) * k(12);
  const s = v.sp;
  if (sr > 0.3) { v.uF += (vf / sr - v.uF) * k(10); v.uS += (vs / sr - v.uS) * k(10); }
  // (Na meia-volta a direção passa por zero: o passo encurta, em vez de virar de
  // lado e de costas num quadro.)
  const ul = Math.max(0.6, Math.hypot(v.uF, v.uS)), uF = v.uF / ul, uS = v.uS / ul;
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
  // De costas a passada é própria: curta (0,5–0,7 m) e rápida, com a frequência
  // saindo da velocidade (recuando a 5 m/s são ~7 passos por segundo).
  const cadB = stepLength(Math.max(s, 1), hasBall) / (0.42 + 0.06 * clamp(s, 1, 6));
  const cad = 1 + 1.1 * lat * (1 - 0.3 * run) + (cadB - 1) * back;
  v.lph += dSim * cad;
  v.lph += angleDiff(v.lph, ph) * (hasBall ? k(14) : k(2.5) * (1 - clamp(lat + back, 0, 1)));
  // Depois do chute a passada fica deslocada (kick.js: o pé do chute pousa no
  // passo certo) e volta aos poucos para a fase da simulação.
  if (!(p.kickT > 0) && v.kk) v.kk.holding = false;
  if (!chutando(v)) v.kickPh = (v.kickPh || 0) * (1 - k(hasBall ? 14 : 2.5));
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
  let duty = 0.6 - 0.24 * run - 0.07 * spr + st.duty + 0.1 * back * run; // fração do ciclo com o pé no chão
  const sl = stepLength(Math.max(s, 1), hasBall) / cad;
  // Comprimento do apoio que não patina: 2·duty·passo. Limitado pelo alcance da perna.
  // De lado e de costas o passo é curto (é a fase própria que dá o ritmo).
  // Correndo, o apoio cabe na perna sem o corpo sentar: pisa perto do quadril
  // (~0,25 m à frente) e sai lá atrás, com a perna ainda alcançando o chão.
  const L = Math.min(2 * duty * sl, 0.78 - 0.02 * run - 0.05 * spr + 0.2 * back * run) * (1 - 0.35 * brake) * (1 - 0.2 * go);
  // Apoio mais curto que o passo pede (alcance da perna, freada, arrancada):
  // menos tempo no chão (mais tempo no ar), não pé patinando. Correndo rápido o
  // contato com o chão é curto mesmo.
  duty = clamp(Math.min(duty, L / (2 * sl)), 0.2, duty);
  // E o tempo de apoio tem de bater com a velocidade de verdade: a fase das
  // pernas (lp) e a velocidade suavizada atrasam em relação ao corpo; com o pé
  // travado no chão (abaixo), apoio longo demais deixaria a perna esticada para trás.
  const dLp = dt > 0 && v.lpPrev !== undefined ? clamp((lp - v.lpPrev) / dt, 0, 60) : 0;
  v.lpPrev = lp;
  v.phRate = (v.phRate || 0) + (dLp - (v.phRate || 0)) * k(10);
  if (sr > 1.5 && v.phRate > 1) duty = clamp(Math.min(duty, L * v.phRate / (TAU * sr)), 0.2, duty);
  // Sem degrau: a fração de apoio muda aos poucos (um salto nela trocava o pé
  // de fase de uma vez e o joelho estalava).
  v.dutyS = v.dutyS === undefined ? duty : v.dutyS + (duty - v.dutyS) * k(5);
  duty = v.dutyS;
  const rs = run * (1 - back) * (1 - lat); // forma de corrida (calcanhar alto atrás, pisada perto do corpo)
  // Freando, o pé pisa mais à frente; arrancando, empurra lá atrás.
  const front = L * (0.5 - 0.1 * run - (0.05 + 0.04 * spr) * rs) + 0.12 * brake - 0.1 * go, backX = front - L;
  const toeOff = (0.4 + 0.25 * run) * (1 - 0.85 * back); // ponta do pé empurrando no fim do apoio (de costas, quase nada)
  // De costas o pé vai baixo (subir o calcanhar atrás é coisa de corrida de
  // frente), mas sobe o bastante para a ponta não raspar no gramado.
  const lift = (0.05 + 0.15 * run + 0.14 * spr) * st.lift * (1 + 0.5 * (st.heel - 1) * run) * (hasBall ? 0.92 : 1) * (1 - 0.55 * lat) * (1 - 0.6 * back) * (1 - 0.3 * brake) * (1 - 0.25 * lowW)
    + (0.05 * back + 0.035 * lat * (1 - back)) * wg;
  // Velocidade do pé nas pontas do balanço (correndo e de costas): sai do chão ainda andando
  // para trás e volta a andar para trás antes de pisar. Com ela em zero o joelho
  // parava de uma vez nas duas pontas (a passada "dura").
  // De costas, sem isso, ele disparava com a sola ainda rente e patinava até 14 cm.
  const rx0 = Math.max(rs, back), swV = -L * (1 - duty) / duty * lerp(0.69, 1, back) * rx0;
  // (De lado os pés já se afastam a cada passo: a base larga ali só baixaria o quadril.)
  const halfW = lerp(0.085, 0.07, run) + st.width + 0.02 * (1 - lat) * lowW;
  // Para a saída dos dribles (skill.js): onde o pé pisa e sai, e a fase.
  const gi = v.gait || (v.gait = {});
  gi.front = front; gi.backX = backX; gi.duty = duty; gi.FS = FS; gi.lp = lp; gi.halfW = halfW;
  const G = v.gaitTmp || (v.gaitTmp = [{}, {}]);
  for (let i = 0; i < 2; i++) {
    const o = G[i];
    const vv = mod1((lp + i * Math.PI - FS) / TAU);
    o.st = vv < duty ? 1 : 0; o.a = vv < duty ? vv / duty : (vv - duty) / (1 - duty);
    let x;
    if (vv < duty) {
      // Apoio: o pé fica no chão e o corpo passa por cima. Andando, pisa de
      // calcanhar; no fim, o calcanhar sobe e a ponta empurra.
      const a = vv / duty;
      x = front + (backX - front) * a;
      o.pitch = 0.22 * (1 - run) * (1 - smooth(0, 0.2, a)) - toeOff * (smooth(0.55, 1, a) + (smooth(0.62, 1.12, a) / OFF1 - smooth(0.55, 1, a)) * rs);
      // De costas o pé pousou de ponta (fim do balanço, abaixo): o calcanhar desce
      // no começo do apoio, sem degrau no tornozelo.
      if (back > 0) o.pitch = lerp(o.pitch, -0.18 * (1 - smooth(0, 0.3, a)) - toeOff * smooth(0.6, 1, a), back);
      o.y = FOOT + tipY(Math.max(0, -o.pitch));
      o.mix = 0; o.wc = 1 - smooth(lerp(lerp(0.65, 0.88, rs), 0.96, back), 1, a); // (de costas não há empurrão com a ponta: o pé segura até sair)
    } else {
      // Balanço: o pé sobe e volta à frente. Correndo, ele sai subindo (calcanhar ao
      // glúteo), o joelho puxa a perna para a frente e ela abre aos poucos até pisar.
      const a = (vv - duty) / (1 - duty);
      const e0 = smooth(0, 1, a);
      // Andando, o pé sai logo para a frente (rente ao chão); correndo, demora atrás.
      const walkE = Math.sin(a * Math.PI / 2) * (1 - a) + e0 * a;
      const a2 = a * a, a3 = a2 * a, runX = backX + (front - backX) * (3 * a2 - 2 * a3) + (2 * a3 - 3 * a2 + a) * swV;
      x = lerp(backX + (front - backX) * walkE, runX, rx0);
      const up = a < 0.46 ? Math.sin(a / 0.46 * Math.PI / 2) : 1 - smooth(0.46, 1, a);
      o.y = FOOT + tipY(toeOff) * (1 - e0) + lift * lerp(Math.sin(Math.PI * a), up, rs);
      o.pitch = -toeOff + (0.22 * (1 - run) - 0.05 * run + toeOff) * e0;
      // De costas: o pé viaja nivelado (a ponta não raspa) e pousa de ponta, lá atrás.
      if (back > 0) {
        o.pitch = lerp(o.pitch, 0.12 - 0.3 * smooth(0.75, 1, a), back);
        // E sai do chão logo (rápido de costas, o pé rente seria arrastado).
        o.y += back * wg * 0.045 * smooth(0, 0.1, a) * (1 - smooth(0.82, 1, a));
        // (Pousando de ponta o tornozelo fica mais alto: a ponta não entra no chão.)
        o.y = Math.max(o.y, FOOT + tipY(Math.max(0, -o.pitch)));
      }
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

  // ---- bola no caminho dos pés ----
  // Com a bola colada (na condução a simulação a deixa a ~35 cm à frente, no
  // meio), a passada pisava e passava por dentro dela. Com a bola logo à frente
  // do pé do balanço ele encurta o passo e pousa atrás dela; se já passou dela, sai
  // para o lado o quanto falta para a chuteira passar rente; o de apoio fica onde
  // pisou (a trava, abaixo, segura o mundo).
  // Perto do toque (contact.js leva o pé à bola) o desvio daquele pé sai.
  const BV = v.ballRef, BP = v.ballPush || (v.ballPush = [0, 0]), BH = v.ballHold || (v.ballHold = [0, 0]);
  let bF = 9, bS = 0, bY = 9;
  if (BV && !chutando(v) && !v.airborne) {
    const a = BV.px !== undefined ? alpha : 1;
    const bx = BV.px !== undefined ? BV.px + (BV.x - BV.px) * a : BV.x, bz = BV.pz !== undefined ? BV.pz + (BV.z - BV.pz) * a : BV.z;
    const by = BV.py !== undefined ? BV.py + (BV.y - BV.py) * a : BV.y;
    const dx = bx - rx, dz = bz - rz;
    if (dx * dx + dz * dz < 1.44 && by < 0.4) { bF = dx * cy + dz * sy; bS = cy * dz - sy * dx; bY = by; }
  }
  for (let i = 0; i < 2; i++) {
    const sg = i ? 1 : -1, rwi = v.reachW ? v.reachW[i] : 0;
    let want = 0, hold = 0;
    if (bF < 9 && rwi < 0.5) {
      hold = Math.min(0.25, ballShort(G[i].f, G[i].s, G[i].y, bF, bS, bY)) * wg;
      const gw = hold > 0 ? 0 : ballClear(G[i].f, G[i].s, G[i].y, sg, bF, bS, bY), iw = ballClear(I[i].f, I[i].s, FOOT, sg, bF, bS, bY);
      want = lerp(iw, gw, wg) * (1 - 2 * rwi);
    }
    BP[i] += (want - BP[i]) * k(Math.abs(want) > Math.abs(BP[i]) ? 40 : 10);
    G[i].s += BP[i]; I[i].s += BP[i];
    BH[i] += (hold - BH[i]) * k(hold > BH[i] ? 40 : 14);
    G[i].f -= BH[i];
  }
  const toBody = (wx, wz, o) => { const dx = wx - rx, dz = wz - rz; o.f = dx * cy + dz * sy; o.s = cy * dz - sy * dx; return o; };
  const P = v.plantTmp || (v.plantTmp = [{}, {}]);
  if (!v.plantYaw) v.plantYaw = [yaw, yaw];
  if (busy) v.plantYaw[0] = v.plantYaw[1] = yaw; // gestos cuidam dos pés
  // Reposicionado pela simulação (saída de bola, reinício): os pés plantados
  // ficaram no lugar antigo e esticariam as pernas pelo campo. Replanta.
  if (v.planted && Math.hypot(v.plant[0].x - rx, v.plant[0].z - rz) + Math.hypot(v.plant[1].x - rx, v.plant[1].z - rz) > 2.4) {
    v.planted = false; v.stepI = -1;
  }
  if (!v.planted) {
    for (let i = 0; i < 2; i++) { v.plant[i].x = rx + I[i].f * cy - I[i].s * sy; v.plant[i].z = rz + I[i].f * sy + I[i].s * cy; }
    v.planted = true;
    v.plantYaw[0] = v.plantYaw[1] = yaw;
  }
  // Rumo de cada pé plantado no mundo: parado, o corpo gira e o pé não (a perna
  // gira no quadril, hy, abaixo); passando do limite, o pé gira na planta, e o
  // passinho de ajuste o põe de novo alinhado com o corpo.
  const PY = v.plantYaw, YOFF = 0.42;
  let stepY = 0;
  if (v.standing) {
    // Toque na bola parado (proteção, ajeitada: contact.js leva o pé até ela): o
    // pé fica onde tocou, em vez de voltar arrastando para o ponto antigo; se
    // ficou longe, o passinho de ajuste o traz pelo ar. (reachW e ankW: quadro anterior.)
    const RW = v.reachW, AW = v.ankW;
    if (RW && AW) {
      for (let i = 0; i < 2; i++) {
        if (RW[i] > 0.2 && v.stepI !== i) { v.plant[i].x = AW[i].x; v.plant[i].z = AW[i].z; v.plantYaw[i] = yaw; }
      }
    }
    // Drible parado com os pés no comando (parada, proteção...): os plantados são
    // os pés dele, e o passinho de ajuste só vem depois que ele devolve as pernas
    // (dado por baixo dele, ele aparecia na saída como um pé arrastado).
    if (AW && v.ankInit && v.sk && v.sk.on && v.sk.cheio && !(v.sk.wOut >= 0.999)) {
      for (let i = 0; i < 2; i++) { v.plant[i].x = AW[i].x; v.plant[i].z = AW[i].z; }
      v.plantYaw[0] = v.plantYaw[1] = yaw; v.stepI = -1;
    }
    for (let i = 0; i < 2; i++) {
      if (v.stepI === i) continue;
      const off = angleDiff(yaw, PY[i]);
      if (Math.abs(off) > YOFF) {
        const ny = yaw + Math.sign(off) * YOFF;
        v.plant[i].x += PIV * (Math.cos(PY[i]) - Math.cos(ny)); v.plant[i].z += PIV * (Math.sin(PY[i]) - Math.sin(ny));
        PY[i] = ny;
      }
    }
    if (v.stepI < 0) {
      // Pé longe de onde deveria estar (virou o corpo, chegou correndo): passinho.
      let best = -1, bd = 0.1;
      for (let i = 0; i < 2; i++) {
        if (RW && RW[i] > 0.2) continue; // (o pé que está na bola não dá passo)
        toBody(v.plant[i].x, v.plant[i].z, P[i]);
        // (O pé girado em relação ao corpo também pede o passinho.)
        const dd = Math.hypot(P[i].f - I[i].f, P[i].s - I[i].s) + 0.3 * Math.abs(angleDiff(yaw, PY[i])) + (i === v.lastStep ? -0.02 : 0);
        if (dd > bd) { bd = dd; best = i; }
      }
      if (best >= 0) { v.stepI = best; v.stepA = 0; v.stepSX = v.plant[best].x; v.stepSZ = v.plant[best].z; v.stepSY = PY[best]; }
    }
    if (v.stepI >= 0) {
      const i = v.stepI;
      v.stepA = Math.min(1, v.stepA + dt / 0.2);
      // O pé sobe antes de ir e pousa antes de parar (não raspa o gramado).
      const e = smooth(0.14, 0.86, v.stepA);
      const gx = rx + I[i].f * cy - I[i].s * sy, gz = rz + I[i].f * sy + I[i].s * cy;
      v.plant[i].x = v.stepSX + (gx - v.stepSX) * e;
      v.plant[i].z = v.stepSZ + (gz - v.stepSZ) * e;
      PY[i] = v.stepSY + angleDiff(v.stepSY, yaw) * e;
      stepY = 0.07 * Math.sin(Math.PI * v.stepA);
      if (v.stepA >= 1) { v.lastStep = i; v.stepI = -1; }
    }
  } else { v.stepI = -1; PY[0] = PY[1] = yaw; }

  // Pé de apoio travado no mundo: onde pisou, fica até sair do chão. A passada
  // acima é feita no referencial do corpo; numa curva (o corpo gira) ou com a
  // velocidade mudando, o pé "no chão" andaria junto. Travado, ele gira em cima
  // da ponta (é o pivô de verdade) e só se solta no começo do balanço, no ar.
  const LK = v.footLock || (v.footLock = [{ on: false, x: 0, z: 0, w: 0, df: 0, ds: 0 }, { on: false, x: 0, z: 0, w: 0, df: 0, ds: 0 }]);
  const FW = v.footW || (v.footW = [null, null]);
  // Giro do corpo desde o quadro anterior (o pé travado pivota na planta).
  const dYaw = v.lockYaw === undefined ? 0 : angleDiff(v.lockYaw, yaw);
  v.lockYaw = yaw;
  const PZ = v.pivZ || (v.pivZ = [0, 0]);
  for (let i = 0; i < 2; i++) {
    const o = G[i], lk = LK[i];
    if (!o.st || lk.air > 0) PZ[i] = 0;
    if (lk.air > 0) {
      // Passo de reposicionamento (abaixo): o pé está no ar, vai da trava até a
      // passada por cima do gramado e pousa nela; só então trava de novo.
      lk.air = Math.min(1, lk.air + dt / REPO_T);
      lk.on = false;
      lk.w = 1 - smooth(0.1, 0.85, lk.air);
      o.y = Math.max(o.y, FOOT + tipY(Math.max(0, -o.pitch))) + lk.airH * Math.sin(Math.PI * lk.air);
      o.pitch *= 1 - Math.sin(Math.PI * lk.air);
      o.wc = 0;
      if (lk.air >= 1) lk.air = 0;
    } else if (o.st && FW[i] && wg > 0.02) {
      // Giro rápido com o pé no chão (virada com a bola, arrasto): o giro é na
      // ponta do pé, com o calcanhar no ar (com o pé chato o tornozelo varria o gramado).
      const yr = dt > 0 ? Math.abs(dYaw) / dt : 0, pzW = 0.45 * smooth(1.5, 4, yr);
      PZ[i] += (pzW - PZ[i]) * k(pzW > PZ[i] ? 30 : 8);
      if (PZ[i] > 0.005) {
        o.pitch = Math.min(o.pitch, -PZ[i]);
        o.y = Math.max(o.y, FOOT + tipY(PZ[i]));
      }
      // No fim do apoio o calcanhar sobe e o pé gira na ponta (é a ponta que fica
      // parada); de costas ele pousa de ponta e o calcanhar desce. A ponta está à
      // frente do pé (não na direção do movimento): o tornozelo anda pv ao longo dele.
      const pp = Math.min(0, o.pitch), pv = TOE * (1 - Math.cos(pp)) - 0.045 * Math.sin(pp);
      if (!lk.on) {
        // Trava onde o pé está agora: a passada mais a diferença que ainda resta
        // (saída de drible, handFeetToLoco: o pé pousa onde o drible o deixou).
        const w0 = lk.w > 0 ? lk.w * lk.w * (3 - 2 * lk.w) : 0;
        const bf = o.f + lk.df * w0, bs = o.s + lk.ds * w0;
        lk.on = true;
        const AW = v.ankW;
        if (w0 > 0) { lk.x = rx + bf * cy - bs * sy - pv * cy; lk.z = rz + bf * sy + bs * cy - pv * sy; }
        // Pé que vem do toque ou desviado da bola (contact.js): pisa onde está.
        else if (AW && v.ankInit && ((v.tq && v.tq[i].m) || (v.kk && v.kk.on && v.kickOn) ? 0.45 : v.ballOut && v.ballOut[i] > 0 ? 0.12 : 0) > Math.hypot(AW[i].x - FW[i].x, AW[i].z - FW[i].z)) { lk.x = AW[i].x - pv * cy; lk.z = AW[i].z - pv * sy; }
        else { lk.x = FW[i].x - pv * cy; lk.z = FW[i].z - pv * sy; }
      }
      else if (dYaw) {
        // O corpo girou com o pé no chão: o pé gira em cima da planta (ela fica
        // onde está e o calcanhar faz o arco), como no pivô de verdade.
        const c0 = Math.cos(yaw - dYaw), s0 = Math.sin(yaw - dYaw);
        lk.x += PIV * (c0 - cy); lk.z += PIV * (s0 - sy);
      }
      // Toque na bola com o pé que estava no chão (contact.js o leva até ela): a
      // trava acompanha o pé, que fica onde tocou em vez de voltar raspando o
      // gramado; longe da passada, o passo de reposicionamento o traz pelo ar.
      const RW = v.reachW, AW = v.ankW;
      // (No chute também: os pés são do gesto, e no fim a corrida segue de onde eles estão.)
      if (RW && AW && (RW[i] > 0.2 || (v.kk && v.kk.on && v.kickOn))) { lk.x = AW[i].x - pv * cy; lk.z = AW[i].z - pv * sy; }
      // Parando: o pé no chão é o plantado (o do drible que acabou, o da última
      // pisada); a trava velha da passada, longe dele, o arrastava na mistura.
      else if (v.standing && v.stepI !== i) { lk.x = v.plant[i].x - pv * cy; lk.z = v.plant[i].z - pv * sy; }
      lk.w = 1;
      const q = toBody(lk.x, lk.z, P[i]);
      lk.df = q.f + pv - o.f; lk.ds = q.s - o.s;
      // Longe demais da passada (a simulação parou, freou de uma vez ou girou o
      // corpo mais do que o quadril acompanha): em vez de arrastar o pé, ele sai
      // do chão e dá um passo curto até a passada (o outro sustenta o corpo).
      // Reposicionado pela simulação (metros): solta.
      const far = Math.hypot(lk.df, lk.ds);
      if (far > 1.2) { lk.on = false; lk.w = 0; }
      else if (far > REPO_D) {
        lk.on = false; lk.air = 1e-4; lk.airH = Math.min(0.1, 0.05 + 0.12 * far);
      }
    } else {
      // Parado, os pés são os plantados (abaixo). No balanço, a diferença para a
      // passada se desfaz aos poucos, no ar (presa ao corpo, não ao chão).
      lk.on = false;
      lk.w = wg <= 0.02 ? 0 : Math.max(0, lk.w - dt / 0.16);
    }
    if (lk.w > 0) {
      const w = lk.w * lk.w * (3 - 2 * lk.w);
      o.f += lk.df * w; o.s += lk.ds * w;
    }
  }

  // Pé final: mistura do pé plantado com o da passada.
  // (Parado, no chão o pé é o plantado — onde a corrida ou o drible o deixou —
  // e a passada que ainda some só mexe na altura: misturar a posição dela
  // arrastava o pé pelo gramado; ir a outro lugar é o passinho de ajuste. Ao
  // voltar a andar, a posição da passada entra de novo a partir do plantado.)
  v.wh = v.standing ? 0 : (v.wh ?? 1) + (1 - (v.wh ?? 1)) * k(9);
  const wh = v.wh;
  const F = v.feet;
  for (let i = 0; i < 2; i++) {
    toBody(v.plant[i].x, v.plant[i].z, P[i]);
    const st = v.stepI === i ? stepY : 0, fr = free === i ? freeW : 0;
    // Perna sem peso: o calcanhar sobe e o pé gira na ponta (a ponta fica onde está).
    const sp0 = -0.25 * fr, sw = st > 0 ? 0.3 : 1 - 0.7 * fr;
    const sy0 = FOOT + st + tipY(-sp0);
    P[i].f += TOE * (1 - Math.cos(sp0)) - 0.045 * Math.sin(sp0);
    // (Pé de apoio travado andando: a trava já é onde ele está, vale inteira.)
    const whi = !v.standing && G[i].st && LK[i].on ? 1 : wh;
    F[i].f = lerp(P[i].f, G[i].f, whi); F[i].s = lerp(P[i].s, G[i].s, whi);
    F[i].y = lerp(sy0, G[i].y, wg); F[i].pitch = lerp(sp0, G[i].pitch, wg);
    // Saindo do parado (ou parando) com o pé no balanço: ele vai do ponto
    // plantado até a passada pelo ar, não arrastando no gramado.
    // (Também no passo de reposicionamento, em que a passada conta como apoio.)
    if ((!G[i].st || !LK[i].on) && wh > 0.01 && wh < 0.99) {
      const gap = Math.hypot(P[i].f - G[i].f, P[i].s - G[i].s);
      F[i].y = Math.max(F[i].y, FOOT + Math.min(0.09, 0.4 * gap) * Math.sin(Math.PI * wh));
    }
    F[i].mix = G[i].mix * wg; F[i].wc = lerp(sw, G[i].wc, wg);
  }
  // Em movimento, os pés plantados acompanham o pé final: ao parar, eles ficam onde estavam.
  if (!v.standing) {
    for (let i = 0; i < 2; i++) { v.plant[i].x = rx + F[i].f * cy - F[i].s * sy; v.plant[i].z = rz + F[i].f * sy + F[i].s * cy; }
  }
  // Pé no balanço que anda rente ao chão (giro com o corpo quase parado: a
  // passada mal avança e o pé seria arrastado em volta do corpo): ele sobe, como
  // um passo de verdade, na medida do quanto anda.
  const DL = v.dragLift || (v.dragLift = [0, 0]);
  for (let i = 0; i < 2; i++) {
    const w = FW[i] || (FW[i] = { x: 0, z: 0, ok: false });
    const x = rx + F[i].f * cy - F[i].s * sy, z = rz + F[i].f * sy + F[i].s * cy;
    let want = 0;
    if (w.ok && dt > 0 && !G[i].st && wg > 0.5) {
      const fs = Math.hypot(x - w.x, z - w.z) / dt;
      want = clamp(0.014 * fs, 0, 0.07) * smooth(0.12, 0.02, F[i].y - FOOT);
    }
    // (No apoio desce logo: o pé tem de pisar.)
    DL[i] += (want - DL[i]) * k(want > DL[i] ? 30 : G[i].st ? 40 : 10);
    F[i].y += DL[i];
    w.x = x; w.z = z; w.ok = true;
  }

  // Joelho no chão (queda com levantada, tropeço: o gesto baixa o quadril até o
  // joelho encostar): o pé dessa perna não fica plantado de sola, que com a
  // canela deitada a ponta entrava no gramado; ele sobe e apoia na ponta, com os
  // dedos dobrados. (Altura do joelho: quadro anterior.)
  const KN = v.kneel || (v.kneel = [0, 0]);
  for (let i = 0; i < 2; i++) {
    const ky = (i ? v.legR : v.legL).knee.matrixWorld.elements[13];
    const want = v.ankInit && !v.airborne && !(p.kickT > 0) ? smooth(0.34, 0.18, ky) : 0;
    KN[i] += (want - KN[i]) * k(want > KN[i] ? 22 : 6);
    if (KN[i] > 0.01) {
      const w = KN[i];
      F[i].y = lerp(F[i].y, Math.max(F[i].y, FOOT + 0.14), w); F[i].pitch = lerp(F[i].pitch, KNEEL_AN, w);
      F[i].mix *= 1 - w; F[i].f -= 0.06 * w;
    }
  }

  // ---- quadril ----
  const msL = FS + Math.PI * duty; // meio do apoio da perna esquerda
  const gShift = -(0.025 * (1 - run) + 0.008 * run) * Math.cos(lp - msL);
  t.shift = lerp(v.idleShift, gShift, wg);
  t.roll = -t.shift * 1.6; // o quadril cai do lado da perna sem peso
  // Curva: o corpo inteiro deita para dentro, como pede a física (tangente do
  // ângulo = velocidade × giro / g), com moderação e o jeito de cada um. Os pés
  // ficam onde estão (a perna de fora estica, a de dentro dobra).
  const yawRate = dt > 0 && v.lastYaw !== undefined ? angleDiff(v.lastYaw, yaw) / dt : 0;
  v.lastYaw = yaw;
  const curve = clamp(Math.atan(s * clamp(yawRate, -6, 6) / 9.8) * 0.5 * (st.lean2 || 1), -0.36, 0.36) * wg * (1 - back);
  v.curveL = (v.curveL || 0) + (curve - (v.curveL || 0)) * k(9);
  t.roll += v.curveL;
  const lowH = v.lowH;
  const Hs = (gk ? 0.83 : 0.9) - lowH - st.crouch;
  // Correndo, o quadril é mais baixo no meio do apoio e sobe na fase aérea.
  // De costas o corpo fica alto (agachar de costas parecia um sapo); a base
  // baixa conta menos quando ele recua.
  const Hg = lerp(0.9, 0.866, run) - lerp(0.03, 0.015, rs) * spr - 0.05 * brake - 0.05 * go - 0.04 * lat - 0.02 * back
    - (lowH + 0.01 * lowW) * (1 - 0.5 * back) - st.crouch
    - lerp(0.022, 0.013, rs) * run * st.bounce * (1 - 0.6 * back) * Math.cos(2 * (lp - msL));
  let H = lerp(Hs, Hg, wg);

  // ---- tronco (antes das pernas: a inclinação entra na cinemática) ----
  // De costas o tronco fica levemente à frente (o peso na ponta dos pés, pronto
  // para mudar de direção), sem curvar.
  t.lean = -(0.03 + 0.07 * run * (1 - 0.7 * back) + 0.16 * spr) * wg - 0.32 * go + 0.26 * brake - 0.05 * back * wg
    + st.lean * (0.4 + 0.6 * wg)
    + Math.sin(v.clock * 1.7) * 0.012 * (1 - wg); // respiração parado
  const tilt = t.lean * 0.4;

  // O pé de apoio não atravessa o chão nem fica no ar: o quadril desce até ele alcançar
  // e volta aos poucos (solto de uma vez, dava um tranco nos joelhos).
  const H0 = H;
  for (let i = 0; i < 2; i++) {
    const sg = i ? 1 : -1;
    const out = sg * (F[i].s - (sg * 0.1 + t.shift));
    const c = Math.sqrt(Math.max(0, LMAX * LMAX - F[i].f * F[i].f - out * out)) + F[i].y;
    if (c < H) H -= (H - c) * F[i].wc;
  }
  v.hipDip = Math.max(H0 - H, (v.hipDip || 0) * (1 - k(14)));
  H = v.locoH = H0 - v.hipDip;
  for (let i = 0; i < 2; i++) {
    const sg = i ? 1 : -1, K = i ? 'R' : 'L';
    legIK(IKO, F[i].f, sg * (F[i].s - (sg * 0.1 + t.shift)), F[i].y, H, tilt, t.roll, i === 1, true);
    t['th' + K] = IKO.th; t['kn' + K] = IKO.kn; t['hx' + K] = IKO.hx;
    // Ponta do pé levemente para fora, como em pé de gente (cada um a sua); parado,
    // mais o quanto o corpo girou sobre o pé plantado (o pé fica, a perna gira).
    const yo = angleDiff(yaw, v.plantYaw[i]) * (1 - wg);
    t['hy' + K] = st.toeOut + (i ? yo : -yo);
    t['an' + K] = F[i].pitch; t['am' + K] = F[i].mix;
  }
  // Pés para o referencial da raiz (o da simulação), que é o que os gestos e
  // contact.js usam; o quadril fica girado do atraso (yawP, abaixo).
  if (lag) {
    const cl = Math.cos(lag), sl2 = Math.sin(lag);
    for (let i = 0; i < 2; i++) { const f = F[i].f, s2 = F[i].s; F[i].f = f * cl - s2 * sl2; F[i].s = f * sl2 + s2 * cl; }
  }
  v.lagP = -lag;

  // ---- braços ----
  // Opostos às pernas e um pouco atrasados. Andando, soltos e quase esticados;
  // trotando, cotovelo a uns 70°; no pique, a 90° e com amplitude grande.
  // De costas o balanço é curto e os braços ficam à frente, prontos.
  // Soltos: a forma deles muda mais devagar que a velocidade (na freada ainda
  // vêm dobrados e só depois caem).
  const aph = lp - 0.3, AR = v.armRun || (v.armRun = { r: run * wg, s: spr, g: go, l: lat, b: brake }), ka = k(8);
  AR.r += (run * wg - AR.r) * ka; AR.s += (spr - AR.s) * ka; AR.g += (go - AR.g) * ka; AR.l += (lat * wg - AR.l) * ka; AR.b += (brake - AR.b) * k(12);
  const swing = ((0.3 + 0.3 * run + 0.42 * AR.s) * (1 - 0.65 * AR.l) * (1 - 0.5 * back) + 0.4 * AR.g) * wg * st.swing;
  const bias = (0.04 + 0.12 * AR.s) * wg + 0.3 * AR.b + st.carry + 0.12 * back * wg;
  t.shL = bias - swing * Math.sin(aph); t.shR = bias + swing * Math.sin(aph);
  const elB = lerp(0.2, 1.15, AR.r) + 0.3 * AR.s + 0.25 * AR.g + st.elbow * (0.4 + 0.6 * AR.r);
  // Fecha com o braço à frente e abre atrás, sem canto; até ~100° (fechado demais
  // esmagava o braço junto da manga).
  const cot = (sh) => { const e = elB + (0.2 + 0.35 * AR.r) * 0.5 * (sh + Math.sqrt(sh * sh + 0.06)), d = 1.75 - e; return 1.75 - 0.5 * (d + Math.sqrt(d * d + 0.03)); };
  t.elL = cot(t.shL); t.elR = cot(t.shR);
  t.abd = 0.1 + 0.05 * AR.r + 0.32 * AR.l + 0.15 * AR.b + st.abd - (st.armIn || 0) * AR.r;
  // Na curva o braço de dentro desce colado e o de fora abre (equilíbrio).
  t.abA = 0.6 * v.curveL;
  // Parado, os ombros respiram junto com o tronco.
  const br = Math.sin(v.clock * 1.7) * 0.025 * (1 - wg);
  t.shL += br; t.shR += br;

  // Quadril e ombros giram em sentidos contrários a cada passo; a coluna
  // compensa a queda do quadril; a cabeça fica estável apesar da inclinação.
  t.twist = (0.1 + 0.08 * run) * wg * (1 - lat) * (1 - 0.5 * back) * Math.sin(lp) * st.twist;
  // A coluna compensa a queda do quadril (não a curva: nela o corpo deita inteiro);
  // cada um balança os ombros do seu jeito a cada passo.
  t.sway = -(t.roll - v.curveL) * 0.7 - v.curveL * 0.15
    + 0.03 * run * wg * (1 - lat) * (st.sway || 1) * Math.sin(lp - msL);
  t.nod = -t.lean * 0.85 - st.headF * 0.5 + (st.chin || 0) * spr;
  t.head = 0; t.drop = 0; t.fwdS = 0;
  t.yawP = -lag; // quadril atrasado em relação ao rumo da simulação (acima)
  return { run, spr, wg, go, brake, lat, back };
}

// Desvio lateral (m, com sinal) para a chuteira do pé de lado sg (tornozelo em
// f, s, y no referencial do corpo; a chuteira vai de 6 cm atrás a 20 cm à frente
// dele, ±5,5 cm de lado, ±4,5 cm de altura) passar rente à bola (centro bf, bs,
// by). Vai para o lado do próprio pé; com a bola já do lado de fora, para dentro.
const BALL_R = 0.125;
// Quanto o passo encurta (m) para a chuteira, vinda de trás, não entrar na bola à frente dela.
function ballShort(f, s, y, bf, bs, by) {
  if (bf < f + 0.05) return 0;
  const dy = Math.max(0, y - 0.045 - by, by - y - 0.045), ds = Math.max(0, Math.abs(s - bs) - 0.055);
  const r2 = BALL_R * BALL_R - dy * dy - ds * ds;
  return r2 > 0 ? Math.max(0, f + 0.2 + Math.sqrt(r2) - bf) : 0;
}
function ballClear(f, s, y, sg, bf, bs, by) {
  const dx = Math.max(0, f - 0.06 - bf, bf - f - 0.2), dy = Math.max(0, y - 0.045 - by, by - y - 0.045);
  const r2 = BALL_R * BALL_R - dx * dx - dy * dy;
  if (r2 <= 0) return 0;
  const cl = Math.sqrt(r2) + 0.055, rel = sg * (s - bs);
  if (rel >= cl) return 0;
  return rel > -0.03 ? sg * Math.min(0.15, cl - rel) : -sg * Math.min(0.15, Math.max(0, cl + rel));
}

// Altura a mais do tornozelo com o pé apoiado só na ponta, inclinado de p (rad).
const tipY = (p) => TOE * Math.sin(p) - 0.045 * (1 - Math.cos(p));
const OFF1 = smooth(0.62, 1.12, 1); // (a ponta termina de empurrar já saindo do chão)
const KNEEL_AN = -0.65; // pé da perna ajoelhada: ponta para baixo, apoiada no gramado
const REPO_T = 0.17;  // duração do passo de reposicionamento (s)
const REPO_D = 0.3;   // distância da trava à passada que dispara o passo (m)
const PIV = 0.12;     // do tornozelo à planta do pé (pivô do giro com o pé no chão)

// Depois da altura final do quadril (contact.js): as pernas que nenhum gesto
// está mexendo são resolvidas de novo, com a pose final inteira (inclinação,
// giro e deitada do quadril, deslocamentos, altura), até onde a locomoção pôs os
// pés. Os ângulos da locomoção foram calculados para a pose dela; os gestos por
// cima (tronco à frente, base mais baixa, quadril deitado na curva) mudavam onde
// o pé de apoio caía e ele patinava. Pernas que um gesto move (chute, drible,
// bote, toque na bola, goleiro no ar) ficam como estão.
export function stanceFix(v, K) {
  legsStance(v, K);
  // Pés que um gesto quer num ponto do gramado (v.footAt: x, z e y do mundo, peso w):
  // resolvidos na pose final, sem o atraso das misturas.
  for (let i = 0; i < 2; i++) if (K && v.footAt[i].w > 0.01) plantWorld(v, K, i, v.footAt[i]);
}
function plantWorld(v, K, i, T) {
  const p = v.p, yw = lerpAngle(p.pFacing, p.facing, v.alpha ?? 1) + (v.spinYaw || 0), c = Math.cos(yw), s = Math.sin(yw);
  const rx = v.root.position.x, rz = v.root.position.z, dx = T.x - rx, dz = T.z - rz, f = dx * c + dz * s, o = c * dz - s * dx;
  const hipY = v.body.position.y, th = K.th[i], kn = K.kn[i], hx = K.hx[i];
  let tf = f, ts = o, ty = T.y;
  for (let it = 0; it < 3; it++) {
    K.plantIK(i, tf, ts, ty, hipY, true);
    K.th[i] = IKO.th; K.kn[i] = IKO.kn; K.hx[i] = IKO.hx;
    const A = K.ankleAt(i, ANK_T), ef = f - A.f, es = o - A.s, ey = T.y - (hipY + A.y), err = Math.abs(ef) + Math.abs(es) + Math.abs(ey);
    if (err < 0.002 || err > 0.15) break; // (fora do alcance: a perna estica na direção do ponto)
    tf += ef; ts += es; ty += ey;
  }
  K.th[i] = th + (K.th[i] - th) * T.w; K.kn[i] = kn + (K.kn[i] - kn) * T.w; K.hx[i] = hx + (K.hx[i] - hx) * T.w;
  if (v.ankW) { const A = K.ankleAt(i, ANK_T), w = v.ankW[i]; w.x = rx + A.f * c - A.s * s; w.z = rz + A.f * s + A.s * c; w.y = hipY + A.y; }
}
function legsStance(v, K) {
  const p = v.p, t = v.target, d = v.d;
  if (!K || !d || !(t.fly < 0) || v.airborne) return;
  // Perna ajoelhada (acima, na locomoção): o pé apoia na ponta, inclinado, em
  // vez de seguir a canela deitada (o gesto pede o pé junto da canela).
  const KN = v.kneel;
  if (KN && K.c && (KN[0] > 0.01 || KN[1] > 0.01)) {
    for (let i = 0; i < 2; i++) {
      if (KN[i] <= 0.01) continue;
      const A = i ? 'anR' : 'anL', M = i ? 'amR' : 'amL';
      K.c[A] += (KNEEL_AN - K.c[A]) * KN[i]; K.c[M] *= 1 - KN[i];
    }
  }
  if (chutando(v) || v.throwing) return;
  const a = p.action;
  if (a === 'slide' || a === 'dive' || p.downT > 0) return;
  const hipY = v.body.position.y, rw = v.reachW || [0, 0];
  // Drible ainda no comando: só a base mínima, na saída (abaixo). (Os de base,
  // modo 'sobre', correm por cima da passada: o pé de apoio é o dela e fica no chão.)
  // (Na entrada ele já parte da perna desenhada: a base mínima ali jogava o pé na bola.)
  const skW = v.sk && v.sk.on && v.sk.cheio ? (v.sk.wOut > 0 ? 1 - v.sk.wOut : 1) : 0;
  if (skW <= 0) legsFix(v, K, p, d, hipY, rw);
  baseMin(v, K, hipY, rw, 1 - smooth(0.1, 0.3, skW));
  swingSmooth(v, K, rw, skW);
  // Tornozelos no mundo (contact.js já os guardou com as pernas de antes): o próximo gesto parte daqui.
  const aw = v.ankW;
  if (aw) {
    const yw = lerpAngle(p.pFacing, p.facing, v.alpha ?? 1) + (v.spinYaw || 0), c = Math.cos(yw), s = Math.sin(yw);
    for (let i = 0; i < 2; i++) {
      const A = K.ankleAt(i, ANK_T);
      aw[i].x = v.root.position.x + A.f * c - A.s * s; aw[i].z = v.root.position.z + A.f * s + A.s * c; aw[i].y = hipY + A.y;
    }
  }
}

// Perna no balanço (pé fora do chão, sem gesto nem bola): os ângulos passam por
// uma mola criticamente amortecida (~30 ms). A trajetória do pé tem quinas (a
// saída do apoio, a perna esticando no fim do empurrão) que viravam picos de um
// quadro no joelho; no ar o ponto exato do pé não importa. O peso some quando o
// pé pisa (wc), então o pé de apoio continua exatamente onde a trava o pôs.
const SW_W = 60;
function swingSmooth(v, K, rw, skW) {
  const S = v.swS || (v.swS = { t: -1, q: [[0, 0, 0], [0, 0, 0]], qd: [[0, 0, 0], [0, 0, 0]], r: [[0, 0, 0], [0, 0, 0]] });
  const dt = v.clock - S.t, fresh = !(dt > 0 && dt < 0.05);
  S.t = v.clock;
  // Só com a locomoção no comando das pernas (o apoio dela, wc, é o que vale):
  // drible, chute ou ação em curso, sai em ~70 ms (cortar de uma vez era um
  // salto do atraso da mola no primeiro quadro do gesto); depois, volta aos poucos.
  const own = !(v.sk && v.sk.on) && !chutando(v) && v.p.action === 'none' && !v.drib && !(v.p.feintT > 0) && skW <= 0;
  // Saída de um drible: a mola estava na perna do gesto e a leva até a passada, macia no
  // começo (de uma vez, a coxa dava um estalo de até 90 graus).
  const sai = S.dr && own && !fresh;
  S.dr = !!(v.sk && v.sk.on);
  if (sai) S.mole = 1;
  S.mole = Math.max(0, (S.mole || 0) - dt / 0.16);
  // (Drible de corpo inteiro: ele parte da perna como estava desenhada, com mola própria;
  // esta, que vinha escondida pelo toque da condução, jogava o pé na bola.)
  S.w = fresh || (v.sk && v.sk.on && v.sk.cheio) ? 0 : sai ? 1 : own ? Math.min(1, (S.w || 0) + dt / 0.25) : Math.max(0, (S.w || 0) - dt / 0.07);
  const d = v.d, n = fresh ? 0 : Math.ceil(dt * 240), h = n ? dt / n : 0, W = SW_W - 36 * S.mole, w2 = W * W, z2 = 2 * W;
  for (let i = 0; i < 2; i++) {
    const q = S.q[i], qd = S.qd[i], r0 = K.th[i], r1 = K.kn[i], r2 = K.hx[i], R = S.r[i];
    // No chão a mola anda junto com a perna, sem atraso: ao soltar, o pé parte de onde
    // está e com a velocidade que tem (atrasada 33 ms, ela puxava o pé pelo gramado).
    const chao = v.feet[i].wc > 0.9 || (S.dr && S.w <= 0); // (no drible a mola só copia a perna, para sair dela)
    if (fresh || chao) { q[0] = r0; q[1] = r1; q[2] = r2; for (let j = 0; j < 3; j++) qd[j] = fresh ? 0 : clamp((q[j] - R[j]) / dt, -25, 25); }
    R[0] = r0; R[1] = r1; R[2] = r2;
    if (fresh || chao) continue;
    for (let j = 0; j < 3; j++) {
      const r = j === 0 ? r0 : j === 1 ? r1 : r2;
      for (let s = 0; s < n; s++) { qd[j] += (w2 * (r - q[j]) - z2 * qd[j]) * h; q[j] += qd[j] * h; }
    }
    const S2 = i ? 'R' : 'L', g = Math.abs(d['th' + S2]) + Math.abs(d['kn' + S2]) + Math.abs(d['hx' + S2]);
    // (Saindo para um drible: o pé que o plano já pôs no chão ou na bola fica com ele.)
    const fo = v.sk && v.sk.on && v.sk.foot ? v.sk.foot[i] : null;
    // (No passo de reposicionamento também não: o atraso da mola o fazia raspar o gramado.)
    const blk = v.footLock && v.footLock[i].air > 0 && !(S.mole > 0) ? 1 : fo ? Math.max(fo.planted ? 1 : 0, fo.touch ? clamp(fo.wT ?? 1, 0, 1) : 0) : 0;
    const ws = S.w * (1 - blk) * (1 - clamp(v.feet[i].wc, 0, 1)) * (1 - clamp(rw[i], 0, 1)) * (S.mole > 0 ? 1 : 1 - smooth(0.45, 0.9, g));
    if (ws > 0.001) { K.th[i] = r0 + (q[0] - r0) * ws; K.kn[i] = r1 + (q[1] - r1) * ws; K.hx[i] = r2 + (q[2] - r2) * ws; }
  }
}

// Base mínima entre os pés: o pé do balanço não passa por dentro do de apoio
// (saída de drible com a perna ainda cruzada pelo gesto, giro). Fica a BASE_MIN
// para o lado dele; entra na medida do que falta (sem salto de junta).
const BASE_MIN = 0.11;
const ANK_U = { f: 0, s: 0, y: 0 };
function baseMin(v, K, hipY, rw, wt) {
  const F = v.feet;
  if (wt <= 0.01 || Math.abs(F[0].wc - F[1].wc) < 0.2) return; // os dois no chão: plantados
  const sw = F[0].wc < F[1].wc ? 0 : 1;
  if (rw[sw] > 0.2) return;
  const A0 = K.ankleAt(0, ANK_T), A1 = K.ankleAt(1, ANK_U);
  const need = Math.min(0.12, BASE_MIN - (A1.s - A0.s));
  if (need <= 0 || Math.abs(A1.f - A0.f) > 0.35) return;
  const A = sw ? A1 : A0, th0 = K.th[sw], kn0 = K.kn[sw], hx0 = K.hx[sw];
  K.plantIK(sw, A.f, A.s + (sw ? need : -need), Math.max(hipY + A.y, FOOT), hipY);
  const w = wt * (1 - clamp(F[sw].wc, 0, 1));
  K.th[sw] = th0 + (IKO.th - th0) * w; K.kn[sw] = kn0 + (IKO.kn - kn0) * w; K.hx[sw] = hx0 + (IKO.hx - hx0) * w;
}

function legsFix(v, K, p, d, hipY, rw) {
  for (let i = 0; i < 2; i++) {
    const F = v.feet[i], S = i ? 'R' : 'L';
    // Diferença que os gestos puseram nesta perna (suavizada em layers.js). Pose
    // de perna inteira (chute, queda, bote) fica como está; um ajuste pequeno
    // (joelho mais dobrado na virada com a bola) continua valendo por cima no
    // balanço, e no apoio quem baixa o corpo é o quadril (o pé fica no chão).
    const dth = d['th' + S], dkn = d['kn' + S], dhx = d['hx' + S];
    const g = Math.abs(dth) + Math.abs(dkn) + Math.abs(dhx);
    const w = (1 - smooth(0.45, 0.9, g)) * (1 - clamp(rw[i], 0, 1));
    if (w <= 0.01) continue;
    const ko = 1 - clamp(F.wc, 0, 1);
    // A cinemática inversa não conta o giro da perna (hy: ponta para fora, pé
    // parado com o corpo girando): com o joelho dobrado ele leva o tornozelo para
    // o lado. Mira, confere com a direta e corrige o alvo pela diferença.
    // (Parte da correção do quadro anterior: quase sempre basta uma volta.)
    const th0 = K.th[i], kn0 = K.kn[i], hx0 = K.hx[i];
    const C = (v.fixC || (v.fixC = [{ f: 0, s: 0, y: 0 }, { f: 0, s: 0, y: 0 }]))[i];
    let tf = F.f + C.f, ts = F.s + C.s, ty = F.y + C.y, err = 0;
    for (let it = 0; it < 3; it++) {
      K.plantIK(i, tf, ts, ty, hipY, true);
      K.th[i] = IKO.th; K.kn[i] = IKO.kn; K.hx[i] = IKO.hx;
      const A = K.ankleAt(i, ANK_T), ef = F.f - A.f, es = F.s - A.s, ey = F.y - (hipY + A.y);
      err = Math.abs(ef) + Math.abs(es) + Math.abs(ey);
      if (err < 0.002) break;
      tf += ef; ts += es; ty += ey;
    }
    // Pé fora do alcance (perna esticada no fim do apoio, ponta empurrando): a
    // correção não converge e só empurraria o alvo para mais longe; guardada,
    // ela deixava a perna esticada um quadro a mais e o joelho estalava depois.
    if (err < 0.01) { C.f = clamp(tf - F.f, -0.2, 0.2); C.s = clamp(ts - F.s, -0.2, 0.2); C.y = clamp(ty - F.y, -0.2, 0.2); }
    else {
      C.f *= 0.5; C.s *= 0.5; C.y *= 0.5;
      K.plantIK(i, F.f + C.f, F.s + C.s, F.y + C.y, hipY, true);
      K.th[i] = IKO.th; K.kn[i] = IKO.kn; K.hx[i] = IKO.hx;
    }
    K.th[i] += dth * ko; K.kn[i] += dkn * ko; K.hx[i] += dhx * ko;
    const kc = smooth(0.15, 0.45, ko) * smooth(0.005, 0.03, g);
    if (kc > 0) {
      // No balanço o ajuste do gesto não baixa o pé abaixo da altura da passada
      // (com o quadril mais baixo do gesto, a ponta raspava o gramado).
      const A = K.ankleAt(i, ANK_T), lo = F.y - (hipY + A.y);
      if (lo > 0) {
        const th1 = K.th[i], kn1 = K.kn[i], hx1 = K.hx[i], af = A.f, as = A.s;
        let ty2 = F.y;
        for (let it = 0; it < 2; it++) {
          K.plantIK(i, af, as, ty2, hipY);
          K.th[i] = IKO.th; K.kn[i] = IKO.kn; K.hx[i] = IKO.hx;
          ty2 += F.y - (hipY + K.ankleAt(i, ANK_T).y);
        }
        const kk = kc * smooth(0, 0.02, lo);
        K.th[i] = th1 + (K.th[i] - th1) * kk; K.kn[i] = kn1 + (K.kn[i] - kn1) * kk; K.hx[i] = hx1 + (K.hx[i] - hx1) * kk;
      }
    }
    K.th[i] = th0 + (K.th[i] - th0) * w; K.kn[i] = kn0 + (K.kn[i] - kn0) * w; K.hx[i] = hx0 + (K.hx[i] - hx0) * w;
  }
}
const ANK_T = { f: 0, s: 0, y: 0 };

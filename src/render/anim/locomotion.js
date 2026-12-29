// Locomoção: andar, trotar, correr, parar, arrancar, passo lateral, de costas e
// a espera parada. Preenche a pose alvo inteira (v.target); os gestos entram por cima.
//
// Os pés mandam: passos.js diz onde cada um pisa e por onde passa no ar, e a perna é
// resolvida por cinemática inversa. É isso que faz o pé "plantar" sem patinar e o
// quadril subir e descer como numa passada de verdade. Aqui fica o resto: o ritmo (com
// a bola a fase é a da simulação, p.stride, a mesma que decide o toque), quando ele está
// parado, a altura do quadril e os ângulos das pernas.
import { SIM_DT } from '../../config.js';
import { falta } from '../../sim/motion.js';
import { angleDiff, clamp, lerpAngle, passoDe } from '../../sim/util.js';
import { ALTO, FOOT, FS, IKO, PERNA, RETA, SHIN, TAU, THIGH, TOE, chutando, inclina, legIK, lerp, smooth } from './rig.js';
import { ballClear, ballShort, gestoPisa, passinho, passos, pesDaqui, pisouEm, pousaChute, serve, tipY } from './passos.js';
import { bodyLean, mola, upperPose } from './upper.js';

const JOELHO = 21;          // o mais rápido que o joelho dobra quando o pé sai do chão (rad/s)
const PESO_P = 0.078;       // parado, quanto o quadril vai para cima da perna do peso (m)
const RENTE = 0.1, PASSA = 0.35; // um pé passa pelo outro a esta distância para o lado ou, cruzado, à frente ou atrás dele (m)

// Quem corre virado para outro lado (de olho na bola, marcando) leva o quadril para o rumo da
// corrida e torce o tronco; recuando na diagonal, alinha o quadril com o recuo; e, virando do
// recuo para a corrida, o quadril vai na frente. Quanto ele abre (rad, para a direita), a partir
// do rumo do corpo. Passo lateral lento continua de lado.
function abertura(p, yaw) {
  const s = p.speed;
  if (s < 0.8) return 0;
  const r = angleDiff(yaw, Math.atan2(p.vz, p.vx)), a = Math.abs(r), vira = p.w * r > 0 ? smooth(1, 3, Math.abs(p.w)) : 0;
  const w = lerp(smooth(0.8, 1.8, s), smooth(2, 3.1, s), smooth(0.9, 1.4, Math.min(a, Math.PI - a)));
  const m = lerp(0.8, 1.05, smooth(3.4, 4.7, s)), corre = clamp(lerp(0.72, 0.9, smooth(3.4, 4.7, s)) * r, -m, m), recua = -Math.sign(r) * 0.6 * (Math.PI - a) * smooth(2.2, 2.6, a);
  return lerp(recua, corre, Math.max(vira, 1 - smooth(1.9, 2.2, a))) * w;
}

export function locomotion(v, dt, alpha, ph, hasBall) {
  const p = v.p, t = v.target, st = v.style;
  const k = (r) => 1 - Math.exp(-r * dt);
  const gk = p.role === 'GK';
  v.dtQ = dt; // (tempo deste quadro: kick.js começa o gesto por ele)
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
  // Rumo visual do quadril: segue o da simulação com um pequeno atraso (os ombros e o
  // olhar viram antes). A passada inteira é feita nesse referencial; os pés saem no da
  // raiz (v.feet).
  const busy = chutando(v) || p.action !== 'none' || !!(v.sk && v.sk.on) || p.feintT > 0 || p.downT > 0;
  if (v.hipYaw === undefined || Math.hypot(rx - (v.hipX ?? rx), rz - (v.hipZ ?? rz)) > 3) v.hipYaw = yawS;
  v.hipX = rx; v.hipZ = rz;
  v.lagMax = (v.lagMax ?? 0.6) + ((busy ? 0.05 : 0.6) - (v.lagMax ?? 0.6)) * k(8);
  const ab = v.abre || (v.abre = { x: 0, v: 0 }), atraso = clamp(angleDiff(yawS, v.hipYaw - ab.x) * Math.exp(-(busy ? 30 : 15) * dt), -v.lagMax, v.lagMax);
  const lag = atraso + mola(ab, busy || hasBall || gk ? 0 : abertura(p, yawS), 14, 1, dt);
  const yaw0 = v.hipYaw;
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
  const run = smooth(1.9, 3.2, s), spr = smooth(5.1, 7.6, s);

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

  // Aceleração (m/s², para a frente e para a direita do quadril), alisada entre os passos
  // da simulação, e a força que ela pede das pernas (0 a 1).
  v.aF = (v.aF || 0) + (p.ax * cy + p.az * sy - (v.aF || 0)) * k(24);
  v.aS = (v.aS || 0) + (cy * p.az - sy * p.ax - (v.aS || 0)) * k(24);
  const fr0 = smooth(3, 11, Math.hypot(v.aF, v.aS));
  v.forca = (v.forca || 0) + (fr0 - (v.forca || 0)) * k(fr0 > (v.forca || 0) ? 18 : 8);
  // Mudando de velocidade ou de rumo: passos curtos e rápidos, sempre com um pé no chão.
  const md0 = p.busy ? 0 : smooth(1.4, 3.4, falta(p));
  v.muda = (v.muda || 0) + (md0 - (v.muda || 0)) * k(md0 > (v.muda || 0) ? 30 : 9);
  const forca = v.forca, muda = v.muda;

  // Fase própria das pernas: a da simulação, mais rápida no passo lateral e de
  // costas (passos curtos). Com a bola, a mesma dela.
  const dSim = clamp(ph - v.lastPh, 0, 1.5);
  v.lastPh = ph;
  // De costas a passada é própria: curta (0,5–0,7 m) e rápida, com a frequência
  // saindo da velocidade (recuando a 5 m/s são ~7 passos por segundo).
  const cadB = passoDe(p, Math.max(s, 1), hasBall) / (0.42 + 0.06 * clamp(s, 1, 6));
  // Andando de frente sem a bola o passo é o de gente andando (0,75 m a 1,4 m/s), menor que o da simulação.
  const frente = (1 - lat) * (1 - back) * smooth(0.4, 1, s), Lw = (0.36 + 0.28 * s) * st.anda, livreA = hasBall ? 0 : (1 - run) * frente * (1 - muda);
  let cad = 1 + (1.1 * lat * (1 - 0.3 * run) + (cadB - 1) * back) * (1 - muda) + (clamp(passoDe(p, Math.max(s, 0.6), false) / Lw, 0.9, 1.25) - 1) * livreA;
  // Freando, cortando ou arrancando, o passo dura o quanto serve: o pé que está segurando ou
  // empurrando o corpo fica no chão; o que já não ajuda sai logo e o outro pisa.
  if (!hasBall) { const a = serve(v); cad *= 1 - (a > 0 ? 0.45 : 0.7) * a * muda * forca; }
  v.lph += dSim * cad;
  // (Sem a bola volta à da simulação bem devagar: a passada nunca corre nem empaca por isso.)
  v.lph += hasBall ? angleDiff(v.lph, ph) * k(14) : clamp(angleDiff(v.lph, ph) * k(2.5) * (1 - clamp(lat + back + livreA, 0, 1)), -0.1 * dSim, 0.1 * dSim);
  // Depois do chute a passada fica deslocada (kick.js: o pé do chute pousa no
  // passo certo) e volta aos poucos para a fase da simulação.
  if (!(p.kickT > 0) && v.kk) v.kk.holding = false;
  if (!chutando(v)) v.kickPh = (v.kickPh || 0) * (1 - k(hasBall ? 14 : 2.5));
  // Saída de um drible (skill.js): a passada foi posta em fase com o pé que
  // ficou plantado. A diferença para a fase da simulação se desfaz aos poucos.
  if (v.skPh && !(v.sk && v.sk.on && v.sk.w > 0.5)) v.skPh -= Math.sign(v.skPh) * Math.min(Math.abs(v.skPh), (s > 1 ? 5 : 3) * dt);

  // Parado ou em movimento (com folga para não ficar trocando).
  if (v.standing) {
    if (s > 1.0 || (tvs > 1 && v.intent > 0.8)) {
      v.standing = false;
      if (!hasBall && !busy) saiCom(v, tvs > 0.3 ? p.tvx / tvs : cy, tvs > 0.3 ? p.tvz / tvs : sy);
    }
  } else if (s < 0.6 && tvs < 0.5 && !(chuteTem(v) && v.kk.anda)) v.standing = v.parou = true;
  // Chute correndo, ou parado e que virou um passo: quando o pé dele pousa, a passada recomeça ali.
  const kk = chuteTem(v) && (v.kk.run >= 0.15 || v.kk.anda) && !v.standing ? v.kk : null;
  const pousou = !!kk && (kk.landEl !== undefined || kk.el >= kk.tLandK);
  if (pousou && !v.chutePousou) {
    const n = v.lph + (v.kickPh || 0) + (v.skPh || 0), d = hasBall ? 0 : angleDiff(n, FS - kk.i * Math.PI);
    if (!hasBall) { v.lph += d + (v.kickPh || 0); v.kickPh = 0; }
    if (v.lpPrev !== undefined) v.lpPrev += d; // (só mudou a conta, não o ritmo)
    pousaChute(v, n + d);
  }
  v.chutePousou = pousou;
  const lp = v.lph + (v.kickPh || 0) + (v.skPh || 0);
  v.wg += ((v.standing ? 0 : 1) - v.wg) * k(9);
  const wg = v.wg;
  // Velocidade da fase (rad/s): é ela que diz quando cada pé pisa.
  const dLp = dt > 0 && v.lpPrev !== undefined ? clamp((lp - v.lpPrev) / dt, 0, 40) : 0;
  v.lpPrev = lp;
  v.phRate = (v.phRate || 0) + (dLp - (v.phRate || 0)) * k(24);
  const taxa = Math.max(3.5, v.phRate);

  // ---- passada ----
  // Fração do ciclo com o pé no chão. Base baixa e de costas: mais tempo no chão; mudando
  // de velocidade ou de rumo também (é no apoio que se empurra). E nunca mais do que a perna
  // alcança: correndo rápido o contato é curto.
  let duty = 0.61 - 0.25 * run * (1 - 0.75 * muda) - 0.06 * spr * (1 - muda) + st.duty + 0.1 * back * run;
  // (Quanto o corpo anda sobre um pé: conta o que ele ainda roda na ponta.)
  const Lp = lerp(0.9 + 0.02 * spr, 0.78, lat) + 0.08 * back * run;
  if (sr > 0.5) duty = clamp(Math.min(duty, Lp * taxa / (TAU * sr)), 0.2, duty);
  v.dutyS = v.dutyS === undefined ? duty : v.dutyS + (duty - v.dutyS) * k(5 + 10 * muda);
  duty = v.dutyS;
  const rs = run * (1 - back) * (1 - lat) * (1 - 0.7 * muda); // forma de corrida (calcanhar alto atrás, pisada perto do corpo)
  // De costas o pé vai baixo (subir o calcanhar atrás é coisa de corrida de
  // frente), mas sobe o bastante para a ponta não raspar no gramado.
  // De frente o tornozelo sobe atrás do corpo: um pouco andando (é o pé rodando na ponta), até quase a
  // altura do joelho correndo, e dali para cima no pique.
  const lift = (0.142 + 0.128 * run + 0.066 * Math.max(0, s - 3.2)) * st.lift * (1 + 0.5 * (st.heel - 1) * run) * (hasBall ? 0.92 : 1) * (1 - 0.55 * lat) * (1 - 0.6 * back) * (1 - 0.4 * muda) * (1 - 0.25 * lowW)
    + (0.02 * back + 0.035 * lat * (1 - back)) * wg;
  // (De lado os pés já se afastam a cada passo: a base larga ali só baixaria o quadril.)
  // (O goleiro atento desliza de lado sem juntar os pés.)
  const gkA = gk && v.gk ? smooth(0.03, 0.5, v.gk.al * (1 - 0.6 * v.gk.hold)) : 0;
  const gkL = gkA * (v.gk ? 1 - v.gk.hold : 1) * (1 - run * (1 - lat));
  const halfW = lerp(0.085, 0.07, run) + st.width + 0.02 * (1 - lat) * lowW + 0.1 * gkL;
  // Quanto do apoio fica atrás do corpo: ele pisa perto e empurra longe.
  const asym = (0.135 * (1 - run) + 0.1 * run) * frente * (1 - 0.6 * muda) + (0.1 + 0.02 * spr) * rs;

  // ---- parado: onde os pés esperam ----
  v.idleT -= dt;
  if (v.idleT <= 0) {
    // Espera: o peso fica numa perna só, quase reta, com o quadril por cima dela; a outra descansa, mole.
    // De vez em quando troca (cada um no seu tempo e com a perna preferida), ou fica nas duas.
    const r = v.rand();
    v.idleT = 3 + v.rand() * 6;
    v.idleMode = r < 0.15 ? 0 : r < 0.15 + 0.85 * st.apoio ? 1 : 2;
  }
  // Com o jogo perto (v.pronto, offball.js) ele fica nas duas pernas, baixo, passando o peso de uma para a
  // outra. O goleiro, com a bola do outro lado do campo, também espera em pé; perto dele, agachado.
  const pronto = Math.max(v.pronto || 0, gkA);
  const wantShift = v.standing && !low ? (v.idleMode === 1 ? -PESO_P : v.idleMode === 2 ? PESO_P : 0) * (1 - 0.92 * pronto) + 0.024 * pronto * Math.sin(v.clock * 2.7 + p.id * 1.7) : 0;
  const IS = v.idleM || (v.idleM = { x: v.idleShift, v: 0 });
  v.idleShift = mola(IS, wantShift, 3.4, 1, dt);
  const free = v.idleShift < -0.015 ? 1 : v.idleShift > 0.015 ? 0 : -1; // perna sem peso
  const freeW = clamp((Math.abs(v.idleShift) - 0.015) / 0.045, 0, 1);
  const wide = (gk ? lerp(0.13, 0.27, gkA) : p.shield ? 0.2 : low ? 0.17 : lerp(0.125, 0.165, pronto)) + st.width;
  const I = v.idleTmp || (v.idleTmp = [{}, {}]);
  for (let i = 0; i < 2; i++) {
    const sg = i ? 1 : -1, fr = free === i ? freeW : 0;
    I[i].f = sg * v.stagger + 0.07 * fr;
    I[i].s = sg * (wide + 0.02 * fr);
    I[i].o = st.toeOut + 0.1 + 0.2 * fr; // (parado a ponta abre mais, a da perna solta ainda mais)
  }

  // ---- altura do quadril antes das pernas ----
  const msL = FS + Math.PI * duty; // meio do apoio da perna esquerda
  // (Quando a passada muda de fase de uma vez, o sobe e desce e o balanço do quadril alcançam aos poucos.)
  const DS = v.dfase || (v.dfase = { x: 0, v: 0, lp }), pulo = angleDiff(DS.lp + v.phRate * dt, lp);
  if (Math.abs(pulo) > 0.12) DS.x = angleDiff(0, DS.x - pulo);
  DS.lp = lp; mola(DS, 0, 10, 1, dt);
  const ls = lp + DS.x;
  const lowH = v.lowH;
  const Hs = (gk ? lerp(0.9265, 0.81, gkA) : lerp(0.9265 - 0.045 * pronto, 0.9, lowW)) - lowH - st.crouch;
  // Andando, o corpo passa por cima da perna esticada: alto no meio do apoio, baixo com os dois pés no
  // chão. Correndo é o contrário: ele cede no meio do apoio, sobe no empurrão e voa. O quadril desce com a
  // força (freando, cortando, arrancando) e volta. De costas o corpo fica alto (agachar de costas parecia
  // um sapo); a base baixa conta menos quando ele recua.
  const Aw = Math.min(0.03, 0.0235 * (Lw / 0.755) ** 2) * frente * (1 - muda), Ar = (0.0255 - 0.005 * spr) * st.bounce * lerp(0.7, 1, rs) * (1 - 0.6 * back) * (1 - 0.7 * muda);
  const Hc = -0.04 * muda * (1 - run) - lerp(0.06, 0.045, run) * Math.max(forca, 0.5 * muda) - 0.035 * lat * (1 - forca) - 0.015 * back - (lowH + 0.01 * lowW) * (1 - 0.5 * back) * (1 - 0.5 * forca) - 0.06 * gkL - st.crouch;
  const alturaEm = (x) => lerp(0.9275 - 0.025 * lowW - Aw * (1 - Math.cos(x + 0.25)), 0.88 + 0.004 * spr - 0.012 * (1 - rs) - Ar * Math.cos(x + 0.45), run) + Hc;
  let H = lerp(Hs, alturaEm(2 * (ls - msL)), wg);
  const Hp = lerp(Hs, alturaEm(-TAU * duty), wg); // (na hora de pisar)

  // ---- pés ----
  const L = v.plant, PY = v.plantYaw || (v.plantYaw = [yaw, yaw]), G = v.gaitTmp || (v.gaitTmp = [{ f: 0, s: 0, y: FOOT, pitch: 0, pv: 0 }, { f: 0, s: 0, y: FOOT, pitch: 0, pv: 0 }]);
  const longe = Math.hypot(L[0].x - rx, L[0].z - rz) + Math.hypot(L[1].x - rx, L[1].z - rz) > 2.4;
  if (!v.planted || longe || !L[0].r) {
    // Primeiro quadro, ou posto noutro lugar pela simulação (saída de bola, reinício).
    for (let i = 0; i < 2; i++) {
      const o = L[i];
      if (!v.planted || longe) { o.x = rx + I[i].f * cy - I[i].s * sy; o.z = rz + I[i].f * sy + I[i].s * cy; PY[i] = yaw; }
      o.r = [0, 0, 0, FOOT, 0]; o.u = [0, 0, 0, 0, 0]; o.e = [0, 0]; o.ar = false; o.a = o.t = o.falta = o.gz = 0; o.pl = 0; o.fase = pisouEm(lp, i);
    }
    v.planted = true; v.stepI = -1;
  }
  const q = v.passo || (v.passo = {});
  q.rx = rx; q.rz = rz; q.yaw = yaw; q.giro = dt > 0 ? angleDiff(yaw0, yaw) / dt : 0; q.hasBall = hasBall; q.lp = lp; q.taxa = taxa; q.duty = duty;
  q.parado = v.standing; q.voa = run > 0.5 && muda < 0.5; q.muda = muda; q.run = run; q.rs = rs; q.back = back;
  // (a1, a2: até onde do balanço o calcanhar sobe e até onde a perna passa; h2, v2: a altura ali e quanto ainda desce.)
  q.spr = spr; q.lat = lat; q.frente = frente; q.a1 = lerp(0.24, 0.32, rs); q.a2 = lerp(0.6, 0.7, rs); q.h2 = lerp(0.3, 0.19 + 0.1 * spr, rs); q.v2 = lerp(0.1, 0.8, rs);
  q.s = sr; q.solta = Math.max(rs, back); q.lift = lift; q.halfW = halfW; q.largo = wide; q.asym = asym; q.I = I; q.H = H;
  // Até onde a perna vai do quadril para o lado (m): ao pisar; no chão com a sola assentada; e
  // com o corpo já à frente, na ponta do pé.
  q.cruza = 0.02 + 0.13 * forca;
  q.alcance = Math.sqrt(PERNA * PERNA - (Math.min(H, Hp) - 0.02 - FOOT) ** 2);
  q.solto = Math.sqrt(PERNA * PERNA - (H - 0.075 - FOOT) ** 2); q.ponta = Math.sqrt(PERNA * PERNA - (H - 0.02 - FOOT - tipY(0.95)) ** 2) + 0.12;
  q.tp = hasBall && p.tp && !busy ? p.tp : null; q.tpT = q.tp ? (q.tp.n - alpha) * SIM_DT : 0;
  q.kk = pousou ? null : kk;
  pesDeGesto(v, q, dt);
  if (v.standing && dt > 0 && !q.preso) ajusta(v, q);
  passos(v, dt, q);
  // Pé de um gesto que está no ar (o do chute, à frente) não sustenta: contado como apoio, o corpo sentava.
  if (q.preso) for (let i = 0; i < 2; i++) if (!gestoPisa(v, i)) G[i].wc = 0;
  const gi = v.gait || (v.gait = {}); // (para a saída dos dribles, skill.js: onde o pé pisa e sai, e a fase)
  gi.front = Lp * (0.5 - asym); gi.backX = gi.front - Lp; gi.duty = duty; gi.FS = FS; gi.lp = lp; gi.halfW = halfW;

  // ---- um pé no caminho do outro ----
  // Passando rente à outra perna, o pé que está no ar abre para o lado dele; já cruzado, passa
  // pela frente ou por trás dela. Nunca por dentro.
  const CR = v.cruza || (v.cruza = [0, 0]), AF = v.afasta || (v.afasta = [0, 0]), sep = G[1].s - G[0].s, dfs = G[0].f - G[1].f;
  const metade = G[0].st || G[1].st ? 1 : 0.5, longeDe = hasBall ? 0 : Math.max(0, RENTE - sep);
  for (let i = 0; i < 2; i++) {
    const g = G[i], df = i ? -dfs : dfs, lado = Math.sign(CR[i]) || (df > -0.03 ? 1 : -1), falta = Math.max(0, PASSA - lado * df);
    const abre = g.st || !longeDe || !falta ? 0 : longeDe < falta ? 1 : 0, w = g.st || !longeDe || abre ? 0 : smooth(0, 0.2, g.a) * (1 - smooth(0.72, 0.97, g.a));
    CR[i] += (lado * falta * metade * w - CR[i]) * k(28);
    if (Math.abs(CR[i]) < 0.002) CR[i] = 0;
    AF[i] = abre * longeDe * metade;
  }
  for (let i = 0; i < 2; i++) if (!G[i].st) G[i].f += CR[i];

  // ---- bola no caminho dos pés ----
  // Com a bola logo à frente do pé do balanço ele encurta o passo e pousa atrás dela;
  // se já passou dela, sai para o lado o quanto falta para a chuteira passar rente. O de
  // apoio fica onde pisou. Perto do toque (contact.js leva o pé à bola) o desvio sai.
  const BV = v.ballRef, BP = v.ballPush || (v.ballPush = [0, 0]), BH = v.ballHold || (v.ballHold = [0, 0]);
  let bF = 9, bS = 0, bY = 9;
  if (BV && !chutando(v) && !v.airborne) {
    const a = BV.px !== undefined ? alpha : 1;
    const bx = BV.px !== undefined ? BV.px + (BV.x - BV.px) * a : BV.x, bz = BV.pz !== undefined ? BV.pz + (BV.z - BV.pz) * a : BV.z;
    const by = BV.py !== undefined ? BV.py + (BV.y - BV.py) * a : BV.y;
    const dx = bx - rx, dz = bz - rz;
    if (dx * dx + dz * dz < 1.44 && by < 0.4) { bF = dx * cy + dz * sy; bS = cy * dz - sy * dx; bY = by; }
  }
  const F = v.feet;
  for (let i = 0; i < 2; i++) {
    const g = G[i], sg = i ? 1 : -1, rwi = v.reachW ? v.reachW[i] : 0;
    if (g.st) BP[i] = BH[i] = 0; // (o ponto em que ele pisou já conta o desvio)
    else {
      let want = 0, hold = 0;
      if (bF < 9 && rwi < 0.5) {
        hold = Math.min(0.25, ballShort(g.f, g.s, g.y, bF, bS, bY));
        want = (hold > 0 ? 0 : ballClear(g.f, g.s, g.y, sg, bF, bS, bY)) * (1 - 2 * rwi);
      }
      if (AF[i]) want = sg * AF[i];
      BP[i] += (want - BP[i]) * k(Math.abs(want) <= Math.abs(BP[i]) ? 10 : AF[i] ? 20 : 40);
      BH[i] += (hold - BH[i]) * k(hold > BH[i] ? 40 : 14);
      g.s += BP[i]; g.f -= BH[i];
    }
    // Pé final. Parado, a perna sem peso solta o calcanhar (a ponta fica onde está).
    const fr = free === i && g.st ? freeW * (1 - wg) * smooth(0, 0.4, L[i].t) : 0, sp0 = -(0.06 + 0.2 * st.solta) * fr; // (acabando de pisar, aos poucos)
    F[i].f = g.f + (TOE * (1 - Math.cos(sp0)) - 0.045 * Math.sin(sp0)); F[i].s = g.s;
    F[i].y = Math.max(g.y, FOOT + tipY(-sp0)); F[i].pitch = Math.min(g.pitch, g.pitch + sp0); F[i].mix = g.mix; F[i].wc = g.wc * (1 - 0.7 * fr);
    if (fr > 0) { g.pv = F[i].f - g.f; g.y = F[i].y; g.pitch = F[i].pitch; } // (se ele der um passinho agora, sai dali)
  }
  // Onde cada pé está no mundo (o goleiro usa: gestures/keeper.js).
  const FW = v.footW || (v.footW = [{ x: 0, z: 0 }, { x: 0, z: 0 }]);
  for (let i = 0; i < 2; i++) { FW[i].x = rx + F[i].f * cy - F[i].s * sy; FW[i].z = rz + F[i].f * sy + F[i].s * cy; }

  // Joelho no chão (queda com levantada, tropeço: o gesto baixa o quadril até o
  // joelho encostar): o pé dessa perna não fica plantado de sola, que com a
  // canela deitada a ponta entrava no gramado; ele sobe e apoia na ponta, com os
  // dedos dobrados. (Altura do joelho: quadro anterior.)
  const KN = v.kneel || (v.kneel = [0, 0]);
  for (let i = 0; i < 2; i++) {
    const ky = (i ? v.legR : v.legL).knee.matrixWorld.elements[13];
    const want = v.ankW && !v.airborne && !(p.kickT > 0) ? smooth(0.34, 0.18, ky) : 0;
    KN[i] += (want - KN[i]) * k(want > KN[i] ? 22 : 6);
    if (KN[i] > 0.01) {
      const w = KN[i];
      F[i].y = lerp(F[i].y, Math.max(F[i].y, FOOT + 0.14), w); F[i].pitch = lerp(F[i].pitch, KNEEL_AN, w);
      F[i].mix *= 1 - w; F[i].f -= 0.06 * w;
    }
  }

  // ---- quadril ----
  // A cada passo ele vai para cima do pé de apoio e cai do lado da perna que está no ar; parado, cai do
  // lado da perna que descansa. A coluna devolve o resto (upper.js).
  const reta = (1 - 0.6 * lat) * (1 - 0.5 * back) * (1 - 0.5 * muda), gShift = -(0.027 * (1 - run) + 0.014 * run) * reta * Math.cos(ls - msL);
  t.shift = lerp(v.idleShift + 0.006 * Math.sin(0.83 * v.clock + p.id), gShift, wg);
  t.roll = lerp(-v.idleShift * 1.5, (0.06 * (1 - run) + (0.082 - 0.02 * spr) * run) * st.quadril * reta * Math.cos(ls - msL + 0.35), wg);

  // Inclinação do corpo (upper.js), antes das pernas: ela entra na cinemática.
  const g = v.gaitS || (v.gaitS = {});
  g.run = run; g.spr = spr; g.rs = rs; g.wg = wg; g.go = go; g.brake = brake; g.lat = lat; g.back = back; g.s = s; g.lp = lp; g.msL = msL; g.yaw = yaw;
  // Aceleração no referencial do quadril (acima) e quanto falta virar até o rumo pedido
  // (rad): o corpo deita e olha por elas.
  g.aF = v.aF; g.aS = v.aS;
  g.turn = tvs > 0.5 ? angleDiff(yaw, Math.atan2(p.tvz, p.tvx)) : 0;
  // forca: quanto as pernas estão empurrando (0 a 1); muda: passos curtos de mudança (0 a 1);
  // pe: o pé que segura o corpo agora (0 esquerdo, 1 direito, -1 os dois ou nenhum) e
  // peA: quanto ele já andou do apoio (0 pisou, 1 empurrou e vai sair).
  g.forca = forca; g.muda = muda; g.pe = G[0].st === G[1].st ? -1 : G[1].st; g.peA = g.pe < 0 ? 0 : G[g.pe].a;
  bodyLean(v, t, dt, g);
  const tilt = inclina(t);

  // O pé de apoio não atravessa o chão nem fica no ar: o quadril desce até ele alcançar
  // e volta aos poucos (solto de uma vez, dava um tranco nos joelhos).
  const H0 = H, OUT = v.abreP || (v.abreP = []), PA = v.pontaP || (v.pontaP = [0, 0]);
  for (let i = 0; i < 2; i++) {
    const sg = i ? 1 : -1;
    const out = sg * (F[i].s - (sg * 0.1 + t.shift));
    // (Com o quadril caído de um lado, a articulação da perna de apoio fica mais alta que o meio dele.)
    const c = Math.sqrt(Math.max(0, PERNA * PERNA - F[i].f * F[i].f - out * out)) + F[i].y + sg * 0.1 * Math.sin(t.roll);
    if (c < H) H -= (H - c) * F[i].wc;
  }
  v.hipDip = Math.max(H0 - H, (v.hipDip || 0) * (1 - k(14)));
  H = v.locoH = H0 - v.hipDip;
  const PD = v.pernaD || (v.pernaD = [0, 0]);
  for (let i = 0; i < 2; i++) {
    const sg = i ? 1 : -1, K = i ? 'R' : 'L';
    // Saindo do chão com a perna quase reta, encurtar 4 cm dobraria o joelho 30 graus num quadro: ela encurta no
    // ritmo em que um joelho dobra, com a ponta do pé rente à grama se for preciso.
    const ou = F[i].s - (sg * 0.1 + t.shift), ba = H - F[i].y;
    let D = Math.hypot(F[i].f, ou, ba);
    if (!G[i].st && dt > 0 && PD[i] > D) {
      const c = clamp((THIGH * THIGH + SHIN * SHIN - PD[i] * PD[i]) / (2 * THIGH * SHIN), -1, 1), m = PD[i] - dt * JOELHO * THIGH * SHIN * Math.sqrt(1 - c * c) / PD[i] - 0.0005;
      if (D < m) {
        F[i].y = Math.max(H - ba * m / D, Math.min(F[i].y, FOOT + tipY(-PA[i])));
        const r = Math.hypot(F[i].f, ou), e = r > 0.02 ? Math.min(1.4, Math.sqrt(Math.max(0, m * m - (H - F[i].y) ** 2)) / r) : 1;
        F[i].f *= e; F[i].s += ou * (e - 1); D = m;
      }
    }
    PD[i] = Math.min(D, RETA);
    legIK(IKO, F[i].f, sg * (F[i].s - (sg * 0.1 + t.shift)), F[i].y, H, tilt, t.roll, i === 1, true);
    t['th' + K] = IKO.th; t['kn' + K] = IKO.kn; t['hx' + K] = IKO.hx;
    // Ponta do pé levemente para fora, como em pé de gente (cada um a sua), mais o quanto
    // o corpo girou sobre o pé plantado (o pé fica, a perna gira).
    // (Parado abre mais; muda só com o pé no ar, senão a sola girava na grama.)
    if (L[i].ar || wg > 0.6 || OUT[i] === undefined) OUT[i] = OUT[i] === undefined ? lerp(I[i].o, st.toeOut, wg) : OUT[i] + (lerp(I[i].o, st.toeOut, wg) - OUT[i]) * k(12);
    t['hy' + K] = clamp(OUT[i] + sg * angleDiff(yaw, PY[i]), -0.7, 0.9);
    // No ar o pé acompanha a canela: solto quando ela dobra atrás, armado quando ela vem à frente; e a
    // ponta nunca encosta na grama.
    if (!G[i].st) {
      const a = G[i].a, canela = tilt + IKO.th + IKO.kn, solto = v.standing ? 0.5 : 1;
      const rel = -lerp(0.12, 0.32, run) * (1 - smooth(0.25, 0.62, a)) + 0.07 * smooth(0.5, 0.8, a);
      let pit = F[i].pitch + (canela + rel - F[i].pitch) * smooth(0, 0.2, a) * (1 - smooth(0.76, 1, a)) * solto;
      // (Num passo curto o balanço inteiro dura uns dez quadros: saindo do chão, o pé não vira tudo em dois.)
      const giro = (9 + 60 * smooth(0.08, 0.5, a)) * dt, alto = Math.max(0, F[i].y - FOOT - 0.012);
      pit = PA[i] + clamp(pit - PA[i], -giro, giro);
      const rente = -4.8 * alto - 2.4 * Math.max(0, alto - 0.12);
      if (pit < rente) pit += (rente - pit) * smooth(0.08, 0.3, a);
      F[i].pitch = pit; F[i].mix = 0;
    }
    PA[i] = F[i].pitch;
    t['an' + K] = F[i].pitch; t['am' + K] = F[i].mix;
  }
  // Pés para o referencial da raiz (o da simulação), que é o que os gestos e
  // contact.js usam; o quadril fica girado do atraso (yawP, abaixo).
  if (lag) {
    const cl = Math.cos(lag), sl2 = Math.sin(lag);
    for (let i = 0; i < 2; i++) { const f = F[i].f, s2 = F[i].s; F[i].f = f * cl - s2 * sl2; F[i].s = f * sl2 + s2 * cl; }
  }
  v.lagP = -lag;

  upperPose(v, t, dt, g); // tronco, ombros, cabeça e braços (upper.js)
  t.yawP = -lag; // quadril atrasado em relação ao rumo da simulação (acima)
  return { run, spr, wg, go, brake, lat, back };
}

// Saindo do parado no rumo (ux, uz), sem a bola: a passada começa com o pé que está mais
// para esse lado saindo do chão, e o outro empurra. Um pé que já estava no ar segue; mas, se
// ele é o de trás numa saída de lado, pisa logo e empurra (indo, cruzaria por dentro da outra perna).
function saiCom(v, ux, uz) {
  const L = v.plant, d = L[0].x * ux + L[0].z * uz - L[1].x * ux - L[1].z * uz;
  if (!L[0].r) return;
  const no = L[0].ar ? 0 : L[1].ar ? 1 : -1, i = no >= 0 && (no ? d : -d) < 0.1 ? no : d > 0 ? 0 : 1, lp = v.lph + (v.kickPh || 0) + (v.skPh || 0);
  const dl = angleDiff(lp, FS - i * Math.PI + 0.61 * TAU), n = lp + dl;
  v.lph += dl;
  for (let j = 0; j < 2; j++) L[j].fase = pisouEm(n, j) + (L[j].ar && j === i ? TAU : 0);
}

// Um chute tem as pernas agora?
const chuteTem = (v) => !!(v.p.kickT > 0 && v.kk && v.kk.on && v.kickOn);

// Pés que um gesto tem agora: os da passada passam a ser onde a perna está desenhada, e a
// corrida segue dali quando ele acaba. (reachW e ankW: quadro anterior.)
function pesDeGesto(v, q, dt) {
  const RW = v.reachW, AW = v.ankW, L = v.plant, PY = v.plantYaw;
  q.preso = false;
  if (!RW || !AW) return;
  const chute = chuteTem(v);
  // Drible parado com os pés no comando (parada, proteção...): os plantados são os pés
  // dele, e o passinho de ajuste só vem depois que ele devolve as pernas.
  const drible = v.standing && v.sk && v.sk.on && v.sk.cheio && !(v.sk.wOut >= 0.999);
  const aq = !!v.aq; // aquecimento antes do apito (gestures/aquece.js)
  // (Correndo, a passada segue por baixo do chute: é ela que dá a altura do quadril, passos.js.)
  // (Batido parado, os pés são dele até o fim, mesmo que o corpo já comece a sair.)
  q.preso = !!(chute && !v.kk.anda && (v.standing || v.kk.run < 0.15) || drible || aq);
  if (v.pePreso && !chute && !drible && !aq) { pesDaqui(v); v.soltou = true; } // (o gesto acabou: o pé que ficou no ar desce de onde está)
  v.pePreso = !!(chute && !v.chutePousou || drible || aq);
  if (!q.preso) return;
  for (let i = 0; i < 2; i++) {
    const o = L[i];
    o.x = AW[i].x; o.z = AW[i].z; o.ar = false; o.a = 0; o.fase = pisouEm(q.lp, i);
    PY[i] = aq ? q.yaw - angleDiff(PY[i], q.yaw) * Math.exp(-10 * dt) : q.yaw; // (parado, a ponta do pé vira aos poucos para o rumo do corpo)
    if (v.stepI === i) v.stepI = -1;
  }
}

// Parado: pé longe de onde deveria estar (virou o corpo, chegou correndo) dá um passinho.
function ajusta(v, q) {
  const L = v.plant, RW = v.reachW, I = q.I, cy = Math.cos(q.yaw), sy = Math.sin(q.yaw);
  for (let i = 0; i < 2; i++) if (L[i].ar && v.stepI !== i) { if (v.stepI < 0 && !v.parou) L[i].ar = false; else v.stepI = i; }
  v.parou = false;
  const fica = v.fica; v.fica = false; // (quem arremessa o lateral não tira o pé do chão: throwin.js)
  if (v.stepI >= 0 || fica) return;
  let best = -1, bd = 0.1;
  for (let i = 0; i < 2; i++) {
    if (RW && RW[i] > 0.2) continue; // (o pé que está na bola não dá passo)
    const dx = L[i].x - q.rx, dz = L[i].z - q.rz;
    // (O pé girado em relação ao corpo também pede o passinho.)
    const dd = Math.hypot(dx * cy + dz * sy - I[i].f, cy * dz - sy * dx - I[i].s) + 0.3 * Math.abs(angleDiff(q.yaw, v.plantYaw[i])) + (i === v.lastStep ? -0.02 : 0);
    if (dd > bd) { bd = dd; best = i; }
  }
  if (best >= 0) passinho(v, best, q);
}

const KNEEL_AN = -0.65; // pé da perna ajoelhada: ponta para baixo, apoiada no gramado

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
  K.exact(i, f, o, T.y, hipY, true);
  K.th[i] = IKO.th; K.kn[i] = IKO.kn; K.hx[i] = IKO.hx;
  K.th[i] = th + (K.th[i] - th) * T.w; K.kn[i] = kn + (K.kn[i] - kn) * T.w; K.hx[i] = hx + (K.hx[i] - hx) * T.w;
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
  // Entre o toque na bola e a passada, a mistura das duas pernas baixa o pé: no ar, ele
  // não raspa a grama (no toque, a altura é a da bola).
  for (let i = 0; i < 2; i++) {
    const A = K.ankleAt(i, ANK_T), vai = v.tq && v.tq[i].m !== 3 ? 1 - smooth(0.8, 0.98, rw[i]) : 1;
    const min = FOOT + (skW <= 0 && v.plant[i].ar ? ALTO * smooth(0, 0.15, rw[i]) * vai : 0);
    if (hipY + A.y < min - 0.003) { K.exact(i, A.f, A.s, min, hipY, true); K.th[i] = IKO.th; K.kn[i] = IKO.kn; K.hx[i] = IKO.hx; }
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
  const sk = v.sk && v.sk.on && !v.sk.hand ? v.sk : null; // (hand: ele já devolveu as pernas)
  const own = !sk && !chutando(v) && (v.p.action === 'none' || (v.sk && v.sk.on)) && !v.drib && !(v.p.feintT > 0) && skW <= 0;
  // Saída de um drible: a mola estava na perna do gesto e a leva até a passada, macia no
  // começo (de uma vez, a coxa dava um estalo de até 90 graus).
  const sai = S.dr && own && !fresh;
  S.dr = !!sk;
  if (sai) S.mole = 1;
  S.mole = Math.max(0, (S.mole || 0) - dt / 0.16);
  // (Drible de corpo inteiro: ele parte da perna como estava desenhada, com mola própria;
  // esta, que vinha escondida pelo toque da condução, jogava o pé na bola.)
  S.w = fresh || (sk && sk.cheio) ? 0 : sai ? 1 : own ? Math.min(1, (S.w || 0) + dt / 0.25) : Math.max(0, (S.w || 0) - dt / 0.07);
  const d = v.d, n = fresh ? 0 : Math.ceil(dt * 240), h = n ? dt / n : 0, W = SW_W - 36 * S.mole, w2 = W * W, z2 = 2 * W;
  for (let i = 0; i < 2; i++) {
    const q = S.q[i], qd = S.qd[i], r0 = K.th[i], r1 = K.kn[i], r2 = K.hx[i], R = S.r[i];
    // No chão a mola anda junto com a perna, sem atraso: ao soltar, o pé parte de onde
    // está e com a velocidade que tem (atrasada 33 ms, ela puxava o pé pelo gramado).
    const chao = v.feet[i].wc > 0.9 || (S.dr && S.w <= 0); // (no drible a mola só copia a perna, para sair dela)
    if (fresh || chao) { q[0] = r0; q[1] = r1; q[2] = r2; for (let j = 0; j < 3; j++) qd[j] = fresh ? 0 : clamp((q[j] - R[j]) / dt, -25, 25); }
    // (No quadro da troca a passada está noutro lugar, não a caminho dele: vale a velocidade da perna.)
    if (sai) { R[0] = r0 - qd[0] * dt; R[1] = r1 - qd[1] * dt; R[2] = r2 - qd[2] * dt; }
    if (!fresh && !chao) {
      for (let j = 0; j < 3; j++) {
        // (Persegue a posição e a velocidade: só as quinas se arredondam, sem o pé ficar para trás.)
        const r = j === 0 ? r0 : j === 1 ? r1 : r2, rd = clamp((r - R[j]) / dt, -25, 25);
        for (let s = 1; s <= n; s++) { qd[j] += (w2 * (r - rd * (n - s) * h - q[j]) + z2 * (rd - qd[j])) * h; q[j] += qd[j] * h; }
      }
    }
    R[0] = r0; R[1] = r1; R[2] = r2;
    if (fresh || chao) continue;
    const S2 = i ? 'R' : 'L', g = Math.abs(d['th' + S2]) + Math.abs(d['kn' + S2]) + Math.abs(d['hx' + S2]);
    // (Saindo para um drible: o pé que o plano já pôs no chão ou na bola fica com ele.)
    const fo = sk && sk.foot ? sk.foot[i] : null;
    const blk = fo ? Math.max(fo.planted ? 1 : 0, fo.touch ? clamp(fo.wT ?? 1, 0, 1) : 0) : 0;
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
  // (No passinho de quem parou com as pernas cruzadas, o pé abre no caminho, e não de uma vez.)
  if (v.standing && v.plant[sw].ar) wt *= smooth(0, 0.5, v.plant[sw].a);
  const A0 = K.ankleAt(0, ANK_T), A1 = K.ankleAt(1, ANK_U);
  const need = Math.min(0.12, BASE_MIN - (A1.s - A0.s)), df = Math.abs(A1.f - A0.f);
  if (need <= 0 || df > 0.35) return;
  wt *= smooth(0.35, 0.22, df);
  const A = sw ? A1 : A0, th0 = K.th[sw], kn0 = K.kn[sw], hx0 = K.hx[sw];
  K.exact(sw, A.f, A.s + (sw ? need : -need), Math.max(hipY + A.y, FOOT), hipY);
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
    const ko = (1 - clamp(F.wc, 0, 1)) * (v.standing && v.plant[i].ar ? smooth(0, 0.3, v.plant[i].a) : 1); // (no passinho, aos poucos)
    const th0 = K.th[i], kn0 = K.kn[i], hx0 = K.hx[i];
    // (No ar a perna amacia bem antes do fim: a de trás, travada, dobrava 60 graus num quadro.)
    K.exact(i, F.f, F.s, F.y, hipY, 0.015 + 0.07 * ko);
    K.th[i] = IKO.th; K.kn[i] = IKO.kn; K.hx[i] = IKO.hx;
    K.th[i] += dth * ko; K.kn[i] += dkn * ko; K.hx[i] += dhx * ko;
    const kc = smooth(0.15, 0.45, ko) * smooth(0.005, 0.03, g);
    if (kc > 0) {
      // No balanço o ajuste do gesto não baixa o pé abaixo da altura da passada
      // (com o quadril mais baixo do gesto, a ponta raspava o gramado).
      const A = K.ankleAt(i, ANK_T), lo = F.y - (hipY + A.y);
      if (lo > 0) {
        const th1 = K.th[i], kn1 = K.kn[i], hx1 = K.hx[i];
        K.exact(i, A.f, A.s, F.y, hipY);
        K.th[i] = IKO.th; K.kn[i] = IKO.kn; K.hx[i] = IKO.hx;
        const kk = kc * smooth(0, 0.02, lo);
        K.th[i] = th1 + (K.th[i] - th1) * kk; K.kn[i] = kn1 + (K.kn[i] - kn1) * kk; K.hx[i] = hx1 + (K.hx[i] - hx1) * kk;
      }
    }
    K.th[i] = th0 + (K.th[i] - th0) * w; K.kn[i] = kn0 + (K.kn[i] - kn0) * w; K.hx[i] = hx0 + (K.hx[i] - hx0) * w;
  }
}
const ANK_T = { f: 0, s: 0, y: 0 };

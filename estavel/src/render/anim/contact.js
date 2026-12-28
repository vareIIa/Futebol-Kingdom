// Pés na bola e altura do quadril, por cima da pose já misturada.
// A perna da vez é levada até a bola (toque da condução, corte, giro, pedalada,
// chute): é isso que faz o pé encostar na bola em vez de só balançar perto dela.
// Depois vem a altura do quadril, a perna de apoio plantada e a garantia de que
// nenhum tornozelo fica abaixo do gramado.
import * as THREE from 'three';
import { MOVE, PLAYER, SIM_DT } from '../../config.js';
import { angleDiff, clamp, lerpAngle } from '../../sim/util.js';
import { peNaBola } from '../../sim/touch.js';
import { voando } from '../../sim/acrobatics.js';
import { ALTO, ANK, FOOT, IKO, LMAX, LegKin, SHIN, chutando, footDrop, lerp, smooth } from './rig.js';
import { PISA_MIN, curva } from './passos.js';
import { mola } from './upper.js';
import { ankleIK, footPt, legExact, supportAt } from './gestures/kick.js';
import { skillFeet, skillOverlay } from './gestures/skill.js';

const SUP = { f: 0, s: 0, y: 0, pitch: 0, w: 0, H: 0 }, PE = { f: 0, s: 0, y: 0, psi: 0, pit: 0 };
const EX0 = { f: 0, s: 0, y: 0 }, EX1 = { f: 0, s: 0, y: 0 };
// Afundo: quanto o quadril pode descer e ir na direção da bola quando a perna
// da vez não a alcança (a simulação toca e domina a bola a até ~0,95 m do corpo).
const LUNGE_H = 0.16, LUNGE_F = 0.12;
// Toque da condução (s): quanto antes o pé sai da passada para a bola, quanto
// fica nela (num empurrão, só o contato; com a sola, a puxada) e o mínimo que
// leva para voltar à passada.
const LEAD = 0.2, HOLD = 0.017, PISA = 0.05, BACK = 0.17;
// Domínio (s): quanto antes o pé vai ao encontro da bola. VPE: velocidade com que
// um pé vai à bola (m/s, no corpo); a distância e ela dizem quando ele tem de sair
// (saindo tarde, saltava). VMAX: a que nenhuma perna passa (limitaPes); a do chute, mais.
const RCV = 0.3, VPE = 12, VMAX = 22, VCHUTE = 36;

// Chuteira (tornozelo em x[0], x[1], x[2], virada de psi para a direita) que
// entraria na bola: sai de lado, rente a ela, e perde a velocidade que a levava
// para dentro (vf, vs = velocidade da bola em relação ao corpo).
function rente(x, u, psi, bf, bs, by, vf, vs) {
  const gap = Math.max(0, by - x[2] - 0.045, x[2] - 0.045 - by);
  if (gap >= BALL_R) return;
  const rh = Math.sqrt(BALL_R * BALL_R - gap * gap) + 0.003, c = Math.cos(psi), q = Math.sin(psi);
  const df = bf - x[0], ds = bs - x[1], lx = df * c + ds * q, lz = ds * c - df * q;
  let nx = lx - clamp(lx, -0.06, 0.2), nz = lz - clamp(lz, -0.055, 0.055), push;
  const d = Math.hypot(nx, nz);
  if (d > 1e-4) { push = rh - d; nx /= d; nz /= d; if (push <= 0) return; } else {
    const a = 0.2 - lx, b = 0.055 - Math.abs(lz);
    nx = a < b ? 1 : 0; nz = a < b ? 0 : Math.sign(lz) || 1; push = rh + Math.min(a, b);
  }
  const nf = nx * c - nz * q, ns = nx * q + nz * c, un = (u[0] - vf) * nf + (u[1] - vs) * ns;
  x[0] -= push * nf; x[1] -= push * ns;
  if (un > 0) { u[0] -= un * nf; u[1] -= un * ns; }
}

export function feetAndHeight(v, alpha, dt, hasBall, ball) {
  const p = v.p, c = v.cur, t = v.target, L = v.loco;
  const K = v.kin || (v.kin = new LegKin());
  K.set(c);
  const rw = v.reachW; rw[0] = rw[1] = 0;
  const tpit = v.touchPit || (v.touchPit = [0.05, 0.05]); tpit[0] = tpit[1] = 0.05; // inclinação do pé no toque (rig.js)
  // Drible do catálogo em modo cheio: pés e quadril vêm do plano (skill.js).
  if (!(p.kickT > 0) && skillFeet(v, K, c, dt, ball)) {
    v.touching = false; v.kickAfter = (v.kickAfter ?? 1) + dt;
    if (v.tq) v.tq[0].m = v.tq[1].m = 0; // o toque marcado antes do drible não volta na saída
    return K;
  }
  const hipH = v.body.position.y;
  // Afundo pedido no quadro anterior (lunge, abaixo), suavizado: o quadril vai na
  // direção da bola e desce (a altura no fim, com o resto da regra).
  const LG = v.lg || (v.lg = { h: 0, f: 0, s: 0, dh: 0, df: 0, ds: 0 });
  const kL = 1 - Math.exp(-(LG.dh > LG.h ? 18 : 8) * dt);
  LG.h += (LG.dh - LG.h) * kL; LG.f += (LG.df - LG.f) * kL; LG.s += (LG.ds - LG.s) * kL;
  LG.dh = LG.df = LG.ds = 0;
  if (LG.h > 1e-4 || Math.abs(LG.f) + Math.abs(LG.s) > 1e-4) { c.fwdS += LG.f; c.shift += LG.s; }
  // A perna i não alcança o ponto (f, s, y): pede o afundo (descer o quadril e
  // levá-lo na direção do ponto) com peso w. Conta com o quadril sem o afundo.
  const lunge = (i, f, s, y, w) => {
    if (p.shield || p.close || v.lockW > 0) return; // (protegendo, colado ou com os pés travados, a base fica: sem afundo)
    const sg = i === 1 ? 1 : -1, R0 = LMAX - 0.03;
    const hf = c.fwdS - LG.f, hs = c.shift - LG.s + sg * 0.1, dy = hipH + LG.h - y;
    const df = f - hf, ds = s - hs, hor = Math.hypot(df, ds);
    const ex = Math.hypot(hor, dy) - R0;
    if (ex <= 0 || hor < 1e-3) return;
    const b = Math.min(LUNGE_H, ex * 1.2), a = clamp(hor - Math.sqrt(Math.max(0, R0 * R0 - (dy - b) ** 2)), 0, LUNGE_F);
    if (b * w > LG.dh) LG.dh = b * w;
    if (a * w > Math.hypot(LG.df, LG.ds)) { LG.df = a * w * df / hor; LG.ds = a * w * ds / hor; }
  };
  // Leva o pé da perna i (0 esquerda, 1 direita) a um ponto no referencial do
  // corpo: fwd à frente, side à direita, height acima do chão. w = quanto vale.
  const reachLeg = (i, fwd, side, height, w) => {
    if (!(w > 0)) return;
    lunge(i, fwd, side, height, w);
    const sg = i === 1 ? 1 : -1;
    K.plantIK(i, c.fwdS + clamp(fwd - c.fwdS, -0.45, 0.8), c.shift + sg * clamp(sg * (side - c.shift), -0.2, 0.55), Math.min(height, hipH - 0.2), hipH);
    K.take(i, w);
    rw[i] = Math.max(rw[i], w);
  };

  let touching = false;
  // Pé de cada perna no toque (condução e domínio): m = 0 na passada, 1 indo à
  // bola, 2 nela, 3 voltando; x, u = posição e velocidade dos canais [frente, lado,
  // altura, pé virado, peso]; g, h = os da passada; o = diferença entre os dois.
  const TQ = v.tq || (v.tq = [0, 1].map(() => ({ m: 0, T: 0, pit: 0.05, q: -9, x: [0, 0, 0, 0, 0], u: [0, 0, 0, 0, 0], g: [0, 0, 0, 0, 0], h: [0, 0, 0, 0, 0], o: [0, 0, 0, 0, 0] })));
  v.nq = (v.nq || 0) + 1;
  // Bola no referencial do corpo, já contando a volta do giro.
  const yaw = lerpAngle(p.pFacing, p.facing, alpha) + v.spinYaw;
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const bx = ball.px + (ball.x - ball.px) * alpha - v.root.position.x;
  const bz = ball.pz + (ball.z - ball.pz) * alpha - v.root.position.z;
  const fwd = bx * cy + bz * sy, side = cy * bz - sy * bx;
  const bell = (x) => Math.sin(Math.PI * clamp(x, 0, 1));
  const yQ = -c.twist * 0.5 + c.yawP; // giro do quadril: o pé virado (hy) é em relação a ele

  // Chute gerado (kick.js): o pé vai à bola pela própria cinemática do gesto; aqui
  // só entram o apoio, a altura do quadril e o ajuste fino no contato.
  const KK = p.kickT > 0 && v.kickOn && v.kk && v.kk.on ? v.kk : null;
  // Tempo desde o fim do chute: o apoio da regra geral (abaixo) entra aos poucos,
  // senão a perna saltava para ele no quadro em que o chute acaba.
  v.kickAfter = KK ? 0 : (v.kickAfter ?? 1) + dt;
  if (chutando(v)) {
    // (As pernas são do gesto: kick.js.)
  } else if (v.sk && v.sk.on && (!v.sk.cheio || v.sk.wOut >= 0.999) && !(p.action === 'none' && p.tp && ball.y < 0.3)) {
    // Drible do catálogo sobre a corrida (condução, arrasto...), ou já de volta à
    // corrida com um toque ainda por vir (a bola que cai do chapéu): só o pé do toque vai à bola.
    skillOverlay(v, K, c, hipH);
  } else if (p.action === 'tackle' && v.tk && Math.hypot(fwd, side) < 1.4 && ball.y < 0.5) {
    // Bote: a ponta do pé (cutucada) ou a parte de dentro (bloqueio) vai na bola,
    // perto do contato da linha do tempo.
    const w = Math.exp(-((v.tk.tr / 0.06) ** 2));
    reachLeg(v.tackleLeg, fwd - 0.08, side - v.tk.dir * 0.05, 0.1, w);
  } else if (hasBall && p.role !== 'GK' && (ball.y < 0.6 || p.tp)) { // (bola nas mãos no lateral: nenhum pé vai nela)
    hasBallReach();
  } else if (!hasBall && p.role !== 'GK' && p.action === 'none') receiveReach();
  function receiveReach() {
    // Domínio: bola solta vindo para ele (o passe, ou ele chegando nela), no chão ou
    // quicando baixo. O pé combinado (carry.js, preparaPe) vai ao encontro dela com a
    // parte combinada, no ponto e na altura em que ela vai estar, esticando a perna e
    // afundando se precisar, e chega lá junto com ela. O primeiro toque (plannedTouch)
    // parte do peso em que ele está.
    const M = v.constructor.match, tc = M && !M.owner && p.rcvN > 0 ? (p.rcvN + 0.5 - alpha) * SIM_DT : 9;
    if (tc >= RCV && !TQ[0].m && !TQ[1].m) return;
    passada();
    for (let i = 0; i < 2; i++) {
      if (tc < RCV && i === p.rcvFoot) {
        peNaBola(PE, p.rcvK, i, p.rcvF, p.rcvS, p.rcvB, p.rcvY);
        if (TQ[i].m || !v.gaitTmp[i].st || v.standing || tc < precisa(i)) {
          TQ[i].b = yaw + p.rcvB;
          indo(i, Math.max(tc, dt), 0, 0, false, false);
          continue;
        }
      }
      voltando(i);
    }
  }
  // Quanto tempo o pé i leva até o ponto PE sem passar de VPE: ele vem de onde a
  // passada o tem, e no chão ainda anda para trás com o corpo enquanto espera.
  function precisa(i) {
    const Q = TQ[i], x = Q.m ? Q.x : Q.g, u = Q.m ? Q.u : Q.h, df = PE.f - x[0], ds = PE.s - x[1], D = Math.hypot(df, ds);
    const foge = D > 1e-3 ? Math.max(0, -(df * u[0] + ds * u[1]) / D) : 0;
    return clamp(1.5 * (D + 0.017 * foge) / (VPE - 0.25 * foge), 0.09, LEAD);
  }
  // Onde a passada põe cada pé neste quadro, e com que velocidade.
  function passada() {
    v.pesW = Math.min(1, (v.pesW || 0) + dt / 0.1);
    for (let i = 0; i < 2; i++) {
      // (Onde a locomoção pôs o pé: os ângulos dela, com o tronco e o quadril
      // mexidos pela condução, o levariam a outro lugar.)
      const Q = TQ[i], A = K.ankleAt(i, ANK), F = v.feet[i], e = v.pesW, ok = Q.q === v.nq - 1 && dt > 0;
      const g = [lerp(A.f, F.f, e), lerp(A.s, F.s, e), lerp(hipH + A.y, F.y, e), i ? c.hyR - yQ : c.hyL + yQ, 0];
      // Passada que mudou de lugar de uma vez (a trava pisou onde o pé estava, passo de
      // reposicionamento): o pé que volta do toque continua de onde está.
      const pulo = !ok || Math.hypot(g[0] - Q.g[0] - Q.h[0] * dt, g[1] - Q.g[1] - Q.h[1] * dt) > 8 * dt;
      for (let j = 0; j < 5; j++) {
        if (pulo) { if (ok && j < 2) Q.o[j] += Q.g[j] + Q.h[j] * dt - g[j]; else if (!ok) Q.h[j] = 0; } else Q.h[j] = clamp((g[j] - Q.g[j]) / dt, -14, 14);
        Q.g[j] = g[j];
      }
      if (Q.q !== v.nq - 1) Q.m = 0; // (houve outro gesto no meio)
      Q.q = v.nq;
    }
  }
  // Pé indo ao ponto PE, para chegar em T s com a velocidade (vf, vs): a curva mais
  // suave a partir de onde ele está e de como vem (parte da passada, sem salto, e se
  // o plano muda no caminho só muda de curva).
  function indo(i, T, vf, vs, sola, na) {
    const Q = TQ[i], x = Q.x, u = Q.u;
    if (!Q.m) for (let j = 0; j < 5; j++) { x[j] = Q.g[j]; u[j] = Q.h[j]; }
    // (Saindo do chão, sobe antes de ir: o pé não vai raspando o gramado.)
    if (Q.m !== 1 && !na && x[2] < FOOT + 0.04) u[2] = Math.max(u[2], 0.85 * Math.hypot(PE.f - x[0], PE.s - x[1]) / Math.max(T, 0.06));
    Q.m = na ? 2 : 1; Q.pit = PE.pit;
    const Ty = sola ? Math.max(dt, 0.75 * T) : T; // (para pisar na bola, o pé sobe antes de ir)
    curva(x, u, 0, PE.f, vf, T, dt); curva(x, u, 1, PE.s, vs, T, dt); curva(x, u, 2, PE.y, 0, Ty, dt);
    curva(x, u, 3, PE.psi, 0, T, dt); curva(x, u, 4, 1, 0, T, dt);
    pousa(i);
  }
  // Pé voltando à passada: some só a diferença, no tempo que falta para ele pisar.
  // (Se pisar antes, pisa onde está: locomotion.js trava o pé ali.)
  function voltando(i) {
    const Q = TQ[i], x = Q.x, u = Q.u, o = Q.o;
    if (!Q.m) return;
    if (Q.m !== 3) {
      const G = v.gaitTmp[i];
      Q.m = 3; Q.T = Math.max(p.touchKind === 'sola' ? BACK + 0.03 : BACK, G.st ? 0 : Math.min(0.22, G.falta));
    }
    // (Já pisou, e pisou onde estava: não anda mais.)
    if (v.gaitTmp[i].st) for (let j = 0; j < 2; j++) { o[j] = 0; u[j] = Q.h[j]; }
    for (let j = 0; j < 5; j++) { x[j] = o[j]; u[j] -= Q.h[j]; curva(x, u, j, 0, 0, Q.T, dt); x[j] += Q.g[j]; u[j] += Q.h[j]; }
    if ((Q.T -= dt) <= 0) { Q.m = 0; return; }
    pousa(i);
  }
  // Ponto do canal da perna i: fora da bola, e o que ele pede ao resto do corpo.
  function pousa(i) {
    const Q = TQ[i], x = Q.x, w = clamp(x[4], 0, 1);
    if (Q.m !== 2) {
      const rvx = ball.vx - p.vx, rvz = ball.vz - p.vz;
      rente(x, Q.u, i ? x[3] : -x[3], fwd, side, ball.py + (ball.y - ball.py) * alpha, rvx * cy + rvz * sy, cy * rvz - sy * rvx);
    }
    for (let j = 0; j < 5; j++) Q.o[j] = x[j] - Q.g[j];
    lunge(i, x[0], x[1], Math.max(x[2], FOOT), w);
    c[i ? 'hyR' : 'hyL'] = clamp(i ? x[3] + yQ : x[3] - yQ, -1, 1);
    tpit[i] = Q.pit;
    rw[i] = Math.max(rw[i], w);
  }
  // Pernas da condução, com a altura final do quadril: o pé do toque no ponto
  // dele, o outro onde a passada o pôs (cinemática exata, que conta o pé virado).
  // O giro da perna é em volta da coxa: com ela erguida a ponta aponta para outro
  // lado; confere com a direta e corrige até o pé do toque apontar para onde deve.
  function pesNoLugar(H) {
    for (let i = 0; i < 2; i++) {
      const Q = TQ[i], P = Q.m ? Q.x : Q.g, w = Q.m ? clamp(P[4], 0, 1) : 0, hk = i ? 'hyR' : 'hyL';
      const y = Math.min(Math.max(P[2], FOOT), H - 0.2), hx0 = K.hx[i];
      let melhor = 9, th = 0, kn = 0, hx = 0, hy = 0;
      for (let it = 0; it < 5; it++) {
        LQ.hx = hx0; LQ.hy = c[hk];
        legExact(c, H, i, LQ, P[0], y, P[1], 0.04);
        K.th[i] = LQ.th; K.kn[i] = LQ.kn; K.hx[i] = LQ.hx;
        if (w < 0.05) break;
        legLQ(v, K, c, i, w);
        footPt(c, H, i, LQ, 0, 0, 0, _O); footPt(c, H, i, LQ, 1, 0, 0, _X).sub(_O);
        const vira = angleDiff(Math.atan2(_X.z, _X.x), i ? P[3] : -P[3]) * w;
        // (Coxa bem erguida: a correção pode levar à perna aberta de lado. Fica a que
        // mais aproximou o pé do rumo sem abrir o quadril além de uns 40 graus.)
        const erro = Math.abs(vira) + 2 * Math.max(0, Math.abs(K.hx[i]) - 0.7);
        if (erro >= melhor) { K.th[i] = th; K.kn[i] = kn; K.hx[i] = hx; c[hk] = hy; break; }
        melhor = erro; th = K.th[i]; kn = K.kn[i]; hx = K.hx[i]; hy = c[hk];
        if (Math.abs(vira) < 0.03) break;
        c[hk] = clamp(c[hk] + (i ? vira : -vira) * 0.8, -1, 1);
      }
      if (melhor < 9) c[hk] = hy;
    }
  }
  function hasBallReach() {
    if (p.action === 'skill' && p.skill !== 'cut' && p.skill !== 'spin') {
      // Drible novo sem plano (ou já devolvido à corrida): nada a levar à bola aqui.
    } else if (p.action === 'skill') {
      const k2 = 1 - Math.max(0, p.actionT) / p.skillDur;
      if (p.skill === 'cut') {
        // Corte: por dentro, o pé de trás cruza o corpo; por fora, o pé do lado do
        // corte. Os dois empurram a bola pelo lado de dentro (o pé encosta nela).
        const near = !!(v.drib && v.drib.G.foot === 'near'), dir = p.skillDir > 0 ? 1 : -1;
        reachLeg((dir > 0) === near ? 1 : 0, fwd, side - dir * 0.07, 0.1, bell(k2 / 0.65));
      } else {
        // Giro: um pé puxa a bola com a sola na primeira metade, o outro na segunda.
        const a = p.skillDir > 0 ? 1 : 0;
        reachLeg(a, fwd, side, 0.2, bell(k2 / 0.5));
        reachLeg(1 - a, fwd, side, 0.2, bell((k2 - 0.5) / 0.5));
      }
    } else if (p.feintT > 0 && (!v.drib || v.drib.G.circle)) {
      // Pedalada: o pé contorna a bola por cima, de dentro para fora, sem tocar.
      const k2 = 1 - p.feintT / p.feintDur;
      const i = p.skillDir > 0 ? 1 : 0, outward = i === 1 ? 1 : -1;
      // Arco largo pela frente da bola, subindo no meio e plantando o pé por fora.
      const ang = (k2 - 0.5) * Math.PI;
      const wF = smooth(0, 0.2, k2) * (1 - smooth(0.85, 1, k2));
      reachLeg(i, fwd + Math.cos(ang) * 0.26, side + outward * Math.sin(ang) * 0.34, 0.1 + 0.2 * Math.sin(Math.PI * k2), wF);
    } else plannedTouch();
  }
  // Condução: a simulação combina cada toque com a passada (p.tp, sim/touch.js):
  // com que pé, com que parte dele, onde a bola estará e quando. O pé sai da
  // passada, chega ao ponto no instante do contato já empurrando, acompanha a bola
  // nos primeiros centímetros e volta à passada para pisar.
  function plannedTouch() {
    const N = p.tp, tc = N ? (N.n - alpha) * SIM_DT : 9;                 // quanto falta para o contato
    const age = p.touchT > 0 ? PLAYER.touchAnim - p.touchT + alpha * SIM_DT : 9; // quanto já passou do último
    // (Pisando na bola para parar, o pé fica nela um instante.)
    const hold = p.touchKind !== 'sola' ? HOLD : p.speed < 1.5 ? 0.085 : PISA;
    passada();
    for (let i = 0; i < 2; i++) {
      const Q = TQ[i];
      // (E solta a tempo, se o próximo toque já é do mesmo pé.)
      // (E o que ainda não chegou nela, num toque de emergência, chega: limitaPes.)
      // (Alta, foi o peito ou a coxa: o pé só vai quando ela descer.)
      if (ball.y < 0.6 && (age < (N && N.foot === i ? Math.min(hold, Math.max(HOLD, age + tc - 0.1)) : hold) || (Q.m === 2 && age < 0.05 && v.peFalta && v.peFalta[i] > 0.04)) && p.touchSide === i) {
        // (O pé segue virado como chegou, no mundo: o rumo do empurrão de verdade só se sabe no contato.)
        const b = angleDiff(yaw, Q.m === 1 || Q.m === 2 ? Q.b : p.touchAng), rvx = ball.vx - p.vx, rvz = ball.vz - p.vz;
        if (!Q.m) Q.b = p.touchAng;
        peNaBola(PE, p.touchKind || 'dentro', i, fwd, side, b, ball.py + (ball.y - ball.py) * alpha);
        indo(i, Math.max(dt, 0.02 - age), clamp(rvx * cy + rvz * sy, -4, 4), clamp(cy * rvz - sy * rvx, -4, 4), false, true);
        touching = true;
      } else if (N && N.foot === i && N.y < 0.6 && tc < LEAD && saiJa(i, N, tc)) {
        // O pé chega na bola já com a velocidade que vai dar a ela (em relação ao corpo na hora).
        const ax = p.tvx - p.vx, az = p.tvz - p.vz, k = Math.max(0, 1 - MOVE.lat * tc / Math.max(0.1, Math.hypot(ax, az)));
        const wx = 0.15 * p.tvx + ax * k, wz = 0.15 * p.tvz + az * k, w = Math.hypot(wx, wz);
        const e = N.kind === 'sola' ? 0 : clamp(w, 1, 3.5), r = w > 1 ? Math.atan2(wz, wx) - yaw : N.b;
        Q.b = yaw + N.b;
        indo(i, Math.max(dt, tc), e * Math.cos(r), e * Math.sin(r), N.kind === 'sola', false);
      } else voltando(i);
    }
  }
  // Hora de o pé i sair para o toque N, a tc s dele? O que ainda pisa antes, pisa
  // primeiro (puxado já, ia arrastado), se depois der tempo; o que está no chão fica
  // até o último instante em que ainda chega sem saltar (precisa). Deixa o ponto em PE.
  function saiJa(i, N, tc) {
    const Q = TQ[i], G = v.gaitTmp[i];
    peNaBola(PE, N.kind, i, N.f, N.s, N.b, N.y);
    return tc < precisa(i) || (G.st ? Q.m === 1 && Q.x[4] > 0.4 : Q.m === 1 || G.falta > tc - 0.12);
  }
  v.touching = touching;

  // Altura do quadril. Na locomoção ela sai dos pés (quem está no chão
  // sustenta o corpo, e na fase aérea ele sobe). Os gestos mudam essa altura
  // pela diferença que causam no alcance da perna de apoio — sempre a partir
  // da pose de base, antes de levar um pé até a bola: a perna que vai na bola
  // não é a de apoio, e contá-la fazia o corpo afundar a cada toque.
  // O alcance conta a perna aberta, o corpo deitado de lado e o pé inclinado
  // (ponta ou calcanhar mais baixos): sem isso, no corte e no giro um pé
  // atravessava o chão.
  // No chute, a perna que chuta está no ar: só a de apoio sustenta o corpo
  // (com a ponta do pé para baixo ela "esticava" e o corpo flutuava).
  const kx = p.kickT > 0 && v.kickOn ? p.kickFoot : -1;
  const reachOf = (o, skip = -1) => Math.max(skip === 0 ? 0 : footDrop(o, 0), skip === 1 ? 0 : footDrop(o, 1));
  const base = reachOf(L);
  let ground = Math.max(0.28, reachOf(c, kx) - c.drop + (v.locoH - base) * (1 - v.actW));
  v.hRef += (v.locoH - v.hRef) * (1 - Math.exp(-6 * dt));
  // Plantas a fazer depois de saber a altura final do quadril: [perna, frente, fora, peso].
  const plants = v.plants || (v.plants = []);
  plants.length = 0;
  if (t.fly < 0 && v.actW > 0.01 && p.action !== 'slide' && p.action !== 'stun' && !(v.lockW > 0) && !KK) {
    // Gesto em pé (drible, chute, bote) por cima de uma passada que pode estar
    // no ar: o quadril não desce abaixo da altura de corrida (menos o
    // agachamento do gesto) e a perna de apoio estica até o chão. É o que
    // impede o corpo de afundar no meio do drible.
    const floor = v.hRef - c.drop - 0.04;
    if (ground < floor) {
      const w = (kx >= 0 ? 1 : v.actW) * smooth(0, 0.18, v.kickAfter); // no chute a perna de apoio entra na hora
      // (O pé que vai à bola não é de apoio, mesmo mal tendo saído do chão.)
      const vai = (i) => rw[i] > 0.3 || kx === i || (TQ[i].m === 1 && TQ[i].q === v.nq);
      const d0 = vai(0) ? -1 : footDrop(c, 0), d1 = vai(1) ? -1 : footDrop(c, 1);
      const sup = d0 >= d1 ? 0 : 1;
      ground += (floor - ground) * w;
      if (Math.max(d0, d1) > 0) {
        const a = K.ankleAt(sup, ANK);
        plants.push([sup, clamp(a.f, -0.5, 0.6), a.s, w]);
      }
    }
  }
  // Pés travados: gestos que mexem o quadril (finta, corte, disputa, proteção)
  // não arrastam os pés. Os pés ficam na trajetória da locomoção e o quadril
  // desce o que o gesto pede, mas só até onde as pernas alcançam o chão.
  const lw = t.fly < 0 && !KK ? clamp(v.lockW || 0, 0, 1) : 0;
  if (lw > 0) {
    const F = v.feet, sr = Math.sin(c.roll);
    let H = v.locoH - c.drop;
    for (let i = 0; i < 2; i++) {
      if (rw[i] > 0.3 || i === kx) continue;
      const sg = i ? 1 : -1;
      const out = sg * (F[i].s - (sg * 0.1 + c.shift)), ff = F[i].f - c.fwdS;
      const need = Math.sqrt(Math.max(0, LMAX * LMAX - ff * ff - out * out)) + F[i].y + sg * 0.1 * sr;
      if (need < H) H -= (H - need) * F[i].wc;
    }
    ground += (Math.max(0.3, H) - ground) * lw;
  }

  // Afundo (a perna da vez esticando até a bola): o quadril desce.
  if (t.fly < 0) ground = Math.max(0.3, ground - LG.h);
  // Conduzindo, o corpo sobe e desce macio e não senta: o que faltar fica com a perna.
  if (TQ[0].q === v.nq && t.fly < 0) {
    const fora = clamp(ground - v.locoH, -0.18, 0.05);
    v.condH = v.condH === undefined ? fora : v.condH + (fora - v.condH) * (1 - Math.exp(-12 * dt));
    ground = v.locoH + v.condH;
  } else v.condH = undefined;
  const body = v.body.position;
  // Saída de um drible: o quadril parte da altura em que ele o deixou (skill.js, entrega).
  const SK = v.sk;
  if (SK && SK.dH && (p.kickT > 0 || (p.action !== 'none' && p.action !== 'skill'))) SK.dH = 0;
  if (SK && SK.hand && SK.dH !== 0 && t.fly < 0) {
    if (TQ[0].q !== v.nq) ground = v.locoH; // (os pés já são os da passada: a altura também)
    if (!SK.dH) SK.dH = { x: clamp(body.y - ground, -0.15, 0.15), v: 0 };
    ground += mola(SK.dH, 0, 16, 1, dt);
    if (Math.abs(SK.dH.x) < 1e-3 && Math.abs(SK.dH.v) < 0.01) SK.dH = 0;
  }
  // De volta ao chão depois de saltar: os joelhos cedem com a queda e o corpo sobe de novo.
  const pouso = t.fly < 0 && v.pouso;
  if (pouso) {
    ground = v.locoH; // (os pés já são os da passada: a altura também)
    pouso.x ??= clamp(body.y - ground, -0.15, 0.15);
    ground += Math.max(-0.2, mola(pouso, 0, 14, 1, dt));
    if (Math.abs(pouso.x) < 1e-3 && Math.abs(pouso.v) < 0.02) v.pouso = null;
  } else v.pouso = null;
  // Altura final do quadril.
  if (t.fly >= 0) {
    // No ar (mergulho, salto) ou levantando: a altura vem da pose, suavizada.
    const r = p.action === 'dive' || p.action === 'queda' || (v.gk && p.downT > 0) ? 60 : 22; // (a queda do goleiro já é a da gravidade)
    body.y = voando(p) || v.aq ? t.fly : body.y + (t.fly - body.y) * (1 - Math.exp(-r * dt)); // (indo na bola pelo ar a altura é exata: ele tem hora marcada com ela)
    v.airborne = true;
  } else if (pouso) body.y = ground;
  else if (v.airborne && Math.abs(body.y - ground) > 0.03) {
    body.y += (ground - body.y) * (1 - Math.exp(-22 * dt));
  } else if (v.actW > 0.02) {
    // Entrando e saindo de um gesto, a altura muda de regra: um instante de
    // suavização evita o degrau.
    body.y += (ground - body.y) * (1 - Math.exp(-40 * dt));
  } else {
    body.y = ground;
    v.airborne = false;
  }
  // Chute: a altura sai da perna de apoio (o passo longo baixa o quadril, o
  // joelho cede no contato, o corpo sobe quando passa por cima do pé).
  const rx = v.root.position.x, rz = v.root.position.z;
  if (KK && t.fly < 0) {
    supportAt(KK, KK.el, rx, rz, cy, sy, c, v.hRef - 0.01, SUP);
    const wH = smooth(0, 0.05, KK.el) * (1 - smooth(KK.tRel0, KK.D, KK.el));
    // (A regra geral, sem o piso do gesto, deixava o corpo afundar. Pousado o pé do chute, a altura é a da passada.)
    body.y = lerp(v.chutePousou ? v.locoH : Math.max(body.y, v.hRef - 0.05), SUP.H, wH);
  }
  // Pé de apoio resolvido com a altura real (com a suavização acima, resolver
  // com a altura pedida deixava o pé atravessar o chão).
  const hipY = body.y, conduz = TQ[0].q === v.nq; // (passada() rodou neste quadro)
  if (!conduz) v.pesW = 0;
  else if (t.fly < 0) pesNoLugar(hipY);
  if (KK && t.fly < 0) {
    // Pé de apoio plantado ao lado da bola (o corpo passa por cima dele).
    const s = KK.sup, S = s ? 'R' : 'L';
    // Perna que já é da passada (o apoio depois que saiu; a do chute depois que pousou): o pé fica
    // onde ela o pôs, com a altura de verdade do quadril.
    const daPassada = (i) => {
      const F = v.feet[i], X = i ? 'R' : 'L';
      K.exact(i, F.f, F.s, F.y, hipY, true);
      K.take(i, 1);
      c['an' + X] = F.pitch; c['am' + X] = F.mix;
    };
    if ((KK.run >= 0.15 || KK.anda) && (KK.solto || KK.el >= KK.tOff)) daPassada(s);
    if (SUP.w > 0) {
      // (Cinemática exata: a perna de apoio gira no quadril, hy, para o pé não girar com a pelve.)
      const LS = ankleIK(c, hipY, s, SUP.f, SUP.y, SUP.s);
      IKO.th = LS.th; IKO.kn = LS.kn; IKO.hx = LS.hx;
      K.take(s, SUP.w);
      c['an' + S] += (SUP.pitch - c['an' + S]) * SUP.w;
      c['am' + S] *= 1 - SUP.w;
    }
    if (KK.Lx !== undefined && KK.el > KK.T + 0.03) {
      // A perna do chute desce e pousa como o passo seguinte (pé parado no chão
      // até a corrida assumir): sem isso ela voltava para a corrida pelo ar.
      const K2 = KK.i ? 'R' : 'L';
      // Pé que já tocou o chão antes da hora: pousa ali mesmo (não arrasta até o ponto previsto).
      const anK = (KK.i ? v.legR : v.legL).ankle.matrixWorld.elements;
      if (KK.landEl === undefined && KK.el > KK.T + 0.06 && anK[13] < FOOT + 0.02) {
        KK.landEl = KK.el; KK.Lx = anK[12]; KK.Lz = anK[14];
      }
      const a = Math.max(smooth(KK.tLandK - 0.09, KK.tLandK, KK.el), KK.landEl === undefined ? 0 : smooth(KK.landEl, KK.landEl + 0.03, KK.el));
      if (v.chutePousou) {
        // Correndo, dali em diante ela é da passada, que a pôs no mesmo lugar (passos.js).
        daPassada(KK.i);
      } else if (a > 0) {
        // (Parado, fica plantado até o fim: a espera continua dali, kick.js.)
        const dx = KK.Lx - rx, dz = KK.Lz - rz;
        K.plantIK(KK.i, dx * cy + dz * sy, cy * dz - sy * dx, FOOT + 0.07 * (1 - a), hipY);
        K.take(KK.i, a);
        c['an' + K2] += (0.08 * (1 - a) - c['an' + K2]) * a;
        c['am' + K2] *= 1 - a;
      }
    }
    if (p.role !== 'GK' && KK.Ax !== undefined && KK.el < KK.T + 0.1) {
      // Ajuste fino no contato: a diferença entre a perna prevista e a que alcança
      // a bola com a pose real, somada com peso em volta do contato (pequena:
      // não muda a velocidade do chicote).
      const w = Math.exp(-(((KK.el - KK.T) / 0.035) ** 2));
      if (w > 0.01) {
        const L = ankleIK(c, hipY, KK.i, KK.Ax, KK.Ay, KK.Az);
        K.th[KK.i] += (L.th - KK.thC) * w; K.kn[KK.i] += (L.kn - KK.knC) * w; K.hx[KK.i] += (L.hx - KK.hxC) * w;
        // Tornozelo em relação à canela como na solução (a face do pé na bola).
        const KA = 'an' + (KK.i ? 'R' : 'L');
        c[KA] += (c.lean * 0.4 + K.th[KK.i] + K.kn[KK.i] + KK.ajC - c[KA]) * w;
      }
    }
  }
  if (lw > 0) {
    for (let i = 0; i < 2; i++) {
      if (i === kx) continue;
      const w = lw * (1 - rw[i]);
      if (w <= 0) continue;
      const F = v.feet[i];
      K.plantIK(i, F.f, F.s, F.y, hipY);
      K.take(i, w);
    }
  } else if (!conduz && kx < 0 && !KK && t.fly < 0 && v.actW > 0.02 && !plants.length && p.role !== 'GK'
    && (p.action === 'none' || p.action === 'stun' || (p.action === 'recover' && v.actFrom !== 'slide'))) {
    // Saindo de um gesto (drible, bote, finta, tropeço) com o quadril ainda na
    // altura dele: os pés vão para onde a locomoção os põe (apoio parado no chão,
    // passinho no ar), e não para onde os ângulos dela, feitos para outra altura
    // do quadril, os levariam (o pé de apoio arrastava e o passinho não subia).
    for (let i = 0; i < 2; i++) {
      // (Correndo, só o pé com peso: o do balanço segue os ângulos, que contornam a
      // outra perna. Parado, os dois: o passinho de ajuste também.)
      const F = v.feet[i], w = v.actW * (1 - rw[i]) * (v.standing ? 1 : smooth(0.4, 0.8, F.wc));
      if (w <= 0.01) continue;
      K.plantIK(i, F.f, F.s, F.y, hipY);
      K.take(i, w);
    }
    // E o pé do balanço não passa por dentro da perna de apoio (depois de um
    // giro a passada sai cruzada): fica pelo menos 15 cm para o lado dele.
    const sw = v.feet[0].wc < v.feet[1].wc ? 0 : 1;
    const A0 = K.ankleAt(0, EX0), A1 = K.ankleAt(1, EX1);
    const need = 0.15 - (A1.s - A0.s);
    if (need > 0 && Math.abs(A1.f - A0.f) < 0.35) {
      const a = sw ? A1 : A0;
      K.plantIK(sw, a.f, a.s + (sw ? need : -need), Math.max(hipY + a.y, FOOT), hipY);
      K.take(sw, Math.min(1, v.actW * 1.5) * smooth(0, 0.05, need)); // entra aos poucos: sem salto de junta
    }
  }
  for (const [i, f, s, w] of plants) {
    K.plantIK(i, f, s, FOOT, hipY);
    K.take(i, w);
  }
  // Último cuidado: nenhum tornozelo abaixo do chão. A perna que passa por
  // baixo do corpo (chute com o quadril baixo, giro) dobra o joelho em vez de
  // atravessar o gramado. (Pelo ar também: ele sai e volta do chão.)
  if (t.fly < 0 || voando(p)) {
    for (let i = 0; i < 2; i++) {
      // A cinemática inversa não conta o giro da perna (hy): mira, confere com a
      // direta e corrige o alvo pela diferença (duas voltas bastam).
      let a = K.ankleAt(i, ANK);
      if (i === kx && KK) {
        // Perna do chute: arma fora do chão, desce para o contato e, na continuação,
        // só pisa na hora do passo (mais cedo, a corrida ainda não a esperava ali e
        // o pé era arrastado). O que falta de altura vira caminho para a frente,
        // com o mesmo comprimento de perna: segue o arco, rente à grama. (Menos quanto mais
        // perto do quadril: ao passar por baixo dele o pé saltava meio metro.)
        const u = KK.el / Math.max(0.01, KK.T), post = KK.el > KK.T + 0.02;
        const min = FOOT + (u < 1 ? 0.055 * smooth(0, Math.max(0.1, 0.07 / KK.T - 1), u) * (1 - smooth(0.5, 0.85, u)) : post ? 0.06 * clamp((KK.tLandK - KK.el) / 0.07, 0, 1) : 0);
        LQ.hx = K.hx[i]; LQ.hy = c[i ? 'hyR' : 'hyL']; LQ.th = K.th[i]; LQ.kn = K.kn[i]; LQ.aj = 0; LQ.ar = 0;
        footPt(c, hipY, i, LQ, 0, 0, 0, _O);
        if (_O.y >= min - 0.002) continue;
        const l2 = (_O.x - c.fwdS) ** 2 + (hipY - _O.y) ** 2 - (hipY - min) ** 2;
        legExact(c, hipY, i, LQ, post && min > FOOT ? Math.max(_O.x, c.fwdS + Math.sqrt(Math.max(0, l2)) * smooth(0, 0.3, _O.x - c.fwdS)) : _O.x, min, _O.z);
        K.th[i] = LQ.th; K.kn[i] = LQ.kn; K.hx[i] = LQ.hx;
        continue;
      }
      if (hipY + a.y >= FOOT - 0.005) continue;
      const f0 = a.f, s0 = a.s;
      let aim = FOOT;
      for (let it = 0; it < 3; it++) {
        K.plantIK(i, f0, s0, aim, hipY);
        K.th[i] = IKO.th; K.kn[i] = IKO.kn; K.hx[i] = IKO.hx;
        a = K.ankleAt(i, ANK);
        const err = FOOT - (hipY + a.y);
        if (err < 0.002) break;
        aim += err;
      }
    }
  }
  return K;
}

// Chuteira fora da bola, com a pose final das pernas (depois de stanceFix).
// A bola é da simulação e não se mexe: quem se ajusta é a perna. A chuteira
// (6 cm atrás a 20 cm à frente do tornozelo, ±4,5 cm de altura, ±5,5 cm de lado,
// inclinada como o pé e girada com a perna) que entra na bola sai pelo caminho
// mais curto, até ficar rente; no toque (perna levada à bola) ela para encostada.
// Fora do chute (kick.js). Nos dribles do catálogo vale só para o pé que o plano
// já devolveu à corrida (saída, recepção) e nunca no pé do toque; nos movimentos
// de base (BASE_SK), sempre. Bola rápida passando pelo pé não puxa a perna.
const BALL_R = 0.11, LQ = { th: 0, kn: 0, hx: 0, hy: 0, aj: 0, ar: 0 };
const _O = new THREE.Vector3(), _X = new THREE.Vector3(), _Y = new THREE.Vector3(), _Z = new THREE.Vector3();
const BASE_SK = new Set(['conducao', 'conducao_curta', 'toque_longo', 'mudanca_ritmo', 'parada', 'protecao', 'arrasto']);

// Ângulos da perna i como o esqueleto vai desenhá-la (rig.js: poseRig e groundBoots), em LQ.
function legLQ(v, K, c, i, rwi) {
  const S = i ? 'R' : 'L';
  LQ.th = K.th[i]; LQ.kn = K.kn[i]; LQ.hx = K.hx[i]; LQ.hy = c['hy' + S];
  // (Sola nivelada de lado perto do chão: groundBoots; vale a do quadro anterior.)
  LQ.ar = (i ? v.legR : v.legL).ankle.rotation.x;
  const shin = K.tl + LQ.th + LQ.kn, an = c['an' + S];
  const pw = an + (shin - 0.3 - an) * clamp(c['am' + S], 0, 1);
  LQ.aj = pw + ((v.touchPit ? v.touchPit[i] : 0.05) - pw) * rwi - shin; // (no toque o pé chega na inclinação dele)
}

// Canela e pé de cada perna (joelho, tornozelo, ponta), no referencial do corpo.
const SEGS = [[new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]];
function legSegs(v, K, c, hipY, i, rwi) {
  legLQ(v, K, c, i, rwi);
  const o = SEGS[i], aj = clamp(LQ.aj, -1.2, 0.5), ar = LQ.ar;
  LQ.ar = 0; // (o joelho não depende do giro lateral do pé)
  footPt(c, hipY, i, LQ, SHIN * Math.sin(aj), SHIN * Math.cos(aj), 0, o[0]);
  LQ.ar = ar;
  footPt(c, hipY, i, LQ, 0, 0, 0, o[1]);
  footPt(c, hipY, i, LQ, 0.2, -0.03, 0, o[2]);
  return o;
}
// Distância entre os segmentos p1q1 e p2q2; _c1 e _c2 ficam com os pontos mais próximos.
const _d1 = new THREE.Vector3(), _d2 = new THREE.Vector3(), _r = new THREE.Vector3(), _c1 = new THREE.Vector3(), _c2 = new THREE.Vector3();
function segSeg(p1, q1, p2, q2) {
  _d1.subVectors(q1, p1); _d2.subVectors(q2, p2); _r.subVectors(p1, p2);
  const a = _d1.dot(_d1), e = _d2.dot(_d2), f = _d2.dot(_r), cc = _d1.dot(_r), b = _d1.dot(_d2), den = a * e - b * b;
  let s = den > 1e-9 ? clamp((b * f - cc * e) / den, 0, 1) : 0;
  let t = e > 1e-9 ? (b * s + f) / e : 0;
  if (t < 0) { t = 0; s = a > 1e-9 ? clamp(-cc / a, 0, 1) : 0; } else if (t > 1) { t = 1; s = a > 1e-9 ? clamp((b - cc) / a, 0, 1) : 0; }
  _c1.copy(p1).addScaledVector(_d1, s); _c2.copy(p2).addScaledVector(_d2, t);
  return _c1.distanceTo(_c2);
}
// Pernas que se encostam com a bola no pé (o pé do arrasto voltando por trás da
// outra perna, a passada cruzada na saída de um toque): a perna livre (a de
// menos peso; empatadas, a que a passada tem no ar) afasta o tornozelo no plano
// do chão até canela e pé ficarem a ~4 cm da outra perna. O pé com peso não anda.
function legsApart(v, K, c, hipY, rw, GW) {
  const F = v.feet, G = v.gaitTmp;
  const i = F[0].wc < F[1].wc - 0.05 ? 0 : F[1].wc < F[0].wc - 0.05 ? 1 : G && G[0].st && !G[1].st ? 1 : 0;
  const w = (1 - clamp(F[i].wc, 0, 1)) * (1 - clamp(rw[i], 0, 1)) * GW[i];
  if (w <= 0.01) return;
  for (let it = 0; it < 3; it++) {
    const A = legSegs(v, K, c, hipY, i, rw[i]), B = legSegs(v, K, c, hipY, 1 - i, rw[1 - i]);
    let best = 9, bx = 0, bz = 0;
    for (let a = 0; a < 2; a++) {
      for (let b = 0; b < 2; b++) {
        const d = segSeg(A[a], A[a + 1], B[b], B[b + 1]);
        if (d < best) { best = d; bx = _c1.x - _c2.x; bz = _c1.z - _c2.z; }
      }
    }
    if (best >= 0.05) return;
    let hn = Math.hypot(bx, bz);
    if (hn < 1e-3) { bx = 0; bz = i ? 1 : -1; hn = 1; }
    const push = (0.05 - best) * 1.5 * w, af = A[1].x, as = A[1].z, ay = A[1].y;
    K.plantIK(i, af, as, ay, hipY);
    const t0 = IKO.th, k0 = IKO.kn, h0 = IKO.hx;
    K.plantIK(i, af + bx / hn * push, as + bz / hn * push, ay, hipY);
    K.th[i] += IKO.th - t0; K.kn[i] += IKO.kn - k0; K.hx[i] += IKO.hx - h0;
  }
}
// Nenhum pé anda, em relação ao corpo, mais depressa do que uma perna consegue. O
// toque de emergência, o bote que se adianta e a troca de um gesto por outro o
// levavam a até 1 m num quadro só; ele chega um ou dois quadros depois, sem saltar.
export function limitaPes(v, K, dt, ball, alpha, hasBall) {
  const p = v.p, c = K.c, R = v.root.position, hipY = v.body.position.y, L = v.peL || (v.peL = { x: R.x, z: R.z, on: false, P: [new THREE.Vector3(), new THREE.Vector3()] });
  const F = v.peFalta || (v.peFalta = [0, 0]), pulou = !L.on || Math.hypot(R.x - L.x, R.z - L.z) > Math.max(0.4, 14 * dt); // (reposto no campo)
  L.x = R.x; L.z = R.z; L.on = dt > 0;
  const drible = v.sk && v.sk.on && v.sk.cheio && !(v.sk.wOut >= 0.999); // (o plano dele já é contínuo, e na puxada para cima o pé vai como num chute)
  const pe = (i, o) => { legLQ(v, K, c, i, v.reachW[i]); return footPt(c, hipY, i, LQ, 0, 0, 0, o); };
  for (let i = 0; i < 2; i++) {
    pe(i, _O);
    const q = L.P[i], d = pulou ? 0 : _O.distanceTo(q), max = (drible || voando(p) || (p.kickT > 0 && v.kickOn && p.kickFoot === i) ? VCHUTE : VMAX) * dt;
    F[i] = 0;
    if (d > max) {
      F[i] = d - max;
      _O.lerpVectors(q, _O, max / d);
      legExact(c, hipY, i, LQ, _O.x, _O.y, _O.z);
      K.th[i] = LQ.th; K.kn[i] = LQ.kn; K.hx[i] = LQ.hx;
    }
    q.copy(_O);
  }
  // (Parado no caminho, ele pode ter ficado onde a bola passa.)
  if (F[0] > 0 || F[1] > 0) { ballGuard(v, K, ball, alpha, hasBall); pe(0, L.P[0]); pe(1, L.P[1]); }
  // Tornozelos no mundo, como ficaram desenhados, e a velocidade deles: o próximo gesto parte daqui.
  const a = -v.root.rotation.y, cy = Math.cos(a), sy = Math.sin(a), k = pulou ? 0 : 0.5;
  if (!v.ankW) { v.ankW = [{}, {}]; v.ankV = [{}, {}]; }
  for (let i = 0; i < 2; i++) {
    const q = L.P[i], o = v.ankW[i], u = v.ankV[i], x = R.x + q.x * cy - q.z * sy, z = R.z + q.x * sy + q.z * cy;
    if (pulou) { u.x = p.vx; u.y = 0; u.z = p.vz; } else if (dt > 0) { u.x += ((x - o.x) / dt - u.x) * k; u.y += ((q.y - o.y) / dt - u.y) * k; u.z += ((z - o.z) / dt - u.z) * k; }
    o.x = x; o.y = q.y; o.z = z;
  }
}
export function ballGuard(v, K, ball, alpha, hasBall) {
  const p = v.p, BO = v.ballOut || (v.ballOut = [0, 0]);
  BO[0] = BO[1] = 0; // quanto cada pé saiu da bola neste quadro (a trava da locomoção pisa onde ele está)
  // No chute: o pé que chuta não passa por dentro da bola, nem ao recuar para o
  // balanço nem atrás dela depois do contato (no passe curto ele segue mais rápido
  // que ela). O de apoio, só enquanto dá o último passo.
  const kk = v.kk, post = p.kickT > 0 && !!kk && kk.on && v.kickOn && p.kickKind !== 'throw';
  if (!K || (chutando(v) && !post) || v.airborne || v.throwing || (p.role === 'GK' && hasBall)) return;
  if (p.action === 'slide' || p.action === 'dive' || !(v.target.fly < 0)) return;
  // Dribles do catálogo: o plano manda no pé enquanto o tem (modo cheio) e
  // no pé do toque; o que ele já devolveu à corrida (saída, recepção) é guardado.
  const GW = v.bgW || (v.bgW = [1, 1]);
  GW[0] = GW[1] = 1;
  if (post) GW[kk.sup] = (kk.solto ? !kk.released : kk.el < Math.min(kk.tLand, kk.T)) ? 1 : 0; // (o de apoio, enquanto passa por ela)
  const sk = v.sk;
  if (sk && sk.on && !BASE_SK.has(sk.id)) {
    const plan = sk.cheio && !(sk.wOut >= 0.999);
    for (let i = 0; i < 2; i++) {
      const fo = sk.foot[i];
      GW[i] = (plan ? 0 : 1) * (1 - (fo && fo.touch ? clamp(fo.wT, 0, 1) : 0));
    }
    if (GW[0] <= 0.01 && GW[1] <= 0.01) return;
  }
  const by = ball.py + (ball.y - ball.py) * alpha;
  if (by > (post ? 1.2 : 0.45)) return;
  const dx = ball.px + (ball.x - ball.px) * alpha - v.root.position.x, dz = ball.pz + (ball.z - ball.pz) * alpha - v.root.position.z;
  if (dx * dx + dz * dz > (post ? 2 : 1)) return; // (no chute a perna vai esticada atrás dela)
  // (Com a bola dominada vale sempre: ela anda com o jogador.)
  const wv = hasBall || post ? 1 : 1 - smooth(3, 6, Math.hypot(ball.vx - p.vx, ball.vz - p.vz));
  if (wv <= 0) return;
  const yaw = lerpAngle(p.pFacing, p.facing, alpha) + v.spinYaw, cy = Math.cos(yaw), sy = Math.sin(yaw);
  const bf = dx * cy + dz * sy, bs = cy * dz - sy * dx;
  const c = K.c, hipY = v.body.position.y, rw = v.reachW;
  // Velocidade da bola em relação ao corpo.
  const wx = ball.vx - p.vx, wz = ball.vz - p.vz, vf = wx * cy + wz * sy, vs = cy * wz - sy * wx, rv = Math.hypot(vf, vs, ball.vy);
  if (!post) legsApart(v, K, c, hipY, rw, GW);
  for (let i = 0; i < 2; i++) {
    if (GW[i] <= 0.01) continue;
    const M = rw[i] > 0.3 || post ? 0 : 0.008;
    for (let it = 0; it < 2; it++) {
      // Chuteira com a cinemática do esqueleto (kick.js: footPt), no referencial do corpo.
      legLQ(v, K, c, i, rw[i]);
      footPt(c, hipY, i, LQ, 0, 0, 0, _O);
      footPt(c, hipY, i, LQ, 1, 0, 0, _X).sub(_O); footPt(c, hipY, i, LQ, 0, 1, 0, _Y).sub(_O); footPt(c, hipY, i, LQ, 0, 0, 1, _Z).sub(_O);
      const ef = bf - _O.x, ey = by - _O.y, es = bs - _O.z, ay = _O.y;
      const lx = ef * _X.x + ey * _X.y + es * _X.z, ly = ef * _Y.x + ey * _Y.y + es * _Y.z, lz = ef * _Z.x + ey * _Z.y + es * _Z.z;
      let nx = lx - clamp(lx, -0.06, 0.2), ny = ly - clamp(ly, -0.045, 0.045), nz = lz - clamp(lz, -0.055, 0.055);
      const d = Math.hypot(nx, ny, nz);
      let push;
      if (post && kk.name !== 'voleio-lado' && kk.hit && kk.released && i === kk.i && rv > 1 && (d < BALL_R || kk.recuo > 0)) {
        // Depois do contato a bola sai na frente: o pé que ia mais rápido que ela
        // fica atrás, na linha em que ela vai (e não ao lado, abrindo a perna).
        // (No voleio de lado ela corre ao longo do pé: por ali ele recuava 25 cm num quadro; sai pelo lado mais perto.)
        const ux = (vf * _X.x + ball.vy * _X.y + vs * _X.z) / rv, uy = (vf * _Y.x + ball.vy * _Y.y + vs * _Y.z) / rv, uz = (vf * _Z.x + ball.vy * _Z.y + vs * _Z.z) / rv;
        let r = 0;
        for (; r < 0.45; r += 0.01) {
          const x = lx + ux * r, y = ly + uy * r, z = lz + uz * r;
          if (Math.hypot(x - clamp(x, -0.06, 0.2), y - clamp(y, -0.045, 0.045), z - clamp(z, -0.055, 0.055)) >= BALL_R) break;
        }
        // (Quando ela se afasta o pé volta ao balanço aos poucos: solto de uma vez, saltava 30 cm.)
        kk.recuo = r = Math.max(r, (kk.recuo || 0) - 6 * (v.dtQ || 0));
        legExact(c, hipY, i, LQ, _O.x - vf / rv * r, Math.max(Math.min(ay, FOOT), ay - ball.vy / rv * r), _O.z - vs / rv * r);
        K.th[i] = LQ.th; K.kn[i] = LQ.kn; K.hx[i] = LQ.hx; BO[i] += r;
        break;
      }
      if (d > 1e-4) { push = BALL_R + M - d; nx /= d; ny /= d; nz /= d; }
      else {
        // Centro da bola dentro da chuteira: sai pela face mais próxima.
        const o = [0.2 - lx, lx + 0.06, 0.045 - ly, ly + 0.045, 0.055 - lz, lz + 0.055];
        let j = 0;
        for (let q = 1; q < 6; q++) if (o[q] < o[j]) j = q;
        nx = j === 0 ? 1 : j === 1 ? -1 : 0; ny = j === 2 ? 1 : j === 3 ? -1 : 0; nz = j === 4 ? 1 : j === 5 ? -1 : 0;
        push = BALL_R + M + o[j];
      }
      // No toque (perna levada à bola) a chuteira que ficou a poucos cm encosta nela.
      if (push <= 0.001) {
        if (!(rw[i] > 0.5) || push < -0.04 || push > -0.002) break;
        push *= smooth(0.5, 0.9, rw[i]);
      }
      // Bola por cima da chuteira, no chão: não há como descer; o pé sai de lado (ou para trás).
      if (push > 0 && ny > 0.3 && ay < FOOT + 0.08) {
        const rh = Math.sqrt(Math.max(0, (BALL_R + M) ** 2 - Math.max(0, ly - 0.045) ** 2)), qx = lx - clamp(lx, -0.06, 0.2), qz = lz - clamp(lz, -0.055, 0.055), dh = Math.hypot(qx, qz);
        ny = 0;
        if (dh > 1e-4) { nx = qx / dh; nz = qz / dh; push = Math.max(0, rh - dh); } else {
          const a = 0.2 - lx, b = 0.055 - Math.abs(lz);
          nx = a < b ? 1 : 0; nz = a < b ? 0 : Math.sign(lz) || 1; push = rh + Math.min(a, b);
        }
      }
      push *= wv * GW[i];
      // n aponta da chuteira para a bola: o pé anda ao contrário (de volta ao corpo).
      const df = -push * (nx * _X.x + ny * _Y.x + nz * _Z.x), ds = -push * (nx * _X.z + ny * _Y.z + nz * _Z.z);
      let dy = -push * (nx * _X.y + ny * _Y.y + nz * _Z.y);
      // (Pé que a bola tira do chão sai por cima da grama, não arrastado de lado: passos.js o solta.)
      const solta = v.plant[i].ar ? rw[i] < 0.05 : rw[i] < 0.3 && push > 0.005 && !v.standing && v.plant[i].t > PISA_MIN / 2;
      if (!post && push > 0 && solta) dy = Math.max(dy, FOOT + ALTO - ay);
      else if (ay + dy < FOOT) dy = Math.max(dy, Math.min(0, FOOT - ay));
      legExact(c, hipY, i, LQ, _O.x + df, ay + dy, _O.z + ds);
      K.th[i] = LQ.th; K.kn[i] = LQ.kn; K.hx[i] = LQ.hx;
      BO[i] += Math.abs(push);
    }
  }
}

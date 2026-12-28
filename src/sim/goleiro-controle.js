// Goleiro na mão do jogador. Ele agarrou a bola (ou vai bater o tiro de meta) e o time tem
// quem mande: o controle passa a ele, e a bola só sai quando o jogador quiser.
//
//   direcional   anda com a bola na mão, sem sair da área (no tiro de meta, só vira o corpo)
//   passe        rola ou lança com a mão para quem está na direção; segurando, mais longe
//   lançamento   solta e chuta mirando um companheiro; segurando, mais longe
//   chute        chutão para a frente: vai mais longe e cai onde cair, de quem chegar
//   profundidade põe a bola no chão (p.gkPes) e joga com os pés, como qualquer um
//
// Com a bola no chão ele não a pega mais com a mão até outro jogador tocar nela, e o
// adversário pode tirá-la: por isso a simulação pergunta naMao(p) (util.js), não p.role.
// Quem não tem humano no comando repõe sozinho (keeper.js, distribute).
//
// p.gkSolta: s que faltam do gesto de pôr a bola no chão · p.gkBt, p.gkBtT: botão guardado
// enquanto ele ainda está caído ou se levantando · p.gkAndou: já se mexeu com ela na mão.
import { Math } from '../core/mat.js';
import { BALL, RUA, SOLO, KEEPER_AI as K } from '../config.js';
import { ALCANCE, BOXW, BOX, GHW, HL, QUADRA } from './campo.js';
import { clamp, smoothstep } from './util.js';
import { attackDir } from './sides.js';
import { repoeSozinho } from './keeper.js';

// A cada passo, antes dos comandos: a bola passou por outro pé, ou o jogo parou: as mãos valem de novo.
export function pesDoGoleiro(m) {
  for (let T = 0; T < 2; T++) {
    const p = m.keeper(T);
    if (p && p.gkPes && (m.owner === p ? !!m.deadBall : m.lastTouch !== p || !!m.deadBall)) p.gkPes = false;
  }
}

// O humano da vez controla o goleiro. true: o passo dele está resolvido; false: segue como
// um jogador de linha (bola no chão, ou o controle já voltou para outro).
export function comandaGoleiro(m, input, dt) {
  const p = m.controlled;
  if (m.owner !== p) {
    // Com os pés, a bola que ele adiantou ainda é dele.
    const dele = p.gkPes && !m.owner && m.lastTouch === p && !(p.kickT > 0) && Math.hypot(m.ball.x - p.x, m.ball.z - p.z) < 3;
    if (!dele) devolve(m, p);
    return false;
  }
  if (p.gkPes) return false;
  m.charge = 0; m.buf = null; m.skillQueued = 0; m.skillCmd = null; m.autoSwitchPending = false;
  p.close = false; p.jockey = false; p.shield = false; p.kickHold = 0; p.gkClaim = '';
  const meta = m.deadBall === 'goalkick';
  p.gkMode = meta ? 'goalkick' : 'hold';
  if (p.holdT === 0) { p.gkAndou = false; p.gkBt = ''; } // (setOwner: acabou de pegá-la)
  p.holdT += dt;

  const len = Math.min(1, Math.hypot(input.moveX, input.moveZ)), moving = len > 0.02, dir = attackDir(p.team);
  const ax = moving ? input.moveX / Math.hypot(input.moveX, input.moveZ) : Math.cos(p.facing);
  const az = moving ? input.moveZ / Math.hypot(input.moveX, input.moveZ) : Math.sin(p.facing);
  p.wishX = moving ? ax * len : 0; p.wishZ = moving ? az * len : 0;

  // (O aperto que era o bote do zagueiro, no instante em que ele a agarrou, não a joga fora.)
  const bt = p.holdT < K.gkSurdo ? '' : input.passPressed ? 'pass' : input.throughPressed ? 'through'
    : input.lobPressed && !input.switchPressed ? 'lob' : input.shootPressed ? 'shoot' : '';
  if (bt) { p.gkBt = bt; p.gkBtT = 0; } else if (p.gkBt && (p.gkBtT += dt) > K.gkGuarda) p.gkBt = '';

  if (p.busy) return true; // (caído ou se levantando com ela: updateAction)
  if (p.kick) {
    m.steer(p, 0, 0, 0, dt);
    if (p.kick.hold) m.updateHold(p, input, dt, ax, az, moving);
    return true;
  }
  if (p.gkCatchFly > 0 || p.gkSolta > 0) { m.steer(p, 0, 0, 0, dt); return true; }

  if (moving) p.gkAndou = true;
  if (meta) {
    m.steer(p, 0, 0, 0, dt);
    m.faceAng(p, moving ? Math.atan2(az, ax) : p.gkAndou ? p.facing : dir === 1 ? 0 : Math.PI, dt, 0.7);
  } else if (moving) {
    const [vx, vz] = naArea(p, dir, ax, az, len * (input.sprint ? K.gkAnda[1] : K.gkAnda[0])), v = Math.hypot(vx, vz);
    m.steer(p, vx, vz, v, dt);
    if (v < 0.3) m.faceAng(p, Math.atan2(az, ax), dt, 0.7); // na linha da área: para, mas ainda olha para lá
  } else {
    m.steer(p, 0, 0, 0, dt);
    if (!p.gkAndou) m.faceAng(p, dir === 1 ? 0 : Math.PI, dt); // de frente para o campo, até ele mandar
  }

  const b = p.gkBt, t0 = b ? p.gkBtT : 0;
  if (b) {
    p.gkBt = '';
    if (b === 'shoot') chutao(m, p, ax, az, moving, dir);
    else if (b === 'through' && !meta) poeNoChao(m, p);
    else m.humanKick(p, b === 'lob' ? 'lob' : 'pass', b === 'through' ? { ...input, passHeld: input.throughHeld } : input, ax, az, moving, t0);
    if (p.kick) m.events.push({ type: 'gkRelease', team: p.team, id: p.id, to: p.kick.mate ? p.kick.mate.id : -1, how: b === 'pass' ? 'throw' : b === 'lob' ? 'kick' : 'punt', quick: false });
    return true;
  }
  // Largou o controle: a bola não fica com ele para sempre. No campo ele a põe no chão, e aí
  // ela está em jogo para todos; o tiro de meta e a quadra têm a regra deles.
  const fim = QUADRA ? RUA.espera : meta ? (m.users.length > 1 ? SOLO.takeWait : Infinity) : K.gkSegura;
  if (p.holdT > fim) { if (QUADRA || meta) repoeSozinho(m, p); else poeNoChao(m, p); }
  return true;
}

// A bola saiu dele e não foi a um companheiro: o controle vai a quem está mais perto de onde ela
// vai estar.
function devolve(m, p) {
  const P = m.ballPath();
  let k = 0;
  if (!m.owner) while (k < P.n - 1 && !(P.y[k] < 1 && k > 6)) k++;
  const q = m.owner ? m.livrePerto(p.team, m.ball.x, m.ball.z) : m.livrePerto(p.team, P.x[k], P.z[k]);
  if (q) m.controlled = q;
}

// Com a bola na mão ele não sai da área: perto da linha, só anda para onde ainda há chão, e
// chega nela freando. Devolve [vx, vz].
function naArea(p, dir, ax, az, v) {
  let vx = ax * v, vz = az * v;
  const M = 0.75, lado = QUADRA ? GHW + BOX * 0.6 : BOXW;
  const x = p.x * dir + HL, sx = vx * dir;
  const teto = (folga) => Math.sqrt(2 * 5 * Math.max(0, folga));
  if (sx > 0) vx = dir * Math.min(sx, teto(BOX - M - x)); else vx = -dir * Math.min(-sx, teto(x - 0.6));
  vz = Math.sign(vz) * Math.min(Math.abs(vz), teto(vz > 0 ? lado - M - p.z : lado - M + p.z));
  return [vx, vz];
}

// Chutão: para a frente, mais longe que o lançamento, e sem dono.
function chutao(m, p, ax, az, moving, dir) {
  const rumo = moving && ax * dir > 0.2 ? Math.atan2(az, ax * dir) : 0;
  const a = clamp(rumo, -0.7, 0.7) + (m.rng() - 0.5) * 2 * K.gkChutaoAbre;
  const [d0, d1] = K.gkChutao, d = (d0 + (d1 - d0) * m.rng() + (m.attr(p, 'kicking') - 0.5) * 10) * ALCANCE;
  const P = m.inPitch(p.x + dir * Math.cos(a) * d, p.z + Math.sin(a) * d, 2);
  m.queueKick(p, 'lob', (ox, oz) => m.lobToPoint(p, ox, oz, P.x, P.z, K.gkChutaoElev));
}

// ---------- a bola da mão para o chão ----------
// Ele se curva e as mãos a descem à frente do corpo; perto do chão ela sai delas rolando
// devagar, e daí em diante é bola no pé.
const DESCE = 0.62; // parte do gesto em que ela ainda está nas mãos
function poeNoChao(m, p) { p.gkSolta = K.gkSolta; m.steer(p, 0, 0, 0, 0); }

export function soltaBola(m, p, dt) {
  const b = m.ball, u = 1 - p.gkSolta / K.gkSolta, fx = Math.cos(p.facing), fz = Math.sin(p.facing);
  p.gkSolta -= dt;
  if (u < DESCE) {
    const k = smoothstep(0, DESCE, u + dt / K.gkSolta), f = 0.3 + 0.25 * k, y = 1.05 + (K.gkSoltaY - 1.05) * k;
    const lim = 7 * dt, passo = (v) => clamp(v, -lim, lim);
    const dx = passo(p.x + fx * f - b.x), dy = passo(y - b.y), dz = passo(p.z + fz * f - b.z);
    b.x += dx; b.y += dy; b.z += dz; b.vx = dx / dt; b.vy = dy / dt; b.vz = dz / dt;
    return;
  }
  if (!p.gkPes) { p.gkPes = true; b.vx = p.vx + fx * 0.9; b.vz = p.vz + fz * 0.9; b.vy = 0; p.tp = null; }
  b.decel = BALL.dribbleDecel;
  b.step(dt);
  if (p.gkSolta <= 0) { p.gkSolta = 0; m.protectT = Math.max(m.protectT, 0.15); }
}

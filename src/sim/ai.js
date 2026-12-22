// IA de time: cada jogador sem controle humano escolhe um papel por tick —
// goleiro, dono da bola, receptor do passe, quem vai na bola, ou posição tática.
// A leitura do goleiro mora em keeper.js e a do time (bloco, linha, pressão,
// postura) em tactics.js; aqui fica a escolha do papel e a ligação.
import { PITCH, PLAYER, AI_PLAY as AP, SIM_DT, SOLO } from '../config.js';
import { clamp, distPointSeg, turnToward } from './util.js';
import { attackDir } from './sides.js';
import { goalkeeper } from './keeper.js';
import { updateTactics, anchorOf, pressing, postureOf, senseOf, tacState, fnOf, seenBall, standOff } from './tactics.js';
import { SKILLS, escolherDribleIA, vontadeDeDriblar, janelaEm, anguloRelativo } from './skills.js';
import { easyPace } from './offball.js';

const HL = PITCH.halfLength, HW = PITCH.halfWidth, GHW = PITCH.goalHalfWidth;

export function updateAI(m, p, dt) {
  p.close = false; p.jockey = false; p.shield = false;
  if (p.busy || p.sentOff) return;
  // Chutou parado: termina o gesto no lugar antes de sair (kicks.js, kickLock).
  if (p.kickLock > 0 && m.owner !== p) { m.steer(p, 0, 0, 0, dt); return; }
  if (p.wall) { m.steer(p, 0, 0, 0, dt); m.face(p, m.ball.x, m.ball.z, dt); return; } // barreira: espera a cobrança
  if (p.role === 'GK') return goalkeeper(m, p, dt);
  if (m.owner === p) {
    // Passe ou chute armado na corrida: segue no mesmo passo até a bola sair. (Parar
    // um instante ao decidir, frear ou virar deixava a bola ir embora do pé.)
    const x = p.x, z = p.z;
    if (!p.kick || m.deadBall) onBall(m, p, dt);
    if (p.kick && !m.deadBall && p.action === 'none' && p.x === x && p.z === z) {
      // (Parado com a bola fora do alcance do pé: vai até ela; esperando no lugar, o
      // passe era armado e desfeito para sempre.)
      const longe = Math.hypot(m.ball.x - p.x, m.ball.z - p.z) > PLAYER.footReach;
      if (longe && (p.kick.still || p.speed < PLAYER.kickStillSpeed)) m.steerTo(p, m.ball.x, m.ball.z, PLAYER.jogSpeed, dt);
      else if (p.kick.still || p.speed < PLAYER.kickStillSpeed) m.steer(p, 0, 0, 0, dt);
      else { p.tvx = p.vx; p.tvz = p.vz; p.x += p.vx * dt; p.z += p.vz * dt; p.facing = turnToward(p.facing, Math.atan2(p.vz, p.vx), PLAYER.turnRate * dt); }
    }
    return;
  }

  if (m.passTarget === p && !m.owner) {
    // Cruzamento: corre para o ponto onde a bola vai cair, chegando junto com ela.
    const ca = m.crossAim;
    if (ca && ca.id === p.id && m.ball.y > 0.5) return m.steerTo(p, ca.x, ca.z, PLAYER.sprintSpeed, dt);
    const t = m.intercept(p);
    return m.steerTo(p, t.x, t.z, PLAYER.sprintSpeed, dt);
  }

  if (m.chasers[p.team] === p) {
    const o = m.owner;
    if (!o) {
      // Cruzamento adversário: vai disputar com quem vai cabecear, colado nele
      // e do lado do gol (não adivinha a trajetória para chegar antes sozinho).
      const ca = m.crossAim;
      // (Cruzamento sem companheiro marcado: id -1, não há quem marcar.)
      const cq = ca && ca.id >= 0 ? m.players[ca.id] : null;
      if (cq && m.ball.y > 0.5 && cq.team !== p.team) {
        const gx = -attackDir(p.team) * HL;
        const dx = gx - ca.x, dz = -ca.z, d = Math.hypot(dx, dz) || 1;
        return m.steerTo(p, ca.x + dx / d * 0.7, ca.z + dz / d * 0.7, PLAYER.sprintSpeed, dt);
      }
      const t = m.intercept(p);
      return m.steerTo(p, t.x, t.z, PLAYER.sprintSpeed, dt);
    }
    // Carreira de jogador: os companheiros defendem de verdade; se o jogador já
    // está em cima do lance e mais perto, este só cerca e fecha a passagem.
    if (m.lock && p.team === 0 && !p.helpPress && onIt(m, p, o)) return contain(m, p, o, dt);
    if (p.team === 1 || m.demo || m.lock || p.helpPress) return defendOwner(m, p, o, dt);
    // Companheiro do humano que vai na bola: cerca e só dá o bote quando a hora
    // é boa e o humano não está chegando (o bote principal é dele).
    return defendOwner(m, p, o, dt, 'mate');
  }
  // Pressão do companheiro (finesse segurado sem a bola): vai em cima de quem tem a bola.
  if (p.helpPress && m.owner && m.owner.team !== p.team) return defendOwner(m, p, m.owner, dt);
  // Gatilho de pressão (tactics.js): o segundo homem também vai na bola, mas só
  // cerca e fecha a saída; o bote fica com o primeiro (botes demais travavam o jogo).
  if (p.tacPress && m.owner && m.owner.team !== p.team) return contain(m, p, m.owner, dt);

  // Desmarque em curso (pedido pelo humano com LB ou pela IA): pique até o ponto
  // do desmarque, mas até o passe sair fica em condição de jogo: chega na linha
  // e corre junto dela (o passe para ele já é o ramo do receptor, lá em cima).
  if (p.runT > 0) {
    const dir = attackDir(p.team), lim = m.offLine[p.team] - AP.runOnside;
    let tx = p.runX, tz = p.runZ;
    if (tx * dir > lim) tx = lim * dir;
    const d = Math.hypot(tx - p.x, tz - p.z);
    return m.steerTo(p, tx, tz, d > 2.5 ? PLAYER.sprintSpeed : PLAYER.jogSpeed, dt);
  }
  // Vem buscar (RB do humano ou a IA): para numa linha de passe livre perto de
  // quem tem a bola, de frente para ela.
  if (p.callT > 0) {
    const d = Math.hypot(p.callX - p.x, p.callZ - p.z);
    if (p.aiMove ? d > 0.4 : d > 1.2) {
      p.aiMove = true;
      m.steerTo(p, p.callX, p.callZ, d > 6 ? PLAYER.sprintSpeed : d > 2.5 ? PLAYER.jogSpeed : PLAYER.walkSpeed * 1.4, dt);
    } else { p.aiMove = false; m.steer(p, 0, 0, 0, dt); }
    if (d < 3) m.face(p, m.ball.x, m.ball.z, dt);
    return;
  }
  // Marcação: colado no adversário, do lado do gol. Acompanha no ritmo dele.
  if (p.mark) {
    const t = markSpot(m, p, p.mark);
    const d = Math.hypot(t.x - p.x, t.z - p.z);
    m.steerTo(p, t.x, t.z, d > 3 ? PLAYER.sprintSpeed : Math.max(PLAYER.jogSpeed, p.mark.speed + 1), dt);
    if (d < 1.2) m.face(p, m.ball.x, m.ball.z, dt);
    return;
  }

  const a = settle(m, p, p.cover ? coverSpot(m, p) : p.support ? supportSpot(m, p) : anchorOf(m, p));
  const d = Math.hypot(a.x - p.x, a.z - p.z);
  // Só sai do lugar se estiver longe da posição, e para quando chega: sem isso
  // o jogador fica dando passinhos a cada movimento da bola. O ritmo depende
  // da distância: anda, trota ou dá um pique. Cobertura e apoio seguem a bola
  // de perto (tolerância menor).
  const loose = p.cover || p.support ? 1.0 : 2.2;
  if (p.aiMove ? d > 0.5 : d > loose) {
    p.aiMove = true;
    let sp = d > 12 ? PLAYER.sprintSpeed : d > 4 ? PLAYER.jogSpeed : PLAYER.walkSpeed;
    // Recompondo (a bola ficou atrás dele, com o adversário): corrida de verdade.
    // Desmarque recém-escolhido (tactics.js, burstT): arranca.
    if (d > AP.recoverDist && m.possessionTeam() !== p.team && (p.x - m.ball.x) * attackDir(p.team) > 3) sp = PLAYER.sprintSpeed;
    else if (p.burstT > 0 && d > 1.5) sp = PLAYER.sprintSpeed;
    // Longe do lance, sem pressa; mas com a bola quem tem de chegar à frente dela vai.
    const go = m.possessionTeam() === p.team && (a.x - m.ball.x) * attackDir(p.team) > -4;
    m.steerTo(p, a.x, a.z, go ? sp : easyPace(m, p, d, sp), dt);
  } else {
    p.aiMove = false;
    m.steer(p, 0, 0, 0, dt);
    m.face(p, m.ball.x, m.ball.z, dt);
  }
}

// O lugar pedido muda aos saltos (troca de função, de lado, de espaço livre). O
// alvo dele desliza até lá (AP.settle*), partindo de para onde ele já ia: sem
// isto o jogador invertia a corrida de um passo para o outro, 13 vezes por minuto.

function settle(m, p, a) {
  if (m.tick - (p.goalTick ?? -9) > 1) { p.goalX = p.x + p.vx * 0.3; p.goalZ = p.z + p.vz * 0.3; }
  p.goalTick = m.tick;
  const poss = m.possessionTeam() === p.team, k = SIM_DT / (SIM_DT + (poss ? AP.settleAtt : AP.settleDef));
  // Com a bola, cada um no seu espaço: o lugar foge de companheiro perto e, mais
  // ainda, de quem tem a bola (na área quem manda são os lugares do cruzamento).
  let ax = a.x, az = a.z;
  if (poss && !m.deadBall && a.x * attackDir(p.team) < HL - 20) {
    for (const q of m.players) {
      if (q.team !== p.team || q === p || q.role === 'GK' || q.sentOff) continue;
      const dx = a.x - q.x, dz = a.z - q.z, d = Math.hypot(dx, dz), R = q === m.owner ? AP.spaceOwner : AP.space;
      if (d < R && d > 0.1) { ax += dx / d * (R - d) * 0.6; az += dz / d * (R - d) * 0.6; }
    }
    az = clamp(az, -HW + 1.5, HW - 1.5);
  }
  p.goalX += (ax - p.goalX) * k; p.goalZ += (az - p.goalZ) * k;
  return { x: p.goalX, z: p.goalZ };
}

// ---------- plano do time (uma vez por passo) ----------
// Sem a bola: um pressiona (chaser), o segundo faz a cobertura (se quem sai é
// zagueiro, o outro zagueiro cobre), os atacantes perigosos ganham marcador
// individual, e a linha de zaga se move junta.
// Com a bola: um companheiro dá o apoio curto, um vem buscar quando quem tem a
// bola é pressionado (callShort), e um por vez faz o desmarque em profundidade
// (runCue). O humano pede os dois com LB e RB no toque (humanCues).
export function planTeams(m, dt) {
  humanCues(m);
  for (const T of [0, 1]) {
    const poss = m.possessionTeam() === T;
    const pt = !m.owner ? m.passTarget : null;
    for (const p of m.players) {
      if (p.team !== T) continue;
      p.mark = null; p.cover = false; p.support = false; p.call = false; p.tacPress = false;
      if (p.burstT > 0) p.burstT -= dt;
      if (p.runT > 0) {
        p.runT -= dt;
        if (!poss || p.runT <= 0 || p === m.owner) endRun(m, p);
      } else if (p.runCue) endRun(m, p);
      if (p.callT > 0) {
        p.callT -= dt;
        // Acaba se ele recebeu, se o tempo passou ou se o passe foi para outro.
        if (!poss || p.callT <= 0 || p === m.owner || (pt && pt !== p)) endShort(p);
      } else if (p.callShort) endShort(p);
    }
    updateTactics(m, T, dt); // bloco, linha, gatilhos de pressão, postura (tactics.js)
    if (poss) planAttack(m, T); else planDefense(m, T);
  }
}

function endRun(m, p) {
  if (p.runT > 0 || p.runCue) p.runCd = 4 + m.rng() * 4;
  p.runT = 0; p.runCue = false;
  if (!p.callShort) p.cueHuman = false;
}
function endShort(p) {
  p.callT = 0; p.callShort = false;
  if (!p.runCue) p.cueHuman = false;
}

// LB / RB no toque com a bola no pé do humano (input.js manda cueRun e
// cueShort só no toque, sem outro botão no meio): o companheiro mais indicado
// na direção do analógico (neutro: o mais perto à frente, ou o mais perto)
// faz a corrida em profundidade ou vem buscar. Com o chute carregando, nada.
function humanCues(m) {
  const c = m.controlled, inp = m.input;
  if (m.demo || !c || !inp || (!inp.cueRun && !inp.cueShort)) return;
  if (m.owner !== c || c.kick || m.charge > 0 || inp.shootHeld || c.sentOff) return;
  const ax = inp.moveX || 0, az = inp.moveZ || 0, al = Math.hypot(ax, az);
  const aim = al > 0.3 ? [ax / al, az / al] : null;
  if (inp.cueRun) { const q = pickCue(m, c, aim, 'run'); if (q) startRun(m, q, c, true); }
  if (inp.cueShort) { const q = pickCue(m, c, aim, 'short'); if (q) startShort(m, q, c, true); }
}

// O jogador da carreira está no lance: de pé, perto de quem tem a bola e mais
// perto que p.
function onIt(m, p, o) {
  const h = m.controlled;
  if (!h || h.busy || m.soloAway() > 0.5) return false;
  const d = Math.hypot(h.x - o.x, h.z - o.z);
  return d < 4.5 && d < Math.hypot(p.x - o.x, p.z - o.z) + 0.5;
}

// ---------- pedidos do jogador da carreira (solo.js) ----------
// p tem a bola e o jogador pediu: atende se dá, na hora. A confiança (nota do
// jogo) diz quanto risco o time aceita por ele. Enquanto não dá, segue jogando
// virado para o lado dele; o motivo da recusa fica no pedido. true: atendeu.
function answerAsk(m, p) {
  const a = m.ask, h = m.controlled;
  if (!a || !h || p.team !== h.team || a.age < SOLO.hear || !m.ballInReach(p) || m.deadBall === 'penalty') return false;
  const dir = attackDir(p.team), trust = m.soloTrust();
  const no = (why, bad = false) => { a.why = why; a.bad = bad; return false; };
  const yes = () => {
    if (!p.kick) return false;
    m.ask = null;
    m.events.push({ type: 'ask', ok: true, kind: a.kind, id: h.id, by: p.id });
    return true;
  };
  if (a.kind === 'shoot') {
    const dGoal = Math.hypot(dir * HL - p.x, p.z);
    if (dGoal > SOLO.shootMax * (0.75 + 0.35 * trust) || Math.abs(p.z) > 19) return no('longe', dGoal > SOLO.shootMax * 1.3);
    if (faceGoal(m, p, dGoal)) return no('girando');
    aiShoot(m, p, dGoal, false);
    return yes();
  }
  const d = Math.hypot(h.x - p.x, h.z - p.z), off = h.x * dir > m.offLine[p.team] + 0.3;
  if (m.deadBall === 'throwin' && d > m.throwRange(p) * 0.9) return no('longe');
  if (off && m.deadBall !== 'throwin' && m.deadBall !== 'corner') return no('impedido', true);
  if (a.kind === 'through') {
    if (d < 5 || d > 45) return no('longe');
    const pt = m.throughPoint(p, h, m.ball.x, m.ball.z);
    if (pt && pt.margin > 0.1 - 0.6 * trust && (pt.x - h.x) * dir > 1) { m.throughTo(p, h); return yes(); }
    return no('marcado', !pt || pt.margin < -1);
  }
  if (a.kind === 'lob') {
    if (d < 11 || d > 55) return no(d < 11 ? 'perto' : 'longe');
    if (m.inAttackBox(h) && Math.abs(p.z) > 11) m.crossTo(p, h); else m.lobTo(p, h);
    return yes();
  }
  if (d < 2.5 || d > 38) return no('longe', d > 45);
  const L = laneTo(m, p, h);
  if (L.open < SOLO.askOpen - SOLO.askTrust * trust || L.race < SOLO.askRace - 0.3 * trust) return no('marcado', L.open < 0.4);
  m.passTo(p, h);
  return yes();
}

// Quem atende ao pedido: na direção pedida (ou sem direção, o mais perto à
// frente para a corrida e o mais perto para o apoio), com preferência pela função.
const CUE_FN = {
  run: { ST: 0.7, W: 0.6, AM: 0.35, WM: 0.3, WB: 0.25, CM: 0.1, FB: 0.05, DM: -0.6, CB: -1.5 },
  short: { CM: 0.35, DM: 0.35, AM: 0.3, WM: 0.15, W: 0.1, FB: 0.1, WB: 0.1, ST: 0, CB: -0.2 },
};
function pickCue(m, c, aim, kind, skip = null) {
  const dir = attackDir(c.team), W = CUE_FN[kind];
  let best = null, bs = -Infinity;
  for (const q of m.players) {
    if (q.team !== c.team || q === c || q === skip || q.role === 'GK' || q.sentOff || q.busy || q.wall) continue;
    const vx = q.x - c.x, vz = q.z - c.z, d = Math.hypot(vx, vz) || 0.01;
    if (d > (kind === 'run' ? 45 : 35)) continue;
    let s = W[fnOf(m, q)] ?? 0;
    if (aim) {
      // Na direção do analógico; sem ninguém no cone, o mais alinhado com ela.
      const cos = (vx * aim[0] + vz * aim[1]) / d;
      s += cos * 3 - d * 0.03 - (cos < 0.35 ? 3 : 0);
    } else if (kind === 'run') {
      // O mais perto à frente (quem está atrás só se não houver ninguém na frente).
      const fwd = vx * dir;
      s += -d * 0.07 + Math.min(fwd, 15) * 0.02 - (fwd < -3 ? 2 + (-fwd - 3) * 0.1 : 0);
    } else s += -d * 0.08;
    if (s > bs) { bs = s; best = q; }
  }
  return best;
}

// Corrida em profundidade: ponta nas costas do lateral (em diagonal para
// dentro), lateral por fora, centroavante entre dois zagueiros, meia pelo meio.
// O alvo fica além da linha; até o passe sair ele corre até ela (updateAI).
function startRun(m, q, o, human) {
  const T = q.team, dir = attackDir(T), line = m.offLine[T], f = fnOf(m, q);
  const side = Math.sign(q.z) || 1;
  let tz;
  if (f === 'W' || f === 'WM') tz = side * clamp(Math.abs(q.z) - 7, 9, 18);
  else if (f === 'FB' || f === 'WB') tz = side * (HW - 4);
  else if (f === 'ST') tz = channelZ(m, T, dir, line, q.z);
  else tz = q.z * 0.6 + (o.z - q.z) * 0.1;
  const tx = Math.min(HL - 7, line + 8 + m.rng() * 6);
  q.runT = q.runDur = human ? AP.cueRunTime : AP.aiRunTime;
  q.runX = tx * dir; q.runZ = clamp(tz, -HW + 3, HW - 3);
  q.runCue = true; q.cueHuman = !!human;
  q.callT = 0; q.callShort = false;
  m.events.push({ type: 'run', team: T, id: q.id, cue: true, human: !!human });
}

// Espaço entre dois defensores da última linha mais perto de z0 (mundo).
function channelZ(m, T, dir, line, z0) {
  const zs = [];
  for (const d of m.players) if (d.team !== T && d.role !== 'GK' && !d.sentOff && Math.abs(d.x * dir - line) < 6) zs.push(d.z);
  zs.sort((a, b) => a - b);
  let best = z0 * 0.5, bd = Infinity;
  for (let i = 1; i < zs.length; i++) {
    if (zs[i] - zs[i - 1] < 4) continue;
    const mid = (zs[i - 1] + zs[i]) / 2, d = Math.abs(mid - z0);
    if (d < bd) { bd = d; best = mid; }
  }
  return best;
}

// Vem buscar: para a uns cueShortDist m de quem tem a bola, numa linha livre,
// partindo da direção em que ele está (laneSpot).
function startShort(m, q, o, human) {
  q.callT = AP.cueShortTime; q.callShort = true; q.cueHuman = !!human;
  q.runT = 0; q.runCue = false;
  q.laneKey = null;
  const t = laneSpot(m, q, o, AP.cueShortDist, Math.atan2(q.z - o.z, q.x - o.x), 'call' + o.id);
  q.callX = t.x; q.callZ = t.z;
  m.events.push({ type: 'callShort', team: q.team, id: q.id, human: !!human });
}

// Ponto a R m de quem tem a bola (o), numa linha de passe livre: ângulos em
// volta de a0 (rumo de o até ele, fixado na primeira chamada de cada key). Reavalia a cada
// 0,25 s e prefere o ângulo de antes (não fica trocando de lado); o ponto
// acompanha quem tem a bola entre uma avaliação e outra.
const LANE_A = [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.4, -1.4];
function laneSpot(m, p, o, R, a0, key) {
  const T = p.team, dir = attackDir(T), lim = m.offLine[T] - 0.8;
  if (p.laneKey !== key || m.time >= (p.laneNext || 0)) {
    const fresh = p.laneKey !== key;
    if (fresh) { p.laneKey = key; p.laneA0 = a0; p.laneDa = 0; }
    p.laneNext = m.time + 0.25;
    let best = p.laneDa, bs = -Infinity;
    for (const da of LANE_A) {
      const a = p.laneA0 + da, x = o.x + Math.cos(a) * R, z = o.z + Math.sin(a) * R;
      let s = -Math.abs(da) * 0.6 + (!fresh && da === p.laneDa ? 0.5 : 0);
      if (Math.abs(z) > HW - 1.5 || Math.abs(x) > HL - 1.5) s -= 4;
      if (x * dir > lim) s -= 3;
      let lane = 5, mo = 8;
      for (const q of m.players) {
        if (q.sentOff || q === p || q === o) continue;
        if (q.team !== T) {
          mo = Math.min(mo, Math.hypot(q.x - x, q.z - z));
          lane = Math.min(lane, distPointSeg(q.x, q.z, o.x, o.z, x, z));
        } else if (q.role !== 'GK') {
          // Companheiro ali (ou indo para ali, se ele também veio buscar): dois no mesmo espaço.
          const dq = q.callT > 0 ? Math.hypot(q.callX - x, q.callZ - z) : Math.hypot(q.x - x, q.z - z);
          if (dq < 8) s -= (8 - dq) * 0.7;
        }
      }
      s += Math.min(lane, 4) * 0.6 + Math.min(mo, 6) * 0.3 - (lane < AP.cueShortLane ? 2 : 0);
      if (s > bs) { bs = s; best = da; }
    }
    p.laneDa = best;
  }
  const a = p.laneA0 + p.laneDa;
  const x = Math.min((o.x + Math.cos(a) * R) * dir, lim) * dir;
  return { x, z: clamp(o.z + Math.sin(a) * R, -HW + 2, HW - 2) };
}

function pressedBy(m, o, r) {
  for (const q of m.players) {
    if (q.team === o.team || q.sentOff || q.role === 'GK') continue;
    if (Math.hypot(q.x - o.x, q.z - o.z) < r) return true;
  }
  return false;
}

function planDefense(m, T) {
  const st = tacState(m, T), dir = attackDir(T), gx = -dir * HL;
  const b = m.ball, ch = m.chasers[T], human = m.demo ? null : m.controlled;
  const free = (p) => p.team === T && p.role !== 'GK' && p !== ch && p !== human && !p.busy;
  // Cobertura: o mais perto da bola depois de quem pressiona, se estiver do
  // lado do gol. Zagueiro que sai para o combate: o outro zagueiro cobre. Quem
  // já cobria continua, a não ser que outro fique bem mais perto.
  const chCB = ch && fnOf(m, ch) === 'CB';
  let cover = null, cd = Infinity;
  for (const p of m.players) {
    if (!free(p) || p.x * dir > b.x * dir + 2) continue;
    let d = Math.hypot(p.x - b.x, p.z - b.z);
    if (d > 22) continue;
    if (chCB && fnOf(m, p) === 'CB') d -= 6;
    if (p.id === st.coverId) d -= 2;
    if (d < cd) { cd = d; cover = p; }
  }
  st.coverId = cover ? cover.id : -1;
  if (cover) cover.cover = true;
  // Gatilho de pressão: quem cobria vira o segundo homem na bola.
  if (cover && m.owner && m.owner.team !== T && pressing(m, T)) { cover.cover = false; cover.tacPress = true; }
  // Ameaças: atacantes sem a bola perto do nosso gol, o mais perigoso primeiro.
  // O alvo de um cruzamento vem antes de todos.
  const threats = [];
  for (const q of m.players) {
    if (q.team === T || q.role === 'GK' || q === m.owner || q.sentOff) continue;
    const dg = Math.hypot(q.x - gx, q.z);
    if (dg < AP.markRange) threats.push({ q, s: dg - (m.crossAim && m.crossAim.id === q.id ? 100 : 0) - (q.runT > 0 ? 6 : 0) });
  }
  threats.sort((a, c) => a.s - c.s);
  let n = 0;
  for (const { q } of threats) {
    if (n >= AP.markMax) break; // marcação individual nos mais perigosos; o resto guarda zona
    let best = null, bd = q.runT > 0 || m.crossAim ? 26 : 18;
    for (const p of m.players) {
      if (!free(p) || p.cover || p.mark) continue;
      const d = Math.hypot(p.x - q.x, p.z - q.z) + (p.role === 'FW' ? 8 : 0);
      if (d < bd) { bd = d; best = p; }
    }
    if (best) { best.mark = q; n++; }
  }
}

// Peso de cada função no desmarque em profundidade da IA.
const RUN_W = { ST: 1, W: 1, AM: 0.5, WM: 0.4, WB: 0.3, FB: 0.15, CM: 0.15 };

function planAttack(m, T) {
  const st = tacState(m, T);
  const o = m.owner && m.owner.team === T ? m.owner : null;
  const dir = attackDir(T), line = m.offLine[T];
  const human = m.demo ? null : m.controlled;
  let running = null, calling = null;
  for (const p of m.players) {
    if (p.team !== T) continue;
    if (p.runT > 0) { running = p; p.call = p.x * dir <= line; }
    if (p.callT > 0) { calling = p; p.call = true; }
  }
  if (!o || o.role === 'GK') { if (calling) endShort(calling); return; }
  // Quem veio buscar acompanha quem tem a bola, sempre numa linha livre.
  if (calling) {
    const t = laneSpot(m, calling, o, AP.cueShortDist, calling.laneA0 ?? 0, 'call' + o.id);
    calling.callX = t.x; calling.callZ = t.z;
  }
  const orx = o.x * dir;
  // Apoio para a tabela: o mais perto de quem tem a bola (meias e atacantes;
  // lateral só se estiver perto). Só troca de apoio com folga.
  let sup = null, sd = 25;
  for (const p of m.players) {
    if (p.team !== T || p === o || p === human || p.runT > 0 || p.callT > 0 || p.role === 'GK' || p.sentOff || p.busy) continue;
    const f = fnOf(m, p);
    if (f === 'CB') continue;
    let d = Math.hypot(p.x - o.x, p.z - o.z);
    if ((f === 'FB' || f === 'WB') && d > 14) continue;
    if (p.id === st.supId) d -= 3;
    if (d < sd) { sd = d; sup = p; }
  }
  st.supId = sup ? sup.id : -1;
  if (sup) sup.support = true;
  // Vem buscar: quem tem a bola está pressionado (ou vai cobrar o lateral).
  // Companheiros do humano fazem isso sozinhos, mas menos.
  if (!calling && st.shortCd <= 0 && (o.setPiece === 'throwin' || pressedBy(m, o, AP.aiShortPress))) {
    const own = o === human;
    st.shortCd = own ? AP.mateShortCd : AP.aiShortCd;
    if (!own || m.rng() < AP.mateShortChance) {
      const q = pickCue(m, o, null, 'short', sup);
      if (q) startShort(m, q, o, false);
    }
  }
  // Desmarque em profundidade: um por vez, de quem está em condição de jogo e
  // tem espaço nas costas da zaga. Começa com a bola no pé de quem pode lançar.
  // ~1 tentativa a cada 2 s; perdendo no fim, mais; ganhando, quase nenhuma
  // (tactics.js); companheiros do humano, menos.
  const rate = AP.runRate * (1 + 0.7 * postureOf(m, T)) * (human && human.team === T && !m.lock ? AP.runMateRate : 1);
  if (running || orx < -20 || m.deadBall || m.rng() > rate) return;
  let best = null, bs = -Infinity;
  for (const p of m.players) {
    if (p.team !== T || p === o || p === human || p === sup || p.callT > 0 || p.runCd > 0 || p.busy || p.sentOff) continue;
    const f = fnOf(m, p), w = RUN_W[f];
    if (!w) continue;
    if ((f === 'FB' || f === 'WB') && Math.sign(p.z) !== Math.sign(o.z)) continue; // lateral só sobe pelo lado da bola
    const rx = p.x * dir;
    if (rx > line - 0.2 || rx < orx - 10 || Math.hypot(p.x - o.x, p.z - o.z) > 40) continue;
    const s = w + m.rng() * 1.5 - Math.abs(rx - line) * 0.1;
    if (s > bs) { bs = s; best = p; }
  }
  if (best) startRun(m, best, o, false);
}

// Lugar do marcador: entre o atacante e o gol, um pouco puxado para a bola.
function markSpot(m, p, q) {
  const gx = -attackDir(p.team) * HL;
  let vx = gx - q.x, vz = -q.z;
  const vl = Math.hypot(vx, vz) || 1;
  let bx = m.ball.x - q.x, bz = m.ball.z - q.z;
  const bl = Math.hypot(bx, bz) || 1;
  // Perto do gol, colado; mais longe, a uns 2-3 m (dá para fechar no domínio sem
  // ficar na linha do passe e roubar tudo antes do toque).
  const k = clamp(vl * 0.09, 1.2, 3.2) + (m.lock && q === m.controlled ? m.soloSlack() * SOLO.slack[m.levels[p.team]] : 0);
  return { x: q.x + vx / vl * k + bx / bl * 0.2 + q.vx * 0.2, z: q.z + vz / vl * k + bz / bl * 0.2 + q.vz * 0.2 };
}

// Cobertura: atrás de quem pressiona, entre a bola e o gol, fechando o meio.
// A bola vista com atraso (tactics.js): o toque de condução não faz a cobertura tremer.
function coverSpot(m, p) {
  seenBall(m, p);
  const gx = -attackDir(p.team) * HL, b = { x: p.seeX, z: p.seeZ };
  const vx = gx - b.x, vz = -b.z, vl = Math.hypot(vx, vz) || 1;
  const k = Math.min(7, vl * 0.5);
  return { x: b.x + vx / vl * k, z: (b.z + vz / vl * k) * 0.85 };
}

// Apoio: ao lado e um pouco atrás de quem tem a bola, numa linha de passe
// livre (laneSpot procura o ângulo livre e não fica trocando de lado).
function supportSpot(m, p) {
  const o = m.owner, dir = attackDir(p.team);
  if (!o) return anchorOf(m, p);
  const side = Math.abs(o.z) > 10 ? -Math.sign(o.z) : Math.sign(p.z - o.z) || 1;
  return laneSpot(m, p, o, 9.3, Math.atan2(side * 9, -dir * 2.5), 'sup' + o.id);
}

// Marcação de quem tem a bola: chega correndo pelo lado do gol e, perto, cerca
// (de frente, passos laterais) esperando a bola sair do pé para dar o bote.
// Se o adversário passa embalado, larga o cerco e corre junto (ombro a ombro).
function defendOwner(m, p, o, dt, tackle = true) {
  // Goleiro com a bola na mão: não se encosta nele (o bote no goleiro virava
  // gol de rebote); espera a uns metros, do lado do campo, a reposição.
  if (o.role === 'GK') {
    const k = AP.aiGkGap / (Math.hypot(o.x, o.z) || 1);
    return m.steerTo(p, o.x - o.x * k, o.z - o.z * k, PLAYER.jogSpeed, dt);
  }
  // Pressão baixa pedida pelo técnico: no campo deles só cerca de longe.
  const held = o === m.controlled && m.heldT > AP.heldFrom[m.levels[p.team]]; // humano parado com a bola: vai nele
  const away = held ? 0 : standOff(m, p.team);
  if (away > 0 && !p.helpPress) {
    const s = m.jockeySpot(p, o, away);
    m.steerTo(p, s.x, s.z, PLAYER.jogSpeed, dt); m.face(p, m.ball.x, m.ball.z, dt);
    return;
  }
  const L = m.levelOf(p.team);
  const d = Math.hypot(o.x - p.x, o.z - p.z), os = o.speed;
  const coming = os < 1 || (o.vx * (p.x - o.x) + o.vz * (p.z - o.z)) > 0.4 * os * d;
  // lag: a IA reage ao movimento de quem tem a bola com atraso (mudança de rumo
  // abre espaço; é o que dá chance ao drible).
  const lx = -o.vx * L.lag, lz = -o.vz * L.lag;
  if (d > 4.2) {
    const s = m.jockeySpot(p, o, 1.2);
    m.steerTo(p, s.x + lx, s.z + lz, PLAYER.sprintSpeed * L.press, dt);
  } else if (os > PLAYER.jockeySpeed + 0.3 && !coming) {
    // Embalado passando por ele: corre colado, do lado do gol, ombro a ombro.
    const gx = -attackDir(p.team) * HL;
    const ux = o.vx / os, uz = o.vz / os;
    let nx = -uz, nz = ux;
    if (nx * (gx - o.x) + nz * (-o.z) < 0) { nx = -nx; nz = -nz; }
    // Ganhando o ombro, entra na frente e vai na bola.
    if (p.duel && p.duelWin > 0.2) m.steerTo(p, m.ball.x + o.vx * 0.1, m.ball.z + o.vz * 0.1, PLAYER.sprintSpeed * L.press, dt);
    else m.steerTo(p, o.x + nx * 0.8 + o.vx * 0.12, o.z + nz * 0.8 + o.vz * 0.12, PLAYER.sprintSpeed * L.press, dt);
  } else {
    const s = m.jockeySpot(p, o, L.jockeyDist);
    if (held) { // dá a volta até a frente da bola e entra
      const bx = m.ball.x - o.x, bz = m.ball.z - o.z, bl = Math.hypot(bx, bz) || 1;
      m.steerTo(p, o.x + bx / bl * 1.4, o.z + bz / bl * 1.4, PLAYER.jogSpeed, dt); m.face(p, m.ball.x, m.ball.z, dt);
    } else m.jockeyMove(p, o, (s.x + lx - p.x) * 3, (s.z + lz - p.z) * 3, dt, L.assist);
  }
  if (tackle) aiTackle(m, p, o, L, tackle === 'mate');
}

// Hora do bote: prevê onde bola e adversário vão estar quando o pé chegar e só
// entra se a bola estiver longe do pé dele (com a folga do nível). O nível
// também decide quanto a IA enxerga essa hora e quanto entra fora de hora.
// mate: companheiro do humano (menos botes, só na hora boa, nunca fora de hora).
function aiTackle(m, p, o, L, mate = false) {
  if (p.tackleCd > 0 || p.busy || o.role === 'GK') return;
  const b = m.ball, db = Math.hypot(b.x - p.x, b.z - p.z);
  if (db > 2.3) return;
  if (o === m.controlled && m.heldT > AP.heldFrom[m.levels[p.team]]) {
    if (db < 1.5 && m.rng() < AP.heldRate) go(m, p, L, 'block', mate);
    return;
  }
  // Passe ou chute já armado: a bola sai em ~0,1 s, menos do que ele leva para
  // reagir; só de vez em quando estava entrando naquela hora.
  if (o.kick && m.rng() > AP.aiKickBite) return;
  if (mate && !mateMayTackle(m, p, o)) return;
  // Embalado vindo de frente para cima dele: a bola vai à frente do pé e o
  // corpo plantado na frente toma (quem conduz em pique tem de desviar ou driblar).
  const os = o.speed, head = os > AP.aiHeadOnSpeed
    && (o.vx * (p.x - o.x) + o.vz * (p.z - o.z)) > 0.8 * os * Math.hypot(p.x - o.x, p.z - o.z);
  const block = o.shield || o.close || head || (db < 1.7 && m.rng() < L.block * 0.1);
  const style = block ? 'block' : 'poke';
  const reach = block ? PLAYER.blockReach : PLAYER.pokeReach;
  const t = Math.max(0, db - reach) / (block ? PLAYER.blockSpeed : PLAYER.tackleSpeed) + (block ? PLAYER.blockWind : 0);
  if (t > 0.3) return;
  // Drible em curso: a leitura do drible decide (dribbleTackle).
  if (o.action === 'skill' && o.sk) {
    if (dribbleTackle(m, p, o, L, t, mate)) go(m, p, L, style, mate);
    return;
  }
  const bx = b.x + b.vx * t * 0.85, bz = b.z + b.vz * t * 0.85, ox = o.x + o.vx * t, oz = o.z + o.vz * t;
  const margin = Math.hypot(bx - ox, bz - oz) - m.tackleWindowFor(p, o, style);
  const read = mate ? L.read * AP.aiMateRead : L.read;
  // Correndo junto (ombro a ombro) com quem conduz embalado: a bola vai à frente
  // do pé e o bote de lado entra com menos folga.
  const side = os > AP.aiHeadOnSpeed && !head && Math.abs((o.vx * (p.x - o.x) + o.vz * (p.z - o.z)) / (os * (Math.hypot(p.x - o.x, p.z - o.z) || 1))) < 0.5;
  if ((margin > L.margin + (mate ? AP.aiMateMargin : 0) - (side ? AP.aiSideMargin : 0) && o.touchT < PLAYER.touchAnim - 0.1 && m.rng() < read)
    || (head && t < 0.12 && m.rng() < read * AP.aiHeadOn)
    || (!mate && m.rng() < L.rash)) go(m, p, L, style, mate);
}

function go(m, p, L, style, mate) {
  m.startTackle(p, 'tackle', style);
  p.tackleCd = L.tackleCd;
  if (mate) m.aiMateCd = m.time + AP.aiMateCd;
}

// Leitura do drible (docs/dribles.md, seção 7). Quem lê bem (desarme alto,
// nível difícil) espera a finta passar e só entra se o pé vai chegar com o
// drible na janela vulnerável (o pé de quem dribla longe da bola); na janela
// protegida, nunca. Quem lê mal vai no primeiro movimento, uma vez por drible,
// e costuma entrar na janela protegida: é driblado.
function dribbleTackle(m, p, o, L, t, mate) {
  const S = o.sk;
  const lei = clamp(0.6 * m.attr(p, 'tackling') + L.aiDribRead, 0, 1);
  if (p.aiBitSk !== S) {
    p.aiBitSk = S; // a mordida no primeiro movimento é sorteada uma vez por drible
    if (!mate && o.skillT < 0.25 && m.rng() < L.aiBite * (1 - lei)) return true;
  }
  const w = janelaEm(S.def, o.skillT + t, { tempo: S.opts.tempo, protecao: S.prot });
  if (w === 'protegido') return false;
  if (w === 'vulneravel') return m.rng() < lei * (mate ? 0.25 : 0.6);
  // Fora das janelas: só quem lê bem arrisca, e pouco.
  return m.rng() < lei * lei * 0.08;
}

// Companheiro do humano: só um bote a cada tanto no time, e nunca com o humano
// chegando perto da bola (o bote é dele).
function mateMayTackle(m, p, o) {
  if (m.time < (m.aiMateCd || 0)) return false;
  const h = m.controlled;
  if (h && h !== p && !h.busy && Math.hypot(h.x - o.x, h.z - o.z) < AP.aiMateHuman) return false;
  return true;
}

// Fecha o caminho do gol sem dar o bote (o terceiro homem na pressão).
// Mas se ele está na frente (do lado do gol) e o primeiro ficou para trás, o
// bote passa a ser dele: sem isso quem passava do primeiro corria livre até a área.
function contain(m, p, o, dt) {
  const back = -attackDir(p.team);
  const front = (p.x - o.x) * back > AP.aiCoverFront;
  const ch = m.chasers[p.team];
  const chBehind = !ch || ch === p || ch.busy || (ch.x - o.x) * back < 0;
  defendOwner(m, p, o, dt, front && chBehind && Math.hypot(p.x - o.x, p.z - o.z) < 4);
}

function nearestOpponent(m, p) {
  let best = null, bd = Infinity;
  for (const q of m.players) {
    if (q.team === p.team || q.sentOff) continue;
    const d = Math.hypot(q.x - p.x, q.z - p.z);
    if (d < bd) { bd = d; best = q; }
  }
  return { opp: best, dist: bd };
}

const PASS_U = [0.3, 0.6, 1];

// Linha do passe de p para mate: open = folga até o adversário mais perto dela
// (m); race = quanto a bola chega antes de quem a cortaria (s, negativo: perde).
function laneTo(m, p, mate) {
  const d = Math.hypot(mate.x - p.x, mate.z - p.z) || 0.01;
  let open = Infinity, race = Infinity;
  for (const q of m.players) {
    if (q.team === p.team || q.sentOff) continue;
    // O jogador humano domina de mais longe e corta sem tempo de reação: a
    // linha perto dele precisa de mais folga (o nível decide quanto a IA sabe disso).
    const hq = q === m.controlled && !m.demo ? AP.aiHumanReach * senseOf(m, p.team) : 0;
    // Folga pedida ao longo da linha: perto de quem passa a bola passa antes de
    // o marcador reagir, então só bloqueia quem está na frente, quase na linha
    // (antes qualquer um a < 2,5 m do portador fechava todas as linhas, porque a
    // distância ao segmento inclui o ponto de saída).
    const along = ((q.x - p.x) * (mate.x - p.x) + (q.z - p.z) * (mate.z - p.z)) / d;
    const need = clamp(0.6 + along * 0.35, 0.6, 2.5);
    open = Math.min(open, distPointSeg(q.x, q.z, p.x, p.z, mate.x, mate.z) - hq + (2.5 - need));
    // Corrida até a linha do passe: em cada ponto dela, quem chega antes da
    // bola (~12 m/s de média, mais o armar do passe) corta; no fim, chega no
    // recebedor junto com a bola (a passada até o pé conta).
    for (const u of PASS_U) {
      const x = p.x + (mate.x - p.x) * u, z = p.z + (mate.z - p.z) * u;
      const tq = Math.max(0, Math.hypot(q.x - x, q.z - z) - (u < 1 ? 0.9 : 1.3) - hq) / 7.5 + (hq ? 0 : 0.12);
      race = Math.min(race, tq - (u * d / 12 + 0.1));
    }
  }
  return { open, race };
}

// Quanto o jogador da carreira está esquecido (1 em idleFull s sem tocar, até 2).
const forgotten = (m) => (m.controlled ? clamp((m.soloIdle() - SOLO.idleFrom) / (SOLO.idleFull - SOLO.idleFrom), 0, 2) * (1 - m.soloAway()) : 0);

// Os companheiros procuram o jogador da carreira esquecido: passe para qualquer
// lado se a linha está livre; esquecido de vez, também a bola pelo alto. true: foi.
function seekSolo(m, p, dir) {
  const h = m.controlled, fg = forgotten(m);
  if (!fg || m.rng() >= SOLO.idleRate * fg || h.x * dir > m.offLine[p.team]) return false;
  const d = Math.hypot(h.x - p.x, h.z - p.z), L = laneTo(m, p, h);
  if (d > 4 && d < 36 && L.open > 2.5 - 0.6 * fg && L.race > -0.1 - 0.25 * fg) { m.passTo(p, h); return true; }
  if (fg < 1 || d < 16 || d > 48) return false;
  for (const q of m.players) if (q.team !== p.team && !q.sentOff && Math.hypot(q.x - h.x, q.z - h.z) < 4.5 - fg) return false;
  m.lobTo(p, h);
  return true;
}

// post: postura do time (tactics.js); ganhando no fim aceita tocar mais para trás.
function bestPass(m, p, post = 0) {
  const dir = attackDir(p.team);
  let best = null, bs = -Infinity;
  for (const mate of m.players) {
    if (mate.team !== p.team || mate === p || mate.role === 'GK' || mate.sentOff) continue;
    const d = Math.hypot(mate.x - p.x, mate.z - p.z);
    if (d < 6 || d > 34) continue;
    const forward = (mate.x - p.x) * dir;
    if (forward < -15 + Math.min(0, post) * 12) continue;
    if (mate.x * dir > m.offLine[p.team] + 0.3) continue; // impedido
    const { open, race } = laneTo(m, p, mate);
    // Carreira de jogador: quem está há muito sem tocar na bola é procurado.
    const solo = m.lock && mate === m.controlled, fg = solo ? forgotten(m) : 0, gone = solo ? m.soloAway() : 0;
    if (gone >= 1) continue;
    if (open < 2.5 - 0.4 * fg) continue; // com marcação individual a linha precisa de mais folga
    // Recebedor que o adversário alcança antes da bola: a bola chega com o
    // marcador em cima (quem lê o jogo evita; o nível pesa a leitura).
    const sense = senseOf(m, p.team);
    if (race < -0.5 + 0.4 * sense) continue;
    // Quem pede a bola (tabela, desmarque) tem preferência.
    const s = Math.min(open, 8) + forward * AP.passForward + m.rng() + ((mate.call || mate.runT > 0) && open > 3 ? 1.5 : 0)
      + Math.min(0, race) * 4 * sense + fg * SOLO.idleBonus - gone * 5
      // Perto da área: quem está de frente para o gol, em posição de chutar.
      + (Math.abs(mate.z) < 13 && Math.hypot(dir * HL - mate.x, mate.z) < 23 ? AP.passShot : 0);
    if (s > bs) { bs = s; best = mate; }
  }
  return best;
}

// Companheiro em desmarque, recém-arrancado e ainda em condição de jogo, com o
// caminho do passe livre: é a hora do passe em profundidade.
function runnerFor(m, p) {
  const dir = attackDir(p.team);
  for (const mate of m.players) {
    if (mate.team !== p.team || mate.runT <= 0 || (mate.runDur || 0) - mate.runT > AP.runFresh) continue;
    if (mate.x * dir > m.offLine[p.team] - 0.6) continue;
    const d = Math.hypot(mate.x - p.x, mate.z - p.z);
    if (d < 6 || d > 38) continue;
    let open = Infinity;
    for (const q of m.players) if (q.team !== p.team) open = Math.min(open, distPointSeg(q.x, q.z, p.x, p.z, mate.runX, mate.runZ));
    if (open > 1.6) return mate;
  }
  return null;
}

// Alvo do cruzamento: companheiro na área, em condição de jogo, o mais livre.
function crossTarget(m, p) {
  const dir = attackDir(p.team);
  let best = null, bs = -Infinity;
  for (const mate of m.players) {
    if (mate.team !== p.team || mate === p || mate.role === 'GK' || m.absent(mate)) continue;
    // Na área ou chegando nela (entre a marca do pênalti e a meia-lua).
    if (mate.x * dir < HL - 21 || Math.abs(mate.z) > 13) continue;
    if (mate.x * dir > m.offLine[p.team] + 0.3) continue;
    if (Math.hypot(mate.x - p.x, mate.z - p.z) < 8) continue;
    let open = 6;
    for (const q of m.players) if (q.team !== p.team) open = Math.min(open, Math.hypot(q.x - mate.x, q.z - mate.z));
    const s = open - Math.abs(mate.z) * 0.12 + m.rng() * 1.5;
    if (s > bs) { bs = s; best = mate; }
  }
  return best;
}

// De costas para o gol o chute sai para onde ele está virado (kicks.js):
// metade dos chutes da IA saía para trás. Primeiro gira com a bola para o gol e
// decide de novo logo depois. true: está girando.
function faceGoal(m, p, dGoal) {
  const gx = attackDir(p.team) * HL, gl = dGoal || 1;
  if ((Math.cos(p.facing) * (gx - p.x) - Math.sin(p.facing) * p.z) / gl >= AP.aiShotFacing) return false;
  p.aiDx = (gx - p.x) / gl; p.aiDz = -p.z / gl; p.aiSprint = false; p.aiT = Math.min(p.aiT, AP.aiTurnT);
  return true;
}

// Escolha do chute da IA: cavadinha se o goleiro saiu, colocado com ângulo e
// espaço, senão o normal com força pela distância (perto, colocado; longe, forte).
function aiShoot(m, p, dGoal, space) {
  const k = m.keeper(1 - p.team);
  const off = HL - Math.abs(k.x); // quanto o goleiro saiu da linha
  // Canto longe do goleiro (às vezes o outro, para não ser previsível). aim é o z do direcional.
  const aim = (k.z > 0 ? -1 : 1) * (0.6 + m.rng() * 0.4) * (m.rng() < 0.8 ? 1 : -1);
  if (off > 3.5 && dGoal > 10 && dGoal < 26 && m.rng() < 0.7) {
    m.shoot(p, clamp(0.62 + (m.rng() - 0.5) * 0.15, 0.4, 0.85), 0, 'chip');
  } else if (dGoal > 12 && dGoal < 20 && space && Math.abs(p.z) < 12 && m.rng() < 0.55) {
    m.shoot(p, 0.75 + m.rng() * 0.25, aim, 'finesse');
  } else {
    const P = AP.aiShotPow, k2 = dGoal < 9 ? 0 : dGoal < 19 ? 1 : 2;
    const pw = P[k2] + m.rng() * P[3];
    m.shoot(p, pw, aim);
  }
}

// Bola parada da IA: pênalti com canto escolhido, falta direta por cima ou em
// volta da barreira, escanteio cruzado na área (espera alguém chegar lá).
function setPiece(m, p, dGoal) {
  const db = m.deadBall;
  if (db === 'penalty') {
    const r = m.rng();
    m.shoot(p, 0.55 + m.rng() * 0.25, r < 0.15 ? 0 : r < 0.575 ? -1 : 1);
    return true;
  }
  if (db === 'freekick' && dGoal < 30 && Math.abs(p.z) < 20 && m.players.some((q) => q.wall) && m.rng() < 0.7) {
    // A barreira fecha a trave mais perto: o colocado vai no outro canto, com curva.
    m.shoot(p, 0.8 + m.rng() * 0.2, -(Math.sign(p.z) || 1), 'finesse');
    return true;
  }
  if (db === 'corner') {
    const t = crossTarget(m, p);
    if (t) m.crossTo(p, t);
    else { p.aiT = 0.1; m.steer(p, 0, 0, 0, 1 / 60); }
    return true;
  }
  // Lateral: com as mãos, para o mais livre ao alcance (restarts.js); sem
  // ninguém, espera (a cobrança automática resolve no tempo-limite).
  if (db === 'throwin' && m.throwTarget && m.throwTo) {
    const t = m.throwTarget(p);
    if (t) m.throwTo(p, t);
    else p.aiT = 0.15;
    return true;
  }
  return false;
}

// ---------- drible da IA (docs/dribles.md, seção 8) ----------
// Situação do lance para escolherDribleIA: o marcador mais perto (fora o
// goleiro) em relação ao corpo de quem tem a bola, a velocidade, o lado com
// espaço e se está em zona de chute.
function dribbleSit(m, p, dGoal) {
  let q = null, d = 4.5;
  for (const o of m.players) {
    if (o.team === p.team || o.role === 'GK' || o.sentOff) continue;
    const dd = Math.hypot(o.x - p.x, o.z - p.z);
    if (dd < d) { d = dd; q = o; }
  }
  if (!q) return null;
  const dx = q.x - p.x, dz = q.z - p.z;
  const ang = Math.abs(anguloRelativo(dx, dz, p.facing));
  const closing = -(q.vx * dx + q.vz * dz) / Math.max(0.1, d); // > 0: ele vem na direção da bola
  const ps = p.speed, qs = q.speed;
  const along = ps > 1 && qs > 1 ? (q.vx * p.vx + q.vz * p.vz) / (ps * qs) : 0; // correm no mesmo rumo
  let marcador = null;
  if (ang > 2.2) marcador = d < 1.5 ? 'costas' : null;
  else if (ang > 1.1) marcador = qs > 3 && d < 2.5 && along > 0.5 ? 'lado' : closing > 3 && d < 3 ? 'vindo' : null;
  else if (d < 1.2) marcador = 'colado';
  else if (closing > 3) marcador = 'vindo';
  else marcador = 'frente';
  if (!marcador) return null;
  // De costas para o gol que ataca, com o marcador colado atrás (entre ele e o
  // gol): é o lance de girar em cima dele (meia-volta, Cruyff, roleta, puxada
  // em V), que o catálogo chama de marcador colado. Virado para o gol, quem
  // vem atrás não se dribla: só se corre.
  let girar = false;
  if (marcador === 'costas') {
    if (Math.cos(p.facing) * attackDir(p.team) < -0.2) { marcador = 'colado'; girar = true; } else return null;
  }
  // Lado livre: menos adversários (os perto pesam mais) e longe da lateral.
  const rx = -Math.sin(p.facing), rz = Math.cos(p.facing); // direita de quem conduz
  const busy = [0, 0];
  for (const o of m.players) {
    if (o.team === p.team || o.sentOff || o === q) continue;
    const ox = o.x - p.x, oz = o.z - p.z, od = Math.hypot(ox, oz);
    if (od > 10) continue;
    busy[ox * rx + oz * rz > 0 ? 1 : 0] += 3 / Math.max(2, od);
  }
  for (const s of [-1, 1]) if (Math.abs(p.z + rz * s * 4) > HW - 2.5) busy[s > 0 ? 1 : 0] += 2;
  const ladoLivre = Math.abs(busy[1] - busy[0]) < 0.25 ? 0 : busy[1] < busy[0] ? 1 : -1;
  return { marcador, dist: d, vel: p.speed, ladoLivre, gol: dGoal < 26 && Math.abs(p.z) < 18, q, girar, crowd: Math.min(busy[0], busy[1]) };
}

// Peso da situação na vontade: marcador fechando o caminho é a hora do drible;
// ao lado, correndo junto, quase sempre é melhor seguir correndo; de costas, só
// o giro quando não há passe.
const SIT_WANT = { frente: 1, vindo: 1, colado: 0.9, lado: 0.45, costas: 0.3 };

// Quanto o drible combina com o lance (0..1). escolherDribleIA já filtra pela
// situação e pelo nível; aqui entram a zona e o objetivo: na ponta, os de
// velocidade e de saída para a frente; perto da área, os que abrem o chute; no
// próprio campo, nada de bola solta; o craque prefere o drible dele.
function dribbleFit(m, p, sk, zone, wing, sit) {
  // De costas: só os que giram em cima do marcador (a puxada só recua).
  if (sit.girar && ((Math.abs(sk.saida.rumo) < 1.6 && sk.id !== 'roleta') || sk.id === 'puxada')) return 0;
  let f = 1;
  if (zone === 0 && (sk.soltaBola || sk.estrelas >= 4)) f *= 0.2;
  if (wing && !sk.fintas.some((x) => x.tipo === 'velocidade' || x.tipo === 'lado') && Math.abs(sk.saida.rumo) > 1.6) f *= 0.4;
  if (zone === 3 && (sk.soltaBola || Math.abs(sk.saida.rumo) > 2)) f *= 0.5; // perto da área: sair de frente para o gol
  if (p.stars >= 4 && sk.estrelas < p.stars - 2) f *= 0.6;
  return f;
}

// Tenta um drible que sirva ao lance. Devolve true se começou.
function tryDribble(m, p, L, sit, zone, wing, escape = false) {
  if (!sit || p.skillCd > 0 || m.time < (p.aiSkillNext || 0)) return false;
  const lvl = m.levels[p.team];
  // Vontade: por nível e estrelas (skills.js), mais o peso das estrelas (o de 1
  // e 2 quase não arrisca), da zona e do objetivo (marcador de costas não se
  // dribla sem o drible certo; saída congestionada desanima). Pressionado e sem
  // passe, o drible é a saída: a zona pesa menos.
  const zw = escape ? Math.max(AP.aiDribZone[zone], AP.aiDribEscape) * AP.aiDribPress : AP.aiDribZone[zone];
  let want = vontadeDeDriblar(p.stars, lvl) * L.aiDrib * (AP.aiDribStars[p.stars] ?? 1) * zw
    * SIT_WANT[sit.girar ? 'costas' : sit.marcador];
  if (sit.crowd > 1.2) want *= AP.aiDribCrowd;
  if (m.rng() >= want) return false;
  if (sit.girar && bestPass(m, p, 0)) return false; // de costas, com passe: toca (o giro é para quando não há)
  // Craque de costas, colado: o chapéu de costas antes do giro.
  const first = sit.girar ? escolherDribleIA({ ...sit, marcador: 'costas' }, p.stars, lvl, m.rng, p.aiLastSkill || null) : null;
  for (let k = 0; k < 4; k++) {
    const c = first && k === 0 ? first : escolherDribleIA(sit, p.stars, lvl, m.rng, p.aiLastSkill || null);
    if (!c) return false;
    // Fugindo do bote, os de contra-bote (ganham de quem já se jogou) vêm primeiro.
    const fit = c === first ? 1 : dribbleFit(m, p, SKILLS[c.id], zone, wing, sit) * (escape && !SKILLS[c.id].contraBote ? 0.5 : 1);
    if (fit <= 0 || (k < 3 && m.rng() > fit)) continue;
    if (!m.startSkill(p, c.id, c.lado || (m.rng() < 0.5 ? 1 : -1))) return false;
    p.aiLastSkill = c.id; p.aiSkillAt = m.time; p.aiSkillMk = sit.q;
    p.aiSkillNext = m.time + AP.aiDribCd * (1.3 - 0.12 * p.stars) * (0.7 + 0.6 * m.rng());
    return true;
  }
  return false;
}

// Logo depois do drible: se o marcador ficou para trás (enganado, driblado ou
// passado), segue embalado na direção da saída por um instante, em vez de
// frear para pensar (é o que faz o drible servir ao lance).
function afterDribble(m, p, dir) {
  if (!p.aiSkillAt || m.time - p.aiSkillAt > (p.skillDur || 0.5) + 0.2 || p.aiExitT > 0) return;
  p.aiSkillAt = 0;
  const q = p.aiSkillMk;
  const beat = !q || q.busy || (q.x - p.x) * dir < -0.2 || Math.hypot(q.x - p.x, q.z - p.z) > 2.6;
  if (!beat) { p.aiT = Math.min(p.aiT, 0.05); return; }
  let fx = Math.cos(p.facing), fz = Math.sin(p.facing);
  if (fx * dir < 0.2) { fx = dir * 0.6 + fx * 0.4; } // saiu para trás ou de lado: abre para a frente
  const l = Math.hypot(fx, fz) || 1;
  p.aiDx = fx / l; p.aiDz = fz / l; p.aiSprint = true;
  p.aiExitT = AP.aiDribExit; p.aiT = AP.aiDribExit * 0.5;
}

// Adversário chegando para o bote: perto, de pé (não caído nem enganado) e
// vindo na direção da bola, ou já colado.
function presser(m, p) {
  const b = m.ball;
  for (const q of m.players) {
    if (q.team === p.team || q.sentOff || q.busy || q.role === 'GK') continue;
    const dx = b.x - q.x, dz = b.z - q.z, d = Math.hypot(dx, dz);
    if (d > 2.4) continue;
    if (d < 1.5 || (q.vx * dx + q.vz * dz) / Math.max(0.1, d) > 1.5) return q;
  }
  return null;
}

// Chutão: lançamento para o companheiro mais adiantado ao alcance (em condição
// de jogo); sem ninguém, para a frente e para o lado da bola.
function clear(m, p, dir) {
  let best = null, bx = -Infinity;
  for (const q of m.players) {
    if (q.team !== p.team || q === p || q.role === 'GK' || q.sentOff) continue;
    const d = Math.hypot(q.x - p.x, q.z - p.z);
    if (d < 15 || d > 50 || q.x * dir > m.offLine[p.team] - 0.5) continue;
    if (q.x * dir > bx) { bx = q.x * dir; best = q; }
  }
  if (best) m.lobTo(p, best);
  else m.lob(p, dir * 0.85, Math.sign(p.z || 1) * 0.5);
  return !!p.kick;
}

function onBall(m, p, dt) {
  p.aiT -= dt;
  const L = m.levelOf(p.team);
  const dir = attackDir(p.team);
  if (p.aiExitT > 0) p.aiExitT -= dt;
  // Recebeu com marcador perto: decide logo (antes ficava parado ~0,4 s e o
  // marcador roubava no domínio). O nível decide quão logo.
  if (m.time - (m.ownSince || 0) < 0.02 && !m.deadBall) {
    const n = nearestOpponent(m, p);
    p.aiT = Math.min(p.aiT, n.dist < 4 ? L.aiRecv : L.aiRecv + 0.1);
    p.aiExitT = 0; p.aiSkillAt = 0;
  }
  if (m.ask && !p.kick && p.action === 'none' && answerAsk(m, p)) return;
  afterDribble(m, p, dir);
  // Marcador chegando para o bote: não espera a próxima decisão (o bote em cima
  // de quem só conduz quase sempre ganha). O nível decide quão rápido percebe.
  if (p.aiT > 0 && p.aiExitT <= 0 && m.time - (p.aiDecAt || 0) > L.aiRecv + 0.08 && presser(m, p)) p.aiT = 0;
  if (p.aiT <= 0 && m.ballInReach(p) && !p.kick) { // só decide com a bola no pé e sem chute armado
    p.aiT = L.think; p.aiDecAt = m.time;
    p.aiShield = 0;
    const gx = dir * HL;
    const dGoal = Math.hypot(gx - p.x, p.z);
    const { opp, dist } = nearestOpponent(m, p);
    if (setPiece(m, p, dGoal)) return;

    // Finalização. Espaço à frente (ninguém num cone de 6 m) libera o chute de fora.
    // Com um defensor plantado na linha do chute, o mais comum é tentar tirar dele
    // antes (drible ou passe); chutar em cima dele é bola bloqueada.
    const space = !m.players.some((q) => q.team !== p.team && q.role !== 'GK' && !q.sentOff
      && (q.x - p.x) * dir > 0 && Math.hypot(q.x - p.x, q.z - p.z) < 5);
    // Postura (tactics.js): perdendo no fim arrisca o chute de mais longe;
    // ganhando, só chuta de perto e prefere ficar com a bola.
    const post = postureOf(m, p.team);
    const R = L.shotRange * AP.shotFrom * (1 + 0.12 * post);
    // Linha fechada: um defensor perto cobre o caminho para os dois cantos.
    const covers = (q, z) => distPointSeg(q.x, q.z, p.x, p.z, gx, z) < 0.9;
    const blocked = m.players.some((q) => q.team !== p.team && q.role !== 'GK' && !q.sentOff
      && Math.hypot(q.x - p.x, q.z - p.z) < 6 && covers(q, GHW - 0.5) && covers(q, 0.5 - GHW));
    if (((dGoal < 24 * R && Math.abs(p.z) < 16 && (dGoal < 16 * R || m.rng() < 0.6))
      || (dGoal < 29 * R && Math.abs(p.z) < 14 && space && m.rng() < 0.4))
      && !(blocked && m.rng() < AP.aiShotBlocked)) {
      if (!faceGoal(m, p, dGoal)) { aiShoot(m, p, dGoal, space); return; }
      m.steer(p, p.aiDx, p.aiDz, PLAYER.jogSpeed * PLAYER.dribbleFactor, dt);
      return;
    }
    // Na ponta: cruza perto da linha de fundo; antes disso, só apertado ou de vez
    // em quando (cruzar de longe era metade dos ataques e quase nunca chegava).
    const rx = p.x * dir;
    if (Math.abs(p.z) > 11 && rx > HL - 32) {
      const t = crossTarget(m, p);
      if (t && (rx > HL - AP.crossFrom || dist < AP.crossPress || m.rng() < AP.crossEarly)) { m.crossTo(p, t); return; }
    }
    const runner = runnerFor(m, p);
    if (runner && m.rng() < AP.aiThrough) { m.throughTo(p, runner); return; }
    // Drible: com marcador no caminho, pelo catálogo (estrelas, situação, nível),
    // antes do passe — mais no ataque, quase nunca no próprio campo.
    const zone = rx < -HL / 3 ? 0 : rx < HL / 3 ? 1 : dGoal < 25 ? 3 : 2;
    const wing = Math.abs(p.z) > HW - 12 && rx > 0;
    const sit = p.feintT <= 0 ? dribbleSit(m, p, dGoal) : null;
    if (zone >= 2 && tryDribble(m, p, L, sit, zone, wing)) return;
    if (m.lock && p.team === 0 && seekSolo(m, p, dir)) return;
    if (dist < 4.5 || m.rng() < AP.passFree * (1 - Math.min(0, post) * 1.5) * (rx > HL - 32 ? AP.passFinal : 1)) {
      const mate = bestPass(m, p, post);
      if (mate) { m.passTo(p, mate); return; }
    }
    // Do meio para trás só dribla para sair da pressão, sem passe (escape); no
    // ataque, pressionado e sem passe, tenta de novo como escape.
    if ((zone < 2 || dist < 2.5) && tryDribble(m, p, L, sit, zone, wing, dist < 2.5)) return;
    // Pressionado no terço de defesa, sem passe nem drible: afasta para a frente.
    if (zone === 0 && dist < 2.2 && clear(m, p, dir)) return;

    // Marcador colado por trás ou de lado e ninguém livre: protege a bola com o
    // corpo até abrir um passe (a decisão seguinte reavalia).
    p.wishX = 0; p.wishZ = 0;
    if (opp && dist < 1.6 && (opp.x - p.x) * Math.cos(p.facing) + (opp.z - p.z) * Math.sin(p.facing) < 0 && m.rng() < 0.6) {
      p.aiShield = 0.5; p.aiShieldFrom = opp;
    }

    // Conduz para o gol, desviando do marcador que estiver na frente.
    // Pela ponta, desce rente à linha lateral até a altura de cruzar; pelo meio, vai para o gol.
    let dx = gx - p.x, dz = -p.z * 0.3;
    if (Math.abs(p.z) > 12 && rx < HL - 15) { dx = dir; dz = -Math.sign(p.z) * 0.08; }
    let d = Math.hypot(dx, dz) || 1;
    dx /= d; dz /= d;
    if (opp && dist < 6) {
      const ox = opp.x - p.x, oz = opp.z - p.z;
      if (ox * dx + oz * dz > 0) {
        const side = dx * oz - dz * ox > 0 ? -1 : 1;
        // Quem sabe driblar, no ataque e com o drible pronto, encara o marcador
        // (vai para cima dele para tirá-lo do lugar); os outros desviam.
        const face = p.stars >= 3 && zone >= 2 && dist > 2 && p.skillCd <= 0 && m.time >= (p.aiSkillNext || 0) ? 0.25 : 0.9;
        const px = -dz * side * face, pz = dx * side * face;
        dx += px; dz += pz;
      }
    }
    if (Math.abs(p.z) > HW - 3) dz -= Math.sign(p.z) * 0.8;
    d = Math.hypot(dx, dz) || 1;
    p.aiDx = dx / d; p.aiDz = dz / d;
    // Campo livre à frente: arranca, mesmo com alguém nas costas.
    p.aiSprint = dist > 5 || (dist > 1.8 && !m.players.some((q) => q.team !== p.team && q.role !== 'GK' && !q.sentOff
      && (q.x - p.x) * dir > -1 && Math.hypot(q.x - p.x, q.z - p.z) < 10));
  }
  // Bola fora do pé (sobrou de um drible, de um toque ruim) e ele não está indo
  // para ela: vai buscar. Sem isto ficava parado com a bola a 1,5 m, sem decidir
  // nada, até alguém tomar: uma partida já ficou dois minutos assim.
  const bx = m.ball.x - p.x, bz = m.ball.z - p.z, bd = Math.hypot(bx, bz);
  if (bd > PLAYER.kickReach && !p.kick && p.action === 'none' && p.aiDx * bx + p.aiDz * bz < 0.7 * bd) {
    p.aiShield = 0;
    m.steerTo(p, m.ball.x + m.ball.vx * 0.15, m.ball.z + m.ball.vz * 0.15, PLAYER.sprintSpeed, dt);
    return;
  }
  if (p.aiShield > 0) {
    p.aiShield -= dt;
    const q = p.aiShieldFrom;
    if (q && Math.hypot(q.x - p.x, q.z - p.z) < PLAYER.shieldRange) {
      p.close = true;
      m.steer(p, 0, 0, 0, dt); // segura parado, de costas para o marcador
      m.shieldBody(p, q, 0, dt);
      return;
    }
  }
  const top = (p.aiSprint ? PLAYER.sprintSpeed : PLAYER.jogSpeed) * PLAYER.dribbleFactor;
  m.steer(p, p.aiDx, p.aiDz, top, dt);
}

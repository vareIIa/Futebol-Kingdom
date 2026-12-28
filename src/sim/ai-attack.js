// IA de quem está sem a bola, com o time dele nela: apoio, vem buscar e ida ao
// lugar dele no desenho (tactics-attack.js); as corridas moram em ai-runs.js. Quem
// tem a bola decide em ai-ball.js.
import { Math } from '../core/mat.js';
import { PLAYER, AI_PLAY as AP, SOLO } from '../config.js';
import { HL, HW } from './campo.js';
import { clamp, distPointSeg } from './util.js';
import { attackDir } from './sides.js';
import { anchorOf, tacState, fnOf } from './tactics.js';
import { placeOf, shapeOf } from './tactics-attack.js';
import { endRun, planRuns, runMove, startRun } from './ai-runs.js';
import { laneTo } from './ai-pass.js';
import { easyPace, goTo, passeio, settle } from './offball.js';

export { endRun };

// O que faz quem está sem a bola, com ela no time dele.
export function attackMove(m, p, dt) {
  if (p.runT > 0) return runMove(m, p, dt);
  // Vem buscar (RB do humano ou a IA): para numa linha de passe livre perto de
  // quem tem a bola, de frente para ela.
  if (p.callT > 0) {
    const d = Math.hypot(p.callX - p.x, p.callZ - p.z);
    if (p.aiMove ? d > 0.4 : d > 1.2) {
      p.aiMove = true;
      m.steerTo(p, p.callX, p.callZ, d > 6 ? PLAYER.runSpeed : Math.max(PLAYER.walkSpeed * 1.3, passeio(1.6 * d)), dt);
    } else { p.aiMove = false; m.steer(p, 0, 0, 0, dt); }
    if (d < 3) m.face(p, m.ball.x, m.ball.z, dt);
    return;
  }
  const S = shapeOf(m, p.team), k = placeOf(S, p), solto = S.area && k !== 'lat' && k !== 'cb'; // na área mandam os lugares do cruzamento
  const atras = k === 'pivo' && !tacState(m, p.team).buildUp && !(S.para >= 0 && placeOf(S, m.players[S.para]) === 'cb');
  const alvo = (k === 'apoio' || atras) && !solto && !m.deadBall ? supportSpot(m, p, S, atras) : anchorOf(m, p);
  // Cada um reage no seu tempo: o bloco se ajeita em onda, não num estalo.
  const a = settle(m, p, solto || m.deadBall ? alvo : spaced(m, p, alvo), AP.settleAtt * (0.7 + 0.6 * ((p.id * 5) % 11) / 10));
  const d = Math.hypot(a.x - p.x, a.z - p.z);
  goTo(m, p, a, d, k === 'nove' || k === 'apoio' || k === 'pivo' || solto ? 0.9 : 2.2, passo(m, p, S, k, a, d), dt, AP.openBody);
}

// Ritmo até o lugar: arranca no desmarque, no contra-ataque e para atacar a área;
// de resto anda ou trota, conforme falta, e guarda o pique para quando ele vale (quem
// corre o tempo todo não tem perna para a corrida nas costas). Só quem prende a linha
// ou ficou muito atrás do lugar dele, e com fôlego, corre para chegar.
function passo(m, p, S, k, a, d) {
  const cb = k === 'cb', contra = m.time < S.contra && !cb && k !== 'pivo', frente = k === 'nove' || k === 'ponta' || k === 'elo';
  if ((p.burstT > 0 && d > 1.5) || (contra && frente && d > 5) || (m.time < S.cruza && S.area && d > 2)) return PLAYER.sprintSpeed;
  if (contra && d > 5) return PLAYER.runSpeed;
  // Bola na ponta, perto da área: quem finaliza entra correndo, antes de o cruzamento sair.
  if (S.area && (frente || k === 'apoio') && d > 2.5) return d > 5 ? PLAYER.sprintSpeed : PLAYER.runSpeed;
  p.aiPoupa = p.stamina < (p.aiPoupa ? AP.legsFull : AP.legsLow);
  if ((!p.aiPoupa || (k === 'nove' && p.stamina > 0.05)) && d > (k === 'nove' || k === 'apoio' ? 8 : k === 'ponta' || k === 'pivo' ? 13 : k === 'elo' || k === 'lat' ? 16 : 20)) return PLAYER.runSpeed;
  const dir = attackDir(p.team), sp = passeio(k === 'nove' || k === 'apoio' ? 1.5 * d : d);
  // Longe do lance, sem pressa; mas quem tem de chegar à frente da bola vai, e quem
  // ficou para trás do bloco (os zagueiros também) sobe com ele.
  return k === 'nove' || d > 6 || (a.x - m.ball.x) * dir > -4 ? sp : easyPace(m, p, d, sp);
}

// Cada um no seu espaço: o lugar foge do lugar de um companheiro e, mais ainda, de
// quem tem a bola.
function spaced(m, p, a) {
  let x = a.x, z = a.z;
  for (const q of m.players) {
    if (q.team !== p.team || q === p || q.role === 'GK' || q.sentOff) continue;
    const vai = q !== m.owner && m.tick - (q.goalTick ?? -9) < 2; // (conta aonde ele vai, não onde está)
    const dx = a.x - (vai ? q.goalX : q.x), dz = a.z - (vai ? q.goalZ : q.z), d = Math.hypot(dx, dz), R = q === m.owner ? AP.spaceOwner : AP.space;
    if (d < R && d > 0.1) { x += dx / d * (R - d) * 0.6; z += dz / d * (R - d) * 0.6; }
  }
  return { x, z: clamp(z, -HW + 1.5, HW - 1.5) };
}

export function endShort(p) {
  p.callT = 0; p.callShort = false;
  if (!p.runCue) p.cueHuman = false;
}

// LB / RB no toque com a bola no pé do humano (input.js manda cueRun e
// cueShort só no toque, sem outro botão no meio): o companheiro mais indicado
// na direção do analógico (neutro: o mais perto à frente, ou o mais perto)
// faz a corrida em profundidade ou vem buscar. Com o chute carregando, nada.
export function humanCues(m) {
  const c = m.controlled, inp = m.input;
  if (!c || (!inp.cueRun && !inp.cueShort)) return;
  if (m.owner !== c || c.kick || m.charge > 0 || inp.shootHeld || c.sentOff) return;
  const ax = inp.moveX || 0, az = inp.moveZ || 0, al = Math.hypot(ax, az);
  const aim = al > 0.3 ? [ax / al, az / al] : null;
  if (inp.cueRun) { const q = pickCue(m, c, aim, 'run'); if (q) startRun(m, q, c, { human: true }); }
  if (inp.cueShort) { const q = pickCue(m, c, aim, 'short'); if (q) startShort(m, q, c, true); }
}

// Quem atende ao pedido: na direção pedida (ou sem direção, o mais perto à
// frente para a corrida e o mais perto para o apoio), com preferência pela função.
const CUE_FN = {
  run: { ST: 0.7, W: 0.6, AM: 0.35, WM: 0.3, WB: 0.25, CM: 0.1, FB: 0.05, DM: -0.6, CB: -1.5 },
  short: { CM: 0.35, DM: 0.35, AM: 0.3, WM: 0.15, W: 0.1, FB: 0.1, WB: 0.1, ST: 0, CB: -0.2 },
};

function pickCue(m, c, aim, kind, S = null) {
  const dir = attackDir(c.team), W = CUE_FN[kind];
  let best = null, bs = -Infinity;
  for (const q of m.players) {
    if (q.team !== c.team || q === c || q.role === 'GK' || q.sentOff || q.busy || q.wall || q.hum) continue;
    // Pela IA: quem já dá o apoio, quem prende a linha e quem está numa corrida ficam.
    if (S && (q.runT > 0 || placeOf(S, q) === 'apoio' || placeOf(S, q) === 'nove')) continue;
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
        if (q.sentOff || q === p || q.id === o.id) continue;
        if (q.team !== T) {
          mo = Math.min(mo, Math.hypot(q.x - x, q.z - z));
          lane = Math.min(lane, distPointSeg(q.x, q.z, o.x, o.z, x, z));
        } else if (q.role !== 'GK') {
          // Companheiro ali, ou indo para ali: dois no mesmo espaço.
          const vai = m.tick - (q.goalTick ?? -9) < 2, dq = q.callT > 0 ? Math.hypot(q.callX - x, q.callZ - z) : Math.hypot((vai ? q.goalX : q.x) - x, (vai ? q.goalZ : q.z) - z);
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

// Carreira de jogador: o lugar que o marcador no chão indica. É o lugar da função;
// quando dali o passe não chega (longe, ou a linha fechada), de tempos em tempos ele
// chama para vir buscar numa linha livre, e depois manda voltar.
export function offerSpot(m, p) {
  const a = anchorOf(m, p), o = m.owner;
  if (!o || o === p || o.team !== p.team || o.role === 'GK' || m.deadBall) return a;
  const S = shapeOf(m, p.team);
  if (S.area || m.time < S.contra || placeOf(S, p) === 'cb') return a;
  if (m.time > m.soloVem + SOLO.offerRest) {
    const far = Math.hypot(a.x - o.x, a.z - o.z) > SOLO.offerFar;
    if (far || laneTo(m, o, { x: a.x, z: a.z, vx: 0, vz: 0 }).open < SOLO.offerOpen) m.soloVem = m.time + SOLO.offerTime;
  }
  return m.time < m.soloVem ? laneSpot(m, p, o, SOLO.offerDist, Math.atan2(a.z - o.z, a.x - o.x), 'solo' + o.id) : a;
}

function pressedBy(m, o, r) {
  for (const q of m.players) {
    if (q.team === o.team || q.sentOff || q.role === 'GK') continue;
    if (Math.hypot(q.x - o.x, q.z - o.z) < r) return true;
  }
  return false;
}

// Plano do time com a posse, uma vez por passo: o desenho, as corridas e quem vem buscar.
export function planAttack(m, T) {
  const st = tacState(m, T), S = shapeOf(m, T), o = m.owner && m.owner.team === T ? m.owner : null;
  let calling = null, perto = 0;
  for (const p of m.players) {
    if (p.team !== T) continue;
    if (p.callT > 0) { calling = p; p.call = true; }
    if (S.para >= 0 && p.id !== S.para && placeOf(S, p) === 'apoio') p.support = true;
    if (o && p !== o && Math.hypot(p.x - o.x, p.z - o.z) < 12) perto++;
  }
  if (!m.owner && m.passTarget && m.passTarget.team === T && m.lastTouch) { S.veio = m.lastTouch.id; S.veioEm = m.time; } // (quem acabou de tocar)
  sobra(m, T);
  planRuns(m, T, st, S, o);
  if (!o || o.role === 'GK') { if (calling) endShort(calling); return; }
  // Quem veio buscar acompanha quem tem a bola, sempre numa linha livre.
  if (calling) {
    const t = laneSpot(m, calling, o, AP.cueShortDist, calling.laneA0 ?? 0, 'call' + o.id);
    calling.callX = t.x; calling.callZ = t.z;
    return;
  }
  // Vem buscar: quem tem a bola está pressionado e com pouca gente perto (ou vai
  // cobrar o lateral). Companheiros do humano fazem isso sozinhos, mas menos.
  if (st.shortCd <= 0 && perto < 3 && (o.setPiece === 'throwin' || pressedBy(m, o, AP.aiShortPress))) {
    const own = !!o.hum;
    st.shortCd = own ? AP.mateShortCd : AP.aiShortCd;
    if (!own || m.rng() < AP.mateShortChance) {
      const q = pickCue(m, o, null, 'short', S);
      if (q) { startShort(m, q, o, false); if (m.rng() < AP.oppRate) S.vai = m.time + 0.25; } // um vem, outro vai (ai-runs.js)
    }
  }
}

// O passe desviou ou passou de quem ia recebê-lo: quem chega bem antes vai na bola.
function sobra(m, T) {
  const pt = m.passTarget;
  if (m.owner || !pt || pt.team !== T || pt.hum || m.tick % 12 || m.ball.y > 1.2) return;
  const t = m.intercept(pt).t;
  if (t < 1.2) return;
  let best = null, bt = t - 0.6;
  for (const q of m.players) {
    if (q.team !== T || q === pt || q.hum || q.role === 'GK' || q.busy || q.sentOff || q === m.lastTouch || Math.hypot(q.x - m.ball.x, q.z - m.ball.z) > 16) continue;
    const u = m.intercept(q).t;
    if (u < bt) { bt = u; best = q; }
  }
  if (best) { m.passTarget = best; m.crossAim = null; }
}

// Apoio: forma o triângulo com quem tem a bola, ou com quem vai recebê-la, do lado de
// dentro do campo e numa linha livre (laneSpot procura o ângulo e não fica trocando).
// atras: o pivô, o outro vértice, por trás da bola: a saída quando a frente fecha.
function supportSpot(m, p, S, atras) {
  const b = S.para >= 0 ? m.players[S.para] : null;
  if (!b || b === p) return anchorOf(m, p);
  const dir = attackDir(p.team), com = b === m.owner;
  const o = { id: b.id, x: com ? b.x : S.bx * dir, z: com ? b.z : S.bz * dir };
  return atras ? laneSpot(m, p, o, AP.supportDist + 3, Math.atan2(-S.lado * dir * 5, -dir * 10), 'piv' + b.id)
    : laneSpot(m, p, o, AP.supportDist, Math.atan2(-S.lado * dir * 10, dir), 'sup' + b.id);
}

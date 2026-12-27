// Corridas de quem está sem a bola: nas costas da zaga (em curva, segurando a
// linha até o passe sair), a ultrapassagem por fora, o terceiro homem e a corrida
// do outro lado quando alguém vem buscar. O plano roda uma vez por passo para o
// time com a posse (ai-attack.js); a corrida em curso é um só campo por jogador:
// runT (s que faltam), runKind e o alvo runX, runZ.
//
// runKind: 'costas' (e 'terceiro', a mesma corrida armada enquanto o passe viaja),
// 'fora' (ultrapassagem) e 'tabela' (tabela.js, que nasce em kicks.js, afterPass).
import { PITCH, PLAYER, AI_PLAY as AP } from '../config.js';
import { clamp } from './util.js';
import { attackDir } from './sides.js';
import { fnOf, postureOf, senseOf } from './tactics.js';
import { placeOf } from './tactics-attack.js';
import { correTabela } from './tabela.js';

const HL = PITCH.halfLength, HW = PITCH.halfWidth;

// Quanto cada função e cada lugar puxam para a corrida nas costas.
const RUN_FN = { ST: 1, W: 1, AM: 0.6, WM: 0.7, WB: 0.5, CM: 0.3, FB: 0.2, DM: -1, CB: -3 };
const RUN_LUGAR = { nove: 0.5, ponta: 0.4, elo: 0.3, inter: 0.3, apoio: -0.2, lat: -0.4, pivo: -1.5, cb: -3 };

export function endRun(m, p) {
  if (p.runT > 0 || p.runCue) p.runCd = AP.runRest * (0.7 + 0.6 * m.rng());
  p.runT = 0; p.runCue = false; p.runKind = ''; p.runCega = false;
  if (!p.callShort) p.cueHuman = false;
}

// Corrida nas costas: ponta entre o lateral e o zagueiro, lateral por fora,
// centroavante entre os zagueiros, meia pelo buraco à frente dele. O alvo fica além
// da linha. prep: antes de ir, dá dois passos para a bola e tira o marcador do lugar.
export function startRun(m, q, o, { human = false, kind = 'costas', prep = AP.runPrep, z0 = null } = {}) {
  const T = q.team, dir = attackDir(T), line = m.offLine[T], f = fnOf(m, q), side = Math.sign(q.z) || 1;
  if (line - q.x * dir > 7) prep = 0; // longe da linha: já tem embalo para ganhar no caminho
  let tz;
  if (z0 !== null) tz = gapZ(m, T, dir, line, z0);
  else if (Math.abs(q.z) > 18) tz = (f === 'FB' || f === 'WB') && Math.abs(o.z - q.z) < 25 ? side * (HW - 4) : gapZ(m, T, dir, line, side * 12);
  else tz = gapZ(m, T, dir, line, q.z + (o.z - q.z) * 0.15);
  q.runT = q.runDur = (human ? AP.cueRunTime : AP.aiRunTime) + prep; q.runPrep = prep; q.runKind = kind;
  q.runX = Math.min(HL - 7, line + 8 + m.rng() * 6) * dir; q.runZ = clamp(tz, -HW + 3, HW - 3);
  // Nem toda corrida é vista: a que ninguém leu puxa a marcação e abre espaço.
  q.runCega = !human && m.rng() > AP.aiThrough * (0.55 + 0.6 * senseOf(m, T));
  q.runCue = true; q.cueHuman = human;
  q.callT = 0; q.callShort = false;
  m.events.push({ type: 'run', team: T, id: q.id, cue: true, human, kind });
}

// Ultrapassagem: por fora de quem tem a bola, da altura de trás até a frente dele.
function startOverlap(m, q, o) {
  const T = q.team, dir = attackDir(T), s = Math.sign(o.z) || 1;
  q.runT = q.runDur = AP.overTime; q.runPrep = 0; q.runKind = 'fora';
  q.runX = Math.min(HL - 5, o.x * dir + 13) * dir; q.runZ = s * (HW - 2.4);
  q.runCue = true; q.cueHuman = false;
  m.events.push({ type: 'run', team: T, id: q.id, cue: true, human: false, kind: 'fora' });
}

// Buraco (z, mundo) da última linha mais perto de z0: entre dois defensores, ou por
// fora do último.
function gapZ(m, T, dir, line, z0) {
  const zs = [];
  for (const d of m.players) if (d.team !== T && d.role !== 'GK' && !d.sentOff && Math.abs(d.x * dir - line) < 6) zs.push(d.z);
  if (!zs.length) return z0;
  zs.sort((a, b) => a - b);
  let best = z0, bd = Infinity;
  for (let i = 0; i <= zs.length; i++) {
    const a = i ? zs[i - 1] : -HW, b = i < zs.length ? zs[i] : HW;
    if (b - a < 5) continue;
    const z = i === 0 ? b - 3.5 : i === zs.length ? a + 3.5 : (a + b) / 2, d = Math.abs(z - z0);
    if (d < bd) { bd = d; best = z; }
  }
  return best;
}

// Um passo da corrida em curso.
export function runMove(m, p, dt) {
  const dir = attackDir(p.team), lim = m.offLine[p.team] - AP.runOnside, x = p.x * dir, e = p.runDur - p.runT;
  if (p.runKind === 'fora') {
    // Primeiro abre, depois passa por fora: curva de quem dá a volta em quem tem a bola.
    const o = m.owner, atras = o ? o.x * dir - x : 0, tx = atras > 0 ? Math.min(p.runX * dir, x + 7) : p.runX * dir;
    return m.steerTo(p, Math.min(tx, lim) * dir, p.runZ, PLAYER.sprintSpeed, dt, 4);
  }
  if (p.runKind === 'tabela') return correTabela(m, p, dt);
  if (e < p.runPrep) { // vem curto, na diagonal contrária à da corrida
    const dx = m.ball.x - p.x, dz = m.ball.z - p.z - Math.sign(p.runZ - p.z) * 4, d = Math.hypot(dx, dz) || 1;
    return m.steer(p, dx / d, dz / d, PLAYER.jogSpeed * 0.75, dt);
  }
  // Vai longo: o avanço que ainda cabe antes da linha; o resto da velocidade corre
  // ao longo dela. Daí a curva: entra na diagonal, segura a linha e, com o passe a
  // caminho (ai.js, receptor), vira para o gol já embalado.
  const V = PLAYER.sprintSpeed, dz = p.runZ - p.z;
  const vx = clamp((lim - x) / AP.runHold, -1.5, V * 0.93), vz = Math.sqrt(V * V - vx * vx);
  const lat = Math.abs(dz) > 1.5 ? Math.sign(dz) * vz : dz * 2;
  m.steer(p, vx * dir, lat, Math.max(2, Math.hypot(vx, lat)), dt);
}

// Corrida pronta para receber: embalado para a frente, em condição de jogo.
export function runReady(m, q) {
  if (!(q.runT > 0) || q.runCega) return false;
  const dir = attackDir(q.team), x = q.x * dir, line = m.offLine[q.team];
  if (x > line - 0.15) return false;
  return q.runKind === 'fora' ? x > m.ball.x * dir + 0.5 && q.vx * dir > 4
    : q.runDur - q.runT >= (q.runPrep || 0) + 0.25 && (q.vx * dir > 3.8 || (q.speed > 5 && line - x < 3));
}

// Corrida que ainda vai ficar pronta: quem tem a bola pode segurar o passe por ela.
export const runComing = (m, q) => q.runT > 0.35 && !!q.runKind && !(q.runKind === 'tabela' && q.tabJ === 'lado') && !q.runCega && !runReady(m, q) && q.x * attackDir(q.team) < m.offLine[q.team];

// Quem pode correr nas costas agora, de quem tem (ou vai ter) a bola em (ox, oz, mundo).
function candidate(m, T, S, ox, oz, skip, w0) {
  const dir = attackDir(T), line = m.offLine[T], human = m.demo ? null : m.controlled;
  let best = null, bs = w0;
  for (const p of m.players) {
    if (p.team !== T || p.role === 'GK' || p === human || skip.includes(p) || p.runT > 0 || p.callT > 0 || p.runCd > 0 || p.busy || p.sentOff || p.kickT > 0) continue;
    const rx = p.x * dir, d = Math.hypot(p.x - ox, p.z - oz), k = placeOf(S, p);
    if (rx > line - 0.2 || rx < line - 20 || rx < ox * dir - 8 || d > 42 || d < 7) continue;
    if (k === 'lat' && Math.sign(p.z) !== Math.sign(oz)) continue; // lateral só sobe pelo lado da bola
    let s = (RUN_FN[fnOf(m, p)] ?? 0) + (RUN_LUGAR[k] ?? 0) + m.rng() * 1.6 - Math.max(0, line - rx - 5) * 0.06 - Math.abs(d - 18) * 0.02;
    // Marcador de lado ou à frente dele: as costas estão abertas.
    let md = 6;
    for (const q of m.players) if (q.team !== T && q.role !== 'GK' && !q.sentOff && q.x * dir > rx + 1) md = Math.min(md, Math.hypot(q.x - p.x, q.z - p.z));
    s += (md - 3) * 0.12;
    if (s > bs) { bs = s; best = p; }
  }
  return best;
}

export function planRuns(m, T, st, S, o) {
  const dir = attackDir(T), human = m.demo ? null : m.controlled;
  let n = 0;
  for (const p of m.players) {
    if (p.team !== T) continue;
    if (p.runT > 0) { n++; p.call = p.x * dir <= m.offLine[T]; } else p.runKind = '';
  }
  if (m.deadBall || S.bx < -22) return;
  const mates = human && human.team === T && !m.lock ? AP.runMateRate : 1, contra = m.time < S.contra;
  const teto = contra ? 3 : 2, sense = senseOf(m, T);

  // Terceiro homem: o passe saiu e outro já arranca para o passe seguinte, a tempo
  // de estar embalado quando o primeiro dominar.
  const pt = !m.owner && m.passTarget && m.passTarget.team === T ? m.passTarget : null;
  if (pt && S.runSeq !== m.kickSeq) {
    S.runSeq = m.kickSeq;
    if (n < teto && S.bx > -12 && m.rng() < (contra ? 0.8 : AP.thirdRate) * (0.4 + 0.6 * sense) * mates) {
      const ox = S.bx * dir, oz = S.bz * dir, q = candidate(m, T, S, ox, oz, [pt, m.lastTouch], 0.9);
      if (q) {
        const tb = Math.hypot(ox - m.ball.x, oz - m.ball.z) / Math.max(8, m.ball.speed);
        startRun(m, q, pt, { kind: 'terceiro', prep: Math.max(0, tb - 0.35) }); n++;
      }
    }
  }
  if (!o || o.role === 'GK') return;
  const orx = o.x * dir, wide = Math.abs(o.z) > 17;

  // Ultrapassagem: o ponta prende o marcador, o lateral passa por fora.
  if (wide && orx > -8 && orx < HL - 13 && m.time > S.over && m.rng() < AP.overRate * mates) {
    let lat = null, preso = false;
    for (const q of m.players) {
      if (q.sentOff || q.busy || q === o || q === human) continue;
      const d = Math.hypot(q.x - o.x, q.z - o.z);
      if (q.team !== T) { if (d < 6 && (q.x - o.x) * dir > -0.5) preso = true; } else if (placeOf(S, q) === 'lat' && q.runT <= 0 && d < 20 && d > 4 && q.z * o.z > 0 && q.x * dir < orx + 1) lat = q;
    }
    if (lat && preso) { S.over = m.time + AP.overCd; startOverlap(m, lat, o); n++; }
  }
  // Nas costas: quando quem tem a bola pode levantar a cabeça e lançar.
  // (Alguém veio buscar: outro vai, no movimento contrário.)
  const vai = S.vai > 0 && m.time >= S.vai, rate = AP.runRate * (1 + 0.7 * postureOf(m, T)) * mates * (contra ? 3 : 1);
  if (vai) S.vai = 0;
  if (n >= teto || orx < -20 || (m.rng() > rate && !vai) || Math.cos(o.facing) * dir < -0.35) return;
  const q = candidate(m, T, S, o.x, o.z, [o], 0.4);
  if (q) startRun(m, q, o, contra ? { prep: 0 } : {});
}

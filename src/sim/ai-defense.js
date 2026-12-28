// IA sem a posse: um vai na bola, um cobre na diagonal, os que estão perto fecham as
// saídas quando há gatilho, os mais perigosos ganham marcador e o resto guarda o bloco
// (tactics-defense.js). O duelo com quem tem a bola está em ai-duel.js; a escolha
// do papel de cada um, em ai.js.
import { Math } from '../core/mat.js';
import { PLAYER, AI_PLAY as AP, SOLO } from '../config.js';
import { HL } from './campo.js';
import { clamp, smoothstep, naMao } from './util.js';
import { attackDir } from './sides.js';
import { tempoAte } from './motion.js';
import { anchorOf, pressing, tacState, fnOf, seenBall } from './tactics.js';
import { zoneMen } from './tactics-defense.js';
import { duel, follow } from './ai-duel.js';
import { passeio, settle } from './offball.js';

const PIQUE = PLAYER.sprintSpeed;
const lerp = (a, b, t) => a + (b - a) * t;

// Quem do time vai na bola: o que chega primeiro, do embalo em que está. Quem já ia
// continua, a não ser que outro chegue bem antes.
export function pickChaser(m, team) {
  const st = tacState(m, team), b = m.ball, dir = attackDir(team);
  const o = m.owner, pt = !o && m.passTarget && m.passTarget.team !== team ? m.passTarget : null, on = o ? o.id : -1;
  // No mesmo lance ele só repensa a cada poucos passos.
  const was = st.chaserId >= 0 && st.chaserOn === on ? m.players[st.chaserId] : null;
  let best = was && !was.busy && !was.hum && (m.tick + team * 2) % 4 ? was : null, bs = Infinity;
  if (!best) for (const p of m.players) {
    if (p.team !== team || p.role === 'GK' || p.busy || p.hum) continue;
    const TOP = m.topSpeedOf(p);
    let s;
    if (o && m.adiantada(o)) s = m.intercept(p).t; // (adiantou a bola: quem chega nela primeiro)
    else if (o) {
      // Até onde ele vai estar, do lado do nosso gol.
      s = tempoAte(p, o.x + o.vx * 0.4 - dir * 1.5, o.z + o.vz * 0.4, TOP, 1, 0.8);
      const past = (p.x - o.x) * dir;
      if (past > 0.5) s += AP.chaseBehind + Math.min(0.5, past * 0.05);
      if (fnOf(m, p) === 'CB' && o.x * dir > -HL + 28) s += AP.chaseCB;
    } else {
      const t = Math.min(1.6, tempoAte(p, b.x + b.vx * 0.3, b.z + b.vz * 0.3, TOP)), f = t * Math.max(0.35, 1 - 0.16 * t);
      s = tempoAte(p, b.x + b.vx * f, b.z + b.vz * f, TOP);
    }
    if (p === was) s -= AP.chaseHold;
    if (s < bs) { bs = s; best = p; }
  }
  st.chaserId = best ? best.id : -1; st.chaserOn = on;
  // Passe adversário a caminho: só sai do lugar para cortar quem chega bem
  // antes do receptor. Senão segura a marcação e fecha no domínio (sem isso
  // o marcador colado roubava quase todo passe e o jogo travava).
  if (best && pt && m.intercept(best).t > m.intercept(pt).t - AP.cutLead / m.levelOf(team).cut) best = null;
  return best;
}

// O humano está no lance: de pé, perto de quem tem a bola, entre ele e o gol e
// mais perto que p. Aí p cobre: dois em cima do mesmo já bastam.
function humanOn(m, p, o) {
  for (const u of m.hum[p.team]) {
    const h = u.controlled;
    if (!h || h === p || h.busy || m.soloAway(u) > 0.5) continue;
    const d = Math.hypot(h.x - o.x, h.z - o.z);
    if (d < 4.5 && d < Math.hypot(p.x - o.x, p.z - o.z) + 0.5 && (h.x - o.x) * attackDir(p.team) < 0.8) return true;
  }
  return false;
}

export function planDefense(m, T) {
  const st = tacState(m, T), dir = attackDir(T), gx = -dir * HL, b = m.ball;
  const ch = m.chasers[T], o = m.owner && m.owner.team !== T ? m.owner : null;
  zoneMen(m, T, st);
  for (const p of m.players) if (p.team === T) { p.exitWas = p.exit ? p.exit.id : -1; p.exit = null; }
  // Com o humano no lance, quem ia na bola faz a cobertura dele.
  const hOn = !!(o && ch && !ch.helpPress && humanOn(m, ch, o));
  const free = (p) => p.team === T && p.role !== 'GK' && !p.hum && !p.busy && !p.cover && !p.tacPress && !p.mark && p !== ch;
  // Cobertura: o mais perto da bola depois de quem pressiona, se estiver do
  // lado do gol. Zagueiro que sai para o combate: o outro zagueiro cobre. Quem
  // já cobria continua, a não ser que outro fique bem mais perto (e quem acabou
  // de assumir a cobertura fica nela: trocavam a cada passe, 45 vezes por minuto).
  const chCB = ch && fnOf(m, ch) === 'CB';
  let cover = hOn ? ch : null, cd = 22;
  if (!cover) for (const p of m.players) {
    if (!free(p) || p.x * dir > b.x * dir + 2) continue;
    const d = Math.hypot(p.x - b.x, p.z - b.z) - (chCB && fnOf(m, p) === 'CB' ? 6 : 0) - (p.id === st.coverId ? (m.time < st.coverAte ? 9 : 3.5) : 0);
    if (d < cd) { cd = d; cover = p; }
  }
  if (cover && cover.id !== st.coverId) st.coverAte = m.time + AP.coverHold;
  st.coverId = cover ? cover.id : -1;
  if (cover) cover.cover = true;
  // Gatilho de pressão: quem cobria vira o segundo homem, e quem está perto fecha as
  // saídas, cada um na linha do passe de um. Na bola mesmo, só o primeiro.
  if (o && !naMao(o) && pressing(m, T)) {
    if (cover && !hOn) { cover.cover = false; cover.tacPress = true; }
    closeExits(m, T, o, free);
  }
  // Ameaças: atacantes sem a bola perto do nosso gol, o mais perigoso primeiro. O alvo
  // de um cruzamento vem antes de todos; com a bola na ponta, também quem chega para ele.
  const wing = Math.abs(b.z) > 13 && Math.hypot(b.x - gx, b.z) < 36, max = wing || m.crossAim ? AP.markCross : AP.markMax;
  const threats = [];
  for (const q of m.players) {
    if (q.team === T || q.role === 'GK' || q === m.owner || q.sentOff) continue;
    const dg = Math.hypot(q.x - gx, q.z);
    if (dg < AP.markRange) threats.push({ q, s: dg - (m.crossAim && m.crossAim.id === q.id ? 100 : 0) - (q.runT > 0 ? 6 : 0) });
  }
  threats.sort((a, c) => a.s - c.s);
  let n = 0;
  for (const { q } of threats) {
    if (n >= max) break; // marcação individual nos mais perigosos; o resto guarda zona
    let best = null, bd = q.runT > 0 || m.crossAim ? 26 : 18;
    for (const p of m.players) {
      if (!free(p)) continue;
      const d = Math.hypot(p.x - q.x, p.z - q.z) + (p.role === 'FW' ? 8 : 0) - (p.markWas === q.id ? 2.5 : 0);
      if (d < bd) { bd = d; best = p; }
    }
    if (best) { best.mark = q; n++; }
  }
  for (const p of m.players) if (p.team === T) p.markWas = p.mark ? p.mark.id : -1;
}

// Na pressão, os companheiros mais perto de quem tem a bola ganham alguém na linha do passe.
function closeExits(m, T, o, free) {
  const out = [];
  for (const q of m.players) {
    const d = q.team === T || q === o || q.role === 'GK' || q.sentOff ? Infinity : Math.hypot(q.x - o.x, q.z - o.z);
    if (d < AP.exitRange && d > 3) out.push({ q, d });
  }
  out.sort((a, c) => a.d - c.d);
  for (let i = 0, k = 0; i < out.length && k < AP.exits; i++) {
    const q = out[i].q;
    let best = null, bd = 12;
    for (const p of m.players) {
      if (!free(p) || fnOf(m, p) === 'CB') continue;
      const d = Math.hypot(p.x - (q.x + o.x) / 2, p.z - (q.z + o.z) / 2) - (p.exitWas === q.id ? 4 : 0);
      if (d < bd) { bd = d; best = p; }
    }
    if (best) { best.tacPress = true; best.exit = q; k++; }
  }
}

// O que faz quem está sem a bola, com ela no adversário: vai em quem a tem, cobre,
// fecha uma saída, marca ou guarda o lugar dele no bloco.
export function defendMove(m, p, dt) {
  const o = m.owner && m.owner.team !== p.team ? m.owner : null, st = tacState(m, p.team), ch = m.chasers[p.team];
  // Companheiro do humano: cerca e só dá o bote quando a hora é boa e o humano não
  // está chegando (o bote principal é dele).
  const full = !m.mando[p.team] || p.helpPress ? true : 'mate';
  // Acompanhou a bola com os olhos: quem ele marcava já saiu (tabela.js).
  if (m.time < p.olhaAte && ch !== p && !p.helpPress) { m.steer(p, p.vx, p.vz, p.speed * 0.9, dt); return m.face(p, m.ball.x, m.ball.z, dt); }
  if (o && !p.cover && (ch === p || p.helpPress)) return duel(m, p, o, dt, full, st.coverId >= 0);
  if (o && p.exit) {
    const q = p.exit, u = 0.62;
    return hold(m, p, settle(m, p, { x: o.x + (q.x - o.x) * u, z: o.z + (q.z - o.z) * u }, 0.35), dt, 1.2);
  }
  // Segundo homem na pressão: só cerca (botes demais travavam o jogo).
  if (o && p.tacPress) return duel(m, p, o, dt, false);
  if (o && p.cover && ch !== p) {
    // O primeiro caiu ou ficou para trás e o lance vem para cima dele: agora é ele que cerca e dá o bote.
    const back = -attackDir(p.team);
    if (Math.hypot(p.x - o.x, p.z - o.z) < 4 && (p.x - o.x) * back > AP.aiCoverFront && !humanOn(m, p, o) && (!ch || ch.busy || (ch.x - o.x) * back < -0.5)) return duel(m, p, o, dt, full);
  }
  // Marcação: colado no adversário, do lado do gol. Acompanha no ritmo dele.
  if (p.mark) {
    const t = markSpot(m, p, p.mark), q = p.mark;
    follow(m, p, t.x, t.z, q.vx * 0.85, q.vz * 0.85, PIQUE, dt, 2.5);
    if (Math.hypot(t.x - p.x, t.z - p.z) < 1.2) m.face(p, m.ball.x, m.ball.z, dt);
    return;
  }
  // Cada um demora um tanto diferente a acompanhar o bloco: a linha anda junta sem parecer trilho.
  hold(m, p, settle(m, p, p.cover ? coverSpot(m, p) : anchorOf(m, p), p.cover ? 0.3 : AP.settleDef * (0.7 + 0.6 * ((p.id * 7) % 11) / 10)), dt, p.cover ? 1.2 : 1.8);
}

// Vai para o lugar dele e anda com ele: o bloco desliza inteiro, sem arranca e para.
// O passo cresce com a distância. Com a bola nas costas ele volta, e a pressa é a do
// perigo: trota com ela longe, corre com ela no nosso campo, dá pique perto da área.
function hold(m, p, a, dt, loose) {
  if (p.wasTick !== m.tick - 1) { p.wasX = a.x; p.wasZ = a.z; p.goVX = p.vx; p.goVZ = p.vz; }
  p.goVX += ((a.x - p.wasX) / dt - p.goVX) * 0.05; p.goVZ += ((a.z - p.wasZ) / dt - p.goVZ) * 0.05; // velocidade do lugar, sem os soluços
  p.wasX = a.x; p.wasZ = a.z; p.wasTick = m.tick;
  const gx = p.goVX, gz = p.goVZ;
  const dx = a.x - p.x, dz = a.z - p.z, d = Math.hypot(dx, dz), dir = attackDir(p.team), g = Math.hypot(gx, gz);
  if (p.aiMove ? d < 0.5 && g < 1.2 : d < loose && g < 1.6) {
    p.aiMove = false;
    m.steer(p, 0, 0, 0, dt); m.face(p, m.ball.x, m.ball.z, dt);
    return;
  }
  p.aiMove = true;
  // Recompondo: a bola (ou o lugar) ficou atrás dele.
  const late = d > AP.recoverDist && dx * dir < -3 && (p.x - m.ball.x) * dir > -4, trote = PLAYER.jogSpeed;
  const bx = m.ball.x * dir + HL, foge = -m.ball.vx * dir > 6, far = smoothstep(28, 48, Math.hypot(m.ball.x - p.x, m.ball.z - p.z)); // (foge: a bola já vem nas costas do bloco)
  const teto = bx < AP.recoverRun ? PIQUE : lerp(PLAYER.runSpeed, trote, foge ? 0 : smoothstep(AP.recoverRun + 8, AP.recoverJog, bx));
  const sp = late ? teto : d > 16 ? Math.max(teto, PLAYER.runSpeed) : passeio(1.35 * d) * (1 - 0.3 * far);
  follow(m, p, a.x, a.z, gx * 0.8, gz * 0.8, Math.max(sp, Math.min(g, teto)), dt, late ? 9 : 1.4);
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
  const k = clamp(vl * 0.09, 1.1, 3) + (q.hum && q.hum.lock ? m.soloSlack() * SOLO.slack[m.levels[p.team]] : 0);
  return { x: q.x + vx / vl * k + bx / bl * 0.4 + q.vx * 0.2, z: q.z + vz / vl * k + bz / bl * 0.4 + q.vz * 0.2 };
}

// Cobertura: atrás de quem pressiona, entre a bola e o gol, fechando o meio.
// A bola vista com atraso (tactics.js): o toque de condução não faz a cobertura tremer.
function coverSpot(m, p) {
  seenBall(m, p);
  const vx = -attackDir(p.team) * HL - p.seeX, vz = -p.seeZ, vl = Math.hypot(vx, vz) || 1;
  const k = Math.min(AP.coverDist, vl * 0.5);
  return { x: p.seeX + vx / vl * k, z: (p.seeZ + vz / vl * k) * 0.85 };
}

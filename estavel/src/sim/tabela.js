// Tabela: quem tocou corre para receber de volta. Com LB + passe é pedida (kicks.js,
// afterPass); a IA também faz. Ele procura o lugar mais livre ao alcance (o tempo dele contra
// o dos adversários, a linha de quem ficou com a bola, campo à frente), aponta para lá
// (render/anim/gestures/after.js) e vai: no pique, contornando quem está no caminho, ou de
// lado, trotando de frente para a bola, conforme onde o espaço está. Enquanto a jogada dura
// refaz a conta: fecharam o lugar, vai para outro. Até o passe sair não cruza a linha deles.
//
// Campos do jogador (player.js): runKind 'tabela' com runT, runX, runZ (onde quer a bola) ·
// tabJ 'pique' | 'lado' · tabCom com quem · tabX de onde saiu (m, no rumo do ataque: a corrida é
// para a frente ou para o lado) · tabEm quando refaz a conta (passo) · depR para
// onde aponta (rad, no mundo) · olhaAte até quando quem o marcava fica olhando a bola (m.time)
import { Math } from '../core/mat.js';
import { PLAYER, AI_PLAY as AP } from '../config.js';
import { HL, HW } from './campo.js';
import { SAIDA, acaso } from './after.js';
import { tempoAte } from './motion.js';
import { attackDir } from './sides.js';
import { angleDiff, clamp, distPointSeg } from './util.js';

const V = PLAYER.sprintSpeed * 0.95;
// Os lugares que ele olha: um leque em volta do rumo do ataque, a três distâncias.
const RAIO = [5.5, 9.5, 14], LEQUE = 5, ABRE = 0.36;

// Quanto vale pedir a bola em (x, z), com c devolvendo.
function nota(m, p, c, x, z) {
  const T = p.team, dir = attackDir(T), rx = x * dir, nas = rx - (m.offLine[T] - AP.runOnside);
  if (Math.abs(z) > HW - 2 || rx > HL - 5 || nas > 8) return -99;
  const ox = c.x + c.vx * 0.5, oz = c.z + c.vz * 0.5, eu = tempoAte(p, x, z, V), d = Math.hypot(x - ox, z - oz);
  let s = 0, ele = 3, linha = 4;
  for (const q of m.players) {
    if (q.sentOff || q === p || q === c) continue;
    if (q.team === T) { if (q.role !== 'GK') s -= 0.22 * Math.max(0, 7 - Math.hypot(q.x + q.vx * 0.5 - x, q.z + q.vz * 0.5 - z)); continue; }
    ele = Math.min(ele, tempoAte(q, x, z, V) + 0.15);
    linha = Math.min(linha, distPointSeg(q.x + q.vx * 0.3, q.z + q.vz * 0.3, ox, oz, x, z));
  }
  return s + 1.5 * clamp(ele - eu, -1, 1) + 0.45 * Math.min(linha, 3) - (linha < 1.1 ? 1.2 : 0) + 0.08 * (rx - p.tabX) - 0.3 * Math.max(0, p.tabX - 1 - rx)
    + (nas > 0.5 ? 0.35 : 0) + (Math.hypot(HL - rx, z) < 24 && Math.abs(z) < 16 ? 0.7 : 0) - 0.2 * Math.max(0, 6.5 - d) - 0.1 * Math.max(0, d - 20);
}

// O melhor lugar { x, z, s }. fica: já está indo a um; só troca com folga (senão null).
function espaco(m, p, c, fica = false) {
  const dir = attackDir(p.team);
  let best = null;
  for (const r of RAIO) for (let k = -LEQUE; k <= LEQUE; k++) {
    const x = p.x + Math.cos(k * ABRE) * r * dir, z = p.z + Math.sin(k * ABRE) * r * dir, s = nota(m, p, c, x, z);
    if (!best || s > best.s) best = { x, z, s };
  }
  return fica && nota(m, p, c, p.runX, p.runZ) + AP.tabStick >= best.s ? null : best;
}

function vaiPara(m, p, S) {
  p.runX = S.x; p.runZ = S.z; p.tabEm = m.tick + Math.round(AP.tabEvery * 60);
  p.depR = Math.atan2(S.z - p.z, S.x - p.x);
  // Perto, para o lado e sem ninguém na disputa: não precisa virar as costas para a bola, vai
  // trotando de lado, de frente para ela.
  const d = Math.hypot(S.x - p.x, S.z - p.z), lado = Math.abs(angleDiff(p.depR, Math.atan2(m.ball.z - p.z, m.ball.x - p.x)));
  p.tabJ = d < 11 && (S.x - p.x) * attackDir(p.team) < 0.85 * d && lado > 0.55 && lado < 2.3 && p.speed < 6.5 && semPressa(m, p, S) ? 'lado' : 'pique';
}
// Trotando ele ainda chega antes de todos?
function semPressa(m, p, S) {
  const eu = tempoAte(p, S.x, S.z, AP.tabSide);
  return !m.players.some((q) => q.team !== p.team && !q.sentOff && tempoAte(q, S.x, S.z, V) < eu - 0.25);
}

// p acabou de tocar para c. pedida: foi o humano quem mandou. true: vai.
export function comecaTabela(m, p, c, pedida) {
  p.tabX = p.x * attackDir(p.team);
  const S = espaco(m, p, c);
  if (!pedida && S.s < AP.tabMin) return false;
  p.runT = p.runDur = AP.tabTime; p.runPrep = 0; p.runKind = 'tabela'; p.runCega = false; p.tabCom = c.id;
  p.runCue = true; p.cueHuman = pedida; p.callT = 0; p.callShort = false;
  vaiPara(m, p, S);
  p.kickLock = Math.min(p.kickLock, SAIDA);
  p.depK = 'tabela'; p.depD = 1.3 + 0.4 * acaso(m, p, 6);
  // Quem o marcava vai com os olhos na bola um instante: é o que faz a tabela valer.
  for (const q of m.players) if (q.team !== p.team && q.role !== 'GK' && Math.hypot(q.x - p.x, q.z - p.z) < 5) q.olhaAte = m.time + AP.tabLook * (0.6 + 0.8 * acaso(m, q, 7));
  m.events.push({ type: 'run', team: p.team, id: p.id, giveAndGo: true, human: pedida });
  return true;
}

// Um passo da corrida. (A bola já foi de quem a recebeu para outro: conta com quem a tem.)
export function correTabela(m, p, dt) {
  const dir = attackDir(p.team), lim = m.offLine[p.team] - AP.runOnside, c = m.owner || m.passTarget || m.players[p.tabCom];
  if (m.tick >= p.tabEm) {
    const S = espaco(m, p, c, true);
    if (S) vaiPara(m, p, S); else p.tabEm = m.tick + Math.round(AP.tabEvery * 60);
  }
  const x = Math.min(p.runX * dir, lim) * dir, dx = x - p.x, dz = p.runZ - p.z, d = Math.hypot(dx, dz);
  // Chegou: devagar e aberto para a bola, no lugar em que a quer.
  if (d < 1.2 && p.runX * dir <= lim) { m.steer(p, dx, dz, 1.4, dt); return m.face(p, m.ball.x, m.ball.z, dt); }
  if (p.tabJ === 'lado') { m.steerTo(p, x, p.runZ, AP.tabSide, dt); return m.face(p, m.ball.x, m.ball.z, dt, 0.8); }
  if (p.runX * dir > lim && lim - p.x * dir < 3) {
    // Quer a bola nas costas deles: segura a linha correndo ao longo dela até o passe sair.
    const vx = clamp((lim - p.x * dir) / AP.runHold, -1.5, V * 0.93), vz = clamp((p.runZ - p.z) * 2, -1, 1) * Math.sqrt(V * V - vx * vx);
    return m.steer(p, vx * dir, vz, Math.max(2, Math.hypot(vx, vz)), dt);
  }
  // Contorna quem está no caminho, pelo lado em que já vem.
  let ux = dx / (d || 1), uz = dz / (d || 1);
  for (const q of m.players) {
    if (q.team === p.team || q.sentOff) continue;
    const qx = q.x + (q.vx - p.vx) * 0.15 - p.x, qz = q.z + (q.vz - p.vz) * 0.15 - p.z, f = qx * ux + qz * uz, l = ux * qz - uz * qx;
    if (f < 0 || f > Math.min(4, d) || Math.abs(l) > 1.5) continue;
    const k = (l > 0 ? -1.2 : 1.2) * (1 - f / 4) * (1.5 - Math.abs(l)) / 1.5, a = ux, b = uz;
    ux = a - b * k; uz = b + a * k;
  }
  m.steerTo(p, p.x + ux * d, p.z + uz * d, PLAYER.sprintSpeed, dt, d > 4 ? 6.5 : 2.5);
}

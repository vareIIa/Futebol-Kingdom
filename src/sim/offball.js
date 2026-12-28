// Corpo de quem está sem a bola: para onde ele fica virado enquanto se move, e o
// passo de quem está longe do lance.
//
// O steer() vira o jogador para onde ele anda. Sem a bola, gente de verdade não
// corre assim: trotando, abre o quadril para o lado da bola; com o lance às costas
// e sem pressa, recua de costas; perto da bola, quem marca vai de lado, de base
// baixa; só no pique o corpo aponta para onde corre. De lado, só esse último: o
// passo lateral de quem está longe do lance parece caranguejo.
import { Math } from '../core/mat.js';
import { PLAYER, SIM_DT } from '../config.js';
import { attackDir } from './sides.js';
import { rumoDe } from './motion.js';
import { angleDiff, clamp } from './util.js';

// Quanto o corpo pode ficar virado para fora do rumo em que anda (rad), pela velocidade (m/s).
const DEF = [[0, 0.85], [3.4, 0.85], [5.3, 0.5], [6.5, 0.2], [7.4, 0]];
const ATT = [[0, 0.7], [2.1, 0.75], [3.7, 0.65], [5.1, 0.4], [6.5, 0.12], [7.4, 0]];
const ABRE = [[0, 1.35], [3.6, 1.25], [4.9, 0.45], [6.5, 0.12], [7.4, 0]]; // acabou de passar e abriu o corpo: trota de lado, de olho na bola (after.js)
const at = (T, v) => {
  for (let i = 1; i < T.length; i++) if (v <= T[i][0]) { const a = T[i - 1], b = T[i]; return a[1] + (b[1] - a[1]) * (v - a[0]) / (b[0] - a[0]); }
  return T[T.length - 1][1];
};
const SHUFFLE_R = 16, SHUFFLE_V = 3.8; // passo lateral: perto da bola (m) e até esta velocidade (m/s)
const BACK_V = [3.2, 2.0];             // recuo de costas até esta velocidade: defendendo, atacando
const BACK_MIN = 2.45;                 // e de costas mesmo, sem meio-termo de lado (rad)
const TURN = 0.75; // giro do corpo sem a bola: mais calmo que o de quem muda de rumo

export function orientOffBall(m, dt) {
  const b = m.ball, poss = m.possessionTeam();
  for (const p of m.players) {
    // Só quem está livre: com a bola, na mira do passe, cercando, em gesto ou no
    // comando do humano, quem manda no rumo é a jogada.
    if (p === m.owner || p === m.passTarget || p.hum || p.role === 'GK' || p.sentOff || p.wall || p.setPiece
      || p.action !== 'none' || p.kickT > 0 || p.jockey || p.duel || p.runT > 0 || p.foolT > 0) { p.openS = 0; p.back = false; continue; }
    const v = p.speed;
    if (v < 0.6 && Math.hypot(p.tvx, p.tvz) < 0.6) continue;
    // Rumo do corpo na corrida (motion.js): já o da próxima passada, não o de agora.
    const va = rumoDe(p, p.tvx, p.tvz);
    if (va === null) continue;
    let rel = angleDiff(va, Math.atan2(b.z - p.z, b.x - p.x));
    // Bola bem atrás: continua aberto para o lado em que já estava (senão o corpo
    // trocaria de lado a cada passo).
    const s = p.openS || Math.sign(rel) || 1;
    if (Math.abs(rel) > 2.5 && Math.sign(rel) !== s) rel = s * Math.PI; else p.openS = Math.sign(rel) || s;
    const att = poss === p.team, a = Math.abs(rel), vb = BACK_V[att ? 1 : 0];
    // De costas entra com a bola bem atrás e só sai com folga (nada de girar e desgirar).
    p.back = p.back ? a > 1.6 && v < vb + 0.4 : a > 2.1 && v < vb;
    const near = !att && v < SHUFFLE_V && Math.hypot(b.x - p.x, b.z - p.z) < SHUFFLE_R;
    const off = near ? a : p.back ? Math.max(a, BACK_MIN) : Math.min(a, at(p.depT >= 0 && p.depJ === 'abre' ? ABRE : att ? ATT : DEF, v));
    m.faceAng(p, va + p.openS * off, dt, TURN);
    p.mira = p.openS * off; p.miraV = 1;
  }
}

// Ritmo de quem só ajeita a posição, longe do lance: caminha e trota de verdade.
// d: distância ao lugar dele; sp: o ritmo que a posição pediu.
export function easyPace(m, p, d, sp) {
  const far = Math.hypot(m.ball.x - p.x, m.ball.z - p.z);
  if (sp >= PLAYER.sprintSpeed || far < 20) return sp;
  const k = clamp((far - 20) / 15, 0, 1); // 0 perto do lance, 1 a 35 m
  return d > 4 ? sp + (3.4 - sp) * k : sp + (1.4 - sp) * k;
}

// O lugar pedido muda aos saltos (troca de função, de lado, de espaço livre). O
// alvo dele desliza até lá (tau, s), partindo de para onde ele já ia: sem isto o
// jogador invertia a corrida de um passo para o outro, 13 vezes por minuto.
export function settle(m, p, a, tau) {
  if (m.tick - (p.goalTick ?? -9) > 1) { p.goalX = p.x + p.vx * 0.3; p.goalZ = p.z + p.vz * 0.3; }
  p.goalTick = m.tick;
  const k = SIM_DT / (SIM_DT + tau);
  p.goalX += (a.x - p.goalX) * k; p.goalZ += (a.z - p.goalZ) * k;
  return { x: p.goalX, z: p.goalZ };
}

// Vai até a, a d metros. Só sai do lugar se estiver longe dele (loose, m), e para
// quando chega: sem isso o jogador fica dando passinhos a cada movimento da bola.
// abre (rad): parado, abre o corpo da bola para o gol que ataca, para receber de frente.
export function goTo(m, p, a, d, loose, sp, dt, abre = 0) {
  if (p.aiMove ? d > 0.5 : d > loose) {
    p.aiMove = true;
    m.steerTo(p, a.x, a.z, sp, dt);
  } else {
    p.aiMove = false;
    m.steer(p, 0, 0, 0, dt);
    const b = Math.atan2(m.ball.z - p.z, m.ball.x - p.x);
    m.faceAng(p, abre ? b + clamp(angleDiff(b, attackDir(p.team) > 0 ? 0 : Math.PI), -abre, abre) : b, dt);
  }
}

// Ritmo de quem se ajeita, a d metros do lugar: perto anda, e solta o passo conforme falta mais.
export const passeio = (d) => clamp(1.1 + 0.42 * d, 1.5, PLAYER.jogSpeed);

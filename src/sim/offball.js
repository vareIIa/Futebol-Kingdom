// Corpo de quem está sem a bola: para onde ele fica virado enquanto se move, e o
// passo de quem está longe do lance.
//
// O steer() vira o jogador para onde ele anda. Sem a bola, gente de verdade não
// corre assim: trotando, abre o quadril para o lado da bola; com o lance às costas
// e sem pressa, recua de costas; perto da bola, quem marca vai de lado, de base
// baixa; só no pique o corpo aponta para onde corre. De lado, só esse último: o
// passo lateral de quem está longe do lance parece caranguejo.
import { PLAYER } from '../config.js';
import { angleDiff, clamp, turnToward } from './util.js';

// Quanto o corpo pode ficar virado para fora do rumo em que anda (rad), pela velocidade (m/s).
const DEF = [[0, 0.85], [4.2, 0.85], [6.2, 0.5], [7.2, 0.2], [8, 0]];
const ATT = [[0, 0.7], [2.8, 0.75], [4.5, 0.65], [6.0, 0.4], [7.2, 0.12], [8, 0]];
const at = (T, v) => {
  for (let i = 1; i < T.length; i++) if (v <= T[i][0]) { const a = T[i - 1], b = T[i]; return a[1] + (b[1] - a[1]) * (v - a[0]) / (b[0] - a[0]); }
  return T[T.length - 1][1];
};
const SHUFFLE_R = 16, SHUFFLE_V = 4.6; // passo lateral: perto da bola (m) e até esta velocidade (m/s)
const BACK_V = [4.0, 2.6];             // recuo de costas até esta velocidade: defendendo, atacando
const BACK_MIN = 2.45;                 // e de costas mesmo, sem meio-termo de lado (rad)
const TURN = 7.5; // giro do corpo sem a bola (rad/s): mais calmo que o de quem conduz

export function orientOffBall(m, dt) {
  const b = m.ball, poss = m.possessionTeam();
  for (const p of m.players) {
    // Só quem está livre: com a bola, na mira do passe, cercando, em gesto ou no
    // comando do humano, quem manda no rumo é a jogada.
    if (p === m.owner || p === m.passTarget || p === m.controlled || p.role === 'GK' || p.sentOff || p.wall || p.setPiece
      || p.action !== 'none' || p.kickT > 0 || p.jockey || p.duel || p.runT > 0 || p.foolT > 0) { p.openS = 0; p.back = false; continue; }
    const v = p.speed;
    if (v < 0.6) continue;
    const va = Math.atan2(p.vz, p.vx);
    let rel = angleDiff(va, Math.atan2(b.z - p.z, b.x - p.x));
    // Bola bem atrás: continua aberto para o lado em que já estava (senão o corpo
    // trocaria de lado a cada passo).
    const s = p.openS || Math.sign(rel) || 1;
    if (Math.abs(rel) > 2.5 && Math.sign(rel) !== s) rel = s * Math.PI; else p.openS = Math.sign(rel) || s;
    const att = poss === p.team, a = Math.abs(rel), vb = BACK_V[att ? 1 : 0];
    // De costas entra com a bola bem atrás e só sai com folga (nada de girar e desgirar).
    p.back = p.back ? a > 1.6 && v < vb + 0.4 : a > 2.1 && v < vb;
    const near = !att && v < SHUFFLE_V && Math.hypot(b.x - p.x, b.z - p.z) < SHUFFLE_R;
    const off = near ? a : p.back ? Math.max(a, BACK_MIN) : Math.min(a, at(att ? ATT : DEF, v));
    p.facing = turnToward(p.pFacing, va + p.openS * off, TURN * dt);
  }
}

// Ritmo de quem só ajeita a posição, longe do lance: caminha e trota de verdade.
// d: distância ao lugar dele; sp: o ritmo que a posição pediu.
export function easyPace(m, p, d, sp) {
  const far = Math.hypot(m.ball.x - p.x, m.ball.z - p.z);
  if (sp >= PLAYER.sprintSpeed || far < 20) return sp;
  const k = clamp((far - 20) / 15, 0, 1); // 0 perto do lance, 1 a 35 m
  return d > 4 ? sp + (4.2 - sp) * k : sp + (1.7 - sp) * k;
}

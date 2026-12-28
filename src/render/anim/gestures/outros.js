// Os outros em campo, para os gestos que dependem deles: quem é cada id, de que lado está e a
// mão encostada na malha do corpo dele (abraço, disputa, peito batido).
import { smooth } from '../rig.js';
import { aim, torsoPt } from './reach.js';

// Quem está desenhado, por id: os jogadores e os bonecos.
export const REG = new Map(), VIEWS = new Map();

const T1 = { on: null, p: [0, 0, 0], n: [0, 0, 0] };
// Mão i na malha do tronco de q: y (altura, m), a (ângulo em volta dele: 0 peito, ±π costas).
export function touchBody(v, i, w, q, y, a, layer = 0) {
  const Q = VIEWS.get(q.id);
  if (!Q || !(w > 0.002)) return;
  const b = Math.atan2(Math.sin(a), Math.cos(a)), sg = b >= 0 ? 1 : -1, d = i ? 1 : -1;
  torsoPt(Q, y, Math.abs(b), sg, T1);
  // Dedos seguem em volta do corpo dele (a mão esquerda no sentido crescente do ângulo).
  aim(v, i, w, T1.on, T1.p, [d * T1.n[2], 0.45, -d * T1.n[0]], [-T1.n[0], 0, -T1.n[2]], [-0.05, -0.55, d], 0.12, 0.16, layer);
}
// Rumo de p visto do corpo de q (0: na frente dele; positivo: à direita).
export const bearing = (p, q) => { const a = Math.atan2(p.z - q.z, p.x - q.x) - q.facing; return Math.atan2(Math.sin(a), Math.cos(a)); };
export const longe = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);
// 1 virado para q, 0 de lado: a mão só sai para quem está na frente.
export const facingTo = (p, q) => smooth(0.35, 0.8, Math.cos(bearing(q, p)));

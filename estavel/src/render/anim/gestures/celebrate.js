// Gol: quem marcou (o mais perto da bola, do time que marcou) comemora com os
// braços para cima e pulinhos; os companheiros vibram; quem sofreu baixa a
// cabeça com as mãos na cintura. A simulação não diz quem fez o gol: o
// registro de jogadores dá o mais perto.
import { PITCH } from '../../../config.js';
import { attackDir } from '../../../sim/match.js';
import { lerp, smooth } from '../rig.js';

// Registro dos jogadores desenhados (por id), para gestos que dependem dos outros.
export const REG = new Map();

export function celebrate(v, t, ball) {
  const p = v.p;
  const inNet = Math.abs(ball.x) > PITCH.halfLength + 0.1 && Math.abs(ball.z) < PITCH.goalHalfWidth && ball.y < PITCH.goalHeight;
  if (!inNet) { v.goalT = 0; return; }
  v.goalT = (v.goalT || 0) + 1 / 60;
  const side = Math.sign(ball.x), scored = attackDir(p.team) === side;
  const e = smooth(0.15, 0.6, v.goalT); // reage um instante depois
  if (scored) {
    let best = null, bd = Infinity;
    for (const q of REG.values()) {
      if (q.team !== p.team || q.role === 'GK') continue;
      const d = Math.hypot(q.x - ball.x, q.z - ball.z);
      if (d < bd) { bd = d; best = q; }
    }
    const s = Math.sin(v.clock * 7 + p.id);
    if (best === p) {
      t.shL = lerp(t.shL, 2.7 + 0.15 * s, e); t.shR = lerp(t.shR, 2.7 - 0.15 * s, e); t.abd = lerp(t.abd, 0.35, e);
      t.elL = t.elR = lerp(t.elL, 0.25, e); t.lean = lerp(t.lean, 0.18, e); t.nod = lerp(t.nod, 0.45, e);
      t.drop = -0.1 * e * Math.max(0, Math.sin(v.clock * 8)); // pulinhos
    } else if (Math.hypot(p.x - ball.x, p.z - ball.z) < 30) {
      t.shR = lerp(t.shR, 2.3 + 0.35 * s, e); t.elR = lerp(t.elR, 1.0, e); // punho cerrado
      t.shL = lerp(t.shL, 0.5, e); t.elL = lerp(t.elL, 1.4, e); t.nod = lerp(t.nod, 0.2, e);
    }
  } else if (p.role !== 'GK' || v.goalT > 0.6) {
    // Quem sofreu: cabeça baixa, mãos na cintura (aproximado), ombros caídos.
    t.nod = lerp(t.nod, -0.55, e); t.lean = lerp(t.lean, -0.12, e);
    t.abd = lerp(t.abd, 0.7, e); t.shL = lerp(t.shL, -0.35, e); t.shR = lerp(t.shR, -0.35, e);
    t.elL = lerp(t.elL, 1.9, e); t.elR = lerp(t.elR, 1.9, e); t.head *= 1 - 0.7 * e;
  }
}

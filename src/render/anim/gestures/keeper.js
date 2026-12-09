// Goleiro: postura de expectativa, bola segura, reposição com a mão e o mergulho.
import { PLAYER } from '../../../config.js';
import { clamp } from '../../../sim/util.js';
import { HIP, lerp, smooth } from '../rig.js';

export function keeperStance(v, t, hasBall, dt) {
  const p = v.p;
  // Recuando de costas (p.backpedal da simulação, ou andando para trás): tronco
  // em pé, olhar no jogo, mãos na altura da cintura prontas para a defesa.
  const backing = !hasBall && p.action === 'none' && (p.backpedal || (v.uF < -0.5 && v.sp > 1));
  v.backW += ((backing ? 1 : 0) - v.backW) * (1 - Math.exp(-8 * dt));
  if (hasBall) {
    // Bola segura contra o peito, com as duas mãos.
    t.shL = t.shR = 0.7; t.elL = t.elR = 1.35; t.abd = -0.2;
  } else if (p.speed < 3) {
    // Goleiro em posição de expectativa: joelhos dobrados, mãos à frente e abertas.
    t.lean -= 0.15; t.abd = 0.45; t.elL = t.elR = 0.7; t.shL = t.shR = 0.2;
  }
  if (v.backW > 0.01) {
    const w = v.backW;
    t.lean = lerp(t.lean, -0.06, w); t.nod = lerp(t.nod, 0.08, w);
    t.shL = lerp(t.shL, 0.35, w); t.shR = lerp(t.shR, 0.35, w);
    t.elL = lerp(t.elL, 0.95, w); t.elR = lerp(t.elR, 0.95, w); t.abd = lerp(t.abd, 0.5, w);
    t.twist *= 1 - 0.8 * w;
  }
}

// Reposição do goleiro com a mão: agacha, as duas mãos levam a bola para trás
// e a soltam rente ao chão à frente, com o corpo acompanhando.
export function gkThrow(v, t) {
  const p = v.p;
  const u = 1 - p.kickT / p.kickDur, c0 = p.kickWind / p.kickDur;
  const back = smooth(0, c0 * 0.8, u) * (1 - smooth(c0 * 0.8, c0 + 0.15, u));
  const fwd = smooth(c0 * 0.6, c0 + 0.25, u) * (1 - smooth(0.75, 1, u));
  const down = Math.sin(Math.PI * clamp(u / Math.max(c0 + 0.4, 0.5), 0, 1));
  t.shL = t.shR = -0.5 * back + 1.0 * fwd; t.elL = t.elR = 0.25; t.abd = 0.08;
  t.lean = -0.55 * down; t.drop = 0.14 * down; t.nod = 0.2 * down;
  t.knL -= 0.3 * down; t.knR -= 0.5 * down; t.thR += 0.45 * down; // passo à frente com a perna direita
}

// Mergulho e o chão depois dele. Devolve true se cuidou da pose (fly >= 0 fixa a altura do quadril).
export function keeperAir(v, t) {
  const p = v.p;
  const diveSide = p.diveDir * (Math.cos(p.facing) >= 0 ? 1 : -1); // lado no referencial do corpo
  if (p.action === 'dive') {
    // Impulso, corpo esticado na horizontal e as duas mãos na altura da bola.
    const k = 1 - Math.max(0, p.actionT) / PLAYER.diveTime;
    t.roll = diveSide * 1.4 * smooth(0, 0.45, k);
    t.fly = 0.32 + p.diveH * 0.6 * Math.sin(Math.PI * Math.min(1, k / 0.85));
    // Mergulho alto: braços esticados acima da cabeça; baixo: braços ao lado, rente à grama.
    t.shL = t.shR = 1.7 + 1.15 * smooth(0.25, 1.1, p.diveH); t.elL = t.elR = 0.1; t.abd = 0.15;
    t.thL = 0.25; t.knL = -0.5; t.thR = -0.25; t.knR = -0.2;
    t.lean = 0; t.twist = 0; t.nod = 0; t.drop = 0; t.shift = 0; t.sway = 0;
    return true;
  }
  if (p.downT > 0) {
    // No chão depois do mergulho: vira de lado para de frente, põe um joelho por
    // baixo, empurra o chão com as mãos e sobe (o quadril passa por agachado).
    const u = 1 - p.downT / PLAYER.diveRecover; // 0 logo após cair → 1 em pé
    t.roll = diveSide * 1.4 * (1 - smooth(0.05, 0.6, u));
    t.fly = 0.32 + (HIP - 0.32) * smooth(0.3, 1, u) + 0.08 * Math.sin(Math.PI * smooth(0.15, 0.55, u));
    const push = Math.sin(Math.PI * smooth(0.1, 0.7, u));        // mãos no chão
    const tuck = Math.sin(Math.PI * smooth(0.1, 0.95, u));       // joelho por baixo
    t.shL = t.shR = 1.2 * (1 - smooth(0, 0.3, u)) - 0.5 * push; t.elL = t.elR = 0.6 - 0.3 * push; t.abd = 0.3 + 0.2 * push;
    t.lean = -0.55 * tuck; t.nod = 0.25 * tuck;
    const near = diveSide > 0 ? 'R' : 'L', far = diveSide > 0 ? 'L' : 'R';
    t['th' + far] = 1.3 * tuck; t['kn' + far] = -2.0 * tuck;
    t['th' + near] = 0.3 * (1 - u) + 0.5 * tuck; t['kn' + near] = -0.6 * (1 - u) - 1.1 * tuck;
    t.drop = 0; t.shift = 0; t.sway = 0;
    return true;
  }
  return false;
}

// Pés em lugar marcado por um gesto que manda no quadril: sentado no gramado
// (falta sofrida, remada) e dançando. Fixa a altura do quadril (t.fly) e leva cada
// tornozelo por cinemática inversa, relativo à raiz: o pé que não muda de alvo fica
// parado no gramado, por mais que o quadril mexa.
// pisa(), por cima dela, prende os pés no mundo: é o que a comemoração usa em campo.
import { angleDiff, clamp } from '../../../sim/util.js';
import { FOOT, legIK, lerp, smooth } from '../rig.js';

const IK = { th: 0, kn: 0, hx: 0 };
// h: altura do quadril; sx, sz: quadril à frente e à direita da raiz.
// L, R: [à frente da raiz, para fora da junta do quadril, acima do gramado, ponta para cima (rad)].
export function placeFeet(v, t, w, h, sx, sz, L, R) {
  t.feet = [L, R]; // (a pose de menu resolve as próprias pernas: menu.js)
  t.fly = lerp(v.locoH, h, w); t.fwdS = lerp(t.fwdS, sx, w); t.shift = lerp(t.shift, sz, w); t.drop *= 1 - w;
  for (let j = 0; j < 2; j++) {
    const F = j ? R : L, K = j ? 'R' : 'L', sg = j ? 1 : -1;
    legIK(IK, F[0] - t.fwdS, F[1] - sg * t.shift, FOOT + F[2], t.fly, t.lean * 0.4, t.roll, j === 1);
    t['th' + K] = lerp(t['th' + K], IK.th, w); t['kn' + K] = lerp(t['kn' + K], IK.kn, w); t['hx' + K] = lerp(t['hx' + K], IK.hx, w);
    t['hy' + K] *= 1 - w; t['am' + K] *= 1 - w; t['an' + K] = lerp(t['an' + K], F[3], w);
  }
}

// Os mesmos pés, no mundo (v.footAt: a pose final os leva ao ponto exato). O que está no chão fica
// onde pisou, com o corpo andando e virando por cima dele, e, se ficar a mais de `passo` metros de onde
// deveria estar, dá um passo até lá; o que está no ar vai com o corpo. Chegando da corrida, cada um sai
// de onde estava, com a velocidade que tinha, e pisa `leva` segundos depois.
// L, R: como em placeFeet; o quinto número é quanto o calcanhar sobe com a ponta ainda no chão (m).
const CHAO = 0.012, YAW = 0.7;
export function pisa(v, L, R, passo = 0.16, leva = 0.2, w = 1) {
  if (v.semPes || !v.ankW || !v.p.celeb) return; // (vitrine: menu.js; gesto que já está saindo: celebrate.js)
  const S = v.pisada || (v.pisada = { t: -9, p: [{}, {}] }), dt = v.clock - S.t, novo = !(dt >= 0 && dt < 0.1), a = -v.root.rotation.y, c = Math.cos(a), s = Math.sin(a), X = v.root.position, p = v.p;
  S.t = v.clock;
  for (let i = 0; i < 2; i++) {
    const F = i ? R : L, q = S.p[i], o = (i ? 1 : -1) * (F[1] + 0.1), h = F[2], x = X.x + F[0] * c - o * s, z = X.z + F[0] * s + o * c;
    // Sai do chão (ou da corrida) em (px, py, pz), com a velocidade (ux, uy, uz) do mundo.
    const sai = (px, py, pz, ux, uy, uz) => {
      const dx = px - x, dz = pz - z, e = Math.hypot(dx, dz), wx = ux - p.vx, wz = uz - p.vz;
      Object.assign(q, { ar: true, u: 0, T: leva * clamp(0.75 + 0.8 * e, 0.75, 1.5), f: dx * c + dz * s, s: c * dz - s * dx, y: py - h, vf: clamp(wx * c + wz * s, -6, 6), vs: clamp(c * wz - s * wx, -6, 6), vy: clamp(uy, -3, 3), arco: h > CHAO ? 0 : clamp(0.02 + 0.16 * e, 0.02, 0.09) });
    };
    let y = 0;
    if (novo) {
      const A = v.ankW[i], V = v.ankV[i];
      if (h <= CHAO && A.y < FOOT + 0.015 && Math.hypot(A.x - x, A.z - z) < passo) Object.assign(q, { ar: false, x: A.x, z: A.z, a });
      else sai(A.x, Math.max(0, A.y - FOOT), A.z, V.x, V.y, V.z);
    } else if (!q.ar && (h > CHAO || Math.hypot(q.x - x, q.z - z) > passo || Math.abs(angleDiff(q.a, a)) > YAW)) sai(q.x, 0, q.z, 0, 0, 0);
    if (q.ar) {
      // (Levado pelo gesto, anda conforme sobe: rente ao chão, raspava.)
      q.u = Math.min(1, q.u + (novo ? 0 : dt) / q.T * (q.arco || h <= CHAO ? 1 : smooth(0, 0.05, h + q.y * (1 - q.u))));
      const u = q.u, k = 1 - u * u * (3 - 2 * u), m = u * (1 - u) * (1 - u) * q.T, f = q.f * k + q.vf * m, l = q.s * k + q.vs * m;
      q.x = x + f * c - l * s; q.z = z + f * s + l * c;
      y = Math.max(0, h + q.y * k + q.vy * m + q.arco * 4 * u * (1 - u));
      if (h <= CHAO && (u >= 1 || (y < 0.002 && (u > 0.5 || !q.arco)))) { q.ar = false; q.a = a; } // pisou
    }
    Object.assign(v.footAt[i], { x: q.x, z: q.z, y: FOOT + y + (F[4] || 0), w });
  }
}

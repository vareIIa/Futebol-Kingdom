// Pés em lugar marcado por um gesto que manda no quadril: sentado no gramado
// (falta sofrida, remada) e dançando. Fixa a altura do quadril (t.fly) e leva cada
// tornozelo por cinemática inversa, relativo à raiz: o pé que não muda de alvo fica
// parado no gramado, por mais que o quadril mexa.
import { FOOT, legIK, lerp } from '../rig.js';

const IK = { th: 0, kn: 0, hx: 0 };
// h: altura do quadril; sx, sz: quadril à frente e à direita da raiz.
// L, R: [à frente, para fora, acima do gramado, ponta para cima (rad)].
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

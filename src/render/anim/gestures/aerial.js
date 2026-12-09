// Jogo aéreo: domínio de peito e de coxa (e o goleiro agarrando) e o cabeceio.
import { PLAYER } from '../../../config.js';
import { clamp } from '../../../sim/util.js';
import { lerp, smooth } from '../rig.js';

// Domínio: bola chegando alta — amortece no peito ou na coxa (ou agarra, o goleiro).
export function controlPose(v, t, dt, hasBall, ball) {
  const p = v.p, gk = p.role === 'GK';
  if (hasBall && !v.hadBall) {
    const by = ball.y;
    if (gk && p.action !== 'dive' && p.downT <= 0) { v.ctrlT = 0.3; v.ctrlKind = 'catch'; }
    else if (!gk && by > 0.38) { v.ctrlT = 0.38; v.ctrlKind = by > 0.95 ? 'chest' : 'thigh'; v.ctrlLeg = p.touchSide; }
  }
  v.hadBall = hasBall;
  if (v.ctrlT > 0) {
    v.ctrlT -= dt;
    const k = 1 - Math.max(0, v.ctrlT) / (v.ctrlKind === 'catch' ? 0.3 : 0.38), b = Math.sin(Math.PI * k);
    if (v.ctrlKind === 'chest') {
      // Peito: arqueia para trás, braços abertos, joelhos cedendo.
      t.lean = lerp(t.lean, 0.35, b); t.abd = lerp(t.abd, 0.9, b); t.shL = lerp(t.shL, 0.3, b); t.shR = lerp(t.shR, 0.3, b);
      t.elL = t.elR = lerp(0.5, 0.9, b); t.drop = 0.06 * b; t.nod = lerp(t.nod, -0.6, b);
    } else if (v.ctrlKind === 'thigh') {
      // Coxa: levanta a coxa na frente e desce com a bola, amortecendo.
      const K = v.ctrlLeg ? 'R' : 'L';
      t['th' + K] = lerp(t['th' + K], 1.15, b); t['kn' + K] = lerp(t['kn' + K], -1.35, b);
      t.abd = lerp(t.abd, 0.55, b); t.lean = lerp(t.lean, 0.05, b); t.nod = lerp(t.nod, -0.55, b);
    } else if (!p.kickT) {
      // Goleiro agarrando: mãos vão à frente ao encontro da bola e trazem ao peito.
      t.shL = t.shR = lerp(t.shL, 1.25, b); t.elL = t.elR = lerp(t.elL, 0.5, b); t.lean -= 0.12 * b; t.drop = 0.05 * b;
    }
  }
}

// Golpe de cabeça conforme o que saiu dele (p.headKind, escrito no contato):
// para o gol a testa desce; afastando, o pescoço estala com o tronco; desviando
// (de leve, para trás), a cabeça sobe; passe, golpe curto e amortecido.
const HEAD_HIT = { goal: [-0.7, -0.6], clear: [-0.55, -0.75], flick: [0.35, -0.2], pass: [-0.3, -0.35], '': [-0.6, -0.55] };

// Cabeceio: agacha, salta com os braços subindo, arqueia e golpeia com a testa.
// Na saída e na chegada ao chão as pernas dobram para os pés ficarem no gramado
// (o quadril começa e termina abaixo da altura de pé).
export function headerPose(v, t) {
  const p = v.p;
  const dur = v.actT0 > 0.1 ? v.actT0 : PLAYER.headerTime || 0.45;
  const k = clamp(1 - Math.max(0, p.actionT) / dur, 0, 1);
  const jump = dur > 0.4; // cabeceio sem salto (bola baixa): só o golpe
  const j = jump ? (PLAYER.jumpHeight || 0.6) * Math.sin(Math.PI * k) : 0;
  const crouch = 0.08 * (1 - smooth(0, 0.18, k)) + 0.06 * smooth(0.85, 1, k);
  t.fly = v.locoH - crouch + j;
  const air = jump ? Math.sin(Math.PI * k) : 0;
  // Pernas: no chão (agachado) → recolhidas no ar → de novo no chão.
  const onAir = smooth(0.12, 0.3, k) * (1 - smooth(0.78, 0.95, k));
  // Joelho que deixa o tornozelo no chão logo abaixo do quadril (lei dos cossenos, coxa = canela = 0,44).
  const dl = Math.max(0.3, t.fly - 0.05), kb = -Math.acos(clamp((dl * dl - 0.3872) / 0.3872, -1, 1));
  t.thL = lerp(-kb / 2, 0.35 * air, onAir); t.knL = lerp(kb, -0.25 - 0.75 * air, onAir);
  t.thR = lerp(-kb / 2, 0.1 * air, onAir); t.knR = lerp(kb, -0.2 - 0.5 * air, onAir);
  t.amL = t.amR = onAir * 0.6;
  t.shL = t.shR = 0.5 + 0.7 * air; t.elL = t.elR = 1.2; t.abd = 0.55;
  const hit = HEAD_HIT[p.headKind] || HEAD_HIT[''];
  const s = smooth(0.45, 0.7, k);
  t.lean = 0.3 * smooth(0.1, 0.45, k) + hit[1] * s;
  t.nod = 0.35 + (hit[0] - 0.35) * s; t.drop = 0; t.shift = 0;
}

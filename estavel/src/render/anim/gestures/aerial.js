// Jogo aéreo: domínio de peito e de coxa e o cabeceio.
import { PLAYER } from '../../../config.js';
import { clamp } from '../../../sim/util.js';
import { FOOT, lerp, smooth } from '../rig.js';
import { REG } from './celebrate.js';
import { bodyMeet } from '../../../sim/aerial.js';

// Domínio com o corpo: a bola alta que vem nele é recebida no peito ou na coxa. O
// corpo se arma antes (bodyMeet, sim/aerial.js), cede com ela no contato e a
// acompanha descer até o pé. (O goleiro agarrando é de keeper.js.)
const C_BACK = 0.42; // do contato até a corrida voltar (s)
export function controlPose(v, t, dt, hasBall, ball) {
  const p = v.p, C = v.ctrl || (v.ctrl = { w: 0, e: 9, chest: false, y: 1, leg: 1 }), had = v.hadBall;
  v.hadBall = hasBall;
  if (p.role === 'GK') return;
  const free = p.action === 'none' && !(p.kickT > 0), mt = v.constructor.match;
  const M = free && !hasBall && !(mt && mt.owner) ? bodyMeet(p, ball) : null;
  if (M) {
    const w = smooth(0.3, 0.05, M.t);
    if (C.w < 0.05) C.leg = Math.cos(p.facing) * (ball.z - p.z) - Math.sin(p.facing) * (ball.x - p.x) >= 0 ? 1 : 0;
    C.chest = M.y > 0.98; C.y = M.y; C.w = Math.max(w, C.w - 8 * dt); C.e = 9;
  } else if (hasBall && !had && free && C.w > 0.3) C.e = 0; // encostou
  else if (!(C.e < C_BACK)) C.w = Math.max(0, C.w - 8 * dt);
  if (C.e < C_BACK) { C.e += dt; C.w = Math.min(C.w, 1 - smooth(0.14, C_BACK, C.e)); if (!free) C.e = 9; }
  const w = C.w;
  if (!(w > 0.01)) return;
  // Cede com a bola: fundo a 0,1 s do contato.
  const give = C.e < C_BACK ? Math.sin(Math.PI * clamp(C.e / 0.24, 0, 1)) : 0, down = C.e < C_BACK ? smooth(0.02, 0.2, C.e) : 0;
  if (C.chest) {
    // Peito aberto, costas arqueadas, cotovelos para fora; no contato o tronco
    // recua e os joelhos dobram, e o queixo desce atrás da bola.
    t.lean = lerp(t.lean, 0.2 + 0.16 * give - 0.22 * down, w); t.twist *= 1 - w; t.drop += (0.03 + 0.08 * give) * w;
    t.nod = lerp(t.nod, -0.28 - 0.35 * down, w);
    t.shL = lerp(t.shL, 0.1, w); t.shR = lerp(t.shR, 0.2, w); t.elL = lerp(t.elL, 0.9, w); t.elR = lerp(t.elR, 1.05, w);
    t.abd = lerp(t.abd, 0.95 - 0.2 * down, w); t.abA *= 1 - w;
  } else {
    // Coxa: sobe até a altura em que a bola chega e desce com ela.
    const K = C.leg ? 'R' : 'L', S = C.leg ? 'L' : 'R', up = lerp(0.75, 1.35, clamp((C.y - 0.6) / 0.35, 0, 1)) - 0.5 * down;
    t['th' + K] = lerp(t['th' + K], up, w); t['kn' + K] = lerp(t['kn' + K], -1.35 + 0.35 * down, w);
    t.lean = lerp(t.lean, 0.06, w); t.nod = lerp(t.nod, -0.5, w); t.drop += 0.03 * give * w;
    t.abd = lerp(t.abd, 0.6, w); t['sh' + S] = lerp(t['sh' + S], 0.65, w); t['sh' + K] = lerp(t['sh' + K], -0.3, w);
  }
}

// Golpe de cabeça conforme o que saiu dele (p.headKind, escrito no contato):
// para o gol a testa desce; afastando, o pescoço estala com o tronco; desviando
// (de leve, para trás), a cabeça sobe; passe, golpe curto e amortecido.
const HEAD_HIT = { goal: [-0.7, -0.6], clear: [-0.55, -0.75], flick: [0.35, -0.2], pass: [-0.3, -0.35], '': [-0.6, -0.55] };

// Pés do salto: saem do ponto do gramado em que estavam (o que já vinha no ar vai
// direto para cima) e pousam num ponto só, um adiante do outro, por onde o corpo
// passa. Presos ao corpo, escorregavam com ele na saída e na chegada.
function jumpFeet(v, t, k, dur) {
  const p = v.p, J = v.jf || (v.jf = { n: -1, a: [{}, {}], b: null });
  if (J.n !== v.actStart) {
    J.n = v.actStart; J.b = null;
    for (let i = 0; i < 2; i++) { const A = v.ankW ? v.ankW[i] : null; J.a[i] = { x: A ? A.x : 0, z: A ? A.z : 0, low: !!A && A.y < 0.12 }; }
  }
  if (k > 0.8 && !J.b) {
    const s = (0.93 - k) * dur, c = Math.cos(p.facing), n = Math.sin(p.facing), lead = p.id & 1 ? 0 : 1;
    J.b = [0, 1].map((i) => {
      const f = i === lead ? 0.14 : -0.1, o = i ? 0.1 : -0.1;
      return { x: v.root.position.x + p.vx * s + f * c - o * n, z: v.root.position.z + p.vz * s + f * n + o * c };
    });
  }
  for (let i = 0; i < 2; i++) {
    const F = v.footAt[i], A = J.b ? J.b[i] : J.a[i];
    F.x = A.x; F.z = A.z; F.y = FOOT; F.w = J.b ? smooth(0.84, 0.92, k) : A.low ? 1 - smooth(0.07, 0.17, k) : 0;
    t[i ? 'anR' : 'anL'] *= 1 - F.w;
  }
}

// Cabeceio: agacha, salta com os braços subindo, arqueia e golpeia com a testa.
// Na saída e na chegada ao chão as pernas dobram para os pés ficarem no gramado
// (o quadril começa e termina abaixo da altura de pé).
export function headerPose(v, t) {
  const p = v.p;
  const dur = v.actT0 > 0.1 ? v.actT0 : PLAYER.headerTime || 0.45;
  const k = clamp(1 - Math.max(0, p.actionT) / dur, 0, 1);
  const jump = dur > 0.4; // cabeceio sem salto (bola baixa): só o golpe, com as pernas da corrida
  const j = (PLAYER.jumpHeight || 0.6) * Math.sin(Math.PI * k);
  const crouch = 0.08 * (1 - smooth(0, 0.18, k)) + 0.06 * smooth(0.85, 1, k);
  if (jump) t.fly = v.locoH - crouch + j;
  const air = jump ? Math.sin(Math.PI * k) : 0;
  // Pernas: no chão (agachado) → recolhidas no ar → de novo no chão.
  const onAir = smooth(0.12, 0.3, k) * (1 - smooth(0.78, 0.95, k));
  if (jump) jumpFeet(v, t, k, dur);
  // No ar: calcanhares para trás com as costas em arco; no golpe as pernas vêm à
  // frente, ao contrário do tronco. Uma um pouco adiante da outra.
  const s = smooth(0.45, 0.7, k), near = p.id & 1 ? 0.16 : -0.16;
  if (jump) {
    // Joelho que deixa o tornozelo no chão logo abaixo do quadril (lei dos cossenos, coxa = canela = 0,44).
    const dl = Math.max(0.3, t.fly - 0.05), kb = -Math.acos(clamp((dl * dl - 0.3872) / 0.3872, -1, 1));
    // (O pé que já estava no ar sobe direto, sem descer ao gramado antes.)
    const J = v.jf.a, solto = k < 0.5 ? smooth(0, 0.14, k) : 0, aL = J[0].low ? onAir : Math.max(onAir, solto), aR = J[1].low ? onAir : Math.max(onAir, solto);
    t.thL = lerp(-kb / 2, lerp(-0.22, 0.34, s) + near, aL); t.knL = lerp(kb, lerp(-1.2, -0.45, s) - near, aL);
    t.thR = lerp(-kb / 2, lerp(-0.22, 0.34, s) - near, aR); t.knR = lerp(kb, lerp(-1.2, -0.45, s) + near, aR);
    t.amL = t.amR = onAir * 0.6;
  }
  const hit = HEAD_HIT[p.headKind] || HEAD_HIT[''];
  // Braços: atrás no agachar, sobem com o salto (impulso) até a altura do peito,
  // cotovelos bem abertos, e descem com força no golpe, ajudando o tronco a chicotear.
  const up = smooth(0.1, 0.36, k) * (jump ? 1 : 0.6), pull = s * (1 - smooth(0.82, 1, k)), sh = lerp(-0.6, 0.45, up) - 0.75 * pull;
  t.shL = sh + near; t.shR = sh - near; t.elL = t.elR = lerp(0.7, 1.75, up) - 0.3 * pull;
  t.abd = lerp(0.25, 1.15, up) - 0.35 * pull; t.abA = 0; t.twL = t.twR = -0.75 * up * (1 - pull);
  // Arco: as costas arqueiam na subida (tronco para trás, pernas dobradas atrás)
  // e o golpe sai do tronco inteiro; o pescoço trava no contato.
  t.lean = 0.32 * smooth(0.1, 0.45, k) * (jump ? 1 : 0.5) + hit[1] * s;
  t.nod = 0.35 + (hit[0] - 0.35) * s; t.drop = jump ? 0 : crouch; if (jump) t.shift = 0;
  // Disputa no alto: ombro contra ombro, o braço daquele lado abre (cotovelo
  // alto, sem acertar o rosto do outro) e o corpo inclina para ele.
  const o = duelOpp(p);
  if (o && jump) {
    const dx = o.x - p.x, dz = o.z - p.z, sd = Math.cos(p.facing) * dz - Math.sin(p.facing) * dx > 0 ? 1 : -1;
    t.roll += sd * 0.16 * air; t.sway += sd * 0.08 * air;
    const K = sd > 0 ? 'R' : 'L';
    t['sh' + K] = lerp(t['sh' + K], 1.15, air); t['el' + K] = lerp(t['el' + K], 1.7, air);
    t.abA += (sd > 0 ? -0.35 : 0.35) * air;
  }
}

// Adversário saltando junto, colado (disputa de cabeça).
function duelOpp(p) {
  for (const q of REG.values()) {
    if (q.team !== p.team && q.action === 'header' && Math.hypot(q.x - p.x, q.z - p.z) < 1.4) return q;
  }
  return null;
}

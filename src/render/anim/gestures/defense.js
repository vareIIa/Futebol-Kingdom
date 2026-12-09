// Defesa: bote (cutucada ou bloqueio), carrinho, o tropeço de quem levou o
// desarme, levantar do chão, cercar, disputa de ombro e proteção de bola.
//
// Estado novo da simulação (pode ainda não existir: ausente = falso/neutro):
// p.tackleKind ('poke' | 'block'), p.tackleWon, p.duel/p.duelSide, p.jockey, p.shield.
import { clamp } from '../../../sim/util.js';
import { lerp, smooth } from '../rig.js';
import { applyGesture } from '../timeline.js';
import { REG } from './celebrate.js';

// Botes, escritos para a perna direita; contato em t = 0 (0,12 s depois do início).
const TACKLES = {
  // Cutucada: rápida, a perna estica e a ponta do pé tira a bola; o corpo fica
  // mais alto e o quadril gira para alcançar mais longe.
  poke: { at: 0.12, lag: { legs: 0, hips: -0.02, torso: 0.02, arms: 0.05, head: -0.03 },
    set: {
      thR: [[-0.12, 0.15], [-0.02, 1.0], [0.04, 1.05], [0.12, 0.7]],
      knR: [[-0.12, -0.7], [-0.03, -0.25], [0.02, -0.08], [0.12, -0.3]],
      anR: [[-0.12, -0.2], [0, -0.35], [0.12, -0.1]], amR: [[-0.12, 0], [0.12, 0]],
      thL: [[-0.12, 0], [0, -0.35], [0.12, -0.2]],
      knL: [[-0.12, -0.45], [0, -0.8], [0.12, -0.6]],
      shL: [[-0.12, 0.2], [0, 0.7], [0.12, 0.4]], shR: [[-0.12, 0], [0, -0.55], [0.12, -0.3]],
      abd: [[-0.12, 0.3], [0, 0.5], [0.12, 0.4]],
      elL: [[-0.12, 0.6], [0.12, 0.7]], elR: [[-0.12, 0.6], [0.12, 0.8]],
      nod: [[-0.12, -0.35], [0, -0.5], [0.12, -0.4]],
    },
    add: {
      lean: [[-0.12, 0], [0, 0.1], [0.12, 0.04]],
      drop: [[-0.12, 0], [0, 0.06], [0.12, 0.05]],
      yawP: [[-0.12, 0], [0, 0.25], [0.12, 0.12]],
      twist: [[-0.12, 0], [0, -0.18], [0.12, -0.08]],
    } },
  // Bloqueio: o jogador se planta, abaixa e põe a parte de dentro do pé na
  // frente da bola; ombros de frente, os dois braços abertos para segurar o choque.
  block: { at: 0.12, lag: { legs: 0, hips: 0, torso: 0.03, arms: 0.05, head: -0.02 },
    set: {
      thR: [[-0.12, 0.1], [-0.02, 0.62], [0.12, 0.55]],
      knR: [[-0.12, -0.6], [0, -0.4], [0.12, -0.45]],
      hyR: [[-0.12, 0.06], [-0.02, 0.85], [0.12, 0.75]],
      anR: [[-0.12, 0], [0, 0.12], [0.12, 0.1]], amR: [[-0.12, 0], [0.12, 0]],
      thL: [[-0.12, 0], [0, -0.12], [0.12, -0.1]],
      knL: [[-0.12, -0.5], [0, -1.0], [0.12, -0.9]],
      shL: [[-0.12, 0.1], [0, 0.35], [0.12, 0.3]], shR: [[-0.12, 0.1], [0, 0.3], [0.12, 0.25]],
      abd: [[-0.12, 0.3], [0, 0.75], [0.12, 0.65]],
      elL: [[-0.12, 0.6], [0.12, 0.55]], elR: [[-0.12, 0.6], [0.12, 0.55]],
      nod: [[-0.12, -0.4], [0, -0.55], [0.12, -0.45]],
    },
    add: {
      drop: [[-0.12, 0], [0, 0.12], [0.12, 0.1]],
      lean: [[-0.12, 0], [0, -0.16], [0.12, -0.1]],
      yawP: [[-0.12, 0], [0, 0.12], [0.12, 0.08]],
    } },
};

// Levantar do carrinho (0,55 s, em segundos desde o começo da recuperação):
// deitado → senta apoiando a mão → agacha com uma perna por baixo → em pé.
const GETUP_SLIDE = { lag: { legs: 0, hips: 0, torso: 0.03, arms: 0.02, head: 0.03 }, fade: [0.001, 0.12],
  set: {
    lean: [[0, 1.15], [0.12, 0.6], [0.26, -0.15], [0.4, -0.3], [0.55, -0.05]],
    drop: [[0, 0.62], [0.12, 0.5], [0.26, 0.34], [0.4, 0.14], [0.55, 0]],
    thL: [[0, 0.7], [0.15, 1.1], [0.28, 1.2], [0.42, 0.5], [0.55, 0.05]],
    knL: [[0, -1.55], [0.15, -2.0], [0.28, -2.1], [0.42, -1.0], [0.55, -0.25]],
    thR: [[0, 1.0], [0.15, 0.9], [0.28, 0.2], [0.42, 0.1], [0.55, 0]],
    knR: [[0, -0.05], [0.15, -0.6], [0.28, -1.5], [0.42, -0.7], [0.55, -0.2]],
    shL: [[0, -0.9], [0.12, -1.1], [0.26, -0.5], [0.4, 0.3], [0.55, 0.1]],
    shR: [[0, -0.5], [0.15, 0.1], [0.3, 0.5], [0.55, 0.1]],
    elL: [[0, 0.5], [0.2, 0.2], [0.55, 0.5]], elR: [[0, 0.5], [0.55, 0.5]],
    abd: [[0, 0.5], [0.3, 0.45], [0.55, 0.2]],
    nod: [[0, -0.5], [0.2, -0.2], [0.55, 0]],
    twist: [[0, 0.2], [0.2, 0.1], [0.55, 0]],
  } };

// Bote em curso: escolhe a forma e a perna (a do lado da bola) no começo. O
// contato da linha do tempo acompanha a distância até a bola (a simulação
// resolve o bote assim que a bola entra no alcance, às vezes no primeiro tick).
function tacklePose(v, t, hasBall, ball) {
  const p = v.p;
  if (!v.tk || v.tk.id !== v.actStart) {
    const side = Math.cos(p.facing) * (ball.z - p.z) - Math.sin(p.facing) * (ball.x - p.x);
    v.tk = { id: v.actStart, kind: p.tackleKind === 'block' ? 'block' : 'poke', dir: side < -0.05 ? -1 : 1, tr: -0.12 };
  }
  // A simulação pode mudar a forma logo depois do começo (campo escrito no mesmo tick).
  if (p.tackleKind === 'block' || p.tackleKind === 'poke') v.tk.kind = p.tackleKind;
  const G = TACKLES[v.tk.kind];
  const d = Math.hypot(ball.x - p.x, ball.z - p.z);
  v.tk.tr = Math.max(v.tk.tr, clamp(-(d - 0.95) / 9.5, -0.12, 0));
  applyGesture(t, G, v.tk.tr, v.tk.dir, 1, v.style.lag);
  v.tackleLeg = v.tk.dir > 0 ? 1 : 0;
}

// Fim do bote: o gesto termina a partir do contato (continuação de 0,12 s) e
// passa para a reação: ganhou (recolhe a bola e já levanta) ou perdeu (passa
// direto, o corpo continua indo e se reequilibra).
function tackleRecover(v, t, ka, hasBall) {
  const p = v.p;
  if (v.tk) {
    const el = ka * (v.actT0 || 0.3), G = TACKLES[v.tk.kind];
    const w = 1 - smooth(0.06, 0.2, el);
    if (w > 0) applyGesture(t, G, Math.max(v.tk.tr, 0) + el, v.tk.dir, w, v.style.lag);
  }
  const won = p.tackleWon !== undefined ? !!p.tackleWon : hasBall;
  const b = Math.sin(Math.PI * Math.min(1, ka * 1.3)) * smooth(0.02, 0.15, ka * (v.actT0 || 0.3));
  if (won) {
    t.lean -= 0.12 * b; t.drop = 0.05 * b; t.abd = 0.3 + 0.15 * b; t.nod -= 0.25 * b;
  } else {
    // Perdeu: tronco à frente, um braço vai à frente para equilibrar, passada que trava.
    const s = v.tk ? v.tk.dir : 1;
    t.lean -= 0.3 * b; t.drop = 0.08 * b; t.abd = 0.3 + 0.35 * b;
    t.roll += s * 0.12 * b; t.twist += s * 0.2 * b;
    if (s > 0) { t.shL = lerp(t.shL, 0.9, b); t.shR = lerp(t.shR, -0.4, b); } else { t.shR = lerp(t.shR, 0.9, b); t.shL = lerp(t.shL, -0.4, b); }
    t.nod += 0.15 * b;
  }
}

// ka: 0 → 1 ao longo da ação em curso.
export function defensePose(v, t, ka, hasBall, ball) {
  const p = v.p;
  if (p.action === 'tackle') {
    tacklePose(v, t, hasBall, ball);
  } else if (p.action === 'slide') {
    // Carrinho: o corpo desce de lado ao entrar, desliza deitado e a perna de
    // baixo dobra; os braços apoiam para trás.
    const e = smooth(0, 0.28, ka);
    // (Com o tronco deitado para trás, a perna da frente fica rente ao chão.)
    t.thR = lerp(t.thR, 1.0, e); t.knR = lerp(t.knR, -0.05, e); t.thL = lerp(t.thL, 0.7, e); t.knL = lerp(t.knL, -1.55, e);
    t.lean = 1.15 * e; t.drop = 0.62 * e; t.shL = -0.9 * e; t.shR = -0.5 * e; t.elL = t.elR = 0.5; t.abd = 0.5 * e; t.twist = 0.2 * e;
    t.nod = -0.5 * e;
  } else if (p.action === 'stun') {
    // Levou o desarme: tropeça — o corpo vai para a frente, uma perna cede, os
    // braços se abrem para não cair, e ele se recompõe.
    const b = Math.sin(Math.PI * ka), side = (p.id & 1) ? 1 : -1;
    t.lean = lerp(t.lean, -0.45, b); t.roll += side * 0.18 * b; t.twist += side * 0.25 * b;
    t.shL = 0.9 * b + 0.3 * Math.sin(ka * 9); t.shR = 0.7 * b - 0.3 * Math.sin(ka * 9 + 1); t.abd = 0.25 + 0.55 * b;
    t.elL = t.elR = 0.5; t.drop = 0.12 * b; t.nod = 0.2 * b;
    if (side > 0) t.knR -= 0.5 * b; else t.knL -= 0.5 * b;
  } else if (p.action === 'recover') {
    if (v.actFrom === 'slide') {
      // A linha do tempo é de 0,55 s: esticada ou encolhida para a duração real.
      applyGesture(t, GETUP_SLIDE, 0.55 * ka, 1, 1, v.style.lag);
    } else if (v.actFrom === 'tackle') {
      tackleRecover(v, t, ka, hasBall);
    } else {
      // Outra recuperação (caiu na finta, falta): o corpo se reequilibra e volta.
      const b = Math.sin(Math.PI * Math.min(1, ka * 1.4));
      t.lean -= 0.22 * b; t.drop = 0.06 * b; t.abd = 0.25 + 0.25 * b;
    }
  }
}

// Adversário mais perto (registro dos jogadores desenhados), para o lado da
// proteção de bola. Devolve o lado no referencial do corpo (> 0 = direita) e a frente.
function nearestOpp(p) {
  let best = null, bd = 4;
  for (const q of REG.values()) {
    if (q.team === p.team) continue;
    const d = Math.hypot(q.x - p.x, q.z - p.z);
    if (d < bd) { bd = d; best = q; }
  }
  if (!best) return null;
  const dx = best.x - p.x, dz = best.z - p.z, c = Math.cos(p.facing), s = Math.sin(p.facing);
  return { side: c * dz - s * dx, fwd: c * dx + s * dz };
}

// Posturas contínuas de marcação e disputa: cercar, ombro a ombro, proteger a
// bola. Entram e saem com peso suavizado (o estado da simulação liga e desliga de um tick para o outro).
export function guardPose(v, t, dt, hasBall) {
  const p = v.p, k = (r) => 1 - Math.exp(-r * dt);
  const free = p.action === 'none' && !(p.kickT > 0);
  v.jockW += ((free && p.jockey && !hasBall ? 1 : 0) - v.jockW) * k(8);
  v.duelW += ((free && p.duel ? 1 : 0) - v.duelW) * k(10);
  v.shieldW += ((free && p.shield && hasBall ? 1 : 0) - v.shieldW) * k(8);
  let lock = 0;
  if (v.jockW > 0.01) {
    // Cercar: base baixa (locomoção), tronco à frente sobre a ponta dos pés,
    // braços baixos e abertos, cabeça firme na bola. Um quique curto no ritmo dos passos.
    const w = v.jockW, bob = Math.sin(v.clock * 11) * 0.01;
    t.lean += (-0.14) * w; t.drop += (0.02 + bob) * w;
    t.abd = lerp(t.abd, 0.42, w); t.shL = lerp(t.shL, 0.2, w); t.shR = lerp(t.shR, 0.2, w);
    t.elL = lerp(t.elL, 0.65, w); t.elR = lerp(t.elR, 0.65, w);
    t.nod = lerp(t.nod, -0.1, w); t.twist *= 1 - 0.7 * w;
    lock = Math.max(lock, 0.6 * w);
  }
  if (v.duelW > 0.01) {
    // Ombro a ombro: o corpo deita para o lado do adversário, o braço de dentro
    // fica colado e dobrado (cotovelo baixo), o de fora abre para equilibrar.
    // De tempos em tempos um tranco (choque dos ombros) entra pela inércia.
    const w = v.duelW, s = p.duelSide < 0 ? -1 : 1;
    t.roll += s * 0.16 * w; t.sway += s * 0.08 * w; t.drop += 0.03 * w; t.lean -= 0.06 * w;
    t.twist += s * 0.1 * w;
    const IN = s > 0 ? 'R' : 'L', OUT = s > 0 ? 'L' : 'R';
    t['sh' + IN] = lerp(t['sh' + IN], -0.1, w); t['el' + IN] = lerp(t['el' + IN], 1.3, w);
    t['sh' + OUT] = lerp(t['sh' + OUT], 0.45, w); t['el' + OUT] = lerp(t['el' + OUT], 0.7, w);
    t.abd = lerp(t.abd, 0.35, w);
    v.duelT = (v.duelT || 0) - dt;
    if (v.duelT <= 0 && w > 0.5) {
      v.duelT = 0.28 + v.rand() * 0.35;
      v.inr.hit('roll', -s * (0.8 + v.rand() * 0.8)); // o tranco empurra para longe do adversário
      v.inr.hit('twist', s * 0.6);
    }
    lock = Math.max(lock, 0.8 * w);
  }
  if (v.shieldW > 0.01) {
    // Proteger a bola: corpo entre o adversário e a bola, base larga e baixa,
    // tronco um pouco para trás contra ele, o braço do lado dele aberto para
    // trás segurando a distância, o outro aberto, olhar na bola.
    const w = v.shieldW, o = nearestOpp(p);
    const s = o ? (o.side >= 0 ? 1 : -1) : 1;
    t.lean += 0.06 * w; t.drop += 0.03 * w; t.roll -= s * 0.06 * w;
    const NEAR = s > 0 ? 'R' : 'L', FAR = s > 0 ? 'L' : 'R';
    t['sh' + NEAR] = lerp(t['sh' + NEAR], -0.45, w); t['el' + NEAR] = lerp(t['el' + NEAR], 0.3, w);
    t['sh' + FAR] = lerp(t['sh' + FAR], 0.35, w); t['el' + FAR] = lerp(t['el' + FAR], 0.8, w);
    t.abd = lerp(t.abd, 0.75, w); t.nod = lerp(t.nod, -0.45, w);
    t.twist += s * 0.15 * w; t.head = lerp(t.head, -s * 0.3, w * 0.5);
    lock = Math.max(lock, 0.7 * w);
  }
  return clamp(lock, 0, 1);
}

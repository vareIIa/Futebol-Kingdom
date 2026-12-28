// Defesa: bote (cutucada ou bloqueio), carrinho, o tropeço de quem levou o
// desarme, levantar do chão, cercar, disputa de ombro e proteção de bola.
//
// Estado novo da simulação (pode ainda não existir: ausente = falso/neutro):
// p.tackleKind ('poke' | 'block'), p.tackleWon, p.duel/p.duelSide, p.jockey, p.shield.
import { PLAYER } from '../../../config.js';
import { clamp } from '../../../sim/util.js';
import { lerp, smooth } from '../rig.js';
import { applyGesture } from '../timeline.js';
import { REG } from './outros.js';
import { tropeco } from './react.js';

// Botes, escritos para a perna direita; contato em t = 0 (perna toda esticada).
const TACKLES = {
  // Cutucada: rápida, a perna estica e a ponta do pé tira a bola; o corpo fica
  // mais alto e o quadril gira para alcançar mais longe.
  poke: { lag: { legs: 0, hips: -0.02, torso: 0.02, arms: 0.05, head: -0.03 },
    set: {
      thR: [[-0.12, 0.15], [-0.02, 1.0], [0.04, 1.05], [0.12, 0.7]],
      knR: [[-0.12, -0.7], [-0.03, -0.25], [0.02, -0.08], [0.12, -0.3]],
      anR: [[-0.12, -0.2], [0, -0.35], [0.12, -0.1]], amR: [[-0.12, 0], [0.12, 0]],
      thL: [[-0.12, 0], [0, -0.35], [0.12, -0.2]],
      knL: [[-0.12, -0.45], [0, -0.8], [0.12, -0.6]],
      shL: [[-0.12, 0.2], [0, 0.7], [0.12, 0.4]], shR: [[-0.12, 0], [0, -0.55], [0.12, -0.3]],
      abd: [[-0.12, 0.21], [0, 0.34], [0.12, 0.27]],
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
  block: { lag: { legs: 0, hips: 0, torso: 0.03, arms: 0.05, head: -0.02 },
    set: {
      thR: [[-0.12, 0.1], [-0.02, 0.62], [0.12, 0.55]],
      knR: [[-0.12, -0.6], [0, -0.4], [0.12, -0.45]],
      hyR: [[-0.12, 0.06], [-0.02, 0.85], [0.12, 0.75]],
      anR: [[-0.12, 0], [0, 0.12], [0.12, 0.1]], amR: [[-0.12, 0], [0.12, 0]],
      thL: [[-0.12, 0], [0, -0.12], [0.12, -0.1]],
      knL: [[-0.12, -0.5], [0, -1.0], [0.12, -0.9]],
      shL: [[-0.12, 0.1], [0, 0.35], [0.12, 0.3]], shR: [[-0.12, 0.1], [0, 0.3], [0.12, 0.25]],
      abd: [[-0.12, 0.21], [0, 0.49], [0.12, 0.43]],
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
    abd: [[0, 0.34], [0.3, 0.3], [0.55, 0.15]],
    nod: [[0, -0.5], [0.2, -0.2], [0.55, 0]],
    twist: [[0, 0.2], [0.2, 0.1], [0.55, 0]],
    // Perna de baixo deitada de lado (como no carrinho) e voltando para baixo do corpo.
    hxL: [[0, 0.38], [0.15, 0.36], [0.3, 0.28], [0.45, 0.14], [0.55, 0]],
    hyL: [[0, -0.35], [0.15, -0.3], [0.3, -0.18], [0.45, -0.06], [0.55, 0]],
    hxR: [[0, 0.06], [0.3, 0.03], [0.55, 0]],
  },
  add: { roll: [[0, -0.22], [0.15, -0.16], [0.3, -0.04], [0.55, 0]] } };

const PRESSA = 2.2; // o gesto pode se adiantar para alcançar o contato, até isso vezes o tempo real

// Bote em curso: escolhe a forma e a perna (a do lado da bola) no começo. A linha
// do tempo segue o pé da simulação (lunge.js): prepara, estica até o alcance todo e
// segura esticado até tocar ou acabar. Com a bola perto o contato vem antes, e o
// gesto se apressa sem saltar.
function tacklePose(v, t, ka, ball) {
  const p = v.p;
  if (!v.tk || v.tk.id !== v.actStart) {
    const side = Math.cos(p.facing) * (ball.z - p.z) - Math.sin(p.facing) * (ball.x - p.x);
    v.tk = { id: v.actStart, kind: p.tackleKind === 'block' ? 'block' : 'poke', dir: side < -0.05 ? -1 : 1, tr: -0.12, el: 0 };
  }
  // A simulação pode mudar a forma logo depois do começo (campo escrito no mesmo tick).
  if (p.tackleKind === 'block' || p.tackleKind === 'poke') v.tk.kind = p.tackleKind;
  const G = TACKLES[v.tk.kind], block = v.tk.kind === 'block', el = ka * (v.actT0 || 0.3);
  const d = Math.hypot(ball.x - p.x, ball.z - p.z);
  const to = clamp(Math.max(el - (block ? PLAYER.blockWind : PLAYER.pokeFull), -(d - 0.95) / 9.5), -0.12, 0.03);
  v.tk.tr += clamp(to - v.tk.tr, 0, PRESSA * Math.max(0, el - v.tk.el));
  v.tk.el = el;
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
    if (w > 0) applyGesture(t, G, Math.min(v.tk.tr + PRESSA * el, Math.max(v.tk.tr, 0) + el), v.tk.dir, w, v.style.lag);
  }
  const won = p.tackleWon !== undefined ? !!p.tackleWon : hasBall;
  const b = Math.sin(Math.PI * Math.min(1, ka * 1.3)) * smooth(0.02, 0.15, ka * (v.actT0 || 0.3));
  if (won) {
    t.lean -= 0.12 * b; t.drop = 0.05 * b; t.abd = 0.3 + 0.15 * b; t.nod -= 0.25 * b;
  } else {
    // Perdeu: tronco à frente, um braço vai à frente para equilibrar, passada que
    // trava. A cutucada perde leve (só a perna foi, o corpo fica alto e volta
    // rápido); o bloqueio perde pesado (o corpo inteiro foi, baixo, e os pés
    // plantados demoram a soltar). A cabeça vira atrás de quem passou.
    const s = v.tk ? v.tk.dir : 1, heavy = v.tk && v.tk.kind === 'block' ? 1 : 0, g = heavy ? 1.3 : 0.75;
    t.lean -= 0.3 * g * b; t.drop = (0.04 + 0.08 * heavy) * b; t.abd = 0.3 + (0.25 + 0.2 * heavy) * b;
    t.roll += s * 0.12 * g * b; t.twist += s * 0.2 * g * b;
    if (s > 0) { t.shL = lerp(t.shL, 0.9, b); t.shR = lerp(t.shR, -0.4, b); } else { t.shR = lerp(t.shR, 0.9, b); t.shL = lerp(t.shL, -0.4, b); }
    t.nod += 0.15 * b;
    t.head += s * 0.35 * smooth(0.15, 0.5, ka) * (1 - smooth(0.8, 1, ka));
    if (heavy) v.lockW = Math.max(v.lockW || 0, 0.8 * b);
  }
}

// ka: 0 → 1 ao longo da ação em curso.
export function defensePose(v, t, ka, hasBall, ball) {
  const p = v.p;
  if (p.mood === 'caiu') return; // no chão pela falta: react.js (fallPose)
  if (p.action === 'tackle') {
    tacklePose(v, t, ka, ball);
  } else if (p.action === 'slide') {
    // Carrinho: o corpo desce de lado ao entrar, desliza deitado e a perna de
    // baixo dobra; os braços apoiam para trás.
    const e = smooth(0, 0.28, ka);
    // (Com o tronco deitado para trás, a perna da frente fica rente ao chão.)
    t.thR = lerp(t.thR, 1.0, e); t.knR = lerp(t.knR, -0.05, e); t.thL = lerp(t.thL, 0.7, e); t.knL = lerp(t.knL, -1.55, e);
    t.lean = 1.15 * e; t.drop = 0.62 * e; t.shL = -0.9 * e; t.shR = -0.5 * e; t.elL = t.elR = 0.5; t.abd = 0.5 * e; t.twist = 0.2 * e;
    t.nod = -0.5 * e;
    // A perna de baixo deita de lado (joelho para fora, coxa aberta) e o corpo
    // apoia sobre ela: sem isso a canela dobrada passava por dentro da outra
    // perna e os calções se cruzavam na vista de 3/4.
    // (Giro da coxa para dentro: com o joelho dobrado é o que leva a canela para fora.)
    t.hxL = lerp(t.hxL, 0.38, e); t.hyL = lerp(t.hyL, -0.35, e); t.hxR = lerp(t.hxR, 0.06, e);
    t.roll -= 0.22 * e;
  } else if (p.action === 'stun' && (v.actT0 || 0) >= 0.6) {
    // Levou o carrinho: tropeça, vai ao chão num joelho e numa mão, e levanta
    // empurrando o chão (a perna da frente sustenta, o tronco sobe por último).
    const side = (p.id & 1) ? 1 : -1, K = side > 0 ? 'R' : 'L', O = side > 0 ? 'L' : 'R';
    const d = smooth(0.05, 0.34, ka) * (1 - smooth(0.62, 0.97, ka));
    const tr = Math.sin(Math.PI * clamp(ka / 0.36, 0, 1));
    const up = smooth(0.55, 0.85, ka) * (1 - smooth(0.85, 1, ka));
    t.lean = lerp(t.lean, -0.5, Math.max(0.7 * tr, d)) - 0.15 * up;
    t.drop += 0.34 * d + 0.06 * tr;
    t['th' + K] = lerp(t['th' + K], -0.1, d); t['kn' + K] = lerp(t['kn' + K], -1.9, d);
    t['th' + O] = lerp(t['th' + O], 1.05, d); t['kn' + O] = lerp(t['kn' + O], -1.45, d);
    // Pé do joelho no chão estendido na linha da canela (peito do pé no gramado).
    t['am' + K] = lerp(t['am' + K], 1, d);
    // Mão do lado do joelho no chão; o outro braço abre.
    t['sh' + K] = lerp(t['sh' + K], 0.95, Math.max(tr, d)); t['el' + K] = lerp(t['el' + K], 0.15, d);
    t['sh' + O] = lerp(t['sh' + O], 0.45, tr); t.abd += 0.3 * tr + 0.15 * d;
    t.roll += side * (0.14 * tr + 0.08 * d); t.twist += side * 0.15 * d;
    t.nod = lerp(t.nod, 0.25, d);
    v.lockW = Math.max(v.lockW || 0, d);
    // Pés no chão enquanto está caído: os apoios da locomoção ficam onde o corpo
    // parou (sem isso ela dava passos de reequilíbrio com o joelho no chão).
    const S = v.stunPin && v.stunPin.id === v.actStart ? v.stunPin : (v.stunPin = { id: v.actStart, P: null });
    if (!S.P && d > 0.2 && v.standing && v.plant) S.P = v.plant.map((q) => ({ x: q.x, z: q.z }));
    if (S.P) for (let i = 0; i < 2; i++) { v.plant[i].x = S.P[i].x; v.plant[i].z = S.P[i].z; }
  } else if (p.action === 'stun') {
    tropeco(v, t, ka);
  } else if (p.action === 'recover') {
    if (v.actFrom === 'slide') {
      // A linha do tempo é de 0,55 s: esticada ou encolhida para a duração real.
      applyGesture(t, GETUP_SLIDE, 0.55 * ka, 1, 1, v.style.lag);
    } else if (v.actFrom === 'tackle') {
      tackleRecover(v, t, ka, hasBall);
    } else if (p.foolT > 0 || (v.fool && v.fool.id === v.actStart)) {
      foolPose(v, t, ka);
    } else {
      // Outra recuperação (falta): o corpo se reequilibra e volta.
      const b = Math.sin(Math.PI * Math.min(1, ka * 1.4));
      t.lean -= 0.22 * b; t.drop = 0.06 * b; t.abd = 0.25 + 0.25 * b;
    }
  }
}

// Caiu na finta (recover com p.foolT; a simulação o leva com p.foolVX/VZ): o
// peso vai para o lado errado, o pé de fora finca para frear, o tronco passa do
// pé (a inércia), o braço do outro lado abre para equilibrar e a cabeça já volta
// para a bola; depois o corpo se recompõe e empurra de volta. Sem velocidade
// (finta de altura) ele trava no lugar, sobe na ponta dos pés e olha para cima.
function foolPose(v, t, ka) {
  const p = v.p;
  if (!v.fool || v.fool.id !== v.actStart) {
    // Rumo do deslize no referencial do corpo no instante em que caiu.
    const c = Math.cos(p.facing), s = Math.sin(p.facing), vx = p.foolVX || 0, vz = p.foolVZ || 0;
    const sp = Math.hypot(vx, vz);
    v.fool = { id: v.actStart, sp, f: sp > 0.2 ? (c * vx + s * vz) / sp : 0, s: sp > 0.2 ? (c * vz - s * vx) / sp : 0 };
  }
  const F = v.fool, k = clamp(F.sp / 2.6, 0.45, 1.1);
  // a: peso comprometido (entra rápido, solta na segunda metade); o: o tronco
  // que passa do pé, atrasado em relação ao quadril; r: o empurrão de volta.
  const a = smooth(0, 0.22, ka) * (1 - smooth(0.5, 1, ka));
  const o = Math.sin(Math.PI * clamp((ka - 0.08) / 0.62, 0, 1));
  const r = Math.sin(Math.PI * clamp((ka - 0.55) / 0.45, 0, 1));
  if (F.sp > 0.2) {
    const sg = F.s >= 0 ? 1 : -1, lat = Math.abs(F.s);
    // Quadril e tronco para o lado (e para a frente ou para trás) do deslize.
    t.shift += sg * 0.1 * a * k * lat - sg * 0.03 * r * lat;
    t.roll += sg * (0.08 * a + 0.14 * o) * k * lat;
    t.sway += sg * 0.12 * o * k * lat;
    t.lean -= F.f * (0.1 * a + 0.16 * o) * k;
    t.twist += sg * 0.16 * a * lat;
    t.drop += (0.07 * a + 0.03 * o) * k;
    // Pé de fora finca: a perna abre e o joelho cede freando; a de dentro estica.
    const OUT = sg > 0 ? 'R' : 'L', IN = sg > 0 ? 'L' : 'R';
    t['hx' + OUT] += 0.14 * a * lat; t['kn' + OUT] -= 0.3 * a * k;
    t['kn' + IN] = lerp(t['kn' + IN], -0.1, 0.5 * a * lat);
    // Braço do lado contrário abre alto; o do lado do deslize desce colado.
    t.abA += sg * 0.55 * o * lat; t.abd += 0.22 * o;
    const AO = sg > 0 ? 'L' : 'R';
    t['sh' + AO] = lerp(t['sh' + AO], 0.5, 0.6 * o); t['el' + AO] = lerp(t['el' + AO], 0.35, 0.6 * o);
    // A cabeça volta para a bola antes do corpo.
    t.head -= sg * 0.4 * smooth(0.15, 0.5, ka) * (1 - smooth(0.8, 1, ka)) * lat;
    t.nod -= 0.15 * o;
    // Empurrão de volta: tronco à frente na arrancada.
    t.lean -= 0.12 * r;
  } else {
    // Finta de altura (ou freio total): trava, sobe na ponta dos pés, olha para cima.
    t.drop -= 0.04 * o; t.lean += 0.08 * o; t.nod += 0.35 * o;
    t.abd += 0.3 * o; t.shL = lerp(t.shL, 0.6, 0.6 * o); t.shR = lerp(t.shR, 0.6, 0.6 * o);
    t.anL += 0.25 * o; t.anR += 0.25 * o;
    t.lean -= 0.1 * r;
  }
  // (Sem travar os pés: a simulação leva o corpo ~0,9 m de lado em 0,35 s e a
  // passada lateral da locomoção acompanha; travados, o pé de fora arrastava mais.)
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
  return { side: c * dz - s * dx, fwd: c * dx + s * dz, d: bd };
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
    // antebraços à frente e um pouco abertos, soltos, cabeça firme na bola. Um quique curto no ritmo dos passos.
    const w = v.jockW, bob = Math.sin(v.clock * 11) * 0.01, solta = 0.08 * Math.sin(v.clock * 5.5);
    t.lean += (-0.14) * w; t.drop += (0.02 + bob) * w;
    t.abd = lerp(t.abd, 0.25, w); t.shL = lerp(t.shL, 0.06 + solta + 0.35 * t.shL, w); t.shR = lerp(t.shR, 0.06 - solta + 0.35 * t.shR, w);
    t.elL = lerp(t.elL, 0.98 + solta, w); t.elR = lerp(t.elR, 0.98 - solta, w);
    t.nod = lerp(t.nod, -0.1, w); t.twist *= 1 - 0.7 * w;
    lock = Math.max(lock, 0.6 * w);
  }
  if (v.duelW > 0.01) {
    // Ombro a ombro: o corpo deita para o lado do adversário, o braço de dentro
    // fica colado e dobrado (cotovelo baixo), o de fora abre para equilibrar.
    // De tempos em tempos um tranco (choque dos ombros) entra pela inércia.
    // (O adversário passou para o outro lado: os braços trocam de papel aos poucos.)
    const w = v.duelW, sd = p.duelSide < 0 ? -1 : 1, s = v.duelS = w < 0.05 || v.duelS === undefined ? sd : v.duelS + (sd - v.duelS) * k(9);
    t.roll += s * 0.16 * w; t.sway += s * 0.08 * w; t.drop += 0.03 * w; t.lean -= 0.06 * w;
    t.twist += s * 0.1 * w;
    const nR = (1 + s) / 2; // 1: o de dentro é o direito
    t.shR = lerp(t.shR, lerp(0.25, -0.1, nR), w); t.elR = lerp(t.elR, lerp(1.0, 1.3, nR), w);
    t.shL = lerp(t.shL, lerp(-0.1, 0.25, nR), w); t.elL = lerp(t.elL, lerp(1.3, 1.0, nR), w);
    t.abd = lerp(t.abd, 0.2, w); t.abA = lerp(t.abA, s * 0.1, w); // (o de fora abre mais)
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
    // costas nele, o braço do lado dele aberto para trás segurando a distância,
    // o outro junto do corpo, olhar na bola.
    const w = v.shieldW, o = nearestOpp(p);
    // Lado do adversário com folga (ele bem atrás, no meio, trocava de lado a
    // cada quadro e os braços pulavam de um para o outro), e a troca é suavizada.
    if (o && (Math.abs(o.side) > 0.25 || !v.shSide || w < 0.05)) v.shSide = o.side >= 0 ? 1 : -1;
    const sd = v.shSide || 1;
    v.shS = w < 0.05 || v.shS === undefined ? sd : v.shS + (sd - v.shS) * k(6);
    const s = v.shS, nR = (1 + s) / 2;
    t.lean += 0.015 * w; t.drop += 0.03 * w; t.roll -= s * 0.06 * w;
    // (Só o braço do lado dele abre, e tanto mais quanto mais perto ele está; o outro equilibra, baixo. Os dois
    // cedem um pouco o tempo todo: parados no ar pareciam de boneco.)
    const perto = o ? smooth(3, 1.1, o.d) : 0; v.shP = v.shP === undefined || w < 0.05 ? perto : v.shP + (perto - v.shP) * k(5);
    const cede = 0.05 * Math.sin(v.clock * 3.1 + p.id), dele = 0.36 + 0.26 * v.shP + cede, livre = 0.2 - cede, tras = -0.2 - 0.2 * v.shP;
    t.shR = lerp(t.shR, lerp(0.22 + cede, tras, nR), w); t.elR = lerp(t.elR, lerp(1.0 - cede, 0.5, nR), w);
    t.shL = lerp(t.shL, lerp(tras, 0.22 + cede, nR), w); t.elL = lerp(t.elL, lerp(0.5, 1.0 - cede, nR), w);
    t.abd = lerp(t.abd, 0.5 * (dele + livre), w); t.abA = lerp(t.abA, 0.5 * (dele - livre) * -s, w); t.nod = lerp(t.nod, -0.45, w);
    t.twist += s * 0.15 * w; t.head = lerp(t.head, -s * 0.3, w * 0.5);
    lock = Math.max(lock, 0.7 * w);
  }
  return clamp(lock, 0, 1);
}

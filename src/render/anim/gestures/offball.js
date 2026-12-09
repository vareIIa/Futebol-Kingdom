// Sem a bola: pedir a bola (braço levantado ou apontando o espaço) e as
// variações de espera (olhar em volta, mãos nos joelhos, sacudir a perna,
// quicar, bater palmas, ajeitar o meião).
//
// As esperas aparecem quando o jogador está calmo (parado ou andando devagar,
// longe do lance, ou com o jogo parado): antes só entravam com ele totalmente
// parado, o que quase nunca acontece durante a partida.
import { lerp } from '../rig.js';
import { applyGesture, gestureSpan } from '../timeline.js';

const LAG = { legs: 0, hips: 0, torso: 0.05, arms: 0.1, head: -0.05 };
const wave = (n, a, t0, t1, base = 0) => {
  // Oscilação descrita por pontos (a linha do tempo só aceita pontos).
  const k = [];
  for (let i = 0; i <= n; i++) k.push([t0 + (t1 - t0) * i / n, base + (i % 2 ? a : -a) * (i === 0 || i === n ? 0 : 1)]);
  return k;
};

export const IDLES = {
  // Olha em volta: um lado, o outro, volta.
  look: { lag: LAG, fade: [0.3, 0.4],
    add: {
      head: [[0, 0], [0.5, 0.9], [1.1, 0.8], [1.6, -0.7], [2.2, -0.6], [2.7, 0]],
      twist: [[0, 0], [0.6, -0.2], [1.1, -0.15], [1.7, 0.18], [2.2, 0.12], [2.7, 0]],
      nod: [[0, 0], [0.6, 0.1], [2.2, 0.05], [2.7, 0]],
    } },
  // Cansado: mãos nos joelhos, respirando fundo, cabeça levantada olhando o jogo.
  knees: { lag: LAG, fade: [0.4, 0.45],
    set: {
      shL: [[0, 0.6], [2.6, 0.6]], shR: [[0, 0.6], [2.6, 0.6]],
      elL: [[0, 0.25], [2.6, 0.25]], elR: [[0, 0.25], [2.6, 0.25]],
      abd: [[0, 0.1], [2.6, 0.1]],
    },
    add: {
      lean: [[0, 0], [0.5, -0.6], [1.2, -0.55], [1.9, -0.6], [2.6, 0]],
      drop: [[0, 0], [0.5, 0.06], [2.1, 0.06], [2.6, 0]],
      nod: [[0, 0], [0.5, 0.45], [1.2, 0.38], [1.9, 0.45], [2.6, 0]],
    } },
  // Sacode a perna esquerda (solta, no ar) e depois os braços.
  shake: { lag: LAG, fade: [0.2, 0.3], lockSkip: 0,
    add: {
      thL: [[0, 0], [0.25, 0.3], ...wave(6, 0.12, 0.3, 1.0, 0.3).slice(1), [1.25, 0]],
      knL: [[0, 0], [0.25, -0.6], ...wave(6, 0.25, 0.3, 1.0, -0.6).slice(1), [1.25, 0]],
      shL: [[0, 0], ...wave(6, 0.15, 1.2, 1.9).slice(1)], shR: [[0, 0], ...wave(6, 0.15, 1.25, 1.95).slice(1)],
      shift: [[0, 0], [0.2, 0.04], [1.1, 0.04], [1.3, 0]],
    } },
  // Quica na ponta dos pés, braços soltos balançando.
  bounce: { lag: LAG, fade: [0.25, 0.3],
    add: {
      drop: wave(8, 0.018, 0, 1.6),
      shL: wave(8, 0.12, 0, 1.6), shR: wave(8, -0.12, 0, 1.6),
      abd: [[0, 0], [0.3, 0.12], [1.4, 0.12], [1.6, 0]],
    } },
  // Bate palmas (incentivo ao time).
  clap: { lag: LAG, fade: [0.25, 0.3],
    set: {
      shL: [[0, 0.95], [1.4, 0.95]], shR: [[0, 0.95], [1.4, 0.95]],
      elL: [[0, 1.0], [1.4, 1.0]], elR: [[0, 1.0], [1.4, 1.0]],
      abd: [[0, 0.3], ...wave(8, 0.22, 0.15, 1.3, 0.05).slice(1), [1.4, 0.3]],
    },
    add: { nod: [[0, 0], [0.3, 0.1], [1.4, 0]] } },
  // Ajeita o meião: curva o tronco, a mão vai até a canela.
  sock: { lag: LAG, fade: [0.35, 0.4],
    add: { lean: [[0, 0], [0.5, -0.65], [1.5, -0.62], [2.0, 0]], nod: [[0, 0], [0.5, -0.35], [1.5, -0.3], [2.0, 0]],
      drop: [[0, 0], [0.5, 0.05], [1.5, 0.05], [2.0, 0]] },
    set: { shR: [[0, 0.1], [0.5, 1.0], [1.5, 0.95], [2.0, 0.1]], elR: [[0, 0.4], [0.5, 0.2], [1.5, 0.3], [2.0, 0.4]] } },
};
const FIELD = ['look', 'knees', 'shake', 'bounce', 'clap', 'sock'];
const KEEPER = ['look', 'bounce', 'clap'];

export function offBallPose(v, t, dt, hasBall, ball, stopped) {
  const p = v.p, k = (r) => 1 - Math.exp(-r * dt);
  const free = p.action === 'none' && !(p.kickT > 0) && !hasBall;

  // ---- pedir a bola ----
  // Correndo num desmarque: aponta o espaço à frente; parado ou trotando: braço levantado.
  v.callW += ((free && p.call ? 1 : 0) - v.callW) * k(9);
  if (v.callW > 0.01) {
    const w = v.callW, A = v.style.hand > 0 ? 'R' : 'L';
    const point = p.runT > 0 && v.sp > 4;
    const wv = Math.sin(v.clock * 7) * (point ? 0.04 : 0.12);
    t['sh' + A] = lerp(t['sh' + A], (point ? 1.45 : 2.65) + wv, w);
    t['el' + A] = lerp(t['el' + A], point ? 0.1 : 0.3, w);
    t.abd = lerp(t.abd, t.abd + (point ? 0 : 0.12), w);
    t.nod += 0.1 * w;
  }

  // ---- esperas ----
  const bd = Math.hypot(ball.x - p.x, ball.z - p.z);
  const calm = free && !p.call && !p.jockey && v.sp < (stopped ? 3 : 1.6) && (stopped || bd > 14);
  v.calmT = calm ? (v.calmT || 0) + dt : 0;
  if (!v.idleG && v.calmT > (stopped ? 0.6 : 1.2)) {
    v.idleCd = (v.idleCd || 0) - dt;
    if (v.idleCd <= 0) {
      const list = p.role === 'GK' ? KEEPER : FIELD;
      // Preferência do jogador (semente) com um pouco de acaso.
      const i = v.rand() < 0.45 ? v.style.idleBias % list.length : Math.floor(v.rand() * list.length);
      const name = list[i];
      v.idleG = IDLES[name]; v.idleName = name; v.idleClock = 0; v.idleEnd = gestureSpan(v.idleG)[1];
      v.idleDir = v.rand() < 0.5 ? -1 : 1;
      v.idleCd = 0.8 + v.rand() * 2.2;
    }
  }
  v.idleW += ((calm && v.idleG ? 1 : 0) - v.idleW) * k(calm ? 4 : 10);
  if (v.idleG) {
    v.idleClock += dt;
    if (v.idleClock > v.idleEnd || v.idleW < 0.01 && !calm) { v.idleG = null; v.idleName = ''; return 0; }
    applyGesture(t, v.idleG, v.idleClock, v.idleDir, v.idleW, v.style.lag);
    return v.idleG === IDLES.shake ? 0 : v.idleW; // pés travados (a perna sacudida fica livre)
  }
  return 0;
}

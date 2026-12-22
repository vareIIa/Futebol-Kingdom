// Gol. A simulação (src/sim/celebration.js) move todo mundo e diz o papel de cada
// um: p.celeb ('scorer' | 'mate' | 'down'), p.celebKind (qual comemoração),
// p.celebPhase ('run' | 'slide' | 'stop'), p.celebT (s desde o gol), p.celebS (s
// desde que parou), p.celebRole e p.celebQ (o companheiro: jeito dele e com quem).
//
// Quem marcou corre com o gesto por cima da passada e, parado, faz a comemoração
// dele, de frente para a câmera. Os companheiros chegam cada um de um jeito: abraço
// de frente, braço por cima do ombro, pulo, mão na cabeça, dedo apontado, palmas; os
// de longe se abraçam em dupla. Quem sofreu usa as reações de react.js.
// Braços para cima sempre um pouco abertos (em V): fechados, a cabeça sumia entre eles.
import { clamp } from '../../../sim/util.js';
import { FOOT, lerp, smooth } from '../rig.js';
import { aim, torsoPt } from './reach.js';
import { clapHands, onChest, onHip, openArms, pointTo, raised } from './hands.js';
import { placeFeet } from './feet.js';
import { LAMENT, bend } from './react.js';

// Quem está desenhado, por id: os jogadores (para gestos que dependem dos outros) e
// os bonecos (para a mão encostar na malha do outro).
export const REG = new Map(), VIEWS = new Map();

const TAU = Math.PI * 2;
const bell = (x) => Math.sin(Math.PI * clamp(x, 0, 1));
const SG = (i) => (i ? 1 : -1);
const face = (v, open, raise, frown, smile, w) => {
  const X = v.exprS; X.open = open * w; X.raise = raise * w; X.frown = frown * w; X.smile = smile * w; X.on = Math.max(X.on, w);
};
const arm = (t, i, w, sh, el, tw = 0.2) => {
  const S = i ? 'R' : 'L'; t['sh' + S] = lerp(t['sh' + S], sh, w); t['el' + S] = lerp(t['el' + S], el, w); t['tw' + S] = lerp(t['tw' + S], tw, w);
};
const both = (t, w, sh, el, tw) => { arm(t, 0, w, sh, el, tw); arm(t, 1, w, sh, el, tw); };
const fists = (v, w) => { const F = v.hands.fist; F[0] = Math.max(F[0], w); F[1] = Math.max(F[1], w); };
// Punho cerrado no alto (na coluna) e braço esticado num rumo do corpo (à frente, para cima, à direita).
const fistUp = (v, i, w, h, x, z) => aim(v, i, w, v.spine, [x, h, SG(i) * z], [0.1, 1, -SG(i) * 0.1], [0.2, 0, -SG(i)], [0.3, -0.3, SG(i)], 1.15, 1.0);
const dirTo = (v, i, w, f, u, s, palm) => {
  const c = Math.cos(v.p.facing), k = Math.sin(v.p.facing);
  pointTo(v, i, w, f * c - s * k, u, f * k + s * c, palm);
};

export function celebrate(v, t, ball, dt) {
  const p = v.p;
  if (!p.celeb) { v.goalT = 0; v.kneelT = -1; return; }
  const T = v.goalT = Math.max(dt * 0.5, p.celebT), e = smooth(0.1, 0.5, T); // reage um instante depois
  if (p.celeb === 'scorer') {
    const hug = ['remada', 'danca', 'joelho'].includes(p.celebKind) ? null : hugger(p);
    const h = hug ? smooth(0.85, 0.52, hug.d) * facingTo(p, hug.q) : 0;
    v.hugW = (v.hugW || 0) + (h - (v.hugW || 0)) * (1 - Math.exp(-7 * dt));
    KIND[p.celebKind](v, t, T, e * (1 - v.hugW), p.celebS, smooth(0.8, 3, p.speed), v.style.pump || 1);
    if (hug && v.hugW > 0.02) hugPose(v, t, hug.q, v.hugW);
    face(v, 0.75, 0.3, 0, 1, e);
  } else if (p.celeb === 'mate') { mate(v, t, T, e, dt); face(v, 0.6, 0.3, 0, 1, e); } else conceded(v, t, T);
}
// 1 virado para q, 0 de lado: a mão só sai para quem está na frente.
const facingTo = (p, q) => smooth(0.35, 0.8, Math.cos(Math.atan2(q.z - p.z, q.x - p.x) - p.facing));
function hugger(p) {
  for (const q of REG.values()) if (q.celebRole === 'abraca' && q.celebQ === p.id) return { q, d: Math.hypot(q.x - p.x, q.z - p.z) };
  return null;
}

// ---------- quem marcou (T: desde o gol; S: desde que parou; run: quanto corre) ----------
// Correndo: punho que acompanha a passada, para quem só faz a comemoração parado.
function runFist(v, t, w, i = 1) {
  arm(t, i, w, 2.3, 0.8); fistUp(v, i, w, 0.9 + 0.07 * Math.sin(v.clock * 11), 0.14, 0.34); t.nod += 0.12 * w; fists(v, w);
}
export const KIND = { // (a pose de menu 'comemora' também usa: menu.js)
  // Braços como asas, corpo deitando de um lado para o outro.
  aviao(v, t, T, e, S, run) {
    const b = Math.sin(T * 2.6 + v.p.id) * (0.2 + 0.14 * run) * e;
    both(t, e, 0.12, 0.08, 1.35); t.abd = lerp(t.abd, 1.42, e); t.abA *= 1 - e;
    t.roll += b; t.sway -= b * 0.5; t.lean = lerp(t.lean, -0.1 * run, e); t.nod = lerp(t.nod, 0.28, e); t.twist *= 1 - 0.7 * e;
    v.hands.fist[0] = v.hands.fist[1] = -0.6 * e;
  },
  // Corre, cai de joelhos e desliza (a simulação freia), tronco para trás, braços em V.
  joelho(v, t, T, e, S, run) {
    const ph = v.p.celebPhase;
    if (ph === 'run') v.kneelT = -1; else if (!(v.kneelT >= 0)) v.kneelT = T;
    const k = v.kneelT >= 0 ? smooth(v.kneelT, v.kneelT + 0.3, T) * e : 0; // (e: no menu, levanta com o tronco junto)
    t.thL = lerp(t.thL, 0.12, k); t.thR = lerp(t.thR, 0.05, k); t.knL = lerp(t.knL, -1.75, k); t.knR = lerp(t.knR, -1.8, k);
    t.hxL = lerp(t.hxL, 0.08, k); t.hxR = lerp(t.hxR, 0.08, k);
    // Peito do pé no gramado (pé quase em linha com a canela). A altura do quadril sai
    // das pernas: contact.js baixa o corpo até o pé encostar.
    t.anL = lerp(t.anL, -2.9, k); t.anR = lerp(t.anR, -2.9, k); t.amL *= 1 - k; t.amR *= 1 - k;
    t.lean = lerp(t.lean, 0.36 + 0.05 * Math.sin(T * 3), k); t.nod = lerp(t.nod, 0.4, k); t.twist *= 1 - k; t.shift *= 1 - k; t.roll *= 1 - k;
    const r = e * (1 - k) * run; both(t, r, 1.0, 1.7); fists(v, r); t.nod += 0.15 * r; // correndo, punhos cerrados
    const up = v.kneelT >= 0 ? smooth(v.kneelT + 0.12, v.kneelT + 0.55, T) * e : 0, y = 0.04 * Math.sin(T * 7);
    both(t, up, 2.3, 0.3); fistUp(v, 0, up, 0.92 + y, 0.1, 0.42); fistUp(v, 1, up, 0.92 - y, 0.1, 0.42);
  },
  // Soco no ar; parado, com pulinhos.
  soco(v, t, T, e, S, run, pump) {
    const hop = Math.max(0, Math.sin(T * 7.5 * pump)) * (1 - run);
    arm(t, 1, e, 2.6, 0.5); fistUp(v, 1, e, 0.72 + 0.32 * (run > 0.5 ? 0.5 + 0.5 * Math.sin(v.clock * 11) : hop), 0.16, 0.3);
    arm(t, 0, e, 0.35, 1.9); fists(v, e);
    t.drop -= 0.1 * hop * e; t.lean += (0.12 * hop - 0.06) * e; t.nod += 0.3 * hop * e; t.twist += 0.14 * e * Math.sin(T * 7.5 * pump);
  },
  // Os dois indicadores para o céu, olhando para cima; depois a mão no peito.
  ceu(v, t, T, e, S) {
    const b = smooth(1.3, 1.7, S), a = e * (1 - b);
    both(t, a, 2.7, 0.1); for (let i = 0; i < 2; i++) dirTo(v, i, a, 0.22, 1, SG(i) * 0.32, -1);
    t.nod = lerp(t.nod, 0.55, a); t.lean = lerp(t.lean, 0.1, a);
    arm(t, 1, b * e, 0.7, 1.7); onChest(v, 1, b * e); t.nod = lerp(t.nod, -0.25, b * e);
  },
  // Chama os companheiros: braços abertos à frente, mãos puxando.
  abraco(v, t, T, e) {
    const c = 0.05 * Math.sin(T * 9);
    both(t, e, 1.1, 0.5); openArms(v, 0, e, 0.42 + c, 0.52, 0.36 - c); openArms(v, 1, e, 0.42 + c, 0.52, 0.36 - c); t.nod += 0.12 * e; t.lean += 0.06 * e;
  },
  // Bate a mão no escudo; no fim, abre os braços para a torcida.
  escudo(v, t, T, e, S, run) {
    const o = smooth(1.0, 1.35, S), a = e * (1 - o), beat = Math.pow(0.5 + 0.5 * Math.cos(T * 8.5), 2);
    arm(t, 1, a, 0.7, 1.8); onChest(v, 1, a, -1, 0.16 * (1 - beat)); t.lean += 0.08 * a; t.nod += (0.12 - 0.1 * beat) * a;
    arm(t, 0, a * (1 - run), 0.4, 0.5); t.abd += 0.12 * a;
    both(t, o * e, 1.2, 0.3); openArms(v, 0, o * e, 0.36, 0.58, 0.24); openArms(v, 1, o * e, 0.36, 0.58, 0.24); t.nod += 0.2 * o * e; t.lean += 0.1 * o * e;
  },
  // Mão em concha na orelha, uma e depois a outra, inclinado para a torcida.
  ouvido(v, t, T, e, S) {
    const o = smooth(1.0, 1.3, S), hand = [e * o, e * (1 - o)];
    for (let i = 0; i < 2; i++) {
      const w = hand[i], sg = SG(i);
      arm(t, i, w, 1.5, 1.9); aim(v, i, w, v.head, [-0.02, -0.05, sg * 0.112], [0.15, 1, sg * 0.12], [0.75, 0, -sg * 0.7], [-0.1, 0.1, sg], 0.22, 0.3);
      arm(t, 1 - i, w * smooth(0, 0.4, S), -0.3, 1.3, 1); if (S > 0) onHip(v, 1 - i, w * smooth(0, 0.4, S), 0, 1);
      t.sway += sg * 0.1 * w; t.head -= sg * 0.5 * w;
    }
    t.lean -= 0.16 * e * smooth(0, 0.4, S); t.nod += 0.12 * e;
  },
  // Arma o arco de lado, puxa a corda até o rosto, solta e acompanha a flecha.
  arqueiro(v, t, T, e, S, run) {
    const on = smooth(0.05, 0.35, S) * e, rel = smooth(1.02, 1.08, S), draw = smooth(0.35, 0.95, S), end = smooth(1.75, 2.1, S);
    if (on < 1) runFist(v, t, e * (1 - on));
    const w = on * (1 - end), s = -0.75; // o arco fica à esquerda e à frente
    arm(t, 0, w, 1.5, 0.05); dirTo(v, 0, w, 0.7, 0.42 + 0.08 * bell((S - 1.02) / 0.25), s, -1); v.hands.goal[0][0].c0 = v.hands.goal[0][0].c1 = 1.0;
    // Mão direita: da mão do arco até a face; ao soltar, abre para trás.
    const x = lerp(lerp(0.38, 0.1, draw), -0.08, rel), y = lerp(lerp(0.56, 0.66, draw), 0.72, rel), z = lerp(lerp(-0.22, 0.15, draw), 0.42, rel);
    arm(t, 1, w, 1.5, 1.9); aim(v, 1, w, v.spine, [x, y, z], [0.5, 0.35, -0.8], [-0.4, 0, 0.6], [-0.3, 0.35, 1], lerp(0.9, 0.05, rel), lerp(0.9, 0.05, rel));
    t.twist += 0.42 * w; t.head -= 0.6 * w; t.nod += (0.12 + 0.25 * rel) * w; t.lean += 0.12 * w; t.drop += 0.05 * w; t.sway += 0.05 * w;
    KIND.soco(v, t, T, e * end, S, 0, 1);
  },
  // Rege a torcida: a mão da batuta marca o compasso, a outra pede mais; no fim, corta.
  maestro(v, t, T, e, S, run) {
    const on = smooth(0, 0.3, S) * e, a = S * 5.6, cut = smooth(1.95, 2.15, S);
    if (on < 1) runFist(v, t, e * (1 - on));
    const L = lerp(0.36 + 0.16 * smooth(0, 1.6, S) + 0.05 * Math.sin(a * 0.5), 0.2, cut);
    both(t, on, 1.2, 1.1);
    aim(v, 1, on, v.spine, [0.4, lerp(0.5 + 0.17 * Math.cos(a), 0.2, cut), 0.26 + 0.17 * Math.sin(a / 2)], [0.75, 0.6, -0.2], [0, -0.6, -0.6], [-0.2, -0.5, 1], 0.55, lerp(0.75, 1, cut));
    aim(v, 0, on, v.spine, [0.4, L, -0.36], [0.7, 0.4, -0.25], cut > 0.5 ? [0, -1, 0] : [0, 1, 0], [-0.2, -0.8, -1], 0.1, 0.2 + 0.8 * cut);
    t.nod += (0.14 + 0.1 * Math.cos(a)) * on; t.sway += 0.07 * Math.sin(a / 2) * on; t.lean += 0.05 * on; t.drop += 0.012 * Math.cos(a) * on; t.head += 0.3 * Math.sin(a / 4) * on;
  },
  // Olha para o alto e puxa a linha da pipa, mão após mão; um puxão grande no fim.
  pipa(v, t, T, e, S, run) {
    const on = smooth(0, 0.3, S) * e, a = S * 7.5, tug = bell((S - 1.7) / 0.5);
    if (on < 1) runFist(v, t, e * (1 - on), 0);
    both(t, on, 1.6, 0.9);
    for (let i = 0; i < 2; i++) {
      const q = 0.5 + 0.5 * Math.cos(a + (i ? 0 : Math.PI)), y = lerp(lerp(0.4, 0.86, q), i ? 0.35 : 0.5, tug);
      aim(v, i, on, v.spine, [lerp(0.24, 0.36, q), y, SG(i) * 0.09 + 0.05], [0.3, 0.7, -SG(i) * 0.7], [-0.3, 0, -SG(i)], [-0.1, -0.7, SG(i)], 1.0, 0.95);
    }
    t.nod = lerp(t.nod, 0.62, on); t.head = lerp(t.head, 0.12, on); t.lean += (0.13 + 0.12 * tug) * on; t.drop += (0.02 + 0.05 * tug) * on; t.twist += 0.1 * Math.cos(a) * on;
  },
  remada(v, t, T, e, S, run) {
    if (S < 0.4) runFist(v, t, e * (1 - smooth(0, 0.3, S)));
    if (S <= 0) return;
    row(v, t, T, S, e);
  },
  danca(v, t, T, e, S, run) {
    if (S < 0.4) runFist(v, t, e * (1 - smooth(0, 0.3, S)));
    dance(v, t, T, smooth(0, 0.35, S) * e);
  },
};

// Sentado no gramado, remando: joelhos e tronco dobram juntos, o remo vem ao peito.
function row(v, t, T, S, e) {
  const w = smooth(0, 0.42, S) * e, on = smooth(0.35, 0.65, S) * e, a = (T * 5.2) % TAU, q = 0.5 + 0.5 * Math.cos(a); // q: 1 à frente, 0 puxado
  t.lean = lerp(t.lean, lerp(0.22, -0.5, q), w); t.nod = lerp(t.nod, lerp(-0.05, 0.3, q), w);
  for (const k of ['twist', 'sway', 'abA', 'roll']) t[k] *= 1 - w;
  const f = 0.34 + 0.1 * (1 - q), lift = 0.12 * Math.max(bell(S / 0.42), bell(e)); // (e: também levanta tirando os pés do chão)
  placeFeet(v, t, w, lerp(0.5, 0.155, smooth(0.1, 0.42, S)), lerp(-0.12, -0.3, w), 0, [f, 0.03, lift, 0.12], [f, 0.03, lift, 0.12]);
  if (v.p.celeb) sitFeet(v, S, w, f, lift);
  both(t, w, 1.0, 0.8); t.abd = lerp(t.abd, 0.3, w);
  for (let i = 0; i < 2; i++) aim(v, i, on, v.spine, [lerp(0.2, 0.56, q), lerp(0.2, 0.3, q), SG(i) * 0.15], [0.35, 0.1, -SG(i)], [0.3, -1, 0], [-0.7, -0.3, SG(i)], 1.1, 1.05);
}

// Sentando no jogo: o quadril desce mais depressa do que as pernas dobram na mistura, e os pés
// afundavam 16 cm no gramado. Eles vão pelo ar de onde pisavam até a frente do corpo.
function sitFeet(v, S, w, f, lift) {
  if (!(S >= v.sitS)) v.sitP = v.ankW ? v.ankW.map((a) => ({ x: a.x, y: a.y, z: a.z })) : null;
  v.sitS = S;
  if (!v.sitP || S > 0.6) return;
  const c = Math.cos(v.p.facing), s = Math.sin(v.p.facing), R = v.root.position;
  for (let i = 0; i < 2; i++) {
    const A = v.sitP[i], o = SG(i) * 0.03;
    Object.assign(v.footAt[i], { x: lerp(A.x, R.x + f * c - o * s, w), z: lerp(A.z, R.z + f * s + o * c, w), y: Math.max(FOOT, lerp(A.y, FOOT, w)) + lift, w: 1 - smooth(0.42, 0.6, S) });
  }
}

// Dancinha: passo de um lado para o outro no compasso, quadril solto, braços alternados.
function dance(v, t, T, w) {
  if (!(w > 0.002)) return;
  const a = T * 6.4, s = Math.sin(a), c = Math.abs(Math.cos(a)), m = smooth(-0.35, 0.35, s) * 2 - 1; // m: lado do peso (-1 a 1)
  const liftL = 0.13 * Math.max(0, s), liftR = 0.13 * Math.max(0, -s);
  t.sway = lerp(t.sway, -0.12 * m, w); t.twist = lerp(t.twist, 0.22 * m, w); t.roll = lerp(t.roll, -0.05 * m, w); t.lean = lerp(t.lean, -0.12, w);
  t.nod = lerp(t.nod, 0.12 + 0.08 * c, w); t.head = lerp(t.head, 0.25 * m, w); t.abA *= 1 - w;
  placeFeet(v, t, w, v.locoH - 0.045 - 0.03 * (1 - c), 0, 0.055 * m, [0.02 + liftL * 0.6, 0.13, liftL, -1.6 * liftL], [0.02 + liftR * 0.6, 0.13, liftR, -1.6 * liftR]);
  both(t, w, 0.9, 1.5);
  for (let i = 0; i < 2; i++) {
    const q = 0.5 + 0.5 * SG(i) * m;
    aim(v, i, w, v.spine, [0.34, lerp(0.12, 0.52, q), SG(i) * lerp(0.24, 0.32, q)], [0.6, 0.9, 0], [0, 0, -SG(i)], [-0.5, -0.5, SG(i)], 0.7, 0.8);
  }
}

// ---------- companheiros ----------
const T1 = { on: null, p: [0, 0, 0], n: [0, 0, 0] };
// Mão i na malha do tronco de outro jogador: y (altura), a (ângulo em volta dele: 0 peito, ±π costas).
export function touchBody(v, i, w, q, y, a, layer = 0) {
  const Q = VIEWS.get(q.id);
  if (!Q || !(w > 0.002)) return;
  const b = Math.atan2(Math.sin(a), Math.cos(a)), sg = b >= 0 ? 1 : -1, d = SG(i);
  torsoPt(Q, y, Math.abs(b), sg, T1);
  // Dedos seguem em volta do corpo dele (a mão esquerda no sentido crescente do ângulo).
  aim(v, i, w, T1.on, T1.p, [d * T1.n[2], 0.45, -d * T1.n[0]], [-T1.n[0], 0, -T1.n[2]], [-0.05, -0.55, SG(i)], 0.12, 0.16, layer);
}
// Rumo de p visto do corpo de q (0: na frente dele).
const bearing = (p, q) => Math.atan2(p.z - q.z, p.x - q.x) - q.facing;
// Abraço de frente: uma mão por cima do ombro, a outra por baixo do braço; cada um
// joga a cabeça para o próprio lado direito.
function hugPose(v, t, q, w) {
  const b = bearing(v.p, q);
  both(t, w, 1.1, 0.7); t.lean = lerp(t.lean, -0.1, w); t.sway = lerp(t.sway, 0.09, w); t.nod = lerp(t.nod, 0.05, w); t.head = lerp(t.head, -0.3, w);
  touchBody(v, 0, w, q, 1.2, b + Math.PI - 0.75); touchBody(v, 1, w, q, 1.36 + 0.02 * Math.sin(v.clock * 9), b + Math.PI + 0.7);
}
// Correndo para ele, e comemorando de longe: um gesto por jogador.
function cheer(v, t, w, sc, k) {
  const s = Math.sin(v.clock * 8 + v.p.id), hop = Math.max(0, s) * smooth(1.2, 0.3, v.sp) * w;
  if (k === 0) { both(t, w, 2.4, 0.4); raised(v, 0, w, 0.96 + 0.04 * s, 0.14, 0.46); raised(v, 1, w, 0.96 - 0.04 * s, 0.14, 0.46); t.nod += 0.15 * w; } // braços em V
  else if (k === 1) { arm(t, 1, w, 2.5, 0.7); fistUp(v, 1, w, 0.8 + 0.14 * s, 0.2, 0.32); fists(v, w); t.nod += 0.12 * w; } // punho
  else if (k === 2) { both(t, w, 1.2, 0.3); openArms(v, 0, w, 0.4, 0.56, 0.3); openArms(v, 1, w, 0.4, 0.56, 0.3); t.nod += 0.1 * w; t.lean += 0.04 * w; } // braços abertos
  else if (k === 3) { both(t, w, 1.1, 1.9); fistUp(v, 0, w, 0.36 + 0.06 * s, 0.32, 0.22); fistUp(v, 1, w, 0.36 + 0.06 * s, 0.32, 0.22); t.lean -= 0.08 * w; t.nod += 0.1 * w; } // dois punhos fechados
  else { const i = Math.sin(Math.atan2(sc.z - v.p.z, sc.x - v.p.x) - v.p.facing) > 0 ? 1 : 0; arm(t, i, w, 1.5, 0.2); pointTo(v, i, w, sc.x - v.p.x, 1.2 + 0.4 * s, sc.z - v.p.z); t.nod += 0.08 * w; } // aponta quem marcou
  t.drop -= 0.09 * hop;
}
function mate(v, t, T, e, dt) {
  const p = v.p, sc = REG.get(p.celebQ), r = p.celebRole, id = p.id + (p.team ? 3 : 0);
  if (!sc) { cheer(v, t, e * (p.role === 'GK' ? 1 : 1 - 0.6 * smooth(2.8, 3.6, T)), p, p.role === 'GK' ? 3 : id % 4); return; }
  if (p.celebS > 0 && p.celebKind === 'remada' && ['abraca', 'lado', 'pula'].includes(r)) { row(v, t, T, p.celebS, e); return; }
  if (p.celebS > 0 && p.celebKind === 'danca' && r !== 'par') { dance(v, t, T, smooth(0, 0.4, p.celebS) * e); return; }
  const d = Math.hypot(p.x - sc.x, p.z - sc.z), reach = { abraca: [0.85, 0.52], par: [0.85, 0.52], lado: [0.95, 0.58], cabeca: [1.2, 0.8], pula: [2.2, 1.4], aponta: [3.4, 2.4], palmas: [3, 2] }[r];
  const n0 = smooth(reach[0], reach[1], d) * facingTo(p, sc); v.nearW = (v.nearW || 0) + (n0 - (v.nearW || 0)) * (1 - Math.exp(-8 * dt));
  const near = v.nearW * e, far = e * (1 - v.nearW), s = Math.sin(v.clock * 8.5 + id);
  if (far > 0.01) cheer(v, t, far, sc, r === 'abraca' || r === 'par' ? 2 : id % 5);
  if (near < 0.01) return;
  if (r === 'abraca' || r === 'par') hugPose(v, t, sc, near);
  else if (r === 'lado') {
    // Braço por cima do ombro e a outra mão batendo no peito dele.
    const b = bearing(p, sc), pat = 0.5 + 0.5 * Math.sin(v.clock * 13), i = 1;
    both(t, near, 1.2, 0.7); touchBody(v, i, near, sc, 1.38, b + Math.PI * 0.62); touchBody(v, 1 - i, near, sc, 1.26 + 0.02 * pat, b - 0.5);
    t.lean -= 0.1 * near; t.nod += 0.1 * near; t.sway += 0.08 * near;
  } else if (r === 'pula') {
    // Pulos ao lado, braços para o alto.
    cheer(v, t, near, sc, 0); t.drop -= 0.07 * Math.max(0, s) * near; t.drop += 0.05 * Math.max(0, -s) * near;
  } else if (r === 'cabeca') {
    // Mão na cabeça dele, bagunçando o cabelo.
    const Q = VIEWS.get(sc.id), i = 1; arm(t, i, near, 1.9, 0.6);
    aim(v, i, near, Q.head, [-0.01 + 0.03 * Math.sin(v.clock * 14), 0.066, 0.02 * Math.cos(v.clock * 14)], [Math.cos(bearing(p, sc) + Math.PI), 0.05, Math.sin(bearing(p, sc) + Math.PI)], [0, -1, 0], [0.2, 0.2, 1], 0.2, 0.28);
    arm(t, 0, near, 0.9, 1.6); fistUp(v, 0, near, 0.34 + 0.05 * s, 0.3, 0.24); t.nod += 0.1 * near; t.lean -= 0.05 * near;
  } else if (r === 'aponta') cheer(v, t, near, sc, 4);
  else { both(t, near, 2.0, 1.0); clapHands(v, near, 0.5 - 0.5 * Math.cos(v.clock * 12), 0.78, 0.32); t.nod += 0.12 * near; } // palmas no alto
}

// ---------- quem sofreu ----------
function conceded(v, t, T) {
  const p = v.p, gk = p.role === 'GK', t0 = (gk ? 0.9 : 0.35) + (p.id % 4) * 0.12, D = 4.2, w = smooth(t0, t0 + 0.55, T);
  if (!(w > 0)) return; // (o goleiro ainda está no lance)
  const S = T - t0, k = (p.id * 7 + (p.team ? 2 : 0)) % 7, walk = smooth(0.4, 1, p.speed);
  if (gk) { if (p.id % 2) bend(v, t, w); else LAMENT[2](v, t, w, S, D); return; }
  if (k < 5) { if (k === 3 && walk > 0) LAMENT[2](v, t, w * walk, S, D); LAMENT[k](v, t, k === 3 ? w * (1 - walk) : w, S, D); } else if (k === 5) {
    // Mãos na cintura, olhando o chão, balançando a cabeça.
    both(t, w, -0.3, 1.3, 1); t.abd = lerp(t.abd, 0.6, w); t.abA *= 1 - w; onHip(v, 0, w); onHip(v, 1, w); t.nod -= 0.32 * w; t.head += 0.2 * w * Math.sin(T * 5); face(v, 0, 0, 0.6, 0, w);
  } else {
    // Cobra a marcação: abre os braços para os companheiros.
    const j = 0.05 * Math.sin(T * 8), a = w * (1 - smooth(2.6, 3.1, S));
    both(t, a, 0.8, 0.7); openArms(v, 0, a, 0.14 + j); openArms(v, 1, a, 0.14 + j); t.head += 0.8 * a * (p.id & 1 ? 1 : -1); t.nod -= 0.3 * (w - a); face(v, 0.7, 0.3, 0.7, 0, w);
  }
}

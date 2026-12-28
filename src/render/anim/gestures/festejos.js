// Comemoração do gol: os gestos de um jogador sozinho (os nomes e os botões estão em
// sim/festa.js; os de dupla e de grupo, em juntos.js; quem chama, celebrate.js e, na vitrine, menu.js).
//
// KIND[gesto](v, t, T, e, S, run, pump): escreve o gesto na pose alvo t com peso e.
//   T: s desde o gol (o mesmo para todos: quem dança ou rema junto vai no mesmo compasso)
//   S: s desde que o gesto começou · run: 0 parado, 1 correndo · pump: energia de cada um
// Cada um tem começo, meio e fim: arma, faz, segura e solta. Os de pé parado têm vida da cintura
// para baixo (vida); quem mexe nos pés passa por placeFeet e pisa (feet.js): eles vão pelo ar e,
// no chão, não escorregam. Com v.exato as pernas são as do gesto, sem a corrida por baixo (layers.js).
// Braços para cima sempre um pouco abertos (em V): fechados, a cabeça sumia entre eles.
import { FESTA } from '../../../config.js';
import { angleDiff, clamp } from '../../../sim/util.js';
import { FOOT, POSE_KEYS, lerp, smooth } from '../rig.js';
import { SH_Y, SH_Z, aim } from './reach.js';
import { onChest, openArms } from './hands.js';
import { pisa, placeFeet } from './feet.js';
import { cai } from './react.js';
import { levanta } from './keeper.js';

const TAU = Math.PI * 2, G = 9.81;
const bell = (x) => Math.sin(Math.PI * clamp(x, 0, 1));
const SG = (i) => (i ? 1 : -1);
// 0 → 1 de a a b e de volta de c a d.
const janela = (x, a, b, c, d) => smooth(a, b, x) * (1 - smooth(c, d, x));

export const face = (v, open, raise, frown, smile, w) => {
  const X = v.exprS; X.open = open * w; X.raise = raise * w; X.frown = frown * w; X.smile = smile * w; X.on = Math.max(X.on, w);
};
export const arm = (t, i, w, sh, el, tw = 0.2) => {
  const S = i ? 'R' : 'L'; t['sh' + S] = lerp(t['sh' + S], sh, w); t['el' + S] = lerp(t['el' + S], el, w); t['tw' + S] = lerp(t['tw' + S], tw, w);
};
export const both = (t, w, sh, el, tw) => { arm(t, 0, w, sh, el, tw); arm(t, 1, w, sh, el, tw); };
export const fists = (v, w) => { const F = v.hands.fist; F[0] = Math.max(F[0], w); F[1] = Math.max(F[1], w); };
// Punho cerrado em (x, h) da coluna, z para fora.
export const fistUp = (v, i, w, h, x, z) => aim(v, i, w, v.spine, [x, h, SG(i) * z], [0.1, 1, -SG(i) * 0.1], [0.2, 0, -SG(i)], [0.3, -0.3, SG(i)], 1.15, 1.0);

// Lugares da mão na coluna, para a direita (a esquerda espelha): [ponto, dedos, palma, cotovelo, dobra dos dedos].
const L = {
  ceu: [[0.12, 1.0, 0.36], [0.15, 1, 0.12], [0.85, 0, -0.5], [0.25, -0.1, 1], [0.0, 0.05]],
  beijo: [[0.155, 0.6, 0.02], [0.05, 1, -0.45], [-1, 0, 0.1], [0.35, -0.85, 0.65], [0.2, 0.3]],
  aponta: [[0.26, 0.99, 0.2], [0.35, 1, 0], [0, -0.35, -1], [0.3, -0.2, 1], [0.35, 0.5]],
  solto: [[0.12, -0.02, 0.36], [0.2, -1, 0.1], [0, 0, -1], [-0.6, -0.2, 1], [0.3, 0.35]],
  boca: [[0.165, 0.525, 0.03], [-0.12, 1, -0.02], [0, 0, -1], [0.35, -0.9, 0.7], [0.0, 0.02]],
  calma: [[0.42, 0.3, 0.27], [1, 0.12, 0.1], [0, -1, 0], [-0.4, -0.6, 1], [0.05, 0.08]],
  coracao: [[0.3, 0.42, 0.072], [0.1, 0.85, -0.6], [0, -0.45, -1], [-0.1, -0.7, 1], [0.75, 0.6]],
  frente: [[0.46, 0.56, 0.34], [0.8, 0.35, 0.1], [-0.35, 0.9, 0], [-0.3, -1, 0.4], [0.05, 0.1]],
  peito: [[0.25, 0.64, 0.24], [-0.25, 1, -0.15], [-1, 0.15, 0], [0.1, -1, 0.6], [0.35, 0.45]],
  baixo: [[0.36, 0.12, 0.42], [0.65, 0.1, 0.45], [0, 1, 0], [-0.4, -0.8, 0.8], [0.1, 0.15]],
  alto: [[0.3, 0.86, 0.5], [0.3, 0.75, 0.35], [-0.1, 1, 0], [0.1, -0.6, 1], [0.05, 0.1]],
};
const mx = (a, b, k) => a + (b - a) * k;
// Mão i em A, ou a caminho de B (k de 0 a 1), somando (dx, dy, dz).
export function mao(v, i, w, A, B = A, k = 0, dx = 0, dy = 0, dz = 0) {
  const s = SG(i), m = (j) => [mx(A[j][0], B[j][0], k), mx(A[j][1], B[j][1], k), s * mx(A[j][2], B[j][2], k)], p = m(0);
  p[0] += dx; p[1] += dy; p[2] += s * dz;
  aim(v, i, w, v.spine, p, m(1), m(2), m(3), mx(A[4][0], B[4][0], k), mx(A[4][1], B[4][1], k));
}

// Parado e vivo: o peso vai de uma perna para a outra e os joelhos marcam o compasso (a: quanto),
// com os pés no lugar (contact.js, lockW).
export function vida(v, t, w, T, a = 1, f = 1) {
  if (!(w > 0.002)) return;
  const s = Math.sin(T * 2.7 * f + v.p.id), c = Math.cos(T * 5.4 * f + v.p.id * 2);
  t.shift += 0.035 * a * s * w; t.drop += (0.02 + 0.012 * a * c) * w; t.sway -= 0.05 * a * s * w; t.twist += 0.05 * a * s * w; t.nod += 0.03 * a * c * w;
  if (v.lockW !== undefined) v.lockW = Math.max(v.lockW, w);
}
// No ar, y acima do gramado, com os pés debaixo de onde estavam (saltinho no lugar).
export function noAr(v, t, w, y, junta = 0) {
  if (!(y > 0.002) || !(w > 0.002) || !v.feet) return;
  const F = v.feet, k = smooth(0, 0.07, y), pe = (i) => [F[i].f * (1 - 0.3 * k), SG(i) * F[i].s - 0.1, y * (0.95 + junta) + Math.max(0, F[i].y - FOOT) * (1 - k), -0.75 * k];
  placeFeet(v, t, w, v.locoH + y, 0, t.shift, pe(0), pe(1)); v.exato = true;
}

export const KIND = {
  // Braços como asas, corpo deitando para dentro da curva.
  aviao(v, t, T, e, S, run) {
    const b = (Math.sin(T * 2.4 + v.p.id) * (0.11 + 0.05 * run) + (v.fe ? clamp(v.fe.vira, -2.6, 2.6) * 0.15 * run : 0)) * e;
    both(t, e, 0.12, 0.08, 1.35); t.abd = lerp(t.abd, 1.42, e); t.abA *= 1 - e;
    t.roll += b; t.sway -= b * 0.5; t.lean = lerp(t.lean, -0.1 * run, e); t.nod = lerp(t.nod, 0.28, e); t.twist *= 1 - 0.7 * e;
    v.hands.fist[0] = v.hands.fist[1] = -0.6 * e;
    vida(v, t, e * (1 - run), T);
  },
  // Soco no ar: arma embaixo, sobe num tranco, segura; outra vez. Parado, sai do chão junto.
  soco(v, t, T, e, S, run, pump) {
    const C = 0.85, c = ((S % C) + C) % C, arma = janela(c, 0, 0.17, 0.18, 0.3), bate = janela(c, 0.18, 0.31, 0.6, C), parado = 1 - run;
    arm(t, 1, e, lerp(1.2, 2.6, bate), lerp(1.7, 0.5, bate));
    fistUp(v, 1, e, lerp(0.42, 1.0, bate) - 0.16 * arma, lerp(0.24, 0.13, bate) - 0.12 * arma, lerp(0.32, 0.28, bate));
    arm(t, 0, e, 0.35 + 0.3 * arma, 1.9); fists(v, e);
    t.drop += 0.11 * arma * parado * e; t.lean += (0.1 * bate - 0.2 * arma) * e; t.nod += (0.28 * bate - 0.12 * arma) * e; t.twist += (0.2 * bate - 0.25 * arma) * e; t.sway -= 0.07 * bate * e;
    noAr(v, t, e, 0.15 * pump * parado * bell((c - 0.24) / 0.36));
  },
  // Os dois indicadores para o céu, olhando para cima; um beijo na mão, e ela sobe de novo.
  ceu(v, t, T, e, S, run) {
    const b = janela(S, 1.5, 1.85, 2.0, 2.4), f = smooth(1.6, 2.0, S), g = 0.015 * Math.sin(T * 5);
    both(t, e, 2.7, 0.1);
    mao(v, 1, e, L.ceu, L.beijo, b, 0, g); mao(v, 0, e, L.ceu, L.solto, f, 0, -g);
    t.nod = lerp(t.nod, lerp(0.5, -0.1, b), e); t.lean = lerp(t.lean, 0.1 - 0.12 * b, e); t.sway += 0.05 * f * (1 - b) * e;
    vida(v, t, e * (1 - run), T, 0.6);
  },
  // Chama todo mundo: braços abertos à frente, as mãos puxam, o corpo vai junto.
  abraco(v, t, T, e, S, run) {
    const p = 0.5 - 0.5 * Math.cos(S * 9.5), q = 0.5 - 0.5 * Math.cos(S * 9.5 - 0.7);
    both(t, e, 1.1, 0.7); mao(v, 1, e, L.frente, L.peito, p * 0.85); mao(v, 0, e, L.frente, L.peito, q * 0.85);
    t.nod += (0.05 + 0.12 * p) * e; t.lean += (0.02 + 0.06 * p) * e; t.drop += 0.02 * p * e * (1 - run);
    vida(v, t, e * (1 - run), T, 0.7);
  },
  // Bate no escudo três vezes, segura a mão nele e abre os braços para a torcida.
  escudo(v, t, T, e, S, run) {
    const o = smooth(1.45, 1.85, S), a = e * (1 - o), n = clamp(S / 0.36, 0, 3), bat = S < 1.08 ? Math.pow(Math.abs(Math.cos(Math.PI * n)), 3) : 1, up = 1 - bat;
    arm(t, 1, e, 0.7, 1.8);
    if (o < 0.5) onChest(v, 1, e, -1, 0.19 * up); else openArms(v, 1, e, 0.4, 0.56, 0.26);
    arm(t, 0, e, lerp(0.3, 1.2, o), lerp(0.6, 0.3, o)); if (o > 0.02) openArms(v, 0, o * e, 0.4, 0.56, 0.26); else v.hands.fist[0] = Math.max(v.hands.fist[0], 0.7 * a);
    t.lean += (0.07 + 0.05 * o) * e; t.nod += (0.05 + 0.1 * up + 0.12 * o) * e; t.twist += 0.1 * a; t.abd += 0.1 * a;
    vida(v, t, e * (1 - run), T, 0.6);
  },
  // Mão em concha na orelha, uma e depois a outra, inclinado para a torcida.
  ouvido(v, t, T, e, S, run) {
    const o = smooth(1.35, 1.7, S), W = [e * o, e * (1 - o)], p = (1 - run) * e;
    for (let i = 0; i < 2; i++) {
      const w = W[i], sg = SG(i);
      if (w > 0.5 * e) { arm(t, i, w, 1.5, 1.9); aim(v, i, w, v.head, [-0.02, -0.05, sg * 0.112], [0.15, 1, sg * 0.12], [0.75, 0, -sg * 0.7], [-0.1, 0.1, sg], 0.22, 0.3); }
      arm(t, 1 - i, w, -0.1, 0.9, 0.5);
      t.sway += sg * 0.11 * w; t.head -= sg * 0.45 * w; t.twist += sg * 0.12 * w; t.shift += sg * 0.05 * w * (1 - run);
    }
    t.lean -= 0.14 * p; t.nod += (0.08 + 0.05 * Math.sin(T * 4.3)) * e; t.drop += 0.03 * p;
    vida(v, t, p, T, 0.4);
  },
  // Dedo nos lábios, balançando a cabeça; depois a mão desce, palma para baixo: calma.
  silencio(v, t, T, e, S, run) {
    const c = smooth(1.55, 1.9, S), y = 0.04 * Math.sin((S - 1.6) * 9) * c;
    arm(t, 1, e, 1.3, 1.9); mao(v, 1, e, L.boca, L.calma, c, 0, y);
    arm(t, 0, e, 0.05, 0.35, 0.3); if (c > 0.02) mao(v, 0, e * c, L.calma, L.calma, 0, 0, y);
    t.head += 0.16 * Math.sin(S * 6.2) * (1 - c) * e; t.nod += (0.05 - 0.06 * c) * e; t.lean -= 0.05 * e; t.twist += 0.12 * (1 - c) * e;
    vida(v, t, e * (1 - run), T, 0.35);
  },
  // Coração com as mãos: junta no peito, leva à frente e segura, pulsando.
  coracao(v, t, T, e, S, run) {
    const j = smooth(0.05, 0.4, S), f = janela(S, 0.45, 0.85, 2.3, 2.75), k = 0.012 * Math.max(0, Math.sin(S * 8)) * f;
    both(t, e, 1.0, 1.5);
    for (let i = 0; i < 2; i++) mao(v, i, e, L.coracao, L.coracao, 0, 0.12 * f + k, 0.13 * f, 0.13 * (1 - j));
    t.nod += 0.1 * e; t.lean += 0.05 * f * e; t.sway += 0.06 * Math.sin(T * 2.2) * e;
    vida(v, t, e * (1 - run), T, 0.7);
  },
  // Cai de joelhos, escorrega com o tronco para trás e os braços em V; no fim, os punhos
  // sacodem. Levanta por uma perna. (Na simulação: slide, gesto, sobe.)
  // Na queda os calcanhares sobem atrás e só depois o peito do pé assenta na grama.
  joelho(v, t, T, e, S) {
    const p = v.p, f0 = p.celebPhase, sobe = f0 === 'sobe' ? p.celebF / FESTA.sobe.joelho : 0, k = smooth(0, 0.26, S) * e, para = f0 === 'slide' ? 0 : f0 === 'sobe' ? 1 : smooth(0, 0.4, p.celebKind ? p.celebF : S - 1);
    const s = Math.sin(T * 11), up = smooth(0.1, 0.5, S) * e * (1 - smooth(0, 0.25, sobe)), calc = 0.5 * janela(S, 0.03, 0.17, 0.2, 0.46);
    t.thL = lerp(t.thL, 0.1, k); t.thR = lerp(t.thR, 0.05, k); t.knL = lerp(t.knL, -1.86 - calc, k); t.knR = lerp(t.knR, -1.82 - calc, k); v.exato = true;
    t.hxL = lerp(t.hxL, 0.2, k); t.hxR = lerp(t.hxR, 0.2, k); t.hyL *= 1 - k; t.hyR *= 1 - k;
    // Peito do pé no gramado (pé quase em linha com a canela).
    t.anL = lerp(t.anL, -2.9, k); t.anR = lerp(t.anR, -2.9, k); t.amL *= 1 - k; t.amR *= 1 - k;
    t.lean = lerp(t.lean, lerp(0.36, 0.16, para) + 0.03 * Math.sin(T * 5.5) * para, k); t.nod = lerp(t.nod, 0.42, k);
    for (const q of ['twist', 'shift', 'roll', 'yawP', 'fwdS', 'drop', 'sway']) t[q] *= 1 - k;
    t.fly = lerp(v.locoH, 0.475, k);
    // Braços: em V na escorregada; parado, punhos fechados sacudindo à frente.
    const f = smooth(0.25, 0.6, para);
    both(t, up, lerp(2.3, 1.3, f), lerp(0.3, 1.5, f));
    for (let i = 0; i < 2; i++) fistUp(v, i, up, lerp(0.93, 0.5 + 0.05 * s, f), lerp(0.08, 0.34, f), lerp(0.46, 0.26, f));
    if (sobe > 0) {
      const w = smooth(0, 0.34, sobe); // (da posição de joelhos para a de um pé plantado, passando a perna pelo ar)
      for (const n of POSE_KEYS) DO_CHAO[n] = t[n];
      const h = t.fly;
      levanta(v, t, 0.56 + 0.44 * smooth(0.2, 1, sobe), v.p.id & 1 ? 1 : -1);
      for (const n of POSE_KEYS) t[n] = lerp(DO_CHAO[n], t[n], w);
      t.fly = lerp(h, t.fly, w) + 0.09 * bell(sobe / 0.4);
    }
  },
  // Salto com giro (o giro é da simulação): encurta a corrida com os braços indo para trás, junta os
  // dois pés e agacha, estica as pernas com a ponta ainda no chão, sobe, e pousa de pernas abertas,
  // braços jogados para baixo e para fora, peito aberto.
  salto(v, t, T, e, S) {
    const p = v.p, jogo = !!p.celebKind, F = jogo ? p.celebF - (1 - (v.alpha ?? 1)) / 60 : 0;
    if (jogo && p.celebPhase === 'arma') { const a = e * smooth(0, 0.3, F); both(t, a, -0.55, 0.55, 0.2); t.abd = lerp(t.abd, 0.24, a); t.lean = lerp(t.lean, 0.06, a); return; }
    // (Na vitrine não há simulação: um salto mais baixo, no lugar.)
    const vy = jogo ? FESTA.salto : 2.2, ag = FESTA.agacha, ar = 2 * vy / G, f = jogo ? p.celebPhase : S < ag ? 'agacha' : S < ag + ar ? 'ar' : 'pousa', F1 = jogo ? F : f === 'agacha' ? S : f === 'ar' ? S - ag : S - ag - ar;
    // Quadril: desce a FUNDO e sobe até ALTO acima da altura de pé, já na velocidade do salto.
    const FUNDO = 0.2, ALTO = 0.04, emp = 2 * (FUNDO + ALTO) / vy, d0 = Math.max(0.05, ag - emp), x = f === 'agacha' ? (F1 < d0 ? -FUNDO * smooth(0, d0, F1) : -FUNDO + (FUNDO + ALTO) * ((F1 - d0) / emp) ** 2) : 0;
    const no = f === 'ar' ? clamp(F1 / ar, 0, 1) : f === 'pousa' ? 1 : 0, ab = f === 'agacha' ? smooth(0, d0, F1) * (1 - smooth(d0, ag, F1)) : 0, ponta = f === 'agacha' ? smooth(d0 + emp * 0.45, ag, F1) : 1 - smooth(0, 0.25, no);
    const y = f === 'ar' ? Math.max(0, vy * F1 - G / 2 * F1 * F1) : 0, po = f === 'pousa' ? F1 : -1;
    const abre = smooth(0.45, 1, no), cede = po < 0 ? 0 : vy * po * Math.exp(-po / 0.132) + 0.05 * smooth(0, 0.3, po), larg = lerp(0.05, 0.37, abre), enc = bell(no) * (f === 'ar' ? 1 : 0);
    const h = v.locoH + x + (f === 'agacha' ? 0 : ALTO * (1 - abre)) + y - 0.035 * abre - cede;
    // Os pés juntam à frente do corpo, que ainda anda, e ele passa por cima; no pouso, à frente do que falta frear.
    const u = jogo ? p.speed : 0, r = u > 0.05 ? angleDiff(-v.root.rotation.y, Math.atan2(p.vz, p.vx)) : 0, D = f === 'agacha' ? Math.max(0, 0.1 * u * (1 - F1 / ag)) : u * u / 30 * smooth(0.5, 1, no), df = D * Math.cos(r), ds = D * Math.sin(r), calc = 0.07 * ponta * (f === 'agacha' ? 1 : 0);
    const L = [df + 0.04 * abre - 0.05 * enc, larg - ds, y + 0.17 * enc, -0.7 * enc - 0.55 * ponta, calc], R = [df - 0.02 * abre - 0.1 * enc, larg + ds, y + 0.12 * enc, -0.8 * enc - 0.55 * ponta, calc];
    placeFeet(v, t, f === 'agacha' ? smooth(0, 0.08, F1) : 1, h, -0.05 * ab, 0, L, R); pisa(v, L, R, 1, f === 'agacha' ? 0.11 : 0.16);
    v.exato = true;
    t.lean = lerp(t.lean, -0.36 * ab + 0.06 * enc + 0.13 * abre - 0.5 * cede, e); t.nod = lerp(t.nod, 0.1 + 0.26 * abre, e); t.drop *= 1 - e;
    for (const q of ['twist', 'sway', 'roll', 'yawP', 'abA']) t[q] *= 1 - e;
    // Braços: atrás no agachamento, dobrados no peito no giro, e jogados para baixo na hora do pouso.
    const cima = janela(no, 0.05, 0.4, 0.55, 0.95), joga = po < 0 ? 0 : smooth(-0.04, 0.12, po);
    both(t, e, lerp(lerp(lerp(-0.55, -0.95, ab), 1.5, cima), -0.22, joga), lerp(lerp(0.5, 1.5, cima), 0.06, joga), lerp(0.2, -0.3, joga));
    t.abd = lerp(t.abd, lerp(0.16 + 0.25 * cima, 0.52, joga), e); fists(v, 0.9 * e);
    if (po >= 0) { t.shift += 0.012 * Math.sin(T * 6) * smooth(0.3, 0.6, po); face(v, 1, 0.1, 0.35, 0.3, e); }
  },
  // Arma o arco de lado, puxa a corda até o rosto, solta e acompanha a flecha.
  arqueiro(v, t, T, e, S) {
    const on = smooth(0.02, 0.35, S) * e, rel = smooth(1.05, 1.11, S), draw = smooth(0.38, 0.98, S), end = smooth(1.8, 2.15, S), w = on * (1 - end), s = -0.75; // o arco fica à esquerda e à frente
    const c = Math.cos(v.p.facing), k = Math.sin(v.p.facing), sobe = 0.42 + 0.08 * bell((S - 1.05) / 0.25);
    if (w > 0.01) {
      arm(t, 0, w, 1.5, 0.05); mira(v, 0, w, 0.7 * c - s * k, sobe, 0.7 * k + s * c);
      // Mão direita: da mão do arco até a face; ao soltar, abre para trás.
      const x = lerp(lerp(0.38, 0.1, draw), -0.08, rel), y = lerp(lerp(0.56, 0.66, draw), 0.72, rel), z = lerp(lerp(-0.22, 0.15, draw), 0.42, rel);
      arm(t, 1, w, 1.5, 1.9); aim(v, 1, w, v.spine, [x, y, z], [0.5, 0.35, -0.8], [-0.4, 0, 0.6], [-0.3, 0.35, 1], lerp(0.9, 0.05, rel), lerp(0.9, 0.05, rel));
    }
    t.twist += 0.42 * w; t.head -= 0.6 * w; t.nod += (0.12 + 0.25 * rel) * w; t.lean += (0.05 + 0.08 * draw - 0.05 * rel) * w; t.drop += (0.03 + 0.05 * draw * (1 - rel)) * w; t.shift += 0.05 * draw * w; t.sway += 0.05 * w;
    vida(v, t, e, T, 0.25);
    if (end > 0) { arm(t, 1, e * end, 2.4, 0.6); fistUp(v, 1, e * end, 0.86, 0.16, 0.3); arm(t, 0, e * end, 0.35, 1.9); fists(v, e * end); }
  },
  // Rege a torcida: a mão da batuta marca o compasso, a outra pede mais; no fim, corta.
  maestro(v, t, T, e, S) {
    const on = smooth(0, 0.3, S) * e, a = S * 5.6, cut = janela(S, 2.9, 3.05, 9, 10), cr = smooth(0, 2.6, S);
    both(t, on, 1.2, 1.1);
    aim(v, 1, on, v.spine, [0.4, lerp(0.46 + 0.1 * cr + (0.13 + 0.08 * cr) * Math.cos(a), 0.18, cut), 0.26 + (0.13 + 0.07 * cr) * Math.sin(a / 2)], [0.75, 0.6, -0.2], [0, -0.6, -0.6], [-0.2, -0.5, 1], 0.55, lerp(0.75, 1, cut));
    aim(v, 0, on, v.spine, [0.4, lerp(0.3 + 0.3 * cr + 0.05 * Math.sin(a * 0.5), 0.18, cut), -0.36], [0.7, 0.4, -0.25], cut > 0.5 ? [0, -1, 0] : [0, 1, 0], [-0.2, -0.8, -1], 0.1, 0.2 + 0.8 * cut);
    t.nod += (0.12 + 0.1 * Math.cos(a) - 0.3 * cut) * on; t.sway += 0.07 * Math.sin(a / 2) * on; t.lean += (0.05 * cr - 0.12 * cut) * on; t.drop += (0.02 * Math.cos(a) + 0.05 * cut) * on; t.head += 0.3 * Math.sin(a / 4) * on;
    vida(v, t, on, T, 0.5);
  },
  // Olha para o alto e puxa a linha da pipa, mão após mão; um puxão grande no fim.
  pipa(v, t, T, e, S) {
    const on = smooth(0, 0.3, S) * e, a = S * 7.5, tug = bell((S - 2.5) / 0.6);
    both(t, on, 1.6, 0.9);
    for (let i = 0; i < 2; i++) {
      const q = 0.5 + 0.5 * Math.cos(a + (i ? 0 : Math.PI)), y = lerp(lerp(0.4, 0.86, q), i ? 0.35 : 0.5, tug);
      aim(v, i, on, v.spine, [lerp(0.24, 0.36, q), y, SG(i) * 0.09 + 0.05], [0.3, 0.7, -SG(i) * 0.7], [-0.3, 0, -SG(i)], [-0.1, -0.7, SG(i)], 1.0, 0.95);
    }
    t.nod = lerp(t.nod, 0.6, on); t.head = lerp(t.head, 0.16 * Math.sin(S * 1.4), on); t.lean += (0.1 + 0.13 * tug) * on; t.drop += (0.02 + 0.06 * tug) * on; t.twist += 0.12 * Math.cos(a) * on;
    vida(v, t, on, T, 0.6);
  },
  // Senta no gramado e rema; para levantar, a mão no joelho (react.js).
  remada(v, t, T, e, S) {
    const p = v.p, F = p.celebPhase === 'sobe' ? p.celebF / FESTA.sobe.remada : 0;
    if (S <= 0) return;
    if (p.celebPhase !== 'sobe') { row(v, t, T, S, e); return; }
    // De sentado para a mão no joelho: das duas poses inteiras, uma dá lugar à outra.
    const w = 1 - smooth(0, 0.28, F);
    if (w > 0) {
      for (const n of POSE_KEYS) DE_PE[n] = t[n];
      row(v, t, T, 9, e);
      for (const n of POSE_KEYS) { DO_CHAO[n] = t[n]; t[n] = DE_PE[n]; }
    }
    const h = t.fly;
    cai(v, t, lerp(1.5, 2.42, F), p.id & 1, 0); v.exato = true;
    if (w > 0) {
      // (Um pé de cada vez vem para baixo do corpo, saindo da grama.)
      const e = p.id & 1, W = [0, 1].map((i) => 1 - (i === e ? smooth(0, 0.17, F) : smooth(0.13, 0.3, F)));
      for (const n of POSE_KEYS) t[n] = lerp(t[n], DO_CHAO[n], n.length === 3 && /^(th|kn|hx|hy|an|am)/.test(n) ? W[n[2] === 'R' ? 1 : 0] : w);
      for (let i = 0; i < 2; i++) { const X = i ? 'R' : 'L', b = bell(W[i]); t['kn' + X] -= 0.42 * b; t['th' + X] += 0.3 * b; }
      t.fly = lerp(t.fly, h, w);
    }
  },
  danca(v, t, T, e, S) { dance(v, t, T, smooth(0, 0.35, S) * e, S); },
};
const DO_CHAO = {}, DE_PE = {}; // a pose no gramado, de onde ele se levanta, e a de base
// Braço esticado num rumo do mundo, fechado como quem segura o arco.
function mira(v, i, w, x, y, z) {
  const m = v.spine.matrixWorld.elements, l = Math.hypot(x, y, z) || 1, R = 0.56, sg = SG(i);
  aim(v, i, w, null, [m[12] + m[4] * SH_Y + m[8] * sg * SH_Z + x / l * R, m[13] + m[5] * SH_Y + m[9] * sg * SH_Z + y / l * R, m[14] + m[6] * SH_Y + m[10] * sg * SH_Z + z / l * R], [x, y, z], [0, -1, 0], [-0.4, -0.6, sg], 1, 1);
}

// Sentado no gramado, remando: joelhos e tronco dobram juntos, o remo vem ao peito.
function row(v, t, T, S, e) {
  const w = smooth(0, 0.42, S) * e, on = smooth(0.35, 0.65, S) * e, a = (T * 5.2) % TAU, q = 0.5 + 0.5 * Math.cos(a); // q: 1 à frente, 0 puxado
  t.lean = lerp(t.lean, lerp(0.22, -0.5, q), w); t.nod = lerp(t.nod, lerp(-0.05, 0.3, q), w);
  for (const k of ['twist', 'sway', 'abA', 'roll']) t[k] *= 1 - w;
  const lift = 0.12 * Math.max(bell(S / 0.42), v.p.celeb ? 0 : bell(e)), F = [0.4, 0.03, v.p.celeb ? 0 : lift, 0.12]; // (e: na vitrine também levanta tirando os pés do chão)
  placeFeet(v, t, w, lerp(0.5, 0.155, smooth(0.1, 0.42, S)), lerp(-0.12, -0.3, w), 0, F, F); pisa(v, F, F, 0.12, 0.28, S < 1 ? smooth(0.24, 0.42, t.fly) : 0); v.exato = true; // (sentado, a perna deitada não tem conta única: fica a da pose)
  both(t, w, 1.0, 0.8); t.abd = lerp(t.abd, 0.3, w);
  for (let i = 0; i < 2; i++) aim(v, i, on, v.spine, [lerp(0.2, 0.56, q), lerp(0.2, 0.3, q), SG(i) * 0.15], [0.35, 0.1, -SG(i)], [0.3, -1, 0], [-0.7, -0.3, SG(i)], 1.1, 1.05);
}

// Dancinha, 122 por minuto: passo de um lado para o outro com os braços alternados; depois o
// calcanhar vai à frente, um de cada vez, com os antebraços girando; e volta.
function dance(v, t, T, w, S) {
  if (!(w > 0.002)) return;
  const a = T * 6.4, s = Math.sin(a), c = Math.abs(Math.cos(a)), m = smooth(-0.35, 0.35, s) * 2 - 1; // m: lado do peso (-1 a 1)
  const B = v.p.celeb ? janela(S % 6, 2.6, 2.95, 5.6, 5.95) : 0, A = 1 - B, liftL = Math.max(0, s), liftR = Math.max(0, -s);
  t.sway = lerp(t.sway, -0.12 * m * A, w); t.twist = lerp(t.twist, 0.22 * m, w); t.roll = lerp(t.roll, -0.05 * m, w); t.lean = lerp(t.lean, -0.12 + 0.1 * B, w); t.yawP = lerp(t.yawP, 0, w);
  t.nod = lerp(t.nod, 0.12 + 0.08 * c, w); t.head = lerp(t.head, 0.25 * m * A, w); t.abA *= 1 - w;
  // Pé: [à frente, para fora, altura, ponta]. No B, o do lado livre estica com o calcanhar no chão.
  const pe = (up) => { const x = smooth(0.1, 0.55, up); return [lerp(0.02 + 0.08 * up * up, 0.3 * x, B), 0.13, lerp(0.13 * up, 0.075 * bell(up / 0.55) + 0.015 * x, B), lerp(-0.21 * up, 0.42 * x, B)]; };
  const L = pe(liftL), R = pe(liftR);
  placeFeet(v, t, w, v.locoH - 0.045 - 0.03 * (1 - c) - 0.02 * B, -0.03 * B, 0.055 * m, L, R); pisa(v, L, R); v.exato = true;
  both(t, w, 0.9, 1.5);
  for (let i = 0; i < 2; i++) {
    const q = 0.5 + 0.5 * SG(i) * m, g = a * 1.5 + (i ? Math.PI : 0); // g: os antebraços um em volta do outro
    aim(v, i, w, v.spine, [lerp(0.34, 0.33 + 0.085 * Math.cos(g), B), lerp(lerp(0.12, 0.52, q), 0.36 + 0.085 * Math.sin(g), B), SG(i) * lerp(lerp(0.24, 0.32, q), 0.06, B)],
      [0.6 * A, 0.9 * A + 0.1, -SG(i) * B], [-0.4 * B, 0, -SG(i) * (A + 0.05)], [-0.5, -0.5, SG(i)], lerp(0.7, 1.1, B), lerp(0.8, 1, B));
  }
}

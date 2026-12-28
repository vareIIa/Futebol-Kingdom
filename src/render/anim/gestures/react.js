// Reações ao lance: gol perdido, trave, defesa do goleiro, passe errado, falta
// (quem caiu, quem fez, quem pede cartão), agradecer, orientar a zaga.
//
// A simulação diz quem reage e a quê (p.mood, src/sim/moods.js) e acaba com a
// reação quando ele precisa jogar; aqui ela sai em ~0,15 s. O corpo vai como
// diferença por cima da locomoção (dá para reagir andando) e as mãos encostam de
// verdade (hands.js). Cada reação tem versões; p.moodK escolhe.
import { clamp } from '../../../sim/util.js';
import { lerp, smooth } from '../rig.js';
import { sample } from '../timeline.js';
import { placeFeet } from './feet.js';
import { aim } from './reach.js';
import { BATE } from '../../../sim/queda.js';
import { clapHands, onFace, onHead, onHip, onKnee, onThigh, openArms, pointTo, raised } from './hands.js';

const bell = (x) => Math.sin(Math.PI * clamp(x, 0, 1));
const SG = (i) => (i ? 1 : -1);
// Braço em repouso para o gesto partir dele (as mãos com destino mandam no resto).
const arm = (t, i, w, sh, el, tw = 0.35) => {
  const S = i ? 'R' : 'L';
  t['sh' + S] = lerp(t['sh' + S], sh, w); t['el' + S] = lerp(t['el' + S], el, w); t['tw' + S] = lerp(t['tw' + S], tw, w);
};
const both = (t, w, sh, el, tw) => { arm(t, 0, w, sh, el, tw); arm(t, 1, w, sh, el, tw); };
const shake = (T, w) => 0.28 * w * Math.sin(T * 7.5);

// ---------- frustração (quem finalizou, e mais leve em quem estava perto) ----------
export const LAMENT = [
  // Mãos na cabeça, olhando para onde a bola foi.
  (v, t, w, T, D) => {
    const a = lerp(0.9, 1.75, smooth(0.1, 0.6, T));
    both(t, w, 1.6, 1.6); onHead(v, 0, w, a, 0.055); onHead(v, 1, w, a, 0.055);
    t.nod += (0.2 - 0.45 * smooth(1.1, 1.6, T)) * w; t.lean += 0.07 * w; t.head += shake(T, w * smooth(1, 1.4, T)) * 0.6;
    face(v, 0.45, 0.7, 0.2, 0, w);
  },
  // Cobre o rosto com as duas mãos, curvado, e escorrega as mãos.
  (v, t, w, T, D) => {
    const s = smooth(0.8, D - 0.5, T);
    both(t, w, 1.1, 1.9, 0.6); onFace(v, 0, w, lerp(-0.02, -0.1, s), 0.038, 0.98); onFace(v, 1, w, lerp(-0.02, -0.1, s), 0.038, 0.98);
    t.nod -= (0.35 - 0.6 * s) * w; t.lean -= 0.2 * w * (1 - s); t.drop += 0.03 * w;
    face(v, 0.1, 0.2, 0.7, 0, w);
  },
  // Joga a cabeça para trás, braços largados, palmas para a frente, e solta o ar.
  (v, t, w, T, D) => {
    const b = smooth(D * 0.55, D * 0.8, T);
    both(t, w, lerp(-0.1, 0.05, b), 0.2, lerp(-0.7, 0.3, b)); t.abd = lerp(t.abd, lerp(0.34, 0.1, b), w); t.abA *= 1 - w;
    t.nod += lerp(0.55, -0.4, b) * w; t.lean += lerp(0.16, -0.08, b) * w; t.drop += 0.02 * w;
    face(v, 0.35, 0.5, 0.35, 0, w);
  },
  // Dobra o corpo, mãos nos joelhos, balança a cabeça.
  (v, t, w, T, D) => {
    bend(v, t, w); t.nod += lerp(-0.35, 0.3, smooth(D * 0.5, D * 0.7, T)) * w; t.head += shake(T, w * bell(T / (D * 0.75)));
    face(v, 0.2, 0.1, 0.6, 0, w);
  },
  // Soco no ar para baixo e mãos na cintura.
  (v, t, w, T, D) => {
    const u = smooth(0.12, 0.34, T) * (1 - smooth(0.36, 0.5, T)), hit = smooth(0.36, 0.48, T) * (1 - smooth(0.7, 1.0, T)), h = smooth(0.85, 1.25, T);
    arm(t, 1, w * (1 - h), lerp(lerp(0.3, 1.9, u), 0.35, hit), lerp(1.7, 0.5, hit)); t.abA = lerp(t.abA, 0.1, w);
    v.hands.fist[1] = Math.max(v.hands.fist[1], w * (1 - h)); v.hands.fist[0] = Math.max(v.hands.fist[0], w * (1 - h));
    t.lean -= (0.38 * hit - 0.08 * u) * w; t.drop += 0.09 * hit * w; t.twist += (0.2 * u - 0.25 * hit) * w; t.nod += (0.12 * u - 0.1 * hit - 0.2 * h) * w;
    if (h > 0) { hipsRest(t, w * h); onHip(v, 0, w * h); onHip(v, 1, w * h); }
    face(v, 0.6 * hit, 0, 0.8, 0, w);
  },
];
const hipsRest = (t, w) => { both(t, w, -0.3, 1.3, 1); t.abd = lerp(t.abd, 0.6, w); t.abA *= 1 - w; };
// Curvado, mãos nos joelhos (também a espera cansada, offball.js).
export function bend(v, t, w, k = 0) {
  t.lean -= (0.98 + 0.05 * k) * w; t.drop += 0.15 * w; t.fwdS -= 0.1 * w; t.nod += 0.42 * w; t.twist *= 1 - w; t.abA *= 1 - w;
  both(t, w, 1.0, 0.25, 0.2); t.abd = lerp(t.abd, 0.16, w);
  onKnee(v, 0, w); onKnee(v, 1, w);
}

// ---------- as reações ----------
const at = (v, t, p, w, max = 1.1) => { // vira a cabeça para o ponto de interesse
  const a = Math.atan2(p.moodZ - p.z, p.moodX - p.x) - p.facing, r = Math.atan2(Math.sin(a), Math.cos(a));
  t.head = lerp(t.head, clamp(r, -max, max), w); return r;
};
const M = {
  fora: (v, t, w, T, D, k) => LAMENT[k % 5](v, t, w, T, D),
  defesa: (v, t, w, T, D, k) => LAMENT[[0, 2, 4, 1, 3][k % 5]](v, t, w, T, D),
  // Na trave: mãos na cabeça na hora, e agacha.
  trave: (v, t, w, T, D, k) => {
    LAMENT[k & 1](v, t, w, T, D);
    const q = smooth(0.5, 0.95, T) * (1 - smooth(D - 0.75, D - 0.2, T)) * w; t.drop += 0.24 * q; t.lean -= 0.3 * q; t.nod += 0.15 * q;
  },
  lamenta: (v, t, w, T, D, k) => {
    const n = k % 4, i = k & 1;
    if (n === 0) { arm(t, i, w, 1.6, 1.6); onHead(v, i, w, 1.6, 0.03); t.nod -= 0.12 * w; t.head += shake(T, w) * 0.5; } // uma mão na cabeça
    else if (n === 1) { both(t, w, 0.9, 1.1); clapHands(v, w, 0.5 - 0.5 * Math.cos(T * 11.5), 0.2, 0.34); t.nod += 0.05 * w; } // segue o jogo: palmas
    else if (n === 2) { both(t, w, 0.7, 0.8); openArms(v, 0, w, 0.02); openArms(v, 1, w, 0.02); t.nod += 0.12 * w; t.sway += 0.04 * w; face(v, 0.4, 0.6, 0, 0, w); }
    else LAMENT[2](v, t, w * 0.7, T, D);
  },
  // Passe errado: mão para cima pedindo desculpa, tapa na coxa, ou mão no rosto.
  errei: (v, t, w, T, D, k) => {
    const i = v.style.hand > 0 ? 1 : 0, n = k % 3;
    if (n === 0) { arm(t, i, w, 2.2, 0.8); raised(v, i, w, 0.82, 0.24, 0.32); t.nod -= 0.12 * bell(T / 0.8) * w; at(v, t, v.p, w); }
    else if (n === 1) {
      const g = 0.16 * bell(T / 0.34) + 0.09 * bell((T - 0.42) / 0.3);
      both(t, w, 0.15, 0.7); onThigh(v, 0, w, 0, g); onThigh(v, 1, w, 0, g); t.nod -= 0.3 * w; t.lean -= 0.1 * w; t.head += shake(T, w); face(v, 0.2, 0, 0.7, 0, w);
    } else { arm(t, i, w, 1.3, 1.9); onFace(v, i, w, lerp(-0.02, -0.12, smooth(0.4, D - 0.3, T)), 0.01, 0.6); t.nod -= 0.2 * w; t.lean -= 0.06 * w; }
  },
  // Queria no pé (ou no espaço): braços abertos, ou aponta onde queria a bola.
  bronca: (v, t, w, T, D, k) => {
    const i = v.style.hand > 0 ? 1 : 0;
    if (k & 1) { both(t, w, 0.8, 0.8); openArms(v, 0, w, 0.12 + 0.03 * Math.sin(T * 9)); openArms(v, 1, w, 0.12 + 0.03 * Math.sin(T * 9)); }
    else { arm(t, i, w, 0.8, 0.6); const a = v.p.facing + SG(i) * 0.35, j = 0.1 * Math.max(0, Math.sin(T * 9)); pointTo(v, i, w, Math.cos(a), -0.75 + j, Math.sin(a), -1, 0, 0.5); }
    at(v, t, v.p, w); t.nod += 0.05 * w; face(v, 0.5, 0.3, 0.4, 0, w);
  },
  // Valeu o passe: palmas no alto, ou aponta para quem deu.
  valeu: (v, t, w, T, D, k) => {
    const r = at(v, t, v.p, w);
    if (k & 1) { both(t, w, 2.0, 1.0); clapHands(v, w, 0.5 - 0.5 * Math.cos(T * 12), 0.7, 0.36); t.nod += 0.06 * w; }
    else {
      const i = r > 0 ? 1 : 0, dx = v.p.moodX - v.p.x, dz = v.p.moodZ - v.p.z, d = Math.hypot(dx, dz) || 1;
      arm(t, i, w, 1.2, 0.7); pointTo(v, i, w, dx / d, 0.1 + 0.05 * Math.sin(T * 8), dz / d, -1, 0, 0.49); t.twist -= SG(i) * 0.12 * w; t.nod -= 0.1 * bell((T - 0.5) / 0.4) * w;
    }
    face(v, 0.1, 0.3, 0, 0.7, w);
  },
  // O passe dele entrou bem: sem parar de correr, um gesto curto.
  boa: (v, t, w, T, D, k) => {
    const p = v.p, i = v.style.hand > 0 ? 1 : 0, n = k % 5, dx = p.moodX - p.x, dz = p.moodZ - p.z, d = Math.hypot(dx, dz) || 1;
    if (n === 0) { both(t, w, 0.9, 1.15); clapHands(v, w, 0.5 - 0.5 * Math.cos(T * 13), 0.24, 0.36); } // duas palmas
    else if (n === 1) { const g = Math.max(0, Math.sin((T - 0.2) * 9)); arm(t, i, w, 0.5 + 0.35 * g, 1.8, 0.3); v.hands.fist[i] = Math.max(v.hands.fist[i], w); t.lean -= 0.05 * g * w; t.nod -= 0.1 * g * w; } // punho curto
    else if (n === 2) { const r = at(v, t, p, 0), j = Math.abs(r) < 0.3 ? i : r > 0 ? 1 : 0; arm(t, j, w, 1.1, 0.7); pointTo(v, j, w, dx / d, 0.04 + 0.06 * Math.sin(T * 8), dz / d, -1, 0, 0.48); } // aponta quem recebeu
    else if (n === 3) { arm(t, i, w, 1.7, 0.9); raised(v, i, w, 0.62, 0.34, 0.3); t.nod += 0.05 * w; } // palma erguida: isso!
    else { t.nod -= 0.16 * Math.max(0, Math.sin((T - 0.15) * 10)) * w; arm(t, i, w * 0.7, 0.35, 1.2); } // só acena com a cabeça
    at(v, t, p, 0.8 * w); face(v, 0.15, 0.3, 0, 0.6, w);
  },
  // Fez a falta: "nem encostei".
  reclama: (v, t, w, T, D, k) => {
    const n = k % 3, j = 0.05 * Math.sin(T * 8.5);
    if (n === 0) { both(t, w, 0.8, 0.8); openArms(v, 0, w, 0.16 + j); openArms(v, 1, w, 0.16 + j); t.head += shake(T, w) * 0.8; t.lean += 0.05 * w; }
    else if (n === 1) { both(t, w, 1.0, 1.3, 0.6); clapHands(v, w, 0, 0.22 + 0.6 * j, 0.33); t.lean -= 0.12 * w; t.nod += 0.12 * w; } // mãos juntas, implorando
    else { both(t, w, 0.7, 1.2); raised(v, 0, w, 0.5 + 0.2 * j, 0.3, 0.24); raised(v, 1, w, 0.5 + 0.2 * j, 0.3, 0.24); t.lean += 0.08 * w; t.head += shake(T, w) * 0.5; } // mãos para cima
    at(v, t, v.p, w * 0.5); face(v, 0.6, 0.6, 0.2, 0, w);
  },
  // Pede cartão: braço no alto, a mão balança o cartão que não existe.
  cartao: (v, t, w, T, D, k) => {
    const i = v.style.hand > 0 ? 1 : 0, j = 0.05 * Math.sin(T * 15);
    arm(t, i, w, 2.4, 0.6); aim(v, i, w, v.spine, [0.22 + j, 0.9, SG(i) * 0.3], [0.2 + 3 * j, 1, 0], [0, 0, -SG(i)], [0.3, -0.3, SG(i)], 0.6, 0.9);
    t.nod += 0.15 * w; at(v, t, v.p, w * 0.6); t.lean -= 0.05 * w; face(v, 0.7, 0.2, 0.7, 0, w);
  },
  // Calma: palmas para baixo, subindo e descendo.
  calma: (v, t, w, T) => {
    const y = 0.02 + 0.045 * Math.sin(T * 7);
    both(t, w, 0.6, 0.9); for (let i = 0; i < 2; i++) aim(v, i, w, v.spine, [0.4, y, SG(i) * 0.26], [1, 0.12, SG(i) * 0.2], [0, -1, 0], [-0.4, -0.6, SG(i)], 0.05, 0.08);
    at(v, t, v.p, w * 0.7); t.nod += 0.04 * w;
  },
  // Levou cartão: mãos na cabeça, ou vira o rosto com as mãos na cintura.
  levou: (v, t, w, T, D, k) => {
    if (k % 3 === 0) LAMENT[0](v, t, w, T, D);
    else if (k % 3 === 1) M.reclama(v, t, w, T, D, 0);
    else { hipsRest(t, w); onHip(v, 0, w); onHip(v, 1, w); t.nod -= 0.3 * w; t.head += (0.6 * smooth(0.4, 0.9, T) + shake(T, 0.6)) * w; }
  },
  // Impedido: abre os braços, depois mão na cintura.
  impedido: (v, t, w, T, D, k) => {
    const h = smooth(D * 0.5, D * 0.7, T), i = k & 1;
    both(t, w * (1 - h), 0.8, 0.8); openArms(v, i, w * (1 - h), 0.18); openArms(v, 1 - i, w, lerp(0.18, 0.0, h));
    if (h > 0) { arm(t, i, w * h, -0.3, 1.3, 1); onHip(v, i, w * h, 0, 1); }
    t.nod += lerp(0.15, -0.2, h) * w; t.head += shake(T, w * h); face(v, 0.4, 0.5, 0.3, 0, w);
  },
  braco: (v, t, w) => { const i = v.style.hand > 0 ? 1 : 0; arm(t, i, w, 2.6, 0.2); raised(v, i, w, 1.02, 0.08, 0.32); t.nod += 0.06 * w; face(v, 0.6, 0.4, 0, 0, w); },
  // Passou o perigo: sopra, limpa a testa; ou bate palma para o goleiro.
  alivio: (v, t, w, T, D, k) => {
    const i = k & 1;
    if (k % 3 === 0) { arm(t, i, w, 1.3, 1.9); onFace(v, i, w, -0.02, lerp(0.05, -0.05, smooth(0.35, D - 0.4, T)), 0.5); t.nod += 0.06 * w; }
    else if (k % 3 === 1) { both(t, w, 0.9, 1.1); clapHands(v, w, 0.5 - 0.5 * Math.cos(T * 11), 0.22, 0.34); at(v, t, v.p, w); }
    else LAMENT[2](v, t, w * 0.6, T, D);
    face(v, 0.35, 0.3, 0, 0.2, w);
  },
  // Goleiro: palmas, "sai!" e aponta quem marcar.
  comanda: (v, t, w, T, D, k) => {
    const a = w * (1 - smooth(1.0, 1.25, T)), b = w * smooth(1.05, 1.35, T), i = k & 1, s = SG(i);
    if (a > 0) { both(t, a, 0.9, 1.1); clapHands(v, a, 0.5 - 0.5 * Math.cos(T * 12), 0.2, 0.36); }
    if (b > 0) {
      const an = v.p.facing + s * lerp(0.35, 0.8, smooth(1.7, 1.95, T)), j = 0.12 * Math.max(0, Math.sin(T * 10));
      arm(t, i, b, 1.2, 0.5); pointTo(v, i, b, Math.cos(an), j - 0.04, Math.sin(an), -1, 1, 0.51); t.twist -= s * 0.15 * b; t.head += s * 0.45 * b;
    }
    t.lean -= 0.06 * w; t.drop += 0.02 * w; face(v, 0.8 * Math.max(0, Math.sin(T * 5)), 0.2, 0.5, 0, w);
  },
  // Pronto para a saída: base firme, tronco à frente, na ponta dos pés; uns quicam, outros balançam de lado.
  pronto: (v, t, w, T, D, k) => {
    const b = Math.sin(v.clock * (k ? 6.2 : 9.5) + v.p.id), u = v.p.hum ? 0.7 : 1;
    both(t, w, 0.1, 0.8, 0.4); t.abd += 0.06 * w; t.drop += (0.045 + (k === 1 ? 0.004 : 0.011) * b) * w * u; t.lean -= 0.13 * w * u; t.nod += 0.09 * w;
    if (k === 1) { t.shift += 0.028 * b * w; t.sway += 0.03 * b * w; }
    t.shL += 0.05 * b * w; t.shR -= 0.05 * b * w;
  },
  // Sentiu: anda curvado com a mão na coxa.
  sentiu: (v, t, w, T, D, k) => {
    const i = k & 1; arm(t, i, w, 0.4, 0.4); onKnee(v, i, w); t.lean -= 0.5 * w; t.sway -= SG(i) * 0.12 * w; t.drop += 0.06 * w; t.nod += 0.1 * w; face(v, 0.2, 0, 0.8, 0, w);
  },
};

// Sofreu a falta: a perna é varrida, cai sentado apoiando as mãos atrás, segura a
// canela, recolhe os pés e levanta com a mão no joelho. Chamada no fim do solve
// (view.js): fixa a altura do quadril (t.fly) e leva os pés por cinemática inversa.
// h: altura do quadril · sx: quadril à frente da raiz · fA/yA e fB/yB: tornozelos
// (A dobra, B estica) · bk: mãos no chão atrás · hold: mãos na canela · up: no joelho.
const FALL = {
  w: [[0, 0], [0.12, 1], [2.2, 1], [2.5, 0]],
  h: [[0, 0.86], [0.1, 0.84], [0.25, 0.6], [0.4, 0.2], [0.46, 0.15], [0.54, 0.175], [0.62, 0.155], [1.5, 0.155], [1.72, 0.34], [1.92, 0.5], [2.3, 0.84]],
  sx: [[0, 0], [0.25, -0.12], [0.42, -0.3], [1.5, -0.3], [1.75, -0.1], [1.95, -0.02], [2.3, 0]],
  fA: [[0, 0], [0.2, 0.3], [0.42, 0.3], [0.7, 0.2], [1.5, 0.17], [1.9, 0.12], [2.3, 0.05]],
  yA: [[0, 0], [0.2, 0.14], [0.42, 0.07], [0.6, 0.015], [1.5, 0.015], [1.72, 0]],
  fB: [[0, 0], [0.2, 0.35], [0.42, 0.5], [1.45, 0.5], [1.65, 0.25], [1.82, 0.02], [2.3, -0.05]],
  yB: [[0, 0], [0.2, 0.22], [0.42, 0.1], [0.6, 0.035], [1.45, 0.035], [1.6, 0.09], [1.82, 0]],
  lean: [[0, 0], [0.1, -0.22], [0.28, 0.12], [0.42, 0.34], [0.6, 0.12], [0.85, -0.36], [1.45, -0.3], [1.72, -0.78], [1.95, -0.62], [2.3, -0.1]],
  nod: [[0, 0], [0.15, 0.3], [0.42, -0.15], [0.7, 0.2], [0.9, 0.05], [1.15, 0.4], [1.45, 0.25], [1.75, 0.45], [2.3, 0.05]],
};
export function fallPose(v, t) {
  const p = v.p;
  if (p.mood === 'caiu') cai(v, t, p.moodT, p.moodK & 1, 1);
}
// Bateu na bola e o apoio escorregou (queda.js): a mesma queda, sem dor. As mãos ficam atrás
// até a hora de levantar.
export function sentado(v, t, T, p) {
  const S = p.quedaS, a = 0.62 * BATE / 0.46;
  const f = T < a ? T * 0.46 / BATE : T < S ? lerp(0.62, 1.5, (T - a) / (S - a)) : lerp(1.5, 2.5, clamp((T - S) / (p.quedaF - S), 0, 1));
  cai(v, t, f, p.quedaL > 0 ? 1 : 0, 0, 0.62 * (1 - smooth(0.02, 0.5, T)));
}
// i: a perna que dobra (0 esquerda) · dor: segura a canela, faz careta · alto: quanto a outra
// ainda vem pelo alto (m).
export function cai(v, t, T, i, dor, alto = 0) {
  const p = v.p, S = (n) => sample(FALL[n], T), w = clamp(S('w'), 0, 1);
  const sx = S('sx') * w;
  t.lean = lerp(t.lean, S('lean') + 0.05 * Math.sin(T * 6.5) * smooth(0.8, 1, T) * (1 - smooth(1.3, 1.5, T)), w);
  t.nod = lerp(t.nod, S('nod'), w); t.head *= 1 - 0.6 * w;
  for (const k of ['twist', 'sway', 'abA', 'roll']) t[k] *= 1 - w;
  t.roll += SG(i) * 0.1 * bell(T / 0.45);
  // Sentado, a perna esticada apoia o calcanhar (ponta para cima); levantando, a sola.
  const tip = 0.35 * bell(T / 0.4), A = [S('fA'), 0.04, Math.max(0, S('yA')), tip];
  const B = [S('fB') + 0.2 * alto, -0.02, Math.max(0, S('yB')) + alto, tip + 0.95 * smooth(0.25, 0.5, T) * (1 - smooth(1.4, 1.62, T))];
  placeFeet(v, t, w, S('h'), sx, 0, i ? B : A, i ? A : B);
  // Braços: abrem na queda, apoiam atrás, seguram a canela, empurram o joelho.
  const bk = smooth(0.12, 0.36, T) * (1 - smooth(dor ? 0.62 : 1.5, dor ? 0.82 : 1.66, T)), hold = dor * smooth(0.7, 0.95, T) * (1 - smooth(1.38, 1.55, T)), up = smooth(1.55, 1.75, T) * (1 - smooth(2.1, 2.3, T));
  both(t, w, 0.7, 0.5, 0.2); t.abd = lerp(t.abd, 0.35, w);
  const leg = i ? v.legR : v.legL, sg = SG(i), c = Math.cos(p.facing), s = Math.sin(p.facing), x0 = v.root.position.x, z0 = v.root.position.z;
  for (let j = 0; j < 2 && bk > 0; j++) {
    const f = sx - 0.24, r = SG(j) * 0.3;
    aim(v, j, bk, null, [x0 + f * c - r * s, 0.02, z0 + f * s + r * c], [-0.5 * c - SG(j) * 0.8 * s, 0, -0.5 * s + SG(j) * 0.8 * c], [0, -1, 0], [-0.6, 0.1, SG(j)], 0.05, 0.1);
  }
  if (hold > 0) {
    aim(v, i, hold, leg.knee, [0.05, -0.13, sg * 0.03], [-0.15, -0.6, -sg], [-1, 0, -sg * 0.3], [0, 0.1, sg], 0.5, 0.6);
    aim(v, 1 - i, hold, leg.knee, [0.05, -0.24, -sg * 0.03], [-0.15, -0.35, sg], [-1, 0, sg * 0.3], [0, 0.1, -sg], 0.5, 0.6);
  }
  if (up > 0) { onKnee(v, i, up); onKnee(v, 1 - i, up * smooth(1.8, 1.95, T)); }
  if (dor) face(v, 0.5 * (1 - smooth(1.2, 1.5, T)), 0.1, 1, 0, w);
}

// Perdeu a bola em pé e segue no embalo: as pernas continuam correndo, o tronco passa
// delas, os braços se abrem (um mais alto) e em um ou dois passos ele se recompõe.
// Tudo por cima da corrida: parado quase não aparece.
// lado: +1 cai para a direita; sem ele, para o lado em que foi empurrado, escolhido uma vez.
export function tropeco(v, t, ka, lado = 0) {
  const R = v.trop || (v.trop = { id: -1, s: 1 }), p = v.p, l = p.az * Math.cos(p.facing) - p.ax * Math.sin(p.facing);
  if (!lado && R.id !== v.actStart) { R.id = v.actStart; R.s = Math.abs(l) > 2 ? Math.sign(l) : p.id & 1 ? 1 : -1; }
  const s = lado || R.s, k = 0.45 + 0.55 * smooth(1, 5, v.sp);
  const e = smooth(0, 0.3, ka) * (1 - smooth(0.42, 1, ka)) * k, volta = bell((ka - 0.5) * 2) * k; // vai, e volta um pouco além
  t.lean += -0.27 * e + 0.05 * volta; t.roll += s * 0.1 * e; t.sway += s * 0.08 * e; t.twist -= s * 0.2 * e;
  t.drop += 0.06 * e; t.nod += 0.16 * e;
  const alto = s > 0 ? 0 : 1; // sobe o braço do lado contrário ao da queda
  for (let i = 0; i < 2; i++) { const S = i ? 'R' : 'L'; t['sh' + S] += (i === alto ? 0.75 : 0.3) * e; t['el' + S] = lerp(t['el' + S], 0.7, 0.7 * e); t['tw' + S] -= 0.3 * e; }
  t.abd += 0.26 * e; t.abA += (alto ? -0.12 : 0.12) * e;
  face(v, 0.5, 0.4, 0.3, 0, e);
}

function face(v, open, raise, frown, smile, w) {
  const X = v.exprS; X.open = open * w; X.raise = raise * w; X.frown = frown * w; X.smile = smile * w; X.on = Math.max(X.on, w);
}

// free: sem bola e sem gesto. Devolve o peso (as esperas saem).
export function reactPose(v, t, dt, free) {
  const p = v.p, R = v.rct || (v.rct = { name: '', w: 0, T: 0, D: 1, k: 0 });
  const on = M[p.mood] && free;
  if (on && (p.mood !== R.name || p.moodT < R.T - 0.1)) {
    if (R.w < 0.02) { R.name = p.mood; R.k = p.moodK; R.w = 0; } // (a anterior ainda saindo: espera)
  }
  const same = on && p.mood === R.name;
  if (same) { R.T = p.moodT; R.D = p.moodDur; } else R.T += dt;
  const e = same ? smooth(0.05, 0.4, R.T) * (1 - smooth(R.D - 0.42, R.D, R.T)) : 0;
  R.w += (e - R.w) * (1 - Math.exp(-(e > R.w ? 22 : 13) * dt));
  if (R.w < 0.004 && !same) { R.w = 0; R.name = ''; return 0; }
  // (Correndo forte, quem manda nos braços é a corrida: a reação fica no rosto e na cabeça.)
  M[R.name](v, t, R.w * (1 - 0.92 * smooth(3.4, 5.2, v.sp)), R.T, R.D, R.k);
  return R.w;
}

// O que o boneco da vitrine faz sozinho além de esperar: experimenta a chuteira que acabou de
// trocar, olha a camisa nova, mostra os dois lados do rosto, estica quando fica mais alto,
// aquece, respira fundo. Quem pede é a tela (showcase.gesto) ou o sorteio da pose (menu.js).
//
// Cada reação: d segundos; f(S, v, M, w, u, t, i) muda o corpo em pé (S, de menu.js).
//   w: peso com entrada e saída · u: 0 a 1 · t: segundos · i: mão ou pé que trabalha.
//   foot: mexe os pés (o peso não troca de perna no meio) · livre: precisa de um pé sem peso;
//   duas: usa as duas mãos (com a bola no braço não dá).
import { clamp } from '../../../sim/util.js';
import { FOOT, TOE, lerp, smooth } from '../rig.js';
import { sample } from '../timeline.js';
import { aim, torsoPt } from './reach.js';
import { onChest, onSleeve } from './hands.js';

const SG = (i) => (i ? 1 : -1), bell = (x) => Math.sin(Math.PI * clamp(x, 0, 1));
const T0 = { on: null, p: [0, 0, 0], n: [0, 0, 0] };
// Altura do tornozelo com o pé na ponta (p < 0) ou no calcanhar (p > 0).
const alturaPe = (p) => (p < 0 ? FOOT - TOE * Math.sin(p) - 0.045 * (1 - Math.cos(p)) : FOOT * Math.cos(p) + 0.045 * Math.sin(p));
const pe = (M, i) => (M['re' + i] || (M['re' + i] = {}));
// Olhar para a câmera no fim do gesto, contente com o que viu.
const gostou = (M, k) => { M.expr.smile = Math.max(M.expr.smile, 0.12 + 0.5 * k); M.expr.raise = Math.max(M.expr.raise, 0.35 * k); };

// Larga o que as mãos faziam na pose (cintura, braços cruzados) e deixa os braços caírem, na medida k.
function soltos(S, v, k, a = 0, b = 1) {
  for (let j = a; j <= b; j++) { v.hands.goal[j][0].w *= 1 - k; S.sh[j] = lerp(S.sh[j], 0.03, k); S.ab[j] = lerp(S.ab[j], 0.15, k); S.tw[j] = lerp(S.tw[j], 0.16, k); S.el[j] = lerp(S.el[j], 0.26, k); }
}

export const REACOES = {
  // Põe o pé à frente no calcanhar, gira a ponta para um lado e para o outro olhando, bate a sola e volta.
  chuteira: { d: 3.3, foot: true, livre: true, f(S, v, M, w, u, t, i) {
    const sg = SG(i), F = M.foot[i], o = pe(M, i), vai = smooth(0, 0.17, u) * (1 - smooth(0.84, 1, u)), ar = bell(u / 0.17) * (u < 0.17) + bell((u - 0.84) / 0.16) * (u > 0.84);
    const p = sample([[0, 0], [0.12, 0.05], [0.2, 0.5], [0.62, 0.46], [0.68, 0.06], [0.73, 0.34], [0.78, 0.04], [0.86, 0], [1, 0]], u);
    const y = sample([[0, 0.1], [0.2, 0.15], [0.33, 0.78], [0.46, 0.7], [0.58, -0.2], [0.66, 0.05], [1, 0.2]], u);
    o.f = lerp(F.f, 0.265, vai); o.s = lerp(F.s, sg * 0.15, vai); o.yaw = lerp(F.yaw, y, vai); o.pitch = p * vai; o.y = alturaPe(o.pitch) + 0.055 * ar;
    S.over[i] = o; M.wsGoal = i ? -1 : 1; M.wsNext = Math.max(M.wsNext, 1.2);
    const olha = w * smooth(0.06, 0.22, u) * (1 - smooth(0.70, 0.84, u)), fim = smooth(0.76, 0.88, u) * (1 - smooth(0.94, 1, u));
    S.fwdS -= 0.035 * vai; S.lean -= 0.10 * olha; S.drop += 0.025 * vai; S.gazeNod -= 0.62 * olha; S.head += sg * (0.16 + 0.22 * (y - 0.2)) * olha; S.tilt += sg * 0.10 * olha;
    S.twist -= sg * 0.10 * olha; S.sh[i] -= 0.10 * olha; S.sh[1 - i] += 0.14 * olha; S.ab[i] += 0.12 * olha; S.ab[1 - i] += 0.08 * olha; S.el[1 - i] += 0.2 * olha;
    gostou(M, fim);
  } },
  // Pega a camisa pelos lados, puxa o pano para longe do peito duas vezes, solta e estufa.
  camisa: { d: 3.0, duas: true, f(S, v, M, w, u) {
    const pega = w * smooth(0, 0.16, u) * (1 - smooth(0.58, 0.74, u)), puxa = 0.030 * (bell((u - 0.18) / 0.18) + bell((u - 0.38) / 0.18)), fim = smooth(0.62, 0.78, u) * (1 - smooth(0.92, 1, u));
    for (let j = 0; j < 2; j++) {
      const sg = SG(j); torsoPt(v, 1.245, 0.62, sg, T0);
      aim(v, j, pega, T0.on, [T0.p[0] + 0.012 + puxa, T0.p[1] - 0.006 * (puxa / 0.03), T0.p[2]], [-0.25, -0.55, -sg * 0.75], [-0.75, 0, -sg * 0.5], [-0.15, -0.6, sg], 1.15, 1.05, 1);
      S.sh[j] += 0.3 * pega; S.el[j] += 0.9 * pega; S.ab[j] += 0.18 * pega;
    }
    S.gazeNod -= 0.55 * pega; S.lean -= 0.05 * pega; S.lean += 0.055 * fim; S.nod += 0.05 * fim; S.tilt += 0.05 * Math.sin(u * 14) * pega; gostou(M, fim);
  } },
  // Bate no escudo com a mão aberta e olha para a câmera.
  escudo: { d: 2.0, f(S, v, M, w, u, t) {
    const k = 0.075 * Math.abs(Math.cos(clamp((t - 0.25) * 6.2, 0, 3 * Math.PI))) * (1 - smooth(0.72, 0.8, u)) * smooth(0, 0.1, u);
    M.oiOlha = true; onChest(v, 1, w, -1, t > 0.25 && t < 1.77 ? k : 0.02 * (1 - w), 0, 1); S.sh[1] += 0.6 * w; S.el[1] += 1.5 * w; S.lean += 0.045 * w; S.twist += 0.06 * w; S.nod += 0.05 * w; gostou(M, w);
  } },
  // Mostra um lado do rosto, depois o outro; os olhos ficam na câmera, como no espelho.
  perfil: { d: 3.6, f(S, v, M, w, u, t, i) {
    const a = sample([[0, 0], [0.18, 1], [0.38, 0.94], [0.62, -1], [0.82, -0.92], [1, 0]], u), sg = SG(i);
    S.head += sg * 0.52 * a; S.tilt += sg * 0.07 * a; S.nod += 0.05 * Math.abs(a); S.twist -= sg * 0.07 * a; S.shift += sg * 0.008 * a; M.espelho = w; M.expr.smile = 0.12 + 0.12 * w; M.expr.raise = Math.max(M.expr.raise, 0.18 * Math.abs(a));
  } },
  // Passa a mão no queixo, de um lado e do outro, de cabeça um pouco erguida.
  barba: { d: 2.6, f(S, v, M, w, u, t, i) {
    const sg = SG(i), k = Math.sin((u - 0.15) * 9.5) * bell(u);
    soltos(S, v, w, i, i); aim(v, i, w, v.head, [0.078 - 0.006 * Math.abs(k), -0.168, sg * 0.020 * k], [0.30, 0.42, -sg * 0.85], [-0.62, 0.78, 0], [0.45, -1, sg * 0.45], 0.42, 0.42, 1); S.sh[i] += 0.55 * w; S.el[i] += 1.1 * w;
    S.nod += 0.09 * w; S.head -= sg * 0.20 * k * w; S.tilt += sg * 0.06 * w; M.espelho = w; M.expr.raise = 0.25 * w; M.expr.frown = 0.12 * w;
  } },
  // Cresce: sobe na ponta dos pés, estica o corpo inteiro e assenta, com o joelho cedendo.
  estica: { d: 1.9, foot: true, f(S, v, M, w, u) {
    const k = sample([[0, 0], [0.1, -0.15], [0.34, 1], [0.6, 1], [0.76, 0], [1, 0]], u) * w, sobe = Math.max(0, k), cede = bell((u - 0.72) / 0.2) * (u > 0.72 ? 1 : 0) + Math.max(0, -k) * 2;
    M.wsGoal = 0; M.wsNext = Math.max(M.wsNext, 1); soltos(S, v, w); M.oiOlha = true;
    for (let j = 0; j < 2; j++) {
      const F = M.foot[j], o = pe(M, j), p = -0.52 * sobe, sl = TOE * (1 - Math.cos(p)) - 0.045 * Math.sin(p);
      o.f = F.f + sl * Math.cos(F.yaw); o.s = F.s + SG(j) * sl * Math.sin(F.yaw); o.yaw = F.yaw; o.pitch = p; o.y = alturaPe(p); S.over[j] = o;
      S.ab[j] -= 0.05 * sobe; S.el[j] = lerp(S.el[j], 0.06, sobe); S.fist[j] = lerp(S.fist[j], 0.02, sobe);
    }
    S.lean = lerp(S.lean, 0.03, sobe); S.nod += 0.10 * sobe; S.drop += 0.035 * cede; S.gazeNod += 0.05 * sobe; gostou(M, sobe);
  } },
  // Sente o porte: roda os ombros para trás, fecha os punhos e estufa; depois sacode os braços.
  porte: { d: 2.6, f(S, v, M, w, u, t) {
    const k = w * smooth(0, 0.25, u) * (1 - smooth(0.52, 0.66, u)), sac = bell((u - 0.62) / 0.36) * (u > 0.62 ? 1 : 0);
    soltos(S, v, w);
    for (let j = 0; j < 2; j++) { const s = Math.sin(t * 21 + j * 2); S.sh[j] += -0.22 * k + 0.05 * s * sac; S.ab[j] += 0.20 * k + 0.05 * sac + 0.03 * s * sac; S.el[j] += 0.62 * k + 0.10 * s * sac; S.tw[j] += 0.25 * k; S.fist[j] = lerp(S.fist[j], 1.05, k); }
    S.lean += 0.06 * k; S.nod -= 0.05 * k; M.expr.frown = 0.35 * k; gostou(M, sac);
  } },
  // Polegares para o nome nas costas.
  nome: { d: 2.6, duas: true, f(S, v, M, w, u, t) {
    const b = 0.014 * Math.sin(t * 9) * bell(u), q = smooth(0.10, 0.27, u) * (1 - smooth(0.76, 0.92, u)); // (sobe pela frente do ombro e só então vai para trás)
    for (let j = 0; j < 2; j++) { const sg = SG(j); aim(v, j, w, v.spine, [lerp(0.17, -0.035 - b, q), lerp(0.36, 0.475 + b, q), sg * lerp(0.29, 0.235, q)], [lerp(-0.15, -0.72, q), lerp(0.95, 0.18, q), -sg * lerp(0.25, 0.62, q)], [lerp(-0.7, 0, q), -0.3, -sg], [0.35, lerp(-0.4, 0.25, q), sg], 1.15, 1.1, 1); S.sh[j] += 1.1 * w; S.ab[j] += 0.7 * w; S.el[j] += 1.6 * w; }
    S.lean += 0.03 * w; S.nod += 0.03 * w; gostou(M, w);
  } },
  // Olha o pulso, gira a mão e ajusta com a outra.
  pulso: { d: 2.8, duas: true, f(S, v, M, w, u, t, i) {
    const o = 1 - i, sg = SG(o), g = 0.35 * Math.sin(t * 3.2) * bell(u);
    aim(v, o, w, v.spine, [0.30, 0.185, sg * 0.045], [0.35, 0.45, -sg * 0.8], [-0.45 + g, -0.75, sg * 0.1], [-0.15, -1, sg * 0.75], 0.25, 0.3, 1);
    const pega = w * smooth(0.22, 0.4, u) * (1 - smooth(0.74, 0.9, u));
    aim(v, i, pega, (o ? v.armR : v.armL).skin[1], [0.045, -0.225 + 0.010 * Math.sin(t * 9), sg * 0.016], [0.1, 0.12, sg], [-1, 0, -0.1 * sg], [0.05, -1, -sg * 0.7], 0.85, 0.8, 2);
    S.sh[i] += 0.4 * pega; S.el[i] += 1.1 * pega; S.gazeNod -= 0.42 * w; S.head += sg * 0.05 * w; S.lean -= 0.03 * w;
  } },
  // Puxa a barra da manga e confere o ombro.
  manga: { d: 2.2, f(S, v, M, w, u, t, i) {
    const o = 1 - i, sg = SG(o), tug = 0.014 * Math.sin(t * 9) * bell(u * 1.2 - 0.1);
    soltos(S, v, w, o, o); S.sh[o] += 0.24 * w; S.ab[o] += 0.08 * w; S.el[o] += 0.35 * w; onSleeve(v, i, w, tug, 1); S.sh[i] += 0.6 * w; S.el[i] += 1.2 * w;
    S.head += sg * 0.58 * w; S.nod -= 0.26 * w; S.tilt += sg * 0.08 * w; S.twist += sg * 0.10 * w; S.sway += sg * 0.02 * w;
  } },
  // Cumprimenta: assenta o peso na outra perna, ergue o queixo e acena com a cabeça.
  oi: { d: 1.5, f(S, v, M, w, u) {
    if (u < 0.05 && !M.oi) { M.oi = true; M.wsNext = 0; } else if (u > 0.5) M.oi = false;
    S.nod += sample([[0, 0], [0.2, 0.12], [0.42, -0.10], [0.62, 0.03], [1, 0]], u); S.lean += 0.02 * w; S.tilt += 0.06 * bell(u) * SG(M.ws > 0 ? 1 : 0); M.oiOlha = true; gostou(M, w);
  } },

  // ----- as do sorteio -----
  // Pulinhos de aquecimento na ponta dos pés, braços soltos.
  pulinhos: { d: 2.3, foot: true, f(S, v, M, w, u, t) {
    const n = 4, x = clamp((u - 0.1) / 0.8, 0, 1) * n, h = x > 0 && x < n ? Math.abs(Math.sin(Math.PI * x)) : 0, k = w * smooth(0, 0.1, u) * (1 - smooth(0.9, 1, u)), cai = k * (1 - h);
    M.wsGoal = 0; M.wsNext = Math.max(M.wsNext, 0.8); soltos(S, v, w);
    for (let j = 0; j < 2; j++) {
      const F = M.foot[j], o = pe(M, j), p = -(0.30 + 0.30 * h) * k, sl = TOE * (1 - Math.cos(p)) - 0.045 * Math.sin(p);
      o.f = F.f + sl * Math.cos(F.yaw); o.s = F.s + SG(j) * sl * Math.sin(F.yaw); o.yaw = F.yaw; o.pitch = p; o.y = alturaPe(p) + 0.048 * h * k; S.over[j] = o;
      S.el[j] += 0.5 * k; S.sh[j] += (0.10 + 0.05 * Math.sin(Math.PI * x + 0.6 + j * 0.4)) * k; S.ab[j] += (0.05 + 0.05 * h) * k;
    }
    S.drop += 0.040 * cai * (u > 0.08 ? 1 : 0) + 0.008 * k; S.lean -= 0.02 * k; S.nod -= 0.02 * cai;
  } },
  // Enche o peito, segura e solta.
  suspiro: { d: 3.4, f(S, v, M, w, u) {
    const k = sample([[0, 0], [0.38, 1], [0.48, 1], [0.86, -0.25], [1, 0]], u) * w;
    S.lean += 0.045 * k; S.nod += 0.055 * k; for (let j = 0; j < 2; j++) { S.ab[j] += 0.07 * k; S.sh[j] -= 0.05 * k; S.el[j] += 0.05 * k; } S.drop += 0.006 * Math.max(0, -k) * 4; M.expr.open = 0.10 * bell((u - 0.5) / 0.4) * (u > 0.5 ? 1 : 0);
  } },
  // Sorri para a câmera e inclina a cabeça.
  sorriso: { d: 2.6, f(S, v, M, w, u, t, i) { M.oiOlha = true; M.expr.smile = lerp(0.12, 0.75, w); M.expr.raise = 0.22 * w; S.tilt += SG(i) * 0.075 * w; S.nod += 0.035 * w; S.head += SG(i) * 0.05 * w; } },
  // Olha em volta: um lado, o outro, com o tronco indo atrás.
  volta: { d: 3.8, f(S, v, M, w, u, t, i) {
    const a = sample([[0, 0], [0.16, 1], [0.4, 0.9], [0.6, -0.8], [0.82, -0.7], [1, 0]], u), sg = SG(i); M.gzBias = sg * 0.75 * a || 0; S.twist -= sg * 0.16 * a; S.shift += sg * 0.01 * a;
  } },
  // Roda os braços soltos para trás, um depois do outro.
  bracos: { d: 3.0, f(S, v, M, w, u) {
    soltos(S, v, w);
    for (let j = 0; j < 2; j++) { const x = clamp((u - 0.06 - 0.10 * j) / 0.78, 0, 1), a = 2 * Math.PI * 1.5 * x, k = smooth(0, 0.12, x) * (1 - smooth(0.88, 1, x)); S.sh[j] += (0.34 * Math.sin(a) + 0.05) * k; S.ab[j] += (0.30 + 0.24 * Math.cos(a)) * k; S.el[j] += (0.65 + 0.2 * Math.cos(a)) * k; }
    S.nod -= 0.03 * w; S.lean += 0.02 * w;
  } },
  // Pisca devagar, desvia os olhos e volta: para o rosto de perto não congelar.
  olhar: { d: 2.4, f(S, v, M, w, u, t, i) { const a = sample([[0, 0], [0.18, 1], [0.55, 0.85], [0.74, 0], [1, 0]], u); M.gzBias = SG(i) * 0.42 * a || 0; S.tilt -= SG(i) * 0.04 * a; M.expr.raise = 0.16 * bell(u); } },
};

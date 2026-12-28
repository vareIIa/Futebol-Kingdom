// Aquecimento antes do apito: pula, corre no lugar, alonga coxa, posterior e virilha,
// solta os braços, amarra a chuteira, põe o pé na bola.
//
// A simulação diz qual (p.aquece), de que lado (p.aqLado) e há quanto tempo (p.moodT de
// p.moodDur): src/sim/saida.js. Aqui o gesto manda no corpo inteiro: a altura do quadril é a
// que ele pede (t.fly) e cada pé vai a um ponto do gramado (v.footAt), saindo de onde estava
// pisando e devolvido à espera onde ficou. Pé que não trabalha não sai do lugar.
//
// Medidas em metros a partir da raiz: f para a frente, s para a direita, y acima do gramado.
import { BALL, SIM_DT } from '../../../config.js';
import { clamp, lerpAngle } from '../../../sim/util.js';
import { FOOT, LMAX, SHIN, THIGH, TOE, legIK, lerp, smooth } from '../rig.js';
import { aim } from './reach.js';
import { clapHands, noGramado, onHip, raised } from './hands.js';

const TAU = Math.PI * 2, IK = { th: 0, kn: 0, hx: 0 };
const ACABA = 0.45; // em quanto tempo se desfaz o que é interrompido (s)
const SG = (i) => (i ? 1 : -1);
const bell = (x) => Math.sin(Math.PI * clamp(x, 0, 1));
// 0 → 1 → 0: entra em [a, b], sai em [c, d].
const janela = (T, a, b, c, d) => smooth(a, b, T) * (1 - smooth(c, d, T));
const arm = (t, i, w, sh, el, tw = 0.35) => {
  const S = i ? 'R' : 'L';
  t['sh' + S] = lerp(t['sh' + S], sh, w); t['el' + S] = lerp(t['el' + S], el, w); t['tw' + S] = lerp(t['tw' + S], tw, w);
};
const both = (t, w, sh, el, tw) => { arm(t, 0, w, sh, el, tw); arm(t, 1, w, sh, el, tw); };
// Só um braço aberto para o lado.
const abre = (t, i, w, a) => { t.abd += 0.5 * a * w; t.abA += (i ? -0.5 : 0.5) * a * w; };
const hipsRest = (t, w) => { both(t, w, -0.3, 1.3, 1); t.abd = lerp(t.abd, 0.6, w); t.abA *= 1 - w; };
const solto = (v, w, k = -0.1) => { const F = v.hands.fist; F[0] = lerp(F[0], k, w); F[1] = lerp(F[1], k, w); };

// Curva por pontos [t, valor, velocidade]. Entre a saída do chão e a volta, com as velocidades
// da queda livre, a cúbica é a própria parábola.
function curva(T, K) {
  if (T <= K[0][0]) return K[0][1];
  let i = 0; while (i < K.length - 1 && T > K[i + 1][0]) i++;
  if (i === K.length - 1) return K[i][1];
  const [a, p, u] = K[i], [b, q, r] = K[i + 1], h = b - a, x = (T - a) / h, x2 = x * x, x3 = x2 * x;
  return (2 * x3 - 3 * x2 + 1) * p + (x3 - 2 * x2 + x) * h * u + (3 * x2 - 2 * x3) * q + (x3 - x2) * h * r;
}

// ---------- o corpo do gesto ----------
// C: H o quadril de quem está parado e h onde ele está agora (altura), sx e sz quanto ele foi para a
// frente e para a direita; pe[i] = { f, s, y, an (ponta para cima, rad) e, com a perna no ar, os ângulos
// dela (th, kn, hx, como na pose) e quanto valem (a) }; N[i]: onde cada pé fica parado; bf e bs: a bola.
const novoPe = () => ({ f: 0, s: 0, y: 0, an: 0, a: 0, th: 0, kn: 0, hx: 0 });
const C = { H: 0.9, h: 0, sx: 0, sz: 0, bf: 0, bs: 0, N: null, pe: [novoPe(), novoPe()] };
// Na ponta do pé: o calcanhar sobe com a ponta no chão.
const ponta = (i, a) => { const F = C.pe[i]; F.an -= a; F.y += TOE * Math.sin(a); };
// Passo do pé i para (f, s), começando em t0.
function passo(i, T, t0, f, s, d = 0.28) {
  const u = clamp((T - t0) / d, 0, 1), F = C.pe[i];
  if (u <= 0) return;
  const e = u * u * (3 - 2 * u), k = Math.min(1, Math.hypot(f - F.f, s - F.s) / 0.12);
  F.f = lerp(F.f, f, e); F.s = lerp(F.s, s, e);
  if (u < 1) { F.y += 0.07 * k * Math.sin(Math.PI * u); F.an -= 0.12 * k * Math.sin(Math.PI * u); }
}
const volta = (i, T, t0, d) => passo(i, T, t0, C.N[i].f, C.N[i].s, d);
// O peso vai para a perna i (k de 0 a 1).
const peso = (i, k) => { C.sz = lerp(C.sz, C.pe[i].s * 0.82, k); C.sx = lerp(C.sx, C.pe[i].f, k); };
// A perna i sai do chão pelos ângulos (coxa th, joelho kn, abertura hx), e não em linha reta; a (0 a 1)
// é o quanto; arco: quanto a coxa vem à frente no meio do caminho, para o pé subir e descer no lugar.
// (Com o pé na altura do quadril, o ponto dele não diz para que lado o joelho aponta.)
function dobra(i, a, th, kn, hx = 0.03, arco = 0) {
  const F = C.pe[i];
  F.a = Math.max(F.a, a);
  if (!(a > 0)) return;
  legIK(IK, F.f - C.sx, SG(i) * (F.s - C.sz) - 0.1, FOOT + F.y, C.h, 0, 0, false);
  const c = F.th = lerp(IK.th, th, a) + 4 * arco * a * (1 - a), j = F.kn = lerp(IK.kn, kn, a), b = THIGH * Math.cos(c) + SHIN * Math.cos(c + j);
  F.hx = lerp(IK.hx, hx, a);
  F.f = C.sx + THIGH * Math.sin(c) + SHIN * Math.sin(c + j); F.s = C.sz + SG(i) * (0.1 + b * Math.sin(F.hx));
  F.y = Math.max(C.h - FOOT - b * Math.cos(F.hx), 0.05 * smooth(0, 0.08, a)); // (descola antes de ir)
}
// Saltos com os dois pés, cada um [sai, quanto tempo no ar]: antes, entre eles e no fim o corpo cede;
// sai e pousa na ponta. Devolve em que ponto do voo está (0 a 1), ou -1 no chão.
function salta(T, S, prep, fundo, fim) {
  const K = [[0, 0, 0], [prep, -fundo, 0]]; let u = -1, p = 0;
  S.forEach(([t0, ar], i) => {
    const v = 4.905 * ar, n = S[i + 1], x = (T - t0) / ar;
    K.push([t0, 0.05, v], [t0 + ar, 0.05, -v], [n ? (t0 + ar + n[0]) / 2 : t0 + ar + 0.17, -fundo * (n ? 0.75 : 0.65), 0]);
    if (x > 0 && x < 1) u = x;
    p = Math.max(p, x <= 0 ? smooth(t0 - 0.13, t0, T) : x >= 1 ? 1 - smooth(t0 + ar, t0 + ar + 0.1, T) : 1);
  });
  K.push([fim, 0, 0]);
  C.h += curva(T, K);
  for (const F of C.pe) { F.an -= 0.3 * p + (u > 0 ? 0.25 * Math.sin(Math.PI * u) : 0); F.y += TOE * Math.sin(0.3 * p) + (u > 0 ? C.h - C.H - 0.05 : 0); }
  return u;
}
const segura = (v, i, w, on, y, z) => { const g = SG(i); aim(v, i, w, on, [0.055, y, g * z], [-0.1, -0.35, -g], [-1, 0, -g * 0.3], [0, 0.1, g], 0.55, 0.6); };

// (v, t, w, T, D, i): w com entrada e saída, i a perna ou o braço que trabalha.
const G = {
  // Pulinhos na ponta dos pés; metade deles troca o apoio, como boxeador.
  pulinho(v, t, w, T, D) {
    const n = Math.max(2, Math.round((D - 0.45) / 0.4)), P = (D - 0.45) / n, no = 0.44 * P, ar = P - no, x = T - 0.2, vel = 4.905 * ar, troca = v.p.id % 2;
    const u = clamp(x - Math.floor(x / P) * P, 0, P), a = x > 0 && x < n * P ? smooth(0, P * 0.8, x) * smooth(n * P, (n - 1) * P, x) : 0;
    const z = u < no ? -vel * no / Math.PI * Math.sin(Math.PI * u / no) : (u - no) * (vel - 4.905 * (u - no)), voo = u < no ? 0 : (u - no) / ar;
    C.h += (0.045 + z) * a;
    for (let j = 0; j < 2; j++) {
      const F = C.pe[j], fora = troca ? smooth(0.12, 0.9, 0.5 - 0.5 * Math.cos(Math.PI * ((x - no / 2) / P - j))) : 0;
      ponta(j, a * 0.24); F.an -= a * 0.3 * bell(voo);
      F.y += a * ((voo > 0 ? z + 0.015 * bell(voo) : 0) + 0.05 * fora); F.f -= 0.07 * a * fora;
    }
    const s = Math.sin(TAU * x / P);
    both(t, w, 0.12, 0.62); t.abd += 0.12 * w; t.shL += 0.1 * s * a; t.shR += (troca ? -0.1 : 0.1) * s * a; t.elL += 0.12 * s * a; t.elR += 0.12 * s * a;
    t.lean -= 0.05 * w; t.nod += 0.05 * w; solto(v, w);
  },
  // Dois saltos com os joelhos no alto.
  salto(v, t, w, T, D) {
    const u = salta(T, [[0.56, 0.43], [1.34, 0.42]], 0.32, 0.23, D - 0.1), k = u > 0 ? Math.sin(Math.PI * clamp((u - 0.02) / 0.9, 0, 1)) ** 2 : 0;
    for (let j = 0; j < 2; j++) dobra(j, k, 1.25, -1.85);
    // Braços: vão para trás na descida, jogam o corpo para cima e buscam os joelhos.
    const tras = janela(T, 0.05, 0.3, 0.36, 0.52) + 0.8 * janela(T, 0.98, 1.16, 1.2, 1.32), sobe = janela(T, 0.42, 0.6, 0.7, 0.98) + janela(T, 1.26, 1.4, 1.5, 1.76);
    both(t, w, 0.15 - 1.0 * tras + 1.25 * sobe, 0.45 + 0.75 * sobe); t.abd += 0.12 * w;
    t.lean -= (0.5 * tras + 0.12 * sobe + 0.34 * janela(T, 1.74, 1.92, 1.94, D)) * w; t.nod += (0.28 * tras + 0.05) * w;
  },
  // Corre no lugar, joelhos altos.
  corre(v, t, w, T, D) {
    const a = janela(T, 0.1, 0.5, D - 0.55, D - 0.12), q = TAU * 1.55 * Math.max(0, T - 0.1);
    C.h += (0.015 + 0.02 * Math.cos(2 * q)) * a;
    let dif = 0;
    for (let j = 0; j < 2; j++) {
      const l = a * smooth(0, 1, Math.sin(q + (j ? Math.PI : 0)));
      ponta(j, 0.16 * a); dobra(j, l, 1.42, -1.75, 0); C.pe[j].an -= 0.2 * l;
      dif += SG(j) * l;
    }
    C.sz -= 0.03 * dif;
    // Braço de um lado com a perna do outro.
    arm(t, 0, w * a, 0.25 + 0.75 * dif, 1.6, 0.25); arm(t, 1, w * a, 0.25 - 0.75 * dif, 1.6, 0.25);
    t.lean -= 0.09 * a * w; t.twist += 0.14 * dif * w; t.nod += 0.05 * w; solto(v, a * w, 0.55);
  },
  // Coxa: calcanhar no glúteo, a mão segura o pé, o outro braço equilibra.
  coxa(v, t, w, T, D, i) {
    const o = 1 - i, a = janela(T, 0.2, 0.75, D - 0.75, D - 0.2), m = janela(T, 0.5, 0.85, D - 0.85, D - 0.55), leg = i ? v.legR : v.legL, g = SG(i);
    peso(o, janela(T, 0, 0.45, D - 0.45, D));
    dobra(i, a, -0.1, -2.72, 0.02, 0.4); C.pe[i].an -= 3.9 * a * smooth(0.1, 0.8, a); // (a ponta segue a canela: o peito do pé fica para trás)
    arm(t, i, w * a, -0.55, 0.12); aim(v, i, w * m, leg.ankle, [0.1, 0.035, 0], [0.35, 0, -g], [0, -1, 0], [-1, 0.1, g * 0.4], 0.8, 0.8);
    arm(t, o, w * a, 0.12, 0.3); abre(t, o, w * a, 1.05 + 0.06 * Math.sin(T * 5.1));
    t.sway += SG(o) * (0.02 + 0.02 * Math.sin(T * 3.7)) * a * w; t.lean -= 0.04 * a * w;
  },
  // Abraça um joelho e depois o outro.
  joelho(v, t, w, T, D, i) {
    const meio = D / 2;
    for (const [j, t0, t1] of [[i, 0.05, meio + 0.08], [1 - i, meio - 0.08, D - 0.05]]) {
      const a = janela(T, t0 + 0.1, t0 + 0.5, t1 - 0.5, t1 - 0.12), m = janela(T, t0 + 0.34, t0 + 0.54, t1 - 0.54, t1 - 0.36);
      if (!(a > 0)) continue;
      const leg = j ? v.legR : v.legL;
      peso(1 - j, Math.min(1, 1.3 * a));
      C.h += 0.02 * a; ponta(1 - j, 0.12 * a);
      dobra(j, a, 2.05, -2.3, 0); C.pe[j].an -= 0.25 * a;
      both(t, w * a, 0.85, 1.0); segura(v, 0, w * m, leg.knee, -0.085, 0.04); segura(v, 1, w * m, leg.knee, -0.085, 0.04);
      t.lean -= 0.1 * a * w; t.nod += 0.08 * a * w;
    }
  },
  // Posterior: um calcanhar à frente, ponta para cima, e o tronco desce até o pé.
  posterior(v, t, w, T, D, i) {
    const a = janela(T, 0.4, 1.05, D - 0.95, D - 0.38), F = C.pe[i], leg = i ? v.legR : v.legL, b = 0.03 * Math.sin(T * 4.4);
    passo(i, T, 0.06, 0.38, SG(i) * 0.12, 0.34); volta(i, T, D - 0.36, 0.32);
    const chao = janela(T, 0.34, 0.55, D - 0.55, D - 0.36); // apoiado no calcanhar
    F.an += 0.42 * chao; F.y += 0.015 * chao;
    C.h -= (0.17 + b) * a; C.sx -= 0.15 * a;
    t.lean = lerp(t.lean, -1.4 - b, a * w); t.nod += 0.3 * a * w; t.twist *= 1 - a * w;
    both(t, w * a, 1.35, 0.15);
    for (let j = 0; j < 2; j++) aim(v, j, w * smooth(0.55, 1, a), leg.knee, [0.052, -0.26 + 0.04 * j, SG(j) * 0.03], [0.15, -1, -SG(j) * 0.25], [-1, 0, -SG(j) * 0.4], [-0.2, 0.2, SG(j)], 0.45, 0.4);
  },
  // Virilha: abre a base, desce sobre uma perna e passa por baixo para a outra.
  afundo(v, t, w, T, D, i) {
    const o = 1 - i;
    passo(i, T, 0.04, 0, SG(i) * 0.52); passo(o, T, 0.28, 0, SG(o) * 0.48);
    volta(o, T, D - 0.56, 0.26); volta(i, T, D - 0.3, 0.26);
    const a = janela(T, 0.4, 0.95, D - 1.0, D - 0.5), L = smooth(D * 0.5 - 0.3, D * 0.5 + 0.3, T), lado = SG(i) * (1 - 2 * L);
    C.sz = 0.33 * lado * a; C.h -= (0.29 - 0.05 * bell(L)) * a; C.sx -= 0.09 * a;
    // A perna esticada apoia na beirada de dentro do pé.
    for (let j = 0; j < 2; j++) C.pe[j].y += 0.022 * a * Math.max(0, -SG(j) * lado);
    t.lean -= 0.42 * a * w; t.nod += 0.3 * a * w; t.sway -= 0.1 * lado * a * w;
    // As mãos juntas à frente equilibram.
    both(t, w * a, 1.0, 1.0); clapHands(v, w * a, 0, 0.3 + 0.02 * Math.sin(T * 3), 0.36);
  },
  // Gira o tronco de um lado para o outro, cotovelos abertos.
  tronco(v, t, w, T, D, i) {
    passo(0, T, 0.02, 0, -0.2, 0.22); passo(1, T, 0.22, 0, 0.2, 0.22);
    volta(0, T, D - 0.44, 0.2); volta(1, T, D - 0.23, 0.2);
    const a = janela(T, 0.15, 0.5, D - 0.6, D - 0.2), g = SG(i) * Math.sin(TAU * Math.max(0, T - 0.3) / 1.12);
    t.twist += 0.78 * g * a * w; C.sz += 0.03 * g * a; C.h -= 0.025 * a; t.sway += 0.05 * g * a * w; t.head *= 1 - 0.5 * a * w;
    both(t, w * a, 1.1, 1.8);
    for (let j = 0; j < 2; j++) { const s = SG(j); aim(v, j, w * a, v.spine, [0.24, 0.36 + 0.03 * s, s * 0.05], [0.15, 0, -s], [-0.1, -1, 0], [0, 0.25, s], 0.5, 0.5); }
  },
  // Braços: abre atrás e cruza no peito, trocando o de cima.
  bracos(v, t, w, T, D) {
    const a = janela(T, 0.05, 0.4, D - 0.45, D - 0.05), n = Math.max(1, Math.round((D - 0.4) / 0.66)), P = (D - 0.4) / n, x = (T - 0.2) / P;
    const k = 0.5 - 0.5 * Math.cos(TAU * x), alto = Math.sin(Math.PI * x), c = Math.cos(Math.PI * k), q = Math.sin(Math.PI * k);
    both(t, w * a, 1.2, 0.3); t.abd = lerp(t.abd, 1.0, a * w * (1 - k));
    for (let j = 0; j < 2; j++) {
      const s = SG(j);
      aim(v, j, w * a, v.spine, [lerp(-0.12, 0.23, k) + 0.24 * q, 0.44 + 0.05 * s * alto * k, s * lerp(0.7, -0.2, k)], [q, 0.05, s * c], [c, 0, -s * q], [-0.4 * (1 - k), -0.5, s], 0.1, 0.15);
    }
    t.lean += (0.07 * (1 - k) - 0.05 * k) * a * w; t.nod += (0.12 * (1 - k) - 0.1 * k) * a * w; C.h -= 0.02 * k * a;
  },
  // Um braço atravessado no peito, o outro puxa.
  ombro(v, t, w, T, D, i) {
    const o = 1 - i, g = SG(i), a = janela(T, 0.05, 0.5, D - 0.55, D - 0.1), m = janela(T, 0.3, 0.65, D - 0.6, D - 0.3), b = 0.015 * Math.sin(T * 3.4);
    arm(t, i, w * a, 1.35, 0.1); arm(t, o, w * a, 1.1, 1.9);
    aim(v, i, w * a, v.spine, [0.23, 0.43, -g * (0.34 + b)], [0.12, 0, -g], [-1, 0, 0], [0.3, -0.35, g], 0.15, 0.2);
    aim(v, o, w * m, v.spine, [0.33, 0.45, -g * 0.02], [-0.15, 0.95, g * 0.3], [-1, 0, 0], [0.3, -1, -g * 0.35], 0.35, 0.4);
    t.twist += g * 0.14 * a * w; t.head += g * 0.3 * a * w; t.sway -= g * 0.03 * a * w;
  },
  // Balança uma perna solta para a frente e para trás.
  pendulo(v, t, w, T, D, i) {
    const o = 1 - i, a = janela(T, 0.15, 0.6, D - 0.65, D - 0.18), q = Math.sin(TAU * Math.max(0, T - 0.25) / 0.92), F = C.pe[i];
    peso(o, janela(T, 0, 0.35, D - 0.4, D)); C.h += 0.012 * a;
    dobra(i, a, 0.24 + 0.72 * q, -0.8 - 0.12 * Math.cos(TAU * Math.max(0, T - 0.25) / 0.92), 0.03); F.an += (0.3 * q - 0.1) * a;
    arm(t, o, w * a, 0.75 * q, 0.35); arm(t, i, w * a, -0.45 * q, 0.35); t.abd += 0.32 * a * w;
    t.lean += (0.05 - 0.1 * q) * a * w; t.twist += SG(i) * 0.1 * q * a * w; t.nod -= 0.05 * a * w;
  },
  // Sacode uma perna, depois a outra, com os braços largados.
  solta(v, t, w, T, D, i) {
    const h = D / 2, z = Math.sin(T * 41);
    for (const [j, t0] of [[i, 0], [1 - i, h]]) {
      const x = T - t0, a = janela(x, 0.06, 0.28, h - 0.3, h - 0.05);
      if (!(a > 0)) continue;
      peso(1 - j, a); dobra(j, a, 0.74 + 0.03 * z, -1.25 + 0.1 * Math.sin(T * 41 + 1), 0.04); C.pe[j].an += (0.22 * z - 0.35) * a;
    }
    const y = Math.sin(T * 34); both(t, w, 0.08, 0.3); t.abd += 0.16 * w;
    t.elL += 0.16 * y * w; t.elR -= 0.16 * y * w; t.twL += 0.5 * y * w; t.twR -= 0.5 * y * w; t.nod -= 0.12 * w; solto(v, w, -0.2);
  },
  // Mãos na cintura, a cabeça dá a volta.
  pescoco(v, t, w, T, D, i) {
    const b = Math.sin(v.clock * 1.7), q = SG(i) * TAU * smooth(0.25, D - 0.25, T), r = janela(T, 0.15, 0.55, D - 0.6, D - 0.2);
    hipsRest(t, w); onHip(v, 0, w, b); onHip(v, 1, w, b);
    t.head = lerp(t.head, 0.6 * Math.sin(q), r * w); t.nod = lerp(t.nod, 0.08 - 0.42 * Math.cos(q), r * w); t.sway += 0.05 * Math.sin(q) * r * w; C.sz += 0.025 * Math.sin(q) * r;
  },
  // Ajoelha e amarra a chuteira.
  chuteira(v, t, w, T, D, i) {
    const o = 1 - i, a = janela(T, 0.32, 0.9, D - 1.05, D - 0.45), F = C.pe[o], leg = i ? v.legR : v.legL;
    passo(o, T, 0.05, -0.44, SG(o) * 0.13, 0.32); passo(i, T, 0.36, 0.12, SG(i) * 0.075, 0.24); volta(i, T, D - 0.6, 0.24); volta(o, T, D - 0.36, 0.3);
    const j = 0.95 * smooth(0.12, 0.7, a); // o joelho de trás no gramado, o pé dele na ponta
    F.an -= j; F.y += TOE * Math.sin(j) - 0.045 * (1 - Math.cos(j));
    C.h = lerp(C.h, 0.49, a); C.sx = lerp(C.sx, -0.06, a);
    t.lean = lerp(t.lean, -1.32, a * w); t.nod += 0.12 * a * w; t.twist *= 1 - a * w; t.head *= 1 - a * w;
    both(t, w * a, 1.1, 0.5);
    const m = smooth(0.7, 1, a) * w, x = Math.sin(T * 9), y = Math.sin(T * 6.3);
    for (let k = 0; k < 2; k++) { const s = SG(k); aim(v, k, m, leg.ankle, [0.05 + 0.012 * x * s, 0.14 + 0.02 * Math.max(0, y), s * (0.03 + 0.022 * Math.max(0, y))], [0.6, -0.6, -s * 0.7], [-0.2, -0.7, -s * 0.6], [-0.3, 0.3, s], 0.7, 0.8); }
  },
  // Chama o time: palmas, primeiro no peito e depois no alto.
  palmas(v, t, w, T, D) {
    const k = smooth(D * 0.42, D * 0.62, T), a = 0.5 - 0.5 * Math.cos(T * 13);
    both(t, w, lerp(0.9, 2.2, k), 1.05); clapHands(v, w, a, lerp(0.22, 0.88, k), lerp(0.36, 0.28, k)); t.nod += (0.05 + 0.06 * a) * w; C.h += 0.012 * a * k;
    const X = v.exprS, o = 0.7 * Math.max(0, Math.sin(T * 7)); X.open = o * w; X.raise = 0.3 * w; X.on = Math.max(X.on, w);
  },
  // Goleiro: encosta as mãos no gramado e salta com os braços no alto.
  toca(v, t, w, T, D) {
    const t0 = 0.96, ar = 0.46, a = janela(T, 0.05, 0.42, 0.62, 0.9), alto = janela(T, 0.84, 1.04, 1.34, 1.68);
    for (let j = 0; j < 2; j++) C.pe[j].s *= 1 + 0.25 * a;
    const u = salta(T, [[t0, ar]], 0.48, 0.41, D - 0.1);
    for (let j = 0; j < 2; j++) { ponta(j, 0.35 * smooth(0.4, 1, a)); if (u > 0) dobra(j, 0.5 * Math.sin(Math.PI * u) ** 2, -0.15, -0.8); }
    t.lean -= (1.25 * a + 0.3 * janela(T, t0 + ar, t0 + ar + 0.16, t0 + ar + 0.2, D)) * w; t.nod += (0.6 * a + 0.3 * alto) * w;
    both(t, w * a, 1.2, 0.2);
    for (let j = 0; j < 2; j++) { noGramado(v, j, w * smooth(0.6, 1, a), 0.32, SG(j) * 0.2, [-0.2, 0.2, 1]); arm(t, j, w * alto, 2.8, 0.1); raised(v, j, w * alto, 1.06, 0.1, 0.2); }
  },
  // Goleiro: bate uma luva na outra e assenta a palma no punho.
  luvas(v, t, w, T, D, i) {
    const k = smooth(D * 0.5, D * 0.66, T), o = 1 - i, q = Math.max(0, Math.sin(T * 12.5)) ** 2;
    both(t, w, 0.9, 1.15); clapHands(v, w, 0.5 - 0.5 * Math.cos(T * 12), 0.18, 0.36);
    aim(v, o, w * k, v.spine, [0.36, 0.22, SG(o) * 0.05], [0.35, 0.9, SG(i) * 0.3], [0, 0, SG(i)], [-0.3, -0.8, SG(o)], 0.25, 0.3, 1);
    aim(v, i, w * k, v.spine, [0.35, 0.22, SG(i) * (0.03 + 0.17 * q)], [0.8, 0.2, -SG(i) * 0.6], [0, -1, 0], [-0.4, -0.5, SG(i)], 1.15, 1.05, 1);
    C.h -= 0.03 * w + 0.012 * Math.sin(T * 12) * w; t.lean -= 0.08 * w; t.nod += 0.05 * w;
  },
  // Quem vai sair: a sola em cima da bola, mãos na cintura, olhando o campo.
  bola(v, t, w, T, D, i) {
    const o = 1 - i, a = janela(T, 0.12, 0.6, D - 0.62, D - 0.15), F = C.pe[i], b = Math.sin(v.clock * 1.6);
    peso(o, janela(T, 0, 0.45, D - 0.45, D));
    F.f = lerp(F.f, C.bf - 0.07, a); F.s = lerp(F.s, C.bs + SG(i) * 0.01, a); F.y += (2 * BALL.radius + 0.002) * a + 0.05 * bell(a); F.an += 0.04 * a;
    hipsRest(t, w * a); onHip(v, 0, w * a, b); onHip(v, 1, w * a, b);
    t.head = lerp(t.head, 0.55 * Math.sin(T * 1.7), a * w); t.nod += 0.1 * a * w;
  },
};

// Os pés partem de onde estão, mesmo no meio de um passinho; N é onde cada um fica.
function comeca(v, p, yaw) {
  const R = v.root.position, c = Math.cos(yaw), s = Math.sin(yaw), W = v.ankW, lim = p.role === 'GK' ? 0.3 : 0.2;
  const de = [0, 1].map((i) => {
    const x = W ? W[i].x - R.x : 0, z = W ? W[i].z - R.z : 0;
    return W ? { f: x * c + z * s, s: z * c - x * s, y: Math.max(0, W[i].y - FOOT) } : { f: 0, s: SG(i) * 0.13, y: 0 };
  });
  return { g: p.aquece, lado: p.aqLado, T: 0, D: p.moodDur, fim: 0, h0: v.body.position.y, de, N: de.map((P, i) => ({ f: clamp(P.f, -0.12, 0.12), s: SG(i) * clamp(SG(i) * P.s, 0.09, lim) })) };
}

// Chamada no fim do solve (view.js).
export function aquecePose(v, t, dt) {
  const p = v.p, on = p.mood === 'aquece' && p.action === 'none' && !(p.kickT > 0), yaw = lerpAngle(p.pFacing, p.facing, v.alpha);
  let A = v.aq;
  if (on && (!A || A.g !== p.aquece || p.moodT < A.T - 0.1)) A = v.aq = comeca(v, p, yaw);
  if (!A) return;
  // (O relógio do gesto anda com a mistura do quadro: a 144 Hz, o salto não treme.)
  if (on) A.T = Math.max(0, p.moodT + (v.alpha - 1) * SIM_DT); else A.T += dt;
  // Com pressa (o apito adiantado), ele acaba antes do fim: desfaz de onde estiver, um pé por vez.
  const T = A.T;
  if (!A.fim) A.fim = on ? (p.moodDur < A.D - 0.01 ? p.moodDur : 0) : T < A.D - 0.05 ? T + ACABA : 0;
  const cedo = A.fim ? 1 - (A.fim - T) / ACABA : 0;
  // (O quadril fica na altura dele neste quadro: a espera só conta com os pés no seguinte.)
  if (T >= A.D - 1e-4 || cedo >= 1 || p.speed > 0.6) { v.aq = null; v.releaseFeet(); t.fly = v.locoH - t.drop; return; }
  v.idleMode = 0; v.idleT = Math.max(v.idleT, 0.6); // (e volta para a espera com o peso nas duas pernas)
  const w = smooth(0, 0.2, T) * (1 - smooth(A.D - 0.2, A.D, T)) * (1 - smooth(0, 1, cedo));

  const R = v.root.position, c = Math.cos(yaw), s = Math.sin(yaw), b = v.ballRef;
  C.H = C.h = v.locoH; C.N = A.N; C.sx = (A.N[0].f + A.N[1].f) / 2; C.sz = (A.N[0].s + A.N[1].s) / 2;
  if (b) { const x = b.x - R.x, z = b.z - R.z; C.bf = x * c + z * s; C.bs = z * c - x * s; }
  for (let i = 0; i < 2; i++) { const F = C.pe[i], k = smooth(0, 0.2, T); F.f = lerp(A.de[i].f, A.N[i].f, k); F.s = lerp(A.de[i].s, A.N[i].s, k); F.y = A.de[i].y * (1 - k); F.an = F.a = 0; }
  G[A.g](v, t, w, T, A.D, A.lado);
  if (cedo > 0) for (let i = 0; i < 2; i++) {
    const F = C.pe[i], N = A.N[i], u = clamp((cedo - (i === A.lado ? 0 : 0.42)) / 0.58, 0, 1), k = u * u * (3 - 2 * u), y = 0.05 * Math.min(1, Math.hypot(F.f - N.f, F.s - N.s) / 0.12) * Math.sin(Math.PI * u);
    F.f = lerp(F.f, N.f, k); F.s = lerp(F.s, N.s, k); F.y = lerp(F.y, 0, k) + y; F.an *= 1 - k; F.a *= 1 - k;
  }

  // O quadril: onde o gesto o quer, sem passar do que as pernas alcançam. (A que dobra no ar não o
  // segura.)
  for (const F of C.pe) { const d = Math.hypot(F.f - C.sx, Math.max(0, Math.abs(F.s - C.sz) - 0.1)); C.h = Math.min(C.h, FOOT + F.y + 0.2 * F.a + Math.sqrt(Math.max(0.05, LMAX * LMAX - d * d))); }
  t.fly = lerp(lerp(A.h0, v.locoH - t.drop, smooth(0, 0.3, T)), C.h, w); t.drop *= 1 - w;
  t.fwdS = lerp(t.fwdS, C.sx, w); t.shift = lerp(t.shift, C.sz, w);
  for (let i = 0; i < 2; i++) {
    const F = C.pe[i], K = i ? 'R' : 'L', g = SG(i);
    legIK(IK, F.f - t.fwdS, g * (F.s - t.shift) - 0.1, FOOT + F.y, t.fly, t.lean * 0.4, t.roll, i === 1);
    t['th' + K] = lerp(IK.th, F.th - t.lean * 0.4, F.a); t['kn' + K] = lerp(IK.kn, F.kn, F.a); t['hx' + K] = lerp(IK.hx, F.hx + g * t.roll, F.a);
    t['an' + K] = lerp(t['an' + K], F.an, w); t['am' + K] *= 1 - w;
    const X = v.footAt[i]; X.x = R.x + F.f * c - F.s * s; X.z = R.z + F.f * s + F.s * c; X.y = FOOT + F.y; X.w = 1 - F.a;
  }
}

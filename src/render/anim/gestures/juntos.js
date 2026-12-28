// Comemoração do gol em dupla e em grupo: toca aqui, peitada, pular nas costas e o abraço de todos.
// A simulação (celebration-mates.js) leva os corpos ao lugar e à hora: S (celebS) é o tempo até o
// encontro (negativo) e depois dele, o mesmo para todos os que participam, e as mãos vão ao ponto em
// que os dois se encostam.
//
// JUNTO[gesto](v, t, T, e, S), como em festejos.js.
import { FESTA } from '../../../config.js';
import { clamp } from '../../../sim/util.js';
import { GESTOS } from '../../../sim/festa.js';
import { lerp, smooth } from '../rig.js';
import { aim, toSpine } from './reach.js';
import { openArms } from './hands.js';
import { placeFeet } from './feet.js';
import { REG, VIEWS, bearing, longe, touchBody } from './outros.js';
import { arm, both, face, fistUp, fists, noAr, vida } from './festejos.js';

const G = 9.81;
const bell = (x) => Math.sin(Math.PI * clamp(x, 0, 1));
const SG = (i) => (i ? 1 : -1);
const janela = (x, a, b, c, d) => smooth(a, b, x) * (1 - smooth(c, d, x));
// Choque que passa pelo corpo, uma vez, quando S cruza o instante x.
const passou = (v, S, x) => !!v.fe && v.fe.antes < x && S >= x;

// Ponto da mão num caminho de paradas [quando, x, y, z, dedos, palma, dobra], na coluna.
function caminho(v, i, w, S, P) {
  let k = 0; while (k < P.length - 2 && S > P[k + 1][0]) k++;
  const A = P[k], B = P[k + 1], u = smooth(A[0], B[0], S), m = (a, b) => a + (b - a) * u, m3 = (a, b) => [m(a[0], b[0]), m(a[1], b[1]), SG(i) * m(a[2], b[2])];
  aim(v, i, w, v.spine, m3([A[1], A[2], A[3]], [B[1], B[2], B[3]]), m3(A[4], B[4]), m3(A[5], B[5]), [-0.2, -0.5, SG(i)], m(A[6], B[6]), m(A[6], B[6]));
}
const M1 = [0, 0, 0], M2 = [0, 0, 0];

// Os braços por cima dos vizinhos de cada lado (no abraço de todos). Sem vizinho, o punho no alto.
function enlaca(v, t, w, centro) {
  const p = v.p;
  both(t, w, 1.0, 0.7);
  for (let i = 0; i < 2; i++) {
    let q = null, bd = 0.92;
    for (const o of REG.values()) {
      if (o === p || o.celebKind !== 'grupo') continue;
      const b = bearing(o, p), d = longe(o, p);
      if (d < bd && Math.sign(b) === SG(i) && Math.abs(b) > 0.45 && Math.abs(b) < 2.5) { bd = d; q = o; }
    }
    if (q) {
      const b = bearing(p, q), s = centro ? SG(i) : Math.sign(b) || 1;
      touchBody(v, i, w, q, 1.36, b + s * (1.57 + 0.9 * Math.max(0, Math.cos(b))));
    } else fistUp(v, i, w, 0.92 + 0.05 * Math.sin(v.clock * 9), 0.14, 0.36);
  }
}

export const JUNTO = {
  // Abre os braços e espera; quando a turma encosta, todos se enlaçam e pulam no mesmo compasso.
  grupo(v, t, T, e, S) {
    const p = v.p, dele = p.celeb === 'scorer', j = smooth(0, 0.35, S), D = GESTOS.grupo.dura;
    if (j < 1) {
      const c = 0.05 * Math.sin(T * 8), w = e * (1 - j);
      both(t, w, 1.2, 0.4); openArms(v, 0, w, 0.42 + c, 0.62, 0.28); openArms(v, 1, w, 0.42 - c, 0.62, 0.28); t.nod += 0.14 * w; t.lean += 0.06 * w;
    }
    if (j <= 0) return;
    const w = e * j;
    if (j > 0.35) enlaca(v, t, w, dele);
    const k = janela(S, 0.4, 0.6, D - 0.45, D - 0.1), c = (((S - 0.42) % 0.52) + 0.52) % 0.52, y = 0.125 * k * bell((c - 0.1) / 0.36), dob = 0.07 * k * janela(c, 0, 0.09, 0.09, 0.16);
    t.lean = lerp(t.lean, (dele ? -0.04 : -0.2) + 0.06 * bell((c - 0.1) / 0.36) * k, w); t.nod = lerp(t.nod, 0.16, w); t.twist *= 1 - w; t.sway *= 1 - 0.6 * w; t.drop += (0.02 + dob) * w;
    noAr(v, t, w, y);
    face(v, 0.95, 0.35, 0.1, 0.8, w);
  },

  // Mão com mão no alto e, depois, punho com punho.
  toca(v, t, T, e, S) {
    const p = v.p, q = REG.get(p.celebQ), Q = q && VIEWS.get(q.id);
    if (!Q) return;
    const A = v.root.position, B = Q.root.position, x = (A.x + B.x) / 2, z = (A.z + B.z) / 2, d = Math.hypot(B.x - A.x, B.z - A.z) || 1, perto = smooth(1.5, 1.1, d);
    toSpine(v, x, 1.8, z, M1); toSpine(v, x - (B.x - A.x) / d * 0.055, 1.24, z - (B.z - A.z) / d * 0.055, M2);
    const w = e * smooth(-0.62, -0.36, S) * (1 - smooth(0.98, 1.25, S));
    arm(t, 1, w, 1.5, 0.9);
    // Repouso → arma atrás → a palma do outro → desce → punho → repouso.
    const up = [0.12, 1, 0], fr = [1, 0, 0], pf = [1, 0.12, -0.1], ch = [0, -1, 0];
    caminho(v, 1, w, S, [[-0.62, 0.12, 0.05, 0.36, [0.4, -1, 0], [0, 0, -1], 0.3], [-0.17, -0.04, 0.74, 0.46, up, fr, 0.05], [0, M1[0], M1[1], M1[2], up, fr, 0.03], [0.06, M1[0], M1[1], M1[2], up, fr, 0.03],
      [0.3, 0.3, 0.16, 0.24, pf, ch, 0.9], [0.62, M2[0], M2[1], M2[2] + 0.03, pf, ch, 1.15], [0.72, M2[0], M2[1], M2[2] + 0.03, pf, ch, 1.15], [1.1, 0.16, 0.02, 0.34, [0.4, -1, 0], [0, 0, -1], 0.4]]);
    const arma = janela(S, -0.45, -0.17, -0.14, 0), bate = janela(S, -0.13, 0, 0.08, 0.3), soca = janela(S, 0.42, 0.62, 0.72, 0.95);
    t.twist += (0.3 * bate + 0.24 * soca - 0.28 * arma) * w; t.lean += (0.05 * arma - 0.12 * bate - 0.1 * soca) * w; t.nod += (0.16 * arma + 0.1 * bate) * w; t.drop += (0.03 * arma + 0.02 * soca) * w; t.sway += 0.05 * bate * w;
    if (passou(v, S, 0)) { v.inr.hit('twist', -0.8); v.inr.hit('armF', -0.7); } else if (passou(v, S, 0.62)) v.inr.hit('twist', -0.5);
    if (perto > 0) vida(v, t, w * smooth(0.8, 0.2, v.sp), T, 0.4);
    face(v, 0.5, 0.4, 0, 1, e);
  },

  // Peitada: braços para trás, peito à frente, os dois no alto; na volta, os punhos embaixo e o grito.
  peitada(v, t, T, e, S) {
    const V = FESTA.peitada, sobe = V.vy / G, noar = Math.abs(S) < sobe, ab = janela(S, -(sobe + V.agacha), -(sobe + 0.03), -(sobe + 0.02), -sobe + 0.08), u = clamp((S + sobe) / (2 * sobe), 0, 1), enc = noar ? bell(u) : 0;
    const vem = e * smooth(-0.95, -0.5, S), pe = janela(S, -(sobe + V.agacha), -0.06, 0.02, 0.2), ruge = janela(S, sobe - 0.02, sobe + 0.22, 1.0, 1.25);
    t.drop += 0.15 * ab * e;
    // Correndo para ele, braços soltos atrás do corpo; no choque, para trás de vez.
    both(t, vem * (1 - ruge), lerp(-0.35, -0.95, pe), lerp(0.9, 0.6, pe), 0.4); t.abd = lerp(t.abd, lerp(0.3, 0.62, pe), vem * (1 - ruge)); fists(v, vem);
    t.lean += (-0.12 * ab - 0.2 * pe * smooth(0.06, -0.06, S) + 0.22 * janela(S, 0, 0.1, 0.12, 0.4)) * e; t.nod += (0.32 * pe + 0.18 * ruge) * e; t.twist *= 1 - 0.8 * pe * e;
    if (noar) {
      const y = 0.5 * G * (sobe * sobe - S * S), w = smooth(0, 0.22, u) * e;
      placeFeet(v, t, w, v.locoH + y, 0, 0, [-0.1 * enc, 0.13, y + 0.13 * enc, -0.7 * enc], [-0.2 * enc, 0.13, y + 0.27 * enc, -1.0 * enc]);
      v.exato = true;
    }
    const cede = janela(S, sobe, sobe + 0.08, sobe + 0.1, sobe + 0.34); t.drop += 0.12 * cede * e;
    if (ruge > 0) {
      const s = Math.sin(T * 13), w = e * ruge;
      both(t, w, 0.7, 1.5); for (let i = 0; i < 2; i++) fistUp(v, i, w, 0.2 + 0.03 * s, 0.34, 0.27);
      t.lean -= 0.14 * w; t.drop += 0.05 * w; t.nod += 0.02 * s * w;
    }
    if (passou(v, S, 0)) { v.inr.hit('lean', 2.0); v.inr.hit('nod', -1.6); v.inr.hit('armF', 1.6); }
    face(v, 1, 0.1, 0.4, 0.5, e);
  },

  // Nas costas: quem leva segura as coxas do outro; quem vai em cima abraça o pescoço e soca o ar.
  cavalinho(v, t, T, e, S) {
    const p = v.p, q = REG.get(p.celebQ), Q = q && VIEWS.get(q.id), C = FESTA.cavalinho;
    if (!Q) return;
    if (p.celeb === 'scorer') {
      const w = e * smooth(-0.12, 0.12, S) * (q.celebPhase === 'desce' ? 1 - smooth(0, C.desce, q.celebF) : 1), ab = janela(S, -0.3, -0.05, 0, 0.3);
      if (w < 1) { const a = e * (1 - w); arm(t, 1, a, 2.4, 0.6); fistUp(v, 1, a, 0.86 + 0.06 * Math.sin(T * 9), 0.16, 0.3); }
      t.lean -= 0.22 * w; t.drop += (0.05 + 0.07 * ab) * w; t.nod += 0.24 * w; t.twist *= 1 - 0.6 * w;
      both(t, w, 0.1, 1.2, 0.5);
      if (w > 0.01) for (let i = 0; i < 2; i++) aim(v, i, w, (i ? Q.legR : Q.legL).hip, [-0.075, -0.27, SG(i) * 0.03], [0.1, 0.25, -SG(i)], [1, 0, 0], [-0.9, -0.35, SG(i)], 0.35, 0.4);
      if (passou(v, S, 0)) { v.inr.hit('lean', -1.3); v.inr.hit('comp', -1.1); }
      face(v, 0.8, 0.35, 0.2, 0.9, e);
      return;
    }
    const k = (S < 0 ? smooth(-C.sobe, 0, S) : 1) * (p.celebPhase === 'desce' ? 1 - smooth(0, C.desce, p.celebF) : 1);
    if (S < -C.sobe) { const w = e * (1 - smooth(-0.6, -C.sobe, S)); both(t, w, 1.3, 0.5); openArms(v, 0, w, 0.45, 0.5, 0.34); openArms(v, 1, w, 0.45, 0.5, 0.34); return; }
    // Coxas abertas em volta da cintura dele, canelas penduradas à frente.
    const w = smooth(0, 0.55, k) * e, l = 0.05 * Math.sin(T * 9);
    for (let i = 0; i < 2; i++) {
      const X = i ? 'R' : 'L';
      t['th' + X] = lerp(t['th' + X], 1.28 + l * SG(i), w); t['kn' + X] = lerp(t['kn' + X], -1.45 + 1.5 * l, w); t['hx' + X] = lerp(t['hx' + X], 0.46, w); t['hy' + X] = lerp(t['hy' + X], 0.15, w);
      t['an' + X] *= 1 - w; t['am' + X] = lerp(t['am' + X], 1, w);
    }
    // (A altura acompanha a dele: sobe e desce com a passada de quem leva.)
    t.fly = v.locoH + p.celebY + (Q.body.position.y - v.locoH) * smooth(0.3, 1, k); v.exato = true;
    for (const n of ['twist', 'shift', 'fwdS', 'drop', 'yawP', 'roll']) t[n] *= 1 - w;
    t.lean = lerp(t.lean, -0.24 + 0.04 * Math.sin(T * 9), w); t.nod = lerp(t.nod, 0.26, w);
    arm(t, 0, w, 1.1, 1.2); touchBody(v, 0, smooth(0.25, 0.7, k) * e, q, 1.34, -0.55);
    const y = 0.07 * Math.sin(T * 9); arm(t, 1, w, 2.5, 0.5); fistUp(v, 1, w, 0.94 + y, 0.12, 0.34); fists(v, w);
    if (passou(v, S, 0)) { v.inr.hit('lean', -1.1); v.inr.hit('nod', -1.0); }
    face(v, 1, 0.3, 0.1, 0.9, e);
  },
};

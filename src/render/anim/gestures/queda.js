// Cair depois de bater na bola, ou vindo do ar (acro.js), e levantar (src/sim/queda.js: quando
// e para que lado).
//
//   'lado'    o corpo passa por cima do pé de apoio: tomba sobre esse quadril, a mão de
//             baixo segura o gramado, a perna do chute ainda vem pelo alto. Fica apoiado
//             de lado, de cabeça erguida, e levanta por essa mão e pelo pé de cima.
//   'sentado' o apoio escorrega à frente: senta, mãos atrás, e levanta com os dois pés.
//   'costas'  da bicicleta: rola nas costas com as pernas pelo alto, e o embalo delas na volta
//             o põe sentado; dali levanta como quem escorregou.
//   'peito'   do peixinho: escorrega de peito com os calcanhares para cima, ergue a cabeça para
//             ver o lance e levanta empurrando o chão, com um pé vindo à frente.
//
// Chamada no fim do solve (view.js): fixa a altura do quadril (t.fly).
import { SIM_DT } from '../../../config.js';
import { BATE } from '../../../sim/queda.js';
import { LYING } from '../../../sim/keeper.js';
import { clamp } from '../../../sim/util.js';
import { lerp, smooth } from '../rig.js';
import { sample } from '../timeline.js';
import { rente } from './acro.js';
import { aim } from './reach.js';
import { abre, arm } from './after.js';
import { noGramado, onHead, onKnee } from './hands.js';
import { folga, levanta } from './keeper.js';
import { cai, sentado } from './react.js';

const bell = (x) => Math.sin(Math.PI * clamp(x, 0, 1));
const DE = 0.3; // de que ponto do levantar do goleiro ele sai: de lado, com os joelhos já recolhidos
// N: perna de baixo (a de apoio) · F: a do chute, que vem pelo alto. roll, sway: para o lado
// da queda; hx: para o meio do corpo (-) ou para fora (+). [s, rad]
const TOMBO = {
  roll: [[0, 0.1], [0.14, 0.3], [0.28, 0.8], [BATE, 1.32], [0.56, 1.2], [0.8, 1.16]],
  sway: [[0, 0], [0.2, -0.05], [BATE, -0.34], [0.6, -0.42], [0.8, -0.36]],
  lean: [[0, -0.12], [0.18, 0.04], [BATE, -0.08], [0.58, -0.28], [0.85, -0.42]],
  nod: [[0, 0], [0.25, 0.25], [BATE, 0.1], [0.55, 0.36]],
  thN: [[0, -0.2], [0.18, 0.05], [BATE, 0.55], [0.7, 0.7]], knN: [[0, -0.3], [0.18, -0.75], [BATE, -1.2], [0.7, -1.4]], hxN: [[0, 0], [0.2, -0.05], [BATE, -0.22], [0.8, -0.3]],
  thF: [[0, 1.5], [0.16, 1.2], [BATE, 0.8], [0.6, 0.85], [0.85, 0.95]], knF: [[0, -0.3], [0.2, -0.25], [BATE, -0.55], [0.7, -0.85]], hxF: [[0, 0.1], [0.25, 0.3], [BATE, 0.42], [0.8, 0.3]],
};
const CHAVES = ['thL', 'knL', 'hxL', 'hyL', 'thR', 'knR', 'hxR', 'hyR', 'anL', 'anR', 'amL', 'amR', 'shL', 'elL', 'shR', 'elR', 'twL', 'twR', 'abd', 'abA', 'lean', 'roll', 'twist', 'sway', 'yawP', 'nod', 'drop', 'shift', 'fwdS', 'pitch'];
const A = {}, B = {};
// Costas e peito, em s desde que chegou ao gramado (para 0,5 s no chão). inc: o quadril virando
// (acro.js) · K: perna do chute · S: a outra.
const COSTAS = {
  inc: [[0, 1.6], [0.08, 1.7], [0.2, 1.84], [0.32, 1.35], [0.5, 0.2]], lean: [[0, -0.3], [0.08, -0.12], [0.2, -0.35], [0.34, -0.75], [0.5, -0.5]],
  nod: [[0, -0.35], [0.1, -0.5], [0.3, -0.2], [0.5, 0.2]],
  thK: [[0, 1], [0.12, 1.35], [0.22, 1.35], [0.34, 1.2], [0.5, 1.9]], knK: [[0, -1.3], [0.14, -0.7], [0.3, -1.1], [0.5, -2]],
  thS: [[0, 0.9], [0.12, 1.2], [0.22, 1.25], [0.34, 1.25], [0.5, 2]], knS: [[0, -1.6], [0.16, -1.1], [0.3, -1.4], [0.5, -2.1]],
};
const PEITO = {
  inc: [[0, -1.5], [0.1, -1.62], [0.3, -1.57], [0.5, -1.5]], lean: [[0, 0.35], [0.1, 0.12], [0.26, 0.3], [0.5, 0.5]],
  nod: [[0, 0.65], [0.1, 0.35], [0.3, 0.6], [0.5, 0.7]],
  thK: [[0, -0.25], [0.12, -0.05], [0.3, -0.1], [0.5, -0.15]], knK: [[0, -0.95], [0.13, -1.55], [0.34, -0.5], [0.5, -0.2]],
  thS: [[0, -0.15], [0.12, 0], [0.3, -0.1], [0.5, -0.15]], knS: [[0, -0.7], [0.15, -1.2], [0.36, -0.35], [0.5, -0.15]],
};

export function quedaPose(v, t, ball) {
  const p = v.p, Q = v.qd || (v.qd = { on: false, T0: 0, h0: 0.86, bateu: false, s0: {}, v0: {} });
  if (p.action !== 'queda') { Q.on = false; return; }
  const T = Math.max(0, p.quedaT - (1 - (v.alpha ?? 1)) * SIM_DT); // (entre um passo da simulação e outro)
  if (!Q.on) { // sai da pose em que o chute estava, com a velocidade que ela tinha
    Q.on = true; Q.T0 = T > BATE - 0.05 ? T : 0; Q.h0 = v.body.position.y || 0.86; Q.bateu = false;
    Q.s0.head = v.cur ? v.cur.head : t.head;
    for (const k of CHAVES) { Q.s0[k] = v.cur ? v.cur[k] : t[k]; Q.v0[k] = clamp((v.curV && v.curV[k]) || 0, -9, 9); }
  }
  // e: desde que a queda começou (vindo do ar, o relógio dela já começa no gramado).
  const s = p.quedaL, e = T - Q.T0, w = smooth(0, Q.T0 ? 0.12 : 0.2, e);
  if (T >= BATE && !Q.bateu) { // o corpo bate no gramado: cabeça, braços e tronco levam o tranco
    Q.bateu = true; v.inr.hit('nod', -1.6); v.inr.hit('comp', -0.9); v.inr.hit('armF', 0.9); v.inr.hit('roll', -s * 0.8);
  }
  const vai = 0.07 * (1 - Math.exp(-e / 0.07)), larga = smooth(0.2, 0.45, e);
  for (const k of CHAVES) t[k] = lerp(Q.s0[k] + Q.v0[k] * vai, t[k], larga);
  if (Q.T0) t.head = lerp(Q.s0.head, t.head, smooth(0, 0.35, e));
  if (p.quedaK === 'sentado') sentado(v, t, T, p); else if (p.quedaK === 'lado') lado(v, t, T, s, w, Q); else deitado(v, t, T, e, s, w);
  if (p.quedaK !== 'costas') lamenta(v, t, T, s > 0 ? 0 : 1);
}

function lado(v, t, T, s, w, Q) {
  const p = v.p, S0 = p.quedaS, near = s > 0 ? 'R' : 'L', far = s > 0 ? 'L' : 'R', ni = s > 0 ? 1 : 0;
  const junta = smooth(S0 - 0.26, S0, T), u = lerp(DE, 1, clamp((T - S0) / Math.max(0.1, p.quedaF - S0), 0, 1));
  for (const k of CHAVES) A[k] = t[k];
  onKnee(v, 1 - ni, smooth(BATE + 0.1, BATE + 0.4, T) * (1 - smooth(0.84, 0.98, u))); // a mão livre descansa na coxa de cima
  if (junta > 0) { levanta(v, t, u, s); for (const k of CHAVES) B[k] = t[k]; B.fly = t.fly; }
  if (junta >= 1) return;
  const S = (k) => sample(TOMBO[k], T), d = smooth(BATE, BATE + 0.3, T), a = t;
  for (const k of ['twist', 'yawP', 'drop', 'shift', 'fwdS', 'hyL', 'hyR', 'anL', 'anR']) a[k] = 0;
  a.roll = s * S('roll'); a.sway = s * S('sway'); a.lean = S('lean'); a.nod = S('nod'); a.amL = a.amR = 0.7;
  a['th' + near] = S('thN'); a['kn' + near] = S('knN'); a['hx' + near] = S('hxN');
  a['th' + far] = S('thF'); a['kn' + far] = S('knF'); a['hx' + far] = S('hxF');
  // Braços: o de cima voa aberto para equilibrar e cai à frente da coxa; o de baixo busca o chão.
  arm(a, 1 - ni, 1, lerp(0.35, 0.6, d), lerp(0.45, 0.8, d), 0.2); arm(a, ni, 1, lerp(0.2, 0.5, d), 0.35, 0.2);
  a.abd = a.abA = 0; abre(a, 1 - ni, 1, lerp(1.35, 0.3, d)); abre(a, ni, 1, lerp(0.7, 0.4, d));
  for (const k of CHAVES) a[k] = lerp(A[k], a[k], w);
  // Quadril: cai pela gravidade (tombando, começa devagar) e quica um dedo.
  const h = T < BATE ? Q.h0 - (Q.h0 - LYING) * (T / BATE) ** 2.2 : LYING + 0.02 * bell((T - BATE) / 0.16);
  const chao = smooth(0.16, BATE - 0.02, T) * (1 - junta);
  if (chao > 0) noGramado(v, ni, chao, lerp(0.14, 0.24, smooth(BATE, 0.8, T)), s * lerp(0.7, 0.58, smooth(BATE - 0.1, 0.8, T)), [-0.4, 1, 0]);
  a.fly = Math.max(h, folga(v.cur || a) * smooth(0.1, 0.3, T));
  if (junta > 0) { for (const k of CHAVES) t[k] = lerp(t[k], B[k], junta); t.fly = lerp(t.fly, B.fly, junta); }
}

// De costas ou de peito: no chão pela tabela, com o corpo rente ao gramado; junta: já na pose
// de quem se levanta (sentado, ou com um pé à frente).
function deitado(v, t, T, e, s, w) {
  const p = v.p, C = p.quedaK === 'costas', M = C ? COSTAS : PEITO, k = (p.quedaS - BATE) / 0.5, S = (n) => sample(M[n], e / k), x = clamp((T - p.quedaS) / (p.quedaF - p.quedaS), 0, 1);
  const junta = C ? smooth(0.3 * k, 0.56 * k, e) : smooth(0, 0.58, x), pes = s > 0 ? ['L', 'R'] : ['R', 'L'], vira = t.head; // (K, S)
  for (const q of CHAVES) A[q] = t[q];
  if (junta > 0) {
    if (C) cai(v, t, x > 0 ? 1.5 + x : 1.25 + 0.25 * clamp(e / (0.5 * k), 0, 1), s > 0 ? 1 : 0, 0); else levanta(v, t, 0.58 + 0.42 * clamp((x - 0.3) / 0.7, 0, 1), s);
    for (const q of CHAVES) B[q] = t[q];
    B.fly = t.fly; t.head = lerp(vira, t.head, junta);
  }
  if (junta >= 1) return;
  const a = t;
  for (const q of CHAVES) a[q] = 0;
  a.lean = S('lean'); a.pitch = S('inc') - 0.4 * a.lean; a.nod = S('nod'); a.amL = a.amR = 1; a.fwdS = C ? -0.28 : 0.05;
  ['K', 'S'].forEach((X, i) => { a['th' + pes[i]] = S('th' + X); a['kn' + pes[i]] = S('kn' + X); a['hx' + pes[i]] = 0.12; });
  a.shL = a.shR = C ? -0.5 : 1.7; a.elL = a.elR = C ? 0.4 : 1; a.abd = C ? 0.8 : 0.4;
  // (De peito, o joelho da frente dobra primeiro e passa por baixo do corpo: junto com o resto, o
  // quadril tinha de subir para a perna esticada caber. Empurrar o chão leva mais tempo do que endireitar.)
  const frente = pes[0], cedo = C ? junta : smooth(0, 0.42, x);
  for (const q of CHAVES) { a[q] = lerp(A[q], a[q], w); if (junta > 0) a[q] = lerp(a[q], B[q], q === 'th' + frente || q === 'kn' + frente ? cedo : junta); }
  if (!C && junta > 0) { a['kn' + frente] -= 1.7 * bell(cedo); a['kn' + pes[1]] -= 0.9 * bell(junta); }
  const h = rente(t);
  a.fly = junta > 0 ? Math.max(h, lerp(h, B.fly, junta)) : h;
  // Palmas no gramado: dos lados do corpo, e atrás ou à frente dele para erguer o tronco.
  const mao = C ? 1 : 1 - smooth(0.5, 0.85, junta);
  for (let i = 0; i < 2 && mao > 0; i++) noGramado(v, i, mao, C ? lerp(-0.62, -0.54, junta) : lerp(0.8, 0.62, smooth(0, 0.3, e)), (i ? 1 : -1) * (C ? lerp(0.6, 0.3, junta) : 0.32), C ? [-0.6, -0.1, 1] : [-1, -0.4, 0.7]);
}

// Viu a bola ir para fora (ou o goleiro pegar) ainda no chão: a mão livre bate no gramado
// ou vai à cabeça.
function lamenta(v, t, T, i) {
  const p = v.p;
  if (!(p.mood === 'fora' || p.mood === 'defesa' || p.mood === 'trave') || T < BATE) return;
  const w = smooth(0.05, 0.3, p.moodT) * (1 - smooth(p.quedaS - 0.1, p.quedaS + 0.15, T));
  if (!(w > 0)) return;
  if (p.moodK & 1) { onHead(v, i, w, 1.6, 0.03, 1); t.nod -= 0.25 * w; return; }
  const c = Math.cos(p.facing), n = Math.sin(p.facing), g = 0.26 * Math.abs(Math.cos(clamp(p.moodT - 0.15, 0, 0.8) * 7.8));
  aim(v, i, w, null, [v.root.position.x + 0.42 * c, 0.05 + g, v.root.position.z + 0.42 * n], [c, -0.2, n], [0, -1, 0], [-0.3, 0.8, i ? 1 : -1], 1.2, 1.2, 1);
  t.nod -= 0.3 * w;
}

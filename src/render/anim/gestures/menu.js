// Poses de menu: o jogador parado na vitrine, visto de perto por minutos.
//
// player.menuPose (nome em MENU_POSES) liga; player.menuT são os segundos desde o
// começo da pose (volta a zero = recomeça). view.js entrega o quadro inteiro a
// menuUpdate(): aqui não há corrida nem simulação, só um corpo em pé.
//
// O que evita o ar de laço: nada é ciclo fechado. A respiração muda de ritmo, o
// peso troca de perna quando sorteia (e só então a outra anda), o olhar escolhe para
// onde ir e a cabeça vai atrás, e de vez em quando vem um ajeitar (meião, manga,
// pescoço...). O sorteio é do jogador (semente pelo id): dois lado a lado não combinam.
//
// As mãos encostam por reach.js (aim: palma num ponto da camisa, do braço, da bola);
// os pés ficam plantados no mundo e só saem do lugar dando passo.
//
// Campos opcionais do jogador: menuEye = { x, y, z } (onde está a câmera, ou com quem ele
// conversa: olha para lá de vez em quando), menuSide (+1 ou -1: lado para onde 'apresenta'
// aponta), menuFala (está falando: a boca mexe e a cabeça marca as palavras) e menuGesto = { n, i }
// (um objeto novo pede a reação n, de reacoes.js, com a mão ou o pé i).
import * as THREE from 'three';
import { BALL } from '../../../config.js';
import { angleDiff, clamp } from '../../../sim/util.js';
import { FOOT, IKO, LMAX, LegKin, POSE_KEYS, TOE, groundBoots, lerp, poseRig, smooth, updateBody } from '../rig.js';
import { sample } from '../timeline.js';
import { clapHands, combHair, onChest, onFace, onHead, onHip, onThigh, raised } from './hands.js';
import { aim, applyHands, torsoPt } from './reach.js';
import { KIND } from './festejos.js';
import { placeFeet } from './feet.js';
import { REACOES } from './reacoes.js';

const R = BALL.radius, G = BALL.gravity;
const bell = (x) => Math.sin(Math.PI * clamp(x, 0, 1));
const SG = (i) => (i ? 1 : -1);

// ---------- estado ----------
function makeState(v) {
  let s = (Math.imul(v.p.id + 11, 2654435761) ^ 0x51ed27) >>> 0;
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < 4; i++) rnd();
  const c = {}; for (const k of POSE_KEYS) c[k] = 0;
  return {
    pose: '', t: 0, rnd, c, K: new LegKin(), clock: rnd() * 50, seenT: 0,
    br: rnd() * 6, brR: 1.6,                                     // respiração: fase e ritmo
    ws: 0, wsV: 0, wsT: 0, wsNext: 0,                            // peso: -1 na esquerda, +1 na direita
    foot: [mkFoot(), mkFoot()], step: null, free: [0, 0],
    gz: { y: 0, p: 0, ty: 0, tp: 0, next: 0, hy: 0, hv: 0, hp: 0, hpv: 0 },
    fid: null, fidNext: 3 + rnd() * 4, last: '', fila: null, pedido: v.p.menuGesto || null,
    rumo: undefined, giro: 0, ultimo: 0, pressa: 0,               // virando: rumo do quadro anterior, rad/s, pé do último passo
    ball: { on: false, x: 0, y: R, z: 0 }, from: null, at: new THREE.Vector3(), act: null, look: { x: 0, y: 0, z: 0 }, expr: { open: 0, raise: 0, frown: 0, smile: 0 },
  };
}
// f, s, yaw: onde o pé está plantado (referencial da raiz); x: o pé desenhado.
const mkFoot = () => ({ f: 0, s: 0, yaw: 0, set: false, over: 0, x: { f: 0, s: 0, y: FOOT, pitch: 0, yaw: 0 }, from: null, bt: 1 });

// Corpo em pé: o que todas as poses recebem pronto e mudam.
const S = {
  lean: 0, roll: 0, twist: 0, yawP: 0, sway: 0, head: 0, nod: 0, tilt: 0, shift: 0, fwdS: 0, drop: 0,
  sh: [0, 0], ab: [0, 0], tw: [0, 0], el: [0, 0], fist: [0, 0],
  nom: [{ f: 0, s: 0, yaw: 0 }, { f: 0, s: 0, yaw: 0 }], over: [null, null],
  sway1: 1, gazeCam: 0.5, gazeNod: 0, headK: 0.62,
  hip: 0, // > 0: altura do quadril fixada pela pose (sentado, ajoelhado, dançando)
};
function base() {
  S.lean = 0.015; S.roll = S.twist = S.yawP = S.sway = S.head = S.nod = S.tilt = S.shift = S.fwdS = S.drop = 0;
  for (let i = 0; i < 2; i++) {
    S.sh[i] = 0.02; S.ab[i] = 0.12; S.tw[i] = 0.16; S.el[i] = 0.24; S.fist[i] = 0.14; S.over[i] = null;
    S.nom[i].f = i ? -0.01 : 0.02; S.nom[i].s = SG(i) * 0.135; S.nom[i].yaw = 0.2;
  }
  S.hip = 0; S.sway1 = 1; S.gazeCam = 0.55; S.gazeNod = 0; S.headK = 0.62;
}

// ---------- mãos em lugares do corpo ----------
const T0 = { on: null, p: [0, 0, 0], n: [0, 0, 0] }, F3 = [0, 0, 0], N3 = [0, 0, 0], E3 = [0, 0, 0];
const set3 = (o, x, y, z) => { o[0] = x; o[1] = y; o[2] = z; return o; };
// ---------- ajeitadas (camada de cima das mãos) ----------
// f(v, M, w, u, t, i): w = peso com entrada e saída, u = 0..1, t = segundos, i = mão que trabalha.
const FID = {
  // Curva o tronco e puxa o meião da perna da frente com as duas mãos.
  meiao: { d: 2.7, big: true, f(v, M, w, u, t) {
    const i = M.ws > 0 ? 0 : 1, leg = i ? v.legR : v.legL, pull = 0.05 * smooth(0.35, 0.6, u) * (1 - smooth(0.75, 0.9, u));
    const b = smooth(0, 0.3, u) * (1 - smooth(0.68, 1, u));
    S.lean -= 1.36 * b; S.fwdS -= 0.17 * b; S.drop += 0.17 * b; S.nod += 0.22 * b; S.sway += SG(i) * 0.1 * b;
    S.sh[0] += 0.9 * b; S.sh[1] += 0.9 * b;
    const wh = smooth(0.18, 0.36, u) * (1 - smooth(0.66, 0.84, u));
    for (let j = 0; j < 2; j++) {
      const sg = SG(j), low = -0.075 + pull * 0.8;
      aim(v, j, wh, leg.knee, set3([0, 0, 0], 0.012, low, sg * 0.058), set3(F3, 0.25, -1, -sg * 0.1), set3(N3, 0, 0, -sg), set3(E3, -0.2, 0.1, sg), 0.7, 0.6, 1);
    }
  } },
  // Alonga o pescoço de um lado e do outro, ombros rodando.
  pescoco: { d: 2.8, f(v, M, w, u, t, i) {
    const sg = SG(i), a = sample([[0, 0], [0.22, 1], [0.42, 0.9], [0.62, -0.85], [0.8, -0.75], [1, 0]], u);
    S.tilt += sg * 0.36 * a; S.head += sg * 0.12 * a; S.nod -= 0.1 * bell(u);
    const r = bell(u * 1.1);
    for (let j = 0; j < 2; j++) { S.sh[j] += 0.16 * Math.sin(u * 9 + j) * r; S.ab[j] += 0.09 * r * (0.5 + 0.5 * Math.cos(u * 9 + j)); }
  } },
  // Bico da chuteira no chão atrás, girando o pé: assenta a chuteira.
  bico: { d: 1.9, foot: true, f(v, M, w, u, t) {
    const i = M.ws > 0 ? 0 : 1, sg = SG(i), e = smooth(0, 0.3, u) * (1 - smooth(0.74, 1, u)), tw = 0.32 * Math.sin(t * 8.5) * bell((u - 0.2) / 0.55);
    const F = M.foot[i], o = M.fo || (M.fo = {});
    o.f = lerp(F.f, -0.15, e); o.s = lerp(F.s, sg * 0.15, e); o.pitch = -1.05 * e; o.yaw = lerp(F.yaw, 0.1 + tw, e);
    o.y = toeUp(o.pitch) + 0.05 * (bell(u / 0.3) * (u < 0.3 ? 1 : 0) + bell((u - 0.74) / 0.26) * (u > 0.74 ? 1 : 0));
    S.over[i] = o; S.gazeNod = -0.35 * w; S.head += sg * 0.3 * w; S.lean -= 0.05 * w;
  } },
  // Passa a mão no rosto (testa ou boca).
  rosto: { d: 1.5, f(v, M, w, u, t, i) {
    const sg = SG(i), hi = M.fid.v < 0.5, x = lerp(sg * 0.035, -sg * 0.05, smooth(0.25, 0.8, u));
    onFace(v, i, w, hi ? -0.025 : -0.125, sg * x, hi ? 0.7 : 0.9, 1); // (dedos de pé: deitados na boca, o pulso não dobra tanto e a mão não encosta)
    S.nod -= 0.16 * w; S.sh[i] += 0.5 * w; S.el[i] += 0.8 * w;
  } },
  // Ajeita o cabelo: a mão corre da testa para a nuca.
  cabelo: { d: 1.6, f(v, M, w, u, t, i) {
    combHair(v, i, w, lerp(0.15, 1.35, smooth(0.25, 0.8, u)), 1);
    S.nod += 0.12 * w; S.sh[i] += 0.8 * w; S.el[i] += 1.0 * w;
  } },
  // Seca as mãos no calção, descendo pelas coxas.
  secar: { d: 1.8, f(v, M, w, u) {
    const y = -0.045 * (0.5 - 0.5 * Math.cos(u * Math.PI * 4));
    for (let j = 0; j < 2; j++) onThigh(v, j, w, y, 0, 1);
    S.nod -= 0.12 * w; S.lean -= 0.05 * w;
  } },
  // Abre e fecha a mão, olhando para ela.
  dedos: { d: 2.2, f(v, M, w, u, t, i) {
    S.sh[i] += 0.32 * w; S.el[i] += 1.05 * w; S.tw[i] += 0.15 * w; S.ab[i] += 0.04 * w;
    S.fist[i] = lerp(S.fist[i], 0.5 - 0.62 * Math.cos(t * 7), w); S.head += SG(i) * 0.2 * w; S.nod -= 0.28 * w;
  } },
  // Bate uma mão na outra, com força, na frente do peito.
  palma: { d: 1.5, f(v, M, w, u, t) { clapHands(v, w, 0.5 - 0.5 * Math.cos(t * 12.5), 0.17, 0.34, 1); S.nod -= 0.05 * w; } },
};
for (const [n, r] of Object.entries(REACOES)) FID[n] = { ...r, f: (v, M, w, u, t, i) => r.f(S, v, M, w, u, t, i) };
// Altura do tornozelo com o pé inclinado (negativo = ponta para baixo) e a ponta no chão.
const toeUp = (p) => FOOT + TOE * Math.sin(Math.max(0, -p)) - 0.045 * (1 - Math.cos(p));

// ---------- as poses ----------
const POSES = {
  espera: { fid: ['manga', 'meiao', 'pescoco', 'bico', 'rosto', 'cabelo', 'secar', 'dedos', 'pulinhos', 'suspiro', 'bracos', 'volta', 'sorriso'], f(v, M) {
    // Braço do lado sem peso cai mais à frente.
    S.sh[0] += 0.05 * M.ws; S.sh[1] -= 0.05 * M.ws; S.gazeCam = 0.45;
  } },

  bracos_cruzados: { fid: ['pescoco', 'bico', 'queixo', 'suspiro', 'volta', 'sorriso'], every: 1.1, f(v, M) {
    const b = 0.006 * Math.sin(M.br);
    S.lean += 0.03; S.nod += 0.03; S.nom[0].s = -0.16; S.nom[1].s = 0.16; S.gazeCam = 0.7;
    S.sh[0] = S.sh[1] = 0.55; S.el[0] = S.el[1] = 1.5; S.tw[0] = S.tw[1] = 1;
    // Esquerdo por baixo: a mão entra entre o braço direito e o peito.
    torsoPt(v, 1.245, 1.02, 1, T0);
    aim(v, 0, 1, T0.on, set3([0, 0, 0], T0.p[0] + 0.012, T0.p[1] + b, T0.p[2]), set3(F3, -0.5, 0.12, 0.86), set3(N3, -T0.n[0], 0, -T0.n[2]), set3(E3, 0.1, -1, -0.75), 0.15, 0.2);
    // Direito por cima: a mão segura o braço esquerdo logo abaixo da manga.
    aim(v, 1, 1, v.armL.skin[0], set3([0, 0, 0], 0.04, -0.185 + b, -0.03), set3(F3, -0.45, 0.3, -1), set3(N3, -0.75, 0, 0.55), set3(E3, 0.25, -1, 0.75), 0.35, 0.45);
  } },

  maos_cintura: { fid: ['pescoco', 'bico', 'rosto', 'cabelo', 'solta', 'suspiro', 'volta', 'sorriso'], f(v, M) {
    S.nom[0].s = -0.165; S.nom[1].s = 0.165; S.lean += 0.02; S.gazeCam = 0.6;
    S.ab[0] = S.ab[1] = 0.6; S.el[0] = S.el[1] = 1.3; S.sh[0] = S.sh[1] = -0.3; S.tw[0] = S.tw[1] = 1;
    onHip(v, 0, 1, Math.sin(M.br)); onHip(v, 1, 1, Math.sin(M.br + 0.2));
  } },

  // Bola presa entre o braço direito e o quadril; a outra mão solta ou na cintura.
  bola_no_braco: { fid: ['pescoco', 'bico', 'rosto', 'tapinha', 'suspiro', 'volta', 'sorriso'], side: 0, f(v, M) {
    const B = M.ball, br = 0.004 * Math.sin(M.br);
    S.nom[0].s = -0.15; S.nom[1].s = 0.15; S.sway -= 0.05; S.shift -= 0.012; S.gazeCam = 0.6;
    B.on = true; B.frame = v.body; B.x = 0.025; B.y = 0.165 + br; B.z = 0.172 * v.bodyState.look.W + R - 0.004;
    ballHand(v, 1, B, 0.60, -0.50, 0.62, [0.75, 0.02, -0.62], [-0.55, 0.1, 1], 0.32, 0.36);
    if (M.alt === undefined) M.alt = M.rnd() < 0.5;
    if (M.alt) { S.ab[0] = 0.6; S.el[0] = 1.3; S.sh[0] = -0.3; S.tw[0] = 1; onHip(v, 0, 1, Math.sin(M.br)); }
  } },

  // Sola na bola, que rola um pouco para a frente e para trás debaixo do pé.
  pe_na_bola: { fid: ['pescoco', 'rosto', 'manga', 'cabelo'], fixWs: -0.85, f(v, M) {
    const d = 0.022 * Math.sin(M.clock * 0.9) + 0.014 * Math.sin(M.clock * 2.13 + 1) + 0.03 * bell((M.clock % 9.7) / 1.6) * Math.sin((M.clock % 9.7) * 7);
    const C = 0.27 + d, cs = 0.13, xc = 0.085 - d, ph = 0.1 - 0.9 * d;
    const o = M.fo2 || (M.fo2 = {});
    o.f = C - R * Math.sin(ph) - (Math.cos(ph) * xc + Math.sin(ph) * 0.045); o.y = R + R * Math.cos(ph) - (Math.sin(ph) * xc - Math.cos(ph) * 0.045);
    o.s = cs; o.pitch = ph; o.yaw = 0.06;
    S.over[1] = o; S.nom[0].s = -0.12; S.nom[0].f = -0.03; S.nom[0].yaw = 0.32;
    const B = M.ball; B.on = true; B.frame = null; B.x = C; B.y = R; B.z = cs;
    S.lean -= 0.02; S.gazeCam = 0.6; S.shift -= 0.012;
    if (M.alt === undefined) M.alt = M.rnd() < 0.55;
    const L = M.alt ? 1 : 0;
    S.ab[0] = 0.6; S.el[0] = 1.3; S.sh[0] = -0.3; S.tw[0] = 1; onHip(v, 0, 1, Math.sin(M.br));
    if (L) { S.ab[1] = 0.6; S.el[1] = 1.3; S.sh[1] = -0.3; S.tw[1] = 1; onHip(v, 1, 1, Math.sin(M.br + 0.3)); } else { S.sh[1] += 0.12; S.el[1] += 0.1; }
  } },

  conversa: { fid: [], f: converse },
  embaixadinha: { fid: [], free: true, f: juggle },
  altinha: { fid: [], free: true, f: circle },
  sinaleiro: { fid: [], calm: true, f: guide },
  apresenta: { fid: [], f: present },
  comemora: { fid: [], f: cheer },
  taca: { fid: [], f: trophy },
  mesa: { fid: [], fixWs: 0, f: desk },
  kart: { fid: [], fixWs: 0, calm: true, f: driver },
  luvas: { fid: [], f: gloves },
  perfilado: { fid: [], calm: true, f: lineUp },

  // Para ver o rosto de perto: braços soltos, de frente para a câmera, sem parar de viver.
  retrato: { fid: ['olhar', 'sorriso', 'suspiro', 'olhar', 'queixo'], every: 0.55, calm: true, f(v, M) {
    const t = M.clock; M.calm = true;
    S.nom[0].s = -0.13; S.nom[1].s = 0.13; S.lean += 0.03; S.nod += 0.02; S.gazeCam = 0.88; S.headK = 0.5;
    S.head += 0.045 * Math.sin(t * 0.43) + 0.022 * Math.sin(t * 1.07 + 1); S.tilt += 0.034 * Math.sin(t * 0.31 + 2) + 0.012 * Math.sin(t * 0.83); S.nod += 0.014 * Math.sin(t * 0.71 + 1);
  } },
};
export const MENU_POSES = Object.keys(POSES);

// Ajeitadas que só existem dentro de uma pose.
FID.queixo = { d: 1.8, f(v, M, w, u) { S.nod += 0.16 * sample([[0, 0], [0.2, 1], [0.35, 0.2], [0.55, 0.9], [1, 0]], u) * w; } };
FID.solta = { d: 4.5, f(v, M, w, u, t, i) { // uma das mãos sai da cintura e fica solta um tempo
  aim(v, i, w, v.spine, set3([0, 0, 0], 0.07 + 0.02 * Math.sin(t * 1.3), -0.1, SG(i) * 0.31), set3(F3, 0.18, -1, -SG(i) * 0.12), set3(N3, -0.35, 0, -SG(i)), set3(E3, -1, 0, SG(i) * 0.5), 0.2, 0.25, 1);
} };
FID.tapinha = { d: 1.7, f(v, M, w, u, t) { // a outra mão dá uns tapinhas na bola
  const B = M.ball, k = 0.05 * Math.max(0, Math.sin(t * 13)) * bell(u);
  ballHand(v, 0, B, 0.78 + k * 3, 0.45, -0.6, [0.1, -0.1, 1], [0, -1, -0.5], 0.2, 0.25, w, 1, k);
  S.twist -= 0.26 * w; S.nod -= 0.25 * w; S.head += 0.35 * w;
} };

// Palma na bola B (centro no referencial B.frame), na direção (x, y, z) a partir do centro.
function ballHand(v, i, B, x, y, z, f, e, c0, c1, w = 1, layer = 0, gap = 0) {
  const l = Math.hypot(x, y, z), k = (R + gap) / l;
  aim(v, i, w, B.frame, set3([0, 0, 0], B.x + x * k, B.y + y * k, B.z + z * k), f, set3(N3, -x, -y, -z), e, c0, c1, layer);
}

// ---------- embaixadinha ----------
// Cada toque joga a bola num arco de verdade até a próxima parte do corpo: a
// altura do arco sai do sorteio, o tempo sai da gravidade, e a perna chega lá junto.
const PART = { // centro da bola no contato: à frente, para fora, altura
  pe: [0.35, 0.115, 0.4], coxa: [0.27, 0.115, 1.065], peito: [0.27, 0, 1.36], testa: [0.125, 0, 1.845],
};
// Subida e descida do pé em volta do toque (s): chega subindo e passa um pouco.
const LIFT = [[-0.3, 0], [-0.17, 0.22], [0, 1], [0.05, 1.08], [0.17, 0.5], [0.31, 0]];
function nextTouch(M, a) {
  const r = M.rnd(), n = M.act.n++;
  if (a.part === 'pe') {
    if (M.act.run-- > 0) return { part: 'pe', i: r < 0.82 ? 1 - a.i : a.i };
    M.act.run = 4 + Math.floor(M.rnd() * 6);
    return r < 0.35 && n > 6 ? { part: 'testa', i: 0 } : { part: 'coxa', i: r < 0.7 ? 1 - a.i : a.i };
  }
  if (a.part === 'coxa') return r < 0.45 ? { part: 'coxa', i: 1 - a.i } : { part: 'pe', i: a.i };
  return r < 0.35 ? { part: 'testa', i: 0 } : r < 0.6 ? { part: 'coxa', i: r < 0.5 ? 0 : 1 } : { part: 'pe', i: r < 0.8 ? 0 : 1 };
}
function place(M, a) {
  const P = PART[a.part], j = 0.03;
  a.f = P[0] + (M.rnd() - 0.5) * j; a.s = a.part === 'testa' ? (M.rnd() - 0.5) * 0.02 : SG(a.i) * (P[1] + (M.rnd() - 0.5) * j * 0.6); a.y = P[2];
  return a;
}
function throwTo(M, A) {
  const b = place(M, nextTouch(M, A.to)), a = A.to, top = Math.max(a.y, b.y);
  const up = b.part === 'testa' ? 0.32 + 0.12 * M.rnd() : a.part === 'pe' && b.part === 'pe' ? 0.34 + 0.2 * M.rnd() : b.part === 'coxa' ? 0.26 + 0.1 * M.rnd() : 0.14 + 0.08 * M.rnd();
  A.vy = Math.sqrt(2 * G * (top + up - a.y)); A.T = A.vy / G + Math.sqrt(2 * (top + up - b.y) / G);
  A.prev = A.from; A.pT = A.t0 !== undefined ? A.T0 : 0; A.T0 = A.T; A.from = a; A.to = b; A.t = 0; A.t0 = 0;
}
// Perna i a caminho da bola (centro dela em f, s, y): e = 1 é o toque, e um pouco mais, a passagem.
function legTo(M, i, e, part, f, s, y) {
  const foot = part === 'pe', o = M['fj' + i] || (M['fj' + i] = {}), F = M.foot[i];
  // Bola no peito do pé: tornozelo atrás e abaixo do centro dela; na coxa, a canela pende do joelho.
  const pt = foot ? -0.12 : -0.5, af = foot ? f - 0.105 : 0.385, ay = foot ? y - R - 0.058 : 0.43;
  o.f = lerp(F.f, af, smooth(0, 1, e) + Math.max(0, e - 1)); o.s = lerp(F.s, foot ? s : s * 1.05, Math.min(1, e));
  o.y = lerp(FOOT, ay, e); o.pitch = pt * Math.min(1, e) - 0.35 * bell(e) * (1 - e); o.yaw = lerp(F.yaw, 0.05, Math.min(1, e));
  o.y = Math.max(o.y, toeUp(o.pitch));
  S.over[i] = o; S.sh[1 - i] += 0.28 * e; S.sh[i] -= 0.16 * e; S.twist += SG(i) * 0.1 * e;
}
function juggle(v, M, dt) {
  let A = M.act;
  if (!A || A.kind !== 'emb') { A = M.act = { kind: 'emb', n: 0, run: 5, to: null, t: 0 }; A.to = place(M, { part: 'pe', i: 1 }); throwTo(M, A); }
  A.t += dt;
  while (A.t >= A.T) { const o = A.t - A.T; throwTo(M, A); A.t = o; }
  const u = A.t / A.T, B = M.ball;
  B.on = true; B.frame = null;
  B.x = lerp(A.from.f, A.to.f, u); B.z = lerp(A.from.s, A.to.s, u); B.y = A.from.y + A.vy * A.t - G * A.t * A.t / 2;
  // Pernas: a do próximo toque sobe, a do último desce; o peso vai para a outra antes.
  let need = 0;
  for (let i = 0; i < 2; i++) {
    let e = 0, T = null;
    if (A.to.part !== 'testa' && A.to.i === i) { e = sample(LIFT, A.t - A.T); T = A.to; }
    if (A.from.part !== 'testa' && A.from.i === i) { const e2 = sample(LIFT, A.t); if (e2 > e) { e = e2; T = A.from; } }
    if (!T || e <= 0.001) continue;
    legTo(M, i, e, T.part, T.f, T.s, T.y); need += (i ? -1 : 1) * Math.min(1, e);
  }
  // Peso adiantado para a perna de apoio do próximo toque.
  const next = A.to.part === 'testa' ? 0 : A.to.i ? -1 : 1;
  M.wsGoal = clamp(need + next * smooth(0.25, 0.7, u) * (Math.abs(need) < 0.2 ? 1 : 0.4), -1, 1);
  const hi = Math.max(smooth(0, 1, A.to.part === 'testa' ? u : 0), A.from.part === 'testa' ? 1 - smooth(0, 0.5, u) : 0);
  // Cabeça: vai buscar a bola no toque de testa (joelhos cedem e estendem).
  const th = A.to.part === 'testa' ? A.t - A.T : A.from.part === 'testa' ? A.t : 9;
  const dip = th < 9 ? sample([[-0.3, 0], [-0.12, 1], [0, 0], [0.06, -0.25], [0.25, 0.3], [0.4, 0]], clamp(th, -0.3, 0.4)) : 0;
  S.drop += 0.022 + 0.05 * dip; S.lean += -0.09 + 0.2 * hi; S.nom[0].s = -0.115; S.nom[1].s = 0.115; S.sway1 = 0.3;
  for (let i = 0; i < 2; i++) { S.ab[i] = 0.42 + 0.1 * hi + 0.03 * Math.sin(M.clock * 3.1 + i * 2); S.el[i] = 0.62 + 0.25 * hi; S.sh[i] += 0.14; S.tw[i] = 0.35; S.fist[i] = 0.05; }
  // Olhos e cabeça na bola.
  M.watch = B; S.headK = 0.8;
}

// ---------- altinha ----------
// Roda de embaixadinha: o jogo (jogos/altinha/cena.js) diz onde está a bola e o que cada corpo faz,
// em player.menuAlta, tudo no referencial da raiz:
//   bola { x, y, z } · batida (a da música, para o balanço) · apoio (-1 esquerda, +1 direita)
//   toques [{ parte, i, e, f, s, y, chao }]   e: quanto do gesto está feito (1 no toque, 1,1 passando) ·
//                                       f, s, y: o centro da bola nele · chao: levanta a bola parada
//   chama (braço erguido), braco (qual) · ai (mãos na cabeça) · sorri, de 0 a 1
const LONGE = { bola: { x: 3, y: 1.2, z: 0 }, batida: 0, apoio: 0, toques: [], chama: 0, braco: 1, ai: 0, sorri: 0.2 };
function circle(v, M, dt) {
  const A = v.p.menuAlta || LONGE, perna = [null, null]; let busy = 0, up = 0; anchor(v, M);
  S.lean -= 0.05; S.nom[0].s = -0.125; S.nom[1].s = 0.125; S.nom[0].f = 0.03; S.nom[1].f = -0.03; S.sway1 = 0.3; S.drop += 0.02;
  for (let i = 0; i < 2; i++) { S.ab[i] = 0.36; S.el[i] = 0.62; S.sh[i] += 0.1; S.tw[i] = 0.35; S.fist[i] = 0.08; }
  for (const T of A.toques) {
    const e = T.e, k = Math.min(1, e), falta = T.y > 1.03 ? 1.03 + (PART[T.parte][2] - 1.03) * v.bodyState.look.hs - T.y : 0; if (e <= 0.001) continue; busy = Math.max(busy, k);
    if (T.parte === 'pe' || T.parte === 'coxa') { if (!perna[T.i] || e > perna[T.i].e) perna[T.i] = T; }
    else if (T.parte === 'peito') {
      // Deita o tronco para trás, abre os braços e cede os joelhos com a bola. O quadril empurra o peito
      // até ela: quanto falta é medido na camisa do quadro anterior, porque cada corpo tem um peito.
      torsoPt(v, 1.33, 0, 1, T0); toRoot(v, _a.fromArray(T0.p).applyMatrix4(T0.on.matrixWorld), _a);
      M.peito = clamp((M.peito || 0.05) + (T.f - 0.97 * R - _a.x) * Math.min(1, dt * 14) * smooth(0.3, 0.7, k), -0.05, 0.24);
      S.lean += 0.26 * k; S.fwdS += M.peito * k; S.drop += 0.045 * k + clamp(falta, 0, 0.3) * k; S.nod -= 0.16 * k;
      for (let i = 0; i < 2; i++) { S.ab[i] = lerp(S.ab[i], 0.98, k); S.el[i] = lerp(S.el[i], 0.85, k); S.sh[i] = lerp(S.sh[i], -0.18, k); }
    } else {
      // Agacha antes e estica no toque; passa da bola um pouco.
      up = Math.max(up, k); S.drop += 0.075 * bell(k) - 0.02 * Math.max(0, e - 1) * 10 + clamp(falta, 0, 0.3) * k; S.lean += 0.12 * k - 0.16 * smooth(0.6, 1.08, e); S.nod += 0.1 * bell(k) - 0.12 * smooth(0.8, 1.08, e);
      for (let i = 0; i < 2; i++) { S.ab[i] = lerp(S.ab[i], 0.72, k); S.el[i] = lerp(S.el[i], 1.05, k); }
    }
  }
  let need = 0;
  perna.forEach((T, i) => {
    if (!T) return; need -= SG(i) * Math.min(1, T.e);
    if (!T.chao) { legTo(M, i, T.e, T.parte, T.f, T.s, T.y); return; }
    // Bola parada no chão: a ponta do pé entra por trás e sobe com ela.
    const e = Math.min(1, T.e), sai = Math.max(0, T.sai || 0), o = M['fj' + i] || (M['fj' + i] = {}), F = M.foot[i]; o.f = lerp(F.f, T.f - 0.27 + 0.1 * sai, e); o.s = lerp(F.s, T.s, e); o.pitch = -0.3 * e + 0.42 * sai; o.yaw = lerp(F.yaw, 0.04, e); o.y = toeUp(o.pitch) + 0.035 * bell(e) + 0.17 * sai; S.over[i] = o; S.sh[1 - i] += 0.2 * e; S.lean -= 0.06 * e;
  });
  M.wsGoal = clamp(need + (Math.abs(need) < 0.2 ? A.apoio : 0.4 * A.apoio), -1, 1);
  // Entre um toque e outro, o joelho e o ombro marcam a música.
  const g = (1 - busy) * (1 - A.ai), b = A.batida * Math.PI; S.drop += 0.014 * g * (1 + Math.cos(b * 2)); S.shift += 0.014 * g * Math.sin(b); S.roll += 0.02 * g * Math.sin(b); for (let i = 0; i < 2; i++) S.sh[i] += 0.07 * g * Math.sin(b + i * Math.PI);
  if (A.chama > 0.01) { const i = A.braco, w = smooth(0, 1, A.chama); raised(v, i, w, 0.98 + 0.03 * Math.sin(M.clock * 11), 0.1, 0.36 + 0.05 * Math.sin(M.clock * 11), 1); S.sh[i] += 2.2 * w; S.ab[i] += 0.3 * w; M.expr.open = 0.4 * w; }
  if (A.ai > 0.01) { const w = smooth(0, 1, A.ai); for (let i = 0; i < 2; i++) { onHead(v, i, w, 1.35, 0.075, 1); S.sh[i] = lerp(S.sh[i], 2.1, w); S.el[i] = lerp(S.el[i], 1.9, w); S.ab[i] = lerp(S.ab[i], 0.5, w); } S.lean += 0.05 * w; M.expr.open = Math.max(M.expr.open, 0.35 * w); M.expr.raise = 0.7 * w; M.expr.frown = 0.3 * w; }
  M.expr.smile = lerp(0.12, 0.85, A.sorri) * (1 - 0.7 * A.ai); M.watch = A.bola; S.headK = 0.8;
}
// A raiz andou ou virou: os pés ficam onde estavam no mundo, e o passo vem depois. parado: só o giro conta;
// quem está em pé não anda, então se a raiz mudou de lugar (ou virou de uma vez) foi a cena que o pôs ali.
const SALTO = 1.2;
function anchor(v, M, parado = false) {
  const p = v.root.position, y = -v.root.rotation.y, a = M.raiz && !M.fresh ? M.raiz : (M.raiz = { x: p.x, z: p.z, y }), c0 = Math.cos(a.y), s0 = Math.sin(a.y), c1 = Math.cos(y), s1 = Math.sin(y), d = angleDiff(a.y, y);
  if (parado) { a.x = p.x; a.z = p.z; if (Math.abs(d) > SALTO) { a.y = y; M.rumo = undefined; return; } }
  if (a.x !== p.x || a.z !== p.z || d) {
    const leva = (o) => { const x = a.x + c0 * o.f - s0 * o.s - p.x, z = a.z + s0 * o.f + c0 * o.s - p.z; o.f = c1 * x + s1 * z; o.s = -s1 * x + c1 * z; };
    M.foot.forEach((F, i) => { if (!F.set) return; leva(F); F.yaw -= SG(i) * d; if (M.step && M.step.i === i) { leva(M.step); M.step.yaw -= SG(i) * d; } });
  }
  a.x = p.x; a.z = p.z; a.y = y;
}

// ---------- sinaleiro ----------
// Na calçada, orientando quem estaciona (jogos/baliza): player.menuSinal = { vem, esquerda, direita, para, agora },
// de 0 a 1. Esquerda e direita são as de quem está de frente para ele: abre o braço do outro lado.
function guide(v, M) {
  const A = v.p.menuSinal || {}, t = M.clock, forca = (k) => smooth(0, 1, A[k] || 0), solto = 1 - Math.max(...['vem', 'esquerda', 'direita', 'para', 'agora'].map(forca));
  S.nom[0].s = -0.16; S.nom[1].s = 0.16; S.gazeCam = 0.9; S.lean -= 0.03;
  for (let i = 0; i < 2; i++) {
    const sg = SG(i), vem = forca('vem'), para = forca('para'), abre = forca(i ? 'esquerda' : 'direita'), gira = forca(i ? 'direita' : 'esquerda'), agora = forca('agora'), usa = 1 - solto;
    S.ab[i] += 0.47 * solto; S.el[i] += 1.04 * solto + 0.7 * usa; S.sh[i] += -0.32 * solto + 0.6 * usa; S.tw[i] += 0.5 * solto; if (solto > 0.01) onHip(v, i, solto, Math.sin(M.br));
    const k = 0.5 + 0.5 * Math.sin(t * 8.2 + i * 0.5), q = t * 7;
    if (vem > 0.01) aim(v, i, vem, v.spine, set3([0, 0, 0], 0.37 - 0.2 * k, 0.33 + 0.2 * k, sg * 0.2), set3(F3, 0.55 - 1.1 * k, 0.75, 0), set3(N3, -0.7, 0.45 - 0.3 * k, 0), set3(E3, -0.1, -1, sg * 0.7), 0.1, 0.2, 1);
    if (abre > 0.01) { aim(v, i, abre, v.spine, set3([0, 0, 0], 0.1, 0.45 + 0.02 * Math.sin(q), sg * 0.74), set3(F3, 0.12, 0.05, sg), set3(N3, 0.3, -1, 0), set3(E3, -0.3, -0.7, sg * 0.4), 0.02, 0.06, 1); S.sway += sg * 0.05 * abre; S.ab[i] += 0.8 * abre; }
    if (gira > 0.01) aim(v, i, gira, v.spine, set3([0, 0, 0], 0.34, 0.27 + 0.1 * Math.sin(-sg * q), sg * 0.1 + 0.11 * Math.cos(q)), set3(F3, 0.5, 0.4, -sg * 0.8), set3(N3, 0.3, -0.9, 0), set3(E3, -0.2, -1, sg * 0.6), 0.2, 0.3, 1);
    if (para > 0.01) aim(v, i, para, v.spine, set3([0, 0, 0], 0.47, 0.42, sg * 0.17), set3(F3, 0.1, 1, sg * 0.1), set3(N3, 1, 0, 0), set3(E3, -0.2, -1, sg * 0.5), 0, 0.03, 1);
    if (agora > 0.01) raised(v, i, agora, 0.86 + 0.13 * Math.sin(t * 13), 0.16, 0.3, 1);
  }
  M.expr.open = 0.5 * (1 - solto); M.expr.raise = 0.25 * (1 - solto);
}

// ---------- apresenta ----------
function present(v, M) {
  const side = v.p.menuSide === 1 || v.p.menuSide === -1 ? v.p.menuSide : -1, i = side > 0 ? 1 : 0, sg = SG(i);
  const A = M.act && M.act.kind === 'apr' ? M.act : (M.act = { kind: 'apr', on: 1, w: M.t > 0.3 ? 0 : 0, next: 5 + M.rnd() * 4, beat: 0 });
  A.next -= M.dt;
  if (A.next <= 0) { A.on = 1 - A.on; A.next = A.on ? 5 + M.rnd() * 5 : 1.8 + M.rnd() * 2.5; }
  A.w += (A.on - A.w) * (1 - Math.exp(-5.5 * M.dt));
  const w = smooth(0, 1, A.w), bt = 0.018 * Math.sin(M.clock * 2.1) + 0.012 * Math.sin(M.clock * 3.7 + 1);
  S.nom[0].s = -0.14; S.nom[1].s = 0.14; S.gazeCam = 0.75;
  S.twist -= sg * 0.16 * w; S.lean -= 0.02 * w; S.sway += sg * 0.03 * w; S.shift -= sg * 0.012;
  S.sh[i] += 0.45 * w; S.ab[i] += 0.3 * w; S.el[i] += 0.7 * w;
  // Mão aberta, palma para cima e um pouco para a câmera, na altura do peito.
  aim(v, i, w, v.spine, set3([0, 0, 0], 0.27, 0.2 + bt, sg * 0.43), set3(F3, 0.42, 0.22 + bt * 3, sg * 0.86), set3(N3, 0.42, 0.9, -sg * 0.05), set3(E3, -0.35, -1, sg * 0.25), -0.02, 0.06);
  S.fist[i] = 0;
  const o = 1 - i; S.ab[o] = 0.6; S.el[o] = 1.3; S.sh[o] = -0.3; S.tw[o] = 1; onHip(v, o, 1, Math.sin(M.br));
  if (A.on && A.next > 2.2) M.gzBias = sg * 0.6 * (bell(clamp(M.clock % 6 / 2.2, 0, 1)));
  S.head += sg * 0.12 * w; S.nod += 0.03; M.expr.smile = 0.45;
}

// ---------- conversa ----------
// Em pé com alguém ao lado: quem fala explica com uma das mãos, solta, muda de mão; quem ouve
// fica de braços soltos e concorda com a cabeça de vez em quando.
function converse(v, M) {
  const A = M.act && M.act.kind === 'papo' ? M.act : (M.act = { kind: 'papo', w: 0, on: 0, i: 1, duas: false, next: 0.15, sim: 1 + M.rnd() * 3 }), fala = !!v.p.menuFala;
  if (!fala) { if (A.on) { A.on = 0; A.next = 0.1; } } else if ((A.next -= M.dt) <= 0) { A.on = 1 - A.on; A.next = A.on ? 1.1 + M.rnd() * 1.7 : 0.4 + M.rnd() * 1.1; if (A.on) { A.i = M.rnd() < 0.62 ? 1 : 0; A.duas = M.rnd() < 0.28; } }
  A.w += (A.on - A.w) * (1 - Math.exp(-5.5 * M.dt));
  const w = smooth(0, 1, A.w), t = M.clock;
  S.nom[0].s = -0.14; S.nom[1].s = 0.14; S.gazeCam = 0.9; S.headK = 0.72; S.sh[0] += 0.04; S.sh[1] += 0.04; S.el[0] += 0.12; S.el[1] += 0.12;
  for (let i = 0; i < 2; i++) {
    const g = w * (i === A.i || A.duas ? 1 : 0.06), sg = SG(i), m = 0.024 * Math.sin(t * 4.6 + i * 1.7) + 0.013 * Math.sin(t * 7.7);
    if (g < 0.01) continue;
    // Palma meio aberta para cima, na altura da barriga.
    aim(v, i, g, v.spine, set3([0, 0, 0], 0.31 + m * 0.4, 0.02 + m, sg * 0.19), set3(F3, 0.9, 0.34 + m * 5, -sg * 0.1), set3(N3, 0.05, 0.72, -sg * 0.72), set3(E3, -0.45, -1, sg * 0.5), 0.05, 0.14);
    S.sh[i] += 0.42 * g; S.el[i] += 0.95 * g; S.fist[i] = lerp(S.fist[i], 0.02, g);
  }
  if (!fala && (A.sim -= M.dt) <= 0) { if (A.sim < -0.75) A.sim = 2.5 + M.rnd() * 4.5; else S.nod -= 0.1 * bell(-A.sim / 0.75) * (0.6 + 0.4 * Math.cos(A.sim * 17)); }
}
// A boca e a cabeça de quem fala, em qualquer pose.
function talk(v, M) {
  M.voz = (M.voz || 0) + ((v.p.menuFala ? 1 : 0) - (M.voz || 0)) * (1 - Math.exp(-10 * M.dt)); if (M.voz < 0.01) return;
  const t = M.clock, w = M.voz;
  M.expr.open = Math.max(M.expr.open, w * 0.46 * Math.max(0, 0.55 * Math.sin(t * 12.7) + 0.45 * Math.sin(t * 7.9 + 1) + 0.12)); M.expr.raise = Math.max(M.expr.raise, w * (0.16 + 0.2 * Math.max(0, Math.sin(t * 1.9))));
  S.nod += w * (0.022 * Math.sin(t * 6.1) + 0.02 * Math.sin(t * 2.3)); S.head += w * 0.035 * Math.sin(t * 1.4); S.tilt += w * 0.03 * Math.sin(t * 1.1 + 2);
}

// ---------- comemora ----------
// Vibra sem parar igual: punho, peito aberto gritando, dedo para o céu, escudo, palmas no alto.
const CHEERS = {
  punho: { d: 2.4, f(v, M, w, u, t, i) {
    const p = Math.max(0, Math.sin(t * 9.5)) * bell(u * 1.05), sg = SG(i);
    S.sh[i] = lerp(S.sh[i], 0.95 - 0.35 * p, w); S.el[i] = lerp(S.el[i], 1.85 + 0.25 * p, w); S.ab[i] = lerp(S.ab[i], 0.28, w); S.tw[i] = lerp(S.tw[i], 0.55, w);
    S.fist[i] = 1; S.fist[1 - i] = 0.9 * w; S.el[1 - i] += 0.7 * w; S.ab[1 - i] += 0.12 * w;
    S.drop += 0.05 * p * w + 0.02 * w; S.lean -= (0.1 + 0.12 * p) * w; S.twist += sg * 0.14 * p * w; S.nod += 0.12 * w; M.expr.frown = 0.5 * w; M.expr.open = 0.75 * w;
  } },
  peito: { d: 2.6, f(v, M, w, u, t) {
    const s = 0.05 * Math.sin(t * 13) * bell(u);
    for (let j = 0; j < 2; j++) { S.sh[j] = lerp(S.sh[j], -0.12 + s, w); S.ab[j] = lerp(S.ab[j], 0.92, w); S.el[j] = lerp(S.el[j], 0.75, w); S.tw[j] = lerp(S.tw[j], -0.55, w); S.fist[j] = w; }
    S.lean += 0.17 * w; S.nod += 0.24 * w; S.drop += 0.03 * w; M.expr.open = w; M.expr.smile = 0.6 * w;
  } },
  ceu: { d: 2.7, f(v, M, w, u, t, i) {
    const sg = SG(i), b = 0.02 * Math.sin(t * 5);
    aim(v, i, w, v.spine, set3([0, 0, 0], 0.13 + b, 1.0, sg * 0.33), set3(F3, 0.1, 1, sg * 0.1), set3(N3, 0.9, 0, -sg * 0.45), set3(E3, 0.25, -0.1, sg), 0.0, 0.0);
    S.lean += 0.08 * w; S.nod += 0.34 * w; S.head += sg * 0.15 * w; S.sway -= sg * 0.08 * w; S.ab[1 - i] += 0.1 * w; S.fist[1 - i] = 0.7 * w; M.expr.smile = 0.8 * w; M.expr.raise = 0.5 * w;
  } },
  escudo: { d: 2.3, f(v, M, w, u, t) { // punho direito batendo no escudo (peito esquerdo)
    const k = 0.07 * Math.max(0, Math.sin(t * 10.5)) * bell(u * 1.05);
    onChest(v, 1, w, -1, k, 1);
    S.fist[0] = 0.8 * w; S.el[0] += 0.4 * w; S.nod += 0.1 * w; S.lean += 0.05 * w; M.expr.open = 0.5 * w; M.expr.frown = 0.3 * w;
  } },
  palmas: { d: 2.6, f(v, M, w, u, t) {
    clapHands(v, w, 0.5 - 0.5 * Math.cos(t * 13), 0.93, 0.3); S.nod += 0.16 * w; S.lean += 0.05 * w; S.drop += 0.012 * (1 - Math.cos(t * 6.5)) * w; M.expr.smile = 0.8 * w;
  } },
};
// A comemoração do personagem (player.celebration) parada no lugar, em laço: gesto,
// uma respirada, de novo. É a mesma do jogo (celebrate.js, KIND), com a pose dela
// passada para o corpo daqui; pés e quadril, quando ela manda neles, viram S.over e S.hip.
const SHOW = { aviao: 2.6, joelho: 2.5, salto: 2.2, soco: 2.2, ceu: 2.8, coracao: 2.8, abraco: 2.0, escudo: 2.6, ouvido: 2.8, silencio: 2.7, arqueiro: 2.5, maestro: 3.4, pipa: 3.2, remada: 3.2, danca: 3.2 }, REST = 0.55;
const MIRROR = ['lean', 'roll', 'twist', 'sway', 'head', 'nod', 'shift', 'fwdS', 'drop'], PT = { yawP: 0 };
function perform(v, M, kind) {
  let A = M.act;
  if (!A || A.kind !== kind) { if (A) takeSnap(v, 0.3); A = M.act = { kind, t: 0 }; }
  A.t += M.dt;
  const D = SHOW[kind];
  if (A.t > D + REST) A.t = 0;
  const w = smooth(0, 0.2, A.t) * (1 - smooth(D - 0.42, D, A.t)), t = PT;
  for (const k of MIRROR) t[k] = S[k];
  for (const k of ['th', 'kn', 'hx', 'hy', 'an', 'am']) t[k + 'L'] = t[k + 'R'] = 0;
  t.shL = S.sh[0]; t.shR = S.sh[1]; t.elL = S.el[0]; t.elR = S.el[1]; t.twL = S.tw[0]; t.twR = S.tw[1]; t.abd = (S.ab[0] + S.ab[1]) / 2; t.abA = (S.ab[0] - S.ab[1]) / 2;
  t.fly = -1; t.feet = null; v.hands.fist[0] = S.fist[0]; v.hands.fist[1] = S.fist[1];
  KIND[kind](v, t, A.t, w, A.t, 0, 1);
  if (kind === 'joelho') { // cai e levanta com os pés no ar: indo para trás rente ao chão, eles se arrastavam
    const F = [-0.4 * w, 0.13, 0.08 * w + 0.07 * bell(w), -1.45 * w]; placeFeet(v, t, w, 0.49, 0, 0, F, F);
  }
  for (const k of MIRROR) S[k] = t[k];
  S.sh[0] = t.shL; S.sh[1] = t.shR; S.el[0] = t.elL; S.el[1] = t.elR; S.tw[0] = t.twL; S.tw[1] = t.twR; S.ab[0] = t.abd + t.abA; S.ab[1] = t.abd - t.abA;
  S.fist[0] = v.hands.fist[0]; S.fist[1] = v.hands.fist[1];
  if (t.feet && w > 0.01) {
    S.hip = t.fly; S.hipW = w;
    const lw = smooth(0, 0.25, w); // (a altura do pé vai inteira quase até o fim: some depois do deslocamento)
    for (let i = 0; i < 2; i++) { const F = t.feet[i], N = S.nom[i]; S.over[i] = { f: lerp(N.f, F[0], w), s: lerp(N.s, SG(i) * F[1], w), y: FOOT + F[2] * lw, pitch: F[3] * w, yaw: N.yaw * (1 - 0.6 * w) }; }
  }
  M.expr.smile = 0.9; M.expr.open = 0.55 * w; M.expr.raise = 0.3; S.gazeCam = 0.8;
}

function cheer(v, M) {
  if (KIND[v.p.celebration]) { perform(v, M, v.p.celebration); return; }
  let A = M.act;
  if (!A || A.kind !== 'com') A = M.act = { kind: 'com', name: 'punho', t: 0, i: 1, gap: 0 };
  A.t += M.dt;
  const C = CHEERS[A.name], span = C.d + A.gap;
  M.expr.smile = 0.75; M.expr.raise = 0.3;
  if (A.t > span) {
    const list = Object.keys(CHEERS).filter((n) => n !== A.name && n !== A.old);
    A.old = A.name; A.name = list[Math.floor(M.rnd() * list.length)]; A.t = 0; A.i = M.rnd() < 0.75 ? 1 : 0; A.gap = 0.15 + M.rnd() * 0.9;
  }
  S.nom[0].s = -0.17; S.nom[1].s = 0.17; S.nom[0].f = 0.05; S.nom[1].f = -0.05; S.gazeCam = 0.7;
  // Quica de leve o tempo todo (joelhos), mais forte no gesto.
  S.drop += 0.012 + 0.008 * Math.sin(M.clock * 6.1); for (let j = 0; j < 2; j++) { S.el[j] = 0.55; S.ab[j] = 0.2; S.fist[j] = 0.6; }
  if (A.t <= C.d) { const D = CHEERS[A.name].d, w = smooth(0, 0.28, A.t) * (1 - smooth(D - 0.38, D, A.t)); CHEERS[A.name].f(v, M, w, A.t / D, A.t, A.i); }
}

// ---------- taça ----------
// v.menuProp é um nó preso à coluna (x à frente, y para cima, z para a direita) onde a vitrine
// pendura a taça, com a base em y = 0. As mãos seguram a base pelos dois lados: do peito ao
// alto, sacode, e volta ao peito para ser olhada.
const TACA = { sobe: 0.8, alto: 4.4, desce: 1.0, baixo: 3.4, raio: 0.136, h: 0.058 };
function trophy(v, M) {
  const P = v.menuProp || (v.menuProp = new THREE.Group()), C = TACA, A = M.act && M.act.kind === 'taca' ? M.act : (M.act = { kind: 'taca', t: -0.3 });
  if (P.parent !== v.spine) v.spine.add(P);
  A.t += M.dt; if (A.t > C.sobe + C.alto + C.desce + C.baixo) A.t = -0.3;
  const t = A.t, up = smooth(0, C.sobe, t) * (1 - smooth(C.sobe + C.alto, C.sobe + C.alto + C.desce, t)), k = bell((t - 0.6) / 2.9), sh = Math.sin(t * 11.5) * k, sw = Math.sin(M.clock * 1.7), br = 0.004 * Math.sin(M.br);
  // Sobe por fora do rosto, não através dele.
  P.position.set(lerp(0.325, 0.07, up) + 0.17 * bell(up), lerp(-0.15, 0.875, up) + br + 0.022 * Math.abs(sh), 0.012 * sh);
  P.rotation.set(0.07 * sh + 0.02 * sw * up, 0, lerp(-0.14, 0.04, up));
  for (let i = 0; i < 2; i++) {
    const sg = SG(i);
    aim(v, i, 1, P, set3([0, 0, 0], 0, C.h, sg * C.raio), set3(F3, lerp(1, 0.35, up), lerp(0.25, 1, up), -sg * 0.12), set3(N3, 0, 0, -sg), set3(E3, lerp(-0.7, -0.05, up), lerp(-1, -0.4, up), sg * lerp(0.6, 1, up)), 0.24, 0.34);
    S.sh[i] = lerp(0.6, 2.7, up); S.el[i] = lerp(1.4, 0.4, up); S.ab[i] = 0.25;
  }
  const olha = bell((t - 0.4) / 1.6), baixo = (1 - up) * bell((t - C.sobe - C.alto - C.desce - 0.2) / 2.4);
  S.nom[0].s = -0.17; S.nom[1].s = 0.17; S.nom[0].f = 0.05; S.nom[1].f = -0.05; S.gazeCam = 0.85;
  S.drop += 0.05 * bell((t + 0.3) / 0.55) + 0.010 * (1 - Math.cos(t * 11.5)) * k; S.lean += 0.06 * up - 0.02 * (1 - up) - 0.06 * bell((t + 0.3) / 0.55); S.nod += 0.3 * olha;
  M.gzDown = 0.75 * baixo; M.expr.smile = 0.9; M.expr.open = 0.75 * k; M.expr.raise = 0.35;
}

// ---------- mesa (entrevista) ----------
// Sentado atrás da mesa da vitrine (assento a 0,56 m, tampo a 0,81 m, que começa 0,2 m à frente do
// quadril), com os antebraços no tampo. Ouve um pouco, fala um pouco; falando, uma das mãos se abre.
const MESA = { quadril: 0.66, tampo: 0.815, pes: 0.33 };
function desk(v, M) {
  const C = MESA, A = M.act && M.act.kind === 'mesa' ? M.act : (M.act = { kind: 'mesa', fala: 0, w: 0, i: 1, next: 1.1, o: [{}, {}] });
  if ((A.next -= M.dt) <= 0) { A.fala = 1 - A.fala; A.next = A.fala ? 3.5 + M.rnd() * 4 : 1.6 + M.rnd() * 2.8; if (A.fala) A.i = M.rnd() < 0.6 ? 1 : 0; }
  A.w += (A.fala - A.w) * (1 - Math.exp(-4.5 * M.dt));
  const w = smooth(0, 1, A.w), t = M.clock, b = 0.003 * Math.sin(M.br);
  S.hip = C.quadril; S.hipW = 1; S.sway1 = 0.35; S.gazeCam = 0.75; S.lean -= 0.13 + 0.05 * w; S.nod += 0.05 + 0.03 * Math.sin(t * 2.3) * w; S.head += 0.05 * Math.sin(t * 1.3) * w;
  for (let i = 0; i < 2; i++) {
    const sg = SG(i), g = w * (i === A.i ? 1 : 0.12), m = 0.022 * Math.sin(t * 4.3 + i * 2) + 0.014 * Math.sin(t * 7.1), o = A.o[i];
    o.f = C.pes + (i ? 0.04 : -0.03); o.s = sg * 0.16; o.y = FOOT; o.pitch = 0; o.yaw = 0.18; S.over[i] = o;
    aim(v, i, 1, v.root, set3([0, 0, 0], lerp(0.44, 0.47, g), C.tampo + b + g * (0.125 + m), sg * lerp(0.095, 0.2, g)), set3(F3, lerp(0.5, 0.85, g), 0.38 * g, -sg * lerp(0.85, 0.12, g)), set3(N3, 0.1 * g, lerp(-1, 0.55, g), -sg * 0.75 * g), set3(E3, -0.5, -0.55, sg), lerp(0.2, 0.08, g), lerp(0.26, 0.14, g));
    S.sh[i] = 0.55; S.el[i] = 1.2; S.ab[i] = 0.3;
  }
  M.expr.open = w * 0.4 * Math.max(0, 0.55 * Math.sin(t * 12.7) + 0.45 * Math.sin(t * 7.9 + 1) + 0.12); M.expr.raise = 0.22 * w; M.expr.smile = 0.15;
}

// ---------- ao volante, no kart e no carro ----------
// Sentado, mãos no aro e pés nos pedais. player.menuKart, escrito a cada quadro por
// jogos/kart/modelo.js e jogos/baliza/carro.js: vira (rad que o volante girou, + à direita), gas e
// freio (0..1), lado e frente (−1..1: para onde a curva e a arrancada empurram o corpo), olha (rad,
// para onde vai a cabeça). Quem vai de carona (carona: 1) leva as mãos nas coxas; com susto (0..1),
// uma vai à alça do teto e a outra ao painel.
const RODA = { c: [0.28, 0.555, 0], n: [-0.55, 0.835, 0], a: [0.835, 0.55, 0], r: 0.158, quadril: 0.225, pe: 0.79, alto: 0.125 };
const PARADO = { vira: 0, gas: 0, freio: 0, lado: 0, frente: 0, olha: 0 };
// Onde vai cada mão do carona: [lugar, dedos, palma, cotovelo, dedos dobrados], no referencial do boneco.
// alca: 1 com a porta à direita, −1 à esquerda; 0, no meio do banco de trás, segura nos da frente.
const MAO = {
  coxa: (sg) => [[0.33, 0.345, sg * 0.13], [0.95, -0.1, -sg * 0.25], [0, -1, 0], [-0.5, -0.2, sg], 0.25],
  alca: (sg) => [[0.12, 1.03, sg * 0.25], [0.25, 0.9, -sg * 0.2], [0.35, 0, sg], [-0.1, -1, sg * 0.3], 1.2],
  painel: (sg) => [[0.6, 0.63, -sg * 0.08], [0.5, 0.85, 0], [1, -0.2, 0], [-0.2, -0.6, -sg * 0.8], 0.1],
  banco: (sg) => [[0.5, 0.68, sg * 0.21], [0.7, 0.5, 0], [0.2, -1, 0], [-0.3, -0.7, sg], 0.7],
};
function passenger(v, K) {
  const su = smooth(0, 1, K.susto || 0);
  for (let i = 0; i < 2; i++) {
    const sg = SG(i), porta = K.alca || 0, a = MAO.coxa(sg), b = porta ? (sg === porta ? MAO.alca(sg) : MAO.painel(-sg)) : MAO.banco(sg), m = (k) => a[k].map((x, n) => x + (b[k][n] - x) * su), dobra = lerp(a[4], b[4], su);
    aim(v, i, 1, v.root, m(0), m(1), m(2), m(3), dobra, dobra); S.sh[i] = 0.6 + 0.8 * su; S.el[i] = 1.1; S.ab[i] = 0.25;
  }
}
function driver(v, M) {
  const C = RODA, K = v.p.menuKart || PARADO, g = M.gz, A = M.act && M.act.kind === 'kart' ? M.act : (M.act = { kind: 'kart', o: [{}, {}] });
  S.hip = C.quadril; S.hipW = 1; S.sway1 = 0.15; S.lean += 0.27 - 0.09 * K.frente * (K.frente < 0 ? -1 : -0.5); S.roll += 0.13 * K.lado; S.twist += 0.10 * clamp(K.vira, -1, 1); S.tilt -= 0.16 * K.lado; S.nod -= 0.2;
  // Os olhos vão na frente do kart, para onde a curva sai.
  g.ty = K.olha; g.tp = -0.05; g.next = 1; g.cam = false;
  for (let i = 0; i < 2; i++) {
    const sg = SG(i), o = A.o[i], pisa = i ? K.gas : K.freio; o.f = C.pe + 0.02 * pisa; o.s = sg * 0.15; o.y = C.alto + 0.012 * pisa; o.pitch = 0.98 - 0.34 * pisa; o.yaw = 0.06; S.over[i] = o;
    // As mãos vão com o aro até onde o braço alcança.
    const q = clamp(sg * 1.38 + K.vira, i ? 0.1 : -2.35, i ? 2.35 : -0.1), c = Math.cos(q), s = Math.sin(q), r = C.r, [ax, ay] = C.a, [nx, ny] = C.n;
    if (K.carona) continue;
    const P = [C.c[0] + ax * c * r + nx * 0.012, C.c[1] + ay * c * r + ny * 0.012, s * r]; set3(F3, -nx * 0.75 + ax * 0.35, -ny * 0.75 + ay * 0.35, sg * 0.08); set3(N3, -ax * c, -ay * c, -s); set3(E3, -0.35, -0.8, sg * 0.8);
    aim(v, i, 1, v.root, P, F3, N3, E3, 0.92, 0.95); S.sh[i] = 0.75; S.el[i] = 1.35; S.ab[i] = 0.28; S.fist[i] = 1;
  }
  if (K.carona) { passenger(v, K); const su = smooth(0, 1, K.susto || 0); M.expr.open = 0.55 * su; M.expr.raise = 0.1 + 0.8 * su; M.expr.smile = M.expr.frown = 0; return; }
  M.expr.open = 0; M.expr.raise = 0.15; M.expr.smile = 0.05; M.expr.frown = 0.25;
}

// ---------- luvas (goleiro) ----------
const GLOVES = {
  // Uma mão aperta a tira do pulso da outra (e puxa duas vezes).
  tira: { d: 3.0, f(v, M, w, u, t, i) {
    const o = 1 - i, sg = SG(o), pull = 0.016 * Math.max(0, Math.sin(t * 6.5)) * bell(u * 1.1 - 0.05);
    // Braço que recebe: antebraço atravessado na frente da barriga.
    aim(v, o, w, v.spine, set3([0, 0, 0], 0.33, 0.175, sg * 0.03), set3(F3, 0.42, 0.42, -sg * 0.8), set3(N3, -0.4, -0.85, 0), set3(E3, -0.15, -1, sg * 0.7), 0.25 + 0.3 * Math.sin(t * 6.5), 0.25);
    const arm = o ? v.armR : v.armL;
    aim(v, i, w, arm.skin[1], set3([0, 0, 0], 0.05, -0.235 + pull, sg * 0.018), set3(F3, 0.1, 0.12, sg), set3(N3, -1, 0, -0.1 * sg), set3(E3, 0.05, -1, -sg * 0.7), 0.95, 0.85);
    S.nod -= 0.42 * w; S.lean -= 0.05 * w; M.gzDown = w;
  } },
  bate: { d: 1.6, f(v, M, w, u, t) { clapHands(v, w, 0.5 - 0.5 * Math.cos(t * 12), 0.16, 0.34); S.nod += 0.03 * w; } },
  // Soca a palma da outra luva.
  soca: { d: 2.0, f(v, M, w, u, t, i) {
    const o = 1 - i, sg = SG(o), k = 0.1 * (0.5 + 0.5 * Math.cos(t * 11.5));
    aim(v, o, w, v.spine, set3([0, 0, 0], 0.34, 0.17, sg * 0.045), set3(F3, 0.75, 0.6, sg * 0.1), set3(N3, -0.35, 0.1, -sg), set3(E3, -0.2, -1, sg * 0.8), 0.15, 0.2);
    aim(v, i, w, v.spine, set3([0, 0, 0], 0.325, 0.17, sg * (0.012 - k)), set3(F3, 0.55, 0.1, sg * 0.85), set3(N3, -0.3, -1, 0), set3(E3, -0.4, -0.5, -sg), 1.45, 1.6);
    S.nod -= 0.12 * w;
  } },
  // Braços soltos, abre e fecha os dedos.
  solta: { d: 3.4, f(v, M, w, u, t) { for (let j = 0; j < 2; j++) { S.el[j] += 0.35 * w; S.sh[j] += 0.12 * w; S.fist[j] = lerp(S.fist[j], 0.25 - 0.5 * Math.cos(t * 4.2 + j), w); } } },
};
function gloves(v, M) {
  let A = M.act;
  if (!A || A.kind !== 'luv') A = M.act = { kind: 'luv', name: 'tira', t: 0, i: 1, gap: 0.1 };
  A.t += M.dt;
  if (A.t > GLOVES[A.name].d + A.gap) {
    const nx = { tira: ['tira', 'bate', 'soca'], bate: ['solta', 'tira'], soca: ['solta', 'bate'], solta: ['tira', 'soca', 'bate'] }[A.name];
    const was = A.name; A.name = nx[Math.floor(M.rnd() * nx.length)]; A.i = was === 'tira' && A.name === 'tira' ? 1 - A.i : M.rnd() < 0.6 ? 1 : 0; A.t = 0; A.gap = A.name === 'solta' ? 0.6 : 0.12;
  }
  S.nom[0].s = -0.17; S.nom[1].s = 0.17; S.gazeCam = 0.65; M.gzDown = 0;
  const C = GLOVES[A.name];
  if (A.t <= C.d) C.f(v, M, smooth(0, 0.4, A.t) * (1 - smooth(C.d - 0.42, C.d, A.t)), A.t / C.d, A.t, A.i);
}

// ---------- perfilado (hino, entrada em campo) ----------
function lineUp(v, M) {
  const k = v.p.id % 3, b = 0.004 * Math.sin(M.br);
  S.nom[0].s = -0.1; S.nom[1].s = 0.1; S.nom[0].f = S.nom[1].f = 0; S.nom[0].yaw = S.nom[1].yaw = 0.3;
  S.lean += 0.045; S.nod += 0.03; S.sway1 = 0.45; S.gazeCam = 0.15; S.headK = 0.3; M.calm = true;
  S.ab[0] = S.ab[1] = 0.1; S.tw[0] = S.tw[1] = 0.35; S.el[0] = S.el[1] = 0.16;
  if (k === 0) {
    // Mão direita no peito, sobre o escudo.
    S.sh[1] = 0.6; S.el[1] = 1.6; S.tw[1] = 1;
    onChest(v, 1, 1);
  } else if (k === 1) {
    // Mãos juntas nas costas, uma segurando a outra.
    S.sh[0] = S.sh[1] = -0.45; S.el[0] = S.el[1] = 0.8; S.tw[0] = S.tw[1] = 1.3;
    torsoPt(v, 0.965, 2.95, -1, T0);
    aim(v, 0, 1, T0.on, set3([0, 0, 0], T0.p[0] - 0.012, T0.p[1], -0.02), set3(F3, -0.1, -0.35, 1), set3(N3, -1, 0, 0), set3(E3, -0.6, 0.1, -1), 0.3, 0.4);
    aim(v, 1, 1, T0.on, set3([0, 0, 0], T0.p[0] - 0.045, T0.p[1] - 0.005, 0.005), set3(F3, -0.05, -0.3, -1), set3(N3, 1, 0, 0), set3(E3, -0.6, 0.1, 1), 0.45, 0.5);
  }
}

// ---------- corpo em pé: peso, respiração, olhar, passos ----------
function weight(v, M, P, dt) {
  const calm = P.calm ? 0.35 : 1;
  if (P.fixWs !== undefined) M.wsGoal = P.fixWs;
  else if (!P.free) {
    if ((M.wsNext -= dt) <= 0 && !(M.fid && (FID[M.fid.n].foot || FID[M.fid.n].big))) {
      const r = M.rnd(), old = M.wsGoal || 0;
      // Quase sempre muda para a outra perna; às vezes fica dividido.
      M.wsGoal = calm * (r < 0.18 ? 0.15 * (M.rnd() - 0.5) : (old > 0.1 ? -1 : old < -0.1 ? 1 : r < 0.6 ? 1 : -1) * (0.7 + 0.35 * M.rnd()));
      M.wsNext = 3.4 + M.rnd() * 5.6;
      M.jit = [0, 1].map(() => ({ f: (M.rnd() - 0.5) * 0.09, s: M.rnd() * 0.03, yaw: (M.rnd() - 0.3) * 0.22 }));
    }
  }
  M.pressa = Math.max(0, M.pressa - dt);
  const w = P.free ? 11 : M.pressa > 0 ? 6.5 : 2.6, z = P.free ? 0.85 : 1;
  const h = Math.max(1, Math.ceil(dt * 120)), q = dt / h;
  for (let i = 0; i < h; i++) { M.wsV += (w * w * ((M.wsGoal || 0) - M.ws) - 2 * z * w * M.wsV) * q; M.ws += M.wsV * q; }
  M.br += M.brR * dt; M.brR += ((1.45 + 0.35 * Math.sin(M.clock * 0.17)) * (P.free ? 1.5 : 1) - M.brR) * Math.min(1, dt);
  // Respiração: puxa mais rápido do que solta.
  const b = Math.sin(M.br + 0.35 * Math.sin(M.br)), n1 = Math.sin(M.clock * 0.53) + 0.6 * Math.sin(M.clock * 0.91 + 2), n2 = Math.sin(M.clock * 0.67 + 1) + 0.6 * Math.sin(M.clock * 1.13);
  S.shift += 0.046 * M.ws + 0.0035 * n1 * S.sway1; S.fwdS += 0.004 * n2 * S.sway1;
  S.roll += -1.7 * 0.046 * M.ws; S.sway += 1.75 * 0.046 * M.ws + 0.006 * n1;
  S.lean += 0.012 * b + 0.007 * n2 * S.sway1; S.nod -= 0.008 * b;
  for (let i = 0; i < 2; i++) { S.ab[i] += 0.014 * b; S.sh[i] += 0.012 * b + 0.012 * n2; S.el[i] += 0.02 * Math.sin(M.clock * 0.41 + i * 2.2); }
  S.twist += 0.03 * M.ws + 0.012 * Math.sin(M.clock * 0.37);
}

function gaze(v, M, dt) {
  const g = M.gz, B = M.watch;
  // Trocou para onde olhar (corte de câmera, outra pessoa): vira logo.
  if (g.eye !== v.p.menuEye) { g.eye = v.p.menuEye; g.next = 0; g.ja = true; }
  g.next -= dt;
  if (B) {
    v.head.getWorldPosition(_a); toRoot(v, _a, _a);
    const wx = B.x - _a.x, wz = B.z - _a.z;
    g.ty = clamp(Math.atan2(wz, Math.max(0.12, wx)), -0.8, 0.8); g.tp = clamp(Math.atan2(B.y - _a.y, Math.max(0.2, Math.hypot(wx, wz))), -1.0, 0.75); g.next = 0;
  } else if (g.next <= 0) {
    if (M.rnd() < S.gazeCam || g.ja) {
      g.ja = false;
      g.ty = 0; g.tp = 0.02; g.cam = true;
      g.next = 1.8 + M.rnd() * 3.4;
    } else {
      // Um lado, o outro, o chão à frente; longe quase sempre na horizontal.
      const q = M.rnd(); g.cam = false;
      g.ty = (v.p.menuLado || (M.rnd() < 0.5 ? -1 : 1)) * (0.25 + 0.65 * M.rnd()) * (M.calm ? 0.4 : 1); g.tp = q < 0.25 ? -0.55 : q < 0.4 ? 0.16 : 0.0 - 0.1 * M.rnd();
      if (M.calm) g.tp *= 0.3;
      g.next = 0.9 + M.rnd() * 2.2;
    }
  }
  // Na câmera ele acompanha enquanto o corpo vira, até onde o pescoço deixa; de costas, olha para a frente.
  const E = v.p.menuEye; let atras = false;
  if (E && !B && g.cam) {
    v.root.updateWorldMatrix(false, false); _a.set(E.x, E.y, E.z); toRoot(v, _a, _a); // (no primeiro quadro a matriz ainda é a de antes de ele ir para o lugar)
    const a = Math.atan2(_a.z, _a.x), fica = 1 - smooth(1.5, 2.1, Math.abs(a)); atras = fica < 0.5;
    g.ty = clamp(a, -1.1, 1.1) * fica; g.tp = clamp(Math.atan2(_a.y - 1.66, Math.hypot(_a.x, _a.z)), -0.4, 0.4) * fica;
  }
  let ty = g.ty, tp = g.tp + S.gazeNod;
  if (M.gzBias) { ty = lerp(ty, M.gzBias, 0.8); M.gzBias = 0; }
  if (M.gzDown) { ty *= 1 - M.gzDown; tp = lerp(tp, -0.75, M.gzDown); }
  // Olhos vão na hora; a cabeça vem atrás, uma parte do caminho (mola).
  const h = Math.max(1, Math.ceil(dt * 120)), q = dt / h, w = B ? 13 : 5.5;
  for (let i = 0; i < h; i++) {
    g.hv += (w * w * (ty * S.headK - g.hy) - 2 * 0.95 * w * g.hv) * q; g.hy += g.hv * q;
    g.hpv += (w * w * (tp * (S.headK + 0.1) - g.hp) - 2 * 0.95 * w * g.hpv) * q; g.hp += g.hpv * q;
  }
  S.head += g.hy; S.nod += g.hp;
  // Ponto do olhar no mundo (body/index.js: face).
  const yw = -v.root.rotation.y + ty, r = 4, L = M.look;
  if (B) { _a.set(B.x, B.y, B.z); v.root.localToWorld(_a); L.x = _a.x; L.y = _a.y; L.z = _a.z; }
  else if (g.cam && E && !M.gzDown && !atras && S.gazeNod > -0.2) { L.x = v.p.menuEye.x; L.y = v.p.menuEye.y; L.z = v.p.menuEye.z; }
  else { L.x = v.root.position.x + Math.cos(yw) * Math.cos(tp) * r; L.y = v.root.position.y + 1.66 + Math.sin(tp) * r; L.z = v.root.position.z + Math.sin(yw) * Math.cos(tp) * r; }
  v.lookAt = L;
}
const _a = new THREE.Vector3();
const toRoot = (v, w, o) => o.copy(w).applyMatrix4(_ri.copy(v.root.matrixWorld).invert());
const _ri = new THREE.Matrix4();

// Virando (a câmera foi para as costas, ou alguém roda o boneco): o quadril fica com os pés, o peito e a
// cabeça vão na frente e os pés acompanham em passos curtos, um de cada vez.
function giro(v, M, dt) {
  const y = -v.root.rotation.y, d = M.rumo === undefined || M.fresh ? 0 : angleDiff(M.rumo, y); M.rumo = y;
  M.giro += (clamp(dt > 0 ? d / dt : 0, -8, 8) - M.giro) * (1 - Math.exp(-11 * dt));
  const fi = clamp((M.foot[1].yaw - M.foot[0].yaw) / 2, -0.9, 0.9), k = smooth(0.06, 0.30, Math.abs(fi)), a = fi * k, r = Math.abs(M.giro);
  S.yawP -= 0.45 * a; S.twist += 0.35 * a; S.head += -0.45 * a + clamp(0.10 * M.giro, -0.42, 0.42); S.tilt += clamp(0.018 * M.giro, -0.07, 0.07);
  S.drop += 0.004 * Math.min(r, 4); for (let i = 0; i < 2; i++) { S.ab[i] += 0.035 * Math.min(r, 4); S.el[i] += 0.05 * Math.min(r, 4); S.sh[i] += SG(i) * clamp(-0.05 * M.giro, -0.2, 0.2); }
}
function virando(M, P) {
  if (P.free || P.fixWs !== undefined || S.hip > 0) return;
  const E = M.foot.map((F, i) => (F.set ? SG(i) * (F.yaw - S.nom[i].yaw) : 0)), roda = (o, a, k) => { const c = Math.cos(a), s = Math.sin(a), f = o.f, l = o.s; o.f = c * f - s * l; o.s = s * f + c * l; o.yaw += k * a; };
  // Rodado depressa demais para os passos: o pé vai junto, no limite da perna.
  E.forEach((e, i) => { const x = e - clamp(e, -0.85, 0.85); if (x) { roda(M.foot[i], -x, SG(i)); E[i] = e - x; } });
  const A = Math.abs(E[0]), B = Math.abs(E[1]), r = Math.abs(M.giro);
  if (M.step || S.over[0] || S.over[1] || M.foot[0].over || M.foot[1].over || Math.max(A, B) < (r > 0.5 ? 0.16 : 0.40)) return;
  // Abre com o pé do lado para onde vira; depois é o outro, a não ser que ele já esteja quase no lugar.
  let i = 1 - M.ultimo; if (r > 0.5 && Math.max(A, B) < 0.32 && Math.abs(A - B) < 0.05) i = M.giro > 0 ? 1 : 0; else if (Math.min(A, B) < 0.12 || Math.abs(E[i]) < 0.5 * Math.abs(E[1 - i])) i = A > B ? 0 : 1;
  const F = M.foot[i], N = S.nom[i], g = { f: N.f, s: N.s, yaw: N.yaw }; roda(g, clamp(0.2 * M.giro, -0.5, 0.5), SG(i));
  M.step = { i, t: 0, f: F.f, s: F.s, yaw: F.yaw, gf: g.f, gs: g.s, gy: g.yaw, d: clamp(0.36 - 0.045 * r, 0.21, 0.36) };
  M.ultimo = i; M.wsGoal = i ? -0.6 : 0.6; M.pressa = 0.5; M.wsNext = 0.7;
}

// Pés: plantados; quando o peso sai de um deles e ele está longe de onde a pose o
// quer, dá um passo. over: a pose manda no pé (na bola, no ar).
function feet(v, M, P, dt) {
  virando(M, P);
  const J = M.jit || (M.jit = [{ f: 0, s: 0, yaw: 0 }, { f: 0, s: 0, yaw: 0 }]);
  for (let i = 0; i < 2; i++) {
    const F = M.foot[i], sg = SG(i), jk = P.calm || P.free ? 0.3 : 1, N = S.nom[i];
    const gf = N.f + J[i].f * jk, gs = N.s + sg * J[i].s * jk, gy = N.yaw + J[i].yaw * jk;
    if (!F.set) { F.f = gf; F.s = gs; F.yaw = gy; F.set = true; }
    const loose = (i ? -M.ws : M.ws), O = S.over[i];
    if (!M.step && !O && !F.over && !(M.fid && FID[M.fid.n].big) && loose > (P.free ? -0.2 : 0.3) && Math.hypot(gf - F.f, gs - F.s) + 0.12 * Math.abs(gy - F.yaw) > 0.045) {
      M.step = { i, t: 0, f: F.f, s: F.s, yaw: F.yaw, gf, gs, gy, d: 0.3 + 0.5 * Math.hypot(gf - F.f, gs - F.s) };
    }
    let up = 0;
    if (M.step && M.step.i === i) {
      const s = M.step; s.t += dt / s.d; const u = Math.min(1, s.t), e = smooth(0.12, 0.88, u);
      F.f = lerp(s.f, s.gf, e); F.s = lerp(s.s, s.gs, e); F.yaw = lerp(s.yaw, s.gy, e); up = bell(u) ** 2;
      if (u >= 1) M.step = null;
    }
    // Perna sem peso: o calcanhar sobe e o joelho dobra (o pé gira na ponta).
    M.free[i] += ((!M.step && !O && !P.free ? smooth(0.35, 0.95, loose) : 0) - M.free[i]) * (1 - Math.exp(-4 * dt));
    const pt = -(P.calm ? 0.1 : 0.26) * M.free[i] - 0.3 * up, X = _x0;
    const sl = TOE * (1 - Math.cos(pt)) - 0.045 * Math.sin(pt);
    X.f = F.f + sl * Math.cos(F.yaw); X.s = F.s + sl * Math.sin(F.yaw) * sg; X.y = toeUp(pt) + 0.05 * up; X.pitch = pt; X.yaw = F.yaw;
    // Trocar entre o pé plantado e o pé da pose passa pelo ar.
    const on = O ? 1 : 0;
    if (on !== F.over) { F.over = on; F.from = { ...F.x }; F.bt = 0; }
    const D = O || X;
    if (F.bt < 1 && !M.fresh && (!P.free || M.t < 0.4)) {
      F.bt = Math.min(1, F.bt + dt / 0.38); const e = smooth(0, 1, F.bt), A = F.from, far = Math.min(0.09, 0.35 * Math.hypot(A.f - D.f, A.s - D.s));
      for (const k of ['f', 's', 'y', 'pitch', 'yaw']) F.x[k] = lerp(A[k], D[k], e);
      F.x.y += far * bell(F.bt);
    } else { F.bt = 1; for (const k of ['f', 's', 'y', 'pitch', 'yaw']) F.x[k] = D[k]; }
  }
}
const _x0 = { f: 0, s: 0, y: 0, pitch: 0, yaw: 0 };

// Pose → ângulos: altura do quadril pelos pés no chão e pernas pela cinemática inversa.
const NO = { lean: 0, roll: 0, twist: 0, nod: 0, headRoll: 0, armF: 0, armS: 0, comp: 0 }, RW = [0, 0], AN = { f: 0, s: 0, y: 0 };
function solve(v, M) {
  const c = M.c, K = M.K;
  c.lean = S.lean; c.roll = S.roll; c.twist = S.twist; c.yawP = S.yawP; c.sway = S.sway; c.head = S.head; c.nod = S.nod; c.drop = 0; c.shift = S.shift; c.fwdS = S.fwdS;
  c.shL = S.sh[0]; c.shR = S.sh[1]; c.elL = S.el[0]; c.elR = S.el[1]; c.abd = (S.ab[0] + S.ab[1]) / 2; c.abA = (S.ab[0] - S.ab[1]) / 2; c.twL = S.tw[0]; c.twR = S.tw[1];
  const pel = -c.twist * 0.5 + c.yawP;
  let H = 9;
  for (let i = 0; i < 2; i++) {
    const X = M.foot[i].x, sg = SG(i), o = X.s - c.shift - sg * 0.1, f = X.f - c.fwdS;
    c[i ? 'hyR' : 'hyL'] = X.yaw + (i ? pel : -pel); c[i ? 'anR' : 'anL'] = X.pitch; c[i ? 'amR' : 'amL'] = 0;
    // (Pé no ar ou na bola não sustenta: só não pode ficar fora do alcance.)
    const air = smooth(0.09, 0.2, X.y - (toeUp(X.pitch) - FOOT) );
    H = Math.min(H, Math.sqrt(Math.max(0.1, (LMAX - 0.004) ** 2 - f * f - o * o)) + X.y + sg * 0.1 * Math.sin(c.roll) + air * 0.5);
  }
  H -= S.drop;
  // (A altura do gesto parte da que valia antes dele; ao sair, chega na de agora, sem degrau.)
  if (S.hip > 0) H = S.hip + clamp(H - v.locoH, -0.06, 0.06) * (1 - S.hipW) ** 2; else v.locoH = H;
  K.set(c);
  for (let i = 0; i < 2; i++) {
    const X = M.foot[i].x; let tf = X.f, ts = X.s, ty = X.y;
    for (let it = 0; it < 4; it++) {
      K.plantIK(i, tf, ts, ty, H);
      K.th[i] = IKO.th; K.kn[i] = IKO.kn; K.hx[i] = IKO.hx;
      const A = K.ankleAt(i, AN), a = X.f - A.f, b = X.s - A.s, y = X.y - (H + A.y);
      if (Math.abs(a) + Math.abs(b) + Math.abs(y) < 0.0008) break;
      tf += a; ts += b; ty += y;
    }
    // Sentado, com a perna quase deitada, a conta não sobe o pé até a altura pedida: a coxa sobe o que falta.
    const ao = X.f - c.fwdS;
    if (S.hip > 0 && ao > 0.4) K.th[i] += Math.max(0, X.y - H - K.ankleAt(i, AN).y) / ao;
    c[i ? 'thR' : 'thL'] = K.th[i]; c[i ? 'knR' : 'knL'] = K.kn[i]; c[i ? 'hxR' : 'hxL'] = K.hx[i];
  }
  v.body.position.y = H;
  NO.headRoll = S.tilt;
  poseRig(v, c, K, RW, false, NO);
  v.hands.fist[0] = S.fist[0]; v.hands.fist[1] = S.fist[1];
}

// Mistura entre duas poses: tronco, cabeça e braços saem de onde estavam (as
// pernas se resolvem dando passo). No meio do caminho os braços abrem um pouco,
// para a mão não atravessar o corpo.
const JT = (v) => [v.body, v.lomb, v.torax, v.head, v.armL.shoulder, v.armL.elbow, ...v.armL.hand, v.armR.shoulder, v.armR.elbow, ...v.armR.hand];
// (onda: o quadril e o olhar saem primeiro, depois o peito, os ombros, os cotovelos e as mãos; um braço antes do outro.)
export function takeSnap(v, dur = 0.6, onda = false) {
  const j = v.jt || (v.jt = JT(v)), n = v.armL.hand.length + 2;
  v.snap = { t: 0, dur, q: j.map((o) => o.quaternion.clone()), de: onda ? j.map((_, i) => (i < 4 ? [0, 0.05, 0.10, 0][i] : 0.12 + 0.05 * Math.min(2, (i - 4) % n) + (i - 4 < n ? 0 : 0.07))) : null };
}
const _qo = new THREE.Quaternion(), AXX = new THREE.Vector3(1, 0, 0);
export function mixSnap(v, dt) {
  const Z = v.snap; if (!Z) return;
  Z.t += dt; const e = smooth(0, Z.dur, Z.t);
  if (e >= 1) { v.snap = null; return; }
  v.jt.forEach((o, i) => { o.quaternion.slerpQuaternions(Z.q[i], _qo.copy(o.quaternion), Z.de ? smooth(Z.de[i], Z.de[i] + 0.7, Z.t / Z.dur) : e); });
  const op = 0.22 * bell(e);
  v.armL.shoulder.quaternion.premultiply(_qo.setFromAxisAngle(AXX, op)); v.armR.shoulder.quaternion.premultiply(_qo.setFromAxisAngle(AXX, -op));
}

// Da corrida para a pose, sem corte: o corpo sai de onde estava e os pés ficam onde pisam (o
// caminho de volta é PlayerView.leaveMenu).
export function entraNaPose(v) {
  const M = v.menu = makeState(v), { x, z } = v.root.position, y = -v.root.rotation.y, c = Math.cos(y), s = Math.sin(y);
  M.foot.forEach((F, i) => { const dx = v.plant[i].x - x, dz = v.plant[i].z - z; F.f = c * dx + s * dz; F.s = -s * dx + c * dz; F.yaw = SG(i) * angleDiff(y, v.plantYaw[i]); F.set = true; });
}

// Reação pedida pela tela: a de antes sai logo, o peso vai para a outra perna se ela for do pé, e ela entra.
function pedido(M, P, p, dt) {
  const G = p.menuGesto; if (G && G !== M.pedido) { M.pedido = G; const F = FID[G.n]; M.fila = F && P.fid.length && !(F.duas && P.side !== undefined) ? { n: G.n, i: P.side ?? G.i, t: 0 } : null; }
  const Q = M.fila; if (!Q) return;
  if (M.fid) { M.fid.sai ??= M.fid.t; return; }
  const F = FID[Q.n]; Q.t += dt;
  if ((F.livre || F.foot) && Q.t < 1.2) {
    if (M.step || Math.abs(M.giro) > 0.4) return; // (acaba de virar antes)
    const pe = Q.i ?? (M.ws > 0 ? 0 : 1);
    if (F.livre && (pe ? -M.ws : M.ws) < 0.5) { M.wsGoal = pe ? -1 : 1; M.wsNext = Math.max(M.wsNext, 1); M.pressa = 0.3; return; }
  }
  M.fid = { n: Q.n, t: 0, i: F.livre ? (M.ws > 0 ? 0 : 1) : Q.i ?? (M.rnd() < 0.5 ? 0 : 1), v: M.rnd() }; M.last = Q.n; M.fila = null; M.fidNext = Math.max(M.fidNext, F.d + 3);
}

// Corte de cena: ele já aparece pisando no lugar novo.
export function pousa(v) { const M = v.menu; if (M) { M.foot.forEach((F) => { F.set = false; }); M.step = null; M.raiz = null; M.rumo = undefined; M.giro = 0; } }

export function menuUpdate(v, dt) {
  const p = v.p, first = !v.menu, M = v.menu || (v.menu = makeState(v));
  let name = POSES[p.menuPose] ? p.menuPose : 'espera';
  M.dt = dt; M.clock += dt; M.t += dt; M.seenT += dt;
  if (name !== M.pose || (Number.isFinite(p.menuT) && p.menuT < M.seenT - 0.5 && p.menuT < 0.3)) {
    if (!first) takeSnap(v, 0.85, true);
    M.from = first || !M.ball.on ? null : M.at.clone();
    M.pose = name; M.t = 0; M.act = null; M.fid = null; M.fidNext = 2.5 + M.rnd() * 3.5; M.alt = undefined; M.wsNext = 0; M.calm = false; M.gzDown = 0; M.step = null; M.jit = null;
  }
  M.seenT = Number.isFinite(p.menuT) ? p.menuT : M.t;
  const P = POSES[name], X = M.expr;
  M.fresh = first;
  X.open = X.raise = X.frown = 0; X.smile = 0.12;
  M.watch = null; M.ball.on = false;
  base();
  if (!P.free && P.fixWs === undefined) anchor(v, M, true);
  // Ajeitadas: uma de cada vez, sem repetir a anterior.
  if (!M.fid && P.fid.length && (M.fidNext -= dt) <= 0) {
    let n = P.fid[Math.floor(M.rnd() * P.fid.length)]; if (n === M.last) n = P.fid[(P.fid.indexOf(n) + 1) % P.fid.length];
    if (!((FID[n].foot || FID[n].big) && Math.abs(M.ws) < 0.55)) { M.fid = { n, t: 0, i: M.rnd() < 0.5 ? 0 : 1, v: M.rnd() }; M.last = n; if (P.side !== undefined && !FID[n].foot) M.fid.i = P.side; }
    M.fidNext = (4 + M.rnd() * 6.5) * (P.every || 1);
  }
  pedido(M, P, p, dt);
  weight(v, M, P, dt);
  P.f(v, M, dt); talk(v, M);
  if (M.fid) {
    const F = FID[M.fid.n], t = (M.fid.t += dt), u = t / F.d, sai = M.fid.sai === undefined ? 1 : 1 - smooth(0, 0.3, t - M.fid.sai);
    if (u >= 1 || sai <= 0) M.fid = null; else F.f(v, M, smooth(0, 0.38, t) * (1 - smooth(F.d - 0.42, F.d, t)) * sai, u, t, M.fid.i);
  }
  if (M.espelho || M.oiOlha) { if (!M.gz.cam) { M.gz.ja = true; M.gz.next = 0; } else M.gz.next = Math.max(M.gz.next, 0.6); M.espelho = 0; M.oiOlha = false; }
  giro(v, M, dt);
  gaze(v, M, dt);
  feet(v, M, P, dt);
  solve(v, M);
  applyHands(v, dt);
  mixSnap(v, dt);
  groundBoots(v);
  v.expr = X;
  updateBody(v, dt, null);
  v.cur = M.c;
}

// Centro da bola da pose, no mundo (depois de update). null: a pose não tem bola.
export function menuBall(v, out) {
  const M = v.menu;
  if (!M || !M.ball.on) return null;
  const B = M.ball;
  out.set(B.x, B.y, B.z).applyMatrix4(B.frame ? B.frame.matrixWorld : v.root.matrixWorld);
  // De uma pose com bola para outra com bola: ela vai da mão ao pé (caindo) ou do pé à mão.
  if (M.from && M.t < BALLT) {
    const u = M.t / BALLT, e = smooth(0, 1, u), y = out.y < M.from.y ? u * u : 1 - (1 - u) * (1 - u);
    out.set(lerp(M.from.x, out.x, e), lerp(M.from.y, out.y, y), lerp(M.from.z, out.z, e));
  }
  M.at.copy(out);
  return out;
}
const BALLT = 0.45;

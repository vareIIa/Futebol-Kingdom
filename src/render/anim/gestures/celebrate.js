// Gol: o desenho da comemoração. A simulação (sim/celebration.js, que explica os campos celeb*)
// move todo mundo e diz o que cada um está fazendo; aqui sai o corpo.
//
// Quem comemora tem um jeito de base (solto e gritando, para quem fez o gol; o do papel dele, para
// o companheiro) e, por cima, o gesto em curso (festejos.js, juntos.js). Trocar de gesto (celebN) é
// passar de um para o outro: o novo entra enquanto o velho sai, e os pés que um gesto tinha voltam à
// corrida de onde estavam (releaseFeet). As mãos vão em camadas (v.hands.sobe, reach.js), para nenhum
// destino tomar o lugar do outro de uma vez: 0 correndo ou de longe, 1 parado ou perto, 2 o braço em
// quem chegou, 3 o gesto que sai, 4 o que entra.
// Quem sofreu usa as reações de react.js.
import { clamp } from '../../../sim/util.js';
import { SIM_DT } from '../../../config.js';
import { GESTOS, ladoDaCamera } from '../../../sim/festa.js';
import { smooth } from '../rig.js';
import { aim } from './reach.js';
import { clapHands, onHip, openArms, pointTo, raised } from './hands.js';
import { LAMENT, bend } from './react.js';
import { REG, VIEWS, bearing, facingTo, longe, touchBody } from './outros.js';
import { KIND, arm, both, face, fistUp, fists, mao, noAr, vida } from './festejos.js';
import { JUNTO } from './juntos.js';

const SG = (i) => (i ? 1 : -1);
const bell = (x) => Math.sin(Math.PI * clamp(x, 0, 1));
const ENTRA = 0.2, SAI = 0.26; // quanto um gesto leva para tomar o lugar do outro, e para se desfazer (s)
// O que é das pernas: o gesto que está saindo já não manda nelas.
const PERNAS = ['thL', 'knL', 'hxL', 'hyL', 'anL', 'amL', 'thR', 'knR', 'hxR', 'hyR', 'anR', 'amR', 'fwdS', 'shift', 'drop'], GUARDA = {};

export function celebrate(v, t, ball, dt) {
  const p = v.p, F = v.fe || (v.fe = { n: -1, k: '', S: 0, w: 0, ko: '', So: 0, wo: 0, pes: false, vira: 0, antes: 0, abraco: 0, perto: 0, quem: -1, braco: 0 });
  v.exato = false;
  if (!p.celeb || p.celeb === 'down' || p.celebPhase === 'levanta') {
    // (Fora da festa, ou ainda caído do chute: nada daqui.)
    if (F.pes) { F.pes = false; if (p.celeb) v.releaseFeet(); }
    F.n = -1; F.k = F.ko = ''; F.wo = F.abraco = F.perto = 0;
    if (p.celeb === 'down') conceded(v, t, Math.max(dt * 0.5, p.celebT));
    return;
  }
  const T = Math.max(dt * 0.5, p.celebT), e = smooth(0.1, 0.5, T), S = p.celebS - (1 - v.alpha) * SIM_DT; // (e: reage um instante depois)
  F.vira += ((p.w || 0) - F.vira) * (1 - Math.exp(-7 * dt));
  if (p.celebN !== F.n) {
    if (F.k) { F.ko = F.k; F.So = F.S; F.wo = smooth(0, 1, F.w); } else if (F.n < 0) F.wo = 0;
    if (F.pes) { v.releaseFeet(); F.pes = false; }
    if (v.pisada) v.pisada.t = -9; // (os pés do gesto novo partem de onde estão: feet.js)
    v.exatoK = 0;
    F.n = p.celebN; F.k = p.celebKind; F.w = 0; F.antes = -9;
  }
  if (F.k) v.festeja = 1; // (o tronco e os braços seguem o gesto sem moleza: layers.js)
  const run = smooth(0.8, 3, p.speed), pump = v.style.pump || 1, G = F.k ? KIND[F.k] || JUNTO[F.k] : null;
  F.w = G ? Math.min(1, F.w + dt / ENTRA) : 0; F.S = S;
  const w = smooth(0, 1, F.w);
  if (F.wo > 0) { F.So += dt; F.wo = Math.max(0, F.wo - dt / (G ? ENTRA : SAI)); if (F.wo === 0) F.ko = ''; }
  const base = e * (1 - Math.max(w, smooth(0, 1, F.wo)));
  if (p.celeb === 'scorer') livre(v, t, T, base, run, dt); else mate(v, t, T, base, dt);
  // O gesto que sai, só da cintura para cima, e o que entra por cima dele.
  if (F.ko) {
    for (const k of PERNAS) GUARDA[k] = t[k];
    v.hands.sobe = 3; v.semPes = true; (KIND[F.ko] || JUNTO[F.ko])(v, t, T, e * smooth(0, 1, F.wo), F.So, run, pump); v.hands.sobe = 0; v.semPes = false;
    for (const k of PERNAS) t[k] = GUARDA[k];
    t.fly = -1; v.exato = false; v.footAt[0].w = v.footAt[1].w = 0;
  }
  if (G) {
    face(v, 0.8, 0.3, 0.05, 0.9, e);
    v.hands.sobe = 4; G(v, t, T, e * w, S, run, pump); v.hands.sobe = 0;
  } else face(v, p.celeb === 'scorer' ? 0.85 : 0.6, 0.3, 0, 1, e);
  F.antes = S;
  const pes = t.fly >= 0;
  if (F.pes && !pes) v.releaseFeet();
  F.pes = pes;
  olha(v, p);
}

// Para onde vão a cabeça e os olhos: o companheiro com quem está, quem fez o gol ou, para ele, a
// frente (correndo) e a câmera (parado).
const VE = { x: 0, y: 0, z: 0 };
function olha(v, p) {
  const q = p.celebQ >= 0 ? REG.get(p.celebQ) : null, J = GESTOS[p.celebKind] && GESTOS[p.celebKind].modo === 'junto';
  let a, y = 1.6, d = 8;
  if (q && (p.celeb === 'mate' || (J && p.celebKind !== 'cavalinho')) && p.celebKind !== 'danca' && p.celebKind !== 'remada') { a = Math.atan2(q.z - p.z, q.x - p.x); d = Math.max(0.6, longe(p, q)); }
  else if (p.speed > 1.6 || p.celebPhase === 'slide') a = p.facing;
  else { a = ladoDaCamera(p.x, p.z, Math.sign(p.x) || 1); y = 1.9; }
  if (p.celebKind === 'cavalinho') a = p.facing;
  v.lookYaw = a;
  VE.x = p.x + Math.cos(a) * d; VE.y = y; VE.z = p.z + Math.sin(a) * d;
  v.lookAt = Object.assign(v.lookPt || (v.lookPt = {}), VE);
}

// ---------- quem fez o gol, sem gesto nenhum ----------
// Correndo grita com um dos braços: o punho no compasso da passada, os dois abertos, o dedo no alto
// ou só os punhos fechados. Parado, levanta a torcida; com alguém do lado, passa o braço nele.
function livre(v, t, T, w, run, dt) {
  const p = v.p, F = v.fe, a1 = quemAbraca(p), h = a1 ? smooth(0.95, 0.6, longe(p, a1)) * (1 - run) : 0;
  F.abraco += (h - F.abraco) * (1 - Math.exp(-7 * dt));
  // (O lado do braço é o de quem chegou; ele fica até o braço se soltar.)
  if (a1 && (a1.id !== F.quem || F.abraco < 0.05)) { F.quem = a1.id; F.braco = bearing(a1, p) > 0 ? 1 : 0; }
  const q = F.abraco > 0.002 ? REG.get(F.quem) : null;
  if (!(w > 0.002)) return;
  const k = p.id % 4, c = Math.sin(v.clock * 11), a = w * run, b = w * (1 - run), g = F.abraco * b;
  if (a > 0.002) {
    if (k === 0) { arm(t, 1, a, 2.3, 0.8); fistUp(v, 1, a, 0.88 + 0.07 * c, 0.16, 0.34); fists(v, a); }
    else if (k === 1) { both(t, a, 0.7, 0.35); openArms(v, 0, a, 0.3 + 0.03 * c, 0.6, 0.2); openArms(v, 1, a, 0.3 - 0.03 * c, 0.6, 0.2); t.lean += 0.05 * a; }
    else if (k === 2) { arm(t, 1, a, 2.5, 0.3); raised(v, 1, a, 0.98 + 0.03 * c, 0.16, 0.3); }
    else fists(v, a);
    t.nod += 0.13 * a;
  }
  if (!(b > 0.002)) return;
  const i = q ? F.braco : -1;
  const u = T * 4.2, s0 = 0.5 - 0.5 * Math.cos(u); // sobe as mãos devagar, como quem levanta a torcida
  v.hands.sobe = 1;
  for (let j = 0; j < 2; j++) { arm(t, j, b, 1.2 + s0, 0.6); mao(v, j, b, BAIXO, ALTO, s0); }
  if (q && g > 0.002) { arm(t, i, g, 0.9, 0.8); touchBody(v, i, g, q, 1.36, bearing(p, q) + SG(i) * -2.2, 1); t.sway += SG(i) * 0.06 * g; }
  v.hands.sobe = 0;
  t.nod += (0.08 + 0.12 * s0) * b; t.lean += (0.03 + 0.04 * s0) * b;
  vida(v, t, b, T, 0.8);
}
const BAIXO = [[0.36, 0.14, 0.42], [0.65, 0.1, 0.45], [0, 1, 0], [-0.4, -0.8, 0.8], [0.1, 0.15]], ALTO = [[0.28, 0.84, 0.48], [0.3, 0.75, 0.35], [-0.1, 1, 0], [0.1, -0.6, 1], [0.05, 0.1]];
function quemAbraca(p) {
  for (const q of REG.values()) if (q.celebRole === 'abraca' && q.celebQ === p.id && q.celeb === 'mate' && longe(p, q) < 1) return q;
  return null;
}

// ---------- companheiros ----------
// Abraço: uma mão por cima do ombro, a outra por baixo do braço; cada um joga a cabeça para o
// próprio lado direito.
function hugPose(v, t, q, w) {
  const b = bearing(v.p, q);
  both(t, w, 1.1, 0.7); t.lean -= 0.1 * w; t.sway += 0.09 * w; t.nod += 0.05 * w; t.head -= 0.3 * w;
  touchBody(v, 0, w, q, 1.2, b + Math.PI - 0.75); touchBody(v, 1, w, q, 1.36 + 0.02 * Math.sin(v.clock * 9), b + Math.PI + 0.7);
}
// Correndo para ele, e comemorando de longe: um gesto por jogador.
function cheer(v, t, w, sc, k) {
  const s = Math.sin(v.clock * 8 + v.p.id), par = smooth(1.2, 0.3, v.sp);
  if (k === 0) { both(t, w, 2.4, 0.4); raised(v, 0, w, 0.96 + 0.04 * s, 0.14, 0.46); raised(v, 1, w, 0.96 - 0.04 * s, 0.14, 0.46); t.nod += 0.15 * w; } // braços em V
  else if (k === 1) { arm(t, 1, w, 2.5, 0.7); fistUp(v, 1, w, 0.8 + 0.14 * s, 0.2, 0.32); fists(v, w); t.nod += 0.12 * w; } // punho
  else if (k === 2) { both(t, w, 1.2, 0.3); openArms(v, 0, w, 0.4, 0.56, 0.3); openArms(v, 1, w, 0.4, 0.56, 0.3); t.nod += 0.1 * w; t.lean += 0.04 * w; } // braços abertos
  else if (k === 3) { both(t, w, 1.1, 1.9); fistUp(v, 0, w, 0.36 + 0.06 * s, 0.32, 0.22); fistUp(v, 1, w, 0.36 + 0.06 * s, 0.32, 0.22); t.lean -= 0.08 * w; t.nod += 0.1 * w; } // dois punhos fechados
  else { const i = bearing(sc, v.p) > 0 ? 1 : 0; arm(t, i, w, 1.5, 0.2); pointTo(v, i, w, sc.x - v.p.x, 1.2 + 0.4 * s, sc.z - v.p.z); t.nod += 0.08 * w; } // aponta quem marcou
  vida(v, t, w * par, v.clock, 0.8);
}
const ALCANCE = { abraca: [0.9, 0.6], par: [0.9, 0.6], lado: [0.95, 0.6], cabeca: [1.2, 0.8], pula: [2.6, 1.6], punho: [3, 2.2], aponta: [3.4, 2.4], palmas: [3.4, 2.4] };
function mate(v, t, T, e, dt) {
  const p = v.p, F = v.fe, sc = REG.get(p.celebQ), r = p.celebRole, id = p.id + (p.team ? 3 : 0);
  if (!sc || p.role === 'GK') { cheer(v, t, e * (p.role === 'GK' ? 1 : 1 - 0.6 * smooth(2.8, 3.6, T)), sc || p, p.role === 'GK' ? 3 : id % 4); return; }
  const R = ALCANCE[r] || ALCANCE.palmas, n0 = smooth(R[0], R[1], longe(p, sc)) * facingTo(p, sc);
  F.perto += (n0 - F.perto) * (1 - Math.exp(-8 * dt));
  if (!(e > 0.002)) return;
  const near = F.perto * e, far = e - near;
  if (far > 0.01) cheer(v, t, far, sc, r === 'abraca' || r === 'par' ? 2 : id % 5);
  if (near < 0.01) return;
  v.hands.sobe = 1;
  if (r === 'abraca' || r === 'par') hugPose(v, t, sc, near);
  else if (r === 'lado') {
    // Braço por cima do ombro e a outra mão batendo no peito dele.
    const b = bearing(p, sc), pat = 0.5 + 0.5 * Math.sin(v.clock * 13), i = 1;
    both(t, near, 1.2, 0.7); touchBody(v, i, near, sc, 1.38, b + Math.PI * 0.62); touchBody(v, 1 - i, near, sc, 1.26 + 0.02 * pat, b - 0.5);
    t.lean -= 0.1 * near; t.nod += 0.1 * near; t.sway += 0.08 * near;
  } else if (r === 'pula') {
    // Pulos no lugar, braços para o alto. (Ainda andando, só os braços.)
    cheer(v, t, near, sc, 0);
    const c = (v.clock * 1.9 + id * 0.3) % 1, par = near * smooth(1.2, 0.4, v.sp), y = 0.12 * bell((c - 0.24) / 0.7) * par;
    t.drop += 0.06 * bell(c / 0.24) * par; noAr(v, t, 1, y);
  } else if (r === 'cabeca') {
    // Mão na cabeça dele, bagunçando o cabelo.
    const Q = VIEWS.get(sc.id), i = 1, s = Math.sin(v.clock * 8.5 + id), b = bearing(p, sc) + Math.PI; arm(t, i, near, 1.9, 0.6);
    aim(v, i, near, Q.head, [-0.01 + 0.03 * Math.sin(v.clock * 14), 0.066, 0.02 * Math.cos(v.clock * 14)], [Math.cos(b), 0.05, Math.sin(b)], [0, -1, 0], [0.2, 0.2, 1], 0.2, 0.28);
    arm(t, 0, near, 0.9, 1.6); fistUp(v, 0, near, 0.34 + 0.05 * s, 0.3, 0.24); t.nod += 0.1 * near; t.lean -= 0.05 * near;
  } else if (r === 'aponta') cheer(v, t, near, sc, 4);
  else if (r === 'punho') cheer(v, t, near, sc, 1);
  else { both(t, near, 2.0, 1.0); clapHands(v, near, 0.5 - 0.5 * Math.cos(v.clock * 12), 0.78, 0.32); t.nod += 0.12 * near; vida(v, t, near, v.clock, 0.7); } // palmas no alto
  v.hands.sobe = 0;
}

// ---------- quem sofreu ----------
function conceded(v, t, T) {
  const p = v.p, gk = p.role === 'GK', t0 = (gk ? 0.9 : 0.35) + (p.id % 4) * 0.12, D = 4.2, S = T - t0, volta = smooth(3.6, 4.6, T);
  const w = smooth(t0, t0 + 0.55, T) * (1 - volta);
  if (volta > 0 && !gk) { t.nod -= 0.24 * volta; t.lean -= 0.05 * volta; } // voltando para o próprio campo, cabisbaixo
  if (!(w > 0)) return; // (o goleiro ainda está no lance)
  const k = (p.id * 3 + Math.floor(p.id / 7)) % 7, walk = smooth(0.4, 1, p.speed);
  if (gk) { if (p.id % 2) bend(v, t, w); else LAMENT[2](v, t, w, S, D); return; }
  if (k < 5) { if (k === 3 && walk > 0) LAMENT[2](v, t, w * walk, S, D); LAMENT[k](v, t, k === 3 ? w * (1 - walk) : w, S, D); } else if (k === 5) {
    // Mãos na cintura, olhando o chão, balançando a cabeça.
    both(t, w, -0.3, 1.3, 1); t.abd += (0.6 - t.abd) * w; t.abA *= 1 - w; onHip(v, 0, w); onHip(v, 1, w); t.nod -= 0.32 * w; t.head += 0.2 * w * Math.sin(T * 5); face(v, 0, 0, 0.6, 0, w);
  } else {
    // Cobra a marcação: abre os braços para os companheiros.
    const j = 0.05 * Math.sin(T * 8), a = w * (1 - smooth(2.6, 3.1, S));
    both(t, a, 0.8, 0.7); openArms(v, 0, a, 0.14 + j); openArms(v, 1, a, 0.14 + j); t.head += 0.8 * a * (p.id & 1 ? 1 : -1); t.nod -= 0.3 * (w - a); face(v, 0.7, 0.3, 0.7, 0, w);
  }
}

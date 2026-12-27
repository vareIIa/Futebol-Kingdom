// Bola alta com o corpo em pé: domínio de peito e de coxa e o cabeceio sem salto (o que salta: acro.js).
import { angleDiff, clamp } from '../../../sim/util.js';
import { lerp, smooth } from '../rig.js';
import { bodyMeet } from '../../../sim/aerial.js';
import { GOLPE, naTesta, tempo } from './acro.js';
import { trk } from './kick.js';

// Domínio com o corpo: a bola alta que vem nele é recebida no peito ou na coxa. O
// corpo se arma antes (bodyMeet, sim/aerial.js), cede com ela no contato e a
// acompanha descer até o pé. (O goleiro agarrando é de keeper.js.)
const C_BACK = 0.42; // do contato até a corrida voltar (s)
export function controlPose(v, t, dt, hasBall, ball) {
  const p = v.p, C = v.ctrl || (v.ctrl = { w: 0, e: 9, chest: false, y: 1, leg: 1 }), had = v.hadBall;
  v.hadBall = hasBall;
  if (p.role === 'GK') return;
  const free = p.action === 'none' && !(p.kickT > 0), mt = v.constructor.match;
  const M = free && !hasBall && !(mt && mt.owner) ? bodyMeet(p, ball) : null;
  if (M) {
    const w = smooth(0.3, 0.05, M.t);
    if (C.w < 0.05) C.leg = Math.cos(p.facing) * (ball.z - p.z) - Math.sin(p.facing) * (ball.x - p.x) >= 0 ? 1 : 0;
    C.chest = M.y > 0.98; C.y = M.y; C.w = Math.max(w, C.w - 8 * dt); C.e = 9;
  } else if (hasBall && !had && free && C.w > 0.3) C.e = 0; // encostou
  else if (!(C.e < C_BACK)) C.w = Math.max(0, C.w - 8 * dt);
  if (C.e < C_BACK) { C.e += dt; C.w = Math.min(C.w, 1 - smooth(0.14, C_BACK, C.e)); if (!free) C.e = 9; }
  const w = C.w;
  if (!(w > 0.01)) return;
  // Cede com a bola: fundo a 0,1 s do contato.
  const give = C.e < C_BACK ? Math.sin(Math.PI * clamp(C.e / 0.24, 0, 1)) : 0, down = C.e < C_BACK ? smooth(0.02, 0.2, C.e) : 0;
  if (C.chest) {
    // Peito aberto, costas arqueadas, cotovelos para fora; no contato o tronco
    // recua e os joelhos dobram, e o queixo desce atrás da bola.
    t.lean = lerp(t.lean, 0.2 + 0.16 * give - 0.22 * down, w); t.twist *= 1 - w; t.drop += (0.03 + 0.08 * give) * w;
    t.nod = lerp(t.nod, -0.28 - 0.35 * down, w);
    t.shL = lerp(t.shL, 0.1, w); t.shR = lerp(t.shR, 0.2, w); t.elL = lerp(t.elL, 0.9, w); t.elR = lerp(t.elR, 1.05, w);
    t.abd = lerp(t.abd, 0.95 - 0.2 * down, w); t.abA *= 1 - w;
  } else {
    // Coxa: sobe até a altura em que a bola chega e desce com ela.
    const K = C.leg ? 'R' : 'L', S = C.leg ? 'L' : 'R', up = lerp(0.75, 1.35, clamp((C.y - 0.6) / 0.35, 0, 1)) - 0.5 * down;
    t['th' + K] = lerp(t['th' + K], up, w); t['kn' + K] = lerp(t['kn' + K], -1.35 + 0.35 * down, w);
    t.lean = lerp(t.lean, 0.06, w); t.nod = lerp(t.nod, -0.5, w); t.drop += 0.03 * give * w;
    t.abd = lerp(t.abd, 0.6, w); t['sh' + S] = lerp(t['sh' + S], 0.65, w); t['sh' + K] = lerp(t['sh' + K], -0.3, w);
  }
}

// Cabeceio sem salto (heading.js, acroK 'cabecae'): as pernas seguem a passada, o tronco arma
// para trás e vai buscar a bola, dobrado o quanto ela vier baixa, com os joelhos cedendo junto. A
// pose do contato se resolve de novo a cada quadro, com a altura em que o quadril está de verdade:
// a testa termina na bola.
const PARTE = ['lean', 'nod', 'head', 'twist', 'fwdS', 'shift', 'drop', 'pitch', 'shL', 'shR', 'elL', 'elR', 'twL', 'twR', 'abd', 'abA'];
export function cabecaEmPe(v, t) {
  const p = v.p, Z = v.cb || (v.cb = { on: false, S: {}, c: {} });
  if (p.action !== 'header' || p.acroK !== 'cabecae' || !v.cur) { Z.on = false; return; }
  const T = tempo(v), C = p.acroC, F = p.acroG, u = T < C ? T / C : 1 + (T - C) / (F - C), S = Z.S, c = Z.c;
  const entra = !Z.on;
  if (entra) { Z.on = true; for (const k of PARTE) c[k] = v.cur[k]; }
  if (entra || T <= C + 1e-6) noContato(v, t, p, S, C - T);
  const arma = Math.min(1, C / 0.2), o = p.id & 1 ? 0.14 : -0.14, [mais, desce] = GOLPE[p.headKind] || GOLPE.pass, volta = smooth(1.25, 1.95, u);
  // Arma até a metade (atras), chicoteia e segue um pouco além da bola (alem).
  const vai = (k, atras, alem = 0) => {
    t[k] = lerp(trk([[0, c[k], 0], [C / 2, atras, 0], [C, S[k], 2.5 * (S[k] - atras) / C], [C + 0.4 * (F - C), S[k] + alem, 0]], T), t[k], volta);
  };
  vai('lean', 0.27 * arma + 0.1 * S.lean, 0.7 * mais); vai('nod', 0.1, 0.7 * desce); vai('head', 0.7 * S.head); vai('twist', 0.6 * S.twist); vai('pitch', 0);
  vai('fwdS', S.fwdS - 0.05 * arma); vai('shift', S.shift); vai('drop', 0.03 + 0.5 * S.drop, 0.02);
  // Cotovelos abertos; no golpe os braços puxam para trás, contra o tronco.
  vai('shL', 0.45 + o); vai('shR', 0.45 - o); vai('elL', 1.35); vai('elR', 1.35); vai('twL', -0.3); vai('twR', -0.3); vai('abd', 0.85, -0.1); vai('abA', 0);
  v.firme = smooth(0.4, 0.9, u) * (1 - smooth(1.1, 1.6, u));
  v.lockW = Math.max(v.lockW, smooth(0, 0.35, u) * (1 - smooth(1.6, 2, u)));
}

// A pose em que a testa encosta na bola daqui a falta s, com o corpo onde a simulação o põe.
const Q = {};
function noContato(v, t, p, S, falta) {
  const cf = Math.cos(p.acroF), sf = Math.sin(p.acroF), dx = p.acroX - (falta > 0 ? p.acroPX : v.root.position.x), dz = p.acroZ - (falta > 0 ? p.acroPZ : v.root.position.z);
  const vira = angleDiff(p.acroF, p.acroA), H = v.body.position.y + v.cur.drop, bola = [dx * cf + dz * sf, cf * dz - sf * dx];
  Q.roll = t.roll; Q.sway = t.sway; Q.yawP = t.yawP; Q.pitch = Q.fwdS = Q.shift = 0; Q.twist = S.twist = -0.45 * vira; S.head = vira + Q.yawP;
  const pose = (lean, drop) => { Q.lean = S.lean = lean; S.drop = drop; S.nod = clamp(p.acroE - lean, -0.6, 0.75); return naTesta(Q, H - drop, S.nod, S.head); };
  let d = pose(0, 0);
  if (d.y < p.acroY) d = pose(0, Math.max(-0.06, d.y - p.acroY)); // na ponta dos pés
  else {
    let a = -1.3, b = 0;
    const m = () => pose((a + b) / 2, 0.24 * smooth(0.35, 1.1, -(a + b) / 2));
    for (let it = 0; it < 22; it++) if (m().y < p.acroY) a = Q.lean; else b = Q.lean;
    d = m();
  }
  S.fwdS = clamp(bola[0] - d.x, -0.25, 0.25); S.shift = clamp(bola[1] - d.z, -0.22, 0.22);
  v.cbFalta = Math.hypot(bola[0] - d.x - S.fwdS, p.acroY - d.y, bola[1] - d.z - S.shift);
  S.pitch = 0; S.shL = S.shR = -0.35; S.elL = S.elR = 1.1; S.twL = S.twR = -0.1; S.abd = 0.8; S.abA = 0;
}

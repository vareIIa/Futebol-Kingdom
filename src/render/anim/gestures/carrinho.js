// Carrinho (src/sim/defense.js: updateSlide) e levantar dele, num movimento só.
//
// Ele se senta deslizando em cima de uma perna dobrada, com o pé dela por baixo do joelho da outra,
// que vai esticada à bola com o calcanhar rente à grama; a mão desse lado apoia atrás. Perto do fim
// o pé da frente finca, e o embalo que sobrou o põe de pé: a mão empurra, o tronco passa à frente e
// o quadril sobe por cima dos dois pés, que não saem do lugar até a corrida os pegar.
//
// Chamada no fim do solve (view.js). Parte da pose desenhada e manda no corpo todo (v.chao: layers.js
// e contact.js não a atrasam); a altura do quadril é a dela (t.fly).
import * as THREE from 'three';
import { PLAYER, SIM_DT } from '../../../config.js';
import { clamp } from '../../../sim/util.js';
import { FOOT, POSE_KEYS, THIGH, lerp, smooth } from '../rig.js';
import { sample } from '../timeline.js';
import { abre, arm } from './after.js';
import { noGramado } from './hands.js';
import { bodyM, footPt } from './kick.js';

// Em s desde que ele se jogou: o quadril chega à grama, o pé da frente finca, o de trás para, e de pé.
const SENTA = 0.32, FINCA = 0.5, APOIA = 0.57, FIM = 1.15;
const PRESSA = 1.7;   // cortado pelo apito, levanta até isso vezes mais depressa
const SENTADO = 0.185; // altura do quadril na grama (m)
const FREIA = 0.045;  // o pé que finca ainda corre isso vezes a velocidade (s)
const PASSO = 0.22;   // quanto leva o passo de quem se levanta ainda com embalo (s)

// inc: quadril virado para trás · lean: a coluna em relação a ele · roll, sway, vira: para o lado em
// que ele se senta · sx: quadril à frente da raiz (m) · braços: A = o que apoia, L = o livre. [s, rad]
const M = {
  inc: [[0, 0], [0.14, 0.32], [SENTA, 0.95], [0.48, 0.86], [0.6, 0.48], [0.72, 0], [0.86, -0.3], [1.02, -0.2], [FIM, -0.06]],
  lean: [[0, -0.05], [0.14, -0.12], [SENTA, -0.36], [0.5, -0.52], [0.66, -0.66], [0.84, -0.52], [FIM, -0.12]],
  roll: [[0, 0.02], [0.15, 0.16], [SENTA, 0.42], [0.5, 0.36], [0.66, 0.2], [0.84, 0.05], [1, 0]],
  sway: [[0, 0], [0.2, -0.05], [0.36, -0.24], [0.55, -0.2], [0.8, 0]],
  vira: [[0, 0], [SENTA, 0.3], [0.55, 0.26], [0.88, 0]],
  sx: [[0, 0], [0.12, 0.12], [0.22, 0.15], [0.36, 0], [0.52, -0.24], [0.62, -0.25], [0.78, -0.16], [0.95, -0.04], [FIM, 0]],
  h: [[SENTA, SENTADO], [0.54, SENTADO], [0.66, 0.24], [0.78, 0.41], [0.9, 0.61], [1.02, 0.755], [FIM, 0.82]],
  shA: [[0, -0.2], [0.16, -0.7], [SENTA, -0.8], [0.6, -0.8], [0.8, -0.1], [1, 0.35]], elA: [[0, 0.6], [0.2, 0.3], [0.6, 0.25], [0.85, 0.7]], abA: [[0, 0.25], [0.2, 0.55], [0.6, 0.45], [0.9, 0.25]],
  shL: [[0, 0.3], [0.16, 0.35], [SENTA, 0.1], [0.46, 0.25], [0.64, 0.8], [0.8, 0.7], [1, 0]], elL: [[0, 0.7], [0.18, 0.6], [SENTA, 0.95], [0.5, 1.15], [0.7, 1.1], [1, 0.8]], abL: [[0, 0.3], [0.16, 0.95], [SENTA, 1.1], [0.5, 0.75], [0.7, 0.35], [1, 0.25]],
};
const PERNA = ['th', 'kn', 'hx', 'hy', 'an', 'am'], A = {}, S2 = ['L', 'R'];
const TRONCO = POSE_KEYS.filter((k) => !PERNA.includes(k.slice(0, 2)));

// Perna i com o tornozelo em (f, y, o) e o joelho apontando para (jf, jy, jo), tudo a partir da raiz, com
// o quadril na pose c à altura H. (Sentado em cima dela o joelho vai para fora: a conta da passada, que
// dobra a perna só para a frente, não chega lá.)
const _I = new THREE.Matrix4(), _q = new THREE.Vector3(), _n = new THREE.Vector3(), _e = new THREE.Vector3(), _u = new THREE.Vector3(), _x = new THREE.Vector3(), _z = new THREE.Vector3();
export function pernaPara(c, H, i, f, y, o, jf, jy, jo) {
  const S = S2[i];
  _I.copy(bodyM(c, H)).invert();
  _q.set(f, y, o).applyMatrix4(_I); _q.z -= i ? 0.1 : -0.1;
  _n.set(jf, jy, jo).transformDirection(_I);
  const d = clamp(_q.length(), 0.24, 2 * THIGH - 0.004), a = Math.acos(clamp(d / (2 * THIGH), -1, 1)), ca = Math.cos(a), sa = Math.sin(a);
  _e.copy(_q).normalize(); _n.addScaledVector(_e, -_n.dot(_e)).normalize();
  _u.copy(_e).multiplyScalar(ca).addScaledVector(_n, sa);   // a coxa
  _x.copy(_n).multiplyScalar(ca).addScaledVector(_e, -sa);  // para onde o joelho olha
  _z.crossVectors(_u, _x);                                  // (x × y, com y = -coxa)
  let th = Math.asin(clamp(_u.x, -1, 1)), hx = Math.atan2(-_u.z, -_u.y), hy = Math.atan2(_z.x, _x.x);
  if (Math.abs(hx) > Math.PI / 2) { th = Math.PI - th; hx -= Math.sign(hx) * Math.PI; hy -= Math.sign(hy || 1) * Math.PI; if (th > Math.PI) th -= 2 * Math.PI; }
  c['th' + S] = th; c['kn' + S] = -2 * a; c['hx' + S] = i ? -hx : hx; c['hy' + S] = i ? -hy : hy;
}

// Tornozelo da perna i na pose c (volta a altura) e, se ele estiver abaixo de y, a perna o leva até lá sem virar o joelho.
const _a = new THREE.Vector3(), _k = new THREE.Vector3(), _E = new THREE.Euler(), LG = { th: 0, kn: 0, hx: 0, hy: 0, aj: 0 };
function acimaDe(c, H, i, y) {
  const S = S2[i];
  for (const k in LG) LG[k] = k === 'aj' ? 0 : c[k + S];
  footPt(c, H, i, LG, 0, 0, 0, _a);
  if (_a.y >= y) return _a.y;
  _k.set(1, 0, 0).applyEuler(_E.set(i ? -LG.hx : LG.hx, i ? -LG.hy : LG.hy, LG.th, 'XZY')).transformDirection(bodyM(c, H)); // (para onde o joelho olha)
  pernaPara(c, H, i, _a.x, y, _a.z, _k.x, _k.y, _k.z);
  return y;
}

// O pé que para no gramado: guarda o ponto do mundo e a velocidade com que chegou.
const finca = (v, f, o) => { const p = v.p, c = Math.cos(p.facing), s = Math.sin(p.facing), R = v.root.position; return { x: R.x + f * c - o * s, z: R.z + f * s + o * c, vx: p.vx, vz: p.vz, t: 0 }; };
const L2 = [0, 0];
function onde(v, q) { // o ponto dele agora, a partir da raiz
  const p = v.p, c = Math.cos(p.facing), s = Math.sin(p.facing), R = v.root.position, k = FREIA * (1 - Math.exp(-q.t / FREIA)), dx = q.x + q.vx * k - R.x, dz = q.z + q.vz * k - R.z;
  L2[0] = dx * c + dz * s; L2[1] = c * dz - s * dx;
  return L2;
}

export function carrinhoPose(v, t, dt, ball) {
  const p = v.p, C = v.carr || (v.carr = { on: false, T: 0, F: 1, s0: {}, v0: {}, P: [null, null, null] }), vai = p.action === 'slide', sai = p.action === 'recover' && v.actFrom === 'slide';
  v.chao = false; (v.deitado || (v.deitado = [0, 0])).fill(0);
  // (O apito o corta no meio, e a simulação já o dá por de pé: ele acaba de se levantar.)
  const resta = C.on && p.action === 'none' && C.T < FIM && !(p.kickT > 0);
  if (!(vai || resta || (sai && C.on)) || p.mood === 'caiu') { C.on = false; return; }
  const c = Math.cos(p.facing), s = Math.sin(p.facing), bs = p.adx * (ball.z - p.z) - p.adz * (ball.x - p.x), passo = (1 - (v.alpha ?? 1)) * SIM_DT;
  if (!C.on) {
    C.on = true; C.T = 0; C.h0 = v.body.position.y || 0.86; C.vh = clamp(v.inr.vy || 0, -0.8, 0.3); C.bateu = false; C.passo = null; C.P[0] = C.P[1] = C.P[2] = null;
    // Vai à frente a perna que já ia; a do lado da bola, se ela está bem de um lado.
    let e = 0.3 * clamp(bs / 0.5, -1, 1);
    if (v.ankW) v.ankW.forEach((q, i) => { const V = v.ankV[i]; e += (i ? 1 : -1) * ((q.x - p.x + 0.1 * (V.x - p.vx)) * c + (q.z - p.z + 0.1 * (V.z - p.vz)) * s); });
    C.F = e >= 0 ? 1 : 0; C.mira = 0; C.yd = v.ankW ? Math.max(0, v.ankW[1 - C.F].y - FOOT) : 0;
    for (const k of POSE_KEYS) { C.s0[k] = v.cur ? v.cur[k] : t[k]; C.v0[k] = clamp((v.curV && v.curV[k]) || 0, -9, 9); }
    // (As pernas, de como foram desenhadas: depois da mistura elas ainda foram ajustadas ao chão e uma à outra.)
    [v.legL, v.legR].forEach((g, i) => { const K = S2[i], r = g.hip.rotation, e = i ? -1 : 1; C.s0['th' + K] = r.z; C.s0['kn' + K] = g.knee.rotation.z; C.s0['hx' + K] = e * r.x; C.s0['hy' + K] = e * r.y; });
  }
  const falta = p.actionT + passo;
  if (vai) C.T = Math.max(C.T, PLAYER.slideTime - falta); else C.T = Math.min(FIM, C.T + dt * (C.T < SENTA ? 1 : clamp(sai ? (FIM - C.T) / Math.max(0.01, falta) : PRESSA, 1, PRESSA)));
  const T = C.T, F = C.F, D = 1 - F, l = D ? 1 : -1, X = S2[F], Y = S2[D], S = (n) => sample(M[n], T);
  for (const k of POSE_KEYS) A[k] = t[k]; // a corrida, para onde ele volta
  if (T >= SENTA && !C.bateu) { C.bateu = true; v.inr.hit('nod', -0.9); v.inr.hit('comp', -0.6); v.inr.hit('armF', 0.6); v.inr.hit('roll', -l * 0.5); }

  // Tronco e braços.
  const inc = S('inc'), entra = smooth(0, 0.2, T), volta = smooth(0.98, FIM, T), solta = 0.07 * (1 - Math.exp(-T / 0.07));
  t.lean = S('lean'); t.pitch = inc - 0.4 * t.lean; t.roll = l * S('roll'); t.sway = l * S('sway'); t.yawP = -l * S('vira'); t.twist = -0.12 * l * smooth(0.1, SENTA, T) * (1 - smooth(0.6, 0.85, T));
  t.arco = t.drop = t.shift = 0; t.fwdS = S('sx');
  t.nod = clamp(-0.75 * (inc + 0.6 * t.lean) - 0.06, -0.7, 0.5); t.head = 0.8 * A.head + t.yawP;
  t.abd = t.abA = 0; arm(t, D, 1, S('shA'), S('elA'), 0.2); arm(t, F, 1, S('shL'), S('elL'), 0.2); abre(t, D, 1, S('abA')); abre(t, F, 1, S('abL'));
  for (const k of TRONCO) t[k] = lerp(lerp(C.s0[k] + C.v0[k] * solta, t[k], entra), A[k], volta);

  // Quadril: cai (a perna da frente já não o segura), assenta e sobe por cima dos pés.
  let H = S('h');
  if (T < SENTA) { const u = T / SENTA, u2 = u * u, u3 = u2 * u; H = (2 * u3 - 3 * u2 + 1) * C.h0 + (u3 - 2 * u2 + u) * SENTA * C.vh + (3 * u2 - 2 * u3) * SENTADO + (u3 - u2) * SENTA * -1.1; }
  H = lerp(H, v.locoH - 0.03, volta);
  // (Nem mais alto do que a perna da frente alcança, com o pé onde fincou.)
  if (C.P[F]) { const q = onde(v, C.P[F]), a = q[0] - t.fwdS, o = Math.abs(q[1]) - 0.1; H = Math.min(H, FOOT + Math.sqrt(Math.max(0.09, 0.868 ** 2 - a * a - o * o))); }

  // Perna da frente: esticada para a bola, de calcanhar; depois finca e dobra.
  if (T > 0.4 || !p.hit) C.mira += ((T > 0.4 ? Math.min(C.mira, 0.1) : clamp(F ? bs : -bs, 0, 0.42)) - C.mira) * (1 - Math.exp(-14 * dt)); // (e volta para baixo do corpo antes de fincar)
  const chapa = smooth(FINCA, FINCA + 0.14, T), yF = lerp(0.078, FOOT, chapa), sg = F ? 1 : -1;
  if (T >= FINCA && !C.P[F]) C.P[F] = finca(v, C.f, C.o);
  if (C.P[F]) { C.P[F].t += dt; const q = onde(v, C.P[F]); C.f = q[0]; C.o = q[1]; } else {
    C.o = sg * Math.max(0.11, 0.08 + C.mira);
    C.f = t.fwdS + Math.sqrt(Math.max(0.1, 0.858 ** 2 - (H + 0.03 - yF) ** 2 - (C.o - sg * 0.1) ** 2));
  }
  pernaPara(t, H, F, C.f, yF, C.o, 0.5, 1, sg * 0.1);
  t['an' + X] = lerp(1.05, 0, chapa); t['am' + X] = 0;

  // A outra dobra por baixo dela, deitada na grama; o joelho aponta para fora e vem para a frente quando ele sobe.
  const vem = smooth(0.58, 0.94, T), alto = smooth(0.58, 0.8, T) * (1 - smooth(0.92, FIM, T)), yD = lerp(0.06, FOOT, vem) + 0.06 * alto;
  if (T >= APOIA && !C.P[D]) C.P[D] = finca(v, C.fd, C.od);
  if (C.P[D]) { C.P[D].t += dt; const q = onde(v, C.P[D]); C.fd = q[0]; C.od = q[1]; } else { C.fd = t.fwdS + 0.3; C.od = l * 0.03; }
  // (Subindo ainda com embalo, o corpo passa do pé de trás: ele dá o passo.)
  if (!C.passo && H > 0.5 && C.fd - t.fwdS < -0.34) C.passo = { u: 0, f: C.fd, o: C.od };
  let arco = 0;
  if (C.passo) { const q = C.passo; q.u = Math.min(1, q.u + dt / PASSO); const k = q.u * q.u * (3 - 2 * q.u); if (q.u < 1) { C.fd = lerp(q.f, 0.24 + 0.08 * p.speed, k); C.od = lerp(q.o, l * 0.11, k); arco = 0.1 * Math.sin(Math.PI * q.u); C.P[D] = finca(v, C.fd, C.od); C.P[D].vx = C.P[D].vz = 0; } }
  pernaPara(t, H, D, C.fd, yD + arco, C.od, lerp(0.35, 1, vem), lerp(-0.1, 0.3, vem), l * lerp(1, 0.2, vem));
  t['am' + Y] = 1 - vem; t['an' + Y] = -0.3 * alto;
  for (const n of PERNA) for (const K of S2) { const k = n + K; t[k] = lerp(C.s0[k] + C.v0[k] * solta, t[k], smooth(0, 0.22, T)); }
  if (T < SENTA) { // no caminho, nenhum pé raspa a grama; e a ponta só sobe quando o calcanhar já cabe embaixo dela
    const passa = 0.09 * Math.sin(Math.PI * T / SENTA), y = acimaDe(t, H, F, Math.max(FOOT, yF - 0.028) + passa);
    t['an' + X] = Math.min(t['an' + X], Math.asin(clamp((y - 0.004) / 0.075, 0, 1)) - 0.62);
    const yd = acimaDe(t, H, D, FOOT + Math.max(passa, 0.7 * C.yd * (1 - smooth(0, 0.22, T)))), canela = inc + t['th' + Y] + t['kn' + Y], bico = lerp(t['an' + Y], canela - 0.3, clamp(t['am' + Y], 0, 1)), piso = -Math.asin(clamp((yd - 0.03) / 0.2, 0, 1));
    if (bico < piso) { t['an' + Y] = lerp(piso, bico, smooth(0.06, 0.16, T)); t['am' + Y] = 0; } // (deitado de lado não raspa)
  }

  // A mão de trás no gramado: arrasta com ele, e fica onde está quando ele empurra para subir.
  const mao = smooth(0.15, 0.3, T) * (1 - smooth(0.6, 0.72, T));
  if (T >= FINCA && !C.P[2]) C.P[2] = finca(v, t.fwdS - 0.42, l * 0.46);
  if (mao > 0) { let f = t.fwdS - 0.42, o = l * 0.46; if (C.P[2]) { C.P[2].t += dt; const q = onde(v, C.P[2]); f = q[0]; o = q[1]; } noGramado(v, D, mao, f, o, [-0.5, 0.1, 1]); }

  v.deitado[D] = smooth(0.06, 0.16, T) * (1 - vem);
  t.fly = H; v.chao = v.gestureOn = true; v.footAt[0].w = v.footAt[1].w = 0;
  if (resta && T >= FIM) { C.on = false; v.releaseFeet(); }
}

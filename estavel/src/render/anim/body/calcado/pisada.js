// O pé no chão e as juntas da perna, depois da pose.
//
// pisa: a ponta da chuteira dobra. O esqueleto trata o pé como uma tábua, que no impulso
// se apoia na pontinha do bico; aqui a planta deita no gramado. Para isso o tornozelo desce
// um pouco (a perna estica o que tiver de folga) e o resto da folga some girando o pé.
// dobra: a canela da malha mira a boca do cano, e não o centro do tornozelo do esqueleto,
// que fica uns 7 cm abaixo dela; sem isso o meião atravessa o calcanhar da chuteira com o
// pé esticado. Joelho e cotovelo ganham a ponta do osso quando dobram.
import * as THREE from 'three';
import { DOBRA, PONTA_L, PONTA_X, PONTA_Y } from './forma.js';
import { clamp, smooth } from '../geo.js';

const COXA = 0.44, CANELA = 0.44, MAX = COXA + CANELA - 0.004;
const DOBRA_MAX = 0.72;                 // a ponta dobra até uns 41°
const SOLTA = 0.10;                     // no ar, relaxada (rad)
const DESCE_MAX = 0.042, GIRA_MAX = 0.28; // quanto o tornozelo pode descer (m) e o calcanhar ainda subir (rad)
// Onde a sola encosta: travas da frente, da planta e do calcanhar, e a beira do bico.
const APOIO = [[0.169, -0.0440, 0.010], [0.1665, -0.0440, -0.0235], [0.1425, -0.0450, -0.0365], [0.139, -0.0450, 0.0325], [0.106, -0.0450, 0.0365], [0.109, -0.0450, -0.0375], [0.198, -0.0262, -0.008], [0.186, -0.0290, -0.028], [0.183, -0.0290, 0.020],
  [-0.047, -0.0450, 0.0175], [-0.047, -0.0450, -0.0165], [-0.014, -0.0450, 0.0265], [-0.060, -0.0290, 0]];
const DN = new THREE.Vector3(0, -1, 0), PARADO = new THREE.Quaternion();
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), u = new THREE.Vector3();

// Ponto mais baixo da sola no mundo, com a ponta dobrada em f. s: lado (o pé esquerdo é o espelho).
export function baixo(e, f, s) {
  let m = 1e3;
  for (let i = 0; i < APOIO.length; i++) {
    const p = APOIO[i], d = p[0] - PONTA_X + PONTA_L / 2; let x = p[0], y = p[1];
    if (d > 0 && f > 0.001) { const w = Math.min(d, PONTA_L), t = f * w / PONTA_L, co = Math.cos(t), si = Math.sin(t), h = y - PONTA_Y, r = d - w; x = PONTA_X - PONTA_L / 2 + w * si / t + r * co - h * si; y = PONTA_Y + w * (1 - co) / t + r * si + h * co; }
    m = Math.min(m, e[1] * x + e[5] * y + e[9] * p[2] * s + e[13]);
  }
  return m;
}

// Desce o tornozelo d metros na vertical (negativo sobe), sem mexer no pé nem no quadril: joelho e coxa se ajustam.
function estica(v, leg, d) {
  const h = leg.hip.quaternion, k = leg.knee.quaternion, B = v.body.matrixWorld.elements;
  q1.copy(h).multiply(k); a.set(0, -CANELA, 0).applyQuaternion(q1); b.set(0, -COXA, 0).applyQuaternion(h).add(a); // quadril → tornozelo, no referencial do corpo
  u.set(-B[1], -B[5], -B[9]);
  const cu = b.dot(u), sobra = MAX * MAX - b.lengthSq();
  if (d > 0) { if (cu <= 0 || sobra <= 0) return; d = Math.min(d, 0.8 * (Math.sqrt(cu * cu + sobra) - cu)); if (d < 0.0004) return; }
  q3.copy(q1).multiply(leg.ankle.quaternion); // o pé fica como estava
  b.addScaledVector(u, d);
  const r = b.length();
  leg.knee.rotation.z = -Math.acos(clamp((r * r - COXA * COXA - CANELA * CANELA) / (2 * COXA * CANELA), -1, 1));
  a.set(0, -CANELA, 0).applyQuaternion(leg.knee.quaternion); a.y -= COXA; a.applyQuaternion(h).normalize();
  h.premultiply(q2.setFromUnitVectors(a, b.divideScalar(r)));
  leg.ankle.quaternion.copy(q1.copy(h).multiply(leg.knee.quaternion).invert()).multiply(q3);
  leg.ankle.rotation.y = 0; // a pose só refaz x e z a cada quadro: o que sobrasse aqui iria se somando
  leg.hip.updateMatrixWorld(true);
}

// Queda e carrinho às vezes torcem o tornozelo além do que um pé aguenta, e o cano se dobraria sobre si.
function limita(an) {
  const lim = 1.05 + 0.27 * smooth(0, -0.6, an.rotation.z), gira = 2 * Math.acos(Math.min(1, Math.abs(an.quaternion.w)));
  if (gira > lim) { an.quaternion.slerp(PARADO, 1 - lim / gira); an.rotation.y = 0; an.updateMatrixWorld(true); }
}

export function pisa(v, st) {
  const C = st.calcado, legs = v.legs || (v.legs = [v.legL, v.legR]); if (!C) return;
  for (let i = 0; i < 2; i++) {
    const leg = legs[i], an = leg.ankle, s = i ? 1 : -1; let e = an.matrixWorld.elements;
    limita(an);
    const solto = v.p && v.p.kickT > 0 ? 0 : SOLTA, bico = 0.2 * e[1] - 0.045 * e[5] - 0.055 * Math.abs(e[9]) + e[13];
    const w = smooth(0.060, 0.012, bico) * smooth(0.35, 0.7, e[5]);
    let ang = Math.asin(clamp(-e[1], -1, 1)), f = solto + (clamp(ang, 0, DOBRA_MAX) - solto) * w;
    if (w > 0 && ang > 0.03) {
      let g = baixo(e, f, s);
      if (g > 0.0015) { estica(v, leg, Math.min(g * w, DESCE_MAX)); g = baixo(e = an.matrixWorld.elements, f, s); }
      const fim = Math.max(-1.45, an.rotation.z - GIRA_MAX);
      for (let k = 0; k < 3 && g > 0.0015; k++) {
        const z = Math.max(fim, an.rotation.z - g * w / Math.max(0.05, 0.115 * Math.cos(ang))); if (z >= an.rotation.z - 1e-4) break;
        an.rotation.z = z; an.updateMatrixWorld(true);
        ang = Math.asin(clamp(-e[1], -1, 1)); f = solto + (clamp(ang, 0, DOBRA_MAX) - solto) * w; g = baixo(e, f, s);
      }
      // Saindo do chão o pé já vai alto demais para deitar a planta: a ponta desdobra até só o bico tocar.
      if (g > 0.0015) { const alvo = g * (1 - w); let lo = 0, hi = f; for (let k = 0; k < 9; k++) { const c = (lo + hi) / 2; if (baixo(e, c, s) > alvo) hi = c; else lo = c; } f = lo; }
    }
    // Caído ou de lado, o esqueleto às vezes deixa a sola entrar no gramado: sobe o que faltar.
    if (bico < 0.05 || ang < -0.05) for (let k = 0; k < 3; k++) { const g = baixo(e, f, s); if (g > -0.001) break; estica(v, leg, Math.max(-0.14, g)); limita(an); }
    C.d[27 + 4 * i] = f; C.apoio[i] = w;
  }
}

const ALTO = CANELA - DOBRA.y; // joelho → boca do cano, com o pé em repouso
export function dobra(v, st) {
  const C = st.calcado, B = st.B, legs = v.legs || (v.legs = [v.legL, v.legR]);
  for (let i = 0; i < 2; i++) {
    const S = i ? 'R' : 'L', q = legs[i].ankle.quaternion, cn = B['cn' + S], anh = B['anh' + S];
    c.set(0, DOBRA.y, 0).applyQuaternion(q); c.y -= CANELA; const l = c.length();
    cn.quaternion.setFromUnitVectors(DN, a.copy(c).divideScalar(l)); cn.scale.y = l / ALTO;
    anh.position.copy(c); anh.quaternion.slerpQuaternions(cn.quaternion, q, 0.5);
    // Meio giro da canela em relação ao pé, para o cano e a língua.
    q1.copy(q).invert().multiply(anh.quaternion); const n = q1.w < 0 ? -1 : 1, k = 24 + 4 * i;
    if (C) { C.d[k] = q1.x * n; C.d[k + 1] = q1.y * n; C.d[k + 2] = q1.z * n; }
    // Dobrado, o meio da junta estica na direção da dobra: por fora vira quina (rótula, ponta do
    // cotovelo) em vez de cano curvado; por dentro as duas carnes encostam e o vão some.
    B['knh' + S].scale.x = 1 + 0.26 * smooth(0.2, 1.7, -legs[i].knee.rotation.z);
    B['elh' + S].scale.x = 1 + 0.40 * smooth(0.2, 1.7, (i ? v.armR : v.armL).elbow.rotation.z);
  }
}

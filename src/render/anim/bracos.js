// Nenhum braço entra no corpo. Na pose final, se o antebraço ou a mão caem dentro do tronco (a curva de olho na
// bola, o gesto que troca de lado), o braço gira no ombro até ficar rente à camisa. Ele sai pela frente, pelo lado
// ou por trás, conforme de onde vem: em vez de atravessar, escorrega em volta do corpo.
// São contas só no referencial do peito (v.spine), sem as matrizes do mundo.
import * as THREE from 'three';
import { clamp } from '../../sim/util.js';
import { ARM_Z, OMBRO_Y, TORSO, baixa } from './body/shape.js';
import { COSTAS } from './rig.js';

const BRACO = 0.28, ANTE = 0.275;
// Onde se mede: quanto do antebraço (1: o pulso; além dele, a mão) e a grossura ali (m).
const PONTOS = [[0.3, 0.034], [0.55, 0.032], [0.8, 0.028], [1, 0.024], [1.25, 0.018]];
// O tronco de 3 em 3 cm, da cintura ao ombro, a partir da base do peito: frente, costas, lado, x.
const DE = -0.12, ATE = 0.42, PASSO = 0.03, TRONCO = [];
for (let y = DE; y < ATE + 0.01; y += PASSO) {
  let j = 0; while (j < TORSO.length - 2 && baixa(TORSO[j + 1][0]) - 1.03 < y) j++;
  const A = TORSO[j], B = TORSO[j + 1], a = baixa(A[0]) - 1.03, u = clamp((y - a) / (baixa(B[0]) - 1.03 - a), 0, 1);
  TRONCO.push([1, 2, 3, 4].map((q) => A[q] + (B[q] - A[q]) * u));
}

// Quanto (m) um ponto de grossura r, em (x, z) na altura y, anda na direção (nx, nz) para sair do tronco. 0: já está fora.
function sai(x, y, z, nx, nz, r, W) {
  const k = clamp((y - DE) / PASSO, 0, TRONCO.length - 1.001), j = Math.floor(k), A = TRONCO[j], B = TRONCO[j + 1], m = (q) => A[q] + (B[q] - A[q]) * (k - j);
  const kx = 1 + (W - 1) * 0.6, f = m(0) * kx + r, c = m(1) * kx + r, l = m(2) * W + r, x0 = m(3);
  const g = (t) => { const X = x + nx * t - x0; return Math.pow(Math.abs(X) / (X >= 0 ? f : c), 2.3) + Math.pow(Math.abs(z + nz * t) / l, 2.3) - 1; };
  if (g(0) >= 0) return 0;
  let a = 0, b = 0.4;
  for (let i = 0; i < 12; i++) { const t = (a + b) / 2; if (g(t) < 0) a = t; else b = t; }
  return b;
}

const S = new THREE.Vector3(), E = new THREE.Vector3(), F = new THREE.Vector3(), P = new THREE.Vector3(), C = new THREE.Vector3(), N = new THREE.Vector3(), A0 = new THREE.Vector3(), Q = new THREE.Quaternion();
export function foraDoCorpo(v) {
  if (v.p.role === 'GK' || !v.bodyState) return; // (o goleiro tem as mãos na bola e no chão: gestures/keeper.js)
  const { hs, W } = v.bodyState.look, qt = v.torax.quaternion;
  for (let i = 0; i < 2; i++) {
    const arm = i ? v.armR : v.armL, sg = i ? 1 : -1, q = arm.shoulder.quaternion, tem = v.hands.tinha[i];
    S.set(arm.skin[0].position.x, OMBRO_Y * hs, sg * ARM_Z);
    for (let n = 0; n < 4; n++) {
      E.set(0, -BRACO, 0).applyQuaternion(q); F.set(0, -ANTE, 0).applyQuaternion(arm.elbow.quaternion).applyQuaternion(q);
      let pior = 0.0015;
      for (const [k, r] of PONTOS) {
        if (tem && k > 0.9) break; // (mão com destino encosta onde o gesto pediu, e o antebraço pode apertar o pano)
        P.copy(E).addScaledVector(F, k); C.copy(P).add(S);
        // (Da base do peito para baixo quem manda é a lombar: a cintura dobra.)
        const baixo = C.y < COSTAS / 2;
        if (baixo) { C.y -= COSTAS; C.applyQuaternion(qt); C.y += COSTAS; }
        const y = C.y > 0 ? C.y / hs : C.y;
        if (y < DE || y > ATE || Math.abs(C.z) > 0.26 || Math.abs(C.x) > 0.2) continue;
        // Para longe do outro lado do corpo: pela frente, de lado ou por trás.
        const x = C.x, z = C.z + sg * 0.1, h = Math.hypot(x, z) || 1, d = sai(C.x, y, C.z, x / h, z / h, tem ? r - 0.022 : r - 0.004, W);
        if (d > pior) { pior = d; A0.copy(P); N.set(x / h * d, 0, z / h * d); if (baixo) N.applyQuaternion(Q.copy(qt).invert()); }
      }
      if (pior <= 0.0015) break;
      N.add(A0).normalize(); q.premultiply(Q.setFromUnitVectors(A0.normalize(), N));
    }
  }
}

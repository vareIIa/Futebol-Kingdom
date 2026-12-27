// Sombra de contato de cada chuteira: mancha pequena e alongada sob o pé, que
// some quando ele sobe. A mancha geral do boneco (render/env/contact.js) fica
// no meio das pernas; esta é a que "assenta" o pé de apoio no gramado. Uma
// malha instanciada por cena (uma chamada de desenho para os 22): cada boneco
// tem duas instâncias fixas e as reescreve em updateBody; quem saiu da cena ou
// está escondido tem as suas zeradas no desenho (e a vaga volta a ficar livre).
import * as THREE from 'three';

const FS_MAX = 64;
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
let fsTex = null;
const _fm = new THREE.Matrix4(), _fq = new THREE.Quaternion(), _fp = new THREE.Vector3(), _fs = new THREE.Vector3(), _fe = new THREE.Euler();
function footShadows(scene) {
  let S = scene.userData.footShadows;
  if (S) return S;
  if (!fsTex) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 32;
    const g = cv.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(0,0,0,0.9)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
    fsTex = new THREE.CanvasTexture(cv);
  }
  const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({ map: fsTex, color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false });
  const m = new THREE.InstancedMesh(geo, mat, FS_MAX);
  m.count = 0; m.frustumCulled = false; m.renderOrder = 1;
  m.userData.env = true; // não é ator (ActorFX não mexe)
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  S = { mesh: m, owners: [] };
  m.onBeforeRender = () => {
    const O = S.owners;
    for (let j = 0; j < O.length; j++) {
      const o = O[j];
      if (o && (o.root.parent !== scene || !o.root.visible)) { m.setMatrixAt(2 * j, ZERO); m.setMatrixAt(2 * j + 1, ZERO); O[j] = null; }
    }
    m.count = 2 * O.length; m.instanceMatrix.needsUpdate = true;
  };
  scene.add(m);
  scene.userData.footShadows = S;
  return S;
}
export function footShadowWrite(v) {
  const sc = v.root.parent;
  if (!sc || !sc.isScene || !v.root.visible) return;
  const S = footShadows(sc), O = S.owners;
  let j = v.fsSlot;
  if (j === undefined || O[j] !== v) {
    j = O.findIndex((o) => !o || o.root.parent !== sc);
    if (j < 0) { if (O.length * 2 >= FS_MAX) return; j = O.length; }
    O[j] = v; v.fsSlot = j;
  }
  const legs = v.legs || (v.legs = [v.legL, v.legR]);
  for (let i = 0; i < 2; i++) {
    const e = legs[i].ankle.matrixWorld.elements;
    // Alturas do calcanhar e da planta: a mancha fica sob a parte do pé que está no chão e
    // encurta com ela (calcanhar no alto: só a ponta assenta).
    const fx = e[0], fz = e[2], yc = e[13] - 0.04 * e[1] - 0.045 * e[5], yp = e[13] + 0.13 * e[1] - 0.045 * e[5];
    const t = Math.max(-1, Math.min(1, (yc - yp) / 0.10)), h = Math.max(0, Math.min(yc, yp) - 0.02), k = Math.max(0, 1 - h / 0.25), m = 0.05 + 0.06 * t;
    if (k <= 0) { S.mesh.setMatrixAt(2 * j + i, ZERO); continue; }
    _fe.set(0, Math.atan2(-fz, fx), 0); _fq.setFromEuler(_fe);
    _fp.set(e[12] + fx * m, 0.014, e[14] + fz * m);
    _fs.set(0.3 * (1 - 0.4 * Math.abs(t)) * (0.6 + 0.4 * k), 1, 0.13 * (0.6 + 0.4 * k) * k);
    S.mesh.setMatrixAt(2 * j + i, _fm.compose(_fp, _fq, _fs));
  }
}

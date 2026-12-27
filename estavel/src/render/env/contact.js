// Sombras de contato: manchas escuras no chão, baratas, sem mapa de sombra.
import * as THREE from 'three';
import { tagEnv } from './common.js';

// As malhas rentes ao chão: com a grama em volume à mostra, turf.js as põe por cima dela.
export const RENTES = [];

function blobTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const g = cv.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(0,0,0,0.75)');
  gr.addColorStop(0.5, 'rgba(0,0,0,0.35)');
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(cv);
}
let blobTex = null;

// Raio de sombra: mancha alongada que começa no pé e some na ponta.
function spokeTexture() {
  const cv = document.createElement('canvas');
  cv.width = 32; cv.height = 128;
  const g = cv.getContext('2d');
  const img = g.createImageData(32, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 32; x++) {
    // A linha de cima do canvas vira a ponta (flipY): v = 0 no pé, embaixo.
    const u = (x + 0.5) / 16 - 1, v = 1 - (y + 0.5) / 128;
    const a = Math.max(0, 1 - u * u) * Math.pow(1 - v, 1.4) * Math.min(1, v * 10 + 0.3);
    img.data[(y * 32 + x) * 4 + 3] = Math.round(a * 255);
  }
  g.putImageData(img, 0, 0);
  return new THREE.CanvasTexture(cv);
}

// Sombras de contato dos bonecos: uma mancha sob os pés (assenta no chão em
// qualquer horário) e, à noite, um raio por torre sem mapa de sombra, o que dá a
// sensação de vários refletores. Duas malhas instanciadas: 2 chamadas de desenho.
const MAXP = 32, MAXL = 3;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const _e = new THREE.Euler();
export class PlayerContacts {
  constructor(scene) {
    const mk = (tex, n, order) => {
      const mat = new THREE.MeshBasicMaterial({ map: tex, color: 0x000000, transparent: true, depthWrite: false, opacity: 0.3 });
      const geo = new THREE.PlaneGeometry(1, 1);
      geo.rotateX(-Math.PI / 2);
      const m = tagEnv(new THREE.InstancedMesh(geo, mat, n));
      m.count = 0;
      m.frustumCulled = false;
      m.renderOrder = order;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(m); RENTES.push(m);
      return m;
    };
    const spokeGeoFix = (m) => { m.geometry.translate(0, 0, -0.5); }; // origem no pé, cresce para -z local
    this.blobs = mk(blobTex || (blobTex = blobTexture()), MAXP, 0);
    this.spokes = mk(spokeTexture(), MAXP * MAXL, 0);
    spokeGeoFix(this.spokes);
    this.lights = []; // posições [x, y, z] das torres que viram raio
  }

  set(blob, spokes, lights) {
    this.blobs.material.opacity = blob; this.blobs.visible = blob > 0;
    this.spokes.material.opacity = spokes; this.spokes.visible = spokes > 0 && lights.length > 0;
    this.lights = lights.slice(0, MAXL);
  }

  update(players) {
    const n = Math.min(players.length, MAXP);
    let k = 0, j = 0;
    for (let i = 0; i < n; i++) {
      const o = players[i];
      if (!o.visible) continue;
      const x = o.position.x, z = o.position.z;
      // Pulando: a mancha encolhe. A raiz do boneco fica no chão; quem sobe é o quadril
      // (o primeiro filho dela, a 0,93 m em pé).
      const lift = Math.max(0, o.position.y + (o.children.length ? o.children[0].position.y - 0.97 : 0));
      const sc = 1.15 / (1 + lift * 1.5);
      _p.set(x, 0.012, z); _s.set(sc, 1, sc); _q.identity();
      this.blobs.setMatrixAt(j++, _m.compose(_p, _q, _s));
      if (this.spokes.visible) {
        for (const L of this.lights) {
          const dx = x - L[0], dz = z - L[2];
          const d = Math.hypot(dx, dz) || 1;
          const len = Math.min(5, 1.85 * d / L[1]) * sc; // altura do boneco × distância / altura da torre
          _e.set(0, Math.atan2(-dx, -dz), 0);
          _q.setFromEuler(_e);
          _p.set(x, 0.011, z); _s.set(0.62 * sc, 1, len);
          this.spokes.setMatrixAt(k++, _m.compose(_p, _q, _s));
        }
      }
    }
    this.blobs.count = j;
    this.blobs.instanceMatrix.needsUpdate = true;
    this.spokes.count = k;
    if (k) this.spokes.instanceMatrix.needsUpdate = true;
  }
}

// Sombra de contato da bola: mancha escura que encolhe e some com a altura.
// O mapa de sombras do sol é largo demais para marcar a bola no chão.
export class BallShadow {
  constructor(scene) {
    this.mat = new THREE.MeshBasicMaterial({ map: blobTex || (blobTex = blobTexture()), transparent: true, depthWrite: false, opacity: 0.8 });
    this.mesh = tagEnv(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.mat));
    this.mesh.rotation.x = -Math.PI / 2;
    this.mesh.renderOrder = 1;
    scene.add(this.mesh); RENTES.push(this.mesh);
  }

  update(x, y, z) {
    const h = Math.max(0, y - 0.11);
    const s = 0.34 + h * 0.18;
    this.mesh.position.set(x, 0.015, z);
    this.mesh.scale.set(s, s, 1);
    this.mat.opacity = 0.75 / (1 + h * 1.4);
  }
}

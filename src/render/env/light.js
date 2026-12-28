// Luz: hemisfério, sol (ou refletor principal) com sombra ajustada à câmera e
// dois preenchimentos sem sombra. O número de luzes é fixo em todos os horários
// (só a intensidade muda), para a troca não recompilar os materiais.
import * as THREE from 'three';
import { HL, HW, tagEnv } from './common.js';
import { Sky } from './sky.js';

// Área onde a sombra importa: o campo com uma margem (jogadores, bola e gols).
// alto: até onde a sombra precisa cobrir (cabeça, bola alta) · dist: do sol ao centro da área ·
// folga: quanto a câmera de sombra enxerga para cada lado do centro (m).
const CAMPO = { x0: -HL - 7, x1: HL + 7, z0: -HW - 5, z1: HW + 5, alto: 2.6, dist: 150, folga: 90 };
const SNAP = 4;             // o tamanho da área muda em degraus de 4 m (não treme ao seguir)

const _ndc = [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [0, 1]];
const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _p = new THREE.Vector3();
const _rot = new THREE.Matrix4(), _inv = new THREE.Matrix4();
const _up = new THREE.Vector3(0, 1, 0), _zero = new THREE.Vector3();

export class Lighting {
  constructor(renderer, scene) {
    this.renderer = renderer;
    this.scene = scene;
    this.sky = new Sky(scene);
    scene.fog = new THREE.Fog(0xcdb9a2, 170, 460);

    this.hemi = tagEnv(new THREE.HemisphereLight(0xcfe0ff, 0x4a5a2a, 1.25));
    scene.add(this.hemi);
    const sun = this.sun = tagEnv(new THREE.DirectionalLight(0xffd2a0, 2.9));
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    scene.add(sun);
    scene.add(tagEnv(sun.target));
    this.fill = tagEnv(new THREE.DirectionalLight(0xbcd4ff, 0.45));
    this.fill2 = tagEnv(new THREE.DirectionalLight(0xffffff, 0));
    scene.add(this.fill, this.fill2);

    this.dir = new THREE.Vector3(-70, 48, 52).normalize(); // do centro para o sol
    this.half = [0, 0];       // meia largura/altura atuais da área de sombra
    this.fit = true;          // false: sombra cobre o campo todo (como antes)
    this.usaArea();
  }

  // De que tamanho é o lugar: o estádio ou a caixa de uma quadra.
  usaArea(area = CAMPO) {
    this.area = area; this.half[0] = 0;
    const c = this.sun.shadow.camera; c.near = area.dist - area.folga; c.far = area.dist + area.folga; c.updateProjectionMatrix();
  }

  set(p) {
    this.hemi.color.setHex(p.hemi.sky); this.hemi.groundColor.setHex(p.hemi.ground); this.hemi.intensity = p.hemi.intensity;
    this.sun.color.setHex(p.sun.color); this.sun.intensity = p.sun.intensity;
    this.dir.set(...p.sun.pos).normalize();
    for (const [L, q] of [[this.fill, p.fill], [this.fill2, p.fill2]]) {
      L.color.setHex(q.color); L.intensity = q.intensity; L.position.set(...q.pos);
    }
    this.scene.fog.color.setHex(p.fog.color); this.scene.fog.near = p.fog.near; this.scene.fog.far = p.fog.far;
    this.sky.set(p.sky, p.sun.pos);
    this.renderer.toneMappingExposure = p.exposure;
    this.half[0] = 0; // força refazer a área de sombra
  }

  setShadowSize(n) {
    const s = this.sun.shadow;
    if (s.mapSize.x === n) return;
    s.mapSize.set(n, n);
    if (s.map) { s.map.dispose(); s.map = null; } // recriado no próximo quadro
    this.half[0] = 0;
  }

  // Ajusta a câmera de sombra ao pedaço do campo que a câmera vê. O centro é
  // arredondado ao tamanho do texel no espaço da luz: andar com a câmera não
  // faz a borda das sombras "ferver".
  update(camera) {
    const sun = this.sun, sc = sun.shadow.camera, BOX = this.area;
    // Rotação da câmera de sombra (fixa para uma direção de luz).
    _rot.lookAt(this.dir, _zero, _up);
    _inv.copy(_rot).transpose();
    let x0 = BOX.x1, x1 = BOX.x0, z0 = BOX.z1, z1 = BOX.z0;
    if (this.fit) {
      _o.setFromMatrixPosition(camera.matrixWorld);
      for (const [nx, ny] of _ndc) {
        _d.set(nx, ny, 0.5).unproject(camera).sub(_o).normalize();
        // Raio que não chega ao chão (acima do horizonte): usa um ponto distante.
        const t = _d.y < -0.02 ? Math.min(-_o.y / _d.y, 260) : 260;
        const px = _o.x + _d.x * t, pz = _o.z + _d.z * t;
        x0 = Math.min(x0, px); x1 = Math.max(x1, px); z0 = Math.min(z0, pz); z1 = Math.max(z1, pz);
      }
      x0 = Math.max(x0, BOX.x0); x1 = Math.min(x1, BOX.x1); z0 = Math.max(z0, BOX.z0); z1 = Math.min(z1, BOX.z1);
      if (x1 - x0 < 8) { const c = (x0 + x1) / 2; x0 = c - 4; x1 = c + 4; }
      if (z1 - z0 < 8) { const c = (z0 + z1) / 2; z0 = c - 4; z1 = c + 4; }
    } else { x0 = BOX.x0; x1 = BOX.x1; z0 = BOX.z0; z1 = BOX.z1; }
    // Caixa (chão até a altura das cabeças) no espaço da luz.
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (let i = 0; i < 8; i++) {
      _p.set(i & 1 ? x1 : x0, i & 2 ? BOX.alto : 0, i & 4 ? z1 : z0).applyMatrix4(_inv);
      a0 = Math.min(a0, _p.x); a1 = Math.max(a1, _p.x); b0 = Math.min(b0, _p.y); b1 = Math.max(b1, _p.y);
    }
    // Tamanho em degraus, com folga para não alternar entre dois degraus.
    const need = [(a1 - a0) / 2 + 1, (b1 - b0) / 2 + 1];
    for (let k = 0; k < 2; k++) {
      const h = this.half[k];
      if (need[k] > h || need[k] < h - SNAP * 1.5) this.half[k] = Math.ceil(need[k] / SNAP) * SNAP;
    }
    const [hx, hy] = this.half;
    const tx = (2 * hx) / sun.shadow.mapSize.x, ty = (2 * hy) / sun.shadow.mapSize.y;
    const cx = Math.round((a0 + a1) / 2 / tx) * tx, cy = Math.round((b0 + b1) / 2 / ty) * ty;
    // Centro de volta ao mundo; o sol fica a DIST na direção da luz.
    _p.set(cx, cy, 0).applyMatrix4(_rot);
    sun.target.position.copy(_p);
    sun.position.copy(_p).addScaledVector(this.dir, BOX.dist);
    sun.target.updateMatrixWorld();
    sun.updateMatrixWorld();
    if (sc.right !== hx || sc.top !== hy) {
      sc.left = -hx; sc.right = hx; sc.top = hy; sc.bottom = -hy;
      sc.updateProjectionMatrix();
    }
  }
}

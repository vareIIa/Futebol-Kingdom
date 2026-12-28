// Rastro da bola na quadra: um risco claro atrás do chute forte e, na bola quente, fogo:
// fita laranja, brilho em volta, faísca e clarão no chão. Só desenho, sem luz nova na cena
// (recompilaria o material dos bonecos).
import * as THREE from 'three';

const N = 18;          // pontos da fita
const PASSO = 0.016;   // s entre eles
const FAISCAS = 26;
const FORTE = [15, 26]; // m/s: a partir daqui o chute risca, e a que velocidade risca inteiro

const manchas = (cor0, cor1) => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, cor0); r.addColorStop(0.35, cor1); r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
};

const _v = new THREE.Vector3(), _l = new THREE.Vector3(), _c = new THREE.Vector3(), QUENTE = new THREE.Color(1, 0.42, 0.08), CLARA = new THREE.Color(0.9, 0.96, 1);

export class Brasa {
  constructor(scene) {
    this.group = new THREE.Group(); this.group.visible = false;
    scene.add(this.group);
    this.pts = Array.from({ length: N }, () => new THREE.Vector3()); this.n = 0; this.t = 0;
    this.fogo = 0; this.risco = 0;

    const g = this.geo = new THREE.BufferGeometry(), idx = [];
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 8), 4).setUsage(THREE.DynamicDrawUsage));
    for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setIndex(idx);
    const soma = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
    this.fita = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ ...soma, vertexColors: true, side: THREE.DoubleSide }));
    this.fita.frustumCulled = false; this.fita.renderOrder = 4;

    const brilho = manchas('rgba(255,236,190,1)', 'rgba(255,120,24,.55)');
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ ...soma, map: brilho })); this.halo.renderOrder = 4;
    this.clarao = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ ...soma, map: brilho }));
    this.clarao.renderOrder = 2;

    const f = this.fg = new THREE.BufferGeometry();
    f.setAttribute('position', new THREE.BufferAttribute(new Float32Array(FAISCAS * 3).fill(-9), 3).setUsage(THREE.DynamicDrawUsage));
    this.faiscas = new THREE.Points(f, new THREE.PointsMaterial({ ...soma, map: brilho, size: 0.16, sizeAttenuation: true }));
    this.faiscas.frustumCulled = false; this.faiscas.renderOrder = 4;
    this.vel = new Float32Array(FAISCAS * 3); this.vida = new Float32Array(FAISCAS); this.prox = 0; this.solta = 0;
    this.group.add(this.fita, this.halo, this.clarao, this.faiscas);
  }

  limpa() { this.n = 0; this.fogo = this.risco = 0; this.group.visible = false; this.vida.fill(0); this.fg.attributes.position.array.fill(-9); }

  // p: onde a bola está desenhada · v: velocidade dela (m/s) · quente: está valendo 2? · cam: câmera
  update(dt, p, v, quente, cam) {
    const alvo = quente ? 1 : 0, r = Math.min(1, Math.max(0, (v - FORTE[0]) / (FORTE[1] - FORTE[0])));
    this.fogo += (alvo - this.fogo) * (1 - Math.exp(-(quente ? 7 : 4) * dt));
    this.risco += (r - this.risco) * (1 - Math.exp(-(r > this.risco ? 30 : 5) * dt));
    const forca = Math.max(this.fogo, this.risco * 0.75), on = forca > 0.02;
    // Pulou (saída, cobrança): a fita recomeça.
    if (this.n && this.pts[0].distanceTo(p) > 3) this.n = 0;
    this.t += dt;
    if (!this.n || this.t >= PASSO) {
      this.t = 0;
      for (let i = Math.min(this.n, N - 1); i > 0; i--) this.pts[i].copy(this.pts[i - 1]);
      this.pts[0].copy(p); this.n = Math.min(N, this.n + 1);
    } else this.pts[0].copy(p);
    this.group.visible = on;
    if (!on) return;

    const P = this.geo.attributes.position, C = this.geo.attributes.color, cor = _v.set(0, 0, 0), k = this.fogo;
    cor.set(CLARA.r + (QUENTE.r - CLARA.r) * k, CLARA.g + (QUENTE.g - CLARA.g) * k, CLARA.b + (QUENTE.b - CLARA.b) * k);
    const R = cor.x, G = cor.y, B = cor.z;
    cam.getWorldPosition(_c);
    for (let i = 0; i < N; i++) {
      const j = Math.min(i, this.n - 1), a = this.pts[j], b = this.pts[Math.min(j + 1, this.n - 1)], u = 1 - i / (N - 1);
      // De frente para a câmera, afinando para trás.
      _l.subVectors(a, b); if (_l.lengthSq() < 1e-6) _l.set(1, 0, 0);
      _l.cross(_v.subVectors(_c, a)).normalize().multiplyScalar((0.05 + 0.06 * k) * (0.25 + 0.75 * u));
      P.setXYZ(i * 2, a.x + _l.x, a.y + _l.y, a.z + _l.z); P.setXYZ(i * 2 + 1, a.x - _l.x, a.y - _l.y, a.z - _l.z);
      const al = i < this.n - 1 ? forca * u * u * (0.42 + 0.4 * k) : 0;
      C.setXYZW(i * 2, R, G + 0.35 * k * u * u, B, al); C.setXYZW(i * 2 + 1, R, G + 0.35 * k * u * u, B, al);
    }
    P.needsUpdate = C.needsUpdate = true;

    const pisca = 0.86 + 0.14 * Math.sin(performance.now() / 47) * Math.sin(performance.now() / 83);
    this.halo.position.copy(p); this.halo.scale.setScalar(0.85 * pisca); this.halo.material.opacity = 0.75 * k;
    this.clarao.position.set(p.x, 0.025, p.z); this.clarao.scale.set(3.1 * pisca, 1, 3.1 * pisca); this.clarao.material.opacity = 0.32 * k * Math.max(0, 1 - p.y / 3);
    this.halo.visible = this.clarao.visible = k > 0.02;

    const F = this.fg.attributes.position, V = this.vel;
    if (quente && (this.solta -= dt) <= 0) {
      this.solta = 0.028;
      const i = this.prox = (this.prox + 1) % FAISCAS, a = Math.random() * 6.28, s = 0.3 + Math.random() * 0.9;
      F.setXYZ(i, p.x, p.y, p.z); V[i * 3] = Math.cos(a) * s; V[i * 3 + 1] = 0.9 + Math.random() * 1.5; V[i * 3 + 2] = Math.sin(a) * s; this.vida[i] = 0.35 + Math.random() * 0.35;
    }
    for (let i = 0; i < FAISCAS; i++) {
      if (this.vida[i] <= 0) continue;
      if ((this.vida[i] -= dt) <= 0) { F.setY(i, -9); continue; }
      V[i * 3 + 1] -= 2.6 * dt;
      F.setXYZ(i, F.getX(i) + V[i * 3] * dt, F.getY(i) + V[i * 3 + 1] * dt, F.getZ(i) + V[i * 3 + 2] * dt);
    }
    F.needsUpdate = true;
  }
}

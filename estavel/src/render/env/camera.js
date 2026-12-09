// Câmera de transmissão.
import * as THREE from 'three';

const _v = new THREE.Vector3();

// Câmera lateral de transmissão: acompanha a bola com suavização, antecipa o
// ataque, aproxima de leve em lances perto do gol e treme pouco em chutes fortes
// e na trave. A aproximação é limitada para nunca esconder o jogo.
export class BroadcastCamera {
  constructor(camera) {
    this.camera = camera;
    this.look = new THREE.Vector3();
    this.pos = new THREE.Vector3(0, 30, 62);
    this.lead = new THREE.Vector2();
    this.zoom = 0;          // 0 = aberta, 1 = aproximação máxima
    this.shakeA = 0; this.shakeT = 0;
    this.override = null;   // { pos, look } na repetição
    this.cut = false;       // próximo update sem suavização (corte de câmera)
  }

  shake(amount) { this.shakeA = Math.min(1, Math.max(this.shakeA, amount)); }

  // opt: vx, vz (velocidade da bola), attack (-1, 0, 1: para onde o time com a
  // bola ataca), zoom (0..1 desejado).
  update(bx, bz, dt, opt = {}) {
    if (this.override) {
      this.camera.position.copy(this.override.pos);
      this.camera.lookAt(this.override.look);
      return;
    }
    const vx = opt.vx || 0, vz = opt.vz || 0, attack = opt.attack || 0;
    // Antecipação: olha um pouco à frente da bola e para o lado do ataque.
    const lx = THREE.MathUtils.clamp(vx * 0.35, -5, 5) + attack * 3.5;
    const lz = THREE.MathUtils.clamp(vz * 0.2, -2.5, 2.5);
    const kl = this.cut ? 1 : 1 - Math.exp(-1.6 * dt);
    this.lead.x += (lx - this.lead.x) * kl;
    this.lead.y += (lz - this.lead.y) * kl;

    const tx = THREE.MathUtils.clamp(bx * 0.9 + this.lead.x, -44, 44);
    const tz = bz * 0.55 + this.lead.y;
    const k = this.cut ? 1 : 1 - Math.exp(-4 * dt);
    this.look.x += (tx - this.look.x) * k;
    this.look.z += (tz - this.look.z) * k;

    // Aproximação suave: entra devagar e sai mais devagar ainda.
    const zt = THREE.MathUtils.clamp(opt.zoom || 0, 0, 1);
    const kz = this.cut ? 1 : 1 - Math.exp(-(zt > this.zoom ? 1.8 : 0.9) * dt);
    this.zoom += (zt - this.zoom) * kz;
    const f = 1 - 0.2 * this.zoom; // no máximo 20% mais perto: o campo continua jogável
    this.pos.set(this.look.x * 0.92, 27 * f, this.look.z + 50 * f);

    // Tremor: deslocamento pequeno e rápido que morre em ~0,4 s.
    this.shakeT += dt;
    this.shakeA *= Math.exp(-7 * dt);
    if (this.shakeA > 0.002) {
      const a = this.shakeA * 0.22, t = this.shakeT;
      this.pos.x += Math.sin(t * 53) * a;
      this.pos.y += Math.sin(t * 61 + 1.3) * a * 0.7;
      this.pos.z += Math.sin(t * 47 + 2.1) * a * 0.5;
    }
    this.cut = false;
    this.camera.position.copy(this.pos);
    _v.set(this.look.x, 0.5, this.look.z);
    this.camera.lookAt(_v);
  }
}

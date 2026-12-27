// O que o pneu deixa: marca de borracha no asfalto e fumaça ou poeira no ar. Uma malha cada um,
// com vagas fixas que giram: a mais velha cede o lugar.
import * as THREE from 'three';
import { rng } from '../render/env/common.js';
import { pintada } from './monta.js';

export class Marcas {
  constructor(cena, n = 1800) {
    this.n = n; this.i = 0; this.ult = new Map(); const g = this.g = new THREE.BufferGeometry(), I = new Uint32Array(n * 6); for (let i = 0; i < n; i++) I.set([0, 1, 2, 0, 2, 3].map((k) => k + i * 4), i * 6);
    g.setIndex(new THREE.BufferAttribute(I, 1)); for (const [k, t] of [['position', 3], ['aForca', 1]]) { const a = new THREE.BufferAttribute(new Float32Array(n * 4 * t), t); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); }
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      vertexShader: 'attribute float aForca; varying float vF; void main() { vF = aForca; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying float vF; void main() { gl_FragColor = vec4(0.012, 0.012, 0.015, vF); }' });
    this.malha = new THREE.Mesh(g, m); this.malha.frustumCulled = false; this.malha.renderOrder = 1; cena.add(this.malha);
  }
  // Uma roda (id) num ponto, virada para yaw, escorregando com força 0..1. Força 0 corta a marca.
  risca(id, x, z, yaw, forca, larg = 0.17, y = 0.012) {
    const u = this.ult.get(id); if (forca < 0.04) { if (u) this.ult.delete(id); return; }
    const nx = -Math.sin(yaw) * larg / 2, nz = Math.cos(yaw) * larg / 2, novo = { x, z, nx, nz, f: forca }; if (!u) { this.ult.set(id, novo); return; }
    const d = Math.hypot(x - u.x, z - u.z); if (d < 0.16) return; this.ult.set(id, novo); if (d > 3) return;
    const P = this.g.attributes.position, F = this.g.attributes.aForca, o = this.i * 4; this.i = (this.i + 1) % this.n;
    P.array.set([u.x - u.nx, y, u.z - u.nz, u.x + u.nx, y, u.z + u.nz, x + nx, y, z + nz, x - nx, y, z - nz], o * 3); F.array.set([u.f * 0.55, u.f * 0.55, forca * 0.55, forca * 0.55], o); for (const [A, t] of [[P, 3], [F, 1]]) { A.addUpdateRange(o * t, 4 * t); A.needsUpdate = true; }
  }
  limpa() { this.g.attributes.aForca.array.fill(0); this.g.attributes.aForca.clearUpdateRanges(); this.g.attributes.aForca.needsUpdate = true; this.ult.clear(); }
}

export class Fumaca {
  constructor(cena, n = 180, luz = 1) {
    this.n = n; this.i = 0; this.L = Array.from({ length: n }, () => ({ t: 9, d: 1 }));
    const q = new THREE.PlaneGeometry(1, 1), g = this.g = new THREE.InstancedBufferGeometry(); g.index = q.index; g.setAttribute('position', q.attributes.position); g.instanceCount = n;
    for (const [k, t] of [['aOnde', 4], ['aCor', 4]]) { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * t), t); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); }
    // Um floco: vários tufos que somem na beira. O que vale é a transparência.
    const mapa = pintada(128, 128, (c) => {
      const R = rng(31); for (let i = 0; i < 26; i++) { const a = R() * 6.283, d = Math.sqrt(R()) * 34, x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, t = 12 + R() * 16, r = c.createRadialGradient(x, y, 0, x, y, t); for (let k = 0; k <= 8; k++) r.addColorStop(k / 8, `rgba(255,255,255,${0.17 * (1 - k / 8) ** 2})`); c.fillStyle = r; c.fillRect(x - t, y - t, t * 2, t * 2); }
    }, { cor: false });
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { tM: { value: mapa }, uLuz: { value: luz } },
      // Cada floco virado para a câmera e girado de um jeito; perto do chão ele some aos poucos, sem corte reto.
      vertexShader: 'attribute vec4 aOnde, aCor; varying vec2 vUv; varying vec4 vC; varying float vH; void main() { vC = aCor; float a = float(gl_InstanceID) * 2.4, s = sin(a), k = cos(a); vUv = mat2(k, s, -s, k) * position.xy + 0.5; vec4 c = viewMatrix * vec4(aOnde.xyz, 1.0); c.xy += position.xy * aOnde.w; vH = (aOnde.y + dot(vec3(viewMatrix[1][0], viewMatrix[1][1], 0.0), vec3(position.xy * aOnde.w, 0.0))) / max(aOnde.w, 0.01); c.z += aOnde.w * 0.3; gl_Position = projectionMatrix * c; }',
      fragmentShader: 'uniform sampler2D tM; uniform float uLuz; varying vec2 vUv; varying vec4 vC; varying float vH; void main() { gl_FragColor = vec4(vC.rgb * uLuz, vC.a * texture2D(tM, vUv).a * smoothstep(-0.12, 0.3, vH)); }' });
    this.malha = new THREE.Mesh(g, m); this.malha.frustumCulled = false; this.malha.renderOrder = 5; cena.add(this.malha); this.mapa = mapa;
  }
  // o: { vx, vy, vz, tam, cresce, dura, cor: [r, g, b], a }
  solta(x, y, z, { vx = 0, vy = 0.4, vz = 0, tam = 0.35, cresce = 1.6, dura = 0.8, cor = [0.62, 0.64, 0.7], a = 0.35 } = {}) { Object.assign(this.L[this.i], { x, y, z, vx, vy, vz, tam, cresce, d: dura, cor, a, t: 0 }); this.i = (this.i + 1) % this.n; }
  update(dt) {
    const A = this.g.attributes.aOnde, C = this.g.attributes.aCor;
    this.L.forEach((p, i) => { if (p.t >= p.d) { A.array[i * 4 + 3] = 0; return; } p.t += dt; const u = Math.min(1, p.t / p.d), f = Math.exp(-1.8 * dt); p.vx *= f; p.vz *= f; p.vy *= f; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; A.array.set([p.x, p.y, p.z, p.tam + p.cresce * Math.sqrt(u)], i * 4); C.array.set([...p.cor, p.a * (1 - u) * Math.min(1, u * 8)], i * 4); }); A.needsUpdate = C.needsUpdate = true;
  }
}

// A cena de um jogo da cidade: céu, luz com sombra em volta do que importa, reflexos, efeitos e
// tamanho da tela. Usa o renderizador da partida. Cada jogo põe as coisas dele em `mundo.cena`,
// move `mundo.camera` e chama render().
import * as THREE from 'three';
import { compila } from '../render/compila.js';
import { PostFX } from '../render/env/post.js';
import { Ritmo } from '../render/env/ritmo.js';
import { Sky } from '../render/env/sky.js';

// reflexo: [azimute (rad), altura (m), distância (m), largura, altura do painel, força] das lâmpadas
// que aparecem na lataria; chao, meio e alto: a cor do entorno.
export const HORAS = {
  noite: {
    ceu: { top: 0x04070d, mid: 0x0c1424, horizon: 0x31333f, sun: 0x000000, sunSize: 0, halo: 0, stars: 1 }, nevoa: [0x1c2130, 90, 330],
    hemi: [0x8496cf, 0x3a3f36, 0.95], sol: { cor: 0xfff0d8, forca: 3.1, de: [-0.45, 0.8, 0.4] }, contra: { cor: 0xaac4ff, forca: 0.9 }, exposicao: 1.04, bloom: { strength: 0.6, radius: 0.6, threshold: 1.15 },
    grade: { sat: 1.1, contrast: 1.07, gain: [1.0, 1.0, 1.03], lift: [0.004, 0.006, 0.018] },
    reflexo: { chao: 0x23262b, meio: 0x2c3354, alto: 0x0a1020, lampadas: [[0.4, 9, 15, 5, 1.6, 16], [1.7, 9, 17, 5, 1.6, 13], [2.9, 9, 14, 5, 1.6, 16], [4.1, 9, 18, 5, 1.6, 12], [5.3, 9, 15, 5, 1.6, 15]] }, ambiente: 0.75,
  },
  // Laje à noite: quem ilumina é o cordão de lâmpadas, de cima; a lua só recorta por trás.
  laje: {
    ceu: { top: 0x070b18, mid: 0x111a35, horizon: 0x2a3050, sun: 0x000000, sunSize: 0, halo: 0, stars: 1 }, nevoa: [0x1e2747, 16, 150],
    hemi: [0x7f8fd6, 0x4a3b30, 0.85], sol: { cor: 0xffd29a, forca: 3.0, de: [0.22, 0.9, 0.5] }, contra: { cor: 0x9db8ff, forca: 1.15 }, exposicao: 1.04, bloom: { strength: 0.55, radius: 0.6, threshold: 1.2 },
    grade: { sat: 1.1, contrast: 1.06, gain: [1.02, 1.0, 1.0], lift: [0.006, 0.005, 0.016] },
    reflexo: { chao: 0x3a322a, meio: 0x2a3050, alto: 0x0c1226, lampadas: [[0.5, 6, 9, 5, 0.8, 9], [1.6, 6, 9, 5, 0.8, 9], [2.6, 6, 9, 5, 0.8, 9], [4.7, 6, 10, 7, 0.8, 8]] }, ambiente: 0.6,
  },
  tarde: {
    ceu: { top: 0x3f74bd, mid: 0x8db4dc, horizon: 0xf3d6ae, sun: 0xffe2b4, sunSize: 1.6, halo: 0.45, stars: 0 }, nevoa: [0xd9cdb8, 110, 420],
    hemi: [0xd5e4ff, 0x6a5c46, 1.15], sol: { cor: 0xffe0b6, forca: 3.2, de: [-0.62, 0.58, 0.5] }, contra: { cor: 0xc6d8ff, forca: 0.45 }, exposicao: 1.04, bloom: { strength: 0.2, radius: 0.4, threshold: 1.25 },
    grade: { sat: 1.07, contrast: 1.05, gain: [1.02, 1.0, 0.97], lift: [0.006, 0.002, 0] },
    reflexo: { chao: 0x6d6250, meio: 0xd2cdc0, alto: 0x7ba6d8, lampadas: [[2.6, 9, 14, 4, 4, 14]] }, ambiente: 0.62,
  },
  manha: {
    ceu: { top: 0x3b7cc9, mid: 0x8fc0e6, horizon: 0xe9e6d8, sun: 0xfff1d2, sunSize: 1.2, halo: 0.35, stars: 0 }, nevoa: [0xdfe3e0, 60, 330],
    hemi: [0xdbe9ff, 0x8a7a62, 1.2], sol: { cor: 0xfff0d6, forca: 3.3, de: [0.42, 0.74, -0.52] }, contra: { cor: 0xcfe0ff, forca: 0.35 }, exposicao: 1.0, bloom: { strength: 0.16, radius: 0.4, threshold: 1.3 },
    grade: { sat: 1.08, contrast: 1.05, gain: [1.01, 1.0, 0.99], lift: [0.004, 0.003, 0.004] },
    reflexo: { chao: 0x7c7468, meio: 0xd9d6cc, alto: 0x86b4e0, lampadas: [[-0.89, 11, 14, 4, 4, 14]] }, ambiente: 0.62,
  },
};

// O que a lataria reflete: o entorno em três cores e as lâmpadas.
function reflexos(renderer, R) {
  const s = new THREE.Scene(), g = new THREE.SphereGeometry(30, 32, 20), P = g.attributes.position, C = new Float32Array(P.count * 3), [a, b, c] = [R.chao, R.meio, R.alto].map((h) => new THREE.Color(h)), q = new THREE.Color();
  for (let i = 0; i < P.count; i++) { const y = P.getY(i) / 30; q.copy(b); if (y < 0) q.lerp(a, Math.min(1, -y * 6)); else q.lerp(c, Math.min(1, y * 1.6)); q.toArray(C, i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(C, 3)); s.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  for (const [az, y, d, w, h, k] of R.lampadas) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); m.material.color.setRGB(k, k * 0.95, k * 0.84); m.position.set(Math.cos(az) * d, y, Math.sin(az) * d); m.lookAt(0, 0, 0); s.add(m); }
  const p = new THREE.PMREMGenerator(renderer), rt = p.fromScene(s, 0.02); p.dispose(); s.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); return rt;
}

const _t = new THREE.Vector2(), _d = new THREE.Vector3();
export class Mundo {
  constructor(stage, hora = 'noite') {
    const H = this.H = HORAS[hora], r = this.renderer = stage.renderer, cena = this.cena = new THREE.Scene(); this.stage = stage; cena.userData.stage = stage;
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.12, 700); this.ceu = new Sky(cena); this.ceu.set(H.ceu, H.sol.de); cena.fog = new THREE.Fog(...H.nevoa);
    this.hemi = new THREE.HemisphereLight(...H.hemi); this.sol = new THREE.DirectionalLight(H.sol.cor, H.sol.forca); this.contra = new THREE.DirectionalLight(H.contra.cor, H.contra.forca); cena.add(this.hemi, this.sol, this.sol.target, this.contra, this.contra.target);
    const S = this.sol; S.castShadow = true; S.shadow.bias = -0.0005; S.shadow.normalBias = 0.022; S.shadow.camera.near = 1; S.shadow.camera.far = 120;
    this.amb = reflexos(r, H.reflexo); cena.environment = this.amb.texture; cena.environmentIntensity = H.ambiente;
    this.post = new PostFX(r, cena, this.camera); this.ritmo = new Ritmo(r.getContext()); this.tela = new THREE.Vector2(); this.nivel(); this.ilumina(0, 0);
  }
  // Qualidade gráfica das opções.
  nivel() {
    const q = this.stage.quality(), px = { low: 1024, medium: 2048, high: 2048 }[q], s = this.sol.shadow; this.q = q;
    if (s.mapSize.x !== px) { s.mapSize.set(px, px); if (s.map) { s.map.dispose(); s.map = null; } }
    this.post.bloomScale = { low: 0, medium: 0.8, high: 1 }[q]; this.post.set({ bloom: this.H.bloom, grade: this.H.grade });
  }
  // Sombra em volta de (x, z), num quadrado de meio lado raio; de: direção de onde vem a luz.
  ilumina(x, z, raio = 20, de = this.H.sol.de) {
    const S = this.sol, c = S.shadow.camera; _d.set(...de).normalize(); if (c.right !== raio) { c.left = c.bottom = -raio; c.right = c.top = raio; c.updateProjectionMatrix(); }
    // A luz anda em passos de um ponto da sombra: a borda não treme quando a câmera segue.
    const p = (2 * raio) / S.shadow.mapSize.x * 4; x = Math.round(x / p) * p; z = Math.round(z / p) * p;
    S.target.position.set(x, 0, z); S.position.copy(_d).multiplyScalar(60).add(S.target.position); this.contra.target.position.set(x, 0, z); this.contra.position.set(x - _d.x * 40, 22, z - _d.z * 40);
  }
  quadro(ms) { if (this.stage.quality() !== this.q) this.nivel(); if (this.stage.autoQuality && this.ritmo.quadro(ms)) this.post.setScale(this.ritmo.escala); }
  render() {
    const r = this.renderer, e = r.toneMappingExposure, t = r.getDrawingBufferSize(_t), c = this.camera;
    if (!t.equals(this.tela)) { this.tela.copy(t); this.post.setSize(); } const a = t.x / Math.max(1, t.y); if (c.aspect !== a) { c.aspect = a; c.updateProjectionMatrix(); }
    r.toneMappingExposure = this.H.exposicao; this.ritmo.comeca(); if (this.q === 'low') r.render(this.cena, c); else this.post.render(); this.ritmo.termina(); r.toneMappingExposure = e;
  }
  // Compila tudo antes de mostrar: sem isso o primeiro quadro trava.
  prepara() { return compila(this.renderer, this.cena, this.camera); }
  dispose() {
    const T = new Set(), solta = (m) => { for (const k in m) if (m[k] && m[k].isTexture) T.add(m[k]); m.dispose(); };
    this.cena.traverse((o) => { if (o.isMesh || o.isPoints || o.isSprite) { o.geometry.dispose(); [].concat(o.material).forEach(solta); if (o.isInstancedMesh) o.dispose(); } }); for (const t of T) if (t !== this.amb.texture) t.dispose();
    if (this.sol.shadow.map) this.sol.shadow.map.dispose(); this.amb.dispose(); if (this.post.pronto) { this.post.cena.dispose(); for (const l of this.post.luz) l.dispose(); for (const k of ['separa', 'desce', 'sobe', 'final']) this.post[k].dispose(); this.post.tela.geometry.dispose(); }
  }
}

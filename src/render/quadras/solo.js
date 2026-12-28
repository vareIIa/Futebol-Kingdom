// O chão da quadra respondendo ao jogo: o tênis risca o taco, solta pó no cimento e levanta poeira
// na terra. A leitura dos pés é a mesma do gramado (env/turf.js, Pisada); aqui está o que muda.
//
// Marcas e poeira são vagas fixas que giram (a mais velha cede o lugar), cada uma com a hora em que
// nasceu: na repetição a placa mostra o chão como ele estava na hora do lance, sem refazer nada.
import * as THREE from 'three';
import { tagEnv } from '../env/common.js';
import { Pisada } from '../env/turf.js';
import { TIPO } from '../env/dano.js';
import { GLSL_MATERIA, camada } from './materia.js';
import { FIM_FRAG } from './luz.js';

const MARCAS = 900, PO = 140, { clamp } = THREE.MathUtils;
// risco: cor e força da marca · larg: dela (m) · passada: força da pegada (0: não fica) · po: cor · levanta: quanto pó cada lance solta
const JEITO = {
  taco: { risco: [0.012, 0.010, 0.010], forca: 0.62, larg: 0.055, desliza: 0.16, passada: 0, po: [0.62, 0.58, 0.50], levanta: 0.12, parede: 0.35 },
  asfalto: { risco: [0.020, 0.019, 0.020], forca: 0.42, larg: 0.075, desliza: 0.20, passada: 0, po: [0.42, 0.40, 0.37], levanta: 0.42, parede: 1 },
  cimento: { risco: [0.030, 0.028, 0.028], forca: 0.42, larg: 0.070, desliza: 0.20, passada: 0, po: [0.50, 0.49, 0.46], levanta: 0.40, parede: 0.8 },
  terra: { risco: [0.115, 0.045, 0.020], forca: 0.60, larg: 0.130, desliza: 0.55, passada: 0.16, po: [0.62, 0.36, 0.20], levanta: 1.25, parede: 1 },
};

const quadrado = () => { const g = new THREE.InstancedBufferGeometry(); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); return g; };
const vagas = (g, nomes, n) => nomes.map((k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; });

export class Solo extends Pisada {
  constructor(cena, piso, U, tMat) {
    super();
    const J = this.J = JEITO[piso]; this.piso = piso; this.U = U; this.agora = { value: 0 }; this.luz = { value: new THREE.Color(1, 1, 1) }; this.im = this.ip = 0; this.k = 1;
    const gm = quadrado(); [this.mOnde, this.mForma] = vagas(gm, ['aOnde', 'aForma'], MARCAS); gm.instanceCount = MARCAS;
    // aOnde: x, z, rumo, hora · aForma: comprimento, largura, força, jeito (0 freada, 1 pegada, 2 deslize) + sorte
    this.marcas = new THREE.Mesh(gm, new THREE.ShaderMaterial({
      name: 'marcas', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
      uniforms: { uAgora: this.agora, tMat: { value: tMat }, uCor: { value: new THREE.Color(...J.risco) }, uLuz: this.luz },
      vertexShader: /* glsl */`
        attribute vec4 aOnde, aForma; uniform float uAgora; varying vec2 vQ; varying vec2 vM; varying vec3 vF;
        void main() { vQ = position.xy; float viva = step(aOnde.w, uAgora) * step(0.001, aForma.z), c = cos(aOnde.z), s = sin(aOnde.z); vec2 l = position.xy * aForma.xy * 0.5 * viva; vec2 p = aOnde.xy + vec2(c * l.x - s * l.y, s * l.x + c * l.y); vM = l; vF = vec3(aForma.z, floor(aForma.w), fract(aForma.w)); gl_Position = projectionMatrix * viewMatrix * vec4(p.x, 0.004, p.y, 1.0); }`,
      fragmentShader: /* glsl */`
        ${GLSL_MATERIA} uniform vec3 uCor, uLuz; varying vec2 vQ; varying vec2 vM; varying vec3 vF;
        void main() {
          float x = vQ.x * 0.5 + 0.5, y = abs(vQ.y), n = texture(tMat, vec3(vec2(vM.x * 0.6 + vF.z * 3.0, vM.y * 2.2 + vF.z * 7.0), ${camada('ruido')}.0)).a, a;
          if (vF.y > 1.5) a = (1.0 - smoothstep(0.55, 1.0, y)) * smoothstep(0.0, 0.03, x) * smoothstep(1.0, 0.97, x) * (0.25 + 0.75 * smoothstep(0.35, 0.65, n)); // deslize: emendado no trecho seguinte
          else if (vF.y > 0.5) a = 1.0 - smoothstep(0.4, 1.0, length(vQ)); // pegada
          else a = (1.0 - smoothstep(0.35, 1.0, y)) * smoothstep(0.0, 0.25, x) * pow(1.0 - x, 0.6) * 1.35 * smoothstep(0.30, 0.55, n + 0.25 * (1.0 - x)); // freada: cheia no começo, some na ponta
          gl_FragColor = vec4(uCor * uLuz, clamp(a * vF.x, 0.0, 0.9));
          ${FIM_FRAG.replace('#include <fog_fragment>', '')}
        }`,
    }));
    const gp = quadrado(); [this.pOnde, this.pVai, this.pForma] = vagas(gp, ['aOnde', 'aVai', 'aForma'], PO); gp.instanceCount = PO;
    // aOnde: x, y, z, hora · aVai: velocidade, duração · aForma: tamanho, quanto cresce, força, sorte
    this.po = new THREE.Mesh(gp, new THREE.ShaderMaterial({
      name: 'poeira', transparent: true, depthWrite: false, uniforms: { uAgora: this.agora, tMat: { value: tMat }, uCor: { value: new THREE.Color(...J.po) }, uLuz: this.luz },
      vertexShader: /* glsl */`
        attribute vec4 aOnde, aVai, aForma; uniform float uAgora; varying vec2 vQ; varying vec3 vF; varying float vChao;
        void main() {
          float t = uAgora - aOnde.w, u = clamp(t / max(aVai.w, 0.01), 0.0, 1.0), viva = step(0.0, t) * step(t, aVai.w) * step(0.001, aForma.z), r = (aForma.x + aForma.y * sqrt(u)) * viva, g = aForma.w * 6.28 + u * (aForma.w - 0.5);
          vec3 c = aOnde.xyz + aVai.xyz * (1.0 - exp(-2.6 * t)) / 2.6; vec4 p = viewMatrix * vec4(c, 1.0); p.xy += position.xy * r; vChao = (c.y + dot(vec3(viewMatrix[1][0], viewMatrix[1][1], 0.0), vec3(position.xy * r, 0.0))) / max(r, 0.01); p.z += 0.25 * r;
          vQ = mat2(cos(g), sin(g), -sin(g), cos(g)) * position.xy; vF = vec3(aForma.z * (1.0 - u) * (1.0 - u) * min(1.0, u * 14.0), aForma.w, 0.0); gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: /* glsl */`
        ${GLSL_MATERIA} uniform vec3 uCor, uLuz; varying vec2 vQ; varying vec3 vF; varying float vChao;
        void main() { float n = texture(tMat, vec3(vQ * 0.09 + vF.y * 5.0, ${camada('ruido')}.0)).r, a = smoothstep(1.0, 0.15, length(vQ) + 0.55 * (n - 0.5)) * vF.x * smoothstep(-0.15, 0.45, vChao); if (a < 0.003) discard; gl_FragColor = vec4(uCor * uLuz * (0.85 + 0.3 * n), a);
          ${FIM_FRAG.replace('#include <fog_fragment>', '')} }`,
    }));
    this.marcas.renderOrder = 0; this.po.renderOrder = 5;
    for (const m of [this.marcas, this.po]) { m.frustumCulled = false; cena.add(tagEnv(m)); }
  }

  setQuality(q) { this.k = q === 'low' ? 0.5 : 1; }
  // A poeira e a marca não têm normal: recebem a luz que cai no chão, de uma vez.
  setTime(p) { const c = this.luz.value.setRGB(0, 0, 0), q = new THREE.Color(); for (const [h, i, y] of [[p.hemi.sky, p.hemi.intensity, 1], [p.sun.color, p.sun.intensity, p.sun.pos[1] / Math.hypot(...p.sun.pos)], [p.fill.color, p.fill.intensity, 0.5], [p.fill2.color, p.fill2.intensity, 0.5]]) c.add(q.setHex(h).multiplyScalar(i * y)); c.multiplyScalar(1 / Math.PI); }
  view() {}
  clear() { super.clear(); this.agora.value = 0; for (const a of [this.mForma, this.pForma]) { a.array.fill(0); a.clearUpdateRanges(); a.needsUpdate = true; } this.im = this.ip = 0; }
  dispose() { for (const m of [this.marcas, this.po]) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } }

  // ---------- o que cada lance deixa ----------
  risca(x, z, rumo, comp, larg, forca, jeito) {
    const o = this.im * 4; this.im = (this.im + 1) % MARCAS;
    this.mOnde.array.set([x, z, rumo, this.t], o); this.mForma.array.set([comp, larg, forca, jeito + 0.999 * Math.random()], o);
    for (const a of [this.mOnde, this.mForma]) { a.addUpdateRange(o, 4); a.needsUpdate = true; }
  }
  sopra(x, y, z, vx, vy, vz, tam, cresce, forca, dura) {
    const o = this.ip * 4; this.ip = (this.ip + 1) % PO;
    this.pOnde.array.set([x, y, z, this.t], o); this.pVai.array.set([vx, vy, vz, dura], o); this.pForma.array.set([tam, cresce, forca, Math.random()], o);
    for (const a of [this.pOnde, this.pVai, this.pForma]) { a.addUpdateRange(o, 4); a.needsUpdate = true; }
  }

  passo(x, z, rumo, sp) {
    const J = this.J; if (J.passada) this.risca(x, z, rumo, 0.30, 0.12, J.passada * clamp(sp / 5, 0.4, 1), 1);
    if (J.levanta > 1 && sp > 3.2 && Math.random() < 0.5 * this.k) { const q = Math.min(1, sp / 7); this.sopra(x, 0.04, z, -Math.cos(rumo) * 0.35, 0.35 * q, -Math.sin(rumo) * 0.35, 0.10, 0.42 * q, 0.20 * q, 0.75); }
  }
  marca(tipo, x, z, rumo, comp, larg, forca) {
    const J = this.J;
    if (tipo === TIPO.travas) this.risca(x, z, rumo, comp * 1.35, J.larg * (0.8 + 0.5 * Math.random()), J.forca * clamp(forca, 0.3, 1), 0);
    else if (tipo === TIPO.corpo || tipo === TIPO.chute) { if (J.levanta > 1) this.risca(x, z, rumo, comp, larg * 0.7, J.forca * 0.5 * forca, 1); }
  }
  arrasta(tipo, S, ate, e) {
    const J = this.J, m = (S.feito + ate) / 2; this.risca(S.x + S.ux * m, S.z + S.uz * m, S.ang, ate - S.feito + 0.02, J.desliza * (0.7 + 0.5 * e), J.forca * 0.75 * e, 2);
  }
  // Pó do pé: nos lances fortes, e na terra em quase todos.
  solta(x, z, ux, uz, n, sp, alto) {
    const q = this.J.levanta * this.k * clamp(n / 9, 0, 1.2); if (q < 0.10) return; const v = Math.hypot(ux, uz) || 1;
    for (let i = 0, m = q > 0.5 ? 2 : 1; i < m; i++) this.sopra(x + (Math.random() - 0.5) * 0.12, 0.05, z + (Math.random() - 0.5) * 0.12, (ux / v) * sp * 0.45 + (Math.random() - 0.5) * 0.5, 0.25 + 0.22 * alto * Math.min(1, q), (uz / v) * sp * 0.45 + (Math.random() - 0.5) * 0.5, 0.10 + 0.08 * q, 0.35 + 0.35 * q, clamp(0.14 + 0.26 * q, 0, 0.42), 0.6 + 0.6 * Math.min(1, q));
  }
  // Reboco ou madeira que solta pó onde a bola bateu. (nx, nz): para onde a parede olha.
  bate(x, y, z, nx, nz, forca) {
    const q = this.J.parede * this.k * clamp((forca - 5) / 14, 0, 1); if (q < 0.05) return;
    for (let i = 0; i < 2; i++) this.sopra(x + nx * 0.1, y, z + nz * 0.1, nx * (0.5 + 0.5 * Math.random()) + (Math.random() - 0.5) * 0.5, 0.15 - 0.3 * Math.random(), nz * (0.5 + 0.5 * Math.random()) + (Math.random() - 0.5) * 0.5, 0.08, 0.30 + 0.25 * q, 0.10 + 0.22 * q, 0.7 + 0.3 * q);
  }
  mostra(T) { this.agora.value = T; }
}

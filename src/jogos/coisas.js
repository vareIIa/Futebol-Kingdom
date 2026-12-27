// Coisas que aparecem em mais de um jogo da cidade. As que são peça só devolvem um Monta, para quem
// pede juntar com o resto (m.geometrias()).
//
//   ruido(seed) → (x, z) → 0..1       arvores() → { tipos: [[copa, folha], ...], folhagem }
//   granito(r)                        a textura do asfalto, com o rng de quem chama
//   capacete()                        no referencial da cabeça
//   cadeira(m, cor)                   de plástico, dentro de um Monta, virada para +x
import * as THREE from 'three';
import { rng } from '../render/env/common.js';
import { Monta, curva, pintada } from './monta.js';

// Ruído suave de valores, 0 a 1 (terra batida, manchas do asfalto, reboco velho).
export function ruido(seed) {
  const r = rng(seed), T = new Float32Array(4096).map(() => r()), v = (x, z) => T[((x & 63) * 64 + (z & 63)) & 4095], s = (t) => t * t * (3 - 2 * t);
  return (x, z) => { const a = Math.floor(x), b = Math.floor(z), u = s(x - a), w = s(z - b); return (v(a, b) * (1 - u) + v(a + 1, b) * u) * (1 - w) + (v(a, b + 1) * (1 - u) + v(a + 1, b + 1) * u) * w; };
}

// Pedrisco do asfalto: cinza claro, para a cor vir de quem pinta.
export const granito = (r) => pintada(512, 512, (g) => {
  const d = g.createImageData(512, 512); for (let i = 0; i < 512 * 512; i++) { const v = 176 + (r() - 0.5) * 66 + (r() < 0.045 ? 46 : 0) - (r() < 0.05 ? 52 : 0); d.data[i * 4] = v; d.data[i * 4 + 1] = v; d.data[i * 4 + 2] = v + 3; d.data[i * 4 + 3] = 255; } g.putImageData(d, 0, 0);
}, { repete: true });

// Cadeira de plástico empilhável, a de toda calçada e toda laje.
export function cadeira(m, cor = 0xf2f1ea) {
  // Tira de plástico ao longo de um caminho: w de largura (em z), e de espessura.
  const tira = (P, w, e) => m.loft(P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (-(b[1] - a[1]) / l) * e / 2, ny = ((b[0] - a[0]) / l) * e / 2; return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [p[0] + nx * u, p[1] + ny * u, p[2] + (v * w) / 2]); }), { vinco: 30 });
  m.tinta(cor, 'plastico').caixa(0.44, 0.022, 0.45, 0.01, 0.43, 0, { r: 0.01, rz: 0.045 }); m.caixa(0.03, 0.05, 0.45, 0.222, 0.424, 0, { r: 0.014 }); m.caixa(0.03, 0.08, 0.41, -0.3, 0.86, 0, { r: 0.013, rz: 0.25 });
  for (const s of [-1, 1]) { tira(curva([[0.25, 0, s * 0.245], [0.225, 0.3, s * 0.242], [0.2, 0.56, s * 0.255], [0.13, 0.645, s * 0.262], [-0.08, 0.655, s * 0.255], [-0.235, 0.63, s * 0.222]], 4), 0.05, 0.022); tira(curva([[-0.29, 0, s * 0.235], [-0.225, 0.22, s * 0.228], [-0.205, 0.43, s * 0.222], [-0.25, 0.68, s * 0.21], [-0.3, 0.86, s * 0.19]], 3), 0.045, 0.022); }
  for (let i = -2; i <= 2; i++) tira([[-0.205, 0.44, i * 0.074], [-0.248, 0.66, i * 0.072], [-0.298, 0.85, i * 0.066]], 0.05, 0.012);
}

// Três árvores: copa em bolas irregulares forradas de folha, com tufos soltos por cima para quebrar o
// contorno. Cada uma são duas geometrias: o tronco (material fosco) e a copa (folhagem).
export function arvores() {
  const v = new THREE.Vector3(), n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), cor = new THREE.Color();
  // Na metade esquerda, um tufo solto; na direita, um forro de folhas sem buraco.
  const folhas = pintada(512, 256, (g) => {
    const r = rng(4), folha = (x, y, claro) => { g.save(); g.translate(x, y); g.rotate(r() * 6.283); g.fillStyle = `rgb(${claro * 0.92},${claro},${claro * 0.8})`; g.beginPath(); g.ellipse(0, 0, 15 + r() * 8, 5.5 + r() * 3, 0, 0, 6.283); g.fill(); g.restore(); };
    for (let i = 0; i < 120; i++) { const d = Math.sqrt(r()) * 104, t = r() * 6.283; folha(128 + Math.cos(t) * d, 128 + Math.sin(t) * d, 150 + r() * 105); }
    g.beginPath(); g.rect(256, 0, 256, 256); g.clip(); g.fillStyle = 'rgb(66,74,56)'; g.fillRect(256, 0, 256, 256); for (let i = 0; i < 420; i++) folha(256 + r() * 256, r() * 256, 84 + (i / 420) * 120 + r() * 40);
  });
  const folhagem = new THREE.MeshStandardMaterial({ map: folhas, alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: true, roughness: 0.9, envMapIntensity: 0.3 }); folhagem.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal; float faceDirection = 1.0;'); };
  const tipos = [0, 1, 2].map((s) => {
    const m = new Monta(), r = rng(50 + s), Q = [], N = [], C = [], U = [], I = []; m.tinta(0x5a4634, 'fosco').tubo([[0, 0, 0], [0.08, 1.3, 0.04], [0, 2.6, 0]], (u) => 0.17 - 0.07 * u, { lados: 7 }); for (let k = 0; k < 3; k++) { const t = k * 2.1 + r(); m.tubo([[0.03, 1.9 + k * 0.2, 0], [Math.cos(t) * 0.8, 2.9 + k * 0.2, Math.sin(t) * 0.8]], (u) => 0.07 - 0.04 * u, { lados: 5 }); }
    for (let i = 0; i < 6; i++) {
      const raio = 1.1 + r() * 0.55, cx = (r() - 0.5) * 2, cy = 3 + r() * 1.5, cz = (r() - 0.5) * 2, g = new THREE.IcosahedronGeometry(raio, 2), A = g.attributes.position, f = ruido(70 + i + s * 9), verde = [0x37632f, 0x2c5530, 0x44703a][Math.floor(r() * 3)];
      for (let k = 0; k < A.count; k++) {
        const x = A.getX(k), y = A.getY(k), z = A.getZ(k), e = 0.7 + 0.5 * f(x * 2.1 + 9 + z, y * 2.1 + 9 - z), l = Math.hypot(x, y, z); if (k % 3 === 0) v.set(r(), r(), 0); // cada face pega um pedaço do forro
        I.push(Q.length / 3); Q.push(cx + x * e, cy + y * e * 0.86, cz + z * e); N.push(x / l, y / l, z / l); cor.set(verde).multiplyScalar(0.72 + 0.35 * Math.max(0, y / l)); C.push(cor.r, cor.g, cor.b); U.push(0.505 + 0.49 * (v.x * 0.45 + [0, 0.5, 0.25][k % 3]), 0.01 + 0.98 * (v.y * 0.5 + [0, 0, 0.45][k % 3]));
      }
      for (let k = 0; k < 58; k++) {
        const t = r() * 6.283, h = r() * 1.92 - 0.94, w = Math.sqrt(Math.max(0, 1 - h * h)); n.set(Math.cos(t) * w, h, Math.sin(t) * w); v.copy(n).multiplyScalar(raio * (0.84 + r() * 0.22)); v.y *= 0.86; v.x += cx; v.y += cy; v.z += cz; a.set(r() - 0.5, r() - 0.5, r() - 0.5).cross(n).normalize(); b.copy(n).cross(a); a.addScaledVector(n, (r() - 0.5) * 0.9); const l = 0.36 + r() * 0.24, o = Q.length / 3;
        cor.set(verde).multiplyScalar(0.8 + 0.5 * r() + 0.35 * Math.max(0, h)); for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { Q.push(v.x + (a.x * x + b.x * y) * l, v.y + (a.y * x + b.y * y) * l, v.z + (a.z * x + b.z * y) * l); N.push(n.x, n.y + 0.35, n.z); C.push(cor.r, cor.g, cor.b); U.push(x * 0.25 + 0.25, y * 0.5 + 0.5); } I.push(o, o + 1, o + 2, o, o + 2, o + 3);
      }
    }
    const F = new THREE.BufferGeometry(); F.setIndex(I); for (const [k, l, t] of [['position', Q, 3], ['normal', N, 3], ['color', C, 3], ['uv', U, 2]]) F.setAttribute(k, new THREE.Float32BufferAttribute(l, t)); return [m.geometrias().get('fosco'), F];
  });
  return { tipos, folhagem };
}

// Capacete aberto com viseira, no referencial da cabeça (x frente, meio da cabeça na origem).
export function capacete() {
  const m = new Monta(), N = 84, az = (k) => (k / N) * 2 * Math.PI, sua = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const E = [0.148, 0.14, 0.127], C = [-0.004, 0.028, 0]; // raios e centro do casco
  const beira = (a) => { const q = Math.abs(((a + Math.PI) % (2 * Math.PI)) - Math.PI), t = sua(0.98, 1.34, q); return 0.052 * (1 - t) + (-0.098 - 0.018 * sua(1.8, 3.0, q)) * t; };
  const pt = (a, y, k = 1, dy = 0) => { const v = (y - C[1]) / E[1], h = Math.sqrt(Math.max(0, 1 - Math.min(1, Math.abs(v)) ** 2.3)); return [C[0] + Math.cos(a) * E[0] * h * k, y + dy, Math.sin(a) * E[2] * h * k]; };
  const topo = C[1] + E[1], anel = (t, k = 1) => Array.from({ length: N }, (_, i) => { const a = az(i), y0 = beira(a); return pt(a, y0 + (topo - 0.0005 - y0) * Math.sin(t * Math.PI / 2), k); });
  m.tinta(0xffffff, 'pintura').loft([0, 0.06, 0.14, 0.24, 0.35, 0.46, 0.57, 0.68, 0.78, 0.87, 0.94, 0.985, 1].map((t) => anel(t)), { tampa: false, vinco: 60 });
  m.tinta(0x1b1d21, 'fosco').loft([anel(0, 1.006), anel(0.05, 1.008), anel(0.0, 0.93), anel(0.02, 0.86)], { tampa: false, vinco: 70 });
  // Faixa da testa à nuca, na mesma curva do casco e um fio acima dela.
  m.tinta(0xffffff, 'detalhe'); for (const s of [1, -1]) m.loft(Array.from({ length: 34 }, (_, i) => {
    const y0 = beira(s > 0 ? 0 : Math.PI) + 0.01, y = y0 + (topo - y0) * Math.sin((i / 33) * Math.PI / 2), h = Math.sqrt(Math.max(0, 1 - Math.abs((y - C[1]) / E[1]) ** 2.3));
    return [-1, -0.5, 0, 0.5, 1].map((u) => { const z = Math.max(-1, Math.min(1, (u * s * 0.027) / Math.max(1e-6, E[2] * h))); return [C[0] + s * E[0] * h * Math.sqrt(1 - z * z) * 1.007, y + 0.0009, z * E[2] * h * 1.007]; });
  }), { tampa: false, fecha: false, vinco: 60 });
  // Viseira: bolha transparente presa nos lados, com o botão dela.
  const vis = (y, k) => Array.from({ length: 27 }, (_, i) => { const a = -1.22 + (i / 26) * 2.44, e = Math.max(0, Math.cos(a)); return [C[0] + Math.cos(a) * (E[0] * 1.0 + 0.012 + 0.02 * e * k), y, Math.sin(a) * (E[2] + 0.006)]; });
  m.tinta(0x1d2c3a, 'vidro').loft([vis(0.062, 0), vis(0.035, 0.6), vis(0.0, 1), vis(-0.04, 0.95), vis(-0.07, 0.7)], { tampa: false, fecha: false, vinco: 80 });
  for (const s of [-1, 1]) m.em(C[0] + 0.048, 0.01, s * (E[2] + 0.004), () => m.tinta(0x14161a, 'plastico').torno([[0, 0.009], [0.014, 0.007], [0.017, 0], [0.017, -0.012], [0, -0.012]], { eixo: 'z', lados: 16 }));
  m.tinta(0x14161a, 'fosco').tubo(curva([[0.012, -0.075, -0.108], [0.024, -0.118, -0.072], [0.036, -0.142, 0], [0.024, -0.118, 0.072], [0.012, -0.075, 0.108]], 6), 0.0045, { lados: 6 });
  return m;
}

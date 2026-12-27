// Objetos 3D feitos por código (kart, carro, laje, arquibancada), juntos por material: um
// desenho por material, não por peça. Eixos: x à frente, y para cima, z à direita.
//
//   const m = new Monta();
//   m.tinta(0xd13b2e, 'pintura').caixa(1, 0.4, 0.5, 0, 0.2, 0, { r: 0.05 });
//   m.em(2, 0, 0, () => { ... }, { ry: 1 });       peças num referencial próprio
//   m.loft(aneis, { pinta: (i, j) => [cor, material] })   uma faixa de outra cor na mesma peça
//   const grupo = m.malhas(materiais);              um Group com uma malha por material
//
// Cada forma sai como triângulos soltos; `vinco` (graus) diz a partir de que ângulo a quina
// fica viva. Forma fechada pode vir em qualquer sentido: o lado de fora sai do volume dela.
import * as THREE from 'three';

const _v = new THREE.Vector3(), _c = new THREE.Color(), _m = new THREE.Matrix4(), _e = new THREE.Euler(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const RAD = Math.PI / 180;

// Normais com quina: cada canto soma as faces vizinhas que não dobram mais que o vinco.
function normais(P, vinco) {
  const n = P.length / 9, F = new Float32Array(n * 3), N = new Float32Array(P.length), nos = new Map(), cos = Math.cos(vinco * RAD), chave = (i) => `${Math.round(P[i] * 5e3)},${Math.round(P[i + 1] * 5e3)},${Math.round(P[i + 2] * 5e3)}`;
  for (let t = 0; t < n; t++) {
    const i = t * 9, ax = P[i + 3] - P[i], ay = P[i + 4] - P[i + 1], az = P[i + 5] - P[i + 2], bx = P[i + 6] - P[i], by = P[i + 7] - P[i + 1], bz = P[i + 8] - P[i + 2];
    F[t * 3] = ay * bz - az * by; F[t * 3 + 1] = az * bx - ax * bz; F[t * 3 + 2] = ax * by - ay * bx;
    for (let k = 0; k < 3; k++) { const c = chave(i + k * 3); let l = nos.get(c); if (!l) nos.set(c, l = []); l.push(t); }
  }
  for (let t = 0; t < n; t++) {
    const fx = F[t * 3], fy = F[t * 3 + 1], fz = F[t * 3 + 2], fl = Math.hypot(fx, fy, fz) || 1;
    for (let k = 0; k < 3; k++) {
      const i = t * 9 + k * 3; let x = 0, y = 0, z = 0;
      for (const o of nos.get(chave(i))) { const gx = F[o * 3], gy = F[o * 3 + 1], gz = F[o * 3 + 2], gl = Math.hypot(gx, gy, gz) || 1; if ((gx * fx + gy * fy + gz * fz) / (gl * fl) >= cos) { x += gx; y += gy; z += gz; } }
      const l = Math.hypot(x, y, z) || 1; N[i] = x / l; N[i + 1] = y / l; N[i + 2] = z / l;
    }
  }
  return N;
}
const volume = (P) => { let v = 0; for (let i = 0; i < P.length; i += 9) v += P[i] * (P[i + 4] * P[i + 8] - P[i + 5] * P[i + 7]) - P[i + 1] * (P[i + 3] * P[i + 8] - P[i + 5] * P[i + 6]) + P[i + 2] * (P[i + 3] * P[i + 7] - P[i + 4] * P[i + 6]); return v; };
const inverte = (P, U) => { for (let i = 0; i < P.length; i += 9) for (let k = 0; k < 3; k++) { const a = P[i + 3 + k]; P[i + 3 + k] = P[i + 6 + k]; P[i + 6 + k] = a; } if (U) for (let i = 0; i < U.length; i += 6) for (let k = 0; k < 2; k++) { const a = U[i + 2 + k]; U[i + 2 + k] = U[i + 4 + k]; U[i + 4 + k] = a; } };

// Curva que passa por todos os pontos (n trechos entre cada par).
export function curva(pontos, n = 6, fecha = false) { const c = new THREE.CatmullRomCurve3(pontos.map((p) => new THREE.Vector3(...p)), fecha, 'centripetal'); return c.getPoints((pontos.length - (fecha ? 0 : 1)) * n).slice(0, fecha ? -1 : undefined).map((p) => [p.x, p.y, p.z]); }

export class Monta {
  constructor() { this.baldes = new Map(); this.M = new THREE.Matrix4(); this.rgb = [1, 1, 1]; this.mat = 'plastico'; }
  em(x, y, z, f, { rx = 0, ry = 0, rz = 0, s = 1, sx = s, sy = s, sz = s } = {}) {
    const antes = this.M.clone(); this.M.multiply(_m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(sx, sy, sz))); f(this); this.M.copy(antes); return this;
  }
  tinta(cor, mat = this.mat) { _c.set(cor); this.rgb = [_c.r, _c.g, _c.b]; this.mat = mat; return this; }

  // Triângulos soltos na cor e no material de agora. fechada: acerta o lado de fora.
  // por(t): [cor, material] do triângulo t, para mais de uma cor na mesma forma.
  solta(P, { vinco = 40, fechada = true, U = null, por = null } = {}) {
    if (fechada && volume(P) < 0) inverte(P, U);
    const N = normais(P, vinco), espelho = this.M.determinant() < 0, balde = () => { let q = this.baldes.get(this.mat); if (!q) this.baldes.set(this.mat, q = { P: [], N: [], C: [], U: [] }); return q; }, minha = [this.rgb, this.mat]; let b = balde();
    const nm = new THREE.Matrix3().getNormalMatrix(this.M), ordem = espelho ? [0, 2, 1] : [0, 1, 2];
    for (let t = 0; t < P.length; t += 9) for (const k of ordem) {
      if (por && !k) { const o = por(t / 9); if (o) this.tinta(...o); else [this.rgb, this.mat] = minha; b = balde(); }
      const i = t + k * 3; _v.set(P[i], P[i + 1], P[i + 2]).applyMatrix4(this.M); b.P.push(_v.x, _v.y, _v.z); _v.set(N[i], N[i + 1], N[i + 2]).applyMatrix3(nm).normalize(); b.N.push(_v.x, _v.y, _v.z); b.C.push(...this.rgb); const u = (i / 3) * 2; b.U.push(U ? U[u] : 0, U ? U[u + 1] : 0);
    }
    [this.rgb, this.mat] = minha; return this;
  }

  // Caixa de w (x) × h (y) × d (z) com o centro no ponto. r: raio das quinas.
  caixa(w, h, d, x = 0, y = 0, z = 0, { r = 0, k = r ? 3 : 0, vinco = r ? 60 : 20, ...o } = {}) {
    const H = [w / 2, h / 2, d / 2], q = Math.min(r, ...H), n = 2 * k + 1, P = [];
    // Cada aresta em 2k+1 partes: as das pontas fazem o arco, a do meio é reta.
    const eixo = (i) => (k === 0 ? (i ? 1 : -1) : i <= k ? -(1 - i / k) || -0 : (i - k - 1) / k), lado = (i) => (i <= k ? -1 : 1);
    const no = (e, s, i, j) => {
      const D = [0, 0, 0], L = [0, 0, 0], a = (e + 1) % 3, b = (e + 2) % 3; D[e] = s; L[e] = s; D[a] = k ? Math.tan(eixo(i) * Math.PI / 4) : 0; D[b] = k ? Math.tan(eixo(j) * Math.PI / 4) : 0; L[a] = lado(i); L[b] = lado(j);
      const l = Math.hypot(...D); return [0, 1, 2].map((c) => (k ? L[c] * (H[c] - q) + (D[c] / l) * q : (c === e ? s : L[c]) * H[c]));
    };
    for (let e = 0; e < 3; e++) for (const s of [-1, 1]) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const A = no(e, s, i, j), B = no(e, s, i + 1, j), C = no(e, s, i + 1, j + 1), D = no(e, s, i, j + 1); s > 0 ? P.push(...A, ...B, ...C, ...A, ...C, ...D) : P.push(...A, ...C, ...B, ...A, ...D, ...C);
    }
    return x || y || z || o.rx || o.ry || o.rz ? this.em(x, y, z, () => this.solta(P, { vinco, fechada: false }), o) : this.solta(P, { vinco, fechada: false });
  }

  // Anéis ligados em sequência: cada um é uma lista de pontos [x, y, z] com o mesmo tamanho.
  loft(aneis, { vinco = 40, tampa = true, fecha = true, pinta = null } = {}) {
    const P = [], n = aneis[0].length, m = fecha ? n : n - 1;
    for (let i = 0; i + 1 < aneis.length; i++) for (let j = 0; j < m; j++) { const a = aneis[i], b = aneis[i + 1], k = (j + 1) % n; P.push(...a[j], ...b[j], ...b[k], ...a[j], ...b[k], ...a[k]); }
    if (tampa) for (const [A, s] of [[aneis[0], -1], [aneis[aneis.length - 1], 1]]) {
      const c = [0, 1, 2].map((k) => A.reduce((q, p) => q + p[k], 0) / n); for (let j = 0; j < n; j++) { const a = A[j], b = A[(j + 1) % n]; s > 0 ? P.push(...c, ...a, ...b) : P.push(...c, ...b, ...a); }
    }
    const lado = (aneis.length - 1) * m * 2; return this.solta(P, { vinco, fechada: tampa, por: pinta && ((t) => (t < lado ? pinta(Math.floor(t / 2 / m), Math.floor(t / 2) % m) : null)) });
  }
  // Cano ao longo de um caminho. r: raio, ou função(0..1).
  tubo(pontos, r = 0.015, { lados = 8, fecha = false, vinco = 60 } = {}) {
    const n = pontos.length, A = [], u = new THREE.Vector3(0, 1, 0), t = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), V = pontos.map((p) => new THREE.Vector3(...p));
    for (let i = 0; i < n; i++) {
      const ant = V[fecha ? (i - 1 + n) % n : Math.max(0, i - 1)], prox = V[fecha ? (i + 1) % n : Math.min(n - 1, i + 1)]; t.subVectors(prox, ant).normalize();
      if (!i) { if (Math.abs(t.y) > 0.9) u.set(1, 0, 0); } a.crossVectors(t, u).normalize(); b.crossVectors(a, t).normalize(); u.copy(b);
      const R = typeof r === 'function' ? r(i / (n - 1)) : r, anel = []; for (let k = 0; k < lados; k++) { const q = (k / lados) * 2 * Math.PI; anel.push([V[i].x + (a.x * Math.cos(q) + b.x * Math.sin(q)) * R, V[i].y + (a.y * Math.cos(q) + b.y * Math.sin(q)) * R, V[i].z + (a.z * Math.cos(q) + b.z * Math.sin(q)) * R]); } A.push(anel);
    }
    if (fecha) { const P = []; for (let i = 0; i < n; i++) for (let j = 0; j < lados; j++) { const p = A[i], q = A[(i + 1) % n], k = (j + 1) % lados; P.push(...p[j], ...q[j], ...q[k], ...p[j], ...q[k], ...p[k]); } return this.solta(P, { vinco }); }
    return this.loft(A, { vinco });
  }
  // Perfil [raio, altura] girado em volta do eixo y (ou z, a largura de uma roda).
  torno(perfil, { lados = 24, eixo = 'y', vinco = 35, fechada = true } = {}) {
    const P = [], pt = ([r, h], i) => { const a = (i / lados) * 2 * Math.PI, c = Math.cos(a) * r, s = Math.sin(a) * r; return eixo === 'y' ? [c, h, s] : [c, s, h]; };
    for (let i = 0; i < lados; i++) for (let j = 0; j + 1 < perfil.length; j++) { const a = pt(perfil[j], i), b = pt(perfil[j + 1], i), c = pt(perfil[j + 1], i + 1), d = pt(perfil[j], i + 1); if (perfil[j + 1][0] > 1e-6) P.push(...a, ...b, ...c); if (perfil[j][0] > 1e-6) P.push(...a, ...c, ...d); }
    return this.solta(P, { vinco, fechada });
  }
  // Contorno [x, y] com espessura em z, centrado no plano. Serve para contorno convexo ou estrelado.
  chapa(contorno, esp, { vinco = 30, z = 0 } = {}) { return this.loft([-1, 1].map((s) => contorno.map(([x, y]) => [x, y, z + (s * esp) / 2])), { vinco }); }
  // Retângulo com textura inteira (adesivo, placa): cantos no sentido de quem lê, do alto à esquerda.
  adesivo(a, b, c, d, [u0, v0, u1, v1] = [0, 0, 1, 1]) { return this.solta([...a, ...d, ...c, ...a, ...c, ...b], { fechada: false, vinco: 1, U: [u0, v1, u0, v0, u1, v0, u0, v1, u1, v0, u1, v1] }); }

  geometria(b) {
    // Junta cantos iguais: metade dos vértices para a placa transformar.
    const nos = new Map(), I = [], P = [], N = [], C = [], U = [], n = b.P.length / 3;
    for (let i = 0; i < n; i++) {
      const j = i * 3, k = `${Math.round(b.P[j] * 5e3)},${Math.round(b.P[j + 1] * 5e3)},${Math.round(b.P[j + 2] * 5e3)},${Math.round(b.N[j] * 60)},${Math.round(b.N[j + 1] * 60)},${Math.round(b.N[j + 2] * 60)},${b.C[j].toFixed(3)}${b.C[j + 1].toFixed(3)}${b.C[j + 2].toFixed(3)},${b.U[i * 2].toFixed(4)},${b.U[i * 2 + 1].toFixed(4)}`;
      let q = nos.get(k); if (q === undefined) { q = P.length / 3; nos.set(k, q); for (let c = 0; c < 3; c++) { P.push(b.P[j + c]); N.push(b.N[j + c]); C.push(b.C[j + c]); } U.push(b.U[i * 2], b.U[i * 2 + 1]); } I.push(q);
    }
    const g = new THREE.BufferGeometry(); g.setIndex(I); for (const [nome, l, t] of [['position', P, 3], ['normal', N, 3], ['color', C, 3], ['uv', U, 2]]) g.setAttribute(nome, new THREE.Float32BufferAttribute(l, t)); return g;
  }
  geometrias() { return new Map([...this.baldes].map(([k, b]) => [k, this.geometria(b)])); }
  malhas(mats, { sombra = true, recebe = true } = {}) { return veste(this.geometrias(), mats, { sombra, recebe }); }
}
// Group com uma malha por material. As geometrias podem ser usadas por vários grupos.
export function veste(geometrias, mats, { sombra = true, recebe = true } = {}) {
  const g = new THREE.Group(); for (const [k, geo] of geometrias) { const m = new THREE.Mesh(geo, mats[k]); if (!mats[k]) throw new Error(`material ${k}`); m.castShadow = sombra && k !== 'vidro' && k !== 'luz'; m.receiveShadow = recebe && k !== 'luz'; m.name = k; g.add(m); }
  return g;
}

// ---------- materiais ----------
const M = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
export const materiais = () => ({
  pintura: M({ roughness: 0.26, metalness: 0.04 }), plastico: M({ roughness: 0.55 }), fosco: M({ roughness: 0.92 }), borracha: M({ roughness: 0.86 }), metal: M({ roughness: 0.36, metalness: 0.88 }),
  vidro: M({ roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide }), luz: new THREE.MeshBasicMaterial({ vertexColors: true }),
});

// Textura desenhada em canvas. f(g, w, h).
export function pintada(w, h, f, { repete = false, cor = true } = {}) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; f(cv.getContext('2d'), w, h); const t = new THREE.CanvasTexture(cv); if (cor) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (repete) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
// Letra de cartaz: a mesma dos menus, estreita e pesada, cabendo em w.
export function letra(g, txt, x, y, w, h, cor, { alinha = 'center', peso = 900 } = {}) {
  g.save(); g.font = `${peso} ${h}px Archivo, "Arial Narrow", sans-serif`; g.fontStretch = 'extra-condensed'; g.textAlign = alinha; g.textBaseline = 'middle'; g.fillStyle = cor; const m = g.measureText(txt).width; if (m > w) { g.translate(x, y); g.scale(w / m, 1); g.fillText(txt, 0, h * 0.05); } else g.fillText(txt, x, y + h * 0.05); g.restore();
}

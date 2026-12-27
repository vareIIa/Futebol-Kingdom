// Ferramentas de malha da oficina: vizinhança, relevo, separação em regiões e redução.
//
// Uma malha é { P: Float32Array(n·3), I: Uint32Array(m·3) }, em metros, y para cima. As
// regiões (pele, camisa, metal...) são um número por triângulo: R = Uint8Array(m).

export function normais({ P, I }) {
  const N = new Float32Array(P.length);
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const k of [a, b, c]) { N[k] += x; N[k + 1] += y; N[k + 2] += z; }
  }
  for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
  return N;
}

// Vizinhos de cada ponto, em lista corrida: os de i são V[S[i]] a V[S[i + 1] - 1].
export function vizinhos({ P, I }) {
  const n = P.length / 3, conta = new Uint32Array(n + 1);
  for (let k = 0; k < I.length; k++) conta[I[k]] += 2;
  const S = new Uint32Array(n + 1); for (let i = 0, s = 0; i < n; i++) { S[i] = s; s += conta[i]; S[i + 1] = s; }
  const V = new Uint32Array(S[n]), pos = S.slice(0, n), poe = (a, b) => { for (let k = S[a]; k < pos[a]; k++) if (V[k] === b) return; V[pos[a]++] = b; };
  for (let t = 0; t < I.length; t += 3) { const a = I[t], b = I[t + 1], c = I[t + 2]; poe(a, b); poe(a, c); poe(b, a); poe(b, c); poe(c, a); poe(c, b); }
  const S2 = new Uint32Array(n + 1); let o = 0;
  for (let i = 0; i < n; i++) { const a = S[i], b = pos[i]; S2[i] = o; for (let k = a; k < b; k++) V[o++] = V[k]; }
  S2[n] = o;
  return { S: S2, V: V.slice(0, o) };
}

// Alisa um valor por ponto (passos de média com os vizinhos).
export function alisa(viz, A, dim, passos, k = 0.5) {
  let X = Float32Array.from(A), Y = new Float32Array(A.length); const { S, V } = viz, n = S.length - 1;
  for (let p = 0; p < passos; p++) {
    for (let i = 0; i < n; i++) {
      const a = S[i], b = S[i + 1], q = b - a || 1;
      for (let d = 0; d < dim; d++) { let s = 0; for (let j = a; j < b; j++) s += X[V[j] * dim + d]; Y[i * dim + d] = X[i * dim + d] + (s / q - X[i * dim + d]) * k; }
    }
    [X, Y] = [Y, X];
  }
  return X;
}

// Relevo: quanto cada ponto sobra (quina, +) ou falta (fresta, −) diante da superfície alisada, de -1 a 1.
export function relevo(M, N, viz, passos, escala) {
  const L = alisa(viz, M.P, 3, passos), r = new Float32Array(M.P.length / 3);
  for (let i = 0; i < r.length; i++) { const k = i * 3; r[i] = Math.max(-1, Math.min(1, ((M.P[k] - L[k]) * N[k] + (M.P[k + 1] - L[k + 1]) * N[k + 1] + (M.P[k + 2] - L[k + 2]) * N[k + 2]) / escala)); }
  return r;
}

// Triângulos vizinhos pela aresta: F[t·3 + k] é o do outro lado da aresta k → k+1 (-1 se não há).
export function faces({ I }) {
  const m = I.length / 3, F = new Int32Array(I.length).fill(-1), H = new Map();
  for (let t = 0; t < m; t++) for (let k = 0; k < 3; k++) {
    const a = I[t * 3 + k], b = I[t * 3 + ((k + 1) % 3)], chave = a < b ? a * 16777216 + b : b * 16777216 + a, o = H.get(chave);
    if (o === undefined) H.set(chave, t * 3 + k); else { F[t * 3 + k] = Math.floor(o / 3); F[o] = t; H.delete(chave); }
  }
  return F;
}

// Fila de prioridade de números (custo, item).
export class Pilha {
  constructor(cap = 1024) { this.c = new Float64Array(cap); this.v = new Int32Array(cap); this.n = 0; }
  poe(c, v) {
    if (this.n === this.c.length) { const C = new Float64Array(this.n * 2), V = new Int32Array(this.n * 2); C.set(this.c); V.set(this.v); this.c = C; this.v = V; }
    let i = this.n++; const { c: C, v: V } = this;
    while (i) { const p = (i - 1) >> 1; if (C[p] <= c) break; C[i] = C[p]; V[i] = V[p]; i = p; }
    C[i] = c; V[i] = v;
  }
  tira() {
    const { c: C, v: V } = this, v = V[0]; this.custo = C[0]; const n = --this.n;
    if (n) { const c = C[n], w = V[n]; let i = 0; for (;;) { let f = 2 * i + 1; if (f >= n) break; if (f + 1 < n && C[f + 1] < C[f]) f++; if (C[f] >= c) break; C[i] = C[f]; V[i] = V[f]; i = f; } C[i] = c; V[i] = w; }
    return v;
  }
}

// ---------- regiões ----------
// Entre dois triângulos vizinhos: [distância, quanto a aresta é fresta, quanto é quina].
function degraus(M) {
  const { P, I } = M, m = I.length / 3, C = new Float32Array(m * 3), Nf = new Float32Array(m * 3);
  for (let t = 0; t < m; t++) {
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3, u = [0, 1, 2].map((d) => P[b + d] - P[a + d]), v = [0, 1, 2].map((d) => P[c + d] - P[a + d]);
    const x = u[1] * v[2] - u[2] * v[1], y = u[2] * v[0] - u[0] * v[2], z = u[0] * v[1] - u[1] * v[0], l = Math.hypot(x, y, z) || 1;
    Nf[t * 3] = x / l; Nf[t * 3 + 1] = y / l; Nf[t * 3 + 2] = z / l; for (let d = 0; d < 3; d++) C[t * 3 + d] = (P[a + d] + P[b + d] + P[c + d]) / 3;
  }
  const passagem = (t, o) => {
    const dx = C[o * 3] - C[t * 3], dy = C[o * 3 + 1] - C[t * 3 + 1], dz = C[o * 3 + 2] - C[t * 3 + 2], d = Math.hypot(dx, dy, dz) || 1e-9;
    const f = Nf[t * 3] * dx + Nf[t * 3 + 1] * dy + Nf[t * 3 + 2] * dz, g = 1 - (Nf[t * 3] * Nf[o * 3] + Nf[t * 3 + 1] * Nf[o * 3 + 1] + Nf[t * 3 + 2] * Nf[o * 3 + 2]);
    return [d, f > 0 ? g : 0, f > 0 ? 0 : g];
  };
  return { passagem };
}

// Cada região nasce de alguns pontos marcados e cresce pela superfície; passar por um vinco
// (costura, gola, encaixe) custa caro, então duas regiões se encontram no vinco.
// sementes: [[triângulo, região], ...]; fundo = quanto pesa a fresta, quina = quanto pesa a quina.
export function regioes(M, sementes, { fundo = 60, quina = 6 } = {}) {
  const m = M.I.length / 3, F = faces(M), { passagem } = degraus(M);
  const D = new Float64Array(m).fill(Infinity), R = new Uint8Array(m).fill(255), pilha = new Pilha(m);
  for (const [t, r] of sementes) { D[t] = 0; R[t] = r; pilha.poe(0, t); }
  while (pilha.n) {
    const t = pilha.tira(), c = pilha.custo; if (c > D[t]) continue;
    for (let k = 0; k < 3; k++) { const o = F[t * 3 + k]; if (o < 0) continue; const [d, a, b] = passagem(t, o), n = c + d * (1 + fundo * a + quina * b); if (n < D[o]) { D[o] = n; R[o] = R[t]; pilha.poe(n, o); } }
  }
  return alisaBorda(M, R, 6, fundo, quina);
}

// Borda entre regiões: cada triângulo fica com a região que deixa a fronteira mais curta, menos onde há vinco.
export function alisaBorda(M, R, voltas = 6, fundo = 60, quina = 6) {
  const { P, I } = M, m = I.length / 3, F = faces(M), { passagem } = degraus(M);
  for (let v = 0; v < voltas; v++) for (let t = 0; t < m; t++) {
    let melhor = R[t], cm = Infinity; const viz = [];
    for (let k = 0; k < 3; k++) { const o = F[t * 3 + k]; if (o >= 0) { const a = I[t * 3 + k] * 3, b = I[t * 3 + ((k + 1) % 3)] * 3, [, f, q] = passagem(t, o); viz.push([R[o], Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]) / (1 + fundo * f + quina * q)]); } }
    for (const r of new Set([R[t], ...viz.map((q) => q[0])])) { let c = r === R[t] ? -1e-9 : 0; for (const [q, w] of viz) if (q !== r) c += w; if (c < cm) { cm = c; melhor = r; } }
    R[t] = melhor;
  }
  return R;
}

// Primeiro triângulo (entre os da lista) que a linha de A até B encontra, ou -1.
export function raio({ P, I }, A, B, lista) {
  const D = [B[0] - A[0], B[1] - A[1], B[2] - A[2]]; let melhor = 1.0001, qual = -1;
  for (const t of lista) {
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const px = D[1] * vz - D[2] * vy, py = D[2] * vx - D[0] * vz, pz = D[0] * vy - D[1] * vx, det = ux * px + uy * py + uz * pz; if (Math.abs(det) < 1e-14) continue;
    const tx = A[0] - P[a], ty = A[1] - P[a + 1], tz = A[2] - P[a + 2], u = (tx * px + ty * py + tz * pz) / det; if (u < 0 || u > 1) continue;
    const qx = ty * uz - tz * uy, qy = tz * ux - tx * uz, qz = tx * uy - ty * ux, v = (D[0] * qx + D[1] * qy + D[2] * qz) / det; if (v < 0 || u + v > 1) continue;
    const k = (vx * qx + vy * qy + vz * qz) / det; if (k > 0 && k < melhor) { melhor = k; qual = t; }
  }
  return qual;
}

// ---------- redução ----------
// Junta pontos vizinhos, sempre onde menos muda a forma (erro quadrático), até sobrar o número
// pedido de triângulos. A fronteira entre regiões é tratada como quina e não anda. peso (por
// triângulo) segura o detalhe onde importa: rosto, mão. A (dimA por ponto) vai junto.
export function reduz(M, alvo, { R = null, peso = null, A = null, dimA = 0, borda = 30, regula = 0 } = {}) {
  const n = M.P.length / 3, m = M.I.length / 3, P = Float64Array.from(M.P), T = Int32Array.from(M.I), At = A ? Float32Array.from(A) : null;
  const vivo = new Uint8Array(m).fill(1), Q = new Float64Array(n * 10), prox = new Int32Array(m * 3).fill(-1), ini = new Int32Array(n).fill(-1), fim = new Int32Array(n).fill(-1), selo = new Uint32Array(n), morto = new Uint8Array(n);
  for (let c = 0; c < m * 3; c++) { const v = T[c]; if (ini[v] < 0) ini[v] = c; else prox[fim[v]] = c; fim[v] = c; }
  const plano = (v, a, b, c, d, w) => { const o = v * 10; Q[o] += w * a * a; Q[o + 1] += w * a * b; Q[o + 2] += w * a * c; Q[o + 3] += w * a * d; Q[o + 4] += w * b * b; Q[o + 5] += w * b * c; Q[o + 6] += w * b * d; Q[o + 7] += w * c * c; Q[o + 8] += w * c * d; Q[o + 9] += w * d * d; };
  const nf = (a, b, c, o) => {
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    o[0] = uy * vz - uz * vy; o[1] = uz * vx - ux * vz; o[2] = ux * vy - uy * vx; const l = Math.hypot(o[0], o[1], o[2]); o[3] = l; if (l > 0) { o[0] /= l; o[1] /= l; o[2] /= l; }
  };
  const F = faces(M), o = [0, 0, 0, 0];
  for (let t = 0; t < m; t++) {
    const a = T[t * 3], b = T[t * 3 + 1], c = T[t * 3 + 2]; nf(a * 3, b * 3, c * 3, o); if (!o[3]) continue;
    const w = (o[3] / 2) * (peso ? peso[t] : 1), d = -(o[0] * P[a * 3] + o[1] * P[a * 3 + 1] + o[2] * P[a * 3 + 2]);
    plano(a, o[0], o[1], o[2], d, w); plano(b, o[0], o[1], o[2], d, w); plano(c, o[0], o[1], o[2], d, w);
    for (let k = 0; k < 3; k++) {
      const q = F[t * 3 + k]; if (q >= 0 && (!R || R[q] === R[t])) continue;
      const i = T[t * 3 + k], j = T[t * 3 + ((k + 1) % 3)], ex = P[j * 3] - P[i * 3], ey = P[j * 3 + 1] - P[i * 3 + 1], ez = P[j * 3 + 2] - P[i * 3 + 2];
      const x = ey * o[2] - ez * o[1], y = ez * o[0] - ex * o[2], z = ex * o[1] - ey * o[0], l = Math.hypot(x, y, z) || 1, e = -(x * P[i * 3] + y * P[i * 3 + 1] + z * P[i * 3 + 2]) / l, wb = borda * (ex * ex + ey * ey + ez * ez) * (peso ? peso[t] : 1);
      plano(i, x / l, y / l, z / l, e, wb); plano(j, x / l, y / l, z / l, e, wb);
    }
  }
  const S = new Float64Array(10), alvoP = [0, 0, 0, 0];
  const erro = (x, y, z) => S[0] * x * x + 2 * S[1] * x * y + 2 * S[2] * x * z + 2 * S[3] * x + S[4] * y * y + 2 * S[5] * y * z + 2 * S[6] * y + S[7] * z * z + 2 * S[8] * z + S[9];
  // Melhor lugar para o ponto que sobra; alvoP[3] = custo.
  const lugar = (a, b) => {
    for (let k = 0; k < 10; k++) S[k] = Q[a * 10 + k] + Q[b * 10 + k];
    const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2], bx = P[b * 3], by = P[b * 3 + 1], bz = P[b * 3 + 2], L2 = (ax - bx) ** 2 + (ay - by) ** 2 + (az - bz) ** 2;
    const c00 = S[4] * S[7] - S[5] * S[5], c01 = S[2] * S[5] - S[1] * S[7], c02 = S[1] * S[5] - S[2] * S[4], det = S[0] * c00 + S[1] * c01 + S[2] * c02, tr = S[0] + S[4] + S[7];
    let x, y, z, e = Infinity;
    if (det > 1e-7 * tr * tr * tr) {
      const c11 = S[0] * S[7] - S[2] * S[2], c12 = S[1] * S[2] - S[0] * S[5], c22 = S[0] * S[4] - S[1] * S[1];
      x = -(c00 * S[3] + c01 * S[6] + c02 * S[8]) / det; y = -(c01 * S[3] + c11 * S[6] + c12 * S[8]) / det; z = -(c02 * S[3] + c12 * S[6] + c22 * S[8]) / det;
      const mx = (ax + bx) / 2, my = (ay + by) / 2, mz = (az + bz) / 2; if ((x - mx) ** 2 + (y - my) ** 2 + (z - mz) ** 2 < L2 * 1.5) e = Math.max(0, erro(x, y, z));
    }
    if (e === Infinity) for (const t of [0.5, 0, 1]) { const X = ax + (bx - ax) * t, Y = ay + (by - ay) * t, Z = az + (bz - az) * t, E = Math.max(0, erro(X, Y, Z)); if (E < e) { e = E; x = X; y = Y; z = Z; } }
    alvoP[0] = x; alvoP[1] = y; alvoP[2] = z; alvoP[3] = e + regula * L2 * L2;
  };
  // Arestas na fila: [a, b, selo de a, selo de b].
  let cap = m * 4, nA = 0, E = new Int32Array(cap * 4); const pilha = new Pilha(cap);
  const poe = (a, b) => { if (nA === cap) { cap *= 2; const X = new Int32Array(cap * 4); X.set(E); E = X; } lugar(a, b); E[nA * 4] = a; E[nA * 4 + 1] = b; E[nA * 4 + 2] = selo[a]; E[nA * 4 + 3] = selo[b]; pilha.poe(alvoP[3], nA++); };
  for (let t = 0; t < m; t++) for (let k = 0; k < 3; k++) { const a = T[t * 3 + k], b = T[t * 3 + ((k + 1) % 3)]; if (a < b || F[t * 3 + k] < 0) poe(a, b); }
  const marca = new Uint32Array(n); let vez = 0, sobra = m;
  const no = [0, 0, 0, 0], nv = [0, 0, 0, 0];
  const vira = (v, u, x, y, z) => { // algum triângulo de v (sem u) viraria do avesso ou uma lasca?
    for (let c = ini[v]; c >= 0; c = prox[c]) {
      const t = (c / 3) | 0; if (!vivo[t]) continue; const a = T[t * 3], b = T[t * 3 + 1], d = T[t * 3 + 2]; if (a === u || b === u || d === u) continue;
      nf(a * 3, b * 3, d * 3, no); const sx = P[v * 3], sy = P[v * 3 + 1], sz = P[v * 3 + 2]; P[v * 3] = x; P[v * 3 + 1] = y; P[v * 3 + 2] = z;
      nf(a * 3, b * 3, d * 3, nv);
      const l1 = Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]), l2 = Math.hypot(P[b * 3] - P[d * 3], P[b * 3 + 1] - P[d * 3 + 1], P[b * 3 + 2] - P[d * 3 + 2]), l3 = Math.hypot(P[d * 3] - P[a * 3], P[d * 3 + 1] - P[a * 3 + 1], P[d * 3 + 2] - P[a * 3 + 2]);
      P[v * 3] = sx; P[v * 3 + 1] = sy; P[v * 3 + 2] = sz;
      if (no[0] * nv[0] + no[1] * nv[1] + no[2] * nv[2] < 0.25 || nv[3] < 0.02 * Math.max(l1, l2, l3) ** 2) return true;
    }
    return false;
  };
  const comuns = (a, b) => { // vizinhos em comum: na superfície fechada têm de ser só dois
    vez++; let q = 0;
    for (let c = ini[a]; c >= 0; c = prox[c]) { const t = (c / 3) | 0; if (vivo[t]) for (let k = 0; k < 3; k++) marca[T[t * 3 + k]] = vez; }
    const visto = new Set();
    for (let c = ini[b]; c >= 0; c = prox[c]) { const t = (c / 3) | 0; if (vivo[t]) for (let k = 0; k < 3; k++) { const v = T[t * 3 + k]; if (v !== a && v !== b && marca[v] === vez && !visto.has(v)) { visto.add(v); q++; } } }
    return q;
  };
  while (sobra > alvo && pilha.n) {
    const e = pilha.tira(), a = E[e * 4], b = E[e * 4 + 1]; if (morto[a] || morto[b] || E[e * 4 + 2] !== selo[a] || E[e * 4 + 3] !== selo[b]) continue;
    lugar(a, b); const [x, y, z] = alvoP;
    if (comuns(a, b) > 2 || vira(a, b, x, y, z) || vira(b, a, x, y, z)) continue;
    if (At) { const L2 = (P[a * 3] - P[b * 3]) ** 2 + (P[a * 3 + 1] - P[b * 3 + 1]) ** 2 + (P[a * 3 + 2] - P[b * 3 + 2]) ** 2 || 1, s = Math.max(0, Math.min(1, ((x - P[a * 3]) * (P[b * 3] - P[a * 3]) + (y - P[a * 3 + 1]) * (P[b * 3 + 1] - P[a * 3 + 1]) + (z - P[a * 3 + 2]) * (P[b * 3 + 2] - P[a * 3 + 2])) / L2)); for (let k = 0; k < dimA; k++) At[a * dimA + k] += (At[b * dimA + k] - At[a * dimA + k]) * s; }
    P[a * 3] = x; P[a * 3 + 1] = y; P[a * 3 + 2] = z; for (let k = 0; k < 10; k++) Q[a * 10 + k] += Q[b * 10 + k];
    for (let c = ini[b]; c >= 0; c = prox[c]) { const t = (c / 3) | 0; if (!vivo[t]) continue; if (T[t * 3] === a || T[t * 3 + 1] === a || T[t * 3 + 2] === a) { vivo[t] = 0; sobra--; } else T[c] = a; }
    prox[fim[a]] = ini[b]; fim[a] = fim[b]; morto[b] = 1; selo[a]++;
    // Tira da corrente o que morreu e refaz as arestas do ponto que ficou.
    let ant = -1; vez++; const viz = [];
    for (let c = ini[a]; c >= 0; c = prox[c]) { const t = (c / 3) | 0; if (!vivo[t] || T[c] !== a) { if (ant >= 0) prox[ant] = prox[c]; else ini[a] = prox[c]; if (prox[c] < 0) fim[a] = ant; continue; } ant = c; for (let k = 0; k < 3; k++) { const v = T[t * 3 + k]; if (v !== a && marca[v] !== vez) { marca[v] = vez; viz.push(v); } } }
    for (const v of viz) poe(a, v);
  }
  const novo = new Int32Array(n).fill(-1), Po = [], Io = [], Ro = [], Ao = []; let q = 0;
  for (let t = 0; t < m; t++) if (vivo[t]) { for (let k = 0; k < 3; k++) { const v = T[t * 3 + k]; if (novo[v] < 0) { novo[v] = q++; Po.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); if (At) for (let d = 0; d < dimA; d++) Ao.push(At[v * dimA + d]); } Io.push(novo[v]); } if (R) Ro.push(R[t]); }
  return { P: new Float32Array(Po), I: new Uint32Array(Io), R: R ? new Uint8Array(Ro) : null, A: At ? new Float32Array(Ao) : null };
}

// ---------- raio ----------
// Primeiro triângulo na reta: olho em (u, v) por um lado (f frente, t trás, e esquerda, d direita, c cima, b baixo).
// Coordenadas do desenho em escala: u para a direita de quem olha, v para cima, em metros.
export const LADOS = { f: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], t: [[-1, 0, 0], [0, 1, 0], [0, 0, -1]], d: [[0, 0, -1], [0, 1, 0], [1, 0, 0]], e: [[0, 0, 1], [0, 1, 0], [-1, 0, 0]], c: [[1, 0, 0], [0, 0, -1], [0, 1, 0]], b: [[1, 0, 0], [0, 0, 1], [0, -1, 0]] };
export function acerta({ P, I }, lado, u, v, fundo = Infinity) { // fundo: só o que fica até essa profundidade (m) na direção de quem olha
  const [U, V, W] = LADOS[lado], pr = (i, E) => P[i * 3] * E[0] + P[i * 3 + 1] * E[1] + P[i * 3 + 2] * E[2]; let melhor = -1, w = -Infinity;
  for (let t = 0; t < I.length / 3; t++) {
    const a = I[t * 3], b = I[t * 3 + 1], c = I[t * 3 + 2], ax = pr(a, U) - u, ay = pr(a, V) - v, bx = pr(b, U) - u, by = pr(b, V) - v, cx = pr(c, U) - u, cy = pr(c, V) - v;
    const s = ax * by - ay * bx, r = bx * cy - by * cx, q = cx * ay - cy * ax; if (!((s >= 0 && r >= 0 && q >= 0) || (s <= 0 && r <= 0 && q <= 0))) continue;
    const S = s + r + q; if (!S) continue; const z = (r * pr(a, W) + q * pr(b, W) + s * pr(c, W)) / S; if (z > w && z <= fundo) { w = z; melhor = t; }
  }
  return melhor;
}

// ---------- fechamento ----------
// Pontos finais: um por grupo de triângulos que dividem o sombreado. Quina mais viva que o
// limite (cosseno) e troca de região separam os pontos. A normal pesa pelo ângulo do canto.
export function fecha(M, { R = null, A = null, dimA = 0, limite = 0.5 } = {}) {
  const { P, I } = M, m = I.length / 3, n = P.length / 3, Nf = new Float32Array(m * 3), F = faces(M);
  for (let t = 0; t < m; t++) {
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1; Nf[t * 3] = x / l; Nf[t * 3 + 1] = y / l; Nf[t * 3 + 2] = z / l;
  }
  // Une cantos do mesmo ponto quando os triângulos se tocam por uma aresta macia.
  const pai = new Int32Array(I.length); for (let i = 0; i < pai.length; i++) pai[i] = i;
  const raiz = (i) => { while (pai[i] !== i) { pai[i] = pai[pai[i]]; i = pai[i]; } return i; };
  const canto = (t, v) => (I[t * 3] === v ? t * 3 : I[t * 3 + 1] === v ? t * 3 + 1 : t * 3 + 2);
  for (let t = 0; t < m; t++) for (let k = 0; k < 3; k++) {
    const o = F[t * 3 + k]; if (o < t) continue; if (R && R[o] !== R[t]) continue;
    if (Nf[t * 3] * Nf[o * 3] + Nf[t * 3 + 1] * Nf[o * 3 + 1] + Nf[t * 3 + 2] * Nf[o * 3 + 2] < limite) continue;
    for (const v of [I[t * 3 + k], I[t * 3 + ((k + 1) % 3)]]) { const a = raiz(canto(t, v)), b = raiz(canto(o, v)); if (a !== b) pai[b] = a; }
  }
  const novo = new Int32Array(I.length).fill(-1), Po = [], No = [], Ro = [], Ao = [], De = [], Io = new Uint32Array(I.length); let q = 0;
  for (let c = 0; c < I.length; c++) {
    const g = raiz(c), t = (c / 3) | 0, v = I[c]; if (novo[g] < 0) { novo[g] = q++; Po.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); No.push(0, 0, 0); Ro.push(R ? R[t] : 0); De.push(v); if (A) for (let d = 0; d < dimA; d++) Ao.push(A[v * dimA + d]); }
    const i = novo[g], a = I[t * 3 + (((c % 3) + 1) % 3)] * 3, b = I[t * 3 + (((c % 3) + 2) % 3)] * 3, o = v * 3; Io[c] = i;
    const ux = P[a] - P[o], uy = P[a + 1] - P[o + 1], uz = P[a + 2] - P[o + 2], wx = P[b] - P[o], wy = P[b + 1] - P[o + 1], wz = P[b + 2] - P[o + 2];
    const ang = Math.acos(Math.max(-1, Math.min(1, (ux * wx + uy * wy + uz * wz) / ((Math.hypot(ux, uy, uz) * Math.hypot(wx, wy, wz)) || 1))));
    for (let d = 0; d < 3; d++) No[i * 3 + d] += Nf[t * 3 + d] * ang;
  }
  for (let i = 0; i < No.length; i += 3) { const l = Math.hypot(No[i], No[i + 1], No[i + 2]) || 1; No[i] /= l; No[i + 1] /= l; No[i + 2] /= l; }
  return { P: new Float32Array(Po), N: new Float32Array(No), R: new Uint8Array(Ro), A: new Float32Array(Ao), de: new Uint32Array(De), I: Io };
}

// ---------- corte ----------
// Corta a malha na linha conta(x, y, z) = 0: cada triângulo atravessado vira três, e a borda entre
// dois materiais (solado e cabedal) sai lisa em vez de seguir o recorte dos triângulos.
export function corta({ P, I }, conta) {
  const n = P.length / 3, v = new Float32Array(n), Po = Array.from(P), Io = [], meio = new Map();
  for (let i = 0; i < n; i++) v[i] = conta(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]) || 1e-9;
  const mid = (a, b) => { const k = a < b ? a * n + b : b * n + a; let q = meio.get(k); if (q === undefined) { const t = v[a] / (v[a] - v[b]); q = Po.length / 3; for (let d = 0; d < 3; d++) Po.push(P[a * 3 + d] + (P[b * 3 + d] - P[a * 3 + d]) * t); meio.set(k, q); } return q; };
  for (let t = 0; t < I.length; t += 3) {
    const s = [v[I[t]] > 0, v[I[t + 1]] > 0, v[I[t + 2]] > 0], q = s[0] + s[1] + s[2]; if (q === 0 || q === 3) { Io.push(I[t], I[t + 1], I[t + 2]); continue; }
    const k = q === 1 ? s.indexOf(true) : s.indexOf(false), a = I[t + k], b = I[t + ((k + 1) % 3)], c = I[t + ((k + 2) % 3)], ab = mid(a, b), ac = mid(a, c);
    Io.push(a, ab, ac, ab, b, c, ab, c, ac);
  }
  return { P: new Float32Array(Po), I: new Uint32Array(Io) };
}

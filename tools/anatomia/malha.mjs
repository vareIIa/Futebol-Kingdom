// Ferramentas de malha usadas pelos gravadores (rosto.mjs): vetores, raio, ponto mais perto, deformação suave.
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], som = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], tam = (a) => Math.hypot(a[0], a[1], a[2]), un = (a) => { const l = tam(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, lerp = (a, b, t) => a + (b - a) * t;
// Raio o + t·d contra os triângulos T ([a, b, c] de pontos): menor t > min, ou null.
export function raioTri(T, o, d, min = 0, longe = false) {
  let m = null;
  for (let i = 0; i < T.length; i++) {
    const [a, b, c] = T[i], e1 = sub(b, a), e2 = sub(c, a), h = cruz(d, e2), q = dot(e1, h); if (Math.abs(q) < 1e-14) continue;
    const f = 1 / q, s = sub(o, a), u = f * dot(s, h); if (u < -1e-9 || u > 1 + 1e-9) continue;
    const r = cruz(s, e1), v = f * dot(d, r); if (v < -1e-9 || u + v > 1 + 1e-9) continue;
    const t = f * dot(e2, r); if (t > min && (m === null || (longe ? t > m.t : t < m.t))) m = { t, i, u, v, p: som(o, d, t) };
  }
  return m;
}
// Ponto do triângulo mais perto de p: { p, w: [pesos] , d2 }.
export function pertoTri(p, a, b, c) {
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap), sai = (w) => { const q = [0, 1, 2].map((k) => a[k] * w[0] + b[k] * w[1] + c[k] * w[2]), v = sub(p, q); return { p: q, w, d2: dot(v, v) }; };
  if (d1 <= 0 && d2 <= 0) return sai([1, 0, 0]);
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp); if (d3 >= 0 && d4 <= d3) return sai([0, 1, 0]);
  const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return sai([1 - v, v, 0]); }
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp); if (d6 >= 0 && d5 <= d6) return sai([0, 0, 1]);
  const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return sai([1 - w, 0, w]); }
  const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + (d5 - d6)); return sai([0, 1 - w, w]); }
  const k = 1 / (va + vb + vc); return sai([1 - vb * k - vc * k, vb * k, vc * k]);
}
// Procura o ponto mais perto numa malha (P: lista de pontos, T: triplas de índices), com uma grade de células.
export function buscador(P, T, cel = 0.008) {
  const M = new Map(), ch = (x, y, z) => x + ',' + y + ',' + z, c = (v) => Math.floor(v / cel);
  T.forEach((t, i) => { const q = t.map((k) => P[k]), a = [0, 1, 2].map((k) => c(Math.min(q[0][k], q[1][k], q[2][k]))), b = [0, 1, 2].map((k) => c(Math.max(q[0][k], q[1][k], q[2][k]))); for (let x = a[0]; x <= b[0]; x++) for (let y = a[1]; y <= b[1]; y++) for (let z = a[2]; z <= b[2]; z++) { const k = ch(x, y, z); (M.get(k) || M.set(k, []).get(k)).push(i); } });
  return (p) => {
    const o = p.map(c); let m = null; const visto = new Set();
    for (let r = 0; r < 14; r++) {
      if (m && Math.sqrt(m.d2) < (r - 1) * cel) break;
      for (let x = -r; x <= r; x++) for (let y = -r; y <= r; y++) for (let z = -r; z <= r; z++) { if (Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) !== r) continue; for (const i of M.get(ch(o[0] + x, o[1] + y, o[2] + z)) || []) { if (visto.has(i)) continue; visto.add(i); const t = T[i], q = pertoTri(p, P[t[0]], P[t[1]], P[t[2]]); if (!m || q.d2 < m.d2) m = { ...q, i }; } }
    }
    return m;
  };
}
// Deformação suave que leva cada ponto-guia A[i] a B[i] (núcleo r, com parte afim). rigor: quanto pode errar (0 = exato).
export function molda(A, B, rigor = 0) {
  const n = A.length, m = n + 4, K = Array.from({ length: m }, () => new Float64Array(m + 3));
  for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) K[i][j] = tam(sub(A[i], A[j])); K[i][i] = -(Array.isArray(rigor) ? rigor[i] : rigor); K[i][n] = K[n][i] = 1; for (let c = 0; c < 3; c++) { K[i][n + 1 + c] = K[n + 1 + c][i] = A[i][c]; K[i][m + c] = B[i][c] - A[i][c]; } }
  for (let i = 0; i < m; i++) { let p = i; for (let j = i + 1; j < m; j++) if (Math.abs(K[j][i]) > Math.abs(K[p][i])) p = j; [K[i], K[p]] = [K[p], K[i]]; const d = K[i][i]; for (let j = i; j < m + 3; j++) K[i][j] /= d; for (let q = 0; q < m; q++) if (q !== i && K[q][i]) { const f = K[q][i]; for (let j = i; j < m + 3; j++) K[q][j] -= f * K[i][j]; } }
  return (p) => { const o = p.slice(); for (let i = 0; i < n; i++) { const r = tam(sub(p, A[i])); for (let c = 0; c < 3; c++) o[c] += K[i][m + c] * r; } for (let c = 0; c < 3; c++) o[c] += K[n][m + c] + K[n + 1][m + c] * p[0] + K[n + 2][m + c] * p[1] + K[n + 3][m + c] * p[2]; return o; };
}

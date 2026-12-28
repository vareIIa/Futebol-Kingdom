// Grava src/render/anim/body/anatomia/dados.js a partir da base do MakeHuman (CC0).
//   node tools/anatomia/grava.mjs   (a base fica em modelos/corpo-base ou em $MH)
import fs from 'node:fs'; import { corpo, PORTES } from './base.mjs'; import { membros, corte, raio, smooth, PULSO } from './pose.mjs';
const lerp = (a, b, t) => a + (b - a) * t, PI = Math.PI, NA = 32;
const prof = (T, d, c = 1) => { if (d <= T[0][0]) return T[0][c]; for (let i = 1; i < T.length; i++) if (d <= T[i][0]) return lerp(T[i - 1][c], T[i][c], smooth(T[i - 1][0], T[i][0], d)); return T[T.length - 1][c]; };
// Por onde passa o meio do membro no jogo (x para a frente, z para fora): a forma vem da base, o eixo é o do esqueleto.
const EIXO_B = [[0.02, -0.003, 0], [0.10, -0.004, 0], [0.16, 0.001, 0], [0.22, 0.004, 0], [0.28, 0.001, 0], [0.34, 0.003, 0.001], [0.42, 0, 0], [0.56, 0, 0]];
const EIXO_P = [[0.10, 0.004, -0.004], [0.22, 0.009, -0.004], [0.36, 0.007, -0.003], [0.44, 0.002, 0], [0.53, -0.011, 0.002], [0.60, -0.013, 0.003], [0.68, -0.010, 0.002], [0.76, -0.005, 0], [0.80, -0.002, 0]];
const PULSO_Y = 0.545, MAO = 0.92, CORTE = 0.552;
const T_B = { d0: 0.10, d1: 0.5725, n: 38 }, T_P = { d0: 0.18, d1: 0.805, n: 51 };
const meio = (S) => { let a = 9, b = -9, c = 9, e = -9; for (const s of S) for (const [x, z] of s) { a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, z); e = Math.max(e, z); } return [(a + b) / 2, (c + e) / 2]; };
// Centro de cada altura da base, suavizado (o membro não ondula).
function centros(I, T) { const c = []; for (let i = 0; i < T.n; i++) c.push(meio(corte(I, 1, lerp(T.d0, T.d1, i / (T.n - 1))))); for (let k = 0; k < 2; k++) for (let j = 0; j < 2; j++) { const v = c.map((x) => x[j]); for (let i = 1; i < T.n - 1; i++) c[i][j] = (v[i - 1] + 2 * v[i] + v[i + 1]) / 4; } return (d) => { const t = Math.max(0, Math.min(T.n - 1.001, (d - T.d0) / (T.d1 - T.d0) * (T.n - 1))), i = Math.floor(t); return [lerp(c[i][0], c[i + 1][0], t - i), lerp(c[i][1], c[i + 1][1], t - i)]; }; }
const move = (I, f) => { const m = new Map(); return I.map((t) => [0, 1, 2].map((k) => { const i = t[3][k]; if (!m.has(i)) m.set(i, f(t[k], i)); return m.get(i); }).concat([t[3]])); };
// Junta os dedos (a base está de mão aberta) e dobra um pouco, como a mão de quem descansa.
const ABRE = { index: 0.05, middle: 0.0, ring: -0.05, pinky: -0.13 }, DOBRA1 = 0.10, DOBRA2 = 0.22;
function dedos(I, M, C) {
  const J = {}; for (const [f, k] of [['index', 2], ['middle', 3], ['ring', 4], ['pinky', 5]]) J[f] = [1, 2, 3].map((q) => M.junta(C.J[`r-finger-${k}-${q}`]));
  return move(I, (p, i) => {
    let o = [0, 0, 0], soma = 0;
    for (const f in J) {
      const [a, b] = J[f], w1 = M.md[f][0][i], w2 = M.md[f][1][i] + M.md[f][2][i]; if (w1 + w2 < 1e-4) continue;
      const ang = 0.85 * (ABRE[f] - Math.atan2(b[0] - a[0], b[1] - a[1])), g = (q, c, d) => { const x = q[0] - c[0], y = q[1] - c[1], z = q[2] - c[2], y2 = y * Math.cos(d) + z * Math.sin(d), z2 = -y * Math.sin(d) + z * Math.cos(d); return [c[0] + x, c[1] + y2, c[2] + z2]; };
      const abre = (q) => { const x = q[0] - a[0], y = q[1] - a[1], c = Math.cos(ang), s = Math.sin(ang); return [a[0] + x * c + y * s, a[1] - x * s + y * c, q[2]]; };
      const q1 = g(abre(p), a, DOBRA1), b1 = g(abre(b), a, DOBRA1), q2 = g(q1, b1, DOBRA2);
      for (let c = 0; c < 3; c++) o[c] += q1[c] * w1 + q2[c] * w2; soma += w1 + w2;
    }
    return soma > 0 ? p.map((v, c) => o[c] + v * Math.max(0, 1 - soma)) : p;
  });
}
const saida = { braco: [], perna: [] }; let mao = null, mitene = null;
for (const b of ['-1', '0', '1']) {
  const C = corpo(PORTES[b]), M = membros(C);
  let B = dedos(M.braco, M, C); const cb = centros(B, T_B);
  // Leva o meio para o eixo do jogo e, do pulso em diante, a mão para o tamanho dela.
  B = move(B, (p) => { const c = cb(p[1]), k = lerp(1, MAO, smooth(0.545, 0.60, p[1])); return [(p[0] - c[0]) * k + prof(EIXO_B, p[1], 1), p[1] > PULSO_Y ? PULSO_Y + (p[1] - PULSO_Y) * MAO : p[1], (p[2] - c[1]) * k + prof(EIXO_B, p[1], 2)]; });
  const tab = (I, T, E) => { const o = []; for (let i = 0; i < T.n; i++) { const d = lerp(T.d0, T.d1, i / (T.n - 1)), S = corte(I, 1, d), cx = prof(E, d, 1), cz = prof(E, d, 2); for (let k = 0; k < NA; k++) { const r = raio(S, cx, cz, 2 * PI * k / NA); if (!(r > 0.004 && r < 0.2)) console.log('raio estranho', b, d, k, r); o.push(r); } } return o; };
  saida.braco.push(tab(B, T_B, EIXO_B));
  const cp = centros(M.perna, T_P), P = move(M.perna, (p) => { const c = cp(p[1]); return [p[0] - c[0] + prof(EIXO_P, p[1], 1), p[1], p[2] - c[1] + prof(EIXO_P, p[1], 2)]; });
  saida.perna.push(tab(P, T_P, EIXO_P));
  if (b !== '0') continue;
  // ---------- mão ----------
  const V = new Map(), n = new Map(), soma = (i, v) => { const a = n.get(i) || [0, 0, 0]; for (let c = 0; c < 3; c++) a[c] += v[c]; n.set(i, a); };
  for (const [p, q, r, t] of B) { const u = [0, 1, 2].map((c) => q[c] - p[c]), v = [0, 1, 2].map((c) => r[c] - p[c]), k = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; t.forEach((i, j) => { soma(i, k); V.set(i, [p, q, r][j]); }); }
  const un = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); }, peso = (i) => { let f1 = 0, f2 = 0; for (const f of ['index', 'middle', 'ring', 'pinky']) { f1 += M.md[f][0][i]; f2 += M.md[f][1][i] + M.md[f][2][i]; } const t = Math.max(1, f1 + f2); return [f1 / t, f2 / t]; };
  const vs = [], id = new Map(), idx = [], poe = (k, p, nn, w) => { if (!id.has(k)) { id.set(k, vs.length); vs.push({ p, n: un(nn), w }); } return id.get(k); };
  for (const [,,, t] of B) {
    const l = []; for (let k = 0; k < 3; k++) {
      const i = t[k], j = t[(k + 1) % 3], p = V.get(i), q = V.get(j), a = p[1] - CORTE, c = q[1] - CORTE;
      if (a >= 0) l.push(poe(i, p, n.get(i), peso(i)));
      if ((a < 0) !== (c < 0)) { const m = a / (a - c), e = i < j ? `${i}_${j}` : `${j}_${i}`; l.push(poe(e, p.map((v, x) => lerp(v, q[x], m)), n.get(i).map((v, x) => lerp(v, n.get(j)[x], m)), [0, 0])); }
    }
    for (let k = 1; k + 1 < l.length; k++) idx.push(l[0], l[k], l[k + 1]);
  }
  // (para fora: a normal aponta para longe do meio da mão)
  let vol = 0; for (let i = 0; i < idx.length; i += 3) { const [a, c, e] = [0, 1, 2].map((k) => vs[idx[i + k]].p); vol += a[0] * (c[1] * e[2] - c[2] * e[1]) - a[1] * (c[0] * e[2] - c[2] * e[0]) + a[2] * (c[0] * e[1] - c[1] * e[0]); }
  // Sombra dos cantos (entre os dedos, dobra do polegar): raios curtos a partir de cada ponto.
  const tris = []; for (let i = 0; i < idx.length; i += 3) tris.push([0, 1, 2].map((k) => vs[idx[i + k]].p)); const sg = vol < 0 ? -1 : 1, dirs = Array.from({ length: 48 }, (_, i) => { const y = 1 - 2 * (i + 0.5) / 48, r = Math.sqrt(1 - y * y), a = i * 2.399963; return [Math.cos(a) * r, y, Math.sin(a) * r]; });
  for (const v of vs) {
    let bate = 0, tot = 0; const N = v.n.map((x) => x * sg), o = v.p.map((x, c) => x + N[c] * 0.0008), perto = tris.filter((t) => Math.hypot(t[0][0] - o[0], t[0][1] - o[1], t[0][2] - o[2]) < 0.05);
    for (const d of dirs) { const c = d[0] * N[0] + d[1] * N[1] + d[2] * N[2]; if (c <= 0.05) continue; tot += c; for (const [a, b1, c1] of perto) { const e1 = b1.map((x, k) => x - a[k]), e2 = c1.map((x, k) => x - a[k]), h = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]], A = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2]; if (Math.abs(A) < 1e-12) continue; const s = o.map((x, k) => x - a[k]), u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / A; if (u < 0 || u > 1) continue; const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]], w = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / A; if (w < 0 || u + w > 1) continue; const z = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / A; if (z > 1e-5 && z < 0.045) { bate += c * (1 - z / 0.045); break; } } }
    v.ao = 1 - 0.75 * bate / tot;
  }
  mao = { vs, idx: sg < 0 ? idx.flatMap((_, i) => (i % 3 ? [] : [idx[i], idx[i + 2], idx[i + 1]])) : idx, sg };
  // A mão de longe: palma e dedos numa luva só (o polegar é outra peça).
  const semP = B.filter((t) => t[3].every((i) => M.md.thumb[1][i] + M.md.thumb[2][i] + M.md.thumb[0][i] < 0.4)); mitene = [];
  for (const d of [0.552, 0.575, 0.60, 0.63, 0.66, 0.69, 0.72]) { const S = corte(semP, 1, d); let a = 9, e = -9, c = 9, f = -9; for (const s of S) for (const [x, z] of s) { a = Math.min(a, x); e = Math.max(e, x); c = Math.min(c, z); f = Math.max(f, z); } mitene.push([d, (e - a) / 2, (f - c) / 2, (e + a) / 2, (f + c) / 2].map((x) => +x.toFixed(4))); }
  console.log('juntas do dedo médio (d):', ['r-hand', 'r-finger-3-1', 'r-finger-3-2', 'r-finger-3-3', 'r-finger-3-4'].map((k) => (PULSO_Y + (M.junta(C.J[k])[1] - PULSO_Y) * MAO).toFixed(3)).join(' '), 'ponta', Math.max(...vs.map((v) => v.p[1])).toFixed(3));
}
const b64 = (A) => Buffer.from(A.buffer, A.byteOffset, A.byteLength).toString('base64'), u16 = (l, e) => b64(Uint16Array.from(l, (v) => Math.round(v * e))), i16 = (l, e) => b64(Int16Array.from(l, (v) => Math.round(v * e)));
const T = (o) => `{ d0: ${o.d0}, d1: ${o.d1}, n: ${o.n} }`, E = (l) => JSON.stringify(l);
fs.writeFileSync(new URL('../../src/render/anim/body/anatomia/dados.js', import.meta.url), `// Gerado por tools/anatomia/grava.mjs a partir da base do MakeHuman (malha, alvos e pesos: CC0 1.0).
// Não editar à mão. Raios em centésimos de milímetro; mão em centésimos de milímetro.
export const LADOS = ${NA}, CORTE = ${CORTE};
export const BRACO = ${T(T_B)}, PERNA = ${T(T_P)};
export const EIXO_B = ${E(EIXO_B)};
export const EIXO_P = ${E(EIXO_P)};
export const MITENE = ${E(mitene)};
export const RAIOS_B = '${u16(saida.braco.flat(), 1e5)}';
export const RAIOS_P = '${u16(saida.perna.flat(), 1e5)}';
export const MAO = { n: ${mao.vs.length},
  p: '${i16(mao.vs.flatMap((v) => [v.p[0], v.p[1] - 0.6, v.p[2]]), 1e5)}',
  q: '${b64(Int8Array.from(mao.vs.flatMap((v) => v.n.map((x) => Math.round(x * mao.sg * 127)))))}',
  w: '${b64(Uint8Array.from(mao.vs.flatMap((v) => [...v.w.map((x) => Math.round(x * 255)), Math.round(Math.max(0, v.ao) * 255)])))}',
  i: '${b64(Uint16Array.from(mao.idx))}' };
`);
console.log('mão', mao.vs.length, 'pontos', mao.idx.length / 3, 'triângulos;', (fs.statSync(new URL('../../src/render/anim/body/anatomia/dados.js', import.meta.url)).size / 1024).toFixed(0) + ' KB'); console.log(mitene.join('\n'));

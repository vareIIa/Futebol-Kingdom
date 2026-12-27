// Malha da chuteira de cada modelo, em três níveis: vitrine (até ~9.000 triângulos por
// pé), perto (até ~3.500) e longe (até ~350, uma só para os seis modelos). A geometria já
// traz os dois pés: cada boneco é uma instância, e o vértice diz de que pé é.
//
// Por vértice, além de posição, normal e textura, calc = (pé, tinta, oclusão, cano):
//   pé: 0 esquerdo, 1 direito;
//   tinta de base: 0 cabedal, 1 solado, 2 cadarço, 3 forro, 4 destaque;
//   cano (só longe): quanto o vértice sobe no modelo de cano alto (m).
import { faceNormals, lerp, range, smooth } from '../geo.js';
import { colunas, forma, fundo, furos, lingua, soma } from './forma.js';

// Folha da textura (px em 1024): cada peça no seu retângulo [x, y, largura, altura].
export const FOLHA = 1024;
export const F = {
  fora: [0, 0, 1024, 352], dentro: [0, 352, 1024, 352],
  sola: [0, 704, 640, 272], borda: [0, 976, 1024, 48], lingua: [640, 704, 192, 272],
  forro: [832, 704, 192, 136], fio: [832, 840, 192, 64], liso: [832, 904, 64, 72], ponta: [896, 904, 64, 72],
};
const FM = 3; // margem de cada retângulo
const uv = (r, u, v, o) => { o[0] = (r[0] + FM + u * (r[2] - 2 * FM)) / FOLHA; o[1] = (r[1] + FM + (1 - v) * (r[3] - 2 * FM)) / FOLHA; };
const CAB = 0, SOL = 1, FIO = 2, FORRO = 3, DEST = 4;

class Malha {
  constructor() { this.P = []; this.N = []; this.UV = []; this.K = []; this.I = []; }
  // Grade de (R+1)×(C+1) pontos. f(i, j, o) escreve o.p, o.uv, o.t (tinta), o.ao, o.k.
  // dentro: ponto por trás da peça (sem ele, o centro dela), para virar as faces para fora.
  grade(R, C, f, dentro) {
    const v0 = this.P.length / 3, P = [], I = [], o = { p: null, uv: [0, 0], t: CAB, ao: 1, k: 0 };
    for (let i = 0; i <= R; i++) for (let j = 0; j <= C; j++) { o.ao = 1; o.k = 0; f(i, j, o); P.push(o.p[0], o.p[1], o.p[2]); this.UV.push(o.uv[0], o.uv[1]); this.K.push(o.t, o.ao, o.k); }
    const W = C + 1;
    const vazio = (a, b, c) => { const d = (x, y) => Math.abs(P[x * 3] - P[y * 3]) + Math.abs(P[x * 3 + 1] - P[y * 3 + 1]) + Math.abs(P[x * 3 + 2] - P[y * 3 + 2]) < 1e-7; return d(a, b) || d(b, c) || d(a, c); };
    const tri = (a, b, c) => { if (!vazio(a, b, c)) I.push(a, b, c); };
    for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) { const a = i * W + j, b = a + 1, c = a + W, d = c + 1; tri(a, b, c); tri(b, d, c); }
    const n = P.length / 3; let c = dentro;
    if (!c) { c = [0, 0, 0]; for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) c[k] += P[i * 3 + k] / n; }
    let vol = 0;
    for (let i = 0; i < I.length; i += 3) {
      const q = [0, 1, 2].map((k) => { const x = I[i + k] * 3; return [P[x] - c[0], P[x + 1] - c[1], P[x + 2] - c[2]]; });
      vol += q[0][0] * (q[1][1] * q[2][2] - q[1][2] * q[2][1]) - q[0][1] * (q[1][0] * q[2][2] - q[1][2] * q[2][0]) + q[0][2] * (q[1][0] * q[2][1] - q[1][1] * q[2][0]);
    }
    if (vol < 0) for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; }
    const N = new Float32Array(P.length); faceNormals(P, I, N);
    // Pontos repetidos da mesma peça (emenda da volta, polos): uma normal só.
    const M = new Map();
    for (let i = 0; i < n; i++) { const k = `${Math.round(P[i * 3] * 2e4)},${Math.round(P[i * 3 + 1] * 2e4)},${Math.round(P[i * 3 + 2] * 2e4)}`; const l = M.get(k); if (l) l.push(i); else M.set(k, [i]); }
    for (const l of M.values()) if (l.length > 1) {
      let x = 0, y = 0, z = 0; for (const i of l) { x += N[i * 3]; y += N[i * 3 + 1]; z += N[i * 3 + 2]; }
      const m = Math.hypot(x, y, z) || 1; for (const i of l) { N[i * 3] = x / m; N[i * 3 + 1] = y / m; N[i * 3 + 2] = z / m; }
    }
    for (const x of P) this.P.push(x);
    for (const x of N) this.N.push(x);
    for (const x of I) this.I.push(x + v0);
  }
  // Os dois pés: o esquerdo é o espelho do direito.
  par() {
    const n = this.P.length / 3, m = this.I.length, P = new Float32Array(n * 6), N = new Float32Array(n * 6), UV = new Float32Array(n * 4), K = new Float32Array(n * 8), I = new Uint16Array(m * 2);
    for (let s = 0; s < 2; s++) {
      const b = s * n, z = s ? 1 : -1;
      for (let i = 0; i < n; i++) {
        P.set([this.P[i * 3], this.P[i * 3 + 1], this.P[i * 3 + 2] * z], (b + i) * 3); N.set([this.N[i * 3], this.N[i * 3 + 1], this.N[i * 3 + 2] * z], (b + i) * 3);
        UV.set([this.UV[i * 2], this.UV[i * 2 + 1]], (b + i) * 2); K.set([s, this.K[i * 3], this.K[i * 3 + 1], this.K[i * 3 + 2]], (b + i) * 4);
      }
      for (let i = 0; i < m; i += 3) I.set([this.I[i] + b, this.I[i + (s ? 1 : 2)] + b, this.I[i + (s ? 2 : 1)] + b], s * m + i);
    }
    return { P, N, UV, K, I, tri: m / 3 };
  }
}

// ---------- cabedal ----------
// Parede de fora, rolo da borda e forro, numa superfície só.
function cabedal(g, fo, C, ts, rolo, forro) {
  const { S, B, V } = fo, a = colunas(fo, C), L = [];
  for (const t of ts) L.push([t, 0, 0]);
  for (let k = 1; k <= rolo; k++) L.push([1, k / rolo, 0]);
  for (const f of forro) L.push([1, 1, f]);
  // A coluna do bico entra duas vezes: a textura do lado de fora termina e a de dentro começa.
  const h = C / 2, cols = [...a.slice(0, h + 1).map((x) => [x, 0]), ...a.slice(h).map((x) => [x, 1])];
  g.grade(L.length - 1, cols.length - 1, (i, j, o) => {
    const [x, d] = cols[j], [t, q, f] = L[i], e = S(x, f ? 1 - f * lerp(0.35, 1, S(x, 1).c) : t), r = lerp(0.0008, fo.M.meia ? 0.0011 : 0.0023, e.c);
    if (q && !f) { const w = Math.PI * q, c = soma(e.p, e.n, -r); o.p = soma(soma(c, e.n, r * Math.cos(w)), e.m, r * Math.sin(w)); }
    else if (f) o.p = soma(e.p, e.n, -2 * r - 0.0002);
    else o.p = e.p;
    const u = d ? (V - x) / (V - B) : x / B;
    if (f) { uv(F.forro, u, 1 - f, o.uv); o.t = FORRO; o.ao = lerp(0.75, 0.25, smooth(0, 0.45, f)); }
    else { uv(d ? F.dentro : F.fora, u, t, o.uv); o.t = CAB; o.ao = 0.62 + 0.38 * smooth(0, 0.10, t); }
  }, [0.05, 0, 0]);
}

// ---------- sola ----------
function sola(g, fo, C, longe) {
  const { S, V, B, M } = fo, a = colunas(fo, C), pl = a.map((x) => fo.sola(x));
  // Contraforte: no calcanhar a placa sobe por fora do cabedal.
  const copo = (x) => { const d = Math.min(x, V - x); return Math.max(0.03, M.copo * (1 - smooth(0.035, 0.085, d))); };
  const fora = (k, e, y) => { const p = pl[k], yb = fundo(p.x); return [p.x + p.nx * e, yb + y, p.z + p.nz * e]; };
  const L = longe ? [[0, 0.0015], [1, 0.0026, 0.0040], [1, 0.0014, 0.0002]] : [[0, 0.0001], [0, 0.0012], [2, 0.0015], [1, 0.0021, 0.0036], [1, 0.0023, 0.0020], [1, 0.0014, 0.0005], [1, -0.0010, 0]];
  const nb = L.length - 1;
  g.grade(nb, C, (i, j, o) => {
    const l = L[i];
    if (l[0] === 1) o.p = fora(j, l[1], l[2]);
    else { const t = copo(a[j]) * (l[0] === 2 ? 0.5 : 1), e = S(a[j], t + (i === 0 && !longe ? 0.004 : 0)); o.p = soma(e.p, e.n, l[1]); }
    uv(F.borda, a[j] / V, 1 - i / nb, o.uv); o.t = SOL; o.ao = 1;
  }, [0.07, -0.01, 0]);
  // Fundo: as voltas fecham numa linha no meio do pé.
  const ks = longe ? [1, 0] : [1, 0.62, 0.28, 0], u0 = -0.062, du = 0.264;
  g.grade(ks.length - 1, C, (i, j, o) => {
    const k = ks[i], b = fora(j, L[nb][1], 0), cx = Math.min(0.15, Math.max(-0.025, b[0])), x = lerp(cx, b[0], k), z = lerp(-0.003, b[2], k);
    const nervo = 0.0016 * smooth(-0.015, 0.02, x) * (1 - smooth(0.07, 0.1, x));
    o.p = [x, fundo(x) + (longe ? 0.0002 : 0) - nervo * (1 - k), z];
    uv(F.sola, (x - u0) / du, (z + 0.056) / 0.112, o.uv); o.t = SOL; o.ao = lerp(0.72, 1, k);
  }, [0.07, 0.05, 0]);
}

// Solado de rua: parede em volta do pé até o chão e fundo chato. O do sapato é uma sola fina com salto.
const CHAO = -0.0450;
function solaRua(g, fo, C) {
  const { S, V, M } = fo, a = colunas(fo, C), tipo = M.rua, tras = (x) => { const d = Math.min(x, V - x); return 1 - smooth(0.04, 0.11, d); };
  // A ponta levanta um pouco; na corrida, o calcanhar também.
  const baixo = (x) => CHAO + 0.0105 * smooth(0.150, 0.205, x) + (tipo === 'corrida' ? 0.006 * smooth(-0.030, -0.066, x) + 0.004 * smooth(0.13, 0.2, x) : 0);
  const topo = (k) => (tipo === 'corrida' ? 0.10 + 0.16 * tras(a[k]) : M.copo);
  const parede = (ks, y0, y1, e, lados) => g.grade(lados.length - 1, ks.length - 1, (i, j, o) => {
    const k = ks[j], [w, sai] = lados[i], q = fo.sola(a[k]), p = S(a[k], topo(k) * Math.max(0, 1 - w * 1.6)).p, yt = y0(k), yb = y1(k);
    o.p = i ? [p[0] + q.nx * e(k, w) * sai, lerp(yt, yb, w), p[2] + q.nz * e(k, w) * sai] : soma(S(a[k], topo(k) + 0.02).p, S(a[k], topo(k)).n, -0.001);
    uv(F.borda, a[k] / V, 1 - w, o.uv); o.t = SOL; o.ao = 1;
  }, [0.07, -0.02, 0]);
  const todas = a.map((_, k) => k), alto = (k) => S(a[k], topo(k)).p[1], X = (k) => fo.sola(a[k]).x;
  const curva = tipo === 'corrida' ? (k, w) => 0.0026 + 0.0030 * Math.sin(Math.PI * Math.min(1, w * 1.15)) + 0.0045 * tras(a[k]) * w : tipo === 'sapato' ? () => 0.0042 : (k, w) => 0.0030 + 0.0012 * w;
  const fundoDe = (k) => (tipo === 'sapato' ? S(a[k], 0).p[1] - 0.0050 : baixo(X(k)));
  parede(todas, alto, fundoDe, curva, [[0, 0], [0, 0.55], [0.03, 0.92], [0.10, 1], [0.30, 1], [0.55, 1], [0.80, 1], [0.94, 0.98], [1, 0.75]]);
  const tampa = (ks, y, e, x0, x1) => g.grade(3, ks.length - 1, (i, j, o) => {
    const r = [1, 0.62, 0.28, 0][i], q = fo.sola(a[ks[j]]), bx = Math.max(x0, Math.min(x1, q.x)) + q.nx * e, bz = q.z + q.nz * e, cx = Math.min(0.15, Math.max(-0.025, bx)), x = lerp(cx, bx, r), z = lerp(-0.003, bz, r);
    o.p = [x, y(x, ks[j]), z]; uv(F.sola, (x + 0.062) / 0.264, (z + 0.056) / 0.112, o.uv); o.t = SOL; o.ao = lerp(0.72, 1, r);
  }, [0.07, 0.05, 0]);
  if (tipo !== 'sapato') { tampa(todas, (x) => baixo(x), 0.0024, -1, 1); return; }
  tampa(todas, (x) => fundoSapato(fo, x) - 0.0050, 0.0030, -1, 1);
  // Salto: um bloco sob o calcanhar, com a frente reta.
  const N = 30, L = [[0, 0.0032], [0.5, 0.0024], [0.92, 0.0018], [1, 0.0008], [1, -0.02], [1, -1]], xF = 0.004;
  g.grade(L.length - 1, N, (i, j, o) => {
    const [w, e] = L[i], t = j / N, lado = 0.115, d = t < 0.5 ? t * 2 * lado : V - (1 - t) * 2 * lado, q = fo.sola(((d % V) + V) % V), k = e < -0.5 ? 0 : 1, r = e < -0.01 ? 0 : e, x = Math.min(xF, q.x + q.nx * r), z = q.z + q.nz * r;
    o.p = [lerp(-0.026, x, k * (e < 0 ? 0.6 : 1)), lerp(-0.0325, CHAO, w), lerp(0, z, k * (e < 0 ? 0.6 : 1))];
    uv(F.liso, 0.5, 0.5, o.uv); o.t = SOL; o.ao = lerp(1, 0.8, w);
  }, [-0.028, -0.038, 0]);
}
// Altura da borda de baixo do cabedal do sapato no comprimento x.
const fundoSapato = (fo, x) => lerp(-0.0280, -0.0385, smooth(0.02, 0.07, x)) + 0.0050 * smooth(0.145, 0.200, x);

// Travas: [x, z, giro] de cada uma; a da frente acompanha a ponta erguida.
const POS = [[0.169, 0.010, 0.5], [0.1665, -0.0235, -0.35], [0.139, 0.0325, 0.35], [0.1425, -0.0365, -0.25], [0.106, 0.0365, 0.15], [0.109, -0.0375, -0.1], [-0.013, 0.0245, 0], [-0.014, -0.0225, 0], [-0.042, 0.0175, -0.5], [-0.042, -0.0165, 0.5]];
const EXTRA = { cravo: [[0.123, -0.002, 0], [0.152, -0.007, 0]], misto: [[0.127, -0.002, 0]], gota: [[0.124, -0.003, 0]] };
// Contorno da trava em volta do eixo: ângulo → [ao longo do pé, atravessado].
const CORTE = {
  cone: (w) => [0.0052 * Math.cos(w), 0.0052 * Math.sin(w)],
  cravo: (w) => [0.0046 * Math.cos(w), 0.0046 * Math.sin(w)],
  gota: (w) => { const r = 0.0050 * (1 + 0.34 * Math.cos(3 * w)); return [r * Math.cos(w), r * Math.sin(w)]; },
  lamina: (w) => { const x = 0.0098 * Math.cos(w), z = 0.0030 * Math.sin(w); return [x, z + 0.0030 - 0.0060 * (x / 0.0098) ** 2]; },
  lua: (w) => { const x = 0.0082 * Math.cos(w), z = 0.0036 * Math.sin(w); return [x, z + 0.0044 - 0.0088 * (x / 0.0082) ** 2]; },
};
const MEIO = { lamina: 0.0030, lua: 0.0044 }; // meio do corte curvo (o eixo fica fora da meia-lua: a ponta fechada nele se dobraria)
function travas(g, fo, N, fina) {
  const tipo = fo.M.travas;
  for (const [n, [x, z, giro]] of [...POS, ...(EXTRA[tipo] || [])].entries()) {
    const tras = x < 0, feitio = tipo === 'misto' ? (n % 4 < 2 ? 'cone' : 'lamina') : tipo, corte = CORTE[feitio], meio = MEIO[feitio] || 0, y0 = fundo(x) + 0.0006, y1 = x > 0.16 ? -0.0440 : -0.0450, s = z > 0 ? 1 : -1, cg = Math.cos(giro), sg = Math.sin(giro) * 1, k = n >= POS.length ? 0.85 : 1;
    const L = fina ? [[1.75, 0], [1.28, 0.10], [1.06, 0.28], [0.90, 0.72], [0.80, 0.94], [0.62, 1], [0, 1]] : [[1.55, 0], [1.10, 0.18], [0.84, 0.92], [0.64, 1], [0, 1]];
    g.grade(L.length - 1, N, (i, j, o) => {
      const [e, h] = L[i], c = corte(2 * Math.PI * j / N), px = c[0] * e * k, pz = (meio + (c[1] - meio) * e) * k * s * (tras ? -1 : 1);
      o.p = [x + px * cg - pz * sg, lerp(y0, y1, h), z + px * sg + pz * cg];
      uv(h > 0.7 ? F.ponta : F.liso, 0.3 + 0.4 * (j / N), 0.5, o.uv); o.t = SOL; o.ao = lerp(0.7, 1, h);
    }, [x, lerp(y0, y1, 0.5), z]);
  }
}

// ---------- língua, cadarço, puxador ----------
function linguaMalha(g, fo, R, C, aba) {
  const L = [...range(0, 1, R).map((q) => [q, 0, 0]), [1, 0.0016, 1], [0.985, 0.0030, 1], [0.86, 0.0032, 1], [0.70, 0.0032, 1]];
  g.grade(L.length - 1, C, (i, j, o) => {
    const [q, e, v] = L[i], k = -1 + 2 * j / C, r = lingua(fo, q, k, -e + 0.0008 * smooth(0.55, 0.8, q) * (1 - Math.abs(k)));
    if (v && q === 1) r.p[1] += 0.0010; // borda de cima arredondada
    o.p = r.p; uv(v ? F.forro : F.lingua, v ? 0.5 + 0.3 * k : 0.5 + 0.5 * k, v ? 0.5 : q, o.uv); o.t = v ? FORRO : CAB;
    o.ao = lerp(1, 0.55, smooth(0.62, 0.95, Math.abs(k))) * (aba ? 0.7 : 1) * (v ? 0.6 : 1);
  }, [0.03, 0.0, 0]);
}
// Aba dobrada por cima do cadarço (modelo clássico).
const ABA = [[0, 1.0, 0.0002, 0.0230], [0.08, 0.99, 0.0038, 0.0240], [0.25, 0.88, 0.0072, 0.0250], [0.5, 0.72, 0.0080, 0.0252], [0.72, 0.58, 0.0080, 0.0246], [0.86, 0.50, 0.0076, 0.0222], [0.94, 0.458, 0.0070, 0.0172], [0.985, 0.436, 0.0064, 0.0095], [1, 0.430, 0.0060, 0.0005]];
function abaMalha(g, fo, R, C) {
  const N = ABA.length, em = (u) => { let i = 0; while (i < N - 2 && ABA[i + 1][0] < u) i++; const a = ABA[i], b = ABA[i + 1], t = (u - a[0]) / (b[0] - a[0]); return [1, 2, 3].map((k) => lerp(a[k], b[k], t)); };
  const us = [...range(0, 0.86, R - 4), 0.91, 0.95, 0.985, 1], L = [...us.map((u) => [u, 0]), [1, 1], [0.94, 1], [0.7, 1]];
  g.grade(L.length - 1, C, (i, j, o) => {
    const [u, b] = L[i], [q, h, w] = em(u), k = -1 + 2 * j / C, W = lingua(fo, q, 1).p[2] - lingua(fo, q, 0).p[2];
    const r = lingua(fo, q, k * w / W, h - (b ? 0.0016 : 0) - 0.0016 * k ** 4);
    o.p = r.p; uv(F.lingua, 0.5 + 0.5 * k * (w / 0.026), 1 - u, o.uv); o.t = DEST; o.ao = b ? 0.5 : 1;
  }, [0.045, 0.03, 0]);
}

// Fita chata ao longo de um caminho: pts [{ p, n }], meia largura e meia espessura.
function fita(g, pts, w, h, N) {
  const R = pts.length - 1;
  let comp = 0; const ac = pts.map((q, i) => (comp += i ? Math.hypot(q.p[0] - pts[i - 1].p[0], q.p[1] - pts[i - 1].p[1], q.p[2] - pts[i - 1].p[2]) : 0));
  g.grade(R, N, (i, j, o) => {
    const { p, n, e = 1 } = pts[i], a = pts[Math.max(0, i - 1)].p, b = pts[Math.min(R, i + 1)].p;
    let t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const l = Math.hypot(...t) || 1; t = t.map((x) => x / l);
    let s = [t[1] * n[2] - t[2] * n[1], t[2] * n[0] - t[0] * n[2], t[0] * n[1] - t[1] * n[0]]; const m = Math.hypot(...s) || 1; s = s.map((x) => x / m);
    const c = [s[1] * t[2] - s[2] * t[1], s[2] * t[0] - s[0] * t[2], s[0] * t[1] - s[1] * t[0]], w0 = 2 * Math.PI * j / N, cw = Math.cos(w0), sw = Math.sin(w0);
    o.p = soma(soma(p, s, w * e * Math.sign(cw) * Math.abs(cw) ** 0.7), c, h * e * Math.sign(sw) * Math.abs(sw) ** 0.8);
    uv(F.fio, ac[i] / 0.05 % 1, j / N, o.uv); o.t = FIO; o.ao = sw < -0.3 ? 0.55 : 1;
  });
}
const ponte = (a, b, h, qs, e) => qs.map((q) => {
  const n = [0, 1, 2].map((k) => lerp(a.n[k], b.n[k], q)), l = Math.hypot(...n) || 1, u = n.map((x) => x / l), p = [0, 1, 2].map((k) => lerp(a.p[k], b.p[k], q));
  return { p: soma(p, u, h * (1 - Math.abs(2 * q - 1) ** 3.4) + e), n: u };
});
function cadarco(g, fo, fina) {
  const { M } = fo, nf = M.cadarco; if (!nf) return;
  const E = Array.from({ length: nf }, (_, i) => furos(fo).filter((f) => f.i === i)), N = fina ? 6 : 4, W = 0.0021, H = 0.0008;
  const qs = fina ? [0, 0.05, 0.13, 0.25, 0.38, 0.5, 0.62, 0.75, 0.87, 0.95, 1] : [0, 0.1, 0.3, 0.5, 0.7, 0.9, 1];
  const morre = (P) => { P[0].p = soma(P[0].p, P[0].n, -0.0016); const z = P[P.length - 1]; z.p = soma(z.p, z.n, -0.0016); return P; };
  fita(g, morre(ponte(E[nf - 1][0], E[nf - 1][1], 0.0050, qs, 0.0009)), W, H, N);
  for (let i = nf - 2; i >= 0; i--) {
    if (M.aba && i < 2) break; // (o resto está debaixo da aba)
    fita(g, morre(ponte(E[i][0], E[i + 1][1], 0.0052, qs, 0.0009)), W, H, N); fita(g, morre(ponte(E[i][1], E[i + 1][0], 0.0068, qs, 0.0009)), W, H, N);
  }
  if (M.aba) return;
  // Laço: nó no meio, duas voltas caídas para os lados e as pontas.
  const no = lingua(fo, 0.70, 0, 0.0036), up = no.n;
  for (const s of [0, 1]) fita(g, morre(ponte(E[0][s], { p: soma(no.p, up, -0.0010), n: up }, 0.0024, qs, 0.0009)), W, H, N);
  const lado = (q, k, h) => lingua(fo, q, k, h);
  for (const s of [-1, 1]) {
    const v = [[0.70, 0.05, 0.0045], [0.735, 0.35, 0.0085], [0.755, 0.72, 0.0095], [0.735, 1.05, 0.0085], [0.69, 1.22, 0.0070], [0.645, 1.10, 0.0062], [0.65, 0.75, 0.0068], [0.68, 0.38, 0.0064], [0.70, 0.05, 0.0045]];
    const pts = v.map(([q, k, h]) => { const r = lado(q, k * s, h); return { p: r.p, n: r.n }; });
    fita(g, fina ? densa(pts) : pts, W * 0.95, H, N);
    const t = [[0.695, 0.05, 0.0042], [0.64, 0.42, 0.0060], [0.575, 0.78, 0.0058], [0.515, s < 0 ? 0.98 : 0.84, 0.0052], [0.47, s < 0 ? 1.02 : 0.78, 0.0050]];
    const pt = t.map(([q, k, h], i) => { const r = lado(q, k * s, h); return { p: r.p, n: r.n, e: i === 4 ? 0.55 : 1 }; });
    fita(g, fina ? densa(pt) : pt, W * 0.95, H, N);
  }
  const c = no.p; // nó
  g.grade(fina ? 6 : 4, fina ? 10 : 6, (i, j, o) => { const w = Math.PI * i / (fina ? 6 : 4), f = 2 * Math.PI * j / (fina ? 10 : 6); o.p = soma([c[0] + 0.0040 * Math.sin(w) * Math.cos(f), c[1] + 0.0040 * Math.sin(w) * Math.sin(f), c[2] + 0.0050 * Math.cos(w)], up, 0.0010); uv(F.fio, 0.1 + 0.1 * (i & 1), j / 10, o.uv); o.t = FIO; });
}
// Caminho com o dobro de pontos, em curva.
function densa(P) {
  const o = [], at = (i) => P[Math.max(0, Math.min(P.length - 1, i))];
  for (let i = 0; i < P.length - 1; i++) for (const t of [0, 0.5]) {
    const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2), f = (k, w) => { const p = (x) => x[w][k]; return 0.5 * (2 * p(b) + (p(c) - p(a)) * t + (2 * p(a) - 5 * p(b) + 4 * p(c) - p(d)) * t * t + (3 * p(b) - p(a) - 3 * p(c) + p(d)) * t * t * t); };
    o.push({ p: [f(0, 'p'), f(1, 'p'), f(2, 'p')], n: [f(0, 'n'), f(1, 'n'), f(2, 'n')], e: lerp(b.e ?? 1, c.e ?? 1, t) });
  }
  o.push(P[P.length - 1]); return o;
}
// Puxador atrás do cano: uma alça de fita.
function puxador(g, fo, fina) {
  const e = fo.S(0, 0.86), b = fo.S(0, 1), pts = [soma(e.p, e.n, 0.0009), soma(b.p, b.n, 0.0011), [b.p[0] - 0.0012, b.p[1] + 0.0075, 0], [b.p[0] + 0.0012, b.p[1] + 0.0098, 0], [b.p[0] + 0.0036, b.p[1] + 0.0072, 0], [b.p[0] + 0.0052, b.p[1] - 0.0040, 0]];
  const n = [[-1, 0, 0], [-1, 0, 0], [-0.9, 0.4, 0], [0, 1, 0], [0.9, 0.4, 0], [1, 0, 0]], P = pts.map((p, i) => ({ p, n: n[i] }));
  const k = g.K.length; fita(g, fina ? densa(P) : P, 0.0052, 0.0007, fina ? 8 : 5);
  for (let i = k; i < g.K.length; i += 3) g.K[i] = DEST;
}

// ---------- níveis ----------
const T1 = [0, 0.05, 0.13, 0.24, 0.37, 0.50, 0.63, 0.76, 0.87, 0.95, 1], T3 = [0, 0.05, 0.13, 0.23, 0.33, 0.42, 0.50, 0.57, 0.64, 0.71, 0.78, 0.85, 0.92, 1], T2 = range(0, 1, 18).map((t) => t - 0.35 * Math.sin(2 * Math.PI * t) / (2 * Math.PI));
export function* malha(m, fina) {
  const fo = forma(m), g = new Malha();
  if (fina) cabedal(g, fo, 72, T2, 5, [0.05, 0.16, 0.36]); else cabedal(g, fo, 40, fo.M.meia ? T3 : T1, 3, [0.10, 0.36]); // (o cano alto dobra com o tornozelo: mais voltas)
  yield;
  if (fo.M.rua) solaRua(g, fo, fina ? 72 : 40); else { sola(g, fo, fina ? 72 : 40); travas(g, fo, fina ? 12 : 8, fina); } yield;
  if (!fo.M.meia) linguaMalha(g, fo, fina ? 16 : 9, fina ? 12 : 6, fo.M.aba);
  if (fo.M.aba) abaMalha(g, fo, fina ? 16 : 9, fina ? 14 : 8);
  if (fo.M.puxa) puxador(g, fo, fina);
  cadarco(g, fo, fina);
  return g.par();
}

// Longe: um cabedal simples para todos; a borda sobe no modelo de cano alto e, nos outros,
// uma tira fecha a abertura no lugar da língua.
export function malhaLonge() {
  const fo = forma(5), g = new Malha(), C = 18, a = colunas(fo, C), h = C / 2, cols = [...a.slice(0, h + 1).map((x) => [x, 0]), ...a.slice(h).map((x) => [x, 1])], ts = [0, 0.32, 0.68, 1, 1, 0.8];
  g.grade(ts.length - 1, cols.length - 1, (i, j, o) => {
    const [x, d] = cols[j], e = fo.S(x, ts[i]), forro = i > 3, u = d ? (fo.V - x) / (fo.V - fo.B) : x / fo.B;
    o.p = forro ? soma(e.p, e.n, -0.004) : e.p; o.k = i > 2 ? Math.max(0, 0.088 - e.p[1]) : 0;
    uv(forro ? F.forro : d ? F.dentro : F.fora, u, forro ? 0.4 : ts[i], o.uv); o.t = forro ? FORRO : CAB; o.ao = forro ? 0.45 : 0.68 + 0.32 * smooth(0, 0.3, ts[i]);
  }, [0.05, 0, 0]);
  sola(g, fo, C, true);
  g.grade(3, 2, (i, j, o) => { const q = [0.02, 0.4, 0.72, 1][i], k = j - 1; o.p = lingua(fo, q, k, 0.0012).p; o.k = q > 0.5 ? 0.02 : 0; uv(F.lingua, 0.5 + 0.5 * k, q, o.uv); o.t = CAB; o.ao = 0.9; }, [0.03, 0, 0]);
  return g.par();
}

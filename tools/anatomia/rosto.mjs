// Grava src/render/anim/body/anatomia/cabeca-dados.js: a cabeça da base do MakeHuman (CC0) no lugar da do jogo.
//   node tools/anatomia/rosto.mjs [ver.json]   (ver.json: a malha pintada, para olhar)
//
// Cada ponto leva duas posições: a de verdade (P) e a canônica (C), o lugar equivalente na cabeça antiga (head.js).
// Cabelo, barba, sobrancelha e os controles do editor são definidos na canônica e seguem valendo sem mudar nada.
// No couro cabeludo e no pescoço P volta a ser a superfície antiga: cabelo, boné e gola assentam como antes.
import fs from 'node:fs'; import { corpo, PASTA } from './base.mjs'; import { EYE, MOUTH, baseGrid, gridIndex } from '../../src/render/anim/body/head.js';
import { buscador, clamp, cruz, dot, lerp, molda, raioTri, smooth, som, sub, tam, un } from './malha.mjs';

// ---------- base ----------
const B = corpo({ musculo: 0.72, peso: 0.44, ideal: 0.6 }), G = {}; { let g = ''; for (const l of fs.readFileSync(PASTA + '/base.obj', 'utf8').split(/\r?\n/)) { if (l.startsWith('g ')) g = l.slice(2).trim(); else if (l.startsWith('f ')) (G[g] = G[g] || []).push(l.trim().split(/\s+/).slice(1).map((x) => parseInt(x) - 1)); } }
const globo = [...new Set(G['helper-r-eye'].flat())].reduce((s, i, _, a) => s.map((v, k) => v + B.P[i * 3 + k] / a.length), [0, 0, 0]), ESC = 0.985;
const baixa = (y) => (y < -0.02 ? -0.02 + (y + 0.02) * 0.955 : y); // (o terço de baixo da base é um pouco comprido)
const X = (i) => [(B.P[i * 3] - globo[0]) * ESC + EYE.x, baixa((B.P[i * 3 + 1] - globo[1]) * ESC + 0.0045), B.P[i * 3 + 2] * ESC], OLHO = [EYE.x, 0.0045, globo[2] * ESC], RAIO = 0.0163;
const F0 = G.body.filter((f) => f.every((i) => { const p = X(i); return p[1] > -0.142 && Math.abs(p[2]) < 0.1; })), viz = new Map(); for (const f of F0) for (const a of f) { const S = viz.get(a) || viz.set(a, new Set()).get(a); for (const b of f) if (b !== a) S.add(b); }
const pos = new Map([...viz.keys()].map((i) => [i, X(i)])), T0 = F0.flatMap((f) => (f.length > 3 ? [[f[0], f[1], f[2]], [f[0], f[2], f[3]]] : [f])), tri0 = T0.map((t) => t.map((i) => pos.get(i)));
const fundo = (f) => [...pos].filter(([, p]) => f(p)).sort((a, b) => a[1][0] - b[1][0])[0][0];
const aneis = (i0, n) => { const R = new Map([[i0, 0]]); let l = [i0]; for (let k = 1; k <= n; k++) { const q = []; for (const i of l) for (const j of viz.get(i)) if (!R.has(j)) { R.set(j, k); q.push(j); } l = q; } return R; };
const RO = [1, -1].map((s) => aneis(fundo((p) => p[0] > 0.02 && Math.hypot(p[1] - 0.004, p[2] * s - 0.031) < 0.016), 22)), RB = aneis(fundo((p) => Math.abs(p[2]) < 1e-3 && p[1] < -0.02 && p[1] > -0.09 && p[0] < 0.06 && p[0] > -0.01), 24);
const anel = (R, k) => [...R].filter(([, v]) => v === k).map(([i]) => i);
const PALP = 12, LABIO = 12, BORDA = 16; // margem da pálpebra, encontro dos lábios, contorno do lábio

// ---------- superfície antiga ----------
const V = baseGrid(96, 96), vP = Array.from({ length: V.P.length / 3 }, (_, i) => [V.P[i * 3], V.P[i * 3 + 1], V.P[i * 3 + 2]]), vI = gridIndex(V), vT = []; for (let i = 0; i < vI.length; i += 3) vT.push([vI[i], vI[i + 1], vI[i + 2]]);
const vTri = vT.map((t) => t.map((i) => vP[i])), noVelho = buscador(vP, vT), uv = (i) => [(i % V.W) / V.N, V.T[Math.floor(i / V.W)]];
const velhoX = (y, z) => { const h = raioTri(vTri, [0.25, y, z], [-1, 0, 0]); return h ? h.p[0] : 0.07; };

// ---------- guias ----------
const A = [], D = [], guia = (a, b, s = 0) => { if (a && b) { A.push([a, s]); D.push(b); if (Math.abs(a[2]) > 1e-3) { A.push([[a[0], a[1], -a[2]], s]); D.push([b[0], b[1], -b[2]]); } } };
{ // pálpebra: a margem vai para a curva da abertura que o sombreador usa
  const M = anel(RO[0], PALP).map((i) => pos.get(i)), z0 = Math.min(...M.map((p) => p[2])), z1 = Math.max(...M.map((p) => p[2])), ya = M.find((p) => p[2] === z0)[1], yb = M.find((p) => p[2] === z1)[1];
  for (const p of M) { const t = clamp((p[2] - (z0 + z1) / 2) / ((z1 - z0) / 2), -1, 1), tt = 1 - t * t, cima = p[1] > lerp(ya, yb, (t + 1) / 2), y = EYE.y + 0.0009 * t + (cima ? 0.0066 * Math.pow(tt, 0.6) * (1 - 0.1 * t) : -0.0050 * Math.pow(tt, 0.78)), z = EYE.z + t * 0.0136; guia(p, [velhoX(y, z), y, z]); }
}
const linhaBoca = (z) => MOUTH.y - 0.0010 * Math.exp(-((z / 0.006) ** 2)) + 0.0012 * Math.pow(Math.min(1, Math.abs(z) / 0.026), 3);
const cantoB = (k) => { const M = anel(RB, k).map((i) => pos.get(i)), w = Math.max(...M.map((p) => p[2])); return { M, w, y: M.find((p) => p[2] === w)[1] }; };
{ // boca: encontro dos lábios e contorno
  const { M, w } = cantoB(LABIO); for (const p of M) if (p[2] > -1e-5) { const z = p[2] / w * 0.0262, y = linhaBoca(z); guia(p, [velhoX(y, z) - 0.001, y, z]); }
  const Q = cantoB(BORDA); for (const p of Q.M) if (p[2] > -1e-5) { const t = p[2] / Q.w, z = t * 0.0268, b = Math.sqrt(Math.max(0, 1 - t * t)), y = linhaBoca(z) + (p[1] > Q.y ? (0.0066 - 0.0016 * Math.exp(-((z / 0.0035) ** 2))) * Math.pow(b, 0.72) : -0.0088 * Math.pow(b, 0.8)); guia(p, [velhoX(y, z), y, z]); }
}
// Perfil da frente: [altura na base, altura na antiga].
const PERFIL = [[0.100, 0.100], [0.080, 0.080], [0.060, 0.060], [0.0420, 0.0410], [0.0265, 0.0235], [0.0025, 0.0040], [-0.0170, -0.0150], [-0.0355, -0.0335], [-0.0478, -0.0480], [-0.0855, -0.0815], [-0.0940, -0.0935], [-0.1050, -0.1035]];
for (const [a, b] of PERFIL) { const h = raioTri(tri0, [0.25, a, 0], [-1, 0, 0]); guia([h.p[0], a, 0], [velhoX(b, 0), b, 0]); }
const alt = (y) => { if (y > 0.1) return y; for (let i = 1; i < PERFIL.length; i++) if (y >= PERFIL[i][1]) return lerp(PERFIL[i][0], PERFIL[i - 1][0], (y - PERFIL[i][1]) / (PERFIL[i - 1][1] - PERFIL[i][1])); return y - 0.0015; };
{ // asa do nariz: o ponto mais largo
  const larga = (L) => L.filter((p) => p[0] > 0.088 && p[1] > -0.046 && p[1] < -0.032 && p[2] > 0 && p[2] < 0.03).sort((a, b) => b[2] - a[2])[0]; guia(larga([...pos.values()]), larga(vP));
  // queixo por baixo e o canto com o pescoço
  const sobe = (T, x) => raioTri(T, [x, -0.2, 0], [0, 1, 0], 0.05); for (const x of [0.074, 0.055]) guia(sobe(tri0, x)?.p, sobe(vTri, x)?.p);
}
const fatia = (o, w, dir) => { const a = raioTri(tri0, [o[0], alt(o[1]), 0], dir, 0.02, true), b = raioTri(vTri, o, dir, 0.02, true); guia(a?.p, b?.p, w); };
for (const [y, gs] of [[0.06, [25, 45, 65, 85, 110]], [0.04, [25, 45, 65, 85, 110]], [0.022, [50, 65, 80, 100]], [0, [68, 78]], [-0.02, [35, 50, 65, 76]], [-0.045, [35, 50, 65, 78]], [-0.07, [45, 60, 75]], [-0.09, [35, 55]]]) for (const g of gs) { const a = g * Math.PI / 180; fatia([0, y, 0], 4e-4, [Math.cos(a), 0, Math.sin(a)]); }
for (let i = 0; i < 90; i++) { const y = 1 - 2 * (i + 0.5) / 90, r = Math.sqrt(1 - y * y), a = i * 2.39996, d = [r * Math.cos(a), y, r * Math.sin(a)]; if (d[2] < -0.02) continue; const o = [-0.014, 0.036, 0], h = raioTri(tri0, o, d, 0.02, true), v = raioTri(vTri, o, d, 0.02, true); if (h && v && (v.p[1] > 0.068 || (v.p[0] < -0.045 && v.p[1] > -0.05))) guia(h.p, v.p, 4e-4); }
for (const y of [-0.105, -0.138]) for (const g of (y > -0.12 ? [100, 125, 150, 180] : [0, 30, 60, 90, 120, 150, 180])) { const a = g * Math.PI / 180, d = [Math.cos(a), 0, Math.abs(Math.sin(a)) < 1e-9 ? 0 : Math.sin(a)], h = raioTri(tri0, [-0.022, y, 0], d, 0.01, true), v = raioTri(vTri, [-0.022, y, 0], d, 0.01, true); guia(h?.p, v?.p, 4e-4); }
const canon = molda(A.map((a) => a[0]), D, A.map((a) => a[1]));

// ---------- peças ----------
const vs = [], F = [], cola = []; // vértice: { p, c, h: [x, y, z], w: tipo, u: [u, t], jaw, lid, id }
const Eor = (p) => { const x = Math.abs(p[2]) > 0.066 ? (p[0] + 0.0150 + 0.12 * (p[1] + 0.018)) / 0.0190 : 9, y = (p[1] + 0.0160) / 0.0345; return x * x + y * y; }; // < 1: orelha
const mapa = new Map(), chave = (i, t) => i + t, TI = { pele: 1, orelha: 3, boca: 7 };
const euler = (t) => (t === 'pele' ? 1 : t === 'orelha' ? 3 : 7);
const poe = (i, t) => { const k = chave(i, t); if (mapa.has(k)) return mapa.get(k); const n = vs.length, p = pos.get(i).slice(), dono = ['pele', 'orelha', 'boca'].map((q) => mapa.get(chave(i, q))).find((v) => v !== undefined); vs.push({ p, c: canon(p), w: euler(t), t, i, jaw: 0, lid: 0, ao: 1 }); if (dono !== undefined) cola.push([n, dono]); mapa.set(k, n); return n; };
const ral = (R, i) => (R.has(i) ? R.get(i) : 99);
const ordem = { pele: [], orelha: [], boca: [] };
for (const f of F0) {
  if (RO.some((R) => f.some((i) => ral(R, i) < PALP - 2))) continue;                    // fundo da órbita: o globo tampa
  const nb = Math.max(...f.map((i) => ral(RB, i))); ordem[nb <= 9 ? 'boca' : f.every((i) => Eor(pos.get(i)) < 1) ? 'orelha' : 'pele'].push(f);
}
for (const t of ['pele', 'orelha', 'boca']) for (const f of ordem[t]) F.push(f.map((i) => poe(i, t)));

// Lábios encostados: a base vem com uma fresta.
// Cada anel da boca é uma volta: dos dois cantos saem dois lados, o de cima (1) e o de baixo (-1).
const aresta = new Map(); for (const f of F0) f.forEach((a, k) => { const b = f[(k + 1) % f.length]; for (const [x, y] of [[a, b], [b, a]]) (aresta.get(x) || aresta.set(x, new Set()).get(x)).add(y); });
const LADO = new Map(); for (let k = 3; k <= 21; k++) {
  const M = new Set(anel(RB, k)), l = [...M].sort((a, b) => pos.get(b)[2] - pos.get(a)[2]), c1 = l[0], c2 = l[l.length - 1], lados = [];
  for (const ini of [...aresta.get(c1)].filter((i) => M.has(i))) { const v = [], foi = new Set([c1]); let i = ini; while (i !== undefined && i !== c2) { v.push(i); foi.add(i); i = [...aresta.get(i)].find((j) => M.has(j) && !foi.has(j)); } if (i === c2) lados.push(v); }
  if (lados.length !== 2) { console.log('anel da boca', k, M.size, 'não fecha:', lados.map((v) => v.length)); continue; }
  const my = (v) => v.filter((i) => Math.abs(pos.get(i)[2]) < 0.012).reduce((s, i, _, a) => s + pos.get(i)[1] / a.length, 0), up = my(lados[0]) > my(lados[1]) ? 0 : 1; lados[up].forEach((i) => LADO.set(i, 1)); lados[1 - up].forEach((i) => LADO.set(i, -1));
}
const cb = cantoB(LABIO);
{ const lado = (s) => [...anel(RB, LABIO)].filter((i) => (LADO.get(i) || s) === s).map((i) => pos.get(i)), up = lado(1), lo = lado(-1), em = (L, z) => { const s = L.slice().sort((a, b) => a[2] - b[2]); for (let i = 1; i < s.length; i++) if (z <= s[i][2]) return lerp(s[i - 1][1], s[i][1], clamp((z - s[i - 1][2]) / (s[i][2] - s[i - 1][2] || 1), 0, 1)); return s[s.length - 1][1]; };
  console.log('fresta dos lábios (mm):', [0, 0.006, 0.012, 0.018].map((z) => ((em(up, z) - em(lo, z)) * 1000).toFixed(2)).join(' '), 'canto', (cb.w * 1000).toFixed(1)); globalThis.fresta = (z) => (Math.abs(z) < cb.w ? em(up, z) - em(lo, z) : 0); }

// Mandíbula: peso que se espalha pela pele (1 no lábio de baixo e no queixo, 0 no de cima, no nariz e no pescoço).
{ const J = new Map(), fixo = new Map();
  for (const [i, p] of pos) { const r = ral(RB, i), c = canon(p); const t = Math.min(1, Math.abs(p[2]) / cb.w); if (r <= BORDA && r >= 9) fixo.set(i, LADO.get(i) < 0 ? 0.16 + 0.84 * Math.pow(1 - t * t, 0.42) : LADO.get(i) > 0 ? 0.16 * t ** 6 : 0.16); else if (r < 9) { if (LADO.has(i) && t < 0.9) fixo.set(i, LADO.get(i) < 0 ? 1 : 0); } else if (p[1] > -0.040 || c[0] < -0.012) fixo.set(i, 0); else if (p[1] < -0.128) fixo.set(i, 0); else if (p[0] > 0.045 && p[1] < -0.086 && p[1] > -0.112) fixo.set(i, 1); J.set(i, fixo.get(i) ?? 0.5); }
  for (let k = 0; k < 900; k++) for (const [i] of pos) if (!fixo.has(i)) { let s = 0, w = 0; const p = pos.get(i); for (const j of viz.get(i)) { const q = 1 / (tam(sub(p, pos.get(j))) + 1e-5); s += J.get(j) * q; w += q; } J.set(i, s / w); }
  for (const v of vs) if (v.i !== undefined) v.jaw = J.get(v.i);
}
for (const v of vs) if (v.t !== 'orelha') { const r = ral(RB, v.i); if (r <= 20 && r > 6 && LADO.get(v.i) < 0) v.p[1] += (fresta(v.p[2]) + 0.0002 * smooth(cb.w, 0.015, Math.abs(v.p[2]))) * (1 - smooth(13, 20, r)); }

// Pálpebras: quanto cada ponto gira em volta do globo para o olho fechar (+ a de cima, - a de baixo).
const ang = (p) => Math.atan2(p[1] - OLHO[1], p[0] - OLHO[0]), GIRO = 0.80; let maxA = 0;
RO.forEach((R, l) => {
  const s = l ? -1 : 1, M = anel(R, PALP).map((i) => pos.get(i)), zs = M.map((p) => p[2] * s), z0 = Math.min(...zs), z1 = Math.max(...zs), ya = M.find((p) => p[2] * s === z0), yb = M.find((p) => p[2] * s === z1), corda = (z) => lerp(ya[1], yb[1], (z - z0) / (z1 - z0));
  const lado = (c) => [ya, yb, ...M.filter((p) => p !== ya && p !== yb && (p[1] > corda(p[2] * s)) === c)].map((p) => [p[2] * s, ang(p)]).sort((a, b) => a[0] - b[0]), U = lado(true), L = lado(false), em = (T, z) => { if (z <= T[0][0] || z >= T[T.length - 1][0]) return null; for (let i = 1; i < T.length; i++) if (z <= T[i][0]) return lerp(T[i - 1][1], T[i][1], (z - T[i - 1][0]) / (T[i][0] - T[i - 1][0])); };
  if (!l) console.log('margem: distância ao globo (mm)', [PALP - 1, PALP, PALP + 1].map((k) => { const r = anel(R, k).map((i) => (tam(sub(pos.get(i), OLHO)) - RAIO) * 1000); return `anel ${k}: ${Math.min(...r).toFixed(2)} a ${Math.max(...r).toFixed(2)}`; }).join(' · '), 'abertura', ((Math.max(...M.map((p) => p[1])) - Math.min(...M.map((p) => p[1]))) * 1000).toFixed(1), 'largura', ((z1 - z0) * 1000).toFixed(1));
  for (const v of vs) {
    if (v.t !== 'pele' || !R.has(v.i)) continue; const k = R.get(v.i), z = clamp(v.p[2] * s, z0 + 1e-4, z1 - 1e-4), a = em(U, z), b = em(L, z), gap = Math.max(0, a - b), cima = v.p[1] > corda(z), fora = Math.max(0, z0 - v.p[2] * s, v.p[2] * s - z1), f = (k <= PALP ? 1 : 1 - smooth(0, cima ? 7.5 : 6, k - PALP)) * smooth(0.006, 0, fora);
    v.lid = (cima ? 0.84 * gap : -0.16 * gap) * f / GIRO; maxA = Math.max(maxA, gap);
  }
});
console.log('giro para fechar (rad):', maxA.toFixed(2));

// Pescoço: da borda da base até a gola, na superfície antiga.
const E1 = new Map(); for (const f of F) f.forEach((a, k) => { const b = f[(k + 1) % f.length]; E1.set(a + '_' + b, 1); });
{ const pai = new Map(cola.map(([a, b]) => [a, b])), raiz = (a) => { while (pai.has(a)) a = pai.get(a); return a; }, L = new Set(F.flatMap((f) => f.map((a, k) => raiz(a) + '_' + raiz(f[(k + 1) % f.length])))), prox = new Map(); for (const e of L) { const [a, b] = e.split('_').map(Number); if (!L.has(b + '_' + a) && vs[a].p[1] < -0.12) prox.set(a, b); }
  let a = [...prox.keys()][0]; const ini = a, B1 = []; do { B1.push(a); a = prox.get(a); } while (a !== ini && a !== undefined && B1.length < 400); console.log('borda do pescoço:', B1.length, a === ini ? 'fechada' : 'ABERTA'); let ant = B1; const N = 5;
  for (let j = 1; j <= N; j++) { const l = B1.map((i) => { const v = vs[i], g = Math.atan2(v.p[2], v.p[0] + 0.022), y = lerp(v.p[1], -0.215, j / N), h = raioTri(vTri, [-0.022, Math.max(-0.2149, y), 0], [Math.cos(g), 0, Math.sin(g)], 0.01, true), p = h ? [h.p[0], y, h.p[2]] : v.p; vs.push({ p, c: p.slice(), w: 1, t: 'pescoco', jaw: 0, lid: 0, ao: 1 }); return vs.length - 1; }); B1.forEach((_, i) => { const n = (i + 1) % B1.length; F.push([ant[n], ant[i], l[i], l[n]]); }); ant = l; }
}

// Por dentro dos lábios, o lugar canônico segue o lábio a que o ponto pertence: a expressão leva os dois lados juntos.
for (const v of vs) { const r = ral(RB, v.i), l = LADO.get(v.i); if (v.i === undefined || !l || r > LABIO || r < 3) continue; const ml = linhaBoca(v.c[2]), y = v.c[1] - ml, m = 0.0009 + 0.00012 * (LABIO - r); v.c = [Math.max(v.c[0], 0.072 + 0.0018 * r), ml + (l > 0 ? Math.max(y, m) : Math.min(y, -m)), v.c[2]]; }

// Orelha: a borda fica presa ao rosto; quanto mais longe dela, mais o controle do editor a move.
const solta = new Map(cola.filter(([a, b]) => vs[a].t === 'orelha' || vs[b].t === 'orelha').flatMap((p) => p).filter((n) => vs[n].t === 'orelha').map((n) => [n, 0])); { let l = [...solta.keys()]; while (l.length) { const q = new Set(); for (const f of F) if (f.some((i) => l.includes(i))) for (const i of f) if (vs[i].t === 'orelha' && !solta.has(i)) q.add(i); const d = solta.get(l[0]) + 1; q.forEach((i) => solta.set(i, d)); l = [...q]; } }

// Couro cabeludo e pescoço voltam à superfície antiga. LINHA: a do cabelo (face.js), por ângulo.
const LINHA = [[0, 0.0800], [0.34, 0.0790], [0.62, 0.0820], [0.82, 0.0740], [0.98, 0.0480], [1.10, 0.0180], [1.20, -0.0080], [1.34, -0.0120], [1.50, 0.0060], [1.72, 0.0170], [1.98, 0.0060], [2.18, -0.0260], [2.42, -0.0560], [2.75, -0.0680], [Math.PI, -0.0720]];
const linha = (b) => { let i = 0; while (i < LINHA.length - 2 && LINHA[i + 1][0] < b) i++; return lerp(LINHA[i][1], LINHA[i + 1][1], clamp((b - LINHA[i][0]) / (LINHA[i + 1][0] - LINHA[i][0]), 0, 1)); };
for (const v of vs) {
  if (v.t === 'boca') { v.h = v.c; continue; }
  const q = noVelho(v.c), t = vT[q.i]; v.u = [0, 1].map((k) => t.reduce((s, i, j) => s + uv(i)[k] * q.w[j], 0)); // (as colunas 0 e N são a mesma linha da nuca: gridIndex nunca as mistura)
  const c = v.c, b = Math.atan2(Math.abs(c[2]), c[0] + 0.004), dl = (c[1] - linha(b)) * 0.75, couro = smooth(-0.036, -0.011, dl), nuca = smooth(-0.103, -0.134, c[1]), atras = smooth(0.0, -0.045, c[0]) * smooth(-0.135, -0.05, c[1]) , m = v.t === 'orelha' ? 0 : Math.max(couro, nuca, atras);
  const face = ral(RB, v.i) <= LABIO ? 1 : smooth(0.030, 0.055, c[0]) * smooth(-0.10, -0.085, c[1]) * smooth(0.045, 0.03, c[1]) * smooth(0.055, 0.04, Math.abs(c[2])); // (perto do olho e da boca vale o molde, não o ponto mais perto)
  v.c = c.map((x, k) => lerp(q.p[k], x, face)); if (m > 0) v.p = v.p.map((x, k) => lerp(x, q.p[k], m)); v.h = v.t === 'orelha' ? [0, Math.min(clamp((1 - Eor(v.p)) * 2.2, 0, 1), (solta.get(vs.indexOf(v)) ?? 0) * 0.25), 0] : v.c;
}
for (const [a, b] of cola) vs[a].p = vs[b].p.slice(); // (as peças coladas não abrem)

// Olhos: uma calota por lado; h é a direção a partir do centro do globo.
const NA = 20, NR = 9; for (const s of [1, -1]) { const n0 = vs.length, C = [OLHO[0], OLHO[1], OLHO[2] * s]; for (let j = 0; j <= NR; j++) for (let k = 0; k < NA; k++) { const f = 1.18 * j / NR, g = 2 * Math.PI * k / NA, d = [Math.cos(f), Math.sin(f) * Math.sin(g), Math.sin(f) * Math.cos(g)], corn = 0.0011 * smooth(0.46, 0.0, f), p = som(C, d, RAIO + corn); vs.push({ p, c: canon(p), w: s > 0 ? 6 : 6.4, t: 'olho', h: d, u: [0.5, 0.5], jaw: 0, lid: 0, ao: 1 }); }
  for (let j = 0; j < NR; j++) for (let k = 0; k < NA; k++) { const a = n0 + j * NA + k, b = n0 + j * NA + (k + 1) % NA, c = a + NA, d = b + NA; F.push([b, d, c, a]); } }
// Dentes e língua. h: [o que é (1 língua, 2 dente de cima, 3 de baixo), ao longo da arcada (m), altura 0 a 1].
for (const [g, tipo] of [['helper-upper-teeth', 2], ['helper-lower-teeth', 3], ['helper-tongue', 1]]) { const m = new Map(), I = [...new Set(G[g].flat())], q = I.map(X), y0 = Math.min(...q.map((p) => p[1])), y1 = Math.max(...q.map((p) => p[1])); I.forEach((i, k) => { const p = q[k].slice(); p[0] += tipo === 1 ? -0.010 : 0.0035; p[2] *= 0.96; p[1] -= [0, 0.0135, 0.0055, 0.0045][tipo]; m.set(i, vs.length); vs.push({ p, c: canon(p), w: 7.4, t: 'dente', h: [tipo, Math.sign(p[2]) * Math.hypot(p[2], 0.6 * Math.max(0, 0.088 - p[0])), (p[1] - y0) / (y1 - y0)], u: [0.5, 0.5], jaw: tipo === 2 ? 0 : 1, lid: 0, ao: 1 }); }); for (const f of G[g]) F.push(f.map((i) => m.get(i))); }
for (const v of vs) if (!v.u) v.u = [0.5, 0.5];

// ---------- luz nos cantos ----------
const T = F.flatMap((f) => (f.length > 3 ? [[f[0], f[1], f[2]], [f[0], f[2], f[3]]] : [f])), N = vs.map(() => [0, 0, 0]), pai = new Map(cola); for (const t of T) { const n = cruz(sub(vs[t[1]].p, vs[t[0]].p), sub(vs[t[2]].p, vs[t[0]].p)); for (const i of t) { const r = pai.get(i) ?? i; N[r] = som(N[r], n); } } for (const [a, b] of cola) N[a] = N[b];
{ let c = 0, n = 0; T.forEach((t) => { const v = vs[t[0]]; if (v.t === 'pele' && v.p[0] > 0.05 && Math.abs(v.p[2]) < 0.02 && v.p[1] > 0.05) { n++; if (N[t[0]][0] > 0) c++; } }); console.log('normais para fora na testa:', c, 'de', n); }
const DIRS = Array.from({ length: 40 }, (_, i) => { const y = 1 - 2 * (i + 0.5) / 40, r = Math.sqrt(1 - y * y), a = i * 2.39996; return [r * Math.cos(a), y, r * Math.sin(a)]; }), CEL = 0.01, alvoT = T.map((t) => t.map((i) => vs[i].p)), cel = new Map();
alvoT.forEach((t, i) => { const m = [0, 1, 2].map((k) => Math.floor((t[0][k] + t[1][k] + t[2][k]) / 3 / CEL)).join(); (cel.get(m) || cel.set(m, []).get(m)).push(i); });
vs.forEach((v, i) => { if (v.t === 'pescoco' || v.t === 'dente') return; const n = un(N[i]), o = som(v.p, n, 0.0005), c = o.map((x) => Math.floor(x / CEL)), perto = []; for (let x = -2; x <= 2; x++) for (let y = -2; y <= 2; y++) for (let z = -2; z <= 2; z++) for (const j of cel.get([c[0] + x, c[1] + y, c[2] + z].join()) || []) perto.push(alvoT[j]); let s = 0, w = 0; for (const d of DIRS) { const k = dot(d, n); if (k < 0.05) continue; w += k; const h = raioTri(perto, o, d); if (h) s += k * smooth(0.030, 0.004, h.t); } v.ao = 1 - 0.85 * s / w; if (v.t === 'boca') { const r = ral(RB, v.i); v.ao = Math.max(v.ao, 0.15 + 0.60 * smooth(3, 9, r)); } if (v.t === 'pele') { const r = ral(RB, v.i); v.ao = lerp(v.ao, Math.max(v.ao, 0.78), smooth(19, 14, r)); } });

// ---------- do lugar antigo para o novo (barba em fios, malha de longe) ----------
const pele = T.filter((t) => t.every((i) => vs[i].w === 1)), acha = buscador(vs.map((v) => v.c), pele), MN = 40, desl = []; for (let j = 0; j <= MN; j++) for (let i = 0; i <= MN; i++) { const t = j / MN, u = i / MN; let a = 0, b = V.R - 1; while (b - a > 1) { const m = (a + b) >> 1; if (V.T[m] <= t) a = m; else b = m; } const fv = clamp((t - V.T[a]) / (V.T[a + 1] - V.T[a]), 0, 1), fu = u * V.N, k = Math.min(V.N - 1, Math.floor(fu)), fx = fu - k, q = (jj, kk) => vP[jj * V.W + kk], c = [0, 1, 2].map((x) => lerp(lerp(q(a, k)[x], q(a, k + 1)[x], fx), lerp(q(a + 1, k)[x], q(a + 1, k + 1)[x], fx), fv)), h = acha(c), p = [0, 1, 2].map((x) => pele[h.i].reduce((s, vi, z) => s + vs[vi].p[x] * h.w[z], 0)); desl.push(...sub(p, c)); }

// ---------- sai ----------
// A nuca é onde a textura dá a volta: quem tem um pé de cada lado ganha um ponto com u + 1.
{ const dup = new Map(); F.forEach((f, n) => { const us = f.map((i) => vs[i].u[0]); if (vs[f[0]].w !== 1 || Math.max(...us) - Math.min(...us) < 0.5) return; F[n] = f.map((i) => { if (vs[i].u[0] > 0.5) return i; if (!dup.has(i)) { dup.set(i, vs.length); cola.push([vs.length, pai.get(i) ?? i]); vs.push({ ...vs[i], u: [vs[i].u[0] + 1, vs[i].u[1]] }); } return dup.get(i); }); }); console.log('nuca:', dup.size, 'pontos dobrados'); }
const b64 = (A2) => Buffer.from(A2.buffer, A2.byteOffset, A2.byteLength).toString('base64'), i16 = (l, e) => b64(Int16Array.from(l, (v) => Math.round(clamp(v * e, -32767, 32767))));
const Q = F.map((f) => (f.length > 3 ? f : [f[0], f[1], f[2], f[2]]));
fs.writeFileSync(new URL('../../src/render/anim/body/anatomia/cabeca-dados.js', import.meta.url), `// Gerado por tools/anatomia/rosto.mjs a partir da base do MakeHuman (malha e alvos: CC0 1.0).
// Não editar à mão. p: posição; c: lugar canônico (head.js); h: o que o sombreador lê (headP); u: textura; w: [mandíbula, pálpebra, luz]; q: quadriláteros; cola: pontos repetidos; desl: do canônico para o novo.
export const OLHO = ${JSON.stringify(OLHO.map((v) => +v.toFixed(5)))}, GIRO = ${GIRO};
export const CABECA = { n: ${vs.length}, mn: ${MN},
  p: '${i16(vs.flatMap((v) => v.p), 1e5)}',
  c: '${i16(vs.flatMap((v) => v.c), 1e5)}',
  h: '${i16(vs.flatMap((v) => (v.w === 1 || v.w === 7 ? [] : v.w > 7 ? [v.h[0] * 0.1, v.h[1] * 5, v.h[2] * 0.3] : v.h.map((x) => x * 0.3))), 1e5)}',
  t: '${b64(Uint8Array.from(vs, (v) => Math.round(v.w * 10)))}',
  u: '${b64(Uint16Array.from(vs.flatMap((v) => [Math.round(v.u[0] * 30000), Math.round(v.u[1] * 30000)])))}',
  w: '${b64(Uint8Array.from(vs.flatMap((v) => [Math.round(clamp(v.jaw, 0, 1) * 255), Math.round(128 + clamp(v.lid, -1, 1) * 127), Math.round(clamp(v.ao, 0, 1) * 255)])))}',
  q: '${b64(Uint16Array.from(Q.flat()))}',
  cola: '${b64(Uint16Array.from(cola.flat()))}',
  desl: '${i16(desl, 1e6)}' };
`);
console.log('cabeça', vs.length, 'pontos', T.length, 'triângulos', (fs.statSync(new URL('../../src/render/anim/body/anatomia/cabeca-dados.js', import.meta.url)).size / 1024).toFixed(0) + ' KB', 'maior deslocamento', (Math.max(...desl.map(Math.abs)) * 1000).toFixed(1) + ' mm');
if (process.argv[2]) { const cor = (v) => v.w >= 7 ? [0.7, 0.3, 0.3] : v.w >= 6 ? [0.9, 0.9, 0.9] : v.w === 3 ? [0.8, 0.5, 0.4] : [0.55, 0.38, 0.28].map((x) => x * (0.3 + 0.7 * v.ao)); const so = (f) => T.filter((t) => t.every((i) => f(vs[i]))).flat(), COR = [[1, 1, 1], [0.9, 0.3, 0.3], [0.9, 0.9, 0.8], [0.5, 0.7, 0.9]]; fs.writeFileSync(process.argv[2], JSON.stringify({ dentes: [{ p: vs.flatMap((v) => v.p), t: so((v) => v.w > 7), ln: [], c: vs.flatMap((v) => (v.w > 7 ? COR[v.h[0]] : [1, 1, 1])) }], parede: [{ p: vs.flatMap((v) => v.p), t: so((v) => v.w === 7), ln: [], c: vs.flatMap((v) => [v.jaw, 0.3, 0.3]) }], novo: [{ p: vs.flatMap((v) => v.p), t: T.flat(), ln: [], c: vs.flatMap(cor) }], canon: [{ p: vs.flatMap((v) => v.c), t: T.filter((t) => t.every((i) => vs[i].w === 1)).flat(), ln: Q.filter((f) => f.every((i) => vs[i].w === 1)).flatMap((f) => f.flatMap((a, k) => [a, f[(k + 1) % 4]])), c: vs.flatMap(cor) }], peso: [{ p: vs.flatMap((v) => v.p), t: T.flat(), ln: [], c: vs.flatMap((v) => [v.jaw, Math.max(0, v.lid), Math.max(0, -v.lid) * 4]) }] })); }

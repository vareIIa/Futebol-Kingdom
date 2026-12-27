// Chuteira de cada pé, fora da malha do corpo. Por cena: uma malha instanciada por modelo
// para quem está perto e uma só para todos os que estão longe, que também faz a sombra de
// todo mundo. Cada boneco é uma instância com os dois pés, as cores dele, a sujeira e a
// dobra da ponta. As matrizes são lidas dos tornozelos logo antes de desenhar, então a
// chuteira nunca fica um quadro atrás da perna; quem saiu da cena sai da lista ali mesmo.
//
//   calcado/forma.js    — fôrma: cabedal, sola, língua e ilhoses como superfícies
//   calcado/malha.js    — malhas dos três níveis (vitrine, perto, longe)
//   calcado/pintura.js  — folha de zonas e relevo de cada modelo
//   calcado/material.js — sombreador (pose, cor, vincos, brilho, sombra)
//   calcado/pisada.js   — ponta que dobra no chão; canela, tornozelo, joelho e cotovelo
import * as THREE from 'three';
import { lum } from '../../../data/crests.js';
import { malha, malhaLonge } from './calcado/malha.js';
import { folha, folhaLonge } from './calcado/pintura.js';
import { material, materialLonge, materialSombra } from './calcado/material.js';

const NF = 44, VAGAS = 32; // números por boneco; bonecos por cena (cresce se precisar)
const ATRIB = ['iE0', 'iE1', 'iE2', 'iD0', 'iD1', 'iD2', 'iGE', 'iGD', 'iC0', 'iC1', 'iC2'];
const malhas = new Map(), _c = new THREE.Color();
function* daMalha(m, fina) { const k = m + (fina ? 'v' : 'p'); let g = malhas.get(k); if (!g) { g = yield* malha(m, fina); malhas.set(k, g); } return g; }
const todo = (passos) => { for (;;) { const r = passos.next(); if (r.done) return r.value; } };

// Só a malha e a folha do modelo, aos pedaços: para a troca caber na folga dos quadros.
// (Na foto pequena vale a de longe, que não conhece os calçados de rua, do modelo 6 em diante.)
const pequena = (modelo, hero) => hero === 1 && modelo < 6;
export function* prepara(modelo, hero) { if (pequena(modelo, hero)) return; yield* folha(modelo); yield* daMalha(modelo, hero > 1); }

function grupo(cena, dados, mat, nome) {
  const g = new THREE.InstancedBufferGeometry(), at = (n, a, c) => g.setAttribute(n, new THREE.BufferAttribute(a, c));
  at('position', dados.P, 3); at('normal', dados.N, 3); at('uv', dados.UV, 2); at('calc', dados.K, 4); g.setIndex(new THREE.BufferAttribute(dados.I, 1));
  const G = { g, mat, buf: null, n: 0, extra: 0, frio: 2, mesh: new THREE.Mesh(g, mat) };
  vagas(G, VAGAS);
  G.mesh.frustumCulled = false; G.mesh.matrixAutoUpdate = false; G.mesh.name = nome;
  cena.add(G.mesh); return G;
}
function vagas(G, n) {
  const velho = G.buf; G.buf = new THREE.InstancedInterleavedBuffer(new Float32Array(n * NF), NF); G.buf.setUsage(THREE.DynamicDrawUsage);
  if (velho) G.buf.array.set(velho.array);
  ATRIB.forEach((k, i) => G.g.setAttribute(k, new THREE.InterleavedBufferAttribute(G.buf, 4, i * 4)));
}
function armario(cena) {
  let A = cena.userData.calcado;
  if (A) return A;
  A = cena.userData.calcado = { cena, donos: [], perto: new Map(), sombra: materialSombra(), longe: null, fim: 0 };
  const L = A.longe = grupo(cena, malhas.get('l') || malhas.set('l', malhaLonge()).get('l'), materialLonge(folhaLonge()), 'chuteiras de longe');
  L.mesh.castShadow = true; L.mesh.customDepthMaterial = A.sombra;
  // Os que estão perto vêm depois dos de longe no mesmo buffer e só entram na sombra.
  L.mesh.onBeforeShadow = () => { L.g.instanceCount = L.n + L.extra; }; L.mesh.onAfterShadow = () => { L.g.instanceCount = L.n; };
  const antes = cena.onBeforeRender;
  cena.onBeforeRender = function (...a) { if (antes) antes.apply(this, a); arruma(A); };
  return A;
}
function doModelo(A, m, fina) {
  const k = m + (fina ? 'v' : 'p'); let G = A.perto.get(k);
  if (!G) {
    A.perto.set(k, (G = grupo(A.cena, todo(daMalha(m, fina)), material(todo(folha(m))), `chuteiras de perto ${k}`)));
    if (fina) { G.mesh.castShadow = true; G.mesh.customDepthMaterial = A.sombra; } // a vitrine faz a própria sombra
  }
  return G;
}

function poe(G, i, d) { if ((i + 1) * NF > G.buf.array.length) vagas(G, (i + 1) * 2); G.buf.array.set(d, i * NF); }
// Antes de desenhar: lê os tornozelos e reparte os bonecos entre as malhas.
function arruma(A) {
  const L = A.longe, D = A.donos; L.n = L.extra = 0; for (const G of A.perto.values()) G.n = 0;
  let k = 0;
  for (let i = 0; i < D.length; i++) { const v = D[i]; if (v.root.parent === A.cena) D[k++] = v; else v.bodyState.calcado.A = null; }
  D.length = k;
  for (let volta = 0; volta < 2; volta++) for (let i = 0; i < k; i++) { // primeiro os de longe
    const v = D[i], st = v.bodyState, C = st.calcado, longe = st.lod === 1 || pequena(C.m, st.hero);
    if (!v.root.visible || longe === (volta === 1)) continue;
    const d = C.d;
    if (longe) { linhas(v.legL.ankle, d, 0); linhas(v.legR.ankle, d, 12); poe(L, L.n++, d); continue; }
    linhas(v.legL.ankle, d, 0); linhas(v.legR.ankle, d, 12); poe(C.G, C.G.n++, d);
    if (!C.G.mesh.castShadow) poe(L, L.n + L.extra++, d);
  }
  fecha(L); for (const G of A.perto.values()) fecha(G);
}
function linhas(o, d, k) { const e = o.matrixWorld.elements; for (let r = 0; r < 3; r++) { d[k++] = e[r]; d[k++] = e[4 + r]; d[k++] = e[8 + r]; d[k++] = e[12 + r]; } }
function fecha(G) {
  const n = G.n + G.extra; G.g.instanceCount = G.n;
  // Os primeiros quadros passam mesmo vazios: o programa e a folha sobem no carregamento, não no lance.
  G.mesh.visible = n > 0 || G.frio > 0; if (G.frio > 0) G.frio--;
  if (n) { G.buf.clearUpdateRanges(); G.buf.addUpdateRange(0, n * NF); G.buf.needsUpdate = true; }
}

// Escolhe a chuteira do boneco (nasceu, ou trocou de aparência).
export function calca(v, st) {
  const L = st.look, C = st.calcado || (st.calcado = { d: new Float32Array(NF), A: null, G: null, m: -1, suja: 0, apoio: [0, 0] }), d = C.d;
  const cor = (h, k) => { _c.setHex(h); d[k] = _c.r; d[k + 1] = _c.g; d[k + 2] = _c.b; };
  C.m = L.bootDesign | 0; cor(L.boot, 32); cor(L.bootAccent, 36); cor(L.sole, 40); d[39] = C.m; d[43] = lum(L.boot) > 0.6 ? 0.022 : 0.80;
  todo(prepara(C.m, st.hero));
  if (C.m === 9) d[43] = 0.02; else if (C.m > 5) d[43] = 0.80; // cadarço de rua: branco; no sapato, preto
  if (C.A) C.G = pequena(C.m, st.hero) ? null : doModelo(C.A, C.m, st.hero > 1);
}

// Depois da pose (e de calcado/pisada.js, que deixa em d a dobra da ponta e a da canela).
export function segue(v, st, dt) {
  const cena = v.root.parent, C = st.calcado; if (!cena || !cena.isScene) return;
  if (!C.A || C.A.cena !== cena) {
    const A = C.A = armario(cena); clearTimeout(A.fim); if (!A.donos.includes(v)) A.donos.push(v);
    C.G = pequena(C.m, st.hero) ? null : doModelo(A, C.m, st.hero > 1);
  }
  // Quem corre pisa barro; carrinho e queda sujam de vez.
  const p = v.p; if (dt > 0 && p && !st.hero) C.suja = Math.min(0.4, C.suja + dt * 0.00022 * Math.min(8, Math.hypot(p.vx || 0, p.vz || 0)));
  C.d[35] = Math.max(C.suja, st.dirt);
}

export function descalca(v, st) {
  const C = st.calcado, A = C && C.A; if (!A) return;
  const i = A.donos.indexOf(v); if (i >= 0) A.donos.splice(i, 1);
  C.A = null;
  // Vitrine vazia: devolve a memória com folga (trocar de boneco esvazia por um instante).
  if (!A.donos.length) { clearTimeout(A.fim); A.fim = setTimeout(() => { if (!A.donos.length) solta(A); }, 6000); }
}
function solta(A) {
  for (const G of [A.longe, ...A.perto.values()]) { A.cena.remove(G.mesh); G.g.dispose(); G.mat.dispose(); }
  A.sombra.dispose(); A.perto.clear(); delete A.cena.userData.calcado;
}

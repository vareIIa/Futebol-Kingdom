// Oficina: do modelo cinza da IA para o modelo do jogo.
//
//   abre(nome)        lê o bruto, põe em metros, no chão e de frente (z+), mede relevo e luz ambiente
//   regioes(nome)     separa pele, camisa, metal... pelas marcas da receita (receitas.js)
//   vista(nome, ...)  desenho em escala, com régua, para marcar pontos e conferir
//   pronto(nome)      reduz em níveis e devolve o arquivo do jogo; grava(nome) põe em assets/modelos
import * as THREE from 'three';
import * as malha from './malha.js';
import { luzAmbiente } from './luz.js';
import { RECEITAS } from './receitas.js';
import { aperta, dobraNormal, escreve } from '../../src/render/modelos/arquivo.js';
import { monta } from '../../src/render/modelos/index.js';
import { le } from '../../src/render/modelos/arquivo.js';
import { OSSOS } from '../../src/render/modelos/pose.js';

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.setPixelRatio(1); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const cache = new Map();

async function bruto(origem) {
  const b = await (await fetch(`../../modelos/bruto/${origem}.bin`)).arrayBuffer(), [n, m] = new Uint32Array(b, 0, 2);
  return { P: new Float32Array(b.slice(8, 8 + n * 12)), I: new Uint32Array(b.slice(8 + n * 12, 8 + n * 12 + m * 12)) };
}

// Põe em metros: alto (altura) ou largo (largura em x); gira em graus; base em y = 0, centro em x e z.
function assenta(M, { alto, largo, gira = 0 }) {
  const { P } = M, a = (gira * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  for (let i = 0; i < P.length; i += 3) { const x = P[i] * c + P[i + 2] * s, z = P[i + 2] * c - P[i] * s; P[i] = x; P[i + 2] = z; for (let d = 0; d < 3; d++) { mn[d] = Math.min(mn[d], P[i + d]); mx[d] = Math.max(mx[d], P[i + d]); } }
  const e = largo ? largo / (mx[0] - mn[0]) : alto / (mx[1] - mn[1]), o = [(mn[0] + mx[0]) / 2, mn[1], (mn[2] + mx[2]) / 2];
  for (let i = 0; i < P.length; i++) P[i] = (P[i] - o[i % 3]) * e;
  return M;
}

export async function abre(nome) {
  if (cache.has(nome)) return cache.get(nome);
  const r = RECEITAS[nome]; if (!r) throw new Error('sem receita: ' + nome);
  let M = assenta(await bruto(r.origem), r);
  // Malha enorme (a taça, 1,5 milhão): primeiro cai para um tamanho de trabalho, sem perda à vista.
  if (M.I.length / 3 > (r.trabalho || 160000)) M = malha.reduz(M, r.trabalho || 160000);
  for (const f of r.cortes || []) M = malha.corta(M, f);
  const N = malha.normais(M), viz = malha.vizinhos(M);
  const o = { nome, r, M, N, viz, m: M.I.length / 3, n: M.P.length / 3 };
  o.luz = luzAmbiente(renderer, M, N, r.luz); o.fino = malha.relevo(M, N, viz, 4, r.fino || 0.0012); o.largo = malha.relevo(M, N, viz, 40, r.grosso || 0.006);
  cache.set(nome, o); return o;
}

// ---------- regiões ----------
export async function regioes(nome) {
  const o = await abre(nome), { r, M } = o; if (o.R) return o;
  const nomes = r.regioes.map((q) => q.nome), S = [], erros = [];
  r.regioes.forEach((q, i) => {
    for (const s of q.marcas || []) {
      const [lado, u, v, fundo, so] = s, t = malha.acerta(M, lado, u, v, fundo); if (t < 0) erros.push(`${q.nome}: ${s} não acertou`); else S.push([t, i]);
      if (r.espelho && !so && Math.abs(u) > 1e-6 && lado !== 'd' && lado !== 'e') { const t2 = malha.acerta(M, lado, -u, v, fundo); if (t2 >= 0) S.push([t2, i]); }
      if (r.espelho && !so && (lado === 'd' || lado === 'e')) { const t2 = malha.acerta(M, lado === 'd' ? 'e' : 'd', -u, v, fundo); if (t2 >= 0) S.push([t2, i]); }
    }
  });
  o.R = malha.regioes(M, S, r.corte || {}); o.sementes = S;
  // Refaz só um pedaço (o pulso): sementes por conta dos dois lados e os vincos do modelo decidem o meio.
  for (const q of r.refaz || []) {
    const C = new Float32Array(o.m * 3); for (let t = 0; t < o.m; t++) for (let k = 0; k < 3; k++) for (let d = 0; d < 3; d++) C[t * 3 + d] += M.P[M.I[t * 3 + k] * 3 + d] / 3;
    const S2 = [], dentro = new Uint8Array(o.m); for (let t = 0; t < o.m; t++) { const c = [C[t * 3], C[t * 3 + 1], C[t * 3 + 2]]; if (!q.onde(...c)) { S2.push([t, o.R[t]]); continue; } dentro[t] = 1; for (const [nome, conta] of q.sementes) if (conta(...c)) { S2.push([t, nomes.indexOf(nome)]); break; } }
    if (q.raios) { const perto = []; for (let t = 0; t < o.m; t++) if (dentro[t]) perto.push(t); for (const [nome, a, b] of q.raios()) { const t = malha.raio(M, a, b, perto); if (t >= 0) S2.push([t, nomes.indexOf(nome)]); } }
    const R2 = malha.regioes(M, S2, q.corte); for (let t = 0; t < o.m; t++) if (dentro[t]) o.R[t] = R2[t];
  }
  // Ajustes: triângulos de uma região que cumprem uma conta passam para outra.
  for (const [de, para, conta] of r.ajustes || []) {
    const a = de === '*' ? -1 : nomes.indexOf(de), b = nomes.indexOf(para); if (b < 0) { erros.push('ajuste sem região: ' + para); continue; }
    for (let t = 0; t < o.m; t++) if (a < 0 || o.R[t] === a) { const c = [0, 0, 0], q = [0, 0, 0]; for (let k = 0; k < 3; k++) { const v = M.I[t * 3 + k] * 3; for (let d = 0; d < 3; d++) { c[d] += M.P[v + d] / 3; q[d] += o.N[v + d] / 3; } } if (conta(c[0], c[1], c[2], q[0], q[1], q[2])) o.R[t] = b; }
  }
  if (r.ajustes) o.R = malha.alisaBorda(M, o.R, 8);
  o.erros = erros; return o;
}

// ---------- ver ----------
const CORES = [0xe6b896, 0x3f7fd0, 0x7a4a2a, 0x46536b, 0xd9d9d9, 0xc94f4f, 0x3f9f5f, 0xe0b040, 0x8a5fc0, 0x40b0b0, 0xe080b0, 0x90a040, 0x606060, 0xf07030, 0x2050a0, 0xa0e0a0];
const cena = new THREE.Scene(); cena.background = new THREE.Color(0x8d949c);
const sol = new THREE.DirectionalLight(0xfff4e6, 2.4), contra = new THREE.DirectionalLight(0xdfe8ff, 1.1), hemi = new THREE.HemisphereLight(0xe8eef8, 0x7a726a, 1.3); cena.add(sol, sol.target, contra, hemi);
const cinza = new THREE.MeshStandardMaterial({ color: 0xbfc2c6, roughness: 0.7 }), pintada = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 });

export function geometria(o, cor) {
  const { P, I } = o.M;
  if (cor === 'regioes') {
    const g = new THREE.BufferGeometry(), Q = new Float32Array(I.length * 3), N = new Float32Array(I.length * 3), C = new Float32Array(I.length * 3), k = new THREE.Color();
    for (let c = 0; c < I.length; c++) { k.setHex(o.R[(c / 3) | 0] === 255 ? 0xff00ff : CORES[o.R[(c / 3) | 0] % 16]); for (let d = 0; d < 3; d++) { Q[c * 3 + d] = P[I[c] * 3 + d]; N[c * 3 + d] = o.N[I[c] * 3 + d]; } C[c * 3] = k.r; C[c * 3 + 1] = k.g; C[c * 3 + 2] = k.b; }
    g.setAttribute('position', new THREE.BufferAttribute(Q, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); return g;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(o.N, 3)); g.setIndex(new THREE.BufferAttribute(I, 1));
  if (cor) { const A = o[cor], C = new Float32Array(P.length); for (let i = 0; i < A.length; i++) { const v = cor === 'luz' ? A[i] : 0.5 + 0.5 * A[i]; C[i * 3] = C[i * 3 + 1] = C[i * 3 + 2] = v * v; } g.setAttribute('color', new THREE.BufferAttribute(C, 3)); }
  return g;
}

// Desenho em escala com régua. lado: f t e d c b. area: [u0, v0, u1, v1] em metros.
export async function vista(nome, lado = 'f', area = null, modo = 'cinza', px = 420, passo = 0.1) {
  const o = modo === 'regioes' ? await regioes(nome) : await abre(nome), [U, V, W] = malha.LADOS[lado].map((v) => new THREE.Vector3(...v)), { P } = o.M;
  if (!area) { area = [1e9, 1e9, -1e9, -1e9]; for (let i = 0; i < P.length; i += 3) { const u = P[i] * U.x + P[i + 1] * U.y + P[i + 2] * U.z, v = P[i] * V.x + P[i + 1] * V.y + P[i + 2] * V.z; area[0] = Math.min(area[0], u); area[1] = Math.min(area[1], v); area[2] = Math.max(area[2], u); area[3] = Math.max(area[3], v); } area = [area[0] - 0.02, area[1] - 0.02, area[2] + 0.02, area[3] + 0.02]; }
  const [u0, v0, u1, v1] = area, w = Math.round((px * (u1 - u0)) / (v1 - v0)), h = px, c = U.clone().multiplyScalar((u0 + u1) / 2).addScaledVector(V, (v0 + v1) / 2);
  const cam = new THREE.OrthographicCamera((u0 - u1) / 2, (u1 - u0) / 2, (v1 - v0) / 2, (v0 - v1) / 2, 0.01, 40); cam.up.copy(V); cam.position.copy(c).addScaledVector(W, 20); cam.lookAt(c);
  sol.position.copy(c).addScaledVector(W, 6).addScaledVector(V, 5).addScaledVector(U, -4); sol.target.position.copy(c); contra.position.copy(c).addScaledVector(W, 2).addScaledVector(U, 6);
  const m = new THREE.Mesh(geometria(o, modo === 'cinza' ? null : modo), modo === 'cinza' ? cinza : modo === 'regioes' ? pintada : new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })); cena.add(m);
  renderer.setSize(w, h); renderer.render(cena, cam); cena.remove(m); m.geometry.dispose();
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'); g.drawImage(renderer.domElement, 0, 0);
  g.font = '10px system-ui'; g.lineWidth = 1;
  for (let k = Math.ceil(u0 / passo); k * passo <= u1; k++) { const x = ((k * passo - u0) / (u1 - u0)) * w; g.strokeStyle = k ? 'rgba(0,0,0,.18)' : 'rgba(200,0,0,.5)'; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); g.fillStyle = '#103'; g.fillText((k * passo).toFixed(passo < 0.1 ? 2 : 1), x + 1, h - 2); }
  for (let k = Math.ceil(v0 / passo); k * passo <= v1; k++) { const y = h - ((k * passo - v0) / (v1 - v0)) * h; g.strokeStyle = 'rgba(0,0,0,.18)'; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); g.fillStyle = '#103'; g.fillText((k * passo).toFixed(passo < 0.1 ? 2 : 1), 1, y - 1); }
  g.fillStyle = 'rgba(0,0,0,.6)'; const t = `${nome} ${lado} ${modo}`; g.fillRect(0, 0, g.measureText(t).width + 6, 13); g.fillStyle = '#fff'; g.fillText(t, 3, 10);
  return cv;
}

// Junta desenhos numa folha só, na tela.
export function folha(l) {
  const f = document.getElementById('f'), W = 1280; let x = 0, y = 0, alto = 0; const pos = [];
  for (const c of l) { if (x + c.width > W && x) { x = 0; y += alto; alto = 0; } pos.push([c, x, y]); x += c.width; alto = Math.max(alto, c.height); }
  f.width = W; f.height = y + alto; const g = f.getContext('2d'); g.fillStyle = '#1b1f27'; g.fillRect(0, 0, W, f.height); for (const [c, a, b] of pos) g.drawImage(c, a, b);
  document.title = 'pronto'; return [W, y + alto];
}

// ---------- esqueleto ----------
// Juntas da receita (de frente) ganham o z do meio da malha; o peso nasce de quem está mais perto
// de cada osso andando pela superfície (a manga não puxa a costela) e é espalhado aos poucos.
export async function esqueleto(nome) {
  const o = await regioes(nome); if (o.esq) return o.esq; const { M, r } = o, { P } = M, J = r.ossos;
  const meioZ = ([x, y], lado) => { const a = malha.acerta(M, 'f', x, y), b = malha.acerta(M, 't', -x, y), z = (t) => (P[M.I[t * 3] * 3 + 2] + P[M.I[t * 3 + 1] * 3 + 2] + P[M.I[t * 3 + 2] * 3 + 2]) / 3; return a >= 0 && b >= 0 ? (z(a) + z(b)) / 2 : 0; };
  const ossos = OSSOS.map(({ nome: n, pai, junta, lado = 1 }) => { const [x, y] = J[junta]; return { nome: n, pai, p: [x * lado, y, junta === 'topo' ? 0 : meioZ([x * lado, y])] }; });
  const pos = Object.fromEntries(ossos.map((q) => [q.nome, q.p])), S = [], idx = Object.fromEntries(ossos.map((q, i) => [q.nome, i]));
  // Vistos de cima (c) e de baixo (b), y é o z do ponto e alto, a altura do osso: nada de acertar o ombro querendo o pé.
  const semeia = (x, y, i, lados = 'ft', alto = 0) => { for (const l of lados) { const t = l === 'c' ? malha.acerta(M, l, x, -y, alto + 0.12) : l === 'b' ? malha.acerta(M, l, x, y, 0.12 - alto) : malha.acerta(M, l, l === 't' ? -x : x, y); if (t >= 0) S.push([t, i]); } };
  for (const s of [1, -1]) {
    const L = s > 0 ? 'E' : 'D', liga = (a, b, i, tt = [0.22, 0.4, 0.6, 0.78]) => { for (const t of tt) { const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, z = a[2] + (b[2] - a[2]) * t; semeia(x, y, i); if (Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1])) semeia(x, z, i, 'cb', y); } };
    const f = [J.dedos[0] * s, J.dedos[1], pos['mao' + L][2]]; liga(pos['braco' + L], pos['anteb' + L], idx['braco' + L]); liga(pos['anteb' + L], pos['mao' + L], idx['anteb' + L]); liga(pos['mao' + L], f, idx['mao' + L], [0.25, 0.5, 0.75, 0.95]);
    liga(pos['coxa' + L], pos['perna' + L], idx['coxa' + L], [0.24, 0.4, 0.6, 0.8]); liga(pos['perna' + L], pos['pe' + L], idx['perna' + L], [0.2, 0.4, 0.6, 0.8]);
    const [px, , pz] = pos['pe' + L]; for (const z of [0.12, 0.07, 0.02]) semeia(px + s * 0.01, pz + z, idx['pe' + L], 'cb', 0.06); semeia(px, 0.04, idx['pe' + L]);
    const b = pos['braco' + L]; semeia(b[0] * 0.55, b[1] + 0.03, idx['clav' + L]); semeia(b[0] * 0.75, b[1] + 0.02, idx['clav' + L]);
    for (const [n, x] of [['quadril', 0.09], ['coluna', 0.05], ['coluna', 0.11], ['peito', 0.05], ['peito', 0.11]]) semeia(s * x, pos[n][1] + (n === 'peito' ? 0.03 : 0.0), idx[n]);
    semeia(s * 0.05, (pos.peito[1] + pos.pescoco[1]) / 2, idx.peito); semeia(s * 0.05, pos.cabeca[1] + 0.05, idx.cabeca); semeia(s * 0.05, pos.cabeca[1] + 0.12, idx.cabeca);
  }
  semeia(0, pos.quadril[1] - 0.02, idx.quadril); semeia(0, pos.coluna[1], idx.coluna); semeia(0, pos.peito[1], idx.peito); semeia(0, (pos.peito[1] + pos.pescoco[1]) / 2, idx.peito); semeia(0, pos.pescoco[1], idx.pescoco); semeia(0, pos.cabeca[1] + 0.02, idx.cabeca); semeia(0, pos.cabeca[1] + 0.1, idx.cabeca); semeia(0, 0, idx.cabeca, 'c', J.topo[1]);
  const B = malha.regioes(M, S, { fundo: 4, quina: 0.5 }), b = ossos.length, n = o.n, nomes = r.regioes.map((q) => q.nome); let W = new Float32Array(n * b);
  for (let t = 0; t < o.m; t++) { const g = nomes[o.R[t]]; let q = B[t]; if (g === 'cabelo' || g === 'barba') { const y = P[M.I[t * 3] * 3 + 1]; q = y > pos.pescoco[1] + 0.02 ? idx.cabeca : idx.peito; } for (let k = 0; k < 3; k++) W[M.I[t * 3 + k] * b + q] += 1; }
  const soma = (A) => { for (let i = 0; i < n; i++) { let s = 0; for (let k = 0; k < b; k++) s += A[i * b + k]; for (let k = 0; k < b; k++) A[i * b + k] /= s || 1; } }; soma(W);
  W = malha.alisa(o.viz, W, b, r.espalha || 45, 0.6);
  return (o.esq = { ossos, W });
}

// ---------- o modelo do jogo ----------
// Um nível: a malha reduzida (faces: null = inteira), com material, luz e relevo por ponto.
export async function nivel(nome, alvo) {
  const o = await regioes(nome), { M, r } = o, E = r.ossos ? await esqueleto(nome) : null, b = E ? E.ossos.length : 0, da = 3 + b, A = new Float32Array(o.n * da);
  for (let i = 0; i < o.n; i++) { A[i * da] = o.luz[i]; A[i * da + 1] = o.fino[i]; A[i * da + 2] = o.largo[i]; for (let k = 0; k < b; k++) A[i * da + 3 + k] = E.W[i * b + k]; }
  let q = { P: M.P, I: M.I, R: o.R, A };
  if (alvo && alvo < o.m) { const peso = r.peso ? new Float32Array(o.m) : null; if (peso) for (let t = 0; t < o.m; t++) { const a = M.I[t * 3] * 3; peso[t] = r.peso(M.P[a], M.P[a + 1], M.P[a + 2], r.regioes[o.R[t]].nome); } q = malha.reduz(M, alvo, { R: o.R, A, dimA: da, peso, regula: r.regula || 0 }); }
  const f = malha.fecha(q, { R: q.R, A: q.A, dimA: da, limite: Math.cos(((r.quina || 50) * Math.PI) / 180) }), n = f.P.length / 3, D = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { D[i * 4] = f.R[i]; D[i * 4 + 1] = Math.round(Math.max(0, Math.min(1, f.A[i * da])) * 255); D[i * 4 + 2] = Math.round((f.A[i * da + 1] * 0.5 + 0.5) * 255); D[i * 4 + 3] = Math.round((f.A[i * da + 2] * 0.5 + 0.5) * 255); }
  // Até quatro ossos por ponto.
  let J, W; if (b) { J = new Uint8Array(n * 4); W = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { const q = []; for (let k = 0; k < b; k++) q.push([f.A[i * da + 3 + k], k]); q.sort((x, y) => y[0] - x[0]); const s = q[0][0] + q[1][0] + q[2][0] + q[3][0] || 1; let resto = 255; for (let k = 3; k >= 0; k--) { const w = k ? Math.round((q[k][0] / s) * 255) : resto; W[i * 4 + k] = w; J[i * 4 + k] = w ? q[k][1] : 0; resto -= w; } } }
  return { ...f, D, J, W, faces: f.I.length / 3 };
}
export async function pronto(nome) {
  const r = RECEITAS[nome], niveis = [];
  for (const a of r.niveis) { const f = await nivel(nome, a), P = aperta(f.P); niveis.push({ P, N: dobraNormal(f.N), D: f.D, ...(f.J ? { J: f.J, W: f.W } : {}), I: f.P.length / 3 < 65536 ? Uint16Array.from(f.I) : f.I }); }
  const dados = { nome, mats: r.regioes.map(({ marcas, ...q }) => q), niveis, ...(r.pintura ? { pintura: r.pintura } : {}), ...(r.ossos ? { ossos: (await esqueleto(nome)).ossos } : {}), ...(r.extra ? await r.extra(nome) : {}) };
  return escreve(dados);
}
export async function grava(nome) {
  const b = await pronto(nome), r = await fetch(`http://127.0.0.1:5190/${nome}.bin`, { method: 'POST', body: b, headers: { 'content-type': 'application/octet-stream' } });
  return `${await r.text()} (${(b.length / 1024).toFixed(0)} KB)`;
}
export const abreArquivo = (b) => monta(le(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)));

// ---------- estúdio ----------
let amb = null;
function ambiente() {
  if (amb) return amb; const s = new THREE.Scene(), b = new THREE.SphereGeometry(8, 24, 16), P = b.attributes.position, C = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) { const y = P.getY(i) / 8, v = y > 0 ? 0.42 + 0.55 * y : 0.42 + 0.26 * y; C.fill(v, i * 3, i * 3 + 3); } b.setAttribute('color', new THREE.BufferAttribute(C, 3)); s.add(new THREE.Mesh(b, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  for (const [x, y, z, w, h, k] of [[-3.4, 3.0, 3.6, 3.0, 2.2, 8], [4.2, 1.8, 2.2, 0.9, 3.2, 5], [0.5, 4.8, -2.5, 4.5, 1.4, 5]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); m.material.color.setScalar(k); m.position.set(x, y, z); m.lookAt(0, 1, 0); s.add(m); }
  return (amb = new THREE.PMREMGenerator(renderer).fromScene(s, 0.035).texture);
}
const palco = new THREE.Scene(); palco.background = new THREE.Color(0x767d85);
const L1 = new THREE.DirectionalLight(0xfff1e2, 2.25), L2 = new THREE.DirectionalLight(0xe4ecff, 0.7), L3 = new THREE.DirectionalLight(0xffffff, 1.7), L4 = new THREE.DirectionalLight(0xffffff, 2.1); palco.add(L1, L1.target, L2, L2.target, L3, L3.target, L4, L4.target, new THREE.HemisphereLight(0xffffff, 0x888888, 0.42));
L1.castShadow = true; L1.shadow.mapSize.set(2048, 2048); L1.shadow.bias = -0.0004; L1.shadow.normalBias = 0.01;
// Foto como na vitrine do jogo. giro e alto em radianos; alvo e raio (metade da altura que cabe) em metros.
export function foto(geo, mat, { giro = 0.4, alto = 0.08, alvo, raio, w = 420, h = 420, fov = 20 } = {}) {
  palco.environment = ambiente(); palco.environmentIntensity = 0.42; const m = geo.isObject3D ? geo : new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; palco.add(m);
  const B = geo.isObject3D ? new THREE.Box3().setFromObject(geo, true) : geo.boundingBox, c = alvo ? new THREE.Vector3(...alvo) : B.getCenter(new THREE.Vector3()), s = B.getSize(new THREE.Vector3()), R = raio || Math.max(s.y * 0.54, (Math.hypot(s.x, s.z) * 0.52 * h) / w), cam = new THREE.PerspectiveCamera(fov, w / h, 0.02, 60), d = R / Math.tan((fov * Math.PI) / 360), T = Math.max(s.x, s.y, s.z);
  cam.position.set(c.x + Math.sin(giro) * Math.cos(alto) * d, c.y + Math.sin(alto) * d, c.z + Math.cos(giro) * Math.cos(alto) * d); cam.lookAt(c);
  const vira = (L, x, y, z) => { const a = giro * 0.6; L.position.set(c.x + (x * Math.cos(a) + z * Math.sin(a)) * T, c.y + y * T, c.z + (z * Math.cos(a) - x * Math.sin(a)) * T); L.target.position.copy(c); L.target.updateMatrixWorld(); };
  vira(L1, -1.0, 1.4, 1.9); vira(L2, 1.6, 0.6, 1.6); vira(L3, -1.6, 1, -1.4); vira(L4, 1.6, 0.8, -1.3); const k = L1.shadow.camera; k.left = k.bottom = -T * 0.75; k.right = k.top = T * 0.75; k.near = 0.1; k.far = T * 5; k.updateProjectionMatrix();
  const e = renderer.toneMappingExposure; renderer.toneMappingExposure = 0.86; renderer.setSize(w, h); renderer.render(palco, cam); renderer.toneMappingExposure = e; palco.remove(m);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').drawImage(renderer.domElement, 0, 0); return cv;
}

export { THREE, malha, renderer, cena, sol, contra, hemi, cache, CORES, RECEITAS };

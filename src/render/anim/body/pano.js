// Tecido com peso: camisa, mangas e calção de cada boneco são grades de pontos que caem,
// esticam, batem no corpo e tomam vento, calculadas na placa de vídeo (panoglsl.js). A malha
// do boneco continua presa ao esqueleto; aqui sai quanto cada ponto do pano se afastou dela
// (e quanto a normal mudou), que o sombreador soma na hora de desenhar e na sombra.
//
// Uma cena tem um Motor, com uma vaga por boneco: um bloco (pecas.js) no mesmo lugar de todas
// as texturas. updateBody pede (segue) e o cálculo acontece junto do desenho da cena, já com as
// juntas no lugar. O WebGL aqui é direto: são uns vinte desenhos por quadro, e pelo three cada
// um custaria mais ao processador do que à placa.
import * as THREE from 'three';
import { BI } from './geo.js';
import { grades } from './grades.js';
import { ALVO, CAP, CIMA, COPIA, INTEGRA, LARGO, LIGA, OSSOS, PUBLICA, VERT } from './panoglsl.js';
import { BLOCO, LISTA } from './pecas.js';

// Por nível de qualidade: voltas das ligações em cada passo e passos por segundo.
export const NIVEL = { low: null, medium: { voltas: 5, hz: 60 }, high: { voltas: 7, hz: 120 } };
// Como é o pano: estica, encolhe, cisalha, dobra (0 a 1); freio por segundo, ar de frente, ar de
// lado, ar atrás do corpo; peso (m/s²); quanto cai para junto do corpo (m/s²); atrito no corpo; quanto cada volta corrige;
// vento do estádio (m/s); quanto sobra por passo do movimento miúdo e até que velocidade ele é miúdo.
export const PANO = { rig: [1, 0.35, 0.35, 0.8], reto: [0.94, 0.965, 0.45], ar: [3.5, 2.2, 1.2, 0.3], peso: 9.8, cola: 3.5, atrito: 0.35, passo: 1.35, vento: 0.7, calma: [0.5, 0.15] };

const UNIDADE = { tRepouso: 0, tNormal: 1, tOsso: 2, tPeso: 3, tPose: 4, tT0: 5, tT1: 6, tN1: 7, tX0: 8, tX: 9, tA: 9, tDe: 9, tLado: 10, tTira: 11 };
const FIXAS = [['rep', 0], ['nor', 1], ['oss', 2], ['pes', 3], ['lad', 10], ['tir', 11]];
const OI = OSSOS.map((n) => BI[n]), COLS = 4, [BW, BH] = BLOCO, POR = LISTA.length;
const NOVOS = 8; // quantos bonecos começam por quadro
const _m = new THREE.Matrix4(), _p = new THREE.Vector3();

const programas = new WeakMap(); // por contexto: a partida e a vitrine usam os mesmos
function programa(gl, fs) {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, fs]]) { const o = gl.createShader(t); gl.shaderSource(o, '#version 300 es\n' + s); gl.compileShader(o); gl.attachShader(p, o); }
  gl.linkProgram(p);
  return p;
}
function monta(gl) {
  let P = programas.get(gl); if (P) return P;
  P = {}; const F = { alvo: ALVO, copia: COPIA, integra: INTEGRA, liga: LIGA, publica: PUBLICA };
  for (const k in F) P[k] = { p: programa(gl, F[k]), u: {} };
  for (const k in P) {
    const { p, u } = P[k];
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`tecido (${k}): ${gl.getProgramInfoLog(p) || ''} ${gl.getAttachedShaders(p).map((s) => gl.getShaderInfoLog(s) || '').join(' ')}`);
    for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i).name; u[a] = gl.getUniformLocation(p, a); }
    gl.useProgram(p);
    for (const a in u) if (a in UNIDADE) gl.uniform1i(u[a], UNIDADE[a]);
  }
  programas.set(gl, P);
  return P;
}

class Motor {
  constructor(cena) {
    this.cena = cena; this.vagas = new Array(cena.userData.stage ? 24 : 4).fill(null);
    this.W = COLS * BW; this.H = Math.ceil(this.vagas.length / COLS) * BH;
    this.gl = null; this.falhou = false; this.n = 0; this.vez = 0; this.tempo = 0; this.nivel = 'high';
    // Texturas que o material do boneco lê (a placa escreve nelas por fora do three).
    this.D = new THREE.Texture(); this.E = new THREE.Texture(); this.tam = new THREE.Vector2(1 / this.W, 1 / this.H);
    this.pose = new Float32Array(LARGO * 4 * this.vagas.length); this.inst = new Float32Array(this.vagas.length * POR * 8);
    const antes = cena.onBeforeRender, eu = this;
    cena.onBeforeRender = function (r, ...o) { antes.call(this, r, ...o); eu.quadro(r); };
  }

  // Vaga para o boneco: uma livre, a de quem já saiu de cena ou a que ninguém usa há mais tempo.
  veste(v, st) {
    let i = this.vagas.indexOf(null);
    if (i < 0) i = this.vagas.findIndex((p) => p.v.root.parent !== this.cena);
    if (i < 0) { let velho = 120; this.vagas.forEach((p, k) => { if (this.n - p.visto > velho) { velho = this.n - p.visto; i = k; } }); }
    if (i < 0) return null;
    const x = (i % COLS) * BW, y = Math.floor(i / COLS) * BH, p = { i, x, y, v, st, motor: this, G: null, dt: 0, h: 1 / 120, pede: false, novo: true, solta: false, visto: this.n, vez: -1, longe: 0, pos: new THREE.Vector3(1e9, 0, 0) };
    if (this.vagas[i]) this.vagas[i].st.pano = null;
    this.vagas[i] = p;
    return p;
  }

  abre(r) {
    const gl = r.getContext();
    if (!gl.getExtension('EXT_color_buffer_float')) { this.falhou = true; return; }
    try { this.prog = monta(gl); } catch (e) { console.error(e); this.falhou = true; return; }
    this.gl = gl;
    const { W, H } = this, tex = (w, h, f, filtro) => {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, f, w, h);
      for (const [k, x] of [[gl.TEXTURE_MIN_FILTER, filtro], [gl.TEXTURE_MAG_FILTER, filtro], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, x);
      return t;
    };
    const alvo = (...ts) => {
      const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      ts.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0));
      gl.drawBuffers(ts.map((_, i) => gl.COLOR_ATTACHMENT0 + i)); gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0]);
      return f;
    };
    gl.activeTexture(gl.TEXTURE0); gl.disable(gl.SCISSOR_TEST); gl.colorMask(true, true, true, true);
    const f32 = () => tex(W, H, gl.RGBA32F, gl.NEAREST), f16 = () => tex(W, H, gl.RGBA16F, gl.LINEAR);
    this.fixas = Object.fromEntries(FIXAS.map(([k]) => [k, f32()]));
    this.tPose = tex(LARGO, this.vagas.length, gl.RGBA32F, gl.NEAREST);
    this.N = f32(); this.T = [0, 1].map(() => { const t = f32(); return { t, f: alvo(t, this.N) }; });
    this.X = [0, 1, 2, 3].map(() => { const t = f32(); return { t, f: alvo(t) }; }); // [antes, agora, rascunho, rascunho]
    const d = f16(), e = f16(); this.pub = alvo(d, e);
    for (const [t, g] of [[this.D, d], [this.E, e]]) { const q = r.properties.get(t); q.__webglTexture = g; q.__webglInit = true; }
    // Um retângulo de 4 cantos e, por peça de cada boneco, 8 números.
    this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao);
    const q = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, q); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.bInst = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.bInst); gl.bufferData(gl.ARRAY_BUFFER, this.inst.byteLength, gl.DYNAMIC_DRAW);
    for (const k of [1, 2]) { gl.enableVertexAttribArray(k); gl.vertexAttribDivisor(k, 1); }
  }

  // Grade do porte deste boneco nas texturas fixas.
  grava(p) {
    const gl = this.gl, G = p.G = grades(p.st.look);
    gl.activeTexture(gl.TEXTURE0);
    for (const [k] of FIXAS) { gl.bindTexture(gl.TEXTURE_2D, this.fixas[k]); gl.texSubImage2D(gl.TEXTURE_2D, 0, p.x, p.y, BW, BH, gl.RGBA, gl.FLOAT, G[k]); }
  }

  // Matrizes dos ossos e coxas do boneco na linha dele de tPose.
  escreve(p) {
    const { v, st } = p, sk = v.bodyMesh.skeleton, o = p.i * LARGO * 4, A = this.pose, wL = 1 + 0.045 * st.look.b;
    for (let k = 0; k < OI.length; k++) { _m.multiplyMatrices(sk.bones[OI[k]].matrixWorld, sk.boneInverses[OI[k]]); A.set(_m.elements, o + k * 16); }
    const c = o + CAP * 4, legs = v.legs || (v.legs = [v.legL, v.legR]);
    if (!p.novo) A.copyWithin(c + 16, c, c + 16);
    for (let i = 0; i < 2; i++) {
      const M = legs[i].hip.matrixWorld;
      _p.set(0.008, -0.02, i ? -0.006 : 0.006).applyMatrix4(M).toArray(A, c + i * 8); A[c + i * 8 + 3] = 0.080 * wL; // (a coxa de perna.js)
      _p.set(0.005, -st.THIGH + 0.01, 0).applyMatrix4(M).toArray(A, c + i * 8 + 4); A[c + i * 8 + 7] = 0.058 * wL;
    }
    if (p.novo) A.copyWithin(c + 16, c, c + 16);
    const e = v.body.matrixWorld.elements, u = o + CIMA * 4; A[u] = e[4]; A[u + 1] = e[5]; A[u + 2] = e[6]; A[u + 3] = v.abrigo || 0;
    if (p.novo) { const q = v.p || {}; A[u + 4] = q.vx || 0; A[u + 5] = 0; A[u + 6] = q.vz || 0; }
  }

  quadro(r) {
    this.n++;
    const N = NIVEL[this.nivel]; if (this.falhou || !N) return;
    // (Câmera muito lenta: espera juntar tempo; passo curto demais vira tremor.)
    if (!this.vagas.some((p) => p && p.pede && (p.novo || p.dt >= 0.0025))) return;
    const velhos = [], cam = this.cena.userData.cam, vez = this.vez + 1; let novos = [], dt = 0;
    for (const p of this.vagas) {
      if (!p || !p.pede) continue;
      p.pede = false; p.visto = this.n;
      _p.setFromMatrixPosition(p.v.body.matrixWorld);
      const lim = 0.45 + 14 * p.dt;
      // As texturas trocam de papel a cada vez: quem ficou de fora de uma não tem mais o quadro anterior.
      if (p.vez !== this.vez || p.pos.distanceToSquared(_p) > lim * lim || !(p.dt < 0.12)) p.novo = true;
      p.pos.copy(_p);
      if (p.novo) { p.longe = cam ? cam.distanceToSquared(_p) : 0; novos.push(p); } else { p.dt = Math.max(p.dt, 0.001); velhos.push(p); dt = Math.max(dt, p.dt); p.vez = vez; }
    }
    // Começar custa umas dez vezes um quadro: num corte de câmera, os mais perto primeiro.
    if (novos.length > NOVOS) novos = novos.sort((a, b) => a.longe - b.longe).slice(0, NOVOS);
    for (const p of novos) p.vez = vez;
    if (!velhos.length && !novos.length) return;
    this.vez = vez;
    const rt = r.getRenderTarget(), face = r.getActiveCubeFace(), mip = r.getActiveMipmapLevel();
    if (!this.gl) { this.abre(r); if (this.falhou) { r.resetState(); r.setRenderTarget(rt, face, mip); return; } }
    this.passa(velhos, novos, dt, N);
    r.resetState(); r.setRenderTarget(rt, face, mip);
  }

  passa(velhos, novos, dt, N) {
    const gl = this.gl, { W, H, X, T, inst } = this, todos = velhos.concat(novos), passos = Math.max(1, Math.min(6, Math.ceil(dt * N.hz - 0.2)));
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null);
    for (const p of novos) if (!p.G) this.grava(p);
    // Instâncias: primeiro quem segue de um quadro para outro, depois quem começa agora.
    let k = 0; const conta = [0, 0];
    todos.forEach((p, i) => {
      const novo = i >= velhos.length, h = novo ? 1 / 60 : p.dt / passos;
      for (const q of p.G.pecas) { inst.set([p.x + q.x, p.y + q.y, q.c, q.l, p.i, h, novo ? 1 : Math.min(4, h / p.h), novo ? 2 : p.solta ? 1 : 0], k * 8); k++; conta[novo ? 1 : 0]++; }
      this.escreve(p); p.h = h; p.dt = 0; p.solta = novo; p.novo = false;
      const U = p.st.U; U.uPanoD.value = this.D; U.uPanoE.value = this.E; U.uPanoT.value.copy(this.tam); U.uPanoB.value.set(p.x, p.y, 1);
    });
    this.tempo = (this.tempo + dt) % 1000;
    const liga = (u, t) => { gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, t); };
    liga(4, this.tPose); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, LARGO, this.vagas.length, gl.RGBA, gl.FLOAT, this.pose);
    for (const [f, u] of FIXAS) liga(u, this.fixas[f]);
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.bInst); gl.bufferSubData(gl.ARRAY_BUFFER, 0, inst, 0, k * 8);
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.STENCIL_TEST); gl.colorMask(true, true, true, true);
    gl.viewport(0, 0, W, H);

    let grupo = 0, U = null;
    const faixa = (g) => { grupo = g; const o = g ? conta[0] * 32 : 0; gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, o); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 32, o + 16); };
    const usa = (n) => { const q = this.prog[n]; gl.useProgram(q.p); U = q.u; gl.uniform2f(U.uTam, W, H); gl.uniform4f(U.uMargem, 0, 0, 0, 0); };
    const pinta = (f, n = conta[grupo]) => { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); };

    // Alvo deste quadro (o do anterior passa a ser o de antes).
    T.reverse(); faixa(0); usa('alvo'); pinta(T[1].f, k);
    liga(5, T[0].t); liga(6, T[1].t); liga(7, this.N);

    const t = this.tempo, v = PANO.vento, vento = [v * (0.6 + 0.5 * Math.sin(t * 0.43)), 0, v * 0.7 * Math.sin(t * 0.31 + 1)];
    const passo = (a, b, primeiro) => {
      usa('integra'); liga(8, X[0].t); liga(9, X[1].t);
      gl.uniform2f(U.uParte, a, b); gl.uniform3f(U.uVento, ...vento); gl.uniform4f(U.uAr, ...PANO.ar); gl.uniform1f(U.uPeso, PANO.peso); gl.uniform1f(U.uCola, PANO.cola); gl.uniform2f(U.uCalma, ...PANO.calma); gl.uniform1f(U.uTempo, t + b * dt); gl.uniform1f(U.uPrimeiro, primeiro);
      pinta(X[2].f);
      usa('liga'); liga(8, X[1].t);
      gl.uniform2f(U.uParte, a, b); gl.uniform4f(U.uRig, ...PANO.rig); gl.uniform3f(U.uReto, ...PANO.reto); gl.uniform1f(U.uPasso, PANO.passo); gl.uniform1f(U.uAtrito, 0);
      for (let i = 0; i < N.voltas; i++) { if (i === N.voltas - 1) gl.uniform1f(U.uAtrito, PANO.atrito); liga(9, X[2].t); pinta(X[3].f); [X[2], X[3]] = [X[3], X[2]]; }
      X.push(X.splice(0, 1)[0]); // [agora, resultado, rascunho, antes]
    };
    if (conta[0]) for (let s = 0; s < passos; s++) passo(s / passos, (s + 1) / passos, s ? 0 : 1);
    if (conta[1]) {
      // Quem começa assenta antes de aparecer, sem mexer no que é dos outros.
      const era = X.slice(); faixa(1);
      for (let s = 0; s < 22; s++) passo(1, 1, s ? 0 : 1);
      const fim = X[1]; for (let i = 0; i < 4; i++) X[i] = era[i];
      usa('copia');
      if (fim !== X[1]) { liga(8, null); liga(9, fim.t); pinta(X[1].f); }
      liga(9, X[1].t); pinta(X[0].f);
      faixa(0);
    }
    usa('publica'); gl.uniform4f(U.uMargem, -1, -1, 3, 2); liga(9, X[1].t); pinta(this.pub, k);
    gl.bindVertexArray(null);
  }
}

// Todo quadro, depois da pose: pede o cálculo deste boneco. q: nível de qualidade.
export function segue(v, st, dt, q) {
  const cena = v.root.parent;
  if (!cena || !cena.isScene) return;
  const M = cena.userData.pano || (cena.userData.pano = new Motor(cena));
  M.nivel = q;
  if (M.falhou || !NIVEL[q]) { st.U.uPanoB.value.z = 0; if (st.pano) st.pano.novo = true; return; }
  let p = st.pano;
  if (!p || p.motor !== M) { p = st.pano = M.veste(v, st); if (!p) { st.U.uPanoB.value.z = 0; return; } }
  // Fora da câmera (view.js) o pano descansa como estava; ao voltar, recomeça já assentado.
  if (v.off) { p.novo = true; return; }
  p.dt += dt; p.pede = true;
}
// Mudou de porte ou de roupa: a grade é outra e o pano recomeça.
export function troca(st) { const p = st.pano; if (p) { p.G = null; p.novo = true; } }
// O boneco saiu de vez: a vaga fica livre.
export function solta(st) { const p = st.pano; if (p) { p.motor.vagas[p.i] = null; st.pano = null; } st.U.uPanoB.value.z = 0; }

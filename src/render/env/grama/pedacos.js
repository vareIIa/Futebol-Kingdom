// O que voa do gramado: fiapos de grama e torrões (grama com a terra na raiz). O
// caminho de cada um é uma conta da placa de vídeo a partir de onde saiu e de quando:
// aqui só se escreve quando algo nasce. Por isso a repetição não precisa soltar nada de
// novo: o relógio volta, e os pedaços daquela hora fazem o mesmo caminho.
// Os fiapos somem; o torrão quica, rola um pouco e fica perto da marca.
import * as THREE from 'three';
import { tagEnv } from '../common.js';

const FIAPOS = 900, TORROES = 420, NUM = 16; // vivos ao mesmo tempo; números por pedaço
const G = 9.8, REST = 0.012;                 // altura em que deita no gramado (m)
const AR = [3.4, 1.1];                       // o ar segura o fiapo; o torrão, pouco
const MEMORIA = 9;                           // a repetição volta até isto (s)
const VERDE = [0x6f9440, 0x587d36, 0x45682c, 0x87994e].map((h) => new THREE.Color(h)), TERRA = [0x655848, 0x524638].map((h) => new THREE.Color(h));
const SOBRA = { low: 0.45, medium: 0.75, high: 1 };

const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
const rnd = (a, b) => a + (b - a) * Math.random();

// Fiapo: uma lâmina torta. Torrão: um punhado de terra amassado, com um tapete de fios
// curtos em cima. aParte: 0 = terra, 1 = ponta do fio.
function lamina() {
  const P = [-0.5, 0, 0, 0.5, 0, 0, -0.42, 0.45, 0.10, 0.42, 0.45, 0.10, 0, 1, 0.34];
  return { P, I: [0, 1, 2, 2, 1, 3, 2, 3, 4], parte: [1, 1, 1, 1, 1], alto: 5 };
}
function torrao() {
  const bola = new THREE.IcosahedronGeometry(0.5, 0), a = bola.attributes.position, P = [], I = [], parte = [];
  const torto = (x, y, z) => 0.72 + 0.42 * Math.abs(Math.sin(x * 12.9 + y * 7.3 + z * 4.1));
  for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i), k = torto(Math.round(x * 50), Math.round(y * 50), Math.round(z * 50)); P.push(x * k, y * k * 0.55, z * k); I.push(i); parte.push(y > 0.2 ? 0.45 : 0); }
  const alto = a.count;
  for (let i = 0; i < 22; i++) {
    const w = i * 2.4, r = 0.40 * Math.sqrt((i + 0.5) / 22), c = Math.cos(w), s = Math.sin(w), n = P.length / 3, h = 0.22 + 0.26 * ((i * 0.61) % 1), v = w * 1.7, l = 0.085, f = r + 0.05 + 0.16 * ((i * 0.37) % 1);
    P.push(c * r - Math.sin(v) * l, 0.14, s * r + Math.cos(v) * l, c * r + Math.sin(v) * l, 0.14, s * r - Math.cos(v) * l, c * f, 0.16 + h, s * f); I.push(n, n + 1, n + 2); parte.push(0.55, 0.55, 1);
  }
  return { P, I, parte, alto };
}

function copias({ P, I, parte, alto }, n) {
  const g = new THREE.InstancedBufferGeometry(), b = new THREE.InstancedInterleavedBuffer(new Float32Array(n * NUM), NUM, 1);
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aParte', new THREE.Float32BufferAttribute(parte, 1)); g.setIndex(I); g.computeVertexNormals();
  const N = g.attributes.normal; for (let i = alto; i < N.count; i++) N.setXYZ(i, P[i * 3] * 0.8, 1, P[i * 3 + 2] * 0.8); // os fios pegam a luz do tapete, não a de cada lâmina
  b.setUsage(THREE.DynamicDrawUsage);
  ['aSai', 'aVel', 'aJeito', 'aCor'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(b, 4, i * 4)));
  g.instanceCount = 0; // sem nada vivo não desenha (mas o material já fica compilado)
  return { g, A: b.array, b, n, i: 0, cheio: 0, fim: -1 };
}

const VERT = (ar, torrao) => /* glsl */`
  float idade = uT - aSai.w, voo = clamp(idade, 0.0, aVel.w), foi = (1.0 - exp(-${ar.toFixed(2)} * voo)) / ${ar.toFixed(2)};
  vec3 onde = vec3(aSai.x + aVel.x * foi, aSai.y + (aVel.y + ${(G / ar).toFixed(4)}) * foi - ${(G / ar).toFixed(4)} * voo, aSai.z + aVel.z * foi);
  float vivo = step(0.0, idade), solo = max(0.0, idade - aVel.w), resto = exp(-${ar.toFixed(2)} * aVel.w);
  float giro = aJeito.z * 40.0, tomba = aJeito.z * 70.0 + aCor.w * voo;
  float perto = 1.0 - smoothstep(12.0, 45.0, distance(cameraPosition, onde));
  ${torrao ? /* glsl */`
    // Quique baixo e rolamento curto, no rumo em que vinha.
    float rola = (1.0 - exp(-7.0 * solo)) * 0.11, salto = clamp(solo / 0.16, 0.0, 1.0);
    onde.xz += aVel.xz * resto * rola; onde.y += 4.0 * salto * (1.0 - salto) * 0.022 * step(0.6, abs(aVel.y));
    tomba += aCor.w * 0.35 * rola * 4.0;
    vec2 T = vec2(cos(tomba), sin(tomba)), Y = vec2(cos(giro), sin(giro));
    vec3 q = position, n = normal; float assenta = smoothstep(0.0, 0.22, solo);
    T = normalize(mix(T, vec2(sign(T.x + 0.35), 0.0), assenta)); // para com a grama para cima (ou, às vezes, a terra)
    q.xy = vec2(T.x * q.x - T.y * q.y, T.y * q.x + T.x * q.y); n.xy = vec2(T.x * n.x - T.y * n.y, T.y * n.x + T.x * n.y);
    q.xz = vec2(Y.x * q.x - Y.y * q.z, Y.y * q.x + Y.x * q.z); n.xz = vec2(Y.x * n.x - Y.y * n.z, Y.y * n.x + Y.x * n.z);
    float tam = aJeito.x * vivo * (1.0 + 0.7 * (1.0 - perto) * (1.0 - assenta));
    vec3 transformed = onde + q * tam; transformed.y += tam * 0.12;
    vTinta = mix(aCor.rgb, vec3(0.150, 0.300, 0.070) * (0.8 + 0.4 * aJeito.z), aParte); objectNormal = n;`
  : /* glsl */`
    float deitou = smoothstep(aVel.w * 0.8, aVel.w, idade); tomba = mix(tomba, 0.22, deitou);
    vec3 ao = vec3(cos(giro) * cos(tomba), sin(tomba), sin(giro) * cos(tomba)), lado = vec3(-sin(giro), 0.0, cos(giro)), cima = cross(lado, ao);
    // De longe, maior e mais claro enquanto voa (senão some entre um ponto e outro da
    // tela); deitado, volta à cor da grama; no fim, encolhe.
    float longe = (1.0 - perto) * (1.0 - 0.8 * smoothstep(aVel.w - 0.05, aVel.w + 0.15, idade));
    float tam = aJeito.x * (1.0 + 1.5 * longe) * vivo * (1.0 - smoothstep(aJeito.y * 0.75, aJeito.y, idade));
    vec3 transformed = onde + (ao * (position.y - 0.5) + lado * position.x * aJeito.w * (1.0 + longe) + cima * position.z * 0.8) * tam;
    vTinta = aCor.rgb * (1.0 + 0.9 * longe);`}`;

function material(uT, ar, torrao) {
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uT = uT;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      uniform float uT; varying vec3 vTinta; attribute float aParte;
      attribute vec4 aSai, aVel, aJeito, aCor; // ponto e nascimento; velocidade e quando pousa; tamanho, vida, sorteio e largura; cor e giro`)
      .replace('#include <beginnormal_vertex>', `vec3 objectNormal = vec3(0.0, 1.0, 0.0); ${VERT(ar, torrao)}`)
      .replace('#include <begin_vertex>', '');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTinta;')
      .replace('#include <map_fragment>', 'diffuseColor.rgb *= vTinta;')
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;'); // mesma luz dos dois lados
  };
  m.customProgramCacheKey = () => (torrao ? 'torrao' : 'fiapo');
  return m;
}

// Quando o pedaço volta ao chão: a mesma conta do desenho, por tentativas.
function pouso(y0, vy, ar) {
  let a = vy / G * 0.8, b = 1.4;
  for (let i = 0; i < 9; i++) {
    const t = (a + b) / 2;
    if (y0 + (vy + G / ar) * (1 - Math.exp(-ar * t)) / ar - G / ar * t > REST) a = t; else b = t;
  }
  return b;
}

export class Pedacos {
  constructor(scene) {
    this.uT = { value: 0 }; this.t = 0; this.quanto = 1;
    this.fiapo = copias(lamina(), FIAPOS); this.torrao = copias(torrao(), TORROES);
    this.malhas = [new THREE.Mesh(this.fiapo.g, material(this.uT, AR[0], false)), new THREE.Mesh(this.torrao.g, material(this.uT, AR[1], true))];
    this.malhas[1].receiveShadow = true;
    for (const m of this.malhas) { m.frustumCulled = false; scene.add(tagEnv(m)); }
  }

  setQuality(q) { this.quanto = SOBRA[q]; }
  clear() { for (const C of [this.fiapo, this.torrao]) { C.g.instanceCount = 0; C.i = C.cheio = 0; C.fim = -1; } }

  // agora: relógio do gramado; mostra: a hora desenhada (na repetição, antes de agora).
  relogio(agora, mostra) {
    this.t = agora; this.uT.value = mostra;
    const F = this.fiapo;
    if (F.cheio && agora > F.fim + MEMORIA) { F.g.instanceCount = 0; F.i = F.cheio = 0; }
  }

  nasce(C, x, y, z, vx, vy, vz, pousa, tam, vida, larg, cor, giro) {
    const A = C.A, o = C.i * NUM;
    A[o] = x; A[o + 1] = y; A[o + 2] = z; A[o + 3] = this.t; A[o + 4] = vx; A[o + 5] = vy; A[o + 6] = vz; A[o + 7] = pousa;
    A[o + 8] = tam; A[o + 9] = vida; A[o + 10] = Math.random(); A[o + 11] = larg; A[o + 12] = cor.r; A[o + 13] = cor.g; A[o + 14] = cor.b; A[o + 15] = giro;
    C.b.addUpdateRange(o, NUM); C.b.needsUpdate = true;
    C.i = (C.i + 1) % C.n; C.cheio = Math.min(C.n, C.cheio + 1); C.g.instanceCount = C.cheio; C.fim = Math.max(C.fim, this.t + vida);
  }

  // n fiapos saindo de (x, z) no rumo (ux, uz), a v m/s, subindo a up m/s, e os torrões que
  // vão junto (fração de um, no nível alto). soil: parte dos fiapos que é terra.
  burst(x, z, ux, uz, n, v, up, { wide = 0.9, spill = 0.07, soil = 0.3, torroes = 0 } = {}) {
    if (calm.matches) return;
    const base = Math.atan2(uz, ux);
    for (n = Math.floor(n * this.quanto + Math.random()); n > 0; n--) {
      const a = base + (Math.random() + Math.random() - 1) * wide, s = v * rnd(0.35, 1.15), vy = up * rnd(0.45, 1.15), terra = Math.random() < soil;
      const cor = terra ? TERRA[Math.random() * 2 | 0] : VERDE[Math.random() * 4 | 0], pousa = pouso(0.02, vy, AR[0]);
      this.nasce(this.fiapo, x + rnd(-spill, spill), 0.02, z + rnd(-spill, spill), Math.cos(a) * s, vy, Math.sin(a) * s, pousa, terra ? rnd(0.010, 0.020) : rnd(0.03, 0.06), pousa + rnd(0.5, 2.2), terra ? 0.6 : rnd(0.09, 0.16), cor, rnd(-16, 16));
    }
    for (n = Math.floor(torroes * this.quanto + Math.random()); n > 0; n--) {
      const a = base + (Math.random() + Math.random() - 1) * wide * 0.8, s = v * rnd(0.3, 0.95), vy = up * rnd(0.55, 1.1), k = Math.random();
      this.nasce(this.torrao, x + rnd(-spill, spill), 0.025, z + rnd(-spill, spill), Math.cos(a) * s, vy, Math.sin(a) * s, pouso(0.025, vy, AR[1]), 0.018 + 0.040 * k * k, 0, 1, TERRA[Math.random() * 2 | 0], rnd(-14, 14));
    }
  }
}

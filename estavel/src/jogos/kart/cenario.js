// O kartódromo à noite: asfalto, zebras, barreiras, pneus, refletores, pórtico, arquibancada e a
// cidade no fundo. Só desenho: o que conta para o jogo está em pista.js.
//
//   const c = new Cenario(mundo, { recorde: '38s90', dono: 'IMPOSSÍVEL' });
//   c.semaforo(n)   0 apagado · 1 a 3 vermelhas · 4 verde · c.update(dt, festa)   torcida e bandeira
//
// A luz dos refletores vem pintada no chão (luz()): poça clara embaixo de cada torre, penumbra
// entre uma e outra. O sol da cena só faz volume e sombra.
import * as THREE from 'three';
import { rng } from '../../render/env/common.js';
import { Crowd } from '../../render/env/torcida/index.js';
import { arvores, granito, ruido } from '../coisas.js';
import { Monta, letra, materiais, pintada, veste } from '../monta.js';
import { LARGADA, entre, lugar, pista, volta } from './pista.js';

const lim = (v, a, b) => (v < a ? a : v > b ? b : v), hex = (h) => new THREE.Color(h);
const PAPEL = '#f3efe2', TINTA = '#15181c', VIVO = '#d8412f', MOSTARDA = '#f2b61c', AZUL = '#1f4f9c';
const ARQ = { x: 3, z: -51.4, larg: 40, filas: 5, fundo: 0.86, sobe: 0.44, base: 0.7 }; // arquibancadinha da reta
const CABINE = [-21, -25.4];                                                          // casa da cronometragem

// Está fora das barreiras, com folga? (p: um ponto do mundo)
function livre(P, x, z, folga) {
  for (let i = 0; i < P.n; i += 2) { const dx = x - P.x[i], dz = z - P.z[i], l = -dx * P.tz[i] + dz * P.tx[i] > 0 ? P.md[i] : P.me[i]; if (dx * dx + dz * dz < (l + folga) ** 2) return false; }
  return true;
}
const naReta = (x, z, f = 0) => z < ARQ.z + 3 + f && Math.abs(x - ARQ.x) < ARQ.larg / 2 + 4 + f;

// Onde ficam as torres: as dez vagas que mais acrescentam luz à pista.
function torres(P) {
  const vagas = [], luz = new Float64Array(P.n), T = [];
  for (let x = -84; x <= 78; x += 4) for (let z = -54; z <= 54; z += 4) if (livre(P, x, z, 1.7) && !naReta(x, z) && Math.hypot(x - CABINE[0], z - CABINE[1]) > 6) vagas.push([x, z]);
  for (let q = 0; q < 10; q++) {
    let m = -1, qual = null; for (const v of vagas) { let s = 0; for (let i = 0; i < P.n; i += 3) { const d = (P.x[i] - v[0]) ** 2 + (P.z[i] - v[1]) ** 2; if (d < 1600) s += Math.min(1, luz[i] + Math.exp(-d / 420)) - Math.min(1, luz[i]); } if (s > m) { m = s; qual = v; } }
    T.push(qual); for (let i = 0; i < P.n; i++) luz[i] += Math.exp(-((P.x[i] - qual[0]) ** 2 + (P.z[i] - qual[1]) ** 2) / 420);
  }
  return T;
}

export class Cenario {
  constructor(mundo, { recorde = '38s90', dono = 'IMPOSSÍVEL' } = {}) {
    this.mundo = mundo; const P = this.P = pista(); this.cena = mundo.cena; this.r = rng(77); this.r1 = ruido(5); this.r2 = ruido(9); this.torres = torres(P); this.t = 0;
    this.mats = { ...materiais(), chao: null };
    this.chao(); this.asfalto(); this.zebras(); this.barreiras(); this.luminarias(); this.portico(); this.arquibancada(); this.cabine(recorde, dono); this.bosque(); this.horizonte();
  }

  // Claridade do chão num ponto: 0,3 no escuro, perto de 1,2 embaixo da torre.
  luz(x, z) { let s = 0; for (const [a, b] of this.torres) { const d = (x - a) ** 2 + (z - b) ** 2; if (d < 2500) s += Math.exp(-d / 380); } if (z < -40) s += 0.7 * Math.exp(-((z + 50) ** 2) / 120 - ((x - ARQ.x) ** 2) / 700); return 0.3 + 0.95 * (1 - Math.exp(-1.25 * s)); }

  // Fita ao longo da pista: cols(i) devolve [[n, y, cor]...] de cada metro (null quebra a fita).
  fita(cols, { uv = 4, i0 = 0, i1 = this.P.n } = {}) {
    const { P } = this, Q = [], C = [], U = [], I = [], q = new THREE.Color(); let ant = -1;
    for (let k = i0; k <= i1; k++) {
      const i = volta(k, P.n), L = cols(i, k); if (!L) { ant = -1; continue; } const o = Q.length / 3;
      for (const [n, y, cor, luz = 1] of L) { const x = P.x[i] - P.tz[i] * n, z = P.z[i] + P.tx[i] * n; Q.push(x, y, z); q.set(cor).multiplyScalar(luz * this.luz(x, z)); C.push(q.r, q.g, q.b); U.push(x / uv, z / uv); }
      if (ant >= 0) for (let j = 0; j + 1 < L.length; j++) I.push(ant + j, o + j, ant + j + 1, o + j, o + j + 1, ant + j + 1); ant = o;
    }
    // (n cresce para a direita: a ordem acima deixa a face para cima.)
    const g = new THREE.BufferGeometry(); g.setIndex(I.map((_, a) => I[a - (a % 3) + [0, 2, 1][a % 3]])); g.setAttribute('position', new THREE.Float32BufferAttribute(Q, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.computeVertexNormals(); return g;
  }
  deita(g, mat, ordem = 0) { const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.renderOrder = ordem; this.cena.add(m); return m; }

  chao() {
    const R = this.r, { P } = this;
    const mapa = pintada(512, 512, (g) => {
      g.fillStyle = '#c9ccc2'; g.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 15000; i++) { const x = R() * 512, y = R() * 512, l = 5 + R() * 11, a = -Math.PI / 2 + (R() - 0.5) * 1.5, c = R(); g.strokeStyle = `rgba(${c < 0.5 ? `${90 + R() * 40},${104 + R() * 36},${70 + R() * 30}` : `${232 + R() * 23},${240 + R() * 15},${200 + R() * 40}`},${0.2 + R() * 0.35})`; g.lineWidth = 0.7 + R() * 1.2; for (const [ox, oy] of [[0, 0], [512, 0], [-512, 0], [0, 512], [0, -512]]) { g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l); g.stroke(); } }
    }, { repete: true });
    this.grama = new THREE.MeshStandardMaterial({ vertexColors: true, map: mapa, roughness: 1, envMapIntensity: 0.15 });
    const verde = hex(0x4c7a3c), seco = hex(0x7d7a45), terra = hex(0x7a6248), q = new THREE.Color(), nx = 116, nz = 90, g = new THREE.PlaneGeometry(232, 180, nx, nz).rotateX(-Math.PI / 2), A = g.attributes.position, C = new Float32Array(A.count * 3);
    for (let i = 0; i < A.count; i++) { const x = A.getX(i), z = A.getZ(i), m = this.r1(x * 0.09 + 40, z * 0.09 + 40), f = Math.max(0, Math.hypot(x / 1.25, z) - 62) / 40; q.copy(verde).lerp(seco, lim(m * 1.5 - 0.5, 0, 0.8)).multiplyScalar(this.luz(x, z) * (0.82 + 0.3 * this.r2(x * 0.4, z * 0.4)) * (1 - 0.75 * lim(f, 0, 1))); q.toArray(C, i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(C, 3)); const U = g.attributes.uv; for (let i = 0; i < A.count; i++) U.setXY(i, A.getX(i) / 2.6, A.getZ(i) / 2.6); g.translate(0, -0.05, 0); this.deita(g, this.grama);
    // Beira da pista: terra pisada que vira grama.
    for (const l of [-1, 1]) this.deita(this.fita((i) => { const b = (l < 0 ? P.me : P.md)[i] + 0.5, w = P.w[i], x = P.x[i], z = P.z[i]; return [0, 0.16, 0.4, 0.7, 1].map((u, c) => { const s = this.r1(x * 0.35 + c * 7, z * 0.35), t = lim(1.15 - u * 2.4 + (s - 0.5) * 1.3, 0, 0.92); return [l * (w - 0.1 + (b - w + 0.1) * u), -0.014, q.copy(verde).lerp(seco, 0.35 * s).lerp(terra, t).clone(), 0.86 + 0.25 * s]; }).sort((a, b2) => a[0] - b2[0]); }, { uv: 2.6 }), this.grama);
  }

  asfalto() {
    const { P, r: R } = this;
    const mapa = granito(R);
    this.piche = new THREE.MeshStandardMaterial({ vertexColors: true, map: mapa, bumpMap: mapa, bumpScale: 0.6, roughness: 0.74, envMapIntensity: 0.55 });
    const novo = hex(0x74777d), borracha = hex(0x2c2e33), po = hex(0x8a8274), q = new THREE.Color(), N = 15;
    // Borracha onde todo mundo passa; poeira na beira; remendo aqui e ali.
    this.deita(this.fita((i) => { const w = P.w[i], c = Math.min(1, Math.abs(P.k[i]) * 14); return Array.from({ length: N }, (_, j) => { const n = -w + (2 * w * j) / (N - 1), e = (n - P.linha[i]) / 0.95, f = Math.exp(-e * e) * (0.62 + 0.33 * c), b = lim((Math.abs(n) - w + 1.1) / 1.1, 0, 1), m = this.r1(P.x[i] * 0.22 + n, P.z[i] * 0.22); return [n, 0, q.copy(novo).lerp(po, b * 0.55).lerp(borracha, f).clone(), 0.86 + 0.28 * m]; }); }, { uv: 3.4 }), this.piche);
    // Faixas da beira, linha de chegada, vagas da grade e setas antes das freadas.
    const tinta = this.tinta = new THREE.MeshStandardMaterial({ vertexColors: true, map: mapa, roughness: 0.62, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    for (const l of [-1, 1]) this.deita(this.fita((i) => [[l * (P.w[i] - 0.1) - 0.06, 0.004, 0xf2f1ea], [l * (P.w[i] - 0.1) + 0.06, 0.004, 0xf2f1ea]], { uv: 3.4 }), tinta);
    const Q = [], C = [], U = [], o = {}, quad = (s0, s1, n0, n1, cor) => { const c = q.set(cor).clone(); for (const [s, n] of [[s0, n0], [s0, n1], [s1, n1], [s0, n0], [s1, n1], [s1, n0]]) { lugar(P, s, n, o); Q.push(o.x, 0.005, o.z); const L = this.luz(o.x, o.z); C.push(c.r * L, c.g * L, c.b * L); U.push(o.x / 3.4, o.z / 3.4); } };
    const wl = entre(P, P.w, LARGADA), cols = 24, cw = (2 * wl) / cols; for (let a = 0; a < 3; a++) for (let b = 0; b < cols; b++) quad(LARGADA + a * cw, LARGADA + (a + 1) * cw, -wl + b * cw, -wl + (b + 1) * cw, (a + b) % 2 ? 0x17191d : 0xf4f3ee);
    for (let i = 0; i < 6; i++) { const s = LARGADA - 5 - i * 4.4 + 1.25, n = (i % 2 ? 1 : -1) * 1.75; quad(s, s + 0.1, n - 0.8, n + 0.8, 0xf2f1ea); for (const l of [-1, 1]) quad(s - 1.1, s, n + l * 0.8 - 0.05, n + l * 0.8 + 0.05, 0xf2f1ea); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(Q, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.computeVertexNormals(); this.deita(g, tinta);
  }

  // Zebra de concreto: sobe uma rampa e volta; um metro vermelho, um branco.
  zebras() {
    const { P } = this, mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.66, side: THREE.DoubleSide }), Q = [], C = [], c = new THREE.Color(), perfil = [[-0.05, 0.003], [0.22, 0.03], [0.5, 0.045], [0.74, 0.04], [0.86, -0.01]];
    P.zebra.forEach((Z, k) => { const l = k ? 1 : -1; for (let i = 0; i < P.n; i++) { if (!Z[i]) continue; const j = (i + 1) % P.n; for (let a = 0; a + 1 < perfil.length; a++) { const v = [[i, a], [j, a], [j, a + 1], [i, a + 1]].map(([m, b]) => { const n = l * (P.w[m] + perfil[b][0]); return [P.x[m] - P.tz[m] * n, perfil[b][1], P.z[m] + P.tx[m] * n]; }); for (const q of [0, 1, 2, 0, 2, 3]) { Q.push(...v[q]); c.set(i % 2 ? 0xf1eee4 : 0xd23a2a).multiplyScalar(this.luz(v[q][0], v[q][2])); C.push(c.r, c.g, c.b); } } } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(Q, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.computeVertexNormals(); this.deita(g, mat).castShadow = false;
  }

  // Muitas cópias de uma peça, repartidas em quadras de 36 m: o que está fora da tela, ou longe da
  // sombra, não é desenhado. lista: [{ m: Matrix4, c: Color }].
  copias(geo, mat, lista, sombra = true) {
    const Q = new Map(); for (const o of lista) { const e = o.m.elements, k = `${Math.floor(e[12] / 36)},${Math.floor(e[14] / 36)}`; let l = Q.get(k); if (!l) Q.set(k, l = []); l.push(o); }
    for (const l of Q.values()) { const I = new THREE.InstancedMesh(geo, mat, l.length); l.forEach((o, i) => { I.setMatrixAt(i, o.m); I.setColorAt(i, o.c); }); I.computeBoundingSphere(); I.castShadow = sombra; I.receiveShadow = true; this.cena.add(I); }
  }
  // Anda pela beira em passos iguais. f(x, z, yaw, i): a face do lado de dentro da pista.
  beirada(lado, passo, f) {
    const { P } = this, B = lado < 0 ? P.me : P.md, pt = (i) => { const n = lado * B[i]; return [P.x[i] - P.tz[i] * n, P.z[i] + P.tx[i] * n]; }; let falta = 0;
    for (let i = 0; i < P.n; i++) { const a = pt(i), b = pt((i + 1) % P.n), d = Math.hypot(b[0] - a[0], b[1] - a[1]); let u = falta; while (u < d) { const p = passo(i); f(a[0] + ((b[0] - a[0]) * u) / d, a[1] + ((b[1] - a[1]) * u) / d, Math.atan2(b[1] - a[1], b[0] - a[0]), i); u += p; } falta = u - d; }
  }
  barreiras() {
    const { P, mats } = this, blocos = [], pneus = [], lonas = [];
    // Pilha de pneus por fora das curvas em que se chega rápido; bloco de plástico no resto.
    const fora = [-1, 1].map((l) => { const q = new Uint8Array(P.n); for (let i = 0; i < P.n; i++) if (-P.k[i] * l > 0.05) for (let j = -7; j <= 7; j++) q[volta(i + j, P.n)] = 1; return q; });
    [-1, 1].forEach((l, k) => { let n = 0; this.beirada(l, (i) => (fora[k][i] ? 0.6 : 1.02), (x, z, yaw, i) => { n++; const nx = -P.tz[i] * l, nz = P.tx[i] * l; if (fora[k][i]) pneus.push([x + nx * 0.3, z + nz * 0.3, n]); else blocos.push([x + nx * 0.17, z + nz * 0.17, yaw, n]); }); });
    const m = new Monta(), sec = (x, f) => [[-0.17, 0], [0.17, 0], [0.155, 0.16], [0.1, 0.3], [0.092, 0.56], [0.06, 0.62], [-0.06, 0.62], [-0.092, 0.56], [-0.1, 0.3], [-0.155, 0.16]].map(([z, y]) => [x, y * f, z * f]);
    m.tinta(0xffffff, 'plastico').loft([sec(-0.5, 0.94), sec(-0.485, 1), sec(0.485, 1), sec(0.5, 0.94)], { vinco: 32 }); const q = new THREE.Quaternion(), e = new THREE.Euler(), u = new THREE.Vector3(1, 1, 1), poe = (x, y, z, ry, cor, luz) => ({ m: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(0, ry, 0)), u), c: new THREE.Color(cor).multiplyScalar(luz * this.luz(x, z) + 0.12) });
    this.copias(m.geometrias().get('plastico'), mats.plastico, blocos.map(([x, z, yaw, n]) => poe(x, -0.01, z, -yaw, Math.floor(n / 2) % 2 ? 0xf0ede4 : 0xd23a2a, 0.75)));
    const t = new Monta(); t.tinta(0xffffff, 'borracha').torno([[0.15, 0.012], [0.2, 0], [0.275, 0.008], [0.298, 0.045], [0.298, 0.15], [0.275, 0.187], [0.2, 0.195], [0.15, 0.183]], { lados: 14, vinco: 50 }); const R = this.r;
    this.copias(t.geometrias().get('borracha'), mats.borracha, pneus.flatMap(([x, z, n]) => [0, 1, 2].map((a) => poe(x + (R() - 0.5) * 0.04, a * 0.196, z + (R() - 0.5) * 0.04, R() * 6, a === 1 ? 0x2a2c31 : Math.floor(n / 3) % 2 ? 0xe9e6dc : 0xcf3828, 0.72))));
    // Lonas dos patrocinadores, presas nos blocos da reta e das saídas de curva.
    const nomes = [['KARTÓDROMO PNEU CARECA', PAPEL, VIVO], ['ASSOMBRO MOTORES', TINTA, MOSTARDA], ['RÁDIO BARRANCO', AZUL, PAPEL], ['PENSÃO DONA IVONE: TEM VAGA', MOSTARDA, TINTA], ['GALERIA CENTRAL', VIVO, PAPEL], ['CHAVE VIRADA IMÓVEIS', PAPEL, AZUL]];
    const folha = pintada(1024, 768, (g) => nomes.forEach(([s, f, l], i) => { g.fillStyle = f; g.fillRect(0, i * 128, 1024, 128); g.fillStyle = l; g.fillRect(0, i * 128, 1024, 9); g.fillRect(0, i * 128 + 119, 1024, 9); letra(g, s, 512, i * 128 + 64, 940, 92, l); })), LM = new THREE.MeshStandardMaterial({ map: folha, roughness: 0.8, vertexColors: true, side: THREE.DoubleSide }), Q = [], U = [], C = [];
    const lona = (s, l, j) => { const n = 5, comp = 4.4, B = l < 0 ? P.me : P.md, pt = (a) => { const v = s + (a / n - 0.5) * comp, r = l * (entre(P, B, v) - 0.015), o = lugar(P, v, r); return [o.x, o.z]; }; for (let a = 0; a < n; a++) { const p = pt(a), w = pt(a + 1), u0 = l < 0 ? a / n : 1 - a / n, u1 = l < 0 ? (a + 1) / n : 1 - (a + 1) / n, v0 = 1 - (j + 1) / 6, v1 = 1 - j / 6; for (const [xz, y, uu, vv] of [[p, 0.06, u0, v0], [w, 0.06, u1, v0], [w, 0.6, u1, v1], [p, 0.06, u0, v0], [w, 0.6, u1, v1], [p, 0.6, u0, v1]]) { Q.push(xz[0], y, xz[1]); U.push(uu, vv); const k = 0.62 * this.luz(xz[0], xz[1]) + 0.18; C.push(k, k, k); } } };
    for (let i = 0; i < 9; i++) lona(LARGADA - 26 + i * 6.6, -1, i % 6); for (let i = 0; i < 6; i++) lona(LARGADA - 14 + i * 9, 1, (i * 2 + 1) % 6); for (const [s, l] of [[152, -1], [168, 1], [262, -1], [330, 1], [345, 1], [352, -1], [372, 1], [455, -1], [500, 1]]) if (!fora[l < 0 ? 0 : 1][volta(Math.round(s / P.ds), P.n)]) lonas.push([s, l]); lonas.forEach(([s, l], i) => lona(s, l, (i * 5 + 2) % 6));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(Q, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.computeVertexNormals(); const L = new THREE.Mesh(g, LM); L.receiveShadow = true; this.cena.add(L);
  }

  // Torres com seis refletores, o halo de cada uma e o facho no ar úmido da noite.
  luminarias() {
    const { mats } = this, m = new Monta(), H = 11.5, halo = [], fachos = [];
    for (const [x, z] of this.torres) {
      // Vira para o trecho de pista mais perto.
      let d0 = 1e9, ax = 0, az = 0; for (let i = 0; i < this.P.n; i += 3) { const d = (this.P.x[i] - x) ** 2 + (this.P.z[i] - z) ** 2; if (d < d0) { d0 = d; ax = this.P.x[i]; az = this.P.z[i]; } }
      const yaw = Math.atan2(az - z, ax - x);
      m.em(x, 0, z, () => {
        m.tinta(0x59606a, 'metal').tubo([[0, 0, 0], [0, H * 0.5, 0], [0, H, 0]], (u) => 0.13 - 0.06 * u, { lados: 10 }); m.tinta(0x8a8f96, 'fosco').caixa(0.7, 0.3, 0.7, 0, 0.14, 0, { r: 0.04 });
        m.em(0.1, H, 0, () => { m.tinta(0x3b4149, 'metal'); for (const y of [-0.42, 0.42]) m.caixa(0.07, 0.07, 2.3, 0, y, 0); for (const zz of [-0.95, 0, 0.95]) m.caixa(0.06, 0.95, 0.06, 0, 0, zz); for (const y of [-0.42, 0.42]) for (const zz of [-0.78, 0, 0.78]) { m.tinta(0x22262c, 'plastico').caixa(0.2, 0.36, 0.52, 0.12, y, zz, { r: 0.04, rz: -0.5 }); m.tinta(new THREE.Color(9, 8.2, 6.6), 'luz').caixa(0.02, 0.28, 0.44, 0.22, y - 0.05, zz, { rz: -0.5 }); } }, { rz: 0 });
      }, { ry: -yaw });
      halo.push([x + Math.cos(yaw) * 0.4, H, z + Math.sin(yaw) * 0.4]); fachos.push([x, z, yaw]);
    }
    this.cena.add(veste(m.geometrias(), mats, { sombra: false, recebe: false })); // (a torre não faz sombra: a luz sai dela)
    const tex = pintada(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); for (let i = 0; i <= 24; i++) { const t = i / 24; r.addColorStop(t, `rgba(255,236,204,${0.7 * Math.exp(-((t / 0.07) ** 2)) + 0.26 * (1 - t) ** 3.4})`); } g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
    const sm = new THREE.SpriteMaterial({ map: tex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.85, fog: false }); for (const [x, y, z] of halo) { const s = new THREE.Sprite(sm); s.position.set(x, y, z); s.scale.setScalar(9); s.renderOrder = 6; this.cena.add(s); }
    // Facho: cone aberto que some nas beiras e perto do chão.
    const cone = new THREE.CylinderGeometry(0.8, 6.5, 11, 28, 1, true), fm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: {}, vertexShader: 'varying float vY; varying vec3 vN, vV; void main() { vY = uv.y; vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: 'varying float vY; varying vec3 vN, vV; void main() { float b = pow(abs(dot(normalize(vN), normalize(vV))), 2.6); gl_FragColor = vec4(vec3(1.0, 0.92, 0.78) * b * pow(vY, 1.9) * 0.06, 1.0); }' });
    for (const [x, z, yaw] of fachos) { const c = new THREE.Mesh(cone, fm); c.position.set(x + Math.cos(yaw) * 3.4, H - 5.4, z + Math.sin(yaw) * 3.4); c.rotation.set(0, -yaw, 0.5, 'YXZ'); c.renderOrder = 6; this.cena.add(c); }
  }

  portico() {
    const { P, mats } = this, o = lugar(P, LARGADA + 0.4, 0), w = entre(P, P.w, LARGADA) + 1.5, H = 4.6, m = new Monta(), G = new THREE.Group(); G.position.set(o.x, 0, o.z); G.rotation.y = -o.yaw; this.cena.add(G);
    m.tinta(0x2c3139, 'metal'); for (const l of [-1, 1]) for (const [a, b] of [[-0.2, -0.2], [0.2, -0.2], [0, 0.2]]) m.tubo([[a, 0, l * w + b], [a, H + 1.2, l * w + b]], 0.035, { lados: 8 });
    for (const l of [-1, 1]) for (let y = 0.3; y < H + 1; y += 0.62) { m.tubo([[-0.2, y, l * w - 0.2], [0.2, y + 0.31, l * w - 0.2]], 0.014, { lados: 5 }); m.tubo([[0.2, y + 0.31, l * w - 0.2], [0, y + 0.62, l * w + 0.2]], 0.014, { lados: 5 }); }
    for (const y of [H, H + 1.2]) for (const x of [-0.2, 0.2]) m.tubo([[x, y, -w], [x, y, w]], 0.035, { lados: 8 }); for (let z = -w; z < w - 0.3; z += 0.75) m.tubo([[0.2, H, z], [0.2, H + 1.2, z + 0.75]], 0.014, { lados: 5 });
    // Semáforo: três pares de luzes numa caixa preta.
    m.tinta(0x111317, 'plastico').caixa(0.16, 0.62, 1.9, -0.32, H - 0.42, 0, { r: 0.05 }); this.bulbos = []; G.add(veste(m.geometrias(), mats));
    for (let i = 0; i < 3; i++) for (const y of [-0.14, 0.14]) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.105, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2).rotateZ(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x1b0605 })); b.position.set(-0.4, H - 0.42 + y, (i - 1) * 0.58); b.scale.x = 0.6; G.add(b); this.bulbos.push([i, b.material]); }
    const placa = (a, b) => pintada(2048, 256, (g, L, A) => { g.fillStyle = TINTA; g.fillRect(0, 0, L, A); for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) { g.fillStyle = PAPEL; g.fillRect(i * 32 - 16, j * 64, 32, 64); g.fillRect(L - i * 32 - 16, j * 64, 32, 64); } a(g, L, A); }), frente = placa((g) => { letra(g, 'LARGADA', 640, 128, 620, 210, PAPEL); g.fillStyle = VIVO; g.fillRect(990, 22, 740, 212); letra(g, 'E CHEGADA, COM SORTE', 1360, 128, 690, 128, PAPEL); }), tras = placa((g, L) => { g.fillStyle = MOSTARDA; g.fillRect(310, 22, L - 620, 212); letra(g, 'PNEU CARECA: FREIE COM FÉ', L / 2, 128, L - 700, 168, TINTA); });
    for (const [t, x, ry] of [[frente, -0.27, -Math.PI / 2], [tras, 0.27, Math.PI / 2]]) { const q = new THREE.Mesh(new THREE.PlaneGeometry(2 * w - 0.5, 1.2), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.42 })); q.position.set(x, H + 0.6, 0); q.rotation.y = ry; G.add(q); }
    // Bandeira quadriculada ao vento, no pé do pórtico.
    const pano = pintada(256, 160, (g) => { for (let i = 0; i < 8; i++) for (let j = 0; j < 5; j++) { g.fillStyle = (i + j) % 2 ? TINTA : PAPEL; g.fillRect(i * 32, j * 32, 32, 32); } }), bm = new THREE.MeshStandardMaterial({ map: pano, side: THREE.DoubleSide, roughness: 0.9 }); this.vento = { value: 0 };
    bm.onBeforeCompile = (s) => { s.uniforms.uT = this.vento; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', 'vec3 transformed = position; float k = uv.x; transformed.z += (sin(k * 7.0 - uT * 6.0) * 0.16 + sin(k * 12.0 - uT * 9.0) * 0.05) * k; transformed.y -= k * k * 0.12;'); };
    const b = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.05, 18, 6).translate(0.85, 0, 0), bm); b.position.set(0.1, H + 2.5, -w); b.castShadow = true; G.add(b); const h = new Monta(); h.tinta(0xd9dde0, 'metal').tubo([[0.1, H + 1, -w], [0.1, H + 3.1, -w]], 0.025, { lados: 8 }); G.add(veste(h.geometrias(), mats));
  }
  semaforo(n) { for (const [i, m] of this.bulbos) { if (n === 4) m.color.setRGB(0.4, 7, 1.2); else if (n > i) m.color.setRGB(8, 0.55, 0.3); else m.color.set(0x1b0605); } }

  arquibancada() {
    const { mats } = this, A = ARQ, m = new Monta(), fundo = A.filas * A.fundo, lug = [], R = rng(31), topo = A.base + A.filas * A.sobe;
    m.em(A.x, 0, A.z, () => {
      for (let i = 0; i < A.filas; i++) { const h = A.base + i * A.sobe, z = -(i + 0.5) * A.fundo; m.tinta(0x9a9b99, 'fosco').caixa(A.larg, h, A.fundo, 0, h / 2, z); m.tinta([0xd23a2a, 0xe9e5d8][i % 2], 'plastico').caixa(A.larg - 0.4, 0.05, 0.34, 0, h + 0.34, z - 0.12, { r: 0.015 }); m.tinta(0x5b6068, 'metal'); for (let x = -A.larg / 2 + 1; x < A.larg / 2; x += 2.4) m.caixa(0.05, 0.32, 0.05, x, h + 0.16, z - 0.12);
        for (let x = -A.larg / 2 + 0.7; x < A.larg / 2 - 0.5; x += 0.58) if (R() < 0.6) lug.push({ x: A.x + x, y: h - 0.06, z: A.z + z - 0.02, ry: 0, fan: R() < 0.5 ? 0 : 1, r: i, org: false, vazio: false }); }
      // Cobertura de telha vermelha sobre pilares, com lâmpada de tubo por baixo.
      const y1 = topo + 2.5, y0 = topo + 1.9; m.tinta(0x3b4149, 'metal'); for (let x = -A.larg / 2; x <= A.larg / 2 + 0.1; x += A.larg / 6) { m.caixa(0.14, y0, 0.14, x, y0 / 2, 0.2); m.caixa(0.14, y1, 0.14, x, y1 / 2, -fundo - 0.1); m.tubo([[x, y0, 0.2], [x, y1, -fundo - 0.1]], 0.05, { lados: 6 }); }
      const N = 80, tel = (z, y) => Array.from({ length: N + 1 }, (_, i) => [-A.larg / 2 - 0.8 + ((A.larg + 1.6) * i) / N, y + (i % 2 ? 0.05 : -0.01), z]), a0 = tel(1.5, y0 - 0.04), a1 = tel(-fundo - 0.9, y1 + 0.14); m.tinta(0xc23626, 'fosco').loft([[...a0, ...a0.map(([x, y, z]) => [x, y - 0.05, z]).reverse()], [...a1, ...a1.map(([x, y, z]) => [x, y - 0.05, z]).reverse()]], { vinco: 20 });
      m.tinta(new THREE.Color(5, 4.7, 4), 'luz'); for (let x = -A.larg / 2 + 3; x < A.larg / 2; x += 5.6) m.caixa(1.3, 0.06, 0.1, x, y0 + 0.02, -1.1); m.tinta(0x3b4149, 'metal').caixa(A.larg, 0.05, 0.05, 0, A.base + 0.95, 0.1); for (let x = -A.larg / 2; x <= A.larg / 2; x += 2) m.caixa(0.04, 0.95, 0.04, x, A.base + 0.48, 0.1);
      m.tinta(0x8b8c88, 'fosco').caixa(A.larg + 12, 0.04, 4.6, 0, -0.01, 2.2);
    });
    this.cena.add(veste(m.geometrias(), mats)); this.povo = new Crowd(this.cena, this.mundo.renderer, null, lug); this.povo.cadeiras.visible = this.povo.bandeiras.visible = false; this.povo.setShade(1.05);
    const t = pintada(1024, 96, (g) => { g.fillStyle = PAPEL; g.fillRect(0, 0, 1024, 96); letra(g, 'ARQUIBANCADA COBERTA (QUANDO NÃO VENTA)', 512, 48, 980, 78, VIVO); }), q = new THREE.Mesh(new THREE.PlaneGeometry(13, 1.2), new THREE.MeshStandardMaterial({ map: t, roughness: 0.7, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.25 })); q.position.set(A.x, topo + 2.35, A.z + 1.56); this.cena.add(q);
  }

  // Cronometragem: casinha de madeira sobre pilotis, com o recorde escrito a giz virado para a reta.
  cabine(recorde, dono) {
    const { mats } = this, [x, z] = CABINE, m = new Monta(); m.em(x, 0, z, () => {
      m.tinta(0x6d5a44, 'fosco'); for (const a of [-1.3, 1.3]) for (const b of [-0.95, 0.95]) m.caixa(0.14, 1.5, 0.14, a, 0.75, b); m.caixa(3.2, 0.12, 2.5, 0, 1.52, 0); m.tinta(0x2b5fa5, 'fosco').caixa(2.9, 0.9, 2.1, 0, 2.03, 0); m.tinta(new THREE.Color(2.5, 1.9, 1.05), 'luz').caixa(2.7, 0.62, 1.9, 0, 2.82, 0); m.tinta(0x2b5fa5, 'fosco'); for (const a of [-1.4, 0, 1.4]) for (const b of [-1, 1]) m.caixa(0.1, 0.8, 0.1, a, 2.82, b); m.caixa(2.94, 0.2, 2.14, 0, 3.25, 0);
      m.tinta(0xc23626, 'fosco').loft([[[-1.9, 3.35, -1.5], [1.9, 3.35, -1.5], [1.9, 3.43, -1.5], [-1.9, 3.43, -1.5]], [[-1.9, 3.72, 1.5], [1.9, 3.72, 1.5], [1.9, 3.8, 1.5], [-1.9, 3.8, 1.5]]], { vinco: 20 }); m.tinta(0x3b4149, 'metal').tubo([[1.2, 3.6, 0.6], [1.2, 5.4, 0.6]], 0.02, { lados: 6 }); m.tinta(new THREE.Color(7, 0.6, 0.4), 'luz').caixa(0.09, 0.12, 0.09, 1.2, 5.45, 0.6);
      for (let i = 0; i < 6; i++) m.tinta(0x6d5a44, 'fosco').caixa(0.7, 0.05, 0.22, 1.95 + i * 0.22, 1.4 - i * 0.24, 0.4, { ry: Math.PI / 2 });
    }); this.cena.add(veste(m.geometrias(), mats));
    const giz = pintada(1024, 512, (g, w, h) => { g.fillStyle = '#22302b'; g.fillRect(0, 0, w, h); g.strokeStyle = '#8a6a45'; g.lineWidth = 26; g.strokeRect(13, 13, w - 26, h - 26); g.globalAlpha = 0.92; letra(g, 'RECORDE DA PISTA', w / 2, 92, 860, 82, '#e8eee6'); letra(g, recorde, w / 2, 262, 860, 240, '#ffffff'); letra(g, `ASSINADO: ${dono}`, w / 2, 432, 880, 74, '#ffd86b'); }), q = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 1.35), new THREE.MeshStandardMaterial({ map: giz, roughness: 0.95, emissive: 0xffffff, emissiveMap: giz, emissiveIntensity: 0.3 })); q.position.set(x, 1.72, z - 1.33); q.rotation.y = Math.PI; this.cena.add(q);
  }

  // Um bosque em volta e umas poucas árvores no miolo.
  bosque() {
    const { P, mats } = this, R = rng(12), { tipos, folhagem: FM } = arvores();
    const L = []; for (let k = 0; k < 900 && L.length < 78; k++) { const t = R() * 6.283, d = 1 + R() * 0.55, x = Math.cos(t) * 82 * d - 2, z = Math.sin(t) * 58 * d; if (!livre(P, x, z, 4.5) || naReta(x, z, 3) || L.some((q) => Math.hypot(q[0] - x, q[1] - z) < 4)) continue; L.push([x, z, 0.85 + R() * 0.75, R() * 6, Math.floor(R() * 3)]); }
    // Umas poucas no miolo, longe das barreiras.
    for (let x = -60; x < 50; x += 3) for (let z = -34; z < 36; z += 3) if (R() < 0.35 && livre(P, x, z, 4.2) && Math.hypot(x - CABINE[0], z - CABINE[1]) > 6 && !L.some((q) => Math.hypot(q[0] - x, q[1] - z) < 5) && !this.torres.some((q) => Math.hypot(q[0] - x, q[1] - z) < 4)) L.push([x, z, 0.6 + R() * 0.35, R() * 6, Math.floor(R() * 3)]);
    const e = new THREE.Euler(), q = new THREE.Quaternion(); tipos.forEach(([copa, folha], t) => { const l = L.filter((o) => o[4] === t).map(([x, z, s, ry]) => ({ m: new THREE.Matrix4().compose(new THREE.Vector3(x, -0.1, z), q.setFromEuler(e.set(0, ry, 0)), new THREE.Vector3(s, s, s)), c: new THREE.Color().setScalar(0.3 + 0.75 * this.luz(x, z)) })); this.copias(copa, mats.fosco, l); this.copias(folha, FM, l, false); });
  }

  // Morro de casinhas acesas e prédios: um pano pintado bem longe.
  horizonte() {
    const R = rng(8), E = this.mundo.renderer.capabilities.maxTextureSize >= 8192 ? 2 : 1, W = 4096, H = 512, t = pintada(W * E, H * E, (g) => {
      g.scale(E, E);
      const morro = (base, alto, cor, f, casas) => { const y = (x) => base - alto * (0.35 + 0.65 * Math.abs(Math.sin((x / W) * Math.PI * f + f))) * (0.8 + 0.2 * Math.sin(x * 0.011 * f)); g.fillStyle = cor; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 8) g.lineTo(x, y(x)); g.lineTo(W, H); g.fill(); return y; };
      const serra = morro(300, 190, '#12161f', 3, 0), a = morro(400, 220, '#1a1d2a', 4, 1);
      for (let i = 0; i < 2600; i++) { const x = R() * W, y0 = a(x), y = y0 + 6 + R() ** 1.3 * (H - y0 - 30), s = 5 + ((y - 180) / 330) * 9; g.fillStyle = `rgb(${30 + R() * 12},${31 + R() * 9},${48 + R() * 12})`; g.fillRect(x, y, s * 1.7, s * 1.3); if (R() < 0.52) { g.fillStyle = R() < 0.8 ? `rgba(255,${196 + R() * 34},${118 + R() * 60},${0.55 + R() * 0.45})` : 'rgba(190,220,255,.85)'; g.fillRect(x + s * 0.5, y + s * 0.4, s * 0.45, s * 0.42); } }
      for (let i = 0; i < 46; i++) { const x = (i * 89 + R() * 60) % W, w = 30 + R() * 46, h = 90 + R() * 190, y = H - h - 30; g.fillStyle = `rgb(${18 + R() * 8},${20 + R() * 8},${30 + R() * 12})`; g.fillRect(x, y, w, h + 40); for (let b = y + 8; b < H - 24; b += 11) for (let k = x + 5; k < x + w - 7; k += 9) if (R() < 0.4) { g.fillStyle = R() < 0.75 ? 'rgba(255,214,140,.85)' : 'rgba(200,225,255,.75)'; g.fillRect(k, b, 4, 5); } } void serra;
    }), m = new THREE.Mesh(new THREE.CylinderGeometry(260, 260, 62, 72, 1, true), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, transparent: true, fog: false, depthWrite: false })); m.position.y = 27; m.renderOrder = 1001; m.material.color.setScalar(1.15); this.cena.add(m);
  }

  update(dt, festa = 0.35) { this.t += dt; this.vento.value += dt; this.povo.update(dt, festa); }
}

// Um gol: a armação e a rede dele, com o pano dormindo ou acordado.
//
// Só o gol com algum contato é calculado, em passo fixo: o resultado é o mesmo a 30 ou a
// 144 quadros por segundo e na câmera lenta. O cálculo anda até passar do instante do
// quadro e o desenho interpola os dois últimos passos, então nada fica atrasado.
import * as THREE from 'three';
import { tagEnv } from '../common.js';
import { Pano } from '../cloth.js';
import { POSTE, TUBO, CHAO } from './malha.js';
import { Corpos } from './corpos.js';
import { desenhaFios } from './fios.js';

export const PASSO = 1 / 180;
const VOLTAS = 2;           // passadas por todos os fios em cada passo...
const JUNTO = 8;            // ...e, em cada uma, as que só os fios em volta da bola levam
const VIZINHO = 0.55;       // até onde vai esse "em volta" (m)
const AR = 1, AR2 = 0.02;   // o ar freia o fio: parte fixa e a que cresce com a velocidade
const QUIETO = 0.05;        // abaixo disto (m/s) a rede pode dormir
const VENTO = 0.014;        // balanço com a rede dormindo (m)

const calmo = window.matchMedia('(prefers-reduced-motion: reduce)');
const branco = new THREE.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 0.4 });
const metal = new THREE.MeshStandardMaterial({ color: 0xa9adb3, roughness: 0.55, metalness: 0.3 });
const DE_CAMPO = { traves: branco, tras: metal, presas: branco }; // o ferro e as presilhas do gol do estádio

// Junta tubos numa geometria só: [raio, lados, ponta, ponta].
function tubos(lista) {
  const pos = [], nor = [], ind = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3();
  const cima = new THREE.Vector3(0, 1, 0), a = new THREE.Vector3(), b = new THREE.Vector3(), um = new THREE.Vector3(1, 1, 1);
  for (const [r, lados, p0, p1] of lista) {
    a.set(...p0); b.set(...p1);
    const g = new THREE.CylinderGeometry(r, r, a.distanceTo(b), lados), base = pos.length / 3, P = g.attributes.position, N = g.attributes.normal;
    m.compose(v.copy(a).add(b).multiplyScalar(0.5), q.setFromUnitVectors(cima, b.sub(a).normalize()), um);
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(m); pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(N, i).applyQuaternion(q); nor.push(v.x, v.y, v.z);
    }
    for (const i of g.index.array) ind.push(base + i);
    g.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(ind);
  return g;
}

// Presilhas que prendem a rede nos tubos, uma por amarra.
function presilhas(M) {
  const L = 0.009;
  return tubos(M.amarras.map(([d, y, z, onde]) => {
    const e = onde === 'travessao' || onde === 'barra' ? [0, 0, L] : onde === 'teto' ? [L, 0, 0] : [0, L, 0];
    const r = (onde === 'travessao' || onde === 'trave' ? POSTE : TUBO) + 0.0035;
    return [r, onde === 'travessao' || onde === 'trave' ? 16 : 10, [d - e[0], y - e[1], z - e[2]], [d + e[0], y + e[1], z + e[2]]];
  }));
}

export class Gol {
  // lado: 1 o gol da direita, -1 o da esquerda (espelhado: d cresce para trás nos dois). G: medidas (malha.js).
  constructor(scene, lado, luz, G, ferro = DE_CAMPO) {
    this.lado = lado; this.luz = luz; this.G = G; this.ferro = ferro;
    const { HL, GH, Z, D } = G;
    this.grp = tagEnv(new THREE.Group());
    this.grp.position.x = lado * HL; this.grp.scale.x = lado;
    scene.add(this.grp);
    const traves = [-Z, Z].map((z) => [POSTE, 20, [0, 0, z], [0, GH, z]]);
    traves.push([POSTE, 20, [0, GH, -Z - POSTE], [0, GH, Z + POSTE]]);
    const tras = [[TUBO, 10, [D, GH, -Z - TUBO], [D, GH, Z + TUBO]]];
    for (const z of [-Z, Z]) tras.push([TUBO, 10, [D, 0, z], [D, GH, z]], [TUBO, 10, [POSTE, GH, z], [D, GH, z]]);
    for (const [l, m] of [[traves, ferro.traves], [tras, ferro.tras]]) { const q = new THREE.Mesh(tubos(l), m); q.castShadow = true; this.grp.add(q); }
    this.corpos = new Corpos(G);
    this.roupas = new Map();   // malha → pano e desenho dela (o nível baixo usa outra)
    this.r = null;
    this.acordado = false;
    this.falta = 0;            // tempo ainda por calcular (negativo: já está adiantado)
    this.quieto = 0; this.desde = 9; this.vento = 1;
  }

  veste(M) {
    let r = this.roupas.get(M);
    if (!r) {
      r = { M, pano: new Pano(M), presas: new THREE.Mesh(presilhas(M), this.ferro.presas), ...desenhaFios(M, this.luz) };
      this.roupas.set(M, r);
    }
    if (this.r) this.grp.remove(this.r.rede, this.r.sombra, this.r.presas);
    this.grp.add(r.rede, r.sombra, r.presas);
    this.r = r;
    this.volta();
  }

  // Rede como nova: parada na forma de repouso.
  volta() {
    this.r.pano.copia(this.r.M.repouso);
    this.acordado = false; this.falta = 0; this.quieto = 0; this.desde = 9;
    this.r.bola.set(0, -9, 0);
    this.publica(1);
  }

  acorda() { if (!this.acordado) { this.acordado = true; this.falta = 0; this.quieto = 0; } }

  // Anda dt segundos. bola: BolaNaRede deste gol, ou null. Devolve o ponto do desenho entre
  // os dois últimos passos.
  anda(dt, bola, agitada) {
    const P = this.r.pano, C = this.corpos, bolaPerto = bola && this.perto(bola);
    if (C.n && C.nosPerto(P)) this.acorda();
    if (bolaPerto && (agitada || bola.rapidez > 0.3)) this.acorda();
    // O vento some antes de a bola chegar e volta depois que tudo assentou.
    const alvo = calmo.matches || agitada || C.n || (bola && bola.rapidez > 0.05) ? 0 : 1;
    this.vento += Math.max(-9 * dt, Math.min(0.5 * dt, alvo - this.vento));
    this.r.vento.value = VENTO * this.vento;
    if (!this.acordado && !bola) return 1;
    this.falta += dt;
    const n = Math.max(0, Math.ceil(this.falta / PASSO - 1e-6));
    let maior = 0;
    for (let i = 1; i <= n; i++) maior = Math.max(maior, this.passo(bola, (i / n)));
    this.falta -= n * PASSO;
    const f = 1 + this.falta / PASSO;
    if (this.acordado) {
      this.publica(f);
      const mexe = bola && bola.rapidez > 0.05;
      this.quieto = n && (maior > QUIETO * QUIETO || mexe) ? 0 : this.quieto + dt;
      if (this.quieto > 0.35) { this.acordado = false; this.publica(1); P.para(); if (!bola) this.falta = 0; }
    }
    return f;
  }

  perto(b) { const { GH, Z, D } = this.G; return b.x > -0.6 && b.x < D + 1.8 && Math.abs(b.z) < Z + 1.8 && b.y < GH + 1.4; }

  passo(B, f) {
    const P = this.r.pano, C = this.corpos, h = PASSO, pano = this.acordado, junto = pano && B && this.perto(B);
    // Depois do último empurrão o pano perde o embalo aos poucos, até poder dormir.
    this.desde += h;
    const m = pano ? P.anda(h, AR + 3 * Math.min(1, Math.max(0, this.desde - 1)), AR2, CHAO) : 0;
    if (B) B.integra(h);
    if (junto) P.vizinhanca(B.x, B.y, B.z, VIZINHO);
    for (let i = 0; i < VOLTAS; i++) {
      if (pano) P.cordas(i === 0);
      if (junto) for (let j = 0; j < JUNTO; j++) { B.contatos(P, h); P.cordasPerto((j & 1) === 0); }
      if (B) B.armacao();
      if (pano && C.n && C.empurra(P, f)) this.desde = Math.min(this.desde, 0.5);
    }
    if (junto) { B.contatos(P, h); if (B.toca && B.rapidez > 0.6) this.desde = 0; }
    if (B) B.fecha(h);
    return m;
  }

  // Posições para a placa, no ponto f entre os dois últimos passos.
  publica(f) {
    const { x, p } = this.r.pano, o = this.r.pos.image.data, n = this.r.M.n;
    for (let i = 0, k = 0, q = 0; i < n; i++, k += 3, q += 4) {
      o[q] = p[k] + (x[k] - p[k]) * f; o[q + 1] = p[k + 1] + (x[k + 1] - p[k + 1]) * f; o[q + 2] = p[k + 2] + (x[k + 2] - p[k + 2]) * f;
    }
    this.r.pos.needsUpdate = true;
  }

  // Tira da placa o que é só deste gol (a armação e as roupas; o ferro é de quem o deu).
  dispose() {
    this.grp.removeFromParent();
    for (const m of this.grp.children) m.geometry.dispose();
    for (const r of this.roupas.values()) { for (const m of [r.rede, r.sombra, r.presas]) m.geometry.dispose(); r.rede.material.dispose(); r.sombra.material.dispose(); r.pos.dispose(); }
    this.roupas.clear(); this.r = null;
  }

  // Maior deslocamento, em relação ao repouso, dos nós em volta da bola (medida do lance).
  funda() {
    const { x, nos, nNos } = this.r.pano, o = this.r.M.repouso;
    let m = 0;
    for (let t = 0; t < nNos; t++) { const k = nos[t] * 3; m = Math.max(m, (x[k] - o[k]) ** 2 + (x[k + 1] - o[k + 1]) ** 2 + (x[k + 2] - o[k + 2]) ** 2); }
    return Math.sqrt(m);
  }
}

// Forma de repouso: solta a malha recém-montada e espera ela pender e parar. Faz até
// `passos` passos por chamada; devolve true quando M.repouso fica pronto.
export function assenta(M, passos) {
  const S = M.solta ||= { pano: new Pano(M), t: 0 }, P = S.pano;
  for (; passos > 0 && S.t < 2.2; passos--, S.t += PASSO) {
    P.anda(PASSO, S.t < 0.8 ? 4 : 9, AR2, CHAO);
    for (let i = 0; i < VOLTAS; i++) P.cordas(i === 0);
  }
  if (S.t < 2.2) return false;
  M.repouso = P.x; M.solta = null;
  return true;
}

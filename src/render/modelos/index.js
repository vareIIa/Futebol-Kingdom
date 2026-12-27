// Modelos prontos do jogo (feitos na oficina, tools/modelos): torcida, banco, câmera, taça, vestiário.
//   const M = await modelo('taca-liga');  M.niveis[0] = geometria mais detalhada, M.material() = material
// Cada arquivo é lido uma vez. Sem o arquivo, modelo() devolve null e quem chamou segue sem ele.
import * as THREE from 'three';
import { abreNormal, le, solta } from './arquivo.js';
import { materialModelo } from './material.js';
import { boneco } from './pose.js';

// (A cópia estável lê os mesmos arquivos, que ficam só na raiz.)
const PASTA = new URL(import.meta.url.includes('/estavel/src/') ? '../../../../assets/modelos/' : '../../../assets/modelos/', import.meta.url), lidos = new Map();

function geometria({ P, N, D, I, J, W }) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(solta(P), 3)); g.setAttribute('normal', new THREE.BufferAttribute(abreNormal(N), 3));
  g.setAttribute('aMat', new THREE.BufferAttribute(D, 4, true)); if (J) { g.setAttribute('skinIndex', new THREE.BufferAttribute(J, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4, true)); } g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingBox(); g.computeBoundingSphere(); return g;
}
export function monta(dados) {
  const m = { ...dados, niveis: dados.niveis.map(geometria), material: (o) => materialModelo(dados.mats, { pintura: dados.pintura, ...o }) };
  // Com esqueleto: boneco(nível, material) = malha com ossos próprios, pronta para pose.js.
  if (dados.ossos) m.boneco = (i, mat) => boneco(m.niveis[i], mat, dados.ossos);
  return m;
}
export function modelo(nome) {
  if (!lidos.has(nome)) lidos.set(nome, fetch(new URL(nome + '.bin', PASTA)).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then((b) => monta(le(b))).catch((e) => { console.warn('modelo ' + nome + ': ' + e.message); return null; }));
  return lidos.get(nome);
}

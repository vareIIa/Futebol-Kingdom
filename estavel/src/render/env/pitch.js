// Gramado: chão com fio, faixas do corte, linhas e dano, tudo calculado na placa de
// vídeo (grama/chao.js) sobre texturas geradas no carregamento (grama/texturas.js).
import * as THREE from 'three';
import { tagEnv } from './common.js';
import { texturasDaGrama } from './grama/texturas.js';
import { CHAO, materialDoChao, uniformes } from './grama/chao.js';

// userData.sheen: contraste das faixas (times.js). userData.grama: os uniformes que o
// dano (dano.js) e o volume (grama/volume.js) dividem com o chão.
export function buildPitch(renderer) {
  const U = uniformes(texturasDaGrama(renderer));
  const mesh = tagEnv(new THREE.Mesh(new THREE.PlaneGeometry(CHAO[0] * 2, CHAO[1] * 2), materialDoChao(U)));
  mesh.rotation.x = -Math.PI / 2;
  mesh.receiveShadow = true;
  mesh.userData.sheen = U.uFaixa; mesh.userData.grama = U;
  return mesh;
}

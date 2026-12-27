// Pregas finas do tecido: um relevo que se repete, com vincos compridos de pontas finas,
// sorteados. A grade do pano (pano.js) faz as dobras grandes; estas entram onde o pano sobra
// (sombreador.js), menores do que a distância entre dois pontos dela.
import * as THREE from 'three';

const N = 256, LADO = 0.45; // pontos e metros de uma repetição
// Colunas e linhas da grade → repetições (perto de 2 cm por ponto).
export const PREGAS_ESC = [0.0225 / LADO, 0.0200 / LADO];

let textura = null;
export function pregas() {
  if (textura) return textura;
  let s = 20260731; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  const H = new Float32Array(N * N);
  // Cada vinco: um lombo com um vale do lado, encurvado, que some nas pontas.
  for (let q = 0; q < 210; q++) {
    const g = q < 60, x0 = rnd() * N, y0 = rnd() * N, comp = (g ? 34 + rnd() * 46 : 14 + rnd() * 30), larg = (g ? 4.5 + rnd() * 4 : 2.2 + rnd() * 2.2), alt = (g ? 1.0 : 0.45) * (0.5 + rnd() * 0.7) * (rnd() < 0.5 ? -1 : 1);
    // Deitados e em diagonal na maioria; alguns de pé.
    const a = (rnd() < 0.72 ? (rnd() - 0.5) * 1.5 : Math.PI / 2 + (rnd() - 0.5) * 0.8), c = Math.cos(a), e = Math.sin(a), curva = (rnd() - 0.5) * 0.012, R = Math.ceil(comp + larg * 3);
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const t = (dx * c + dy * e) / comp; if (t < -1 || t > 1) continue;
      const w = larg * (0.45 + 0.55 * (1 - t * t)), n = (-dx * e + dy * c + curva * t * t * comp * comp) / w; if (n < -3 || n > 3) continue;
      const k = (1 - t * t) * (1 - t * t), i = (((Math.round(y0) + dy) % N) + N) % N * N + (((Math.round(x0) + dx) % N) + N) % N;
      H[i] += alt * k * larg * 0.30 * (Math.exp(-n * n) - 0.55 * Math.exp(-(n - 1.3) * (n - 1.3)));
    }
  }
  const D = new Uint8Array(N * N * 4), at = (x, y) => H[((y + N) % N) * N + (x + N) % N];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const nx = -(at(x + 1, y) - at(x - 1, y)) / 2, ny = -(at(x, y + 1) - at(x, y - 1)) / 2, l = Math.hypot(nx, ny, 1), i = (y * N + x) * 4;
    D[i] = (nx / l * 0.5 + 0.5) * 255; D[i + 1] = (ny / l * 0.5 + 0.5) * 255; D[i + 2] = Math.max(0, Math.min(255, 128 + at(x, y) * 40)); D[i + 3] = 255;
  }
  textura = new THREE.DataTexture(D, N, N, THREE.RGBAFormat);
  textura.wrapS = textura.wrapT = THREE.RepeatWrapping; textura.magFilter = THREE.LinearFilter; textura.minFilter = THREE.LinearMipmapLinearFilter; textura.generateMipmaps = true; textura.anisotropy = 4; textura.needsUpdate = true;
  return textura;
}

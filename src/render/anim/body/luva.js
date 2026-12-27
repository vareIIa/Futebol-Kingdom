// Luva do goleiro visto de perto: o modelo da oficina (assets/modelos/luva-01.bin) preso ao
// antebraço, à mão e às duas juntas dos dedos. Uma malha por goleiro, com as duas mãos. De
// longe vale a luva simples da malha do corpo (braco.js), que também fica se o arquivo faltar.
//
// O modelo é a mão esquerda em pé: dedos para +y, palma para +z, polegar para -x; a direita é o
// espelho dela. Aqui ele vai para o referencial do osso da mão (x para a frente, dedos para -y,
// palma para dentro) uma vez só: a mesma malha serve a qualquer porte, e quem acerta a grossura
// do punho de cada um é a matriz de repouso do osso.
import * as THREE from 'three';
import { modelo } from '../../modelos/index.js';
import { coresLuva } from './atlas.js';
import { FTIP_D, KNUCKLE_D, WRIST_D, lerp, smooth } from './geo.js';

const COMECA = 0.475, ALTO = 0.955;            // onde o punho começa no braço (d, como em braco.js); escala ao comprido
const EIXO_X = 0.0175, EIXO_Z = -0.0095;       // meio do punho no modelo
const PUNHO = [0.93, 1.16], MAO = [0.90, 0.90]; // escala em x e z do punho e da mão
const PALMA = 0.006;                           // a mão vem para o lado da palma: fica no eixo do braço
let M = null; const donos = new Set(), geos = [];
export const pronta = () => !!M;

// Pesos no ponto (x, y) do modelo: antebraço, mão, base e ponta dos dedos (o polegar é todo da mão).
function pesos(x, y, o) {
  const m = smooth(0.054, 0.100, y), dedo = smooth(0.168, 0.196, y) * (1 - (y < 0.202 ? smooth(-0.046, -0.058, x) : 0)), ponta = dedo * smooth(0.212, 0.238, y);
  o[0] = 1 - m; o[1] = m * (1 - dedo); o[2] = m * (dedo - ponta); o[3] = m * ponta;
}
function geometria(nivel) {
  if (geos[nivel]) return geos[nivel];
  const de = M.niveis[nivel], P = de.attributes.position.array, N = de.attributes.normal.array, D = de.attributes.aMat.array, I = de.index.array, n = P.length / 3;
  const p = new Float32Array(n * 6), q = new Float32Array(n * 6), d = new Uint8Array(n * 8), si = new Uint8Array(n * 8), sw = new Float32Array(n * 8), idx = new Uint16Array(I.length * 2), w = [0, 0, 0, 0];
  for (let i = 0; i < n; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], t = smooth(0.058, 0.098, y), kx = lerp(PUNHO[0], MAO[0], t), kz = lerp(PUNHO[1], MAO[1], t);
    const hx = -(x - EIXO_X) * kx, hy = WRIST_D - COMECA - y * ALTO, hz = (z - EIXO_Z) * kz + PALMA * t;
    let nx = -N[i * 3] / kx, ny = -N[i * 3 + 1] / ALTO, nz = N[i * 3 + 2] / kz; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    pesos(x, y, w);
    for (let s = 0; s < 2; s++) {
      const k = i + s * n, e = s ? -1 : 1;
      p[k * 3] = hx; p[k * 3 + 1] = hy; p[k * 3 + 2] = hz * e; q[k * 3] = nx; q[k * 3 + 1] = ny; q[k * 3 + 2] = nz * e;
      for (let c = 0; c < 4; c++) { d[k * 4 + c] = D[i * 4 + c]; si[k * 4 + c] = s * 4 + c; sw[k * 4 + c] = w[c]; }
    }
  }
  for (let i = 0; i < I.length; i += 3) { idx[i] = I[i]; idx[i + 1] = I[i + 1]; idx[i + 2] = I[i + 2]; const o = I.length + i; idx[o] = I[i] + n; idx[o + 1] = I[i + 2] + n; idx[o + 2] = I[i + 1] + n; }
  const g = geos[nivel] = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(q, 3)); g.setAttribute('aMat', new THREE.BufferAttribute(d, 4, true));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

// Do referencial da mão (onde a malha está) para o de cada osso, na pose de repouso.
function repouso(inv, L) {
  const kp = 1 + 0.12 * L.b, km = 1 + 0.04 * L.b; // punho e mão de quem é mais forte
  for (let s = 0; s < 2; s++) {
    const e = s ? 1 : -1;
    [[0.28 - WRIST_D, 0, kp], [0, 0, km], [KNUCKLE_D - WRIST_D, 0.003 * e, km], [FTIP_D - WRIST_D, 0.010 * e, km]].forEach(([y, z, k], c) => inv[s * 4 + c].makeScale(k, 1, k).setPosition(0, y, z));
  }
}

// Cria (ou atualiza) a luva do goleiro. Chamado no nascimento, na troca de aparência e na de uniforme.
export function calca(v, st) {
  donos.add(v); const L = st.look;
  if (!M || !st.gk) { if (st.luva) st.luva.visible = false; return; }
  if (!st.luva) {
    const B = st.B, ossos = []; for (const s of ['L', 'R']) ossos.push(B['el' + s], B['ha' + s], B['fg' + s], B['ft' + s]);
    const inv = ossos.map(() => new THREE.Matrix4()), m = st.luva = new THREE.SkinnedMesh(geometria(st.hero > 1 ? 0 : 1), M.material());
    repouso(inv, L); m.bind(new THREE.Skeleton(ossos, inv), new THREE.Matrix4()); m.castShadow = true; m.userData.kit = 'luva'; m.name = 'luvas';
    m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 2.0); // (folgada, como a do corpo)
    // Os dois primeiros quadros desenham a luva onde quer que ela esteja: o programa sobe no carregamento, não no lance.
    m.userData.frio = 2; m.frustumCulled = false; m.onAfterRender = () => { if (m.userData.frio > 0 && --m.userData.frio === 0) { m.frustumCulled = true; mostra(st); } };
    v.root.add(m);
  } else repouso(st.luva.skeleton.boneInverses, L);
  const C = coresLuva(L, st.kit); st.luva.material.userData.pinta({ dorso: { cor: C.dorso }, palma: { cor: C.palma }, punho: { cor: C.punho } });
  mostra(st);
}
// De perto, e só quando a malha do corpo já veio sem as mãos (senão seriam duas).
export function mostra(st) { const m = st.luva; if (m) m.visible = m.userData.frio > 0 || (st.gk && st.lod === 0 && !!(st.geo[0] && st.geo[0].luva)); }
export function solta(v, st) { donos.delete(v); const m = st.luva; if (!m) return; m.removeFromParent(); m.material.dispose(); m.skeleton.dispose(); st.luva = null; }

// Lê o arquivo na abertura do jogo; quem já existia sem ele troca de luva quando chegar.
export const chega = (troca) => modelo('luva-01').then((m) => { if (!m) return; M = m; for (const v of donos) troca(v); });

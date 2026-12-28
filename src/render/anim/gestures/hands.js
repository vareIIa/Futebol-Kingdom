// Lugares onde a mão de um jogador vai: cintura, joelhos, cabeça, rosto, cabelo,
// manga, calção, peito, palmas, braço erguido, braço apontando. Cada função pede as
// mãos por aim() (reach.js: palma encostada na malha); o corpo (tronco, joelhos,
// cabeça) é da pose que chama. i: 0 esquerda, 1 direita; w: peso; layer: 0 base,
// 1 por cima do que a mão já fazia. Usado por menu, offball, react e celebrate.
import { clamp } from '../../../sim/util.js';
import { THIGH } from '../rig.js';
import { SH_Y, SH_Z, aim, torsoPt } from './reach.js';

const SG = (i) => (i ? 1 : -1);
const T0 = { on: null, p: [0, 0, 0], n: [0, 0, 0] };
const P3 = [0, 0, 0], F3 = [0, 0, 0], N3 = [0, 0, 0], E3 = [0, 0, 0];
const set3 = (o, x, y, z) => { o[0] = x; o[1] = y; o[2] = z; return o; };

// Na cintura: palma no osso do quadril, dedos para a frente e para baixo, cotovelo
// para fora e um pouco atrás. k: respiração (-1 a 1).
export function onHip(v, i, w, k = 0, layer = 0) {
  const sg = SG(i);
  torsoPt(v, 1.0 + 0.012 * k, 1.28, sg, T0);
  aim(v, i, w, T0.on, T0.p, set3(F3, 0.86, -0.42, -0.26 * sg), set3(N3, -T0.n[0], 0, -T0.n[2]), set3(E3, -0.42, -0.05, sg), 0.24, 0.3, layer);
}
// No joelho (na coxa, logo acima), braço quase esticado segurando o tronco.
export function onKnee(v, i, w, layer = 0) {
  const sg = SG(i);
  aim(v, i, w, (i ? v.legR : v.legL).hip, set3(P3, 0.078, -THIGH + 0.075, sg * 0.012), set3(F3, 0.08, -0.85, -sg * 0.5), set3(N3, -1, 0, 0), set3(E3, -0.35, 0.1, sg), 0.35, 0.3, layer);
}
// Na cabeça: a = quanto para trás do topo (0 testa, 1,57 topo, 2,4 nuca), z = afastamento do meio.
export function onHead(v, i, w, a = 1.75, z = 0.05, layer = 0) {
  const sg = SG(i), s = Math.sin(a), c = Math.cos(a);
  aim(v, i, w, v.head, set3(P3, 0.012 + 0.1 * c, -0.054 + 0.122 * s, sg * z), set3(F3, -0.3 * s, 0.25, -sg), set3(N3, -c, -s, -sg * 0.35), set3(E3, 0.45, 0.1, sg), 0.28, 0.35, layer);
}
// No gramado: palma no chão, f à frente e l para a direita da raiz, dedos para fora. e: para
// onde o cotovelo aponta (na coluna; o lado é o do braço).
export function noGramado(v, i, w, f, l, e, layer = 0) {
  const a = -v.root.rotation.y, c = Math.cos(a), s = Math.sin(a), o = 0.7 * Math.sign(l);
  aim(v, i, w, null, set3(P3, v.root.position.x + f * c - l * s, 0.03, v.root.position.z + f * s + l * c), set3(F3, 0.7 * c - o * s, 0, 0.7 * s + o * c), set3(N3, 0, -1, 0), set3(E3, e[0], e[1], e[2] * SG(i)), 0.05, 0.1, layer);
}
// Cobrindo o rosto (as duas) ou passando a mão nele: y de -0,13 (boca) a 0 (testa), x de lado.
export function onFace(v, i, w, y = -0.05, x = 0.036, up = 1, layer = 0) {
  const sg = SG(i);
  aim(v, i, w, v.head, set3(P3, 0.11, y, sg * x), set3(F3, 0.1, up, -sg * (1.15 - up)), set3(N3, -1, y > -0.05 ? -0.25 : 0, 0), set3(E3, 0.35, -0.85, sg * 0.6), 0.18, 0.22, layer);
}
// Correndo a mão pelo cabelo: a como em onHead, dedos para trás.
export function combHair(v, i, w, a, layer = 0) {
  const sg = SG(i), s = Math.sin(a), c = Math.cos(a);
  aim(v, i, w, v.head, set3(P3, 0.012 + 0.1 * c, -0.054 + 0.118 * s, sg * 0.03), set3(F3, -s, c * 0.8, -sg * 0.45), set3(N3, -c, -s, -sg * 0.12), set3(E3, 0.55, 0.1, sg), 0.25, 0.3, layer);
}
// Mão i segurando a barra da manga do outro braço.
export function onSleeve(v, i, w, tug = 0, layer = 0) {
  const o = 1 - i, sg = SG(o);
  aim(v, i, w, (o ? v.armR : v.armL).skin[0], set3(P3, 0.052, -0.145 + tug, sg * 0.012), set3(F3, 0.1, 0.25, sg), set3(N3, -1, 0, -sg * 0.15), set3(E3, 0.85, -0.8, -sg * 0.6), 0.75, 0.7, layer);
}
// Na lateral da coxa, em cima do calção; y sobe e desce (secar a mão, bater na coxa). gap afasta.
export function onThigh(v, i, w, y = 0, gap = 0, layer = 0) {
  const sg = SG(i);
  aim(v, i, w, v.body, set3(P3, 0.075, -0.04 + y, sg * (0.168 + gap)), set3(F3, 0.3, -1, -0.1 * sg), set3(N3, -0.55, 0, -sg), set3(E3, -1, -0.1, sg * 0.7), 0.12, 0.15, layer);
}
// No peito, do lado sg do corpo (escudo: sg = -1); gap afasta (batendo).
export function onChest(v, i, w, sg = -1, gap = 0, fist = 0, layer = 0) {
  torsoPt(v, 1.35, 0.45, sg, T0);
  const me = SG(i);
  aim(v, i, w, T0.on, set3(P3, T0.p[0] + gap + 0.02 * fist, T0.p[1], T0.p[2]), set3(F3, 0.08, 0.28, -me), set3(N3, -1, 0, 0.1), set3(E3, 0.12, -0.9, me * 0.75), 0.06 + 1.1 * fist, 0.08 + 0.95 * fist, layer);
}
// Palma contra palma em (x, y) da coluna, abertas de ab (0 = encostadas).
export function clapHands(v, w, ab, y, x, layer = 0) {
  for (let j = 0; j < 2; j++) {
    const sg = SG(j);
    aim(v, j, w, v.spine, set3(P3, x, y + sg * 0.012, sg * 0.11 * ab), set3(F3, 0.8, 0.62, -sg * 0.05), set3(N3, 0.05, 0, -sg), set3(E3, -0.35, -1, sg * 0.75), 0.08, 0.1, layer);
  }
}
// Braço erguido, mão aberta para a frente (pedir a bola, impedimento, desculpa). h: altura da mão na coluna.
export function raised(v, i, w, h = 1.0, x = 0.12, z = 0.4, layer = 0) {
  const sg = SG(i);
  aim(v, i, w, v.spine, set3(P3, x, h, sg * z), set3(F3, 0.05, 1, sg * 0.12), set3(N3, 1, -0.05, -sg * 0.2), set3(E3, 0.2, -0.2, sg), 0.0, 0.05, layer);
}
// Braço na direção (x, y, z) do mundo, a partir do ombro. R: até onde a mão vai (0,56 quase esticado; menos, cotovelo dobrado).
export function pointTo(v, i, w, x, y, z, palm = -1, layer = 0, R = 0.56) {
  const m = v.spine.matrixWorld.elements, s = SG(i);
  // O braço não atravessa o peito nem vai para trás das costas: passando disso, ele aponta até onde o ombro deixa
  // e a cabeça faz o resto. (a: à frente do peito · o: para o lado do próprio braço.)
  const a = x * m[0] + y * m[1] + z * m[2], o = s * (x * m[8] + y * m[9] + z * m[10]), h = Math.hypot(a, o);
  if (h > 1e-3) {
    const A = Math.atan2(o, a), B = clamp(A, -0.45, 1.9), da = h * Math.cos(B) - a, d = s * (h * Math.sin(B) - o);
    x += da * m[0] + d * m[8]; y += da * m[1] + d * m[9]; z += da * m[2] + d * m[10];
  }
  const l = Math.hypot(x, y, z) || 1;
  const sx = m[12] + m[4] * SH_Y + m[8] * SG(i) * SH_Z, sy = m[13] + m[5] * SH_Y + m[9] * SG(i) * SH_Z, sz = m[14] + m[6] * SH_Y + m[10] * SG(i) * SH_Z;
  aim(v, i, w, null, set3(P3, sx + x / l * R, sy + y / l * R, sz + z / l * R), set3(F3, x, y, z), set3(N3, 0, palm, 0), set3(E3, -0.4, -0.6, SG(i)), palm < 0 ? 0.35 : 0.02, palm < 0 ? 0.5 : 0.05, layer);
}
// Braços abertos ao lado, palmas para cima ("e aí?"). a: abertura para fora.
export function openArms(v, i, w, y = 0.1, a = 0.46, x = 0.34, layer = 0) {
  const sg = SG(i);
  aim(v, i, w, v.spine, set3(P3, x, y, sg * a), set3(F3, 0.65, 0.2, sg * 0.75), set3(N3, 0.15, 1, 0), set3(E3, -0.4, -1, sg * 0.3), 0.02, 0.08, layer);
}

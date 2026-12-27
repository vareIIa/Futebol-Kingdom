// Camisa: tronco com gola e mangas. Dois tubos, uma superfície só no ombro (shoulder). Do
// peito para baixo ela é solta: reta, folgada, com a barra curva abaixo do quadril; quem a faz
// cair, colar no corpo e balançar é o tecido (pano.js). A roupa de rua (C.cima, roupa/moldes.js)
// usa a mesma construção com outro corte.
import { PECAS, noPano } from './pecas.js';
import { ARM_Z, AX, AZ, BI, BIND_A, chain, clamp, g1, lerp, prof, range, ring, sb, smooth } from './geo.js';
import { noMolde, vBraco, vTronco } from './roupa/moldes.js';
import { HEAD_X, HEAD_Y, headWeight, noPescoco, normalPescoco, sobQueixo } from './head.js';
import { R } from './atlas.js';

// Tronco (camisa): y, frente, costas, meia largura, deslocamento x, expoente.
export const TORSO = [
  [0.800, 0.132, 0.147, 0.206, -0.002, 2.2],
  [0.860, 0.130, 0.146, 0.203, -0.002, 2.2],
  [0.920, 0.128, 0.143, 0.198, -0.001, 2.2],
  [0.990, 0.125, 0.134, 0.190, 0.000, 2.2],
  [1.060, 0.122, 0.125, 0.182, 0.000, 2.2],
  [1.140, 0.123, 0.118, 0.180, 0.002, 2.3],
  [1.230, 0.129, 0.113, 0.186, 0.004, 2.4],
  [1.320, 0.134, 0.112, 0.193, 0.004, 2.5],
  [1.400, 0.126, 0.116, 0.200, 0.000, 2.5],
  [1.450, 0.108, 0.108, 0.191, -0.005, 2.4],
  [1.490, 0.088, 0.094, 0.162, -0.010, 2.3],
  [1.522, 0.072, 0.078, 0.122, -0.012, 2.1],
  [1.545, 0.063, 0.067, 0.084, -0.010, 2.0],
];
// Barra em volta (u: 0 e 0,5 nos lados, 0,25 frente, 0,75 costas): mais comprida atrás, sobe
// na abertura de cada lado.
const TOPO = 1.545;
const barraJogo = (u) => { const c = Math.cos(2 * Math.PI * u); return 0.830 + 0.014 * Math.sin(2 * Math.PI * u) + 0.034 * Math.pow(c * c, 5); };
// Tronco de pele por baixo dela: y, frente, costas, meia largura, x.
const BARRIGA = [
  [0.985, 0.094, 0.098, 0.146, 0.000],
  [1.040, 0.092, 0.092, 0.140, 0.000],
  [1.100, 0.096, 0.090, 0.142, 0.000],
  [1.180, 0.106, 0.092, 0.152, 0.002],
  [1.270, 0.114, 0.096, 0.166, 0.004],
  [1.360, 0.118, 0.102, 0.176, 0.002],
];
// Até onde o vento cola a camisa: a barriga e, do cós para baixo, o calção. Corrido, sem o
// degrau do cós (nele o pano fazia uma prateleira em volta da cintura).
const CORPO = [
  [0.800, 0.122, 0.139, 0.200, 0.000],
  [0.860, 0.122, 0.139, 0.199, 0.000],
  [0.930, 0.121, 0.137, 0.192, 0.000],
  [0.980, 0.116, 0.128, 0.180, 0.000],
  [1.040, 0.111, 0.117, 0.166, 0.000],
  [1.100, 0.108, 0.107, 0.157, 0.000],
  [1.180, 0.109, 0.101, 0.158, 0.002],
  [1.270, 0.115, 0.100, 0.168, 0.004],
  [1.360, 0.119, 0.104, 0.178, 0.002],
];
// Manga a partir do ombro: d, raio frente/trás, raio lado. O alto do ombro é a
// união suave dela com o tronco (shoulder, abaixo).
export const MANGA = { curta: 0.205, longa: 0.515 };
export const SLEEVE = [
  [0.000, 0.050, 0.042],
  [0.030, 0.055, 0.047],
  [0.060, 0.058, 0.051],
  [0.110, 0.063, 0.057],
  [0.160, 0.067, 0.062],
  [0.205, 0.070, 0.065],
];
export const LONG = [
  [0.000, 0.050, 0.042],
  [0.030, 0.055, 0.047],
  [0.080, 0.059, 0.053],
  [0.18, 0.060, 0.057],
  [0.25, 0.054, 0.053],
  [0.285, 0.053, 0.054],
  [0.33, 0.055, 0.056],
  [0.43, 0.050, 0.053],
  [0.515, 0.042, 0.045],
];

// A do goleiro fecha num punho justo, que entra na luva (luva.js).
export const LONG_GOL = [...LONG.slice(0, -2), [0.42, 0.048, 0.050], [0.465, 0.038, 0.039], [0.490, 0.034, 0.034], [0.515, 0.032, 0.032]];

// ---------- ombro ----------
// Camisa e manga são dois tubos, mas uma superfície só: os vértices perto da
// cava são encostados na união suave de tronco, trapézio e manga, a normal sai
// dessa união e os pesos dependem do LUGAR, não da peça. Os dois lados da costura
// andam juntos em qualquer ângulo do braço. De perto a manga acaba na costura
// (edge) e o tronco segue um dedo por baixo dela; de longe a peça que está do lado
// errado afunda alguns milímetros.
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const CA = Math.cos(BIND_A), SA = Math.sin(BIND_A);
const turn = (N, k) => Math.PI / 2 - 2 * Math.PI * k / N;
// KE: a manga esquerda, quando ela é outra (puxada para mostrar o relógio).
export function shoulder(hs, wX, wT, wA, K, near, b, T = TORSO, KE = K) {
  const Y = (y) => (y > 1.03 ? 1.03 + (y - 1.03) * hs : y), yOf = (y0) => (y0 > 1.03 ? 1.03 + (y0 - 1.03) / hs : y0), sy = Y(1.49);
  const v = [], q = [], a0 = [-0.014, Y(1.516), 0.066 * wT], a1 = [-0.004, Y(1.466), 0.172], tr0 = 0.037 * (1 + 0.22 * b), tr1 = 0.035 * (1 + 0.10 * b);
  // O deltoide nasce mais baixo e mais para dentro que o eixo do braço: a linha do
  // ombro desce do pescoço até ele sem degrau, e só depois a manga abre.
  const drop = (d) => 0.036 * (1 - smooth(0.02, 0.15, d));
  const back = (x, y, z) => {
    const yy = yOf(y);
    prof(T, Math.min(yy, 1.545), v);
    const rx = (x > v[3] ? v[0] : v[1]) * wX, rz = v[2] * wT, k = Math.pow(Math.pow(Math.abs(x - v[3]) / rx, v[4]) + Math.pow(z / rz, v[4]), 1 / v[4]);
    // (Perto da gola a parede é quase deitada: a distância na horizontal conta menos.)
    let d = (k - 1) * Math.min(rx, rz) * lerp(1, 0.45, smooth(1.45, 1.5, yy));
    if (yy > 1.545) d = Math.max(d, yy - 1.545);
    const dx = a1[0] - a0[0], dy = a1[1] - a0[1], dz = a1[2] - a0[2], t = clamp(((x - a0[0]) * dx + (y - a0[1]) * dy + (z - a0[2]) * dz) / (dx * dx + dy * dy + dz * dz), 0, 1);
    return smin(d, Math.hypot(x - a0[0] - dx * t, y - a0[1] - dy * t, z - a0[2] - dz * t) - lerp(tr0, tr1, t), 0.03);
  };
  // d ao longo do braço e distância até a manga.
  const along = (y, z) => (sy - y) * CA + (z - ARM_Z) * SA;
  const slv = (x, y, z) => {
    const d = along(y, z), l = (y - sy) * SA + (z - ARM_Z) * CA + drop(d);
    prof(K, Math.max(0, d), q);
    // (Contínua em d = 0: os pesos saem daqui, e um salto serrilha a costura.)
    const rf = q[0] * wA, rs = q[1] * wA, r = (rf + rs) / 2;
    return (Math.hypot(x / rf, l / rs, (Math.min(0, d) * 1.1) / r) - 1) * r;
  };
  const U = (x, y, z) => { z = Math.abs(z); return smin(back(x, y, z), slv(x, y, z), 0.036); };
  const e = 0.001, n = [0, 0, 0];
  const grad = (x, y, z) => { const d = U(x, y, z); n[0] = U(x + e, y, z) - d; n[1] = U(x, y + e, z) - d; n[2] = U(x, y, z + e) - d; const l = Math.hypot(n[0], n[1], n[2]) || 1; n[0] /= l; n[1] /= l; n[2] /= l; return d * e / l; };
  const spine = BI.spine, tilt = (0.055 + 0.17 * (wT - 1)) / 0.135;
  // A cava é um plano, do alto do ombro à axila.
  const seam = (sg) => (x, y, z) => sg * (Math.abs(z) - 0.146 - tilt * (1.52 - yOf(y))) / Math.hypot(1, tilt);
  return {
    sy, drop,
    // Distância até a costura: positiva do lado da manga (sg 1) ou do tronco (sg -1).
    seam,
    // Ponto do braço caído → pose da malha.
    open: (s) => (x, y, z, o) => { const dy = y - sy, dz = (z - ARM_Z * s) * s; o[0] = x; o[1] = sy + dy * CA + dz * SA; o[2] = s * (ARM_Z - dy * SA + dz * CA); return o; },
    // Vértice do tronco: sobe até a união e, do lado da manga, some por baixo dela.
    fit(p, i) {
      const x0 = p[i], y0 = p[i + 1], z0 = p[i + 2];
      if (yOf(y0) < 1.24 || Math.abs(z0) < 0.05) return;
      for (let it = 0; it < 4; it++) { const d = grad(p[i], p[i + 1], p[i + 2]); if (d > -2e-4) break; const m = Math.min(0.01, -d); for (let c = 0; c < 3; c++) p[i + c] += n[c] * m; }
      if (near) return;
      const az = Math.abs(z0), own = 0.004 * smooth(0, 0.012, back(x0, y0, az) - slv(x0, y0, az));
      if (own > 0) for (let c = 0; c < 3; c++) p[i + c] -= n[c] * own;
    },
    // Ponto da manga em d (ao longo) e a (em volta), já na pose da malha. Antes do
    // ombro (d < 0) o tubo entra no tronco e o que sobra para fora acompanha o trapézio.
    point(a, s, d, ins, o, i) {
      const sink = Math.min(0, d) * 0.6 - drop(d), cy = sy - d * CA + sink * SA, cz = ARM_Z + d * SA + sink * CA;
      prof(s < 0 ? KE : K, Math.max(0, d), q);
      const rf = q[0] * wA - ins, rs = q[1] * wA - ins, ux = Math.cos(a) * rf, ul = Math.sin(a) * rs * s, r0 = Math.hypot(ux, ul), dx = ux / r0, dy = (ul / r0) * SA, dz = (ul / r0) * CA;
      let r = r0;
      if (d < 0.11 && !ins) {
        for (let it = 0; it < 5; it++) { const f = U(dx * r, cy + dy * r, cz + dz * r); if (Math.abs(f) < 1e-4) break; r = clamp(r - f, d < 0 ? r0 * 0.2 : r0 * 0.96, r0 + (near ? 0.045 : 0.02)); }
        const x = dx * r, y = cy + dy * r, z = cz + dz * r;
        if (!near) r -= 0.004 * smooth(0, 0.012, slv(x, y, z) - back(x, y, z));
      }
      o[i] = dx * r; o[i + 1] = cy + dy * r; o[i + 2] = s * (cz + dz * r);
    },
    // Anel da manga; d: um valor, ou um por ponto.
    ring(N, s, d, ins) {
      const o = new Float32Array((N + 1) * 3);
      for (let k = 0; k <= N; k++) this.point(turn(N, k), s, d.length ? d[k] : d, ins, o, k * 3);
      return o;
    },
    // d em que cada ponto do anel chega à cava: a manga acaba ali, com um vértice em cima
    // da costura, e a borda fica lisa mesmo com o braço torcendo o pano.
    edge(N, s) {
      const p = [0, 0, 0], f = (k, d) => { this.point(turn(N, k), s, d, 0, p, 0); return seam(1)(p[0], p[1], p[2]); };
      return Array.from({ length: N + 1 }, (_, k) => {
        let a = -0.09, b = 0.078, fa = f(k, a), fb = f(k, b), m = a;
        if (fa >= 0) return a;
        for (let it = 0; it < 7; it++) { m = (a * fb - b * fa) / (fb - fa); const v = f(k, m); if (Math.abs(v) < 1e-4) break; if (v < 0) { a = m; fa = v; fb /= 2; } else { b = m; fb = v; fa /= 2; } }
        return m;
      });
    },
    // Eixo do braço (pose da malha) junto do ponto p; devolve d, a distância do ombro.
    eixo(p, s, o) {
      const az = p[2] * s, d = along(p[1], az), k = -drop(Math.max(0, d));
      o[0] = 0; o[1] = sy - d * CA + k * SA; o[2] = s * (ARM_Z + d * SA + k * CA); return d;
    },
    normal(x, y, z, o) { grad(x, y, z); o[0] = n[0]; o[1] = n[1]; o[2] = n[2]; },
    // Clavícula, deltoide e braço entram aos poucos do pescoço para fora; da axila
    // para baixo, quem está mais perto da manga vai com ela.
    weights(x, y, z) {
      const s = z < 0 ? -1 : 1, az = Math.abs(z), t = along(y, az);
      if (t < -0.115) return [spine, 1];
      const m = smooth(-0.075, 0.045, back(x, y, az) - slv(x, y, az)), clav = sb('clav', s), dlt = sb('dlt', s), sh = sb('sh', s);
      return chain([[-0.105, [spine, 1]], [-0.05, [spine, 0.35, clav, 0.65]], [0.0, [clav, 0.35, dlt, 0.65]], [0.045, [dlt, 0.85, sh, 0.15]], [0.095, [sh, 1]]], Math.min(t, lerp(-0.11, 0.09, m)));
    },
  };
}

// Superfície do tronco: anel de N lados na altura y (um número, ou uma por ponto; inset: para
// dentro) e os pesos de cada ponto. Usada pela malha (torso) e pela grade do tecido (grades.js).
export function tronco(C) {
  const { hs, W, b, Y, wX, wT, SH } = C, { body, waist, spine } = BI, v = [], T = C.cima ? C.cima.T : TORSO, barra = C.cima ? C.cima.barra : barraJogo;
  // Ponto no ângulo a (o de ring, em geo.js) e na altura h.
  const ponto = (a, h, inset, p, i) => {
    const ca = Math.cos(a), sa = Math.sin(a);
    prof(T, h, v);
    const e = 2 / v[4], rx = Math.max(0.01, (ca >= 0 ? v[0] : v[1]) * wX - inset), rz = Math.max(0.01, v[2] * wT - inset);
    p[i] = v[3] + Math.sign(ca) * Math.pow(Math.abs(ca), e) * rx; p[i + 1] = Y(h); p[i + 2] = Math.sign(sa) * Math.pow(Math.abs(sa), e) * rz;
    // Peitoral: dois volumes baixos que o pano cobre; embaixo deles a camisa cai reta.
    const az = Math.abs(p[i + 2]) / wT;
    if (p[i] > 0) p[i] += (0.0105 * (1 + 0.6 * b) * g1(h - 1.385, 0.062) * g1(az - 0.074, 0.058) + 0.004 * g1(h - 1.27, 0.05) * g1(az, 0.11)) * smooth(0, 0.05, p[i]) * (inset ? 0 : 1);
    else if (!inset) p[i] -= 0.006 * W * g1(h - 1.40, 0.06) * g1(az - 0.085, 0.045) * smooth(0, -0.05, p[i]); // escápulas
    SH.fit(p, i);
  };
  const anel = (N, y, inset) => {
    const p = new Float32Array((N + 1) * 3), alt = typeof y === 'function' ? y : () => y;
    for (let k = 0; k <= N; k++) ponto(Math.PI / 2 - 2 * Math.PI * k / N, alt(k / N), inset, p, k * 3);
    return p;
  };
  const yOf = (y0) => (y0 > 1.03 ? 1.03 + (y0 - 1.03) / hs : y0);
  const pesos = (k, u, x, y0, z) => {
    const y = yOf(y0);
    let w = chain([[0.93, [body, 1]], [1.05, [waist, 1]], [1.13, [waist, 0.5, spine, 0.5]], [1.22, [spine, 1]]], y); // (mais comprida que a da pele: pano solto não dobra em bico na cintura)
    if (y > 1.24 && Math.abs(z) > 0.05) w = SH.weights(x, y0, z);
    // (A barra não segue a coxa por osso: quem a levanta é a batida, no tecido ou no sombreador.)
    return w;
  };
  // Lugar do ponto no pano, que pende do peito (linha 0, presa) até a barra; l: lado dele.
  const linha = (u, y) => (PRESO - y) / (PRESO - barra(u)) * (PECAS.camisa.l - 1), pano = (l) => (u, x, y0, z) => noPano(PECAS.camisa, u, linha(u, yOf(y0)), l * cava(SH, -1, x, y0, z));
  return { yOf, ponto, anel, pesos, barra, pano };
}

// Quanto o pano anda perto da cava (0 a 1): na costura as duas peças ficam juntas.
const cava = (SH, sg, x, y, z) => smooth(0.002, 0.035, SH.seam(sg)(x, y, z));

// O tronco como pano, da linha presa à barra.
const PRESO = 1.43;
export function gradeCamisa(C) {
  const { wX, wT, wL } = C, P = PECAS.camisa, n = P.l - 1, { yOf, anel, pesos, barra } = tronco(C), q = [], { anda, cai } = C.cima || { anda: 1, cai: 0.055 };
  return {
    P, tipo: 1, anel: (j) => anel(P.c, (u) => lerp(PRESO, barra(u), j / n), 0), pesos: (j, k, x, y, z) => pesos(k, k / P.c, x, y, z),
    // Quanto cada ponto pode sair do lugar e entrar para o corpo (m).
    sai: (j, x, y, z) => { const t = j / n; return j < 2 ? 0 : (0.006 * smooth(0, 0.1, t) + 0.15 * anda * Math.pow(t, 1.5)) * cava(C.SH, -1, x, y, z); },
    // Folga até o corpo: a barriga por baixo; do quadril para baixo, o calção.
    entra: (j, x, y, z) => {
      const h = yOf(y); prof(CORPO, clamp(h, 0.8, 1.36), q);
      const rx = (x > q[3] ? q[0] : q[1]) * wX, rz = q[2] * lerp(wL, wT, smooth(0.98, 1.12, h)), k = Math.pow(Math.pow(Math.abs(x - q[3]) / rx, 2.3) + Math.pow(Math.abs(z) / rz, 2.3), 1 / 2.3);
      return clamp((k - 1) * Math.min(rx, rz), 0.002, 0.034);
    },
    folga: (j) => { const t = j / n; return [1 + cai * smooth(0.12, 0.5, t), 1.02]; },
    coxa: 0.045 * wL,
  };
}

// Pele do decote da roupa de rua: decote(C)(u) é a coluna u, do alto do tronco (k = 0) ao pescoço
// da cabeça (k = 1). O ombro sobe em curva e entra 2 mm nele, seguindo o contorno. k > 1: o fecho, lá dentro.
export function decote(C) {
  const { ponto } = tronco(C), yC = C.Y(HEAD_Y), pele = (a, y, dentro) => { const q = noPescoco(y, a, 0.9 * C.b, dentro); return [q[0] + HEAD_X, q[1] + yC, q[2]]; };
  return (u) => {
    const a = Math.PI / 2 - 2 * Math.PI * u, p = [0, 0, 0], q = pele(a, -0.122, 0.002), f = pele(a, -0.112, 0.010); ponto(a, TOPO, 0, p, 0);
    return (k) => { if (k > 1) return f; const r = Math.sin(k * Math.PI / 2), h = k * k * (3 - k) / 2; return [lerp(p[0], q[0], r), lerp(p[1], q[1], h), lerp(p[2], q[2], r)]; };
  };
}

// Tronco e gola. C: medidas do porte (shape.js).
export function* torso(g, C) {
  const { L, lod, K, Y, wT, wN, wX, SH, cima, at } = C, { body, waist, spine } = BI, { yOf, anel, pesos, barra, pano: pn } = tronco(C);
  const N = K(14, cima ? 96 : 48), tr = (y, inset) => anel(N, y, inset), wTorso = pesos;
  const clsT = (x, y0) => (yOf(y0) < 1.16 ? 1 : 0);
  const aoT = (x, y0, z) => { const y = yOf(y0), az = Math.abs(z) / wT; return 1 - 0.28 * g1(az - 0.185, 0.03) * g1(y - 1.36, 0.06) * smooth(0.05, -0.04, x + 0.02); };
  // A estampa segue a altura do pano, não a do anel: a listra não entorta no ombro, e o friso
  // de baixo acompanha a barra curva.
  const heights = (p) => Array.from({ length: N + 1 }, (_, k) => { if (cima) return vTronco(yOf(p[k * 3 + 1])); const b = barra(k / N); return (yOf(p[k * 3 + 1]) - b) / (TOPO - b); });
  const solta = (t) => (u) => lerp(barra(u), 1.25, t);
  if (!lod) {
    // Barriga: a pele que aparece quando a camisa sobe.
    const M = K(0, 28), pele = [], q = [], cintura = (y) => chain([[0.99, [body, 1]], [1.03, [waist, 1]], [1.09, [waist, 0.5, spine, 0.5]], [1.15, [spine, 1]]], y);
    for (const y of range(0.985, 1.25, K(0, 9))) { const v = prof(BARRIGA, y, q); pele.push({ p: ring(M, [v[3], Y(y), 0], AX, AZ, v[0] * wX, v[1] * wX, v[2] * wT, v[2] * wT, 2.3), v: 0.5, rect: R.skin, w: cintura(y), ao: 0.7, fundo: 0.03 }); }
    g.tube(pele, M);
  }
  const rings = [], sub = (h) => (u) => barra(u) + h;
  // Avesso: aparece quando a barra se solta do corpo (carrinho, queda, salto).
  for (const h of lod ? [0.10] : [0.24, 0.16, 0.09, 0.03]) rings.push({ p: tr(sub(h), 0.005), v: 0.5, rect: at.inner, w: wTorso, cls: clsT, ao: 0.62 - 1.2 * h, pn: pn(-1), fundo: 0.01 });
  const boca = tr(sub(0), 0.004);
  rings.push({ p: boca, v: 0, rect: at.inner, w: wTorso, cls: clsT, ao: 0.62, pn: pn(-1) });
  rings.push({ p: boca, v: 0, vs: cima && heights(boca), rect: at.torso, w: wTorso, brk: true, cls: clsT, ao: aoT, pn: pn(1) });
  const nT = (x, y0, z, o) => { const k = smooth(1.25, 1.33, yOf(y0)) * smooth(0.04, 0.09, Math.abs(z)); if (k > 0) SH.normal(x, y0, z, o); return k; };
  // (O alto do ombro é quase deitado: anéis juntos.)
  const ys = [...range(0, 1, K(6, 24)).map(solta), ...(lod ? [1.32, 1.39, 1.43, 1.46, 1.49, 1.515, TOPO] : [...range(1.25, 1.45, K(0, 14)).slice(1), ...range(1.45, TOPO, K(0, 22)).slice(1)])];
  for (const [i, y] of ys.entries()) { if (i % 8 === 7) yield; const p = tr(y, 0); rings.push({ p, vs: heights(p), rect: at.torso, w: wTorso, cls: clsT, ao: aoT, nrm: nT, seam: SH.seam(-1), tuck: !lod, pn: pn(1) }); }
  // Gola: sobe um pouco e dobra para dentro do pescoço.
  const col = (y, rx, rz, cx = -0.01) => ring(N, [cx, Y(y), 0], AX, AZ, rx * wN, rx * wN, rz * wN, rz * wN);
  const gola = cima ? R.skin : R.trim;
  rings.push({ p: tr(TOPO, 0), v: 0, rect: gola, w: [spine, 1], brk: true });
  if (L.suit) for (const [y, rx, rz] of [[1.572, 0.064, 0.069], [1.600, 0.062, 0.064], [1.604, 0.059, 0.061]]) rings.push({ p: col(y, rx, rz, -0.012), v: 0.6, rect: R.trim, w: [spine, 1] }); // gola alta
  else if (cima) {
    // Na rua a gola é outra peça e o decote mostra a pele. Ela gira com o pescoço e leva a mesma
    // sombra do queixo: virando o rosto, não aparece emenda.
    const yC = Y(HEAD_Y), D = decote(C), cols = Array.from({ length: N + 1 }, (_, i) => D(i / N)), anelP = (k) => Float32Array.from(cols.flatMap((c) => c(k)));
    const preso = (k) => (i, u, x, y) => { const t = headWeight(x - HEAD_X, y - yC), n = k * (t > 0.5 ? 2 - 2 * t : 2 * t), h = k * Math.max(0, 2 * t - 1); return [spine, 1 - n - h, BI.neck, n, BI.head, h]; };
    const cx = -0.010, fundo = 0.010; // (fundo: o recuo do pescoço, PESCOCO em sombreador.js)
    for (const k of lod ? [0.6, 1] : [0.2, 0.4, 0.6, 0.8, 1]) {
      const p = anelP(k), j = smooth(0, 0.6, k); // (j: já com a luz do pescoço, que a pele cruza ali)
      const nrm = (x, y, z, o) => { const l = Math.hypot(x - cx, z) || 1; normalPescoco(x - HEAD_X, y - yC, z, o); o[0] = lerp((x - cx) / l, o[0], j); o[1] = lerp(0.95, o[1], j); o[2] = lerp(z / l, o[2], j); const q = Math.hypot(o[0], o[1], o[2]) || 1; o[0] /= q; o[1] /= q; o[2] /= q; return j; };
      rings.push({ p, v: 0.6, rect: gola, w: preso(k), ao: (x) => lerp(0.94, 1 - sobQueixo(x - HEAD_X, -0.122), j), nrm, fundo });
    }
    rings.push({ p: anelP(2), v: 1, rect: gola, w: preso(1), fundo });
  }
  else rings.push({ p: col(1.563, 0.061, 0.068), v: 0.6, rect: gola, w: [spine, 1] });
  if (!cima) rings.push({ p: col(1.556, 0.046, 0.051), v: 1, rect: gola, w: [spine, 1], ao: 0.7 });
  yield* g.tubo(rings, N);
}

// A manga como pano: presa na cava, solta até a barra.
const MANGA0 = 0.055, linhaM = (d, len) => (d - MANGA0) / (len - MANGA0) * (PECAS.mangaL.l - 1);
export function gradeManga(C, s, A) {
  const { SH, longS } = C, { len, wArm } = A, P = s < 0 ? PECAS.mangaL : PECAS.mangaR, d = (j) => lerp(MANGA0, len, j / (P.l - 1));
  return {
    P, tipo: 0, anel: (j) => SH.ring(P.c, s, d(j), 0), pesos: (j, k, x, y, z) => { const e = d(j), w = e < 0.1 ? SH.weights(x, y, z) : wArm(e); return typeof w === 'function' ? w(k, k / P.c, x, y, z) : w; },
    sai: (j, x, y, z) => { const t = j / (P.l - 1); return j < 2 ? 0 : cava(SH, 1, x, y, z) * (longS ? 0.022 : 0.045) * Math.pow(t, 1.2) * (longS ? smooth(1, 0.9, t) * 0.8 + 0.2 : 1); },
    entra: () => 0.006, folga: () => [1.03, 1.02], coxa: 0,
  };
}

// Manga do lado s, com a barra dobrada para dentro. A: medidas do braço (braco.js).
export function manga(g, C, s, A) {
  const { lod, K, longS, SH, cima, at } = C, { N, sh, len, bend, wArm } = A, rect = s < 0 ? at.sleeveL : at.sleeveR;
  const wSleeve = (d) => (d < 0.1 ? (k, u, x, y, z) => SH.weights(x, y, z) : wArm(d));
  const rings = [], sr = (d, ins) => SH.ring(N, s, d, ins), vOf = cima ? (d) => vBraco(noMolde(C, s, d)) : (d) => (d - len) / (-0.09 - len);
  // Mais escuro no lado de dentro (contra o tronco) e no fundo da axila.
  const aoS = (d) => (x, y, z) => { const l = ((y - sh) * SA + (Math.abs(z) - ARM_Z) * CA) / 0.05; return 1 - 0.24 * clamp(-l, 0, 1) * smooth(0.25, 0.0, d); };
  const nS = (x, y, z, o) => { const k = 1 - smooth(0.07, 0.11, (sh - y) * CA + (Math.abs(z) - ARM_Z) * SA); if (k > 0) SH.normal(x, y, z, o); return k; };
  const P = s < 0 ? PECAS.mangaL : PECAS.mangaR, pn = (d, l) => (u, x, y, z, k) => noPano(P, u, linhaM(d.length ? d[k] : d, len), l * cava(SH, 1, x, y, z));
  for (const h of lod ? [0.016] : [0.07, 0.016]) rings.push({ p: sr(len - h, 0.005), v: 0.5, rect: at.inner, w: wSleeve(len - h), ao: 0.55 - 3 * h, pn: pn(len - h, -1), fundo: 0.01 });
  rings.push({ p: sr(len, 0.005), v: 0, rect: at.inner, w: wSleeve(len), ao: 0.6, pn: pn(len, -1) });
  rings.push({ p: sr(len, 0.005), v: cima ? vOf(len) : 0, rect, w: wSleeve(len), brk: true, ao: aoS(len), pn: pn(len, 1) });
  // (Punho da roupa de rua: anéis juntos, para ele fechar com degrau.)
  const ds = [...(longS && !lod ? (cima ? [...range(len, len - 0.1, 12), ...bend(len - 0.1, 0.08).slice(1)] : bend(len, 0.08)) : range(len, 0.08, longS ? 7 : K(2, 5))), ...(lod ? range(0.08, -0.09, 4).slice(1) : [])];
  for (const d of ds) rings.push({ p: sr(d, 0), v: vOf(d), rect, w: wSleeve(d), ao: aoS(d), nrm: nS, pn: pn(d, 1) });
  if (!lod) {
    const E = SH.edge(N, s), M = K(0, 16);
    for (let j = 1; j <= M; j++) {
      const D = E.map((e) => lerp(0.08, e, j / M));
      rings.push({ p: sr(D, 0), vs: D.map(vOf), rect, w: (k, ...a) => wSleeve(D[k])(k, ...a), ao: (x, y, z, k) => aoS(D[k])(x, y, z), nrm: nS, seam: SH.seam(1), pn: pn(D, 1) });
    }
  }
  g.tube(rings, N);
}

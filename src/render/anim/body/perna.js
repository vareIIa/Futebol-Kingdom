// Perna: pele e meião com a dobra e a caneleira, num tubo só. O meião entra na chuteira
// (calcado/forma.js) e lá dentro segue só o pé, então não atravessa o cano em pose nenhuma.
import { BI, chain, clamp, g1, lerp, prof, range, sb, smooth } from './geo.js';
import { DOBRA } from './calcado/forma.js';
import { eixoPerna, raioPerna, volta } from './anatomia/index.js';

// Perna (pele e meião): do meio da coxa ao tornozelo a forma é a medida (anatomia/), por porte;
// esta tabela vale nas pontas, dentro do calção e do cano da chuteira. A partir do quadril: d, frente, trás, lado de fora, lado de dentro, x, deslocamento para fora.
const LEG = [
  [0.03, 0.074, 0.078, 0.068, 0.070, 0.000, 0.000],
  [0.10, 0.082, 0.084, 0.074, 0.078, 0.003, 0.000],
  [0.16, 0.090, 0.087, 0.081, 0.084, 0.005, -0.002],
  [0.22, 0.087, 0.082, 0.079, 0.080, 0.006, 0.001],
  [0.29, 0.079, 0.071, 0.070, 0.074, 0.006, -0.002],
  [0.36, 0.066, 0.060, 0.059, 0.065, 0.004, -0.004],
  [0.41, 0.055, 0.053, 0.050, 0.055, 0.004, -0.003],
  [0.44, 0.052, 0.050, 0.048, 0.050, 0.005, -0.001],
  [0.48, 0.047, 0.050, 0.046, 0.047, 0.002, 0.000],
  [0.53, 0.046, 0.058, 0.051, 0.053, -0.004, 0.000],
  [0.60, 0.048, 0.064, 0.052, 0.056, -0.006, 0.000],
  [0.68, 0.045, 0.054, 0.046, 0.048, -0.004, 0.000],
  [0.76, 0.038, 0.041, 0.036, 0.038, -0.002, 0.000],
  [0.80, 0.0350, 0.0365, 0.0325, 0.0330, 0.000, 0.000],
  [0.82, 0.0346, 0.0402, 0.0334, 0.0336, 0.000, 0.000],
  [0.836, 0.0348, 0.0428, 0.0338, 0.0336, 0.000, 0.000], // (enche a boca da chuteira)
  [0.853, 0.0365, 0.0438, 0.0330, 0.0324, 0.000, 0.000],
  [0.872, 0.0400, 0.0440, 0.0308, 0.0285, 0.000, 0.000],
  [0.892, 0.0450, 0.0450, 0.0290, 0.0265, 0.000, 0.000],
];
// O relevo do ponto no ângulo w: acrescenta à lista [d, …] o que ela diz (também no braço).
export function relevo(lista, d, w) {
  let o = 0;
  for (const [d0, ld, w0, lw, h] of lista) { const x = (d - d0) / ld; if (x > 3 || x < -3) continue; let a = Math.abs(w - w0); if (a > Math.PI) a = 2 * Math.PI - a; o += h * Math.exp(-x * x - (a / lw) * (a / lw)); }
  return o;
}
// Empurra os pontos de um anel (ring) para fora por f(ângulo a partir da frente, + para o lado s).
export function molda(p, N, s, f) {
  for (let k = 0; k <= N; k++) { const a = Math.PI / 2 - 2 * Math.PI * k / N, c = Math.cos(a), e = Math.sin(a), h = f(Math.atan2(e * s, c)); p[k * 3] += c * h; p[k * 3 + 2] += e * h; }
  return p;
}
const SKIN = [1, 0.55], SOCK = [0, 0.88];
const PE = 0.88; // d do tornozelo
// Pesos ao longo da perna (pele, meião e calça usam os mesmos). Do joelho para baixo quem
// manda é a canela da malha (cn), que mira a boca do cano; dali para dentro, o pé.
export const legWeights = (s) => {
  const body = BI.body, hip = sb('hip', s), hiph = sb('hiph', s), knh = sb('knh', s), cn = sb('cn', s), anh = sb('anh', s), an = sb('an', s);
  const K = [[0.02, [body, 0.5, hiph, 0.5]], [0.1, [hiph, 0.3, hip, 0.7]], [0.16, [hip, 1]], [0.375, [hip, 1]], [0.44, [knh, 1]], [0.505, [cn, 1]], [PE - DOBRA.an2, [cn, 1]], [PE - DOBRA.y, [anh, 1]], [PE - DOBRA.an0, [an, 1]]];
  return (d) => chain(K, d);
};

export function* pernas(g, C) {
  const { L, lod, K, wL, at } = C, tmp = [];
  for (const s of [-1, 1]) {
    const N = K(8, 22);
    const rect = s < 0 ? at.legL : at.legR;
    const wLeg = legWeights(s);
    const rings = [], dn = C.baixo ? 0.305 : L.low ? 0.17 : 0; // meia baixa: a dobra desce para a canela; na rua, até o tênis
    // Anéis juntos onde a perna dobra (joelho, tornozelo) e na dobra do meião (a borda
    // fica nítida, como tecido dobrado).
    const ds = lod ? [...range(0.88, 0.80, 2), 0.76, 0.68, 0.60, 0.47, 0.44, 0.41, 0.36, 0.275] : [0.892, 0.870, ...range(0.852, 0.772, 18), ...range(0.76, 0.545, K(0, 9)), ...range(0.482, 0.372, K(0, 14)), ...range(0.355, 0.275, K(0, 4))];
    ds.push(0.245, 0.2); // (dentro do calção a coxa afina: nada a furar o pano)
    const top = 0.4905 + dn;
    for (const d of lod ? [0.493, 0.534] : [0.488, 0.4905, 0.4925, 0.4965, 0.5115, 0.527, 0.5315, 0.535, 0.538]) ds.push(d + dn);
    ds.sort((a, b) => b - a);
    if (C.comprida) ds.length = ds.findIndex((d) => d < 0.74); // calça comprida: só o que entra no calçado
    const cls = s < 0 ? 4 : 5;
    for (const d of ds) {
      const v = prof(LEG, d, tmp), q = d - dn, x0 = d > top ? 1 : 0;
      const cuff = 0.0044 * smooth(0.4895, 0.4955, q) * smooth(0.537, 0.5285, q);                           // dobra do meião
      const guard = 0.0055 * smooth(0.545 + dn * 0.9, 0.580 + dn * 0.8, d) * smooth(0.770, 0.725, d);     // caneleira
      const k = lerp(wL, 1, smooth(0.75, 0.79, d)) * lerp(0.70, 1, smooth(0.20, 0.272, d));
      const m = smooth(0.17, 0.215, d) * smooth(0.800, 0.775, d), cx = lerp(v[4], eixoPerna(d, 1), m), cz = s * (0.1 + lerp(v[5], eixoPerna(d, 2), m)), b = L.b || 0;
      const fino = lerp(0.70, 1, smooth(0.20, 0.272, d)), grosso = 1 + 0.045 * smooth(0.40, 0.30, d) + 0.05 * smooth(0.47, 0.55, d) * smooth(0.74, 0.66, d) + 0.05 * b * smooth(0.76, 0.70, d);
      // Pano que sobra no tornozelo: dobras que dão a volta torto, mais fundas atrás e na frente.
      const sobra = lod || (C.baixo && !x0) ? 0 : 0.0013 * smooth(0.765, 0.79, d) * smooth(0.842, 0.822, d);
      const elipse = (w) => { const c = Math.cos(w), e = Math.sin(w); return k / Math.hypot(c / (c > 0 ? v[0] : v[1]), e / (e > 0 ? v[2] : v[3])); };
      // Joelho: a patela, as duas covas embaixo dela e a gota do vasto por dentro.
      const joelho = lod ? null : [0.0042 * g1(d - 0.428, 0.021), 0.0030 * g1(d - 0.452, 0.020), 0.0030 * g1(d - 0.392, 0.026), 0.0022 * g1(d - 0.474, 0.014)];
      const osso = (w) => (joelho && joelho[0] + joelho[2] > 1e-5 ? joelho[0] * g1(w, 0.46) - joelho[1] * (g1(w - 0.72, 0.30) + g1(w + 0.72, 0.30)) + joelho[2] * g1(w + 0.80, 0.42) + joelho[3] * g1(w, 0.34) : 0);
      const p = volta(N, s, cx, 0.93 - d, cz, (w) => osso(w) + (m > 0 ? lerp(elipse(w), raioPerna(b, d, w) * grosso * fino, m) : elipse(w)) + cuff + guard * Math.exp(-((w / 1.05) ** 4))
        + (sobra && sobra * (0.6 + 0.4 * Math.cos(2 * w)) * (Math.sin(d * 345 + 1.6 * Math.sin(w + s) + 0.7 * Math.sin(2 * w)) + 0.35)));
      const aoL = (x, y, z) => {
        const inn = clamp(-(z - cz) * s / 0.07, 0, 1), back = clamp(-(x - cx) / 0.05, 0, 1);
        return 1 - 0.24 * inn * smooth(0.22, 0.03, d) - 0.18 * back * g1(d - 0.45, 0.04) - 0.12 * smooth(0.5, 0.488, q) * smooth(0.47, 0.486, q) - 0.45 * smooth(0.826, 0.850, d)
          - 0.28 * smooth(0.345, 0.302, d) // (sombra da barra do calção)
          - (lod ? 0 : 0.13 * g1(d - 0.452, 0.022) * (g1(Math.atan2(z - cz, x - cx) - 0.80, 0.34) + g1(Math.atan2(z - cz, x - cx) + 0.80, 0.34)));
      };
      rings.push({ p, v: Math.max(0, 1 - d / 0.9), rect, mat: x0 ? SOCK : SKIN, w: wLeg(d), cls: d > 0.47 && d < 0.78 ? cls : 0, ao: aoL });
    }
    g.tube(rings, N);
    yield;
  }
}

// Terrão do Poeira: terra vermelha, cal gasta, pneu enterrado na beira e o bairro inteiro no barranco.
// O mesmo lugar em dois tamanhos: o pedaço cercado de pneu, dos modos pequenos, e o campo grande da
// várzea (onze), com cerca baixa, arquibancada de tábua e os dois bancos.
//
// X, Z: onde fica a beira (a parede, a tela do futsal ou a cerca da várzea). d: metros para trás dela.
import { FOLHA } from '../enfeite.js';
import { giz } from '../pinturas/rua.js';
import { picole, placa, serra } from '../pinturas/terrao.js';
import { FORA, beira, bicicleta, bolota, cadeira, casaLonge, doLadoDoGol, fio, horizonte, luz, mangueira, monte, quadro, tabua, traveGasta } from './comum.js';

const MURO = { fundo: 0.46, frente: 0.2, lado: 0.46 }, TETO = 2.9, PI = Math.PI;
const PAPEL = [0xe5483a, 0xf2c230, 0x2f7fb8, 0x3f9a63, 0xf3ede0, 0xe8873a], CASAS = [0xe6c79a, 0xd98a5a, 0x9fc0c4, 0xf0e4c6, 0xc7d0a0, 0xc77b52];
const varzea = (C) => C.halfLength > 30;

export default {
  horas: {
    tarde: luz('dusk', { ...FORA.tarde, sky: { top: 0x4a7fbe, mid: 0x9dbfdc, horizon: 0xffd9a0, sun: 0xffcf90, sunSize: 1.6, halo: 0.75, stars: 0 }, fog: { color: 0xeccba0, near: 60, far: 420 }, hemi: { sky: 0xd3e0f6, ground: 0x9a5c38, intensity: 1.2 }, sun: { color: 0xffcb8e, intensity: 3.7, pos: [-46, 46, 40] }, grade: { sat: 0.98, contrast: 1.07, gain: [1.01, 1.0, 0.98], lift: [0.008, 0.002, 0] } }),
    manha: luz('day', { ...FORA.manha, hemi: { sky: 0xd2e4ff, ground: 0x9a6242, intensity: 1.2 } }),
  },
  piso: ({ C, HL, HW }) => ({ a: varzea(C) ? 0x93604a : 0x82503a, b: 0xb3835e, linha: 0xf6efe0, zona: 0xf2dfae, gastoL: 0.80, banho: 0.12,
    remendos: varzea(C) ? [[-22, 14, 6.5, 2.6, 1.20], [31, -20, 5.2, 2.4, 1.14], [8, -29, 7, 2.0, 1.2], [-41, -9, 3.4, 4.2, 1.12], [19, 24, 4.6, 2.1, 1.18], [-9, -12, 3.0, 1.3, 1.1]]
      : [[-HL * 0.52, HW * 0.46, 1.9, 0.78, 1.22], [HL * 0.40, -HW * 0.60, 2.3, 0.70, 1.16], [HL * 0.66, HW * 0.62, 1.2, 0.52, 1.2], [-HL * 0.16, -HW * 0.72, 1.3, 0.42, 1.14], [-HL * 0.80, -HW * 0.34, 0.8, 0.9, 1.12], [HL + 3.2, HW * 0.5, 1.4, 0.9, 1.2]] }),
  muro: MURO, marcaBola: 0x5a2f1c,
  tela: (C) => (varzea(C) ? { cor: 0xc9c2b2, malha: 0.14, fio: 0.004, alfa: 0.55, ate: 1.02, amassa: 0.10 } : { cor: 0xc4bcaa, malha: 0.085, fio: 0.0026, alfa: 0.52, ate: TETO, amassa: 0.22 }),
  area: (C) => { const { X, Z } = beira(C); return varzea(C) ? [-X - 18, -Z - 14, X + 18, Z + 12] : [-X - 13, -Z - 4, X + 13, Z + 7]; },
  cerca: (C) => { const { X, Z } = beira(C), pe = varzea(C) ? 0.04 : MURO.fundo; return [[[-X, -Z], [X, -Z], pe, [0, 1], 1], [[-X, Z], [X, Z], pe, [0, -1], varzea(C) ? 1 : 0], ...[-1, 1].map((s) => [[s * X, -Z], [s * X, Z], pe, [-s, 0], 1])]; },
  // Trave de caibro pintada a mão, com a tinta soltando.
  ferro: () => traveGasta(0xeeeae0, 0x957355, 0xae7350),

  async monta(K) {
    const { C, o, HL, HW, gente, folhas, R, pausa, parede } = K, { X, Z } = beira(C), G = varzea(C), F = -Z, um = (l) => l[Math.floor(R() * l.length)];
    K.cartaz('placa', 1024, 288, placa, { gasto: 0.24, base: 'madeira' }); K.giz = K.cartaz('giz', 1024, 640, giz(0, 0, ''), { gasto: 0.1, base: 'liso', rug: 0.95 }); K.cartaz('picole', 512, 320, picole, { gasto: 0.14, base: 'liso', rug: 0.5 }); await pausa(true); K.cartaz('serra', 2048, 512, serra, { gasto: 0, base: 'liso', rug: 1 }); await pausa(true);

    // ---------- a beira ----------
    // Meio pneu para fora da terra: um arco, com a face lisa rente ao lugar onde a bola bate.
    const pneu = (x, z, ry, branco, r = 0.36, fundo = -0.02, larg = 0.2) => { o.tinta(branco ? 0xe8e0cc : 0x2a2829, 'liso', { gasto: branco ? 0.75 : 0.5, treme: 0.5 }); const n = 9, A = []; for (let i = 0; i <= n; i++) { const a = PI * (-0.03 + 1.06 * i / n), c = Math.cos(a), s = Math.sin(a), l = larg / 2; A.push([[0.55, -l * 0.8], [0.86, -l], [1, -l * 0.62], [1, l * 0.62], [0.86, l], [0.55, l * 0.8]].map(([q, w]) => [c * r * q, s * r * q, w])); } o.em(x, fundo, z, () => o.loft(A, { vinco: 50, tampa: false }), { ry }); };
    let cor = 0; const fila = (a, b, poe, passo = 0.735) => { const n = Math.max(1, Math.round((b - a) / passo)), w = (b - a) / n; for (let i = 0; i < n; i++) poe(a + w * (i + 0.5), cor++ % 2 === 0); };
    if (!G) {
      fila(-X, X, (x, b) => pneu(x, F - 0.1, (R() - 0.5) * 0.05, b, 0.36, 0.08 - 0.05 * R())); await pausa();
      for (const s of [-1, 1]) { const poe = (z, b) => pneu(s * (X + 0.1), z, PI / 2, b, 0.36, 0.08 - 0.05 * R()); if (parede) doLadoDoGol(K, (a, b) => fila(a + (a > 0 ? 0.08 : 0), b - (b < 0 ? 0.08 : 0), poe)); else fila(-Z, Z, poe); }
      fila(-X, X, (x, b) => pneu(x, Z + 0.1, 0, b, 0.36, -0.17)); await pausa();
      // Alambrado: cano torto, arame frouxo por cima, e um pedaço que já cedeu.
      const torto = (x, z, a, b, h) => { o.tubo([[x, 0, z], [x + a * 0.4, h * 0.5, z + b * 0.3], [x + a, h, z + b]], 0.03, { lados: 6 }); return [x + a, h, z + b]; }, n = Math.round((2 * X) / 3); let ant = null;
      o.parte = 'raso'; for (let i = 0; i <= n; i++) { o.tinta(um([0x8b8478, 0x7a7266, 0x94775a]), 'ferro', { gasto: 0.85 }); const p = torto(-X + (2 * X * i) / n, F - 0.24, (R() - 0.5) * 0.34, -0.10 - 0.24 * R(), TETO + 0.05 + 0.2 * R()); if (ant) fio(o, ant, p, 0.05 + 0.1 * R(), 0.007, 6); ant = p; }
      for (const s of [-1, 1]) { ant = null; for (const z of [F, F * 0.42, -F * 0.42, Z]) { o.tinta(um([0x8b8478, 0x94775a]), 'ferro', { gasto: 0.85 }); const p = torto(s * (X + 0.24), z, s * (0.08 + 0.16 * R()), (R() - 0.5) * 0.3, TETO + 0.05 + 0.15 * R()); if (ant) fio(o, ant, p, 0.08, 0.007, 6); ant = p; } } o.parte = 'firme';
    } else {
      // Cerca da várzea: mourão de caibro e o cano por cima, onde o povo se debruça.
      const cerca = (a, b, eixo) => { const l = b - a, n = Math.round(l / 3.2); for (let i = 0; i <= n; i++) { const q = a + (l * i) / n, [x, z] = eixo(q); o.tinta(um([0xe6dcc4, 0xd6cab0, 0xa98a66]), 'madeira', { gasto: 0.7, pe: true }); o.caixa(0.11, 1.12 + 0.08 * R(), 0.11, x, 0.53, z, { sem: '-y', rx: (R() - 0.5) * 0.08, rz: (R() - 0.5) * 0.08, passo: 2 }); if (i < n) { const [x1, z1] = eixo(a + (l * (i + 1)) / n); o.tinta(0x8b8478, 'ferro', { gasto: 0.7 }); o.tubo([[x, 1.05, z], [(x + x1) / 2, 1.03 - 0.04 * R(), (z + z1) / 2], [x1, 1.05, z1]], 0.024, { lados: 5 }); } } };
      cerca(-X, X, (q) => [q, F - 0.1]); cerca(-X, X, (q) => [q, Z + 0.1]); await pausa(); for (const s of [-1, 1]) cerca(-Z, Z, (q) => [s * (X + 0.1), q]);
      for (const [sx, sz] of [[-1, -1], [1, -1]]) for (let i = 0; i < 6; i++) pneu(sx * (X - 0.8 - i * 0.74), sz * Z - 0.5, 0, i % 2 === 0, 0.42, 0.05, 0.24); // sobra de pneu no canto
    } await pausa();
    // Capim na beira, onde ninguém pisa.
    const capim = (n, onde, alto = 0.3) => { for (let i = 0; i < n; i++) { const [x, z, y = 0] = onde(); folhas.planta(x, y - 0.02, z, alto * (0.5 + 0.8 * R()), { tipo: FOLHA.capim, cor: um([0x7f8a3a, 0x9a9a4a, 0x6a7a34, 0xa8944a]), larg: alto * (1 + 0.8 * R()), n: 2 }); } }, vao = G ? 0.6 : 0.42;
    capim(G ? 90 : 34, () => [(2 * R() - 1) * (X + 3), F - vao - 0.9 * R()], G ? 0.5 : 0.32); capim(G ? 60 : 26, () => [(R() < 0.5 ? -1 : 1) * (X + vao + 2.5 * R()), (2 * R() - 1) * Z], G ? 0.5 : 0.3); capim(G ? 50 : 14, () => [(2 * R() - 1) * X, Z + vao + 0.1 + (G ? 1.2 : 3) * R()], G ? 0.4 : 0.22); await pausa();

    // ---------- o barranco, as casas e a serra ----------
    // Ao fundo ele começa logo atrás da cerca; nas pontas, mais longe. h: altura a d metros da beira.
    const A = G ? 3.0 : 1.95, d0 = G ? 8.5 : 2.9, L = G ? 5 : 3.6, onda = (u) => 0.5 * Math.sin(u * 0.31 + 1) + 0.3 * Math.sin(u * 0.83), sobe = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
    const altura = (a, b) => (u, d) => { const t = sobe((d - a - onda(u)) / b); return A * t * (0.92 + 0.08 * Math.sin(u * 0.7 + d)) + 0.10 * t * (1 - t) * 4 * Math.sin(u * 2.3) + 0.24 * Math.max(0, d - a - b - 6) - (t > 0 ? 0 : 0.05); }, hF = altura(d0, L), hL = altura(d0 + (G ? 3 : 5), L + 1.5), terra = [0x8c4f37, 'terra', { gasto: 0.4 }], mato = [0x7d7a3c, 'terra', { gasto: 0.3 }];
    const LX = X + (G ? 46 : 34), LZ = Z + (G ? 34 : 24); o.em(0, 0, F, () => { o.tinta(...terra); monte(o, -LX, LX, d0 - 1.6, d0 + L + 1, G ? 1.4 : 0.8, hF); o.parte = 'raso'; o.tinta(...mato); monte(o, -LX, LX, d0 + L + 1, d0 + (G ? 78 : 62), 4.5, hF); o.parte = 'firme'; }); await pausa();
    for (const s of [-1, 1]) { o.em(s * X, 0, 0, () => { const [u0, u1] = s > 0 ? [-LZ, Z + 16] : [-Z - 16, LZ]; o.parte = 'raso'; o.tinta(...terra); monte(o, u0, u1, d0 + (G ? 1.4 : 3.4), d0 + (G ? 10 : 11), G ? 2 : 1.4, hL); o.tinta(...mato); monte(o, u0, u1, d0 + (G ? 10 : 11), d0 + 60, 5, hL); o.parte = 'firme'; }, { ry: -s * PI / 2 }); }
    o.parte = 'raso'; o.tinta(0x97604a, 'terra', { gasto: 0.5 }); o.laje(-X - 60, F - 20, X + 60, Z + 40, -0.03, 1, 8); await pausa();
    // Casas em fileira morro acima, com quintal: um lado do bairro olha para o campo.
    const rua = (ry, x0, u0, u1, h, base, filas) => o.em(x0[0], 0, x0[1], () => { for (let k = 0; k < filas; k++) for (let u = u0 + 3 * R(); u < u1 - 6;) { const w = 5 + 3 * R(), d = base + k * 8.5 + 1.6 * R(), y = Math.min(h(u, d), h(u + w, d)) - 0.1; if (R() < 0.82) { o.em(0, 0, 0, () => casaLonge(o, R, u, y - 0.6, -d, w, 3.3 + (R() < 0.2 ? 2.4 : 0), 5, { telha: 0.75, cores: CASAS })); } u += w + 1.2 + 3 * R(); } }, { ry });
    const B = d0 + L + (G ? 3.5 : 2.2); rua(0, [0, F], -LX + 4, LX - 4, hF, B, G ? 5 : 4); await pausa(); for (const s of [-1, 1]) rua(-s * PI / 2, [s * X, 0], s > 0 ? -LZ + 6 : -Z - 10, s > 0 ? Z + 10 : LZ - 6, hL, B + (G ? 5 : 6), 3); await pausa();
    const mundo = (s, u, d) => (s === 0 ? [u, hF(u, d), F - d] : [s * (X + d), hL(s * u, d), u]); // s: 0 fundo, ±1 pontas (u anda em z)
    for (let i = 0; i < (G ? 46 : 34); i++) { const s = um([0, 0, 0, -1, 1]), u = s ? (2 * R() - 1) * (Z + 14) : (2 * R() - 1) * LX * 0.95, d = B + 6.2 + Math.floor(R() * 4) * 8.5 + R(), [x, y, z] = mundo(s, u, d), r = 1.5 + 1.3 * R(); o.tinta(0x6b5543, 'casca', { gasto: 0.4 }); o.em(x, y, z, () => o.tubo([[0, -0.3, 0], [0.1, r, 0]], 0.13 * r, { lados: 6 })); folhas.copa(x, y + r * 1.1, z, r * 1.1, r, r, 22, { tipo: FOLHA.miuda, tam: r * 0.6, bal: 0.08 }); }
    for (let i = 0; i < (G ? 26 : 16); i++) { const u = (2 * R() - 1) * LX * 0.8, d = d0 + L + 0.8 + R(), [x, y, z] = mundo(0, u, d); folhas.planta(x, y - 0.1, z, 1.2 + 1.2 * R(), { tipo: FOLHA.espada, cor: um([0x5f8f3a, 0x4d7a3a, 0x7a9a44]), larg: 1.7, n: 4 }); } capim(G ? 90 : 60, () => { const [x, y, z] = mundo(0, (2 * R() - 1) * LX * 0.8, d0 + L * R()); return [x, z, y]; }, 0.42); await pausa();
    o.tinta(0xffffff, '@serra', {}); horizonte(o, G ? 150 : 104, G ? 44 : 34, -18); o.parte = 'firme'; await pausa();

    // ---------- atrás do gol do barranco: placa, lousa, mangueira, picolé ----------
    const E = G ? 1.9 : 1, px = G ? -29 : -X * 0.60, pd = G ? 2.2 : 0.42, w = 3.3 * E, h = w * 288 / 1024;
    o.em(px, G ? 2.5 : 1.98, F - pd, () => { o.tinta(0x8a653e, 'madeira', { gasto: 0.6 }); o.caixa(w + 0.06, h + 0.06, 0.05, 0, 0, -0.04); for (const s of [-1, 1]) o.caixa(0.1, G ? 3.6 : 2.6, 0.1, s * w * 0.36, G ? -0.9 : -0.75, -0.11); o.tinta(0xffffff, '@placa', {}); quadro(o, -w / 2, h / 2, w, h, 0); }, { rz: 0.045 });
    const lx = G ? -13.4 : X * 0.06, ld = G ? 1.1 : 0.34; o.em(lx, G ? 1.75 : 1.62, F - ld, () => { const s = G ? 1.5 : 1; o.tinta(0x274437, 'liso', { gasto: 0.45 }); o.caixa(1.62 * s, 1.02 * s, 0.05, 0, 0, -0.03); o.tinta(0x9a7348, 'madeira', { gasto: 0.5 }); for (const q of [-1, 1]) { o.caixa(1.74 * s, 0.07, 0.08, 0, q * 0.53 * s, -0.02); o.caixa(0.07, 1.1 * s, 0.08, q * 0.84 * s, 0, -0.02); if (G) o.caixa(0.09, 1.9, 0.09, q * 0.7, -0.9, -0.1); } o.tinta(0xffffff, '@giz', {}); quadro(o, -0.8 * s, 0.5 * s, 1.6 * s, 1.0 * s, 0); }, { rz: -0.02 });
    const mx = G ? -44 : X * 0.60, md = G ? 6.5 : 3.0, ms = G ? 1.5 : 0.98; mangueira(K, mx, G ? 0 : hF(mx, md) - 0.1, F - md, ms, 22); { // o balanço de pneu, no galho
      const x = mx - 2.1 * ms, z = F - md + 0.9, y = G ? 0 : hF(x, md - 0.9); o.tinta(0xd9c79a, 'pano'); o.tubo([[x, y + 4.0 * ms, z], [x, y + 1.25, z]], 0.014, { lados: 4 }); o.tinta(0x2a2829, 'liso', { gasto: 0.4 }); o.em(x, y + 0.92, z, () => o.torno([[0.2, -0.08], [0.3, -0.1], [0.34, -0.05], [0.34, 0.05], [0.3, 0.1], [0.2, 0.08], [0.17, 0], [0.2, -0.08]], { lados: 16, eixo: 'z' }), { ry: 0.6 }); } await pausa();
    const cx = G ? 0.6 : X * 0.27, cd = G ? 2.0 : 1.25; o.em(cx, 0, F - cd, () => { // carrinho de picolé
      o.tinta(0xf3efe4, 'liso', { gasto: 0.35 }); o.caixa(1.05, 0.62, 0.6, 0, 0.72, 0, { r: 0.05 }); o.tinta(0x2f7fb8, 'liso', { gasto: 0.3 }); o.caixa(1.1, 0.07, 0.65, 0, 1.05, 0, { r: 0.02 }); o.tinta(0xffffff, '@picole', {}); quadro(o, -0.46, 0.99, 0.92, 0.56, 0.306); for (const s of [-1, 1]) { o.tinta(0x1c1c1e, 'liso'); o.em(0.28, 0.27, s * 0.34, () => o.torno([[0, -0.03], [0.24, -0.03], [0.27, 0], [0.24, 0.03], [0, 0.03]], { lados: 16, eixo: 'z' })); } o.tinta(0x6f7577, 'ferro'); o.tubo([[-0.5, 0.95, -0.2], [-0.95, 1.05, -0.2], [-0.95, 1.05, 0.2], [-0.5, 0.95, 0.2]], 0.018, { lados: 5 }); o.tubo([[-0.4, 0.42, 0], [-0.42, 0, 0]], 0.02, { lados: 5 }); o.tubo([[0.2, 1.05, 0], [0.24, 2.25, 0]], 0.018, { lados: 5 });
      const gomo = [0xe5483a, 0xf3efe4]; o.em(0.24, 2.22, 0, () => { for (let i = 0; i < 10; i++) { const a = (i / 10) * 2 * PI, b = ((i + 1) / 10) * 2 * PI, r = 0.98; o.tinta(gomo[i % 2], 'pano', { gasto: 0.2 }); for (const s of [1, -1]) o.solta(s > 0 ? [0, 0.3, 0, Math.cos(b) * r, 0, Math.sin(b) * r, Math.cos(a) * r, 0, Math.sin(a) * r] : [0, 0.28, 0, Math.cos(a) * r, -0.02, Math.sin(a) * r, Math.cos(b) * r, -0.02, Math.sin(b) * r], { fechada: false, vinco: 1 }); } }, { rx: 0.08, rz: -0.06 });
    }); gente.poe(cx - 1.25, 0, F - cd - 0.05, 0.2, { jeito: 'pe', quem: 0, camisa: 0xf3efe4, padrao: 'liso', calca: 0x2f5fa3, cabelo: 0xb9b4ac });
    // Bandeirinha da cerca até a mangueira, e a roupa das casas de cima.
    const bandeira = (a, b, q, n, i) => { o.tinta(0x3a352f, 'liso'); o.tubo(folhas.varal(a, b, q, n, PAPEL.slice(i).concat(PAPEL.slice(0, i)), { tam: G ? 0.3 : 0.2 }), 0.005, { lados: 3 }); };
    if (G) { bandeira([-40, 3.6, F - 3], [-20, 3.5, F - 2.2], 0.5, 44, 0); bandeira([-20, 3.5, F - 2.2], [-6, 3.4, F - 3.4], 0.4, 30, 2); bandeira([-6, 3.4, F - 3.4], [6, 3.5, F - 2.4], 0.4, 26, 4); } else { bandeira([px + w * 0.3, TETO, F - 0.4], [X * 0.12, TETO + 0.05, F - 0.4], 0.32, Math.round(X * 1.5), 0); bandeira([X * 0.12, TETO + 0.05, F - 0.4], [mx - 0.5, 3.4, F - 2], 0.35, Math.round(X * 1.1), 3); bandeira([-X, TETO, F - 0.4], [px - w * 0.3, TETO, F - 0.4], 0.12, Math.round(X * 0.5), 2); }
    for (const u of G ? [-30, 2, 27] : [-X * 0.45, X * 0.1]) { const d = B - 1.0, [x, y, z] = mundo(0, u, d); o.tinta(0x7c5a38, 'madeira'); for (const q of [0, 5]) o.tubo([[x + q, y - 0.2, z], [x + q, y + 1.75, z]], 0.035, { lados: 5 }); fio(o, [x, y + 1.7, z], [x + 5, y + 1.7, z], 0.07, 0.007); let q = x + 0.3; for (const [a, b, c] of [[1.3, 1.1, 0xf3efe4], [0.6, 0.65, 0xe5483a], [0.6, 0.7, 0x2f7fb8], [1.2, 1.0, 0xf2c230]]) { folhas.pano(q + a / 2, y + 1.66, z, a, b, c); q += a + 0.12; } } await pausa();

    // ---------- a gente ----------
    const vira = (s) => (s === 0 ? 0 : -s * PI / 2), solto = () => (R() - 0.5) * 0.4;
    if (!G) {
      [[-0.92, 'pe', { fan: 0 }], [-0.86, 'pe', { fan: 0, tam: 0.76 }], [-0.30, 'pe', {}], [-0.23, 'encosta', { fan: 0 }], [-0.12, 'pe', { tam: 0.7, fan: 1 }], [0.40, 'pe', { tam: 0.72, fan: 1 }], [0.82, 'pe', { fan: 1 }], [0.90, 'pe', {}]].forEach(([u, j, op], i) => gente.poe(u * X, 0, F - 0.75 - 0.3 * R(), solto(), { jeito: j, quem: i % 2, ...op }));
      tabua(o, mx - 0.2, 0.02, F - 1.25, 2.6, 0.03); for (let i = 0; i < 4; i++) gente.poe(mx - 1.15 + i * 0.63, 0.47, F - 1.25, solto() * 0.7, { jeito: 'sentado', pes: 0.45, quem: i % 2, fan: i % 3 ? 1 : null }); // no banco, embaixo da mangueira
      for (const u of [-0.84, -0.73, -0.46, -0.35, -0.20, -0.04, 0.12, 0.33, 0.86, 1.05, -1.06]) { const d = d0 + 0.9 + 2.0 * R(), [x, y, z] = mundo(0, u * X, d); gente.poe(x, y + 0.05, z, solto(), { jeito: 'fio', quem: R() < 0.5 ? 0 : 1, tam: R() < 0.3 ? 0.74 : 1, fan: R() < 0.55 ? (u < 0 ? 0 : 1) : null }); } for (const u of [-0.58, 0.22, 0.48]) { const [x, y, z] = mundo(0, u * X, d0 + L + 0.5); gente.poe(x, y, z, solto(), { jeito: 'pe', quem: 1 }); }
      for (const s of [-1, 1]) { const t = s < 0 ? 0 : 1; [[0.95, -HW * 0.70, 'pe', 1, t], [1.05, -HW * 0.40, 'pe', 0.78, t], [1.1, HW * 0.36, 'pe', 1, t], [1.3, HW * 0.60, 'encosta', 1, null], [1.0, HW * 0.82, 'pe', 0.72, t]].forEach(([d, z, j, tam, fan], i) => gente.poe(s * (X + d), 0, z, vira(s) + solto(), { jeito: j, tam, fan, quem: i % 2 })); }
      bicicleta(o, -X * 0.985, 0, F - 0.62, 0.02, 0xb03a2e, { rx: 0.12 }); bicicleta(o, -X - 1.5, 0, F + 1.6, 1.45, 0x2f6d8f, { cesta: true }); bicicleta(o, X + 1.3, 0, F + 2.2, 1.7, 0xe0a02c);
      // Do lado de cá: banco de tábua, caixote, o cachorro que não perde um lance.
      const N = Z + 3.7; tabua(o, -X * 0.52, 0, N, 2.4); tabua(o, X * 0.50, 0, N, 2.4, 0.05); for (const [x, op] of [[-X * 0.52 - 0.7, { fan: 0 }], [-X * 0.52 + 0.1, { cabelo: 0xb9b4ac }], [-X * 0.52 + 0.8, { tam: 0.74, fan: 0 }], [X * 0.50 - 0.5, { fan: 1 }], [X * 0.50 + 0.4, {}]]) gente.poe(x, 0.45, N, PI + solto(), { jeito: 'sentado', pes: 0.45, quem: R() < 0.5 ? 0 : 1, ...op });
      cachorro(o, -X * 0.30, 0, Z + 0.95, PI - 0.4); o.tinta(0xc9a13a, 'madeira', { gasto: 0.5 }); o.caixa(0.5, 0.26, 0.36, X * 0.24, 0.13, Z + 0.95, { ry: 0.3 }); o.tinta(0x8a653e, 'madeira'); o.caixa(0.44, 0.02, 0.30, X * 0.24, 0.262, Z + 0.95, { ry: 0.3 }); for (let i = 0; i < 4; i++) { o.tinta([0x7fc4e0, 0xe5483a, 0xf3efe4, 0x3f9a63][i], 'liso', { gasto: 0.2 }); o.em(X * 0.24 + 0.45 + i * 0.13, 0, Z + 0.9 + 0.06 * (i % 2), () => o.torno([[0, 0], [0.034, 0], [0.036, 0.15], [0.014, 0.19], [0.014, 0.215], [0, 0.215]], { lados: 8 })); }
      for (const [x, z, a, c] of [[-X * 0.64, 0.75, 0.4, 0xe5483a], [-X * 0.64 + 0.2, 0.8, 0.1, 0xe5483a], [X * 0.56, 0.8, -0.3, 0x2f7fb8], [X * 0.56 + 0.17, 0.72, 0.2, 0x2f7fb8]]) o.em(x, 0, Z + z, () => { o.tinta(c, 'liso', { gasto: 0.5 }); o.caixa(0.10, 0.02, 0.25, 0, 0.012, 0, { r: 0.008 }); }, { ry: a });
    } else {
      // Arquibancada de tábua: quatro degraus no caibro, no lado do barranco.
      const a0 = 9, a1 = 41, deg = 4, y = (k) => 0.48 + k * 0.42, dz = (k) => 1.5 + k * 0.72; o.tinta(0x8a653e, 'madeira', { gasto: 0.6 }); for (let x = a0; x <= a1 + 0.1; x += 3.2) { for (let k = 0; k < deg; k++) { o.caixa(0.1, y(k), 0.1, x, y(k) / 2, F - dz(k) - 0.1, { sem: '-y', passo: 3 }); o.caixa(0.08, 0.1, 0.8, x, y(k) - 0.08, F - dz(k) - 0.3, { passo: 3 }); } o.em(x, 0, F - 2.7, () => o.caixa(0.08, 2.9, 0.08, 0, 1.0, 0), { rx: -0.98 }); }
      for (let k = 0; k < deg; k++) for (let x = a0 - 0.3; x < a1; x += 4) { o.tinta(um([0xb98d58, 0xa97c4a, 0xc49a66, 0x9fb0a0, 0xb0604a]), 'madeira', { gasto: 0.6 }); o.caixa(3.96, 0.05, 0.32, x + 2, y(k), F - dz(k) - 0.1, { passo: 4 }); } for (let k = 0; k < deg; k++) for (let x = a0 + 0.4; x < a1 - 0.3; x += 0.95) if (R() < 0.40) gente.poe(x + 0.2 * R(), y(k) + 0.03, F - dz(k) - 0.08, solto() * 0.6, { jeito: 'sentado', pes: 0.42, quem: R() < 0.5 ? 0 : 1, fan: R() < 0.6 ? (x < 25 ? 0 : 1) : null, tam: R() < 0.2 ? 0.76 : 1 }); await pausa();
      // Os dois bancos de reservas, com telhado de zinco.
      [[-19.2, 0], [-7.6, 1]].forEach(([x, t]) => { const z = F - 1.9; o.tinta(0xe6dcc4, 'madeira', { gasto: 0.6 }); for (const q of [-2.6, 2.6]) { o.caixa(0.1, 2.15, 0.1, x + q, 1.07, z + 0.75, { sem: '-y' }); o.caixa(0.1, 1.85, 0.1, x + q, 0.92, z - 0.75, { sem: '-y' }); } o.tinta(0xb4b2aa, 'chapa', { gasto: 0.7 }); o.em(x, 2.05, z, () => { o.caixa(5.7, 0.05, 1.9); }, { rx: 0.17 }); o.tinta(t ? 0x2f5fa3 : 0xb8402f, 'madeira', { gasto: 0.6 }); o.muro([x - 2.6, z - 0.75], [x + 2.6, z - 0.75], 0.15, 1.7, [0, 1]); tabua(o, x, 0, z - 0.3, 4.9); for (let i = 0; i < 5; i++) gente.poe(x - 1.9 + i * 0.95, 0.47, z - 0.28, solto() * 0.5, { jeito: 'sentado', pes: 0.45, quem: i % 2, fan: t }); gente.poe(x + 3.2, 0, z + 0.9, solto(), { jeito: 'pe', quem: 0, camisa: 0x2b2d33, padrao: 'liso' }); });
      // Debruçados na cerca, em grupinhos; nas pontas, a molecada atrás do gol.
      for (const [u, n] of [[-52, 3], [-46, 2], [-38, 4], [-31, 3], [-24.6, 2], [-3.2, 2], [4.4, 3], [45, 4], [51, 2]]) for (let i = 0; i < n; i++) gente.poe(u + i * 0.8 + 0.3 * R(), 0, F - 0.55 - 0.4 * R(), solto(), { jeito: 'pe', quem: R() < 0.5 ? 0 : 1, tam: R() < 0.25 ? 0.74 : 1, fan: R() < 0.5 ? (u < 0 ? 0 : 1) : null });
      for (const s of [-1, 1]) for (const [u, n] of [[-29, 3], [-17, 2], [-6, 3], [3, 2], [14, 3], [25, 2]]) for (let i = 0; i < n; i++) gente.poe(s * (X + 0.6 + 0.5 * R()), 0, u + i * 0.8, vira(s) + solto(), { jeito: 'pe', quem: R() < 0.5 ? 0 : 1, tam: R() < 0.35 ? 0.74 : 1, fan: R() < 0.6 ? (s < 0 ? 0 : 1) : null });
      for (let i = 0; i < 14; i++) { const u = -50 + 100 * R(), [x, y, z] = mundo(0, u, d0 + 1.4 + 3 * R()); gente.poe(x, y + 0.05, z, solto(), { jeito: 'fio', quem: i % 2, fan: R() < 0.4 ? i % 2 : null }); } await pausa();
      bicicleta(o, -35.5, 0, F - 0.45, 0.02, 0xb03a2e, { rx: 0.12 }); bicicleta(o, -26.2, 0, F - 0.45, 0.05, 0x2f6d8f, { rx: 0.12, cesta: true }); bicicleta(o, 43.4, 0, F - 0.45, 0, 0xe0a02c, { rx: 0.12 }); cachorro(o, 6.9, 0, F - 0.9, 0.2);
    } await pausa();
    K.sopro = 2;
  },

  // De tempos em tempos o vento levanta a terra solta e a leva pelo campo.
  anda(dt, K) {
    if ((K.sopro -= dt) > 0) return; K.sopro = 3.5 + 5 * Math.random(); const G = K.HL > 30, x = (Math.random() * 1.6 - 1) * K.HL, z = (2 * Math.random() - 1) * K.HW;
    for (let i = 0; i < 9; i++) K.solo.sopra(x + i * (G ? 2.2 : 0.8) * Math.random(), 0.12, z + (Math.random() - 0.5) * (G ? 5 : 2.2), 2.2 + 1.6 * Math.random(), 0.12, -0.3 + 0.5 * Math.random(), G ? 0.8 : 0.3, G ? 3.2 : 1.5, 0.07 + 0.08 * Math.random(), 2.6 + 1.6 * Math.random());
  },
  placar(a, b, texto, K) { K.giz.redesenha(giz(a, b, texto)); },
};

// O vira-lata malhado, sentado, de olho na bola.
function cachorro(o, x, y, z, ry) {
  const J = { gasto: 0.2 }, claro = 0xece4d2, preto = 0x2a2320, p = (c) => o.tinta(c, 'pano', J); o.em(x, y, z, () => {
    p(claro); o.tubo([[0, 0.13, -0.20], [0, 0.19, -0.12], [0, 0.29, 0], [0, 0.39, 0.08], [0, 0.50, 0.11]], (u) => [0.10, 0.135, 0.125, 0.105, 0.075][Math.round(u * 4)], { lados: 12, vinco: 80 }); p(preto); bolota(o, 0.02, 0.30, -0.07, 0.115, 0.11, 0.13, { rx: 0.6 }); for (const s of [-1, 1]) { p(s > 0 ? preto : claro); bolota(o, s * 0.10, 0.11, -0.10, 0.07, 0.11, 0.14); p(claro); o.tubo([[s * 0.06, 0.34, 0.10], [s * 0.065, 0.17, 0.14], [s * 0.065, 0.03, 0.14]], (u) => 0.042 - 0.014 * u, { lados: 8, vinco: 80 }); bolota(o, s * 0.065, 0.022, 0.165, 0.03, 0.022, 0.045); bolota(o, s * 0.10, 0.022, 0.03, 0.034, 0.024, 0.07); }
    p(claro); bolota(o, 0, 0.575, 0.13, 0.082, 0.078, 0.095); bolota(o, 0, 0.55, 0.235, 0.042, 0.036, 0.075); p(preto); bolota(o, 0.045, 0.60, 0.135, 0.05, 0.06, 0.075); o.tinta(0x15100e, 'liso'); bolota(o, 0, 0.565, 0.305, 0.018, 0.015, 0.014); for (const s of [-1, 1]) { bolota(o, s * 0.036, 0.595, 0.205, 0.011, 0.012, 0.010); p(preto); bolota(o, s * 0.075, 0.625, 0.10, 0.018, 0.062, 0.042, { rz: s * -0.55, rx: -0.2 }); }
    p(claro); o.tubo([[0, 0.07, -0.27], [0.05, 0.05, -0.38], [0.13, 0.05, -0.45], [0.20, 0.08, -0.44]], (u) => 0.026 - 0.014 * u, { lados: 7 }); o.tinta(0xc8352a, 'pano'); o.em(0, 0.47, 0.10, () => o.torno([[0.075, -0.012], [0.088, -0.012], [0.088, 0.012], [0.075, 0.012]], { lados: 14, fechada: false }), { rx: 0.25 });
  }, { ry, s: 1.05 });
}

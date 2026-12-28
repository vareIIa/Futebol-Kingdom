// Ginásio do Colégio: taco encerado, tabela de madeira, arquibancada de três degraus e a escola inteira
// vendo. O salão acompanha a quadra: as paredes ficam a poucos metros das linhas em qualquer modo.
//
// O lado da câmera e o teto existem, mas só com a face de dentro: de fora ela vê o jogo por cima
// deles. De tarde os dois fazem sombra, e o sol entra só pelos vãos das janelas (parte 'casca').
import { avisos, curva, escudo, faixa, palavras, placar, vidraca } from '../pinturas/ginasio.js';
import { doLadoDoGol, fachada, luz, quadro, quadroChao, quadroPonta } from './comum.js';

const MURO = { fundo: 1.0, frente: 0.35, lado: 1.0 }, TETO = 8, DEGRAU = [0.8, 0.42], REDE = 5.2;
// Onde estão as paredes: beira do primeiro degrau, fundo, pontas e o lado da câmera.
const sala = (C) => { const p = C.borda === 'parede', zD = -C.halfWidth - (p ? 1.35 : 2.4), zF = zD - 3 * DEGRAU[0] - 0.1; return { zD, zF, xP: C.halfLength + (p ? 4.0 : 4.8), zN: C.halfWidth + 5 }; };
const canos = (o, L, r, op) => { for (const p of L) o.tubo(p, r, { lados: 6, ...op }); };

export default {
  horas: (C) => { const { zF, xP } = sala(C), HW = C.halfWidth, HL = C.halfLength, base = { fog: { color: 0xd9c3a0, near: 60, far: 420 }, stands: 1, focos: [[-HL * 0.7, 9, -HW * 0.6], [HL * 0.7, 9, -HW * 0.6], [HL * 0.7, 9, HW * 0.8]] };
    return {
      noite: luz('night', { ...base, sky: { top: 0x05070f, mid: 0x0a1226, horizon: 0x1c2038, sun: 0, sunSize: 0, halo: 0, stars: 1 }, hemi: { sky: 0xe6e6ee, ground: 0xa07850, intensity: 0.85 }, sun: { color: 0xfff1da, intensity: 2.3, pos: [-14, 40, 17] }, fill: { color: 0xfff0da, intensity: 0.42, pos: [30, 30, 22] }, fill2: { color: 0xdfe8ff, intensity: 0.30, pos: [0, 24, -40] },
        exposure: 0.96, rim: { color: 0xfff0d8, strength: 0.30 }, shade: { color: 0xfff2e2, level: 0.30 }, lamps: 1, contact: { blob: 0.42, spokes: 0.26 }, bloom: { strength: 0.22, radius: 0.5, threshold: 1.1 }, grade: { sat: 1.05, contrast: 1.07, gain: [1.01, 1.0, 0.985], lift: [0, 0.001, 0.004] },
        lampadas: [{ p: [-HL * 0.5, 5.6, zF + 2.2], cor: 0xffe2b4, forca: 1.5, raio: 6 }, { p: [HL * 0.5, 5.6, zF + 2.2], cor: 0xffe2b4, forca: 1.5, raio: 6 }, { p: [-xP + 1.6, 5.4, 0], cor: 0xffe2b4, forca: 1.4, raio: 5.5 }, { p: [xP - 1.6, 5.4, 0], cor: 0xffe2b4, forca: 1.4, raio: 5.5 }] }),
      tarde: luz('dusk', { ...base, sky: { top: 0x4f86c6, mid: 0x9cc2e4, horizon: 0xffe2b0, sun: 0xffdca8, sunSize: 1.4, halo: 0.6, stars: 0 }, hemi: { sky: 0xeef0f4, ground: 0xc08a52, intensity: 1.55 }, sun: { color: 0xffcf8c, intensity: 5.0, pos: [-20, 25, 40] }, fill: { color: 0xfff3e2, intensity: 0.75, pos: [-24, 30, 34] }, fill2: { color: 0xcfe2ff, intensity: 0.55, pos: [10, 22, -40] },
        exposure: 1.04, rim: { color: 0xffe3bd, strength: 0.32 }, shade: { color: 0xfff0dc, level: 0.36 }, lamps: 0, contact: { blob: 0.46, spokes: 0 }, bloom: { strength: 0.26, radius: 0.55, threshold: 1.05 }, grade: { sat: 1.06, contrast: 1.07, gain: [1.005, 1.0, 0.985], lift: [0.004, 0.003, 0.002] }, lampadas: [] }),
    }; },
  piso: { a: 0xb07c48, b: 0xd0a066, linha: 0xf6f1e4, zona: 0xc23a24, gastoL: 0.22, velhas: 0.75, reflexo: 2.4 },
  muro: MURO, tela: { cor: 0xe9e6da, malha: 0.12, fio: 0.0032, alfa: 0.42, ate: REDE }, marcaBola: 0x2a221c,
  area: (C) => { const { zF, xP, zN } = sala(C); return [-xP, zF, xP, zN]; },
  sala: (C) => { const { zF, xP, zN } = sala(C); return [[-xP, 0, zF], [xP, TETO, zN]]; },
  // No futsal quem segura o chute é a rede atrás de cada gol.
  cerca: (C) => [-1, 1].map((s) => [[s * (C.halfLength + 2.8), -C.halfWidth - 2.3], [s * (C.halfLength + 2.8), C.halfWidth + 2.3], 0.02, [-s, 0], 1]),

  async monta(K) {
    const { o, C, HL, HW, GHW, GH, parede, gente, brilhos, R, pausa } = K, { zD, zF, xP, zN } = sala(C), um = (l) => l[Math.floor(R() * l.length)], AZUL = 0x1f6473, CREME = 0xeadfc4, OURO = 0xe2a42e;
    K.cartaz('faixa', 2048, 256, faixa('RECREIO É COISA SÉRIA', ['#c23a2b', '#17505e', '#c23a2b', '#d98a1e']), { gasto: 0.04, base: 'pano', rug: 1 }); await pausa(true); K.cartaz('faixa2', 1024, 224, faixa('3º B NÃO CORRE, CHEGA', ['#17505e', '#c23a2b'], '#f4d47a'), { gasto: 0.04, base: 'pano', rug: 1 }); K.cartaz('escudo', 512, 576, escudo, { gasto: 0.24 }); K.cartaz('curva', 2048, 640, curva, { gasto: 0.2, base: 'reboco' }); await pausa(true);
    K.placa = K.cartaz('placar', 1024, 384, placar(0, 0, ''), { gasto: 0, base: 'liso', lume: 1.25, solida: true, rug: 0.5 }); K.cartaz('avisos', 1024, 640, avisos, { gasto: 0, base: 'liso', rug: 0.95 }); K.cartaz('vidro', 512, 256, vidraca, { gasto: 0, base: 'liso', lume: 1, solida: true, rug: 0.35 }); K.cartaz('letras', 1024, 128, palavras('COLÉGIO  ·  JOGA QUEM CHEGA', '#fff3d4'), { gasto: 0.3, base: 'madeira', rug: 0.5 }); await pausa(true);

    // ---------- paredes ----------
    o.parte = 'raso'; const janelas = [], passo = 3.7, nj = Math.floor((2 * xP - 1.4) / passo); for (let i = 0; i < nj; i++) janelas.push(-((nj - 1) / 2) * passo + i * passo);
    o.tinta(CREME, 'reboco', { gasto: 0.28 }); o.muro([-xP, zF], [xP, zF], 1.95, TETO, [0, 1], 1.0); for (const s of [-1, 1]) o.muro([s * xP, zF], [s * xP, zN], 1.95, TETO, [-s, 0], 1.0);
    o.tinta(AZUL, 'reboco', { gasto: 0.32 }); o.muro([-xP, zF], [xP, zF], 0, 1.85, [0, 1], 0.9); for (const s of [-1, 1]) o.muro([s * xP, zF], [s * xP, zN], 0, 1.85, [-s, 0], 0.9); o.tinta(OURO, 'reboco', { gasto: 0.3 }); o.muro([-xP, zF], [xP, zF], 1.85, 1.95, [0, 1], 1.2); for (const s of [-1, 1]) o.muro([s * xP, zF], [s * xP, zN], 1.85, 1.95, [-s, 0], 1.2);
    for (const x of janelas) { o.tinta(0xffffff, '@vidro', {}); quadro(o, x - 1.35, 5.15, 2.7, 1.6, zF + 0.01); o.tinta(0x4c585c, 'ferro', { gasto: 0.4 }); for (const y of [3.5, 5.2]) o.caixa(2.9, 0.09, 0.12, x, y, zF + 0.05, { sem: '-z' }); for (const q of [-1.42, 1.42]) o.caixa(0.09, 1.7, 0.12, x + q, 4.35, zF + 0.05, { sem: '-z' }); }
    o.tinta(0xd8cdb2, 'cimento', { gasto: 0.4 }); for (let i = 0; i <= nj; i++) { const x = -((nj - 1) / 2) * passo + (i - 0.5) * passo; if (Math.abs(x) < xP - 0.3) o.caixa(0.34, TETO - 1.3, 0.2, x, (TETO + 1.3) / 2, zF + 0.1, { sem: '-y-z' }); } // pilares
    await pausa();
    // A casca: o lado da câmera, com os vãos por onde o sol entra, e o telhado. Passa das pontas, senão o sol vaza na quina.
    o.parte = 'casca'; const vaos = janelas.map((x) => ({ x0: x - 1.35, x1: x + 1.35, y0: 3.9, y1: 6.6 })); o.tinta(CREME, 'reboco', { gasto: 0.3 }); for (const [a, b, c] of [[1.9, TETO, CREME], [0, 1.9, AZUL]]) { o.tinta(c, 'reboco', { gasto: 0.3 }); fachada(o, -xP - 0.3, xP + 0.3, a, b, zN, a ? vaos : [], { s: -1, esp: 0.25, vao: 'dentro' }); }
    for (const s of [-1, 1]) o.muro([s * (xP + 0.06), zF], [s * (xP + 0.06), zN], 0, TETO, [-s, 0], 2); o.tinta(0xa8a496, 'chapa', { gasto: 0.3 }); o.laje(-xP - 0.3, zF, xP + 0.3, zN, TETO, -1, 1.5);
    // Só de dentro: grade das janelas de cá, tesouras do telhado e as campânulas.
    o.parte = 'dentro'; o.tinta(0x4c585c, 'ferro', { gasto: 0.4 }); for (const v of vaos) { for (let i = 0; i <= 5; i++) o.caixa(0.04, 2.7, 0.05, v.x0 + i * 0.54, 5.25, zN + 0.1); for (let j = 0; j <= 4; j++) o.caixa(2.7, 0.04, 0.05, v.x0 + 1.35, 3.9 + j * 0.675, zN + 0.1); }
    const nt = Math.round((2 * xP) / 4.2), zc = (zF + zN) / 2, meia = (zN - zF) / 2, treli = 9; o.tinta(0x3f6f78, 'ferro', { gasto: 0.35 });
    for (let i = 0; i <= nt; i++) { const x = -xP + 0.3 + ((2 * xP - 0.6) * i) / nt, baixo = (u) => [x, TETO - 1.35 + 0.35 * u * u, zc + u * meia], alto = (u) => [x, TETO - 0.12, zc + u * meia]; o.tubo([baixo(-1), baixo(-0.5), baixo(0), baixo(0.5), baixo(1)], 0.05, { lados: 6 }); o.tubo([alto(-1), alto(1)], 0.05, { lados: 6 }); for (let k = 0; k < treli; k++) { const a = -1 + (2 * k) / treli, b = a + 1 / treli, c = a + 2 / treli; o.tubo([baixo(a), alto(b), baixo(c)], 0.026, { lados: 5 }); } }
    const lx = Math.max(3, Math.round(HL / 4)); for (let i = 0; i < lx; i++) for (const z of [-HW * 0.52, HW * 0.52]) { const x = -HL * 0.86 + ((2 * HL * 0.86) * i) / (lx - 1), y = 6.35; o.tinta(0x2f3437, 'ferro'); o.tubo([[x, TETO, z], [x, y + 0.5, z]], 0.012, { lados: 4 }); o.tinta(0x3d5f66, 'liso', { gasto: 0.2 }); o.em(x, y, z, () => o.torno([[0.05, 0.5], [0.09, 0.42], [0.30, 0.06], [0.32, 0], [0.29, 0.02], [0.08, 0.36], [0, 0.38]], { lados: 16 })); o.tinta(0xfff0d0, 'liso', { acesa: 14, gasto: 0 }); o.em(x, y + 0.05, z, () => o.torno([[0, 0], [0.24, 0.01], [0.2, 0.05], [0, 0.06]], { lados: 14 })); K.brilhosDentro.poe(x, y + 0.02, z, 1.5, 0xfff0d6, 0.9); }
    for (const v of vaos) { const k = Math.hypot(20, 40), d = (5.25 * k) / 25; K.brilhosDentro.facho([(v.x0 + v.x1) / 2, 5.25, zN], [(v.x0 + v.x1) / 2 + (20 / k) * d, 0, zN - (40 / k) * d], 1.2, 1.7, 0xffd9a0, 0.16, { dia: true }); } // o pó no sol
    o.parte = 'firme'; await pausa();

    // ---------- arquibancada: dois blocos, a mesa no meio ----------
    const [dz, dy] = DEGRAU, vao = 2.3, xA = xP - 1.5; for (const s of [-1, 1]) {
      const a = vao, b = xA, w = b - a, xc = (s * (a + b)) / 2; for (let k = 0; k < 3; k++) { const z = zD - k * dz, y = (k + 1) * dy; o.tinta(0xb4aea0, 'cimento', { gasto: 0.45 }); o.caixa(w, 0.10, dz + 0.02, xc, y - 0.05, z - dz / 2); o.tinta(k % 2 ? 0x2a7482 : AZUL, 'reboco', { gasto: 0.5 }); o.muro([xc - w / 2, z - 0.03], [xc + w / 2, z - 0.03], y - dy, y - 0.10, [0, 1]); o.tinta(OURO, 'reboco', { gasto: 0.55 }); o.caixa(w, 0.03, 0.06, xc, y - 0.012, z - 0.02, { sem: '-y-z' }); }
      o.tinta(0x9a9486, 'cimento', { gasto: 0.5 }); for (const x of [s * a, s * b]) { const n = x === s * a ? -s : s; for (let k = 0; k < 3; k++) o.muro([x, zD - k * dz], [x, zF], k * dy, (k + 1) * dy, [n, 0]); } o.tinta(0xd8d3c4, 'ferro', { gasto: 0.3 }); canos(o, [[[s * (a + 0.06), 0, zD + 0.02], [s * (a + 0.06), 0.95, zD + 0.02], [s * (a + 0.06), 2.15, zD - 2.3], [s * (a + 0.06), 1.26, zD - 2.3]], [[s * (a + 0.06), 0.42, zD - 1.15], [s * (a + 0.06), 1.54, zD - 1.15]]], 0.022);
    } await pausa();
    // Quem veio: metade de uniforme (camisa branca, manga azul), o resto dividido entre os dois times. Em bandos.
    const lugares = []; for (const s of [-1, 1]) for (let k = 0; k < 3; k++) for (let x = vao + 0.45; x < xA - 0.3; x += 0.62) lugares.push([s * x, k]); const alvo = Math.min(HL > 17 ? 56 : 44, Math.round(lugares.length * 0.62)), junto = (x, k) => 0.5 + 0.5 * Math.sin(x * 1.35 + k * 1.1) + 0.55 * R() + (Math.abs(x) < HL * 0.75 ? 0.25 : 0);
    lugares.map(([x, k]) => [x, k, junto(x, k)]).sort((a, b) => b[2] - a[2]).slice(0, alvo).forEach(([x, k]) => { const v = R(), uni = v < 0.42; gente.poe(x + (R() - 0.5) * 0.12, (k + 1) * dy, zD - k * dz - 0.40, (R() - 0.5) * 0.35, { jeito: 'sentado', tam: 0.80 + 0.2 * R(), pes: dy, fan: uni ? null : v < 0.70 ? 0 : 1, ...(uni ? { camisa: 0xf1eee4, camisa2: AZUL, padrao: 'manga', calca: 0x54698c } : {}) }); }); await pausa();

    // ---------- a mesa e o placar ----------
    o.tinta(0x7a4c2b, 'madeira', { gasto: 0.2 }); const zM = zD - 0.75; o.caixa(1.9, 0.05, 0.62, 0, 0.75, zM); for (const x of [-0.85, 0.85]) o.caixa(0.05, 0.72, 0.5, x, 0.36, zM); o.tinta(AZUL, 'pano', { gasto: 0.2 }); o.caixa(1.94, 0.46, 0.02, 0, 0.54, zM + 0.32); o.tinta(0xf4efe2, 'liso'); o.caixa(0.3, 0.02, 0.21, -0.5, 0.785, zM, { ry: 0.2 }); o.tinta(0xd8402f, 'liso'); o.em(0.62, 0.775, zM, () => o.torno([[0, 0], [0.05, 0], [0.06, 0.2], [0.03, 0.24], [0, 0.24]], { lados: 10 }));
    for (const x of [-0.45, 0.35]) { o.tinta(0x3b4a50, 'liso'); o.caixa(0.4, 0.04, 0.4, x, 0.45, zM - 0.75); o.caixa(0.4, 0.4, 0.03, x, 0.7, zM - 0.95); canos(o, [[[x - 0.18, 0, zM - 0.58], [x - 0.18, 0.45, zM - 0.6]], [[x + 0.18, 0, zM - 0.58], [x + 0.18, 0.45, zM - 0.6]]], 0.014); } gente.poe(-0.45, 0.47, zM - 0.72, 0.05, { jeito: 'sentado', pes: 0.47, quem: 1, camisa: 0xe2a42e }); gente.poe(0.35, 0.47, zM - 0.72, -0.05, { jeito: 'sentado', pes: 0.47, quem: 0, tam: 0.86, camisa: 0xf1eee4, camisa2: AZUL, padrao: 'manga' }); gente.poe(-1.45, 0, zM + 0.1, 0.2, { jeito: 'pe', quem: 0, camisa: 0x2b3a44, padrao: 'liso', calca: 0x6e5d46, cabelo: 0x8f8a82 });
    o.tinta(0x20262a, 'ferro', { gasto: 0.3 }); o.caixa(3.5, 1.38, 0.16, 0, 2.86, zF + 0.09); o.tinta(0xffffff, '@placar', {}); quadro(o, -1.68, 3.5, 3.36, 1.27, zF + 0.18);
    o.tinta(0xffffff, '@faixa', {}); const wf = Math.min(6.4, xA - vao - 0.8); quadro(o, -vao - 0.4 - wf, 3.12, wf, wf / 8, zF + 0.225); o.tinta(0xffffff, '@escudo', {}); quadro(o, vao + 0.55, 3.33, 1.12, 1.26, zF + 0.225); o.tinta(0xffffff, '@faixa2', {}); const w2 = Math.min(4.2, xA - vao - 3.4); if (w2 > 2) quadro(o, vao + 2.5, 3.0, w2, w2 / 4.6, zF + 0.225);
    await pausa();

    // ---------- as pontas ----------
    const tinge = (c, m = 'liso', j = {}) => o.tinta(c, m, { gasto: 0.25, ...j }); for (const s of [-1, 1]) {
      o.tinta(0xffffff, '@curva', {}); { const w = Math.min(19, zN - zF - 1); quadroPonta(o, s * (xP - 0.012), 2.0 + w * 0.3125, w, w * 0.3125, zc, -s); }
      const x = s * (xP - 0.02), n = -s; // colchões encostados atrás do gol, tabela de basquete recolhida, e a porta
      for (let i = -3; i <= 3; i++) { tinge(i % 2 ? 0x2456a6 : 0x1c4688, 'pano'); o.caixa(0.14, 1.75, 1.12, x + n * 0.09, 0.89, i * 1.16, { r: 0.05 }); }
      o.em(x + n * 0.95, 4.1, 0, () => { tinge(0xf3efe4); o.caixa(0.05, 1.05, 1.8); tinge(0xc23a2b); for (const [h, w, y, z] of [[0.05, 1.8, 0.5, 0], [0.05, 1.8, -0.5, 0], [1.05, 0.05, 0, 0.88], [1.05, 0.05, 0, -0.88], [0.04, 0.6, -0.08, 0], [0.04, 0.6, -0.42, 0], [0.38, 0.04, -0.25, 0.28], [0.38, 0.04, -0.25, -0.28]]) o.caixa(0.012, h, w, n * 0.03, y, z); tinge(0xe0702a, 'ferro'); o.tubo(Array.from({ length: 20 }, (_, k) => { const a = (k / 20) * 6.283; return [n * (0.28 + 0.225 * Math.cos(a)), -0.42, 0.225 * Math.sin(a)]; }), 0.012, { lados: 6, fecha: true }); tinge(0xf1eee4); for (let k = 0; k < 12; k++) { const a = (k / 12) * 6.283, b = a + 0.5; o.tubo([[n * (0.28 + 0.22 * Math.cos(a)), -0.43, 0.22 * Math.sin(a)], [n * (0.28 + 0.15 * Math.cos(b)), -0.62, 0.15 * Math.sin(b)], [n * (0.28 + 0.13 * Math.cos(a)), -0.82, 0.13 * Math.sin(a)]], 0.005, { lados: 3 }); } }, { rz: n * -0.42 });
      tinge(0x3f6f78, 'ferro'); canos(o, [[[x, 4.9, -0.6], [x + n * 0.75, 4.35, -0.45]], [[x, 4.9, 0.6], [x + n * 0.75, 4.35, 0.45]], [[x, 3.7, -0.6], [x + n * 0.95, 3.9, -0.45]], [[x, 3.7, 0.6], [x + n * 0.95, 3.9, 0.45]]], 0.03);
      const zp = -HW * 0.5 - 1.6; if (s < 0) { tinge(0x2f7a5b, 'madeira', { pe: true }); for (const q of [-0.47, 0.47]) { o.caixa(0.05, 2.2, 0.92, x + n * 0.03, 1.1, zp + q); } tinge(0xcfe0e6, 'liso'); for (const q of [-0.47, 0.47]) o.caixa(0.02, 0.5, 0.4, x + n * 0.065, 1.62, zp + q); tinge(0xd8cdb2, 'cimento'); o.caixa(0.1, 0.12, 2.2, x + n * 0.05, 2.27, zp); o.tinta(0xffffff, '@avisos', {}); quadroPonta(o, x + n * 0.05, 2.25, 1.9, 1.19, HW * 0.5 + 1.7, n); tinge(0x6a4226, 'madeira'); for (const y of [2.28, 1.03]) o.caixa(0.06, 0.06, 2.0, x + n * 0.03, y, HW * 0.5 + 1.7); }
      else { // bebedouro de inox com três torneiras, e o extintor
        o.tinta(0xc3c9ca, 'chapa', { gasto: 0.12 }); o.caixa(0.42, 0.24, 1.6, x + n * 0.21, 0.86, zp, { r: 0.03 }); o.caixa(0.05, 0.5, 1.6, x + n * 0.03, 1.2, zp); o.tinta(0x9da4a6, 'ferro', { gasto: 0.1 }); for (const q of [-0.5, 0, 0.5]) { o.tubo([[x + n * 0.05, 1.18, zp + q], [x + n * 0.2, 1.2, zp + q], [x + n * 0.22, 1.12, zp + q]], 0.014, { lados: 6 }); } canos(o, [[[x + n * 0.2, 0, zp - 0.6], [x + n * 0.2, 0.75, zp - 0.6]], [[x + n * 0.2, 0, zp + 0.6], [x + n * 0.2, 0.75, zp + 0.6]]], 0.03); tinge(0xc8281e, 'liso'); o.em(x + n * 0.12, 0.9, HW * 0.5 + 1.2, () => o.torno([[0, 0], [0.085, 0.01], [0.09, 0.4], [0.03, 0.47], [0, 0.5]], { lados: 14 })); }
      // Banco sueco com os coletes, a garrafa e a bola murcha: no canto de lá, fora do caminho.
      const zb = parede ? -HW * 0.72 : -HW - 1.2, xb = s * (parede ? HL + 2.1 : HL + 3.6); o.em(xb, 0, zb, () => { o.tinta(0xc98f52, 'madeira', { gasto: 0.2 }); o.caixa(2.2, 0.05, 0.28, 0, 0.36, 0, { r: 0.015 }); o.caixa(0.06, 0.34, 0.24, -0.85, 0.17, 0); o.caixa(0.06, 0.34, 0.24, 0.85, 0.17, 0); for (const [u, c] of [[-0.75, 0xe2f03c], [-0.5, 0xff7a2a], [0.1, 0xe2f03c]]) { tinge(c, 'pano', { gasto: 0.1 }); o.caixa(0.3, 0.05, 0.34, u, 0.41, 0, { r: 0.02, ry: R() }); o.caixa(0.26, 0.2, 0.02, u, 0.30, 0.16, { rx: 0.1 }); } tinge(0x7fc4e0); o.em(0.7, 0.385, 0, () => o.torno([[0, 0], [0.034, 0], [0.036, 0.15], [0.014, 0.19], [0.014, 0.215], [0, 0.215]], { lados: 9 })); }, { ry: Math.PI / 2 });
      if (parede) for (const [z, t, j] of [[HW * 0.38, 0.95, 'pe'], [-HW * 0.36, 0.82, 'pe'], [HW * 0.62, 0.9, 'encosta']]) gente.poe(s * (HL + 1.0 + 0.4 * R()), 0, z, n * Math.PI / 2 + (R() - 0.5) * 0.4, { jeito: j, tam: t, fan: s < 0 ? 0 : 1 }); else for (const z of [-HW * 0.55, HW * 0.55]) gente.poe(s * (HL + 3.7), 0, z, n * Math.PI / 2, { jeito: 'pe', fan: s < 0 ? 0 : 1 });
      await pausa();
    }
    // ---------- o lado da câmera: o nome pintado no taco, os reservas e o que a turma largou ----------
    K.cartaz('chao', 2048, 224, palavras('GINÁSIO DO COLÉGIO', '#1c5a68'), { gasto: 0.42, base: 'madeira', rug: 0.4 }); await pausa(true); const wc = Math.min(12, HL * 1.1); o.tinta(0xffffff, '@chao', {}); quadroChao(o, 0, HW + 1.75, wc, wc * 0.11);
    for (const s of [-1, 1]) {
      const x = s * HL * 0.60, z = HW + 3.4; o.tinta(0xc98f52, 'madeira', { gasto: 0.2 }); o.caixa(2.6, 0.05, 0.3, x, 0.40, z, { r: 0.015 }); for (const q of [-1, 1]) o.caixa(0.06, 0.38, 0.26, x + q, 0.19, z); for (const q of [-0.8, 0, 0.75]) gente.poe(x + q, 0.43, z, Math.PI + (R() - 0.5) * 0.5, { jeito: 'sentado', pes: 0.43, fan: s < 0 ? 0 : 1, tam: 0.9 + 0.1 * R() });
      await pausa();
      for (const [q, c, c2] of [[0, 0x2c4f7c, 0xe2a42e], [0.46, 0xb23a48, 0x2b3a44], [0.98, 0x3f7d58, 0xe9e2d0]]) o.em(x - s * (2.1 + q), 0, HW + 1.35 + 0.25 * R(), () => { tinge(c, 'pano'); o.caixa(0.34, 0.32, 0.2, 0, 0.14, 0, { r: 0.08, rx: -0.35 }); tinge(c2, 'pano'); o.caixa(0.24, 0.14, 0.07, 0, 0.11, 0.12, { r: 0.03, rx: -0.35 }); }, { ry: (R() - 0.5) * 1.2 });
      await pausa();
      for (let i = 0; i < 4; i++) { tinge([0x7fc4e0, 0xe5483a, 0xf3efe4, 0xe2a42e][i], 'liso', { gasto: 0.1 }); o.em(x + s * 1.2 + i * 0.13, 0, HW + 1.3 + 0.06 * (i % 2), () => o.torno([[0, 0], [0.034, 0], [0.036, 0.15], [0.014, 0.19], [0.014, 0.215], [0, 0.215]], { lados: 9 })); }
    } await pausa();

    // ---------- tabela de madeira (modos de parede) ----------
    if (parede) {
      const J = { gasto: 0.12, treme: 0.45 }, h = MURO.fundo, painel = (w, x, z, ry, i) => o.em(x, 0, z, () => { // painel com a face em z = 0, virado para +z
        for (let k = 0; k < 5; k++) { o.tinta([0xc08a4c, 0xb67f43, 0xcb9656, 0xb98448][(i * 3 + k) % 4], 'madeira', J); o.caixa(w - 0.012, 0.185, 0.03, 0, 0.13 + k * 0.19, -0.015, { passo: 0.4, sem: ry ? '' : '-z' }); } o.tinta(0x8e5a2c, 'madeira', J); o.caixa(w, 0.05, 0.02, 0, 0.018, -0.012, { passo: 0.4 }); o.tinta(0xa86f38, 'madeira', J); o.caixa(0.07, h, 0.07, -w / 2, h / 2, -0.075); }, { ry });
      const lado = (a, b, z, x, ry) => { const n = Math.max(1, Math.round((b - a) / 1.5)), w = (b - a) / n; for (let i = 0; i < n; i++) { const c = a + w * (i + 0.5); painel(w, x ?? c, x == null ? z : c, ry, i); } };
      lado(-HL, HL, -HW, null, 0); await pausa(); for (const s of [-1, 1]) doLadoDoGol(K, (a, b) => { lado(a, b, 0, s * HL, -s * Math.PI / 2); o.tinta(0xc23a2b, 'madeira', { ...J, gasto: 0.3 }); o.caixa(0.1, 0.07, b - a + 0.02, s * (HL + 0.045), h + 0.01, (a + b) / 2, { r: 0.025 }); }); o.tinta(0xc23a2b, 'madeira', { ...J, gasto: 0.3 }); o.caixa(2 * HL + 0.14, 0.07, 0.1, 0, h + 0.01, -HW - 0.045, { r: 0.025 });
      if (GH < h - 0.03) for (const s of [-1, 1]) { o.tinta(0xc08a4c, 'madeira', J); o.caixa(0.03, h - GH - 0.05, 2 * GHW, s * (HL + 0.02), (h + GH + 0.05) / 2, 0); o.tinta(0xc23a2b, 'madeira', J); o.caixa(0.1, 0.07, 2 * GHW + 0.1, s * (HL + 0.045), h + 0.01, 0, { r: 0.025 }); }
      o.tinta(0xffffff, '@letras', { treme: 0.45 }); for (const x of HL > 13 ? [-HL * 0.5, HL * 0.5] : [0]) quadro(o, x - 2.4, 0.80, 4.8, 0.6, -HW + 0.003);
      // Do lado da câmera, um rodapé inteiro e a tábua só por dentro.
      o.tinta(0xb67f43, 'madeira', { gasto: 0.15 }); o.caixa(2 * HL + 0.1, 0.13, 0.07, 0, 0.065, HW + 0.035, { sem: '-y' }); o.tinta(0xc23a2b, 'madeira', { gasto: 0.3 }); o.caixa(2 * HL + 0.1, 0.02, 0.075, 0, 0.14, HW + 0.037, { sem: '-y' }); o.parte = 'raso'; o.tinta(0xc08a4c, 'madeira', J); o.muro([-HL, HW], [HL, HW], 0.15, MURO.frente, [0, -1], 0.4); o.parte = 'firme';
      o.tinta(0xdcd8ca, 'ferro', { gasto: 0.2 }); const np = Math.round(HL / 2.6); for (let i = 0; i <= np; i++) { const x = -HL + (2 * HL * i) / np; o.tubo([[x, 0, -HW - 0.13], [x, REDE, -HW - 0.13]], 0.026, { lados: 7 }); } for (const s of [-1, 1]) for (const z of [-HW * 0.55, HW * 0.55, HW]) o.tubo([[s * (HL + 0.13), 0, z], [s * (HL + 0.13), REDE, z]], 0.026, { lados: 7 }); canos(o, [[[-HL, REDE, -HW - 0.1], [HL, REDE, -HW - 0.1]], ...[-1, 1].map((s) => [[s * (HL + 0.1), REDE, -HW], [s * (HL + 0.1), REDE, HW]])], 0.016);
    } else { o.tinta(0xdcd8ca, 'ferro', { gasto: 0.2 }); for (const s of [-1, 1]) { const x = s * (HL + 2.8); for (const z of [-HW - 2.3, -HW * 0.4, HW * 0.4, HW + 2.3]) o.tubo([[x + s * 0.03, 0, z], [x + s * 0.03, REDE, z]], 0.03, { lados: 7 }); o.tubo([[x, REDE, -HW - 2.3], [x, REDE, HW + 2.3]], 0.018, { lados: 6 }); } }
    await pausa();
  },
  // De dia a vidraça é o céu; de noite, o escuro lá fora. E só o sol é barrado pelo telhado.
  hora(h, K) { const dia = h === 'tarde'; K.malha('casca').castShadow = dia; const u = K.malha('@vidro').material.uniforms; u.uLume.value = dia ? 1.7 : 0.02; u.uClaro.value = dia ? 1 : 0.10; },
  placar(a, b, texto, K) { K.placa.redesenha(placar(a, b, texto)); },
};

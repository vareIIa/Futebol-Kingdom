// Laje da pensão: a quadra riscada no terraço do quarto andar. O que manda aqui é a vista: por cima da
// mureta do fundo a câmera da partida desce 14° a 24°, então a cidade foi posta nessa fresta: as lajes
// vizinhas logo abaixo, a rua lá no chão com farol passando, e do outro lado dela o morro (à esquerda)
// e os prédios (à direita). d: metros para trás da mureta.
import { FOLHA } from '../enfeite.js';
import { cidade, letreiro } from '../pinturas/rua.js';
import { camisas, gato, lua, pensao, plaquinhas } from '../pinturas/laje.js';
import { FORA, antena, cadeira, caixaDagua, carro, cartazPredio, casaLonge, doLadoDoGol, fio, horizonte, luz, meiaFrente, predio, quadro, vaso } from './comum.js';

const MURO = { fundo: 1.1, frente: 0.4, lado: 1.1 }, TETO = 4.9, RUA = -10.4, ABA = 5.4;
const PAREDE = 0xc98268, CAPA = 0x2ea79f;

export default {
  horas: ({ halfLength: HL, halfWidth: HW }) => ({
    noite: luz('night', { ...FORA.noite,
      sky: { top: 0x080a22, mid: 0x1c1746, horizon: 0x55305f, sun: 0x000000, sunSize: 0, halo: 0, stars: 1 }, fog: { color: 0x261c4a, near: 32, far: 180 }, hemi: { sky: 0x6f7ad6, ground: 0x3a2c38, intensity: 0.62 }, sun: { color: 0xffdcaa, intensity: 2.4, pos: [-26, 48, 30] }, fill: { color: 0x8f9cff, intensity: 0.45, pos: [40, 40, 30] }, stands: 0.72,
      lampadas: [{ p: [0, 5.2, -HW * 0.25], cor: 0xffb45e, forca: 4.4, raio: 6.5 }, { p: [-HL - 1.2, 2.9, -HW + 3.7], cor: 0xffc58a, forca: 7, raio: 3.0 }, { p: [3.5, 1.4, -HW - 6.5], cor: 0xffb45e, forca: 13, raio: 5.5 }, { p: [HL + 2.4, 2.9, -HW + 1.2], cor: 0xffc27a, forca: 3.6, raio: 3.4 }] }),
    tarde: luz('dusk', { ...FORA.tarde, stands: 0.96 }),
  }),
  piso: { a: 0x959089, b: 0x767983, pintura: 0.72, junta: 3, linha: 0x3fd6c8, zona: 0xf0c23a, gastoL: 0.42, banho: 0.16 },
  muro: MURO, tela: { cor: 0x9aa3b4, malha: 0.13, fio: 0.0028, alfa: 0.30, ate: TETO }, marcaBola: 0x3a2622,
  area: (C) => [-C.halfLength - ABA, -C.halfWidth - 0.1, C.halfLength + ABA, C.halfWidth + 7],

  async monta(K) {
    const { o, HL, HW, GHW, GH, GD, gente, folhas, brilhos, brilhosDentro, R, pausa } = K, F = -HW, LX = HL + ABA, um = (l) => l[Math.floor(R() * l.length)];
    K.cartaz('gato', 768, 768, gato, { gasto: 0.2 }); await pausa(true); K.cartaz('pensao', 160, 768, pensao, { gasto: 0, base: 'liso', rug: 0.5, lume: 1.5 }); K.cartaz('camisas', 768, 288, camisas, { gasto: 0, base: 'pano', rug: 0.95 });
    K.placa = K.cartaz('placar', 768, 384, plaquinhas(0, 0, ''), { gasto: 0.08, base: 'madeira' }); K.cartaz('caiu', 1024, 160, letreiro('CAIU NA RUA,', '#fff3d4', '#7a2f33'), { gasto: 0.34 }); K.cartaz('busca', 1024, 160, letreiro('VOCÊ BUSCA', '#fff3d4', '#7a2f33'), { gasto: 0.34 }); K.cartaz('lua', 256, 256, lua, { gasto: 0, base: 'liso', lume: 1.5 }); await pausa(true);

    // ---------- a mureta e a tela ----------
    o.tinta(PAREDE, 'reboco', { gasto: 0.5 }); o.caixa(2 * LX, MURO.fundo, 0.18, 0, MURO.fundo / 2, F - 0.09, { sem: '-y' }); meiaFrente(K, MURO.frente);
    for (const s of [-1, 1]) {
      doLadoDoGol(K, (a, b) => o.caixa(0.18, MURO.lado, b - a, s * (HL + 0.09), MURO.lado / 2, (a + b) / 2, { sem: '-y' })); if (GH < MURO.lado - 0.02) o.caixa(0.18, MURO.lado - GH, 2 * GHW, s * (HL + 0.09), (MURO.lado + GH) / 2, 0);
      o.caixa(0.1, MURO.lado, 2 * GHW + 0.5, s * (HL + GD + 0.35), MURO.lado / 2, 0, { sem: '-y' }); o.caixa(0.18, 1.05, 2 * HW + 5.4, s * (LX - 0.09), 0.525, 2.7, { sem: '-y' });
    }
    o.tinta(CAPA, 'reboco', { gasto: 0.45 }); o.caixa(2 * LX + 0.08, 0.07, 0.26, 0, MURO.fundo + 0.035, F - 0.09); for (const s of [-1, 1]) { doLadoDoGol(K, (a, b) => o.caixa(0.24, 0.06, b - a, s * (HL + 0.12), MURO.lado + 0.03, (a + b) / 2)); o.caixa(0.26, 0.07, 2 * HW + 5.4, s * (LX - 0.09), 1.085, 2.7); }
    { // CAIU NA RUA, [placar] VOCÊ BUSCA
      const w = Math.min(6.2, HL - 2.4), x = 1.45 + w / 2 + (HL - 1.45 - w) * 0.28; o.tinta(0xffffff, '@caiu', {}); quadro(o, -x - w / 2, 0.96, w, 0.82, F + 0.004); o.tinta(0xffffff, '@busca', {}); quadro(o, x - w / 2, 0.96, w, 0.82, F + 0.004);
      o.tinta(0x4a2f4e, 'madeira', { gasto: 0.4, treme: 0.6 }); o.caixa(2.06, 1.06, 0.05, 0, MURO.fundo + 0.66, F - 0.05); o.tinta(0xffffff, '@placar', { treme: 0.6 }); quadro(o, -1, MURO.fundo + 1.16, 2, 1, F - 0.02);
    }
    // Postes pretos, os cabos de cima e as lâmpadas penduradas de um a outro. Os das pontas não fazem sombra: ela riscaria a quadra.
    const n = 2 * Math.round(HL / 4.2), PX = Array.from({ length: n + 1 }, (_, i) => -HL + (2 * HL * i) / n), lampada = (x, y, z, B = brilhos) => { o.tinta(0x1d1d1f, 'liso', { gasto: 0 }); o.caixa(0.03, 0.07, 0.03, x, y + 0.05, z, { sem: '-y+y' }); o.tinta(0xffd48a, 'liso', { acesa: 3, gasto: 0 }); o.em(x, y - 0.02, z, () => o.torno([[0, -0.06], [0.036, -0.045], [0.05, -0.01], [0.03, 0.045], [0, 0.055]], { lados: 6, vinco: 80 })); B.poe(x, y, z, 0.62, 0xffb04a, 0.85); };
    const cordao = (a, b, q, m, B) => { o.tinta(0x17171a, 'liso', { gasto: 0 }); fio(o, a, b, q, 0.009, 14); for (let i = 0; i < m; i++) { const u = (i + 0.5) / m; lampada(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - 4 * q * u * (1 - u) - 0.09, a[2] + (b[2] - a[2]) * u, B); } };
    o.parte = 'raso'; o.tinta(0x23242b, 'liso', { gasto: 0.3 }); for (const x of PX) { o.tubo([[x, 0.9, F - 0.1], [x, TETO + 0.12, F - 0.1]], 0.034, { lados: 7 }); } o.tubo([[-HL, TETO, F - 0.05], [HL, TETO, F - 0.05]], 0.016, { lados: 5 });
    for (const s of [-1, 1]) { o.tinta(0x23242b, 'liso', { gasto: 0.3 }); for (const z of [-HW * 0.34, HW * 0.34, HW + 0.02]) o.tubo([[s * (HL + 0.1), 0.9, z], [s * (HL + 0.1), TETO + 0.12, z]], 0.034, { lados: 7 }); o.tubo([[s * (HL + 0.05), TETO, F], [s * (HL + 0.05), TETO, HW]], 0.016, { lados: 5 }); cordao([s * (HL + 0.1), TETO + 0.1, F - 0.1], [s * (HL + 0.1), TETO + 0.1, HW], 0.3, Math.round(HW / 0.9)); }
    for (let i = 0; i < n; i++) cordao([PX[i], TETO + 0.1, F - 0.1], [PX[i + 1], TETO + 0.1, F - 0.1], 0.24, Math.round((2 * HL) / n / 0.72)); await pausa();
    // Os que cruzam por cima da quadra só existem para a câmera que está debaixo deles.
    o.parte = 'dentro'; for (const [a, b] of [[-HL, -HL * 0.35], [0, HL * 0.25], [HL, HL * 0.35]]) cordao([a, TETO + 0.1, F], [b, TETO + 0.3, HW + 1.2], 0.5, Math.round(HW * 1.5), brilhosDentro); o.parte = 'firme'; await pausa();

    // ---------- a casinha da escada, com a caixa-d'água e o letreiro ----------
    {
      const x1 = -HL - 0.42, w = 2.9, x0 = x1 - w, z0 = F + 0.02, z1 = F + 2.75, h = 2.62; o.tinta(0x3b2f63, 'reboco', { gasto: 0.4 }); o.muro([x0, z1], [x1, z1], 0, h, [0, 1]); o.muro([x0, z0], [x0, z1], 0, h, [-1, 0]); o.muro([x0, z0], [x1, z0], 0, h, [0, -1]); o.tinta(0x54407e, 'reboco', { gasto: 0.45 }); const p = { z0: z0 + 0.95, z1: z0 + 1.85, h: 2.1 }; o.muro([x1, z0], [x1, p.z0], 0, h, [1, 0]); o.muro([x1, p.z1], [x1, z1], 0, h, [1, 0]); o.muro([x1, p.z0], [x1, p.z1], p.h, h, [1, 0]);
      o.tinta(0xeab25c, 'reboco', { acesa: 0.75, gasto: 0.25 }); o.muro([x1 - 0.7, p.z0 - 0.2], [x1 - 0.7, p.z1 + 0.2], 0, p.h + 0.2, [1, 0]); for (const [z, q] of [[p.z0, 1], [p.z1, -1]]) o.muro([x1, z], [x1 - 0.7, z], 0, p.h, [0, q]); brilhos.poe(x1 - 0.1, 1.5, (p.z0 + p.z1) / 2, 1.7, 0xffb850, 0.45); // a porta vive aberta
      o.tinta(0x2a2338, 'madeira', { gasto: 0.3 }); for (const z of [p.z0, p.z1]) o.caixa(0.1, p.h, 0.07, x1, p.h / 2, z); o.caixa(0.1, 0.08, p.z1 - p.z0, x1, p.h, (p.z0 + p.z1) / 2); o.tinta(0x9a6a3c, 'cimento', { acesa: 0.12 }); for (let i = 0; i < 3; i++) o.caixa(0.6, 0.18, 0.24, x1 - 0.4, 1.28 - i * 0.26, p.z0 + 0.16 + i * 0.26); o.tinta(0x5a3a26, 'madeira', { acesa: 0.1 }); o.tubo([[x1 - 0.5, 1.75, p.z0], [x1 - 0.5, 1.0, p.z1]], 0.025, { lados: 5 }); o.caixa(0.02, 0.26, 0.34, x1 - 0.68, 1.72, p.z1 - 0.28);
      o.tinta(0xa59f98, 'cimento', { gasto: 0.7 }); o.caixa(w + 0.4, 0.15, z1 - z0 + 0.35, (x0 + x1) / 2, h + 0.075, (z0 + z1) / 2 + 0.05); o.tinta(0xffffff, '@gato', {}); quadro(o, (x0 + x1) / 2 - 1.24, h - 0.08, 2.48, 2.48, z1 + 0.006);
      o.tinta(0x8a857d, 'cimento', { gasto: 0.7 }); o.caixa(1.5, 0.34, 1.5, x0 + 1.0, h + 0.32, z0 + 1.15); caixaDagua(o, x0 + 1.0, h + 0.49, z0 + 1.15, 1.32, 0x2ab3aa);
      // PENSÃO: o painel preto em pé na quina, de frente para a quadra.
      const X = x1 - 0.05, Z = z1 + 0.10, y0 = 2.35, H = 2.75, W = H * 160 / 768; o.parte = 'raso'; o.tinta(0x15111c, 'liso', { gasto: 0.2 }); o.caixa(W + 0.1, H + 0.1, 0.14, X, y0 + H / 2, Z); o.tubo([[X, h + 0.1, Z - 0.3], [X, y0 + H * 0.8, Z - 0.08]], 0.02, { lados: 5 }); o.tinta(0xffffff, '@pensao', { acesa: 1 }); quadro(o, X - W / 2, y0 + H, W, H, Z + 0.075); brilhos.poe(X, y0 + H * 0.5, Z + 0.3, 2.3, 0xff3a2c, 0.30); brilhos.poe(X, y0 + H * 0.82, Z + 0.3, 1.2, 0xff4a3a, 0.22); brilhos.poe(X, y0 + H * 0.2, Z + 0.3, 1.2, 0xff4a3a, 0.22);
      o.parte = 'firme'; // A pipa que ficou presa na antena.
      const ax = x0 + 2.35, ay = h + 0.15, az = z0 + 0.5; antena(o, ax, ay, az, 0.35); folhas.quadro([[ax + 0.35, ay + 1.35, az + 0.1], [ax + 0.78, ay + 1.62, az + 0.14], [ax + 0.62, ay + 2.15, az + 0.1], [ax + 0.12, ay + 1.86, az + 0.06]], [0, 0.1, 1], 0xf2c230, null, 0.04, 1); folhas.quadro([[ax + 0.35, ay + 1.35, az + 0.11], [ax + 0.78, ay + 1.62, az + 0.15], [ax + 0.45, ay + 1.74, az + 0.13], [ax + 0.45, ay + 1.74, az + 0.13]], [0, 0.1, 1], 0xe5483a, null, 0.04, 1); for (let i = 0; i < 7; i++) folhas.pano(ax + 0.32 - i * 0.045, ay + 1.33 - i * 0.16, az + 0.1, 0.10, 0.10, i % 2 ? 0xe5483a : 0xf3efe4, { bal: 0.05 });
    } await pausa();

    // ---------- o canto do varal ----------
    {
      const a = HL + 0.55, b = LX - 0.5, z = F + 1.25, y = 2.15; o.tinta(0x8b9092, 'ferro', { gasto: 0.5 }); for (const x of [a, b]) o.tubo([[x, 0, z], [x, y + 0.1, z]], 0.03, { lados: 6 }); o.tinta(0xe9e4d6, 'liso', { gasto: 0 }); fio(o, [a, y, z], [b, y, z], 0.05, 0.006); fio(o, [a, y, z - 0.6], [b, y, z - 0.6], 0.07, 0.006);
      const w = Math.min(2.7, b - a - 1.1); o.tinta(0xffffff, '@camisas', {}); quadro(o, a + 0.12, y - 0.02, w, w * 0.375, z + 0.01); folhas.pano(b - 0.52, y - 0.02, z, 0.85, 1.25, 0x6fb6d6, { faixas: [0x6fb6d6, 0xf1efe6, 0xf1efe6] }); folhas.pano(a + 0.9, y - 0.05, z - 0.6, 1.5, 1.35, 0xf1ecdc); folhas.pano(b - 0.8, y - 0.05, z - 0.6, 0.7, 0.8, 0xe5483a);
      for (const [x, d, r, q, c, t] of [[HL + 0.45, 0.35, 0.17, 0.75, 0xa9542f, FOLHA.espada], [HL + 0.95, 0.30, 0.13, 0.42, 0x2f6d8f, FOLHA.miuda], [HL + 1.45, 0.34, 0.19, 0.95, 0xd9d2c0, FOLHA.espada], [HL + 2.0, 0.30, 0.13, 0.4, 0xa9542f, FOLHA.miuda], [HL + 2.7, 0.36, 0.2, 0.8, 0xe5b23a, FOLHA.espada]]) vaso(o, folhas, x, 0, F + d, r, c, q, { tipo: t, cor: t === FOLHA.miuda ? um([0xd6609a, 0xe0b84a, 0x5d8f45]) : um([0x4d7a3a, 0x3f7a4a]) });
      o.tinta(0x8d8a86, 'cimento', { gasto: 0.6 }); o.caixa(1.0, 0.75, 0.6, LX - 0.8, 0.45, F + 0.5); o.tinta(0x26282c, 'ferro'); o.tubo([[HL + 2.4, MURO.fundo, F - 0.06], [HL + 2.4, 3.1, F - 0.06], [HL + 2.4, 3.2, F + 0.3]], 0.02, { lados: 6 }); lampada(HL + 2.4, 3.08, F + 0.32); brilhos.poe(HL + 2.4, 3.05, F + 0.32, 1.5, 0xffb04a, 0.5);
    } await pausa();

    // ---------- quem está no terraço ----------
    const som = (x, z, ry, s) => o.em(x, 0, z, () => { for (const [y, h] of [[0.46, 0.92], [1.24, 0.62]]) { o.tinta(0x24222a, 'madeira', { gasto: 0.25 }); o.caixa(0.62, h, 0.5, 0, y, 0, { r: 0.02 }); o.tinta(0x3f434a, 'liso', { gasto: 0.1 }); for (const [cy, r] of h > 0.7 ? [[0.24, 0.235]] : [[0.64, 0.12], [0.36, 0.05]]) o.em(h > 0.7 ? 0 : 0, h > 0.7 ? 0.44 : 0.6 + cy, 0.252, () => o.torno([[0, 0.012], [r * 0.32, 0.03], [r * 0.4, -0.01], [r * 0.86, 0.02], [r, 0.03], [r * 1.08, 0.0]], { lados: 18, eixo: 'z', fechada: false })); } }, { ry, s });
    som(HL + 1.5, F + 3.9, -0.55, 1); cadeira(o, -HL - 2.7, 0, F + 3.9, 0.9, 0xf0eee6); gente.poe(-HL - 2.7, 0.45, F + 3.9, 0.9, { jeito: 'sentado', pes: 0.45, quem: 1, cabelo: 0xc9c4bb, camisa: 0x8d5aa0, camisa2: 0xe9d9ee, padrao: 'listra' });
    for (const s of [-1, 1]) { const lado = s < 0 ? 0 : 1, de = -s * Math.PI / 2; for (const [d, z, j, t, f, q] of [[0.75, HW * 0.62, 'pe', 0.98, lado, 0], [0.8, HW * 0.38, 'pe', 0.78, lado, 1], [0.95, -HW * 0.36, 'pe', 1, lado, 0], [1.5, HW * 0.82, 'encosta', 1.02, null, 1], [1.9, -HW * 0.18, 'pe', 0.96, null, 0]]) gente.poe(s * (HL + GD * (Math.abs(z) < GHW + 0.4 ? 1 : 0) + d), 0, z, de + (R() - 0.5) * 0.4, { jeito: j, tam: t, fan: f, quem: q }); }
    gente.poe(HL + 2.9, 0, F + 3.2, -0.5, { jeito: 'pe', quem: 1, fan: 1 }); gente.poe(HL + 3.7, 0, F + 2.9, -0.7, { jeito: 'pe', quem: 0, tam: 0.7, fan: 1 });
    const N = HW + 3.75; for (const [x, d, c, op] of [[-HL * 0.58, 0, 0xf0eee6, { quem: 0, cabelo: 0xb9b4ac, camisa: 0x6f8a9a }], [-HL * 0.58 + 0.85, -0.12, 0x3f7fb0, { quem: 1, fan: 0 }], [HL * 0.5, 0, 0xf0eee6, { quem: 0, fan: 1 }], [HL * 0.5 + 0.85, 0.1, 0xd8402f, { quem: 1, camisa: 0xe8e2d0 }]]) { const a = Math.PI + (R() - 0.5) * 0.4; cadeira(o, x, 0, N + d, a, c); gente.poe(x, 0.45, N + d, a, { jeito: 'sentado', pes: 0.45, ...op }); } gente.poe(HL * 0.5 - 0.9, 0, N + 0.1, Math.PI + 0.2, { jeito: 'pe', tam: 0.7, fan: 1 }); gente.poe(-HL * 0.58 + 1.8, 0, N + 0.2, Math.PI - 0.2, { jeito: 'pe', quem: 1, tam: 0.76, fan: 0 });
    // O que largaram atrás da mureta de cá: baixo, para não entrar na repetição.
    const chinelo = (x, z, ry, c) => o.em(x, 0, z, () => { o.tinta(c, 'liso', { gasto: 0.3 }); o.caixa(0.10, 0.018, 0.25, 0, 0.012, 0, { r: 0.008 }); o.tinta(0xf3efe4, 'liso'); o.tubo([[-0.045, 0.02, -0.01], [0, 0.055, 0.045], [0.045, 0.02, -0.01]], 0.007, { lados: 4 }); }, { ry }); for (const [x, c] of [[-1.8, 0x2f7fb8], [0.6, 0xe5483a], [HL * 0.66, 0xf2c230]]) { chinelo(x, HW + 0.6, 0.3 + R(), c); chinelo(x + 0.18, HW + 0.64, R() - 0.5, c); }
    o.tinta(0x2f7fb8, 'liso', { gasto: 0.3 }); o.em(HL * 0.26, 0, HW + 0.62, () => { o.torno([[0, 0], [0.13, 0], [0.17, 0.30], [0.18, 0.30], [0.18, 0.32], [0.15, 0.32], [0.12, 0.05], [0, 0.05]], { lados: 14 }); }); for (let i = 0; i < 5; i++) { o.tinta([0x7fc4e0, 0xe5483a, 0xf3efe4, 0x3f9a63, 0xf2c230][i], 'liso', { gasto: 0.1 }); o.em(HL * 0.26 + 0.38 + i * 0.13, 0, HW + 0.58 + 0.06 * (i % 2), () => o.torno([[0, 0], [0.034, 0], [0.036, 0.15], [0.014, 0.19], [0.014, 0.215], [0, 0.215]], { lados: 9 })); }
    o.tinta(0x2c4f7c, 'pano', { gasto: 0.3 }); o.caixa(0.36, 0.30, 0.22, -HL * 0.34, 0.14, HW + 0.62, { r: 0.08, rx: -0.3, ry: 0.4 });
    // Mangueira de jardim enrolada, com a ponta esquecida até o ralo.
    o.tinta(0x3f9a63, 'liso', { gasto: 0.2 }); { const x = -HL * 0.72, z = HW + 1.35, P = []; for (let i = 0; i <= 60; i++) { const a = i * 0.42, r = 0.36 + 0.05 * Math.sin(i * 0.9); P.push([x + Math.cos(a) * r, 0.03 + 0.012 * (i / 12), z + Math.sin(a) * r * 0.9]); } for (let i = 1; i < 14; i++) P.push([x + 0.4 + i * 0.17, 0.02, z + 0.1 + 0.22 * Math.sin(i * 0.75)]); o.tubo(P, 0.02, { lados: 5 }); o.tinta(0x3a3a3c, 'ferro', { gasto: 0.5 }); o.em(x + 2.95, 0.002, z + 0.05, () => o.torno([[0, 0.006], [0.11, 0.006], [0.125, 0]], { lados: 16, fechada: false })); } await pausa();

    // ---------- as lajes vizinhas, um ou dois metros abaixo, com gente vendo o jogo ----------
    const vizinha = (x0, x1, d0, d1, y, cor, borda) => { const w = x1 - x0, m = (x0 + x1) / 2, z = F - (d0 + d1) / 2, d = d1 - d0; o.tinta(cor, 'reboco', { gasto: 0.6 }); o.caixa(w, y - RUA, d, m, (y + RUA) / 2, z, { sem: '-y-z+y', passo: 2.6 }); o.tinta(0x97928a, 'cimento', { gasto: 0.75 }); o.laje(x0, F - d1, x1, F - d0, y, 1, 1.6); o.tinta(borda, 'reboco', { gasto: 0.55 }); for (const s of [-1, 1]) o.caixa(0.14, 0.5, d, m + s * (w / 2 - 0.07), y + 0.25, z, { sem: '-y', passo: 2 }); o.caixa(w - 0.28, 0.5, 0.14, m, y + 0.25, F - d1 + 0.07, { sem: '-y', passo: 2 }); };
    o.parte = 'raso';
    vizinha(-9.4, -1.6, 2.4, 10.2, -1.9, 0xd9b98a, 0xe5dcc4); vizinha(-0.4, 7.6, 2.0, 9.6, -2.4, 0x7f9fb0, 0xd9d2c0); vizinha(8.6, 16.4, 2.8, 11, -1.7, 0xb8604a, 0xe0b060); vizinha(-19.6, -10.6, 3.0, 11.5, -2.7, 0x86a889, 0xe9e2d0); vizinha(17.6, 27, 2.6, 10.4, -2.9, 0xe0c25a, 0xd9d2c0); vizinha(-31, -21, 2.4, 12, -1.6, 0xc77b52, 0xc9bfa6); vizinha(28.4, 38, 3, 12, -2.0, 0x86a889, 0xe9e2d0); await pausa();
    const vizinho = (x, d, y, op = {}, a = 0) => gente.poe(x, y, F - d, a + (R() - 0.5) * 0.4, { jeito: 'pe', quem: R() < 0.5 ? 0 : 1, ...op });
    { const y = -1.9; caixaDagua(o, -8.2, y, F - 8.6, 1.15); antena(o, -2.4, y, F - 9.2, 1.1); for (const [x, q, op] of [[-7.4, 6.4, { fan: 0 }], [-6.6, 6.6, { fan: 0 }], [-5.7, 6.2, { tam: 0.72, fan: 0 }], [-3.4, 7.2, {}]]) vizinho(x, q, y, op, 0.1); cadeira(o, -4.6, y, F - 6.6, 0.1, 0xf0eee6); gente.poe(-4.6, y + 0.45, F - 6.6, 0.1, { jeito: 'sentado', pes: 0.45, quem: 1 }); vaso(o, folhas, -2.2, y, F - 7.6, 0.2, 0xa9542f, 0.9, { cor: 0x4d7a3a }); }
    { // A laje do aniversário: mesa, cordão de lâmpada, bandeirinha.
      const y = -2.4, z = F - 7.4; o.tinta(0x8b9092, 'ferro'); for (const x of [0.1, 7.1]) for (const d of [5.4, 9.3]) o.tubo([[x, y, F - d], [x, y + 2.35, F - d]], 0.026, { lados: 6 }); cordao([0.1, y + 2.3, F - 9.3], [7.1, y + 2.3, F - 9.3], 0.25, 9); cordao([0.1, y + 2.3, F - 5.4], [7.1, y + 2.3, F - 9.3], 0.3, 9);
      folhas.varal([0.1, y + 2.25, F - 5.4], [0.1, y + 2.25, F - 9.3], 0.15, 12, [0xe5483a, 0xf2c230, 0x3fd6c8, 0xf3ede0]); folhas.varal([7.1, y + 2.25, F - 5.4], [7.1, y + 2.25, F - 9.3], 0.15, 12, [0xf2c230, 0x3fd6c8, 0xf3ede0, 0xe5483a]);
      o.tinta(0xf3efe4, 'pano', { gasto: 0.1 }); o.caixa(2.2, 0.05, 0.95, 4.6, y + 0.76, z - 0.5); o.caixa(2.22, 0.3, 0.97, 4.6, y + 0.62, z - 0.5, { sem: '-y+y' }); o.tinta(0xe88fb0, 'liso', { gasto: 0 }); o.em(4.5, y + 0.785, z - 0.5, () => { o.torno([[0, 0], [0.24, 0], [0.24, 0.13], [0.15, 0.13], [0.15, 0.24], [0, 0.24]], { lados: 16 }); }); o.tinta(0x3fd6c8, 'liso', { gasto: 0 }); for (let i = 0; i < 6; i++) o.em(3.75 + i * 0.3, y + 0.785, z - 0.3 - 0.3 * (i % 2), () => o.torno([[0, 0], [0.035, 0], [0.045, 0.1], [0, 0.1]], { lados: 7 }));
      for (const [x, d, op, a] of [[1.1, 6.3, { fan: 1 }, 0], [1.9, 6.6, { tam: 0.74 }, 0.1], [2.7, 6.2, { fan: 1 }, -0.1], [5.9, 6.4, {}, -0.2], [6.5, 6.8, { tam: 0.68, fan: 0 }, -0.2], [4.1, 9.0, {}, 0], [5.3, 9.0, {}, 0]]) vizinho(x, d, y, op, a); }
    { const y = -1.7; caixaDagua(o, 15.2, y, F - 9.6, 1.1, 0x8fa6b3); o.tinta(0x8b9092, 'ferro'); for (const x of [9.1, 13.8]) o.tubo([[x, y, F - 8.2], [x, y + 1.9, F - 8.2]], 0.026, { lados: 6 }); fio(o, [9.1, y + 1.85, F - 8.2], [13.8, y + 1.85, F - 8.2], 0.08, 0.008); let x = 9.4; for (const [w, h, c, f] of [[1.5, 1.2, 0x6fb6d6, [0x6fb6d6, 0xf1efe6]], [0.6, 0.7, 0xf2c230], [0.6, 0.7, 0xe5483a], [0.8, 1.0, 0xf1efe6]]) { folhas.pano(x + w / 2, y + 1.80, F - 8.2, w, h, c, { faixas: f || null }); x += w + 0.14; } for (const [q, d, op] of [[10.0, 5.6, { fan: 1 }], [10.8, 5.9, { tam: 0.7, fan: 1 }], [12.4, 5.5, {}], [13.2, 5.8, { fan: 0 }]]) vizinho(q, d, y, op, -0.15); }
    { const y = -2.7; caixaDagua(o, -18, y, F - 9.8, 1.1); antena(o, -12, y, F - 9, 0.4); for (const [q, d, op] of [[-15.6, 7.4, { fan: 0 }], [-14.6, 7.8, {}], [-13.2, 7.2, { tam: 0.72, fan: 0 }]]) vizinho(q, d, y, op, 0.4); caixaDagua(o, 25, -2.9, F - 8.6, 1.1); for (const [q, d, op] of [[19.2, 7, { fan: 1 }], [20.2, 7.4, {}]]) vizinho(q, d, -2.9, op, -0.4); antena(o, 22.6, -2.9, F - 9.4, 0.9); caixaDagua(o, -27, -1.6, F - 9, 1.1, 0x8fa6b3); } await pausa();
    // Dos lados do terraço, as da mesma altura: a de cá com a horta de balde, a de lá ainda em obra.
    for (const [s, z, w, d, y, cor] of [[1, F + 5.5, 8, 8.5, -0.5, 0xd9b98a], [1, F + 15, 9, 8, 0.9, 0x7f9fb0], [-1, F + 4.5, 8, 9, 0.5, 0xe0c25a], [-1, F + 14.5, 8, 8, -0.7, 0xb8604a]]) {
      const x = s * (LX + 2.2 + w / 2), b = s * (LX + 2.2); o.tinta(cor, 'reboco', { gasto: 0.6 }); o.caixa(w, y - RUA, d, x, (y + RUA) / 2, z, { sem: '-y+y', passo: 2.6 }); o.tinta(0x97928a, 'cimento', { gasto: 0.75 }); o.laje(x - w / 2, z - d / 2, x + w / 2, z + d / 2, y, 1, 1.6); o.tinta(0xd9d2c0, 'reboco', { gasto: 0.55 }); for (const q of [-1, 1]) { o.caixa(w, 0.42, 0.14, x, y + 0.21, z + q * (d / 2 - 0.07), { sem: '-y', passo: 2 }); o.caixa(0.14, 0.42, d, x + q * (w / 2 - 0.07), y + 0.21, z, { sem: '-y', passo: 2 }); }
      for (let q = -1; q <= 1; q++) if (y > 0) { o.tinta(0xd9d2c0, 'liso', { gasto: 0.3 }); o.muro([b - s * 0.02, z + q * 2.4 - 0.62], [b - s * 0.02, z + q * 2.4 + 0.62], y - 1.75, y - 0.5, [-s, 0]); o.tinta(q ? 0xf0b860 : 0x3d4a55, 'liso', { acesa: q ? 0.9 : 0, gasto: 0.2 }); o.muro([b - s * 0.04, z + q * 2.4 - 0.55], [b - s * 0.04, z + q * 2.4 + 0.55], y - 1.68, y - 0.57, [-s, 0]); }
      caixaDagua(o, x + s * 1.6, y, z - d * 0.22, 1.15, um([0x2f6fb0, 0x2ab3aa])); antena(o, x + s * 2.6, y, z + 1.5, R() * 3); for (let i = 0; i < 4; i++) vaso(o, folhas, b + s * 0.5, y, z - 2.4 + i * 0.7, 0.16, um([0xa9542f, 0x2f6d8f, 0xe9e2d0]), 0.6 + 0.3 * R(), { tipo: um([FOLHA.miuda, FOLHA.espada]), cor: um([0x4d7a3a, 0x5d8f45, 0x3f7a4a]) });
      if (z < F + 6) for (const [q, op] of [[-1.6, {}], [-0.7, { tam: 0.72, fan: s < 0 ? 0 : 1 }]]) gente.poe(b + s * 0.75, y, z + q, -s * Math.PI / 2, { jeito: 'pe', quem: R() < 0.5 ? 0 : 1, ...op });
    } await pausa();
    // Segunda fila, já bem mais baixa, e o chão de tudo.
    for (let x = -46; x < 46;) { const w = 6 + 4 * R(); if (R() < 0.82) casaLonge(o, R, x, RUA, F - 14.5 - 1.5 * R(), w, 3.4 + 2.2 * R(), 6.5, { telha: 0.35 }); x += w + 0.9; }
    o.tinta(0x6a625e, 'cimento', { gasto: 0.8 }); o.laje(-75, F - 58, 75, F, RUA - 0.03, 1, 8); await pausa();

    // ---------- a rua lá embaixo ----------
    { const z0 = F - 38, z1 = F - 30; o.tinta(0x4a4a50, 'asfalto', { gasto: 0.3 }); o.laje(-75, z0 + 1, 75, z1 - 1, RUA, 1, 6); o.tinta(0xa59f98, 'cimento', { gasto: 0.5 }); for (const z of [z0 + 0.5, z1 - 0.5]) o.caixa(150, 0.16, 1.1, 0, RUA + 0.08, z, { sem: '-y', passo: 8 }); o.tinta(0xe9e2d0, 'liso', { gasto: 0.4 }); for (let x = -72; x < 72; x += 4) o.laje(x, F - 34.07, x + 2, F - 33.93, RUA + 0.012);
      for (let x = -66, i = 0; x < 70; x += 13.5, i++) { const z = i % 2 ? z0 + 0.6 : z1 - 0.6, s = i % 2 ? 1 : -1; o.tinta(0x5b5f66, 'ferro'); o.em(x, RUA, z, () => { o.tubo([[0, 0, 0], [0, 6, 0], [0, 6.3, s * 0.9], [0, 6.3, s * 1.6]], 0.06, { lados: 5 }); o.tinta(0xffd49a, 'liso', { acesa: 3, gasto: 0 }); o.caixa(0.2, 0.05, 0.6, 0, 6.24, s * 1.7); }); brilhos.poe(x, RUA + 6.2, z + s * 1.7, 2.2, 0xffa646, 0.8); brilhos.poe(x, RUA + 0.4, z + s * 1.7, 5.5, 0xff9a3c, 0.20); }
      // Carro parado no meio-fio, árvore de calçada.
      for (let i = 0; i < 9; i++) { const x = -58 + i * 13.2 + 4 * R(); o.tinta(um([0xd9d6cc, 0x8d2f2c, 0x2f5fa3, 0x2b2d33, 0xc9a13a]), 'liso', { gasto: 0.2 }); o.caixa(4, 0.75, 1.7, x, RUA + 0.62, z1 - 1.9, { passo: 4 }); o.tinta(0x20252c, 'liso', { gasto: 0 }); o.caixa(2.2, 0.55, 1.5, x - 0.2, RUA + 1.25, z1 - 1.9, { passo: 4 }); folhas.copa(x + 5.4, RUA + 3.6, z0 + 0.4, 1.7, 1.4, 1.5, 26, { tipo: FOLHA.miuda, tam: 0.9, bal: 0.08 }); }
    } await pausa();
    K.carros = [[carro(K, 0xe9e4d6, 1), 1, 8.5, -40, -35.7], [carro(K, 0xb8402f, 1), 1, 7.6, 22, -35.7], [carro(K, 0x2f5fa3, -1), -1, 9.2, 10, -32.3], [carro(K, 0xe0b12f, -1), -1, 8, 58, -32.3]].map(([g, s, v, x, d]) => { g.position.set(x, RUA, F + d); return { g, s, v }; });

    // ---------- o morro, do outro lado da rua, à esquerda ----------
    for (let k = 0; k < 9; k++) { const y0 = RUA + k * 2.9 + 0.05 * k * k, z = F - 39.6 - k * 4.5; o.tinta(0x574a42, 'pedra', { gasto: 0.7 }); o.laje(-100, z - 5, 14 - k * 2.2, z + 1, y0, 1, 14); o.muro([-100, z + 1], [14 - k * 2.2, z + 1], y0 - 3.4, y0, [0, 1], 14); for (let x = -76 + 5 * R(); x < 9 - k * 2.6;) { const w = 4 + 3.6 * R(); casaLonge(o, R, x, y0, z + (R() - 0.5) * 1.2, w, R() < (k < 2 ? 0.14 : 0.4) ? 5.3 : 2.7 + 0.3 * R(), 3.6, { luz: 0.62, telha: 0.18 }); x += w + (R() < 0.3 ? 1.4 : 0.2); } await pausa(); }
    // Mato onde o barranco ficou sem casa: nas pontas e na emenda com a cidade.
    for (let k = 0; k < 9; k++) for (const [x0, x1, n] of [[-104, -74, 7], [8 - k * 2.6, 17 - k * 2.2, 3]]) for (let i = 0; i < n; i++) { const r = 1.9 + 1.5 * R(); folhas.copa(x0 + (x1 - x0) * (i + R()) / n, RUA + k * 2.9 + r * 0.5, F - 39.2 - k * 4.5 + R(), r * 1.2, r, r, 20, { tipo: FOLHA.miuda, tam: r * 0.62, bal: 0.1, cor: [0x2f5a2a, 0x3d6b2e, 0x24481f, 0x4a7a34] }); } await pausa();
    // ---------- os prédios, à direita ----------
    { cartazPredio(K); await pausa(true);
      const C = [0xcfc6d6, 0xd9b9a4, 0xa9b4c8, 0xe0d2b8, 0xb8a0b4, 0x9fb0b4]; [[17, 42, 9, 9, 16], [27.5, 44, 11, 10, 24], [40, 41, 9, 9, 19], [50.5, 45, 12, 10, 29], [64, 43, 10, 9, 21], [12, 58, 10, 9, 27], [23.5, 60, 9, 9, 34], [34.5, 57, 12, 11, 30], [48, 62, 10, 10, 41], [60, 59, 12, 10, 33], [18, 76, 11, 10, 38], [31, 78, 10, 10, 46], [43, 75, 12, 10, 37], [72, 60, 12, 12, 26]].forEach(([x, d, w, f, h], i) => predio(K, x, RUA, F - d, w, f, h, C[i % 6])); await pausa();
      for (let x = 15; x < 75;) { const w = 5 + 3 * R(); casaLonge(o, R, x, RUA, F - 39.5, w, 3 + 0.5 * R(), 2.4, { luz: 0.8, telha: 0 }); x += w + 0.4; } }
    // Bem longe: a cidade pintada, a mesma que se vê da Rua de Cima, e a lua.
    K.cartaz('cidade', 2048, 768, cidade(false), { gasto: 0, base: 'liso', rug: 1 }); await pausa(true); K.cartaz('cidade-luz', 2048, 768, cidade(true), { gasto: 0, base: 'liso', lume: 2.4 }); await pausa(true);
    for (const c of ['@cidade', '@cidade-luz']) { o.tinta(0xffffff, c, { acesa: 1 }); const d = c === '@cidade' ? 0 : 0.6; horizonte(o, 128 - d, 24, -46, { zF: F - 118 + d, frente: 120, u: [[0.8, 0], [0, 1], [1, 0.2]] }); }
    o.tinta(0xffffff, '@lua', { acesa: 1 }); quadro(o, -14, 47, 26, 26, F - 116); o.parte = 'firme';
  },

  anda(dt, K) { for (const c of K.carros) { const p = c.g.position; p.x += c.s * c.v * dt; if (p.x * c.s > 74) p.x = -74 * c.s; } },
  hora(h, K) { const n = h === 'noite'; for (const c of ['@cidade-luz', '@janelas-luz', '@lua']) K.malha(c).visible = n; K.malha('@cidade').material.uniforms.uClaro.value = n ? 0.22 : 1; K.malha('@janelas').material.uniforms.uClaro.value = n ? 0.5 : 1; K.piso.uLinha.value.set(n ? 0x3fd6c8 : 0xf4efe2); },
  placar(a, b, texto, K) { K.placa.redesenha(plaquinhas(a, b, texto)); },
};

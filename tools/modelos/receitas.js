// Receita de cada modelo: de qual arquivo vem, tamanho, regiões (com as marcas que as separam),
// materiais e níveis de detalhe. Marca: [lado, u, v], em metros, no desenho com régua da oficina.
// Peça de faces planas e grandes: só o vinco separa, por mais longe que esteja a marca.
const DURO = { fundo: 1500, quina: 250 };
// Técnico: distância (m) ao longo do antebraço até a borda do punho; negativo é manga.
const pulso = (x, y, z) => (Math.abs(x) - 0.475) * 0.538 - (y - 1.03) * 0.843 - 0.0229 + 0.41 * z;
// Em volta do pulso, a cada 30 graus: onde acaba a manga e onde acaba o punho (mm, na medida acima).
const PULSO = [[-7.5, 8], [-15, 2.2], [-19.5, -2.5], [-16.5, 0.8], [-9.5, 7.5], [-3, 15.5], [2.2, 17.2], [3.8, 18.5], [5.2, 19], [6, 18], [4.5, 16.5], [-0.8, 12]];
function pulsoRaios() {
  const out = [];
  for (const s of [1, -1]) for (let g = 0; g < 360; g += 4) {
    const i = Math.floor(g / 30), f = g / 30 - i, [a, b] = [0, 1].map((k) => (PULSO[i][k] * (1 - f) + PULSO[(i + 1) % 12][k] * f) / 1000), c = Math.cos((g * Math.PI) / 180), n = Math.sin((g * Math.PI) / 180);
    const pt = (e, r) => { const z = 0.045 + r * n, l = e + 0.0229 - 0.41 * z, t = r * c - 0.01; return [s * (0.475 + 0.843 * t + 0.538 * l), 1.03 + 0.538 * t - 0.843 * l, z]; };
    const poe = (nome, e) => out.push([nome, pt(e, 0.13), pt(e, 0)]);
    for (const e of [0.003, 0.006, 0.01, 0.015]) poe('paleto', a - e);
    for (const f2 of [0.22, 0.4, 0.6, 0.78]) poe('punho', a + (b - a) * f2);
    for (const e of [0.003, 0.006, 0.01]) poe('pele', b + e);
  }
  return out;
}
const vai = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
// Torcedora: a mecha que cobre a orelha direita tem a forma do rosto embaixo e saía como pele.
const mecha = (x, y, z) => (x < -0.055 && y < 1.58 && z > -0.08 && z < 0.052 && y > (z < -0.045 ? 1.452 : 1.4585 + 0.4 * (z + 0.042))) || (x < -0.08 && y > 1.4 && y < 1.43 && z < 0);
// Linha do solado: reta, subindo um pouco no bico.
const sola1 = (x, y, z) => y - 0.027 - 0.016 * vai(0.1, 0.18, z), sola2 = (x, y, z) => y - 0.03 - 0.012 * vai(0.07, 0.15, z), sola3 = (x, y, z) => y - 0.024 - 0.01 * vai(0.1, 0.18, z);

export const RECEITAS = {
  'torcedor-01': {
    ossos: { quadril: [0, 0.95], coluna: [0, 1.08], peito: [0, 1.24], pescoco: [0, 1.49], cabeca: [0, 1.57], topo: [0, 1.78], clav: [0.03, 1.44], braco: [0.195, 1.40], anteb: [0.283, 1.12], mao: [0.32, 0.91], dedos: [0.305, 0.74], coxa: [0.095, 0.90], perna: [0.135, 0.50], pe: [0.165, 0.10] },
    origem: '20261224104120_0fc2338b', alto: 1.78, espelho: true,
    niveis: [null, 6000, 1100], peso: (x, y) => (y > 1.42 ? 6 : 1),
    regioes: [
      { nome: 'pele', tipo: 'pele', cor: 0xd9a07a, pintado: 1,
        marcas: [['f', 0, 1.55], ['f', 0, 1.62], ['f', 0.03, 1.66], ['f', 0, 1.49], ['d', -0.045, 1.63], ['d', -0.05, 1.69], ['d', 0.055, 1.63], ['d', 0.06, 1.55], ['t', 0, 1.54], ['f', 0.28, 1.15], ['f', 0.31, 1.0], ['f', 0.3, 0.85], ['d', 0, 0.8], ['t', 0.28, 1.15], ['t', 0.31, 0.95]] },
      { nome: 'cabelo', tipo: 'cabelo', cor: 0x3a2a1e, cor2: 0x6b4a30,
        marcas: [['f', 0, 1.755], ['t', 0, 1.72], ['t', 0, 1.62], ['t', 0.06, 1.6], ['d', 0.02, 1.73], ['d', 0.02, 1.68], ['d', 0.09, 1.7], ['d', 0.09, 1.6], ['c', 0, 0]] },
      { nome: 'camisa', tipo: 'malha', cor: 0xf0f0ee,
        marcas: [['f', 0, 1.2], ['f', 0, 1.0], ['f', 0, 1.4], ['f', 0.12, 1.4], ['f', 0.24, 1.3], ['f', 0.15, 0.95], ['t', 0, 1.2], ['t', 0, 0.98], ['t', 0, 1.4], ['t', 0, 1.485], ['t', 0.08, 1.485], ['t', 0.24, 1.3], ['d', -0.02, 1.32], ['d', 0.03, 1.46], ['d', 0.09, 1.47]] },
      { nome: 'calca', tipo: 'jeans', cor: 0x2b3850, cor2: 0x8296b4,
        marcas: [['f', 0.1, 0.8], ['f', 0.13, 0.5], ['f', 0.16, 0.25], ['f', 0, 0.86], ['f', 0.12, 0.88], ['t', 0.1, 0.8], ['t', 0.13, 0.5], ['t', 0.16, 0.25], ['t', 0.16, 0.13], ['t', 0, 0.87], ['d', 0.09, 0.13], ['d', 0.13, 0.12], ['d', 0.05, 0.14]] },
      { nome: 'sapato', tipo: 'couro', cor: 0x84888c, gasto: 0.3,
        marcas: [['f', 0.19, 0.06], ['t', 0.17, 0.06], ['d', 0.02, 0.07], ['d', 0.12, 0.05], ['d', -0.08, 0.06], ['f', 0.17, 0.13]] },
      { nome: 'sola', tipo: 'borracha', cor: 0xe6e4de, sujo: 0.7,
        marcas: [['b', 0.17, 0.05], ['b', 0.17, -0.08]] },
    ],
    cortes: [sola1], ajustes: [['sapato', 'sola', (x, y, z) => sola1(x, y, z) < 0], ['sola', 'sapato', (x, y, z) => sola1(x, y, z) >= 0]],
    pintura: { tipo: 'rosto', centro: [0, 1.64], tam: [0.2, 0.2], z: 0.03, cabeca: [0, 1.655, 0.0], iris: 0x4a3524, olho: { x: 0.0365, y: 1.6575, w: 0.029, h: 0.0098, tomba: 0.05 }, sobr: { x0: 0.013, x1: 0.057, y: 1.6715, alt: 0.0065, arco: 0.0018, fios: 150, cor: 0x2b1d14 }, boca: { y: 1.5785, w: 0.029, h: 0.0042, cor: 0x9a4a3c, alfa: 0.42 }, barba: 0.16 },
  },
  'torcedor-02': {
    ossos: { quadril: [0, 0.90], coluna: [0, 1.02], peito: [0, 1.16], pescoco: [0, 1.38], cabeca: [0, 1.45], topo: [0, 1.66], clav: [0.03, 1.345], braco: [0.15, 1.335], anteb: [0.385, 1.275], mao: [0.585, 1.262], dedos: [0.71, 1.235], coxa: [0.095, 0.85], perna: [0.18, 0.49], pe: [0.235, 0.12] },
    origem: '20261224104423_9d605f25', alto: 1.66, espelho: true,
    niveis: [null, 6000, 1100], peso: (x, y) => (y > 1.36 ? 6 : 1),
    regioes: [
      { nome: 'pele', tipo: 'pele', cor: 0x8f5d3f, pintado: 1,
        marcas: [['f', 0.02, 1.45], ['f', 0.02, 1.52], ['f', 0.03, 1.57], ['f', 0.02, 1.4], ['f', 0.04, 1.37], ['d', -0.05, 1.47], ['d', 0.02, 1.42], ['d', 0.02, 1.5], ['f', 0.35, 1.29], ['f', 0.55, 1.26], ['c', 0.62, 0.05], ['c', 0.4, 0.05], ['d', 0.06, 0.155], ['f', 0.23, 0.155], ['t', 0.23, 0.155]] },
      { nome: 'cabelo', tipo: 'cabelo', cor: 0x1d1512, cor2: 0x4a3226,
        marcas: [['f', -0.06, 1.6, 9, 'so'], ['f', 0.05, 1.63, 9, 'so'], ['f', -0.09, 1.52, 9, 'so'], ['f', 0.078, 1.56, 9, 'so'], ['t', 0, 1.6], ['t', -0.03, 1.5, 9, 'so'], ['t', 0.05, 1.45, 9, 'so'], ['t', 0.085, 1.4, 9, 'so'], ['d', 0.08, 1.58], ['d', 0.0, 1.6], ['f', -0.085, 1.42, 9, 'so'], ['f', -0.085, 1.35, 9, 'so'], ['f', -0.1, 1.25, 9, 'so'], ['f', -0.115, 1.15, 9, 'so'], ['f', -0.06, 1.36, 9, 'so'], ['f', -0.075, 1.35, 9, 'so'], ['f', -0.09, 1.335, 9, 'so'], ['f', -0.092, 1.435, 9, 'so'], ['f', -0.1, 1.3, 9, 'so'], ['f', -0.11, 1.2, 9, 'so'], ['t', 0.095, 1.5, 9, 'so']] },
      { nome: 'camisa', tipo: 'malha', cor: 0xf0f0ee,
        marcas: [['f', -0.04, 1.31, 9, 'so'], ['f', -0.05, 1.28, 9, 'so'], ['f', -0.03, 1.345, 9, 'so'], ['f', 0, 1.32], ['f', -0.05, 1.22, 9, 'so'], ['f', 0.08, 1.25], ['f', 0, 1.0], ['f', 0.1, 1.0], ['f', 0.06, 1.34], ['t', 0, 1.2], ['t', 0, 1.0], ['t', 0.1, 1.3], ['t', 0, 1.36], ['f', 0.22, 1.3], ['t', 0.22, 1.3], ['c', 0.2, 0.0], ['d', 0.02, 1.0], ['d', -0.03, 0.97], ['d', 0.06, 0.98]] },
      { nome: 'calca', tipo: 'malha', cor: 0x1b1c20,
        marcas: [['d', 0, 0.89], ['d', 0.05, 0.89], ['d', -0.04, 0.88], ['d', 0.06, 0.28], ['d', 0.06, 0.21], ['d', 0.06, 0.187], ['d', 0.03, 0.19], ['d', 0.09, 0.19], ['f', 0.1, 0.8], ['f', 0.15, 0.5], ['f', 0.2, 0.25], ['t', 0.1, 0.8], ['t', 0.15, 0.5], ['t', 0.2, 0.25], ['f', 0, 0.87], ['t', 0, 0.88]] },
      { nome: 'sapato', tipo: 'couro', cor: 0xf0f0ee, gasto: 0.2,
        marcas: [['d', -0.05, 0.05], ['d', 0.08, 0.07], ['f', 0.25, 0.08], ['f', 0.24, 0.12], ['d', 0.015, 0.12], ['t', 0.22, 0.06], ['d', 0.105, 0.105]] },
      { nome: 'sola', tipo: 'borracha', cor: 0xf2f1ec, sujo: 0.7,
        marcas: [['b', 0.25, 0.0], ['b', 0.25, 0.08]] },
    ],
    cortes: [sola2], ajustes: [['pele', 'cabelo', mecha], ['sapato', 'sola', (x, y, z) => sola2(x, y, z) < 0], ['sola', 'sapato', (x, y, z) => sola2(x, y, z) >= 0]],
    pintura: { tipo: 'rosto', centro: [0, 1.51], tam: [0.2, 0.2], z: 0.02, cabeca: [0, 1.53, 0.0], iris: 0x3a2416, olho: { x: 0.0355, y: 1.5315, w: 0.031, h: 0.0125, tomba: 0.12, risco: 0.0022, gato: 1.12 }, sobr: { x0: 0.014, x1: 0.054, y: 1.547, alt: 0.0042, arco: 0.0045, fios: 130, cor: 0x140d0a }, boca: { y: 1.4785, w: 0.0225, h: 0.0066, cor: 0x7d2f2c, alfa: 0.62 } },
  },
  'tecnico-01': {
    ossos: { quadril: [0, 0.97], coluna: [0, 1.10], peito: [0, 1.27], pescoco: [0, 1.53], cabeca: [0, 1.60], topo: [0, 1.80], clav: [0.03, 1.47], braco: [0.195, 1.435], anteb: [0.36, 1.21], mao: [0.475, 1.03], dedos: [0.55, 0.88], coxa: [0.10, 0.92], perna: [0.15, 0.50], pe: [0.19, 0.10] },
    origem: '20261224104555_16b24cd4', alto: 1.80, espelho: true,
    niveis: [null, 6000, 1400], peso: (x, y) => (y > 1.42 ? 6 : 1),
    regioes: [
      { nome: 'pele', tipo: 'pele', cor: 0xdda583, pintado: 1,
        marcas: [['f', 0, 1.66], ['f', 0.04, 1.7], ['f', 0, 1.72], ['f', 0, 1.52], ['f', 0, 1.46], ['d', 0.02, 1.66], ['d', -0.05, 1.65], ['f', 0.52, 0.93], ['f', 0.46, 0.95], ['t', 0.52, 0.95], ['f', 0.49, 0.99], ['d', 0.03, 1.59], ['d', 0.02, 1.56], ['t', 0.055, 1.605], ['f', 0.47, 0.975], ['f', 0.51, 0.99], ['t', 0.51, 1.0]] },
      { nome: 'cabelo', tipo: 'cabelo', cor: 0x84868a, cor2: 0xd2d4d6,
        marcas: [['f', 0, 1.785], ['d', 0.05, 1.74], ['t', 0, 1.72], ['t', 0, 1.65], ['d', 0.0, 1.73], ['d', 0.07, 1.65]] },
      { nome: 'barba', tipo: 'cabelo', cor: 0x7c7e82, cor2: 0xcfd1d3,
        marcas: [['f', 0, 1.56], ['f', 0, 1.607], ['f', 0.03, 1.565], ['d', -0.05, 1.575], ['d', -0.02, 1.6]] },
      { nome: 'camisa', tipo: 'malha', cor: 0xf4f5f6,
        marcas: [['f', 0.0, 1.3], ['f', 0.0, 1.2], ['f', 0.0, 1.13], ['f', 0.085, 1.49], ['f', 0.07, 1.53], ['f', 0.04, 1.4]] },
      { nome: 'paleto', tipo: 'la', cor: 0x222b3a,
        marcas: [['f', 0.15, 1.3], ['f', 0.13, 1.42], ['f', 0.15, 1.0], ['f', 0.2, 1.45], ['f', 0.07, 0.95], ['t', 0, 1.2], ['t', 0, 1.4], ['t', 0.15, 1.4], ['f', 0.35, 1.2], ['t', 0.35, 1.2], ['t', 0, 1.575], ['t', 0, 0.95], ['f', 0.42, 1.08], ['t', 0.43, 1.08], ['d', 0.1, 1.58], ['t', 0.45, 1.09], ['t', 0.4, 1.14], ['d', 0.02, 1.12]] },
      { nome: 'calca', tipo: 'la', cor: 0x222b3a,
        marcas: [['f', 0.1, 0.8], ['f', 0.15, 0.5], ['f', 0.17, 0.2], ['f', 0.0, 0.95], ['t', 0.1, 0.8], ['t', 0.15, 0.5], ['t', 0.17, 0.2], ['d', 0.04, 0.118], ['d', 0.02, 0.127], ['d', -0.05, 0.85]] },
      { nome: 'cinto', tipo: 'couro', cor: 0x1c130d, rug: 0.35,
        marcas: [['f', 0.0, 1.065], ['f', -0.03, 1.065]] },
      { nome: 'punho', tipo: 'malha', cor: 0xf4f5f6,
        marcas: [['f', 0.47, 1.045], ['f', 0.455, 1.01], ['t', 0.48, 1.05]] },
      { nome: 'sapato', tipo: 'couro', cor: 0x17110d, rug: 0.28,
        marcas: [['f', 0.2, 0.08], ['d', 0, 0.06], ['d', 0.08, 0.06], ['d', -0.12, 0.05], ['t', 0.18, 0.06]] },
      { nome: 'sola', tipo: 'borracha', cor: 0x16130f,
        marcas: [['b', 0.2, 0.05], ['b', 0.17, -0.06]] },
    ],
    refaz: [{ onde: (x, y, z) => { const e = pulso(x, y, z); return Math.abs(x) > 0.35 && y > 0.86 && y < 1.2 && e > -0.14 && e < 0.12; }, corte: DURO,
      sementes: [['paleto', (x, y, z) => pulso(x, y, z) < -0.032], ['pele', (x, y, z) => pulso(x, y, z) > 0.024]], raios: pulsoRaios }],
    cortes: [sola3], ajustes: [['sapato', 'sola', (x, y, z) => sola3(x, y, z) < 0], ['sola', 'sapato', (x, y, z) => sola3(x, y, z) >= 0]],
    pintura: { tipo: 'rosto', centro: [0, 1.66], tam: [0.2, 0.2], z: 0.03, cabeca: [0, 1.67, 0.0], iris: 0x55707e, olho: { x: 0.0375, y: 1.6745, w: 0.028, h: 0.0088, tomba: 0.02 }, sobr: { x0: 0.012, x1: 0.06, y: 1.687, alt: 0.0075, arco: 0.001, fios: 170, cor: 0x5e6064 }, boca: { y: 1.6, w: 0.024, h: 0.003, cor: 0x8a4a40, alfa: 0.3 } },
  },
  'taca-liga': {
    pintura: { tipo: 'placa', centro: [0, 0.068], tam: [0.128, 0.052], z: 0, linhas: ['TAÇA PINDORAMA', 'CAMPEÃO'] },
    origem: '20261224104343_8934ef74', alto: 0.62, espelho: true, trabalho: 200000, fino: 0.0006, grosso: 0.003,
    niveis: [60000, 6000],
    regioes: [
      { nome: 'bola', tipo: 'metal', cor: 0xf2b742, rug: 0.16, sujo: 0.8,
        marcas: [['f', 0, 0.42], ['f', 0.05, 0.45], ['f', 0.03, 0.36], ['t', 0, 0.42], ['t', 0.05, 0.45], ['t', 0.03, 0.36], ['d', 0.06, 0.42], ['d', -0.06, 0.42], ['f', 0, 0.48], ['t', 0, 0.48]] },
      { nome: 'asas', tipo: 'metal', cor: 0xe8ebef, rug: 0.2, sujo: 0.8,
        marcas: [['f', 0.14, 0.45], ['f', 0.19, 0.57], ['f', 0.1, 0.36], ['t', 0.14, 0.45], ['t', 0.19, 0.57], ['t', 0.1, 0.36], ['d', 0, 0.45], ['d', 0, 0.55], ['d', 0, 0.36], ['f', 0.16, 0.5], ['t', 0.16, 0.5]] },
      { nome: 'haste', tipo: 'metal', cor: 0xe8ebef, rug: 0.12,
        marcas: [['f', 0, 0.3], ['f', 0, 0.24], ['f', 0, 0.19], ['t', 0, 0.3], ['t', 0, 0.24], ['t', 0, 0.19], ['d', 0, 0.24], ['d', 0, 0.19]] },
      { nome: 'aneis', tipo: 'metal', cor: 0xf2b742, rug: 0.18, sujo: 0.6,
        marcas: [['f', 0, 0.155], ['f', 0, 0.14], ['f', 0, 0.128], ['t', 0, 0.155], ['t', 0, 0.14], ['t', 0, 0.128], ['d', 0, 0.155], ['d', 0, 0.14], ['d', 0, 0.128]] },
      { nome: 'base', tipo: 'pedra', cor: 0x111317, cor2: 0x767b84,
        marcas: [['f', 0.1, 0.08], ['f', 0, 0.105], ['f', 0, 0.015], ['f', 0.05, 0.106], ['f', 0.075, 0.106], ['f', 0.085, 0.09], ['f', 0.085, 0.065], ['f', 0.085, 0.045], ['f', 0.03, 0.032], ['f', 0.06, 0.032], ['f', 0, 0.032], ['t', 0, 0.06], ['t', 0.09, 0.08], ['t', 0, 0.015], ['d', 0, 0.06], ['d', 0.09, 0.06], ['d', 0, 0.015]] },
      { nome: 'placa', tipo: 'metal', cor: 0xf0c469, rug: 0.32, pintado: 1,
        marcas: [['f', 0, 0.065], ['f', 0.04, 0.05], ['f', 0.04, 0.08], ['f', 0, 0.09], ['f', 0.05, 0.09], ['f', 0, 0.047], ['f', 0.062, 0.065], ['f', 0.062, 0.085], ['f', 0.062, 0.05]] },
    ],
  },
  'camera-tv-01': {
    origem: '20261224104844_a3576ac5', alto: 1.75, corte: DURO,
    niveis: [null, 9000, 2000],
    regioes: [
      { nome: 'corpo', tipo: 'pintado', cor: 0x2b2f35, gasto: 0.12,
        marcas: [['d', -0.1, 1.4], ['d', -0.23, 1.35], ['d', 0.05, 1.3], ['e', 0.1, 1.4], ['e', 0.23, 1.35], ['c', 0, 0.05], ['d', -0.13, 1.6], ['t', 0.1, 1.45]] },
      { nome: 'bateria', tipo: 'pintado', cor: 0x1c1e22, gasto: 0.12,
        marcas: [['d', 0.12, 1.4], ['t', 0, 1.4], ['e', -0.12, 1.4]] },
      { nome: 'lente', tipo: 'pintado', cor: 0x17191c, rug: 0.35, gasto: 0.12,
        marcas: [['d', -0.35, 1.38], ['d', -0.45, 1.38], ['e', 0.35, 1.38], ['e', 0.45, 1.38], ['c', 0, 0.4]] },
      { nome: 'parasol', tipo: 'borracha', cor: 0x131416,
        marcas: [['d', -0.57, 1.45], ['d', -0.57, 1.33], ['e', 0.57, 1.4], ['f', -0.12, 1.4], ['f', 0.18, 1.4], ['f', 0, 1.48], ['f', 0, 1.26], ['f', 0.12, 1.45]] },
      { nome: 'vidro', tipo: 'vidro', cor: 0x0a1030,
        marcas: [['f', 0.01, 1.37], ['f', 0.04, 1.4], ['f', -0.02, 1.34]] },
      { nome: 'visor', tipo: 'pintado', cor: 0x1e2125, gasto: 0.12,
        marcas: [['f', -0.11, 1.66], ['f', 0.15, 1.66], ['f', 0.02, 1.735], ['t', 0, 1.66], ['d', -0.34, 1.66], ['d', -0.3, 1.58]] },
      { nome: 'tela', tipo: 'vidro', cor: 0x0c1826,
        marcas: [['f', 0.02, 1.66], ['f', -0.05, 1.64], ['f', 0.09, 1.69]] },
      { nome: 'cabeca', tipo: 'pintado', cor: 0x32363c, gasto: 0.12,
        marcas: [['d', -0.2, 1.1], ['e', 0.2, 1.1], ['d', -0.3, 1.215], ['d', 0.05, 1.215], ['f', 0, 1.1], ['t', 0, 1.05], ['d', -0.2, 1.18], ['d', -0.05, 1.15]] },
      { nome: 'barra', tipo: 'pintado', cor: 0x9da1a6, rug: 0.35, gasto: 0.12,
        marcas: [['d', 0.15, 1.06], ['d', 0.25, 1.0]] },
      { nome: 'manopla', tipo: 'espuma', cor: 0x141518,
        marcas: [['d', 0.45, 0.88], ['d', 0.6, 0.79], ['e', -0.5, 0.85]] },
      { nome: 'tripe', tipo: 'pintado', cor: 0x30343a, gasto: 0.12, sujo: 0.5,
        marcas: [['f', 0.2, 0.6], ['f', 0.27, 0.3], ['f', 0, 0.9], ['t', -0.2, 0.6], ['d', 0, 0.6], ['d', -0.35, 0.6], ['e', 0.35, 0.6], ['e', 0, 0.6], ['d', 0.07, 0.2], ['d', -0.42, 0.2]] },
    ],
  },
  'banco-01': {
    origem: '20261224104856_73786dc1', alto: 2.15, espelho: true, fino: 0.004, grosso: 0.02, corte: DURO,
    niveis: [null, 9000],
    regioes: [
      { nome: 'cobertura', tipo: 'liso', cor: 0xd8e2ea, rug: 0.22, sujo: 0.5,
        marcas: [['f', 0, 1.6], ['f', 0, 1.2], ['f', 1.2, 1.6], ['f', 1.2, 1.2], ['t', 0, 1.5], ['t', 1.2, 1.5], ['t', 0, 0.8], ['t', 1.2, 0.8], ['c', 0, -0.2], ['c', 1.2, -0.2], ['f', 0, 1.85], ['f', 1.2, 1.85]] },
      { nome: 'estrutura', tipo: 'pintado', cor: 0x243447, gasto: 0.1, sujo: 0.4,
        marcas: [['d', 0.57, 0.8], ['d', 0.53, 1.4], ['f', 1.76, 1.2], ['f', 0, 2.1], ['f', 1.2, 2.1], ['f', 0.55, 1.5], ['f', 0.55, 0.7], ['t', 0.55, 1.2], ['f', 0.55, 0.2]] },
      { nome: 'lateral', tipo: 'liso', cor: 0xb9ccda, rug: 0.18,
        marcas: [['d', 0, 0.5], ['d', 0.2, 1.2], ['d', 0, 1.4], ['d', -0.15, 0.6], ['e', 0, 0.6, 1.6], ['e', 0, 1.3, 1.6], ['e', -0.2, 1.3, 1.6], ['e', 0.15, 0.9, 1.6], ['e', 0.2, 0.3, 1.6]] },
      { nome: 'assento', tipo: 'couro', cor: 0x1e4a86, rug: 0.45,
        marcas: [['f', 0.25, 0.7], ['f', 0.25, 0.45], ['f', 0.8, 0.7], ['f', 0.8, 0.45], ['f', 1.41, 0.7], ['f', 1.41, 0.45]] },
      { nome: 'mureta', tipo: 'pintado', cor: 0xe4e8ec, sujo: 0.6,
        marcas: [['f', 0, 0.2], ['f', 1.2, 0.2], ['f', 0, 0.98], ['f', 1.2, 0.98], ['f', 0.02, 0.6], ['f', 1.1, 0.6]] },
      { nome: 'piso', tipo: 'concreto', cor: 0x8f9294, cor2: 0x74777a,
        marcas: [['c', 0, -0.4, 0.3], ['c', 1.2, -0.4, 0.3], ['c', 0.6, -0.45, 0.3], ['c', 0, -0.2, 0.3], ['c', 1.2, -0.2, 0.3]] },
    ],
  },
  'armario-01': {
    origem: '20261224104942_8aad6711', alto: 2.0, fino: 0.002, grosso: 0.012, corte: DURO,
    // O couro que subiu pela parede volta a ser madeira; o batente da porta também.
    ajustes: [['estofado', 'corpo', (x, y) => y > 0.45 && x < -0.7], ['estofado', 'fundo', (x, y) => y > 0.45 && x >= -0.7], ['porta', 'corpo', (x) => x < 0.2272], ['cabide', 'fundo', (x, y, z) => z < -0.2], ['barra', 'fundo', (x, y, z) => z < -0.25]],
    niveis: [null, 9000],
    regioes: [
      { nome: 'corpo', tipo: 'madeira', cor: 0x8a5f3b, cor2: 0x5a3a22,
        marcas: [['d', 0, 1], ['e', 0, 1], ['t', 0, 1], ['c', 0, 0], ['f', -0.4, 1.95], ['f', -0.3, 0.1], ['f', 0.17, 1.0], ['f', -0.76, 1.0], ['f', 0.45, 0.05]] },
      { nome: 'fundo', tipo: 'madeira', cor: 0x9a6d46, cor2: 0x6b4729,
        marcas: [['f', -0.4, 1.0], ['f', -0.2, 0.7], ['f', -0.6, 1.4], ['f', -0.4, 1.85], ['f', -0.1, 1.5], ['f', -0.3, 1.27], ['f', -0.3, 1.36], ['f', -0.45, 1.27], ['f', -0.15, 1.27], ['f', -0.42, 1.42], ['f', -0.18, 1.42], ['f', -0.35, 1.5], ['f', -0.25, 1.5], ['f', -0.7, 1.9], ['f', 0.05, 1.9], ['f', -0.1, 1.9], ['f', -0.7, 0.6]] },
      { nome: 'prateleira', tipo: 'madeira', cor: 0x8a5f3b, cor2: 0x5a3a22,
        marcas: [['f', -0.3, 1.71], ['f', -0.6, 1.71]] },
      { nome: 'porta', tipo: 'pintado', cor: 0x23456f, gasto: 0.2,
        marcas: [['f', 0.45, 1.2], ['f', 0.45, 0.8], ['f', 0.6, 1.9], ['f', 0.25, 0.5], ['f', 0.6, 0.1], ['f', 0.45, 1.75], ['f', 0.45, 0.3]] },
      { nome: 'etiqueta', tipo: 'metal', cor: 0xd8dbe0, rug: 0.35,
        marcas: [['f', 0.47, 1.64]] },
      { nome: 'puxador', tipo: 'metal', cor: 0xd0d4d9, rug: 0.25,
        marcas: [['f', 0.33, 1.05], ['f', 0.33, 0.96]] },
      { nome: 'estofado', tipo: 'couro', cor: 0x1c1e22,
        // (Cada gomo do banco, visto de cima.)
        marcas: [['f', -0.6, 0.36], ['f', -0.4, 0.36], ['f', -0.2, 0.36], ...[-0.733, -0.718, -0.69, -0.6, -0.5, -0.42, -0.33, -0.25, -0.15, -0.06, 0.03, 0.11].flatMap((x) => [-0.25, -0.2, -0.13, -0.06, 0.03, 0.12, 0.25].map((z) => ['c', x, -z, 0.9]))] },
      { nome: 'barra', tipo: 'metal', cor: 0xd0d4d9, rug: 0.2,
        marcas: [['f', -0.6, 1.6], ['f', 0, 1.6]] },
      { nome: 'cabide', tipo: 'madeira', cor: 0xc08a55, cor2: 0x8d5e35,
        marcas: [['f', -0.3, 1.305], ['f', -0.45, 1.315], ['f', -0.15, 1.315], ['f', -0.3, 1.415], ['f', -0.38, 1.375], ['f', -0.22, 1.375]] },
    ],
  },
  'quadro-01': {
    pintura: { tipo: 'campo', centro: [0, 1.41], tam: [0.5, 0.8], z: 0, c: { x: 0.205, y0: 1.075, y1: 1.745, r: 0.065, areas: [[0.13, 0.115], [0.065, 0.055]] } },
    origem: '20261224104943_192f6e68', alto: 1.9, fino: 0.0009, grosso: 0.004, corte: DURO,
    niveis: [null, 9000],
    regioes: [
      { nome: 'lousa', tipo: 'liso', cor: 0x1f7a43, cor2: 0xf3f7f2, rug: 0.3, pintado: 1,
        marcas: [['f', 0.29, 1.5], ['f', -0.29, 1.4], ['f', 0, 1.45], ['f', 0.1, 1.6], ['f', -0.1, 1.2], ['f', 0, 1.1], ['f', 0, 1.7], ['f', 0.26, 1.3]] },
      { nome: 'verso', tipo: 'liso', cor: 0xe4e7ea,
        marcas: [['t', 0, 1.4], ['t', 0.2, 1.7], ['t', -0.2, 1.1]] },
      { nome: 'moldura', tipo: 'pintado', cor: 0xc4c9cf, rug: 0.3, gasto: 0.1,
        marcas: [['f', 0.36, 1.2], ['f', -0.36, 1.2], ['f', 0, 1.865], ['f', 0, 0.945], ['f', 0.36, 1.6], ['f', -0.36, 1.6], ['f', 0.35, 1.87], ['f', -0.35, 1.87], ['f', 0.35, 0.945], ['f', -0.35, 0.945], ['t', 0, 1.875], ['t', 0, 0.94], ['d', 0.0, 1.6]] },
      { nome: 'ima', tipo: 'liso', cor: 0xd3302a, rug: 0.25,
        marcas: [['f', 0.27, 1.17], ['f', 0.275, 1.08], ['f', -0.28, 1.82]] },
      { nome: 'ima2', tipo: 'liso', cor: 0x2457c0, rug: 0.25,
        marcas: [['f', 0.175, 1.02], ['f', 0.26, 1.015], ['f', 0.28, 1.82]] },
      { nome: 'bandeja', tipo: 'pintado', cor: 0xb2b8bf, gasto: 0.1,
        marcas: [['f', 0, 0.885], ['c', 0, -0.1], ['f', 0.2, 0.885]] },
      { nome: 'estrutura', tipo: 'pintado', cor: 0x2c3138, gasto: 0.15,
        marcas: [['f', 0, 0.83], ['f', -0.39, 0.6], ['f', 0.39, 0.6], ['f', 0, 0.23], ['d', 0, 0.15], ['e', 0, 0.15], ['d', 0.02, 0.6], ['f', 0.42, 1.36], ['f', -0.42, 1.36], ['t', 0, 0.23], ['t', 0, 0.83]] },
      { nome: 'roda', tipo: 'borracha', cor: 0x17181b,
        marcas: [['d', 0.23, 0.04], ['d', -0.24, 0.04], ['e', 0.24, 0.04], ['e', -0.23, 0.04]] },
    ],
  },
  'entrevista-01': {
    origem: '20261224105034_9748ecf5', largo: 2.2, fino: 0.002, grosso: 0.012, corte: DURO,
    niveis: [null, 9000],
    regioes: [
      { nome: 'toalha', tipo: 'la', cor: 0x17315e,
        marcas: [['f', 0, 0.4], ['f', 0.7, 0.4], ['f', -0.7, 0.4], ['f', 0, 0.7], ['d', -0.3, 0.4], ['e', 0.3, 0.4], ['t', 0.7, 0.4], ['t', -0.7, 0.4], ['f', 1.0, 0.3], ['f', -1.0, 0.3], ['t', 0.4, 0.4], ['t', -0.4, 0.5]] },
      { nome: 'tampo', tipo: 'liso', cor: 0x1b2230, rug: 0.28,
        marcas: [['f', 0, 0.78], ['c', 0.5, -0.3], ['c', -0.4, -0.3], ['c', 0, -0.4], ['d', -0.3, 0.78], ['e', 0.3, 0.78], ['t', 0.6, 0.78]] },
      { nome: 'mic', tipo: 'espuma', cor: 0x26282d, esc: 0.6,
        marcas: [['f', -0.255, 1.13], ['f', 0.19, 1.13], ['d', -0.1, 1.15], ['t', 0.255, 1.13], ['t', -0.19, 1.13]] },
      { nome: 'pedestal', tipo: 'pintado', cor: 0x191b1f, gasto: 0.3,
        marcas: [['f', -0.255, 0.95], ['f', 0.2, 0.95], ['d', -0.25, 1.07], ['d', -0.38, 0.9], ['f', -0.255, 0.82], ['f', 0.19, 0.82]] },
      { nome: 'garrafa', tipo: 'liso', cor: 0xb7dbea, rug: 0.08,
        marcas: [['f', -0.76, 0.95], ['f', -0.76, 1.0], ['f', -0.76, 0.85], ['t', 0.76, 0.95]] },
      { nome: 'tampa', tipo: 'liso', cor: 0x2b78cf, rug: 0.35,
        marcas: [['f', -0.76, 1.075]] },
      { nome: 'estofado', tipo: 'malha', cor: 0x24272d, esc: 0.5,
        marcas: [['t', 0, 0.9], ['t', 0, 0.7], ['f', 0, 1.0], ['f', 0, 0.9], ['d', 0.2, 0.57]] },
      { nome: 'cadeira', tipo: 'pintado', cor: 0x2c2f35, rug: 0.35,
        marcas: [['t', 0, 0.4], ['t', 0, 0.25], ['t', 0.2, 0.16], ['t', -0.2, 0.16], ['d', 0.3, 0.72], ['t', 0.28, 0.6], ['t', -0.28, 0.6], ['d', 0.53, 1.05], ['t', 0, 1.08], ['d', 0.3, 0.52], ['d', 0.2, 0.62]] },
    ],
  },
  'luva-01': {
    origem: '20261224105105_0216eab6', alto: 0.29, fino: 0.0006, grosso: 0.003,
    niveis: [16000, 3400, 900],
    // O punho subiu pela lateral da mão, e a ponta dos dedos saiu na cor do dorso do lado da palma.
    ajustes: [['punho', 'dorso', (x, y, z) => y > 0.0635 && z < -0.004], ['punho', 'palma', (x, y) => y > 0.0635], ['dorso', 'palma', (x, y, z, nx, ny, nz) => nz > 0.5 && y > 0.075]],
    regioes: [
      { nome: 'palma', tipo: 'espuma', cor: 0xeeeee8, sujo: 0.5,
        marcas: [['f', 0.02, 0.12], ['f', 0.02, 0.17], ['f', -0.03, 0.08], ['f', -0.03, 0.12], ['f', -0.075, 0.15], ['f', -0.042, 0.23], ['f', -0.005, 0.25], ['f', 0.03, 0.24], ['f', 0.063, 0.21], ['f', 0.06, 0.12]] },
      { nome: 'dorso', tipo: 'malha', cor: 0xf0cd22,
        marcas: [['t', 0, 0.12], ['t', -0.03, 0.2], ['t', 0.0, 0.22], ['t', 0.045, 0.22], ['t', -0.065, 0.2], ['t', 0.075, 0.14], ['t', 0, 0.08], ['t', -0.005, 0.26], ['t', 0.05, 0.12], ['t', 0.07, 0.165], ['t', 0.08, 0.172], ['t', 0.08, 0.155], ['t', -0.07, 0.23], ['t', -0.03, 0.265], ['t', 0.04, 0.24]] },
      { nome: 'punho', tipo: 'borracha', cor: 0x191b1f, rug: 0.7,
        marcas: [['f', 0, 0.03], ['t', 0, 0.03], ['d', 0, 0.03], ['e', 0, 0.03]] },
    ],
  },
};

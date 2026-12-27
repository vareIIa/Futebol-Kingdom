// Molde da roupa de rua: o corte de cada tipo de peça (src/data/roupas.js, TIPOS) em
// medidas, e onde cada parte fica na textura. Só números: quem monta a malha são os
// arquivos do corpo (camisa.js, calcao.js, perna.js) e os vizinhos daqui; quem pinta é
// pintura.js. O uniforme e o agasalho não passam por nada disto.
import { prof, smooth } from '../geo.js';

// Folha da roupa de rua, em pontos de 512 como a do uniforme (atlas.js). A cabeça continua
// com o lugar dela por cima: na vitrine o rosto é todo do sombreador, então o espaço é nosso.
export const RUA = {
  torso: [0, 0, 352, 256],
  shortsL: [0, 256, 112, 256], shortsR: [112, 256, 112, 256],
  sleeveL: [224, 256, 96, 128], sleeveR: [320, 256, 96, 128],
  legL: [224, 384, 64, 128], legR: [288, 384, 64, 128],
  gola: [352, 0, 160, 40], colarinho: [352, 40, 160, 32], capuz: [352, 72, 160, 72],
  chapeu: [352, 144, 160, 80], aba: [352, 224, 80, 32], abaB: [432, 224, 80, 32], dobra: [352, 224, 160, 32],
  inner: [416, 256, 32, 32], innerS: [448, 256, 32, 32], caixa: [480, 256, 32, 32],
  cordao: [416, 288, 32, 32], botao: [448, 288, 32, 32], metal: [480, 288, 32, 32],
  mostrador: [416, 320, 32, 32], pulseira: [448, 320, 64, 32],
  armacao: [416, 352, 32, 32], lente: [448, 352, 64, 32],
  joia: [352, 384, 32, 32], camisa: [384, 384, 64, 32], bolso: [352, 416, 96, 96],
};
// Tamanho do que cada parte veste, em mm: é nele que a pintura mede tudo.
export const TRONCO = { larg: 1000, y0: 0.800, y1: 1.545 };   // volta × altura (a altura sem o esticão de cada um)
export const CALCA = { larg: 500, y0: 0.045, y1: 1.045 };
export const BRACO = { larg: 360, d0: -0.09, d1: 0.570 };     // do ombro para o punho
export const vTronco = (y) => (y - TRONCO.y0) / (TRONCO.y1 - TRONCO.y0);
export const vCalca = (y) => (y - CALCA.y0) / (CALCA.y1 - CALCA.y0);
export const vBraco = (d) => (BRACO.d1 - d) / (BRACO.d1 - BRACO.d0);

// ---------- de cima ----------
// Do peito para cima o tronco é um só (o ombro de camisa.js); daqui para baixo cada corte tem o seu:
// y, frente, costas, meia largura, deslocamento x, expoente.
const PEITO = [[1.320, 0.134, 0.112, 0.193, 0.004, 2.5], [1.400, 0.126, 0.116, 0.200, 0.000, 2.5], [1.450, 0.108, 0.108, 0.191, -0.005, 2.4], [1.490, 0.088, 0.094, 0.162, -0.010, 2.3], [1.522, 0.072, 0.078, 0.122, -0.012, 2.1], [1.545, 0.063, 0.067, 0.084, -0.010, 2.0]];
const solto = [[0.800, 0.127, 0.141, 0.200, -0.002, 2.3], [0.870, 0.127, 0.141, 0.199, -0.002, 2.3], [0.930, 0.126, 0.139, 0.197, -0.001, 2.3], [0.990, 0.125, 0.134, 0.194, 0, 2.3], [1.060, 0.125, 0.129, 0.191, 0, 2.3], [1.140, 0.126, 0.122, 0.190, 0.002, 2.4], [1.230, 0.130, 0.115, 0.191, 0.004, 2.5], ...PEITO];
const justo = [[0.800, 0.124, 0.139, 0.196, -0.002, 2.3], [0.870, 0.123, 0.138, 0.194, -0.002, 2.3], [0.930, 0.121, 0.135, 0.191, -0.001, 2.3], [0.990, 0.119, 0.128, 0.186, 0, 2.3], [1.060, 0.119, 0.122, 0.182, 0, 2.3], [1.140, 0.122, 0.117, 0.182, 0.002, 2.4], [1.230, 0.128, 0.113, 0.187, 0.004, 2.5], ...PEITO];
// Barra canelada: o elástico fecha no quadril e o pano sobra logo acima.
const elastico = [[0.895, 0.118, 0.133, 0.185, -0.001, 2.2], [0.946, 0.118, 0.133, 0.185, -0.001, 2.2], [0.958, 0.122, 0.137, 0.190, -0.001, 2.2], [0.985, 0.129, 0.143, 0.198, 0, 2.3], [1.030, 0.133, 0.143, 0.202, 0, 2.3], [1.090, 0.133, 0.134, 0.200, 0.001, 2.3], [1.170, 0.134, 0.126, 0.198, 0.003, 2.4], [1.240, 0.135, 0.119, 0.197, 0.004, 2.4], ...PEITO];
const reto = [[0.900, 0.119, 0.134, 0.190, -0.001, 2.3], [0.945, 0.120, 0.134, 0.191, -0.001, 2.3], [1.000, 0.124, 0.133, 0.193, 0, 2.3], [1.070, 0.126, 0.128, 0.192, 0.001, 2.3], [1.150, 0.129, 0.122, 0.191, 0.003, 2.4], [1.230, 0.132, 0.117, 0.192, 0.004, 2.4], ...PEITO];
const alinhado = [[0.795, 0.132, 0.149, 0.206, -0.002, 2.3], [0.860, 0.130, 0.147, 0.204, -0.002, 2.3], [0.930, 0.126, 0.141, 0.198, -0.001, 2.3], [1.000, 0.122, 0.131, 0.189, 0, 2.3], [1.080, 0.121, 0.122, 0.183, 0.001, 2.3], [1.160, 0.125, 0.117, 0.184, 0.003, 2.4], [1.240, 0.131, 0.115, 0.190, 0.004, 2.4], ...PEITO];

// Mangas: d a partir do ombro, raio frente e trás, raio lado.
const OMBRO = [[0.000, 0.050, 0.042], [0.030, 0.055, 0.047]];
const M_CAMISETA = [...OMBRO, [0.060, 0.056, 0.049], [0.110, 0.059, 0.053], [0.160, 0.062, 0.057], [0.235, 0.0655, 0.0610]];
const M_POLO = [...OMBRO, [0.060, 0.056, 0.049], [0.110, 0.059, 0.053], [0.160, 0.060, 0.055], [0.200, 0.0585, 0.0535], [0.222, 0.0575, 0.0525]];
const M_PUNHO = [...OMBRO, [0.080, 0.058, 0.052], [0.180, 0.060, 0.055], [0.250, 0.056, 0.054], [0.285, 0.055, 0.055], [0.330, 0.056, 0.057], [0.430, 0.054, 0.055], [0.478, 0.050, 0.050], [0.492, 0.0445, 0.0425], [0.502, 0.0385, 0.0350], [0.552, 0.0370, 0.0330]];
const M_CAMISA = [...OMBRO, [0.080, 0.056, 0.049], [0.180, 0.0555, 0.0505], [0.250, 0.051, 0.0495], [0.285, 0.0495, 0.0500], [0.330, 0.0505, 0.0515], [0.430, 0.0465, 0.0475], [0.480, 0.0430, 0.0430], [0.494, 0.0405, 0.0385], [0.506, 0.0385, 0.0350], [0.556, 0.0385, 0.0345]];
const M_JAQUETA = [...OMBRO, [0.080, 0.057, 0.050], [0.180, 0.0575, 0.0525], [0.250, 0.0535, 0.0515], [0.285, 0.0520, 0.0525], [0.330, 0.0535, 0.0535], [0.430, 0.0490, 0.0495], [0.500, 0.0450, 0.0435], [0.552, 0.0435, 0.0410]];
const M_PALETO = [...OMBRO, [0.080, 0.056, 0.049], [0.180, 0.0565, 0.0510], [0.285, 0.0525, 0.0520], [0.430, 0.0490, 0.0485], [0.536, 0.0455, 0.0430]];

const reta = (y, frente = 0) => (u) => y + frente * Math.sin(2 * Math.PI * u);
const lados = (u) => { const c = Math.cos(2 * Math.PI * u); return c * c; };
const doMeio = (u) => { const d = u - 0.25; return Math.abs(d - Math.round(d)); };
// Camisa de botão: fralda redonda, mais alta dos lados.
const fralda = (y) => (u) => y + 0.050 * Math.pow(lados(u), 2.2) + 0.004 * Math.sin(2 * Math.PI * u);
// Paletó: as duas frentes se abrem abaixo do botão, em curva.
const paleto = (u) => 0.800 + 0.128 * Math.pow(1 - smooth(0, 0.074, doMeio(u)), 1.5);

// T: corte do tronco; barra: altura dela em volta (u); manga e len: até onde vai; anda: quanto o
// tecido pode sair do lugar (1 = camisa de jogo); cai: pano a mais que faz as dobras.
export const CIMA = {
  camiseta: { T: solto, barra: reta(0.868, 0.006), manga: M_CAMISETA, len: 0.235, anda: 0.8, cai: 0.045 },
  polo: { T: justo, barra: reta(0.872, 0.006), manga: M_POLO, len: 0.222, anda: 0.7, cai: 0.035 },
  xadrez: { T: solto, barra: fralda(0.835), manga: M_CAMISA, len: 0.556, longa: true, anda: 0.6, cai: 0.03 },
  social: { T: justo, barra: fralda(0.845), manga: M_CAMISA, len: 0.556, longa: true, anda: 0.6, cai: 0.03 },
  moletom: { T: elastico, barra: reta(0.900), manga: M_PUNHO, len: 0.552, longa: true, anda: 0.35, cai: 0.03 },
  college: { T: elastico, barra: reta(0.900), manga: M_PUNHO, len: 0.552, longa: true, anda: 0.25, cai: 0.015 },
  jeans: { T: reto, barra: reta(0.905), manga: M_JAQUETA, len: 0.552, longa: true, anda: 0.25, cai: 0.015 },
  couro: { T: reto, barra: reta(0.905), manga: M_JAQUETA, len: 0.552, longa: true, anda: 0.2, cai: 0.02 },
  blazer: { T: alinhado, barra: paleto, manga: M_PALETO, len: 0.536, longa: true, anda: 0.25, cai: 0.005 },
};
// Relógio pede pulso à mostra: a manga esquerda comprida encolhe do cotovelo para baixo. enc:
// quanto; noMolde: o d do corte que caiu no d do braço.
export const puxa = (rua) => { const M = CIMA[rua.cima]; return rua.pulso && M.longa ? (M.len - 0.345) / (M.len - 0.3) : 1; };
export const mangaPuxada = (K, enc) => K.map(([d, ...r]) => [d > 0.3 ? 0.3 + (d - 0.3) * enc : d, ...r]);
export const fimManga = (C, s) => (s < 0 && C.puxa < 1 ? 0.3 + (C.cima.len - 0.3) * C.puxa : C.cima.len);
export const noMolde = (C, s, d) => (s < 0 && d > 0.3 ? 0.3 + (d - 0.3) / C.puxa : d);
// Peito aberto: do botão (altura) até a gola a frente se afasta do meio até topo (m, meia abertura),
// e por ali aparece a pele ou a camisa de baixo.
const DECOTE = { blazer: [1.120, 0.052], couro: [1.300, 0.060], polo: [1.440, 0.030], xadrez: [1.445, 0.040], jeans: [1.432, 0.046] };
export const abre = (tipo, h) => { const D = DECOTE[tipo]; return !D || h <= D[0] ? 0 : D[1] * Math.pow((h - D[0]) / (1.545 - D[0]), 0.92); };
export const botaoDe = (tipo) => (DECOTE[tipo] ? DECOTE[tipo][0] : 1.545);
// Linha da gola em volta do pescoço (altura em u): quanto ela desce na frente. Dela para cima, pele.
const DESCE = { camiseta: [0.040, 3.4], polo: [0.030, 2.2], xadrez: [0.044, 2.2], moletom: [0.040, 2.2], college: [0.032, 3.4], jeans: [0.046, 2.2], couro: [0.046, 2.2], social: [0.022, 2.2], blazer: [0.022, 2.2] };
export const colo = (tipo, u) => 1.545 - DESCE[tipo][0] * Math.pow(0.5 + 0.5 * Math.cos(2 * Math.PI * (u - 0.25)), DESCE[tipo][1]);
// O que a camisa cobre da calça e da bermuda recua na profundidade, a partir da barra dela.
export const recuo = (cima) => (x, y, z) => { const b = cima.barra(0.25 - Math.atan2(z, x) / (2 * Math.PI)); return 0.020 * smooth(b - 0.022, b + 0.006, y); };
// Coluna u do tronco a z metros do meio, na altura h: frente ou costas (z > 0: lado direito).
const _t = [];
export function coluna(T, h, z, atras) {
  prof(T, h, _t); const d = Math.asin(Math.min(1, Math.pow(Math.abs(z) / _t[2], _t[4] / 2))) / (2 * Math.PI) * Math.sign(z);
  return atras ? 0.75 + d : 0.25 - d;
}

// ---------- de baixo ----------
// Quadril (y, frente, costas, meia largura) e perna (d do quadril, frente, costas, lado).
const Q_JUSTO = [[0.800, 0.090, 0.106, 0.163], [0.835, 0.099, 0.117, 0.174], [0.880, 0.104, 0.121, 0.176], [0.930, 0.105, 0.121, 0.171], [0.980, 0.102, 0.112, 0.159], [1.015, 0.098, 0.103, 0.148], [1.028, 0.096, 0.100, 0.144], [1.045, 0.096, 0.100, 0.144]];
const Q_LARGO = [[0.800, 0.093, 0.108, 0.168], [0.835, 0.103, 0.120, 0.181], [0.880, 0.108, 0.125, 0.183], [0.930, 0.108, 0.124, 0.177], [0.980, 0.104, 0.114, 0.163], [1.015, 0.099, 0.104, 0.150], [1.028, 0.097, 0.100, 0.145], [1.045, 0.097, 0.100, 0.145]];
const P_JEANS = [[0.00, 0.090, 0.106, 0.084], [0.10, 0.096, 0.108, 0.090], [0.18, 0.096, 0.099, 0.090], [0.30, 0.087, 0.085, 0.083], [0.40, 0.076, 0.075, 0.073], [0.45, 0.071, 0.072, 0.069], [0.55, 0.066, 0.077, 0.068], [0.65, 0.063, 0.074, 0.065], [0.76, 0.061, 0.066, 0.060], [0.875, 0.064, 0.064, 0.057]];
const P_LARGA = [[0.00, 0.094, 0.108, 0.087], [0.10, 0.101, 0.113, 0.094], [0.18, 0.102, 0.107, 0.095], [0.30, 0.096, 0.095, 0.092], [0.40, 0.088, 0.087, 0.085], [0.45, 0.084, 0.085, 0.082], [0.55, 0.080, 0.088, 0.080], [0.65, 0.076, 0.084, 0.077], [0.76, 0.072, 0.075, 0.071], [0.875, 0.070, 0.070, 0.066]];
const P_MOLETOM = [[0.00, 0.093, 0.108, 0.086], [0.10, 0.099, 0.112, 0.093], [0.18, 0.100, 0.104, 0.093], [0.30, 0.092, 0.090, 0.087], [0.40, 0.081, 0.081, 0.078], [0.45, 0.077, 0.079, 0.075], [0.55, 0.073, 0.082, 0.073], [0.65, 0.069, 0.077, 0.069], [0.735, 0.063, 0.067, 0.062], [0.762, 0.056, 0.058, 0.054], [0.776, 0.046, 0.049, 0.043], [0.815, 0.0415, 0.0450, 0.0385]];
const P_SOCIAL = [[0.00, 0.091, 0.107, 0.085], [0.10, 0.097, 0.109, 0.091], [0.18, 0.097, 0.100, 0.091], [0.30, 0.089, 0.087, 0.084], [0.40, 0.079, 0.078, 0.075], [0.45, 0.074, 0.075, 0.071], [0.55, 0.069, 0.078, 0.069], [0.65, 0.065, 0.074, 0.066], [0.76, 0.062, 0.067, 0.061], [0.880, 0.065, 0.064, 0.058]];
const P_BERMUDA = [[0.00, 0.096, 0.111, 0.087], [0.10, 0.103, 0.117, 0.095], [0.18, 0.105, 0.111, 0.098], [0.30, 0.100, 0.099, 0.095], [0.40, 0.092, 0.092, 0.089]];
const P_TACTEL = [[0.00, 0.098, 0.112, 0.088], [0.10, 0.106, 0.119, 0.096], [0.18, 0.109, 0.115, 0.100], [0.355, 0.109, 0.108, 0.102]];
// barra: d em que a perna acaba; longa: cobre a canela; ruga: pano que sobra no tornozelo e no joelho (m).
export const BAIXO = {
  bermuda: { quadril: Q_LARGO, perna: P_BERMUDA, barra: 0.392, anda: 0.35 },
  tactel: { quadril: Q_LARGO, perna: P_TACTEL, barra: 0.345, anda: 1 },
  jeans: { quadril: Q_JUSTO, perna: P_JEANS, barra: 0.872, longa: true, ruga: 0.0034 },
  rasgado: { quadril: Q_JUSTO, perna: P_JEANS, barra: 0.872, longa: true, ruga: 0.0036 },
  moletom: { quadril: Q_LARGO, perna: P_MOLETOM, barra: 0.815, longa: true, ruga: 0.0042, punho: 0.772 },
  cargo: { quadril: Q_LARGO, perna: P_LARGA, barra: 0.872, longa: true, ruga: 0.0044 },
  alfaiataria: { quadril: Q_JUSTO, perna: P_SOCIAL, barra: 0.878, longa: true, ruga: 0.0014, vinco: 0.0026 },
};

// ---------- o que o corpo recebe ----------
// Modelo de calçado de cada tipo (os seis primeiros são chuteiras, calcado/forma.js).
export const CALCADO = { tenis: 6, corrida: 7, cano_alto: 8, sapato: 9 };
export const solado = (pe) => ({ sapato: 0x15120f, tenis: 0xe9e5da, corrida: 0xf2f1ec, cano_alto: 0xefece3 })[pe.tipo];
const FALTA = { cima: { tipo: 'camiseta', cor: 0xf1efe8, cor2: 0xc9c6bd }, baixo: { tipo: 'jeans', cor: 0x3a5a84, cor2: 0xd9b26a }, pe: { tipo: 'tenis', cor: 0xf3f2ee, cor2: 0x8c8472 } };
// A roupa do look sem buracos: ninguém aparece sem camisa, calça ou tênis.
export function veste(roupa) {
  const V = { ...roupa }; for (const k in FALTA) V[k] = V[k] || FALTA[k];
  return V;
}
// Só o que muda a malha do corpo: cor não entra, então trocar de cor não refaz nada.
export const forma = (V) => ({ cima: V.cima.tipo, baixo: V.baixo.tipo, alto: V.pe.tipo === 'cano_alto', pescoco: V.pescoco ? V.pescoco.tipo : null, pulso: V.pulso ? V.pulso.tipo : null });

// O carro da autoescola: um popular de dois volumes, de marca nenhuma, com a faixa amarela, a
// placa no teto, dois volantes e o bilhete no painel. Sem a faixa, é o carro estacionado de alguém.
// Origem no chão, embaixo do centro de massa (prova.js); x à frente, y para cima, z à direita.
//
//   const c = new Carro3D(cena, { cor, escola, gente: { volante, carona, tras } });
//   c.poe(x, z, yaw) · c.anima(dt, v, { freia, re, susto, palmas, festa, olha })
//   c.dispose() · soltaCarros()     as malhas são divididas por todos os carros
//
// gente: { look, height, number, name } de cada um; o de trás vai de capacete.
import * as THREE from 'three';
import { Boneco } from '../boneco.js';
import { capacete } from '../coisas.js';
import { Monta, curva, letra, materiais, pintada, veste } from '../monta.js';
import { CARRO } from './prova.js';

const EF = CARRO.a, ET = -CARRO.b, R = 0.282, ZR = 0.685, ARCO = 0.345; // eixos, raio e lugar da roda, vão do para-lama
const PRETO = 0x17191d, CINZA = 0x2d3036, BRANCO = 0xffffff, AMARELO = '#f2c21c';
const BANCO = { volante: [-0.1, -0.35], carona: [-0.1, 0.35], tras: [-0.88, 0] }, SOBE = 0.2;

// Valor por trechos retos: [[x, y], ...] com x crescente.
const tab = (T) => (x) => { let i = 0; while (i < T.length - 2 && x > T[i + 1][0]) i++; const [a, b] = [T[i], T[i + 1]], u = Math.max(0, Math.min(1, (x - a[0]) / (b[0] - a[0]))); return a[1] + (b[1] - a[1]) * u; };
const LARG = tab([[-1.89, 0.68], [-1.875, 0.71], [-1.83, 0.735], [-1.7, 0.762], [-1.4, 0.784], [-1.0, 0.79], [0.7, 0.79], [1.1, 0.782], [1.4, 0.758], [1.6, 0.725], [1.7, 0.69], [1.735, 0.655]]);
const LADO = tab([[0.18, 0.93], [0.24, 0.968], [0.34, 0.986], [0.5, 1], [0.64, 0.999], [0.74, 0.99], [0.84, 0.972], [0.91, 0.95]]);
const OMBRO = tab([[-1.89, 0.8], [-1.875, 0.86], [-1.83, 0.892], [-1.72, 0.905], [0.8, 0.905], [1.1, 0.892], [1.4, 0.853], [1.6, 0.795], [1.7, 0.735], [1.735, 0.69]]);
const CAPO = tab([[0.8, 0.94], [1.1, 0.928], [1.4, 0.885], [1.6, 0.825], [1.7, 0.762], [1.735, 0.7]]);
const PISO = tab([[-1.89, 0.36], [-1.8, 0.25], [-1.6, 0.2], [1.4, 0.2], [1.65, 0.25], [1.735, 0.32]]);
const lado = (x, y) => LARG(x) * LADO(y);

// Uma seção [para fora, altura] levada por um caminho [x, z] no chão: para-choques e frisos.
function varre(m, caminho, secao) {
  const n = caminho.length; return m.loft(caminho.map(([x, z], i) => { const a = caminho[Math.max(0, i - 1)], b = caminho[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / l, nz = -(b[0] - a[0]) / l; return secao.map(([f, y]) => [x + nx * f, y, z + nz * f]); }), { vinco: 38 });
}

function corpo() {
  const m = new Monta();
  // Casco: anéis da frente para trás. O piso sobe no vão das rodas, e no meio o anel desce por
  // dentro: é a banheira onde vão os bancos.
  const YS = [0.2, 0.245, 0.34, 0.43, 0.5, 0.66, 0.735, 0.81, 0.87], X = [], arco = (c) => { X.push([c + ARCO + 0.0005, 0]); for (let k = 0; k <= 12; k++) X.push([c + ARCO * Math.cos((k / 12) * Math.PI), 1]); X.push([c - ARCO - 0.0005, 0]); };
  for (const x of [1.735, 1.725, 1.69, 1.63, 1.54, 1.46]) X.push([x, 0]); arco(EF); for (const x of [0.6, 0.35, 0.1, -0.2, -0.5, -0.75]) X.push([x, 0]); arco(ET); for (const x of [-1.72, -1.78, -1.83, -1.86, -1.878, -1.89]) X.push([x, 0]);
  const T = []; for (const [x, a] of X) { const t = x > 0.8 ? 'capo' : x > -1.655 ? 'cabine' : 'mala', u = T.at(-1); if (u && u[2] !== t) { const c = t === 'cabine' ? 0.8 : -1.655, v = Math.abs(c - (c > 0 ? EF : ET)) < ARCO ? 1 : 0; T.push([c, v, u[2]], [c, v, t]); } T.push([x, a, t]); }
  const aneis = T.map(([x, dentro, t]) => {
    const yf = PISO(x), yo = OMBRO(x), z = lado(x, yo), dx = Math.min(Math.abs(x - EF), Math.abs(x - ET)), ya = dentro ? Math.max(yf, R + Math.sqrt(Math.max(0, ARCO * ARCO - dx * dx))) : yf, n = YS.length;
    const P = [[yf, 0], [yf, 0.5], [ya, 0.5], [ya, lado(x, ya) - 0.012]]; YS.forEach((y, k) => { const q = Math.min(Math.max(y, ya + 0.0006 * (k + 1)), yo - 0.0006 * (n - k)); P.push([q, lado(x, q)]); }); P.push([yo, z], [yo + 0.01, z - 0.02]);
    if (t === 'capo') { const c = CAPO(x), s = yo + 0.01; P.push([s + (c - s) * 0.5, z * 0.84], [s + (c - s) * 0.84, z * 0.58], [s + (c - s) * 0.97, z * 0.28], [c, 0]); } else if (t === 'mala') P.push([yo + 0.006, z * 0.86], [yo + 0.008, z * 0.58], [yo + 0.008, z * 0.28], [yo + 0.008, 0]); else P.push([yo + 0.006, z - 0.06], [0.33, 0.66], [0.33, 0.3], [0.33, 0]);
    return [...P.map(([y, q]) => [x, y, q]), ...P.slice(1, -1).reverse().map(([y, q]) => [x, y, -q])];
  });
  const N = aneis[0].length, M = N / 2, forro = [0x34373d, 'fosco'], preto = [0x15161a, 'fosco'], faixa = [BRANCO, 'faixa'], saia = [CINZA, 'plastico'];
  m.tinta(BRANCO, 'pintura').loft(aneis, { vinco: 34, pinta: (i, j) => { const k = j < M ? j : N - 1 - j; return k < 3 ? preto : k === 4 ? saia : k === 8 ? faixa : k > 14 && !(T[i][2] === 'capo' && T[i + 1][2] === 'capo') && T[i][0] > -1.8 ? forro : null; } });

  // Cabine: anéis de baixo para cima. Cada trecho do contorno é vidro, borracha ou lata.
  const NIVEL = [[0.896], [0.925, 'b'], [0.94, 'v'], [1.05, 'v'], [1.17, 'v'], [1.28, 'b'], [1.295], [1.33], [1.362, '', 0.03], [1.386, '', 0.08], [1.404, '', 0.17], [1.416, '', 0.32], [1.422, '', 0.5], [1.423, '', 0.6]];
  const contorno = (y, d = 0) => {
    const e = Math.min(y, 1.33) - 0.9, F = 0.79 - 1.04 * e - d, B = -1.79 + 0.6 * e + d, W = Math.max(0.012, 0.744 - 0.31 * e - d), c = Math.min(0.085, W * 0.9), z = W - c, P = [], xF = F - 0.055 - c, xB = B + 0.035 + c;
    for (const [f, q] of [[0, 'v'], [0.3, 'v'], [0.62, 'v'], [0.93, 'b'], [0.975, '']]) P.push([F - 0.055 * f * f, z * f, q]);
    for (const a of [0, 28, 60, 90]) P.push([xF + c * Math.cos(a * Math.PI / 180), z + c * Math.sin(a * Math.PI / 180), '']);
    for (const [s, q] of [[0.014, 'b'], [0.032, 'v'], [0.24, 'v'], [0.45, 'b'], [0.464, ''], [0.505, 'b'], [0.52, 'v'], [0.72, 'v'], [0.9, 'b'], [0.918, '']]) P.push([xF + (xB - xF) * s, W, q]);
    for (const a of [90, 120, 152, 180]) P.push([xB + c * Math.cos(a * Math.PI / 180), z + c * Math.sin(a * Math.PI / 180), '']);
    for (const [f, q] of [[0.975, 'b'], [0.93, 'v'], [0.62, 'v'], [0.3, 'v'], [0, '']]) P.push([B + 0.035 * f * f, z * f, q]);
    return P;
  };
  const C0 = contorno(1), meio = C0.length, volta = (P) => [...P, ...P.slice(1, -1).reverse().map(([x, z, q]) => [x, -z, q])], tipo = volta(C0).map((_, j) => (j < meio - 1 ? C0[j][2] : C0[2 * meio - 3 - j][2])), vidro = [0x28343a, 'vidro'], borracha = [0x101114, 'fosco'];
  m.tinta(BRANCO, 'pintura').loft(NIVEL.map(([y, , d]) => volta(contorno(y, d)).map(([x, z]) => [x, y, z])), { tampa: false, vinco: 40, pinta: (i, j) => { const n = NIVEL[i][1] || '', q = tipo[j]; return n === 'v' && q === 'v' ? vidro : n && q ? borracha : null; } });

  // Para-choques de plástico, dobrando nas quinas.
  const quina = (P) => [...P.map(([x, z]) => [x, z]), ...P.slice(0, -1).reverse().map(([x, z]) => [x, -z])], sec = (y0, y1) => [[-0.05, y0], [0.004, y0 + 0.004], [0.026, y0 + 0.04], [0.032, (y0 + y1) / 2], [0.026, y1 - 0.03], [0.004, y1 - 0.002], [-0.05, y1]];
  const frente = quina(curva([[1.42, 0, 0.768], [1.56, 0, 0.75], [1.675, 0, 0.69], [1.73, 0, 0.56], [1.752, 0, 0.3], [1.756, 0, 0]], 3).map(([x, , z]) => [x, z])), tras = quina(curva([[-1.655, 0, 0.776], [-1.79, 0, 0.758], [-1.878, 0, 0.69], [-1.9, 0, 0.54], [-1.908, 0, 0.28], [-1.91, 0, 0]], 3).map(([x, , z]) => [x, z]));
  m.tinta(CINZA, 'plastico'); varre(m, frente, sec(0.235, 0.5).map(([f, y]) => [-f, y])); varre(m, tras, sec(0.265, 0.505));
  m.tinta(0x0e0f12, 'fosco').caixa(0.01, 0.075, 0.86, 1.785, 0.33, 0, { r: 0.004 }); for (const s of [-1, 1]) m.tinta(0xe9edf0, 'metal').em(1.772, 0.345, s * 0.52, () => m.torno([[0, 0.012], [0.04, 0.008], [0.046, -0.01], [0, -0.01]], { eixo: 'z', lados: 18 }), { ry: Math.PI / 2 });

  // Frente: faróis, piscas, grade e emblema.
  for (const s of [-1, 1]) {
    m.tinta(0x24272c, 'plastico').caixa(0.09, 0.165, 0.315, 1.712, 0.612, s * 0.462, { r: 0.022, ry: s * 0.1 }); m.tinta(0xdfe7ec, 'farol').caixa(0.03, 0.122, 0.268, 1.75, 0.612, s * 0.456, { r: 0.012, ry: s * 0.1 }); m.tinta(0x8d979f, 'metal'); for (let i = 0; i < 6; i++) m.caixa(0.004, 0.104, 0.003, 1.767 - (0.345 + i * 0.045 - 0.456) * 0.1, 0.612, s * (0.345 + i * 0.045));
    m.tinta(0xe8791c, 'plastico').caixa(0.06, 0.122, 0.07, 1.697, 0.612, s * 0.64, { r: 0.014, ry: s * 0.6 });
    // Lanternas de pé nas quinas de trás.
    m.tinta(0x24272c, 'plastico').caixa(0.06, 0.32, 0.135, -1.868, 0.72, s * 0.634, { r: 0.018, ry: -s * 0.16 }); m.tinta(0xe8791c, 'plastico').caixa(0.03, 0.062, 0.108, -1.889, 0.835, s * 0.632, { r: 0.01, ry: -s * 0.16 });
    // Retrovisores, maçanetas e o contorno da porta.
    m.tinta(PRETO, 'plastico').caixa(0.075, 0.105, 0.165, 0.555, 0.985, s * 0.855, { r: 0.028, ry: s * 0.12 }); m.caixa(0.05, 0.03, 0.12, 0.575, 0.935, s * 0.79, { r: 0.012 }); m.tinta(0xa9c0cc, 'metal').caixa(0.004, 0.08, 0.135, 0.515, 0.985, s * 0.855, { r: 0.0019, ry: s * 0.12 });
    m.tinta(PRETO, 'plastico').caixa(0.14, 0.026, 0.024, -0.36, 0.8, s * (lado(-0.36, 0.8) + 0.008), { r: 0.009 });
    m.tinta(0x33363b, 'fosco'); const risco = (P) => m.tubo(P.map(([x, y]) => [x, y, s * (lado(x, y) + 0.0004)]), 0.0034, { lados: 5 }), pe = [0.25, 0.4, 0.55, 0.7, 0.82, 0.9]; risco(pe.map((y) => [0.655 - 0.04 * (y - 0.25), y])); risco(pe.map((y) => [-0.5, y])); risco([[0.655, 0.25], [0.2, 0.25], [-0.5, 0.25]]);
  }
  m.tinta(0x15161a, 'fosco').caixa(0.05, 0.15, 0.62, 1.725, 0.612, 0, { r: 0.012 }); m.tinta(0x3a3e45, 'plastico'); for (let i = 0; i < 5; i++) m.caixa(0.012, 0.009, 0.6, 1.75, 0.562 + i * 0.025, 0); m.tinta(0xc9cfd4, 'metal').em(1.754, 0.612, 0, () => m.torno([[0, 0.006], [0.036, 0.004], [0.042, -0.006], [0, -0.006]], { eixo: 'z', lados: 24 }), { ry: Math.PI / 2 });
  // Vincos do capô e da tampa de trás, limpadores e antena.
  m.tinta(0x33363b, 'fosco'); for (const s of [-1, 1]) m.tubo([1.66, 1.5, 1.3, 1.1, 0.86].map((x) => { const z = lado(x, OMBRO(x)), a = OMBRO(x) + 0.01; return [x, a + (CAPO(x) - a) * 0.5 + 0.0022, s * z * 0.84]; }), 0.0034, { lados: 5 });
  m.tinta(PRETO, 'plastico'); for (const z of [-0.42, 0.12]) m.tubo([[0.79, 0.93, z], [0.735, 0.972, z + 0.2], [0.72, 0.985, z + 0.42]], 0.0065, { lados: 5 }); m.tubo([[-1.8, 0.94, -0.03], [-1.765, 0.985, 0.13], [-1.76, 0.995, 0.3]], 0.006, { lados: 5 }); m.tubo([[0.33, 1.36, -0.5], [0.18, 1.62, -0.55], [0.05, 1.86, -0.6]], 0.0028, { lados: 5 }); m.caixa(0.03, 0.05, 0.16, -1.896, 0.845, 0, { r: 0.01 });
  m.tinta(0x55585e, 'metal').tubo([[-1.5, 0.21, 0.42], [-1.93, 0.215, 0.42]], 0.021, { lados: 10 });

  // Dentro: painel com o bilhete, bancos e o segundo volante.
  m.tinta(0x25282d, 'fosco').caixa(0.42, 0.26, 1.3, 0.62, 0.8, 0, { r: 0.05 }); m.caixa(0.16, 0.09, 0.36, 0.5, 0.94, -0.35, { r: 0.035 }); m.tinta(0xf6efcf, 'fosco').caixa(0.004, 0.075, 0.1, 0.408, 0.86, 0.08, { rz: 0.14 }); m.caixa(0.9, 0.12, 0.16, 0.1, 0.42, 0, { r: 0.03 });
  const assento = (x, z, w) => { m.tinta(0x3d4654, 'fosco').caixa(0.5, 0.15, w, x + 0.06, 0.41, z, { r: 0.055 }); m.caixa(0.15, 0.58, w, x - 0.25, 0.71, z, { r: 0.055, rz: 0.2 }); }; for (const s of [-1, 1]) { assento(-0.1, s * 0.35, 0.5); m.caixa(0.09, 0.17, 0.27, -0.45, 1.11, s * 0.35, { r: 0.04, rz: 0.2 }); } assento(-0.92, 0, 1.24);
  m.em(0.18, 0.755, 0.35, () => aro(m), { rz: Math.atan2(0.55, 0.835) }); m.tinta(PRETO, 'plastico'); for (const s of [-1, 1]) m.tubo([[0.2, 0.74, s * 0.35], [0.46, 0.55, s * 0.35]], 0.02);
  return m.geometrias();
}
// O aro, no plano dele (y é o eixo; x, o alto).
function aro(m) { const r = 0.17; m.tinta(PRETO, 'fosco').tubo(Array.from({ length: 32 }, (_, i) => { const a = (i / 32) * 2 * Math.PI; return [Math.cos(a) * r, 0, Math.sin(a) * r]; }), 0.0125, { lados: 8, fecha: true }); for (const a of [Math.PI, 1.25, -1.25]) m.tubo([[0, -0.02, 0], [Math.cos(a) * r, 0, Math.sin(a) * r]], 0.013, { lados: 6 }); m.torno([[0, 0.004], [0.05, 0], [0.055, -0.03], [0, -0.03]], { lados: 18 }); }
const volante = () => { const m = new Monta(); aro(m); return m.geometrias(); };

function roda() {
  const m = new Monta(), h = 0.0825, r = 0.172;
  m.tinta(0x1b1c1f, 'borracha').torno([[r, -h * 0.8], [r + 0.012, -h], [R * 0.88, -h], [R * 0.975, -h * 0.9], [R, -h * 0.7], [R, h * 0.7], [R * 0.975, h * 0.9], [R * 0.88, h], [r + 0.012, h], [r, h * 0.8]], { eixo: 'z', lados: 40, vinco: 30 });
  for (const s of [-1, 1]) {
    m.tinta(0xc3c8cd, 'metal').torno([[0, s * h * 0.95], [0.045, s * h * 0.93], [0.06, s * h * 0.72], [0.115, s * h * 0.62], [0.15, s * h * 0.8], [r + 0.004, s * h * 0.88]], { eixo: 'z', lados: 36, fechada: false }); m.torno([[r + 0.004, s * h * 0.87], [0.15, s * h * 0.79], [0.115, s * h * 0.61], [0.06, s * h * 0.71], [0.045, s * h * 0.92], [0, s * h * 0.94]], { eixo: 'z', lados: 36, fechada: false });
    for (let i = 0; i < 10; i++) { const a = (i / 10) * 2 * Math.PI; m.em(Math.cos(a) * 0.113, Math.sin(a) * 0.113, s * h * 0.66, () => m.tinta(0x1f2226, 'fosco').caixa(0.045, 0.024, 0.012, 0, 0, 0, { r: 0.0055 }), { rz: a }); }
  }
  return m.geometrias();
}
const caixas = (cor, lista) => { const m = new Monta(); m.tinta(cor, 'plastico'); for (const [w, h, d, x, y, z, ry = 0, r = 0.01] of lista) m.caixa(w, h, d, x, y, z, { r, ry }); return m.geometrias().get('plastico'); };

// O que só o carro da escola tem: letreiros da faixa, placa do teto e placas de rodagem.
function escola() {
  const m = new Monta(); m.tinta(BRANCO, 'letreiro');
  for (const s of [-1, 1]) { const P = [], U = [], nx = 8, xs = (i) => -0.88 + (1.52 * i) / nx, no = (i, j) => { const x = xs(i), y = 0.503 + 0.0775 * j; return [x, y, s * (lado(x, y) + 0.0028)]; }; for (let i = 0; i < nx; i++) for (let j = 0; j < 2; j++) for (const [a, b] of s > 0 ? [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]] : [[i, j], [i + 1, j + 1], [i + 1, j], [i, j], [i, j + 1], [i + 1, j + 1]]) { P.push(...no(a, b)); U.push(s > 0 ? a / nx : 1 - a / nx, 0.75 + 0.125 * b); } m.solta(P, { fechada: false, U, vinco: 60 }); }
  m.adesivo([-1.8935, 0.655, -0.56], [-1.8935, 0.655, 0.56], [-1.8935, 0.505, 0.56], [-1.8935, 0.505, -0.56], [0, 0.5, 1, 0.75]);
  m.em(-0.3, 1.415, 0, () => { m.tinta(0xf2c21c, 'placa').loft([[[-0.09, 0, -0.37], [0.09, 0, -0.37], [0.09, 0, 0.37], [-0.09, 0, 0.37]], [[-0.035, 0.17, -0.35], [0.035, 0.17, -0.35], [0.035, 0.17, 0.35], [-0.035, 0.17, 0.35]]], { vinco: 20 }); m.tinta(BRANCO, 'letreiro'); for (const s of [-1, 1]) m.adesivo([s * 0.0398, 0.16, -s * -0.34], [s * 0.0398, 0.16, -s * 0.34], [s * 0.0888, 0.012, -s * 0.36], [s * 0.0888, 0.012, -s * -0.36], [0, 0.25, 1, 0.5]); });
  return m.geometrias();
}
function placas() { const m = new Monta(); m.tinta(BRANCO, 'chapa'); m.adesivo([-1.9455, 0.455, -0.2], [-1.9455, 0.455, 0.2], [-1.9455, 0.325, 0.2], [-1.9455, 0.325, -0.2]); m.adesivo([1.7905, 0.47, 0.2], [1.7905, 0.47, -0.2], [1.7905, 0.34, -0.2], [1.7905, 0.34, 0.2]); return m.geometrias(); }

let G = null, comuns = null;
const geos = () => G || (G = {
  corpo: corpo(), volante: volante(), roda: roda(), escola: escola(), placas: placas(), casco: capacete().geometrias(),
  freio: new Map([['freio', caixas(0xffffff, [-1, 1].map((s) => [0.032, 0.15, 0.108, -1.889, 0.725, s * 0.632, -s * 0.16]))]]), re: new Map([['re', caixas(0xffffff, [-1, 1].map((s) => [0.03, 0.06, 0.108, -1.888, 0.612, s * 0.632, -s * 0.16]))]]),
});
const letreiro = () => pintada(1024, 512, (g) => { g.fillStyle = AMARELO; g.fillRect(0, 0, 1024, 512); letra(g, 'AUTOESCOLA PONTO MORTO', 512, 64, 960, 104, '#15181c'); letra(g, 'AUTOESCOLA', 512, 192, 640, 112, '#15181c'); letra(g, 'AUTOESCOLA', 512, 320, 940, 118, '#15181c'); });
const chapa = (t) => pintada(256, 84, (g) => { g.fillStyle = '#f4f5f2'; g.fillRect(0, 0, 256, 84); g.fillStyle = '#20479c'; g.fillRect(0, 0, 256, 16); g.strokeStyle = '#15181c'; g.lineWidth = 5; g.strokeRect(2, 2, 252, 80); letra(g, t, 128, 52, 226, 58, '#15181c'); });

export class Carro3D {
  constructor(cena, { cor = 0xf2f3ef, escola: aula = true, placa = 'CLM4A00', gente = {}, id = 950 } = {}) {
    const g = geos(); if (!comuns) { comuns = materiais(); comuns.pintura.side = THREE.DoubleSide; comuns.farol = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.35, emissive: 0xffffff, emissiveIntensity: 0.12 }); comuns.vidro.opacity = 0.36; }
    this.cena = cena; const m = this.mats = { ...comuns, pintura: comuns.pintura.clone(), chapa: new THREE.MeshStandardMaterial({ map: chapa(placa), roughness: 0.5 }) }; m.pintura.color.set(cor); m.faixa = aula ? m.pintura.clone() : m.pintura; if (aula) m.faixa.color.set(AMARELO);
    m.freio = new THREE.MeshStandardMaterial({ color: 0xb3150f, roughness: 0.2, emissive: 0xff1c10, emissiveIntensity: 0.08 }); m.re = new THREE.MeshStandardMaterial({ color: 0xe9edf0, roughness: 0.2, emissive: 0xfff4dc, emissiveIntensity: 0 });
    if (aula) { m.letreiro = new THREE.MeshStandardMaterial({ map: letreiro(), roughness: 0.45 }); m.placa = m.faixa; }
    const raiz = this.raiz = new THREE.Group(), cx = this.caixa = new THREE.Group(); raiz.add(cx); for (const n of ['corpo', 'freio', 're', 'placas', ...(aula ? ['escola'] : [])]) cx.add(veste(g[n], m));
    this.vol = new THREE.Group(); this.vol.position.set(0.18, 0.755, -0.35); this.vol.rotation.z = Math.atan2(0.55, 0.835); this.giro = veste(g.volante, m); this.vol.add(this.giro); cx.add(this.vol);
    this.rodas = [[EF, -ZR], [EF, ZR], [ET, -ZR], [ET, ZR]].map(([x, z]) => { const e = new THREE.Group(), r = veste(g.roda, m); e.position.set(x, R, z); e.add(r); raiz.add(e); return { e, r }; });
    cena.add(raiz); this.pend = 0; this.arfa = 0; this.t = 0; this.gente = Object.entries(gente).map(([lugar, q], i) => this.senta(lugar, q, id + i));
  }
  senta(lugar, q, id) {
    const b = new Boneco(this.cena, q, { id, pose: 'kart', abrigo: 1, casco: lugar === 'tras' ? { geos: geos().casco, mats: { ...this.mats, pintura: this.mats.faixa, detalhe: this.mats.plastico } } : null }); b.lugar = lugar; b.y = SOBE;
    b.p.menuKart = { vira: 0, gas: 0, freio: 0, lado: 0, frente: 0, olha: 0, festa: 0, teto: 1, carona: lugar === 'volante' ? 0 : 1, alca: lugar === 'carona' ? 1 : 0, susto: 0, palmas: 0 }; return b;
  }
  poe(x, z, yaw) { this.raiz.position.set(x, 0, z); this.raiz.rotation.y = -yaw; const c = Math.cos(yaw), s = Math.sin(yaw); for (const b of this.gente) { const [f, l] = BANCO[b.lugar]; b.poe(x + c * f - s * l, z + s * f + c * l, yaw); } }

  // v: o Veiculo · freia e re: as luzes · o resto, de 0 a 1, é o que a turma está sentindo.
  anima(dt, v, { freia = 0, re = 0, susto = 0, palmas = 0, festa = 0, olha = 0, ligado = 1 } = {}) {
    const k = (n, a, r) => { this[n] += (a - this[n]) * (1 - Math.exp(-r * dt)); }; k('pend', Math.max(-1, Math.min(1, v.ay / 6)), 7); k('arfa', Math.max(-1, Math.min(1, v.ax / 4)), 6); this.t += dt;
    const treme = 0.0009 * ligado * Math.sin(this.t * 78); this.caixa.position.y = treme; this.caixa.rotation.set(this.pend * 0.03, 0, this.arfa * 0.016 + treme * 0.6);
    this.rodas.forEach(({ e, r }, i) => { if (i < 2) e.rotation.y = -v.d; r.rotation.z = -v.roda / R; }); const vira = (v.d / v.T.trava) * 2.6; this.giro.rotation.y = -vira;
    this.mats.freio.emissiveIntensity += ((freia ? 1.9 : 0.08) - this.mats.freio.emissiveIntensity) * Math.min(1, dt * 22); this.mats.re.emissiveIntensity += ((re ? 1.5 : 0) - this.mats.re.emissiveIntensity) * Math.min(1, dt * 22);
    for (const b of this.gente) { const q = b.p.menuKart; q.vira = Math.max(-1.9, Math.min(1.9, vira * 0.72)); q.lado = this.pend; q.frente = this.arfa; q.olha = b.lugar === 'volante' ? olha : olha * 0.8; q.festa = b.lugar === 'volante' ? festa : 0; q.susto = b.lugar === 'volante' ? 0 : susto; q.palmas = palmas; b.anda(dt); }
  }
  dispose() {
    this.cena.remove(this.raiz); for (const b of this.gente) b.dispose(); const m = this.mats; m.chapa.map.dispose(); if (m.letreiro) m.letreiro.map.dispose(); for (const n of new Set(['pintura', 'faixa', 'chapa', 'freio', 're', 'letreiro'])) if (m[n]) m[n].dispose();
  }
}
export function soltaCarros() { if (G) for (const k in G) for (const g of G[k].values()) g.dispose(); G = null; if (comuns) for (const k in comuns) comuns[k].dispose(); comuns = null; }

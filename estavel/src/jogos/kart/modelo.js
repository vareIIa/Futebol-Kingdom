// O kart de aluguel, o capacete e quem dirige. Origem no chão, embaixo do centro de massa da
// física (veiculo.js); x à frente, y para cima, z à direita.
//
//   const k = new Kart3D(cena, { cor, cor2, numero, piloto, id, hero });
//   k.poe(x, z, yaw)     lugar · k.anima(dt, v, olha, treme)   inclinação, rodas, volante e piloto
import * as THREE from 'three';
import { Boneco } from '../boneco.js';
import { capacete } from '../coisas.js';
import { Monta, curva, letra, materiais, pintada, veste } from '../monta.js';
import { KART } from '../veiculo.js';

const EF = KART.a, ET = -KART.b, RF = 0.13, RT = 0.142, ZF = 0.505, ZT = 0.55; // eixos, raios das rodas e onde cada uma fica
// Volante: centro, para onde ele olha (n) e o "alto" dele (a). A pose do piloto (menu.js, kart) usa os mesmos.
export const VOLANTE = { c: [0.03, 0.555, 0], n: [-0.55, 0.835, 0], a: [0.835, 0.55, 0], r: 0.148 };
export const QUADRIL = [-0.25, 0.225];
export const RODAS = [[EF, -ZF], [EF, ZF], [ET, -ZT], [ET, ZT]]; // [à frente, à direita] de cada uma

// Seção arredondada: em x constante (y, z) ou em z constante (x, y). p: 2 é elipse, mais é caixa.
const pot = (v, p) => Math.sign(v) * Math.abs(v) ** (2 / p);
const secX = (x, cy, cz, hy, hz, p = 3.4, n = 24) => Array.from({ length: n }, (_, i) => { const a = (i / n) * 2 * Math.PI; return [x, cy + hy * pot(Math.sin(a), p), cz + hz * pot(Math.cos(a), p)]; });
const secZ = (z, cx, cy, hx, hy, p = 3, n = 20) => Array.from({ length: n }, (_, i) => { const a = (i / n) * 2 * Math.PI; return [cx + hx * pot(Math.cos(a), p), cy + hy * pot(Math.sin(a), p), z]; });

const PRETO = 0x14161a, FERRO = 0x3b4048, CINZA = 0x9aa1a9;

function corpo() {
  const m = new Monta();
  // Chassi de tubo, assoalho e travessas.
  m.tinta(FERRO, 'metal');
  for (const s of [-1, 1]) m.tubo(curva([[-0.66, 0.1, s * 0.27], [-0.34, 0.07, s * 0.31], [0.12, 0.062, s * 0.3], [0.46, 0.062, s * 0.21], [0.84, 0.085, s * 0.17]], 5), 0.016);
  for (const [x, z, y] of [[-0.64, 0.27, 0.1], [-0.2, 0.31, 0.066], [0.2, 0.28, 0.062], [0.62, 0.18, 0.07], [0.84, 0.17, 0.085]]) m.tubo([[x, y, -z], [x, y, z]], 0.015);
  for (const s of [-1, 1]) { m.tubo([[0.5, 0.062, s * 0.2], [EF, 0.12, s * 0.4]], 0.017); m.caixa(0.05, 0.11, 0.05, EF, RF, s * 0.41, { r: 0.01 }); m.tubo([[0.32, 0.12, s * 0.02], [EF - 0.09, 0.115, s * 0.37]], 0.008, { lados: 6 }); }
  m.tubo([[ET, RT, -ZT + 0.06], [ET, RT, ZT - 0.06]], 0.022, { lados: 12 }); for (const z of [-0.3, 0.3]) m.caixa(0.09, 0.09, 0.035, ET, RT - 0.01, z, { r: 0.012 });
  m.tinta(0x565c65, 'metal').caixa(0.66, 0.006, 0.4, 0.5, 0.052, 0);
  // Disco do freio e coroa da corrente.
  m.em(ET, RT, -0.19, () => m.tinta(0xb9bec4, 'metal').torno([[0.03, -0.004], [0.088, -0.004], [0.088, 0.004], [0.03, 0.004]], { eixo: 'z', lados: 28 })); m.em(ET, RT, 0.24, () => m.tinta(0x8d7a45, 'metal').torno([[0.03, -0.004], [0.075, -0.004], [0.075, 0.004], [0.03, 0.004]], { eixo: 'z', lados: 20 }));
  // Laterais: casco de plástico com o alto na outra cor e o número colado na curva dele.
  const LADO = [[-0.335, 0.145, 0.545, 0.035, 0.05], [-0.325, 0.146, 0.548, 0.06, 0.078], [-0.29, 0.147, 0.551, 0.08, 0.1], [-0.2, 0.15, 0.556, 0.092, 0.112], [-0.05, 0.15, 0.558, 0.097, 0.117], [0.1, 0.15, 0.56, 0.098, 0.118], [0.25, 0.147, 0.553, 0.093, 0.11], [0.35, 0.143, 0.54, 0.082, 0.095], [0.41, 0.14, 0.53, 0.068, 0.078], [0.435, 0.138, 0.524, 0.045, 0.052]], CLARO = [0xffffff, 'detalhe'];
  for (const s of [-1, 1]) {
    m.tinta(0xffffff, 'pintura').loft(LADO.map(([x, y, z, hy, hz]) => secX(x, y, s * z, hy, hz, 3.4, 32)), { vinco: 50, pinta: (i, j) => (j >= 5 && j <= 10 && i > 1 && i < 7 ? CLARO : null) });
    m.tinta(FERRO, 'metal'); for (const x of [-0.16, 0.24]) m.tubo([[x, 0.07, s * 0.29], [x, 0.11, s * 0.5]], 0.013, { lados: 6 });
    const P = [], U = [], n = 5, no = (i, j) => { const x = -0.2 + 0.24 * (i / n), y = 0.092 + 0.112 * (j / n), q = LADO.findIndex((l) => l[0] >= x - 1e-9), a = LADO[Math.max(0, q - 1)], b = LADO[q], f = q ? (x - a[0]) / (b[0] - a[0]) : 0, em = (c) => a[c] + (b[c] - a[c]) * f; return [x, y, s * (em(2) + em(4) * (1 - Math.abs((y - em(1)) / em(3)) ** 3.4) ** (1 / 3.4) + 0.0016)]; };
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]]; for (const k of s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) { P.push(...no(...q[k])); const [a, b] = q[k]; U.push(s > 0 ? a / n : 1 - a / n, 0.02 + 0.96 * (b / n)); } }
    m.tinta(0xffffff, 'numero').solta(P, { fechada: false, U, vinco: 60 });
  }
  // Bico: atravessa a frente e dobra para trás nas pontas; o painel com o número por cima.
  const bico = [-0.63, -0.622, -0.6, -0.55, -0.45, -0.34, -0.17, 0, 0.17, 0.34, 0.45, 0.55, 0.6, 0.622, 0.63];
  m.tinta(0xffffff, 'pintura').loft(bico.map((z) => { const u = Math.abs(z) / 0.63, f = Math.sqrt(Math.max(0.05, 1 - u ** 9)); return secZ(z, 0.955 - 0.16 * u ** 2.6, 0.125 + 0.01 * u, 0.1 * f * (1 - 0.18 * u), 0.078 * f, 3, 32); }), { vinco: 50, pinta: (i, j) => (j >= 5 && j <= 10 && i > 3 && i < 10 ? CLARO : null) });
  const painel = (t, h, e) => { const x = 0.835 - 0.235 * t - 0.06 * t * t, y = 0.2 + 0.315 * t; return Array.from({ length: 13 }, (_, i) => { const u = i / 6 - 1; return [x - 0.035 * u * u + e * 0.8, y + e * 0.58, u * h]; }); };
  const anelP = (t, h, e = 0.011) => [...painel(t, h, e), ...painel(t, h, -e).reverse()];
  m.tinta(0xffffff, 'pintura').loft([[0, 0.1], [0.08, 0.118], [0.5, 0.125], [0.88, 0.112], [0.96, 0.098], [0.985, 0.086, 0.007], [0.995, 0.078, 0.0008]].map((q) => anelP(...q)), { vinco: 55 });
  { // número colado na curva do painel
    const P = [], U = [], n = 6, no = (i, j) => { const u = (i / n - 0.5) * 2, t = 0.16 + 0.66 * (j / n), x = 0.835 - 0.235 * t - 0.06 * t * t, y = 0.2 + 0.315 * t; return [x - 0.035 * (u * 0.8) ** 2 + 0.0106, y + 0.0078, u * 0.1]; };
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const uv = (a, b) => [1 - a / n, b / n * 0.98 + 0.01]; const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]]; for (const k of [0, 2, 1, 0, 3, 2]) { P.push(...no(...q[k])); U.push(...uv(...q[k])); } } m.tinta(0xffffff, 'numero').solta(P, { fechada: false, U, vinco: 60 });
  }
  // Para-choque de trás: barra preta com as pontas na cor do kart, a placa do número no meio e o
  // tubo que o segura. É o que se vê a corrida inteira.
  const atras = [-0.63, -0.624, -0.605, -0.56, -0.47, -0.4, -0.2, 0, 0.2, 0.4, 0.47, 0.56, 0.605, 0.624, 0.63];
  m.tinta(PRETO, 'plastico').loft(atras.map((z) => { const u = Math.abs(z) / 0.63, f = Math.sqrt(Math.max(0.06, 1 - u ** 9)); return secZ(z, -0.755 + 0.045 * u ** 3, 0.172, 0.04 * f, 0.066 * f, 3.4); }), { vinco: 50, pinta: (i) => (i < 4 || i > 9 ? [0xffffff, 'pintura'] : null) });
  m.tinta(PRETO, 'plastico').caixa(0.016, 0.15, 0.2, -0.8, 0.2, 0, { r: 0.007 }); m.tinta(0xffffff, 'numero').adesivo([-0.8092, 0.268, -0.09], [-0.8092, 0.268, 0.09], [-0.8092, 0.132, 0.09], [-0.8092, 0.132, -0.09], [0, 0, 1, 1]);
  m.tinta(0xb92c1f, 'plastico'); for (const z of [-0.33, 0.33]) m.caixa(0.012, 0.03, 0.13, -0.796, 0.178, z, { r: 0.004 }); m.tinta(FERRO, 'metal'); for (const z of [-0.27, 0.27]) m.tubo([[-0.64, 0.1, z], [-0.74, 0.16, z]], 0.014);
  // Banco: concha com abas.
  const T = [[0.1, 0.12, 0.13, 0.004], [0.07, 0.104, 0.17, 0.014], [-0.02, 0.08, 0.205, 0.05], [-0.16, 0.066, 0.23, 0.12], [-0.31, 0.072, 0.244, 0.19], [-0.41, 0.148, 0.246, 0.215], [-0.45, 0.285, 0.234, 0.19], [-0.47, 0.42, 0.212, 0.13], [-0.482, 0.53, 0.182, 0.07], [-0.5, 0.6, 0.15, 0.03], [-0.512, 0.645, 0.11, 0.01], [-0.517, 0.665, 0.06, 0.002]];
  const fio = curva(T.map(([x, y]) => [x, y, 0]), 4), larg = (i, c) => { const u = i / 4, a = Math.min(T.length - 2, Math.floor(u)), f = u - a; return T[a][c] * (1 - f) + T[a + 1][c] * f; };
  const casca = fio.map(([x, y], i) => { const p = fio[Math.max(0, i - 1)], q = fio[Math.min(fio.length - 1, i + 1)], l = Math.hypot(q[0] - p[0], q[1] - p[1]), nx = (q[1] - p[1]) / l, ny = -(q[0] - p[0]) / l, w = larg(i, 2), h = larg(i, 3), L = (v, e) => { const aba = h * Math.max(0, (Math.abs(v) - 0.3) / 0.7) ** 2; return [x + nx * (aba + e), y + ny * (aba + e), v * w * (1 + 0.1 * Math.abs(v))]; }, V = Array.from({ length: 21 }, (_, k) => k / 10 - 1); return [...V.map((v) => L(v, 0)), ...V.reverse().map((v) => L(v, -0.014))]; });
  m.tinta(0x20242b, 'plastico').loft(casca, { vinco: 50 });
  m.tinta(0xffffff, 'detalhe').loft(casca.slice(20, 34).map((A) => { const c = A.slice(6, 15), b = A.slice(27, 36); return [...c.map(([x, y, z]) => [x + 0.004, y + 0.002, z]), ...b.map(([x, y, z]) => [x + 0.008, y + 0.002, z])]; }), { vinco: 50 });
  { // o mesmo número nas costas do banco, seguindo a concha
    const P = [], U = [], i0 = 25, i1 = 36, k0 = 6, k1 = 14, no = (i, k) => casca[i][21 + 20 - k].map((v, e) => (e === 0 ? v - 0.0025 : v)), uv = (i, k) => [(k - k0) / (k1 - k0), (i - i0) / (i1 - i0)];
    for (let i = i0; i < i1; i++) for (let k = k0; k < k1; k++) for (const [a, b] of [[i, k], [i, k + 1], [i + 1, k + 1], [i, k], [i + 1, k + 1], [i + 1, k]]) { P.push(...no(a, b)); U.push(...uv(a, b)); }
    m.tinta(0xffffff, 'numero').solta(P, { fechada: false, U, vinco: 60 });
  }
  // Motor à direita do banco: bloco, aletas, filtro de ar, partida e escapamento.
  m.tinta(0x2b2e34, 'metal').caixa(0.24, 0.13, 0.17, -0.16, 0.145, 0.355, { r: 0.02 }); for (let i = 0; i < 6; i++) m.tinta(0x8f969e, 'metal').caixa(0.17 - i * 0.004, 0.007, 0.15, -0.13, 0.222 + i * 0.017, 0.35, { r: 0.003, k: 1 });
  m.tinta(0xc33a2c, 'pintura').caixa(0.14, 0.035, 0.13, -0.13, 0.338, 0.35, { r: 0.014 }); m.em(-0.29, 0.25, 0.35, () => m.tinta(PRETO, 'fosco').torno([[0.03, -0.05], [0.045, -0.045], [0.045, 0.045], [0.03, 0.05]], { eixo: 'z', lados: 18 })); m.em(-0.12, 0.15, 0.448, () => m.tinta(0xd9dde0, 'metal').torno([[0.02, -0.01], [0.055, -0.01], [0.055, 0.006], [0.03, 0.014]], { eixo: 'z', lados: 20 }));
  m.tinta(0xa9aeb4, 'metal').tubo(curva([[-0.05, 0.25, 0.34], [0.02, 0.24, 0.34], [0.03, 0.17, 0.35], [-0.1, 0.1, 0.42], [-0.36, 0.1, 0.38], [-0.56, 0.19, 0.3], [-0.7, 0.2, 0.3]], 5), (u) => (u < 0.55 ? 0.018 : u < 0.62 ? 0.018 + (u - 0.55) * 0.3 : u < 0.9 ? 0.038 : 0.02), { lados: 12 });
  // Tanque e bateria do outro lado.
  m.tinta(0xe9e4d2, 'plastico').caixa(0.24, 0.14, 0.13, -0.1, 0.15, -0.35, { r: 0.025 }); m.em(-0.05, 0.225, -0.35, () => m.tinta(0xc33a2c, 'plastico').torno([[0.0, 0.028], [0.022, 0.028], [0.026, 0.0], [0.0, 0.0]], { lados: 16 }));
  // Pedais e a coluna do volante.
  for (const s of [-1, 1]) { m.tinta(0xb7bcc2, 'metal').tubo([[0.7, 0.07, s * 0.15], [0.735, 0.2, s * 0.15]], 0.008, { lados: 6 }); m.caixa(0.016, 0.09, 0.07, 0.728, 0.2, s * 0.15, { r: 0.006, rz: -0.25 }); }
  const [cx, cy] = VOLANTE.c, [nx, ny] = VOLANTE.n; m.tinta(0x6d747d, 'metal').tubo([[cx - nx * 0.02, cy - ny * 0.02, 0], [cx - nx * 0.53, cy - ny * 0.53, 0]], 0.011); m.tubo([[0.2, 0.062, -0.12], [0.17, 0.32, 0]], 0.009, { lados: 6 }); m.tubo([[0.2, 0.062, 0.12], [0.17, 0.32, 0]], 0.009, { lados: 6 });
  return m.geometrias();
}

// O volante gira em volta do y dele (a direção VOLANTE.n); x é o alto.
function volante() {
  const m = new Monta(), R = VOLANTE.r, aro = Array.from({ length: 36 }, (_, i) => { const a = (i / 36) * 2 * Math.PI, c = Math.cos(a), k = c > 0.86 ? 0.86 / c : 1; return [c * R * k, 0, Math.sin(a) * R * k]; });
  m.tinta(PRETO, 'fosco').tubo(aro, 0.0155, { lados: 10, fecha: true }); m.tinta(0xaab0b7, 'metal'); for (const a of [Math.PI, 1.35, -1.35]) m.tubo([[0, -0.012, 0], [Math.cos(a) * R * 0.96, 0, Math.sin(a) * R * 0.96]], 0.008, { lados: 6 });
  m.tinta(0xffffff, 'detalhe').torno([[0, 0.012], [0.036, 0.008], [0.04, -0.014], [0, -0.016]], { lados: 20 }); return m.geometrias();
}
function roda(R, w) {
  const m = new Monta(), h = w / 2, r = R * 0.52;
  m.tinta(0x1a1b1e, 'borracha').torno([[r, -h * 0.84], [r + 0.012, -h], [R * 0.86, -h], [R * 0.965, -h * 0.92], [R, -h * 0.74], [R, h * 0.74], [R * 0.965, h * 0.92], [R * 0.86, h], [r + 0.012, h], [r, h * 0.84]], { eixo: 'z', lados: 32, vinco: 30 });
  m.tinta(0xd6d9dc, 'metal').torno([[r + 0.003, -h * 0.86], [r - 0.008, -h * 0.8], [r - 0.012, -h * 0.35], [0.03, -h * 0.28], [0.026, -h * 0.6], [0, -h * 0.6]], { eixo: 'z', lados: 24, fechada: false }); m.torno([[0, h * 0.6], [0.026, h * 0.6], [0.03, h * 0.28], [r - 0.012, h * 0.35], [r - 0.008, h * 0.8], [r + 0.003, h * 0.86]], { eixo: 'z', lados: 24, fechada: false });
  // Marcas na lateral do pneu: sem elas não se vê a roda girar.
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) for (let k = 0; k < 7; k++) { const a = i * Math.PI + k * 0.13; m.em(Math.cos(a) * R * 0.74, Math.sin(a) * R * 0.74, s * h, () => m.tinta(0xf2c21c, 'fosco').caixa(R * 0.13, R * 0.06, 0.003), { rz: a }); }
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const a = (i / 3) * 2 * Math.PI + 0.4; m.em(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, s * h * 0.4, () => m.tinta(PRETO, 'fosco').torno([[0, 0.004], [r * 0.2, 0.004], [r * 0.2, -0.004], [0, -0.004]], { eixo: 'z', lados: 10 })); }
  return m.geometrias();
}

let G = null;
const geos = () => G || (G = { corpo: corpo(), volante: volante(), rf: roda(RF, 0.13), rt: roda(RT, 0.2), casco: capacete().geometrias() });

let comuns = null; // materiais que todos os karts dividem
export class Kart3D {
  constructor(cena, { cor = 0xd8412f, cor2 = 0xf4f1e6, numero = 7, piloto = null, id = 940, hero = 0, fantasma = false } = {}) {
    const g = geos(), base = comuns || (comuns = materiais()); this.cena = cena; this.fantasma = fantasma;
    this.mats = { ...base, pintura: base.pintura.clone(), detalhe: base.pintura.clone(), numero: base.plastico.clone() }; this.mats.pintura.color.set(cor); this.mats.detalhe.color.set(cor2);
    this.mats.numero.map = pintada(256, 256, (c, w, h) => { c.fillStyle = '#f6f3e8'; c.fillRect(0, 0, w, h); letra(c, String(numero), w / 2, h / 2, w * 0.82, h * 0.98, '#14171c'); });
    if (fantasma) { const m = new THREE.MeshBasicMaterial({ color: fantasma === true ? 0x9fd0ff : new THREE.Color(fantasma).lerp(new THREE.Color(0xffffff), 0.35), transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending }); for (const k in this.mats) this.mats[k] = m; }
    const o = { sombra: !fantasma, recebe: !fantasma }, raiz = this.raiz = new THREE.Group(); this.caixa = new THREE.Group(); raiz.add(this.caixa); this.caixa.add(veste(g.corpo, this.mats, o));
    this.vol = new THREE.Group(); this.vol.position.set(...VOLANTE.c); this.vol.rotation.z = Math.atan2(VOLANTE.a[1], VOLANTE.a[0]); this.giro = veste(g.volante, this.mats, o); this.vol.add(this.giro); this.caixa.add(this.vol);
    this.rodas = [[EF, RF, -ZF, g.rf], [EF, RF, ZF, g.rf], [ET, RT, -ZT, g.rt], [ET, RT, ZT, g.rt]].map(([x, y, z, q]) => { const e = new THREE.Group(), r = veste(q, this.mats, o); e.position.set(x, y, z); e.add(r); raiz.add(e); return { e, r }; });
    cena.add(raiz); this.pend = 0; this.arfa = 0; if (piloto) this.senta(piloto, id, hero);
  }

  // Quem dirige, de roupa de rua e capacete. (O banco segura o vento: sem o abrigo, a barra da camisa sai por trás dele.)
  senta(q, id, hero) { this.boneco = new Boneco(this.cena, q, { id, hero, pose: 'kart', abrigo: 0.88, casco: { geos: geos().casco, mats: this.mats } }); this.boneco.p.menuKart = this.gesto = { vira: 0, gas: 0, freio: 0, lado: 0, frente: 0, olha: 0 }; this.view = this.boneco.view; }

  poe(x, z, yaw) {
    this.raiz.position.set(x, 0, z); this.raiz.rotation.y = -yaw; if (this.boneco) this.boneco.poe(x + Math.cos(yaw) * QUADRIL[0], z + Math.sin(yaw) * QUADRIL[0], yaw);
  }

  // v: o Veiculo dele · olha: para que lado a cabeça vai (rad) · treme: 1 na zebra, 2 na grama
  anima(dt, v, olha = 0, treme = 0) {
    const k = (n, a, r) => { this[n] += (a - this[n]) * (1 - Math.exp(-r * dt)); }; k('pend', Math.max(-1, Math.min(1, v.ay / 12)), 9); k('arfa', Math.max(-1, Math.min(1, v.ax / 9)), 8);
    const t = (this.t = (this.t || 0) + dt) * 60, m = 0.0007 + 0.0055 * treme; this.caixa.position.y = m * Math.sin(t * 1.7); this.caixa.rotation.set(this.pend * 0.022 + m * 0.9 * Math.sin(t * 1.1), 0, this.arfa * 0.016 + m * 0.7 * Math.sin(t * 1.3 + 1)); this.rodas.forEach(({ e, r }, i) => { if (i < 2) e.rotation.y = -v.d; r.rotation.z = -(i < 2 ? v.roda / RF : v.tras / RT); });
    const vira = v.d / v.T.trava; this.giro.rotation.y = -vira * 1.9; if (!this.boneco) return;
    const G = this.gesto; G.vira = vira * 1.9; G.gas = v.acelera ?? v.gas; G.freio = v.freio; G.lado = this.pend; G.frente = this.arfa; G.olha = olha;
    this.boneco.anda(dt);
  }
  dispose() {
    this.cena.remove(this.raiz); if (this.boneco) this.boneco.dispose();
    const m = this.mats; if (this.fantasma) { m.pintura.dispose(); return; } m.numero.map.dispose(); for (const n of ['pintura', 'detalhe', 'numero']) m[n].dispose();
  }
}
// Devolve à placa as malhas e os materiais que os karts dividem.
export function soltaKarts() { if (G) for (const k in G) for (const g of G[k].values()) g.dispose(); G = null; if (comuns) for (const k in comuns) comuns[k].dispose(); comuns = null; }

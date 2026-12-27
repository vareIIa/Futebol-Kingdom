// Pintura da roupa de rua: cor no canvas do boneco (o mesmo da camisa de jogo) e, ao lado, uma
// folha de relevo, aspereza e material (pano, pele, metal). Tudo se mede em milímetros sobre
// cada peça; costura, sianinha e nervura são desenhadas nas duas de uma vez. Desenhos próprios.
import * as THREE from 'three';
import { hex, lum, shade } from '../../../../data/crests.js';
import { SIZE } from '../atlas.js';
import { clamp, lerp, smooth } from '../geo.js';
import { lapelaFora } from './cima.js';
import { BAIXO, BRACO, CALCA, CIMA, RUA, TRONCO, abre, botaoDe, colo, coluna } from './moldes.js';
import { pintaCabeca } from './pinturacabeca.js';

const PX = 1024, ALTO = 40; // lado da folha de relevo; níveis por milímetro
// q: altura (mm), aspereza e material (0 metal, 0,5 pano, 1 pele).
export const Q = (h = 0, asp = 0.86, mat = 0.5) => `rgb(${128 + h * ALTO},${asp * 255},${mat * 255})`;
export const sombra = (a) => `rgba(0,0,0,${a})`, luz = (a) => `rgba(255,255,255,${a})`;
// Linha do pesponto: um tom abaixo do pano; no pano escuro, um acima.
export const tomDe = (c) => shade(c, lum(c) < 0.10 ? 1.22 : 0.72);
const css = (c) => (typeof c === 'number' ? hex(c) : c);
const sorteio = (s) => () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };

let folha = null; // (uma só: cada repintura sai dela para a textura do boneco)
const papel = () => { if (!folha) { const c = document.createElement('canvas'); c.width = c.height = PX; folha = c.getContext('2d', { willReadFrequently: true }); } return folha; };

class Mesa {
  constructor(g, escala) { this.l = [[g, escala], [papel(), PX / SIZE]]; this.medidas = []; }
  // Desenha dentro de um lugar da folha, em mm: (0, 0) em cima à esquerda, L×A.
  em(ret, L, A, f) {
    for (const [g, k] of this.l) { g.save(); g.setTransform(k, 0, 0, k, 0, 0); g.beginPath(); g.rect(...ret); g.clip(); g.translate(ret[0] + 1.5, ret[1] + 1.5); g.scale((ret[2] - 3) / L, (ret[3] - 3) / A); }
    this.L = L; this.A = A; f(this); for (const [g] of this.l) g.restore();
    this.medidas.push([ret, L, A]);
  }
  // O que cruza a emenda do tubo aparece dos dois lados.
  recorta(P, f) { for (const [g] of this.l) { g.save(); this.caminho(g, P, true); g.clip(); } f(); for (const [g] of this.l) g.restore(); }
  volta(f) { for (const o of [-this.L, 0, this.L]) { for (const [g] of this.l) { g.save(); g.translate(o, 0); } f(); for (const [g] of this.l) g.restore(); } }
  com(cor, q, f) { [cor, q].forEach((c, i) => { if (c == null) return; const g = this.l[i][0]; g.fillStyle = g.strokeStyle = css(c); f(g); }); }
  tudo(cor, q) { this.caixa(-60, -60, this.L + 120, this.A + 120, cor, q); }
  caixa(x, y, w, h, cor, q) { this.com(cor, q, (g) => g.fillRect(x, y, w, h)); }
  caminho(g, P, fecha, curva) {
    g.beginPath(); g.moveTo(...P[0]);
    for (let i = 1; i < P.length; i++) { const a = P[i], b = P[i + 1]; if (curva && b) g.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); else g.lineTo(...a); }
    if (fecha) g.closePath();
  }
  area(P, cor, q, curva) { this.com(cor, q, (g) => { this.caminho(g, P, true, curva); g.fill(); }); }
  risco(P, w, cor, q, { curva = false, traco = null } = {}) { this.com(cor, q, (g) => { this.caminho(g, P, false, curva); g.lineWidth = w; g.lineCap = traco ? 'butt' : 'round'; g.lineJoin = 'round'; g.setLineDash(traco || []); g.stroke(); g.setLineDash([]); }); }
  ponto(x, y, a, b, cor, q) { this.com(cor, q, (g) => { g.beginPath(); g.ellipse(x, y, a, b, 0, 0, 6.2832); g.fill(); }); }
  // Mancha macia (gasto, vinco, sombra).
  mancha(x, y, a, b, cor, forca) { const [g] = this.l[0], n = parseInt(css(cor).slice(1), 16), t = (k) => `rgba(${n >> 16},${n >> 8 & 255},${n & 255},${k})`; g.save(); g.translate(x, y); g.scale(a, b); const r = g.createRadialGradient(0, 0, 0, 0, 0, 1); r.addColorStop(0, t(forca)); r.addColorStop(0.5, t(forca * 0.62)); r.addColorStop(1, t(0)); g.fillStyle = r; g.fillRect(-1, -1, 2, 2); g.restore(); }
  // Pesponto: a linha afunda o pano e salta por cima dele. h: altura do pano ali.
  costura(P, linha, { curva = true, h = 0, w = 1.3, traco = [3.6, 1.5] } = {}) { this.risco(P, 3.4, sombra(0.16), Q(h - 0.45), { curva }); this.risco(P, w, linha, Q(h + 0.35, 0.7), { curva, traco }); }
  // Emenda de duas partes: um sulco fino.
  emenda(P, { curva = true, h = 0, forca = 0.42 } = {}) { this.risco(P, 5, sombra(0.10), Q(h - 0.15), { curva }); this.risco(P, 1.5, sombra(forca), Q(h - 0.8), { curva }); }
  // Peça costurada por cima, com a sombra da beirada.
  peca(P, cor, h, asp, curva) { this.risco([...P, P[0]], 5, sombra(0.20), Q(-0.1), { curva }); this.area(P, cor, Q(h, asp), curva); }
  canelado(x, y, w, h, passo, cor, alto = 0.55) {
    this.caixa(x, y, w, h, cor, Q(-alto / 2, 0.92)); const e = shade(cor, lum(cor) < 0.06 ? 0.55 : 0.80), c = shade(cor, 1.07);
    for (let a = x; a < x + w; a += passo) { this.caixa(a, y, passo * 0.40, h, e, null); this.caixa(a + passo * 0.42, y, passo * 0.5, h, c, Q(alto, 0.9)); }
  }
}

// ---------- tecidos ----------
function mescla(p, cor, forca, semente) { // fio de moletom e de lã: pontinhos mais claros e escuros
  const r = sorteio(semente), n = p.L * p.A / 18; p.tudo(cor, Q(0, 0.93));
  for (let i = 0; i < n; i++) p.caixa(r() * p.L, r() * p.A, 0.8 + r() * 0.6, 0.9 + r() * 1.8, (r() < 0.5 ? sombra : luz)(forca * (0.4 + r())), null);
}
function jeans(p, cor, semente) { // fio em pé, desigual, com a trama clara por baixo
  const r = sorteio(semente), n = p.L * p.A / 18; p.tudo(cor, Q(0, 0.90));
  for (let i = 0; i < n; i++) { const c = 8 + r() * r() * 90; p.caixa(r() * p.L, r() * (p.A + 40) - 40, 0.6 + r() * 0.4, c * 0.42, (r() < 0.5 ? luz : sombra)(0.03 + 0.06 * r()), null); }
}
function couro(p, cor, semente) {
  const r = sorteio(semente), n = p.L * p.A / 60; p.tudo(cor, Q(0, 0.36));
  for (let i = 0; i < n / 14; i++) p.mancha(r() * p.L, r() * p.A, 14 + r() * 40, 10 + r() * 26, r() < 0.6 ? 0x000000 : 0xffffff, 0.05);
  for (let i = 0; i < n; i++) { const x = r() * p.L, y = r() * p.A, a = 1.6 + r() * 2.6; p.ponto(x, y, a, a * (0.6 + r() * 0.5), null, Q(0.10 + r() * 0.16, 0.32 + r() * 0.12)); }
}
// Cor viva em camisa social é cetim.
const cetim = (c) => { const v = [c >> 16, c >> 8 & 255, c & 255], m = Math.max(...v); return m > 120 && Math.min(...v) < m * 0.35; };
const liso = (p, cor, asp = 0.86) => p.tudo(cor, Q(0, asp));
function flanela(p, a, b, ex, ey, x0 = 0) { // xadrez: faixas que se cruzam, com fio claro no meio
  p.tudo(a, Q(0, 0.94)); const n = parseInt(hex(b).slice(1), 16), t = (k) => `rgba(${n >> 16},${n >> 8 & 255},${n & 255},${k})`, claro = lum(b) > lum(a) ? shade(a, 0.45) : 0xf3ead6;
  for (let x = x0 - ex; x < p.L + ex; x += ex) { p.caixa(x, -5, ex * 0.40, p.A + 10, t(0.56), null); p.caixa(x + ex * 0.68, -5, 2.2, p.A + 10, claro, null); }
  for (let y = -ey; y < p.A + ey; y += ey) { p.caixa(-60, y, p.L + 120, ey * 0.40, t(0.56), null); p.caixa(-60, y + ey * 0.68, p.L + 120, 2.2, claro, null); }
  const r = sorteio(9); for (let i = 0; i < p.L * p.A / 160; i++) p.caixa(r() * p.L, r() * p.A, 5 + r() * 9, 0.9, (r() < 0.5 ? sombra : luz)(0.07), null);
}

// ---------- estampas da camiseta ----------
const ESTAMPA = {
  raio(p, F, a, b) {
    const R = [[0.030, 1.415], [-0.062, 1.272], [-0.010, 1.284], [-0.052, 1.150], [0.070, 1.318], [0.014, 1.306], [0.066, 1.408]], P = (k, d) => R.map(([z, h]) => F(z * k + d, (h - 1.29) * k + 1.29 - d));
    p.area(P(1.0, -0.008), shade(b, 0.55), Q(0.12, 0.55)); p.area(P(1, 0), b, Q(0.2, 0.5));
  },
  bola(p, F, a, b) {
    const c = [0, 1.285], r = 0.088, em = (x, y) => F(c[0] + x * r, c[1] + y * r), volta = (n, k, g = 0) => Array.from({ length: n }, (_, i) => em(k * Math.cos(g + 6.2832 * i / n), k * Math.sin(g + 6.2832 * i / n)));
    p.area(volta(40, 1), b, Q(0.2, 0.5)); p.area(volta(5, 0.34, 1.5708), a, Q(0.05, 0.6));
    for (let i = 0; i < 5; i++) { const g = 1.5708 + 6.2832 * i / 5, x = Math.cos(g), y = Math.sin(g), at = (k, d) => em(k * Math.cos(g + d), k * Math.sin(g + d)); p.risco([em(0.34 * x, 0.34 * y), at(0.66, 0)], 3.4, a, null); p.area([at(0.70, 0), at(0.80, 0.24), at(1.02, 0.20), at(1.02, -0.20), at(0.80, -0.24)], a, Q(0.05, 0.6)); p.risco([at(0.80, 0.24), at(0.78, 0.63), at(0.80, 1.017)], 3.4, a, null); }
    for (const [z, l] of [[1.36, 0.10], [1.42, 0.075]]) for (const k of [0, 1]) p.risco([em(-z - k * 0.25, -0.35 + k * 0.42), em(-z - k * 0.25 - l * 8, -0.35 + k * 0.42)], 5, b, Q(0.15, 0.5));
    p.risco(volta(41, 0.97, 6.2832 / 41), 5, b, Q(0.2, 0.5));
  },
  onda(p, F, a, b) {
    p.area(Array.from({ length: 30 }, (_, i) => F(0.030 + 0.040 * Math.cos(i * 0.2094), 1.352 + 0.040 * Math.sin(i * 0.2094))), b, Q(0.2, 0.5));
    for (let k = 0; k < 4; k++) { const L = [], U = []; for (let i = 0; i <= 26; i++) { const z = lerp(-0.105, 0.105, i / 26), h = 1.318 - k * 0.036 + 0.013 * Math.sin(i * 0.72 + k * 0.9), e = 0.0095 * Math.sin(Math.PI * i / 26); U.push(F(z, h + e)); L.unshift(F(z, h - e)); } p.area([...U, ...L], b, Q(0.2, 0.5)); }
  },
};

// ---------- peças de cima ----------
// F(z, h) e B(z, h): ponto da frente e das costas a z metros do meio (z > 0: lado direito dele).
function tronco(p, L, V) {
  const { tipo, cor, cor2, arte } = V.cima, M = CIMA[tipo], Y = (h) => (TRONCO.y1 - h) * 1000, F = (z, h) => [coluna(M.T, h, z) * 1000, Y(h)], B = (z, h) => [coluna(M.T, h, z, true) * 1000, Y(h)];
  const fila = (h0, h1, f, n = 24) => Array.from({ length: n + 1 }, (_, i) => f(lerp(h0, h1, i / n))), barra = (sobe) => Array.from({ length: 61 }, (_, i) => [i / 60 * 1000, Y(M.barra(i / 60) + sobe)]);
  const meio = (h0, h1, z = 0) => fila(h0, h1, (h) => F(z, h)), escuro = lum(cor) < 0.10, tom = tomDe(cor), topo = botaoDe(tipo);
  // Carcela: a tira dos botões, um lado por cima do outro.
  const carcela = (h0, h1, larg, linha) => { p.risco(meio(h0, h1, larg), 5, sombra(0.16), Q(-0.2)); p.risco(meio(h0, h1, larg), 1.4, sombra(0.40), Q(-0.8)); for (const z of [larg - 0.004, -larg + 0.004]) p.costura(meio(h0, h1, z), linha, { h: 0.15, w: 1 }); };
  // Pescoço à mostra da linha da gola para cima; com o peito aberto, só dentro da abertura. Dos
  // lados e atrás ela sobe: no porte forte o ombro passa da altura da gola e mostraria pele por fora.
  const linha = Array.from({ length: 81 }, (_, i) => { const h = colo(tipo, i / 80); return [i * 12.5, Y(h + 0.001 + 0.014 * smooth(1.533, 1.544, h))]; }), pele = () => { p.risco(linha, 7, sombra(0.20), null); p.area([...linha, [1060, -60], [-60, -60]], 0xffffff, Q(-0.6, 0.5, 1)); };
  const V0 = topo < 1.545 ? [...fila(topo, 1.55, (h) => F(abre(tipo, h) + 0.002, h)), ...fila(1.55, topo, (h) => F(-abre(tipo, h) - 0.002, h))] : null;
  const peito = (f, inteiro) => { p.recorta(V0, () => { f(); if (!inteiro) pele(); }); for (const L of [V0.slice(0, 25), V0.slice(25)]) p.risco(L, 9, sombra(0.18), null); };
  const regata = () => { p.area(V0, 0xeceae3, Q(-0.8, 0.9)); const l = linha.map(([x, y]) => [x, y + 9]); p.risco(l, 17, 0xeceae3, Q(-0.3, 0.9)); p.risco(l.map(([x, y]) => [x, y + 8.5]), 1.4, sombra(0.22), Q(-0.9)); };
  // Lapela: sombra no pano rente à borda de fora, e o pesponto por dentro dela.
  const lapela = (ponta, linhaC) => { for (const s of [-1, 1]) { const L = (e) => [...fila(topo, ponta[1], (h) => F(s * (lapelaFora(tipo, ponta, h) + e), h), 40), F(s * (lapelaFora(tipo, ponta, ponta[1] + 0.007) + e), ponta[1] + 0.007 + e * 0.6)]; p.risco(L(0.004), 10, sombra(0.34), null); p.risco(L(-0.0015), 1.6, luz(0.10), null); p.costura(L(-0.007), linhaC, { curva: false, w: 0.8 }); } };

  if (tipo === 'camiseta') {
    liso(p, cor, 0.88);
    if (arte === 'listras') for (let y = 34; y < 760; y += 46) p.caixa(-60, y, 1120, 19, cor2, null);
    else if (arte === 'faixa') {
      p.caixa(-60, Y(1.352), 1120, 84, cor2, Q(0.12, 0.8)); p.caixa(-60, Y(1.246), 1120, 9, cor2, Q(0.12, 0.8));
      numero(p, String(L.num), ...B(0, 1.105), 190, cor2, shade(cor, 0.6));
    } else if (ESTAMPA[arte]) ESTAMPA[arte](p, F, cor, cor2);
    for (const e of [0.020, 0.0165]) p.costura(barra(e), tom, { curva: false, w: 0.9 });
  }
  if (tipo === 'polo') {
    liso(p, cor, 0.92); for (let y = 0; y < 760; y += 5) p.caixa(-60, y, 1120, 1.6, sombra(0.05), Q(0.10, 0.92));
    p.area([...meio(1.385, 1.52, 0.017), ...meio(1.52, 1.385, -0.017)], shade(cor, 1.05), Q(0.35, 0.9)); peito(() => p.area(V0, 0xffffff, Q(-0.8, 0.5, 1)), true);
    p.risco(meio(1.385, topo, 0.017), 1.5, sombra(0.35), Q(-0.6)); p.costura([F(0.017, 1.385), F(-0.017, 1.385), F(-0.017, 1.398), F(0.017, 1.398)], tom, { curva: false, h: 0.35 }); p.costura(meio(1.385, topo, -0.017), tom, { h: 0.35 });
    p.costura(barra(0.020), tom, { curva: false, w: 0.9 });
  }
  if (tipo === 'xadrez') {
    flanela(p, cor, cor2, 100, 84, 8); peito(regata); carcela(0.80, topo, 0.017, tom);
    const zs = [-0.142, -0.050], bx = [F(zs[0], 1.390), F(zs[1], 1.390), F(zs[1], 1.276), F((zs[0] + zs[1]) / 2, 1.264), F(zs[0], 1.276)];
    p.costura([...bx, bx[0]], tom, { curva: false }); p.emenda([F(zs[0], 1.362), F(-0.096, 1.348), F(zs[1], 1.362)], { curva: false, forca: 0.35 });
    p.emenda(fila(-0.17, 0.17, (z) => B(z, 1.415))); p.costura(barra(0.008), tom, { curva: false, w: 0.9 });
  }
  if (tipo === 'social') {
    liso(p, cor, cetim(cor) ? 0.42 : 0.72); carcela(0.80, 1.55, 0.016, shade(cor, escuro ? 1.2 : 0.82));
    p.emenda(fila(-0.17, 0.17, (z) => B(z, 1.418)), { forca: 0.22 }); for (const z of [-0.014, 0.014]) p.risco(fila(1.415, 1.0, (h) => B(z, h)), 3, sombra(0.08), Q(-0.35, 0.72)); p.costura(barra(0.008), shade(cor, 0.85), { curva: false, w: 0.8 });
  }
  if (tipo === 'moletom') {
    mescla(p, cor, 0.07, 21); p.canelado(-60, Y(0.956), 1120, 90, 7.1, cor); p.emenda([[-60, Y(0.957)], [1060, Y(0.957)]]);
    const bol = [...fila(0.968, 1.150, (h) => F(lerp(0.150, 0.092, clamp((h - 1.0135) / 0.1365, 0, 1)), h)), ...fila(1.150, 0.968, (h) => F(-lerp(0.150, 0.092, clamp((h - 1.0135) / 0.1365, 0, 1)), h))];
    for (const s of [-1, 1]) { const b = fila(1.022, 1.150, (h) => F(s * lerp(0.150, 0.092, (h - 1.0135) / 0.1365), h)); p.risco(b, 9, sombra(0.32), null); p.costura(b.map(([x, y]) => [x + s * 9, y]), tom, { w: 1 }); }
    p.risco([...bol, bol[0]], 3, sombra(0.25), null); p.costura(fila(-0.090, 0.090, (z) => F(z, 1.144)), tom, { w: 1 });
    for (const s of [-1, 1]) p.emenda(fila(1.32, 0.957, (h) => [s > 0 ? 3 : 503, Y(h)]), { forca: 0.2 });
  }
  if (tipo === 'college') {
    mescla(p, cor, 0.05, 31); p.canelado(-60, Y(0.956), 1120, 90, 6.2, cor); for (const h of [0.940, 0.922]) p.caixa(-60, Y(h), 1120, 7.5, cor2, null);
    p.emenda([[-60, Y(0.957)], [1060, Y(0.957)]]); p.emenda(meio(0.89, 1.55, 0.016), { forca: 0.55 }); p.costura(meio(0.957, 1.55, -0.014), tom, { w: 1 });
    for (const s of [-1, 1]) p.area([F(s * 0.150, 0.990), F(s * 0.133, 0.990), F(s * 0.099, 1.130), F(s * 0.116, 1.130)], cor2, Q(0.4, 0.45));
    letra(p, (typeof L.name === 'string' && L.name.trim()[0] || 'J').toUpperCase(), ...F(-0.088, 1.325), 92, cor2, cor);
  }
  if (tipo === 'jeans') {
    jeans(p, cor, 41); for (const s of [-1, 1]) { p.mancha(...F(s * 0.09, 1.28), 90, 110, 0xffffff, 0.12); p.mancha(...B(s * 0.10, 1.38), 90, 60, 0xffffff, 0.10); }
    peito(regata); const l = cor2;
    p.emenda([[-60, Y(0.946)], [1060, Y(0.946)]], { curva: false }); for (const h of [0.941, 0.911]) p.costura([[-60, Y(h)], [1060, Y(h)]], l, { curva: false });
    carcela(0.89, topo, 0.018, l);
    for (const s of [-1, 1]) {
      // Recorte do peito e pences que descem dos bolsos em V.
      p.emenda(fila(0.018, 0.19, (z) => F(s * z, 1.392))); p.costura(fila(0.018, 0.19, (z) => F(s * z, 1.396)), l);
      for (const [a, b] of [[0.062, 0.040], [0.130, 0.088]]) { const P = (d) => fila(1.340, 0.946, (h) => F(s * (lerp(b, a, (h - 0.946) / 0.394) + d), h)); p.emenda(P(0)); p.costura(P(0.0035), l); p.costura(P(-0.0035), l); }
      const t = [F(s * 0.050, 1.392), F(s * 0.050, 1.338), F(s * 0.096, 1.324), F(s * 0.142, 1.338), F(s * 0.142, 1.392)]; p.risco(t, 4, sombra(0.28), null); p.costura([F(s * 0.054, 1.390), F(s * 0.054, 1.342), F(s * 0.096, 1.329), F(s * 0.138, 1.342), F(s * 0.138, 1.390)], l, { curva: false, h: 0.2 });
      const c = (d) => fila(1.400, 0.946, (h) => B(s * (lerp(0.055, 0.115, (h - 0.946) / 0.454) + d), h)); p.emenda(c(0)); p.costura(c(0.0035), l);
      p.emenda(fila(1.32, 0.946, (h) => [s > 0 ? 0 : 500, Y(h)]), { forca: 0.3 });
    }
    p.emenda(fila(-0.19, 0.19, (z) => B(z, 1.400))); p.costura(fila(-0.19, 0.19, (z) => B(z, 1.404)), l);
  }
  if (tipo === 'couro') {
    couro(p, cor, 51); peito(regata); const g = shade(cor, escuro ? 1.28 : 0.62);
    p.emenda([[-60, Y(0.950)], [1060, Y(0.950)]], { curva: false }); p.costura([[-60, Y(0.955)], [1060, Y(0.955)]], g, { curva: false, w: 0.9 }); p.costura([[-60, Y(0.908)], [1060, Y(0.908)]], g, { curva: false, w: 0.9 });
    ziper(p, meio(0.89, topo + 0.004, 0), cor2, 11); for (const s of [-1, 1]) { p.costura(meio(0.89, topo, s * 0.017), g, { w: 0.9 }); ziper(p, fila(1.010, 1.120, (h) => F(s * lerp(0.140, 0.108, (h - 1.010) / 0.110), h)), cor2, 7); p.emenda(fila(1.40, 0.95, (h) => F(s * 0.158, h)), { forca: 0.3 }); }
    lapela([0.118, 1.442], g);
    p.emenda(fila(-0.18, 0.18, (z) => B(z, 1.392))); p.costura(fila(-0.18, 0.18, (z) => B(z, 1.387)), g, { w: 0.9 }); p.emenda(fila(1.392, 0.95, (h) => B(0, h)), { forca: 0.3 });
  }
  if (tipo === 'blazer') {
    mescla(p, cor, 0.035, 61); peito(() => { p.area(V0, cor2, Q(-0.8, 0.7)); p.risco(meio(topo, 1.55, 0.015), 1.2, sombra(0.30), Q(-1.1, 0.7)); for (const h of [1.18, 1.27, 1.36, 1.45]) { p.ponto(...F(0, h), 4.6, 5, shade(cor2, lum(cor2) < 0.1 ? 1.3 : 0.82), Q(0.1, 0.4)); } }, true); // (a camisa fecha no pescoço)
    lapela([0.108, 1.428], shade(cor, escuro ? 1.10 : 0.86));
    p.risco(meio(0.79, topo + 0.01, 0.014), 7, sombra(0.18), Q(-0.3)); p.risco(meio(0.79, topo + 0.01, 0.014), 1.6, sombra(0.55), Q(-1.2));
    for (const s of [-1, 1]) {
      const t = [F(s * 0.066, 0.996), F(s * 0.066, 0.942), F(s * 0.166, 0.942), F(s * 0.166, 0.996)]; p.risco([...t, t[0]], 5, sombra(0.24), null); p.risco([t[0], t[3]], 2, sombra(0.5), Q(-0.8));
      p.risco(fila(1.24, 1.00, (h) => F(s * 0.098, h)), 2.4, sombra(0.10), Q(-0.4)); p.emenda(fila(1.40, 0.80, (h) => B(s * 0.115, h)), { forca: 0.2 });
    }
    const w = [F(-0.064, 1.318), F(-0.064, 1.342), F(-0.146, 1.350), F(-0.146, 1.326)]; p.risco([...w, w[0]], 4, sombra(0.24), null);
    p.emenda(fila(1.53, 0.86, (h) => B(0, h)), { forca: 0.3 }); p.risco(fila(0.93, 0.79, (h) => B(0, h)), 2, sombra(0.6), Q(-1.2));
  }
  if (tipo === 'camiseta' || tipo === 'college') pele(); else if (!V0) p.recorta([[140, -60], [360, -60], [360, 100], [140, 100]], pele);
}
function numero(p, s, x, y, alt, cor, linha) { p.com(cor, Q(0.18, 0.6), (g) => { g.save(); g.translate(x, y); g.font = `900 ${alt}px "Arial Black", Impact, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 9; if (g === p.l[0][0]) g.strokeStyle = css(linha); g.strokeText(s, 0, 0); g.fillText(s, 0, 0); g.restore(); }); }
// Letra de feltro no peito: contorno, miolo e pesponto.
function letra(p, s, x, y, alt, cor, fundo) {
  const f = (w, c, q) => p.com(c, q, (g) => { g.save(); g.translate(x, y); g.scale(0.86, 1); g.font = `900 ${alt}px Rockwell, "Roboto Slab", Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; if (w) { g.lineWidth = w; g.strokeText(s, 0, 0); } g.fillText(s, 0, 0); g.restore(); });
  f(17, sombra(0.25), null); f(14, shade(cor, 0.93), Q(0.5, 0.95)); f(6, fundo, Q(0.3, 0.95)); f(2.5, cor, Q(1.3, 0.95));
}
// Zíper: fita, dentes e cursor.
function ziper(p, P, metal, w) { p.risco(P, w + 5, sombra(0.35), Q(-0.7, 0.6)); p.risco(P, w, 0x15161a, Q(-0.4, 0.8)); p.risco(P, w * 0.52, metal, Q(0.5, 0.26, 0), { traco: [2.6, 1.7] }); p.risco(P, w * 0.12, 0x202226, Q(-0.2, 0.5)); }

function manga(p, C, V, s) {
  const { tipo, cor, cor2, arte } = V.cima, M = CIMA[tipo], Y = (d) => (d - BRACO.d0) * 1000, L = BRACO.larg, fim = Y(M.len), escuro = lum(cor) < 0.10, tom = tomDe(cor), fora = s < 0 ? 0.5 : 0;
  const anel = (d) => [[-20, Y(d)], [L + 20, Y(d)]], reta = { curva: false }, comprida = (u, d0, d1) => [[u * L, Y(d0)], [u * L, Y(d1)]];
  // Punho abotoado, com a fenda atrás.
  const punho = (l, alt, linha) => { p.emenda(anel(M.len - alt), reta); for (const d of [M.len - alt + 0.005, M.len - 0.005]) p.costura(anel(d), linha, { curva: false, w: l }); p.risco(comprida(0.75, M.len - 0.13, M.len), 2, sombra(0.4), Q(-0.9)); };
  if (tipo === 'camiseta') { liso(p, cor, 0.88); if (arte === 'listras') for (let y = 14; y < 700; y += 46) p.caixa(-60, y, 520, 19, cor2, null); if (arte === 'faixa') p.caixa(-60, fim - 30, 520, 14, cor2, Q(0.12, 0.8)); for (const e of [18, 14.5]) p.costura([[-20, fim - e], [L + 20, fim - e]], tom, { curva: false, w: 0.9 }); }
  if (tipo === 'polo') { liso(p, cor, 0.92); for (let y = 0; y < 700; y += 5) p.caixa(-60, y, 520, 1.6, sombra(0.05), Q(0.10, 0.92)); p.canelado(-20, fim - 24, L + 40, 60, 5, cor, 0.4); p.caixa(-20, fim - 14, L + 40, 5, cor2, null); p.emenda([[-20, fim - 25], [L + 20, fim - 25]], reta); }
  if (tipo === 'xadrez') { flanela(p, cor, cor2, 90, 84); punho(1, 0.058, tom); for (const u of [0.70, 0.80]) p.ponto(u * L, Y(M.len - 0.030), 5, 5, shade(cor2, 1.2), Q(0.9, 0.4)); }
  if (tipo === 'social') { liso(p, cor, cetim(cor) ? 0.42 : 0.72); punho(0.8, 0.060, shade(cor, 0.85)); p.ponto(0.70 * L, Y(M.len - 0.030), 5, 5, cor2, Q(0.9, 0.4)); }
  if (tipo === 'moletom') { mescla(p, cor, 0.07, 22); p.canelado(-20, Y(0.496), L + 40, 90, 5.6, cor); p.emenda(anel(0.494), reta); }
  if (tipo === 'college') { couro(p, cor2, 32); p.canelado(-20, Y(0.496), L + 40, 90, 5.2, cor); for (const d of [0.510, 0.528]) p.caixa(-20, Y(d), L + 40, 7.5, cor2, null); p.emenda(anel(0.494), reta); }
  if (tipo === 'jeans') { jeans(p, cor, 42); p.volta(() => p.mancha((fora + 0.5) * L, Y(0.30), 90, 60, 0xffffff, 0.12)); punho(1.2, 0.050, cor2); for (const e of [-6, 6]) p.costura(comprida(0.75, 0.02, 0.50).map(([x, y]) => [x + e * 0.5, y]), cor2, reta); }
  if (tipo === 'couro') { couro(p, cor, 52); const g = shade(cor, escuro ? 1.28 : 0.62); p.emenda(anel(M.len - 0.040), reta); p.costura(anel(M.len - 0.005), g, { curva: false, w: 0.9 }); ziper(p, comprida(0.80, M.len - 0.115, M.len), cor2, 7); p.emenda(comprida(0.80, 0.02, M.len - 0.115), { ...reta, forca: 0.3 }); }
  if (tipo === 'blazer') { mescla(p, cor, 0.035, 62); p.emenda(comprida(0.75, 0.02, M.len), { ...reta, forca: 0.22 }); for (const d of [0.500, 0.514, 0.528]) p.ponto(0.72 * L, Y(d), 5.5, 5.5, shade(cor, escuro ? 1.25 : 0.45), Q(0.9, 0.35)); }
}

function golas(p, V) {
  const { tipo, cor, cor2, arte } = V.cima, escuro = lum(cor) < 0.10, tom = tomDe(cor);
  p.em(RUA.gola, 460, 30, () => { p.canelado(-20, -5, 500, 40, 4.2, tipo === 'camiseta' && (arte === 'listras' || arte === 'faixa') ? cor2 : shade(cor, 0.96), 0.4); if (tipo === 'college') for (const y of [9, 17]) p.caixa(-20, y, 500, 4, cor2, null); });
  // Folha do colarinho: a borda de fora embaixo (v da dobra para o pescoço em cima).
  p.em(RUA.colarinho, 460, 120, () => {
    const base = { polo: () => { p.canelado(0, -5, 460, 130, 4.6, cor, 0.3); p.caixa(0, 28, 460, 3.4, cor2, null); p.caixa(0, 34, 460, 1.7, cor2, null); }, xadrez: () => flanela(p, cor, cor2, 92, 60), jeans: () => jeans(p, cor, 43), couro: () => couro(p, cor, 53), blazer: () => mescla(p, cor, 0.035, 63) }[tipo];
    if (base) base(); else liso(p, cor, 0.72);
    if (tipo !== 'polo' && tipo !== 'blazer') { const l = tipo === 'jeans' ? cor2 : tom; p.costura([[6, 30], [454, 30]], l, { curva: false, w: 1 }); for (const x of [6, 454]) p.costura([[x, 30], [x, 72]], l, { curva: false, w: 1 }); }
    // A dobra do alto pega luz; o pé, na sombra.
    p.caixa(0, 84, 460, 40, sombra(0.16), null);
  });
  // Colarinho da camisa debaixo do paletó: branco no branco, quem separa é a sombra da beirada.
  p.em(RUA.camisa, 460, 120, () => { liso(p, cor2, 0.72); p.risco([[8, 19], [452, 19]], 7, sombra(0.26), null); p.costura([[8, 31], [452, 31]], tomDe(cor2), { curva: false, w: 1 }); });
  if (tipo === 'moletom') p.em(RUA.capuz, 520, 300, () => {
    mescla(p, cor, 0.07, 23); p.caixa(0, 236, 520, 70, shade(cor2, 0.8), Q(-0.3, 0.95)); p.costura([[0, 214], [520, 214]], tom, { curva: false, w: 1 }); p.emenda([[0, 236], [520, 236]], { curva: false });
    p.emenda([[260, 0], [260, 236]], { curva: false, forca: 0.5 }); for (const x of [250, 270]) p.costura([[x, 0], [x, 232]], tom, { curva: false, w: 1 });
  });
}

// ---------- peças de baixo ----------
function perna(p, V, s) {
  const { tipo, cor, cor2 } = V.baixo, B = BAIXO[tipo], L = CALCA.larg, Y = (y) => (CALCA.y1 - y) * 1000, fim = Y(0.93 - B.barra), escuro = lum(cor) < 0.10, tom = tomDe(cor);
  // x em volta contado a partir do lado de fora, para a frente (0,25 frente, 0,5 dentro, 0,75 costas).
  const X = (u) => (s < 0 ? 0.5 - u : u) * L, dir = s < 0 ? -1 : 1, P = (l) => l.map(([u, y]) => [X(u), Y(y)]), reta = { curva: false };
  const jeansTudo = (linha) => {
    jeans(p, cor, 71 + s); p.volta(() => {
      // Desgaste: frente da coxa, joelho e um pouco atrás; vincos claros junto da virilha.
      p.mancha(X(0.25), Y(0.70), 78, 190, 0xffffff, escuro ? 0.10 : 0.20); if (B.longa) { p.mancha(X(0.25), Y(0.49), 62, 80, 0xffffff, escuro ? 0.08 : 0.16); p.mancha(X(0.75), Y(0.40), 60, 120, 0xffffff, escuro ? 0.05 : 0.09); }
      p.mancha(X(0.75), Y(0.84), 80, 70, 0xffffff, escuro ? 0.06 : 0.12); for (let i = 0; i < 5; i++) p.risco(P([[0.40, 0.815 - i * 0.012], [0.30, 0.800 - i * 0.021], [0.20, 0.800 - i * 0.030]]), 3.2, luz(escuro ? 0.05 : 0.10), Q(0.12, 0.9), { curva: true });
      // Costuras de lado, bolso da frente e de trás, cós.
      p.emenda(P([[0, 1.02], [0, 0.05]]), reta); for (const u of [0.010, -0.010]) p.costura(P([[u, 1.02], [u, B.longa ? 0.70 : 0.55]]), linha, reta);
      p.emenda(P([[0.5, 0.79], [0.5, 0.05]]), reta);
      for (const d of [0, 0.007]) p.costura(P([[0.035, 0.905 - d], [0.10, 0.918 - d], [0.155, 0.955 - d], [0.165, 1.0]]), linha);
      const b = [[0.665, 0.935], [0.665, 0.815], [0.735, 0.793], [0.805, 0.815], [0.805, 0.935]]; p.risco(P([...b, b[0]]), 5, sombra(0.18), Q(-0.1)); p.area(P(b), null, Q(0.45, 0.9)); for (const k of [0.006, 0.016]) p.costura(P(b.map(([u, y]) => [u + (0.735 - u) * k * 6, y + (0.865 - y) * k * 4])), linha, { curva: false, h: 0.45, w: 1.1 }); p.costura(P([[0.672, 0.915], [0.798, 0.915]]), linha, { curva: false, h: 0.45 });
    });
    p.caixa(-20, 0, L + 40, 45, null, Q(0.5, 0.9)); p.costura([[-20, 42], [L + 20, 42]], linha, reta);
    if (s < 0) p.costura(P([[0.345, 1.0], [0.340, 0.880], [0.365, 0.835]]), linha);
  };
  const barra = (linha, e = 14) => p.costura([[-20, fim - e], [L + 20, fim - e]], linha, reta);

  if (tipo === 'jeans' || tipo === 'rasgado') { jeansTudo(cor2); barra(cor2); p.caixa(-20, fim - 5, L + 40, 12, luz(0.12), null); }
  if (tipo === 'rasgado') {
    const J = s < 0 ? [[0.25, 0.500, 60, 34], [0.20, 0.655, 30, 13]] : [[0.24, 0.478, 54, 25], [0.27, 0.565, 40, 15], [0.31, 0.72, 24, 9]];
    for (const [i, [u, y, a, b]] of J.entries()) rasgo(p, X(u), Y(y), a, b, cor, cor2, 80 + i + s * 7);
  }
  if (tipo === 'bermuda') {
    // Já foi calça: cortada na tesoura, com a franja da trama pendurada.
    jeansTudo(cor2); const r = sorteio(91 + s); for (let x = 0; x < L; x += 1.8) p.caixa(x, fim - 6 - r() * 13, 1.1, 24, shade(0xe6e4da, 0.8 + 0.25 * r()), Q(r() * 0.5, 0.95)); p.caixa(-20, fim - 24, L + 40, 4, luz(0.12), null);
  }
  if (tipo === 'tactel') {
    p.tudo(cor, Q(0, 0.52)); const r = sorteio(95 + s); for (let i = 0; i < 60; i++) { const x = r() * L, y = r() * fim; p.risco([[x, y], [x + 20 + r() * 40, y + r() * 26 - 13]], 3 + r() * 3, luz(0.03), Q(0.25, 0.5)); }
    p.volta(() => { p.area(P([[-0.055, 1.05], [0.055, 1.05], [0.085, 0.55], [-0.085, 0.55]]), cor2, Q(0, 0.52)); for (const [a, b] of [[0.055, 0.085], [-0.055, -0.085]]) p.emenda(P([[a, 1.05], [b, 0.55]]), reta); p.risco(P([[0.10, 0.93], [0.075, 0.80]]), 2.5, sombra(0.45), Q(-0.8)); });
    p.canelado(-20, 0, L + 40, 38, 9, cor, 0.8); barra(shade(cor, escuro ? 1.22 : 0.7), 18);
  }
  if (tipo === 'moletom') {
    mescla(p, cor, 0.07, 75 + s); p.canelado(-20, Y(0.93 - 0.774), L + 40, 90, 7, cor); p.emenda([[-20, Y(0.93 - 0.772)], [L + 20, Y(0.93 - 0.772)]], reta);
    p.volta(() => { p.emenda(P([[0, 1.0], [0, 0.17]]), { ...reta, forca: 0.22 }); p.emenda(P([[0.02, 0.80], [0.11, 0.95]]), reta); p.costura(P([[0.03, 0.80], [0.12, 0.95]]), tom, { curva: false, w: 1 }); });
  }
  if (tipo === 'cargo') {
    liso(p, cor, 0.90); const r = sorteio(77 + s); for (let i = 0; i < 1500; i++) p.caixa(r() * L, r() * 1000, 1, 6 + r() * 20, (r() < 0.5 ? luz : sombra)(0.04), null);
    p.volta(() => { p.emenda(P([[0, 1.0], [0, 0.05]]), reta); p.costura(P([[0.012, 1.0], [0.012, 0.05]]), tom, reta); p.emenda(P([[0.5, 0.79], [0.5, 0.05]]), reta); p.emenda(P([[0.04, 0.82], [0.12, 0.96]]), reta); p.costura(P([[0.05, 0.82], [0.13, 0.96]]), tom, reta);
      for (const y of [0.545, 0.425]) { p.emenda(P([[0.10, y], [0.40, y]]), reta); p.costura(P([[0.10, y - 0.005], [0.40, y - 0.005]]), tom, { curva: false, w: 1 }); }
      const b = [[0.66, 0.935], [0.66, 0.810], [0.81, 0.810], [0.81, 0.935]]; p.costura(P([...b, b[0]]), tom, reta); });
    barra(tom); barra(tom, 18);
  }
  if (tipo === 'alfaiataria') {
    mescla(p, cor, 0.03, 79 + s); p.volta(() => { p.emenda(P([[0, 1.0], [0, 0.05]]), { ...reta, forca: 0.18 }); p.emenda(P([[0.03, 0.83], [0.10, 0.97]]), { ...reta, forca: 0.35 }); p.risco(P([[0.66, 0.915], [0.81, 0.915]]), 2, sombra(0.45), Q(-0.8)); });
    // Vinco: um fio de luz na crista e sombra dos lados.
    for (const u of [0.25, 0.75]) { p.risco(P([[u, 0.86], [u, 0.03]]), 15, sombra(0.07), null); p.risco(P([[u, 0.86], [u, 0.03]]), 1.8, luz(0.06), Q(0.35, 0.86)); }
  }
}
// Rasgo: pele no fundo, fios da trama atravessados e a beirada desfiada.
function rasgo(p, x, y, a, b, cor, fio, semente) {
  const r = sorteio(semente), P = Array.from({ length: 26 }, (_, i) => { const t = 6.2832 * i / 26, k = 0.86 + 0.24 * r(); return [x + Math.cos(t) * a * k, y + Math.sin(t) * b * k]; });
  p.risco([...P, P[0]], 11, `rgba(235,235,228,${lum(cor) < 0.1 ? 0.30 : 0.42})`, Q(0.35, 0.95)); p.area(P, 0xffffff, Q(-1.8, 0.5, 1)); p.risco([...P.slice(13), P[0]], 5, sombra(0.30), null);
  for (let i = 0; i < b * 0.52; i++) { const h = y - b + (i + 0.5) / (b * 0.52) * 2 * b + r() * 1.5, l = a * Math.sqrt(Math.max(0, 1 - ((h - y) / b) ** 2)) * 1.06; if (r() < 0.30) continue; const q = r() < 0.25 ? r() * 0.8 : 1; p.risco([[x - l, h], [x - l * (1 - q), h + 1 + r() * 2.5], [x - l + 2 * l * q, h + (r() - 0.5) * 4]], 0.9 + r() * 0.7, shade(fio, 0.86 + 0.16 * r()), Q(0.4, 0.95), { curva: true }); }
  for (let i = 0; i < 34; i++) { const [ax, ay] = P[Math.floor(r() * 26)], g = r() * 6.2832; p.risco([[ax, ay], [ax + Math.cos(g) * (3 + r() * 6), ay + Math.sin(g) * (2 + r() * 5)]], 0.9, shade(fio, 0.95), Q(0.5, 0.95)); }
}
function meia(p, V) {
  const c = V.pe.tipo === 'sapato' ? shade(V.pe.cor, 1.25) : 0xe9e7e0; p.canelado(-20, 0, 340, 900, 5.2, c, 0.4); p.caixa(-20, 795, 340, 9, shade(c, 0.93), null);
}

// Tudo de uma vez: cor em g (o canvas do boneco) e, na textura devolvida, relevo (rg), aspereza e
// material. tex: a de antes, reaproveitada.
export function pintaRua(g, L, escala, tex) {
  const V = L.roupa, p = new Mesa(g, escala), B = V.baixo;
  for (const [c, k] of p.l) { c.setTransform(k, 0, 0, k, 0, 0); c.globalAlpha = 1; c.fillStyle = c === g ? hex(V.cima.cor) : Q(); c.fillRect(0, 0, SIZE, SIZE); }
  p.em(RUA.torso, TRONCO.larg, 745, () => tronco(p, L, V));
  for (const s of [-1, 1]) {
    p.em(s < 0 ? RUA.sleeveL : RUA.sleeveR, BRACO.larg, 660, () => manga(p, L, V, s));
    p.em(s < 0 ? RUA.shortsL : RUA.shortsR, CALCA.larg, 1000, () => perna(p, V, s));
    p.em(s < 0 ? RUA.legL : RUA.legR, 300, 900, () => meia(p, V));
  }
  golas(p, V);
  // Miúdos: forro, avesso, cordão, botão, metal, relógio, corrente.
  const chapa = (r, c, asp, mat) => p.em(r, 32, 32, () => p.tudo(c, Q(0, asp, mat))), { cima: A, pescoco: N, pulso: W } = V;
  chapa(RUA.inner, shade(A.tipo === 'college' || A.tipo === 'couro' || A.tipo === 'blazer' ? 0x2a2c33 : A.cor, 0.62), 0.9); chapa(RUA.innerS, shade(B.cor, 0.6), 0.9);
  p.em(RUA.cordao, 200, 9, () => { p.tudo(lum(A.cor2) > 0.6 ? A.cor2 : 0xdedbd2, Q(0, 0.9)); for (let x = -9; x < 205; x += 4) p.risco([[x, 0], [x + 7, 9]], 1.3, sombra(0.25), Q(-0.5)); });
  p.em(RUA.botao, 11, 11, () => { const c = { polo: A.cor2, xadrez: 0xe9e2d0, college: A.cor2, blazer: shade(A.cor, lum(A.cor) < 0.1 ? 0.5 : 0.35), social: lum(A.cor) < 0.1 ? 0x35383f : 0xf2efe6 }[A.tipo] || A.cor2; p.tudo(c, Q(0, 0.32)); if (A.tipo !== 'college') for (const [x, y] of [[4.4, 4.4], [6.6, 4.4], [4.4, 6.6], [6.6, 6.6]]) p.ponto(x, y, 0.75, 0.75, shade(c, 0.35), Q(-0.6, 0.7)); });
  chapa(RUA.metal, A.tipo === 'jeans' ? 0xb98f56 : A.tipo === 'couro' ? A.cor2 : 0xb9bdc4, 0.28, 0);
  if (N) p.em(RUA.joia, 32, 32, () => { const velha = N.tipo === 'chave'; p.tudo(N.cor, Q(0, velha ? 0.42 : 0.24, 0)); if (velha) { const r = sorteio(5); for (let i = 0; i < 40; i++) p.ponto(r() * 32, r() * 32, 1 + r() * 2, 1 + r() * 2, N.cor2, Q(-0.1, 0.6, 0)); } });
  if (W) relogio(p, W);
  if (B.tipo === 'cargo') bolsoCargo(p, B);
  pintaCabeca(p, V);
  return relevo(p, tex);
}
function relogio(p, W) {
  p.em(RUA.caixa, 32, 32, () => p.tudo(W.cor, Q(0, 0.28, 0)));
  const claro = lum(W.cor) > 0.12;
  // De metal, a pulseira é de elos; escura, de borracha.
  p.em(RUA.pulseira, 180, 18, () => { p.tudo(W.cor, claro ? Q(0, 0.30, 0) : Q(0, 0.55)); if (claro) for (let x = 0; x < 180; x += 6) { p.caixa(x, -2, 1, 22, sombra(0.55), Q(-0.9, 0.5, 0)); p.caixa(x + 1, 5.4, 5, 0.9, sombra(0.4), Q(-0.7, 0.5, 0)); p.caixa(x + 1, 11.7, 5, 0.9, sombra(0.4), Q(-0.7, 0.5, 0)); } else for (const y of [2, 15]) p.caixa(0, y, 180, 1, luz(0.10), Q(0.4, 0.5)); });
  p.em(RUA.mostrador, 34, 34, () => {
    p.tudo(W.cor2, Q(0, 0.14)); const t = lum(W.cor2) > 0.3 ? 0x1b1d21 : 0xf0ede4;
    p.risco(Array.from({ length: 49 }, (_, i) => [17 + 15 * Math.cos(i * 0.1309), 17 + 15 * Math.sin(i * 0.1309)]), 0.5, t, null);
    for (let i = 0; i < 12; i++) { const a = i * 0.5236, l = i % 3 ? 11.8 : 10.4; p.risco([[17 + l * Math.cos(a), 17 + l * Math.sin(a)], [17 + 14 * Math.cos(a), 17 + 14 * Math.sin(a)]], i % 3 ? 0.8 : 1.4, t, Q(0.2, 0.14)); }
    for (const [a, l, w] of [[-2.55, 7.4, 1.6], [-0.62, 11, 1.1]]) p.risco([[17, 17], [17 + l * Math.cos(a), 17 + l * Math.sin(a)]], w, t, Q(0.3, 0.14)); p.ponto(17, 17, 1.4, 1.4, W.cor, Q(0.4, 0.2));
  });
}
function bolsoCargo(p, B) {
  const tom = tomDe(B.cor);
  p.em(RUA.bolso, 120, 220, () => {
    liso(p, B.cor, 0.9); p.costura([[6, 72], [6, 214], [114, 214], [114, 72]], tom, { curva: false }); for (const x of [44, 76]) p.emenda([[x, 72], [x, 220]], { curva: false, forca: 0.3 });
    p.caixa(0, 60, 120, 14, sombra(0.35), null); p.caixa(-2, -2, 124, 64, B.cor, Q(0.1, 0.9)); p.costura([[5, 4], [5, 58], [115, 58], [115, 4]], tom, { curva: false });
    for (const x of [22, 98]) { p.ponto(x, 48, 5.4, 5.4, sombra(0.3), null); p.ponto(x, 48, 4.4, 4.4, shade(B.cor2, 0.8), Q(0.8, 0.4)); }
  });
}

// Altura desenhada → normal, na conta de getTangentFrame (o eixo de mais pontos por mm manda).
function relevo(p, tex) {
  const D = papel().getImageData(0, 0, PX, PX).data, o = tex ? tex.image.data : new Uint8Array(PX * PX * 4), e = PX / SIZE;
  for (let y = 0; y < PX; y++) for (let x = 0; x < PX; x++) { const i = (y * PX + x) * 4, j = ((PX - 1 - y) * PX + x) * 4; o[j] = o[j + 1] = 128; o[j + 2] = D[i + 1]; o[j + 3] = D[i + 2]; }
  for (const [[x0, y0, w, h], L, A] of p.medidas) {
    const k = Math.max(w * e / L, h * e / A) / (2 * ALTO), W = w * e, H = h * e, X = x0 * e, Y = y0 * e, at = (x, y) => D[((Y + clamp(y, 0, H - 1)) * PX + X + clamp(x, 0, W - 1)) * 4];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const nx = -(at(x + 1, y) - at(x - 1, y)) * k, ny = (at(x, y + 1) - at(x, y - 1)) * k; if (!nx && !ny) continue;
      const l = 1 / Math.sqrt(nx * nx + ny * ny + 1), j = ((PX - 1 - Y - y) * PX + X + x) * 4; o[j] = 128 + nx * l * 127; o[j + 1] = 128 + ny * l * 127;
    }
  }
  const t = tex || new THREE.DataTexture(o, PX, PX, THREE.RGBAFormat);
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

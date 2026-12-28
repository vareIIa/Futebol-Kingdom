// As pinturas do Ginásio do Colégio: faixa de lençol, escudo da parede, placar de lâmpada, mural de
// avisos, vidraça e as letras da tabela de madeira.
import { rng } from '../../env/common.js';
import { letra } from '../../../jogos/monta.js';

const tinta = (g, c) => { g.fillStyle = c; return g; };

// Lençol pintado a rolo: letra que engorda no meio da frase, tinta que escorreu.
export const faixa = (frase, cores, fundo = '#efe9da') => (g, W, H) => {
  const r = rng(frase.length * 13); tinta(g, fundo).fillRect(0, 0, W, H); for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(120,100,70,${0.02 + 0.04 * r()})`; g.fillRect(r() * W, 0, 6 + r() * 40, H); } // dobras do lençol
  g.font = `900 ${H * 0.72}px Archivo, "Arial Narrow", sans-serif`; g.fontStretch = 'extra-condensed'; g.textBaseline = 'middle'; const L = [...frase], w = L.map((c) => g.measureText(c).width * (0.95 + 0.1 * r())), total = w.reduce((a, b) => a + b, 0), k = Math.min(1, (W * 0.93) / total); let x = (W - total * k) / 2, n = 0;
  L.forEach((c, i) => { if (c === ' ') n++; const y = H * (0.53 + (r() - 0.5) * 0.045); g.save(); g.translate(x + (w[i] * k) / 2, y); g.scale(k, 1); g.rotate((r() - 0.5) * 0.05); g.textAlign = 'center'; tinta(g, cores[n % cores.length]).fillText(c, 0, 0); g.restore(); if (c !== ' ' && r() < 0.3) { g.globalAlpha = 0.8; g.fillRect(x + w[i] * k * (0.3 + 0.4 * r()), y + H * 0.2, 4, H * (0.08 + 0.14 * r())); g.globalAlpha = 1; } x += w[i] * k; });
};

// Escudo da escola: livro aberto e bola.
export function escudo(g, W, H) {
  const cx = W / 2, forma = (s) => { g.beginPath(); const w = W * 0.40 * s, a = H * 0.5 - H * 0.42 * s, b = H * 0.5 + H * 0.44 * s; g.moveTo(cx - w, a + H * 0.05); g.quadraticCurveTo(cx - w * 0.5, a + H * 0.07 * s, cx, a); g.quadraticCurveTo(cx + w * 0.5, a + H * 0.07 * s, cx + w, a + H * 0.05); g.lineTo(cx + w, H * 0.52); g.quadraticCurveTo(cx + w, b - H * 0.14, cx, b); g.quadraticCurveTo(cx - w, b - H * 0.14, cx - w, H * 0.52); g.closePath(); g.fill(); };
  tinta(g, '#e8a92c'); forma(1); tinta(g, '#17505e'); forma(0.93); g.save(); g.beginPath(); g.rect(0, H * 0.60, W, H); g.clip(); tinta(g, '#c8452d'); forma(0.93); g.restore(); tinta(g, '#e8a92c').fillRect(W * 0.13, H * 0.585, W * 0.74, H * 0.022);
  for (const s of [-1, 1]) { tinta(g, '#f6efdc'); g.beginPath(); g.moveTo(cx, H * 0.34); g.quadraticCurveTo(cx + s * W * 0.13, H * 0.275, cx + s * W * 0.27, H * 0.32); g.lineTo(cx + s * W * 0.27, H * 0.52); g.quadraticCurveTo(cx + s * W * 0.13, H * 0.48, cx, H * 0.54); g.fill(); g.strokeStyle = '#17505e'; g.lineWidth = W * 0.008; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(cx + s * W * 0.05, H * (0.375 + i * 0.045)); g.quadraticCurveTo(cx + s * W * 0.13, H * (0.34 + i * 0.045), cx + s * W * 0.23, H * (0.365 + i * 0.045)); g.stroke(); } }
  const R = W * 0.115, by = H * 0.735; tinta(g, '#f6efdc').beginPath(); g.arc(cx, by, R, 0, 7); g.fill(); tinta(g, '#17505e'); for (let i = 0; i < 6; i++) { const a = -Math.PI / 2 + (i - 1) * 1.2566, q = i ? R * 0.92 : 0; g.save(); g.beginPath(); g.arc(cx, by, R, 0, 7); g.clip(); g.beginPath(); for (let k = 0; k < 5; k++) { const t = (i ? a + Math.PI : -Math.PI / 2) + k * 1.2566; g.lineTo(cx + Math.cos(a) * q + Math.cos(t) * R * 0.36, by + Math.sin(a) * q + Math.sin(t) * R * 0.36); } g.fill(); g.restore(); }
  letra(g, 'COLÉGIO', cx, H * 0.195, W * 0.56, H * 0.12, '#f6efdc');
}

// Placar de lâmpada: sete traços por algarismo, os apagados ainda aparecem.
const TRACOS = [0b1110111, 0b0100100, 0b1011101, 0b1101101, 0b0101110, 0b1101011, 0b1111011, 0b0100101, 0b1111111, 0b1101111];
function algarismo(g, n, x, y, w, h, cor) {
  const e = w * 0.17, T = [[x + e, y, w - 2 * e, e], [x, y + e * 0.8, e, h / 2 - e * 1.2], [x + w - e, y + e * 0.8, e, h / 2 - e * 1.2], [x + e, y + h / 2 - e / 2, w - 2 * e, e], [x, y + h / 2 + e * 0.4, e, h / 2 - e * 1.2], [x + w - e, y + h / 2 + e * 0.4, e, h / 2 - e * 1.2], [x + e, y + h - e, w - 2 * e, e]];
  T.forEach((t, i) => { const on = n >= 0 && (TRACOS[n] >> i) & 1; g.shadowColor = on ? cor : 'transparent'; g.shadowBlur = on ? w * 0.18 : 0; tinta(g, on ? cor : 'rgba(255,120,60,0.07)').fillRect(...t); }); g.shadowBlur = 0; g.shadowColor = 'transparent';
}
export const placar = (a, b, texto) => (g, W, H) => {
  tinta(g, '#0d1013').fillRect(0, 0, W, H); g.strokeStyle = '#2b3136'; g.lineWidth = 14; g.strokeRect(7, 7, W - 14, H - 14); const num = (n, x, cor) => { const v = Math.min(99, n), w = W * 0.115, h = H * 0.52; algarismo(g, v > 9 ? Math.floor(v / 10) : -1, x, H * 0.32, w, h, cor); algarismo(g, v % 10, x + w * 1.22, H * 0.32, w, h, cor); };
  letra(g, 'CASA', W * 0.185, H * 0.17, W * 0.24, H * 0.16, '#e9e4d2'); letra(g, 'VISITA', W * 0.815, H * 0.17, W * 0.24, H * 0.16, '#e9e4d2'); num(a, W * 0.06, '#ff4b33'); num(b, W * 0.69, '#ff4b33');
  const t = String(texto || '').toUpperCase(); if (t) letra(g, t, W / 2, H * 0.52, W * 0.28, H * 0.30, '#ffc247'); else for (const y of [0.45, 0.66]) { tinta(g, '#ffc247').beginPath(); g.arc(W / 2, H * y, H * 0.035, 0, 7); g.fill(); } letra(g, 'COLÉGIO', W / 2, H * 0.17, W * 0.22, H * 0.10, '#8f978f');
};

// Cortiça com avisos presos.
export function avisos(g, W, H) {
  const r = rng(8); tinta(g, '#9a6b3e').fillRect(0, 0, W, H); for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '60,36,16' : '210,160,100'},0.25)`; g.fillRect(r() * W, r() * H, 3, 3); }
  const P = [['INTERCLASSE', '#f2c230', '#17505e'], ['TREINO TER 20H', '#f4efe2', '#c23a2b'], ['ACHADOS', '#9fc7c0', '#1d2c35'], ['CANTINA', '#f0a07a', '#3a1c12'], ['PROVA DIA 12', '#f4efe2', '#1d2c4d'], ['MEIÃO PERDIDO', '#e6dcc2', '#2b2320'], ['XADREZ', '#f4efe2', '#17505e'], ['TIME FEMININO', '#d9a7c7', '#3b1b33']];
  P.forEach(([t, c, k], i) => { const w = W * (0.18 + 0.05 * r()), h = H * (0.34 + 0.08 * r()), x = W * (0.14 + 0.24 * (i % 4)), y = H * (0.27 + 0.46 * Math.floor(i / 4)); g.save(); g.translate(x, y); g.rotate((r() - 0.5) * 0.12); g.shadowColor = 'rgba(0,0,0,0.4)'; g.shadowBlur = 6; tinta(g, c).fillRect(-w / 2, -h / 2, w, h); g.shadowBlur = 0; letra(g, t, 0, -h * 0.26, w * 0.86, h * 0.24, k); g.globalAlpha = 0.4; tinta(g, k); for (let q = 0; q < 4; q++) g.fillRect(-w * 0.38, h * (0.02 + q * 0.11), w * (0.4 + 0.36 * r()), h * 0.035); g.globalAlpha = 1; tinta(g, '#c23a2b').beginPath(); g.arc(0, -h * 0.44, 7, 0, 7); g.fill(); g.restore(); });
}

// As pontas do salão: três faixas largas que correm rente ao azul, sobem em curva e saem pelo alto.
export function curva(g, W, H) {
  const F = [['#1c5a68', 0], ['#e2a42e', 1], ['#c8452d', 2]], e = H * 0.115, x = W * 0.60, R = H * 0.30; g.lineCap = 'butt'; g.lineWidth = e * 0.90;
  for (const [c, i] of F) { const y = H - e * (0.75 + i), r = R + e * (2 - i); g.strokeStyle = c; g.beginPath(); g.moveTo(0, y); g.lineTo(x, y); g.arc(x, y - r, r, Math.PI / 2, 0, true); g.lineTo(x + r, 0); g.stroke(); }
  g.fillStyle = '#e2a42e'; g.beginPath(); g.arc(W * 0.20, H * 0.33, H * 0.155, 0, 7); g.fill(); g.fillStyle = '#1c5a68'; for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; g.save(); g.translate(W * 0.20, H * 0.33); g.rotate(a); g.fillRect(-H * 0.012, H * 0.185, H * 0.024, H * 0.055); g.restore(); }
}

// Vidraça de ferro: quadros de vidro leitoso, um ou outro trocado, um quebrado e remendado.
export function vidraca(g, W, H) {
  const r = rng(31), nx = 6, ny = 3; tinta(g, '#39444a').fillRect(0, 0, W, H); for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const x = (i * W) / nx + 5, y = (j * H) / ny + 5, w = W / nx - 10, h = H / ny - 10, v = 214 + r() * 34, q = g.createLinearGradient(x, y, x + w * 0.4, y + h), azul = r() < 0.12; q.addColorStop(0, azul ? '#a9cfe0' : `rgb(${v},${v - 3},${v - 14})`); q.addColorStop(1, azul ? '#7fb3cc' : `rgb(${v - 34},${v - 36},${v - 44})`); tinta(g, q).fillRect(x, y, w, h); if (i === 4 && j === 1) { tinta(g, '#a98a5e').fillRect(x + w * 0.1, y + h * 0.1, w * 0.8, h * 0.75); } }
}
export const palavras = (t, cor) => (g, W, H) => letra(g, t, W / 2, H * 0.54, W * 0.94, H * 0.92, cor);

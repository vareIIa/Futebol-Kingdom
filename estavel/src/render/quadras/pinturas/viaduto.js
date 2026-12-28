// As pinturas da Quadra do Viaduto: os dois pilares, o painel comprido no muro da alça, o letreiro de
// ônibus que virou placar e o carrinho de pipoca. Tudo inventado para o jogo.
import { rng } from '../../env/common.js';
import { letra } from '../../../jogos/monta.js';

const tinta = (g, c) => { g.fillStyle = c; return g; };
const roda = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const poli = (g, P) => { g.beginPath(); P.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
function bola(g, x, y, r, claro, escuro) {
  tinta(g, claro); roda(g, x, y, r); g.save(); g.beginPath(); g.arc(x, y, r, 0, 7); g.clip(); tinta(g, escuro); const penta = (px, py, q, a) => poli(g, Array.from({ length: 5 }, (_, i) => [px + Math.cos(a + i * 1.2566) * q, py + Math.sin(a + i * 1.2566) * q]));
  penta(x, y, r * 0.34, -1.35); g.strokeStyle = escuro; g.lineWidth = r * 0.055; for (let i = 0; i < 5; i++) { const t = -1.35 + i * 1.2566; g.beginPath(); g.moveTo(x + Math.cos(t) * r * 0.34, y + Math.sin(t) * r * 0.34); g.lineTo(x + Math.cos(t) * r * 0.72, y + Math.sin(t) * r * 0.72); g.stroke(); penta(x + Math.cos(t) * r, y + Math.sin(t) * r, r * 0.32, t + Math.PI); } g.restore();
}
// Jato de lata: borda macia, pingo escorrido.
const jato = (g, r, cor, x, y, raio) => { const v = g.createRadialGradient(x, y, 0, x, y, raio); v.addColorStop(0, cor); v.addColorStop(1, cor + '00'); g.fillStyle = v; g.fillRect(x - raio, y - raio, raio * 2, raio * 2); };
const pinga = (g, r, cor, x, y, w, h) => { tinta(g, cor); g.fillRect(x, y, w, h); roda(g, x + w / 2, y + h, w * 0.75); };
// Letra gorda de muro: sombra em degraus, contorno, miolo de duas cores e um brilho.
function gorda(g, t, x, y, w, h, a, b, contorno, sombra) {
  g.save(); g.font = `900 ${h}px Archivo, "Arial Black", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; const m = g.measureText(t).width, k = Math.min(1.25, w / m); g.translate(x, y); g.scale(k, 1); g.lineJoin = 'round';
  g.fillStyle = g.strokeStyle = sombra; g.lineWidth = h * 0.16; for (let i = 7; i > 0; i--) { g.strokeText(t, (i * h * 0.02) / k, i * h * 0.02); } g.strokeStyle = contorno; g.lineWidth = h * 0.15; g.strokeText(t, 0, 0); const v = g.createLinearGradient(0, -h * 0.42, 0, h * 0.42); v.addColorStop(0, a); v.addColorStop(0.48, a); v.addColorStop(0.52, b); v.addColorStop(1, b); g.fillStyle = v; g.fillText(t, 0, 0);
  g.globalAlpha = 0.55; g.fillStyle = '#ffffff'; g.beginPath(); g.rect(-m, -h * 0.33, m * 2, h * 0.07); g.clip(); g.fillText(t, 0, 0); g.restore();
}

// Pilar da esquerda: JOGA, a bola e as faixas em pé.
export function joga(g, W, H) {
  const r = rng(12); tinta(g, '#f2b92e').fillRect(0, 0, W, H); tinta(g, '#d8402f'); poli(g, [[0, H * 0.62], [W, H * 0.18], [W, H * 0.52], [0, H * 0.96]]); tinta(g, '#17324a'); poli(g, [[0, H * 0.96], [W, H * 0.52], [W, H], [0, H]]); tinta(g, '#f6efdc'); poli(g, [[0, H * 0.585], [W, H * 0.145], [W, H * 0.18], [0, H * 0.62]]);
  for (let i = 0; i < 26; i++) { tinta(g, i % 2 ? '#d8402f' : '#f6efdc'); roda(g, r() * W, H * 0.40 * r(), 2 + 5 * r()); } bola(g, W * 0.55, H * 0.60, W * 0.31, '#f8f3e6', '#1b1b22'); gorda(g, 'JOGA', W * 0.5, H * 0.21, W * 0.80, H * 0.26, '#2fb3a8', '#1d6f86', '#f8f3e6', '#1b1b22');
  g.strokeStyle = '#f8f3e6'; g.lineWidth = W * 0.022; g.lineCap = 'round'; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(W * 0.06, H * (0.70 + i * 0.045)); g.lineTo(W * (0.20 - i * 0.02), H * (0.655 + i * 0.042)); g.stroke(); } for (let i = 0; i < 5; i++) pinga(g, r, '#2fb3a8', W * (0.16 + 0.68 * r()), H * 0.31, 5, H * (0.03 + 0.06 * r()));
}
// Pilar da direita: faixas na diagonal e o dez no disco.
export function dez(g, W, H) {
  const c = ['#f2b92e', '#2fb3a8', '#f6efdc'], p = H * 0.115; tinta(g, '#1d2c46').fillRect(0, 0, W, H); for (let i = -4; i < 16; i++) { tinta(g, c[((i % 3) + 3) % 3]); const y = i * p * 1.12; poli(g, [[0, y], [W, y - W * 0.75], [W, y - W * 0.75 + p], [0, y + p]]); }
  tinta(g, '#f6efdc'); roda(g, W / 2, H * 0.44, W * 0.415); tinta(g, '#17181f'); roda(g, W / 2, H * 0.44, W * 0.37); letra(g, '10', W / 2, H * 0.44, W * 0.52, W * 0.56, '#f2b92e'); tinta(g, '#d8402f'); poli(g, [[W * 0.5, H * 0.70], [W * 0.62, H * 0.80], [W * 0.56, H * 0.80], [W * 0.56, H * 0.90], [W * 0.44, H * 0.90], [W * 0.44, H * 0.80], [W * 0.38, H * 0.80]]);
}

// O painel comprido da alça: a cidade de ponta-cabeça, o tênis que chuta e a frase.
export function painel(g, W, H) {
  const r = rng(77), v = g.createLinearGradient(0, 0, W, 0); [['#2a1f5c', 0], ['#5b2f86', 0.22], ['#c23f76', 0.42], ['#f0803c', 0.60], ['#2fa79c', 0.82], ['#17506e', 1]].forEach(([c, k]) => v.addColorStop(k, c)); g.fillStyle = v; g.fillRect(0, 0, W, H);
  // Ondas largas atravessando tudo.
  [['#f2b92e', 0.26, 0.10], ['#1b1840', 0.80, 0.13], ['#f6efdc', 0.93, 0.03]].forEach(([c, y, e], k) => { tinta(g, c); g.globalAlpha = k === 0 ? 0.85 : 1; g.beginPath(); for (let x = 0; x <= W; x += 10) g.lineTo(x, H * (y + 0.10 * Math.sin(x * 0.0052 + k * 2) + 0.03 * Math.sin(x * 0.017 + k))); for (let x = W; x >= 0; x -= 10) g.lineTo(x, H * (y + e + 0.10 * Math.sin(x * 0.0052 + k * 2 + 0.5) + 0.03 * Math.sin(x * 0.013 + k))); g.fill(); }); g.globalAlpha = 1;
  for (let i = 0; i < 70; i++) jato(g, r, ['#ffffff', '#f2b92e', '#2fb3a8', '#d8402f'][i % 4], r() * W, r() * H, 6 + 26 * r());
  { // o prédio pendurado do teto, janela acesa
    let x = W * 0.015; while (x < W * 0.21) { const w = W * (0.014 + 0.014 * r()), h = H * (0.25 + 0.42 * r()); tinta(g, '#161233').fillRect(x, 0, w, h); for (let j = 0; j < h / 26 - 1; j++) for (let i = 0; i < 2; i++) if (r() < 0.55) tinta(g, '#ffd25c').fillRect(x + w * (0.2 + i * 0.36), 12 + j * 26, w * 0.2, 12); x += w * 1.08; } }
  { // o tênis chutando: sola, cano, cadarço, e a bola com rastro
    g.save(); g.translate(W * 0.255, H * 0.64); g.rotate(-0.32); const u = H / 100; tinta(g, '#17181f'); poli(g, [[-34 * u, -24 * u], [-12 * u, -30 * u], [-6 * u, -14 * u], [16 * u, -5 * u], [33 * u, 0], [38 * u, 9 * u], [36 * u, 18 * u], [-35 * u, 18 * u]]); tinta(g, '#e5483a'); poli(g, [[-31 * u, -21 * u], [-14 * u, -26 * u], [-8 * u, -11 * u], [15 * u, -2 * u], [31 * u, 3 * u], [34 * u, 9 * u], [-31 * u, 9 * u]]); tinta(g, '#f6efdc').fillRect(-33 * u, 9 * u, 69 * u, 6 * u); poli(g, [[-24 * u, 9 * u], [-6 * u, 9 * u], [6 * u, -5 * u], [-4 * u, -9 * u]]); g.strokeStyle = '#f6efdc'; g.lineWidth = 2 * u; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo((-9 + i * 5) * u, (-14 + i * 2.6) * u); g.lineTo((-4 + i * 5) * u, (-5 + i * 2.2) * u); g.stroke(); } tinta(g, '#2f9fb8'); poli(g, [[-33 * u, -24 * u], [-12 * u, -30 * u], [-16 * u, -62 * u], [-36 * u, -58 * u]]); g.restore();
    for (let i = 0; i < 5; i++) { g.globalAlpha = 0.25 + 0.12 * i; tinta(g, '#f6efdc'); roda(g, W * (0.292 + i * 0.012), H * (0.50 - i * 0.045), H * (0.05 + 0.018 * i)); } g.globalAlpha = 1; bola(g, W * 0.352, H * 0.25, H * 0.17, '#f8f3e6', '#1b1b22'); }
  gorda(g, 'AQUI EMBAIXO', W * 0.60, H * 0.30, W * 0.37, H * 0.40, '#f8f3e6', '#ffd25c', '#1b1840', '#c23f76'); gorda(g, 'O JOGO É ALTO', W * 0.60, H * 0.70, W * 0.40, H * 0.40, '#ffd25c', '#f0803c', '#1b1840', '#17506e'); for (let i = 0; i < 16; i++) pinga(g, r, i % 2 ? '#1b1840' : '#ffd25c', W * (0.42 + 0.36 * r()), H * 0.86, 5, H * (0.02 + 0.08 * r()));
  { // a pipa com a rabiola de estrela
    g.save(); g.translate(W * 0.885, H * 0.36); g.rotate(0.35); const u = H / 100; tinta(g, '#17181f'); poli(g, [[0, -32 * u], [25 * u, 0], [0, 32 * u], [-25 * u, 0]]); tinta(g, '#f2b92e'); poli(g, [[0, -28 * u], [21 * u, 0], [0, 0]]); poli(g, [[0, 28 * u], [-21 * u, 0], [0, 0]]); tinta(g, '#e5483a'); poli(g, [[0, -28 * u], [-21 * u, 0], [0, 0]]); poli(g, [[0, 28 * u], [21 * u, 0], [0, 0]]); g.restore(); g.strokeStyle = '#f6efdc'; g.lineWidth = 4; g.beginPath(); g.moveTo(W * 0.875, H * 0.66); g.bezierCurveTo(W * 0.90, H * 0.86, W * 0.93, H * 0.60, W * 0.97, H * 0.82); g.stroke();
    const estrela = (x, y, q) => poli(g, Array.from({ length: 10 }, (_, i) => { const a = i * 0.6283 - 1.57, k = i % 2 ? q * 0.45 : q; return [x + Math.cos(a) * k, y + Math.sin(a) * k]; })); tinta(g, '#ffd25c'); for (const [x, y, q] of [[0.905, 0.76, 0.06], [0.94, 0.70, 0.045], [0.975, 0.24, 0.08], [0.83, 0.16, 0.05]]) estrela(W * x, H * y, H * q); }
}

// Letreiro de ônibus aposentado: ponto de luz âmbar, uma linha só.
export const letreiroPlacar = (a, b, texto) => (g, W, H) => {
  tinta(g, '#0c0b0d').fillRect(0, 0, W, H); const q = H / 22; letra(g, 'CASA', W * 0.16, H * 0.52, W * 0.25, H * 0.56, '#ff9a2c'); letra(g, 'FORA', W * 0.84, H * 0.52, W * 0.25, H * 0.56, '#ff9a2c'); letra(g, String(a), W * 0.39, H * 0.52, W * 0.13, H * 0.80, '#ffc04a'); letra(g, String(b), W * 0.61, H * 0.52, W * 0.13, H * 0.80, '#ffc04a'); letra(g, 'x', W * 0.5, H * 0.52, W * 0.06, H * 0.42, '#ff9a2c'); if (texto) letra(g, texto, W * 0.5, H * 0.9, W * 0.3, H * 0.16, '#ff9a2c');
  tinta(g, '#0c0b0d'); for (let x = 0; x < W; x += q) g.fillRect(x, 0, q * 0.26, H); for (let y = 0; y < H; y += q) g.fillRect(0, y, W, q * 0.26);
};

export function pipoca(g, W, H) { for (let i = 0; i < 9; i++) tinta(g, i % 2 ? '#f6efdc' : '#d8402f').fillRect((i * W) / 9, 0, W / 9 + 1, H); tinta(g, '#f2b92e'); g.beginPath(); g.ellipse(W / 2, H / 2, W * 0.42, H * 0.30, 0, 0, 7); g.fill(); letra(g, 'PIPOCA', W / 2, H * 0.5, W * 0.7, H * 0.36, '#8c241c'); }

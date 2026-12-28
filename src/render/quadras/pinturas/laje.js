// As pinturas da Laje da pensão: o gato que equilibra a lua, o letreiro de pé, o placar de plaquinha,
// as camisas do varal e as janelas dos prédios lá longe.
import { rng } from '../../env/common.js';
import { letra } from '../../../jogos/monta.js';

const tinta = (g, c) => { g.fillStyle = c; return g; };
const roda = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };

// O mural da casinha: um gato sentado na caixa-d'água, com a lua cheia de gomos na ponta do focinho.
export function gato(g, W, H) {
  const r = rng(808), u = W / 100, faixa = [['#1a1546', 0], ['#2c2168', 0.22], ['#4c2f86', 0.42], ['#8a3f86', 0.58], ['#d95a6e', 0.72], ['#f59a5a', 0.83]];
  for (const [c, y] of faixa) { tinta(g, c).beginPath(); g.moveTo(0, y * H); for (let x = 0; x <= W; x += 16) g.lineTo(x, y * H + Math.sin(x * 0.012 + y * 9) * 10); g.lineTo(W, H); g.lineTo(0, H); g.fill(); }
  tinta(g, '#fff1c9'); for (let i = 0; i < 46; i++) roda(g, r() * W, r() * H * 0.5, 1.5 + 2.6 * r());
  // Casario em silhueta, com janela acesa.
  for (let k = 0; k < 2; k++) { let x = -10; while (x < W) { const w = (6 + 8 * r()) * u, h = (k ? 9 : 16) * u + 9 * u * r(); tinta(g, k ? '#150f38' : '#3a2470').fillRect(x, H - h, w + 1, h); for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) if (r() < 0.4) tinta(g, r() < 0.5 ? '#ffc65c' : '#58d6c9').fillRect(x + w * (0.16 + i * 0.28), H - h + (2 + j * 4.4) * u, w * 0.15, 2 * u); x += w; } }
  // Caixa-d'água em que ele senta.
  tinta(g, '#2ab3aa').beginPath(); g.moveTo(26 * u, H); g.lineTo(23 * u, H - 20 * u); g.lineTo(69 * u, H - 20 * u); g.lineTo(66 * u, H); g.fill(); tinta(g, '#1c7f86').fillRect(52 * u, H - 20 * u, 17 * u, 20 * u); tinta(g, '#7be8d8'); g.beginPath(); g.ellipse(46 * u, H - 20.5 * u, 24.5 * u, 3.4 * u, 0, 0, 7); g.fill();
  const lx = 63 * u, ly = 25 * u, R = 17 * u; // a lua
  for (let i = 5; i > 0; i--) { g.globalAlpha = 0.10; tinta(g, '#ffe9a8'); roda(g, lx, ly, R + i * 3.4 * u); } g.globalAlpha = 1; tinta(g, '#fff4d2'); roda(g, lx, ly, R); g.save(); g.beginPath(); g.arc(lx, ly, R, 0, 7); g.clip(); tinta(g, '#2c2168');
  const penta = (x, y, q, a) => { g.beginPath(); for (let i = 0; i < 5; i++) g.lineTo(x + Math.cos(a + i * 1.2566) * q, y + Math.sin(a + i * 1.2566) * q); g.fill(); }; penta(lx, ly, R * 0.33, -1.35); g.strokeStyle = '#2c2168'; g.lineWidth = R * 0.05; for (let i = 0; i < 5; i++) { const t = -1.35 + i * 1.2566; g.beginPath(); g.moveTo(lx + Math.cos(t) * R * 0.33, ly + Math.sin(t) * R * 0.33); g.lineTo(lx + Math.cos(t) * R * 0.74, ly + Math.sin(t) * R * 0.74); g.stroke(); penta(lx + Math.cos(t) * R, ly + Math.sin(t) * R, R * 0.31, t + Math.PI); } g.restore();
  // O gato, sentado de lado, focinho para cima.
  g.save(); g.translate(43 * u, H - 21 * u); const p = new Path2D(`M${-13 * u} 0 C${-19 * u} ${-13 * u} ${-13 * u} ${-24 * u} ${-4 * u} ${-29 * u} C${-6 * u} ${-35 * u} ${-3 * u} ${-41 * u} ${3 * u} ${-42 * u} L${0.5 * u} ${-48 * u} L${7 * u} ${-44.5 * u} L${11.5 * u} ${-49 * u} L${12 * u} ${-42 * u} C${17 * u} ${-39 * u} ${17 * u} ${-34 * u} ${13 * u} ${-31.5 * u} C${11 * u} ${-28 * u} ${10.5 * u} ${-26 * u} ${11 * u} ${-20 * u} L${12.5 * u} ${-2 * u} L${17 * u} ${-1.5 * u} L${17 * u} 0 Z`);
  tinta(g, '#120d2c').fill(p); g.save(); g.clip(p); tinta(g, '#f08a3c'); for (let i = 0; i < 6; i++) { g.beginPath(); g.ellipse(-15 * u, (-4 - i * 5.2) * u, 13 * u, 1.5 * u, 0.32, 0, 7); g.fill(); } g.restore(); g.strokeStyle = '#120d2c'; g.lineWidth = 4 * u; g.lineCap = 'round'; g.beginPath(); g.moveTo(-11 * u, -2.5 * u); g.bezierCurveTo(-26 * u, 2 * u, -31 * u, -9 * u, -24 * u, -15 * u); g.bezierCurveTo(-20 * u, -19 * u, -26 * u, -25 * u, -30 * u, -21 * u); g.stroke();
  tinta(g, '#ffd23f'); g.beginPath(); g.ellipse(8.6 * u, -39 * u, 2.5 * u, 1.9 * u, -0.2, 0, 7); g.fill(); tinta(g, '#120d2c'); g.beginPath(); g.ellipse(9.4 * u, -39.2 * u, 0.7 * u, 1.8 * u, 0, 0, 7); g.fill(); tinta(g, '#f59a9a'); roda(g, 15.4 * u, -36.4 * u, 0.9 * u); g.strokeStyle = '#fff4d2'; g.lineWidth = 0.35 * u; for (const a of [-0.3, 0, 0.3]) { g.beginPath(); g.moveTo(13 * u, -35.5 * u); g.lineTo(5.5 * u, (-34.5 + a * 9) * u); g.stroke(); } g.restore();
  letra(g, 'SOBE QUE', 23 * u, 17 * u, 38 * u, 14 * u, '#ff6f61'); letra(g, 'TEM JOGO', 23 * u, 30 * u, 38 * u, 14 * u, '#fff4d2');
}

// PENSÃO, uma letra embaixo da outra, em tubo de luz.
export const pensao = (g, W, H) => {
  tinta(g, '#160f1f').fillRect(0, 0, W, H); g.strokeStyle = '#ff5a4a'; g.lineWidth = W * 0.035; g.shadowColor = '#ff3a2c'; g.shadowBlur = W * 0.12; g.strokeRect(W * 0.08, W * 0.08, W * 0.84, H - W * 0.16);
  [...'PENSÃO'].forEach((l, i) => { const y = H * (0.115 + i * 0.154); letra(g, l, W / 2, y, W * 0.66, H * 0.155, '#ff4a3a'); g.shadowBlur = 0; letra(g, l, W / 2, y, W * 0.6, H * 0.140, '#ffd9c8'); g.shadowBlur = W * 0.12; letra(g, l, W / 2, y, W * 0.56, H * 0.132, '#ff6a58'); }); g.shadowBlur = 0;
};

// Placar de tábua: plaquinhas de número penduradas em dois pregos.
export const plaquinhas = (a, b, texto) => (g, W, H) => {
  const r = rng(5); tinta(g, '#5a3a5e').fillRect(0, 0, W, H); for (let i = 0; i < 4; i++) { tinta(g, ['#6a4870', '#5f3f66', '#6f4c74', '#643f69'][i]).fillRect(0, (i * H) / 4 + 3, W, H / 4 - 5); } tinta(g, '#efe3c6').fillRect(0, 0, W, H * 0.055); g.fillRect(0, H * 0.945, W, H * 0.055);
  letra(g, 'DA LAJE', W * 0.26, H * 0.19, W * 0.4, H * 0.18, '#ffd23f'); letra(g, 'DE FORA', W * 0.74, H * 0.19, W * 0.4, H * 0.18, '#67e0d0');
  for (const [n, cx, cor] of [[a, 0.26, '#d8402f'], [b, 0.74, '#17505e']]) { const t = String(n), w = W * 0.155; [...t].forEach((c, i) => { const x = W * cx + (i - (t.length - 1) / 2) * w * 1.08; g.save(); g.translate(x, H * 0.32); g.rotate((r() - 0.5) * 0.05); tinta(g, 'rgba(0,0,0,0.35)').fillRect(-w / 2 + 6, 8, w, H * 0.56); tinta(g, '#f6efdc').fillRect(-w / 2, 0, w, H * 0.56); tinta(g, '#2b2320'); roda(g, 0, H * 0.035, H * 0.014); letra(g, c, 0, H * 0.31, w * 0.86, H * 0.5, cor); g.restore(); }); }
  letra(g, 'X', W / 2, H * 0.6, W * 0.08, H * 0.2, '#efe3c6'); if (texto) letra(g, texto, W / 2, H * 0.90, W * 0.7, H * 0.09, '#efe3c6');
};

// Três camisas no varal, com número. Só o recorte delas.
export function camisas(g, W, H) {
  [['#e5483a', '#f6efdc', '7'], ['#2ab3aa', '#f6efdc', '10'], ['#f2c230', '#2b2320', '5']].forEach(([c, d, n], i) => {
    const w = W / 3, x = i * w, m = (u, v) => [x + w * u, H * v], P = [[0.30, 0.02], [0.42, 0.05], [0.50, 0.09], [0.58, 0.05], [0.70, 0.02], [0.97, 0.20], [0.86, 0.40], [0.75, 0.33], [0.76, 0.96], [0.62, 0.985], [0.50, 0.955], [0.38, 0.985], [0.24, 0.96], [0.25, 0.33], [0.14, 0.40], [0.03, 0.20]].map((q) => m(...q));
    const forma = () => { g.beginPath(); P.forEach((q, k) => (k ? g.lineTo(...q) : g.moveTo(...q))); g.closePath(); }; tinta(g, c); forma(); g.fill(); g.save(); forma(); g.clip();
    tinta(g, d); g.fillRect(x + w * 0.24, H * 0.44, 0, 0); g.save(); g.translate(...m(0.08, 0.30)); g.rotate(0.72); g.fillRect(-w * 0.14, 0, w * 0.3, H * 0.035); g.restore(); g.save(); g.translate(...m(0.92, 0.30)); g.rotate(-0.72); g.fillRect(-w * 0.16, 0, w * 0.3, H * 0.035); g.restore(); for (let k = 0; k < 7; k++) { g.fillStyle = k % 2 ? 'rgba(255,255,255,0.10)' : 'rgba(20,10,40,0.13)'; g.beginPath(); g.moveTo(x + w * (0.25 + k * 0.075), H * 0.3); g.lineTo(x + w * (0.29 + k * 0.08), H); g.lineTo(x + w * (0.24 + k * 0.08), H); g.fill(); } g.restore(); letra(g, n, ...m(0.5, 0.52), w * 0.4, H * 0.42, d);
  });
}

// Fachada de prédio para repetir: 16 janelas de largura, 24 andares. luzes: só as acesas, nos mesmos lugares.
export const janelas = (luzes) => (g, W, H) => {
  const r = rng(41), cw = W / 16, ch = H / 24; if (!luzes) { tinta(g, '#d9d4cc').fillRect(0, 0, W, H); for (let j = 0; j < 24; j++) tinta(g, 'rgba(60,50,80,0.16)').fillRect(0, j * ch, W, ch * 0.12); }
  for (let i = 0; i < 16; i++) for (let j = 0; j < 24; j++) { const v = r(), t = r(), x = (i + 0.22) * cw, y = (j + 0.28) * ch, w = cw * 0.56, h = ch * 0.48; if (!luzes) { tinta(g, t < 0.3 ? '#4d5470' : '#3a4160').fillRect(x, y, w, h); tinta(g, 'rgba(255,255,255,0.22)').fillRect(x, y + h, w, ch * 0.05); } else if (v < 0.46) { tinta(g, t < 0.66 ? '#ffc65c' : t < 0.86 ? '#ff9d4a' : '#9fd8ff').fillRect(x, y, w, h); if (t < 0.4) tinta(g, 'rgba(80,30,10,0.45)').fillRect(x + w * (t < 0.2 ? 0 : 0.6), y, w * 0.4, h); } }
};

// A lua cheia, só para a noite.
export function lua(g, W) { const c = W / 2, v = g.createRadialGradient(c, c, W * 0.10, c, c, c); v.addColorStop(0, 'rgba(255,236,190,0.55)'); v.addColorStop(0.45, 'rgba(255,214,170,0.14)'); v.addColorStop(1, 'rgba(255,200,170,0)'); tinta(g, v).fillRect(0, 0, W, W); tinta(g, '#fff3d6'); roda(g, c, c, W * 0.17); tinta(g, 'rgba(214,190,150,0.55)'); for (const [x, y, r] of [[-0.06, -0.05, 0.045], [0.05, 0.03, 0.06], [-0.03, 0.08, 0.035], [0.08, -0.07, 0.025]]) roda(g, c + x * W, c + y * W, r * W); }

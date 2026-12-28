// As pinturas da Rua de Cima, desenhadas num canvas: o mural do muro cego, a parede de cartazes da
// padaria, os letreiros, o placar de giz no portão e a cidade lá embaixo.
import { rng } from '../../env/common.js';
import { letra } from '../../../jogos/monta.js';

const tinta = (g, c) => { g.fillStyle = c; return g; };
const caminho = (g, P) => { g.beginPath(); P.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
// Membro do boneco: traço grosso de ponta redonda.
const membro = (g, cor, w, ...P) => { g.strokeStyle = cor; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); P.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };

function bola(g, x, y, r, claro, escuro) {
  tinta(g, claro).beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.save(); g.beginPath(); g.arc(x, y, r, 0, 7); g.clip(); tinta(g, escuro);
  const penta = (px, py, q, a) => { g.beginPath(); for (let i = 0; i < 5; i++) { const t = a + (i * 2 * Math.PI) / 5; g.lineTo(px + Math.cos(t) * q, py + Math.sin(t) * q); } g.fill(); };
  penta(x, y, r * 0.34, -Math.PI / 2); g.strokeStyle = escuro; g.lineWidth = r * 0.045;
  for (let i = 0; i < 5; i++) { const t = -Math.PI / 2 + (i * 2 * Math.PI) / 5; g.beginPath(); g.moveTo(x + Math.cos(t) * r * 0.34, y + Math.sin(t) * r * 0.34); g.lineTo(x + Math.cos(t) * r * 0.72, y + Math.sin(t) * r * 0.72); g.stroke(); penta(x + Math.cos(t) * r * 1.0, y + Math.sin(t) * r * 1.0, r * 0.32, t + Math.PI); }
  g.restore();
}
// Casa de fachada reta, uma cor chapada, janelas de outra.
function casa(g, x, y, w, h, c, r) {
  tinta(g, c).fillRect(x, y, w, h); tinta(g, 'rgba(20,24,40,0.22)').fillRect(x + w * 0.72, y, w * 0.28, h);
  const n = Math.max(1, Math.round(w / 62)), m = Math.max(1, Math.round(h / 74)); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { if (r() < 0.18) continue; const jx = x + ((i + 0.5) * w) / n - 13, jy = y + 16 + j * 70; tinta(g, r() < 0.4 ? '#ffd166' : '#17324a').fillRect(jx, jy, 26, 32); }
}

// O menino que pega a bola no ar por cima do morro de casas. A bola é o sol.
export function mural(g, W, H) {
  const r = rng(2024), faixa = ['#0e3b4d', '#14606b', '#2a8c82', '#f2b14c', '#ee8a3d', '#e2603a'];
  faixa.forEach((c, i) => { tinta(g, c).beginPath(); const y = [0, 0.16, 0.30, 0.44, 0.56, 0.68][i] * H; g.moveTo(0, y); for (let x = 0; x <= W; x += 32) g.lineTo(x, y + Math.sin(x * 0.0034 + i * 1.7) * 26); g.lineTo(W, H); g.lineTo(0, H); g.fill(); });
  const sx = W * 0.665, sy = H * 0.345, sr = H * 0.27; // o sol
  for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.283; tinta(g, i % 2 ? 'rgba(255,214,102,0.55)' : 'rgba(255,236,179,0.35)'); caminho(g, [[sx + Math.cos(a - 0.07) * sr * 1.14, sy + Math.sin(a - 0.07) * sr * 1.14], [sx + Math.cos(a + 0.07) * sr * 1.14, sy + Math.sin(a + 0.07) * sr * 1.14], [sx + Math.cos(a) * sr * (1.5 + 0.35 * (i % 3)), sy + Math.sin(a) * sr * (1.5 + 0.35 * (i % 3))]]); }
  bola(g, sx, sy, sr, '#fff1c9', '#c8452d');
  // Morro em três camadas de casas.
  const pal = [['#7b3b4e', '#9c4a4c', '#5b3a5e', '#8a5a4a'], ['#d9573b', '#f0c15a', '#2f7f86', '#e98f5b', '#c94f6d'], ['#f6e7c1', '#1f5f7a', '#ef6f4c', '#f3b63f', '#58a58c', '#d9486a']];
  for (let k = 0; k < 3; k++) { let x = -30; const y0 = H * [0.60, 0.69, 0.79][k]; while (x < W) { const w = 70 + r() * (70 + 40 * k), h = 90 + r() * 110, y = y0 + Math.sin(x * 0.0031 + k * 2) * 60 - h * 0.35; casa(g, x, y, w, H - y, pal[k][Math.floor(r() * pal[k].length)], r); if (r() < 0.35) { tinta(g, '#2f6fb0').fillRect(x + w * 0.2, y - 30, 34, 30); } else if (r() < 0.3) { g.strokeStyle = '#17324a'; g.lineWidth = 5; g.beginPath(); g.moveTo(x + w * 0.5, y); g.lineTo(x + w * 0.5, y - 54); g.moveTo(x + w * 0.5 - 20, y - 46); g.lineTo(x + w * 0.5 + 20, y - 46); g.stroke(); } x += w + 2; } }
  // O menino, de lado, no voleio: um pé no ar atrás da bola-sol.
  const X = W * 0.36, Y = H * 0.46, pele = '#7a4326', luz = '#a4623a', cam = '#ffd23f', cal = '#1d4e89', p = (x, y) => [X + x * H / 1000, Y + y * H / 1000], w = (v) => (v * H) / 1000;
  g.save(); g.globalAlpha = 0.28; g.strokeStyle = '#fff1c9'; g.lineWidth = w(16); g.lineCap = 'round'; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(...p(40, 60), w(430 + i * 46), -1.0 + i * 0.05, -0.12 - i * 0.07); g.stroke(); } g.restore();
  membro(g, pele, w(62), p(-60, 170), p(-210, 270), p(-330, 180)); membro(g, '#5c3019', w(50), p(-330, 180), p(-392, 210)); // perna de apoio, dobrada no ar
  membro(g, pele, w(54), p(-40, -120), p(-190, -170), p(-270, -300)); tinta(g, pele).beginPath(); g.arc(...p(-278, -322), w(36), 0, 7); g.fill(); // braço de trás
  membro(g, cal, w(104), p(-50, 120), p(-130, 205)); // calção
  tinta(g, cam); caminho(g, [p(-108, -170), p(66, -196), p(96, -70), p(74, 128), p(-104, 146), p(-140, -20)]); g.strokeStyle = cam; g.lineWidth = w(38); g.lineJoin = 'round'; g.stroke();
  tinta(g, 'rgba(200,120,20,0.45)'); caminho(g, [p(-108, -170), p(-60, -180), p(-52, 146), p(-104, 146), p(-140, -20)]); letra(g, '10', ...p(-4, -10), w(150), w(150), '#1d4e89');
  membro(g, cal, w(108), p(0, 128), p(150, 96)); membro(g, luz, w(66), p(168, 92), p(330, 40), p(470, -66)); membro(g, luz, w(46), p(470, -66), p(520, -128)); // a perna que chuta
  membro(g, luz, w(54), p(58, -150), p(196, -96), p(268, -210)); tinta(g, luz).beginPath(); g.arc(...p(274, -232), w(36), 0, 7); g.fill(); // braço da frente
  membro(g, pele, w(60), p(-10, -200), p(2, -250)); tinta(g, luz).beginPath(); g.ellipse(...p(24, -318), w(84), w(96), 0.1, 0, 7); g.fill();
  tinta(g, '#1b1210'); g.beginPath(); g.ellipse(...p(6, -372), w(98), w(66), -0.12, 0, 7); g.fill(); for (let i = 0; i < 40; i++) { const a = 2.95 + (i / 40) * 3.1, d = 84 + 22 * r(); g.beginPath(); g.arc(...p(10 + Math.cos(a) * d * 1.04, -350 + Math.sin(a) * d), w(22 + 12 * r()), 0, 7); g.fill(); } tinta(g, luz).beginPath(); g.ellipse(...p(-46, -306), w(19), w(25), 0.2, 0, 7); g.fill(); tinta(g, pele).beginPath(); g.ellipse(...p(-46, -304), w(9), w(13), 0.2, 0, 7); g.fill(); tinta(g, '#1b1210'); g.fillRect(...p(44, -366), w(46), w(9));
  tinta(g, '#fff'); g.beginPath(); g.ellipse(...p(66, -330), w(15), w(11), 0, 0, 7); g.fill(); tinta(g, '#1b1210').beginPath(); g.arc(...p(71, -331), w(7), 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = w(12); g.beginPath(); g.arc(...p(58, -300), w(36), 0.35, 1.25); g.stroke();
  // Pipas.
  for (const [x, y, s, c, d, t] of [[0.10, 0.17, 66, '#ff5d73', '#ffd23f', 1], [0.90, 0.13, 54, '#ffd23f', '#1d4e89', -1], [0.045, 0.40, 36, '#f6e7c1', '#e2603a', 1]]) { const px = x * W, py = y * H; tinta(g, c); caminho(g, [[px, py - s], [px + s * 0.72, py], [px, py + s], [px - s * 0.72, py]]); tinta(g, d); caminho(g, [[px, py - s], [px + s * 0.72, py], [px, py]]); caminho(g, [[px, py + s], [px - s * 0.72, py], [px, py]]); g.strokeStyle = '#f6e7c1'; g.lineWidth = 4; g.beginPath(); g.moveTo(px, py + s); for (let i = 1; i < 9; i++) g.lineTo(px + t * (i * 13 + Math.sin(i * 1.3) * 16), py + s + i * 22); g.stroke(); }
  // Barrado de triângulos e a frase.
  const bh = H * 0.085, bt = bh * 0.9; tinta(g, '#0e3b4d').fillRect(0, H - bh, W, bh); for (let x = 0, i = 0; x < W; x += bt, i++) { tinta(g, ['#ffd23f', '#ef6f4c', '#58a58c', '#f6e7c1'][i % 4]); caminho(g, i % 2 ? [[x, H], [x + bt, H], [x + bt / 2, H - bh * 0.86]] : [[x, H - bh], [x + bt, H - bh], [x + bt / 2, H - bh * 0.14]]); }
  g.save(); g.translate(W * 0.795, H * 0.775); g.rotate(-0.035); for (const [t, y, h, q] of [['BOLA NO ALTO,', -H * 0.052, H * 0.125, '#fff1c9'], ['PÉ NO CHÃO', H * 0.062, H * 0.125, '#ffd23f']]) { letra(g, t, 6, y + 8, W * 0.36, h, '#0e2233'); letra(g, t, 0, y, W * 0.36, h, q); } g.restore();
}

// Parede da padaria: cartaz em cima de cartaz.
export function cartazes(g, W, H) {
  const r = rng(55), papel = (x, y, w, h, a, c, f) => { g.save(); g.translate(x * W, y * H); g.rotate(a); const pw = w * W, ph = h * H; g.shadowColor = 'rgba(0,0,0,0.35)'; g.shadowBlur = 10; g.shadowOffsetY = 3; tinta(g, c).fillRect(-pw / 2, -ph / 2, pw, ph); g.shadowColor = 'transparent'; f(pw, ph); for (let i = 0; i < 5; i++) { g.fillStyle = `rgba(90,70,40,${0.05 + 0.07 * r()})`; g.fillRect(-pw / 2 + r() * pw, -ph / 2, 2 + r() * 5, ph); } g.restore(); };
  for (let i = 0; i < 16; i++) papel(0.06 + 0.88 * r(), 0.12 + 0.74 * r(), 0.10 + 0.07 * r(), 0.24 + 0.14 * r(), (r() - 0.5) * 0.16, ['#d8cdb0', '#c9b993', '#e6dcc2', '#cfa98a', '#b9c4b4'][i % 5], (w, h) => { for (let k = 0; k < 4; k++) tinta(g, 'rgba(60,45,40,0.35)').fillRect(-w * 0.4, -h * 0.35 + k * h * 0.18, w * (0.4 + 0.4 * r()), h * 0.08); });
  const L = (t, y, h, c, w = 0.88) => (pw, ph) => letra(g, t, 0, y * ph, pw * w, h * ph, c), tudo = (...F) => (w, h) => F.forEach((f) => f(w, h));
  papel(0.13, 0.42, 0.20, 0.60, -0.03, '#f2c230', tudo((w, h) => tinta(g, '#1d2c4d').fillRect(-w / 2, -h / 2, w, h * 0.2), L('FUTSAL', -0.40, 0.17, '#f2c230'), L('NO COLÉGIO', -0.17, 0.12, '#1d2c4d'), L('TER 20H', 0.07, 0.20, '#c23a2b'), L('FALTA UM!', 0.33, 0.17, '#1d2c4d')));
  papel(0.355, 0.50, 0.21, 0.66, 0.025, '#e8e0c8', tudo((w, h) => { tinta(g, '#a9512c').fillRect(-w / 2, h * 0.08, w, h * 0.42); bola(g, 0, h * 0.06, w * 0.24, '#f4efe2', '#2b2320'); }, L('TERRÃO', -0.37, 0.20, '#a9512c'), L('DOMINGO CEDO', 0.31, 0.10, '#f4efe2'), L('LEVE ÁGUA', 0.43, 0.07, '#f4efe2')));
  papel(0.585, 0.40, 0.21, 0.56, -0.015, '#2f8f83', tudo(L('PELADA', -0.33, 0.22, '#fff3d4'), L('RUA DE CIMA', -0.12, 0.12, '#ffd23f'), L('QUEM GANHA', 0.12, 0.15, '#fff3d4'), L('FICA', 0.33, 0.24, '#ffd23f')));
  papel(0.80, 0.52, 0.17, 0.52, 0.045, '#f4efe2', tudo((w, h) => { g.strokeStyle = '#2456a6'; g.lineWidth = 8; g.strokeRect(-w * 0.44, -h * 0.45, w * 0.88, h * 0.9); }, L('TREINO', -0.28, 0.17, '#2456a6', 0.76), L('SEU NONATO', -0.08, 0.10, '#2b2320', 0.76), L('CHEGUE', 0.14, 0.12, '#2b2320', 0.7), L('ANTES DO SOL', 0.30, 0.09, '#2b2320', 0.76)));
  papel(0.925, 0.24, 0.12, 0.36, -0.06, '#ef8a5a', tudo(L('ENTREGA', -0.22, 0.18, '#3a1c12'), L('DE FEIRA', 0.02, 0.18, '#3a1c12'), L('PAGA NO DIA', 0.29, 0.12, '#fff3d4')));
  papel(0.24, 0.87, 0.15, 0.20, 0.03, '#fff3d4', L('PERDEU-SE UM CHINELO', 0, 0.34, '#2b2320'));
}

// Letreiro pintado à mão, com sombra.
export const letreiro = (t, cor, sombra, sub = '', corSub = cor) => (g, W, H) => { const h = sub ? H * 0.62 : H * 0.82, y = sub ? H * 0.36 : H * 0.52; letra(g, t, W / 2 + H * 0.035, y + H * 0.035, W * 0.94, h, sombra); letra(g, t, W / 2, y, W * 0.94, h, cor); if (sub) letra(g, sub, W / 2, H * 0.84, W * 0.8, H * 0.24, corSub, { peso: 700 }); };
export function bolo(g, W, H) { const u = W / 100; tinta(g, '#fff3d4').beginPath(); g.ellipse(50 * u, 84 * u, 46 * u, 9 * u, 0, 0, 7); g.fill(); tinta(g, '#8c3b2a').fillRect(16 * u, 48 * u, 68 * u, 34 * u); tinta(g, '#f7d9c4').fillRect(16 * u, 60 * u, 68 * u, 7 * u); tinta(g, '#fff3d4').fillRect(14 * u, 42 * u, 72 * u, 10 * u); for (let i = 0; i < 6; i++) { g.beginPath(); g.arc((20 + i * 12) * u, 53 * u, 6 * u, 0, 7); g.fill(); } tinta(g, '#d8402f'); for (const x of [32, 50, 68]) { g.beginPath(); g.arc(x * u, 37 * u, 6 * u, 0, 7); g.fill(); } }

// O placar riscado a giz no portão: riscos de quem conta na mão, até vinte; daí em diante, número.
export const giz = (a, b, texto) => (g, W, H) => {
  const r = rng(9 + a * 31 + b * 7), pó = 'rgba(244,240,228,0.92)', risco = (x0, y0, x1, y1, w = 9) => { g.strokeStyle = pó; g.lineCap = 'round'; for (let k = 0; k < 3; k++) { g.globalAlpha = 0.45 + 0.3 * r(); g.lineWidth = w * (0.5 + 0.6 * r()); g.beginPath(); g.moveTo(x0 + (r() - 0.5) * 5, y0 + (r() - 0.5) * 5); g.lineTo(x1 + (r() - 0.5) * 6, y1 + (r() - 0.5) * 6); g.stroke(); } g.globalAlpha = 1; };
  tinta(g, 'rgba(244,240,228,0.10)').beginPath(); g.ellipse(W * 0.5, H * 0.55, W * 0.44, H * 0.4, 0, 0, 7); g.fill(); // giz apagado com a mão
  risco(W * 0.5, H * 0.2, W * 0.5, H * 0.9); risco(W * 0.06, H * 0.27, W * 0.94, H * 0.25);
  g.globalAlpha = 0.95; letra(g, 'NÓS', W * 0.27, H * 0.13, W * 0.36, H * 0.17, pó); letra(g, 'ELES', W * 0.73, H * 0.13, W * 0.36, H * 0.17, pó); g.globalAlpha = 1;
  for (const [n, x0] of [[a, 0.09], [b, 0.56]]) {
    if (n > 20) { letra(g, String(n), (x0 + 0.18) * W, H * 0.6, W * 0.34, H * 0.5, pó); continue; }
    for (let i = 0; i < n; i++) { const c = Math.floor(i / 5), k = i % 5, x = (x0 + 0.185 * (c % 2)) * W, y = (0.34 + 0.285 * Math.floor(c / 2)) * H, w = W * 0.03, h = H * 0.21; if (k < 4) risco(x + k * w, y, x + k * w - 3, y + h, 8); else risco(x - w * 0.7, y + h * 0.85, x + 3.7 * w, y + h * 0.12, 8); }
  }
  if (texto) letra(g, texto, W / 2, H * 0.955, W * 0.7, H * 0.09, pó);
};
export const noChao = (t, seta) => (g, W, H) => { letra(g, t, W * (seta > 0 ? 0.42 : 0.58), H * 0.54, W * 0.78, H * 0.86, '#f6c531'); const x = W * (seta > 0 ? 0.86 : 0.14); tinta(g, '#f6c531'); caminho(g, [[x - seta * W * 0.035, H * 0.16], [x + seta * W * 0.10, H * 0.5], [x - seta * W * 0.035, H * 0.84]]); };

// O que se vê do alto do morro: a cidade espalhada lá embaixo, casa miúda até perder de vista, um punhado
// de prédio no centro e a serra. luzes: só as janelas acesas (para a noite), nos mesmos lugares.
const mistura = (a, b, k) => { const n = (h, i) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16); return `rgb(${[0, 1, 2].map((i) => Math.round(n(a, i) + (n(b, i) - n(a, i)) * k)).join(',')})`; };
export const cidade = (luzes) => (g, W, H) => {
  const r = rng(71), CASA = ['#c06a45', '#d3a578', '#b98660', '#a9563c', '#cdbb9c', '#8fa0a0', '#d9c7a4', '#b07a52', '#c98a5e'], NEVOA = '#d8c2ac';
  if (!luzes) [['#a9b4c6', 0.20, 0.055], ['#9ba6b4', 0.25, 0.04], ['#a3a49f', 0.29, 0.025]].forEach(([c, y, a], k) => { tinta(g, c).beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 12) g.lineTo(x, H * (y - a * Math.sin(x * 0.0031 * (k + 1) + k * 2.1) - a * 0.5 * Math.sin(x * 0.0093 + k * 4))); g.lineTo(W, H); g.fill(); });
  for (let k = 0; k < 24; k++) {
    const f = k / 23, y0 = H * (0.315 + 0.70 * Math.pow(f, 1.55)), s = 4 + 30 * Math.pow(f, 1.35), nevoa = 0.82 * Math.pow(1 - f, 1.3); let x = -10 * r();
    if (!luzes) { tinta(g, mistura('#8c7a66', NEVOA, nevoa)).fillRect(0, y0 - s * 0.4, W, H - y0 + s); }
    while (x < W) {
      const centro = Math.exp(-Math.pow((x - W * 0.62) / (W * 0.12), 2)), torre = f > 0.04 && f < 0.42 && r() < 0.04 + 0.42 * centro, w = s * (torre ? 0.9 + 0.5 * r() : 0.9 + 0.9 * r()), h = s * (torre ? 2.4 + 3.6 * r() * (0.5 + centro) : 0.75 + 0.75 * r()), y = y0 - h + (r() - 0.5) * s * 0.7, c = CASA[Math.floor(r() * CASA.length)], mato = !torre && r() < 0.10;
      if (mato) { if (!luzes) { tinta(g, mistura('#4c6238', NEVOA, nevoa)).beginPath(); g.ellipse(x + w / 2, y0 - s * 0.3, w * 0.62, s * 0.62, 0, 0, 7); g.fill(); } x += w * 0.8; continue; }
      if (!luzes) { tinta(g, mistura(c, NEVOA, nevoa)).fillRect(x, y, w, h + s); tinta(g, mistura('#6a5a58', NEVOA, nevoa * 0.9)).fillRect(x + w * 0.7, y, w * 0.3, h + s); tinta(g, mistura(r() < 0.5 ? '#b9b2a4' : '#a8573a', NEVOA, nevoa)).fillRect(x - s * 0.05, y - s * 0.14, w + s * 0.1, s * 0.16); } else r();
      const q = Math.max(1.1, s * 0.17), nx = Math.max(1, Math.floor(w / (q * 3))), ny = Math.max(1, Math.floor(h / (q * 3))); for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const v = r(), jx = x + ((i + 0.5) * w) / nx - q / 2, jy = y + ((j + 0.45) * h) / ny; if (luzes ? v < 0.36 : v < 0.8) { g.fillStyle = luzes ? (v < 0.07 ? '#cfe0ff' : v < 0.24 ? '#ffc873' : '#ff9d4a') : mistura('#45393f', NEVOA, nevoa); g.fillRect(jx, jy, q, q * 1.25); } }
      x += w + (r() < 0.35 ? s * 0.35 : 0.5);
    }
  }
};
// Amarelinha de giz, deitada na calçada.
export function amarelinha(g, W, H) {
  const r = rng(4), c = W / 9.2, y = H / 2; g.strokeStyle = 'rgba(248,244,232,0.9)'; g.lineWidth = 7; g.lineCap = 'round'; let x = c * 0.3, n = 1; const casa = (cx, cy, k) => { for (let i = 0; i < 2; i++) g.strokeRect(cx + (r() - 0.5) * 5, cy + (r() - 0.5) * 5, c * 0.94, c * 0.94); letra(g, k, cx + c * 0.47, cy + c * 0.5, c * 0.7, c * 0.62, 'rgba(248,244,232,0.9)'); };
  for (const d of [1, 2, 1, 2, 1, 2]) { if (d === 1) casa(x, y - c / 2, String(n++)); else { casa(x, y - c, String(n++)); casa(x, y, String(n++)); } x += c; } g.beginPath(); g.arc(x + c * 0.9, y, c * 1.15, 0, 7); g.stroke(); letra(g, 'CÉU', x + c * 0.9, y, c * 1.7, c * 0.8, 'rgba(248,244,232,0.9)');
}

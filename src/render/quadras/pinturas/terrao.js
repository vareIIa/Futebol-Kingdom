// As pinturas do Terrão do Poeira: a placa do campo, o carrinho de picolé, a serra em volta.
import { rng } from '../../env/common.js';
import { letra } from '../../../jogos/monta.js';

const tinta = (g, c) => { g.fillStyle = c; return g; };

// Tábuas pintadas de branco, com o nome a pincel.
export function placa(g, W, H) {
  const r = rng(31); for (let i = 0; i < 4; i++) { const y = (i * H) / 4; tinta(g, ['#efe7d3', '#e6dcc4', '#f3ecda', '#e2d7bd'][i]).fillRect(0, y, W, H / 4 - 3); for (let k = 0; k < 26; k++) { g.globalAlpha = 0.12 + 0.12 * r(); tinta(g, '#8a6a48').fillRect(r() * W, y + r() * H * 0.24, 40 + 160 * r(), 1.5); } g.globalAlpha = 1; for (const x of [0.03, 0.97]) { tinta(g, '#6a4a35').beginPath(); g.arc(W * x, y + H / 8, 4, 0, 7); g.fill(); } }
  letra(g, 'TERRÃO', W * 0.5 + 5, H * 0.35 + 5, W * 0.80, H * 0.62, 'rgba(90,40,20,0.35)'); letra(g, 'TERRÃO', W * 0.5, H * 0.35, W * 0.80, H * 0.62, '#c8352a'); letra(g, 'DO POEIRA', W * 0.5, H * 0.80, W * 0.84, H * 0.34, '#1f6b45');
  g.globalAlpha = 0.5; for (let i = 0; i < 40; i++) { const x = r() * W, y = H * (0.75 + 0.25 * r()); tinta(g, 'rgba(160,82,45,0.35)').beginPath(); g.ellipse(x, y, 10 + 34 * r(), 4 + 12 * r(), 0, 0, 7); g.fill(); } g.globalAlpha = 1; // barro respingado
}

export function picole(g, W, H) {
  tinta(g, '#bfe6ee').fillRect(0, 0, W, H); tinta(g, '#f7f1e2').fillRect(0, H * 0.70, W, H * 0.30); const cor = [['#e5483a', '#f7a59b'], ['#f2c230', '#fbe79b'], ['#3f9a63', '#9fd8a8'], ['#8a4fa0', '#cfa3dc']];
  cor.forEach(([a, b], i) => { const x = W * (0.17 + i * 0.22), y = H * 0.33, w = W * 0.07, h = H * 0.21; g.save(); g.translate(x, y); g.rotate((i % 2 ? 1 : -1) * 0.14); tinta(g, '#c99a5e').fillRect(-w * 0.22, h * 0.8, w * 0.44, h * 0.75); tinta(g, a).beginPath(); g.roundRect(-w, -h, w * 2, h * 2, [w, w, w * 0.25, w * 0.25]); g.fill(); tinta(g, b).beginPath(); g.roundRect(-w * 0.62, -h * 0.75, w * 0.34, h * 1.35, w * 0.17); g.fill(); g.restore(); });
  letra(g, 'PICOLÉ DA HORA', W / 2, H * 0.85, W * 0.9, H * 0.22, '#c8352a');
}

// A serra em volta: três dobras de morro, mato e casa espalhada. Por cima é vazado (o céu é o da cena).
export function serra(g, W, H) {
  const r = rng(58), onda = (y, a, f, q) => (x) => H * (y - a * Math.sin(x * f + q) - a * 0.45 * Math.sin(x * f * 2.7 + q * 3) - a * 0.18 * Math.sin(x * f * 7.1 + q));
  const camadas = [['#a7b3bd', onda(0.36, 0.13, (2 * Math.PI * 2) / W, 0.7)], ['#93a28c', onda(0.52, 0.10, (2 * Math.PI * 3) / W, 2.4)], ['#7f9063', onda(0.66, 0.075, (2 * Math.PI * 4) / W, 4.1)], ['#76804a', onda(0.82, 0.05, (2 * Math.PI * 5) / W, 1.2)]];
  camadas.forEach(([c, f], k) => {
    tinta(g, c).beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 6) g.lineTo(x, f(x)); g.lineTo(W, H); g.fill(); if (!k) return;
    for (let i = 0; i < 90 + 60 * k; i++) { const x = r() * W, y = f(x) + H * (0.01 + 0.16 * r()), s = (2 + 4 * r()) * (0.7 + k * 0.7); g.globalAlpha = 0.45 + 0.3 * r(); tinta(g, ['#7d9078', '#5f7a48', '#4f6a35'][k - 1]).beginPath(); g.ellipse(x, y, s * 1.7, s, 0, 0, 7); g.fill(); } g.globalAlpha = 1;
    if (k > 1) for (let i = 0; i < 46; i++) { const x = r() * W, y = f(x) + H * (0.02 + 0.10 * r()), s = (3.4 + 2.6 * r()) * (k - 0.6); tinta(g, ['#e6dcc4', '#c9835c', '#d9b98a', '#a8bcc0', '#d9a24a'][Math.floor(r() * 5)]).fillRect(x, y - s, s * 1.7, s); tinta(g, '#a9552f').fillRect(x - s * 0.15, y - s * 1.35, s * 2, s * 0.42); tinta(g, '#4c4238').fillRect(x + s * 0.3, y - s * 0.7, s * 0.3, s * 0.35); }
    if (k === 1) for (let i = 0; i < 3; i++) { const x = W * (0.2 + 0.3 * i); tinta(g, 'rgba(176,120,80,0.6)').beginPath(); g.ellipse(x, f(x) + H * 0.09, W * 0.03, H * 0.035, 0.2, 0, 7); g.fill(); }
  });
}

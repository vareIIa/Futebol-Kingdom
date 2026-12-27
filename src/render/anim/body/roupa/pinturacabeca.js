// Pintura do que vai na cabeça (chapeu.js): bonés, chapéu, gorro e óculos, em mm como o resto da
// roupa (pintura.js). Os bordados são nossos: uma bola e o número 10.
import { lum, shade } from '../../../../data/crests.js';
import { RUA } from './moldes.js';
import { Q, luz, sombra, tomDe } from './pintura.js';

const VOLTA = 560, ALTO = 150, reta = { curva: false };

// Seis gomos com pesponto dos dois lados da emenda, ilhós em cada um e a tira da beirada.
function gomos(p, cor) {
  const tom = tomDe(cor), G = VOLTA / 6; p.tudo(cor, Q(0, 0.90));
  p.volta(() => { for (let i = 0; i < 6; i++) { const x = i * G; p.emenda([[x, -5], [x, ALTO + 5]], { ...reta, forca: 0.35 }); for (const d of [-5, 5]) p.costura([[x + d, -5], [x + d, ALTO + 5]], tom, { ...reta, w: 0.9 }); p.ponto(x + G / 2, 62, 4.6, 3.4, tom, Q(0.7, 0.8)); p.ponto(x + G / 2, 62, 1.9, 1.4, sombra(0.75), Q(-1)); } });
  p.costura([[-20, ALTO - 6], [VOLTA + 20, ALTO - 6]], tom, { ...reta, w: 0.9 });
}
// Aba com as fileiras de pesponto que a deixam dura.
function abas(p, cor, baixo, fileiras) {
  const tom = tomDe(cor);
  for (const [r, c] of [[RUA.aba, cor], [RUA.abaB, baixo]]) p.em(r, 180, 70, () => { p.tudo(c, Q(0, 0.90)); for (let i = 1; i <= fileiras; i++) p.costura([[-5, 6 + (i - 0.5) * 62 / fileiras], [185, 6 + (i - 0.5) * 62 / fileiras]], c === cor ? tom : tomDe(c), { ...reta, w: 0.8 }); p.caixa(-5, -5, 190, 8, sombra(0.14), Q(0.2, 0.9)); });
}
function bola(p, x, y, r, cor, fundo) {
  const em = (k, g) => [x + 1.12 * r * k * Math.cos(g), y - r * k * Math.sin(g)], volta = (n, k, g = 0) => Array.from({ length: n }, (_, i) => em(k, g + 6.2832 * i / n));
  p.area(volta(36, 1.14), sombra(0.22), null); p.area(volta(36, 1), cor, Q(1.1, 0.75)); p.area(volta(5, 0.36, 1.5708), fundo, Q(0.7, 0.8));
  for (let i = 0; i < 5; i++) { const g = 1.5708 + 6.2832 * i / 5; p.risco([em(0.36, g), em(0.72, g)], 1.7, fundo, Q(0.7, 0.8)); p.area([em(0.72, g), em(0.86, g + 0.24), em(1.0, g + 0.18), em(1.0, g - 0.18), em(0.86, g - 0.24)], fundo, Q(0.7, 0.8)); }
  p.risco(volta(36, 0.97), 1.8, cor, Q(1.1, 0.75));
}
function dez(p, x, y, alt, cor, fundo) {
  const f = (w, c, q) => p.com(c, q, (g) => { g.save(); g.translate(x, y); g.scale(1.14, 1); g.font = `900 ${alt}px "Arial Black", Impact, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; if (w) { g.lineWidth = w; g.strokeText('10', 0, 0); } g.fillText('10', 0, 0); g.restore(); });
  f(7, sombra(0.25), null); f(5, shade(fundo, lum(fundo) < 0.1 ? 1.35 : 0.6), Q(0.8, 0.85)); f(0, cor, Q(1.8, 0.7));
}

const CHAPEU = {
  bone(p, { cor, cor2 }) {
    p.em(RUA.chapeu, VOLTA, ALTO, () => { gomos(p, cor); bola(p, VOLTA / 2, 98, 19, cor2, cor); });
    abas(p, cor, shade(cor, 0.9), 6);
  },
  aba_reta(p, { cor, cor2 }) {
    p.em(RUA.chapeu, VOLTA, ALTO, () => { gomos(p, cor); dez(p, VOLTA / 2, 96, 44, cor2, cor); });
    abas(p, cor, shade(cor2, 0.75), 7);
    // O adesivo dourado que ninguém tira.
    p.em(RUA.aba, 180, 70, () => { const [x, y] = [126, 34]; p.ponto(x, y, 15.5, 12.5, sombra(0.25), null); p.ponto(x, y, 14.5, 11.6, 0xe2b23c, Q(0.4, 0.26, 0)); p.risco(Array.from({ length: 33 }, (_, i) => [x + 12 * Math.cos(i * 0.19635), y + 9.6 * Math.sin(i * 0.19635)]), 0.8, 0x5a3f10, null); for (const [d, l] of [[-3.4, 5], [0, 8], [3.4, 5]]) p.risco([[x - l, y + d], [x + l, y + d]], 1.5, 0x5a3f10, null); });
  },
  bucket(p, { cor, cor2 }) {
    const tom = tomDe(cor);
    p.em(RUA.chapeu, VOLTA, ALTO, () => {
      p.tudo(cor, Q(0, 0.92)); const y = ALTO * 0.40;
      p.volta(() => { for (const x of [0, VOLTA / 2]) { p.emenda([[x + VOLTA / 4, y], [x + VOLTA / 4, ALTO + 5]], reta); p.costura([[x + VOLTA / 4 + 5, y], [x + VOLTA / 4 + 5, ALTO + 5]], tom, { ...reta, w: 0.9 }); for (const d of [-14, 14]) { p.ponto(x + VOLTA / 4 + d, 112, 4, 4, shade(cor2, 0.8), Q(0.8, 0.5)); p.ponto(x + VOLTA / 4 + d, 112, 1.8, 1.8, sombra(0.7), Q(-1)); } } });
      p.emenda([[-20, y], [VOLTA + 20, y]], reta); for (const d of [-5, 5]) p.costura([[-20, y + d], [VOLTA + 20, y + d]], tom, { ...reta, w: 0.9 });
      p.emenda([[-20, ALTO - 1], [VOLTA + 20, ALTO - 1]], reta); p.costura([[-20, ALTO - 6], [VOLTA + 20, ALTO - 6]], tom, { ...reta, w: 0.9 });
    });
    abas(p, cor, shade(cor, 0.88), 7);
  },
  gorro(p, { cor, cor2 }) {
    p.em(RUA.chapeu, VOLTA, ALTO, () => { p.canelado(-8, -5, VOLTA + 20, ALTO + 10, 8, cor, 0.8); p.caixa(-5, ALTO - 48, VOLTA + 10, 60, sombra(0.18), null); });
    // Dobra canelada, com a etiqueta de pano costurada.
    p.em(RUA.dobra, VOLTA, 48, () => { p.canelado(-8, -5, VOLTA + 20, 60, 8, cor, 0.8); const e = [[318, 13], [352, 13], [352, 35], [318, 35]]; p.peca(e, cor2, 1.0, 0.85); p.costura([[320.5, 15.5], [349.5, 15.5], [349.5, 32.5], [320.5, 32.5], [320.5, 15.5]], tomDe(cor2), { ...reta, h: 1.0, w: 0.9 }); });
  },
};

function oculos(p, { cor, cor2 }) {
  p.em(RUA.armacao, 90, 20, () => {
    p.tudo(cor, Q(0, 0.22)); if (lum(cor2) >= lum(cor)) return;
    for (let i = 0; i < 26; i++) p.ponto((i * 37) % 90, (i * 7.3) % 20, 3 + i % 4, 1.8 + i % 3, i % 3 ? cor2 : shade(cor, 1.25), null); // tartaruga
  });
  p.em(RUA.lente, 57, 42, () => {
    const viva = lum(cor2) > 0.12; p.tudo(cor2, Q(0, 0.09));
    // Céu no alto e chão embaixo, com um risco de luz.
    for (let i = 0; i < 14; i++) p.caixa(-5, 14 + i * 2, 70, 50, sombra(viva ? 0.09 : 0.05), null);
    p.caixa(-5, -5, 70, 12, luz(viva ? 0.22 : 0.05), null); p.area([[9, -2], [20, -2], [8, 44], [-3, 44]], luz(viva ? 0.20 : 0.07), null); p.area([[24, -2], [27, -2], [15, 44], [12, 44]], luz(viva ? 0.16 : 0.05), null);
  });
}

export function pintaCabeca(p, V) {
  if (V.cabeca) CHAPEU[V.cabeca.tipo](p, V.cabeca);
  if (V.rosto) oculos(p, V.rosto);
}

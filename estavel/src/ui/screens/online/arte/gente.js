// Quem joga nos cartazes: recorte de papel, sem contorno, uma tinta por peça. Cada pose são os
// pontos do corpo com o boneco virado para a direita, y para cima, 1 = altura dele.
//   atleta(T, x, y, h, 'corre', { camisa, calcao, meia, chuteira, pele, numero, lado, cabelo })
// (x, y) é o chão entre os pés. Ordem dos pontos de um braço: ombro, cotovelo, mão; de uma
// perna: quadril, joelho, tornozelo, ponta do pé. O primeiro de cada par é o de trás.
const POSES = {
  corre: { quadril: [0.02, 0.5], peito: [0.1, 0.78], cabeca: [0.17, 0.925], bracos: [[[0.03, 0.77], [-0.13, 0.64], [-0.2, 0.77]], [[0.15, 0.76], [0.21, 0.58], [0.36, 0.63]]], pernas: [[[-0.02, 0.5], [-0.1, 0.28], [-0.33, 0.2], [-0.37, 0.09]], [[0.06, 0.5], [0.25, 0.4], [0.2, 0.16], [0.31, 0.13]]] },
  chuta: { quadril: [-0.02, 0.49], peito: [-0.06, 0.77], cabeca: [0.0, 0.925], bracos: [[[-0.13, 0.76], [-0.3, 0.68], [-0.42, 0.79]], [[0.01, 0.76], [0.17, 0.72], [0.27, 0.6]]], pernas: [[[-0.05, 0.49], [-0.03, 0.25], [-0.09, 0.03], [0.03, 0.0]], [[0.03, 0.49], [0.21, 0.36], [0.42, 0.26], [0.53, 0.33]]] },
  arma: { quadril: [0.02, 0.48], peito: [0.05, 0.77], cabeca: [0.13, 0.92], bracos: [[[-0.02, 0.76], [-0.17, 0.79], [-0.31, 0.7]], [[0.11, 0.75], [0.27, 0.73], [0.38, 0.86]]], pernas: [[[-0.02, 0.48], [-0.13, 0.27], [-0.37, 0.31], [-0.45, 0.22]], [[0.06, 0.48], [0.14, 0.25], [0.07, 0.03], [0.19, 0.0]]] },
  dribla: { quadril: [-0.06, 0.42], peito: [0.04, 0.69], cabeca: [0.13, 0.83], bracos: [[[-0.05, 0.68], [-0.23, 0.63], [-0.35, 0.72]], [[0.1, 0.67], [0.2, 0.5], [0.35, 0.47]]], pernas: [[[-0.09, 0.42], [-0.2, 0.24], [-0.36, 0.03], [-0.24, 0.0]], [[-0.01, 0.42], [0.18, 0.33], [0.2, 0.12], [0.32, 0.13]]] },
  marca: { quadril: [-0.02, 0.42], peito: [0.03, 0.68], cabeca: [0.1, 0.82], bracos: [[[-0.07, 0.67], [-0.24, 0.55], [-0.37, 0.62]], [[0.1, 0.66], [0.24, 0.52], [0.38, 0.57]]], pernas: [[[-0.06, 0.42], [-0.18, 0.25], [-0.25, 0.03], [-0.13, 0.0]], [[0.03, 0.42], [0.18, 0.28], [0.14, 0.03], [0.26, 0.0]]] },
  toca: { quadril: [0.0, 0.49], peito: [0.02, 0.77], cabeca: [0.1, 0.92], bracos: [[[-0.05, 0.76], [-0.19, 0.61], [-0.31, 0.68]], [[0.08, 0.75], [0.24, 0.66], [0.31, 0.79]]], pernas: [[[-0.03, 0.49], [-0.07, 0.26], [-0.16, 0.03], [-0.04, 0.0]], [[0.04, 0.49], [0.17, 0.31], [0.3, 0.12], [0.39, 0.2]]] },
  goleiro: { frente: true, quadril: [0, 0.43], peito: [0, 0.7], cabeca: [0, 0.86], bracos: [[[-0.11, 0.7], [-0.27, 0.6], [-0.38, 0.77]], [[0.11, 0.7], [0.27, 0.6], [0.38, 0.77]]], pernas: [[[-0.06, 0.43], [-0.19, 0.25], [-0.17, 0.03], [-0.27, 0.0]], [[0.06, 0.43], [0.19, 0.25], [0.17, 0.03], [0.27, 0.0]]] },
  voa: { quadril: [-0.16, 0.4], peito: [0.1, 0.52], cabeca: [0.26, 0.6], bracos: [[[0.1, 0.56], [0.26, 0.74], [0.42, 0.84]], [[0.14, 0.49], [0.34, 0.6], [0.52, 0.7]]], pernas: [[[-0.18, 0.42], [-0.36, 0.44], [-0.56, 0.38], [-0.66, 0.42]], [[-0.17, 0.37], [-0.3, 0.24], [-0.5, 0.18], [-0.6, 0.13]]] },
  costas: { frente: true, quadril: [0, 0.49], peito: [0, 0.77], cabeca: [0.01, 0.925], bracos: [[[-0.13, 0.76], [-0.22, 0.6], [-0.2, 0.45]], [[0.13, 0.76], [0.22, 0.6], [0.2, 0.45]]], pernas: [[[-0.06, 0.49], [-0.09, 0.26], [-0.11, 0.03], [-0.16, 0.0]], [[0.06, 0.49], [0.09, 0.26], [0.11, 0.03], [0.16, 0.0]]] },
};
const PELES = [0x6b4029, 0xc4875a, 0x8a5636, 0xe0ae85, 0x4a2c1e];  // ou a cor direto, em `pele`

export function atleta(T, x, y, h, pose, { camisa = 'viva', calcao = 'papel', meia = 'papel', chuteira = 'tinta', pele = 0, numero = '', lado = 1, cabelo = 'tinta', detalhe = 'papel', sombra = true } = {}) {
  const P = POSES[pose], { g } = T, cor = T.mistura(pele > 99 ? pele : PELES[pele], 'tinta', T.escuro ? 0.12 : 0.04);
  g.save(); g.translate(x, y); g.scale(lado * h, -h);
  // Osso: afina do começo para a ponta, com as pontas redondas.
  const osso = ([ax, ay], [bx, by], ra, rb, tinta) => {
    const d = Math.hypot(bx - ax, by - ay) || 1e-6, nx = -(by - ay) / d, ny = (bx - ax) / d, an = Math.atan2(ny, nx);
    g.fillStyle = T.tom(tinta); g.beginPath(); g.moveTo(ax + nx * ra, ay + ny * ra); g.lineTo(bx + nx * rb, by + ny * rb);
    g.arc(bx, by, rb, an, an - Math.PI, true); g.lineTo(ax - nx * ra, ay - ny * ra); g.arc(ax, ay, ra, an - Math.PI, an - 2 * Math.PI, true); g.closePath(); g.fill();
  };
  const meio = ([ax, ay], [bx, by], t) => [ax + (bx - ax) * t, ay + (by - ay) * t];
  const longe = (c, on) => (on && sombra ? T.mistura(c, 'tinta', 0.3) : c); // o membro de trás fica na sombra
  const perna = ([q, j, t, p], tras) => {
    osso(q, j, 0.072, 0.05, longe(cor, tras)); osso(j, t, 0.05, 0.034, longe(cor, tras));
    osso(meio(j, t, 0.24), t, 0.05, 0.037, longe(meia, tras)); osso(t, p, 0.036, 0.024, longe(chuteira, tras));
    osso(q, meio(q, j, 0.66), 0.088, 0.086, longe(calcao, tras));
  };
  const braco = ([o, c, m], tras) => {
    osso(o, c, 0.044, 0.034, longe(cor, tras)); osso(c, m, 0.034, 0.026, longe(cor, tras)); g.fillStyle = T.tom(longe(cor, tras)); g.beginPath(); g.arc(m[0], m[1], 0.034, 0, 7); g.fill();
    osso(o, meio(o, c, 0.62), 0.058, 0.058, longe(camisa, tras));
  };
  const [qx, qy] = P.quadril, [px, py] = P.peito, w = P.frente ? 0.155 : 0.118, inclina = (py - qy) || 1, sx = (px - qx) / inclina;
  if (P.frente) { perna(P.pernas[0]); perna(P.pernas[1]); } else { braco(P.bracos[0], true); perna(P.pernas[0], true); }
  // Tronco: ombro largo, cintura mais fina, barra da camisa por cima do calção.
  const alto = py + 0.075, tronco = new Path2D(), em = (dx, yy) => [qx + (yy - qy) * sx + dx, yy];
  const pts = [em(-w * 0.72, qy - 0.02), em(-w * 0.8, qy + 0.1), em(-w, py + 0.01), em(-w * 0.62, alto), em(w * 0.62, alto), em(w, py + 0.01), em(w * 0.8, qy + 0.1), em(w * 0.76, qy - 0.02)];
  tronco.moveTo(...pts[0]); for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; tronco.quadraticCurveTo(a[0], a[1], m[0], m[1]); tronco.lineTo(b[0], b[1]); } tronco.closePath();
  g.fillStyle = T.tom(camisa); g.fill(tronco);
  if (!P.frente) perna(P.pernas[1]);
  osso([px, py + 0.04], P.cabeca, 0.036, 0.034, longe(cor, true));
  const [cx, cy] = P.cabeca; g.fillStyle = T.tom(cor); g.beginPath(); g.ellipse(cx, cy, 0.062, 0.076, -0.08, 0, 7); g.fill();
  g.fillStyle = T.tom(cabelo); g.beginPath(); // cabelo: de frente cobre tudo de costas, de lado deixa o rosto
  if (pose === 'costas') g.ellipse(cx, cy + 0.008, 0.068, 0.078, 0, 0, 7); else if (P.frente) { g.ellipse(cx, cy + 0.03, 0.066, 0.052, 0, 0, Math.PI); } else { g.ellipse(cx - 0.018, cy + 0.024, 0.066, 0.066, 0.25, 0.1, Math.PI + 0.65); }
  g.fill();
  braco(P.bracos[1]); if (P.frente) braco(P.bracos[0]);
  g.restore();
  const naTela = (a, b) => [x + a * h * lado, y - b * h];
  if (numero !== '') { const [nx, ny] = naTela(...em(0, py + 0.03)), n = h * 0.15; T.g.save(); T.g.translate(nx, ny); T.g.rotate(Math.atan(sx) * lado); T.meio(String(numero), -n * 0.55, -n * 0.1, n * 1.1, n, detalhe); T.g.restore(); }
  if (sombra && h > 150) { // retícula no lado das costas do tronco
    const m = new DOMMatrix().translate(x, y).scale(lado * h, -h), r = new Path2D(); r.addPath(tronco, m);
    const [ax] = naTela(...em(-w, py)), [bx] = naTela(...em(w * 0.6, py)), e = Math.min(ax, bx), l = Math.abs(bx - ax);
    T.sombreado(e, y - (alto) * h, l, (alto - qy + 0.03) * h, 0.5, lado > 0 ? 'esq' : 'dir', { passo: Math.max(6, h * 0.02), dentro: r });
  }
}

// Sombra no chão de quem está de pé.
export const sombraDe = (T, x, y, w, a = 0.34) => T.oval(x, y, w, w * 0.16, 'tinta', a);

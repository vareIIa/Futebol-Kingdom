// Pano de fios por partículas (XPBD em passos pequenos), feito para a rede do gol.
// Cada nó guarda posição e massa inversa (zero = amarrado). O fio é corda: só resiste a
// esticar, nunca a encolher, e é isso que deixa a rede frouxa. Corda que estica de repente
// perde a velocidade no sentido dela, então o pano gasta a energia da bola em vez de
// devolvê-la, como a rede de verdade.
//
// Um passo (sempre do mesmo tamanho): anda(h) → cordas() e contatos. p é a posição no
// começo do passo: x - p é a velocidade, e o desenho interpola entre os dois.

export class Pano {
  constructor(M) {
    this.M = M; this.n = M.n; this.nf = M.nf; this.w = M.w;
    this.x = new Float64Array(M.x); this.p = new Float64Array(M.x);
    // Por fio: onde começam as duas pontas em x; comprimento ao quadrado e quanto cada
    // ponta cede (a mais leve cede mais).
    this.pontas = new Uint16Array(M.nf * 2); this.fio = new Float64Array(M.nf * 3);
    for (let f = 0; f < M.nf; f++) {
      const i = M.ij[f * 2], j = M.ij[f * 2 + 1], ws = M.w[i] + M.w[j] || 1;
      this.pontas[f * 2] = i * 3; this.pontas[f * 2 + 1] = j * 3;
      this.fio[f * 3] = M.comp[f] ** 2; this.fio[f * 3 + 1] = M.w[i] / ws; this.fio[f * 3 + 2] = M.w[j] / ws;
    }
    // Vizinhança da bola: nós e fios resolvidos mais vezes por passo.
    this.nos = new Uint16Array(M.n); this.nNos = 0;
    this.fios = new Uint16Array(M.nf); this.nFios = 0;
    this.visto = new Uint32Array(M.nf); this.vez = 0;
  }

  // Parado na forma o.
  copia(o) { this.x.set(o); this.p.set(o); }
  para() { this.p.set(this.x); }

  // Gravidade, ar (freia pouco devagar, k1, e muito depressa, k2 · v²: nó nenhum dispara) e
  // chão: a grama segura o fio que encosta nela. Devolve a maior velocidade ao quadrado.
  anda(h, k1, k2, chao) {
    const { n, x, p, w } = this, g = 9.81 * h * h, a = 1 - k1 * h, b = k2 / h;
    let maior = 0;
    for (let i = 0, k = 0; i < n; i++, k += 3) {
      if (w[i] === 0) continue;
      let dx = x[k] - p[k], y = x[k + 1], dz = x[k + 2] - p[k + 2];
      if (y < chao) { y = chao; dx *= 0.5; dz *= 0.5; }
      const x0 = p[k] + dx, z0 = p[k + 2] + dz, dy = y - p[k + 1], d2 = dx * dx + dy * dy + dz * dz, f = Math.max(0, a - b * d2);
      maior = Math.max(maior, d2);
      p[k] = x0; p[k + 1] = y; p[k + 2] = z0;
      x[k] = x0 + dx * f; x[k + 1] = y + dy * f - g; x[k + 2] = z0 + dz * f;
    }
    return maior / (h * h);
  }

  // Uma passada por todos os fios; o sentido alterna para o erro não escorrer para um lado.
  // (d² - r²)/(d² + r²) é o tanto que o fio passou do comprimento, sem raiz quadrada. Sem
  // desvio para o fio frouxo (o processador erraria metade das apostas) e com a ordem
  // intercalada de malha.js, a passada custa metade.
  cordas(ida) {
    const { x, pontas, fio, nf } = this;
    for (let q = 0; q < nf; q++) {
      const f = ida ? q : nf - 1 - q, a = pontas[f * 2], b = pontas[f * 2 + 1];
      const dx = x[b] - x[a], dy = x[b + 1] - x[a + 1], dz = x[b + 2] - x[a + 2], d2 = dx * dx + dy * dy + dz * dz, r = fio[f * 3];
      const s = Math.max(0, d2 - r) / (d2 + r), si = s * fio[f * 3 + 1], sj = s * fio[f * 3 + 2];
      x[a] += dx * si; x[a + 1] += dy * si; x[a + 2] += dz * si;
      x[b] -= dx * sj; x[b + 1] -= dy * sj; x[b + 2] -= dz * sj;
    }
  }

  // Nós a menos de R do ponto e os fios deles.
  vizinhanca(cx, cy, cz, R) {
    const { n, x, nos, fios, visto } = this, viz = this.M.viz, R2 = R * R, vez = ++this.vez;
    let m = 0, g = 0;
    for (let i = 0, k = 0; i < n; i++, k += 3) {
      const dx = x[k] - cx; if (dx > R || dx < -R) continue;
      const dz = x[k + 2] - cz; if (dz > R || dz < -R) continue;
      const dy = x[k + 1] - cy;
      if (dx * dx + dy * dy + dz * dz > R2) continue;
      nos[m++] = i;
      for (let q = i * 6; q < i * 6 + 6 && viz[q] >= 0; q++) { const f = viz[q]; if (visto[f] !== vez) { visto[f] = vez; fios[g++] = f; } }
    }
    this.nNos = m; this.nFios = g;
  }

  cordasPerto(ida) {
    const { x, pontas, fio, fios } = this, m = this.nFios;
    for (let q = 0; q < m; q++) {
      const f = fios[ida ? q : m - 1 - q], a = pontas[f * 2], b = pontas[f * 2 + 1];
      const dx = x[b] - x[a], dy = x[b + 1] - x[a + 1], dz = x[b + 2] - x[a + 2], d2 = dx * dx + dy * dy + dz * dz, r = fio[f * 3];
      const s = Math.max(0, d2 - r) / (d2 + r), si = s * fio[f * 3 + 1], sj = s * fio[f * 3 + 2];
      x[a] += dx * si; x[a + 1] += dy * si; x[a + 2] += dz * si;
      x[b] -= dx * sj; x[b + 1] -= dy * sj; x[b + 2] -= dz * sj;
    }
  }
}

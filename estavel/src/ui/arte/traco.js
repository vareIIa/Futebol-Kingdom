// O traço dos lugares, carros e casas do jogo: cartaz recortado. Tinta chapada sobre o
// degradê de três tintas, borda cortada à mão, sombra em retícula e falha de impressão.
// Nada de contorno preto, sombra macia ou degradê de cinza: volume é tinta por cima de tinta.
//
// Tudo se desenha numa folha de 1600 × 900, que cobre a tela em qualquer proporção (o que
// sobra corta nas beiradas: o assunto fica no meio). O céu não se pinta: é o degradê que já
// está atrás do papel.
//
//   const T = folha(g, W, H, paletaDe('noite'), semente);
//   T.ret(...) · T.forma(...) · T.caminho(...) · T.reticula(...) · T.predio(...)
//   T.gasto() no fim, uma vez
//
// Cores vêm de T.c (a paleta da hora), para o mesmo lugar servir de manhã e de noite:
//   longe, medio, perto   camadas do fundo para a frente · tinta: o mais escuro
//   luz                   janela, lâmpada, sol · papel: o branco do cartaz
//   viva, viva2           os dois acentos (placa, toldo, roupa)
import { hex, mixLab } from '../theme.js';
import { gasta, printLines } from '../type.js';

export const LARG = 1600, ALT = 900;

// Cada hora: as três tintas do céu (de cima para baixo) e as da impressão.
export const HORAS = {
  madrugada: { ceu: [0x1a2350, 0x5a4096, 0xf08a5c], tinta: 0x11142e, luz: 0xffcf70, papel: 0xf6ead2, viva: 0xf2662b, viva2: 0x3fb6a8 },
  manha: { ceu: [0x6fc2cc, 0xf2e3a4, 0xf6a45c], tinta: 0x18323f, luz: 0xfffbe6, papel: 0xfbf4e2, viva: 0xe8452c, viva2: 0x17805a },
  tarde: { ceu: [0xdf4b30, 0xf2962c, 0xf8d64a], tinta: 0x3a1728, luz: 0xfff1c4, papel: 0xfdf0d5, viva: 0x17805a, viva2: 0x2456b8 },
  noite: { ceu: [0x0e1332, 0x2b3075, 0x8b3f90], tinta: 0x0a0c1e, luz: 0xffc24d, papel: 0xf1e7d3, viva: 0xff5a4a, viva2: 0x2fd0c4 },
};
export function paletaDe(hora) {
  const h = HORAS[hora], [a, b, c] = h.ceu;
  return { ...h, hora, longe: mixLab(c, h.tinta, 0.34), medio: mixLab(b, h.tinta, 0.56), perto: mixLab(a, h.tinta, 0.74), chao: mixLab(c, h.tinta, 0.6) };
}

const TAU = Math.PI * 2;

// quadro { k, x, y }: escala e canto da folha na tela; sem ele, a folha cobre a tela pelo meio.
export function folha(g, W, H, c, semente = 1, quadro = null) {
  let s = (Math.imul(semente + 17, 2654435761) >>> 0) % 2147483646 + 1;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const k = quadro ? quadro.k : Math.max(W / LARG, H / ALT);
  const tom = (v, a = 1) => { const x = typeof v === 'string' ? c[v] : v; return a === 1 ? hex(x) : `rgba(${(x >> 16) & 255},${(x >> 8) & 255},${x & 255},${a})`; };

  g.save();
  g.translate(quadro ? quadro.x : (W - LARG * k) / 2, quadro ? quadro.y : (H - ALT * k) / 2); g.scale(k, k);
  g.lineJoin = 'round'; g.lineCap = 'round';

  const T = {
    g, c, r, tom, meia: quadro ? ALT / 2 : H / k / 2, // meia altura que aparece: em quadro deitado, as beiras de cima e de baixo ficam fora
    mistura: (a, b, t) => mixLab(typeof a === 'string' ? c[a] : a, typeof b === 'string' ? c[b] : b, t),
    entre: (a, b) => a + (b - a) * r(),
    um: (lista) => lista[Math.floor(r() * lista.length)],

    // Recorte: lado reto sai com o tremor da tesoura. pts: [[x, y], ...]
    forma(pts, cor, a = 1) {
      g.fillStyle = tom(cor, a); g.beginPath();
      pts.forEach(([x, y], i) => {
        const [u, v] = pts[(i + 1) % pts.length], n = Math.max(1, Math.round(Math.hypot(u - x, v - y) / 70));
        for (let j = 0; j < n; j++) { const q = j / n, m = j ? 1.1 : 0.4; g.lineTo(x + (u - x) * q + (r() - 0.5) * m, y + (v - y) * q + (r() - 0.5) * m); }
      });
      g.closePath(); g.fill();
    },
    ret(x, y, w, h, cor, a = 1) { T.forma([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], cor, a); },
    circ(x, y, raio, cor, a = 1) { g.fillStyle = tom(cor, a); g.beginPath(); g.arc(x, y, raio, 0, TAU); g.fill(); },
    // Forma curva em notação de SVG. traco: espessura da linha (sem ele, preenche).
    caminho(d, cor, { traco = 0, a = 1 } = {}) { const p = d instanceof Path2D ? d : new Path2D(d); if (traco) { g.strokeStyle = tom(cor, a); g.lineWidth = traco; g.stroke(p); } else { g.fillStyle = tom(cor, a); g.fill(p); } return p; },
    risco(pts, cor, esp = 3, a = 1) { g.strokeStyle = tom(cor, a); g.lineWidth = esp; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); },
    // Fio de poste, varal, corrente: cai no meio.
    fio(x0, y0, x1, y1, cai, cor = 'tinta', esp = 2.2) { g.strokeStyle = tom(cor); g.lineWidth = esp; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 + cai * 2, x1, y1); g.stroke(); },

    // Retícula: bolinhas de impressão, maiores onde f(u, v) é maior (0 a 1; u e v são a
    // fração da caixa). dentro: Path2D que recorta.
    reticula(x, y, w, h, cor, f, { passo = 10, dentro = null, a = 1 } = {}) {
      g.save(); if (dentro) g.clip(dentro); else { g.beginPath(); g.rect(x, y, w, h); g.clip(); }
      g.fillStyle = tom(cor, a); g.beginPath();
      const co = Math.cos(0.42), si = Math.sin(0.42), R = Math.hypot(w, h) / 2 + passo, cx = x + w / 2, cy = y + h / 2;
      for (let i = -R; i <= R; i += passo) for (let j = -R; j <= R; j += passo) {
        const px = cx + i * co - j * si, py = cy + i * si + j * co, u = (px - x) / w, v = (py - y) / h;
        if (u < 0 || u > 1 || v < 0 || v > 1) continue;
        const q = f(u, v); if (q <= 0.02) continue;
        const d = Math.sqrt(Math.min(1, q)) * passo * 0.72; g.moveTo(px + d, py); g.arc(px, py, d, 0, TAU);
      }
      g.fill(); g.restore();
    },
    // Sol, lua ou lâmpada: disco e halo de bolinhas.
    astro(x, y, raio, cor = 'luz', halo = 2.6) {
      const R = raio * halo;
      T.reticula(x - R, y - R, R * 2, R * 2, cor, (u, v) => { const d = Math.hypot(u - 0.5, v - 0.5) * 2 * halo; return d < 1 ? 0 : Math.max(0, 0.62 * (1 - (d - 1) / (halo - 1))); }, { passo: Math.max(8, raio / 7) });
      T.circ(x, y, raio, cor);
    },
    // Facho de lâmpada: do ponto para baixo, abrindo.
    facho(x, y, abre, desce, cor = 'luz', a = 0.55, passo = 9) {
      const p = new Path2D(); p.moveTo(x - 8, y); p.lineTo(x + 8, y); p.lineTo(x + abre, y + desce); p.lineTo(x - abre, y + desce); p.closePath();
      T.reticula(x - abre, y, abre * 2, desce, cor, (u, v) => 0.85 * (1 - v) ** 1.4, { passo, dentro: p, a });
    },
    // Palavra em caixa alta que preenche a caixa: placa, faixa, letreiro.
    escrito(texto, x, y, w, h, cor = 'papel') { printLines(g, [].concat(texto), { x, y, w, h, color: typeof cor === 'string' ? c[cor] : cor, worn: 0, align: 'middle' }); },
    placa(texto, x, y, w, h, fundo = 'viva', letra = 'papel') { T.ret(x, y, w, h, fundo); const m = h * 0.16; T.escrito(texto, x + m * 1.3, y + m, w - m * 2.6, h - m * 2, letra); },

    // ---------- cidade ----------
    // Todos nascem no chão: (x, y) é o canto de baixo, à esquerda.
    predio(x, y, w, h, cor = 'medio', { acesas = 0.35, coluna = 26, andar = 34, topo = true, vidro = null } = {}) {
      T.ret(x, y - h, w, h, cor);
      if (topo) { const t = T.entre(0.2, 0.6) * w; T.ret(x + T.entre(0, w - t), y - h - 16, t, 18, cor); if (r() < 0.5) T.risco([[x + w * 0.7, y - h - 14], [x + w * 0.7, y - h - 60]], cor, 3); }
      const n = Math.max(1, Math.floor((w - 12) / coluna)), m = Math.max(1, Math.floor((h - 18) / andar)), dx = (w - 10) / n;
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const on = r() < acesas; if (on || vidro) T.ret(x + 5 + i * dx + dx * 0.2, y - h + 14 + j * andar, dx * 0.6, andar * 0.52, on ? 'luz' : vidro); }
    },
    casinha(x, y, w, h, cor = 'perto', { telhado = 'viva', porta = true, janela = true, acesa = r() < 0.6 } = {}) {
      T.ret(x, y - h, w, h, cor);
      if (telhado) T.forma([[x - w * 0.08, y - h + 4], [x + w * 0.12, y - h - w * 0.2], [x + w * 0.88, y - h - w * 0.2], [x + w * 1.08, y - h + 4]], telhado);
      if (porta) T.ret(x + w * 0.62, y - h * 0.62, w * 0.2, h * 0.62, 'tinta');
      if (janela) { T.ret(x + w * 0.16, y - h * 0.66, w * 0.28, h * 0.3, acesa ? 'luz' : 'tinta'); T.risco([[x + w * 0.3, y - h * 0.66], [x + w * 0.3, y - h * 0.36]], cor, 3); }
    },
    // Morro de casas empilhadas, do alto para a frente. perfil(u): altura do morro (0 a 1).
    morro(x0, x1, y, alto, { cor = 'medio', perfil = (u) => Math.sin(Math.PI * u) ** 0.7, fileiras = 7, acesas = 0.5, casa = 62 } = {}) {
      for (let j = fileiras - 1; j >= 0; j--) {
        const q = j / fileiras;
        for (let x = x0 + T.entre(-20, 20); x < x1;) {
          const u = (x - x0) / (x1 - x0), topo = perfil(Math.min(1, Math.max(0, u))) * alto, w = casa * T.entre(0.75, 1.5) * (1 - q * 0.3), base = y - topo * q * 1.02, h = Math.max(alto / fileiras, casa * 0.7) * T.entre(0.95, 1.4);
          if (topo * (1 - q) > alto * 0.03 || j === 0) {
            T.ret(x, base - h, w, h + alto / fileiras + 8, T.mistura(cor, r() < 0.5 ? 'tinta' : 'longe', T.entre(0.05, 0.3)));
            if (r() < acesas) T.ret(x + w * T.entre(0.15, 0.5), base - h * 0.72, w * 0.24, h * 0.3, r() < 0.8 ? 'luz' : 'viva2');
            if (r() < 0.24) { const cx = x + w * 0.6; T.ret(cx, base - h - 15, w * 0.26, 16, 'viva2'); }
            else if (r() < 0.16) { T.risco([[x + w * 0.3, base - h], [x + w * 0.3, base - h - 26]], 'tinta', 2.2); T.risco([[x + w * 0.16, base - h - 22], [x + w * 0.44, base - h - 22]], 'tinta', 2.2); }
          }
          x += w * T.entre(0.86, 1.04);
        }
      }
    },
    // Poste de concreto; devolve onde os fios amarram.
    poste(x, y, h, { luz = 0, cor = 'tinta' } = {}) {
      T.forma([[x - 7, y], [x - 4, y - h], [x + 4, y - h], [x + 7, y]], cor);
      for (const [q, l] of [[0.95, 64], [0.85, 48]]) T.ret(x - l, y - h * q, l * 2, 7, cor);
      if (luz) { T.risco([[x, y - h * 0.72], [x + luz * 62, y - h * 0.8]], cor, 6); T.ret(x + luz * 62 - 18, y - h * 0.8 - 3, 36, 10, cor); T.facho(x + luz * 62, y - h * 0.8 + 8, h * 0.4, h * 0.8 - 8); T.ret(x + luz * 62 - 13, y - h * 0.8 + 6, 26, 6, 'luz'); }
      return [[x - 58, y - h * 0.955], [x, y - h * 0.965], [x + 58, y - h * 0.955], [x - 42, y - h * 0.855], [x + 42, y - h * 0.855]];
    },
    fiacao(a, b, cai = 26) { a.forEach((p, i) => T.fio(p[0], p[1], b[i][0], b[i][1], cai + i * 5)); },

    // ---------- mato, serra e céu ----------
    arvore(x, y, h, cor = 'perto') { T.forma([[x - h * 0.035, y], [x - h * 0.02, y - h * 0.5], [x + h * 0.02, y - h * 0.5], [x + h * 0.035, y]], 'tinta'); for (const [dx, dy, q] of [[-0.18, 0.58, 0.2], [0.17, 0.6, 0.21], [0, 0.78, 0.24], [-0.02, 0.56, 0.2]]) T.circ(x + dx * h, y - dy * h, q * h, cor); },
    palmeira(x, y, h, cor = 'tinta') {
      const tx = x + h * 0.1; g.strokeStyle = tom(cor); g.lineWidth = h * 0.045; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x - h * 0.02, y - h * 0.5, tx, y - h * 0.92); g.stroke();
      for (let i = 0; i < 8; i++) { const an = -Math.PI * 0.98 + (i / 7) * Math.PI * 0.96 + (i % 2) * 0.12, l = h * T.entre(0.34, 0.44), ex = tx + Math.cos(an) * l, ey = y - h * 0.92 + Math.sin(an) * l * 0.5 + l * 0.34; T.caminho(`M${tx} ${y - h * 0.92} Q${tx + Math.cos(an) * l * 0.55} ${y - h * 0.92 + Math.sin(an) * l * 0.9 - l * 0.1} ${ex} ${ey} Q${tx + Math.cos(an) * l * 0.5} ${y - h * 0.92 + Math.sin(an) * l * 0.55} ${tx} ${y - h * 0.92 + 8} Z`, cor); }
    },
    araucaria(x, y, h, cor = 'perto') { T.ret(x - h * 0.018, y - h * 0.86, h * 0.036, h * 0.86, cor); for (let i = 0; i < 4; i++) { const w = h * (0.34 - i * 0.05), yy = y - h * (0.62 + i * 0.1); T.caminho(`M${x - w} ${yy - h * 0.045} Q${x} ${yy + h * 0.08} ${x + w} ${yy - h * 0.045} Q${x} ${yy - h * 0.02} ${x - w} ${yy - h * 0.045} Z`, cor); } },
    cacto(x, y, h, cor = 'perto') { const w = h * 0.16, br = (l, a, b) => T.caminho(`M${x} ${y - h * a} H${x + l * h * 0.3} V${y - h * b}`, cor, { traco: w * 0.72 }); T.caminho(`M${x} ${y} V${y - h + w / 2}`, cor, { traco: w }); br(-1, 0.38, 0.72); br(1, 0.52, 0.84); },
    serra(y, alto, cor, { n = 6, x0 = -20, x1 = LARG + 20 } = {}) { const p = [[x0, y]]; for (let i = 0; i <= n; i++) p.push([x0 + ((x1 - x0) * (i + (i && i < n ? T.entre(-0.25, 0.25) : 0))) / n, y - alto * (i % 2 ? T.entre(0.7, 1) : T.entre(0.2, 0.5))]); p.push([x1, y]); T.forma(p, cor); },
    nuvem(x, y, w, cor = 'papel', a = 1) { T.caminho(`M${x} ${y} h${w} q${w * 0.08} ${-w * 0.1} ${-w * 0.1} ${-w * 0.1} q${-w * 0.04} ${-w * 0.13} ${-w * 0.2} ${-w * 0.09} q${-w * 0.08} ${-w * 0.16} ${-w * 0.26} ${-w * 0.07} q${-w * 0.16} ${-w * 0.06} ${-w * 0.2} ${w * 0.1} q${-w * 0.2} ${-w * 0.02} ${-w * 0.24} ${w * 0.16} Z`, cor, { a }); },

    // Recorta pelo contorno e pinta dentro dele: tinta que não pode vazar da peça.
    dentro(p, pinta) { g.save(); g.clip(p instanceof Path2D ? p : new Path2D(p)); pinta(); g.restore(); },
    oval(x, y, rx, ry, cor, a = 1, giro = 0) { g.fillStyle = tom(cor, a); g.beginPath(); g.ellipse(x, y, rx, ry, giro, 0, TAU); g.fill(); },

    // ---------- interior, perspectiva e festa ----------
    escuro: c.hora === 'noite' || c.hora === 'madrugada',
    // O verde da hora (de tarde os acentos trocam de papel) e o acento que contrasta com ele.
    mato: c.hora === 'tarde' ? c.viva : c.viva2, flor: c.hora === 'tarde' ? c.viva2 : c.viva,
    // Água: azul em qualquer hora (só o céu de tarde daria um lago vermelho).
    agua: { manha: mixLab(c.ceu[0], c.tinta, 0.24), tarde: mixLab(c.viva2, c.papel, 0.24), noite: mixLab(c.ceu[1], c.viva2, 0.24), madrugada: mixLab(c.ceu[0], c.viva2, 0.42) }[c.hora],
    // Escrito centrado: letra curta em caixa larga não encosta na esquerda. (Mede sem tinta, depois imprime.)
    meio(texto, x, y, w, h, cor = 'papel') {
      const l = [].concat(texto), o = { y, w, h, color: typeof cor === 'string' ? c[cor] : cor, worn: 0, align: 'middle' };
      g.save(); g.globalAlpha = 0; const b = printLines(g, l, { ...o, x }); g.restore();
      printLines(g, l, { ...o, x: x + (w - Math.max(...b.map((q) => q.w))) / 2 });
    },
    // Buraco por onde aparece o céu; pinta() desenha o que se vê lá fora, já recortado.
    vao(d, pinta) { const p = d instanceof Path2D ? d : new Path2D(d); g.save(); g.clip(p); g.clearRect(-500, -500, 2600, 1900); if (pinta) pinta(); g.restore(); return p; },
    // Molde: um caminho desenhado perto de (0, 0), carimbado em (x, y) na escala s. Devolve o recorte.
    molde(d, x, y, s, cor, { espelho = false, gira = 0, traco = 0, a = 1 } = {}) {
      const p = new Path2D(); p.addPath(new Path2D(d), new DOMMatrix().translate(x, y).rotate(gira).scale(espelho ? -s : s, s));
      return cor == null ? p : T.caminho(p, cor, { traco, a });
    },
    // Janela com moldura e travessas (cols × lins vidros).
    janela(x, y, w, h, { moldura = 'papel', esp = 16, cols = 2, lins = 1, pinta = null } = {}) {
      const p = new Path2D(); p.rect(x, y, w, h); T.vao(p, pinta);
      for (let i = 1; i < cols; i++) T.ret(x + (w * i) / cols - esp * 0.3, y, esp * 0.6, h, moldura);
      for (let i = 1; i < lins; i++) T.ret(x, y + (h * i) / lins - esp * 0.3, w, esp * 0.6, moldura);
      for (const [a, b, l, m] of [[x - esp, y - esp, w + esp * 2, esp], [x - esp * 1.5, y + h, w + esp * 3, esp * 1.3], [x - esp, y - esp, esp, h + esp * 1.6], [x + w, y - esp, esp, h + esp * 1.6]]) T.ret(a, b, l, m, moldura);
    },
    // Lado na sombra: retícula que cresce para 'dir', 'esq', 'baixo' ou 'cima'.
    sombreado(x, y, w, h, q = 0.35, lado = 'dir', { cor = 'tinta', passo = 9, dentro = null, a = 1 } = {}) {
      const f = { dir: (u) => u, esq: (u) => 1 - u, baixo: (u, v) => v, cima: (u, v) => 1 - v }[lado];
      T.reticula(x, y, w, h, cor, (u, v) => q * f(u, v) ** 1.3, { passo, dentro, a });
    },
    // Um ponto de fuga: P(x, y, z) leva um ponto da boca da cena (z = 1) para o fundo; em z = 2, metade do tamanho.
    fuga: (vx, vy) => (x, y, z = 1) => [vx + (x - vx) / z, vy + (y - vy) / z],
    // Chão que foge para (800, fy): tábuas, ou ladrilho xadrez com `xadrez`.
    piso(y, cor, { linha = T.mistura(cor, 'tinta', 0.35), passo = 190, fy = 300, xadrez = false } = {}) {
      T.ret(-10, y, 1620, 912 - y, cor);
      const P = T.fuga(800, fy), fim = (910 - fy) / (y - fy), n = Math.ceil(800 * fim / passo) + 1;
      if (!xadrez) { for (let i = -n; i <= n; i++) T.risco([P(800 + (i + 0.5) * passo, 910, fim), P(800 + (i + 0.5) * passo, 910)], linha, 3); return; }
      g.save(); g.beginPath(); g.rect(-10, y, 1620, 920 - y); g.clip(); g.fillStyle = tom(linha); g.beginPath();
      for (let j = 0, z = 1; z < fim; j++, z += 0.26) for (let i = -n; i <= n; i++) if ((i + j) & 1) [[i, z], [i + 1, z], [i + 1, z + 0.26], [i, z + 0.26]].forEach(([a, b], k) => { const q = P(800 + a * passo, 910, b); if (k) g.lineTo(...q); else g.moveTo(...q); });
      g.fill(); g.restore();
    },
    // Toldo listrado com barra em ondas. abre: quanto a barra é mais larga que o alto, de cada lado.
    toldo(x, y, w, h, { cores = ['viva', 'papel'], n = Math.max(3, Math.round(w / 34) | 1), abre = h * 0.28 } = {}) {
      const a = (w + abre * 2) / n, b = w / n;
      for (let i = 0; i < n; i++) T.caminho(`M${x + b * i} ${y} h${b + 0.6} L${x - abre + a * (i + 1) + 0.6} ${y + h * 0.74} v${h * 0.12} a${a / 2} ${h * 0.16} 0 0 1 ${-a - 0.6} 0 v${-h * 0.12} Z`, cores[i % cores.length]);
      T.sombreado(x - abre, y + h * 0.4, w + abre * 2, h * 0.34, 0.28, 'baixo', { passo: 7 });
    },
    // Pontos de um fio que cai no meio: onde se penduram bandeira, lâmpada e roupa.
    noFio(x0, y0, x1, y1, cai, n) { return Array.from({ length: n }, (_, i) => { const q = (i + 0.5) / n; return [x0 + (x1 - x0) * q, y0 + (y1 - y0) * q + cai * 4 * q * (1 - q)]; }); },
    bandeirolas(x0, y0, x1, y1, cai, { cores = ['viva', 'papel', 'viva2'], n = Math.round(Math.abs(x1 - x0) / 34), t = 20 } = {}) {
      T.fio(x0, y0, x1, y1, cai, 'tinta', 2);
      T.noFio(x0, y0, x1, y1, cai, n).forEach(([x, y], i) => T.forma([[x - t * 0.5, y], [x + t * 0.5, y], [x + (r() - 0.5) * 5, y + t * 1.15]], cores[i % cores.length]));
    },
    lampadas(x0, y0, x1, y1, cai, { n = Math.round(Math.abs(x1 - x0) / 62), t = 8, acesas = T.escuro, halo = 3, apagada = 'papel' } = {}) {
      T.fio(x0, y0, x1, y1, cai, 'tinta', 2.4);
      for (const [x, y] of T.noFio(x0, y0, x1, y1, cai, n)) { T.ret(x - t * 0.35, y, t * 0.7, t * 0.9, 'tinta'); if (acesas) T.astro(x, y + t * 1.7, t, 'luz', halo); else T.circ(x, y + t * 1.7, t, apagada); }
    },
    // Trave de frente; (x, y) é o pé da esquerda. torta: quanto o alto escorrega. rede: malha.
    trave(x, y, w, h, { cor = 'papel', esp = Math.max(3, w * 0.03), torta = 0, rede = true, fundo = 0.16 } = {}) {
      if (rede) {
        g.strokeStyle = tom(cor, 0.5); g.lineWidth = Math.max(1, esp * 0.22); g.beginPath(); const n = Math.round(w / Math.max(9, w * 0.07)), m = Math.round(n * h / w), P = (u, v) => [x + torta * v + w * (u + (0.5 - u) * fundo * (1 - v) * 0.6), y - h * (v + (1 - v) * fundo * 0.7)];
        for (let i = 0; i <= n; i++) { g.moveTo(...P(i / n, 0)); g.lineTo(...P(i / n, 1)); } for (let j = 0; j <= m; j++) { g.moveTo(...P(0, j / m)); g.lineTo(...P(1, j / m)); }
        g.stroke();
      }
      T.risco([[x, y], [x + torta, y - h], [x + w + torta, y - h], [x + w, y]], cor, esp);
    },
    // Gente ao longe: só a silhueta. (x, y) é o chão. pose: 'para' | 'corre' | 'chuta'; lado: 1 ou -1.
    figura(x, y, h, pose = 'para', { cor = 'tinta', lado = 1 } = {}) {
      const p = (a, b) => [x + a * h * lado, y - b * h], l = (pts, e) => T.risco(pts.map(([a, b]) => p(a, b)), cor, h * e);
      const M = { para: [[[-0.07, 0], [-0.04, 0.45]], [[0.08, 0], [0.04, 0.45]], [[-0.17, 0.42], [-0.1, 0.74]], [[0.17, 0.42], [0.1, 0.74]]], corre: [[[-0.32, 0.16], [-0.12, 0.2], [0, 0.45]], [[0.16, 0], [0.16, 0.24], [0.02, 0.45]], [[-0.24, 0.52], [-0.12, 0.5], [0.02, 0.74]], [[0.28, 0.6], [0.18, 0.5], [0.06, 0.74]]], chuta: [[[-0.06, 0], [-0.04, 0.24], [0, 0.45]], [[0.38, 0.2], [0.18, 0.28], [0.02, 0.45]], [[-0.3, 0.66], [-0.08, 0.74]], [[0.24, 0.5], [0.06, 0.74]]] }[pose];
      M.forEach((q, i) => l(q, i < 2 ? 0.1 : 0.075)); l([[0, 0.46], [0.03, 0.72]], 0.19); T.circ(...p(0.05, 0.92), h * 0.095, cor);
    },

    // Falha de tinta em tudo que foi impresso: uma vez, no fim. Fecha a folha.
    gasto(q = 0.3) { g.restore(); gasta(g, 0, 0, W, H, q); },
  };
  return T;
}

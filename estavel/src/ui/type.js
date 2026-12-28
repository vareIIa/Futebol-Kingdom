// Letra do cartaz: medir, caber e imprimir.
//
// Cartaz de rua se compõe em bloco: cada linha ocupa a largura toda e quem muda é
// a largura do tipo. A Archivo é variável (62% a 125%), então dá para fazer igual:
// fixa-se a altura da linha e acha-se a largura de letra que preenche o espaço.
//   fitLine()      a conta, para uma linha
//   fitAll(root)   aplica em [data-fit] do DOM (texto vivo, com foco e seleção)
//   printLines()   imprime o bloco num canvas (o fundo do cartaz, atrás do jogador)
import { hex } from './theme.js';

const FAMILY = 'Archivo, "Arial Narrow", Impact, sans-serif';
export const HEAVY = 880;
// O canvas só aceita as larguras com nome; entre elas a medida é linear.
const STEPS = [[62.5, 'extra-condensed'], [75, 'condensed'], [87.5, 'semi-condensed'], [100, 'normal'], [112.5, 'semi-expanded'], [125, 'expanded']];

const ctx = document.createElement('canvas').getContext('2d');
const cache = new Map();
const waiting = new Set();

// Sem a fonte as medidas saem erradas: quem mediu antes é avisado quando ela chega.
export let fontLoaded = false;
export const fontReady = Promise.race([
  Promise.all([document.fonts.load(`${HEAVY} 40px Archivo`, 'Aã'), document.fonts.load('500 20px Archivo', 'Aã')]),
  new Promise((r) => setTimeout(r, 6000)),
]).catch(() => {}).then(() => {
  fontLoaded = true; cache.clear(); for (const f of waiting) f(); waiting.clear();
  // Rede lenta: a letra que chega depois do prazo muda a medida de tudo, como uma janela que mudou de tamanho.
  document.fonts.addEventListener('loadingdone', () => { cache.clear(); window.dispatchEvent(new Event('resize')); });
});
export const onFont = (f) => { if (fontLoaded) f(); else waiting.add(f); };

function setFont(g, step, weight, size) { g.font = `${weight} ${size}px ${FAMILY}`; g.fontStretch = STEPS[step][1]; }

// Medidas de uma linha a 100 px: largura em cada passo e quanto a tinta sobe e
// desce da linha de base (acento e cedilha contam).
function measure(text, weight) {
  const key = `${weight}|${text}`;
  let m = cache.get(key);
  if (m) return m;
  const w = [];
  let up = 0, down = 0;
  STEPS.forEach((_, i) => {
    setFont(ctx, i, weight, 100);
    const t = ctx.measureText(text);
    w.push(t.width);
    if (i === 0) { up = t.actualBoundingBoxAscent; down = Math.max(0, t.actualBoundingBoxDescent); }
  });
  m = { w, up, down };
  cache.set(key, m);
  return m;
}

const widthAt = (m, stretch) => {
  let i = 0;
  while (i < STEPS.length - 2 && stretch > STEPS[i + 1][0]) i++;
  const [a, b] = [STEPS[i][0], STEPS[i + 1][0]];
  return m.w[i] + ((m.w[i + 1] - m.w[i]) * (stretch - a)) / (b - a);
};

// Largura de letra (e tamanho, se passar dos limites do tipo) para o texto ter
// exatamente `width` px de largura no tamanho pedido.
export function fitLine(text, width, size, weight = HEAVY, max = 125) {
  const m = measure(text, weight), want = (width / size) * 100;
  if (widthAt(m, 62.5) >= want) return { size: (width / widthAt(m, 62.5)) * 100, stretch: 62.5, ...inkOf(m) };
  if (widthAt(m, max) <= want) return { size: (width / widthAt(m, max)) * 100, stretch: max, ...inkOf(m) };
  let lo = 62.5, hi = max;
  for (let i = 0; i < 18; i++) { const mid = (lo + hi) / 2; if (widthAt(m, mid) < want) lo = mid; else hi = mid; }
  return { size, stretch: lo, ...inkOf(m) };
}
const inkOf = (m) => ({ up: m.up / 100, down: m.down / 100 });

// Aplica nos elementos data-fit="tamanho em rem" (data-fit-max limita quanto a
// letra cresce quando o texto é curto demais; o que sobra da linha é do fio de
// kit.letterList, e o pai ganha a classe `sobra`). A caixa fica justa na tinta.
export function fitAll(root) {
  const list = [...root.querySelectorAll('[data-fit]')];
  if (!list.length) return;
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
  // Lê tudo antes de escrever: medir e escrever alternado refaz o layout a cada item.
  const jobs = list.map((el) => {
    const own = !el.dataset.fitMax, box = own ? el : el.parentElement, cs = getComputedStyle(box);
    const w = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const text = getComputedStyle(el).textTransform === 'uppercase' ? el.textContent.toLocaleUpperCase('pt-BR') : el.textContent;
    return { el, w, text, want: parseFloat(el.dataset.fit) * rem, max: (parseFloat(el.dataset.fitMax) || 99) * rem };
  });
  for (const j of jobs) {
    if (!(j.w > 0) || !j.text) continue;
    const f = fitLine(j.text, j.w - 1, j.want);
    const size = Math.min(f.size, j.max);
    const s = j.el.style;
    s.fontSize = `${size.toFixed(2)}px`; s.fontStretch = `${f.stretch.toFixed(2)}%`;
    if (j.el.dataset.fitMax) j.el.parentElement.classList.toggle('sobra', f.size > j.max * 1.12);
    s.setProperty('--sobe', f.up.toFixed(3)); s.setProperty('--desce', f.down.toFixed(3));
  }
}

// ---------- impressão em canvas ----------

// Falhas de tinta: veio da madeira e pontos onde o rolo não pegou. Um ladrilho só,
// feito uma vez, tirado da letra já impressa.
let wear = null;
function wearTile() {
  if (wear) return wear;
  const n = 512, c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d');
  let s = 7;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.strokeStyle = '#000'; g.fillStyle = '#000';
  for (let i = 0; i < 90; i++) { // veios quase horizontais
    const y = r() * n, x = r() * n, l = 40 + r() * 220;
    g.globalAlpha = 0.05 + r() * 0.16; g.lineWidth = 0.5 + r() * 1.1;
    for (const ox of [0, -n]) { g.beginPath(); g.moveTo(x + ox, y); g.bezierCurveTo(x + ox + l * 0.3, y + r() * 4 - 2, x + ox + l * 0.6, y + r() * 4 - 2, x + ox + l, y + r() * 5 - 2.5); g.stroke(); }
  }
  for (let i = 0; i < 900; i++) { g.globalAlpha = 0.15 + r() * 0.5; const d = 0.4 + r() * r() * 2.2; g.beginPath(); g.arc(r() * n, r() * n, d, 0, 6.3); g.fill(); }
  return (wear = c);
}

// Bloco de linhas justificadas dentro de um retângulo. lines: textos; opt:
//   x, y, w, h · color · gap (fração da altura) · worn (0..1, falhas de tinta)
//   align ('top' | 'middle' | 'bottom', quando sobra altura)
//   stretchY  até quanto a letra pode esticar na vertical para fechar a altura
// Devolve a caixa de cada linha: [{ x, y, w, h }].
export function printLines(g, lines, { x = 0, y = 0, w, h, color = 0x15181c, gap = 0.028, weight = 900, worn = 0.6, align = 'top', stretchY = 1.28 } = {}) {
  const ms = lines.map((t) => measure(t, weight)), n = lines.length, space = gap * h * (n - 1);
  const height = (m, i) => (w / m.w[i]) * (m.up + m.down);
  // A combinação de larguras cuja altura somada mais se aproxima da pedida.
  let best = null;
  const total = STEPS.length ** n;
  for (let k = 0; k < total; k++) {
    let q = k, sum = 0;
    const pick = [];
    for (let i = 0; i < n; i++) { const st = q % STEPS.length; q = (q / STEPS.length) | 0; pick.push(st); sum += height(ms[i], st); }
    const ky = (h - space) / sum;
    // Prefere letra estreita (mais cartaz) e linhas de altura parecida.
    const score = Math.abs(Math.log(ky)) * (ky < 1 ? 3 : 1) + pick.reduce((a, b) => a + b, 0) * 0.02;
    if (!best || score < best.score) best = { score, pick, ky };
  }
  const ky = Math.min(stretchY, Math.max(0.82, best.ky));
  const sizes = ms.map((m, i) => (w / m.w[best.pick[i]]) * 100);
  const hs = ms.map((m, i) => height(m, best.pick[i]) * ky);
  // Mesmo a letra mais larga ficou alta demais: o bloco todo encolhe.
  const all = hs.reduce((a, b) => a + b, 0) + space, shrink = Math.min(1, h / all);
  let top = y + (align === 'middle' ? (h - all * shrink) / 2 : align === 'bottom' ? h - all * shrink : 0);
  const boxes = [];
  g.save();
  g.fillStyle = typeof color === 'number' ? hex(color) : color;
  g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  lines.forEach((t, i) => {
    const lh = hs[i] * shrink;
    setFont(g, best.pick[i], weight, sizes[i]);
    g.save();
    g.translate(x, top + (ms[i].up / 100) * sizes[i] * ky * shrink);
    g.scale(shrink, ky * shrink);
    g.fillText(t, 0, 0);
    g.restore();
    boxes.push({ x, y: top, w: w * shrink, h: lh });
    top += lh + (space / Math.max(1, n - 1)) * shrink;
  });
  g.restore();
  if (worn > 0) gasta(g, x, y, w, h, worn);
  return boxes;
}

// Fura o que já está impresso na caixa: as falhas mostram o que houver atrás do papel.
export function gasta(g, x, y, w, h, worn = 0.6) {
  g.save();
  g.globalCompositeOperation = 'destination-out'; g.globalAlpha = worn;
  g.fillStyle = g.createPattern(wearTile(), 'repeat');
  g.fillRect(x, y, w, h);
  g.restore();
}

// O que identifica o clube na camisa e nas telas: as cores resolvidas do uniforme, a
// tinta do número e o escudo inventado (uma forma e um ícone nas cores do time). O
// mesmo desenho vai para a camisa (render/anim/body/atlas.js) e para as telas, de 24
// a 200 px: os detalhes finos (filete, meia sombra) só entram quando há tamanho.
//
// team.kit.crest = { shape, icon } · letras no lugar do ícone: { shape, letras: 'ABC' } ·
// imagem de quem joga: { shape, icon, img }, com img vindo de guardaFigura(). Tudo é
// desenhado num quadrado de -1 a 1, y para baixo.

// ---------- cores ----------
const INK = 0x16181d, PAPER = 0xf6f7fa;
const rgb = (c) => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
export const hex = (c) => '#' + (c >>> 0).toString(16).padStart(6, '0').slice(-6);
export const mixC = (a, b, t) => { const A = rgb(a), B = rgb(b); return (Math.round(A[0] + (B[0] - A[0]) * t) << 16) | (Math.round(A[1] + (B[1] - A[1]) * t) << 8) | Math.round(A[2] + (B[2] - A[2]) * t); };
export const shade = (c, f) => (f < 1 ? mixC(c, 0x000000, 1 - f) : mixC(c, 0xffffff, f - 1));
export const lum = (c) => { const [r, g, b] = rgb(c); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
export const contrast = (c) => (lum(c) > 0.55 ? INK : PAPER);
// Razão de contraste da WCAG (1 a 21).
const light = (c) => { const [r, g, b] = rgb(c).map((v) => (v / 255 <= 0.04045 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const ratio = (a, b) => { const x = light(a), y = light(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

// Distância de cor "redmean": barata e mais próxima do olho que a distância RGB pura.
export function colorDistance(a, b) {
  const [r1, g1, b1] = rgb(a), [r2, g2, b2] = rgb(b), rm = (r1 + r2) / 2, dr = r1 - r2, dg = g1 - g2, db = b1 - b2;
  return Math.sqrt((2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db);
}

// Cores do uniforme já resolvidas (os campos opcionais estão em data/teams.js).
export function kitColors(kit, gk) {
  const shirt = gk ? (kit.gk ?? kit.shirt) : kit.shirt;
  const shorts = gk ? (kit.gkShorts ?? kit.shorts) : kit.shorts;
  const socks = gk ? (kit.gk ?? kit.socks ?? kit.shirt) : (kit.socks ?? kit.shirt);
  const p2 = gk ? shade(shirt, 0.62) : (kit.p2 ?? (Math.abs(lum(kit.shorts) - lum(shirt)) > 0.2 ? kit.shorts : shade(shirt, lum(shirt) > 0.5 ? 0.7 : 1.45)));
  const trim = gk ? shade(shirt, 0.5) : (kit.trim ?? p2);
  const num = gk ? contrast(shirt) : (kit.num ?? contrast(shirt));
  return { shirt, shorts, socks, p2, trim, num, pattern: gk ? 'goleiro' : (kit.pattern || 'liso'), boots: kit.boots, crest: kit.crest || null };
}

// Desenhos da camisa que passam por trás do número (ou do nome) em cada lugar.
const BEHIND = { peito: ['listras', 'aros', 'faixa', 'metade'], costas: ['listras', 'aros', 'faixa', 'metade', 'ombros'], nome: ['listras', 'aros', 'faixa', 'metade', 'goleiro'] };
// Tinta do número: 3:1 ou mais contra cada cor que fica embaixo dele. C: kitColors;
// at: 'peito' | 'costas' | 'nome' | 'calcao'. Vale a cor do clube (costas e nome
// seguem o peito); se ela some em alguma parte, outra cor dele, ou preto ou branco com
// folga; se nenhuma serve para o desenho inteiro, contorno largo (wide) numa cor que se
// destaca da do número. Devolve { fill, line, wide }.
export function numberInk(C, at) {
  const under = at === 'calcao' ? [C.shorts] : at === 'nome' && C.pattern === 'ombros' ? [C.p2] : BEHIND[at].includes(C.pattern) ? [C.shirt, C.p2] : [C.shirt];
  const worst = (c) => Math.min(...under.map((u) => ratio(c, u)));
  const first = at === 'costas' ? numberInk(C, 'peito').fill : at === 'nome' ? numberInk(C, 'costas').fill : C.num;
  const club = at === 'calcao' ? [] : [first, C.num, C.trim, C.shorts, C.socks], plain = [PAPER, INK].sort((a, b) => worst(b) - worst(a)), list = [...club, ...plain];
  const one = club.find((c) => worst(c) >= 3) ?? plain.find((c) => worst(c) >= (club.length ? 4.5 : 3));
  if (one !== undefined) { const line = mixC(C.trim, one, 0.15); return { fill: one, line: Math.abs(lum(line) - lum(one)) > 0.15 ? line : null, wide: false }; }
  let best = null;
  for (const fill of list) for (const line of list) {
    if (ratio(fill, line) < 4.5) continue;
    // Conta mais a cor da camisa, que ocupa mais do número, e a cor de sempre dele.
    const s = 1.5 * Math.log(ratio(fill, under[0])) + Math.log(ratio(fill, under[1])) + (fill === first ? 1 : 0);
    if (!best || s > best.s) best = { s, fill, line, wide: true };
  }
  return best;
}

// ---------- formas ----------
// d: contorno; icon: [x, y, escala] do ícone dentro da forma.
const SHAPES = {
  escudo: { d: 'M-.86-1H.86V.08C.86.66.42.98 0 1.16-.42.98-.86.66-.86.08Z', icon: [0, -0.05, 1] },
  circulo: { d: 'M0-1.04A1.04 1.04 0 1 1 0 1.04 1.04 1.04 0 1 1 0-1.04Z', icon: [0, 0, 1] },
  losango: { d: 'M0-1.18.98 0 0 1.18-.98 0Z', icon: [0, 0, 0.76] },
  // Flâmula pendurada, com a ponta em rabo de andorinha.
  flamula: { d: 'M-.8-1.02H.8V1.1L0 .7-.8 1.1Z', icon: [0, -0.18, 0.92], extra: 'M-.98-1.14H.98V-.96H-.98Z' },
  hexagono: { d: 'M0-1.14.98-.57V.57L0 1.14-.98.57V-.57Z', icon: [0, 0, 0.98] },
  // Redondo com uma fita na frente, embaixo.
  redondo_faixa: { d: 'M0-1.02A1.02 1.02 0 1 1 0 1.02 1.02 1.02 0 1 1 0-1.02Z', icon: [0, -0.24, 0.82], ribbon: true },
};
export const CREST_SHAPES = Object.keys(SHAPES);

// ---------- ícones ----------
// Passos: ['f', contorno] pinta na cor do ícone; ['s', linha, grossura] traça;
// ['c', contorno] e ['k', linha, grossura] recortam na cor do escudo.
const ring = (n, r, x0 = 0, y0 = 0, a0 = 0) => Array.from({ length: n }, (_, k) => { const a = a0 + (k * 2 * Math.PI) / n; return [x0 + Math.cos(a) * r, y0 + Math.sin(a) * r]; });
const disc = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const poly = (pts) => 'M' + pts.map((p) => `${p[0].toFixed(3)} ${p[1].toFixed(3)}`).join('L') + 'Z';

const ICONS = {
  onda: [
    ['f', 'M-.72.42C-.66-.3-.2-.7.26-.62.62-.56.74-.2.54.06.44-.14.24-.18.1-.04-.06.14.1.38.7.42Z'],
    ['s', 'M-.7.68C-.5.56-.36.56-.2.68S.12.8.3.68.56.58.7.66', 0.13],
  ],
  raio: [['f', 'M.2-.84-.46.12H-.06L-.22.84.48-.2H.06Z']],
  cacto: [['s', 'M0 .74V-.62', 0.3], ['s', 'M0 .2H-.3Q-.44.2-.44.06V-.2', 0.2], ['s', 'M0 .02H.3Q.44.02.44-.12V-.42', 0.2], ['s', 'M-.5.76H.5', 0.12]],
  farol: [
    ['f', 'M-.3.78-.17-.26H.17L.3.78Z'], ['f', 'M-.24-.24V-.36H.24V-.24Z'], ['f', 'M-.15-.4V-.6L0-.76.15-.6V-.4Z'],
    ['c', 'M-.225.2-.195-.02H.195L.225.2ZM-.275.6-.25.4H.25L.275.6Z'],
    ['f', 'M.24-.58.78-.82V-.34L.24-.44ZM-.24-.58-.78-.82V-.34L-.24-.44Z'],
  ],
  floco: [0, 1, 2, 3, 4, 5].map((k) => {
    const a = (k * Math.PI) / 3 - Math.PI / 2, P = (r, d) => `${(Math.cos(a + d) * r).toFixed(3)} ${(Math.sin(a + d) * r).toFixed(3)}`;
    return ['s', `M0 0L${P(0.78, 0)}M${P(0.66, 0.42)}L${P(0.42, 0)}L${P(0.66, -0.42)}`, 0.12];
  }),
  picareta: [['s', 'M-.56.66.24-.18', 0.17], ['f', 'M-.34-.62C.16-.86.86-.16.64.36.56.02.3-.14.12-.3-.02-.44-.12-.6-.34-.62Z']],
  flor: [
    ...ring(5, 0.42, 0, 0, -Math.PI / 2).map(([x, y]) => ['f', disc(x, y, 0.29)]),
    ...ring(5, 0.3, 0, 0, -Math.PI / 2 + Math.PI / 5).map(([x, y]) => ['k', `M${(x * 0.6).toFixed(3)} ${(y * 0.6).toFixed(3)}L${(x * 1.9).toFixed(3)} ${(y * 1.9).toFixed(3)}`, 0.05]),
    ['c', disc(0, 0, 0.17)],
  ],
  sol: [
    ['f', 'M-.42.3A.42.42 0 0 1 .42.3Z'],
    ...[0, 1, 2, 3, 4].map((k) => { const a = Math.PI + ((k + 0.5) * Math.PI) / 5; return ['s', `M${(Math.cos(a) * 0.58).toFixed(3)} ${(0.3 + Math.sin(a) * 0.58).toFixed(3)}L${(Math.cos(a) * 0.86).toFixed(3)} ${(0.3 + Math.sin(a) * 0.86).toFixed(3)}`, 0.14]; }),
    ['s', 'M-.72.48H.72M-.42.7H.42', 0.12],
  ],
  estrela: [['f', poly(ring(10, 1, 0, 0.04, -Math.PI / 2).map(([x, y], i) => (i & 1 ? [x * 0.34, y * 0.34] : [x * 0.78, y * 0.78])))]],
  coqueiro: [
    ['s', 'M-.12.76C-.06.36.02.1.08-.2', 0.16],
    ['f', 'M.08-.26C-.1-.62-.5-.66-.74-.36-.5-.44-.26-.38.08-.18Z'], ['f', 'M.08-.26C.2-.62.56-.66.78-.38.56-.44.34-.4.08-.18Z'],
    ['f', 'M.08-.24C-.24-.4-.56-.18-.6.18-.42-.04-.2-.12.1-.14Z'], ['f', 'M.08-.24C.4-.4.66-.18.7.18.52-.04.34-.12.08-.14Z'],
    ['f', 'M.06-.24C-.1-.56.06-.82.3-.84.18-.66.2-.46.14-.2Z'], ['s', 'M-.5.78H.42', 0.12],
  ],
  canoa: [
    ['f', 'M-.8-.02C-.5.14.5.14.8-.02.72.34.46.46 0 .46S-.72.34-.8-.02Z'],
    ['s', 'M-.34.2.4-.72', 0.1], ['f', 'M.3-.66C.32-.84.48-.92.6-.86.62-.72.5-.6.4-.58Z'],
    ['s', 'M-.66.7C-.5.58-.34.58-.18.7S.18.82.34.7.56.6.68.68', 0.1],
  ],
  trem: [
    ['f', 'M-.46.36V-.4C-.46-.66-.24-.76 0-.76S.46-.66.46-.4V.36Z'], ['c', 'M-.3-.12V-.4C-.3-.5-.22-.54 0-.54S.3-.5.3-.4V-.12Z'],
    ['c', disc(-0.24, 0.14, 0.085) + disc(0.24, 0.14, 0.085)], ['f', 'M-.6.42H.6L.42.6H-.42Z'], ['s', 'M-.36.62-.54.82M.36.62.54.82M-.44.74H.44', 0.09],
  ],
  engrenagem: [
    ...ring(8, 0.6).map(([x, y]) => ['s', `M${(x * 0.6).toFixed(3)} ${(y * 0.6).toFixed(3)}L${(x * 1.16).toFixed(3)} ${(y * 1.16).toFixed(3)}`, 0.24, 'butt']),
    ['f', disc(0, 0, 0.54)], ['c', disc(0, 0, 0.24)],
  ],
  cana: [
    ['s', 'M-.34.76-.2-.42M.02.76V-.56M.38.76.24-.42', 0.17],
    ['k', 'M-.42.42-.18.44M-.4.08-.14.1M-.1.36H.14M-.1 0H.14M.2.44.46.42M.16.1.42.08', 0.055],
    ['f', 'M-.18-.36C-.24-.66-.5-.72-.74-.58-.52-.56-.4-.42-.24-.24Z'], ['f', 'M.22-.36C.28-.66.54-.72.78-.58.56-.56.44-.42.28-.24Z'], ['f', 'M-.08-.5C-.12-.72 0-.84.16-.9.12-.76.12-.66.1-.5Z'],
  ],
  cafe: [
    ['f', 'M-.7.24C-.72-.12-.4-.42-.1-.36.18-.3.2.08-.04.34-.26.6-.66.6-.7.24Z'], ['k', 'M-.6.42C-.4.2-.5.06-.34-.04S-.2-.18-.08-.34', 0.075],
    ['f', 'M.02.44C.04.16.3-.02.52.06.74.14.72.46.54.64.34.8 0 .72.02.44Z'], ['k', 'M.1.62C.26.48.2.38.34.3S.46.18.56.08', 0.07],
    ['f', 'M-.04-.42C.04-.74.4-.88.72-.76.64-.46.3-.26-.04-.42Z'], ['k', 'M.04-.46.5-.66', 0.05],
  ],
  boi: [
    ['f', 'M-.28-.3C-.5-.28-.76-.42-.78-.8-.62-.62-.4-.58-.24-.56H.24C.4-.58.62-.62.78-.8.76-.42.5-.28.28-.3Z'],
    ['f', 'M-.3-.34H.3C.34-.02.24.24.24.42.24.68.12.76 0 .76S-.24.68-.24.42C-.24.24-.34-.02-.3-.34Z'],
    ['f', 'M-.32-.2C-.5-.24-.66-.16-.7.02-.52.08-.38.02-.3-.08ZM.32-.2C.5-.24.66-.16.7.02.52.08.38.02.3-.08Z'],
    ['c', disc(-0.15, -0.04, 0.055) + disc(0.15, -0.04, 0.055) + disc(-0.1, 0.54, 0.05) + disc(0.1, 0.54, 0.05)], ['k', 'M-.2.32H.2', 0.05],
  ],
  arara: [
    ['f', 'M-.5.78C-.62.2-.6-.36-.2-.64.1-.84.44-.7.56-.42.74-.36.82-.12.7.18.62.02.5-.06.36-.06.3.22.36.5.3.78Z'],
    ['c', 'M.1-.38C.22-.54.44-.46.46-.28.36-.16.18-.18.1-.38Z'], ['f', disc(0.28, -0.34, 0.075)], ['k', 'M.4-.14C.5-.2.56-.3.56-.44', 0.055],
    ['k', 'M-.36.74C-.4.5-.36.32-.22.18M-.12.74C-.16.56-.1.42.02.32', 0.07],
  ],
  montanha: [
    ['f', 'M-.84.62-.24-.6.1.06.3-.28.84.62Z'], ['c', 'M-.24-.42-.42-.05-.3.02-.2-.1-.08.04-.03-.02Z'], ['c', 'M.3-.12.2.06.29.14.36.05.43.1Z'],
  ],
  ponte: [
    ['s', 'M-.8.22H.8', 0.14], ['s', 'M-.4.6V-.62M.4.6V-.62', 0.14], ['s', 'M-.8.12C-.66-.12-.5-.36-.4-.56-.26-.06.26-.06.4-.56.5-.36.66-.12.8.12', 0.08],
    ['s', 'M-.16.18V-.14M.16.18V-.14M-.6.18V-.12M.6.18V-.12', 0.055], ['s', 'M-.7.72C-.52.62-.38.62-.2.72S.14.82.3.72.56.64.7.7', 0.09],
  ],
  lua: [['f', 'M.18-.76C-.34-.72-.68-.36-.68.04S-.32.78.12.78C.36.78.54.7.68.56.2.6-.16.32-.18-.06-.2-.36-.04-.62.18-.76Z'], ['f', poly(ring(10, 1, 0.42, -0.14, -Math.PI / 2).map(([x, y], i) => { const k = i & 1 ? 0.11 : 0.27; return [0.42 + (x - 0.42) * k, -0.14 + (y + 0.14) * k]; }))]],
  violao: [
    ['s', 'M-.02.02.56-.62', 0.13], ['s', 'M.5-.72.68-.54', 0.16], ['f', disc(-0.36, 0.38, 0.38)], ['f', disc(-0.06, 0.06, 0.28)],
    ['c', disc(-0.2, 0.2, 0.12)], ['k', 'M-.54.42-.4.56', 0.07],
  ],
  peixe: [
    ['f', 'M-.44 0C-.2-.4.42-.46.8 0 .42.46-.2.4-.44 0Z'], ['f', 'M-.34 0-.8-.36C-.7-.12-.7.12-.8.36Z'], ['f', 'M.02-.28C.1-.5.3-.54.46-.48L.36-.24Z'],
    ['c', disc(0.52, -0.08, 0.065)], ['k', 'M.28-.24C.18-.08.18.08.28.24', 0.06], ['s', 'M-.4.66C-.26.58-.12.58.04.66S.32.74.46.66', 0.09],
  ],
  sino: [
    ['f', 'M-.6.44C-.42.28-.42.06-.4-.18-.36-.5-.18-.62 0-.62S.36-.5.4-.18C.42.06.42.28.6.44Z'], ['f', disc(0, 0.6, 0.15)], ['s', 'M0-.66V-.76', 0.17],
    ['k', 'M-.46.27H.46', 0.06],
  ],
};
export const CREST_ICONS = Object.keys(ICONS);

// ---------- letras e imagem ----------
// Letras com a cara do cartaz, esticadas até encher o lugar do ícone (meia largura 0,74).
function drawLetters(g, text, color) {
  g.font = '900 100px Archivo, "Arial Narrow", Impact, sans-serif'; g.fontStretch = 'extra-condensed';
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  const m = g.measureText(text), l = m.actualBoundingBoxLeft, w = l + m.actualBoundingBoxRight, up = m.actualBoundingBoxAscent, h = up + m.actualBoundingBoxDescent;
  const kx = Math.min(1.48 / w, (1.24 / h) * 1.2), ky = Math.min(1.24 / h, kx * 1.25);
  g.save(); g.scale(kx, ky); g.fillStyle = color; g.fillText(text, l - w / 2, up - h / 2); g.restore();
}

// Imagens de escudo em memória. O uniforme vira texto em muita comparação (foto, boneco,
// cena), então ele leva só uma chave curta, e a figura fica aqui.
const figures = new Map(); // chave → { url, img, wait }
const keyOf = (url) => { let h = 2166136261; for (let i = 0; i < url.length; i++) h = Math.imul(h ^ url.charCodeAt(i), 16777619) >>> 0; return `fig-${h.toString(36)}-${url.length}`; };
// Guarda uma imagem (data URL) e devolve a chave. ready: a mesma figura já desenhada (canvas),
// para valer na hora; sem ela, até a imagem abrir o escudo sai com a forma e as cores.
export function guardaFigura(url, ready = null) {
  const key = keyOf(url);
  let f = figures.get(key);
  if (!f) figures.set(key, (f = { url, img: null, wait: null }));
  if (ready) f.img = ready;
  else if (!f.img && !f.wait) f.wait = new Promise((ok) => { const im = new Image(); im.onload = () => { f.img = im; ok(); }; im.onerror = ok; im.src = url; });
  return key;
}
export const figuraURL = (key) => { const f = figures.get(key); return f ? f.url : null; };
// Promessa: todas as imagens guardadas até aqui já abriram (ou não abrem).
export const figurasProntas = () => Promise.all([...figures.values()].map((f) => f.wait));
const figureOf = (crest) => { const f = crest && crest.img && figures.get(crest.img); return f ? f.img : null; };

// Contornos prontos (o mesmo escudo é desenhado muitas vezes).
const paths = new Map();
const path = (d) => { let p = paths.get(d); if (!p) paths.set(d, (p = new Path2D(d))); return p; };

// Cores do escudo sobre a camisa: { shirt, p2 } já resolvidas.
const colorsOf = (shirt, p2) => { const a = p2 == null || p2 === shirt ? contrast(shirt) : p2; return [a, contrast(a)]; };

// Pinta o escudo centrado em (cx, cy), com meia largura s, num contexto 2D.
// accent (opcional): cor do filete interno e da fita, se contrastar com o fundo.
export function drawCrest(g, cx, cy, s, crest, shirt, p2, accent) {
  const cr = crest || {}, S = SHAPES[cr.shape] || SHAPES.escudo, [a, b] = colorsOf(shirt, p2), pic = figureOf(cr);
  if (pic) { // inteira, no tamanho que as formas ocupam
    const k = (2.32 * s) / Math.max(pic.width, pic.height), w = pic.width * k, h = pic.height * k;
    g.save(); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(pic, cx - w / 2, cy - h / 2, w, h); g.restore();
    return;
  }
  const A = hex(a), B = hex(b), fine = s >= 20, body = path(S.d);
  const ac = accent != null && Math.abs(lum(accent) - lum(a)) > 0.18 ? hex(accent) : B;
  g.save(); g.translate(cx, cy); g.scale(s, s); g.lineJoin = 'round';
  g.fillStyle = A; g.fill(body);
  if (fine) {
    // Meia sombra vertical: dá corpo ao escudo grande.
    g.save(); g.clip(body); g.fillStyle = lum(a) > 0.5 ? 'rgba(0,0,0,.07)' : 'rgba(255,255,255,.07)'; g.fillRect(0, -1.3, 1.3, 2.6); g.restore();
    g.save(); g.scale(0.86, 0.86); g.lineWidth = 0.045; g.strokeStyle = ac; g.stroke(body); g.restore();
  }
  g.lineWidth = fine ? 0.12 : 0.17; g.strokeStyle = B; g.stroke(body);
  if (S.extra) { g.fillStyle = B; g.fill(path(S.extra)); }

  g.save(); g.translate(S.icon[0], S.icon[1]); const k = S.icon[2] * (fine ? 0.8 : 0.9); g.scale(k, k);
  if (cr.letras) drawLetters(g, cr.letras, B);
  else for (const [op, d, w, cap] of ICONS[cr.icon] || ICONS.estrela) {
    const cut = op === 'c' || op === 'k';
    if (op === 'f' || op === 'c') { g.fillStyle = cut ? A : B; g.fill(path(d)); }
    else { g.strokeStyle = cut ? A : B; g.lineWidth = w; g.lineCap = cap || 'round'; g.stroke(path(d)); }
  }
  g.restore();

  if (S.ribbon) {
    g.fillStyle = B; g.fill(path('M-1.2.34H-.8V.78H-1.2L-1.06.56ZM1.2.34H.8V.78H1.2L1.06.56Z'));
    const r = path('M-.96.28H.96V.7H-.96Z');
    g.fillStyle = ac; g.fill(r); g.lineWidth = fine ? 0.07 : 0.1; g.strokeStyle = A; g.stroke(r);
    if (fine) { g.fillStyle = A; for (const x of [-0.44, 0, 0.44]) g.fill(path(poly(ring(10, 1, 0, 0, -Math.PI / 2).map(([u, v], i) => [x + u * (i & 1 ? 0.045 : 0.115), 0.5 + v * (i & 1 ? 0.045 : 0.115)])))); }
  }
  g.restore();
}

// Escudo de um time como imagem (data URL) para as telas. Guardado por desenho e tamanho.
const cache = new Map();
export function crestURL(team, px = 96) {
  // Imagem que ainda não abriu e letra sem a fonte são outro desenho: não ficam no lugar do certo.
  const k = team.kit, c = k.crest || {}, late = c.img ? !!figureOf(c) : c.letras ? document.fonts.check('900 20px Archivo') : '';
  const key = [c.shape, c.icon, c.letras, c.img, late, k.shirt, k.p2, k.shorts, k.trim, px].join('|');
  if (cache.has(key)) return cache.get(key);
  const cv = document.createElement('canvas'); cv.width = px; cv.height = px;
  drawCrest(cv.getContext('2d'), px / 2, px / 2, px * (c.shape === 'redondo_faixa' ? 0.4 : 0.405), c, k.shirt, k.p2 ?? k.shorts, k.trim);
  const url = cv.toDataURL();
  cache.set(key, url);
  if (cache.size > 400) cache.delete(cache.keys().next().value);
  return url;
}

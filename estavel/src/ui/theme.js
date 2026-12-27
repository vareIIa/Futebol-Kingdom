// Do uniforme às tintas da tela: três cores para o degradê (tinta de rolo
// dividido) e a cor da letra, com o contraste conferido por conta.
//
// Como sai de um uniforme: a cor mais escura do clube vira a TINTA DA LETRA e as
// outras viram o papel pintado (Carvoeiros: letra carvão sobre dourados; Geada:
// letra marinho sobre azul e branco). Se a camisa é escura demais para isso
// (Vale do Trovão, roxo), inverte: letra clara sobre os tons da camisa. Vence a
// opção que menos mexe na cor da camisa, e o que faltar de contraste é corrigido
// na luminosidade, sem trocar o matiz.
export const INK = 0x15181c;
export const PAPER = 0xf3f5f4;
export const GAME_INKS = [0x17a05a, 0xf4d21f, 0xf2662b]; // sem clube em foco
export const MIN_CONTRAST = 5; // acima de 4,5: sobra para os cantos, que a vitrine escurece até 5%

export const hex = (n) => '#' + (n >>> 0).toString(16).padStart(6, '0').slice(-6);

// ---------- cor ----------

const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const gam = (v) => Math.round(255 * Math.min(1, Math.max(0, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)));
const rgb = (n) => [(n >> 16) & 255, (n >> 8) & 255, n & 255];

export const luminance = (n) => { const [r, g, b] = rgb(n); return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b); };
// Razão de contraste da WCAG (1 a 21).
export const contrast = (a, b) => { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

// OKLCH: luminosidade, croma e matiz como o olho vê. Clarear ou escurecer aqui
// não muda o matiz, o que em RGB acontece.
export function toLch(n) {
  const [r, g, b] = rgb(n).map(lin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(A, B), Math.atan2(B, A)];
}
function lchRaw(L, C, h) {
  const A = C * Math.cos(h), B = C * Math.sin(h);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3, m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3, s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}
// Fora do que a tela mostra, o croma desce até caber (o matiz fica).
export function fromLch(L, C, h) {
  L = Math.min(1, Math.max(0, L));
  let v = lchRaw(L, C, h);
  for (let i = 0; i < 24 && v.some((x) => x < -0.002 || x > 1.002); i++) { C *= 0.92; v = lchRaw(L, C, h); }
  return (gam(v[0]) << 16) | (gam(v[1]) << 8) | gam(v[2]);
}
const shift = (n, dL, dC = 1, dh = 0) => { const [L, C, h] = toLch(n); return fromLch(L + dL, C * dC, h + (dh * Math.PI) / 180); };
export const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return x.reduce((s, v, i) => (s << 8) | Math.round(v + (y[i] - v) * t), 0); };
const near = (a, b) => { const x = toLch(a), y = toLch(b); return Math.hypot(x[0] - y[0], x[1] * Math.cos(x[2]) - y[1] * Math.cos(y[2]), x[1] * Math.sin(x[2]) - y[1] * Math.sin(y[2])); };

// Mistura como a vitrine e o CSS (`in oklab`) fazem: o meio não fica acinzentado.
export function mixLab(a, b, t) {
  const x = toLch(a), y = toLch(b), A = x[1] * Math.cos(x[2]) * (1 - t) + y[1] * Math.cos(y[2]) * t, B = x[1] * Math.sin(x[2]) * (1 - t) + y[1] * Math.sin(y[2]) * t;
  return fromLch(x[0] + (y[0] - x[0]) * t, Math.hypot(A, B), Math.atan2(B, A));
}

// Pior contraste da letra ao longo do degradê (o meio da mistura também conta).
export function worst(type, inks) {
  let w = 99;
  for (let i = 0; i < inks.length - 1; i++) for (let t = 0; t <= 1; t += 0.1) w = Math.min(w, contrast(type, mixLab(inks[i], inks[i + 1], t)));
  return w;
}

// Cor levada até ter contraste com a letra, mexendo só na luminosidade.
function fit(color, type) {
  const dir = luminance(type) < 0.18 ? 1 : -1;
  let c = color;
  for (let k = 0; k < 60 && contrast(c, type) < MIN_CONTRAST; k++) c = shift(color, dir * 0.01 * (k + 1));
  return c;
}

// ---------- tema ----------

// Tema: inks = degradê (topo, meio, base) · type = letra sobre ele · focus /
// focusType = item em foco (inversão) · main = cor que identifica o clube (sempre
// a camisa, para fichas e gráficos) · onMain = letra sobre main.
function build(id, inks, type, main) {
  const light = luminance(type) > 0.18;
  // Letra do item em foco: a tinta mais viva do degradê, se der para ler; senão papel.
  const vivid = inks.slice().sort((a, b) => toLch(b)[1] - toLch(a)[1])[0];
  const focusType = light ? (contrast(type, vivid) >= MIN_CONTRAST ? shift(vivid, -0.06) : INK) : PAPER;
  return {
    id, inks, type, light, focus: type, focusType, main,
    onMain: contrast(PAPER, main) >= MIN_CONTRAST ? PAPER : contrast(INK, main) >= contrast(PAPER, main) ? INK : PAPER,
    contrast: worst(type, inks),
  };
}

export const GAME_THEME = build('jogo', GAME_INKS, INK, GAME_INKS[0]);

function plan(cols, type, shirt) {
  const usable = [];
  let cost = 0;
  for (const c of cols) {
    if (near(c, type) < 0.16) continue; // é a própria letra
    const f = fit(c, type), d = Math.abs(toLch(f)[0] - toLch(c)[0]);
    if (c === shirt) cost += d * 3;
    if (d > 0.16) continue;             // teria de mudar tanto que deixa de ser a cor do clube
    if (usable.every((u) => near(u, f) > 0.09)) usable.push(f);
  }
  if (!usable.length) return null;
  // A camisa sumiu do cartaz: só vale se ela é quase preta e virou a própria letra.
  if (!usable.some((u) => near(u, shirt) < 0.2) && toLch(shirt)[0] > 0.36) cost += 0.5;
  return { usable, cost };
}

// Três tintas a partir das que o clube tem. O que falta vem da principal, com o
// matiz um pouco girado: o rolo dividido sempre mostra passagem de cor.
function three(usable, type) {
  const dark = luminance(type) < 0.18;
  const strong = usable.filter((c) => toLch(c)[1] > 0.045), pale = usable.filter((c) => toLch(c)[1] <= 0.045);
  const main = strong[0] ?? usable[0];
  const hue = (toLch(main)[2] * 180) / Math.PI;
  // O claro puxa para o amarelo e o escuro para longe dele, como tinta de verdade.
  const turn = hue > 108 && hue < 175 ? -1 : 1;
  let out;
  if (strong.length >= 2) out = pale.length ? [strong[0], pale[0], strong[1]] : [dark ? shift(main, 0.09, 0.95, turn * 16) : strong[1], main, dark ? strong[1] : shift(main, 0.05, 1, 26)];
  else if (pale.length) out = [main, pale[0], shift(main, dark ? -0.02 : 0.03, 1.12, turn * 24)];
  else out = [shift(main, dark ? 0.1 : -0.08, 0.92, turn * 16), main, shift(main, dark ? -0.05 : 0.05, 1.08, -turn * 22)];
  return out.map((c) => fit(c, type));
}

// Letra escurecida (ou clareada) até o contraste passar no degradê inteiro.
function settle(type, inks) {
  const dir = luminance(type) < 0.18 ? -0.01 : 0.01;
  let t = type;
  for (let k = 0; k < 30 && worst(t, inks) < MIN_CONTRAST; k++) t = shift(type, dir * (k + 1));
  // Ainda falta: a mistura entre duas tintas passou por um tom escuro (ou claro) demais.
  let out = inks;
  for (let k = 0; k < 30 && worst(t, out) < MIN_CONTRAST; k++) out = out.map((c) => shift(c, -dir));
  return [t, out];
}

const cache = new Map();

// Tema de um clube (ou de um uniforme solto). Sem clube, o do jogo.
export function themeOf(team) {
  const kit = team && (team.kit || team);
  if (!kit || kit.shirt == null) return GAME_THEME;
  const cols = [...new Set([kit.shirt, kit.p2, kit.trim, kit.socks, kit.shorts, kit.num].filter((c) => c != null))];
  const key = cols.join();
  if (cache.has(key)) return { ...cache.get(key), id: team.id || key };
  const byL = cols.slice().sort((a, b) => toLch(a)[0] - toLch(b)[0]);
  const darkest = byL[0], lightest = byL[byL.length - 1];
  const options = [
    toLch(darkest)[0] < 0.42 && darkest !== kit.shirt ? darkest : toLch(darkest)[0] < 0.32 ? darkest : INK,
    toLch(lightest)[0] > 0.92 ? lightest : PAPER,
  ].map((type) => ({ type, plan: plan(cols, type, kit.shirt) })).filter((o) => o.plan);
  options.sort((a, b) => a.plan.cost - b.plan.cost);
  const { type, plan: p } = options[0];
  const [t, inks] = settle(type, three(p.usable, type));
  const theme = build(team.id || key, inks, t, kit.shirt);
  cache.set(key, theme);
  return theme;
}

// Tema com as tintas dadas (o céu de um lugar): a letra é a que se lê melhor sobre elas.
export const themeOfInks = (id, inks, main = inks[1]) => build(id, inks, worst(PAPER, inks) >= worst(INK, inks) ? PAPER : INK, main);

export const gradient = (theme, dir = '180deg') => `linear-gradient(${dir} in oklab, ${theme.inks.map(hex).join(', ')})`;

// Tema como variáveis CSS, para um elemento qualquer da tela (o cartaz inteiro ou
// só a metade de um time).
export function themeVars(theme) {
  const v = {
    '--c1': theme.inks[0], '--c2': theme.inks[1], '--c3': theme.inks[2],
    '--letra': theme.type, '--foco': theme.focus, '--foco-letra': theme.focusType,
    '--clube': theme.main, '--clube-letra': theme.onMain,
  };
  return Object.entries(v).map(([k, c]) => `${k}:${hex(c)}`).join(';');
}

export function applyTheme(el, theme) {
  for (const part of themeVars(theme).split(';')) { const i = part.indexOf(':'); el.style.setProperty(part.slice(0, i), part.slice(i + 1)); }
  el.dataset.letra = theme.light ? 'clara' : 'escura';
}

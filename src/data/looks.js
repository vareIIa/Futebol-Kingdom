// Aparência de pessoa: o objeto `look` (docs/contrato.md), as paletas, o sorteio
// pela semente, os rostos prontos e a lista que monta a tela de criação.
// Dados puros, sem DOM e sem three.js: a carreira e as telas também usam.
// Quem desenha é src/render/anim/body/.

import { Math } from '../core/mat.js'; // (o rosto que sai da semente é o mesmo em toda máquina)

// ---------- paletas (o índice é o que fica salvo: só acrescentar no fim) ----------
export const SKINS = [0xf6d8c4, 0xefc6aa, 0xe6b591, 0xd9a279, 0xc98f64, 0xb67b50, 0xa06741, 0x895434, 0x724329, 0x5f3724, 0x4e2e20, 0x40271d];

export const HAIR_COLORS = [
  ['Preto', 0x17120f], ['Castanho-escuro', 0x2c1c13], ['Castanho', 0x462c1b], ['Castanho-claro', 0x6d472a],
  ['Mel', 0x94673c], ['Loiro-escuro', 0xb08b56], ['Loiro', 0xd4b077], ['Ruivo', 0x9c4722], ['Acaju', 0x5b2517],
  ['Grisalho', 0x74706b], ['Branco', 0xcdc8c0],
  ['Platinado', 0xf0e6cc], ['Amarelo', 0xe9c04f], ['Azul', 0x2f63d2], ['Rosa', 0xe05c9d], ['Verde', 0x35a05f], ['Vermelho', 0xc22a22],
];
export const DYED = 11; // daqui em diante é tinta

export const EYE_COLORS = [
  ['Castanho-escuro', 0x3a2214], ['Castanho', 0x5c3a1f], ['Mel', 0x8a5a26], ['Âmbar', 0xa9782f],
  ['Verde', 0x5d7f45], ['Azul', 0x4a7da8], ['Cinza', 0x74848c], ['Preto', 0x1d1310],
];

export const BOOT_MODELS = ['Clássica', 'Rajada', 'Lâmina', 'Meia', 'Onda', 'Pontilhada'];
// [cabedal, destaque]
export const BOOT_COLORS = [
  ['Preta e branca', 0x15171c, 0xf2f2f2], ['Branca e azul', 0xf4f4f6, 0x2050d0], ['Vermelha', 0xe8452c, 0x1a1a1a],
  ['Azul e amarela', 0x1d2fb8, 0xf2c230], ['Verde', 0x22b36b, 0x0f1a14], ['Amarela', 0xf5d215, 0x161616],
  ['Preta e rosa', 0x15151a, 0xe84a8c], ['Laranja', 0xff7a1a, 0x141414], ['Branca e vermelha', 0xeef0f2, 0xe23a3a],
  ['Roxa', 0x6a3fc8, 0x3ae0d0], ['Preta e verde', 0x0d0f12, 0x47e04a], ['Azul-clara', 0x2bb4e8, 0xffffff],
];

// ---------- estilos ----------
// Pesos do sorteio por textura natural do cabelo: [liso, ondulado, crespo].
export const HAIR_STYLES = [
  ['careca', 'Careca', [3, 3, 7]],
  ['raspado', 'Raspado', [5, 5, 9]],
  ['militar', 'Militar', [6, 4, 5]],
  ['degrade', 'Degradê', [4, 5, 12]],
  ['nevou', 'Nevou', [1, 1, 3]],
  ['social', 'Social', [9, 6, 0]],
  ['risca', 'Risca de lado', [6, 4, 0]],
  ['disfarce', 'Risco na lateral', [2, 2, 6]],
  ['curto', 'Curto bagunçado', [9, 8, 0]],
  ['topete', 'Topete', [7, 6, 0]],
  ['franja', 'Franja curta', [6, 5, 0]],
  ['moicano', 'Moicano', [2, 3, 2]],
  ['entradas', 'Entradas', [3, 3, 0]],
  ['calvo', 'Coroa', [1, 1, 1]],
  ['medio', 'Médio jogado', [4, 5, 0]],
  ['comprido', 'Comprido', [2, 3, 0]],
  ['coque', 'Coque', [2, 4, 1]],
  ['rabo', 'Rabo de cavalo', [2, 2, 1]],
  ['faixa', 'Comprido para trás', [2, 3, 0]],
  ['cacheado', 'Cacheado curto', [0, 8, 5]],
  ['cachos', 'Cachos cheios', [0, 5, 4]],
  ['crespo', 'Crespo curto', [0, 1, 12]],
  ['black', 'Black power', [0, 0, 6]],
  ['quadrado', 'Black quadrado', [0, 0, 4]],
  ['nago', 'Tranças nagô', [0, 0, 6]],
  ['box', 'Tranças soltas', [0, 0, 3]],
  ['twist', 'Twists', [0, 0, 6]],
  ['dreads', 'Dreads', [0, 0, 5]],
  ['dreads_presos', 'Dreads presos', [0, 0, 3]],
];

export const BEARD_STYLES = [
  ['nada', 'Sem barba', 34], ['por_fazer', 'Por fazer', 22], ['curta', 'Barba curta', 12], ['cheia', 'Barba cheia', 7],
  ['longa', 'Barba longa', 2], ['desenhada', 'Barba desenhada', 6], ['cavanhaque', 'Cavanhaque', 5], ['circulo', 'Cavanhaque fechado', 5],
  ['bigode', 'Bigode', 2], ['bigodinho', 'Bigodinho', 5], ['ancora', 'Âncora', 1], ['costeleta', 'Costeletas', 1],
];

export const BROW_STYLES = [
  ['natural', 'Natural', 10], ['reta', 'Reta', 6], ['arqueada', 'Arqueada', 5], ['cheia', 'Cheia', 5],
  ['caida', 'Caída', 2], ['falha', 'Com falha', 1], ['junta', 'Quase junta', 1],
];

// Formato-base da cabeça; os controles de `face` mexem por cima dele.
export const MOLDS = ['Oval', 'Quadrado', 'Redondo', 'Longo', 'Triangular', 'Anguloso', 'Largo', 'Delicado'];

// Controles do rosto: 0 a 1, 0,5 = médio. [campo, rótulo, ponta 0, ponta 1]
export const FACE_SLIDERS = [
  ['jaw', 'Mandíbula', 'Estreita', 'Larga'], ['cheek', 'Maçã do rosto', 'Suave', 'Marcada'], ['chin', 'Queixo', 'Curto', 'Projetado'],
  ['brow', 'Arcada', 'Suave', 'Marcada'], ['noseW', 'Largura do nariz', 'Fino', 'Largo'], ['noseL', 'Comprimento do nariz', 'Curto', 'Longo'],
  ['mouthW', 'Largura da boca', 'Pequena', 'Grande'], ['lips', 'Lábios', 'Finos', 'Cheios'], ['eyeS', 'Tamanho dos olhos', 'Pequenos', 'Grandes'],
  ['eyeGap', 'Distância dos olhos', 'Próximos', 'Afastados'], ['eyeTilt', 'Inclinação dos olhos', 'Caídos', 'Puxados'], ['ears', 'Orelhas', 'Pequenas', 'De abano'],
];

const KIT_COLORS = [['nao', 'Não'], ['branca', 'Branca'], ['preta', 'Preta'], ['time', 'Cor do time']];

// ---------- sorteio ----------
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const weighted = (r, list, w) => {
  let tot = 0; for (const x of list) tot += w(x);
  let k = r() * tot; for (const x of list) if ((k -= w(x)) < 0) return x[0];
  return list[list.length - 1][0];
};
const round = (v) => Math.round(Math.min(1, Math.max(0, v)) * 100) / 100;

// A mesma semente dá sempre a mesma pessoa. opt.age (anos, opcional) põe fios
// brancos e rareia o cabelo de quem é mais velho (técnicos).
export function lookFromSeed(seed, opt = {}) {
  seed = seed >>> 0;
  const r = rng(seed), age = opt.age ?? 25;
  const skin = Math.floor(r() * SKINS.length);
  // Textura do fio: crespo é mais comum nos tons escuros, liso nos claros, com mistura no meio.
  const dark = skin / (SKINS.length - 1), t = r();
  const pCrespo = Math.min(0.95, Math.max(0.03, (dark - 0.3) * 1.7)), pLiso = Math.max(0.02, 0.6 - dark * 0.75);
  const tex = t < pCrespo ? 2 : t > 1 - pLiso * (1 - pCrespo) ? 0 : 1;
  let style = weighted(r, HAIR_STYLES, (x) => x[2][tex]);
  let color = tex === 2 || skin >= 7 ? (r() < 0.8 ? 0 : 1) : Math.floor(Math.pow(r(), skin <= 2 ? 1 : 1.7) * (skin <= 2 ? 8 : 5));
  if (r() < 0.05 && age < 34) color = DYED + Math.floor(r() * 2); // descoloriu
  let beard = weighted(r, BEARD_STYLES, (x) => (x[0] === 'nada' && age > 30 ? x[2] * 0.6 : x[2]));
  let beardColor = color >= DYED ? (skin >= 5 ? 0 : 1) : color;
  const grey = r(), bald = r();
  if (age > 42 && grey < (age - 38) / 26) { color = age > 58 && grey < 0.3 ? 10 : 9; beardColor = color; }
  if (age > 45 && bald < 0.4) style = bald < 0.15 ? 'calvo' : bald < 0.28 ? 'entradas' : 'careca';
  // Medidas do rosto: perto do médio na maioria, com uma ou duas bem marcadas.
  const bell = () => (r() + r() + r()) / 3;
  const face = { mold: Math.floor(r() * MOLDS.length) };
  for (const [k] of FACE_SLIDERS) face[k] = round(0.5 + (bell() - 0.5) * 1.5 + (k === 'noseW' || k === 'lips' ? (tex - 0.8) * 0.13 : 0));
  const eyes = skin >= 6 ? (r() < 0.7 ? 0 : r() < 0.6 ? 7 : 1)
    : weighted(r, [[0, 5], [1, 5], [2, 2], [3, 1], [4, skin < 4 ? 2 : 0.4], [5, skin < 4 ? 2 : 0.1], [6, skin < 4 ? 1 : 0.1]], (x) => x[1]);
  const extra = (p) => (r() < p ? ['branca', 'preta', 'time'][Math.floor(r() * 3)] : 'nao');
  return {
    seed, skin, face, eyes,
    hair: { style, color },
    brows: { style: weighted(r, BROW_STYLES, (x) => x[2]), w: round(0.3 + bell() * 0.5) },
    beard: { style: beard, color: beardColor },
    body: { build: round(0.5 + (bell() - 0.5) * 1.3) },
    boots: { model: Math.floor(r() * BOOT_MODELS.length), color: Math.floor(r() * BOOT_COLORS.length) },
    extras: {
      sleeves: r() < 0.12 ? 'longa' : 'curta', socks: r() < 0.1 ? 'baixa' : 'alta',
      band: extra(0.03), wrist: extra(0.14), tape: r() < 0.12 ? 'pulso' : r() < 0.06 ? 'dedos' : 'nao', gloves: 'nao',
    },
    outfit: 'uniforme',
  };
}

export const randomLook = () => lookFromSeed((globalThis.Math.random() * 0xffffffff) >>> 0); // (o Math deste arquivo não sorteia, de propósito)

// Preenche o que falta num look (todo campo é opcional) com o que sai da semente.
export function completeLook(look, seed = 1) {
  const L = look || {}, base = lookFromSeed(L.seed ?? seed);
  const out = { ...base, ...L };
  for (const k of ['face', 'hair', 'brows', 'beard', 'body', 'boots', 'extras']) out[k] = { ...base[k], ...(L[k] || {}) };
  return out;
}

// Lê e escreve um campo pelo caminho das opções ('hair.style'). writeLook devolve
// um look novo (o antigo não muda), pronto para a vitrine comparar.
export const readLook = (look, path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), look);
export function writeLook(look, path, value) {
  const [a, b] = path.split('.');
  return b ? { ...look, [a]: { ...(look[a] || {}), [b]: value } } : { ...look, [a]: value };
}

// ---------- rostos prontos ----------
const P = (id, label, seed, skin, mold, f, eyes, hair, brows, beard, build, boots, extras = {}) => {
  const face = { mold };
  FACE_SLIDERS.forEach(([k], i) => { face[k] = f[i]; });
  return {
    id, label,
    look: {
      seed, skin, face, eyes, hair: { style: hair[0], color: hair[1] }, brows: { style: brows[0], w: brows[1] },
      beard: { style: beard[0], color: beard[1] }, body: { build }, boots: { model: boots[0], color: boots[1] },
      extras: { sleeves: 'curta', socks: 'alta', band: 'nao', wrist: 'nao', tape: 'nao', gloves: 'nao', ...extras }, outfit: 'uniforme',
    },
  };
};
// f na ordem de FACE_SLIDERS: jaw cheek chin brow | noseW noseL mouthW lips | eyeS eyeGap eyeTilt ears
export const PRESETS = [
  P('degrade', 'Degradê e por fazer', 101, 6, 5, [0.6, 0.65, 0.55, 0.6, 0.5, 0.45, 0.5, 0.6, 0.55, 0.5, 0.6, 0.45], 0, ['degrade', 0], ['reta', 0.55], ['por_fazer', 0], 0.6, [1, 2]),
  P('topete', 'Topete castanho', 102, 2, 0, [0.5, 0.55, 0.5, 0.5, 0.35, 0.5, 0.5, 0.45, 0.6, 0.5, 0.5, 0.45], 4, ['topete', 2], ['natural', 0.5], ['por_fazer', 2], 0.5, [0, 1]),
  P('nago', 'Nagô e cavanhaque', 103, 9, 5, [0.55, 0.7, 0.5, 0.5, 0.6, 0.4, 0.6, 0.75, 0.6, 0.55, 0.6, 0.45], 0, ['nago', 0], ['arqueada', 0.5], ['circulo', 0], 0.65, [3, 10], { wrist: 'branca' }),
  P('cachos', 'Cachos', 104, 4, 2, [0.4, 0.5, 0.45, 0.4, 0.45, 0.4, 0.5, 0.6, 0.7, 0.5, 0.55, 0.5], 2, ['cachos', 1], ['natural', 0.55], ['nada', 1], 0.35, [4, 11]),
  P('black', 'Black power', 105, 8, 0, [0.5, 0.6, 0.5, 0.45, 0.6, 0.4, 0.55, 0.7, 0.65, 0.5, 0.55, 0.4], 0, ['black', 0], ['cheia', 0.5], ['bigodinho', 0], 0.5, [5, 5]),
  P('social', 'Social e barba', 106, 3, 1, [0.65, 0.5, 0.6, 0.6, 0.45, 0.55, 0.55, 0.45, 0.5, 0.5, 0.45, 0.5], 1, ['social', 1], ['cheia', 0.6], ['curta', 1], 0.7, [0, 0]),
  P('nevou', 'Nevou', 107, 7, 4, [0.45, 0.6, 0.45, 0.5, 0.5, 0.4, 0.5, 0.65, 0.6, 0.5, 0.65, 0.5], 0, ['nevou', 0], ['falha', 0.45], ['bigodinho', 0], 0.45, [1, 6], { tape: 'pulso' }),
  P('coque', 'Coque e barba cheia', 108, 1, 3, [0.55, 0.55, 0.55, 0.55, 0.4, 0.55, 0.5, 0.45, 0.5, 0.45, 0.45, 0.45], 5, ['coque', 5], ['natural', 0.55], ['cheia', 4], 0.6, [2, 8]),
  P('dreads', 'Dreads', 109, 10, 1, [0.55, 0.65, 0.5, 0.5, 0.65, 0.45, 0.6, 0.8, 0.55, 0.55, 0.55, 0.4], 7, ['dreads', 1], ['natural', 0.5], ['curta', 0], 0.75, [2, 7]),
  P('ruivo', 'Ruivo de franja', 110, 0, 7, [0.4, 0.45, 0.45, 0.35, 0.4, 0.45, 0.45, 0.45, 0.65, 0.5, 0.45, 0.6], 5, ['franja', 7], ['natural', 0.45], ['nada', 7], 0.3, [4, 3], { sleeves: 'longa' }),
  P('militar', 'Militar', 111, 5, 1, [0.75, 0.5, 0.65, 0.65, 0.5, 0.5, 0.55, 0.5, 0.45, 0.5, 0.45, 0.5], 1, ['militar', 0], ['reta', 0.6], ['desenhada', 0], 0.85, [0, 2]),
  P('cacheado', 'Cacheado descolorido', 112, 5, 4, [0.45, 0.6, 0.5, 0.45, 0.45, 0.45, 0.5, 0.55, 0.6, 0.5, 0.6, 0.45], 3, ['cacheado', 12], ['falha', 0.5], ['por_fazer', 1], 0.45, [3, 9]),
];

// ---------- opções da tela de criação ----------
// Na ordem da tela. type: 'choice' (values com rótulo), 'color' (values com cor
// para a amostra) ou 'slider' (min a max, com o nome das pontas em `ends`).
// view: vista da vitrine que mostra aquilo. section: a aba; group: a parte dela.
const choice = (list) => list.map((x, i) => (Array.isArray(x) ? { value: x[0], label: x[1] } : { value: i, label: x }));
const swatch = (list) => list.map(([label, color, accent], i) => ({ value: i, label, color, ...(accent === undefined ? {} : { accent }) }));
export const LOOK_SECTIONS = [['rosto', 'Rosto'], ['cabelo', 'Cabelo'], ['corpo', 'Corpo'], ['uniforme', 'Uniforme']].map(([id, label]) => ({ id, label }));
const FACE_GROUP = { noseW: 'Nariz', noseL: 'Nariz', mouthW: 'Boca', lips: 'Boca', eyeS: 'Olhos', eyeGap: 'Olhos', eyeTilt: 'Olhos' };
export const LOOK_OPTIONS = [
  { id: 'skin', section: 'rosto', group: 'Pele', label: 'Tom de pele', type: 'color', path: 'skin', view: 'rosto', values: SKINS.map((color, i) => ({ value: i, label: `Tom ${i + 1}`, color })) },
  { id: 'mold', section: 'rosto', group: 'Formato', label: 'Formato do rosto', type: 'choice', path: 'face.mold', view: 'rosto', values: choice(MOLDS) },
  { id: 'eyes', section: 'rosto', group: 'Olhos', label: 'Cor dos olhos', type: 'color', path: 'eyes', view: 'rosto', values: swatch(EYE_COLORS) },
  ...FACE_SLIDERS.map(([k, label, a, b]) => ({ id: k, section: 'rosto', group: FACE_GROUP[k] || 'Formato', label, type: 'slider', path: `face.${k}`, view: 'rosto', min: 0, max: 1, step: 0.05, ends: [a, b] })),
  { id: 'brows', section: 'rosto', group: 'Sobrancelha', label: 'Sobrancelha', type: 'choice', path: 'brows.style', view: 'rosto', values: choice(BROW_STYLES) },
  { id: 'browW', section: 'rosto', group: 'Sobrancelha', label: 'Grossura da sobrancelha', type: 'slider', path: 'brows.w', view: 'rosto', min: 0, max: 1, step: 0.05, ends: ['Fina', 'Grossa'] },
  { id: 'hair', section: 'cabelo', group: 'Corte', label: 'Cabelo', type: 'choice', path: 'hair.style', view: 'rosto', values: choice(HAIR_STYLES) },
  { id: 'hairColor', section: 'cabelo', group: 'Cor', label: 'Cor do cabelo', type: 'color', path: 'hair.color', view: 'rosto', values: swatch(HAIR_COLORS) },
  { id: 'beard', section: 'cabelo', group: 'Barba', label: 'Barba', type: 'choice', path: 'beard.style', view: 'rosto', values: choice(BEARD_STYLES) },
  { id: 'beardColor', section: 'cabelo', group: 'Barba', label: 'Cor da barba', type: 'color', path: 'beard.color', view: 'rosto', values: swatch(HAIR_COLORS) },
  { id: 'build', section: 'corpo', group: 'Porte', label: 'Porte físico', type: 'slider', path: 'body.build', view: 'corpo', min: 0, max: 1, step: 0.05, ends: ['Magro', 'Forte'] },
  { id: 'sleeves', section: 'uniforme', group: 'Mangas e meião', label: 'Mangas', type: 'choice', path: 'extras.sleeves', view: 'busto', values: choice([['curta', 'Curtas'], ['longa', 'Longas']]) },
  { id: 'socks', section: 'uniforme', group: 'Mangas e meião', label: 'Meião', type: 'choice', path: 'extras.socks', view: 'pes', values: choice([['alta', 'Alto'], ['baixa', 'Baixo']]) },
  { id: 'boots', section: 'uniforme', group: 'Chuteira', label: 'Chuteira', type: 'choice', path: 'boots.model', view: 'pes', values: choice(BOOT_MODELS) },
  { id: 'bootColor', section: 'uniforme', group: 'Chuteira', label: 'Cor da chuteira', type: 'color', path: 'boots.color', view: 'pes', values: swatch(BOOT_COLORS) },
  { id: 'band', section: 'uniforme', group: 'Acessórios', label: 'Faixa na cabeça', type: 'choice', path: 'extras.band', view: 'rosto', values: choice(KIT_COLORS) },
  { id: 'wrist', section: 'uniforme', group: 'Acessórios', label: 'Munhequeira', type: 'choice', path: 'extras.wrist', view: 'busto', values: choice(KIT_COLORS) },
  { id: 'tape', section: 'uniforme', group: 'Acessórios', label: 'Esparadrapo', type: 'choice', path: 'extras.tape', view: 'busto', values: choice([['nao', 'Não'], ['pulso', 'No pulso'], ['dedos', 'Nos dedos']]) },
  { id: 'gloves', section: 'uniforme', group: 'Acessórios', label: 'Luva de frio', type: 'choice', path: 'extras.gloves', view: 'busto', values: choice(KIT_COLORS) },
];

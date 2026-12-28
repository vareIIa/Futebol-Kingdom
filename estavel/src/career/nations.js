// Times que não são clubes: a seleção de Pindorama, as adversárias das três datas
// do ano, os dois times da peneira, os do bairro e o time B dos clubes.
import { BAIRRO_TEAMS } from '../data/bairro.js';
import { teamById } from '../data/teams.js';

const kit = (shirt, shorts, socks, gk, o) => ({ shirt, shorts, socks, gk, ...o });
const N = (id, name, short, art, level, formation, k, shape, icon) => ({
  id, name, short, art, level, formation, kit: { ...k, crest: { shape, icon } }, alt: null,
});

export const HOME_NATION = N('sel', 'Pindorama', 'PIN', 'o', 0, '4-3-3',
  kit(0xf6c71e, 0x0b6b57, 0xf6f4ea, 0x9a4fd8, { pattern: 'ombros', p2: 0x0b6b57, trim: 0x0b6b57, num: 0x0b6b57 }), 'redondo_faixa', 'sol');

export const RIVAL_NATIONS = [
  N('altip', 'Altiplano', 'ALT', 'o', 78, '4-4-2', kit(0xb23a2e, 0xefe6d2, 0xb23a2e, 0x57c7d8, { pattern: 'faixa', p2: 0xefe6d2, trim: 0xefe6d2 }), 'losango', 'montanha'),
  N('costad', 'Costa Dourada', 'COD', 'a', 80, '4-2-3-1', kit(0x123a6b, 0xe8b93a, 0x123a6b, 0xe85a4f, { pattern: 'mangas', p2: 0xe8b93a, trim: 0xe8b93a }), 'escudo', 'onda'),
  N('novalus', 'Nova Lusênia', 'NLU', 'a', 83, '4-3-3', kit(0x7a1230, 0x1d5a3c, 0x7a1230, 0xf0e24a, { pattern: 'liso', trim: 0xf0e6c8 }), 'escudo', 'estrela'),
  N('ilhasv', 'Ilhas do Vento', 'IDV', 'as', 72, '3-5-2', kit(0x2fc0c9, 0xffffff, 0x2fc0c9, 0xff7f3f, { pattern: 'aros', p2: 0xffffff, trim: 0x0f4d57, num: 0x0f4d57 }), 'circulo', 'coqueiro'),
  N('terraf', 'Terra Fria', 'TFR', 'a', 81, '4-4-2', kit(0xe6edf5, 0x274a7d, 0xe6edf5, 0x3bd17a, { pattern: 'faixa', p2: 0x274a7d, trim: 0x274a7d, num: 0x274a7d }), 'hexagono', 'floco'),
  N('savania', 'Savânia', 'SAV', 'a', 77, '4-3-3', kit(0x2f8f3e, 0xf2c11d, 0xc8321f, 0x8fd3ff, { pattern: 'ombros', p2: 0xf2c11d, trim: 0xf2c11d }), 'flamula', 'sol'),
  N('mediar', 'Mediária', 'MED', 'a', 84, '4-3-3', kit(0x2456c7, 0xffffff, 0x2456c7, 0xf3a712, { pattern: 'liso', trim: 0xffffff }), 'circulo', 'estrela'),
  N('oriente', 'Porto Oriente', 'POR', 'o', 75, '4-2-3-1', kit(0xe0332f, 0x1a1a22, 0xe0332f, 0xa8e05f, { pattern: 'metade', p2: 0xc42a27, trim: 0xf5f5f5 }), 'losango', 'canoa'),
];
// Os dois times da peneira: garotos do bairro contra os aspirantes do clube-sede.
export const TRYOUT_TEAMS = [
  N('coletes', 'Time dos Coletes', 'COL', 'o', 56, '4-4-2', kit(0xff8a1f, 0x20242b, 0xff8a1f, 0x36c5f0, { pattern: 'liso', trim: 0x20242b, num: 0x20242b }), 'circulo', 'estrela'),
  N('aspirantes', 'Aspirantes', 'ASP', 'os', 57, '4-3-3', kit(0xdfe5ec, 0x2b5fd9, 0xdfe5ec, 0xf0d43a, { pattern: 'liso', trim: 0x2b5fd9, num: 0x2b5fd9 }), 'escudo', 'estrela'),
];
export const NAT_TEAMS = Object.fromEntries([HOME_NATION, ...RIVAL_NATIONS, ...TRYOUT_TEAMS].map((n) => [n.id, n]));

// O time de baixo de um clube, que recebe quem o olheiro trouxe para o teste: base:mare.
const deBaixo = (id) => { const t = id.startsWith('base:') && teamById(id.slice(5)); return t ? { id, name: `${t.name} B`, short: t.short, art: t.art, level: 58, formation: t.formation, kit: t.alt || t.kit, alt: t.kit } : null; };
export const guestById = (id) => NAT_TEAMS[id] || BAIRRO_TEAMS[id] || deBaixo(String(id));

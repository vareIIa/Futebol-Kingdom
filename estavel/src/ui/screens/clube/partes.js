// O que se escolhe em cada aba do editor de clube, as cores, os nomes sorteados e o
// rascunho: o clube como está sendo montado, ainda sem mexer em nenhum clube do jogo.
//
// rascunho = { id (vaga na liga), de (o clube que se abriu para mudar, ou null), name, short, art, city, paisagem, founded, stadium, kit, alt, crest }
//   null em short e art: sai do nome · em city, paisagem, founded e stadium: é a casa do clube
//   que ele substitui · em alt: o jogo monta o segundo uniforme com as cores do primeiro
// crest.img é a chave da imagem em memória (data/crests.js); só ao salvar ela vira data URL.
import { TEAM_DB, colorDistance } from '../../../data/teams.js';
import { clubeOriginal, edicaoDe, problemaDe, reservas } from '../../../data/clubes.js';
import { CREST_ICONS, CREST_SHAPES, figuraURL, guardaFigura, kitColors, numberInk } from '../../../data/crests.js';

const parte = (id, label) => ({ id, label });
export const ABAS = [
  { id: 'nome', label: 'Nome', partes: [parte('nome', 'Nome')] },
  { id: 'camisa', label: 'Camisa', partes: [parte('desenho', 'Desenho'), parte('cores', 'Cores'), parte('segundo', 'Segundo uniforme')] },
  { id: 'escudo', label: 'Escudo', partes: [parte('montar', 'Montar aqui'), parte('imagem', 'Usar uma imagem')] },
  { id: 'lugar', label: 'Lugar', partes: [parte('casa', 'Cidade e estádio'), parte('vaga', 'Vaga na liga')] },
];

// ---------- cores ----------

export const CORES = [
  ['Branco', 0xf6f7fa], ['Creme', 0xefe6cf], ['Prata', 0xc3c9d2], ['Cinza', 0x7f8b99], ['Chumbo', 0x3a3f49], ['Preto', 0x16181d], ['Vermelho', 0xd8232f], ['Vinho', 0x84142f],
  ['Coral', 0xff6b4a], ['Laranja', 0xf57c14], ['Ouro', 0xd8a72b], ['Amarelo', 0xffd21f], ['Limão', 0xa6d92e], ['Verde', 0x1f9d4d], ['Verde-mata', 0x0b5a34], ['Menta', 0x5fe0ac],
  ['Turquesa', 0x17a3a5], ['Celeste', 0x7cc4f2], ['Azul', 0x1f5fe0], ['Marinho', 0x14245c], ['Roxo', 0x6a3fc8], ['Lilás', 0xb79df0], ['Rosa', 0xe0479a], ['Marrom', 0x6a3b1e],
].map(([label, value]) => ({ label, value, color: value }));
const cor = (nome) => CORES.find((c) => c.label === nome).value;

export const PECAS = [['shirt', 'Camisa'], ['p2', 'Segunda cor'], ['shorts', 'Calção'], ['socks', 'Meião'], ['trim', 'Acabamento'], ['num', 'Número'], ['gk', 'Goleiro']];
// A cor que se vê numa peça, também quando o clube não a escolheu (segunda cor, número).
export function corDaPeca(kit, peca) {
  if (peca === 'gk') return kit.gk;
  const C = kitColors(kit);
  return peca === 'num' ? numberInk(C, 'costas').fill : C[peca];
}

export const DESENHO = { liso: 'Lisa', listras: 'Listras', aros: 'Aros', faixa: 'Faixa', mangas: 'Mangas', ombros: 'Ombros', metade: 'Metade' };
export const FORMA = { escudo: 'Escudo', circulo: 'Círculo', losango: 'Losango', flamula: 'Flâmula', hexagono: 'Hexágono', redondo_faixa: 'Fita' };
export const SIMBOLO = {
  onda: 'Onda', raio: 'Raio', cacto: 'Cacto', farol: 'Farol', floco: 'Floco', picareta: 'Picareta', flor: 'Flor', sol: 'Sol', estrela: 'Estrela', coqueiro: 'Coqueiro', canoa: 'Canoa', trem: 'Trem',
  engrenagem: 'Engrenagem', cana: 'Cana', cafe: 'Café', boi: 'Boi', arara: 'Arara', montanha: 'Montanha', ponte: 'Ponte', lua: 'Lua', violao: 'Violão', peixe: 'Peixe', sino: 'Sino',
};
export const PAISAGEM = { mar: 'Praia', serra: 'Serra', sertao: 'Sertão', rio: 'Beira de rio', campo: 'Campo', minas: 'Morros e minas', cidade: 'Cidade grande' };

// O que vai atrapalhar em campo: { text, leve }, ou null. leve: o jogo resolve sozinho. A partida
// sempre acha um jeito de mostrar o número; o aviso é para ninguém se espantar com ele.
export function avisoDe(kit, outro, segundo) {
  const C = kitColors(kit), costas = numberInk(C, 'costas'), desenhada = !['liso', 'mangas'].includes(C.pattern);
  if (kit.num != null && !costas.wide && costas.fill !== kit.num) return { text: 'Essa cor de número some na camisa. Em campo ele sai em outra cor.' };
  if (outro && colorDistance(kit.shirt, outro.shirt) < 200) return { text: segundo ? 'Ela está parecida com a principal e não vai servir quando as camisas se confundirem.' : 'O segundo uniforme está parecido com este. Troque um dos dois.' };
  if (colorDistance(kit.gk, kit.shirt) < 130) return { text: 'O goleiro está quase da cor do time. Troque a camisa dele.' };
  if (desenhada && colorDistance(C.shirt, C.p2) < 60) return { text: 'O desenho quase não aparece: a camisa e a segunda cor são parecidas.' };
  if (costas.wide) return { leve: true, text: 'Nenhuma cor contrasta com as duas da camisa. O número sai com contorno grosso.' };
  return null;
}

// ---------- nome ----------

const MIUDAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'a', 'o', 'as', 'os']);
const seco = (s) => s.normalize('NFD').replace(/[^A-Za-z0-9 -]/g, '');
export const ART = {
  o: { o: 'o', do: 'do', pelo: 'pelo' }, a: { o: 'a', do: 'da', pelo: 'pela' }, os: { o: 'os', do: 'dos', pelo: 'pelos' }, as: { o: 'as', do: 'das', pelo: 'pelas' },
};
// "da Maré Alta", "pelos Carvoeiros".
export const com = (t, forma) => `${ART[t.art || 'o'][forma]} ${t.name}`;

// Artigo que combina com o nome: chute bom, e quem joga corrige.
export function artigoDe(nome) {
  const p = seco(nome).trim().split(/[ -]/)[0].toLowerCase();
  return /as$/.test(p) ? 'as' : /[oei]s$/.test(p) ? 'os' : /a$/.test(p) ? 'a' : 'o';
}
// Sigla de três letras que ninguém usa: começo do nome, iniciais, ou o que der.
export function siglaDe(nome, fora) {
  const todas = seco(nome).toUpperCase().split(/[ -]+/).filter(Boolean), fortes = todas.filter((p) => !MIUDAS.has(p.toLowerCase())), ps = fortes.length ? fortes : todas, [a = '', b = '', c = ''] = ps, junto = ps.join('');
  if (!junto) return '';
  const jeitos = [a.slice(0, 3), a[0] + (b[0] || '') + (c[0] || ''), a[0] + b.slice(0, 2), a.slice(0, 2) + (b[0] || ''), junto.slice(0, 3)];
  for (let i = 1; i < junto.length; i++) for (let j = i + 1; j < junto.length; j++) jeitos.push(junto[0] + junto[i] + junto[j]);
  return jeitos.find((s) => s.length === 3 && !problemaDe('short', s, fora)) || (junto + 'FUT').slice(0, 3);
}

// Nome, artigo, cidade, estádio e paisagem que combinam entre si.
const IDEIAS = [
  ['Pipa Avoada', 'a', 'Morro da Linha', 'Estádio da Rabiola', 'cidade'], ['Bonde da Ladeira', 'o', 'Ladeira Nova', 'Estádio do Fim da Linha', 'cidade'],
  ['Andorinhas do Cais', 'as', 'Cais Velho', 'Arena do Vento', 'mar'], ['Vagalumes da Serra', 'os', 'Serra Miúda', 'Estádio do Pisca-Pisca', 'serra'],
  ['Varanda Azul', 'a', 'Rede Armada', 'Estádio da Sombra', 'campo'], ['Domingo de Sol', 'o', 'Areal do Meio', 'Estádio do Guarda-Sol', 'mar'],
  ['Cata-Vento', 'o', 'Colina do Assobio', 'Estádio da Ventania', 'campo'], ['Girassóis do Alto', 'os', 'Alto da Janela', 'Estádio do Meio-Dia', 'campo'],
  ['Cigarras do Mormaço', 'as', 'Mormaço', 'Estádio da Sesta', 'sertao'], ['Jangada Nova', 'a', 'Enseada Funda', 'Arena da Vela', 'mar'],
  ['Capivaras do Lago', 'as', 'Lago Manso', 'Estádio da Margem', 'rio'], ['Tamanduás da Mata', 'os', 'Mata do Meio', 'Estádio do Cupinzeiro', 'rio'],
  ['Bicicleta Azul', 'a', 'Subida Grande', 'Estádio da Corrente', 'serra'], ['Rolimã da Baixada', 'o', 'Baixada do Meio', 'Estádio Freio de Chinelo', 'cidade'],
  ['Lamparina', 'a', 'Grota Clara', 'Estádio do Pavio', 'minas'], ['Fornada da Manhã', 'a', 'Pedra do Forno', 'Estádio do Fubá', 'minas'], ['Xaxado do Norte', 'o', 'Poeira Fina', 'Estádio do Arrasta-Pé', 'sertao'],
];
const pega = (l) => l[Math.floor(Math.random() * l.length)];
export function sorteiaNome(c) {
  const [name, art] = pega(IDEIAS.filter(([n]) => n !== c.name && !problemaDe('name', n, donos(c))));
  return { name, art, short: null };
}
export function sorteiaCasa(c) {
  // Nome sorteado puxa a cidade que nasceu com ele; na segunda vez, qualquer outra.
  const dele = IDEIAS.find((x) => x[0] === c.name && x[2] !== c.city), [, , city, stadium, paisagem] = dele || pega(IDEIAS.filter((x) => x[2] !== c.city));
  return { city, stadium, paisagem, founded: 1900 + Math.floor(Math.random() * 80) };
}

// ---------- sorteios ----------

const PARES = [['Turquesa', 'Vinho'], ['Coral', 'Marinho'], ['Roxo', 'Limão'], ['Menta', 'Marrom'], ['Creme', 'Verde-mata'], ['Celeste', 'Chumbo'], ['Ouro', 'Roxo'], ['Lilás', 'Marinho'], ['Limão', 'Chumbo'], ['Rosa', 'Marinho'], ['Vinho', 'Celeste'], ['Verde-mata', 'Coral'], ['Marrom', 'Menta'], ['Laranja', 'Marinho']];
// Goleiro bem longe da camisa do time.
const goleiroPara = (camisa) => ['Amarelo', 'Limão', 'Laranja', 'Celeste', 'Rosa'].map(cor).sort((a, b) => colorDistance(b, camisa) - colorDistance(a, camisa))[0];
export function sorteiaCamisa(antes = {}) {
  const [a, b] = pega(PARES.filter((p) => cor(p[0]) !== antes.shirt)).map(cor), claro = pega([cor('Branco'), cor('Creme')]);
  return { shirt: a, shorts: pega([b, b, a]), socks: pega([a, b]), gk: goleiroPara(a), pattern: pega(Object.keys(DESENHO).filter((d) => d !== antes.pattern)), p2: b, trim: colorDistance(a, claro) > 200 ? pega([claro, b]) : b };
}
export const sorteiaEscudo = (antes = {}) => ({ shape: pega(CREST_SHAPES.filter((s) => s !== antes.shape)), icon: pega(CREST_ICONS.filter((s) => s !== antes.icon)) });

// ---------- o rascunho ----------

const semEscudo = ({ crest, ...kit }) => kit;
// Clubes cujo nome e sigla ele pode repetir: o que sai e o que ele era.
export const donos = (c) => [c.id, c.de];
export function rascunhoNovo(id) {
  return { id, de: null, name: '', short: null, art: null, city: null, paisagem: null, founded: null, stadium: null, kit: sorteiaCamisa(), alt: null, crest: sorteiaEscudo() };
}
// O clube id como está agora (um dos nossos ou um já mudado).
export function rascunhoDe(id) {
  const t = TEAM_DB.find((x) => x.id === id), e = edicaoDe(id) || {}, crest = { ...t.kit.crest };
  if (e.crest && e.crest.img) crest.img = guardaFigura(e.crest.img);
  return {
    id, de: id, name: t.name, short: t.short, art: t.art, city: e.city || null, paisagem: e.paisagem || null, founded: e.founded || null, stadium: e.stadium ? e.stadium.name : null,
    kit: semEscudo(t.kit), alt: e.kit && !e.alt ? null : semEscudo(t.alt), crest,
  };
}
// O rascunho com tudo decidido, no formato de um time.
export function clubeDe(c) {
  const o = clubeOriginal(c.id), crest = c.crest;
  return {
    id: c.id, name: c.name, short: c.short || siglaDe(c.name, donos(c)), art: c.art || artigoDe(c.name), city: c.city || o.city, paisagem: c.paisagem || o.paisagem, founded: c.founded || o.founded,
    stadium: { ...o.stadium, ...(c.stadium ? { name: c.stadium } : {}) }, kit: { ...c.kit, crest }, alt: { ...(c.alt || reservas(c.kit)[0]), crest },
  };
}
// O que editaClube recebe.
export function dadosDe(c) {
  const t = clubeDe(c), { img, ...crest } = c.crest, d = { name: t.name, short: t.short, art: t.art, kit: c.kit, crest: img ? { ...crest, img: figuraURL(img) } : crest };
  for (const k of ['city', 'paisagem', 'founded', 'alt']) if (c[k]) d[k] = c[k];
  if (c.stadium) d.stadium = { name: c.stadium };
  return d;
}

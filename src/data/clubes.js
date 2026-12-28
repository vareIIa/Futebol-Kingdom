// O time do coração e os clubes que quem joga criou no lugar dos nossos (docs/clube.md).
//
// Um clube criado muda nome, cores, escudo e casa dentro do próprio objeto de TEAM_DB:
// quem já guardou a referência vê o clube novo sem saber de nada. Elenco, notas, caixa,
// técnico, rival e id são sempre os do clube que saiu. O original fica guardado aqui.
//
// teams.js entrega a lista a ligaClubes() assim que a monta: este módulo não importa
// aquele, e nenhum outro consegue ver um clube antes de a mudança valer.
import { store } from '../core/store.js';
import { CREST_ICONS, CREST_SHAPES, colorDistance, figurasProntas, guardaFigura, kitColors, lum } from './crests.js';

const KEY = 'futebol.clubes.v1'; // { coracao: id | null, edicoes: { [id]: dados } }
export const PAISAGENS = ['mar', 'serra', 'sertao', 'rio', 'campo', 'minas', 'cidade'];
export const DESENHOS = ['liso', 'listras', 'aros', 'faixa', 'mangas', 'ombros', 'metade'];
export const ARTIGOS = ['o', 'a', 'os', 'as'];
// Tamanho máximo de cada texto: é o que cabe no placar, na tabela e no cartaz.
export const LIMITES = { name: 22, short: 3, city: 24, stadium: 28, letras: 3 };
export const ANOS = [1880, 2026];
const PECAS = ['shirt', 'shorts', 'socks', 'gk', 'p2', 'trim', 'num'];
const IMAGEM = /^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/=]+$/, PESO = 1.5e6;

// O clube criado não carrega a história do antigo.
const INTRO = 'Clube de caderno de escola: escudo feito à caneta, camisa escolhida a dedo e torcida desde o primeiro jogo.';
const DERBY = 'Clássico dos Vizinhos';

const eObjeto = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const objeto = (v) => (eObjeto(v) ? v : {});
const lido = objeto(store.get(KEY, null));
const estado = { coracao: typeof lido.coracao === 'string' ? lido.coracao : null, edicoes: objeto(lido.edicoes) };
const originais = new Map();
let lista = [];

// As imagens abrem antes de o jogo montar: a primeira camisa pintada já sai com o escudo certo.
for (const e of Object.values(estado.edicoes)) { const img = objeto(objeto(e).crest).img; if (imagemBoa(img)) guardaFigura(img); }
await figurasProntas();

// ---------- conferir ----------

function imagemBoa(v) { return typeof v === 'string' && v.length < PESO && IMAGEM.test(v); }
const corBoa = (v) => Number.isInteger(v) && v >= 0 && v <= 0xffffff;
const simples = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// O que há de errado num texto do clube, em uma frase; '' se está bom. fora: ids que não contam
// como repetidos (o clube que ele ocupa).
export function problemaDe(campo, valor, fora = []) {
  const v = typeof valor === 'string' ? valor : '', outros = lista.filter((t) => !fora.includes(t.id));
  if (campo === 'short' || campo === 'letras') {
    if (campo === 'short' ? !/^[\p{L}\p{N}]{3}$/u.test(v) : !/^[\p{L}\p{N}]{1,3}$/u.test(v)) return campo === 'short' ? 'A sigla tem três letras.' : 'Use de uma a três letras.';
    const dono = campo === 'short' && outros.find((t) => simples(t.short) === simples(v));
    return dono ? `Essa sigla já é de ${dono.name}.` : '';
  }
  if (!v.trim()) return 'Escreva ao menos uma letra.';
  if (!/^[\p{L}\p{N}][\p{L}\p{N} .'-]*$/u.test(v)) return 'Use só letras, números, espaço, ponto, hífen e apóstrofo.';
  if ([...v].length > LIMITES[campo]) return `Use até ${LIMITES[campo]} letras.`;
  return campo === 'name' && outros.some((t) => simples(t.name) === simples(v)) ? 'Já existe um clube com esse nome.' : '';
}

function uniforme(k, base) {
  const out = { shirt: base.shirt, shorts: base.shorts, socks: base.socks, gk: base.gk, pattern: DESENHOS.includes(k.pattern) ? k.pattern : 'liso' };
  for (const p of PECAS) if (corBoa(k[p])) out[p] = k[p];
  return out;
}

// Fica com o que presta em cada campo e diz o que não prestou.
function confere(d, t) {
  const out = {}, erros = [];
  const texto = (campo, v, por) => { if (v === undefined) return; const s = typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '', e = problemaDe(campo, s, [t.id]); if (e) erros.push(e); else por(s); };
  const valor = (campo, vale) => { if (d[campo] === undefined) return; if (vale(d[campo])) out[campo] = d[campo]; else erros.push('Um dos dados do clube está errado. Confira e salve de novo.'); };
  texto('name', d.name, (s) => { out.name = s; });
  texto('short', d.short, (s) => { out.short = s.toLocaleUpperCase('pt-BR'); });
  texto('city', d.city, (s) => { out.city = s; });
  texto('stadium', objeto(d.stadium).name, (s) => { out.stadium = { name: s }; });
  valor('art', (v) => ARTIGOS.includes(v));
  valor('paisagem', (v) => PAISAGENS.includes(v));
  valor('founded', (v) => Number.isInteger(v) && v >= ANOS[0] && v <= ANOS[1]);
  const o = originais.get(t.id);
  if (eObjeto(d.kit)) out.kit = uniforme(d.kit, o.kit);
  if (eObjeto(d.alt)) out.alt = uniforme(d.alt, o.alt);
  if (eObjeto(d.crest)) {
    const c = d.crest, e = { shape: CREST_SHAPES.includes(c.shape) ? c.shape : o.kit.crest.shape, icon: CREST_ICONS.includes(c.icon) ? c.icon : o.kit.crest.icon };
    if (c.img !== undefined) { if (imagemBoa(c.img)) e.img = c.img; else erros.push('Essa imagem não serve de escudo. Escolha outra.'); }
    else if (c.letras !== undefined) texto('letras', c.letras, (s) => { e.letras = s.toLocaleUpperCase('pt-BR'); });
    out.crest = e;
  }
  return { out, erros };
}

// ---------- o segundo uniforme ----------

const CLARO = 0xf6f7fa, ESCURO = 0x1b1f2a, LONGE = 230; // LONGE: com folga sobre o que matchKits chama de parecido
const CORTES = [['liso', 0], ['faixa', 0], ['mangas', 1], ['ombros', 0], ['aros', 1], ['liso', 1]];

// Camisas reservas montadas com as cores da principal, todas bem longe dela. A primeira é a
// que o jogo usa sozinho.
export function reservas(kit) {
  const C = kitColors(kit), neutras = lum(kit.shirt) > 0.5 ? [ESCURO, CLARO] : [CLARO, ESCURO];
  const bases = [C.p2, C.trim, C.shorts, ...neutras].filter((c) => colorDistance(c, kit.shirt) >= LONGE).filter((c, i, l) => l.findIndex((x) => colorDistance(x, c) < 90) === i).slice(0, 2);
  return CORTES.filter(([, i]) => i < bases.length).map(([pattern, i]) => {
    const shirt = bases[i], gk = colorDistance(kit.gk, shirt) >= 150 ? kit.gk : [0xf2c230, 0x2fb4e8, 0xff7a1a].sort((a, b) => colorDistance(b, shirt) - colorDistance(a, shirt))[0];
    return { shirt, shorts: kit.shirt, socks: shirt, gk, pattern, p2: kit.shirt, trim: kit.shirt };
  });
}

// ---------- aplicar ----------

const eCriado = (id) => { const e = estado.edicoes[id], o = originais.get(id); return !!(e && e.name && e.name !== o.name); };

function aplica(t) {
  const o = originais.get(t.id), e = estado.edicoes[t.id];
  Object.assign(t, o);
  if (e) {
    const { stadium, crest, kit, alt, ...resto } = e, c = crest ? { ...crest, ...(crest.img ? { img: guardaFigura(crest.img) } : {}) } : o.kit.crest;
    Object.assign(t, resto);
    if (stadium) t.stadium = { ...o.stadium, ...stadium };
    if (kit || crest) t.kit = { ...(kit || o.kit), crest: c };
    if (alt || kit || crest) t.alt = { ...(alt || (kit ? reservas(kit)[0] : o.alt)), crest: c };
    if (eCriado(t.id)) t.intro = INTRO;
  }
  // O clássico é dos dois: sem o clube antigo, o nome dele não faz sentido em nenhum.
  const r = lista.find((x) => x.id === o.rival), nome = eCriado(t.id) || eCriado(o.rival) ? DERBY : o.derby;
  t.derby = nome; if (r) r.derby = nome;
}

// Chamada uma vez, por teams.js.
export function ligaClubes(db) {
  lista = db;
  for (const t of db) originais.set(t.id, { ...t });
  const guardadas = estado.edicoes;
  estado.edicoes = {};
  for (const t of db) {
    if (t.division !== 1 || !Object.hasOwn(guardadas, t.id)) continue;
    const { out } = confere(objeto(guardadas[t.id]), t);
    if (Object.keys(out).length) { estado.edicoes[t.id] = out; aplica(t); }
  }
}

// ---------- usar ----------

const salva = () => store.set(KEY, estado);
const nao = (message) => ({ ok: false, message });
const SEM_ESPACO = 'Não deu para salvar: o navegador está sem espaço. Apague uma carreira antiga e tente de novo.';

// Id do clube do coração, ou null se ninguém escolheu.
export const coracao = () => (originais.has(estado.coracao) ? estado.coracao : null);
export function escolheCoracao(id) {
  if (id !== null && !originais.has(id)) return false;
  estado.coracao = id;
  return salva();
}

// O que foi mudado num clube, no formato que editaClube recebe, ou null.
export const edicaoDe = (id) => (Object.hasOwn(estado.edicoes, id) ? structuredClone(estado.edicoes[id]) : null);
// O clube como o jogo o fez, mesmo que esteja mudado.
export const clubeOriginal = (id) => (originais.has(id) ? { ...originais.get(id) } : null);

// Põe um clube criado no lugar do clube id. dados: os campos de TEAM_DB que mudam (name, short,
// art, city, paisagem, founded, stadium: { name }, kit, alt) e crest, um escudo só para os dois
// uniformes, com img em data URL. O que faltar fica como no original; sem alt, ele sai das cores.
export function editaClube(id, dados) {
  const t = lista.find((x) => x.id === id);
  if (!t) return nao('Esse clube não existe.');
  if (t.division !== 1) return nao('Só dá para mudar clubes da primeira divisão.');
  const { out, erros } = confere(objeto(dados), t), antes = estado.edicoes[id];
  if (erros.length) return nao(erros[0]);
  estado.edicoes[id] = out;
  if (!salva()) { if (antes) estado.edicoes[id] = antes; else delete estado.edicoes[id]; return nao(SEM_ESPACO); }
  aplica(t);
  return { ok: true, message: 'Clube salvo.' };
}

// Devolve o clube que estava ali, como era.
export function restauraClube(id) {
  const t = lista.find((x) => x.id === id);
  if (!t || !estado.edicoes[id]) return false;
  delete estado.edicoes[id];
  salva(); aplica(t);
  return true;
}

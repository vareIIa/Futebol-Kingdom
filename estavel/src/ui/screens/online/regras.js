// O que pode e o que não pode entrar no estado da sala (S, docs/multiplayer.md, seção 5).
// A rede já tira marcação e número infinito; aqui se confere o sentido: o clube existe, o rosto
// tem valores que o boneco sabe desenhar, a regra é uma das que a tela oferece. Vale para os
// dois lados: nem o dono confia no que chega, nem quem entrou.
import { MODOS, FINS, modoDe, lugarDe, cabe, regraDe } from '../../../data/campos.js';
import { TEAM_DB, teamById } from '../../../data/teams.js';
import { CREST_SHAPES, CREST_ICONS } from '../../../data/crests.js';
import { DESENHOS } from '../../../data/clubes.js';
import { LOOK_OPTIONS, completeLook, readLook, writeLook } from '../../../data/looks.js';
import { POSITIONS, NUMBERS, shirtName } from '../../../data/craques.js';
import { CELEBRATIONS } from '../../../sim/celebration.js';
import { optionOf } from '../../setup.js';

export const JOGOS = MODOS.filter((m) => m.lados < 11).map((m) => m.id); // o que se vota na sala
export const TANTO = 'tanto';          // o voto de quem deixa para o outro
export const FASES = ['jogo', 'quadra', 'times', 'pronto', 'partida', 'placar', 'carreira', 'mundo'];
export const EM_JOGO = ['partida', 'mundo']; // a sala espera quem está jogando
export const FALA = 60, NOME = 16;     // letras numa frase e num nome
export const GOLS = [0, ...FINS.find((f) => f.id === 'gols').valores];
export const TEMPOS = [0, ...FINS.find((f) => f.id === 'tempo').valores.map((m) => m * 60)];

// Gestos do boneco (poses de showcase.js), na ordem do quadro de conversa. A sala mostra os dois
// da cintura para cima: só entram os que se leem nos braços.
export const GESTOS = [
  ['comemora', 'Comemorar'], ['apresenta', 'Chamar o jogo'], ['bracos_cruzados', 'Cruzar os braços'], ['maos_cintura', 'Mãos na cintura'], ['bola_no_braco', 'Pegar a bola'], ['conversa', 'Explicar a jogada'],
];
export const FRASES = ['Bora!', 'Escolhe você', 'Essa não, vai', 'Hoje eu ganho', 'Só mais uma', 'Foi sorte', 'Já volto', 'Boa!'];

const texto = (v, n) => (typeof v === 'string' ? [...v.replace(/\s+/g, ' ').trim()].slice(0, n).join('') : '');
const um = (v, lista, senao) => (lista.includes(v) ? v : senao);
const num = (v, a, b, senao) => (Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : senao);
const inteiro = (v, a, b, senao) => Math.round(num(v, a, b, senao));
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const par = (v, f) => [0, 1].map((i) => f((Array.isArray(v) ? v : [])[i], i));

export function regraBoa(r, modo) {
  const p = modo ? regraDe(modo) : { gols: 5, tempo: 0, moral: true }, o = obj(r), gols = um(o.gols, GOLS, p.gols), tempo = um(o.tempo, TEMPOS, p.tempo);
  return gols || tempo ? { gols, tempo, moral: o.moral !== false } : { ...p, moral: o.moral !== false };
}

// O rosto passa opção por opção: um valor que a tela de criação não oferece vira o de fábrica.
function rostoBom(v) {
  const semente = num(obj(v).seed, 0, 0xffffffff, 1) >>> 0, vem = obj(v);
  let L = completeLook(null, semente);
  for (const o of LOOK_OPTIONS) {
    const x = readLook(vem, o.path);
    if (o.type === 'slider' ? Number.isFinite(x) : o.values.some((q) => q.value === x)) L = writeLook(L, o.path, o.type === 'slider' ? num(x, o.min, o.max) : x);
  }
  return L;
}
export function craqueBom(c) {
  if (!c || typeof c !== 'object' || !c.look) return null;
  const P = POSITIONS.find((p) => p.id === c.pos) || POSITIONS[POSITIONS.length - 1], n = Math.round(num(c.number, 1, 99, 10));
  const out = {
    id: `craque-${texto(c.id, 40).replace(/[^\w-]/g, '')}`.replace(/^(craque-)+/, 'craque-'), kind: 'jogador', first: texto(c.first, 24), last: texto(c.last, 24), nick: texto(c.nick, 24),
    number: Math.min(NUMBERS[1], Math.max(NUMBERS[0], n)), pos: P.id, style: P.styles.some((s) => s.id === c.style) ? c.style : P.styles[0].id, foot: um(c.foot, ['R', 'L'], 'R'),
    height: num(c.height, P.height[0], P.height[1], 1.78), celebration: CELEBRATIONS.some((x) => x.id === c.celebration) ? c.celebration : CELEBRATIONS[0].id,
    club: teamById(c.club) ? c.club : TEAM_DB[0].id, look: rostoBom(c.look), createdAt: num(c.createdAt, 0, 1e14, 0),
  };
  return shirtName(out) ? out : null;
}

// ---------- o clube de cada máquina ----------

const PECAS = ['shirt', 'shorts', 'socks', 'gk', 'p2', 'trim', 'num'];
const camisaBoa = (k, base) => {
  const o = obj(k), out = { ...base, pattern: um(o.pattern, DESENHOS, base.pattern) }, c = obj(o.crest);
  for (const p of PECAS) if (Number.isInteger(o[p]) && o[p] >= 0 && o[p] <= 0xffffff) out[p] = o[p];
  out.crest = { shape: um(c.shape, CREST_SHAPES, base.crest.shape), icon: um(c.icon, CREST_ICONS, base.crest.icon), ...(texto(c.letras, 3) ? { letras: texto(c.letras, 3) } : {}) };
  return out;
};
// O que viaja: cada um pode ter mudado o próprio clube (data/clubes.js). A imagem do escudo fica.
export function clubeParaMandar(id) {
  const t = teamById(id), semImagem = (k) => { if (!k) return k; const { img, ...crest } = k.crest; return { ...k, crest }; };
  return { name: t.name, short: t.short, art: t.art, city: t.city, kit: semImagem(t.kit), alt: semImagem(t.alt) };
}
// Notas, elenco e id são sempre os daqui; do outro vêm só o nome e as cores.
export function clubeBom(id, d) {
  const t = teamById(id), o = obj(d);
  if (!d) return null;
  return { ...t, name: texto(o.name, 22) || t.name, short: texto(o.short, 3) || t.short, art: um(o.art, ['o', 'a', 'os', 'as'], t.art), city: texto(o.city, 24) || t.city, kit: camisaBoa(o.kit, t.kit), ...(t.alt ? { alt: camisaBoa(o.alt, t.alt) } : {}) };
}

// O time da máquina, com o nome e as cores que o dono da sala vê (nas outras telas, os daqui).
export const rivalDe = (S) => S.rivalClube || teamById(S.rival);

// ---------- gente e sala ----------

export const UNIFORMES = ['auto', 'kit', 'alt'];
export const LONGE = ['personagem', 'coracao', 'carreira']; // o que tira alguém da mesa: criar o personagem, escolher o time do coração, ainda não ter saído da carreira
export const coracaoBom = (id) => (typeof id === 'string' && teamById(id) ? id : null);
export function pessoaBoa(g) {
  const o = obj(g), time = teamById(o.time) ? o.time : TEAM_DB[0].id;
  return { nome: texto(o.nome, NOME) || 'Visitante', craque: craqueBom(o.craque), time, uniforme: um(o.uniforme, UNIFORMES, 'auto'), clube: clubeBom(time, o.clube), coracao: coracaoBom(o.coracao), voto: null, pronto: false, longe: null, gesto: null };
}

// ---------- a mesa da carreira (seção 8) ----------

export const COMECOS = ['rua', 'peneira'];
const valores = (k) => optionOf(k).values.map(([v]) => v), NIVEL = valores('difficulty'), DURACAO = valores('duration');
const idBom = (v) => (Number.isInteger(v) && v >= 0 && v <= 0xffffffff ? v : null); // M.duo.id

// O resumo de uma carreira em dupla. Os pares vão por pessoa da carreira, não por lugar da sala.
function resumoBom(v) {
  const o = obj(v), id = idBom(o.id), clube = teamById(o.clubId);
  if (id === null) return null;
  return {
    id, n: inteiro(o.n, 0, 1e9, 0), nomes: par(o.nomes, (x) => texto(x, 24) || 'Sem nome'), looks: par(o.looks, rostoBom), pos: par(o.pos, (x) => (POSITIONS.some((p) => p.id === x) ? x : null)),
    numeros: par(o.numeros, (x) => inteiro(x, 1, 99, 10)), pes: par(o.pes, (x) => um(x, ['R', 'L'], 'R')), alturas: par(o.alturas, (x) => num(x, 1.5, 2.2, 1.78)),
    clubId: clube ? clube.id : null, clubName: clube ? texto(o.clubName, 24) || clube.name : null, ano: inteiro(o.ano, 0, 9999, 0), semana: inteiro(o.semana, 0, 99, 0), onde: texto(o.onde, 40), parou: o.parou === true,
    chama: o.chama === true, // a carreira de um que a pessoa 0 abre para quem entrar
  };
}
// O que cada máquina conta: as suas carreiras, com `eu` dizendo qual das duas pessoas é a dela.
export const guardadasBoas = (v) => (Array.isArray(v) ? v : []).slice(0, 6).map((g) => { const r = resumoBom(g); return r && { ...r, eu: obj(g).eu === 1 ? 1 : 0 }; }).filter((g, i, L) => g && L.findIndex((x) => x && x.id === g.id) === i);

// As duas listas viram uma. Vale o que conta quem está mais adiantado (empate: o dono da sala), e
// se os dois se dizem a mesma pessoa, é ele quem fica com ela.
export function juntaGuardadas([a, b]) {
  const A = a || [], B = b || [];
  return [...A, ...B.filter((g) => !A.some((x) => x.id === g.id))].map(({ id }) => {
    const x = A.find((g) => g.id === id), y = B.find((g) => g.id === id), dono = !y || (x && x.n >= y.n), { eu, ...resumo } = dono ? x : y;
    return { ...resumo, tem: [!!x, !!y], pessoa: x && y && x.eu !== y.eu ? [x.eu, y.eu] : dono ? [eu, 1 - eu] : [1 - eu, eu] };
  });
}
// senao: o que vale no lugar do que não presta.
export function carreiraBoa(v, senao = { comeco: 'rua', difficulty: 'normal', duration: 360 }) {
  const o = obj(v), guardadas = (Array.isArray(o.guardadas) ? o.guardadas : []).slice(0, 12).map((g) => { const r = resumoBom(g), eu = par(obj(g).pessoa, (x) => (x === 1 ? 1 : 0))[0]; return r && { ...r, tem: par(g.tem, (x) => x === true), pessoa: [eu, 1 - eu] }; }).filter(Boolean);
  return { qual: guardadas.some((g) => g.id === o.qual) ? o.qual : 'nova', comeco: um(o.comeco, COMECOS, senao.comeco), difficulty: um(o.difficulty, NIVEL, senao.difficulty), duration: um(o.duration, DURACAO, senao.duration), guardadas };
}
// A carreira guardada que está na mesa, ou null se é uma nova.
export const guardadaDe = (S) => (S.carreira && S.carreira.guardadas.find((g) => g.id === S.carreira.qual)) || null;
// Na guardada o personagem já existe. Na nova, e para quem foi chamado, vale o que a pessoa trouxe.
export const trazPersonagem = (S, i) => { const G = guardadaDe(S); return !G || (G.chama && G.pessoa[i] === 1); };
export const podeAssinar = (S, i) => !trazPersonagem(S, i) || !!(S.gente[i] && S.gente[i].craque);

export function votoBom(S, v) {
  if (v === null || v === TANTO) return true;
  if (S.fase === 'jogo') return JOGOS.includes(v) && !(S.juntos && v === 'mano');
  if (S.fase === 'quadra') return !!lugarDe(v) && cabe(S.modo, v);
  return S.fase === 'placar' && v === 'revanche';
}

// O estado inteiro que veio do dono. Devolve uma cópia sã, ou null se nem dá para entender.
export function salaBoa(v) {
  if (!v || typeof v !== 'object' || !FASES.includes(v.fase) || !Array.isArray(v.gente) || !v.gente[0]) return null;
  const modo = JOGOS.includes(v.modo) ? v.modo : null, lugar = modo && lugarDe(v.lugar) && cabe(modo, v.lugar) ? v.lugar : null;
  if (['quadra', 'times', 'pronto', 'partida', 'placar'].includes(v.fase) && !modo) return null;
  if (['times', 'pronto', 'partida', 'placar'].includes(v.fase) && !lugar) return null;
  if (['carreira', 'mundo'].includes(v.fase) && !v.carreira) return null;
  const S = {
    fase: v.fase, juntos: v.juntos === true && modo !== 'mano', modo, lugar, hora: lugar ? um(v.hora, lugarDe(lugar).horas, lugarDe(lugar).horas[0]) : null,
    regra: regraBoa(v.regra, modo), mexeu: v.mexeu === true, nivel: um(v.nivel, ['easy', 'normal', 'hard'], 'normal'), rival: teamById(v.rival) ? v.rival : TEAM_DB[1].id,
    semente: num(v.semente, 0, 0xffffffff, 1) >>> 0, rodada: Math.round(num(v.rodada, 0, 1e6, 0)), decisao: null, conta: num(v.conta, 0, 10, 0), noite: [0, 1].map((i) => Math.round(num((v.noite || [])[i], 0, 999, 0))), ultimo: null,
    n: Math.round(num(v.n, 0, 1e9, 0)), ouvi: Math.round(num(v.ouvi, 0, 1e9, 0)), gente: [null, null], conversa: [],
    carreira: v.carreira ? carreiraBoa(v.carreira) : null,
  };
  S.gente = [0, 1].map((i) => {
    const g = v.gente[i];
    if (!g) return null;
    const p = pessoaBoa(g), G = obj(g.gesto);
    p.voto = votoBom(S, g.voto ?? null) ? g.voto ?? null : null; p.pronto = g.pronto === true; p.longe = um(g.longe, LONGE, null);
    p.gesto = GESTOS.some(([id]) => id === G.id) ? { id: G.id, n: Math.round(num(G.n, 0, 1e9, 0)) } : null;
    return p;
  });
  const D = v.decisao && obj(v.decisao);
  if (D && ['igual', 'par', 'livre', 'sorte'].includes(D.tipo) && votoBom(S, D.id) && D.id && D.id !== TANTO) S.decisao = { n: Math.round(num(D.n, 0, 1e9, 0)), tipo: D.tipo, id: D.id, par: D.par ? 1 : 0, dedos: [0, 1].map((i) => Math.round(num((D.dedos || [])[i], 0, 5, 0))), vence: D.vence ? 1 : 0 };
  const U = v.ultimo && obj(v.ultimo);
  if (U && Array.isArray(U.placar)) S.ultimo = { placar: [0, 1].map((i) => Math.round(num(U.placar[i], 0, 99, 0))), motivo: um(U.motivo, ['fim', 'saiu', 'caiu'], 'fim'), gols: (Array.isArray(U.gols) ? U.gols : []).slice(0, 40).map((g) => ({ min: texto(String(obj(g).min ?? ''), 6), side: obj(g).side ? 1 : 0, name: texto(obj(g).name, 24), note: texto(obj(g).note, 40) })) };
  S.rivalClube = S.juntos ? clubeBom(S.rival, v.rivalClube) : null;
  if (S.fase === 'placar' && !S.ultimo) return null;
  S.conversa = (Array.isArray(v.conversa) ? v.conversa : []).slice(-20).map((f) => ({ de: um(obj(f).de, [-1, 0, 1], -1), texto: texto(obj(f).texto, FALA), n: Math.round(num(obj(f).n, 0, 1e9, 0)) })).filter((f) => f.texto);
  return S;
}

export const falaBoa = (v) => texto(v, FALA);
export { modoDe, lugarDe, regraDe };

// ---------- sorteio ----------

// O sorteio da sala: a mesma semente e a mesma rodada dão o mesmo resultado nas duas telas.
export function sorteio(semente, rodada) {
  let a = (Math.imul(semente ^ 0x9e3779b9, 0x85ebca6b) + Math.imul(rodada + 1, 0xc2b2ae35)) >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Como os votos viram uma escolha. opcoes: o que cabia votar.
export function decide(S, opcoes) {
  const r = sorteio(S.semente, S.rodada), votos = S.gente.filter(Boolean).map((g) => g.voto), n = S.rodada + 1;
  const firmes = votos.map((v, i) => [v, i]).filter(([v]) => v !== TANTO), base = { n, par: 0, dedos: [0, 0], vence: 0 };
  if (!firmes.length) return { ...base, tipo: 'sorte', id: opcoes[Math.floor(r() * opcoes.length)] };
  if (firmes.length === 1) return { ...base, tipo: 'livre', id: firmes[0][0], vence: firmes[0][1] };
  if (firmes[0][0] === firmes[1][0]) return { ...base, tipo: 'igual', id: firmes[0][0] };
  // Par ou ímpar de verdade: quem é par sai no sorteio, cada um mostra de 0 a 5 dedos.
  const par = r() < 0.5 ? 0 : 1, dedos = [Math.floor(r() * 6), Math.floor(r() * 6)], vence = (dedos[0] + dedos[1]) % 2 === 0 ? par : 1 - par;
  return { n, tipo: 'par', id: votos[vence], par, dedos, vence };
}

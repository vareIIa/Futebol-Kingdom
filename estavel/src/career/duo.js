// Carreira em dupla: um mundo só (M) e duas vistas dele, uma por pessoa. As funções da
// carreira continuam recebendo c: na carreira de um é o objeto de sempre; na de dois é M (o que
// é do mundo, uma vez) ou uma vista (o que é da pessoa). Contrato: docs/multiplayer.md, seção 8.
//
//   M = { ...o que é comum em c, queue, gente: [{ me, rng, scenes, over }, {…}], duo: { id, n, entrosa, … } }
//   vista(D, i)     tem a forma de c: me, rng, over e options.scenes são da pessoa i; o resto, de M
//   D = { M }       o suporte: M inteiro pode ser trocado sem trocar a vista que a tela guarda
//
// Fila: a de M é a comum. O trecho pessoal é um item dela com duas filas, { cada: [fila0, fila1] };
// a vista enxerga a sua como se fosse a da carreira.
import { TEAM_DB } from '../data/teams.js';
import { clubeOriginal } from '../data/clubes.js';
import { clamp, round, hash, ease } from './rng.js';
import { weekOf, LAST_WEEK, COMPS } from './calendar.js';
import { tell } from './news.js';

// ---------- mundo e vistas ----------

const DE = Symbol('dupla'); // na vista: { D, i }
const SUPORTES = new WeakMap(); // M → D
const COMUM = ['v', 'mode', 'seed', 'startYear', 'year', 'week', 'nextId', 'clubId', 'clubs', 'players', 'free', 'season', 'history', 'wk', 'boss', 'gente', 'duo'];

export const eVista = (c) => !!c[DE];
export const quem = (c) => (c[DE] ? c[DE].i : -1); // de quem é a vista; -1: carreira de um, ou o mundo
export const mundo = (c) => (c[DE] ? c[DE].D.M : c);
export const eDupla = (c) => !!mundo(c).gente;
export function suporte(M) {
  let D = SUPORTES.get(M);
  if (!D) { D = { M, vistas: null, P: null }; SUPORTES.set(M, D); }
  return D;
}
export const suporteDe = (c) => (c[DE] ? c[DE].D : null);
export function trocaMundo(D, M) { D.M = M; SUPORTES.set(M, D); }

function fazVista(D, i) {
  const V = {}, op = {}, eu = () => D.M.gente[i];
  const p = (alvo, k, get, set) => Object.defineProperty(alvo, k, { get, set, enumerable: true });
  for (const k of COMUM) p(V, k, () => D.M[k], (v) => { D.M[k] = v; });
  for (const k of ['me', 'rng', 'over']) p(V, k, () => eu()[k], (v) => { eu()[k] = v; });
  p(V, 'queue', () => { const s = D.M.queue[0]; return s && s.cada ? s.cada[i] : D.M.queue; }, (v) => {
    const s = D.M.queue[0];
    if (!s || !s.cada) throw new Error('carreira em dupla: a fila comum só se troca pelo mundo');
    s.cada[i] = v;
  });
  // Recado para um só não aparece no jornal do outro.
  p(V, 'news', () => D.M.news.filter((n) => n.de === undefined || n.de === i));
  for (const k of ['difficulty', 'duration', 'control']) p(op, k, () => D.M.options[k], (v) => { D.M.options[k] = v; });
  p(op, 'scenes', () => eu().scenes, (v) => { eu().scenes = v; });
  p(V, 'options', () => op);
  Object.defineProperty(V, DE, { value: { D, i } });
  Object.defineProperty(V, 'toJSON', { value: () => { throw new Error('carreira em dupla: a vista não se salva. Use saveCareer ou exportCareer.'); } });
  return V;
}
export const vista = (D, i) => (D.vistas ||= [fazVista(D, 0), fazVista(D, 1)])[i];
export const vistas = (c) => { const D = c[DE] ? c[DE].D : suporte(c); return [vista(D, 0), vista(D, 1)]; };
export const outro = (c) => vista(c[DE].D, 1 - c[DE].i);

// Uma vez por pessoa: na carreira de um, f(c) e pronto.
export const cada = (c, f) => (eDupla(c) ? vistas(c).map(f) : [f(c)]);
// A vida (me) de cada pessoa da carreira, e a de quem tem esse id em c.players.
export const gente = (c) => { const M = mundo(c); return M.gente ? M.gente.map((g) => g.me) : M.me ? [M.me] : []; };
export function meDe(c, id) {
  const M = mundo(c), g = M.gente;
  if (!g) return M.me && M.me.id === id ? M.me : null;
  return g[0].me && g[0].me.id === id ? g[0].me : g[1].me && g[1].me.id === id ? g[1].me : null;
}
export const ehGente = (c, id) => !!meDe(c, id);
export const vistaDe = (c, id) => (eDupla(c) ? vistas(c).find((v) => v.me.id === id) || null : c.me && c.me.id === id ? c : null);
const fichaDe = (v) => v.players[v.me.id];
export const nomes = (c) => vistas(c).map((v) => fichaDe(v).name);

// ---------- fila ----------

// Paradas de cada um na frente da fila. f(v): a lista dele.
export function naFrente(c, f) {
  if (!eDupla(c) || eVista(c)) { c.queue.unshift(...f(c).filter(Boolean)); return; }
  const q = vistas(c).map((v) => f(v).filter(Boolean)), s = c.queue[0];
  if (s && s.cada) q.forEach((l, i) => s.cada[i].unshift(...l)); else if (q.some((l) => l.length)) c.queue.unshift({ cada: q });
}
// Fila nova: primeiro o trecho de cada um, depois o que é comum.
export function poeFila(c, f, ...comum) {
  const M = mundo(c);
  if (!M.gente) { M.queue = [...f(M).filter(Boolean), ...comum]; return; }
  const q = vistas(M).map((v) => f(v).filter(Boolean));
  M.queue = [...(q.some((l) => l.length) ? [{ cada: q }] : []), ...comum]; // trecho vazio na frente não teria quem tirasse
}

// Parada dos dois: anota o que esta pessoa quer e diz se já dá para andar. Quem muda de ideia
// devolve a parada ao outro: ninguém fica esperando por um acordo que não existe mais.
export function combina(c, s, quer) {
  if (!eVista(c)) return true;
  const i = quem(c);
  if (s.quer && s.quer[1 - i] === quer) { delete s.quer; return true; }
  s.quer = [null, null]; s.quer[i] = quer;
  return false;
}

// Um dos dois pendurou as chuteiras: o mundo da dupla para, e o outro segue com separa().
export const parou = (c) => { const M = mundo(c); return !!M.gente && M.gente.some((g) => g.over); };

// O que segura esta pessoa agora, ou null se há o que resolver.
export function esperaDe(c) {
  const M = mundo(c), i = quem(c), s = M.queue[0], ele = outro(c), por = fichaDe(ele).name;
  const espera = (falta, volta) => ({ type: 'espera', por, falta, volta });
  if (s && s.cada) {
    const [q, dele] = [s.cada[i], s.cada[1 - i]];
    if (q.length && !q[0].pronto) return null;
    return ele.over ? { type: 'sozinho', por } : espera(dele.length ? dele[0].type : null, q.length > 0);
  }
  if (parou(M)) return { type: 'sozinho', por };
  if (!s) return null;
  if (s.quer && s.quer[i] != null) return { ...espera(s.type, true), quer: s.quer[i] };
  return (s.type === 'offers' || s.type === 'offer') && c.me.offers.some((o) => o.sim) ? { ...espera(s.type, true), quer: 'assina' } : null;
}

// ---------- entrosamento ----------

const COMECO = 30, REPOUSO = 20;
const FAIXAS = [
  [0, 'Cada um no seu jogo'], [30, 'Se acham de vez em quando'], [48, 'Já sabem onde o outro está'], [66, 'Tabelam sem olhar'], [84, 'Um pensa, o outro chega'],
];
export const faixa = (n) => FAIXAS.reduce((a, [min, t]) => (n >= min ? t : a), '');
export const marcoZero = (id) => ({ id, n: 0, i: 0, entrosa: COMECO, jogos: 0, passes: [0, 0], visto: 0, junto: 0, manchete: 0, clubes: {} });
const semana = (M) => (M.year - M.startYear) * LAST_WEEK + weekOf(M);

function sobe(M, v) {
  const de = Math.round(M.duo.entrosa);
  M.duo.entrosa = round(clamp(M.duo.entrosa + (v > 0 ? v * ease(M.duo.entrosa) : v), 0, 100), 1);
  return [de, Math.round(M.duo.entrosa)];
}

// Manchetes da dupla. a: quem deu o passe · b: quem fez o gol · g: quantas vezes no jogo.
const TABELA = [
  ['{a} toca, {b} faz', 'Alguém da arquibancada pediu para ver o contrato: devia estar escrito.'],
  ['A dupla funcionou de novo', '{a} nem levantou a cabeça para achar {b}. O zagueiro levantou, e foi pior.'],
  ['{b} marca com passe de {a}', 'Na comemoração, cada um apontou para o outro. Demorou, porque nenhum dos dois queria abaixar o braço.'],
  ['Passe de {a}, gol de {b}', 'O técnico diz que é treino. Os dois dizem que é costume.'],
  ['{a} e {b} resolvem entre eles', 'Os outros nove correram para abraçar. Chegaram atrasados.'],
  ['Mais um da dupla', '{b} fez, {a} serviu, e o narrador trocou os nomes dos dois.'],
];
const MUITAS = [
  ['{a} achou {b} {g} vezes', 'Na última, o marcador já cumprimentava os dois pelo nome.'],
  ['Tabela de {a} com {b} vira rotina', 'Foram {g} gols no mesmo jogo, pelo mesmo caminho. O outro time pediu a planta.'],
];

// Depois de um jogo: os dois em campo e os gols feitos entre eles. Devolve { entrosa: [de, até],
// passes: gols de um com passe do outro, manchete } ou null se não jogaram juntos.
export function jogaramJuntos(M, f, rep, lado) {
  const D = M.duo, V = vistas(M), ids = V.map((v) => v.me.id), q = ids.map((id) => rep.players[lado].find((x) => x.id === id)), min = q.every((x) => x && x.minutes > 0) ? Math.min(q[0].minutes, q[1].minutes) : 0;
  if (!min) return null;
  const gols = rep.events.filter((e) => e.type === 'goal' && ids.includes(e.id) && ids.includes(e.assist) && e.id !== e.assist);
  for (const e of gols) D.passes[ids.indexOf(e.assist)]++;
  D.jogos++; D.visto = semana(M);
  const entrosa = sobe(M, (min / 90) * 1.5 + gols.length * 2.5), forte = clamp((D.entrosa - 45) / 55, 0, 1), vale = f.k !== 'TRY' && !COMPS[f.k].bairro;
  let manchete = null;
  if (vale) for (const v of V) {
    // Quem se entende em campo ganha crédito com o técnico, e o gol combinado rende vídeo.
    v.me.trust = round(clamp(v.me.trust + (forte * 0.8 + gols.length * 0.6) * ease(v.me.trust), 0, 100), 1);
    if (gols.length) v.me.life.fol += Math.round((25 + v.me.life.fol * 0.006) * gols.length * (0.6 + forte));
  }
  if (vale && gols.length && (gols.length > 1 || semana(M) - D.manchete >= 4)) {
    const lista = gols.length > 1 ? MUITAS : TABELA, h = lista[hash(M.seed, M.year, f.i, 'dupla') % lista.length], nome = (id) => M.players[id].name;
    manchete = tell(M, 'jogo', h[0], h[1], { a: nome(gols[0].assist), b: nome(gols[0].id), g: ['', 'uma', 'duas', 'três', 'quatro', 'cinco'][gols.length] || String(gols.length) }).title;
    D.manchete = semana(M);
  }
  return { entrosa, passes: gols.length, manchete };
}
// Fim de semana: sem jogar junto, esfria devagar.
export function esfria(M) { if (M.duo.visto !== semana(M)) M.duo.entrosa = round(M.duo.entrosa + (REPOUSO - M.duo.entrosa) * 0.012, 1); }
// Programa feito junto: aproxima uma vez por semana.
export function saiuJunto(M) {
  const s = semana(M), novo = M.duo.junto !== s;
  M.duo.junto = s;
  return sobe(M, novo ? 2 : 0);
}

// O que as telas mostram da dupla. c: uma vista.
export function duplaView(c) {
  if (!eVista(c)) return null;
  const D = c.duo, ele = outro(c), p = fichaDe(ele), i = quem(c);
  return {
    entrosa: Math.round(D.entrosa), label: faixa(D.entrosa), jogos: D.jogos, passes: { meus: D.passes[i], dele: D.passes[1 - i] },
    ele: { id: p.id, name: p.name, look: { ...p.look }, pos: p.pos, ovr: p.ovr, num: p.num, folgas: ele.me.life.free, parou: !!ele.over },
  };
}

// ---------- separar ----------

// A carreira de um jogador da pessoa i, copiada do mundo da dupla. O outro vira um jogador como
// os demais (se parou de jogar, some). Falta andar a fila: quem faz é separa(), em flow.js.
export function copiaDe(c, i) {
  const { gente: g, duo, ...M } = JSON.parse(JSON.stringify(mundo(c))), eu = g[i], ele = g[1 - i], nat = M.season.nat;
  const out = { ...M, rng: eu.rng, me: eu.me, over: eu.over, options: { ...M.options, scenes: eu.scenes }, news: M.news.filter((n) => n.de === undefined || n.de === i) };
  for (const n of out.news) delete n.de;
  if (nat) nat.me = nat.ids.includes(eu.me.id);
  if (M.season.summary) { out.season.summary.me = M.season.summary.cada[i]; delete out.season.summary.cada; }
  for (const o of out.me.offers) delete o.sim;
  const daqui = (s) => !(s.type === 'match' && !nat?.me && M.season.fx.find((f) => f.i === s.f).k === 'NAT'); // só o outro foi convocado
  out.queue = M.queue.flatMap((s) => (s.cada ? s.cada[i] : daqui(s) ? [s] : []));
  for (const s of out.queue) { delete s.pronto; delete s.quer; delete s.junto; }
  return { out, ele: { id: ele.me.id, parou: !!ele.over } };
}

// ---------- clubes mudados pelo jogador ----------
// O nome e as cores que cada um deu aos clubes (data/clubes.js) valem só na máquina dele. Com a
// dupla aberta valem os do dono nas duas: vão em M.duo.clubes, sem a imagem do escudo.

const TEXTOS = ['name', 'short', 'art', 'city', 'paisagem', 'founded', 'intro', 'derby'];
const semImagem = (kit) => { const { img, ...crest } = kit.crest; return JSON.parse(JSON.stringify({ ...kit, crest })); };
export function clubesDaqui() {
  const out = {};
  for (const t of TEAM_DB) {
    const o = clubeOriginal(t.id), d = {};
    for (const k of TEXTOS) if (t[k] !== o[k]) d[k] = t[k];
    if (t.stadium.name !== o.stadium.name) d.estadio = t.stadium.name;
    for (const k of ['kit', 'alt']) if (t[k] !== o[k]) d[k] = semImagem(t[k]);
    if (Object.keys(d).length) out[t.id] = d;
  }
  return out;
}
// Põe no mundo os nomes que valem para os dois.
export function levaClubes(M, clubes) {
  M.duo.clubes = clubes;
  for (const { id } of TEAM_DB) { const o = clubeOriginal(id), d = clubes[id] || {}; Object.assign(M.clubs[id], { name: d.name || o.name, short: d.short || o.short }); }
}
// Veste TEAM_DB com os clubes do dono (dele: já estão lá, e só o texto vale como viajou). Devolve a função que desfaz.
export function vesteClubes(clubes, dele = false) {
  const antes = TEAM_DB.map((t) => ({ ...t }));
  for (const t of TEAM_DB) {
    const { estadio, ...d } = clubes[t.id] || {}, o = clubeOriginal(t.id);
    if (dele) { delete d.kit; delete d.alt; }
    Object.assign(t, dele ? null : o, d, estadio ? { stadium: { ...o.stadium, name: estadio } } : null);
  }
  return () => TEAM_DB.forEach((t, k) => Object.assign(t, antes[k]));
}

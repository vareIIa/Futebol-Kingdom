// A vida fora de campo: folgas da semana, cidade, casa, garagem, celular, guarda-roupa, gente
// e contas. Só regra: os dados estão em src/data/{bens,roupas}.js, passeios.js, recados.js e
// fios.js; as cenas, em cenas.js; as telas, em src/ui/screens/carreira/vida/. Guia: docs/vida.md.
import { Math } from '../core/mat.js'; // (a conta é igual em qualquer navegador: a carreira em dupla precisa)
import { CASAS, CARROS, CELULARES, casa, carro, celular } from '../data/bens.js';
import { ROUPAS, PARTES, ROUPA_INICIAL, roupa, roupaDe, estiloDe } from '../data/roupas.js';
import { LUGARES, ATOS, PASSEIO } from './passeios.js';
import { RECADOS } from './recados.js';
import { FIOS, CENAS_DOS_FIOS } from './fios.js';
import { capitulosDe, PRINCIPAL } from './historia.js';
import { POSTS, COMENTARIOS, FEED } from './resenha.js';
import { sceneStop, sceneById } from './cenas.js';
import { gameStop } from './jogos.js';
import { contextOf, applyFx, hints, absWeek } from './events.js';
import { mine, ASSETS, hireCost, HIRES } from './player-mode.js';
import { rngOf, rngFrom, hash, clamp, round, weighted, pick, real } from './rng.js';
import { ageOf, nice, money } from './players.js';
import { PRESS, SPONSORS } from './names.js';
import { squadOf } from './world.js';
import { WEEKS, dateOf, weekOf } from './calendar.js';
import { FOCUS } from './growth.js';
import { completeLook, DYED } from '../data/looks.js';
import { teamById } from '../data/teams.js';
import { myFixture } from './agenda.js';
import { fill, cap, plural } from './text.js';
import { lanca } from './conta.js';
import { tell } from './news.js';
import { ehGente, eVista, outro } from './duo.js';

// ---------- estado ----------

// Laço de 0 a 100: onde começa e para onde volta devagar quando ninguém cuida.
const LACOS = { mae: [70, 55], duda: [62, 50], binho: [62, 42], nonato: [48, 42], capitao: [30, 30], marlene: [20, 25], joia: [15, 15] };
export const FORTE = 75; // a partir daqui o laço rende uma vantagem
const VANTAGEM = { mae: { calm: 1 }, duda: { love: 0.15 }, nonato: { gain: 0.02 } };
const POR_LACO = { mae: 'Fase ruim passa mais rápido', duda: 'A torcida perdoa mais', nonato: 'O treino rende 2% mais', binho: 'Seus vídeos alcançam mais gente' };

// O Menino de Ouro: o jovem de maior futuro da primeira divisão.
const ouro = (c) => Object.values(c.players).filter((q) => q.club && c.clubs[q.club].div === 1 && q.pos !== 'GOL' && ageOf(q, c.year) <= 20 && !ehGente(c, q.id)).sort((a, b) => b.pot - a.pot || (a.id < b.id ? -1 : 1))[0];
export function createLife(c) {
  c.me.life = {
    free: 0, start: 0, club: null, moved: 0, home: 'fundos', homes: [], car: null, cars: {}, phone: 'tijolao', phones: ['tijolao'], licence: false,
    wear: JSON.parse(JSON.stringify(ROUPA_INICIAL)), closet: ROUPAS.filter((q) => Object.values(ROUPA_INICIAL).some((w) => w && w[0] === q.id)).map((q) => q.id),
    fol: 312, folWas: 312, posts: [], posted: 0, bonds: Object.fromEntries(Object.entries(LACOS).map(([k, v]) => [k, v[0]])), joia: null,
    chapter: 0, seen: {}, story: [], thread: {}, since: {}, called: {}, msgs: [], got: {}, nextMsg: 1, used: {}, bank: [], lap: 0, laps: 0, volta: null, placas: 0, grade: 4350, alta: 0,
  };
  const j = ouro(c); c.me.life.joia = j ? j.id : null;
}

// Carreira salva antes de existir vida: ele já mora na cidade, tem celular que presta e viveu
// o começo da história. O que era compra única (carro usado, sítio) vai para a garagem e para casa.
export function adoptLife(c) {
  createLife(c);
  const L = c.me.life, had = c.me.assets, now = absWeek(c), age = ageOf(mine(c), c.year);
  Object.assign(L, { start: now, club: c.clubId, home: c.clubId ? 'pensao' : 'fundos', phone: 'trincado', phones: ['tijolao', 'trincado'], fol: Math.round(312 + (c.me.caps[0] * 4000 + c.me.count.goals * 900 + c.me.count.games * 150)) });
  if (had.includes('carro')) { L.cars.saci = 0; L.car = 'saci'; L.licence = true; }
  if (had.includes('sitio')) { L.homes.push('sitio'); L.home = 'sitio'; }
  c.me.assets = had.filter((id) => ASSETS[id]);
  if (c.clubId) for (const id of ['cafe', 'portao', 'onibus', 'numero', 'pensao', 'salario', 'errado', 'certo', ...(age > 18 ? ['dezoito'] : []), ...(c.me.titles.length ? ['taca'] : []), ...(c.me.caps[0] ? ['pais'] : [])]) L.seen[id] = now;
  L.chapter = !c.clubId ? 0 : age > 18 ? 2 : 1;
}

// ---------- o que as condições enxergam ----------

const PERTO = ['mae', 'duda', 'binho', 'nonato'];
export const styleOf = (c) => { const L = c.me.life; return estiloDe(L.wear) + casa(L.home).estilo + (L.car ? carro(L.car).estilo : 0) + celular(L.phone).estilo; };
const STYLE = [[0, 'Passa batido'], [12, 'Arrumado'], [26, 'Estiloso'], [44, 'Vitrine ambulante'], [70, 'Assunto nacional']];
export const styleLabel = (n) => STYLE.reduce((a, [min, label]) => (n >= min ? label : a), '');
export function lifeContext(c) {
  const x = contextOf(c), L = c.me.life, now = absWeek(c), nat = c.season.nat;
  Object.assign(x, {
    L, casa: casa(L.home), carro: carro(L.car), cel: celular(L.phone), estilo: styleOf(c), semanas: now - L.start, mudou: L.moved === now,
    bond: (k) => L.bonds[k] || 0, passo: (f) => L.thread[f] || 0, viu: (id) => id in L.seen, desde: (id) => now - (L.seen[id] ?? now),
    oficial: !!x.last && ['D1', 'D2', 'CUP'].includes(x.last.k), caiu: !!c.season.summary && c.season.summary.down.some((t) => t.id === c.clubId),
    joia: c.players[L.joia] || null, quarto: !!nat && nat.ids.includes(L.joia), perto: PERTO.slice().sort((a, b) => L.bonds[b] - L.bonds[a])[0],
    garoto: c.clubId ? squadOf(c, c.clubId).filter((q) => !ehGente(c, q.id) && ageOf(q, c.year) <= 19 && q.pos !== 'GOL').sort((a, b) => a.born - b.born || (a.id < b.id ? -1 : 1)).pop() || null : null,
    finais: pathsOf(c).slice(0, 2).map((p) => p.id).sort().join(' '),
  });
  return x;
}
// Força de cada caminho: passo do fio pesa mais que jeito.
export const pathsOf = (c) => ['raiz', 'casa', 'suor', 'vitrine'].map((id) => ({ id, forca: round((c.me.life.thread[id] || 0) * 4 + c.me.persona[FIOS[id].soma], 1) })).sort((a, b) => b.forca - a.forca);

const ERRADOS = ['Valdomiro', 'Claudionor', 'Adamastor', 'Juvenal', 'Anacleto', 'Deodato', 'Osvaldir', 'Epitácio'];
export const folLabel = (n) => (n < 10000 ? String(n).replace(/(\d)(\d{3})$/, '$1.$2') : n < 999500 ? `${Math.round(n / 1000)} mil` : `${(n / 1e6).toFixed(n < 1e7 ? 1 : 0).replace('.', ',').replace(',0', '')} mi`);
export const cityOf = (c) => { const t = c.clubId && teamById(c.clubId); return t ? { nome: t.city, paisagem: t.paisagem } : { nome: 'Bairro Novo', paisagem: 'cidade' }; };
// Valores dos marcadores de texto, sorteados uma vez por cena, ato ou recado.
export function voices(c, x = lifeContext(c)) {
  const r = rngOf(c), p = x.p, me = c.me, k = x.club, cid = c.clubId ? c.players[k.captain] : null, idade = (q) => ageOf(q, c.year), gols = (q) => q.lg[3] + q.cp[3];
  const mates = c.clubId ? squadOf(c, c.clubId).filter((q) => !ehGente(c, q.id) && !q.inj) : [], mate = mates.length ? pick(r, mates) : null, cap_ = cid && !ehGente(c, cid.id) ? cid : mates.slice().sort((a, b) => a.born - b.born)[0] || null;
  const quarto = x.quarto ? x.joia : c.season.nat ? c.season.nat.ids.map((id) => c.players[id]).filter((q) => q && !ehGente(c, q.id)).sort((a, b) => a.born - b.born)[0] : null, errado = ERRADOS[hash(c.seed, 'errado') % ERRADOS.length];
  const teste = !!(me.tryout ? me.tryout.club : me.rua && me.rua.testes); // o dia decisivo foi no clube do olheiro, e não na peneira aberta
  const nome = (q, alt) => (q ? q.name : alt), up = (s) => s.toUpperCase();
  return {
    eu: p.name, EU: up(p.name), errado, ERRADO: up(errado), cidade: cityOf(c).nome, agent: me.agent.name, coach: k ? k.coach.name : 'o técnico', capitao: nome(cap_, 'o capitão'), idade: cap_ ? idade(cap_) : 34, mate: nome(mate, 'um companheiro'),
    press: pick(r, PRESS), sponsor: pick(r, SPONSORS), joia: nome(x.joia, 'o Menino de Ouro'), clubeJoia: x.joia ? x.joia.club : null, golsJoia: x.joia ? plural(gols(x.joia), 'gol', 'gols').replace(/^0 gols/, 'Nenhum gol') : '', golsEu: plural(gols(p), 'gol', 'gols').replace(/^0 gols/, 'Nenhum'),
    lesao: p.inj ? p.inj.name : '', semanas: p.inj ? p.inj.weeks : 0, mais: p.inj ? p.inj.weeks + 3 : 0, perto: { mae: 'sua mãe', duda: 'a Duda', binho: 'o Binho', nonato: 'seu Nonato' }[x.perto], colega: nome(quarto, 'um veterano'), garoto: nome(x.garoto, 'um garoto'), fol: folLabel(x.L.fol),
    passeio: PASSEIO[cityOf(c).paisagem][2], t: c.clubId, coracao: me.coracao, num: p.num,
    PROVA: teste ? 'O TESTE' : 'A PENEIRA', daProva: teste ? 'do teste' : 'da peneira', naProva: teste ? 'no teste' : 'na peneira', deProva: teste ? 'de teste' : 'de peneira', ids: { mate: mate && mate.id, capitao: cap_ && cap_.id, joia: x.joia && x.joia.id, colega: quarto && quarto.id, garoto: x.garoto && x.garoto.id },
  };
}

// ---------- vantagens que ficam ----------

// Soma de projetos, casa e laços fortes: gain treino, calm moral, rest fôlego, love torcida.
export function perk(c, key) {
  const L = c.me.life, h = casa(L.home);
  return c.me.assets.reduce((s, id) => s + ((ASSETS[id].perk || {})[key] || 0), 0) + (h[key] || 0) + Object.keys(VANTAGEM).reduce((s, k) => s + (L.bonds[k] >= FORTE ? VANTAGEM[k][key] || 0 : 0), 0);
}

// Seguidores: quem vê o clube e a nota dele, mais um pouco de quem já segue. O que cresce
// sozinho para perto do teto, que é o tamanho do público dele. k: peso do que ele fez.
const publico = (c) => 30 * Math.exp((c.clubs[c.clubId] ? c.clubs[c.clubId].rep - 55 : 0) * 0.07 + (mine(c).ovr - 60) * 0.06);
const folgaDePublico = (c) => clamp(1 - c.me.life.fol / (9000 * publico(c)), 0, 1);
function gather(c, k) {
  const L = c.me.life, alcance = celular(L.phone).alcance || 0.35, F = c.me.flags, extra = (1 + styleOf(c) / 140) * (F.binhoFilmes || L.bonds.binho >= FORTE ? 1.2 : 1) * (F.dudaCuida ? 1.1 : 1);
  const d = k > 0 ? Math.round(k * (45 + publico(c) + L.fol * 0.0012) * alcance * extra * (0.1 + 0.9 * folgaDePublico(c))) : Math.round(k * L.fol * 0.012);
  L.fol = Math.max(100, L.fol + d);
  return d;
}
// Depois do jogo: quem viu, seguiu.
export function crowd(c, q, f, derby) {
  const L = c.me.life, k = (f.k === 'NAT' ? 3 : f.k === 'CUP' ? 1.3 : f.k === 'FRI' ? 0.4 : 1) * (derby ? 1.5 : 1);
  L.fol += Math.round(publico(c) * k * (0.5 + Math.max(0, q.rating - 6) * 1.5 + q.full.goals * 3 + q.full.assists * 1.2) * clamp(q.minutes / 70, 0.3, 1) + L.fol * 0.002 * q.full.goals * folgaDePublico(c));
}
export const fee = (c) => nice((700 + 0.8 * Math.pow(c.me.life.fol, 0.78)) * (1 + styleOf(c) / 120));

// ---------- efeitos ----------

// A parte dos efeitos que só existe na vida (applyFx, em events.js, cuida do resto).
// note(chave, rótulo, delta, texto) escreve a linha que a tela mostra.
export function lifeFx(c, fx, note) {
  const L = c.me.life, p = mine(c);
  if (fx.fol) { const d = gather(c, fx.fol); note('fol', 'Seguidores', d, `${d > 0 ? '+' : '−'}${folLabel(Math.abs(d))}`); }
  for (const k in fx.bond || {}) if (fx.bond[k]) { const was = L.bonds[k]; L.bonds[k] = round(clamp(was + fx.bond[k], 0, 100), 1); note('bond', nameOf(c, k), fx.bond[k], fx.bond[k] > 0 ? (was < FORTE && L.bonds[k] >= FORTE ? 'laço forte' : 'mais perto') : 'mais longe'); }
  if (fx.foco) { const f = p.attrs, ks = focusAttrs(c); for (const k of ks) f[k] = round(clamp(f[k] + fx.foco / ks.length, 1, 99), 2); note('attr', 'Treino', 1, 'um pouco a mais na barra'); }
  if (fx.cache) { const v = lanca(c, 'Campanha', fee(c)); note('cash', 'Cachê', v, money(v)); }
  if (fx.cura && p.inj && p.inj.weeks > 1) { p.inj.weeks -= fx.cura; note('cura', 'Recuperação', 1, plural(p.inj.weeks, 'semana de molho', 'semanas de molho')); }
  if (fx.licence) { L.licence = true; note('ganha', 'Carteira de motorista', 1, 'na mão'); }
  if (fx.casa) L.home = fx.casa;
  if (fx.fama && c.me.rua) { const R = c.me.rua; R.fama = clamp(R.fama + fx.fama, 0, 100); note('fama', 'Fama no bairro', fx.fama); }
  if (fx.ganha) { const [tipo, id] = fx.ganha, it = LOJA[tipo].find((q) => q.id === id); own(c, tipo, it, 0); note('ganha', it.nome, 1, tipo === 'roupa' ? 'no guarda-roupa' : 'seu'); }
}
const focusAttrs = (c) => { const f = FOCUS[c.me.plan.focus]; return f.attrs.length ? f.attrs : ['stamina']; };
// Soma de efeitos: número com número, grupo com grupo; o resto, vale o último.
export function sumFx(...list) {
  const out = {};
  for (const fx of list) for (const k in fx || {}) {
    if (typeof fx[k] === 'number') out[k] = (out[k] || 0) + fx[k];
    else if (['attr', 'persona', 'bond'].includes(k)) { out[k] = { ...out[k] }; for (const q in fx[k]) out[k][q] = (out[k][q] || 0) + fx[k][q]; } else out[k] = fx[k];
  }
  return out;
}

// ---------- gente ----------

const GENTE = {
  mae: ['Mãe', 'Costureira. Sabe quando você não almoçou.'], duda: ['Duda', 'Irmã. Administra quatro contas e a sua vida.'], binho: ['Binho', 'Amigo desde a primeira janela quebrada.'], nonato: ['Seu Nonato', 'Zelador do campinho. Liga do orelhão.'],
  capitao: ['', 'Capitão. Responde com uma palavra, quando responde.'], agente: ['', 'Seu empresário. É o número de cima.'], tecnico: ['', 'Técnico. Se fosse bronca, ligava.'], marlene: ['Marlene Couto', 'Rádio Barranco. Grita até por escrito.'], joia: ['', 'O Menino de Ouro.'],
  banco: ['Banco Cofrinho', 'Recado automático'], oficina: ['Assombro Motores', 'Carros com história'], imobiliaria: ['Chave Virada', 'Imobiliária'], loja: ['Galeria Central', 'Roupa e celular'], fa: ['Número novo', 'Não está nos contatos'], prefeitura: ['Prefeitura', 'Recado oficial'],
};
export const nameOf = (c, k) => GENTE[k][0] || { capitao: () => { const q = c.clubId && c.players[c.clubs[c.clubId].captain]; return q && !ehGente(c, q.id) ? q.name : 'Vestiário'; }, agente: () => c.me.agent.name, tecnico: () => (c.clubId ? c.clubs[c.clubId].coach.name : 'Técnico'), joia: () => (c.players[c.me.life.joia] || { name: 'Menino de Ouro' }).name }[k]();

// ---------- semana ----------

const RIDE = (c) => { const q = carro(c.me.life.car); return !q ? 0 : q.folga >= 1 ? 1 : absWeek(c) % 2; };
// Quantas folgas a semana dá, e por quê.
export function freeOf(c) {
  const w = WEEKS[c.week], out = [[w.lg || w.cup || w.nat ? 2 : 3, w.lg || w.cup || w.nat ? 'Semana de jogo' : 'Semana sem tabela']];
  if (myFixture(c, c.week, 2)) out.push([-1, 'Jogo no meio da semana']);
  if (mine(c).inj) out.push([1, 'Fora do treino com bola']);
  if (RIDE(c)) out.push([1, `De ${carro(c.me.life.car).nome}, sem baldeação`]);
  return out;
}
// Segunda-feira: folgas novas, chamados da história e correspondência.
export function openLife(c) {
  const L = c.me.life, now = absWeek(c);
  if (L.club !== c.clubId) {
    if (L.club) { L.moved = now; L.bonds.capitao = 25; } else L.start = now;
    L.club = c.clubId;
  }
  L.free = Math.max(1, freeOf(c).reduce((s, q) => s + q[0], 0));
  L.folWas = L.fol;
  const x = lifeContext(c), step = nextSteps(x).find((q) => !(q.id in L.called));
  if (step) { L.called[step.id] = now; envia(c, step.chama[0], fill(step.chama[1], voices(c, x), prosa(step.chama[0])), null, step.id); }
  mail(c, x);
}
// Folga que sobrou vira descanso.
export function restLife(c) { const L = c.me.life, p = mine(c); if (L.free) { p.energy = clamp(p.energy + L.free * 4, 5, 100); p.morale = clamp(p.morale + L.free * 0.6, 5, 99); } L.free = 0; }

const upkeep = (c) => {
  const L = c.me.life, h = casa(L.home), out = [];
  if (h.mes) out.push({ id: 'casa', label: h.tipo === 'aluguel' ? `Aluguel: ${h.nome}` : `Contas: ${h.nome}`, mes: h.mes });
  for (const id of L.homes) if (id !== L.home) out.push({ id, label: `Contas: ${casa(id).nome}`, mes: Math.round(casa(id).mes / 2) });
  for (const id in L.cars) if (carro(id).mes) out.push({ id, label: `Oficina: ${carro(id).nome}`, mes: carro(id).mes });
  if (celular(L.phone).mes) out.push({ id: 'celular', label: 'Plano do celular', mes: celular(L.phone).mes });
  return out;
};
// Fim de semana: contas, laços que esfriam e o público que chega ou vai embora sozinho.
export function closeLife(c) {
  const L = c.me.life, p = mine(c);
  for (const b of upkeep(c)) {
    const v = Math.round(b.mes / 4);
    if (c.me.cash >= v) { lanca(c, b.label, -v); continue; }
    if (b.id === 'casa' && casa(L.home).tipo === 'aluguel') { L.home = 'pensao'; envia(c, 'imobiliaria', 'Chave Virada: o aluguel não caiu, e a chave desvirou. A vaga na pensão continua sua. O colchão também.'); } else p.morale = clamp(p.morale - 1, 5, 99);
  }
  for (const k in LACOS) L.bonds[k] = round(L.bonds[k] + (LACOS[k][1] - L.bonds[k]) * 0.012, 2);
  const drift = (c.me.fans - 50) / 9000;
  L.fol = Math.max(100, Math.round(L.fol * (1 + (drift > 0 ? drift * folgaDePublico(c) : drift))));
}

// ---------- recados ----------

const prosa = (de) => de !== 'binho'; // o Binho escreve tudo em minúsculas, e o texto respeita
function envia(c, de, t, re = null, cena = null, id = null) {
  const L = c.me.life;
  L.msgs.unshift({ n: L.nextMsg++, id, de, y: c.year, w: weekOf(c), t, re, esc: null, r: null, new: true, cena });
  if (L.msgs.length > 60) L.msgs.length = 60;
}
function mail(c, x) {
  const L = c.me.life, r = rngOf(c), now = absWeek(c), many = x.semanas < 6 ? 2 : r() < 0.35 ? 2 : r() < 0.75 ? 1 : 0, from = new Set();
  for (let i = 0; i < many; i++) {
    const m = weighted(r, RECADOS, (q) => (from.has(q.de) || (q.id in L.got && (!q.volta || now - L.got[q.id] < q.volta)) || (q.quando && !q.quando(x)) ? 0 : q.w));
    if (!m) return;
    L.got[m.id] = now; from.add(m.de);
    envia(c, m.de, fill(m.t, voices(c, x), prosa(m.de)), m.re ? m.re.map((q) => q.t) : null, null, m.id);
  }
}
export const unread = (c) => c.me.life.msgs.filter((m) => m.new).length;
export function reply(c, n, i) {
  const m = c.me.life.msgs.find((q) => q.n === n), src = m && RECADOS.find((q) => q.id === m.id);
  if (!m || !m.re || m.esc != null || !src || !src.re[i]) return { ok: false, message: 'Essa conversa já andou.' };
  const o = src.re[i], v = voices(c);
  m.esc = i; m.r = fill(o.r, v, prosa(m.de)); m.new = false;
  return { ok: true, changes: applyFx(c, rngOf(c), o.fx || {}, v, `Recado: ${nameOf(c, m.de)}`) };
}

// ---------- fios ----------

const nextSteps = (x) => Object.keys(FIOS).map((fio) => CENAS_DOS_FIOS.find((q) => q.fio === fio && q.passo === x.passo(fio) + 1)).filter((q) => q && absWeek(x.c) - (x.L.since[q.fio] ?? x.L.start) >= q.espera && (!q.quando || q.quando(x)));
// Cenas que já chamaram e esperam a visita, por ordem de chegada.
export const waiting = (c) => { const L = c.me.life; return Object.keys(L.called).filter((id) => !(id in L.seen)).map(sceneById); };
const naSemana = (c) => !!c.queue[0] && c.queue[0].type === 'week'; // em dupla, a fila de quem espera o outro pode estar vazia
export function visit(c, id) {
  const L = c.me.life, s = waiting(c).find((q) => q.id === id);
  if (!s || !naSemana(c)) return { ok: false, message: 'Ninguém está esperando você agora.' };
  if (L.free < 1) return { ok: false, message: 'Acabaram as folgas da semana. Eles esperam.' };
  L.free--; if (s.lugar === 'bairro') trip(c);
  c.queue.unshift(sceneStop(c, id));
  return { ok: true };
}

// ---------- cidade ----------

const TRIP = 60;
const drives = (c) => { const q = carro(c.me.life.car); return !!q && q.cnh; };
// Duas horas até o Bairro Novo: de ônibus custa passagem e canseira.
function trip(c) { const p = mine(c); if (drives(c)) p.energy = clamp(p.energy - 1, 5, 100); else { lanca(c, 'Ônibus para o Bairro Novo', -TRIP); p.energy = clamp(p.energy - 3, 5, 100); } }
const DOORS = { 'guarda-roupa': 'Guarda-roupa', garagem: 'Garagem', barbearia: 'Barbearia Navalha Mansa', 'loja:casa': 'Imóveis', 'loja:carro': 'Carros', 'loja:celular': 'Celulares', 'loja:roupa': 'Roupas', 'loja:projeto': 'Projetos' };

function placeInfo(c, q) {
  const L = c.me.life, h = casa(L.home), land = PASSEIO[cityOf(c).paisagem];
  if (q.id === 'casa') return { nome: h.nome, desc: h.desc };
  if (q.id === 'passeio') return { nome: land[0], desc: land[1] };
  if (q.id === 'escritorio') return { nome: `Escritório de ${c.me.agent.name}`, desc: q.desc };
  return { nome: q.nome, desc: q.desc };
}
const costOf = (x, a) => (typeof a.custo === 'function' ? a.custo(x) : a.custo || 0) + (a.fx && a.fx.viagem && !drives(x.c) ? TRIP : 0);
function blocked(x, a) {
  const now = absWeek(x.c), left = a.id in x.L.used ? x.L.used[a.id] + (a.cada || 1) - now : 0, no = a.trava && a.trava(x), cost = costOf(x, a);
  if (no) return no;
  if (left > 0) return left === 1 ? 'Já foi nesta semana.' : `De novo daqui a ${left} semanas.`;
  if (x.L.free < (a.folga ?? 1)) return 'Acabaram as folgas da semana.';
  return x.me.cash < cost ? `Custa ${money(cost)}, e faltam ${money(cost - x.me.cash)}.` : null;
}
// Efeito médio de um ato, para a tela avisar antes.
function average(x, m) {
  const ends = (m.fim || []).filter((q) => !q.se || q.se(x)), sum = ends.reduce((s, q) => s + (q.p || 1), 0), out = [m.fx];
  for (const q of ends) for (const k in q.fx || {}) if (typeof q.fx[k] === 'number' && k !== 'cash') out.push({ [k]: (q.fx[k] * (q.p || 1)) / sum });
  if (m.fx && m.fx.viagem) out.push({ energy: drives(x.c) ? -1 : -3 });
  const fx = sumFx(...out), min = { foco: 0, cache: 0, hurt: 0.015 };
  for (const k in fx) if (typeof fx[k] === 'number' && Math.abs(fx[k]) < (min[k] ?? 0.5)) delete fx[k];
  return fx;
}
// Em dupla, junto: o que impede o outro de ir também (null: pode vir). O que é de um só fica sem.
export const SO_UM = new Set(['dormir', 'receita', 'turma', 'autoescola', 'exame', 'refazer', 'cafe', 'campanha', 'papeis', 'dois']);
function actView(x, a, v) {
  const no = blocked(x, a), cost = costOf(x, a);
  return { id: a.id, ...(eVista(x.c) && !SO_UM.has(a.id) ? { junto: porQueNao(outro(x.c), a.id) } : null), t: fill(a.t, v), d: fill(a.d, v), cost, folga: a.folga ?? 1, can: !no, why: no, cena: !!a.cena, jogo: !!a.jogo, ganha: a.fx && a.fx.cache ? fee(x.c) : 0, hints: hints(x.c, average(x, a), v), modos: a.modos ? a.modos.map((m, index) => ({ index, t: m.t, hints: hints(x.c, average(x, m), v) })) : null };
}
const labels = (c) => ({ agent: c.me.agent.name, mate: 'o elenco', coach: c.clubId ? c.clubs[c.clubId].coach.name : 'o técnico' });
export function cityView(c) {
  const x = lifeContext(c), L = x.L, w = waiting(c), city = cityOf(c);
  return {
    ...city, clube: c.clubId, free: L.free, why: freeOf(c).map(([n, label]) => ({ n, label })), estilo: { value: x.estilo, label: styleLabel(x.estilo) }, fol: folLabel(L.fol),
    // chama: quem espera por ele ali
    lugares: LUGARES.map((q) => {
      const acts = ATOS.filter((a) => a.lugar === q.id && (!a.quando || a.quando(x)));
      return { id: q.id, ...placeInfo(c, q), hora: q.hora, chama: w.filter((s) => s.lugar === q.id).map((s) => s.chama[0]), abertos: acts.filter((a) => !blocked(x, a)).length, atos: acts.length };
    }),
  };
}
export function placeView(c, id) {
  const x = lifeContext(c), q = LUGARES.find((l) => l.id === id), v = labels(c), city = cityOf(c);
  return {
    id, ...placeInfo(c, q), hora: q.hora, paisagem: city.paisagem, cidade: city.nome, free: x.L.free, longe: id === 'bairro' && !drives(c),
    portas: q.portas.map((d) => ({ id: d, label: DOORS[d] })), chamados: waiting(c).filter((s) => s.lugar === id).map((s) => ({ id: s.id, quem: s.chama[0], nome: nameOf(c, s.chama[0]), titulo: s.titulo, fio: FIOS[s.fio].nome, can: x.L.free > 0 })),
    atos: ATOS.filter((a) => a.lugar === id && (!a.quando || a.quando(x))).map((a) => actView(x, a, v)),
  };
}
// Por que um ato não dá agora, ou null.
export function porQueNao(c, id) {
  const x = lifeContext(c), a = ATOS.find((q) => q.id === id);
  return !a || (a.quando && !a.quando(x)) || !naSemana(c) ? 'Isso não está aberto agora.' : blocked(x, a);
}
export function doAct(c, id, modo = 0) {
  const no = porQueNao(c, id), x = lifeContext(c), a = ATOS.find((q) => q.id === id), L = x.L;
  if (no) return { ok: false, message: no };
  L.free -= a.folga ?? 1; L.used[id] = absWeek(c);
  if (a.custo) lanca(c, fill(a.t, labels(c)), -(costOf(x, a) - (a.fx && a.fx.viagem && !drives(c) ? TRIP : 0)));
  if (a.fx && a.fx.viagem) trip(c);
  if (a.cena) { c.queue.unshift(sceneStop(c, a.cena)); return { ok: true, scene: true }; }
  if (a.jogo) { c.queue.unshift(gameStop(c, a.jogo, { ato: a.id })); return { ok: true, jogo: true }; }
  const r = rngOf(c), v = voices(c, x);
  const m = a.modos ? a.modos[modo] || a.modos[0] : a, end = weighted(r, m.fim, (q) => (!q.se || q.se(x) ? q.p || 1 : 0));
  return { ok: true, text: fill(end.r, v), changes: applyFx(c, r, sumFx(a.fx, a.modos && m.fx, end.fx), v, fill(a.t, v)) };
}

// ---------- compras ----------

const LOJA = { casa: CASAS, carro: CARROS, celular: CELULARES, roupa: ROUPAS };
const owned = (L, kind, id) => ({ casa: () => L.homes.includes(id) || ['familia', 'clube'].includes(casa(id).tipo), carro: () => id in L.cars, celular: () => L.phones.includes(id), roupa: () => L.closet.includes(id) })[kind]();
const inUse = (L, kind, id) => ({ casa: () => L.home === id, carro: () => L.car === id, celular: () => L.phone === id, roupa: () => Object.values(L.wear).some((w) => w && w[0] === id) })[kind]();
const pct = (v) => `${Math.round(v * 100)}%`;
function effects(kind, q) {
  if (kind === 'casa') return [q.rest && `Recupera ${pct(q.rest)} mais fôlego`, q.calm && 'Fase ruim passa mais rápido', q.vagas > 1 && `${q.vagas} vagas na garagem`];
  if (kind === 'carro') return [q.folga >= 1 ? 'Uma folga a mais por semana' : 'Uma folga a mais, semana sim, semana não', q.cnh && 'Leva ao Bairro Novo sem cansar'];
  if (kind === 'celular') return [q.apps.length ? 'Banco e Resenha' : 'Só mensagem, notícia e história', q.alcance > 1 && `Seus posts alcançam ${pct(q.alcance - 1)} mais gente`];
  return [];
}
function whyNot(c, kind, q) {
  const L = c.me.life, cost = kind === 'casa' && q.tipo === 'aluguel' ? q.mes : q.preco;
  if (kind === 'carro' && q.cnh && !L.licence) return 'Falta a carteira de motorista. A autoescola é na porta ao lado.';
  // Bicicleta encosta na parede: não ocupa vaga.
  if (kind === 'carro' && q.cnh && Object.keys(L.cars).filter((k) => carro(k).cnh).length >= casa(L.home).vagas) return `Na sua casa ${casa(L.home).vagas === 1 ? 'cabe um só' : `cabem ${casa(L.home).vagas}`}. Venda um ou mude de casa.`;
  return c.me.cash < cost ? `Faltam ${money(cost - c.me.cash)}.` : null;
}
// kind: 'casa' | 'carro' | 'celular' | 'roupa'. parte: só as roupas de uma parte do corpo.
export function shopView(c, kind, parte = null) {
  const L = c.me.life;
  return { kind, cash: c.me.cash, items: LOJA[kind].filter((q) => (!parte || q.parte === parte) && (!q.dada || owned(L, kind, q.id)) && !(q.id === 'pensao' && !c.clubId)).map((q) => {
    const mine_ = owned(L, kind, q.id), use = inUse(L, kind, q.id), no = mine_ ? null : whyNot(c, kind, q), rent = kind === 'casa' && q.tipo === 'aluguel';
    return { ...q, rent, owned: mine_, use, can: !no, why: no, cost: rent ? q.mes : q.preco, color: kind === 'carro' ? L.cars[q.id] ?? 0 : kind === 'roupa' ? (L.wear[q.parte] && L.wear[q.parte][0] === q.id ? L.wear[q.parte][1] : 0) : 0, back: mine_ ? resale(kind, q) : 0, effects: [...effects(kind, q).filter(Boolean), q.estilo && `Estilo +${q.estilo}`].filter(Boolean) };
  }) };
}
function own(c, kind, q, color) {
  const L = c.me.life;
  if (kind === 'casa') { if (q.tipo === 'compra' && !L.homes.includes(q.id)) L.homes.push(q.id); L.home = q.id; }
  if (kind === 'carro') { L.cars[q.id] = color; L.car = q.id; }
  if (kind === 'celular') { if (!L.phones.includes(q.id)) L.phones.push(q.id); L.phone = q.id; }
  if (kind === 'roupa') { if (!L.closet.includes(q.id)) L.closet.push(q.id); L.wear[q.parte] = [q.id, color]; }
}
const BOUGHT = { casa: (q) => (q.tipo === 'aluguel' ? 'Contrato assinado. A chave é a que emperra.' : 'A casa é sua. A primeira conta também.'), carro: () => 'É seu. O tanque veio cheio de propósito.', celular: () => 'Ligou de primeira.', roupa: () => 'Já está no corpo.' };
export function buy(c, kind, id, color = 0) {
  const q = LOJA[kind].find((k) => k.id === id), L = c.me.life, p = mine(c);
  if (!q || q.dada || owned(L, kind, id)) return { ok: false, message: 'Isso já é seu.' };
  const no = whyNot(c, kind, q), cost = kind === 'casa' && q.tipo === 'aluguel' ? q.mes : q.preco;
  if (no) return { ok: false, message: no };
  lanca(c, q.nome, -cost); own(c, kind, q, color);
  // Coisa nova anima, e anima mais quanto mais custou.
  p.morale = clamp(p.morale + clamp((Math.log(Math.max(10, q.preco)) / 2.302585092994046) * 1.6 - 3, 1, 9), 5, 99);
  if (kind === 'casa' || (kind === 'carro' && q.preco > 4e4)) tell(c, 'voce', kind === 'casa' ? `${p.name} de casa nova` : `${p.name} de carro novo`, kind === 'casa' ? `${q.nome}. ${q.desc}` : `Foi visto num ${q.nome}. ${q.desc}`);
  return { ok: true, message: `${q.nome}: ${BOUGHT[kind](q)}` };
}
const PAINT = (q) => Math.max(150, nice(q.preco * 0.03));
// Usar o que já é dele: morar, dirigir, ligar. Carro com cor nova passa pela pintura.
export function use(c, kind, id, color = null) {
  const L = c.me.life, q = LOJA[kind].find((k) => k.id === id);
  if (!q || !owned(L, kind, id)) return { ok: false, message: 'Isso ainda não é seu.' };
  if (kind === 'carro' && color != null && color !== L.cars[id]) { if (c.me.cash < PAINT(q)) return { ok: false, message: `A pintura custa ${money(PAINT(q))}.` }; lanca(c, `Pintura: ${q.nome}`, -PAINT(q)); }
  own(c, kind, q, color ?? (kind === 'carro' ? L.cars[id] : 0));
  return { ok: true, message: kind === 'casa' ? `Você agora mora em: ${q.nome}.` : `${q.nome}: em uso.` };
}
export const paintCost = (id) => PAINT(carro(id));
const resale = (kind, q) => (kind === 'casa' && q.tipo === 'compra' ? nice(q.preco * 0.85) : kind === 'carro' ? nice(q.preco * 0.6) : 0);
export function sell(c, kind, id) {
  const L = c.me.life, q = LOJA[kind].find((k) => k.id === id), v = q && owned(L, kind, id) ? resale(kind, q) : 0;
  if (!v) return { ok: false, message: 'Isso não se vende.' };
  if (kind === 'casa') { L.homes = L.homes.filter((k) => k !== id); if (L.home === id) L.home = L.homes[0] || 'pensao'; } else { delete L.cars[id]; if (L.car === id) L.car = Object.keys(L.cars)[0] || null; }
  lanca(c, `Venda: ${q.nome}`, v);
  return { ok: true, message: `${q.nome}: vendido por ${money(v)}.` };
}

// ---------- guarda-roupa ----------

// prova { parte, id }: o estilo como ficaria com essa peça no corpo.
export function closetView(c, prova = null) {
  const L = c.me.life, W = (k) => (k ? roupa(k).estilo : 0), e = styleOf(c) + (prova ? W(prova.id) - W(L.wear[prova.parte] && L.wear[prova.parte][0]) : 0);
  return { estilo: { value: e, label: styleLabel(e) }, partes: PARTES.map(([id, label]) => ({ id, label, now: L.wear[id] ? { id: L.wear[id][0], nome: roupa(L.wear[id][0]).nome, color: L.wear[id][1], cor: roupa(L.wear[id][0]).cores[L.wear[id][1]][0] } : null, items: ROUPAS.filter((q) => q.parte === id && L.closet.includes(q.id)) })) };
}
// id null: tira a peça (só acessório).
export function wear(c, parte, id, color = 0) {
  const L = c.me.life, q = id && roupa(id);
  if (id ? !q || q.parte !== parte || !L.closet.includes(id) || !q.cores[color] : ['cima', 'baixo', 'pe'].includes(parte)) return { ok: false, message: 'Não dá para vestir isso.' };
  L.wear[parte] = id ? [id, color] : null;
  return { ok: true };
}
// A roupa no formato do boneco (look.roupa). prova: peça experimentada por cima, sem comprar.
export function outfit(c, prova = null) { const W = { ...c.me.life.wear }; if (prova) W[prova.parte] = prova.id ? [prova.id, prova.color || 0] : null; return roupaDe(W); }

// ---------- barbearia ----------

const NAVALHA = { corte: 60, tom: 90, tinta: 180, barba: 35 };
// Quanto custa sair com esse visual ({ hair, beard }, de looks.js): só o que mudou.
export function barberBill(c, look) {
  const now = completeLook(mine(c).look), out = [];
  if (look.hair.style !== now.hair.style) out.push(['Corte', NAVALHA.corte]);
  if (look.hair.color !== now.hair.color) out.push(['Cor', NAVALHA[look.hair.color >= DYED ? 'tinta' : 'tom']]);
  if (look.beard.style !== now.beard.style || look.beard.color !== now.beard.color) out.push(['Barba', NAVALHA.barba]);
  const total = out.reduce((s, q) => s + q[1], 0);
  return { itens: out, total, why: !total ? 'Nada mudou no espelho.' : c.me.cash < total ? `Faltam ${money(total - c.me.cash)}.` : null };
}
export function barber(c, look) {
  const p = mine(c), b = barberBill(c, look);
  if (b.why) return { ok: false, message: b.why };
  lanca(c, 'Barbearia Navalha Mansa', -b.total); p.look = { ...p.look, hair: { ...look.hair }, beard: { ...look.beard } };
  return { ok: true, message: 'Navalha Mansa: ficou do jeito que você pediu. Quase.' };
}

// ---------- celular ----------

export function phoneView(c) {
  const L = c.me.life, q = celular(L.phone), T = L.thread, groups = {};
  for (const m of L.msgs) (groups[m.de] ||= []).push(m);
  const always = ['mae', 'duda', 'binho', 'nonato', ...('pensao' in L.seen ? ['capitao'] : []), 'agente', ...((T.vitrine || 0) >= 2 ? ['joia'] : [])];
  const people = [...new Set([...L.msgs.map((m) => m.de), ...always])].map((k) => {
    const list = groups[k] || [], last = list[0];
    return { id: k, nome: nameOf(c, k), sub: GENTE[k][1], bond: k in LACOS ? Math.round(L.bonds[k]) : null, forte: k in LACOS && L.bonds[k] >= FORTE, vantagem: POR_LACO[k] || null, unread: list.filter((m) => m.new).length, last: last ? { t: last.r || last.t, date: dateOf(last.y, Math.max(1, last.w), 0).short } : null };
  });
  return { ...q, people, unread: unread(c), chamados: waiting(c).length, fol: folLabel(L.fol) };
}
export const markRead = (c, de) => { for (const m of c.me.life.msgs) if (m.de === de) m.new = false; };
export function chatView(c, de) {
  const L = c.me.life;
  return { id: de, nome: nameOf(c, de), sub: GENTE[de][1], bond: de in LACOS ? Math.round(L.bonds[de]) : null, msgs: L.msgs.filter((m) => m.de === de).slice(0, 12).reverse().map((m) => ({ ...m, date: dateOf(m.y, m.w || 1, 0).short, lugar: m.cena && !(m.cena in L.seen) ? LUGARES.find((q) => q.id === sceneById(m.cena).lugar).id : null })) };
}
// Extrato e o que sai por mês, com ou sem ele olhar.
export function bankView(c) {
  const L = c.me.life, p = mine(c), bills = [...upkeep(c), ...Object.keys(c.me.hires).map((id) => ({ id, label: HIRES[id].label, mes: hireCost(c, id) }))];
  return { cash: c.me.cash, income: Math.round(p.wage * 0.9), bills, out: bills.reduce((s, b) => s + b.mes, 0), lines: L.bank.map((b) => ({ ...b, date: dateOf(b.y, b.w || 1, 0).short })) };
}
export function feedView(c) {
  const x = lifeContext(c), L = x.L, now = absWeek(c), r = rngFrom(hash(c.seed, now, 'feed')), v = { ...labels(c), joia: nameOf(c, 'joia'), eu: x.p.name, cidade: cityOf(c).nome, t: c.clubId, sponsor: SPONSORS[hash(c.seed, now) % SPONSORS.length] };
  const others = FEED.filter((q) => !q.quando || q.quando(x)), show = []; for (let i = 0; i < 3 && others.length; i++) show.push(others.splice(Math.floor(r() * others.length), 1)[0]);
  return {
    fol: folLabel(L.fol), delta: L.fol - L.folWas, week: folLabel(Math.abs(L.fol - L.folWas)), can: !!x.cel.alcance && L.posted !== now, why: !x.cel.alcance ? 'O Tijolão não abre a Resenha.' : L.posted === now ? 'Um post por semana. A Duda controla.' : null,
    options: Object.keys(POSTS).filter((k) => !POSTS[k].quando || POSTS[k].quando(x)).map((id) => ({ id, t: POSTS[id].t, d: POSTS[id].d, hints: hints(c, postFx(x, id), v) })), posts: L.posts.map((q) => ({ ...q, likes: folLabel(q.likes), date: dateOf(q.y, q.w, 0).short })), others: show.map((q) => ({ de: fill(q.de, v, false), t: fill(q.t, v, false) })),
  };
}
const postFx = (x, id) => (typeof POSTS[id].fx === 'function' ? POSTS[id].fx(x) : POSTS[id].fx);
export function post(c, id) {
  const x = lifeContext(c), L = x.L, q = POSTS[id], r = rngOf(c), v = voices(c, x);
  if (!q || !x.cel.alcance || L.posted === absWeek(c) || (q.quando && !q.quando(x))) return { ok: false, message: 'Hoje não dá para postar.' };
  L.posted = absWeek(c);
  const changes = applyFx(c, r, postFx(x, id), v, 'Resenha'), pool = COMENTARIOS.filter((k) => !k.so || k.so === id), coms = [];
  while (coms.length < 3) coms.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
  L.posts.unshift({ y: c.year, w: weekOf(c), id, t: fill(pick(r, q.legendas), v), likes: Math.max(9, Math.round(L.fol * real(r, 0.05, 0.13))), coms: coms.map((k) => [k.de, fill(k.t, v, false)]) });
  if (L.posts.length > 8) L.posts.length = 8;
  return { ok: true, post: L.posts[0], changes };
}
// Linha do tempo: capítulos com as cenas vividas, e em que pé está cada fio.
export function storyView(c) {
  const L = c.me.life, paths = pathsOf(c), w = waiting(c);
  return {
    chapter: capitulosDe(c)[L.chapter], chapters: capitulosDe(c).map((q, n) => ({ n, ...q, open: n <= L.chapter || L.story.some((s) => s.cap === n), scenes: L.story.filter((s) => s.cap === n).map((s) => ({ ...s, titulo: s.titulo || sceneById(s.id).titulo, date: s.w ? dateOf(s.y, s.w, 0).short : '' })) })),
    threads: Object.keys(FIOS).map((id) => { const total = CENAS_DOS_FIOS.filter((q) => q.fio === id).length, step = L.thread[id] || 0, call = w.find((q) => q.fio === id); return { id, ...FIOS[id], quem: nameOf(c, FIOS[id].com), step, total, call: call ? { id: call.id, titulo: call.titulo, lugar: call.lugar, onde: placeInfo(c, LUGARES.find((q) => q.id === call.lugar)).nome } : null, first: paths[0].id === id && paths[0].forca > 0 }; }),
  };
}

// ---------- resumo ----------

// O que as telas mostram o tempo todo.
export function lifeView(c) {
  const L = c.me.life, e = styleOf(c), h = casa(L.home), k = carro(L.car);
  return { free: L.free, home: h, car: k ? { ...k, color: L.cars[L.car] } : null, cars: Object.entries(L.cars).map(([id, color]) => ({ ...carro(id), color, use: id === L.car })), phone: celular(L.phone), licence: L.licence, estilo: { value: e, label: styleLabel(e) }, fol: folLabel(L.fol), unread: unread(c), waiting: waiting(c).map((s) => ({ id: s.id, titulo: s.titulo, lugar: s.lugar, nome: nameOf(c, s.chama[0]) })), chapter: capitulosDe(c)[L.chapter], paisagem: cityOf(c).paisagem, cidade: cityOf(c).nome, best: pathsOf(c)[0] };
}
// Como ficou a vida fora de campo, para a última página da carreira.
export const lifeRecap = (c) => { const L = c.me.life, k = carro(L.car); return { home: { id: L.home, nome: casa(L.home).nome }, car: k ? { id: k.id, nome: k.nome, cor: L.cars[k.id] } : null, cars: Object.keys(L.cars).length, fol: folLabel(L.fol), scenes: [Object.keys(L.seen).length, PRINCIPAL.length + CENAS_DOS_FIOS.length] }; };

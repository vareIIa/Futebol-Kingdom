// Terra batida: a fase antes do contrato. Dezesseis semanas de mural com três turnos cada uma:
// jogo no ginásio, no terrão e na rua, treino, bico e descanso. Rende atributo, experiência,
// dinheiro e fama; a fama traz um olheiro, e três anotações dele levam ao teste no clube.
// A economia está em docs/terra-batida.md; cartazes, feira e times, em data/bairro.js.
//
// c.me.rua (null fora da fase):
//   semana 1 a 16 · turnos [{ k, foco } ou null (descanso)] · olho [turno com olheiro] · pede
//   xp, nivel, pontos · fama · copa: próxima fase (0 a 3), 4 campeão, -1 eliminado
//   notas: as anotações do olheiro · gear: o que comprou · fichas por modalidade
//   feitos, res, antes: a semana em andamento · curva: a nota geral semana a semana
import { SEMANAS, TURNOS, GRUPOS, CARTAZES, DESCANSO, BICO, BICO_MAGRELA, FASES, TACA, FAMA, FEIRA, SEM_CALCADO, TIMES, FRASES } from '../data/bairro.js';
import { rngOf, rngFrom, hash, clamp, round, chance, int, pick } from './rng.js';
import { slotsOf, POS } from './positions.js';
import { makePlayer, refresh, cent, money, ageOf } from './players.js';
import { weekOf } from './calendar.js';
import { diffAttrs } from './growth.js';
import { nearestSlot, isSolo } from './match.js';
import { STYLES } from './lineup.js';
import { usualOf } from './volume.js';
import { jogoCurto, usualCurto, regraCurta, CURTO } from './quadra.js';
import { makeOffer, mesaDosDois } from './deals.js';
import { sceneStop } from './cenas.js';
import { mine, notaDoTeste, convida } from './player-mode.js';
import { buy } from './vida.js';
import { lanca } from './conta.js';
import { tell } from './news.js';
import { the, inThe, dec } from './text.js';
import { cada, eDupla, eVista, gente as pessoas, mundo, poeFila, quem } from './duo.js';

const TETO = 78;     // acima disso, só treino de clube
const PONTO = 1.4;   // o que um ponto de nível soma em cada atributo do grupo
const TITULAR = 15;  // fama para começar jogando no terrão
const CONHECIDO = 45, FALADO = 70; // fama que traz o olheiro, e a que o traz duas vezes por semana
const SONO = 14;     // fôlego que volta a cada turno
const KIND = { futsal: 'FUT', varzea: 'VAR', copa: 'CBR', pelada: 'PEL' }, DE = Object.fromEntries(Object.entries(KIND).map(([k, v]) => [v, k]));
export const custoDoNivel = (n) => 200 + 40 * (n - 1);
const nivelDaSemana = (R) => 50 + R.semana * 0.45;
const NUM = ['', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez'];
const palavra = (n, fem) => (fem && { 1: 'uma', 2: 'duas' }[n]) || NUM[n] || String(n);
const um = (c, lista, ...k) => lista[hash(c.seed, c.me.rua.semana, ...k) % lista.length];

// ---------- começo ----------

// Em dupla: o mural, o caderno, a Copa e o calendário são dos dois (cada um guarda a sua cópia, sempre
// igual); fama, dinheiro, nível, foco e chuteira são de cada um, e onde a fama abre porta vale a maior.
const famaDe = (c) => Math.max(...cada(c, (v) => v.me.rua.fama));
export function entraNaRua(c) { cada(c, (c) => chegaNaRua(c)); abreSemana(c); }
function chegaNaRua(c) {
  const p = mine(c), ficha = () => ({ j: 0, v: 0, g: 0, a: 0, d: 0, n: 0 });
  c.me.cash = 60;
  c.me.rua = {
    semana: 1, turnos: [null, null, null], olho: [0, 0, 0], pede: null, xp: 0, nivel: 1, pontos: 0, fama: 0, copa: 0, chave: sorteiaChave(c), notas: [], gear: [],
    fichas: { futsal: ficha(), varzea: ficha(), copa: ficha(), pelada: ficha() }, feitos: [], res: [], antes: null, curva: [p.ovr], cedo: 0, volta: 0, testes: 0, ajudou: 0,
  };
}
// Chegou no meio (chama, em flow.js): o que é dos dois já está como o outro deixou; o resto começa do zero.
const DO_MURAL = ['semana', 'olho', 'copa', 'chave', 'notas', 'cedo', 'volta', 'testes'];
export function juntaNaRua(c, dele) {
  chegaNaRua(c); novaSemana(c, rngOf(c), 0, 0);
  const R = c.me.rua, foco = melhorGrupo(mine(c)).id;
  for (const k of DO_MURAL) R[k] = JSON.parse(JSON.stringify(dele[k]));
  R.turnos = dele.turnos.map((q) => (q && q.foco ? { k: q.k, foco } : q && { ...q }));
}
// Os quatro da Copa saem do mais fraco ao mais forte: o Canela de Ferro espera na final.
function sorteiaChave(c) {
  const L = TIMES.onze.slice(1).map((t) => t.id), um = (lista, k) => lista[hash(c.seed, 'chave', k) % lista.length];
  return [um(L.slice(0, 3), 0), um(L.slice(3, 5), 1), um(L.slice(5, 7), 2), L[7]];
}
function abreSemana(c) {
  const M = mundo(c), r = rngOf(M), dia = int(r, 1, 2), fama = famaDe(M);
  cada(M, (c) => novaSemana(c, eDupla(c) ? rngOf(c) : r, dia, fama));
  poeFila(M, () => [{ auto: 'story', em: 'rua' }], { type: 'mural' });
}
function novaSemana(c, r, dia, fama) {
  const R = c.me.rua;
  Object.assign(R, { turnos: [null, null, null], feitos: [], res: [], antes: { ...mine(c).attrs } });
  R.olho = [0, 1, 2].map((t) => (t && (fama >= FALADO || (fama >= CONHECIDO && t === dia)) ? 1 : 0));
  const pode = Object.keys(PEDIDOS).filter((id) => PEDIDOS[id].serve(POS[mine(c).pos].role, mine(c).pos) && id !== R.pede);
  R.pede = pick(r, pode);
}

// ---------- o mural ----------

// Por que o cartaz não vale agora (null: vale).
function fechado(c, k) {
  const R = c.me.rua;
  if (k !== 'copa') return null;
  return R.copa < 0 ? 'Fora desta edição' : R.copa > 3 ? 'A taça já é sua' : famaDe(c) < CARTAZES.copa.abre ? `Convite com ${CARTAZES.copa.abre} de fama` : null;
}
const calcadoDe = (modo) => FEIRA.find((q) => q.falta && q.falta.em === modo) || null;
const daVez = (R, k) => (CARTAZES[k].dias.find((t) => !R.turnos[t]) ?? null);
export const mediaDe = (p, g) => (p.attrs[g.attrs[0]] + p.attrs[g.attrs[1]]) / 2;
const grupoDe = (id) => GRUPOS.find((g) => g.id === id);

// Marca um cartaz num turno (t: null escolhe o primeiro livre). k: null deixa o turno para descansar.
export function marcaTurno(c, k, { t = null, foco = null } = {}) {
  const R = c.me.rua, J = CARTAZES[k];
  if (k === null) { cada(c, (v) => { v.me.rua.turnos[t] = null; }); return { ok: true, t }; }
  const no = fechado(c, k);
  if (no) return { ok: false, message: `${J.nome}: ${no.toLowerCase()}.` };
  const em = t ?? daVez(R, k);
  if (em == null) return { ok: false, message: J.dias.length > 1 ? 'Os dias desse cartaz já estão ocupados.' : `${TURNOS[J.dias[0]].nome} já tem compromisso.` };
  if (!J.dias.includes(em)) return { ok: false, message: `${J.nome} é ${J.quando.toLowerCase()}.` };
  cada(c, (v) => {
    const T = v.me.rua.turnos, dele = eVista(c) && quem(v) !== quem(c); // o foco do outro é ele quem escolhe
    if (!(dele && T[em] && T[em].k === k)) T[em] = J.foco ? { k, foco: grupoDe(foco) && !dele ? foco : melhorGrupo(mine(v)).id } : { k };
  });
  return { ok: true, t: em };
}
// O grupo que mais pesa na posição dele e ainda tem para onde crescer.
export const melhorGrupo = (p) => GRUPOS.slice().sort((a, b) => peso(p, b) - peso(p, a))[0];
const peso = (p, g) => g.attrs.reduce((s, k) => s + (POS[p.pos].w[k] || 0) * folga(p, k), 0);
// Uma semana de bom senso: joga, treina e descansa quando a perna pede.
export function sugereSemana(c) {
  const R = c.me.rua, foco = melhorGrupo(mine(c)).id, dom = fechado(c, 'copa') ? 'varzea' : 'copa', plano = R.olho[1] ? ['treino', 'futsal', dom] : ['futsal', 'treino', dom];
  let e = Math.min(...cada(c, (v) => mine(v).energy));
  const T = plano.map((k, t) => {
    const descansa = e < 48 && !R.olho[t];
    e = clamp(descansa ? e + DESCANSO.rende : e - CARTAZES[k].cansa + SONO, 5, 100);
    return descansa ? null : k === 'treino' ? { k, foco } : { k };
  });
  cada(c, (v) => { v.me.rua.turnos = T.map((q) => (q && q.foco && v !== c ? { k: q.k, foco: melhorGrupo(mine(v)).id } : q && { ...q })); });
  return { ok: true };
}

const rivalDe = (c, k, t) => {
  const R = c.me.rua;
  if (k === 'copa') return TIMES.onze.find((x) => x.id === R.chave[clamp(R.copa, 0, 3)]);
  const L = TIMES[CARTAZES[k].campo[0]].slice(1), de = hash(c.seed, 'rival', k) % L.length;
  return L[(de + (k === 'futsal' ? R.semana * 2 + t : k === 'varzea' ? R.semana * 3 : R.semana + t)) % L.length];
};
function cartazView(c, k) {
  const R = c.me.rua, J = CARTAZES[k], p = mine(c), no = fechado(c, k), par = J.campo && calcadoDe(J.campo[0]), olho = J.olheiro && !no ? J.dias.find((t) => R.olho[t]) ?? null : null;
  const g = GRUPOS.map((q) => ({ id: q.id, nome: q.nome, v: J.ganha ? q.attrs.reduce((s, a) => s + (J.ganha[a] || 0), 0) : 0 })).filter((q) => q.v > 0).sort((a, b) => b.v - a.v);
  return {
    id: k, nome: J.nome, linhas: J.linhas, onde: J.onde, hora: J.hora, quando: k === 'copa' && !no ? FASES[R.copa].nome : J.quando, dias: J.dias, desc: J.desc, jogo: !!J.campo, foco: !!J.foco,
    xp: J.xp, paga: k === 'bico' && 'magrela' in c.me.life.cars ? [BICO_MAGRELA, 0] : J.paga, taca: k === 'copa' ? TACA : 0, fama: J.fama, cansa: J.cansa, ganha: g,
    aberto: !no, why: no, vaga: no ? null : daVez(R, k), marcados: R.turnos.map((q, t) => (q && q.k === k ? t : -1)).filter((t) => t >= 0), olho,
    pede: olho != null && R.notas.length < 3 ? pedidoView(c, k) : null, banco: J.campo && J.campo[0] === 'onze' && famaDe(c) < TITULAR ? TITULAR : 0,
    rivais: J.campo ? J.dias.map((t) => ({ t, id: rivalDe(c, k, t).id, nome: rivalDe(c, k, t).name })) : [], semPar: par && !R.gear.includes(par.id) ? { nome: par.nome, preco: par.preco, efeito: par.efeito } : null,
    ficha: R.fichas[k] ? fichaView(R.fichas[k]) : null, pos: p.pos,
  };
}
export const fichaView = (f) => ({ jogos: f.j, vitorias: f.v, gols: f.g, passes: f.a, dribles: f.d, media: f.j ? round(f.n / f.j, 1) : 0 });
const degrau = (fama) => FAMA.reduce((a, q) => (fama >= q.em ? q : a)), proximo = (fama) => FAMA.find((q) => q.em > fama) || null;
export function eu(c) {
  const R = c.me.rua, p = mine(c);
  return {
    semana: R.semana, semanas: SEMANAS, nivel: R.nivel, xp: Math.round(R.xp), custo: custoDoNivel(R.nivel), pontos: R.pontos, fama: Math.round(R.fama), degrau: degrau(R.fama).nome, proximo: proximo(R.fama),
    cash: c.me.cash, folego: Math.round(p.energy), ovr: p.ovr, grupos: GRUPOS.map((g) => ({ id: g.id, nome: g.nome, value: round(mediaDe(p, g), 1), was: round(R.antes ? (R.antes[g.attrs[0]] + R.antes[g.attrs[1]]) / 2 : mediaDe(p, g), 1) })),
    notas: R.notas.slice(0, 3), volta: R.volta > R.semana ? R.volta : 0, coracao: c.me.coracao, copa: R.copa, chave: R.chave.map((id, i) => ({ id, fase: FASES[i].nome })), gear: R.gear.slice(),
    fichas: Object.fromEntries(Object.entries(R.fichas).map(([k, f]) => [k, fichaView(f)])),
  };
}
export function muralView(c) {
  const R = c.me.rua;
  let e = mine(c).energy; // chega: o fôlego com que o plano o deixa em cada turno
  return {
    ...eu(c), cartazes: Object.keys(CARTAZES).map((k) => cartazView(c, k)), livre: DESCANSO.rende,
    turnos: TURNOS.map((q, t) => { const m = R.turnos[t], J = m && CARTAZES[m.k], chega = Math.round(e); e = clamp(J ? e - J.cansa + SONO : e + DESCANSO.rende, 5, 100); return { chega, t, nome: q.nome, hora: (J && J.kick) || null, k: m ? m.k : null, titulo: J ? J.nome : null, onde: J ? (m.foco ? grupoDe(m.foco).nome : J.campo ? `contra ${the(rivalDe(c, m.k, t).id)}` : J.onde) : null, foco: m ? m.foco || null : null, olho: !!(R.olho[t] && (!J || J.olheiro)) }; }),
    grupoSugerido: melhorGrupo(mine(c)).id,
  };
}

// Fecha o plano: cada jogo vira uma parada; o resto acontece sozinho no meio.
export function comecaSemana(c) {
  const R = c.me.rua, M = mundo(c);
  M.queue = R.turnos.map((q, t) => (q && CARTAZES[q.k].campo ? { type: 'rua-jogo', f: marcaJogo(c, q.k, t).i } : { auto: 'turno', t }));
  M.queue.push({ auto: 'fechaRua' });
}
// Jogo da fase: entra no calendário só até o apito. rd: a fase da Copa.
function marcaJogo(c, k, t) {
  const R = c.me.rua, f = { i: 5000 + R.semana * 10 + t, k: KIND[k], rd: k === 'copa' ? R.copa : 0, w: weekOf(c), d: TURNOS[t].dia, t, h: TIMES[CARTAZES[k].campo[0]][0].id, a: rivalDe(c, k, t).id, n: 1, s: null, g: [] };
  c.season.fx = c.season.fx.filter((x) => x.i !== f.i); c.season.fx.push(f);
  return f;
}

// ---------- quem vai a campo ----------

const BINHO_NO = { futsal: ['ATA', 'MEI'], golzinho: ['ATA', 'MEI'], onze: ['ATA', 'PE', 'PD', 'MEI', 'MC'] };
// Elenco sempre igual para a mesma carreira: o zagueiro que bateu em você na terceira semana é
// o mesmo da final. Só o nível acompanha o calendário.
function elenco(c, T, gente, nivel) {
  const r = rngFrom(hash(c.seed, 'bairro', T.id)), taken = new Set(['Binho', ...cada(c, (v) => mine(v).name)]);
  return gente.map((pos, i) => { const p = makePlayer(r, { id: `${T.id}${i}`, year: c.year, pos, ovr: nivel + (r() - 0.5) * 6 - (i > 10 ? 3 : 0), age: int(r, 18, 37), taken, talent: 0.3 }); p.num = i + 1; return p; });
}
// Sem o calçado certo para aquele chão, dois atributos caem.
function calcado(c, modo) {
  const p = mine(c), par = calcadoDe(modo);
  if (!par || c.me.rua.gear.includes(par.id)) return p;
  const attrs = { ...p.attrs };
  for (const k of par.falta.attrs) attrs[k] = Math.max(5, attrs[k] - SEM_CALCADO);
  return { ...p, attrs };
}
const FIXO = ['ZAG', 'VOL', 'LD', 'LE'], lugarCurto = (gente, pos) => gente.indexOf(pos === 'ATA' ? 'ATA' : FIXO.includes(pos) ? 'ZAG' : 'MEI');
function lado(c, f, i, modo, titular) {
  const R = c.me.rua, T = TIMES[modo].find((q) => q.id === (i ? f.a : f.h)), formation = T.formation, onze = modo === 'onze', base = nivelDaSemana(R);
  const gente = onze ? [...slotsOf(formation).map((s) => s.pos), 'GOL', 'ZAG', 'LD', 'VOL', 'MEI', 'PE', 'ATA'] : CURTO[modo].gente;
  const time = elenco(c, T, gente, base + (f.k === 'CBR' ? (i ? FASES[f.rd].forca : 1) : T.forca)), out = { id: T.id, tactics: { ...STYLES.equilibrado.tactics }, formation, captain: null };
  if (!i) {
    const n = onze ? 11 : gente.length, vagas = [], eles = cada(c, (v) => calcado(v, modo));
    for (const p of eles) { const at = onze ? nearestSlot(formation, p, (k) => vagas.includes(k)) : lugarCurto(gente, p.pos); vagas.push(vagas.includes(at) ? gente.findIndex((q, k) => q !== 'GOL' && k < n && !vagas.includes(k)) : at); }
    const livre = (k) => !vagas.includes(k) && k < n, b = BINHO_NO[modo].map((pos) => gente.findIndex((q, k) => q === pos && livre(k))).concat(gente.findIndex((q, k) => q !== 'GOL' && livre(k))).find((k) => k >= 0);
    Object.assign(time[b], { id: 'binho', name: 'Binho', first: 'Binho', last: '', nick: 'Binho' });
    if (titular) eles.forEach((p, i) => { time[vagas[i]] = p; }); else { time.push(...eles); out.enter = eles.map((p) => ({ id: p.id, min: 46 })); }
  }
  const n = onze ? 11 : gente.length;
  return Object.assign(out, { slots: time.slice(0, n), bench: time.slice(n) });
}
// O jogo da vez, no formato de matchday(). curto: o modo, quando não é onze contra onze.
export function ruaDay(c, f) {
  const k = DE[f.k], [modo, lugar, hora] = CARTAZES[k].campo, titular = modo !== 'onze' || famaDe(c) >= TITULAR, sides = [lado(c, f, 0, modo, titular), lado(c, f, 1, modo, true)];
  const why = modo === 'futsal' ? 'Cinco para cada lado. Não existe banco.' : modo === 'golzinho' ? `${eDupla(c) ? 'Vocês dois e o Binho' : 'Você, o Binho e mais um'}. Quem ganha fica.` : titular ? 'A camisa já tem dono. A lavagem também.' : `Sem nome no terrão, começa no banco. Titular com ${TITULAR} de fama.`;
  const papel = (me) => ({ status: titular ? 'titular' : 'banco', slot: titular ? sides[0].slots.findIndex((p) => p.id === me.id) : -1, minute: titular ? 0 : 46, why });
  return { f, sides, mine: 0, rua: k, curto: modo === 'onze' ? null : modo, campo: { modo, lugar, hora }, regra: modo === 'onze' ? null : regraCurta(modo, c.options.duration), role: papel(c.me), ...(eDupla(c) ? { roles: pessoas(c).map(papel) } : null) };
}
// Resultado do jogo curto. jogado: o relatório da partida em campo; sem ele, sai tudo na conta.
export const resultadoCurto = (c, day, jogado = null) => jogoCurto({ seed: hash(c.seed, c.year, day.f.i, 'jogo'), modo: day.curto, regra: day.regra, sides: day.sides.map((s) => s.slots), jogado });
// O que a tela de antes do jogo mostra além da ficha comum.
export function jogoView(c, day) {
  const k = day.rua, J = CARTAZES[k], par = calcadoDe(day.campo.modo);
  return {
    k, nome: J.nome, desc: J.desc, quando: `${TURNOS[day.f.t].nome}, ${J.kick}`, fase: k === 'copa' ? FASES[day.f.rd].nome : null, curto: !!day.curto, campo: { ...day.campo }, regra: day.regra, pede: pedidoDoJogo(c, day), notas: c.me.rua.notas.length,
    xp: J.xp, paga: J.paga, fama: J.fama, cansa: J.cansa, folego: Math.round(mine(c).energy), semPar: par && !c.me.rua.gear.includes(par.id) ? { nome: par.nome, efeito: par.efeito } : null,
  };
}

// ---------- o caderno do olheiro ----------

const roubou = (q) => q.tackles + q.interceptions;
// serve(setor, posição) · n(u): a meta, a partir do que é normal para a função naquele jogo ·
// u.curto: 0 no campo grande; na quadra, quantas vezes quatro minutos a partida dura ·
// diz: o que ele quer ver · meta: como se cumpre · anota: o que fica escrito, na primeira vez e na seguinte.
const PEDIDOS = {
  decidir: { serve: (s) => s !== 'DF', n: (u) => (u.curto ? Math.round(2 * u.curto) : 1), diz: 'ver você decidir', meta: (n) => `Participe de ${palavra(n)} ${n === 1 ? 'gol' : 'gols'} ou crie ${palavra(n + 1, true)} chances`, anota: ['Decidiu quando o jogo pedia', 'Decidiu de novo, sem pedir licença'], ok: (q, n) => q.goals + q.assists >= n || q.keyPasses > n },
  roubar: { serve: () => true, n: (u) => Math.max(1, Math.round((u('tackles') + u('interceptions')) * (u.curto ? 0.85 : 0.75))), diz: 'ver você sem a bola', meta: (n) => `Recupere ${palavra(n, true)} ${n === 1 ? 'bola' : 'bolas'}`, anota: ['Correu atrás do que não era dele', 'Tomou a bola e saiu jogando'], ok: (q, n) => roubou(q) >= n },
  cabeca: { serve: () => true, n: (u) => (u.curto ? 6.8 : 6.5), diz: 'ver cabeça no lugar', meta: (n, curto) => (curto ? `Tire nota ${dec(n)}` : `Nota ${dec(n)} e nenhum cartão`), anota: ['Apanhou e não reclamou', 'Levou pontapé e pediu a bola'], ok: (q, n) => q.rating >= n && !q.yellow && !q.red },
  driblar: { serve: (s, pos) => s === 'FW' || pos === 'MEI', n: (u) => Math.max(1, Math.round(u('dribbles') * (u.curto ? 1.1 : 0.9))), diz: 'ver drible para a frente', meta: (n) => `Acerte ${palavra(n)} ${n === 1 ? 'drible' : 'dribles'}`, anota: ['Partiu para cima', 'Driblou para a frente, sem enfeite'], ok: (q, n) => q.dribbles >= n },
  fechar: { serve: (s) => s === 'DF', n: (u) => (u.curto ? Math.round(3 * u.curto) : u.longa ? 2 : 1), diz: 'ver a porta fechada', meta: (n) => `Sofra no máximo ${palavra(n)} ${n === 1 ? 'gol' : 'gols'}`, anota: ['Fechou a porta e guardou a chave', 'Por ali não passou ninguém'], ok: (q, n) => q.conceded <= n },
};
function metaDe(c, k) {
  const p = mine(c), modo = CARTAZES[k].campo[0], parte = famaDe(c) < TITULAR ? 44 / 90 : 1, vezes = modo === 'onze' ? 0 : regraCurta(modo, c.options.duration).tempo / 240;
  const u = (key) => (vezes ? usualCurto(modo, key, p.pos) * vezes : usualOf(key, p.pos, c.options.duration, isSolo(c)) * parte);
  u.curto = vezes; u.longa = c.options.duration > 480;
  return PEDIDOS[c.me.rua.pede].n(u);
}
const pedidoView = (c, k) => { const q = PEDIDOS[c.me.rua.pede]; return { id: c.me.rua.pede, diz: q.diz, meta: q.meta(metaDe(c, k), CARTAZES[k].campo[0] !== 'onze') }; };
// O que o olheiro espera do jogo da vez, ou null se ele não vem.
export const pedidoDoJogo = (c, day) => (CARTAZES[day.rua].olheiro && c.me.rua.olho[day.f.t] && c.me.rua.notas.length < 3 ? pedidoView(c, day.rua) : null);

// ---------- depois de cada turno ----------

const folga = (p, k) => clamp((TETO - p.attrs[k]) / 16, 0.15, 1);
function cresce(p, ganha, k) {
  for (const a in ganha) p.attrs[a] = cent(p.attrs[a] + ganha[a] * k * folga(p, a));
  refresh(p);
}
// A frase do resultado, entre as que cabem naquele placar.
const frasesDe = (k, res, [a, b]) => FRASES[k][res].filter((q) => !Array.isArray(q) || q[1](a, b)).map((q) => (Array.isArray(q) ? q[0] : q));
// Repetir a mesma coisa na semana rende menos.
const repete = (R, k) => { const q = R.feitos.includes(k) ? 0.7 : 1; R.feitos.push(k); return q; };
const PANCADA = { futsal: 0.12, golzinho: 0.08, onze: 0.24 };

// Aplica o resultado do jogo da vez. Devolve o que a tela de depois do jogo mostra.
export function fechaJogo(c, day, rep) {
  const r = rngOf(c), me = c.me, R = me.rua, L = me.life, p = mine(c), k = day.rua, J = CARTAZES[k], f = day.f, q = rep.players[0].find((x) => x.id === p.id), nota = q.rating;
  const saldo = rep.score[0] - rep.score[1], venceu = saldo > 0 || !!(rep.pens && rep.pens[0] > rep.pens[1]), res = venceu ? 'V' : saldo < 0 || rep.pens ? 'D' : 'E', antes = { ...p.attrs }, pede = pedidoDoJogo(c, day), meta = pede && metaDe(c, k);
  const out = { t: f.t, k, nome: J.nome, rival: f.a, placar: rep.score.slice(), pens: rep.pens || null, res, nota, gols: q.goals, passes: q.assists, dribles: q.dribbles, minutos: q.minutes, fase: k === 'copa' ? FASES[f.rd].nome : null, frase: um(c, frasesDe(k, res, rep.score), k, f.t) };
  cresce(p, J.ganha, clamp((nota - 4) / 2.5, 0.5, 1.5) * repete(R, k));
  out.sobe = diffAttrs(antes, p.attrs).slice(0, 4);
  out.xp = Math.round(J.xp + Math.max(0, (nota - 6) * 30)); R.xp += out.xp;
  out.paga = J.paga[0] + (venceu ? J.paga[1] : 0);
  if (out.paga) lanca(c, `${J.nome}: ${J.paga[0] ? 'cachê' : 'prêmio da fase'}`, out.paga);
  const fama = J.fama + (nota - 6.5) * 1.6, era = R.fama;
  R.fama = round(clamp(R.fama + fama * (fama > 0 && L.phone !== 'tijolao' ? 1.2 : 1), 0, 100), 1);
  // Uma pancada custa fôlego, não semana de molho: dois meses de maca aos dezessete não têm graça.
  out.pancada = chance(r, PANCADA[J.campo[0]] * (R.gear.includes('caneleira') ? 0.5 : 1)) ? 10 : 0;
  p.energy = clamp(p.energy - J.cansa * (q.minutes < 60 && !day.curto ? 0.6 : 1) + SONO - out.pancada, 5, 100);
  p.form = round(p.form * 0.8 + nota * 0.2, 2); p.morale = round(clamp(p.morale + { V: 2, E: 0.5, D: -1.5 }[res] + (nota - 6.4) * 1.2, 5, 99), 1);
  L.fol += Math.round((3 + R.fama * 0.3) * clamp(nota - 5, 0, 4) * (L.phone === 'tijolao' ? 1 : 2));
  L.bonds.binho = clamp(L.bonds.binho + 0.5, 0, 100);
  const F = R.fichas[k]; F.j++; F.g += q.goals; F.a += q.assists; F.d += q.dribbles; F.v += venceu ? 1 : 0; F.n = round(F.n + nota, 1);
  if (pede) {
    out.pede = { ...pede, cumpriu: PEDIDOS[pede.id].ok(q, meta) }; out.anotou = out.pede.cumpriu || nota >= 7.5;
    if (out.anotou) { const l = out.pede.cumpriu ? PEDIDOS[pede.id].anota : ['Fez outra coisa, e fez melhor']; const nota3 = { s: R.semana, k, nota, rival: f.a, t: l[R.notas.filter((q) => l.includes(q.t)).length % l.length] }; cada(c, (v) => { v.me.rua.notas.push({ ...nota3 }); if (v.me.rua.notas.length === 3) tell(v, 'voce', 'Três anotações', 'O homem do boné fechou o caderno e pediu um telefone.'); }); }
  }
  if (k === 'copa') {
    R.copa = venceu ? R.copa + 1 : -1;
    if (R.copa === 4) { R.fama = 100; lanca(c, 'Taça da Copa do Bairro', TACA); out.campeao = true; out.paga += TACA; me.titles.push({ year: c.year, id: 'CBR', label: 'Copa do Bairro', club: 'Unidos do Bairro Novo' }); if (quem(c) < 1) tell(c, 'premio', 'Unidos do Bairro Novo, campeões da Copa do Bairro', 'A taça não coube na estante. Ficou em cima da geladeira da dona Nair.'); }
  }
  out.fama = [Math.round(era), Math.round(R.fama)];
  c.season.fx = c.season.fx.filter((x) => x !== f);
  R.res.push(out);
  return { ...out, xpAgora: Math.round(R.xp), custo: custoDoNivel(R.nivel), notas: R.notas.length, folego: Math.round(p.energy), cash: me.cash };
}
// Treino, bico e descanso: acontecem sem parar a semana.
export function turnoSozinho(c, t) {
  const R = c.me.rua, m = R.turnos[t], p = mine(c), L = c.me.life;
  if (!m) { p.energy = clamp(p.energy + DESCANSO.rende, 5, 100); p.morale = clamp(p.morale + 1, 5, 99); R.res.push({ t, k: null, nome: DESCANSO.nome, frase: um(c, DESCANSO.frases, t), folego: DESCANSO.rende }); return; }
  const J = CARTAZES[m.k], out = { t, k: m.k, nome: J.nome, xp: J.xp, paga: 0 };
  p.energy = clamp(p.energy - J.cansa + SONO, 5, 100); R.xp += J.xp;
  if (m.k === 'treino') {
    const g = grupoDe(m.foco), antes = { ...p.attrs };
    cresce(p, Object.fromEntries(g.attrs.map((a) => [a, J.foco])), repete(R, `treino ${g.id}`));
    Object.assign(out, { foco: g.nome, frase: g.treino, sobe: diffAttrs(antes, p.attrs) }); L.bonds.nonato = clamp(L.bonds.nonato + 1.5, 0, 100);
  } else { out.paga = 'magrela' in L.cars ? BICO_MAGRELA : J.paga[0]; out.frase = um(c, BICO, t); lanca(c, 'Entregas da feira', out.paga); }
  R.res.push(out);
}
export function fechaSemana(c) {
  const R = c.me.rua;
  for (R.subiu = 0; R.xp >= custoDoNivel(R.nivel); R.subiu++) { R.xp -= custoDoNivel(R.nivel); R.nivel++; R.pontos++; }
  R.curva.push(mine(c).ovr);
}
export const placarView = (c) => { const R = c.me.rua; return { ...eu(c), linhas: R.res.map((x) => ({ ...x, dia: TURNOS[x.t].nome })), subiu: R.subiu, adiante: adiante(c) }; };
export function gastaPonto(c, id) {
  const R = c.me.rua, g = grupoDe(id), p = mine(c);
  if (!R || !g) return { ok: false, message: 'Esse ponto não existe.' };
  if (R.pontos < 1) return { ok: false, message: 'Sem pontos para gastar. Suba de nível.' };
  const antes = { ...p.attrs };
  R.pontos--; cresce(p, Object.fromEntries(g.attrs.map((a) => [a, PONTO])), 1);
  return { ok: true, sobe: diffAttrs(antes, p.attrs) };
}

// ---------- para onde vai a fase ----------

// O que vem depois do resumo da semana: 'teste', 'cedo', 'peneira' ou 'mural'.
function adiante(c) {
  const R = c.me.rua;
  if (R.notas.length >= 3 && R.semana >= R.volta) return 'teste';
  if (R.semana >= SEMANAS) return 'peneira';
  return famaDe(c) >= FALADO && !R.cedo ? 'cedo' : 'mural';
}
export function proximaSemana(c) {
  const R = c.me.rua, para = adiante(c);
  if (para === 'teste') { chamaParaOTeste(c); return; }
  if (para === 'peneira') { vaiAPeneira(c); return; }
  if (para === 'cedo') {
    cada(c, (v) => { v.me.rua.cedo = 1; v.me.offers = []; });
    convida(c, rngOf(c), [[56, 'titular']], 1);
    c.me.offers[0].years = c.me.offers[0].base.years = 2;
    if (eDupla(c)) mesaDosDois(c);
    poeFila(c, (c) => novas(c, 'cartao'), { type: 'offers', reason: 'cedo' });
    return;
  }
  cada(c, (v) => { v.me.rua.semana++; }); abreSemana(c);
}
// Sem fechar com ninguém agora: a semana seguinte abre o mural de novo.
export const podeEsperar = (c, reason) => !!c.me.rua && (reason === 'cedo' || reason === 'teste') && c.me.rua.semana < SEMANAS;
export function espera(c) { cada(c, (v) => { v.me.offers = []; v.me.rua.semana++; }); abreSemana(c); }
const novas = (c, ...ids) => ids.filter((id) => !(id in c.me.life.seen)).map((id) => sceneStop(c, id));
// O telefone da padaria tocou: segunda-feira, no clube do homem do boné, contra o time de baixo.
function chamaParaOTeste(c) {
  const R = c.me.rua, f = { i: 6000 + R.testes, k: 'TRY', rd: 1, w: weekOf(c) + 1, d: 0, h: 'coletes', a: `base:${c.me.coracao}`, n: 1, s: null, g: [] };
  c.season.fx.push(f); cada(c, (v) => { v.me.rua.testes++; mine(v).energy = 100; });
  poeFila(c, (c) => novas(c, 'telefone', 'cafe', 'portao', 'onibus'), { type: 'tryout', f: f.i });
}
// Largar o mural (ou chegar ao fim dele sem chamado): a peneira aberta, no campinho.
export function vaiAPeneira(c) {
  const f = c.season.fx.find((x) => x.k === 'TRY' && x.a === 'aspirantes');
  cada(c, (v) => { mine(v).energy = 100; });
  poeFila(c, (c) => novas(c, 'cafe', 'portao', 'onibus'), { type: 'tryout', f: f.i });
}
const GRAU = [
  ['A grama pesou', 'Campo liso demais para quem aprendeu no terrão. O homem do boné fechou o caderno sem riscar nada.'],
  ['Fez o seu', '“Volto no meio do ano.” O homem do boné não costuma prometer.'],
  ['Chamou atenção', 'O técnico da base perguntou o seu nome duas vezes. Na segunda, anotou.'],
  ['Acabou com o teste', 'Antes do apito final, o homem do boné já tinha guardado o caderno. Não precisava mais dele.'],
];
// O que as três anotações já valem no teste: cada uma, de 4 a 12 pontos, pela nota daquele jogo.
export const pontosDoCaderno = (c) => (c.me.rua ? c.me.rua.notas.slice(0, 3).reduce((s, q) => s + Math.round(clamp((q.nota - 5.6) * 6, 4, 12)), 0) : 0);
// Depois do teste no clube do olheiro: quem vem à mesa. O time do coração só entra se você convenceu.
export function fimDoTeste(c, q, objectives) {
  const r = rngOf(c), me = c.me, R = me.rua, p = mine(c), caderno = pontosDoCaderno(c), { points, level } = notaDoTeste(q, objectives, caderno), casa = me.coracao, used = [casa];
  me.tryout = { points, level, label: GRAU[level][0], text: GRAU[level][1], rating: q.rating, goals: q.goals, assists: q.assists, club: casa, caderno };
  me.offers = [];
  if (level >= 2) { const o = makeOffer(c, r, casa, 'primeiro', { role: level === 3 ? 'rodizio' : 'promessa', sweet: 1 + level * 0.05 }); o.years = o.base.years = 3; me.offers.push(o); }
  convida(c, r, [[[54, 'rodizio']], [[64, 'rodizio'], [55, 'titular']], [[66, 'rodizio'], [58, 'titular']], [[84, 'promessa'], [67, 'titular']]][level], 1 + level * 0.05, used);
  for (const o of me.offers.slice(level >= 2 ? 1 : 0)) o.years = o.base.years = 2;
  if (level === 1) me.volto = { club: casa, ovr: p.ovr };
  R.volta = R.semana + 3; // quem recusa tudo, ou não convence, espera três semanas pelo próximo chamado
  p.energy = 100;
  tell(c, 'voce', `Teste ${inThe(casa)}: ${GRAU[level][0].toLowerCase()}`, GRAU[level][1]);
  return me.tryout;
}
// Assinou: a fase vira uma página da história dele.
export function largaRua(c) {
  const R = c.me.rua, p = mine(c);
  const F = Object.values(R.fichas), soma = (k) => round(F.reduce((s, f) => s + f[k], 0), 1), apps = soma('j');
  c.me.base = { year: c.year, age: ageOf(p, c.year), apps, goals: soma('g'), assists: soma('a'), avg: apps ? round(soma('n') / apps, 2) : 0, ovr: p.ovr, copa: R.copa === 4 };
  c.me.curve = [[c.year, 0, p.ovr]];
  c.season.fx = c.season.fx.filter((f) => f.k !== 'TRY');
  c.me.fans = round(clamp(c.me.fans + R.fama * 0.06, 0, 100), 1); // o bairro vai junto na mala
  c.me.rua = null; p.energy = 100;
}

// ---------- a feira ----------

export function feiraView(c) {
  const R = c.me.rua, L = c.me.life;
  return FEIRA.map((q) => {
    const tem = q.bem ? (q.bem[0] === 'carro' ? q.bem[1] in L.cars : L.phones.includes(q.bem[1])) : R.gear.includes(q.id), ja = q.toda && R.ajudou === R.semana;
    return { id: q.id, nome: q.nome, preco: q.preco, efeito: q.efeito, desc: q.desc, tem, can: !tem && !ja && c.me.cash >= q.preco, why: tem ? 'Já é seu' : ja ? 'Esta semana já foi' : c.me.cash < q.preco ? `Faltam ${money(q.preco - c.me.cash)}` : null };
  });
}
export function compraNaFeira(c, id) {
  const R = c.me.rua, q = FEIRA.find((x) => x.id === id), v = R && feiraView(c).find((x) => x.id === id);
  if (!v || !v.can) return { ok: false, message: v ? `${v.why}.` : 'A feira já desmontou a barraca.' };
  if (q.bem) return buy(c, q.bem[0], q.bem[1], 0);
  lanca(c, q.nome, -q.preco);
  if (q.toda) { R.ajudou = R.semana; c.me.life.bonds.mae = clamp(c.me.life.bonds.mae + 4, 0, 100); mine(c).morale = clamp(mine(c).morale + 3, 5, 99); return { ok: true, message: 'Ela não disse nada. O bolo de sábado disse.' }; }
  R.gear.push(q.id);
  return { ok: true, message: `${q.nome}: seu.` };
}

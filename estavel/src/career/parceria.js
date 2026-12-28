// A dupla ligada: as duas máquinas têm o mundo inteiro (duo.js) e fazem a mesma conta. Só a escolha
// viaja: uma ordem com nome e argumentos, numerada pelo dono da sala. Contrato: docs/multiplayer.md, seção 8.
//
//   P = new Parceria({ elo, eu, M, pend })   eu: 0 (dono) ou 1 · M: o mundo salvo (null: recebe o do outro)
//   P.c · P.dele        a minha vista e a do outro (só para ler); null até haver mundo
//   P.estado            'ligando' | 'junto' | 'caiu' | 'outra' (o mundo do outro é de outra carreira) | 'fechada'
//   P.onestado = (estado) => {}
//   P.onmuda = (ordem, saida) => {}   ordem do outro { n, f, a }; saida: o que ela devolveu para mim, se
//                       a parada era dos dois. ordem null: o estado inteiro foi trocado. A minha não
//                       passa aqui: quem chamou já recebeu a resposta
//   P.diz({ onde, … }) · P.presenca · P.onpresenca
//   P.vota(assunto, valor) · P.votos[assunto] = [meu, dele] · P.onvoto(assunto) · P.onacordo(assunto, valor)
//   P.prende() / P.solta()   pega e larga o elo: a partida e o lobby usam o mesmo canal
//   P.fecha()           larga tudo e avisa o outro, que passa a 'caiu' na hora
//
// Recados, na chave c: 'ola' (onde estou) · 'bem' (o que falta) · 'e' (o estado inteiro) · 'quero' (mande
// o seu) · 'o' (ordem numerada) · 'p' (pedido do convidado) · 'd' (presença) · 'v' (voto) · 'a' (acordo) · 'tchau' (saí).
//
// O convidado faz a sua ordem na hora e pede ao dono. Se a do dono chegou no meio, volta ao último
// estado certo, aplica a dele e refaz as suas por cima. M.duo.n é a última ordem do dono; M.duo.i, o
// último pedido do convidado que entrou: é o que impede um pedido de valer duas vezes.
import { limpa, TETO } from '../rede/limpa.js';
import { TEAM_DB } from '../data/teams.js';
import { DIFFICULTY } from '../config.js';
import * as flow from './flow.js';
import * as vida from './vida.js';
import * as pessoal from './player-mode.js';
import * as deals from './deals.js';
import { compraNaFeira, gastaPonto } from './rua.js';
import { skipTo, autoStep } from './auto.js';
import { rngOf } from './rng.js';
import { clubesDaqui, eVista, levaClubes, mundo, outro, quem, suporte, suporteDe, trocaMundo, vesteClubes, vista } from './duo.js';

// ---------- o que pode viajar ----------

// Conferência dos argumentos: cada um devolve se o valor serve.
const T = (v) => typeof v === 'string' && v.length <= 40, N = (v) => Number.isFinite(v), I = (v) => Number.isInteger(v) && v >= 0 && v < 1e6, B = (v) => typeof v === 'boolean';
const ou = (f) => (v) => v == null || f(v);
const eObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const O = (campos) => (v) => eObj(v) && Object.keys(v).every((k) => Object.hasOwn(campos, k) && ou(campos[k])(v[k]));
const L = (f, max) => (v) => Array.isArray(v) && v.length <= max && v.every(f);
const simples = (v) => v === null || N(v) || B(v) || (typeof v === 'string' && v.length <= 80);
const FOLHA = ['minutes', 'rating', 'shots', 'onTarget', 'passes', 'passesOk', 'keyPasses', 'tackles', 'interceptions', 'dribbles', 'saves', 'goals', 'assists', 'fouls', 'yellow', 'red', 'conceded'];
const linha = (q) => eObj(q) && T(q.id) && Object.values(q).every(simples) && FOLHA.every((k) => (N(q[k]) && q[k] >= 0 && q[k] <= 1000) || B(q[k]));
const gol = (v) => Number.isInteger(v) && v >= 0 && v <= 99;
const relato = (r) => eObj(r) && L(gol, 2)(r.score) && r.score.length === 2 && ou((v) => N(v) && v >= 0 && v <= 130)(r.minute) && ou(N)(r.duration) && ou((v) => N(v) && v >= 0 && v <= 7200)(r.segundos) && ou(L(L(simples, 3), 20))(r.stats) && eObj(r.context) && Object.values(r.context).every(simples)
  && L(L(linha, 30), 2)(r.players) && r.players.length === 2 && ou(L((e) => eObj(e) && [0, 1].includes(e.team) && Object.values(e).every((v) => simples(v) || L(simples, 4)(v)), 600))(r.events);
const pelo = (v) => eObj(v) && Object.keys(v).length < 9 && Object.values(v).every(simples);

// As ordens: [função, conferência dos argumentos]. DOIS: mexe com o dia dos dois, e não anda com um fora.
const DOIS = new Set(['simulateMatch', 'resolveSemana', 'autoStep']);
export const ACOES = {
  advance: [flow.advance], naoTerminei: [flow.naoTerminei], choose: [flow.choose, I], playScene: [flow.playScene, I], answerRetire: [flow.answerRetire, ou(B)], junto: [flow.junto, T, ou(I)],
  playGame: [flow.playGame, ou(O({ pos: (v) => I(v) && v >= 1 && v <= 6, melhor: I, rival: T, volta: O({ hz: N, d: L(N, 6000) }), ok: B, toques: I, manobras: I, desistiu: B }))],
  applyMatch: [flow.applyMatch, relato], simulateMatch: [flow.simulateMatch, ou(I)], skipTo: [skipTo, T], autoStep: [autoStep],
  setOptions: [setOptions, O({ difficulty: T, duration: N, scenes: T, control: T })],
  setTraining: [pessoal.setTraining, O({ focus: T, intensity: T })], askChance: [pessoal.askChance], setHire: [pessoal.setHire, T, ou(B)], buyAsset: [pessoal.buyAsset, T], claimMark: [pessoal.claimMark, T],
  signOffer: [flow.signOffer, T], declineOffer: [flow.declineOffer, T], askRenewal: [(c) => deals.askRenewal(c, rngOf(c))], askOut: [deals.askOut, ou(T)],
  negotiate: [deals.negotiate, T, O({ wage: N, years: N, luvas: N, bonus: N, release: N, role: T })],
  doAct: [vida.doAct, T, ou(I)], visit: [vida.visit, T], buy: [vida.buy, T, T, ou(I)], use: [vida.use, T, T, ou(I)], sell: [vida.sell, T, T], wear: [vida.wear, T, ou(T), ou(I)], barber: [vida.barber, O({ hair: pelo, beard: pelo })],
  markRead: [vida.markRead, T], reply: [vida.reply, I, I], post: [vida.post, T],
  marcaNoMural: [flow.marcaNoMural, ou(T), ou(O({ t: I, foco: T }))], sugereNoMural: [flow.sugereNoMural], tocaSemana: [flow.tocaSemana], resolveSemana: [flow.resolveSemana], viraSemana: [flow.viraSemana], largaMural: [flow.largaMural],
  esperaProposta: [flow.esperaProposta], compraNaFeira: [compraNaFeira, T], gastaPonto: [gastaPonto, T],
};
const NADA = 'nada'; // o pedido que não passou na conferência ocupa o lugar dele, sem fazer nada
function confere(f, a) {
  if (f === NADA) return [];
  if (typeof f !== 'string' || !Object.hasOwn(ACOES, f) || !Array.isArray(a)) return null;
  const regra = ACOES[f].slice(1);
  return a.length <= regra.length && regra.every((ok, k) => (k < a.length ? ok(a[k]) : ou(ok)(undefined))) ? a : null;
}
// Dificuldade, duração e cenas (as da carreira de um também passam por aqui).
export function setOptions(c, o) {
  if (o.difficulty && DIFFICULTY[o.difficulty]) c.options.difficulty = o.difficulty;
  if (o.duration) c.options.duration = Math.max(120, Math.min(1200, Math.round(o.duration)));
  if ((o.control === 'jogador' || o.control === 'time') && !eVista(c)) c.options.control = o.control;
  if (o.scenes === 'completas' || o.scenes === 'resumo') c.options.scenes = o.scenes;
  return { ...c.options };
}

// A porta das telas: a mesma chamada de sempre. Numa vista ligada, vira ordem.
export const acoes = Object.fromEntries(Object.entries(ACOES).map(([nome, [f]]) => [nome, (c, ...a) => {
  const P = eVista(c) ? suporteDe(c).P : null;
  return P ? P.faz(c, nome, a) : paraMim(f(c, ...a), c);
}]));
// Fechar o acompanhamento ao vivo é o mesmo que simular: a conta já é a mesma nas duas máquinas.
export function closeLive(c, live) {
  const P = eVista(c) ? suporteDe(c).P : null;
  if (!P) return paraMim(flow.closeLive(c, live), c);
  live.done = true;
  return P.faz(c, 'simulateMatch', [live.day.f.i]);
}
// O que uma parada dos dois fez com quem pergunta.
function paraMim(out, c) {
  if (!out || !out.cada || !eVista(c)) return out;
  const { cada, ...comum } = out;
  return { ...comum, ...cada[quem(c)] };
}

// ---------- resumo e estado inteiro ----------

const fnv = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36); };
const inteiro = (json) => `m${json.length.toString(36)}.${fnv(json)}`;
// A cada ordem, só o que uma pessoa muda sozinha; quando o mundo anda, tudo.
const curto = (M, i) => `p${fnv(JSON.stringify([M.duo, M.rng, M.nextId, M.year, M.week, M.queue, M.news.length, M.gente.map((g) => [g.rng, g.me.cash, g.me.trust, g.me.fans, g.me.offers.length]), M.gente[i], M.players[M.gente[i].me.id]]))}`;
const relogioDe = (M) => `${M.year}.${M.week}.${M.rng}`;

async function atravessa(bytes, fluxo, teto = Infinity) {
  const le = new Blob([bytes]).stream().pipeThrough(fluxo).getReader(), partes = [];
  let n = 0;
  for (;;) {
    const { done, value } = await le.read();
    if (done) break;
    if ((n += value.length) > teto) { le.cancel(); throw new Error('estado grande demais'); }
    partes.push(value);
  }
  const out = new Uint8Array(n); let k = 0;
  for (const p of partes) { out.set(p, k); k += p.length; }
  return out;
}
const PEDACO = 3000; // bytes: 4000 letras, o maior texto que a limpeza deixa passar
export async function empacota(json) {
  const b = await atravessa(new TextEncoder().encode(json), new CompressionStream('deflate-raw')), out = [];
  for (let i = 0; i < b.length; i += PEDACO) out.push(btoa(String.fromCharCode(...b.subarray(i, i + PEDACO))));
  return out;
}
export async function abrePacote(partes) {
  const b = Uint8Array.from(partes.map(atob).join(''), (q) => q.charCodeAt(0));
  return new TextDecoder().decode(await atravessa(b, new DecompressionStream('deflate-raw'), TETO.letras));
}
// Chegou de fora: tem de parecer um mundo de dupla antes de valer.
export function mundoBom(M) {
  return eObj(M) && M.v === flow.VERSION && M.mode === 'player' && eObj(M.duo) && N(M.duo.id) && I(M.duo.n) && I(M.duo.i) && eObj(M.players) && eObj(M.clubs) && TEAM_DB.every((t) => eObj(M.clubs[t.id])) && eObj(M.season) && eObj(M.options)
    && Array.isArray(M.queue) && Array.isArray(M.news) && Array.isArray(M.gente) && M.gente.length === 2 && M.gente.every((g) => eObj(g) && eObj(g.me) && eObj(M.players[g.me.id]) && N(g.rng));
}

// ---------- a parceria ----------

const GUARDA = 240; // ordens que o dono lembra, para quem voltar pedir só o que falta
const FORA = 'Falta o outro: essa parada é dos dois.';

export class Parceria {
  constructor({ elo, eu, M = null, pend = [] }) {
    Object.assign(this, { elo, eu, estado: 'ligando', D: null, c: null, dele: null, presenca: null, votos: {} });
    this.onestado = () => {}; this.onmuda = () => {}; this.onpresenca = () => {}; this.onvoto = () => {}; this.onacordo = () => {};
    this.log = [];        // dono: ordens já numeradas · convidado: vazio
    this.pend = [];       // convidado: pedidos feitos aqui e ainda sem número, { i, f, a }
    this.certo = null;    // convidado, só com pedido pendente: { json, log } o último estado certo e o que entrou depois
    this.ultimo = null;   // resumo que veio com a última ordem
    this.chegou = null;   // convidado, até a primeira ordem: os resumos do mundo que ele abriu, um por pessoa (não sabe de quem foi a última)
    this.passou = null;   // { f, saida } o último jogo que andou, para quem fecha a tela depois
    this.espera = 0;      // convidado: o número do 'ola' que ainda não teve resposta
    this.vez = 0; this.abrindo = 0; this.caixa = []; this.acertando = false; this.preso = false; this.disse = null; this.desveste = null;
    if (M) this.abre(limpa(M), pend);
    this.prende();
  }
  get dono() { return this.eu === 0; }
  get M() { return this.D ? this.D.M : null; }

  // Um mundo passa a valer aqui. As vistas são sempre as mesmas: as telas não trocam de c.
  abre(M, pend = []) {
    if (this.dono) { const meus = limpa(clubesDaqui()); if (!this.desveste && JSON.stringify(meus) !== JSON.stringify(M.duo.clubes)) levaClubes(M, meus); }
    if (this.D) trocaMundo(this.D, M); else { this.D = suporte(M); this.D.P = this; this.c = vista(this.D, this.eu); this.dele = vista(this.D, 1 - this.eu); }
    if (this.desveste) this.desveste();
    this.desveste = vesteClubes(M.duo.clubes, this.dono);
    // O dono começa a memória pelo estado de agora: quem voltar com ele pede só as ordens.
    this.log = this.dono ? [{ n: M.duo.n, r: inteiro(JSON.stringify(M)) }] : []; this.certo = null; this.ultimo = null; this.pend = [];
    this.chegou = this.dono ? null : [curto(M, 0), curto(M, 1)];
    const falta = pend.filter((p) => p.i > M.duo.i);
    if (falta.length) this.refaz(falta);
  }
  muda(estado) { if (this.estado !== estado) { this.estado = estado; this.onestado(estado); } }

  // ---------- ligação ----------

  prende() {
    this.preso = true;
    this.elo.onmsg = (m) => this.chega(m);
    this.elo.onestado = (e) => this.ligacao(e);
    this.ligacao(this.elo.estado);
  }
  solta() { this.preso = false; this.acertando = false; this.vez++; this.muda('ligando'); this.elo.onmsg = () => {}; this.elo.onestado = () => {}; }
  fecha() {
    if (this.elo.estado === 'aberto') this.manda('tchau');
    if (this.preso) this.solta();
    if (this.desveste) this.desveste();
    if (this.D) this.D.P = null;
    this.desveste = null; this.muda('fechada');
  }
  ligacao(e) {
    if (e === 'aberto') { this.muda('ligando'); this.ola(); } else this.sozinho();
  }
  // O outro não está: a ligação caiu, ou ele fechou a carreira. O 'ola' de quem voltar junta os dois de novo.
  sozinho() {
    this.acertando = false; this.abrindo = 0; this.caixa = []; this.vez++; this.votos = {}; this.presenca = null;
    this.muda('caiu'); this.onpresenca();
  }
  manda(tipo, mais) { return this.elo.manda({ c: tipo, ...mais }); }

  // Onde estou. O convidado espera a resposta; o do dono só avisa que ele está ouvindo.
  ola() {
    const k = ++this.vez, M = this.M;
    this.abrindo = 0; this.caixa = [];
    if (!this.dono) { this.acertando = true; this.espera = k; }
    this.manda('ola', { k, v: flow.VERSION, d: M ? M.duo.id : null, n: M ? M.duo.n : -1, r: this.ultimo, s: this.chegou, t: M && !this.dono ? inteiro(this.certoJson()) : null });
    if (this.disse) this.manda('d', this.disse);
  }
  // O dono compara com o que tem e manda o que falta: ordens, o estado inteiro, ou pede o do convidado.
  responde(m) {
    const M = this.M, tem = m.n >= 0;
    if (m.v !== flow.VERSION || (M && tem && m.d !== M.duo.id)) { this.muda('outra'); return; }
    if (!M && !tem) return;
    if (!M || (tem && m.n > M.duo.n)) { this.acertando = true; this.manda('quero', { k: m.k }); return; }
    const igual = tem && (m.n === M.duo.n ? m.t === inteiro(JSON.stringify(M)) : this.lembra(m.n, m));
    if (igual) this.bem(m.k, m.n); else this.mandaEstado(m.k, () => this.bem(m.k, M.duo.n));
  }
  lembra(n, m) { const q = this.log.find((o) => o.n === n); return !!q && (q.r === m.r || q.r === m.t || (Array.isArray(m.s) && m.s.includes(q.r))); }
  bem(k, desde) { this.manda('bem', { k, o: this.log.filter((q) => q.n > desde) }); if (this.disse) this.manda('d', this.disse); this.muda('junto'); }

  async mandaEstado(k, depois) {
    // Quem manda também fica com a cópia limpa: é a que chega lá. Vai sem os pedidos que ainda não têm número.
    const vez = ++this.vez, M = limpa(JSON.parse(this.certoJson())), json = JSON.stringify(M), n = M.duo.n;
    this.abre(M, this.pend);
    const t = await empacota(json);
    if (vez !== this.vez || !this.preso) return;
    this.manda('e', { k, t });
    depois(n);
  }
  async recebeEstado(m) {
    const vez = this.abrindo = ++this.vez;
    let M = null;
    try { M = limpa(JSON.parse(await abrePacote(m.t))); } catch { /* fica null */ }
    if (vez !== this.vez) return;
    this.abrindo = 0;
    if (!mundoBom(M) || (this.M && M.duo.id !== this.M.duo.id)) { this.acertando = false; this.muda('outra'); return; }
    this.abre(M, this.pend); this.avisaTela(null, null);
    if (this.dono) { this.acertando = false; this.bem(m.k, M.duo.n); }
    for (const q of this.caixa.splice(0)) this.chega(q);
  }

  chega(m) {
    if (!eObj(m) || !this.preso) return;
    if (m.c === 'tchau') { this.sozinho(); return; }
    if (this.abrindo) { this.caixa.push(m); return; }
    if (m.c === 'ola') { if (this.dono) this.responde(m); else if (m.v === flow.VERSION) this.ola(); return; }
    if (m.c === 'd') { const { c, ...q } = m; this.presenca = q; this.onpresenca(); return; }
    if (m.c === 'e') { if (this.acertando && (this.dono || m.k === this.espera) && L((q) => typeof q === 'string', 4000)(m.t)) this.recebeEstado(m); return; }
    if (m.c === 'quero') { if (!this.dono && m.k === this.espera && this.M) this.mandaEstado(m.k, () => {}); return; }
    if (m.c === 'bem') { if (!this.dono && this.acertando && m.k === this.espera && this.M) this.acertou(m); return; }
    if (this.estado !== 'junto') return;
    if (m.c === 'o' && !this.dono) this.ordem(m);
    else if (m.c === 'p' && this.dono) this.pedido(m);
    else if (m.c === 'v' && T(m.a)) this.voto(1 - this.eu, m.a, m.v ?? null);
    else if (m.c === 'a' && !this.dono && T(m.a)) this.acordo(m.a, m.v);
  }

  // ---------- ordens ----------

  // Uma ação das telas. Devolve na hora o que a função de sempre devolve.
  faz(c, f, args) {
    if (c !== this.c) return { ok: false, message: 'Essa parte é do outro.' };
    if (this.dono && this.acertando) return { ok: false, message: 'Acertando a carreira com a do outro. Um instante.' };
    if (DOIS.has(f) && this.estado !== 'junto') return { ok: false, message: FORA };
    while (args.length && args[args.length - 1] === undefined) args.pop();
    const s = this.M.queue[0];
    if (f === 'simulateMatch' && args[0] == null) args = [s && s.f != null ? s.f : 0]; // o jogo de agora, e não o próximo, se o outro já resolveu este
    const a = limpa(args), qual = f === 'simulateMatch' ? a[0] : f === 'applyMatch' && a[0] && a[0].context ? a[0].context.fixture : null;
    if (!confere(f, a)) return { ok: false, message: 'Isso não dá para fazer em dupla.' };
    // O outro já trouxe o resultado deste jogo: é o mesmo.
    if (qual != null && this.passou && this.passou.f === qual && !(s && s.f === qual)) return this.passou.saida;
    if (this.dono) {
      const out = this.numera(0, f, a);
      return paraMim(out, this.c);
    }
    if (!this.pend.length) this.certo = { json: JSON.stringify(this.M), log: [] };
    const p = { i: this.M.duo.i + 1, f, a }, out = this.aplica(1, f, a);
    this.M.duo.i = p.i; this.pend.push(p);
    if (this.estado === 'junto') this.manda('p', p);
    return paraMim(out, this.c);
  }
  // Roda a ordem na vista de quem mandou. Erro vira recusa igual nas duas máquinas.
  aplica(q, f, a) {
    if (f === NADA) return { ok: false };
    const s = this.M.queue[0], jogo = s && s.f != null ? s.f : null;
    let out;
    try { out = ACOES[f][0](vista(this.D, q), ...structuredClone(a)); } catch (e) { console.error(`carreira em dupla: ${f}`, e); out = { ok: false, message: 'Não deu certo. Tente de novo.' }; }
    if (jogo != null && out && out.ok && out.report) this.passou = { f: jogo, saida: paraMim(out, this.c) };
    return out;
  }
  resumo(q, antes) { return antes === relogioDe(this.M) ? curto(this.M, q) : inteiro(JSON.stringify(this.M)); }
  // Dono: a ordem ganha número e vai.
  numera(q, f, a, i = 0) {
    const M = this.M, antes = relogioDe(M), out = this.aplica(q, f, a);
    M.duo.n++; if (i) M.duo.i = i;
    const o = { n: M.duo.n, q, i, f, a, r: this.resumo(q, antes) };
    this.log.push(o); if (this.log.length > GUARDA) this.log.shift();
    if (this.estado === 'junto') this.manda('o', o);
    return out;
  }
  pedido(m) {
    const M = this.M;
    if (!I(m.i) || m.i <= M.duo.i) return;                          // já valeu
    if (m.i > M.duo.i + 1) { this.manda('ola', { k: ++this.vez, v: flow.VERSION }); return; } // faltou um no meio
    const a = confere(m.f, m.a), f = a ? m.f : NADA;
    const out = this.numera(1, f, a || [], m.i);
    this.avisa(this.log[this.log.length - 1], out);
  }
  // Convidado: chegou a próxima ordem do dono.
  ordem(m) {
    const M = this.M;
    if (this.acertando || !I(m.n) || m.n <= M.duo.n) return;
    const a = confere(m.f, m.a), minha = m.q === 1, p = this.pend[0], certa = minha && p && p.i === m.i && p.f === m.f;
    if (m.n !== M.duo.n + 1 || !a || (m.q !== 0 && !minha)) { this.ola(); return; }
    if (certa) {
      // Já estava feita, e na ordem certa.
      this.pend.shift(); M.duo.n = m.n; this.ultimo = m.r; this.chegou = null;
      if (this.pend.length) { this.certo.log.push(m); return; }
      this.certo = null;
      if (this.difere(m)) this.torto();
      return;
    }
    const pend = this.pend.filter((q) => !minha || q.i > m.i);
    if (this.pend.length) this.volta();
    const out = this.entra(m);
    const ruim = this.difere(m);
    if (pend.length) this.refaz(pend);
    if (ruim) this.torto(); else this.avisa(m, out);
  }
  // A conta daqui não bateu: esquece o último resumo, e o dono manda o estado inteiro.
  torto() { this.ultimo = this.chegou = null; this.ola(); }
  // O resumo curto não depende de como a ordem andou aqui: usa o mesmo tipo que veio.
  difere(m) { return (m.r[0] === 'm' ? inteiro(JSON.stringify(this.M)) : curto(this.M, m.q)) !== m.r; }
  entra(m) { const out = this.aplica(m.q, m.f, m.a), d = this.M.duo; d.n = m.n; if (m.q === 1) d.i = m.i; this.ultimo = m.r; this.chegou = null; return out; }
  // Volta ao último estado certo.
  volta() {
    const { json, log } = this.certo;
    trocaMundo(this.D, JSON.parse(json)); this.pend = []; this.certo = null;
    for (const m of log) this.entra(m);
  }
  certoJson() {
    if (!this.pend.length) return JSON.stringify(this.M);
    if (!this.certo.log.length) return this.certo.json;
    const pend = this.pend;
    this.volta(); const json = JSON.stringify(this.M);
    this.refaz(pend);
    return json;
  }
  // Refaz por cima do estado certo os pedidos que o dono ainda não numerou.
  refaz(pend) {
    const M = this.M;
    this.certo = { json: JSON.stringify(M), log: [] };
    this.pend = pend.map((p, k) => ({ ...p, i: M.duo.i + 1 + k }));
    for (const p of this.pend) { this.aplica(1, p.f, p.a); M.duo.i = p.i; }
  }
  // O dono disse o que faltava: põe em dia e manda de novo o que estava esperando.
  acertou(m) {
    const pend = this.pend, feitas = [];
    if (Array.isArray(m.o) && m.o.length) {
      if (pend.length) this.volta();
      for (const q of m.o) {
        if (!eObj(q) || q.n !== this.M.duo.n + 1 || !confere(q.f, q.a) || (q.q !== 0 && q.q !== 1)) { this.ultimo = null; break; }
        feitas.push([q, this.entra(q)]);
      }
      const ruim = !this.ultimo || this.difere(m.o[m.o.length - 1]), falta = pend.filter((p) => p.i > this.M.duo.i);
      if (falta.length) this.refaz(falta);
      if (ruim) { this.torto(); return; }
    }
    this.acertando = false;
    this.muda('junto');
    for (const p of this.pend) this.manda('p', p);
    // O jogo que acabou vai primeiro: as outras já encontram a súmula na tela.
    feitas.sort(([, a], [, b]) => !!(b && b.cada) - !!(a && a.cada));
    for (const [q, out] of feitas) this.avisa(q, out);
  }
  avisa(o, out) { this.avisaTela({ n: o.n, quem: o.q, f: o.f, a: o.a }, out && out.cada ? paraMim(out, this.c) : null); }

  // Uma tela com erro não pode parar as ordens no meio.
  avisaTela(ordem, saida) { try { this.onmuda(ordem, saida); } catch (e) { console.error('carreira em dupla: tela', e); } }

  // ---------- presença e votos ----------

  diz(o) {
    if (JSON.stringify(o) === JSON.stringify(this.disse)) return;
    this.disse = { ...o };
    if (this.preso && this.elo.estado === 'aberto') this.manda('d', this.disse);
  }
  // Decisão dos dois. Quem declara o acordo é o dono: os dois lados ouvem o mesmo, uma vez.
  vota(assunto, valor) {
    if (this.estado !== 'junto') return false;
    const v = limpa(valor ?? null);
    if (!this.dono) this.manda('v', { a: assunto, v });
    this.voto(this.eu, assunto, v);
    if (this.dono && this.votos[assunto]) this.manda('v', { a: assunto, v });
    return true;
  }
  voto(q, assunto, v) {
    const V = (this.votos[assunto] ||= [null, null]);
    V[q === this.eu ? 0 : 1] = v;
    if (V[0] === null && V[1] === null) delete this.votos[assunto];
    this.onvoto(assunto);
    if (this.dono && V[0] !== null && JSON.stringify(V[0]) === JSON.stringify(V[1])) { this.manda('a', { a: assunto, v }); this.acordo(assunto, v); }
  }
  acordo(assunto, v) { delete this.votos[assunto]; this.onacordo(assunto, v); }

  // O que vai para o disco (save.js): o último estado certo e o que ainda não tem número.
  guarda() { return { M: this.pend.length ? JSON.parse(this.certoJson()) : this.M, pend: this.pend }; }
}

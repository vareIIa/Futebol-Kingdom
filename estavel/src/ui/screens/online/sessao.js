// A sala por dentro, sem tela: quem manda, o que muda e o que viaja.
//
//   const s = new Sessao(sala, pessoa, { guardadas })     pessoa: { nome, craque, time, uniforme, coracao }
//   s.S          o estado (docs/multiplayer.md, seção 5)   s.eu  0 ou 1   s.meu  s.outro
//   s.pede(q, v) uma vontade minha: 'voto', 'juntos', 'regra', 'hora', 'time', 'rival', 'pronto',
//                'volta', 'fala', 'gesto', 'trocar'; na mesa da carreira, 'mesa', 'carreira', 'longe'
//                e 'guardadas' (as carreiras em dupla desta máquina)
//   s.cursor(x, y, id)   onde está o meu pino (fração da parede)   s.pino  o do outro { x, y, id }
//   s.onmuda(o)  o: conjunto do que mudou ('fase', 'gente', 'votos', 'decisao', 'fala'...)
//   s.onligacao(estado) · s.onvolta(recado)   a partida que corria quando recarreguei a página
//   s.semMim     recarreguei, e ele já segue a partida sem mim: a sala volta quando ela acabar
//   s.velha      o outro abriu outra versão do jogo: a sala não anda até as duas serem iguais · s.onversao()
//   s.prende() / s.solta()   liga e desliga do elo (a partida usa o mesmo canal)
//   s.chega(m) · s.ligacao(estado)   entregam à sessão um recado `l` e uma mudança da sala: na fase
//                'mundo' quem escuta o elo e a sala é app.dupla, e passa adiante o que é daqui
//
// O dono guarda S e decide; quem entrou pede e recebe S inteiro a cada mudança. Para a tela dele
// responder na hora, o pedido vale logo na cópia dele e é refeito por cima do que chegar até o
// dono dizer que ouviu (S.ouvi). Votos viram decisão só no dono: o relógio e o sorteio são dele.
import { cabe, modoDe } from '../../../data/campos.js';
import { teamById, TEAM_DB } from '../../../data/teams.js';
import { VERSAO } from '../../../rede/versao.js';
import { JOGOS, TANTO, GESTOS, EM_JOGO, LONGE, lugarDe, regraDe, regraBoa, pessoaBoa, craqueBom, coracaoBom, clubeBom, clubeParaMandar, votoBom, falaBoa, salaBoa, carreiraBoa, guardadasBoas, juntaGuardadas, guardadaDe, podeAssinar, decide, UNIFORMES } from './regras.js';

// Quanto a decisão fica na tela antes de a sala seguir (ms).
export const DURA = { igual: 1700, livre: 1700, sorte: 2100, par: 4600 };
export const CONTA = 5;
// As duas fichas assinadas (s): a última assinatura acaba, elas se juntam, o carimbo bate e conta.
export const FECHO = { junta: 1.7, bate: 2.15, conta: 3 };
const CURSOR = 50; // ms entre dois cursores

const novoS = (pessoa, semente) => ({
  fase: 'jogo', juntos: false, modo: null, lugar: null, hora: null, regra: regraBoa(null, null), mexeu: false, nivel: 'normal', rival: TEAM_DB.find((t) => t.id !== pessoa.time).id, rivalClube: null,
  semente, rodada: 0, decisao: null, conta: 0, noite: [0, 0], ultimo: null, n: 0, ouvi: 0, gente: [pessoaBoa(pessoa), null], conversa: [], carreira: null,
});
const semeia = () => crypto.getRandomValues(new Uint32Array(1))[0];

export const opcoesDe = (S) => (S.fase === 'jogo' ? JOGOS.filter((m) => !(S.juntos && m === 'mano')) : modoDe(S.modo).lugares);

// Aplica um pedido em S. Devolve false se não valia. É a mesma conta nos dois lados.
export function muda(S, quem, q, v) {
  const g = S.gente[quem];
  if (!g && q !== 'entra') return false;
  const soltaProntos = () => { for (const x of S.gente) if (x) x.pronto = false; };
  const conta = (texto, de) => { S.n++; S.conversa.push({ de, texto, n: S.n }); if (S.conversa.length > 20) S.conversa.shift(); };
  const vai = (fase) => { S.fase = fase; S.decisao = null; S.conta = 0; for (const x of S.gente) if (x) { x.voto = null; x.pronto = false; } };
  if (q === 'entra') { const antes = g; S.gente[quem] = pessoaBoa(v); if (antes) S.gente[quem].voto = antes.voto; return true; }
  if (q === 'voto') { if (S.decisao || !['jogo', 'quadra', 'placar'].includes(S.fase) || !votoBom(S, v)) return false; g.voto = g.voto === v ? null : v; return true; }
  if (q === 'juntos') {
    if (S.decisao || !['jogo', 'quadra', 'times'].includes(S.fase) || (v && S.modo === 'mano' && S.fase !== 'jogo') || S.juntos === !!v) return false;
    S.juntos = !!v; soltaProntos();
    if (S.juntos && S.fase === 'jogo') for (const x of S.gente) if (x && x.voto === 'mano') x.voto = null; // é um só de cada lado
    return true;
  }
  if (q === 'regra') { if (EM_JOGO.includes(S.fase) || !v) return false; S.regra = regraBoa(v.regra, S.modo); if (['easy', 'normal', 'hard'].includes(v.nivel)) S.nivel = v.nivel; S.mexeu = true; if (S.fase === 'pronto') vai('times'); soltaProntos(); return true; }
  if (q === 'hora') { if (S.fase !== 'times' || !lugarDe(S.lugar).horas.includes(v)) return false; S.hora = v; return true; }
  if (q === 'time') {
    if (EM_JOGO.includes(S.fase) || !v || !teamById(v.time)) return false;
    Object.assign(g, { time: v.time, uniforme: UNIFORMES.includes(v.uniforme) ? v.uniforme : 'auto', craque: craqueBom(v.craque), clube: clubeBom(v.time, v.clube), coracao: coracaoBom(v.coracao) }); g.pronto = false;
    if (S.rival === S.gente[0].time) { S.rival = TEAM_DB.find((t) => t.id !== S.rival).id; S.rivalClube = null; }
    return true;
  }
  if (q === 'rival') { if (!S.juntos || !teamById(v) || v === S.gente[0].time) return false; S.rival = v; S.rivalClube = null; soltaProntos(); return true; }
  if (q === 'pronto') {
    if (S.fase === 'pronto' && !v) { vai('times'); return true; }
    if (S.fase !== 'times' && (S.fase !== 'carreira' || (v && (g.longe || !podeAssinar(S, quem))))) return false;
    g.pronto = !!v; return true;
  }
  // v: o que vale numa carreira nova até alguém mudar; null volta para a parede.
  if (q === 'mesa') {
    const antes = S.fase, outro = S.gente[1 - quem];
    if (v && antes === 'carreira' && g.longe === 'carreira') { g.longe = null; return true; } // os dois saíram da carreira ao mesmo tempo
    if (v ? !['jogo', 'quadra', 'times', 'mundo'].includes(antes) || S.decisao : antes !== 'carreira') return false;
    if (v) S.carreira ||= carreiraBoa(v);
    vai(v ? 'carreira' : 'jogo');
    if (antes === 'mundo') { if (outro) outro.longe = 'carreira'; } else conta(`${g.nome} ${v ? 'abriu a ficha da carreira' : 'voltou para a escolha do jogo'}`, -1);
    return true;
  }
  if (q === 'carreira') {
    const C = S.carreira, o = v || {}, antes = JSON.stringify([C && C.qual, C && C.comeco, C && C.difficulty, C && C.duration]), outro = S.gente[1 - quem];
    if (S.fase !== 'carreira' || !C) return false;
    if (o.qual === 'nova' || C.guardadas.some((x) => x.id === o.qual)) C.qual = o.qual;
    const { comeco, difficulty, duration } = carreiraBoa({ ...o, guardadas: [] }, C);
    Object.assign(C, { comeco, difficulty, duration });
    if (JSON.stringify([C.qual, C.comeco, C.difficulty, C.duration]) === antes) return false;
    if (outro && outro.pronto) conta(`${g.nome} mudou a ficha da dupla. Assine de novo`, -1);
    soltaProntos(); return true;
  }
  if (q === 'longe') { const x = LONGE.includes(v) ? v : null; if (g.longe === x || EM_JOGO.includes(S.fase)) return false; g.longe = x; if (x) g.pronto = false; return true; }
  if (q === 'volta') {
    const antes = { quadra: 'jogo', times: 'quadra', pronto: 'times' }[S.fase];
    if (!antes || (S.decisao && S.fase !== 'jogo')) return false;
    vai(antes); conta(`${g.nome} voltou para ${{ jogo: 'a escolha do jogo', quadra: 'a escolha da quadra', times: 'os times' }[antes]}`, -1); return true;
  }
  if (q === 'trocar') { if (S.fase !== 'placar') return false; vai('jogo'); conta(`${g.nome} quer trocar de jogo`, -1); return true; }
  if (q === 'fala') { const t = falaBoa(v); if (!t) return false; conta(t, quem); return true; }
  if (q === 'gesto') { if (!GESTOS.some(([id]) => id === v)) return false; S.n++; g.gesto = { id: v, n: S.n }; return true; }
  return false;
}

export class Sessao {
  // volta: recarreguei a página, e quem ficou lembra da sala. guardadas: as minhas carreiras em dupla.
  constructor(sala, pessoa, { semente = semeia(), volta = false, guardadas = null } = {}) {
    this.sala = sala; this.eu = sala.eu; this.dono = sala.eu === 0;
    this.pessoa = { ...pessoa, clube: clubeParaMandar(pessoa.time) };
    this.vazia = !this.dono || volta;     // ainda não sei como a sala está: vale o que o outro contar
    this.S = novoS(this.dono ? this.pessoa : { nome: sala.outro ? sala.outro.nome : 'Dono', time: pessoa.time }, semente);
    if (!this.dono) this.S.gente[1] = pessoaBoa(this.pessoa);
    this.pino = null; this.meuPino = { x: 0.5, y: 0.5, id: '' }; this.mandei = null; this.mandeiEm = 0;
    this.k = 0; this.pendentes = [];      // pedidos que o dono ainda não disse que ouviu
    this.velha = this.semMim = false;
    this.minhas = guardadas;              // conto de novo cada vez que a ligação abre: o dono pode ter recarregado
    this.listas = [guardadasBoas(guardadas), null]; // só o dono usa: as de cada máquina
    this.escolheu = false;                // e se alguém já escolheu a carreira na mesa
    this.onmuda = () => {}; this.onligacao = () => {}; this.onvolta = () => {}; this.onversao = () => {};
    this.marca = this.retrato();
  }

  get meu() { return this.S.gente[this.eu]; }
  get outro() { return this.S.gente[1 - this.eu]; }
  get elo() { return this.sala.elo; }
  get aberto() { return !!this.elo && this.elo.estado === 'aberto'; }

  // ---------- ligação ----------

  prende() {
    this.elo.onmsg = (m) => this.chega(m);
    this.sala.onestado = (e) => this.ligacao(e);
    this.preso = true; this.semMim = false; this.eloAntes = this.elo.estado;
    if (this.aberto) this.apresenta();
  }
  solta() { this.preso = false; this.elo.onmsg = () => {}; this.sala.onestado = () => {}; clearTimeout(this.relogio); }

  // Cada vez que a ligação abre (ou volta) os dois se apresentam: quem chegou conta quem é e o que
  // lembra da sala, e o dono responde com o estado de agora.
  // Dono que recarregou não espalha a sala em branco: pede que o outro conte como ela está.
  // A versão vai antes de tudo, e este recado não muda de formato: é o que versões diferentes têm em comum.
  apresenta() { this.envia({ l: 'v', v: VERSAO }); if (this.dono) { if (this.vazia) this.envia({ l: 'oi' }); else this.espalha(); } else { this.envia({ l: 'q', k: ++this.k, q: 'entra', v: this.pessoa, S: this.lembra ? this.S : null }); if (this.minhas) this.pede('guardadas', this.minhas); } }

  ligacao(estado) {
    if (this.dono) {
      if (!this.sala.outro && this.S.gente[1]) this.saiu();
    }
    if (estado === 'aberta' && this.eloAntes !== 'aberto') this.apresenta();
    if (estado === 'caiu' && this.dono && (this.S.fase === 'pronto' || (this.S.fase === 'carreira' && this.S.conta))) this.faz(0, 'pronto', false); // ninguém entra em campo sozinho
    this.eloAntes = this.elo.estado;
    this.onligacao(estado);
  }

  // O outro foi embora: o lugar volta a ficar vago, e o que já se escolheu continua escolhido.
  saiu() {
    const S = this.S, nome = S.gente[1].nome;
    clearTimeout(this.relogio);
    if (['pronto', 'placar', 'partida'].includes(S.fase)) S.fase = 'times'; // em 'mundo' quem ficou segue na carreira, e quem voltar com o código cai nela
    S.conta = 0; this.listas[1] = null; this.junta();
    S.gente[1] = null; S.decisao = null; S.noite = [0, 0]; S.ultimo = null; this.pino = null;
    for (const g of S.gente) if (g) { g.pronto = false; g.voto = null; }
    S.n++; S.conversa = [{ de: -1, texto: `${nome} saiu da sala`, n: S.n }];
    this.espalha();
  }

  envia(m) { if (this.aberto) this.elo.manda(m); }

  chega(m) {
    if (!m || typeof m !== 'object') return;
    if (m.l === 'v' || m.j === 'volta') { // a volta traz a versão da partida que corre
      const velha = m.v !== VERSAO;
      if (velha !== this.velha) { this.velha = velha; clearTimeout(this.relogio); this.S.decisao = null; this.onversao(); }
    }
    if (this.velha) return;
    if (m.j === 'volta' && (this.vazia || this.S.fase === 'mundo')) { this.onvolta(m); return; } // a partida corre sem mim: hora de voltar a ela
    if (m.j === 'sem') { this.semMim = true; this.onligacao(this.sala.estado); return; }
    if (m.l === 'oi' && !this.dono) { this.apresenta(); return; }
    if (m.l === 'c') { if (Number.isFinite(m.x) && Number.isFinite(m.y)) { this.pino = { x: Math.min(1, Math.max(0, m.x)), y: Math.min(1, Math.max(0, m.y)), id: typeof m.id === 'string' ? m.id : '' }; } return; }
    if (m.l === 'q' && this.dono) {
      if (m.q === 'entra' && this.vazia) { // recarreguei: quem ficou lembra da sala por mim
        const S = salaBoa(m.S);
        if (S) { S.gente[0] = { ...S.gente[0], ...pessoaBoa(this.pessoa) }; if (S.fase === 'pronto' || S.fase === 'partida') S.fase = 'times'; S.decisao = null; S.conta = 0; this.S = S; }
      }
      this.vazia = false;
      const novo = m.q === 'entra' && !this.S.gente[1];
      if (typeof m.q === 'string') this.aplica(1, m.q, m.v ?? null);
      if (novo) { this.S.n++; this.S.conversa.push({ de: -1, texto: `${this.S.gente[1].nome} chegou`, n: this.S.n }); }
      this.S.ouvi = Number.isFinite(m.k) ? m.k : this.S.ouvi;
      this.segue();
    } else if (m.l === 'S' && !this.dono) {
      const S = salaBoa(m.S);
      if (!S) return;
      this.S = S; this.lembra = true; this.vazia = false;
      this.pendentes = this.pendentes.filter((p) => p.k > S.ouvi);
      if (!S.gente[1]) S.gente[1] = pessoaBoa(this.pessoa); // ainda não me viu: a minha apresentação está a caminho
      for (const p of this.pendentes) muda(this.S, 1, p.q, p.v);
      this.avisa();
    }
  }

  // ---------- pedir e decidir ----------

  pede(q, v = null) {
    if (this.velha) return false;
    if (q === 'time') { v = { ...v, clube: clubeParaMandar(v.time) }; Object.assign(this.pessoa, v); }
    if (q === 'guardadas') this.minhas = v;
    if (this.dono) return this.faz(0, q, v);
    if (!muda(this.S, 1, q, v) && q !== 'guardadas') return false; // a lista só o dono junta
    const p = { l: 'q', k: ++this.k, q, v };
    this.pendentes.push(p); this.envia(p); this.avisa();
    return true;
  }

  faz(quem, q, v) { const ok = this.aplica(quem, q, v); if (ok) this.segue(); return ok; }

  // Só o dono: o pedido e o que ele muda nas carreiras guardadas.
  aplica(quem, q, v) {
    const { S } = this, vem = S.fase;
    if (q === 'guardadas') { this.listas[quem] = guardadasBoas(v); this.junta(); return true; }
    if (q === 'carreira') this.escolheu = true;
    if (!muda(S, quem, q, v)) return false;
    if (q === 'mesa' && v) {
      // Voltaram de uma que nasceu nesta sala (o id dela é a semente): é ela que fica na mesa, e a
      // próxima nova precisa de outra semente.
      if (vem === 'mundo' && S.carreira.qual === 'nova') { S.carreira.qual = S.semente; S.semente = semeia(); }
      this.junta();
    }
    return true;
  }
  junta() {
    const { S } = this, C = S.carreira;
    if (!C) return;
    const antes = JSON.stringify(guardadaDe(S));
    C.guardadas = juntaGuardadas(this.listas);
    if (S.fase === 'mundo') return;
    if (!guardadaDe(S)) C.qual = 'nova';
    // Enquanto ninguém escolhe, a mesa abre na última que os dois têm: é a que vieram continuar.
    if (!this.escolheu) { const g = C.guardadas.find((x) => x.tem[0] && x.tem[1] && !x.parou); if (g) C.qual = g.id; }
    if (JSON.stringify(guardadaDe(S)) !== antes) for (const g of S.gente) if (g) g.pronto = false; // a ficha que se assinou é outra
  }

  // Só o dono: vê se o que mudou decide alguma coisa, conta para o outro e avisa a tela.
  segue() {
    const S = this.S, gente = S.gente.filter(Boolean), dois = gente.length === 2;
    if (['jogo', 'quadra'].includes(S.fase) && !S.decisao && gente.every((g) => g.voto)) {
      S.decisao = decide(S, opcoesDe(S)); S.rodada++;
      this.depois(DURA[S.decisao.tipo], () => this.adota());
    } else if (S.fase === 'times' && dois && gente.every((g) => g.pronto)) { S.fase = 'pronto'; S.conta = CONTA; this.depois(CONTA * 1000 + 300, () => { S.fase = 'partida'; this.espalha(); }); }
    else if (S.fase === 'carreira') {
      const fecha = dois && gente.every((g) => g.pronto);
      if (!fecha) { S.conta = 0; clearTimeout(this.relogio); } else if (!S.conta) { S.conta = FECHO.conta; this.depois((FECHO.bate + FECHO.conta) * 1000 + 300, () => { S.fase = 'mundo'; S.conta = 0; this.espalha(); }); }
    } else if (S.fase === 'placar' && dois && gente.every((g) => g.voto === 'revanche')) { S.fase = 'pronto'; S.conta = CONTA; for (const g of gente) { g.voto = null; g.pronto = true; } this.depois(CONTA * 1000 + 300, () => { S.fase = 'partida'; this.espalha(); }); }
    this.espalha();
  }

  // O que foi decidido passa a valer e a sala anda.
  adota() {
    const S = this.S, { id } = S.decisao;
    if (S.fase === 'jogo') {
      if (id !== S.modo && !S.mexeu) S.regra = regraDe(id); // regra que ninguém mudou é a do modo
      S.modo = id; if (id === 'mano') S.juntos = false;
      if (S.lugar && !cabe(id, S.lugar)) { S.lugar = null; S.hora = null; }
      S.fase = 'quadra';
    } else { if (S.lugar !== id) S.hora = lugarDe(id).horas[0]; S.lugar = id; S.fase = 'times'; }
    S.decisao = null; for (const g of S.gente) if (g) { g.voto = null; g.pronto = false; }
    this.espalha();
  }

  depois(ms, faz) { clearTimeout(this.relogio); const fase = this.S.fase, d = this.S.decisao; this.relogio = setTimeout(() => { if (this.preso && this.S.fase === fase && this.S.decisao === d) faz(); }, ms); }

  espalha() { this.S.n++; if (this.dono) { this.S.rivalClube = this.S.juntos ? clubeBom(this.S.rival, clubeParaMandar(this.S.rival)) : null; this.envia({ l: 'S', S: this.S }); if (this.sala.resumo) this.sala.resumo(this.resumo()); } this.avisa(); }

  resumo() {
    const S = this.S;
    if (S.fase === 'jogo') return 'Escolhendo o jogo';
    if (['carreira', 'mundo'].includes(S.fase)) return 'Carreira em dupla';
    return `${modoDe(S.modo).nome}${S.lugar ? `, ${lugarDe(S.lugar).nome}` : ''}`;
  }

  // ---------- a partida e a volta ----------

  // r: o que app.online.comeca devolveu · gols: a lista da súmula. O dono publica; quem entrou já
  // mostra a sua conta (é a mesma) enquanto a dele não chega.
  resultado({ placar, motivo }, gols) {
    const S = this.S, fim = motivo === 'fim';
    S.ultimo = { placar, motivo, gols }; S.fase = 'placar'; S.conta = 0;
    if (fim && placar[0] !== placar[1]) S.noite[placar[0] > placar[1] ? 0 : 1]++;
    for (const g of S.gente) if (g) { g.voto = null; g.pronto = false; }
    this.prende();
    if (this.dono && !this.sala.outro && S.gente[1]) this.saiu(); // foi embora no meio do jogo
    else if (this.dono) this.espalha(); else this.avisa();
  }

  // A sala como o outro a guardou durante a partida. Na carreira em dupla a fase continua 'mundo'.
  retoma(v) {
    const S = salaBoa(v);
    if (!S || !S.gente[1]) return false;
    if (S.fase !== 'mundo') S.fase = 'partida';
    S.decisao = null; this.S = S; this.vazia = false; this.lembra = true; this.marca = this.retrato();
    return true;
  }

  sai() { this.solta(); this.sala.sai(); }

  // ---------- cursor ----------

  cursor(x, y, id) { this.meuPino = { x, y, id }; this.mandaCursor(); }
  // Também a cada quadro: o último lugar sempre chega, mesmo que caia no intervalo.
  mandaCursor() {
    const c = this.meuPino, m = this.mandei, agora = performance.now();
    if (!this.aberto || agora - this.mandeiEm < CURSOR || (m && Math.abs(m.x - c.x) < 0.0015 && Math.abs(m.y - c.y) < 0.003 && m.id === c.id)) return;
    this.mandei = c; this.mandeiEm = agora;
    this.elo.manda({ l: 'c', x: Math.round(c.x * 1e4) / 1e4, y: Math.round(c.y * 1e4) / 1e4, id: c.id });
  }

  // ---------- o que mudou ----------

  retrato() {
    const S = this.S, G = S.gente, C = S.carreira, f = S.conversa[S.conversa.length - 1];
    return {
      fase: S.fase, gente: JSON.stringify(G.map((g) => g && [g.nome, g.longe, g.craque && [g.craque.id, g.craque.look, g.craque.nick, g.craque.last, g.craque.number]])), times: JSON.stringify([S.rival, S.rivalClube && S.rivalClube.name, S.hora, G.map((g) => g && [g.time, g.uniforme, g.clube && g.clube.name, !!g.craque])]),
      votos: JSON.stringify(G.map((g) => g && g.voto)), prontos: JSON.stringify(G.map((g) => g && g.pronto)), regra: JSON.stringify([S.regra, S.nivel, S.juntos]), escolha: `${S.modo}/${S.lugar}`,
      decisao: S.decisao ? S.decisao.n : 0, fala: f ? f.n : 0, gesto: JSON.stringify(G.map((g) => g && g.gesto && g.gesto.n)), placar: JSON.stringify([S.noite, S.ultimo]),
      carreira: JSON.stringify(C && [C.qual, C.comeco, C.difficulty, C.duration, S.conta, C.guardadas.map((g) => [g.id, g.n, g.tem, g.pessoa])]),
    };
  }
  avisa() {
    const agora = this.retrato(), o = new Set(Object.keys(agora).filter((k) => agora[k] !== this.marca[k]));
    this.marca = agora;
    if (o.size) this.onmuda(o);
  }
}

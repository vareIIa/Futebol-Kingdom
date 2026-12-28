// A partida a dois pela rede. A mesma partida roda nas duas máquinas, passo a passo, com os
// comandos de cada um (rede/passo.js); daqui saem o começo combinado, a pausa, a espera, a volta
// de quem caiu e o fim. main.js pergunta a cada passo se pode andar (docs/multiplayer.md, seções
// 3 e 7).
//
//   const r = await app.online.comeca(sala, S)      S: o estado do lobby
//   const r = await app.online.volta(sala, recado)  esta página recarregou no meio do jogo
//   As duas aceitam uma receita depois: { confere(S) → S são ou null, descreve(S, semente) → spec,
//   sala() → o estado do lobby, quando S não é ele }. Sem ela, é a partida de quadra que a sala escolheu.
//   r = { placar: [time 0, time 1], report, motivo: 'fim' | 'saiu' | 'caiu', so, eleSaiu }
//       saiu: um dos dois largou · caiu: o outro seguiu sem mim, ou a partida não pôde começar
//       so: acabei o jogo sem o outro · eleSaiu: quem largou foi ele
//
// Enquanto dura, o canal certo do elo é daqui. Recados, todos com j:
//   cheguei  quem entrou espera a partida        partida { S, seed, meio }  o dono diz qual é
//   montei   aqui o campo está de pé             quero   { k }           por mim, segue (pausa, intervalo, entrada em campo, gol)
//   aba      { fora } escondeu a aba do jogo     sai                     larguei a partida
//   assiste  { k } sem ninguém em campo, quero ver o resto
//   conta    a espera acabou aqui: contamos juntos
//   sem      segui sem você                      volta   { v, S, seed, meio, fita, sala }  para quem recarregou (v: a versão do jogo)
//
// Pela rede vai só a escolha (S), a semente e, se a partida recomeça do meio, de onde: cada
// máquina descreve a partida por conta própria, e nada do que o outro manda vira time, camisa
// ou texto sem passar pela conferência.
import { SIM_DT } from '../config.js';
import { IDLE_INPUT } from '../sim/humanos.js';
import { Passo, resumoDe } from '../rede/passo.js';
import { VERSAO } from '../rede/versao.js';
import { PRAZO, Trato } from '../rede/trato.js';
import { Faixa } from '../ui/junto.js';
import { descreve } from './quadra.js';
import { newSeed } from './session.js';
import { salaBoa } from '../ui/screens/online/regras.js';

const { conta: CONTA, logo: LOGO, tela: TELA, paciencia: PACIENCIA, distraido: DISTRAIDO, resto: RESTO, juntas: JUNTAS } = PRAZO;
const DESISTE = 45000;    // ms: o outro nunca chegou a montar a partida
const AVISO = 3500;       // o tempo de ler que saiu de campo
const PULA = ['entrada', 'gol']; // o que passa sozinho e se pula juntos: a entrada em campo e a repetição
const FORA = { sub: 'Você saiu', red: 'Você foi expulso', lesionado: 'Você está machucado', suspenso: 'Você está suspenso', convocado: 'Você ficou fora da lista', reserva: 'Você ficou no banco' };

const QUADRA = { confere: (S) => { const q = salaBoa(S); return q && q.lugar ? q : null; }, descreve };
const lista = (v) => (Array.isArray(v) ? v : []);
const entre = (v, a, b) => (Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : a);
// De onde uma partida recomeça: placar, relógio e o que mais o modo tiver.
function meioBom(q) {
  if (!q || typeof q !== 'object') return null;
  const R = q.startRua, dois = (v, b) => [0, 1].map((i) => entre(lista(v)[i], 0, b)), poster = { title: 'Um segundo', info: 'Acertando a partida' };
  const placar = { startScore: dois(q.startScore, 99).map(Math.round), poster };
  return R && typeof R === 'object' ? { ...placar, startRua: { time: entre(R.time, 0, 3600), moral: dois(R.moral, 1), ouro: R.ouro === true } } : { ...placar, startMinute: Math.round(entre(q.startMinute, 0, 120)) };
}

class Junto {
  // jogo: o que main.js empresta (criaOnline). fim: recebe o resultado.
  constructor(jogo, sala, receita, fim) {
    Object.assign(this, { jogo, sala, receita, fim, elo: sala.elo, eu: sala.eu });
    this.spec = null; this.S = null; this.P = null;
    this.pedido = null;      // { S, seed, meio } da partida que corre
    this.montado = false; this.eleMontou = false;
    this.parou = null;       // { onde: 'pausa' | 'intervalo' | 'entrada' | 'gol' | 'fora' | 'espera' | 'sozinho', k, quem, desde }
    this.trato = new Trato(); // quem quer seguir de cada parada
    this.conta = 0;          // s até a bola voltar a rolar
    this.pausar = false;     // pedi pausa: vai no próximo comando
    this.parouEm = -JUNTAS;  // o passo da última pausa
    this.fora = false;       // a aba do outro está escondida
    this.so = false;         // sigo sem ele
    this.foi = ''; this.foiEm = 0; // por que saí de campo, e quando
    this.agora = performance.now(); this.desde = this.agora; this.chamei = -1e9;
    this.elo.onmsg = (m) => this.chega(m);
    this.elo.onestado = (e, mais = {}) => this.ligacao(e, mais);
  }

  get nome() { const g = this.spec ? this.spec.gente[1 - this.eu] : this.S && this.S.gente[1 - this.eu]; return (g && g.nome) || 'o outro'; }
  get ligado() { return this.elo.estado === 'aberto'; }
  manda(m) { if (this.elo.estado !== 'fechado') return this.elo.manda(m); return m; }

  // ---------- começo ----------

  comeca(S) { this.S = S; if (!this.ligado && this.elo.estado === 'fechado') this.acaba('caiu'); }

  // Quem recarregou a página: a partida e os comandos de todos até aqui vieram do outro.
  volta(m) { this.fita = m.fita; if (!this.recebe(m, { title: 'De volta', info: 'Alcançando a partida' })) { this.manda({ j: 'sai' }); this.acaba('caiu'); } }

  // Confere o pedido (o que chegou, e também o meu: as duas máquinas partem da mesma cópia) e monta.
  recebe(m, poster = null) {
    const S = this.receita.confere(m.S);
    if (!S) return false;
    this.S = S; this.pedido = { S, seed: Math.floor(entre(m.seed, 0, 0xffffffff)), meio: meioBom(m.meio) };
    this.monta({ ...this.receita.descreve(S, this.pedido.seed), ...this.pedido.meio }, poster);
    return true;
  }
  propoe(pedido) { if (!this.recebe(this.manda({ j: 'partida', ...pedido }))) this.acaba('caiu'); }

  monta(spec, poster) {
    this.spec = spec; this.montado = this.eleMontou = false; this.parou = null; this.conta = 0; this.desde = this.agora;
    if (this.P) this.P.fecha();
    this.P = null;
    const quit = { label: 'Sair da partida', title: 'Sair da partida?', text: `${this.nome} fica sabendo e pode seguir com a máquina no seu lugar.`, ok: 'Sair', run: () => this.sai() };
    // (Sem a comemoração do gol: ela é opção de cada um, e a partida tem de ser a mesma nos dois.)
    this.jogo.startMatch({ ...spec, ...(poster ? { poster } : null), lock: null, local: this.eu, online: true, comemora: false, quit });
  }

  // O campo está de pé aqui. Devolve true quando os dois podem começar.
  podeIr() {
    const { session } = this.jogo;
    if (!this.P) {
      const { elo, eu } = this;
      this.P = this.fita ? Passo.deFita(this.fita, { elo, eu }) : new Passo({ elo, eu, partida: this.spec.seed });
      this.fita = null;
      this.P.ondiverge = () => { if (eu === 0 && !this.so) this.acerta(); };
    }
    // Refaz a partida pela fita aos poucos, para a tela continuar viva.
    if (this.P.refazendo) {
      const ate = performance.now() + 12;
      while (this.P.refazendo && performance.now() < ate) session.refaz(...this.P.tira());
      this.refeito = this.P.refazendo ? 0 : 1;
      if (!this.refeito) return false;
      session.refeita(); this.conta = CONTA; this.eleMontou = true; // (ele nunca saiu do campo)
    }
    if (!this.montado) { this.montado = true; this.desde = this.agora; this.manda({ j: 'montei' }); }
    return this.eleMontou;
  }

  // As contas das duas máquinas não bateram: recomeça do placar e do relógio do dono, com saída de bola.
  acerta() {
    const m = this.jogo.session.match, Q = m.rua;
    const meio = Q ? { startRua: { time: m.time, moral: Q.moral.slice(), ouro: Q.ouro } } : { startMinute: Math.floor(m.clock()) };
    this.propoe({ S: this.S, seed: newSeed(), meio: { startScore: m.score, ...meio } });
  }

  // ---------- a cada quadro ----------

  quadro(agora, dt) {
    this.agora = agora;
    const { P, elo } = this, { faixa } = this.jogo, estado = this.jogo.state();
    if (P) P.quadro(agora);
    if (this.conta > 0 && estado === 'play') { this.conta = Math.max(0, this.conta - dt); faixa.conta(Math.ceil(this.conta)); }
    if (this.so) { faixa.espera(''); return; }

    // Ainda sem a partida: quem entrou chama; e ninguém espera para sempre.
    if (!this.spec && this.eu === 1 && agora - this.chamei > 1000) { this.chamei = agora; this.manda({ j: 'cheguei' }); }
    if (!this.eleMontou) {
      const ja = agora - this.desde;
      faixa.espera(this.montado || !this.spec ? (ja > LOGO * 4 ? `Esperando ${this.nome}` : '') : '');
      if (ja > DESISTE && (this.montado || !this.spec)) this.acaba('caiu');
      return;
    }
    if (!P) return;
    const falta = estado === 'play' && !this.conta ? P.esperando : 0;
    // Fora de campo, o aviso passa logo: o resto é assistir.
    const fora = this.jogo.session.match.U.lockOut;
    if (fora !== this.foi && estado === 'play') { this.foi = fora; this.foiEm = agora; }
    const pula = this.parou && PULA.includes(this.parou.onde);
    faixa.espera(falta > LOGO || (pula && this.quero) ? `Esperando ${this.nome}` : pula && this.eleQuer ? `${this.nome} quer pular` : fora && estado === 'play' && agora - this.foiEm < AVISO ? `${FORA[fora]}. ${this.nome} joga pelos dois` : '');
    faixa.sinal(estado === 'play' && elo.estado === 'aberto' ? (elo.ping.ida + 2 * elo.ping.treme > 260 ? 2 : elo.ping.ida + 2 * elo.ping.treme > 160 ? 1 : 0) : 0);
    if (falta > TELA) this.para('espera');

    const p = this.parou;
    if (!p) return;
    if (PULA.includes(p.onde)) { if (estado === 'play') { this.parou = null; this.trato.esquece(p.k); } return; } // acabou sozinha
    // Os comandos dele voltaram. Ele conta comigo: quem acabasse antes ficaria esperando o outro de novo.
    if (p.onde === 'espera' && this.ligado && !this.eleVolta && P.pronto()) { this.manda({ j: 'conta' }); this.segue(); }
    // Um quer voltar e o outro largou o controle: quem está com a aba à vista volta por ele.
    else if ((p.onde === 'pausa' || p.onde === 'intervalo') && !document.hidden) {
      const dele = this.trato.dele(p.k);
      if (dele && !this.trato.meu(p.k) && agora - dele > DISTRAIDO) this.quer();
    }
    const s = Math.floor((agora - p.desde) / 1000);
    if (s !== p.s) { p.s = s; if (this.jogo.state() !== 'play' && ['espera', 'pause', 'halftime'].includes(this.jogo.flow.cur)) this.jogo.flow.refresh(); }
  }

  // Um passo da partida. Devolve false se o jogo tem de esperar.
  passo() {
    const { P } = this, { session, input } = this.jogo;
    if (this.conta > 0 || !P || !P.pronto()) return false;
    const inp = input.sample();
    inp.pausa = this.pausar || !!(inp.startPressed || inp.pausePressed);
    if (inp.pausa) this.pausar = false;
    P.grava(session.vira(inp));
    const c = P.tira();
    session.tick(...c);
    if (P.t % 60 === 0 && !this.so) P.confere(P.t, resumoDe(session.match));
    if ((c[0].pausa || c[1].pausa) && P.t - this.parouEm > JUNTAS && this.jogo.state() === 'play') { this.parouEm = P.t; this.para('pausa', c[0].pausa ? 0 : 1); }
    return true;
  }

  // ---------- paradas ----------

  // Pausa pedida de fora do passo (controle desligado, aba escondida). Com a aba escondida os
  // quadros param: o comando já vai agora, para o outro parar também.
  pedePausa() {
    if (this.jogo.state() !== 'play') return;
    if (document.hidden && this.P && !this.so && this.eleMontou) this.P.grava({ ...IDLE_INPUT, pausa: true }); else this.pausar = true;
  }
  escondeu(fora) { this.manda({ j: 'aba', fora }); }

  // k diz de que parada se fala: o recado do outro pode chegar antes de eu parar.
  para(onde, quem = -1) {
    const m = this.jogo.session.match, k = `${onde}${onde === 'pausa' ? this.P.t : m.score[0] + m.score[1]}`;
    this.parou = { onde, k, quem, desde: this.agora, s: 0 };
    if (onde === 'intervalo' || PULA.includes(onde)) { this.veSeSegue(); return; } // main.js já trocou a tela
    this.jogo.setState('paused');
    this.jogo.flow.reset({ pausa: 'pause', fora: 'lockout' }[onde] || onde, { how: m.U.lockOut });
    if (onde === 'fora' && this.assistir === k) { this.segue(false); return; }
    if (this.so) this.trato.eleQuer(k, this.agora); // sozinho, só falta eu
  }

  // Carreira em dupla: um saiu de campo. Enquanto o outro joga, quem saiu assiste. Sem nenhum dos
  // dois, param juntos: o resultado sai na hora se os dois quiserem; se um quer ver, os dois veem.
  foraDeCampo() { if (this.jogo.session.match.users.every((u) => u.lockOut)) this.para('fora'); }
  assiste() { const { k } = this.parou; this.manda({ j: 'assiste', k }); this.segue(false); }

  // Por mim, segue: na pausa e no intervalo a bola volta quando os dois quiserem, e os dois
  // juntos pulam a entrada em campo e a repetição.
  quer() {
    const p = this.parou;
    if (!p || p.onde === 'espera' || p.onde === 'sozinho') return;
    if (!this.trato.quero(p.k, this.agora)) return;
    if (!this.so) this.manda({ j: 'quero', k: p.k });
    this.veSeSegue();
    if (this.parou && this.jogo.flow.cur) this.jogo.flow.refresh();
  }
  get quero() { return !!this.parou && !!this.trato.meu(this.parou.k); }
  get eleQuer() { return !!this.parou && !!this.trato.dele(this.parou.k); }

  veSeSegue() {
    const p = this.parou;
    if (!p || !this.trato.juntos(p.k, this.so)) return;
    this.trato.esquece(p.k);
    if (PULA.includes(p.onde)) { this.parou = null; this.jogo.pula(); }
    else if (p.onde === 'fora') { this.parou = null; this.jogo.session.finishEarly(); }
    else this.segue(p.onde === 'pausa');
  }
  segue(conta = true) { this.parou = null; this.conta = conta ? CONTA : 0; if (this.P) this.P.desde = 0; this.jogo.setState('play'); }

  // ---------- o outro ----------

  ligacao(estado, { novo = false } = {}) {
    if (this.so) { if (estado === 'aberto' && novo) this.manda({ j: 'sem' }); return; }
    if (estado === 'fechado') { this.foiEmbora(); return; }
    if (estado === 'aberto' && novo && this.P && this.eleMontou) {
      // A página dele recomeçou: refaz a partida pela fita. Aqui o jogo está parado por falta de comando.
      this.eleVolta = true;
      this.manda({ j: 'volta', v: VERSAO, ...this.pedido, fita: this.P.fita(), sala: this.receita.sala ? this.receita.sala() : null });
    }
    if (estado === 'caiu' && this.P && this.eleMontou && this.jogo.state() === 'play') this.para('espera');
    else if (this.jogo.flow.cur === 'espera') this.jogo.flow.refresh();
  }

  chega(m) {
    if (!m || typeof m !== 'object') return;
    switch (m.j) {
      case 'cheguei': if (this.eu === 0 && !this.spec) this.propoe({ S: this.S, seed: newSeed(), meio: null }); break;
      case 'partida': if (this.eu === 1) this.recebe(m); break;
      case 'montei':
        if (this.eleVolta) { this.eleVolta = false; if (this.parou && this.parou.onde === 'espera') this.segue(); } else this.eleMontou = true;
        break;
      case 'quero': {
        if (typeof m.k !== 'string') break;
        this.trato.eleQuer(m.k, this.agora);
        this.veSeSegue();
        if (this.parou && this.jogo.flow.cur) this.jogo.flow.refresh();
        break;
      }
      case 'assiste': this.assistir = m.k; if (this.parou && this.parou.k === m.k) this.segue(false); break;
      case 'conta': if (this.parou ? this.parou.onde === 'espera' && !this.eleVolta : this.P && this.eleMontou && this.jogo.state() === 'play') this.segue(); break;
      case 'aba': this.fora = !!m.fora; if (this.jogo.flow.cur) this.jogo.flow.refresh(); break;
      case 'sai': this.foiEmbora(); break;
      case 'sem': this.acaba('caiu'); break;
    }
  }

  // Há quanto tempo (ms) estou parado por causa dele, e se já dá para decidir sozinho.
  get espera() {
    const p = this.parou, ms = p ? this.agora - p.desde : 0;
    return { ms, falta: Math.max(0, Math.ceil((PACIENCIA - ms) / 1000)), caiu: !this.ligado, fora: this.fora, voltando: !!this.eleVolta };
  }

  // Largou a partida ou a sala: quem ficou escolhe se segue contra a máquina.
  foiEmbora() {
    if (this.so) return;
    this.eleSaiu = true;
    if (!this.P || !this.eleMontou) { this.acaba('caiu'); return; }
    if (this.parou && PULA.includes(this.parou.onde)) this.jogo.pula();
    this.para('sozinho');
  }
  segueSo() {
    this.so = true;
    if (this.ligado) this.manda({ j: 'sem' });
    this.P.segueSozinho(); this.jogo.session.match.vaiEmbora(1 - this.eu);
    this.jogo.hud.setMatch(this.jogo.session);
    this.segue();
  }
  sai() { this.manda({ j: 'sai' }); this.acaba('saiu'); }
  deixaSala() { this.sai(); this.sala.sai(); }

  // ---------- fim ----------

  acaba(motivo) {
    if (!this.fim) return;
    const { session, faixa } = this.jogo, fim = this.fim, jogou = !!this.P;
    this.fim = null; this.fimEm = this.agora;
    this.jogo.larga(); // (podia estar ainda no cartaz)
    faixa.limpa();
    this.elo.onmsg = () => {}; this.elo.onestado = () => {};
    if (motivo !== 'fim') this.jogo.setState('fulltime');
    fim({ placar: jogou ? session.match.score.slice() : [0, 0], report: jogou ? session.report() : null, motivo, so: !!this.so, eleSaiu: !!this.eleSaiu });
  }

  // Acabou aqui, mas o outro pode ainda esperar os meus últimos comandos.
  resta(agora) {
    if (agora - this.fimEm > RESTO || !this.P) return false;
    this.P.quadro(agora);
    return true;
  }
}

// jogo: { session, input, flow, hud, state(), setState(s), startMatch(spec), pula(), larga() }
//       pula: acaba com a entrada em campo ou a repetição · larga: esquece a partida que estava
//       para começar
export function criaOnline(jogo) {
  jogo.faixa = new Faixa();
  let atual = null, resto = null;
  const abre = (sala, receita, vai) => new Promise((fim) => {
    const j = atual = new Junto(jogo, sala, receita, (r) => { atual = null; resto = j; fim(r); });
    resto = null; vai(j);
  });
  const quadro = (agora, dt) => { if (atual) atual.quadro(agora, dt); else if (resto && !resto.resta(agora)) resto = null; };
  // Aba escondida: o navegador para os quadros, mas os comandos já gravados ainda têm de chegar.
  let relogio = 0;
  document.addEventListener('visibilitychange', () => {
    clearInterval(relogio);
    if (document.hidden) relogio = setInterval(() => quadro(performance.now(), 0), 250);
    if (atual) atual.escondeu(document.hidden);
  });
  return {
    get atual() { return atual; },
    get ritmo() { return atual && atual.P ? atual.P.ritmo : 1; },
    comeca: (sala, S, receita = QUADRA) => abre(sala, receita, (j) => j.comeca(S)),
    volta: (sala, recado, receita = QUADRA) => abre(sala, receita, (j) => j.volta(recado)),
    quadro,
  };
}

// Quanto tempo de jogo cabe num quadro que ficou esperando: não dispara a recuperar depois.
export const FOLGA = 2 * SIM_DT;

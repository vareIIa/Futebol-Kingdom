// Um jogo da cidade jogado a dois, cada um no seu computador: as duas máquinas fazem a mesma conta,
// passo a passo, e só os comandos viajam (rede/passo.js; docs/multiplayer.md, seções 3 e 8). Daqui
// saem o começo combinado, a contagem, a espera, a pausa, a volta de quem caiu ou recarregou a
// página e o que acontece quando um sai. Kart, altinha e baliza usam este mesmo condutor.
//
//   const D = new Dupla(dupla, jogo, { sub, conta });
//       dupla: { elo, eu, gente: [{ nome, cor, look, height, numero }, …], semente }, igual nas duas (menos elo e eu)
//       sub: passos da conta por comando (o comando sai 60 vezes por segundo) · conta: 3, 2, 1 antes de começar
//   D.comeca()       a cena está de pé e a pessoa quer jogar: começa quando os dois disserem isso
//   D.quadro(dt)     todo quadro; roda os passos que couberem · D.resto: de 0 a 1, entre um passo e o próximo
//   D.pedePausa() · D.quer()    pausa que para os dois no mesmo passo · por mim, volta
//   D.denovo()       por mim, outra rodada · D.segueSo(true)   sigo sem ele · D.sai()   vou embora · D.fecha()
//   D.parou          null ou { onde: 'pausa' | 'espera', quem, desde } · D.quero, D.eleQuer, D.espera   para a tela
//   D.so             o outro se foi: jogo sozinho · D.fim   a conta acabou · D.foiEle   ele encerrou depois do fim
//   D.corre          o outro já está jogando: esta página recarregou no meio, é para entrar direto
//
// O que o jogo dá: regra() → o que decide a conta, em números · adota(regra, rodada) monta a conta com ela ·
// le(n) → o comando de agora (nomes de rede/passo.js) · anda(cmds, sub, dt) um passo · numeros() o estado,
// para conferir · acabou · larga(i) a pessoa i se foi · pausa(p) · refeita() a conta alcançou a do outro,
// e enquanto não alcança jogo.mudo · avisos.
//
// Recados no canal certo, todos com { j: 'jogo', n: semente, de: esta página, a }:
//   oi · jogando              cheguei · já estou no meio do jogo
//   montei { v, regra, ouvi } a cena está de pé (a regra é a da pessoa 0)
//   volta { regra, rodada, t, parou, fita } · voltei   para quem recarregou · alcancei
//   quero { k } · aba { fora } · sai · sem    por mim, segue · escondeu a aba · fui embora · segui sem você
// O que não é `jogo` passa para quem cuidava do elo antes, que o recebe de volta em fecha().
import { Passo } from '../rede/passo.js';
import { PRAZO, Trato } from '../rede/trato.js';
import { VERSAO } from '../rede/versao.js';
import { Faixa } from '../ui/junto.js';

const PASSO = 1 / 60, NADA = Object.freeze({});
const escondida = () => typeof document !== 'undefined' && document.hidden;

// Resumo de uma lista de números, para as duas máquinas compararem o estado.
const F = new Float64Array(1), U = new Uint32Array(F.buffer);
export function soma(L) {
  let h = 2166136261;
  for (const v of L) { F[0] = v; h = Math.imul(h ^ U[0], 16777619); h = Math.imul(h ^ U[1], 16777619); }
  return h >>> 0;
}

export class Dupla {
  constructor({ elo, eu, gente, semente, faixa = null, relogio = () => performance.now() }, jogo, { sub = 1, conta = true } = {}) {
    Object.assign(this, { elo, eu, gente, semente, relogio, jogo, sub, contar: conta, h: PASSO / sub, faixa: faixa || new Faixa() });
    this.minha = String(Math.floor(Math.random() * 1e9)); this.dele = ''; // cada página que abre é outra: é como se sabe que ele recarregou
    this.T = new Trato(); this.rodada = 0; this.regra = null; this.P = null; this.cmds = null;
    this.pronta = false; this.corre = false; this.parou = null; this.pausar = false; this.so = false; this.fim = false; this.foiEle = false;
    this.fora = false; this.eleVolta = false; this.divergiu = false; this.conta = 0; this.acc = 0; this.vez = 0; this.parouEm = -PRAZO.juntas;
    this.agora = relogio(); this.desde = this.agora; this.chamei = -1e9;
    this.antes = { onmsg: elo.onmsg, onestado: elo.onestado };
    elo.onmsg = (m) => this.chega(m); elo.onestado = (e, mais) => this.ligacao(e, mais);
    // Aba escondida: o navegador para os quadros, mas os comandos já gravados ainda têm de chegar.
    this.some = () => { clearInterval(this.bate); if (escondida()) this.bate = setInterval(() => { if (this.P && !this.so) this.P.quadro(this.relogio()); }, 250); this.manda('aba', { fora: escondida() }); };
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', this.some);
    this.manda('oi');
  }

  get nome() { return this.gente[1 - this.eu].nome; }
  get ligado() { return this.elo.estado === 'aberto'; }
  get resto() { return Math.min(1, this.acc / this.h); }
  // Que hora é na tela, em passos: os que já rodaram e a fração do próximo.
  get hora() { return { n: this.P ? this.P.t : 0, f: this.resto }; }
  manda(a, mais) { if (this.elo.estado !== 'fechado') this.elo.manda({ j: 'jogo', n: this.semente, de: this.minha, a, ...mais }); }

  // ---------- começo ----------

  comeca() { if (this.pronta) return; this.pronta = true; this.desde = this.agora; if (this.elo.estado === 'fechado') this.so = true; this.chama(); this.podeIr(); }
  chama() { this.chamei = this.agora; if (!this.so) this.manda('montei', { v: VERSAO, ouvi: !!this.dele, regra: this.eu === 0 ? this.jogo.regra() : null }); }
  podeIr() {
    if (!this.pronta || this.P || !(this.dele || this.so)) return;
    if (this.eu === 0 || !this.regra) this.regra = this.jogo.regra();
    this.monta(new Passo({ elo: this.elo, eu: this.eu, partida: this.partida })); this.conta = this.contar ? PRAZO.conta : 0;
    if (this.so) { this.P.segueSozinho(); this.jogo.larga(1 - this.eu); }
  }
  get partida() { return (this.semente + this.rodada * 7919) & 0xffff; }
  monta(P) {
    this.P = P; this.jogo.adota(this.regra, this.rodada); this.acc = 0; this.vez = 0; this.fim = false; this.parou = null; this.parouEm = -PRAZO.juntas; this.faixa.espera('');
    // As contas não bateram (só com versões diferentes do jogo): cada um termina a sua.
    P.ondiverge = () => { this.divergiu = true; if (!this.fim) this.segueSo(true); };
  }

  // Quem recarregou a página: a regra e os comandos de todos até aqui vieram do outro.
  volta(m) {
    this.dele = m.de; this.regra = m.regra; this.rodada = m.rodada; let P;
    try { P = Passo.deFita(m.fita, { elo: this.elo, eu: this.eu }); } catch (e) { console.error(e); this.manda('sem'); this.so = true; this.podeIr(); return; }
    this.monta(P); this.ate = m.t; this.paradoEm = m.parou; this.jogo.mudo = true;
  }
  // Refaz a conta aos poucos, para a tela continuar viva.
  refaz() {
    const { P, jogo } = this, ate = performance.now() + 12;
    while (P.t < this.ate && performance.now() < ate) { const c = P.tira(); for (let s = 0; s < this.sub; s++) jogo.anda(c, s, this.h); if (c[0].pausa || c[1].pausa) this.parouEm = P.t; }
    if (P.t < this.ate) return;
    this.ate = 0; jogo.mudo = false; jogo.refeita(); this.manda('voltei'); this.faixa.espera('');
    if (this.paradoEm) this.para('pausa', this.paradoEm.quem, this.paradoEm.k); else this.conta = PRAZO.conta;
  }

  // ---------- a cada quadro ----------

  quadro(dt) {
    const agora = this.agora = this.relogio(), { P, faixa } = this;
    if (!P) { if (!this.pronta) return; if (agora - this.chamei > 1000) this.chama(); faixa.espera(agora - this.desde > PRAZO.logo * 4 ? `Esperando ${this.nome}` : ''); return; }
    if (!this.so && !(this.fim && agora - this.fimEm > PRAZO.resto)) P.quadro(agora); // (depois do fim, ele ainda pode esperar os meus últimos comandos)
    if (this.ate) { faixa.espera('Alcançando o jogo'); this.refaz(); return; }
    if (this.parou) { this.vigia(agora); return; }
    if (this.conta > 0) { this.conta = Math.max(0, this.conta - dt); faixa.conta(Math.ceil(this.conta)); return; }
    this.acc = Math.min(this.acc + Math.min(dt, 0.1) * P.ritmo, 0.2);
    while (this.acc >= this.h && !this.parou) { if (!this.passo()) { this.acc = Math.min(this.acc, 2 * this.h); break; } this.acc -= this.h; }
    const falta = this.fim || this.so ? 0 : P.esperando; faixa.espera(falta > PRAZO.logo ? `Esperando ${this.nome}` : '');
    if (falta > PRAZO.tela && !this.parou) this.para('espera');
  }

  passo() {
    const { P, jogo } = this;
    if (this.fim) { jogo.anda([NADA, NADA], 0, this.h); return true; } // ninguém mais joga: o resto é paisagem, cada um na sua tela
    if (!this.vez) {
      if (!P.pronto()) return false;
      const c = jogo.le(P.t); if (this.pausar) { c.pausa = true; this.pausar = false; }
      P.grava(c); this.cmds = P.tira();
    }
    const c = this.cmds; jogo.anda(c, this.vez, this.h); if ((this.vez = (this.vez + 1) % this.sub)) return true;
    if (P.t % 60 === 0 && !this.so) P.confere(P.t, soma(jogo.numeros()));
    if (jogo.acabou) { this.fim = true; this.fimEm = this.agora; return true; }
    if ((c[0].pausa || c[1].pausa) && P.t - this.parouEm > PRAZO.juntas) { this.parouEm = P.t; this.para('pausa', c[0].pausa ? 0 : 1); }
    return true;
  }

  // ---------- paradas ----------

  // Com a aba escondida os quadros param: o comando vai já, para o outro parar também.
  pedePausa() { if (!this.P || this.parou || this.fim || this.ate) return; if (escondida() && !this.so) this.P.grava({ pausa: true }); else this.pausar = true; }
  para(onde, quem = -1, k = `${onde}${this.P.t}`) { this.parou = { onde, quem, k, desde: this.agora }; this.jogo.pausa(true); this.faixa.espera(''); this.veSeSegue(); }
  segue() { this.parou = null; this.conta = PRAZO.conta; this.jogo.pausa(false); }
  vigia(agora) {
    const p = this.parou;
    if (p.onde === 'espera') { if (this.ligado && !this.eleVolta && this.P.pronto()) this.segue(); return; }
    // Um quer voltar e o outro largou o controle: quem está com a aba à vista volta por ele.
    const d = this.T.dele(p.k); if (d && !this.T.meu(p.k) && !escondida() && agora - d > PRAZO.distraido) this.quer();
  }
  quer() { const p = this.parou; if (!p || p.onde !== 'pausa' || !this.T.quero(p.k, this.agora)) return; if (!this.so) this.manda('quero', { k: p.k }); this.veSeSegue(); }
  veSeSegue() {
    const p = this.parou, k = p ? p.k : this.fim ? `denovo${this.rodada}` : ''; if (!k || !this.T.juntos(k, this.so)) return;
    this.T.esquece(k); if (p) this.segue(); else this.outra();
  }
  get chave() { return this.parou ? this.parou.k : `denovo${this.rodada}`; }
  get quero() { return !!this.T.meu(this.chave); }
  get eleQuer() { return !!this.T.dele(this.chave); }
  // Há quanto tempo (ms) estou parado por causa dele, e quanto falta para poder decidir sozinho (s).
  get espera() { const ms = this.agora - (this.parou ? this.parou.desde : this.desde); return { ms, falta: Math.max(0, Math.ceil((PRAZO.paciencia - ms) / 1000)), caiu: !this.ligado, fora: this.fora, voltando: this.eleVolta }; }

  // Mais uma rodada: outra conta, no mesmo mundo.
  denovo() { if (!this.fim || !this.T.quero(this.chave, this.agora)) return; if (!this.so) this.manda('quero', { k: this.chave }); this.veSeSegue(); }
  outra() {
    this.rodada++; this.P.fecha(); this.monta(new Passo({ elo: this.elo, eu: this.eu, partida: this.partida })); this.conta = this.contar ? PRAZO.conta : 0;
    if (this.so) { this.P.segueSozinho(); this.jogo.larga(1 - this.eu); }
    this.jogo.outra();
  }

  // ---------- o outro ----------

  ligacao(estado, mais) {
    this.antes.onestado(estado, mais); if (this.so) return;
    if (estado === 'fechado') this.foiEmbora(); else if (estado === 'caiu' && this.P && !this.parou && !this.fim && !this.ate) this.para('espera');
  }
  chega(m) {
    if (!m || m.j !== 'jogo') { this.antes.onmsg(m); return; }
    if (m.n !== this.semente || this.so) return;
    switch (m.a) {
      case 'oi': if (this.P && !this.fim) this.manda('jogando'); break;
      case 'jogando': if (!this.P) this.corre = true; break;
      case 'montei':
        if (m.v !== VERSAO) { this.divergiu = true; this.segueSo(true); break; }
        if (this.P && m.de !== this.dele) { // é outra página: ele recarregou no meio
          if (this.fim) { this.manda('sem'); break; }
          this.dele = m.de; this.eleVolta = true; const p = this.parou; if (!p) this.para('espera');
          this.manda('volta', { regra: this.regra, rodada: this.rodada, t: this.P.t, parou: p && p.onde === 'pausa' ? { k: p.k, quem: p.quem } : null, fita: this.P.fita() }); break;
        }
        this.dele = m.de; if (!this.P && this.eu === 1) this.regra = m.regra; if (!m.ouvi && this.pronta) this.chama(); this.podeIr(); break;
      case 'volta': if (!this.P && this.pronta) this.volta(m); break;
      case 'voltei': this.eleVolta = false; if (this.parou && this.parou.onde === 'espera') this.segue(); break;
      case 'quero': this.T.eleQuer(String(m.k), this.agora); this.veSeSegue(); break;
      case 'aba': this.fora = !!m.fora; break;
      case 'sai': this.foiEmbora(); break;
      case 'sem': this.segueSo(); break;
    }
  }
  foiEmbora() { if (this.fim) { this.foiEle = true; return; } this.segueSo(); }
  // Daqui em diante só há eu: o lugar dele fica com a máquina.
  segueSo(avisa = false) {
    if (this.so) return; if (avisa && this.ligado) this.manda('sem'); this.so = true; this.eleVolta = false; if (!this.P) { this.podeIr(); return; }
    this.P.segueSozinho(); this.jogo.larga(1 - this.eu); this.jogo.avisos.push({ tipo: 'largou', nome: this.nome }); if (this.parou) this.segue(); this.faixa.espera('');
  }
  sai() { this.manda('sai'); this.fecha(); }
  // Devolve o elo a quem cuidava dele.
  fecha() {
    if (this.fechou) return; this.fechou = true; this.elo.onmsg = this.antes.onmsg; this.elo.onestado = this.antes.onestado; if (this.P) this.P.fecha(); this.faixa.limpa();
    clearInterval(this.bate); if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', this.some);
  }
}

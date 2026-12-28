// A carreira em dupla do lado das telas: liga a Parceria (src/career/parceria.js) à carreira aberta
// (nucleo.js). As telas chamam K e run como na carreira de um; o que muda por causa do outro entra
// por aqui, e o que é dos dois vira voto.
//
//   const D = new Ligacao({ flow, app, run, ses, fim })   ses: a sala (online/sessao.js), já em 'mundo'
//   D.junto          os dois estão na carreira, com a mesma conta
//   D.nome · D.presenca                o outro: o nome e onde está
//   D.falta          por que ele não está: 'caiu' | 'saiu' | 'fechou' (a sala) | 'mesa' (voltou para
//                    ela) | 'campo' (segue na partida que larguei) | ''
//   D.votos()        [eu, ele] na decisão da vez · D.vota(jeito)   escolhe, muda ou desfaz
//   D.chama(id, modo) convida para um programa da cidade · D.desiste() · D.chamei   o convite no ar, ou null
//   D.companhia      nos programas que dão para dois, ir junto (a chave da tela do lugar)
//   D.pausa()        a sala por cima da carreira · D.sai('sala' | 'saiu')
//   D.ouve           quem redesenha a faixa do rodapé quando algo muda
//
// O elo é um só para a sala, a carreira, a partida e os jogos da cidade. Aqui, o que é da sala (l)
// vai para ses e o resto para a Parceria; enquanto dura uma partida ou um jogo da cidade, ele é deles.
import { ondeEstou } from './pecas.js';
import { seedOf } from '../pecas.js';

const OLHA = 250;        // ms entre duas olhadas em onde estou
const CARTAZ = 1800;     // ms que o cartaz com os dois nomes fica, por mais rápida que seja a ligação
const DEMORA = 12000;    // ms até a abertura oferecer a volta
const SUMULA = 6000;     // o dono não mandou o resultado da partida: entra o meu, que é o mesmo
const VOTOS = [null, null];

export class Ligacao {
  // recado: recarreguei a página no meio de um jogo da carreira, e ele corre do outro lado (app/online.js)
  constructor({ flow, app, run, ses, fim, recado = null }) {
    const { sala, S } = ses, C = S.carreira, G = C.qual === 'nova' ? null : C.guardadas.find((g) => g.id === C.qual);
    Object.assign(this, { flow, app, run, K: run.K, ses, sala, fim, C, recado });
    this.pessoas = G ? G.pessoa : [0, 1];       // por lugar da sala: qual das duas pessoas da carreira ele é
    this.eu = this.pessoas[sala.eu];
    this.id = G ? G.id : S.semente >>> 0;
    this.P = null; this.slot = null; this.emCampo = false; this.larguei = ses.semMim; this.perguntei = false; this.desde = performance.now();
    this.companhia = true;                      // nos programas que dão para dois, chamar o outro
    this.lida = Math.max(0, ...S.conversa.map((f) => f.n)); // a última frase que já vi na sala
    this.ouve = () => {};
    this.relogio = setInterval(() => this.olha(), OLHA);
  }

  get junto() { return !!this.P && this.P.estado === 'junto'; }
  get nome() { const P = this.P; return P && P.dele ? P.dele.players[P.dele.me.id].name : (this.ses.S.gente[1 - this.sala.eu] || this.sala.outro || { nome: 'o outro' }).nome; }
  get presenca() { return this.junto ? this.P.presenca : null; }
  get falta() {
    const { sala, ses } = this;
    if (this.junto || this.emCampo) return '';
    return sala.estado === 'fechada' ? 'fechou' : !sala.outro ? 'saiu' : ses.S.fase === 'carreira' ? 'mesa' : this.larguei ? 'campo' : 'caiu';
  }
  // O lugar da sala de cada um: é ele que dá a cor.
  lugar(ele) { return ele ? 1 - this.sala.eu : this.sala.eu; }

  // ---------- abrir e fechar ----------

  // A carreira guardada aqui, ou a que o outro tem, ou uma nova. Devolve o que impede, ou null.
  abre(recado = this.recado) {
    const { K, C, sala, ses, flow } = this, minha = K.listSaves().find((s) => s.dupla && s.id === this.id), r = minha ? K.loadCareer(minha.slot) : null;
    if (r && !r.ok) return r.message;
    this.slot = minha ? minha.slot : K.freeSlot();
    if (!this.slot) return 'As seis vagas estão cheias. Apague uma carreira e volte.';
    const pessoa = (i) => { const g = ses.S.gente[this.pessoas.indexOf(i)]; return { ...g.craque, comeco: C.comeco, coracao: g.coracao || null }; }, chama = !r && !this.eu && (ses.minhas || []).find((g) => g.id === this.id && g.chama);
    const M = r ? r.M : chama ? this.levo(chama.slot, pessoa(1)) : C.qual === 'nova' && this.eu === 0 ? K.newCareer({ mode: 'dupla', seed: this.id, jogadores: [pessoa(0), pessoa(1)], options: { difficulty: C.difficulty, duration: C.duration } }) : null;
    if (chama && !M) return 'A sua carreira não pode receber ninguém agora. Abra a semana dela e chame de novo.';
    const P = this.P = new K.Parceria({ elo: sala.elo, eu: this.eu, M, pend: r && r.eu === this.eu ? r.pend : [] });
    P.onestado = (e) => this.estado(e);
    P.onmuda = (ordem, saida) => this.mudou(ordem, saida);
    P.onpresenca = () => { if (['car-semana', 'car-lugar'].includes(flow.cur) && !this.emCampo) this.releia(); this.ouve(); };
    P.onvoto = (k) => this.voto(k);
    P.onacordo = (k, v) => this.acordo(k, v);
    sala.onestado = (e) => this.daSala(e);
    ses.onmuda = (o) => this.daMesa(o);
    this.reparte();
    if (recado && this.volta(recado)) return null;
    this.estado(P.estado);
    return null;
  }
  // A minha carreira de um vira a dos dois, numa cópia: a de um fica na vaga dela.
  levo(slot, quem) { const r = this.K.loadCareer(slot); return r.ok ? this.K.chama(r.career, quem, this.id) : null; }
  // O elo tem um dono por vez: P.prende() o pega inteiro, e aqui se separa o que é da sala e o que
  // é de um jogo que ele ainda joga (recarreguei a página no meio).
  reparte() {
    const { P, ses } = this;
    this.sala.elo.onmsg = (m) => {
      if (m && m.j === 'volta') this.volta(m);
      else if (m && m.j === 'sem') { this.larguei = true; this.flow.refresh(); }
      else if (m && typeof m.l === 'string') ses.chega(m); else P.chega(m);
    };
  }
  // Quem chegou à sala enquanto o elo era do jogo falou sozinho: a sessão se apresenta de novo.
  prende() { this.P.prende(); this.reparte(); if (this.ses.aberto) this.ses.apresenta(); }
  // O jogo da cidade a dois (jogos/dupla.js): o que ele precisa saber de quem joga.
  get gente() {
    const { P, run } = this, V = [P.c, P.dele];
    if (this.eu) V.reverse();
    return V.map((v, i) => { const p = run.c.players[v.me.id]; return { nome: p.name, cor: [0xffd23f, 0x3fc8ff][this.pessoas.indexOf(i)], look: p.look, height: p.height, numero: p.num || 10 }; });
  }

  entra() {
    const falta = CARTAZ - (performance.now() - this.desde), { run, app, flow } = this;
    if (run.c || !this.junto || flow.cur !== 'car-abrindo') return;
    if (falta > 0) { setTimeout(() => this.entra(), falta); return; }
    run.dupla = this; app.dupla.liga(this); run.open(this.P.c, this.slot); this.ouve();
  }

  sai(como) {
    const { run, P, flow } = this;
    clearInterval(this.relogio);
    if (run.c) run.save();
    if (P) P.fecha();
    this.sala.onestado = () => {}; this.sala.elo.onmsg = () => {}; this.ses.onmuda = () => {};
    run.larga(); this.app.dupla.solta();
    while (flow.modals.length) flow.done(null);
    this.fim(como);
  }
  pausa() { this.flow.modal(this.app.dupla.telaPausa, { D: this }); }

  // ---------- o outro ----------

  estado(e) {
    if (e === 'outra') { this.flow.toast('Do outro lado, a carreira guardada não é esta. Escolham de novo na mesa.', { type: 'erro', seconds: 6 }); this.sai('sala'); return; }
    if (e === 'junto') { this.larguei = this.perguntei = false; if (!this.run.c) { this.entra(); return; } }
    this.acorda();
  }
  // A sala por baixo: quem saiu dela, ou quem a fechou.
  daSala(e) {
    this.ses.ligacao(e);
    if (e === 'fechada' && !this.run.c) { this.sai('saiu'); return; }
    this.acorda();
  }
  // A conversa da sala chega por cima de qualquer tela.
  daMesa(o) {
    const { S } = this.ses, novas = S.conversa.filter((f) => f.n > this.lida);
    if (novas.length) this.lida = novas[novas.length - 1].n;
    if (!this.emCampo) for (const f of novas) if (f.de === 1 - this.sala.eu) this.flow.toast(f.texto, { title: this.nome, seconds: 5 });
    if (o.has('fase')) this.acorda();
  }
  acorda() { if (this.run.c && !this.emCampo) this.releia(); this.ouve(); }

  // Uma ordem dele chegou (ou o estado inteiro foi trocado). Só a parada nova troca de tela: quem
  // está no meio de uma conversa, numa loja ou assinando continua onde estava.
  mudou(ordem, saida) {
    const { run, flow, K } = this;
    if (!run.c || this.emCampo) return;
    const antes = run.s, s = K.now(run.c);
    if (flow.cur === 'car-aovivo') return; // vendo o jogo: o resultado é o mesmo, e ele chega ao fim por conta própria
    run.s = s;
    if (saida && saida.ok && saida.report) { if (!this.lendo(saida.fixture)) this.sumula(saida); return; }
    if (ordem && ordem.f === 'junto' && saida) { this.fomos(saida, ordem.a[0]); return; }
    if (this.marca(s) !== this.marca(antes)) { run.step(); return; }
    this.releia();
  }
  // O que faz de uma parada outra parada. Em 'espera' muda o que falta, e a tela é a mesma.
  marca(s) { return `${s.type}/${s.year}/${s.week}/${s.fixture ? s.fixture.id : s.id || ''}`; }
  // Na volta dele o mundo já andou, e o que mudou chega logo depois, uma ordem por vez: parada nova
  // não é desta tela, e quem troca de tela é mudou().
  releia() {
    const { flow, run } = this, { def, params: p, modals } = flow, aberto = modals[modals.length - 1];
    let muda = false;
    if (def && def.releia) {
      const antes = p.s;
      if (antes) { const s = this.K.now(run.c); if (this.marca(s) !== this.marca(antes)) return; p.s = run.s = s; }
      muda = def.releia(p, antes) !== false;
    }
    if (aberto ? aberto.def === this.app.dupla.telaPausa : muda) flow.refresh();
  }

  olha() {
    if (!this.run.c || this.emCampo) return;
    this.P.diz(ondeEstou(this.flow, this.run));
    this.convite(); this.mesa();
  }
  // Ninguém no meio de outra pergunta, de uma troca de tela ou de uma assinatura.
  get livre() { const { flow } = this; return !flow.modals.length && flow.cur !== 'car-negocio' && !flow.vista && (!flow.wipe || flow.wipe.done); }
  // Ele voltou para a mesa da sala: pergunto uma vez se vou também.
  async mesa() {
    if (this.perguntei || this.falta !== 'mesa' || !this.livre) return;
    this.perguntei = true;
    if (await this.flow.confirm({ title: `${this.nome} voltou para a sala`, text: 'A carreira está salva. Sem os dois, a semana não anda.', ok: 'Ir para a sala', cancel: 'Ficar aqui' })) this.sai('sala');
  }

  // ---------- a decisão da vez ----------

  get assunto() { const s = this.run.s; return s && s.fixture ? `jogo:${s.fixture.id}` : null; }
  // No bairro e nas propostas quem guarda a escolha é o motor (s.dele).
  votos() { const { s } = this.run; return (this.junto && this.P.votos[this.assunto]) || (s && s.dele ? [null, s.dele] : VOTOS); }
  vota(jeito) {
    if (!this.junto) { this.flow.toast(`Sem ${this.nome} por aqui. Este jogo é dos dois.`, { type: 'erro' }); return; }
    this.P.vota(this.assunto, this.votos()[0] === jeito ? null : jeito);
  }
  voto(k) {
    if (k.startsWith('junto:')) this.respondeu(k); else this.releia();
    this.ouve();
  }
  acordo(k, v) {
    const { run, K, P } = this, [que, id, modo] = k.split(':');
    if (que === 'junto') { if (P.dono && v) this.fomos(K.junto(run.c, id, Number(modo)), id); return; }
    if (k !== this.assunto) return;
    if (v === 'jogar') this.joga();
    else if (v === 'aovivo') run.aoVivo();
    else if (P.dono) this.sumula(K.simulateMatch(run.c)); // o outro recebe a mesma súmula em mudou()
  }

  // ---------- a partida ----------

  // O jogo que o outro continua: só volto se a minha carreira parou nele. Senão, espero a súmula.
  volta(recado) {
    const { run, P, K } = this, s = P.c && K.now(P.c), S = recado.S;
    if (!s || !s.fixture || !S || S.f !== s.fixture.id) { this.larguei = true; this.sala.elo.manda({ j: 'sai' }); this.flow.refresh(); return false; }
    run.dupla = this; this.app.dupla.liga(this); run.c = P.c; run.slot = this.slot; run.s = s;
    this.joga(recado);
    return true;
  }
  async joga(recado = null) {
    const { app, run, ses, K } = this, f = run.s.fixture, igual = seedOf(JSON.stringify(K.matchSpec(run.c))), gente = () => ses.S.gente.map((g, i) => g || { nome: i === this.sala.eu ? 'Você' : this.nome });
    // Cada máquina descreve a partida pela própria carreira; do outro só vem qual é o jogo.
    const receita = {
      // Quem volta tem de estar com a mesma carreira de quem ficou: a fita só serve para o mesmo jogo.
      confere: (S) => (S && S.f === f.id && (!recado || S.igual === igual) ? { f: f.id, igual, gente: gente() } : null),
      sala: () => ses.S,
      descreve: (_, seed) => { const q = K.matchSpec(run.c), porLugar = (L) => this.pessoas.map((i) => L[i]); return { ...q, seed, poster: run.cartaz(f), users: porLugar(q.users), gente: porLugar(q.gente) }; },
    };
    this.emCampo = true; this.P.solta(); this.ouve();
    const r = await (recado ? app.online.volta(this.sala, recado, receita) : app.online.comeca(this.sala, { f: f.id, igual, gente: gente() }, receita));
    app.toMenu(); this.emCampo = false; this.larguei = (!!recado || !!r.report) && r.motivo !== 'fim' && !r.eleSaiu; this.prende(); this.ouve();
    if (r.report && (r.so || r.eleSaiu || (r.motivo === 'fim' && this.P.dono))) this.sumula(K.applyMatch(run.c, r.report));
    else if (r.motivo === 'fim') {
      // O relatório é o mesmo nas duas; quem o entrega é o dono. Se ele sumir agora, vale o meu.
      this.flow.reset('car-fecha-sumula');
      const n = run.s.fixture.id;
      setTimeout(() => { if (run.c && this.flow.cur === 'car-fecha-sumula' && run.s.fixture && run.s.fixture.id === n) this.sumula(K.applyMatch(run.c, r.report)); }, SUMULA);
    } else run.step(); // larguei, ou nem começou: o resultado chega quando ele acabar
  }
  sumula(out) { this.run.result(out); }
  // Os dois chegaram ao fim quase juntos: esta súmula já está aberta aqui.
  lendo(f) { const { out } = this.flow.params || {}, g = out && out.fixture; return !!g && g.id === f.id && String(g.score) === String(f.score); }

  // ---------- programas juntos ----------

  get chamei() { const V = this.junto ? this.P.votos : {}; return Object.keys(V).find((k) => k.startsWith('junto:') && V[k][0] === true) || null; }
  chama(id, modo = 0) {
    this.desiste();
    if (!this.P.vota(`junto:${id}:${modo}`, true)) this.flow.toast(`Sem ${this.nome} por aqui. Vá sozinho, ou espere a volta.`, { type: 'erro' });
  }
  desiste() { if (this.chamei) this.P.vota(this.chamei, null); }
  // O "agora não" sai do ar quando quem chamou o vê, e quem respondeu apaga o seu em seguida.
  respondeu(k) {
    const V = this.P.votos[k];
    if (V && V[0] === false && V[1] === null) { this.P.vota(k, null); return; }
    if (V && V[0] === true && V[1] === false) { this.P.vota(k, null); this.flow.toast(`${this.nome} não pode agora. Vá você, ou chame daqui a pouco.`, { type: 'info' }); }
    this.releia();
  }
  // O convite dele aparece quando dá para responder: na semana, sem outra pergunta aberta.
  async convite() {
    const { P, flow, run, K } = this, V = P.votos, k = Object.keys(V).find((q) => q.startsWith('junto:') && V[q][1] === true && V[q][0] === null);
    if (!k || !this.livre || !run.s || run.s.type !== 'week') return;
    const [, id, modo] = k.split(':'), a = this.ato(id);
    if (!a || !a.can) { P.vota(k, false); return; }
    const m = a.modos && a.modos[Number(modo)], sim = await flow.modal(this.app.dupla.telaConvite, { D: this, a, m });
    if (V[k] && V[k][1] === true) P.vota(k, !!sim); else if (sim) flow.toast(`${this.nome} desistiu do convite.`, { type: 'info' });
  }
  ato(id) { const { K, run } = this; for (const q of K.cityView(run.c).lugares) { const a = K.placeView(run.c, q.id).atos.find((x) => x.id === id); if (a) return { ...a, lugar: q.id }; } return null; }
  // Fomos os dois: a cena ou o jogo abre nas duas telas; o que se resolve na hora aparece no lugar.
  fomos(out, id) {
    const { run, flow } = this;
    if (!out.ok) { flow.toast(out.message, { type: 'erro' }); this.releia(); return; }
    run.aba = 'cidade';
    if (out.scene || out.jogo) { run.step(); return; }
    run.save(); run.s = this.K.now(run.c);
    const a = this.ato(id);
    flow.reset('car-lugar', { id: a.lugar, veio: { id, t: `${a.t}, com ${this.nome}`, dois: true, ...out } }, [{ name: 'car-semana', params: { s: run.s, tab: 'cidade' } }]);
  }

  // A abertura já esperou o bastante para oferecer a volta.
  get demora() { return performance.now() - this.desde > DEMORA; }
}

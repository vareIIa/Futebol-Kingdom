// Cliente das salas: criar, entrar com código, lista, e a ligação direta com quem entrou. O
// servidor (servidor/salas.js) só guarda a sala e leva os recados do aperto de mão; aberta a
// ligação, ele só recebe o sinal de vida.
//
//   const R = new Salas()
//   await R.cria({ nome, jogador, senha, lista })       → Sala
//   await R.entra(codigo, { jogador, senha })           → Sala
//   await R.lista()                                     → [{ codigo, nome, dono, resumo, trancada, gente }]
//   await R.volta()                                     → a Sala de antes de recarregar a página, ou null
//   R.segura()                                          → guarda a vaga dessa sala até alguém chamar volta()
//   R.guardada()                                        → o código dessa sala, sem perguntar ao servidor, ou null
//   R.convidado()                                       → o código do convite no endereço, ou null
//   erro: Error com .motivo, e .message pronta para a tela
//
//   Sala = { codigo, nome, eu: 0 | 1, jogador, outro: { nome } | null, elo, estado, motivo,
//            onestado = (estado) => {},                 // também quando muda quem está (outro)
//            convite(), resumo(texto), sai() }
//   estado: 'esperando' | 'ligando' | 'aberta' | 'caiu' | 'fechada'
//   motivo da fechada: 'sai' (fui eu), 'dono' (o dono encerrou), 'sumiu' (ficou sem sinal)
import { Elo } from './elo.js';
import { NOME } from './limpa.js';

export { NOME };
const VIVO = 25000, VIVO_ABERTA = 40000; // sinal de vida; com a ligação aberta, o dono responde pelos dois
const MEMORIA = 'futebol.sala';

const FRASE = {
  sumiu: 'Essa sala não existe mais. Confira o código ou crie outra.',
  cheia: 'A sala já tem dois. Peça outro código ou crie a sua.',
  senha: 'Senha errada. Confira com quem criou a sala.',
  ficha: 'Seu lugar na sala venceu. Entre de novo com o código.',
  lotado: 'Todas as salas estão ocupadas agora. Tente daqui a pouco.',
  rede: 'Sem resposta do servidor. Confira sua internet e tente de novo.',
};
function erro(motivo, segundos) {
  const e = new Error(motivo === 'espere' ? `Muitas tentativas. Espere ${segundos || 60} segundos e tente de novo.` : FRASE[motivo] || 'Não deu certo. Tente de novo.');
  e.motivo = motivo;
  if (segundos) e.segundos = segundos;
  return e;
}

export const codigoLimpo = (s) => String(s).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);

export class Salas {
  // memoria: onde fica a sala em curso, para voltar depois de recarregar (só desta aba).
  constructor({ base = '', memoria = sessionStorage } = {}) { this.base = base; this.memoria = memoria; }

  async pede(metodo, caminho, { corpo, ficha, fim = false } = {}) {
    let r, j;
    try {
      r = await fetch(this.base + '/api/' + caminho, {
        method: metodo, cache: 'no-store', keepalive: fim, signal: fim ? undefined : AbortSignal.timeout(9000),
        headers: { ...(corpo ? { 'Content-Type': 'application/json' } : null), ...(ficha ? { Authorization: 'Bearer ' + ficha } : null) },
        body: corpo ? JSON.stringify(corpo) : undefined,
      });
      j = await r.json();
    } catch { throw erro('rede'); }
    if (!r.ok) throw erro(j && j.erro, j && j.segundos);
    return j;
  }

  // Sem a lista de servidores a ligação ainda abre em muitas redes: não impede de entrar.
  ice() { return this.pede('GET', 'ice').then((j) => j.iceServers, () => []); }

  async cria({ nome, jogador, senha = '', lista = false } = {}) {
    clearInterval(this.segurando);
    const [r, iceServers] = await Promise.all([this.pede('POST', 'salas', { corpo: { nome, jogador, senha, lista } }), this.ice()]);
    return new Sala(this, { ...r, eu: 0, n: 0, gente: [r.jogador, null], iceServers });
  }

  async entra(codigo, { jogador, senha = '' } = {}) {
    codigo = codigoLimpo(codigo);
    if (codigo.length < 5) throw erro('sumiu');
    clearInterval(this.segurando);
    const [r, iceServers] = await Promise.all([this.pede('POST', `salas/${codigo}/entra`, { corpo: { jogador, senha } }), this.ice()]);
    return new Sala(this, { ...r, codigo, eu: 1, gente: [r.dono, r.jogador], iceServers });
  }

  lista() { return this.pede('GET', 'salas'); }

  // Recarregou a página e ainda está no cartaz de abertura: sem isto a vaga venceria antes de a
  // pessoa apertar o botão.
  segura() {
    let g = null;
    try { g = JSON.parse(this.memoria.getItem(MEMORIA)); } catch { /* estragada: não há vaga */ }
    clearInterval(this.segurando);
    if (!g || !g.ficha) return;
    const diz = () => this.pede('POST', `salas/${g.codigo}/vivo`, { corpo: {}, ficha: g.ficha }).catch((e) => { if (e.motivo !== 'rede') clearInterval(this.segurando); });
    this.segurando = setInterval(diz, VIVO); diz();
  }

  async volta() {
    clearInterval(this.segurando);
    let g = null;
    try { g = JSON.parse(this.memoria.getItem(MEMORIA)); } catch { /* estragada: não há para onde voltar */ }
    if (!g || !g.ficha) return null;
    try {
      const [r, iceServers] = await Promise.all([this.pede('POST', `salas/${g.codigo}/vivo`, { corpo: {}, ficha: g.ficha }), this.ice()]);
      return new Sala(this, { ...g, ...r, jogador: r.gente[r.eu], iceServers });
    } catch (e) {
      if (e.motivo === 'rede') throw e;
      this.memoria.removeItem(MEMORIA);
      return null;
    }
  }

  guardada() { try { return JSON.parse(this.memoria.getItem(MEMORIA)).codigo; } catch { return null; } }

  convidado() {
    const m = /[#&]sala=([A-Za-z0-9]{5})\b/.exec(location.hash);
    return m ? m[1].toUpperCase() : null;
  }
}

export class Sala {
  constructor(R, { codigo, nome, eu, jogador, ficha, n, gente, iceServers }) {
    Object.assign(this, { R, codigo, nome, eu, jogador, ficha, n });
    this.outro = gente[1 - eu] ? { nome: gente[1 - eu] } : null;
    this.estado = this.outro ? 'ligando' : 'esperando'; this.motivo = '';
    this.onestado = () => {};
    this.texto = ''; this.contou = '';
    this.vivoEm = performance.now(); this.desde = this.vivoEm; this.erros = 0; this.orfa = false;
    this.correio = Promise.resolve();
    R.memoria.setItem(MEMORIA, JSON.stringify({ codigo, nome, eu, ficha }));
    // Quem entra oferece: o dono descobre que ele chegou e já recebe a oferta no mesmo recado.
    this.elo = new Elo({ oferece: eu === 1, iceServers, sinaliza: (tipo, dado) => this.posta(tipo, dado), aoMudar: (e) => this.eloMudou(e) });
    this.some = () => { this.elo.some(); this.pede('sai', { talvez: true }, true).catch(() => {}); };
    this.acorda = () => { if (!document.hidden) this.ja(); };
    addEventListener('pagehide', this.some);
    document.addEventListener('visibilitychange', this.acorda);
    if (this.outro) this.elo.liga();
    this.ja();
  }

  pede(rota, corpo, fim) { return this.R.pede('POST', `salas/${this.codigo}/${rota}`, { corpo, ficha: this.ficha, fim }); }

  // Um recado por vez, na ordem.
  posta(tipo, dado) {
    this.correio = this.correio.then(() => this.pede('recado', { tipo, dado })).catch(() => {}); // perdeu: o elo tenta de novo
    this.ja();
  }

  // ---------- estado ----------

  eloMudou(e) {
    if (this.estado === 'fechada') return;
    if (e === 'fechado') {
      if (this.eu === 1) return this.acaba('dono');
      this.outro = null;
    }
    if (e === 'caiu') this.vivoEm = -1e9; // quem calava porque o dono respondia volta a dar sinal
    if (e !== 'aberto') this.desde = performance.now();
    this.ve();
    this.ja();
  }

  ve() {
    const e = this.elo.estado, novo = e === 'aberto' ? 'aberta' : !this.outro ? 'esperando' : e === 'caiu' ? 'caiu' : 'ligando';
    const visto = novo + ' ' + (this.outro ? this.outro.nome : '');
    if (visto === this.visto) return;
    this.visto = visto; this.estado = novo;
    this.onestado(novo);
  }

  // Quem o servidor diz que está. Com a ligação aberta, vale ela.
  chegou(gente) {
    const nome = gente[1 - this.eu];
    if (nome === (this.outro ? this.outro.nome : null) || (!nome && this.elo.estado === 'aberto')) return;
    this.outro = nome ? { nome } : null;
    this.desde = performance.now();
    if (!nome) this.elo.solta();
    this.ve();
  }

  // ---------- conversa com o servidor ----------

  // Volta a olhar já (algo mudou), sem dois pedidos ao mesmo tempo.
  ja() {
    if (this.estado === 'fechada') return;
    if (this.olhando) { this.denovo = true; return; }
    clearTimeout(this.relogio);
    this.relogio = setTimeout(() => this.olha(), 0);
  }

  intervalo() {
    const t = performance.now() - this.desde;
    if (this.erros) return Math.min(10000, 1000 * 2 ** this.erros);
    if (this.elo.estado === 'aberto') return Math.max(1000, (this.texto !== this.contou ? 3000 : VIVO_ABERTA) - (performance.now() - this.vivoEm));
    if (this.estado === 'esperando') return t < 60000 ? 1500 : 3000;
    return t < 12000 ? 600 : t < 60000 ? 1500 : 3000; // montando a ligação: poucos segundos, e cada um conta
  }

  async olha() {
    this.olhando = true; this.denovo = false;
    try {
      const aberta = this.elo.estado === 'aberto', passou = performance.now() - this.vivoEm;
      const calado = this.orfa || (aberta && this.eu === 1);
      if (!calado && (passou >= (aberta ? VIVO_ABERTA : VIVO) || (this.texto !== this.contou && passou >= 3000))) {
        const texto = this.texto;
        const r = await this.pede('vivo', { resumo: texto, juntos: aberta });
        this.vivoEm = performance.now(); this.contou = texto;
        this.chegou(r.gente);
      }
      if (this.elo.estado !== 'aberto' && this.estado !== 'fechada') {
        const r = await this.R.pede('GET', `salas/${this.codigo}/recados?desde=${this.n}`, { ficha: this.ficha });
        this.chegou(r.gente);
        for (const q of r.recados) { this.n = Math.max(this.n, q.n); this.elo.recado(q.tipo, q.dado); }
      }
      this.erros = 0;
    } catch (e) {
      if (e.motivo === 'sumiu' || e.motivo === 'ficha') {
        if (this.elo.estado === 'aberto') { this.orfa = true; this.vivoEm = performance.now(); } // a partida não precisa da sala: segue enquanto a ligação durar
        else if (this.estado !== 'fechada') this.acaba('sumiu');
      } else this.erros = Math.min(5, this.erros + 1);
    }
    this.olhando = false;
    if (this.estado === 'fechada') return;
    clearTimeout(this.relogio);
    this.relogio = setTimeout(() => this.olha(), this.denovo && !this.erros ? 50 : this.intervalo());
  }

  // ---------- para a tela ----------

  convite() { return `${location.origin}${location.pathname}#sala=${this.codigo}`; }

  // O que se joga nela, para quem olha a lista. Só o dono escreve.
  resumo(texto) { this.texto = texto; if (this.eu === 0) this.ja(); }

  // Avisa o servidor antes de desligar: o dono não chega a ver quem já saiu.
  sai() {
    if (this.estado === 'fechada') return;
    const avisou = this.pede('sai', {}, true).catch(() => {});
    this.acaba('sai', Promise.race([avisou, new Promise((ok) => setTimeout(ok, 1000))]));
  }

  acaba(motivo, antes = null) {
    this.motivo = motivo; this.estado = 'fechada';
    clearTimeout(this.relogio);
    removeEventListener('pagehide', this.some);
    document.removeEventListener('visibilitychange', this.acorda);
    this.R.memoria.removeItem(MEMORIA);
    if (antes) antes.then(() => this.elo.fecha()); else this.elo.fecha();
    this.onestado('fechada');
  }
}

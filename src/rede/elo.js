// A ligação direta entre os dois navegadores (WebRTC), com dois canais: o certo (confiável, em
// ordem, JSON) e o rápido (sem ordem nem repetição, para os comandos da partida).
//
// O Elo é um só do começo ao fim da sala: a conexão por baixo cai e é refeita, e quem o usa só
// vê o estado mudar. O que foi mandado no canal certo durante a queda espera e chega depois,
// uma vez só e em ordem. Os recados do aperto de mão viajam pela sala (salas.js).
//
//   E.estado      'ligando' | 'aberto' | 'caiu' | 'fechado'
//   E.onestado    (estado, { volta, novo }) => {}   volta: já esteve aberto antes; novo: do outro
//                 lado a página recomeçou e não lembra de nada (o que estava na fila dela se perdeu)
//   E.ping        { ida, treme } em ms, medido o tempo todo (ida: ida e volta)
//   E.manda(obj)  canal certo. Devolve a cópia limpa, igual à que chega lá
//   E.onmsg       (obj) => {}, já limpo
//   E.comanda(bytes), E.oncomando = (bytes) => {}     canal rápido, Uint8Array de até 1 KB
//   E.falhas      quantas tentativas seguidas de abrir não deram certo
//   E.fecha()
import { limpa } from './limpa.js';

const PULSO = 400;          // ms entre as medições
const SILENCIO = 3000;      // sem ouvir nada: caiu
const TEIMA = 2000;         // a mais, antes de refazer: um travamento longo do outro lado passa sozinho
const PRAZO = 10000;        // para uma tentativa abrir
const JUNTA = 300;          // espera por endereços antes de mandar cada recado
const PEDACO = 16000;       // letras por pedaço no canal certo (até 48 KB: todo navegador aceita)
const CHEIO = 256 * 1024;   // bytes esperando para sair
const MAIOR = 8e6;          // letras num recado só
const PING = 0, PONG = 1, COMANDO = 2;

const sorteia = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (v) => v.toString(16).padStart(2, '0')).join('');
const texto = (v, n) => typeof v === 'string' && v.length <= n;

export class Elo {
  // oferece: este lado começa o aperto de mão (só um dos dois). sinaliza(tipo, dado): manda um
  // recado pela sala. aoMudar: o mesmo que onestado, para quem cuida da sala.
  constructor({ oferece, sinaliza, iceServers = [], aoMudar = () => {} }) {
    Object.assign(this, { oferece, sinaliza, iceServers, aoMudar });
    this.estado = 'ligando'; this.ping = { ida: 0, treme: 0 }; this.falhas = 0;
    this.onestado = () => {}; this.onmsg = () => {}; this.oncomando = () => {};
    this.vida = sorteia(); this.outraVida = null; // cada página tem a sua: é como se nota que a outra recomeçou
    this.fila = []; this.enviei = 0; this.recebi = 0; this.avisei = 0;
    this.con = null;   // a conexão em uso
    this.nova = null;  // a que está sendo montada; a velha só fecha quando esta abre
    this.tentando = false; this.proxima = 0; this.ouviu = 0; this.abriu = false; this.acabou = false;
    this.mediu = false;
    this.ultimo = performance.now();
    this.relogio = setInterval(() => this.pulso(), PULSO);
  }

  muda(estado, mais = {}) {
    if (this.estado === estado) return;
    this.estado = estado;
    this.aoMudar(estado, mais);
    this.onestado(estado, mais);
  }

  // ---------- aperto de mão ----------

  // Há alguém do outro lado: começa a tentar, e insiste até abrir.
  liga() {
    if (this.acabou) return;
    if (this.estado === 'fechado') this.muda('ligando');
    this.tentando = true; this.falhas = 0; this.proxima = 0;
    this.pulso();
  }

  // O outro saiu da sala: volta a esperar alguém.
  solta() {
    if (this.acabou || this.estado === 'fechado') return;
    this.larga('con'); this.larga('nova');
    this.tentando = false;
    this.muda('fechado');
  }

  larga(qual) {
    const c = this[qual];
    this[qual] = null;
    if (!c) return;
    c.morta = true; clearTimeout(c.junta);
    c.certo.onmessage = c.rapido.onmessage = c.certo.onclose = c.pc.onconnectionstatechange = c.pc.onicecandidate = null;
    c.pc.close();
  }

  conexao(id) {
    this.larga('nova');
    const pc = new RTCPeerConnection({ iceServers: this.iceServers });
    const c = { id, pc, nasceu: performance.now(), gelo: [], espera: [], remota: false, disseSdp: false, disse: false, ola: false, mandado: 0, onde: 0, parte: [], letras: 0, morta: false, junta: 0 };
    // Os canais já nascem combinados dos dois lados, pelo número.
    c.certo = pc.createDataChannel('certo', { negotiated: true, id: 0 });
    c.rapido = pc.createDataChannel('rapido', { negotiated: true, id: 1, ordered: false, maxRetransmits: 0 });
    c.rapido.binaryType = 'arraybuffer';
    c.certo.bufferedAmountLowThreshold = CHEIO / 2;
    c.certo.onbufferedamountlow = () => this.escoa();
    const abre = () => { if (!c.morta && c.certo.readyState === 'open' && c.rapido.readyState === 'open') { c.certo.send('o' + JSON.stringify({ vida: this.vida, de: this.outraVida, recebi: this.recebi })); c.disse = true; if (c.ola) this.adota(c); } };
    c.certo.onopen = c.rapido.onopen = abre;
    c.certo.onmessage = (e) => this.ouve(c, e.data);
    c.rapido.onmessage = (e) => this.ouveRapido(c, e.data);
    c.certo.onclose = () => this.morreu(c);
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') this.morreu(c); };
    pc.onicecandidate = (e) => {
      if (!e.candidate) return;
      c.gelo.push(e.candidate.toJSON());
      if (c.disseSdp && !c.junta) c.junta = setTimeout(() => { c.junta = 0; this.sinaliza('gelo', { id, c: c.gelo.splice(0) }); }, JUNTA);
    };
    return this.nova = c;
  }

  // Junta os endereços que aparecerem logo na própria descrição: quase sempre um recado basta.
  async descreve(c, tipo, desc) {
    await c.pc.setLocalDescription(desc);
    if (c.pc.iceGatheringState !== 'complete') {
      await new Promise((ok) => { c.pc.onicegatheringstatechange = () => { if (c.pc.iceGatheringState === 'complete') ok(); }; setTimeout(ok, JUNTA); });
    }
    if (c.morta) return;
    c.gelo.length = 0; c.disseSdp = true;
    this.sinaliza(tipo, { id: c.id, sdp: c.pc.localDescription.sdp });
  }

  async oferta() {
    const c = this.conexao(sorteia());
    try { await this.descreve(c, 'oferta', await c.pc.createOffer()); } catch (e) { if (!c.morta) this.falhou(c, e); }
  }

  // Recado do outro, vindo da sala.
  async recado(tipo, dado) {
    if (this.acabou) return;
    if (tipo === 'chama') {
      if (this.oferece && !(this.nova && performance.now() - this.nova.nasceu < 3000)) { this.liga(); }
      return;
    }
    if (!dado || !texto(dado.id, 32)) return;
    if (tipo === 'oferta' && !this.oferece && texto(dado.sdp, 16000)) {
      if (this.estado === 'fechado') this.muda('ligando');
      this.tentando = true;
      const c = this.conexao(dado.id);
      try {
        await c.pc.setRemoteDescription({ type: 'offer', sdp: dado.sdp });
        this.gelo(c);
        await this.descreve(c, 'resposta', await c.pc.createAnswer());
      } catch (e) { if (!c.morta) this.falhou(c, e); }
      return;
    }
    const c = this.nova && this.nova.id === dado.id ? this.nova : this.con && this.con.id === dado.id ? this.con : null;
    if (!c) return; // de uma tentativa que já passou
    if (tipo === 'resposta' && this.oferece && !c.remota && texto(dado.sdp, 16000)) {
      c.remota = true;
      try { await c.pc.setRemoteDescription({ type: 'answer', sdp: dado.sdp }); this.gelo(c); } catch (e) { if (!c.morta) this.falhou(c, e); }
    } else if (tipo === 'gelo' && Array.isArray(dado.c)) {
      c.espera.push(...dado.c.slice(0, 32));
      if (c.pc.remoteDescription) this.gelo(c);
    }
  }
  // Endereço que chega antes da descrição espera por ela; um que não presta não derruba os outros.
  gelo(c) { for (const g of c.espera.splice(0)) c.pc.addIceCandidate(g).catch(() => {}); }

  falhou(c, e) {
    if (e) console.warn('elo:', e.message);
    if (this.nova === c) { this.larga('nova'); this.falhas++; this.proxima = performance.now() + 1000; }
  }

  morreu(c) {
    if (c === this.con) { this.larga('con'); this.cai(0); } else this.falhou(c);
  }

  // Os dois lados se cumprimentaram pela conexão nova: passa a valer.
  adota(c) {
    if (this.con) this.larga('con');
    this.con = c; this.nova = null;
    const { vida, de, recebi } = c.ola, novo = !!this.outraVida && this.outraVida !== vida;
    if (this.outraVida !== vida) { this.outraVida = vida; this.recebi = this.avisei = 0; }
    if (novo) { this.fila = []; this.enviei = 0; } // o que esperava era para a página que se foi
    else if (de === this.vida) this.confirma(recebi);
    this.falhas = 0; this.ouviu = performance.now(); this.mediu = false;
    const volta = this.abriu;
    this.abriu = true; this.tentando = false;
    for (let i = 0; i < 6; i++) setTimeout(() => { if (this.con === c) this.mede(); }, i * 60); // já sai sabendo a demora
    this.muda('aberto', { volta, novo });
    this.escoa();
  }

  // ---------- vigia ----------

  cai(demora) {
    this.tentando = true;
    // Quem não oferece só chama se o outro não perceber a queda sozinho.
    this.proxima = performance.now() + demora + (this.oferece ? 0 : 3000);
    this.muda('caiu', { volta: true });
  }

  pulso() {
    const t = performance.now(), parado = t - this.ultimo > SILENCIO / 2;
    this.ultimo = t;
    if (this.acabou) return;
    if (parado) this.ouviu = Math.max(this.ouviu, t - SILENCIO / 2); // quem dormiu fui eu: ouve antes de dizer que caiu
    if (this.estado === 'aberto') {
      if (t - this.ouviu > SILENCIO) this.cai(TEIMA);
      if (this.recebi > this.avisei) this.avisa();
    }
    if (this.con) this.mede(); // caída também: se o outro só travou, a resposta dele a traz de volta
    if (!this.tentando) return;
    if (this.nova && t - this.nova.nasceu > PRAZO + 2000 * Math.min(4, this.falhas)) { this.falhou(this.nova); this.proxima = 0; }
    if (this.nova || t < this.proxima) return;
    if (this.oferece) this.oferta();
    else { this.sinaliza('chama', null); this.proxima = t + PRAZO; }
  }

  mede() {
    const c = this.con;
    if (!c || c.rapido.readyState !== 'open') return;
    const b = new Uint8Array(9);
    b[0] = PING; new DataView(b.buffer).setFloat64(1, performance.now());
    try { c.rapido.send(b); } catch { /* fechando */ }
  }

  ouviuAgora() {
    this.ouviu = performance.now();
    if (this.estado !== 'caiu') return;
    this.tentando = false;
    this.muda('aberto', { volta: true, novo: false });
    this.escoa();
  }

  ouveRapido(c, dado) {
    if (!(dado instanceof ArrayBuffer) || !dado.byteLength || dado.byteLength > 1100) return;
    const b = new Uint8Array(dado);
    if (b[0] === PING && b.length === 9) { b[0] = PONG; try { c.rapido.send(b); } catch { /* fechando */ } }
    if (c !== this.con) return;
    if (b[0] === PONG && b.length === 9 && dado) {
      const ida = performance.now() - new DataView(dado).getFloat64(1);
      if (ida >= 0 && ida < 20000) this.anota(ida);
    }
    this.ouviuAgora();
    if (b[0] === COMANDO) this.oncomando(b.subarray(1));
  }

  anota(ida) {
    const p = this.ping;
    if (!this.mediu) { this.mediu = true; this.ping = { ida, treme: ida / 8 }; return; }
    this.ping = { ida: p.ida + (ida - p.ida) / 8, treme: p.treme + (Math.abs(ida - p.ida) - p.treme) / 6 };
  }

  comanda(bytes) {
    const c = this.con;
    if (!c || c.rapido.readyState !== 'open' || c.rapido.bufferedAmount > 65536) return;
    const b = new Uint8Array(bytes.length + 1);
    b[0] = COMANDO; b.set(bytes, 1);
    try { c.rapido.send(b); } catch { /* fechando */ }
  }

  // ---------- canal certo ----------
  //
  // Um texto por mensagem, a primeira letra diz o que é: o (olá), m (recado inteiro ou o último
  // pedaço, com o número), p (pedaço), a (recebi até aqui), t (tchau), q (a página está fechando).

  manda(obj) {
    const l = limpa(obj), json = l === null && obj !== null ? '' : JSON.stringify(l);
    if (!json || json.length > MAIOR) throw new Error('Recado grande demais para a ligação.');
    if (this.acabou) return l;
    this.fila.push({ n: ++this.enviei, json });
    this.escoa();
    return l;
  }

  escoa() {
    const c = this.con;
    if (!c || this.estado !== 'aberto') return;
    try {
      while (c.certo.readyState === 'open' && c.certo.bufferedAmount < CHEIO) {
        const r = this.fila.find((q) => q.n > c.mandado);
        if (!r) return;
        let ate = Math.min(r.json.length, c.onde + PEDACO);
        const u = r.json.charCodeAt(ate - 1);
        if (ate < r.json.length && u >= 0xd800 && u < 0xdc00) ate--; // emoji partido chega estragado
        const pedaco = r.json.slice(c.onde, ate);
        if (ate < r.json.length) { c.certo.send('p' + pedaco); c.onde = ate; }
        else { c.certo.send('m' + r.n + ':' + pedaco); c.onde = 0; c.mandado = r.n; }
      }
    } catch { /* fechando: a fila espera a próxima */ }
  }

  confirma(n) {
    if (Number.isInteger(n) && n <= this.enviei) while (this.fila.length && this.fila[0].n <= n) this.fila.shift();
  }
  avisa() {
    if (this.con.certo.readyState !== 'open') return;
    this.avisei = this.recebi;
    try { this.con.certo.send('a' + this.recebi); } catch { /* fechando */ }
  }

  ouve(c, s) {
    if (typeof s !== 'string' || c.morta) return;
    const k = s[0];
    if (k === 'o') {
      let o; try { o = JSON.parse(s.slice(1)); } catch { return; }
      if (c.ola || !o || !texto(o.vida, 32)) return;
      c.ola = o;
      if (c.disse) this.adota(c);
      return;
    }
    if (c !== this.con) return;
    this.ouviuAgora();
    if (k === 'a') this.confirma(Number(s.slice(1)));
    else if (k === 't') this.solta();
    else if (k === 'q') { this.larga('con'); this.cai(0); }
    else if (k === 'p') { if ((c.letras += s.length) > MAIOR) return void this.solta(); c.parte.push(s.slice(1)); }
    else if (k === 'm') {
      const i = s.indexOf(':'), n = Number(s.slice(1, i)), json = c.parte.join('') + s.slice(i + 1);
      c.parte = []; c.letras = 0;
      if (n !== this.recebi + 1) return; // já tinha chegado antes da queda
      this.recebi = n;
      if (n - this.avisei >= 32) this.avisa();
      let o; try { o = limpa(JSON.parse(json)); } catch { return; }
      if (o !== null) this.onmsg(o);
    }
  }

  // ---------- fim ----------

  // A página está fechando ou recarregando: o outro fica sabendo na hora.
  some() { try { if (this.con) this.con.certo.send('q'); } catch { /* fechando */ } }

  fecha() {
    if (this.acabou) return;
    this.acabou = true; this.tentando = false;
    clearInterval(this.relogio);
    try { if (this.con) this.con.certo.send('t'); } catch { /* já caiu */ }
    this.larga('nova');
    const c = this.con; // o tchau ainda está saindo
    if (c) { c.morta = true; c.certo.onclose = c.pc.onconnectionstatechange = null; setTimeout(() => this.larga('con'), 200); }
    this.muda('fechado');
  }
}

// O passo em comum: o passo t da partida só roda com os comandos dos dois em mãos, e assim as
// duas máquinas fazem a mesma conta (docs/multiplayer.md, seção 3).
//
//   const P = new Passo({ elo, eu, partida })   // eu: 0 ou 1, a posição em m.users. partida: um número
//                                               // igual nos dois e outro a cada jogo (a semente serve)
//   a cada quadro:
//     P.quadro(agora)                           // ms; sempre, mesmo com o jogo parado
//     acc += dt * P.ritmo
//     while (acc >= SIM_DT) {
//       if (!P.pronto()) { acc = Math.min(acc, 2 * SIM_DT); break; }   // espera: P.esperando, em ms
//       P.grava(input.sample())                 // só leia o controle quando o passo for rodar
//       const c = P.tira(); m.step(SIM_DT, ...c); acc -= SIM_DT
//       if (P.t % 60 === 0) P.confere(P.t, resumoDe(m))
//       if (c[0].pausa || c[1].pausa) …         // os dois param depois do mesmo passo
//     }
//
// Cada um grava o seu comando para daqui a P.atraso passos: é o tempo que ele leva para chegar
// ao outro. Todo pacote leva todos os comandos que o outro ainda não confirmou, então perder um
// não faz falta: o seguinte sai 16 ms depois com tudo.

// A ordem é o formato do pacote e da fita: nome novo entra no fim (cabem 24).
const BOTOES = ['sprint', 'passPressed', 'lobPressed', 'throughPressed', 'shootHeld', 'shootPressed', 'shootReleased', 'skillPressed',
  'closeHeld', 'switchPressed', 'chipHeld', 'finesseHeld', 'skillHeld', 'passHeld', 'throughHeld', 'lobHeld',
  'cueRun', 'cueShort', 'moralPressed', 'pausa', 'semTroca'];
const EIXOS = ['moveX', 'moveZ', 'flickX', 'flickZ', 'aimX', 'aimZ'];
// O que vale um passo só: apertos, solturas, o empurrão do analógico. Repetir seria apertar duas vezes.
const BORDA = BOTOES.reduce((m, b, i) => (/Pressed$|Released$|^cue|^pausa$/.test(b) ? m | (1 << i) : m), 0);

export const TAM = 9, MIN = 2, MAX = 12;
const JANELA = 30;          // comandos por pacote
const CABECA = 28;
const PASSO = 1000 / 60;
const INSISTE = 40;         // ms entre reenvios com algo por confirmar
const SINAL = 250;          // e sem nada
const FRENTE = 64;          // quantos passos do outro se aceita adiante do jogo
const TRAVOU = 700;         // espera maior que isso é queda ou travamento: não é de atraso que se precisa
const DESCE = 6000;         // ms de folga para tentar um passo a menos (sobrando muito, um terço)
const JUNTAS = 3000;        // ms: uma espera sozinha é azar; duas assim perto pedem mais atraso
const NADA = 0xffffffff;

const curto = (v) => Math.max(-127, Math.min(127, Math.round((v || 0) * 127)));

// Um comando em 9 bytes: os botões em 3, seis eixos de -127 a 127.
export function empacota(inp, B, i) {
  let m = 0;
  for (let k = 0; k < BOTOES.length; k++) if (inp[BOTOES[k]]) m |= 1 << k;
  B[i] = m; B[i + 1] = m >> 8; B[i + 2] = m >> 16;
  for (let k = 0; k < 6; k++) B[i + 3 + k] = curto(inp[EIXOS[k]]);
}
export function desempacota(B, i) {
  const m = B[i] | (B[i + 1] << 8) | (B[i + 2] << 16), o = {};
  for (let k = 0; k < BOTOES.length; k++) o[BOTOES[k]] = (m & (1 << k)) !== 0;
  for (let k = 0; k < 6; k++) o[EIXOS[k]] = ((B[i + 3 + k] << 24) >> 24) / 127;
  return o;
}
const temBorda = (B) => !!((B[0] | (B[1] << 8) | (B[2] << 16)) & BORDA || B[5] || B[6]);
function semBorda(B) {
  B[0] &= ~BORDA; B[1] &= ~(BORDA >> 8); B[2] &= ~(BORDA >> 16);
  B[5] = B[6] = 0;
}

// Os comandos de um dos dois desde o começo.
class Trilha {
  constructor() { this.b = new Uint8Array(TAM * 4096); this.n = 0; }
  poe(B, i) {
    if ((this.n + 1) * TAM > this.b.length) { const m = new Uint8Array(this.b.length * 2); m.set(this.b); this.b = m; }
    for (let k = 0; k < TAM; k++) this.b[this.n * TAM + k] = B[i + k];
    this.n++;
  }
}
const NEUTRO = new Uint8Array(TAM);

// Resumo do estado, para conferir se as duas máquinas chegaram ao mesmo lugar.
const F = new Float64Array(1), U = new Uint32Array(F.buffer);
export function resumoDe(m) {
  let h = 2166136261;
  const poe = (v) => { F[0] = v; h = Math.imul(h ^ U[0], 16777619); h = Math.imul(h ^ U[1], 16777619); };
  const b = m.ball;
  poe(b.x); poe(b.y); poe(b.z); poe(b.vx); poe(b.vz); poe(m.time); poe(m.score[0]); poe(m.score[1]);
  for (const p of m.players) { poe(p.x); poe(p.z); poe(p.facing); poe(p.stamina); }
  for (const u of m.users) poe(u.controlled ? u.controlled.id : -1);
  return h >>> 0;
}

export class Passo {
  constructor({ elo, eu, partida = 0 }) {
    this.elo = elo; this.eu = eu; this.partida = partida & 0xffff;
    this.t = 0;                                     // o próximo passo a rodar
    this.trilhas = [new Trilha(), new Trilha()];
    this.meus = this.trilhas[eu]; this.dele = this.trilhas[1 - eu];
    this.confirmado = 0;                            // os meus que o outro já tem: antes deste
    this.ultimo = new Uint8Array(TAM);
    const { ida, treme } = elo.ping;
    this.atraso = Math.max(MIN, Math.min(MAX, Math.ceil((ida / 2 + treme) / PASSO) + 1));
    this.ritmo = 1; this.ondiverge = () => {};
    this.agora = 0; this.enviouEm = -1e9; this.seq = 0; this.viu = 0; this.devo = false;
    // Espera: desde quando, quantas (o outro aumenta o atraso dele por elas) e quanto ao todo.
    this.desde = 0; this.faltas = 0; this.vezes = 0; this.parado = 0;
    this.folga = [99, 99]; this.folgaEm = 0;        // menor sobra de comandos dele: meio segundo atual e o anterior
    this.faltasDele = -1; this.faltouEm = -1e9; this.subiuEm = -1e9; this.folgadoDesde = 0;
    this.ciclo = 16; this.engasgo = -1e9;           // ms por quadro, e quando esta máquina travou por um instante
    this.adiante = null;                            // quantos passos o meu jogo parece à frente do dele
    this.contas = new Map(); this.contaDele = null; this.conta = [NADA, 0]; this.conferidos = 0;
    this.fimFita = 0; this.sozinho = false;
    this.pacote = new Uint8Array(CABECA + JANELA * TAM); this.dv = new DataView(this.pacote.buffer);
    while (this.meus.n < this.atraso) this.meus.poe(NEUTRO, 0); // até o primeiro comando chegar lá
    elo.oncomando = (b) => this.recebe(b);
  }

  // ---------- a cada quadro ----------

  quadro(agora) {
    const dt = agora - this.agora;
    this.agora = agora;
    // Um tranco desta máquina atrasa os dois, mas não é da rede: mais atraso não o cura.
    if (dt > 60 && dt > this.ciclo * 3) this.engasgo = agora; else this.ciclo += (dt - this.ciclo) / 16;
    const falta = this.devo || this.confirmado < this.meus.n || this.desde;
    if (agora - this.enviouEm >= (falta ? INSISTE : SINAL) - 2) this.envia();
  }

  pronto() {
    if (!this.sozinho && this.dele.n <= this.t) {
      if (!this.desde) this.desde = this.agora || 1e-3;
      return false;
    }
    if (this.desde) {
      const d = this.agora - this.desde;
      this.desde = 0; this.parado += d; this.vezes++;
      if (d < TRAVOU && this.t > 0 && this.agora - this.engasgo > 500) this.faltas = (this.faltas + 1) & 255;
    }
    return true;
  }

  // Há quanto tempo (ms) o jogo espera o outro.
  get esperando() { return this.desde ? this.agora - this.desde : 0; }

  // Refazendo a partida pela fita: rode os passos sem gravar nada.
  get refazendo() { return this.t < this.fimFita; }

  grava(inp) {
    if (this.refazendo) return;
    const c = this.ultimo, antes = c.slice(), fim = this.t + (this.sozinho ? 0 : this.atraso) + 1;
    empacota(inp, c, 0);
    // Atraso menor: pula esta leitura, a não ser que ela traga um aperto (aí a próxima é que é pulada).
    if (this.meus.n >= fim && !temBorda(c)) return;
    // Atraso maior: o comando anterior vale por mais tempo.
    semBorda(antes);
    while (this.meus.n < fim - 1) this.meus.poe(antes, 0);
    this.meus.poe(c, 0);
    this.envia();
  }

  tira() {
    const t = this.t++, sobra = this.dele.n - t - 1;
    for (const T of this.trilhas) while (T.n <= t) T.poe(NEUTRO, 0); // (o dele só falta quando ele já se foi)
    if (t - this.folgaEm >= 30) { this.folga = [sobra, this.folga[0]]; this.folgaEm = t; } else if (sobra < this.folga[0]) this.folga[0] = sobra;
    return this.trilhas.map((T) => desempacota(T.b, t * TAM));
  }

  // O outro não volta: a vaga dele fica com a IA (m.vaiEmbora), e o jogo não espera mais ninguém.
  segueSozinho() { this.sozinho = true; this.ritmo = 1; this.dele.n = Math.min(this.dele.n, this.t); this.fecha(); }

  fecha() { this.elo.oncomando = () => {}; }

  // ---------- pacote ----------

  envia() {
    if (this.sozinho) return;
    const D = this.dv, de = this.confirmado, n = Math.min(JANELA, this.meus.n - de);
    this.enviouEm = this.agora; this.devo = false; this.seq = (this.seq + 1) & 0xffff;
    D.setUint16(0, this.partida); D.setUint16(2, this.seq);
    D.setUint32(4, this.dele.n); D.setUint32(8, de); D.setUint32(12, this.t);
    D.setUint8(16, n); D.setUint8(17, this.faltas);
    D.setInt8(18, Math.min(99, this.folga[0], this.folga[1]));
    D.setInt8(19, Math.max(-127, Math.min(127, Math.round((this.adiante || 0) * 4))));
    D.setUint32(20, this.conta[0]); D.setUint32(24, this.conta[1]);
    this.pacote.set(this.meus.b.subarray(de * TAM, (de + n) * TAM), CABECA);
    this.elo.comanda(this.pacote.subarray(0, CABECA + n * TAM));
  }

  // Pacote atrasado ou repetido não atrapalha: o comando de um passo nunca muda, e o que já se
  // tem é ignorado.
  recebe(b) {
    if (b.length < CABECA) return;
    const D = new DataView(b.buffer, b.byteOffset, b.length), n = D.getUint8(16);
    if (D.getUint16(0) !== this.partida || n > JANELA || b.length !== CABECA + n * TAM) return;
    const conf = D.getUint32(4), de = D.getUint32(8), dele = this.dele;
    if (conf > this.confirmado && conf <= this.meus.n) this.confirmado = conf;
    if (n) this.devo = true;
    if (de <= dele.n) {
      const ate = Math.min(de + n, Math.max(this.t, this.fimFita) + FRENTE);
      while (dele.n < ate) dele.poe(b, CABECA + (dele.n - de) * TAM);
    }
    const seq = D.getUint16(2);
    if (seq === this.viu || ((seq - this.viu) & 0xffff) >= 0x8000) return; // o resto só vale do mais novo
    this.viu = seq;
    this.ajusta(D.getUint8(17), D.getInt8(18));
    // Cada um vê o outro atrasado pelo tempo da viagem; na diferença dos dois, a viagem some.
    const d = this.t - D.getUint32(12);
    if (Math.abs(d) < 32) {
      this.adiante = this.adiante === null ? d : this.adiante + (d - this.adiante) / 16;
      const e = (this.adiante - D.getInt8(19) / 4) / 2, f = Math.max(0, Math.abs(e) - 0.4);
      this.ritmo = 1 - Math.sign(e) * Math.min(0.03, f * 0.015);
    }
    const tc = D.getUint32(20);
    if (tc !== NADA) { this.contaDele = [tc, D.getUint32(24)]; this.compara(); }
  }

  // O meu atraso, pelo que o outro conta: se ele esperou por mim, sobe; se há tempo sobra comando
  // meu lá, desce.
  ajusta(faltas, folga) {
    const t = this.agora;
    if (this.faltasDele < 0) { this.faltasDele = faltas; this.folgadoDesde = t; return; }
    if (faltas !== this.faltasDele) {
      this.faltasDele = faltas; this.folgadoDesde = t;
      if (t - this.engasgo < 1000) return;
      if (t - this.faltouEm < JUNTAS && t - this.subiuEm > 120) { this.subiuEm = t; this.atraso = Math.min(MAX, this.atraso + 1); }
      this.faltouEm = t;
    } else if (folga < 2) this.folgadoDesde = t;
    else if (t - this.folgadoDesde > (folga > 3 ? DESCE / 3 : DESCE)) { this.folgadoDesde = t; this.atraso = Math.max(MIN, this.atraso - 1); }
  }

  // ---------- conferência ----------

  confere(t, resumo) {
    this.conta = [t, resumo >>> 0];
    this.contas.set(t, resumo >>> 0);
    if (this.contas.size > 20) this.contas.delete(this.contas.keys().next().value);
    this.compara();
  }
  compara() {
    if (!this.contaDele) return;
    const [t, h] = this.contaDele, eu = this.contas.get(t);
    if (eu === undefined) return; // ainda não cheguei lá
    this.contas.delete(t); this.contaDele = null;
    if (eu === h) this.conferidos++; else this.ondiverge(t);
  }

  // ---------- fita ----------

  // Todos os comandos desde o começo, em JSON (vai por E.manda): quem recarregou a página refaz
  // a partida com eles.
  fita() { return { partida: this.partida, viu: this.viu, fins: this.trilhas.map((T) => T.n), d: this.trilhas.map(enrola) }; }

  // Quem voltou: um Passo já com a fita, no passo 0. Rode `while (P.refazendo) m.step(SIM_DT, ...P.tira())`
  // (aos poucos, com a tela viva) e siga normal.
  static deFita(fita, { elo, eu }) {
    const P = new Passo({ elo, eu, partida: fita.partida });
    P.trilhas.forEach((T, i) => { T.n = 0; desenrola(fita.d[i], T, fita.fins[i]); });
    P.confirmado = P.meus.n; P.seq = fita.viu; P.fimFita = Math.min(...fita.fins);
    return P;
  }
}

// Fita: por passo, um byte com o que mudou (os 3 de botões, moveX, moveZ, o empurrão, aimX, aimZ)
// e os bytes novos; zero quer dizer igual, e o seguinte diz quantas vezes (até 255). Em base64,
// em textos curtos, que passam pela limpeza.
const GRUPO = [[0], [1], [2], [3], [4], [5, 6], [7], [8]];
const LINHA = 2400; // bytes por texto (múltiplo de 3)

function enrola(T) {
  const S = [], era = new Uint8Array(TAM);
  let igual = 0;
  const fecha = () => { for (; igual > 0; igual -= 255) S.push(0, Math.min(255, igual)); igual = 0; };
  for (let i = 0; i < T.n * TAM; i += TAM) {
    let m = 0;
    for (let q = 0; q < TAM; q++) if (T.b[i + q] !== era[q]) m |= 1 << (q > 5 ? q - 1 : q);
    if (!m) { igual++; continue; }
    fecha();
    S.push(m);
    for (let k = 0; k < 8; k++) if (m & (1 << k)) for (const q of GRUPO[k]) S.push(era[q] = T.b[i + q]);
  }
  fecha();
  const L = [];
  for (let i = 0; i < S.length; i += LINHA) L.push(btoa(String.fromCharCode(...S.slice(i, i + LINHA))));
  return L;
}

function desenrola(L, T, fim) {
  const S = L.flatMap((s) => Array.from(atob(s), (c) => c.charCodeAt(0))), era = new Uint8Array(TAM);
  for (let i = 0; i < S.length && T.n < fim;) {
    const m = S[i++];
    if (!m) { for (let k = S[i++]; k > 0 && T.n < fim; k--) T.poe(era, 0); continue; }
    for (let k = 0; k < 8; k++) if (m & (1 << k)) for (const q of GRUPO[k]) era[q] = S[i++];
    T.poe(era, 0);
  }
  if (T.n !== fim) throw new Error('Fita da partida incompleta.');
}

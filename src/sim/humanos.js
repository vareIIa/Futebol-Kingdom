// Quem joga a partida. Cada humano tem o seu time, o seu jogador e o seu comando em
// curso (força do chute, comando guardado, troca de jogador, pedidos da carreira). Sem
// nenhum é a demonstração: os dois times ficam com a IA. Podem ser dois em times
// diferentes (um contra o outro) ou no mesmo time (em dupla).
//
//   m.users        os humanos, na ordem em que entraram · m.hum[T] os do time T
//   m.mando[T]     um humano manda no time T inteiro (false: só IA, ou cada um na sua vaga)
//   p.hum          o humano que controla p agora, ou null
//   m.U            o humano da vez: this.controlled, this.charge, this.buf… (DELE) são os
//                  dele. Quem escreve o comando (match.js, updateUser) lê como se houvesse
//                  um só; o resto do motor pergunta por p.hum.
//   m.local        o humano desta máquina. Fora do passo a vez é dele: é o que a tela, a
//                  câmera e o som mostram. Nunca pode decidir nada dentro do passo, porque
//                  as duas máquinas de uma partida online têm um valor diferente.
import { Math } from '../core/mat.js';
import { Gestos } from './comandos.js';

export const IDLE_INPUT = Object.freeze({
  moveX: 0, moveZ: 0, sprint: false,
  passPressed: false, lobPressed: false, throughPressed: false,
  shootHeld: false, shootPressed: false, shootReleased: false,
  skillPressed: false, closeHeld: false, switchPressed: false,
  flickX: 0, flickZ: 0,
  chipHeld: false, finesseHeld: false, // modificadores do chute (cavadinha, colocado)
  // Analógico direito a cada leitura (no teclado: WASD com U segurado) e U
  // segurado: gestos dos dribles (duplo, segurar, meia-lua).
  aimX: 0, aimZ: 0, skillHeld: false,
  // Botões de passe segurados: a força do passe vem do tempo segurado.
  passHeld: false, throughHeld: false, lobHeld: false,
  // Comandos de companheiro (ai.js, humanCues): LB / RB no toque com a bola.
  cueRun: false, cueShort: false,
  moralPressed: false, // bola quente, na quadra (rua.js)
  semTroca: false, // desligou a troca automática de jogador (opção de cada um)
});

const DELE = ['lock', 'lockOut', 'controlled', 'input', 'charge', 'passCharge', 'passChargeKind', 'aimPoint',
  'buf', 'bufPower', 'bufKind', 'pediuEm', 'gesto', 'skillQueued', 'skillCmd', 'swallowShot', 'recvFor', 'recvArmed', 'recvSx', 'recvSz',
  'flickArmed', 'switchPair', 'switchAt', 'manualSwitchAt', 'autoSwitchPending', 'heldT',
  'ask', 'soloSpot', 'soloVem', 'soloTouchAt', 'soloIdleT', 'lockFrom'];

export class Humano {
  // lock: { slot } controla só essa vaga a partida inteira (solo.js); stay: o técnico só o
  // tira por lesão (partida rápida com o craque do jogador). fora: assiste desde o começo, e por
  // quê (carreira em dupla: 'lesionado', 'suspenso', 'convocado').
  constructor(n, { team = 0, lock = null, fora = '' } = {}) {
    this.n = n; this.team = team; this.lock = lock ? { slot: lock.slot, stay: !!lock.stay } : fora ? { slot: -1, stay: false } : null;
    this.fora = fora;
    this._p = null; this.input = IDLE_INPUT;
    this.bufPower = 0; this.bufKind = ''; this.pediuEm = -99; this.gesto = new Gestos(); this.skillCmd = null; this.swallowShot = false;
    this.recvFor = null; this.recvArmed = false; this.recvSx = 0; this.recvSz = 0;
    this.comeca(0); this.saida();
  }

  get controlled() { return this._p; }
  set controlled(p) {
    if (this._p && this._p.hum === this) this._p.hum = null;
    this._p = p;
    if (p) p.hum = this;
  }

  // Começo de partida.
  comeca(time) {
    this.charge = 0; this.passCharge = 0; this.passChargeKind = ''; this.aimPoint = null;
    this.heldT = 0; // s parado de posse da bola (defense.js, trackHeld)
    // Carreira de jogador (solo.js): saída de campo, pedido em curso, último toque e entrada.
    this.lockOut = this.fora; this.ask = null; this.soloSpot = null; this.soloVem = -99; this.soloTouchAt = -99; this.lockFrom = time;
    this.soloIdleT = 0; // s de bola rolando sem comando dele
  }

  // Cada saída de bola.
  saida() {
    this.buf = null; this.skillQueued = 0;
    this.switchPair = null; this.switchAt = -9; this.manualSwitchAt = -9; this.autoSwitchPending = false; this.flickArmed = true;
  }
}

// this.controlled, this.charge… da partida: os do humano da vez.
export function daVez(proto) {
  for (const k of DELE) Object.defineProperty(proto, k, { get() { return this.U[k]; }, set(v) { this.U[k] = v; } });
}

export const humanoMethods = {
  chegam(users) {
    this.ninguem = new Humano(-1); // na demonstração a vez é dele: não controla ninguém
    this.users = users.map((u, i) => new Humano(i, u));
    this.local = 0;
    this.contaHumanos();
  },

  contaHumanos() {
    this.demo = !this.users.length;
    this.hum = [0, 1].map((T) => this.users.filter((u) => u.team === T));
    this.mando = this.hum.map((L) => L.some((u) => !u.lock));
    this.usersFlip = [...this.users].reverse();
    this.U = this.users[this.local] || this.users[0] || this.ninguem;
  },

  // Esta máquina é a do humano n (só a tela quer saber).
  souO(n) { this.local = n; this.contaHumanos(); },

  // Largou a partida: o que era dele fica com a IA.
  vaiEmbora(n) {
    const u = this.users.find((q) => q.n === n);
    if (!u) return;
    u.controlled = null;
    this.users = this.users.filter((q) => q !== u);
    this.local = Math.max(0, this.users.findIndex((q) => q === this.U));
    this.contaHumanos();
  },

  // fn para cada humano, com ele na vez. Quem vai primeiro alterna a cada passo, como na
  // IA (match.js, updateOrder): ser sempre o primeiro era vantagem.
  cadaHumano(fn) {
    const U = this.U;
    for (const u of this.tick & 1 ? this.usersFlip : this.users) { this.U = u; fn(u); }
    this.U = U;
  },

  // O controle passa a p (quem recebe o passe, quem cobra). Quem tem vaga fixa nunca troca.
  // Com dois no time: a quem passou a bola; se ela veio de outro jeito, a quem está mais perto.
  takeControl(p) {
    // (O goleiro, só com a bola: goleiro-controle.js.)
    if ((p.role === 'GK' && this.owner !== p) || p.hum || !this.mando[p.team]) return;
    let quem = null, bd = Infinity;
    for (const u of this.hum[p.team]) {
      if (u.lock) continue;
      const c = u.controlled, d = !c || c === this.lastTouch ? -1 : Math.hypot(c.x - p.x, c.z - p.z);
      if (d < bd) { bd = d; quem = u; }
    }
    quem.controlled = p;
  },

  // O jogador de linha mais perto de (x, z) que ninguém mais controla.
  livrePerto(team, x, z, except = null) {
    let best = null, bd = Infinity;
    for (const p of this.players) {
      if (p.team !== team || p.role === 'GK' || p === except || p.hum || this.absent(p)) continue;
      const d = Math.hypot(p.x - x, p.z - z);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  },
};

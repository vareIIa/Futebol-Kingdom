// Carreira de jogador: a partida inteira controlando uma vaga só (lock = { slot }).
// Métodos da partida; quem atende aos pedidos é a IA (ai.js, answerAsk).
//
// O controle nunca troca e os outros dez jogam pela IA completa. Com a bola num
// companheiro, os botões viram pedidos: passe pede no pé, profundidade pede na
// frente, lançamento pede pelo alto, chute manda chutar.
import { Math } from '../core/mat.js';
import { SOLO as S } from '../config.js';
import { QUADRA } from './campo.js';
import { offerSpot } from './ai-attack.js';
import { lugarNaQuadra } from './quadra.js';
import { attackDir } from './sides.js';
import { clamp } from './util.js';

// (u: de qual humano se fala; sem ele, o da vez.)
export const soloMethods = {
  // O jogador da carreira, enquanto está em campo.
  soloPlayer(u = this.U) { return u.lock && !u.lockOut ? this.players.find((p) => p.team === u.team && p.slot === u.lock.slot) : null; },

  // Saiu de campo ('sub' | 'red'): a partida segue sem ele.
  leaveLock(how, u) {
    const id = this.soloPlayer(u).id;
    u.controlled = null; u.lockOut = how; u.ask = null;
    this.events.push({ type: 'lockOut', how, id, user: u.n });
  },

  // A cada passo, antes de ler os botões: lugar da função (para o marcador no
  // chão), há quanto tempo ele não toca na bola e a validade do pedido em curso.
  updateSolo(dt, i) {
    const p = this.controlled;
    if (!this.lock || !p) return;
    if (i && (Math.hypot(i.moveX, i.moveZ) > 0.3 || i.passPressed || i.throughPressed || i.lobPressed || i.shootHeld || i.closeHeld || i.finesseHeld || i.sprint)) {
      this.soloIdleT = 0;
      if (this.spState && this.spState.taker === p && !QUADRA) this.spState.t = 0; // está escolhendo a cobrança
    } else if (this.phase === 'play' && !this.deadBall) this.soloIdleT += dt;
    if (this.owner === p) this.soloTouchAt = this.time;
    if (this.tick % 6 === 0 || !this.soloSpot) this.soloSpot = (QUADRA ? lugarNaQuadra : offerSpot)(this, p);
    const a = this.ask;
    if (!a) return;
    p.call = true; // braço erguido e preferência no passe (bestPass)
    a.age += dt;
    // O relógio do pedido só corre com a bola no pé de alguém que possa atender.
    if (this.owner && this.owner.team === p.team) a.t -= dt;
    const came = this.owner === p || this.passTarget === p;
    if (!came && a.t > 0 && a.age < S.askMax && this.possessionTeam() === p.team) return;
    this.ask = null;
    if (came) this.events.push({ type: 'ask', ok: true, kind: a.kind, id: p.id, by: this.lastTouch ? this.lastTouch.id : -1, user: this.U.n });
    else if (a.t <= 0) this.events.push({ type: 'ask', ok: false, kind: a.kind, id: p.id, why: a.why, bad: a.bad, user: this.U.n });
  },

  // Pedido que o goleiro com a bola pode atender (keeper.js, distribute): livre e
  // em condição de jogo.
  askedMate(gk) {
    for (const u of this.hum[gk.team]) {
      const p = u.controlled, a = u.ask;
      if (!u.lock || !p || p.x * attackDir(p.team) > this.offLine[p.team]) continue;
      if (!(a && a.kind !== 'shoot') && (this.soloIdle(u) < S.idleFull || this.soloAway(u) > 0)) continue; // pediu, ou está esquecido
      if (!this.players.some((q) => q.team !== p.team && !q.sentOff && Math.hypot(q.x - p.x, q.z - p.z) < 3)) return p;
    }
    return null;
  },

  // Bola no pé de um companheiro, ou a caminho de um (não dele).
  matePlaying(p) {
    if (this.owner) return this.owner !== p && this.owner.team === p.team;
    const pt = this.passTarget;
    return !!pt && pt !== p && pt.team === p.team;
  },

  askBall(kind) {
    const p = this.controlled;
    if (this.ask && this.ask.kind === kind && this.ask.age < 0.3) return; // aperto repetido
    // why e bad são escritos por quem avalia (ai.js): o motivo da recusa.
    this.ask = { kind, t: S.askTime, age: 0, why: '', bad: false };
    p.call = true;
  },

  // Confiança do time no jogador (0 a 1), pela nota do jogo: com a nota alta os
  // companheiros arriscam o passe mais difícil para ele.
  soloTrust(u = this.U) { return clamp(0.5 + (this.ledger.rating(u.controlled) - 6) * 0.22, 0.1, 1); },

  // Segundos sem tocar na bola: os companheiros procuram quem está esquecido.
  soloIdle(u = this.U) { return this.time - Math.max(u.soloTouchAt, u.lockFrom); },

  // Sem comando nenhum com a bola em jogo (largou o controle), de 0 (presente) a 1:
  // os companheiros deixam de contar com ele e jogam entre si. Pedir vale sempre.
  soloAway(u = this.U) { return u.lock && !u.ask ? clamp((u.soloIdleT - S.awayFrom) / (S.awayFull - S.awayFrom), 0, 1) : 0; },

  // Não conta para cobrar nem para receber: expulso, ou o jogador que largou o controle.
  absent(p) { return p.sentOff || (!!p.hum && this.soloAway(p.hum) >= 1); },

  // Marcação que se distrai: de tempos em tempos o marcador dá um passo a mais
  // de distância (0 a 1). Sem sorteio: o mesmo jogo repete igual.
  soloSlack() {
    const u = (this.time % S.slackEvery) / S.slackTime;
    return u < 1 ? Math.sin(Math.PI * u) : 0;
  },

  // À frente da linha com a bola num companheiro: impedido se ela vier agora.
  soloOffside() {
    const p = this.controlled, o = this.owner;
    return !!p && !!o && o !== p && o.team === p.team && !this.deadBall && p.x * attackDir(p.team) > this.offLine[p.team] + 0.3;
  },
};

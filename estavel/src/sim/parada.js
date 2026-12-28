// A parada: a bola saiu, ou o juiz apitou. Antes da cobrança o lance acaba de
// acontecer: a bola segue rolando até a placa, quem corria freia, quem estava no chão
// se levanta, quem sofreu a falta cai, cada um reage (moods.js). Só então o jogo corta
// para a cobrança, como na transmissão: sai o evento 'cut' (a tela passa de um plano ao
// outro, ui/passagem.js) e as posições mudam (restart, restarts.js). Ninguém, nem a
// bola, troca de lugar à vista. O apito do intervalo e o do fim passam por aqui também
// (kind 'end').
//
// this.parada: null, ou { team, x, z, kind, taker, victim, t, dur, corte }. Enquanto
// dura, phase é 'restart', a bola não tem dono e o relógio do jogo não anda.
import { Math } from '../core/mat.js';
import { BALL, MATCH, RUA } from '../config.js';
import { CAMPO, HL, HW, GHW, GH, GD, PAREDE, QUADRA } from './campo.js';
import { corpos } from './bodies.js';
import { collideGoalFrame } from './collide.js';
import { settle } from './moods.js';
import { esquece } from './after.js';
import { parede } from './rua.js';

const R = BALL.radius;
const CORTE = 3; // passos entre o aviso do corte e a troca de lugar (a tela precisa desenhar o último quadro)

function bate(b, eixo, lim, volta) {
  const v = 'v' + eixo, t = eixo === 'x' ? 'vz' : 'vx', s = Math.sign(b[eixo]);
  b[eixo] = s * lim;
  if (b[v] * s > 0) b[v] *= -volta;
  b[t] *= 0.75; b.spinY = 0;
}

// A bola fora do campo: bate na placa (ou passa por cima dela), para na arquibancada,
// na rede (por fora, por cima ou por dentro, se entrou depois do apito). O que há em volta
// vem do campo (campos.js, volta).
function fora(b) {
  const ax = Math.abs(b.x), az = Math.abs(b.z), ax0 = Math.abs(b.px), az0 = Math.abs(b.pz);
  const V = CAMPO.volta, REDE = HL + GD, LADO = HW + V.lado - R, FUNDO = HL + V.fundo - R, DEGRAU_L = HW + V.degrauL, DEGRAU_F = HL + V.degrauF;
  if (ax > HL && ax < REDE + R && az < GHW + R && b.y < GH + R) {
    if (b.py >= GH) { b.y = GH + R; b.vy = 0; b.vx *= 0.9; b.vz *= 0.9; }
    else if (az0 >= GHW) { b.z = Math.sign(b.pz) * (GHW + R); b.vz *= -0.15; b.vx *= 0.8; }
    else if (ax0 >= REDE) { b.x = Math.sign(b.px) * (REDE + R); b.vx *= -0.15; b.vz *= 0.8; }
    else {
      if (ax > REDE - R) { b.x = Math.sign(b.x) * (REDE - R); b.vx *= -0.1; b.vz *= 0.4; b.vy *= 0.4; }
      if (az > GHW - R) { b.z = Math.sign(b.z) * (GHW - R); b.vz *= -0.1; b.vx *= 0.6; }
    }
  }
  if (PAREDE) { parede(b); return; }
  if (b.y < V.altura + R) {
    if (az > LADO && az0 <= LADO) bate(b, 'z', LADO, 0.35);
    if (ax > FUNDO && ax0 <= FUNDO && az > V.vao) bate(b, 'x', FUNDO, 0.35);
  }
  if (az > DEGRAU_L) bate(b, 'z', DEGRAU_L, 0.1);
  if (ax > DEGRAU_F) bate(b, 'x', DEGRAU_F, 0.1);
}

export const paradaMethods = {
  acaba() { this.phase = 'fulltime'; this.events.push({ type: 'fulltime' }); },

  // S: { team, x, z, kind, taker, victim }, o que restart() vai receber (com victim, cobra
  // o companheiro mais perto, que não seja ela). pausa: qual dos tempos de MATCH.beat vale.
  stopPlay(S, pausa = S.kind) {
    if (this.parada) return;
    for (const p of this.players) {
      if (p.action === 'skill') this.endSkill(p, false);
      if (p.kick || p.volleyQ) this.desarma(p, false);
      p.volleyQ = null; p.volleyArmed = false; p.kickHold = 0; p.armT = 0;
      p.jockey = false; p.shield = false; p.wall = false; p.call = false;
    }
    this.owner = null; this.passTarget = null; this.crossAim = null; this.offside = null; this.advantage = null;
    for (const u of this.users) { u.buf = null; u.charge = 0; }
    this.deadBall = null; this.deadBallT = 0; this.endSetPiece(); this.saida = null;
    this.phase = 'restart'; this.phaseT = MATCH.beatAfter;
    this.parada = { taker: null, victim: null, ...S, t: 0, dur: (MATCH.beat[pausa] ?? 0.9) * (QUADRA ? RUA.pausa : 1), corte: 0 };
    while (this.cardsDue.length) this.giveCard(...this.cardsDue.shift()); // cartão que esperava a bola parar
  },

  stepParada(dt) {
    const S = this.parada, b = this.ball;
    S.t += dt;
    for (const p of this.players) {
      if (!p.busy || p.action === 'off' || p.mood === 'caiu') continue;
      p.hit = true; // bote e carrinho em curso terminam sem valer
      this.updateAction(p, dt);
    }
    settle(this, dt);
    corpos(this, dt);
    b.decel = BALL.rollDecel;
    b.step(dt);
    const fr = collideGoalFrame(b, dt, this.rng);
    if (fr) this.events.push({ type: 'post', hit: fr.hit, speed: fr.speed });
    fora(b);
    this.animFields(dt);
    if (S.corte) { if (--S.corte === 0) this.endParada(); return; }
    // Quem joga pode adiantar: qualquer botão de passe ou chute.
    const pressa = S.t > MATCH.beatSkip && this.users.some(({ input: i }) => i.passPressed || i.shootPressed || i.throughPressed || i.lobPressed);
    if (S.t >= S.dur || pressa) { S.corte = CORTE; this.events.push({ type: 'cut' }); }
  },

  endParada() {
    const S = this.parada;
    this.parada = null;
    for (const p of this.players) { esquece(p); if (p.mood === 'caiu') { p.mood = ''; p.action = 'none'; p.actionT = 0; } }
    if (S.kind === 'end') {
      if (this.half === 1 && !QUADRA) this.halftime(); else this.acaba();
      return;
    }
    this.restart(S.team, S.x, S.z, S.kind, S.victim ? this.nearestOutfield(S.team, S.x, S.z, S.victim) : S.taker);
    this.phaseT = S.kind === 'penalty' ? 1 : MATCH.beatAfter;
    // O quadro entre este passo e o anterior não pode ligar os dois lugares.
    for (const p of this.players) { p.pFacing = p.facing; p.savePrev(); }
    this.ball.savePrev();
  },
};

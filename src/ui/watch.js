// Detecta, a partir do estado, lances que a simulação não anuncia como evento:
// chute/passe no instante do contato, toque de condução, domínio e quique.
// Só lê a partida. Chame tick() uma vez depois de cada match.step().
//
// Devolve uma lista de { type: 'kick'|'touch'|'trap'|'bounce'|'duel', ... } do tick.

import { DOMINIO } from '../config.js';

export class Watch {
  constructor(match) {
    this.match = match;
    this.out = [];
    this.reset();
  }

  reset() {
    const n = this.match.players.length;
    this.kick = new Array(n).fill(null);  // chute armado no tick anterior (tipo)
    this.touchT = new Array(n).fill(0);
    this.duelT = new Array(n).fill(0);     // passos desde o último encosto no ombro a ombro
    this.owner = null;
    this.vy = 0;
    this.phase = this.match.phase;
  }

  tick() {
    const m = this.match, b = m.ball, out = this.out;
    out.length = 0;
    const live = m.phase === 'play';

    for (const p of m.players) {
      const was = this.kick[p.id];
      // O chute armado sumiu e a bola saiu do pé dele: foi o contato.
      if (was && !p.kick && m.lastTouch === p && m.owner !== p) {
        const speed = Math.hypot(b.vx, b.vy, b.vz);
        if (speed > 1.5) out.push({ type: 'kick', kind: was, p, speed, team: p.team });
      }
      this.kick[p.id] = p.kick ? p.kick.kind || p.kickKind || 'pass' : null;
      // Toque de condução: o tempo do gesto da perna é rearmado.
      // (A bola que ele amorteceu e soltou, sim/dominio.js, é um contato só.)
      const solta = p.cedeK === 'chao' && p.cedeT > DOMINIO.dura - 0.12 && p.cedeT < DOMINIO.dura - 0.02;
      if (p.touchT > this.touchT[p.id] + 0.04 && m.owner === p && !solta) out.push({ type: 'touch', p, speed: p.speed });
      this.touchT[p.id] = p.touchT;
      // Corpo com corpo: a trombada (e: quanto foi forte, 0..1) e, no ombro a ombro, o
      // primeiro encosto e de novo de tempos em tempos enquanto dura.
      if (this.duelT[p.id] > 0) this.duelT[p.id]--;
      const e = p.baque > 1 ? Math.min(1, 0.25 + (p.baque - 1) / 4) : p.duel ? 0.6 : 0;
      if (e && this.duelT[p.id] === 0) { this.duelT[p.id] = 24; out.push({ type: 'duel', p, e }); }
    }

    if (m.owner && m.owner !== this.owner && live && this.owner === null) {
      out.push({ type: 'trap', p: m.owner, team: m.owner.team });
    }
    if (m.owner !== this.owner) out.push({ type: 'owner', p: m.owner, prev: this.owner });
    this.owner = m.owner;

    // Quique: a velocidade vertical virou de descendo para subindo junto do chão.
    if (!m.owner && this.vy < -1.2 && b.vy > 0.3 && b.y < 0.4) out.push({ type: 'bounce', vy: -this.vy });
    this.vy = b.vy;

    if (m.phase !== this.phase) { out.push({ type: 'phase', from: this.phase, to: m.phase }); this.phase = m.phase; }
    return out;
  }
}

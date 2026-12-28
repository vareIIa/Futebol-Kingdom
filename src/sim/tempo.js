// Chute no tempo certo: chutou, e aperta de novo na hora em que o pé (ou a cabeça) encontra a bola.
//
//   na hora        ela vai bem mais perto de onde ele mirou, e um pouco mais forte
//   quase          sai como sairia
//   cedo ou tarde  abre e perde força
//
// Só o primeiro aperto de cada chute conta, e quem não aperta de novo chuta como sempre. A perna é rápida: o
// aperto costuma chegar um ou dois passos depois do contato. Por isso a conta é feita com a bola já saindo, numa
// correção pequena do caminho dela, que não se vê.
// Métodos da partida (entram em Match.prototype): usam this. Números em config.js, TEMPO.
import { Math } from '../core/mat.js';
import { BALL, SIM_DT, TEMPO as T } from '../config.js';
import { GH, GHW, HL } from './campo.js';
import { clamp } from './util.js';
import { attackDir } from './sides.js';
import { SHOTS } from './kicks.js';

export const tempoMethods = {
  // Lê o segundo aperto de quem joga com p. Devolve o comando sem ele (já foi usado).
  leTempo(p, input) {
    const G = this.gesto, novo = input.shootPressed, u = p.hum;
    // Chute já decidido, com a bola ainda por bater: no pé, no ar ou de cabeça.
    const vai = p.kick ? SHOTS.has(p.kick.kind) && !this.deadBall : p.volleyQ ? !p.volleyQ.clear
      : (p.action === 'header' || p.action === 'acro') && !p.acroOk && (p.action === 'acro' || (!!u.buf && u.buf.kind === 'shoot'));
    const saiu = !vai && !this.owner && this.lastTouch === p && this.time < this.tiroAte && this.tick - this.kickTick <= T.vale;
    if (!vai && !saiu) { G.bate = -1; return input; }
    if (novo && G.bate === -1) G.bate = this.tick;
    if (saiu && G.bate >= 0) { this.noTempo(p, G.bate - this.kickTick); G.bate = -2; } // (-2: este chute já contou)
    if (!novo) return input;
    this.swallowShot = !!input.shootHeld;
    return { ...input, shootHeld: false, shootPressed: false, shootReleased: false };
  },

  // Onde a bola, do jeito que vai, cruza a linha do gol que p ataca. null: não chega lá.
  cruzaALinha(dir) {
    const g = this.ghost, b = this.ball, gx = dir * HL;
    g.x = b.x; g.y = b.y; g.z = b.z; g.vx = b.vx; g.vy = b.vy; g.vz = b.vz; g.spinY = b.spinY; g.topSpin = b.topSpin; g.decel = BALL.rollDecel;
    let quica = false;
    for (let i = 1; i < 150; i++) {
      const x = g.x, y = g.y, z = g.z, vy = g.vy;
      g.step(SIM_DT);
      if (vy < 0 && g.vy > 0) quica = true;
      if ((g.x - gx) * dir < 0) continue;
      const k = clamp((gx - x) / (g.x - x || 1), 0, 1);
      return { t: (i - 1 + k) * SIM_DT, y: y + (g.y - y) * k, z: z + (g.z - z) * k, quica };
    }
    return null;
  },

  // e: quantos passos depois do contato ele apertou (negativo: antes).
  noTempo(p, e) {
    const grau = e >= T.certo[0] && e <= T.certo[1] ? 1 : e >= T.quase[0] && e <= T.quase[1] ? 0 : -1;
    p.tempoG = grau; p.tempoAte = this.time + T.mostra;
    this.events.push({ type: 'tempo', team: p.team, id: p.id, grau });
    if (!grau) return;
    const b = this.ball, dir = attackDir(p.team), A = this.cruzaALinha(dir);
    if (!A || Math.abs(A.z) > GHW + T.longe || A.y > GH + T.longe) return;
    // O ponto que ele queria: o da mira, no chute com o pé; nas outras, o mais perto dentro do gol.
    const mira = Number.isFinite(p.miraZ) && this.lastHow === 'foot' ? p.miraZ : clamp(A.z, -(GHW - T.trave), GHW - T.trave), alto = clamp(A.y, 0.25, GH - T.trave);
    const s = this.rng() < 0.5 ? -1 : 1, dz = A.z - mira;
    const z = grau > 0 ? mira + dz * T.fica : A.z + (Math.abs(dz) > 0.1 ? Math.sign(dz) : s) * T.abre * (0.5 + this.rng()) * GHW;
    const y = grau > 0 ? alto + (A.y - alto) * T.fica : A.y + T.abre * (this.rng() - 0.25) * GH;
    const f = this.lastShot === 'chip' ? 1 : grau > 0 ? T.forca[0] : T.forca[1];
    b.vx *= f; b.vz *= f;
    for (let i = 0; i < 2; i++) {
      const N = this.cruzaALinha(dir);
      if (!N || N.t < 0.05) return;
      b.vz += (z - N.z) / N.t;
      if (!A.quica && !N.quica) b.vy += (Math.max(BALL.radius, y) - N.y) / N.t;
    }
  },
};

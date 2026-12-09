// Liga a partida ao som: decide o que tocar a partir dos eventos da simulação
// (gol, trave, falta...) e dos lances detectados pelo Watch (chute, toque, quique),
// e regula a empolgação da torcida conforme a bola se aproxima do gol.
import { PITCH } from '../config.js';

const HL = PITCH.halfLength;
const clamp01 = (v) => Math.max(0, Math.min(1, v));

export class SoundDirector {
  constructor(sound) {
    this.s = sound;
    this.hype = 0;       // pico de empolgação que decai (gol, chance clara)
    this.lastShotT = 99; // segundos desde o último chute (para o "uuuh" do chute para fora)
    this.touchGap = 0;   // limita toques muito seguidos
  }

  derived(list) {
    const s = this.s;
    for (const d of list) {
      if (d.type === 'kick' && d.kind !== 'shot') {
        // Força: passe curto ~9 m/s, lançamento ~25 m/s. (O chute vem do evento 'shot'.)
        s.kick(clamp01((d.speed - 8) / 24), 'pass');
      } else if (d.type === 'touch') {
        if (this.touchGap <= 0) { s.touch(clamp01(d.speed / 8)); this.touchGap = 0.07; }
      } else if (d.type === 'trap') {
        s.trap();
      } else if (d.type === 'bounce') {
        s.bounce(d.vy);
      } else if (d.type === 'phase' && d.from === 'kickoff' && d.to === 'play') {
        s.whistleKickoff();
      }
    }
  }

  // match: para ler a velocidade da bola no instante do chute.
  event(e, match) {
    const s = this.s;
    switch (e.type) {
      case 'shot': {
        // O evento sai no contato: a bola já tem a velocidade do chute.
        const b = match ? match.ball : null;
        const power = b ? clamp01((Math.hypot(b.vx, b.vy, b.vz) - 14) / 18) : 0.7;
        s.kick(power, 'shot');
        this.lastShotT = 0;
        this.hype = Math.max(this.hype, 0.5 + 0.4 * power);
        break;
      }
      case 'goal': s.net(26); s.roar(); this.hype = 1; break;
      case 'post': s.post(); s.ooh(1); this.hype = Math.max(this.hype, 0.8); break;
      case 'save': s.ooh(0.8); this.hype = Math.max(this.hype, 0.6); break;
      case 'tackle': s.tackle(); break;
      case 'beaten': s.cheer(); break;
      case 'fulltime': s.whistleEnd(); break;
      case 'out':
        if (e.kind === 'foul' || e.kind === 'offside' || e.kind === 'penalty') s.whistleShort();
        if (e.kind === 'penalty') s.ooh(1);
        // Tiro de meta ou escanteio logo depois de um chute: lance perdido.
        if ((e.kind === 'goalkick' || e.kind === 'corner') && this.lastShotT < 2.5) s.ooh(0.6);
        break;
      default: break;
    }
  }

  // Todo quadro: empolgação de fundo pela distância da bola ao gol que está sendo atacado.
  frame(dt, match, paused) {
    this.lastShotT += dt;
    this.touchGap -= dt;
    this.hype *= Math.exp(-0.35 * dt);
    const b = match.ball;
    const near = clamp01(1 - (HL - Math.abs(b.x)) / 32); // 0 no meio-campo, 1 na linha de fundo
    const base = match.phase === 'play' ? 0.15 + 0.55 * near * near : 0.2;
    const level = paused ? 0.1 : Math.max(base, this.hype);
    this.s.setCrowd(level);
    return level;
  }
}

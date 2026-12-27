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
    this.stepGap = 0;    // passadas de muita gente junta
    this.turnGap = 0;    // e cortes, freadas e arranques dos outros
    this.hear = null;    // (x, z) → { pan, near }: lado da tela e perto do lance (session.js)
    this.ball = null;
  }

  // De que lado da tela saem os próximos sons (sem ponto: do meio).
  at(o) { this.s.from(o && this.hear ? this.hear(o.x, o.z).pan : 0); }

  // Corpo de alguém no gramado (turf.js, watch.js). e: força 0..1; own: quem se
  // controla, que se ouve melhor que os outros.
  body(kind, x, z, e, own) {
    const { pan, near } = this.hear(x, z), s = this.s, k = near * (own ? 1 : 0.65);
    if (k < 0.06) return;
    if (kind === 'step') { if (!own && this.stepGap > 0) return; this.stepGap = 0.07; }
    // Dos outros, só o corte ou a freada forte, um de cada vez: senão vira chiado.
    else if (!own && (kind === 'cut' || kind === 'brake' || kind === 'go')) { if (this.turnGap > 0 || e < 0.5 || kind === 'go') return; this.turnGap = 0.35; }
    s.from(pan);
    if (kind === 'step') s.step(k, e);
    else if (kind === 'cut' || kind === 'brake') s.scrape(k, e);
    else if (kind === 'go') s.dig(k, e);
    else if (kind === 'slide') s.slide(k);
    else s.shoulder(k, e); // ombro a ombro e queda
    s.from();
  }

  derived(list) {
    const s = this.s;
    for (const d of list) {
      this.at(d.p);
      if (d.type === 'kick' && d.kind !== 'shot') {
        // Força: passe curto ~9 m/s, lançamento ~25 m/s. (O chute vem do evento 'shot'.)
        s.kick(clamp01((d.speed - 8) / 24), 'pass');
      } else if (d.type === 'touch') {
        if (this.touchGap <= 0) {
          // Força do toque: quanto a bola sai mais depressa que ele.
          const b = this.ball, v = b ? Math.hypot(b.vx - d.p.vx, b.vz - d.p.vz) / 5 : d.speed / 8;
          s.touch(clamp01(v), d.p.touchKind); this.touchGap = 0.07;
        }
      } else if (d.type === 'trap') {
        s.trap();
      } else if (d.type === 'bounce') {
        s.bounce(d.vy);
      } else if (d.type === 'phase' && d.from === 'kickoff' && d.to === 'play') {
        s.whistleKickoff();
      }
    }
    s.from();
  }

  // match: para ler a velocidade da bola no instante do chute.
  event(e, match) {
    const s = this.s;
    this.at(match ? match.ball : null);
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
      case 'tackle': s.tackle(e.kind); break;
      case 'beaten': s.cheer(); break;
      case 'whistle': s.whistleEnd(e.half); if (e.half === 2) this.hype = Math.max(this.hype, 0.8); break;
      case 'out':
        if (e.kind === 'foul' || e.kind === 'offside' || e.kind === 'penalty') s.whistleShort();
        if (e.kind === 'penalty') s.ooh(1);
        // Tiro de meta ou escanteio logo depois de um chute: lance perdido.
        if ((e.kind === 'goalkick' || e.kind === 'corner') && this.lastShotT < 2.5) s.ooh(0.6);
        break;
      default: break;
    }
    s.from();
  }

  // Todo quadro: empolgação de fundo pela distância da bola ao gol que está sendo atacado.
  frame(dt, match, paused) {
    this.lastShotT += dt;
    this.touchGap -= dt; this.stepGap -= dt; this.turnGap -= dt;
    this.hype *= Math.exp(-0.35 * dt);
    const b = this.ball = match.ball;
    const near = clamp01(1 - (HL - Math.abs(b.x)) / 32); // 0 no meio-campo, 1 na linha de fundo
    const base = match.phase === 'play' ? 0.15 + 0.55 * near * near : 0.2;
    const level = paused ? 0.1 : Math.max(base, this.hype);
    this.s.setCrowd(level);
    return level;
  }
}

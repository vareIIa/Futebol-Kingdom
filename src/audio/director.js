// Liga a partida ao som: decide o que tocar a partir dos eventos da simulação
// (gol, trave, falta...) e dos lances detectados pelo Watch (chute, toque, quique),
// e regula a empolgação da torcida conforme a bola se aproxima do gol. Na quadra, o chão, a
// beira e a gente em volta são os do lugar (quadra.js).
import { LUGAR_SOM } from './quadra.js';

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
    this.cala = 0;       // a torcida calada por quem pediu silêncio (s que faltam)
    this.campo = null; this.L = null; this.bichoT = 4;
  }

  usaCampo(campo, hora) {
    this.campo = campo; this.L = LUGAR_SOM[campo.lugar] || null; this.noite = hora === 'noite';
    this.s.usaLugar(this.L);
  }
  // Futsal e campo têm juiz; na rua, alguém da beira assobia no começo.
  get apita() { return !this.campo.pequeno || this.campo.modo === 'futsal'; }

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
    const piso = this.L ? this.L.piso : 'grama', seco = piso === 'taco' || piso === 'duro';
    if (kind === 'step') s.step(k, e, seco);
    else if (kind === 'cut' || kind === 'brake') { if (piso === 'taco') s.tenis(k, e); else s.scrape(k, e, seco); }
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
        s.bounce(d.vy, this.L ? this.L.piso : 'grama');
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
      case 'wall': s.muro(this.L.muro, clamp01((e.speed - 2) / 18)); break;
      case 'lance': if (e.team === match.U.team) { s.lance(match.rua.moral[e.team]); if (e.nome === 'caneta') { s.ooh(0.7); s.cheer(); } } break;
      case 'moral': if (e.team === match.U.team) s.moralCheia(); break;
      case 'quente': s.esquenta(); s.cheer(); this.hype = Math.max(this.hype, 0.8); break;
      case 'ouro': s.ouro(); this.hype = Math.max(this.hype, 0.7); break;
      case 'post': s.post(); s.ooh(1); this.hype = Math.max(this.hype, 0.8); break;
      case 'save': s.ooh(0.8); this.hype = Math.max(this.hype, 0.6); break;
      case 'tackle': s.tackle(e.kind); break;
      case 'beaten': s.cheer(); break;
      case 'celebra': this.celebra(e, match); break;
      case 'apito': if (this.apita) s.whistleKickoff(); else if (match.saidas === 1) s.assobio(); break;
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

  // Comemoração (sim/celebration.js): o corpo de quem faz e a resposta da arquibancada.
  celebra(e, match) {
    const s = this.s;
    this.at(match ? match.players[e.id] : null);
    if (e.fase === 'desliza') s.slide(1);
    else if (e.fase === 'pousa') { s.shoulder(0.8, 0.7); s.grito(); this.hype = 1; } // (o estádio grita junto na hora do pouso)
    else if (e.fase === 'toque') { if (e.kind === 'toca') s.palma(); else s.shoulder(1, e.kind === 'peitada' ? 1 : 0.5); this.hype = Math.max(this.hype, 0.8); }
    else if (e.kind === 'silencio') this.cala = 1.8; // cala, e estoura quando a mão desce
    else if (e.kind === 'ouvido' || e.kind === 'maestro') { this.hype = 1; s.grito(0.8); }
    else { this.hype = Math.max(this.hype, 0.85); s.cheer(); }
  }

  // Todo quadro: empolgação de fundo pela distância da bola ao gol que está sendo atacado.
  frame(dt, match, paused) {
    this.lastShotT += dt;
    this.touchGap -= dt; this.stepGap -= dt; this.turnGap -= dt;
    this.hype *= Math.exp(-0.35 * dt);
    const b = this.ball = match.ball, C = match.campo;
    const near = clamp01(1 - (C.halfLength - Math.abs(b.x)) / (C.pequeno ? C.halfLength * 0.7 : 32)); // 0 no meio-campo, 1 na linha de fundo
    if (this.L && this.L.bicho && !paused && (this.bichoT -= dt) <= 0) { this.bichoT = 2.5 + Math.random() * 7; this.s.bicho(this.noite); }
    const base = match.phase === 'play' ? 0.15 + 0.55 * near * near : 0.2;
    let level = paused ? 0.1 : Math.max(base, this.hype);
    if (this.cala > 0 && !paused) { level = 0.03; if (match.phase !== 'goal') this.cala = 0; else if ((this.cala -= dt) <= 0) { this.s.grito(); this.hype = 1; } }
    this.s.setCrowd(level);
    return level;
  }
}

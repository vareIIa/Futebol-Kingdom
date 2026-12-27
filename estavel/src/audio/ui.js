// Sons da interface, sintetizados na mesma mesa do jogo (bus "ui" de sound.js):
// secos e curtos, de coisa batida à mão. Foco é toque em caixa de madeira,
// confirmar é carimbo, voltar é papel virando.
export class UiSound {
  constructor(sound) { this.s = sound; this.last = 0; }

  // Batida de madeira: duas ressonâncias que morrem em ~30 ms.
  wood(ctx, t, f, peak, dur = 0.032) {
    const s = this.s;
    for (const [k, a] of [[1, 1], [1.62, 0.55], [2.7, 0.2]]) {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f * k;
      o.connect(s.env(ctx, t, peak * a, 0.001, dur / k ** 0.4, s.ui));
      o.start(t); o.stop(t + dur + 0.05);
    }
  }

  // Sopro filtrado que anda de f0 a f1: papel, feltro.
  paper(ctx, t, f0, f1, dur, peak, q = 0.9) {
    const s = this.s, n = s.noiseSrc(ctx, t, dur), f = ctx.createBiquadFilter();
    f.type = 'bandpass'; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    n.connect(f).connect(s.env(ctx, t, peak, dur * 0.25, dur * 0.75, s.ui));
  }

  thud(ctx, t, f0, f1, dur, peak) {
    const s = this.s, o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    o.connect(s.env(ctx, t, peak, 0.002, dur, s.ui)); o.start(t); o.stop(t + dur + 0.05);
  }

  go(name) { const c = this.s.go(`ui.${name}`); return c ? [c, c.currentTime + 0.002] : []; }

  // Segurar a direção numa lista longa não pode virar metralhadora.
  focus() { const now = performance.now(); if (now - this.last < 45) return; this.last = now; const [c, t] = this.go('focus'); if (c) this.wood(c, t, 1050 * (0.98 + Math.random() * 0.04), 0.1); }
  change(dir = 1) { const [c, t] = this.go('change'); if (c) this.wood(c, t, dir > 0 ? 1480 : 1240, 0.09, 0.024); }
  key() { const [c, t] = this.go('key'); if (c) this.wood(c, t, 1720, 0.08, 0.018); }
  tab() { const [c, t] = this.go('tab'); if (c) { this.paper(c, t, 1800, 3400, 0.07, 0.12); this.wood(c, t + 0.03, 880, 0.08); } }

  // Carimbo: baque na mesa e o estalo da borracha soltando.
  ok() { const [c, t] = this.go('ok'); if (!c) return; this.thud(c, t, 190, 70, 0.075, 0.5); this.paper(c, t, 1500, 700, 0.03, 0.3, 0.7); this.paper(c, t + 0.075, 2600, 3600, 0.022, 0.07, 1.4); }
  back() { const [c, t] = this.go('back'); if (c) { this.paper(c, t, 3800, 1300, 0.1, 0.16); this.paper(c, t + 0.05, 2300, 900, 0.07, 0.08); } }
  page() { const [c, t] = this.go('page'); if (c) this.paper(c, t, 2100, 3300, 0.045, 0.09); }
  // Uma sílaba de quem fala na cena, no tom de cada um: nota abafada, sem palavra.
  voz(f = 160) {
    const [c, t] = this.go('voz'); if (!c) return;
    const s = this.s, o = c.createOscillator(), b = c.createBiquadFilter(), n = f * (0.92 + Math.random() * 0.17); o.type = 'sawtooth'; o.frequency.setValueAtTime(n, t); o.frequency.linearRampToValueAtTime(n * 0.94, t + 0.07);
    b.type = 'bandpass'; b.frequency.value = 520 + f * 1.1 + Math.random() * 260; b.Q.value = 1.6; o.connect(b).connect(s.env(c, t, 0.075, 0.012, 0.055, s.ui)); o.start(t); o.stop(t + 0.12);
  }
  error() { const [c, t] = this.go('error'); if (c) { this.wood(c, t, 330, 0.24, 0.05); this.wood(c, t + 0.085, 262, 0.24, 0.07); } }

  // Registro do personagem: a caneta riscando o papel (dur em s) e o carimbo de mesa,
  // mais pesado que o de confirmar.
  pen(dur = 0.2) { const [c, t] = this.go('pen'); if (c) this.paper(c, t, 2600 + Math.random() * 900, 3900 + Math.random() * 900, dur, 0.1, 2.2); }
  stamp() { const [c, t] = this.go('stamp'); if (!c) return; this.thud(c, t, 150, 42, 0.2, 0.85); this.thud(c, t + 0.012, 310, 90, 0.05, 0.4); this.paper(c, t, 1300, 420, 0.06, 0.4, 0.6); this.wood(c, t + 0.03, 420, 0.12, 0.05); this.paper(c, t + 0.16, 2400, 3800, 0.035, 0.09, 1.4); }

  // Entrar no jogo e abrir partida: surdo, caixa e o papel do cartaz colando.
  start() { const [c, t] = this.go('start'); if (!c) return; this.thud(c, t, 130, 52, 0.26, 0.6); this.paper(c, t + 0.02, 900, 3200, 0.2, 0.16); this.wood(c, t + 0.15, 760, 0.16, 0.05); this.wood(c, t + 0.225, 760, 0.12, 0.04); this.thud(c, t + 0.3, 150, 60, 0.2, 0.45); }
  match() { const [c, t] = this.go('match'); if (!c) return; for (const [d, a] of [[0, 0.6], [0.18, 0.35], [0.27, 0.35], [0.36, 0.7]]) this.thud(c, t + d, 125, 50, 0.24, a); this.paper(c, t, 700, 3800, 0.3, 0.16); }
}

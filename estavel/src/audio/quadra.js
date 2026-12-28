// O som das quadras: a bola no muro, na grade e na tabela de madeira, o quique em cada chão, o
// tênis no taco, a Moral enchendo e o barulho de cada lugar. Métodos de Sound (sound.js);
// quem decide quando é o director.js.

// gente: quanta torcida cabe ali (0 a 1) · eco: [duração (s), quanto se ouve]
export const LUGAR_SOM = {
  rua: { muro: 'reboco', piso: 'duro', gente: 0.34, eco: null, fundo: [260, 0.05, 0.11], bicho: true },
  laje: { muro: 'grade', piso: 'duro', gente: 0.3, eco: null, fundo: [180, 0.06, 0.07], bicho: false },
  ginasio: { muro: 'madeira', piso: 'taco', gente: 0.6, eco: [1.15, 0.2], fundo: [120, 0.02, 0.05], bicho: false },
  viaduto: { muro: 'grade', piso: 'duro', gente: 0.4, eco: [0.85, 0.15], fundo: [210, 0.16, 0.13], bicho: false },
  terrao: { muro: 'grade', piso: 'terra', gente: 0.42, eco: null, fundo: [420, 0.035, 0.09], bicho: true },
};

const CHAO = {
  // baque (de, até, duração, força), estalo (Hz, Q, duração, força); as forças crescem com o quique
  grama: [120, 55, 0.09, 0.12, 0.4, 700, 0.7, 0.04, 0.04, 0.12],
  taco: [152, 86, 0.075, 0.14, 0.42, 1050, 0.9, 0.035, 0.07, 0.2],
  duro: [168, 90, 0.06, 0.13, 0.4, 1550, 0.8, 0.03, 0.08, 0.22],
  terra: [108, 50, 0.09, 0.12, 0.36, 480, 0.6, 0.05, 0.05, 0.1],
};
const NOTAS = [0, 2, 4, 7, 9, 12]; // pentatônica: cada lance uma nota acima, conforme a Moral sobe

export const sonsDaQuadra = {
  // Quique, mais forte quanto maior a velocidade vertical.
  bounce(vy = 3, piso = 'grama') {
    const ctx = this.go('bounce'); if (!ctx) return;
    const t = ctx.currentTime + 0.003, k = Math.min(1, vy / 9), [f0, f1, dur, b0, b1, hz, q, tail, s0, s1] = CHAO[piso];
    this.thump(ctx, t, f0, f1, dur, b0 + b1 * k);
    this.slap(ctx, t, hz, q, tail, s0 + s1 * k);
  },

  // A bola na beira. k: 0..1.
  muro(tipo = 'reboco', k = 0.6) {
    const ctx = this.go('muro'); if (!ctx) return;
    const t = ctx.currentTime + 0.003;
    if (tipo === 'reboco') { this.thump(ctx, t, 176, 78, 0.075, 0.25 + 0.6 * k); this.slap(ctx, t, 900, 0.8, 0.055, 0.12 + 0.35 * k); return; }
    if (tipo === 'madeira') {
      this.thump(ctx, t, 236, 140, 0.1, 0.25 + 0.6 * k); this.slap(ctx, t, 1300, 1.1, 0.035, 0.1 + 0.25 * k);
      for (const [f, a] of [[412, 0.2], [688, 0.11]]) this.tom(ctx, t, f * (0.97 + Math.random() * 0.06), a * (0.4 + 0.6 * k), 0.09);
      return;
    }
    // Grade: os fios batem uns nos outros até assentar.
    this.thump(ctx, t, 128, 66, 0.1, 0.14 + 0.3 * k);
    const dur = 0.28 + 0.3 * k, s = this.noiseSrc(ctx, t, dur), treme = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain();
    lfo.type = 'square'; lfo.frequency.setValueAtTime(46, t); lfo.frequency.exponentialRampToValueAtTime(21, t + dur);
    treme.gain.value = 0.55; lg.gain.value = 0.45; lfo.connect(lg).connect(treme.gain);
    for (const [f, a] of [[1880, 0.6], [2760, 0.8], [3940, 0.5], [5300, 0.3]]) {
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 9;
      const g = ctx.createGain(); g.gain.value = a;
      s.connect(bp).connect(g).connect(treme);
    }
    treme.connect(this.env(ctx, t, 0.35 + 0.75 * k, 0.003, dur, this.dest));
    lfo.start(t); lfo.stop(t + dur + 0.05);
  },

  // Tênis cantando no taco: um pio curto, que desafina no fim.
  tenis(near = 1, force = 0.7) {
    const ctx = this.go('tenis'); if (!ctx || near < 0.05) return;
    const t = ctx.currentTime + 0.003, dur = 0.05 + 0.08 * force, f = 1750 + Math.random() * 900;
    const o = ctx.createOscillator(), bp = ctx.createBiquadFilter(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * 1.16, t + dur * 0.5); o.frequency.linearRampToValueAtTime(f * 0.9, t + dur);
    bp.type = 'bandpass'; bp.frequency.value = f * 1.1; bp.Q.value = 5;
    o.connect(bp).connect(this.env(ctx, t, near * (0.05 + 0.1 * force), 0.008, dur, this.dest));
    o.start(t); o.stop(t + dur + 0.06);
  },

  tom(ctx, t, f, peak, dur, tipo = 'sine', dest = this.dest) {
    const o = ctx.createOscillator(); o.type = tipo; o.frequency.value = f;
    o.connect(this.env(ctx, t, peak, 0.004, dur, dest));
    o.start(t); o.stop(t + dur + 0.05);
  },

  // Assobio de dedo de quem está na beira: na rua, é ele que diz que está valendo.
  assobio() {
    const ctx = this.go('assobio'); if (!ctx) return;
    const t = ctx.currentTime + 0.01, o = ctx.createOscillator(), f = o.frequency, sopro = ctx.createBiquadFilter(), fim = 0.44;
    f.setValueAtTime(1650, t); f.exponentialRampToValueAtTime(2850, t + 0.1); f.linearRampToValueAtTime(2960, t + 0.28); f.exponentialRampToValueAtTime(2200, t + fim);
    const g = ctx.createGain(), fio = ctx.createGain(); g.connect(this.sfx);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.17, t + 0.03); g.gain.setValueAtTime(0.17, t + 0.28); g.gain.exponentialRampToValueAtTime(0.0001, t + fim); // (segura a nota e solta)
    sopro.type = 'bandpass'; sopro.frequency.value = 2900; sopro.Q.value = 2.5; fio.gain.value = 0.3;
    o.connect(g); this.noiseSrc(ctx, t, fim).connect(sopro).connect(fio).connect(g);
    o.start(t); o.stop(t + fim + 0.05);
  },

  // Um lance que encheu a Moral. nivel: 0..1, quanto ela tem agora.
  lance(nivel = 0.5) {
    const ctx = this.go('lance'); if (!ctx) return;
    const t = ctx.currentTime + 0.01, f = 392 * 2 ** (NOTAS[Math.min(5, Math.floor(nivel * 6))] / 12);
    this.tom(ctx, t, f, 0.16, 0.16, 'triangle', this.sfx); this.tom(ctx, t + 0.055, f * 1.5, 0.12, 0.2, 'triangle', this.sfx);
  },
  moralCheia() {
    const ctx = this.go('moralCheia'); if (!ctx) return;
    const t = ctx.currentTime + 0.01;
    [1, 1.26, 1.5, 2].forEach((k, i) => this.tom(ctx, t + i * 0.07, 523 * k, 0.17, 0.26 + i * 0.08, 'triangle', this.sfx));
  },
  // Bola quente: o fogo pega.
  esquenta() {
    const ctx = this.go('esquenta'); if (!ctx) return;
    const t = ctx.currentTime + 0.01, s = this.noiseSrc(ctx, t, 0.7), f = ctx.createBiquadFilter();
    f.type = 'bandpass'; f.Q.value = 0.9; f.frequency.setValueAtTime(260, t); f.frequency.exponentialRampToValueAtTime(2600, t + 0.3); f.frequency.exponentialRampToValueAtTime(700, t + 0.7);
    s.connect(f).connect(this.env(ctx, t, 0.4, 0.22, 0.45, this.sfx));
    this.thump(ctx, t + 0.2, 130, 42, 0.32, 0.42);
    [1, 1.5, 2].forEach((k) => this.tom(ctx, t + 0.22, 294 * k, 0.065, 0.5, 'sawtooth', this.sfx));
  },
  ouro() {
    const ctx = this.go('ouro'); if (!ctx) return;
    const t = ctx.currentTime + 0.01;
    for (const [f, a, d] of [[196, 0.3, 1.6], [294, 0.18, 1.3], [523, 0.12, 0.9], [831, 0.06, 0.7]]) this.tom(ctx, t, f, a, d, 'sine', this.sfx);
  },

  // ---------- o lugar ----------

  // L: LUGAR_SOM[...] ou null (o estádio). Vale na hora e quando o áudio for liberado.
  usaLugar(L) {
    this.lugar = L; this.publico = L ? L.gente : 1;
    if (this.ctx && this.game) this.montaLugar(this.ctx);
  },
  montaLugar(ctx) {
    const V = this.fundoDoLugar;
    if (V) { for (const s of V.fontes) s.stop(); for (const n of V.nos) n.disconnect(); this.fundoDoLugar = null; }
    const L = this.lugar;
    if (!L) return;
    const nos = [], fontes = [], [hz, onda, ganho] = L.fundo;
    // Fundo: a cidade ao longe, que vai e vem devagar.
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain();
    s.buffer = this.brown; s.loop = true; f.type = 'lowpass'; f.frequency.value = hz; g.gain.value = ganho * 3;
    lfo.frequency.value = 0.11; lg.gain.value = onda * 3;
    s.connect(f).connect(g).connect(this.crowdBus); lfo.connect(lg).connect(g.gain);
    s.start(0, Math.random() * s.buffer.duration); lfo.start();
    fontes.push(s, lfo); nos.push(s, f, g, lfo, lg);
    if (L.eco) {
      const [dur, quanto] = L.eco, n = Math.round(ctx.sampleRate * dur), b = ctx.createBuffer(2, n, ctx.sampleRate), c = ctx.createConvolver(), m = ctx.createGain();
      for (let ch = 0; ch < 2; ch++) { const x = b.getChannelData(ch); for (let i = 0, y = 0; i < n; i++) { y += ((Math.random() * 2 - 1) - y) * (0.62 - 0.4 * i / n); x[i] = y * (1 - i / n) ** 2.6; } }
      c.buffer = b; m.gain.value = quanto;
      this.sfx.connect(c).connect(m).connect(this.game);
      nos.push(c, m);
    }
    this.fundoDoLugar = { fontes, nos };
  },
  // Passarinho de tarde, grilo de noite.
  bicho(noite) {
    const ctx = this.go('bicho'); if (!ctx) return;
    const t = ctx.currentTime + 0.02, f = noite ? 4300 : 2700 + Math.random() * 1500, n = noite ? 5 : 2 + Math.floor(Math.random() * 4);
    this.from(Math.random() * 2 - 1);
    for (let i = 0; i < n; i++) {
      const o = ctx.createOscillator(), a = t + i * (noite ? 0.055 : 0.13 + Math.random() * 0.05), d = noite ? 0.03 : 0.07;
      o.frequency.setValueAtTime(f, a); o.frequency.exponentialRampToValueAtTime(f * (noite ? 1 : 0.7 + Math.random() * 0.7), a + d);
      o.connect(this.env(ctx, a, noite ? 0.012 : 0.03, 0.008, d, this.dest)); o.start(a); o.stop(a + d + 0.05);
    }
    this.from();
  },
};

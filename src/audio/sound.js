// Som 100% sintetizado com Web Audio: nenhum arquivo é baixado.
//
// Política de autoplay: o AudioContext só é criado dentro de um gesto do usuário
// (clique, toque ou tecla). Antes disso todas as chamadas de som são ignoradas
// em silêncio, sem aviso no console.
//
// Cadeia: cada som → bus (efeitos | torcida → jogo; interface; música) → master (volume/mudo)
// → compressor → saída. Cada bus tem o volume da opção dele; a pausa cala só o jogo. `fora` é o
// canal dos jogos da cidade: volume dos efeitos, mas soa com o campo calado.
// from(pan) escolhe de que lado da tela saem os efeitos tocados em seguida.

import { TESTE, store } from '../core/store.js';
import { sonsDaQuadra } from './quadra.js';

const STORE_KEY = 'futebol-arcade-audio';
// Ganho de cada bus com a opção em 100%.
const BUS_GAIN = { sfx: 0.9, crowd: 0.55, ui: 1.6, music: 1 };
const PANS = [-0.7, -0.35, 0, 0.35, 0.7]; // lados prontos: a panorâmica não cria nó a cada som

// ---------- corpo: chuteira, gramado e trombada ----------
//
// Desenhados uma vez em memória, com algumas versões de cada um: tocar custa dois
// nós. Grama é ruído quebradiço (muitos estalinhos, poucos fortes) entre 900 e
// 5000 Hz; terra e corpo são baques abaixo de 120 Hz.
//   step     passada: a trava entra (baque surdo) e a grama cede; calcanhar e ponta
//   scrape   corte e freada: a trava rasga a grama, do agudo ao grave
//   dig      arranque: baque curto e um puxão de grama
//   slide    carrinho: a perna cai e o corpo escorrega, chiando até parar
//   shoulder ombro a ombro: corpo contra corpo, sem estalo
const RATE = 44100, TAU = Math.PI * 2;
const BODY = {
  step: [4, 0.13, (x) => { thud(x, 92, 58, 0.016, 0.55); grass(x, 0.001, 0.002, 0.016, [3300, 3300], 0.5); grass(x, 0.024, 0.004, 0.02, [2500, 2500], 0.38); }],
  scrape: [3, 0.26, (x) => { thud(x, 84, 52, 0.028, 0.5); grass(x, 0, 0.014, 0.05, [3000, 1100], 1); grass(x, 0.004, 0.02, 0.04, [700, 420], 0.6); }],
  dig: [3, 0.17, (x) => { thud(x, 88, 48, 0.034, 0.9); grass(x, 0.002, 0.005, 0.026, [2300, 1500], 0.55); }],
  slide: [2, 0.75, (x) => { thud(x, 72, 44, 0.05, 0.8); grass(x, 0.02, 0.05, 0.17, [2100, 750], 0.8); grass(x, 0.03, 0.08, 0.13, [4600, 3000], 0.22); }],
  shoulder: [2, 0.2, (x) => { thud(x, 116, 62, 0.036, 1); grass(x, 0, 0.004, 0.022, [520, 380], 0.45); }],
};
// Baque: fundamental que cai de f0 a f1 e some (fall: tempo de cair a 1/e, s).
function thud(x, f0, f1, fall, gain) {
  for (let i = 0, ph = 0; i < x.length; i++) {
    const t = i / RATE;
    x[i] += Math.sin(ph) * gain * Math.min(1, t / 0.002) * Math.exp(-t / fall);
    ph += TAU * (f1 + (f0 - f1) * Math.exp(-t / (fall * 0.7))) / RATE;
  }
}
// Grama: ruído de poucos grãos fortes por um filtro que anda de band[0] a band[1] Hz.
function grass(x, at, attack, fall, band, gain) {
  const i0 = Math.round(at * RATE), n = x.length - i0, y = new Float32Array(n);
  let low = 0, mid = 0, top = 1e-9;
  for (let i = 0; i < n; i++) {
    const t = i / RATE, r = Math.random() * 2 - 1, f = 2 * Math.sin(Math.PI * (band[1] + (band[0] - band[1]) * Math.exp(-t / (fall * 1.2))) / RATE);
    low += f * mid; mid += f * (Math.sign(r) * Math.abs(r) ** 3 - low - 1.1 * mid);
    y[i] = mid * Math.min(1, t / attack) * Math.exp(-Math.max(0, t - attack) / fall);
    top = Math.max(top, Math.abs(y[i]));
  }
  for (let i = 0; i < n; i++) x[i0 + i] += y[i] / top * gain;
}
// Pico em 1 e pontas em zero, para nada estalar.
function bodySound([, dur, draw]) {
  const x = new Float32Array(Math.round(dur * RATE)), n = Math.round(0.02 * RATE);
  draw(x);
  let top = 1e-9;
  for (const v of x) top = Math.max(top, Math.abs(v));
  for (let i = 0; i < x.length; i++) x[i] *= Math.min(1, i / 8, (x.length - 1 - i) / n) / top;
  return x;
}

// Toque por parte do pé: baque (de, até, duração, força) e estalo (Hz, Q, duração, força).
const TOUCH = {
  dentro: [215, 105, 0.055, 0.24, 1800, 1.1, 0.026, 0.12],
  fora: [260, 130, 0.04, 0.19, 2700, 1.5, 0.02, 0.13],
  peito: [195, 82, 0.06, 0.32, 2300, 1.2, 0.03, 0.18],
  sola: [150, 85, 0.06, 0.22, 800, 0.7, 0.045, 0.1],
};

export class Sound {
  constructor() {
    this.ctx = null;
    this.volume = 0.8;
    this.buses = { sfx: 1, crowd: 1, ui: 0.7, music: 0.6 }; // volumes separados (0..1): efeitos, torcida, interface, música
    this.muted = false;
    this.paused = false;
    this.counts = {};      // disparos por tipo (inclusive antes de liberar o áudio), para depuração
    this.played = {};      // só os que chegaram a gerar nós de áudio
    this.crowdLevel = 0;   // 0..1, empolgação atual da torcida
    this.publico = 1;      // 0..1, quanta gente há em volta (na quadra, pouca: quadra.js)
    this.lugar = null; this.fundoDoLugar = null;
    this.onChange = null;  // avisa a interface quando volume/mudo mudam
    const s = store.get(STORE_KEY);
    if (s && typeof s.volume === 'number') { this.volume = Math.min(1, Math.max(0, s.volume)); this.muted = !!s.muted; }
    if (s && s.buses) for (const k in this.buses) if (typeof s.buses[k] === 'number') this.buses[k] = Math.min(1, Math.max(0, s.buses[k]));
    if (TESTE) this.muted = true;

    // Libera no primeiro gesto. Fica escutando até conseguir (um gesto pode não
    // contar como ativação, por exemplo uma tecla de sistema).
    this.unlock = this.unlock.bind(this);
    for (const ev of ['pointerdown', 'keydown', 'touchstart']) window.addEventListener(ev, this.unlock, { capture: true });
  }

  get ready() { return !!this.ctx && this.ctx.state === 'running'; }

  unlock() {
    // Sem ativação do usuário, criar o contexto gera aviso no console: espera.
    const ua = navigator.userActivation;
    if (ua && !ua.isActive && !ua.hasBeenActive) return;
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC({ latencyHint: 'interactive' });
        this.build(this.ctx, this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    } catch { return; }
    if (this.ctx && this.ctx.state !== 'closed') {
      for (const ev of ['pointerdown', 'keydown', 'touchstart']) window.removeEventListener(ev, this.unlock, { capture: true });
    }
  }

  // Monta a mesa de som num contexto (o real ou um OfflineAudioContext de teste).
  build(ctx, dest) {
    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -14; this.comp.ratio.value = 4;
    this.comp.attack.value = 0.004; this.comp.release.value = 0.2;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.volume;
    this.master.connect(this.comp).connect(dest);
    this.game = ctx.createGain(); this.game.gain.value = this.paused ? 0 : 1; this.game.connect(this.master);
    const bus = (k, to) => { const g = ctx.createGain(); g.gain.value = BUS_GAIN[k] * this.buses[k]; g.connect(to); return g; };
    this.sfx = bus('sfx', this.game);
    const lift = ctx.createGain(); lift.gain.value = Math.SQRT2; lift.connect(this.sfx); // (o panorâmico tira 3 dB do centro)
    this.sides = PANS.map((v) => { const p = ctx.createStereoPanner(); p.pan.value = v; p.connect(lift); return p; });
    this.dest = this.sides[2];
    this.fora = bus('sfx', this.master);
    this.crowdBus = bus('crowd', this.game);
    this.ui = bus('ui', this.master);
    this.music = bus('music', this.master); // trilha dos menus (music.js)

    // Ruído branco compartilhado (2 s), base de torcida, rede, apito e couro.
    const n = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    // Ruído "marrom": graves da massa de gente.
    this.brown = ctx.createBuffer(1, n, ctx.sampleRate);
    const b = this.brown.getChannelData(0);
    let last = 0;
    for (let i = 0; i < n; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; b[i] = last * 3.5; }

    this.waves ||= Object.fromEntries(Object.entries(BODY).map(([k, d]) => [k, Array.from({ length: d[0] }, () => bodySound(d))]));
    this.body = {};
    for (const k in this.waves) this.body[k] = this.waves[k].map((x) => { const b = ctx.createBuffer(1, x.length, RATE); b.copyToChannel(x, 0); return b; });

    this.startCrowd(ctx); this.montaLugar(ctx);
  }

  // De que lado saem os próximos efeitos: -1 (esquerda da tela) a 1.
  from(pan = 0) { if (this.sides) this.dest = this.sides[Math.max(0, Math.min(4, Math.round(pan * 2) + 2))]; }

  // Torcida de fundo: duas camadas de ruído filtrado em laço, com ganho controlado
  // pela empolgação (setCrowd) e uma ondulação lenta para não soar como chiado fixo.
  startCrowd(ctx) {
    const layer = (buf, type, freq, q, gain) => {
      const src = ctx.createBufferSource();
      src.buffer = buf; src.loop = true;
      src.loopStart = 0; src.loopEnd = buf.duration;
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = ctx.createGain(); g.gain.value = gain;
      src.connect(f).connect(g).connect(this.crowdBus);
      src.start(0, Math.random() * buf.duration);
      return { src, f, g };
    };
    this.crowdLow = layer(this.brown, 'lowpass', 420, 0.5, 0.35);
    this.crowdMid = layer(this.noise, 'bandpass', 900, 0.6, 0.05);
    // Ondulação: um LFO bem lento mexe no ganho da camada do meio.
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.23;
    const lg = ctx.createGain(); lg.gain.value = 0.015;
    lfo.connect(lg).connect(this.crowdMid.g.gain);
    lfo.start();
  }

  // ---------- controle ----------

  setVolume(v) {
    this.volume = Math.min(1, Math.max(0, v));
    if (this.volume > 0) this.muted = false;
    this.applyMaster();
  }

  // name: 'sfx' | 'crowd' | 'ui' | 'music'
  setBus(name, v) {
    this.buses[name] = Math.min(1, Math.max(0, v));
    const node = { sfx: this.sfx, crowd: this.crowdBus, ui: this.ui, music: this.music }[name];
    if (this.ctx) for (const g of name === 'sfx' ? [node, this.fora] : [node]) if (g) g.gain.setTargetAtTime(BUS_GAIN[name] * this.buses[name], this.ctx.currentTime, 0.03);
    this.save();
  }

  setMuted(m) { this.muted = !!m; this.applyMaster(); }
  toggleMute() { this.setMuted(!this.muted); }

  applyMaster() {
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.03);
    this.save();
    if (this.onChange) this.onChange();
  }
  save() { store.set(STORE_KEY, { volume: this.volume, muted: this.muted, buses: this.buses }); }

  // Pausa e menus: cala o jogo (efeitos e torcida); a interface continua soando.
  setPaused(p) {
    this.paused = p;
    if (this.ctx && this.game) this.game.gain.setTargetAtTime(p ? 0 : 1, this.ctx.currentTime, 0.06);
  }

  // Empolgação de fundo (0..1), chamada todo quadro. Muda devagar.
  setCrowd(level) {
    this.crowdLevel = level;
    if (!this.ready) return;
    const t = this.ctx.currentTime, n = this.publico;
    this.crowdLow.g.gain.setTargetAtTime((0.28 + 0.3 * level) * n, t, 0.6);
    this.crowdMid.g.gain.setTargetAtTime((0.04 + 0.14 * level) * n, t, 0.5);
    this.crowdMid.f.frequency.setTargetAtTime(800 + 500 * level, t, 0.8);
  }

  // ---------- sons ----------

  // Registra o disparo e devolve o contexto se for para tocar.
  go(type) {
    this.counts[type] = (this.counts[type] || 0) + 1;
    if (!this.ready) return null;
    this.played[type] = (this.played[type] || 0) + 1;
    return this.ctx;
  }

  // Envelope de ganho percussivo: ataque curto e queda exponencial.
  env(ctx, t, peak, attack, decay, dest) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    g.connect(dest);
    return g;
  }

  // Trecho de ruído. Mais longo que o buffer: toca em laço (é ruído, não se nota a emenda).
  noiseSrc(ctx, t, dur, buf = this.noise) {
    const s = ctx.createBufferSource();
    s.buffer = buf;
    if (dur + 0.05 >= buf.duration) {
      s.loop = true;
      s.start(t, Math.random() * buf.duration);
      s.stop(t + dur + 0.05);
    } else {
      s.start(t, Math.random() * (buf.duration - dur - 0.05), dur + 0.05);
    }
    return s;
  }

  thump(ctx, t, f0, f1, dur, peak) {
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    o.connect(this.env(ctx, t, peak, 0.003, dur, this.dest));
    o.start(t); o.stop(t + dur + 0.05);
  }

  slap(ctx, t, freq, q, dur, peak) {
    const s = this.noiseSrc(ctx, t, dur);
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    s.connect(f).connect(this.env(ctx, t, peak, 0.002, dur, this.dest));
  }

  // Som do corpo: uma das versões, um pouco mais grave ou aguda a cada vez.
  play(type, gain, rate = 1) {
    if (gain < 0.004) return;
    const ctx = this.go(type); if (!ctx) return;
    const B = this.body[type], s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = B[Math.random() * B.length | 0]; s.playbackRate.value = rate * (0.92 + Math.random() * 0.16);
    g.gain.value = gain;
    s.connect(g).connect(this.dest);
    s.start(ctx.currentTime + 0.002);
  }

  // near: 0..1, quanto se ouve daqui. pace: 0 andando, 1 no pique (mais curta, mais
  // aguda e um pouco mais forte). force: 0..1. seco: no chão duro, sola lisa e sem grama.
  step(near = 1, pace = 0.5, seco = false) { this.play('step', near * (0.06 + 0.13 * pace) * (seco ? 0.7 : 1), (0.85 + 0.35 * pace) * (seco ? 1.4 : 1)); }
  scrape(near = 1, force = 0.7, seco = false) { this.play('scrape', near * (0.07 + 0.2 * force) * (seco ? 0.8 : 1), (1.15 - 0.25 * force) * (seco ? 1.35 : 1)); }
  dig(near = 1, force = 0.7) { this.play('dig', near * (0.08 + 0.17 * force), 1.1 - 0.15 * force); }
  slide(near = 1) { this.play('slide', near * 0.27); }
  shoulder(near = 1, force = 0.7) { this.play('shoulder', near * (0.12 + 0.24 * force)); }

  // Chute e passe: baque grave do pé + estalo de couro, ambos proporcionais à força.
  // power 0..1; kind muda só o timbre (chute é mais encorpado).
  kick(power = 0.5, kind = 'pass') {
    const ctx = this.go(kind === 'shot' ? 'shot' : 'pass'); if (!ctx) return;
    const t = ctx.currentTime + 0.005, p = Math.min(1, Math.max(0, power));
    const shot = kind === 'shot';
    // Ganhos medidos no selfTest: o baque grave precisa de mais ganho para não sumir sob a torcida.
    this.thump(ctx, t, shot ? 150 : 190, shot ? 48 : 70, shot ? 0.16 : 0.1, 1.6 * ((shot ? 0.55 : 0.3) + 0.45 * p));
    this.slap(ctx, t, shot ? 1500 : 2200, 1.2, shot ? 0.07 : 0.045, 1.5 * ((shot ? 0.35 : 0.18) + 0.4 * p));
  }

  // Toque de condução: curto e discreto, senão cansa. part: parte do pé (touch.js). O
  // peito do pé é o mais seco; o lado de dentro, redondo; o de fora, um tapinha; a
  // sola quase não estala, abafa. Mais força, mais couro.
  touch(strength = 0.5, part = 'dentro') {
    const ctx = this.go('touch'); if (!ctx) return;
    const t = ctx.currentTime + 0.003, [f0, f1, dur, low, hz, q, tail, high] = TOUCH[part] || TOUCH.dentro;
    const up = 1 + 0.12 * strength + (Math.random() - 0.5) * 0.06;
    this.thump(ctx, t, f0 * up, f1, dur, low * (0.5 + 0.75 * strength));
    this.slap(ctx, t, hz * up, q, tail, high * (0.35 + 1.1 * strength));
  }

  // Bola chega e é dominada.
  trap() {
    const ctx = this.go('trap'); if (!ctx) return;
    const t = ctx.currentTime + 0.003;
    this.thump(ctx, t, 160, 80, 0.07, 0.2);
    this.slap(ctx, t, 1200, 0.8, 0.04, 0.08);
  }

  // Trave: metal com parciais inarmônicas que soam por quase um segundo.
  post() {
    const ctx = this.go('post'); if (!ctx) return;
    const t = ctx.currentTime + 0.005;
    const parts = [[523, 0.35, 0.9], [1347, 0.22, 0.7], [2213, 0.14, 0.5], [3117, 0.09, 0.35], [4561, 0.05, 0.25]];
    for (const [f, a, d] of parts) {
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.value = f * (1 + (Math.random() - 0.5) * 0.01);
      o.connect(this.env(ctx, t, a, 0.002, d, this.dest));
      o.start(t); o.stop(t + d + 0.1);
    }
    this.thump(ctx, t, 170, 70, 0.12, 0.5);
  }

  // Rede: chiado abafado que "assenta" devagar.
  net(speed = 20) {
    const ctx = this.go('net'); if (!ctx) return;
    const t = ctx.currentTime + 0.01, k = Math.min(1, speed / 30);
    const s = this.noiseSrc(ctx, t, 0.6);
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.9;
    f.frequency.setValueAtTime(1800, t);
    f.frequency.exponentialRampToValueAtTime(500, t + 0.5);
    s.connect(f).connect(this.env(ctx, t, 0.25 + 0.35 * k, 0.02, 0.5, this.sfx));
    this.thump(ctx, t, 110, 60, 0.12, 0.25 * k + 0.1);
  }

  // Bote: pancada seca, com o estalo da chuteira na bola. No carrinho e com o corpo
  // ('slide', 'block') o baque pesa mais; no ombro ('shoulder') não há chuteira.
  tackle(kind = 'poke') {
    if (kind === 'shoulder') { this.shoulder(1, 1); return; }
    const ctx = this.go('tackle'); if (!ctx) return;
    const t = ctx.currentTime + 0.003, k = kind === 'poke' ? 0.75 : 1.1;
    this.thump(ctx, t, 150, 55, 0.08 + 0.04 * k, 0.5 * k);
    this.slap(ctx, t, 1900, 0.9, 0.035, 0.3);
    const s = this.noiseSrc(ctx, t, 0.12);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
    s.connect(f).connect(this.env(ctx, t, 0.22 * k, 0.004, 0.12, this.dest));
  }

  // Apito: tom agudo com o "trinado" da bolinha (modulação rápida de frequência).
  // pattern: lista de [início, duração] em segundos.
  whistle(pattern = [[0, 0.28]], type = 'whistle') {
    const ctx = this.go(type); if (!ctx) return;
    const t0 = ctx.currentTime + 0.01;
    for (const [st, dur] of pattern) {
      const t = t0 + st;
      const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = 2900;
      const lfo = ctx.createOscillator(); lfo.frequency.value = 32;
      const lg = ctx.createGain(); lg.gain.value = 140;
      lfo.connect(lg).connect(o.frequency);
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2900; bp.Q.value = 3;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.32, t + 0.02);
      g.gain.setValueAtTime(0.32, t + dur - 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(bp).connect(g).connect(this.sfx);
      // Sopro: ruído leve junto do tom.
      const s = this.noiseSrc(ctx, t, dur);
      const hp = ctx.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 3200; hp.Q.value = 1.5;
      const ng = ctx.createGain(); ng.gain.value = 0.18;
      s.connect(hp).connect(ng).connect(g);
      o.start(t); lfo.start(t); o.stop(t + dur + 0.02); lfo.stop(t + dur + 0.02);
    }
  }
  whistleShort() { this.whistle([[0, 0.22]], 'whistle'); }
  whistleKickoff() { this.whistle([[0, 0.45]], 'whistleKickoff'); }
  whistleEnd(half = 2) { this.whistle(half === 1 ? [[0, 0.3], [0.42, 0.8]] : [[0, 0.3], [0.42, 0.3], [0.84, 0.9]], 'whistleEnd'); } // intervalo: dois apitos; fim: três

  // Massa de vozes: ruído passando por três "formantes" de vogal aberta.
  voices(ctx, t, peak, attack, hold, release, formants, sweep = 1) {
    const dur = attack + hold + release;
    peak *= 0.25 + 0.75 * this.publico;
    const s = this.noiseSrc(ctx, t, dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.setValueAtTime(peak, t + attack + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(this.crowdBus);
    for (const [f, q, a] of formants) {
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = q;
      bp.frequency.setValueAtTime(f, t);
      bp.frequency.exponentialRampToValueAtTime(f * sweep, t + attack + hold);
      const ga = ctx.createGain(); ga.gain.value = a;
      s.connect(bp).connect(ga).connect(g);
    }
    // Graves da multidão junto.
    const lb = this.noiseSrc(ctx, t, dur, this.brown);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500;
    const lg = ctx.createGain(); lg.gain.value = 0.8;
    lb.connect(lp).connect(lg).connect(g);
  }

  // Explosão do gol: sobe rápido, segura e vai baixando por alguns segundos.
  roar() {
    const ctx = this.go('roar'); if (!ctx) return;
    this.voices(ctx, ctx.currentTime + 0.05, 0.8, 0.35, 2.2, 3.2, [[700, 1.2, 1], [1150, 1.4, 0.7], [2600, 2, 0.25]], 1.15);
  }

  // "Uuuh" de lance perdido (trave, defesa, chute perto).
  ooh(strength = 1) {
    const ctx = this.go('ooh'); if (!ctx) return;
    this.voices(ctx, ctx.currentTime + 0.05, 0.35 + 0.35 * strength, 0.25, 0.35, 0.9, [[380, 2.5, 1], [820, 3, 0.5]], 0.75);
  }

  // Animação curta da torcida num drible bonito.
  cheer() {
    const ctx = this.go('cheer'); if (!ctx) return;
    this.voices(ctx, ctx.currentTime + 0.03, 0.3, 0.15, 0.2, 0.6, [[650, 1.5, 1], [1300, 2, 0.4]], 1.1);
  }

  // O estádio inteiro num grito só, curto (o pouso do salto, a batuta que corta, o silêncio que acaba).
  grito(strength = 1) {
    const ctx = this.go('grito'); if (!ctx) return;
    this.voices(ctx, ctx.currentTime + 0.04, 0.7 * strength, 0.09, 0.4, 1.1, [[640, 1.4, 1], [1180, 1.7, 0.7], [2500, 2, 0.2]], 0.9);
  }

  // Palma na palma: estalo seco e um pouco de ar.
  palma(strength = 1) {
    const ctx = this.go('palma'); if (!ctx) return;
    const t = ctx.currentTime + 0.003;
    this.slap(ctx, t, 1500, 0.7, 0.05, 1.1 * strength); this.slap(ctx, t, 3200, 1.1, 0.025, 0.5 * strength); this.thump(ctx, t, 260, 120, 0.04, 0.25 * strength);
  }

  // Depuração: toca cada som num OfflineAudioContext e mede o volume (RMS) do
  // resultado. Prova por código que cada som gera sinal, sem precisar de alto-falante.
  async selfTest() {
    const names = ['kick', 'shot', 'touch', 'step', 'scrape', 'dig', 'slide', 'shoulder', 'trap', 'bounce', 'post', 'net', 'tackle', 'whistleShort', 'whistleEnd', 'roar', 'ooh', 'cheer', 'grito', 'palma', 'muro', 'tenis', 'assobio', 'lance', 'moralCheia', 'esquenta', 'ouro', 'crowd'];
    const out = {};
    const saved = { ctx: this.ctx, master: this.master, game: this.game, sfx: this.sfx, crowdBus: this.crowdBus, ui: this.ui, comp: this.comp, sides: this.sides, dest: this.dest, body: this.body,
      noise: this.noise, brown: this.brown, fundoDoLugar: this.fundoDoLugar, crowdLow: this.crowdLow, crowdMid: this.crowdMid, counts: this.counts, played: this.played };
    for (const name of names) {
      const ctx = new OfflineAudioContext(1, 44100 * 2.5, 44100);
      this.ctx = ctx; this.fundoDoLugar = null; this.counts = {}; this.played = {};
      const muted = this.muted; this.muted = false;
      this.build(ctx, ctx.destination);
      this.muted = muted;
      // Mede cada som isolado: desliga a torcida de fundo.
      if (name !== 'crowd') { this.crowdLow.src.stop(); this.crowdMid.src.stop(); }
      // OfflineAudioContext começa "suspended" até renderizar: força o ready.
      Object.defineProperty(this, 'ready', { value: true, configurable: true });
      if (name === 'kick') this.kick(0.6, 'pass');
      else if (name === 'shot') this.kick(1, 'shot');
      else if (name !== 'crowd') this[name]();
      delete this.ready;
      const buf = await ctx.startRendering();
      const d = buf.getChannelData(0);
      let s = 0, peak = 0;
      for (let i = 0; i < d.length; i++) { s += d[i] * d[i]; peak = Math.max(peak, Math.abs(d[i])); }
      out[name] = { rms: +Math.sqrt(s / d.length).toFixed(4), peak: +peak.toFixed(3) };
    }
    Object.assign(this, saved);
    return out;
  }
}
Object.assign(Sound.prototype, sonsDaQuadra);

// Som 100% sintetizado com Web Audio: nenhum arquivo é baixado.
//
// Política de autoplay: o AudioContext só é criado dentro de um gesto do usuário
// (clique, toque ou tecla). Antes disso todas as chamadas de som são ignoradas
// em silêncio, sem aviso no console.
//
// Cadeia: cada som → bus (efeitos | torcida → jogo; interface; música) → master (volume/mudo)
// → compressor → saída. Cada bus tem o volume da opção dele; a pausa cala só o jogo.

import { TESTE, store } from '../core/store.js';

const STORE_KEY = 'futebol-arcade-audio';
// Ganho de cada bus com a opção em 100%.
const BUS_GAIN = { sfx: 0.9, crowd: 0.55, ui: 1.6, music: 1 };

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

    this.startCrowd(ctx);
  }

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
    if (node && this.ctx) node.gain.setTargetAtTime(BUS_GAIN[name] * this.buses[name], this.ctx.currentTime, 0.03);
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
    const t = this.ctx.currentTime;
    this.crowdLow.g.gain.setTargetAtTime(0.28 + 0.3 * level, t, 0.6);
    this.crowdMid.g.gain.setTargetAtTime(0.04 + 0.14 * level, t, 0.5);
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
    o.connect(this.env(ctx, t, peak, 0.003, dur, this.sfx));
    o.start(t); o.stop(t + dur + 0.05);
  }

  slap(ctx, t, freq, q, dur, peak) {
    const s = this.noiseSrc(ctx, t, dur);
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    s.connect(f).connect(this.env(ctx, t, peak, 0.002, dur, this.sfx));
  }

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

  // Toque de condução: curto e discreto, senão cansa.
  touch(strength = 0.5) {
    const ctx = this.go('touch'); if (!ctx) return;
    const t = ctx.currentTime + 0.003;
    this.thump(ctx, t, 230, 110, 0.05, 0.16 + 0.14 * strength);
    this.slap(ctx, t, 2600, 1.5, 0.025, 0.08 + 0.07 * strength);
  }

  // Bola chega e é dominada.
  trap() {
    const ctx = this.go('trap'); if (!ctx) return;
    const t = ctx.currentTime + 0.003;
    this.thump(ctx, t, 160, 80, 0.07, 0.2);
    this.slap(ctx, t, 1200, 0.8, 0.04, 0.08);
  }

  // Quique na grama: mais forte quanto maior a velocidade vertical.
  bounce(vy = 3) {
    const ctx = this.go('bounce'); if (!ctx) return;
    const t = ctx.currentTime + 0.003, k = Math.min(1, vy / 9);
    this.thump(ctx, t, 120, 55, 0.09, 0.12 + 0.4 * k);
    this.slap(ctx, t, 700, 0.7, 0.04, 0.04 + 0.12 * k);
  }

  // Trave: metal com parciais inarmônicas que soam por quase um segundo.
  post() {
    const ctx = this.go('post'); if (!ctx) return;
    const t = ctx.currentTime + 0.005;
    const parts = [[523, 0.35, 0.9], [1347, 0.22, 0.7], [2213, 0.14, 0.5], [3117, 0.09, 0.35], [4561, 0.05, 0.25]];
    for (const [f, a, d] of parts) {
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.value = f * (1 + (Math.random() - 0.5) * 0.01);
      o.connect(this.env(ctx, t, a, 0.002, d, this.sfx));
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

  // Bote / carrinho: pancada seca.
  tackle() {
    const ctx = this.go('tackle'); if (!ctx) return;
    const t = ctx.currentTime + 0.003;
    this.thump(ctx, t, 140, 55, 0.12, 0.45);
    const s = this.noiseSrc(ctx, t, 0.12);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
    s.connect(f).connect(this.env(ctx, t, 0.25, 0.004, 0.12, this.sfx));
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
  whistleEnd() { this.whistle([[0, 0.3], [0.42, 0.3], [0.84, 0.9]], 'whistleEnd'); }

  // Massa de vozes: ruído passando por três "formantes" de vogal aberta.
  voices(ctx, t, peak, attack, hold, release, formants, sweep = 1) {
    const dur = attack + hold + release;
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

  // Depuração: toca cada som num OfflineAudioContext e mede o volume (RMS) do
  // resultado. Prova por código que cada som gera sinal, sem precisar de alto-falante.
  async selfTest() {
    const names = ['kick', 'shot', 'touch', 'trap', 'bounce', 'post', 'net', 'tackle', 'whistleShort', 'whistleEnd', 'roar', 'ooh', 'cheer', 'crowd'];
    const out = {};
    const saved = { ctx: this.ctx, master: this.master, game: this.game, sfx: this.sfx, crowdBus: this.crowdBus, ui: this.ui, comp: this.comp,
      noise: this.noise, brown: this.brown, crowdLow: this.crowdLow, crowdMid: this.crowdMid, counts: this.counts, played: this.played };
    for (const name of names) {
      const ctx = new OfflineAudioContext(1, 44100 * 2.5, 44100);
      this.ctx = ctx; this.counts = {}; this.played = {};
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

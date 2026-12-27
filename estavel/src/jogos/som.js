// Base do som dos jogos da cidade, todo sintetizado no canal `fora` do jogo. Cada um estende:
//
//   class SomX extends SomJogo { monta(N, c, s) { ... } }   as fontes que tocam sempre
//   this.ganho(v, para) · filtro(tipo, hz, q, para) · osc(tipo, hz, para) · ruido(buf, para)
//   this.curto(t, dur, pico, { hz, q } | { de, ate, tipo })  um som curto
//   this.festa(f) · this.pausa(p) · this.dispose()
//
// Enquanto o navegador não libera áudio, liga() devolve false: nada toca e nada quebra.
export class SomJogo {
  constructor(sound, volume = 1) { this.s = sound; this.volume = volume; this.N = null; this.para = false; }
  liga() {
    const s = this.s; if (this.N) return true; if (!s || !s.ready) return false;
    const c = this.c = s.ctx, N = this.N = { fontes: [] }, sai = N.sai = c.createGain(); sai.gain.value = 0; sai.connect(s.fora);
    this.monta(N, c, s); sai.gain.setTargetAtTime(this.para ? 0 : this.volume, c.currentTime, 0.15); return true;
  }
  ganho(v, para = this.N.sai) { const g = this.c.createGain(); g.gain.value = v; g.connect(para); return g; }
  filtro(tipo, hz, q, para) { const f = this.c.createBiquadFilter(); f.type = tipo; f.frequency.value = hz; f.Q.value = q; f.connect(para); return f; }
  // tipo: uma forma pronta ou uma PeriodicWave.
  osc(tipo, hz, para) { const o = this.c.createOscillator(); if (typeof tipo === 'string') o.type = tipo; else o.setPeriodicWave(tipo); o.frequency.value = hz; o.connect(para); o.start(); this.N.fontes.push(o); return o; }
  ruido(buf, para) { const o = this.c.createBufferSource(); o.buffer = buf; o.loop = true; o.connect(para); o.start(0, Math.random() * buf.duration); this.N.fontes.push(o); return o; }

  // Um som curto de ruído (hz, q) ou de tom que cai (de, ate).
  curto(t, dur, pico, { hz, q = 1, de, ate, tipo = 'sine', pan = 0, para = null }) {
    const { c, N, s } = this, g = c.createGain(), p = c.createStereoPanner(); p.pan.value = pan; p.connect(para || N.sai); g.connect(p); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(pico, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    if (hz) { const f = c.createBiquadFilter(), b = c.createBufferSource(); f.type = 'bandpass'; f.frequency.value = hz; f.Q.value = q; b.buffer = s.noise; b.connect(f).connect(g); b.start(t, Math.random() * 1.2, dur + 0.05); }
    else { const o = c.createOscillator(); o.type = tipo; o.frequency.setValueAtTime(de, t); o.frequency.exponentialRampToValueAtTime(ate, t + dur); o.connect(g); o.start(t); o.stop(t + dur + 0.05); }
  }
  // Gente gritando: ruído que abre como vogal, e palmas soltas por cima.
  festa(f = 0.7) {
    if (!this.liga()) return; const { c, N, s } = this, t = c.currentTime + 0.01, dur = 1.4 + 2 * f; for (const [hz, q, a] of [[640, 1.4, 0.54], [1180, 1.8, 0.34], [2500, 1.2, 0.09]]) { const b = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(); b.buffer = s.noise; b.loop = true; fl.type = 'bandpass'; fl.frequency.setValueAtTime(hz * 0.8, t); fl.frequency.linearRampToValueAtTime(hz * 1.15, t + 0.35); fl.frequency.linearRampToValueAtTime(hz * 0.9, t + dur); fl.Q.value = q; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(a * f, t + 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); b.connect(fl).connect(g).connect(N.sai); b.start(t, Math.random()); b.stop(t + dur + 0.1); }
    for (let i = 0; i < 26 * f; i++) this.curto(t + 0.15 + Math.random() * dur * 0.8, 0.035, 0.03 + Math.random() * 0.03, { hz: 1300 + Math.random() * 1200, q: 1.5, pan: Math.random() * 1.6 - 0.8 });
  }
  pausa(p) { this.para = p; if (this.N) this.N.sai.gain.setTargetAtTime(p ? 0 : this.volume, this.c.currentTime, 0.05); }
  dispose() { const N = this.N; this.s = null; if (!N) return; const t = this.c.currentTime; N.sai.gain.cancelScheduledValues(t); N.sai.gain.setTargetAtTime(0, t, 0.08); for (const o of N.fontes) o.stop(t + 0.6); setTimeout(() => N.sai.disconnect(), 900); this.N = null; }
}

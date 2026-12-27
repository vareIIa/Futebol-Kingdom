// O som do kartódromo, todo sintetizado: motor de um cilindro, os dos outros pelo lado e pela
// distância, pneu cantando, vento, zebra, grama, pancada, luzes da largada e a arquibancada.
//
//   const s = new SomKart(sound, rivais);   sound: o Sound do jogo
//   s.quadro(eu, outros, povo)              todo quadro, com o estado de cada motor
//   s.luz(n) · s.pancada(f, pan) · s.festa(f) · s.pausa(p) · s.dispose()
import { SomJogo } from '../som.js';

const lim = (v, a, b) => (v < a ? a : v > b ? b : v);
const VOZ = 0.035; // s: quanto cada ajuste leva para chegar (sem estalo)
const TUDO = 0.42; // volume do conjunto: o motor não para nunca, fica uns 6 LU acima da torcida da partida

// Uma explosão por volta do motor: harmônicos que caem aos poucos, um mais forte que o outro.
function explosao(c) {
  const n = 40, re = new Float32Array(n), im = new Float32Array(n), F = [0, 1, 0.82, 0.95, 0.5, 0.72, 0.6, 0.34, 0.5, 0.42, 0.24, 0.36, 0.2, 0.28];
  for (let i = 1; i < n; i++) { const a = (F[i] ?? 0.2 + 0.12 * Math.sin(i * 5.1)) / (1 + (i / 11) ** 1.7), f = i * i * 0.21; re[i] = a * Math.cos(f); im[i] = a * Math.sin(f); }
  return c.createPeriodicWave(re, im);
}
const LATA = new Float32Array(1025).map((_, i) => { const x = i / 512 - 1; return Math.tanh(x * 2.6 + 0.22) - Math.tanh(0.22); });

export class SomKart extends SomJogo {
  constructor(sound, rivais = 0) { super(sound, TUDO); this.rivais = rivais; this.giro = 0.16; this.gas = 0; }

  monta(N, c, s) {
    const ganho = (...a) => this.ganho(...a), filtro = (...a) => this.filtro(...a), osc = (...a) => this.osc(...a), ruido = (...a) => this.ruido(...a);
    const onda = explosao(c);
    // Motor de quem joga: duas ondas numa lata, três ressonâncias do escape e um abafador que abre com o gás.
    N.mg = ganho(0); N.mf = filtro('lowpass', 900, 0.6, N.mg); let f = N.mf; for (const [hz, q, db] of [[150, 1.1, 7], [520, 1.6, 6], [1250, 2.2, 4]]) { const b = c.createBiquadFilter(); b.type = 'peaking'; b.frequency.value = hz; b.Q.value = q; b.gain.value = db; b.connect(f); f = b; }
    const lata = c.createWaveShaper(); lata.curve = LATA; lata.connect(f); N.m1 = osc(onda, 30, ganho(0.62, lata)); N.m2 = osc('sawtooth', 15, ganho(0.2, lata)); N.m2.detune.value = 5;
    // Giro que oscila um pouco, como motor de aluguel.
    const treme = ganho(16, N.m1.detune); treme.connect(N.m2.detune); ruido(s.noise, filtro('lowpass', 9, 0.5, treme));
    N.outros = Array.from({ length: this.rivais }, () => { const p = c.createStereoPanner(); p.connect(N.sai); const g = ganho(0, p), q = filtro('lowpass', 800, 0.9, g), o = osc(onda, 40, q); return { p, g, f: q, o }; });
    // Pneu: um canto que oscila e o raspado da borracha.
    N.cg = ganho(0); const cf = filtro('bandpass', 1050, 2.4, N.cg); N.c1 = osc('sawtooth', 780, ganho(0.5, cf)); N.c2 = osc('triangle', 1130, ganho(0.6, cf)); const vib = ganho(70, N.c1.frequency); vib.connect(N.c2.frequency); ruido(s.noise, filtro('lowpass', 26, 0.7, vib));
    N.rg = ganho(0); ruido(s.noise, filtro('bandpass', 2300, 0.8, N.rg));
    N.vg = ganho(0); N.vf = filtro('bandpass', 480, 0.5, N.vg); ruido(s.noise, N.vf);
    // Zebra: baque surdo no ritmo das faixas. Grama: ronco de terra solta.
    N.zg = ganho(0); const zb = ganho(0, N.zg); ruido(s.brown, filtro('lowpass', 240, 0.8, zb)); N.zo = osc('sawtooth', 10, ganho(0.9, zb.gain)); N.gg = ganho(0); ruido(s.brown, filtro('lowpass', 620, 0.5, N.gg));
    N.pg = ganho(0); N.pf = filtro('bandpass', 850, 0.6, N.pg); ruido(s.noise, N.pf); const pl = ganho(0.9, N.pg); ruido(s.brown, filtro('lowpass', 430, 0.5, pl));
  }

  // eu: { vel 0..1, gas, derrapa, chao, zebra (passadas/s), gira } · outros: [{ d, pan, vel, gas, foge }]
  quadro(eu, outros = [], povo = 0.2) {
    const alvo = Math.max(0.15 + 0.24 * eu.gas, eu.vel + (eu.gira || 0) * 0.22); this.giro += (alvo - this.giro) * 0.2;
    const solta = this.gas - eu.gas > 0.5 && this.giro > 0.55; this.gas += (eu.gas - this.gas) * 0.4; if (!this.liga()) return;
    const { N, c } = this, t = c.currentTime, v = (p, x, k = VOZ) => p.setTargetAtTime(x, t, k), hz = 25 + 74 * this.giro;
    v(N.m1.frequency, hz); v(N.m2.frequency, hz / 2); v(N.mf.frequency, 420 + 1500 * this.gas + 1300 * this.giro); v(N.mg.gain, 0.085 + 0.085 * this.gas + 0.05 * this.giro);
    if (solta && !(this.estala > t)) { this.estala = t + 0.6; for (let i = 0; i < 3; i++) if (Math.random() < 0.7) this.pipoca(t + 0.05 + i * 0.07 + Math.random() * 0.05); }
    N.outros.forEach((q, i) => { const o = outros[i]; if (!o) { v(q.g.gain, 0); return; } v(q.o.frequency, (25 + 74 * Math.max(0.16 + 0.2 * o.gas, o.vel)) * (340 / (340 + lim(o.foge, -30, 30))) * (1 + i * 0.013)); v(q.f.frequency, (500 + 1500 * o.gas) / (1 + o.d / 26)); v(q.g.gain, (0.13 * (0.6 + 0.4 * o.gas)) / (1 + (o.d / 5) ** 1.7), 0.06); v(q.p.pan, lim(o.pan, -0.85, 0.85), 0.05); });
    const d = eu.chao === 'grama' ? 0 : eu.derrapa, k = lim((d - 0.12) / 0.7, 0, 1); v(N.cg.gain, 0.075 * k * k, 0.05); v(N.c1.frequency, 680 + 210 * k + 120 * eu.vel, 0.08); v(N.c2.frequency, 1010 + 260 * k, 0.08); v(N.rg.gain, 0.045 * lim(d * 1.5, 0, 1), 0.05);
    v(N.vg.gain, 0.10 * eu.vel * eu.vel, 0.12); v(N.vf.frequency, 320 + 520 * eu.vel, 0.12); v(N.zg.gain, eu.chao === 'zebra' ? 0.85 : 0, 0.02); v(N.zo.frequency, Math.max(4, eu.zebra || 0)); v(N.gg.gain, eu.chao === 'grama' ? 0.72 * lim(eu.vel * 2.4, 0, 1) : 0, 0.05); v(N.pg.gain, 0.1 * povo, 0.35); v(N.pf.frequency, 700 + 500 * povo, 0.5);
  }

  pipoca(t) { this.curto(t, 0.05, 0.16, { hz: 420 + Math.random() * 260, q: 1.4 }); this.curto(t, 0.06, 0.14, { de: 150, ate: 60 }); }
  pancada(f = 0.5, pan = 0, pneu = false) { if (!this.liga()) return; const t = this.c.currentTime + 0.003, k = 0.35 + 0.65 * lim(f, 0, 1); this.curto(t, pneu ? 0.2 : 0.14, 0.85 * k, { de: pneu ? 105 : 150, ate: 42, pan }); this.curto(t, 0.09, 0.4 * k, { hz: pneu ? 380 : 900, q: 1.1, pan }); if (!pneu) this.curto(t + 0.012, 0.12, 0.2 * k, { hz: 1900, q: 3, pan }); }
  // Luz da largada: três curtas graves e a verde, longa.
  luz(verde = false) { if (!this.liga()) return; const t = this.c.currentTime + 0.003; for (const [m, a] of [[1, 0.16], [2.01, 0.05], [3.02, 0.03]]) this.curto(t, verde ? 0.75 : 0.22, a, { de: (verde ? 880 : 440) * m, ate: (verde ? 874 : 438) * m, tipo: 'triangle' }); }
  // O sino da última volta.
  sino() { if (!this.liga()) return; const t = this.c.currentTime + 0.003; for (let k = 0; k < 3; k++) for (const [hz, a, d] of [[1244, 0.08, 0.5], [2510, 0.045, 0.32], [3720, 0.025, 0.2]]) this.curto(t + k * 0.17, d, a, { de: hz, ate: hz * 0.998 }); }
}

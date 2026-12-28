// O som da prova: motor de popular em marcha lenta, o assobio da ré, o pneu que esfrega quando o
// volante vira parado, passarinho, e tudo em que se encosta.
//
//   s.quadro(dt, { vel 0..1, gas, re, raspa, vira })
//   s.sinal(qual, pan)   o apito de quem orienta: vem, esquerda, direita, para, agora
//   s.partida() · marcha() · cone(f, pan) · tomba(pan) · meiofio(f, pan) · cavalete(f) · buzina(t)
import { SomJogo } from '../som.js';

const VOZ = 0.05;

export class SomBaliza extends SomJogo {
  constructor(sound) { super(sound, 0.62); this.giro = 0; this.gas = 0; this.ave = 1.5; }

  monta(N, c, s) {
    // Quatro cilindros pequenos: a explosão (grave, serrilhada), a metade dela e o chiado da correia.
    N.mg = this.ganho(0); N.mf = this.filtro('lowpass', 320, 0.7, N.mg); const corpo = c.createBiquadFilter(); corpo.type = 'peaking'; corpo.frequency.value = 95; corpo.Q.value = 1; corpo.gain.value = 7; corpo.connect(N.mf);
    N.m1 = this.osc('sawtooth', 28, this.ganho(0.5, corpo)); N.m2 = this.osc('triangle', 14, this.ganho(0.7, corpo)); const treme = this.ganho(22, N.m1.detune); treme.connect(N.m2.detune); this.ruido(s.noise, this.filtro('lowpass', 7, 0.5, treme));
    N.xg = this.ganho(0.004); this.ruido(s.noise, this.filtro('bandpass', 2600, 0.7, N.xg));
    N.rg = this.ganho(0); N.r1 = this.osc('triangle', 300, this.ganho(0.7, N.rg)); N.r2 = this.osc('sine', 600, this.ganho(0.35, N.rg));
    N.pg = this.ganho(0); this.ruido(s.brown, this.filtro('lowpass', 420, 0.5, N.pg)); N.eg = this.ganho(0); this.ruido(s.noise, this.filtro('bandpass', 760, 1.6, N.eg));
    N.ag = this.ganho(0.05); this.ruido(s.brown, this.filtro('lowpass', 260, 0.4, N.ag)); // a rua, longe
  }

  quadro(dt, { vel = 0, gas = 0, re = false, raspa = 0, vira = 0 }) {
    this.gas += (gas - this.gas) * Math.min(1, dt * 6); this.giro += (0.12 * this.gas + 0.85 * vel - this.giro) * Math.min(1, dt * 5); if (!this.liga()) return;
    const { N, c } = this, t = c.currentTime, v = (p, x, k = VOZ) => p.setTargetAtTime(x, t, k), hz = 27 + 46 * this.giro;
    v(N.m1.frequency, hz); v(N.m2.frequency, hz / 2); v(N.mf.frequency, 260 + 420 * this.gas + 300 * this.giro); v(N.mg.gain, 0.15 + 0.07 * this.gas + 0.05 * this.giro);
    v(N.rg.gain, re ? 0.018 * Math.min(1, vel * 5) : 0); v(N.r1.frequency, 170 + 1500 * vel); v(N.r2.frequency, 340 + 3000 * vel);
    v(N.pg.gain, 0.35 * Math.min(1, vel * 1.6)); v(N.eg.gain, 0.05 * Math.min(1, raspa * 4) + (vel < 0.02 ? 0.014 * Math.min(1, vira) : 0));
    if ((this.ave -= dt) < 0) { this.ave = 1.6 + Math.random() * 4.2; const de = 2900 + Math.random() * 1400, pan = Math.random() * 1.6 - 0.8, n = 2 + Math.floor(Math.random() * 4), sobe = Math.random() < 0.5 ? 1.22 : 0.84; for (let i = 0; i < n; i++) this.curto(t + 0.02 + i * (0.09 + Math.random() * 0.05), 0.075, 0.011, { de, ate: de * sobe, pan }); }
  }

  um(f) { if (this.liga()) f(this.c.currentTime + 0.003); }
  partida() { this.um((t) => { for (let i = 0; i < 5; i++) this.curto(t + i * 0.085, 0.09, 0.12, { de: 74, ate: 58, tipo: 'sawtooth' }); this.curto(t + 0.44, 0.3, 0.2, { de: 60, ate: 105, tipo: 'sawtooth' }); }); }
  marcha() { this.um((t) => { this.curto(t, 0.05, 0.16, { hz: 520, q: 1.4 }); this.curto(t, 0.08, 0.3, { de: 135, ate: 62 }); this.curto(t + 0.07, 0.04, 0.09, { hz: 900, q: 2 }); }); }
  // Cone de plástico oco: um "toc" curto e o corpo dele por baixo.
  cone(f, pan) { this.um((t) => { this.curto(t, 0.07, 0.3 * f + 0.1, { hz: 780, q: 2.6, pan }); this.curto(t, 0.13, 0.34 * f + 0.1, { de: 260, ate: 118, pan }); }); }
  tomba(pan) { this.um((t) => { [[0.34, 1], [0.47, 0.5], [0.56, 0.28]].forEach(([d, k]) => { this.curto(t + d, 0.06, 0.3 * k, { hz: 640 + 200 * k, q: 2, pan }); this.curto(t + d, 0.1, 0.28 * k, { de: 210, ate: 105, pan }); }); }); }
  meiofio(f, pan) { this.um((t) => { this.curto(t, 0.2, 0.5 * f + 0.15, { de: 96, ate: 44, pan }); this.curto(t, 0.26, 0.12 * f + 0.05, { hz: 1050, q: 2.4, pan }); this.curto(t + 0.02, 0.16, 0.16, { hz: 260, q: 0.9, pan }); }); }
  cavalete(f) { this.um((t) => { this.curto(t, 0.07, 0.4 * f + 0.15, { hz: 980, q: 4 }); this.curto(t, 0.12, 0.45 * f + 0.15, { de: 210, ate: 110 }); this.curto(t + 0.09, 0.06, 0.2 * f, { hz: 1250, q: 4 }); }); }
  // Cada sinal tem o seu apito: dois curtos subindo, um que desce ou sobe para o lado, o comprido de parar.
  sinal(qual, pan = 0) {
    const L = { vem: [[0, 0.08, 1], [0.13, 0.1, 1.12]], esquerda: [[0, 0.17, 1.08, 0.86]], direita: [[0, 0.17, 0.92, 1.16]], para: [[0, 0.42, 1, 0.98]], agora: [[0, 0.06, 1.2], [0.09, 0.06, 1.2], [0.18, 0.13, 1.34]] }[qual];
    this.um((t) => { for (const [d, dur, a, b = a] of L) { this.curto(t + d, dur, 0.1, { de: 2350 * a, ate: 2350 * b, pan }); this.curto(t + d, dur, 0.05, { hz: 2600 * a, q: 6, pan }); } });
  }
  buzina(d = 0) { this.um((t) => { for (const [k, dur] of [[0, 0.13], [0.2, 0.3]]) for (const hz of [418, 526]) this.curto(t + d + k, dur, 0.06, { de: hz, ate: hz * 0.997, tipo: 'square' }); }); }
}

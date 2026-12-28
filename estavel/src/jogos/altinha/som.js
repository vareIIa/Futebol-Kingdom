// O som da laje: a caixa do Binho tocando um samba que ganha um instrumento a cada nível, o toque de
// cada parte do corpo, o quique no cimento, a gente dos telhados e a cidade ao fundo. A percussão é a
// da trilha dos menus (audio/music.js); o resto é sintetizado aqui.
//
//   const s = new SomAltinha(sound, roda, lado)   o andamento e a batida são os da roda · lado: o lugar de quem ouve
//   s.quadro()                todo quadro: marca o que toca nos próximos instantes
//   s.toque(parte, nota, pan) · s.erra() · s.cai(ultima) · s.quica(f, pan) · s.rua() · s.vira(nivel) · s.brinde()
import { BASS, LAYERS, SWING, amostra, cavaquinho, kitPronto } from '../../audio/music.js';
import { SomJogo } from '../som.js';

const lim = (v, a, b) => (v < a ? a : v > b ? b : v), hz = (m) => 440 * 2 ** ((m - 69) / 12), mod = (n, m) => ((n % m) + m) % m;
const ANTES = 0.16; // s de música marcada adiante do relógio: um quadro lento não falha nota
const MUSICA = 1;   // volume da caixa do Binho: o da trilha dos menus, com os toques por cima

// Dezesseis passos: quatro batidas. O surdo de primeira responde na segunda e na quarta.
const SURDO = [0.8, 0, 0, 0, 0.95, 0, 0, 0, 0.75, 0, 0, 0, 1, 0, 0, 0], CORTE = [0, 0, 0, 0.7, 0, 0, 0.62, 0, 0, 0, 0.7, 0, 0, 0, 0.74, 0], GANZA = [1, 0.42, 0.62, 0.55];
const TAMBORIM = [1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 0, 1, 1, 0, 1, 0], CAIXA = [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0], AGOGO = [2, 0, 0, 1, 0, 0, 2, 0, 1, 1, 0, 2, 0, 1, 0, 0], PALMA = [1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 0];
const CAVACO = [1, 0, 0.5, 1, 0, 0.5, 0.85, 0, 1, 0, 0.85, 0, 0.5, 1, 0, 0.5], BAIXO = [[0, 0, 0.9, 3], [3, 7, 0.5, 1], [4, 7, 1, 3], [7, 0, 0.55, 1], [8, 0, 0.9, 3], [11, 7, 0.5, 1], [12, 7, 0.95, 2], [14, 12, 0.6, 2]];
// Quatro acordes, um por compasso: [baixo, notas do cavaco]. A escala serve a todos.
const ACORDES = [[45, [69, 72, 76, 79]], [50, [69, 72, 74, 78]], [43, [67, 71, 74, 78]], [40, [68, 71, 74, 76]]], ESCALA = [69, 71, 74, 76, 78, 81, 83, 86, 88, 90, 93];
// Uma frase de assobio de dois compassos: [passo, nota, passos que dura].
const ASSOBIO = [[0, 81, 3], [3, 83, 3], [6, 81, 2], [8, 78, 4], [14, 76, 2], [16, 78, 3], [19, 76, 3], [22, 74, 2], [24, 76, 6]];
const MESA = { ...LAYERS, cavaco: { g: 0.13, pan: 0.2 } }, CORDAS = [68, 73, 78, 88]; // de que notas do cavaco há amostra
const CORPO = { pe: { de: 205, ate: 92, dur: 0.1, a: 0.62, hz: 1700, r: 0.3 }, coxa: { de: 150, ate: 78, dur: 0.12, a: 0.66, hz: 720, r: 0.26 }, peito: { de: 112, ate: 60, dur: 0.17, a: 0.8, hz: 420, r: 0.26 }, testa: { de: 285, ate: 175, dur: 0.075, a: 0.5, hz: 2500, r: 0.24 } };
const perto = (L, m) => L.reduce((b, q, i) => (Math.abs(q - m) < Math.abs(L[b] - m) ? i : b), 0);

export class SomAltinha extends SomJogo {
  constructor(sound, roda, lado = 0) {
    super(sound, 0.9); Object.assign(this, { R: roda, lado, passo: null, dif: null, certos: 0, nivel: 0, conta: 0 });
    this.kit = { ...kitPronto(), ...Object.fromEntries(CORDAS.map((m, i) => [`cavaco${i}`, [cavaquinho(hz(m))]])) };
  }

  monta(N, c, s) {
    // A música passa por um filtro só dela: quando a bola cai, abafa como quem fechou a porta.
    N.mg = this.ganho(MUSICA); N.mf = this.filtro('lowpass', 15000, 0.6, N.mg); N.cidade = this.ganho(0.05); this.ruido(s.brown, this.filtro('lowpass', 300, 0.5, N.cidade));
    N.amostras = Object.fromEntries(Object.entries(this.kit).map(([k, L]) => [k, L.map((x) => amostra(c, x))]));
  }

  quadro() {
    if (!this.liga()) return; const { c, N, R } = this, agora = c.currentTime, d = agora - R.t; if (this.para) return;
    // O relógio do jogo e o do áudio andam separados: a diferença é seguida devagar, para a nota não tremer.
    if (this.dif === null || Math.abs(d - this.dif) > 0.07) { this.dif = d; this.passo = null; } else this.dif += (d - this.dif) * 0.04;
    const caiu = R.fase !== 'roda'; N.mf.frequency.setTargetAtTime(caiu ? 420 : 15000, agora, caiu ? 0.08 : 0.25); N.mg.gain.setTargetAtTime(MUSICA * (caiu ? 0.7 : 1), agora, 0.12);
    const ate = agora + ANTES; if (this.passo === null) this.passo = Math.ceil(R.batida(R.t + 0.02) * 4);
    for (let k = 0; k < 32; k++) { const n = this.passo, t = R.tempo(Math.floor(n / 4) + SWING[mod(n, 4)]) + this.dif; if (t > ate) break; if (t > agora - 0.01) this.toca(n, Math.max(t, agora + 0.002)); this.passo++; }
    // Os toques dos outros caem cravados na batida: entram na mesma marcação. (O de outra pessoa soa quando
    // a bola chega ao corpo dela, mesmo que a notícia do aperto ainda esteja a caminho.)
    for (const q of R.fila) if ((q.auto || q.q !== this.lado) && !q.som && q.t + this.dif < ate) { q.som = true; this.corpo(q.parte, Math.max(q.t + this.dif, agora + 0.002), 0.55, lim(q.x / 3.2, -0.6, 0.6)); }
  }

  // ---------- a música ----------

  toca(n, t) {
    const p = mod(n, 16), bar = mod(Math.floor(n / 16), 4), [raiz, notas] = ACORDES[bar], k = this.R.auto ? 2 : this.R.nivel, um = p % 2;
    if (SURDO[p]) this.bate(p % 8 ? 'surdo1' : 'surdo2', 'surdo', t, SURDO[p]);
    this.bate(um ? 'ganza1' : 'ganza0', 'ganza', t, GANZA[p % 4]);
    for (const [q, grau, v, dura] of BAIXO) if (q === p) { const m = raiz + grau - 45, s = m > 9 ? m - 12 : m, i = perto(BASS, s); this.bate(`baixo${i}`, 'baixo', t, v, { rate: 2 ** ((s - BASS[i]) / 12), dura: dura * 0.14 }); }
    if (k >= 1) this.bate(TAMBORIM[p] ? 'tamborim1' : 'tamborim0', 'tamborim', t, TAMBORIM[p] ? (p % 4 ? 0.78 : 0.9) : 0.25);
    // A palhetada desce nos passos cheios e sobe nos outros.
    if (k >= 2 && CAVACO[p]) (um ? [...notas].reverse() : notas).forEach((m, i) => this.corda(t + i * 0.007, m, CAVACO[p] * (1 - 0.1 * i), CAVACO[p] > 0.6 ? 0.2 : 0.05));
    if (k >= 3) { this.bate(CAIXA[p] ? 'caixa1' : 'caixa0', 'caixa', t, CAIXA[p] ? 0.6 : 0.26); if (CORTE[p]) this.bate('surdo3', 'corte', t, CORTE[p]); }
    if (k >= 4 && AGOGO[p]) this.bate(`agogo${AGOGO[p] - 1}`, 'agogo', t, p % 4 ? 0.8 : 0.95);
    if (k >= 5) { if (PALMA[p]) this.bate('palma', 'palma', t, 0.85); for (const [q, nota, dura] of ASSOBIO) if (q === mod(n, 32)) this.assobia(t, hz(nota), dura * 0.12); }
  }
  // Uma amostra na mesa: rate afina, dura corta a corda com a mão.
  bate(nome, camada, t, v, { rate = 1, dura = 0, para = this.N.mf, pan = MESA[camada].pan } = {}) {
    const { c, N } = this, L = N.amostras[nome], o = c.createBufferSource(), g = c.createGain(), p = c.createStereoPanner(), a = v * MESA[camada].g * (0.93 + Math.random() * 0.14); o.buffer = L[this.conta++ % L.length]; o.playbackRate.value = rate; g.gain.value = a; p.pan.value = pan;
    o.connect(g).connect(p).connect(para); o.start(t); if (dura) { g.gain.setValueAtTime(a, t + dura); g.gain.setTargetAtTime(0, t + dura, 0.025); o.stop(t + dura + 0.2); }
  }
  corda(t, m, v, dura, mais) { const i = perto(CORDAS, m); this.bate(`cavaco${i}`, 'cavaco', t, v, { rate: 2 ** ((m - CORDAS[i]) / 12), dura, ...mais }); }
  assobia(t, f, dur) {
    const { c, N, s } = this, o = c.createOscillator(), g = c.createGain(), v = c.createOscillator(), a = c.createGain(), ar = c.createBufferSource(), q = this.filtro('bandpass', f, 14, g); o.frequency.setValueAtTime(f * 0.94, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.05); v.frequency.value = 5.5; a.gain.value = f * 0.011; v.connect(a).connect(o.frequency); ar.buffer = s.noise; ar.loop = true; ar.connect(q);
    o.connect(g).connect(N.mf); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.075, t + 0.04); g.gain.setValueAtTime(0.075, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.06); for (const x of [o, v, ar]) { x.start(t); x.stop(t + dur + 0.1); }
  }

  // ---------- o que acontece ----------

  corpo(parte, t, f, pan) { const q = CORPO[parte]; this.curto(t, q.dur, q.a * f, { de: q.de, ate: q.ate, pan }); this.curto(t, 0.05, q.r * f, { hz: q.hz, q: 0.9, pan }); }
  // No tempo certo, uma corda do cavaco, que sobe a escala a cada acerto seguido.
  toque(parte, nota, pan) {
    if (!this.liga()) return; const t = this.c.currentTime + 0.002; this.corpo(parte, t, nota > 1 ? 1 : 0.8, pan); if (nota < 2) { this.certos = 0; return; }
    const m = ESCALA[this.certos++ % ESCALA.length], para = this.N.sai; this.corda(t, m, 1.5, 0.5, { para, pan }); this.corda(t + 0.004, m + 12, 0.7, 0.4, { para, pan });
  }
  erra() { if (!this.liga()) return; const t = this.c.currentTime + 0.002; this.curto(t, 0.12, 0.22, { hz: 520, q: 0.8 }); }
  cai(ultima) {
    this.certos = 0; if (!this.liga()) return; const { c, N, s } = this, t = c.currentTime + 0.002; if (ultima) { this.corpo('pe', t, 1.2, -0.3); this.curto(t, 0.05, 0.4, { hz: 1100, q: 1.4, pan: -0.3 }); }
    // Um "aaah" que desce.
    for (const [f, a] of [[700, 0.2], [1150, 0.11]]) { const b = c.createBufferSource(), q = c.createBiquadFilter(), g = c.createGain(); b.buffer = s.noise; b.loop = true; q.type = 'bandpass'; q.Q.value = 2.2; q.frequency.setValueAtTime(f, t); q.frequency.exponentialRampToValueAtTime(f * 0.62, t + 0.9); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(a, t + 0.12); g.gain.exponentialRampToValueAtTime(0.0001, t + 1); b.connect(q).connect(g).connect(N.sai); b.start(t, Math.random()); b.stop(t + 1.1); }
  }
  quica(f, pan) { if (!this.liga()) return; const t = this.c.currentTime + 0.002; this.curto(t, 0.09, 0.5 * f, { de: 165, ate: 70, pan }); this.curto(t, 0.03, 0.16 * f, { hz: 1300, q: 0.9, pan }); }
  // Lá embaixo: o baque longe e o cachorro da esquina.
  rua() { if (!this.liga()) return; const t = this.c.currentTime + 0.002; this.curto(t, 0.16, 0.16, { de: 120, ate: 55, pan: 0.1 }); this.curto(t, 0.06, 0.05, { hz: 700, q: 1, pan: 0.1 }); for (const [a, f] of [[0.42, 1], [0.6, 0.94], [1.06, 1.02]]) { this.curto(t + a, 0.11, 0.05, { de: 470 * f, ate: 250 * f, tipo: 'sawtooth', pan: 0.3 }); this.curto(t + a, 0.09, 0.04, { hz: 900 * f, q: 2, pan: 0.3 }); } }
  // Virada de nível: um rufo de caixa que cresce até a batida seguinte, e o agogô em cima dela.
  vira(k) {
    if (!this.liga() || k <= this.nivel) { this.nivel = k; return; } this.nivel = k; const { R } = this, b = Math.floor(R.batida(R.t)) + 1, em = (x) => R.tempo(x) + (this.dif ?? 0);
    for (let i = 0; i < 8; i++) if (em(b + i / 8) > this.c.currentTime) this.bate(i > 3 ? 'caixa1' : 'caixa0', 'caixa', em(b + i / 8), 0.35 + 0.08 * i); this.bate('agogo1', 'agogo', em(b + 1), 1.3); this.bate('surdo3', 'corte', em(b + 1), 1);
  }
  brinde() { if (!this.liga()) return; const t = this.c.currentTime + 0.002; [76, 81, 88].forEach((m, i) => this.corda(t + i * 0.07, m, 1.5, 0.45, { para: this.N.sai })); }
}

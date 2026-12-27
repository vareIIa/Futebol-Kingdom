// Mede o som de um jogo da cidade sem tocar nada: monta a mesa de som do jogo num contexto offline, anda
// de 16 em 16 ms e devolve os números da saída (depois do compressor).
//
//   const r = await ouve({ dur, cria: (sound) => new SomX(sound, …), passo: (dt, som, t) => {…} })
//   r.pico                    maior amostra (1 = estoura)
//   r.lufs, r.seg             volume percebido (ITU BS.1770) do todo e de cada segundo; a torcida da partida fica perto de -27
//   r.faixas                  quanto do volume é grave (< 200 Hz), médio e agudo (> 2,5 kHz), em %
import { Sound } from '/src/audio/sound.js';

// O ouvido: menos grave e um pouco mais de agudo (os dois filtros da norma, para 48 kHz).
function ouvido(X) {
  const Y = new Float32Array(X.length); let a1 = 0, a2 = 0, b1 = 0, b2 = 0, c1 = 0, c2 = 0;
  for (let i = 0; i < X.length; i++) { const x = X[i], y = 1.53512485958697 * x - 2.69169618940638 * a1 + 1.19839281085285 * a2 + 1.69065929318241 * b1 - 0.73248077421585 * b2, z = y - 2 * b1 + b2 + 1.99004745483398 * c1 - 0.99007225036621 * c2; a2 = a1; a1 = x; b2 = b1; b1 = y; c2 = c1; c1 = z; Y[i] = z; }
  return Y;
}

export async function ouve({ dur = 6, cria, passo, hz = 48000 }) {
  const P = 768, c = new OfflineAudioContext(2, Math.ceil(dur * hz), hz), s = new Sound(); Object.assign(s, { ctx: c, muted: false, volume: 0.8, buses: { ...s.buses, sfx: 1 } }); Object.defineProperty(s, 'ready', { get: () => true }); s.build(c, c.destination); s.crowdBus.gain.value = 0;
  const som = cria(s), dt = P / hz; for (let k = 1; k * P < dur * hz; k++) c.suspend((k * P) / hz).then(() => { passo(dt, som, k * dt); c.resume(); }); passo(0, som, 0);
  const b = await c.startRendering(), L = b.getChannelData(0), R = b.getChannelData(1), seg = [], KL = ouvido(L), KR = ouvido(R), volume = (i, n) => { let e = 0; for (let j = i; j < i + n; j++) e += KL[j] ** 2 + KR[j] ** 2; return +(10 * Math.log10(e / n + 1e-12) - 0.691).toFixed(1); }; let pico = 0; for (let i = 0; i < L.length; i++) pico = Math.max(pico, Math.abs(L[i]), Math.abs(R[i]));
  for (let i = 0; i + hz <= L.length; i += hz) seg.push(volume(i, hz));
  // Três faixas por dois filtros de um polo: basta para saber se é grave ou agudo demais.
  const a = 1 - Math.exp((-2 * Math.PI * 200) / hz), d = 1 - Math.exp((-2 * Math.PI * 2500) / hz); let g = 0, m = 0, eg = 0, em = 0, ea = 0; for (let i = 0; i < L.length; i++) { const x = (L[i] + R[i]) / 2; g += a * (x - g); m += d * (x - m); eg += g * g; em += (m - g) ** 2; ea += (x - m) ** 2; } const t = eg + em + ea || 1;
  return { pico: +pico.toFixed(3), lufs: volume(0, L.length), seg, faixas: [eg, em, ea].map((q) => Math.round((100 * q) / t)), L, R, hz };
}

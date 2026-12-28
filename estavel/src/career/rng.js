// Sorteio com semente. O estado do gerador (um inteiro) mora na carreira: mesma
// carreira e mesmas escolhas, mesmos resultados.

// Mistura textos e números num inteiro de 32 bits (FNV-1a). Serve para o que
// precisa ser sorteado sem gastar o gerador: consultas da tela, por exemplo.
export function hash(...parts) {
  let h = 0x811c9dc5;
  const s = parts.join('|');
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12;
  return h >>> 0;
}

const mix = (a) => {
  let t = Math.imul(a ^ (a >>> 15), a | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// Gerador preso ao estado: cada número tirado avança c.rng.
export const rngOf = (c) => () => { c.rng = (c.rng + 0x6d2b79f5) >>> 0; return mix(c.rng); };
// Gerador solto, para sorteios que não mexem no estado.
export const rngFrom = (seed) => rngOf({ rng: seed >>> 0 });

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const round = (v, d = 0) => { const k = [1, 10, 100, 1000, 10000][d]; return Math.round(v * k) / k; };
export const sq = (x) => x * x;
export const int = (r, a, b) => a + Math.floor(r() * (b - a + 1));
export const real = (r, a, b) => a + r() * (b - a);
// Barra que sobe devagar lá em cima (confiança, torcida): nada fica garantido.
export const ease = (v) => clamp(1 - (v - 55) / 50, 0.15, 1);
export const chance = (r, p) => r() < p;
export const pick = (r, list) => list[Math.floor(r() * list.length)];
// Soma de três uniformes: sino barato, sem cauda (sempre entre -3 e 3).
export const gauss = (r) => (r() + r() + r() - 1.5) * 2;

// Escolhe pelo peso; null se todos os pesos forem zero.
export function weighted(r, list, weight) {
  let total = 0;
  const w = list.map((x, i) => { const v = Math.max(0, weight(x, i) || 0); total += v; return v; });
  if (total <= 0) return null;
  let k = r() * total;
  for (let i = 0; i < list.length; i++) { k -= w[i]; if (k < 0) return list[i]; }
  return list[list.length - 1];
}

export function shuffle(r, list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

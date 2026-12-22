// Gestos descritos por dados. Um gesto é uma tabela de trilhas: para cada
// ângulo da pose, pontos [segundos em relação ao contato, valor]. Cada parte do
// corpo tem o seu atraso (lag, em segundos): o quadril lidera, o tronco vem
// depois, os braços e a cabeça por último. É esse descompasso que tira o ar de
// boneco (tudo chegando junto na pose).
//
// Formato:
//   { lag: { legs, hips, torso, arms, head },   // atraso de cada parte (s)
//     add: { chave: [[t, v], ...] },            // somado à pose que já está lá
//     set: { chave: [[t, v], ...] },            // substitui a pose, com o peso do envelope
//     fade: [entrada, saída] }                  // envelope do "set" (s), nas pontas do gesto
// Os gestos são escritos para o lado direito; o lado esquerdo é o espelho.

// Parte do corpo de cada chave da pose (decide o atraso).
const PART = {
  thL: 'legs', thR: 'legs', knL: 'legs', knR: 'legs', hxL: 'legs', hxR: 'legs', hyL: 'legs', hyR: 'legs',
  anL: 'legs', anR: 'legs', amL: 'legs', amR: 'legs',
  roll: 'hips', yawP: 'hips', shift: 'hips', drop: 'hips', fwdS: 'hips',
  lean: 'torso', twist: 'torso', sway: 'torso',
  shL: 'arms', shR: 'arms', elL: 'arms', elR: 'arms', abd: 'arms', abA: 'arms', twL: 'arms', twR: 'arms',
  head: 'head', nod: 'head',
};
// Espelho: troca esquerda e direita e inverte o que é lateral.
const SWAP = { thL: 'thR', thR: 'thL', knL: 'knR', knR: 'knL', hxL: 'hxR', hxR: 'hxL', hyL: 'hyR', hyR: 'hyL',
  anL: 'anR', anR: 'anL', amL: 'amR', amR: 'amL', shL: 'shR', shR: 'shL', elL: 'elR', elR: 'elL', twL: 'twR', twR: 'twL' };
const NEG = { roll: 1, twist: 1, yawP: 1, sway: 1, head: 1, shift: 1, abA: 1 };

// Curva suave pelos pontos (Catmull-Rom): velocidade contínua, sem parar em
// cada ponto como faria uma interpolação ponto a ponto. Fora da faixa, o extremo.
export function sample(keys, t) {
  const n = keys.length;
  if (t <= keys[0][0]) return keys[0][1];
  if (t >= keys[n - 1][0]) return keys[n - 1][1];
  let i = 0;
  while (t > keys[i + 1][0]) i++;
  const k0 = keys[Math.max(0, i - 1)], k1 = keys[i], k2 = keys[i + 1], k3 = keys[Math.min(n - 1, i + 2)];
  const h = k2[0] - k1[0], u = (t - k1[0]) / h;
  // Tangentes pelo vizinho (com o espaçamento desigual levado em conta); nas pontas, zero.
  const m1 = i > 0 ? (k2[1] - k0[1]) / (k2[0] - k0[0]) * h : 0;
  const m2 = i + 2 < n ? (k3[1] - k1[1]) / (k3[0] - k1[0]) * h : 0;
  const u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * k1[1] + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * k2[1] + (u3 - u2) * m2;
}

// Faixa de tempo do gesto (primeiro e último ponto de todas as trilhas), guardada nele.
function span(G) {
  if (G._span) return G._span;
  let a = Infinity, b = -Infinity;
  for (const tbl of [G.add, G.set]) if (tbl) for (const k in tbl) { const ks = tbl[k]; a = Math.min(a, ks[0][0]); b = Math.max(b, ks[ks.length - 1][0]); }
  return (G._span = [a, b]);
}

// Aplica o gesto G na pose t, no instante tr (s em relação ao contato).
// dir = -1 espelha. w: peso geral (0..1). lagK: multiplica os atrasos (estilo do jogador).
// scale: multiplica as trilhas "add" (amplitude do gesto).
export function applyGesture(t, G, tr, dir = 1, w = 1, lagK = 1, scale = 1) {
  if (!(w > 0)) return;
  const lag = G.lag || {}, [a, b] = span(G), fade = G.fade || [0.08, 0.12];
  const at = (k) => tr - (lag[PART[k]] || 0) * lagK;
  const key = (k) => (dir < 0 && SWAP[k]) || k;
  const sgn = (k) => (dir < 0 && NEG[k] ? -1 : 1);
  if (G.add) for (const k in G.add) t[key(k)] += sample(G.add[k], at(k)) * sgn(k) * w * scale;
  if (G.set) {
    for (const k in G.set) {
      const tk = at(k);
      // Envelope por chave: entra no começo e sai no fim do gesto, contando o atraso da parte.
      const e = w * Math.min(clamp01((tk - a) / fade[0] + 1e-9), clamp01((b - tk) / fade[1] + 1e-9));
      if (e <= 0) continue;
      const kk = key(k);
      t[kk] += (sample(G.set[k], tk) * sgn(k) - t[kk]) * e;
    }
  }
}
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x));

// Duração do gesto (do primeiro ao último ponto).
export function gestureSpan(G) { return span(G); }

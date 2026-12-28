// O corpo de quem se joga na bola (bote e carrinho): mais forte que o da corrida,
// mas ainda corpo. O impulso cresce em poucos passos até PLAYER.lungeAcc, o giro até
// PLAYER.lungeYaw, e o pé leva o tempo de a perna esticar para chegar ao alcance todo.
import { Math } from '../core/mat.js';
import { PLAYER, SIM_DT } from '../config.js';
import { angleDiff, clamp, smoothstep } from './util.js';

const TAU = 0.05; // chega à velocidade do impulso sem tranco (s)

// Começa o gesto do embalo em que está. (gax, gaz: a aceleração do gesto; a de
// savePrev tem teto de corrida.)
export function lungeFrom(o) { o.gax = o.ax; o.gaz = o.az; }

// Um passo de impulso: busca a velocidade (vx, vz) com a força do gesto e anda.
export function lungeStep(o, vx, vz, dt) {
  let ax = (vx - o.vx) / TAU, az = (vz - o.vz) / TAU;
  const a = Math.hypot(ax, az), A = PLAYER.lungeAcc;
  if (a > A) { ax *= A / a; az *= A / a; }
  let jx = ax - o.gax, jz = az - o.gaz;
  const j = Math.hypot(jx, jz), J = PLAYER.lungeJerk;
  if (j > J) { jx *= J / j; jz *= J / j; }
  o.gax += jx; o.gaz += jz;
  o.vx += o.gax * dt; o.vz += o.gaz * dt;
  o.x += o.vx * dt; o.z += o.vz * dt;
}

// Vira o corpo para ang com o giro do gesto (acelera e freia, sem salto).
export function lungeTurn(p, ang, dt) {
  const w = clamp(angleDiff(p.facing, ang) * 13, -PLAYER.lungeYaw, PLAYER.lungeYaw);
  p.w += clamp(w - p.w, -PLAYER.lungeYawStep, PLAYER.lungeYawStep);
  p.facing += p.w * dt;
}

// Até onde o pé chega el segundos depois do começo (m); 0: ainda está preparando.
export function footAt(style, el) {
  if (style === 'block') return el < PLAYER.blockWind ? 0 : PLAYER.blockReach;
  return el < PLAYER.pokeWind ? 0 : PLAYER.pokeShort + (PLAYER.pokeReach - PLAYER.pokeShort) * smoothstep(PLAYER.pokeWind, PLAYER.pokeFull, el);
}

// Velocidade do corpo no bote: o bastante para o pé chegar (d: distância até a bola;
// vb: quanto ela foge no rumo do bote). Bola perto é só esticar a perna, não um voo.
export function lungeSpeed(style, el, d, vb) {
  const block = style === 'block', top = block ? PLAYER.blockSpeed : PLAYER.tackleSpeed;
  const v = clamp((d - (block ? 0.45 : 0.75) * PLAYER.pokeReach) / 0.13 + Math.max(0, vb), 1.2, top);
  return block && el < PLAYER.blockWind ? Math.min(v, top * 0.55) : v;
}

export const lungeTime = (style) => (style === 'block' ? PLAYER.blockTime : PLAYER.tackleTime);

// Em quanto tempo o pé de p encosta na bola se o bote sair agora, com ela seguindo a
// (vx, vz): a mesma conta do bote de verdade, passo a passo. Infinity: não chega.
const G = { x: 0, z: 0, vx: 0, vz: 0, gax: 0, gaz: 0 };
export function lungeReach(p, style, bx, bz, vx, vz) {
  G.x = p.x; G.z = p.z; G.vx = p.vx; G.vz = p.vz; G.gax = p.ax; G.gaz = p.az;
  for (let el = SIM_DT, T = lungeTime(style); el < T; el += SIM_DT) {
    bx += vx * SIM_DT; bz += vz * SIM_DT;
    const dx = bx - G.x, dz = bz - G.z, d = Math.hypot(dx, dz) || 1e-3;
    if (d < footAt(style, el)) return el;
    const v = lungeSpeed(style, el, d, (vx * dx + vz * dz) / d);
    lungeStep(G, dx / d * v, dz / d * v, SIM_DT);
  }
  return Infinity;
}

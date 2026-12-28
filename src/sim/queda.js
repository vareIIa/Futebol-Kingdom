// Queda de quem bateu na bola sem equilíbrio: o apoio falha, ele cai, escorrega na grama,
// fica um instante no chão vendo o lance e levanta. p.action é 'queda' o tempo todo
// (ninguém joga caído); o desenho (render/anim/gestures/queda.js) lê o mesmo relógio.
//
//   quedaK  como caiu: 'lado' (sobre o quadril do pé de apoio) | 'sentado' (o apoio escorrega) |
//           'costas', 'peito' (vindo do ar, acrobatics.js: o relógio já começa no gramado)
//   quedaL  para que lado do corpo (+1 direita, -1 esquerda)
//   quedaT  s desde que o apoio falhou · quedaS quando começa a levantar · quedaF quando está em pé
import { Math } from '../core/mat.js';
import { angleDiff, clamp, smoothstep } from './util.js';

export const BATE = 0.42;   // do apoio falhar até o corpo no gramado (s)
const ATRITO = 8;           // escorregando na grama (m/s²)
const SOBE = 0.95;          // de começar a levantar até estar em pé (s)

export function cair(m, p) {
  const torce = angleDiff(p.depH, p.depA);
  // Pé direito batendo cruzado joga o corpo para a esquerda; aberto, ele senta.
  p.quedaK = Math.abs(torce) > 0.25 || p.depV % 3 ? 'lado' : 'sentado';
  p.quedaL = p.depF ? -1 : 1;
  // Só levanta quando já quase parou de escorregar.
  p.quedaT = 0; p.quedaS = BATE + clamp((p.speed - 1.6) / ATRITO, 0.36, 0.75) + 0.02 * p.depV; p.quedaF = p.quedaS + SOBE;
  p.action = 'queda'; p.actionT = p.quedaF;
}

export function updateQueda(m, p, dt) {
  p.quedaT += dt;
  const t = p.quedaT, s = p.speed;
  // No ar o embalo segue; no gramado, o atrito; levantando, sai andando.
  if (t < p.quedaS) {
    const f = Math.max(0, s - (t < BATE ? 2.5 : ATRITO) * dt), k = s > 1e-4 ? f / s : 0;
    p.vx *= k; p.vz *= k; p.tvx = p.vx; p.tvz = p.vz; p.x += p.vx * dt; p.z += p.vz * dt;
  } else {
    // (Os primeiros passos já saem para onde ele quer ir.)
    const v = 1.4 * smoothstep(p.quedaF - 0.3, p.quedaF, t);
    m.steer(p, Math.cos(p.facing), Math.sin(p.facing), v, dt);
  }
  if (t >= p.quedaF) { p.action = 'none'; p.actionT = 0; }
}

// Quem está caído, se refazendo ou no meio de uma bicicleta não disputa, não marca e não aperta ninguém.
export const noChao = (p) => p.action === 'stun' || p.action === 'recover' || p.action === 'queda' || p.action === 'acro';

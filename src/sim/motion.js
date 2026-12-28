// Peso do corpo: como a velocidade e o rumo de um jogador mudam a cada passo.
// A mesma conta serve quem joga (match.js, steer) e a previsão da condução
// (touch.js, prever).
//
// Ninguém muda de velocidade de uma vez. A arrancada começa forte e some
// conforme ele embala; a freada custa alguns passos; a curva tem o raio que a
// velocidade deixa (virando em pique ela abre mais que trotando); e a própria
// aceleração leva uns centésimos para mudar, o tempo de o pé pisar. O corpo gira
// em curva suave (o giro acelera e desacelera) e se adianta ao embalo: quem vai
// virar aponta para o rumo novo antes de a corrida chegar lá.
//
// o: quem se move, com x, z, vx, vz, facing e ax, az (aceleração, m/s²) e w
// (giro do corpo, rad/s) do passo anterior. K: quanto a situação muda cada coisa
// (go, brake, lat, yaw; topo: a nota de velocidade dele; livre: anda para qualquer lado sem precisar se virar; tau: quanto
// demora a mais para mudar de velocidade; passo: o máximo que a aceleração muda num
// passo, para os gestos, que têm mais força).
import { Math } from '../core/mat.js';
import { MOVE as M } from '../config.js';
import { QUADRA } from './campo.js';
import { angleDiff, clamp, passoDe, smoothstep } from './util.js';

const TAU = 2 * Math.PI, C = M.calmo;
export const PESO = { go: 1, brake: 1, lat: 1, yaw: 1, livre: false, tau: 1 };
export const doGoleiro = () => (QUADRA ? M.keeperQuadra : M.keeper);

// O peso K de quem se mexe com a pressa u (0 a 1, p.pressa): no lance, toda a força;
// só se ajeitando no bloco, uma parte dela, e a velocidade muda aos poucos, sem tranco.
export function comPressa(K, u, o = {}) {
  const f = C.forca + (1 - C.forca) * u;
  o.go = K.go * f; o.brake = K.brake * f; o.lat = K.lat * f; o.yaw = K.yaw * (0.8 + 0.2 * u); o.livre = !!K.livre;
  o.tau = C.tau + (1 - C.tau) * u;
  return o;
}
// Quanto a velocidade de p ainda vai mudar (m/s), do jeito que as pernas sentem: quem muda
// aos poucos faz isso na passada comum, sem os passinhos de quem arranca ou freia.
export const falta = (p) => Math.hypot(p.tvx - p.vx, p.tvz - p.vz) * (0.5 + 0.5 * p.pressa);
// O ritmo da passada de quem corre sem a bola (rad/s de fase): pela distância andada; mudando de
// velocidade, passos curtos e rápidos; e virando o corpo, os pés acompanham (M.giroPasso).
export const ritmo = (p, livre = true) => Math.max(Math.PI * p.speed / passoDe(p, p.speed, false), livre ? M.cadence * smoothstep(1.4, 4, falta(p)) : 0,
  livre ? M.cadence * Math.min(1, Math.PI * Math.abs(p.w) / (M.giroPasso * M.cadence)) * smoothstep(0.4, 0.8, p.speed) : 0);

const at = (T, v) => {
  for (let i = 1; i < T.length; i++) if (v <= T[i][0]) { const a = T[i - 1], b = T[i]; return a[1] + (b[1] - a[1]) * (v - a[0]) / (b[0] - a[0]); }
  return T[T.length - 1][1];
};

// Velocidade e posição: vai atrás da velocidade pedida (tx, tz) com o que o corpo aguenta.
export function avanca(o, tx, tz, K, dt) {
  const s = Math.hypot(o.vx, o.vz), ws = Math.hypot(tx, tz), dx = tx - o.vx, dz = tz - o.vz;
  // No referencial do embalo (parado, no do pedido): l para a frente, c para o lado.
  let ux = 1, uz = 0;
  if (s > 0.3) { ux = o.vx / s; uz = o.vz / s; } else if (ws > 1e-3) { ux = tx / ws; uz = tz / ws; }
  const tau = M.tau * (K.tau || 1);
  let l = (dx * ux + dz * uz) / tau, c = (dz * ux - dx * uz) / tau;
  const lat = M.lat * K.lat;
  if (l > 0) {
    let go = M.go * K.go * Math.max(M.goMin, 1 - Math.pow(s / (M.goTop * (K.topo || 1)), M.goPow));
    // Sair de lado ou de costas rende menos: o corpo ainda está se virando.
    if (!K.livre && ws > 0.3) {
      const a = (Math.cos(o.facing) * tx + Math.sin(o.facing) * tz) / ws;
      go *= a > 0 ? M.side + (1 - M.side) * a : M.side + (M.side - M.back) * a;
    }
    l = Math.min(l, go); c = clamp(c, -lat, lat);
  }
  // Frear e virar dividem o mesmo pé no chão.
  const g = Math.hypot(l / (M.brake * K.brake), c / lat);
  if (g > 1) { l /= g; c /= g; }
  const r = 1 - Math.exp(-dt / M.resp);
  let jx = (ux * l - uz * c - o.ax) * r, jz = (uz * l + ux * c - o.az) * r;
  const j = Math.hypot(jx, jz);
  if (j > K.passo) { jx *= K.passo / j; jz *= K.passo / j; }
  o.ax += jx; o.az += jz;
  o.vx += o.ax * dt; o.vz += o.az * dt;
  if (ws < 1e-4 && Math.hypot(o.vx, o.vz) < 0.06) { o.vx = o.vz = o.ax = o.az = 0; }
  o.x += o.vx * dt; o.z += o.vz * dt;
}

// Para onde o corpo se vira enquanto corre: o rumo do embalo, adiantado para o
// rumo pedido tanto quanto a velocidade deixa (rápido, quase nada; freando para
// a meia-volta, já de lado; quase parado, todo). null = fica como está.
export function rumoDe(o, tx, tz) {
  if (o.travado) return o.rosto; // (com a bola, sem virar o corpo: modos.js)
  const s = Math.hypot(o.vx, o.vz), ws = Math.hypot(tx, tz);
  if (ws < 0.4) return s > 0.9 ? Math.atan2(o.vz, o.vx) : null;
  const wa = Math.atan2(tz, tx);
  if (s < 0.4) return wa;
  const va = Math.atan2(o.vz, o.vx);
  let phi = angleDiff(va, wa);
  if (Math.abs(phi) > 2.4) { // meia-volta: pelo lado em que ele já gira, ou já está
    const g = Math.abs(o.w) > 0.5 ? Math.sign(o.w) : Math.sign(angleDiff(o.facing, wa));
    if (g && g !== Math.sign(phi)) phi += g * TAU;
  }
  const m = at(M.lead, s);
  return va + clamp(phi, -m, m);
}

// Gira o corpo para o alvo (null: para de girar), com o giro em sino. teto e passo:
// giro máximo (rad/s) e o quanto ele muda num passo, para quem não segue o da corrida.
export function gira(o, alvo, k, dt, teto = 0, passo = M.yawStep * k) {
  let wd = 0;
  if (alvo !== null) {
    let e = angleDiff(o.facing, alvo);
    if (Math.abs(e) > 2.6 && Math.abs(o.w) > 1 && o.w * e < 0) e += Math.sign(o.w) * TAU; // (não desiste no meio da volta)
    const top = teto || (M.yaw + (M.yawTop - M.yaw) * smoothstep(1.8, 7.7, Math.hypot(o.vx, o.vz))) * k;
    wd = clamp(e * M.yawK, -top, top);
  }
  o.w += clamp((wd - o.w) * (1 - Math.exp(-dt / M.yawT)), -passo, passo);
  o.facing += o.w * dt;
}

// Velocidade de quem ainda tem d metros até o lugar onde quer chegar a vf m/s:
// a que ainda dá para frear andando, contando o atraso do corpo. u: a pressa dele
// (sem pressa, começa a frear bem antes).
export function chegada(d, vf = 0, u = 1) {
  const b = C.arrive + (M.arrive - C.arrive) * u, e = b * (M.tau * (C.tau + (1 - C.tau) * u) + M.resp);
  return Math.sqrt(e * e + 2 * b * d + vf * vf) - e * (vf > 0 ? Math.max(0, 1 - vf / 4) : 1);
}

// Até onde ele chega em t segundos no rumo (ux, uz), do embalo em que está (m).
// Quem vem ao contrário primeiro freia (e ainda anda para trás enquanto isso).
// k: quanto ele é mais ágil que um jogador comum (o goleiro em pé, 1,4).
export function alcance(o, ux, uz, top, t, k = 1) {
  const vl = o.vz * ux - o.vx * uz;
  let v0 = Math.min(o.vx * ux + o.vz * uz, top), d = -0.012 * vl * vl * Math.min(1, t / 0.4);
  if (v0 < 0) {
    const b = M.brake * k, tb = -v0 / b;
    if (t < tb) return (v0 + 0.5 * b * t) * t;
    d += 0.5 * v0 * tb; t -= tb; v0 = 0;
  }
  const T = Math.max(0.05, (top - v0) / (M.reach * k));
  return d + top * t - (top - v0) * T * (1 - Math.exp(-t / T));
}

// Quanto tempo ele leva até (x, z) correndo a top, do embalo em que está (s): o
// contrário de alcance. perto: já serve chegar a essa distância do ponto (m). (O
// caminho pelo tempo é convexo: partindo de um tempo folgado, quatro voltas de
// Newton bastam.)
export function tempoAte(o, x, z, top, k = 1, perto = 0) {
  const dx = x - o.x, dz = z - o.z, l = Math.hypot(dx, dz);
  if (l - perto < 0.05) return 0;
  const vl = (o.vz * dx - o.vx * dz) / l;
  let v0 = Math.min((o.vx * dx + o.vz * dz) / l, top), d = l - perto + 0.012 * vl * vl, t0 = 0;
  if (v0 < 0) { t0 = -v0 / (M.brake * k); d -= 0.5 * v0 * t0; v0 = 0; }
  const T = Math.max(0.05, (top - v0) / (M.reach * k));
  let t = (d + (top - v0) * T) / top;
  for (let i = 0; i < 4; i++) {
    const e = Math.exp(-t / T);
    t -= (top * t - (top - v0) * T * (1 - e) - d) / Math.max(0.5, top - (top - v0) * e);
  }
  return t0 + Math.max(0, t);
}

// Condução: o plano do próximo toque. A simulação e o desenho usam as mesmas
// contas: aqui se prevê onde o corpo, a passada e a bola vão estar, e se escolhe
// com que pé, com que parte dele e em que instante vai ser o contato. carry.js
// executa o plano; render/anim/contact.js leva o pé até ele.
//
// Tudo são funções puras sobre a previsão (prever, rolar), que fica nos vetores
// abaixo: k = passos a partir de agora (0 = agora, com o jogador já movido e a
// bola ainda onde estava no fim do passo anterior).
import { Math } from '../core/mat.js';
import { BALL, GUIA, PLAYER, SIM_DT } from '../config.js';
import { avanca, gira, rumoDe } from './motion.js';
import { CAMPOS_G, guia, rumoDoToque } from './direcional.js';
import { angleDiff, clamp, passoDe, smoothstep } from './util.js';

const PI = Math.PI, TAU = 2 * PI;
const FS = 1.85;          // fase em que o pé pisa (a mesma de render/anim/rig.js)
export const NMAX = 78;   // até onde a previsão vai (passos): o toque mais comprido, no pique, chega a uns 70
export const NMIN = 5;    // o mais cedo que um pé chega à bola numa mudança de planos (~80 ms)
const CAD = 14;           // cadência dos passos curtos de ajuste (rad/s de fase; π = um passo)
const HIP_Y = 0.85, LEG = 0.87;

// Previsão: corpo (posição, velocidade, rumo, fase da passada) e bola.
export const PX = new Float64Array(NMAX + 1), PZ = new Float64Array(NMAX + 1), PF = new Float64Array(NMAX + 1);
export const PH = new Float64Array(NMAX + 1), PV = new Float64Array(NMAX + 1);
// E o que ele vai querer no passo k: o rumo do corpo (PA) e, se o toque for ali, para onde e a que velocidade a bola sai (TX, TZ).
export const PA = new Float64Array(NMAX + 1), TX = new Float64Array(NMAX + 1), TZ = new Float64Array(NMAX + 1);
export const BX = new Float64Array(NMAX + 1), BZ = new Float64Array(NMAX + 1), BV = new Float64Array(NMAX + 1), BY = new Float64Array(NMAX + 1);

// Avanço da fase num passo de simulação. muda = quanto a velocidade ainda vai
// mudar (m/s): arrancando, freando ou virando, os passos são curtos e rápidos.
export function fase(p, s, muda) {
  return Math.max(PI * s / passoDe(p, s, true), CAD * smoothstep(1.2, 3.5, muda)) * SIM_DT;
}

// O corpo daqui a k passos se o comando continuar (a mesma conta de steer, match.js).
// giro = quanto o comando vem girando (rad/s): quem roda o analógico continua rodando.
// Quem joga vai pelo direcional (direcional.js): o rumo pedido segue virando até onde o analógico
// aponta, e só depois do toque (daqui a nT passos; 0: é agora) vira com tudo.
const E = { x: 0, z: 0, vx: 0, vz: 0, ax: 0, az: 0, facing: 0, w: 0, travado: false, rosto: 0 }, O = {};
export function prever(p, K, giro = 0, nT = -1) {
  if (p.gModo) return preverGuiado(p, K, nT);
  let ph = p.stride, tx = p.tvx, tz = p.tvz, w = giro * SIM_DT;
  E.x = p.x; E.z = p.z; E.vx = p.vx; E.vz = p.vz; E.ax = p.ax; E.az = p.az; E.facing = p.facing; E.w = p.w; E.travado = p.travado; E.rosto = p.rosto;
  PX[0] = E.x; PZ[0] = E.z; PF[0] = E.facing; PH[0] = ph; PV[0] = Math.hypot(E.vx, E.vz);
  for (let k = 1; k <= NMAX; k++) {
    if (Math.abs(w) > 1e-4) { const c = Math.cos(w), s = Math.sin(w), t = tx * c - tz * s; tz = tx * s + tz * c; tx = t; w *= 0.94; }
    avanca(E, tx, tz, K, SIM_DT); gira(E, rumoDe(E, tx, tz), K.yaw, SIM_DT);
    const s = Math.hypot(E.vx, E.vz);
    ph += fase(p, s, Math.hypot(tx - E.vx, tz - E.vz));
    PX[k] = E.x; PZ[k] = E.z; PF[k] = E.facing; PH[k] = ph; PV[k] = s;
  }
  TX.fill(p.tvx); TZ.fill(p.tvz); PA.fill(Math.atan2(p.tvz, p.tvx));
}
function preverGuiado(p, K, nT) {
  let ph = p.stride, s = Math.hypot(p.vx, p.vz);
  for (const c of CAMPOS_G) O[c] = p[c];
  E.x = p.x; E.z = p.z; E.vx = p.vx; E.vz = p.vz; E.ax = p.ax; E.az = p.az; E.facing = p.facing; E.w = p.w; E.travado = false;
  PX[0] = E.x; PZ[0] = E.z; PF[0] = E.facing; PH[0] = ph; PV[0] = s;
  if (nT === 0) O.gC = rumoDoToque(O, s);
  for (let k = 0; k <= NMAX; k++) {
    if (k) {
      O.gS += O.gR * SIM_DT; if (Math.abs(O.gR) < GUIA.roda) O.gR *= 0.94; // (quem roda o analógico continua rodando)
      const v = guia(O, s, k <= nT ? nT - k : -1, SIM_DT, E) * p.gF, tx = Math.cos(O.gA) * v, tz = Math.sin(O.gA) * v;
      avanca(E, tx, tz, K, SIM_DT); gira(E, rumoDe(E, tx, tz), K.yaw, SIM_DT);
      s = Math.hypot(E.vx, E.vz); ph += fase(p, s, Math.hypot(tx - E.vx, tz - E.vz));
      PX[k] = E.x; PZ[k] = E.z; PF[k] = E.facing; PH[k] = ph; PV[k] = s;
    }
    const a = rumoDoToque(O, s), q = O.gPara === 1 ? 0 : Math.max(1.5, Math.min(O.gL * p.gF, s + 2.5));
    PA[k] = O.gA; TX[k] = Math.cos(a) * q; TZ[k] = Math.sin(a) * q;
  }
}

// Um passo da bola em linha reta, como em ball.js: s velocidade no chão, d quanto
// já andou, y altura, w velocidade vertical (quicando ela perde um pouco a cada batida).
const Q = { s: 0, d: 0, y: 0, w: 0 };
function passoBola() {
  const r = BALL.radius;
  Q.s -= BALL.airDrag * Q.s * Q.s * SIM_DT;
  if (Q.y > r + 0.005 || Q.w > 0.01) Q.w -= BALL.gravity * SIM_DT;
  Q.d += Q.s * SIM_DT; Q.y += Q.w * SIM_DT;
  if (Q.y < r) {
    Q.y = r;
    if (-Q.w > BALL.minBounce) { Q.w *= -BALL.restitution; Q.s *= BALL.bounceFriction; } else Q.w = 0;
  }
  if (Q.y <= r + 0.005 && Q.w === 0) Q.s = Math.max(0, Q.s - BALL.dribbleDecel * SIM_DT);
}

// A bola a partir de agora com a velocidade (vx, vz): rola, ou cai e quica.
export function rolar(b, vx = b.vx, vz = b.vz) {
  const s = Math.hypot(vx, vz), ux = s > 1e-6 ? vx / s : 0, uz = s > 1e-6 ? vz / s : 0;
  Q.s = s; Q.d = 0; Q.y = b.y; Q.w = b.vy;
  BX[0] = b.x; BZ[0] = b.z; BV[0] = s; BY[0] = b.y;
  for (let k = 1; k <= NMAX; k++) {
    passoBola();
    BX[k] = b.x + ux * Q.d; BZ[k] = b.z + uz * Q.d; BV[k] = Q.s; BY[k] = Q.y;
  }
}

// Velocidade para a bola b andar D metros em n passos (ou parar lá, se for perto).
export function forca(D, n, b) {
  if (D < 0.01) return 0;
  const T = n * SIM_DT, a = BALL.dribbleDecel, ar = b.y > BALL.radius + 0.02;
  if (!ar && D < 0.5 * a * T * T) return Math.sqrt(2 * a * D) + 0.5 * a * SIM_DT;
  let v = D / T + (ar ? 0 : 0.5 * a * T);
  for (let it = ar ? 4 : 2; it > 0; it--) {
    Q.s = v; Q.d = 0; Q.y = b.y; Q.w = b.vy;
    for (let k = 0; k < n; k++) passoBola();
    v += (D - Q.d) / T;
  }
  return Math.min(15, Math.max(0, v));
}

// Partes do pé: fase do ciclo da perna no contato (ideal e janela; 0 = o pé pisa,
// ~0,4 = sai do chão) e a altura e a inclinação do pé.
export const TIPOS = {
  peito: { vv: 0.81, lo: 0.68, hi: 0.93, y: 0.1, pit: -0.3 },
  fora: { vv: 0.82, lo: 0.68, hi: 0.95, y: 0.09, pit: -0.16 },
  dentro: { vv: 0.86, lo: 0.7, hi: 0.97, y: 0.085, pit: 0.04 },
  sola: { vv: 0.82, lo: 0.62, hi: 1, y: 0.268, pit: 0.24 },
};

// Onde o tornozelo tem de estar para a chuteira encostar na bola (f à frente, s à
// direita do corpo, no referencial dele) pela parte pedida, empurrando na
// direção b (rad, 0 = para a frente do corpo, positivo = direita). Devolve em o:
// f, s, y (tornozelo), psi (pé virado para fora, no sentido do próprio pé), pit.
export function peNaBola(o, tipo, foot, f, s, b, by = BALL.radius) {
  const K = TIPOS[tipo], sg = foot ? 1 : -1;
  // (Empurrando para trás, cada parte vem do seu lado: o de dentro por dentro. Sem isso,
  // passando de 180 graus o pé virava de uma vez.)
  let bo = Math.atan2(Math.sin(b), Math.cos(b)) * sg;
  if (tipo === 'dentro' && bo > PI / 2) bo -= TAU; else if (tipo === 'fora' && bo < -PI / 2) bo += TAU;
  o.y = K.y + Math.max(0, by - BALL.radius); o.pit = K.pit;
  if (tipo === 'sola') { o.psi = 0.12; o.f = f - 0.08; o.s = s; return o; }
  const psi = tipo === 'peito' ? clamp(bo, -0.3, 0.45) : tipo === 'dentro' ? clamp(0.62 * (bo + PI / 2), -0.4, 0.55) : clamp(0.7 * (bo - PI / 2), -0.45, 0.45);
  // Direção do empurrão no referencial da chuteira, e o ponto dela que encosta.
  const nx = Math.cos(bo - psi), nz = Math.sin(bo - psi);
  const cx = nx >= 0 ? 0.07 + 0.13 * smoothstep(0, 0.35, nx) : 0.07 - 0.13 * smoothstep(0, 0.35, -nx);
  const cz = 0.055 * clamp(nz * 2, -1, 1), c = Math.cos(psi), q = Math.sin(psi);
  o.psi = psi;
  o.f = f - 0.112 * Math.cos(bo) - (cx * c - cz * q);
  o.s = sg * (sg * s - 0.112 * Math.sin(bo) - (cx * q + cz * c));
  return o;
}

// O empurrão b sem passar da volta do pé: a parte de fora não empurra para dentro, nem a de dentro para fora
// (ali peNaBola vira o pé de uma vez, e a perna girava num quadro). antes: o que estava combinado, que diz de
// que lado dessa volta ele fica.
export function semVirar(tipo, foot, antes, b) {
  const sg = foot ? 1 : -1, v = tipo === 'fora' ? -PI / 2 : tipo === 'dentro' ? PI / 2 : NaN;
  const a = angleDiff(v, antes * sg), d = angleDiff(v, b * sg);
  return a * d < 0 && Math.abs(a) < 1.6 && Math.abs(d) < 1.6 ? sg * (v + Math.sign(a) * 0.02) : b;
}

// Parte do pé para empurrar na direção b (rad, em relação ao corpo) a bola que vem a vb m/s.
export function parteDoPe(foot, b, f, s, tvs, v, bom, vb = 0) {
  const ab = Math.abs(b), sg = foot ? 1 : -1;
  // Parando: pisa na bola; a que passa depressa pela frente é amortecida de lado.
  if (tvs < 0.3 && (vb < 2.5 || ab > 2.2)) return 'sola';
  if (ab < 0.6 && f < 0.05) return 'dentro'; // bola ficando para trás: traz com a parte de dentro
  if (ab < 0.6) return v > 5.5 || tvs - v > 2 ? 'peito' : foot === bom ? 'fora' : 'dentro';
  if (ab > 2.2 && f > 0.12 && Math.abs(s) < 0.32) return 'sola'; // puxa a bola de volta com a sola
  return b * sg < 0 ? 'dentro' : 'fora';
}

// ---------- domínio ----------
// Bola solta vindo ao alcance do pé, tudo em relação ao corpo (f à frente, s à
// direita, y altura; rf, rs, vy = velocidade): em quantos passos ela chega (o.n;
// 0 = não vem), onde vai estar (o.f, o.s, o.y; o.t s daqui, no meio desse passo),
// para que lado o pé fica dela (o.b) e se chega mesmo (o.chega) ou só passa perto.
// A que vem de trás, mais rápida que ele, é deixada correr até passar para a frente do
// corpo (o.tras; PASSA): ninguém domina a bola às costas. A que vem de lado e vai
// passar à frente do corpo (FRENTE) é deixada cruzar (o.cruza): quem a domina é o pé
// de trás, de dentro. No pé da frente só dava para tocar com o lado de fora.
// ja: o que estava combinado no passo de antes (1 = a de trás, 2 = a que cruza). Continua combinado, com
// folga: mudar de ideia em cima da hora era a perna saltar para outro lugar num quadro.
const FRENTE = [0.14, 0.65]; // a quanto do corpo (m) a bola passa para o pé de trás alcançá-la de dentro
const PASSA = [0.12, 0.28];  // a que vem de trás é tocada quando já está isto à frente (m): passando devagar por ele, e depressa
export const COSTAS = -0.12; // mais atrás do corpo que isto (m) o pé não domina: ela passa, ou ele se vira
export function encontro(o, f, s, y, rf, rs, vy, ja = 0) {
  let t = 9;
  o.n = 0; o.t = 9; o.chega = o.tras = o.cruza = false;
  const passa = PASSA[0] + (PASSA[1] - PASSA[0]) * smoothstep(1, 3.5, rf);
  if (ja === 1 ? f < passa && rf > 0.3 : f < 0.1 && rf > 0.5) {
    t = (passa - f) / rf;
    if (t < 1.1 && Math.abs(s + rs * t) < (ja === 1 ? 0.63 : 0.6)) { o.b = Math.atan2(-rs, rf) * 0.5; o.chega = o.tras = true; }
  }
  if (!o.tras && Math.abs(s) > 0.02 && s * rs < -(ja === 2 ? 1.6 : 2.5) * Math.abs(s)) {
    const g = ja === 2 ? 0.12 : 0;
    const tc = (Math.abs(s) + 0.06) / Math.abs(rs), fc = f + rf * tc, b = Math.atan2(-rs, -rf);
    if (fc > FRENTE[0] - g && Math.abs(b) > 0.6 - 2 * g) {
      let tv = 0;
      if (fc < FRENTE[1]) tv = tc;
      else if (ja === 2) { // (ia sair do alcance antes de cruzar: o mesmo pé a pega na saída)
        const A = rf * rf + rs * rs, B = f * rf + s * rs, D = B * B - A * (f * f + s * s - 0.4356), e = D > 0 ? (-B + Math.sqrt(D)) / A : 0;
        if (e > 0 && Math.abs(s + rs * e) < 0.4) tv = e;
      }
      if (tv > 0) { t = tv; o.b = b; o.chega = o.cruza = true; }
    }
  }
  if (!o.tras && !o.cruza) {
    const a = rf * rf + rs * rs, b = f * rf + s * rs;
    if (a < 0.25 || b >= 0) return o;
    const disc = b * b - a * (f * f + s * s - PLAYER.footReach * PLAYER.footReach);
    o.chega = disc >= 0; o.b = Math.atan2(-rs, -rf);
    t = Math.max(0, (-b - Math.sqrt(Math.max(0, disc))) / a);
  }
  o.n = Math.max(1, Math.ceil(t / SIM_DT)); o.t = (o.n - 0.5) * SIM_DT;
  o.f = f + rf * o.t; o.s = s + rs * o.t;
  // Altura lá: cai e, se bater no chão antes, quica.
  const G = BALL.gravity, vq = Math.sqrt(vy * vy + 2 * G * Math.max(0, y - BALL.radius)), tq = (vy + vq) / G, e = o.t - tq;
  o.y = e < 0 ? y + vy * o.t - 0.5 * G * o.t * o.t : BALL.radius + Math.max(0, BALL.restitution * vq * e - 0.5 * G * e * e);
  return o;
}

const A = { f: 0, s: 0, y: 0, psi: 0, pit: 0 };
const frac = (x) => x - Math.floor(x);

// De volta ao chão depois de um salto: a passada recomeça com este pé pisando (0 esquerdo, 1 direito).
export function pisaAgora(p, foot) {
  p.stride += TAU * frac((FS - foot * PI - p.stride) / TAU); p.pStride = p.stride;
}
// Quanto a fase da perna está fora da janela do contato (ciclos, com sinal: > 0 = falta andar).
export function foraDeFase(ph, foot, tipo) {
  const K = TIPOS[tipo], vv = frac((ph + foot * PI - FS) / TAU);
  if (vv >= K.lo && vv <= K.hi) return 0;
  const up = frac(K.lo - vv), down = frac(vv - K.hi);
  return up <= down * 1.6 ? up : -down; // (adiantar o passo é mais fácil que segurar)
}

// Custo de tocar com o pé foot daqui a n passos (a previsão já feita). Preenche o
// (f, s, b, kind). O desenho mostra o contato no começo do passo n, com o corpo
// ainda onde estava no fim do n−1: a geometria do pé é a dessa hora.
export function custo(p, foot, n, o, parado) {
  const k = n - 1, cf = Math.cos(PF[k]), sf = Math.sin(PF[k]);
  const dx = BX[n] - PX[k], dz = BZ[n] - PZ[k], f = dx * cf + dz * sf, s = cf * dz - sf * dx;
  const d = Math.hypot(BX[n] - PX[n], BZ[n] - PZ[n]);
  const tvs = Math.hypot(TX[n], TZ[n]);
  // Empurrão: da velocidade que a bola vai ter até a que ela precisa.
  const l = Math.hypot(BX[n] - BX[k], BZ[n] - BZ[k]) || 1, ux = (BX[n] - BX[k]) / l, uz = (BZ[n] - BZ[k]) / l;
  const ex = TX[n] * 1.1 - ux * BV[n], ez = TZ[n] * 1.1 - uz * BV[n];
  const b = Math.hypot(ex, ez) > 0.2 ? angleDiff(PF[k], Math.atan2(ez, ex)) : 0;
  const bom = p.foot === 'L' ? 0 : 1, kind = parteDoPe(foot, b, f, s, tvs, PV[k], bom, BV[n]), sg = foot ? 1 : -1;
  peNaBola(A, kind, foot, f, s, b, BY[n]);
  o.f = f; o.s = s; o.y = BY[n]; o.b = b; o.kind = kind; o.n = n; o.foot = foot;
  const reach = Math.hypot(A.f, A.s - sg * 0.1, HIP_Y - A.y);
  const e = parado ? 0 : foraDeFase(PH[n], foot, kind) * TAU;
  // Passo que teria de andar rápido (ou devagar) demais para o pé estar lá.
  const warp = e > 0 ? Math.max(0, e / n - 0.1) : Math.max(0, -e / n - 0.06);
  return 0.028 * n + 6 * Math.max(0, d - 0.62) + 5 * Math.max(0, reach - LEG) + 1.1 * Math.abs(f - 0.4) + 3 * Math.max(0, 0.22 - f) // (debaixo do corpo ele já passou dela)
    + 7 * Math.max(0, 0.03 - sg * A.s) + 1.5 * Math.max(0, sg * A.s - 0.34) + 4 * warp + 0.5 * Math.abs(e)
    + (kind === 'fora' && Math.abs(b) > 1 ? 0.12 : 0) + (kind === 'sola' ? 0.2 * Math.max(0, 7 - n) : 0) // (pisar na bola pede mais tempo)
    + (parado && foot !== bom ? 0.05 : 0);
}

// Melhor toque entre nMin e nMax passos com a bola como está (null = não alcança).
const T1 = {}, T2 = {};
// ido: pé que já ia para a bola (-1 = nenhum): em menos de NMIN passos o outro não chega.
export function escolher(p, nMin, nMax, parado, ido = -1) {
  let best = null, bc = Infinity, a = T1, z = T2;
  for (let n = nMin; n <= nMax; n++) {
    if (BY[n] > PLAYER.bolaAlta || Math.hypot(BX[n] - PX[n], BZ[n] - PZ[n]) > PLAYER.footReach - 0.03) continue;
    for (let foot = 0; foot < 2; foot++) {
      const c = custo(p, foot, n, a, parado) + (ido >= 0 && foot !== ido ? Math.max(0, NMIN - n) : 0);
      if (c < bc) { bc = c; best = a; a = z; z = best; }
    }
  }
  return best ? { ...best, custo: bc } : null;
}

// Onde a bola vai estar para o corpo no contato do passo n (o.f à frente, o.s à direita), pela
// previsão feita.
export function noPasso(n, o) {
  const k = n - 1, c = Math.cos(PF[k]), s = Math.sin(PF[k]), dx = BX[n] - PX[k], dz = BZ[n] - PZ[k];
  o.f = dx * c + dz * s; o.s = c * dz - s * dx;
  return o;
}
const W = { f: 0, s: 0 };
// Dali o pé foot bate bem nela, sem cruzar o corpo nem buscá-la atrás dele? (Ao lado do corpo
// ainda serve: é onde ela fica num passe de quem se virou. Mais exigente, ele ajeitava tanto a
// bola que perdia a hora do chute.)
export function bateBem(foot, n) {
  const { f, s } = noPasso(n, W), l = foot ? s : -s;
  return f > -0.1 && l > -0.28 && l < 0.65 && Math.hypot(f, s) < 0.88;
}

// Passe e chute: com que pé e daqui a quantos passos (nMin a nMax) bater. O pé tem
// de ter tempo de ir de onde a passada o tem agora até a bola; se o preferido
// está preso no chão lá atrás, espera um ou dois passos por ele ou, no passe
// (trocar > 0: o custo da troca), bate com o outro, que já vem. ido: pé que já ia
// para a bola (-1 = nenhum). recuo: quanto atrás do corpo o pé tem de passar antes (m).
export function golpe(p, pref, nMin, nMax, trocar, ido, recuo = 0) {
  const v = PV[0], tras = 0.25 + 0.035 * v, frente = 0.2 + 0.012 * v;
  let best = null, bc = Infinity;
  for (let foot = 0; foot < 2; foot++) {
    if (foot !== pref && !(trocar > 0)) continue;
    const sg = foot ? 1 : -1, vv = frac((p.stride + foot * PI - FS) / TAU), chao = v > 0.6 && vv < 0.4;
    const u = clamp((vv - 0.4) / 0.5, 0, 1), pf = v < 0.6 ? 0 : chao ? frente - (frente + tras) * vv / 0.4 : -tras + (frente + tras) * u * u * (3 - 2 * u);
    for (let n = nMin; n <= nMax; n++) {
      const k = n - 1, { f, s } = noPasso(n, W), d = Math.hypot(f, s);
      const vai = recuo ? Math.max(0, pf + recuo) + f - 0.2 + recuo : f - 0.2 - pf;
      const vel = Math.hypot(vai, s - sg * 0.12, chao ? 0 : 0.38 * Math.sin(PI * u)) / (k * SIM_DT); // (o pé no alto da passada ainda tem de descer)
      const c = 0.05 * (n - nMin) + 0.16 * Math.max(0, vel - 8) + 5 * Math.max(0, d - 0.6) + 5 * Math.max(0, 0.18 - f)
        + 4 * Math.max(0, -sg * s - 0.1) + (chao && vv < 0.2 ? 0.25 : 0) + (foot !== pref ? trocar : 0) - (foot === ido ? 0.2 : 0);
      if (c < bc) { bc = c; best = { foot, n }; }
    }
  }
  return best;
}

// Quanto falta (ou sobra) de fase para o pé do plano estar na janela no contato.
export const ajusteDeFase = (T) => foraDeFase(PH[T.n], T.foot, T.kind) * TAU;

// Primeiro passo (a partir de kMin) em que o pé foot chega à fase ideal do toque,
// contando pelo menos minFase de caminho.
export function quandoPe(foot, tipo, minFase, kMin) {
  const alvo0 = FS - foot * PI + TIPOS[tipo].vv * TAU, base = PH[0] + minFase;
  const alvo = alvo0 + Math.ceil((base - alvo0) / TAU) * TAU;
  for (let k = kMin; k <= NMAX; k++) if (PH[k] >= alvo) return k;
  return NMAX;
}

// Maior distância bola–corpo até o passo n.
export function maiorDistancia(n) {
  let m = 0;
  for (let k = 0; k <= n; k++) m = Math.max(m, Math.hypot(BX[k] - PX[k], BZ[k] - PZ[k]));
  return m;
}

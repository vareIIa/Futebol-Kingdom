// Domínio: onde a bola encosta em quem a recebe, e o peso dela.
//
// A rasteira vem ao pé. A alta vai à parte do corpo que está na altura dela: o peito, a coxa ou o pé
// levantado (encosta). Ninguém a domina no ar, longe do corpo: ela só muda de rumo quando encosta
// na superfície dessa parte. Aí ela empurra: a parte cede com ela por uns passos, tirando a
// velocidade (cede), e a solta (solta) — a do pé já no toque seguinte da condução, a do corpo para
// cair na frente do pé. Quanto sobra da pancada, e para que lado, sai da velocidade com que ela
// chegou e da técnica de quem recebe (firstTouch).
//
// O desenho lê a mesma conta: encosta() diz que parte armar e onde ela tem de estar no contato, e
// os campos cede* do jogador, o que a bola fez com ela (render/anim/gestures/dominio.js).
// Métodos da partida (entram em Match.prototype), por isso usam this. Números em config.js, DOMINIO.
import { Math } from '../core/mat.js';
import { BALL, DOMINIO as D, PLAYER, SIM_DT } from '../config.js';
import { clamp } from './util.js';
import { NMAX, PF, prever } from './touch.js';

const G = BALL.gravity, H = SIM_DT / 2;

// A parte do corpo que está na altura y: null se é bola rasteira ou alta demais.
export const parteNaAltura = (y) => (y < D.baixa || y >= D.peito.ate ? null : y < D.pe.ate ? 'pe' : y < D.coxa.ate ? 'coxa' : 'peito');

// Bola solta e alta a caminho do corpo de p: em que parte dele ela encosta (parte), daqui a quanto
// tempo (t, s; negativo: foi neste passo) e onde está nessa hora, para ele (f à frente, s à direita,
// y altura) e o lado do corpo de que ela vem (b, rad). A que ia passar ao lado, ele vai buscar com o corpo (D.estica). null: não encosta.
const E = { parte: '', t: 0, f: 0, s: 0, y: 0, b: 0 };
export function encosta(p, b, ate = 0.5) {
  const dx = b.x - p.x, dz = b.z - p.z;
  if (dx * dx + dz * dz > 49 || (b.y < D.baixa && b.vy < 1)) return null;
  const c = Math.cos(p.facing), q = Math.sin(p.facing), rx = b.vx - p.vx, rz = b.vz - p.vz;
  const f = dx * c + dz * q, s = c * dz - q * dx, rf = rx * c + rz * q, rs = c * rz - q * rx;
  if (f * rf + s * rs > 0 && Math.hypot(f, s) > 0.6) return null; // (indo embora)
  let d0 = Infinity, k0 = null, a0 = 9;
  for (let t = -SIM_DT; t <= ate; t += H) {
    const y = b.y + b.vy * t - 0.5 * G * t * t, k = parteNaAltura(y);
    if (y < D.baixa && b.vy - G * t < 0) return null; // caiu antes: é bola de pé
    const fb = f + rf * t, sb = s + rs * t, d = Math.hypot(fb, sb), a = Math.abs(Math.atan2(sb, fb));
    const K = k && D[k];
    if (K && a < K.leque && d <= K.r) return marca(k, d0 > K.r && d0 < 9 ? t - H * (K.r - d) / Math.max(1e-6, d0 - d) : t, f, s, rf, rs, b);
    if (k0 && d > d0 && a0 < D[k0].leque && d0 <= D[k0].r + D.estica) return marca(k0, t - H, f, s, rf, rs, b);
    d0 = d; k0 = k; a0 = a;
  }
  return null;
}
function marca(parte, t, f, s, rf, rs, b) {
  E.parte = parte; E.t = t; E.f = f + rf * t; E.s = s + rs * t; E.y = b.y + b.vy * t - 0.5 * G * t * t; E.b = Math.atan2(-rs, -rf);
  return E;
}

export const dominioMethods = {
  // p vai dominar a bola que chega nele? Quem vai espera o contato, em vez de levar uma bolada
  // (ballHitsBody, match.js).
  vaiDominar(p) {
    const b = this.ball;
    if (p.busy || this.ctlSpeed(p) > this.controlLimit(p)) return false;
    if (p !== this.passTarget && this.time - this.livreEm < PLAYER.reage) return false;
    return b.y < D.baixa || !!encosta(p, b);
  },

  // Quanto sobra da pancada em quem recebe a V m/s: a boa técnica mata a bola.
  sobraDaBatida(p, V) { return Math.max(0, V - D.leve) * (D.sobra[0] + (D.sobra[1] - D.sobra[0]) * Math.pow(1 - this.attr(p, 'firstTouch'), 1.5)); },

  // A bola encostou na parte k do corpo de p a V m/s (relativa), em (f, s, y) do corpo.
  comecaACeder(p, k, V, f, s, y) {
    const b = this.ball, K = D[k], rx = b.vx - p.vx, rz = b.vz - p.vz, l = Math.hypot(rx, rz) || 1;
    p.cedeK = k; p.cedeT = D.dura; p.cedeV = V; p.cedeF = f; p.cedeS = s; p.cedeY = y;
    p.cedeUX = rx / l; p.cedeUZ = rz / l;
    p.cedeN = Math.round(clamp(V * D.passos, 2, K.passos) * this.nota(p, 'amortece')); p.cedeErra = 0; p.cedeAng = 0;
    b.vx = p.vx + rx * K.mata; b.vz = p.vz + rz * K.mata; b.vy *= K.mata;
    p.tp = null; this.forceTouch = false;
  },

  // Rasteira forte no pé: ele recua com ela antes de a empurrar. true: está cedendo. (Fraca, ou com o
  // chute já armado, o primeiro toque é um toque qualquer da condução.)
  cedeNoPe(p, f, s) {
    const b = this.ball, V = Math.hypot(b.vx - p.vx, b.vz - p.vz);
    if (V < D.leve || p.kick || p.busy || p.sklEsp || p.adiCmd) return false;
    const pe = this.peDoDominio(p, s), jeito = this.parteDoDominio(p, pe), wx = b.vx, wz = b.vz;
    this.comecaACeder(p, 'chao', V, f, s, b.y);
    p.cedePe = pe; b.vy = Math.max(0, b.vy);
    this.marcaToque(p, pe, jeito, wx, wz, f, s);
    p.rcvTick = -9;
    return true;
  },

  // Alta, na parte M.parte (encosta): volta ao ponto do contato, bate e segue com o corpo o resto do
  // passo. te: o erro do domínio (execution.js); escapou, ela espirra dele.
  bateNoCorpo(p, M, te) {
    const b = this.ball, V = Math.hypot(b.vx - p.vx, b.vy, b.vz - p.vz), wx = b.vx, wz = b.vz, { parte, f, s, y } = M, t = Math.min(0, M.t);
    b.x += b.vx * t; b.y = y; b.z += b.vz * t;
    this.comecaACeder(p, parte, V, f, s, y);
    p.cedePe = parte === 'pe' ? this.peDoDominio(p, s) : Math.abs(s) > 0.07 ? (s > 0 ? 1 : 0) : p.foot === 'L' ? 0 : 1;
    p.cedeErra = te.heavy; p.cedeAng = te.angle;
    if (parte === 'pe') this.marcaToque(p, p.cedePe, this.parteDoDominio(p, p.cedePe), wx, wz, f, s);
    else { p.touchT = PLAYER.touchAnim; p.touchKind = 'dentro'; p.touchSide = p.cedePe; }
    if (te.loose) {
      // Bateu nele e espirrou: para o lado de onde veio, ou perto disso.
      const a = Math.atan2(-p.cedeUZ, -p.cedeUX) + te.angle, v = 1.2 + 0.22 * V;
      b.vx = p.vx * 0.5 + Math.cos(a) * v; b.vz = p.vz * 0.5 + Math.sin(a) * v; b.vy = 1 + 0.08 * V;
      p.cedeN = 0; this.owner = null; this.passTarget = null; this.noPickupId = p.id; this.noPickupT = 0.3;
    }
    if (te.heavy > 0.05) this.events.push({ type: 'heavyTouch', team: p.team, id: p.id, heavy: te.heavy, loose: te.loose });
    b.x -= b.vx * t; b.y -= b.vy * t; b.z -= b.vz * t;
    p.rcvTick = -9;
  },

  // Um passo com a bola ainda encostada nele.
  cede(p) {
    const b = this.ball, K = D[p.cedeK];
    if (--p.cedeN <= 0) return this.solta(p);
    b.vx = p.vx + (b.vx - p.vx) * K.freia; b.vz = p.vz + (b.vz - p.vz) * K.freia;
    b.vy = p.cedeK === 'chao' ? 0 : b.vy * K.freia + G * SIM_DT; // (é o corpo que a segura)
  },

  // Parou no corpo: sai dele. A do pé, já para o próximo toque; a do peito e a da coxa sobem um pouco
  // e caem à frente de onde ele vai estar.
  solta(p) {
    const b = this.ball, K = D[p.cedeK], sobra = this.sobraDaBatida(p, p.cedeV), tx = p.tvx, tz = p.tvz, gF = p.gF;
    p.cedeN = 0;
    // (O toque e a queda contam com onde ele vai estar; esperando a bola cair, ele não arranca.)
    if (p.cedeK !== 'chao') { const e = Math.min(1, Math.max(D.anda, p.speed + 0.6) / (Math.hypot(tx, tz) || 1)); p.tvx *= e; p.tvz *= e; p.gF *= e; }
    prever(p, this.pesoDe(p), p.tvTurn);
    p.tvx = tx; p.tvz = tz; p.gF = gF;
    if (p.cedeK === 'chao') {
      this.touchBall(p, null, false, true); // (é o mesmo contato: o mesmo pé, e a mesma parte dele)
      if (p.busy) return; // (saiu num drible)
      b.vy = D.pula * Math.max(0, p.cedeV - D.leve - 2) * (1.3 - 0.6 * this.attr(p, 'firstTouch'));
      b.vx -= p.cedeUX * sobra; b.vz -= p.cedeUZ * sobra;
    } else {
      // (Quanto pior o domínio, mais longe dele ela cai.)
      b.vy = K.sobe + 0.35 * sobra;
      const h = Math.max(0, b.y - D.cai), n = clamp(Math.round((b.vy + Math.sqrt(b.vy * b.vy + 2 * G * h)) / G / SIM_DT), 4, NMAX);
      this.aimTouch(p, n - 1, PF[n - 1] + clamp(p.cedeAng, -0.7, 0.7) * Math.min(1, p.cedeErra * 2), D.frente + Math.min(0.6, 0.25 * sobra + 0.4 * p.cedeErra), (p.cedePe ? 1 : -1) * 0.06, n);
      p.tp = null;
    }
    p.pertoEm = -9;
  },

  // Quanto falta (s) para a bola cair à altura do pé.
  quedaDela() { const b = this.ball; return Math.max(0.07, (b.vy + Math.sqrt(b.vy * b.vy + 2 * G * Math.max(0, b.y - D.cai))) / G); },

  // Quem espera a bola cair do peito ou da coxa anda com ela: não passa dela.
  comABola(p, speed) {
    const b = this.ball, T = this.quedaDela();
    return Math.min(speed, Math.max(0.6, (Math.hypot(b.x + b.vx * T - p.x, b.z + b.vz * T - p.z) - D.frente) / T));
  },

  // A IA vai para onde ela cai: chega lá junto, com ela à frente do pé.
  vaiDebaixo(p, dt) {
    const b = this.ball, T = this.quedaDela(), v = Math.hypot(b.vx, b.vz), ux = v > 0.8 ? b.vx / v : Math.cos(p.facing), uz = v > 0.8 ? b.vz / v : Math.sin(p.facing);
    const dx = b.x + (b.vx * T - ux * D.frente) - p.x, dz = b.z + (b.vz * T - uz * D.frente) - p.z, d = Math.hypot(dx, dz);
    if (d > 0.12) this.anda(p, dx, dz, Math.min(PLAYER.sprintSpeed, d / T), dt); else this.anda(p, ux, uz, v, dt);
    this.faceAng(p, Math.atan2(uz, ux), dt, 0.8);
  },
};

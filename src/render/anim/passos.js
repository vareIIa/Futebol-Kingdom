// Passos: onde e quando cada pé pisa.
//
// Cada pé está ou no chão, parado num ponto do campo, ou no ar, a caminho do ponto
// em que vai pisar. Esse ponto sai de uma previsão do corpo (a mesma conta da
// simulação, motion.js): no meio do apoio o quadril tem de estar deslocado para o
// lado da aceleração, como um pêndulo de cabeça para baixo. Freando, o pé pisa à
// frente; arrancando, fica atrás; cortando, o de fora pisa bem aberto. Correndo reto,
// sem aceleração, a mesma conta dá a passada comum.
//
// Estado de cada pé em v.plant[i] (o rumo dele em v.plantYaw[i]):
//   x, z    onde ele está no mundo (tornozelo, com a sola assentada)
//   ar      no ar; a: quanto andou do apoio ou do balanço (0 a 1); t: há quanto tempo (s)
//   fase    fase da passada (v.lph...) em que ele pisa (no ar) ou pisou (no chão)
//   r, u    no ar: posição em relação ao quadril (eixos do mundo), rumo em relação ao dele, altura
//           e inclinação; e a velocidade de cada um
//   e       no ar: velocidade que ele ainda traz do chão e vai perdendo (dois primeiros canais)
//   pt      no chão: quanto o calcanhar está levantado (rad)
//   X, Z    onde vai pisar, em relação ao quadril dessa hora (wx, wz: no mundo); Y: com que rumo, em
//           relação ao dele; pl: inclinação ao pisar
import { MOVE, SIM_DT } from '../../config.js';
import { PESO, avanca, comPressa, gira, rumoDe } from '../../sim/motion.js';
import { angleDiff, clamp, naMao, passoDe } from '../../sim/util.js';
import { FOOT, FS, TAU, TOE, lerp, mod1, smooth } from './rig.js';

const VOA = 0.13;     // o mais depressa que um pé dá um passo inteiro (s)
const PASSINHO = 0.21; // passo de ajuste de quem está parado (s)
const DEMORA = 0.45;  // e o mais devagar (s)
const DESCE = 0.76;   // parte do balanço em que ele já desce para pisar
export const PISA_MIN = 0.06; // o mínimo que um pé fica no chão (s)
const SEGURA = 0.13;  // e o que ele fica depois de um salto (s)
const LONGE = 0.42, MOLE = 7; // apoio: até onde vai do quadril (m), e com que aceleração chega perto disso (m/s²)
const CRUZOU = 0.14;  // apoio cruzado: até onde o corpo passa de lado por cima do pé (m)
const BEIRA = 0.185;  // do meio da chuteira ao centro da bola, passando rente (m)
const ASSENTA = 0.08; // de pisar de calcanhar até a sola assentar (s)
const PIV = 0.12;     // do tornozelo à planta do pé (pivô do giro com o pé no chão)
const VIRA = 0.55;    // quanto o corpo gira sobre o pé plantado antes de ele girar também (rad)
const PONTA = 1.05;   // o mais que o calcanhar sobe no empurrão (rad)
const SOBE = 14;      // e o mais depressa (rad/s)

// Altura a mais do tornozelo com o pé apoiado só na ponta, inclinado de p (rad), e
// quanto ele anda para a frente com isso (é a ponta que fica parada).
export const tipY = (p) => TOE * Math.sin(p) - 0.045 * (1 - Math.cos(p));
const tipF = (p) => TOE * (1 - Math.cos(p)) + 0.045 * Math.sin(p);
// O mesmo com ele apoiado só no calcanhar, a ponta erguida de p.
const calcY = (p) => 0.06 * Math.sin(p) - 0.045 * (1 - Math.cos(p)), calcF = (p) => -0.06 * (1 - Math.cos(p)) - 0.045 * Math.sin(p);
// E o inverso de tipY: a inclinação que deixa o tornozelo y mais alto.
export const naPonta = (y) => { let p = 0; for (let k = 0; k < 4; k++) p = Math.asin(clamp((y + 0.045 * (1 - Math.cos(p))) / TOE, 0, 0.98)); return p; };

// Comprimento da perna (do quadril ao tornozelo) enquanto o corpo passa à frente do pé, com a (0 a 1) do
// apoio: é ela que levanta o calcanhar. Correndo, o joelho que cedeu ao pisar estica até sair do chão;
// andando, vem quase reto e cede no fim, já com o peso na outra perna.
const estica = (a, rs) => lerp(0.8765 - 0.046 * smooth(0.66, 1.06, a), 0.835 + 0.034 * smooth(0.45, 1, a), rs);

// Um passo dt do canal j (posição x, velocidade u) na cúbica que chega a X com
// velocidade V em T s.
export function curva(x, u, j, X, V, T, dt) {
  if (dt >= T) { x[j] = X; u[j] = V; return; }
  const a = dt / T, a2 = a * a, a3 = a2 * a, x0 = x[j], u0 = u[j];
  x[j] = (2 * a3 - 3 * a2 + 1) * x0 + (a3 - 2 * a2 + a) * T * u0 + (3 * a2 - 2 * a3) * X + (a3 - a2) * T * V;
  u[j] = (6 * a2 - 6 * a) / T * (x0 - X) + (3 * a2 - 4 * a + 1) * u0 + (3 * a2 - 2 * a) * V;
}

// ---------- previsão do corpo ----------
const HP = 1 / 30, NP = 15; // passo e alcance (0,5 s)
const E = { x: 0, z: 0, vx: 0, vz: 0, ax: 0, az: 0, facing: 0, w: 0 }, KP = {};
function preve(v, p, hasBall) {
  const P = v.prev || (v.prev = { x: new Float64Array(NP + 1), z: new Float64Array(NP + 1), vx: new Float64Array(NP + 1), vz: new Float64Array(NP + 1), yaw: new Float64Array(NP + 1), segue: 1, w1: 0, k: NaN, reta: true });
  const k = p.x + 3 * p.z + 7 * p.vx + 11 * p.vz + 13 * p.tvx + 17 * p.tvz + 19 * p.facing;
  if (k === P.k) return; // (uma vez por passo da simulação)
  P.k = k;
  // O corpo gira para onde a simulação o está virando (p.mira: de olho na bola, cercando), ou
  // segue a corrida (rumoDe); se nem isso, o giro previsto para este passo contra o que ele teve diz.
  P.segue += ((Math.abs(p.w - P.w1) < 1.2 ? 1 : 0) - P.segue) * 0.3;
  const K = comPressa(p.role === 'GK' && (naMao(p) || !hasBall) ? MOVE.keeper : hasBall ? (p.close || p.shield ? MOVE.close : MOVE.ball) : p.jockey ? MOVE.jockey : PESO, p.pressa, KP);
  const livre = p.busy || p.kickT > 0;
  E.x = p.x; E.z = p.z; E.vx = p.vx; E.vz = p.vz; E.ax = p.ax; E.az = p.az; E.facing = p.facing; E.w = p.w;
  if (!livre) { gira(E, rumoDe(E, p.tvx, p.tvz), K.yaw, SIM_DT); P.w1 = E.w; E.facing = p.facing; E.w = p.w; } else P.w1 = p.w;
  P.reta = livre || (Math.hypot(p.tvx - p.vx, p.tvz - p.vz) < 0.3 && Math.abs(p.w) < 0.3 && Math.hypot(p.ax, p.az) < 1.5);
  P.x[0] = E.x; P.z[0] = E.z; P.vx[0] = E.vx; P.vz[0] = E.vz; P.yaw[0] = E.facing;
  if (P.reta) return;
  for (let j = 1; j <= NP; j++) {
    avanca(E, p.tvx, p.tvz, K, HP);
    const r = p.miraK && !p.miraV ? p.mira : rumoDe(E, p.tvx, p.tvz);
    if (p.miraK) gira(E, r !== null && p.miraV ? r + p.mira : r, p.miraK, HP);
    else if (P.segue > 0.5) gira(E, r, K.yaw, HP);
    else { E.w *= 0.78; E.facing += E.w * HP; }
    P.x[j] = E.x; P.z[j] = E.z; P.vx[j] = E.vx; P.vz[j] = E.vz; P.yaw[j] = E.facing;
  }
}
// Corpo daqui a t s, em relação a onde ele é desenhado agora. (yaw: do quadril, com o que ele está aberto.)
function em(v, q, t, o) {
  const P = v.prev, p = v.p, h = (t - q.atraso) / HP, ab = v.abre.x;
  if (P.reta || h <= 0) {
    const s = t - q.atraso;
    o.x = p.x + p.vx * s - q.rx; o.z = p.z + p.vz * s - q.rz; o.vx = p.vx; o.vz = p.vz; o.yaw = p.facing + p.w * Math.min(s, 0.1) + ab;
    return o;
  }
  const i = Math.min(NP - 1, Math.floor(h)), a = h - i, b = Math.min(1, a);
  o.x = P.x[i] + (P.x[i + 1] - P.x[i]) * a - q.rx; o.z = P.z[i] + (P.z[i + 1] - P.z[i]) * a - q.rz;
  o.vx = P.vx[i] + (P.vx[i + 1] - P.vx[i]) * b; o.vz = P.vz[i] + (P.vz[i + 1] - P.vz[i]) * b;
  o.yaw = P.yaw[i] + (P.yaw[i + 1] - P.yaw[i]) * b + ab;
  return o;
}

// ---------- onde pisar ----------
// Desvio lateral (m, com sinal) para a chuteira do pé de lado sg (tornozelo em
// f, s, y no referencial do corpo; a chuteira vai de 6 cm atrás a 20 cm à frente
// dele, ±5,5 cm de lado, ±4,5 cm de altura) passar rente à bola (centro bf, bs,
// by). Vai para o lado do próprio pé; com a bola já do lado de fora, para dentro.
const BALL_R = 0.125;
// Quanto o passo encurta (m) para a chuteira, vinda de trás, não entrar na bola à frente dela.
export function ballShort(f, s, y, bf, bs, by) {
  if (bf < f + 0.05) return 0;
  const dy = Math.max(0, y - 0.045 - by, by - y - 0.045), ds = Math.max(0, Math.abs(s - bs) - 0.055);
  const r2 = BALL_R * BALL_R - dy * dy - ds * ds;
  return r2 > 0 ? Math.max(0, f + 0.2 + Math.sqrt(r2) - bf) : 0;
}
export function ballClear(f, s, y, sg, bf, bs, by) {
  const dx = Math.max(0, f - 0.06 - bf, bf - f - 0.2), dy = Math.max(0, y - 0.045 - by, by - y - 0.045);
  const r2 = BALL_R * BALL_R - dx * dx - dy * dy;
  if (r2 <= 0) return 0;
  const cl = Math.sqrt(r2) + 0.055, rel = sg * (s - bs);
  if (rel >= cl) return 0;
  return rel > -0.03 ? sg * Math.min(0.15, cl - rel) : -sg * Math.min(0.15, Math.max(0, cl + rel));
}

const A = {}, M = {}, B = {}, C = {}, AL = { x: 0, z: 0, yaw: 0, pl: 0 };
// Ponto em que o pé i pisa daqui a T s para um apoio de Ts s, em relação ao quadril de
// quando ele pisar (eixos do mundo).
function alvo(v, i, T, Ts, q) {
  const sg = i ? 1 : -1, o2 = v.plant[1 - i];
  em(v, q, T, A); em(v, q, T + Ts / 2, M); em(v, q, T + Ts, B);
  const c = Math.cos(M.yaw), s = Math.sin(M.yaw), vm = Math.hypot(M.vx, M.vz);
  const ax = 2 * (M.vx - A.vx) / Ts, az = 2 * (M.vz - A.vz) / Ts, am = Math.hypot(ax, az);
  const d = am > 0.3 ? LONGE * (1 - Math.exp(-am / MOLE)) / am : 0;
  // f para a frente, e para fora (do lado do pé).
  let f = -(ax * c + az * s) * d, e = -sg * (c * az - s * ax) * d;
  if (e < 0) e = Math.max(0.55 * e, -0.2); // (o pé de dentro fica quase embaixo do corpo: quem abre é o de fora)
  const vf = M.vx * c + M.vz * s, vs = c * M.vz - s * M.vx, l = vm > 0.3 ? Math.abs(vs) / vm : 0;
  e += lerp(q.largo, q.halfW, smooth(0.3, 1.5, vm)) + 0.5 * l * smooth(0.3, 0.9, l) * Math.min(0.7, vm * Ts);
  if (vf > 0) f -= q.asym * vf * Ts;
  // Em relação ao quadril na hora de pisar, no alcance da perna e sem cruzar demais.
  const X = M.x - A.x + f * c - sg * e * s, Z = M.z - A.z + f * s + sg * e * c;
  let f1 = X * c + Z * s, e1 = clamp(sg * (c * Z - s * X), -q.cruza, 0.5);
  // Virando: no fim do apoio o corpo já girou por cima dele, e o pé também não pode ter ficado do outro lado.
  const rb = B.yaw - M.yaw;
  if (Math.abs(rb) > 0.15) {
    const cb = Math.cos(B.yaw), sb = Math.sin(B.yaw), xb = A.x + f1 * c - sg * e1 * s - B.x, zb = A.z + f1 * s + sg * e1 * c - B.z, eb = sg * (cb * zb - sb * xb), k = -q.cruza - 0.05 - eb;
    if (k > 0) { const m = Math.min(k, 0.2) / Math.max(0.5, Math.cos(rb)); e1 = Math.min(0.5, e1 + m); }
  }
  const oj = e1 - 0.1, h = Math.hypot(f1, oj);
  if (h > q.alcance) { f1 *= q.alcance / h; e1 = 0.1 + oj * q.alcance / h; }
  // Longe do outro pé, se ele ainda vai estar no chão.
  if (!o2.ar) {
    const dx = o2.x - q.rx - A.x, dz = o2.z - q.rz - A.z, fo = dx * c + dz * s, eo = sg * (c * dz - s * dx), g = 0.17 - (e1 - eo);
    if (g > 0) e1 += Math.min(g, 0.3) * smooth(0.34, 0.12, Math.abs(f1 - fo));
  }
  AL.x = f1 * c - sg * e1 * s; AL.z = f1 * s + sg * e1 * c;
  if (q.hasBall && v.ballRef) longeDaBola(v, q, T, Ts, c, s);
  AL.yaw = clamp(angleDiff(A.yaw, em(v, q, T + 0.6 * Ts, B).yaw), -0.5, 0.5);
  // Pisa de calcanhar andando e freando; de costas, de ponta.
  AL.pl = lerp(Math.max(0.3 * (1 - q.run) * (1 - q.lat), 0.3 * smooth(0.27, 0.5, f1), 0.08 * (1 - q.spr)) - 0.04 * q.spr, -0.18, q.back);
  // (Arrancando, o pé que pisa atrás do corpo pisa de ponta.)
  if (f1 < 0) AL.pl -= 0.45 * smooth(0, 0.3, -f1);
  return AL;
}

// Com a bola: o pé não pisa onde ela está nem onde vai passar durante o apoio. Até o próximo
// toque (q.tp, daqui a q.tpT s) ela vai para o ponto dele; dali, para o rumo pedido.
function longeDaBola(v, q, T, Ts, c, s) {
  const b = v.ballRef, p = v.p, N = q.tp;
  let px = b.x - q.rx, pz = b.z - q.rz, tq = 1e9;
  if (b.y > 0.4) return;
  if (N) {
    em(v, q, tq = Math.max(q.tpT, 1e-3), C);
    const cb = Math.cos(C.yaw), sb = Math.sin(C.yaw);
    px = C.x + N.f * cb - N.s * sb; pz = C.z + N.f * sb + N.s * cb;
  }
  for (let k = 0; k < 4; k++) {
    const t = T + Ts * k / 3;
    let x, z;
    if (!N) { x = px + b.vx * t; z = pz + b.vz * t; }
    else if (t < tq) { const u = t / tq; x = (b.x - q.rx) * (1 - u) + px * u; z = (b.z - q.rz) * (1 - u) + pz * u; }
    else { x = px + 1.1 * p.tvx * (t - tq); z = pz + 1.1 * p.tvz * (t - tq); }
    // Ponto da chuteira mais perto da bola (do calcanhar à ponta).
    const dx = x - A.x - AL.x, dz = z - A.z - AL.z, u = clamp(dx * c + dz * s, -0.06, 0.2), ex = c * u - dx, ez = s * u - dz, d = Math.hypot(ex, ez);
    if (d < BEIRA && d > 1e-3) { AL.x += ex / d * (BEIRA - d); AL.z += ez / d * (BEIRA - d); }
  }
}

// Sai do chão (ou é largado no ar por um gesto) em (x, z), com altura y e inclinação pit.
function decola(v, i, q, x, z, y, pit) {
  const o = v.plant[i], p = v.p;
  o.ar = true; o.novo = 1; o.a = o.t = 0;
  o.r[0] = x - q.rx; o.r[1] = z - q.rz; o.r[2] = angleDiff(q.yaw, v.plantYaw[i]); o.r[3] = y; o.r[4] = pit;
  o.u[0] = -p.vx; o.u[1] = -p.vz; o.u[2] = -q.giro; o.u[3] = o.u[4] = 0; o.y0 = y;
}

// O pé que estava no chão sai de onde a perna o tem, com o embalo do calcanhar que subia.
function larga(v, i, q) {
  const o = v.plant[i], g = v.gaitTmp[i], a = v.plantYaw[i];
  decola(v, i, q, o.x + g.pv * Math.cos(a), o.z + g.pv * Math.sin(a), g.y, g.pitch);
  o.u[3] = clamp(g.vy || 0, 1.2 * (1 - smooth(0.05, 0.35, -g.pitch)), 2); o.u[4] = clamp(g.vp || 0, -12, 0);
  const vf = clamp(g.vf || 0, 0, 3); o.u[0] += vf * Math.cos(a); o.u[1] += vf * Math.sin(a); // (rodando na ponta, o tornozelo já vem para a frente)
}

// ---------- a cada quadro ----------
// q: o que a passada pede neste quadro (locomotion.js). Preenche G[i] (v.gaitTmp), no
// referencial do quadril: st, a, f, s, y, pitch, mix, wc e falta (s até pisar ou sair).
export function passos(v, dt, q) {
  const p = v.p, L = v.plant, PY = v.plantYaw, G = v.gaitTmp, { rx, rz, yaw, lp, taxa } = q;
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  preve(v, p, q.hasBall);
  q.atraso = (1 - (v.alpha ?? 1)) * SIM_DT;
  const Ts = q.duty * TAU / Math.max(taxa, MOVE.cadence * q.muda);
  for (let i = 0; i < 2; i++) {
    const o = L[i], o2 = L[1 - i], g = G[i], sg = i ? 1 : -1, AW = v.ankW ? v.ankW[i] : null, rw = v.reachW ? v.reachW[i] : 0;
    const tq = q.tp && q.tp.foot === i ? q.tpT : 9; // quanto falta para este pé tocar na bola (s)
    o.t += dt;
    if (q.kk && doChute(v, i, q, g)) continue;
    const apoia = q.kk && i !== q.kk.i ? q.kk.tOff - q.kk.el : 9; // chute correndo: quanto falta para o pé de apoio sair (s)
    if (!o.ar) {
      // ---- no chão ----
      const dx = o.x - rx, dz = o.z - rz, f = dx * cy + dz * sy, s = cy * dz - sy * dx, sai = o.fase + q.duty * TAU;
      let falta = Math.max(0, sai - lp) / taxa;
      if (!q.voa && o2.ar) falta = Math.max(falta, o2.falta || 0); // (freando e virando, um pé só sai quando o outro pisa)
      if (apoia < 9) falta = Math.max(0, apoia);
      // O próximo toque na bola é deste pé, ou o outro já pisou no meio de uma mudança: é hora de ele sair.
      const vai = tq < 0.18 || (q.muda > 0.5 && !o2.ar && o2.t > 0.02 && o2.t < o.t);
      // A bola veio para cima do pé (contact.js já o tirou da frente dela): ele sai dali.
      // (Se já assentou de verdade, sai antes do mínimo: ficando, a bola o arrastava.)
      const bate = v.ballOut && v.ballOut[i] > 0.005 && o.t > (AW && AW.y < FOOT + 0.02 ? PISA_MIN / 2 : PISA_MIN);
      // Perna no fim do alcance: com o pé para trás ela vai mais longe, na ponta.
      const h = Math.hypot(f, s - sg * 0.1), ap = angleDiff(yaw, PY[i]), tras = h > 0.1 ? -(f * Math.cos(ap) + (s - sg * 0.1) * Math.sin(ap)) / h : 0;
      // (E o que já ficou do outro lado do corpo, que passou de lado por cima dele, também sai.)
      const longe = o.tarde || h > lerp(q.solto, q.ponta, smooth(-0.1, 0.5, tras)) || (!q.hasBall && !q.parado && -sg * s > CRUZOU && o.t > PISA_MIN && (q.voa || !o2.ar));
      const puxa = tq < 0.1 || (rw > 0.05 && !(v.tq && v.tq[i].m === 3)); // (contact.js está levando o pé à bola; voltando dela, não)
      if (dt > 0 && !q.preso && !(apoia > 0 && apoia < 9) && (apoia <= 0 || puxa || (!q.parado && ((o.t > PISA_MIN && (vai || lp >= sai) && (q.voa || !o2.ar)) || longe || bate)))) {
        let fim = sai + (1 - q.duty) * TAU;
        while (fim < lp) fim += TAU;
        if (fim > lp + TAU) fim -= TAU; // (pisou bem antes da hora: o próximo é o passo que faltou)
        if (apoia < 9) fim = pousoDoChute(q) + Math.PI;
        o.fase = fim;
        if (AW && (bate || puxa)) { o.x = AW.x - g.pv * Math.cos(PY[i]); o.z = AW.z - g.pv * Math.sin(PY[i]); }
        larga(v, i, q);
        if (bate) o.u[3] = 2; // (de um pulo: por baixo dele passa a bola)
        if (q.parado) v.stepI = i;
      } else { o.a += (1 - o.a) * Math.min(1, dt / Math.max(falta, dt, 1e-4)); if (q.parado) o.a = 0; o.falta = 0; g.falta = falta; }
    }
    if (o.ar) {
      // ---- no ar ----
      // (O corpo foi embora de repente, num encontrão: onde ele ia pisar ficou para trás, longe da perna.)
      if (o.a > DESCE && !o.novo && !q.parado && (o.wx - rx) * p.vx + (o.wz - rz) * p.vz < 0 && Math.hypot(o.wx - rx, o.wz - rz) > q.ponta) o.a = 0.5;
      let T = (1 - o.a) * (q.parado ? PASSINHO : VOA);
      if (!q.parado) T = Math.max(T, Math.min((o.fase - lp) / taxa, 1.2 * (1 - q.duty) * TAU / taxa, (1 - o.a) * DEMORA));
      // Primeiro o toque, depois pisa (a não ser que dê para pisar e sair de novo).
      // (E o que voltou de cima da bola não pisa enquanto ela está debaixo dele.)
      const Tq = rw > 0.9 || (q.hasBall && emCima(v, AW, PY[i])) ? 0.05 : tq < T + 0.13 ? tq + 0.05 : 0;
      if (Tq > T) { T = Tq; o.a = Math.min(o.a, DESCE); }
      // (E não passa do ponto para voltar: com embalo de sobra para o que falta, pisa antes.)
      // (Andando de frente o pé também já vem voltando quando pisa: é o corpo que passa por cima dele.)
      // (De lado, não: ele abre o passo e planta. Voltando, a perna passava meio metro do ponto e abria como num espacate.)
      const kv = q.parado ? 0 : -lerp(0.69 * q.solta + 0.8 * (1 - q.solta) * q.frente, 1, q.muda) * (1 - 0.7 * q.lat);
      const desce = o.a > DESCE && !o.novo;
      if (!Tq && !o.novo && (desce || q.parado)) {
        const X = o.wx - o.x, Z = o.wz - o.z, vem = (o.u[0] + (2 + kv) * p.vx) * X + (o.u[1] + (2 + kv) * p.vz) * Z;
        if (vem > 0) T = Math.min(T, Math.max(0.03, 3 * (X * X + Z * Z) / vem));
      }
      // (E a perna não estica de um golpe quando o ritmo acelera com o pé lá em cima.)
      if (!Tq) T = Math.max(T, (o.r[3] - FOOT) / (q.parado ? 1.9 : 2.6));
      const D = q.parado ? repouso(v, i, T, q) : alvo(v, i, T, Ts, q);
      // (Antes de descer, com o corpo freando de repente: pisa mais à frente, onde o embalo o deixa.)
      if (!Tq && !o.novo && !desce && !q.parado) {
        const ux = o.u[0] + p.vx, uz = o.u[1] + p.vz, U = Math.hypot(ux, uz), m = U > 0.1 ? Math.min(0.15, U * T / 3 - ((rx + A.x + D.x - o.x) * ux + (rz + A.z + D.z - o.z) * uz) / U) : 0;
        if (m > 0) {
          D.x += m * ux / U; D.z += m * uz / U;
          const h = Math.hypot(D.x, D.z), R = Math.max(q.alcance, 0.1);
          if (h > R) { D.x *= R / h; D.z *= R / h; }
        }
      }
      // (O corpo mudou de ideia: o pé leva o tempo de que precisa para ir até lá.)
      if (!desce) T = Math.max(T, Math.hypot(D.x - o.r[0], D.z - o.r[1]) / (8 + q.s));
      if (o.novo) {
        o.X = D.x; o.Z = D.z; o.Y = D.yaw;
        // (Andando, o pé sai logo para a frente; correndo, demora atrás.)
        // (Com a sola ainda no chão ele descola antes de ir; empurrando, já sai andando.)
        const w = lerp(1.57, 0.4, q.frente) * (1 - q.solta) / T, k = -0.4 * q.solta, solta = Math.max(1 - q.solta, 1 - smooth(0.05, 0.35, -o.r[4]));
        for (let j = 0; j < 2; j++) o.e[j] = o.novo === 1 ? solta * (o.u[j] - k * (j ? p.vz : p.vx) - w * ((j ? D.z : D.x) - o.r[j])) : 0;
        if (o.novo === 1) for (let j = 0; j < 2; j++) o.u[j] = k * (j ? p.vz : p.vx) + w * ((j ? D.z : D.x) - o.r[j]) + o.e[j];
        o.novo = 0;
      }
      else if (desce) { // já está descendo: pisa onde ia pisar, e o próximo passo é que corrige
        o.X = o.wx - rx - A.x; o.Z = o.wz - rz - A.z;
        const h = Math.hypot(o.X, o.Z); // (só não além da perna: o quadril descia até o chão para alcançar)
        if (h > q.alcance) { o.X *= q.alcance / h; o.Z *= q.alcance / h; }
      }
      else {
        // O alvo se corrige no caminho, tanto quanto o pé ainda pode mudar de rumo.
        const ex = D.x - o.X, ez = D.z - o.Z, m = Math.hypot(ex, ez), k = Math.min(1, 60 * T * dt / Math.max(m, 1e-6));
        o.X += ex * k; o.Z += ez * k; o.Y += clamp(D.yaw - o.Y, -40 * T * dt, 40 * T * dt);
      }
      if (!desce) { o.wx = rx + A.x + o.X; o.wz = rz + A.z + o.Z; }
      o.pl = D.pl;
      const ke = 1 - Math.exp(-dt / 0.03);
      for (let j = 0; j < 2; j++) { o.u[j] -= o.e[j] * ke; o.e[j] *= 1 - ke; }
      curva(o.r, o.u, 0, o.X, kv * A.vx, T, dt); curva(o.r, o.u, 1, o.Z, kv * A.vz, T, dt);
      curva(o.r, o.u, 2, o.Y, 0, T, dt);
      // Altura, em três tempos: o calcanhar sobe atrás do corpo com o joelho dobrando; a perna passa
      // dobrada por baixo do quadril, já descendo; e estica à frente para pisar.
      // (Parado e com o pé largado lá no alto por um chute desfeito: ele cai primeiro, com o joelho abrindo.)
      const todo = T / Math.max(1e-3, 1 - o.a), a1 = q.parado ? (o.y0 > FOOT + 0.12 ? 0.62 : 0.38) : q.a1, a2 = q.parado ? a1 : q.a2, chao = FOOT + tipY(Math.max(0, -o.pl)) + calcY(Math.max(0, o.pl));
      // (E não sobe mais do que dá tempo: no passo curto e rápido o pé vai baixo.)
      const h1 = q.parado ? FOOT + 0.07 : Math.max(chao + 0.02, Math.min(FOOT + q.lift, (o.y0 || FOOT) + 2.6 * a1 * todo));
      if ((a1 - o.a) * todo > 0.008) curva(o.r, o.u, 3, h1, 0, (a1 - o.a) * todo, dt);
      else if ((a2 - o.a) * todo > 0.008) curva(o.r, o.u, 3, chao + q.h2 * (h1 - chao), -q.v2 * (h1 - chao) / todo, (a2 - o.a) * todo, dt);
      else {
        curva(o.r, o.u, 3, chao, 0, T, dt);
        // (Vindo de um drible, o pé já desce depressa: não chega à grama antes da hora de pisar.)
        const min = FOOT + 0.03 * smooth(0, 0.08, T - dt);
        if (o.r[3] < min) { o.r[3] = min; o.u[3] = Math.max(o.u[3], 0); }
      }
      curva(o.r, o.u, 4, o.pl, 0, T, dt);
      o.a = T <= dt ? 1 : o.a + (1 - o.a) * dt / T;
      o.falta = g.falta = Math.max(0, T - dt);
      PY[i] = yaw + o.r[2]; o.x = rx + o.r[0]; o.z = rz + o.r[1];
      if (dt > 0 && o.a >= 0.999) {
        pousa(v, i, q);
        // (Voltando da bola, longe demais da perna: não pisa, já vai para o passo seguinte.)
        if (!q.parado && Math.hypot(o.x - rx + sg * 0.1 * sy, o.z - rz - sg * 0.1 * cy) > q.solto) { o.fase += TAU; larga(v, i, q); }
      }
    }
    if (o.ar) balanco(o, g, q); else apoio(v, i, dt, g, q);
    const dx = o.x - rx, dz = o.z - rz;
    g.f = dx * cy + dz * sy; g.s = cy * dz - sy * dx;
    if (!o.ar && g.pv) { const a = angleDiff(yaw, PY[i]); g.f += g.pv * Math.cos(a); g.s += g.pv * Math.sin(a); }
  }
}

// O pé desenhado (tornozelo em AW, virado de psi) está por cima da bola?
function emCima(v, AW, psi) {
  const b = v.ballRef;
  if (!AW || !b || AW.y < b.y + 0.08) return false;
  const c = Math.cos(psi), s = Math.sin(psi), dx = b.x - AW.x, dz = b.z - AW.z, f = dx * c + dz * s, l = dz * c - dx * s;
  return Math.hypot(f - clamp(f, -0.06, 0.2), l - clamp(l, -0.055, 0.055)) < 0.11;
}

// O pé pisa onde está. (Vindo de um toque na bola ou desviado dela, onde a perna o
// tem de verdade: contact.js.)
function pousa(v, i, q) {
  const o = v.plant[i], AW = v.ankW ? v.ankW[i] : null, cy = Math.cos(q.yaw), sy = Math.sin(q.yaw);
  const bs = v.ballPush ? v.ballPush[i] : 0, bf = v.ballHold ? -v.ballHold[i] : 0;
  o.x += bf * cy - bs * sy; o.z += bf * sy + bs * cy;
  const dm = v.tq && v.tq[i].m ? 0.9 : v.ballOut && v.ballOut[i] > 0 ? 0.12 : 0;
  if (AW && dm > Math.hypot(AW.x - o.x, AW.z - o.z)) { o.x = AW.x; o.z = AW.z; }
  if (o.pl) { const pv = o.pl < 0 ? tipF(-o.pl) : calcF(o.pl); o.x -= pv * Math.cos(v.plantYaw[i]); o.z -= pv * Math.sin(v.plantYaw[i]); }
  o.ar = o.tarde = false; o.a = 0; o.t = 0; o.falta = 0; o.gz = o.pt = 0;
  // (Pisou antes da hora, num passo de mudança: a passada segue dali, com o corpo no ritmo deste pé.)
  if (!q.hasBall && !q.kk && !q.parado) {
    const d = clamp(angleDiff(q.lp, o.fase), -0.2, 1.3);
    if (Math.abs(d) > 0.03) { v.lph += d; if (v.lpPrev !== undefined) v.lpPrev += d; }
  }
  if (v.stepI === i) { v.lastStep = i; v.stepI = -1; }
}

// Pé no chão: rola do calcanhar à ponta. O calcanhar sobe no fim do apoio, empurrando, e
// quando o corpo já foi longe demais para a perna alcançar o pé assentado; e o pé gira na
// planta se o corpo virou por cima dele mais do que o quadril deixa.
function apoio(v, i, dt, g, q) {
  const o = v.plant[i], PY = v.plantYaw, sg = i ? 1 : -1, cy = Math.cos(q.yaw), sy = Math.sin(q.yaw);
  const off = angleDiff(PY[i], q.yaw), lim = q.parado ? 0.42 : VIRA;
  let gz = 0;
  if (Math.abs(off) > lim) {
    const ny = q.yaw - Math.sign(off) * lim;
    o.x += PIV * (Math.cos(PY[i]) - Math.cos(ny)); o.z += PIV * (Math.sin(PY[i]) - Math.sin(ny));
    PY[i] = ny;
  }
  if (!q.parado) gz = 0.4 * smooth(0.6 * lim, lim, Math.abs(off)) * smooth(1.5, 4, Math.abs(q.giro));
  o.gz = (o.gz || 0) + (gz - (o.gz || 0)) * (1 - Math.exp(-(gz > (o.gz || 0) ? 30 : 8) * dt));
  const dx = o.x - q.rx, dz = o.z - q.rz, a = o.a, jx = dx + sg * 0.1 * sy, jz = dz - sg * 0.1 * cy;
  // Quanto o pé ficou para trás do quadril, no rumo da ponta.
  const cp = Math.cos(PY[i]), sp = Math.sin(PY[i]), tras = -(jx * cp + jz * sp);
  // Quem levanta o calcanhar é a perna: com o corpo já à frente, o pé roda na ponta o quanto falta
  // para ela ter o comprimento da hora. (De costas e de lado ela fica comprida, sem empurrão.)
  let ponta = o.gz;
  const h2 = jx * jx + jz * jz, sobe = PONTA * smooth(-0.05, 0.15, tras); // (com o pé à frente quem desce é o quadril)
  const D = q.parado ? 0.8765 : lerp(estica(a, q.rs), 0.868, Math.max(q.back, q.lat));
  let falta = 0;
  for (let it = 0; it < 6; it++) {
    // (Subindo na ponta o tornozelo vai à frente dela: encurta a distância.)
    const pv = tipF(falta), d2 = Math.max(0, h2 - 2 * pv * tras + pv * pv), y = q.H - Math.sqrt(Math.max(0.05, D * D - d2)) - FOOT;
    falta += (Math.asin(clamp((y + 0.045 * (1 - Math.cos(falta))) / TOE, 0, 0.95)) - falta) * (it ? 0.7 : 1);
  }
  ponta = Math.max(ponta, Math.min(sobe, falta));
  // (Parou com o calcanhar no alto: ele assenta aos poucos.)
  if (q.parado) ponta = Math.max(ponta, (o.pt || 0) - 5 * dt);
  // (E sobe no ritmo de um tornozelo: se a perna já não chega, o pé sai do chão.)
  else if (dt > 0) { const m = (o.pt || 0) + (SOBE + 8 * q.spr) * dt; o.tarde = ponta > m + 0.15; ponta = Math.min(ponta, m); }
  o.pt = ponta;
  const pit = o.pl * (1 - smooth(0, ASSENTA, o.t)) - ponta, pp = Math.max(0, -pit), pc = Math.max(0, pit), y = FOOT + tipY(pp) + calcY(pc), pv = tipF(pp) + calcF(pc);
  if (dt > 0) { g.vy = g.st ? (y - g.y) / dt : 0; g.vp = g.st ? (pit - g.pitch) / dt : 0; g.vf = g.st ? (pv - g.pv) / dt : 0; }
  g.st = 1; g.a = a; g.mix = 0;
  g.pitch = pit; g.pv = pv; g.y = y;
  g.wc = 1;
}

// Pé no ar.
function balanco(o, g, q) {
  const a = o.a;
  g.st = 0; g.a = a; g.pv = 0;
  g.y = o.r[3]; g.pitch = o.r[4];
  // De costas o pé viaja nivelado (a ponta não raspa), sobe logo e pousa de ponta, lá atrás.
  if (q.back > 0 && !q.parado) {
    g.pitch = lerp(g.pitch, 0.12 + (o.pl - 0.12) * smooth(0.75, 1, a), q.back * smooth(0, 0.3, a)); // (a ponta que empurrou volta aos poucos)
    g.y += q.back * 0.045 * smooth(0, 0.1, a) * (1 - smooth(0.82, 1, a));
  }
  // Enquanto ainda falta chão para andar ele não raspa no gramado.
  const resta = q.parado ? Math.hypot(o.X - o.r[0], o.Z - o.r[1]) : Math.hypot(o.wx - o.x, o.wz - o.z);
  g.y = Math.max(g.y, FOOT + Math.min(lerp(0.07, 0.045, q.frente), 0.45 * resta) * smooth(0, 0.25, a) * (1 - smooth(0.7, 0.95, a)) * (1 - q.solta), FOOT + tipY(Math.max(0, -g.pitch)) * smooth(0.75, 1, a));
  g.mix = 0; // (o pé no ar segue a canela: locomotion.js)
  g.wc = smooth(0.7, 1, a);
}

// Parado: o ponto da espera (q.I), com o corpo onde ele vai parar.
function repouso(v, i, T, q) {
  em(v, q, T, A);
  const cy = Math.cos(q.yaw), sy = Math.sin(q.yaw), I = q.I[i];
  AL.x = I.f * cy - I.s * sy; AL.z = I.f * sy + I.s * cy; AL.yaw = 0; AL.pl = 0;
  return AL;
}

// Começa o passinho de ajuste do pé i (parado).
export function passinho(v, i, q) {
  v.stepI = i;
  larga(v, i, q);
}

// Quanto o pé que segura o corpo ajuda na mudança (-1 a 1): do lado contrário ao da
// aceleração ele freia, corta ou empurra; do mesmo lado, só atrapalha.
export function serve(v) {
  const p = v.p, L = v.plant, am = Math.hypot(p.ax, p.az);
  if (am < 1 || (L[0].ar && L[1].ar)) return 0;
  // (Com os dois no chão, o que vai sair: o que pisou há mais tempo.)
  const o = L[0].ar ? L[1] : L[1].ar || L[0].t > L[1].t ? L[0] : L[1];
  return clamp(-((o.x - p.x) * p.ax + (o.z - p.z) * p.az) / am / 0.3, -1, 1);
}

// ---------- chute e passe correndo ----------
// As pernas são do gesto (kick.js), e a passada conta com elas: o pé do chute só pisa no pouso
// dele (tLandK); o de apoio pisa ao lado da bola (tLand) e sai em tOff, para pisar meia volta
// depois do outro. Dali em diante quem corre é ela, já no passo certo.
const pousoDoChute = (q) => q.lp + q.taxa * Math.max(0, q.kk.tLandK - q.kk.el);

// O pé i está nas mãos do gesto? (Então a passada só o acompanha.)
function doChute(v, i, q, g) {
  const kk = q.kk, o = v.plant[i], a = v.ankW[i], bate = i === kk.i;
  if (!bate && kk.solto) {
    // (Sem tempo de replantar, segue a passada; o outro ainda vai pisar antes dele: espera no ar.)
    if (o.ar && kk.el >= kk.T) { o.fase = pousoDoChute(q) + Math.PI; o.a = Math.min(o.a, Math.max(0, 1 - (o.fase - q.lp) / q.taxa / DEMORA)); }
    return false;
  }
  const falta = (bate ? kk.tLandK : kk.tLand) - kk.el;
  if (!bate && falta <= 0) {
    if (o.ar && kk.el < kk.tOff) pisa(v, i, kk.Px, kk.Pz, kk.psi - (i ? 1 : -1) * v.style.toeOut);
    return false;
  }
  o.ar = true; o.novo = 0; o.x = a.x; o.z = a.z; o.falta = Math.max(0, falta);
  o.fase = bate ? pousoDoChute(q) : q.lp + q.taxa * o.falta;
  v.plantYaw[i] = rumoDoPe(v, i);
  const dx = a.x - q.rx, dz = a.z - q.rz, cy = Math.cos(q.yaw), sy = Math.sin(q.yaw);
  g.st = 0; g.a = 0; g.pv = 0; g.mix = 0; g.wc = 0; g.falta = o.falta;
  g.f = dx * cy + dz * sy; g.s = cy * dz - sy * dx; g.y = a.y;
  g.pitch = Math.asin(clamp((i ? v.legR : v.legL).ankle.matrixWorld.elements[1], -0.95, 0.95));
  return true;
}

// O pé do chute pousou: é o apoio da corrida, na fase lp, e o outro pisa meia volta depois.
export function pousaChute(v, lp) {
  const kk = v.kk, i = kk.i, o2 = v.plant[1 - i], onde = kk.Lx === undefined ? v.ankW[i] : { x: kk.Lx, z: kk.Lz };
  pisa(v, i, onde.x, onde.z, rumoDoPe(v, i));
  v.plant[i].fase = lp;
  o2.fase = lp + (o2.ar ? Math.PI : -Math.PI);
}

// De volta ao chão depois de um salto (acro.js): a passada recomeça com o pé i pisando, no ritmo da
// corrida (daqui a pouco, se ele ainda não chegou ao gramado). Quem pisou segura a queda antes de sair.
export function pousaSalto(v, i) {
  const n = v.lph + (v.kickPh || 0) + (v.skPh || 0), s = Math.max(1, v.sp), r = Math.PI * s / passoDe(v.p, s, false);
  const d = angleDiff(n, FS - i * Math.PI + 0.01 - r * clamp((v.ankW[i].y - FOOT) / 2, 0, 0.06));
  v.lph = n + d; v.kickPh = v.skPh = 0; v.phRate = r;
  if (v.lpPrev !== undefined) v.lpPrev += d; // (só mudou a conta, não o ritmo)
  v.releaseFeet();
  for (const o of v.plant) if (!o.ar) o.fase = Math.max(o.fase, v.lph + SEGURA * r - v.passo.duty * TAU);
}

function pisa(v, i, x, z, yaw) {
  const o = v.plant[i];
  o.ar = false; o.x = x; o.z = z; o.a = o.t = o.pl = o.gz = o.pt = o.falta = 0;
  v.plantYaw[i] = yaw;
}

// Rumo do pé desenhado (sem a abertura natural da ponta). Com ele armado atrás, a ponta aponta para o chão
// ou para trás e não diz mais o rumo: quem diz é o eixo de lado do pé, que continua deitado.
function rumoDoPe(v, i) {
  const e = (i ? v.legR : v.legL).ankle.matrixWorld.elements, lado = Math.atan2(-e[8], e[10]);
  return lado + angleDiff(lado, Math.atan2(e[2], e[0])) * smooth(0.4, 0.8, e[5]) - (i ? 1 : -1) * v.style.toeOut;
}

// Fase em que o pé i pisou por último (contando a de agora).
export const pisouEm = (lp, i) => lp - TAU * mod1((lp + i * Math.PI - FS) / TAU);

// O pé que um gesto tem está no chão? (No fim do apoio o calcanhar já subiu, mas a ponta ainda
// está nele; a perna do chute só pisa quando ele acaba de passar pela bola.)
export function gestoPisa(v, i) {
  const y = v.ankW[i].y, kk = v.p.kickT > 0 && v.kickOn ? v.kk : null;
  if (kk && kk.on && kk.i === i && kk.el < kk.tLandK) return false;
  return y < FOOT + 0.035 || !!(v.sk && v.sk.foot && v.sk.foot[i].planted && y < FOOT + 0.1);
}

// Os pés passam a ser os que estão desenhados (fim de um gesto que os tinha): o que está
// no chão fica onde está; o que está no ar segue dali até o ponto em que vai pisar.
export function pesDaqui(v) {
  const AW = v.ankW, p = v.p;
  if (!AW || !v.gaitTmp) return;
  const lp = v.lph + (v.kickPh || 0) + (v.skPh || 0);
  const q = { rx: v.root.position.x, rz: v.root.position.z, yaw: v.hipYaw, giro: v.passo ? v.passo.giro : 0, solta: 0 };
  v.stepI = -1; v.parou = v.standing; // (parado, o que está no ar pousa num passinho)
  for (let i = 0; i < 2; i++) {
    const a = AW[i], o = v.plant[i], av = v.ankV[i], e = (i ? v.legR : v.legL).ankle.matrixWorld.elements;
    const chao = gestoPisa(v, i);
    v.plantYaw[i] = rumoDoPe(v, i);
    // Pisada que vale para a fase: a que passou, ou a que vem (no chão um pouco antes da hora; no
    // ar, se a passada já o tem no balanço: ele leva o tempo que falta, em vez de correr para pisar).
    const x = mod1((lp + i * Math.PI - FS) / TAU), d = Math.min(0.4, v.passo ? v.passo.duty : 0.4);
    o.fase = pisouEm(lp, i) + (x > (chao ? 0.7 : d) ? TAU : 0); o.pl = 0; o.gz = 0;
    if (chao) {
      o.ar = false; o.x = a.x; o.z = a.z; o.a = 0; o.t = PISA_MIN; o.falta = 0;
      // (Se já for a hora de sair, sai de onde está desenhado, e não de onde a passada o tinha.)
      const g = v.gaitTmp[i]; g.st = 1; g.y = a.y; g.pitch = Math.asin(clamp(e[1], -0.95, 0.3)); g.pv = g.vy = g.vp = 0;
      continue;
    }
    // (No ar, a coxa segue no giro em que estava: a bacia ainda volta do gesto, e o joelho não vira por ela.
    // E o comprimento da perna e a ponta do pé de um quadro atrás não são os da passada que corria por baixo.)
    if (v.cur) v.plantYaw[i] = v.hipYaw + (i ? 1 : -1) * (v.cur[i ? 'hyR' : 'hyL'] - v.style.toeOut);
    if (v.pernaD) { v.pernaD[i] = 0; v.pontaP[i] = Math.asin(clamp(e[1], -0.95, 0.95)); }
    decola(v, i, q, a.x, a.z, a.y, Math.asin(clamp(e[1], -0.95, 0.95)));
    // (Quem está quase pisando desce, não sobe de novo; mas só se já está à frente.)
    const f = (a.x - q.rx) * Math.cos(q.yaw) + (a.z - q.rz) * Math.sin(q.yaw);
    o.novo = 2; o.a = clamp(Math.min((x - d) / (1 - d), smooth(-0.2, 0.25, f)), 0, 0.9);
    o.u[0] = clamp(av.x, -12, 12) - p.vx; o.u[1] = clamp(av.z, -12, 12) - p.vz;
    o.x = a.x; o.z = a.z;
  }
}

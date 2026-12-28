// Da cintura para cima enquanto ele corre, freia, vira e espera: a inclinação do
// corpo inteiro (antes das pernas, que são resolvidas com ela) e, depois delas, o
// tronco, os ombros, os braços e o olhar. Os gestos entram por cima.
//
// Três ideias mandam em tudo aqui:
//  · um vetor só: o corpo deita para o lado da aceleração, no mundo. Freando para a
//    meia-volta e arrancando de volta ele aponta para o mesmo lugar o tempo todo, e o
//    corpo gira por baixo dele;
//  · de cima para baixo: o olhar sai no comando, os ombros logo depois, e o quadril
//    (locomotion.js) por último;
//  · nada muda de velocidade de uma vez: a forma dos braços e do tronco passa por molas.
//
// g: o que a passada calculou neste quadro (locomotion.js) — run, spr, lat, back,
// wg (0 parado a 1 andando), s (m/s), lp e msL (fase), yaw (rumo do quadril),
// turn (quanto falta virar até o rumo pedido, rad).
import { MOVE } from '../../config.js';
import { angleDiff, clamp, lerpAngle } from '../../sim/util.js';
import { TAU, lerp, smooth } from './rig.js';

// Mola exata (qualquer dt): leva s = { x, v } até T. w: rapidez (rad/s); z: 1 chega
// sem passar do ponto, menos que 1 passa um pouco e volta.
export function mola(s, T, w, z, dt) {
  if (!(dt > 0)) return s.x;
  const d = s.x - T, e = Math.exp(-z * w * dt);
  if (z >= 0.999) {
    const c = s.v + w * d;
    s.x = T + (d + c * dt) * e; s.v = (s.v - w * c * dt) * e;
  } else {
    const wd = w * Math.sqrt(1 - z * z), c = Math.cos(wd * dt), n = Math.sin(wd * dt), b = (s.v + z * w * d) / wd;
    s.x = T + (d * c + b * n) * e;
    s.v = (s.v * c - (z * w * b + wd * d) * n) * e;
  }
  if (!Number.isFinite(s.x) || !Number.isFinite(s.v)) { s.x = T; s.v = 0; }
  return s.x;
}
const M = (x = 0) => ({ x, v: 0 });
// Limite macio: quase igual até perto de L, e nunca passa dele.
const macio = (x, L) => L * Math.tanh(x / L);

const DEITA = 0.345, DEITA_A = 9; // teto da inclinação (rad) e a aceleração (m/s²) que a leva a ¾ dele
const QUADRIL = 0.68;             // de lado: quanto dela é do quadril (o resto é a coluna)
const BAQUE = 0.34;               // trombada: giro (rad/s) que o tronco leva por m/s² que ele não pediu

function novo(v, g) {
  return {
    ax: M(), az: M(), F: 0, S: 0, base: M(), vale: M(1),
    bx: M(), bz: M(), eq: M(), pax: v.p.ax, paz: v.p.az, cre: 1,
    run: M(g.run * g.wg), spr: M(g.spr), lat: M(g.lat * g.wg), el: M(0.25),
    lead: M(), lado: 0, yp: 0, br: v.p.id, fol: 0, lp: g.lp, ph: g.lp, dph: M(), rit: 0,
    olhar: { modo: -1, h: 0, hv: 0, d: M(), T: [0, 0, 0, 0], ok: false, lado: 0, larga: false },
  };
}

export function bodyLean(v, t, dt, g) {
  const p = v.p, st = v.style, { run, spr, wg, back, s } = g, U = v.up || (v.up = novo(v, g));
  // Fase do tronco e dos braços: a das pernas. Quando elas trocam de passo de uma vez
  // (saindo do parado, de um drible ou de um chute), ele leva a diferença e alcança depois.
  const dl = g.lp - U.lp, pulo = dl - U.rit * dt; U.lp = g.lp;
  if (Math.abs(pulo) > 0.12) U.dph.x = angleDiff(0, U.dph.x - pulo);
  if (dt > 0) U.rit += (clamp(dl / dt, 0, 40) - U.rit) * (1 - Math.exp(-30 * dt));
  U.ph = g.lp + mola(U.dph, 0, 9, 1, dt);
  // A aceleração de verdade, adiantada pela que ele está pedindo: o corpo se joga
  // para o rumo novo, e é isso que o leva para lá.
  let ax = p.ax, az = p.az;
  const jx = ax - U.pax, jz = az - U.paz; U.pax = ax; U.paz = az;
  if (!p.busy && !(p.kickT > 0)) {
    const dx = p.tvx - p.vx, dz = p.tvz - p.vz, d = Math.hypot(dx, dz) + 1e-6, C = MOVE.calmo, f = C.forca + (1 - C.forca) * p.pressa;
    const quer = Math.min(d / (MOVE.tau * (C.tau + (1 - C.tau) * p.pressa)), MOVE.go * f); // (o mesmo que a corrida vai fazer: motion.js)
    const tem = (ax * dx + az * dz) / d, vem = (jx * dx + jz * dz) / d;
    // A aceleração cresce contra o que ele quer: levou um tranco. O tronco vai na
    // direção dele, passa do ponto e volta; os braços soltam (upperPose).
    if (tem < -5 && vem < -4) { U.bx.v += BAQUE * jx; U.bz.v += BAQUE * jz; U.eq.v += 1.7 * Math.hypot(jx, jz); U.cre = 0; }
    // Pede e o corpo não vai (alguém no caminho, ou desviando): para de se jogar para lá.
    const preso = quer > 2 && tem < 0.25 * quer && vem < 1;
    U.cre += ((preso ? 0 : 1) - U.cre) * (1 - Math.exp(-12 * dt));
    const a = quer / d; ax = lerp(ax, dx * a, 0.65 * U.cre); az = lerp(az, dz * a, 0.65 * U.cre);
  }
  mola(U.bx, 0, 9, 0.5, dt); mola(U.bz, 0, 9, 0.5, dt); mola(U.eq, 0, 7, 1, dt);
  // (Gesto com corpo próprio: aqui fica só um resto, ele cuida da inclinação dele. O drible
  // deita pela mesma regra: por baixo dele ela vem inteira, e a saída emenda já inclinada.)
  mola(U.vale, p.action === 'none' || p.action === 'skill' ? 1 : 0.35, 9, 1, dt);
  const a = Math.hypot(ax, az), k = a > 1e-3 ? DEITA * Math.tanh(a / DEITA_A) / a * U.vale.x : 0;
  mola(U.ax, ax * k, 26, 0.85, dt); mola(U.az, az * k, 26, 0.85, dt);
  const cy = Math.cos(g.yaw), sy = Math.sin(g.yaw);
  const bF = U.bx.x * cy + U.bz.x * sy, bS = U.bS = U.bz.x * cy - U.bx.x * sy;
  const F = U.F = U.ax.x * cy + U.az.x * sy + bF, S = U.S = (U.az.x * cy - U.ax.x * sy) * st.lean2 + bS;
  t.roll += QUADRIL * S;
  // O tronco da corrida: um pouco à frente, mais no pique. De costas, o peso na ponta dos pés, sem curvar.
  // Freando, quem vai para trás é o corpo por cima dos pés (locomotion.js põe os pés na frente); o tronco fica
  // quase em pé. Deitado para trás com o joelho dobrado, ele parecia sentar numa cadeira.
  const freia = clamp(-F / 0.3, 0, 1) * (1 - back), kF = (1 - 0.35 * back) * (1 - 0.7 * freia);
  const base = -(0.03 + 0.095 * run * (1 - 0.7 * back) + 0.1 * spr + 0.05 * back) * wg * (1 - 0.25 * freia) + st.lean * (0.4 + 0.6 * wg);
  mola(U.base, base, 10, 1, dt);
  U.lean = U.base.x - F * kF;
  // (O que a coluna segue atrasada, layers.js: o tranco não, ele chega pelos ombros.)
  U.colF = U.lean + bF * kF; U.colS = S - bS;
  // Fôlego: enche correndo forte e demora a passar; respiração mais funda e mais rápida.
  U.fol += (smooth(4, 7.4, s) - U.fol) * (1 - Math.exp(-(s > 4.6 ? 0.16 : 0.09) * dt));
  U.br += dt * (1.7 + 2.2 * U.fol);
  // A cada pisada o tronco cede um pouco e volta.
  t.lean = U.lean + Math.sin(U.br) * (0.012 + 0.03 * U.fol) * (1 - 0.8 * wg)
    - (0.01 + 0.014 * run) * wg * st.bounce * Math.cos(2 * (U.ph - g.msL) + 0.7);
}

// Quanto falta virar (rad, direita positiva) para o olhar e os ombros saírem na
// frente. Quem corre aberto ou de costas de propósito (marcando, cercando) não está
// virando: ali só conta a mudança de rumo da corrida.
function virada(v, U, g) {
  const p = v.p;
  if (p.role === 'GK' || p.action !== 'none' || Math.hypot(p.tvx, p.tvz) < 0.5) { U.lado = 0; return 0; }
  let q = g.turn;
  if (p.jockey || p.shield || p.openS || p.back || p.duel) {
    const r = g.s > 1 ? angleDiff(Math.atan2(p.vz, p.vx), Math.atan2(p.tvz, p.tvx)) : 0;
    q = r * q > 0 ? Math.sign(r) * Math.min(Math.abs(r), Math.abs(q)) : 0;
  }
  // Meia-volta: pelo lado em que o corpo já gira, sem trocar no meio.
  if (Math.abs(q) > 2.1) {
    const l = Math.abs(p.w) > 0.6 ? Math.sign(p.w) : U.lado || Math.sign(q);
    if (Math.sign(q) !== l) q += l * TAU;
  }
  U.lado = Math.abs(q) > 0.3 ? Math.sign(q) : 0;
  return q;
}

export function upperPose(v, t, dt, g) {
  const st = v.style, p = v.p, U = v.up, lp = U.ph, { lat, back, wg, msL } = g;
  // A forma dos braços muda mais devagar que a velocidade: na freada ainda vêm
  // dobrados e só depois caem.
  const run = mola(U.run, g.run * wg, 9, 0.85, dt), spr = mola(U.spr, g.spr, 8, 1, dt), side = mola(U.lat, lat * wg, 9, 1, dt);
  const go = clamp(U.F / 0.3, 0, 1), brake = clamp(-U.F / 0.3, 0, 1) * wg, cur = clamp(U.S / 0.34, -1, 1) * wg;
  const q = U.q = virada(v, U, g), eq = macio(U.eq.x, 1); // (eq: se equilibrando de um tranco)

  // ---- quadril e ombros: um contra o outro a cada passo ----
  // Os ombros vêm um pouco depois do quadril. E, virando, eles já abrem para o rumo
  // novo enquanto o quadril ainda está chegando.
  const osc = wg * (1 - 0.7 * side) * (1 - 0.5 * back) * (1 - 0.45 * brake) * st.twist;
  // (Parado, o quadril aponta um pouco para o lado da perna que descansa.)
  const qd = -(0.085 + 0.04 * run + 0.015 * spr) * osc * st.quadril * Math.sin(lp) - 1.1 * v.idleShift * (1 - wg);
  const om = (0.075 + 0.125 * run + 0.04 * spr + 0.05 * go) * osc * Math.sin(lp - 0.25);
  // (O atraso do quadril, v.lagP, não vale para eles: seguem o giro da simulação. Do que ele
  // abre para a corrida, v.abre, o tronco leva uma parte: a cintura não torce tudo.)
  const lead = macio(mola(U.lead, 0.32 * clamp(q, -1.7, 1.7), 15, 0.9, dt) + (p.action === 'none' ? 0.9 * v.lagP + 0.2 * v.abre.x : 0), 1);
  t.twist = om - lead - qd;
  U.yp = 0.5 * (om - lead + qd); // (view.js: soma ao rumo do quadril)

  // A coluna compensa a queda do quadril, acompanha a deitada em curva e, a cada
  // pisada, o ombro do lado do apoio cai.
  // (Parado com o peso numa perna, os ombros caem para o lado dela: o contrário do quadril.)
  t.sway = -(t.roll - QUADRIL * U.S) * (1.42 - 0.57 * wg) + (1.05 - QUADRIL) * U.S + 0.3 * U.bS
    - (0.02 + 0.025 * run) * wg * (1 - lat) * st.sway * Math.cos(lp - msL - 0.3);
  // Ninguém fica parado de verdade: o corpo oscila devagar por cima dos pés, cada um no seu tempo.
  const qt = 1 - wg, c = v.clock, n = p.id * 1.3;
  t.sway += 0.014 * Math.sin(0.47 * c + n) * qt; t.lean += (0.011 * Math.sin(0.61 * c + n) + 0.006 * Math.sin(1.13 * c + 2 * n)) * qt;
  t.twist += (0.035 * Math.sin(0.37 * c + 0.7 * n) - 0.6 * v.idleShift) * qt;
  // A lombar: curva de gente em pé; arredonda quando ele se encolhe para arrancar ou frear, e abre um
  // pouco a cada empurrão.
  t.arco = st.arco + (0.03 * run - 0.1 * go - 0.12 * brake + 0.025 * run * Math.cos(2 * (lp - msL) - 2.2)) * wg;
  // O queixo não segue o tronco: os olhos ficam no campo. Arrancando, olha mais para baixo.
  t.nod = -0.03 * run - 0.1 * go - t.lean * 0.9 - st.headF * 0.5 + st.chin * spr;

  // ---- braços ----
  // Contra as pernas, com as curvas de gente correndo (ângulo do ombro em relação ao peito):
  //  andando, -18° a +10°, cotovelo quase solto, a mão passando rente à coxa;
  //  correndo, -49° a +8°, cotovelo de 80° (mão no bolso) a 115° (mão no meio do peito, subindo);
  //  no pique, -63° a +29°. Arrancando, já bombeiam no primeiro passo.
  // O cotovelo anda junto das costelas: quem abre o braço é o desequilíbrio, não a corrida. (A mão da frente
  // que passa muito do peito, ou o antebraço deitado na horizontal, é braço de boneco.)
  const aph = lp - 0.42, corre = Math.max(run, 0.85 * go), amp = (lerp(0.25 * clamp(g.s / 1.4, 0.5, 1.15), 0.5, corre) + 0.3 * spr + 0.12 * go) * st.swing
    * (1 - 0.55 * side) * (1 - 0.5 * back) * (1 - 0.7 * brake) * wg;
  // (Parando, o cotovelo abre junto com a velocidade, e não com a forma da corrida, que demora mais.)
  const dobra = corre * (1 - (1 - go) * (1 - smooth(0.3, 2.6, g.s)));
  const el = mola(U.el, lerp(lerp(0.3, 1.66, dobra) + 0.03 * spr, 0.74, brake) + 0.25 * side * (1 - run) + st.elbow * (0.6 - 0.35 * run), 11, 0.75, dt);
  // (Parado ou andando com o tronco à frente, o braço continua caindo reto.)
  const cai = clamp(-0.8 * t.lean, -0.1, 0.35) * (1 - corre);
  const sh0 = lerp(-0.02, lerp(-0.07, -0.36, corre) + 0.06 * spr + 0.12 * back, wg) + cai + st.carry * (1 - 0.55 * run);
  const ab0 = lerp(0.07, 0.125, run) + 0.1 * side + 0.15 * brake + 0.03 * go + 0.4 * eq + st.abd;
  const br = Math.sin(U.br - 0.5) * (0.02 + 0.03 * U.fol) * (1 - wg);
  // (Freando, os braços descem e o cotovelo abre: dobrado a 90° com o corpo já parando, um deles apontava.)
  const frente = -0.2 * brake + 0.1 * side - 0.85 * Math.max(0, t.lean) * wg;
  // Peito muito virado (a curva, de olho na bola): o braço da frente iria junto e cruzava a barriga
  // inteira. A mão fica do lado dela: o antebraço abre o tanto que o peito fechou além do giro do passo.
  const peito = om - lead - (v.trkY || 0);
  let abL = 0, abR = 0;
  for (let i = 0; i < 2; i++) {
    const sg = i ? 1 : -1, K = i ? 'R' : 'L';
    // Na curva, o braço de fora abre e sobe para equilibrar; o de dentro recolhe.
    const fora = Math.max(0, -sg * cur), dentro = Math.max(0, sg * cur);
    const A = amp * (1 + sg * st.asy) * (1 - 0.12 * fora - 0.3 * dentro);
    const w = sg * Math.sin(aph), wl = sg * Math.sin(aph - 0.5); // o antebraço vem atrasado
    const alto = brake * (sg === st.hand ? 0.07 : -0.07);        // (freando, um sobe mais que o outro)
    // (Parado, o do lado da perna do peso cai reto; o outro fica mais solto, à frente, com a mão na coxa. E
    // nenhum fica imóvel: cada um balança um pouco, no seu tempo.)
    const mole = -sg * v.idleShift / 0.078 * qt, vivo = qt * Math.sin(0.55 * c + n + 2.3 * i), vivoE = qt * Math.sin(0.43 * c + 1.7 * n + 3.1 * i);
    t['sh' + K] = sh0 + frente + alto + A * w + 0.1 * fora - 0.16 * dentro + br + 0.08 * mole + 0.025 * vivo;
    // Fecha com a mão à frente, abre quando ela passa pelo bolso.
    const e = el + (0.12 + 0.3 * run + 0.05 * spr) * wl * (1 - 0.65 * brake) + 0.15 * dentro + 0.17 * mole + 0.045 * vivoE;
    t['el' + K] = Math.max(0.05, 2.12 - macioBaixo(2.12 - e));
    // (Atrás o cotovelo sai um pouco do corpo; à frente ele raspa nas costelas.)
    const ab = macio(ab0 - 0.075 * run * w + 0.17 * fora - 0.04 * dentro + 0.03 * mole, 0.8);
    if (i) abR = ab; else abL = ab;
    // À frente a mão busca o meio do peito; atrás, o cotovelo vai reto.
    t['tw' + K] = lerp(0.2, 0.28 + st.armIn * 0.8, run) + 0.16 * Math.max(0, mole) + 0.22 * run * w - 0.15 * fora - 0.2 * brake
      - 0.85 * Math.max(0, sg * peito - 0.16) * (0.6 + 0.4 * w) * wg;
  }
  t.abd = (abL + abR) / 2; t.abA = (abL - abR) / 2;
  t.head = 0; t.drop = 0; t.fwdS = 0; t.pitch = 0;
}
// (O cotovelo não fecha além de ~118°: dali em diante a manga esmagava.)
const macioBaixo = (d) => 0.5 * (d + Math.sqrt(d * d + 0.03));

// Para onde a cabeça vira (v.lookY0: rumo pedido por um gesto ou pela olhada em volta).
// São quatro alvos; ao trocar de um para o outro ela guarda a posição e a velocidade que tinha
// e desfaz a diferença aos poucos. Dentro de cada um acompanha sem atraso, mas com o peso dela: o
// toque muda a bola de rumo num instante, e quem salta para lá são os olhos. (Colada na bola, a
// cabeça dava um tranco a cada toque.) Tudo em relação ao corpo: de um ombro ao outro ela só tem
// o caminho pela frente.
const FRENTE = 0, BOLA = 1, VOLTA = 2, PEDIDO = 3;
export function lookPose(v, t, dt, alpha, ball) {
  const p = v.p, U = v.up, O = U.olhar, yaw = lerpAngle(p.pFacing, p.facing, alpha);
  let b = angleDiff(yaw, Math.atan2(ball.z - p.z, ball.x - p.x));
  // Bola atrás: segue do lado em que estava, até ela aparecer mesmo do outro.
  if (Math.abs(b) > 2.2 && O.lado && Math.sign(b) !== O.lado) b += O.lado * TAU;
  O.lado = Math.sign(b) || 1;
  v.toBall = clamp(b, -Math.PI, Math.PI);
  // Correndo com ela atrás do ombro, larga a bola e olha para onde vai.
  O.larga = v.sp > 1.2 && Math.abs(b) > (O.larga ? 1.55 : 1.95);
  const q = U.q || 0, T = O.T, ant = O.ant || (O.ant = [0, 0, 0, 0]);
  for (let i = 0; i < 4; i++) ant[i] = T[i];
  T[FRENTE] = macio(0.1 * p.w, 0.5);
  T[BOLA] = macio(b, lerp(1.2, 0.95, U.spr.x));
  T[VOLTA] = macio(q, 1.25);
  T[PEDIDO] = v.lookY0 != null ? macio(angleDiff(yaw, v.lookY0), 1.2) : 0;
  const vira = Math.abs(q) > (O.modo === VOLTA ? 0.3 : 0.5);
  const modo = vira ? VOLTA : v.lookY0 != null ? PEDIDO : O.larga ? FRENTE : BOLA;
  const passo = dt > 0 ? (T[modo] - ant[modo]) / dt : 0, salto = Math.abs(passo) > 14;
  if (!O.ok || !(dt > 0)) { O.ok = true; O.h = T[modo]; O.hv = 0; O.d.x = O.d.v = 0; }
  else {
    if (modo !== O.modo || salto) { O.d.x = O.h - T[modo]; O.d.v = O.hv - (salto ? 0 : passo); }
    else if (O.pa !== undefined) O.d.v -= passo - O.pa;
    O.pa = salto ? undefined : passo;
    // Virando, o olhar vai na frente de tudo; à toa, mais devagar (a olhada rápida é dos olhos).
    mola(O.d, 0, modo === VOLTA ? 17 : 8.5 - 1.5 * (v.offW || 0), 1, dt);
    const h = T[modo] + O.d.x;
    O.hv = (h - O.h) / dt; O.h = h;
  }
  O.modo = modo;
  t.head = O.h + U.yp;
}

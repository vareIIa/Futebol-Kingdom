// Adiantar a bola: um tapa comprido para qualquer lado (correr + analógico direito) e a corrida atrás dela sem
// nada no pé. É como quem tem pernas passa por quem não tem: a bola vai à frente, os dois correm no pique
// inteiro (com ela no pé ninguém chega lá) e o mais rápido a pega. O risco é todo de quem adiantou: enquanto
// ela rola, é de quem chegar primeiro.
//
// O pedido espera o próximo toque (carry.js, planTouch: o pé vai lá o quanto antes) e sai dele. A força vem de
// uma conta só: até onde ele chega no pique, do embalo em que está, no tempo do tapa. Para o lado ou para trás
// ele perde tempo virando, e por isso a bola vai mais curta. Métodos da partida: usam this. Números em
// config.js, ADIANTA.
//
// A IA também usa (adiantaIA): quem é mais rápido que o marcador, com campo atrás dele.
//
// Estado, no jogador (números simples: a repetição e o online os levam):
//   adiCmd  pedido à espera do toque: 0 nenhum · 1 normal · 2 comprido · 3 só ajeita (um passo, sem correr)
//   adiA    para onde (rad, no campo) · adiK o último que deu
//   adiEm   quando pediu (passo)      adiN  passos que ele ainda tem para buscar a bola que adiantou (0: não adiantou)
import { Math } from '../core/mat.js';
import { ADIANTA as A, AI_PLAY as AP, BALL, PLAYER, SIM_DT } from '../config.js';
import { HL, HW } from './campo.js';
import { angleDiff, clamp } from './util.js';
import { tempoAte } from './motion.js';
import { BX, BZ, NMAX, TX, TZ, rolar } from './touch.js';

// A velocidade com que a bola tem de sair para andar D metros em n passos (rolando, com o ar).
function saida(D, n) {
  const T = n * SIM_DT, a = BALL.dribbleDecel;
  if (D < 0.5 * a * T * T) return Math.sqrt(2 * a * D) + 0.5 * a * SIM_DT;
  let v = D / T + 0.5 * a * T;
  for (let it = 0; it < 4; it++) {
    let s = v, d = 0;
    for (let k = 0; k < n; k++) { s = Math.max(0, s - (BALL.airDrag * s * s + a) * SIM_DT); d += s * SIM_DT; }
    v += (D - d) / T;
  }
  return clamp(v, 0, A.teto);
}

export const adiantaMethods = {
  // forte: tapa comprido (analógico segurado, ou dois empurrões).
  pedeAdianta(p, ang, forte = false) {
    p.adiCmd = forte || (p.adiCmd && this.tick - p.adiEm > 2 && Math.abs(angleDiff(p.adiA, ang)) < 0.7) ? 2 : 1;
    p.adiA = ang; p.adiEm = this.tick;
  },

  // Analógico ainda fora do centro: o toque espera até dar para saber se é o tapa comprido (em passos).
  esperaTapa(p) { return p.hum && p.hum.gesto.fora ? A.segura + 1 - (this.tick - p.adiEm) : 0; },

  // Com o pedido à espera, o toque já é para lá: o pé e a parte dele saem dessa direção.
  miraAdianta(p) { TX.fill(Math.cos(p.adiA) * PLAYER.sprintSpeed); TZ.fill(Math.sin(p.adiA) * PLAYER.sprintSpeed); },

  // Com que rumo e força ela sai do pé dele para o lado quer (rad). K: 0 normal, 1 comprido, 2 só ajeita.
  // Devolve { ang, v, n }: em n passos ele a alcança.
  planoAdianta(p, quer, K, solto, torto = 0) {
    const b = this.ball, rel = angleDiff(p.facing, quer);
    // Para trás ela não passa por baixo dele: sai rente, pelo lado em que está.
    const lado = Math.abs(rel) > 2.9 ? Math.sign(Math.cos(p.facing) * (b.z - p.z) - Math.sin(p.facing) * (b.x - p.x)) || 1 : Math.sign(rel);
    let ang = Math.abs(rel) > A.tras ? p.facing + lado * A.tras : quer;
    ang += torto;
    // (No campo pequeno ela vai mais curta, menos quando ele tem de virar: no embalo ele passaria do lugar dela.)
    let ux = Math.cos(ang), uz = Math.sin(ang); const V = K === 2 ? PLAYER.jogSpeed : this.topSpeedOf(p), volta = (1 - Math.cos(rel)) / 2;
    const campo = K === 2 ? 1 : clamp(HL / 52.5, A.quadra, 1) + (1 - clamp(HL / 52.5, A.quadra, 1)) * Math.min(1, volta * A.embalo) * Math.min(1, p.speed / PLAYER.jogSpeed);
    const tempo = (A.tempo[K] * campo + A.vira * volta) * (1 + (solto - 1) * A.nota);
    // Até onde ele chega nesse tempo.
    let lo = 0;
    const ate = () => {
      let hi = 45; lo = A.perto[K] * campo;
      for (let i = 0; i < 16; i++) { const m = (lo + hi) / 2; if (tempoAte(p, b.x + ux * m, b.z + uz * m, V, 1, PLAYER.touchLead) < tempo) lo = m; else hi = m; }
    };
    ate();
    // Para o lado, ela ainda leva um pouco do embalo dele: vai um palmo mais à frente do que ele apontou.
    const leva = p.speed * A.leva * Math.abs(Math.sin(rel));
    if (leva > 0.2 && K < 2) { ang -= Math.sign(rel) * Math.atan2(leva, lo); ux = Math.cos(ang); uz = Math.sin(ang); ate(); }
    const n = Math.ceil(tempo / SIM_DT);
    return { ang, v: saida(lo, n), n };
  },

  // O toque (chamado de touchBall, com o pé na bola). T: o plano dele, ou null.
  adiantaNoToque(p, T) {
    const b = this.ball, wx = b.vx, wz = b.vz, cf = Math.cos(p.facing), sf = Math.sin(p.facing);
    const f = (b.x - p.x) * cf + (b.z - p.z) * sf, s = cf * (b.z - p.z) - sf * (b.x - p.x);
    const K = p.adiCmd - 1, solto = this.nota(p, 'escapa');
    const { ang, v, n } = this.planoAdianta(p, p.adiA, K, solto, (this.rng() - 0.5) * 2 * A.torto * solto);
    const ux = Math.cos(ang), uz = Math.sin(ang);
    this.forceTouch = false; this.settle(b);
    b.vx = ux * v; b.vz = uz * v;
    const foot = T ? T.foot : this.peDoDominio(p, s);
    this.marcaToque(p, foot, T ? T.kind : '', wx, wz, f, s, T ? T.b : NaN);
    p.adiCmd = 0; p.adiK = K + 1; p.adiN = n + A.folga; p.touchCd = Math.max(0, n - A.antes) * SIM_DT;
    p.tp = null; p.toqueEm = this.tick; p.retos = 0; p.rcvTick = -9; p.skillChain = 0;
    p.gC = ang; p.pertoEm = -9;
    this.events.push({ type: 'adianta', team: p.team, id: p.id, forte: K === 1, ajeita: K === 2, speed: v, ang });
  },

  // A bola do dono está adiantada e longe do pé dele: é de quem chegar.
  adiantada(o) { return o.adiN > 0 && Math.hypot(this.ball.x - o.x, this.ball.z - o.z) > A.longe; },

  // Atrás dela: onde ele a alcança (p.gX, p.gZ) e em quantos passos.
  alcancaAdiante(p) {
    const V = this.topSpeedOf(p);
    rolar(this.ball);
    let k = 2;
    while (k < NMAX && tempoAte(p, BX[k], BZ[k], V, 1, GUARDA) > k * SIM_DT) k += 3;
    k = Math.min(k, NMAX);
    p.gX = BX[k]; p.gZ = BZ[k];
    return k;
  },

  // A IA com a bola no pé, correndo para o rumo (dx, dz): adianta? Só se é mais rápido que o marcador que tem
  // pela frente ou ao lado, e se chega nela antes de todos eles. true: pediu o toque.
  adiantaIA(p, dx, dz, contra) {
    if (p.speed < AP.adiVel || p.adiCmd || p.adiN > 0 || p.skillCd > 0) return false;
    const a0 = Math.atan2(dz, dx), va = Math.atan2(p.vz, p.vx), V = this.topSpeedOf(p);
    let q = null, dq = AP.adiPerto;
    for (const o of this.players) {
      if (o.team === p.team || o.role === 'GK' || o.sentOff || o.busy) continue;
      const d = Math.hypot(o.x - p.x, o.z - p.z);
      if (d < dq && (o.x - p.x) * dx + (o.z - p.z) * dz > -0.5 * d) { dq = d; q = o; }
    }
    // (Sem ninguém por perto só no contra-ataque, para ganhar campo.)
    const quer = q ? AP.adiQuer * clamp((V - this.topSpeedOf(q)) / AP.adiVantagem, 0, 1) : contra ? AP.adiQuer * 0.3 : 0;
    if (!(quer > 0) || this.rng() >= quer) return false;
    let best = null, bs = AP.adiFolga;
    for (const da of LADOS) {
      const a = a0 + da;
      if (Math.abs(angleDiff(va, a)) > 0.9) continue;
      const P = this.planoAdianta(p, a, 0, 1), s = this.folgaAdianta(p, P) - Math.abs(da) * 0.15;
      if (s > bs) { bs = s; best = a; }
    }
    if (best === null) return false;
    this.pedeAdianta(p, best);
    return true;
  },

  // Quanto o mais perigoso dos adversários chega depois da bola (s), se ela sair como em P.
  folgaAdianta(p, P) {
    const b = this.ball, ux = Math.cos(P.ang), uz = Math.sin(P.ang), n = Math.min(P.n, NMAX);
    rolar(b, ux * P.v, uz * P.v);
    if (Math.abs(BX[n]) > HL - 2 || Math.abs(BZ[n]) > HW - 1) return -1;
    let folga = 9;
    for (const q of this.players) {
      if (q.team === p.team || q.sentOff) continue;
      const V = this.topSpeedOf(q);
      // (Longe demais para chegar em qualquer ponto do caminho.)
      if (Math.hypot(q.x - BX[n], q.z - BZ[n]) > V * n * SIM_DT + 3 && Math.hypot(q.x - b.x, q.z - b.z) > 9) continue;
      for (let k = 6; k <= n; k += 6) folga = Math.min(folga, tempoAte(q, BX[k], BZ[k], V, 1, GUARDA) + AP.adiReage - k * SIM_DT);
    }
    return folga;
  },
};
const LADOS = [0, 0.3, -0.3, 0.6, -0.6]; // rumos que a IA experimenta, em volta do que ela quer (rad)
const GUARDA = 0.5; // a que distância do corpo a bola já conta como alcançada (m)

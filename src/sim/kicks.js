// Passe, profundidade, lançamento, cruzamento, lateral e chute: a perna (ou os
// braços) arma, a bola só sai no contato e a mira é refeita de onde a bola está.
// Métodos da partida.
//
// Passe do humano (queueHumanKick) e chute (armShot): a perna arma já no aperto do
// botão e espera por ele; solto, a bola sai em PLAYER.kickRelease (três passos).
// Enquanto ele continua segurado a força cresce (hold.power, 0 a 1). Força escolhe o alvo (toque
// curto: o mais perto na direção; segurando: mais longe) e a velocidade.
// Sem companheiro na direção, ou com LT, a bola vai para o espaço apontado
// (mira livre). RB: passe forte rasteiro (e profundidade rasteira forte); LB: tabela no passe
// (tabela.js), profundidade por cima e cruzamento tenso no primeiro pau (crosses.js).
import { Math } from '../core/mat.js';
import { BALL, PLAYER, AI_PLAY, PE_TORTO } from '../config.js';
import { HL, HW, GHW, GH, BOXW, SIX, PAREDE, QUADRA, CHUTE, ALCANCE } from './campo.js';
import { clamp, angleDiff, distPointSeg, smoothstep, naMao } from './util.js';
import { attackDir } from './sides.js';
import { chooseFoot } from './attributes.js';
import { gauss } from './collide.js';
import { pressureOn, balanceOf, kickError } from './execution.js';
import { tempoAte } from './motion.js';
import { bateBem, golpe, noPasso, prever, rolar } from './touch.js';
import { bateu } from './after.js';
import { comecaTabela } from './tabela.js';
import { atacaArea } from './tactics-attack.js';
import { onBounce } from './collide.js';
import { FAMILIAS, RETO, efeitoDe, escolhePasse, tempoDeVirar } from './passes.js';
import { peloMuro } from './rua.js';
import { alvoPelaParede, janela } from './quadra.js';

const DT = 1 / 60;
const ARMANDO = 10, LA = { f: 0, s: 0 }; // quanto a perna leva para chegar à bola, em média (passos), e onde ela vai estar
const AJEITA = 18;                       // quanto ele espera pelo toque que ajeita a bola (passos)
const FURA = 0.6;                        // a partir de que parte do preparo a perna não volta mais
const TOCA = 5;                          // toque que sai em menos passos que isto não se cancela para armar
const COSTAS = 0.3;                      // falta mais que isto (rad) para a perna alcançar o alvo: não bate, se vira
const lerp = (a, b, t) => a + (b - a) * t;
export const SHOTS = new Set(['shot', 'finesse', 'chip']);
const PASSES = new Set(['pass', 'through', 'lob']);

// A bola fugiu do pé de quem joga antes de ele bater: o comando volta a ficar guardado, e sai quando ele a alcançar.
function guardaDeNovo(u, p, q, tick) {
  if (u.buf || tick - u.pediuEm > PLAYER.guardaMax) return;
  if (q.hold) u.buf = { kind: q.hold.btn, t: 0.3, at: tick - Math.round((q.hold.t || 0) * 60) };
  else if (SHOTS.has(q.kind)) { u.buf = { kind: 'shoot', t: 0.3 }; u.bufPower = p.kickPower; u.bufKind = q.kind; }
}

export const kickMethods = {
  // Arma um chute ou passe: a perna prepara e a bola só sai no instante do
  // contato (kick). kind: 'pass' | 'through' | 'lob' | 'shot' | 'finesse' |
  // 'chip' | 'throw' (lateral com as mãos).
  // plan(ox, oz) devolve [vx, vy, vz, efeito] para uma bola que sai de (ox, oz).
  // A mira é refeita no contato, de onde a bola realmente está: é o que mantém
  // o passe preciso mesmo com o jogador correndo e a bola adiantada.
  // opt: { driven: passe forte, alto: por cima da defesa, tag: 'cross' no cruzamento e variant o
  // tipo dele (crosses.js) }.
  queueKick(p, kind, plan, mate = null, opt = {}) {
    if (p.kick) return;
    const b = this.ball, maos = kind === 'throw' || (p.role === 'GK' && this.owner === p && b.y > 0.5);
    // Pé: o bom, a não ser que a bola vá estar claramente do outro lado (attributes.js).
    // Escolhido antes de mirar: a curva da bola depende do pé.
    const cf = chooseFoot(p, this.noContato(p).s);
    p.kickFoot = cf.foot; p.kickWeak = cf.weak; p.kickFam = '';
    let v = plan(b.x, b.z);
    // Chute parado (ou bola parada): o corpo não segue correndo, a continuação
    // dura mais e quem chutou fica no lugar até ela quase acabar (kickLock).
    const still = !!this.deadBall || p.speed < PLAYER.kickStillSpeed, fora = !p.hum;
    const T = fora && !still && !this.deadBall && !naMao(p) ? p.tp : null;
    // Passe: a parte do pé, o efeito e o tempo (passes.js). Com o alvo atrás do corpo, ele
    // primeiro se vira com a bola (gira) e só então arma.
    const passe = PASSES.has(kind) && !maos;
    let gira = 0;
    if (passe) {
      const falta = escolhePasse(this, p, kind, opt, T);
      if (falta > 0 && !this.deadBall && !naMao(p)) gira = tempoDeVirar(falta, !fora);
      v = plan(b.x, b.z);
    }
    const K = FAMILIAS[p.kickFam] || PLAYER.kicks[kind] || { wind: PLAYER.spThrowWind, follow: PLAYER.spThrowFollow };
    const follow = K.follow * (still && kind !== 'throw' ? PLAYER.kickStillFollow : 1);
    // Bola adiantada: o contato fica para quando o pé a alcança (a mesma espera
    // que antes acontecia depois do preparo, agora sabida no armar: o gesto
    // planeja o balanço até ali em vez de parar no contato esperando a bola).
    // (Parado, o preparo é maior; com a bola indo embora do pé, só o que dá tempo.)
    // Quem não está no controle prepara no tempo de um chute de verdade; apertado, encurta.
    const wk = this.preparo(p, K), ws = Math.max(wk, PLAYER.kickStillWind);
    let w0 = still && kind !== 'throw' ? Math.max(K.wind, Math.min(ws, this.leaveIn(p, ws))) : wk;
    // O que o corpo já armou com o botão do chute apertado sai do preparo.
    if (p.armT > 0) { if (SHOTS.has(kind)) w0 = Math.min(w0, Math.max(PLAYER.kickRelease, w0 - p.armT)); p.armT = 0; }
    // E bate no toque que a condução já combinou, se a bola ainda for estar à frente do pé (ele
    // girava, e agora segue reto): a passada já está no ponto. Se ele vem antes de dar para armar a
    // perna, dá esse toque e bate no seguinte (espera). Idem se dali nenhum pé bate bem nela.
    const n0 = Math.ceil(w0 / DT - 1e-6), min = Math.max(3, n0 - 2);
    const casa = T && T.foot === p.kickFoot && T.n >= min && T.n <= n0 + 7 && bateBem(T.foot, T.n);
    let espera = T && T.n < min ? T.n + 1 : 0;
    // Ainda vai se virar, e a bola está longe do pé: primeiro a alcança. (Virava-se dali, e voltava de costas até ela.)
    if (gira > 0 && !espera && Math.hypot(b.x - p.x, b.z - p.z) > PLAYER.footReach) { gira = 0; espera = p.tp ? p.tp.n + 1 : AJEITA; }
    let wait = casa ? T.n * DT - w0 : !naMao(p) && kind !== 'throw' && !espera ? this.contactWait(p, w0, kind) : 0;
    // Quem joga na corrida, com ela fugindo do pé: bate o quanto antes, ou primeiro a alcança (o comando fica guardado).
    if (p.gModo && !maos && !gira && !this.deadBall && this.longeDoPe(p, w0 + wait)) {
      if (this.longeDoPe(p, w0)) { this.crossAim = null; guardaDeNovo(p.hum, p, { kind, hold: opt.btn ? opt : null }, this.tick); return; }
      wait = 0;
    }
    if (!casa && !espera && !maos && (this.longeDoPe(p, w0 + wait) || (fora && this.foraDeMao(p, w0 + wait)))) espera = AJEITA;
    let wind = w0 + wait, fol = follow, drop = 0;
    // Chutão do goleiro com a bola na mão: ele a solta e ela cai (física) até a
    // altura do pé, onde o chute sai. O contato fica para quando ela chega lá; o
    // gesto inteiro dura o mesmo (a continuação encurta o que o preparo cresceu).
    if (p.role === 'GK' && kind === 'lob' && this.owner === p && this.deadBall !== 'goalkick' && p.gkMode !== 'goalkick' && b.y > PLAYER.gkPuntFootY + 0.05) {
      drop = Math.sqrt(2 * (b.y - PLAYER.gkPuntFootY) / BALL.gravity);
      if (drop > wind) { fol = Math.max(0.12, fol - (drop - wind)); wind = drop; }
    }
    // Goleiro repondo com a mão: a bola vai com ela no preparo (attachBall).
    const force = clamp((Math.hypot(v[0], v[1], v[2]) - 8) / 22, 0, 1);
    p.gkHand = '';
    if (p.role === 'GK' && kind === 'pass' && this.owner === p && this.deadBall !== 'goalkick' && p.gkMode !== 'goalkick' && b.y > 0.5) {
      p.gkHand = force > PLAYER.gkThrowOver ? 'over' : 'roll'; wind = PLAYER.gkThrowWind; fol = PLAYER.gkThrowFollow;
    }
    p.kick = { kind, plan, mate, t: wind, dir: Math.atan2(v[2], v[0]), still, follow: fol, wmax: PLAYER.kickReachWait - Math.max(0, wait), drop, espera, w0, passe, opt, gira, volta: fora ? 2 : 1, ajeita: fora ? 2 : 1, toca: 2 };
    p.kickKind = kind; p.kickStyle = ''; p.kickErra = false; p.kickWind = wind; p.kickDur = wind + fol; p.kickT = espera || gira ? 0 : p.kickDur;
    p.kickVariant = '';
    p.kickAng = angleDiff(p.facing, p.kick.dir);
    // Força já no armar (0 a 1): no chute vem da carga (shoot); no passe, da velocidade de saída.
    if (!SHOTS.has(kind)) p.kickPower = force;
  },

  // Preparo do gesto K: quem não está no controle não tem botão para esperar e arma no tempo
  // de uma batida de verdade; apertado, encurta.
  preparo(p, K) { return K.windIA && !p.hum ? K.wind + (K.windIA - K.wind) * this.folga(p) : K.wind; },

  // Quanto tempo ele tem para preparar: 0 com alguém em cima, 1 livre.
  folga(p) {
    let d = 9;
    for (const q of this.players) if (q.team !== p.team && !q.sentOff && q.action !== 'stun') d = Math.min(d, Math.hypot(q.x + q.vx * 0.15 - p.x - p.vx * 0.15, q.z + q.vz * 0.15 - p.z - p.vz * 0.15));
    return smoothstep(1.3, 3, d);
  },

  // Deu o toque que esperava, ou acabou de se virar: arma no toque seguinte (ou, se a condução
  // não combinou outro a tempo, no melhor momento que houver). Se na volta do corpo a bola ficou
  // para o lado ou para trás, dá antes mais um toque para ajeitá-la.
  armaNoToque(p, q) {
    const T = p.tp;
    // (O pé já vai dar um toque: primeiro ele sai. Armada junto, a perna contava com a bola onde ela estava antes
    // dele, e cruzava o corpo todo atrás dela.)
    if (T && T.n < TOCA && q.toca-- > 0) { q.espera = T.n + 1; q.gira = 0; return; }
    // (O alvo ficou às costas dele, ou a bola saiu do lugar do calcanhar: antes de bater, se vira.)
    if (q.passe) { if (this.refazPasse(p, q, T) > COSTAS && !this.deadBall && q.volta-- > 0) { q.espera = 0; q.gira = 0.3; return; } }
    else { const cf = chooseFoot(p, this.noContato(p).s); p.kickFoot = cf.foot; p.kickWeak = cf.weak; }
    const n0 = Math.ceil(q.w0 / DT - 1e-6);
    const casa = T && T.n >= 5 && T.n <= n0 + 9 && T.foot === p.kickFoot && bateBem(T.foot, T.n);
    const wait = casa ? T.n * DT - q.w0 : this.contactWait(p, q.w0, q.kind);
    if (!casa && this.foraDeMao(p, q.w0 + wait) && q.ajeita-- > 0) { q.espera = AJEITA; return; }
    if (!casa && this.longeDoPe(p, q.w0 + wait)) return this.desarma(p); // (ela fugiu: primeiro vai buscá-la)
    q.t = q.w0 + wait; q.wmax = PLAYER.kickReachWait - Math.max(0, wait); q.espera = 0;
    p.kickWind = q.t; p.kickDur = q.t + q.follow; p.kickT = p.kickDur;
  },

  // A situação mudou desde que o passe foi armado (virou o corpo, segurou o botão): escolhe de
  // novo o pé, a parte dele e o tempo. Devolve quanto o corpo ainda tem de se virar.
  refazPasse(p, q, T = null) {
    const v = q.plan(this.ball.x, this.ball.z), falta = escolhePasse(this, p, q.kind, q.opt, T), K = FAMILIAS[p.kickFam] || PLAYER.kicks[q.kind];
    q.dir = Math.atan2(v[2], v[0]); p.kickAng = angleDiff(p.facing, q.dir); q.still = !!this.deadBall || p.speed < PLAYER.kickStillSpeed;
    q.w0 = q.still ? Math.max(this.preparo(p, K), PLAYER.kickStillWind) : this.preparo(p, K);
    q.follow = K.follow * (q.still ? PLAYER.kickStillFollow : 1);
    return falta;
  },

  // Quanto o contato tem de esperar, depois de t0 s, para a bola (que rola à
  // frente do pé, freando na grama) estar ao alcance do pé (0,8 m do corpo).
  // Prevê os dois em linha reta, no máximo max s.
  reachWait(p, t0, max) {
    const b = this.ball, bs = Math.hypot(b.vx, b.vz);
    const ux = bs > 1e-3 ? b.vx / bs : 0, uz = bs > 1e-3 ? b.vz / bs : 0, stop = bs / BALL.dribbleDecel;
    for (let e = 0; e <= max + 1e-9; e += DT) {
      const t = t0 + e, tt = Math.min(t, stop), s = bs * tt - 0.5 * BALL.dribbleDecel * tt * tt;
      if (Math.hypot(b.x + ux * s - (p.x + p.vx * t), b.z + uz * s - (p.z + p.vz * t)) <= 0.78) return e;
    }
    return max;
  },

  // Daqui a quantos segundos (no máximo max) a bola que rola sai do alcance do pé.
  leaveIn(p, max) {
    const b = this.ball;
    if (this.deadBall || Math.hypot(b.x - p.x, b.z - p.z) > PLAYER.footReach) return max;
    for (let t = DT; t <= max; t += DT) {
      if (Math.hypot(b.x + (b.vx - p.vx) * t - p.x, b.z + (b.vz - p.vz) * t - p.z) > PLAYER.footReach) return t - DT;
    }
    return max;
  },

  // Onde a bola vai estar para o corpo de p (f à frente, s à direita) quando a perna chegar nela:
  // enquanto ele arma, ela rola e o corpo anda (escolhido pelo lado em que ela estava, num passe em
  // cada dez o pé cruzava o corpo todo para bater).
  noContato(p) {
    const b = this.ball, dx = b.x - p.x, dz = b.z - p.z, c = Math.cos(p.facing), s = Math.sin(p.facing);
    LA.f = dx * c + dz * s; LA.s = c * dz - s * dx;
    if (this.deadBall || naMao(p) || b.y > 0.5) return LA;
    this.preveArmando(p);
    return noPasso(ARMANDO, LA);
  },

  // Prevê corpo e bola para quem arma um chute. A IA segue na velocidade em que está até a bola sair e, devagar,
  // para (ai.js); só a previsão conta com isso: a direção que ela quer continua valendo para a condução.
  preveArmando(p) {
    const tx = p.tvx, tz = p.tvz;
    if (!p.hum) { const anda = p.speed < PLAYER.kickStillSpeed ? 0 : 1; p.tvx = p.vx * anda; p.tvz = p.vz * anda; }
    prever(p, this.pesoDe(p)); rolar(this.ball);
    p.tvx = tx; p.tvz = tz;
  },

  // Daqui a t s a bola vai estar onde o pé escolhido não bate bem? (Pela previsão que noContato ou
  // contactWait acabou de fazer.)
  foraDeMao(p, t) { return !this.deadBall && !naMao(p) && this.ball.y < 0.5 && !bateBem(p.kickFoot, Math.round(t / DT)); },
  // E fora do alcance de qualquer pé? (Armado assim, ele abria a perna toda atrás dela.)
  longeDoPe(p, t) {
    const b = this.ball;
    if (this.deadBall || naMao(p)) return false;
    return Math.hypot(b.x + (b.vx - p.vx) * t - p.x, b.z + (b.vz - p.vz) * t - p.z) > PLAYER.touchReach;
  },

  // Combina o contato com a passada (touch.js, golpe): escolhe o pé (no passe pode
  // ser o que já vem; é um toque simples e não conta como pé ruim) e devolve a
  // espera, em s, além do preparo w0: a do pé e a da bola.
  contactWait(p, w0, kind) {
    const passe = kind === 'pass' || kind === 'through', dead = !!this.deadBall;
    if (dead || p.speed < 0.6) return dead ? 0 : this.reachWait(p, w0, PLAYER.kickReachWait);
    const n0 = Math.ceil(w0 / DT - 1e-6), T = p.tp;
    this.preveArmando(p);
    const arma = p.kickFam && FAMILIAS[p.kickFam].arma;
    const espera = !p.hum ? Math.round(PLAYER.kickReachWait / DT) : arma ? PLAYER.kickFootStrong : passe ? PLAYER.kickFootPass : PLAYER.kickFootShot;
    // (Só o toque simples troca de pé: enroscada, três dedos e fatiada pedem o que escolheram.)
    const simples = passe && !p.kickWeak && (!p.kickFam || p.kickFam === 'chapa' || p.kickFam === 'tapa');
    const G = golpe(p, p.kickFoot, n0, n0 + espera, simples ? 0.25 : 0, T && T.n < 9 ? T.foot : -1, arma ? 0.45 : 0);
    p.kickFoot = G.foot;
    return Math.max((G.n - n0) * DT, this.reachWait(p, w0, PLAYER.kickReachWait));
  },

  // Botão do chute apertado com a bola no pé: o corpo já arma (o mesmo gesto do passe
  // segurado), a condução segue e, solto o botão, falta só levar o pé à bola.
  armShot(p, kind, dt) {
    const K = PLAYER.kicks[kind], still = p.speed < PLAYER.kickStillSpeed;
    if (!(p.armT > 0)) p.kickFoot = chooseFoot(p, this.noContato(p).s).foot;
    p.armT += dt; p.armAt = this.tick;
    p.kickKind = kind; p.kickStyle = ''; p.kickErra = false; p.kickVariant = ''; p.kickFam = ''; p.kickPower = this.charge;
    p.kickWind = still ? Math.max(K.wind, PLAYER.kickStillWind) : K.wind;
    p.kickDur = p.kickWind + K.follow;
    p.kickT = K.follow + Math.max(PLAYER.kickRelease, p.kickWind - p.armT) + dt;
    p.kickAng = 0;
    p.kickHold = Math.max(0.01, this.charge);
  },

  // De primeira: a bola ainda vem e ele já quer passá-la. Arma para batê-la quando ela chegar,
  // sem dominar. Devolve 'armou', 'espera' (ela ainda está longe) ou '' (não dá: domina).
  armaPrimeira(p, kind, plan, mate = null, opt = {}) {
    const b = this.ball, c = Math.cos(p.facing), s = Math.sin(p.facing), R = BALL.radius;
    if (p.kick || p.busy || p.kickT > 0) return '';
    // Em que passo ela fica melhor para o pé: à frente do corpo, ao alcance e baixa.
    let n = 0, bc = 0.4, y = b.y, vy = b.vy;
    const E = { x: 0, z: 0, f: 0, s: 0 };
    for (let k = 1; k <= 16; k++) {
      const x = b.x + b.vx * (k - 1) * DT, z = b.z + b.vz * (k - 1) * DT, dx = x - p.px - p.vx * k * DT, dz = z - p.pz - p.vz * k * DT;
      const f = dx * c + dz * s, l = c * dz - s * dx, C = Math.abs(f - 0.42) + 0.8 * Math.max(0, Math.abs(l) - 0.2) + 0.5 * (y - R);
      if (Math.hypot(f, l) < PLAYER.footReach - 0.04 && f > 0.1 && y < 0.42 && C < bc) { n = k; bc = C; E.x = x; E.z = z; E.f = f; E.s = l; }
      if (y > R + 0.005 || vy > 0.01) { vy -= BALL.gravity * DT; y += vy * DT; if (y < R) { y = R; vy = -vy > BALL.minBounce ? -vy * BALL.restitution : 0; } }
    }
    if (!n || n > PLAYER.primMax) return !n && (b.vx - p.vx) * (b.x - p.x) + (b.vz - p.vz) * (b.z - p.z) >= 0 ? '' : 'espera';
    if (n < PLAYER.primMin) return '';
    p.kickFam = '';
    plan(E.x, E.z);
    if (escolhePasse(this, p, kind, opt, null, E) > 0) return ''; // o alvo está às costas dele
    const v = plan(E.x, E.z), K = FAMILIAS[p.kickFam] || PLAYER.kicks[kind], still = p.speed < PLAYER.kickStillSpeed;
    p.kick = { kind, plan, mate, t: n * DT, dir: Math.atan2(v[2], v[0]), still, follow: K.follow * (still ? PLAYER.kickStillFollow : 1), wmax: 0, drop: 0, espera: 0, w0: n * DT, passe: true, opt, gira: 0,
      primeira: true, seq: this.kickSeq, vem: Math.hypot(b.vx - p.vx, b.vz - p.vz) };
    p.kickKind = kind; p.kickStyle = ''; p.kickErra = false; p.kickVariant = ''; p.kickPrim = true;
    p.kickWind = n * DT; p.kickDur = p.kickWind + p.kick.follow; p.kickT = p.kickDur;
    p.kickAng = angleDiff(p.facing, p.kick.dir); p.kickPower = clamp((Math.hypot(v[0], v[1], v[2]) - 8) / 22, 0, 1);
    return 'armou';
  },

  // Conta até a bola do passe de primeira chegar ao pé. true: chegou, e o passe sai agora.
  chegaDePrimeira(p, q, dt) {
    const b = this.ball, dx = b.x - p.x, dz = b.z - p.z, d = Math.hypot(dx, dz);
    const vale = !this.owner && this.kickSeq === q.seq && !p.busy && this.phase === 'play' && !(this.offside && this.offsideTeam === p.team && this.offside.has(p.id));
    p.kickAng = angleDiff(p.facing, q.dir);
    if (vale && (q.t -= dt) > 1e-6) return false;
    if (!vale || d > PLAYER.footReach || b.y > 0.6) {
      // (Atrasou um ou dois passos: o pé espera por ela.)
      if (vale && q.t > -0.05 && d < 1.3 && (b.vx - p.vx) * dx + (b.vz - p.vz) * dz < 0) { p.kickWind += dt; p.kickDur += dt; p.kickT += dt; } else this.desarma(p);
      return false;
    }
    this.setOwner(p); this.forceTouch = this.firstTouch = false; p.kickPrim = false;
    return true;
  },

  // Desiste do chute armado (perdeu a bola, ela fugiu): a perna volta de onde está para a corrida.
  // Se ela já vinha para a bola, ele fura: o gesto acaba no ar (não se a jogada parou: fura = false).
  desarma(p, fura = this.phase === 'play') {
    p.kick = null; p.kickPrim = p.gkDrop = false;
    p.kickErra = fura && !p.busy && !p.sentOff && !naMao(p) && p.kickT > 0 && p.kickDur - p.kickT > FURA * p.kickWind;
    if (!p.kickErra) p.kickT = 0;
  },

  // Avança os chutes armados e solta a bola na hora do contato.
  updateKicks(dt) {
    for (const p of this.players) {
      const q = p.kick;
      // Parou de armar sem chutar (perdeu a bola, driblou): desfaz o gesto.
      if (p.armT > 0 && (q || p.armAt !== this.tick)) { p.armT = 0; if (!q) p.kickT = 0; }
      if (!q) continue;
      if (q.primeira ? !this.chegaDePrimeira(p, q, dt) : this.owner !== p) { // (desarmado antes)
        if (!q.primeira) this.desarma(p);
        continue;
      }
      // O corpo só vira para o chute parado, e se o alvo estiver bem fora da frente.
      // Correndo, segue o rumo da corrida e quem abre é a perna (virar ali brigava
      // com a corrida, dava um tranco no começo do gesto e tirava o pé da bola).
      // (Vira só o que falta para o alvo ficar ao alcance da perna, e chega freando.)
      const fora = angleDiff(p.facing, q.dir);
      if ((q.still || p.speed < PLAYER.kickStillSpeed) && p.kickFam !== 'calcanhar' && (q.vira || Math.abs(fora) > 1.0)) { q.vira = true; this.faceAng(p, q.dir - clamp(fora, -0.6, 0.6), dt, 1.6); }
      p.kickAng = angleDiff(p.facing, q.dir);
      // Alvo atrás do corpo: segue conduzindo e se virando para ele (ai.js; o humano, pelo
      // direcional) até a perna alcançar, ou até não dar mais para esperar.
      if (q.gira > 0) {
        q.gira -= dt;
        if (this.refazPasse(p, q) > 0.05 && q.gira > 0 && p.kickFam !== 'calcanhar') { this.faceAng(p, q.dir - clamp(p.kickAng, -0.6, 0.6), dt, 1.25); continue; }
        q.gira = 0; this.armaNoToque(p, q);
      }
      // Ainda conduzindo até o toque de antes do chute (carry.js o dá).
      // (A que ele ainda amortece, dominio.js, só depois de sair do pé.)
      if (q.espera > 0) { if (p.cedeN > 0) continue; if (p.touchT > PLAYER.touchAnim - 1.5 * DT || --q.espera <= 0) this.armaNoToque(p, q); else continue; }
      // Humano segurando o botão do passe: a perna fica armada até soltar ou a
      // força chegar ao máximo. O relógio do gesto para faltando o que a perna
      // precisa para ir até a bola (no lateral, no meio do preparo).
      if (q.hold && q.hold.on) {
        // (Goleiro com a bola na mão: o braço espera lá atrás, e no chutão ela ainda não caiu.)
        const mao = q.kind === 'throw' || !!p.gkHand, falta = mao ? p.kickWind * 0.5 : q.drop > 0 ? q.drop + 2 * dt : Math.min(PLAYER.kickRelease, p.kickWind);
        if (p.gkHand) p.gkHand = p.kickPower > PLAYER.gkThrowOver ? 'over' : 'roll';
        q.t = Math.max(falta, q.t - dt);
        if (q.t <= falta) { p.kickT = p.kickDur - p.kickWind + falta + dt; q.frozen = true; } // (o relógio do gesto anda um passo atrás do preparo)
        continue;
      }
      const arma = q.passe && !q.primeira && !!(FAMILIAS[p.kickFam] || RETO).arma;
      if (q.hold && !q.swung && (q.frozen || arma)) {
        // Soltou o botão: o lateral e o toque curto retomam de onde pararam; no
        // passe segurado (força acima do toque curto) e no fatiado a perna bate na bola num
        // balanço de verdade, como um chute novo (o relógio do gesto recomeça).
        q.swung = true;
        if (q.kind !== 'throw' && !p.gkHand && !(q.drop > 0) && (arma || q.hold.t >= PLAYER.kickTapTime)) {
          if (q.passe) this.refazPasse(p, q);
          const w0 = q.passe ? Math.max(PLAYER.kickHoldSwing, q.w0) : PLAYER.kickHoldSwing;
          const W = w0 + this.contactWait(p, w0, q.kind);
          q.t = W; q.wmax = PLAYER.kickReachWait - (W - w0);
          p.kickWind = W; p.kickDur = W + q.follow; p.kickT = p.kickDur;
        }
      }
      // Chutão: na hora certa as mãos soltam a bola (carryBall a deixa cair).
      if (q.drop > 0 && !p.gkDrop && q.t - dt <= q.drop) {
        p.gkDrop = true;
        const b = this.ball; b.vx = p.vx; b.vz = p.vz; b.vy = 0;
      }
      if ((q.t -= dt) > 1e-6) continue; // (com folga de arredondamento)
      // Bola ainda adiantada (o armar já contou com a espera, kickReachWait; isto
      // é a sobra, se o jogador mudou de rumo): espera o pé chegar nela. O
      // relógio do gesto segue andando (preparo e duração crescem juntos), sem
      // voltar para trás a cada passo.
      // Fora do alcance do pé (touchReach) a bola nunca sai: espera mais um pouco
      // (o jogador vai atrás dela) e, se não chegar, o chute é desfeito sem tocar
      // na bola (sair de longe era a bola mudando de rumo sozinha).
      const dB = Math.hypot(this.ball.x - p.x, this.ball.z - p.z), foge = (this.ball.vx - p.vx) * (this.ball.x - p.x) + (this.ball.vz - p.vz) * (this.ball.z - p.z) > 0.3;
      // (Quem joga e acabou de adiantá-la bate já, de perna esticada: esperando, ela só ficava mais longe.)
      const estica = foge && p.gModo && dB <= PLAYER.touchReach;
      if (!naMao(p) && ((q.t > -q.wmax && dB > 0.8 && !estica) || (dB > PLAYER.touchReach && !this.deadBall))) {
        // (Bola que está indo embora não volta: desfaz já, em vez de ficar com a perna no ar.)
        if (dB > PLAYER.touchReach && (foge || q.t <= -(q.wmax + PLAYER.kickReachGiveUp))) { this.desarma(p); if (p.hum) guardaDeNovo(p.hum, p, q, this.tick); continue; }
        p.kickWind += dt; p.kickDur += dt; p.kickT += dt;
        continue;
      }
      p.kick = null;
      // Chute parado: fica no lugar durante a maior parte da continuação.
      if (q.still) p.kickLock = (p.kickDur - p.kickWind) * PLAYER.kickStillLock;
      this.crossAim = null; // só o cruzamento (no plan abaixo) marca o ponto de chegada
      const pen = this.deadBall === 'penalty';
      const v = q.plan(this.ball.x, this.ball.z);
      if (this.crossAim) q.mate = this.players[this.crossAim.id]; // no cruzamento, quem chega melhor agora
      if (q.hold) {
        // O alvo do passe do humano é refeito até o contato (a força muda o alvo).
        q.mate = q.hold.mate || null;
        if (q.hold.tag) q.tag = q.hold.tag;
        p.kickVariant = q.hold.variant || '';
        if (!SHOTS.has(q.kind)) p.kickPower = clamp((Math.hypot(v[0], v[1], v[2]) - 8) / 22, 0, 1);
      }
      // Passe rasteiro na corrida: sai mais rápido que quem o deu (o toque curto para a
      // frente, no pique, ia mais devagar que ele, que o atropelava).
      if ((q.kind === 'pass' || q.kind === 'through') && !this.deadBall) {
        const h = Math.hypot(v[0], v[2]) || 1, min = (p.vx * v[0] + p.vz * v[2]) / h + PLAYER.passOverRun;
        if (h < min) { v[0] *= min / h; v[2] *= min / h; }
      }
      if (!pen && q.kind !== 'throw') this.kickUnderPressure(p, q, v);
      if (this.deadBall === 'corner') { // o erro de execução não passa do teto do escanteio
        const s = Math.hypot(v[0], v[1], v[2]), k = PLAYER.spCornerVMax / s;
        if (k < 1) { v[0] *= k; v[1] *= k; v[2] *= k; }
      }
      this.kick(p, v[0], v[1], v[2], v[3] || 0);
      this.ball.topSpin = v[4] || 0; // giro para a frente (+) ou para trás (-): muda o quique
      bateu(this, p, q, v); // o que o corpo faz depois (after.js)
      if (pen) this.penaltyDive(1 - p.team);
      if (this.crossAim && q.mate) q.mate = this.quemAtaca(p, q.mate);
      if (q.mate) this.afterPass(p, q.mate, q);
      if (SHOTS.has(q.kind)) {
        this.events.push({ type: 'shot', team: p.team, id: p.id, style: q.kind });
        this.lastShot = q.kind; this.lastHow = 'foot'; this.tiroAte = this.time + 0.8;
        // Quem chutou não alcança o próprio chute (a cavadinha, longa, passava pela cabeça dele).
        this.noPickupT = q.kind === 'chip' ? 1.8 : 0.8;
      }
      if (q.kind === 'throw') {
        this.lastHow = 'throw';
        this.noPickupT = 0.6; // quem cobrou o lateral não pode tocar de novo logo
        this.events.push({ type: 'throwIn', team: p.team, id: p.id, to: q.mate ? q.mate.id : -1, speed: Math.hypot(v[0], v[1], v[2]) });
      }
      if (q.tag) this.events.push({ type: q.tag, team: p.team, id: p.id, to: q.mate ? q.mate.id : -1, variant: p.kickVariant || undefined });
    }
  },

  // O erro que entra num passe ou chute já mirado. O do pé de quem bate, sempre: o craque
  // põe a bola onde quer, o zagueiro duro abre um ou dois graus (PE_TORTO; o do chute e o do
  // cruzamento já estão na mira). E o da situação (execution.js): marcador em cima, corpo
  // torto, pé ruim, cansaço e bater de primeira.
  kickUnderPressure(p, q, v) {
    const shot = SHOTS.has(q.kind), pe = !shot && q.tag !== 'cross' && (!this.deadBall || this.deadBall === 'goalkick') ? PE_TORTO[q.kind] : 0;
    if (pe) {
      const nota = this.attr(p, p.role === 'GK' && q.kind === 'lob' ? 'kicking' : 'passing'), falta = 1 - (q.kind === 'through' ? 0.5 * (nota + this.attr(p, 'vision')) : nota), k = falta * falta;
      const a = gauss(this.rng) * pe * k, f = 1 + gauss(this.rng) * PE_TORTO.forca * k, c = Math.cos(a) * f, s = Math.sin(a) * f, x = v[0];
      v[0] = x * c - v[2] * s; v[2] = x * s + v[2] * c; if (v[1] > 0.5) v[1] *= f;
    }
    const ctx = {
      extraOnly: true,
      pressure: pressureOn(this.players, p),
      balance: balanceOf(p, p.kickAng),
      weak: !!p.kickWeak,
      firstTime: this.time - (this.ownSince || 0) < 0.2,
      ballSpeed: q.vem || 10,
      gesto: p.kickFam ? FAMILIAS[p.kickFam].erro : 1,
    };
    const e = kickError(p, q.tag === 'cross' ? 'cross' : q.kind, ctx, this.rng);
    if (e.angle === 0 && e.power === 1) return;
    // No chute a mira já tem erro próprio (força, distância): a situação entra
    // com peso menor, senão quase nada acerta o gol de dentro da área cheia.
    if (shot) { e.angle *= 0.3; e.lift *= 0.25; e.power = 1 + (e.power - 1) * 0.5; }
    // Cruzamento: uma bola um pouco mais forte já passa por cima da área inteira.
    if (q.tag === 'cross') { e.angle *= 0.7; e.power = 1 + clamp((e.power - 1) * 0.4, -0.08, 0.08); }
    const c = Math.cos(e.angle), s = Math.sin(e.angle);
    const vx = (v[0] * c - v[2] * s) * e.power, vz = (v[0] * s + v[2] * c) * e.power;
    v[0] = vx; v[2] = vz;
    // Bola que já sai do chão sobe um pouco mais; passe rasteiro continua rasteiro.
    if (v[1] > 0.5) v[1] = v[1] * e.power + Math.hypot(vx, vz) * Math.tan(e.lift) * (shot ? 1 : 0.4);
    if (e.difficulty > 2.2) this.events.push({ type: 'hardKick', team: p.team, id: p.id, kind: q.kind, difficulty: e.difficulty });
  },

  kick(p, vx, vy, vz, spinY = 0) {
    const b = this.ball;
    // Marca quem estava impedido no momento do toque (não vale em lateral,
    // escanteio e tiro de meta).
    const dead = this.deadBall;
    this.deadBall = null;
    this.offside = null;
    if (dead !== 'throwin' && dead !== 'corner' && dead !== 'goalkick') {
      const dir = attackDir(p.team), line = this.offsideLineFor(p.team);
      for (const m of this.players) {
        if (m.team !== p.team || m === p || m.x * dir <= line + 0.3) continue;
        (this.offside ||= new Set()).add(m.id);
      }
      this.offsideTeam = p.team;
    }
    this.owner = null;
    for (const m of this.players) m.wall = false; // cobrança saiu: a barreira se desfaz
    if (this.endSetPiece) this.endSetPiece();
    // A bola sai exatamente de onde está, sem nunca ser reposicionada: mover a
    // bola aqui era o que a fazia "teletransportar" na hora do chute. O goleiro
    // solta das mãos, na altura em que a segura.
    // (Bola no ar é batida de onde está, de primeira.)
    b.vx = vx; b.vy = vy; b.vz = vz; b.spinY = spinY;
    p.gkCatchFly = 0; p.gkDrop = false;
    this.noPickupId = p.id; this.noPickupT = 0.3;
    this.lastTouch = p; this.passTarget = null; this.lastHow = 'foot'; this.lastShot = null; this.tiroAte = 0;
    this.kickSeq = (this.kickSeq || 0) + 1; // o goleiro reage de novo a cada contato
    this.kickTick = this.tick; // neste passo ninguém mais toca nela (checkPickup)
    if (this.rua) this.saiuDoPe(p);
  },

  // Curva natural do pé: bola batida com a parte de dentro do pé direito gira e
  // abre para a esquerda de quem chuta; com o esquerdo, para a direita. amount é
  // o giro em rad/s (cerca de 20 é uma curva leve, 40 uma bola bem "enroscada").
  // Segurando o modificador de colocado ao lançar ou cruzar, o humano carrega no efeito.
  curlOf(p, amount, more = 0) {
    const human = p.hum && p.hum.input.finesseHeld;
    return (p.kickFoot === 1 ? -1 : 1) * (human ? amount + more : amount);
  },

  // Bola alta com efeito faz curva no ar: para ela cair onde foi mirada, sai
  // apontada um pouco para o lado contrário. T: tempo de voo. Devolve [ux, uz].
  aimWithCurl(ux, uz, spin, T) {
    // 0,32 em vez de 0,5 (o valor de uma curva constante): o efeito vai morrendo
    // no voo, então a bola curva menos no fim do que no começo.
    const a = -0.32 * BALL.magnus * spin * T * (1 - 0.15 * Math.min(T, 2));
    const c = Math.cos(a), s = Math.sin(a);
    return [ux * c - uz * s, ux * s + uz * c];
  },

  // ---------- força do passe ----------

  // Velocidade com que o passe rasteiro normal chega a d metros (pasArrive). A saída vem
  // da física (rollFor), então a bola chega com isso a qualquer distância.
  passArrive(d) {
    const T = QUADRA ? PLAYER.pasArriveQuadra : PLAYER.pasArrive;
    if (d <= T[0][0]) return T[0][1];
    for (let i = 1; i < T.length; i++) if (d <= T[i][0]) return lerp(T[i - 1][1], T[i][1], (d - T[i - 1][0]) / (T[i][0] - T[i - 1][0]));
    return T[T.length - 1][1];
  },

  // Quanto do embalo de agora mate ainda anda até uma bola que chega em t s (s): na corrida,
  // o caminho todo; só se ajeitando, o que ele leva para parar.
  avancoDe(mate, t) {
    const k = mate.runT > 0 ? 1 : smoothstep(PLAYER.pasRun[0], PLAYER.pasRun[1], mate.speed);
    return lerp(Math.min(t * 0.8, PLAYER.pasStop), t * 0.95, k);
  },

  // Saída rasteira para a bola andar d metros e chegar lá a va m/s (va = 0:
  // para ali), com o efeito E (passes.js). Usa a própria física (grama, arrasto do ar e
  // curva). Devolve { v, t, vira }: velocidade, tempo e quanto o rumo sai ao lado do alvo
  // para a curva acabar nele (rad).
  rollFor(d, va, E = RETO) {
    const g = this.ghost, y0 = Math.max(BALL.radius, this.ball.y);
    let v = Math.sqrt(va * va + 2 * 3.2 * d), t = 0, vira = 0;
    for (let it = 0; it < 5; it++) {
      g.x = 0; g.y = y0; g.z = 0; g.vx = v * Math.cos(vira); g.vy = E.sobe; g.vz = v * Math.sin(vira);
      g.spinY = E.giro; g.topSpin = E.top; g.decel = BALL.rollDecel;
      let ax = 0, az = 0;
      t = 0;
      while (g.x < d && g.vx > 0.05 && t < 8) { ax = g.x; az = g.z; const vy = g.vy; g.step(DT); if (vy < -1 && g.vy > 0) onBounce(g, null); t += DT; }
      const chegou = g.x >= d, s = Math.hypot(g.vx, g.vz);
      const lado = Math.atan2(chegou ? az + (g.z - az) * (d - ax) / Math.max(1e-6, g.x - ax) : g.z, Math.min(d, g.x));
      // Não chegou: o que faltou, como velocidade negativa.
      const got = chegou ? s : -Math.sqrt(2 * BALL.rollDecel * (d - g.x));
      if (Math.abs(got - va) < 0.1 && Math.abs(lado) < 0.002) break;
      vira -= lado;
      v = Math.sqrt(Math.max(1, v * v + va * va - Math.sign(got) * got * got));
    }
    return { v, t, vira };
  },

  // A bola sai para (dx, dz) como rollFor mandou, com o efeito E e o erro de mira err (rad).
  // Devolve [vx, vy, vz, efeito, giro para a frente]; em t, o tempo até lá.
  sai(dx, dz, r, E, err) {
    const d = Math.hypot(dx, dz) || 1, c = Math.cos(err + r.vira), s = Math.sin(err + r.vira), v = [(dx * c - dz * s) / d * r.v, E.sobe, (dx * s + dz * c) / d * r.v, E.giro, E.top];
    v.t = r.t;
    return v;
  },

  // Onde a última mira apontou: é por ela que passes.js sabe rumo e distância.
  mirou(x, z) { this.miraX = x; this.miraZ = z; },

  // Tempo aproximado de um passe rasteiro (sem simular): para escolher pontos.
  rollTime(d, va) {
    const v0 = Math.sqrt(va * va + 2 * 3.4 * d);
    return 2 * d / (v0 + va);
  },

  // Passe rasteiro até o companheiro: mira onde ele vai estar quando a bola
  // chegar (três voltas bastam) e dosa a força para chegar a arrive(d) m/s.
  groundTo(p, mate, ox, oz, arrive, err = 0) {
    const E = efeitoDe(p);
    let tx = mate.x, tz = mate.z, r = null;
    for (let i = 0; i < 3; i++) {
      const d = Math.hypot(tx - ox, tz - oz) || 1;
      r = this.rollFor(d, arrive(d), E);
      if (i < 2) { const T = this.avancoDe(mate, r.t); tx = mate.x + mate.vx * T; tz = mate.z + mate.vz * T; }
    }
    const M = this.inPitch(tx, tz, 0.6); // (quem corre rente à linha não a leva para fora)
    if (M.x !== tx || M.z !== tz) { tx = M.x; tz = M.z; r = this.rollFor(Math.hypot(tx - ox, tz - oz) || 1, arrive(Math.hypot(tx - ox, tz - oz)), E); }
    this.mirou(tx, tz);
    return this.sai(tx - ox, tz - oz, r, E, err);
  },

  // Passe rasteiro para um ponto do campo (mira livre, profundidade).
  groundToPoint(p, ox, oz, tx, tz, va, err = 0) {
    const E = efeitoDe(p);
    this.mirou(tx, tz);
    return this.sai(tx - ox, tz - oz, this.rollFor(Math.hypot(tx - ox, tz - oz) || 1, va, E), E, err);
  },

  // Ponto dentro do campo (a bola não é mirada para fora).
  inPitch(x, z, m = 1.5) {
    return { x: clamp(x, -HL + m, HL - m), z: clamp(z, -HW + m, HW - m) };
  },

  // Companheiro que chega primeiro no ponto: é quem recebe a bola mirada no
  // espaço (o humano passa a controlá-lo e ele corre sozinho para a bola).
  reacher(p, x, z, tBall) {
    let best = null, bt = Infinity;
    for (const m of this.players) {
      if (m.team !== p.team || m === p || m.sentOff || m.role === 'GK') continue;
      const t = tempoAte(m, x, z, this.topSpeedOf(m) * 0.95) + 0.1;
      if (t < bt) { bt = t; best = m; }
    }
    return best && bt < tBall + 1.2 ? best : null;
  },

  // ---------- escolha do alvo ----------

  // pref: distância preferida (m). Toque curto prefere o mais perto na direção;
  // segurando, o mais longe. Sem pref, só a direção e um pouco a distância.
  // Manda o ângulo: o passe vai em quem está na mira, e a distância só desempata quem está
  // quase na mesma linha. (Pelo cosseno, que quase não muda até 20 graus, um a 5 m fora da
  // mira ganhava do que estava nela: só 57% dos passes iam em quem se apontava.)
  // (Daqui até os lançamentos as distâncias são as do campo grande; na quadra, ALCANCE encolhe todas.)
  pickPassTarget(p, dx, dz, minDist, maxDist, pref = -1) {
    const oito = Math.atan2(dz, dx) / (Math.PI / 4), solta = PLAYER.pasAimSlack[Math.abs(oito - Math.round(oito)) < 1e-4 ? 1 : 0]; // (no teclado, só oito direções)
    let best = null, bs = -Infinity;
    for (const m of this.players) {
      if (m.team !== p.team || m === p || m.sentOff) continue;
      const tx = m.x - p.x, tz = m.z - p.z, l = Math.hypot(tx, tz), d = l / ALCANCE;
      if (d < minDist || d > maxDist) continue;
      const cos = (tx * dx + tz * dz) / l;
      if (cos < 0.55) continue;
      // Linha de passe com marcador em cima perde pontos.
      let s = -Math.max(0, Math.acos(Math.min(1, cos)) - solta) * PLAYER.pasAimWeight - (pref < 0 ? d / maxDist * 0.5 : 0) - (m.role === 'GK' ? 0.5 : 0);
      if (m.runT > 0 && m.runKind === 'tabela') s += 1.1; // tocou e correu: quer de volta
      if (pref >= 0) s -= Math.abs(d - pref) * PLAYER.pasPrefWeight;
      for (const q of this.players) {
        if (q.team !== p.team && distPointSeg(q.x, q.z, p.x, p.z, m.x, m.z) < 1.2) { s -= 0.35; break; }
      }
      if (s > bs) { bs = s; best = m; }
    }
    return best;
  },

  // Distância preferida do alvo pela força (0 a 1).
  prefDist(power) { return lerp(PLAYER.pasPrefNear, PLAYER.pasPrefFar, power); },

  // Erro de mira do passe (rad) pelo nível da IA; o de quem joga é o direcional. (O da nota de
  // passe entra no contato: kickUnderPressure.)
  passError(p) {
    const human = !!p.hum;
    const s = human ? 0 : this.levelOf(p.team).passErr;
    return s > 0 ? (this.rng() - 0.5) * 2 * s : 0;
  },

  // ---------- comandos simples (IA e testes) ----------

  pass(p, dx, dz) {
    const mate = this.pickPassTarget(p, dx, dz, 3, 45, PLAYER.pasPrefNear);
    if (mate) { this.passTo(p, mate); return; }
    if (this.throwInBy(p)) { this.throwToPoint(p, p.x + dx * 12, p.z + dz * 12); return; }
    const L = PLAYER.pasFreeMin * 1.5 * ALCANCE, P = this.inPitch(p.x + dx * L, p.z + dz * L);
    this.queueKick(p, 'pass', (ox, oz) => this.groundToPoint(p, ox, oz, P.x, P.z, PLAYER.pasFreeArrive));
  },

  // opt: { power (0 a 1), driven (forte rasteiro) }.
  passTo(p, mate, opt = {}) {
    if (this.throwInBy(p)) { this.throwTo(p, mate); return; }
    const err = this.passError(p), pw = opt.power || 0, drv = !!opt.driven;
    this.queueKick(p, 'pass', (ox, oz) => this.groundTo(p, mate, ox, oz, this.arriveFn(pw, drv), err), mate, { driven: drv });
  },

  // Velocidade de chegada pela força e pelo tipo (forte rasteiro chega mais tenso).
  arriveFn(power, driven) {
    const extra = power * PLAYER.pasHoldExtra;
    if (driven) return (d) => Math.max(PLAYER.pasDrivenMin, this.passArrive(d) + PLAYER.pasDriven) + extra;
    return (d) => this.passArrive(d) + extra;
  },

  // Passe em profundidade: a bola vai no espaço à frente do companheiro.
  through(p, dx, dz) {
    const pick = this.pickThrough(p, dx, dz, 0);
    if (pick) { this.throughTo(p, pick.mate); return; }
    // Sem ninguém para correr: passe ao pé de quem está na direção (não às cegas).
    const mate = this.pickPassTarget(p, dx, dz, 3, 45, PLAYER.pasPrefNear);
    if (mate) { this.passTo(p, mate); return; }
    this.pass(p, dx, dz);
  },

  // Ponto do passe em profundidade para o companheiro: na corrida dele (ou para
  // o gol), longe o bastante para ele chegar junto com a bola e antes do
  // adversário mais rápido (cada um do embalo em que está: quem corre para o lado
  // errado demora mais). Desconta quem está na linha do passe. Devolve
  // { x, z, margin } (margin: segundos de vantagem sobre o adversário).
  throughPoint(p, mate, ox, oz, power = 0, va = PLAYER.pasThroughArrive) {
    const dir = attackDir(p.team), gx = dir * HL;
    const ms = Math.hypot(mate.vx, mate.vz);
    const cands = [];
    if (ms > 2 && mate.vx * dir > -0.3 * ms) cands.push([mate.vx / ms, mate.vz / ms]);
    cands.push([dir, 0]);
    { const ax = gx - mate.x, az = -mate.z * 0.6, l = Math.hypot(ax, az) || 1; cands.push([ax / l, az / l]); }
    const lmax = PLAYER.pasThroughLeadMax * (0.55 + 0.45 * power) * ALCANCE;
    const sp = 0.92 * PLAYER.sprintSpeed * this.nota(mate, 'pique');
    let best = null;
    for (const [ux, uz] of cands) {
      let L = (5 + 6 * power) * ALCANCE, P = null, Tm = 0;
      for (let it = 0; it < 3; it++) {
        P = this.throughClamp(mate.x + ux * L, mate.z + uz * L, dir);
        const Tb = this.rollTime(Math.hypot(P.x - ox, P.z - oz), va);
        Tm = 0.1 + tempoAte(mate, P.x, P.z, sp);
        L = clamp(L + (Tb - Tm) * sp * 0.8, 2 * ALCANCE, lmax);
      }
      P = this.throughClamp(mate.x + ux * L, mate.z + uz * L, dir);
      Tm = 0.1 + tempoAte(mate, P.x, P.z, sp);
      let opp = Infinity;
      for (const q of this.players) {
        if (q.team === p.team || q.sentOff) continue;
        opp = Math.min(opp, tempoAte(q, P.x, P.z, q.role === 'GK' ? 6.8 : 7.5 * this.nota(q, 'pique')) + 0.15);
        // Adversário em cima do caminho da bola corta o passe.
        if (q.role !== 'GK' && distPointSeg(q.x, q.z, ox, oz, P.x, P.z) < 1.1) opp = Math.min(opp, Tm - 0.6);
      }
      const margin = opp - Tm;
      const s = Math.min(margin, 1.5) + (P.x - mate.x) * dir * 0.03;
      if (!best || s > best.s) best = { x: P.x, z: P.z, margin, s };
    }
    return best;
  },

  // A bola em profundidade não entra na pequena área (é do goleiro) nem sai do campo.
  throughClamp(x, z, dir) {
    const lim = HL - SIX - 1;
    return { x: dir > 0 ? Math.min(x, lim) : Math.max(x, -lim), z: clamp(z, -HW + 1.5, HW - 1.5) };
  },

  // Quem recebe o passe em profundidade: na direção, em condição de jogo, com
  // vantagem sobre a defesa. null se ninguém serve (aí o passe vai ao pé).
  pickThrough(p, dx, dz, power = 0, va = PLAYER.pasThroughArrive) {
    const dir = attackDir(p.team), line = this.offLine ? this.offLine[p.team] : 0;
    const pref = lerp(10, 32, power);
    let best = null;
    for (const m of this.players) {
      if (m.team !== p.team || m === p || m.role === 'GK' || m.sentOff) continue;
      const tx = m.x - p.x, tz = m.z - p.z, l = Math.hypot(tx, tz), d = l / ALCANCE;
      if (d < 5 || d > 50) continue;
      const cos = (tx * dx + tz * dz) / l;
      if (cos < 0.35) continue;
      if (m.x * dir > line + 0.3) continue; // impedido agora: não serve
      const pt = this.throughPoint(p, m, p.x, p.z, power, va);
      if (!pt) continue;
      const s = cos * 2 + clamp(pt.margin, -1, 1.5) * 0.8 + (pt.x - p.x) * dir * 0.02 - Math.abs(d - pref) * 0.02 + (m.runKind === 'tabela' ? 0.7 : 0);
      if (!best || s > best.s) best = { mate: m, pt, s };
    }
    return best && best.pt.margin > -0.6 ? best : null;
  },

  throughTo(p, best, opt = {}) {
    if (this.throwInBy(p)) { this.throwTo(p, best); return; }
    const va = opt.driven ? PLAYER.pasThroughDriven : PLAYER.pasThroughArrive, pw = opt.power || 0;
    this.queueKick(p, 'through', (ox, oz) => {
      const pt = this.throughPoint(p, best, ox, oz, pw, va);
      return this.groundToPoint(p, ox, oz, pt.x, pt.z, va);
    }, best, { driven: !!opt.driven });
    if (p.kick && p.kick.mate === best && !p.kick.tag) p.kick.tag = 'throughball';
  },

  lob(p, dx, dz) {
    // Da ponta para a área, o lançamento vira cruzamento (chega na cabeça).
    const box = this.posicaoDeCruzar(p) ? this.pickPassTarget(p, dx, dz, 6, 45) : null;
    if (box && this.inAttackBox(box)) { this.crossTo(p, box); return; }
    const mate = this.pickPassTarget(p, dx, dz, 12, 55);
    if (mate) this.lobTo(p, mate);
    else if (this.throwInBy(p)) this.throwToPoint(p, p.x + dx * 20, p.z + dz * 20);
    else {
      const P = this.inPitch(p.x + dx * 25 * ALCANCE, p.z + dz * 25 * ALCANCE);
      this.queueKick(p, 'lob', (ox, oz) => this.lobToPoint(p, ox, oz, P.x, P.z, PLAYER.pasLobElev));
    }
  },

  lobTo(p, mate) {
    if (this.throwInBy(p)) { this.throwTo(p, mate); return; }
    const alt = this.alturaDoLance(mate);
    this.queueKick(p, 'lob', (ox, oz) => this.lobToPoint(p, ox, oz, mate.x + mate.vx * 0.8, mate.z + mate.vz * 0.8, PLAYER.pasLobElev, alt), mate);
  },

  // A que altura (m) o lançamento chega a mate: livre, no peito, na coxa ou no pé; com alguém em cima, no pé.
  alturaDoLance(mate) {
    for (const q of this.players) if (q.team !== mate.team && !q.sentOff && Math.hypot(q.x - mate.x, q.z - mate.z) < 4) return 0;
    return PLAYER.pasLobAlt[Math.floor(this.rng() * PLAYER.pasLobAlt.length)];
  },

  // Lançamento com efeito: curva no ar e, por girar para trás, morde ao cair.
  // A saída é resolvida pela própria física (arrasto e curva): antes a conta
  // ignorava o ar e o lançamento caía uns 5 metros antes do companheiro.
  // (alt: a que altura ela passa pelo ponto; cai um pouco depois dele.)
  lobToPoint(p, ox, oz, tx, tz, elev, alt = 0) {
    const dx = tx - ox, dz = tz - oz, l = Math.hypot(dx, dz), d = Math.max(8 * ALCANCE, l + alt / Math.tan((elev + 6) * Math.PI / 180)), F = FAMILIAS[p.kickFam], baixa = elev < 25;
    this.mirou(tx, tz);
    const v = this.solveLob(ox, oz, dx / (l || 1), dz / (l || 1), d, elev, this.curlOf(p, F ? -F.giro : baixa ? 16 : 26, 16));
    v[4] = F ? F.top : baixa ? -4 : -8;
    return v;
  },

  // Por cima da defesa: cai uns metros antes do ponto e quica para o corredor.
  porCima(p, ox, oz, tx, tz) {
    const dx = tx - ox, dz = tz - oz, d = Math.hypot(dx, dz) || 1, F = FAMILIAS[p.kickFam];
    this.mirou(tx, tz);
    const v = this.solveLob(ox, oz, dx / d, dz / d, Math.max(8 * ALCANCE, d - 3 * ALCANCE), 38, F ? efeitoDe(p).giro : 0);
    v[4] = F ? F.top : -6;
    return v;
  },

  // (q: o chute que saiu; numa cabeçada não há.)
  afterPass(p, mate, q = null) {
    this.passTarget = mate;
    for (const u of this.hum[1 - p.team]) u.autoSwitchPending = true; // passe do adversário: reavalia quem defende
    if (this.rua) { this.tocou(p, mate, q); this.takeControl(mate); return; }
    // Tabela (tabela.js): o humano pede com LB no passe; o meia ou atacante da IA, de vez em quando.
    const dir = attackDir(p.team), rx = p.x * dir;
    if (q && q.kind === 'pass' && (q.hold ? q.hold.loft : (p.role === 'MF' || p.role === 'FW') && rx > -15 && rx < HL - 12
      && p.runCd <= 0 && (mate.x - p.x) * dir > -3 && this.rng() < AI_PLAY.tabRate)) comecaTabela(this, p, mate, !!q.hold);
    this.takeControl(mate);
  },

  // ---------- passe do humano pela duração do botão ----------

  // Força (0 a 1) pelo tempo segurado: o toque curto vale 0 (passe automático).
  holdPower(t) { return clamp((t - PLAYER.pasTapTime) / PLAYER.pasChargeTime, 0, 1); },

  // h: { btn: 'pass'|'through'|'lob', kind, t, on, power, dx, dz, aimed, free,
  //      driven, loft, err, mate, point, tag, variant }. Arma na hora.
  queueHumanKick(p, h) {
    if (this.throwInBy(p)) h.kind = 'throw'; // lateral: qualquer botão de passe arremessa
    h.err = this.passError(p); h.cerr = this.crossError(p, true);
    const plan = (ox, oz) => this.humanPlan(p, h, ox, oz);
    this.queueKick(p, h.kind, plan, null, h);
    if (p.kick && p.kick.plan === plan) { p.kick.hold = h; p.kick.mate = h.mate; if (h.tag === 'cross' && !this.deadBall) atacaArea(this, p.team); }
  },

  // O mesmo, de primeira, com a bola ainda a caminho. true: armou.
  humanFirstTime(p, h) {
    h.on = false; h.err = this.passError(p); h.cerr = 0;
    if (this.armaPrimeira(p, h.kind, (ox, oz) => this.humanPlan(p, h, ox, oz), null, h) !== 'armou') return false;
    p.kick.hold = h; p.kick.mate = h.mate;
    return true;
  },

  // Prévia a cada passo enquanto o botão está segurado: refaz alvo e rumo (o
  // marcador do receptor acompanha a força). O ponto do cruzamento só vale no contato.
  previewHumanKick(p) {
    const q = p.kick, h = q.hold, ca = this.crossAim;
    h.previa = true;
    const v = this.humanPlan(p, h, this.ball.x, this.ball.z);
    h.previa = false; this.crossAim = ca;
    q.dir = Math.atan2(v[2], v[0]); q.mate = h.mate;
    p.kickPower = clamp((Math.hypot(v[0], v[1], v[2]) - 8) / 22, 0, 1);
  },

  // Mira do passe do humano (chamada no armar, na prévia e no contato).
  humanPlan(p, h, ox, oz) {
    const pw = h.power, dx = h.dx, dz = h.dz, dir = attackDir(p.team);
    h.mate = null; h.point = null; h.tag = null; h.variant = h.free ? 'free' : '';
    if (h.kind === 'throw') return this.humanThrow(p, h, ox, oz);
    if (h.kind === 'pass') {
      const mate = h.free ? null : this.pickPassTarget(p, dx, dz, 3, 45, this.prefDist(pw));
      const M = PAREDE && !h.free ? this.miraNaParede(p, dx, dz, mate) : null;
      if (M) { h.mate = M.mate; h.point = M.muro; h.variant = 'parede'; return this.planoDaParede(p, M.mate, ox, oz, M.muro, h.err); }
      if (mate) {
        h.mate = mate;
        if (h.driven) {
          h.variant = 'driven';
          // Forte rasteiro da ponta para a área: cruzamento rasteiro, para quem chega antes de todos.
          if (this.posicaoDeCruzar(p) && this.inAttackBox(mate)) {
            h.tag = 'cross'; h.variant = 'low';
            const A = this.alvoRasteiro(p, ox, oz, { power: pw, dx, dz, aimed: h.aimed, falta: p.kick ? p.kick.t : 0 });
            if (A) { h.mate = A.mate; return this.groundToPoint(p, ox, oz, A.x, A.z, this.arriveFn(pw, true)(A.d), h.err); }
          }
        }
        return this.groundTo(p, mate, ox, oz, this.arriveFn(pw, h.driven), h.err);
      }
      const L = lerp(PLAYER.pasFreeMin, PLAYER.pasFreeMax, pw) * ALCANCE;
      const P = PAREDE ? { x: ox + dx * L, z: oz + dz * L } : this.inPitch(ox + dx * L, oz + dz * L); // (na parede ela bate e volta)
      const v = this.groundToPoint(p, ox, oz, P.x, P.z, PLAYER.pasFreeArrive + (h.driven ? 6 : 0), h.err);
      h.point = this.inPitch(P.x, P.z, 0.3); h.variant = 'free'; h.mate = this.reacher(p, h.point.x, h.point.z, v.t);
      return v;
    }
    if (h.kind === 'through') {
      const va = h.driven ? PLAYER.pasThroughDriven : PLAYER.pasThroughArrive;
      h.alto = h.loft;
      const pick = h.free ? null : this.pickThrough(p, dx, dz, pw, va);
      if (pick) {
        h.mate = pick.mate; h.tag = 'throughball';
        const pt = this.throughPoint(p, pick.mate, ox, oz, pw, va);
        h.point = { x: pt.x, z: pt.z };
        if (h.loft) {
          // Por cima da defesa: cai uns metros antes do ponto e quica para o corredor.
          h.variant = 'lofted';
          return this.porCima(p, ox, oz, pt.x, pt.z);
        }
        h.variant = h.driven ? 'driven' : '';
        return this.groundToPoint(p, ox, oz, pt.x, pt.z, va, h.err);
      }
      // Ninguém para correr: passe ao pé de quem está na direção (perto não dá para cavar).
      const mate = h.free ? null : this.pickPassTarget(p, dx, dz, 3, 45, this.prefDist(pw));
      if (mate) {
        h.mate = mate; h.alto = h.loft && Math.hypot(mate.x - ox, mate.z - oz) > 9 * ALCANCE;
        if (!h.alto) return this.groundTo(p, mate, ox, oz, this.arriveFn(pw, h.driven), h.err);
        h.variant = 'lofted';
        return this.porCima(p, ox, oz, mate.x + mate.vx * 0.8, mate.z + mate.vz * 0.8);
      }
      const L = lerp(14, 40, pw) * ALCANCE;
      const P = this.inPitch(ox + dx * L, oz + dz * L);
      if (h.loft) {
        h.point = P; h.variant = 'lofted';
        h.mate = this.reacher(p, P.x, P.z, Math.hypot(P.x - ox, P.z - oz) / 14 + 0.8);
        return this.porCima(p, ox, oz, P.x, P.z);
      }
      const v = this.groundToPoint(p, ox, oz, P.x, P.z, va, h.err);
      h.point = P; h.variant = 'free'; h.mate = this.reacher(p, P.x, P.z, v.t);
      return v;
    }
    // Lançamento (e cruzamento, da ponta ou do escanteio).
    const corner = this.deadBall === 'corner', tipo = h.loft ? 'near' : 'high';
    if ((corner || this.posicaoDeCruzar(p)) && !h.free && !(corner && h.aimed)) {
      const R = this.cruza(p, ox, oz, { tipo, power: pw, dx, dz, aimed: h.aimed, falta: p.kick ? p.kick.t : 0 }, h.cerr, h.previa);
      if (R) { h.mate = R.A.mate; h.tag = 'cross'; h.variant = R.tipo; return R.v; }
    }
    if (corner) {
      // Escanteio mirado: o ponto da área na direção, à distância da força.
      const L = lerp(12, 42, pw);
      const P = this.inPitch(ox + dx * L, oz + dz * L, 0.5);
      h.point = P; h.tag = 'cross'; h.variant = tipo;
      h.mate = this.reacher(p, P.x, P.z, 1.6);
      return this.crossPlan(p, ox, oz, P.x, P.z, tipo, 1, h.mate ? h.mate.id : -1, h.cerr);
    }
    const elev = h.loft ? PLAYER.pasLobElevLow : PLAYER.pasLobElev;
    const mate = h.free ? null : this.pickPassTarget(p, dx, dz, 12, 55, lerp(16, 42, pw));
    if (mate) {
      if (h.mate !== mate || h.alt === undefined) h.alt = this.alturaDoLance(mate);
      h.mate = mate; h.variant = h.loft ? 'low' : '';
      return this.lobToPoint(p, ox, oz, mate.x + mate.vx * 0.8, mate.z + mate.vz * 0.8, elev, h.alt);
    }
    const L = lerp(PLAYER.pasLobFreeMin, PLAYER.pasLobFreeMax, pw) * ALCANCE;
    const P = this.inPitch(ox + dx * L, oz + dz * L);
    h.point = P; h.variant = 'free';
    h.mate = this.reacher(p, P.x, P.z, L / 15 + 0.6);
    return this.lobToPoint(p, ox, oz, P.x, P.z, elev);
  },

  // ---------- lateral com as mãos ----------

  // Quem está para cobrar o lateral (bola parada, nas mãos dele).
  throwInBy(p) { return this.deadBall === 'throwin' && this.owner === p && p.role !== 'GK'; },

  // Alcance do arremesso (força conta um pouco).
  throwRange(p) { return PLAYER.spThrowMax * (0.88 + 0.24 * this.attr(p, 'strength')); },

  // Arremesso: sai das mãos, de cima da cabeça, num arco que cai no ponto.
  throwPlan(ox, oz, tx, tz, range) {
    const dx = tx - ox, dz = tz - oz, d = Math.hypot(dx, dz) || 1;
    const r = clamp(d - 0.5, PLAYER.spThrowMin, range);
    const v = this.solveLob(ox, oz, dx / d, dz / d, r, PLAYER.spThrowElev, 0);
    v[4] = 0;
    return v;
  },

  throwTo(p, mate) {
    const R = this.throwRange(p);
    this.queueKick(p, 'throw', (ox, oz) => this.throwPlan(ox, oz, mate.x + mate.vx * 0.6, mate.z + mate.vz * 0.6, R), mate);
  },

  throwToPoint(p, x, z) {
    const R = this.throwRange(p), P = this.inPitch(x, z);
    this.queueKick(p, 'throw', (ox, oz) => this.throwPlan(ox, oz, P.x, P.z, R));
  },

  // Lateral do humano: passe = no pé de quem está na direção; lançamento = longo;
  // mira livre (LT) ou ninguém na direção = no espaço, à distância da força.
  humanThrow(p, h, ox, oz) {
    const R = this.throwRange(p);
    h.variant = 'throw';
    const pw = h.btn === 'lob' ? Math.max(0.6, h.power) : h.power;
    const mate = h.free ? null : this.pickPassTarget(p, h.dx, h.dz, 3, R, lerp(6, R, pw));
    if (mate) { h.mate = mate; return this.throwPlan(ox, oz, mate.x + mate.vx * 0.6, mate.z + mate.vz * 0.6, R); }
    const L = lerp(PLAYER.spThrowMin + 2, R, pw);
    const P = this.inPitch(ox + h.dx * L, oz + h.dz * L);
    h.point = P; h.mate = this.reacher(p, P.x, P.z, L / 12 + 0.4);
    return this.throwPlan(ox, oz, P.x, P.z, R);
  },

  // ---------- chute ----------

  // power: 0..1 · aim: -1..1 (canto do gol em z); perto de 0 mira longe do goleiro.
  // kind: 'shot' (normal) | 'finesse' (colocado, com curva) | 'chip' (cavadinha).
  //  normal   — a força troca precisão por velocidade: médio bem colocado é bom
  //             chute; no máximo a bola chega mais rápido, mas abre e sobe.
  //  finesse  — teto de ~22 m/s, erro de um terço, mira por dentro da trave e
  //             curva para o canto (o goleiro lê a linha reta e erra o pulo).
  //  chip     — arco alto que cai dentro do gol; a carga regula a distância.
  // A mira (alvo na linha, altura e velocidade) é sorteada ao armar; a direção
  // é refeita no contato a partir de onde a bola está, como nos passes.
  // alvo: o ponto da linha do gol (z), quando quem chuta já o escolheu (quadra.js).
  shoot(p, power, aim, kind = 'shot', alvo = null) {
    if (this.throwInBy(p)) { // lateral não se chuta: arremessa para quem está mais à frente
      const m = this.throwTarget ? this.throwTarget(p) : null;
      if (m) this.throwTo(p, m);
      return;
    }
    if (QUADRA) { this.chutaNaQuadra(p, power, aim, kind, alvo); return; }
    const dir = attackDir(p.team), gx = dir * HL;
    const k = this.keeper(1 - p.team);
    const sk = this.nota(p, 'chuta'), pot = this.nota(p, 'bate') * this.nota(p, 'perna'); // (o erro e a força de cada um)
    const side = Math.abs(aim) > 0.2 ? Math.sign(aim) : this.farSide(k);
    const dGoal = Math.hypot(gx - p.x, p.z);
    const fx = Math.cos(p.facing), fz = Math.sin(p.facing);
    const back = (dx, dz) => (dx * fx + dz * fz) / (Math.hypot(dx, dz) || 1) < -0.1; // de costas para o gol
    // Quem não está no controle não põe toda bola na gaveta: escolhe um ponto entre o meio
    // do lado e o canto, e erra mais. É o que dá defesa ao goleiro e bola raspando a trave.
    const ia = !p.hum, abre = ia ? 1 - AI_PLAY.aiShotIn * this.rng() : 1, solta = ia ? AI_PLAY.aiShotErr : 1;
    const err = (s) => (this.rng() - 0.5) * 2 * s;
    let plan;
    if (kind === 'chip') {
      // Cai a ~0,6 m dentro da linha quando a carga é ~0,65; menos carga cai
      // curto (o goleiro pega), mais carga passa por cima do gol.
      const k = 0.55 + 0.7 * power, rerr = err(0.6 + dGoal * 0.04);
      const tz = side * (GHW - 1.6) * this.rng() + err(0.5);
      plan = (ox, oz) => {
        let dx = gx - ox, dz = tz - oz, alc = (Math.hypot(dx, dz) + 0.6) * k + rerr;
        if (back(dx, dz)) { dx = fx; dz = fz; alc = 8 + 14 * power; } // para onde ele está virado: um toque por cima
        const d = Math.hypot(dx, dz) || 1;
        // Alcance medido de onde a bola está no contato (a bola anda à frente do pé).
        // Cavadinha gira para trás: sobe, cai e quase não corre depois do quique.
        const v = this.solveLob(ox, oz, dx / d, dz / d, Math.max(2, alc), 40);
        v[4] = -14;
        return v;
      };
    } else if (kind === 'finesse') {
      const v = (17 + 8 * power) * pot;
      const tz = side * (GHW - 0.4) * abre + err(solta * (0.1 + 0.3 * power * power) * dGoal / 12 * 0.95 * sk);
      const ty = 0.8 + this.rng() * 1.0 + err(0.15); // meia altura para cima, longe da mão
      const spin = side * dir * (32 + 10 * power); // curva para o canto
      plan = (ox, oz) => back(gx - ox, tz - oz) ? [fx * v, 1, fz * v, 0] : this.solveShot(ox, oz, gx, tz, ty, v, spin);
    } else {
      // Normal. Velocidade: 0,3 → ~21 m/s; 0,6 → ~26; 1 → ~32 (116 km/h; o melhor pé, uns 124).
      const v = (PLAYER.shotV[0] + PLAYER.shotV[1] * Math.pow(power, 0.85)) * pot;
      // Cantos: no meio da rede quando sem mira (longe do goleiro).
      const aimZ = Math.abs(aim) > 0.2 ? side * (GHW - 0.45) * abre : side * (GHW - 1.4);
      const spread = (0.15 + 0.85 * power * power) * Math.max(0.5, dGoal / 12) * sk;
      const tz = aimZ + err(spread * solta);
      // Altura na linha: fraco sai rasteiro, médio a meia altura, forte sobe e às vezes passa do travessão.
      const ty = 0.25 + 0.8 * power + this.rng() * (0.3 + 1.5 * power * power * sk) * Math.min(1.3, dGoal / 14);
      // Curva natural do pé: bem visível no chute médio, quase nenhuma no chute
      // de força (peito do pé, bola reta). A mira já conta com a curva (solveShot).
      plan = (ox, oz) => back(gx - ox, tz - oz) ? [fx * v, 1, fz * v, 0]
        : this.solveShot(ox, oz, gx, tz, ty, v, this.curlOf(p, 16 * (1 - power * 0.8)), 7.2);
    }
    p.miraZ = kind === 'chip' ? NaN : kind === 'finesse' ? side * (GHW - 0.4) * abre : side * (GHW - (Math.abs(aim) > 0.2 ? 0.45 : 1.4)); // (tempo.js)
    p.kickPower = power;
    this.queueKick(p, kind, plan);
  },

  // Na quadra o gol é pequeno e quem defende está perto: sem mira, a bola vai na maior janela
  // que sobra entre os corpos; com o direcional, no canto de lá. Mais fraca que no campo, e a
  // força cobra em precisão ainda mais.
  chutaNaQuadra(p, power, aim, kind, alvo) {
    const dir = attackDir(p.team), gx = dir * HL, dGoal = Math.hypot(gx - p.x, p.z), sk = this.attr(p, 'shooting'), ia = !p.hum;
    const J = janela(this, p.team, this.ball.x, this.ball.z), lado = Math.abs(aim) > 0.2 ? Math.sign(aim) : 0, canto = GHW - Math.min(0.45, GHW * 0.32);
    const fx = Math.cos(p.facing), fz = Math.sin(p.facing), H = GH / 2.44, quente = this.calor();
    const err = (s) => (this.rng() - 0.5) * 2 * s;
    const mira = alvo !== null ? alvo : lado ? lado * canto : J.l > 0.3 ? J.z : 0;
    const back = (dx, dz) => (dx * fx + dz * fz) / (Math.hypot(dx, dz) || 1) < -0.1;
    let plan;
    if (kind === 'chip') {
      const k = 0.6 + 0.62 * power, rerr = err(0.25 + dGoal * 0.03), tz = mira * 0.6 + err(0.15);
      plan = (ox, oz) => {
        let dx = gx - ox, dz = tz - oz, alc = (Math.hypot(dx, dz) + 0.35) * k + rerr;
        if (back(dx, dz)) { dx = fx; dz = fz; alc = 3.5 + 6 * power; }
        const d = Math.hypot(dx, dz) || 1, v = this.solveLob(ox, oz, dx / d, dz / d, Math.max(1.6, alc), 42);
        v[4] = -14;
        return v;
      };
    } else {
      const fin = kind === 'finesse', v = (fin ? 17 + 8 * power : 14 + 19 * Math.pow(power, 0.85)) * CHUTE * quente;
      // Quanto abre: um ângulo, então de longe é mais; correndo e com força, também.
      const abre = (fin ? 0.035 + 0.035 * power * power : 0.04 + 0.07 * power * power + 0.05 * p.speed / 8) * (1.25 - 0.5 * sk) * (ia ? 1.45 : 0.75) * dGoal;
      const tz = mira + err(abre), ty = Math.max(0.16, H * (fin ? 0.8 + this.rng() : 0.25 + 0.8 * power + this.rng() * (0.3 + 1.5 * power * power) * Math.min(1.3, dGoal / 9)));
      const giro = fin ? (Math.sign(mira) || 1) * dir * (32 + 10 * power) : this.curlOf(p, 16 * (1 - power * 0.8));
      plan = (ox, oz) => (back(gx - ox, tz - oz) ? [fx * v, 1, fz * v, 0] : this.solveShot(ox, oz, gx, tz, ty, v, giro, fin ? Infinity : 7.2));
    }
    p.miraZ = kind === 'chip' ? NaN : mira;
    p.kickPower = power;
    this.queueKick(p, kind, plan);
  },

  // Passe pela parede (rua.js, peloMuro): bate nela e sobra para o companheiro.
  planoDaParede(p, mate, ox, oz, M, err = 0) {
    const N = peloMuro(ox, oz, mate.x + mate.vx * 0.5, mate.z + mate.vz * 0.5, M.lado, M.s, 6.5) || M;
    return this.groundToPoint(p, ox, oz, N.x, N.z, N.v, err);
  },
  passaPeloMuro(p, mate, M) {
    const err = this.passError(p);
    this.queueKick(p, 'pass', (ox, oz) => this.planoDaParede(p, mate, ox, oz, M, err), mate, { tag: 'wallpass' });
  },
  // O direcional do humano aponta para a parede, e de lá a bola sobra para alguém? direto: quem
  // receberia sem ela (só perde a vez se estiver bem fora da mira).
  miraNaParede(p, dx, dz, direto) {
    if (direto) {
      const x = direto.x - p.x, z = direto.z - p.z;
      if ((x * dx + z * dz) / (Math.hypot(x, z) || 1) > 0.88) return null;
    }
    return alvoPelaParede(this, p, dx, dz, 6.5);
  },

  // Cobrança do humano (falta, pênalti, saída): a mira vem do direcional
  // (lat: -1 a 1, de uma trave à outra na linha do gol, eixo z da tela), a
  // força do tempo segurado e o efeito do RB (kind 'finesse'); LB é a cavadinha.
  setPieceShot(p, power, lat, kind = 'shot') {
    if (kind === 'chip') { this.shoot(p, power, lat, 'chip'); return; }
    const dir = attackDir(p.team), gx = dir * HL;
    const sk = this.nota(p, 'chuta'), pot = this.nota(p, 'bate') * this.nota(p, 'perna');
    const err = (s) => (this.rng() - 0.5) * 2 * s;
    const fin = kind === 'finesse';
    const sloppy = (0.12 + (fin ? 0.35 : 0.6) * power * power) * 0.95 * sk;
    const tz = clamp(lat, -1, 1) * (GHW - 0.35) + err(sloppy);
    const ty = Math.max(0.2, ((fin ? 0.7 + 1.2 * power : 0.35 + 1.7 * power) + err(0.12 + 0.3 * power * power)) * GH / 2.44);
    const v = (fin ? 17 + 8 * power : 16 + 16 * power) * pot * CHUTE;
    p.kickPower = power;
    this.queueKick(p, kind, (ox, oz) => {
      const spin = this.curlOf(p, fin ? 30 + 12 * power : 12 * (1 - power * 0.8));
      return this.solveShot(ox, oz, gx, tz, ty, v, spin, fin ? Infinity : 9);
    });
  },

  // Velocidade de saída para a bola cruzar a linha do gol (gx, tz) na altura ty,
  // com velocidade v e efeito spin. Simula a própria física (arrasto, Magnus,
  // quique) e corrige a mira duas vezes: a bola vai onde foi mirada, com curva e tudo.
  // vyMax: teto da subida (chute normal não vira balão: se não der para chegar
  // à altura mirada, a bola chega mais baixa ou quicando).
  solveShot(ox, oz, gx, tz, ty, v, spin, vyMax = Infinity) {
    const g = this.ghost, b = this.ball, dt = 1 / 60;
    let ax = gx - ox, az = tz - oz, vy = 0;
    const d0 = Math.hypot(ax, az) || 1;
    let T = d0 / v * (1 + 0.0065 * d0);
    vy = Math.min(vyMax, (ty - b.y) / T + 0.5 * BALL.gravity * T);
    for (let it = 0; it < 3; it++) {
      const l = Math.hypot(ax, az) || 1;
      const h = Math.sqrt(Math.max(1, v * v - vy * vy));
      g.x = ox; g.y = b.y; g.z = oz; g.vx = ax / l * h; g.vy = vy; g.vz = az / l * h; g.spinY = spin; g.decel = BALL.rollDecel;
      const sx = g.vx, sz = g.vz;
      let t = 0;
      while (t < 3 && (g.x - gx) * Math.sign(gx - ox) < 0) { g.step(dt); t += dt; }
      // Corrige o rumo pelo erro lateral e a subida pelo erro de altura.
      az += (tz - g.z) * 0.9;
      vy = Math.min(vyMax, vy + (ty - g.y) / Math.max(0.2, t) * 0.8);
      if (it === 2) return [sx, vy, sz, spin];
    }
    return [ax, vy, az, spin];
  },

  // Bola alta com alcance dado (onde ela volta ao chão), elevação em graus.
  // spin: efeito lateral. Com ele a bola faz curva no ar, então a saída é
  // corrigida também de lado: ela cai onde foi mirada, com curva e tudo.
  solveLob(ox, oz, ux, uz, range, elevDeg, spin = 0) {
    const g = this.ghost, b = this.ball, dt = 1 / 60;
    const e = elevDeg * Math.PI / 180;
    const tx = ox + ux * range, tz = oz + uz * range; // onde ela tem de cair
    let v = Math.sqrt(Math.max(1, range) * BALL.gravity / Math.sin(2 * e)) * 1.03;
    let ax = ux, az = uz;
    for (let it = 0; it < 4; it++) {
      g.x = ox; g.y = b.y; g.z = oz; g.vx = ax * v * Math.cos(e); g.vy = v * Math.sin(e); g.vz = az * v * Math.cos(e);
      g.spinY = spin; g.decel = BALL.rollDecel;
      let t = 0;
      // Para no primeiro contato com o chão (antes do quique mudar o rumo).
      while (t < 4 && !(g.vy < 0 && g.y + g.vy * dt <= BALL.radius)) { g.step(dt); t += dt; }
      const got = Math.hypot(g.x - ox, g.z - oz) || 1;
      v *= Math.sqrt(range / got);
      // Erro de lado: gira a saída pelo ângulo entre onde caiu e onde devia cair.
      const turn = Math.atan2(tz - oz, tx - ox) - Math.atan2(g.z - oz, g.x - ox);
      const c = Math.cos(turn), s = Math.sin(turn);
      const nx = ax * c - az * s, nz = ax * s + az * c;
      ax = nx; az = nz;
    }
    return [ax * v * Math.cos(e), v * Math.sin(e), az * v * Math.cos(e), spin];
  },

  // Bola que passa pelo ponto (tx, tz) na altura ty, saindo a v m/s (mais, se
  // não alcançar, até vMax). Procura a trajetória baixa (a mais tensa) pela
  // própria física (arrasto, curva do efeito) e gira o rumo para a curva
  // terminar no ponto. Longe demais para vMax: sai a vMax no ângulo de maior alcance.
  solveArc(ox, oz, tx, tz, ty, v, spin = 0, vMax = PLAYER.pasCrossVMax) {
    const d = Math.hypot(tx - ox, tz - oz) || 1;
    const ux = (tx - ox) / d, uz = (tz - oz) / d;
    let head = 0, e = 0.3, eTop = 0.4, speed = Math.min(v, vMax), yTop = -Infinity;
    for (let tries = 0; tries < 5; tries++) {
      yTop = -Infinity;
      for (let k = 1; k <= 8; k++) {
        const r = this.flyArc(ox, oz, ux, uz, head, k * 0.1, speed, spin, d);
        if (r.y > yTop) { yTop = r.y; eTop = k * 0.1; }
      }
      if (yTop >= ty || speed >= vMax) break;
      speed = Math.min(vMax, speed * 1.12);
    }
    if (yTop < ty) { // não chega na altura: o mais longe possível na direção
      return [ux * speed * Math.cos(0.75), speed * Math.sin(0.75), uz * speed * Math.cos(0.75), spin];
    }
    for (let outer = 0; outer < 3; outer++) {
      let lo = 0, hi = eTop;
      for (let k = 0; k < 12; k++) {
        e = (lo + hi) / 2;
        if (this.flyArc(ox, oz, ux, uz, head, e, speed, spin, d).y > ty) hi = e; else lo = e;
      }
      e = (lo + hi) / 2;
      const r = this.flyArc(ox, oz, ux, uz, head, e, speed, spin, d);
      if (Math.abs(r.lat) < 0.05) break;
      head -= Math.atan2(r.lat, d);
    }
    const ch = Math.cos(head), sh = Math.sin(head);
    const hx = ux * ch - uz * sh, hz = ux * sh + uz * ch;
    return [hx * speed * Math.cos(e), speed * Math.sin(e), hz * speed * Math.cos(e), spin];
  },

  // Voo de teste para solveArc: altura e desvio lateral quando a bola chega a
  // d metros na direção (ux, uz). y = -1 se não chegar.
  flyArc(ox, oz, ux, uz, head, e, v, spin, d) {
    const g = this.ghost, b = this.ball;
    const ch = Math.cos(head), sh = Math.sin(head);
    const hx = ux * ch - uz * sh, hz = ux * sh + uz * ch;
    g.x = ox; g.y = b.y; g.z = oz; g.vx = hx * v * Math.cos(e); g.vy = v * Math.sin(e); g.vz = hz * v * Math.cos(e);
    g.spinY = spin; g.decel = BALL.rollDecel;
    let t = 0, pa = 0, py = g.y, pl = 0, pvy = g.vy;
    while (t < 4) {
      g.step(DT); t += DT;
      const a = (g.x - ox) * ux + (g.z - oz) * uz;
      const lat = (g.z - oz) * ux - (g.x - ox) * uz;
      if (pvy < 0 && g.vy >= 0 && a < d) return { y: -1, lat, t }; // quicou antes: não serve
      pvy = g.vy;
      if (a >= d) {
        const f = (d - pa) / Math.max(1e-6, a - pa);
        return { y: py + (g.y - py) * f, lat: pl + (lat - pl) * f, t };
      }
      if (Math.hypot(g.vx, g.vz) < 0.2) break;
      pa = a; py = g.y; pl = lat;
    }
    return { y: -1, lat: pl, t };
  },

  farSide(k) {
    if (!k) return this.rng() < 0.5 ? -1 : 1; // sem goleiro
    const s = Math.abs(k.z) > 0.2 ? -Math.sign(k.z) : this.rng() < 0.5 ? -1 : 1;
    return this.rng() < 0.78 ? s : -s;
  },
};

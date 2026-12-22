// Passe, profundidade, lançamento, cruzamento, lateral e chute: a perna (ou os
// braços) arma, a bola só sai no contato e a mira é refeita de onde a bola está.
// Métodos da partida.
//
// Passe do humano (queueHumanKick) e chute (armShot): a perna arma já no aperto do
// botão e espera por ele; solto, a bola sai em PLAYER.kickRelease (três passos).
// Enquanto ele continua segurado a força cresce (hold.power, 0 a 1). Força escolhe o alvo (toque
// curto: o mais perto na direção; segurando: mais longe) e a velocidade.
// Sem companheiro na direção, ou com LT, a bola vai para o espaço apontado
// (mira livre). RB: passe forte rasteiro (e profundidade rasteira forte); LB:
// profundidade por cima e cruzamento tenso no primeiro pau.
import { PITCH, BALL, PLAYER } from '../config.js';
import { clamp, turnToward, angleDiff, distPointSeg } from './util.js';
import { attackDir } from './sides.js';
import { chooseFoot } from './attributes.js';
import { pressureOn, balanceOf, kickError } from './execution.js';
import { golpe, prever, rolar } from './touch.js';

const HL = PITCH.halfLength, HW = PITCH.halfWidth, GHW = PITCH.goalHalfWidth;
const DT = 1 / 60;
const lerp = (a, b, t) => a + (b - a) * t;
const SHOTS = new Set(['shot', 'finesse', 'chip']);

export const kickMethods = {
  // Arma um chute ou passe: a perna prepara e a bola só sai no instante do
  // contato (kick). kind: 'pass' | 'through' | 'lob' | 'shot' | 'finesse' |
  // 'chip' | 'throw' (lateral com as mãos).
  // plan(ox, oz) devolve [vx, vy, vz, efeito] para uma bola que sai de (ox, oz).
  // A mira é refeita no contato, de onde a bola realmente está: é o que mantém
  // o passe preciso mesmo com o jogador correndo e a bola adiantada.
  queueKick(p, kind, plan, mate = null) {
    if (p.kick) return;
    const K = PLAYER.kicks[kind] || (kind === 'throw' ? { wind: PLAYER.spThrowWind, follow: PLAYER.spThrowFollow } : PLAYER.kicks.pass);
    const b = this.ball;
    const side = Math.cos(p.facing) * (b.z - p.z) - Math.sin(p.facing) * (b.x - p.x);
    // Pé: o bom, a não ser que a bola esteja claramente do outro lado (attributes.js).
    // Escolhido antes de mirar: a curva da bola depende do pé.
    const cf = chooseFoot(p, side);
    p.kickFoot = cf.foot; p.kickWeak = cf.weak;
    const v = plan(b.x, b.z);
    // Chute parado (ou bola parada): o corpo não segue correndo, a continuação
    // dura mais e quem chutou fica no lugar até ela quase acabar (kickLock).
    const still = !!this.deadBall || p.speed < PLAYER.kickStillSpeed;
    const follow = K.follow * (still && kind !== 'throw' ? PLAYER.kickStillFollow : 1);
    // Bola adiantada: o contato fica para quando o pé a alcança (a mesma espera
    // que antes acontecia depois do preparo, agora sabida no armar: o gesto
    // planeja o balanço até ali em vez de parar no contato esperando a bola).
    // (Parado, o preparo é maior; com a bola indo embora do pé, só o que dá tempo.)
    let w0 = still && kind !== 'throw' ? Math.max(K.wind, Math.min(PLAYER.kickStillWind, this.leaveIn(p, PLAYER.kickStillWind))) : K.wind;
    // O que o corpo já armou com o botão do chute apertado sai do preparo.
    if (p.armT > 0) { if (SHOTS.has(kind)) w0 = Math.min(w0, Math.max(PLAYER.kickRelease, w0 - p.armT)); p.armT = 0; }
    const wait = p.role !== 'GK' && kind !== 'throw' ? this.contactWait(p, w0, kind) : 0;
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
    p.kick = { kind, plan, mate, t: wind, dir: Math.atan2(v[2], v[0]), still, follow: fol, wmax: PLAYER.kickReachWait - wait, drop };
    p.kickKind = kind; p.kickStyle = ''; p.kickWind = wind; p.kickDur = wind + fol; p.kickT = p.kickDur;
    p.kickVariant = '';
    p.kickAng = angleDiff(p.facing, p.kick.dir);
    // Força já no armar (0 a 1): no chute vem da carga (shoot); no passe, da velocidade de saída.
    if (!SHOTS.has(kind)) p.kickPower = force;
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

  // Combina o contato com a passada (touch.js, golpe): escolhe o pé (no passe pode
  // ser o que já vem; é um toque simples e não conta como pé ruim) e devolve a
  // espera, em s, além do preparo w0: a do pé e a da bola.
  contactWait(p, w0, kind) {
    const passe = kind === 'pass' || kind === 'through', dead = !!this.deadBall;
    if (dead || p.speed < 0.6) return dead ? 0 : this.reachWait(p, w0, PLAYER.kickReachWait);
    const n0 = Math.ceil(w0 / DT - 1e-6), T = p.tp;
    // (A IA segue na velocidade em que está até a bola sair: ai.js.)
    if (this.demo || p !== this.controlled) { p.tvx = p.vx; p.tvz = p.vz; }
    prever(p, this.accelOf(p)); rolar(this.ball);
    const espera = p !== this.controlled || this.demo ? Math.round(PLAYER.kickReachWait / DT) : passe ? PLAYER.kickFootPass : PLAYER.kickFootShot;
    const G = golpe(p, p.kickFoot, n0, n0 + espera, passe && !p.kickWeak ? 0.25 : 0, T && T.n < 9 ? T.foot : -1);
    p.kickFoot = G.foot;
    return Math.max((G.n - n0) * DT, this.reachWait(p, w0, PLAYER.kickReachWait));
  },

  // Botão do chute apertado com a bola no pé: o corpo já arma (o mesmo gesto do passe
  // segurado), a condução segue e, solto o botão, falta só levar o pé à bola.
  armShot(p, kind, dt) {
    const K = PLAYER.kicks[kind], still = p.speed < PLAYER.kickStillSpeed, b = this.ball;
    if (!(p.armT > 0)) p.kickFoot = chooseFoot(p, Math.cos(p.facing) * (b.z - p.z) - Math.sin(p.facing) * (b.x - p.x)).foot;
    p.armT += dt; p.armAt = this.tick;
    p.kickKind = kind; p.kickStyle = ''; p.kickVariant = ''; p.kickPower = this.charge;
    p.kickWind = still ? Math.max(K.wind, PLAYER.kickStillWind) : K.wind;
    p.kickDur = p.kickWind + K.follow;
    p.kickT = K.follow + Math.max(PLAYER.kickRelease, p.kickWind - p.armT) + dt;
    p.kickAng = 0;
    p.kickHold = Math.max(0.01, this.charge);
  },

  // Avança os chutes armados e solta a bola na hora do contato.
  updateKicks(dt) {
    for (const p of this.players) {
      const q = p.kick;
      // Parou de armar sem chutar (perdeu a bola, driblou): desfaz o gesto.
      if (p.armT > 0 && (q || p.armAt !== this.tick)) { p.armT = 0; if (!q) p.kickT = 0; }
      if (!q) continue;
      if (this.owner !== p) { p.kick = null; p.gkDrop = false; p.kickT = Math.min(p.kickT, 0.08); continue; } // desarmado antes
      // O corpo só vira para o chute parado, e se o alvo estiver bem fora da frente.
      // Correndo, segue o rumo da corrida e quem abre é a perna (virar ali brigava
      // com a corrida, dava um tranco no começo do gesto e tirava o pé da bola).
      if ((q.still || p.speed < PLAYER.kickStillSpeed) && Math.abs(angleDiff(p.facing, q.dir)) > 1.0) p.facing = turnToward(p.facing, q.dir, 16 * dt);
      p.kickAng = angleDiff(p.facing, q.dir);
      // Humano segurando o botão do passe: a perna fica armada até soltar ou a
      // força chegar ao máximo. O relógio do gesto para faltando o que a perna
      // precisa para ir até a bola (no lateral, no meio do preparo).
      if (q.hold && q.hold.on) {
        const falta = q.kind === 'throw' ? p.kickWind * 0.5 : Math.min(PLAYER.kickRelease, p.kickWind);
        q.t = Math.max(falta, q.t - dt);
        if (q.t <= falta) { p.kickT = p.kickDur - p.kickWind + falta + dt; q.frozen = true; } // (o relógio do gesto anda um passo atrás do preparo)
        continue;
      }
      if (q.frozen && !q.swung) {
        // Soltou o botão: o lateral e o toque curto retomam de onde pararam; no
        // passe segurado (força acima do toque curto) a perna bate na bola num
        // balanço de verdade, como um chute novo (o relógio do gesto recomeça).
        q.swung = true;
        if (q.kind !== 'throw' && q.hold.t >= PLAYER.kickTapTime) {
          const w0 = PLAYER.kickHoldSwing;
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
      const dB = Math.hypot(this.ball.x - p.x, this.ball.z - p.z);
      if (p.role !== 'GK' && ((q.t > -q.wmax && dB > 0.8) || (dB > PLAYER.touchReach && !this.deadBall))) {
        // (Bola que está indo embora não volta: desfaz já, em vez de ficar com a perna no ar.)
        const foge = (this.ball.vx - p.vx) * (this.ball.x - p.x) + (this.ball.vz - p.vz) * (this.ball.z - p.z) > 0.3;
        if (dB > PLAYER.touchReach && (foge || q.t <= -(q.wmax + PLAYER.kickReachGiveUp))) { p.kick = null; p.kickT = Math.min(p.kickT, 0.08); continue; }
        p.kickWind += dt; p.kickDur += dt; p.kickT += dt;
        continue;
      }
      p.kick = null;
      // Chute parado: fica no lugar durante a maior parte da continuação.
      if (q.still) p.kickLock = (p.kickDur - p.kickWind) * PLAYER.kickStillLock;
      this.crossAim = null; // só o cruzamento (no plan abaixo) marca o ponto de chegada
      const pen = this.deadBall === 'penalty';
      const v = q.plan(this.ball.x, this.ball.z);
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
      if (pen) this.penaltyDive(1 - p.team);
      if (q.mate) this.afterPass(p, q.mate);
      if (SHOTS.has(q.kind)) {
        this.events.push({ type: 'shot', team: p.team, id: p.id, style: q.kind });
        this.lastShot = q.kind; this.lastHow = 'foot';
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

  // O que a situação acrescenta de erro a um passe ou chute já mirado
  // (execution.js): marcador em cima, corpo torto, pé ruim, cansaço e bater de
  // primeira. Livre, equilibrado e com o pé bom, não muda nada.
  kickUnderPressure(p, q, v) {
    const shot = SHOTS.has(q.kind);
    const ctx = {
      extraOnly: true,
      pressure: pressureOn(this.players, p),
      balance: balanceOf(p, p.kickAng),
      weak: !!p.kickWeak,
      firstTime: this.time - (this.ownSince || 0) < 0.2,
      ballSpeed: 10,
    };
    const e = kickError(p, q.tag === 'cross' ? 'cross' : q.kind, ctx, this.rng);
    if (e.angle === 0 && e.power === 1) return;
    // No chute a mira já tem erro próprio (força, distância): a situação entra
    // com peso menor, senão quase nada acerta o gol de dentro da área cheia.
    if (shot) { e.angle *= 0.3; e.lift *= 0.25; e.power = 1 + (e.power - 1) * 0.5; }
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
    this.lastTouch = p; this.passTarget = null; this.lastHow = 'foot'; this.lastShot = null;
    this.kickSeq = (this.kickSeq || 0) + 1; // o goleiro reage de novo a cada contato
    this.kickTick = this.tick; // neste passo ninguém mais toca nela (checkPickup)
  },

  // Curva natural do pé: bola batida com a parte de dentro do pé direito gira e
  // abre para a esquerda de quem chuta; com o esquerdo, para a direita. amount é
  // o giro em rad/s (cerca de 20 é uma curva leve, 40 uma bola bem "enroscada").
  // Segurando o modificador de colocado ao lançar ou cruzar, o humano carrega no efeito.
  curlOf(p, amount, more = 0) {
    const human = !this.demo && p === this.controlled && this.input && this.input.finesseHeld;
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

  // Velocidade com que o passe rasteiro normal chega a d metros: firme perto,
  // um pouco mais macio de longe. A saída vem da física (rollFor), então a
  // bola chega com isso a qualquer distância.
  passArrive(d) {
    return clamp(PLAYER.pasArriveMax - PLAYER.pasArrivePerM * (d - PLAYER.pasArriveNear), PLAYER.pasArriveMin, PLAYER.pasArriveMax);
  },

  // Saída rasteira para a bola andar d metros e chegar lá a va m/s (va = 0:
  // para ali). Usa a própria física (grama e arrasto do ar). Devolve { v, t }.
  rollFor(d, va) {
    const g = this.ghost;
    let v = Math.sqrt(va * va + 2 * 3.2 * d), t = 0;
    for (let it = 0; it < 4; it++) {
      g.x = 0; g.y = BALL.radius; g.z = 0; g.vx = v; g.vy = 0; g.vz = 0; g.spinY = 0; g.decel = BALL.rollDecel;
      t = 0;
      while (g.x < d && g.vx > 0.05 && t < 8) { g.step(DT); t += DT; }
      // Não chegou: o que faltou, como velocidade negativa.
      const got = g.x >= d ? g.vx : -Math.sqrt(2 * BALL.rollDecel * (d - g.x));
      if (Math.abs(got - va) < 0.1) break;
      v = Math.sqrt(Math.max(1, v * v + va * va - Math.sign(got) * got * got));
    }
    return { v, t };
  },

  // Tempo aproximado de um passe rasteiro (sem simular): para escolher pontos.
  rollTime(d, va) {
    const v0 = Math.sqrt(va * va + 2 * 3.4 * d);
    return 2 * d / (v0 + va);
  },

  // Passe rasteiro até o companheiro: mira onde ele vai estar quando a bola
  // chegar (três voltas bastam) e dosa a força para chegar a arrive(d) m/s.
  groundTo(mate, ox, oz, arrive, err = 0) {
    let tx = mate.x, tz = mate.z, v = 10;
    for (let i = 0; i < 3; i++) {
      const d = Math.hypot(tx - ox, tz - oz) || 1;
      const r = this.rollFor(d, arrive(d));
      v = r.v;
      if (i < 2) { tx = mate.x + mate.vx * r.t * 0.85; tz = mate.z + mate.vz * r.t * 0.85; }
    }
    const d = Math.hypot(tx - ox, tz - oz) || 1;
    const ux = (tx - ox) / d, uz = (tz - oz) / d, c = Math.cos(err), s = Math.sin(err);
    return [(ux * c - uz * s) * v, 0, (ux * s + uz * c) * v, 0];
  },

  // Passe rasteiro para um ponto do campo (mira livre, profundidade).
  groundToPoint(ox, oz, tx, tz, va, err = 0) {
    const d = Math.hypot(tx - ox, tz - oz) || 1;
    const r = this.rollFor(d, va);
    const ux = (tx - ox) / d, uz = (tz - oz) / d, c = Math.cos(err), s = Math.sin(err);
    return [(ux * c - uz * s) * r.v, 0, (ux * s + uz * c) * r.v, 0, r.t];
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
      const t = Math.hypot(x - m.x, z - m.z) / (PLAYER.sprintSpeed * 0.9) + 0.2;
      if (t < bt) { bt = t; best = m; }
    }
    return best && bt < tBall + 1.2 ? best : null;
  },

  // ---------- escolha do alvo ----------

  // pref: distância preferida (m). Toque curto prefere o mais perto na direção;
  // segurando, o mais longe. Sem pref, só a direção e um pouco a distância.
  pickPassTarget(p, dx, dz, minDist, maxDist, pref = -1) {
    let best = null, bs = -Infinity;
    for (const m of this.players) {
      if (m.team !== p.team || m === p || m.sentOff) continue;
      const tx = m.x - p.x, tz = m.z - p.z;
      const d = Math.hypot(tx, tz);
      if (d < minDist || d > maxDist) continue;
      const cos = (tx * dx + tz * dz) / d;
      if (cos < 0.55) continue;
      // A direção apontada pesa mais que a distância: quem está na mira ganha
      // de quem está só perto. Linha de passe com marcador em cima perde pontos.
      let s = cos * 3.2 - (d / maxDist) * 0.5 - (m.role === 'GK' ? 0.5 : 0);
      if (pref >= 0) s -= Math.abs(d - pref) * PLAYER.pasPrefWeight;
      for (const q of this.players) {
        if (q.team !== p.team && distPointSeg(q.x, q.z, p.x, p.z, m.x, m.z) < 1.2) { s -= 0.5; break; }
      }
      if (s > bs) { bs = s; best = m; }
    }
    return best;
  },

  // Distância preferida do alvo pela força (0 a 1).
  prefDist(power) { return lerp(PLAYER.pasPrefNear, PLAYER.pasPrefFar, power); },

  // Erro de mira do passe (rad): nível da IA e nota de passe. O humano não tem
  // erro de nível (a mira dele é o direcional).
  passError(p) {
    const human = !this.demo && p === this.controlled;
    const s = (human ? 0 : this.levelOf(p.team).passErr) + Math.max(0, 0.5 - this.attr(p, 'passing')) * 0.08;
    return s > 0 ? (this.rng() - 0.5) * 2 * s : 0;
  },

  // ---------- comandos simples (IA e testes) ----------

  pass(p, dx, dz) {
    const mate = this.pickPassTarget(p, dx, dz, 3, 45, PLAYER.pasPrefNear);
    if (mate) { this.passTo(p, mate); return; }
    if (this.throwInBy(p)) { this.throwToPoint(p, p.x + dx * 12, p.z + dz * 12); return; }
    const P = this.inPitch(p.x + dx * PLAYER.pasFreeMin * 1.5, p.z + dz * PLAYER.pasFreeMin * 1.5);
    this.queueKick(p, 'pass', (ox, oz) => this.groundToPoint(ox, oz, P.x, P.z, PLAYER.pasFreeArrive));
  },

  // opt: { power (0 a 1), driven (forte rasteiro) }.
  passTo(p, mate, opt = {}) {
    if (this.throwInBy(p)) { this.throwTo(p, mate); return; }
    const err = this.passError(p), pw = opt.power || 0, drv = !!opt.driven;
    this.queueKick(p, 'pass', (ox, oz) => this.groundTo(mate, ox, oz, this.arriveFn(pw, drv), err), mate);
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
  // adversário mais rápido. Desconta quem está na linha do passe. Devolve
  // { x, z, margin } (margin: segundos de vantagem sobre o adversário).
  throughPoint(p, mate, ox, oz, power = 0, va = PLAYER.pasThroughArrive) {
    const dir = attackDir(p.team), gx = dir * HL;
    const ms = Math.hypot(mate.vx, mate.vz);
    const cands = [];
    if (ms > 2 && mate.vx * dir > -0.3 * ms) cands.push([mate.vx / ms, mate.vz / ms]);
    cands.push([dir, 0]);
    { const ax = gx - mate.x, az = -mate.z * 0.6, l = Math.hypot(ax, az) || 1; cands.push([ax / l, az / l]); }
    const lmax = PLAYER.pasThroughLeadMax * (0.55 + 0.45 * power);
    const sp = PLAYER.sprintSpeed * (0.92 + 0.16 * (this.attr(mate, 'pace') - 0.5));
    let best = null;
    for (const [ux, uz] of cands) {
      let L = 5 + 6 * power, P = null, Tm = 0;
      for (let it = 0; it < 3; it++) {
        P = this.throughClamp(mate.x + ux * L, mate.z + uz * L, dir);
        const Tb = this.rollTime(Math.hypot(P.x - ox, P.z - oz), va);
        Tm = 0.25 + Math.hypot(P.x - mate.x, P.z - mate.z) / sp;
        L = clamp(L + (Tb - Tm) * sp * 0.8, 2, lmax);
      }
      P = this.throughClamp(mate.x + ux * L, mate.z + uz * L, dir);
      Tm = 0.25 + Math.hypot(P.x - mate.x, P.z - mate.z) / sp;
      let opp = Infinity;
      for (const q of this.players) {
        if (q.team === p.team || q.sentOff) continue;
        opp = Math.min(opp, Math.hypot(P.x - q.x, P.z - q.z) / (q.role === 'GK' ? 6.5 : 7.8) + 0.15);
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
    const lim = HL - PITCH.sixDepth - 1;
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
      const tx = m.x - p.x, tz = m.z - p.z, d = Math.hypot(tx, tz);
      if (d < 5 || d > 50) continue;
      const cos = (tx * dx + tz * dz) / d;
      if (cos < 0.35) continue;
      if (m.x * dir > line + 0.3) continue; // impedido agora: não serve
      const pt = this.throughPoint(p, m, p.x, p.z, power, va);
      if (!pt) continue;
      const s = cos * 2 + clamp(pt.margin, -1, 1.5) * 0.8 + (pt.x - p.x) * dir * 0.02 - Math.abs(d - pref) * 0.02;
      if (!best || s > best.s) best = { mate: m, pt, s };
    }
    return best && best.pt.margin > -0.6 ? best : null;
  },

  throughTo(p, best, opt = {}) {
    if (this.throwInBy(p)) { this.throwTo(p, best); return; }
    const va = opt.driven ? PLAYER.pasThroughDriven : PLAYER.pasThroughArrive, pw = opt.power || 0;
    this.queueKick(p, 'through', (ox, oz) => {
      const pt = this.throughPoint(p, best, ox, oz, pw, va);
      return this.groundToPoint(ox, oz, pt.x, pt.z, va);
    }, best);
    if (p.kick && p.kick.mate === best && !p.kick.tag) p.kick.tag = 'throughball';
  },

  lob(p, dx, dz) {
    // Da ponta para a área, o lançamento vira cruzamento (chega na cabeça).
    const wide = Math.abs(p.z) > PITCH.boxHalfWidth - 6 && p.x * attackDir(p.team) > HL - 32;
    const box = wide ? this.pickPassTarget(p, dx, dz, 6, 45) : null;
    if (box && this.inAttackBox(box)) { this.crossTo(p, box); return; }
    const mate = this.pickPassTarget(p, dx, dz, 12, 55);
    if (mate) this.lobTo(p, mate);
    else if (this.throwInBy(p)) this.throwToPoint(p, p.x + dx * 20, p.z + dz * 20);
    else {
      const P = this.inPitch(p.x + dx * 25, p.z + dz * 25);
      this.queueKick(p, 'lob', (ox, oz) => this.lobToPoint(p, ox, oz, P.x, P.z, PLAYER.pasLobElev));
    }
  },

  lobTo(p, mate) {
    if (this.throwInBy(p)) { this.throwTo(p, mate); return; }
    this.queueKick(p, 'lob', (ox, oz) => this.lobToPoint(p, ox, oz, mate.x + mate.vx * 0.8, mate.z + mate.vz * 0.8, PLAYER.pasLobElev), mate);
  },

  // Lançamento com efeito: curva no ar e, por girar para trás, morde ao cair.
  // A saída é resolvida pela própria física (arrasto e curva): antes a conta
  // ignorava o ar e o lançamento caía uns 5 metros antes do companheiro.
  lobToPoint(p, ox, oz, tx, tz, elev) {
    const dx = tx - ox, dz = tz - oz, d = Math.max(8, Math.hypot(dx, dz));
    const v = this.solveLob(ox, oz, dx / d, dz / d, d, elev, this.curlOf(p, elev < 25 ? 16 : 26, 16));
    v[4] = elev < 25 ? -4 : -8;
    return v;
  },

  // Cruzamento: bola que chega na altura da cabeça de quem ataca a área. Mira um
  // pouco à frente do companheiro para ele chegar de frente nela.
  // opt.type: 'high' (alto, padrão) | 'near' (tenso, no primeiro pau) | 'low' (rasteiro).
  crossTo(p, mate, tag = 'cross', opt = {}) {
    if (p.kick) return;
    if (this.throwInBy(p)) { this.throwTo(p, mate); return; }
    const type = opt.type || 'high';
    if (type === 'low') {
      this.passTo(p, mate, { driven: true });
    } else {
      this.queueKick(p, 'lob', (ox, oz) => {
        const T = clamp(Math.hypot(mate.x - ox, mate.z - oz) / 16, 0.7, 1.9) * (type === 'near' ? 0.75 : 1);
        const tx = mate.x + mate.vx * T * 0.7, tz = mate.z + mate.vz * T * 0.7;
        // Cruzamento chicoteado: a bola abre ou fecha conforme o pé, e ainda chega no ponto.
        return this.crossPlan(ox, oz, tx, tz, type, this.curlOf(p, type === 'near' ? 20 : 32, 14), mate.id, this.crossError(p));
      }, mate);
    }
    if (p.kick) { p.kick.tag = tag; p.kickVariant = type; }
  },

  // Cruzamento para um ponto (escanteio e mira livre do humano, ou a IA sem
  // ninguém na área).
  crossToPoint(p, tx, tz, type = 'high', mate = null) {
    if (p.kick) return;
    if (!mate) { // quem estiver mais perto do ponto vai nele
      const q = this.nearestOutfield(p.team, tx, tz, p);
      if (q && q !== p) mate = q;
    }
    const err = this.crossError(p);
    this.queueKick(p, 'lob', (ox, oz) => this.crossPlan(ox, oz, tx, tz, type, this.curlOf(p, type === 'near' ? 20 : 32, 14), mate ? mate.id : -1, err), mate);
    if (p.kick) { p.kick.tag = 'cross'; p.kickVariant = type; }
  },

  // Erro do cruzamento (rumo e alcance) pela nota de passe. Com a mira exata
  // quase metade dos cruzamentos virava finalização; ninguém acerta a cabeça
  // do companheiro sempre. O humano erra menos (a mira é dele).
  crossError(p, human = false) {
    const k = (1.4 - this.attr(p, 'passing')) * (human ? 0.6 : 1);
    return { a: (this.rng() - 0.5) * 2 * k * 0.06, r: (this.rng() - 0.5) * 2 * k * PLAYER.pasCrossRangeErr };
  },

  // Saída do cruzamento para passar por (tx, tz) na altura da cabeça, com a
  // curva do efeito e o arrasto do ar (solveArc). Marca o ponto de chegada
  // (crossAim): quem recebe ataca esse ponto em vez de ir ao encontro da bola.
  // err: { a: desvio de rumo (rad), r: erro de alcance (m) } ou só o desvio.
  // O ponto marcado (crossAim) é o pretendido, sem o erro: quem ataca a bola vai
  // aonde o cruzamento devia cair, e o erro de execução vale de verdade.
  crossPlan(ox, oz, tx, tz, type, spin, id = -1, err = 0) {
    const ea = typeof err === 'number' ? err : err.a || 0, er = typeof err === 'number' ? 0 : err.r || 0;
    const aim = { x: tx, z: tz, id };
    if (ea || er) {
      const c = Math.cos(ea), s = Math.sin(ea), rx = tx - ox, rz = tz - oz, l = Math.hypot(rx, rz) || 1;
      const k = Math.max(0.5, (l + er) / l);
      tx = ox + (rx * c - rz * s) * k; tz = oz + (rx * s + rz * c) * k;
    }
    const d = Math.hypot(tx - ox, tz - oz) || 1;
    const near = type === 'near';
    const ty = near ? PLAYER.pasCrossNearHead : PLAYER.pasCrossHead;
    const v = near ? Math.min(PLAYER.pasCrossNearSpeed, 15 + 0.32 * d) : Math.min(PLAYER.pasCrossSpeedMax, 12 + 0.33 * d);
    // Sem companheiro marcado não há quem ataque o ponto (ai.js lê players[id]).
    this.crossAim = id >= 0 ? aim : null;
    const vMax = this.deadBall === 'corner' ? PLAYER.spCornerVMax : PLAYER.pasCrossVMax;
    const out = this.solveArc(ox, oz, tx, tz, ty, v, spin, vMax);
    out[4] = near ? -2 : -4;
    return out;
  },

  afterPass(p, mate) {
    this.passTarget = mate;
    if (p.team === 1) this.autoSwitchPending = true; // passe do adversário: reavalia quem defende
    // Tabela: o meia ou atacante da IA que tocou arranca para receber de volta.
    const dir = attackDir(p.team), rx = p.x * dir;
    if ((this.demo || p !== this.controlled) && (p.role === 'MF' || p.role === 'FW') && rx > -15 && rx < HL - 18
      && p.runCd <= 0 && (mate.x - p.x) * dir > -3 && this.rng() < 0.5) {
      // Alvo em condição de jogo (até a linha do impedimento, como as corridas da IA).
      // (Já na linha, sem espaço para arrancar: não há tabela.)
      const tx = Math.min(rx + 12, this.offLine[p.team] - 0.8, HL - 8);
      if (tx > rx + 3) {
        p.runT = p.runDur = 1.5; p.runX = tx * dir; p.runZ = clamp(p.z * 0.7 + (mate.z - p.z) * 0.2, -HW + 3, HW - 3);
        this.events.push({ type: 'run', team: p.team, id: p.id, giveAndGo: true });
      }
    }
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
    this.queueKick(p, h.kind, plan, null);
    if (p.kick && p.kick.plan === plan) { p.kick.hold = h; p.kick.mate = h.mate; }
  },

  // Prévia a cada passo enquanto o botão está segurado: refaz alvo e rumo (o
  // marcador do receptor acompanha a força). O ponto do cruzamento só vale no contato.
  previewHumanKick(p) {
    const q = p.kick, h = q.hold, ca = this.crossAim;
    const v = this.humanPlan(p, h, this.ball.x, this.ball.z);
    this.crossAim = ca;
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
      if (mate) {
        h.mate = mate;
        if (h.driven) {
          h.variant = 'driven';
          // Forte rasteiro da ponta para a área: cruzamento rasteiro.
          if (Math.abs(p.z) > PITCH.boxHalfWidth - 6 && p.x * dir > HL - 32 && this.inAttackBox(mate)) { h.tag = 'cross'; h.variant = 'low'; }
        }
        return this.groundTo(mate, ox, oz, this.arriveFn(pw, h.driven), h.err);
      }
      const L = lerp(PLAYER.pasFreeMin, PLAYER.pasFreeMax, pw);
      const P = this.inPitch(ox + dx * L, oz + dz * L);
      const v = this.groundToPoint(ox, oz, P.x, P.z, PLAYER.pasFreeArrive + (h.driven ? 6 : 0), h.err);
      h.point = P; h.variant = 'free'; h.mate = this.reacher(p, P.x, P.z, v[4]);
      return v;
    }
    if (h.kind === 'through') {
      const va = h.driven ? PLAYER.pasThroughDriven : PLAYER.pasThroughArrive;
      const pick = h.free ? null : this.pickThrough(p, dx, dz, pw, va);
      if (pick) {
        h.mate = pick.mate; h.tag = 'throughball';
        const pt = this.throughPoint(p, pick.mate, ox, oz, pw, va);
        h.point = { x: pt.x, z: pt.z };
        if (h.loft) {
          // Por cima da defesa: cai uns metros antes do ponto e quica para o corredor.
          h.variant = 'lofted';
          const ax = pt.x - ox, az = pt.z - oz, d = Math.hypot(ax, az) || 1;
          const v = this.solveLob(ox, oz, ax / d, az / d, Math.max(8, d - 3), 38, 0);
          v[4] = -6;
          return v;
        }
        h.variant = h.driven ? 'driven' : '';
        return this.groundToPoint(ox, oz, pt.x, pt.z, va, h.err);
      }
      // Ninguém para correr: passe ao pé de quem está na direção.
      const mate = h.free ? null : this.pickPassTarget(p, dx, dz, 3, 45, this.prefDist(pw));
      if (mate) { h.mate = mate; return this.groundTo(mate, ox, oz, this.arriveFn(pw, h.driven), h.err); }
      const L = lerp(14, 40, pw);
      const P = this.inPitch(ox + dx * L, oz + dz * L);
      if (h.loft) {
        const ax = P.x - ox, az = P.z - oz, d = Math.hypot(ax, az) || 1;
        const v = this.solveLob(ox, oz, ax / d, az / d, Math.max(8, d - 3), 38, 0);
        v[4] = -6; h.point = P; h.variant = 'lofted';
        h.mate = this.reacher(p, P.x, P.z, d / 14 + 0.8);
        return v;
      }
      const v = this.groundToPoint(ox, oz, P.x, P.z, va, h.err);
      h.point = P; h.variant = 'free'; h.mate = this.reacher(p, P.x, P.z, v[4]);
      return v;
    }
    // Lançamento (e cruzamento, da ponta ou do escanteio).
    const corner = this.deadBall === 'corner';
    const wide = corner || (Math.abs(p.z) > PITCH.boxHalfWidth - 6 && p.x * dir > HL - 32);
    const curl = this.curlOf(p, h.loft ? 20 : 32, 14);
    if (wide && !h.free && !(corner && h.aimed)) {
      const type = h.loft ? 'near' : 'high';
      let mate = null;
      if (type === 'near') mate = this.nearPostRunner(p);
      else mate = this.boxTarget(p, dx, dz, pw);
      if (mate) {
        h.mate = mate; h.tag = 'cross'; h.variant = type;
        let tx = mate.x, tz = mate.z;
        if (type === 'near') { tx = dir * (HL - 5); tz = (Math.sign(p.z) || 1) * 2.6; }
        else { const T = clamp(Math.hypot(tx - ox, tz - oz) / 16, 0.7, 1.9); tx += mate.vx * T * 0.7; tz += mate.vz * T * 0.7; }
        return this.crossPlan(ox, oz, tx, tz, type, curl, mate.id, h.cerr);
      }
    }
    if (corner) {
      // Escanteio mirado: o ponto da área na direção, à distância da força.
      const L = lerp(12, 42, pw);
      const P = this.inPitch(ox + dx * L, oz + dz * L, 0.5);
      const type = h.loft ? 'near' : 'high';
      h.point = P; h.tag = 'cross'; h.variant = type;
      h.mate = this.reacher(p, P.x, P.z, 1.6);
      return this.crossPlan(ox, oz, P.x, P.z, type, curl, h.mate ? h.mate.id : -1, h.cerr);
    }
    const elev = h.loft ? PLAYER.pasLobElevLow : PLAYER.pasLobElev;
    const mate = h.free ? null : this.pickPassTarget(p, dx, dz, 12, 55, lerp(16, 42, pw));
    if (mate) {
      h.mate = mate; h.variant = h.loft ? 'low' : '';
      return this.lobToPoint(p, ox, oz, mate.x + mate.vx * 0.8, mate.z + mate.vz * 0.8, elev);
    }
    const L = lerp(PLAYER.pasLobFreeMin, PLAYER.pasLobFreeMax, pw);
    const P = this.inPitch(ox + dx * L, oz + dz * L);
    h.point = P; h.variant = 'free';
    h.mate = this.reacher(p, P.x, P.z, L / 15 + 0.6);
    return this.lobToPoint(p, ox, oz, P.x, P.z, elev);
  },

  // Atacante na área para o cruzamento alto: na direção apontada se houver, e
  // pela força (toque curto: o mais perto, primeiro pau; segurando: o segundo pau).
  boxTarget(p, dx = 0, dz = 0, power = 0.5) {
    const pref = lerp(10, 36, power);
    let best = null, bs = -Infinity;
    for (const m of this.players) {
      if (m.team !== p.team || m === p || m.role === 'GK' || m.sentOff || !this.inAttackBox(m)) continue;
      const tx = m.x - p.x, tz = m.z - p.z, d = Math.hypot(tx, tz);
      if (d < 6) continue;
      let open = 6;
      for (const q of this.players) if (q.team !== p.team && !q.sentOff) open = Math.min(open, Math.hypot(q.x - m.x, q.z - m.z));
      const aim = Math.hypot(dx, dz) > 0.3 ? (tx * dx + tz * dz) / d : 0.5;
      const s = aim * 1.5 + open * 0.25 - Math.abs(d - pref) * 0.05;
      if (s > bs) { bs = s; best = m; }
    }
    return best;
  },

  // Quem ataca o primeiro pau: o companheiro que chega primeiro ao ponto.
  nearPostRunner(p) {
    const dir = attackDir(p.team), x = dir * (HL - 5), z = (Math.sign(p.z) || 1) * 2.6;
    let best = null, bt = Infinity;
    for (const m of this.players) {
      if (m.team !== p.team || m === p || m.role === 'GK' || m.sentOff) continue;
      const t = Math.hypot(m.x - x, m.z - z);
      if (t < bt && t < 16) { bt = t; best = m; }
    }
    return best;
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
  shoot(p, power, aim, kind = 'shot') {
    if (this.throwInBy(p)) { // lateral não se chuta: arremessa para quem está mais à frente
      const m = this.throwTarget ? this.throwTarget(p) : null;
      if (m) this.throwTo(p, m);
      return;
    }
    const dir = attackDir(p.team), gx = dir * HL;
    const k = this.keeper(1 - p.team);
    const sk = this.attr(p, 'shooting');
    const side = Math.abs(aim) > 0.2 ? Math.sign(aim) : this.farSide(k);
    const dGoal = Math.hypot(gx - p.x, p.z);
    const fx = Math.cos(p.facing), fz = Math.sin(p.facing);
    const back = (dx, dz) => (dx * fx + dz * fz) / (Math.hypot(dx, dz) || 1) < -0.1; // de costas para o gol
    const err = (s) => (this.rng() - 0.5) * 2 * s;
    let plan;
    if (kind === 'chip') {
      // Cai a ~0,6 m dentro da linha quando a carga é ~0,65; menos carga cai
      // curto (o goleiro pega), mais carga passa por cima do gol.
      const k = 0.55 + 0.7 * power, rerr = err(0.6 + dGoal * 0.04);
      const tz = side * (GHW - 1.6) * this.rng() + err(0.5);
      plan = (ox, oz) => {
        let dx = gx - ox, dz = tz - oz;
        if (back(dx, dz)) { dx = fx; dz = fz; }
        const d = Math.hypot(dx, dz) || 1;
        // Alcance medido de onde a bola está no contato (a bola anda à frente do pé).
        // Cavadinha gira para trás: sobe, cai e quase não corre depois do quique.
        const v = this.solveLob(ox, oz, dx / d, dz / d, (d + 0.6) * k + rerr, 40);
        v[4] = -14;
        return v;
      };
    } else if (kind === 'finesse') {
      const v = 17 + 8 * power;
      const tz = side * (GHW - 0.4) + err((0.1 + 0.3 * power * power) * dGoal / 12 * (1.15 - 0.4 * sk));
      const ty = 0.8 + this.rng() * 1.0 + err(0.15); // meia altura para cima, longe da mão
      const spin = side * dir * (32 + 10 * power); // curva para o canto
      plan = (ox, oz) => back(gx - ox, tz - oz) ? [fx * v, 1, fz * v, 0] : this.solveShot(ox, oz, gx, tz, ty, v, spin);
    } else {
      // Normal. Velocidade: 0,3 → ~21 m/s; 0,6 → ~26; 1 → ~33. (Com 11 + 22·p o chute
      // médio de longe saía lento e fazia um arco de 3 m para chegar ao gol.)
      const v = 14 + 19 * Math.pow(power, 0.85);
      // Cantos: no meio da rede quando sem mira (longe do goleiro).
      const aimZ = Math.abs(aim) > 0.2 ? side * (GHW - 0.45) : side * (GHW - 1.4);
      const spread = (0.15 + 0.85 * power * power) * Math.max(0.5, dGoal / 12) * (1.2 - 0.4 * sk);
      const tz = aimZ + err(spread);
      // Altura na linha: fraco sai rasteiro, médio a meia altura, forte sobe e às vezes passa do travessão.
      const ty = 0.25 + 0.8 * power + this.rng() * (0.3 + 1.5 * power * power) * Math.min(1.3, dGoal / 14);
      // Curva natural do pé: bem visível no chute médio, quase nenhuma no chute
      // de força (peito do pé, bola reta). A mira já conta com a curva (solveShot).
      plan = (ox, oz) => back(gx - ox, tz - oz) ? [fx * v, 1, fz * v, 0]
        : this.solveShot(ox, oz, gx, tz, ty, v, this.curlOf(p, 16 * (1 - power * 0.8)), 7.2);
    }
    p.kickPower = power;
    this.queueKick(p, kind, plan);
  },

  // Cobrança do humano (falta, pênalti, saída): a mira vem do direcional
  // (lat: -1 a 1, de uma trave à outra na linha do gol, eixo z da tela), a
  // força do tempo segurado e o efeito do RB (kind 'finesse'); LB é a cavadinha.
  setPieceShot(p, power, lat, kind = 'shot') {
    if (kind === 'chip') { this.shoot(p, power, lat, 'chip'); return; }
    const dir = attackDir(p.team), gx = dir * HL;
    const sk = this.attr(p, 'shooting');
    const err = (s) => (this.rng() - 0.5) * 2 * s;
    const fin = kind === 'finesse';
    const sloppy = (0.12 + (fin ? 0.35 : 0.6) * power * power) * (1.2 - 0.5 * sk);
    const tz = clamp(lat, -1, 1) * (GHW - 0.35) + err(sloppy);
    const ty = Math.max(0.2, (fin ? 0.7 + 1.2 * power : 0.35 + 1.7 * power) + err(0.12 + 0.3 * power * power));
    const v = fin ? 17 + 8 * power : 16 + 16 * power;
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
    const s = Math.abs(k.z) > 0.2 ? -Math.sign(k.z) : this.rng() < 0.5 ? -1 : 1;
    return this.rng() < 0.78 ? s : -s;
  },
};

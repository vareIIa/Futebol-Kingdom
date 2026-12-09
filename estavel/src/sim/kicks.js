// Passe, profundidade, lançamento, cruzamento e chute: a perna arma, a bola só
// sai no contato e a mira é refeita de onde a bola está. Métodos da partida.
import { PITCH, BALL, PLAYER } from '../config.js';
import { clamp, turnToward, angleDiff, distPointSeg } from './util.js';
import { attackDir } from './sides.js';
import { chooseFoot } from './attributes.js';
import { pressureOn, balanceOf, kickError } from './execution.js';

const HL = PITCH.halfLength, HW = PITCH.halfWidth, GHW = PITCH.goalHalfWidth;

export const kickMethods = {
  // Arma um chute ou passe: a perna prepara e a bola só sai no instante do
  // contato (kick). kind: 'pass' | 'through' | 'lob' | 'shot'.
  // plan(ox, oz) devolve [vx, vy, vz, efeito] para uma bola que sai de (ox, oz).
  // A mira é refeita no contato, de onde a bola realmente está: é o que mantém
  // o passe preciso mesmo com o jogador correndo e a bola adiantada.
  queueKick(p, kind, plan, mate = null) {
    if (p.kick) return;
    const K = PLAYER.kicks[kind], b = this.ball;
    const side = Math.cos(p.facing) * (b.z - p.z) - Math.sin(p.facing) * (b.x - p.x);
    // Pé: o bom, a não ser que a bola esteja claramente do outro lado (attributes.js).
    // Escolhido antes de mirar: a curva da bola depende do pé.
    const cf = chooseFoot(p, side);
    p.kickFoot = cf.foot; p.kickWeak = cf.weak;
    const v = plan(b.x, b.z);
    p.kick = { kind, plan, mate, t: K.wind, dir: Math.atan2(v[2], v[0]) };
    p.kickKind = kind; p.kickStyle = ''; p.kickWind = K.wind; p.kickDur = K.wind + K.follow; p.kickT = p.kickDur;
    p.kickAng = angleDiff(p.facing, p.kick.dir);
    // Força já no armar (0 a 1): no chute vem da carga (shoot); no passe, da velocidade de saída.
    if (kind !== 'shot' && kind !== 'finesse' && kind !== 'chip') p.kickPower = clamp((Math.hypot(v[0], v[1], v[2]) - 8) / 22, 0, 1);
  },

  // Avança os chutes armados e solta a bola na hora do contato.
  updateKicks(dt) {
    for (const p of this.players) {
      const q = p.kick;
      if (!q) continue;
      if (this.owner !== p) { p.kick = null; p.kickT = Math.min(p.kickT, 0.08); continue; } // desarmado antes
      // O corpo só vira para o chute se o alvo estiver bem fora da frente. Virar
      // sempre brigava com a corrida e dava um tranco no começo do gesto.
      if (Math.abs(angleDiff(p.facing, q.dir)) > 1.0) p.facing = turnToward(p.facing, q.dir, 16 * dt);
      p.kickAng = angleDiff(p.facing, q.dir);
      if ((q.t -= dt) > 0) continue;
      // Bola muito adiantada: espera um instante o pé chegar nela (no máximo 0,12 s).
      if (p.role !== 'GK' && q.t > -0.12 && Math.hypot(this.ball.x - p.x, this.ball.z - p.z) > 0.8) {
        p.kickT = p.kickDur - p.kickWind;
        continue;
      }
      p.kick = null;
      this.crossAim = null; // só o cruzamento (no plan abaixo) marca o ponto de chegada
      const pen = this.deadBall === 'penalty';
      const v = q.plan(this.ball.x, this.ball.z);
      if (!pen) this.kickUnderPressure(p, q, v);
      this.kick(p, v[0], v[1], v[2], v[3] || 0);
      this.ball.topSpin = v[4] || 0; // giro para a frente (+) ou para trás (-): muda o quique
      if (pen) this.penaltyDive(1 - p.team);
      if (q.mate) this.afterPass(p, q.mate);
      if (q.kind === 'shot' || q.kind === 'finesse' || q.kind === 'chip') {
        this.events.push({ type: 'shot', team: p.team, id: p.id, style: q.kind });
        this.lastShot = q.kind; this.lastHow = 'foot';
        // Quem chutou não alcança o próprio chute (a cavadinha, longa, passava pela cabeça dele).
        this.noPickupT = q.kind === 'chip' ? 1.8 : 0.8;
      }
      if (q.tag) this.events.push({ type: q.tag, team: p.team, id: p.id, to: q.mate ? q.mate.id : -1 });
    }
  },

  // O que a situação acrescenta de erro a um passe ou chute já mirado
  // (execution.js): marcador em cima, corpo torto, pé ruim, cansaço e bater de
  // primeira. Livre, equilibrado e com o pé bom, não muda nada.
  kickUnderPressure(p, q, v) {
    const shot = q.kind === 'shot' || q.kind === 'finesse' || q.kind === 'chip';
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
    // A bola sai exatamente de onde está, sem nunca ser reposicionada: mover a
    // bola aqui era o que a fazia "teletransportar" na hora do chute. O goleiro
    // solta das mãos, na altura em que a segura.
    // (Bola no ar é batida de onde está, de primeira.)
    b.vx = vx; b.vy = vy; b.vz = vz; b.spinY = spinY;
    this.noPickupId = p.id; this.noPickupT = 0.3;
    this.lastTouch = p; this.passTarget = null; this.lastHow = 'foot'; this.lastShot = null;
    this.kickSeq = (this.kickSeq || 0) + 1; // o goleiro reage de novo a cada contato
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

  pickPassTarget(p, dx, dz, minDist, maxDist) {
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
      for (const q of this.players) {
        if (q.team !== p.team && distPointSeg(q.x, q.z, p.x, p.z, m.x, m.z) < 1.2) { s -= 0.5; break; }
      }
      if (s > bs) { bs = s; best = m; }
    }
    return best;
  },

  pass(p, dx, dz) {
    const mate = this.pickPassTarget(p, dx, dz, 3, 45);
    if (mate) this.passTo(p, mate);
    else this.queueKick(p, 'pass', () => [dx * 20, 0, dz * 20, 0]);
  },

  // Erro de mira do passe (rad): nível da IA e nota de passe. O humano não tem
  // erro de nível (a mira dele é o direcional).
  passError(p) {
    const human = !this.demo && p === this.controlled;
    const s = (human ? 0 : this.levelOf(p.team).passErr) + Math.max(0, 0.5 - this.attr(p, 'passing')) * 0.08;
    return s > 0 ? (this.rng() - 0.5) * 2 * s : 0;
  },

  passTo(p, mate) {
    const err = this.passError(p), ec = Math.cos(err), es = Math.sin(err);
    this.queueKick(p, 'pass', (ox, oz) => {
      // Mira onde o companheiro vai estar quando a bola chegar (duas voltas bastam),
      // com força para ela chegar a ~10,5 m/s nele: passe firme, que chega. (Com
      // 8,5 m/s o passe parecia fraco e morria antes do companheiro.)
      let tx = mate.x, tz = mate.z, d = 1, v = 11;
      for (let i = 0; i < 2; i++) {
        d = Math.hypot(tx - ox, tz - oz) || 1;
        v = clamp(Math.sqrt(110 + 2 * (BALL.rollDecel + 1) * d), 11.5, 30);
        const t = d / ((v + 10.5) / 2);
        tx = mate.x + mate.vx * t * 0.85; tz = mate.z + mate.vz * t * 0.85;
      }
      d = Math.hypot(tx - ox, tz - oz) || 1;
      const ux = (tx - ox) / d, uz = (tz - oz) / d;
      return [(ux * ec - uz * es) * v, 0, (ux * es + uz * ec) * v, 0];
    }, mate);
  },

  // Passe em profundidade: a bola vai no espaço à frente do companheiro.
  through(p, dx, dz) {
    const dir = attackDir(p.team);
    let best = null, bs = -Infinity;
    for (const m of this.players) {
      if (m.team !== p.team || m === p || m.role === 'GK' || m.sentOff) continue;
      const tx = m.x - p.x, tz = m.z - p.z;
      const d = Math.hypot(tx, tz);
      if (d < 5 || d > 45) continue;
      const cos = (tx * dx + tz * dz) / d;
      if (cos < 0.35) continue;
      const s = cos * 2 + tx * dir * 0.03 - (d / 45) * 0.4;
      if (s > bs) { bs = s; best = m; }
    }
    if (!best) { this.queueKick(p, 'through', () => [dx * 22, 0, dz * 22, 0]); return; }
    this.throughTo(p, best);
  },

  throughTo(p, best) {
    const dir = attackDir(p.team);
    this.queueKick(p, 'through', (ox, oz) => {
      const run = 5 + Math.hypot(best.x - ox, best.z - oz) * 0.3;
      const ax = clamp(best.x + dir * run, -HL + 2, HL - 2) - ox;
      const az = best.z + best.vz * 0.5 - oz;
      const d = Math.hypot(ax, az) || 1;
      const v = clamp(Math.sqrt(90 + 2 * (BALL.rollDecel + 1) * d), 11, 30);
      return [ax / d * v, 0, az / d * v, 0];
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
    else this.queueKick(p, 'lob', () => [dx * 15, 10, dz * 15, 0]);
  },

  lobTo(p, mate) {
    this.queueKick(p, 'lob', (ox, oz) => {
      const dx = mate.x + mate.vx * 0.8 - ox, dz = mate.z + mate.vz * 0.8 - oz;
      const d = Math.max(8, Math.hypot(dx, dz));
      // Lançamento com efeito: curva no ar e, por girar para trás, morde ao cair.
      // A saída é resolvida pela própria física (arrasto e curva): antes a conta
      // ignorava o ar e o lançamento caía uns 5 metros antes do companheiro.
      const v = this.solveLob(ox, oz, dx / d, dz / d, d, 32, this.curlOf(p, 26, 16));
      v[4] = -8;
      return v;
    }, mate);
  },

  // Cruzamento: bola alta e tensa que chega na altura da cabeça de quem ataca a
  // área. Mira um pouco à frente do companheiro para ele chegar de frente nela.
  crossTo(p, mate, tag = 'cross') {
    if (p.kick) return;
    this.queueKick(p, 'lob', (ox, oz) => {
      const d0 = Math.hypot(mate.x - ox, mate.z - oz);
      const T = clamp(d0 / 17, 0.75, 1.6);
      const tx = mate.x + mate.vx * T * 0.7, tz = mate.z + mate.vz * T * 0.7;
      const dx = tx - ox, dz = tz - oz, d = Math.hypot(dx, dz) || 1;
      const h = d / T * (1 + 0.0065 * d); // compensa o arrasto do ar
      const err = (this.rng() - 0.5) * 2 * (1.4 - this.attr(p, 'passing')) * 0.06;
      const c = Math.cos(err), s = Math.sin(err);
      const ux = (dx * c - dz * s) / d, uz = (dx * s + dz * c) / d;
      // Ponto de chegada: quem recebe ataca esse ponto em vez de ir ao encontro da bola.
      this.crossAim = { x: ox + ux * d, z: oz + uz * d, id: mate.id };
      // Cruzamento chicoteado: a bola abre ou fecha conforme o pé, e ainda chega no ponto.
      const spin = this.curlOf(p, 32, 14);
      const [cx, cz] = this.aimWithCurl(ux, uz, spin, T);
      return [cx * h, (1.6 - BALL.radius) / T + 0.5 * BALL.gravity * T * 1.04, cz * h, spin, -4];
    }, mate);
    p.kick.tag = tag;
  },

  afterPass(p, mate) {
    this.passTarget = mate;
    if (p.team === 1) this.autoSwitchPending = true; // passe do adversário: reavalia quem defende
    // Tabela: o meia ou atacante da IA que tocou arranca para receber de volta.
    const dir = attackDir(p.team), rx = p.x * dir;
    if ((this.demo || p !== this.controlled) && (p.role === 'MF' || p.role === 'FW') && rx > -15 && rx < HL - 18
      && p.runCd <= 0 && (mate.x - p.x) * dir > -3 && this.rng() < 0.5) {
      const tx = Math.min(rx + 12, this.offLine[p.team] + 6, HL - 8);
      p.runT = 1.5; p.runX = tx * dir; p.runZ = clamp(p.z * 0.7 + (mate.z - p.z) * 0.2, -HW + 3, HW - 3);
      this.events.push({ type: 'run', team: p.team, id: p.id, giveAndGo: true });
    }
    if (!this.demo && p.team === 0 && mate.role !== 'GK') this.controlled = mate;
  },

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

  farSide(k) {
    const s = Math.abs(k.z) > 0.2 ? -Math.sign(k.z) : this.rng() < 0.5 ? -1 : 1;
    return this.rng() < 0.78 ? s : -s;
  },
};

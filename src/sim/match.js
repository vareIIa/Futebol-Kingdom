// Estado e passo da partida. Não depende de three.js: roda igual no navegador,
// em testes ou (no futuro) num servidor de multiplayer. As mecânicas ficam em
// módulos próprios (condução, chutes, defesa, jogo aéreo, regras) que entram
// como métodos desta classe: quem usa a partida de fora não vê a divisão.
import { Math } from '../core/mat.js';
import { ADIANTA, DOMINIO, BALL, PLAYER, MATCH, MOVE, DIFFICULTY, NOTAS, RUA } from '../config.js';
import { ESTADIO, campoDe } from '../data/campos.js';
import { HL, HW, GHW, GD, PAREDE, QUADRA, usaCampo, naArea } from './campo.js';
import { Ball } from './ball.js';
import { Player } from './player.js';
import { formationOf, sementeDe, teamAttrs, normalizeTeam, paraQuadra } from './squad.js';
import { clamp, makeRng, naMao, passoDe, smoothstep } from './util.js';
import { updateAI, planTeams } from './ai.js';
import { pickChaser } from './ai-defense.js';
import { attackDir, setSidesSwapped } from './sides.js';
import { carryMethods } from './carry.js';
import { adiantaMethods } from './adianta.js';
import { embaixadaMethods } from './embaixada.js';
import { modosMethods } from './modos.js';
import { tempoMethods } from './tempo.js';
import { contaTempos, largaGesto, leBotoes, leGesto } from './comandos.js';
import { dominioMethods } from './dominio.js';
import { kickMethods } from './kicks.js';
import { defenseMethods } from './defense.js';
import { aerialMethods } from './aerial.js';
import { crossMethods } from './crosses.js';
import { acroMethods, updateAcro, voando } from './acrobatics.js';
import { headingMethods } from './heading.js';
import { restartMethods } from './restarts.js';
import { paradaMethods } from './parada.js';
import { saidaMethods } from './saida.js';
import { parede, ruaMethods } from './rua.js';
import { cacador } from './quadra.js';
import { benchMethods } from './bench.js';
import { receiveMethods } from './receive.js';
import { soloMethods } from './solo.js';
import { IDLE_INPUT, daVez, humanoMethods } from './humanos.js';
import { Ledger } from './ledger.js';
import { celebrationMethods } from './celebration.js';
import { orientOffBall } from './offball.js';
import { moodTick, settle } from './moods.js';
import { depoisAnda, depoisMove, tetoDepois } from './after.js';
import { updateQueda } from './queda.js';
import { collideBall, collideGoalFrame, onBounce } from './collide.js';
import { corpos } from './bodies.js';
import { PESO, alcance, avanca, chegada, comPressa, doGoleiro, gira, ritmo, rumoDe } from './motion.js';
import { aponta, guia, rodando, solta } from './direcional.js';
import { rollSquad, swayed } from './attributes.js';
import { estrelasDe, toquesDe } from './skills.js';
import { comandaGoleiro, pesDoGoleiro } from './goleiro-controle.js';

export { attackDir, IDLE_INPUT };


// Tipo de chute pelo modificador segurado (campos podem chegar indefinidos: falso).
const shotKind = (i) => (i.chipHeld ? 'chip' : i.finesseHeld ? 'finesse' : 'shot');

const PATH_DT = 1 / 30, PATH_N = 75; // previsão da bola: 2,5 s

export class Match {
  // teams: [casa, fora] no formato de src/data/teams.js (formação e notas mudam
  // posições e atributos); sem teams, o padrão de sempre.
  // difficulty ('easy' | 'normal' | 'hard'; aceita 'facil'/'dificil') vale para a
  // IA adversária do humano; na demo, para os dois times. levels: [nível do time
  // 0, nível do time 1], para testes. duration: segundos de jogo (dois tempos).
  // users: os humanos (humanos.js), [{ team, lock }]; sem a lista, um só, no time 0.
  // lock: { slot } controla só essa vaga a partida inteira (solo.js).
  // startMinute (0 a 89) e startScore: começa no meio do jogo. startRua: { time, moral, ouro },
  // o mesmo na quadra, com o relógio em segundos.
  // campo: onde se joga e com quantos (data/campos.js), ou o id dele, 'modo@lugar'. regra: como
  // o jogo de quadra acaba, { gols, tempo, moral } (rua.js).
  constructor({ seed = 1, demo = false, teams = null, difficulty = 'normal', levels = null, duration = 0,
    lock = null, users = [{ team: 0, lock }], startMinute = 0, startScore = null, startRua = null, campo = ESTADIO, regra = null, comemora = false } = {}) {
    this.campo = typeof campo === 'string' ? campoDe(campo) : campo;
    this.lados = this.campo.lados; // jogadores de cada lado
    this.comemora = comemora; // o gol para o jogo para a festa (celebration.js); sem ela, segue direto
    usaCampo(this.campo);
    this.chegam(demo ? [] : users); // demo: os dois times são controlados pela IA
    this.startMinute = clamp(startMinute || 0, 0, 89); this.startScore = startScore || [0, 0]; this.startRua = startRua;
    // Nível por time: quem joga ao lado de um humano é 'normal'; o que ele escolheu vale para o time sem nenhum.
    const lv = (d) => ({ facil: 'easy', dificil: 'hard', 'difícil': 'hard', 'fácil': 'easy' }[d] || (DIFFICULTY[d] ? d : 'normal'));
    this.difficulty = lv(difficulty);
    this.levels = levels ? levels.map(lv) : this.hum.map((L) => (L.length ? 'normal' : this.difficulty));
    this.ball = new Ball();
    this.ghost = new Ball();
    const caminho = () => ({ n: PATH_N, x: new Float64Array(PATH_N), y: new Float64Array(PATH_N), z: new Float64Array(PATH_N) });
    this.path = caminho(); this.voo = caminho(); // o da bola, e o de um cruzamento que ainda não saiu (crosses.js)
    this.rec = { id: -1, seq: -1, T: 0, ate: 0, solto: 1, lado: 0, frente: false }; // o encontro de quem recebe com a bola (receive.js)
    this.tick = 0;
    this.livreTick = -9; this.livreEm = 0; // desde quando a bola está solta (carry.js, checkPickup)
    this.kickSeq = 0; this.kickTick = -99; // quantos contatos a mandaram embora, e em que passo foi o último
    this.teams = [0, 1].map((i) => normalizeTeam(teams && teams[i], i)).map((T) => (QUADRA ? paraQuadra(T, this.lados) : T));
    this.players = [];
    let id = 0;
    for (const team of [0, 1]) {
      const T = this.teams[team];
      const meus = formationOf(T.formation).map((s, slot) => {
        const p = new Player(id++, team, slot, s.role, s.x, s.z);
        p.teamAttr = teamAttrs(T.ratings, s.role);
        return p;
      });
      this.players.push(...meus);
      // Jogadores diferentes entre si: atributos individuais em volta da nota do
      // time, altura, força e pé bom/ruim (attributes.js). Na quadra o sorteio é o dos
      // onze do clube e vão os escalados: cada um joga lá o que joga no campo.
      const elenco = T.vao ? formationOf(T.de).map((s) => ({ role: s.role, homeZ: s.z })) : meus;
      rollSquad(makeRng(sementeDe(T, team)), elenco, T.ratings);
      if (T.vao) meus.forEach((p, i) => { const { attrs, height, foot, weakFoot, passada } = elenco[T.vao[i]]; Object.assign(p, { attrs, height, foot, weakFoot, passada }); });
    }
    // Estrelas de drible (1 a 5, skills.js): do atributo sem cansaço, para não
    // mudarem no meio do jogo. O elenco da carreira traz as suas (bench.js, assume).
    for (const p of this.players) p.stars = estrelasDe(p.attrs ? p.attrs.dribbling : 0.5);
    for (const u of this.users) if (u.lock && this.vaga(u.team, u.lock.slot)?.role === 'GK') u.lock = null; // goleiro não se controla
    this.contaHumanos();
    this.plan = this.teams.map((T) => ({ formation: T.formation, tactics: T.tactics })); // o do começo, a que reset volta
    this.regra = QUADRA ? { gols: 0, tempo: 0, moral: true, ...regra } : null;
    this.duration = duration || (QUADRA && this.regra.tempo) || MATCH.duration; // segundos de jogo (os dois tempos)
    this.events = [];
    this.chasers = [null, null];
    this.offLine = [0, 0];
    this.reset(seed);
  }

  reset(seed = 1) {
    usaCampo(this.campo);
    this.rng = makeRng(seed);
    this.score = this.startScore.slice();
    this.time = (this.startMinute / MATCH.displayMinutes) * this.duration;
    for (const u of this.users) u.comeca(this.time);
    this.tiroAte = 0; // até quando a bola é um chute (ou cabeçada) a caminho do gol
    this.kickoffTeam = 0;
    // Dois tempos: no segundo os times trocam de lado (attackDir) e quem não
    // deu a saída no primeiro dá a do segundo.
    this.half = this.startMinute >= 45 ? 2 : 1;
    setSidesSwapped(this.half === 2);
    // Acréscimos: tempo perdido no tempo em curso (s do relógio do jogo), minutos
    // anunciados de cada tempo e se o deste tempo já foi anunciado.
    this.lost = 0; this.added = [0, 0]; this.addedShown = false;
    this.spState = null;
    this.saida = null; this.saidas = 0; this.semente = seed >>> 0; // a saída de bola em curso, quantas já houve, e a semente delas (saida.js)
    this.parada = null; this.corteGol = false; // o lance acabando antes da cobrança (parada.js); corte para a saída já avisado
    this.cardsDue = []; // cartões de faltas com vantagem, à espera da bola parar: [jogador, cor]
    this.cards = [];
    this.rua = QUADRA ? this.comecaRua(this.startRua) : null;
    for (const p of this.players) { p.yellow = 0; p.sentOff = false; }
    this.ledger = null;
    this.lineUp();
    // Começou no meio: os outros já correram o que ficou para trás.
    if (this.startMinute > 0) for (const p of this.players) if (!this.users.some((u) => this.soloPlayer(u) === p)) this.wearFrom(p, this.startMinute / 90);
    this.ledger = new Ledger(this);
    this.kickoff(this.half - 1, this.startMinute % 45 > 0);
  }

  // ---------- consultas ----------

  vaga(team, slot) { return this.players[team * this.lados + slot]; }
  // null: no golzinho não há goleiro.
  keeper(team) { const p = this.vaga(team, 0); return p.role === 'GK' ? p : null; }
  levelOf(team) { return DIFFICULTY[this.levels[team]]; }
  possessionTeam() { return this.owner ? this.owner.team : (this.lastTouch ? this.lastTouch.team : -1); }

  inAttackBox(p) { return naArea(p.x, p.z, attackDir(p.team)); }
  inOwnBox(p) { return naArea(p.x, p.z, -attackDir(p.team)); }

  // Onde p encontra a bola: o primeiro ponto do caminho dela em que ele chega a tempo (no ar, já à
  // altura da cabeça, ou do peito para quem vai dominar). Se não chega por menos de um passo, vai
  // aonde menos falta, em vez de sair atrás dela; t é o do fim do caminho quando ele não chega.
  // Rolando, olha de 0,1 em 0,1 s: com a leitura mais fina a defesa chegava a tudo, e o jogo
  // perdia um quarto das finalizações. (Quem recebe um passe escolhe com mais calma: receive.js.)
  intercept(p) {
    const b = this.ball, P = this.ballPath(), ar = b.y > 0.4 || b.vy > 1, top = ar ? (this.prefersControl(p) ? DOMINIO.peito.ate - 0.1 : PLAYER.headTop) : 9;
    let k = P.n - 1, falta = 1;
    for (let i = ar ? 0 : -1; i < P.n; i += ar ? 1 : 3) {
      const x = i < 0 ? b.x : P.x[i], z = i < 0 ? b.z : P.z[i], t = (i + 1) * PATH_DT;
      if (i >= 0 && P.y[i] > top) continue;
      const f = this.faltaAte(p, x, z, t);
      if (f <= 0) return { x, z, t };
      if (f < falta) { falta = f; k = i; }
    }
    return { x: k < 0 ? b.x : P.x[k], z: k < 0 ? b.z : P.z[k], t: P.n * PATH_DT };
  }

  // Quanto falta (m) para p, no pique e do embalo em que está, chegar a (x, z) em t segundos.
  faltaAte(p, x, z, t) {
    const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
    return d <= 0.4 ? 0 : d - 0.4 - alcance(p, dx / d, dz / d, this.topSpeedOf(p), t, p.role === 'GK' ? doGoleiro().go : 1);
  }

  // Corre ao encontro da bola no ponto t de intercept: passa por ele andando, sem frear em cima dela.
  meet(p, t, dt) { this.steerTo(p, t.x, t.z, PLAYER.sprintSpeed, dt, 3.2); }

  // Trajetória prevista da bola (a mesma física, em passos de 1/30 s, com o quique e o efeito),
  // refeita quando ela muda e compartilhada por todos que precisam dela.
  ballPath() {
    const P = this.path, g = this.ghost, b = this.ball;
    if (P.bx === b.x && P.by === b.y && P.bz === b.z && P.vx === b.vx && P.vy === b.vy && P.vz === b.vz) return P;
    g.x = P.bx = b.x; g.y = P.by = b.y; g.z = P.bz = b.z; g.vx = P.vx = b.vx; g.vy = P.vy = b.vy; g.vz = P.vz = b.vz;
    g.spinY = b.spinY; g.topSpin = b.topSpin; g.decel = this.owner ? BALL.dribbleDecel : BALL.rollDecel;
    for (let i = 0; i < P.n; i++) {
      const vy = g.vy;
      g.step(PATH_DT);
      if (vy < -1 && g.vy > 0) onBounce(g, null);
      if (PAREDE) parede(g);
      P.x[i] = g.x; P.y[i] = g.y; P.z[i] = g.z;
    }
    return P;
  }

  // ---------- movimento ----------

  // Quanto pesa o corpo de p agora (motion.js): com a bola ele é mais lento para
  // mudar; na condução curta e cercando, mais ágil; sem pressa, usa pouca força;
  // e cada um tem a sua nota.
  pesoDe(p) {
    const T = p === this.owner && !naMao(p) ? (p.travado ? MOVE.lado : p.close || p.shield ? MOVE.close : MOVE.ball) : p.role === 'GK' ? doGoleiro() : p.jockey ? MOVE.jockey : PESO;
    const K = comPressa(T, p.pressa, this.peso || (this.peso = {})), leva = p === this.owner && !naMao(p) ? this.nota(p, 'leva') : 1;
    K.go *= this.nota(p, 'arranca'); K.brake *= this.nota(p, 'freia') * leva; K.lat *= this.nota(p, 'vira') * leva; K.yaw *= this.nota(p, 'gira') * (0.5 + 0.5 * leva);
    K.topo = this.nota(p, 'pique');
    return K;
  }

  // Com que pressa ele se mexe agora (p.pressa, 0 a 1). Quem está no lance usa o corpo todo;
  // quem marca, cobre ou corre por um passe, boa parte dele; quem só se ajeita no bloco anda
  // como quem trota. Sobe depressa e cai aos poucos: ninguém troca de jeito a cada passo.
  apressa(p, speed, dt) {
    const b = this.ball;
    const lance = p === this.owner || p === this.passTarget || p === this.chasers[p.team] || !!p.hum
      || p.jockey || p.helpPress || p.busy || (p.role === 'GK' && Math.abs(b.x - p.x) < 34);
    const perto = p.mark || p.cover || p.tacPress || p.exit || p.runT > 0 || p.callT > 0 || p.burstT > 0 || p.depT >= 0;
    const u = lance ? 1 : Math.max(perto ? 0.55 : 0, 0.75 * smoothstep(PLAYER.jogSpeed, PLAYER.sprintSpeed, speed));
    p.pressa += (u - p.pressa) * (1 - Math.exp(-dt / (u > p.pressa ? 0.07 : 0.45)));
  }

  steer(p, dx, dz, speed, dt) { this.anda(p, dx, dz, this.ritmo(p, speed), dt); }

  // A quanto p anda quando quer andar a speed: cansado, perde parte da arrancada; e a nota de cada um (0,5: a de sempre).
  ritmo(p, speed) {
    if (speed > PLAYER.jogSpeed) speed = PLAYER.jogSpeed + (speed - PLAYER.jogSpeed) * (0.35 + 0.65 * p.stamina);
    speed *= this.piqueDe(p, speed);
    if (this.rua && p === this.owner && speed > PLAYER.jogSpeed && !this.campo.goleiro) speed = PLAYER.jogSpeed + (speed - PLAYER.jogSpeed) * RUA.pique;
    if (p.raca > this.time) speed *= RUA.raca[1]; // na quadra: perdeu a bola e volta atrás dela, ou passou pelo marcador (rua.js)
    if (p !== this.owner || this.deadBall || naMao(p) || p.cedeN > 0) return speed;
    if (this.ball.y > PLAYER.bolaAlta) return this.comABola(p, speed); // (dominio.js)
    return speed * (1 - PLAYER.esperaBola * this.passouDaBola(p));
  }

  // Quanto a nota de velocidade muda quem quer correr a v m/s: trotando nada, no pique tudo.
  piqueDe(p, v) { return 1 + (this.nota(p, 'pique') - 1) * smoothstep(PLAYER.jogSpeed - 0.7, PLAYER.sprintSpeed * PLAYER.dribbleFactor, v); }

  // Quanto quem conduz passou da bola (0: ela está à frente; 1: atrás do corpo). Ele segura o
  // passo até ela voltar à frente, em vez de ir tocando nela às costas.
  passouDaBola(p) {
    const b = this.ball;
    return smoothstep(0.08, -0.22, (b.x - p.x) * Math.cos(p.facing) + (b.z - p.z) * Math.sin(p.facing));
  }

  // Anda na direção (dx, dz) a exatos speed m/s.
  anda(p, dx, dz, speed, dt) {
    this.apressa(p, speed, dt);
    const len = Math.hypot(dx, dz);
    let tx = 0, tz = 0;
    if (len > 1e-4 && speed > 0) { tx = dx / len * speed; tz = dz / len * speed; }
    p.tvx = tx; p.tvz = tz;
    const K = this.pesoDe(p);
    avanca(p, tx, tz, K, dt);
    gira(p, rumoDe(p, tx, tz), K.yaw, dt); p.miraK = 0;
  }

  // Quem joga corre para onde o analógico aponta (rumo ang; null: solto), até speed m/s. Com a bola, o rumo não muda
  // num instante: vai atrás do analógico com o que o corpo aguenta, a partir do toque (direcional.js). Sem ela, quem
  // marca não pode chegar atrasado: ele responde na hora, e a curva é a do peso do corpo. Só quem roda o analógico
  // sem parar vai atrás do rumo pedido, e corre em círculo em vez de girar no lugar.
  corre(p, ang, speed, dt, pede = false) {
    const bola = this.owner === p, novo = this.tick - p.gEm > 1 || p.gL <= 0;
    p.gEm = this.tick;
    if (novo) solta(p, p.facing, p.vx, p.vz);
    // (Soltou o analógico, ou quis ir mais devagar, com a bola adiantada: primeiro chega nela. Frear ali era esticar
    // a perna até ela.)
    const voa = bola && !novo && !this.deadBall && p.tp && p.tp.longo && p.tp.n > 1 ? p.tp : null;
    p.gPara = !voa ? 0 : ang === null || speed <= 0 ? 1 : speed < voa.vel - 0.2 ? 2 : 0;
    if (p.gPara === 1) { ang = p.gA; speed = p.gL; } else if (p.gPara) p.gT = voa.vel;
    if (ang === null || speed <= 0) { p.gL = 0; this.steer(p, 0, 0, 0, dt); return; }
    aponta(p, ang, novo || p.gPara === 1, dt);
    const livre = !bola && !rodando(p); // (p.gModo é zerado a cada passo)
    p.gModo = bola ? (p.close || p.shield ? 3 : 2) : livre ? 0 : 1; p.gL = speed;
    if (livre) { solta(p, p.facing, p.vx, p.vz); this.steer(p, Math.cos(ang), Math.sin(ang), speed, dt); return; }
    p.gK = this.nota(p, 'gira') * (bola ? this.nota(p, 'leva') : 1);
    let falta = bola && p.tp ? p.tp.n - 1 : -1;
    const b = this.ball;
    if (bola && p.adiN > 0 && falta < 0) falta = this.alcancaAdiante(p); // (adiantou: corre para onde a alcança)
    // (Pediu passe, chute ou drible com ela adiantada: aperta o passo para chegar logo.)
    if (pede && bola && Math.hypot(b.x - p.x, b.z - p.z) > PLAYER.footReach) p.gL = Math.max(speed, PLAYER.sprintSpeed);
    // Bola que fugiu do pé (domínio ruim, dividida): vai buscá-la antes de virar para onde o analógico aponta.
    if (bola && falta < 0 && Math.hypot(b.x - p.x, b.z - p.z) > PLAYER.footReach) { falta = 15; p.gX = b.x + b.vx * 0.25; p.gZ = b.z + b.vz * 0.25; }
    const v = guia(p, p.speed, falta, dt, p);
    this.steer(p, Math.cos(p.gA), Math.sin(p.gA), v, dt);
    p.gF = v > 0.05 ? Math.hypot(p.tvx, p.tvz) / v : 1;
  }

  // Segue no embalo em que está (passe ou chute armado na corrida).
  coast(p, dt) {
    p.tvx = p.vx; p.tvz = p.vz; p.ax = 0; p.az = 0;
    p.x += p.vx * dt; p.z += p.vz * dt;
    gira(p, rumoDe(p, p.vx, p.vz), 1, dt); p.miraK = 0;
  }

  // Vai até (x, z) e chega freando andando; vf: velocidade com que quer passar por
  // lá (quem corre para a bola não para em cima dela).
  steerTo(p, x, z, maxSpeed, dt, vf = 0) {
    const dx = x - p.x, dz = z - p.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.15 && !vf) this.steer(p, 0, 0, 0, dt);
    else this.steer(p, dx, dz, Math.min(maxSpeed, chegada(d, vf, p.pressa)), dt);
  }

  // Corpo virado para (x, z) enquanto anda: manda no giro deste passo no lugar do steer.
  face(p, x, z, dt, k = 0.8) { this.faceAng(p, Math.atan2(z - p.z, x - p.x), dt, k); }

  faceAng(p, ang, dt, k = 0.8) { p.facing = p.pFacing; p.w = p.pw; gira(p, ang, k, dt); p.mira = ang; p.miraV = 0; p.miraK = k; }

  // ---------- posse e chutes ----------


  // Bola solta e rápida batendo no corpo de alguém (collide.js): perna rebate,
  // peito amortece, cabeça rebate mais; rasteira, quem está livre estica a perna.
  // Bola que dá para dominar não chega aqui: o checkPickup já a entregou.
  ballHitsBody(dt) {
    const b = this.ball;
    const speed = Math.hypot(b.vx, b.vy, b.vz);
    if (speed < 7) return;

    const hit = collideBall(b, this.players, {
      rng: this.rng, dt,
      skip: (p) => p.sentOff || p.action === 'header' || p.action === 'acro' || (p.id === this.noPickupId && this.noPickupT > 0)
        || (naMao(p) && this.inOwnBox(p)) // o goleiro na área usa as mãos (checkPickup)
        // Quem consegue dominar essa bola não leva bolada: vai dominá-la quando chegar.
        || this.vaiDominar(p) || this.deixaPassar(p),
      legReach: (p) => (p.busy ? 0 : PLAYER.legStretch),
    });
    if (hit) this.espirrou(hit.player, hit.part, speed);
  }
  espirrou(p, part, speed) {
    this.events.push({ type: 'deflect', team: p.team, id: p.id, part, speed });
    this.noVolleyT = 0.7; // bola espirrada não vira voleio de quem está colado
    this.touch(p, 0.25);
    this.lastHow = 'other'; this.lastShot = null;
    this.tiroAte = 0;
  }

  setOwner(p) {
    this.touchIn = null; this.ownSince = this.time;
    if (this.owner) this.owner.adiN = 0;
    p.adiN = 0;
    if (this.possessionTeam() === 1 - p.team) for (const u of this.hum[1 - p.team]) u.autoSwitchPending = true; // perdeu a bola
    this.owner = p; this.lastTouch = p; this.passTarget = null; this.crossAim = null;
    this.offside = null;
    this.forceTouch = true; // primeiro toque: domina a bola na hora
    this.firstTouch = true; // pode ser direcionado (carryBall)
    this.ball.spinY = 0;
    p.aiT = 0.25 + this.rng() * 0.3; p.aiDx = 0; p.aiDz = 0; p.holdT = 0;
    this.takeControl(p);
  }

  // ---------- passo de simulação ----------

  // inputs: o comando de cada humano, pelo número dele (o que faltar é nenhum).
  step(dt, ...inputs) {
    const e0 = this.events.length;
    if (this.phase === 'fulltime') { this.savePrev(); return; }
    usaCampo(this.campo);
    for (const u of this.users) u.input = inputs[u.n] || IDLE_INPUT;
    this.U = this.users[0] || this.ninguem; // (dentro do passo, igual nas duas máquinas)
    this.advance(dt);
    if (this.rua) this.contaMoral(e0);
    moodTick(this, dt, e0); // reações do lance (moods.js), só para o desenho
    this.ledger.tick(dt, e0); // súmula: só lê o que aconteceu neste passo
    this.U = this.users[this.local] || this.U;
  }

  savePrev() {
    for (const p of this.players) p.savePrev();
    this.ball.savePrev();
  }

  advance(dt) {
    this.savePrev();
    setSidesSwapped(this.half === 2); // o lado é global (desenho e IA leem attackDir)
    this.tick++;

    this.noPickupT -= dt;
    if (this.noVolleyT > 0) this.noVolleyT -= dt;
    if (this.protectT > 0) this.protectT -= dt;
    for (const p of this.players) {
      p.gModo = 0; p.travado = p.disfarce = false; // (só valem no passo em que quem joga os pede: corre, modos.js)
      if (p.kickT > 0) p.kickT -= dt;
      if (p.tackleCd > 0) p.tackleCd -= dt;
      if (p.skillCd > 0) p.skillCd -= dt;
      if (p.touchT > 0) p.touchT -= dt;
      if (p.touchCd > 0) p.touchCd -= dt;
      if (p.cedeT > 0) p.cedeT -= dt;
      if (p.feintT > 0) p.feintT -= dt;
      if (p.downT > 0) p.downT -= dt;
      if (p !== this.owner) { p.tp = null; p.cedeN = 0; }
      if (p.boostT > 0) p.boostT -= dt;
      if (p.diveT > 0) p.diveT -= dt;
      if (p.headCd > 0) p.headCd -= dt;
      if (p.runCd > 0) p.runCd -= dt;
      if (p.jockeyT > 0) p.jockeyT -= dt;
      if (p.kickLock > 0) p.kickLock -= dt;
      if (p.gkJumpT > 0) p.gkJumpT -= dt;
      depoisAnda(this, p, dt); // acabou de bater na bola (after.js)
    }

    if (this.parada) { this.stepParada(dt); return; }
    if (this.phase === 'goal') {
      const b = this.ball;
      b.step(dt);
      b.vx *= 0.9; b.vz *= 0.9;
      b.x = clamp(b.x, -HL - GD + 0.3, HL + GD - 0.3);
      b.z = clamp(b.z, -GHW + 0.2, GHW - 0.2);
      this.updateCelebration(dt); // celebration.js: quem marcou é comandado, os outros vão até ele (e seguram phaseT)
      this.phaseT -= dt;
      if (!this.corteGol && this.phaseT <= 3.5 * dt) { this.corteGol = true; this.events.push({ type: 'cut' }); }
      if (this.phaseT <= 0) {
        this.corteGol = false; this.festa = null;
        if (this.rua && this.ruaAcabou()) this.acaba(); else this.kickoff(this.kickoffTeam, true);
      }
      return;
    }

    if (this.phase === 'kickoff' || this.phase === 'restart') {
      if (this.benchDue) this.benchStop(); // trocas pedidas e as do técnico da IA (bench.js)
      this.repairSetPiece(); // a falta é marcada no meio do passo: o resto do passo podia tirar a bola de quem cobra
      if (this.saida) this.aquece(dt); // antes do apito (saida.js)
      else settle(this, dt); // quem não cobra freia andando (moods.js)
      this.attachBall(dt);
      this.phaseT -= dt;
      if (this.phaseT <= 0) { this.phase = 'play'; if (this.saida) this.apita(); }
      return;
    }

    // Na saída, no campo, o relógio espera a bola rolar.
    if (!this.saida || QUADRA) this.time += dt;
    if (this.deadBallT > 0 && (this.deadBallT -= dt) <= 0) {
      this.deadBall = null;
      for (const p of this.players) p.wall = false; // cobrança demorou: a barreira se desfaz
    }
    for (const p of this.players) {
      const s = p.speed;
      if (s > PLAYER.jogSpeed + 0.6) p.stamina = Math.max(0, p.stamina - PLAYER.staminaDrain * this.nota(p, 'cansa') * dt);
      else p.stamina = Math.min(p.fit, p.stamina + (s < 1 ? PLAYER.staminaRest : PLAYER.staminaJog) * this.nota(p, 'descansa') * dt);
      this.tire(p, dt);
    }
    this.strain();
    this.computeRoles(dt);
    for (const p of this.players) p.sway = PLAYER.attrSway;
    this.cadaHumano((u) => { this.updateSolo(dt, u.input); this.trackHeld(dt); });
    this.benchWait(dt);
    this.updateSetPiece(dt);
    pesDoGoleiro(this);
    this.cadaHumano((u) => this.updateUser(dt, u.input));
    const order = this.updateOrder();
    for (const p of order) if (!p.hum) { if (this.saida && p !== this.owner) this.esperaBola(p, dt); else updateAI(this, p, dt); }
    for (const p of order) this.updateAction(p, dt);
    // Decidiu alguma coisa e não andou neste passo (um passe que não saiu): segue
    // no embalo. Sem isto o corpo congelava um quadro com a velocidade de antes.
    for (const p of this.players) if (!p.busy && p.x === p.px && p.z === p.pz && p.speed > 0.05) this.coast(p, dt);
    corpos(this, dt); // corpos que se encontram (bodies.js)
    this.updateDuels(dt);
    this.holdSetPieceTaker(dt); // bola parada: quem cobra não sai do lugar
    if (this.saida) this.esperaSaida(dt); // e na saída cada time fica no seu campo
    const LX = PAREDE ? HL - PLAYER.radius : HL + 2, LZ = PAREDE ? HW - PLAYER.radius : HW + 2;
    for (const p of this.players) {
      p.x = clamp(p.x, -LX, LX); p.z = clamp(p.z, -LZ, LZ);
    }
    this.passadas(dt);

    this.updateKicks(dt);
    this.ball.decel = BALL.rollDecel;
    if (this.owner) { this.carryBall(dt); if (PAREDE) this.naParede(); }
    else {
      const b = this.ball, vy0 = b.vy, lt = this.lastTouch, ks = this.kickSeq;
      b.step(dt);
      if (vy0 < -1 && b.vy > 0) onBounce(b, this.rng); // quique com efeito
      // Trave e travessão de verdade: o que acontece depende de onde a bola pega.
      const fr = collideGoalFrame(b, dt, this.rng);
      if (fr) this.events.push({ type: 'post', hit: fr.hit, speed: fr.speed });
      if (PAREDE) this.naParede();
      if (!this.parada && !this.bateNoAr() && !this.planVolleys(dt)) this.checkPickup(); // quem já está no gesto bate antes de alguém dominar
      if (!this.owner && this.phase === 'play') this.planejaCabeca();
      // Ninguém dominou nem cabeceou neste passo: a bola ainda pode bater em alguém.
      if (!fr && !this.owner && this.phase === 'play' && this.lastTouch === lt && this.kickSeq === ks) this.ballHitsBody(dt);
    }
    this.checkBounds();
    if (this.phase === 'play') this.updateAdvantage(dt);
    this.animFields(dt);
    if (this.rua) { this.stepRua(dt); return; }

    // Fim de cada tempo: um minuto antes o acréscimo é anunciado (tempo perdido
    // em gols, faltas e bola fora, restarts.js); depois dele, espera o lance de
    // perigo acabar (até MATCH.stoppage s).
    const perMin = this.duration / MATCH.displayMinutes; // segundos reais por minuto do relógio
    if (this.phase === 'play' && !this.addedShown && this.time >= this.fimDoTempo() - perMin) this.announceAdded();
    const endAdded = this.fimDoTempo();
    if (this.phase === 'play' && this.time >= endAdded && (this.time >= endAdded + MATCH.stoppage || this.calmBall())) {
      // Apito: o lance ainda para (parada.js), e só então vira o tempo ou acaba o jogo.
      this.stopPlay({ kind: 'end' });
      this.events.push({ type: 'whistle', half: this.half });
    }
  }

  // Quando acaba o tempo em curso (s), com o acréscimo já anunciado; e se já passou.
  fimDoTempo() { return (this.half === 1 ? this.duration / 2 : this.duration) + (this.addedShown ? this.added[this.half - 1] * (this.duration / MATCH.displayMinutes) : 0); }
  acabouOTempo() { return !this.rua && this.time >= this.fimDoTempo(); }

  // Passada: pela distância andada. Arrancando, freando ou virando, os passos são curtos e
  // rápidos (com a bola, quem acerta o passo é a condução: carry.js, planTouch).
  passadas(dt) {
    for (const p of this.players) {
      if (voando(p) || (p.action === 'queda' && p.quedaT < p.quedaS)) continue; // (no ar e no chão as pernas não andam)
      p.stride += (p === this.owner ? Math.PI * p.speed / passoDe(p, p.speed, true) : ritmo(p, !p.busy)) * dt;
    }
  }

  // Ordem de atualização dos jogadores. Quem é atualizado primeiro levava
  // vantagem grande (na versão anterior, 280 x 235 finalizações em 40 partidas
  // com o time 0 primeiro e 216 x 310 invertendo a ordem): por padrão a ordem
  // alterna a cada passo. orderMode 0: time 0 primeiro; 1: time 1 primeiro.
  updateOrder() {
    const mode = this.orderMode ?? 2;
    if (mode === 0 || (mode === 2 && !(this.tick & 1))) return this.players;
    return this.playersFlip ||= [...this.players.slice(this.lados), ...this.players.slice(0, this.lados)];
  }

  // Bola longe das áreas e sem chute a caminho: dá para apitar o fim do tempo.
  calmBall() {
    const b = this.ball;
    return Math.abs(b.x) < HL - 25 || (b.speed < 6 && !this.owner && Math.abs(b.x) < HL - 16);
  }

  halftime() {
    this.events.push({ type: 'halftime', score: this.score.slice() });
    this.half = 2;
    this.time = this.duration / 2; // o relógio recomeça do 45:00
    this.lost = 0; this.addedShown = false;
    setSidesSwapped(true);
    this.advantage = null;
    for (const p of this.players) { p.fit = this.restFit(p); p.stamina = Math.min(p.fit, p.stamina + 0.5); } // intervalo
    this.kickoff(1);
  }

  // Campos derivados para a animação: duração da ação em curso (detecta ação
  // nova ou recomeçada) e goleiro recuando de costas.
  animFields(dt) {
    orientOffBall(this, dt); // quem está sem a bola anda virado para o jogo (offball.js)
    for (const p of this.players) {
      if (p.action !== p.prevAction || p.actionT > p.prevActionT + 1e-6) p.actionDur = Math.max(dt, p.actionT + dt);
      if (p.action === 'none') p.actionDur = 0;
      p.prevAction = p.action; p.prevActionT = p.actionT;
      // A forma do bote vale durante ele e na recuperação que vem depois.
      if (p.action !== 'tackle' && p.action !== 'recover') p.tackleKind = '';
      const s = p.speed;
      p.backpedal = p.role === 'GK' && s > 0.8 && (p.vx * Math.cos(p.facing) + p.vz * Math.sin(p.facing)) < -0.5 * s;
    }
  }

  // Quem de cada time vai na bola quando o time não tem a posse.
  computeRoles(dt) {
    for (const team of [0, 1]) {
      this.offLine[team] = this.offsideLineFor(team);
      this.chasers[team] = null;
      if (this.owner && this.owner.team === team) continue;
      if (!this.owner && this.passTarget && this.passTarget.team === team) continue;
      this.chasers[team] = (QUADRA ? cacador : pickChaser)(this, team);
    }
    // Pressão do companheiro (finesse segurado sem a bola): o segundo mais bem
    // colocado (o primeiro costuma ser o controlado) vai em cima de quem tem a bola.
    for (const p of this.players) p.helpPress = false;
    this.cadaHumano((u) => {
      if (!u.input.finesseHeld || !this.owner || this.owner.team === u.team) return;
      const r = this.switchRanking().find((e) => !e.p.hum && !e.p.busy);
      if (r) r.p.helpPress = true;
    });
    planTeams(this, dt);
  }

  updateUser(dt, input) {
    // Para o placar e os indicadores: força do passe segurado e ponto mirado.
    this.passCharge = 0; this.aimPoint = null;
    // Goleiro com a bola na mão: os botões são outros (goleiro-controle.js).
    if (this.controlled && this.controlled.role === 'GK' && comandaGoleiro(this, input, dt)) return;
    if (!this.controlled) return;
    if (this.buf && (this.buf.t -= dt) <= 0) this.buf = null;
    if (input.passPressed || input.throughPressed || input.lobPressed || input.shootReleased) this.pediuEm = this.tick;
    input = this.leTempo(this.controlled, input);
    // No controle, LB só troca de jogador (chega como switchPressed e lobPressed
    // juntos); no teclado a mesma tecla faz lançamento com a bola e troca sem ela.
    input = this.pedeNoAr(input);
    const lobPressed = input.lobPressed && !input.switchPressed;
    if (this.autoSwitchPending) { this.autoSwitchPending = false; this.autoSwitchNow(); }
    if (input.lobPressed && this.owner !== this.controlled && !this.lock) this.switchControl();
    // Sem a bola, um empurrão do analógico direito escolhe quem controlar pela direção.
    const fl0 = Math.hypot(input.flickX || 0, input.flickZ || 0);
    if (fl0 < 0.3) this.flickArmed = true;
    else if (fl0 > 0.5 && this.flickArmed && this.owner !== this.controlled && this.passTarget !== this.controlled && !this.lock) {
      this.flickArmed = false;
      this.switchToward(input.flickX / fl0, input.flickZ / fl0);
      input = { ...input, flickX: 0, flickZ: 0 }; // não vira drible guardado
    }
    const p = this.controlled;
    if (this.skillQueued > 0 && (this.skillQueued -= dt) <= 0) this.skillCmd = null;
    // Finta de chute: o soltar do botão de chute que vem depois é engolido.
    if (this.swallowShot) {
      if (input.shootReleased || !input.shootHeld) this.swallowShot = false;
      input = { ...input, shootHeld: false, shootPressed: false, shootReleased: false };
    }

    let mx = input.moveX, mz = input.moveZ;
    let len = Math.hypot(mx, mz);
    if (len > 1) { mx /= len; mz /= len; len = 1; }
    const moving = len > 0.02; // a zona morta do analógico já foi tratada na entrada
    p.wishX = moving ? mx : 0; p.wishZ = moving ? mz : 0;
    // Analógico direito (no teclado, U + WASD) e botões de ombro: que drible ele pede agora, ou para onde
    // quer adiantar a bola (comandos.js, docs/dribles.md).
    const ang = Math.atan2(mz, mx);
    let drible = this.leDrible(p, input, moving, ang);
    this.desiste(p, input);
    const finta = this.pedeFinta(p, input, moving, ang);
    if (finta) { drible = finta; input = { ...input, passPressed: false, shootHeld: false, shootPressed: false, shootReleased: false }; }
    p.kickHold = 0;

    // Bola parada do humano: não sai do lugar; o direcional mira.
    if (this.setPieceLock(p)) {
      this.userSetPiece(p, input, dt, moving ? mx / len : 0, moving ? mz / len : 0, moving, lobPressed);
      return;
    }

    p.jockey = false; p.shield = false;
    if (p.busy) {
      if (p.action !== 'skill' && p.action !== 'header') { this.charge = 0; return; }
      // No meio de um drible: gestos dos compostos, emendas e comandos guardados
      // (outro drible, passe, ou o chute que já vai carregando).
      if (p.action === 'skill' && p.sk && this.owner === p) this.skillGesture(p, drible, p.sk.def.seguraRT ? !!input.sprint && !moving : this.gesto.fora);
      else if (drible) { this.skillQueued = PLAYER.sklQueue; this.skillCmd = drible; }
      if (input.passPressed) this.buf = { kind: 'pass', t: 0.6, at: this.tick };
      else if (input.throughPressed) this.buf = { kind: 'through', t: 0.6, at: this.tick };
      else if (lobPressed) this.buf = { kind: 'lob', t: 0.6, at: this.tick };
      if (input.shootReleased && this.charge > 0) {
        this.buf = { kind: 'shoot', t: 0.6 };
        this.bufPower = Math.max(0.15, this.charge); this.bufKind = shotKind(input);
        this.charge = 0;
      } else if (input.shootHeld) this.charge = Math.min(1, this.charge + dt / PLAYER.chargeTime);
      return;
    }
    // Acabou de chutar parado (ou de cobrar bola parada): termina o gesto no lugar,
    // freando, antes de sair atrás da bola. Os botões ficam guardados.
    if (p.kickLock > 0 && this.owner !== p) {
      if (!depoisMove(this, p, dt)) this.steer(p, 0, 0, 0, dt);
      if (input.passPressed) this.buf = { kind: 'pass', t: 0.6, at: this.tick };
      else if (input.throughPressed) this.buf = { kind: 'through', t: 0.6, at: this.tick };
      if (input.shootHeld) this.charge = Math.min(1, this.charge + dt / PLAYER.chargeTime);
      return;
    }
    if (p.kickPrim) { this.coast(p, dt); return; } // vai tocar de primeira: não muda o passo até a bola chegar
    if (p.volleyQ) { this.firmaVoleio(p, dt); return; }
    if (this.buf && this.buf.acro && this.finalizaNoAr(p, dt)) return;
    const hasBall = this.owner === p;
    p.close = input.closeHeld && !input.sprint;
    const solta = hasBall && p.adiN > 0; // adiantou a bola: corre atrás dela sem nada no pé
    let top = (input.sprint ? PLAYER.sprintSpeed : solta && p.adiK < 3 ? PLAYER.runSpeed : PLAYER.jogSpeed) * (hasBall && !solta ? PLAYER.dribbleFactor * this.nota(p, 'conduz') : 1);
    if (p.close) top = PLAYER.jogSpeed * (hasBall ? PLAYER.closeFactor : 0.85);
    // Saída de drible: segura por um instante a velocidade que o jogador já tem
    // (a arrancada da ficha do drible), mas nunca acelera além dela. Antes o teto
    // ia direto ao pique e a pedalada dava velocidade de graça (auditoria D1).
    // (steer multiplica pela nota de velocidade: divide antes, senão o teto subia a cada passo.)
    else if (hasBall && p.boostT > 0) top = Math.max(top, Math.min(PLAYER.sprintSpeed * 1.05, p.speed) / this.piqueDe(p, p.speed));
    top *= tetoDepois(p); // saindo do chute (after.js)
    // Proteção: com a bola, cercar com um marcador perto vira corpo entre ele e a bola.
    const marker = hasBall && p.close ? this.shieldFrom(p) : null;
    if (marker) top = PLAYER.jogSpeed * PLAYER.shieldFactor;
    const foe = this.owner && this.owner.team !== p.team ? this.owner : null;

    // Passe vindo para ele: vai ao encontro dela aconteça o que acontecer, e o direcional
    // só escolhe onde e para que lado ele a domina (receive.js). Bola solta por perto: sem
    // direção apertada ele corre sozinho para ela; com direção, o comando é puxado para lá
    // (a não ser que o jogador esteja se afastando).
    const bd = Math.hypot(this.ball.x - p.x, this.ball.z - p.z);
    const receiving = !this.owner && this.passTarget === p;
    const mine = !this.owner && !receiving && bd < 6 && !(p.depT >= 0 && p.depT < 0.4); // (não corre atrás do próprio chute)
    // Ponto para onde ele corre sozinho (null = o jogador manda).
    let go = null;
    // O direcional que mirou o passe continua apertado quando o controle passa para quem
    // recebe: até ser solto ou mudar de direção (recvArmed), vale só a metade.
    if (!receiving) this.recvFor = null;
    else if (this.recvFor !== p) {
      this.recvFor = p; this.recvArmed = !moving;
      this.recvSx = moving ? mx / len : 0; this.recvSz = moving ? mz / len : 0;
    } else if (!moving || (mx * this.recvSx + mz * this.recvSz) / len < 0.5) this.recvArmed = true;
    if (mine) {
      const t = this.intercept(p);
      const ix = t.x - p.x, iz = t.z - p.z;
      const il = Math.hypot(ix, iz);
      // Para que lado o direcional aponta em relação ao caminho até a bola (1 = a favor, -1 = contra).
      const along = moving && il > 0.2 ? (mx * ix + mz * iz) / (il * len) : 1;
      if (!moving) go = t;
      else if (bd < 3.2 && il > 0.2 && along > -0.3) {
        // Bola solta bem perto: o direcional é puxado para ela.
        mx = mx * 0.4 + (ix / il) * len * 0.6; mz = mz * 0.4 + (iz / il) * len * 0.6;
        const l2 = Math.hypot(mx, mz) || 1;
        mx *= len / l2; mz *= len / l2;
      }
    }
    // Cruzamento para ele: ataca a bola no tempo dela (crosses.js), e o direcional escolhe se
    // mais para o primeiro ou para o segundo pau.
    const cruz = receiving && this.crossAim && this.crossAim.id === p.id && this.ball.y > 0.5, livre = moving && this.recvArmed ? 1.2 : 0;
    if (!hasBall && this.disputaNoAlto(p, input, dt)) {
      // (modos.js: briga pelo lugar onde ela cai; já moveu.)
    } else if (cruz && this.atacaCruzamento(p, dt, mx * livre, mz * livre)) {
      // (atacaCruzamento já moveu.)
    } else if (cruz) {
      this.meet(p, this.intercept(p), dt); // (ataca a bola)
    } else if (receiving && (this.esperaLevantada(p, moving, ang, dt) || this.recebeNoModo(p, input, moving, mx, mz, len, dt))) {
      // (RB segurado: deixou a bola passar, ou vai com ela; modos.js.)
    } else if (receiving) {
      const g = moving ? (this.recvArmed ? 1 : 0.5) / len : 0;
      this.recebe(p, dt, mx * g, mz * g, input.sprint);
    } else if (go) {
      this.meet(p, go, dt);
    } else if (!moving && !hasBall && depoisMove(this, p, dt)) {
      // Sem direção no comando, quem bateu na bola segue o lance (after.js).
    } else if (!moving && hasBall && !solta && !(p.tp && p.tp.longo && p.tp.n > 1) && Math.hypot(this.ball.x - p.x, this.ball.z - p.z) > 0.7) {
      // Soltou a direção com a bola adiantada: dá mais um passo até ela para dominar.
      this.steerTo(p, this.ball.x + this.ball.vx * 0.15, this.ball.z + this.ball.vz * 0.15, PLAYER.sprintSpeed, dt);
      p.tvx = 0; p.tvz = 0;
    } else if (hasBall && this.conduzNoModo(p, input, moving, ang, len, dt)) {
      // (Botões de ombro segurados: de lado, devagar ou de frente para o marcador; modos.js.)
    } else if (p.close && foe) {
      // Cercar: passos laterais rápidos de frente para quem tem a bola, com uma
      // ajuda discreta que mantém a distância e o lado do gol.
      this.jockeyMove(p, foe, moving ? mx * PLAYER.jockeySpeed : 0, moving ? mz * PLAYER.jockeySpeed : 0, dt);
    } else if (p.close && !hasBall) {
      // Marcação de frente: anda para qualquer lado sem tirar o corpo da bola.
      this.steer(p, moving ? mx : 0, moving ? mz : 0, top * len, dt);
      this.face(p, this.ball.x, this.ball.z, dt, 1);
    } else {
      const pede = hasBall && !p.kick && (!!this.buf || this.skillQueued > 0 || !!p.sklEsp || !!drible || p.adiCmd > 0 || input.passPressed || input.throughPressed || lobPressed || this.charge > 0.1);
      if (solta && !moving) this.corre(p, Math.atan2(this.ball.z - p.z, this.ball.x - p.x), top, dt);
      else this.corre(p, moving ? Math.atan2(mz, mx) : null, top * len, dt, pede);
    }
    if (marker) this.shieldBody(p, marker, moving ? len : 0, dt);

    if (hasBall) {
      const ax = moving ? mx / len : Math.cos(p.facing), az = moving ? mz / len : Math.sin(p.facing);
      if (p.kick) { // já armou o chute ou o passe: espera a bola sair (passe segurado: força cresce)
        if (p.kick.hold) this.updateHold(p, input, dt, ax, az, moving);
        return;
      }
      if (drible) { this.skillQueued = Math.max(this.skillQueued || 0, 0.25); this.skillCmd = drible; }
      const alcanca = this.ballInReach(p);
      // (Guardado enquanto ele busca a bola que adiantou: o tempo de esperar só conta com ela no pé.)
      if (!alcanca && this.skillCmd && this.tick - (this.skillCmd.em ?? this.tick) < PLAYER.guardaMax) this.skillQueued = Math.max(this.skillQueued, 0.1);
      if (!alcanca && this.buf && this.buf.t < 0.1 && this.tick - this.pediuEm < PLAYER.guardaMax) this.buf.t = 0.1;
      if (!this.prontoParaBater(p, alcanca) && !(alcanca && this.skillCmd && this.skillQueued > 0)) {
        // Bola adiantada: o comando fica guardado e sai quando o pé chegar nela.
        if (input.passPressed) this.buf = { kind: 'pass', t: 0.8, at: this.tick };
        else if (input.throughPressed) this.buf = { kind: 'through', t: 0.8, at: this.tick };
        else if (lobPressed) this.buf = { kind: 'lob', t: 0.8, at: this.tick };
        if (input.shootReleased && this.charge > 0) {
          this.buf = { kind: 'shoot', t: 0.8 };
          this.bufPower = Math.max(0.15, this.charge); this.bufKind = shotKind(input);
          this.charge = 0;
        } else if (input.shootHeld) this.charge = Math.min(1, this.charge + dt / PLAYER.chargeTime);
        if (this.ball.y > PLAYER.bolaAlta && this.bateCaindo(p)) this.charge = 0; // (caindo do peito: de voleio)
        return;
      }
      // Comando guardado (de antes ou do fim do drible anterior) sai agora. Quem
      // vem de um drible (skillChain) não espera o intervalo entre dribles.
      if (this.skillQueued > 0 && this.skillCmd && (p.skillCd <= 0 || p.skillChain > 0)) {
        const cmd = this.skillCmd;
        this.skillQueued = 0; this.skillCmd = null;
        if (this.startHumanSkill(p, cmd, p.skillChain > 0)) return;
      }
      const buf = this.buf ? this.buf.kind : null; // comando dado antes de a bola chegar
      // Comando guardado: o tempo que o botão já está segurado conta para a força.
      const held0 = this.buf && this.buf.at != null && !input.passPressed && !input.throughPressed && !lobPressed ? (this.tick - this.buf.at) / 60 : 0;
      this.buf = null;
      if (input.passPressed || buf === 'pass') { this.charge = 0; this.humanKick(p, 'pass', input, ax, az, moving, held0); return; }
      if (input.throughPressed || buf === 'through') { this.charge = 0; this.humanKick(p, 'through', input, ax, az, moving, held0); return; }
      // LB segurado + lançamento: lançamento tenso (da ponta, cruzamento no primeiro pau).
      if (lobPressed || buf === 'lob') { this.charge = 0; this.humanKick(p, 'lob', input, ax, az, moving, held0); return; }
      if (buf === 'shoot') { this.shoot(p, this.bufPower, moving ? mz : 0, this.bufKind); this.charge = 0; return; }
      if (input.shootHeld) { this.charge = Math.min(1, this.charge + dt / PLAYER.chargeTime); this.armShot(p, shotKind(input), dt); }
      if (input.shootReleased) {
        this.shoot(p, Math.max(0.15, this.charge), moving ? mz : 0, shotKind(input));
        this.charge = 0;
      }
    } else if (this.lock && this.matePlaying(p)) {
      // Carreira de jogador, bola num companheiro (ou indo para um): os botões
      // viram pedidos. Com ela no ar o chute continua sendo o de primeira.
      const air = !this.owner && this.ball.y > 0.9, shoot = input.shootPressed || input.shootHeld || input.shootReleased;
      if (input.passPressed) this.askBall('feet');
      else if (input.throughPressed) this.askBall('through');
      else if (lobPressed) this.askBall('lob');
      else if (input.shootPressed && this.owner) this.askBall('shoot');
      if (air && input.shootHeld) this.charge = Math.min(1, this.charge + dt / PLAYER.chargeTime);
      else if (!air || !shoot) this.charge = 0;
      if (air && input.shootReleased && this.charge > 0) {
        this.buf = { kind: 'shoot', t: 1.2 };
        this.bufPower = Math.max(0.15, this.charge); this.bufKind = shotKind(input);
        this.charge = 0;
      } else if (!air) this.buf = null;
    } else if (this.possessionTeam() === p.team || (!this.owner && this.ball.y > 0.9)) {
      // Bola a caminho (ou bola alta em disputa): guarda o comando para jogar de
      // primeira, de cabeça ou de voleio. Bote em bola no ar não existe.
      if (input.passPressed) this.buf = { kind: 'pass', t: 1.2, at: this.tick };
      else if (input.throughPressed) this.buf = { kind: 'through', t: 1.2, at: this.tick };
      if (input.shootReleased && this.charge > 0) {
        this.buf = { kind: 'shoot', t: 1.2 };
        this.bufPower = Math.max(0.15, this.charge); this.bufKind = shotKind(input);
        this.charge = 0;
      } else if (input.shootHeld) this.charge = Math.min(1, this.charge + dt / PLAYER.chargeTime);
      else this.charge = 0;
      if (this.buf && this.buf.at != null && !this.owner) this.userFirstTime(p, input, moving ? mx / len : Math.cos(p.facing), moving ? mz / len : Math.sin(p.facing), moving);
    } else {
      this.charge = 0; this.buf = null;
      // Bote: sozinho estica o pé ('poke'); com o pique apertado entra com o corpo ('block').
      if (input.passPressed) this.startTackle(p, 'tackle', input.sprint ? 'block' : 'poke');
      else if (input.shootPressed) this.startTackle(p, 'slide');
    }
  }

  // O gesto do analógico direito e dos botões de ombro neste passo: o drible pedido, ou null. Correndo (RT), ele
  // adianta a bola para onde aponta, e só isso. A direção de um drible é em relação ao corpo; no meio de outro, a
  // como ele vai sair. Com o passe ainda a caminho, já vale para o primeiro toque.
  leDrible(p, input, moving, ang) {
    const G = this.gesto, pode = !naMao(p) && !this.setPieceLock(p), vem = pode && !this.owner && this.passTarget === p;
    contaTempos(G, input, this.tick);
    if (!vem && !(pode && this.owner === p)) { largaGesto(G, input); p.adiCmd = 0; G.rosto = G.simples = null; return null; }
    const S = p.action === 'skill' ? p.sk : null, sai = S ? p.skillH0 + S.def.saida.rumo * (S.opts.espelho ? -1 : 1) : p.facing;
    const ar = !!S && (S.def.noAr === true || S.def.noAr === 'sai'), pe = ar ? toquesDe(S.def, S.opts).pop() : null;
    const c = { tick: this.tick, ref: sai, facing: p.facing, v: p.speed, estrelas: p.stars || 3, peBom: (pe ? pe.pe : p.foot) === 'L' ? -1 : 1, ar, le: 0, quadra: !!this.rua, r3: !!this.rua && !this.podeEsquentar(p.team) };
    // Quem decide é o RT na hora do empurrão: com ele, a bola é adiantada; sem ele é drible, mesmo que ele corra logo
    // em seguida. Só que o gatilho demora a voltar: solto quase junto, com a bola ainda no pé, era drible.
    const rt = input.sprint && !ar, soltou = G.tapa && !rt, junto = soltou && p.adiCmd > 0 && p.adiCmd < 3 && this.tick - p.adiEm <= ADIANTA.junto, feito = junto ? G.feito : null;
    if (soltou) { G.tapa = false; if (junto) p.adiCmd = 0; else G.limpa(); }
    const cmd = leGesto(G, input, c) || feito;
    if (p.adiCmd) {
      // (Segurando, o tapa é comprido; e até sair do pé a direção ainda acompanha o analógico.)
      if (G.fora) { p.adiA = Math.atan2(input.aimZ, input.aimX); if (p.adiCmd < 3 && this.tick - p.adiEm >= ADIANTA.segura) p.adiCmd = 2; }
      if (this.tick - p.adiEm > PLAYER.guardaMax || p.kick) p.adiCmd = 0;
    }
    if (G.novo) {
      if (rt && G.tapa && !p.adiCmd) { G.W = G.W.slice(-1); G.peso = 0; } // (o empurrão que já virou tapa não conta no desenho deste)
      G.tapa = rt; G.feito = null;
      if (rt) this.pedeAdianta(p, G.novo.sozinho && Math.hypot(p.wishX, p.wishZ) > 0.3 ? Math.atan2(p.wishZ, p.wishX) : G.novo.ang);
    }
    if (G.tapa && cmd) G.feito = cmd; // (fica guardado: se o RT soltar já, é este)
    const quer = G.tapa ? null : cmd;
    if (vem) return this.leEsperando(p, input, quer, moving, ang);
    const pede = leBotoes(G, input, c) || (this.rua && !ar ? this.dribleSimples(p, input, moving, ang) : null) || quer;
    if (pede && pede.id === 'ajeita') { p.adiCmd = 3; p.adiA = pede.ang; p.adiEm = this.tick; return null; }
    return pede;
  }

  // O pedido de passe do humano agora: botão, quanto tempo segurado, mira e modificadores (LT
  // mira livre, RB forte rasteiro, LB por cima / tenso).
  humanAsk(btn, input, ax, az, moving, t0) {
    const on = !!input[btn + 'Held'];
    const h = {
      btn, kind: btn, t: on ? t0 : 0, on, power: 0, dx: ax, dz: az, aimed: moving,
      free: !!input.closeHeld, driven: !!input.finesseHeld, loft: !!input.chipHeld,
      err: 0, mate: null, point: null, tag: null, variant: '',
    };
    if (h.t >= PLAYER.pasTapTime + PLAYER.pasChargeTime) h.on = false;
    h.power = this.holdPower(h.t);
    return h;
  }

  // Botão de passe apertado com a bola ainda a caminho: ele toca de primeira (kicks.js,
  // armaPrimeira). Se não der (bola alta, alvo às costas), o comando fica guardado.
  userFirstTime(p, input, ax, az, moving) {
    const kind = this.buf.kind;
    if (this.humanFirstTime(p, this.humanAsk(kind, input, ax, az, moving, (this.tick - this.buf.at) / 60))) this.buf = null;
  }

  // Passe, profundidade ou lançamento do humano (kicks.js, queueHumanKick). Arma
  // na hora; o botão segurado aumenta a força. t0: quanto o botão já estava
  // segurado (comando guardado antes de a bola chegar).
  humanKick(p, btn, input, ax, az, moving, t0 = 0) {
    const h = this.humanAsk(btn, input, ax, az, moving, t0);
    this.queueHumanKick(p, h);
    if (p.kick && p.kick.hold === h) this.updateHold(p, input, 0, ax, az, moving);
  }

  // Botão do passe segurado: a força cresce, o direcional ainda mira e o alvo
  // é refeito. Soltou (ou chegou ao máximo): a bola sai no passo seguinte.
  updateHold(p, input, dt, ax, az, moving) {
    const h = p.kick.hold;
    if (h.on && dt > 0) {
      h.t += dt;
      h.on = !!input[h.btn + 'Held'] && h.t < PLAYER.pasTapTime + PLAYER.pasChargeTime;
      h.power = this.holdPower(h.t);
      if (moving) { h.dx = ax; h.dz = az; h.aimed = true; }
      if (input.closeHeld) h.free = true;
      if (input.finesseHeld) h.driven = true;
      if (input.chipHeld) h.loft = true;
      this.previewHumanKick(p);
    }
    p.kickHold = h.on ? Math.max(0.01, h.power) : 0;
    if (h.on && h.t > PLAYER.pasTapTime) { this.passCharge = Math.max(0.02, h.power); this.passChargeKind = h.kind; }
    if (h.point) this.aimPoint = h.point;
  }

  // Cobrança do humano: quem cobra fica no lugar e o direcional mira. Falta,
  // pênalti e saída: chute segurando (força), RB colocado, LB cavadinha, com a
  // mira entre as traves pelo direcional (eixo da linha do gol). Passe,
  // profundidade e lançamento como no jogo (força pelo botão); no lateral
  // qualquer um deles arremessa com as mãos, no escanteio o lançamento cruza.
  userSetPiece(p, input, dt, ax, az, moving, lobPressed) {
    const s = this.spState, kind = s.kind;
    p.close = false; p.jockey = false; p.shield = false;
    this.steer(p, 0, 0, 0, dt);
    if (moving && (kind === 'throwin' || kind === 'kickoff')) this.faceAng(p, Math.atan2(az, ax), dt, 0.7);
    const fx = moving ? ax : Math.cos(p.facing), fz = moving ? az : Math.sin(p.facing);
    if (p.kick) { if (p.kick.hold) this.updateHold(p, input, dt, fx, fz, moving); return; }
    const shotOk = kind === 'penalty' || kind === 'freekick' || kind === 'kickoff';
    // Mira do chute na linha do gol: o eixo z do direcional vai de uma trave à outra.
    const lat = clamp(input.moveZ || 0, -1, 1);
    if (shotOk && moving && kind !== 'kickoff') this.aimPoint = { x: attackDir(p.team) * HL, z: lat * (GHW - 0.35) };
    if (shotOk) {
      if (input.shootHeld) this.charge = Math.min(1, this.charge + dt / PLAYER.chargeTime);
      if (input.shootReleased && this.charge > 0) {
        const pw = Math.max(0.15, this.charge), k = shotKind(input);
        this.charge = 0;
        if (moving && kind !== 'kickoff') this.setPieceShot(p, pw, lat, k);
        else this.shoot(p, pw, 0, k);
        return;
      }
    } else this.charge = 0;
    if (kind === 'penalty') return; // pênalti: só o chute
    if (input.passPressed) { this.charge = 0; this.humanKick(p, 'pass', input, fx, fz, moving); return; }
    if (input.throughPressed) { this.charge = 0; this.humanKick(p, 'through', input, fx, fz, moving); return; }
    if (lobPressed) { this.charge = 0; this.humanKick(p, 'lob', input, fx, fz, moving); }
  }

  updateAction(p, dt) {
    if (p.action === 'none' || p.action === 'off') return;
    p.actionT -= dt;
    if (p.action === 'tackle') this.updateTackle(p, dt);
    else if (p.action === 'slide') { this.updateSlide(p, dt); if (p.action === 'recover') p.noChao = true; }
    else if (p.action === 'dive') this.updateDive(p, dt);
    else if (p.action === 'skill') this.updateSkill(p, dt);
    else if (p.action === 'queda') updateQueda(this, p, dt);
    else if (p.action === 'acro' || p.action === 'header') updateAcro(p, dt);
    else {
      // Caiu numa finta (carry.js, skillFeint): desliza com a velocidade do efeito,
      // sem tranco. A velocidade que ele tinha some aos poucos e a do efeito
      // entra suave: no deslize de lado (foolBell) sobe e desce em sino (o mesmo
      // deslocamento de foolVX·foolDur, com começo e fim parados, para a passada
      // acompanhar); nos outros ela vira a do efeito e fica.
      if (p.foolT > 0) {
        const D = p.foolDur > 0 ? p.foolDur : p.foolT;
        const u = clamp(1 - (p.foolT - dt * 0.5) / D, 0, 1);
        p.foolT -= dt;
        const s = u >= 0.55 ? 1 : (u / 0.55) * (u / 0.55) * (3 - 2 * u / 0.55);
        const k = p.foolBell ? (Math.PI / 2) * Math.sin(Math.PI * u) : s;
        p.vx = p.foolV0X * (1 - s) + p.foolVX * k; p.vz = p.foolV0Z * (1 - s) + p.foolVZ * k;
        p.x += p.vx * dt; p.z += p.vz * dt;
      } else if (p.action === 'recover' && p.tackleKind) this.recoverTackle(p, dt); // depois do bote (defense.js)
      else if (p.downDive && p.downT > 0) this.voaNoMergulho(p, PLAYER.diveTime + p.downT0 - p.downT, dt); // (goleiro caindo e deslizando: defense.js)
      else if (p.noChao || p.downT > 0 || p.mood === 'caiu') this.steer(p, 0, 0, 0, dt);
      // Perdeu a bola, mas de pé: o embalo some em alguns passos.
      else this.steer(p, p.vx, p.vz, p.speed * MOVE.sobra, dt);
      if (p.actionT <= 0) { p.action = 'none'; p.foolT = 0; p.noChao = false; }
    }
  }

  // Quanto o nível mexe na reação do goleiro p quando há um humano em campo (s,
  // positivo = mais lento). Na carreira de jogador só conta o chute dele: o
  // resto é IA contra IA, já equilibrado pelo nível do time.
  keeperBias(p) {
    const T = 1 - p.team;
    if (this.demo) return 0;
    if (!this.hum[T].length) return this.mando[p.team] ? this.levelOf(T).huOwnGk : 0;
    return this.mando[T] || (this.lastTouch && this.lastTouch.hum) ? this.levelOf(p.team).huGk : 0;
  }

  // Atributo do jogador (0..1, 0,5 = o jogo de quando os 22 eram iguais).
  // Ordem: atributo individual (p.attrs), nota do time (p.teamAttr), 0,5.
  // O nível da IA soma um ajuste (DIFFICULTY[nível].attr) em tudo do time.
  attr(p, k) {
    const a = p.attrs, t = p.teamAttr;
    const v = swayed(p, k, a && a[k] !== undefined ? a[k] : t && t[k] !== undefined ? t[k] : 0.5);
    const bias = this.levelOf(p.team).attr || 0;
    return bias ? Math.max(0.02, Math.min(0.98, v + bias)) : v;
  }

  // O que a nota de p multiplica (NOTAS, config.js): 1 na média.
  nota(p, qual) {
    const N = NOTAS[qual], v = this.attr(p, N[0]);
    return v < 0.5 ? N[1] + (1 - N[1]) * 2 * v : 1 + (N[2] - 1) * (2 * v - 1);
  }
}

Object.assign(Match.prototype, carryMethods, adiantaMethods, embaixadaMethods, modosMethods, tempoMethods, dominioMethods, kickMethods, crossMethods, defenseMethods, aerialMethods, headingMethods, acroMethods, receiveMethods, restartMethods, paradaMethods, celebrationMethods, benchMethods, soloMethods, humanoMethods, ruaMethods, saidaMethods);
daVez(Match.prototype);

// A partida em jogo, da montagem ao resultado: simulação, bonecos, bola,
// gravação para a repetição, sequência do gol, câmera do lance e desenho.
// Não conhece menus nem estados do aplicativo (main.js): avisa pelos ganchos
// onEvent / onHalftime / onFulltime e devolve o que aconteceu em report().
//
// spec (o que a partida é):
//   teams      [A, B] na ordem da simulação (0 = o time do jogador), já com o
//              uniforme da partida em .kit; ver docs/contrato.md para .squad/.bench
//   order      índices da simulação na ordem da tela: [casa, visitante]
//   difficulty 'easy' | 'normal' | 'hard' · duration segundos reais (dois tempos)
//   time       'day' | 'dusk' | 'night'
//   lock       null, ou { slot }: carreira de jogador, controla só essa vaga
//   startMinute, startScore  começa no meio da partida (padrão 0 e [0, 0])
//   intro      false: sem entrada em campo (padrão: só na carreira e na primeira
//              partida rápida)
//   endScreen  tela que o main.js abre no fim ('fulltime' se não vier)
//   context    objeto de quem pediu a partida (carreira); volta em report()
import * as THREE from 'three';
import { SIM_DT, MATCH, PITCH, TEAMS } from '../config.js';
import { Match, attackDir } from '../sim/match.js';
import { PlayerView, BallView } from '../render/actors.js';
import { OFF_MAX } from '../render/anim/ball.js';
import { benchBodies, nearNow, retireBody } from '../render/anim/body/index.js';
import { Watch } from '../ui/watch.js';
import { Recorder, ReplayPlayer } from '../ui/replay.js';
import { Entrance } from './entrance.js';

const HL = PITCH.halfLength;

// Tempos da sequência do gol (segundos reais).
// Comemoração ao vivo antes da repetição: a corrida de quem marcou e o gesto
// (MATCH.goalPhase 4,8 s; o resto, ~1 s, fica para depois da repetição).
const GOAL_LIVE = 3.8;
const CELEB_POS = new THREE.Vector3();
const REPLAY_BEFORE = 3.6;  // quanto do lance antes do gol entra na repetição
const REPLAY_AFTER = 0.9;   // e depois (bola na rede)
const REPLAY_SPEED = 0.45;  // câmera lenta

export const newSeed = () => (Date.now() ^ (Math.random() * 0xffffffff)) >>> 0;

export class Session {
  // env: { stage, cam, hud, sfx, stats, marks, demo }
  constructor(env) {
    Object.assign(this, env);
    this.spec = null;
    this.match = null; this.watch = null; this.rec = null; this.replay = null; this.ballView = null;
    this.playerViews = [];
    this.teams = [];         // times na ordem da simulação, já com o uniforme da partida
    this.order = [0, 1];     // índices da simulação na ordem da tela: casa à esquerda
    this.goalSeq = null;     // { t, team, tick, side, replayed }
    this.corteEm = 0;        // tick gravado em que o último corte para uma cobrança aconteceu
    this.halfShown = false;
    this.lastMove = [0, 0];  // direcional no último tick (para a seta do jogador)
    this.holdW = 0;          // quanto a bola já "assentou" nas mãos do goleiro
    this.handPos = new THREE.Vector3();
    this.replayCam = { pos: new THREE.Vector3(), look: new THREE.Vector3(), variant: 0, n: 0 };
    this.celebCam = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
    this.ballNow = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 };
    this.crowdKey = '';
    this.onEvent = null; this.onHalftime = null; this.onFulltime = null;
    this.onFeel = null;    // (kind, força 0..1): o que o corpo de quem se controla sentiu (turf.js, 'duel')
    this.onLockOut = null; // o jogador da carreira saiu de campo: { how: 'sub' | 'red' }
    this.entrance = null;    // entrada em campo em curso (entrance.js)
    this.entered = false;    // já houve uma nesta sessão
    this.turned = {};        // comandos girados para a câmera do jogador
    this.focus = { x: 0, z: 0, dir: 1 };
    this.ear = { pan: 0, near: 0 };
    this.sfx.hear = (x, z) => this.hear(x, z);
    this.stage.turf.heard = (kind, p, x, z, e) => { if (!this.replay.active) this.felt(kind, p, x, z, e); };
  }

  // Onde (x, z) fica para quem ouve: de que lado da tela (-1 a 1) e quão perto do
  // lance (0 a 1; de câmera longe, um pouco menos).
  hear(x, z) {
    const C = this.stage.camera, E = C.matrixWorld.elements, m = this.match, c = m.controlled || m.ball, b = m.ball;
    const dx = x - E[12], dy = -E[13], dz = z - E[14], ahead = Math.max(1, -(dx * E[8] + dy * E[9] + dz * E[10]));
    const d = Math.min(Math.hypot(x - b.x, z - b.z), Math.hypot(x - c.x, z - c.z)), { clamp, smoothstep } = THREE.MathUtils;
    this.ear.pan = clamp((dx * E[0] + dy * E[1] + dz * E[2]) / (ahead * Math.tan(C.fov * Math.PI / 360) * C.aspect), -1, 1);
    this.ear.near = (1 - smoothstep(d, 3, 12)) * clamp(1.1 - ahead / 140, 0.6, 1);
    return this.ear;
  }

  // Alguém pisou forte, escorregou ou trombou: o som e, em quem se controla, a vibração.
  felt(kind, p, x, z, e) {
    const own = p === this.match.controlled;
    this.sfx.body(kind, x, z, e, own);
    if (own && this.onFeel) this.onFeel(kind, e);
  }

  // ---------- montagem ----------

  build(spec) {
    const { scene } = this.stage;
    const sim = spec.teams;
    this.spec = spec;
    this.teams = sim; this.order = spec.order || [0, 1];
    // Bonecos leem as cores em config.TEAMS ao nascer; a simulação e o relógio
    // leem MATCH.duration quando não recebem duration.
    sim.forEach((t, i) => Object.assign(TEAMS[i], {
      name: t.name, short: t.short, shirt: t.kit.shirt, shorts: t.kit.shorts, socks: t.kit.socks, gk: t.kit.gk,
    }));
    MATCH.duration = spec.duration;

    if (this.replay) this.replay.stop();
    for (const v of this.playerViews) if (v.root) { scene.remove(v.root); retireBody(v); }
    if (this.ballView && this.ballView.mesh) { const b = this.ballView.mesh; scene.remove(b); b.geometry.dispose(); b.material.dispose(); }

    const m = this.match = new Match({
      seed: spec.seed ?? newSeed(), demo: this.demo, teams: sim, difficulty: spec.difficulty, duration: spec.duration, lock: spec.lock || null,
      startMinute: spec.startMinute || 0, startScore: spec.startScore || null,
    });
    this.watch = new Watch(m);
    this.rec = new Recorder(m, 6);
    this.replay = new ReplayPlayer(this.rec);
    // A animação lê a carga do chute da partida em jogo: com isso o jogador
    // controlado já arma o corpo enquanto o botão está segurado.
    PlayerView.match = m;
    this.playerViews = m.players.map((p) => this.makeView(p));
    benchBodies(m.bench.flatMap((B, t) => B.map(({ who }) => ({ who, kit: sim[t].kit })))); // (a entrada deles não pode travar o quadro)
    this.ballView = new BallView(scene, m.ball);
    this.handPos = this.ballView.mesh.position.clone();

    const key = sim.map((t) => t.kit.shirt).join();
    if (key !== this.crowdKey) { this.crowdKey = key; this.stage.crowd.setTeams(sim[0].kit, sim[1].kit); }
    if (spec.time) this.stage.setTimeOfDay(spec.time);
    this.hud.setTeams(sim.map((t) => ({ name: t.name, short: t.short, shirt: t.kit.shirt })), this.order);
    this.clear();
  }

  makeView(p) {
    const v = new PlayerView(this.stage.scene, p);
    v.setKit(this.teams[p.team].kit, p.role === 'GK');
    v.pid = p.pid;
    return v;
  }

  // Refaz o boneco das vagas em que a pessoa mudou (troca, ou partida recomeçada).
  syncViews() {
    this.playerViews.forEach((v, i) => {
      if (v.pid === v.p.pid) return;
      this.stage.scene.remove(v.root); retireBody(v);
      this.playerViews[i] = this.makeView(v.p);
    });
  }

  // Zera o que é da partida em curso (placar da tela, estatísticas, gravação).
  clear() {
    if (this.replay) this.replay.stop();
    this.hud.setReplay(false); this.hud.clear();
    this.stats.bind(this.match); this.watch.reset(); this.rec.clear();
    this.syncViews();
    this.cam.override = null; this.cam.cut = true; this.stage.turf.clear();
    this.halfShown = this.match.half >= 2; // começou no segundo tempo: não há intervalo a mostrar
    this.goalSeq = null; this.holdW = 0; this.corteEm = 0;
  }

  // Mesma partida do zero (reiniciar, revanche, campo arrumado atrás dos menus).
  restart(seed = newSeed()) {
    if (this.replay) this.replay.stop();
    this.match.reset(seed);
    this.clear();
  }

  // ---------- o que as telas mostram ----------

  // Placar e estatísticas na ordem da tela.
  board() {
    const [l, r] = this.order, T = this.teams;
    const side = (t) => ({ id: T[t].id, name: T[t].name, short: T[t].short, shirt: T[t].kit.shirt, kit: T[t].kit });
    const rows = this.stats.summary().map(([k, a, b]) => (l === 0 ? [k, a, b] : [k, b, a]));
    return { left: side(l), right: side(r), a: this.match.score[l], b: this.match.score[r], rows };
  }

  result() {
    const [a, b] = this.match.score;
    return a === b ? 'Empate' : `Vitória de ${this.teams[a > b ? 0 : 1].name}`;
  }

  // O que muda durante o jogo e a tela mostra (formato em docs/contrato.md).
  live() {
    const m = this.match, p = m.soloPlayer();
    const out = { minute: Math.floor(m.clock()), lock: null };
    if (!p) return out;
    const r = m.ledger.now[p.id];
    out.lock = {
      id: p.pid, name: m.nameOf(p), number: p.number ?? p.slot + 1, pos: m.posOf(p),
      rating: m.ledger.ratingOf(r), stamina: p.stamina, goals: r.goals, assists: r.assists,
      last: r.last, // { kind, delta, t }: o lance que mexeu na nota por último
    };
    return out;
  }

  // Resultado completo para quem pediu a partida (formato em docs/contrato.md).
  report() {
    const m = this.match, L = m.ledger;
    return {
      score: m.score.slice(), minute: m.phase === 'fulltime' ? 90 : Math.floor(m.clock()), duration: m.duration,
      stats: this.stats.summary(), context: this.spec.context || null,
      players: [L.sheet(0), L.sheet(1)], events: L.events.map((e) => ({ ...e })),
    };
  }

  // O jogador da carreira saiu (troca ou expulsão): joga o resto sem desenhar. Um
  // tempo inteiro leva cerca de um segundo.
  finishEarly() {
    const m = this.match;
    if (this.replay) this.replay.stop();
    this.goalSeq = null; this.halfShown = true;
    for (let i = 0; m.phase !== 'fulltime' && i < 200000; i++) { m.step(SIM_DT); m.events.length = 0; }
    this.watch.reset(); this.rec.clear(); this.syncViews();
    if (this.onFulltime) this.onFulltime();
  }

  // ---------- um tick de simulação com tudo que a apresentação observa ----------

  tick(inp) {
    const m = this.match;
    if (inp && this.cam.mode === 'jogador' && m.controlled) inp = this.turnInput(inp, attackDir(0));
    this.lastMove[0] = inp ? inp.moveX || 0 : 0; this.lastMove[1] = inp ? inp.moveZ || 0 : 0;
    const parada = m.parada;
    m.step(SIM_DT, inp);
    this.rec.record();
    if (parada && !m.parada) { this.cam.cut = true; this.corteEm = this.rec.count - 1; } // a cobrança é outro plano
    const d = this.watch.tick();
    this.sfx.derived(d);
    // Trombada: um som por encontro (o de quem se controla, se for com ele).
    const c = m.controlled, own = c && d.find((q) => q.type === 'duel' && q.p === c);
    let last = own; if (own) this.felt('duel', c, c.x, c.z, own.e);
    for (const q of d) {
      if (q.type !== 'duel' || q === own || (last && Math.hypot(q.p.x - last.p.x, q.p.z - last.p.z) < 1.5)) continue;
      this.felt('duel', q.p, q.p.x, q.p.z, q.e); last = q;
    }
    for (const e of m.events) this.handle(e);
    m.events.length = 0;
    // Intervalo: a simulação virou o tempo (depois do apito e do corte); a apresentação para aqui.
    if (!this.halfShown && m.half >= 2) {
      this.halfShown = true;
      if (this.onHalftime) this.onHalftime();
    }
  }

  // Câmera do jogador: o direcional segue a tela (para cima = para o gol que ele ataca).
  turnInput(inp, dir) {
    const o = Object.assign(this.turned, inp);
    for (const [x, z] of [['moveX', 'moveZ'], ['flickX', 'flickZ'], ['aimX', 'aimZ']]) { const a = inp[x] || 0, b = inp[z] || 0; o[x] = -b * dir; o[z] = a * dir; }
    return o;
  }

  handle(e) {
    const m = this.match;
    this.hud.onEvent(e); this.marks.onEvent(e);
    this.sfx.event(e, m); this.stage.crowd.event(e);
    if (e.type === 'cut' && this.onCut) this.onCut();
    if (e.type === 'sub') this.syncViews();
    else if (e.type === 'lockOut' && this.onLockOut) this.onLockOut(e);
    else if (e.type === 'goal') {
      this.goalSeq = { t: 0, team: e.team, tick: this.rec.count, side: Math.sign(m.ball.x) || 1, replayed: false };
      this.stage.crowd.celebrate(e.team);
      this.cam.shake(0.45);
    } else if (e.type === 'shot') {
      // Toque de peso só no chute forte (o evento sai no contato, com a velocidade já na bola).
      const b = m.ball, sp = Math.hypot(b.vx, b.vy, b.vz);
      if (sp > 21) this.cam.shake((sp - 21) / 14, b.vx, b.vz);
    } else if (e.type === 'post') this.cam.shake(0.8, -m.ball.vx, -m.ball.vz);
    else if (e.type === 'tackle') {
      // Bote: sente quem controla um dos dois; nos outros, quase nada.
      const p = m.players[e.id], mine = p === m.controlled || (m.controlled && m.controlled.action === 'stun');
      this.cam.shake(mine ? 0.55 : 0.2, p.adx, p.adz);
    }
    if (this.onEvent) this.onEvent(e);
    if (e.type === 'fulltime' && this.onFulltime) this.onFulltime();
  }

  // ---------- entrada em campo ----------

  // startIntro devolve true se há uma apresentação a mostrar antes da saída de
  // bola; drawIntro desenha um quadro e devolve false quando ela acabou.
  startIntro() {
    const S = this.spec, career = S.context && S.context.kind === 'career', first = !this.entered;
    if (S.intro === false || this.demo || S.startMinute || !(career || first) || this.match.time > 0) return false;
    this.entered = true;
    this.marks.hide();
    this.entrance = new Entrance(this.match, this.cam, this.order[0], () => {
      const b = this.match.ball;
      this.cam.override = null; this.cam.cut = true;
      this.cam.update(b.x, b.z, 0, this.camOpt(1));
      return { pos: this.cam.pos.clone(), look: this.cam.target.clone() };
    });
    nearNow(this.playerViews.filter((v) => v.p.team === this.order[0] && v.p.slot > 6)); // (a ponta da fila, por onde a câmera começa)
    return true;
  }

  drawIntro(dt) {
    const E = this.entrance, { stage } = this;
    if (!E || !E.update(dt)) return false;
    for (const v of this.playerViews) v.update(1, dt, false, false, this.match.ball);
    this.ballView.update(1, dt);
    const bp = this.ballView.mesh.position;
    stage.ballShadow.update(bp.x, bp.y, bp.z);
    this.cam.update(0, 0, dt);
    stage.crowd.update(dt, Math.max(0.6, this.sfx.frame(dt, this.match, false) || 0));
    stage.render();
    return true;
  }

  // Quem está diante da câmera na entrada em campo: { name, number, pos, team } ou null.
  introFace() {
    const p = this.entrance && this.entrance.face, m = this.match;
    return p ? { id: p.pid, name: m.nameOf(p), number: p.number ?? p.slot + 1, pos: m.posOf(p), team: p.team } : null;
  }

  endIntro() {
    if (this.entrance) this.entrance.release();
    this.entrance = null;
    this.cam.override = null; this.cam.cut = true;
  }

  // ---------- sequência do gol e repetição ----------

  // Relógio da comemoração ao vivo. Devolve true quando é hora da repetição.
  goalClock(dt) {
    const g = this.goalSeq;
    if (!g) return false;
    g.t += dt;
    if (!g.replayed && g.t > GOAL_LIVE + (this.match.celebAtraso || 0)) return true;
    if (this.match.phase !== 'goal') this.goalSeq = null;
    return false;
  }

  startReplay() {
    const g = this.goalSeq;
    if (!g) return false;
    g.replayed = true;
    const from = Math.max(g.tick - Math.round(REPLAY_BEFORE / SIM_DT), this.corteEm < g.tick ? this.corteEm : 0); // (não começa antes de um corte)
    const to = g.tick + Math.round(REPLAY_AFTER / SIM_DT);
    if (to - from < 30 || this.rec.count < 30) return false;
    this.replay.start(from, to, REPLAY_SPEED);
    this.replayCam.variant = (this.replayCam.variant + 1) % 2;
    this.replayCam.n = 0;
    this.hud.setReplay(true);
    this.marks.hide();
    return true;
  }

  endReplay() {
    this.replay.stop(); // restaura o estado ao vivo
    this.hud.setReplay(false);
    this.cam.override = null;
    this.cam.cut = true;
  }

  // Um quadro da repetição. Devolve false quando ela acabou.
  drawReplay(dt) {
    const a = this.replay.update(dt, SIM_DT);
    if (a < 0) return false;
    this.draw(a, dt * this.replay.rate, { replay: true });
    return true;
  }

  // Câmera da repetição: dois ângulos que se alternam, ambos sempre mirando a bola.
  updateReplayCam(dt, bp) {
    const R = this.replayCam, side = this.goalSeq ? this.goalSeq.side : 1;
    const want = new THREE.Vector3();
    if (R.variant === 0) {
      // Atrás do gol, alto, olhando o lance chegar.
      want.set(side * (HL + 15), 8.2, bp.z * 0.4 + 5 * side);
    } else {
      // Rasante do lado oposto ao da transmissão, acompanhando a bola.
      want.set(bp.x - side * 11, 2.6, Math.max(-PITCH.halfWidth - 2, bp.z - 15)); // (dali para trás é placa e arquibancada)
    }
    const first = R.n++ === 0;
    const kp = first ? 1 : 1 - Math.exp(-3 * dt);
    const kl = first ? 1 : 1 - Math.exp(-9 * dt);
    R.pos.lerp(want, kp);
    R.look.lerp(bp, kl);
    this.cam.override = R;
  }

  // Gol: 1 s depois a transmissão corta para quem marcou (a bola fica na rede, e a
  // comemoração saía do quadro). Do lado +z, para onde ele se vira, e com ele acima
  // do meio da tela: a faixa de GOL fica embaixo.
  updateCelebCam(alpha, dt) {
    const g = this.goalSeq, m = this.match, R = this.celebCam, sc = m.celebBy >= 0 ? m.players[m.celebBy] : null, on = this.cam.override === R;
    if (!g || !sc || m.phase !== 'goal' || g.t < 1) { if (on) { this.cam.override = null; this.cam.cut = true; } return; }
    const x = sc.px + (sc.x - sc.px) * alpha, z = sc.pz + (sc.z - sc.pz) * alpha, k = on ? 1 - Math.exp(-4 * dt) : 1;
    R.pos.lerp(CELEB_POS.set(x - Math.sign(x) * 3, 1.9, Math.min(z + 10, PITCH.halfWidth + 4)), k);
    R.look.lerp(CELEB_POS.set(x, 0.45, z), k);
    this.cam.override = R;
  }

  // Aproximação da câmera: lance de perigo perto do gol.
  zoomTarget() {
    const m = this.match, b = m.ball, o = m.owner;
    if (this.goalSeq && m.phase === 'goal') return 1;
    const dGoal = HL - Math.abs(b.x);
    if (o && o.role !== 'GK') {
      if (Math.sign(b.x) !== attackDir(o.team) || dGoal > 26) return 0;
      const danger = m.charge > 0 || o.action === 'skill' || o.feintT > 0 || (o.kick && o.kick.kind === 'shot');
      return (danger ? 0.85 : 0.4) * Math.min(1, (26 - dGoal) / 10);
    }
    // Bola solta indo rápido para o gol (chute em viagem).
    const toward = b.vx * Math.sign(b.x) > 8;
    return !o && toward && dGoal < 30 ? 0.8 : 0;
  }

  // O que a câmera precisa saber do jogo neste quadro.
  camOpt(alpha) {
    const m = this.match, b = m.ball, t = m.possessionTeam(), c = m.controlled, F = this.focus;
    // Comemoração: a transmissão mostra o gol (as câmeras do jogador voltam na saída).
    const follow = c && !(this.goalSeq && this.goalSeq.t > 0.7);
    if (follow) {
      F.x = c.px + (c.x - c.px) * alpha; F.z = c.pz + (c.z - c.pz) * alpha; F.dir = attackDir(c.team);
      F.vx = c.vx; F.vz = c.vz; F.step = (c.stride - c.pStride) / SIM_DT;
    }
    const o = m.owner || b; // conduzindo, a bola vai aos trancos: vale o embalo de quem a leva
    return { by: b.y, vx: o.vx, vz: o.vz, free: !m.owner, attack: t >= 0 && m.phase === 'play' ? attackDir(t) : 0, zoom: this.zoomTarget(), focus: follow ? F : null };
  }

  // ---------- desenho ----------

  // opt: replay (repetição), menu (campo parado atrás das telas), paused,
  // marks (mostra seta e marcadores do jogador).
  draw(alpha, dt, { replay = false, menu = false, paused = false, marks = false } = {}) {
    const m = this.match, { cam, stage } = this;
    for (const v of this.playerViews) v.update(alpha, dt, !replay && v.p === m.controlled, v.p === m.owner, m.ball);
    this.ballView.update(alpha, dt);
    // Goleiro com a bola: ela é desenhada entre as mãos dele, mas nunca a mais de
    // OFF_MAX de onde a simulação a tem (antes ela era puxada até as mãos, de até
    // 1 m: um estalo). Quem segue a bola são os braços (gestures/keeper.js).
    // (Tiro de meta: a bola fica no chão. Encaixe em curso, gkCatchFly: a bola
    // ainda voa até as mãos, pela simulação.)
    if (m.owner && m.owner.role === 'GK' && m.owner.gkMode !== 'goalkick' && m.deadBall !== 'goalkick' && !(m.owner.gkCatchFly > 0)) {
      this.holdW = Math.min(1, this.holdW + dt * 9);
      const H = this.handPos;
      this.playerViews[m.owner.id].handsPos(H);
      const P = this.ballView.mesh.position, b = m.ball;
      H.lerp(P, 1 - this.holdW);
      // Limite medido da bola da simulação (interpolada), não do desenho.
      const sx = b.px + (b.x - b.px) * alpha, sy = b.py + (b.y - b.py) * alpha, sz = b.pz + (b.z - b.pz) * alpha;
      const ox = H.x - sx, oy = H.y - sy, oz = H.z - sz, ol = Math.hypot(ox, oy, oz);
      const k = ol > OFF_MAX ? OFF_MAX / ol : 1;
      P.set(sx + ox * k, sy + oy * k, sz + oz * k);
    } else {
      this.holdW = 0;
    }
    const bp = this.ballView.mesh.position, b = m.ball, N = this.ballNow;
    N.x = bp.x; N.y = bp.y; N.z = bp.z; N.vx = b.vx; N.vy = b.vy; N.vz = b.vz;
    // Dentro do gol quem leva a bola desenhada é a rede: a da partida é freada na linha
    // (sim/match.js) e só serve ao placar.
    stage.nets.update(dt, N, this.ballView.mesh, this.playerViews);
    stage.ballShadow.update(bp.x, bp.y, bp.z);
    // O último número diz quantos segundos antes de agora é o quadro desenhado (repetição).
    stage.turf.update(dt, this.playerViews, b, replay ? (this.rec.count - this.replay.cursor) * SIM_DT : 0);

    if (replay) { this.updateReplayCam(dt, bp); cam.update(bp.x, bp.z, dt); }
    else if (menu) cam.update(Math.sin(performance.now() / 4000) * 8, 0, dt);
    else { this.updateCelebCam(alpha, dt); cam.update(bp.x, bp.z, dt, this.camOpt(alpha)); }
    this.marks.update(m, alpha, dt, this.lastMove, marks && !replay);
    stage.crowd.update(dt, this.sfx.frame(dt, m, paused));
    this.hud.update(m, dt);
    stage.render();
  }
}

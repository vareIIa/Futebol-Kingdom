// Ponto de entrada: simulação em passo fixo (60 Hz) separada do desenho.
// O desenho interpola entre o estado anterior e o atual, então o jogo fica
// suave em qualquer taxa de quadros e a jogabilidade não muda com o FPS.
//
// Por cima disso fica a apresentação: estados de jogo (menu, jogo, pausa,
// intervalo, repetição, fim), som, câmera e indicadores. Nada disso altera a
// simulação; a repetição só congela o passo e reescreve o estado de desenho.
// Quais telas aparecem e como se navega entre elas fica em ui/flow.js e ui/menus.js.
import * as THREE from 'three';
import { SIM_DT, MATCH, PITCH, TEAMS } from './config.js';
import { Match, attackDir } from './sim/match.js';
import { Input } from './core/input.js';
import { createStage, BroadcastCamera } from './render/stage.js';
import { PlayerView, BallView } from './render/actors.js';
import { Hud } from './ui/hud.js';
import { Sound } from './audio/sound.js';
import { SoundDirector } from './audio/director.js';
import { Watch } from './ui/watch.js';
import { Stats } from './ui/stats.js';
import { Recorder, ReplayPlayer } from './ui/replay.js';
import { Flow } from './ui/flow.js';
import { registerScreens, loadSetup, storeSetup, DEFAULT_SETUP } from './ui/menus.js';
import { Indicators } from './ui/indicators.js';
import { VolumeControl } from './ui/volume.js';
import { teamById, matchKits } from './data/teams.js';

const params = new URLSearchParams(location.search);
const demo = params.has('demo'); // ?demo → IA contra IA
const newSeed = () => (Date.now() ^ (Math.random() * 0xffffffff)) >>> 0;
const HL = PITCH.halfLength;

// Tempos da sequência do gol (segundos reais).
const GOAL_LIVE = 1.4;      // comemoração ao vivo antes da repetição
const REPLAY_BEFORE = 3.6;  // quanto do lance antes do gol entra na repetição
const REPLAY_AFTER = 0.9;   // e depois (bola na rede)
const REPLAY_SPEED = 0.45;  // câmera lenta

// Demo sempre com os mesmos times; quem joga começa da última escolha salva.
const setup = demo ? { ...DEFAULT_SETUP } : loadSetup();

const input = new Input();
const stage = createStage();
const { renderer, scene, camera, nets, ballShadow } = stage;
let crowd = stage.crowd; // pode ser recriada (reserva enquanto não houver crowd.setTeams)
const cam = new BroadcastCamera(camera);
const hud = new Hud();
hud.setDevice(input.deviceInfo());
// Vibração curta em lances marcantes (só no controle em uso e se o navegador suportar).
const rumbleFor = (e) => {
  if (e.type === 'goal') input.rumble(320, 0.9, 0.5);
  else if (e.type === 'tackle') input.rumble(140, 0.3, 0.6);
};

const sound = new Sound();
const sfx = new SoundDirector(sound);
const volume = new VolumeControl(sound);
const stats = new Stats();
const marks = new Indicators(scene, camera);
const flow = new Flow();
const screens = flow.panel;

// Tudo que depende da partida é recriado quando os times mudam (buildMatch).
let match = null, watch = null, rec = null, replay = null, ballView = null;
let playerViews = [];
let teamsNow = [];       // times na ordem da simulação (0 = o do jogador), já com o uniforme da partida
let orderNow = [0, 1];   // índices da simulação na ordem da tela: casa à esquerda

let last = performance.now();
let acc = 0;
let holdW = 0; // quanto a bola já "assentou" nas mãos do goleiro
let handPos = new THREE.Vector3();

// 'menu' | 'play' | 'paused' | 'halftime' | 'replay' | 'fulltime'
let state = demo ? 'play' : 'menu';
let goalSeq = null;      // { t, team, tick, side, replayed }
let halfShown = false;
let lastMove = [0, 0];   // direcional no último tick (para a seta do jogador)
let crowdLevel = 0.2;
let demoWait = 0;        // demo: espera antes de recomeçar/continuar sozinho
const replayCam = { pos: new THREE.Vector3(), look: new THREE.Vector3(), variant: 0, n: 0 };
const ballNow = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 };

// ---------- montagem da partida a partir da escolha ----------

// O time do jogador é sempre o 0 da simulação: jogando de visitante, a ordem troca
// e só a tela continua mostrando a casa à esquerda.
function lineup() {
  const home = teamById(setup.home), away = teamById(setup.away);
  const k = matchKits(home, away);
  const H = { ...home, kit: k.home }, A = { ...away, kit: k.away };
  return setup.side === 1 ? { sim: [A, H], order: [1, 0] } : { sim: [H, A], order: [0, 1] };
}

// Desenho como o palco quiser (pós-processamento) ou direto, se ele ainda não souber.
function drawScene() {
  if (typeof stage.render === 'function') stage.render();
  else renderer.render(scene, camera);
}

// Horário e qualidade: só o que o palco já oferece; qualidade cai na resolução se não.
function applyLook() {
  if (typeof stage.setTimeOfDay === 'function') stage.setTimeOfDay(setup.time);
  if (typeof stage.setQuality === 'function') stage.setQuality(setup.quality);
  else renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, { low: 1, medium: 1.5, high: 2 }[setup.quality] || 2));
}

let crowdKey = '';
function applyCrowd(sim) {
  const key = sim.map((t) => t.kit.shirt).join();
  if (key === crowdKey) return;
  crowdKey = key;
  if (crowd && typeof crowd.setTeams === 'function') { crowd.setTeams(sim[0].kit, sim[1].kit); return; }
  // Reserva: torcida nova, que lê as cores já escritas em config.TEAMS.
  try {
    if (!crowd || !crowd.body || !crowd.head) return;
    const next = new crowd.constructor(scene);
    for (const m of [crowd.body, crowd.head]) { scene.remove(m); m.geometry.dispose(); m.material.dispose(); }
    crowd = next;
  } catch (err) { console.warn('torcida sem as cores dos times:', err); }
}

function buildMatch(seed) {
  const { sim, order } = lineup();
  teamsNow = sim; orderNow = order;
  // Reservas: bonecos (sem setKit) e torcida leem as cores em config.TEAMS ao
  // nascer; a simulação e o relógio leem MATCH.duration se não aceitarem duration.
  sim.forEach((t, i) => Object.assign(TEAMS[i], {
    name: t.name, short: t.short, shirt: t.kit.shirt, shorts: t.kit.shorts, socks: t.kit.socks, gk: t.kit.gk,
  }));
  MATCH.duration = setup.duration;

  if (replay) replay.stop();
  for (const v of playerViews) if (v.root) scene.remove(v.root);
  if (ballView && ballView.mesh) scene.remove(ballView.mesh);

  match = new Match({ seed, demo, teams: sim, difficulty: setup.difficulty, duration: setup.duration });
  watch = new Watch(match);
  rec = new Recorder(match, 6);
  replay = new ReplayPlayer(rec);
  playerViews = match.players.map((p) => new PlayerView(scene, p));
  // A animação lê a carga do chute da partida em jogo: com isso o jogador
  // controlado já arma o corpo enquanto o botão está segurado.
  PlayerView.match = match;
  if (typeof PlayerView.prototype.setKit === 'function') {
    for (const v of playerViews) v.setKit(sim[v.p.team].kit, v.p.role === 'GK');
  }
  ballView = new BallView(scene, match.ball);
  handPos = ballView.mesh.position.clone();

  applyCrowd(sim);
  applyLook();
  hud.setTeams(sim.map((t) => ({ name: t.name, short: t.short, shirt: t.kit.shirt })), order);
  hud.setReplay(false);
  hud.clear(); stats.reset();
  cam.override = null; cam.cut = true;
  halfShown = false; goalSeq = null; holdW = 0;
}

// Placar e estatísticas na ordem da tela.
function board() {
  const [l, r] = orderNow, T = teamsNow;
  const side = (t) => ({ name: T[t].name, shirt: T[t].kit.shirt });
  const rows = stats.summary().map(([k, a, b]) => (l === 0 ? [k, a, b] : [k, b, a]));
  return { left: side(l), right: side(r), a: match.score[l], b: match.score[r], rows };
}

function result() {
  const [a, b] = match.score;
  return a === b ? 'Empate' : `Vitória de ${teamsNow[a > b ? 0 : 1].name}`;
}

// ---------- estados ----------

function setState(s) {
  state = s;
  if (s === 'play') flow.close();
  // Nos menus o placar e a legenda do jogo saem da frente (só o volume fica).
  document.body.classList.toggle('menu', s === 'menu');
  sound.setPaused(s === 'paused');
  if (s !== 'play') acc = 0;
}

// Começa a partida com a escolha atual (times, opções).
function startMatch() {
  storeSetup(setup);
  buildMatch(newSeed());
  sound.blip();
  setState('play');
}

function pause() {
  if (state !== 'play') return;
  setState('paused');
  flow.reset('pause');
}

function resume() { if (state === 'paused' || state === 'halftime') { sound.blip(); setState('play'); } }

// Mesma escolha, partida do zero (reiniciar e revanche).
function newMatch() {
  replay.stop();
  hud.setReplay(false);
  cam.override = null;
  match.reset(newSeed());
  hud.clear(); stats.reset(); watch.reset(); rec.clear();
  halfShown = false; goalSeq = null;
  cam.cut = true;
  setState('play');
}

// Volta aos menus com o campo arrumado atrás deles.
function toMenu() {
  replay.stop();
  hud.setReplay(false);
  cam.override = null;
  match.reset(newSeed());
  hud.clear(); stats.reset(); watch.reset(); rec.clear();
  halfShown = false; goalSeq = null;
  setState('menu');
}

function quitToMenu() { toMenu(); flow.reset('main'); }
function changeTeams() { toMenu(); flow.reset('main'); flow.go('teams'); }

registerScreens(flow, {
  setup,
  saveSetup: () => storeSetup(setup),
  labels: () => hud.labels,
  family: () => hud.family,
  startLabel: () => hud.startLabel,
  startMatch, resume, restart: newMatch, rematch: newMatch, quitToMenu, changeTeams,
  board, result,
  preview: (key) => { if (key === 'time' || key === 'quality') applyLook(); },
});

// Legenda e dicas dos menus seguem a última entrada.
input.onDeviceChange = (info) => { hud.setDevice(info); flow.refresh(); };

buildMatch(newSeed());
// Menus só para quem vai jogar; ?demo começa direto.
if (state === 'menu') { document.body.classList.add('menu'); flow.reset('title'); }

// Aba escondida no meio do jogo: pausa sozinho.
document.addEventListener('visibilitychange', () => { if (document.hidden && !demo) pause(); });

// ---------- sequência do gol e repetição ----------

function startReplay() {
  if (!goalSeq) return;
  goalSeq.replayed = true;
  const from = goalSeq.tick - Math.round(REPLAY_BEFORE / SIM_DT);
  const to = goalSeq.tick + Math.round(REPLAY_AFTER / SIM_DT);
  if (to - from < 30 || rec.count < 30) return;
  replay.start(from, to, REPLAY_SPEED);
  replayCam.variant = (replayCam.variant + 1) % 2;
  replayCam.n = 0;
  hud.setReplay(true);
  marks.hide();
  setState('replay');
}

function endReplay() {
  replay.stop(); // restaura o estado ao vivo
  hud.setReplay(false);
  cam.override = null;
  cam.cut = true;
  setState('play');
}

// Câmera da repetição: dois ângulos que se alternam, ambos sempre mirando a bola.
function updateReplayCam(dt, bp) {
  const side = goalSeq ? goalSeq.side : 1;
  const want = new THREE.Vector3();
  if (replayCam.variant === 0) {
    // Atrás do gol, alto, olhando o lance chegar.
    want.set(side * (HL + 15), 7.5, bp.z * 0.4 + 5 * side);
  } else {
    // Rasante do lado oposto ao da transmissão, acompanhando a bola.
    want.set(bp.x - side * 11, 2.6, Math.max(-HL, bp.z - 15));
  }
  const first = replayCam.n++ === 0;
  const kp = first ? 1 : 1 - Math.exp(-3 * dt);
  const kl = first ? 1 : 1 - Math.exp(-9 * dt);
  replayCam.pos.lerp(want, kp);
  replayCam.look.lerp(bp, kl);
  cam.override = replayCam;
}

// ---------- um tick de simulação com tudo que a apresentação observa ----------

function onMatchEvent(e) {
  hud.onEvent(e);
  if (!demo) rumbleFor(e);
  stats.onEvent(e);
  sfx.event(e, match);
  if (e.type === 'goal') {
    goalSeq = { t: 0, team: e.team, tick: rec.count, side: Math.sign(match.ball.x) || 1, replayed: false };
    crowd.celebrate(e.team);
    cam.shake(0.45);
  } else if (e.type === 'shot') {
    // Tremor só no chute forte (o evento sai no contato, com a velocidade já na bola).
    const b = match.ball, sp = Math.hypot(b.vx, b.vy, b.vz);
    if (sp > 24) cam.shake((sp - 24) / 20);
  } else if (e.type === 'post') {
    cam.shake(0.6);
  } else if (e.type === 'fulltime') {
    setState('fulltime');
    flow.reset('fulltime');
    demoWait = 10;
  }
}

function simTick(inp) {
  match.step(SIM_DT, inp);
  rec.record();
  const d = watch.tick();
  sfx.derived(d);
  stats.tick(match, d);
  for (const e of match.events) onMatchEvent(e);
  match.events.length = 0;
  // Intervalo: sem dois tempos na simulação, a apresentação para o relógio na
  // metade. Se a partida tiver "half", segue a troca dela.
  const dur = match.duration || MATCH.duration;
  const half = 'half' in match ? match.half >= 2 : match.time >= dur / 2;
  if (!halfShown && half && match.phase === 'play' && state === 'play') {
    halfShown = true;
    setState('halftime');
    flow.reset('halftime');
    demoWait = 4;
  }
}

// Entrada fora do jogo: menus e pular a repetição.
function menuInput(inp) {
  if (state === 'replay') {
    if (inp.startPressed || inp.passPressed || inp.shootPressed || inp.throughPressed) endReplay();
    return;
  }
  flow.input(inp);
}

// Aproximação da câmera: lance de perigo perto do gol.
function zoomTarget() {
  const b = match.ball, o = match.owner;
  if (goalSeq && match.phase === 'goal') return 1;
  const dGoal = HL - Math.abs(b.x);
  if (o && o.role !== 'GK') {
    if (Math.sign(b.x) !== attackDir(o.team) || dGoal > 26) return 0;
    const danger = match.charge > 0 || o.action === 'skill' || o.feintT > 0 || (o.kick && o.kick.kind === 'shot');
    return (danger ? 0.85 : 0.4) * Math.min(1, (26 - dGoal) / 10);
  }
  // Bola solta indo rápido para o gol (chute em viagem).
  const toward = b.vx * Math.sign(b.x) > 8;
  return !o && toward && dGoal < 30 ? 0.8 : 0;
}

// ---------- desenho ----------

function draw(alpha, dt, inReplay) {
  for (const v of playerViews) v.update(alpha, dt, !inReplay && v.p === match.controlled, v.p === match.owner, match.ball);
  ballView.update(alpha, dt);
  // Goleiro com a bola: ela é desenhada nas mãos dele, chegando lá aos poucos
  // para não saltar no instante da defesa.
  if (match.owner && match.owner.role === 'GK') {
    holdW = Math.min(1, holdW + dt * 9);
    playerViews[match.owner.id].handsPos(handPos);
    ballView.mesh.position.lerp(handPos, holdW);
  } else {
    holdW = 0;
  }
  const bp = ballView.mesh.position, b = match.ball;
  ballShadow.update(bp.x, bp.y, bp.z);
  ballNow.x = bp.x; ballNow.y = bp.y; ballNow.z = bp.z; ballNow.vx = b.vx; ballNow.vy = b.vy; ballNow.vz = b.vz;
  nets.update(dt, ballNow);

  if (inReplay) { updateReplayCam(dt, bp); cam.update(bp.x, bp.z, dt); }
  else if (state === 'menu') cam.update(Math.sin(performance.now() / 4000) * 8, 0, dt);
  else {
    const t = match.possessionTeam();
    cam.update(bp.x, bp.z, dt, { vx: b.vx, vz: b.vz, attack: t >= 0 && match.phase === 'play' ? attackDir(t) : 0, zoom: zoomTarget() });
  }
  marks.update(match, alpha, dt, lastMove, !demo && !inReplay && state === 'play');
  crowdLevel = sfx.frame(dt, match, state === 'paused');
  crowd.update(dt, crowdLevel);
  hud.update(match, dt);
  volume.update();
  drawScene();
}

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  input.poll(); // lê o controle todo quadro: toques curtos entre ticks não se perdem

  if (state === 'play') {
    acc += dt;
    while (acc >= SIM_DT) {
      const inp = input.sample();
      lastMove[0] = inp.moveX; lastMove[1] = inp.moveZ;
      if (match.phase === 'fulltime' && inp.startPressed) { newMatch(); }
      else if (inp.startPressed || inp.pausePressed) { pause(); break; }
      simTick(inp);
      acc -= SIM_DT;
      if (state !== 'play') break; // gol virou repetição, intervalo, fim de jogo
    }
  } else {
    menuInput(input.sample());
  }

  present(dt, acc / SIM_DT);
}

// Parte do quadro que não depende do relógio do navegador: sequência do gol,
// repetição e desenho. Separada para dar para dirigir pelo console (renderFrame).
function present(dt, alpha) {
  // Demo: telas de intervalo e fim seguem sozinhas.
  if (demo && (state === 'halftime' || state === 'fulltime') && (demoWait -= dt) <= 0) {
    if (state === 'halftime') resume(); else newMatch();
  }

  // Sequência do gol: alguns segundos ao vivo e depois a repetição.
  if (goalSeq) {
    if (state === 'play') goalSeq.t += dt;
    if (state === 'play' && !goalSeq.replayed && goalSeq.t > GOAL_LIVE) startReplay();
    if (match.phase !== 'goal' && state === 'play') goalSeq = null;
  }

  if (state === 'replay') {
    const a = replay.update(dt, SIM_DT);
    if (a < 0) { endReplay(); draw(alpha, dt, false); }
    else draw(a, dt * replay.speed, true);
    return;
  }
  draw(state === 'play' ? alpha : 1, state === 'paused' ? 0 : dt, false);
}

renderer.setAnimationLoop(frame);

// Para depurar no console do navegador. Partida, bonecos, gravação e torcida são
// recriados quando os times mudam, por isso aparecem como getters.
window.__game = {
  get match() { return match; },
  input, camera, cam,
  get playerViews() { return playerViews; },
  // Desenha um quadro na hora, sem esperar o navegador (útil para inspecionar poses).
  renderNow(dt = SIM_DT) {
    for (const v of playerViews) v.update(1, dt, v.p === match.controlled, v.p === match.owner, match.ball);
    ballView.update(1, dt);
    drawScene();
  },
  // Acrescentados pela apresentação:
  sound, sfx, stats,
  get rec() { return rec; },
  get replay() { return replay; },
  nets,
  get crowd() { return crowd; },
  screens, marks, hud, renderer, scene, stage, flow, setup,
  get state() { return state; },
  setState, pause, resume, newMatch, startGame: startMatch, startMatch, quitToMenu, changeTeams, startReplay, endReplay,
  // Entrada de menu como no laço (para dirigir os menus pelo console).
  menuInput(inp) { menuInput(inp || input.sample()); },
  // Um quadro inteiro do laço (entrada, simulação, desenho), para aba sem animação.
  loopFrame(dt = SIM_DT) { const now = performance.now(); last = now - dt * 1000; frame(now); },
  // Um tick completo (simulação + som + estatísticas + gravação), como no laço.
  // Só avança com o jogo correndo, igual ao laço de verdade. Sem essa trava, quem
  // dirige pelo console durante a repetição do gol simula por cima do estado
  // gravado e o mesmo gol é marcado de novo a cada volta. Devolve se avançou.
  tick(inp) {
    if (state !== 'play') return false;
    lastMove[0] = inp ? inp.moveX || 0 : 0; lastMove[1] = inp ? inp.moveZ || 0 : 0;
    simTick(inp);
    return true;
  },
  // Um quadro completo de apresentação (câmera, rede, torcida, indicadores).
  renderFrame(dt = SIM_DT) { present(dt, 1); },
};

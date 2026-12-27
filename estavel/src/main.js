// Ponto de entrada: laço do jogo e estados do aplicativo. A simulação corre em
// passo fixo (60 Hz) separada do desenho, que interpola entre o estado anterior
// e o atual: o jogo fica suave em qualquer taxa de quadros e a jogabilidade não
// muda com o FPS.
//
// Quem faz o quê:
//   app/session.js      a partida: montagem, tick, repetição do gol, desenho
//   ui/flow.js          quais telas existem e como se navega entre elas
//   ui/screens/         as telas gerais; ui/setup.js, as escolhas salvas
//   ui/palco.js         o fundo das telas, com a vitrine 3D (render/showcase.js)
//   ui/passagem.js      a troca suave de plano nas cobranças
// Aqui ficam só os estados (menu, entrada em campo, jogo, pausa...) e o
// que os liga: entrada, telas, som e partida.
import { SIM_DT } from './config.js';
import { Input } from './core/input.js';
import { createStage, BroadcastCamera } from './render/stage.js';
import { createShowcase } from './render/showcase.js';
import { Session, newSeed } from './app/session.js';
import { Hud } from './ui/hud.js';
import { Sound } from './audio/sound.js';
import { UiSound } from './audio/ui.js';
import { SoundDirector } from './audio/director.js';
import { Music } from './audio/music.js';
import { Stats } from './ui/stats.js';
import { Flow } from './ui/flow.js';
import { Palco } from './ui/palco.js';
import { Passagem } from './ui/passagem.js';
import { setPhotoSource } from './ui/kit.js';
import { registerScreens } from './ui/screens/index.js';
import { DEFAULT_SETUP, loadSetup, storeSetup, quickSpec } from './ui/setup.js';
import { Indicators } from './ui/indicators.js';

const params = new URLSearchParams(location.search);
const demo = params.has('demo'); // ?demo → IA contra IA

// Demo sempre com os mesmos times; quem joga começa da última escolha salva.
const setup = demo ? { ...DEFAULT_SETUP } : loadSetup();

const input = new Input();
const stage = createStage();
const { renderer, scene, camera } = stage;
const showcase = createShowcase(stage);
setPhotoSource((player, size) => showcase.photo(player, size));
const cam = new BroadcastCamera(camera);
const hud = new Hud();
const sound = new Sound();
const uiSound = new UiSound(sound);
const sfx = new SoundDirector(sound);
const music = new Music(sound);
const stats = new Stats();
const marks = new Indicators(scene, camera);
const root = document.getElementById('screen');
const palco = new Palco(document.getElementById('fundo'), showcase);
const flow = new Flow({ root, palco, sound: uiSound });
const session = new Session({ stage, cam, hud, sfx, stats, marks, demo });

let last = performance.now();
let acc = 0;
// 'menu' | 'intro' | 'play' | 'paused' | 'halftime' | 'replay' | 'fulltime'
let state = demo ? 'play' : 'menu';
let demoWait = 0;    // demo: espera antes de recomeçar/continuar sozinho
let opening = null;  // partida pedida, com o cartaz à vista: { spec, t, frames, built }

// ---------- estados ----------

function setState(s) {
  state = s;
  if (s === 'play' || s === 'intro') flow.close();
  document.body.dataset.state = s; // o placar e o resto da partida só aparecem no jogo
  sound.setPaused(s === 'paused' || s === 'menu');
  if (s !== 'play') acc = 0;
}
flow.overMatch = () => state !== 'menu';

const CAMERA = { perto: 0.82, padrao: 1, longe: 1.2 };
// Opções que mexem na imagem, na câmera e na partida: valem na hora.
function applySetup() {
  stage.setTimeOfDay(setup.time); stage.setQuality(setup.quality);
  applyPlay();
}
function applyPlay() {
  const m = session.match;
  cam.dist = CAMERA[setup.camera] || 1;
  cam.mode = setup.view !== 'auto' ? setup.view : m && m.lock ? 'perto' : 'tv'; // de longe, o jogador da carreira some do quadro
  if (m) m.autoSwitch = setup.autoSwitch;
  hud.setOptions({ tips: setup.tips, radar: setup.radar });
  const on = setup.rumble && !input.vibrate;
  input.vibrate = setup.rumble;
  if (on) input.rumble(140, 0.4, 0.4); // ligou: já se sente
}

// Monta a partida (quase 1 s de trabalho) e começa.
function build(spec) {
  session.build(spec);
  hud.setMatch(session);
  stage.setQuality(setup.quality);
  applyPlay();
}
const kickOff = () => setState(!demo && session.startIntro() ? 'intro' : 'play');

// Começa uma partida: a da escolha atual ou a que outra parte do jogo pedir
// (carreira), com times, regras e tela final próprios (formato em app/session.js).
// O cartaz do confronto entra primeiro e a montagem acontece com ele na tela.
function startMatch(spec = null) {
  const full = { ...quickSpec(setup), ...(spec || {}) };
  if (!spec) storeSetup(setup);
  opening = { spec: full, t: 0, frames: 0, built: false };
  setState('menu');
  flow.reset('opening', { spec: full });
}
const POSTER_MIN = 2.2; // s: dá para ler o cartaz mesmo num computador rápido
function updateOpening(dt) {
  const o = opening;
  o.t += Math.min(dt, 0.1);
  if (flow.wipe) return;
  // Dois quadros com o cartaz pronto antes de travar o navegador montando.
  if (!o.built) { if (++o.frames > 2) { o.built = true; build(o.spec); uiSound.match(); } return; }
  if (o.t >= POSTER_MIN || o.skip) { opening = null; kickOff(); }
}

function pause() {
  if (state !== 'play') return;
  setState('paused');
  uiSound.back();
  flow.reset('pause');
}

function resume() { if (state === 'paused' || state === 'halftime') setState('play'); }

// Mesma escolha, partida do zero (reiniciar e revanche).
function newMatch() { session.restart(); setState('play'); }

// Volta aos menus com o campo arrumado atrás deles.
function toMenu() { opening = null; session.restart(); setState('menu'); }

function quitToMenu() { toMenu(); flow.reset('main'); }
function changeTeams() { toMenu(); flow.reset('quick', {}, ['main']); }

// Vibração: curta e na medida do lance, só do que acontece com quem se controla (e a
// trave e o gol, que são de todos). Grave = motor da esquerda, agudo = o da direita.
const clamp01 = (v) => Math.max(0, Math.min(1, v));
session.onEvent = (e) => {
  if (demo) return;
  const m = session.match, c = m.controlled, b = m.ball, own = !!c && e.id === c.id;
  if (e.type === 'goal') { if (e.team === 0) input.rumble(420, 0.9, 0.6); else input.rumble(220, 0.45, 0.2); }
  else if (e.type === 'post') input.rumble(150, 0.35, 0.4 + 0.5 * clamp01((e.speed || 15) / 28));
  else if (e.type === 'shot' && own) { const k = clamp01((Math.hypot(b.vx, b.vy, b.vz) - 12) / 20); input.rumble(60 + 90 * k, 0.2 + 0.65 * k, 0.25 + 0.3 * k); }
  else if (e.type === 'tackle' && own) input.rumble(120, 0.35, 0.65);
  else if ((e.type === 'tackle' && c && c.action === 'stun') || (e.type === 'foul' && c && e.victim === c.id)) input.rumble(170, 0.65, 0.35);
};
// O corpo no gramado (app/session.js, felt): corte, freada, carrinho, ombro a ombro.
session.onFeel = (kind, k) => {
  if (demo || state !== 'play') return;
  if (kind === 'cut' && k > 0.4) input.rumble(50 + 45 * k, 0.1 + 0.25 * k, 0.15 + 0.3 * k);
  else if (kind === 'brake' && k > 0.4) input.rumble(70 + 60 * k, 0.15 + 0.3 * k, 0.1 * k);
  else if (kind === 'slide') input.rumble(180, 0.25, 0.35);
  else if (kind === 'duel') input.rumble(60 + 70 * k, 0.1 + 0.45 * k, 0.15 + 0.3 * k);
};
// O jogo vai mudar de plano (cobrança, saída de bola): o quadro atual some por cima do novo.
const passagem = new Passagem(renderer.domElement);
session.onCut = () => { if (state === 'play') passagem.pedida = true; };
session.onHalftime = () => { setState('halftime'); flow.reset('halftime'); demoWait = 4; };
// O jogador da carreira saiu de campo: quem joga escolhe se vê o resto.
session.onLockOut = (e) => { if (state !== 'play' || demo) return; setState('paused'); flow.reset('lockout', { how: e.how }); };
session.onFulltime = () => { setState('fulltime'); flow.reset(session.spec.endScreen || 'fulltime'); demoWait = 10; };

// O que as telas podem pedir ao jogo.
const app = {
  setup, sound, stage, showcase, session, input, hud, flow, demo,
  saveSetup: () => storeSetup(setup),
  applySetup,
  startMatch, skipPoster: () => { if (opening && opening.built) opening.skip = true; },
  resume, restart: newMatch, rematch: newMatch, quitToMenu, changeTeams, toMenu,
  inMatch: () => state !== 'menu',
  board: () => session.board(), report: () => session.report(),
};
registerScreens(flow, app);

// ---------- dispositivo e som ----------

let pads = 0;
input.onDeviceChange = (info) => {
  hud.setDevice(info); flow.setDevice(hud.family);
  if (info.pads > pads && info.name) flow.toast(info.guessed ? 'Os botões foram estimados: confira em Opções, Controles.' : 'Pronto para jogar.', { title: info.name, type: 'ok' });
  else if (info.pads < pads) { flow.toast('Reconecte ou continue no teclado.', { title: 'Controle desconectado', type: 'erro' }); pause(); }
  pads = info.pads;
};
window.addEventListener('keydown', (e) => {
  if (e.code !== 'KeyM' || e.repeat || (e.target && e.target.tagName === 'INPUT')) return;
  sound.toggleMute();
  flow.toast(sound.muted ? 'Som desligado (M liga de novo).' : 'Som ligado.');
  flow.refresh();
});

build({ ...quickSpec(setup), seed: newSeed() });
applySetup();
// Menus só para quem vai jogar; ?demo começa direto.
if (demo) document.body.dataset.state = 'play';
else { setState('menu'); flow.reset('title'); }
document.body.classList.remove('carregando');

// Aba escondida no meio do jogo: pausa sozinho.
document.addEventListener('visibilitychange', () => { if (document.hidden && !demo) pause(); });

function startReplay() { if (session.startReplay()) setState('replay'); }
function endReplay() { session.endReplay(); setState('play'); }
function endIntro() { session.endIntro(); setState('play'); }

// ---------- laço ----------

// Entrada fora do jogo: menus, e pular a entrada em campo ou a repetição.
function menuInput(inp) {
  if (state === 'replay' || state === 'intro') {
    if (!(inp.startPressed || inp.okPressed || inp.backPressed || inp.passPressed || inp.shootPressed || inp.throughPressed)) return;
    if (state === 'replay') endReplay(); else endIntro();
    return;
  }
  flow.input(inp);
}

function frame(now) {
  const dt = Math.max(0, Math.min(0.1, (now - last) / 1000)); // o relógio do navegador pode vir um pouco atrasado
  last = now;
  input.poll(); // lê o controle todo quadro: toques curtos entre ticks não se perdem

  if (state === 'play') {
    acc += dt;
    while (acc >= SIM_DT) {
      const inp = input.sample();
      if (session.match.phase === 'fulltime' && inp.startPressed) newMatch();
      else if (inp.startPressed || inp.pausePressed) { pause(); break; }
      session.tick(inp);
      acc -= SIM_DT;
      if (state !== 'play') break; // intervalo, fim de jogo
    }
  } else {
    menuInput(input.sample());
  }

  present(dt, acc / SIM_DT);
}

// Parte do quadro que não depende do relógio do navegador: telas, sequência do gol,
// repetição e desenho. Separada para dar para dirigir pelo console (renderFrame).
function present(dt, alpha) {
  // Demo: telas de intervalo e fim seguem sozinhas.
  if (demo && (state === 'halftime' || state === 'fulltime') && (demoWait -= dt) <= 0) {
    if (state === 'halftime') resume(); else newMatch();
  }
  flow.update(dt); passagem.update(dt);
  if (opening) updateOpening(dt);
  music.setScene(flow.music || (state === 'menu' && flow.cur ? 'leitura' : 'fora'));

  // Tela com mundo próprio (kart, baliza, altinha): ele anda e se desenha no lugar de tudo.
  if (state === 'menu' && flow.vista) { flow.vista.update(dt); flow.vista.render(); return; }
  // Menus: a vitrine, ou nada (o palco cobre a tela toda). O campo só é desenhado
  // para a tela que o mostra (opções de imagem).
  if (state === 'menu' && !flow.field) { if (showcase.active) { showcase.update(dt); showcase.render(); } return; }

  // Entrada em campo, até acabar ou ser pulada.
  if (state === 'intro') {
    if (session.drawIntro(dt)) { hud.face(session.introFace()); return; }
    endIntro();
  }
  // Gol: alguns segundos ao vivo e depois a repetição.
  if (state === 'play' && session.goalClock(dt)) startReplay();
  if (state === 'replay') {
    if (session.drawReplay(dt)) return;
    endReplay();
  }
  session.draw(state === 'play' ? alpha : 1, state === 'paused' ? 0 : dt, {
    menu: state === 'menu', paused: state === 'paused', marks: !demo && state === 'play',
  });
  passagem.depois();
}

renderer.setAnimationLoop(frame);

// Para depurar no console do navegador. Partida, bonecos e gravação são
// recriados quando os times mudam, por isso aparecem como getters.
window.__game = {
  get match() { return session.match; },
  input, camera, cam,
  get playerViews() { return session.playerViews; },
  // Desenha um quadro na hora, sem esperar o navegador (útil para inspecionar poses).
  renderNow(dt = SIM_DT) {
    const m = session.match;
    for (const v of session.playerViews) v.update(1, dt, v.p === m.controlled, v.p === m.owner, m.ball);
    session.ballView.update(1, dt);
    stage.render();
  },
  sound, music, sfx, stats, session, showcase, app, palco,
  get rec() { return session.rec; },
  get replay() { return session.replay; },
  nets: stage.nets, crowd: stage.crowd,
  screens: flow.panel, marks, hud, renderer, scene, stage, flow, setup,
  get state() { return state; },
  setState, pause, resume, newMatch, quitToMenu, changeTeams, startReplay, endReplay,
  // Pelo console a partida começa na hora, sem o cartaz (app.startMatch é a dos menus).
  startMatch(spec = null) { opening = null; build({ ...quickSpec(setup), ...(spec || {}) }); kickOff(); },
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
    session.tick(inp);
    return true;
  },
  // Um quadro completo de apresentação (telas, câmera, rede, torcida, indicadores).
  renderFrame(dt = SIM_DT) { present(dt, 1); },
};

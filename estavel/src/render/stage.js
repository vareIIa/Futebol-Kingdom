// Fachada da cena: monta renderizador, luz, gramado, gols, estádio, torcida e
// câmera a partir dos módulos de src/render/env/. Quem usa só conhece isto.
//
// createStage() devolve { renderer, scene, camera, nets, crowd, ballShadow, sun,
// render, setTimeOfDay, setQuality, timeOfDay, quality }. Desenhar com
// renderer.render(scene, camera) continua funcionando (sem pós-processamento):
// o que precisa acontecer a cada quadro roda em scene.onBeforeRender.
import * as THREE from 'three';
import { Lighting } from './env/light.js';
import { buildPitch } from './env/pitch.js';
import { Nets } from './env/nets.js';
import { Crowd } from './env/crowd.js';
import { buildStadium } from './env/stadium.js';
import { BallShadow, PlayerContacts } from './env/contact.js';
import { ActorFX } from './env/actorfx.js';
import { PostFX } from './env/post.js';
import { TIMES, TOWERS } from './env/times.js';

export { Nets } from './env/nets.js';
export { Crowd } from './env/crowd.js';
export { BroadcastCamera } from './env/camera.js';

// Níveis de qualidade. Custo medido em cada um no relatório da frente B2.
const QUALITY = {
  low: { dpr: 1, shadow: 2048, post: false, bloom: 0 },
  medium: { dpr: 1.5, shadow: 2048, post: true, bloom: 0.8 },
  high: { dpr: 2, shadow: 4096, post: true, bloom: 1 },
};
const ORDER = ['low', 'medium', 'high'];

export function createStage() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // ACES tira o aspecto "plástico" das cores puras e segura os realces.
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  document.body.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const light = new Lighting(renderer, scene);

  const pitch = buildPitch(renderer);
  scene.add(pitch);
  const nets = new Nets(scene);
  const crowd = new Crowd(scene);
  const stadium = buildStadium();
  scene.add(stadium.group);
  const ballShadow = new BallShadow(scene);
  const contacts = new PlayerContacts(scene);
  const actors = new ActorFX(scene);

  const camera = new THREE.PerspectiveCamera(36, window.innerWidth / window.innerHeight, 1, 700);
  camera.position.set(0, 30, 62);
  const post = new PostFX(renderer, scene, camera);

  // Trabalho por quadro, preso à cena: roda com renderer.render direto ou com
  // o pós-processamento (o passe de cena chama renderer.render também).
  scene.onBeforeRender = (r, s, cam) => {
    actors.update();
    light.update(cam);
    contacts.update(actors.players);
  };

  let tod = 'dusk', level = 'high';

  const setTimeOfDay = (id) => {
    const p = TIMES[id];
    if (!p) return;
    tod = id;
    light.set(p);
    pitch.userData.sheen.value = p.sheen;
    actors.setRim(p.rim.color, p.rim.strength);
    stadium.setLights(p.lamps, p.glow, p.screen, p.stands);
    crowd.setShade(p.stands);
    // Raios de sombra das torres que não são a luz principal.
    const others = p.contact.spokes > 0 ? TOWERS.filter((t) => t !== p.sun.pos) : [];
    contacts.set(p.contact.blob, p.contact.spokes, others);
    post.set(p);
  };

  const applySize = () => {
    renderer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    post.setSize();
  };

  // Teto posto pela queda automática: main.js reaplica a opção salva a cada
  // partida, e sem o teto o jogo voltaria ao nível que já se mostrou pesado.
  let cap = 'high';
  const setQuality = (q) => {
    if (!QUALITY[q]) return;
    if (ORDER.indexOf(q) > ORDER.indexOf(cap)) q = cap;
    const Q = QUALITY[q];
    level = q;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, Q.dpr));
    light.setShadowSize(Q.shadow);
    post.bloomScale = Q.bloom;
    if (Q.post) post.ready(); // começa a carregar os módulos antes de precisar
    if (TIMES[tod]) post.set(TIMES[tod]);
    applySize();
  };

  window.addEventListener('resize', applySize);

  // Queda automática: se o intervalo entre quadros ficar longo por alguns
  // segundos, desce um nível. Intervalos muito longos (aba escondida, painel
  // oculto, pausa do navegador) não contam.
  let last = 0, ema = 16.7, slow = 0;
  const watchFrame = () => {
    const now = performance.now(), dt = now - last;
    last = now;
    if (dt <= 0 || dt > 120) return;
    ema += (dt - ema) * 0.05;
    slow = ema > 28 ? slow + dt : Math.max(0, slow - dt * 0.5);
    if (slow > 3000 && stage.autoQuality && level !== 'low') {
      const down = ORDER[ORDER.indexOf(level) - 1];
      console.info(`Qualidade gráfica: ${level} → ${down} (quadro médio ${ema.toFixed(1)} ms)`);
      cap = down;
      setQuality(down);
      slow = 0; ema = 16.7;
    }
  };

  const render = () => {
    watchFrame();
    if (QUALITY[level].post) post.render();
    else renderer.render(scene, camera);
  };

  const stage = {
    renderer, scene, camera, nets, crowd, ballShadow, sun: light.sun,
    render, setTimeOfDay, setQuality,
    timeOfDay: () => tod,
    quality: () => level,
    autoQuality: true,
    // Para depurar pelo console: partes internas.
    _env: { light, post, actors, contacts, stadium, pitch },
  };
  setTimeOfDay(tod);
  setQuality(level);
  scene.userData.stage = stage; // alcançável pelo console (__game.scene.userData.stage)
  return stage;
}

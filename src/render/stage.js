// Fachada da cena: monta renderizador, luz, gramado, gols, estádio, torcida e
// câmera a partir dos módulos de src/render/env/. Quem usa só conhece isto.
//
// createStage() devolve { renderer, scene, camera, nets, crowd, ballShadow, turf, sun,
// render, setTimeOfDay, setQuality, timeOfDay, quality, usaCampo, campo }. Desenhar com
// renderer.render(scene, camera) continua funcionando (sem pós-processamento):
// o que precisa acontecer a cada quadro roda em scene.onBeforeRender.
//
// await stage.usaCampo(campo, hora) troca o lugar da partida (data/campos.js): o estádio sai de
// cena e entra a quadra (quadras/index.js), ou o contrário. nets, turf e crowd passam a ser os de
// lá: quem usa lê do stage a cada quadro.
import * as THREE from 'three';
import { Lighting } from './env/light.js';
import { buildPitch } from './env/pitch.js';
import { Nets } from './env/nets.js';
import { Crowd } from './env/torcida/index.js';
import { buildStadium } from './env/stadium.js';
import { Beira } from './env/beira.js';
import { BallShadow, PlayerContacts } from './env/contact.js';
import { ActorFX } from './env/actorfx.js';
import { Turf } from './env/turf.js';
import { PostFX } from './env/post.js';
import { Ritmo } from './env/ritmo.js';
import { TIMES, TOWERS } from './env/times.js';
import { tagEnv } from './env/common.js';
import { ESTADIO } from '../data/campos.js';
import { montaQuadra } from './quadras/index.js';

export { Nets } from './env/nets.js';
export { Crowd } from './env/torcida/index.js';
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
  const stadium = buildStadium(), crowd = new Crowd(scene, renderer, stadium.pinta);
  scene.add(stadium.group);
  const ballShadow = new BallShadow(scene);
  const contacts = new PlayerContacts(scene);
  const actors = new ActorFX(scene);
  const turf = new Turf(scene, { renderer, pitch });

  const camera = new THREE.PerspectiveCamera(36, window.innerWidth / window.innerHeight, 1, 700);
  camera.position.set(0, 30, 62);
  const beira = new Beira(scene, { camera, bola: () => ballShadow.mesh.position }); crowd.junto.push(beira);
  const post = new PostFX(renderer, scene, camera), ritmo = new Ritmo(renderer.getContext());
  // O estádio num grupo só, para sair de cena inteiro quando a partida é numa quadra.
  const estadio = tagEnv(new THREE.Group()); estadio.name = 'estadio'; scene.add(estadio);
  estadio.add(pitch, stadium.group, crowd.figuras, crowd.cadeiras, crowd.bandeiras, beira.grupo, ...nets.goals.map((g) => g.grp), ...turf.pedacos.malhas, turf.volume.fio, turf.volume.disco);

  // Trabalho por quadro, preso à cena: roda com renderer.render direto ou com
  // o pós-processamento (o passe de cena chama renderer.render também).
  scene.onBeforeRender = (r, s, cam) => {
    actors.update();
    light.update(cam);
    contacts.update(actors.players);
    if (Q) Q.view(r, cam); else { turf.view(r, cam); nets.view(r, cam); }
  };

  let tod = 'dusk', level = 'high';
  let Q = null, pedido = 0, times = null; // a quadra em uso, a troca mais nova e os uniformes que a torcida veste

  // O que muda para todo mundo com a hora: luz, bonecos, sombra curta e revelação da imagem.
  // focos: as torres que não são a luz principal e riscam sombra no pé dos bonecos.
  const ilumina = (p, focos) => {
    light.set(p);
    actors.setRim(p.rim.color, p.rim.strength); actors.setShade(p.shade.color, p.shade.level);
    contacts.set(p.contact.blob, p.contact.spokes, p.contact.spokes > 0 ? focos : []);
    post.set(p);
  };
  const setTimeOfDay = (id) => {
    const p = TIMES[id];
    // Na quadra a hora é a do lugar; a do estádio fica guardada para a volta.
    if (Q) { if (p) tod = id; if (Q.horas.includes(id)) { Q.poeHora(id); ilumina(Q.luz, Q.luz.focos || []); } return; }
    if (!p) return;
    tod = id;
    ilumina(p, TOWERS.filter((t) => t !== p.sun.pos));
    pitch.userData.sheen.value = p.sheen;
    stadium.setLights(p.lamps, p.glow, p.screen, p.stands, p.boards);
    crowd.setShade(p.stands);
    turf.setTime(p); nets.setTime(p);
  };

  // Lado do mapa de sombra: na quadra, metade já dá mais pontos por metro do que o estádio tem.
  const sombra = () => QUALITY[level].shadow / (Q?.area ? 2 : 1);
  // Põe a quadra q (ou o estádio, sem q) no lugar do que está em cena.
  const entra = (q) => {
    const antes = Q; Q = q;
    const novo = q || { nets, turf, crowd }; novo.turf.heard = stage.turf.heard;
    stage.nets = novo.nets; stage.turf = novo.turf; stage.crowd = novo.crowd; if (times) novo.crowd.setTeams(...times);
    estadio.visible = !q; if (q) scene.add(q.group); light.usaArea(q?.area); light.setShadowSize(sombra());
    if (antes) antes.dispose();
  };
  const usaCampo = async (campo = ESTADIO, hora = '') => {
    const meu = ++pedido;
    if (campo.lugar === ESTADIO.lugar) { if (Q) entra(null); setTimeOfDay(TIMES[hora] ? hora : tod); return null; }
    if (Q?.campo !== campo) {
      const q = await montaQuadra(stage, campo, hora, { vivo: () => meu === pedido });
      if (!q) return Q;      // pediram outro lugar no meio
      entra(q); q.setQuality(level);
    } else Q.poeHora(hora);
    ilumina(Q.luz, Q.luz.focos || []);
    return Q;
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
  const setQuality = (q, queda = false) => {
    if (!QUALITY[q]) return;
    if (ORDER.indexOf(q) > ORDER.indexOf(cap)) q = cap;
    const N = QUALITY[q];
    // Nível escolhido na tela de opções volta ao tamanho cheio; na queda, a cena segue pequena
    // e cresce sozinha se couber.
    if (q !== level) { if (queda) ritmo.recomeca(); else ritmo.zera(); post.setScale(ritmo.escala); }
    level = q;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, N.dpr));
    light.setShadowSize(sombra());
    post.bloomScale = N.bloom;
    turf.setQuality(q); nets.setQuality(q); Q?.setQuality(q);
    if (N.post) post.ready(); // monta antes de precisar
    post.set(Q ? Q.luz : TIMES[tod]);
    applySize();
  };

  window.addEventListener('resize', applySize);

  // Quando a placa não acompanha, primeiro a cena encolhe (ritmo.js). Se já encolheu tudo, ou
  // se quem segura é o processador, e o intervalo entre quadros continua longo por alguns
  // segundos, desce um nível. Intervalos muito longos (aba escondida, painel oculto, pausa do
  // navegador) não contam.
  let last = 0, ema = 16.7, slow = 0;
  const watchFrame = () => {
    const now = performance.now(), dt = now - last;
    last = now;
    if (!stage.autoQuality || dt <= 0 || dt > 120) return;
    if (ritmo.quadro(dt)) { post.setScale(ritmo.escala); slow = 0; }
    ema += (dt - ema) * 0.05;
    slow = ema > 28 && !ritmo.podeEncolher ? slow + dt : Math.max(0, slow - dt * 0.5);
    if (slow > 3000 && level !== 'low') {
      const down = ORDER[ORDER.indexOf(level) - 1];
      console.info(`Qualidade gráfica: ${level} → ${down} (quadro médio ${ema.toFixed(1)} ms)`);
      cap = down;
      setQuality(down, true);
      slow = 0; ema = 16.7;
    }
  };

  // Nível baixo: direto na tela, o mais barato, enquanto a placa der conta do tamanho cheio.
  const render = () => {
    watchFrame();
    const medindo = stage.autoQuality;
    if (medindo) ritmo.comeca();
    if (QUALITY[level].post || post.escala < 1) post.render();
    else renderer.render(scene, camera);
    if (medindo) ritmo.termina();
  };

  const stage = {
    renderer, scene, camera, nets, crowd, ballShadow, turf, sun: light.sun,
    render, setTimeOfDay, setQuality, usaCampo,
    campo: () => (Q ? Q.campo : ESTADIO),
    quadra: () => Q,
    timeOfDay: () => tod,
    quality: () => level,
    autoQuality: true,
    // Para depurar pelo console: partes internas.
    _env: { light, post, ritmo, actors, contacts, stadium, pitch, beira },
  };
  const veste = crowd.setTeams; // (a quadra que entrar depois veste as mesmas cores)
  crowd.setTeams = (a, b) => { times = [a, b]; veste.call(crowd, a, b); };
  setTimeOfDay(tod);
  setQuality(level);
  scene.userData.stage = stage; // alcançável pelo console (__game.scene.userData.stage)
  return stage;
}

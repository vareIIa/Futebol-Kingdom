// Vitrine 3D dos menus: um a três jogadores num estúdio de fundo infinito, fora
// do campo, com a mesma malha e a mesma animação da partida. As telas só
// conhecem o que createShowcase() devolve (docs/contrato.md, "Vitrine").
//
// Usa o renderizador da partida com cena, luz e câmera próprias. Nada é criado
// até a primeira chamada de show() ou photo(), e a memória volta alguns segundos
// depois de clear() (trocar de tela com um clear/show no meio não refaz tudo).
import * as THREE from 'three';
import { BallView, PlayerView } from './actors.js';
import { menuBall, pousa } from './anim/gestures/menu.js';
import { Player } from '../sim/player.js';
import { disposeBody, setBodyLook, warmBody } from './anim/body/index.js';
import { compila } from './compila.js';
import { Enfeites, Pessoa } from './modelos/estudio.js';

const INKS = [0x17a05a, 0xf4d21f, 0xf2662b];       // sem clube (docs/contrato.md, "Cor")
const KIT = { shirt: 0xf3f5f4, shorts: 0x15181c, socks: 0xf3f5f4, gk: 0xf4d21f, trim: 0x15181c };
const IDS = 900;                                    // ids dos bonecos da vitrine (não batem com os da partida)
const KEEP_MS = 5000;                               // folga entre clear() e devolver a memória
const PHOTO_CACHE = 240;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const ease = (k, dt) => 1 - Math.exp(-k * dt);
const EYE = { x: 0, y: 1.66, z: 3 };                 // quem é fotografado olha para cá
const wrap = (a) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

// Vistas: y = altura mirada (m), h = quanto da altura cabe na tela (m), w = largura
// que precisa caber, fov (graus), el = câmera acima do alvo (rad), turn = giro do
// boneco, head = quanto a mira acompanha a cabeça.
const VIEWS = {
  corpo: { y: 0.93, h: 2.3, w: 1.1, fov: 20, el: 0.05, turn: 0.32, head: 0 },
  busto: { y: 1.4, h: 0.98, w: 0.75, fov: 20, el: 0.03, turn: 0.36, head: 0.6 },
  rosto: { y: 1.665, h: 0.46, w: 0.34, fov: 18, el: 0.02, turn: 0.42, head: 1 },
  pes: { y: 0.2, h: 0.78, w: 0.6, fov: 22, el: 0.2, turn: 0.75, head: 0 },
  costas: { y: 1.18, h: 1.5, w: 0.9, fov: 20, el: 0.04, turn: Math.PI - 0.3, head: 0 },
  duelo: { y: 0.98, h: 2.25, w: 2.3, fov: 20, el: -0.02, turn: 0, head: 0, todos: true },
  taca: { y: 1.24, h: 2.95, w: 1.3, fov: 20, el: -0.03, turn: 0.28, head: 0 }, // braços e taça para o alto
  mesa: { y: 1.03, h: 1.5, w: 1.6, fov: 20, el: 0.045, turn: 0, head: 0 },
  // Cenas: o plano de todos e o fechado em quem fala (view, alvo).
  dois: { y: 1.24, h: 1.42, w: 0.95, fov: 21, el: 0.015, turn: 0, head: 0, todos: true },
  fala: { y: 1.5, h: 0.78, w: 0.6, fov: 19, el: 0.012, turn: 0, head: 0.75, so: true },
};
const SIDE = { left: -0.235, center: 0, right: 0.235 }; // fração da largura da tela
// Luz de estúdio; setBackdrop troca o que a hora do lugar mudar.
const LUZ = { cor: 0xfff1e2, forca: 2.25, enche: 0xe4ecff, encheForca: 0.7, ceu: 0.42, ambiente: 0.42 };

// ---------- fundo ----------
// Degradê das três tintas na vertical, misturado em OKLab (o meio não fica
// lamacento) e com um grão menor que um degrau de 8 bits, que apaga as faixas. As
// cores saem como entraram: sem mapeamento de tons, vinheta de até 5%.
const BACK_FRAG = /* glsl */`
  uniform vec3 uInk[3]; uniform sampler2D uPrint; uniform float uHasPrint; uniform vec3 uQuadro;
  varying vec2 vUv;
  vec3 lin(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
  vec3 srgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
  vec3 toLab(vec3 c) {
    c = lin(c);
    vec3 l = pow(vec3(dot(c, vec3(0.4122214708, 0.5363325363, 0.0514459929)), dot(c, vec3(0.2119034982, 0.6806995451, 0.1073969566)), dot(c, vec3(0.0883024619, 0.2817188376, 0.6299787005))), vec3(1.0 / 3.0));
    return vec3(dot(l, vec3(0.2104542553, 0.7936177850, -0.0040720468)), dot(l, vec3(1.9779984951, -2.4285922050, 0.4505937099)), dot(l, vec3(0.0259040371, 0.7827717662, -0.8086757660)));
  }
  vec3 fromLab(vec3 c) {
    vec3 l = vec3(c.x + 0.3963377774 * c.y + 0.2158037573 * c.z, c.x - 0.1055613458 * c.y - 0.0638541728 * c.z, c.x - 0.0894841775 * c.y - 1.2914855480 * c.z);
    l = l * l * l;
    return srgb(clamp(vec3(dot(l, vec3(4.0767416621, -3.3077115913, 0.2309699292)), dot(l, vec3(-1.2684380046, 2.6097574011, -0.3413193965)), dot(l, vec3(-0.0041960863, -0.7034186147, 1.7076147010))), 0.0, 1.0));
  }
  float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  void main() {
    vec2 q = (vUv - 0.5) / uQuadro.x + 0.5 + uQuadro.yz;
    float t = 1.0 - q.y;
    vec3 a = toLab(uInk[0]), b = toLab(uInk[1]), c = toLab(uInk[2]);
    vec3 col = fromLab(t < 0.5 ? mix(a, b, smoothstep(0.06, 0.5, t)) : mix(b, c, smoothstep(0.5, 0.94, t)));
    vec2 d = vUv - 0.5;
    col *= 1.0 - 0.05 * smoothstep(0.35, 0.75, length(d));
    if (uHasPrint > 0.5) { vec4 p = texture2D(uPrint, q); col = p.rgb + col * (1.0 - p.a); }
    col += (hash(gl_FragCoord.xy) + hash(gl_FragCoord.xy + 57.3) - 1.0) / 255.0;
    gl_FragColor = vec4(col, 1.0);
  }`;

function makeBackdrop() {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uInk: { value: INKS.map(() => new THREE.Vector3()) }, uPrint: { value: null }, uHasPrint: { value: 0 }, uQuadro: { value: new THREE.Vector3(1, 0, 0) } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 1.0, 1.0); }',
    fragmentShader: BACK_FRAG, depthTest: false, depthWrite: false, toneMapped: false,
  });
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false; m.renderOrder = -1000;
  return m;
}

// ---------- estúdio ----------
// Luz de retrato: principal alta de um lado (com sombra macia), preenchimento do
// outro, dois recortes por trás e as tintas do fundo rebatendo por cima e por baixo.
// O ambiente (makeEnv) dá o brilho largo da pele, da chuteira e dos olhos: é ele que
// desenha o volume dos tons escuros.
function addLights(scene) {
  const key = new THREE.DirectionalLight(0xfff1e2, 2.25);
  key.position.set(-1.9, 3.1, 3.6); key.target.position.set(0, 0.95, 0);
  key.castShadow = true; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.014;
  const c = key.shadow.camera; c.top = 1.5; c.bottom = -1.5; c.near = 0.5; c.far = 9;
  const fill = new THREE.DirectionalLight(0xe4ecff, 0.7); fill.position.set(3, 1.6, 3);
  const rimL = new THREE.DirectionalLight(0xffffff, 1.7); rimL.position.set(-3, 2.6, -2.6);
  const rimR = new THREE.DirectionalLight(0xffffff, 2.1); rimR.position.set(3, 2.2, -2.4);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 0.42);
  scene.add(key, key.target, fill, rimL, rimR, hemi);
  return { key, fill, rimL, rimR, hemi };
}
// Poucos pontos por metro de propósito: o filtro da placa alarga a borda e a sombra
// sai de janela grande, não de lâmpada.
function shadowSize(key, half, px) {
  const c = key.shadow.camera; if (c.right === half && key.shadow.mapSize.x === px) return;
  c.left = -half; c.right = half; c.updateProjectionMatrix(); key.shadow.mapSize.set(px, px);
  if (key.shadow.map) { key.shadow.map.dispose(); key.shadow.map = null; }
}

// Reflexos do estúdio: um salão claro com três painéis de luz.
function makeEnv(renderer) {
  const s = new THREE.Scene(), ball = new THREE.SphereGeometry(8, 24, 16), P = ball.attributes.position, col = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) { const y = P.getY(i) / 8, v = y > 0 ? 0.42 + 0.55 * y : 0.42 + 0.26 * y; col.fill(v, i * 3, i * 3 + 3); }
  ball.setAttribute('color', new THREE.BufferAttribute(col, 3));
  s.add(new THREE.Mesh(ball, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  for (const [x, y, z, w, h, k] of [[-3.4, 3.0, 3.6, 3.0, 2.2, 8], [4.2, 1.8, 2.2, 0.9, 3.2, 5], [0.5, 4.8, -2.5, 4.5, 1.4, 5]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); m.material.color.setScalar(k);
    m.position.set(x, y, z); m.lookAt(0, 1, 0); s.add(m);
  }
  const g = new THREE.PMREMGenerator(renderer), rt = g.fromScene(s, 0.035);
  g.dispose(); s.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
  return rt;
}

// Piso: a cena vista de baixo do chão, desenhada em meia resolução, borrada conforme
// se afasta dos pés e quase apagada. Só um brilho de chão encerado.
function makeMirror() {
  const rt = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, samples: 4 });
  const mat = new THREE.ShaderMaterial({
    uniforms: { tRef: { value: rt.texture }, uM: { value: new THREE.Matrix4() }, uFeet: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] }, uAsp: { value: 1 } },
    vertexShader: 'uniform mat4 uM; varying vec4 vR; varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vR = uM * w; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */`
      uniform sampler2D tRef; uniform vec3 uFeet[3]; uniform float uAsp; varying vec4 vR; varying vec3 vW;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main() {
        float d = min(length(vW - uFeet[0]), min(length(vW - uFeet[1]), length(vW - uFeet[2])));
        float k = 0.26 * exp(-d * 2.3) * (1.0 - smoothstep(1.0, 1.7, d));
        if (k < 0.004) discard;
        vec2 uv = vR.xy / vR.w; float r = 0.0015 + 0.013 * smoothstep(0.05, 1.1, d), a0 = hash(gl_FragCoord.xy) * 6.283;
        vec4 s = vec4(0.0);
        for (int i = 0; i < 12; i++) { float t = (float(i) + 0.5) / 12.0, a = a0 + float(i) * 2.39996; s += texture2D(tRef, uv + r * sqrt(t) * vec2(cos(a) / uAsp, sin(a))); }
        s /= 12.0;
        gl_FragColor = vec4(s.rgb / max(s.a, 1e-3), k * s.a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(6, 5).rotateX(-Math.PI / 2), mat); mesh.position.y = 0.002; mesh.renderOrder = 2;
  const cam = new THREE.PerspectiveCamera(), eye = new THREE.Vector3(), to = new THREE.Vector3(), bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  return {
    mesh, rt,
    draw(renderer, scene, view, hide) {
      renderer.getDrawingBufferSize(_sz);
      const w = Math.ceil(_sz.x / 2), h = Math.ceil(_sz.y / 2); if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
      eye.setFromMatrixPosition(view.matrixWorld); to.set(0, 0, -1).transformDirection(view.matrixWorld).add(eye);
      cam.position.set(eye.x, -eye.y, eye.z); cam.up.set(0, -1, 0); cam.lookAt(to.x, -to.y, to.z);
      cam.projectionMatrix.copy(view.projectionMatrix); cam.projectionMatrixInverse.copy(view.projectionMatrixInverse); cam.updateMatrixWorld();
      mat.uniforms.uM.value.copy(bias).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse); mat.uniforms.uAsp.value = w / h;
      const auto = renderer.shadowMap.autoUpdate, ca = renderer.getClearAlpha(), was = hide.map((o) => o.visible); renderer.getClearColor(_cc);
      hide.forEach((o) => { o.visible = false; }); renderer.shadowMap.autoUpdate = false; renderer.setClearColor(0x000000, 0);
      renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(null);
      renderer.setClearColor(_cc, ca); renderer.shadowMap.autoUpdate = auto; hide.forEach((o, i) => { o.visible = was[i]; });
    },
    dispose() { rt.dispose(); mesh.geometry.dispose(); mat.dispose(); },
  };
}
const EXPOSURE = 0.86;
const _sz = new THREE.Vector2(), _cc = new THREE.Color();

// Piso da sombra: nítida junto do pé, larga e fraca longe dele, como luz de janela
// grande. Dezesseis leituras do mapa num disco que abre com a distância.
function makeFloor() {
  const mat = new THREE.ShadowMaterial({ color: 0x000000, opacity: 0.30 }), m = new THREE.Mesh(new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), mat);
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uFeet = mat.userData.feet;
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying vec3 vFl;\nvoid main() {\n vFl = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', /* glsl */`varying vec3 vFl; uniform vec3 uFeet[3];
      float piso() {
        float s = 0.0;
        #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
          float d = min(length(vFl - uFeet[0]), min(length(vFl - uFeet[1]), length(vFl - uFeet[2])));
          if (d > 1.9) return 0.0;
          vec3 c = vDirectionalShadowCoord[0].xyz / vDirectionalShadowCoord[0].w; c.z += directionalLightShadows[0].shadowBias;
          float r = 0.004 + 0.040 * smoothstep(0.1, 1.5, d), a = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) * 6.283;
          for (int i = 0; i < 16; i++) { float q = float(i) + 0.5; s += 1.0 - texture2DCompare(directionalShadowMap[0], c.xy + r * sqrt(q / 16.0) * vec2(cos(a + q * 2.39996), sin(a + q * 2.39996)), c.z); }
          s *= exp(-1.5 * d) * (1.0 - smoothstep(1.2, 1.9, d)) / 16.0;
        #endif
        return s;
      }
      void main() {`).replace('( 1.0 - getShadowMask() )', 'piso()');
  };
  m.receiveShadow = true;
  return m;
}

// Mancha larga sob o boneco: o contato que a luz macia não desenha.
function makeBlob() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const g = cv.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [t, a] of [[0, 0.62], [0.35, 0.36], [0.7, 0.10], [1, 0]]) gr.addColorStop(t, `rgba(0,0,0,${a})`);
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const mat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, opacity: 0.6 }), m = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.95, 0.72).rotateX(-Math.PI / 2), mat, 3);
  m.position.y = 0.004; m.renderOrder = 1; m.frustumCulled = false; m.count = 0;
  return m;
}

// Bola parada longe: o que a animação da partida espera receber.
const still = (x = 0, y = 0.11, z = 0) => ({ x, y, z, px: x, py: y, pz: z, vx: 0, vy: 0, vz: 0, spinY: 0 });
const _b = new THREE.Vector3(), _ax = new THREE.Vector3(), _q = new THREE.Quaternion();

// Boneco numa pose de menu (gestures/menu.js), num ponto do estúdio, com a bola
// que a pose pedir.
class Figure {
  constructor(scene, i, detail = 4) { this.scene = scene; this.detail = detail; this.id = IDS + i; this.view = null; this.item = null; this.ball = null; this.far = still(0, 0.11, 30); }
  set(item) {
    const p0 = this.view && this.view.p, gk = !!item.gk;
    const height = item.height ?? 1.8, lookKey = JSON.stringify(item.look || null);
    // Só trocar entre linha e goleiro monta o boneco de novo.
    if (!p0 || (p0.role === 'GK') !== gk) {
      this.dispose();
      const p = new Player(this.id, 0, -1, gk ? 'GK' : 'FW', 0, 0);
      p.height = height; p.look = item.look; p.hero = this.detail;
      this.write(p, item);
      this.view = new PlayerView(this.scene, p);
      this.kit = null;
    } else {
      const p = this.view.p, name = p.name;
      this.write(p, item);
      // Número e nome vão pintados na camisa: mudam junto com a aparência.
      if (lookKey !== this.lookKey || p.height !== height || this.num !== p.number || name !== p.name) { p.look = item.look; p.height = height; setBodyLook(this.view, p); }
    }
    this.num = this.view.p.number; this.lookKey = lookKey; this.item = item;
    const kit = item.kit || KIT;
    if (this.kit !== kit) { this.kit = kit; this.view.setKit(kit, gk); }
  }
  // A próxima troca de aparência, em fatias.
  warm(item, masks) { const p = this.view.p; return warmBody(this.view, Object.assign(Object.create(p), { look: item.look, height: item.height ?? 1.8, number: item.number ?? p.number }), masks); }
  write(p, item) {
    p.number = item.number ?? (item.gk ? 1 : 10); p.name = item.name || null; p.foot = item.foot || 'R'; p.celebration = item.celebration || null;
    if (item.pose || !p.menuPose) this.pose(item.pose || 'espera', p);
  }
  pose(name, p = this.view && this.view.p) { if (p && p.menuPose !== name) { p.menuPose = name; p.menuT = 0; } }
  falar(on) { this.view.p.menuFala = on; }
  place(x, z, yaw) {
    const p = this.view.p;
    p.x = p.px = x; p.z = p.pz = z; p.facing = p.pFacing = Math.PI / 2 - yaw;
  }
  update(dt, eye, lado) {
    const v = this.view, p = v.p;
    p.menuEye = eye; p.menuLado = -lado; p.menuT += dt;
    v.update(1, dt, false, false, this.far);
    if (!menuBall(v, _b)) { if (this.ball) this.ball.mesh.visible = false; return; }
    const m = (this.ball || (this.ball = new BallView(this.scene, still()))).mesh;
    // A bola roda com o caminho que fez (rolando sob a sola, subindo na embaixadinha).
    if (m.visible) {
      _ax.set(_b.z - m.position.z, 0, m.position.x - _b.x);
      const d = _ax.length();
      if (d > 1e-5 && d < 0.3) m.quaternion.premultiply(_q.setFromAxisAngle(_ax.divideScalar(d), d / 0.11));
    }
    m.position.copy(_b); m.visible = true;
  }
  dispose() {
    if (this.ball) { this.scene.remove(this.ball.mesh); this.ball = null; }
    if (!this.view) return;
    this.scene.remove(this.view.root); disposeBody(this.view); this.view = null;
  }
}

export function createShowcase(stage) {
  const { renderer } = stage;
  let S = null;             // cena montada (só existe com a vitrine em uso)
  let figs = [], freeing = 0, t = 0;
  const inks = INKS.map((c) => new THREE.Color(c));
  let warming = null, print = null, enfeites = [];
  // Câmera: C é o que está na tela, G é para onde vai.
  const C = { x: 0, y: 0.93, z: 0, dist: 6, el: 0, fov: 20, off: 0, up: 0, base: 0 }, G = { ...C };
  let viewName = 'corpo', off = 0, up = 0, zoom = 1, cut = true, alvo = 0, avanca = 0, desde = 0;
  // Impresso do fundo visto como lugar: quanto aproxima e para onde desloca (null = cartaz parado).
  let quadro = null, luz = LUZ;
  const spin = { yaw: 0, vel: 0, add: 0, home: false };
  // Virar para uma vista é com o corpo: arranca, vai na velocidade de quem dá passos e assenta.
  let vira = 0; const passo = (falta, vel, dt) => vel + (clamp(falta * 3.8, -2.5, 2.5) - vel) * ease(9, dt);
  const _h = new THREE.Vector3(), _m4 = new THREE.Matrix4(), size = new THREE.Vector2();

  function build() {
    clearTimeout(freeing);
    if (S) return S;
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(20, 1, 0.1, 40);
    scene.userData.stage = stage; // os bonecos leem dali a qualidade
    const back = makeBackdrop(), lights = addLights(scene);
    const floor = makeFloor();
    const blob = makeBlob(), mirror = makeMirror(); floor.material.userData.feet = mirror.mesh.material.uniforms.uFeet;
    scene.add(back, floor, blob, mirror.mesh);
    scene.environment = studioEnv(); scene.environmentIntensity = 0.42;
    S = { scene, camera, back, lights, floor, blob, mirror, tex: null, enfeites: new Enfeites(scene, renderer, camera) };
    S.enfeites.nivel = stage.quality() === 'low' ? 1 : 0; paintBack(); S.enfeites.set(enfeites);
    return S;
  }

  function paintBack() {
    if (!S) return;
    const U = S.back.material.uniforms, L = S.lights;
    inks.forEach((c, i) => { const k = c.clone().convertLinearToSRGB(); U.uInk.value[i].set(k.r, k.g, k.b); });
    if (S.tex) { S.tex.dispose(); S.tex = null; }
    if (print) {
      const x = S.tex = new THREE.CanvasTexture(print);
      x.colorSpace = THREE.NoColorSpace; x.generateMipmaps = false; x.minFilter = x.magFilter = THREE.LinearFilter; x.premultiplyAlpha = true;
    }
    U.uPrint.value = S.tex; U.uHasPrint.value = S.tex ? 1 : 0;
    // As tintas rebatem de leve no boneco; num lugar, a luz também tem a cor da hora.
    L.hemi.color.copy(inks[0]).lerp(new THREE.Color(1, 1, 1), 0.65);
    L.hemi.groundColor.copy(inks[2]).lerp(new THREE.Color(0.5, 0.5, 0.5), 0.45);
    L.rimL.color.copy(inks[0]).lerp(new THREE.Color(1, 1, 1), 0.6);
    L.rimR.color.copy(inks[2]).lerp(new THREE.Color(1, 1, 1), 0.6);
    L.key.color.set(luz.cor); L.key.intensity = luz.forca; L.fill.color.set(luz.enche); L.fill.intensity = luz.encheForca; L.hemi.intensity = luz.ceu; S.scene.environmentIntensity = luz.ambiente;
  }

  function free() {
    if (!S) return;
    for (const f of figs) f.dispose();
    figs = []; S.enfeites.dispose();
    S.scene.traverse((o) => { if (o.isLight && o.shadow && o.shadow.map) { o.shadow.map.dispose(); o.shadow.map = null; } });
    for (const m of [S.back, S.floor, S.blob]) { m.geometry.dispose(); if (m.material.map) m.material.map.dispose(); m.material.dispose(); }
    S.blob.dispose(); S.mirror.dispose();
    if (S.tex) S.tex.dispose();
    S = null; freeEnv();
  }
  // O ambiente é o mesmo da vitrine e das fotos: sai da memória com a última.
  let env = null;
  const studioEnv = () => (env || (env = makeEnv(renderer))).texture;
  const freeEnv = () => { if (env && !S && !studio) { env.dispose(); env = null; } };

  // ---------- câmera ----------
  function aim() {
    const V = VIEWS[viewName];
    renderer.getSize(size);
    const asp = size.x / Math.max(1, size.y);
    // Com o boneco de lado sobra só um pedaço da tela: em tela estreita a câmera recua.
    const A = figs[alvo] || figs[0], xs = figs.map((f) => f.x), span = xs.length > 1 && !V.so ? Math.max(...xs) - Math.min(...xs) : 0;
    const need = (V.w + span) / (asp * Math.min(0.92, 0.97 - 2 * Math.abs(off)));
    const hs = A && A.view ? A.view.bodyState.look.hs : 1, y = V.y > 1.03 ? 1.03 + (V.y - 1.03) * hs : V.y;
    G.x = V.todos && xs.length > 1 ? (Math.max(...xs) + Math.min(...xs)) / 2 : A ? A.x : 0;
    G.z = A ? A.z : 0;
    G.y = y;
    if (V.head && A && (A.view || A.cabeca)) {
      if (A.view) _h.setFromMatrixPosition(A.view.bodyState.headB.matrixWorld); else _h.copy(A.cabeca);
      G.x += (_h.x - G.x) * V.head * 0.8; G.y += (_h.y - 1.03 - 0.605 * hs) * V.head; G.z += (_h.z - G.z) * V.head * 0.8;
    }
    G.fov = V.fov; G.el = V.el; G.off = off; G.up = up; G.base = V.turn;
    G.dist = Math.max(V.h, need) / 2 / Math.tan((V.fov * Math.PI) / 360) / zoom / (1 + Math.min(0.07, avanca * (t - desde)));
  }

  function placeCamera(dt) {
    const k = cut ? 1 : ease(5.5, dt), cam = S.camera;
    for (const n of ['x', 'y', 'z', 'dist', 'el', 'fov', 'off', 'up']) C[n] += (G[n] - C[n]) * k;
    if (cut || calm()) { C.base += wrap(G.base - C.base); vira = 0; } else { vira = passo(wrap(G.base - C.base), vira, dt); C.base += vira * dt; }
    cut = false;
    const sway = calm() ? 0 : Math.sin(t * 0.31) * 0.012, el = C.el + (calm() ? 0 : Math.sin(t * 0.23 + 1) * 0.004);
    cam.position.set(C.x + Math.sin(sway) * C.dist, C.y + Math.sin(el) * C.dist, C.z + Math.cos(sway) * Math.cos(el) * C.dist);
    cam.lookAt(C.x, C.y, C.z);
    renderer.getSize(size);
    cam.fov = C.fov; cam.aspect = size.x / Math.max(1, size.y);
    cam.setViewOffset(size.x, size.y, -C.off * size.x, C.up * size.y, size.x, size.y);
    // O lugar fica longe: quando a câmera balança em volta do boneco, ele corre para o lado.
    const q = S.back.material.uniforms.uQuadro.value;
    if (quadro) q.set(quadro.zoom * (1 + Math.min(0.025, avanca * 0.36 * (t - desde))), (quadro.x || 0) + sway * 1.5, quadro.y || 0); else q.set(1, 0, 0);
  }

  let figsN = 1;
  const sombra = () => { const larga = figsN > 1 || enfeites.length > 0; shadowSize(S.lights.key, larga ? 1.9 : 1.25, larga ? 1024 : 768); };

  const api = {
    active: false,

    // 1 a 3 bonecos; o primeiro é o que as vistas miram. Sem x/z, ficam lado a lado.
    show(list) {
      build();
      const n = Math.min(3, list.length), auto = [[[0, 0]], [[-0.55, 0], [0.55, 0]], [[0, 0.35], [-0.95, -0.35], [0.95, -0.35]]][n - 1];
      while (figs.length > n) figs.pop().dispose();
      for (let i = 0; i < n; i++) {
        const it = list[i], gente = !!it.pessoa; if (figs[i] && gente !== figs[i] instanceof Pessoa) { figs[i].dispose(); figs[i] = null; }
        const f = figs[i] || (figs[i] = gente ? new Pessoa(S.scene, i, { renderer, camera: S.camera }) : new Figure(S.scene, i));
        f.set(it);
        f.x = it.x ?? auto[i][0]; f.z = it.z ?? auto[i][1]; f.yaw = it.yaw ?? 0; f.olha = it.olha || null;
      }
      figsN = n; sombra();
      S.blob.count = n;
      if (!api.active) { cut = true; spin.yaw = spin.vel = spin.add = 0; }
      api.active = true;
    },

    // Objetos no estúdio (modelos/estudio.js, Enfeites): valem até a próxima chamada ou clear().
    props(list = []) { enfeites = list; if (S) { S.enfeites.set(list); sombra(); } },
    // Lê e compila os modelos antes de precisar deles.
    prepara(ids) { build(); if (!api.active) { clearTimeout(freeing); freeing = setTimeout(free, KEEP_MS * 6); } return S.enfeites.prepara(ids); },

    setBackdrop(colors, opt = {}) {
      if (colors) colors.forEach((c, i) => { if (i < 3) inks[i].set(c); });
      if (opt.print !== undefined) print = opt.print;
      luz = { ...LUZ, ...opt.luz };
      paintBack();
    },
    // Impresso que é um lugar: { zoom, x, y } (fração da tela), com o balanço da câmera. null: cartaz.
    quadro(q) { quadro = q; },

    // side: 'left' | 'center' | 'right' ou a fração da largura; up: fração da altura
    // que o boneco sobe; zoom: 1.3 = 30% maior. up e zoom valem só para esta vista.
    // alvo: qual boneco as vistas de perto miram; avanca: quanto a câmera chega mais perto
    // por segundo, bem devagar.
    view(name, opt = {}) {
      if (VIEWS[name] && name !== viewName) { viewName = name; spin.home = true; }
      if (opt.cut || (opt.alvo || 0) !== alvo) desde = t;
      alvo = opt.alvo || 0; avanca = calm() ? 0 : opt.avanca || 0;
      if (opt.side !== undefined) off = clamp(SIDE[opt.side] ?? +opt.side ?? 0, -0.4, 0.4) || 0;
      up = clamp(opt.up || 0, -0.5, 0.5); zoom = clamp(opt.zoom || 1, 0.4, 4);
      if (opt.cut) { cut = true; spin.yaw = spin.vel = spin.add = 0; }
    },

    // Prepara, na folga dos próximos quadros, trocas prováveis de corpo do primeiro
    // boneco (altura e porte vizinhos no editor): quando vierem, a malha já existe.
    warm(list) { const f = figs[0]; warming = f && f.view ? (function* () { for (const it of list) yield* f.warm(it); })() : null; },

    // (Sentado à mesa ele não gira: a mesa ficaria.)
    turn(rad) { if (figs[0] && figs[0].item && figs[0].item.pose === 'mesa') return; spin.add += rad; spin.home = false; },
    pose(name) { for (const f of figs) f.pose(name); },
    // Reação do primeiro boneco (gestures/reacoes.js): olhar a chuteira, puxar a manga, acenar...
    gesto(n, i) { const v = figs[0] && figs[0].view; if (v && n && !calm()) v.p.menuGesto = { n, i }; },
    // Quem está falando (posição na lista de show; -1: ninguém) mexe a boca e as mãos.
    fala(i) { figs.forEach((f, j) => f.falar(j === i)); },

    clear() {
      api.active = false; print = null; warming = null; if (S && enfeites.length) S.enfeites.set([]); enfeites = [];
      clearTimeout(freeing); freeing = setTimeout(free, KEEP_MS);
    },

    update(dt) {
      if (!S || !figs.length) return;
      t += dt;
      if (warming) { const end = performance.now() + 3; while (warming && performance.now() < end) if (warming.next().done) warming = null; }
      // Giro com inércia; trocar de vista traz o boneco de volta para a frente.
      if (spin.add) { spin.yaw += spin.add; if (dt > 0) spin.vel += (spin.add / dt - spin.vel) * 0.35; spin.add = 0; }
      else { spin.yaw += spin.vel * dt; spin.vel *= Math.exp(-3.2 * dt); }
      if (spin.home) { spin.yaw = wrap(spin.yaw); if (calm()) spin.yaw = 0; if (Math.abs(spin.yaw) < 1e-4) spin.yaw = spin.vel = 0; else spin.vel = passo(-spin.yaw, spin.vel, dt); }
      S.scene.updateMatrixWorld();
      const corte = cut; aim(); placeCamera(dt); if (corte) for (const f of figs) if (f.view) pousa(f.view);
      for (const [i, f] of figs.entries()) {
        const cam = S.camera.position, o = f.olha;
        // Quem conversa desvia o olhar para o lado da câmera, nunca para o fundo da cena.
        f.place(f.x, f.z, C.base + spin.yaw + f.yaw); f.update(dt, o || cam, o ? Math.sign(wrap(Math.atan2(cam.x - f.x, cam.z - f.z) - Math.atan2(o.x - f.x, o.z - f.z))) : 0);
        // No fechado de uma cena, quem ouve sai do quadro.
        (f.raiz || f.view.root).visible = !VIEWS[viewName].so || i === alvo;
        // A mancha fica entre os pés.
        const v = f.view; S.blob.instanceMatrix.needsUpdate = true; if (!v) { S.blob.setMatrixAt(i, _m4.makeTranslation(f.x, 0, f.z)); continue; }
        const a = _h.setFromMatrixPosition(v.legL.ankle.matrixWorld), ax = a.x, az = a.z, b = _h.setFromMatrixPosition(v.legR.ankle.matrixWorld);
        S.blob.setMatrixAt(i, _m4.makeTranslation((ax + b.x) / 2, 0, (az + b.z) / 2));
      }
      S.enfeites.update(figs[0]); const chao = S.enfeites.chao;
      for (let i = 0; i < 3; i++) { const o = i < figs.length ? null : chao[Math.min(i - figs.length, chao.length - 1)], f = o ? o.position : figs[Math.min(i, figs.length - 1)]; S.mirror.mesh.material.uniforms.uFeet.value[i].set(f.x, 0, f.z); }
    },

    render() {
      if (!S) return;
      const exp = renderer.toneMappingExposure;
      renderer.toneMappingExposure = EXPOSURE;
      const M = S.mirror; M.mesh.visible = stage.quality() !== 'low';
      if (M.mesh.visible) M.draw(renderer, S.scene, S.camera, [S.back, S.floor, S.blob, M.mesh, ...(S.scene.userData.footShadows ? [S.scene.userData.footShadows.mesh] : [])]);
      renderer.render(S.scene, S.camera);
      renderer.toneMappingExposure = exp;
    },

    // Foto em segundo plano: entra na fila, é desenhada fora da tela e fica guardada (a
    // mesma pessoa com a mesma camisa sai na hora). shot: 'documento' (3×4, de frente),
    // 'rosto' (cabeça inteira, um pouco de lado) ou 'pes' (chuteira e meião).
    photo({ look, kit, number, gk } = {}, { w = 320, h = 427, bg = 0xd5dbdd, shot = 'documento' } = {}) {
      const key = JSON.stringify([look, kit, number, gk, w, h, bg, shot]);
      if (!photos.has(key)) {
        photos.set(key, new Promise((ok) => { queue.push({ item: { look, kit, number, gk, height: 1.8 }, w, h, bg, shot, ok }); pump(); }));
        if (photos.size > PHOTO_CACHE) photos.delete(photos.keys().next().value);
      }
      return photos.get(key);
    },
  };

  // ---------- fotos ----------
  const photos = new Map(), queue = [];
  let studio = null, busy = false, closing = 0;

  function photoStudio() {
    if (studio) return studio;
    const scene = new THREE.Scene(); scene.userData.stage = { quality: () => 'high', timeOfDay: () => 'day' };
    const L = addLights(scene);
    L.key.position.set(-1.1, 2.7, 3.6); L.key.intensity = 2.2; L.fill.intensity = 1.0; shadowSize(L.key, 1.25, 768);
    scene.environment = studioEnv(); scene.environmentIntensity = 0.42;
    const camera = new THREE.PerspectiveCamera(16, 0.75, 0.1, 20);
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, uBg: { value: new THREE.Color() } }, depthTest: false, toneMapped: false,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */`
        uniform sampler2D tDiffuse; uniform vec3 uBg; varying vec2 vUv;
        vec3 fit(vec3 v) { vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
        void main() {
          vec4 t = texture2D(tDiffuse, vUv);
          vec3 c = t.rgb / max(t.a, 1e-3) / 0.6;
          c = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * c;
          c = clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * fit(c), 0.0, 1.0);
          c = mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
          vec3 bg = uBg * (1.04 - 0.1 * length(vUv - vec2(0.5, 0.62)));
          gl_FragColor = vec4(mix(bg, c, clamp(t.a, 0.0, 1.0)), 1.0);
        }`,
    }));
    quad.frustumCulled = false;
    const qs = new THREE.Scene(); qs.add(quad);
    return (studio = { scene, camera, qs, quad, figs: {} });
  }

  function freeStudio() {
    if (!studio) return;
    for (const f of Object.values(studio.figs)) f.dispose();
    studio.quad.geometry.dispose(); studio.quad.material.dispose();
    studio.scene.traverse((o) => { if (o.isLight && o.shadow && o.shadow.map) o.shadow.map.dispose(); });
    studio = null; freeEnv();
  }

  // Enquadramentos: altura que cabe (m), giro, e a mira a partir da cabeça ou do chão.
  const SHOTS = {
    documento: { H: 0.44, yaw: 0.12, head: true, cam: 0.05, to: 0.032 },
    rosto: { H: 0.45, yaw: 0.5, head: true, cam: 0.05, to: 0.035 },
    pes: { H: 0.52, yaw: 0.95, head: false, cam: 0.75, to: 0.17 },
  };
  // A foto é feita aos pedaços, um por vez na folga da tela: nada segura o quadro.
  const rest = () => new Promise((r) => setTimeout(r, 6));
  async function shoot({ item, w, h, bg, shot }) {
    const st = photoStudio(), { scene, camera, quad, qs } = st, V = SHOTS[shot] || SHOTS.documento;
    // Miniatura usa a malha e a textura da partida; foto grande, as da vitrine.
    const fine = h > 200 || !V.head ? 2 : 1, fig = st.figs[fine] || (st.figs[fine] = new Figure(scene, 89 + fine, fine));
    if (!fig.view || (fig.view.p.role === 'GK') !== !!item.gk) { fig.set({ ...item, look: { ...item.look, hair: { style: 'careca', color: 0 }, beard: { style: 'nada', color: 0 } } }); await rest(); }
    for (const step of fig.warm(item, true)) await rest(step);
    fig.set(item);
    for (const f of Object.values(st.figs)) if (f.view) f.view.root.visible = f === fig;
    fig.place(0, 0, V.yaw);
    fig.view.menu = fig.view.snap = null; fig.pose('perfilado'); // (foto não vira nem anda: já nasce no lugar)
    await rest();
    for (let i = 0; i < 10; i++) fig.update(0.08, EYE);
    const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 8 }), out = new THREE.WebGLRenderTarget(w, h), old = renderer.getRenderTarget();
    if (!st.ready) {
      // O programa depende do alvo: compila para o da foto, sem esperar parado.
      await rest(); renderer.setRenderTarget(rt); const done = compila(renderer, scene, camera); renderer.setRenderTarget(old);
      await done; st.ready = true;
    }
    await rest();
    scene.updateMatrixWorld();
    if (V.head) _h.setFromMatrixPosition(fig.view.bodyState.headB.matrixWorld); else _h.set(0.02, 0, 0);
    const dist = V.H / 2 / Math.tan((camera.fov * Math.PI) / 360);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    camera.position.set(_h.x, _h.y + V.cam, _h.z + dist); camera.lookAt(_h.x, _h.y + V.to, _h.z);
    const cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha();
    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, camera);
    quad.material.uniforms.tDiffuse.value = rt.texture;
    const c = new THREE.Color(bg).convertLinearToSRGB(); quad.material.uniforms.uBg.value.copy(c);
    renderer.setRenderTarget(out); renderer.render(qs, camera);
    renderer.setRenderTarget(old); renderer.setClearColor(cc, ca);
    const px = new Uint8Array(w * h * 4);
    await renderer.readRenderTargetPixelsAsync(out, 0, 0, w, h, px);
    rt.dispose(); out.dispose();
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const g = cv.getContext('2d'), img = g.createImageData(w, h);
    for (let y = 0; y < h; y++) img.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
    g.putImageData(img, 0, 0);
    return cv.toDataURL('image/png');
  }

  // Uma foto por vez, com uma folga entre elas para não engasgar a tela.
  async function pump() {
    if (busy) return;
    busy = true; clearTimeout(closing);
    while (queue.length) {
      const q = queue.shift();
      try { q.ok(await shoot(q)); } catch (e) { console.warn('Foto não saiu:', e); q.ok(null); }
      await new Promise((r) => setTimeout(r, 12));
    }
    busy = false; closing = setTimeout(freeStudio, KEEP_MS);
  }

  return api;
}

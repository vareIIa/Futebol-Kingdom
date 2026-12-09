// Pós-processamento: brilho (bloom), correção de cor e suavização (MSAA no
// alvo de desenho). Os módulos de exemplo do three são carregados só quando
// um nível com pós é pedido; até lá (ou se o CDN falhar) desenha direto.
import * as THREE from 'three';

const CDN = 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/postprocessing/';

// Correção de cor depois do mapeamento de tons (espaço de tela): saturação,
// contraste e balanço de cor por horário. Um passe de tela cheia, barato.
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uSat: { value: 1 }, uContrast: { value: 1 },
    uGain: { value: new THREE.Vector3(1, 1, 1) }, uLift: { value: new THREE.Vector3() },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform float uSat, uContrast; uniform vec3 uGain, uLift;
    varying vec2 vUv;
    void main() {
      vec4 t = texture2D(tDiffuse, vUv);
      vec3 c = t.rgb;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, uSat);
      c = (c - 0.5) * uContrast + 0.5;
      c = c * uGain + uLift * (1.0 - c);
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), t.a);
    }`,
};

export class PostFX {
  constructor(renderer, scene, camera) {
    this.renderer = renderer; this.scene = scene; this.camera = camera;
    this.composer = null;
    this.loading = null;
    this.failed = false;
    this.params = null;     // { bloom, grade } do horário
    this.bloomScale = 1;    // 'medium' usa brilho mais curto
  }

  // Carrega e monta a cadeia na primeira vez. Devolve true se já está pronta.
  ready() {
    if (this.composer) return true;
    if (!this.loading && !this.failed) {
      this.loading = Promise.all(['EffectComposer', 'RenderPass', 'UnrealBloomPass', 'OutputPass', 'ShaderPass']
        .map((n) => import(CDN + n + '.js')))
        .then(([EC, RP, UB, OP, SP]) => this.build(EC.EffectComposer, RP.RenderPass, UB.UnrealBloomPass, OP.OutputPass, SP.ShaderPass))
        .catch((e) => { this.failed = true; console.warn('Pós-processamento indisponível; desenhando direto.', e); });
    }
    return false;
  }

  build(EffectComposer, RenderPass, UnrealBloomPass, OutputPass, ShaderPass) {
    const r = this.renderer;
    const size = r.getSize(new THREE.Vector2());
    // Alvo em meia precisão (o brilho precisa de valores acima de 1) com MSAA.
    const rt = new THREE.WebGLRenderTarget(size.x * r.getPixelRatio(), size.y * r.getPixelRatio(), { type: THREE.HalfFloatType, samples: 4 });
    const c = new EffectComposer(r, rt);
    c.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.3, 0.5, 0.9);
    c.addPass(this.bloom);
    c.addPass(new OutputPass()); // mapeamento de tons e sRGB, com a exposição do renderizador
    this.grade = new ShaderPass(GradeShader);
    c.addPass(this.grade);
    this.composer = c;
    // A cena é desenhada no readBuffer (renderTarget2, a cópia): só ele precisa
    // de MSAA; o outro recebe passes de tela cheia e fica sem, mais barato.
    c.renderTarget1.samples = 0;
    this.setSize();
    if (this.params) this.set(this.params);
  }

  setSize() {
    if (!this.composer) return;
    const r = this.renderer, s = r.getSize(new THREE.Vector2());
    this.composer.setPixelRatio(r.getPixelRatio());
    this.composer.setSize(s.x, s.y);
  }

  set(p) {
    this.params = p;
    if (!this.composer) return;
    const b = this.bloom;
    b.strength = p.bloom.strength * this.bloomScale;
    b.radius = p.bloom.radius * (this.bloomScale < 1 ? 0.7 : 1);
    b.threshold = p.bloom.threshold;
    const u = this.grade.uniforms;
    u.uSat.value = p.grade.sat; u.uContrast.value = p.grade.contrast;
    u.uGain.value.set(...p.grade.gain); u.uLift.value.set(...p.grade.lift);
  }

  // Desenha com pós se estiver pronto; senão, direto (e começa a carregar).
  render() {
    if (this.ready()) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }
}

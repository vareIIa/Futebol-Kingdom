// Tela final: a cena é desenhada num alvo que guarda luz acima do branco, com suavização
// (MSAA); dele sai o brilho de quem emite luz, em cinco tamanhos cada vez menores; e um
// passe só junta tudo, mapeia os tons, corrige a cor do horário e leva à tela.
//
// Nada aqui é baixado: a cadeia pronta do three desenhava a tela inteira quatro vezes e
// gastava o dobro. `escala` (ritmo.js) desenha a cena menor que a tela quando a placa não
// acompanha; o placar e os menus, que são página, não mudam.
import * as THREE from 'three';

const TAMANHOS = 5; // metade, 1/4, 1/8, 1/16 e 1/32 da tela
const CRUA = { sat: 1, contrast: 1, gain: [1, 1, 1], lift: [0, 0, 0] };
const VERT = /* glsl */`
varying vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
// (Nesta ordem um ponto sem número vira zero, em vez de virar um borrão preto no brilho.)
const LE = /* glsl */`
varying vec2 vUv; uniform sampler2D tDe; uniform vec2 uPonto;
vec3 le(float x, float y) { return min(max(vec3(0.0), texture2D(tDe, vUv + vec2(x, y) * uPonto).rgb), vec3(48.0)); }
float claro(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }`;

// Reduz pela metade com 13 leituras em cinco grupos (não treme quando a câmera anda). O
// primeiro passe também separa o que brilha e segura os pontos isolados muito fortes.
const DESCE = LE + /* glsl */`
uniform vec2 uLimiar;
vec3 grupo(vec3 a, vec3 b, vec3 c, vec3 d) {
  #ifdef PRIMEIRO
    vec4 w = 1.0 / (1.0 + vec4(claro(a), claro(b), claro(c), claro(d)));
    vec3 s = (a * w.x + b * w.y + c * w.z + d * w.w) / dot(w, vec4(1.0));
    return s * smoothstep(uLimiar.x, uLimiar.x + uLimiar.y, claro(s));
  #else
    return (a + b + c + d) * 0.25;
  #endif
}
void main() {
  vec3 a = le(-2.0, 2.0), b = le(0.0, 2.0), c = le(2.0, 2.0), d = le(-2.0, 0.0), e = le(0.0, 0.0), f = le(2.0, 0.0), g = le(-2.0, -2.0), h = le(0.0, -2.0), i = le(2.0, -2.0);
  vec3 r = grupo(le(-1.0, 1.0), le(1.0, 1.0), le(-1.0, -1.0), le(1.0, -1.0)) * 0.5;
  r += (grupo(a, b, d, e) + grupo(b, c, e, f) + grupo(d, e, g, h) + grupo(e, f, h, i)) * 0.125;
  gl_FragColor = vec4(r, 1.0);
}`;
// Soma cada tamanho no de cima, com um borrão curto (3 × 3).
const SOBE = LE + /* glsl */`
uniform float uPeso;
void main() {
  vec3 s = le(-1.0, 1.0) + le(1.0, 1.0) + le(-1.0, -1.0) + le(1.0, -1.0) + 2.0 * (le(0.0, 1.0) + le(0.0, -1.0) + le(-1.0, 0.0) + le(1.0, 0.0)) + 4.0 * le(0.0, 0.0);
  gl_FragColor = vec4(s * (uPeso / 16.0), 1.0);
}`;
const FINAL = LE + /* glsl */`
uniform sampler2D tBrilho; uniform float uForca, uSat, uContrast, uNitidez; uniform vec3 uGain, uLift;
void main() {
  vec3 c = le(0.0, 0.0);
  // Cena menor que a tela: devolve a nitidez que a ampliação tira, sem criar contorno claro.
  if (uNitidez > 0.0) {
    vec3 n = le(0.0, 1.0), s = le(0.0, -1.0), o = le(-1.0, 0.0), l = le(1.0, 0.0), mi = min(c, min(min(n, s), min(o, l))), ma = max(c, max(max(n, s), max(o, l)));
    c = clamp(c + (c - (n + s + o + l) * 0.25) * uNitidez, mi, ma);
  }
  #ifdef COM_BRILHO
    c += min(max(vec3(0.0), texture2D(tBrilho, vUv).rgb), vec3(48.0)) * uForca;
  #endif
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  // Cor do horário (já na tela): saturação, contraste e balanço.
  c = gl_FragColor.rgb; float y = claro(c);
  c = (mix(vec3(y), c, uSat) - 0.5) * uContrast + 0.5;
  c = c * uGain + uLift * (1.0 - c);
  // Grão de menos de um tom: o céu e a sombra não ficam em degraus.
  c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

export class PostFX {
  constructor(renderer, scene, camera) {
    this.renderer = renderer; this.scene = scene; this.camera = camera;
    this.pronto = false; this.falhou = false;
    this.params = null;    // { bloom, grade } do horário
    this.bloomScale = 1;   // 'medium' usa brilho mais curto
    this.escala = 1;       // tamanho da cena em relação à tela
  }

  // Monta na primeira vez. Devolve true se dá para usar.
  ready() {
    if (this.pronto) return true;
    if (this.falhou) return false;
    const r = this.renderer, cheio = r.extensions.has('EXT_color_buffer_float');
    if (!cheio && !r.extensions.has('EXT_color_buffer_half_float')) { this.falhou = true; console.warn('Sem alvo de ponto flutuante: desenhando direto, sem brilho.'); return false; }
    // 32 bits por ponto em vez de 64: a mesma imagem com metade do tráfego de memória.
    const cor = cheio ? { format: THREE.RGBFormat, internalFormat: 'R11F_G11F_B10F' } : {}, novo = (o) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, ...cor, ...o });
    this.cena = novo({ samples: 4, depthBuffer: true });
    this.luz = Array.from({ length: TAMANHOS }, () => novo());
    const U = (o) => Object.fromEntries(Object.entries({ tDe: null, uPonto: new THREE.Vector2(), ...o }).map(([k, value]) => [k, { value }]));
    const mat = (fragmentShader, uniforms, o = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...o });
    this.separa = mat(DESCE, U({ uLimiar: new THREE.Vector2(1, 0.5) }), { defines: { PRIMEIRO: '' } });
    this.desce = mat(DESCE, U({ uLimiar: new THREE.Vector2() }));
    this.sobe = mat(SOBE, U({ uPeso: 1 }), { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
    this.final = mat(FINAL, U({ tBrilho: null, uForca: 0, uSat: 1, uContrast: 1, uNitidez: 0, uGain: new THREE.Vector3(1, 1, 1), uLift: new THREE.Vector3() }), { defines: { COM_BRILHO: '' } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.tela = new THREE.Mesh(g, this.final); this.tela.frustumCulled = false;
    this.folha = new THREE.Scene(); this.folha.add(this.tela); this.folha.matrixWorldAutoUpdate = false;
    this.olho = new THREE.Camera();
    this.pronto = true;
    this.setSize();
    if (this.params) this.set(this.params);
    return true;
  }

  setSize() {
    if (!this.pronto) return;
    const s = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    let w = Math.max(2, Math.round(s.x * this.escala)), h = Math.max(2, Math.round(s.y * this.escala));
    this.cena.setSize(w, h);
    for (const l of this.luz) { w = Math.max(2, w >> 1); h = Math.max(2, h >> 1); l.setSize(w, h); }
    this.final.uniforms.uNitidez.value = this.escala < 0.98 ? 0.55 * Math.min(1, (1 - this.escala) * 4) : 0;
  }
  setScale(e) { if (e === this.escala) return; this.escala = e; this.setSize(); }

  set(p) {
    this.params = p;
    if (!this.pronto) return;
    const B = p.bloom, u = this.final.uniforms, raio = B.radius * (this.bloomScale < 1 ? 0.7 : 1);
    this.separa.uniforms.uLimiar.value.set(B.threshold, 0.5);
    // Cada tamanho maior entra com `peso` do anterior; a soma volta a valer o que `strength` diz.
    this.peso = 0.45 + 0.8 * raio;
    let soma = 0, k = 1; for (let i = 0; i < TAMANHOS; i++) { soma += k; k *= this.peso; }
    u.uForca.value = B.strength * this.bloomScale * 3 / soma;
    // Sem brilho é o nível baixo, que desenha direto na tela: a cor fica igual à de lá.
    const G = this.bloomScale ? p.grade : CRUA;
    u.uSat.value = G.sat; u.uContrast.value = G.contrast; u.uGain.value.set(...G.gain); u.uLift.value.set(...G.lift);
    const com = u.uForca.value > 0; if (com !== 'COM_BRILHO' in this.final.defines) { if (com) this.final.defines.COM_BRILHO = ''; else delete this.final.defines.COM_BRILHO; this.final.needsUpdate = true; }
  }

  passe(mat, de, para) {
    const u = mat.uniforms; u.tDe.value = de.texture; u.uPonto.value.set(1 / de.width, 1 / de.height);
    this.tela.material = mat; this.renderer.setRenderTarget(para); this.renderer.render(this.folha, this.olho);
  }

  // Desenha com o pós se der; senão, direto na tela.
  render() {
    const r = this.renderer;
    if (!this.ready()) { r.render(this.scene, this.camera); return; }
    const L = this.luz, limpa = r.autoClear;
    r.setRenderTarget(this.cena); r.render(this.scene, this.camera);
    r.autoClear = false;
    if ('COM_BRILHO' in this.final.defines) {
      this.passe(this.separa, this.cena, L[0]);
      for (let i = 1; i < TAMANHOS; i++) this.passe(this.desce, L[i - 1], L[i]);
      this.sobe.uniforms.uPeso.value = this.peso;
      for (let i = TAMANHOS - 1; i > 0; i--) this.passe(this.sobe, L[i], L[i - 1]);
      this.final.uniforms.tBrilho.value = L[0].texture;
    }
    this.passe(this.final, this.cena, null);
    r.autoClear = limpa;
  }
}

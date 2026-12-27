// O que o jogo faz com o gramado, e fica. Cada lance vira um registro (tipo, lugar,
// rumo, tamanho, força, semente, hora) e um carimbo num mapa do campo inteiro, que o
// chão e o volume leem: desenhar o campo custa o mesmo com nenhuma marca ou com mil.
//
//   mapa R, G  grama deitada: para onde e quanto (128 = de pé). Levanta aos poucos
//        B     relevo da terra: abaixo de 128 sulco, acima terra solta. Fica
//        A     grama que resta (255 = inteira). Só diminui
//
// O registro vem em ordem de hora, então o campo de qualquer instante é o começo dele:
// a repetição volta no tempo com um desenho só (ate) e segue carimbando dali.
import * as THREE from 'three';
import { MAPA } from './grama/chao.js';

const LADO = { low: 1024, medium: 2048, high: 4096 }; // pontos na largura do campo
const NUM = 12;                 // números por registro
const TETO = 50000, SOBRA = 6000; // registros de uma partida (uma inteira usa uns 42 mil); os últimos são só dos lances, não das passadas
const LOTE = 256;               // carimbos por desenho, ao vivo
const VOLTA = 75;               // a grama deitada levanta: tempo para cair a 1/3 (s)
const PX = 8, PZ = 6;           // pedaços do mapa: um por vez tem a grama levantada
const MIP = 0.3;                // o mapa visto de longe se atualiza a cada tanto (s)
export const TIPO = { passo: 0, travas: 1, chute: 2, carrinho: 3, ponta: 4, corpo: 5, joelhos: 6 };

const f = (v) => Number(v).toFixed(5);
const ESCALA = `vec2(${f(1 / MAPA[0])}, ${f(1 / MAPA[1])})`;

const VERT = /* glsl */`
  attribute vec4 aLugar, aForma, aTipo; // x, z, rumo, hora; comprimento, largura, força, semente; tipo, começo, força no fim, quanto gasta
  uniform float uAgora;
  varying vec2 vQ; flat varying vec4 vForma, vTipo; flat varying vec3 vRumo;
  void main() {
    bool trilha = aTipo.x == 3.0 || aTipo.x == 6.0; // pedaço de um deslize: medido do começo dele
    vQ = vec2(trilha ? aTipo.y + (position.x + 0.5) * aForma.x : position.x * aForma.x, position.y * aForma.y);
    vec2 d = vec2(cos(aLugar.z), sin(aLugar.z));
    vForma = aForma; vTipo = aTipo; vRumo = vec3(d, exp(min(0.0, aLugar.w - uAgora) / ${f(VOLTA)}));
    gl_Position = vec4((aLugar.xy + d * vQ.x + vec2(-d.y, d.x) * vQ.y) * ${ESCALA}, 0.0, 1.0);
  }`;

// O desenho de cada marca, em metros: q.x no rumo dela, q.y de lado. Nada se repete: a
// semente escolhe outro pedaço do ruído. (O detalhe menor que um ponto do mapa, risco de
// trava e borda no fio, é do chão: grama/chao.js.)
const MARCAS = /* glsl */`
  uniform sampler2D tRuido;
  varying vec2 vQ; flat varying vec4 vForma, vTipo; flat varying vec3 vRumo;
  float deita, rasga, relevo; vec2 rumo;
  vec4 ruido(vec2 q) { return textureLod(tRuido, q + vec2(vForma.w * 7.13, vForma.w * 3.71), 0.0); }
  float capsula(vec2 q, vec2 a, vec2 b, float r) { vec2 p = q - a, d = b - a; return length(p - d * clamp(dot(p, d) / dot(d, d), 0.0, 1.0)) - r; }

  void marca() {
    vec2 q = vQ; float F = vForma.z; deita = rasga = relevo = 0.0; rumo = vec2(1.0, 0.0);
    if (vTipo.x == 0.0) { // passada: a pegada, que levanta logo, e um desgaste largo e fraco que se soma
      deita = 0.42 * F * smoothstep(1.0, 0.4, length(q / vec2(0.15, 0.06)));
      rasga = vTipo.w * smoothstep(1.0, 0.1, length(q) / (0.5 * vForma.x)) * (0.35 + 1.3 * ruido(q * 0.9).b);
    } else if (vTipo.x == 1.0) { // travas: riscos curtos, com a terra empurrada na ponta
      vec4 n = ruido(q * vec2(1.1, 0.8)); float s = q.x / vForma.x + 0.5 + 0.22 * (n.r - 0.5), v = abs(q.y) / vForma.y * 2.0;
      float faixa = smoothstep(0.95, 0.5, v + 0.3 * (n.r - 0.5)), risco = smoothstep(-0.5, 0.9, cos(q.y * 100.0 + vForma.w * 40.0 + 2.5 * n.g));
      float perfil = smoothstep(0.02, 0.16, s) * (1.0 - smoothstep(0.62 + 0.25 * n.g, 0.97, s));
      deita = faixa * smoothstep(0.0, 0.1, s) * (1.0 - smoothstep(0.85, 1.0, s)) * (0.55 + 0.45 * F);
      rasga = vTipo.w * min(0.8, (0.25 + 0.55 * F) * perfil * faixa * mix(risco, 1.0, 0.25 * F) * (0.45 + 1.1 * n.b));
      float monte = smoothstep(0.62, 0.8, s) * (1.0 - smoothstep(0.86, 1.0, s)) * faixa * n.b;
      rasga = max(rasga, 0.75 * F * vTipo.w * monte); relevo = mix(-0.55 * F, 0.9, smoothstep(0.1, 0.4, monte));
    } else if (vTipo.x == 2.0) { // tufo arrancado: cova funda, lábio solto na frente
      vec2 meio = vec2(0.036 + 0.030 * F, 0.024 + 0.014 * F); vec4 n = ruido(q * 1.4), m = ruido(vec2(atan(q.y, q.x) * 0.12, 0.3));
      q.y += 0.25 * q.x * (vForma.w - 0.5);
      float r = length(q / meio) * (0.68 + 0.75 * m.r) + 0.7 * (n.b - 0.5), frente = smoothstep(0.0, 1.0, q.x / meio.x);
      float cova = 0.95 * smoothstep(1.45, 0.65, r), solta = smoothstep(3.0, 1.0, length((q - vec2(meio.x * 1.5, 0.0)) / meio)) * smoothstep(0.40, 0.62, n.b) * F;
      rasga = max(cova, 0.8 * solta); relevo = mix(0.85 * solta, -1.0, cova);
      deita = 0.85 * smoothstep(3.4, 1.4, length((q - vec2(meio.x * 0.9, 0.0)) / (meio * vec2(1.25, 1.0))));
    } else if (vTipo.x == 3.0 || vTipo.x == 6.0) { // deslize: carrinho (perna e quadril) ou de joelhos (dois trilhos)
      bool joelhos = vTipo.x == 6.0; F = mix(F, vTipo.z, clamp((q.x - vTipo.y) / vForma.x, 0.0, 1.0));
      vec4 n = ruido(vec2(q.x * 0.23, q.y * 0.55)), m = ruido(vec2(q.x * 0.6, q.y * 1.5) + 0.4);
      float v = q.y + 0.025 * sin(q.x * 2.1 + vForma.w * 20.0) + 0.05 * (n.g - 0.5), t1, t2;
      if (joelhos) { t1 = exp(-pow((v - 0.15) / 0.055, 2.0)); t2 = exp(-pow((v + 0.15) / 0.055, 2.0)); }
      else { t1 = exp(-pow((v - 0.10) / 0.050, 2.0)); t2 = 0.85 * exp(-pow((v + 0.07) / 0.085, 2.0)); }
      float entra = smoothstep(0.0, 0.35, q.x), x = (max(t1, t2) * (0.45 + 0.75 * F) - 0.62 + (n.r - 0.5) * 0.95 + (m.b - 0.5) * 0.45) * entra;
      rasga = smoothstep(-0.12, 0.38, x) * (joelhos ? 0.6 : 0.9) * min(1.0, 0.45 + 0.7 * F);
      deita = smoothstep(0.30, 0.19, abs(v) + 0.05 * (m.r - 0.5)) * smoothstep(-0.05, 0.2, q.x) * min(1.0, 0.6 + 0.5 * F);
      rumo = normalize(vec2(1.0, clamp(v * 3.0, -0.75, 0.75)));
      relevo = x < 0.10 ? 0.45 : mix(0.1, -0.85, smoothstep(0.10, 0.45, x));
    } else if (vTipo.x == 4.0) { // fim do carrinho: terra e grama amontoadas à frente
      vec4 n = ruido(q * 1.25), m = ruido(q * 0.5 + 0.2); float r = length(q / (vForma.xy * 0.5)) + 0.7 * (m.r - 0.5);
      float monte = smoothstep(0.95, 0.15, r) * smoothstep(0.42, 0.66, n.b + 0.28 * (0.6 - r));
      rasga = 0.92 * monte * min(1.0, 0.5 + 0.6 * F); relevo = 0.9; deita = 0.75 * smoothstep(1.0, 0.5, r);
    } else { // corpo: tronco, pernas e braço esticado; joelho, quadril e cotovelo raspam
      vec4 n = ruido(q * 0.7), m = ruido(q * 1.1 + 0.3); float k = vForma.w - 0.5;
      float d = min(capsula(q, vec2(-0.18, 0.0), vec2(0.34, 0.05 * k), 0.21), min(capsula(q, vec2(-0.2, 0.05), vec2(-0.9, 0.10 + 0.2 * k), 0.11), capsula(q, vec2(-0.2, -0.05), vec2(-0.72, -0.22 + 0.2 * k), 0.10)));
      d = min(d, min(capsula(q, vec2(0.3, 0.04), vec2(0.86, 0.12 + 0.2 * k), 0.075), length(q - vec2(0.56, -0.08)) - 0.13));
      deita = smoothstep(0.08, -0.11, d + 0.12 * (n.r - 0.5)) * min(1.0, 0.55 + 0.5 * F) * (0.62 + 0.6 * m.g);
      float rala = max(smoothstep(0.17, 0.03, length(q - vec2(-0.16, 0.05))), max(smoothstep(0.12, 0.02, length(q - vec2(-0.55, 0.09 + 0.1 * k))), smoothstep(0.11, 0.02, length(q - vec2(0.62, 0.09 + 0.1 * k)))));
      rasga = clamp(rala * F * (m.b * 1.7 - 0.55), 0.0, 0.7); relevo = -0.25; rumo = normalize(vec2(1.0, 0.9 * (n.g - 0.5)));
    }
  }`;
const TOMBA = /* glsl */`${MARCAS}
  void main() {
    marca(); float a = deita * vRumo.z; if (a < 0.004) discard;
    vec2 r = vec2(vRumo.x * rumo.x - vRumo.y * rumo.y, vRumo.y * rumo.x + vRumo.x * rumo.y);
    gl_FragColor = vec4((r * 127.0 + 128.0) / 255.0, 0.0, a);
  }`;
// O ganho de uma passada é menor que um degrau de 8 bits: o resto é sorteado ponto a
// ponto, e a soma de muitas dá certo.
const RASGA = /* glsl */`${MARCAS}
  void main() {
    marca(); float s = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)) + vForma.w * 91.7) * 43758.547);
    float a = floor(rasga * 255.0 + s) / 255.0; if (a <= 0.0) discard;
    gl_FragColor = vec4(0.0, 0.0, (relevo * 127.0 + 128.0) / 255.0, a);
  }`;
// A grama levanta: um pedaço do mapa por vez, em pontos sorteados (um passo pequeno em
// todos se perderia no arredondamento).
const LEVANTA = {
  vertexShader: `uniform vec4 uPedaco; void main() { gl_Position = vec4(mix(uPedaco.xy, uPedaco.zw, position.xy * 0.5 + 0.5), 0.0, 1.0); }`,
  fragmentShader: /* glsl */`uniform vec3 uQuanto; // chance de cada ponto, quanto ele anda, sorteio
    void main() { if (fract(sin(dot(gl_FragCoord.xy, vec2(39.346, 11.135)) + uQuanto.z) * 43758.547) > uQuanto.x) discard; gl_FragColor = vec4(vec3(128.0 / 255.0), uQuanto.y); }`,
};
const LIMPA = {
  vertexShader: `void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: `void main() { gl_FragColor = vec4(vec3(128.0 / 255.0), 1.0); }`,
};

const quadro = new THREE.PlaneGeometry(1, 1), tela = new THREE.PlaneGeometry(2, 2);

export class Dano {
  // U: uniformes do gramado (grama/chao.js); o mapa entra em U.tDano.
  constructor(renderer, U) {
    this.renderer = renderer; this.U = U;
    this.R = new Float32Array(TETO * NUM);
    this.n = 0;          // registros
    this.feito = 0;      // quantos já estão no mapa
    this.em = 0;         // de que hora é o mapa (s)
    this.mip = -1; this.espera = 0; this.pressa = false; this.pedaco = 0;
    this.visto = new Float64Array(PX * PZ); // quando a grama de cada pedaço levantou pela última vez
    this.uAgora = { value: 0 };
    this.cena = new THREE.Scene(); this.cam = new THREE.Camera();

    const gl = renderer.getContext(), Z = THREE.ZeroFactor, O = THREE.OneFactor, S = THREE.SrcAlphaFactor, I = THREE.OneMinusSrcAlphaFactor;
    const mistura = (sA, dA) => ({ transparent: true, blending: THREE.CustomBlending, blendSrc: S, blendDst: I, blendSrcAlpha: sA, blendDstAlpha: dA, depthTest: false, depthWrite: false });
    const uni = { uAgora: this.uAgora, tRuido: U.tRuido };
    const tomba = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: TOMBA, uniforms: uni, ...mistura(Z, O) });
    const rasga = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: RASGA, uniforms: uni, ...mistura(Z, I) });
    const levanta = new THREE.ShaderMaterial({ ...LEVANTA, uniforms: { uPedaco: { value: new THREE.Vector4() }, uQuanto: { value: new THREE.Vector3() } }, ...mistura(Z, O) });
    const limpa = new THREE.ShaderMaterial({ ...LIMPA, depthTest: false, depthWrite: false });
    // Cada material só mexe nos seus canais. (O three não tem máscara por canal, e o
    // valor que ele guarda continua certo: aqui ela volta a ser a dele depois do desenho.)
    const so = (m, r, g, b, a) => { m.onBeforeRender = () => gl.colorMask(r, g, b, a); m.onAfterRender = () => gl.colorMask(true, true, true, true); };
    const malha = (geo, mat, ordem) => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = ordem; m.visible = false; this.cena.add(m); return m; };
    // Ao vivo, um lote pequeno; para refazer o campo, o registro inteiro num desenho.
    const copias = (dados) => {
      const g = new THREE.InstancedBufferGeometry(); g.index = quadro.index; g.setAttribute('position', quadro.attributes.position);
      const b = new THREE.InstancedInterleavedBuffer(dados, NUM, 1); b.setUsage(THREE.DynamicDrawUsage);
      ['aLugar', 'aForma', 'aTipo'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(b, 4, i * 4)));
      const par = [malha(g, tomba, 2), malha(g, rasga, 3)]; so(par[0], true, true, false, false); so(par[1], false, false, true, true);
      return { g, b, par };
    };
    this.lote = copias(new Float32Array(LOTE * NUM)); this.tudo = copias(this.R);
    this.limpa_ = malha(tela, limpa, 0); this.levanta = malha(tela, levanta, 1); so(this.levanta, true, true, false, false);
    this.rt = null;
  }

  // Nível de qualidade: outro tamanho de mapa, com o mesmo campo.
  setQuality(q) {
    const w = Math.min(LADO[q], this.renderer.capabilities.maxTextureSize), h = Math.round(w * MAPA[1] / MAPA[0]);
    if (this.rt && this.rt.width === w) return;
    if (this.rt) this.rt.dispose();
    this.rt = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: q === 'low' ? 1 : 4 });
    this.U.tDano.value = this.rt.texture;
    this.refaz(this.em);
  }

  // Campo novo.
  clear() { this.n = this.feito = 0; this.em = 0; this.espera = 0; this.pressa = false; if (this.rt) this.refaz(0); }

  // Um lance. t: hora (s), nunca antes da do último. s0: onde o pedaço começa (deslizes, m);
  // fim: a força no fim dele; gasta: quanto de grama leva (passada e travas).
  marca(tipo, x, z, rumo, comp, larg, forca, semente, t, s0 = 0, fim = forca, gasta = 0) {
    if (this.n >= (tipo === TIPO.passo ? TETO - SOBRA : TETO)) return;
    const A = this.R, o = this.n++ * NUM;
    A[o] = x; A[o + 1] = z; A[o + 2] = rumo; A[o + 3] = t; A[o + 4] = comp; A[o + 5] = larg; A[o + 6] = forca; A[o + 7] = semente;
    A[o + 8] = tipo; A[o + 9] = s0; A[o + 10] = fim; A[o + 11] = gasta;
    if (tipo !== TIPO.passo) this.pressa = true;
  }

  // Deixa o mapa como o campo estava na hora T. Para trás, refaz do zero; para a frente,
  // só carimba o que falta (as passadas esperam uns quadros, para ir juntas).
  ate(T, aoVivo = true) {
    if (!this.rt) return;
    T = Math.fround(T); // (a hora guardada no registro é de 32 bits)
    if (T < this.em - 0.02) { this.refaz(T); return; }
    let k = this.feito; while (k < this.n && this.R[k * NUM + 3] <= T) k++;
    this.em = T;
    if (!this.n) return;
    this.espera++;
    if (!(k > this.feito && (this.pressa || !aoVivo)) && this.espera < 4) return;
    this.espera = 0; this.pressa = false;
    this.uAgora.value = T;
    do {
      const n = Math.min(LOTE, k - this.feito), L = this.lote;
      for (const m of L.par) m.visible = n > 0;
      if (n > 0) {
        L.b.array.set(this.R.subarray(this.feito * NUM, (this.feito + n) * NUM)); L.b.clearUpdateRanges(); L.b.addUpdateRange(0, n * NUM); L.b.needsUpdate = true;
        L.g.instanceCount = n; this.feito += n;
      }
      this.levanta.visible = aoVivo && this.ergue(T);
      this.desenha(T - this.mip > MIP && this.feito === k);
    } while (this.feito < k);
  }

  // Quanto a grama do pedaço da vez levanta agora.
  ergue(T) {
    const i = this.pedaco = (this.pedaco + 1) % (PX * PZ), x = i % PX, z = Math.floor(i / PX), k = 1 - Math.exp(-(T - this.visto[i]) / VOLTA), u = this.levanta.material.uniforms;
    if (!(k > 0)) return false;
    this.visto[i] = T;
    u.uPedaco.value.set(x / PX * 2 - 1, z / PZ * 2 - 1, (x + 1) / PX * 2 - 1, (z + 1) / PZ * 2 - 1);
    u.uQuanto.value.set(Math.min(1, k / 0.25), Math.max(0.25, k), T % 100);
    return true;
  }

  // O campo da hora T, desde o primeiro lance.
  refaz(T) {
    T = Math.fround(T);
    let k = this.n; while (k > 0 && this.R[(k - 1) * NUM + 3] > T) k--;
    const G = this.tudo;
    this.em = T; this.feito = k; this.uAgora.value = T; this.visto.fill(T);
    this.limpa_.visible = true; for (const m of G.par) m.visible = true;
    // (Aqui à toa, num pedaço sem tamanho, e sem registro um carimbo fora do campo: deixam os
    // sombreadores prontos, senão a primeira passada da partida travaria um quadro.)
    this.levanta.visible = true; this.levanta.material.uniforms.uPedaco.value.set(0, 0, 0, 0);
    const x = this.R[0]; if (!k) this.R[0] = 1e4;
    G.b.clearUpdateRanges(); G.b.addUpdateRange(0, Math.max(1, k) * NUM); G.b.needsUpdate = true; G.g.instanceCount = Math.max(1, k);
    this.desenha(true); this.R[0] = x;
  }

  // Um desenho no mapa com as partes que estiverem à mostra.
  desenha(mip) {
    const r = this.renderer, antes = r.getRenderTarget(), auto = r.autoClear;
    if (mip) this.mip = this.em;
    this.rt.texture.generateMipmaps = mip;
    r.state.buffers.color.setMask(true);
    r.autoClear = false; r.setRenderTarget(this.rt); r.render(this.cena, this.cam); r.setRenderTarget(antes); r.autoClear = auto;
    for (const m of this.cena.children) m.visible = false;
  }
}

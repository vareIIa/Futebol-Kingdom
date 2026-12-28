// Texturas do gramado, desenhadas pela placa de vídeo uma única vez, no carregamento
// (umas dezenas de milhares de fios num quadro só: rápido, e sem arquivo de imagem).
// Todas se repetem sem emenda e têm mipmap.
//   fio    grama vista de cima, fios deitados para +u: cor e altura (A)
//   haste  corte dos fios em pé, para as camadas do volume: até que altura cada ponto
//          ainda é fio (R) e dois números por fio (G, B)
//   terra  terra úmida revolvida: cor e altura (A)
//   ruido  manchas (R, G), tufos (B) e riscos esticados em u (A)
import * as THREE from 'three';

// Quantos metros de campo cada uma cobre (o ruído vale para a escala de quem o lê).
export const LADO = { fio: 1.1, haste: 0.72, terra: 0.62 };

// Números sorteados na placa: sempre os mesmos, em qualquer carga.
export const SORTEIO = /* glsl */`
  uvec3 mistura3(uvec3 v) { v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v; }
  vec3 sorte3(uvec3 v) { return vec3(mistura3(v)) * (1.0 / 4294967295.0); }`;

// Ruídos que se repetem a cada n células.
export const RUIDO = /* glsl */`
  ${SORTEIO}
  uvec3 cel(vec2 i, vec2 n, float s) { i = mod(i, n); return uvec3(uint(i.x), uint(i.y), uint(s)); }
  float valor(vec2 p, vec2 n, float s) {
    vec2 i = floor(p), f = p - i; f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    return mix(mix(sorte3(cel(i, n, s)).x, sorte3(cel(i + vec2(1, 0), n, s)).x, f.x), mix(sorte3(cel(i + vec2(0, 1), n, s)).x, sorte3(cel(i + 1.0, n, s)).x, f.x), f.y);
  }
  float soma(vec2 u, vec2 n, float s, int oitavas, float cai) {
    float a = 1.0, t = 0.0, r = 0.0;
    for (int i = 0; i < oitavas; i++) { r += a * valor(u * n, n, s + float(i)); t += a; a *= cai; n *= 2.0; }
    return r / t;
  }
  // Grãos: distância ao centro mais próximo (x), ao segundo (y) e um número do grão (z).
  vec3 graos(vec2 u, vec2 n, float s) {
    vec2 p = u * n, i = floor(p); vec3 r = vec3(9.0, 9.0, 0.0);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 c = i + vec2(x, y); vec3 h = sorte3(cel(c, n, s)); float d = distance(c + 0.15 + 0.7 * h.xy, p);
      if (d < r.x) r = vec3(d, r.x, h.z); else if (d < r.y) r.y = d;
    }
    return r;
  }`;

const TELA = /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

// Cada fio é desenhado quatro vezes, para o que passa de uma borda entrar pela outra.
const COPIA = /* glsl */`
  vec2 copia(vec2 raiz, int k) { return vec2((k & 1) == 0 ? 0.0 : raiz.x > 0.5 ? -1.0 : 1.0, (k & 2) == 0 ? 0.0 : raiz.y > 0.5 ? -1.0 : 1.0); }`;

const FIO = {
  vertexShader: /* glsl */`
    ${SORTEIO} ${COPIA}
    varying vec4 vCor; varying vec3 vFio;
    void main() {
      uint id = uint(gl_InstanceID / 4);
      vec3 a = sorte3(uvec3(id, 1u, 7u)), b = sorte3(uvec3(id, 2u, 9u)), c = sorte3(uvec3(id, 3u, 5u)), d = sorte3(uvec3(id, 4u, 3u));
      vec2 raiz = a.xy;
      // Os fios nascem em moitas: a moita dá o jeito (rumo, altura e tom) dos que saem dela.
      vec2 mo = floor(raiz * 13.0 + (b.xy - 0.5) * 0.9); vec3 M = sorte3(uvec3(uint(mod(mo.x, 13.0)), uint(mod(mo.y, 13.0)), 17u));
      vec2 mg = floor(raiz * 5.0 + (b.yx - 0.5) * 0.8); vec3 G = sorte3(uvec3(uint(mod(mg.x, 5.0)), uint(mod(mg.y, 5.0)), 23u));
      // Rumo: a favor do corte (+u), com espalhamento.
      float ang = (b.x + b.y + b.z - 1.5) * 1.75 + (M.x - 0.5) * 1.0;
      float comp = mix(0.016, 0.046, a.z) * mix(0.75, 1.15, M.y), larg = mix(0.0013, 0.0026, c.x);
      float t = position.y, curva = (c.y - 0.5) * 0.7;
      vec2 e = vec2(cos(ang), sin(ang)), n = vec2(-e.y, e.x);
      vec2 p = raiz * ${LADO.fio.toFixed(2)} + (e * t + n * curva * t * t) * comp;
      vec2 tg = normalize(e + n * 2.0 * curva * t);
      p += vec2(-tg.y, tg.x) * position.x * larg * (1.0 - pow(t, 2.4)) * (0.65 + 0.35 * smoothstep(0.0, 0.25, t));
      // Altura: os de cima cobrem os de baixo; a ponta cai um pouco.
      float base = c.z * c.z * 0.55, alt = clamp(base + (0.2 + 0.42 * M.y) * sin(t * 2.2), 0.03, 1.0);
      gl_Position = vec4((p / ${LADO.fio.toFixed(2)} + copia(raiz, gl_InstanceID & 3)) * 2.0 - 1.0, 0.98 - alt * 1.9, 1.0);
      // Verde de gramado de estádio: puxado para o amarelo, com fio novo, velho e seco.
      vec3 cor = mix(vec3(0.052, 0.118, 0.022), vec3(0.125, 0.205, 0.042), d.x * 0.65 + M.z * 0.35);
      cor = mix(cor, vec3(0.036, 0.092, 0.030), step(0.80, d.y) * 0.8);
      cor = mix(cor, vec3(0.255, 0.225, 0.100), step(0.935, d.z) * (0.45 + 0.5 * d.x));
      cor *= mix(0.86, 1.14, G.x) * mix(0.8, 1.2, d.y);
      vCor = vec4(cor, alt); vFio = vec3(position.x, t, ang);
    }`,
  fragmentShader: /* glsl */`
    varying vec4 vCor; varying vec3 vFio;
    void main() {
      // Escuro na raiz, claro na ponta; a nervura divide a folha num lado aceso e num apagado.
      float raiz = smoothstep(0.0, 0.75, vCor.a), lado = vFio.x * sin(vFio.z + 0.9);
      vec3 c = vCor.rgb * mix(0.22, 1.12, raiz) * (1.0 + 0.26 * lado) * (1.0 - 0.18 * smoothstep(0.35, 0.0, abs(vFio.x))) * (1.0 + 0.22 * smoothstep(0.55, 1.0, vFio.y));
      gl_FragColor = vec4(c, vCor.a);
    }`,
};
// Por baixo dos fios: palha e terra na sombra.
const FUNDO = /* glsl */`
  varying vec2 vUv; ${RUIDO}
  void main() { float a = soma(vUv, vec2(60.0), 3.0, 3, 0.6), b = soma(vUv, vec2(90.0, 24.0), 9.0, 2, 0.6);
    gl_FragColor = vec4(mix(vec3(0.012, 0.016, 0.006), vec3(0.040, 0.036, 0.016), smoothstep(0.35, 0.7, a)) * (0.6 + 0.8 * b), 0.03 + 0.08 * a); }`;

const HASTE = {
  vertexShader: /* glsl */`
    ${SORTEIO} ${COPIA}
    varying vec4 vH; varying vec2 vQ;
    void main() {
      uint id = uint(gl_InstanceID / 4);
      vec3 a = sorte3(uvec3(id, 31u, 7u)), b = sorte3(uvec3(id, 32u, 9u));
      vec2 mo = floor(a.xy * 11.0 + (b.xy - 0.5) * 0.8); vec3 M = sorte3(uvec3(uint(mod(mo.x, 11.0)), uint(mod(mo.y, 11.0)), 41u));
      float ang = (b.x - 0.5) * 2.4 + M.x * 1.2; vec2 e = vec2(cos(ang), sin(ang));
      vec2 r = vec2(mix(0.0026, 0.0042, b.y), mix(0.0011, 0.0017, b.z));
      vec2 p = a.xy * ${LADO.haste.toFixed(2)} + e * position.x * r.x + vec2(-e.y, e.x) * position.y * r.y;
      float alt = clamp(0.42 + 0.42 * a.z + 0.26 * (M.y - 0.4), 0.2, 1.0);
      vQ = position.xy; vH = vec4(alt, 0.65 * b.x + 0.35 * M.z, 0.0, fract(a.z * 17.3 + b.y * 5.1));
      gl_Position = vec4((p / ${LADO.haste.toFixed(2)} + copia(a.xy, gl_InstanceID & 3)) * 2.0 - 1.0, 0.99 - alt, 1.0);
    }`,
  fragmentShader: /* glsl */`
    varying vec4 vH; varying vec2 vQ;
    void main() {
      float d = dot(vQ, vQ); if (d > 1.0) discard;
      float h = vH.x * (1.0 - d * 0.92); // afina até a ponta
      gl_FragDepth = 1.0 - h; gl_FragColor = vec4(h, vH.y, vH.w, 1.0);
    }`,
};

const TERRA = /* glsl */`
  varying vec2 vUv; ${RUIDO}
  void main() {
    vec2 w = vec2(soma(vUv, vec2(8.0), 71.0, 4, 0.55), soma(vUv, vec2(8.0), 77.0, 4, 0.55)) - 0.5, u = vUv + 0.05 * w;
    vec3 g = graos(u, vec2(17.0), 5.0), m = graos(u + 0.012 * w.yx, vec2(43.0), 6.0), f = graos(u, vec2(110.0), 8.0);
    float mancha = soma(u, vec2(5.0), 21.0, 4, 0.55), fina = soma(u, vec2(90.0), 31.0, 3, 0.65);
    // Torrões de três tamanhos, redondos e soltos, sobre terra fina.
    float t1 = (1.0 - smoothstep(0.10, 0.62 + 0.25 * fina, g.x)) * smoothstep(0.45, 0.75, g.z), t2 = (1.0 - smoothstep(0.08, 0.60, m.x)) * smoothstep(0.2, 0.9, m.z), t3 = (1.0 - smoothstep(0.1, 0.6, f.x)) * f.z;
    float h = clamp(0.10 + 0.34 * mancha + 0.30 * t1 + 0.20 * t2 + 0.12 * t3 + 0.22 * (fina - 0.5), 0.0, 1.0);
    vec3 c = mix(vec3(0.060, 0.043, 0.028), vec3(0.200, 0.150, 0.102), smoothstep(0.12, 0.70, h));
    c *= 0.72 + 0.56 * fina; c *= mix(vec3(0.88, 0.88, 0.9), vec3(1.16, 1.10, 0.98), 0.5 * g.z + 0.5 * m.z);
    // Palha e raiz cortada, em riscos finos, tortos e raros.
    vec2 q = u + 0.16 * w; float palha = soma(vec2(q.x + 0.0, q.y), vec2(5.0, 60.0), 51.0, 2, 0.5) * smoothstep(0.45, 0.65, soma(vUv, vec2(9.0), 58.0, 2, 0.5));
    c = mix(c, vec3(0.17, 0.135, 0.065), 0.55 * smoothstep(0.70, 0.77, palha));
    gl_FragColor = vec4(c, h);
  }`;

const MANCHAS = /* glsl */`
  varying vec2 vUv; ${RUIDO}
  float firme(float x, float k) { return clamp((x - 0.5) * k + 0.5, 0.0, 1.0); }
  void main() {
    float r = firme(soma(vUv, vec2(6.0), 1.0, 6, 0.52), 1.9), g = firme(soma(vUv, vec2(7.0), 101.0, 5, 0.5), 1.9);
    vec2 u = vUv + 0.02 * (vec2(soma(vUv, vec2(12.0), 61.0, 3, 0.5), soma(vUv, vec2(12.0), 67.0, 3, 0.5)) - 0.5);
    vec3 t = graos(u, vec2(12.0), 11.0), t2 = graos(u, vec2(25.0), 12.0);
    float b = firme(0.36 * (1.0 - t.x) + 0.20 * t.z + 0.22 * (1.0 - t2.x) + 0.12 * t2.z + 0.26 * soma(vUv, vec2(30.0), 15.0, 3, 0.6), 2.1);
    float a = firme(soma(vUv, vec2(3.0, 34.0), 201.0, 4, 0.62), 2.2);
    gl_FragColor = vec4(r, g, b, a);
  }`;

const quadro = new THREE.PlaneGeometry(2, 2);

// Folha: faixa de nove pontos que afina. Haste: um quadrado.
function folha(n) {
  const g = new THREE.InstancedBufferGeometry(), P = [], I = [], S = 4;
  for (let i = 0; i <= S; i++) P.push(-1, i / S, 0, 1, i / S, 0);
  for (let i = 0; i < S; i++) { const a = i * 2; I.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.instanceCount = n * 4;
  return g;
}
function ponto(n) {
  const g = new THREE.InstancedBufferGeometry();
  g.index = quadro.index; g.setAttribute('position', quadro.attributes.position); g.instanceCount = n * 4;
  return g;
}

export function texturasDaGrama(renderer) {
  const cena = new THREE.Scene(), cam = new THREE.Camera(), antes = renderer.getRenderTarget(), aniso = renderer.capabilities.getMaxAnisotropy();
  const lixo = [];
  const pinta = (lado, partes, { cor = false, samples = 0, funda = false, a = aniso } = {}) => {
    const rt = new THREE.WebGLRenderTarget(lado, lado, {
      wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
      generateMipmaps: true, anisotropy: a, colorSpace: cor ? THREE.SRGBColorSpace : THREE.NoColorSpace, depthBuffer: funda, samples,
    });
    for (const [geo, sh, k] of partes) {
      const mat = new THREE.ShaderMaterial({ ...(typeof sh === 'string' ? { vertexShader: TELA, fragmentShader: sh } : sh), depthTest: funda && !!k, depthWrite: funda && !!k, side: THREE.DoubleSide });
      const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = k; cena.add(m); lixo.push(mat);
    }
    renderer.setRenderTarget(rt); renderer.clear(); renderer.render(cena, cam);
    cena.clear();
    return rt.texture;
  };
  const fios = folha(26000), hastes = ponto(21000);
  const T = {
    tFio: pinta(1024, [[quadro, FUNDO, 0], [fios, FIO, 1]], { cor: true, samples: 4, funda: true }),
    tHaste: pinta(1024, [[hastes, HASTE, 1]], { funda: true, a: 4 }),
    tTerra: pinta(512, [[quadro, TERRA, 0]], { cor: true }),
    tRuido: pinta(512, [[quadro, MANCHAS, 0]], { a: 4 }),
  };
  renderer.setRenderTarget(antes);
  for (const m of lixo) m.dispose();
  fios.dispose(); hastes.dispose();
  return T;
}

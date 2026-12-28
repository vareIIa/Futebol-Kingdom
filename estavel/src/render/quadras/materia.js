// De que as coisas da quadra são feitas: reboco, tijolo, madeira, chapa, asfalto, taco... Cada
// matéria é uma camada de uma textura só (sampler2DArray), desenhada pela placa uma única vez e
// usada por todas as quadras. Assim o cenário inteiro, de qualquer matéria, sai num desenho.
//
// Em cada camada: R tom (0,5 = a cor de quem pinta) · G o que aparece por cima ou por baixo dela
// (ferrugem, rejunte, sujeira; a cor está em SEGUNDA) · B, A inclinação do relevo, já em metros
// por metro. Todas se repetem sem emenda; metros() diz quanto cada uma cobre.
import * as THREE from 'three';
import { RUIDO } from '../env/grama/texturas.js';
import { compilaEm } from '../compila.js';

const LADO = 512;
// nome: [metros que a camada cobre, rugosidade, cor da segunda matéria, relevo (m), reflexo (0 dielétrico, 1 metal)]
const TABELA = {
  liso: [1.5, 0.45, 0x6b665c, 0.0006, 0], reboco: [2.6, 0.92, 0x7d776c, 0.006, 0], cimento: [2.4, 0.86, 0x4a4844, 0.004, 0], tijolo: [1.2, 0.93, 0x9b958a, 0.012, 0],
  madeira: [1.6, 0.6, 0x3a2414, 0.0016, 0], chapa: [1.6, 0.5, 0x5a2c16, 0.02, 0.25], telha: [1.2, 0.9, 0x4d463a, 0.05, 0], pano: [0.9, 0.95, 0x777777, 0.006, 0],
  pedra: [1.5, 0.88, 0x5b564e, 0.008, 0], ferro: [0.8, 0.42, 0x5a2c16, 0.0012, 0.75], casca: [0.8, 0.95, 0x2a2019, 0.02, 0], azulejo: [1.2, 0.18, 0xa39d90, 0.002, 0],
  asfalto: [1.3, 0.9, 0x8d8a83, 0.0035, 0], terra: [1.7, 0.97, 0xc99a6a, 0.006, 0], ruido: [1, 1, 0xffffff, 0, 0],
};
export const MATERIAS = Object.keys(TABELA);
export const camada = (nome) => { const i = MATERIAS.indexOf(nome); if (i < 0) throw new Error('matéria ' + nome); return i; };
export const metros = (nome) => TABELA[nome][0];

const f = (v) => (+v).toFixed(5), cor = new THREE.Color();
const lista = (k) => MATERIAS.map((n) => f(TABELA[n][k])).join(', ');
// Para os materiais da quadra: tamanho, brilho e segunda cor de cada camada.
export const GLSL_MATERIA = /* glsl */`
  uniform mediump sampler2DArray tMat;
  const float ESCALA[${MATERIAS.length}] = float[](${MATERIAS.map((n) => f(1 / TABELA[n][0])).join(', ')});
  const float RUGOSO[${MATERIAS.length}] = float[](${lista(1)});
  const float METAL[${MATERIAS.length}] = float[](${lista(4)});
  const vec3 SEGUNDA[${MATERIAS.length}] = vec3[](${MATERIAS.map((n) => { cor.setHex(TABELA[n][2]); return `vec3(${f(cor.r)}, ${f(cor.g)}, ${f(cor.b)})`; }).join(', ')});`;

const VERT = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const FRAG = /* glsl */`
  precision highp float; varying vec2 vUv; ${RUIDO}
  float firme(float x, float k) { return clamp((x - 0.5) * k + 0.5, 0.0, 1.0); }
  float risco(float x, float l) { return 1.0 - smoothstep(0.0, l, abs(x - 0.5)); }
  // Altura (0 a 1), tom e segunda matéria de cada uma no ponto u.
  vec3 faz(vec2 u) {
    #if QUAL == ${MATERIAS.indexOf('reboco')}
      float fino = soma(u, vec2(96.0), 3.0, 3, 0.6), mao = soma(u + 0.03 * (vec2(soma(u, vec2(7.0), 8.0, 2, 0.5), soma(u, vec2(7.0), 9.0, 2, 0.5)) - 0.5), vec2(9.0, 14.0), 5.0, 4, 0.55), m = soma(u, vec2(4.0), 21.0, 5, 0.55);
      float escorre = firme(soma(u, vec2(40.0, 3.0), 31.0, 4, 0.55), 2.4) * smoothstep(0.42, 0.62, m);
      float trinca = risco(soma(u, vec2(5.0), 41.0, 5, 0.56), 0.006) * smoothstep(0.5, 0.62, soma(u, vec2(3.0), 47.0, 3, 0.5));
      return vec3(0.45 * mao + 0.35 * fino - 0.5 * trinca, 0.5 + 0.34 * (m - 0.5) + 0.22 * (fino - 0.5) + 0.12 * (mao - 0.5) - 0.3 * trinca, clamp(0.55 * escorre + trinca, 0.0, 1.0));
    #endif
    #if QUAL == ${MATERIAS.indexOf('cimento')}
      vec2 w = vec2(soma(u, vec2(5.0), 61.0, 3, 0.5), soma(u, vec2(5.0), 67.0, 3, 0.5)) - 0.5; float m = soma(u + 0.08 * w, vec2(5.0), 1.0, 5, 0.55), fino = soma(u, vec2(110.0), 4.0, 2, 0.6), volta = soma(u + 0.12 * w, vec2(4.0, 26.0), 14.0, 3, 0.5);
      vec3 g = graos(u, vec2(46.0), 12.0); float poro = (1.0 - smoothstep(0.03, 0.12, g.x)) * step(0.82, g.z);
      float trinca = risco(soma(u, vec2(4.0), 91.0, 6, 0.55), 0.0035) * smoothstep(0.52, 0.6, soma(u, vec2(3.0), 97.0, 3, 0.5));
      return vec3(0.55 + 0.2 * fino + 0.12 * volta - 0.6 * poro - 0.6 * trinca, 0.5 + 0.46 * (m - 0.5) + 0.2 * (volta - 0.5) + 0.16 * (fino - 0.5), clamp(0.8 * poro + trinca, 0.0, 1.0));
    #endif
    #if QUAL == ${MATERIAS.indexOf('tijolo')}
      // Tijolo furado deitado: 29 x 19 cm, ranhuras na face, massa grossa que escorre.
      vec2 q = u * vec2(4.0, 6.0); float fila = floor(q.y); q.x += 0.5 * mod(fila, 2.0); vec2 id = vec2(mod(floor(q.x), 4.0), mod(fila, 6.0)), e = fract(q); vec3 h = sorte3(uvec3(uint(id.x), uint(id.y), 71u));
      float torto = 0.05 * (soma(u, vec2(24.0), 5.0, 3, 0.55) - 0.5), bx = min(e.x, 1.0 - e.x) * 0.30 + torto * 0.3, by = min(e.y, 1.0 - e.y) * 0.20 + torto * 0.3, d = min(bx, by), massa = 1.0 - smoothstep(0.008, 0.0125, d);
      float ranhura = smoothstep(0.35, 0.75, abs(fract(e.y * 5.0) - 0.5) * 2.0), fino = soma(u, vec2(120.0), 9.0, 2, 0.6), m = soma(u, vec2(9.0), 19.0, 4, 0.55);
      return vec3(mix(0.62 + 0.22 * ranhura + 0.14 * fino, 0.3 + 0.35 * fino + 0.25 * m, massa), 0.5 + 0.4 * (h.x - 0.5) + 0.22 * (m - 0.5) + 0.18 * (fino - 0.5) - 0.06 * (1.0 - ranhura), massa);
    #endif
    #if QUAL == ${MATERIAS.indexOf('madeira')}
      vec2 w = vec2(0.0, soma(u, vec2(2.0, 7.0), 3.0, 3, 0.5) - 0.5); float veio = soma(u + 0.09 * w, vec2(2.0, 34.0), 7.0, 4, 0.6), fibra = soma(u, vec2(9.0, 190.0), 13.0, 2, 0.6), anel = abs(fract((u.y + 0.16 * w.y) * 9.0) - 0.5) * 2.0;
      vec3 g = graos(u * vec2(1.0, 1.0), vec2(3.0, 9.0), 25.0); float no = (1.0 - smoothstep(0.05, 0.16, g.x)) * step(0.78, g.z);
      return vec3(0.5 * fibra + 0.35 * veio, 0.5 + 0.42 * (veio - 0.5) + 0.26 * (fibra - 0.5) + 0.10 * (anel - 0.5), clamp(no + 0.35 * smoothstep(0.62, 0.8, fibra) * veio, 0.0, 1.0));
    #endif
    #if QUAL == ${MATERIAS.indexOf('chapa')}
      // Chapa dobrada: canal a cada 10 cm, amassados e ferrugem que nasce embaixo e nas dobras.
      float c = abs(fract(u.x * 16.0) - 0.5) * 2.0, onda = smoothstep(0.28, 0.5, c), m = soma(u, vec2(6.0), 3.0, 5, 0.56), amassa = soma(u, vec2(5.0, 4.0), 17.0, 2, 0.5), fino = soma(u, vec2(130.0), 6.0, 2, 0.6);
      float corre = soma(u, vec2(52.0, 4.0), 23.0, 3, 0.55), fe = smoothstep(0.56, 0.70, m * 0.6 + corre * 0.4 + 0.08 * (1.0 - onda) + 0.06 * fino);
      return vec3(0.85 * onda + 0.35 * amassa + 0.03 * fino * fe, 0.5 + 0.2 * (m - 0.5) + 0.05 * (fino - 0.5) + 0.10 * (onda - 0.6), fe);
    #endif
    #if QUAL == ${MATERIAS.indexOf('telha')}
      vec2 q = u * vec2(6.0, 3.0); float id = floor(q.x), fila = floor(q.y); vec3 h = sorte3(uvec3(uint(mod(id, 6.0)), uint(mod(fila, 3.0)), 5u)); float c = cos((fract(q.x) - 0.5) * 6.2832), m = soma(u, vec2(7.0), 9.0, 4, 0.55), fino = soma(u, vec2(100.0), 2.0, 2, 0.6);
      return vec3(0.5 + 0.36 * c + 0.14 * fract(q.y), 0.5 + 0.34 * (h.x - 0.5) + 0.3 * (m - 0.5) + 0.12 * (fino - 0.5) - 0.2 * smoothstep(0.1, 0.0, fract(q.y)), clamp(smoothstep(0.5, 0.75, m) * 0.7 + smoothstep(0.35, -1.0, c) * 0.5, 0.0, 1.0));
    #endif
    #if QUAL == ${MATERIAS.indexOf('pano')}
      float dobra = soma(u + 0.05 * (soma(u, vec2(4.0), 6.0, 2, 0.5) - 0.5), vec2(6.0, 3.0), 3.0, 4, 0.5), trama = 0.5 + 0.25 * sin(u.x * 6.2832 * 128.0) + 0.25 * sin(u.y * 6.2832 * 128.0);
      return vec3(0.85 * dobra + 0.04 * trama, 0.5 + 0.22 * (dobra - 0.5) + 0.12 * (trama - 0.5), 0.0);
    #endif
    #if QUAL == ${MATERIAS.indexOf('pedra')}
      vec2 w = 0.012 * (vec2(soma(u, vec2(20.0), 6.0, 2, 0.5), soma(u, vec2(20.0), 7.0, 2, 0.5)) - 0.5); vec3 g = graos(u + w, vec2(19.0), 5.0); float junta = 1.0 - smoothstep(0.06, 0.17, g.y - g.x), fino = soma(u, vec2(90.0), 9.0, 2, 0.6), m = soma(u, vec2(5.0), 11.0, 4, 0.5);
      return vec3((1.0 - junta) * (0.7 + 0.18 * g.z) + 0.12 * fino, 0.5 + 0.34 * (g.z - 0.5) + 0.2 * (fino - 0.5) + 0.2 * (m - 0.5), junta);
    #endif
    #if QUAL == ${MATERIAS.indexOf('ferro')}
      float m = soma(u, vec2(8.0), 5.0, 5, 0.58), fino = soma(u, vec2(120.0), 6.0, 2, 0.6), fe = smoothstep(0.60, 0.70, m + 0.1 * (fino - 0.5));
      return vec3(0.4 + 0.3 * fino * (0.4 + fe) + 0.3 * m, 0.5 + 0.2 * (m - 0.5) + 0.1 * (fino - 0.5), fe);
    #endif
    #if QUAL == ${MATERIAS.indexOf('casca')}
      float v = soma(u + 0.05 * (soma(u, vec2(6.0), 3.0, 3, 0.5) - 0.5), vec2(16.0, 5.0), 8.0, 4, 0.58), fino = soma(u, vec2(80.0), 9.0, 2, 0.6), s = smoothstep(0.38, 0.56, v);
      return vec3(0.75 * s + 0.2 * fino, 0.5 + 0.5 * (v - 0.5) + 0.2 * (fino - 0.5), 1.0 - s);
    #endif
    #if QUAL == ${MATERIAS.indexOf('azulejo')}
      vec2 q = u * 8.0, e = fract(q); vec3 h = sorte3(uvec3(uint(mod(floor(q.x), 8.0)), uint(mod(floor(q.y), 8.0)), 9u)); float d = min(min(e.x, 1.0 - e.x), min(e.y, 1.0 - e.y)), junta = 1.0 - smoothstep(0.012, 0.028, d);
      return vec3(0.8 * smoothstep(0.012, 0.09, d) + 0.02 * h.y, 0.5 + 0.10 * (h.x - 0.5), junta);
    #endif
    #if QUAL == ${MATERIAS.indexOf('asfalto')}
      // Pedra miúda de três tamanhos presa no piche; as de cima já perderam a capa preta.
      vec3 a = graos(u, vec2(64.0), 5.0), b = graos(u + 0.31, vec2(118.0), 6.0), c = graos(u + 0.17, vec2(205.0), 7.0); float m = soma(u, vec2(6.0), 3.0, 4, 0.55);
      float A = (1.0 - smoothstep(0.20, 0.46, a.x)) * smoothstep(0.35, 0.8, a.z), B = (1.0 - smoothstep(0.18, 0.46, b.x)) * smoothstep(0.2, 0.7, b.z), C = 1.0 - smoothstep(0.1, 0.5, c.x);
      float h = max(A, max(0.78 * B, 0.5 * C)), nu = max(A * smoothstep(0.55, 0.95, a.z), 0.75 * B * smoothstep(0.7, 0.95, b.z));
      return vec3(h, 0.34 + 0.30 * h + 0.16 * (m - 0.5) + 0.22 * (a.z * A - 0.2) + 0.14 * (c.z - 0.5), nu);
    #endif
    #if QUAL == ${MATERIAS.indexOf('terra')}
      vec2 w = vec2(soma(u, vec2(7.0), 71.0, 3, 0.55), soma(u, vec2(7.0), 77.0, 3, 0.55)) - 0.5; vec3 g = graos(u + 0.02 * w, vec2(70.0), 5.0); float m = soma(u + 0.06 * w, vec2(5.0), 21.0, 5, 0.56), fino = soma(u, vec2(120.0), 31.0, 2, 0.65), pedra = (1.0 - smoothstep(0.10, 0.34, g.x)) * step(0.86, g.z);
      return vec3(0.35 * m + 0.25 * fino + 0.6 * pedra, 0.5 + 0.38 * (m - 0.5) + 0.26 * (fino - 0.5), clamp(pedra * 0.8 + smoothstep(0.58, 0.75, m) * 0.5, 0.0, 1.0));
    #endif
    #if QUAL == ${MATERIAS.indexOf('liso')} || QUAL == ${MATERIAS.indexOf('ruido')}
    float m = soma(u, vec2(5.0), 3.0, 4, 0.55), fino = soma(u, vec2(60.0), 5.0, 3, 0.6); // liso: tinta esmalte, com marca de mão
    return vec3(0.4 * m + 0.2 * fino, 0.5 + 0.12 * (m - 0.5) + 0.05 * (fino - 0.5), smoothstep(0.60, 0.74, m) * 0.6);
    #endif
  }
  uniform float uSobe;
  void main() {
    #if QUAL == ${MATERIAS.indexOf('ruido')} // manchas grandes (R, G), tufos (B) e riscos ao longo de u (A)
      gl_FragColor = vec4(firme(soma(vUv, vec2(6.0), 1.0, 6, 0.52), 1.9), firme(soma(vUv, vec2(7.0), 101.0, 5, 0.5), 1.9), firme(soma(vUv, vec2(28.0), 15.0, 4, 0.6), 1.8), firme(soma(vUv, vec2(3.0, 44.0), 201.0, 4, 0.62), 2.2));
    #else
    const float e = ${f(1 / LADO)}; vec3 a = faz(vUv); float dx = faz(vUv + vec2(e, 0.0)).x - a.x, dy = faz(vUv + vec2(0.0, e)).x - a.x;
    gl_FragColor = vec4(a.yz, clamp(vec2(dx, dy) * uSobe * 0.5 + 0.5, 0.0, 1.0));
    #endif
  }`;

let pronta = null;
// Devolve a textura com todas as matérias. fatia: await fatia() devolve a vez ao jogo entre uma camada e outra.
export function materias(renderer, fatia) { return pronta ||= desenha(renderer, fatia); }

async function desenha(renderer, fatia) {
  const n = MATERIAS.length, rt = new THREE.WebGLArrayRenderTarget(LADO, LADO, n, { depthBuffer: false }), T = rt.texture;
  Object.assign(T, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()), generateMipmaps: false });
  // Um programa por matéria, todos ao mesmo tempo: num só, a primeira vez levava 20 s.
  const mats = MATERIAS.map((nome, i) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, defines: { QUAL: i }, uniforms: { uSobe: { value: (TABELA[nome][3] * LADO) / TABELA[nome][0] } }, depthTest: false, depthWrite: false }));
  const geo = new THREE.PlaneGeometry(2, 2), tela = new THREE.Mesh(geo, mats[0]), cena = new THREE.Scene(), cam = new THREE.Camera(); tela.frustumCulled = false; cena.add(tela);
  const todas = new THREE.Group(); for (const m of mats) todas.add(new THREE.Mesh(geo, m)); await compilaEm(renderer, rt, todas, cam, cena); fatia.zera();
  for (let i = 0; i < n; i++) {
    tela.material = mats[i]; const antes = renderer.getRenderTarget(); renderer.setRenderTarget(rt, i); renderer.render(cena, cam); renderer.setRenderTarget(antes);
    await fatia(true);
  }
  // (O three 0.170 só faz os tamanhos menores de alvo comum: aqui é direto na placa.)
  const gl = renderer.getContext(); renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, renderer.properties.get(T).__webglTexture); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); renderer.state.unbindTexture();
  for (const m of mats) m.dispose(); geo.dispose();
  return T;
}

// Desenho da rede: cada fio calculado é uma fita virada para a câmera, com as pontas
// lidas da textura de posições (um nó por pixel). Uma chamada de desenho por gol.
//
// De perto a fita tem a grossura real, com o cordão torcido e o nó; de longe ela nunca
// fica mais fina que um pixel: perde opacidade na mesma medida. Assim a rede vira uma
// névoa lisa na câmera do jogo, sem chuvisco nem moiré, e não some.
//
// A sombra são os mesmos fios projetados na grama na direção da luz. O sol tem tamanho,
// então ela alarga e clareia com a altura do fio: nítida no pé da rede, quase nada no alto.
import * as THREE from 'three';

export const LARG = 128;       // nós por linha da textura
const RAIO = 0.0019;           // do fio comum (m)

const NO = /* glsl */`
  precision highp sampler2D;
  uniform sampler2D tPos; uniform float uPx, uT, uVento; uniform vec3 uBola;
  attribute vec3 fio;           // nó, nó, cordão (0 comum, 1 borda, 2 barra)
  // Nó no mundo. O balanço do vento é só do desenho: parada, a rede não custa nada ao
  // processador. Perto da bola ele some, para o fio não entrar nela.
  vec3 no(float i) {
    int k = int(i + 0.5);
    vec4 t = texelFetch(tPos, ivec2(k & ${LARG - 1}, k >> ${Math.log2(LARG)}), 0);
    float painel = floor(t.w), f = dot(t.xyz, vec3(0.7, 0.4, 0.5));
    float b = uVento * (t.w - painel) * (0.6 * sin(0.9 * uT + f) + 0.4 * sin(1.7 * uT + 1.9 * f)) * smoothstep(0.12, 0.7, distance(t.xyz, uBola));
    vec3 fora = painel < 0.5 ? vec3(0.0, 1.0, 0.0) : painel < 1.5 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 0.0, painel < 2.5 ? -1.0 : 1.0);
    return (modelMatrix * vec4(t.xyz + fora * b, 1.0)).xyz;
  }
  float raio() { return ${RAIO} * (fio.z < 0.5 ? 1.0 : fio.z < 1.5 ? 1.6 : 2.6); }`;

const VERT = /* glsl */`
  ${NO}
  #include <common>
  #include <fog_pars_vertex>
  uniform vec3 uDir[3], uCor[3], uCeu, uGrama;
  varying vec2 vE; varying vec3 vF; varying vec2 vSol; varying vec3 vMedia, vAmb;
  // Luz média na metade visível de um cilindro fino (o fio é menor que o pixel): s é o
  // seno entre a luz e o fio, c o cosseno entre a luz e a câmera em volta dele.
  float cilindro(vec3 L, vec3 T, vec3 V) {
    vec3 p = L - T * dot(L, T); float s = length(p), c = s > 1e-4 ? clamp(dot(p, V) / s, -1.0, 1.0) : 0.0;
    return s * ((PI - acos(c)) * c + sqrt(1.0 - c * c)) * 0.25;
  }
  void main() {
    vec3 a = no(fio.x), b = no(fio.y), T = b - a;
    float comp = max(length(T), 1e-4); T /= comp;
    vec3 p = mix(a, b, position.x), C = cameraPosition - p;
    vec3 S = cross(T, C); S /= max(length(S), 1e-5); vec3 V = cross(S, T); // (fio apontado para a câmera: S some)
    float r = raio(), px = uPx * max(0.05, -(viewMatrix * vec4(p, 1.0)).z), perto = smoothstep(0.35, 1.0, r / px);
    // Metade da fita: o fio (com o nó, se ele aparece) e meio pixel de borda macia.
    float meia = max(r * (1.0 + 0.9 * perto), 0.5 * px) + 0.5 * px, sobra = r * 1.6 * perto;
    p += S * (position.y * meia) + T * ((position.x * 2.0 - 1.0) * sobra);
    vE = vec2(position.y * meia, position.x * comp + (position.x * 2.0 - 1.0) * sobra);
    vF = vec3(r, px, comp);
    vSol = vec2(dot(uDir[0], S), dot(uDir[0], V));
    vAmb = mix(uGrama, uCeu, 0.5 + 0.39 * V.y) + uCor[1] * cilindro(uDir[1], T, V) + uCor[2] * cilindro(uDir[2], T, V)
      + uCor[0] * 0.08; // náilon deixa passar um pouco da luz de trás
    vMedia = vAmb + uCor[0] * cilindro(uDir[0], T, V);
    vec4 mvPosition = viewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;

const FRAG = /* glsl */`
  #include <common>
  #include <fog_pars_fragment>
  uniform vec3 uCor[3];
  uniform float uNevoa;
  varying vec2 vE; varying vec3 vF; varying vec2 vSol; varying vec3 vMedia, vAmb;
  void main() {
    float r = vF.x, px = max(vF.y, 1e-5), g = r / px, e = abs(vE.x), ponta = min(vE.y, vF.z - vE.y);
    float perto = smoothstep(0.35, 1.0, g);
    float k = 1.0 - clamp(max(ponta, 0.0) / (r * 3.4), 0.0, 1.0);
    float rn = r * (1.0 + 0.9 * perto * k * k);                  // o nó engorda a ponta
    float d = ponta < 0.0 ? length(vec2(e, ponta)) : e;           // e fecha redondo
    float cobre = clamp((max(rn, 0.5 * px) - d) / px + 0.5, 0.0, 1.0) * min(1.0, 2.0 * rn / px);
    // De longe o fio branco contra a grama chama mais atenção do que a área dele diz.
    cobre *= mix(uNevoa, 1.0, smoothstep(0.1, 0.45, g));
    if (cobre < 0.004) discard;
    float u = clamp(vE.x / rn, -1.0, 1.0);
    vec3 luz = vMedia;
    float volume = smoothstep(0.8, 2.0, g);
    if (volume > 0.0) {
      float nl = u * vSol.x + sqrt(1.0 - u * u) * vSol.y;
      // Pernas torcidas do cordão: sulcos inclinados, só quando dá para vê-los.
      float torce = 1.0 - 0.3 * smoothstep(2.0, 5.0, g) * pow(max(0.0, 0.5 + 0.5 * cos(6.2832 * (vE.y / (r * 3.6) + u * 0.45))), 3.0);
      luz = mix(luz, (vAmb * (1.0 - 0.35 * u * u) + uCor[0] * max(0.0, nl)) * torce, volume);
    }
    gl_FragColor = vec4(max(luz, 0.0), min(cobre, 1.0));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;

const VERT_SOMBRA = /* glsl */`
  ${NO}
  uniform vec3 uSol; uniform float uForca, uRente;
  varying float vE, vA;
  void main() {
    vec3 a = no(fio.x), b = no(fio.y);
    float h = mix(a.y, b.y, position.x);
    a -= uSol * (a.y / uSol.y); b -= uSol * (b.y / uSol.y);
    vec3 T = b - a, p = mix(a, b, position.x); T.y = 0.0;
    float l = length(T); T = l > 1e-3 ? T / l : vec3(1.0, 0.0, 0.0);
    p.y = uRente; // na grama, por cima dos fios, que têm altura de perto (grama/chao.js)
    vec3 C = cameraPosition - p;
    float px = uPx * length(C) / max(0.25, C.y / length(C)), r = raio();
    float meia = max(r + 0.005 * h / uSol.y, 0.75 * px) * 1.5;
    p += vec3(-T.z, 0.0, T.x) * (position.y * meia);
    vE = position.y; vA = min(0.55, uForca * min(1.0, 2.0 * r / meia));
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }`;

const FRAG_SOMBRA = /* glsl */`
  varying float vE, vA;
  void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, vA * (1.0 - abs(vE))); }`;

// Uniformes iguais nos dois gols (luz, câmera, vento). rente: altura da sombra no chão (m).
export class Luz {
  constructor(rente = 0.034) {
    const v = () => new THREE.Vector3(), c = () => new THREE.Color();
    this.u = {
      uPx: { value: 0.001 }, uT: { value: 0 }, uNevoa: { value: 1.4 },
      uDir: { value: [v(), v(), v()] }, uCor: { value: [c(), c(), c()] }, uCeu: { value: c() }, uGrama: { value: c() },
      uSol: { value: v() }, uRente: { value: rente },
    };
    this.escura = 0.5; // força da sombra de perto (horário)
  }

  // p: horário (times.js). As cores já saem multiplicadas pela intensidade e pelo branco do fio.
  set(p) {
    const U = this.u, k = 0.86 / Math.PI;
    [p.sun, p.fill, p.fill2].forEach((L, i) => {
      U.uDir.value[i].set(...L.pos).normalize();
      U.uCor.value[i].setHex(L.color).multiplyScalar(L.intensity * k);
    });
    U.uCeu.value.setHex(p.hemi.sky).multiplyScalar(p.hemi.intensity * k);
    U.uGrama.value.setHex(p.hemi.ground).multiplyScalar(p.hemi.intensity * k);
    U.uSol.value.copy(U.uDir.value[0]);
    // À noite as outras torres clareiam a sombra da principal.
    this.escura = 1.3 * p.sun.intensity / (p.sun.intensity + p.fill.intensity + p.fill2.intensity + p.hemi.intensity * 0.5);
  }
}

// Malhas de um gol, a textura com a posição dos nós (pos) e o que muda por quadro.
export function desenhaFios(M, luz) {
  const pos = new THREE.DataTexture(new Float32Array(LARG * Math.ceil(M.n / LARG) * 4), LARG, Math.ceil(M.n / LARG), THREE.RGBAFormat, THREE.FloatType);
  for (let i = 0; i < M.n; i++) pos.image.data[i * 4 + 3] = M.cod[i];
  const proprio = { tPos: { value: pos }, uVento: { value: 0 }, uBola: { value: new THREE.Vector3(0, -9, 0) }, uForca: { value: 0 } };
  const malha = (vert, frag, U, centro, raio, ordem) => {
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    geo.setAttribute('fio', M.atributo ||= atributo(M));
    geo.instanceCount = M.nf;
    geo.boundingSphere = new THREE.Sphere(centro, raio); // a rede se move na placa: a caixa é fixa, com folga
    const mat = new THREE.ShaderMaterial({
      vertexShader: vert, fragmentShader: frag, uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: frag === FRAG,
    });
    const m = new THREE.Mesh(geo, mat);
    m.renderOrder = ordem;
    return m;
  };
  const rede = malha(VERT, FRAG, { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...luz.u, ...proprio }, new THREE.Vector3(1.4, 1.2, 0), 5.2, 2);
  const sombra = malha(VERT_SOMBRA, FRAG_SOMBRA, { ...luz.u, ...proprio }, new THREE.Vector3(1.4, 0, 0), 9, 1);
  sombra.material.polygonOffset = true; sombra.material.polygonOffsetFactor = -2; sombra.material.polygonOffsetUnits = -4;
  return { rede, sombra, pos, vento: proprio.uVento, bola: proprio.uBola.value, forca: proprio.uForca };
}

function atributo(M) {
  const a = new Float32Array(M.nf * 3);
  for (let f = 0; f < M.nf; f++) { a[f * 3] = M.ij[f * 2]; a[f * 3 + 1] = M.ij[f * 2 + 1]; a[f * 3 + 2] = M.grosso[f]; }
  return new THREE.InstancedBufferAttribute(a, 3);
}
